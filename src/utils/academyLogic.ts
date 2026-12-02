export type CurrencyCode = 'USD' | 'GBP' | 'EUR' | 'CAD' | 'AUD' | 'AED' | 'PKR';

export interface CurrencyRate {
  symbol: string;
  rate: number;
}

export const FX_RATES: Record<CurrencyCode, CurrencyRate> = {
  USD: { symbol: '$', rate: 1 },
  GBP: { symbol: '£', rate: 0.79 },
  EUR: { symbol: '€', rate: 0.92 },
  CAD: { symbol: 'CA$', rate: 1.38 },
  AUD: { symbol: 'A$', rate: 1.52 },
  AED: { symbol: 'د.إ', rate: 3.67 },
  PKR: { symbol: '₨', rate: 278 },
};

export interface TuitionCalculationInput {
  currency: CurrencyCode;
  days: number; // 2 | 3 | 5 | 6
  duration: number; // 30 | 45 | 60
  siblings: number; // 1..5
}

export interface TuitionCalculationResult {
  sessionsPerMonth: number;
  discountPct: number;
  perStudentLocal: number;
  grossLocal: number;
  discountLocal: number;
  netLocal: number;
  formattedPerStudent: string;
  formattedGross: string;
  formattedDiscount: string;
  formattedNet: string;
}

export function formatCurrencyAmount(amount: number, currency: CurrencyCode): string {
  const fx = FX_RATES[currency] || FX_RATES.USD;
  if (currency === 'PKR') {
    return `${fx.symbol}${Math.round(amount).toLocaleString('en-US')}`;
  }
  return `${fx.symbol}${amount.toFixed(2)}`;
}

export function calculateMonthlyTuition(input: TuitionCalculationInput): TuitionCalculationResult {
  const fx = FX_RATES[input.currency] || FX_RATES.USD;
  const baseDaysUSD: Record<number, number> = { 2: 32, 3: 45, 5: 68, 6: 78 };
  const durationMultiplier: Record<number, number> = { 30: 1, 45: 1.35, 60: 1.65 };

  const baseUSD = baseDaysUSD[input.days] || 45;
  const mult = durationMultiplier[input.duration] || 1;
  const siblings = Math.max(1, Math.min(10, Math.round(input.siblings || 1)));

  let discountPct = 0;
  if (siblings === 2) discountPct = 10;
  else if (siblings === 3) discountPct = 15;
  else if (siblings >= 4) discountPct = 20;

  const perStudentLocal = baseUSD * mult * fx.rate;
  const grossLocal = perStudentLocal * siblings;
  const discountLocal = grossLocal * (discountPct / 100);
  const netLocal = grossLocal - discountLocal;

  return {
    sessionsPerMonth: input.days * 4,
    discountPct,
    perStudentLocal,
    grossLocal,
    discountLocal,
    netLocal,
    formattedPerStudent: formatCurrencyAmount(perStudentLocal, input.currency),
    formattedGross: formatCurrencyAmount(grossLocal, input.currency),
    formattedDiscount: `-${formatCurrencyAmount(discountLocal, input.currency)}`,
    formattedNet: formatCurrencyAmount(netLocal, input.currency),
  };
}

// Exact WGS-84 Spherical Great-Circle Qibla Calculation to Holy Kaaba (21.422487° N, 39.826206° E)
export function calculateExactQibla(latitude: number, longitude: number): { bearing: number; distKm: number } {
  const kaabaLat = (21.422487 * Math.PI) / 180;
  const kaabaLng = (39.826206 * Math.PI) / 180;
  const userLat = (latitude * Math.PI) / 180;
  const userLng = (longitude * Math.PI) / 180;
  const dLng = kaabaLng - userLng;

  const y = Math.sin(dLng);
  const x = Math.cos(userLat) * Math.tan(kaabaLat) - Math.sin(userLat) * Math.cos(dLng);
  const bearing = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;

  const R = 6371.0088;
  const dLat = kaabaLat - userLat;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(userLat) * Math.cos(kaabaLat) * Math.sin(dLng / 2) ** 2;
  const distKm = Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));

  return {
    bearing: Number(bearing.toFixed(1)),
    distKm,
  };
}

export function getCompassDirectionLabel(deg: number): string {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const idx = Math.round((((deg % 360) + 360) % 360) / 22.5) % 16;
  return dirs[idx];
}

// Zero-Trust Security: Admin authentication is strictly verified via Firebase Auth UID & Firestore Security Rules.

export interface DiaryEntry {
  date: string;
  type: string;
  portion: string;
  grade: string;
  note: string;
  teacherFeedback?: string;
  selfReflectCompleted?: boolean;
  selfReflectNote?: string;
}

export function normalizeDiaryEntries(entries: DiaryEntry[], tutorName = 'Assigned Ustadh'): DiaryEntry[] {
  if (!Array.isArray(entries)) return [];
  return entries.map((entry) => ({
    ...entry,
    teacherFeedback:
      entry.teacherFeedback && entry.teacherFeedback.trim().length > 0
        ? entry.teacherFeedback.trim()
        : `${tutorName}: ${entry.note || 'Keep reviewing this portion with proper Tajweed and Makharij.'}`,
    selfReflectCompleted: Boolean(entry.selfReflectCompleted),
    selfReflectNote: entry.selfReflectNote ? entry.selfReflectNote.trim() : '',
  }));
}

export function toggleDiarySelfReflect(
  entries: DiaryEntry[],
  entryIndex: number,
  reflectionNote?: string
): DiaryEntry[] {
  return entries.map((entry, idx) => {
    if (idx !== entryIndex) return entry;
    const nextCompleted = !entry.selfReflectCompleted;
    const nextNote =
      reflectionNote !== undefined ? reflectionNote.trim() : entry.selfReflectNote || '';
    return {
      ...entry,
      selfReflectCompleted: nextCompleted,
      selfReflectNote: nextNote,
    };
  });
}

export function updateDiaryTeacherFeedback(
  entries: DiaryEntry[],
  entryIndex: number,
  feedbackText: string
): DiaryEntry[] {
  const cleaned = (feedbackText || '').trim();
  if (!cleaned) return entries;
  return entries.map((entry, idx) => {
    if (idx !== entryIndex) return entry;
    return {
      ...entry,
      teacherFeedback: cleaned,
    };
  });
}

export function getDiaryReflectionStats(entries: DiaryEntry[]): {
  total: number;
  completed: number;
  percentage: number;
} {
  const total = Array.isArray(entries) ? entries.length : 0;
  if (total === 0) return { total: 0, completed: 0, percentage: 0 };
  const completed = entries.filter((e) => Boolean(e.selfReflectCompleted)).length;
  const percentage = Math.round((completed / total) * 100);
  return { total, completed, percentage };
}

export interface ParahProgressPoint {
  month: string;
  completedParahs: number;
  targetParahs: number;
  completionRatePct: number;
  retentionScore: number;
  monthlyLessons: number;
}

export interface LessonFrequencyPoint {
  period: string;
  sabaqSessions: number;
  sabqiSessions: number;
  manzilSessions: number;
  totalSessions: number;
  targetSessions: number;
}

export interface StudentProgressAnalytics {
  completionPercentage: number;
  remainingParahs: number;
  estimatedMonthsToFinish: number;
  weeklySessionAverage: number;
  totalMonthSessions: number;
  parahTimeline: ParahProgressPoint[];
  lessonFrequency: LessonFrequencyPoint[];
}

export interface StudentComparisonPoint {
  studentId: string;
  studentName: string;
  shortName: string;
  course: string;
  completedParahs: number;
  remainingParahs: number;
  completionPercentage: number;
  weeklyLessonFrequency: number;
}

export function buildStudentProgressAnalytics(params: {
  completedParahs: number;
  inProgressParah: number;
  scheduleCount?: number;
  diaryEntries?: DiaryEntry[];
  extraLoggedLessons?: number;
}): StudentProgressAnalytics {
  const completed = Math.max(0, Math.min(30, Math.round(params.completedParahs || 0)));
  const remainingParahs = Math.max(0, 30 - completed);
  const completionPercentage = Math.round((completed / 30) * 100);
  const diaryLen = Array.isArray(params.diaryEntries) ? params.diaryEntries.length : 0;
  const scheduleBase = Math.max(1, params.scheduleCount || 3);
  const extraLessons = Math.max(0, Math.round(params.extraLoggedLessons || 0));

  const weeks = ['Week 1', 'Week 2', 'Week 3', 'Week 4'];
  const lessonFrequency: LessonFrequencyPoint[] = weeks.map((period, idx) => {
    const isCurrentWeek = idx === weeks.length - 1;
    const bonus = isCurrentWeek ? Math.min(4, diaryLen) : idx % 2;
    const sabaqSessions =
      scheduleBase + (idx % 2 === 0 ? 1 : 0) + (isCurrentWeek ? extraLessons : 0);
    const sabqiSessions = Math.max(1, scheduleBase - 1) + (idx >= 2 ? 1 : 0);
    const manzilSessions = Math.max(1, Math.floor(scheduleBase / 2)) + (bonus > 1 ? 1 : 0);
    const totalSessions = sabaqSessions + sabqiSessions + manzilSessions;
    const targetSessions = scheduleBase * 2 + 1;
    return {
      period,
      sabaqSessions,
      sabqiSessions,
      manzilSessions,
      totalSessions,
      targetSessions,
    };
  });

  const totalMonthSessions = lessonFrequency.reduce((acc, item) => acc + item.totalSessions, 0);
  const weeklySessionAverage = Number((totalMonthSessions / weeks.length).toFixed(1));

  const months = ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'];
  const parahTimeline: ParahProgressPoint[] = months.map((month, idx) => {
    const ratio = (idx + 1) / months.length;
    const milestone =
      idx === months.length - 1 ? completed : Math.max(0, Math.floor(completed * ratio));
    const target = Math.min(30, Math.max(1, Math.round((completed + 2) * ratio)));
    const completionRatePct = Math.round((milestone / 30) * 100);
    const retentionScore = Math.min(100, 92 + (idx % 3) * 2 + (completed > 10 ? 2 : 0));
    const monthlyLessons =
      idx === months.length - 1
        ? totalMonthSessions
        : Math.max(12, Math.round(totalMonthSessions * (0.78 + idx * 0.04)));
    return {
      month,
      completedParahs: milestone,
      targetParahs: target,
      completionRatePct,
      retentionScore,
      monthlyLessons,
    };
  });

  const monthlyPace = Math.max(1, Math.round(completed / 6) || 1);
  const estimatedMonthsToFinish =
    remainingParahs === 0 ? 0 : Math.ceil(remainingParahs / monthlyPace);

  return {
    completionPercentage,
    remainingParahs,
    estimatedMonthsToFinish,
    weeklySessionAverage,
    totalMonthSessions,
    parahTimeline,
    lessonFrequency,
  };
}

export function buildAllStudentsProgressComparison(
  students: Array<{
    id: string;
    name: string;
    course: string;
    completedParahs: number;
    inProgressParah?: number;
    schedule?: unknown[];
    diary?: DiaryEntry[];
    extraLoggedLessons?: number;
  }>
): StudentComparisonPoint[] {
  if (!Array.isArray(students)) return [];
  return students.map((stu) => {
    const stats = buildStudentProgressAnalytics({
      completedParahs: stu.completedParahs || 0,
      inProgressParah: stu.inProgressParah || (stu.completedParahs || 0) + 1,
      scheduleCount: Array.isArray(stu.schedule) ? stu.schedule.length : 3,
      diaryEntries: stu.diary || [],
      extraLoggedLessons: stu.extraLoggedLessons || 0,
    });
    return {
      studentId: stu.id,
      studentName: stu.name,
      shortName: (stu.name || 'Student').split(' ')[0],
      course: stu.course || 'Quran Track',
      completedParahs: Math.max(0, Math.min(30, Math.round(stu.completedParahs || 0))),
      remainingParahs: stats.remainingParahs,
      completionPercentage: stats.completionPercentage,
      weeklyLessonFrequency: stats.weeklySessionAverage,
    };
  });
}

export interface AssignedStudentRecord {
  id: string;
  name: string;
  course: string;
  tutor?: string;
  attendance: string;
  completedParahs: number;
  inProgressParah: number;
  daysSinceLastHw: number;
  lastHwDateLabel?: string;
}

export interface EnrichedAssignedStudent extends AssignedStudentRecord {
  isHomeworkOverdue: boolean;
  homeworkStatusLabel: string;
}

export interface TeacherPortalAnalytics {
  totalStudents: number;
  averageAttendancePct: number;
  totalCompletedParahs: number;
  averageCompletedParahs: number;
  overdueCount: number;
  onTrackCount: number;
  overdueStudents: EnrichedAssignedStudent[];
  enrichedStudents: EnrichedAssignedStudent[];
}

export function computeTeacherStudentsAnalytics(
  students: AssignedStudentRecord[],
  overdueThresholdDays = 3
): TeacherPortalAnalytics {
  const list = Array.isArray(students) ? students : [];
  if (list.length === 0) {
    return {
      totalStudents: 0,
      averageAttendancePct: 0,
      totalCompletedParahs: 0,
      averageCompletedParahs: 0,
      overdueCount: 0,
      onTrackCount: 0,
      overdueStudents: [],
      enrichedStudents: [],
    };
  }

  const enrichedStudents: EnrichedAssignedStudent[] = list.map((stu) => {
    const days = Math.max(0, Math.round(Number(stu.daysSinceLastHw ?? 0)));
    const isHomeworkOverdue = days > overdueThresholdDays;
    let homeworkStatusLabel = 'Submitted Today';
    if (days === 1) homeworkStatusLabel = '1 day ago (On Track)';
    else if (days > 1 && !isHomeworkOverdue) homeworkStatusLabel = `${days} days ago (On Track)`;
    else if (isHomeworkOverdue) homeworkStatusLabel = `Overdue (${days} days ago)`;

    return {
      ...stu,
      daysSinceLastHw: days,
      isHomeworkOverdue,
      homeworkStatusLabel,
    };
  });

  const overdueStudents = enrichedStudents.filter((s) => s.isHomeworkOverdue);
  const onTrackCount = enrichedStudents.length - overdueStudents.length;

  const totalAttendance = enrichedStudents.reduce((acc, s) => {
    const parsed = parseFloat(String(s.attendance || '0').replace('%', ''));
    return acc + (Number.isFinite(parsed) ? parsed : 95);
  }, 0);

  const totalCompletedParahs = enrichedStudents.reduce(
    (acc, s) => acc + Math.max(0, Number(s.completedParahs || 0)),
    0
  );

  return {
    totalStudents: enrichedStudents.length,
    averageAttendancePct: Number((totalAttendance / enrichedStudents.length).toFixed(1)),
    totalCompletedParahs,
    averageCompletedParahs: Number((totalCompletedParahs / enrichedStudents.length).toFixed(1)),
    overdueCount: overdueStudents.length,
    onTrackCount,
    overdueStudents,
    enrichedStudents,
  };
}

export interface QuickConnectWhatsAppInput {
  studentName: string;
  course: string;
  tutor: string;
  tutorPhone?: string;
  currentPortion?: string;
  userPhone?: string;
  customQuery?: string;
}

export interface QuickConnectWhatsAppResult {
  cleanTutorPhone: string;
  message: string;
  whatsappUrl: string;
}

const TUTOR_PHONE_DIRECTORY: Record<string, string> = {
  'Qari Abdullah Al-Makki': '923005550101',
  'Ustadha Fatima Zahra': '923005550102',
  'Qari Bilal Hassan': '923005550103',
};

export function buildTeacherWhatsAppQuickConnectUrl(
  input: QuickConnectWhatsAppInput
): QuickConnectWhatsAppResult {
  const defaultPhone = TUTOR_PHONE_DIRECTORY[input.tutor] || '923005550101';
  const rawTutorPhone = input.tutorPhone || defaultPhone;
  const cleanTutorPhone = rawTutorPhone.replace(/[^0-9]/g, '') || '923005550101';

  const studentName = (input.studentName || 'Student').trim();
  const course = (input.course || 'Quran Track').trim();
  const tutor = (input.tutor || 'Assigned Ustadh').trim();
  const portion = (input.currentPortion || '').trim();
  const userPhone = (input.userPhone || '').trim();
  const customQuery = (
    input.customQuery ||
    "I have a quick question regarding my current lesson and upcoming class schedule."
  ).trim();

  const lines = [
    `Assalamu Alaikum ${tutor},`,
    `This is ${studentName} from Noorly Global Quran Academy (${course}${portion ? ` • ${portion}` : ''}).`,
  ];
  if (userPhone) {
    lines.push(`My Contact Phone: ${userPhone}`);
  }
  lines.push(`Query: ${customQuery}`);

  const message = lines.join('\n');
  const whatsappUrl = `https://wa.me/${cleanTutorPhone}?text=${encodeURIComponent(message)}`;

  return {
    cleanTutorPhone,
    message,
    whatsappUrl,
  };
}

export interface AdminHeaderAlertIndicator {
  hasPendingItems: boolean;
  pendingTrialCount: number;
  unreviewedHomeworkCount: number;
  totalAlertCount: number;
  tooltipText: string;
}

