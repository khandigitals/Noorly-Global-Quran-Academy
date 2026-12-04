import { useEffect, useState } from 'react';
import {
  auth,
  db,
  googleProvider,
  ADMIN_UID,
  doc,
  getDoc,
  updateDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  collection,
  query,
  orderBy,
  limit,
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
  handleFirestoreError,
  OperationType,
  type User,
} from '../firebase';
import {
  ANTI_ENUMERATION_RESET_MESSAGE,
  evaluatePasswordStrength,
  isValidEmailAddress,
  mapFirebaseAuthError,
  normalizePhoneNumber,
  resolvePortalAccessGate,
  sanitizePlainText,
  validateRegistrationInput,
  type AccountStatus,
  type FeeStatus,
  type PortalAccessGate,
  type PublicRegistrableRole,
  type UserProfileRecord,
} from '../utils/authSecurity';

export type SecurityAuditEventType =
  | 'USER_REGISTERED'
  | 'GOOGLE_PROFILE_COMPLETED'
  | 'TEACHER_APPROVED'
  | 'TEACHER_REJECTED'
  | 'USER_SUSPENDED'
  | 'USER_REACTIVATED'
  | 'FEE_UPDATED'
  | 'PASSWORD_CHANGED';

export interface SecurityAuditLogRecord {
  id: string;
  actorUid: string;
  actorEmail: string;
  eventType: SecurityAuditEventType;
  targetUid: string;
  details: string;
  createdAt?: unknown;
}

export interface ZeroTrustAuthSnapshot {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserProfileRecord | null;
  isVerifiedAdmin: boolean;
  gate: PortalAccessGate;
  revokedReason: 'suspended' | 'rejected' | null;
  revokedMessage: string | null;
  busy: boolean;
}

const listeners = new Set<() => void>();
let profileUnsubscribe: (() => void) | null = null;
let initialized = false;
let lastVerificationSentAt = 0;
let lastPasswordResetSentAt = 0;

let state: ZeroTrustAuthSnapshot = {
  authReady: false,
  firebaseUser: null,
  profile: null,
  isVerifiedAdmin: false,
  gate: 'loading',
  revokedReason: null,
  revokedMessage: null,
  busy: false,
};

function notify() {
  state = {
    ...state,
    gate: resolvePortalAccessGate({
      authReady: state.authReady,
      firebaseUser: state.firebaseUser
        ? {
            uid: state.firebaseUser.uid,
            email: state.firebaseUser.email,
            emailVerified: state.firebaseUser.emailVerified,
          }
        : null,
      profile: state.profile,
      isVerifiedAdmin: state.isVerifiedAdmin,
      revokedReason: state.revokedReason,
    }),
  };
  listeners.forEach((fn) => fn());
}

function setPartialState(patch: Partial<ZeroTrustAuthSnapshot>) {
  state = { ...state, ...patch };
  notify();
}

export function getZeroTrustAuthState(): ZeroTrustAuthSnapshot {
  return state;
}

