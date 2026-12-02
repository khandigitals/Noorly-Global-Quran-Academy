import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {
  EARLY_JOIN_BROADCAST_CHANNEL,
  EARLY_JOIN_DOM_EVENT,
  TeacherAttendancePayrollState,
  acknowledgeStudentEarlyJoinNotification,
  adminAssignSubstituteTeacher,
  closeTeacherPayslipModal,
  detectTeacherVideoRoomEarlyJoinAndNotifyStudent,
  getAllTeachersMonthlyPayrollSummaries,
  getTeacherAttendancePayrollState,
  getTeacherProfileById,
  getTeacherSalaryWhatsAppUrl,
  isPayrollMonthLocked,
  markPayrollMonthAsPaidAndLocked,
  openTeacherPayslipModal,
  recordTeacherCompleteSessionWithDuration,
  recordTeacherJoinScheduledSession,
  resetSampleAttendanceAndPayrollData,
  setActiveTeacherProfile,
  submitTeacherLeaveRequest,
  subscribeTeacherAttendancePayrollState,
  triggerMarkStudentAbsentVerifiedWait,
  triggerTeacherEarlyJoinWithStudentNotification,
  triggerTeacherNoShowForSession,
  updatePayrollPenaltyRules,
  updateTeacherCompensationProfile,
} from '../services/teacherAttendancePayrollService';
import {
  AttendanceStatus,
  ClassSessionAttendanceRecord,
  TeacherCompensationModel,
  getUpcomingClassStartWarning,
} from '../utils/teacherAttendancePayrollEngine';
import {
  getSubscriptionFeeState,
  subscribeSubscriptionFeeState,
} from '../services/subscriptionFeeService';
import {
  canTeacherStartLiveClass,
  maskEmailForTeacher,
  maskPhoneNumberForTeacher,
} from '../utils/subscriptionFeeEngine';
import {
  getRbacSnapshot,
  subscribeRbacAuth,
  type RbacAuthSnapshot,
} from '../services/rbacAuthService';
import { hasAccess } from '../utils/rbacGuardEngine';

function formatAttendanceBadge(status: AttendanceStatus): string {
  switch (status) {
    case 'ON_TIME':
    case 'SUBSTITUTE_COMPLETED':
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
    case 'STUDENT_NO_SHOW_TEACHER_PAID':
      return 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30';
    case 'LATE':
    case 'INCOMPLETE_EARLY_LEAVE':
      return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
    case 'TEACHER_NO_SHOW':
      return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/40';
    case 'SCHEDULED':
      return 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30';
  }
}

function showAppToast(msg: string, type: 'success' | 'error' | 'info' = 'info'): void {
  const win = window as unknown as {
    showToast?: (m: string, t?: string) => void;
  };
  if (typeof win.showToast === 'function') {
    win.showToast(msg, type);
  }
}

function ensurePortalHost(
  hostId: string,
  parentSelector: string,
  afterSelector?: string
): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  let el = document.getElementById(hostId);
  if (el) return el;
  const parent = document.querySelector(parentSelector);
  if (!parent) return null;
  el = document.createElement('div');
  el.id = hostId;
  if (afterSelector) {
    const afterEl = parent.querySelector(afterSelector);
    if (afterEl && afterEl.nextSibling) {
      parent.insertBefore(el, afterEl.nextSibling);
      return el;
    }
  }
  parent.insertBefore(el, parent.firstChild);
  return el;
}

