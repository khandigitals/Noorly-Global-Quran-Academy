import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateMonthlyTuition,
  calculateExactQibla,
  getCompassDirectionLabel,
  normalizeDiaryEntries,
  toggleDiarySelfReflect,
  updateDiaryTeacherFeedback,
  getDiaryReflectionStats,
  type DiaryEntry,
} from './academyLogic';

test('calculateMonthlyTuition computes 10% sibling discount for 2 students on 3 days/30m USD plan', () => {
  const res = calculateMonthlyTuition({
    currency: 'USD',
    days: 3,
    duration: 30,
    siblings: 2,
  });
  assert.equal(res.sessionsPerMonth, 12);
  assert.equal(res.discountPct, 10);
  assert.equal(res.perStudentLocal, 45);
  assert.equal(res.grossLocal, 90);
  assert.equal(res.discountLocal, 9);
  assert.equal(res.netLocal, 81);
  assert.equal(res.formattedNet, '$81.00');
});

test('calculateMonthlyTuition computes 20% sibling discount for 4 students in PKR', () => {
  const res = calculateMonthlyTuition({
    currency: 'PKR',
    days: 5,
    duration: 45,
    siblings: 4,
  });
  assert.equal(res.discountPct, 20);
  assert.ok(res.netLocal > 0);
  assert.ok(res.formattedNet.startsWith('₨'));
});

test('calculateExactQibla computes accurate bearing and distance for Islamabad to Makkah', () => {
  const qibla = calculateExactQibla(33.6844, 73.0479);
  assert.ok(qibla.bearing > 254 && qibla.bearing < 257, `Expected ~255.8, got ${qibla.bearing}`);
  assert.ok(qibla.distKm > 3500 && qibla.distKm < 3600, `Expected ~3540km, got ${qibla.distKm}`);
  assert.equal(getCompassDirectionLabel(qibla.bearing), 'WSW');
});

test('Daily Diary helpers normalize entries, update teacher feedback, and toggle Self-Reflect completion', () => {
  const raw: DiaryEntry[] = [
    {
      date: '18 Nov 2026',
      type: 'Sabaq (New)',
      portion: 'Surah Al-Hijr (Ayah 1–25)',
      grade: 'Mumtaz (A+)',
      note: 'Flawless Qalqalah & Madd execution.',
    },
    {
      date: '17 Nov 2026',
      type: 'Sabqi (Recent)',
      portion: 'Juz 14 First Half',
      grade: 'Jayyid Jiddan (A)',
      note: 'Hold Ghunnah on Noon Mushaddad slightly longer.',
      teacherFeedback: 'Focus on 2-count nasalization on Noon Mushaddad.',
      selfReflectCompleted: true,
    },
  ];

  const normalized = normalizeDiaryEntries(raw, 'Qari Abdullah');
  assert.equal(normalized[0].selfReflectCompleted, false);
  assert.ok(normalized[0].teacherFeedback?.includes('Qari Abdullah'));
  assert.equal(normalized[1].selfReflectCompleted, true);

  const afterToggle = toggleDiarySelfReflect(normalized, 0, 'Practiced Ayah 1-25 three times after Isha.');
  assert.equal(afterToggle[0].selfReflectCompleted, true);
  assert.equal(afterToggle[0].selfReflectNote, 'Practiced Ayah 1-25 three times after Isha.');

  const stats = getDiaryReflectionStats(afterToggle);
  assert.equal(stats.total, 2);
  assert.equal(stats.completed, 2);
  assert.equal(stats.percentage, 100);

  const afterFeedback = updateDiaryTeacherFeedback(afterToggle, 0, 'MashaAllah, great consistency on Madd Munfasil!');
  assert.equal(afterFeedback[0].teacherFeedback, 'MashaAllah, great consistency on Madd Munfasil!');
});

test('buildStudentProgressAnalytics computes 30-Parah timeline and lesson frequency metrics accurately', async () => {
  const { buildStudentProgressAnalytics } = await import('./academyLogic');
  const analytics = buildStudentProgressAnalytics({
    completedParahs: 15,
    inProgressParah: 16,
    scheduleCount: 3,
    diaryEntries: [
      { date: '18 Nov 2026', type: 'Sabaq', portion: 'Surah Al-Hijr', grade: 'A+', note: 'Great' },
      { date: '17 Nov 2026', type: 'Sabqi', portion: 'Juz 14', grade: 'A', note: 'Good' },
    ],
  });

  assert.equal(analytics.completionPercentage, 50);
  assert.equal(analytics.remainingParahs, 15);
  assert.equal(analytics.parahTimeline.length, 6);
  assert.equal(analytics.parahTimeline[analytics.parahTimeline.length - 1].completedParahs, 15);
  assert.equal(analytics.lessonFrequency.length, 4);
  assert.ok(analytics.weeklySessionAverage > 0);
  assert.ok(analytics.lessonFrequency.every((w) => w.totalSessions === w.sabaqSessions + w.sabqiSessions + w.manzilSessions));
});

test('computeTeacherStudentsAnalytics highlights students who have not submitted voice homework in over 3 days', async () => {
  const { computeTeacherStudentsAnalytics } = await import('./academyLogic');
  const summary = computeTeacherStudentsAnalytics([
    {
      id: 'zaid',
      name: 'Zaid Ahmed',
      course: 'Structured Hifz-ul-Quran',
      attendance: '99%',
      completedParahs: 14,
      inProgressParah: 15,
      daysSinceLastHw: 1,
    },
    {
      id: 'maryam',
      name: 'Maryam Ahmed',
      course: 'Interactive Noorani Qaida',
      attendance: '97%',
      completedParahs: 1,
      inProgressParah: 2,
      daysSinceLastHw: 5,
    },
    {
      id: 'bilal',
      name: 'Bilal Ahmed',
      course: '16-Line Tajweed & Tafseer',
      attendance: '96%',
      completedParahs: 24,
      inProgressParah: 25,
      daysSinceLastHw: 6,
    },
  ]);

  assert.equal(summary.totalStudents, 3);
  assert.equal(summary.overdueCount, 2);
  assert.equal(summary.onTrackCount, 1);
  assert.deepEqual(
    summary.overdueStudents.map((s) => s.name),
    ['Maryam Ahmed', 'Bilal Ahmed']
  );
  assert.equal(summary.enrichedStudents[0].isHomeworkOverdue, false);
  assert.equal(summary.enrichedStudents[1].isHomeworkOverdue, true);
  assert.equal(summary.enrichedStudents[2].isHomeworkOverdue, true);
});

test('buildTeacherWhatsAppQuickConnectUrl formats pre-filled WhatsApp URL with student phone and query', async () => {
  const { buildTeacherWhatsAppQuickConnectUrl } = await import('./academyLogic');
  const res = buildTeacherWhatsAppQuickConnectUrl({
    studentName: 'Zaid Ahmed',
    course: 'Structured Hifz-ul-Quran',
    tutor: 'Qari Abdullah Al-Makki',
    currentPortion: 'Juz 15 Active',
    userPhone: '+44 7700 900412',
    customQuery: 'Can we review Surah Al-Hijr Ayah 20-25 in today’s class?',
  });

  assert.equal(res.cleanTutorPhone, '923005550101');
  assert.ok(res.message.includes('Assalamu Alaikum Qari Abdullah Al-Makki'));
  assert.ok(res.message.includes('Zaid Ahmed'));
  assert.ok(res.message.includes('+44 7700 900412'));
  assert.ok(res.whatsappUrl.startsWith('https://wa.me/923005550101?text='));
  assert.ok(decodeURIComponent(res.whatsappUrl).includes('Surah Al-Hijr Ayah 20-25'));
});