export function subscribeZeroTrustAuth(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useZeroTrustAuth(): ZeroTrustAuthSnapshot {
  const [snap, setSnap] = useState<ZeroTrustAuthSnapshot>(() => getZeroTrustAuthState());
  useEffect(() => {
    initZeroTrustAuthListener();
    setSnap(getZeroTrustAuthState());
    return subscribeZeroTrustAuth(() => {
      setSnap(getZeroTrustAuthState());
    });
  }, []);
  return snap;
}

export function clearRevokedNotice(): void {
  setPartialState({ revokedReason: null, revokedMessage: null });
}

export function getVerificationCooldownRemaining(): number {
  const elapsed = Math.floor((Date.now() - lastVerificationSentAt) / 1000);
  return Math.max(0, 60 - elapsed);
}

export function getPasswordResetCooldownRemaining(): number {
  const elapsed = Math.floor((Date.now() - lastPasswordResetSentAt) / 1000);
  return Math.max(0, 60 - elapsed);
}

/**
 * Server-verified Admin identity check (NEVER trusts client-only env flags alone).
 * Checks verified email + Firebase custom claim (`admin === true`) or `/admins/{uid}` document.
 * If `ADMIN_UID` matches a verified user who hasn't been provisioned yet, calls
 * `POST /api/live/provision-admin` and refreshes the ID token before re-verifying.
 */
async function checkIsVerifiedAdmin(user: User): Promise<boolean> {
  if (!user.emailVerified) return false;

  const hasAdminClaimOrDoc = async (forceRefresh = false): Promise<boolean> => {
    try {
      const tokenResult = await user.getIdTokenResult(forceRefresh);
      if (tokenResult.claims?.admin === true) {
        return true;
      }
    } catch {
      // Fall back to /admins/{uid} lookup
    }
    try {
      const adminSnap = await getDoc(doc(db, 'admins', user.uid));
      return adminSnap.exists();
    } catch {
      return false;
    }
  };

  if (await hasAdminClaimOrDoc(false)) {
    return true;
  }

  if (
    ADMIN_UID &&
    ADMIN_UID !== 'REPLACE_WITH_YOUR_FIREBASE_ADMIN_UID' &&
    user.uid === ADMIN_UID
  ) {
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/live/provision-admin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        await user.getIdToken(true);
        return await hasAdminClaimOrDoc(true);
      }
    } catch {
      // Server provisioning endpoint unavailable
    }
  }

  return false;
}

function generateAuditLogId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `aud_${Date.now()}_${rand}`;
}

/**
 * Append-only security audit log writer (`auditLogs` collection).
 * Enforces `actorUid == auth.currentUser.uid` and `serverTimestamp()`.
 */