export const TeacherAttendancePayrollCenter: React.FC = () => {
  const [tpState, setTpState] = useState<TeacherAttendancePayrollState>(() =>
    getTeacherAttendancePayrollState()
  );
  const [rbacSnap, setRbacSnap] = useState<RbacAuthSnapshot>(() => getRbacSnapshot());
  const [feeState, setFeeState] = useState(() => getSubscriptionFeeState());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Teacher leave request form state
  const [leaveSessionId, setLeaveSessionId] = useState<string>('ATT-SESS-104');
  const [leaveReason, setLeaveReason] = useState<string>('');
  const [showLeaveModal, setShowLeaveModal] = useState<boolean>(false);

  // Admin Assign Substitute modal state
  const [assignSubModalSessionId, setAssignSubModalSessionId] = useState<string | null>(null);
  const [selectedSubstituteTeacherId, setSelectedSubstituteTeacherId] = useState<string>('ustadha_fatima');
  const [autoCompleteSubOnAssign, setAutoCompleteSubOnAssign] = useState<boolean>(true);

  // Admin sub-tab inside Teacher Attendance & Payroll section
  const [adminTab, setAdminTab] = useState<
    'PAYROLL_LEDGER' | 'SUBSTITUTE_DISPATCH' | 'PENALTY_RULES' | 'SESSION_LOG'
  >('PAYROLL_LEDGER');

  // Portal hosts
  const [studentHost, setStudentHost] = useState<HTMLElement | null>(null);
  const [teacherHost, setTeacherHost] = useState<HTMLElement | null>(null);
  const [adminHost, setAdminHost] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const unsubRbac = subscribeRbacAuth((next) => {
      setRbacSnap({ ...next });
      if (next.currentUser?.role === 'TEACHER' && next.currentUser.teacherId) {
        setActiveTeacherProfile(next.currentUser.teacherId);
      }
    });
    const unsubTp = subscribeTeacherAttendancePayrollState((next) => {
      setTpState({ ...next });
    });
    const unsubFee = subscribeSubscriptionFeeState((next) => {
      setFeeState({ ...next });
    });

    const mountHosts = () => {
      setStudentHost(
        ensurePortalHost(
          'student-early-join-notification-portal-root',
          '#portal-view-student',
          '#student-fee-lock-banner-root'
        )
      );
      setTeacherHost(
        ensurePortalHost(
          'teacher-attendance-payroll-portal-root',
          '#portal-view-teacher',
          '#teacher-portal-security-root'
        )
      );
      setAdminHost(
        ensurePortalHost(
          'admin-teacher-attendance-payroll-root',
          '#admin-unlocked-workspace',
          '#admin-fee-control-dashboard-root'
        )
      );
    };

    mountHosts();
    const intervalId = window.setInterval(mountHosts, 600);
    const clockId = window.setInterval(() => setNowMs(Date.now()), 15000);

    // Real-time Student Portal listener for teacher video room early-join (>5m before scheduledStart)
    const handleEarlyJoinEvent = () => {
      setTpState({ ...getTeacherAttendancePayrollState() });
    };
    window.addEventListener(EARLY_JOIN_DOM_EVENT, handleEarlyJoinEvent);

    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel(EARLY_JOIN_BROADCAST_CHANNEL);
        bc.onmessage = () => {
          setTpState({ ...getTeacherAttendancePayrollState() });
        };
      }
    } catch {
      // Non-fatal
    }

    return () => {
      unsubRbac();
      unsubTp();
      unsubFee();
      window.clearInterval(intervalId);
      window.clearInterval(clockId);
      window.removeEventListener(EARLY_JOIN_DOM_EVENT, handleEarlyJoinEvent);
      if (bc) {
        try {
          bc.close();
        } catch {
          // Non-fatal
        }
      }
    };
  }, []);

  const activeTeacher = getTeacherProfileById(tpState.activeTeacherId);
  const allPayrollSummaries = getAllTeachersMonthlyPayrollSummaries(tpState.selectedPayrollMonth);
  const activeTeacherSummary =
    allPayrollSummaries.find((s) => s.teacherId === activeTeacher.teacherId) ||
    allPayrollSummaries[0];
  const monthLocked = isPayrollMonthLocked(tpState.selectedPayrollMonth);

  // Urgent Teacher No-Shows & Pending Leave Requests for Admin Substitute Dispatch Queue
  const urgentNoShowSessions = tpState.sessions.filter(
    (s) => s.attendanceStatus === 'TEACHER_NO_SHOW' && !s.isSubstitute
  );
  const pendingLeaves = tpState.leaveRequests.filter(
    (l) => l.status === 'PENDING_SUBSTITUTE'
  );

  // Sessions visible to the currently selected teacher (primary OR assigned as substitute)
  const teacherSessions = tpState.sessions.filter(
    (s) =>
      s.primaryTeacherId === activeTeacher.teacherId ||
      s.actualTeacherId === activeTeacher.teacherId
  );

  // Sessions for this teacher that are within 5 minutes of scheduled class start time
  const imminentTeacherSessions = teacherSessions
    .filter((s) => s.actualTeacherId === activeTeacher.teacherId)
    .map((session) => ({
      session,
      warning: getUpcomingClassStartWarning({
        session,
        nowMs,
        earlyWarningWindowMinutes: 5,
        graceMinutes: tpState.penaltyRules.graceMinutes,
      }),
    }))
    .filter((item) => item.warning.showWarningBadge);

  const handleOpenAssignSubstituteModal = (session: ClassSessionAttendanceRecord) => {
    const availableTeachers = tpState.teachers.filter(
      (t) => t.teacherId !== session.primaryTeacherId
    );
    setAssignSubModalSessionId(session.sessionId);
    if (availableTeachers.length > 0) {
      setSelectedSubstituteTeacherId(availableTeachers[0].teacherId);
    }
  };

  const handleConfirmAssignSubstitute = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignSubModalSessionId) return;
    const res = adminAssignSubstituteTeacher({
      sessionId: assignSubModalSessionId,
      substituteTeacherId: selectedSubstituteTeacherId,
      autoCompleteSession: autoCompleteSubOnAssign,
    });
    showAppToast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      setAssignSubModalSessionId(null);
    }
  };

  const handleTeacherRequestLeaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetSess =
      tpState.sessions.find((s) => s.sessionId === leaveSessionId) || tpState.sessions[0];
    const res = submitTeacherLeaveRequest({
      sessionId: targetSess?.sessionId,
      teacherId: activeTeacher.teacherId,
      studentId: targetSess?.studentId || 'zaid',
      scheduledStartIso:
        targetSess?.scheduledStart || new Date(Date.now() + 3600000).toISOString(),
      reason: leaveReason || 'Medical / Personal Leave — Requesting Badal Ustaz',
    });
    setLeaveReason('');
    setShowLeaveModal(false);
    showAppToast(
      `Leave Request (${res.leaveRequest.leaveId}) submitted for ${res.session.studentName}. Added to Admin Substitute Dispatch Queue.`,
      'info'
    );
  };

  /**
   * Teacher Dashboard Video Room Early-Join Helper:
   * Detects when a teacher joins the video room more than 5 minutes before scheduledStart
   * and triggers a real-time 'Early Join' notification to the corresponding student's portal.
   */
  const handleTeacherVideoRoomEarlyJoin = (
    session: ClassSessionAttendanceRecord,
    simulatedEarlyMinutes = 8
  ) => {
    const schedMs = Date.parse(session.scheduledStart);
    const simulatedJoinAtMs = schedMs - simulatedEarlyMinutes * 60000;
    const detection = detectTeacherVideoRoomEarlyJoinAndNotifyStudent({
      sessionId: session.sessionId,
      studentId: session.studentId,
      teacherId: activeTeacher.teacherId,
      joinedAtMs: simulatedJoinAtMs,
      minEarlyMinutesThreshold: 5,
    });
    if (detection.detectedEarlyJoin) {
      showAppToast(detection.message, 'success');
    } else {
      const res = triggerTeacherEarlyJoinWithStudentNotification({
        sessionId: session.sessionId,
        teacherId: activeTeacher.teacherId,
        minutesBeforeStart: simulatedEarlyMinutes,
      });
      showAppToast(res.message, res.ok ? 'success' : 'error');
    }
  };

  // ============================================================================
  // 1. TEACHER PORTAL: ATTENDANCE, PUNCTUALITY, SUBSTITUTE DUTY & PERSONAL PAYROLL
  // ============================================================================
  const renderTeacherAttendanceAndPayrollPortal = () => (
    <div
      data-testid="teacher-attendance-payroll-module"
      className="mb-8 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/95 p-5 sm:p-6 shadow-xl space-y-6"
    >
      {/* Visual Early-Join Warning Banner when teacher is within 5 minutes of scheduled class start time */}
      {imminentTeacherSessions.length > 0 && (
        <div
          data-testid="teacher-early-join-warning-banner"
          className="rounded-2xl border-2 border-amber-500 bg-amber-500/15 dark:bg-amber-950/50 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-md"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-extrabold shrink-0 animate-pulse">
              <i className="fa-solid fa-triangle-exclamation text-lg"></i>
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  data-testid="teacher-early-join-warning-pill"
                  className="px-2.5 py-0.5 rounded-md bg-amber-500 text-slate-950 font-extrabold text-[10px] uppercase tracking-wider"
                >
                  {imminentTeacherSessions[0].warning.badgeLabel}
                </span>
                <span className="text-xs font-extrabold text-amber-900 dark:text-amber-200">
                  Upcoming Class with {imminentTeacherSessions[0].session.studentName} (
                  {imminentTeacherSessions[0].session.courseTrack})
                </span>
              </div>
              <p className="text-xs text-amber-800 dark:text-amber-300 mt-1 font-medium">
                You are within 5 minutes of your scheduled class start time. Join early now to guarantee 100% On-Time class pay and avoid the automatic{' '}
                {tpState.penaltyRules.latePenaltyType === 'PERCENTAGE'
                  ? `${tpState.penaltyRules.latePenaltyValue}%`
                  : `$${tpState.penaltyRules.latePenaltyValue}`}{' '}
                late-class penalty deduction.
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid={`teacher-banner-join-early-btn-${imminentTeacherSessions[0].session.sessionId}`}
            disabled={monthLocked}
            onClick={() => handleTeacherVideoRoomEarlyJoin(imminentTeacherSessions[0].session, 8)}
            className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-extrabold text-xs shadow transition shrink-0 flex items-center gap-1.5"
          >
            <i className="fa-solid fa-bolt"></i>
            <span>Join Early Now &amp; Notify Student</span>
          </button>
        </div>
      )}

      {/* Top Bar: Active Teacher Switcher & Leave Request Button */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px] font-extrabold uppercase tracking-wider">
              Automated Punctuality & Verified Payroll Engine
            </span>
            <span className="px-2.5 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[10px] font-extrabold uppercase tracking-wider">
              Grace Buffer: {tpState.penaltyRules.graceMinutes}m • No-Show Cutoff:{' '}
              {tpState.penaltyRules.noShowCutoffMinutes}m
            </span>
          </div>
          <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white mt-1">
            Teacher Punctuality, Substitute Duty (Badal Ustaz) & Personal Earnings Ledger
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-slate-500">Switch Teacher View:</span>
          {tpState.teachers.map((t) => (
            <button
              key={t.teacherId}
              type="button"
              data-testid={`switch-teacher-profile-${t.teacherId}`}
              onClick={() => setActiveTeacherProfile(t.teacherId)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                t.teacherId === activeTeacher.teacherId
                  ? 'bg-emerald-700 text-white border-emerald-600 shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
              }`}
            >
              {t.teacherName.split(' ').slice(0, 2).join(' ')} ({t.compensationModel})
            </button>
          ))}

          <button
            type="button"
            data-testid="teacher-open-leave-request-btn"
            onClick={() => setShowLeaveModal(true)}
            className="px-3.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-500/30 text-xs font-extrabold transition flex items-center gap-1.5"
          >
            <i className="fa-solid fa-calendar-minus"></i>
            <span>Request Leave (Badal Ustaz)</span>
          </button>
        </div>
      </div>

      {/* Personal Monthly Earnings Breakdown Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
          <div className="text-[10px] font-bold uppercase text-slate-400">Pay Model & Rate</div>
          <div
            data-testid="teacher-personal-pay-model"
            className="text-sm font-extrabold text-slate-900 dark:text-white mt-1"
          >
            {activeTeacher.compensationModel}
          </div>
          <div className="text-[11px] text-emerald-700 dark:text-amber-400 font-semibold">
            ${activeTeacher.ratePerClass}/class
            {activeTeacher.baseMonthlySalary > 0
              ? ` + $${activeTeacher.baseMonthlySalary} base`
              : ''}
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30">
          <div className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">
            On-Time Verified
          </div>
          <div
            data-testid="teacher-personal-ontime-count"
            className="text-xl font-extrabold text-emerald-800 dark:text-emerald-200 mt-1"
          >
            {activeTeacherSummary.onTimeVerifiedClasses}
          </div>
          <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
            100% full class rate
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-teal-500/10 border border-teal-500/30">
          <div className="text-[10px] font-bold uppercase text-teal-700 dark:text-teal-300">
            Student No-Show Paid
          </div>
          <div
            data-testid="teacher-personal-student-noshow-count"
            className="text-xl font-extrabold text-teal-800 dark:text-teal-200 mt-1"
          >
            {activeTeacherSummary.studentNoShowPaidClasses}
          </div>
          <div className="text-[11px] text-teal-600 dark:text-teal-400">
            ≥{tpState.penaltyRules.studentNoShowMinWaitMinutes}m verified wait
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30">
          <div className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">
            Late Classes & Penalty
          </div>
          <div
            data-testid="teacher-personal-late-summary"
            className="text-lg font-extrabold text-amber-800 dark:text-amber-200 mt-1"
          >
            {activeTeacherSummary.lateClassesCount} ({activeTeacherSummary.totalLateMinutes}m)
          </div>
          <div className="text-[11px] font-bold text-rose-600 dark:text-rose-400">
            Deducted: -${activeTeacherSummary.totalPenaltyDeducted.toFixed(2)}
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-sky-500/10 border border-sky-500/30">
          <div className="text-[10px] font-bold uppercase text-sky-700 dark:text-sky-300">
            Substitute Covered
          </div>
          <div
            data-testid="teacher-personal-sub-covered"
            className="text-lg font-extrabold text-sky-800 dark:text-sky-200 mt-1"
          >
            {activeTeacherSummary.substituteClassesCoveredCount} classes
          </div>
          <div className="text-[11px] font-bold text-sky-700 dark:text-sky-300">
            +${activeTeacherSummary.substituteEarnings.toFixed(2)} USD
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-emerald-950 text-white border border-emerald-700/60 flex flex-col justify-between">
          <div className="text-[10px] font-bold uppercase text-amber-400">Net Payable Salary</div>
          <div
            data-testid="teacher-personal-net-payable"
            className="text-xl font-extrabold text-white mt-0.5"
          >
            ${activeTeacherSummary.netPayableSalary.toFixed(2)} {activeTeacherSummary.currency}
          </div>
          <button
            type="button"
            data-testid="teacher-open-personal-payslip-btn"
            onClick={() => openTeacherPayslipModal(activeTeacher.teacherId)}
            className="mt-1 py-1 px-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-[10px] transition"
          >
            <i className="fa-solid fa-file-invoice-dollar mr-1"></i>View Payslip
          </button>
        </div>
      </div>

      {/* Teacher Class Sessions & Punctuality Action Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-400">
              <th className="py-3 px-3">Session & Student (Masked Contact)</th>
              <th className="py-3 px-3">Role / Substitute Badge</th>
              <th className="py-3 px-3">Punctuality & Duration</th>
              <th className="py-3 px-3">Fee-Verified Token</th>
              <th className="py-3 px-3">Payout & Deduction</th>
              <th className="py-3 px-3 text-right">Live Class & Punctuality Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs">
            {teacherSessions.map((sess) => {
              const stuSub =
                feeState.subscriptions.find((s) => s.studentId === sess.studentId) ||
                feeState.subscriptions[0];
              const isStudentUnlocked = canTeacherStartLiveClass(stuSub);
              const isSubDutyForMe =
                sess.isSubstitute && sess.actualTeacherId === activeTeacher.teacherId;
              const isHandedOverAwayFromMe =
                sess.isSubstitute &&
                sess.primaryTeacherId === activeTeacher.teacherId &&
                sess.actualTeacherId !== activeTeacher.teacherId;
              const startWarning = getUpcomingClassStartWarning({
                session: sess,
                nowMs,
                earlyWarningWindowMinutes: 5,
                graceMinutes: tpState.penaltyRules.graceMinutes,
              });

              return (
                <tr key={sess.sessionId} data-testid={`teacher-attendance-row-${sess.sessionId}`}>
                  <td className="py-3.5 px-3">
                    <div className="font-bold text-slate-900 dark:text-white">
                      {sess.studentName}{' '}
                      <span className="font-mono text-[10px] text-slate-400">({sess.sessionId})</span>
                    </div>
                    <div className="text-[11px] text-slate-500">{sess.courseTrack}</div>
                    <div className="font-mono text-[10px] text-slate-400 mt-0.5">
                      {maskPhoneNumberForTeacher(stuSub.guardianPhone)} •{' '}
                      {maskEmailForTeacher(stuSub.guardianEmail)}
                    </div>
                  </td>

                  <td className="py-3.5 px-3">
                    {isSubDutyForMe ? (
                      <span
                        data-testid={`substitute-duty-badge-${sess.sessionId}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-600 text-white font-extrabold text-[10px] shadow-sm"
                      >
                        <i className="fa-solid fa-user-clock"></i>
                        <span>Substitute Duty (Badal Ustaz)</span>
                      </span>
                    ) : isHandedOverAwayFromMe ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-[10px]">
                        Covered by Sub: {sess.actualTeacherName} ($0 Primary Pay)
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-bold text-[10px]">
                        Primary Assigned Teacher
                      </span>
                    )}
                  </td>

                  <td className="py-3.5 px-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        data-testid={`session-status-badge-${sess.sessionId}`}
                        className={`px-2 py-0.5 rounded font-extrabold text-[10px] border ${formatAttendanceBadge(
                          sess.attendanceStatus
                        )}`}
                      >
                        {sess.attendanceStatus}
                      </span>
                      {sess.lateMinutes > 0 && (
                        <span className="text-[11px] font-bold text-amber-600 dark:text-amber-400">
                          ({sess.lateMinutes}m late)
                        </span>
                      )}
                    </div>
                    {startWarning.showWarningBadge && !isHandedOverAwayFromMe && (
                      <div className="mt-1.5">
                        <span
                          data-testid={`early-join-warning-badge-${sess.sessionId}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-extrabold text-[10px] shadow-sm border border-amber-400 animate-pulse"
                        >
                          <i className="fa-solid fa-clock"></i>
                          <span>{startWarning.badgeLabel}</span>
                        </span>
                        <div className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 mt-0.5">
                          {startWarning.subtext}
                        </div>
                      </div>
                    )}
                    <div className="text-[11px] text-slate-500 mt-1">
                      Active: {sess.actualActiveMins}/{sess.scheduledDurationMins} mins
                    </div>
                    {tpState.studentEarlyJoinNotifications.some(
                      (n) => n.sessionId === sess.sessionId
                    ) && (
                      <div className="mt-1">
                        <span
                          data-testid={`student-early-notified-badge-${sess.sessionId}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 border border-emerald-500/40 font-extrabold text-[10px]"
                        >
                          <i className="fa-solid fa-bell"></i>
                          <span>Early-Join Alert Sent to Student Portal</span>
                        </span>
                      </div>
                    )}
                  </td>

                  <td className="py-3.5 px-3 font-mono text-[11px]">
                    {sess.feeVerifiedToken && isStudentUnlocked ? (
                      <span
                        data-testid={`session-token-badge-${sess.sessionId}`}
                        className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-bold"
                      >
                        {sess.feeVerifiedToken}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-rose-600 text-white font-bold text-[10px]">
                        LOCKED — UNPAID STUDENT
                      </span>
                    )}
                  </td>

                  <td className="py-3.5 px-3">
                    {isHandedOverAwayFromMe ? (
                      <div className="font-bold text-slate-400">$0.00 (Routed to Sub)</div>
                    ) : (
                      <div>
                        <div
                          data-testid={`session-net-pay-${sess.sessionId}`}
                          className="font-extrabold text-sm text-emerald-700 dark:text-emerald-300"
                        >
                          Net: ${sess.netClassPay.toFixed(2)}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Base: ${sess.baseClassPay.toFixed(2)}
                          {sess.penaltyDeducted > 0 && (
                            <span className="text-rose-600 font-bold">
                              {' '}
                              • Penalty: -${sess.penaltyDeducted.toFixed(2)}
                            </span>
                          )}
                          {sess.substituteBonusApplied > 0 && (
                            <span className="text-purple-600 font-bold">
                              {' '}
                              • Sub Bonus: +${sess.substituteBonusApplied.toFixed(2)}
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </td>

                  <td className="py-3.5 px-3 text-right">
                    {!isStudentUnlocked ? (
                      <button
                        type="button"
                        disabled
                        className="px-3 py-1.5 rounded-xl bg-rose-500/15 text-rose-500 border border-rose-500/30 font-bold text-[11px] cursor-not-allowed"
                      >
                        LOCKED — UNPAID STUDENT
                      </button>
                    ) : isHandedOverAwayFromMe ? (
                      <span className="text-[11px] text-slate-400 italic">
                        Handed over to Badal Ustaz
                      </span>
                    ) : (
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          data-testid={`teacher-join-early-notify-btn-${sess.sessionId}`}
                          disabled={monthLocked}
                          onClick={() => handleTeacherVideoRoomEarlyJoin(sess, 8)}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-[10px] transition disabled:opacity-50"
                        >
                          Join Early (-8m &amp; Notify Student)
                        </button>

                        <button
                          type="button"
                          data-testid={`teacher-join-ontime-btn-${sess.sessionId}`}
                          disabled={monthLocked}
                          onClick={() => {
                            const res = recordTeacherJoinScheduledSession({
                              sessionId: sess.sessionId,
                              teacherId: activeTeacher.teacherId,
                              simulatedOffsetMinutesFromStart: 2,
                            });
                            showAppToast(res.message, res.ok ? 'success' : 'error');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white font-bold text-[10px] transition disabled:opacity-50"
                        >
                          Join On-Time (+2m)
                        </button>

                        <button
                          type="button"
                          data-testid={`teacher-join-late-btn-${sess.sessionId}`}
                          disabled={monthLocked}
                          onClick={() => {
                            const res = recordTeacherJoinScheduledSession({
                              sessionId: sess.sessionId,
                              teacherId: activeTeacher.teacherId,
                              simulatedOffsetMinutesFromStart: 9,
                            });
                            showAppToast(res.message, res.ok ? 'info' : 'error');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-800 dark:text-amber-300 border border-amber-500/40 font-bold text-[10px] transition disabled:opacity-50"
                        >
                          Join Late (+9m)
                        </button>

                        <button
                          type="button"
                          data-testid={`teacher-student-absent-btn-${sess.sessionId}`}
                          disabled={monthLocked}
                          onClick={() => {
                            const res = triggerMarkStudentAbsentVerifiedWait(sess.sessionId, 12);
                            showAppToast(res.message, res.ok ? 'success' : 'error');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white font-bold text-[10px] transition disabled:opacity-50"
                        >
                          Mark Student Absent (12m Wait)
                        </button>

                        <button
                          type="button"
                          data-testid={`teacher-early-leave-btn-${sess.sessionId}`}
                          disabled={monthLocked}
                          onClick={() => {
                            const res = recordTeacherCompleteSessionWithDuration({
                              sessionId: sess.sessionId,
                              activeDurationMins: 18,
                              studentLeftEarly: false,
                            });
                            showAppToast(res.message, res.ok ? 'info' : 'error');
                          }}
                          className="px-2 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 text-slate-700 dark:text-slate-300 font-bold text-[10px] transition disabled:opacity-50"
                        >
                          Early Leave (18m)
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

  // ============================================================================
  // 2. ADMIN PORTAL: PAYROLL LEDGER, SUBSTITUTE DISPATCH, PENALTY RULES & PAYSLIPS
  // ============================================================================
  const renderAdminAttendanceAndPayrollModule = () => (
    <div
      data-testid="admin-teacher-attendance-payroll-dashboard"
      className="mb-10 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/95 p-5 sm:p-7 shadow-2xl space-y-6"
    >
      {/* Urgent Teacher No-Show & Pending Substitute Alert Banner */}
      {(urgentNoShowSessions.length > 0 || pendingLeaves.length > 0) && (
        <div
          data-testid="admin-urgent-substitute-alert-banner"
          className="rounded-2xl border-2 border-amber-500 bg-amber-500/10 dark:bg-amber-950/40 p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-extrabold shrink-0">
              <i className="fa-solid fa-bell-concierge text-lg"></i>
            </div>
            <div>
              <h4 className="text-sm sm:text-base font-extrabold text-amber-900 dark:text-amber-200">
                Substitute Teacher (Badal Ustaz) Dispatch Required —{' '}
                {pendingLeaves.length} Pending Leave(s), {urgentNoShowSessions.length} Teacher No-Show(s)
              </h4>
              <p className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
                Assign an available Substitute Teacher in 1 click to issue a temporary single-session roomToken and automatically route class payout + substitute bonus.
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="admin-jump-to-substitute-queue-btn"
            onClick={() => setAdminTab('SUBSTITUTE_DISPATCH')}
            className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs shadow transition shrink-0"
          >
            Open Substitute Dispatch Queue ({pendingLeaves.length + urgentNoShowSessions.length})
          </button>
        </div>
      )}

      {/* Header & Month Lock Status */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-[10px] font-extrabold uppercase tracking-wider">
              Teacher Attendance, Penalty, Badal Ustaz & Payroll Engine
            </span>
            {monthLocked && (
              <span
                data-testid="admin-payroll-month-locked-badge"
                className="px-2.5 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-extrabold uppercase tracking-wider"
              >
                <i className="fa-solid fa-lock mr-1"></i>
                Month {tpState.selectedPayrollMonth} PAID & LOCKED
              </span>
            )}
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
            Verified-Class Teacher Payroll, Late Penalties & Substitute Dispatch
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="admin-mark-month-paid-btn"
            disabled={monthLocked}
            onClick={() => {
              markPayrollMonthAsPaidAndLocked(tpState.selectedPayrollMonth);
              showAppToast(
                `Payroll Month ${tpState.selectedPayrollMonth} marked as PAID and locked against retroactive edits.`,
                'success'
              );
            }}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold transition flex items-center gap-1.5 ${
              monthLocked
                ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                : 'bg-emerald-700 hover:bg-emerald-600 text-white shadow'
            }`}
          >
            <i className="fa-solid fa-lock"></i>
            <span>
              {monthLocked
                ? `Month ${tpState.selectedPayrollMonth} Locked (Paid)`
                : `Mark Month (${tpState.selectedPayrollMonth}) as Paid`}
            </span>
          </button>

          <button
            type="button"
            data-testid="admin-reset-attendance-sample-btn"
            onClick={() => {
              resetSampleAttendanceAndPayrollData();
              showAppToast(
                'Reset sample Teacher Attendance, Late Penalty, Student No-Show & Leave Request records.',
                'info'
              );
            }}
            className="px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 border border-amber-500/30 text-xs font-bold transition"
          >
            Reset Sample Attendance Data
          </button>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        <button
          type="button"
          data-testid="admin-tp-tab-payroll-ledger"
          onClick={() => setAdminTab('PAYROLL_LEDGER')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition ${
            adminTab === 'PAYROLL_LEDGER'
              ? 'bg-emerald-700 text-white shadow'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          <i className="fa-solid fa-money-check-dollar mr-1.5"></i>
          Monthly Teacher Payroll Ledger ({allPayrollSummaries.length})
        </button>

        <button
          type="button"
          data-testid="admin-tp-tab-substitute-dispatch"
          onClick={() => setAdminTab('SUBSTITUTE_DISPATCH')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition ${
            adminTab === 'SUBSTITUTE_DISPATCH'
              ? 'bg-emerald-700 text-white shadow'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          <i className="fa-solid fa-user-clock mr-1.5"></i>
          Substitute Teacher (Badal Ustaz) Queue ({tpState.leaveRequests.length + urgentNoShowSessions.length})
        </button>

        <button
          type="button"
          data-testid="admin-tp-tab-penalty-rules"
          onClick={() => setAdminTab('PENALTY_RULES')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition ${
            adminTab === 'PENALTY_RULES'
              ? 'bg-emerald-700 text-white shadow'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          <i className="fa-solid fa-sliders mr-1.5"></i>
          Payroll & Late Penalty Rules
        </button>

        <button
          type="button"
          data-testid="admin-tp-tab-session-log"
          onClick={() => setAdminTab('SESSION_LOG')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition ${
            adminTab === 'SESSION_LOG'
              ? 'bg-emerald-700 text-white shadow'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
          }`}
        >
          <i className="fa-solid fa-clock-rotate-left mr-1.5"></i>
          All Class Attendance & Deduction Records ({tpState.sessions.length})
        </button>
      </div>

      {/* TAB 1: AUTOMATED MONTHLY PAYROLL LEDGER & PAYSLIP GENERATOR */}
      {adminTab === 'PAYROLL_LEDGER' && (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-400">
                <th className="py-3 px-3">Teacher Name & Pay Model</th>
                <th className="py-3 px-3">Scheduled</th>
                <th className="py-3 px-3">On-Time Verified</th>
                <th className="py-3 px-3">Student No-Show Paid</th>
                <th className="py-3 px-3">Late Classes & Penalty</th>
                <th className="py-3 px-3">No-Shows / Leaves</th>
                <th className="py-3 px-3">Substitute Covered</th>
                <th className="py-3 px-3">Net Payable Salary</th>
                <th className="py-3 px-3 text-right">Payslip & WhatsApp Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs sm:text-sm">
              {allPayrollSummaries.map((sum) => {
                const waInfo = getTeacherSalaryWhatsAppUrl(sum.teacherId, sum.payrollMonth);
                return (
                  <tr key={sum.teacherId} data-testid={`admin-payroll-row-${sum.teacherId}`}>
                    <td className="py-3.5 px-3">
                      <div className="font-bold text-slate-900 dark:text-white">{sum.teacherName}</div>
                      <div className="flex items-center gap-1.5 mt-1">
                        <select
                          aria-label={`Compensation model for ${sum.teacherName}`}
                          data-testid={`admin-select-pay-model-${sum.teacherId}`}
                          disabled={sum.isMonthLockedPaid}
                          value={sum.compensationModel}
                          onChange={(e) => {
                            updateTeacherCompensationProfile(sum.teacherId, {
                              compensationModel: e.target.value as TeacherCompensationModel,
                            });
                            showAppToast(
                              `Updated ${sum.teacherName} pay model to ${e.target.value}.`,
                              'info'
                            );
                          }}
                          className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[10px] font-extrabold"
                        >
                          <option value="PER_CLASS">PER_CLASS (${sum.ratePerClass}/cls)</option>
                          <option value="FIXED_MONTHLY">
                            FIXED_MONTHLY (${sum.baseMonthlySalary}/mo)
                          </option>
                          <option value="HYBRID">
                            HYBRID (${sum.baseMonthlySalary} + ${sum.ratePerClass}/cls)
                          </option>
                        </select>
                      </div>
                    </td>

                    <td className="py-3.5 px-3 font-bold">{sum.totalScheduledClasses}</td>

                    <td className="py-3.5 px-3">
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-extrabold text-xs">
                        {sum.onTimeVerifiedClasses}
                      </span>
                    </td>

                    <td className="py-3.5 px-3">
                      <span className="px-2 py-0.5 rounded bg-teal-500/15 text-teal-700 dark:text-teal-300 font-extrabold text-xs">
                        {sum.studentNoShowPaidClasses}
                      </span>
                    </td>

                    <td className="py-3.5 px-3">
                      <div className="font-bold text-amber-700 dark:text-amber-300">
                        {sum.lateClassesCount} cls ({sum.totalLateMinutes} mins)
                      </div>
                      <div
                        data-testid={`admin-payroll-penalty-${sum.teacherId}`}
                        className="text-[11px] font-extrabold text-rose-600 dark:text-rose-400"
                      >
                        -${sum.totalPenaltyDeducted.toFixed(2)} deducted
                      </div>
                    </td>

                    <td className="py-3.5 px-3 font-bold text-slate-600 dark:text-slate-300">
                      {sum.teacherNoShowsOrLeavesCount}
                    </td>

                    <td className="py-3.5 px-3">
                      <div className="font-bold text-purple-700 dark:text-purple-300">
                        {sum.substituteClassesCoveredCount} covered
                      </div>
                      <div
                        data-testid={`admin-payroll-sub-earnings-${sum.teacherId}`}
                        className="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400"
                      >
                        +${sum.substituteEarnings.toFixed(2)}
                      </div>
                    </td>

                    <td className="py-3.5 px-3">
                      <div
                        data-testid={`admin-payroll-net-${sum.teacherId}`}
                        className="text-base font-extrabold text-emerald-700 dark:text-emerald-300"
                      >
                        ${sum.netPayableSalary.toFixed(2)} {sum.currency}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {sum.isMonthLockedPaid ? 'PAID & LOCKED' : 'Verified Ledger'}
                      </div>
                    </td>

                    <td className="py-3.5 px-3 text-right">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <button
                          type="button"
                          data-testid={`admin-generate-payslip-btn-${sum.teacherId}`}
                          onClick={() => openTeacherPayslipModal(sum.teacherId, sum.payrollMonth)}
                          className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 font-extrabold text-[11px] transition"
                        >
                          <i className="fa-solid fa-file-invoice-dollar mr-1"></i>
                          Generate Payslip
                        </button>

                        <a
                          href={waInfo.waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid={`admin-whatsapp-salary-btn-${sum.teacherId}`}
                          onClick={() => {
                            showAppToast(
                              `Prepared bilingual WhatsApp Salary Summary for ${sum.teacherName}.`,
                              'success'
                            );
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-extrabold text-[11px] transition inline-flex items-center gap-1"
                        >
                          <i className="fa-brands fa-whatsapp"></i>
                          <span>WhatsApp Summary</span>
                        </a>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 2: SUBSTITUTE TEACHER (BADAL USTAZ) DISPATCH QUEUE */}
      {adminTab === 'SUBSTITUTE_DISPATCH' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white">
                Leave Requests & Urgent Teacher No-Shows Queue
              </h4>
              <p className="text-xs text-slate-500">
                Assigning a Substitute Teacher issues a temporary single-session token exclusively for that slot and routes 100% class payout + substitute bonus to the substitute teacher.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {tpState.leaveRequests.map((lr) => {
              const relatedSession = tpState.sessions.find((s) => s.sessionId === lr.sessionId);
              return (
                <div
                  key={lr.leaveId}
                  data-testid={`admin-leave-queue-card-${lr.sessionId}`}
                  className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold">
                        {lr.status}
                      </span>
                      <span className="font-bold text-sm text-slate-900 dark:text-white">
                        Absent Primary Teacher: {lr.teacherName}
                      </span>
                      <span className="text-xs text-slate-500">
                        • Student: <strong>{lr.studentName}</strong> ({lr.sessionId})
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Reason: &ldquo;{lr.reason}&rdquo;
                    </p>
                    {lr.temporarySubRoomToken && (
                      <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        Assigned Badal Ustaz: {lr.assignedSubstituteTeacherName} • Temp 1-Time Token:{' '}
                        <span className="font-mono">{lr.temporarySubRoomToken}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {relatedSession && (
                      <button
                        type="button"
                        data-testid={`admin-open-assign-sub-btn-${lr.sessionId}`}
                        onClick={() => handleOpenAssignSubstituteModal(relatedSession)}
                        className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-extrabold text-xs shadow transition flex items-center gap-1.5"
                      >
                        <i className="fa-solid fa-user-plus"></i>
                        <span>
                          {lr.assignedSubstituteTeacherId
                            ? 'Reassign Substitute Teacher'
                            : 'Assign Substitute Teacher'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {urgentNoShowSessions.map((ns) => (
              <div
                key={ns.sessionId}
                data-testid={`admin-noshow-queue-card-${ns.sessionId}`}
                className="p-4 rounded-2xl border-2 border-rose-500/50 bg-rose-500/10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-extrabold">
                      URGENT TEACHER NO-SHOW (&gt;{tpState.penaltyRules.noShowCutoffMinutes}m)
                    </span>
                    <span className="font-bold text-sm text-slate-900 dark:text-white">
                      Primary Teacher: {ns.primaryTeacherName} • Student: {ns.studentName}
                    </span>
                  </div>
                  <p className="text-xs text-rose-700 dark:text-rose-300 mt-1">
                    {ns.remarks}
                  </p>
                </div>

                <button
                  type="button"
                  data-testid={`admin-open-assign-sub-btn-${ns.sessionId}`}
                  onClick={() => handleOpenAssignSubstituteModal(ns)}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-xs shadow transition shrink-0"
                >
                  Emergency Assign Substitute Teacher
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: CONFIGURABLE LATE-CLASS & ABSENCE PENALTY RULES */}
      {adminTab === 'PENALTY_RULES' && (
        <div
          data-testid="admin-penalty-rules-panel"
          className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-4"
        >
          <div>
            <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
              Configurable Late-Class & Absence Penalty Rules
            </h4>
            <p className="text-xs text-slate-500">
              Changes automatically recalculate unlocked session payouts and update the monthly payroll ledger in real time.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Grace Buffer (graceMinutes)
              </label>
              <input
                type="number"
                min={0}
                max={30}
                data-testid="rule-grace-minutes-input"
                value={tpState.penaltyRules.graceMinutes}
                onChange={(e) =>
                  updatePayrollPenaltyRules({ graceMinutes: Number(e.target.value) || 0 })
                }
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                No-Show Cutoff (noShowCutoffMinutes)
              </label>
              <input
                type="number"
                min={5}
                max={60}
                data-testid="rule-noshow-cutoff-input"
                value={tpState.penaltyRules.noShowCutoffMinutes}
                onChange={(e) =>
                  updatePayrollPenaltyRules({ noShowCutoffMinutes: Number(e.target.value) || 15 })
                }
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Late Penalty Type (latePenaltyType)
              </label>
              <select
                data-testid="rule-late-penalty-type-select"
                value={tpState.penaltyRules.latePenaltyType}
                onChange={(e) =>
                  updatePayrollPenaltyRules({
                    latePenaltyType: e.target.value as 'PERCENTAGE' | 'FIXED_AMOUNT',
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold"
              >
                <option value="PERCENTAGE">PERCENTAGE (% of Class Pay)</option>
                <option value="FIXED_AMOUNT">FIXED_AMOUNT ($ USD)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Late Penalty Value (latePenaltyValue)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                data-testid="rule-late-penalty-value-input"
                value={tpState.penaltyRules.latePenaltyValue}
                onChange={(e) =>
                  updatePayrollPenaltyRules({ latePenaltyValue: Number(e.target.value) || 0 })
                }
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                3-Strikes Bonus Penalty ($ per 3 Late Classes)
              </label>
              <input
                type="number"
                min={0}
                data-testid="rule-three-strikes-input"
                value={tpState.penaltyRules.threeStrikesBonusPenalty}
                onChange={(e) =>
                  updatePayrollPenaltyRules({
                    threeStrikesBonusPenalty: Number(e.target.value) || 0,
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Teacher No-Show Penalty Type
              </label>
              <select
                data-testid="rule-noshow-penalty-type-select"
                value={tpState.penaltyRules.teacherNoShowPenaltyType}
                onChange={(e) =>
                  updatePayrollPenaltyRules({
                    teacherNoShowPenaltyType: e.target.value as
                      | 'ZERO_PAY_ONLY'
                      | 'ZERO_PAY_PLUS_FINE',
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold"
              >
                <option value="ZERO_PAY_ONLY">ZERO_PAY_ONLY ($0 Class Pay)</option>
                <option value="ZERO_PAY_PLUS_FINE">ZERO_PAY_PLUS_FINE ($0 + Fine)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Teacher No-Show Fine ($ USD)
              </label>
              <input
                type="number"
                min={0}
                data-testid="rule-noshow-fine-input"
                value={tpState.penaltyRules.teacherNoShowFine}
                onChange={(e) =>
                  updatePayrollPenaltyRules({ teacherNoShowFine: Number(e.target.value) || 0 })
                }
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Student No-Show Min Wait (mins)
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={tpState.penaltyRules.studentNoShowMinWaitMinutes}
                onChange={(e) =>
                  updatePayrollPenaltyRules({
                    studentNoShowMinWaitMinutes: Number(e.target.value) || 10,
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-bold"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: ALL CLASS ATTENDANCE & DEDUCTION AUDIT RECORDS */}
      {adminTab === 'SESSION_LOG' && (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase text-slate-400">
                <th className="py-3 px-3">Session & Student</th>
                <th className="py-3 px-3">Primary / Actual Teacher</th>
                <th className="py-3 px-3">Attendance Status</th>
                <th className="py-3 px-3">Base / Penalty / Net</th>
                <th className="py-3 px-3">Audit Breakdown</th>
                <th className="py-3 px-3 text-right">Admin Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 text-xs">
              {tpState.sessions.map((sess) => (
                <tr key={sess.sessionId}>
                  <td className="py-3 px-3">
                    <div className="font-bold text-slate-900 dark:text-white">
                      {sess.studentName} ({sess.sessionId})
                    </div>
                    <div className="font-mono text-[10px] text-emerald-600 dark:text-amber-400">
                      Token: {sess.feeVerifiedToken || 'NONE'}
                    </div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-bold text-slate-800 dark:text-slate-200">
                      Actual: {sess.actualTeacherName}
                    </div>
                    {sess.isSubstitute && (
                      <div className="text-[10px] text-purple-600 dark:text-purple-400 font-bold">
                        Substitute for {sess.primaryTeacherName}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`px-2 py-0.5 rounded font-extrabold text-[10px] border ${formatAttendanceBadge(
                        sess.attendanceStatus
                      )}`}
                    >
                      {sess.attendanceStatus}
                    </span>
                  </td>
                  <td className="py-3 px-3 font-mono">
                    <div>Base: ${sess.baseClassPay.toFixed(2)}</div>
                    <div className="text-rose-600">Penalty: -${sess.penaltyDeducted.toFixed(2)}</div>
                    <div className="font-extrabold text-emerald-700 dark:text-emerald-300">
                      Net: ${sess.netClassPay.toFixed(2)}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-slate-600 dark:text-slate-300 max-w-xs">
                    {sess.remarks}
                  </td>
                  <td className="py-3 px-3 text-right">
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      <button
                        type="button"
                        disabled={monthLocked}
                        onClick={() => handleOpenAssignSubstituteModal(sess)}
                        className="px-2.5 py-1 rounded-lg bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30 font-bold text-[10px]"
                      >
                        Assign Sub
                      </button>
                      <button
                        type="button"
                        disabled={monthLocked}
                        onClick={() => {
                          const res = triggerTeacherNoShowForSession(sess.sessionId);
                          showAppToast(res.message, 'error');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 font-bold text-[10px]"
                      >
                        Mark No-Show
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  const targetSubSession = assignSubModalSessionId
    ? tpState.sessions.find((s) => s.sessionId === assignSubModalSessionId) || null
    : null;

  const activeStudentNotifications = tpState.studentEarlyJoinNotifications.filter(
    (n) => !n.acknowledgedByStudent
  );

  const renderStudentEarlyJoinNotificationsPortal = () => {
    if (activeStudentNotifications.length === 0) return null;

    return (
      <div
        data-testid="student-early-join-notification-banner"
        className="mb-6 space-y-3"
      >
        {activeStudentNotifications.map((notif) => (
          <div
            key={notif.notificationId}
            data-testid={`student-early-join-card-${notif.sessionId}`}
            className="rounded-2xl border-2 border-emerald-500 bg-emerald-500/15 dark:bg-emerald-950/60 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-lg"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-extrabold shrink-0 animate-bounce">
                <i className="fa-solid fa-bell text-lg"></i>
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    data-testid={`student-early-join-badge-${notif.sessionId}`}
                    className="px-2.5 py-0.5 rounded-md bg-emerald-600 text-white font-extrabold text-[10px] uppercase tracking-wider"
                  >
                    TEACHER JOINED {notif.minutesEarly} MINS EARLY — CLASSROOM READY
                  </span>
                  <span className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200">
                    {notif.title}
                  </span>
                </div>
                <p
                  data-testid={`student-early-join-message-${notif.sessionId}`}
                  className="text-xs text-emerald-800 dark:text-emerald-300 mt-1 font-medium"
                >
                  {notif.message}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid={`student-join-early-class-btn-${notif.sessionId}`}
                onClick={() => {
                  const win = window as unknown as {
                    switchTab?: (t: string) => void;
                  };
                  if (typeof win.switchTab === 'function') {
                    win.switchTab('studio');
                  }
                  showAppToast(
                    `Entering ${notif.teacherName}'s Live Classroom early for bonus warm-up recitation!`,
                    'success'
                  );
                }}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-extrabold text-xs shadow transition flex items-center gap-1.5"
              >
                <i className="fa-solid fa-video"></i>
                <span>Join Classroom Early Now</span>
              </button>

              <button
                type="button"
                data-testid={`student-dismiss-early-join-btn-${notif.sessionId}`}
                onClick={() => acknowledgeStudentEarlyJoinNotification(notif.notificationId)}
                className="px-3 py-2 rounded-xl bg-white/60 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs border border-emerald-500/30 hover:bg-white transition"
              >
                Dismiss
              </button>
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <>
      {hasAccess(rbacSnap.role, 'STUDENT_PORTAL') &&
        studentHost &&
        createPortal(renderStudentEarlyJoinNotificationsPortal(), studentHost)}
      {hasAccess(rbacSnap.role, 'TEACHER_PORTAL') &&
        teacherHost &&
        createPortal(renderTeacherAttendanceAndPayrollPortal(), teacherHost)}
      {hasAccess(rbacSnap.role, 'ADMIN_PORTAL') &&
        adminHost &&
        createPortal(renderAdminAttendanceAndPayrollModule(), adminHost)}

      {/* 1-CLICK ASSIGN SUBSTITUTE TEACHER (BADAL USTAZ) MODAL (Admin Only) */}
      {hasAccess(rbacSnap.role, 'ADMIN_SUBSTITUTE_DISPATCH') && targetSubSession && (
        <div
          data-testid="assign-substitute-teacher-modal"
          className="fixed inset-0 z-[140] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="p-5 bg-emerald-950 text-white flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
                  Badal Ustaz — Substitute Teacher Handover
                </span>
                <h3 className="text-lg font-extrabold mt-0.5">
                  Assign Substitute Teacher for {targetSubSession.studentName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAssignSubModalSessionId(null)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <form onSubmit={handleConfirmAssignSubstitute} className="p-6 space-y-4 text-xs sm:text-sm">
              <div className="p-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800/70 space-y-1">
                <div className="text-xs text-slate-500">
                  Absent Primary Teacher: <strong>{targetSubSession.primaryTeacherName}</strong> ($0 Pay for this slot)
                </div>
                <div className="text-xs text-slate-500">
                  Course Slot: <strong>{targetSubSession.courseTrack}</strong> ({targetSubSession.sessionId})
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                  Select Available Certified Substitute Teacher (Excludes Absent Teacher)
                </label>
                <div className="space-y-2">
                  {tpState.teachers
                    .filter((t) => t.teacherId !== targetSubSession.primaryTeacherId)
                    .map((subT) => (
                      <label
                        key={subT.teacherId}
                        data-testid={`select-sub-teacher-option-${subT.teacherId}`}
                        className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition ${
                          selectedSubstituteTeacherId === subT.teacherId
                            ? 'border-emerald-600 bg-emerald-500/10'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="radio"
                            name="substituteTeacher"
                            checked={selectedSubstituteTeacherId === subT.teacherId}
                            onChange={() => setSelectedSubstituteTeacherId(subT.teacherId)}
                            className="accent-emerald-600"
                          />
                          <div>
                            <div className="font-bold text-slate-900 dark:text-white">
                              {subT.teacherName}
                            </div>
                            <div className="text-[11px] text-slate-500">{subT.specialty}</div>
                          </div>
                        </div>
                        <div className="text-right font-bold text-emerald-700 dark:text-amber-400 text-xs">
                          ${subT.ratePerClass}/cls + ${subT.substituteBonusPerClass} Sub Bonus
                        </div>
                      </label>
                    ))}
                </div>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoCompleteSubOnAssign}
                  onChange={(e) => setAutoCompleteSubOnAssign(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600"
                />
                <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
                  Issue Temporary Single-Session Token & Credit Substitute Payout Immediately
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAssignSubModalSessionId(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="confirm-assign-substitute-btn"
                  className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-extrabold text-xs shadow-lg transition"
                >
                  Confirm & Issue Temporary Substitute Token
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TEACHER LEAVE REQUEST MODAL */}
      {showLeaveModal && (
        <div
          data-testid="teacher-leave-request-modal"
          className="fixed inset-0 z-[140] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="p-5 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
                  Teacher Leave & Badal Ustaz Request
                </span>
                <h4 className="text-base font-extrabold">
                  Request Leave for Upcoming Class Slot
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowLeaveModal(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <form onSubmit={handleTeacherRequestLeaveSubmit} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Select Class Slot
                </label>
                <select
                  value={leaveSessionId}
                  onChange={(e) => setLeaveSessionId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-bold"
                >
                  {tpState.sessions.map((s) => (
                    <option key={s.sessionId} value={s.sessionId}>
                      {s.sessionId} — {s.studentName} ({s.courseTrack})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Reason for Leave Request
                </label>
                <textarea
                  rows={3}
                  required
                  data-testid="teacher-leave-reason-input"
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  placeholder="Explain reason so Admin can assign a Badal Ustaz..."
                  className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowLeaveModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="submit-teacher-leave-btn"
                  className="px-4 py-2 rounded-xl bg-emerald-700 text-white font-extrabold"
                >
                  Submit Leave Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRINTABLE / DOWNLOADABLE ITEMIZED TEACHER PAYSLIP MODAL */}
      {tpState.activePayslipModal && (
        <div
          data-testid="teacher-payslip-receipt-modal"
          className="fixed inset-0 z-[150] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="p-5 bg-emerald-950 text-white flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
                  Official Verified-Class Teacher Payslip
                </span>
                <h4 className="text-lg font-extrabold">
                  Payslip #{tpState.activePayslipModal.payslipId}
                </h4>
              </div>
              <button
                type="button"
                data-testid="close-teacher-payslip-modal-btn"
                onClick={() => closeTeacherPayslipModal()}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <div className="p-6 space-y-2.5 text-xs sm:text-sm">
              <div className="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                <span className="text-slate-500">Teacher Name</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {tpState.activePayslipModal.teacherName}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                <span className="text-slate-500">Payroll Month & Model</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {tpState.activePayslipModal.payrollMonth} ({tpState.activePayslipModal.compensationModel})
                </span>
              </div>
              {tpState.activePayslipModal.baseMonthlySalary > 0 && (
                <div className="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                  <span className="text-slate-500">Base Monthly Retainer</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    ${tpState.activePayslipModal.baseMonthlySalary.toFixed(2)}{' '}
                    {tpState.activePayslipModal.currency}
                  </span>
                </div>
              )}
              <div className="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                <span className="text-slate-500">On-Time Verified Classes</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-300">
                  {tpState.activePayslipModal.onTimeVerifiedClasses} classes
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                <span className="text-slate-500">Student No-Show Paid Classes (100% Credit)</span>
                <span className="font-bold text-teal-700 dark:text-teal-300">
                  {tpState.activePayslipModal.studentNoShowPaidClasses} classes
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                <span className="text-slate-500">Substitute Classes Covered (+Bonus)</span>
                <span className="font-bold text-purple-700 dark:text-purple-300">
                  {tpState.activePayslipModal.substituteClassesCoveredCount} (+$
                  {tpState.activePayslipModal.substituteEarnings.toFixed(2)})
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800">
                <span className="text-slate-500">
                  Late Classes ({tpState.activePayslipModal.lateClassesCount} cls /{' '}
                  {tpState.activePayslipModal.totalLateMinutes}m) & Penalties
                </span>
                <span className="font-extrabold text-rose-600 dark:text-rose-400">
                  -${tpState.activePayslipModal.totalPenaltyDeducted.toFixed(2)}{' '}
                  {tpState.activePayslipModal.currency}
                </span>
              </div>

              <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-extrabold uppercase text-emerald-700 dark:text-emerald-300">
                    Net Payable Salary
                  </div>
                  <div className="text-xs text-slate-500">
                    Status:{' '}
                    {tpState.activePayslipModal.isMonthLockedPaid
                      ? 'PAID & LOCKED'
                      : 'Verified Ready for Payout'}
                  </div>
                </div>
                <div
                  data-testid="payslip-modal-net-payable"
                  className="text-xl font-extrabold text-emerald-800 dark:text-emerald-200"
                >
                  ${tpState.activePayslipModal.netPayableSalary.toFixed(2)}{' '}
                  {tpState.activePayslipModal.currency}
                </div>
              </div>

              <div className="pt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex-1 py-2.5 rounded-xl bg-slate-900 dark:bg-amber-400 text-white dark:text-slate-950 font-extrabold text-xs transition"
                >
                  <i className="fa-solid fa-print mr-1.5"></i>
                  Print / Download Payslip PDF
                </button>
                <button
                  type="button"
                  onClick={() => closeTeacherPayslipModal()}
                  className="py-2.5 px-4 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export function mountTeacherAttendancePayrollCenter(): void {
  if (typeof document === 'undefined') return;
  let rootEl = document.getElementById('teacher-attendance-payroll-master-root');
  if (!rootEl) {
    rootEl = document.createElement('div');
    rootEl.id = 'teacher-attendance-payroll-master-root';
    document.body.appendChild(rootEl);
  }

  createRoot(rootEl).render(
    <React.StrictMode>
      <TeacherAttendancePayrollCenter />
    </React.StrictMode>
  );
}
