export type SubscriptionStatus =
  | 'TRIAL_ACTIVE'
  | 'TRIAL_EXPIRED'
  | 'ACTIVE_PAID'
  | 'GRACE_PERIOD'
  | 'LOCKED_UNPAID'
  | 'PAUSED';

export type TrialType = 'DAYS' | 'CLASSES';

export type PaymentMethodType =
  | 'STRIPE_CARD'
  | 'PAYPAL'
  | 'JAZZCASH'
  | 'EASYPAISA'
  | 'MANUAL_BANK_SLIP'
  | 'ADMIN_RECORDED';

export type ReminderStage =
  | 'DUE_IN_3_DAYS'
  | 'DUE_TODAY'
  | 'OVERDUE_1_DAY_LOCKED'
  | 'PAYMENT_CONFIRMATION'
  | 'TRIAL_EXPIRING';

export interface PaymentHistoryEntry {
  receiptId: string;
  invoiceNo: string;
  studentId: string;
  studentName: string;
  planName: string;
  amount: number;
  currency: string;
  method: PaymentMethodType;
  referenceNo: string;
  paidAtIso: string;
  billingPeriodStart: string;
  billingPeriodEnd: string;
  verifiedBy: string;
  whatsappConfirmationSent: boolean;
}

export interface ManualPaymentSubmission {
  submissionId: string;
  studentId: string;
  studentName: string;
  amount: number;
  currency: string;
  channelName: string;
  referenceNo: string;
  slipFileName: string;
  notes: string;
  submittedAtIso: string;
  status: 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED';
}

export interface ReminderLogEntry {
  id: string;
  studentId: string;
  studentName: string;
  billingCycleKey: string;
  stage: ReminderStage;
  sentAtIso: string;
  channel: 'WHATSAPP_API' | 'WHATSAPP_WEB';
  messageText: string;
}

export interface StudentSubscriptionRecord {
  studentId: string;
  studentName: string;
  age: number;
  guardianName: string;
  guardianPhone: string;
  guardianEmail: string;
  country: string;
  assignedTeacherId: string;
  assignedTeacherName: string;
  planName: string;
  courseTrack: string;
  monthlyFee: number;
  currency: string;
  status: SubscriptionStatus;
  trialType: TrialType;
  trialEndDate: string;
  trialClassesRemaining: number;
  currentPeriodStart: string;
  nextDueDate: string;
  gracePeriodDays: number;
  lastPaymentDate: string | null;
  paymentHistory: PaymentHistoryEntry[];
  reminderLog: ReminderLogEntry[];
  pendingManualSubmission?: ManualPaymentSubmission | null;
  scheduledWindowLabel?: string;
}

export interface DynamicClassSessionToken {
  roomToken: string;
  roomId: string;
  studentId: string;
  studentName: string;
  teacherId: string;
  teacherName: string;
  courseTrack: string;
  issuedByRole: 'student' | 'teacher' | 'admin';
  issuedAtIso: string;
  issuedAtMs: number;
  expiresAtIso: string;
  expiresAtMs: number;
  invalidatedAtIso: string | null;
  status: 'ACTIVE' | 'EXPIRED' | 'ENDED_INVALIDATED';
  subscriptionStatusAtIssue: SubscriptionStatus;
}

export interface SecurityAndClassAuditEntry {
  id: string;
  timestampIso: string;
  eventType:
    | 'CLASS_SESSION_STARTED'
    | 'CLASS_SESSION_ENDED'
    | 'BLOCKED_STUDENT_JOIN_ATTEMPT'
    | 'BLOCKED_TEACHER_START_ATTEMPT'
    | 'BLOCKED_UNVERIFIED_ROOM_MOUNT'
    | 'AUTO_LOCK_TRANSITION'
    | 'FEE_PAYMENT_AUTO_UNLOCK'
    | 'MANUAL_SLIP_SUBMITTED'
    | 'MANUAL_SLIP_APPROVED'
    | 'WHATSAPP_REMINDER_SENT'
    | 'SUBSCRIPTION_ADMIN_OVERRIDE';
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  actorRole: 'student' | 'teacher' | 'admin' | 'system';
  actorName: string;
  studentId: string;
  studentName: string;
  teacherId: string;
  teacherName: string;
  roomToken: string | null;
  durationMinutes: number;
  verifiedForPayroll: boolean;
  details: string;
}

export interface VerifiedTeacherPayrollSession {
  sessionId: string;
  roomToken: string;
  studentId: string;
  studentName: string;
  teacherId: string;
  teacherName: string;
  courseTrack: string;
  startedAtIso: string;
  endedAtIso: string;
  durationMinutes: number;
  subscriptionStatusVerified: 'TRIAL_ACTIVE' | 'ACTIVE_PAID';
  ratePerSessionUSD: number;
  verifiedPayoutUSD: number;
}

export interface WhatsAppAutomationConfig {
  whatsappApiUrl: string;
  apiToken: string;
  senderNumber: string;
  autoRemindersEnabled: boolean;
  paymentBaseLink: string;
}

