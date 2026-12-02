import { initializeApp, getApps, getApp, type FirebaseApp, type FirebaseOptions } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider, type AppCheck } from 'firebase/app-check';
import {
  getAuth,
  GoogleAuthProvider,
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  reauthenticateWithCredential,
  updatePassword,
  updateProfile,
  deleteUser,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  setLogLevel,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  collection,
  addDoc,
  query,
  orderBy,
  limit,
  where,
  type Firestore,
} from 'firebase/firestore';
import provisionedFirebaseConfig from '../firebase-applet-config.json';
import {
  validateAndDiagnoseFirebaseAppletConfig,
  type FirebaseAppletConfigShape,
  type FirebaseConfigDiagnosticReport,
  type MalformedConfigFieldIssue,
} from './utils/firebaseConfigValidator';

export {
  validateAndDiagnoseFirebaseAppletConfig,
  type FirebaseAppletConfigShape,
  type FirebaseConfigDiagnosticReport,
  type MalformedConfigFieldIssue,
};

const PLACEHOLDER_DB_IDS = new Set([
  '',
  'default',
  '(default)',
  'remixed-database-id',
  'your_database_id',
  'placeholder',
  'undefined',
  'null',
]);

/**
 * Validates and resolves the Firestore database ID from `firebase-applet-config.json`
 * or `VITE_FIREBASE_DATABASE_ID`. Falls back to `'(default)'` if unconfigured, placeholder,
 * or when a custom standalone Firebase project is supplied without a named database ID.
 */
export function resolveFirestoreDatabaseId(
  rawConfig: FirebaseAppletConfigShape = provisionedFirebaseConfig,
  env: Record<string, string | undefined> = import.meta.env
): string {
  const envDbId = (env.VITE_FIREBASE_DATABASE_ID || '').trim();
  if (envDbId) {
    return PLACEHOLDER_DB_IDS.has(envDbId.toLowerCase()) ? '(default)' : envDbId;
  }

  // If the developer overrides VITE_FIREBASE_PROJECT_ID to point at a standalone project
  // (e.g., Spark plan with "(default)" database), do not use the AI Studio named database ID.
  const envProjectId = (env.VITE_FIREBASE_PROJECT_ID || '').trim();
  if (envProjectId && envProjectId !== rawConfig.projectId) {
    return '(default)';
  }

  const candidate = (rawConfig.firestoreDatabaseId || '').trim();
  if (!candidate || PLACEHOLDER_DB_IDS.has(candidate.toLowerCase())) {
    return '(default)';
  }

  // Standard Firestore database IDs allow lowercase letters, digits, and hyphens (4-63 chars)
  const isValidNamedDbId = /^[a-z0-9][a-z0-9-]{2,62}$/i.test(candidate);
  return isValidNamedDbId ? candidate : '(default)';
}

/**
 * Validates that a candidate object contains only standard Firebase Modular SDK `FirebaseOptions`
 * fields (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`, `measurementId`)
 * and strips any non-standard keys such as `firestoreDatabaseId` or `oAuthClientId`.
 */
export function buildStandardFirebaseOptions(
  rawConfig: FirebaseAppletConfigShape = provisionedFirebaseConfig,
  env: Record<string, string | undefined> = import.meta.env
): FirebaseOptions {
  const apiKey = (env.VITE_FIREBASE_API_KEY || rawConfig?.apiKey || '').trim();
  const authDomain = (env.VITE_FIREBASE_AUTH_DOMAIN || rawConfig?.authDomain || '').trim();
  const projectId = (env.VITE_FIREBASE_PROJECT_ID || rawConfig?.projectId || '').trim();
  const storageBucket = (env.VITE_FIREBASE_STORAGE_BUCKET || rawConfig?.storageBucket || '').trim();
  const messagingSenderId = (
    env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
    rawConfig?.messagingSenderId ||
    ''
  ).trim();
  const appId = (env.VITE_FIREBASE_APP_ID || rawConfig?.appId || '').trim();
  const measurementId = (env.VITE_FIREBASE_MEASUREMENT_ID || rawConfig?.measurementId || '').trim();

  const options: FirebaseOptions = {
    apiKey,
    authDomain,
    projectId,
    storageBucket,
    messagingSenderId,
    appId,
  };

  if (measurementId) {
    options.measurementId = measurementId;
  }

  return options;
}