test('computeAdminHeaderAlertIndicator activates red dot when pending trial bookings or unreviewed homework exist', async () => {
  const { computeAdminHeaderAlertIndicator } = await import('./academyLogic');

  const bothPending = computeAdminHeaderAlertIndicator({
    pendingTrialCount: 3,
    unreviewedHomeworkCount: 2,
  });
  assert.equal(bothPending.hasPendingItems, true);
  assert.equal(bothPending.totalAlertCount, 5);
  assert.ok(bothPending.tooltipText.includes('3 Pending Trial Bookings'));
  assert.ok(bothPending.tooltipText.includes('2 Unreviewed Student Homework'));

  const onlyHomework = computeAdminHeaderAlertIndicator({
    pendingTrialCount: 0,
    unreviewedHomeworkCount: 1,
  });
  assert.equal(onlyHomework.hasPendingItems, true);
  assert.equal(onlyHomework.totalAlertCount, 1);

  const allReviewed = computeAdminHeaderAlertIndicator({
    pendingTrialCount: 0,
    unreviewedHomeworkCount: 0,
  });
  assert.equal(allReviewed.hasPendingItems, false);
  assert.equal(allReviewed.totalAlertCount, 0);
});

test('buildStudentDailyDiaryCards, postTeacherFeedbackToStudentCard, and toggleStudentCardSelfReflectCheckbox work for each student', async () => {
  const {
    buildStudentDailyDiaryCards,
    postTeacherFeedbackToStudentCard,
    toggleStudentCardSelfReflectCheckbox,
  } = await import('./academyLogic');

  const initialStudents = [
    {
      id: 'zaid',
      name: 'Zaid Ahmed',
      course: 'Structured Hifz-ul-Quran',
      tutor: 'Qari Abdullah Al-Makki',
      attendance: '99%',
      diary: [
        {
          date: '18 Nov 2026',
          type: 'Sabaq (New)',
          portion: 'Surah Al-Hijr (Ayah 1–25)',
          grade: 'Mumtaz (A+)',
          note: 'Flawless Qalqalah & Madd execution.',
          teacherFeedback: 'Recite Ayah 15–25 three times focusing on steady Madd Munfasil.',
          selfReflectCompleted: false,
        },
      ],
    },
    {
      id: 'maryam',
      name: 'Maryam Ahmed',
      course: 'Interactive Noorani Qaida',
      tutor: 'Ustadha Fatima Zahra',
      attendance: '97%',
      diary: [
        {
          date: '18 Nov 2026',
          type: 'Qaida Lesson',
          portion: 'Lesson 12 (Shaddah Board 1)',
          grade: 'Mumtaz (A+)',
          note: 'Excellent throat letter distinction.',
          selfReflectCompleted: true,
        },
      ],
    },
  ];

  const cards = buildStudentDailyDiaryCards(initialStudents);
  assert.equal(cards.length, 2);
  assert.equal(cards[0].studentName, 'Zaid Ahmed');
  assert.equal(cards[0].isPrimarySelfReflectChecked, false);
  assert.equal(cards[1].studentName, 'Maryam Ahmed');
  assert.equal(cards[1].isPrimarySelfReflectChecked, true);

  const afterFeedback = postTeacherFeedbackToStudentCard(
    initialStudents,
    'zaid',
    'MashaAllah Zaid! Great Tajweed cadence today.',
    '28 Nov 2026'
  );
  const updatedCardsAfterFb = buildStudentDailyDiaryCards(afterFeedback);
  assert.equal(
    updatedCardsAfterFb[0].teacherComments[0].text,
    'MashaAllah Zaid! Great Tajweed cadence today.'
  );
  assert.equal(
    updatedCardsAfterFb[0].latestEntry.teacherFeedback,
    'MashaAllah Zaid! Great Tajweed cadence today.'
  );

  const afterCheckbox = toggleStudentCardSelfReflectCheckbox(
    afterFeedback,
    'zaid',
    true,
    0,
    'Completed 3x post-Maghrib recitation.'
  );
  const finalCards = buildStudentDailyDiaryCards(afterCheckbox);
  assert.equal(finalCards[0].isPrimarySelfReflectChecked, true);
  assert.equal(finalCards[0].selfReflectCompletedCount, 1);
  assert.equal(
    finalCards[0].latestEntry.selfReflectNote,
    'Completed 3x post-Maghrib recitation.'
  );
});

test('buildStudentProgressAnalytics with extraLoggedLessons and buildAllStudentsProgressComparison track 30-Parah completion and lesson frequency', async () => {
  const {
    buildStudentProgressAnalytics,
    buildAllStudentsProgressComparison,
  } = await import('./academyLogic');

  const baseAnalytics = buildStudentProgressAnalytics({
    completedParahs: 14,
    inProgressParah: 15,
    scheduleCount: 3,
    extraLoggedLessons: 0,
  });
  const boostedAnalytics = buildStudentProgressAnalytics({
    completedParahs: 14,
    inProgressParah: 15,
    scheduleCount: 3,
    extraLoggedLessons: 2,
  });

  assert.equal(boostedAnalytics.totalMonthSessions, baseAnalytics.totalMonthSessions + 2);
  assert.ok(boostedAnalytics.weeklySessionAverage > baseAnalytics.weeklySessionAverage);
  assert.equal(boostedAnalytics.parahTimeline[5].completionRatePct, 47);

  const comparison = buildAllStudentsProgressComparison([
    { id: 'zaid', name: 'Zaid Ahmed', course: 'Structured Hifz-ul-Quran', completedParahs: 14 },
    { id: 'maryam', name: 'Maryam Ahmed', course: 'Interactive Noorani Qaida', completedParahs: 1 },
    { id: 'bilal', name: 'Bilal Ahmed', course: '16-Line Tajweed & Tafseer', completedParahs: 24 },
  ]);

  assert.equal(comparison.length, 3);
  assert.equal(comparison[0].completedParahs, 14);
  assert.equal(comparison[0].remainingParahs, 16);
  assert.equal(comparison[2].completedParahs, 24);
  assert.equal(comparison[2].completionPercentage, 80);
});

test('buildStudentProgressPdfReportData generates full 30-Parah map completion statuses and dashboard metrics for PDF export', async () => {
  const { buildStudentProgressPdfReportData } = await import('./academyLogic');

  const report = buildStudentProgressPdfReportData({
    id: 'zaid',
    name: 'Zaid Ahmed',
    course: 'Structured Hifz-ul-Quran',
    tutor: 'Qari Abdullah Al-Makki',
    attendance: '99%',
    completedParahs: 14,
    inProgressParah: 15,
    scheduleCount: 3,
    diaryEntries: [
      {
        date: '18 Nov 2026',
        type: 'Sabaq (New)',
        portion: 'Surah Al-Hijr (Ayah 1–25)',
        grade: 'Mumtaz (A+)',
        note: 'Flawless Qalqalah & Madd execution.',
        selfReflectCompleted: true,
      },
    ],
    generatedAt: '28 Nov 2026',
  });

  assert.equal(report.fileName, 'Noorly_Student_Progress_Report_Zaid_Ahmed.pdf');
  assert.equal(report.reportId, 'NGA-PROG-2026-ZAID');
  assert.equal(report.completedParahs, 14);
  assert.equal(report.inProgressParah, 15);
  assert.equal(report.remainingParahs, 16);
  assert.equal(report.completionPercentage, 47);
  assert.equal(report.parahMapStatuses.length, 30);
  assert.equal(report.parahMapStatuses[0].status, 'Completed');
  assert.equal(report.parahMapStatuses[13].status, 'Completed');
  assert.equal(report.parahMapStatuses[14].status, 'In Progress');
  assert.equal(report.parahMapStatuses[15].status, 'Upcoming');
  assert.equal(report.parahMapStatuses[29].status, 'Upcoming');
  assert.equal(report.completedJuzList.length, 14);
  assert.equal(report.upcomingJuzList.length, 15);
  assert.equal(report.parahTimeline.length, 6);
  assert.equal(report.lessonFrequency.length, 4);
});

