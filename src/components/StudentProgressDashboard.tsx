import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  ComposedChart,
  BarChart,
  Bar,
  Line,
  ReferenceLine,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  buildStudentProgressAnalytics,
  buildAllStudentsProgressComparison,
  buildStudentProgressPdfReportData,
  buildPrayerJuzCorrelationAnalytics,
  getDiaryReflectionStats,
  type DiaryEntry,
  type StudentProgressPdfReportData,
} from '../utils/academyLogic';
import {
  generateAndDownloadStudentProgressPdf,
  type PdfExportExecutionResult,
} from '../utils/studentProgressPdfExporter';
import { createRoot, type Root } from 'react-dom/client';

interface SiblingProfile {
  id: string;
  name: string;
  age: number;
  course: string;
  tutor: string;
  attendance: string;
  feeUSD: number;
  invoiceNo: string;
  completedParahs: number;
  inProgressParah: number;
  extraLoggedLessons?: number;
  extraLoggedPrayers?: number;
  schedule?: Array<{ day: string; topic: string }>;
  diary?: DiaryEntry[];
}

declare global {
  interface Window {
    toggleStudentParahMilestone?: (juzNum: number) => void;
    selectSiblingAccount?: (idx: number) => void;
    switchStudentSubTab?: (sub: string) => void;
    refreshStudentProgressDashboard?: () => void;
    exportStudentProgressPdfReport?: () => {
      report: StudentProgressPdfReportData;
      exportResult: PdfExportExecutionResult;
    };
  }
}

