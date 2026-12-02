export type PublicRegistrableRole = 'student' | 'teacher';
export type AcademyUserRole = 'student' | 'teacher' | 'admin';
export type AccountStatus = 'active' | 'pending' | 'suspended' | 'rejected';
export type FeeStatus = 'unpaid' | 'paid' | 'overdue';

export interface UserProfileRecord {
  ownerId: string;
  email: string;
  displayName: string;
  phone: string;
  phoneLockId: string;
  role: AcademyUserRole;
  status: AccountStatus;
  feeStatus: FeeStatus;
  discount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NormalizedPhoneResult {
  ok: true;
  e164: string;
  lockId: string;
}

export interface PhoneValidationError {
  ok: false;
  error: string;
}

/**
 * Strips HTML tags, control characters, and trims whitespace to prevent XSS/HTML injection.
 */
export function sanitizePlainText(raw: unknown, maxLength = 120): string {
  const str = String(raw ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return str.slice(0, Math.max(1, maxLength));
}

export function isValidEmailAddress(email: string): boolean {
  const clean = sanitizePlainText(email, 160).toLowerCase();
  if (clean.length < 5 || clean.length > 160) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean);
}

/**
 * Normalizes a WhatsApp / phone number into a canonical E.164 display string
 * and a Firestore-safe document ID (`lockId`, digits only, 8–15 chars) for
 * atomic duplicate prevention in `phoneLocks/{lockId}`.
 */
export function normalizePhoneNumber(
  raw: string
): NormalizedPhoneResult | PhoneValidationError {
  const trimmed = sanitizePlainText(raw, 40);
  if (!trimmed) {
    return { ok: false, error: 'WhatsApp / phone number is required.' };
  }

  let cleaned = trimmed.replace(/[\s\-().]/g, '');
  if (cleaned.startsWith('00')) {
    cleaned = `+${cleaned.slice(2)}`;
  }

  const digits = cleaned.replace(/^\+/, '');
  if (!/^\d+$/.test(digits)) {
    return {
      ok: false,
      error: 'Phone number must contain only digits and an optional leading + country code.',
    };
  }

  if (digits.length < 8 || digits.length > 15) {
    return {
      ok: false,
      error: 'Enter a valid international WhatsApp number with country code (8–15 digits, e.g. +923001234567).',
    };
  }

  if (/^0+$/.test(digits)) {
    return { ok: false, error: 'Enter a valid active WhatsApp / phone number.' };
  }

  return {
    ok: true,
    e164: `+${digits}`,
    lockId: digits,
  };
}

export interface PasswordStrengthChecks {
  minLength: boolean;
  hasUpper: boolean;
  hasLower: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
}

export interface PasswordStrengthEvaluation {
  score: number; // 0..5
  isValid: boolean;
  label: 'Empty' | 'Very Weak' | 'Weak' | 'Fair' | 'Good' | 'Strong';
  checks: PasswordStrengthChecks;
  unmetRequirements: string[];
}

/**
 * Evaluates password strength against the academy's mandatory security policy:
 * min 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special character.
 */
export function evaluatePasswordStrength(password: string): PasswordStrengthEvaluation {
  const pwd = String(password ?? '');
  const checks: PasswordStrengthChecks = {
    minLength: pwd.length >= 8,
    hasUpper: /[A-Z]/.test(pwd),
    hasLower: /[a-z]/.test(pwd),
    hasNumber: /[0-9]/.test(pwd),
    hasSpecial: /[^A-Za-z0-9]/.test(pwd),
  };

  const unmetRequirements: string[] = [];
  if (!checks.minLength) unmetRequirements.push('At least 8 characters');
  if (!checks.hasUpper) unmetRequirements.push('At least 1 uppercase letter (A-Z)');
  if (!checks.hasLower) unmetRequirements.push('At least 1 lowercase letter (a-z)');
  if (!checks.hasNumber) unmetRequirements.push('At least 1 number (0-9)');
  if (!checks.hasSpecial) unmetRequirements.push('At least 1 special character (!@#$%^&*)');

  const score = Object.values(checks).filter(Boolean).length;
  const labels: PasswordStrengthEvaluation['label'][] = [
    'Empty',
    'Very Weak',
    'Weak',
    'Fair',
    'Good',
    'Strong',
  ];

  return {
    score,
    isValid: score === 5 && pwd.length <= 128,
    label: pwd.length === 0 ? 'Empty' : labels[score],
    checks,
    unmetRequirements,
  };
}

export interface RegistrationValidationInput {
  fullName: string;
  email: string;
  phone: string;
  role: string;
  password: string;
  confirmPassword: string;
  honeypot?: string;
}

export type RegistrationValidationResult =
  | {
      ok: true;
      sanitized: {
        fullName: string;
        email: string;
        phoneE164: string;
        phoneLockId: string;
        role: PublicRegistrableRole;
        initialStatus: 'active' | 'pending';
      };
    }
  | {
      ok: false;
      isBot?: boolean;
      error: string;
    };

/**
 * Validates and sanitizes public registration requests.
 * Strictly blocks 'admin' role registration and invisible honeypot bot submissions.
 */
export function validateRegistrationInput(
  input: RegistrationValidationInput
): RegistrationValidationResult {
  if (input.honeypot && input.honeypot.trim().length > 0) {
    return {
      ok: false,
      isBot: true,
      error: 'Automated submission detected and blocked.',
    };
  }

  if (input.role !== 'student' && input.role !== 'teacher') {
    return {
      ok: false,
      error: 'Public registration is restricted strictly to Student or Teacher accounts.',
    };
  }

  const fullName = sanitizePlainText(input.fullName, 120);
  if (fullName.length < 2) {
    return { ok: false, error: 'Please enter your full name (at least 2 characters).' };
  }

  const email = sanitizePlainText(input.email, 160).toLowerCase();
  if (!isValidEmailAddress(email)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }

  const phoneResult = normalizePhoneNumber(input.phone);
  if (!phoneResult.ok) {
    return { ok: false, error: phoneResult.error };
  }

  const pwdEval = evaluatePasswordStrength(input.password);
  if (!pwdEval.isValid) {
    return {
      ok: false,
      error: `Password does not meet security requirements: ${pwdEval.unmetRequirements.join(', ')}.`,
    };
  }

  if (input.password !== input.confirmPassword) {
    return { ok: false, error: 'Password and Confirm Password do not match.' };
  }

  return {
    ok: true,
    sanitized: {
      fullName,
      email,
      phoneE164: phoneResult.e164,
      phoneLockId: phoneResult.lockId,
      role: input.role,
      initialStatus: input.role === 'teacher' ? 'pending' : 'active',
    },
  };
}

export type PortalAccessGate =
  | 'loading'
  | 'revoked_suspended'
  | 'revoked_rejected'
  | 'unauthenticated'
  | 'verify_email'
  | 'complete_profile'
  | 'pending_approval'
  | 'student_active'
  | 'teacher_active'
  | 'admin_active';

export interface PortalAccessGateInput {
  authReady: boolean;
  firebaseUser: {
    uid: string;
    email?: string | null;
    emailVerified: boolean;
  } | null;
  profile: UserProfileRecord | null;
  isVerifiedAdmin: boolean;
  revokedReason?: 'suspended' | 'rejected' | null;
}

/**
 * Deterministic Zero-Trust RBAC access gate resolver.
 * Never trusts localStorage, URL params, or client role toggles.
 */
export function resolvePortalAccessGate(input: PortalAccessGateInput): PortalAccessGate {
  if (!input.authReady) return 'loading';

  if (input.revokedReason === 'suspended') return 'revoked_suspended';
  if (input.revokedReason === 'rejected') return 'revoked_rejected';

  if (!input.firebaseUser) return 'unauthenticated';

  if (!input.firebaseUser.emailVerified) {
    return 'verify_email';
  }

  if (input.isVerifiedAdmin) {
    return 'admin_active';
  }

  if (!input.profile) {
    return 'complete_profile';
  }

  if (input.profile.status === 'suspended') return 'revoked_suspended';
  if (input.profile.status === 'rejected') return 'revoked_rejected';

  if (input.profile.role === 'teacher') {
    return input.profile.status === 'active' ? 'teacher_active' : 'pending_approval';
  }

  if (input.profile.role === 'student') {
    return input.profile.status === 'active' ? 'student_active' : 'pending_approval';
  }

  return 'unauthenticated';
}

/**
 * Maps Firebase Auth & custom transaction error codes into secure, user-friendly messages.
 */
export function mapFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const message = error instanceof Error ? error.message : String(error || '');

