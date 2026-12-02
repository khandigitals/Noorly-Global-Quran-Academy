import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDefaultPenaltyRules,
  buildDefaultTeacherProfiles,
  buildDefaultSampleAttendanceAndLeaves,
  evaluateTeacherJoinPunctuality,
  calculateSessionPayrollOutcome,
  markStudentAbsentVerifiedWait,
  assignSubstituteTeacherToSession,
  computeMonthlyTeacherPayrollSummary,
  getUpcomingClassStartWarning,
  evaluateTeacherEarlyJoinStudentNotification,
} from './teacherAttendancePayrollEngine';
import { buildDefaultSampleSubscriptions } from './subscriptionFeeEngine';

test('1. Punctuality Engine classifies ON_TIME (within 5m grace), LATE (6-15m), and TEACHER_NO_SHOW (>15m)', () => {
  const rules = buildDefaultPenaltyRules();
  const baseMs = Date.parse('2026-12-01T14:00:00.000Z');
  const scheduledStartIso = new Date(baseMs).toISOString();

  // Joined 4 mins after start -> ON_TIME
  const onTime = evaluateTeacherJoinPunctuality({
    scheduledStartIso,
    teacherJoinedAtIso: new Date(baseMs + 4 * 60000).toISOString(),
    rules,
  });
  assert.equal(onTime.status, 'ON_TIME');
  assert.equal(onTime.lateMinutes, 4);

  // Joined 9 mins after start -> LATE
  const late = evaluateTeacherJoinPunctuality({
    scheduledStartIso,
    teacherJoinedAtIso: new Date(baseMs + 9 * 60000).toISOString(),
    rules,
  });
  assert.equal(late.status, 'LATE');
  assert.equal(late.lateMinutes, 9);

  // Did not join after 18 mins -> TEACHER_NO_SHOW
  const noShow = evaluateTeacherJoinPunctuality({
    scheduledStartIso,
    teacherJoinedAtIso: null,
    nowMs: baseMs + 18 * 60000,
    rules,
  });
  assert.equal(noShow.status, 'TEACHER_NO_SHOW');
});

test('2. Late Penalty & Incomplete Early Leave (<80% duration) deduct exact penalties', () => {
  const rules = buildDefaultPenaltyRules(); // 25% late penalty
  const teachers = buildDefaultTeacherProfiles();
  const qariAbdullah = teachers[0]; // $10/class
  const subs = buildDefaultSampleSubscriptions();
  const zaidSub = subs[0]; // ACTIVE_PAID

  const { sessions } = buildDefaultSampleAttendanceAndLeaves();
  const lateSession = sessions[1]; // 9 mins late, $10 base

  assert.equal(lateSession.attendanceStatus, 'LATE');
  assert.equal(lateSession.baseClassPay, 10);
  assert.equal(lateSession.penaltyDeducted, 2.5); // 25% of $10
  assert.equal(lateSession.netClassPay, 7.5);

  // Test Early Leave (< 24 mins out of 30m scheduled when student did not leave early)
  const earlyLeaveDraft = {
    ...sessions[0],
    actualActiveMins: 15,
    studentLeftEarly: false,
    attendanceStatus: 'ON_TIME' as const,
  };
  const earlyResult = calculateSessionPayrollOutcome({
    session: earlyLeaveDraft,
    teacherProfile: qariAbdullah,
    studentSubscription: zaidSub,
    rules,
  });
  assert.equal(earlyResult.attendanceStatus, 'INCOMPLETE_EARLY_LEAVE');
  assert.equal(earlyResult.penaltyDeducted, 5); // 50% penalty
  assert.equal(earlyResult.netClassPay, 5);
});