test('computeStudentMilestones and applyStudentMilestoneAction unlock Rising Star, Consistent Hifz, Tajweed Master, and Half-Quran Guardian badges', async () => {
  const { computeStudentMilestones, applyStudentMilestoneAction } = await import('./academyLogic');

  const initialMaryam = {
    id: 'maryam',
    name: 'Maryam Ahmed',
    course: 'Interactive Noorani Qaida',
    tutor: 'Ustadha Fatima Zahra',
    completedParahs: 1,
    inProgressParah: 2,
    consecutiveLessonDays: 9,
    newlyMasteredJuzCount: 1,
    extraTajweedDrills: 0,
    diary: [
      {
        date: '18 Nov 2026',
        type: 'Qaida Lesson',
        portion: 'Lesson 12',
        grade: 'Mumtaz (A+)',
        note: 'Good throat letters',
        selfReflectCompleted: false,
      },
      {
        date: '16 Nov 2026',
        type: 'Oral Surah',
        portion: 'Surah Al-Kawthar',
        grade: 'Mumtaz (A+)',
        note: 'Memorized',
        selfReflectCompleted: true,
      },
    ],
  };

  const maryamInitialMilestones = computeStudentMilestones({
    ...initialMaryam,
    diaryEntries: initialMaryam.diary,
  });

  const risingStar = maryamInitialMilestones.badges.find((b) => b.id === 'rising-star');
  const consistentHifzBefore = maryamInitialMilestones.badges.find((b) => b.id === 'consistent-hifz');
  const tajweedMasterBefore = maryamInitialMilestones.badges.find((b) => b.id === 'tajweed-master');
  const juzVoyagerBefore = maryamInitialMilestones.badges.find((b) => b.id === 'new-juz-master');

  assert.equal(risingStar?.title, 'Rising Star');
  assert.equal(risingStar?.earned, true);
  assert.equal(consistentHifzBefore?.title, 'Consistent Hifz');
  assert.equal(consistentHifzBefore?.earned, false);
  assert.equal(consistentHifzBefore?.currentValue, 9);
  assert.equal(tajweedMasterBefore?.title, 'Tajweed Master');
  assert.equal(tajweedMasterBefore?.earned, false);
  assert.equal(juzVoyagerBefore?.earned, false);

  // 1. Completing 10th consecutive day unlocks 'Consistent Hifz'
  const streakStep = applyStudentMilestoneAction(initialMaryam, 'log_consecutive_day');
  assert.equal(streakStep.afterSummary.consecutiveLessonDays, 10);
  assert.ok(streakStep.newlyUnlockedBadges.some((b) => b.title === 'Consistent Hifz'));

  // 2. Completing a Tajweed drill unlocks 'Tajweed Master' and 'Reflective Scholar'
  const tajweedStep = applyStudentMilestoneAction(streakStep.updatedStudent, 'complete_tajweed_drill');
  assert.ok(tajweedStep.newlyUnlockedBadges.some((b) => b.title === 'Tajweed Master'));

  // 3. Mastering a new Juz unlocks 'Juz Voyager'
  const juzStep = applyStudentMilestoneAction(tajweedStep.updatedStudent, 'master_new_juz');
  assert.equal(juzStep.updatedStudent.completedParahs, 2);
  assert.ok(juzStep.newlyUnlockedBadges.some((b) => b.id === 'new-juz-master'));

  // 4. Mastering 15th Juz for Zaid unlocks 'Half-Quran Guardian'
  const zaidStep = applyStudentMilestoneAction(
    {
      id: 'zaid',
      name: 'Zaid Ahmed',
      completedParahs: 14,
      inProgressParah: 15,
      consecutiveLessonDays: 12,
    },
    'master_new_juz'
  );
  assert.equal(zaidStep.updatedStudent.completedParahs, 15);
  assert.ok(zaidStep.newlyUnlockedBadges.some((b) => b.id === 'half-quran-hafiz'));
});

test('evaluatePrePrayerNotificationState calculates 15-minute pre-Waqt alert time and triggers based on location and toggle state', async () => {
  const {
    parsePrayerTimeStrToSeconds,
    formatSecondsTo12HourTime,
    resolveNearestCityForCoordinates,
    evaluatePrePrayerNotificationState,
  } = await import('./academyLogic');

  // Islamabad Dhuhr is at 11:58 AM -> 15 minutes before is 11:43 AM
  const dhuhrSecs = parsePrayerTimeStrToSeconds('11:58 AM');
  const alert15mBeforeSecs = dhuhrSecs - 15 * 60;
  assert.equal(formatSecondsTo12HourTime(alert15mBeforeSecs), '11:43 AM');

  // 1. Before the 15-minute window (e.g., 11:30 AM -> 28 minutes before Dhuhr)
  const beforeWindow = evaluatePrePrayerNotificationState({
    city: 'Islamabad',
    fiqh: 'hanafi',
    nowSeconds: parsePrayerTimeStrToSeconds('11:30 AM'),
    enabled: true,
    leadTimeMinutes: 15,
    dateKey: '2026-11-28',
  });
  assert.equal(beforeWindow.nextWaqtName, 'Dhuhr');
  assert.equal(beforeWindow.nextWaqtTimeStr, '11:58 AM');
  assert.equal(beforeWindow.alertTriggerTimeStr, '11:43 AM');
  assert.equal(beforeWindow.isWithinPreAlertWindow, false);
  assert.equal(beforeWindow.shouldTriggerNotification, false);

  // 2. Exactly 15 minutes before Dhuhr (11:43 AM) with notifications enabled
  const insideWindowEnabled = evaluatePrePrayerNotificationState({
    city: 'Islamabad',
    fiqh: 'hanafi',
    nowSeconds: alert15mBeforeSecs,
    enabled: true,
    leadTimeMinutes: 15,
    dateKey: '2026-11-28',
  });
  assert.equal(insideWindowEnabled.isWithinPreAlertWindow, true);
  assert.equal(insideWindowEnabled.minutesUntilNextWaqt, 15);
  assert.equal(insideWindowEnabled.shouldTriggerNotification, true);
  assert.ok(insideWindowEnabled.notificationTitle.includes('Dhuhr'));
  assert.ok(insideWindowEnabled.notificationBody.includes('Islamabad, Pakistan'));

  // 3. Deduplication: once notified for this Waqt key, should not re-trigger
  const alreadyNotified = evaluatePrePrayerNotificationState({
    city: 'Islamabad',
    fiqh: 'hanafi',
    nowSeconds: alert15mBeforeSecs + 60,
    enabled: true,
    leadTimeMinutes: 15,
    lastNotifiedKey: insideWindowEnabled.notificationKey,
    dateKey: '2026-11-28',
  });
  assert.equal(alreadyNotified.isWithinPreAlertWindow, true);
  assert.equal(alreadyNotified.shouldTriggerNotification, false);

  // 4. Toggled OFF inside the 15-minute window -> does not trigger
  const insideWindowDisabled = evaluatePrePrayerNotificationState({
    city: 'Islamabad',
    fiqh: 'hanafi',
    nowSeconds: alert15mBeforeSecs,
    enabled: false,
    leadTimeMinutes: 15,
    dateKey: '2026-11-28',
  });
  assert.equal(insideWindowDisabled.isWithinPreAlertWindow, true);
  assert.equal(insideWindowDisabled.shouldTriggerNotification, false);

  // 5. GPS Coordinates near London (51.50, -0.12) resolve to London prayer schedule
  const nearestLondon = resolveNearestCityForCoordinates(51.5074, -0.1278);
  assert.equal(nearestLondon.cityKey, 'London');

  // London Maghrib is 04:14 PM -> 15m before is 03:59 PM
  const londonGpsEval = evaluatePrePrayerNotificationState({
    city: 'Islamabad',
    fiqh: 'hanafi',
    gpsLocked: true,
    lat: 51.5074,
    lng: -0.1278,
    nowSeconds: parsePrayerTimeStrToSeconds('03:59 PM'),
    enabled: true,
    leadTimeMinutes: 15,
    dateKey: '2026-11-28',
  });
  assert.equal(londonGpsEval.cityKey, 'London');
  assert.equal(londonGpsEval.nextWaqtName, 'Maghrib');
  assert.equal(londonGpsEval.nextWaqtTimeStr, '04:14 PM');
  assert.equal(londonGpsEval.alertTriggerTimeStr, '03:59 PM');
  assert.equal(londonGpsEval.shouldTriggerNotification, true);
});

