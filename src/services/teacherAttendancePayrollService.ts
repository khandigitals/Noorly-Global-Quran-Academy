import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db, OperationType, handleFirestoreError } from '../firebase';
import {
  AttendanceStatus,
  ClassSessionAttendanceRecord,
  MonthlyTeacherPayrollSummary,
  PayrollPenaltyRulesConfig,
  StudentEarlyJoinNotificationRecord,
  TeacherCompensationModel,
  TeacherCompensationProfile,
  TeacherLeaveRequestRecord,
  assignSubstituteTeacherToSession,
  buildDefaultPenaltyRules,
  buildDefaultSampleAttendanceAndLeaves,
  buildDefaultTeacherProfiles,
  buildTeacherSalaryWhatsAppSummary,
  calculateSessionPayrollOutcome,
  computeMonthlyTeacherPayrollSummary,
  evaluateTeacherEarlyJoinStudentNotification,
  evaluateTeacherJoinPunctuality,
  markStudentAbsentVerifiedWait,
} from '../utils/teacherAttendancePayrollEngine';
import {
  getStudentSubscription,
  attemptTeacherStartClass,
} from './subscriptionFeeService';
import { canStudentJoinLiveClass } from '../utils/subscriptionFeeEngine';

const STORAGE_KEY = 'noorly_teacher_attendance_payroll_v2';
const FIRESTORE_COLLECTION = 'academy_state';
const FIRESTORE_DOC_ID = 'teacher_payroll_v1';

export interface TeacherAttendancePayrollState {
  teachers: TeacherCompensationProfile[];
  penaltyRules: PayrollPenaltyRulesConfig;
  sessions: ClassSessionAttendanceRecord[];
  leaveRequests: TeacherLeaveRequestRecord[];
  studentEarlyJoinNotifications: StudentEarlyJoinNotificationRecord[];
  lockedMonthsMap: Record<string, { locked: boolean; paidAtIso: string | null }>;
  activeTeacherId: string;
  selectedPayrollMonth: string;
  activePayslipModal: MonthlyTeacherPayrollSummary | null;
}

type Listener = (state: TeacherAttendancePayrollState) => void;
const listeners = new Set<Listener>();

function loadInitialState(): TeacherAttendancePayrollState {
  const nowMs = Date.now();
  const currentMonth = new Date(nowMs).toISOString().slice(0, 7);

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TeacherAttendancePayrollState>;
      if (Array.isArray(parsed.sessions) && parsed.sessions.length > 0 && Array.isArray(parsed.teachers)) {
        return {
          teachers: parsed.teachers,
          penaltyRules: parsed.penaltyRules || buildDefaultPenaltyRules(),
          sessions: parsed.sessions,
          leaveRequests: Array.isArray(parsed.leaveRequests) ? parsed.leaveRequests : [],
          studentEarlyJoinNotifications: Array.isArray(parsed.studentEarlyJoinNotifications)
            ? parsed.studentEarlyJoinNotifications
            : [],
          lockedMonthsMap: parsed.lockedMonthsMap || {},
          activeTeacherId: parsed.activeTeacherId || parsed.teachers[0]?.teacherId || 'qari_abdullah',
          selectedPayrollMonth: parsed.selectedPayrollMonth || currentMonth,
          activePayslipModal: null,
        };
      }
    }
  } catch (err) {
    console.warn('[TeacherAttendancePayrollService] Failed to parse localStorage state:', err);
  }

  const sample = buildDefaultSampleAttendanceAndLeaves(nowMs);
  const teachers = buildDefaultTeacherProfiles();

  return {
    teachers,
    penaltyRules: buildDefaultPenaltyRules(),
    sessions: sample.sessions,
    leaveRequests: sample.leaveRequests,
    studentEarlyJoinNotifications: [],
    lockedMonthsMap: {},
    activeTeacherId: teachers[0].teacherId,
    selectedPayrollMonth: currentMonth,
    activePayslipModal: null,
  };
}

let state: TeacherAttendancePayrollState = loadInitialState();