export interface ReminderQueueItem {
  studentId: string;
  studentName: string;
  guardianPhone: string;
  planName: string;
  monthlyFee: number;
  currency: string;
  nextDueDate: string;
  daysUntilDue: number;
  status: SubscriptionStatus;
  stage: ReminderStage;
  stageLabel: string;
  billingCycleKey: string;
  alreadySentInStage: boolean;
  lastSentAtIso: string | null;
  bilingualMessage: string;
  whatsappWebUrl: string;
}

export interface AdminFeeDashboardKpis {
  totalCollectedThisMonthUSD: number;
  pendingFeesUSD: number;
  expiringTrialsNext48hCount: number;
  lockedStudentsCount: number;
  unauthorizedAccessAlertsCount: number;
  activePaidStudentsCount: number;
  underReviewSlipsCount: number;
}

export function toIsoDateString(dateOrMs: Date | number): string {
  const d = typeof dateOrMs === 'number' ? new Date(dateOrMs) : dateOrMs;
  return d.toISOString().slice(0, 10);
}

export function addDaysToIsoDate(baseIso: string, days: number): string {
  const parsed = Date.parse(baseIso);
  const startMs = Number.isNaN(parsed) ? Date.now() : parsed;
  const target = new Date(startMs + days * 86400000);
  return target.toISOString().slice(0, 10);
}

export function getBillingCycleKey(dueDateIso: string): string {
  if (!dueDateIso || dueDateIso.length < 7) {
    return new Date().toISOString().slice(0, 7);
  }
  return dueDateIso.slice(0, 7);
}

/**
 * 1. SUBSCRIPTION & TRIAL STATE MACHINE (STRICT AUTO-LOCK EVALUATOR)
 * Runs on every app load, portal switch, and every 60 seconds:
 * - As soon as trialEndDate passes OR trialClassesRemaining reaches 0 -> "TRIAL_EXPIRED"
 * - As soon as nextDueDate (+ gracePeriodDays) passes without a verified payment -> "LOCKED_UNPAID"
 */
export function evaluateSubscriptionAutoLock(
  record: StudentSubscriptionRecord,
  nowMs: number = Date.now()
): {
  updated: StudentSubscriptionRecord;
  changed: boolean;
  previousStatus: SubscriptionStatus;
  reason: string | null;
} {
  const previousStatus = record.status;
  const clone: StudentSubscriptionRecord = {
    ...record,
    paymentHistory: Array.isArray(record.paymentHistory) ? [...record.paymentHistory] : [],
    reminderLog: Array.isArray(record.reminderLog) ? [...record.reminderLog] : [],
  };

  if (clone.status === 'PAUSED') {
    return { updated: clone, changed: false, previousStatus, reason: null };
  }

  // Evaluate Trial Expiry
  if (clone.status === 'TRIAL_ACTIVE') {
    const trialEndMs = Date.parse(
      clone.trialEndDate.includes('T') ? clone.trialEndDate : `${clone.trialEndDate}T23:59:59.999Z`
    );
    const isDateExpired = !Number.isNaN(trialEndMs) && nowMs > trialEndMs;
    const isClassesDepleted = Number(clone.trialClassesRemaining) <= 0;

    if (isDateExpired || isClassesDepleted) {
      clone.status = 'TRIAL_EXPIRED';
      const reason = isClassesDepleted
        ? `Trial classes remaining reached 0 for ${clone.studentName}. Auto-locked as TRIAL_EXPIRED.`
        : `Trial end date (${clone.trialEndDate}) passed for ${clone.studentName}. Auto-locked as TRIAL_EXPIRED.`;
      return {
        updated: clone,
        changed: true,
        previousStatus,
        reason,
      };
    }
    return { updated: clone, changed: false, previousStatus, reason: null };
  }

  // Evaluate Paid / Grace Period Due Date Expiry
  if (clone.status === 'ACTIVE_PAID' || clone.status === 'GRACE_PERIOD') {
    const dueEndMs = Date.parse(
      clone.nextDueDate.includes('T') ? clone.nextDueDate : `${clone.nextDueDate}T23:59:59.999Z`
    );
    const graceDays = Math.max(0, Number(clone.gracePeriodDays) || 0);
    const lockThresholdMs = dueEndMs + graceDays * 86400000;

    if (!Number.isNaN(lockThresholdMs) && nowMs > lockThresholdMs) {
      clone.status = 'LOCKED_UNPAID';
      return {
        updated: clone,
        changed: true,
        previousStatus,
        reason: `Due date (${clone.nextDueDate}) + ${graceDays} grace day(s) passed without verified payment for ${clone.studentName}. Auto-locked as LOCKED_UNPAID.`,
      };
    }

    if (
      clone.status === 'ACTIVE_PAID' &&
      graceDays > 0 &&
      !Number.isNaN(dueEndMs) &&
      nowMs > dueEndMs &&
      nowMs <= lockThresholdMs
    ) {
      clone.status = 'GRACE_PERIOD';
      return {
        updated: clone,
        changed: true,
        previousStatus,
        reason: `Due date (${clone.nextDueDate}) passed for ${clone.studentName}; entered ${graceDays}-day GRACE_PERIOD.`,
      };
    }
  }

  return { updated: clone, changed: false, previousStatus, reason: null };
}

/**
 * STRICT STUDENT PORTAL HARD LOCK:
 * Only "TRIAL_ACTIVE" or "ACTIVE_PAID" permits joining a live class or mounting the video room.
 */