test('buildPrayerJuzCorrelationAnalytics computes prayer frequency patterns alongside Juz completion and learning speed correlation', async () => {
  const { buildPrayerJuzCorrelationAnalytics } = await import('./academyLogic');

  const baseCorr = buildPrayerJuzCorrelationAnalytics({
    completedParahs: 14,
    inProgressParah: 15,
    scheduleCount: 3,
    extraLoggedLessons: 0,
    extraLoggedPrayers: 0,
  });

  assert.equal(baseCorr.correlationTimeline.length, 6);
  assert.equal(baseCorr.waqtPatterns.length, 5);
  assert.equal(baseCorr.maxWeeklyPrayers, 35);
  assert.ok(baseCorr.currentWeeklyPrayers >= 25 && baseCorr.currentWeeklyPrayers <= 35);
  assert.ok(baseCorr.averagePrayerConsistencyPct >= 75 && baseCorr.averagePrayerConsistencyPct <= 100);
  assert.ok(baseCorr.correlationCoefficient > 0.75);
  assert.equal(baseCorr.correlationStrengthLabel, 'Strong Positive Correlation');
  assert.equal(
    baseCorr.correlationTimeline[baseCorr.correlationTimeline.length - 1].completedParahs,
    14
  );

  const boostedCorr = buildPrayerJuzCorrelationAnalytics({
    completedParahs: 14,
    inProgressParah: 15,
    scheduleCount: 3,
    extraLoggedLessons: 1,
    extraLoggedPrayers: 3,
  });

  assert.ok(boostedCorr.currentWeeklyPrayers > baseCorr.currentWeeklyPrayers);
  assert.ok(
    boostedCorr.currentLearningSpeedPagesPerWeek > baseCorr.currentLearningSpeedPagesPerWeek
  );
});

test('evaluateAdhanAudioSetting and evaluatePrePrayerNotificationState enable or mute Adhan notification sounds for prayer time alerts', async () => {
  const {
    parsePrayerTimeStrToSeconds,
    evaluateAdhanAudioSetting,
    evaluatePrePrayerNotificationState,
  } = await import('./academyLogic');

  const enabledAudio = evaluateAdhanAudioSetting({
    notificationsEnabled: true,
    adhanSoundEnabled: true,
    isAlertTriggered: true,
  });
  assert.equal(enabledAudio.shouldPlayAdhanAudio, true);
  assert.equal(enabledAudio.statusBadgeText, 'Adhan Sound: Enabled');
  assert.equal(enabledAudio.toggleButtonLabel, 'Adhan Sound: On');
  assert.equal(enabledAudio.alertAudioLabel, 'Adhan Audio Played');

  const mutedAudio = evaluateAdhanAudioSetting({
    notificationsEnabled: true,
    adhanSoundEnabled: false,
    isAlertTriggered: true,
  });
  assert.equal(mutedAudio.shouldPlayAdhanAudio, false);
  assert.equal(mutedAudio.statusBadgeText, 'Adhan Sound: Muted');
  assert.equal(mutedAudio.toggleButtonLabel, 'Adhan Sound: Off');
  assert.equal(mutedAudio.alertAudioLabel, 'Silent Alert (Adhan Muted)');

  // Verify pre-prayer evaluation at 15m before Dhuhr in Islamabad (11:43 AM)
  const alert15mSecs = parsePrayerTimeStrToSeconds('11:43 AM');

  const stateWithAdhanOn = evaluatePrePrayerNotificationState({
    city: 'Islamabad',
    fiqh: 'hanafi',
    nowSeconds: alert15mSecs,
    enabled: true,
    adhanSoundEnabled: true,
    leadTimeMinutes: 15,
    dateKey: '2026-11-28',
  });
  assert.equal(stateWithAdhanOn.shouldTriggerNotification, true);
  assert.equal(stateWithAdhanOn.adhanSoundEnabled, true);
  assert.equal(stateWithAdhanOn.shouldPlayAdhanAudio, true);
  assert.equal(stateWithAdhanOn.adhanAudioStatusLabel, 'Adhan Sound: Enabled');

  const stateWithAdhanMuted = evaluatePrePrayerNotificationState({
    city: 'Islamabad',
    fiqh: 'hanafi',
    nowSeconds: alert15mSecs,
    enabled: true,
    adhanSoundEnabled: false,
    leadTimeMinutes: 15,
    dateKey: '2026-11-28',
  });
  assert.equal(stateWithAdhanMuted.shouldTriggerNotification, true);
  assert.equal(stateWithAdhanMuted.adhanSoundEnabled, false);
  assert.equal(stateWithAdhanMuted.shouldPlayAdhanAudio, false);
  assert.equal(stateWithAdhanMuted.adhanAudioStatusLabel, 'Adhan Sound: Muted');
});