function persistAndNotify(): void {
  try {
    const serializable = {
      teachers: state.teachers,
      penaltyRules: state.penaltyRules,
      sessions: state.sessions,
      leaveRequests: state.leaveRequests,
      studentEarlyJoinNotifications: state.studentEarlyJoinNotifications,
      lockedMonthsMap: state.lockedMonthsMap,
      activeTeacherId: state.activeTeacherId,
      selectedPayrollMonth: state.selectedPayrollMonth,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
  } catch (err) {
    console.warn('[TeacherAttendancePayrollService] LocalStorage write failed:', err);
  }

  listeners.forEach((fn) => {
    try {
      fn(state);
    } catch (e) {
      console.error('[TeacherAttendancePayrollService] Listener error:', e);
    }
  });
}

export function getTeacherAttendancePayrollState(): TeacherAttendancePayrollState {
  return state;
}

export function subscribeTeacherAttendancePayrollState(listener: Listener): () => void {
  listeners.add(listener);
  listener(state);
  return () => {
    listeners.delete(listener);
  };
}

export function setActiveTeacherProfile(teacherId: string): void {
  if (!state.teachers.some((t) => t.teacherId === teacherId)) return;
  state = {
    ...state,
    activeTeacherId: teacherId,
  };
  persistAndNotify();
}

export function setSelectedPayrollMonth(payrollMonth: string): void {
  state = {
    ...state,
    selectedPayrollMonth: payrollMonth,
  };
  persistAndNotify();
}

export function getTeacherProfileById(teacherId: string): TeacherCompensationProfile {
  return state.teachers.find((t) => t.teacherId === teacherId) || state.teachers[0];
}

export function isPayrollMonthLocked(payrollMonth: string, teacherId?: string): boolean {
  if (teacherId && state.lockedMonthsMap[`${payrollMonth}_${teacherId}`]?.locked) {
    return true;
  }
  return Boolean(state.lockedMonthsMap[payrollMonth]?.locked);
}

/**
 * Recalculates all non-locked completed sessions whenever Admin updates Penalty Rules or Teacher Compensation Models
 */
function recalculateUnlockedSessions(
  sessions: ClassSessionAttendanceRecord[],
  teachers: TeacherCompensationProfile[],
  rules: PayrollPenaltyRulesConfig,
  lockedMonthsMap: Record<string, { locked: boolean; paidAtIso: string | null }>
): ClassSessionAttendanceRecord[] {
  return sessions.map((sess) => {
    const isLocked =
      lockedMonthsMap[sess.payrollMonth]?.locked ||
      lockedMonthsMap[`${sess.payrollMonth}_${sess.actualTeacherId}`]?.locked;
    if (isLocked || sess.attendanceStatus === 'SCHEDULED') {
      return sess;
    }
    const teacherProfile =
      teachers.find((t) => t.teacherId === sess.actualTeacherId) || teachers[0];
    const studentSub = getStudentSubscription(sess.studentId);
    return calculateSessionPayrollOutcome({
      session: sess,
      teacherProfile,
      studentSubscription: studentSub,
      rules,
    });
  });
}

export function updatePayrollPenaltyRules(
  patch: Partial<PayrollPenaltyRulesConfig>
): PayrollPenaltyRulesConfig {
  const nextRules: PayrollPenaltyRulesConfig = {
    ...state.penaltyRules,
    ...patch,
  };
  const updatedSessions = recalculateUnlockedSessions(
    state.sessions,
    state.teachers,
    nextRules,
    state.lockedMonthsMap
  );
  state = {
    ...state,
    penaltyRules: nextRules,
    sessions: updatedSessions,
  };
  persistAndNotify();
  void syncTeacherPayrollToFirestore();
  return state.penaltyRules;
}

export function updateTeacherCompensationProfile(
  teacherId: string,
  patch: Partial<{
    compensationModel: TeacherCompensationModel;
    ratePerClass: number;
    baseMonthlySalary: number;
    substituteBonusPerClass: number;
  }>
): TeacherCompensationProfile {
  const nextTeachers = state.teachers.map((t) =>
    t.teacherId === teacherId ? { ...t, ...patch } : t
  );
  const updatedSessions = recalculateUnlockedSessions(
    state.sessions,
    nextTeachers,
    state.penaltyRules,
    state.lockedMonthsMap
  );
  state = {
    ...state,
    teachers: nextTeachers,
    sessions: updatedSessions,
  };
  persistAndNotify();
  void syncTeacherPayrollToFirestore();
  return getTeacherProfileById(teacherId);
}

/**
 * 1. TEACHER JOIN / START SESSION WITH PUNCTUALITY TRACKER
 * Supports both real-time joining and simulating a specific join offset (e.g. +2m ON_TIME, +9m LATE, +18m TEACHER_NO_SHOW)
 */
export function recordTeacherJoinScheduledSession(params: {
  sessionId: string;
  teacherId?: string;
  simulatedOffsetMinutesFromStart?: number;
}): {
  ok: boolean;
  session: ClassSessionAttendanceRecord | null;
  earlyJoinNotification?: StudentEarlyJoinNotificationRecord | null;
  message: string;
} {
  const target = state.sessions.find((s) => s.sessionId === params.sessionId);
  if (!target) {
    return { ok: false, session: null, message: 'Session not found.' };
  }
  if (isPayrollMonthLocked(target.payrollMonth, target.actualTeacherId)) {
    return {
      ok: false,
      session: target,
      message: `Payroll month ${target.payrollMonth} is locked as PAID; retroactive edits are blocked.`,
    };
  }

  const studentSub = getStudentSubscription(target.studentId);
  if (!canStudentJoinLiveClass(studentSub)) {
    return {
      ok: false,
      session: target,
      message: `LOCKED — UNPAID STUDENT: Cannot start session for ${studentSub.studentName} (${studentSub.status}).`,
    };
  }

  // Issue verified one-time token via subscriptionFeeService if not already issued
  let tokenStr = target.feeVerifiedToken;
  const startRes = attemptTeacherStartClass(target.studentId);
  if (startRes.allowed && startRes.token) {
    tokenStr = startRes.token.roomToken;
  }

  const schedMs = Date.parse(target.scheduledStart);
  const joinMs =
    typeof params.simulatedOffsetMinutesFromStart === 'number'
      ? schedMs + params.simulatedOffsetMinutesFromStart * 60000
      : Date.now();
  const joinIso = new Date(joinMs).toISOString();

  const punctuality = evaluateTeacherJoinPunctuality({
    scheduledStartIso: target.scheduledStart,
    teacherJoinedAtIso: joinIso,
    nowMs: joinMs,
    rules: state.penaltyRules,
  });

  const teacherProfile = getTeacherProfileById(params.teacherId || target.actualTeacherId);

  const draft: ClassSessionAttendanceRecord = {
    ...target,
    actualTeacherId: teacherProfile.teacherId,
    actualTeacherName: teacherProfile.teacherName,
    teacherJoinedAt: punctuality.status === 'TEACHER_NO_SHOW' ? null : joinIso,
    feeVerifiedToken: tokenStr,
    attendanceStatus:
      target.isSubstitute && punctuality.status === 'ON_TIME'
        ? 'SUBSTITUTE_COMPLETED'
        : punctuality.status,
    lateMinutes: punctuality.lateMinutes,
    remarks: punctuality.remarks,
  };

  // If teacher joined within cutoff, simulate or record active completion
  if (punctuality.status !== 'TEACHER_NO_SHOW') {
    draft.actualActiveMins = target.scheduledDurationMins;
    draft.teacherLeftAt = new Date(joinMs + target.scheduledDurationMins * 60000).toISOString();
    draft.studentJoinedAt =
      draft.studentJoinedAt || new Date(schedMs + 1 * 60000).toISOString();
  }

  const evaluated = calculateSessionPayrollOutcome({
    session: draft,
    teacherProfile,
    studentSubscription: studentSub,
    rules: state.penaltyRules,
  });

  // Evaluate whether the teacher joined > 5 minutes before scheduledStart to trigger Student Portal early-join notification
  const earlyJoinEval = evaluateTeacherEarlyJoinStudentNotification({
    session: evaluated,
    teacherJoinedAtIso: joinIso,
    minEarlyMinutesThreshold: 5,
  });

  const nextEarlyNotifications =
    earlyJoinEval.shouldTriggerStudentNotification && earlyJoinEval.notification
      ? [
          earlyJoinEval.notification,
          ...state.studentEarlyJoinNotifications.filter(
            (n) => n.sessionId !== evaluated.sessionId
          ),
        ]
      : state.studentEarlyJoinNotifications;

  if (earlyJoinEval.shouldTriggerStudentNotification && earlyJoinEval.notification) {
    evaluated.remarks = `${evaluated.remarks} [Early Join Notification dispatched to ${evaluated.studentName}'s Student Portal (${earlyJoinEval.minutesEarly}m early)].`;
  }

  state = {
    ...state,
    sessions: state.sessions.map((s) => (s.sessionId === evaluated.sessionId ? evaluated : s)),
    studentEarlyJoinNotifications: nextEarlyNotifications,
  };
  persistAndNotify();
  void syncTeacherPayrollToFirestore();

  return {
    ok: true,
    session: evaluated,
    earlyJoinNotification: earlyJoinEval.notification,
    message:
      earlyJoinEval.shouldTriggerStudentNotification && earlyJoinEval.notification
        ? `Early Join (>5m before class)! Student Portal notification dispatched to ${evaluated.studentName} (${earlyJoinEval.minutesEarly}m early) • Net Pay $${evaluated.netClassPay.toFixed(2)}`
        : `${evaluated.studentName} Session (${evaluated.attendanceStatus}): Net Pay $${evaluated.netClassPay.toFixed(
            2
          )} (Penalty: -$${evaluated.penaltyDeducted.toFixed(2)})`,
  };
}

export const EARLY_JOIN_BROADCAST_CHANNEL = 'noorly_student_early_join_channel_v1';
export const EARLY_JOIN_DOM_EVENT = 'noorly:student-early-join-notification';

function broadcastRealTimeEarlyJoinToStudentPortal(
  notification: StudentEarlyJoinNotificationRecord
): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent(EARLY_JOIN_DOM_EVENT, {
        detail: notification,
      })
    );
  } catch {
    // Non-fatal
  }

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(EARLY_JOIN_BROADCAST_CHANNEL);
      bc.postMessage({
        type: 'TEACHER_EARLY_JOIN_NOTIFICATION',
        notification,
      });
      bc.close();
    }
  } catch {
    // Non-fatal
  }
}