/**
 * Validates that required `FirebaseOptions` fields are present before calling `initializeApp`.
 */
export function validateFirebaseOptions(options: FirebaseOptions): {
  valid: boolean;
  missingFields: string[];
} {
  const requiredKeys: Array<keyof FirebaseOptions> = ['apiKey', 'authDomain', 'projectId', 'appId'];
  const missingFields = requiredKeys.filter((key) => {
    const val = options[key];
    return typeof val !== 'string' || val.trim().length === 0;
  });
  return {
    valid: missingFields.length === 0,
    missingFields,
  };
}

// =============================================================================
// ZERO-TRUST FIREBASE & SECURITY CONFIGURATION CONSTANTS
// =============================================================================
// STEP 1: Standard Firebase Web Config (FirebaseOptions)
export const firebaseConfig: FirebaseOptions = buildStandardFirebaseOptions(
  provisionedFirebaseConfig
);

// Validated Firestore Database ID ('(default)' or provisioned named database ID)
export const firestoreDatabaseId: string = resolveFirestoreDatabaseId(provisionedFirebaseConfig);

// STEP 2: Firebase App Check (reCAPTCHA v3)
export const RECAPTCHA_SITE_KEY: string =
  import.meta.env.VITE_RECAPTCHA_SITE_KEY ||
  provisionedFirebaseConfig.recaptchaSiteKey ||
  'YOUR_RECAPTCHA_V3_SITE_KEY';

// STEP 3: Hardcoded Zero-Trust Admin UID
export const ADMIN_UID: string =
  import.meta.env.VITE_ADMIN_UID || 'REPLACE_WITH_YOUR_FIREBASE_ADMIN_UID';

// Bootstrapped verified academy owner email (must ALSO pass email_verified == true in Firestore Rules).
export const ADMIN_OWNER_EMAIL = 'mnc.sahjavi@gmail.com';

// Silence noisy internal WebChannel transport warnings in restricted/proxied iframe networks
try {
  setLogLevel('silent');
} catch {
  // Ignore if setLogLevel is unavailable in test stubs
}

export interface FirebaseInitializationResult {
  app: FirebaseApp;
  db: Firestore;
  auth: ReturnType<typeof getAuth>;
  firebaseConfig: FirebaseOptions;
  firestoreDatabaseId: string;
  isInitialized: boolean;
  initializationError: string | null;
  diagnostics?: FirebaseConfigDiagnosticReport;
}

let cachedInitialization: FirebaseInitializationResult | null = null;

/**
 * Initializes Firebase App, Firestore, and Auth using Firebase Modular SDK v9+ standards.
 * - Runs `validateAndDiagnoseFirebaseAppletConfig` to log any missing or malformed fields.
 * - Uses a `try-catch` block for resilient initialization.
 * - Explicitly separates and parses `firestoreDatabaseId` from the config object so `initializeApp`
 *   only receives standard `FirebaseOptions`.
 * - Passes the parsed `firestoreDatabaseId` to `getFirestore(app, firestoreDatabaseId)` when a named
 *   database is configured, or calls `getFirestore(app)` for the `(default)` database.
 */
