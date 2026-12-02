import React, { useEffect, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  buildStudentDailyStreakSummary,
  incrementStudentDailyStreak,
  type DiaryEntry,
  type StreakDayActivityNode,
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
  consecutiveLessonDays?: number;
  longestStreakDays?: number;
  extraDailyRecitations?: number;
  extraLoggedLessons?: number;
  dailyAttendanceStatus?: string;
  todayStreakLogged?: boolean;
  completedPillarsToday?: Array<'Sabaq' | 'Sabqi' | 'Manzil'>;
  schedule?: Array<{ day: string; topic: string }>;
  diary?: DiaryEntry[];
}

declare global {
  interface Window {
    refreshStudentDailyStreak?: () => void;
    focusStudentDailyStreak?: () => void;
  }
}

export const StudentDailyStreak: React.FC = () => {
  const [tick, setTick] = useState(0);
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(13); // Today (index 13 in 14-day timeline)
  const [streakBannerMsg, setStreakBannerMsg] = useState<string | null>(null);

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
      consecutiveLessonDays: 12,
      longestStreakDays: 15,
      extraDailyRecitations: 0,
      extraLoggedLessons: 0,
      schedule: [],
      diary: [],
    };

  const streakSummary = buildStudentDailyStreakSummary({
    id: student.id,
    name: student.name,
    course: student.course,
    tutor: student.tutor,
    completedParahs: student.completedParahs,
    consecutiveLessonDays: student.consecutiveLessonDays,
    longestStreakDays: student.longestStreakDays,
    extraDailyRecitations: student.extraDailyRecitations,
    extraLoggedLessons: student.extraLoggedLessons,
    dailyAttendanceStatus: student.dailyAttendanceStatus,
    todayStreakLogged: student.todayStreakLogged,
    completedPillarsToday: student.completedPillarsToday,
  });

  const inspectedDayNode: StreakDayActivityNode =
    streakSummary.activityTimeline14d[selectedDayIdx] ||
    streakSummary.activityTimeline14d[streakSummary.activityTimeline14d.length - 1];

  useEffect(() => {
    const handlePortalUpdate = () => setTick((t) => t + 1);
    window.addEventListener('noorly:student-portal-updated', handlePortalUpdate);
    window.refreshStudentDailyStreak = handlePortalUpdate;
    window.focusStudentDailyStreak = () => {
      const el = document.getElementById('student-daily-streak-root');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    return () => {
      window.removeEventListener('noorly:student-portal-updated', handlePortalUpdate);
    };
  }, []);

  const handleSelectStudent = (idx: number) => {
    setStreakBannerMsg(null);
    setSelectedDayIdx(13);
    if (typeof window.selectSiblingAccount === 'function') {
      window.selectSiblingAccount(idx);
    } else if (window.APP_STATE) {
      window.APP_STATE.activeSiblingIndex = idx;
    }
    setTick((t) => t + 1);
  };

  const handleLogDailyLearningStreak = () => {
    const currentSiblings: SiblingProfile[] = Array.isArray(window.FAMILY_SIBLINGS)
      ? window.FAMILY_SIBLINGS
      : [];
    const currentIdx = window.APP_STATE?.activeSiblingIndex ?? 0;
    const targetStudent = currentSiblings[currentIdx] || currentSiblings[0] || student;

    const result = incrementStudentDailyStreak(targetStudent);
    Object.assign(targetStudent, result.updatedStudent);

    window.saveAcademyStateToStorage?.();
    window.dispatchEvent(new CustomEvent('noorly:student-portal-updated'));

    if (result.newlyUnlockedTiers.length > 0) {
      const tierNames = result.newlyUnlockedTiers.map((t) => `'${t.title}'`).join(' & ');
      const msg = `MashaAllah! ${targetStudent.name} reached a ${result.afterSummary.currentStreakDays}-Day Streak and unlocked ${tierNames}!`;
      setStreakBannerMsg(msg);
      window.showToast?.(msg, 'teal');
    } else {
      const msg = `Logged daily learning streak for ${targetStudent.name} — now at ${result.afterSummary.currentStreakDays} consecutive days!`;
      setStreakBannerMsg(msg);
      window.showToast?.(msg, 'teal');
    }

    setSelectedDayIdx(13);
    setTick((t) => t + 1);
  };

  const handleToggleDailyPillar = (pillar: 'Sabaq' | 'Sabqi' | 'Manzil') => {
    const currentSiblings: SiblingProfile[] = Array.isArray(window.FAMILY_SIBLINGS)
      ? window.FAMILY_SIBLINGS
      : [];
    const currentIdx = window.APP_STATE?.activeSiblingIndex ?? 0;
    const targetStudent = currentSiblings[currentIdx] || currentSiblings[0] || student;

    const result = incrementStudentDailyStreak(targetStudent, pillar);
    Object.assign(targetStudent, result.updatedStudent);

    window.saveAcademyStateToStorage?.();
    window.dispatchEvent(new CustomEvent('noorly:student-portal-updated'));
    setTick((t) => t + 1);
  };

  return (
    <section
      id="student-daily-streak"
      data-testid="student-daily-streak"
      data-render-tick={tick}
      className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-soft space-y-5"
    >
      {/* Top Header & Primary Streak Action */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="flex items-start sm:items-center gap-3.5">
          {/* Flame Emblem SVG */}
          <div className="w-13 h-13 rounded-2xl bg-amber-50 border border-amber-200/90 flex items-center justify-center shrink-0">
            <svg
              className="w-7 h-7 text-amber-600"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M12.83 2.18a1 1 0 0 0-1.66 0C8.83 5.68 6 9.31 6 13.5A6 6 0 0 0 18 13.5c0-1.88-.73-3.71-1.84-5.32a.75.75 0 0 0-1.26.07c-.41.73-.96 1.32-1.57 1.71-.14-2.61-.89-5.35-2.5-7.78ZM12 19.5a3.5 3.5 0 0 1-3.5-3.5c0-1.53.97-3.04 2.38-4.53.68 1.24 1.62 2.26 2.84 2.91.5.27.78.8.78 1.37A3.75 3.75 0 0 1 12 19.5Z" />
            </svg>
          </div>

          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-extrabold uppercase tracking-wider text-amber-700">
                Daily Consecutive Learning Streak
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Student: <strong className="text-slate-900">{streakSummary.studentName}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span
                data-testid="streak-current-tier-label"
                className="font-bold text-teal-700"
              >
                Tier: {streakSummary.currentTierTitle}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-slate-600 tabular-nums">
                {streakSummary.streakFreezeShields} Streak Shield{streakSummary.streakFreezeShields > 1 ? 's' : ''} Active
              </span>
            </div>

            <h3 className="text-lg font-extrabold text-slate-900">
              {streakSummary.currentStreakDays}-Day Consecutive Quran Learning Streak
            </h3>
            <p className="text-xs text-slate-500">
              Track daily Sabaq, Sabqi, and Manzil learning consistency across a 14-day timeline and unlock academy streak milestones.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Today's 3-Pillar Quick Toggles */}
          <div
            className="bg-slate-100 p-1 rounded-xl inline-flex items-center gap-1"
            role="group"
            aria-label="Today's completed Quran learning pillars"
          >
            {(['Sabaq', 'Sabqi', 'Manzil'] as const).map((pillar) => {
              const isDone = streakSummary.completedPillarsToday.includes(pillar);
              return (
                <button
                  key={pillar}
                  type="button"
                  data-testid={`streak-pillar-btn-${pillar.toLowerCase()}`}
                  onClick={() => handleToggleDailyPillar(pillar)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer flex items-center gap-1 ${
                    isDone
                      ? 'bg-white text-teal-700 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <span>{isDone ? '✓' : '○'}</span>
                  <span>{pillar}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            id="streak-log-daily-learning-btn"
            data-testid="streak-log-daily-learning-btn"
            onClick={handleLogDailyLearningStreak}
            className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold shadow-xs flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer"
          >
            <i className="fa-solid fa-fire"></i>
            <span>Log Today&apos;s Learning Streak (+1 Day)</span>
          </button>
        </div>
      </div>

      {/* Celebration Feedback Banner */}
      {streakBannerMsg && (
        <div
          data-testid="streak-feedback-banner"
          className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200 flex items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-center gap-2 font-extrabold text-amber-950">
            <i className="fa-solid fa-fire-flame-curved text-amber-600 text-sm"></i>
            <span>{streakBannerMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setStreakBannerMsg(null)}
            className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 font-bold text-[11px] whitespace-nowrap cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Student Switcher & Next Milestone Progress Bar */}
      <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold text-slate-600 mr-1">
            Student Streak Profile:
          </span>
          {siblings.map((sib, idx) => {
            const isSelected = idx === activeIdx;
            const sibStreak = buildStudentDailyStreakSummary({
              id: sib.id,
              name: sib.name,
              completedParahs: sib.completedParahs,
              consecutiveLessonDays: sib.consecutiveLessonDays,
              extraDailyRecitations: sib.extraDailyRecitations,
              extraLoggedLessons: sib.extraLoggedLessons,
            });
            return (
              <button
                key={sib.id}
                type="button"
                data-testid={`streak-select-student-${sib.id}`}
                onClick={() => handleSelectStudent(idx)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  isSelected
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'bg-white text-slate-700 border border-slate-200 hover:border-teal-300'
                }`}
              >
                <span>{sib.name}</span>
                <span
                  className={`tabular-nums text-[11px] font-extrabold ${
                    isSelected ? 'text-amber-200' : 'text-amber-700'
                  }`}
                >
                  ({sibStreak.currentStreakDays}d Streak)
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex-1 max-w-md space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-slate-700">
              Next Goal: <strong className="text-slate-900">{streakSummary.nextMilestoneTitle}</strong>
            </span>
            <span
              className="text-amber-800 tabular-nums"
              data-testid="streak-next-milestone-summary"
            >
              {streakSummary.currentStreakDays} / {streakSummary.nextMilestoneTargetDays} Days ({streakSummary.daysToNextMilestone === 0 ? 'Goal Met!' : `${streakSummary.daysToNextMilestone}d left`})
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
            <div
              className="bg-amber-500 h-full transition-all duration-200 rounded-full"
              style={{ width: `${streakSummary.nextMilestoneProgressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* 4 Streak KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200/70 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
            Current Daily Streak
          </span>
          <div className="flex items-baseline justify-between gap-2 tabular-nums">
            <span
              className="text-xl font-extrabold text-slate-900"
              data-testid="streak-kpi-current-days"
            >
              {streakSummary.currentStreakDays} Days
            </span>
            <span className="text-xs font-extrabold text-amber-800">
              {streakSummary.isTodayStreakCompleted ? 'Today Active ✓' : 'Pending Today'}
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            Consecutive daily Quran recitation &amp; revision
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-teal-50/60 border border-teal-200/70 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
            Personal Best Streak
          </span>
          <div className="flex items-baseline justify-between gap-2 tabular-nums">
            <span
              className="text-xl font-extrabold text-slate-900"
              data-testid="streak-kpi-longest-days"
            >
              {streakSummary.longestStreakDays} Days
            </span>
            <span className="text-xs font-extrabold text-teal-700">
              Record
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            Protected by {streakSummary.streakFreezeShields} Sabbath/Travel Freeze Shield{streakSummary.streakFreezeShields > 1 ? 's' : ''}
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-sky-50/60 border border-sky-200/70 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
            14-Day Learning Volume
          </span>
          <div className="flex items-baseline justify-between gap-2 tabular-nums">
            <span
              className="text-xl font-extrabold text-slate-900"
              data-testid="streak-kpi-14d-minutes"
            >
              {streakSummary.totalMinutes14d} mins
            </span>
            <span className="text-xs font-extrabold text-sky-700">
              {streakSummary.totalAyahs14d} Ayahs
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            Cumulative recitation time over last 14 days
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200/70 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            Today&apos;s Learning Pillars
          </span>
          <div className="flex items-baseline justify-between gap-2 tabular-nums">
            <span
              className="text-xl font-extrabold text-slate-900"
              data-testid="streak-kpi-pillars-count"
            >
              {streakSummary.completedPillarsToday.length} / 3 Pillars
            </span>
            <span className="text-xs font-extrabold text-emerald-700">
              {streakSummary.completedPillarsToday.join(' · ')}
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            Sabaq (New), Sabqi (Recent) &amp; Manzil (Old)
          </p>
        </div>
      </div>

      {/* 14-Day Consecutive Activity Visual Strip & Milestone Ladder */}
      <div className="grid lg:grid-cols-12 gap-5">
        {/* Left 7 Cols: 14-Day Interactive Learning Activity Strip */}
        <div className="lg:col-span-7 p-4 sm:p-5 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-extrabold text-slate-900">
                14-Day Consecutive Learning Activity Map
              </h4>
              <p className="text-xs text-slate-500">
                Select any day below to inspect recitation duration, Ayahs completed, and daily pillars.
              </p>
            </div>
            <span className="text-xs font-bold text-teal-700 tabular-nums">
              {streakSummary.activityTimeline14d.filter((d) => d.completed).length} / 14 Active Days
            </span>
          </div>

          <div
            data-testid="streak-14day-activity-strip"
            className="grid grid-cols-7 gap-2"
          >
            {streakSummary.activityTimeline14d.map((node) => {
              const isSelected = node.dayIndex === inspectedDayNode.dayIndex;
              return (
                <button
                  key={node.dayIndex}
                  type="button"
                  data-testid={`streak-day-node-${node.dayIndex}`}
                  data-completed={String(node.completed)}
                  onClick={() => setSelectedDayIdx(node.dayIndex)}
                  className={`p-2 rounded-xl border text-center transition cursor-pointer flex flex-col items-center justify-between gap-1 ${
                    node.isToday
                      ? 'bg-amber-50 border-amber-400 text-slate-900'
                      : node.completed
                      ? 'bg-white border-teal-200 text-slate-800 hover:border-teal-400'
                      : 'bg-slate-100/80 border-slate-200/70 text-slate-400'
                  } ${isSelected ? 'ring-2 ring-teal-500/40' : ''}`}
                >
                  <span className="text-[10px] font-bold uppercase tracking-tight">
                    {node.dayShort}
                  </span>
                  <span
                    className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-extrabold ${
                      node.isToday && node.completed
                        ? 'bg-amber-500 text-slate-950'
                        : node.completed
                        ? 'bg-teal-600 text-white'
                        : 'bg-slate-200 text-slate-500'
                    }`}
                  >
                    {node.completed ? '✓' : '–'}
                  </span>
                  <span className="text-[10px] font-semibold tabular-nums">
                    {node.dateLabel}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Selected Day Detail Bar */}
          <div
            data-testid="streak-selected-day-detail"
            className="p-3.5 rounded-xl bg-white border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
          >
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-extrabold text-slate-900">
                  {inspectedDayNode.dayShort} · {inspectedDayNode.dateLabel}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={`font-bold ${
                    inspectedDayNode.completed ? 'text-teal-700' : 'text-slate-500'
                  }`}
                >
                  {inspectedDayNode.completed ? 'Streak Verified ✓' : 'Rest / Freeze Day'}
                </span>
              </div>
              <p className="text-slate-500">
                {inspectedDayNode.completed
                  ? `Pillars Completed: ${inspectedDayNode.pillarsCompleted.join(', ')}`
                  : 'Streak protected by Academy Freeze Shield'}
              </p>
            </div>
            <div className="flex items-center gap-3 tabular-nums font-extrabold text-slate-800 shrink-0">
              <span>{inspectedDayNode.minutesLearned} mins</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="text-teal-700">{inspectedDayNode.ayahsRecited} Ayahs</span>
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Streak Milestone Tiers Ladder */}
        <div className="lg:col-span-5 p-4 sm:p-5 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-extrabold text-slate-900">
                Streak Milestone Tiers
              </h4>
              <p className="text-xs text-slate-500">
                Consecutive learning milestones from 3 days to 30 days
              </p>
            </div>
            <span className="text-xs font-extrabold text-amber-800 tabular-nums">
              {streakSummary.milestoneTiers.filter((t) => t.unlocked).length} / {streakSummary.milestoneTiers.length} Unlocked
            </span>
          </div>

          <div
            data-testid="streak-milestone-tiers-list"
            className="space-y-2"
          >
            {streakSummary.milestoneTiers.map((tier) => (
              <div
                key={tier.targetDays}
                data-testid={`streak-tier-item-${tier.targetDays}`}
                data-unlocked={String(tier.unlocked)}
                className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                  tier.unlocked
                    ? 'bg-white border-teal-200/90'
                    : 'bg-slate-100/70 border-slate-200/70'
                }`}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-extrabold text-slate-900">
                      {tier.title}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="font-quran text-xs text-teal-700">
                      {tier.arabicTitle}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    {tier.unlocked
                      ? `Completed ${tier.targetDays}-day streak (+${tier.rewardPoints} pts)`
                      : `${tier.daysRemaining} more consecutive day${tier.daysRemaining === 1 ? '' : 's'} needed (+${tier.rewardPoints} pts)`}
                  </div>
                </div>

                <span
                  className={`text-[11px] font-extrabold tabular-nums shrink-0 ${
                    tier.unlocked ? 'text-teal-700' : 'text-amber-800'
                  }`}
                >
                  {tier.unlocked ? '✓ Unlocked' : `${tier.progressPct}%`}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

let studentDailyStreakRoot: Root | null = null;

export function mountStudentDailyStreak(): void {
  const container = document.getElementById('student-daily-streak-root');
  if (!container) return;
  if (!studentDailyStreakRoot) {
    studentDailyStreakRoot = createRoot(container);
  }
  studentDailyStreakRoot.render(<StudentDailyStreak />);
}

export default StudentDailyStreak;
