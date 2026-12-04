export type StrictRbacRole = 'GUEST' | 'STUDENT' | 'TEACHER' | 'ADMIN';

export type RbacFeatureKey =
  | 'PUBLIC_HOME'
  | 'PUBLIC_COURSES'
  | 'PUBLIC_WORSHIP_HUB'
  | 'PUBLIC_FREE_TRIAL'
  | 'STUDENT_PORTAL'
  | 'STUDENT_OWN_CLASSROOM'
  | 'STUDENT_OWN_BILLING'
  | 'TEACHER_PORTAL'
  | 'TEACHER_OWN_CLASSROOM'
  | 'TEACHER_OWN_PAYROLL'
  | 'TEACHER_LEAVE_REQUEST'
  | 'ADMIN_PORTAL'
  | 'ADMIN_FEE_APPROVALS'
  | 'ADMIN_TEACHER_PAYROLL'
  | 'ADMIN_SUBSTITUTE_DISPATCH'
  | 'ADMIN_PENALTY_RULES'
  | 'ADMIN_WHATSAPP_SETTINGS'
  | 'ADMIN_SECURITY_AUDIT';

export type RbacTargetView =
  | 'home'
  | 'worship'
  | 'studio'
  | 'portal'
  | 'student_portal'
  | 'teacher_portal'
  | 'admin_portal';

export interface AuthenticatedUserSession {
  uid: string;
  role: 'STUDENT' | 'TEACHER' | 'ADMIN';
  email: string;
  username: string;
  displayName: string;
  studentId?: string;
  teacherId?: string;
  loginAtIso: string;
}

export interface NavigationGuardDecision {
  allowed: boolean;
  redirectView: 'home' | 'worship' | 'studio' | 'portal';
  allowedPortalSubView: 'student' | 'teacher' | 'admin' | null;
  requireAuthModal: boolean;
  authModalMessage: string | null;
}

export interface VerifiedAccountRecord {
  uid: string;
  role: 'STUDENT' | 'TEACHER' | 'ADMIN';
  email: string;
  username: string;
  passwordOrPin: string;
  displayName: string;
  studentId?: string;
  teacherId?: string;
}

export const VERIFIED_ACADEMY_ACCOUNTS: VerifiedAccountRecord[] = [
  // Verified Student Accounts
  {
    uid: 'usr_stu_zaid',
    role: 'STUDENT',
    email: 'zaid@noorly.academy',
    username: 'zaid',
    passwordOrPin: 'Student@123',
    displayName: 'Zaid Ahmed',
    studentId: 'zaid',
  },
  {
    uid: 'usr_stu_maryam',
    role: 'STUDENT',
    email: 'maryam@noorly.academy',
    username: 'maryam',
    passwordOrPin: 'Student@123',
    displayName: 'Maryam Ahmed',
    studentId: 'maryam',
  },
  {
    uid: 'usr_stu_bilal',
    role: 'STUDENT',
    email: 'bilal@noorly.academy',
    username: 'bilal',
    passwordOrPin: 'Student@123',
    displayName: 'Bilal Ahmed',
    studentId: 'bilal',
  },

  // Verified Teacher Accounts
  {
    uid: 'usr_tch_abdullah',
    role: 'TEACHER',
    email: 'abdullah@noorly.academy',
    username: 'qari_abdullah',
    passwordOrPin: 'Teacher@123',
    displayName: 'Qari Abdullah Al-Makki',
    teacherId: 'qari_abdullah',
  },
  {
    uid: 'usr_tch_fatima',
    role: 'TEACHER',
    email: 'fatima@noorly.academy',
    username: 'ustadha_fatima',
    passwordOrPin: 'Teacher@123',
    displayName: 'Ustadha Fatima Zahra',
    teacherId: 'ustadha_fatima',
  },
  {
    uid: 'usr_tch_bilal',
    role: 'TEACHER',
    email: 'qari.bilal@noorly.academy',
    username: 'qari_bilal',
    passwordOrPin: 'Teacher@123',
    displayName: 'Qari Bilal Hassan',
    teacherId: 'qari_bilal',
  },

  // Verified Executive Admin Accounts
  {
    uid: 'usr_adm_exec',
    role: 'ADMIN',
    email: 'admin@noorly.academy',
    username: 'admin',
    passwordOrPin: 'Admin@786',
    displayName: 'Executive Chancellor (Admin)',
  },
  {
    uid: 'usr_adm_owner',
    role: 'ADMIN',
    email: 'chancellor@noorly.academy',
    username: 'chancellor',
    passwordOrPin: 'Admin@786',
    displayName: 'Noorly Academy Director',
  },
];

