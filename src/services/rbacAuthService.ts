import {
  type StrictRbacRole,
  type RbacFeatureKey,
  type RbacTargetView,
  type AuthenticatedUserSession,
  type VerifiedAccountRecord,
  type NavigationGuardDecision,
  hasAccess,
  guardNavigation,
  authenticateRbacCredentials,
  VERIFIED_ACADEMY_ACCOUNTS,
} from '../utils/rbacGuardEngine';
import { setActiveStudentProfile } from './subscriptionFeeService';
import { setActiveTeacherProfile } from './teacherAttendancePayrollService';

const RBAC_SESSION_STORAGE_KEY = 'noorly_rbac_session_v1';
const RBAC_CUSTOM_ACCOUNTS_KEY = 'noorly_rbac_custom_accounts_v1';

export interface RbacAuthSnapshot {
  currentUser: AuthenticatedUserSession | null;
  role: StrictRbacRole;
  activeView: 'home' | 'worship' | 'studio' | 'portal';
  authPromptMessage: string | null;
}

type RbacListener = (snapshot: RbacAuthSnapshot) => void;

let currentUserSession: AuthenticatedUserSession | null = null;
let currentActiveView: 'home' | 'worship' | 'studio' | 'portal' = 'home';
let currentAuthPromptMessage: string | null = null;
const listeners = new Set<RbacListener>();

// Store detached restricted legacy DOM nodes so unauthorized sections do NOT exist in the live DOM
interface DetachedNodeRecord {
  element: HTMLElement;
  placeholder: Comment;
}
const detachedDomVault = new Map<string, DetachedNodeRecord>();

