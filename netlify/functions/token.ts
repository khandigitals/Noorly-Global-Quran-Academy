import crypto from 'node:crypto';
import type { DocumentReference, DocumentSnapshot, Transaction } from 'firebase-admin/firestore';
import { AccessToken } from 'livekit-server-sdk';
import { getFirebaseAdminContext } from './_firebaseAdmin.js';
import {
  buildSessionRoomName,
  evaluateClassroomJoinEligibility,
  extractBearerToken,
  jsonResponse,
  verifyRoomParticipantAccess,
} from './_liveAuth.js';

export interface LiveTokenEvent {
  httpMethod: string;
  headers: Record<string, string | string[] | undefined>;
  body: string | null;
}

export interface LiveTokenResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

interface TokenRequestPayload {
  action?: string;
  jti?: string;
  roomId?: string;
  roomName?: string;
  teacherId?: string;
  studentId?: string;
  sessionId?: string;
}

function normalizeHeaders(
  headers: Record<string, string | string[] | undefined>
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers || {})) {
    if (typeof v === 'string') {
      out[k] = v;
    } else if (Array.isArray(v) && typeof v[0] === 'string') {
      out[k] = v[0];
    }
  }
  return out;
}

export async function handleLiveTokenRequest(
  event: LiveTokenEvent,
  options: { allowDefaultCredentials?: boolean } = {}
): Promise<LiveTokenResponse> {
  if (event.httpMethod === 'OPTIONS') {
    return jsonResponse(204, { ok: true });
  }
  if (event.httpMethod !== 'POST') {
    return jsonResponse(405, { error: 'Method Not Allowed. Use POST.' });
  }

  const normalizedHeaders = normalizeHeaders(event.headers);
  const bearerToken = extractBearerToken(normalizedHeaders);
  if (!bearerToken) {
    return jsonResponse(401, { error: 'Missing Authorization: Bearer <idToken> header.' });
  }

  let body: TokenRequestPayload = {};
  try {
    body = event.body ? (JSON.parse(event.body) as TokenRequestPayload) : {};
  } catch {
    return jsonResponse(400, { error: 'Invalid JSON request body.' });
  }

  const livekitUrl = String(process.env.LIVEKIT_URL || '').trim();
  const apiKey = String(process.env.LIVEKIT_API_KEY || '').trim();
  const apiSecret = String(process.env.LIVEKIT_API_SECRET || '').trim();
  if (!livekitUrl || !apiKey || !apiSecret) {
    return jsonResponse(503, {
      error:
        'LiveKit server credentials (LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET) are not configured on this server.',
      code: 'LIVEKIT_NOT_CONFIGURED',
    });
  }

  try {
    const { auth, db, FieldValue } = getFirebaseAdminContext(options);

    let decodedToken;
    try {
      decodedToken = await auth.verifyIdToken(bearerToken);
    } catch {
      return jsonResponse(401, { error: 'Invalid or expired Firebase Auth ID token.' });
    }

    const uid = decodedToken.uid;
    const requestedRoomId =
      typeof body.roomId === 'string' && /^[a-zA-Z0-9_-]{3,128}$/.test(body.roomId.trim())
        ? body.roomId.trim()
        : typeof body.roomName === 'string' && /^[a-zA-Z0-9_-]{3,128}$/.test(body.roomName.trim())
        ? body.roomName.trim()
        : null;

    let adminSnap;
    let userSnap;
    let roomSnap: DocumentSnapshot | null = null;

    try {
      const queries: Array<Promise<DocumentSnapshot>> = [
        db.collection('admins').doc(uid).get(),
        db.collection('users').doc(uid).get(),
      ];
      if (requestedRoomId) {
        queries.push(db.collection('liveRooms').doc(requestedRoomId).get());
      }
      const results = await Promise.all(queries);
      adminSnap = results[0];
      userSnap = results[1];
      roomSnap = results[2] ?? null;
    } catch (fsErr) {
      const msg = fsErr instanceof Error ? fsErr.message : String(fsErr);
      return jsonResponse(503, {
        error: `Firestore verification unavailable in current server environment: ${msg}`,
        code: 'FIRESTORE_ADMIN_UNAVAILABLE',
      });
    }

    const eligibility = evaluateClassroomJoinEligibility({
      decodedToken,
      userData: userSnap.exists ? userSnap.data() : null,
      hasAdminDoc: adminSnap.exists,
    });

    if (!eligibility.allowed) {
      return jsonResponse(eligibility.statusCode || 403, { error: eligibility.reason });
    }

    const roomData = roomSnap && roomSnap.exists ? roomSnap.data() : null;
    const participantCheck = verifyRoomParticipantAccess({
      roomData,
      uid,
      role: eligibility.role,
    });
    if (!participantCheck.allowed) {
      return jsonResponse(participantCheck.statusCode || 403, { error: participantCheck.reason });
    }

    // Optional single-use consumption acknowledgement when joining with a newly issued jti
    if (body.action === 'consume' && typeof body.jti === 'string' && body.jti.trim()) {
      const targetJti = body.jti.trim();
      const tokenRef = db.collection('live_tokens').doc(targetJti) as DocumentReference;

      const consumeOutcome = await db.runTransaction(async (tx: Transaction) => {
        const snap = await tx.get(tokenRef);
        if (!snap.exists) {
          return { ok: false as const, statusCode: 404, error: 'Token jti not found.' };
        }
        const tokenDoc = snap.data() || {};
        if (tokenDoc.uid !== uid && !eligibility.isStaff) {
          return { ok: false as const, statusCode: 403, error: 'Token does not belong to caller.' };
        }
        if (tokenDoc.status !== 'issued') {
          return {
            ok: false as const,
            statusCode: 403,
            error: `Single-use violation: token is already ${String(tokenDoc.status)}.`,
          };
        }
        if (typeof tokenDoc.expiresAtMs === 'number' && tokenDoc.expiresAtMs < Date.now()) {
          tx.update(tokenRef, {
            status: 'invalidated',
            invalidatedReason: 'expired',
            updatedAt: FieldValue.serverTimestamp(),
          });
          return { ok: false as const, statusCode: 403, error: 'LiveKit token has expired.' };
        }
        tx.update(tokenRef, {
          status: 'consumed',
          consumedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        });
        return { ok: true as const };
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
            error: `Single-use token rejected: jti is already ${String(priorStatus)}.`,
          });
        }
      }
    }

    const roomName =
      typeof roomData?.livekitRoomName === 'string' && roomData.livekitRoomName.trim()
        ? roomData.livekitRoomName.trim()
        : buildSessionRoomName({
            teacherId: body.teacherId || (roomData?.teacherId as string | undefined),
            studentId: body.studentId || (roomData?.studentId as string | undefined),
            sessionId: body.sessionId,
            customRoomName: body.roomName || requestedRoomId || '',
          });

    const jti = crypto.randomUUID();
    const ttlSeconds = 15 * 60; // Short-lived 15-minute join token

    const accessToken = new AccessToken(apiKey, apiSecret, {
      identity: uid,
      name: eligibility.displayName,
      ttl: ttlSeconds,
      attributes: {
        jti,
        role: String(eligibility.role || 'student'),
      },
    });
    const internalGrants = (accessToken as unknown as { grants?: Record<string, unknown> }).grants;
    if (internalGrants) {
      internalGrants.jti = jti;
    }
    accessToken.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
    });

    const token = await accessToken.toJwt();

    await db.collection('live_tokens').doc(jti).create({
      jti,
      roomId: requestedRoomId || roomName,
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
      roomId: requestedRoomId || roomName,
      roomName,
      jti,
    });
  } catch (error) {
    console.error('live token issuance failed:', error);
    return jsonResponse(500, {
      error: error instanceof Error ? error.message : 'Internal server error issuing LiveKit token.',
    });
  }
}

export async function handler(event: LiveTokenEvent): Promise<LiveTokenResponse> {
  return handleLiveTokenRequest(event);
}