const PUBLIC_FEATURES: ReadonlySet<RbacFeatureKey> = new Set([
  'PUBLIC_HOME',
  'PUBLIC_COURSES',
  'PUBLIC_WORSHIP_HUB',
  'PUBLIC_FREE_TRIAL',
]);

const STUDENT_FEATURES: ReadonlySet<RbacFeatureKey> = new Set([
  ...PUBLIC_FEATURES,
  'STUDENT_PORTAL',
  'STUDENT_OWN_CLASSROOM',
  'STUDENT_OWN_BILLING',
]);

const TEACHER_FEATURES: ReadonlySet<RbacFeatureKey> = new Set([
  ...PUBLIC_FEATURES,
  'TEACHER_PORTAL',
  'TEACHER_OWN_CLASSROOM',
  'TEACHER_OWN_PAYROLL',
  'TEACHER_LEAVE_REQUEST',
]);

const ADMIN_FEATURES: ReadonlySet<RbacFeatureKey> = new Set([
  ...PUBLIC_FEATURES,
  'ADMIN_PORTAL',
  'ADMIN_FEE_APPROVALS',
  'ADMIN_TEACHER_PAYROLL',
  'ADMIN_SUBSTITUTE_DISPATCH',
  'ADMIN_PENALTY_RULES',
  'ADMIN_WHATSAPP_SETTINGS',
  'ADMIN_SECURITY_AUDIT',
]);

/**
 * Central permission helper `hasAccess(role, featureKey)`
 * Enforces strict role-by-role visibility isolation.
 */
export function hasAccess(
  role: StrictRbacRole | null | undefined,
  featureKey: RbacFeatureKey
): boolean {
  const effectiveRole: StrictRbacRole = role || 'GUEST';
  switch (effectiveRole) {
    case 'GUEST':
      return PUBLIC_FEATURES.has(featureKey);
    case 'STUDENT':
      return STUDENT_FEATURES.has(featureKey);
    case 'TEACHER':
      return TEACHER_FEATURES.has(featureKey);
    case 'ADMIN':
      return ADMIN_FEATURES.has(featureKey);
    default:
      return false;
  }
}

/**
 * Central route & portal navigation guard `guardNavigation(role, targetView)`
 */
export function guardNavigation(
  role: StrictRbacRole | null | undefined,
  targetView: RbacTargetView
): NavigationGuardDecision {
  const effectiveRole: StrictRbacRole = role || 'GUEST';

  // Public views are always accessible to every role
  if (targetView === 'home' || targetView === 'worship') {
    return {
      allowed: true,
      redirectView: targetView,
      allowedPortalSubView:
        effectiveRole === 'STUDENT'
          ? 'student'
          : effectiveRole === 'TEACHER'
          ? 'teacher'
          : effectiveRole === 'ADMIN'
          ? 'admin'
          : null,
      requireAuthModal: false,
      authModalMessage: null,
    };
  }

  // GUEST attempting to open Live Classroom, Academy Portal, or any protected sub-portal
  if (effectiveRole === 'GUEST') {
    return {
      allowed: false,
      redirectView: 'home',
      allowedPortalSubView: null,
      requireAuthModal: true,
      authModalMessage: 'Please sign in to access this section.',
    };
  }

  // Live Classroom ('studio') requires an authenticated session (STUDENT, TEACHER, or ADMIN)
  if (targetView === 'studio') {
    return {
      allowed: true,
      redirectView: 'studio',
      allowedPortalSubView:
        effectiveRole === 'STUDENT'
          ? 'student'
          : effectiveRole === 'TEACHER'
          ? 'teacher'
          : 'admin',
      requireAuthModal: false,
      authModalMessage: null,
    };
  }

  // Academy Portal ('portal') routes strictly to the logged-in user's own isolated portal
  if (targetView === 'portal') {
    const sub =
      effectiveRole === 'STUDENT'
        ? 'student'
        : effectiveRole === 'TEACHER'
        ? 'teacher'
        : 'admin';
    return {
      allowed: true,
      redirectView: 'portal',
      allowedPortalSubView: sub,
      requireAuthModal: false,
      authModalMessage: null,
    };
  }

  // Specific sub-portal checks
  if (targetView === 'student_portal') {
    if (effectiveRole === 'STUDENT') {
      return {
        allowed: true,
        redirectView: 'portal',
        allowedPortalSubView: 'student',
        requireAuthModal: false,
        authModalMessage: null,
      };
    }
    return {
      allowed: false,
      redirectView: 'portal',
      allowedPortalSubView: effectiveRole === 'TEACHER' ? 'teacher' : 'admin',
      requireAuthModal: false,
      authModalMessage: 'Access Denied: Student Portal is strictly isolated to Student accounts.',
    };
  }

  if (targetView === 'teacher_portal') {
    if (effectiveRole === 'TEACHER') {
      return {
        allowed: true,
        redirectView: 'portal',
        allowedPortalSubView: 'teacher',
        requireAuthModal: false,
        authModalMessage: null,
      };
    }
    return {
      allowed: false,
      redirectView: 'portal',
      allowedPortalSubView: effectiveRole === 'STUDENT' ? 'student' : 'admin',
      requireAuthModal: false,
      authModalMessage: 'Access Denied: Teacher Portal is strictly isolated to Teacher accounts.',
    };
  }

  if (targetView === 'admin_portal') {
    if (effectiveRole === 'ADMIN') {
      return {
        allowed: true,
        redirectView: 'portal',
        allowedPortalSubView: 'admin',
        requireAuthModal: false,
        authModalMessage: null,
      };
    }
    return {
      allowed: false,
      redirectView: 'portal',
      allowedPortalSubView: effectiveRole === 'STUDENT' ? 'student' : 'teacher',
      requireAuthModal: false,
      authModalMessage: 'Access Denied: Executive Admin Portal requires Administrator privileges.',
    };
  }

  return {
    allowed: false,
    redirectView: 'home',
    allowedPortalSubView: null,
    requireAuthModal: true,
    authModalMessage: 'Please sign in to access this section.',
  };
}