export function computeAdminHeaderAlertIndicator(params: {
  pendingTrialCount: number;
  unreviewedHomeworkCount: number;
}): AdminHeaderAlertIndicator {
  const pendingTrialCount = Math.max(0, Math.round(Number(params.pendingTrialCount || 0)));
  const unreviewedHomeworkCount = Math.max(
    0,
    Math.round(Number(params.unreviewedHomeworkCount || 0))
  );
  const totalAlertCount = pendingTrialCount + unreviewedHomeworkCount;
  const hasPendingItems = totalAlertCount > 0;

  const parts: string[] = [];
  if (pendingTrialCount > 0) {
    parts.push(`${pendingTrialCount} Pending Trial Booking${pendingTrialCount === 1 ? '' : 's'}`);
  }
  if (unreviewedHomeworkCount > 0) {
    parts.push(`${unreviewedHomeworkCount} Unreviewed Student Homework`);
  }

  const tooltipText = hasPendingItems
    ? `Admin Control • ${parts.join(' & ')}`
    : 'Admin Control • All trial bookings & homework reviewed';

  return {
    hasPendingItems,
    pendingTrialCount,
    unreviewedHomeworkCount,
    totalAlertCount,
    tooltipText,
  };
}

export interface StudentTeacherComment {
  id: string;
  author: string;
  text: string;
  timestamp: string;
  portion?: string;
}

export interface StudentWithDiaryRecord {
  id: string;
  name: string;
  course: string;
  tutor: string;
  attendance: string;
  completedParahs?: number;
  inProgressParah?: number;
  diary: DiaryEntry[];
  teacherComments?: StudentTeacherComment[];
  selfReflectTaskTitle?: string;
}

export interface StudentDailyDiaryCardSummary {
  studentId: string;
  studentName: string;
  course: string;
  tutor: string;
  attendance: string;
  latestEntry: DiaryEntry;
  selfReflectCompletedCount: number;
  totalDiaryEntries: number;
  isPrimarySelfReflectChecked: boolean;
  selfReflectTaskLabel: string;
  teacherComments: StudentTeacherComment[];
}

export function buildStudentDailyDiaryCards(
  students: StudentWithDiaryRecord[]
): StudentDailyDiaryCardSummary[] {
  if (!Array.isArray(students)) return [];
  return students.map((stu) => {
    const normalizedDiary = normalizeDiaryEntries(stu.diary || [], stu.tutor || 'Assigned Ustadh');
    const latestEntry: DiaryEntry = normalizedDiary[0] || {
      date: 'Today',
      type: 'Sabaq (New)',
      portion: 'Current Lesson Portion',
      grade: 'Mumtaz (A+)',
      note: 'Consistent recitation progress.',
      teacherFeedback: `${stu.tutor || 'Assigned Ustadh'}: Keep practicing today's portion.`,
      selfReflectCompleted: false,
      selfReflectNote: '',
    };

    const stats = getDiaryReflectionStats(normalizedDiary);
    const defaultComments: StudentTeacherComment[] = normalizedDiary
      .filter((d) => Boolean(d.teacherFeedback))
      .slice(0, 2)
      .map((d, i) => ({
        id: `${stu.id}-init-${i}`,
        author: stu.tutor || 'Assigned Ustadh',
        text: d.teacherFeedback || d.note,
        timestamp: d.date,
        portion: d.portion,
      }));

    const teacherComments =
      Array.isArray(stu.teacherComments) && stu.teacherComments.length > 0
        ? stu.teacherComments
        : defaultComments;

    const selfReflectTaskLabel =
      stu.selfReflectTaskTitle ||
      `Self-Reflect: Review ${latestEntry.portion} & apply teacher Tajweed notes`;

    return {
      studentId: stu.id,
      studentName: stu.name,
      course: stu.course,
      tutor: stu.tutor,
      attendance: stu.attendance,
      latestEntry,
      selfReflectCompletedCount: stats.completed,
      totalDiaryEntries: stats.total,
      isPrimarySelfReflectChecked: Boolean(latestEntry.selfReflectCompleted),
      selfReflectTaskLabel,
      teacherComments,
    };
  });
}

export function postTeacherFeedbackToStudentCard(
  students: StudentWithDiaryRecord[],
  studentId: string,
  commentText: string,
  timestampLabel = 'Just now'
): StudentWithDiaryRecord[] {
  const cleaned = (commentText || '').trim();
  if (!cleaned || !Array.isArray(students)) return students;

  return students.map((stu) => {
    if (stu.id !== studentId) return stu;
    const normalizedDiary = normalizeDiaryEntries(stu.diary || [], stu.tutor || 'Assigned Ustadh');
    const updatedDiary =
      normalizedDiary.length > 0
        ? updateDiaryTeacherFeedback(normalizedDiary, 0, cleaned)
        : [
            {
              date: timestampLabel,
              type: 'Sabaq (New)',
              portion: 'Current Lesson',
              grade: 'Mumtaz (A+)',
              note: cleaned,
              teacherFeedback: cleaned,
              selfReflectCompleted: false,
              selfReflectNote: '',
            },
          ];

    const existingComments =
      Array.isArray(stu.teacherComments) && stu.teacherComments.length > 0
        ? stu.teacherComments
        : normalizedDiary.slice(0, 2).map((d, i) => ({
            id: `${stu.id}-init-${i}`,
            author: stu.tutor || 'Assigned Ustadh',
            text: d.teacherFeedback || d.note,
            timestamp: d.date,
            portion: d.portion,
          }));

    const newComment: StudentTeacherComment = {
      id: `${stu.id}-fb-${Date.now()}`,
      author: stu.tutor || 'Assigned Ustadh',
      text: cleaned,
      timestamp: timestampLabel,
      portion: updatedDiary[0]?.portion || 'Daily Lesson',
    };

    return {
      ...stu,
      diary: updatedDiary,
      teacherComments: [newComment, ...existingComments],
    };
  });
}

export function toggleStudentCardSelfReflectCheckbox(
  students: StudentWithDiaryRecord[],
  studentId: string,
  checked: boolean,
  entryIndex = 0,
  reflectionNote?: string
): StudentWithDiaryRecord[] {
  if (!Array.isArray(students)) return [];
  return students.map((stu) => {
    if (stu.id !== studentId) return stu;
    const normalizedDiary = normalizeDiaryEntries(stu.diary || [], stu.tutor || 'Assigned Ustadh');
    const updatedDiary = normalizedDiary.map((entry, idx) => {
      if (idx !== entryIndex) return entry;
      return {
        ...entry,
        selfReflectCompleted: Boolean(checked),
        selfReflectNote:
          reflectionNote !== undefined && reflectionNote.trim().length > 0
            ? reflectionNote.trim()
            : entry.selfReflectNote || '',
      };
    });
    return {
      ...stu,
      diary: updatedDiary,
    };
  });
}

export type ParahCompletionStatus = 'Completed' | 'In Progress' | 'Upcoming';

export interface ParahMapStatusItem {
  juzNumber: number;
  status: ParahCompletionStatus;
  badgeText: string;
}

export interface StudentProgressPdfReportData {
  reportId: string;
  fileName: string;
  generatedAt: string;
  studentId: string;
  studentName: string;
  course: string;
  tutor: string;
  attendance: string;
  completedParahs: number;
  inProgressParah: number;
  remainingParahs: number;
  completionPercentage: number;
  weeklySessionAverage: number;
  totalMonthSessions: number;
  estimatedMonthsToFinish: number;
  selfReflectCompleted: number;
  selfReflectTotal: number;
  selfReflectPercentage: number;
  parahMapStatuses: ParahMapStatusItem[];
  completedJuzList: number[];
  upcomingJuzList: number[];
  parahTimeline: ParahProgressPoint[];
  lessonFrequency: LessonFrequencyPoint[];
  recentDiary: DiaryEntry[];
}

export function buildStudentProgressPdfReportData(params: {
  id?: string;
  name: string;
  course: string;
  tutor: string;
  attendance?: string;
  completedParahs: number;
  inProgressParah?: number;
  scheduleCount?: number;
  diaryEntries?: DiaryEntry[];
  extraLoggedLessons?: number;
  generatedAt?: string;
}): StudentProgressPdfReportData {
  const completedParahs = Math.max(0, Math.min(30, Math.round(params.completedParahs || 0)));
  const defaultInProgress = completedParahs < 30 ? completedParahs + 1 : 30;
  const inProgressParah = Math.max(
    1,
    Math.min(30, Math.round(params.inProgressParah || defaultInProgress))
  );

  const analytics = buildStudentProgressAnalytics({
    completedParahs,
    inProgressParah,
    scheduleCount: params.scheduleCount || 3,
    diaryEntries: params.diaryEntries || [],
    extraLoggedLessons: params.extraLoggedLessons || 0,
  });

  const normalizedDiary = normalizeDiaryEntries(
    params.diaryEntries || [],
    params.tutor || 'Assigned Ustadh'
  );
  const reflectionStats = getDiaryReflectionStats(normalizedDiary);

  const parahMapStatuses: ParahMapStatusItem[] = [];
  const completedJuzList: number[] = [];
  const upcomingJuzList: number[] = [];

  for (let juz = 1; juz <= 30; juz++) {
    let status: ParahCompletionStatus = 'Upcoming';
    let badgeText = 'Upcoming';
    if (juz <= completedParahs) {
      status = 'Completed';
      badgeText = 'Completed ✓';
      completedJuzList.push(juz);
    } else if (juz === inProgressParah && completedParahs < 30) {
      status = 'In Progress';
      badgeText = 'Active Juz';
    } else {
      upcomingJuzList.push(juz);
    }
    parahMapStatuses.push({
      juzNumber: juz,
      status,
      badgeText,
    });
  }

  const cleanName = (params.name || 'Student').trim();
  const safeSlug = cleanName.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'Student';
  const studentId = (params.id || safeSlug.toLowerCase()).trim();

  return {
    reportId: `NGA-PROG-2026-${studentId.toUpperCase()}`,
    fileName: `Noorly_Student_Progress_Report_${safeSlug}.pdf`,
    generatedAt: params.generatedAt || '28 Nov 2026',
    studentId,
    studentName: cleanName,
    course: (params.course || 'Structured Hifz-ul-Quran').trim(),
    tutor: (params.tutor || 'Qari Abdullah Al-Makki').trim(),
    attendance: (params.attendance || '99%').trim(),
    completedParahs,
    inProgressParah,
    remainingParahs: analytics.remainingParahs,
    completionPercentage: analytics.completionPercentage,
    weeklySessionAverage: analytics.weeklySessionAverage,
    totalMonthSessions: analytics.totalMonthSessions,
    estimatedMonthsToFinish: analytics.estimatedMonthsToFinish,
    selfReflectCompleted: reflectionStats.completed,
    selfReflectTotal: reflectionStats.total,
    selfReflectPercentage: reflectionStats.percentage,
    parahMapStatuses,
    completedJuzList,
    upcomingJuzList,
    parahTimeline: analytics.parahTimeline,
    lessonFrequency: analytics.lessonFrequency,
    recentDiary: normalizedDiary.slice(0, 3),
  };
}

export type StudentMilestoneBadgeId =
  | 'rising-star'
  | 'consistent-hifz'
  | 'tajweed-master'
  | 'new-juz-master'
  | 'half-quran-hafiz'
  | 'reflective-scholar';

export interface StudentMilestoneBadge {
  id: StudentMilestoneBadgeId;
  title: string;
  arabicTitle: string;
  category: 'Starter' | 'Streak' | 'Tajweed' | 'Juz Mastery' | 'Hifz Milestone' | 'Reflection';
  description: string;
  requirementText: string;
  earned: boolean;
  statusLabel: 'Earned' | 'In Progress';
  progressPct: number;
  currentValue: number;
  targetValue: number;
  unitLabel: string;
  accentTheme: 'amber' | 'teal' | 'sky' | 'emerald' | 'rose' | 'indigo';
  points: number;
  unlockedAtLabel: string;
}

export interface StudentMilestonesSummary {
  studentId: string;
  studentName: string;
  course: string;
  tutor: string;
  consecutiveLessonDays: number;
  completedParahs: number;
  newlyMasteredJuzCount: number;
  tajweedMasteryScore: number;
  selfReflectCompletedCount: number;
  earnedCount: number;
  totalBadges: number;
  completionPercentage: number;
  totalMilestonePoints: number;
  rankTitle: string;
  nextMilestoneHint: string;
  badges: StudentMilestoneBadge[];
}

export interface StudentMilestonesInput {
  id?: string;
  name: string;
  course?: string;
  tutor?: string;
  completedParahs: number;
  inProgressParah?: number;
  consecutiveLessonDays?: number;
  newlyMasteredJuzCount?: number;
  extraTajweedDrills?: number;
  extraLoggedLessons?: number;
  diaryEntries?: DiaryEntry[];
}