/**
 * Helper for Teacher Dashboard to join a scheduled class >5 minutes early (default: 8 mins before scheduledStart)
 * and automatically dispatch an 'Early Join' notification to the Student's Portal.
 */
export function triggerTeacherEarlyJoinWithStudentNotification(params: {
  sessionId: string;
  teacherId?: string;
  minutesBeforeStart?: number; // default: 8 (> 5 mins early)
}): {
  ok: boolean;
  session: ClassSessionAttendanceRecord | null;
  earlyJoinNotification: StudentEarlyJoinNotificationRecord | null;
  message: string;
} {
  const minsEarly = Math.max(6, params.minutesBeforeStart ?? 8);
  const res = recordTeacherJoinScheduledSession({
    sessionId: params.sessionId,
    teacherId: params.teacherId,
    simulatedOffsetMinutesFromStart: -minsEarly,
  });
  if (res.earlyJoinNotification) {
    broadcastRealTimeEarlyJoinToStudentPortal(res.earlyJoinNotification);
  }
  return {
    ok: res.ok,
    session: res.session,
    earlyJoinNotification: res.earlyJoinNotification ?? null,
    message: res.message,
  };
}

/**
 * Teacher Dashboard Video Room Early-Join Detector:
 * Detects when a teacher enters/starts the video room for a session or student more than 5 minutes
 * before the scheduled start time (`scheduledStart`), and automatically triggers a real-time
 * 'Early Join' notification to the corresponding student's portal to encourage them to join early.
 */
