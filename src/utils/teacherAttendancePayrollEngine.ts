import {
  StudentSubscriptionRecord,
  canStudentJoinLiveClass,
} from './subscriptionFeeEngine';

export type AttendanceStatus =
  | 'SCHEDULED'
  | 'ON_TIME'
  | 'LATE'
  | 'TEACHER_NO_SHOW'
  | 'INCOMPLETE_EARLY_LEAVE'
  | 'STUDENT_NO_SHOW_TEACHER_PAID'
  | 'SUBSTITUTE_COMPLETED';

export type TeacherCompensationModel = 'PER_CLASS' | 'FIXED_MONTHLY' | 'HYBRID';

export interface TeacherCompensationProfile {
  teacherId: string;
  teacherName: string;
  specialty: string;
  whatsappPhone: string;
  compensationModel: TeacherCompensationModel;
  ratePerClass: number;
  baseMonthlySalary: number;
  substituteBonusPerClass: number;
  currency: string;
}

export interface PayrollPenaltyRulesConfig {
  graceMinutes: number; // default: 5
  noShowCutoffMinutes: number; // default: 15
  latePenaltyType: 'PERCENTAGE' | 'FIXED_AMOUNT'; // default: 'PERCENTAGE'
  latePenaltyValue: number; // default: 25 (25% or $ fixed)
  threeStrikesBonusPenalty: number; // optional extra deduction after every 3 late classes in a month
  teacherNoShowPenaltyType: 'ZERO_PAY_ONLY' | 'ZERO_PAY_PLUS_FINE';
  teacherNoShowFine: number; // default: 0
  substituteBonusDefault: number; // default: 2.00 USD
  studentNoShowMinWaitMinutes: number; // default: 10
  earlyLeaveCompletionThresholdRatio: number; // default: 0.8 (80%)
}

export interface ClassSessionAttendanceRecord {
  sessionId: string;
  scheduleId: string;
  studentId: string;
  studentName: string;
  courseTrack: string;
  primaryTeacherId: string;
  primaryTeacherName: string;
  actualTeacherId: string;
  actualTeacherName: string;
  isSubstitute: boolean;
  substituteBonusApplied: number;
  scheduledStart: string; // ISO timestamp
  scheduledDurationMins: number; // default: 30
  teacherJoinedAt: string | null; // ISO timestamp
  teacherLeftAt: string | null; // ISO timestamp
  actualActiveMins: number;
  studentJoinedAt: string | null; // ISO timestamp
  studentLeftEarly?: boolean;
  feeVerifiedToken: string | null;
  attendanceStatus: AttendanceStatus;
  lateMinutes: number;
  baseClassPay: number;
  penaltyDeducted: number;
  netClassPay: number;
  payrollMonth: string; // YYYY-MM
  remarks: string;
  leaveRequestId?: string | null;
}

export interface TeacherLeaveRequestRecord {
  leaveId: string;
  sessionId: string;
  scheduleId: string;
  teacherId: string;
  teacherName: string;
  studentId: string;
  studentName: string;
  scheduledStart: string;
  reason: string;
  requestedAtIso: string;
  status: 'PENDING_SUBSTITUTE' | 'SUBSTITUTE_ASSIGNED' | 'RESOLVED';
  assignedSubstituteTeacherId: string | null;
  assignedSubstituteTeacherName: string | null;
  temporarySubRoomToken: string | null;
}

export interface MonthlyTeacherPayrollSummary {
  teacherId: string;
  teacherName: string;
  whatsappPhone: string;
  payrollMonth: string;
  compensationModel: TeacherCompensationModel;
  ratePerClass: number;
  baseMonthlySalary: number;
  currency: string;
  totalScheduledClasses: number;
  onTimeVerifiedClasses: number;
  studentNoShowPaidClasses: number;
  lateClassesCount: number;
  totalLateMinutes: number;
  incompleteEarlyLeaveCount: number;
  teacherNoShowsOrLeavesCount: number;
  substituteClassesCoveredCount: number;
  substituteEarnings: number;
  grossClassEarnings: number;
  sessionPenaltiesDeducted: number;
  threeStrikesPenaltyDeducted: number;
  noShowFinesDeducted: number;
  totalPenaltyDeducted: number;
  netPayableSalary: number;
  isMonthLockedPaid: boolean;
  paidAtIso: string | null;
  payslipId: string;
}

export function buildDefaultPenaltyRules(): PayrollPenaltyRulesConfig {
  return {
    graceMinutes: 5,
    noShowCutoffMinutes: 15,
    latePenaltyType: 'PERCENTAGE',
    latePenaltyValue: 25,
    threeStrikesBonusPenalty: 5,
    teacherNoShowPenaltyType: 'ZERO_PAY_PLUS_FINE',
    teacherNoShowFine: 3,
    substituteBonusDefault: 2,
    studentNoShowMinWaitMinutes: 10,
    earlyLeaveCompletionThresholdRatio: 0.8,
  };
}

export function buildDefaultTeacherProfiles(): TeacherCompensationProfile[] {
  return [
    {
      teacherId: 'qari_abdullah',
      teacherName: 'Qari Abdullah Al-Makki',
      specialty: 'Structured Hifz-ul-Quran & Sanad Ijazah',
      whatsappPhone: '+966 50 555 0192',
      compensationModel: 'PER_CLASS',
      ratePerClass: 10,
      baseMonthlySalary: 0,
      substituteBonusPerClass: 2,
      currency: 'USD',
    },
    {
      teacherId: 'ustadha_fatima',
      teacherName: 'Ustadha Fatima Zahra',
      specialty: 'Noorani Qaida & Sisters Purdah Track',
      whatsappPhone: '+44 7700 900811',
      compensationModel: 'HYBRID',
      ratePerClass: 8,
      baseMonthlySalary: 120,
      substituteBonusPerClass: 2.5,
      currency: 'USD',
    },
    {
      teacherId: 'qari_bilal',
      teacherName: 'Qari Bilal Hassan',
      specialty: '16-Line Tajweed & Irfan-ul-Quran Tafseer',
      whatsappPhone: '+92 300 5550149',
      compensationModel: 'FIXED_MONTHLY',
      ratePerClass: 8,
      baseMonthlySalary: 280,
      substituteBonusPerClass: 2,
      currency: 'USD',
    },
  ];
}

