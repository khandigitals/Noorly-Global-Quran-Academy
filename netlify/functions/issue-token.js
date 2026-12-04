import crypto from 'node:crypto';
import { AccessToken } from 'livekit-server-sdk';
import { getFirebaseAdminContext } from './_firebaseAdmin.js';
import {
  buildSessionRoomName,
  evaluateClassroomJoinEligibility,
  extractBearerToken,
  jsonResponse,
} from './_liveAuth.js';

export async function handler(event) {
  if (event.httpMethod === 'OPTIONS') {
    return jsonResponse(204, { ok: true });
  }
  if (event.httpMethod !== 'POST') {
    return jsonResponse(405, { error: 'Method Not Allowed. Use POST.' });
  }

  const bearerToken = extractBearerToken(event.headers);
  if (!bearerToken) {
    return jsonResponse(401, { error: 'Missing Authorization: Bearer <idToken> header.' });
  }

  let body = {};
  try {
    body = event.body ? JSON.parse(event.body) : {};
  } catch {
    return jsonResponse(400, { error: 'Invalid JSON request body.' });
  }

  const livekitUrl = String(process.env.LIVEKIT_URL || '').trim();
  const apiKey = String(process.env.LIVEKIT_API_KEY || '').trim();
  const apiSecret = String(process.env.LIVEKIT_API_SECRET || '').trim();
  if (!livekitUrl || !apiKey || !apiSecret) {
    return jsonResponse(500, {
      error: 'LiveKit server credentials (LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET) are not configured.',
    });
  }

  try {
    const { auth, db, FieldValue } = getFirebaseAdminContext();

    let decodedToken;
    try {
      decodedToken = await auth.verifyIdToken(bearerToken, true);
    } catch {
      return jsonResponse(401, { error: 'Invalid or expired Firebase Auth ID token.' });
    }

    const uid = decodedToken.uid;
    const [adminSnap, userSnap] = await Promise.all([
      db.collection('admins').doc(uid).get(),
      db.collection('users').doc(uid).get(),
    ]);

    const eligibility = evaluateClassroomJoinEligibility({
      decodedToken,
      userData: userSnap.exists ? userSnap.data() : null,
      hasAdminDoc: adminSnap.exists,
    });

    if (!eligibility.allowed) {
      return jsonResponse(eligibility.statusCode || 403, { error: eligibility.reason });
    }

    // Optional single-use consumption acknowledgement when joining with a newly issued jti
    if (body.action === 'consume' && typeof body.jti === 'string' && body.jti.trim()) {
      const targetJti = body.jti.trim();
      const tokenRef = db.collection('live_tokens').doc(targetJti);

      const consumeOutcome = await db.runTransaction(async (tx) => {
        const snap = await tx.get(tokenRef);
        if (!snap.exists) {
          return { ok: false, statusCode: 404, error: 'Token jti not found.' };
        }
        const tokenDoc = snap.data();
        if (tokenDoc.uid !== uid && !eligibility.isStaff) {
          return { ok: false, statusCode: 403, error: 'Token does not belong to caller.' };
        }
        if (tokenDoc.status !== 'issued') {
          return {
            ok: false,
            statusCode: 403,
            error: `Single-use violation: token is already ${tokenDoc.status}.`,
          };
        }
        if (typeof tokenDoc.expiresAtMs === 'number' && tokenDoc.expiresAtMs < Date.now()) {
          tx.update(tokenRef, {
            status: 'invalidated',
            invalidatedReason: 'expired',
            updatedAt: FieldValue.serverTimestamp(),
          });
          return { ok: false, statusCode: 403, error: 'LiveKit token has expired.' };
        }
        tx.update(tokenRef, {
          status: 'consumed',
          consumedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
        return { ok: true };
      });

      if (!consumeOutcome.ok) {
        return jsonResponse(consumeOutcome.statusCode, { error: consumeOutcome.error });
      }
      return jsonResponse(200, { ok: true, jti: targetJti, status: 'consumed' });
    }

    // Reject explicit replay attempt if caller passes a previous/consumed/invalidated jti
    if (typeof body.jti === 'string' && body.jti.trim()) {
      const priorSnap = await db.collection('live_tokens').doc(body.jti.trim()).get();
      if (priorSnap.exists) {
        const priorStatus = priorSnap.data()?.status;
        if (priorStatus === 'consumed' || priorStatus === 'invalidated') {
          return jsonResponse(403, {
            error: `Single-use token rejected: jti is already ${priorStatus}.`,
          });
        }
      }
    }

    const roomName = buildSessionRoomName({
      teacherId: body.teacherId,
      studentId: body.studentId,
      sessionId: body.sessionId,
      customRoomName: body.roomName,
    });

    const jti = crypto.randomUUID();
    const ttlSeconds = 15 * 60; // Short-lived 15-minute join token

    const accessToken = new AccessToken(apiKey, apiSecret, {
      identity: uid,
      name: eligibility.displayName,
      ttl: ttlSeconds,
      attributes: {
        jti,
        role: eligibility.role,
      },
    });
    // Embed jti claim inside JWT payload while preserving official LiveKit grants
    accessToken.grants.jti = jti;
    accessToken.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
    });

    const token = await accessToken.toJwt();

    await db.collection('live_tokens').doc(jti).create({
      jti,
      roomName,
      uid,
      role: eligibility.role,
      status: 'issued',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      expiresAtMs: Date.now() + ttlSeconds * 1000,
    });

    return jsonResponse(200, {
      token,
      livekitUrl,
      roomName,
      jti,
    });
  } catch (error) {
    console.error('issue-token failed:', error);
    return jsonResponse(500, {
      error: error instanceof Error ? error.message : 'Internal server error issuing LiveKit token.',
    });
  }
}