test('WorshipPrayerNotificationCenter.ts calculates 15-minute pre-prayer alert time and triggers browser Notification API when prayer time is close', async () => {
  const {
    calculate15MinutePrePrayerAlert,
    evaluatePrePrayerNotificationState,
    triggerBrowserPrePrayerNotification,
  } = await import('../components/WorshipPrayerNotificationCenter.ts');
  const { parsePrayerTimeStrToSeconds } = await import('./academyLogic');

  // Asr at 03:48 PM -> 15-minute pre-prayer alert time is 03:33 PM
  const beforeAsrWindow = calculate15MinutePrePrayerAlert({
    waqtName: 'Asr',
    waqtArabic: 'العصر',
    waqtTimeStr: '03:48 PM',
    nowSeconds: parsePrayerTimeStrToSeconds('03:20 PM'),
    leadTimeMinutes: 15,
  });
  assert.equal(beforeAsrWindow.alertTriggerTimeStr, '03:33 PM');
  assert.equal(beforeAsrWindow.isWithin15MinWindow, false);
  assert.equal(beforeAsrWindow.minutesUntilWaqt, 28);

  const insideAsrWindow = calculate15MinutePrePrayerAlert({
    waqtName: 'Asr',
    waqtArabic: 'العصر',
    waqtTimeStr: '03:48 PM',
    nowSeconds: parsePrayerTimeStrToSeconds('03:33 PM'),
    leadTimeMinutes: 15,
  });
  assert.equal(insideAsrWindow.alertTriggerTimeStr, '03:33 PM');
  assert.equal(insideAsrWindow.isWithin15MinWindow, true);
  assert.equal(insideAsrWindow.minutesUntilWaqt, 15);

  // Mock browser window & Notification API to verify triggerBrowserPrePrayerNotification
  const dispatchedBrowserNotifications: Array<{ title: string; options: unknown }> = [];
  const prevWindow = (globalThis as unknown as { window?: unknown }).window;

  class MockNotification {
    static permission: 'granted' | 'denied' | 'default' = 'granted';
    constructor(title: string, options?: unknown) {
      dispatchedBrowserNotifications.push({ title, options });
    }
  }

  (globalThis as unknown as { window: unknown }).window = {
    Notification: MockNotification,
    dispatchEvent: () => true,
  };

  try {
    const evalState = evaluatePrePrayerNotificationState({
      city: 'Islamabad',
      fiqh: 'hanafi',
      nowSeconds: parsePrayerTimeStrToSeconds('03:33 PM'),
      enabled: true,
      adhanSoundEnabled: true,
      leadTimeMinutes: 15,
      dateKey: '2026-11-29',
    });

    const record = triggerBrowserPrePrayerNotification({
      evalState,
      adhanSoundEnabled: true,
      isManualPreview: false,
    });

    assert.equal(dispatchedBrowserNotifications.length, 1);
    assert.ok(dispatchedBrowserNotifications[0].title.includes('Asr'));
    assert.equal(record.deliveryChannel, 'Browser + In-App Alert');
    assert.equal(record.alertTriggerTimeStr, '03:33 PM');
    assert.equal(record.adhanSoundPlayed, true);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as unknown as { window?: unknown }).window;
    } else {
      (globalThis as unknown as { window?: unknown }).window = prevWindow;
    }
  }
});

test('WorshipPrayerNotificationCenter.ts validates, stores, selects, and plays custom Adhan audio files when prayer notifications trigger', async () => {
  const {
    validateCustomAdhanAudioFile,
    storeCustomAdhanAudioSelection,
    selectAdhanAudioPreset,
    clearCustomAdhanAudio,
    resolveActiveAdhanAudioSource,
    evaluatePrePrayerNotificationState,
    triggerBrowserPrePrayerNotification,
  } = await import('../components/WorshipPrayerNotificationCenter.ts');
  const { parsePrayerTimeStrToSeconds } = await import('./academyLogic');

  // 1. Validate audio file extensions & MIME types
  assert.equal(
    validateCustomAdhanAudioFile({ name: 'My_Fajr_Adhan.mp3', type: 'audio/mpeg', size: 512000 }).valid,
    true
  );
  assert.equal(
    validateCustomAdhanAudioFile({ name: 'document.pdf', type: 'application/pdf', size: 1024 }).valid,
    false
  );

  // 2. Store a custom Adhan audio file and verify it becomes the active audio source
  const customDataUrl = 'data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA';
  const storedPrefs = storeCustomAdhanAudioSelection({
    fileName: 'My_Fajr_Adhan.mp3',
    dataUrl: customDataUrl,
    mimeType: 'audio/mpeg',
  });

  assert.equal(storedPrefs.selectedAdhanPresetId, 'custom');
  assert.equal(storedPrefs.customAdhanFileName, 'My_Fajr_Adhan.mp3');
  assert.equal(storedPrefs.customAdhanDataUrl, customDataUrl);

  const activeCustomSource = resolveActiveAdhanAudioSource(storedPrefs);
  assert.equal(activeCustomSource.sourceType, 'custom');
  assert.equal(activeCustomSource.fileName, 'My_Fajr_Adhan.mp3');
  assert.equal(activeCustomSource.audioUrl, customDataUrl);
  assert.ok(activeCustomSource.label.includes('My_Fajr_Adhan.mp3'));

  // 3. Triggering a pre-prayer notification plays the stored custom Adhan audio URL
  const playedAudioUrls: string[] = [];
  const prevWindow = (globalThis as unknown as { window?: unknown }).window;

  class MockNotification {
    static permission: 'granted' | 'denied' | 'default' = 'granted';
  }
  class MockAudio {
    src: string;
    currentTime = 0;
    constructor(src: string) {
      this.src = src;
    }
    play() {
      playedAudioUrls.push(this.src);
      return Promise.resolve();
    }
    pause() {}
  }

  (globalThis as unknown as { window: unknown }).window = {
    Notification: MockNotification,
    Audio: MockAudio,
    APP_STATE: {},
    dispatchEvent: () => true,
  };

  try {
    const evalState = evaluatePrePrayerNotificationState({
      city: 'Islamabad',
      fiqh: 'hanafi',
      nowSeconds: parsePrayerTimeStrToSeconds('05:03 AM'),
      enabled: true,
      adhanSoundEnabled: true,
      leadTimeMinutes: 15,
      dateKey: '2026-11-29',
    });

    const record = triggerBrowserPrePrayerNotification({
      evalState,
      adhanSoundEnabled: true,
      prefsOverride: storedPrefs,
    });

    assert.equal(playedAudioUrls.length, 1);
    assert.equal(playedAudioUrls[0], customDataUrl);
    assert.equal(record.adhanSoundPlayed, true);
    assert.equal(record.adhanAudioSourceUrl, customDataUrl);
    assert.ok(record.adhanAudioLabel.includes('My_Fajr_Adhan.mp3'));

    // 4. Switching preset and clearing custom file reverts to default preset
    const madinahPrefs = selectAdhanAudioPreset('madinah-nabawi');
    assert.equal(resolveActiveAdhanAudioSource(madinahPrefs).presetId, 'madinah-nabawi');

    const clearedPrefs = clearCustomAdhanAudio();
    assert.equal(clearedPrefs.customAdhanFileName, null);
    assert.equal(resolveActiveAdhanAudioSource(clearedPrefs).presetId, 'makkah-default');
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as unknown as { window?: unknown }).window;
    } else {
      (globalThis as unknown as { window?: unknown }).window = prevWindow;
    }
  }
});