function loadPersistedSession(): AuthenticatedUserSession | null {
  try {
    const raw = localStorage.getItem(RBAC_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthenticatedUserSession;
    if (
      parsed &&
      typeof parsed.uid === 'string' &&
      (parsed.role === 'STUDENT' || parsed.role === 'TEACHER' || parsed.role === 'ADMIN')
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function savePersistedSession(session: AuthenticatedUserSession | null) {
  try {
    if (!session) {
      localStorage.removeItem(RBAC_SESSION_STORAGE_KEY);
    } else {
      localStorage.setItem(RBAC_SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function loadCustomRegisteredAccounts(): VerifiedAccountRecord[] {
  try {
    const raw = localStorage.getItem(RBAC_CUSTOM_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function registerNewRbacAccount(input: {
  role: 'STUDENT' | 'TEACHER';
  displayName: string;
  email: string;
  username?: string;
  passwordOrPin: string;
}): { ok: boolean; session: AuthenticatedUserSession | null; error: string | null } {
  const email = input.email.trim().toLowerCase();
  const displayName = input.displayName.trim();
  const passwordOrPin = input.passwordOrPin.trim();
  const username = (input.username || email.split('@')[0] || 'user').trim().toLowerCase();

  if (!displayName || displayName.length < 2) {
    return { ok: false, session: null, error: 'Please enter your full name.' };
  }
  if (!email || !email.includes('@')) {
    return { ok: false, session: null, error: 'Please enter a valid email address.' };
  }
  if (!passwordOrPin || passwordOrPin.length < 4) {
    return { ok: false, session: null, error: 'Password/PIN must be at least 4 characters.' };
  }

  const customList = loadCustomRegisteredAccounts();
  const all = [...customList, ...VERIFIED_ACADEMY_ACCOUNTS];
  if (all.some((a) => a.email.toLowerCase() === email || a.username.toLowerCase() === username)) {
    return {
      ok: false,
      session: null,
      error: 'An account with this email or username already exists. Please Sign In.',
    };
  }

  const newRecord: VerifiedAccountRecord = {
    uid: `usr_${input.role.toLowerCase()}_${Date.now()}`,
    role: input.role,
    email,
    username,
    passwordOrPin,
    displayName,
    studentId: input.role === 'STUDENT' ? 'zaid' : undefined,
    teacherId: input.role === 'TEACHER' ? 'qari_abdullah' : undefined,
  };

  customList.unshift(newRecord);
  try {
    localStorage.setItem(RBAC_CUSTOM_ACCOUNTS_KEY, JSON.stringify(customList));
  } catch {
    // ignore
  }

  return loginWithRbacCredentials(email, passwordOrPin);
}

export function getRbacSnapshot(): RbacAuthSnapshot {
  return {
    currentUser: currentUserSession,
    role: currentUserSession ? currentUserSession.role : 'GUEST',
    activeView: currentActiveView,
    authPromptMessage: currentAuthPromptMessage,
  };
}

export function subscribeRbacAuth(listener: RbacListener): () => void {
  listeners.add(listener);
  listener(getRbacSnapshot());
  return () => {
    listeners.delete(listener);
  };
}

function notifyRbacListeners() {
  const snap = getRbacSnapshot();
  listeners.forEach((fn) => fn(snap));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('noorly:rbac-state-changed', { detail: snap }));
  }
}

/**
 * Physically detaches an HTML element from the live DOM and leaves an inert comment anchor
 * so it can be restored later when an authorized role logs in.
 */
function detachDomElementById(id: string) {
  if (typeof document === 'undefined') return;
  if (detachedDomVault.has(id)) return; // Already detached
  const el = document.getElementById(id);
  if (!el || !el.parentNode) return;
  const placeholder = document.createComment(`rbac-isolated:${id}`);
  el.parentNode.replaceChild(placeholder, el);
  detachedDomVault.set(id, { element: el, placeholder });
}

/**
 * Restores a previously detached HTML element back to its exact DOM position.
 */
function attachDomElementById(id: string) {
  if (typeof document === 'undefined') return;
  const record = detachedDomVault.get(id);
  if (!record) return;
  if (record.placeholder.parentNode) {
    record.placeholder.parentNode.replaceChild(record.element, record.placeholder);
    detachedDomVault.delete(id);
  }
}

/**
 * Synchronizes active Student / Teacher profile IDs and enforces strict DOM isolation
 * across all static HTML sections and quick-switchers.
 */
export function enforceStrictDomIsolation() {
  if (typeof document === 'undefined') return;
  const snap = getRbacSnapshot();
  const role = snap.role;
  (window as unknown as Record<string, unknown>).__NOORLY_ACTIVE_ROLE = role;

  // 1. Live Classroom (#tab-studio): Strictly detached for GUEST
  if (role === 'GUEST') {
    detachDomElementById('tab-studio');
  } else {
    attachDomElementById('tab-studio');
  }

  // 2. Student Portal (#portal-view-student): Attached ONLY for STUDENT
  if (hasAccess(role, 'STUDENT_PORTAL')) {
    attachDomElementById('portal-view-student');
    (window as unknown as { renderStudentPortal?: () => void }).renderStudentPortal?.();
  } else {
    detachDomElementById('portal-view-student');
  }

  // 3. Teacher Portal (#portal-view-teacher): Attached ONLY for TEACHER
  if (hasAccess(role, 'TEACHER_PORTAL')) {
    attachDomElementById('portal-view-teacher');
  } else {
    detachDomElementById('portal-view-teacher');
  }

  // 4. Executive Admin Portal (#portal-view-admin): Attached ONLY for ADMIN
  if (hasAccess(role, 'ADMIN_PORTAL')) {
    attachDomElementById('portal-view-admin');
  } else {
    detachDomElementById('portal-view-admin');
  }

  // 5. Remove open "Quick Role Switcher" tabs ([data-prole]) and sibling switcher for isolated roles
  document.querySelectorAll<HTMLElement>('.portal-role-tab[data-prole]').forEach((btn) => {
    const tabRole = btn.getAttribute('data-prole');
    if (
      (role === 'STUDENT' && tabRole === 'student') ||
      (role === 'TEACHER' && tabRole === 'teacher') ||
      (role === 'ADMIN' && tabRole === 'admin')
    ) {
      btn.classList.remove('hidden');
      btn.className =
        'portal-role-tab px-4 py-2 rounded-xl text-xs font-bold bg-teal-600 text-white shadow-sm transition';
    } else {
      btn.classList.add('hidden');
    }
  });

  // 6. Isolate Student Sibling Switcher inside #portal-view-student so a logged-in student ONLY sees their own record
  const siblingSwitcher = document.getElementById('sibling-switcher-buttons');
  if (siblingSwitcher && siblingSwitcher.parentElement) {
    if (role === 'STUDENT') {
      siblingSwitcher.parentElement.classList.add('hidden');
    }
  }

  // 7. Hide unauthenticated Admin shortcuts on public header/sidebar unless ADMIN
  const headerAdminBtn = document.getElementById('header-admin-control-btn');
  const sidebarAdminLockBtn = document.getElementById('sidebar-admin-lock-btn');
  const sidebarAdminRoleBtn = document.querySelector<HTMLElement>('[data-role="admin"]');

  if (role === 'ADMIN') {
    headerAdminBtn?.classList.remove('hidden');
    sidebarAdminLockBtn?.classList.remove('hidden');
    sidebarAdminRoleBtn?.classList.remove('hidden');
  } else {
    headerAdminBtn?.classList.add('hidden');
    sidebarAdminLockBtn?.classList.add('hidden');
    sidebarAdminRoleBtn?.classList.add('hidden');
  }

  // 8. Show active role visibility & unauthenticated guard inside `#tab-portal`
  const unauthGuardEl = document.getElementById('portal-unauthenticated-guard');
  if (unauthGuardEl) {
    if (role === 'GUEST') {
      unauthGuardEl.classList.remove('hidden');
    } else {
      unauthGuardEl.classList.add('hidden');
    }
  }

  const studentEl = document.getElementById('portal-view-student');
  const teacherEl = document.getElementById('portal-view-teacher');
  const adminEl = document.getElementById('portal-view-admin');

  if (studentEl) {
    if (role === 'STUDENT') studentEl.classList.remove('hidden');
    else studentEl.classList.add('hidden');
  }
  if (teacherEl) {
    if (role === 'TEACHER') teacherEl.classList.remove('hidden');
    else teacherEl.classList.add('hidden');
  }
  if (adminEl) {
    if (role === 'ADMIN') {
      adminEl.classList.remove('hidden');
      document.getElementById('admin-pin-lock-screen')?.classList.add('hidden');
      document.getElementById('admin-unlocked-workspace')?.classList.remove('hidden');
    } else {
      adminEl.classList.add('hidden');
    }
  }

  // 9. Update Portal Header Title & Sidebar Account Badge
  const portalTitleEl = document.getElementById('portal-header-title');
  if (portalTitleEl) {
    if (role === 'STUDENT' && snap.currentUser) {
      portalTitleEl.textContent = `${snap.currentUser.displayName} — Student Learning Portal`;
    } else if (role === 'TEACHER' && snap.currentUser) {
      portalTitleEl.textContent = `${snap.currentUser.displayName} — Faculty & Attendance Portal`;
    } else if (role === 'ADMIN') {
      portalTitleEl.textContent = 'Executive Chancellor Administration Center';
    } else {
      portalTitleEl.textContent = 'Academy Portal (Authentication Required)';
    }
  }

  const sidebarBadge = document.getElementById('sidebar-role-badge');
  if (sidebarBadge) {
    if (role === 'GUEST') {
      sidebarBadge.textContent = 'Guest View';
      sidebarBadge.className =
        'text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-200 text-slate-700';
    } else if (role === 'STUDENT') {
      sidebarBadge.textContent = 'Student Verified';
      sidebarBadge.className =
        'text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-teal-600 text-white';
    } else if (role === 'TEACHER') {
      sidebarBadge.textContent = 'Teacher Verified';
      sidebarBadge.className =
        'text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-sky-600 text-white';
    } else if (role === 'ADMIN') {
      sidebarBadge.textContent = 'Admin Verified';
      sidebarBadge.className =
        'text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-900 text-amber-300';
    }
  }
}

function syncProfileScopeWithSession(session: AuthenticatedUserSession | null) {
  const win = window as unknown as Record<string, any>;
  if (!session) {
    if (win.appState) {
      win.appState.portalRole = 'guest';
    }
    return;
  }

  if (session.role === 'STUDENT') {
    const stuId = session.studentId || 'zaid';
    setActiveStudentProfile(stuId);
    const sibIndex = stuId === 'maryam' ? 1 : stuId === 'bilal' ? 2 : 0;
    if (win.appState) {
      win.appState.portalRole = 'student';
      win.appState.activeSiblingIndex = sibIndex;
    }
    if (typeof win.selectSiblingAccount === 'function') {
      try {
        win.selectSiblingAccount(sibIndex);
      } catch {
        // ignore
      }
    }
  } else if (session.role === 'TEACHER') {
    const tchId = session.teacherId || 'qari_abdullah';
    setActiveTeacherProfile(tchId);
    if (win.appState) {
      win.appState.portalRole = 'teacher';
    }
  } else if (session.role === 'ADMIN') {
    if (win.appState) {
      win.appState.portalRole = 'admin';
    }
  }
}

export function loginWithRbacCredentials(
  identifier: string,
  passwordOrPin: string
): { ok: boolean; session: AuthenticatedUserSession | null; error: string | null } {
  const customAccounts = loadCustomRegisteredAccounts();
  const result = authenticateRbacCredentials(identifier, passwordOrPin, customAccounts);

  if (!result.ok || !result.session) {
    return result;
  }

  currentUserSession = result.session;
  currentAuthPromptMessage = null;
  savePersistedSession(currentUserSession);
  syncProfileScopeWithSession(currentUserSession);
  enforceStrictDomIsolation();
  notifyRbacListeners();

  // Automatically navigate to the user's authorized portal
  const win = window as unknown as Record<string, any>;
  if (typeof win.switchMainTab === 'function') {
    win.switchMainTab('portal');
  }

  return result;
}

export function setAuthenticatedSessionDirect(session: AuthenticatedUserSession) {
  currentUserSession = session;
  currentAuthPromptMessage = null;
  savePersistedSession(currentUserSession);
  syncProfileScopeWithSession(currentUserSession);
  enforceStrictDomIsolation();
  notifyRbacListeners();
}

export function logoutRbacSession() {
  currentUserSession = null;
  currentAuthPromptMessage = null;
  currentActiveView = 'home';
  savePersistedSession(null);
  syncProfileScopeWithSession(null);
  enforceStrictDomIsolation();
  notifyRbacListeners();

  const win = window as unknown as Record<string, any>;
  if (typeof win.__origSwitchMainTab === 'function') {
    win.__origSwitchMainTab('home');
  } else {
    document.querySelectorAll('.main-tab-view').forEach((el) => el.classList.add('hidden'));
    document.getElementById('tab-home')?.classList.remove('hidden');
  }

  if (typeof win.showToast === 'function') {
    win.showToast('Signed out cleanly. Redirected to Public Home.', 'teal');
  }
}

export function openLoginModalWithPrompt(
  promptMessage: string = 'Please sign in to access this section.',
  preferredRole: 'student' | 'teacher' | 'admin' = 'student'
) {
  currentAuthPromptMessage = promptMessage;
  notifyRbacListeners();
  window.dispatchEvent(
    new CustomEvent('noorly:zero-trust-auth-modal', {
      detail: {
        open: true,
        mode: 'login',
        role: preferredRole,
        promptMessage,
      },
    })
  );
}

export function clearAuthPromptMessage() {
  currentAuthPromptMessage = null;
  notifyRbacListeners();
}

export function attemptGuardedNavigation(targetView: RbacTargetView): NavigationGuardDecision {
  const snap = getRbacSnapshot();
  const decision = guardNavigation(snap.role, targetView);

  if (!decision.allowed) {
    if (decision.requireAuthModal) {
      openLoginModalWithPrompt(
        decision.authModalMessage || 'Please sign in to access this section.'
      );
    } else if (decision.authModalMessage) {
      const win = window as unknown as Record<string, any>;
      if (typeof win.showToast === 'function') {
        win.showToast(decision.authModalMessage, 'rose');
      }
    }
    return decision;
  }

  return decision;
}

let isRbacInitialized = false;

export function initializeRbacSecuritySystem() {
  if (isRbacInitialized) return;
  isRbacInitialized = true;

  currentUserSession = loadPersistedSession();
  syncProfileScopeWithSession(currentUserSession);
  enforceStrictDomIsolation();

  const win = window as unknown as Record<string, any>;

  // Hook switchMainTab with strict route guard
  const origSwitchMainTab = win.switchMainTab;
  if (typeof origSwitchMainTab === 'function') {
    win.__origSwitchMainTab = origSwitchMainTab;
  }

  win.switchMainTab = (tabId: string) => {
    const normalizedTab = (
      tabId === 'worship' || tabId === 'studio' || tabId === 'portal' ? tabId : 'home'
    ) as RbacTargetView;

    const decision = attemptGuardedNavigation(normalizedTab);
    if (!decision.allowed) {
      // Keep user on current public view (or redirect to home if currently on a restricted tab)
      if (currentActiveView === 'studio' || currentActiveView === 'portal') {
        currentActiveView = 'home';
        if (typeof win.__origSwitchMainTab === 'function') {
          win.__origSwitchMainTab('home');
        }
      }
      enforceStrictDomIsolation();
      notifyRbacListeners();
      return;
    }

    currentActiveView = decision.redirectView;
    enforceStrictDomIsolation();
    if (typeof win.__origSwitchMainTab === 'function') {
      win.__origSwitchMainTab(decision.redirectView);
    }
    enforceStrictDomIsolation();
    notifyRbacListeners();
  };

  // Hook switchPortalRole to block unauthorized cross-role portal switching
  const origSwitchPortalRole = win.switchPortalRole;
  win.switchPortalRole = (requestedRole: string) => {
    const targetSub: RbacTargetView =
      requestedRole === 'admin'
        ? 'admin_portal'
        : requestedRole === 'teacher'
        ? 'teacher_portal'
        : 'student_portal';

    const decision = attemptGuardedNavigation(targetSub);
    if (!decision.allowed) {
      enforceStrictDomIsolation();
      return;
    }

    if (typeof origSwitchPortalRole === 'function' && decision.allowedPortalSubView) {
      origSwitchPortalRole(decision.allowedPortalSubView);
    }
    enforceStrictDomIsolation();
    notifyRbacListeners();
  };

  // Hook openAdminDirectControl & handleHeaderAdminSecretClick to always require Admin login
  win.openAdminDirectControl = () => {
    const snap = getRbacSnapshot();
    if (snap.role === 'ADMIN') {
      win.switchMainTab('portal');
      return;
    }
    openLoginModalWithPrompt('Please sign in as an Administrator to access this section.', 'admin');
  };

  win.handleHeaderAdminSecretClick = () => {
    win.openAdminDirectControl();
  };

  // Hook global signOut functions to logoutRbacSession
  const origSignOut = win.signOutFirebaseUser;
  win.signOutFirebaseUser = async () => {
    logoutRbacSession();
    if (typeof origSignOut === 'function') {
      try {
        await origSignOut();
      } catch {
        // ignore
      }
    }
  };

  win.logoutUser = () => {
    logoutRbacSession();
  };

  // Ensure initial tab is safe for current role
  if (getRbacSnapshot().role === 'GUEST') {
    currentActiveView = 'home';
    if (typeof win.__origSwitchMainTab === 'function') {
      win.__origSwitchMainTab('home');
    }
  }
}