export async function writeSecurityAuditLog(params: {
  eventType: SecurityAuditEventType;
  targetUid: string;
  details: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const logId = generateAuditLogId();
  const path = `auditLogs/${logId}`;
  try {
    await runTransaction(db, async (tx) => {
      tx.set(doc(db, 'auditLogs', logId), {
        actorUid: user.uid,
        actorEmail: sanitizePlainText(user.email || 'unknown@noorly.academy', 160).toLowerCase(),
        eventType: params.eventType,
        targetUid: sanitizePlainText(params.targetUid, 128),
        details: sanitizePlainText(params.details, 400),
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    // Log structured Firestore error without crashing the primary user flow
    try {
      handleFirestoreError(error, OperationType.CREATE, path);
    } catch {
      // Handled gracefully
    }
  }
}

/**
 * Attaches a real-time Firestore `onSnapshot` listener on `users/{uid}`.
 * REAL-TIME KILL SWITCH: If Admin sets `status` to `suspended` or `rejected`,
 * immediately forces `signOut(auth)` and locks the UI with an account status notice.
 */
function attachRealTimeUserKillSwitch(user: User, isAdminFlag: boolean) {
  if (profileUnsubscribe) {
    profileUnsubscribe();
    profileUnsubscribe = null;
  }

  const userDocRef = doc(db, 'users', user.uid);
  profileUnsubscribe = onSnapshot(
    userDocRef,
    async (snap) => {
      if (!snap.exists()) {
        setPartialState({
          authReady: true,
          firebaseUser: user,
          profile: null,
          isVerifiedAdmin: isAdminFlag,
        });
        return;
      }

      const data = snap.data() as UserProfileRecord;

      // REAL-TIME KILL SWITCH (does not lock out verified root admin)
      if (!isAdminFlag && (data.status === 'suspended' || data.status === 'rejected')) {
        const reason: 'suspended' | 'rejected' =
          data.status === 'rejected' ? 'rejected' : 'suspended';
        const msg =
          reason === 'rejected'
            ? 'Your teacher application was not approved by the academy administration. Access has been revoked.'
            : 'Your account has been suspended by the academy administrator. You have been signed out immediately.';

        if (profileUnsubscribe) {
          profileUnsubscribe();
          profileUnsubscribe = null;
        }

        try {
          await signOut(auth);
        } catch {
          // Proceed with local session purge even if network drops
        }

        setPartialState({
          authReady: true,
          firebaseUser: null,
          profile: null,
          isVerifiedAdmin: false,
          revokedReason: reason,
          revokedMessage: msg,
        });

        window.showToast?.(msg, 'rose');
        return;
      }

      setPartialState({
        authReady: true,
        firebaseUser: user,
        profile: data,
        isVerifiedAdmin: isAdminFlag,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
      } catch {
        // Keep safe fail-closed state on permission error
        setPartialState({
          authReady: true,
          firebaseUser: user,
          profile: null,
          isVerifiedAdmin: isAdminFlag,
        });
      }
    }
  );
}

export function initZeroTrustAuthListener(): void {
  if (initialized) return;
  initialized = true;

  onAuthStateChanged(auth, async (user) => {
    if (profileUnsubscribe) {
      profileUnsubscribe();
      profileUnsubscribe = null;
    }

    if (!user) {
      setPartialState({
        authReady: true,
        firebaseUser: null,
        profile: null,
        isVerifiedAdmin: false,
      });
      return;
    }

    const isAdminFlag = await checkIsVerifiedAdmin(user);
    setPartialState({
      authReady: true,
      firebaseUser: user,
      isVerifiedAdmin: isAdminFlag,
      revokedReason: null,
      revokedMessage: null,
    });

    attachRealTimeUserKillSwitch(user, isAdminFlag);
  });
}

/**
 * Registers a Student or Teacher account with:
 * - Anti-bot honeypot rejection
 * - Strong password enforcement
 * - Atomic `phoneLocks/{normalizedPhone}` + `users/{uid}` Firestore transaction
 * - Automatic Auth rollback (`deleteUser`) on any Firestore failure (zero orphan accounts)
 * - Immediate `sendEmailVerification(user)`
 * - Append-only `auditLogs` recording
 */
export async function registerUserWithEmail(input: {
  fullName: string;
  email: string;
  phone: string;
  role: PublicRegistrableRole;
  password: string;
  confirmPassword: string;
  honeypot?: string;
}): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const validated = validateRegistrationInput(input);
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }

  const { fullName, email, phoneE164, phoneLockId, role, initialStatus } = validated.sanitized;

  setPartialState({ busy: true, revokedReason: null, revokedMessage: null });

  let createdUser: User | null = null;
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, input.password);
    createdUser = cred.user;

    await updateProfile(createdUser, { displayName: fullName });

    // Atomic Transaction: Claim unique write-once phoneLock + create strictly validated user profile.
    // Because phoneLocks denies get/list (anti-scraping) and denies update, attempting to set an
    // already-existing phoneLocks/{phoneLockId} atomically aborts the entire transaction on the server.
    const phoneLockRef = doc(db, 'phoneLocks', phoneLockId);
    const userDocRef = doc(db, 'users', createdUser.uid);

    try {
      await runTransaction(db, async (tx) => {
        tx.set(phoneLockRef, {
          ownerId: createdUser!.uid,
          phoneNormalized: phoneE164,
          createdAt: serverTimestamp(),
        });

        tx.set(userDocRef, {
          ownerId: createdUser!.uid,
          email,
          displayName: fullName,
          phone: phoneE164,
          phoneLockId,
          role,
          status: initialStatus,
          feeStatus: 'unpaid' as FeeStatus,
          discount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    } catch (txError) {
      const txCode =
        typeof txError === 'object' && txError !== null && 'code' in txError
          ? String((txError as { code?: unknown }).code || '')
          : '';
      if (txCode === 'permission-denied') {
        throw new Error('PHONE_ALREADY_REGISTERED');
      }
      throw txError;
    }

    // Mandatory immediate email verification
    await sendEmailVerification(createdUser);
    lastVerificationSentAt = Date.now();

    await writeSecurityAuditLog({
      eventType: 'USER_REGISTERED',
      targetUid: createdUser.uid,
      details: `Registered new ${role} account (${initialStatus}) with locked phone ${phoneE164}.`,
    });

    setPartialState({ busy: false });
    return {
      ok: true,
      message:
        role === 'teacher'
          ? 'Account created! Please verify your email address. After verification, an academy admin will review and approve your teacher account.'
          : 'Account created! A verification link has been sent to your email. Please verify your email to unlock your Student Portal.',
    };
  } catch (error) {
    // ROLLBACK SAFETY: Never leave an orphan Firebase Auth account if Firestore profile/phoneLock fails
    if (createdUser) {
      try {
        await deleteUser(createdUser);
      } catch {
        try {
          await signOut(auth);
        } catch {
          // Ignore secondary cleanup error
        }
      }
    }
    setPartialState({ busy: false });
    return { ok: false, error: mapFirebaseAuthError(error) };
  }
}

/**
 * Completes profile & atomic phoneLock for a newly signed-in Google user.
 */
export async function completeGoogleUserProfile(input: {
  fullName: string;
  phone: string;
  role: PublicRegistrableRole;
  honeypot?: string;
}): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const user = auth.currentUser;
  if (!user) {
    return { ok: false, error: 'You must be signed in with Google first.' };
  }
  if (input.honeypot && input.honeypot.trim().length > 0) {
    return { ok: false, error: 'Automated submission detected and blocked.' };
  }
  if (input.role !== 'student' && input.role !== 'teacher') {
    return { ok: false, error: 'Only Student or Teacher accounts can be registered.' };
  }

  const fullName = sanitizePlainText(input.fullName || user.displayName || '', 120);
  if (fullName.length < 2) {
    return { ok: false, error: 'Please enter your full name (at least 2 characters).' };
  }

  const phoneResult = normalizePhoneNumber(input.phone);
  if (!phoneResult.ok) {
    return { ok: false, error: phoneResult.error };
  }

  const email = sanitizePlainText(user.email || '', 160).toLowerCase();
  const initialStatus: AccountStatus = input.role === 'teacher' ? 'pending' : 'active';

  setPartialState({ busy: true });
  try {
    const phoneLockRef = doc(db, 'phoneLocks', phoneResult.lockId);
    const userDocRef = doc(db, 'users', user.uid);

    try {
      await runTransaction(db, async (tx) => {
        tx.set(phoneLockRef, {
          ownerId: user.uid,
          phoneNormalized: phoneResult.e164,
          createdAt: serverTimestamp(),
        });

        tx.set(userDocRef, {
          ownerId: user.uid,
          email,
          displayName: fullName,
          phone: phoneResult.e164,
          phoneLockId: phoneResult.lockId,
          role: input.role,
          status: initialStatus,
          feeStatus: 'unpaid' as FeeStatus,
          discount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
    } catch (txError) {
      const txCode =
        typeof txError === 'object' && txError !== null && 'code' in txError
          ? String((txError as { code?: unknown }).code || '')
          : '';
      if (txCode === 'permission-denied') {
        throw new Error('PHONE_ALREADY_REGISTERED');
      }
      throw txError;
    }

    await writeSecurityAuditLog({
      eventType: 'GOOGLE_PROFILE_COMPLETED',
      targetUid: user.uid,
      details: `Google user completed ${input.role} onboarding (${initialStatus}) with locked phone ${phoneResult.e164}.`,
    });

    setPartialState({ busy: false });
    return {
      ok: true,
      message:
        input.role === 'teacher'
          ? 'Teacher profile submitted! Your account is now pending Admin approval.'
          : 'Profile verified and activated! Welcome to your Student Portal.',
    };
  } catch (error) {
    setPartialState({ busy: false });
    return { ok: false, error: mapFirebaseAuthError(error) };
  }
}

export async function signInUserWithEmail(
  emailRaw: string,
  password: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const email = sanitizePlainText(emailRaw, 160).toLowerCase();
  if (!isValidEmailAddress(email) || !password) {
    return { ok: false, error: 'Please enter a valid email address and password.' };
  }

  setPartialState({ busy: true, revokedReason: null, revokedMessage: null });
  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    await cred.user.reload();
    setPartialState({ busy: false });
    return { ok: true };
  } catch (error) {
    setPartialState({ busy: false });
    return { ok: false, error: mapFirebaseAuthError(error) };
  }
}

export async function signInUserWithGoogle(): Promise<
  { ok: true; needsProfile: boolean } | { ok: false; error: string }
> {
  setPartialState({ busy: true, revokedReason: null, revokedMessage: null });
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    await cred.user.reload();
    const isAdminFlag = await checkIsVerifiedAdmin(cred.user);
    if (isAdminFlag) {
      setPartialState({ busy: false });
      return { ok: true, needsProfile: false };
    }
    const profileSnap = await getDoc(doc(db, 'users', cred.user.uid));
    setPartialState({ busy: false });
    return { ok: true, needsProfile: !profileSnap.exists() };
  } catch (error) {
    setPartialState({ busy: false });
    return { ok: false, error: mapFirebaseAuthError(error) };
  }
}

/**
 * Isolated Admin Sign-In (Email/Password via Firebase Auth — zero hardcoded passwords).
 * Immediately signs out non-admin accounts.
 */
export async function signInAdminWithEmailPassword(
  emailRaw: string,
  password: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const email = sanitizePlainText(emailRaw, 160).toLowerCase();
  if (!isValidEmailAddress(email) || !password) {
    return { ok: false, error: 'Enter your Firebase Administrator email and password.' };
  }

  setPartialState({ busy: true, revokedReason: null, revokedMessage: null });
  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    await cred.user.reload();
    const isAdminFlag = await checkIsVerifiedAdmin(cred.user);
    if (!isAdminFlag) {
      await signOut(auth);
      setPartialState({ busy: false });
      return { ok: false, error: mapFirebaseAuthError(new Error('ADMIN_ACCESS_DENIED')) };
    }
    setPartialState({ busy: false, isVerifiedAdmin: true });
    return { ok: true };
  } catch (error) {
    setPartialState({ busy: false });
    return { ok: false, error: mapFirebaseAuthError(error) };
  }
}

export async function signInAdminWithGooglePopup(): Promise<
  { ok: true } | { ok: false; error: string }
> {
  setPartialState({ busy: true, revokedReason: null, revokedMessage: null });
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    await cred.user.reload();
    const isAdminFlag = await checkIsVerifiedAdmin(cred.user);
    if (!isAdminFlag) {
      await signOut(auth);
      setPartialState({ busy: false });
      return { ok: false, error: mapFirebaseAuthError(new Error('ADMIN_ACCESS_DENIED')) };
    }
    setPartialState({ busy: false, isVerifiedAdmin: true });
    return { ok: true };
  } catch (error) {
    setPartialState({ busy: false });
    return { ok: false, error: mapFirebaseAuthError(error) };
  }
}

export async function resendVerificationLink(): Promise<
  { ok: true; message: string } | { ok: false; error: string }
> {
  const user = auth.currentUser;
  if (!user) return { ok: false, error: 'Please sign in first.' };

  const remaining = getVerificationCooldownRemaining();
  if (remaining > 0) {
    return { ok: false, error: `Please wait ${remaining}s before requesting another link.` };
  }

  setPartialState({ busy: true });
  try {
    await sendEmailVerification(user);
    lastVerificationSentAt = Date.now();
    setPartialState({ busy: false });
    return {
      ok: true,
      message: `A fresh verification link was sent to ${user.email}. Check your inbox and spam folder.`,
    };
  } catch (error) {
    setPartialState({ busy: false });
    return { ok: false, error: mapFirebaseAuthError(error) };
  }
}

export async function refreshEmailVerificationStatus(): Promise<{
  verified: boolean;
  message: string;
}> {
  const user = auth.currentUser;
  if (!user) return { verified: false, message: 'No active session found.' };

  setPartialState({ busy: true });
  try {
    await user.reload();
    await user.getIdToken(true);
    const refreshedUser = auth.currentUser;
    const isVerified = Boolean(refreshedUser?.emailVerified);
    const isAdminFlag = refreshedUser ? await checkIsVerifiedAdmin(refreshedUser) : false;

    setPartialState({
      busy: false,
      firebaseUser: refreshedUser,
      isVerifiedAdmin: isAdminFlag,
    });

    if (refreshedUser && isVerified) {
      attachRealTimeUserKillSwitch(refreshedUser, isAdminFlag);
    }

    return {
      verified: isVerified,
      message: isVerified
        ? 'Email verified successfully!'
        : 'Email is not verified yet. Please click the verification link in your inbox, then tap Refresh Status again.',
    };
  } catch (error) {
    setPartialState({ busy: false });
    return { verified: false, message: mapFirebaseAuthError(error) };
  }
}

/**
 * Real Firebase Password Reset with 60-second cooldown and strict anti-enumeration response.
 */
export async function requestPasswordResetEmail(
  emailRaw: string
): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const email = sanitizePlainText(emailRaw, 160).toLowerCase();
  if (!isValidEmailAddress(email)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }

  const remaining = getPasswordResetCooldownRemaining();
  if (remaining > 0) {
    return {
      ok: false,
      error: `Please wait ${remaining}s before requesting another password reset email.`,
    };
  }

  setPartialState({ busy: true });
  try {
    await sendPasswordResetEmail(auth, email);
    lastPasswordResetSentAt = Date.now();
    setPartialState({ busy: false });
    return { ok: true, message: ANTI_ENUMERATION_RESET_MESSAGE };
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code || '')
        : '';
    // Anti-enumeration: NEVER reveal whether an email exists in the system
    if (code === 'auth/user-not-found' || code === 'auth/invalid-credential') {
      lastPasswordResetSentAt = Date.now();
      setPartialState({ busy: false });
      return { ok: true, message: ANTI_ENUMERATION_RESET_MESSAGE };
    }
    setPartialState({ busy: false });
    return { ok: false, error: mapFirebaseAuthError(error) };
  }
}

/**
 * Sensitive Action Security: Requires `reauthenticateWithCredential` with current password
 * before calling `updatePassword`.
 */
export async function reauthenticateAndChangePassword(params: {
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
}): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    return { ok: false, error: 'You must be signed in with an email/password account.' };
  }

  const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
  if (!hasPasswordProvider) {
    return {
      ok: false,
      error: 'Your account uses Google Sign-In. Manage your password directly in your Google Account security settings.',
    };
  }

  if (!params.currentPassword) {
    return { ok: false, error: 'Please enter your current password to verify your identity.' };
  }

  const strength = evaluatePasswordStrength(params.newPassword);
  if (!strength.isValid) {
    return {
      ok: false,
      error: `New password must meet all rules: ${strength.unmetRequirements.join(', ')}.`,
    };
  }

  if (params.newPassword !== params.confirmNewPassword) {
    return { ok: false, error: 'New password and confirmation do not match.' };
  }

  setPartialState({ busy: true });
  try {
    const credential = EmailAuthProvider.credential(user.email, params.currentPassword);
    await reauthenticateWithCredential(user, credential);
    await updatePassword(user, params.newPassword);
    await writeSecurityAuditLog({
      eventType: 'PASSWORD_CHANGED',
      targetUid: user.uid,
      details: 'User re-authenticated with current credentials and rotated account password.',
    });
    setPartialState({ busy: false });
    return { ok: true, message: 'Password updated securely after re-authentication.' };
  } catch (error) {
    setPartialState({ busy: false });
    return { ok: false, error: mapFirebaseAuthError(error) };
  }
}

export async function signOutZeroTrustUser(): Promise<void> {
  if (profileUnsubscribe) {
    profileUnsubscribe();
    profileUnsubscribe = null;
  }
  try {
    await signOut(auth);
  } finally {
    setPartialState({
      firebaseUser: null,
      profile: null,
      isVerifiedAdmin: false,
      revokedReason: null,
      revokedMessage: null,
      busy: false,
    });
  }
}

// =============================================================================
// ADMIN-ONLY FIRESTORE OPERATIONS (STRICTLY ENFORCED BY FIRESTORE SECURITY RULES)
// =============================================================================

export function subscribeAllUsersForAdmin(
  onData: (users: Array<UserProfileRecord & { id: string }>) => void,
  onError?: (msg: string) => void
): () => void {
  const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as UserProfileRecord),
      }));
      onData(list);
    },
    (error) => {
      onError?.(mapFirebaseAuthError(error));
      try {
        handleFirestoreError(error, OperationType.LIST, 'users');
      } catch {
        // Handled
      }
    }
  );
}

