import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, OperationType, handleFirestoreError } from '../firebase';
import { getZeroTrustAuthState } from './zeroTrustAuthService';
import {
  StudentSubscriptionRecord,
  DynamicClassSessionToken,
  SecurityAndClassAuditEntry,
  VerifiedTeacherPayrollSession,
  WhatsAppAutomationConfig,
  SubscriptionStatus,
  PaymentMethodType,
  ReminderStage,
  PaymentHistoryEntry,
  ReminderQueueItem,
  AdminFeeDashboardKpis,
  buildDefaultSampleSubscriptions,
  evaluateSubscriptionAutoLock,
  canStudentJoinLiveClass,
  canTeacherStartLiveClass,
  issueOneTimeClassSessionToken,
  validateClassSessionToken,
  invalidateClassSessionToken,
  processVerifiedFeePayment,
  submitManualPaymentSlipForReview,
  buildBilingualWhatsAppFeeMessage,
  buildAdminReminderQueue,
  computeAdminFeeDashboardKpis,
  maskPhoneNumberForTeacher,
  maskEmailForTeacher,
  toIsoDateString,
  addDaysToIsoDate,
  getBillingCycleKey,
  hasReminderBeenSentInCycleStage,
} from '../utils/subscriptionFeeEngine';

const STORAGE_KEY = 'noorly_fee_subscription_engine_v2';
const FIRESTORE_COLLECTION = 'academy_state';
const FIRESTORE_DOC_ID = 'fee_control_v1';

export interface SubscriptionFeeSystemState {
  subscriptions: StudentSubscriptionRecord[];
  activeTokens: Record<string, DynamicClassSessionToken>;
  securityAuditLogs: SecurityAndClassAuditEntry[];
  verifiedPayrollSessions: VerifiedTeacherPayrollSession[];
  whatsappConfig: WhatsAppAutomationConfig;
  lastEvaluatedAt: string;
  latestGeneratedInvoice: PaymentHistoryEntry | null;
  latestInvoiceStudent: StudentSubscriptionRecord | null;
}

type Listener = (state: SubscriptionFeeSystemState) => void;
const listeners = new Set<Listener>();

function buildInitialSecurityLogs(nowMs: number = Date.now()): SecurityAndClassAuditEntry[] {
  return [
    {
      id: 'AUD-SEED-101',
      timestampIso: new Date(nowMs - 2 * 60 * 60 * 1000).toISOString(),
      eventType: 'CLASS_SESSION_ENDED',
      severity: 'INFO',
      actorRole: 'teacher',
      actorName: 'Qari Abdullah Al-Makki',
      studentId: 'zaid',
      studentName: 'Zaid Ahmed',
      teacherId: 'qari_abdullah',
      teacherName: 'Qari Abdullah Al-Makki',
      roomToken: 'OTK_ZAID_M8K29A_8A41F2',
      durationMinutes: 30,
      verifiedForPayroll: true,
      details: 'Completed 30-min Structured Hifz-ul-Quran session with verified active token.',
    },
    {
      id: 'AUD-SEED-102',
      timestampIso: new Date(nowMs - 45 * 60 * 1000).toISOString(),
      eventType: 'BLOCKED_TEACHER_START_ATTEMPT',
      severity: 'CRITICAL',
      actorRole: 'teacher',
      actorName: 'Qari Bilal Hassan',
      studentId: 'bilal',
      studentName: 'Bilal Ahmed',
      teacherId: 'qari_bilal',
      teacherName: 'Qari Bilal Hassan',
      roomToken: null,
      durationMinutes: 0,
      verifiedForPayroll: false,
      details:
        'Anti-Bypass Guard blocked teacher start attempt: Student status is LOCKED_UNPAID ($55 USD overdue).',
    },
  ];
}

function buildInitialVerifiedPayroll(nowMs: number = Date.now()): VerifiedTeacherPayrollSession[] {
  return [
    {
      sessionId: 'PAY-SESS-901',
      roomToken: 'OTK_ZAID_M8K29A_8A41F2',
      studentId: 'zaid',
      studentName: 'Zaid Ahmed',
      teacherId: 'qari_abdullah',
      teacherName: 'Qari Abdullah Al-Makki',
      courseTrack: 'Structured Hifz-ul-Quran',
      startedAtIso: new Date(nowMs - 2.5 * 60 * 60 * 1000).toISOString(),
      endedAtIso: new Date(nowMs - 2 * 60 * 60 * 1000).toISOString(),
      durationMinutes: 30,
      subscriptionStatusVerified: 'ACTIVE_PAID',
      ratePerSessionUSD: 8.5,
      verifiedPayoutUSD: 8.5,
    },
    {
      sessionId: 'PAY-SESS-902',
      roomToken: 'OTK_MARYAM_M8J10B_3C19D8',
      studentId: 'maryam',
      studentName: 'Maryam Ahmed',
      teacherId: 'ustadha_fatima',
      teacherName: 'Ustadha Fatima Zahra',
      courseTrack: 'Interactive Noorani Qaida',
      startedAtIso: new Date(nowMs - 26 * 60 * 60 * 1000).toISOString(),
      endedAtIso: new Date(nowMs - 25.5 * 60 * 60 * 1000).toISOString(),
      durationMinutes: 30,
      subscriptionStatusVerified: 'TRIAL_ACTIVE',
      ratePerSessionUSD: 7.5,
      verifiedPayoutUSD: 7.5,
    },
  ];
}

