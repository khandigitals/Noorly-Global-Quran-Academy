import { initializeApp, getApps, getApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const DEFAULT_PROJECT_ID = 'angular-wall-r2w8r';
const DEFAULT_NAMED_DATABASE_ID = 'ai-studio-remixnoorlygloba-a36795f2-974a-46ae-bf76-ca1e6e438c41';

let cachedContext = null;

/**
 * Safely parses FIREBASE_SERVICE_ACCOUNT_JSON and normalizes escaped newlines in private_key.
 */
export function parseServiceAccountFromEnv(rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
  if (!rawJson || typeof rawJson !== 'string' || !rawJson.trim()) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON environment variable is missing.');
  }
  const parsed = JSON.parse(rawJson);
  if (!parsed || typeof parsed !== 'object' || !parsed.client_email || !parsed.private_key) {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is invalid or incomplete.');
  }
  if (typeof parsed.private_key === 'string') {
    parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
  }
  return parsed;
}

/**
 * Resolves the target Firestore database ID so named databases (AI Studio) and (default)
 * standalone databases both initialize accurately.
 */
export function resolveAdminDatabaseId(serviceAccountProjectId) {
  const envDbId = String(process.env.FIREBASE_DATABASE_ID || '').trim();
  if (envDbId) {
    return envDbId;
  }
  if (serviceAccountProjectId === DEFAULT_PROJECT_ID) {
    return DEFAULT_NAMED_DATABASE_ID;
  }
  return '(default)';
}

/**
 * Singleton Firebase Admin initializer safe for warm Netlify/Lambda invocations.
 */
export function getFirebaseAdminContext() {
  if (cachedContext) {
    return cachedContext;
  }

  const serviceAccount = parseServiceAccountFromEnv();
  const projectId = serviceAccount.project_id || process.env.FIREBASE_PROJECT_ID || DEFAULT_PROJECT_ID;
  const app =
    getApps().length > 0
      ? getApp()
      : initializeApp({
          credential: cert(serviceAccount),
          projectId,
        });

  const databaseId = resolveAdminDatabaseId(projectId);
  const db =
    databaseId && databaseId !== '(default)'
      ? getFirestore(app, databaseId)
      : getFirestore(app);
  const auth = getAuth(app);

  cachedContext = { app, auth, db, FieldValue, databaseId };
  return cachedContext;
}