/**
 * Authenticates a user via Email/Username + Password/PIN against verified Academy accounts
 * or registered custom accounts.
 */
export function authenticateRbacCredentials(
  identifierInput: string,
  passwordOrPinInput: string,
  customRegisteredAccounts: VerifiedAccountRecord[] = [],
  nowIso: string = new Date().toISOString()
): {
  ok: boolean;
  session: AuthenticatedUserSession | null;
  error: string | null;
} {
  const cleanId = identifierInput.trim().toLowerCase();
  const cleanPass = passwordOrPinInput.trim();

  if (!cleanId) {
    return {
      ok: false,
      session: null,
      error: 'Please enter your Email or Username.',
    };
  }

  if (!cleanPass || cleanPass.length < 4) {
    return {
      ok: false,
      session: null,
      error: 'Please enter a valid Password or PIN.',
    };
  }

  const allAccounts = [...customRegisteredAccounts, ...VERIFIED_ACADEMY_ACCOUNTS];
  const matched = allAccounts.find(
    (acc) =>
      acc.email.toLowerCase() === cleanId ||
      acc.username.toLowerCase() === cleanId
  );

  if (!matched) {
    return {
      ok: false,
      session: null,
      error: 'Account not found. Please check your Email/Username or select a verified account.',
    };
  }

  if (matched.passwordOrPin !== cleanPass) {
    return {
      ok: false,
      session: null,
      error: 'Invalid Password or PIN for this account.',
    };
  }

  return {
    ok: true,
    session: {
      uid: matched.uid,
      role: matched.role,
      email: matched.email,
      username: matched.username,
      displayName: matched.displayName,
      studentId: matched.studentId,
      teacherId: matched.teacherId,
      loginAtIso: nowIso,
    },
    error: null,
  };
}

/**
 * Masks sensitive student contact details inside the Teacher Portal
 * to enforce anti-poaching privacy rules.
 */
export function maskContactForRole(
  role: StrictRbacRole,
  rawContact: string
): string {
  if (role === 'ADMIN' || role === 'STUDENT') {
    return rawContact;
  }
  if (!rawContact) return '***-HIDDEN-***';
  if (rawContact.includes('@')) {
    const [local, domain] = rawContact.split('@');
    const prefix = (local || 'u').slice(0, 2);
    return `${prefix}***@***${(domain || '').slice(-4)}`;
  }
  const digits = rawContact.replace(/\s+/g, '');
  if (digits.length <= 4) return '***-MASKED-***';
  return `${digits.slice(0, 3)}••••••${digits.slice(-2)} (Masked)`;
}