  if (message === 'PHONE_ALREADY_REGISTERED' || code === 'PHONE_ALREADY_REGISTERED') {
    return 'This WhatsApp / phone number is already registered to an existing account. Duplicate accounts are not allowed.';
  }
  if (message === 'ADMIN_ACCESS_DENIED') {
    return 'Access denied. This account is not authorized for Executive Administration.';
  }

  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email address already exists. Please sign in or reset your password.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email address or password. Please check your credentials and try again.';
    case 'auth/too-many-requests':
      return 'Too many failed attempts detected. Your access is temporarily rate-limited for security — please wait a few minutes or reset your password.';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 8 characters with uppercase, lowercase, number, and symbol.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account has been disabled by the academy administrator.';
    case 'auth/popup-closed-by-user':
      return 'Google Sign-In window was closed before completion. Please try again.';
    case 'auth/popup-blocked':
      return 'Google Sign-In popup was blocked by your browser. Please allow popups for this site and retry.';
    case 'auth/requires-recent-login':
      return 'For your security, please re-enter your current password to confirm this sensitive action.';
    case 'auth/network-request-failed':
      return 'Network error while contacting authentication servers. Check your internet connection and retry.';
    case 'auth/operation-not-allowed':
      return 'This sign-in provider is not yet enabled in Firebase Console. Enable Email/Password & Google Sign-In in Firebase Authentication.';
    default:
      if (message.includes('Missing or insufficient permissions')) {
        return 'Security policy denied this operation. Ensure your email is verified and your account is active.';
      }
      return 'Authentication could not be completed. Please verify your details and try again.';
  }
}

export const ANTI_ENUMERATION_RESET_MESSAGE =
  'If an account exists for this email, a password reset link has been sent. Please check your inbox and spam folder.';