export function detectTeacherVideoRoomEarlyJoinAndNotifyStudent(params: {
  sessionId?: string;
  studentId?: string;
  teacherId?: string;
  joinedAtMs?: number;
  minEarlyMinutesThreshold?: number; // default: 5 minutes
}): {
  detectedEarlyJoin: boolean;
  minutesEarly: number;
  session: ClassSessionAttendanceRecord | null;
  notification: StudentEarlyJoinNotificationRecord | null;
  message: string;
} {
  const thresholdMins = Math.max(1, params.minEarlyMinutesThreshold ?? 5);
  const joinedAtMs = params.joinedAtMs ?? Date.now();
  const joinedAtIso = new Date(joinedAtMs).toISOString();

  // Locate target scheduled session by sessionId or studentId
  const targetSession =
    (params.sessionId
      ? state.sessions.find((s) => s.sessionId === params.sessionId)
      : undefined) ||
    (params.studentId
      ? state.sessions.find(
          (s) =>
            s.studentId === params.studentId &&
            (s.attendanceStatus === 'SCHEDULED' || !s.teacherJoinedAt)
        ) || state.sessions.find((s) => s.studentId === params.studentId)
      : undefined) ||
    null;

  if (!targetSession) {
    return {
      detectedEarlyJoin: false,
      minutesEarly: 0,
      session: null,
      notification: null,
      message: 'No matching scheduled session found for early-join detection.',
    };
  }

  const studentSub = getStudentSubscription(targetSession.studentId);
  if (!canStudentJoinLiveClass(studentSub)) {
    return {
      detectedEarlyJoin: false,
      minutesEarly: 0,
      session: targetSession,
      notification: null,
      message: `Student ${studentSub.studentName} account is locked (${studentSub.status}); video room early-join notification blocked.`,
    };
  }

  const evalRes = evaluateTeacherEarlyJoinStudentNotification({
    session: targetSession,
    teacherJoinedAtIso: joinedAtIso,
    minEarlyMinutesThreshold: thresholdMins,
  });

  if (!evalRes.shouldTriggerStudentNotification || !evalRes.notification) {
    return {
      detectedEarlyJoin: false,
      minutesEarly: evalRes.minutesEarly,
      session: targetSession,
      notification: null,
      message: `Teacher joined within ${evalRes.minutesEarly}m of start (threshold: >${thresholdMins}m early). Standard on-time entry recorded.`,
    };
  }

  // Record the early join on the session and push the real-time notification to the Student Portal
  const offsetMins = -Math.max(thresholdMins + 1, evalRes.minutesEarly);
  const joinRes = recordTeacherJoinScheduledSession({
    sessionId: targetSession.sessionId,
    teacherId: params.teacherId || targetSession.actualTeacherId,
    simulatedOffsetMinutesFromStart: offsetMins,
  });

  const activeNotif = joinRes.earlyJoinNotification || evalRes.notification;
  broadcastRealTimeEarlyJoinToStudentPortal(activeNotif);

  return {
    detectedEarlyJoin: true,
    minutesEarly: evalRes.minutesEarly,
    session: joinRes.session,
    notification: activeNotif,
    message: `Real-Time Early-Join Notification dispatched to ${targetSession.studentName}'s Student Portal (${evalRes.minutesEarly} mins before class start)!`,
  };
}

