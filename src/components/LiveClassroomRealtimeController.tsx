import React, { useEffect, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  applyLastSabaqToClassroomBoard,
  copyIsolatedClassroomShareLink,
  getLiveClassroomState,
  installLiveClassroomDomBridge,
  joinIsolatedLiveClassroomRoom,
  saveCompletedClassSabaqAndSession,
  subscribeLiveClassroomState,
  type LiveClassroomRuntimeState,
} from '../services/liveClassroomService';
import { subscribeRbacAuth } from '../services/rbacAuthService';
import { liveClassroomEngine } from '../services/liveClassroomEngine';
import {
  calculateClassDurationMinutes,
  type LiveCourseKey,
  type SessionAttendanceStatus,
} from '../utils/liveClassroomLogic';

interface SiblingOption {
  id: string;
  name: string;
  course: string;
  tutor: string;
}

const COURSE_LABELS: Record<LiveCourseKey, string> = {
  qaida: 'Noorani Qaida',
  nazra: 'Nazra Quran',
  hifz: 'Hifz-ul-Quran',
  tafseer: 'Tafseer & Irfan',
};

export const LiveClassroomRealtimeController: React.FC = () => {
  const [liveState, setLiveState] = useState<LiveClassroomRuntimeState>(() =>
    getLiveClassroomState()
  );
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [customRoomInput, setCustomRoomInput] = useState('');
  const [showCustomRoomJoin, setShowCustomRoomJoin] = useState(false);
  const [elapsedMinutes, setElapsedMinutes] = useState(1);

  // Save Sabaq Form State
  const [formCourse, setFormCourse] = useState<LiveCourseKey>(liveState.lastSabaq.course);
  const [formParah, setFormParah] = useState<number>(liveState.lastSabaq.parahNum);
  const [formSurah, setFormSurah] = useState<number>(liveState.lastSabaq.surahNum);
  const [formSurahName, setFormSurahName] = useState<string>(liveState.lastSabaq.surahName);
  const [formFromAyah, setFormFromAyah] = useState<number>(liveState.lastSabaq.fromAyah);
  const [formToAyah, setFormToAyah] = useState<number>(liveState.lastSabaq.toAyah);
  const [formQaidaLesson, setFormQaidaLesson] = useState<number>(
    liveState.lastSabaq.qaidaLessonId
  );
  const [formSabqi, setFormSabqi] = useState<string>(liveState.lastSabaq.sabqiStatus);
  const [formManzil, setFormManzil] = useState<string>(liveState.lastSabaq.manzilStatus);
  const [formAttendance, setFormAttendance] = useState<SessionAttendanceStatus>('Present');
  const [formDuration, setFormDuration] = useState<number>(30);
  const [formRating, setFormRating] = useState<number>(liveState.lastSabaq.lastRating || 5);
  const [formRemarks, setFormRemarks] = useState<string>(liveState.lastSabaq.lastRemarks);
  const [saving, setSaving] = useState(false);
  const [savedBannerMsg, setSavedBannerMsg] = useState<string | null>(null);

  useEffect(() => {
    installLiveClassroomDomBridge();
    setLiveState(getLiveClassroomState());
    const unsub = subscribeLiveClassroomState(() => {
      setLiveState(getLiveClassroomState());
    });

    const timer = window.setInterval(() => {
      const st = getLiveClassroomState();
      setElapsedMinutes(calculateClassDurationMinutes(st.sessionStartedAtMs));
    }, 15000);

    return () => {
      unsub();
      window.clearInterval(timer);
    };
  }, []);

  const siblings: SiblingOption[] =
    Array.isArray(window.FAMILY_SIBLINGS) && window.FAMILY_SIBLINGS.length > 0
      ? window.FAMILY_SIBLINGS
      : [
          {
            id: 'zaid',
            name: 'Zaid Ahmed',
            course: 'Structured Hifz-ul-Quran',
            tutor: 'Qari Abdullah Al-Makki',
          },
          {
            id: 'aisha',
            name: 'Aisha Siddiqui',
            course: '16-Line Tajweed Quran',
            tutor: 'Ustadha Fatima Zahra',
          },
          {
            id: 'hamza',
            name: 'Hamza Al-Mansoor',
            course: 'Interactive Noorani Qaida',
            tutor: 'Qari Bilal Hassan',
          },
        ];

  const openSaveSabaqModal = () => {
    const sabaq = liveState.lastSabaq;
    const calcMins = calculateClassDurationMinutes(liveState.sessionStartedAtMs);
    setFormCourse(liveState.activeCourse || sabaq.course);
    setFormParah(liveState.activeJuzNum || sabaq.parahNum);
    setFormSurah(liveState.activeSurahNum || sabaq.surahNum);
    setFormSurahName(sabaq.surahName || `Surah ${liveState.activeSurahNum}`);
    setFormFromAyah(sabaq.fromAyah || 1);
    setFormToAyah(Math.max(sabaq.fromAyah || 1, (sabaq.toAyah || 7) + 5));
    setFormQaidaLesson(liveState.activeQaidaLessonId || sabaq.qaidaLessonId || 1);
    setFormSabqi(sabaq.sabqiStatus || `Parah ${liveState.activeJuzNum} Ruku Verified`);
    setFormManzil(sabaq.manzilStatus || `Parah ${Math.max(1, liveState.activeJuzNum - 1)} Retained`);
    setFormAttendance('Present');
    setFormDuration(calcMins);
    setFormRating(5);
    setFormRemarks(sabaq.lastRemarks || 'Excellent Tajweed & Makharij application today.');
    setIsSaveModalOpen(true);
  };

  const handleSaveSabaqSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);

    const res = await saveCompletedClassSabaqAndSession({
      course: formCourse,
      parahNum: formParah,
      surahNum: formSurah,
      surahName: formSurahName,
      fromAyah: formFromAyah,
      toAyah: formToAyah,
      qaidaLessonId: formQaidaLesson,
      sabqiStatus: formSabqi,
      manzilStatus: formManzil,
      attendance: formAttendance,
      durationMinutes: formDuration,
      tajweedRating: formRating,
      homeworkRemarks: formRemarks,
    });

    setSaving(false);
    setIsSaveModalOpen(false);
    const portionLabel =
      res.updatedProgress.course === 'qaida'
        ? `Noorani Qaida Lesson ${res.updatedProgress.qaidaLessonId}`
        : `Parah ${res.updatedProgress.parahNum} • Surah ${res.updatedProgress.surahName} (Ayah ${res.updatedProgress.fromAyah}–${res.updatedProgress.toAyah})`;
    const msg = `Saved Today's Sabaq for ${res.updatedProgress.studentName}: ${portionLabel} (${res.sessionRecord.attendance} • ${res.sessionRecord.durationMinutes} mins)`;
    setSavedBannerMsg(msg);
    window.showToast?.(msg, 'teal');
  };

  const handleJoinCustomRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customRoomInput.trim()) return;
    joinIsolatedLiveClassroomRoom({
      studentId: liveState.studentId,
      customRoomId: customRoomInput.trim(),
    });
    setShowCustomRoomJoin(false);
    window.showToast?.(`Joined isolated classroom room: ${customRoomInput.trim()}`, 'teal');
  };

  const sabaq = liveState.lastSabaq;

  return (
    <div
      id="live-classroom-realtime-bar"
      data-testid="live-classroom-realtime-bar"
      className="hidden bg-gradient-to-r from-teal-50/90 via-white to-amber-50/70 rounded-3xl p-4 sm:p-5 border border-teal-200/90 shadow-soft space-y-3.5"
    >
      {/* Top Row: Isolated Multi-Room Selector + Last Sabaq Summary + Save Sabaq Button */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3.5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-0.5 rounded-md bg-teal-600 text-white text-[10px] font-extrabold uppercase tracking-wider">
              Isolated WebRTC Room
            </span>
            <code
              data-testid="live-classroom-room-id"
              className="px-2.5 py-0.5 rounded-md bg-slate-900 text-teal-300 font-mono text-[11px] font-bold"
            >
              {liveState.roomId}
            </code>
            <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[11px] font-extrabold tabular-nums">
              <i className="fa-regular fa-clock mr-1" />
              Session: {elapsedMinutes} min
            </span>
            <button
              type="button"
              onClick={() => setShowCustomRoomJoin((v) => !v)}
              className="text-[11px] font-bold text-teal-700 hover:underline cursor-pointer"
            >
              {showCustomRoomJoin ? 'Close Custom Room' : 'Join Custom Room ID'}
            </button>
          </div>

          {/* Last Sabaq Auto-Loaded Details */}
          <div
            data-testid="live-last-sabaq-summary"
            className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-700 pt-0.5"
          >
            <span className="font-extrabold text-slate-900">
              <i className="fa-solid fa-bookmark text-teal-600 mr-1" />
              Last Sabaq ({sabaq.studentName}):
            </span>
            <span className="font-bold text-teal-800">
              {COURSE_LABELS[sabaq.course] || 'Hifz-ul-Quran'}
            </span>
            <span>•</span>
            {sabaq.course === 'qaida' ? (
              <span className="font-extrabold text-slate-900">
                Qaida Lesson {sabaq.qaidaLessonId}
              </span>
            ) : (
              <span className="font-extrabold text-slate-900">
                Parah {sabaq.parahNum} · Surah {sabaq.surahName} (#{sabaq.surahNum}) · Ayah{' '}
                {sabaq.fromAyah}–{sabaq.toAyah}
              </span>
            )}
            <span>•</span>
            <span className="text-slate-600">
              Sabqi: <strong>{sabaq.sabqiStatus}</strong>
            </span>
            <span>•</span>
            <span className="text-slate-600">
              Manzil: <strong>{sabaq.manzilStatus}</strong>
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            Last Teacher Remark ({sabaq.teacherName}):{' '}
            <strong className="text-slate-700">“{sabaq.lastRemarks}”</strong>
          </p>
        </div>

        {/* Concurrent Student Room Switcher & Teacher Save Sabaq Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="bg-slate-100 p-1 rounded-xl flex flex-wrap gap-1">
            {siblings.map((sib) => {
              const isCurrent = sib.id === liveState.studentId;
              return (
                <button
                  key={sib.id}
                  type="button"
                  data-testid={`live-room-switch-${sib.id}`}
                  onClick={() => joinIsolatedLiveClassroomRoom({ studentId: sib.id })}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                    isCurrent
                      ? 'bg-teal-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title={`Enter isolated 1-on-1 room for ${sib.name} with ${sib.tutor}`}
                >
                  {sib.name}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-testid="live-open-last-sabaq-btn"
            onClick={() => {
              applyLastSabaqToClassroomBoard(sabaq);
              window.showToast?.(
                `Opened board to ${sabaq.studentName}'s Last Sabaq (${COURSE_LABELS[sabaq.course]}).`,
                'teal'
              );
            }}
            className="px-3 py-2 rounded-xl bg-white hover:bg-teal-50 text-teal-800 border border-teal-300 text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer"
          >
            <i className="fa-solid fa-book-open" />
            <span>Jump to Last Sabaq</span>
          </button>

          <button
            type="button"
            data-testid="open-save-sabaq-modal-btn"
            onClick={openSaveSabaqModal}
            className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold shadow-xs flex items-center gap-1.5 transition cursor-pointer"
          >
            <i className="fa-solid fa-floppy-disk" />
            <span>Save Sabaq &amp; End Class</span>
          </button>

          <button
            type="button"
            data-testid="toggle-class-history-btn"
            onClick={() => setIsHistoryOpen((prev) => !prev)}
            className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
          >
            <i className="fa-solid fa-clock-rotate-left text-amber-400" />
            <span>History ({liveState.recentSessions.length})</span>
          </button>
        </div>
      </div>

      {/* Custom Room Join Input Bar */}
      {showCustomRoomJoin && (
        <form
          onSubmit={handleJoinCustomRoom}
          className="p-3 rounded-2xl bg-white border border-slate-200 flex flex-wrap items-center gap-2 text-xs"
        >
          <span className="font-bold text-slate-700">Enter Custom / Scheduled Room ID:</span>
          <input
            type="text"
            data-testid="custom-room-id-input"
            value={customRoomInput}
            onChange={(e) => setCustomRoomInput(e.target.value)}
            placeholder="e.g. room_qari_abdullah_zaid_01"
            className="flex-1 min-w-[200px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs font-bold text-slate-800"
          />
          <button
            type="submit"
            data-testid="join-custom-room-submit-btn"
            className="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold cursor-pointer"
          >
            Join Room
          </button>
          <button
            type="button"
            onClick={() => copyIsolatedClassroomShareLink()}
            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
          >
            Copy ?roomId Link
          </button>
        </form>
      )}

      {/* Saved Today's Sabaq Confirmation Banner */}
      {savedBannerMsg && (
        <div
          data-testid="saved-sabaq-confirmation-banner"
          className="p-3 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-extrabold flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <i className="fa-solid fa-circle-check text-emerald-600" />
            <span>{savedBannerMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSavedBannerMsg(null)}
            className="px-2.5 py-1 rounded-lg bg-white text-slate-600 border border-slate-200 text-[11px] font-bold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Recent Class History Drawer (`classSessions`) */}
      {isHistoryOpen && (
        <div
          data-testid="class-sessions-history-panel"
          className="p-4 rounded-2xl bg-white border border-slate-200/90 space-y-2.5 text-xs"
        >
          <div className="flex items-center justify-between">
            <h4 className="font-extrabold text-slate-900">
              Completed Class Sessions &amp; Sabaq History ({liveState.studentName})
            </h4>
            <span className="text-[11px] font-bold text-teal-700">
              Total Completed: {sabaq.totalSessionsCompleted} Sessions
            </span>
          </div>

          {liveState.recentSessions.length === 0 ? (
            <p className="text-slate-500 py-2">
              No completed sessions logged yet in this browser session. Click &ldquo;Save Sabaq &amp;
              End Class&rdquo; after a lesson to record it.
            </p>
          ) : (
            <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
              {liveState.recentSessions.map((sess) => (
                <div
                  key={sess.sessionId}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-slate-900">
                        {COURSE_LABELS[sess.course]} ·{' '}
                        {sess.course === 'qaida'
                          ? `Lesson ${sess.qaidaLessonId}`
                          : `Parah ${sess.parahNum} · Surah ${sess.surahName} (Ayah ${sess.fromAyah}–${sess.toAyah})`}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                        {sess.attendance} · {sess.durationMinutes}m
                      </span>
                      <span className="text-amber-600 font-extrabold">
                        {'★'.repeat(sess.tajweedRating)}
                      </span>
                    </div>
                    <p className="text-slate-600 text-[11px]">
                      Sabqi: {sess.sabqiStatus} · Manzil: {sess.manzilStatus} · Remarks: “
                      {sess.homeworkRemarks}”
                    </p>
                  </div>
                  <span className="text-[11px] font-bold text-slate-400 shrink-0 tabular-nums">
                    {sess.completedAtIso}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SAVE TODAY'S SABAQ & END CLASS MODAL */}
      {isSaveModalOpen && (
        <div
          id="save-sabaq-modal"
          data-testid="save-sabaq-modal"
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setIsSaveModalOpen(false);
          }}
        >
          <div className="bg-white rounded-3xl w-full max-w-xl max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200 p-5 sm:p-6 space-y-4 text-xs">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-teal-600 block">
                  Firestore studentProgress &amp; classSessions Sync
                </span>
                <h3 className="text-lg font-extrabold text-slate-900">
                  Save Today’s Sabaq &amp; Complete Class ({liveState.studentName})
                </h3>
                <p className="text-slate-500">
                  Room: <code className="font-mono text-teal-700">{liveState.roomId}</code> ·
                  Instructor: <strong>{liveState.teacherName}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSaveModalOpen(false)}
                className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center"
              >
                <i className="fa-solid fa-xmark" />
              </button>
            </div>

            <form onSubmit={handleSaveSabaqSubmit} className="space-y-3">
              <div className="grid sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Course Track</label>
                  <select
                    data-testid="sabaq-form-course"
                    value={formCourse}
                    onChange={(e) => setFormCourse(e.target.value as LiveCourseKey)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-bold text-slate-800"
                  >
                    <option value="qaida">Noorani Qaida</option>
                    <option value="nazra">Nazra Quran</option>
                    <option value="hifz">Hifz-ul-Quran</option>
                    <option value="tafseer">Tafseer &amp; Irfan</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Parah / Juz (1–30)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    data-testid="sabaq-form-parah"
                    value={formParah}
                    onChange={(e) => setFormParah(Number(e.target.value) || 1)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-bold text-slate-800"
                  />
                </div>

                {formCourse === 'qaida' ? (
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Qaida Lesson (1–17)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={17}
                      data-testid="sabaq-form-qaida-lesson"
                      value={formQaidaLesson}
                      onChange={(e) => setFormQaidaLesson(Number(e.target.value) || 1)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-bold text-slate-800"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Surah Number (1–114)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={114}
                      data-testid="sabaq-form-surah"
                      value={formSurah}
                      onChange={(e) => setFormSurah(Number(e.target.value) || 1)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-bold text-slate-800"
                    />
                  </div>
                )}
              </div>

              {formCourse !== 'qaida' && (
                <div className="grid sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Surah Name</label>
                    <input
                      type="text"
                      data-testid="sabaq-form-surah-name"
                      value={formSurahName}
                      onChange={(e) => setFormSurahName(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-bold text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">From Ayah #</label>
                    <input
                      type="number"
                      min={1}
                      max={286}
                      data-testid="sabaq-form-from-ayah"
                      value={formFromAyah}
                      onChange={(e) => setFormFromAyah(Number(e.target.value) || 1)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-bold text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">To Ayah #</label>
                    <input
                      type="number"
                      min={1}
                      max={286}
                      data-testid="sabaq-form-to-ayah"
                      value={formToAyah}
                      onChange={(e) => setFormToAyah(Number(e.target.value) || 1)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-bold text-slate-800"
                    />
                  </div>
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Sabqi (Recent Revision) Status
                  </label>
                  <input
                    type="text"
                    data-testid="sabaq-form-sabqi"
                    value={formSabqi}
                    onChange={(e) => setFormSabqi(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-800"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Manzil (Old Retention) Status
                  </label>
                  <input
                    type="text"
                    data-testid="sabaq-form-manzil"
                    value={formManzil}
                    onChange={(e) => setFormManzil(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-800"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Attendance</label>
                  <select
                    data-testid="sabaq-form-attendance"
                    value={formAttendance}
                    onChange={(e) =>
                      setFormAttendance(e.target.value as SessionAttendanceStatus)
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-bold text-slate-800"
                  >
                    <option value="Present">Present</option>
                    <option value="Late">Late</option>
                    <option value="Absent">Absent</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Class Duration (Mins)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={240}
                    data-testid="sabaq-form-duration"
                    value={formDuration}
                    onChange={(e) => setFormDuration(Number(e.target.value) || 30)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-bold text-slate-800"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Tajweed Rating (1–5 ★)
                  </label>
                  <select
                    data-testid="sabaq-form-rating"
                    value={formRating}
                    onChange={(e) => setFormRating(Number(e.target.value) || 5)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-bold text-slate-800"
                  >
                    <option value={5}>5 ★ — Excellent (MashaAllah)</option>
                    <option value={4}>4 ★ — Very Good</option>
                    <option value={3}>3 ★ — Needs Tajweed Practice</option>
                    <option value={2}>2 ★ — Repeat Portion</option>
                    <option value={1}>1 ★ — Incomplete</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Teacher Remarks &amp; Next Class Homework
                </label>
                <textarea
                  rows={2}
                  data-testid="sabaq-form-remarks"
                  value={formRemarks}
                  onChange={(e) => setFormRemarks(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-800"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsSaveModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="sabaq-form-submit-btn"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold shadow-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <i className="fa-solid fa-cloud-arrow-up" />
                  <span>{saving ? 'Saving Sabaq...' : 'Save Today’s Sabaq & Complete Session'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

let liveClassroomControllerRoot: Root | null = null;
let rbacMountSubscribed = false;

export function mountLiveClassroomRealtimeController(): void {
  const tryMount = () => {
    const container = document.getElementById('live-classroom-sabaq-root');
    if (!container) return;
    if (!liveClassroomControllerRoot) {
      liveClassroomControllerRoot = createRoot(container);
    }
    liveClassroomControllerRoot.render(<LiveClassroomRealtimeController />);
    liveClassroomEngine.syncLiveKitDomUi();
  };

  tryMount();

  if (!rbacMountSubscribed) {
    rbacMountSubscribed = true;
    subscribeRbacAuth((snap) => {
      if (snap.role !== 'GUEST') {
        window.setTimeout(tryMount, 0);
      }
    });
  }
}

export default LiveClassroomRealtimeController;