test('3. Student No-Show Protection requires ON_TIME join + >=10m verified wait and credits 100% pay', () => {
  const rules = buildDefaultPenaltyRules();
  const teachers = buildDefaultTeacherProfiles();
  const ustadhaFatima = teachers[1]; // $8/class
  const subs = buildDefaultSampleSubscriptions();
  const maryamSub = subs[1]; // TRIAL_ACTIVE

  const { sessions } = buildDefaultSampleAttendanceAndLeaves();
  const scheduledDraft = {
    ...sessions[3],
    primaryTeacherId: ustadhaFatima.teacherId,
    actualTeacherId: ustadhaFatima.teacherId,
    studentJoinedAt: null,
    lateMinutes: 1,
  };

  // Waiting only 6 mins (< 10m required) -> rejected
  const tooShort = markStudentAbsentVerifiedWait({
    session: scheduledDraft,
    teacherProfile: ustadhaFatima,
    studentSubscription: maryamSub,
    rules,
    waitedMinutes: 6,
  });
  assert.equal(tooShort.ok, false);

  // Waiting 12 mins -> approved with 100% payout ($8.00)
  const verifiedWait = markStudentAbsentVerifiedWait({
    session: scheduledDraft,
    teacherProfile: ustadhaFatima,
    studentSubscription: maryamSub,
    rules,
    waitedMinutes: 12,
  });
  assert.equal(verifiedWait.ok, true);
  if (verifiedWait.ok) {
    assert.equal(verifiedWait.updatedSession.attendanceStatus, 'STUDENT_NO_SHOW_TEACHER_PAID');
    assert.equal(verifiedWait.updatedSession.netClassPay, 8);
    assert.equal(verifiedWait.updatedSession.penaltyDeducted, 0);
  }
});

test('4. Substitute Teacher (Badal Ustaz) Assignment issues temporary single-session token and routes payout + bonus to Substitute while Primary gets $0', () => {
  const rules = buildDefaultPenaltyRules();
  const teachers = buildDefaultTeacherProfiles();
  const qariAbdullah = teachers[0]; // Primary teacher ($10/class)
  const ustadhaFatima = teachers[1]; // Substitute teacher ($8/class + $2.50 sub bonus)
  const subs = buildDefaultSampleSubscriptions();
  const zaidSub = subs[0]; // ACTIVE_PAID

  const { sessions } = buildDefaultSampleAttendanceAndLeaves();
  const leaveSession = sessions[3]; // Primary: qari_abdullah

  // Assign Ustadha Fatima as Substitute Teacher
  const subAssign = assignSubstituteTeacherToSession({
    session: leaveSession,
    substituteTeacher: ustadhaFatima,
    studentSubscription: zaidSub,
  });
  assert.equal(subAssign.ok, true);
  if (!subAssign.ok) return;

  assert.equal(subAssign.updatedSession.isSubstitute, true);
  assert.equal(subAssign.updatedSession.actualTeacherId, ustadhaFatima.teacherId);
  assert.ok(subAssign.temporaryRoomToken.startsWith('SUB_OTK_ZAID_USTADHA_FATIMA_'));

  // Complete the substitute session ON_TIME
  const completedSubSession = calculateSessionPayrollOutcome({
    session: {
      ...subAssign.updatedSession,
      teacherJoinedAt: subAssign.updatedSession.scheduledStart,
      teacherLeftAt: new Date(
        Date.parse(subAssign.updatedSession.scheduledStart) + 30 * 60000
      ).toISOString(),
      actualActiveMins: 30,
      attendanceStatus: 'SUBSTITUTE_COMPLETED',
    },
    teacherProfile: ustadhaFatima,
    studentSubscription: zaidSub,
    rules,
  });

  // Substitute teacher gets $8 base + $2.50 sub bonus = $10.50
  assert.equal(completedSubSession.netClassPay, 10.5);

  const updatedSessions = [sessions[0], sessions[1], sessions[2], completedSubSession];
  const payrollMonth = completedSubSession.payrollMonth;

  // Verify Primary Teacher (Qari Abdullah) gets $0 for session 4 (only sessions 1 & 2 count: $10 + $7.50 = $17.50)
  const primarySummary = computeMonthlyTeacherPayrollSummary({
    teacher: qariAbdullah,
    sessions: updatedSessions,
    rules,
    payrollMonth,
  });
  assert.equal(primarySummary.teacherNoShowsOrLeavesCount, 1);
  assert.equal(primarySummary.netPayableSalary, 17.5);

  // Verify Substitute Teacher (Ustadha Fatima, HYBRID: $120 base + $8 student-no-show + $10.50 sub session = $138.50)
  const subSummary = computeMonthlyTeacherPayrollSummary({
    teacher: ustadhaFatima,
    sessions: updatedSessions,
    rules,
    payrollMonth,
  });
  assert.equal(subSummary.substituteClassesCoveredCount, 1);
  assert.equal(subSummary.substituteEarnings, 10.5);
  assert.equal(subSummary.netPayableSalary, 138.5);
});