export function acknowledgeStudentEarlyJoinNotification(notificationId: string): void {
  state = {
    ...state,
    studentEarlyJoinNotifications: state.studentEarlyJoinNotifications.map((n) =>
      n.notificationId === notificationId ? { ...n, acknowledgedByStudent: true } : n
    ),
  };
  persistAndNotify();
  void syncTeacherPayrollToFirestore();
}

/**
 * Complete or simulate finishing a session with a specific active duration (e.g., to test Early Leave < 80%)
 */
export function recordTeacherCompleteSessionWithDuration(params: {
  sessionId: string;
  activeDurationMins: number;
  studentLeftEarly?: boolean;
}): {
  ok: boolean;
  session: ClassSessionAttendanceRecord | null;
  message: string;
} {
  const target = state.sessions.find((s) => s.sessionId === params.sessionId);
  if (!target) {
    return { ok: false, session: null, message: 'Session not found.' };
  }
  if (isPayrollMonthLocked(target.payrollMonth, target.actualTeacherId)) {
    return {
      ok: false,
      session: target,
      message: `Payroll month ${target.payrollMonth} is locked as PAID.`,
    };
  }

  const studentSub = getStudentSubscription(target.studentId);
  const teacherProfile = getTeacherProfileById(target.actualTeacherId);
  const schedMs = Date.parse(target.scheduledStart);
  const joinedIso = target.teacherJoinedAt || new Date(schedMs + 1 * 60000).toISOString();
  const leftIso = new Date(Date.parse(joinedIso) + params.activeDurationMins * 60000).toISOString();

  const draft: ClassSessionAttendanceRecord = {
    ...target,
    teacherJoinedAt: joinedIso,
    teacherLeftAt: leftIso,
    actualActiveMins: params.activeDurationMins,
    studentLeftEarly: Boolean(params.studentLeftEarly),
    attendanceStatus:
      target.attendanceStatus === 'SCHEDULED'
        ? target.isSubstitute
          ? 'SUBSTITUTE_COMPLETED'
          : 'ON_TIME'
        : target.attendanceStatus,
  };

  const evaluated = calculateSessionPayrollOutcome({
    session: draft,
    teacherProfile,
    studentSubscription: studentSub,
    rules: state.penaltyRules,
  });

  state = {
    ...state,
    sessions: state.sessions.map((s) => (s.sessionId === evaluated.sessionId ? evaluated : s)),
  };
  persistAndNotify();
  void syncTeacherPayrollToFirestore();

  return {
    ok: true,
    session: evaluated,
    message: `Session updated (${evaluated.attendanceStatus}, ${evaluated.actualActiveMins}m active): Net Pay $${evaluated.netClassPay.toFixed(2)}.`,
  };
}

/**
 * Trigger Teacher No-Show (>15m cutoff passed without teacher joining)
 * Preserves student class quota and raises urgent Admin Substitute Dispatch alert.
 */
export function triggerTeacherNoShowForSession(sessionId: string): {
  ok: boolean;
  session: ClassSessionAttendanceRecord | null;
  message: string;
} {
  const target = state.sessions.find((s) => s.sessionId === sessionId);
  if (!target) {
    return { ok: false, session: null, message: 'Session not found.' };
  }
  if (isPayrollMonthLocked(target.payrollMonth, target.actualTeacherId)) {
    return {
      ok: false,
      session: target,
      message: `Payroll month ${target.payrollMonth} is locked as PAID.`,
    };
  }

  const studentSub = getStudentSubscription(target.studentId);
  const teacherProfile = getTeacherProfileById(target.primaryTeacherId);

  const draft: ClassSessionAttendanceRecord = {
    ...target,
    teacherJoinedAt: null,
    teacherLeftAt: null,
    actualActiveMins: 0,
    attendanceStatus: 'TEACHER_NO_SHOW',
    lateMinutes: state.penaltyRules.noShowCutoffMinutes + 2,
  };

  const evaluated = calculateSessionPayrollOutcome({
    session: draft,
    teacherProfile,
    studentSubscription: studentSub,
    rules: state.penaltyRules,
  });

  state = {
    ...state,
    sessions: state.sessions.map((s) => (s.sessionId === evaluated.sessionId ? evaluated : s)),
  };
  persistAndNotify();
  void syncTeacherPayrollToFirestore();

  return {
    ok: true,
    session: evaluated,
    message: `URGENT ALERT: ${teacherProfile.teacherName} marked TEACHER_NO_SHOW for ${evaluated.studentName}. Student quota preserved & Admin Substitute Dispatch alerted.`,
  };
}

/**
 * STUDENT NO-SHOW PROTECTION ACTION
 * Teacher clicks "Mark Student Absent (Verified Wait)" after joining ON_TIME and waiting >= 10 mins.
 */
