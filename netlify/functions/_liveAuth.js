export function jsonResponse(statusCode, payload) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
    body: JSON.stringify(payload),
  };
}

export function extractBearerToken(headers = {}) {
  const authHeader = headers.authorization || headers.Authorization || '';
  if (typeof authHeader !== 'string') return null;
  const match = authHeader.trim().match(/^Bearer\s+(.+)$/i);
  return match && match[1] ? match[1].trim() : null;
}

export function sanitizeSlugSegment(raw, fallback) {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 36);
  return cleaned || fallback;
}

/**
 * Builds an isolated per-class session room name:
 * `room_${teacherId}_${studentId}_${sessionId}`
 */
export function buildSessionRoomName({
  teacherId,
  studentId,
  sessionId,
  customRoomName = '',
}) {
  if (customRoomName && typeof customRoomName === 'string') {
    const cleaned = customRoomName
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 128);
    if (cleaned.startsWith('room_') && cleaned.length >= 8) {
      return cleaned;
    }
  }
  const t = sanitizeSlugSegment(teacherId, 'teacher');
  const s = sanitizeSlugSegment(studentId, 'student');
  const sess = sanitizeSlugSegment(sessionId, 'live');
  return `room_${t}_${s}_${sess}`.slice(0, 128);
}

/**
 * Converts wss:// -> https:// and ws:// -> http:// for LiveKit RoomServiceClient RPC.
 */
export function normalizeLiveKitHttpUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.startsWith('wss://')) return `https://${trimmed.slice(6)}`;
  if (trimmed.startsWith('ws://')) return `http://${trimmed.slice(5)}`;
  return trimmed;
}

function parseTimestampMs(val) {
  if (!val) return null;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const ms = Date.parse(val);
    return Number.isFinite(ms) ? ms : null;
  }
  if (typeof val === 'object' && typeof val.toMillis === 'function') {
    return val.toMillis();
  }
  if (typeof val === 'object' && typeof val._seconds === 'number') {
    return val._seconds * 1000;
  }
  return null;
}

/**
 * Pure authorization evaluator for Live Classroom access:
 * - Allows verified Admin (token.admin === true or /admins/{uid} doc) or active Teacher.
 * - Allows Student ONLY when status is ACTIVE_PAID (or active + feeStatus === 'paid')
 *   OR when student has a non-expired active trial.
 * - Blocks pending, suspended, rejected, unpaid, or expired accounts with 403.
 */
export function evaluateClassroomJoinEligibility({
  decodedToken,
  userData,
  hasAdminDoc,
  nowMs = Date.now(),
}) {
  if (!decodedToken || !decodedToken.uid) {
    return { allowed: false, statusCode: 401, reason: 'Missing verified authentication token.' };
  }
  if (decodedToken.email_verified !== true) {
    return {
      allowed: false,
      statusCode: 403,
      reason: 'Email verification is required before joining the live classroom.',
    };
  }

  const envAdminUid = String(process.env.FIREBASE_ADMIN_UID || '').trim();
  const isEnvAdmin = Boolean(
    envAdminUid &&
      envAdminUid !== 'REPLACE_WITH_YOUR_FIREBASE_ADMIN_UID' &&
      decodedToken.uid === envAdminUid
  );
  const isAdmin = Boolean(
    decodedToken.email_verified && (decodedToken.admin === true || hasAdminDoc || isEnvAdmin)
  );

  if (isAdmin) {
    return {
      allowed: true,
      role: 'admin',
      isStaff: true,
      displayName: String(userData?.displayName || decodedToken.name || 'Academy Admin'),
    };
  }

  if (!userData) {
    return {
      allowed: false,
      statusCode: 403,
      reason: 'User enrollment profile not found. Complete registration first.',
    };
  }

  const rawStatus = String(userData.status || '').trim();
  const upperStatus = rawStatus.toUpperCase();
  const role = String(userData.role || 'student').trim().toLowerCase();

  if (
    upperStatus === 'SUSPENDED' ||
    upperStatus === 'REJECTED' ||
    upperStatus === 'PENDING' ||
    upperStatus === 'EXPIRED'
  ) {
    return {
      allowed: false,
      statusCode: 403,
      reason: `Account status "${rawStatus}" is not authorized for live classroom access.`,
    };
  }

  if (role === 'teacher') {
    if (upperStatus === 'ACTIVE' || upperStatus === 'ACTIVE_PAID') {
      return {
        allowed: true,
        role: 'teacher',
        isStaff: true,
        displayName: String(userData.displayName || decodedToken.name || 'Academy Teacher'),
      };
    }
    return {
      allowed: false,
      statusCode: 403,
      reason: 'Teacher account is not active.',
    };
  }

  // Student check: must be ACTIVE_PAID, active+paid, or active non-expired trial
  const feeStatus = String(userData.feeStatus || '').trim().toUpperCase();
  const subStatus = String(userData.subscriptionStatus || '').trim().toUpperCase();
  const trialStatus = String(userData.trialStatus || '').trim().toUpperCase();
  const trialEndsMs = parseTimestampMs(userData.trialEndsAt || userData.trialExpiresAt);
  const trialNotExpired = trialEndsMs === null || trialEndsMs > nowMs;

  const isPaidStudent =
    upperStatus === 'ACTIVE_PAID' ||
    subStatus === 'ACTIVE_PAID' ||
    (upperStatus === 'ACTIVE' && feeStatus === 'PAID');

  const isActiveTrialStudent =
    (upperStatus === 'ACTIVE' || upperStatus === 'ACTIVE_TRIAL' || upperStatus === 'TRIAL') &&
    (trialStatus === 'ACTIVE' || feeStatus === 'TRIAL' || upperStatus === 'ACTIVE_TRIAL') &&
    trialNotExpired;

  if (isPaidStudent || isActiveTrialStudent) {
    return {
      allowed: true,
      role: 'student',
      isStaff: false,
      displayName: String(userData.displayName || decodedToken.name || 'Academy Student'),
    };
  }

  return {
    allowed: false,
    statusCode: 403,
    reason:
      'Access blocked: ACTIVE_PAID tuition status or an active trial is required to join the live classroom.',
  };
}

/**
 * Verifies that an authenticated caller is authorized to join the requested Firestore `liveRooms/{roomId}`:
 * - Admin is always permitted.
 * - If `roomData` exists, caller UID must match `teacherId` or `studentId`.
 * - If `roomData` does not exist yet, caller must still be an active participant (`teacher`, `student`, or `admin`).
 */
export function verifyRoomParticipantAccess({
  roomData,
  uid,
  role,
}) {
  if (!uid) {
    return { allowed: false, statusCode: 401, reason: 'Missing verified caller UID.' };
  }
  if (role === 'admin') {
    return { allowed: true };
  }
  if (roomData && typeof roomData === 'object') {
    const isTeacher = roomData.teacherId === uid;
    const isStudent = roomData.studentId === uid;
    if (!isTeacher && !isStudent) {
      return {
        allowed: false,
        statusCode: 403,
        reason: 'Access denied: you are not an assigned teacher or student participant for this live room.',
      };
    }
    if (roomData.status === 'ended') {
      return {
        allowed: false,
        statusCode: 403,
        reason: 'This live classroom session has already ended.',
      };
    }
  }
  return { allowed: true };
}