export function canStudentJoinLiveClass(sub: StudentSubscriptionRecord | null | undefined): boolean {
  if (!sub) return false;
  return sub.status === 'TRIAL_ACTIVE' || sub.status === 'ACTIVE_PAID';
}

/**
 * STRICT TEACHER PORTAL HARD LOCK:
 * Teachers are strictly blocked from starting classes for TRIAL_EXPIRED, LOCKED_UNPAID, PAUSED, or non-active students.
 */
export function canTeacherStartLiveClass(sub: StudentSubscriptionRecord | null | undefined): boolean {
  if (!sub) return false;
  return sub.status === 'TRIAL_ACTIVE' || sub.status === 'ACTIVE_PAID';
}

/**
 * 2. CONTACT PRIVACY MASKING (ANTI-POACHING SECURITY)
 * Masks student phone numbers, WhatsApp numbers, and email addresses inside the Teacher Portal.
 */
export function maskPhoneNumberForTeacher(rawPhone: string): string {
  const cleaned = String(rawPhone || '').trim();
  if (!cleaned) return '+•• •••• ••••';
  const digits = cleaned.replace(/[^0-9]/g, '');
  if (digits.length < 6) return '+•• •••• ••••';
  const prefix = cleaned.startsWith('+') ? `+${digits.slice(0, 3)}` : digits.slice(0, 3);
  const suffix = digits.slice(-2);
  return `${prefix} •••• ••${suffix} (Masked)`;
}

export function maskEmailForTeacher(rawEmail: string): string {
  const cleaned = String(rawEmail || '').trim();
  if (!cleaned || !cleaned.includes('@')) return 'p••••@protected.noorly';
  const [local, domain] = cleaned.split('@');
  const safeLocal = local.length > 2 ? `${local.slice(0, 2)}••••` : `${local[0] || 'u'}••••`;
  const domainParts = domain.split('.');
  const tld = domainParts.length > 1 ? domainParts[domainParts.length - 1] : 'com';
  return `${safeLocal}@••••.${tld} (Masked)`;
}

/**
 * 2. DYNAMIC ONE-TIME SESSION TOKENS
 * Generates a unique, time-bound session token ONLY when the system verifies the student
 * is "TRIAL_ACTIVE" or "ACTIVE_PAID" and within the scheduled window.
 */
export function issueOneTimeClassSessionToken(params: {
  subscription: StudentSubscriptionRecord;
  actorRole: 'student' | 'teacher' | 'admin';
  nowMs?: number;
  sessionDurationMinutes?: number;
  isWithinScheduledWindow?: boolean;
}):
  | { ok: true; token: DynamicClassSessionToken }
  | { ok: false; code: 'LOCKED_STATUS' | 'OUTSIDE_SCHEDULE_WINDOW'; error: string } {
  const nowMs = params.nowMs ?? Date.now();
  const { updated: evaluatedSub } = evaluateSubscriptionAutoLock(params.subscription, nowMs);

  if (!canStudentJoinLiveClass(evaluatedSub)) {
    return {
      ok: false,
      code: 'LOCKED_STATUS',
      error: `ACCESS DENIED: Student ${evaluatedSub.studentName} status is "${evaluatedSub.status}". Classes are locked until tuition fee (${evaluatedSub.currency} ${evaluatedSub.monthlyFee}) is verified.`,
    };
  }

  if (params.isWithinScheduledWindow === false) {
    return {
      ok: false,
      code: 'OUTSIDE_SCHEDULE_WINDOW',
      error: `ACCESS DENIED: Class for ${evaluatedSub.studentName} is currently outside its scheduled window.`,
    };
  }

  const durationMins = Math.max(5, Math.min(180, Number(params.sessionDurationMinutes) || 45));
  const expiresAtMs = nowMs + durationMins * 60 * 1000;
  const nonce = Math.random().toString(36).slice(2, 10).toUpperCase();
  const timeHash = nowMs.toString(36).toUpperCase();
  const roomToken = `OTK_${evaluatedSub.studentId.toUpperCase()}_${timeHash}_${nonce}`;
  const roomId = `vroom_${evaluatedSub.studentId}_${nowMs}_${nonce.toLowerCase()}`;

  const token: DynamicClassSessionToken = {
    roomToken,
    roomId,
    studentId: evaluatedSub.studentId,
    studentName: evaluatedSub.studentName,
    teacherId: evaluatedSub.assignedTeacherId,
    teacherName: evaluatedSub.assignedTeacherName,
    courseTrack: evaluatedSub.courseTrack,
    issuedByRole: params.actorRole,
    issuedAtIso: new Date(nowMs).toISOString(),
    issuedAtMs: nowMs,
    expiresAtIso: new Date(expiresAtMs).toISOString(),
    expiresAtMs,
    invalidatedAtIso: null,
    status: 'ACTIVE',
    subscriptionStatusAtIssue: evaluatedSub.status,
  };

  return { ok: true, token };
}