test('triggerFiveSecondAdhanTestNotification triggers a 5-second Adhan preview and automatically stops playback after duration expires', async () => {
  const {
    TEST_NOTIFICATION_PREVIEW_DURATION_MS,
    TEST_NOTIFICATION_PREVIEW_DURATION_SECONDS,
    storeCustomAdhanAudioSelection,
    triggerFiveSecondAdhanTestNotification,
  } = await import('../components/WorshipPrayerNotificationCenter.ts');

  assert.equal(TEST_NOTIFICATION_PREVIEW_DURATION_MS, 5000);
  assert.equal(TEST_NOTIFICATION_PREVIEW_DURATION_SECONDS, 5);

  const customDataUrl = 'data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA';
  const storedPrefs = storeCustomAdhanAudioSelection({
    fileName: 'Test_5s_Adhan_Preview.mp3',
    dataUrl: customDataUrl,
    mimeType: 'audio/mpeg',
  });

  const playedAudioUrls: string[] = [];
  let pauseCalledCount = 0;
  let completedCallbackFired = false;
  const prevWindow = (globalThis as unknown as { window?: unknown }).window;

  class MockNotification {
    static permission: 'granted' | 'denied' | 'default' = 'granted';
  }
  class MockAudio {
    src: string;
    currentTime = 0;
    constructor(src: string) {
      this.src = src;
    }
    play() {
      playedAudioUrls.push(this.src);
      return Promise.resolve();
    }
    pause() {
      pauseCalledCount += 1;
    }
  }

  (globalThis as unknown as { window: unknown }).window = {
    Notification: MockNotification,
    Audio: MockAudio,
    APP_STATE: {},
    dispatchEvent: () => true,
  };

  try {
    // Use a fast 30ms timeout in the unit test while verifying default metadata and auto-stop behavior
    const defaultDurationResult = triggerFiveSecondAdhanTestNotification({
      prefsOverride: storedPrefs,
    });
    assert.equal(defaultDurationResult.previewDurationMs, 5000);
    assert.equal(defaultDurationResult.previewDurationSeconds, 5);
    assert.equal(defaultDurationResult.adhanSoundPlayed, true);
    assert.ok(defaultDurationResult.adhanAudioLabel.includes('Test_5s_Adhan_Preview.mp3'));
    assert.ok(defaultDurationResult.adhanAudioLabel.includes('5s Preview'));

    // Now test the automatic stop callback after preview duration expires
    await new Promise<void>((resolve) => {
      triggerFiveSecondAdhanTestNotification({
        prefsOverride: storedPrefs,
        durationMs: 30,
        onPreviewComplete: () => {
          completedCallbackFired = true;
          resolve();
        },
      });
    });

    assert.equal(completedCallbackFired, true);
    assert.ok(playedAudioUrls.includes(customDataUrl));
    assert.ok(pauseCalledCount >= 1);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as unknown as { window?: unknown }).window;
    } else {
      (globalThis as unknown as { window?: unknown }).window = prevWindow;
    }
  }
});

test('setPrePrayerLeadTimeMinutes customizes pre-prayer notification timing and persists user preference in localStorage', async () => {
  const {
    PRE_PRAYER_LEAD_TIME_OPTIONS,
    PRE_PRAYER_LEAD_TIME_STORAGE_KEY,
    STORAGE_KEY,
    calculatePrePrayerAlert,
    evaluatePrePrayerNotificationState,
    loadNotificationPrefs,
    setPrePrayerLeadTimeMinutes,
  } = await import('../components/WorshipPrayerNotificationCenter.ts');
  const { parsePrayerTimeStrToSeconds } = await import('./academyLogic');

  assert.ok(PRE_PRAYER_LEAD_TIME_OPTIONS.some((o) => o.minutes === 5));
  assert.ok(PRE_PRAYER_LEAD_TIME_OPTIONS.some((o) => o.minutes === 10));
  assert.ok(PRE_PRAYER_LEAD_TIME_OPTIONS.some((o) => o.minutes === 15));
  assert.ok(PRE_PRAYER_LEAD_TIME_OPTIONS.some((o) => o.minutes === 30));
  assert.ok(PRE_PRAYER_LEAD_TIME_OPTIONS.some((o) => o.minutes === 60));

  const mockStorage = new Map<string, string>();
  const prevLocalStorage = (globalThis as unknown as { localStorage?: unknown }).localStorage;

  (globalThis as unknown as { localStorage: unknown }).localStorage = {
    getItem: (key: string) => (mockStorage.has(key) ? mockStorage.get(key)! : null),
    setItem: (key: string, val: string) => {
      mockStorage.set(key, String(val));
    },
    removeItem: (key: string) => {
      mockStorage.delete(key);
    },
  };

  try {
    // 1. Update timing preference to 30 minutes before Waqt
    const updated30 = setPrePrayerLeadTimeMinutes(30);
    assert.equal(updated30.leadTimeMinutes, 30);
    assert.equal(mockStorage.get(PRE_PRAYER_LEAD_TIME_STORAGE_KEY), '30');

    const storedJson = JSON.parse(mockStorage.get(STORAGE_KEY) || '{}');
    assert.equal(storedJson.leadTimeMinutes, 30);

    // 2. Reload preferences from localStorage and verify 30 minutes is restored
    const reloaded = loadNotificationPrefs();
    assert.equal(reloaded.leadTimeMinutes, 30);

    // 3. Verify calculatePrePrayerAlert uses the saved 30-minute lead time when leadTimeMinutes is omitted
    const fajr30Alert = calculatePrePrayerAlert({
      waqtName: 'Fajr',
      waqtArabic: 'الفجر',
      waqtTimeStr: '05:18 AM',
      nowSeconds: parsePrayerTimeStrToSeconds('04:50 AM'),
    });
    assert.equal(fajr30Alert.leadTimeMinutes, 30);
    assert.equal(fajr30Alert.alertTriggerTimeStr, '04:48 AM');
    assert.equal(fajr30Alert.isWithin15MinWindow, true);

    // 4. Verify evaluatePrePrayerNotificationState computes 30-minute schedule alerts
    const eval30 = evaluatePrePrayerNotificationState({
      city: 'Islamabad',
      fiqh: 'hanafi',
      nowSeconds: parsePrayerTimeStrToSeconds('04:50 AM'),
      enabled: true,
      leadTimeMinutes: reloaded.leadTimeMinutes,
    });
    assert.equal(eval30.leadTimeMinutes, 30);
    assert.equal(eval30.alertTriggerTimeStr, '04:48 AM');
    assert.ok(eval30.notificationBody.includes('30-minute pre-Waqt reminder'));

    // Reset back to default 15 minutes
    const reset15 = setPrePrayerLeadTimeMinutes(15);
    assert.equal(reset15.leadTimeMinutes, 15);
  } finally {
    if (prevLocalStorage === undefined) {
      delete (globalThis as unknown as { localStorage?: unknown }).localStorage;
    } else {
      (globalThis as unknown as { localStorage?: unknown }).localStorage = prevLocalStorage;
    }
  }
});

test('getDailyHadithAndAyah, mergeLiveAyahApiData, and buildDailyInspirationSocialSharePayload resolve daily Hadith & Ayah and build social media share URLs', async () => {
  const {
    DAILY_HADITH_AND_AYAH_COLLECTION,
    getDailyHadithAndAyah,
    mergeLiveAyahApiData,
    buildDailyInspirationSocialSharePayload,
  } = await import('./academyLogic');

  assert.equal(DAILY_HADITH_AND_AYAH_COLLECTION.length, 7);

  const day0 = getDailyHadithAndAyah(0, 0);
  const day1 = getDailyHadithAndAyah(0, 1);
  assert.notEqual(day0.id, day1.id);
  assert.ok(day0.ayah.arabicText.length > 5);
  assert.ok(day0.hadith.arabicText.length > 5);
  assert.equal(day0.sourceMode, 'curated-verified');

  // Verify live API data merge
  const merged = mergeLiveAyahApiData(day0, [
    {
      edition: { identifier: 'quran-uthmani' },
      text: 'أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ',
    },
    {
      edition: { identifier: 'en.sahih' },
      text: 'Unquestionably, by the remembrance of Allah hearts are assured.',
    },
  ]);
  assert.equal(merged.sourceMode, 'live-api-synced');
  assert.equal(
    merged.ayah.englishTranslation,
    'Unquestionably, by the remembrance of Allah hearts are assured.'
  );

  // Verify social media sharing payload for both, ayah-only, and hadith-only
  const shareBoth = buildDailyInspirationSocialSharePayload({
    entry: merged,
    scope: 'both',
    lang: 'bilingual',
    appUrl: 'https://noorly.academy',
  });
  assert.ok(shareBoth.shareText.includes(merged.ayah.reference));
  assert.ok(shareBoth.shareText.includes(merged.hadith.reference));
  assert.ok(shareBoth.whatsappUrl.startsWith('https://wa.me/?text='));
  assert.ok(shareBoth.twitterUrl.startsWith('https://twitter.com/intent/tweet?text='));
  assert.ok(shareBoth.facebookUrl.startsWith('https://www.facebook.com/sharer/sharer.php?'));
  assert.ok(shareBoth.telegramUrl.startsWith('https://t.me/share/url?'));

  const shareHadithOnly = buildDailyInspirationSocialSharePayload({
    entry: merged,
    scope: 'hadith',
    lang: 'en',
  });
  assert.ok(shareHadithOnly.shareText.includes(merged.hadith.reference));
  assert.ok(!shareHadithOnly.shareText.includes(merged.ayah.reference));
});