export function triggerMarkStudentAbsentVerifiedWait(
  sessionId: string,
  waitedMinutes = 12
): {
  ok: boolean;
  session: ClassSessionAttendanceRecord | null;
  message: string;
} {
  const target = state.sessions.find((s) => s.sessionId === sessionId);
  if (!target) {
    return { ok: false, session: null, message: 'Session not found.' };
  }
  if (isPayrollMonthLocked(target.payrollMonth, target.actualTeacherId)) {
    return {
      ok: false,
      session: target,
      message: `Payroll month ${target.payrollMonth} is locked as PAID.`,
    };
  }

  const studentSub = getStudentSubscription(target.studentId);
  const teacherProfile = getTeacherProfileById(target.actualTeacherId);

  const res = markStudentAbsentVerifiedWait({
    session: {
      ...target,
      studentJoinedAt: null,
      lateMinutes: Math.min(target.lateMinutes, state.penaltyRules.graceMinutes),
    },
    teacherProfile,
    studentSubscription: studentSub,
    rules: state.penaltyRules,
    waitedMinutes,
  });

  if (!res.ok) {
    return { ok: false, session: target, message: res.error };
  }

  state = {
    ...state,
    sessions: state.sessions.map((s) =>
      s.sessionId === res.updatedSession.sessionId ? res.updatedSession : s
    ),
  };
  persistAndNotify();
  void syncTeacherPayrollToFirestore();

  return {
    ok: true,
    session: res.updatedSession,
    message: `Student No-Show Verified (${waitedMinutes}m wait)! 100% full class pay ($${res.updatedSession.netClassPay.toFixed(
      2
    )}) credited to ${teacherProfile.teacherName}.`,
  };
}

/**
 * 3. TEACHER LEAVE REQUEST & ADMIN SUBSTITUTE TEACHER (BADAL USTAZ) ASSIGNMENT
 */
export function submitTeacherLeaveRequest(params: {
  sessionId?: string;
  teacherId: string;
  studentId: string;
  scheduledStartIso: string;
  reason: string;
}): {
  ok: boolean;
  leaveRequest: TeacherLeaveRequestRecord;
  session: ClassSessionAttendanceRecord;
} {
  const teacher = getTeacherProfileById(params.teacherId);
  const studentSub = getStudentSubscription(params.studentId);
  const nowIso = new Date().toISOString();
  const payrollMonth = params.scheduledStartIso.slice(0, 7);

  let targetSession = params.sessionId
    ? state.sessions.find((s) => s.sessionId === params.sessionId)
    : undefined;

  const leaveId = `LEAVE-REQ-${Date.now().toString(36).toUpperCase().slice(-5)}`;

  if (!targetSession) {
    const newSessionId = `ATT-SESS-${Date.now().toString(36).toUpperCase().slice(-5)}`;
    targetSession = {
      sessionId: newSessionId,
      scheduleId: `SCH-${studentSub.studentId.toUpperCase()}-${Date.now().toString(36).slice(-3).toUpperCase()}`,
      studentId: studentSub.studentId,
      studentName: studentSub.studentName,
      courseTrack: studentSub.courseTrack,
      primaryTeacherId: teacher.teacherId,
      primaryTeacherName: teacher.teacherName,
      actualTeacherId: teacher.teacherId,
      actualTeacherName: teacher.teacherName,
      isSubstitute: false,
      substituteBonusApplied: 0,
      scheduledStart: params.scheduledStartIso,
      scheduledDurationMins: 30,
      teacherJoinedAt: null,
      teacherLeftAt: null,
      actualActiveMins: 0,
      studentJoinedAt: null,
      feeVerifiedToken: canStudentJoinLiveClass(studentSub)
        ? `OTK_${studentSub.studentId.toUpperCase()}_${Date.now().toString(36).toUpperCase()}`
        : null,
      attendanceStatus: 'SCHEDULED',
      lateMinutes: 0,
      baseClassPay: teacher.ratePerClass,
      penaltyDeducted: 0,
      netClassPay: 0,
      payrollMonth,
      remarks: `Teacher Leave Requested: "${params.reason}". Awaiting Admin Substitute Assignment.`,
      leaveRequestId: leaveId,
    };
  } else {
    targetSession = {
      ...targetSession,
      leaveRequestId: leaveId,
      remarks: `Teacher Leave Requested: "${params.reason}". Awaiting Admin Substitute Assignment.`,
    };
  }

  const leaveReq: TeacherLeaveRequestRecord = {
    leaveId,
    sessionId: targetSession.sessionId,
    scheduleId: targetSession.scheduleId,
    teacherId: teacher.teacherId,
    teacherName: teacher.teacherName,
    studentId: studentSub.studentId,
    studentName: studentSub.studentName,
    scheduledStart: targetSession.scheduledStart,
    reason: params.reason.trim() || 'Personal / Medical Leave Request',
    requestedAtIso: nowIso,
    status: 'PENDING_SUBSTITUTE',
    assignedSubstituteTeacherId: null,
    assignedSubstituteTeacherName: null,
    temporarySubRoomToken: null,
  };

  const sessionExists = state.sessions.some((s) => s.sessionId === targetSession!.sessionId);
  state = {
    ...state,
    sessions: sessionExists
      ? state.sessions.map((s) => (s.sessionId === targetSession!.sessionId ? targetSession! : s))
      : [targetSession, ...state.sessions],
    leaveRequests: [leaveReq, ...state.leaveRequests],
  };

  persistAndNotify();
  void syncTeacherPayrollToFirestore();

  return {
    ok: true,
    leaveRequest: leaveReq,
    session: targetSession,
  };
}