function loadInitialState(): SubscriptionFeeSystemState {
  const nowMs = Date.now();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SubscriptionFeeSystemState>;
      if (Array.isArray(parsed.subscriptions) && parsed.subscriptions.length > 0) {
        return {
          subscriptions: parsed.subscriptions,
          activeTokens: parsed.activeTokens || {},
          securityAuditLogs: Array.isArray(parsed.securityAuditLogs)
            ? parsed.securityAuditLogs
            : buildInitialSecurityLogs(nowMs),
          verifiedPayrollSessions: Array.isArray(parsed.verifiedPayrollSessions)
            ? parsed.verifiedPayrollSessions
            : buildInitialVerifiedPayroll(nowMs),
          whatsappConfig: parsed.whatsappConfig || {
            whatsappApiUrl: 'https://api.ultramsg.com/instance94812/messages/chat',
            apiToken: '',
            senderNumber: '+15550199482',
            autoRemindersEnabled: true,
            paymentBaseLink: 'https://noorly.academy/pay',
          },
          lastEvaluatedAt: parsed.lastEvaluatedAt || new Date(nowMs).toISOString(),
          latestGeneratedInvoice: null,
          latestInvoiceStudent: null,
        };
      }
    }
  } catch (err) {
    console.warn('[SubscriptionFeeService] Failed to parse localStorage state:', err);
  }

  return {
    subscriptions: buildDefaultSampleSubscriptions(nowMs),
    activeTokens: {},
    securityAuditLogs: buildInitialSecurityLogs(nowMs),
    verifiedPayrollSessions: buildInitialVerifiedPayroll(nowMs),
    whatsappConfig: {
      whatsappApiUrl: 'https://api.ultramsg.com/instance94812/messages/chat',
      apiToken: '',
      senderNumber: '+15550199482',
      autoRemindersEnabled: true,
      paymentBaseLink: 'https://noorly.academy/pay',
    },
    lastEvaluatedAt: new Date(nowMs).toISOString(),
    latestGeneratedInvoice: null,
    latestInvoiceStudent: null,
  };
}

let state: SubscriptionFeeSystemState = loadInitialState();