test('Admin Audit Logs helpers create, append, chronologically sort, filter by category/query, and export CSV', async () => {
  const {
    DEFAULT_ADMIN_AUDIT_LOGS,
    appendAdminAuditLog,
    filterAndSortAdminAuditLogs,
    exportAdminAuditLogsToCsv,
  } = await import('./academyLogic');

  assert.ok(DEFAULT_ADMIN_AUDIT_LOGS.length >= 7);

  // 1. Append student registration, fee update, and leave approval actions
  let logs = [...DEFAULT_ADMIN_AUDIT_LOGS];
  logs = appendAdminAuditLog(logs, {
    id: 'AUD-2026-2001',
    timestamp: '2026-11-29T05:00:00.000Z',
    category: 'student_registration',
    actionTitle: 'New Student Registered in Directory',
    targetEntity: 'STU-777 · Bilal Siddiqui',
    details: 'Registered in Structured Hifz-ul-Quran ($65/mo · Canada EST).',
  });
  logs = appendAdminAuditLog(logs, {
    id: 'AUD-2026-2002',
    timestamp: '2026-11-29T05:10:00.000Z',
    category: 'fee_update',
    actionTitle: 'Global Promotional Discount Activated',
    targetEntity: 'Global Pricing Engine · 20% OFF',
    details: 'Updated global academy discount from 0% to 20% OFF across all courses.',
  });
  logs = appendAdminAuditLog(logs, {
    id: 'AUD-2026-2003',
    timestamp: '2026-11-29T05:20:00.000Z',
    category: 'leave_approval',
    actionTitle: 'Faculty Leave Request Approved',
    targetEntity: 'Dr. Maryam Al-Azhari · 10 Dec 2026',
    details: 'Approved conference leave request with substitute tutor assigned.',
  });

  // 2. Verify newest-first chronological ordering
  const allResult = filterAndSortAdminAuditLogs({ logs, category: 'all', sortOrder: 'newest' });
  assert.equal(allResult.filteredLogs[0].id, 'AUD-2026-2003');
  assert.equal(allResult.filteredLogs[1].id, 'AUD-2026-2002');
  assert.equal(allResult.filteredLogs[2].id, 'AUD-2026-2001');
  assert.equal(allResult.counts.total, DEFAULT_ADMIN_AUDIT_LOGS.length + 3);

  // 3. Verify category filtering (Fee Updates, Student Registration, Leave Approvals)
  const feeOnly = filterAndSortAdminAuditLogs({ logs, category: 'fee_update' });
  assert.ok(feeOnly.filteredLogs.every((l) => l.category === 'fee_update'));
  assert.equal(feeOnly.filteredLogs[0].id, 'AUD-2026-2002');

  const leaveOnly = filterAndSortAdminAuditLogs({ logs, category: 'leave_approval' });
  assert.ok(leaveOnly.filteredLogs.every((l) => l.category === 'leave_approval'));
  assert.equal(leaveOnly.filteredLogs[0].id, 'AUD-2026-2003');

  // 4. Verify search query filtering and oldest-first sorting
  const searchBilal = filterAndSortAdminAuditLogs({
    logs,
    category: 'all',
    searchQuery: 'Bilal Siddiqui',
  });
  assert.equal(searchBilal.filteredLogs.length, 1);
  assert.equal(searchBilal.filteredLogs[0].id, 'AUD-2026-2001');

  const oldestFirst = filterAndSortAdminAuditLogs({ logs, category: 'all', sortOrder: 'oldest' });
  assert.equal(oldestFirst.filteredLogs[oldestFirst.filteredLogs.length - 1].id, 'AUD-2026-2003');

  // 5. Verify CSV export contains headers and logged actions
  const csv = exportAdminAuditLogsToCsv(allResult.filteredLogs);
  assert.ok(csv.includes('"Audit ID","Timestamp","Category","Action","Target Entity"'));
  assert.ok(csv.includes('AUD-2026-2003'));
  assert.ok(csv.includes('Bilal Siddiqui'));
});

test('performStudentDailyCheckIn and evaluateStudentDailyAttendance update student check-in indicator and trigger Present status in admin student records', async () => {
  const {
    evaluateStudentDailyAttendance,
    performStudentDailyCheckIn,
    getTodayAttendanceDateKey,
  } = await import('./academyLogic');

  const testNow = new Date('2026-11-29T09:15:00');
  const todayKey = getTodayAttendanceDateKey(testNow);

  const siblings = [
    {
      id: 'zaid',
      name: 'Zaid Ahmed',
      course: 'Structured Hifz-ul-Quran',
      attendance: '99%',
      consecutiveLessonDays: 12,
    },
    {
      id: 'maryam',
      name: 'Maryam Ahmed',
      course: 'Interactive Noorani Qaida',
      attendance: '97%',
      consecutiveLessonDays: 9,
    },
  ];

  const adminRecords = [
    { id: 'STU-101', name: 'Zaid Ahmed', role: 'Student', track: 'Hifz-ul-Quran', amount: '$65/mo' },
    { id: 'STU-102', name: 'Maryam Ahmed', role: 'Student', track: 'Noorani Qaida', amount: '$45/mo' },
    { id: 'TUT-201', name: 'Qari Abdullah Al-Makki', role: 'Teacher', track: 'Senior Hifz', amount: '$920/mo' },
  ];

  // Before check-in, Zaid is Pending Check-In
  const beforeEval = evaluateStudentDailyAttendance(siblings[0], todayKey);
  assert.equal(beforeEval.isPresentToday, false);
  assert.equal(beforeEval.status, 'Pending Check-In');
  assert.equal(beforeEval.indicatorDotClass, 'amber');

  // Perform daily check-in for Zaid
  const result = performStudentDailyCheckIn({
    siblings,
    adminRecords,
    studentIdOrName: 'zaid',
    now: testNow,
  });

  assert.equal(result.status, 'Present');
  assert.equal(result.checkInDate, todayKey);
  assert.ok(result.checkedInStudent);
  assert.equal(result.checkedInStudent?.dailyAttendanceStatus, 'Present');
  assert.equal(result.checkedInStudent?.attendance, '100%');
  assert.equal(result.checkedInStudent?.consecutiveLessonDays, 13);

  // Verify after check-in evaluation for student visual indicator
  const afterEval = evaluateStudentDailyAttendance(result.checkedInStudent!, todayKey);
  assert.equal(afterEval.isPresentToday, true);
  assert.equal(afterEval.status, 'Present');
  assert.equal(afterEval.shortBadgeText, 'Present');
  assert.equal(afterEval.indicatorDotClass, 'emerald');
  assert.ok(afterEval.statusLabel.includes('Present Today'));

  // Verify admin student record for Zaid now has Present status while Maryam remains unchanged
  const zaidAdminRec = result.updatedAdminRecords.find((r) => r.id === 'STU-101');
  const maryamAdminRec = result.updatedAdminRecords.find((r) => r.id === 'STU-102');
  assert.equal(zaidAdminRec?.attendanceStatus, 'Present');
  assert.equal(zaidAdminRec?.lastCheckInDate, todayKey);
  assert.equal(maryamAdminRec?.attendanceStatus, undefined);
});

