import { getFirebaseAdminContext } from './_firebaseAdmin.js';
import { extractBearerToken, jsonResponse } from './_liveAuth.js';
import type { LiveTokenEvent, LiveTokenResponse } from './token.ts';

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

export function isEligibleAdminProvisionCaller(params: {
  uid: string;
  emailVerified: boolean;
  hasAdminClaim: boolean;
  hasAdminDoc: boolean;
  configuredAdminUid: string;
}): boolean {
  if (!params.uid || params.emailVerified !== true) {
    return false;
  }
  const cleanConfigured = String(params.configuredAdminUid || '').trim();
  const matchesEnvUid =
    Boolean(cleanConfigured) &&
    cleanConfigured !== 'REPLACE_WITH_YOUR_FIREBASE_ADMIN_UID' &&
    params.uid === cleanConfigured;

  return Boolean(matchesEnvUid || params.hasAdminClaim || params.hasAdminDoc);
}

export async function handleProvisionAdminRequest(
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

  try {
    const { auth, db, FieldValue } = getFirebaseAdminContext(options);

    let decodedToken;
    try {
      decodedToken = await auth.verifyIdToken(bearerToken);
    } catch {
      return jsonResponse(401, { error: 'Invalid or expired Firebase Auth ID token.' });
    }

    const uid = decodedToken.uid;
    if (decodedToken.email_verified !== true) {
      return jsonResponse(403, {
        error: 'A verified email address is required to provision administrator access.',
      });
    }

    const adminRef = db.collection('admins').doc(uid);
    const adminSnap = await adminRef.get();
    const configuredAdminUid = String(
      process.env.FIREBASE_ADMIN_UID || process.env.VITE_ADMIN_UID || ''
    ).trim();

    const allowed = isEligibleAdminProvisionCaller({
      uid,
      emailVerified: decodedToken.email_verified === true,
      hasAdminClaim: decodedToken.admin === true,
      hasAdminDoc: adminSnap.exists,
      configuredAdminUid,
    });

    if (!allowed) {
      return jsonResponse(403, {
        error: 'Access denied: caller UID is not authorized for Executive Admin provisioning.',
      });
    }

    const userRecord = await auth.getUser(uid);
    const existingClaims = userRecord.customClaims || {};
    if (existingClaims.admin !== true) {
      await auth.setCustomUserClaims(uid, {
        ...existingClaims,
        admin: true,
      });
    }

    if (!adminSnap.exists) {
      await adminRef.set(
        {
          role: 'admin',
          provisionedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    }

    return jsonResponse(200, {
      ok: true,
      uid,
      admin: true,
    });
  } catch (error) {
    console.error('provision-admin failed:', error);
    return jsonResponse(500, {
      error:
        error instanceof Error ? error.message : 'Unable to provision administrator credentials.',
    });
  }
}

export async function handler(event: LiveTokenEvent): Promise<LiveTokenResponse> {
  return handleProvisionAdminRequest(event);
}