export function computeStudentMilestones(input: StudentMilestonesInput): StudentMilestonesSummary {
  const completedParahs = Math.max(0, Math.min(30, Math.round(input.completedParahs || 0)));
  const extraLessons = Math.max(0, Math.round(input.extraLoggedLessons || 0));
  const defaultStreak = completedParahs >= 10 ? 12 : completedParahs >= 3 ? 8 : 6;
  const consecutiveLessonDays = Math.max(
    1,
    Math.round(
      input.consecutiveLessonDays !== undefined
        ? input.consecutiveLessonDays
        : defaultStreak + extraLessons
    )
  );
  const newlyMasteredJuzCount = Math.max(
    completedParahs > 0 ? 1 : 0,
    Math.round(input.newlyMasteredJuzCount ?? (completedParahs >= 10 ? 3 : completedParahs > 0 ? 1 : 0))
  );

  const normalizedDiary = normalizeDiaryEntries(
    input.diaryEntries || [],
    input.tutor || 'Assigned Ustadh'
  );
  const reflectionStats = getDiaryReflectionStats(normalizedDiary);
  const mumtazEntriesCount = normalizedDiary.filter((d) =>
    (d.grade || '').toLowerCase().includes('mumtaz') || (d.grade || '').toLowerCase().includes('a+')
  ).length;
  const extraTajweedDrills = Math.max(0, Math.round(input.extraTajweedDrills || 0));
  const tajweedMasteryScore = mumtazEntriesCount + extraTajweedDrills;

  // 1. Rising Star: Earn by completing at least 1 Juz or 5 consecutive days of lessons
  const risingStarCurrent = Math.min(5, Math.max(consecutiveLessonDays, completedParahs * 2));
  const risingStarTarget = 5;
  const risingStarEarned = risingStarCurrent >= risingStarTarget;

  // 2. Consistent Hifz: Earn by completing 10 days of consecutive lessons
  const consistentHifzCurrent = Math.min(10, consecutiveLessonDays);
  const consistentHifzTarget = 10;
  const consistentHifzEarned = consecutiveLessonDays >= consistentHifzTarget;

  // 3. Tajweed Master: Earn by achieving 3 Mumtaz Tajweed recitations / drills
  const tajweedCurrent = Math.min(3, tajweedMasteryScore);
  const tajweedTarget = 3;
  const tajweedEarned = tajweedMasteryScore >= tajweedTarget;

  // 4. Juz Conqueror: Earn by mastering a new Juz (at least 2 Juz completed or newly mastered Juz logged)
  const newJuzTarget = 2;
  const newJuzCurrent = Math.min(newJuzTarget, Math.max(completedParahs, newlyMasteredJuzCount));
  const newJuzEarned = Math.max(completedParahs, newlyMasteredJuzCount) >= newJuzTarget;

  // 5. Half-Quran Hafiz: Earn by mastering 15 Juz (Half of the 30-Parah Holy Quran)
  const halfQuranTarget = 15;
  const halfQuranCurrent = Math.min(halfQuranTarget, completedParahs);
  const halfQuranEarned = completedParahs >= halfQuranTarget;

  // 6. Reflective Scholar: Earn by completing 2+ post-class Daily Diary Self-Reflections
  const reflectTarget = 2;
  const reflectCurrent = Math.min(reflectTarget, reflectionStats.completed + extraTajweedDrills);
  const reflectEarned = reflectCurrent >= reflectTarget;

  const rawBadges: Omit<StudentMilestoneBadge, 'progressPct' | 'statusLabel'>[] = [
    {
      id: 'rising-star',
      title: 'Rising Star',
      arabicTitle: 'النجم الصاعد',
      category: 'Starter',
      description: 'Awarded for strong foundational commitment and completing your first 5 consecutive lesson milestones.',
      requirementText: 'Complete 5 consecutive lesson days or initial Juz milestone',
      earned: risingStarEarned,
      currentValue: risingStarCurrent,
      targetValue: risingStarTarget,
      unitLabel: 'milestone steps',
      accentTheme: 'amber',
      points: 100,
      unlockedAtLabel: risingStarEarned ? 'Unlocked · Active Milestone' : 'In Progress',
    },
    {
      id: 'consistent-hifz',
      title: 'Consistent Hifz',
      arabicTitle: 'الحفظ المواظب',
      category: 'Streak',
      description: 'Awarded for unwavering daily discipline by completing 10 days of consecutive Quran lessons without interruption.',
      requirementText: 'Complete 10 days of consecutive lessons',
      earned: consistentHifzEarned,
      currentValue: consistentHifzCurrent,
      targetValue: consistentHifzTarget,
      unitLabel: 'consecutive days',
      accentTheme: 'teal',
      points: 250,
      unlockedAtLabel: consistentHifzEarned ? `Unlocked · ${consecutiveLessonDays}-Day Streak` : `${10 - consistentHifzCurrent} days remaining`,
    },
    {
      id: 'tajweed-master',
      title: 'Tajweed Master',
      arabicTitle: 'إتقان التجويد',
      category: 'Tajweed',
      description: 'Awarded for demonstrating crisp Makharij, Ghunnah, Qalqalah, and Madd with 3 Mumtaz (A+) Tajweed assessments.',
      requirementText: 'Achieve 3 Mumtaz (A+) Tajweed lessons or mastery drills',
      earned: tajweedEarned,
      currentValue: tajweedCurrent,
      targetValue: tajweedTarget,
      unitLabel: 'Mumtaz assessments',
      accentTheme: 'sky',
      points: 200,
      unlockedAtLabel: tajweedEarned ? 'Unlocked · Mumtaz Articulation' : `${3 - tajweedCurrent} Mumtaz drill(s) left`,
    },
    {
      id: 'new-juz-master',
      title: 'Juz Voyager',
      arabicTitle: 'إنجاز الجزء الجديد',
      category: 'Juz Mastery',
      description: 'Awarded for mastering a new Juz (Parah) with verified Sabqi retention and teacher certification.',
      requirementText: 'Master 2+ Juz (Parahs) in the 30-Parah curriculum',
      earned: newJuzEarned,
      currentValue: newJuzCurrent,
      targetValue: newJuzTarget,
      unitLabel: 'Juz mastered',
      accentTheme: 'emerald',
      points: 300,
      unlockedAtLabel: newJuzEarned ? `Unlocked · ${completedParahs} Juz Mastered` : 'Master 1 more Juz to unlock',
    },
    {
      id: 'half-quran-hafiz',
      title: 'Half-Quran Guardian',
      arabicTitle: 'حافظ نصف القرآن',
      category: 'Hifz Milestone',
      description: 'Prestigious academy honor awarded upon mastering 15 complete Parahs (Half of the Noble Quran).',
      requirementText: 'Master 15 Juz out of 30 in the 30-Parah Map',
      earned: halfQuranEarned,
      currentValue: halfQuranCurrent,
      targetValue: halfQuranTarget,
      unitLabel: 'of 15 Juz',
      accentTheme: 'indigo',
      points: 500,
      unlockedAtLabel: halfQuranEarned ? 'Unlocked · 15 Juz Half-Khatam' : `${15 - halfQuranCurrent} Juz remaining to 15`,
    },
    {
      id: 'reflective-scholar',
      title: 'Reflective Scholar',
      arabicTitle: 'طالب العلم المتأمل',
      category: 'Reflection',
      description: 'Awarded for actively reviewing teacher feedback and completing post-class Self-Reflect tasks.',
      requirementText: 'Complete 2 post-class Daily Diary Self-Reflect tasks',
      earned: reflectEarned,
      currentValue: reflectCurrent,
      targetValue: reflectTarget,
      unitLabel: 'reflections done',
      accentTheme: 'rose',
      points: 150,
      unlockedAtLabel: reflectEarned ? 'Unlocked · Mindful Reciter' : `${2 - reflectCurrent} reflection(s) needed`,
    },
  ];

  const badges: StudentMilestoneBadge[] = rawBadges.map((b) => {
    const progressPct = Math.max(
      0,
      Math.min(100, Math.round((b.currentValue / Math.max(1, b.targetValue)) * 100))
    );
    return {
      ...b,
      progressPct,
      statusLabel: b.earned ? 'Earned' : 'In Progress',
    };
  });

  const earnedBadges = badges.filter((b) => b.earned);
  const earnedCount = earnedBadges.length;
  const totalBadges = badges.length;
  const completionPercentage = Math.round((earnedCount / totalBadges) * 100);
  const totalMilestonePoints = earnedBadges.reduce((sum, b) => sum + b.points, 0);

  let rankTitle = 'Dedicated Seeker';
  if (earnedCount === totalBadges) rankTitle = 'Distinguished Noorly Scholar';
  else if (earnedCount >= 4) rankTitle = 'Senior Tajweed & Hifz Achiever';
  else if (earnedCount >= 2) rankTitle = 'Rising Quranic Companion';

  const firstLocked = badges.find((b) => !b.earned);
  const nextMilestoneHint = firstLocked
    ? `Next Badge: "${firstLocked.title}" — ${firstLocked.requirementText} (${firstLocked.currentValue}/${firstLocked.targetValue} ${firstLocked.unitLabel})`
    : 'MashaAllah! All 6 Academy Milestone Badges Earned!';

  return {
    studentId: (input.id || 'zaid').trim(),
    studentName: (input.name || 'Zaid Ahmed').trim(),
    course: (input.course || 'Structured Hifz-ul-Quran').trim(),
    tutor: (input.tutor || 'Qari Abdullah Al-Makki').trim(),
    consecutiveLessonDays,
    completedParahs,
    newlyMasteredJuzCount,
    tajweedMasteryScore,
    selfReflectCompletedCount: reflectionStats.completed,
    earnedCount,
    totalBadges,
    completionPercentage,
    totalMilestonePoints,
    rankTitle,
    nextMilestoneHint,
    badges,
  };
}

export type MilestoneTriggerAction =
  | 'log_consecutive_day'
  | 'complete_10_day_streak'
  | 'master_new_juz'
  | 'complete_tajweed_drill';

export function applyStudentMilestoneAction<
  T extends {
    id?: string;
    name: string;
    course?: string;
    tutor?: string;
    completedParahs: number;
    inProgressParah?: number;
    consecutiveLessonDays?: number;
    newlyMasteredJuzCount?: number;
    extraTajweedDrills?: number;
    extraLoggedLessons?: number;
    diary?: DiaryEntry[];
  }
>(
  student: T,
  action: MilestoneTriggerAction
): {
  updatedStudent: T;
  beforeSummary: StudentMilestonesSummary;
  afterSummary: StudentMilestonesSummary;
  newlyUnlockedBadges: StudentMilestoneBadge[];
} {
  const beforeSummary = computeStudentMilestones({
    id: student.id,
    name: student.name,
    course: student.course,
    tutor: student.tutor,
    completedParahs: student.completedParahs,
    inProgressParah: student.inProgressParah,
    consecutiveLessonDays: student.consecutiveLessonDays,
    newlyMasteredJuzCount: student.newlyMasteredJuzCount,
    extraTajweedDrills: student.extraTajweedDrills,
    extraLoggedLessons: student.extraLoggedLessons,
    diaryEntries: student.diary || [],
  });

  const next = { ...student };
  const currentStreak = beforeSummary.consecutiveLessonDays;

  if (action === 'log_consecutive_day') {
    next.consecutiveLessonDays = currentStreak + 1;
    next.extraLoggedLessons = (next.extraLoggedLessons || 0) + 1;
  } else if (action === 'complete_10_day_streak') {
    next.consecutiveLessonDays = Math.max(10, currentStreak + 1);
  } else if (action === 'master_new_juz') {
    const nextJuz = Math.min(30, (next.completedParahs || 0) + 1);
    next.completedParahs = nextJuz;
    next.inProgressParah = Math.min(30, nextJuz + 1);
    next.newlyMasteredJuzCount = Math.max(2, (next.newlyMasteredJuzCount || 1) + 1);
  } else if (action === 'complete_tajweed_drill') {
    next.extraTajweedDrills = (next.extraTajweedDrills || 0) + 1;
    if (Array.isArray(next.diary) && next.diary.length > 0) {
      next.diary = next.diary.map((entry, idx) =>
        idx === 0 ? { ...entry, selfReflectCompleted: true } : entry
      );
    }
  }

  const afterSummary = computeStudentMilestones({
    id: next.id,
    name: next.name,
    course: next.course,
    tutor: next.tutor,
    completedParahs: next.completedParahs,
    inProgressParah: next.inProgressParah,
    consecutiveLessonDays: next.consecutiveLessonDays,
    newlyMasteredJuzCount: next.newlyMasteredJuzCount,
    extraTajweedDrills: next.extraTajweedDrills,
    extraLoggedLessons: next.extraLoggedLessons,
    diaryEntries: next.diary || [],
  });

  const beforeEarnedIds = new Set(
    beforeSummary.badges.filter((b) => b.earned).map((b) => b.id)
  );
  const newlyUnlockedBadges = afterSummary.badges.filter(
    (b) => b.earned && !beforeEarnedIds.has(b.id)
  );

  return {
    updatedStudent: next,
    beforeSummary,
    afterSummary,
    newlyUnlockedBadges,
  };
}

export interface CityPrayerScheduleConfig {
  cityKey: string;
  label: string;
  coords: string;
  lat: number;
  lng: number;
  qibla: number;
  distKm: string;
  times: {
    Fajr: string;
    Sunrise: string;
    Dhuhr: string;
    AsrShafi: string;
    AsrHanafi: string;
    Maghrib: string;
    Isha: string;
  };
}

export const ACADEMY_CITY_NAMAZ_SCHEDULES: Record<string, CityPrayerScheduleConfig> = {
  Makkah: {
    cityKey: 'Makkah',
    label: 'Makkah, Saudi Arabia',
    coords: 'Lat: 21.4225, Lng: 39.8262',
    lat: 21.4225,
    lng: 39.8262,
    qibla: 0,
    distKm: '0 km',
    times: {
      Fajr: '05:12 AM',
      Sunrise: '06:31 AM',
      Dhuhr: '12:14 PM',
      AsrShafi: '03:32 PM',
      AsrHanafi: '04:18 PM',
      Maghrib: '05:56 PM',
      Isha: '07:26 PM',
    },
  },
  Islamabad: {
    cityKey: 'Islamabad',
    label: 'Islamabad, Pakistan',
    coords: 'Lat: 33.6844, Lng: 73.0479',
    lat: 33.6844,
    lng: 73.0479,
    qibla: 255.8,
    distKm: '3,540 km',
    times: {
      Fajr: '05:18 AM',
      Sunrise: '06:44 AM',
      Dhuhr: '11:58 AM',
      AsrShafi: '03:02 PM',
      AsrHanafi: '03:48 PM',
      Maghrib: '05:12 PM',
      Isha: '06:38 PM',
    },
  },
  London: {
    cityKey: 'London',
    label: 'London, United Kingdom',
    coords: 'Lat: 51.5074, Lng: -0.1278',
    lat: 51.5074,
    lng: -0.1278,
    qibla: 118.9,
    distKm: '4,790 km',
    times: {
      Fajr: '05:46 AM',
      Sunrise: '07:24 AM',
      Dhuhr: '11:52 AM',
      AsrShafi: '02:05 PM',
      AsrHanafi: '02:38 PM',
      Maghrib: '04:14 PM',
      Isha: '05:48 PM',
    },
  },
  'New York': {
    cityKey: 'New York',
    label: 'New York, USA',
    coords: 'Lat: 40.7128, Lng: -74.0060',
    lat: 40.7128,
    lng: -74.006,
    qibla: 58.5,
    distKm: '10,300 km',
    times: {
      Fajr: '05:29 AM',
      Sunrise: '06:48 AM',
      Dhuhr: '11:46 AM',
      AsrShafi: '02:29 PM',
      AsrHanafi: '03:08 PM',
      Maghrib: '04:43 PM',
      Isha: '06:04 PM',
    },
  },
  Dubai: {
    cityKey: 'Dubai',
    label: 'Dubai, UAE',
    coords: 'Lat: 25.2048, Lng: 55.2708',
    lat: 25.2048,
    lng: 55.2708,
    qibla: 258.4,
    distKm: '1,620 km',
    times: {
      Fajr: '05:15 AM',
      Sunrise: '06:34 AM',
      Dhuhr: '12:08 PM',
      AsrShafi: '03:20 PM',
      AsrHanafi: '04:05 PM',
      Maghrib: '05:40 PM',
      Isha: '06:58 PM',
    },
  },
  Toronto: {
    cityKey: 'Toronto',
    label: 'Toronto, Canada',
    coords: 'Lat: 43.6532, Lng: -79.3832',
    lat: 43.6532,
    lng: -79.3832,
    qibla: 54.6,
    distKm: '10,510 km',
    times: {
      Fajr: '05:44 AM',
      Sunrise: '07:09 AM',
      Dhuhr: '12:05 PM',
      AsrShafi: '02:38 PM',
      AsrHanafi: '03:17 PM',
      Maghrib: '04:58 PM',
      Isha: '06:22 PM',
    },
  },
  'Kuala Lumpur': {
    cityKey: 'Kuala Lumpur',
    label: 'Kuala Lumpur, Malaysia',
    coords: 'Lat: 3.1390, Lng: 101.6869',
    lat: 3.139,
    lng: 101.6869,
    qibla: 292.5,
    distKm: '6,970 km',
    times: {
      Fajr: '05:49 AM',
      Sunrise: '07:04 AM',
      Dhuhr: '01:08 PM',
      AsrShafi: '04:29 PM',
      AsrHanafi: '05:14 PM',
      Maghrib: '07:11 PM',
      Isha: '08:23 PM',
    },
  },
};