export function ensureFirebaseInitialized(
  rawConfig: FirebaseAppletConfigShape = provisionedFirebaseConfig
): FirebaseInitializationResult {
  if (cachedInitialization && rawConfig === provisionedFirebaseConfig) {
    return cachedInitialization;
  }

  const diagnostics = validateAndDiagnoseFirebaseAppletConfig(rawConfig);

  // Separate non-standard `firestoreDatabaseId` from standard `FirebaseOptions`
  const { firestoreDatabaseId: rawDatabaseId, ...standardConfigFields } =
    diagnostics.normalizedConfig || rawConfig || {};
  const cleanOptions: FirebaseOptions = buildStandardFirebaseOptions(standardConfigFields);
  const parsedDatabaseId: string = resolveFirestoreDatabaseId({
    ...standardConfigFields,
    firestoreDatabaseId: rawDatabaseId,
  });

  let initializationError: string | null = null;

  try {
    const validation = validateFirebaseOptions(cleanOptions);
    if (!validation.valid) {
      initializationError = `Missing required FirebaseOptions fields: ${validation.missingFields.join(', ')}`;
      console.warn(initializationError);
    }

    // 1. Initialize Firebase App according to Modular SDK v9+ standards
    const firebaseApp: FirebaseApp =
      getApps().length > 0 ? getApp() : initializeApp(cleanOptions);

    // 2. Initialize / retrieve Firestore instance using parsed `firestoreDatabaseId`
    const isNamedDatabase =
      Boolean(parsedDatabaseId) &&
      parsedDatabaseId !== '(default)' &&
      !PLACEHOLDER_DB_IDS.has(parsedDatabaseId.toLowerCase());

    let firestoreDb: Firestore;
    try {
      // Configure auto-detect long polling before or via getFirestore
      if (isNamedDatabase) {
        try {
          initializeFirestore(
            firebaseApp,
            { experimentalAutoDetectLongPolling: true },
            parsedDatabaseId
          );
        } catch {
          // Firestore instance already configured; proceed to standard getFirestore
        }
        firestoreDb = getFirestore(firebaseApp, parsedDatabaseId);
      } else {
        try {
          initializeFirestore(firebaseApp, { experimentalAutoDetectLongPolling: true });
        } catch {
          // Firestore instance already configured; proceed to standard getFirestore
        }
        firestoreDb = getFirestore(firebaseApp);
      }
    } catch (firestoreErr) {
      console.warn(
        `Firestore initialization with databaseId "${parsedDatabaseId}" failed; falling back to default getFirestore(app):`,
        firestoreErr
      );
      firestoreDb = getFirestore(firebaseApp);
    }

    // 3. Initialize Firebase Auth according to Modular SDK v9+ standards
    const firebaseAuth = getAuth(firebaseApp);

    const result: FirebaseInitializationResult = {
      app: firebaseApp,
      db: firestoreDb,
      auth: firebaseAuth,
      firebaseConfig: cleanOptions,
      firestoreDatabaseId: parsedDatabaseId,
      isInitialized: validation.valid,
      initializationError,
    };

    if (rawConfig === provisionedFirebaseConfig) {
      cachedInitialization = result;
    }

    return result;
  } catch (error) {
    initializationError = error instanceof Error ? error.message : String(error);
    console.error('Firebase initialization failed in ensureFirebaseInitialized:', error);

    const fallbackApp: FirebaseApp =
      getApps().length > 0 ? getApp() : initializeApp(cleanOptions);
    const fallbackDb: Firestore = getFirestore(fallbackApp);
    const fallbackAuth = getAuth(fallbackApp);

    const fallbackResult: FirebaseInitializationResult = {
      app: fallbackApp,
      db: fallbackDb,
      auth: fallbackAuth,
      firebaseConfig: cleanOptions,
      firestoreDatabaseId: '(default)',
      isInitialized: false,
      initializationError,
    };

    if (rawConfig === provisionedFirebaseConfig) {
      cachedInitialization = fallbackResult;
    }

    return fallbackResult;
  }
}

const initializedFirebase = ensureFirebaseInitialized(provisionedFirebaseConfig);

export const app: FirebaseApp = initializedFirebase.app;
export const db: Firestore = initializedFirebase.db;
export const auth = initializedFirebase.auth;
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Activate Firebase App Check when a real reCAPTCHA v3 Site Key is configured
export let appCheck: AppCheck | null = null;
export const isAppCheckConfigured =
  Boolean(RECAPTCHA_SITE_KEY) &&
  RECAPTCHA_SITE_KEY !== 'YOUR_RECAPTCHA_V3_SITE_KEY' &&
  RECAPTCHA_SITE_KEY.trim().length > 10;

if (typeof window !== 'undefined' && isAppCheckConfigured) {
  try {
    appCheck = initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(RECAPTCHA_SITE_KEY),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (error) {
    console.warn('Firebase App Check initialization skipped:', error);
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.warn('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    const isConfigMissing =
      !firebaseConfig.projectId ||
      firebaseConfig.projectId === 'remixed-project-id' ||
      !firebaseConfig.apiKey;
    if (
      isConfigMissing &&
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.warn('Please check your Firebase configuration.');
    }
  }
}

export {
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  collection,
  addDoc,
  query,
  orderBy,
  limit,
  where,
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  reauthenticateWithCredential,
  updatePassword,
  updateProfile,
  deleteUser,
  signOut,
  onAuthStateChanged,
};
export type { User };