export function subscribeAuditLogsForAdmin(
  onData: (logs: SecurityAuditLogRecord[]) => void,
  onError?: (msg: string) => void
): () => void {
  const q = query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list: SecurityAuditLogRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          actorUid: String(data.actorUid || ''),
          actorEmail: String(data.actorEmail || ''),
          eventType: (data.eventType || 'USER_REGISTERED') as SecurityAuditEventType,
          targetUid: String(data.targetUid || ''),
          details: String(data.details || ''),
          createdAt: data.createdAt,
        };
      });
      onData(list);
    },
    (error) => {
      onError?.(mapFirebaseAuthError(error));
      try {
        handleFirestoreError(error, OperationType.LIST, 'auditLogs');
      } catch {
        // Handled
      }
    }
  );
}

export async function adminSetAccountStatus(
  targetUid: string,
  newStatus: AccountStatus,
  targetLabel: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const path = `users/${targetUid}`;
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      status: newStatus,
      updatedAt: serverTimestamp(),
    });

    const eventType: SecurityAuditEventType =
      newStatus === 'suspended'
        ? 'USER_SUSPENDED'
        : newStatus === 'rejected'
        ? 'TEACHER_REJECTED'
        : targetLabel.toLowerCase().includes('teacher')
        ? 'TEACHER_APPROVED'
        : 'USER_REACTIVATED';

    await writeSecurityAuditLog({
      eventType,
      targetUid,
      details: `Admin changed account status for ${sanitizePlainText(targetLabel, 100)} to "${newStatus}".`,
    });

    return { ok: true };
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } catch {
      // Handled
    }
    return { ok: false, error: mapFirebaseAuthError(error) };
  }
}

export async function adminUpdateUserFeeAndDiscount(
  targetUid: string,
  feeStatus: FeeStatus,
  discount: number,
  targetLabel: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const safeDiscount = Math.max(0, Math.min(90, Math.round(Number(discount) || 0)));
  const path = `users/${targetUid}`;
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      feeStatus,
      discount: safeDiscount,
      updatedAt: serverTimestamp(),
    });

    await writeSecurityAuditLog({
      eventType: 'FEE_UPDATED',
      targetUid,
      details: `Admin updated fee status for ${sanitizePlainText(targetLabel, 100)} to "${feeStatus}" (${safeDiscount}% discount).`,
    });

    return { ok: true };
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } catch {
      // Handled
    }
    return { ok: false, error: mapFirebaseAuthError(error) };
  }
}