export const StudentProgressDashboard: React.FC = () => {
  const [tick, setTick] = useState(0);
  const [timeframe, setTimeframe] = useState<'6m' | '3m' | 'compare'>('6m');
  const [prayerChartMode, setPrayerChartMode] = useState<'timeline' | 'waqt'>('timeline');
  const [exportedReport, setExportedReport] = useState<{
    report: StudentProgressPdfReportData;
    exportResult: PdfExportExecutionResult;
  } | null>(null);

  const siblings: SiblingProfile[] = Array.isArray(window.FAMILY_SIBLINGS)
    ? window.FAMILY_SIBLINGS
    : [];
  const activeIdx = window.APP_STATE?.activeSiblingIndex ?? 0;
  const student: SiblingProfile = siblings[activeIdx] ||
    siblings[0] || {
      id: 'zaid',
      name: 'Zaid Ahmed',
      age: 11,
      course: 'Structured Hifz-ul-Quran',
      tutor: 'Qari Abdullah Al-Makki',
      attendance: '99%',
      feeUSD: 65,
      invoiceNo: 'INV-2026-9901',
      completedParahs: 14,
      inProgressParah: 15,
      extraLoggedLessons: 0,
      extraLoggedPrayers: 0,
      schedule: [],
      diary: [],
    };

  const analytics = buildStudentProgressAnalytics({
    completedParahs: student.completedParahs,
    inProgressParah: student.inProgressParah,
    scheduleCount: student.schedule?.length || 3,
    diaryEntries: student.diary || [],
    extraLoggedLessons: student.extraLoggedLessons || 0,
  });

  const prayerCorrelation = buildPrayerJuzCorrelationAnalytics({
    completedParahs: student.completedParahs,
    inProgressParah: student.inProgressParah,
    scheduleCount: student.schedule?.length || 3,
    diaryEntries: student.diary || [],
    extraLoggedLessons: student.extraLoggedLessons || 0,
    extraLoggedPrayers: student.extraLoggedPrayers || 0,
  });

  const allStudentsComparison = buildAllStudentsProgressComparison(
    siblings.length > 0 ? siblings : [student]
  );

  const reflectionStats = getDiaryReflectionStats(student.diary || []);
  const displayedTimeline =
    timeframe === '3m' ? analytics.parahTimeline.slice(-3) : analytics.parahTimeline;
  const displayedCorrelationTimeline =
    timeframe === '3m'
      ? prayerCorrelation.correlationTimeline.slice(-3)
      : prayerCorrelation.correlationTimeline;

  const handleExportPdfReport = () => {
    const currentSiblings: SiblingProfile[] = Array.isArray(window.FAMILY_SIBLINGS)
      ? window.FAMILY_SIBLINGS
      : [];
    const currentIdx = window.APP_STATE?.activeSiblingIndex ?? 0;
    const currentStudent = currentSiblings[currentIdx] || currentSiblings[0] || student;

    const reportData = buildStudentProgressPdfReportData({
      id: currentStudent.id,
      name: currentStudent.name,
      course: currentStudent.course,
      tutor: currentStudent.tutor,
      attendance: currentStudent.attendance,
      completedParahs: currentStudent.completedParahs,
      inProgressParah: currentStudent.inProgressParah,
      scheduleCount: currentStudent.schedule?.length || 3,
      diaryEntries: currentStudent.diary || [],
      extraLoggedLessons: currentStudent.extraLoggedLessons || 0,
    });

    const exportResult = generateAndDownloadStudentProgressPdf(reportData);
    const payload = { report: reportData, exportResult };
    setExportedReport(payload);

    window.showToast?.(
      `Exported High-Quality PDF Report: ${reportData.fileName} (with 30-Parah Map Status)!`,
      'teal'
    );
    return payload;
  };

  useEffect(() => {
    const handleUpdate = () => setTick((t) => t + 1);
    window.addEventListener('noorly:student-portal-updated', handleUpdate);
    window.refreshStudentProgressDashboard = handleUpdate;
    window.exportStudentProgressPdfReport = handleExportPdfReport;
    return () => {
      window.removeEventListener('noorly:student-portal-updated', handleUpdate);
    };
  });

  const handleSelectStudent = (idx: number) => {
    if (typeof window.selectSiblingAccount === 'function') {
      window.selectSiblingAccount(idx);
    } else if (window.APP_STATE) {
      window.APP_STATE.activeSiblingIndex = idx;
    }
    setTick((t) => t + 1);
  };

  const handleQuickAdvanceJuz = () => {
    const nextJuz = Math.min(30, (student.completedParahs || 0) + 1);
    if (typeof window.toggleStudentParahMilestone === 'function') {
      window.toggleStudentParahMilestone(nextJuz);
    } else {
      student.completedParahs = nextJuz;
      student.inProgressParah = Math.min(30, nextJuz + 1);
      window.saveAcademyStateToStorage?.();
      window.dispatchEvent(new CustomEvent('noorly:student-portal-updated'));
    }
    setTick((t) => t + 1);
  };

  const handleLogCompletedLesson = () => {
    student.extraLoggedLessons = (student.extraLoggedLessons || 0) + 1;
    window.saveAcademyStateToStorage?.();
    window.dispatchEvent(new CustomEvent('noorly:student-portal-updated'));
    window.showToast?.(
      `Logged completed live lesson for ${student.name} (${analytics.totalMonthSessions + 1} sessions this month)!`,
      'teal'
    );
    setTick((t) => t + 1);
  };

  const handleLogDailyPrayers = () => {
    student.extraLoggedPrayers = Math.min(10, (student.extraLoggedPrayers || 0) + 1);
    window.saveAcademyStateToStorage?.();
    window.dispatchEvent(new CustomEvent('noorly:student-portal-updated'));
    window.showToast?.(
      `Logged 5-Waqt Salah consistency check-in for ${student.name} — Spiritual & Juz learning speed updated!`,
      'teal'
    );
    setTick((t) => t + 1);
  };

  return (
    <div
      className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-soft space-y-5"
      data-testid="student-progress-recharts-dashboard"
      data-render-tick={tick}
    >
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-extrabold uppercase tracking-wider text-teal-700">
              Student Progress Analytics
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Active Profile: <strong className="text-slate-900">{student.name}</strong> ({student.course})
            </span>
            <span aria-hidden="true">·</span>
            <span>Tutor: {student.tutor}</span>
          </div>
          <h3 className="text-lg font-extrabold text-slate-900">
            Student Progress — 30-Parah (Juz) Completion Levels &amp; Lesson Frequency Over Time
          </h3>
          <p className="text-xs text-slate-500">
            Interactive Recharts analytics tracking cumulative 30-Juz completion milestones and weekly Sabaq, Sabqi &amp; Manzil lesson frequency.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="bg-slate-100 p-1 rounded-xl inline-flex gap-1" role="group" aria-label="Progress timeframe selector">
            <button
              type="button"
              data-testid="progress-timeframe-6m"
              onClick={() => setTimeframe('6m')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                timeframe === '6m'
                  ? 'bg-white text-teal-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              6-Month View
            </button>
            <button
              type="button"
              data-testid="progress-timeframe-3m"
              onClick={() => setTimeframe('3m')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                timeframe === '3m'
                  ? 'bg-white text-teal-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              3-Month View
            </button>
            <button
              type="button"
              data-testid="progress-timeframe-compare"
              onClick={() => setTimeframe('compare')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                timeframe === 'compare'
                  ? 'bg-white text-teal-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Compare All Students
            </button>
          </div>

          <button
            type="button"
            data-testid="progress-log-lesson-btn"
            onClick={handleLogCompletedLesson}
            className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 transition whitespace-nowrap"
          >
            <i className="fa-solid fa-calendar-check"></i>
            <span>Log Lesson (+1)</span>
          </button>

          <button
            type="button"
            data-testid="progress-log-juz-btn"
            onClick={handleQuickAdvanceJuz}
            className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 transition whitespace-nowrap"
          >
            <i className="fa-solid fa-plus-circle"></i>
            <span>Log Next Juz ({Math.min(30, student.completedParahs + 1)}/30)</span>
          </button>

          <button
            type="button"
            id="export-student-progress-pdf-btn"
            data-testid="export-student-progress-pdf-btn"
            onClick={handleExportPdfReport}
            aria-label={`Export Student Progress PDF Report for ${student.name}`}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold shadow-xs flex items-center gap-1.5 transition whitespace-nowrap"
          >
            <i className="fa-solid fa-file-pdf text-rose-400"></i>
            <span>Export PDF Report</span>
          </button>
        </div>
      </div>

      {/* Quick Student Switcher & 30-Parah Visual Progress Bar */}
      <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold text-slate-600 mr-1">
            Inspect Student Progress:
          </span>
          {siblings.map((sib, idx) => {
            const isSelected = idx === activeIdx;
            const pct = Math.round(((sib.completedParahs || 0) / 30) * 100);
            return (
              <button
                key={sib.id}
                type="button"
                data-testid={`progress-select-student-${sib.id}`}
                onClick={() => handleSelectStudent(idx)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap ${
                  isSelected
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'bg-white text-slate-700 border border-slate-200 hover:border-teal-300'
                }`}
              >
                <span>{sib.name}</span>
                <span className={`tabular-nums text-[11px] ${isSelected ? 'text-teal-100' : 'text-teal-700'}`}>
                  ({sib.completedParahs}/30 Juz · {pct}%)
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex-1 max-w-md space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-slate-700">
              30-Parah Completion Meter ({student.name})
            </span>
            <span className="text-teal-700 tabular-nums" data-testid="progress-meter-label">
              {student.completedParahs} Completed · Juz {student.inProgressParah} Active · {analytics.remainingParahs} Left
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden flex">
            <div
              className="bg-teal-600 h-full transition-all duration-200"
              style={{ width: `${analytics.completionPercentage}%` }}
            />
            {student.completedParahs < 30 && (
              <div
                className="bg-amber-400 h-full transition-all duration-200"
                style={{ width: '3.33%' }}
              />
            )}
          </div>
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-teal-50/60 border border-teal-200/70 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
            30-Parah Mastery
          </span>
          <div className="flex items-baseline justify-between gap-2 tabular-nums">
            <span className="text-xl font-extrabold text-slate-900" data-testid="progress-kpi-completed-juz">
              {student.completedParahs} / 30 Juz
            </span>
            <span className="text-xs font-extrabold text-teal-700" data-testid="progress-kpi-completion-pct">
              {analytics.completionPercentage}%
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            Currently reciting Juz {student.inProgressParah} ({analytics.remainingParahs} Parahs remaining)
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-sky-50/60 border border-sky-200/70 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
            Lesson Frequency
          </span>
          <div className="flex items-baseline justify-between gap-2 tabular-nums">
            <span className="text-xl font-extrabold text-slate-900" data-testid="progress-kpi-weekly-avg">
              {analytics.weeklySessionAverage} / wk
            </span>
            <span className="text-xs font-extrabold text-sky-700" data-testid="progress-kpi-monthly-total">
              {analytics.totalMonthSessions} / mo
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            Combined Sabaq, Sabqi &amp; Manzil live sessions ({student.attendance} Att.)
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200/70 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            Diary Self-Reflection
          </span>
          <div className="flex items-baseline justify-between gap-2 tabular-nums">
            <span className="text-xl font-extrabold text-slate-900" data-testid="progress-kpi-reflection">
              {reflectionStats.completed} / {reflectionStats.total}
            </span>
            <span className="text-xs font-extrabold text-emerald-700">
              {reflectionStats.percentage}% Done
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            Completed post-class student self-reflections
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200/70 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
            Estimated Completion
          </span>
          <div className="flex items-baseline justify-between gap-2 tabular-nums">
            <span className="text-xl font-extrabold text-slate-900">
              {analytics.estimatedMonthsToFinish === 0
                ? 'Khatam Done!'
                : `~${analytics.estimatedMonthsToFinish} Months`}
            </span>
            <span className="text-xs font-extrabold text-amber-800">
              Mumtaz Pace
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            Supervised by {student.tutor}
          </p>
        </div>
      </div>

      {/* Recharts 2-Column Visual Grid */}
      <div className="grid lg:grid-cols-12 gap-5">
        {/* Chart 1: 30-Parah Completion Progress Over Time (or All Students 30-Parah Comparison) */}
        <div
          className="lg:col-span-6 p-4 sm:p-5 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-3"
          data-testid="recharts-parah-timeline-card"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-extrabold text-slate-900">
                {timeframe === 'compare'
                  ? '30-Parah (Juz) Completion Levels Across Students'
                  : '30-Parah (Juz) Completion Levels Over Time'}
              </h4>
              <p className="text-xs text-slate-500">
                {timeframe === 'compare'
                  ? 'Completed Juz vs. remaining Juz out of 30 across all enrolled students'
                  : 'Cumulative Juz completed vs. target academy curriculum trajectory (Max 30 Juz)'}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-white border border-teal-200 text-teal-700 text-xs font-extrabold tabular-nums shrink-0">
              Juz {student.completedParahs}/30 ({analytics.completionPercentage}%)
            </span>
          </div>

          <div className="w-full h-[260px]">
            <ResponsiveContainer width="100%" height={260}>
              {timeframe === 'compare' ? (
                <BarChart
                  data={allStudentsComparison}
                  margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="studentName"
                    tick={{ fontSize: 11, fill: '#475569', fontWeight: 700 }}
                    axisLine={{ stroke: '#cbd5e1' }}
                  />
                  <YAxis
                    domain={[0, 30]}
                    tick={{ fontSize: 11, fill: '#475569', fontWeight: 700 }}
                    axisLine={{ stroke: '#cbd5e1' }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderRadius: '12px',
                      border: '1px solid #cbd5e1',
                      fontSize: '12px',
                      fontWeight: 700,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', fontWeight: 700 }} />
                  <Bar
                    dataKey="completedParahs"
                    name="Completed Parahs (Juz)"
                    fill="#0d9488"
                    radius={[6, 6, 0, 0]}
                  />
                  <Bar
                    dataKey="remainingParahs"
                    name="Remaining Parahs (Juz)"
                    fill="#cbd5e1"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              ) : (
                <AreaChart
                  data={displayedTimeline}
                  margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="parahCompletedGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0d9488" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#0d9488" stopOpacity={0.03} />
                    </linearGradient>
                    <linearGradient id="parahTargetGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#d97706" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#d97706" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 11, fill: '#475569', fontWeight: 700 }}
                    axisLine={{ stroke: '#cbd5e1' }}
                  />
                  <YAxis
                    domain={[0, 30]}
                    tick={{ fontSize: 11, fill: '#475569', fontWeight: 700 }}
                    axisLine={{ stroke: '#cbd5e1' }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#ffffff',
                      borderRadius: '12px',
                      border: '1px solid #cbd5e1',
                      fontSize: '12px',
                      fontWeight: 700,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', fontWeight: 700 }} />
                  <ReferenceLine
                    y={30}
                    stroke="#0f766e"
                    strokeDasharray="3 3"
                    label={{
                      value: '30-Juz Khatam Goal',
                      position: 'insideTopRight',
                      fill: '#0f766e',
                      fontSize: 10,
                      fontWeight: 700,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="completedParahs"
                    name="Completed Parahs (Juz)"
                    stroke="#0d9488"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#parahCompletedGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="targetParahs"
                    name="Target Pace (Juz)"
                    stroke="#d97706"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    fillOpacity={1}
                    fill="url(#parahTargetGrad)"
                  />
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Student Lesson Frequency Over Time */}
        <div
          className="lg:col-span-6 p-4 sm:p-5 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-3"
          data-testid="recharts-lesson-frequency-card"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-extrabold text-slate-900">
                Student Lesson Frequency Over Time
              </h4>
              <p className="text-xs text-slate-500">
                Weekly breakdown of Sabaq (New), Sabqi (Recent Audit) &amp; Manzil (Old Revision) sessions + Total trend
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-white border border-sky-200 text-sky-700 text-xs font-extrabold tabular-nums shrink-0">
              {analytics.weeklySessionAverage} Sessions/wk
            </span>
          </div>

          <div className="w-full h-[260px]">
            <ResponsiveContainer width="100%" height={260}>
              <ComposedChart
                data={analytics.lessonFrequency}
                margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="period"
                  tick={{ fontSize: 11, fill: '#475569', fontWeight: 700 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#475569', fontWeight: 700 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderRadius: '12px',
                    border: '1px solid #cbd5e1',
                    fontSize: '12px',
                    fontWeight: 700,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', fontWeight: 700 }} />
                <Bar
                  dataKey="sabaqSessions"
                  name="Sabaq (New Lesson)"
                  fill="#0d9488"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="sabqiSessions"
                  name="Sabqi (Recent Audit)"
                  fill="#0284c7"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="manzilSessions"
                  name="Manzil (Old Revision)"
                  fill="#d97706"
                  radius={[6, 6, 0, 0]}
                />
                <Line
                  type="monotone"
                  dataKey="totalSessions"
                  name="Total Weekly Lessons"
                  stroke="#0f172a"
                  strokeWidth={2.2}
                  dot={{ r: 3.5, fill: '#0f172a' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Chart 3: Prayer Frequency Patterns Alongside Juz Completion Progress & Learning Speed Correlation */}
      <div
        id="student-prayer-juz-correlation-section"
        data-testid="recharts-prayer-juz-correlation-card"
        className="p-5 rounded-2xl bg-slate-50/90 border border-slate-200/80 space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-200/70 pb-3.5">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-teal-800 font-bold">
              <span>Spiritual Consistency vs. Learning Speed Analytics</span>
              <span aria-hidden="true">·</span>
              <span data-testid="prayer-correlation-coeff">
                Correlation r = +{prayerCorrelation.correlationCoefficient.toFixed(2)} ({prayerCorrelation.correlationStrengthLabel})
              </span>
              <span aria-hidden="true">·</span>
              <span
                data-testid="prayer-learning-speed-multiplier"
                className="text-amber-800"
              >
                {prayerCorrelation.learningSpeedMultiplier}
              </span>
            </div>
            <h4 className="text-base font-extrabold text-slate-900">
              Prayer Frequency Patterns Alongside 30-Parah (Juz) Completion Progress
            </h4>
            <p className="text-xs text-slate-500">
              {prayerCorrelation.insightSummary}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              className="bg-white p-1 rounded-xl border border-slate-200 inline-flex gap-1"
              role="group"
              aria-label="Prayer correlation chart mode"
            >
              <button
                type="button"
                data-testid="prayer-chart-mode-timeline"
                onClick={() => setPrayerChartMode('timeline')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                  prayerChartMode === 'timeline'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Prayer Consistency vs. Juz Timeline
              </button>
              <button
                type="button"
                data-testid="prayer-chart-mode-waqt"
                onClick={() => setPrayerChartMode('waqt')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                  prayerChartMode === 'waqt'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                5-Waqt Daily Pattern &amp; Retention
              </button>
            </div>

            <button
              type="button"
              id="progress-log-prayers-btn"
              data-testid="progress-log-prayers-btn"
              onClick={handleLogDailyPrayers}
              className="px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer"
            >
              <i className="fa-solid fa-mosque"></i>
              <span>Log 5-Waqt Salah Check-In (+1)</span>
            </button>
          </div>
        </div>

        {/* 4 Summary Correlation Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-3.5 rounded-xl bg-white border border-slate-200/80 space-y-0.5">
            <span className="text-[11px] font-bold text-slate-500">
              Weekly Prayer Frequency
            </span>
            <div
              data-testid="prayer-kpi-weekly-count"
              className="text-base font-extrabold text-slate-900 tabular-nums"
            >
              {prayerCorrelation.currentWeeklyPrayers} / {prayerCorrelation.maxWeeklyPrayers} Prayers/wk
            </div>
            <span className="text-[11px] text-teal-700 font-semibold tabular-nums">
              {prayerCorrelation.averagePrayerConsistencyPct}% 6-Month Avg Consistency
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-white border border-slate-200/80 space-y-0.5">
            <span className="text-[11px] font-bold text-slate-500">
              Learning Speed Velocity
            </span>
            <div
              data-testid="prayer-kpi-learning-speed"
              className="text-base font-extrabold text-teal-800 tabular-nums"
            >
              {prayerCorrelation.currentLearningSpeedPagesPerWeek} Pages / wk
            </div>
            <span className="text-[11px] text-slate-500 font-semibold">
              {prayerCorrelation.learningSpeedMultiplier}
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-white border border-slate-200/80 space-y-0.5">
            <span className="text-[11px] font-bold text-slate-500">
              Spiritual-Learning Correlation
            </span>
            <div className="text-base font-extrabold text-slate-900 tabular-nums">
              r = +{prayerCorrelation.correlationCoefficient.toFixed(2)}
            </div>
            <span className="text-[11px] text-emerald-700 font-semibold">
              {prayerCorrelation.correlationStrengthLabel}
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-white border border-slate-200/80 space-y-0.5">
            <span className="text-[11px] font-bold text-slate-500">
              Peak Memorization Waqt Anchor
            </span>
            <div className="text-base font-extrabold text-amber-800">
              {prayerCorrelation.topAnchorWaqt}
            </div>
            <span className="text-[11px] text-slate-500 font-semibold">
              Highest Sabaq &amp; Manzil retention window
            </span>
          </div>
        </div>

        {/* Recharts Dual-Axis Correlation Visualization */}
        <div className="w-full h-[270px] bg-white rounded-2xl p-3 border border-slate-200/70">
          <ResponsiveContainer width="100%" height={245}>
            {prayerChartMode === 'timeline' ? (
              <ComposedChart
                data={displayedCorrelationTimeline}
                margin={{ top: 10, right: 16, left: -8, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 11, fill: '#475569', fontWeight: 700 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                />
                <YAxis
                  yAxisId="left"
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: '#0f766e', fontWeight: 700 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  domain={[0, 30]}
                  tick={{ fontSize: 11, fill: '#b45309', fontWeight: 700 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderRadius: '12px',
                    border: '1px solid #cbd5e1',
                    fontSize: '12px',
                    fontWeight: 700,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', fontWeight: 700 }} />
                <Bar
                  yAxisId="left"
                  dataKey="prayerConsistencyPct"
                  name="5-Waqt Prayer Consistency (%)"
                  fill="#0d9488"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  yAxisId="left"
                  dataKey="weeklyPrayersCompleted"
                  name="Weekly Prayers Completed (/35)"
                  fill="#0284c7"
                  radius={[6, 6, 0, 0]}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="completedParahs"
                  name="Cumulative Juz Completed (/30)"
                  stroke="#d97706"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#d97706' }}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="learningSpeedPagesPerWeek"
                  name="Learning Speed (Pages/wk)"
                  stroke="#0f172a"
                  strokeWidth={2.2}
                  strokeDasharray="4 4"
                  dot={{ r: 3.5, fill: '#0f172a' }}
                />
              </ComposedChart>
            ) : (
              <ComposedChart
                data={prayerCorrelation.waqtPatterns}
                margin={{ top: 10, right: 16, left: -8, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="waqt"
                  tick={{ fontSize: 11, fill: '#475569', fontWeight: 700 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                />
                <YAxis
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: '#475569', fontWeight: 700 }}
                  axisLine={{ stroke: '#cbd5e1' }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderRadius: '12px',
                    border: '1px solid #cbd5e1',
                    fontSize: '12px',
                    fontWeight: 700,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px', fontWeight: 700 }} />
                <Bar
                  dataKey="onTimeFrequencyPct"
                  name="On-Time Prayer Frequency (%)"
                  fill="#0d9488"
                  radius={[6, 6, 0, 0]}
                />
                <Bar
                  dataKey="postSalahRevisionMinutes"
                  name="Post-Salah Quran Revision (Mins)"
                  fill="#0284c7"
                  radius={[6, 6, 0, 0]}
                />
                <Line
                  type="monotone"
                  dataKey="juzRetentionVelocityScore"
                  name="Juz Retention & Speed Score (/100)"
                  stroke="#d97706"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#d97706' }}
                />
              </ComposedChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>

      {/* High-Quality PDF Report Export Summary & 30-Parah Map Completion Status Preview */}
      {exportedReport && (
        <div
          id="student-progress-pdf-report-preview"
          data-testid="student-progress-pdf-report-preview"
          className="p-5 rounded-2xl bg-slate-50 border border-teal-200/90 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/80 pb-3">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-teal-800">
                <span className="font-extrabold uppercase tracking-wider">
                  High-Quality PDF Report Generated
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono font-bold" data-testid="pdf-report-id">
                  {exportedReport.report.reportId}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-slate-600" data-testid="pdf-report-filename">
                  {exportedReport.report.fileName}
                </span>
              </div>
              <h4 className="text-sm font-extrabold text-slate-900">
                {exportedReport.report.studentName} — 30-Parah (Juz 1–30) Map Completion Status &amp; Progress Report
              </h4>
              <p className="text-xs text-slate-500">
                Track: {exportedReport.report.course} · Supervising Tutor: {exportedReport.report.tutor} · Mastery: {exportedReport.report.completedParahs}/30 Juz ({exportedReport.report.completionPercentage}%)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="download-pdf-again-btn"
                onClick={() => generateAndDownloadStudentProgressPdf(exportedReport.report)}
                className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold flex items-center gap-1.5 transition whitespace-nowrap"
              >
                <i className="fa-solid fa-download"></i>
                <span>Download PDF Again</span>
              </button>
              <button
                type="button"
                data-testid="close-pdf-preview-btn"
                onClick={() => setExportedReport(null)}
                className="px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold transition whitespace-nowrap"
              >
                Dismiss
              </button>
            </div>
          </div>

          {/* 30-Parah Completion Status Breakdown Grid in PDF Report */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-extrabold text-slate-800">
                Included 30-Parah (Juz) Map Completion Status ({exportedReport.report.completedParahs} Completed · Juz {exportedReport.report.inProgressParah} In Progress · {exportedReport.report.remainingParahs} Upcoming)
              </span>
              <span className="text-slate-500 font-semibold tabular-nums">
                Weekly Frequency: {exportedReport.report.weeklySessionAverage} sessions/wk ({exportedReport.report.totalMonthSessions}/mo)
              </span>
            </div>

            <div
              data-testid="pdf-report-30-parah-status-grid"
              className="grid grid-cols-5 sm:grid-cols-10 lg:grid-cols-15 gap-1.5"
            >
              {exportedReport.report.parahMapStatuses.map((item) => (
                <div
                  key={item.juzNumber}
                  data-testid={`pdf-parah-status-${item.juzNumber}`}
                  data-status={item.status}
                  className={`p-2 rounded-xl border text-center space-y-0.5 ${
                    item.status === 'Completed'
                      ? 'bg-teal-600 text-white border-teal-700'
                      : item.status === 'In Progress'
                      ? 'bg-amber-400 text-slate-900 border-amber-500 font-extrabold'
                      : 'bg-white text-slate-500 border-slate-200'
                  }`}
                >
                  <div className="text-[11px] font-extrabold tabular-nums">
                    Juz {item.juzNumber}
                  </div>
                  <div className="text-[9px] font-bold uppercase tracking-tight">
                    {item.status}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

let dashboardRoot: Root | null = null;

export function mountStudentProgressDashboard(): void {
  const container = document.getElementById('student-progress-recharts-root');
  if (!container) return;
  if (!dashboardRoot) {
    dashboardRoot = createRoot(container);
  }
  dashboardRoot.render(<StudentProgressDashboard />);
}