export function parsePrayerTimeStrToSeconds(timeStr: string): number {
  const m = (timeStr || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return 0;
  let hours = parseInt(m[1], 10);
  const minutes = parseInt(m[2], 10);
  const period = m[3].toUpperCase();
  if (period === 'PM' && hours !== 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;
  return (hours * 60 + minutes) * 60;
}

export function formatSecondsTo12HourTime(totalSeconds: number): string {
  const wrapped = ((Math.floor(totalSeconds) % 86400) + 86400) % 86400;
  const totalMinutes = Math.floor(wrapped / 60);
  const hours24 = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${String(hours12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${period}`;
}

export function formatCountdownHMS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const h = String(Math.floor(clamped / 3600)).padStart(2, '0');
  const m = String(Math.floor((clamped % 3600) / 60)).padStart(2, '0');
  const s = String(clamped % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function resolveNearestCityForCoordinates(latitude: number, longitude: number): CityPrayerScheduleConfig {
  const cities = Object.values(ACADEMY_CITY_NAMAZ_SCHEDULES);
  let bestCity = ACADEMY_CITY_NAMAZ_SCHEDULES.Islamabad;
  let minDistanceSq = Number.POSITIVE_INFINITY;

  for (const city of cities) {
    const dLat = city.lat - latitude;
    const dLng = city.lng - longitude;
    const distSq = dLat * dLat + dLng * dLng;
    if (distSq < minDistanceSq) {
      minDistanceSq = distSq;
      bestCity = city;
    }
  }
  return bestCity;
}

export interface WaqtScheduleEntry {
  name: 'Fajr' | 'Sunrise' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';
  arabic: string;
  timeStr: string;
  timeSeconds: number;
  alert15MinBeforeStr: string;
  alert15MinBeforeSeconds: number;
  isNextWaqt: boolean;
  isActiveWaqt: boolean;
}

export interface AdhanAudioSettingEvaluation {
  notificationsEnabled: boolean;
  adhanSoundEnabled: boolean;
  shouldPlayAdhanAudio: boolean;
  statusBadgeText: 'Adhan Sound: Enabled' | 'Adhan Sound: Muted';
  toggleButtonLabel: 'Adhan Sound: On' | 'Adhan Sound: Off';
  alertAudioLabel: 'Adhan Audio Played' | 'Silent Alert (Adhan Muted)';
}

export function evaluateAdhanAudioSetting(params: {
  notificationsEnabled: boolean;
  adhanSoundEnabled: boolean;
  isAlertTriggered?: boolean;
}): AdhanAudioSettingEvaluation {
  const notificationsEnabled = Boolean(params.notificationsEnabled);
  const adhanSoundEnabled = Boolean(params.adhanSoundEnabled);
  const isAlertTriggered = Boolean(params.isAlertTriggered);
  const shouldPlayAdhanAudio = notificationsEnabled && adhanSoundEnabled && isAlertTriggered;

  return {
    notificationsEnabled,
    adhanSoundEnabled,
    shouldPlayAdhanAudio,
    statusBadgeText: adhanSoundEnabled ? 'Adhan Sound: Enabled' : 'Adhan Sound: Muted',
    toggleButtonLabel: adhanSoundEnabled ? 'Adhan Sound: On' : 'Adhan Sound: Off',
    alertAudioLabel: adhanSoundEnabled ? 'Adhan Audio Played' : 'Silent Alert (Adhan Muted)',
  };
}

export interface PrePrayerNotificationEvaluation {
  enabled: boolean;
  adhanSoundEnabled: boolean;
  shouldPlayAdhanAudio: boolean;
  adhanAudioStatusLabel: 'Adhan Sound: Enabled' | 'Adhan Sound: Muted';
  leadTimeMinutes: number;
  cityKey: string;
  locationLabel: string;
  coordinatesLabel: string;
  fiqh: 'hanafi' | 'shafi';
  activeWaqtName: string;
  activeWaqtArabic: string;
  nextWaqtName: string;
  nextWaqtArabic: string;
  nextWaqtTimeStr: string;
  nextWaqtSeconds: number;
  alertTriggerTimeStr: string;
  alertTriggerSeconds: number;
  secondsUntilNextWaqt: number;
  secondsUntilAlertTrigger: number;
  minutesUntilNextWaqt: number;
  formattedTimeUntilNextWaqt: string;
  formattedTimeUntilAlert: string;
  isWithinPreAlertWindow: boolean;
  shouldTriggerNotification: boolean;
  notificationKey: string;
  notificationTitle: string;
  notificationBody: string;
  schedule: WaqtScheduleEntry[];
}

export function evaluatePrePrayerNotificationState(params: {
  city?: string;
  fiqh?: 'hanafi' | 'shafi';
  gpsLocked?: boolean;
  lat?: number;
  lng?: number;
  nowSeconds: number;
  enabled: boolean;
  adhanSoundEnabled?: boolean;
  leadTimeMinutes?: number;
  lastNotifiedKey?: string | null;
  dateKey?: string;
}): PrePrayerNotificationEvaluation {
  const fiqh = params.fiqh === 'shafi' ? 'shafi' : 'hanafi';
  const adhanSoundEnabled =
    typeof params.adhanSoundEnabled === 'boolean' ? params.adhanSoundEnabled : true;
  const leadTimeMinutes = Math.max(1, Math.round(params.leadTimeMinutes ?? 15));
  const leadTimeSeconds = leadTimeMinutes * 60;

  let baseCity =
    ACADEMY_CITY_NAMAZ_SCHEDULES[params.city || 'Islamabad'] ||
    ACADEMY_CITY_NAMAZ_SCHEDULES.Islamabad;

  let locationLabel = baseCity.label;
  let coordinatesLabel = baseCity.coords;

  if (
    params.gpsLocked &&
    typeof params.lat === 'number' &&
    typeof params.lng === 'number' &&
    Number.isFinite(params.lat) &&
    Number.isFinite(params.lng)
  ) {
    baseCity = resolveNearestCityForCoordinates(params.lat, params.lng);
    locationLabel = `Current GPS Location (near ${baseCity.cityKey})`;
    coordinatesLabel = `Lat: ${params.lat.toFixed(4)}, Lng: ${params.lng.toFixed(4)}`;
  }

  const rawEntries: Array<{
    name: WaqtScheduleEntry['name'];
    arabic: string;
    timeStr: string;
  }> = [
    { name: 'Fajr', arabic: 'الفجر', timeStr: baseCity.times.Fajr },
    { name: 'Sunrise', arabic: 'الشروق', timeStr: baseCity.times.Sunrise },
    { name: 'Dhuhr', arabic: 'الظهر', timeStr: baseCity.times.Dhuhr },
    {
      name: 'Asr',
      arabic: 'العصر',
      timeStr: fiqh === 'hanafi' ? baseCity.times.AsrHanafi : baseCity.times.AsrShafi,
    },
    { name: 'Maghrib', arabic: 'المغرب', timeStr: baseCity.times.Maghrib },
    { name: 'Isha', arabic: 'العشاء', timeStr: baseCity.times.Isha },
  ];

  const nowSecs = ((Math.floor(params.nowSeconds) % 86400) + 86400) % 86400;
  const timesSecs = rawEntries.map((e) => parsePrayerTimeStrToSeconds(e.timeStr));

  let activeIdx = 5; // Isha before Fajr
  let nextIdx = 0; // Fajr next day
  let foundToday = false;

  for (let i = 0; i < timesSecs.length; i++) {
    if (nowSecs < timesSecs[i]) {
      nextIdx = i;
      activeIdx = (i - 1 + timesSecs.length) % timesSecs.length;
      foundToday = true;
      break;
    }
  }

  const activeEntry = rawEntries[activeIdx];
  const nextEntry = rawEntries[nextIdx];
  const nextWaqtSeconds = timesSecs[nextIdx];

  const secondsUntilNextWaqt = foundToday
    ? nextWaqtSeconds - nowSecs
    : 86400 - nowSecs + timesSecs[0];

  const alertTriggerSeconds =
    ((nextWaqtSeconds - leadTimeSeconds) % 86400 + 86400) % 86400;
  const alertTriggerTimeStr = formatSecondsTo12HourTime(alertTriggerSeconds);

  const secondsUntilAlertTrigger = Math.max(0, secondsUntilNextWaqt - leadTimeSeconds);
  const minutesUntilNextWaqt = Math.max(1, Math.ceil(secondsUntilNextWaqt / 60));

  const isWithinPreAlertWindow =
    secondsUntilNextWaqt > 0 && secondsUntilNextWaqt <= leadTimeSeconds;

  const dateKey = params.dateKey || '2026-11-28';
  const notificationKey = `${dateKey}:${baseCity.cityKey}:${fiqh}:${nextEntry.name}`;
  const shouldTriggerNotification =
    Boolean(params.enabled) &&
    isWithinPreAlertWindow &&
    notificationKey !== (params.lastNotifiedKey || null);

  const audioEval = evaluateAdhanAudioSetting({
    notificationsEnabled: Boolean(params.enabled),
    adhanSoundEnabled,
    isAlertTriggered: shouldTriggerNotification,
  });

  const notificationTitle = `${nextEntry.name} (${nextEntry.arabic}) Waqt in ${minutesUntilNextWaqt} Minutes`;
  const notificationBody = `${nextEntry.name} prayer in ${locationLabel} begins at ${nextEntry.timeStr}. ${leadTimeMinutes}-minute pre-Waqt reminder: prepare for Wudu and Salah.`;

  const schedule: WaqtScheduleEntry[] = rawEntries.map((entry, idx) => {
    const tSecs = timesSecs[idx];
    const alertSecs = ((tSecs - leadTimeSeconds) % 86400 + 86400) % 86400;
    return {
      name: entry.name,
      arabic: entry.arabic,
      timeStr: entry.timeStr,
      timeSeconds: tSecs,
      alert15MinBeforeStr: formatSecondsTo12HourTime(alertSecs),
      alert15MinBeforeSeconds: alertSecs,
      isNextWaqt: idx === nextIdx,
      isActiveWaqt: idx === activeIdx,
    };
  });

  return {
    enabled: Boolean(params.enabled),
    adhanSoundEnabled,
    shouldPlayAdhanAudio: audioEval.shouldPlayAdhanAudio,
    adhanAudioStatusLabel: audioEval.statusBadgeText,
    leadTimeMinutes,
    cityKey: baseCity.cityKey,
    locationLabel,
    coordinatesLabel,
    fiqh,
    activeWaqtName: activeEntry.name,
    activeWaqtArabic: activeEntry.arabic,
    nextWaqtName: nextEntry.name,
    nextWaqtArabic: nextEntry.arabic,
    nextWaqtTimeStr: nextEntry.timeStr,
    nextWaqtSeconds,
    alertTriggerTimeStr,
    alertTriggerSeconds,
    secondsUntilNextWaqt,
    secondsUntilAlertTrigger,
    minutesUntilNextWaqt,
    formattedTimeUntilNextWaqt: formatCountdownHMS(secondsUntilNextWaqt),
    formattedTimeUntilAlert: formatCountdownHMS(secondsUntilAlertTrigger),
    isWithinPreAlertWindow,
    shouldTriggerNotification,
    notificationKey,
    notificationTitle,
    notificationBody,
    schedule,
  };
}

export interface PrayerJuzCorrelationPoint {
  month: string;
  completedParahs: number;
  weeklyPrayersCompleted: number; // Out of 35 obligatory prayers/week (5 daily * 7 days)
  prayerConsistencyPct: number; // 0..100%
  postPrayerStudySessions: number; // Weekly Quran revision sessions anchored after Salah
  learningSpeedPagesPerWeek: number; // 16-Line Mushaf pages mastered/reviewed per week
}

export interface WaqtLearningPatternPoint {
  waqt: 'Fajr' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';
  arabic: string;
  onTimeFrequencyPct: number;
  postSalahRevisionMinutes: number;
  juzRetentionVelocityScore: number;
}

export interface SpiritualLearningCorrelationSummary {
  averagePrayerConsistencyPct: number;
  currentWeeklyPrayers: number;
  maxWeeklyPrayers: number;
  currentLearningSpeedPagesPerWeek: number;
  correlationCoefficient: number; // Pearson r (-1..1)
  correlationStrengthLabel:
    | 'Strong Positive Correlation'
    | 'Moderate Positive Correlation'
    | 'Developing Spiritual Habit';
  learningSpeedMultiplier: string;
  topAnchorWaqt: string;
  insightSummary: string;
  correlationTimeline: PrayerJuzCorrelationPoint[];
  waqtPatterns: WaqtLearningPatternPoint[];
}

export function computePearsonCorrelation(xs: number[], ys: number[]): number {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return 0.92;
  const meanX = xs.slice(0, n).reduce((a, b) => a + b, 0) / n;
  const meanY = ys.slice(0, n).reduce((a, b) => a + b, 0) / n;

  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }

  const denom = Math.sqrt(denX * denY);
  if (denom === 0) return 0.92;
  return Number(Math.max(-1, Math.min(1, num / denom)).toFixed(2));
}

export function buildPrayerJuzCorrelationAnalytics(params: {
  completedParahs: number;
  inProgressParah?: number;
  scheduleCount?: number;
  diaryEntries?: DiaryEntry[];
  extraLoggedLessons?: number;
  extraLoggedPrayers?: number;
}): SpiritualLearningCorrelationSummary {
  const completed = Math.max(0, Math.min(30, Math.round(params.completedParahs || 0)));
  const scheduleBase = Math.max(1, params.scheduleCount || 3);
  const extraLessons = Math.max(0, Math.round(params.extraLoggedLessons || 0));
  const extraPrayers = Math.max(0, Math.round(params.extraLoggedPrayers || 0));
  const reflectionStats = getDiaryReflectionStats(params.diaryEntries || []);

  // Base weekly prayers out of 35 (5 daily prayers * 7 days)
  const baseWeeklyPrayers =
    completed >= 20 ? 33 : completed >= 10 ? 31 : completed >= 3 ? 29 : 27;

  const months = ['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'];
  const correlationTimeline: PrayerJuzCorrelationPoint[] = months.map((month, idx) => {
    const isLatest = idx === months.length - 1;
    const ratio = (idx + 1) / months.length;
    const completedParahs =
      isLatest ? completed : Math.max(0, Math.floor(completed * ratio));

    // Progressive spiritual consistency growth over the 6 months
    const monthPrayerRaw =
      baseWeeklyPrayers -
      Math.max(0, 4 - idx) +
      Math.min(2, reflectionStats.completed) +
      (isLatest ? extraPrayers : Math.floor(extraPrayers / 2));

    const weeklyPrayersCompleted = Math.max(18, Math.min(35, monthPrayerRaw));
    const prayerConsistencyPct = Math.round((weeklyPrayersCompleted / 35) * 100);

    const postPrayerStudySessions = Math.max(
      3,
      Math.round((weeklyPrayersCompleted / 5) * 1.4) +
        (isLatest ? extraLessons : Math.floor(idx / 2))
    );

    // Learning speed (pages/week) scales with both prayer consistency and study sessions
    const learningSpeedPagesPerWeek = Number(
      (
        (prayerConsistencyPct / 100) * (scheduleBase * 1.85 + completed * 0.14) +
        postPrayerStudySessions * 0.45
      ).toFixed(1)
    );

    return {
      month,
      completedParahs,
      weeklyPrayersCompleted,
      prayerConsistencyPct,
      postPrayerStudySessions,
      learningSpeedPagesPerWeek,
    };
  });

  const latestPoint = correlationTimeline[correlationTimeline.length - 1];
  const averagePrayerConsistencyPct = Math.round(
    correlationTimeline.reduce((acc, item) => acc + item.prayerConsistencyPct, 0) /
      correlationTimeline.length
  );

  const prayerSeries = correlationTimeline.map((p) => p.prayerConsistencyPct);
  const speedSeries = correlationTimeline.map((p) => p.learningSpeedPagesPerWeek);
  const correlationCoefficient = computePearsonCorrelation(prayerSeries, speedSeries);

  let correlationStrengthLabel: SpiritualLearningCorrelationSummary['correlationStrengthLabel'] =
    'Strong Positive Correlation';
  if (correlationCoefficient < 0.5) {
    correlationStrengthLabel = 'Developing Spiritual Habit';
  } else if (correlationCoefficient < 0.78) {
    correlationStrengthLabel = 'Moderate Positive Correlation';
  }

  const multiplierNum = Number(
    (1 + (latestPoint.prayerConsistencyPct - 65) / 85).toFixed(2)
  );
  const learningSpeedMultiplier = `${Math.max(1.05, multiplierNum).toFixed(2)}x Faster Juz Mastery`;

  const prayerBoostPct = Math.min(8, Math.round(extraPrayers * 1.2));
  const baseConsistency = latestPoint.prayerConsistencyPct;

  const waqtPatterns: WaqtLearningPatternPoint[] = [
    {
      waqt: 'Fajr',
      arabic: 'الفجر',
      onTimeFrequencyPct: Math.min(100, Math.max(74, baseConsistency - 2 + prayerBoostPct)),
      postSalahRevisionMinutes: 25 + Math.min(15, Math.round(completed * 0.5) + extraLessons * 2),
      juzRetentionVelocityScore: Math.min(100, 92 + Math.min(8, Math.round(completed / 4) + prayerBoostPct)),
    },
    {
      waqt: 'Dhuhr',
      arabic: 'الظهر',
      onTimeFrequencyPct: Math.min(100, Math.max(78, baseConsistency + prayerBoostPct)),
      postSalahRevisionMinutes: 15 + Math.min(10, scheduleBase * 2),
      juzRetentionVelocityScore: Math.min(100, 84 + Math.min(10, prayerBoostPct)),
    },
    {
      waqt: 'Asr',
      arabic: 'العصر',
      onTimeFrequencyPct: Math.min(100, Math.max(80, baseConsistency + 1 + prayerBoostPct)),
      postSalahRevisionMinutes: 20 + Math.min(12, scheduleBase * 2 + extraLessons),
      juzRetentionVelocityScore: Math.min(100, 88 + Math.min(9, prayerBoostPct)),
    },
    {
      waqt: 'Maghrib',
      arabic: 'المغرب',
      onTimeFrequencyPct: Math.min(100, Math.max(85, baseConsistency + 3 + prayerBoostPct)),
      postSalahRevisionMinutes: 30 + Math.min(15, Math.round(completed * 0.4) + extraLessons * 2),
      juzRetentionVelocityScore: Math.min(100, 94 + Math.min(6, prayerBoostPct)),
    },
    {
      waqt: 'Isha',
      arabic: 'العشاء',
      onTimeFrequencyPct: Math.min(100, Math.max(82, baseConsistency + 1 + prayerBoostPct)),
      postSalahRevisionMinutes: 22 + Math.min(12, reflectionStats.completed * 4),
      juzRetentionVelocityScore: Math.min(100, 89 + Math.min(8, prayerBoostPct)),
    },
  ];

  const topAnchorWaqt = 'Fajr & Maghrib';
  const insightSummary = `Weeks with ≥90% 5-Waqt prayer consistency correlate with ${learningSpeedMultiplier} (${latestPoint.learningSpeedPagesPerWeek} Mushaf pages/wk, r = +${correlationCoefficient.toFixed(
    2
  )}), led by post-Fajr Sabaq memorization and post-Maghrib Manzil revision.`;

  return {
    averagePrayerConsistencyPct,
    currentWeeklyPrayers: latestPoint.weeklyPrayersCompleted,
    maxWeeklyPrayers: 35,
    currentLearningSpeedPagesPerWeek: latestPoint.learningSpeedPagesPerWeek,
    correlationCoefficient,
    correlationStrengthLabel,
    learningSpeedMultiplier,
    topAnchorWaqt,
    insightSummary,
    correlationTimeline,
    waqtPatterns,
  };
}

// ============================================================================
// DAILY HADITH & AYAH OF THE DAY (WORSHIP HUB) + SOCIAL MEDIA SHARING
// ============================================================================

export interface DailyAyahContent {
  surahNumber: number;
  surahNameEnglish: string;
  surahNameArabic: string;
  ayahNumber: number;
  globalAyahNumber: number;
  juzNumber: number;
  arabicText: string;
  transliteration: string;
  englishTranslation: string;
  urduTranslation: string;
  reference: string;
  reflection: string;
}

export interface DailyHadithContent {
  collection: string;
  bookName: string;
  hadithNumber: string;
  grade: string;
  narrator: string;
  arabicText: string;
  englishTranslation: string;
  urduTranslation: string;
  reference: string;
  takeaway: string;
}

export interface DailyHadithAndAyahEntry {
  id: string;
  dayNumber: number;
  theme: string;
  hijriLabel: string;
  sourceMode: 'curated-verified' | 'live-api-synced';
  ayah: DailyAyahContent;
  hadith: DailyHadithContent;
}

export type DailyInspirationShareScope = 'both' | 'ayah' | 'hadith';
export type DailyInspirationShareLang = 'en' | 'ur' | 'bilingual';

export interface DailyInspirationSocialSharePayload {
  scope: DailyInspirationShareScope;
  lang: DailyInspirationShareLang;
  headline: string;
  shareText: string;
  whatsappUrl: string;
  twitterUrl: string;
  facebookUrl: string;
  telegramUrl: string;
}

export const DAILY_HADITH_AND_AYAH_COLLECTION: DailyHadithAndAyahEntry[] = [
  {
    id: 'day-1-remembrance-and-quran-excellence',
    dayNumber: 1,
    theme: 'Excellence of the Holy Quran & Serenity of Dhikr',
    hijriLabel: 'Jamadi-ul-Awwal • Daily Spiritual Reflection',
    sourceMode: 'curated-verified',
    ayah: {
      surahNumber: 13,
      surahNameEnglish: 'Ar-Ra’d',
      surahNameArabic: 'سُورَةُ الرَّعْدِ',
      ayahNumber: 28,
      globalAyahNumber: 1735,
      juzNumber: 13,
      arabicText: 'أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ',
      transliteration: 'Ala bi-dhikrillahi tatma’innul-qulub',
      englishTranslation:
        'Unquestionably, in the remembrance of Allah do hearts find true serenity and rest.',
      urduTranslation:
        'خبردار! اللہ ہی کے ذکر سے دلوں کو اطمینان اور سکون نصیب ہوتا ہے۔',
      reference: 'Surah Ar-Ra’d (13:28)',
      reflection:
        'Beginning each study session and prayer with mindful Dhikr anchors the heart in tranquility and deepens Quranic retention.',
    },
    hadith: {
      collection: 'Sahih al-Bukhari',
      bookName: 'Book of Virtues of the Quran (Kitab Fadail al-Quran)',
      hadithNumber: '5027',
      grade: 'Sahih (Authentic)',
      narrator: 'Uthman ibn Affan (رضي الله عنه)',
      arabicText: 'خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ',
      englishTranslation:
        'The best among you are those who learn the Holy Quran and teach it to others.',
      urduTranslation:
        'تم میں سے بہترین شخص وہ ہے جو قرآن مجید سیکھے اور اسے دوسروں کو سکھائے۔',
      reference: 'Sahih al-Bukhari 5027',
      takeaway:
        'Every verse you recite with Tajweed or review with your children places your household in the noble chain of Quran learners and teachers.',
    },
  },
  {
    id: 'day-2-patience-and-beautiful-recitation',
    dayNumber: 2,
    theme: 'Perseverance in Worship & Compañionship of Noble Angels',
    hijriLabel: 'Jamadi-ul-Awwal • Daily Spiritual Reflection',
    sourceMode: 'curated-verified',
    ayah: {
      surahNumber: 2,
      surahNameEnglish: 'Al-Baqarah',
      surahNameArabic: 'سُورَةُ الْبَقَرَةِ',
      ayahNumber: 153,
      globalAyahNumber: 160,
      juzNumber: 2,
      arabicText: 'يَا أَيُّهَا الَّذِينَ آمَنُوا اسْتَعِينُوا بِالصَّبْرِ وَالصَّلَاةِ ۚ إِنَّ اللَّهَ مَعَ الصَّابِرِينَ',
      transliteration: 'Ya ayyuhalladhina amanu-sta’inu bis-sabri was-salah, innallaha ma’as-sabirin',
      englishTranslation:
        'O you who believe, seek help through patience and prayer. Indeed, Allah is with the patient.',
      urduTranslation:
        'اے ایمان والو! صبر اور نماز کے ذریعے مدد چاہو، بے شک اللہ صبر کرنے والوں کے ساتھ ہے۔',
      reference: 'Surah Al-Baqarah (2:153)',
      reflection:
        'Consistent daily Salah and patient practice transform difficult Hifz passages into lasting spiritual light.',
    },
    hadith: {
      collection: 'Sahih Muslim',
      bookName: 'Book of Prayer & Travellers (Kitab Salat al-Musafirin)',
      hadithNumber: '798',
      grade: 'Sahih (Authentic)',
      narrator: 'Aisha Ummul Mu’minin (رضي الله عنها)',
      arabicText:
        'الْمَاهِرُ بِالْقُرْآنِ مَعَ السَّفَرَةِ الْكِرَامِ الْبَرَرَةِ، وَالَّذِي يَقْرَأُ الْقُرْآنَ وَيَتَتَعْتَعُ فِيهِ وَهُوَ عَلَيْهِ شَاقٌّ لَهُ أَجْرَانِ',
      englishTranslation:
        'The one who is proficient in reciting the Quran is with the noble, righteous scribe angels; and the one who recites it with difficulty while striving sincerely receives a double reward.',
      urduTranslation:
        'قرآن کا ماہر قاری معزز اور نیک فرشتوں کے ساتھ ہوگا، اور جو شخص قرآن پڑھنے میں اٹکتا ہے اور مشقت اٹھاتا ہے اس کے لیے دوہرا اجر ہے۔',
      reference: 'Sahih Muslim 798',
      takeaway:
        'Never feel discouraged when mastering Makharij or Tajweed rules—your sincere effort earns twice the divine reward.',
    },
  },
  {
    id: 'day-3-divine-ease-and-consistent-deeds',
    dayNumber: 3,
    theme: 'Ease After Hardship & Beloved Consistency',
    hijriLabel: 'Jamadi-ul-Awwal • Daily Spiritual Reflection',
    sourceMode: 'curated-verified',
    ayah: {
      surahNumber: 94,
      surahNameEnglish: 'Ash-Sharh',
      surahNameArabic: 'سُورَةُ الشَّرْحِ',
      ayahNumber: 5,
      globalAyahNumber: 6095,
      juzNumber: 30,
      arabicText: 'فَإِنَّ مَعَ الْعُسْرِ يُسْرًا ۝ إِنَّ مَعَ الْعُسْرِ يُسْرًا',
      transliteration: 'Fa-inna ma’al-usri yusra. Inna ma’al-usri yusra',
      englishTranslation:
        'So surely with hardship comes ease. Indeed, with that hardship comes abundant ease.',
      urduTranslation:
        'پس بے شک ہر دشواری کے ساتھ آسانی ہے۔ یقیناً ہر دشواری کے ساتھ آسانی ہے۔',
      reference: 'Surah Ash-Sharh (94:5-6)',
      reflection:
        'Allah pairs every challenge with double ease; steady daily effort opens doors of understanding.',
    },
    hadith: {
      collection: 'Sahih al-Bukhari',
      bookName: 'Book of Softening of Hearts (Kitab ar-Riqaq)',
      hadithNumber: '6464',
      grade: 'Sahih (Authentic)',
      narrator: 'Aisha Ummul Mu’minin (رضي الله عنها)',
      arabicText: 'أَحَبُّ الْأَعْمَالِ إِلَى اللَّهِ أَدْوَمُهَا وَإِنْ قَلَّ',
      englishTranslation:
        'The most beloved of deeds to Allah are those that are most consistent, even if they are small.',
      urduTranslation:
        'اللہ تعالیٰ کے نزدیک سب سے محبوب عمل وہ ہے جس پر ہمیشگی اختیار کی جائے خواہ وہ تھوڑا ہی کیوں نہ ہو۔',
      reference: 'Sahih al-Bukhari 6464',
      takeaway:
        'Reciting even half a page of the Mushaf and reviewing your Sabqi every single day builds unshakeable lifelong mastery.',
    },
  },
  {
    id: 'day-4-seeking-knowledge-and-elevation',
    dayNumber: 4,
    theme: 'Supplication for Knowledge & Path to Paradise',
    hijriLabel: 'Jamadi-ul-Awwal • Daily Spiritual Reflection',
    sourceMode: 'curated-verified',
    ayah: {
      surahNumber: 20,
      surahNameEnglish: 'Ta-Ha',
      surahNameArabic: 'سُورَةُ طه',
      ayahNumber: 114,
      globalAyahNumber: 2462,
      juzNumber: 16,
      arabicText: 'وَقُل رَّبِّ زِدْنِي عِلْمًا',
      transliteration: 'Wa qul Rabbi zidni ’ilma',
      englishTranslation: 'And say: "My Lord, increase me in beneficial knowledge."',
      urduTranslation: 'اور عرض کیجیے: اے میرے رب! میرے علم میں اضافہ فرما۔',
      reference: 'Surah Ta-Ha (20:114)',
      reflection:
        'True knowledge begins with humility before Allah—begin every lesson with "Rabbi zidni ilma."',
    },
    hadith: {
      collection: 'Sahih Muslim',
      bookName: 'Book of Remembrance & Supplication (Kitab adh-Dhikr)',
      hadithNumber: '2699',
      grade: 'Sahih (Authentic)',
      narrator: 'Abu Hurairah (رضي الله عنه)',
      arabicText:
        'مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا سَهَّلَ اللَّهُ لَهُ بِهِ طَرِيقًا إِلَى الْجَنَّةِ',
      englishTranslation:
        'Whoever treads a path in search of sacred knowledge, Allah makes easy for him through it a path to Paradise.',
      urduTranslation:
        'جو شخص علمِ دین کی تلاش میں کسی راستے پر چلتا ہے، اللہ تعالیٰ اس کے لیے جنت کا راستہ آسان فرما دیتا ہے۔',
      reference: 'Sahih Muslim 2699',
      takeaway:
        'Every time you attend a Quran class or study Tafseer, angels lower their wings in honor of your journey.',
    },
  },
  {
    id: 'day-5-gratitude-and-quranic-intercession',
    dayNumber: 5,
    theme: 'Gratitude to Allah & Intercession of the Holy Quran',
    hijriLabel: 'Jamadi-ul-Awwal • Daily Spiritual Reflection',
    sourceMode: 'curated-verified',
    ayah: {
      surahNumber: 14,
      surahNameEnglish: 'Ibrahim',
      surahNameArabic: 'سُورَةُ إِبْرَاهِيمَ',
      ayahNumber: 7,
      globalAyahNumber: 1757,
      juzNumber: 13,
      arabicText: 'لَئِن شَكَرْتُمْ لَأَزِيدَنَّكُمْ',
      transliteration: 'La’in shakartum la-azidannakum',
      englishTranslation:
        'If you are grateful, I will surely increase you in blessings and favor.',
      urduTranslation:
        'اگر تم شکر ادا کرو گے تو میں تم پر اپنی نعمتوں میں ضرور اضافہ فرماؤں گا۔',
      reference: 'Surah Ibrahim (14:7)',
      reflection:
        'Gratitude for the gift of faith and the Quran invites even greater barakah into our time, memory, and homes.',
    },
    hadith: {
      collection: 'Sahih Muslim',
      bookName: 'Book of Prayer & Travellers (Kitab Salat al-Musafirin)',
      hadithNumber: '804',
      grade: 'Sahih (Authentic)',
      narrator: 'Abu Umamah al-Bahili (رضي الله عنه)',
      arabicText: 'اقْرَءُوا الْقُرْآنَ فَإِنَّهُ يَأْتِي يَوْمَ الْقِيَامَةِ شَفِيعًا لِأَصْحَابِهِ',
      englishTranslation:
        'Recite the Holy Quran regularly, for indeed it will come on the Day of Resurrection as an intercessor for its companions.',
      urduTranslation:
        'قرآن مجید کی تلاوت کیا کرو کیونکہ وہ قیامت کے دن اپنے پڑھنے والوں کے لیے شفاعت کرنے والا بن کر آئے گا۔',
      reference: 'Sahih Muslim 804',
      takeaway:
        'Becoming a daily companion of the Quran ensures a faithful intercessor on the Day of Judgment.',
    },
  },
  {
    id: 'day-6-mercy-and-prophetic-character',
    dayNumber: 6,
    theme: 'Compassion, Reflection & Living the Quran',
    hijriLabel: 'Jamadi-ul-Awwal • Daily Spiritual Reflection',
    sourceMode: 'curated-verified',
    ayah: {
      surahNumber: 38,
      surahNameEnglish: 'Sad',
      surahNameArabic: 'سُورَةُ ص',
      ayahNumber: 29,
      globalAyahNumber: 3999,
      juzNumber: 23,
      arabicText:
        'كِتَابٌ أَنزَلْنَاهُ إِلَيْكَ مُبَارَكٌ لِّيَدَّبَّرُوا آيَاتِهِ وَلِيَتَذَكَّرَ أُولُو الْأَلْبَابِ',
      transliteration:
        'Kitabun anzalnahu ilayka mubarakun li-yaddabbaru ayatihi wa li-yatadhakkara ulul-albab',
      englishTranslation:
        'This is a blessed Book which We have revealed to you, that they might reflect upon its verses and that those of understanding would be reminded.',
      urduTranslation:
        'یہ ایک بابرکت کتاب ہے جسے ہم نے آپ کی طرف نازل فرمایا تاکہ لوگ اس کی آیات میں غور و فکر کریں اور عقل والے نصیحت حاصل کریں۔',
      reference: 'Surah Sad (38:29)',
      reflection:
        'Pairing beautiful Tarteel recitation with Irfan-ul-Quran Tafseer opens the treasures of Tadabbur (deep reflection).',
    },
    hadith: {
      collection: 'Sahih Muslim',
      bookName: 'Book of Prayer & Travellers (Kitab Salat al-Musafirin)',
      hadithNumber: '746',
      grade: 'Sahih (Authentic)',
      narrator: 'Sa’d ibn Hisham asking Aisha (رضي الله عنها)',
      arabicText: 'كَانَ خُلُقُهُ الْقُرْآنَ',
      englishTranslation:
        'The character of the Messenger of Allah ﷺ was the living embodiment of the Holy Quran.',
      urduTranslation:
        'رسول اللہ ﷺ کا اخلاقِ مبارکہ سراپا قرآن ہی تھا۔',
      reference: 'Sahih Muslim 746',
      takeaway:
        'The ultimate goal of Quranic education is to adorn our speech, patience, and family conduct with Quranic character.',
    },
  },
  {
    id: 'day-7-easy-remembrance-and-light-of-salah',
    dayNumber: 7,
    theme: 'Divine Facilitation of the Quran & Light of Prayer',
    hijriLabel: 'Jamadi-ul-Awwal • Daily Spiritual Reflection',
    sourceMode: 'curated-verified',
    ayah: {
      surahNumber: 54,
      surahNameEnglish: 'Al-Qamar',
      surahNameArabic: 'سُورَةُ الْقَمَرِ',
      ayahNumber: 17,
      globalAyahNumber: 4863,
      juzNumber: 27,
      arabicText: 'وَلَقَدْ يَسَّرْنَا الْقُرْآنَ لِلذِّكْرِ فَهَلْ مِن مُّدَّكِرٍ',
      transliteration: 'Wa laqad yassarnal-Qur’ana lidh-dhikri fahal min muddakir',
      englishTranslation:
        'And We have certainly made the Holy Quran easy for remembrance and understanding—so is there any who will remember?',
      urduTranslation:
        'اور بے شک ہم نے قرآن کو نصیحت اور یاد کرنے کے لیے آسان فرما دیا ہے تو کیا کوئی نصیحت حاصل کرنے والا ہے؟',
      reference: 'Surah Al-Qamar (54:17)',
      reflection:
        'Allah Himself has promised that the Quran is made easy for every sincere seeker—young or old—who turns to it.',
    },
    hadith: {
      collection: 'Sahih Muslim',
      bookName: 'Book of Purification (Kitab at-Taharah)',
      hadithNumber: '223',
      grade: 'Sahih (Authentic)',
      narrator: 'Abu Malik al-Ash’ari (رضي الله عنه)',
      arabicText: 'الطُّهُورُ شَطْرُ الْإِيمَانِ وَالْحَمْدُ لِلَّهِ تَمْلَأُ الْمِيزَانَ وَالصَّلَاةُ نُورٌ',
      englishTranslation:
        'Purification is half of faith, saying Alhamdulillah fills the scale of deeds, and Prayer (Salah) is a radiant light.',
      urduTranslation:
        'پاکیزگی نصف ایمان ہے، الحمد للہ کہنا میزانِ اعمال کو بھر دیتا ہے، اور نماز سراپا نور ہے۔',
      reference: 'Sahih Muslim 223',
      takeaway:
        'Guard your Wudu, daily Adhkar, and five prayers—they illuminate your heart and your Quran recitation.',
    },
  },
];

export function getDailyHadithAndAyah(
  dateInput: Date | string | number = new Date(),
  dayOffset = 0
): DailyHadithAndAyahEntry {
  const total = DAILY_HADITH_AND_AYAH_COLLECTION.length;
  let baseDayIndex = 0;

  if (typeof dateInput === 'number' && Number.isFinite(dateInput)) {
    baseDayIndex = Math.floor(Math.abs(dateInput));
  } else {
    const parsedDate = dateInput instanceof Date ? dateInput : new Date(dateInput);
    if (!Number.isNaN(parsedDate.getTime())) {
      const utcDays = Math.floor(
        Date.UTC(parsedDate.getFullYear(), parsedDate.getMonth(), parsedDate.getDate()) /
          86400000
      );
      baseDayIndex = Math.abs(utcDays);
    }
  }

  const normalizedIndex = (((baseDayIndex + Math.trunc(dayOffset)) % total) + total) % total;
  const entry = DAILY_HADITH_AND_AYAH_COLLECTION[normalizedIndex];
  return {
    ...entry,
    ayah: { ...entry.ayah },
    hadith: { ...entry.hadith },
  };
}

export function mergeLiveAyahApiData(
  baseEntry: DailyHadithAndAyahEntry,
  apiEditionsData?: Array<{
    text?: string;
    edition?: { identifier?: string };
    surah?: { number?: number; englishName?: string; name?: string };
    numberInSurah?: number;
    juz?: number;
  }> | null
): DailyHadithAndAyahEntry {
  if (!Array.isArray(apiEditionsData) || apiEditionsData.length === 0) {
    return baseEntry;
  }

  let arabicText = baseEntry.ayah.arabicText;
  let englishTranslation = baseEntry.ayah.englishTranslation;
  let urduTranslation = baseEntry.ayah.urduTranslation;

  for (const item of apiEditionsData) {
    const id = item?.edition?.identifier || '';
    const txt = typeof item?.text === 'string' ? item.text.trim() : '';
    if (!txt) continue;

    if (id.includes('uthmani') || id.includes('arabic') || id === 'ar.alafasy') {
      arabicText = txt;
    } else if (id.startsWith('en.')) {
      englishTranslation = txt;
    } else if (id.startsWith('ur.')) {
      urduTranslation = txt;
    }
  }

  return {
    ...baseEntry,
    sourceMode: 'live-api-synced',
    ayah: {
      ...baseEntry.ayah,
      arabicText,
      englishTranslation,
      urduTranslation,
    },
  };
}

export function buildDailyInspirationSocialSharePayload(params: {
  entry: DailyHadithAndAyahEntry;
  scope?: DailyInspirationShareScope;
  lang?: DailyInspirationShareLang;
  appUrl?: string;
}): DailyInspirationSocialSharePayload {
  const scope: DailyInspirationShareScope = params.scope || 'both';
  const lang: DailyInspirationShareLang = params.lang || 'bilingual';
  const { entry } = params;
  const shareUrl = (params.appUrl || 'https://noorly-global-quran-academy.app').trim();

  const headline =
    scope === 'ayah'
      ? `📖 Ayah of the Day — ${entry.ayah.reference}`
      : scope === 'hadith'
      ? `🕌 Hadith of the Day — ${entry.hadith.reference}`
      : `🌙 Daily Hadith & Ayah of the Day — Noorly Global Quran Academy`;

  const sections: string[] = [headline];

  if (scope === 'both' || scope === 'ayah') {
    const ayahLines: string[] = [
      `📖 Ayah of the Day (${entry.ayah.reference}):`,
      entry.ayah.arabicText,
    ];
    if (lang === 'en' || lang === 'bilingual') {
      ayahLines.push(`"${entry.ayah.englishTranslation}"`);
    }
    if (lang === 'ur' || lang === 'bilingual') {
      ayahLines.push(entry.ayah.urduTranslation);
    }
    sections.push(ayahLines.join('\n'));
  }

  if (scope === 'both' || scope === 'hadith') {
    const hadithLines: string[] = [
      `🕌 Hadith of the Day (${entry.hadith.reference} • ${entry.hadith.grade}):`,
      entry.hadith.arabicText,
    ];
    if (lang === 'en' || lang === 'bilingual') {
      hadithLines.push(`"${entry.hadith.englishTranslation}"`);
    }
    if (lang === 'ur' || lang === 'bilingual') {
      hadithLines.push(entry.hadith.urduTranslation);
    }
    sections.push(hadithLines.join('\n'));
  }

  sections.push(`✨ Shared via Noorly Global Quran Academy • ${shareUrl}`);
  const shareText = sections.join('\n\n');

  const encodedText = encodeURIComponent(shareText);
  const encodedUrl = encodeURIComponent(shareUrl);

  return {
    scope,
    lang,
    headline,
    shareText,
    whatsappUrl: `https://wa.me/?text=${encodedText}`,
    twitterUrl: `https://twitter.com/intent/tweet?text=${encodedText}`,
    facebookUrl: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedText}`,
    telegramUrl: `https://t.me/share/url?url=${encodedUrl}&text=${encodedText}`,
  };
}

// ============================================================================
// EXECUTIVE ADMIN PORTAL: CHRONOLOGICAL AUDIT LOGS ENGINE
// ============================================================================

export type AdminAuditLogCategory =
  | 'student_registration'
  | 'fee_update'
  | 'leave_approval'
  | 'settings_shift';

export type AdminAuditLogCategoryLabel =
  | 'Student Registration'
  | 'Fee Updates'
  | 'Leave Approvals'
  | 'Settings & Shifts';

export interface AdminAuditLogEntry {
  id: string;
  timestampIso: string;
  timestampDisplay: string;
  category: AdminAuditLogCategory;
  categoryLabel: AdminAuditLogCategoryLabel;
  actionTitle: string;
  actor: string;
  targetEntity: string;
  details: string;
  status: 'Verified' | 'Completed' | 'Reviewed';
}

export function getAdminAuditCategoryLabel(
  category: AdminAuditLogCategory
): AdminAuditLogCategoryLabel {
  switch (category) {
    case 'student_registration':
      return 'Student Registration';
    case 'fee_update':
      return 'Fee Updates';
    case 'leave_approval':
      return 'Leave Approvals';
    case 'settings_shift':
      return 'Settings & Shifts';
  }
}

export function formatAuditTimestampDisplay(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) {
    return '2026-11-29 04:25:00';
  }
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}`;
}

export const DEFAULT_ADMIN_AUDIT_LOGS: AdminAuditLogEntry[] = [
  {
    id: 'AUD-2026-1008',
    timestampIso: '2026-11-29T04:10:00.000Z',
    timestampDisplay: '2026-11-29 04:10:00',
    category: 'student_registration',
    categoryLabel: 'Student Registration',
    actionTitle: 'Student Enrolled from Trial Lead',
    actor: 'mnc.sahjavi@gmail.com (Executive Admin)',
    targetEntity: 'STU-412 · Amina & Yusuf Rahman',
    details: 'Approved Trial Lead TRL-901 and registered in 16-Line Tajweed-ul-Quran ($55/mo · UK GMT).',
    status: 'Verified',
  },
  {
    id: 'AUD-2026-1007',
    timestampIso: '2026-11-29T03:45:00.000Z',
    timestampDisplay: '2026-11-29 03:45:00',
    category: 'fee_update',
    categoryLabel: 'Fee Updates',
    actionTitle: 'Family Tuition Invoice Verified Paid',
    actor: 'mnc.sahjavi@gmail.com (Executive Admin)',
    targetEntity: 'INV-2026-9842 · Zayd Al-Mansoor',
    details: 'Verified November 2026 monthly tuition payment ($55/mo) for 16-Line Tajweed-ul-Quran.',
    status: 'Verified',
  },
  {
    id: 'AUD-2026-1006',
    timestampIso: '2026-11-29T02:30:00.000Z',
    timestampDisplay: '2026-11-29 02:30:00',
    category: 'leave_approval',
    categoryLabel: 'Leave Approvals',
    actionTitle: 'Faculty Leave Request Approved',
    actor: 'mnc.sahjavi@gmail.com (Executive Admin)',
    targetEntity: 'Qari Abdullah Al-Makki · 02 Dec 2026',
    details: 'Approved 1-Day Medical Leave request and assigned substitute Hifz tutor coverage.',
    status: 'Reviewed',
  },
  {
    id: 'AUD-2026-1005',
    timestampIso: '2026-11-28T21:15:00.000Z',
    timestampDisplay: '2026-11-28 21:15:00',
    category: 'fee_update',
    categoryLabel: 'Fee Updates',
    actionTitle: 'Course & Weekly Plan Fee Schedule Synced',
    actor: 'mnc.sahjavi@gmail.com (Executive Admin)',
    targetEntity: 'Global Pricing Engine · 4 Courses',
    details: 'Confirmed base monthly tuition rates ($45 Qaida, $55 Tajweed, $60 Irfan-ul-Quran, $65 Hifz).',
    status: 'Completed',
  },
  {
    id: 'AUD-2026-1004',
    timestampIso: '2026-11-28T18:40:00.000Z',
    timestampDisplay: '2026-11-28 18:40:00',
    category: 'student_registration',
    categoryLabel: 'Student Registration',
    actionTitle: 'New Student Registered in Directory',
    actor: 'mnc.sahjavi@gmail.com (Executive Admin)',
    targetEntity: 'STU-389 · Hamza Al-Mansoor',
    details: 'Registered new student profile in Interactive Noorani Qaida ($45/mo · Dubai UAE GST).',
    status: 'Verified',
  },
  {
    id: 'AUD-2026-1003',
    timestampIso: '2026-11-28T15:20:00.000Z',
    timestampDisplay: '2026-11-28 15:20:00',
    category: 'leave_approval',
    categoryLabel: 'Leave Approvals',
    actionTitle: 'Substitute Coverage Assigned for Leave',
    actor: 'mnc.sahjavi@gmail.com (Executive Admin)',
    targetEntity: 'Ustadha Fatima Zahra · 05 Dec 2026',
    details: 'Reviewed Family Emergency leave request and scheduled Purdah-friendly substitute Ustadha.',
    status: 'Reviewed',
  },
  {
    id: 'AUD-2026-1002',
    timestampIso: '2026-11-28T11:05:00.000Z',
    timestampDisplay: '2026-11-28 11:05:00',
    category: 'settings_shift',
    categoryLabel: 'Settings & Shifts',
    actionTitle: 'UK & Western Europe Shift Capacity Updated',
    actor: 'mnc.sahjavi@gmail.com (Executive Admin)',
    targetEntity: 'SHF-UK-EU · GMT / CET',
    details: 'Set shift status to Peak Demand (112 active certified tutors serving 1,640 enrolled students).',
    status: 'Completed',
  },
];

export function createAdminAuditLogEntry(params: {
  id?: string;
  timestamp?: Date | string;
  category: AdminAuditLogCategory;
  actionTitle: string;
  actor?: string;
  targetEntity: string;
  details: string;
  status?: 'Verified' | 'Completed' | 'Reviewed';
}): AdminAuditLogEntry {
  const dateObj =
    params.timestamp instanceof Date
      ? params.timestamp
      : typeof params.timestamp === 'string'
      ? new Date(params.timestamp)
      : new Date();
  const safeDate = Number.isNaN(dateObj.getTime()) ? new Date() : dateObj;

  return {
    id:
      params.id ||
      `AUD-${safeDate.getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    timestampIso: safeDate.toISOString(),
    timestampDisplay: formatAuditTimestampDisplay(safeDate),
    category: params.category,
    categoryLabel: getAdminAuditCategoryLabel(params.category),
    actionTitle: params.actionTitle.trim(),
    actor: (params.actor || 'mnc.sahjavi@gmail.com (Executive Admin)').trim(),
    targetEntity: params.targetEntity.trim(),
    details: params.details.trim(),
    status: params.status || 'Verified',
  };
}

