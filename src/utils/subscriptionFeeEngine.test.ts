import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdminReminderQueue,
  buildBilingualWhatsAppFeeMessage,
  buildDefaultSampleSubscriptions,
  canStudentJoinLiveClass,
  canTeacherStartLiveClass,
  computeAdminFeeDashboardKpis,
  evaluateSubscriptionAutoLock,
  hasReminderBeenSentInCycleStage,
  invalidateClassSessionToken,
  issueOneTimeClassSessionToken,
  maskEmailForTeacher,
  maskPhoneNumberForTeacher,
  processVerifiedFeePayment,
  submitManualPaymentSlipForReview,
  validateClassSessionToken,
} from './subscriptionFeeEngine';

const FIXED_NOW_MS = Date.parse('2026-12-01T12:00:00.000Z');

test('1. Auto-Lock Engine locks TRIAL_ACTIVE immediately when trialEndDate passes or trialClassesRemaining reaches 0', () => {
  const samples = buildDefaultSampleSubscriptions(FIXED_NOW_MS);
  const maryam = samples.find((s) => s.studentId === 'maryam')!;
  assert.equal(maryam.status, 'TRIAL_ACTIVE');
  assert.equal(canStudentJoinLiveClass(maryam), true);
  assert.equal(canTeacherStartLiveClass(maryam), true);

  // Case A: trialClassesRemaining reaches 0
  const depletedTrial = { ...maryam, trialClassesRemaining: 0 };
  const evalA = evaluateSubscriptionAutoLock(depletedTrial, FIXED_NOW_MS);
  assert.equal(evalA.changed, true);
  assert.equal(evalA.updated.status, 'TRIAL_EXPIRED');
  assert.equal(canStudentJoinLiveClass(evalA.updated), false);
  assert.equal(canTeacherStartLiveClass(evalA.updated), false);

  // Case B: trialEndDate passes
  const futureMs = FIXED_NOW_MS + 3 * 86400000;
  const evalB = evaluateSubscriptionAutoLock(maryam, futureMs);
  assert.equal(evalB.changed, true);
  assert.equal(evalB.updated.status, 'TRIAL_EXPIRED');
  assert.equal(canStudentJoinLiveClass(evalB.updated), false);
});

test('2. Auto-Lock Engine transitions ACTIVE_PAID to GRACE_PERIOD and LOCKED_UNPAID when nextDueDate + gracePeriodDays passes', () => {
  const samples = buildDefaultSampleSubscriptions(FIXED_NOW_MS);
  const zaid = samples.find((s) => s.studentId === 'zaid')!;
  assert.equal(zaid.status, 'ACTIVE_PAID');

  // When gracePeriodDays = 2 and 1 day overdue -> GRACE_PERIOD
  const zaidWithGrace = {
    ...zaid,
    nextDueDate: '2026-11-30',
    gracePeriodDays: 2,
  };
  const graceEval = evaluateSubscriptionAutoLock(zaidWithGrace, FIXED_NOW_MS);
  assert.equal(graceEval.changed, true);
  assert.equal(graceEval.updated.status, 'GRACE_PERIOD');
  // Strict hard lock: Only TRIAL_ACTIVE or ACTIVE_PAID can join class
  assert.equal(canStudentJoinLiveClass(graceEval.updated), false);

  // When nextDueDate + gracePeriodDays has passed -> LOCKED_UNPAID
  const afterGraceMs = Date.parse('2026-12-04T12:00:00.000Z');
  const lockedEval = evaluateSubscriptionAutoLock(zaidWithGrace, afterGraceMs);
  assert.equal(lockedEval.changed, true);
  assert.equal(lockedEval.updated.status, 'LOCKED_UNPAID');
  assert.equal(canStudentJoinLiveClass(lockedEval.updated), false);
  assert.equal(canTeacherStartLiveClass(lockedEval.updated), false);
});

test('3. Anti-Bypass Dynamic One-Time Session Tokens reject locked students and invalidate on class end', () => {
  const samples = buildDefaultSampleSubscriptions(FIXED_NOW_MS);
  const zaidPaid = samples.find((s) => s.studentId === 'zaid')!;
  const bilalLocked = samples.find((s) => s.studentId === 'bilal')!;

  // Locked student cannot obtain a session token
  const blockedRes = issueOneTimeClassSessionToken({
    subscription: bilalLocked,
    actorRole: 'teacher',
    nowMs: FIXED_NOW_MS,
  });
  assert.equal(blockedRes.ok, false);

  // Active paid student receives a unique time-bound session token
  const issuedRes = issueOneTimeClassSessionToken({
    subscription: zaidPaid,
    actorRole: 'teacher',
    nowMs: FIXED_NOW_MS,
    sessionDurationMinutes: 30,
  });
  assert.equal(issuedRes.ok, true);
  if (issuedRes.ok) {
    const checkValid = validateClassSessionToken(issuedRes.token, zaidPaid, FIXED_NOW_MS + 60000);
    assert.equal(checkValid.valid, true);

    // Invalidating token when class ends prevents reuse and generates verified payroll session
    const { invalidatedToken, payrollSession } = invalidateClassSessionToken(
      issuedRes.token,
      FIXED_NOW_MS + 30 * 60000,
      10
    );
    assert.equal(invalidatedToken.status, 'ENDED_INVALIDATED');
    assert.ok(payrollSession);
    assert.equal(payrollSession?.durationMinutes, 30);
    assert.equal(payrollSession?.verifiedPayoutUSD, 10);

    const checkAfterEnd = validateClassSessionToken(
      invalidatedToken,
      zaidPaid,
      FIXED_NOW_MS + 31 * 60000
    );
    assert.equal(checkAfterEnd.valid, false);
  }
});