export function adminAssignSubstituteTeacher(params: {
  sessionId: string;
  substituteTeacherId: string;
  autoCompleteSession?: boolean;
}): {
  ok: boolean;
  message: string;
  updatedSession: ClassSessionAttendanceRecord | null;
  temporaryToken: string | null;
} {
  const session = state.sessions.find((s) => s.sessionId === params.sessionId);
  if (!session) {
    return {
      ok: false,
      message: 'Target class session not found.',
      updatedSession: null,
      temporaryToken: null,
    };
  }

  const subTeacher = getTeacherProfileById(params.substituteTeacherId);
  const studentSub = getStudentSubscription(session.studentId);

  const assignRes = assignSubstituteTeacherToSession({
    session,
    substituteTeacher: subTeacher,
    studentSubscription: studentSub,
  });

  if (!assignRes.ok) {
    return {
      ok: false,
      message: assignRes.error,
      updatedSession: null,
      temporaryToken: null,
    };
  }

  let finalSession = assignRes.updatedSession;
  if (params.autoCompleteSession) {
    const startMs = Date.parse(finalSession.scheduledStart);
    finalSession = calculateSessionPayrollOutcome({
      session: {
        ...finalSession,
        teacherJoinedAt: new Date(startMs + 1 * 60000).toISOString(),
        teacherLeftAt: new Date(startMs + 31 * 60000).toISOString(),
        actualActiveMins: 30,
        studentJoinedAt: new Date(startMs + 1 * 60000).toISOString(),
        attendanceStatus: 'SUBSTITUTE_COMPLETED',
        lateMinutes: 1,
      },
      teacherProfile: subTeacher,
      studentSubscription: studentSub,
      rules: state.penaltyRules,
    });
  }

  const nextLeaves = state.leaveRequests.map((lr) =>
    lr.sessionId === session.sessionId
      ? {
          ...lr,
          status: (params.autoCompleteSession ? 'RESOLVED' : 'SUBSTITUTE_ASSIGNED') as
            | 'SUBSTITUTE_ASSIGNED'
            | 'RESOLVED',
          assignedSubstituteTeacherId: subTeacher.teacherId,
          assignedSubstituteTeacherName: subTeacher.teacherName,
          temporarySubRoomToken: assignRes.temporaryRoomToken,
        }
      : lr
  );

  state = {
    ...state,
    sessions: state.sessions.map((s) => (s.sessionId === finalSession.sessionId ? finalSession : s)),
    leaveRequests: nextLeaves,
  };
  persistAndNotify();
  void syncTeacherPayrollToFirestore();

  return {
    ok: true,
    message: `Assigned ${subTeacher.teacherName} as Substitute Teacher (Badal Ustaz) with temporary single-session token ${assignRes.temporaryRoomToken}.`,
    updatedSession: finalSession,
    temporaryToken: assignRes.temporaryRoomToken,
  };
}

/**
 * 4. MONTHLY PAYROLL LEDGER, PAYSLIP MODAL, WHATSAPP SUMMARY & LOCK MONTH AS PAID
 */
export function getAllTeachersMonthlyPayrollSummaries(
  payrollMonth: string = state.selectedPayrollMonth
): MonthlyTeacherPayrollSummary[] {
  return state.teachers.map((teacher) =>
    computeMonthlyTeacherPayrollSummary({
      teacher,
      sessions: state.sessions,
      rules: state.penaltyRules,
      payrollMonth,
      lockedMonthsMap: state.lockedMonthsMap,
    })
  );
}

export function openTeacherPayslipModal(
  teacherId: string,
  payrollMonth: string = state.selectedPayrollMonth
): MonthlyTeacherPayrollSummary {
  const teacher = getTeacherProfileById(teacherId);
  const summary = computeMonthlyTeacherPayrollSummary({
    teacher,
    sessions: state.sessions,
    rules: state.penaltyRules,
    payrollMonth,
    lockedMonthsMap: state.lockedMonthsMap,
  });
  state = {
    ...state,
    activePayslipModal: summary,
  };
  persistAndNotify();
  return summary;
}