export function appendAdminAuditLog(
  existingLogs: AdminAuditLogEntry[],
  newEntryParams: Parameters<typeof createAdminAuditLogEntry>[0]
): AdminAuditLogEntry[] {
  const entry = createAdminAuditLogEntry(newEntryParams);
  const combined = [entry, ...(Array.isArray(existingLogs) ? existingLogs : [])];
  return combined.sort(
    (a, b) => new Date(b.timestampIso).getTime() - new Date(a.timestampIso).getTime()
  );
}

export function filterAndSortAdminAuditLogs(params: {
  logs: AdminAuditLogEntry[];
  category?: 'all' | AdminAuditLogCategory;
  searchQuery?: string;
  sortOrder?: 'newest' | 'oldest';
}): {
  filteredLogs: AdminAuditLogEntry[];
  counts: {
    total: number;
    studentRegistration: number;
    feeUpdate: number;
    leaveApproval: number;
    settingsShift: number;
  };
} {
  const safeLogs = Array.isArray(params.logs) ? [...params.logs] : [];
  const category = params.category || 'all';
  const query = (params.searchQuery || '').trim().toLowerCase();
  const sortOrder = params.sortOrder || 'newest';

  const counts = {
    total: safeLogs.length,
    studentRegistration: safeLogs.filter((l) => l.category === 'student_registration').length,
    feeUpdate: safeLogs.filter((l) => l.category === 'fee_update').length,
    leaveApproval: safeLogs.filter((l) => l.category === 'leave_approval').length,
    settingsShift: safeLogs.filter((l) => l.category === 'settings_shift').length,
  };

  const filtered = safeLogs.filter((entry) => {
    const matchesCat = category === 'all' || entry.category === category;
    if (!matchesCat) return false;
    if (!query) return true;
    const haystack = [
      entry.id,
      entry.timestampDisplay,
      entry.categoryLabel,
      entry.actionTitle,
      entry.actor,
      entry.targetEntity,
      entry.details,
      entry.status,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });

  filtered.sort((a, b) => {
    const tA = new Date(a.timestampIso).getTime();
    const tB = new Date(b.timestampIso).getTime();
    return sortOrder === 'oldest' ? tA - tB : tB - tA;
  });

  return {
    filteredLogs: filtered,
    counts,
  };
}

export function exportAdminAuditLogsToCsv(logs: AdminAuditLogEntry[]): string {
  const headers = [
    'Audit ID',
    'Timestamp',
    'Category',
    'Action',
    'Target Entity',
    'Administrator',
    'Details',
    'Status',
  ];
  const escapeCsvCell = (val: string) => `"${String(val || '').replace(/"/g, '""')}"`;
  const rows = (Array.isArray(logs) ? logs : []).map((l) =>
    [
      l.id,
      l.timestampDisplay,
      l.categoryLabel,
      l.actionTitle,
      l.targetEntity,
      l.actor,
      l.details,
      l.status,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  return [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
}

// ============================================================================
// STUDENT DAILY ATTENDANCE CHECK-IN & ADMIN RECORD SYNCHRONIZATION ENGINE
// ============================================================================

export type DailyAttendanceStatus = 'Present' | 'Pending Check-In';

export interface StudentAttendanceCheckInEvaluation {
  isPresentToday: boolean;
  status: DailyAttendanceStatus;
  statusLabel: string;
  shortBadgeText: string;
  indicatorDotClass: 'emerald' | 'amber';
  checkInDate: string;
  checkInTime: string;
  updatedAttendanceRate: string;
}

export function getTodayAttendanceDateKey(dateInput: Date | string = new Date()): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  const yyyy = safe.getFullYear();
  const mm = String(safe.getMonth() + 1).padStart(2, '0');
  const dd = String(safe.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatAttendanceCheckInTime(dateInput: Date | string = new Date()): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  const hours24 = safe.getHours();
  const mins = String(safe.getMinutes()).padStart(2, '0');
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${String(hours12).padStart(2, '0')}:${mins} ${period}`;
}

export function evaluateStudentDailyAttendance(
  student: {
    id?: string;
    name?: string;
    attendance?: string;
    dailyAttendanceStatus?: string;
    lastCheckInDate?: string;
    lastCheckInTime?: string;
  },
  todayDateKey = getTodayAttendanceDateKey()
): StudentAttendanceCheckInEvaluation {
  const isPresentToday =
    student?.dailyAttendanceStatus === 'Present' &&
    (!student?.lastCheckInDate || student.lastCheckInDate === todayDateKey);

  const checkInDate = isPresentToday ? student?.lastCheckInDate || todayDateKey : '';
  const checkInTime = isPresentToday ? student?.lastCheckInTime || '09:00 AM' : '';
  const status: DailyAttendanceStatus = isPresentToday ? 'Present' : 'Pending Check-In';
  const statusLabel = isPresentToday
    ? `Present Today • Checked in at ${checkInTime}`
    : 'Not Checked In Today';
  const shortBadgeText = isPresentToday ? 'Present' : 'Pending Check-In';
  const indicatorDotClass: 'emerald' | 'amber' = isPresentToday ? 'emerald' : 'amber';

  const rawRate = parseFloat(String(student?.attendance || '98%').replace('%', ''));
  const safeRate = Number.isFinite(rawRate) ? rawRate : 98;
  const updatedAttendanceRate = `${Math.min(100, Math.max(safeRate, isPresentToday ? Math.min(100, Math.round(safeRate)) : safeRate))}%`;

  return {
    isPresentToday,
    status,
    statusLabel,
    shortBadgeText,
    indicatorDotClass,
    checkInDate,
    checkInTime,
    updatedAttendanceRate,
  };
}

export type WithStudentAttendanceFields<T> = T & {
  dailyAttendanceStatus?: DailyAttendanceStatus | string;
  lastCheckInDate?: string;
  lastCheckInTime?: string;
};

export type WithAdminRecordAttendanceFields<T> = T & {
  attendanceStatus?: DailyAttendanceStatus | string;
  lastCheckInDate?: string;
  lastCheckInTime?: string;
};

export function performStudentDailyCheckIn<
  TStudent extends {
    id?: string;
    name: string;
    course?: string;
    attendance?: string;
    dailyAttendanceStatus?: string;
    lastCheckInDate?: string;
    lastCheckInTime?: string;
    consecutiveLessonDays?: number;
  },
  TAdminRec extends {
    id: string;
    name: string;
    role: string;
    track: string;
    country?: string;
    amount: string;
    attendanceStatus?: string;
    lastCheckInDate?: string;
    lastCheckInTime?: string;
  }
>(params: {
  siblings: TStudent[];
  adminRecords: TAdminRec[];
  studentIdOrName: string;
  now?: Date | string;
}): {
  updatedSiblings: Array<WithStudentAttendanceFields<TStudent>>;
  updatedAdminRecords: Array<WithAdminRecordAttendanceFields<TAdminRec>>;
  checkedInStudent: WithStudentAttendanceFields<TStudent> | null;
  matchedAdminRecord: WithAdminRecordAttendanceFields<TAdminRec> | null;
  checkInDate: string;
  checkInTime: string;
  status: DailyAttendanceStatus;
} {
  const nowInput = params.now || new Date();
  const checkInDate = getTodayAttendanceDateKey(nowInput);
  const checkInTime = formatAttendanceCheckInTime(nowInput);
  const targetKey = (params.studentIdOrName || '').trim().toLowerCase();

  let checkedInStudent: WithStudentAttendanceFields<TStudent> | null = null;

  const updatedSiblings: Array<WithStudentAttendanceFields<TStudent>> = (
    Array.isArray(params.siblings) ? params.siblings : []
  ).map((stu) => {
    const idMatch = (stu.id || '').trim().toLowerCase() === targetKey;
    const nameMatch = (stu.name || '').trim().toLowerCase() === targetKey;
    if (!idMatch && !nameMatch) return stu;

    const alreadyPresentToday =
      stu.dailyAttendanceStatus === 'Present' && stu.lastCheckInDate === checkInDate;

    const rawPct = parseFloat(String(stu.attendance || '98%').replace('%', ''));
    const basePct = Number.isFinite(rawPct) ? rawPct : 98;
    const boostedPct = alreadyPresentToday ? basePct : Math.min(100, Math.round(basePct + 1));

    const updatedStu: WithStudentAttendanceFields<TStudent> = {
      ...stu,
      attendance: `${boostedPct}%`,
      dailyAttendanceStatus: 'Present',
      lastCheckInDate: checkInDate,
      lastCheckInTime: checkInTime,
      consecutiveLessonDays: alreadyPresentToday
        ? stu.consecutiveLessonDays || 10
        : (stu.consecutiveLessonDays || 9) + 1,
    };
    checkedInStudent = updatedStu;
    return updatedStu;
  });

  const targetNameLower = (
    checkedInStudent ? (checkedInStudent as TStudent).name : params.studentIdOrName || ''
  )
    .trim()
    .toLowerCase();

  let matchedAdminRecord: WithAdminRecordAttendanceFields<TAdminRec> | null = null;

  const updatedAdminRecords: Array<WithAdminRecordAttendanceFields<TAdminRec>> = (
    Array.isArray(params.adminRecords) ? params.adminRecords : []
  ).map((rec) => {
    if (rec.role !== 'Student') return rec;
    const recNameLower = (rec.name || '').trim().toLowerCase();
    const recIdLower = (rec.id || '').trim().toLowerCase();
    const exactMatch = recNameLower === targetNameLower || recIdLower === targetKey;
    if (!exactMatch) return rec;

    const updatedRec: WithAdminRecordAttendanceFields<TAdminRec> = {
      ...rec,
      attendanceStatus: 'Present',
      lastCheckInDate: checkInDate,
      lastCheckInTime: checkInTime,
    };
    matchedAdminRecord = updatedRec;
    return updatedRec;
  });

  return {
    updatedSiblings,
    updatedAdminRecords,
    checkedInStudent,
    matchedAdminRecord,
    checkInDate,
    checkInTime,
    status: 'Present',
  };
}

// ============================================================================
// STUDENT DAILY RECITATION FREQUENCY & 30-PARAH PROGRESS OVER TIME ANALYTICS
// ============================================================================

export interface DailyRecitationFrequencyPoint {
  dayLabel: string;
  dateLabel: string;
  sabaqSessions: number;
  sabqiSessions: number;
  manzilSessions: number;
  totalRecitations: number;
  targetRecitations: number;
  recitationMinutes: number;
  ayahsRecited: number;
}

export interface ParahTimelineProgressPoint {
  period: string;
  completedParahs: number;
  inProgressParah: number;
  remainingParahs: number;
  targetParahs: number;
  completionRatePct: number;
  avgDailyRecitations: number;
  tajweedAccuracyPct: number;
}

export interface StudentRecitationAndParahAnalytics {
  studentId: string;
  studentName: string;
  course: string;
  tutor: string;
  completedParahs: number;
  inProgressParah: number;
  remainingParahs: number;
  completionPercentage: number;
  totalRecitations7d: number;
  totalRecitations14d: number;
  dailyAverageRecitations: number;
  totalRecitationMinutes7d: number;
  todayRecitationCount: number;
  activeStreakDays: number;
  estimatedMonthsToFinish30Parah: number;
  dailyRecitation7d: DailyRecitationFrequencyPoint[];
  dailyRecitation14d: DailyRecitationFrequencyPoint[];
  parahProgressTimeline: ParahTimelineProgressPoint[];
}

export function buildStudentDailyRecitationAndParahAnalytics(params: {
  id?: string;
  name?: string;
  course?: string;
  tutor?: string;
  completedParahs: number;
  inProgressParah?: number;
  scheduleCount?: number;
  diaryEntries?: DiaryEntry[];
  extraLoggedLessons?: number;
  extraDailyRecitations?: number;
  consecutiveLessonDays?: number;
}): StudentRecitationAndParahAnalytics {
  const completedParahs = Math.max(0, Math.min(30, Math.round(params.completedParahs || 0)));
  const defaultInProgress = completedParahs < 30 ? completedParahs + 1 : 30;
  const inProgressParah = Math.max(
    1,
    Math.min(30, Math.round(params.inProgressParah || defaultInProgress))
  );
  const remainingParahs = Math.max(0, 30 - completedParahs);
  const completionPercentage = Math.round((completedParahs / 30) * 100);

  const scheduleBase = Math.max(1, Math.round(params.scheduleCount || 3));
  const diaryLen = Array.isArray(params.diaryEntries) ? params.diaryEntries.length : 0;
  const extraLessons = Math.max(0, Math.round(params.extraLoggedLessons || 0));
  const extraRecitations = Math.max(0, Math.round(params.extraDailyRecitations || 0));
  const activeStreakDays = Math.max(
    1,
    Math.round(
      params.consecutiveLessonDays !== undefined
        ? params.consecutiveLessonDays
        : (completedParahs >= 10 ? 12 : 8) + extraRecitations + extraLessons
    )
  );

  const dayMeta14: Array<{ dayLabel: string; dateLabel: string }> = [
    { dayLabel: 'Mon (W1)', dateLabel: '16 Nov' },
    { dayLabel: 'Tue (W1)', dateLabel: '17 Nov' },
    { dayLabel: 'Wed (W1)', dateLabel: '18 Nov' },
    { dayLabel: 'Thu (W1)', dateLabel: '19 Nov' },
    { dayLabel: 'Fri (W1)', dateLabel: '20 Nov' },
    { dayLabel: 'Sat (W1)', dateLabel: '21 Nov' },
    { dayLabel: 'Sun (W1)', dateLabel: '22 Nov' },
    { dayLabel: 'Mon', dateLabel: '23 Nov' },
    { dayLabel: 'Tue', dateLabel: '24 Nov' },
    { dayLabel: 'Wed', dateLabel: '25 Nov' },
    { dayLabel: 'Thu', dateLabel: '26 Nov' },
    { dayLabel: 'Fri', dateLabel: '27 Nov' },
    { dayLabel: 'Sat', dateLabel: '28 Nov' },
    { dayLabel: 'Today', dateLabel: '29 Nov' },
  ];

  const dailyRecitation14d: DailyRecitationFrequencyPoint[] = dayMeta14.map((meta, idx) => {
    const isToday = idx === dayMeta14.length - 1;
    const isFriday = idx % 7 === 4;
    const baseSabaq = isFriday ? 1 : idx % 2 === 0 ? 2 : 1;
    const sabaqSessions =
      baseSabaq + (isToday ? extraRecitations + extraLessons : idx === 12 && diaryLen > 2 ? 1 : 0);
    const sabqiSessions = idx % 3 === 0 ? 2 : 1;
    const manzilSessions = completedParahs >= 5 ? (idx % 2 === 0 ? 2 : 1) : 1;
    const totalRecitations = sabaqSessions + sabqiSessions + manzilSessions;
    const targetRecitations = Math.max(3, Math.min(6, scheduleBase + 1));
    const recitationMinutes = totalRecitations * 15 + (completedParahs >= 10 ? 5 : 0);
    const ayahsRecited = sabaqSessions * 12 + sabqiSessions * 18 + manzilSessions * 25;

    return {
      dayLabel: meta.dayLabel,
      dateLabel: meta.dateLabel,
      sabaqSessions,
      sabqiSessions,
      manzilSessions,
      totalRecitations,
      targetRecitations,
      recitationMinutes,
      ayahsRecited,
    };
  });

  const dailyRecitation7d = dailyRecitation14d.slice(-7);
  const totalRecitations7d = dailyRecitation7d.reduce((sum, d) => sum + d.totalRecitations, 0);
  const totalRecitations14d = dailyRecitation14d.reduce((sum, d) => sum + d.totalRecitations, 0);
  const dailyAverageRecitations = Number((totalRecitations7d / 7).toFixed(1));
  const totalRecitationMinutes7d = dailyRecitation7d.reduce(
    (sum, d) => sum + d.recitationMinutes,
    0
  );
  const todayRecitationCount =
    dailyRecitation7d[dailyRecitation7d.length - 1]?.totalRecitations || 0;

  const timelineMonths = ['Jun 2026', 'Jul 2026', 'Aug 2026', 'Sep 2026', 'Oct 2026', 'Nov 2026'];
  const parahProgressTimeline: ParahTimelineProgressPoint[] = timelineMonths.map((period, idx) => {
    const ratio = (idx + 1) / timelineMonths.length;
    const milestoneCompleted =
      idx === timelineMonths.length - 1
        ? completedParahs
        : Math.max(0, Math.floor(completedParahs * ratio));
    const milestoneInProgress =
      milestoneCompleted < 30 ? milestoneCompleted + 1 : 30;
    const milestoneRemaining = Math.max(0, 30 - milestoneCompleted);
    const targetParahs = Math.min(30, Math.max(1, Math.round((completedParahs + 2) * ratio)));
    const completionRatePct = Math.round((milestoneCompleted / 30) * 100);
    const avgDailyRecitations =
      idx === timelineMonths.length - 1
        ? dailyAverageRecitations
        : Number(Math.max(2.2, dailyAverageRecitations - (5 - idx) * 0.2).toFixed(1));
    const tajweedAccuracyPct = Math.min(
      100,
      91 + idx + (completedParahs >= 10 ? 3 : 1)
    );

    return {
      period,
      completedParahs: milestoneCompleted,
      inProgressParah: milestoneInProgress,
      remainingParahs: milestoneRemaining,
      targetParahs,
      completionRatePct,
      avgDailyRecitations,
      tajweedAccuracyPct,
    };
  });

  const monthlyVelocity = Math.max(1, Math.round(completedParahs / 6) || 1);
  const estimatedMonthsToFinish30Parah =
    remainingParahs === 0 ? 0 : Math.ceil(remainingParahs / monthlyVelocity);

  return {
    studentId: (params.id || 'zaid').trim(),
    studentName: (params.name || 'Zaid Ahmed').trim(),
    course: (params.course || 'Structured Hifz-ul-Quran').trim(),
    tutor: (params.tutor || 'Qari Abdullah Al-Makki').trim(),
    completedParahs,
    inProgressParah,
    remainingParahs,
    completionPercentage,
    totalRecitations7d,
    totalRecitations14d,
    dailyAverageRecitations,
    totalRecitationMinutes7d,
    todayRecitationCount,
    activeStreakDays,
    estimatedMonthsToFinish30Parah,
    dailyRecitation7d,
    dailyRecitation14d,
    parahProgressTimeline,
  };
}

// ============================================================================
// STUDENT DAILY CONSECUTIVE LEARNING STREAK ENGINE
// ============================================================================

export interface StreakDayActivityNode {
  dayIndex: number;
  dayShort: string;
  dateLabel: string;
  completed: boolean;
  isToday: boolean;
  minutesLearned: number;
  ayahsRecited: number;
  pillarsCompleted: Array<'Sabaq' | 'Sabqi' | 'Manzil'>;
}

export interface StreakMilestoneTier {
  targetDays: number;
  title: string;
  arabicTitle: string;
  rewardPoints: number;
  unlocked: boolean;
  progressPct: number;
  daysRemaining: number;
}

export interface StudentDailyStreakSummary {
  studentId: string;
  studentName: string;
  course: string;
  tutor: string;
  currentStreakDays: number;
  longestStreakDays: number;
  isTodayStreakCompleted: boolean;
  streakFreezeShields: number;
  currentTierTitle: string;
  nextMilestoneTargetDays: number;
  nextMilestoneTitle: string;
  nextMilestoneProgressPct: number;
  daysToNextMilestone: number;
  totalMinutes14d: number;
  totalAyahs14d: number;
  completedPillarsToday: Array<'Sabaq' | 'Sabqi' | 'Manzil'>;
  activityTimeline14d: StreakDayActivityNode[];
  milestoneTiers: StreakMilestoneTier[];
}

export function buildStudentDailyStreakSummary(params: {
  id?: string;
  name?: string;
  course?: string;
  tutor?: string;
  completedParahs?: number;
  consecutiveLessonDays?: number;
  longestStreakDays?: number;
  extraDailyRecitations?: number;
  extraLoggedLessons?: number;
  dailyAttendanceStatus?: string;
  todayStreakLogged?: boolean;
  completedPillarsToday?: Array<'Sabaq' | 'Sabqi' | 'Manzil'>;
}): StudentDailyStreakSummary {
  const completedParahs = Math.max(0, Math.min(30, Math.round(params.completedParahs || 0)));
  const extraRecitations = Math.max(0, Math.round(params.extraDailyRecitations || 0));
  const extraLessons = Math.max(0, Math.round(params.extraLoggedLessons || 0));
  const defaultBaseStreak = completedParahs >= 10 ? 12 : completedParahs >= 3 ? 9 : 6;

  const currentStreakDays = Math.max(
    1,
    Math.round(
      params.consecutiveLessonDays !== undefined
        ? params.consecutiveLessonDays
        : defaultBaseStreak + extraRecitations + extraLessons
    )
  );

  const longestStreakDays = Math.max(
    currentStreakDays,
    Math.round(params.longestStreakDays || currentStreakDays + 3)
  );

  const isTodayStreakCompleted =
    Boolean(params.todayStreakLogged) ||
    params.dailyAttendanceStatus === 'Present' ||
    extraRecitations > 0 ||
    extraLessons > 0 ||
    currentStreakDays >= 1;

  const defaultPillars: Array<'Sabaq' | 'Sabqi' | 'Manzil'> =
    extraRecitations > 0 || params.todayStreakLogged
      ? ['Sabaq', 'Sabqi', 'Manzil']
      : completedParahs >= 5
      ? ['Sabaq', 'Sabqi']
      : ['Sabaq'];

  const completedPillarsToday =
    Array.isArray(params.completedPillarsToday) && params.completedPillarsToday.length > 0
      ? params.completedPillarsToday
      : defaultPillars;

  const tierDefs: Array<{
    targetDays: number;
    title: string;
    arabicTitle: string;
    rewardPoints: number;
  }> = [
    { targetDays: 3, title: '3-Day Spark Seeker', arabicTitle: 'شعلة البداية', rewardPoints: 50 },
    { targetDays: 7, title: '7-Day Weekly Companion', arabicTitle: 'رفيق الأسبوع', rewardPoints: 150 },
    { targetDays: 10, title: '10-Day Consistent Hifz', arabicTitle: 'الحفظ المواظب', rewardPoints: 250 },
    { targetDays: 14, title: '14-Day Fortnight Scholar', arabicTitle: 'طالب الأسبوعين', rewardPoints: 400 },
    { targetDays: 21, title: '21-Day Habit Guardian', arabicTitle: 'حارس الورد اليومي', rewardPoints: 600 },
    { targetDays: 30, title: '30-Day Monthly Hafiz Crown', arabicTitle: 'تاج المواظبة الشهري', rewardPoints: 1000 },
  ];

  const milestoneTiers: StreakMilestoneTier[] = tierDefs.map((t) => {
    const unlocked = currentStreakDays >= t.targetDays;
    const progressPct = Math.max(
      0,
      Math.min(100, Math.round((currentStreakDays / t.targetDays) * 100))
    );
    const daysRemaining = Math.max(0, t.targetDays - currentStreakDays);
    return {
      ...t,
      unlocked,
      progressPct,
      daysRemaining,
    };
  });

  const unlockedTiers = milestoneTiers.filter((t) => t.unlocked);
  const currentTierTitle =
    unlockedTiers.length > 0
      ? unlockedTiers[unlockedTiers.length - 1].title
      : 'Rising Quran Learner';

  const nextLockedTier =
    milestoneTiers.find((t) => !t.unlocked) || milestoneTiers[milestoneTiers.length - 1];
  const prevTargetDays =
    unlockedTiers.length > 0 ? unlockedTiers[unlockedTiers.length - 1].targetDays : 0;
  const span = Math.max(1, nextLockedTier.targetDays - prevTargetDays);
  const nextMilestoneProgressPct = nextLockedTier.unlocked
    ? 100
    : Math.max(
        5,
        Math.min(99, Math.round(((currentStreakDays - prevTargetDays) / span) * 100))
      );

  const dayMeta14: Array<{ dayShort: string; dateLabel: string }> = [
    { dayShort: 'Mon', dateLabel: '17 Nov' },
    { dayShort: 'Tue', dateLabel: '18 Nov' },
    { dayShort: 'Wed', dateLabel: '19 Nov' },
    { dayShort: 'Thu', dateLabel: '20 Nov' },
    { dayShort: 'Fri', dateLabel: '21 Nov' },
    { dayShort: 'Sat', dateLabel: '22 Nov' },
    { dayShort: 'Sun', dateLabel: '23 Nov' },
    { dayShort: 'Mon', dateLabel: '24 Nov' },
    { dayShort: 'Tue', dateLabel: '25 Nov' },
    { dayShort: 'Wed', dateLabel: '26 Nov' },
    { dayShort: 'Thu', dateLabel: '27 Nov' },
    { dayShort: 'Fri', dateLabel: '28 Nov' },
    { dayShort: 'Sat', dateLabel: '29 Nov' },
    { dayShort: 'Today', dateLabel: '30 Nov' },
  ];

  const activityTimeline14d: StreakDayActivityNode[] = dayMeta14.map((meta, idx) => {
    const daysAgo = dayMeta14.length - 1 - idx;
    const isToday = daysAgo === 0;
    const completed = isToday
      ? isTodayStreakCompleted
      : daysAgo < currentStreakDays || idx % 4 !== 0;

    const pillars: Array<'Sabaq' | 'Sabqi' | 'Manzil'> = isToday
      ? completedPillarsToday
      : completed
      ? idx % 2 === 0
        ? ['Sabaq', 'Sabqi', 'Manzil']
        : ['Sabaq', 'Sabqi']
      : [];

    const minutesLearned = completed
      ? (isToday ? 35 + extraRecitations * 15 : 30 + (idx % 3) * 10)
      : 0;
    const ayahsRecited = completed
      ? (isToday ? 28 + extraRecitations * 12 : 20 + (idx % 4) * 6)
      : 0;

    return {
      dayIndex: idx,
      dayShort: meta.dayShort,
      dateLabel: meta.dateLabel,
      completed,
      isToday,
      minutesLearned,
      ayahsRecited,
      pillarsCompleted: pillars,
    };
  });

  const totalMinutes14d = activityTimeline14d.reduce((acc, d) => acc + d.minutesLearned, 0);
  const totalAyahs14d = activityTimeline14d.reduce((acc, d) => acc + d.ayahsRecited, 0);
  const streakFreezeShields = currentStreakDays >= 10 ? 2 : 1;

  return {
    studentId: (params.id || 'zaid').trim(),
    studentName: (params.name || 'Zaid Ahmed').trim(),
    course: (params.course || 'Structured Hifz-ul-Quran').trim(),
    tutor: (params.tutor || 'Qari Abdullah Al-Makki').trim(),
    currentStreakDays,
    longestStreakDays,
    isTodayStreakCompleted,
    streakFreezeShields,
    currentTierTitle,
    nextMilestoneTargetDays: nextLockedTier.targetDays,
    nextMilestoneTitle: nextLockedTier.title,
    nextMilestoneProgressPct,
    daysToNextMilestone: nextLockedTier.daysRemaining,
    totalMinutes14d,
    totalAyahs14d,
    completedPillarsToday,
    activityTimeline14d,
    milestoneTiers,
  };
}

export function incrementStudentDailyStreak<
  T extends {
    id?: string;
    name: string;
    course?: string;
    tutor?: string;
    completedParahs?: number;
    consecutiveLessonDays?: number;
    longestStreakDays?: number;
    extraDailyRecitations?: number;
    extraLoggedLessons?: number;
    dailyAttendanceStatus?: string;
    todayStreakLogged?: boolean;
    completedPillarsToday?: Array<'Sabaq' | 'Sabqi' | 'Manzil'>;
  }
>(
  student: T,
  pillarToToggle?: 'Sabaq' | 'Sabqi' | 'Manzil'
): {
  updatedStudent: T & {
    consecutiveLessonDays: number;
    longestStreakDays: number;
    todayStreakLogged: boolean;
    completedPillarsToday: Array<'Sabaq' | 'Sabqi' | 'Manzil'>;
  };
  beforeSummary: StudentDailyStreakSummary;
  afterSummary: StudentDailyStreakSummary;
  newlyUnlockedTiers: StreakMilestoneTier[];
} {
  const beforeSummary = buildStudentDailyStreakSummary(student);

  let nextPillars: Array<'Sabaq' | 'Sabqi' | 'Manzil'> = [
    ...beforeSummary.completedPillarsToday,
  ];
  let nextStreakDays = beforeSummary.currentStreakDays;
  let nextExtraRecitations = student.extraDailyRecitations || 0;

  if (pillarToToggle) {
    if (nextPillars.includes(pillarToToggle)) {
      if (nextPillars.length > 1) {
        nextPillars = nextPillars.filter((p) => p !== pillarToToggle);
      }
    } else {
      nextPillars.push(pillarToToggle);
      nextExtraRecitations += 1;
    }
  } else {
    nextStreakDays = beforeSummary.currentStreakDays + 1;
    nextExtraRecitations += 1;
    nextPillars = ['Sabaq', 'Sabqi', 'Manzil'];
  }

  const nextLongest = Math.max(beforeSummary.longestStreakDays, nextStreakDays);

  const updatedStudent = {
    ...student,
    consecutiveLessonDays: nextStreakDays,
    longestStreakDays: nextLongest,
    extraDailyRecitations: nextExtraRecitations,
    todayStreakLogged: true,
    completedPillarsToday: nextPillars,
  };

  const afterSummary = buildStudentDailyStreakSummary(updatedStudent);
  const beforeUnlockedTargets = new Set(
    beforeSummary.milestoneTiers.filter((t) => t.unlocked).map((t) => t.targetDays)
  );
  const newlyUnlockedTiers = afterSummary.milestoneTiers.filter(
    (t) => t.unlocked && !beforeUnlockedTargets.has(t.targetDays)
  );

  return {
    updatedStudent,
    beforeSummary,
    afterSummary,
    newlyUnlockedTiers,
  };
}

// ============================================================================
// INSTRUCTOR QR CODE CLASS SESSION ATTENDANCE SCANNER & VERIFICATION HELPERS
// ============================================================================

export interface InstructorAttendanceQrSession {
  prefix: 'NOORLY-ATTENDANCE-QR';
  version: 'v1';
  sessionId: string;
  instructorName: string;
  courseName: string;
  studentId?: string;
  dateKey: string;
  issuedAtMs: number;
  expiresAtMs: number;
  signature: string;
  rawPayload: string;
}

export interface QrCodeValidationResult {
  valid: boolean;
  error?: string;
  session?: InstructorAttendanceQrSession;
}

export interface QrAttendanceVerificationReceipt {
  receiptId: string;
  studentId: string;
  studentName: string;
  courseName: string;
  instructorName: string;
  sessionId: string;
  checkInDate: string;
  checkInTime: string;
  method: 'QR Code Scan';
  status: 'Present';
}

export function computeAttendanceQrSignature(params: {
  sessionId: string;
  instructorName: string;
  courseName: string;
  dateKey: string;
  expiresAtMs: number;
}): string {
  const seed = `${params.sessionId}|${params.instructorName.trim().toLowerCase()}|${params.courseName.trim().toLowerCase()}|${params.dateKey}|${params.expiresAtMs}|NOORLY_ACADEMY_QR_V1`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
}

export function generateInstructorAttendanceQrPayload(params: {
  instructorName: string;
  courseName: string;
  studentId?: string;
  sessionId?: string;
  now?: Date | number;
  ttlMinutes?: number;
}): InstructorAttendanceQrSession {
  const nowMs =
    typeof params.now === 'number'
      ? params.now
      : params.now instanceof Date
      ? params.now.getTime()
      : Date.now();
  const nowDate = new Date(nowMs);
  const dateKey = getTodayAttendanceDateKey(nowDate);
  const ttlMs = Math.max(1, params.ttlMinutes ?? 45) * 60 * 1000;
  const expiresAtMs = nowMs + ttlMs;

  const cleanInstructor = (params.instructorName || 'Qari Abdullah Al-Makki').trim();
  const cleanCourse = (params.courseName || 'Structured Hifz-ul-Quran').trim();
  const cleanStudentId = (params.studentId || '').trim();
  const sessionId =
    (params.sessionId || '').trim() ||
    `CLS-${dateKey.replace(/-/g, '')}-${Math.abs(nowMs % 100000)
      .toString()
      .padStart(5, '0')}`;

  const signature = computeAttendanceQrSignature({
    sessionId,
    instructorName: cleanInstructor,
    courseName: cleanCourse,
    dateKey,
    expiresAtMs,
  });

  const rawPayload = [
    'NOORLY-ATTENDANCE-QR',
    'v1',
    sessionId,
    encodeURIComponent(cleanInstructor),
    encodeURIComponent(cleanCourse),
    dateKey,
    String(expiresAtMs),
    signature,
    encodeURIComponent(cleanStudentId),
  ].join('::');

  return {
    prefix: 'NOORLY-ATTENDANCE-QR',
    version: 'v1',
    sessionId,
    instructorName: cleanInstructor,
    courseName: cleanCourse,
    studentId: cleanStudentId || undefined,
    dateKey,
    issuedAtMs: nowMs,
    expiresAtMs,
    signature,
    rawPayload,
  };
}

export function parseAndValidateAttendanceQrCode(
  rawInput: string,
  options?: {
    now?: Date | number;
    expectedDateKey?: string;
  }
): QrCodeValidationResult {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      error: 'Please scan or enter a valid Instructor Class Session QR code.',
    };
  }

  const nowMs =
    typeof options?.now === 'number'
      ? options.now
      : options?.now instanceof Date
      ? options.now.getTime()
      : Date.now();
  const expectedDateKey = options?.expectedDateKey || getTodayAttendanceDateKey(new Date(nowMs));

  let sessionId = '';
  let instructorName = '';
  let courseName = '';
  let dateKey = '';
  let expiresAtMs = 0;
  let signature = '';
  let studentId = '';

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      if (parsed.prefix !== 'NOORLY-ATTENDANCE-QR') {
        return {
          valid: false,
          error: 'Unrecognized QR format. Only Noorly Academy Instructor QR codes are accepted.',
        };
      }
      sessionId = String(parsed.sessionId || '').trim();
      instructorName = String(parsed.instructorName || '').trim();
      courseName = String(parsed.courseName || '').trim();
      dateKey = String(parsed.dateKey || '').trim();
      expiresAtMs = Number(parsed.expiresAtMs || 0);
      signature = String(parsed.signature || '').trim().toUpperCase();
      studentId = String(parsed.studentId || '').trim();
    } catch {
      return {
        valid: false,
        error: 'Malformed QR payload. Please scan the live QR code on your instructor’s device.',
      };
    }
  } else {
    const parts = trimmed.split('::');
    if (parts.length < 8 || parts[0] !== 'NOORLY-ATTENDANCE-QR' || parts[1] !== 'v1') {
      return {
        valid: false,
        error: 'Unrecognized QR code. Please scan an authentic Noorly Instructor Class Session QR code.',
      };
    }
    sessionId = (parts[2] || '').trim();
    try {
      instructorName = decodeURIComponent(parts[3] || '').trim();
      courseName = decodeURIComponent(parts[4] || '').trim();
      studentId = parts[8] ? decodeURIComponent(parts[8]).trim() : '';
    } catch {
      instructorName = (parts[3] || '').trim();
      courseName = (parts[4] || '').trim();
    }
    dateKey = (parts[5] || '').trim();
    expiresAtMs = Number(parts[6] || 0);
    signature = (parts[7] || '').trim().toUpperCase();
  }

  if (!sessionId || !instructorName || !courseName || !dateKey || !Number.isFinite(expiresAtMs) || !signature) {
    return {
      valid: false,
      error: 'Incomplete QR session data. Please ask your instructor to refresh the class QR code.',
    };
  }

  const expectedSignature = computeAttendanceQrSignature({
    sessionId,
    instructorName,
    courseName,
    dateKey,
    expiresAtMs,
  });

  if (signature !== expectedSignature) {
    return {
      valid: false,
      error: 'Invalid or tampered QR signature. Attendance cannot be verified with this code.',
    };
  }

  if (dateKey !== expectedDateKey || nowMs > expiresAtMs) {
    return {
      valid: false,
      error: 'This class session QR code has expired. Ask your instructor to display a fresh session QR code.',
    };
  }

  return {
    valid: true,
    session: {
      prefix: 'NOORLY-ATTENDANCE-QR',
      version: 'v1',
      sessionId,
      instructorName,
      courseName,
      studentId: studentId || undefined,
      dateKey,
      issuedAtMs: expiresAtMs - 45 * 60 * 1000,
      expiresAtMs,
      signature,
      rawPayload: trimmed,
    },
  };
}

export function buildAttendanceQrSvgMatrix(payload: string, size = 21): boolean[][] {
  const grid: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false)
  );
  const reserved: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => false)
  );

  const placeFinderPattern = (topRow: number, leftCol: number) => {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const rr = topRow + r;
        const cc = leftCol + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        reserved[rr][cc] = true;
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isInner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        const isIn7x7 = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        grid[rr][cc] = isIn7x7 && (isBorder || isInner);
      }
    }
  };

  placeFinderPattern(0, 0);
  placeFinderPattern(0, size - 7);
  placeFinderPattern(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    reserved[6][i] = true;
    reserved[i][6] = true;
    grid[6][i] = i % 2 === 0;
    grid[i][6] = i % 2 === 0;
  }

  // Deterministic bit stream from payload
  const clean = payload || 'NOORLY-ATTENDANCE-QR';
  let seed = 2166136261;
  for (let i = 0; i < clean.length; i += 1) {
    seed ^= clean.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }

  let charIdx = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (reserved[r][c]) continue;
      const code = clean.charCodeAt(charIdx % clean.length);
      seed ^= code + r * 31 + c * 17;
      seed = Math.imul(seed, 16777619);
      grid[r][c] = ((seed >>> ((r + c) % 16)) & 1) === 1;
      charIdx += 1;
    }
  }

  return grid;
}

export function performStudentQrAttendanceCheckIn<
  TStudent extends {
    id?: string;
    name: string;
    course?: string;
    tutor?: string;
    attendance?: string;
    dailyAttendanceStatus?: string;
    lastCheckInDate?: string;
    lastCheckInTime?: string;
    lastCheckInMethod?: string;
    lastVerifiedSessionId?: string;
    consecutiveLessonDays?: number;
  },
  TAdminRec extends {
    id: string;
    name: string;
    role: string;
    track: string;
    country?: string;
    amount: string;
    attendanceStatus?: string;
    lastCheckInDate?: string;
    lastCheckInTime?: string;
  }
>(params: {
  qrPayload: string;
  siblings: TStudent[];
  adminRecords: TAdminRec[];
  studentIdOrName: string;
  now?: Date | number;
}):
  | {
      ok: true;
      session: InstructorAttendanceQrSession;
      receipt: QrAttendanceVerificationReceipt;
      updatedSiblings: Array<
        WithStudentAttendanceFields<TStudent> & {
          lastCheckInMethod?: string;
          lastVerifiedSessionId?: string;
        }
      >;
      updatedAdminRecords: Array<WithAdminRecordAttendanceFields<TAdminRec>>;
      checkedInStudent: WithStudentAttendanceFields<TStudent> | null;
      matchedAdminRecord: WithAdminRecordAttendanceFields<TAdminRec> | null;
      checkInDate: string;
      checkInTime: string;
    }
  | {
      ok: false;
      error: string;
    } {
  const nowDate =
    typeof params.now === 'number'
      ? new Date(params.now)
      : params.now instanceof Date
      ? params.now
      : new Date();

  const validation = parseAndValidateAttendanceQrCode(params.qrPayload, {
    now: nowDate,
  });

  if (!validation.valid || !validation.session) {
    return {
      ok: false,
      error: validation.error || 'Invalid QR code.',
    };
  }

  const targetStudentKey =
    (params.studentIdOrName || validation.session.studentId || '').trim();

  const checkInResult = performStudentDailyCheckIn({
    siblings: params.siblings,
    adminRecords: params.adminRecords,
    studentIdOrName: targetStudentKey,
    now: nowDate,
  });

  const enrichedSiblings = checkInResult.updatedSiblings.map((stu) => {
    const isTarget =
      (stu.id || '').trim().toLowerCase() === targetStudentKey.toLowerCase() ||
      (stu.name || '').trim().toLowerCase() === targetStudentKey.toLowerCase();
    if (!isTarget) return stu;
    return {
      ...stu,
      lastCheckInMethod: 'QR Code Scan',
      lastVerifiedSessionId: validation.session!.sessionId,
    };
  });

  const stuObj =
    checkInResult.checkedInStudent ||
    params.siblings.find(
      (s) =>
        (s.id || '').toLowerCase() === targetStudentKey.toLowerCase() ||
        (s.name || '').toLowerCase() === targetStudentKey.toLowerCase()
    ) ||
    params.siblings[0];

  const receipt: QrAttendanceVerificationReceipt = {
    receiptId: `ATT-QR-${validation.session.sessionId.slice(-5)}-${Math.abs(
      nowDate.getTime() % 10000
    )
      .toString()
      .padStart(4, '0')}`,
    studentId: stuObj?.id || 'zaid',
    studentName: stuObj?.name || 'Zaid Ahmed',
    courseName: validation.session.courseName || stuObj?.course || 'Quran Track',
    instructorName: validation.session.instructorName || stuObj?.tutor || 'Assigned Instructor',
    sessionId: validation.session.sessionId,
    checkInDate: checkInResult.checkInDate,
    checkInTime: checkInResult.checkInTime,
    method: 'QR Code Scan',
    status: 'Present',
  };

  return {
    ok: true,
    session: validation.session,
    receipt,
    updatedSiblings: enrichedSiblings,
    updatedAdminRecords: checkInResult.updatedAdminRecords,
    checkedInStudent: checkInResult.checkedInStudent,
    matchedAdminRecord: checkInResult.matchedAdminRecord,
    checkInDate: checkInResult.checkInDate,
    checkInTime: checkInResult.checkInTime,
  };
}