export function validateClassSessionToken(
  token: DynamicClassSessionToken | null | undefined,
  subscription: StudentSubscriptionRecord | null | undefined,
  nowMs: number = Date.now()
): { valid: boolean; reason: string } {
  if (!token) {
    return { valid: false, reason: 'Missing dynamic one-time session token.' };
  }
  if (token.status !== 'ACTIVE' || token.invalidatedAtIso) {
    return { valid: false, reason: `Session token ${token.roomToken} has already been invalidated.` };
  }
  if (nowMs > token.expiresAtMs) {
    return { valid: false, reason: `Session token ${token.roomToken} has expired.` };
  }
  if (!subscription) {
    return { valid: false, reason: 'Student subscription record not found.' };
  }
  const { updated } = evaluateSubscriptionAutoLock(subscription, nowMs);
  if (!canStudentJoinLiveClass(updated)) {
    return {
      valid: false,
      reason: `Student ${updated.studentName} subscription is currently ${updated.status}. Video room initialization blocked.`,
    };
  }
  return { valid: true, reason: 'Verified active session token.' };
}

export function invalidateClassSessionToken(
  token: DynamicClassSessionToken,
  nowMs: number = Date.now(),
  ratePerSessionUSD: number = 8
): {
  invalidatedToken: DynamicClassSessionToken;
  payrollSession: VerifiedTeacherPayrollSession | null;
} {
  const endedIso = new Date(nowMs).toISOString();
  const elapsedMinutes = Math.max(1, Math.round((nowMs - token.issuedAtMs) / 60000));
  const invalidatedToken: DynamicClassSessionToken = {
    ...token,
    status: 'ENDED_INVALIDATED',
    invalidatedAtIso: endedIso,
  };

  const isEligibleForPayroll =
    token.subscriptionStatusAtIssue === 'TRIAL_ACTIVE' ||
    token.subscriptionStatusAtIssue === 'ACTIVE_PAID';

  if (!isEligibleForPayroll) {
    return { invalidatedToken, payrollSession: null };
  }

  const payrollSession: VerifiedTeacherPayrollSession = {
    sessionId: `PAY_${token.roomToken}`,
    roomToken: token.roomToken,
    studentId: token.studentId,
    studentName: token.studentName,
    teacherId: token.teacherId,
    teacherName: token.teacherName,
    courseTrack: token.courseTrack,
    startedAtIso: token.issuedAtIso,
    endedAtIso: endedIso,
    durationMinutes: elapsedMinutes,
    subscriptionStatusVerified: token.subscriptionStatusAtIssue as 'TRIAL_ACTIVE' | 'ACTIVE_PAID',
    ratePerSessionUSD,
    verifiedPayoutUSD: ratePerSessionUSD,
  };

  return { invalidatedToken, payrollSession };
}

/**
 * 3. AUTOMATIC FEE PAYMENT & INSTANT AUTO-UNLOCK
 * - Updates student status to "ACTIVE_PAID"
 * - Extends nextDueDate by 30 days (from current due date or today, whichever is later)
 * - Generates a downloadable/printable Invoice Receipt with unique Receipt ID
 * - Triggers an automatic "Fee Received & Classes Unlocked" WhatsApp confirmation message
 */
