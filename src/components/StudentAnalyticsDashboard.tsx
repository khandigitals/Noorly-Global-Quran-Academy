import React, { useEffect, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  ComposedChart,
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
  buildStudentDailyRecitationAndParahAnalytics,
  type DiaryEntry,
} from '../utils/academyLogic';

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
  extraDailyRecitations?: number;
  consecutiveLessonDays?: number;
  schedule?: Array<{ day: string; topic: string }>;
  diary?: DiaryEntry[];
}

declare global {
  interface Window {
    refreshStudentAnalyticsDashboard?: () => void;
    focusStudentAnalyticsDashboard?: () => void;
  }
}

export const StudentAnalyticsDashboard: React.FC = () => {
  const [tick, setTick] = useState(0);
  const [recitationRange, setRecitationRange] = useState<'7d' | '14d'>('7d');
  const [recitationMetric, setRecitationMetric] = useState<'sessions' | 'minutes'>('sessions');
  const [parahRange, setParahRange] = useState<'6m' | '3m'>('6m');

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
      extraDailyRecitations: 0,
      consecutiveLessonDays: 12,
      schedule: [],
      diary: [],
    };

  const analytics = buildStudentDailyRecitationAndParahAnalytics({
    id: student.id,
    name: student.name,
    course: student.course,
    tutor: student.tutor,
    completedParahs: student.completedParahs,
    inProgressParah: student.inProgressParah,
    scheduleCount: student.schedule?.length || 3,
    diaryEntries: student.diary || [],
    extraLoggedLessons: student.extraLoggedLessons || 0,
    extraDailyRecitations: student.extraDailyRecitations || 0,
    consecutiveLessonDays: student.consecutiveLessonDays,
  });

  const displayedDailyRecitation =
    recitationRange === '7d' ? analytics.dailyRecitation7d : analytics.dailyRecitation14d;

  const displayedParahTimeline =
    parahRange === '3m'
      ? analytics.parahProgressTimeline.slice(-3)
      : analytics.parahProgressTimeline;

  useEffect(() => {
    const handlePortalUpdate = () => setTick((t) => t + 1);
    window.addEventListener('noorly:student-portal-updated', handlePortalUpdate);
    window.refreshStudentAnalyticsDashboard = handlePortalUpdate;
    window.focusStudentAnalyticsDashboard = () => {
      const el = document.getElementById('student-analytics-dashboard-root');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    return () => {
      window.removeEventListener('noorly:student-portal-updated', handlePortalUpdate);
    };
  }, []);

  const handleSelectStudent = (idx: number) => {
    if (typeof window.selectSiblingAccount === 'function') {
      window.selectSiblingAccount(idx);
    } else if (window.APP_STATE) {
      window.APP_STATE.activeSiblingIndex = idx;
    }
    setTick((t) => t + 1);
  };

  const handleLogDailyRecitation = () => {
    student.extraDailyRecitations = (student.extraDailyRecitations || 0) + 1;
    student.consecutiveLessonDays = (student.consecutiveLessonDays || analytics.activeStreakDays) + 1;
    window.saveAcademyStateToStorage?.();
    window.dispatchEvent(new CustomEvent('noorly:student-portal-updated'));
    window.showToast?.(
      `Logged daily Quran recitation for ${student.name} (${analytics.todayRecitationCount + 1} recitations today)!`,
      'teal'
    );
    setTick((t) => t + 1);
  };

  const handleAdvanceParahProgress = () => {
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

  return (
    <section
      id="student-analytics-dashboard"
      data-testid="student-analytics-dashboard"
      data-render-tick={tick}
      className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-soft space-y-5"
    >
      {/* Top Header & Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-extrabold uppercase tracking-wider text-teal-700">
              Student Analytics Dashboard
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Student: <strong className="text-slate-900">{analytics.studentName}</strong> ({analytics.course})
            </span>
            <span aria-hidden="true">·</span>
            <span>Supervising Ustadh: {analytics.tutor}</span>
          </div>
          <h3 className="text-lg font-extrabold text-slate-900">
            Daily Recitation Frequency &amp; 30-Parah Progress Over Time
          </h3>
          <p className="text-xs text-slate-500">
            Real-time Recharts visualization of daily Sabaq, Sabqi &amp; Manzil recitation cadence alongside cumulative 30-Parah (Juz) mastery over time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            id="analytics-log-daily-recitation-btn"
            data-testid="analytics-log-daily-recitation-btn"
            onClick={handleLogDailyRecitation}
            className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold shadow-xs flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer"
          >
            <i className="fa-solid fa-microphone-lines"></i>
            <span>Log Today&apos;s Recitation (+1)</span>
          </button>

          <button
            type="button"
            id="analytics-advance-parah-btn"
            data-testid="analytics-advance-parah-btn"
            onClick={handleAdvanceParahProgress}
            className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold shadow-xs flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer"
          >
            <i className="fa-solid fa-book-quran"></i>
            <span>Advance 30-Parah ({Math.min(30, analytics.completedParahs + 1)}/30)</span>
          </button>
        </div>
      </div>

      {/* Student Switcher & 30-Parah Progress Meter */}
      <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold text-slate-600 mr-1">
            Active Student Profile:
          </span>
          {siblings.map((sib, idx) => {
            const isSelected = idx === activeIdx;
            const pct = Math.round(((sib.completedParahs || 0) / 30) * 100);
            return (
              <button
                key={sib.id}
                type="button"
                data-testid={`analytics-select-student-${sib.id}`}
                onClick={() => handleSelectStudent(idx)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  isSelected
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'bg-white text-slate-700 border border-slate-200 hover:border-teal-300'
                }`}
              >
                <span>{sib.name}</span>
                <span
                  className={`tabular-nums text-[11px] ${
                    isSelected ? 'text-teal-100' : 'text-teal-700'
                  }`}
                >
                  ({sib.completedParahs}/30 Parahs · {pct}%)
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex-1 max-w-md space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-slate-700">
              30-Parah Completion Trajectory
            </span>
            <span
              className="text-teal-700 tabular-nums"
              data-testid="analytics-parah-meter-summary"
            >
              {analytics.completedParahs}/30 Completed ({analytics.completionPercentage}%) · Parah {analytics.inProgressParah} Active
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden flex">
            <div
              className="bg-teal-600 h-full transition-all duration-200"
              style={{ width: `${analytics.completionPercentage}%` }}
            />
            {analytics.completedParahs < 30 && (
              <div
                className="bg-amber-400 h-full transition-all duration-200"
                style={{ width: '3.33%' }}
              />
            )}
          </div>
        </div>
      </div>

      {/* 4 Key Performance Indicators */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-teal-50/60 border border-teal-200/70 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
            Daily Recitation Average
          </span>
          <div className="flex items-baseline justify-between gap-2 tabular-nums">
            <span
              className="text-xl font-extrabold text-slate-900"
              data-testid="analytics-kpi-daily-avg"
            >
              {analytics.dailyAverageRecitations} / day
            </span>
            <span
              className="text-xs font-extrabold text-teal-700"
              data-testid="analytics-kpi-today-count"
            >
              Today: {analytics.todayRecitationCount}
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            {analytics.totalRecitations7d} recitations in last 7 days ({analytics.totalRecitations14d} in 14d)
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-sky-50/60 border border-sky-200/70 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
            Weekly Recitation Time
          </span>
          <div className="flex items-baseline justify-between gap-2 tabular-nums">
            <span
              className="text-xl font-extrabold text-slate-900"
              data-testid="analytics-kpi-weekly-minutes"
            >
              {analytics.totalRecitationMinutes7d} mins
            </span>
            <span className="text-xs font-extrabold text-sky-700">
              {analytics.activeStreakDays}-Day Streak
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            Sabaq, Sabqi &amp; Manzil combined audio &amp; live sessions
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200/70 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            30-Parah Progress
          </span>
          <div className="flex items-baseline justify-between gap-2 tabular-nums">
            <span
              className="text-xl font-extrabold text-slate-900"
              data-testid="analytics-kpi-completed-parahs"
            >
              {analytics.completedParahs} / 30 Parahs
            </span>
            <span
              className="text-xs font-extrabold text-emerald-700"
              data-testid="analytics-kpi-completion-pct"
            >
              {analytics.completionPercentage}%
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            Parah {analytics.inProgressParah} in progress · {analytics.remainingParahs} remaining
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200/70 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
            Projected 30-Parah Khatam
          </span>
          <div className="flex items-baseline justify-between gap-2 tabular-nums">
            <span className="text-xl font-extrabold text-slate-900">
              {analytics.estimatedMonthsToFinish30Parah === 0
                ? 'Khatam Complete!'
                : `~${analytics.estimatedMonthsToFinish30Parah} Months`}
            </span>
            <span className="text-xs font-extrabold text-amber-800">
              Mumtaz Cadence
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            Based on current daily recitation &amp; revision velocity
          </p>
        </div>
      </div>

      {/* Recharts 2-Column Visualization Grid */}
      <div className="grid lg:grid-cols-12 gap-5">
        {/* Chart 1: Daily Recitation Frequency Over Time */}
        <div
          data-testid="analytics-daily-recitation-chart-card"
          className="lg:col-span-6 p-4 sm:p-5 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-extrabold text-slate-900">
                Daily Recitation Frequency ({recitationRange === '7d' ? 'Last 7 Days' : 'Last 14 Days'})
              </h4>
              <p className="text-xs text-slate-500">
                {recitationMetric === 'sessions'
                  ? 'Daily Sabaq, Sabqi & Manzil recitation sessions vs. daily target'
                  : 'Daily recitation duration (minutes) and total Quranic Ayahs recited'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <div
                className="bg-white p-1 rounded-xl border border-slate-200 inline-flex gap-1"
                role="group"
                aria-label="Daily recitation date window"
              >
                <button
                  type="button"
                  data-testid="analytics-recitation-range-7d"
                  onClick={() => setRecitationRange('7d')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition whitespace-nowrap cursor-pointer ${
                    recitationRange === '7d'
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  7-Day
                </button>
                <button
                  type="button"
                  data-testid="analytics-recitation-range-14d"
                  onClick={() => setRecitationRange('14d')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition whitespace-nowrap cursor-pointer ${
                    recitationRange === '14d'
                      ? 'bg-teal-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  14-Day
                </button>
              </div>

              <div
                className="bg-white p-1 rounded-xl border border-slate-200 inline-flex gap-1"
                role="group"
                aria-label="Daily recitation metric mode"
              >
                <button
                  type="button"
                  data-testid="analytics-recitation-metric-sessions"
                  onClick={() => setRecitationMetric('sessions')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition whitespace-nowrap cursor-pointer ${
                    recitationMetric === 'sessions'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sessions
                </button>
                <button
                  type="button"
                  data-testid="analytics-recitation-metric-minutes"
                  onClick={() => setRecitationMetric('minutes')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition whitespace-nowrap cursor-pointer ${
                    recitationMetric === 'minutes'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Mins &amp; Ayahs
                </button>
              </div>
            </div>
          </div>

          <div className="w-full h-[265px] bg-white rounded-xl p-2.5 border border-slate-200/70">
            <ResponsiveContainer width="100%" height={240}>
              {recitationMetric === 'sessions' ? (
                <ComposedChart
                  data={displayedDailyRecitation}
                  margin={{ top: 10, right: 14, left: -14, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="dayLabel"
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
                    name="Sabaq (New)"
                    stackId="dailyRecitation"
                    fill="#0d9488"
                    radius={[0, 0, 0, 0]}
                  />
                  <Bar
                    dataKey="sabqiSessions"
                    name="Sabqi (Recent)"
                    stackId="dailyRecitation"
                    fill="#0284c7"
                    radius={[0, 0, 0, 0]}
                  />
                  <Bar
                    dataKey="manzilSessions"
                    name="Manzil (Revision)"
                    stackId="dailyRecitation"
                    fill="#d97706"
                    radius={[6, 6, 0, 0]}
                  />
                  <Line
                    type="monotone"
                    dataKey="totalRecitations"
                    name="Total Daily Recitations"
                    stroke="#0f172a"
                    strokeWidth={2.3}
                    dot={{ r: 3.5, fill: '#0f172a' }}
                  />
                </ComposedChart>
              ) : (
                <ComposedChart
                  data={displayedDailyRecitation}
                  margin={{ top: 10, right: 14, left: -10, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="dayLabel"
                    tick={{ fontSize: 11, fill: '#475569', fontWeight: 700 }}
                    axisLine={{ stroke: '#cbd5e1' }}
                  />
                  <YAxis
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
                    dataKey="recitationMinutes"
                    name="Recitation Duration (Mins)"
                    fill="#0d9488"
                    radius={[6, 6, 0, 0]}
                  />
                  <Line
                    type="monotone"
                    dataKey="ayahsRecited"
                    name="Ayahs Recited"
                    stroke="#0284c7"
                    strokeWidth={2.4}
                    dot={{ r: 3.5, fill: '#0284c7' }}
                  />
                </ComposedChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: 30-Parah Progress Over Time */}
        <div
          data-testid="analytics-30parah-progress-chart-card"
          className="lg:col-span-6 p-4 sm:p-5 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-extrabold text-slate-900">
                30-Parah (Juz) Progress Over Time ({parahRange === '6m' ? '6-Month Trajectory' : '3-Month Trajectory'})
              </h4>
              <p className="text-xs text-slate-500">
                Cumulative completed Parahs out of 30 vs. target academy curriculum trajectory
              </p>
            </div>

            <div
              className="bg-white p-1 rounded-xl border border-slate-200 inline-flex gap-1 shrink-0"
              role="group"
              aria-label="30-Parah timeline range"
            >
              <button
                type="button"
                data-testid="analytics-parah-range-6m"
                onClick={() => setParahRange('6m')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition whitespace-nowrap cursor-pointer ${
                  parahRange === '6m'
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                6 Months
              </button>
              <button
                type="button"
                data-testid="analytics-parah-range-3m"
                onClick={() => setParahRange('3m')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition whitespace-nowrap cursor-pointer ${
                  parahRange === '3m'
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                3 Months
              </button>
            </div>
          </div>

          <div className="w-full h-[265px] bg-white rounded-xl p-2.5 border border-slate-200/70">
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart
                data={displayedParahTimeline}
                margin={{ top: 10, right: 16, left: -12, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="analyticsParahDoneGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0d9488" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#0d9488" stopOpacity={0.04} />
                  </linearGradient>
                  <linearGradient id="analyticsParahTargetGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0284c7" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#0284c7" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis
                  dataKey="period"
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
                    value: '30-Parah Khatam Target',
                    position: 'insideTopRight',
                    fill: '#0f766e',
                    fontSize: 10,
                    fontWeight: 700,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="completedParahs"
                  name="Completed Parahs (/30)"
                  stroke="#0d9488"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#analyticsParahDoneGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="targetParahs"
                  name="Target Pace (/30)"
                  stroke="#0284c7"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  fillOpacity={1}
                  fill="url(#analyticsParahTargetGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </section>
  );
};

let studentAnalyticsRoot: Root | null = null;

export function mountStudentAnalyticsDashboard(): void {
  const container = document.getElementById('student-analytics-dashboard-root');
  if (!container) return;
  if (!studentAnalyticsRoot) {
    studentAnalyticsRoot = createRoot(container);
  }
  studentAnalyticsRoot.render(<StudentAnalyticsDashboard />);
}

export default StudentAnalyticsDashboard;
