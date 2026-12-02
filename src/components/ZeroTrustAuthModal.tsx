import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  evaluatePasswordStrength,
  type PublicRegistrableRole,
} from '../utils/authSecurity';
import {
  completeGoogleUserProfile,
  getPasswordResetCooldownRemaining,
  initZeroTrustAuthListener,
  registerUserWithEmail,
  requestPasswordResetEmail,
  signInAdminWithEmailPassword,
  signInAdminWithGooglePopup,
  signInUserWithEmail,
  signInUserWithGoogle,
  useZeroTrustAuth,
} from '../services/zeroTrustAuthService';
import {
  loginWithRbacCredentials,
  registerNewRbacAccount,
  clearAuthPromptMessage,
  getRbacSnapshot,
} from '../services/rbacAuthService';
import { VERIFIED_ACADEMY_ACCOUNTS } from '../utils/rbacGuardEngine';

export type AuthModalMode = 'login' | 'register' | 'reset' | 'admin' | 'google_complete';

interface ModalEventDetail {
  open: boolean;
  mode: AuthModalMode;
  role?: PublicRegistrableRole | 'admin';
  promptMessage?: string | null;
}

const MODAL_EVENT_NAME = 'noorly:zero-trust-auth-modal';

export function dispatchOpenZeroTrustModal(
  mode: AuthModalMode = 'login',
  role: PublicRegistrableRole = 'student',
  promptMessage?: string | null
) {
  window.dispatchEvent(
    new CustomEvent<ModalEventDetail>(MODAL_EVENT_NAME, {
      detail: { open: true, mode, role, promptMessage },
    })
  );
}

export function dispatchCloseZeroTrustModal() {
  window.dispatchEvent(
    new CustomEvent<ModalEventDetail>(MODAL_EVENT_NAME, {
      detail: { open: false, mode: 'login' },
    })
  );
}