/**
 * 1. PUNCTUALITY & LATE MINUTES EVALUATOR
 * Evaluates teacher join timestamp against scheduledStart, graceMinutes, and noShowCutoffMinutes.
 */
export function evaluateTeacherJoinPunctuality(params: {
  scheduledStartIso: string;
  teacherJoinedAtIso: string | null;
  nowMs?: number;
  rules: PayrollPenaltyRulesConfig;
}): {
  status: 'SCHEDULED' | 'ON_TIME' | 'LATE' | 'TEACHER_NO_SHOW';
  lateMinutes: number;
  remarks: string;
} {
  const schedMs = Date.parse(params.scheduledStartIso);
  const nowMs = params.nowMs ?? Date.now();
  const graceMins = Math.max(0, Number(params.rules.graceMinutes) ?? 5);
  const cutoffMins = Math.max(graceMins + 1, Number(params.rules.noShowCutoffMinutes) ?? 15);

  if (!params.teacherJoinedAtIso) {
    const elapsedSinceStartMins = Math.floor((nowMs - schedMs) / 60000);
    if (elapsedSinceStartMins > cutoffMins) {
      return {
        status: 'TEACHER_NO_SHOW',
        lateMinutes: elapsedSinceStartMins,
        remarks: `Teacher failed to join within ${cutoffMins} mins of scheduled start (${elapsedSinceStartMins}m elapsed). Auto-marked TEACHER_NO_SHOW; student quota preserved.`,
      };
    }
    return {
      status: 'SCHEDULED',
      lateMinutes: 0,
      remarks: 'Scheduled upcoming class session.',
    };
  }

  const joinMs = Date.parse(params.teacherJoinedAtIso);
  const diffMins = Math.max(0, Math.round((joinMs - schedMs) / 60000));

  if (diffMins <= graceMins) {
    return {
      status: 'ON_TIME',
      lateMinutes: diffMins,
      remarks:
        diffMins === 0
          ? 'Teacher joined punctually on or before scheduled start.'
          : `Teacher joined within ${graceMins}-min grace buffer (${diffMins}m after start). Marked ON_TIME.`,
    };
  }

  if (diffMins <= cutoffMins) {
    return {
      status: 'LATE',
      lateMinutes: diffMins,
      remarks: `Teacher joined ${diffMins} mins after scheduled start (exceeded ${graceMins}m grace buffer). Automatic late penalty applied.`,
    };
  }

  return {
    status: 'TEACHER_NO_SHOW',
    lateMinutes: diffMins,
    remarks: `Teacher joined ${diffMins} mins late (after ${cutoffMins}m no-show cutoff). Marked TEACHER_NO_SHOW.`,
  };
}

/**
 * 2. SESSION COMPLETION, PENALTY & ANTI-FRAUD PAYOUT CALCULATOR
 * Strictly enforces:
 * - Only sessions with a valid fee-verified token (and paid/active trial student) qualify for payout.
 * - Late classes deduct percentage or fixed penalty.
 * - Early leave (< 80% of scheduledDurationMins unless studentLeftEarly) flags INCOMPLETE_EARLY_LEAVE and deducts 50% penalty.
 * - Teacher No-Show yields 0 pay (plus optional fine).
 * - Substitute completion routes netClassPay + substituteBonus to actualTeacherId (Substitute Teacher), 0 to primaryTeacherId.
 */