test('4. Contact Privacy Masking hides student phone, WhatsApp, and email from teachers', () => {
  const maskedPhone = maskPhoneNumberForTeacher('+44 7700 900412');
  assert.equal(maskedPhone.includes('900412'), false);
  assert.equal(maskedPhone.includes('(Masked)'), true);

  const maskedEmail = maskEmailForTeacher('bilal.toronto@example.com');
  assert.equal(maskedEmail.includes('bilal.toronto'), false);
  assert.equal(maskedEmail.includes('example'), false);
  assert.equal(maskedEmail.includes('(Masked)'), true);
});

test('5. Automatic Fee Payment & Manual Slip Approval unlock student, extend nextDueDate +30 days, generate receipt & WhatsApp log', () => {
  const samples = buildDefaultSampleSubscriptions(FIXED_NOW_MS);
  const bilalLocked = samples.find((s) => s.studentId === 'bilal')!;
  assert.equal(bilalLocked.status, 'LOCKED_UNPAID');

  // Submit manual bank slip first
  const slipRes = submitManualPaymentSlipForReview({
    subscription: bilalLocked,
    channelName: 'Meezan Bank / Wise Transfer',
    referenceNo: 'BNK-998877',
    nowMs: FIXED_NOW_MS,
  });
  assert.equal(slipRes.updatedSubscription.pendingManualSubmission?.status, 'UNDER_REVIEW');

  // Admin approves or Online webhook verifies payment
  const unlockedRes = processVerifiedFeePayment({
    subscription: slipRes.updatedSubscription,
    method: 'MANUAL_BANK_SLIP',
    referenceNo: 'BNK-998877',
    verifiedBy: 'Executive Admin',
    nowMs: FIXED_NOW_MS,
  });

  assert.equal(unlockedRes.updatedSubscription.status, 'ACTIVE_PAID');
  assert.equal(canStudentJoinLiveClass(unlockedRes.updatedSubscription), true);
  assert.equal(canTeacherStartLiveClass(unlockedRes.updatedSubscription), true);
  assert.equal(unlockedRes.updatedSubscription.nextDueDate, '2026-12-31');
  assert.ok(unlockedRes.receipt.receiptId.startsWith('RCP-2026-'));
  assert.equal(unlockedRes.whatsappConfirmation.stage, 'PAYMENT_CONFIRMATION');
  assert.equal(unlockedRes.updatedSubscription.pendingManualSubmission?.status, 'APPROVED');
});

test('6. Automated WhatsApp Reminder Queue formats bilingual messages & enforces duplicate-send protection', () => {
  const samples = buildDefaultSampleSubscriptions(FIXED_NOW_MS);
  const queue = buildAdminReminderQueue(samples, FIXED_NOW_MS);

  // Maryam (expiring trial) and Bilal (overdue locked) should both be in the reminder queue
  assert.equal(queue.length, 2);
  const bilalQueueItem = queue.find((i) => i.studentId === 'bilal')!;
  assert.equal(bilalQueueItem.stage, 'OVERDUE_1_DAY_LOCKED');
  assert.equal(bilalQueueItem.alreadySentInStage, false);
  assert.equal(bilalQueueItem.bilingualMessage.includes('Bilal Ahmed'), true);
  assert.equal(bilalQueueItem.bilingualMessage.includes('السلام علیکم'), true);

  // Simulate logging a sent reminder for Bilal and verify duplicate-send protection
  const bilalSub = samples.find((s) => s.studentId === 'bilal')!;
  bilalSub.reminderLog.push({
    id: 'rem_1',
    studentId: 'bilal',
    studentName: 'Bilal Ahmed',
    billingCycleKey: bilalQueueItem.billingCycleKey,
    stage: 'OVERDUE_1_DAY_LOCKED',
    sentAtIso: new Date(FIXED_NOW_MS).toISOString(),
    channel: 'WHATSAPP_API',
    messageText: buildBilingualWhatsAppFeeMessage({
      subscription: bilalSub,
      stage: 'OVERDUE_1_DAY_LOCKED',
    }),
  });

  const dupCheck = hasReminderBeenSentInCycleStage(
    bilalSub,
    bilalQueueItem.billingCycleKey,
    'OVERDUE_1_DAY_LOCKED'
  );
  assert.ok(dupCheck);

  const queueAfterSend = buildAdminReminderQueue(samples, FIXED_NOW_MS);
  const bilalAfter = queueAfterSend.find((i) => i.studentId === 'bilal')!;
  assert.equal(bilalAfter.alreadySentInStage, true);

  const kpis = computeAdminFeeDashboardKpis(samples, [], FIXED_NOW_MS);
  assert.equal(kpis.activePaidStudentsCount, 1);
  assert.equal(kpis.expiringTrialsNext48hCount, 1);
  assert.equal(kpis.lockedStudentsCount, 1);
  assert.equal(kpis.pendingFeesUSD, 55);
});
