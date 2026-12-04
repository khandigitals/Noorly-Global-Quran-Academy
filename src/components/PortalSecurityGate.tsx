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
import {
  getRbacSnapshot,
  subscribeRbacAuth,
  enforceStrictDomIsolation,
  logoutRbacSession,
  setAuthenticatedSessionDirect,
  type RbacAuthSnapshot,
} from '../services/rbacAuthService';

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
  const [rbacSnap, setRbacSnap] = useState<RbacAuthSnapshot>(() => getRbacSnapshot());
  const [resendCooldown, setResendCooldown] = useState(0);
  const [actionMsg, setActionMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  // Google profile completion state when rendered inline in portal
  const [gName, setGName] = useState('');
  const [gPhone, setGPhone] = useState('');
  const [gRole, setGRole] = useState<PublicRegistrableRole>('student');
  const [gHoneypot, setGHoneypot] = useState('');

  useEffect(() => {
    return subscribeRbacAuth((next) => {
      setRbacSnap({ ...next });
    });
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setInterval(() => {
      setResendCooldown(getVerificationCooldownRemaining());
    }, 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

  // Synchronize Firebase Auth verified sessions into RBAC session & enforce strict DOM isolation
  useEffect(() => {
    if (snap.firebaseUser && !rbacSnap.currentUser) {
      if (snap.gate === 'admin_active') {
        setAuthenticatedSessionDirect({
          uid: snap.firebaseUser.uid,
          role: 'ADMIN',
          email: snap.firebaseUser.email || 'admin@noorly.academy',
          username: 'admin',
          displayName: snap.profile?.displayName || snap.firebaseUser.displayName || 'Administrator',
          loginAtIso: new Date().toISOString(),
        });
      } else if (snap.gate === 'teacher_active') {
        setAuthenticatedSessionDirect({
          uid: snap.firebaseUser.uid,
          role: 'TEACHER',
          email: snap.firebaseUser.email || 'abdullah@noorly.academy',
          username: 'qari_abdullah',
          displayName: snap.profile?.displayName || snap.firebaseUser.displayName || 'Qari Abdullah Al-Makki',
          teacherId: 'qari_abdullah',
          loginAtIso: new Date().toISOString(),
        });
      } else if (snap.gate === 'student_active') {
        setAuthenticatedSessionDirect({
          uid: snap.firebaseUser.uid,
          role: 'STUDENT',
          email: snap.firebaseUser.email || 'zaid@noorly.academy',
          username: 'zaid',
          displayName: snap.profile?.displayName || snap.firebaseUser.displayName || 'Zaid Ahmed',
          studentId: 'zaid',
          loginAtIso: new Date().toISOString(),
        });
      }
    }
    enforceStrictDomIsolation();
  }, [snap.gate, snap.isVerifiedAdmin, snap.firebaseUser, snap.profile, rbacSnap.currentUser]);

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
    logoutRbacSession();
    try {
      await signOutZeroTrustUser();
    } catch {
      // ignore
    }
  };

  // If authenticated via RBAC (STUDENT, TEACHER, or ADMIN), render the active session header & prominent Logout button
  if (rbacSnap.currentUser) {
    const u = rbacSnap.currentUser;
    const roleTitle =
      u.role === 'ADMIN'
        ? 'Verified Executive Administrator (ADMIN)'
        : u.role === 'TEACHER'
        ? 'Approved Certified Teacher (TEACHER)'
        : 'Verified Active Student (STUDENT)';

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
                <span data-testid="active-session-user-name" className="text-sm font-extrabold text-white">
                  {u.displayName}
                </span>
                <span
                  data-testid="active-session-role-badge"
                  className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-extrabold uppercase"
                >
                  {roleTitle}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5">
                {u.email} · Strict RBAC View Isolation Active ({u.role})
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="zt-session-signout-btn"
            onClick={handleSignOut}
            className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center gap-1.5 self-start sm:self-auto shadow-sm transition"
          >
            <i className="fa-solid fa-right-from-bracket" />
            <span>Logout</span>
          </button>
        </div>

        {/* Admin-Only Real-Time Firestore Users, Teacher Approval & Kill-Switch Console */}
        {u.role === 'ADMIN' && <AdminLiveUsersAndAuditPanel />}
      </div>
    );
  }

  if (snap.gate === 'loading') {
    return (
      <div className="bg-white rounded-3xl p-8 border border-slate-200/80 shadow-soft text-center space-y-2">
        <i className="fa-solid fa-spinner fa-spin text-2xl text-teal-600" />
        <p className="text-xs font-bold text-slate-600">
          Verifying Authentication & Role-Based Access Control...
        </p>
      </div>
    );
  }

  // KILL-SWITCH REVOKED SCREEN (SUSPENDED OR REJECTED)
  if (snap.gate === 'revoked_suspended' || snap.gate === 'revoked_rejected') {
    document.getElementById('portal-unauthenticated-guard')?.classList.add('hidden');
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

  // When #portal-unauthenticated-guard is present in index.html, let it serve as the unified guest gate
  if (typeof document !== 'undefined' && document.getElementById('portal-unauthenticated-guard')) {
    document.getElementById('portal-unauthenticated-guard')?.classList.remove('hidden');
    return null;
  }

  // Fallback UNAUTHENTICATED GUEST GATE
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
            Strict Role-Based Access Control (RBAC)
          </span>
          <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900">
            Please sign in to access this section.
          </h3>
          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
            Student, Teacher, and Executive Admin portals are strictly isolated. Sign in with your
            verified account credentials to access your role-specific dashboard.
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