export function calculateSessionPayrollOutcome(params: {
  session: ClassSessionAttendanceRecord;
  teacherProfile: TeacherCompensationProfile;
  studentSubscription: StudentSubscriptionRecord | null | undefined;
  rules: PayrollPenaltyRulesConfig;
}): ClassSessionAttendanceRecord {
  const { session, teacherProfile, studentSubscription, rules } = params;
  const clone: ClassSessionAttendanceRecord = { ...session };

  // Strict Anti-Fraud Payroll Rule: Must have a valid feeVerifiedToken AND verified student subscription
  const hasVerifiedToken =
    Boolean(clone.feeVerifiedToken && clone.feeVerifiedToken.trim().length > 0) &&
    (studentSubscription ? canStudentJoinLiveClass(studentSubscription) : true);

  if (!hasVerifiedToken) {
    clone.baseClassPay = 0;
    clone.penaltyDeducted = 0;
    clone.netClassPay = 0;
    clone.remarks =
      'ANTI-FRAUD BLOCK: Session lacks a fee-verified one-time session token or student account is locked. Payout = $0.00.';
    return clone;
  }

  const baseRate = Number(teacherProfile.ratePerClass) || 8;
  const subBonus = clone.isSubstitute
    ? Number(teacherProfile.substituteBonusPerClass ?? rules.substituteBonusDefault) || 0
    : 0;

  clone.substituteBonusApplied = subBonus;

  // Case 1: TEACHER_NO_SHOW
  if (clone.attendanceStatus === 'TEACHER_NO_SHOW') {
    clone.baseClassPay = 0;
    const fine =
      rules.teacherNoShowPenaltyType === 'ZERO_PAY_PLUS_FINE'
        ? Math.max(0, Number(rules.teacherNoShowFine) || 0)
        : 0;
    clone.penaltyDeducted = fine;
    clone.netClassPay = 0;
    clone.remarks =
      fine > 0
        ? `TEACHER_NO_SHOW: $0 class pay + $${fine.toFixed(2)} absence fine recorded. Student class quota NOT deducted.`
        : `TEACHER_NO_SHOW: $0 class pay. Student class quota NOT deducted.`;
    return clone;
  }

  // Case 2: STUDENT_NO_SHOW_TEACHER_PAID
  if (clone.attendanceStatus === 'STUDENT_NO_SHOW_TEACHER_PAID') {
    clone.baseClassPay = baseRate;
    clone.penaltyDeducted = 0;
    clone.netClassPay = Number((baseRate + subBonus).toFixed(2));
    clone.remarks = `STUDENT_NO_SHOW_TEACHER_PAID: Teacher joined ON_TIME and completed verified ${clone.actualActiveMins}m wait. 100% full class pay ($${clone.netClassPay.toFixed(2)}) credited.`;
    return clone;
  }

  // Check Active Duration & Early Leave (if session ended)
  const minRequiredMins = Math.ceil(
    (clone.scheduledDurationMins || 30) * (rules.earlyLeaveCompletionThresholdRatio || 0.8)
  );
  if (
    clone.teacherLeftAt &&
    clone.actualActiveMins > 0 &&
    clone.actualActiveMins < minRequiredMins &&
    !clone.studentLeftEarly &&
    clone.attendanceStatus !== 'INCOMPLETE_EARLY_LEAVE'
  ) {
    clone.attendanceStatus = 'INCOMPLETE_EARLY_LEAVE';
  }

  // Case 3: INCOMPLETE_EARLY_LEAVE
  if (clone.attendanceStatus === 'INCOMPLETE_EARLY_LEAVE') {
    clone.baseClassPay = baseRate;
    const earlyPenalty = Number((baseRate * 0.5).toFixed(2));
    clone.penaltyDeducted = earlyPenalty;
    clone.netClassPay = Math.max(0, Number((baseRate - earlyPenalty + subBonus).toFixed(2)));
    clone.remarks = `INCOMPLETE_EARLY_LEAVE: Teacher active for ${clone.actualActiveMins}/${clone.scheduledDurationMins} mins (<80% threshold). 50% penalty ($${earlyPenalty.toFixed(2)}) deducted.`;
    return clone;
  }

  // Case 4: LATE (or SUBSTITUTE_COMPLETED that was late)
  if (clone.attendanceStatus === 'LATE' || clone.lateMinutes > rules.graceMinutes) {
    clone.baseClassPay = baseRate;
    let penalty = 0;
    if (rules.latePenaltyType === 'PERCENTAGE') {
      penalty = Number(((baseRate * (Number(rules.latePenaltyValue) || 25)) / 100).toFixed(2));
    } else {
      penalty = Number((Number(rules.latePenaltyValue) || 2).toFixed(2));
    }
    penalty = Math.min(baseRate, Math.max(0, penalty));
    clone.penaltyDeducted = penalty;
    clone.netClassPay = Math.max(0, Number((baseRate - penalty + subBonus).toFixed(2)));
    const breakdown =
      rules.latePenaltyType === 'PERCENTAGE'
        ? `${rules.latePenaltyValue}% late penalty (-$${penalty.toFixed(2)})`
        : `Fixed late penalty (-$${penalty.toFixed(2)})`;
    clone.remarks = `LATE (${clone.lateMinutes} mins late): Base $${baseRate.toFixed(2)} minus ${breakdown}${
      subBonus > 0 ? ` + $${subBonus.toFixed(2)} Sub Bonus` : ''
    } = Net $${clone.netClassPay.toFixed(2)}.`;
    return clone;
  }

  // Case 5: SUBSTITUTE_COMPLETED (on time)
  if (clone.isSubstitute || clone.attendanceStatus === 'SUBSTITUTE_COMPLETED') {
    clone.attendanceStatus = 'SUBSTITUTE_COMPLETED';
    clone.baseClassPay = baseRate;
    clone.penaltyDeducted = 0;
    clone.netClassPay = Number((baseRate + subBonus).toFixed(2));
    clone.remarks = `SUBSTITUTE_COMPLETED by ${clone.actualTeacherName}: Base $${baseRate.toFixed(2)} + Substitute Bonus $${subBonus.toFixed(2)} = $${clone.netClassPay.toFixed(2)} routed to Substitute Teacher (Primary Teacher receives $0).`;
    return clone;
  }

  // Case 6: ON_TIME (100% verified payout)
  if (clone.attendanceStatus === 'ON_TIME') {
    clone.baseClassPay = baseRate;
    clone.penaltyDeducted = 0;
    clone.netClassPay = Number((baseRate + subBonus).toFixed(2));
    clone.remarks = `ON_TIME Verified Session (${clone.actualActiveMins}/${clone.scheduledDurationMins} mins): 100% payout ($${clone.netClassPay.toFixed(2)}) credited.`;
    return clone;
  }

  // Default: SCHEDULED (not yet completed)
  clone.baseClassPay = baseRate;
  clone.penaltyDeducted = 0;
  clone.netClassPay = 0;
  return clone;
}

/**
 * STUDENT NO-SHOW PROTECTION VERIFIER
 * If teacher joined ON_TIME, waited at least studentNoShowMinWaitMinutes (default 10m),
 * and studentJoinedAt is null, credits 100% full class pay to the teacher.
 */