function persistAndNotify(): void {
  try {
    const serializable = {
      subscriptions: state.subscriptions,
      activeTokens: state.activeTokens,
      securityAuditLogs: state.securityAuditLogs.slice(0, 150),
      verifiedPayrollSessions: state.verifiedPayrollSessions.slice(0, 150),
      whatsappConfig: state.whatsappConfig,
      lastEvaluatedAt: state.lastEvaluatedAt,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
  } catch (err) {
    console.warn('[SubscriptionFeeService] LocalStorage write failed:', err);
  }

  syncStateToLegacyAppState();

  listeners.forEach((fn) => {
    try {
      fn(state);
    } catch (e) {
      console.error('[SubscriptionFeeService] Listener error:', e);
    }
  });
}

function syncStateToLegacyAppState(): void {
  const win = window as unknown as {
    appState?: {
      students?: Record<string, Record<string, unknown>>;
      activeStudent?: string;
    };
  };
  if (!win.appState || !win.appState.students) return;

  for (const sub of state.subscriptions) {
    const stu = win.appState.students[sub.studentId];
    if (stu) {
      stu.subscriptionStatus = sub.status;
      stu.monthlyFee = sub.monthlyFee;
      stu.nextDueDate = sub.nextDueDate;
      stu.planName = sub.planName;
      stu.maskedPhone = maskPhoneNumberForTeacher(sub.guardianPhone);
      stu.maskedEmail = maskEmailForTeacher(sub.guardianEmail);
    }
  }
}

export function getSubscriptionFeeState(): SubscriptionFeeSystemState {
  return state;
}

export function subscribeSubscriptionFeeState(listener: Listener): () => void {
  listeners.add(listener);
  listener(state);
  return () => {
    listeners.delete(listener);
  };
}

export function getStudentSubscription(studentId: string): StudentSubscriptionRecord {
  const existing = state.subscriptions.find((s) => s.studentId === studentId);
  if (existing) return existing;
  return state.subscriptions[0];
}

export function getActivePortalStudentId(): string {
  const win = window as unknown as {
    appState?: { activeStudent?: string };
  };
  const id = win.appState?.activeStudent || 'zaid';
  const exists = state.subscriptions.some((s) => s.studentId === id);
  return exists ? id : 'zaid';
}

export function setActiveStudentProfile(studentId: string): void {
  const win = window as unknown as {
    appState?: { activeStudent?: string };
  };
  if (win.appState && typeof win.appState === 'object') {
    win.appState.activeStudent = studentId;
  }
  persistAndNotify();
}

/**
 * 1. AUTO-LOCK ENGINE
 * Runs on every app load, portal switch, student switch, and every 60 seconds.
 */
export function runAutoLockEvaluationPass(now: Date = new Date()): {
  changedCount: number;
  newlyLockedStudents: string[];
} {
  const nowMs = now.getTime();
  let changedCount = 0;
  const newlyLockedStudents: string[] = [];
  const nextAuditLogs = [...state.securityAuditLogs];

  const updatedSubs = state.subscriptions.map((sub) => {
    const res = evaluateSubscriptionAutoLock(sub, nowMs);
    if (res.changed) {
      changedCount++;
      if (res.updated.status === 'TRIAL_EXPIRED' || res.updated.status === 'LOCKED_UNPAID') {
        newlyLockedStudents.push(res.updated.studentName);
        nextAuditLogs.unshift({
          id: `AUD-AUTOLOCK-${nowMs.toString(36).toUpperCase()}-${Math.random()
            .toString(36)
            .slice(2, 5)
            .toUpperCase()}`,
          timestampIso: now.toISOString(),
          eventType: 'AUTO_LOCK_TRANSITION',
          severity: 'WARNING',
          actorRole: 'system',
          actorName: 'Auto-Lock Engine',
          studentId: res.updated.studentId,
          studentName: res.updated.studentName,
          teacherId: res.updated.assignedTeacherId,
          teacherName: res.updated.assignedTeacherName,
          roomToken: null,
          durationMinutes: 0,
          verifiedForPayroll: false,
          details: res.reason || `Auto-locked to ${res.updated.status}`,
        });
      }
      return res.updated;
    }
    return sub;
  });

  state = {
    ...state,
    subscriptions: updatedSubs,
    securityAuditLogs: nextAuditLogs,
    lastEvaluatedAt: now.toISOString(),
  };

  if (changedCount > 0) {
    persistAndNotify();
  }
  return { changedCount, newlyLockedStudents };
}

/**
 * Student Portal Hard Lock Verification & Class Join
 */
export function attemptStudentJoinClass(studentId?: string): {
  allowed: boolean;
  token: DynamicClassSessionToken | null;
  subscription: StudentSubscriptionRecord;
  errorReason: string | null;
} {
  const now = new Date();
  const nowMs = now.getTime();
  runAutoLockEvaluationPass(now);
  const targetId = studentId || getActivePortalStudentId();
  const sub = getStudentSubscription(targetId);

  if (!canStudentJoinLiveClass(sub)) {
    const reason = `Student join blocked: ${sub.studentName} subscription status is ${sub.status}. Fee due: $${sub.monthlyFee} ${sub.currency}.`;
    const auditEntry: SecurityAndClassAuditEntry = {
      id: `AUD-STU-BLK-${nowMs.toString(36).toUpperCase()}`,
      timestampIso: now.toISOString(),
      eventType: 'BLOCKED_STUDENT_JOIN_ATTEMPT',
      severity: 'CRITICAL',
      actorRole: 'student',
      actorName: sub.studentName,
      studentId: sub.studentId,
      studentName: sub.studentName,
      teacherId: sub.assignedTeacherId,
      teacherName: sub.assignedTeacherName,
      roomToken: null,
      durationMinutes: 0,
      verifiedForPayroll: false,
      details: reason,
    };
    state = {
      ...state,
      securityAuditLogs: [auditEntry, ...state.securityAuditLogs],
    };
    persistAndNotify();
    return {
      allowed: false,
      token: null,
      subscription: sub,
      errorReason: reason,
    };
  }

  const tokenResult = issueOneTimeClassSessionToken({
    subscription: sub,
    actorRole: 'student',
    nowMs,
  });

  if (!tokenResult.ok) {
    return {
      allowed: false,
      token: null,
      subscription: sub,
      errorReason: tokenResult.error,
    };
  }

  const auditEntry: SecurityAndClassAuditEntry = {
    id: `AUD-SESS-START-${nowMs.toString(36).toUpperCase()}`,
    timestampIso: now.toISOString(),
    eventType: 'CLASS_SESSION_STARTED',
    severity: 'INFO',
    actorRole: 'student',
    actorName: sub.studentName,
    studentId: sub.studentId,
    studentName: sub.studentName,
    teacherId: sub.assignedTeacherId,
    teacherName: sub.assignedTeacherName,
    roomToken: tokenResult.token.roomToken,
    durationMinutes: 0,
    verifiedForPayroll: true,
    details: `Student joined live class with verified one-time session token ${tokenResult.token.roomToken}.`,
  };

  state = {
    ...state,
    activeTokens: {
      ...state.activeTokens,
      [sub.studentId]: tokenResult.token,
    },
    securityAuditLogs: [auditEntry, ...state.securityAuditLogs],
  };
  persistAndNotify();

  return {
    allowed: true,
    token: tokenResult.token,
    subscription: sub,
    errorReason: null,
  };
}

/**
 * 2. ANTI-BYPASS & ANTI-POACHING SECURITY: Teacher Start Class
 */
export function attemptTeacherStartClass(studentId: string): {
  allowed: boolean;
  token: DynamicClassSessionToken | null;
  subscription: StudentSubscriptionRecord;
  errorReason: string | null;
} {
  const now = new Date();
  const nowMs = now.getTime();
  runAutoLockEvaluationPass(now);
  const sub = getStudentSubscription(studentId);

  if (!canTeacherStartLiveClass(sub)) {
    const reason = `Anti-Bypass Security Block: Teacher (${sub.assignedTeacherName}) attempted to start class for unpaid/locked student ${sub.studentName} (${sub.status}).`;
    const auditEntry: SecurityAndClassAuditEntry = {
      id: `AUD-TCH-BLK-${nowMs.toString(36).toUpperCase()}`,
      timestampIso: now.toISOString(),
      eventType: 'BLOCKED_TEACHER_START_ATTEMPT',
      severity: 'CRITICAL',
      actorRole: 'teacher',
      actorName: sub.assignedTeacherName,
      studentId: sub.studentId,
      studentName: sub.studentName,
      teacherId: sub.assignedTeacherId,
      teacherName: sub.assignedTeacherName,
      roomToken: null,
      durationMinutes: 0,
      verifiedForPayroll: false,
      details: reason,
    };
    state = {
      ...state,
      securityAuditLogs: [auditEntry, ...state.securityAuditLogs],
    };
    persistAndNotify();
    return {
      allowed: false,
      token: null,
      subscription: sub,
      errorReason: reason,
    };
  }

  const tokenResult = issueOneTimeClassSessionToken({
    subscription: sub,
    actorRole: 'teacher',
    nowMs,
  });

  if (!tokenResult.ok) {
    return {
      allowed: false,
      token: null,
      subscription: sub,
      errorReason: tokenResult.error,
    };
  }

  const auditEntry: SecurityAndClassAuditEntry = {
    id: `AUD-TCH-START-${nowMs.toString(36).toUpperCase()}`,
    timestampIso: now.toISOString(),
    eventType: 'CLASS_SESSION_STARTED',
    severity: 'INFO',
    actorRole: 'teacher',
    actorName: sub.assignedTeacherName,
    studentId: sub.studentId,
    studentName: sub.studentName,
    teacherId: sub.assignedTeacherId,
    teacherName: sub.assignedTeacherName,
    roomToken: tokenResult.token.roomToken,
    durationMinutes: 0,
    verifiedForPayroll: true,
    details: `Teacher ${sub.assignedTeacherName} started verified session (${tokenResult.token.roomToken}) for ${sub.studentName}.`,
  };

  state = {
    ...state,
    activeTokens: {
      ...state.activeTokens,
      [sub.studentId]: tokenResult.token,
    },
    securityAuditLogs: [auditEntry, ...state.securityAuditLogs],
  };
  persistAndNotify();

  return {
    allowed: true,
    token: tokenResult.token,
    subscription: sub,
    errorReason: null,
  };
}

/**
 * Re-verify fee status right before mounting video call room so no student or teacher can bypass UI button.
 */
export function verifyPreMountVideoRoom(studentId?: string): {
  allowed: boolean;
  subscription: StudentSubscriptionRecord;
  activeToken: DynamicClassSessionToken | null;
  blockReason: string | null;
} {
  const now = new Date();
  const nowMs = now.getTime();
  runAutoLockEvaluationPass(now);
  const targetId = studentId || getActivePortalStudentId();
  const sub = getStudentSubscription(targetId);

  if (!canStudentJoinLiveClass(sub)) {
    const blockReason = `Video Room Initialization Blocked: ${sub.studentName} status is ${sub.status}. Fee payment of $${sub.monthlyFee} ${sub.currency} is required.`;
    const auditEntry: SecurityAndClassAuditEntry = {
      id: `AUD-MOUNT-BLK-${nowMs.toString(36).toUpperCase()}`,
      timestampIso: now.toISOString(),
      eventType: 'BLOCKED_UNVERIFIED_ROOM_MOUNT',
      severity: 'CRITICAL',
      actorRole: 'student',
      actorName: sub.studentName,
      studentId: sub.studentId,
      studentName: sub.studentName,
      teacherId: sub.assignedTeacherId,
      teacherName: sub.assignedTeacherName,
      roomToken: null,
      durationMinutes: 0,
      verifiedForPayroll: false,
      details: blockReason,
    };
    state = {
      ...state,
      securityAuditLogs: [auditEntry, ...state.securityAuditLogs],
    };
    persistAndNotify();
    return {
      allowed: false,
      subscription: sub,
      activeToken: null,
      blockReason,
    };
  }

  let currentToken = state.activeTokens[sub.studentId] || null;
  if (!currentToken || !validateClassSessionToken(currentToken, sub, nowMs).valid) {
    const issued = issueOneTimeClassSessionToken({
      subscription: sub,
      actorRole: 'student',
      nowMs,
    });
    if (issued.ok) {
      currentToken = issued.token;
      state = {
        ...state,
        activeTokens: {
          ...state.activeTokens,
          [sub.studentId]: currentToken,
        },
      };
      persistAndNotify();
    }
  }

  return {
    allowed: true,
    subscription: sub,
    activeToken: currentToken,
    blockReason: null,
  };
}

/**
 * End active class, invalidate one-time session token, decrement trial class if applicable, and log verified teacher payroll session.
 */
export function endActiveClassAndInvalidateToken(
  studentId?: string,
  simulatedDurationMinutes = 30
): {
  invalidatedToken: DynamicClassSessionToken;
  payrollSession: VerifiedTeacherPayrollSession | null;
  updatedSubscription: StudentSubscriptionRecord;
} {
  const targetId = studentId || getActivePortalStudentId();
  const sub = getStudentSubscription(targetId);
  const existingToken = state.activeTokens[sub.studentId];
  const now = new Date();
  const nowMs = now.getTime();
  const issuedAtMs = nowMs - simulatedDurationMinutes * 60 * 1000;

  const tokenToInvalidate: DynamicClassSessionToken = existingToken || {
    roomToken: `OTK_${sub.studentId.toUpperCase()}_${nowMs.toString(36).toUpperCase().slice(-6)}`,
    roomId: `vroom_${sub.studentId}_${nowMs}`,
    studentId: sub.studentId,
    studentName: sub.studentName,
    teacherId: sub.assignedTeacherId,
    teacherName: sub.assignedTeacherName,
    courseTrack: sub.courseTrack,
    issuedByRole: 'teacher',
    issuedAtIso: new Date(issuedAtMs).toISOString(),
    issuedAtMs,
    expiresAtIso: new Date(nowMs + 25 * 60 * 1000).toISOString(),
    expiresAtMs: nowMs + 25 * 60 * 1000,
    invalidatedAtIso: null,
    status: 'ACTIVE',
    subscriptionStatusAtIssue: sub.status === 'TRIAL_ACTIVE' ? 'TRIAL_ACTIVE' : 'ACTIVE_PAID',
  };

  const rate = sub.status === 'TRIAL_ACTIVE' ? 7.5 : 8.5;
  const { invalidatedToken, payrollSession } = invalidateClassSessionToken(
    tokenToInvalidate,
    nowMs,
    rate
  );

  let updatedSub: StudentSubscriptionRecord = { ...sub };
  if (sub.status === 'TRIAL_ACTIVE' && sub.trialClassesRemaining > 0) {
    const nextRemaining = Math.max(0, sub.trialClassesRemaining - 1);
    updatedSub = {
      ...sub,
      trialClassesRemaining: nextRemaining,
    };
    const autoLockCheck = evaluateSubscriptionAutoLock(updatedSub, nowMs);
    updatedSub = autoLockCheck.updated;
  }

  const nextActiveTokens = { ...state.activeTokens };
  delete nextActiveTokens[sub.studentId];

  const auditEntry: SecurityAndClassAuditEntry = {
    id: `AUD-SESS-END-${nowMs.toString(36).toUpperCase()}`,
    timestampIso: now.toISOString(),
    eventType: 'CLASS_SESSION_ENDED',
    severity: 'INFO',
    actorRole: 'teacher',
    actorName: sub.assignedTeacherName,
    studentId: sub.studentId,
    studentName: sub.studentName,
    teacherId: sub.assignedTeacherId,
    teacherName: sub.assignedTeacherName,
    roomToken: invalidatedToken.roomToken,
    durationMinutes: simulatedDurationMinutes,
    verifiedForPayroll: Boolean(payrollSession),
    details: `Class ended. One-time token ${invalidatedToken.roomToken} permanently invalidated. Verified ${simulatedDurationMinutes}m credited to teacher payroll.`,
  };

  state = {
    ...state,
    subscriptions: state.subscriptions.map((s) => (s.studentId === sub.studentId ? updatedSub : s)),
    activeTokens: nextActiveTokens,
    verifiedPayrollSessions: payrollSession
      ? [payrollSession, ...state.verifiedPayrollSessions]
      : state.verifiedPayrollSessions,
    securityAuditLogs: [auditEntry, ...state.securityAuditLogs],
  };

  persistAndNotify();
  return {
    invalidatedToken,
    payrollSession,
    updatedSubscription: updatedSub,
  };
}

/**
 * 3A. ONLINE INSTANT PAYMENT & AUTO-UNLOCK
 */
export function completeInstantOnlinePayment(
  studentId: string,
  method: PaymentMethodType,
  referenceNo?: string
): {
  updatedSubscription: StudentSubscriptionRecord;
  receipt: PaymentHistoryEntry;
  whatsappConfirmationText: string;
} {
  const sub = getStudentSubscription(studentId);
  const nowMs = Date.now();
  const ref = referenceNo || `${method}-TXN-${nowMs.toString(36).toUpperCase()}`;

  const result = processVerifiedFeePayment({
    subscription: sub,
    method,
    referenceNo: ref,
    verifiedBy: 'INSTANT_WEBHOOK_GATEWAY',
    nowMs,
    paymentBaseLink: state.whatsappConfig.paymentBaseLink,
  });

  state = {
    ...state,
    subscriptions: state.subscriptions.map((s) =>
      s.studentId === studentId ? result.updatedSubscription : s
    ),
    latestGeneratedInvoice: result.receipt,
    latestInvoiceStudent: result.updatedSubscription,
  };

  persistAndNotify();
  void syncFeeSystemToFirestore();

  return {
    updatedSubscription: result.updatedSubscription,
    receipt: result.receipt,
    whatsappConfirmationText: result.whatsappConfirmation.messageText,
  };
}

/**
 * 3B. MANUAL TRANSFER / BANK SLIP UPLOAD & SINGLE-CLICK ADMIN APPROVE & UNLOCK
 */
export function submitStudentManualBankSlip(
  studentId: string,
  referenceNo: string,
  slipFileName: string = 'bank-transfer-slip.png'
): StudentSubscriptionRecord {
  const sub = getStudentSubscription(studentId);
  const { updatedSubscription } = submitManualPaymentSlipForReview({
    subscription: sub,
    channelName: 'Bank Transfer / Manual Slip',
    referenceNo,
    slipFileName,
    nowMs: Date.now(),
  });

  state = {
    ...state,
    subscriptions: state.subscriptions.map((s) =>
      s.studentId === studentId ? updatedSubscription : s
    ),
  };
  persistAndNotify();
  void syncFeeSystemToFirestore();
  return updatedSubscription;
}

export function approveStudentManualBankSlip(studentId: string): {
  updatedSubscription: StudentSubscriptionRecord;
  receipt: PaymentHistoryEntry;
  whatsappConfirmationText: string;
} {
  const sub = getStudentSubscription(studentId);
  const nowMs = Date.now();
  const ref =
    sub.pendingManualSubmission?.referenceNo || `BANK-SLIP-${nowMs.toString(36).toUpperCase()}`;

  const result = processVerifiedFeePayment({
    subscription: sub,
    method: 'MANUAL_BANK_SLIP',
    referenceNo: ref,
    verifiedBy: 'ADMIN_MANUAL_APPROVAL',
    nowMs,
    paymentBaseLink: state.whatsappConfig.paymentBaseLink,
  });

  state = {
    ...state,
    subscriptions: state.subscriptions.map((s) =>
      s.studentId === studentId ? result.updatedSubscription : s
    ),
    latestGeneratedInvoice: result.receipt,
    latestInvoiceStudent: result.updatedSubscription,
  };

  persistAndNotify();
  void syncFeeSystemToFirestore();

  return {
    updatedSubscription: result.updatedSubscription,
    receipt: result.receipt,
    whatsappConfirmationText: result.whatsappConfirmation.messageText,
  };
}

export function closeInvoiceModal(): void {
  state = {
    ...state,
    latestGeneratedInvoice: null,
    latestInvoiceStudent: null,
  };
  persistAndNotify();
}

export function openInvoiceReceiptForRecord(studentId: string, receiptId?: string): void {
  const sub = getStudentSubscription(studentId);
  const receipt: PaymentHistoryEntry =
    (receiptId ? sub.paymentHistory.find((p) => p.receiptId === receiptId) : sub.paymentHistory[0]) || {
      receiptId: `RCP-${Date.now().toString(36).toUpperCase()}`,
      invoiceNo: `INV-${Date.now().toString(36).toUpperCase()}`,
      studentId: sub.studentId,
      studentName: sub.studentName,
      planName: sub.planName,
      amount: sub.monthlyFee,
      currency: sub.currency,
      method: 'STRIPE_CARD',
      referenceNo: 'VERIFIED-LEDGER',
      paidAtIso: sub.lastPaymentDate || new Date().toISOString(),
      billingPeriodStart: sub.currentPeriodStart,
      billingPeriodEnd: sub.nextDueDate,
      verifiedBy: 'ADMIN_TREASURY',
      whatsappConfirmationSent: true,
    };

  state = {
    ...state,
    latestGeneratedInvoice: receipt,
    latestInvoiceStudent: sub,
  };
  persistAndNotify();
}

/**
 * 4. AUTOMATED MONTHLY WHATSAPP FEE REMINDERS
 */
export function updateWhatsAppAutomationConfig(
  patch: Partial<WhatsAppAutomationConfig>
): WhatsAppAutomationConfig {
  state = {
    ...state,
    whatsappConfig: {
      ...state.whatsappConfig,
      ...patch,
    },
  };
  persistAndNotify();
  void syncFeeSystemToFirestore();
  return state.whatsappConfig;
}

export async function dispatchWhatsAppFeeReminder(
  studentId: string,
  stage: ReminderStage,
  channel: 'WHATSAPP_API' | 'WHATSAPP_WEB'
): Promise<{
  sent: boolean;
  duplicateBlocked: boolean;
  messageText: string;
  waUrl: string;
}> {
  const sub = getStudentSubscription(studentId);
  const now = new Date();
  const billingCycleKey = getBillingCycleKey(sub.nextDueDate);

  const alreadySent = Boolean(hasReminderBeenSentInCycleStage(sub, billingCycleKey, stage));

  const messageText = buildBilingualWhatsAppFeeMessage({
    subscription: sub,
    stage,
    paymentBaseLink: state.whatsappConfig.paymentBaseLink,
  });
  const cleanPhone = sub.guardianPhone.replace(/[^0-9]/g, '');
  const waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(messageText)}`;

  if (alreadySent && channel === 'WHATSAPP_API') {
    return {
      sent: false,
      duplicateBlocked: true,
      messageText,
      waUrl,
    };
  }

  if (channel === 'WHATSAPP_API' && state.whatsappConfig.whatsappApiUrl) {
    try {
      await fetch(state.whatsappConfig.whatsappApiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: state.whatsappConfig.apiToken || 'DEMO_TOKEN',
          to: sub.guardianPhone,
          from: state.whatsappConfig.senderNumber,
          body: messageText,
          studentId: sub.studentId,
          stage,
        }),
      }).catch(() => {
        // Offline / CORS safe fallback in preview environment
      });
    } catch {
      // Safe fallback
    }
  }

  const newLog = {
    id: `REM-${Date.now().toString(36).toUpperCase()}`,
    studentId: sub.studentId,
    studentName: sub.studentName,
    stage,
    billingCycleKey,
    sentAtIso: now.toISOString(),
    channel,
    messageText,
  };

  const updatedSub: StudentSubscriptionRecord = {
    ...sub,
    reminderLog: [newLog, ...sub.reminderLog],
  };

  state = {
    ...state,
    subscriptions: state.subscriptions.map((s) => (s.studentId === studentId ? updatedSub : s)),
  };
  persistAndNotify();
  void syncFeeSystemToFirestore();

  return {
    sent: true,
    duplicateBlocked: false,
    messageText,
    waUrl,
  };
}

/**
 * 5. ADMIN QUICK ACTIONS
 */
export function adminExtendStudentGracePeriod(
  studentId: string,
  additionalDays = 3
): StudentSubscriptionRecord {
  const sub = getStudentSubscription(studentId);
  const nextGrace = (sub.gracePeriodDays || 0) + additionalDays;
  const dueMs = Date.parse(
    sub.nextDueDate.includes('T') ? sub.nextDueDate : `${sub.nextDueDate}T23:59:59.999Z`
  );
  const graceEndMs = dueMs + nextGrace * 24 * 60 * 60 * 1000;
  const nowMs = Date.now();

  const updated: StudentSubscriptionRecord = {
    ...sub,
    gracePeriodDays: nextGrace,
    status: graceEndMs >= nowMs && sub.status === 'LOCKED_UNPAID' ? 'GRACE_PERIOD' : sub.status,
  };

  state = {
    ...state,
    subscriptions: state.subscriptions.map((s) => (s.studentId === studentId ? updated : s)),
  };
  persistAndNotify();
  void syncFeeSystemToFirestore();
  return updated;
}

export function adminTogglePauseStudentSubscription(studentId: string): StudentSubscriptionRecord {
  const sub = getStudentSubscription(studentId);
  const nextStatus: SubscriptionStatus = sub.status === 'PAUSED' ? 'ACTIVE_PAID' : 'PAUSED';

  const updated: StudentSubscriptionRecord = {
    ...sub,
    status: nextStatus,
  };

  state = {
    ...state,
    subscriptions: state.subscriptions.map((s) => (s.studentId === studentId ? updated : s)),
  };
  persistAndNotify();
  void syncFeeSystemToFirestore();
  return updated;
}

export function adminForceStudentSubscriptionStatus(
  studentId: string,
  targetStatus: SubscriptionStatus
): StudentSubscriptionRecord {
  const sub = getStudentSubscription(studentId);
  const todayIso = toIsoDateString(Date.now());
  const updated: StudentSubscriptionRecord = {
    ...sub,
    status: targetStatus,
  };

  if (targetStatus === 'ACTIVE_PAID') {
    updated.nextDueDate = addDaysToIsoDate(todayIso, 30);
  } else if (targetStatus === 'TRIAL_ACTIVE') {
    updated.trialEndDate = addDaysToIsoDate(todayIso, 1);
    updated.trialClassesRemaining = Math.max(1, updated.trialClassesRemaining || 1);
  } else if (targetStatus === 'TRIAL_EXPIRED') {
    updated.trialEndDate = addDaysToIsoDate(todayIso, -1);
    updated.trialClassesRemaining = 0;
  } else if (targetStatus === 'LOCKED_UNPAID') {
    updated.nextDueDate = addDaysToIsoDate(todayIso, -3);
    updated.gracePeriodDays = 0;
  }

  state = {
    ...state,
    subscriptions: state.subscriptions.map((s) => (s.studentId === studentId ? updated : s)),
  };
  persistAndNotify();
  void syncFeeSystemToFirestore();
  return updated;
}

export function resetSampleTestSubscriptions(): void {
  const nowMs = Date.now();
  state = {
    ...state,
    subscriptions: buildDefaultSampleSubscriptions(nowMs),
    activeTokens: {},
    lastEvaluatedAt: new Date(nowMs).toISOString(),
  };
  persistAndNotify();
}

export function getReminderQueueForAdmin(): ReminderQueueItem[] {
  return buildAdminReminderQueue(
    state.subscriptions,
    Date.now(),
    state.whatsappConfig.paymentBaseLink
  );
}

export function getDashboardKpisForAdmin(): AdminFeeDashboardKpis {
  return computeAdminFeeDashboardKpis(state.subscriptions, state.securityAuditLogs, Date.now());
}

/**
 * JSON Export / Import & Firestore Adapter Hooks
 */
export function exportFeeSystemJsonBackup(): string {
  return JSON.stringify(
    {
      version: '2.0.0',
      exportedAt: new Date().toISOString(),
      subscriptions: state.subscriptions,
      securityAuditLogs: state.securityAuditLogs,
      verifiedPayrollSessions: state.verifiedPayrollSessions,
      whatsappConfig: state.whatsappConfig,
    },
    null,
    2
  );
}

export function importFeeSystemJsonBackup(rawJson: string): { ok: boolean; message: string } {
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed.subscriptions) || parsed.subscriptions.length === 0) {
      return { ok: false, message: 'Invalid backup JSON: missing subscriptions array.' };
    }
    state = {
      ...state,
      subscriptions: parsed.subscriptions,
      securityAuditLogs: Array.isArray(parsed.securityAuditLogs)
        ? parsed.securityAuditLogs
        : state.securityAuditLogs,
      verifiedPayrollSessions: Array.isArray(parsed.verifiedPayrollSessions)
        ? parsed.verifiedPayrollSessions
        : state.verifiedPayrollSessions,
      whatsappConfig: parsed.whatsappConfig || state.whatsappConfig,
      lastEvaluatedAt: new Date().toISOString(),
    };
    persistAndNotify();
    void syncFeeSystemToFirestore();
    return {
      ok: true,
      message: `Imported ${parsed.subscriptions.length} student subscription records.`,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Malformed JSON backup file.',
    };
  }
}

export async function syncFeeSystemToFirestore(): Promise<boolean> {
  if (!auth.currentUser || !getZeroTrustAuthState().isVerifiedAdmin) return false;
  const path = `${FIRESTORE_COLLECTION}/${FIRESTORE_DOC_ID}`;
  try {
    const payloadJson = exportFeeSystemJsonBackup();
    const ref = doc(db, FIRESTORE_COLLECTION, FIRESTORE_DOC_ID);
    const existingSnap = await getDoc(ref);
    if (!existingSnap.exists()) {
      await setDoc(ref, {
        ownerId: auth.currentUser.uid,
        payloadJson,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        payloadJson,
        updatedAt: serverTimestamp(),
      });
    }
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

export async function pullFeeSystemFromFirestore(): Promise<boolean> {
  if (!auth.currentUser || !getZeroTrustAuthState().isVerifiedAdmin) return false;
  const path = `${FIRESTORE_COLLECTION}/${FIRESTORE_DOC_ID}`;
  try {
    const snap = await getDoc(doc(db, FIRESTORE_COLLECTION, FIRESTORE_DOC_ID));
    if (snap.exists()) {
      const data = snap.data();
      if (typeof data?.payloadJson === 'string') {
        const res = importFeeSystemJsonBackup(data.payloadJson);
        return res.ok;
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

let autoLockIntervalId: number | null = null;

export function initializeSubscriptionFeeEngine(): void {
  runAutoLockEvaluationPass(new Date());
  syncStateToLegacyAppState();

  if (autoLockIntervalId === null && typeof window !== 'undefined') {
    autoLockIntervalId = window.setInterval(() => {
      runAutoLockEvaluationPass(new Date());
    }, 60000);
  }
}