export function closeTeacherPayslipModal(): void {
  state = {
    ...state,
    activePayslipModal: null,
  };
  persistAndNotify();
}

export function markPayrollMonthAsPaidAndLocked(
  payrollMonth: string = state.selectedPayrollMonth,
  teacherId?: string
): void {
  const nowIso = new Date().toISOString();
  const key = teacherId ? `${payrollMonth}_${teacherId}` : payrollMonth;

  const nextMap = {
    ...state.lockedMonthsMap,
    [key]: {
      locked: true,
      paidAtIso: nowIso,
    },
  };

  state = {
    ...state,
    lockedMonthsMap: nextMap,
    activePayslipModal: state.activePayslipModal
      ? {
          ...state.activePayslipModal,
          isMonthLockedPaid: true,
          paidAtIso: nowIso,
        }
      : null,
  };
  persistAndNotify();
  void syncTeacherPayrollToFirestore();
}

export function getTeacherSalaryWhatsAppUrl(
  teacherId: string,
  payrollMonth: string = state.selectedPayrollMonth
): { messageText: string; waUrl: string; summary: MonthlyTeacherPayrollSummary } {
  const teacher = getTeacherProfileById(teacherId);
  const summary = computeMonthlyTeacherPayrollSummary({
    teacher,
    sessions: state.sessions,
    rules: state.penaltyRules,
    payrollMonth,
    lockedMonthsMap: state.lockedMonthsMap,
  });
  const messageText = buildTeacherSalaryWhatsAppSummary(summary);
  const cleanDigits = teacher.whatsappPhone.replace(/[^0-9]/g, '') || '966505550192';
  const waUrl = `https://wa.me/${cleanDigits}?text=${encodeURIComponent(messageText)}`;
  return { messageText, waUrl, summary };
}

export function resetSampleAttendanceAndPayrollData(): void {
  const nowMs = Date.now();
  const currentMonth = new Date(nowMs).toISOString().slice(0, 7);
  const sample = buildDefaultSampleAttendanceAndLeaves(nowMs);
  const teachers = buildDefaultTeacherProfiles();

  state = {
    teachers,
    penaltyRules: buildDefaultPenaltyRules(),
    sessions: sample.sessions,
    leaveRequests: sample.leaveRequests,
    studentEarlyJoinNotifications: [],
    lockedMonthsMap: {},
    activeTeacherId: teachers[0].teacherId,
    selectedPayrollMonth: currentMonth,
    activePayslipModal: null,
  };
  persistAndNotify();
  void syncTeacherPayrollToFirestore();
}

export async function syncTeacherPayrollToFirestore(): Promise<boolean> {
  if (!auth.currentUser) return false;
  const path = `${FIRESTORE_COLLECTION}/${FIRESTORE_DOC_ID}`;
  try {
    const payloadJson = JSON.stringify({
      version: '1.0.0',
      updatedAt: new Date().toISOString(),
      teachers: state.teachers,
      penaltyRules: state.penaltyRules,
      sessions: state.sessions,
      leaveRequests: state.leaveRequests,
      studentEarlyJoinNotifications: state.studentEarlyJoinNotifications,
      lockedMonthsMap: state.lockedMonthsMap,
    });
    const nowIso = new Date().toISOString();
    await setDoc(
      doc(db, FIRESTORE_COLLECTION, FIRESTORE_DOC_ID),
      {
        ownerId: auth.currentUser.uid,
        payloadJson,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch {
      // Non-fatal in background sync
    }
    return false;
  }
}

export async function pullTeacherPayrollFromFirestore(): Promise<boolean> {
  if (!auth.currentUser) return false;
  const path = `${FIRESTORE_COLLECTION}/${FIRESTORE_DOC_ID}`;
  try {
    const snap = await getDoc(doc(db, FIRESTORE_COLLECTION, FIRESTORE_DOC_ID));
    if (snap.exists()) {
      const data = snap.data();
      if (typeof data?.payloadJson === 'string') {
        const parsed = JSON.parse(data.payloadJson);
        if (Array.isArray(parsed.sessions) && Array.isArray(parsed.teachers)) {
          state = {
            ...state,
            teachers: parsed.teachers,
            penaltyRules: parsed.penaltyRules || state.penaltyRules,
            sessions: parsed.sessions,
            leaveRequests: parsed.leaveRequests || state.leaveRequests,
            studentEarlyJoinNotifications:
              parsed.studentEarlyJoinNotifications || state.studentEarlyJoinNotifications,
            lockedMonthsMap: parsed.lockedMonthsMap || state.lockedMonthsMap,
          };
          persistAndNotify();
          return true;
        }
      }
    }
    return false;
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.GET, path);
    } catch {
      // Non-fatal
    }
    return false;
  }
}