test('5. Anti-Fraud Payroll Rule blocks payout ($0) for any session without a valid feeVerifiedToken or locked student', () => {
  const rules = buildDefaultPenaltyRules();
  const teachers = buildDefaultTeacherProfiles();
  const qariBilal = teachers[2];
  const subs = buildDefaultSampleSubscriptions();
  const bilalLockedSub = subs[2]; // LOCKED_UNPAID

  const { sessions } = buildDefaultSampleAttendanceAndLeaves();
  const unverifiedSession = calculateSessionPayrollOutcome({
    session: {
      ...sessions[0],
      primaryTeacherId: qariBilal.teacherId,
      actualTeacherId: qariBilal.teacherId,
      feeVerifiedToken: null,
    },
    teacherProfile: qariBilal,
    studentSubscription: bilalLockedSub,
    rules,
  });

  assert.equal(unverifiedSession.netClassPay, 0);
  assert.ok(unverifiedSession.remarks.includes('ANTI-FRAUD BLOCK'));
});

test('6. Early-Join Warning Badge activates when an unjoined SCHEDULED session is within 5 minutes of scheduledStart', () => {
  const baseMs = Date.parse('2026-12-01T15:00:00.000Z');
  const { sessions } = buildDefaultSampleAttendanceAndLeaves(baseMs);
  const upcomingSession = sessions[3]; // scheduledStart = baseMs + 4 mins

  // At baseMs (4 mins before scheduledStart) -> warning badge active
  const within5Mins = getUpcomingClassStartWarning({
    session: upcomingSession,
    nowMs: baseMs,
    earlyWarningWindowMinutes: 5,
    graceMinutes: 5,
  });
  assert.equal(within5Mins.showWarningBadge, true);
  assert.equal(within5Mins.minutesUntilStart, 4);
  assert.ok(within5Mins.badgeLabel.includes('JOIN EARLY TO AVOID PENALTY'));

  // At baseMs - 10 mins (14 mins before scheduledStart) -> warning badge NOT active yet
  const tooEarly = getUpcomingClassStartWarning({
    session: upcomingSession,
    nowMs: baseMs - 10 * 60000,
    earlyWarningWindowMinutes: 5,
    graceMinutes: 5,
  });
  assert.equal(tooEarly.showWarningBadge, false);
});

test('7. Teacher Early-Join Helper triggers Student Portal notification when teacher joins > 5 minutes before scheduledStart', () => {
  const baseMs = Date.parse('2026-12-01T16:00:00.000Z');
  const { sessions } = buildDefaultSampleAttendanceAndLeaves(baseMs);
  const upcomingSession = {
    ...sessions[3],
    scheduledStart: new Date(baseMs).toISOString(),
  };

  // Teacher joins 8 minutes BEFORE class start (> 5 mins early) -> triggers notification
  const earlyJoin8m = evaluateTeacherEarlyJoinStudentNotification({
    session: upcomingSession,
    teacherJoinedAtIso: new Date(baseMs - 8 * 60000).toISOString(),
    minEarlyMinutesThreshold: 5,
  });
  assert.equal(earlyJoin8m.shouldTriggerStudentNotification, true);
  assert.equal(earlyJoin8m.minutesEarly, 8);
  assert.ok(earlyJoin8m.notification);
  assert.equal(earlyJoin8m.notification?.studentId, upcomingSession.studentId);
  assert.ok(earlyJoin8m.notification?.title.includes('Joined 8 Mins Early'));

  // Teacher joins only 3 minutes BEFORE class start (<= 5 mins early) -> does NOT trigger early-join notification
  const earlyJoin3m = evaluateTeacherEarlyJoinStudentNotification({
    session: upcomingSession,
    teacherJoinedAtIso: new Date(baseMs - 3 * 60000).toISOString(),
    minEarlyMinutesThreshold: 5,
  });
  assert.equal(earlyJoin3m.shouldTriggerStudentNotification, false);
  assert.equal(earlyJoin3m.notification, null);
});


