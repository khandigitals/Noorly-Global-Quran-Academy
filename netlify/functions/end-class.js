import { RoomServiceClient } from 'livekit-server-sdk';
import { getFirebaseAdminContext } from './_firebaseAdmin.js';
import {
  evaluateClassroomJoinEligibility,
  extractBearerToken,
  jsonResponse,
  normalizeLiveKitHttpUrl,
} from './_liveAuth.js';

export async function handler(event, options = {}) {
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

  const roomName = typeof body.roomName === 'string' ? body.roomName.trim() : '';
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(roomName)) {
    return jsonResponse(400, { error: 'Valid roomName is required.' });
  }

  const livekitUrl = normalizeLiveKitHttpUrl(process.env.LIVEKIT_URL);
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
    const [adminSnap, userSnap] = await Promise.all([
      db.collection('admins').doc(uid).get(),
      db.collection('users').doc(uid).get(),
    ]);

    const eligibility = evaluateClassroomJoinEligibility({
      decodedToken,
      userData: userSnap.exists ? userSnap.data() : null,
      hasAdminDoc: adminSnap.exists,
    });

    if (!eligibility.allowed || !eligibility.isStaff) {
      return jsonResponse(403, {
        error: 'Only authorized Teachers or Administrators can end a live class and delete the room.',
      });
    }

    // 1. Delete the active LiveKit room immediately to disconnect all participants
    let livekitRoomDeleted = false;
    try {
      const roomService = new RoomServiceClient(livekitUrl, apiKey, apiSecret);
      await roomService.deleteRoom(roomName);
      livekitRoomDeleted = true;
    } catch (lkErr) {
      const message = lkErr instanceof Error ? lkErr.message.toLowerCase() : '';
      // If room already closed / 404, continue with Firestore invalidation & attendance logging
      if (!message.includes('not found') && !message.includes('404')) {
        throw lkErr;
      }
    }

    // 2. Invalidate all tokens issued for this roomName in Firestore
    const tokensSnap = await db.collection('live_tokens').where('roomName', '==', roomName).get();
    const batch = db.batch();
    let invalidatedTokensCount = 0;

    tokensSnap.forEach((docSnap) => {
      batch.update(docSnap.ref, {
        status: 'invalidated',
        invalidatedReason: 'class_ended',
        endedByUid: uid,
        invalidatedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
      invalidatedTokensCount += 1;
    });

    // If a specific jti was provided and wasn't returned by query yet, ensure it's invalidated
    if (typeof body.jti === 'string' && body.jti.trim()) {
      const jtiDocRef = db.collection('live_tokens').doc(body.jti.trim());
      batch.set(
        jtiDocRef,
        {
          jti: body.jti.trim(),
          roomName,
          status: 'invalidated',
          invalidatedReason: 'class_ended',
          endedByUid: uid,
          invalidatedAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    }

    // 3. Log class end timestamp & duration for attendance records
    const endedAtMs = Date.now();
    const startedAtMs = Number(body.startedAtMs || 0);
    const computedDurationMinutes =
      Number.isFinite(Number(body.durationMinutes)) && Number(body.durationMinutes) > 0
        ? Math.min(240, Math.max(1, Math.round(Number(body.durationMinutes))))
        : startedAtMs > 0 && endedAtMs >= startedAtMs
        ? Math.max(1, Math.min(240, Math.round((endedAtMs - startedAtMs) / 60000) || 1))
        : 1;

    const attendanceDocId = `att_${roomName}_${endedAtMs}`.slice(0, 128);
    const attendanceRef = db.collection('live_class_attendance').doc(attendanceDocId);
    batch.set(attendanceRef, {
      roomName,
      teacherId: String(body.teacherId || uid).slice(0, 128),
      studentId: String(body.studentId || 'unknown').slice(0, 128),
      endedByUid: uid,
      endedByRole: eligibility.role,
      endedByName: eligibility.displayName,
      startedAtMs: startedAtMs > 0 ? startedAtMs : null,
      endedAtMs,
      endedAtIso: new Date(endedAtMs).toISOString(),
      durationMinutes: computedDurationMinutes,
      invalidatedTokensCount,
      livekitRoomDeleted,
      createdAt: FieldValue.serverTimestamp(),
    });

    await batch.commit();

    return jsonResponse(200, {
      ok: true,
      roomName,
      livekitRoomDeleted,
      invalidatedTokensCount,
      durationMinutes: computedDurationMinutes,
      endedAtIso: new Date(endedAtMs).toISOString(),
    });
  } catch (error) {
    console.error('end-class failed:', error);
    return jsonResponse(500, {
      error: error instanceof Error ? error.message : 'Internal server error ending live class.',
    });
  }
}
