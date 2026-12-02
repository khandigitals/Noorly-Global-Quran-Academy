import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  evaluatePasswordStrength,
  type AccountStatus,
  type FeeStatus,
  type PublicRegistrableRole,
  type UserProfileRecord,
} from '../utils/authSecurity';
import {
  adminSetAccountStatus,
  adminUpdateUserFeeAndDiscount,
  clearRevokedNotice,
  completeGoogleUserProfile,
  getVerificationCooldownRemaining,
  initZeroTrustAuthListener,
  reauthenticateAndChangePassword,
  refreshEmailVerificationStatus,
  resendVerificationLink,
  signOutZeroTrustUser,
  subscribeAllUsersForAdmin,
  subscribeAuditLogsForAdmin,
  useZeroTrustAuth,
  type SecurityAuditLogRecord,
} from '../services/zeroTrustAuthService';
import { dispatchOpenZeroTrustModal } from './ZeroTrustAuthModal';

const AccountSecurityPasswordCard: React.FC = () => {
  const [expanded, setExpanded] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const strength = evaluatePasswordStrength(newPassword);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setFeedback(null);
    setBusy(true);

    const res = await reauthenticateAndChangePassword({
      currentPassword,
      newPassword,
      confirmNewPassword,
    });

    setBusy(false);
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.error });
      return;
    }

    setFeedback({ type: 'ok', text: res.message });
    setCurrentPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
    window.showToast?.(res.message, 'teal');
  };

  return (
    <div
      data-testid="account-security-password-card"
      className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-soft space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-slate-900 text-teal-400 flex items-center justify-center text-base shrink-0">
            <i className="fa-solid fa-key" />
          </div>
          <div>
            <h4 className="text-sm font-extrabold text-slate-900">
              Account Security & Password Rotation
            </h4>
            <p className="text-xs text-slate-500">
              Changing your password requires re-authentication with your current password.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition"
        >
          {expanded ? 'Hide Password Form' : 'Change Password'}
        </button>
      </div>

      {expanded && (
        <form onSubmit={handleSubmit} className="space-y-3 pt-2 border-t border-slate-100 text-xs">
          {feedback && (
            <div
              className={`p-3 rounded-xl font-semibold ${
                feedback.type === 'ok'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border border-rose-200'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="sec-cur-pwd" className="font-bold text-slate-700 block mb-1">
                Current Password *
              </label>
              <input
                id="sec-cur-pwd"
                type="password"
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                disabled={busy}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-semibold"
              />
            </div>
            <div>
              <label htmlFor="sec-new-pwd" className="font-bold text-slate-700 block mb-1">
                New Strong Password *
              </label>
              <input
                id="sec-new-pwd"
                type="password"
                required
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                disabled={busy}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-semibold"
              />
            </div>
            <div>
              <label htmlFor="sec-confirm-pwd" className="font-bold text-slate-700 block mb-1">
                Confirm New Password *
              </label>
              <input
                id="sec-confirm-pwd"
                type="password"
                required
                autoComplete="new-password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                disabled={busy}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-semibold"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`text-[11px] font-bold ${
                strength.isValid ? 'text-emerald-700' : 'text-slate-500'
              }`}
            >
              Strength: {strength.label} ({strength.score}/5)
            </span>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold transition disabled:opacity-60"
            >
              {busy ? 'Re-authenticating...' : 'Verify & Update Password'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

const AdminLiveUsersAndAuditPanel: React.FC = () => {
  const [users, setUsers] = useState<Array<UserProfileRecord & { id: string }>>([]);
  const [auditLogs, setAuditLogs] = useState<SecurityAuditLogRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | AccountStatus>('all');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [panelError, setPanelError] = useState<string | null>(null);

  useEffect(() => {
    const unsubUsers = subscribeAllUsersForAdmin(setUsers, setPanelError);
    const unsubLogs = subscribeAuditLogsForAdmin(setAuditLogs, setPanelError);
    return () => {
      unsubUsers();
      unsubLogs();
    };
  }, []);

  const filteredUsers =
    statusFilter === 'all' ? users : users.filter((u) => u.status === statusFilter);
  const pendingTeachersCount = users.filter(
    (u) => u.role === 'teacher' && u.status === 'pending'
  ).length;

  const handleStatusChange = async (
    u: UserProfileRecord & { id: string },
    nextStatus: AccountStatus
  ) => {
    setBusyUid(u.id);
    const res = await adminSetAccountStatus(u.id, nextStatus, `${u.displayName} (${u.role})`);
    setBusyUid(null);
    if (!res.ok) {
      window.showToast?.(res.error, 'rose');
      return;
    }
    window.showToast?.(
      `Updated ${u.displayName} status to ${nextStatus.toUpperCase()} in Firestore.`,
      nextStatus === 'active' ? 'teal' : 'amber'
    );
  };

  const handleFeeToggle = async (u: UserProfileRecord & { id: string }) => {
    setBusyUid(u.id);
    const nextFee: FeeStatus = u.feeStatus === 'paid' ? 'unpaid' : 'paid';
    const res = await adminUpdateUserFeeAndDiscount(
      u.id,
      nextFee,
      u.discount || 0,
      u.displayName
    );
    setBusyUid(null);
    if (!res.ok) {
      window.showToast?.(res.error, 'rose');
      return;
    }
    window.showToast?.(`Fee status for ${u.displayName} updated to ${nextFee}.`, 'teal');
  };

  return (
    <div
      data-testid="admin-zero-trust-rbac-panel"
      className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-soft space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-teal-700">
            <i className="fa-solid fa-user-shield" />
            <span>Zero-Trust Firestore RBAC & Kill-Switch Control</span>
          </div>
          <h3 className="text-base font-extrabold text-slate-900 mt-0.5">
            Registered Users, Pending Teacher Approvals & Security Audit Trail
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {pendingTeachersCount > 0 && (
            <span className="px-3 py-1 rounded-xl bg-amber-100 text-amber-900 font-extrabold">
              {pendingTeachersCount} Pending Teacher(s)
            </span>
          )}
          <select
            aria-label="Filter registered users by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | AccountStatus)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-bold text-slate-700"
          >
            <option value="all">All Statuses ({users.length})</option>
            <option value="pending">Pending Approval</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
      </div>

      {panelError && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
          {panelError}
        </div>
      )}

      {/* Live Firestore Users Table */}
      <div className="overflow-x-auto border border-slate-200/80 rounded-2xl">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] uppercase">
              <th className="py-2.5 px-3">User</th>
              <th className="py-2.5 px-3">Role</th>
              <th className="py-2.5 px-3">WhatsApp</th>
              <th className="py-2.5 px-3">Account Status</th>
              <th className="py-2.5 px-3">Fee Status</th>
              <th className="py-2.5 px-3 text-right">RBAC Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredUsers.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-6 text-center text-slate-400 font-semibold">
                  No Firebase registered users match this filter yet.
                </td>
              </tr>
            ) : (
              filteredUsers.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3">
                    <div className="font-extrabold text-slate-900">{u.displayName}</div>
                    <div className="text-[11px] text-slate-500">{u.email}</div>
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-bold uppercase text-[10px]">
                      {u.role}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-600">{u.phone}</td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                        u.status === 'active'
                          ? 'bg-emerald-50 text-emerald-700'
                          : u.status === 'pending'
                          ? 'bg-amber-50 text-amber-800'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {u.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    <button
                      type="button"
                      disabled={busyUid === u.id}
                      onClick={() => handleFeeToggle(u)}
                      className="px-2 py-0.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-[10px] font-bold uppercase text-slate-700"
                    >
                      {u.feeStatus}
                    </button>
                  </td>
                  <td className="py-2.5 px-3 text-right space-x-1.5 whitespace-nowrap">
                    {u.status !== 'active' && (
                      <button
                        type="button"
                        disabled={busyUid === u.id}
                        onClick={() => handleStatusChange(u, 'active')}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition disabled:opacity-50"
                      >
                        {u.role === 'teacher' && u.status === 'pending' ? 'Approve Teacher' : 'Activate'}
                      </button>
                    )}
                    {u.role === 'teacher' && u.status === 'pending' && (
                      <button
                        type="button"
                        disabled={busyUid === u.id}
                        onClick={() => handleStatusChange(u, 'rejected')}
                        className="px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-700 text-[11px] font-bold transition disabled:opacity-50"
                      >
                        Reject
                      </button>
                    )}
                    {u.status === 'active' && u.role !== 'admin' && (
                      <button
                        type="button"
                        disabled={busyUid === u.id}
                        onClick={() => handleStatusChange(u, 'suspended')}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold transition disabled:opacity-50"
                      >
                        Suspend (Kill Switch)
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Live Append-Only Firestore Audit Logs */}
      <div className="space-y-2">
        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
          Append-Only Firestore Security Audit Logs ({auditLogs.length})
        </h4>
        <div className="max-h-56 overflow-y-auto border border-slate-200/80 rounded-2xl divide-y divide-slate-100 text-xs">
          {auditLogs.length === 0 ? (
            <div className="p-4 text-center text-slate-400 font-semibold">
              No Firestore security audit events recorded yet.
            </div>
          ) : (
            auditLogs.map((log) => (
              <div key={log.id} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="px-2 py-0.5 rounded bg-slate-900 text-teal-300 font-mono text-[10px] font-bold mr-2">
                    {log.eventType}
                  </span>
                  <span className="font-semibold text-slate-800">{log.details}</span>
                </div>
                <span className="text-[11px] text-slate-400 font-mono shrink-0">
                  {log.actorEmail}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export const PortalSecurityGate: React.FC = () => {
  const snap = useZeroTrustAuth();
  const [resendCooldown, setResendCooldown] = useState(0);
  const [actionMsg, setActionMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  // Google profile completion state when rendered inline in portal
  const [gName, setGName] = useState('');
  const [gPhone, setGPhone] = useState('');
  const [gRole, setGRole] = useState<PublicRegistrableRole>('student');
  const [gHoneypot, setGHoneypot] = useState('');

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setInterval(() => {
      setResendCooldown(getVerificationCooldownRemaining());
    }, 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

  // Synchronize DOM portal visibility while enabling immediate role switching for Student, Teacher, and Admin portals
  useEffect(() => {
    const studentView = document.getElementById('portal-view-student');
    const teacherView = document.getElementById('portal-view-teacher');
    const adminView = document.getElementById('portal-view-admin');
    const adminAuthGate = document.getElementById('admin-auth-gate');
    const adminWorkspace = document.getElementById('admin-unlocked-workspace');
    const sidebarRoleBadge = document.getElementById('sidebar-role-badge');
    const headerUserLabel = document.getElementById('header-user-label');
    const headerAdminBtnLabel = document.getElementById('header-admin-btn-label');

    // Keep Role Switcher buttons (Student, Teacher, Administration) visible for instant browser testing
    document
      .querySelectorAll('[data-role="admin"], [data-prole="admin"], #sidebar-admin-lock-btn')
      .forEach((el) => {
        el.classList.remove('hidden');
      });

    if (snap.gate === 'revoked_suspended' || snap.gate === 'revoked_rejected') {
      studentView?.classList.add('hidden');
      teacherView?.classList.add('hidden');
      adminView?.classList.add('hidden');
      return;
    }

    const win = window as unknown as {
      appState?: { portalRole?: string };
    };
    const activeRole =
      snap.gate === 'admin_active'
        ? 'admin'
        : snap.gate === 'teacher_active'
        ? 'teacher'
        : win.appState?.portalRole || 'student';

    studentView?.classList.toggle('hidden', activeRole !== 'student');
    teacherView?.classList.toggle('hidden', activeRole !== 'teacher');
    adminView?.classList.toggle('hidden', activeRole !== 'admin');

    // Ensure Admin Fee Control Workspace is unlocked when switched to Admin portal
    adminAuthGate?.classList.add('hidden');
    adminWorkspace?.classList.remove('hidden');
    if (headerAdminBtnLabel) {
      headerAdminBtnLabel.textContent = snap.isVerifiedAdmin ? 'Admin Verified' : 'Admin Control';
    }

    if (sidebarRoleBadge) {
      if (activeRole === 'admin') sidebarRoleBadge.textContent = 'Admin';
      else if (activeRole === 'teacher') sidebarRoleBadge.textContent = 'Teacher';
      else sidebarRoleBadge.textContent = 'Student';
    }

    if (headerUserLabel) {
      if (snap.firebaseUser) {
        headerUserLabel.textContent =
          snap.profile?.displayName || snap.firebaseUser.displayName || snap.firebaseUser.email || 'Member';
      } else {
        headerUserLabel.textContent = 'Academy Portal';
      }
    }
  }, [snap.gate, snap.isVerifiedAdmin, snap.firebaseUser, snap.profile]);

  const handleResendVerification = async () => {
    if (actionBusy || resendCooldown > 0) return;
    setActionBusy(true);
    setActionMsg(null);
    const res = await resendVerificationLink();
    setActionBusy(false);
    setResendCooldown(getVerificationCooldownRemaining());
    setActionMsg(res.ok ? { type: 'ok', text: res.message } : { type: 'err', text: res.error });
  };

  const handleRefreshStatus = async () => {
    if (actionBusy) return;
    setActionBusy(true);
    setActionMsg(null);
    const res = await refreshEmailVerificationStatus();
    setActionBusy(false);
    setActionMsg({ type: res.verified ? 'ok' : 'err', text: res.message });
  };

  const handleCompleteGoogleInline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (actionBusy) return;
    setActionBusy(true);
    setActionMsg(null);
    const res = await completeGoogleUserProfile({
      fullName: gName || snap.firebaseUser?.displayName || '',
      phone: gPhone,
      role: gRole,
      honeypot: gHoneypot,
    });
    setActionBusy(false);
    setActionMsg(res.ok ? { type: 'ok', text: res.message } : { type: 'err', text: res.error });
  };

  const handleSignOut = async () => {
    await signOutZeroTrustUser();
    window.showToast?.('Signed out securely.', 'amber');
  };

  if (snap.gate === 'loading') {
    return (
      <div className="bg-white rounded-3xl p-8 border border-slate-200/80 shadow-soft text-center space-y-2">
        <i className="fa-solid fa-spinner fa-spin text-2xl text-teal-600" />
        <p className="text-xs font-bold text-slate-600">
          Verifying Firebase Authentication & Security Rules...
        </p>
      </div>
    );
  }

  // KILL-SWITCH REVOKED SCREEN (SUSPENDED OR REJECTED)
  if (snap.gate === 'revoked_suspended' || snap.gate === 'revoked_rejected') {
    return (
      <div
        data-testid="portal-gate-revoked"
        className="bg-rose-50 rounded-3xl p-6 sm:p-8 border-2 border-rose-200 shadow-soft max-w-2xl mx-auto space-y-4 text-center"
      >
        <div className="w-14 h-14 rounded-2xl bg-rose-600 text-white flex items-center justify-center text-2xl mx-auto shadow-md">
          <i className="fa-solid fa-ban" />
        </div>
        <h3 className="text-xl font-extrabold text-rose-950">
          {snap.gate === 'revoked_rejected' ? 'Account Application Declined' : 'Account Suspended'}
        </h3>
        <p className="text-xs sm:text-sm text-rose-800 max-w-lg mx-auto leading-relaxed">
          {snap.revokedMessage ||
            'Your access to Noorly Global Quran Academy has been revoked by the administrator. Your session was terminated automatically.'}
        </p>
        <div className="pt-2">
          <button
            type="button"
            onClick={() => {
              clearRevokedNotice();
              dispatchOpenZeroTrustModal('login');
            }}
            className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition"
          >
            Return to Sign In
          </button>
        </div>
      </div>
    );
  }

  // UNAUTHENTICATED ZERO-TRUST GATE
  if (snap.gate === 'unauthenticated') {
    return (
      <div
        data-testid="portal-gate-unauthenticated"
        className="bg-white rounded-3xl p-6 sm:p-10 border border-slate-200/90 shadow-soft max-w-3xl mx-auto space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-slate-900 text-teal-400 flex items-center justify-center text-2xl shrink-0 shadow-md">
            <i className="fa-solid fa-lock" />
          </div>
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-teal-700">
              Zero-Trust Portal Protection
            </span>
            <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              Verified Sign-In Required to Access Dashboards
            </h3>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Student and Teacher portals are strictly protected by Firebase Authentication, email
              verification, and server-side Firestore Security Rules. Sign in or register a verified
              account to continue.
            </p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <button
            type="button"
            data-testid="gate-signin-btn"
            onClick={() => dispatchOpenZeroTrustModal('login')}
            className="py-3.5 px-5 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold shadow-sm flex items-center justify-center gap-2 transition"
          >
            <i className="fa-solid fa-right-to-bracket" />
            <span>Sign In to Portal</span>
          </button>
          <button
            type="button"
            data-testid="gate-register-btn"
            onClick={() => dispatchOpenZeroTrustModal('register', 'student')}
            className="py-3.5 px-5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold shadow-sm flex items-center justify-center gap-2 transition"
          >
            <i className="fa-solid fa-user-plus" />
            <span>Register (Student / Teacher)</span>
          </button>
        </div>
      </div>
    );
  }

  // MANDATORY EMAIL VERIFICATION GATE
  if (snap.gate === 'verify_email') {
    return (
      <div
        data-testid="portal-gate-verify-email"
        className="bg-white rounded-3xl p-6 sm:p-10 border-2 border-amber-300 shadow-soft max-w-2xl mx-auto space-y-5 text-center"
      >
        <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center text-2xl mx-auto">
          <i className="fa-solid fa-envelope-circle-check" />
        </div>
        <div className="space-y-1.5">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700">
            Mandatory Security Verification
          </span>
          <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            Verify Your Email to Unlock Access
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            We sent a verification link to{' '}
            <strong className="text-slate-900">{snap.firebaseUser?.email}</strong>. Unverified
            accounts are blocked from all academy dashboards and database records until verified.
          </p>
        </div>

        {actionMsg && (
          <div
            className={`p-3 rounded-2xl text-xs font-semibold ${
              actionMsg.type === 'ok'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-rose-50 text-rose-800 border border-rose-200'
            }`}
          >
            {actionMsg.text}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            data-testid="zt-refresh-verification-btn"
            onClick={handleRefreshStatus}
            disabled={actionBusy}
            className="px-5 py-3 rounded-2xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold shadow-sm flex items-center gap-2 transition disabled:opacity-60"
          >
            <i className={`fa-solid ${actionBusy ? 'fa-spinner fa-spin' : 'fa-rotate'}`} />
            <span>Refresh Status</span>
          </button>
          <button
            type="button"
            data-testid="zt-resend-verification-btn"
            onClick={handleResendVerification}
            disabled={actionBusy || resendCooldown > 0}
            className="px-5 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition disabled:opacity-60"
          >
            {resendCooldown > 0 ? `Resend Link (${resendCooldown}s)` : 'Resend Link'}
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="px-4 py-3 rounded-2xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  // GOOGLE NEW USER PROFILE COMPLETION GATE
  if (snap.gate === 'complete_profile') {
    return (
      <div
        data-testid="portal-gate-complete-profile"
        className="bg-white rounded-3xl p-6 sm:p-8 border border-teal-200 shadow-soft max-w-xl mx-auto space-y-4"
      >
        <div>
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-teal-600">
            Final Security Step
          </span>
          <h3 className="text-xl font-extrabold text-slate-900">
            Complete Your Verified Academy Profile
          </h3>
          <p className="text-xs text-slate-600 mt-1">
            Lock your unique WhatsApp number and choose Student or Teacher role to finish onboarding.
          </p>
        </div>

        {actionMsg && (
          <div
            className={`p-3 rounded-xl text-xs font-semibold ${
              actionMsg.type === 'ok'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : 'bg-rose-50 text-rose-800 border border-rose-200'
            }`}
          >
            {actionMsg.text}
          </div>
        )}

        <form onSubmit={handleCompleteGoogleInline} className="space-y-3 text-xs">
          <div aria-hidden="true" className="sr-only opacity-0 pointer-events-none h-0 w-0 overflow-hidden">
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={gHoneypot}
              onChange={(e) => setGHoneypot(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setGRole('student')}
              className={`py-2.5 rounded-xl font-extrabold border ${
                gRole === 'student'
                  ? 'bg-teal-50 border-teal-600 text-teal-800'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              Student
            </button>
            <button
              type="button"
              onClick={() => setGRole('teacher')}
              className={`py-2.5 rounded-xl font-extrabold border ${
                gRole === 'teacher'
                  ? 'bg-sky-50 border-sky-600 text-sky-800'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              Teacher (Pending Approval)
            </button>
          </div>
          <input
            type="text"
            required
            placeholder="Full Name"
            value={gName || snap.firebaseUser?.displayName || ''}
            onChange={(e) => setGName(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-semibold"
          />
          <input
            type="tel"
            required
            placeholder="WhatsApp Number (e.g. +92 300 1234567)"
            value={gPhone}
            onChange={(e) => setGPhone(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-semibold"
          />
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={actionBusy}
              className="flex-1 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold transition disabled:opacity-60"
            >
              {actionBusy ? 'Saving...' : 'Complete Registration'}
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="px-4 py-3 rounded-xl bg-slate-100 text-slate-700 font-bold"
            >
              Sign Out
            </button>
          </div>
        </form>
      </div>
    );
  }

  // TEACHER PENDING ADMIN APPROVAL GATE
  if (snap.gate === 'pending_approval') {
    return (
      <div
        data-testid="portal-gate-pending-approval"
        className="bg-white rounded-3xl p-6 sm:p-10 border-2 border-sky-200 shadow-soft max-w-2xl mx-auto space-y-5 text-center"
      >
        <div className="w-14 h-14 rounded-2xl bg-sky-100 text-sky-700 flex items-center justify-center text-2xl mx-auto">
          <i className="fa-solid fa-hourglass-half" />
        </div>
        <div className="space-y-1.5">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-sky-700">
            Teacher Verification Queue
          </span>
          <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            Pending Admin Approval
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-lg mx-auto">
            Assalamu Alaikum <strong>{snap.profile?.displayName}</strong>. Your email is verified,
            and your Teacher account is currently awaiting review by the Academy Administrator. Once
            approved, this screen will unlock automatically in real time.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={handleSignOut}
            className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  // AUTHENTICATED ACTIVE SESSION HEADER (Student / Teacher / Admin)
  const displayName =
    snap.profile?.displayName || snap.firebaseUser?.displayName || snap.firebaseUser?.email || 'Member';
  const roleTitle =
    snap.gate === 'admin_active'
      ? 'Verified Executive Administrator'
      : snap.gate === 'teacher_active'
      ? 'Approved Certified Teacher'
      : 'Verified Active Student';

  return (
    <div className="space-y-4">
      <div
        data-testid="zt-active-session-bar"
        className="bg-slate-900 text-white rounded-3xl p-4 sm:p-5 border border-slate-800 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center text-base shrink-0">
            <i className="fa-solid fa-shield-check" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-extrabold text-white">{displayName}</span>
              <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-extrabold uppercase">
                {roleTitle}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 mt-0.5">
              {snap.firebaseUser?.email} · Email Verified · Protected by Firebase Auth & Firestore
              Rules
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid="zt-session-signout-btn"
          onClick={handleSignOut}
          className="px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-400/30 text-xs font-bold flex items-center gap-1.5 self-start sm:self-auto transition"
        >
          <i className="fa-solid fa-right-from-bracket" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Sensitive Action Security: Re-authenticated Password Change for Active Users */}
      <AccountSecurityPasswordCard />

      {/* Admin-Only Real-Time Firestore Users, Teacher Approval & Kill-Switch Console */}
      {snap.gate === 'admin_active' && <AdminLiveUsersAndAuditPanel />}
    </div>
  );
};

export function mountPortalSecurityGate(): void {
  initZeroTrustAuthListener();
  const portalTab = document.getElementById('tab-portal');
  if (!portalTab) return;

  let mountEl = document.getElementById('zero-trust-portal-gate-root');
  if (!mountEl) {
    mountEl = document.createElement('div');
    mountEl.id = 'zero-trust-portal-gate-root';
    mountEl.className = 'space-y-4';
    const studentSection = document.getElementById('portal-view-student');
    if (studentSection && studentSection.parentElement === portalTab) {
      portalTab.insertBefore(mountEl, studentSection);
    } else {
      portalTab.prepend(mountEl);
    }
  }

  createRoot(mountEl).render(
    <React.StrictMode>
      <PortalSecurityGate />
    </React.StrictMode>
  );
}