export function markStudentAbsentVerifiedWait(params: {
  session: ClassSessionAttendanceRecord;
  teacherProfile: TeacherCompensationProfile;
  studentSubscription: StudentSubscriptionRecord | null | undefined;
  rules: PayrollPenaltyRulesConfig;
  waitedMinutes: number;
  nowIso?: string;
}):
  | { ok: true; updatedSession: ClassSessionAttendanceRecord }
  | { ok: false; error: string } {
  const { session, teacherProfile, studentSubscription, rules, waitedMinutes } = params;
  const minWait = Math.max(1, Number(rules.studentNoShowMinWaitMinutes) || 10);

  if (session.studentJoinedAt) {
    return {
      ok: false,
      error: 'Student has already joined this session; cannot mark Student No-Show.',
    };
  }

  if (session.lateMinutes > rules.graceMinutes) {
    return {
      ok: false,
      error: `Student No-Show protection requires the teacher to join ON_TIME (within ${rules.graceMinutes}m grace buffer).`,
    };
  }

  if (waitedMinutes < minWait) {
    return {
      ok: false,
      error: `Teacher must wait at least ${minWait} minutes in the verified room before marking Student Absent (current wait: ${waitedMinutes}m).`,
    };
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const draft: ClassSessionAttendanceRecord = {
    ...session,
    teacherJoinedAt:
      session.teacherJoinedAt ||
      new Date(Date.parse(nowIso) - waitedMinutes * 60000).toISOString(),
    teacherLeftAt: nowIso,
    actualActiveMins: waitedMinutes,
    attendanceStatus: 'STUDENT_NO_SHOW_TEACHER_PAID',
  };

  const calculated = calculateSessionPayrollOutcome({
    session: draft,
    teacherProfile,
    studentSubscription,
    rules,
  });

  return { ok: true, updatedSession: calculated };
}

/**
 * 3. SUBSTITUTE TEACHER (BADAL USTAZ) ASSIGNMENT & TEMPORARY SINGLE-SESSION TOKEN HANDOVER
 * Generates an exclusive temporary single-session roomToken for the Substitute Teacher,
 * routes payout to the Substitute Teacher, and ensures Primary Teacher receives $0 for that slot.
 */
export function assignSubstituteTeacherToSession(params: {
  session: ClassSessionAttendanceRecord;
  substituteTeacher: TeacherCompensationProfile;
  studentSubscription: StudentSubscriptionRecord;
  nowMs?: number;
}):
  | {
      ok: true;
      updatedSession: ClassSessionAttendanceRecord;
      temporaryRoomToken: string;
    }
  | { ok: false; error: string } {
  const { session, substituteTeacher, studentSubscription } = params;
  const nowMs = params.nowMs ?? Date.now();

  if (substituteTeacher.teacherId === session.primaryTeacherId) {
    return {
      ok: false,
      error: 'Substitute teacher cannot be the same as the absent primary teacher.',
    };
  }

  if (!canStudentJoinLiveClass(studentSubscription)) {
    return {
      ok: false,
      error: `Cannot issue substitute session token: Student ${studentSubscription.studentName} status is ${studentSubscription.status} (Locked).`,
    };
  }

  const nonce = Math.random().toString(36).slice(2, 8).toUpperCase();
  const temporaryRoomToken = `SUB_OTK_${session.studentId.toUpperCase()}_${substituteTeacher.teacherId.toUpperCase()}_${nonce}`;

  const updatedSession: ClassSessionAttendanceRecord = {
    ...session,
    actualTeacherId: substituteTeacher.teacherId,
    actualTeacherName: substituteTeacher.teacherName,
    isSubstitute: true,
    substituteBonusApplied: substituteTeacher.substituteBonusPerClass,
    feeVerifiedToken: temporaryRoomToken,
    attendanceStatus:
      session.attendanceStatus === 'TEACHER_NO_SHOW' ? 'SCHEDULED' : session.attendanceStatus,
    remarks: `Substitute Teacher (${substituteTeacher.teacherName}) assigned with temporary one-time token ${temporaryRoomToken}. Primary teacher (${session.primaryTeacherName}) receives $0 for this slot.`,
  };

  return {
    ok: true,
    updatedSession,
    temporaryRoomToken,
  };
}

/**
 * 4. VERIFIED-CLASS PAYROLL & SALARY ENGINE
 * Aggregates monthly teacher payroll across PER_CLASS, FIXED_MONTHLY, and HYBRID models,
 * enforcing:
 * - Only sessions with a valid feeVerifiedToken count toward earnings.
 * - Substitute sessions credit actualTeacherId (Substitute Teacher) and 0 to primaryTeacherId.
 * - Three-strikes bonus penalty applies for every 3 late classes in the month.
 * - Teacher No-Show fines deduct when configured as ZERO_PAY_PLUS_FINE.
 */
export function computeMonthlyTeacherPayrollSummary(params: {
  teacher: TeacherCompensationProfile;
  sessions: ClassSessionAttendanceRecord[];
  rules: PayrollPenaltyRulesConfig;
  payrollMonth: string; // YYYY-MM
  lockedMonthsMap?: Record<string, { locked: boolean; paidAtIso: string | null }>;
}): MonthlyTeacherPayrollSummary {
  const { teacher, sessions, rules, payrollMonth, lockedMonthsMap } = params;
  const monthSessions = sessions.filter((s) => s.payrollMonth === payrollMonth);

  let totalScheduledClasses = 0;
  let onTimeVerifiedClasses = 0;
  let studentNoShowPaidClasses = 0;
  let lateClassesCount = 0;
  let totalLateMinutes = 0;
  let incompleteEarlyLeaveCount = 0;
  let teacherNoShowsOrLeavesCount = 0;
  let substituteClassesCoveredCount = 0;
  let substituteEarnings = 0;
  let grossClassEarnings = 0;
  let sessionPenaltiesDeducted = 0;
  let noShowFinesDeducted = 0;

  for (const s of monthSessions) {
    const isPrimary = s.primaryTeacherId === teacher.teacherId;
    const isActual = s.actualTeacherId === teacher.teacherId;

    if (isPrimary) {
      totalScheduledClasses += 1;
    }

    // If primary teacher took leave or no-showed and a substitute covered it:
    if (isPrimary && s.isSubstitute && !isActual) {
      teacherNoShowsOrLeavesCount += 1;
      continue; // Primary teacher gets $0 for this slot
    }

    // If primary teacher no-showed (and not yet covered or covered by someone else)
    if (isPrimary && s.attendanceStatus === 'TEACHER_NO_SHOW') {
      teacherNoShowsOrLeavesCount += 1;
      if (rules.teacherNoShowPenaltyType === 'ZERO_PAY_PLUS_FINE') {
        noShowFinesDeducted += Math.max(0, Number(rules.teacherNoShowFine) || 0);
      }
      continue;
    }

    if (!isActual) continue;

    // Anti-Fraud Check: Must have a valid feeVerifiedToken
    const isFeeVerified = Boolean(s.feeVerifiedToken && s.feeVerifiedToken.trim().length > 0);
    if (!isFeeVerified) {
      continue;
    }

    if (s.isSubstitute) {
      substituteClassesCoveredCount += 1;
      substituteEarnings += Number(s.netClassPay) || 0;
    }

    if (s.attendanceStatus === 'ON_TIME') {
      onTimeVerifiedClasses += 1;
      grossClassEarnings += Number(s.baseClassPay) || teacher.ratePerClass;
    } else if (s.attendanceStatus === 'SUBSTITUTE_COMPLETED') {
      onTimeVerifiedClasses += 1;
      grossClassEarnings +=
        (Number(s.baseClassPay) || teacher.ratePerClass) +
        (Number(s.substituteBonusApplied) || 0);
    } else if (s.attendanceStatus === 'STUDENT_NO_SHOW_TEACHER_PAID') {
      studentNoShowPaidClasses += 1;
      grossClassEarnings += Number(s.baseClassPay) || teacher.ratePerClass;
    } else if (s.attendanceStatus === 'LATE') {
      lateClassesCount += 1;
      totalLateMinutes += Number(s.lateMinutes) || 0;
      grossClassEarnings +=
        (Number(s.baseClassPay) || teacher.ratePerClass) +
        (s.isSubstitute ? Number(s.substituteBonusApplied) || 0 : 0);
      sessionPenaltiesDeducted += Number(s.penaltyDeducted) || 0;
    } else if (s.attendanceStatus === 'INCOMPLETE_EARLY_LEAVE') {
      incompleteEarlyLeaveCount += 1;
      grossClassEarnings += Number(s.baseClassPay) || teacher.ratePerClass;
      sessionPenaltiesDeducted += Number(s.penaltyDeducted) || 0;
    }
  }

  // Three-strikes bonus penalty: extra deduction after every 3 late classes in a month
  const strikeBundles = Math.floor(lateClassesCount / 3);
  const threeStrikesPenaltyDeducted =
    strikeBundles * Math.max(0, Number(rules.threeStrikesBonusPenalty) || 0);

  const totalPenaltyDeducted = Number(
    (sessionPenaltiesDeducted + threeStrikesPenaltyDeducted + noShowFinesDeducted).toFixed(2)
  );

  let netPayableSalary = 0;
  if (teacher.compensationModel === 'PER_CLASS') {
    netPayableSalary = Math.max(
      0,
      Number((grossClassEarnings - totalPenaltyDeducted).toFixed(2))
    );
  } else if (teacher.compensationModel === 'FIXED_MONTHLY') {
    netPayableSalary = Math.max(
      0,
      Number(
        (teacher.baseMonthlySalary + substituteEarnings - totalPenaltyDeducted).toFixed(2)
      )
    );
  } else {
    // HYBRID: Base monthly retainer + per-verified-class rate + substitute bonus - penalties
    netPayableSalary = Math.max(
      0,
      Number((teacher.baseMonthlySalary + grossClassEarnings - totalPenaltyDeducted).toFixed(2))
    );
  }

  const lockKey = `${payrollMonth}_${teacher.teacherId}`;
  const lockInfo = lockedMonthsMap?.[lockKey] || lockedMonthsMap?.[payrollMonth];

  return {
    teacherId: teacher.teacherId,
    teacherName: teacher.teacherName,
    whatsappPhone: teacher.whatsappPhone,
    payrollMonth,
    compensationModel: teacher.compensationModel,
    ratePerClass: teacher.ratePerClass,
    baseMonthlySalary: teacher.baseMonthlySalary,
    currency: teacher.currency,
    totalScheduledClasses,
    onTimeVerifiedClasses,
    studentNoShowPaidClasses,
    lateClassesCount,
    totalLateMinutes,
    incompleteEarlyLeaveCount,
    teacherNoShowsOrLeavesCount,
    substituteClassesCoveredCount,
    substituteEarnings: Number(substituteEarnings.toFixed(2)),
    grossClassEarnings: Number(grossClassEarnings.toFixed(2)),
    sessionPenaltiesDeducted: Number(sessionPenaltiesDeducted.toFixed(2)),
    threeStrikesPenaltyDeducted: Number(threeStrikesPenaltyDeducted.toFixed(2)),
    noShowFinesDeducted: Number(noShowFinesDeducted.toFixed(2)),
    totalPenaltyDeducted,
    netPayableSalary,
    isMonthLockedPaid: Boolean(lockInfo?.locked),
    paidAtIso: lockInfo?.paidAtIso || null,
    payslipId: `SLP-${payrollMonth.replace('-', '')}-${teacher.teacherId.toUpperCase()}`,
  };
}

export function buildTeacherSalaryWhatsAppSummary(summary: MonthlyTeacherPayrollSummary): string {
  return [
    `Assalamu Alaikum *${summary.teacherName}*,`,
    `📄 *Monthly Verified Payroll Summary (${summary.payrollMonth}) — Noorly Global Quran Academy*`,
    `Compensation Model: *${summary.compensationModel}*`,
    `• On-Time Verified Classes: *${summary.onTimeVerifiedClasses}*`,
    `• Student No-Show Paid Classes: *${summary.studentNoShowPaidClasses}*`,
    `• Substitute Classes Covered: *${summary.substituteClassesCoveredCount}* (+$${summary.substituteEarnings.toFixed(2)})`,
    `• Late Classes: *${summary.lateClassesCount}* (${summary.totalLateMinutes} mins late)`,
    `• Total Penalties / Deductions: *-$${summary.totalPenaltyDeducted.toFixed(2)} ${summary.currency}*`,
    `💰 *Net Payable Salary: $${summary.netPayableSalary.toFixed(2)} ${summary.currency}*`,
    `Payslip Reference: *${summary.payslipId}* | Status: *${
      summary.isMonthLockedPaid ? 'PAID & LOCKED' : 'VERIFIED PENDING DISBURSEMENT'
    }*`,
    `---`,
    `السلام علیکم محترم استاد *${summary.teacherName}*! آپ کی ماہ *${summary.payrollMonth}* کی تصدیق شدہ کلاسز کی تنخواہ کا خلاصہ جاری کر دیا گیا ہے۔ کل قابلِ ادا تنخواہ: *$${summary.netPayableSalary.toFixed(2)} ${summary.currency}*۔ جزاک اللہ خیراً!`,
  ].join('\n');
}

/**
 * Checks whether an unjoined scheduled class is within 5 minutes of its scheduledStart
 * (or currently inside the 5-minute grace window) so the Teacher Attendance Panel can display
 * an urgent visual warning badge encouraging the teacher to join early and avoid late penalty.
 */
export function getUpcomingClassStartWarning(params: {
  session: ClassSessionAttendanceRecord;
  nowMs?: number;
  earlyWarningWindowMinutes?: number;
  graceMinutes?: number;
}): {
  showWarningBadge: boolean;
  minutesUntilStart: number;
  isGraceCountdown: boolean;
  badgeLabel: string;
  subtext: string;
} {
  const { session } = params;
  if (session.attendanceStatus !== 'SCHEDULED' || session.teacherJoinedAt) {
    return {
      showWarningBadge: false,
      minutesUntilStart: 0,
      isGraceCountdown: false,
      badgeLabel: '',
      subtext: '',
    };
  }

  const nowMs = params.nowMs ?? Date.now();
  const schedMs = Date.parse(session.scheduledStart);
  if (Number.isNaN(schedMs)) {
    return {
      showWarningBadge: false,
      minutesUntilStart: 0,
      isGraceCountdown: false,
      badgeLabel: '',
      subtext: '',
    };
  }

  const warningWindowMins = Math.max(1, params.earlyWarningWindowMinutes ?? 5);
  const graceMins = Math.max(0, params.graceMinutes ?? 5);
  const diffMs = schedMs - nowMs;
  const minutesUntilStart = Math.ceil(diffMs / 60000);

  // Within 5 minutes BEFORE scheduledStart (0 < diffMs <= 5 mins)
  if (diffMs >= 0 && minutesUntilStart <= warningWindowMins) {
    return {
      showWarningBadge: true,
      minutesUntilStart,
      isGraceCountdown: false,
      badgeLabel:
        minutesUntilStart <= 1
          ? 'STARTING IN <1 MIN — JOIN EARLY TO AVOID PENALTY'
          : `STARTS IN ${minutesUntilStart} MINS — JOIN EARLY TO AVOID PENALTY`,
      subtext: 'Join now before class start to guarantee 100% On-Time payout and avoid late deduction.',
    };
  }

  // Already past scheduledStart but still inside the grace buffer (-graceMins <= minutesUntilStart < 0)
  const elapsedAfterStartMins = Math.floor((nowMs - schedMs) / 60000);
  if (diffMs < 0 && elapsedAfterStartMins <= graceMins) {
    const remainingGrace = Math.max(0, graceMins - elapsedAfterStartMins);
    return {
      showWarningBadge: true,
      minutesUntilStart: -elapsedAfterStartMins,
      isGraceCountdown: true,
      badgeLabel: `CLASS STARTED (${remainingGrace}m GRACE LEFT) — JOIN NOW TO AVOID PENALTY`,
      subtext: `Late penalty triggers immediately once the ${graceMins}-minute grace buffer expires.`,
    };
  }

  return {
    showWarningBadge: false,
    minutesUntilStart,
    isGraceCountdown: false,
    badgeLabel: '',
    subtext: '',
  };
}

export interface StudentEarlyJoinNotificationRecord {
  notificationId: string;
  sessionId: string;
  studentId: string;
  studentName: string;
  teacherId: string;
  teacherName: string;
  courseTrack: string;
  scheduledStart: string;
  teacherJoinedAt: string;
  minutesEarly: number;
  title: string;
  message: string;
  createdAtIso: string;
  acknowledgedByStudent: boolean;
}

/**
 * Helper function for the Teacher Dashboard that evaluates whether the teacher joined
 * more than `minEarlyMinutesThreshold` (default: 5) minutes BEFORE `scheduledStart`,
 * and automatically constructs an 'Early Join' notification payload for the Student Portal
 * encouraging the student to join early and participate.
 */
export function evaluateTeacherEarlyJoinStudentNotification(params: {
  session: ClassSessionAttendanceRecord;
  teacherJoinedAtIso: string;
  minEarlyMinutesThreshold?: number;
}): {
  shouldTriggerStudentNotification: boolean;
  minutesEarly: number;
  notification: StudentEarlyJoinNotificationRecord | null;
} {
  const { session, teacherJoinedAtIso } = params;
  const thresholdMins = Math.max(1, params.minEarlyMinutesThreshold ?? 5);

  const schedMs = Date.parse(session.scheduledStart);
  const joinMs = Date.parse(teacherJoinedAtIso);
  if (Number.isNaN(schedMs) || Number.isNaN(joinMs)) {
    return {
      shouldTriggerStudentNotification: false,
      minutesEarly: 0,
      notification: null,
    };
  }

  // How many minutes BEFORE scheduledStart the teacher joined
  const earlyDiffMs = schedMs - joinMs;
  const minutesEarly = Math.round(earlyDiffMs / 60000);

  if (earlyDiffMs <= thresholdMins * 60000 || minutesEarly <= thresholdMins) {
    return {
      shouldTriggerStudentNotification: false,
      minutesEarly: Math.max(0, minutesEarly),
      notification: null,
    };
  }

  const notification: StudentEarlyJoinNotificationRecord = {
    notificationId: `EARLY-JOIN-${session.sessionId}-${Date.now().toString(36).toUpperCase().slice(-4)}`,
    sessionId: session.sessionId,
    studentId: session.studentId,
    studentName: session.studentName,
    teacherId: session.actualTeacherId,
    teacherName: session.actualTeacherName,
    courseTrack: session.courseTrack,
    scheduledStart: session.scheduledStart,
    teacherJoinedAt: teacherJoinedAtIso,
    minutesEarly,
    title: `${session.actualTeacherName} Joined ${minutesEarly} Mins Early — Classroom Ready!`,
    message: `Assalamu Alaikum ${session.studentName}! Your teacher ${session.actualTeacherName} has already opened your ${session.courseTrack} classroom ${minutesEarly} minutes ahead of schedule. Join early now for extra warm-up recitation and bonus Tajweed practice!`,
    createdAtIso: new Date(joinMs).toISOString(),
    acknowledgedByStudent: false,
  };

  return {
    shouldTriggerStudentNotification: true,
    minutesEarly,
    notification,
  };
}

/**
 * 5. PRE-LOADED REALISTIC TEST DATA
 * Includes the 4 mandatory sample records ready for immediate testing in the browser:
 * 1. One ON_TIME completed verified class (100% payout).
 * 2. One LATE completed class (9 mins late -> automatic 25% penalty deducted).
 * 3. One STUDENT_NO_SHOW_TEACHER_PAID class (100% payout credited after 12m verified wait).
 * 4. One upcoming/active class (starting in 4 mins — within the 5-minute early-join warning window) with a pending Leave Request ready to test Assign Substitute Teacher.
 */
export function buildDefaultSampleAttendanceAndLeaves(nowMs: number = Date.now()): {
  sessions: ClassSessionAttendanceRecord[];
  leaveRequests: TeacherLeaveRequestRecord[];
} {
  const payrollMonth = new Date(nowMs).toISOString().slice(0, 7);
  const rules = buildDefaultPenaltyRules();
  const teachers = buildDefaultTeacherProfiles();
  const qariAbdullah = teachers[0];
  const ustadhaFatima = teachers[1];

  // 1. ON_TIME completed verified class (100% payout = $10.00)
  const s1StartMs = nowMs - 24 * 3600000;
  const session1Draft: ClassSessionAttendanceRecord = {
    sessionId: 'ATT-SESS-101',
    scheduleId: 'SCH-ZAID-MON',
    studentId: 'zaid',
    studentName: 'Zaid Ahmed',
    courseTrack: 'Structured Hifz-ul-Quran',
    primaryTeacherId: qariAbdullah.teacherId,
    primaryTeacherName: qariAbdullah.teacherName,
    actualTeacherId: qariAbdullah.teacherId,
    actualTeacherName: qariAbdullah.teacherName,
    isSubstitute: false,
    substituteBonusApplied: 0,
    scheduledStart: new Date(s1StartMs).toISOString(),
    scheduledDurationMins: 30,
    teacherJoinedAt: new Date(s1StartMs + 2 * 60000).toISOString(), // 2 mins after start (within 5m grace)
    teacherLeftAt: new Date(s1StartMs + 32 * 60000).toISOString(),
    actualActiveMins: 30,
    studentJoinedAt: new Date(s1StartMs + 1 * 60000).toISOString(),
    feeVerifiedToken: 'OTK_ZAID_VERIFIED_101',
    attendanceStatus: 'ON_TIME',
    lateMinutes: 2,
    baseClassPay: qariAbdullah.ratePerClass,
    penaltyDeducted: 0,
    netClassPay: qariAbdullah.ratePerClass,
    payrollMonth,
    remarks: '',
  };

  // 2. LATE completed class (9 mins late -> automatic 25% penalty deducted)
  const s2StartMs = nowMs - 18 * 3600000;
  const session2Draft: ClassSessionAttendanceRecord = {
    sessionId: 'ATT-SESS-102',
    scheduleId: 'SCH-ZAID-TUE',
    studentId: 'zaid',
    studentName: 'Zaid Ahmed',
    courseTrack: 'Structured Hifz-ul-Quran',
    primaryTeacherId: qariAbdullah.teacherId,
    primaryTeacherName: qariAbdullah.teacherName,
    actualTeacherId: qariAbdullah.teacherId,
    actualTeacherName: qariAbdullah.teacherName,
    isSubstitute: false,
    substituteBonusApplied: 0,
    scheduledStart: new Date(s2StartMs).toISOString(),
    scheduledDurationMins: 30,
    teacherJoinedAt: new Date(s2StartMs + 9 * 60000).toISOString(), // 9 mins late (> 5m grace)
    teacherLeftAt: new Date(s2StartMs + 36 * 60000).toISOString(),
    actualActiveMins: 27,
    studentJoinedAt: new Date(s2StartMs + 1 * 60000).toISOString(),
    feeVerifiedToken: 'OTK_ZAID_VERIFIED_102',
    attendanceStatus: 'LATE',
    lateMinutes: 9,
    baseClassPay: qariAbdullah.ratePerClass,
    penaltyDeducted: 0,
    netClassPay: 0,
    payrollMonth,
    remarks: '',
  };

  // 3. STUDENT_NO_SHOW_TEACHER_PAID class (100% payout credited after 12m verified wait)
  const s3StartMs = nowMs - 6 * 3600000;
  const session3Draft: ClassSessionAttendanceRecord = {
    sessionId: 'ATT-SESS-103',
    scheduleId: 'SCH-MARYAM-WED',
    studentId: 'maryam',
    studentName: 'Maryam Ahmed',
    courseTrack: 'Interactive Noorani Qaida',
    primaryTeacherId: ustadhaFatima.teacherId,
    primaryTeacherName: ustadhaFatima.teacherName,
    actualTeacherId: ustadhaFatima.teacherId,
    actualTeacherName: ustadhaFatima.teacherName,
    isSubstitute: false,
    substituteBonusApplied: 0,
    scheduledStart: new Date(s3StartMs).toISOString(),
    scheduledDurationMins: 30,
    teacherJoinedAt: new Date(s3StartMs + 1 * 60000).toISOString(),
    teacherLeftAt: new Date(s3StartMs + 13 * 60000).toISOString(),
    actualActiveMins: 12,
    studentJoinedAt: null,
    feeVerifiedToken: 'OTK_MARYAM_VERIFIED_103',
    attendanceStatus: 'STUDENT_NO_SHOW_TEACHER_PAID',
    lateMinutes: 1,
    baseClassPay: ustadhaFatima.ratePerClass,
    penaltyDeducted: 0,
    netClassPay: ustadhaFatima.ratePerClass,
    payrollMonth,
    remarks: '',
  };

  // 4. Upcoming/Active class starting in 4 minutes (within 5-min early warning window) with a pending Leave Request ready to test Assign Substitute Teacher
  const s4StartMs = nowMs + 4 * 60000;
  const session4Draft: ClassSessionAttendanceRecord = {
    sessionId: 'ATT-SESS-104',
    scheduleId: 'SCH-ZAID-SUB-SLOT',
    studentId: 'zaid',
    studentName: 'Zaid Ahmed',
    courseTrack: 'Structured Hifz-ul-Quran',
    primaryTeacherId: qariAbdullah.teacherId,
    primaryTeacherName: qariAbdullah.teacherName,
    actualTeacherId: qariAbdullah.teacherId,
    actualTeacherName: qariAbdullah.teacherName,
    isSubstitute: false,
    substituteBonusApplied: 0,
    scheduledStart: new Date(s4StartMs).toISOString(),
    scheduledDurationMins: 30,
    teacherJoinedAt: null,
    teacherLeftAt: null,
    actualActiveMins: 0,
    studentJoinedAt: null,
    feeVerifiedToken: 'OTK_ZAID_VERIFIED_104',
    attendanceStatus: 'SCHEDULED',
    lateMinutes: 0,
    baseClassPay: qariAbdullah.ratePerClass,
    penaltyDeducted: 0,
    netClassPay: 0,
    payrollMonth,
    remarks: 'Pending Teacher Leave Request — Awaiting Substitute Teacher (Badal Ustaz) Assignment.',
    leaveRequestId: 'LEAVE-REQ-401',
  };

  const s1 = calculateSessionPayrollOutcome({
    session: session1Draft,
    teacherProfile: qariAbdullah,
    studentSubscription: null,
    rules,
  });
  const s2 = calculateSessionPayrollOutcome({
    session: session2Draft,
    teacherProfile: qariAbdullah,
    studentSubscription: null,
    rules,
  });
  const s3 = calculateSessionPayrollOutcome({
    session: session3Draft,
    teacherProfile: ustadhaFatima,
    studentSubscription: null,
    rules,
  });

  const leaveRequests: TeacherLeaveRequestRecord[] = [
    {
      leaveId: 'LEAVE-REQ-401',
      sessionId: 'ATT-SESS-104',
      scheduleId: 'SCH-ZAID-SUB-SLOT',
      teacherId: qariAbdullah.teacherId,
      teacherName: qariAbdullah.teacherName,
      studentId: 'zaid',
      studentName: 'Zaid Ahmed',
      scheduledStart: session4Draft.scheduledStart,
      reason: 'Medical appointment — requesting Badal Ustaz (Substitute Teacher) for today’s Hifz slot.',
      requestedAtIso: new Date(nowMs - 2 * 3600000).toISOString(),
      status: 'PENDING_SUBSTITUTE',
      assignedSubstituteTeacherId: null,
      assignedSubstituteTeacherName: null,
      temporarySubRoomToken: null,
    },
  ];

  return {
    sessions: [s1, s2, s3, session4Draft],
    leaveRequests,
  };
}