export function processVerifiedFeePayment(params: {
  subscription: StudentSubscriptionRecord;
  method: PaymentMethodType;
  referenceNo?: string;
  verifiedBy?: string;
  nowMs?: number;
  paymentBaseLink?: string;
}): {
  updatedSubscription: StudentSubscriptionRecord;
  receipt: PaymentHistoryEntry;
  whatsappConfirmation: ReminderLogEntry;
} {
  const nowMs = params.nowMs ?? Date.now();
  const todayIso = toIsoDateString(nowMs);
  const sub = params.subscription;

  const existingDueMs = Date.parse(
    sub.nextDueDate.includes('T') ? sub.nextDueDate : `${sub.nextDueDate}T00:00:00.000Z`
  );
  const anchorMs = !Number.isNaN(existingDueMs) && existingDueMs > nowMs ? existingDueMs : nowMs;
  const anchorIso = toIsoDateString(anchorMs);
  const newNextDueDate = addDaysToIsoDate(anchorIso, 30);

  const randDigits = Math.floor(100000 + Math.random() * 900000);
  const receiptId = `RCP-${todayIso.slice(0, 4)}-${randDigits}`;
  const invoiceNo = `INV-${todayIso.slice(0, 4)}-${randDigits}`;
  const refNo =
    params.referenceNo && params.referenceNo.trim()
      ? params.referenceNo.trim()
      : `TXN-${Date.now().toString(36).toUpperCase()}`;

  const receipt: PaymentHistoryEntry = {
    receiptId,
    invoiceNo,
    studentId: sub.studentId,
    studentName: sub.studentName,
    planName: sub.planName,
    amount: sub.monthlyFee,
    currency: sub.currency,
    method: params.method,
    referenceNo: refNo,
    paidAtIso: new Date(nowMs).toISOString(),
    billingPeriodStart: todayIso,
    billingPeriodEnd: newNextDueDate,
    verifiedBy: params.verifiedBy || 'Automated Payment Webhook',
    whatsappConfirmationSent: true,
  };

  const cycleKey = getBillingCycleKey(newNextDueDate);
  const confirmationMsg = buildBilingualWhatsAppFeeMessage({
    subscription: {
      ...sub,
      status: 'ACTIVE_PAID',
      nextDueDate: newNextDueDate,
    },
    stage: 'PAYMENT_CONFIRMATION',
    receiptId,
    paymentBaseLink: params.paymentBaseLink,
  });

  const whatsappConfirmation: ReminderLogEntry = {
    id: `WA_CONF_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    studentId: sub.studentId,
    studentName: sub.studentName,
    billingCycleKey: cycleKey,
    stage: 'PAYMENT_CONFIRMATION',
    sentAtIso: new Date(nowMs).toISOString(),
    channel: 'WHATSAPP_API',
    messageText: confirmationMsg,
  };

  const updatedSubscription: StudentSubscriptionRecord = {
    ...sub,
    status: 'ACTIVE_PAID',
    currentPeriodStart: todayIso,
    nextDueDate: newNextDueDate,
    lastPaymentDate: todayIso,
    pendingManualSubmission: sub.pendingManualSubmission
      ? { ...sub.pendingManualSubmission, status: 'APPROVED' }
      : null,
    paymentHistory: [receipt, ...(sub.paymentHistory || [])],
    reminderLog: [whatsappConfirmation, ...(sub.reminderLog || [])],
  };

  return {
    updatedSubscription,
    receipt,
    whatsappConfirmation,
  };
}

/**
 * 3B. MANUAL TRANSFER / BANK SLIP FLOW
 */
export function submitManualPaymentSlipForReview(params: {
  subscription: StudentSubscriptionRecord;
  channelName: string;
  referenceNo: string;
  slipFileName?: string;
  notes?: string;
  nowMs?: number;
}): {
  updatedSubscription: StudentSubscriptionRecord;
  submission: ManualPaymentSubmission;
} {
  const nowMs = params.nowMs ?? Date.now();
  const submission: ManualPaymentSubmission = {
    submissionId: `SLIP_${Date.now()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    studentId: params.subscription.studentId,
    studentName: params.subscription.studentName,
    amount: params.subscription.monthlyFee,
    currency: params.subscription.currency,
    channelName: params.channelName.trim() || 'Bank Transfer',
    referenceNo: params.referenceNo.trim() || `REF-${Date.now()}`,
    slipFileName: params.slipFileName?.trim() || 'bank-transfer-receipt.jpg',
    notes: params.notes?.trim() || 'Submitted via Student Portal Manual Slip Upload',
    submittedAtIso: new Date(nowMs).toISOString(),
    status: 'UNDER_REVIEW',
  };

  const updatedSubscription: StudentSubscriptionRecord = {
    ...params.subscription,
    pendingManualSubmission: submission,
  };

  return { updatedSubscription, submission };
}

/**
 * 4. AUTOMATED MONTHLY WHATSAPP FEE REMINDERS (BILINGUAL URDU + ENGLISH)
 */
export function buildBilingualWhatsAppFeeMessage(params: {
  subscription: StudentSubscriptionRecord;
  stage: ReminderStage;
  receiptId?: string;
  paymentBaseLink?: string;
}): string {
  const sub = params.subscription;
  const baseLink = params.paymentBaseLink || 'https://noorly.academy/pay';
  const directPayLink = `${baseLink}?studentId=${encodeURIComponent(sub.studentId)}&amount=${sub.monthlyFee}`;
  const dueDateObj = new Date(
    sub.nextDueDate.includes('T') ? sub.nextDueDate : `${sub.nextDueDate}T00:00:00Z`
  );
  const monthLabel = Number.isNaN(dueDateObj.getTime())
    ? sub.nextDueDate
    : dueDateObj.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

  if (params.stage === 'PAYMENT_CONFIRMATION') {
    return [
      `Assalamu Alaikum ${sub.guardianName || sub.studentName},`,
      `✅ *Fee Received & Classes Unlocked — Noorly Global Quran Academy*`,
      `Student: *${sub.studentName}* (${sub.planName})`,
      `Amount Paid: *${sub.currency} ${sub.monthlyFee}* | Receipt ID: *${params.receiptId || 'RCP-VERIFIED'}*`,
      `Next Due Date: *${sub.nextDueDate}*`,
      `Both Student ("Join Class") & Teacher ("Start Class") portals are now unlocked.`,
      `---`,
      `السلام علیکم! طالب علم *${sub.studentName}* کی ماہانہ فیس (*${sub.currency} ${sub.monthlyFee}*) موصول ہو گئی ہے اور تمام آن لائن کلاسز ان لاک کر دی گئی ہیں۔ جزاک اللہ خیراً!`,
    ].join('\n');
  }

  if (params.stage === 'DUE_IN_3_DAYS') {
    return [
      `Assalamu Alaikum ${sub.guardianName || sub.studentName},`,
      `📅 *Friendly Monthly Tuition Reminder (3 Days Before Due Date)*`,
      `Student: *${sub.studentName}* | Month: *${monthLabel}*`,
      `Course Plan: *${sub.planName}*`,
      `Monthly Fee: *${sub.currency} ${sub.monthlyFee}* | Due Date: *${sub.nextDueDate}*`,
      `Direct Instant Payment & Auto-Unlock Link: ${directPayLink}`,
      `---`,
      `السلام علیکم! محترم والدین، طالب علم *${sub.studentName}* کی ماہ *${monthLabel}* کی فیس (*${sub.currency} ${sub.monthlyFee}*) کی مقررہ تاریخ *${sub.nextDueDate}* ہے۔ کلاسز کے تسلسل کے لیے براہ کرم مقررہ تاریخ سے قبل فیس ادا فرمائیں۔`,
    ].join('\n');
  }

  if (params.stage === 'DUE_TODAY') {
    return [
      `Assalamu Alaikum ${sub.guardianName || sub.studentName},`,
      `⏰ *Fee Due Today — Noorly Global Quran Academy*`,
      `Student: *${sub.studentName}* | Month: *${monthLabel}*`,
      `Fee Amount: *${sub.currency} ${sub.monthlyFee}* | Due Today: *${sub.nextDueDate}*`,
      `Pay Instantly to Keep Classes Unlocked: ${directPayLink}`,
      `---`,
      `السلام علیکم! طالب علم *${sub.studentName}* کی ماہانہ فیس (*${sub.currency} ${sub.monthlyFee}*) ادا کرنے کی آج آخری تاریخ (*${sub.nextDueDate}*) ہے۔ براہ کرم آٹو لاک سے بچنے کے لیے آج ہی فیس جمع کروائیں۔`,
    ].join('\n');
  }

  if (params.stage === 'TRIAL_EXPIRING') {
    return [
      `Assalamu Alaikum ${sub.guardianName || sub.studentName},`,
      `🌟 *Free Trial Concluding Soon — Keep ${sub.studentName}'s Quran Classes Active*`,
      `Student: *${sub.studentName}* | Trial Ends: *${sub.trialEndDate}* (${sub.trialClassesRemaining} trial class left)`,
      `Monthly Tuition: *${sub.currency} ${sub.monthlyFee}* (${sub.planName})`,
      `Activate Full Subscription Now: ${directPayLink}`,
      `---`,
      `السلام علیکم! طالب علم *${sub.studentName}* کا فری ٹرائل مکمل ہونے والا ہے۔ اپنی ریگولر کلاسز جاری رکھنے کے لیے ماہانہ فیس (*${sub.currency} ${sub.monthlyFee}*) جمع کروا کر اکاؤنٹ ایکٹیویٹ کریں۔`,
    ].join('\n');
  }

  // Default: OVERDUE_1_DAY_LOCKED
  return [
    `Assalamu Alaikum ${sub.guardianName || sub.studentName},`,
    `🔒 *Account Locked Notice — Monthly Tuition Overdue*`,
    `Student: *${sub.studentName}* | Billing Month: *${monthLabel}*`,
    `Due Amount: *${sub.currency} ${sub.monthlyFee}* | Passed Due Date: *${sub.nextDueDate}*`,
    `Live 1-on-1 classes are currently auto-locked. Complete your payment using the link below for instant 24/7 auto-unlock:`,
    `${directPayLink}`,
    `---`,
    `السلام علیکم! طالب علم *${sub.studentName}* کی ماہانہ فیس (*${sub.currency} ${sub.monthlyFee}*) کی مقررہ تاریخ (*${sub.nextDueDate}*) گزرنے کے باعث کلاسز عارضی طور پر لاک ہو گئی ہیں۔ فوری طور پر کلاسز ان لاک کرنے کے لیے اوپر دیے گئے لنک سے فیس ادا کریں۔`,
  ].join('\n');
}

/**
 * Duplicate-send protection check: prevents sending the same reminder stage twice
 * to the same student within the same billing cycle.
 */
export function hasReminderBeenSentInCycleStage(
  subscription: StudentSubscriptionRecord,
  billingCycleKey: string,
  stage: ReminderStage
): ReminderLogEntry | null {
  const logs = Array.isArray(subscription.reminderLog) ? subscription.reminderLog : [];
  return (
    logs.find((entry) => entry.billingCycleKey === billingCycleKey && entry.stage === stage) || null
  );
}

/**
 * Builds the Instant Admin Reminder Queue for all students due within 3 days, trial expiring, or overdue.
 */
export function buildAdminReminderQueue(
  subscriptions: StudentSubscriptionRecord[],
  nowMs: number = Date.now(),
  paymentBaseLink: string = 'https://noorly.academy/pay'
): ReminderQueueItem[] {
  const items: ReminderQueueItem[] = [];

  for (const sub of subscriptions) {
    const dueMs = Date.parse(
      sub.nextDueDate.includes('T') ? sub.nextDueDate : `${sub.nextDueDate}T23:59:59.999Z`
    );
    const diffDays = Number.isNaN(dueMs) ? 0 : Math.ceil((dueMs - nowMs) / 86400000);

    let stage: ReminderStage | null = null;
    let stageLabel = '';

    if (sub.status === 'LOCKED_UNPAID' || sub.status === 'TRIAL_EXPIRED' || diffDays < 0) {
      stage = 'OVERDUE_1_DAY_LOCKED';
      stageLabel = '1+ Day Overdue (Account Locked Notice)';
    } else if (sub.status === 'TRIAL_ACTIVE') {
      const trialMs = Date.parse(
        sub.trialEndDate.includes('T') ? sub.trialEndDate : `${sub.trialEndDate}T23:59:59.999Z`
      );
      const trialDiffDays = Number.isNaN(trialMs) ? 1 : Math.ceil((trialMs - nowMs) / 86400000);
      if (trialDiffDays <= 3 || sub.trialClassesRemaining <= 1) {
        stage = 'TRIAL_EXPIRING';
        stageLabel = 'Trial Expiring Within 48h';
      }
    } else if (diffDays === 0) {
      stage = 'DUE_TODAY';
      stageLabel = 'Fee Due Today';
    } else if (diffDays > 0 && diffDays <= 3) {
      stage = 'DUE_IN_3_DAYS';
      stageLabel = `Due in ${diffDays} Day${diffDays === 1 ? '' : 's'} (Friendly Reminder)`;
    }

    if (!stage) continue;

    const cycleKey = getBillingCycleKey(sub.nextDueDate);
    const existingLog = hasReminderBeenSentInCycleStage(sub, cycleKey, stage);
    const bilingualMessage = buildBilingualWhatsAppFeeMessage({
      subscription: sub,
      stage,
      paymentBaseLink,
    });
    const cleanDigits = sub.guardianPhone.replace(/[^0-9]/g, '') || '447700900412';
    const whatsappWebUrl = `https://wa.me/${cleanDigits}?text=${encodeURIComponent(
      bilingualMessage
    )}`;

    items.push({
      studentId: sub.studentId,
      studentName: sub.studentName,
      guardianPhone: sub.guardianPhone,
      planName: sub.planName,
      monthlyFee: sub.monthlyFee,
      currency: sub.currency,
      nextDueDate: sub.nextDueDate,
      daysUntilDue: diffDays,
      status: sub.status,
      stage,
      stageLabel,
      billingCycleKey: cycleKey,
      alreadySentInStage: Boolean(existingLog),
      lastSentAtIso: existingLog ? existingLog.sentAtIso : null,
      bilingualMessage,
      whatsappWebUrl,
    });
  }

  return items;
}

/**
 * Computes the 5 KPI Summary Cards for the Admin Finance & Fee Control Dashboard.
 */
export function computeAdminFeeDashboardKpis(
  subscriptions: StudentSubscriptionRecord[],
  auditLogs: SecurityAndClassAuditEntry[],
  nowMs: number = Date.now()
): AdminFeeDashboardKpis {
  let totalCollectedThisMonthUSD = 0;
  let pendingFeesUSD = 0;
  let expiringTrialsNext48hCount = 0;
  let lockedStudentsCount = 0;
  let activePaidStudentsCount = 0;
  let underReviewSlipsCount = 0;

  const currentMonthKey = new Date(nowMs).toISOString().slice(0, 7);

  for (const sub of subscriptions) {
    if (sub.status === 'ACTIVE_PAID') {
      activePaidStudentsCount += 1;
    }
    if (
      sub.status === 'LOCKED_UNPAID' ||
      sub.status === 'TRIAL_EXPIRED' ||
      sub.status === 'PAUSED'
    ) {
      lockedStudentsCount += 1;
    }
    if (
      sub.status === 'LOCKED_UNPAID' ||
      sub.status === 'TRIAL_EXPIRED' ||
      sub.status === 'GRACE_PERIOD'
    ) {
      pendingFeesUSD += Number(sub.monthlyFee) || 0;
    }
    if (sub.pendingManualSubmission?.status === 'UNDER_REVIEW') {
      underReviewSlipsCount += 1;
    }

    if (sub.status === 'TRIAL_ACTIVE') {
      const trialEndMs = Date.parse(
        sub.trialEndDate.includes('T') ? sub.trialEndDate : `${sub.trialEndDate}T23:59:59.999Z`
      );
      const hoursLeft = (trialEndMs - nowMs) / 3600000;
      if ((hoursLeft >= 0 && hoursLeft <= 48) || sub.trialClassesRemaining <= 1) {
        expiringTrialsNext48hCount += 1;
      }
    }

    for (const p of sub.paymentHistory || []) {
      if (p.paidAtIso.startsWith(currentMonthKey)) {
        totalCollectedThisMonthUSD += Number(p.amount) || 0;
      }
    }
  }

  const unauthorizedAccessAlertsCount = auditLogs.filter(
    (log) =>
      log.eventType === 'BLOCKED_STUDENT_JOIN_ATTEMPT' ||
      log.eventType === 'BLOCKED_TEACHER_START_ATTEMPT' ||
      log.eventType === 'BLOCKED_UNVERIFIED_ROOM_MOUNT'
  ).length;

  return {
    totalCollectedThisMonthUSD,
    pendingFeesUSD,
    expiringTrialsNext48hCount,
    lockedStudentsCount,
    unauthorizedAccessAlertsCount,
    activePaidStudentsCount,
    underReviewSlipsCount,
  };
}

/**
 * Generates deterministic initial sample states required for immediate browser testing:
 * 1. Zaid Ahmed — ACTIVE_PAID ($65/mo, paid for current cycle, due in 24 days)
 * 2. Maryam Ahmed — TRIAL_ACTIVE (Expiring Trial within 48h, 1 trial class remaining)
 * 3. Bilal Ahmed — LOCKED_UNPAID ($55/mo, due date passed, classes hard-locked in Student & Teacher portals)
 */
export function buildDefaultSampleSubscriptions(
  nowMs: number = Date.now()
): StudentSubscriptionRecord[] {
  const todayIso = toIsoDateString(nowMs);
  const dueIn24Days = addDaysToIsoDate(todayIso, 24);
  const tomorrowIso = addDaysToIsoDate(todayIso, 1);
  const overdue3DaysAgo = addDaysToIsoDate(todayIso, -3);
  const thirtyDaysAgo = addDaysToIsoDate(todayIso, -30);

  return [
    {
      studentId: 'zaid',
      studentName: 'Zaid Ahmed',
      age: 11,
      guardianName: 'Dr. Ahmed Mansoor',
      guardianPhone: '+44 7700 900412',
      guardianEmail: 'ahmed.family.uk@example.com',
      country: 'United Kingdom (GMT)',
      assignedTeacherId: 'qari_abdullah',
      assignedTeacherName: 'Qari Abdullah Al-Makki',
      planName: '5 Days/Week • Hifz-ul-Quran Intensive',
      courseTrack: 'Structured Hifz-ul-Quran',
      monthlyFee: 65,
      currency: 'USD',
      status: 'ACTIVE_PAID',
      trialType: 'DAYS',
      trialEndDate: thirtyDaysAgo,
      trialClassesRemaining: 0,
      currentPeriodStart: addDaysToIsoDate(todayIso, -6),
      nextDueDate: dueIn24Days,
      gracePeriodDays: 0,
      lastPaymentDate: addDaysToIsoDate(todayIso, -6),
      scheduledWindowLabel: 'Mon–Fri • 06:00 PM PKT / 01:00 PM GMT',
      paymentHistory: [
        {
          receiptId: 'RCP-2026-841920',
          invoiceNo: 'INV-2026-9901',
          studentId: 'zaid',
          studentName: 'Zaid Ahmed',
          planName: '5 Days/Week • Hifz-ul-Quran Intensive',
          amount: 65,
          currency: 'USD',
          method: 'STRIPE_CARD',
          referenceNo: 'STRP_CH_9928174',
          paidAtIso: new Date(nowMs - 6 * 86400000).toISOString(),
          billingPeriodStart: addDaysToIsoDate(todayIso, -6),
          billingPeriodEnd: dueIn24Days,
          verifiedBy: 'Stripe Instant Webhook',
          whatsappConfirmationSent: true,
        },
      ],
      reminderLog: [],
      pendingManualSubmission: null,
    },
    {
      studentId: 'maryam',
      studentName: 'Maryam Ahmed',
      age: 8,
      guardianName: 'Dr. Ahmed Mansoor',
      guardianPhone: '+44 7700 900415',
      guardianEmail: 'maryam.guardian.uk@example.com',
      country: 'United Kingdom (GMT)',
      assignedTeacherId: 'ustadha_fatima',
      assignedTeacherName: 'Ustadha Fatima Zahra',
      planName: '3 Days/Week • Noorani Qaida & Tajweed (Expiring Trial)',
      courseTrack: 'Interactive Noorani Qaida',
      monthlyFee: 45,
      currency: 'USD',
      status: 'TRIAL_ACTIVE',
      trialType: 'CLASSES',
      trialEndDate: tomorrowIso,
      trialClassesRemaining: 1,
      currentPeriodStart: addDaysToIsoDate(todayIso, -2),
      nextDueDate: tomorrowIso,
      gracePeriodDays: 0,
      lastPaymentDate: null,
      scheduledWindowLabel: 'Tue, Thu & Sat • 05:00 PM PKT / 12:00 PM GMT',
      paymentHistory: [],
      reminderLog: [],
      pendingManualSubmission: null,
    },
    {
      studentId: 'bilal',
      studentName: 'Bilal Ahmed',
      age: 14,
      guardianName: 'Tariq Siddiqui',
      guardianPhone: '+1 416 555 0199',
      guardianEmail: 'bilal.toronto@example.com',
      country: 'Canada (EST)',
      assignedTeacherId: 'qari_bilal',
      assignedTeacherName: 'Qari Bilal Hassan',
      planName: '3 Days/Week • 16-Line Tajweed & Tafseer',
      courseTrack: '16-Line Tajweed & Tafseer',
      monthlyFee: 55,
      currency: 'USD',
      status: 'LOCKED_UNPAID',
      trialType: 'DAYS',
      trialEndDate: thirtyDaysAgo,
      trialClassesRemaining: 0,
      currentPeriodStart: addDaysToIsoDate(todayIso, -33),
      nextDueDate: overdue3DaysAgo,
      gracePeriodDays: 0,
      lastPaymentDate: addDaysToIsoDate(todayIso, -33),
      scheduledWindowLabel: 'Mon, Wed & Fri • 07:30 PM PKT / 09:30 AM EST',
      paymentHistory: [
        {
          receiptId: 'RCP-2026-710294',
          invoiceNo: 'INV-2026-9903',
          studentId: 'bilal',
          studentName: 'Bilal Ahmed',
          planName: '3 Days/Week • 16-Line Tajweed & Tafseer',
          amount: 55,
          currency: 'USD',
          method: 'PAYPAL',
          referenceNo: 'PP_TX_5519201',
          paidAtIso: new Date(nowMs - 33 * 86400000).toISOString(),
          billingPeriodStart: addDaysToIsoDate(todayIso, -33),
          billingPeriodEnd: overdue3DaysAgo,
          verifiedBy: 'PayPal Instant Webhook',
          whatsappConfirmationSent: true,
        },
      ],
      reminderLog: [],
      pendingManualSubmission: null,
    },
  ];
}
