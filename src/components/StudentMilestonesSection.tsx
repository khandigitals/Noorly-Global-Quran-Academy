import React, { useEffect, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  computeStudentMilestones,
  applyStudentMilestoneAction,
  type DiaryEntry,
  type MilestoneTriggerAction,
  type StudentMilestoneBadge,
  type StudentMilestoneBadgeId,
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
  newlyMasteredJuzCount?: number;
  extraTajweedDrills?: number;
  extraLoggedLessons?: number;
  schedule?: Array<{ day: string; topic: string }>;
  diary?: DiaryEntry[];
}

declare global {
  interface Window {
    render30ParahMap?: () => void;
    triggerStudentMilestoneAction?: (action: MilestoneTriggerAction) => void;
    focusStudentMilestonesSection?: () => void;
  }
}

const BadgeVisualEmblem: React.FC<{
  badgeId: StudentMilestoneBadgeId;
  earned: boolean;
}> = ({ badgeId, earned }) => {
  const palette: Record<
    StudentMilestoneBadgeId,
    { outer: string; inner: string; stroke: string; accent: string }
  > = {
    'rising-star': {
      outer: earned ? '#FEF3C7' : '#F1F5F9',
      inner: earned ? '#D97706' : '#94A3B8',
      stroke: earned ? '#F59E0B' : '#CBD5E1',
      accent: earned ? '#FFFBEB' : '#E2E8F0',
    },
    'consistent-hifz': {
      outer: earned ? '#CCFBF1' : '#F1F5F9',
      inner: earned ? '#0D9488' : '#94A3B8',
      stroke: earned ? '#14B8A6' : '#CBD5E1',
      accent: earned ? '#F0FDFA' : '#E2E8F0',
    },
    'tajweed-master': {
      outer: earned ? '#E0F2FE' : '#F1F5F9',
      inner: earned ? '#0284C7' : '#94A3B8',
      stroke: earned ? '#38BDF8' : '#CBD5E1',
      accent: earned ? '#F0F9FF' : '#E2E8F0',
    },
    'new-juz-master': {
      outer: earned ? '#D1FAE5' : '#F1F5F9',
      inner: earned ? '#059669' : '#94A3B8',
      stroke: earned ? '#10B981' : '#CBD5E1',
      accent: earned ? '#ECFDF5' : '#E2E8F0',
    },
    'half-quran-hafiz': {
      outer: earned ? '#E0E7FF' : '#F1F5F9',
      inner: earned ? '#4F46E5' : '#94A3B8',
      stroke: earned ? '#6366F1' : '#CBD5E1',
      accent: earned ? '#EEF2FF' : '#E2E8F0',
    },
    'reflective-scholar': {
      outer: earned ? '#FFE4E6' : '#F1F5F9',
      inner: earned ? '#E11D48' : '#94A3B8',
      stroke: earned ? '#FB7185' : '#CBD5E1',
      accent: earned ? '#FFF1F2' : '#E2E8F0',
    },
  };

  const colors = palette[badgeId] || palette['rising-star'];

  return (
    <svg
      className="w-14 h-14 shrink-0 transition-transform duration-200 group-hover:scale-105"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      {/* Octagonal Islamic Geometric Medallion Base */}
      <polygon
        points="32,3 44,8 56,20 61,32 56,44 44,56 32,61 20,56 8,44 3,32 8,20 20,8"
        fill={colors.outer}
        stroke={colors.stroke}
        strokeWidth="2"
      />
      <circle
        cx="32"
        cy="32"
        r="21"
        fill={colors.inner}
        stroke={colors.accent}
        strokeWidth="1.75"
      />

      {badgeId === 'rising-star' && (
        <path
          d="M32 17L35.6 25.4L44.6 26.3L37.8 32.3L39.8 41.2L32 36.5L24.2 41.2L26.2 32.3L19.4 26.3L28.4 25.4L32 17Z"
          fill={colors.accent}
        />
      )}

      {badgeId === 'consistent-hifz' && (
        <g>
          <path
            d="M32 17C32 17 41 22.5 41 31.8C41 37.4 37 42 32 42C27 42 23 37.4 23 31.8C23 22.5 32 17 32 17Z"
            fill={colors.accent}
          />
          <path
            d="M28.5 32.5L31 35L36.5 29"
            stroke={colors.inner}
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}

      {badgeId === 'tajweed-master' && (
        <g stroke={colors.accent} strokeWidth="2.4" strokeLinecap="round">
          <line x1="22" y1="29" x2="22" y2="35" />
          <line x1="27" y1="23" x2="27" y2="41" />
          <line x1="32" y1="19" x2="32" y2="45" />
          <line x1="37" y1="24" x2="37" y2="40" />
          <line x1="42" y1="28" x2="42" y2="36" />
        </g>
      )}

      {badgeId === 'new-juz-master' && (
        <g>
          <path
            d="M23 23H31V41H23C21.9 41 21 40.1 21 39V25C21 23.9 21.9 23 23 23Z"
            fill={colors.accent}
          />
          <path
            d="M41 23H33V41H41C42.1 41 43 40.1 43 39V25C43 23.9 42.1 23 41 23Z"
            fill={colors.accent}
            fillOpacity="0.85"
          />
          <circle cx="32" cy="18" r="2.2" fill={colors.accent} />
        </g>
      )}

      {badgeId === 'half-quran-hafiz' && (
        <g>
          <path
            d="M20 38L23 25L29 31L32 21L35 31L41 25L44 38H20Z"
            fill={colors.accent}
          />
          <rect x="21" y="40" width="22" height="3" rx="1.5" fill={colors.accent} />
        </g>
      )}

      {badgeId === 'reflective-scholar' && (
        <g>
          <circle cx="32" cy="30" r="8" stroke={colors.accent} strokeWidth="2.3" />
          <path
            d="M29 30.2L31.2 32.4L35.8 27.8"
            stroke={colors.accent}
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M27 39H37"
            stroke={colors.accent}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </g>
      )}
    </svg>
  );
};

export const StudentMilestonesSection: React.FC = () => {
  const [tick, setTick] = useState(0);
  const [filter, setFilter] = useState<'all' | 'earned' | 'in-progress'>('all');
  const [selectedBadgeId, setSelectedBadgeId] = useState<StudentMilestoneBadgeId>('consistent-hifz');
  const [celebrationBanner, setCelebrationBanner] = useState<string | null>(null);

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
      newlyMasteredJuzCount: 3,
      extraTajweedDrills: 1,
      extraLoggedLessons: 0,
      schedule: [],
      diary: [],
    };

  const summary = computeStudentMilestones({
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

  const handleMilestoneAction = (action: MilestoneTriggerAction) => {
    const currentSiblings: SiblingProfile[] = Array.isArray(window.FAMILY_SIBLINGS)
      ? window.FAMILY_SIBLINGS
      : [];
    const currentIdx = window.APP_STATE?.activeSiblingIndex ?? 0;
    const targetStudent = currentSiblings[currentIdx] || currentSiblings[0] || student;

    const result = applyStudentMilestoneAction(targetStudent, action);

    Object.assign(targetStudent, result.updatedStudent);

    window.saveAcademyStateToStorage?.();
    window.render30ParahMap?.();
    window.dispatchEvent(new CustomEvent('noorly:student-portal-updated'));

    if (result.newlyUnlockedBadges.length > 0) {
      const unlockedTitles = result.newlyUnlockedBadges.map((b) => `'${b.title}'`).join(' & ');
      const firstNew = result.newlyUnlockedBadges[0];
      setSelectedBadgeId(firstNew.id);
      const msg = `MashaAllah! ${targetStudent.name} just earned the ${unlockedTitles} badge!`;
      setCelebrationBanner(msg);
      window.showToast?.(msg, 'teal');
    } else {
      let progressMsg = `Updated ${targetStudent.name}'s milestone progress!`;
      if (action === 'log_consecutive_day') {
        progressMsg = `Logged consecutive lesson day for ${targetStudent.name} (${result.afterSummary.consecutiveLessonDays} consecutive days)!`;
      } else if (action === 'complete_10_day_streak') {
        progressMsg = `${targetStudent.name} reached a ${result.afterSummary.consecutiveLessonDays}-day consecutive lesson streak!`;
      } else if (action === 'master_new_juz') {
        progressMsg = `${targetStudent.name} mastered Juz ${result.afterSummary.completedParahs}/30!`;
      } else if (action === 'complete_tajweed_drill') {
        progressMsg = `Recorded Mumtaz Tajweed & Self-Reflect completion for ${targetStudent.name}!`;
      }
      setCelebrationBanner(progressMsg);
      window.showToast?.(progressMsg, 'teal');
    }

    setTick((t) => t + 1);
  };

  useEffect(() => {
    const handlePortalUpdate = () => setTick((t) => t + 1);
    window.addEventListener('noorly:student-portal-updated', handlePortalUpdate);
    window.triggerStudentMilestoneAction = handleMilestoneAction;
    window.focusStudentMilestonesSection = () => {
      const el = document.getElementById('student-milestones-section-root');
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    return () => {
      window.removeEventListener('noorly:student-portal-updated', handlePortalUpdate);
    };
  });

  const handleSelectStudent = (idx: number) => {
    setCelebrationBanner(null);
    if (typeof window.selectSiblingAccount === 'function') {
      window.selectSiblingAccount(idx);
    } else if (window.APP_STATE) {
      window.APP_STATE.activeSiblingIndex = idx;
    }
    setTick((t) => t + 1);
  };

  const filteredBadges = summary.badges.filter((badge) => {
    if (filter === 'earned') return badge.earned;
    if (filter === 'in-progress') return !badge.earned;
    return true;
  });

  const inspectedBadge: StudentMilestoneBadge =
    summary.badges.find((b) => b.id === selectedBadgeId) || summary.badges[0];

  return (
    <section
      id="student-milestones-section"
      data-testid="student-milestones-section"
      data-render-tick={tick}
      className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-soft space-y-5"
    >
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-extrabold uppercase tracking-wider text-amber-700">
              Student Milestones &amp; Visual Badges
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Student: <strong className="text-slate-900">{summary.studentName}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>Rank: {summary.rankTitle}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums font-bold text-teal-700" data-testid="milestones-earned-summary">
              {summary.earnedCount} of {summary.totalBadges} Badges Earned ({summary.totalMilestonePoints} pts)
            </span>
          </div>
          <h3 className="text-lg font-extrabold text-slate-900">
            Student Milestones — Visual Achievement Badges &amp; Hifz Streaks
          </h3>
          <p className="text-xs text-slate-500">
            Earn visual badges like &lsquo;Rising Star&rsquo;, &lsquo;Consistent Hifz&rsquo;, and &lsquo;Tajweed Master&rsquo; by completing 10 days of consecutive lessons, mastering a new Juz, or achieving Mumtaz Tajweed recitations.
          </p>
        </div>

        {/* Interactive Milestone Achievement Triggers */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="milestone-log-streak-btn"
            onClick={() => handleMilestoneAction('log_consecutive_day')}
            className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 transition whitespace-nowrap"
          >
            <i className="fa-solid fa-fire"></i>
            <span>+1 Consecutive Lesson Day ({summary.consecutiveLessonDays}d)</span>
          </button>

          <button
            type="button"
            data-testid="milestone-complete-10day-streak-btn"
            onClick={() => handleMilestoneAction('complete_10_day_streak')}
            className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-extrabold shadow-xs flex items-center gap-1.5 transition whitespace-nowrap"
          >
            <i className="fa-solid fa-bolt"></i>
            <span>Complete 10-Day Streak</span>
          </button>

          <button
            type="button"
            data-testid="milestone-master-new-juz-btn"
            onClick={() => handleMilestoneAction('master_new_juz')}
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 transition whitespace-nowrap"
          >
            <i className="fa-solid fa-book-quran"></i>
            <span>Master New Juz ({Math.min(30, summary.completedParahs + 1)}/30)</span>
          </button>

          <button
            type="button"
            data-testid="milestone-complete-tajweed-btn"
            onClick={() => handleMilestoneAction('complete_tajweed_drill')}
            className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 transition whitespace-nowrap"
          >
            <i className="fa-solid fa-microphone-lines"></i>
            <span>Complete Tajweed Drill</span>
          </button>
        </div>
      </div>

      {/* Live Celebration / Unlock Banner */}
      {celebrationBanner && (
        <div
          data-testid="milestone-celebration-banner"
          className="p-3.5 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-center gap-2.5 font-extrabold text-teal-900">
            <i className="fa-solid fa-award text-base text-amber-500"></i>
            <span>{celebrationBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setCelebrationBanner(null)}
            className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 font-bold text-[11px] whitespace-nowrap"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Student Switcher & Filter Bar */}
      <div className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold text-slate-600 mr-1">
            Student Profile:
          </span>
          {siblings.map((sib, idx) => {
            const isSelected = idx === activeIdx;
            const sibMilestones = computeStudentMilestones({
              id: sib.id,
              name: sib.name,
              course: sib.course,
              tutor: sib.tutor,
              completedParahs: sib.completedParahs,
              inProgressParah: sib.inProgressParah,
              consecutiveLessonDays: sib.consecutiveLessonDays,
              newlyMasteredJuzCount: sib.newlyMasteredJuzCount,
              extraTajweedDrills: sib.extraTajweedDrills,
              extraLoggedLessons: sib.extraLoggedLessons,
              diaryEntries: sib.diary || [],
            });
            return (
              <button
                key={sib.id}
                type="button"
                data-testid={`milestone-select-student-${sib.id}`}
                onClick={() => handleSelectStudent(idx)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap ${
                  isSelected
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'bg-white text-slate-700 border border-slate-200 hover:border-teal-300'
                }`}
              >
                <span>{sib.name}</span>
                <span className={`tabular-nums text-[11px] ${isSelected ? 'text-teal-100' : 'text-amber-700'}`}>
                  ({sibMilestones.earnedCount}/{sibMilestones.totalBadges} Badges)
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="bg-slate-200/80 p-1 rounded-xl inline-flex gap-1"
            role="group"
            aria-label="Filter milestone badges"
          >
            <button
              type="button"
              data-testid="milestone-filter-all"
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                filter === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Badges ({summary.totalBadges})
            </button>
            <button
              type="button"
              data-testid="milestone-filter-earned"
              onClick={() => setFilter('earned')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                filter === 'earned'
                  ? 'bg-white text-teal-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Earned ({summary.earnedCount})
            </button>
            <button
              type="button"
              data-testid="milestone-filter-locked"
              onClick={() => setFilter('in-progress')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                filter === 'in-progress'
                  ? 'bg-white text-amber-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              In Progress ({summary.totalBadges - summary.earnedCount})
            </button>
          </div>
        </div>
      </div>

      {/* 4 Milestone KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200/70 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
            Visual Badges Earned
          </span>
          <div className="flex items-baseline justify-between gap-2 tabular-nums">
            <span className="text-xl font-extrabold text-slate-900" data-testid="milestone-kpi-earned-count">
              {summary.earnedCount} / {summary.totalBadges}
            </span>
            <span className="text-xs font-extrabold text-amber-800">
              {summary.completionPercentage}% Unlocked
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            {summary.totalMilestonePoints} Honor Points accumulated
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-teal-50/60 border border-teal-200/70 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
            Consecutive Lesson Streak
          </span>
          <div className="flex items-baseline justify-between gap-2 tabular-nums">
            <span className="text-xl font-extrabold text-slate-900" data-testid="milestone-kpi-streak-days">
              {summary.consecutiveLessonDays} Days
            </span>
            <span className="text-xs font-extrabold text-teal-700">
              {summary.consecutiveLessonDays >= 10 ? '10-Day Goal Met ✓' : `${10 - summary.consecutiveLessonDays}d to 10-Day Badge`}
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            Powers &lsquo;Rising Star&rsquo; &amp; &lsquo;Consistent Hifz&rsquo;
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200/70 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            Mastered Juz Milestones
          </span>
          <div className="flex items-baseline justify-between gap-2 tabular-nums">
            <span className="text-xl font-extrabold text-slate-900" data-testid="milestone-kpi-juz-count">
              {summary.completedParahs} / 30 Juz
            </span>
            <span className="text-xs font-extrabold text-emerald-700">
              {summary.completedParahs >= 15 ? 'Half-Quran ✓' : `${15 - summary.completedParahs} to Half-Quran`}
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            Powers &lsquo;Juz Voyager&rsquo; &amp; &lsquo;Half-Quran Guardian&rsquo;
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-sky-50/60 border border-sky-200/70 space-y-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
            Tajweed &amp; Reflection Mastery
          </span>
          <div className="flex items-baseline justify-between gap-2 tabular-nums">
            <span className="text-xl font-extrabold text-slate-900" data-testid="milestone-kpi-tajweed-count">
              {summary.tajweedMasteryScore} Mumtaz
            </span>
            <span className="text-xs font-extrabold text-sky-700">
              {summary.selfReflectCompletedCount} Reflections
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            Powers &lsquo;Tajweed Master&rsquo; &amp; &lsquo;Reflective Scholar&rsquo;
          </p>
        </div>
      </div>

      {/* Visual Badges Grid */}
      <div
        data-testid="student-milestones-badges-grid"
        className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4"
      >
        {filteredBadges.map((badge) => {
          const isSelected = badge.id === inspectedBadge.id;
          return (
            <div
              key={badge.id}
              data-testid={`milestone-badge-card-${badge.id}`}
              data-earned={String(badge.earned)}
              onClick={() => setSelectedBadgeId(badge.id)}
              className={`group p-5 rounded-2xl border transition cursor-pointer flex flex-col justify-between space-y-4 ${
                badge.earned
                  ? 'bg-white border-teal-200/90 shadow-xs hover:border-teal-400'
                  : 'bg-slate-50/75 border-slate-200/80 hover:border-slate-300'
              } ${isSelected ? 'ring-2 ring-teal-500/40' : ''}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <BadgeVisualEmblem badgeId={badge.id} earned={badge.earned} />
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      <span className="font-bold text-slate-600">{badge.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums font-bold text-amber-700">+{badge.points} pts</span>
                    </div>
                    <h4 className="text-base font-extrabold text-slate-900 mt-0.5">
                      {badge.title}
                    </h4>
                    <span className="font-quran text-sm text-teal-700 block">
                      {badge.arabicTitle}
                    </span>
                  </div>
                </div>

                <span
                  data-testid={`milestone-badge-status-${badge.id}`}
                  className={`text-[11px] font-extrabold uppercase tracking-wider shrink-0 ${
                    badge.earned ? 'text-teal-700' : 'text-amber-700'
                  }`}
                >
                  {badge.earned ? '✓ Earned' : 'In Progress'}
                </span>
              </div>

              <div className="space-y-2">
                <p className="text-xs text-slate-600 leading-relaxed">
                  {badge.description}
                </p>
                <div className="text-[11px] text-slate-500">
                  <strong className="text-slate-700">Requirement:</strong> {badge.requirementText}
                </div>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className={badge.earned ? 'text-teal-700' : 'text-slate-600'}>
                    {badge.unlockedAtLabel}
                  </span>
                  <span className="tabular-nums text-slate-800" data-testid={`milestone-badge-progress-${badge.id}`}>
                    {badge.currentValue} / {badge.targetValue} {badge.unitLabel} ({badge.progressPct}%)
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      badge.earned ? 'bg-teal-600' : 'bg-amber-500'
                    }`}
                    style={{ width: `${badge.progressPct}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Badge Spotlight & Next Milestone Guidance */}
      <div
        data-testid="milestone-spotlight-footer"
        className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
      >
        <div className="flex items-center gap-3.5">
          <BadgeVisualEmblem badgeId={inspectedBadge.id} earned={inspectedBadge.earned} />
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2 text-slate-500">
              <span className="font-extrabold uppercase tracking-wider text-teal-700">
                Selected Badge Spotlight
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-bold text-slate-800">{inspectedBadge.title}</span>
              <span aria-hidden="true">·</span>
              <span className="font-bold text-teal-700">{inspectedBadge.statusLabel}</span>
            </div>
            <p className="text-slate-700 font-semibold">
              {inspectedBadge.requirementText} — Current Progress:{' '}
              <strong className="tabular-nums">
                {inspectedBadge.currentValue}/{inspectedBadge.targetValue} {inspectedBadge.unitLabel}
              </strong>
            </p>
            <p className="text-slate-500" data-testid="milestone-next-hint">
              {summary.nextMilestoneHint}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!inspectedBadge.earned && (
            <button
              type="button"
              data-testid="milestone-spotlight-unlock-btn"
              onClick={() => {
                if (inspectedBadge.id === 'consistent-hifz' || inspectedBadge.id === 'rising-star') {
                  handleMilestoneAction('complete_10_day_streak');
                } else if (inspectedBadge.id === 'new-juz-master' || inspectedBadge.id === 'half-quran-hafiz') {
                  handleMilestoneAction('master_new_juz');
                } else {
                  handleMilestoneAction('complete_tajweed_drill');
                }
              }}
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold shadow-xs flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <i className="fa-solid fa-trophy"></i>
              <span>Advance &ldquo;{inspectedBadge.title}&rdquo; Now</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
};

let milestonesRoot: Root | null = null;

export function mountStudentMilestonesSection(): void {
  const container = document.getElementById('student-milestones-section-root');
  if (!container) return;
  if (!milestonesRoot) {
    milestonesRoot = createRoot(container);
  }
  milestonesRoot.render(<StudentMilestonesSection />);
}