export const ZeroTrustAuthModal: React.FC = () => {
  const authSnap = useZeroTrustAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState<AuthModalMode>('login');
  const [guardPrompt, setGuardPrompt] = useState<string | null>(null);

  // Shared form states
  const [role, setRole] = useState<PublicRegistrableRole>('student');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [honeypot, setHoneypot] = useState(''); // Invisible anti-bot trap

  // UI feedback states
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [resetCooldown, setResetCooldown] = useState(0);

  const pwdStrength = evaluatePasswordStrength(password);

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<ModalEventDetail>).detail;
      if (!detail) return;
      if (!detail.open) {
        setIsOpen(false);
        return;
      }
      setMode(detail.mode);
      if (detail.role === 'teacher' || detail.role === 'student') {
        setRole(detail.role);
      }
      if (detail.role === 'admin' && detail.mode === 'login') {
        setMode('admin');
      }
      setGuardPrompt(detail.promptMessage || getRbacSnapshot().authPromptMessage || null);
      setErrorMsg(null);
      setSuccessMsg(null);
      setPassword('');
      setConfirmPassword('');
      setHoneypot('');
      setResetCooldown(getPasswordResetCooldownRemaining());
      setIsOpen(true);
    };

    window.addEventListener(MODAL_EVENT_NAME, handler);
    return () => window.removeEventListener(MODAL_EVENT_NAME, handler);
  }, []);

  useEffect(() => {
    if (resetCooldown <= 0) return;
    const t = setInterval(() => {
      setResetCooldown(getPasswordResetCooldownRemaining());
    }, 1000);
    return () => clearInterval(t);
  }, [resetCooldown]);

  if (!isOpen) return null;

  const isBusy = submitting || authSnap.busy;

  const closeModal = () => {
    if (isBusy) return;
    setIsOpen(false);
    setErrorMsg(null);
    setSuccessMsg(null);
    setGuardPrompt(null);
    clearAuthPromptMessage();
  };

  const switchMode = (nextMode: AuthModalMode) => {
    if (isBusy) return;
    setMode(nextMode);
    setErrorMsg(null);
    setSuccessMsg(null);
    setPassword('');
    setConfirmPassword('');
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    // 1. First check RBAC verified credentials (supports Student, Teacher, and Admin Email/Username + Password/PIN)
    const rbacRes = loginWithRbacCredentials(email, password);
    if (rbacRes.ok && rbacRes.session) {
      setGuardPrompt(null);
      clearAuthPromptMessage();
      setIsOpen(false);
      window.showToast?.(
        `Signed in as ${rbacRes.session.displayName} (${rbacRes.session.role}).`,
        'teal'
      );
      return;
    }

    // 2. Fallback to Firebase Auth for live Firebase accounts
    setSubmitting(true);
    const res =
      mode === 'admin'
        ? await signInAdminWithEmailPassword(email, password)
        : await signInUserWithEmail(email, password);

    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(rbacRes.error || res.error);
      return;
    }

    setGuardPrompt(null);
    clearAuthPromptMessage();
    setIsOpen(false);
    window.switchMainTab?.('portal');
    window.showToast?.(
      mode === 'admin'
        ? 'Verified Administrator signed in via Firebase Authentication.'
        : 'Signed in via Firebase Authentication.',
      'teal'
    );
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    const rbacReg = registerNewRbacAccount({
      role: role === 'teacher' ? 'TEACHER' : 'STUDENT',
      displayName: fullName,
      email,
      passwordOrPin: password,
    });

    if (rbacReg.ok && rbacReg.session) {
      setGuardPrompt(null);
      clearAuthPromptMessage();
      setIsOpen(false);
      window.showToast?.(
        `Welcome ${rbacReg.session.displayName}! Verified ${rbacReg.session.role} account created.`,
        'teal'
      );
      return;
    }

    setSubmitting(true);
    const res = await registerUserWithEmail({
      fullName,
      email,
      phone,
      role,
      password,
      confirmPassword,
      honeypot,
    });

    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(rbacReg.error || res.error);
      return;
    }

    setSuccessMsg(res.message);
    window.showToast?.(res.message, 'teal');
    setTimeout(() => {
      setIsOpen(false);
      window.switchMainTab?.('portal');
    }, 700);
  };

  const handleGoogleContinue = async () => {
    if (isBusy) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);

    if (mode === 'admin') {
      const res = await signInAdminWithGooglePopup();
      setSubmitting(false);
      if (!res.ok) {
        setErrorMsg(res.error);
        return;
      }
      setIsOpen(false);
      window.switchMainTab?.('portal');
      window.showToast?.('Verified Administrator signed in with Google.', 'teal');
      return;
    }

    const res = await signInUserWithGoogle();
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }

    if (res.needsProfile) {
      setFullName(authSnap.firebaseUser?.displayName || fullName);
      setMode('google_complete');
      setSuccessMsg(
        'Google account verified! Complete your WhatsApp number and role below to lock your account.'
      );
      return;
    }

    setIsOpen(false);
    window.switchMainTab?.('portal');
    window.showToast?.('Signed in securely with Google.', 'teal');
  };

  const handleGoogleCompleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);

    const res = await completeGoogleUserProfile({
      fullName: fullName || authSnap.firebaseUser?.displayName || '',
      phone,
      role,
      honeypot,
    });

    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }

    window.showToast?.(res.message, 'teal');
    setIsOpen(false);
    window.switchMainTab?.('portal');
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy || resetCooldown > 0) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);

    const res = await requestPasswordResetEmail(email);
    setSubmitting(false);
    setResetCooldown(getPasswordResetCooldownRemaining());

    if (!res.ok) {
      setErrorMsg(res.error);
      return;
    }
    setSuccessMsg(res.message);
  };

  const strengthBarColor =
    pwdStrength.score <= 1
      ? 'bg-rose-600'
      : pwdStrength.score === 2
      ? 'bg-orange-500'
      : pwdStrength.score === 3
      ? 'bg-amber-500'
      : pwdStrength.score === 4
      ? 'bg-sky-600'
      : 'bg-emerald-600';

  return (
    <div
      id="zero-trust-auth-modal"
      data-testid="zero-trust-auth-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="zt-auth-modal-title"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeModal();
      }}
    >
      <div className="bg-white rounded-3xl w-full max-w-lg max-h-[94vh] overflow-y-auto shadow-2xl border border-slate-200/90 p-5 sm:p-6 space-y-3.5">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-teal-600">
              <i className="fa-solid fa-shield-halved" />
              <span>
                {mode === 'admin'
                  ? 'Isolated Executive Admin Auth'
                  : 'Zero-Trust Academy Authentication'}
              </span>
            </div>
            <h3 id="zt-auth-modal-title" className="text-lg sm:text-xl font-extrabold text-slate-900 mt-0.5">
              {mode === 'login' && 'Sign In to Your Academy Portal'}
              {mode === 'register' && 'Create Verified Student or Teacher Account'}
              {mode === 'reset' && 'Reset Your Account Password'}
              {mode === 'admin' && 'Administrator Firebase Sign-In'}
              {mode === 'google_complete' && 'Complete Verified Profile'}
            </h3>
          </div>
          <button
            type="button"
            onClick={closeModal}
            disabled={isBusy}
            aria-label="Close authentication modal"
            className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition disabled:opacity-50"
          >
            <i className="fa-solid fa-xmark" />
          </button>
        </div>

        {/* Public Tabs (Strictly Sign In / Register — ZERO Admin option here) */}
        {(mode === 'login' || mode === 'register' || mode === 'reset') && (
          <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-2xl">
            <button
              type="button"
              data-testid="zt-tab-register"
              onClick={() => switchMode('register')}
              disabled={isBusy}
              className={`py-2.5 rounded-xl text-xs font-extrabold transition ${
                mode === 'register'
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Register (Student / Teacher)
            </button>
            <button
              type="button"
              data-testid="zt-tab-login"
              onClick={() => switchMode('login')}
              disabled={isBusy}
              className={`py-2.5 rounded-xl text-xs font-extrabold transition ${
                mode === 'login' || mode === 'reset'
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign In
            </button>
          </div>
        )}

        {/* Route Guard Prompt Message Banner */}
        {guardPrompt && (
          <div
            role="alert"
            data-testid="rbac-guard-prompt-banner"
            className="p-3.5 rounded-2xl bg-amber-50 border-2 border-amber-400 text-amber-950 text-xs font-extrabold flex items-center gap-2.5 shadow-xs"
          >
            <i className="fa-solid fa-lock text-amber-600 text-sm shrink-0" />
            <span>{guardPrompt}</span>
          </div>
        )}

        {/* Error / Success Alerts */}
        {errorMsg && (
          <div
            role="alert"
            data-testid="zt-auth-error"
            className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2.5"
          >
            <i className="fa-solid fa-triangle-exclamation text-rose-600 mt-0.5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            data-testid="zt-auth-success"
            className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-start gap-2.5"
          >
            <i className="fa-solid fa-circle-check text-emerald-600 mt-0.5 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Continue with Google (Shown on Login, Register, Admin) */}
        {(mode === 'login' || mode === 'register' || mode === 'admin') && (
          <div className="space-y-2">
            <button
              type="button"
              data-testid="zt-google-signin-btn"
              onClick={handleGoogleContinue}
              disabled={isBusy}
              className="w-full py-2.5 px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold shadow-sm flex items-center justify-center gap-2.5 transition disabled:opacity-60"
            >
              <i className="fa-brands fa-google text-amber-400 text-sm" />
              <span>
                {isBusy
                  ? 'Authenticating with Google...'
                  : mode === 'admin'
                  ? 'Continue with Authorized Admin Google Account'
                  : 'Continue with Google (Verified Account)'}
              </span>
            </button>

            <div className="relative flex items-center">
              <div className="flex-grow border-t border-slate-200" />
              <span className="mx-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Or continue with Email / Username & Password / PIN
              </span>
              <div className="flex-grow border-t border-slate-200" />
            </div>
          </div>
        )}

        {/* MODE: SIGN IN / ADMIN SIGN IN */}
        {(mode === 'login' || mode === 'admin') && (
          <form onSubmit={handleSignInSubmit} className="space-y-3.5 text-xs" noValidate>
            {mode === 'admin' && (
              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-semibold">
                Administrator identity is verified via password/PIN and Firebase Auth. Unauthorized
                accounts cannot access Executive Administration.
              </div>
            )}

            <div>
              <label htmlFor="zt-signin-email" className="font-bold text-slate-700 block mb-1">
                Email Address or Username
              </label>
              <input
                id="zt-signin-email"
                data-testid="zt-signin-email-input"
                type="text"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={isBusy}
                placeholder="zaid@noorly.academy, qari_abdullah, or admin@noorly.academy"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="zt-signin-password" className="font-bold text-slate-700">
                  Password / PIN
                </label>
                {mode === 'login' && (
                  <button
                    type="button"
                    data-testid="zt-forgot-password-link"
                    onClick={() => switchMode('reset')}
                    className="text-[11px] font-bold text-teal-700 hover:underline"
                  >
                    Forgot Password?
                  </button>
                )}
              </div>
              <input
                id="zt-signin-password"
                data-testid="zt-signin-password-input"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isBusy}
                placeholder="Enter your password or PIN"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            {/* Verified Academy Accounts Quick-Fill Pills (Still Requires Form Submit & Password Match) */}
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                Verified Academy Credentials (Click to Autofill Email & Password):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {VERIFIED_ACADEMY_ACCOUNTS.slice(0, 7).map((acc) => (
                  <button
                    key={acc.uid}
                    type="button"
                    data-testid={`autofill-cred-${acc.username}`}
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword(acc.passwordOrPin);
                      setErrorMsg(null);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition ${
                      acc.role === 'ADMIN'
                        ? 'bg-slate-900 text-amber-300 border-slate-800 hover:bg-slate-800'
                        : acc.role === 'TEACHER'
                        ? 'bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100'
                        : 'bg-teal-50 text-teal-800 border-teal-200 hover:bg-teal-100'
                    }`}
                  >
                    {acc.role}: {acc.displayName.split(' ').slice(0, 2).join(' ')}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              data-testid="zt-signin-submit-btn"
              disabled={isBusy}
              className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold shadow-sm flex items-center justify-center gap-2 transition disabled:opacity-60"
            >
              <i className={`fa-solid ${isBusy ? 'fa-spinner fa-spin' : 'fa-right-to-bracket'}`} />
              <span>
                {isBusy
                  ? 'Verifying Credentials...'
                  : mode === 'admin'
                  ? 'Sign In as Administrator'
                  : 'Sign In Securely'}
              </span>
            </button>
          </form>
        )}

        {/* MODE: STRICT PUBLIC REGISTRATION (STUDENT OR TEACHER ONLY) */}
        {mode === 'register' && (
          <form onSubmit={handleRegisterSubmit} className="space-y-2.5 text-xs" noValidate>
            {/* Invisible Anti-Bot Honeypot Field (hidden from real users, traps automated bots) */}
            <div
              aria-hidden="true"
              className="sr-only opacity-0 pointer-events-none h-0 w-0 overflow-hidden"
            >
              <label htmlFor="zt-company-website">Leave this field empty</label>
              <input
                id="zt-company-website"
                name="company_website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />
            </div>

            {/* Strictly Student or Teacher ONLY */}
            <div>
              <span className="font-bold text-slate-700 block mb-1">
                Account Role (Public Registration)
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="zt-role-student"
                  onClick={() => setRole('student')}
                  disabled={isBusy}
                  className={`py-2 px-3 rounded-xl font-extrabold border transition flex items-center justify-center gap-1.5 ${
                    role === 'student'
                      ? 'bg-teal-50 border-teal-600 text-teal-800 shadow-xs'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <i className="fa-solid fa-user-graduate" />
                  <span>Student</span>
                </button>
                <button
                  type="button"
                  data-testid="zt-role-teacher"
                  onClick={() => setRole('teacher')}
                  disabled={isBusy}
                  className={`py-2 px-3 rounded-xl font-extrabold border transition flex items-center justify-center gap-1.5 ${
                    role === 'teacher'
                      ? 'bg-sky-50 border-sky-600 text-sky-800 shadow-xs'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <i className="fa-solid fa-chalkboard-user" />
                  <span>Teacher</span>
                </button>
              </div>
              {role === 'teacher' && (
                <p className="mt-1 text-[11px] font-semibold text-sky-700 bg-sky-50 border border-sky-200/80 rounded-xl px-3 py-1">
                  Teacher accounts start in Pending Approval status until verified by the Academy
                  Administrator.
                </p>
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="zt-reg-name" className="font-bold text-slate-700 block mb-1">
                  Full Name *
                </label>
                <input
                  id="zt-reg-name"
                  type="text"
                  required
                  maxLength={120}
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  disabled={isBusy}
                  placeholder="e.g. Ibrahim Hassan"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div>
                <label htmlFor="zt-reg-phone" className="font-bold text-slate-700 block mb-1">
                  WhatsApp / Phone Number *
                </label>
                <input
                  id="zt-reg-phone"
                  type="tel"
                  required
                  maxLength={25}
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  disabled={isBusy}
                  placeholder="+92 300 1234567"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>

            <div>
              <label htmlFor="zt-reg-email" className="font-bold text-slate-700 block mb-1">
                Email Address *
              </label>
              <input
                id="zt-reg-email"
                type="email"
                required
                maxLength={160}
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={isBusy}
                placeholder="student@example.com"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="zt-reg-password" className="font-bold text-slate-700 block mb-1">
                  Strong Password *
                </label>
                <input
                  id="zt-reg-password"
                  type="password"
                  required
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isBusy}
                  placeholder="Min 8 chars, A-z, 0-9, !@#"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div>
                <label
                  htmlFor="zt-reg-confirm-password"
                  className="font-bold text-slate-700 block mb-1"
                >
                  Confirm Password *
                </label>
                <input
                  id="zt-reg-confirm-password"
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={isBusy}
                  placeholder="Re-enter password"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>

            {/* Live Password Strength Meter */}
            <div
              data-testid="zt-password-strength-meter"
              className="p-2.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5"
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-slate-600">Password Strength</span>
                <span
                  data-testid="zt-password-strength-label"
                  className={`font-extrabold ${
                    pwdStrength.isValid ? 'text-emerald-700' : 'text-slate-700'
                  }`}
                >
                  {pwdStrength.label} ({pwdStrength.score}/5)
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {[1, 2, 3, 4, 5].map((step) => (
                  <div
                    key={step}
                    className={`h-2 rounded-full transition-colors ${
                      pwdStrength.score >= step ? strengthBarColor : 'bg-slate-200'
                    }`}
                  />
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] font-semibold">
                <span className={pwdStrength.checks.minLength ? 'text-emerald-700' : 'text-slate-400'}>
                  <i
                    className={`fa-solid mr-1 ${
                      pwdStrength.checks.minLength ? 'fa-circle-check' : 'fa-circle'
                    }`}
                  />
                  8+ chars
                </span>
                <span className={pwdStrength.checks.hasUpper ? 'text-emerald-700' : 'text-slate-400'}>
                  <i
                    className={`fa-solid mr-1 ${
                      pwdStrength.checks.hasUpper ? 'fa-circle-check' : 'fa-circle'
                    }`}
                  />
                  A-Z
                </span>
                <span className={pwdStrength.checks.hasLower ? 'text-emerald-700' : 'text-slate-400'}>
                  <i
                    className={`fa-solid mr-1 ${
                      pwdStrength.checks.hasLower ? 'fa-circle-check' : 'fa-circle'
                    }`}
                  />
                  a-z
                </span>
                <span className={pwdStrength.checks.hasNumber ? 'text-emerald-700' : 'text-slate-400'}>
                  <i
                    className={`fa-solid mr-1 ${
                      pwdStrength.checks.hasNumber ? 'fa-circle-check' : 'fa-circle'
                    }`}
                  />
                  0-9
                </span>
                <span
                  className={pwdStrength.checks.hasSpecial ? 'text-emerald-700' : 'text-slate-400'}
                >
                  <i
                    className={`fa-solid mr-1 ${
                      pwdStrength.checks.hasSpecial ? 'fa-circle-check' : 'fa-circle'
                    }`}
                  />
                  Special (!@#$%)
                </span>
              </div>
            </div>

            <button
              type="submit"
              data-testid="zt-register-submit-btn"
              disabled={isBusy}
              className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold shadow-sm flex items-center justify-center gap-2 transition disabled:opacity-60"
            >
              <i className={`fa-solid ${isBusy ? 'fa-spinner fa-spin' : 'fa-user-shield'}`} />
              <span>
                {isBusy
                  ? 'Creating & Locking Account...'
                  : `Create Verified ${role === 'teacher' ? 'Teacher' : 'Student'} Account`}
              </span>
            </button>
          </form>
        )}

        {/* MODE: REAL FORGOT PASSWORD */}
        {mode === 'reset' && (
          <form onSubmit={handleForgotPasswordSubmit} className="space-y-4 text-xs" noValidate>
            <p className="text-slate-600 leading-relaxed">
              Enter the email address associated with your academy account. If it exists, Firebase
              Authentication will send a secure password reset link.
            </p>
            <div>
              <label htmlFor="zt-reset-email" className="font-bold text-slate-700 block mb-1">
                Account Email Address
              </label>
              <input
                id="zt-reset-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={isBusy}
                placeholder="name@example.com"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => switchMode('login')}
                disabled={isBusy}
                className="px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold transition"
              >
                Back
              </button>
              <button
                type="submit"
                data-testid="zt-reset-submit-btn"
                disabled={isBusy || resetCooldown > 0}
                className="flex-1 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold shadow-sm transition disabled:opacity-60"
              >
                {resetCooldown > 0
                  ? `Wait ${resetCooldown}s to Resend`
                  : isBusy
                  ? 'Sending Reset Link...'
                  : 'Send Password Reset Link'}
              </button>
            </div>
          </form>
        )}

        {/* MODE: COMPLETE NEW GOOGLE ACCOUNT PROFILE */}
        {mode === 'google_complete' && (
          <form onSubmit={handleGoogleCompleteSubmit} className="space-y-3.5 text-xs" noValidate>
            <div aria-hidden="true" className="sr-only opacity-0 pointer-events-none h-0 w-0 overflow-hidden">
              <input
                name="company_website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
              />
            </div>

            <div>
              <span className="font-bold text-slate-700 block mb-1.5">Select Your Academy Role</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRole('student')}
                  className={`py-2.5 rounded-xl font-extrabold border ${
                    role === 'student'
                      ? 'bg-teal-50 border-teal-600 text-teal-800'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  Student
                </button>
                <button
                  type="button"
                  onClick={() => setRole('teacher')}
                  className={`py-2.5 rounded-xl font-extrabold border ${
                    role === 'teacher'
                      ? 'bg-sky-50 border-sky-600 text-sky-800'
                      : 'bg-white border-slate-200 text-slate-600'
                  }`}
                >
                  Teacher (Needs Approval)
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="zt-google-name" className="font-bold text-slate-700 block mb-1">
                Full Name *
              </label>
              <input
                id="zt-google-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                disabled={isBusy}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-semibold"
              />
            </div>

            <div>
              <label htmlFor="zt-google-phone" className="font-bold text-slate-700 block mb-1">
                Unique WhatsApp / Phone Number *
              </label>
              <input
                id="zt-google-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                disabled={isBusy}
                placeholder="+92 300 1234567"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-semibold"
              />
            </div>

            <button
              type="submit"
              disabled={isBusy}
              className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold shadow-sm transition disabled:opacity-60"
            >
              {isBusy ? 'Locking Phone & Saving Profile...' : 'Complete Verified Registration'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export function mountZeroTrustAuthModal(): void {
  initZeroTrustAuthListener();

  let rootEl = document.getElementById('zero-trust-auth-modal-root');
  if (!rootEl) {
    rootEl = document.createElement('div');
    rootEl.id = 'zero-trust-auth-modal-root';
    document.body.appendChild(rootEl);
  }

  // Override legacy global modal triggers so every button uses Zero-Trust Firebase Auth
  (window as unknown as Record<string, unknown>).openAuthModal = (
    tab: string = 'register',
    role: string = 'student'
  ) => {
    const cleanMode: AuthModalMode =
      tab === 'login' ? 'login' : tab === 'reset' ? 'reset' : 'register';
    const cleanRole: PublicRegistrableRole = role === 'teacher' ? 'teacher' : 'student';
    dispatchOpenZeroTrustModal(cleanMode, cleanRole);
  };

  (window as unknown as Record<string, unknown>).openAdminAuthModal = () => {
    dispatchOpenZeroTrustModal('admin', 'student');
  };

  createRoot(rootEl).render(
    <React.StrictMode>
      <ZeroTrustAuthModal />
    </React.StrictMode>
  );
}