test('buildStudentDailyRecitationAndParahAnalytics computes daily recitation frequency and 30-Parah progress over time for StudentAnalyticsDashboard', async () => {
  const { buildStudentDailyRecitationAndParahAnalytics } = await import('./academyLogic');

  const base = buildStudentDailyRecitationAndParahAnalytics({
    id: 'zaid',
    name: 'Zaid Ahmed',
    course: 'Structured Hifz-ul-Quran',
    tutor: 'Qari Abdullah Al-Makki',
    completedParahs: 14,
    inProgressParah: 15,
    scheduleCount: 3,
    extraDailyRecitations: 0,
  });

  assert.equal(base.studentName, 'Zaid Ahmed');
  assert.equal(base.completedParahs, 14);
  assert.equal(base.inProgressParah, 15);
  assert.equal(base.remainingParahs, 16);
  assert.equal(base.completionPercentage, 47);
  assert.equal(base.dailyRecitation7d.length, 7);
  assert.equal(base.dailyRecitation14d.length, 14);
  assert.equal(base.parahProgressTimeline.length, 6);
  assert.equal(base.parahProgressTimeline[5].completedParahs, 14);
  assert.ok(base.totalRecitations7d > 0);

  // Logging an extra daily recitation and advancing 1 Parah updates both charts' data series
  const updated = buildStudentDailyRecitationAndParahAnalytics({
    id: 'zaid',
    name: 'Zaid Ahmed',
    course: 'Structured Hifz-ul-Quran',
    tutor: 'Qari Abdullah Al-Makki',
    completedParahs: 15,
    inProgressParah: 16,
    scheduleCount: 3,
    extraDailyRecitations: 2,
  });

  assert.equal(updated.completedParahs, 15);
  assert.equal(updated.completionPercentage, 50);
  assert.equal(updated.todayRecitationCount, base.todayRecitationCount + 2);
  assert.equal(updated.totalRecitations7d, base.totalRecitations7d + 2);
  assert.equal(updated.parahProgressTimeline[5].completedParahs, 15);
});

test('buildStudentDailyStreakSummary and incrementStudentDailyStreak track and advance daily consecutive learning streaks and milestone tiers', async () => {
  const { buildStudentDailyStreakSummary, incrementStudentDailyStreak } = await import(
    './academyLogic'
  );

  const initialStudent = {
    id: 'maryam',
    name: 'Maryam Ahmed',
    course: 'Interactive Noorani Qaida',
    tutor: 'Ustadha Fatima Zahra',
    completedParahs: 3,
    consecutiveLessonDays: 9,
  };

  const summary = buildStudentDailyStreakSummary(initialStudent);
  assert.equal(summary.studentName, 'Maryam Ahmed');
  assert.equal(summary.currentStreakDays, 9);
  assert.equal(summary.nextMilestoneTargetDays, 10);
  assert.equal(summary.daysToNextMilestone, 1);
  assert.equal(summary.activityTimeline14d.length, 14);
  assert.equal(summary.milestoneTiers.length, 6);

  // Incrementing streak by +1 day reaches 10 days and unlocks the '10-Day Consistent Hifz' tier
  const incremented = incrementStudentDailyStreak(initialStudent);
  assert.equal(incremented.afterSummary.currentStreakDays, 10);
  assert.equal(incremented.newlyUnlockedTiers.length, 1);
  assert.equal(incremented.newlyUnlockedTiers[0].targetDays, 10);
  assert.equal(incremented.afterSummary.currentTierTitle, '10-Day Consistent Hifz');
  assert.equal(incremented.afterSummary.nextMilestoneTargetDays, 14);
});

test('generateInstructorAttendanceQrPayload, parseAndValidateAttendanceQrCode, and performStudentQrAttendanceCheckIn verify QR codes and mark attendance', async () => {
  const {
    generateInstructorAttendanceQrPayload,
    parseAndValidateAttendanceQrCode,
    buildAttendanceQrSvgMatrix,
    performStudentQrAttendanceCheckIn,
  } = await import('./academyLogic');

  const fixedNow = new Date('2026-11-30T14:30:00Z');
  const qrSession = generateInstructorAttendanceQrPayload({
    instructorName: 'Qari Abdullah Al-Makki',
    courseName: 'Structured Hifz-ul-Quran',
    studentId: 'zaid',
    now: fixedNow,
    ttlMinutes: 45,
  });

  assert.equal(qrSession.prefix, 'NOORLY-ATTENDANCE-QR');
  assert.equal(qrSession.instructorName, 'Qari Abdullah Al-Makki');
  assert.ok(qrSession.rawPayload.startsWith('NOORLY-ATTENDANCE-QR::v1::'));

  const matrix = buildAttendanceQrSvgMatrix(qrSession.rawPayload, 21);
  assert.equal(matrix.length, 21);
  assert.equal(matrix[0].length, 21);
  assert.equal(matrix[0][0], true); // Top-left finder corner

  const validCheck = parseAndValidateAttendanceQrCode(qrSession.rawPayload, {
    now: fixedNow,
  });
  assert.equal(validCheck.valid, true);
  assert.equal(validCheck.session?.sessionId, qrSession.sessionId);

  // Tampered signature must fail
  const tamperedPayload = qrSession.rawPayload.replace(qrSession.signature, 'DEADBEEF');
  const tamperedCheck = parseAndValidateAttendanceQrCode(tamperedPayload, {
    now: fixedNow,
  });
  assert.equal(tamperedCheck.valid, false);

  // Expired session must fail
  const expiredCheck = parseAndValidateAttendanceQrCode(qrSession.rawPayload, {
    now: new Date(fixedNow.getTime() + 90 * 60 * 1000),
  });
  assert.equal(expiredCheck.valid, false);

  // Perform student QR attendance check-in
  const checkInRes = performStudentQrAttendanceCheckIn({
    qrPayload: qrSession.rawPayload,
    studentIdOrName: 'zaid',
    now: fixedNow,
    siblings: [
      {
        id: 'zaid',
        name: 'Zaid Ahmed',
        course: 'Structured Hifz-ul-Quran',
        tutor: 'Qari Abdullah Al-Makki',
        attendance: '98%',
      },
    ],
    adminRecords: [
      {
        id: 'STU-101',
        name: 'Zaid Ahmed',
        role: 'Student',
        track: 'Structured Hifz-ul-Quran',
        amount: '$65/mo',
      },
    ],
  });

  assert.equal(checkInRes.ok, true);
  if (checkInRes.ok) {
    assert.equal(checkInRes.receipt.status, 'Present');
    assert.equal(checkInRes.receipt.method, 'QR Code Scan');
    assert.equal(checkInRes.receipt.sessionId, qrSession.sessionId);
    assert.equal(checkInRes.updatedSiblings[0].dailyAttendanceStatus, 'Present');
    assert.equal(checkInRes.updatedSiblings[0].lastCheckInMethod, 'QR Code Scan');
    assert.equal(checkInRes.updatedAdminRecords[0].attendanceStatus, 'Present');
  }
});




