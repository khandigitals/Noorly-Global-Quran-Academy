import {
  auth,
  db,
  doc,
  getDoc,
  getDocs,
  setDoc,
  onSnapshot,
  serverTimestamp,
  collection,
  query,
  where,
  orderBy,
  limit,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { sanitizePlainText } from '../utils/authSecurity';
import {
  buildDefaultStudentLastSabaq,
  buildLiveKitSessionRoomName,
  calculateClassDurationMinutes,
  deserializeWhiteboardStrokes,
  parseRoomIdFromSearch,
  serializeWhiteboardStrokes,
  type CompletedClassSessionRecord,
  type LiveBoardStateSnapshot,
  type LiveCourseKey,
  type SessionAttendanceStatus,
  type StudentLastSabaqProgress,
  type SyncedWhiteboardStroke,
  type WebRtcConnectionStatus,
} from '../utils/liveClassroomLogic';
import { liveClassroomEngine } from './liveClassroomEngine';

export interface LiveClassroomRuntimeState {
  roomId: string;
  studentId: string;
  studentName: string;
  teacherId: string;
  teacherName: string;
  connectionStatus: WebRtcConnectionStatus;
  cameraActive: boolean;
  micMuted: boolean;
  purdahMode: boolean;
  clearAudioEnabled: boolean;
  remoteCameraActive: boolean;
  remotePurdahMode: boolean;
  audioUnlocked: boolean;
  livekitConnected: boolean;
  previewNotice: string | null;
  sessionStartedAtMs: number;
  lastSabaq: StudentLastSabaqProgress;
  recentSessions: CompletedClassSessionRecord[];
  sessionCuesLog: Array<{ id: string; text: string; time: string }>;
  activeCourse: LiveCourseKey;
  activeSurahNum: number;
  activeJuzNum: number;
  activeQaidaLessonId: number;
  activeAyahNum: number;
}

const LOCAL_PROGRESS_STORAGE_KEY = 'noorly_live_student_progress_v1';
const LOCAL_SESSIONS_STORAGE_KEY = 'noorly_live_class_sessions_v1';

const stateListeners = new Set<() => void>();

let boardUnsubscribe: (() => void) | null = null;
let progressUnsubscribe: (() => void) | null = null;
let engineUnsubscribe: (() => void) | null = null;

let isApplyingRemoteBoardUpdate = false;
let lastProcessedCueId = '';
let currentStrokes: SyncedWhiteboardStroke[] = [];
let activeDrawingStroke: SyncedWhiteboardStroke | null = null;
let boardSyncDebounceTimer: number | null = null;

function loadLocalProgressMap(): Record<string, StudentLastSabaqProgress> {
  try {
    const raw = localStorage.getItem(LOCAL_PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveLocalProgressRecord(record: StudentLastSabaqProgress): void {
  try {
    const map = loadLocalProgressMap();
    map[record.studentId] = record;
    localStorage.setItem(LOCAL_PROGRESS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function loadLocalSessionHistory(): CompletedClassSessionRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_SESSIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalSessionRecord(session: CompletedClassSessionRecord): void {
  try {
    const list = loadLocalSessionHistory();
    const filtered = list.filter((s) => s.sessionId !== session.sessionId);
    filtered.unshift(session);
    localStorage.setItem(LOCAL_SESSIONS_STORAGE_KEY, JSON.stringify(filtered.slice(0, 50)));
  } catch {
    // Ignore storage quota errors
  }
}

function resolveInitialStudentProfile(): {
  id: string;
  name: string;
  course: string;
  tutor: string;
  inProgressParah: number;
} {
  const siblings = Array.isArray(window.FAMILY_SIBLINGS) ? window.FAMILY_SIBLINGS : [];
  const activeIdx = Number(window.APP_STATE?.activeSiblingIndex ?? 0);
  const stu = siblings[activeIdx] || siblings[0];
  return {
    id: stu?.id || 'zaid',
    name: stu?.name || 'Zaid Ahmed',
    course: stu?.course || 'Structured Hifz-ul-Quran',
    tutor: stu?.tutor || 'Qari Abdullah Al-Makki',
    inProgressParah: Number(stu?.inProgressParah || 15),
  };
}

const initialStudent = resolveInitialStudentProfile();
const initialDefaultSabaq =
  loadLocalProgressMap()[initialStudent.id] || buildDefaultStudentLastSabaq(initialStudent);
const urlRoomId =
  typeof window !== 'undefined' ? parseRoomIdFromSearch(window.location.search) : null;

let runtimeState: LiveClassroomRuntimeState = {
  roomId:
    urlRoomId ||
    buildLiveKitSessionRoomName({
      teacherId: initialDefaultSabaq.teacherId,
      studentId: initialStudent.id,
      sessionId: 'live_1',
    }),
  studentId: initialStudent.id,
  studentName: initialStudent.name,
  teacherId: initialDefaultSabaq.teacherId,
  teacherName: initialDefaultSabaq.teacherName,
  connectionStatus: 'Classroom Ready',
  cameraActive: false,
  micMuted: false,
  purdahMode: false,
  clearAudioEnabled: true,
  remoteCameraActive: false,
  remotePurdahMode: false,
  audioUnlocked: false,
  livekitConnected: false,
  previewNotice: null,
  sessionStartedAtMs: Date.now(),
  lastSabaq: initialDefaultSabaq,
  recentSessions: loadLocalSessionHistory().filter((s) => s.studentId === initialStudent.id),
  sessionCuesLog: [],
  activeCourse: initialDefaultSabaq.course,
  activeSurahNum: initialDefaultSabaq.surahNum,
  activeJuzNum: initialDefaultSabaq.parahNum,
  activeQaidaLessonId: initialDefaultSabaq.qaidaLessonId,
  activeAyahNum: initialDefaultSabaq.fromAyah,
};

function notifyStateListeners(): void {
  stateListeners.forEach((fn) => fn());
}

function updateRuntimeState(patch: Partial<LiveClassroomRuntimeState>): void {
  runtimeState = { ...runtimeState, ...patch };
  syncDomStatusIndicators();
  notifyStateListeners();
}

export function getLiveClassroomState(): LiveClassroomRuntimeState {
  return runtimeState;
}

export function subscribeLiveClassroomState(listener: () => void): () => void {
  stateListeners.add(listener);
  return () => {
    stateListeners.delete(listener);
  };
}

/**
 * Synchronizes status indicators and delegates LiveKit UI state to LiveClassroomEngine.
 */
function syncDomStatusIndicators(): void {
  if (typeof document === 'undefined') return;
  const studentBadgeEl = document.getElementById('studio-student-name-badge');
  if (studentBadgeEl) {
    studentBadgeEl.textContent = runtimeState.studentName;
  }
  const teacherBadgeEl = document.getElementById('studio-teacher-name-badge');
  if (teacherBadgeEl) {
    teacherBadgeEl.textContent = runtimeState.teacherName || 'Assigned Teacher';
  }
  liveClassroomEngine.syncLiveKitDomUi();
}

/**
 * Renders normalized vector strokes onto `#tajweed-whiteboard-canvas`.
 */
export function redrawWhiteboardStrokesOnCanvas(): void {
  if (typeof document === 'undefined') return;
  const canvas = document.getElementById('tajweed-whiteboard-canvas') as HTMLCanvasElement | null;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx || canvas.width === 0 || canvas.height === 0) return;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const allStrokes = activeDrawingStroke
    ? [...currentStrokes, activeDrawingStroke]
    : currentStrokes;

  for (const stroke of allStrokes) {
    if (!stroke.points || stroke.points.length === 0) continue;
    ctx.save();
    ctx.beginPath();
    ctx.strokeStyle = stroke.color || '#DC2626';
    ctx.lineWidth = stroke.brushSize || 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const first = stroke.points[0];
    ctx.moveTo(first.x * canvas.width, first.y * canvas.height);
    for (let i = 1; i < stroke.points.length; i += 1) {
      const pt = stroke.points[i];
      ctx.lineTo(pt.x * canvas.width, pt.y * canvas.height);
    }
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Pushes current board state (course, Surah, Juz, Qaida lesson, scroll, strokes, or Tajweed cue)
 * to `liveRooms/{roomId}/boardState/current` in Firestore.
 */
export async function pushBoardStateToFirestore(partial?: {
  course?: LiveCourseKey;
  surahNum?: number;
  juzNum?: number;
  qaidaLessonId?: number;
  activeAyahNum?: number;
  hifzMasked?: boolean;
  scrollTopRatio?: number;
  latestCueId?: string;
  latestCueText?: string;
  latestCueBgClass?: string;
}): Promise<void> {
  if (isApplyingRemoteBoardUpdate) return;

  const nextCourse = partial?.course ?? runtimeState.activeCourse;
  const nextSurah = partial?.surahNum ?? runtimeState.activeSurahNum;
  const nextJuz = partial?.juzNum ?? runtimeState.activeJuzNum;
  const nextQaida = partial?.qaidaLessonId ?? runtimeState.activeQaidaLessonId;
  const nextAyah = partial?.activeAyahNum ?? runtimeState.activeAyahNum;

  updateRuntimeState({
    activeCourse: nextCourse,
    activeSurahNum: nextSurah,
    activeJuzNum: nextJuz,
    activeQaidaLessonId: nextQaida,
    activeAyahNum: nextAyah,
  });

  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const roomId = runtimeState.roomId;
  const boardDocRef = doc(db, 'liveRooms', roomId, 'boardState', 'current');
  const backdropEl = document.getElementById('wb-verse-backdrop');
  const scrollTopRatio =
    partial?.scrollTopRatio ??
    (backdropEl && backdropEl.scrollHeight > backdropEl.clientHeight
      ? Number(
          (
            backdropEl.scrollTop /
            Math.max(1, backdropEl.scrollHeight - backdropEl.clientHeight)
          ).toFixed(3)
        )
      : 0);

  const payload = {
    roomId,
    updatedByUid: user.uid,
    course: nextCourse,
    surahNum: Math.min(114, Math.max(1, Number(nextSurah) || 1)),
    juzNum: Math.min(30, Math.max(1, Number(nextJuz) || 1)),
    qaidaLessonId: Math.min(17, Math.max(1, Number(nextQaida) || 1)),
    activeAyahNum: Math.min(286, Math.max(1, Number(nextAyah) || 1)),
    hifzMasked: Boolean(partial?.hifzMasked ?? false),
    scrollTopRatio: Math.max(0, Math.min(1, Number(scrollTopRatio) || 0)),
    strokesJson: serializeWhiteboardStrokes(currentStrokes),
    latestCueId: sanitizePlainText(partial?.latestCueId || lastProcessedCueId || 'none', 64),
    latestCueText: sanitizePlainText(partial?.latestCueText || 'Ready', 120),
    latestCueBgClass: sanitizePlainText(partial?.latestCueBgClass || 'bg-teal-600', 40),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(boardDocRef, payload);
  } catch (error) {
    try {
      handleFirestoreError(
        error,
        OperationType.WRITE,
        `liveRooms/${roomId}/boardState/current`
      );
    } catch {
      // Handled gracefully when user is in local preview
    }
  }
}

/**
 * Applies an incoming remote boardState snapshot to the Live Classroom DOM & canvas
 * without triggering an echo write loop (`isApplyingRemoteBoardUpdate = true`).
 */
function applyRemoteBoardSnapshot(snapData: LiveBoardStateSnapshot): void {
  const currentUserUid = auth.currentUser?.uid;
  const isFromSelf = Boolean(currentUserUid && snapData.updatedByUid === currentUserUid);

  isApplyingRemoteBoardUpdate = true;
  try {
    const w = window as unknown as Record<string, unknown>;

    if (snapData.course && snapData.course !== runtimeState.activeCourse) {
      runtimeState.activeCourse = snapData.course;
      if (typeof w.__origSwitchLiveClassroomCourse === 'function') {
        (w.__origSwitchLiveClassroomCourse as (c: string) => void)(snapData.course);
      }
    }

    if (snapData.course === 'qaida') {
      if (
        snapData.qaidaLessonId &&
        snapData.qaidaLessonId !== runtimeState.activeQaidaLessonId
      ) {
        runtimeState.activeQaidaLessonId = snapData.qaidaLessonId;
        const wbSel = document.getElementById('wb-verse-select') as HTMLSelectElement | null;
        if (wbSel) wbSel.value = String(snapData.qaidaLessonId);
        if (typeof w.__origChangeWhiteboardVerse === 'function') {
          (w.__origChangeWhiteboardVerse as (v: number) => void)(snapData.qaidaLessonId);
        }
      }
    } else {
      if (snapData.surahNum && snapData.surahNum !== runtimeState.activeSurahNum) {
        runtimeState.activeSurahNum = snapData.surahNum;
        const wbSel = document.getElementById('wb-verse-select') as HTMLSelectElement | null;
        if (wbSel) wbSel.value = String(snapData.surahNum);
        if (typeof w.__origChangeWhiteboardVerse === 'function') {
          (w.__origChangeWhiteboardVerse as (v: number) => void)(snapData.surahNum);
        }
      }
      if (snapData.juzNum && snapData.juzNum !== runtimeState.activeJuzNum) {
        runtimeState.activeJuzNum = snapData.juzNum;
        const juzSel = document.getElementById('wb-juz-select') as HTMLSelectElement | null;
        if (juzSel) juzSel.value = String(snapData.juzNum);
      }
    }

    // Apply synced canvas strokes
    if (typeof snapData.strokesJson === 'string' && !isFromSelf) {
      currentStrokes = deserializeWhiteboardStrokes(snapData.strokesJson);
      redrawWhiteboardStrokesOnCanvas();
    }

    // Apply synced scroll position
    if (typeof snapData.scrollTopRatio === 'number' && !isFromSelf) {
      const backdropEl = document.getElementById('wb-verse-backdrop');
      if (backdropEl && backdropEl.scrollHeight > backdropEl.clientHeight) {
        backdropEl.scrollTop =
          snapData.scrollTopRatio * (backdropEl.scrollHeight - backdropEl.clientHeight);
      }
    }

    // Trigger incoming Tajweed reaction cue badge if new
    if (
      snapData.latestCueId &&
      snapData.latestCueId !== 'none' &&
      snapData.latestCueId !== lastProcessedCueId
    ) {
      lastProcessedCueId = snapData.latestCueId;
      if (!isFromSelf && typeof w.__origSendTajweedReaction === 'function') {
        (w.__origSendTajweedReaction as (t: string, bg: string) => void)(
          snapData.latestCueText,
          snapData.latestCueBgClass
        );
      }
    }

    updateRuntimeState({
      activeCourse: snapData.course || runtimeState.activeCourse,
      activeSurahNum: snapData.surahNum || runtimeState.activeSurahNum,
      activeJuzNum: snapData.juzNum || runtimeState.activeJuzNum,
      activeQaidaLessonId: snapData.qaidaLessonId || runtimeState.activeQaidaLessonId,
      activeAyahNum: snapData.activeAyahNum || runtimeState.activeAyahNum,
    });
  } finally {
    isApplyingRemoteBoardUpdate = false;
  }
}

/**
 * Opens the Live Classroom board directly to a student's Last Sabaq position.
 */
export function applyLastSabaqToClassroomBoard(sabaq: StudentLastSabaqProgress): void {
  const w = window as unknown as Record<string, unknown>;
  isApplyingRemoteBoardUpdate = true;
  try {
    updateRuntimeState({
      lastSabaq: sabaq,
      activeCourse: sabaq.course,
      activeSurahNum: sabaq.surahNum,
      activeJuzNum: sabaq.parahNum,
      activeQaidaLessonId: sabaq.qaidaLessonId,
      activeAyahNum: sabaq.fromAyah,
    });

    const swFn = (w.__origSwitchLiveClassroomCourse || w.switchLiveClassroomCourse) as
      | ((c: string) => void)
      | undefined;
    const chVerseFn = (w.__origChangeWhiteboardVerse || w.changeWhiteboardVerse) as
      | ((v: number) => void)
      | undefined;

    if (typeof swFn === 'function') {
      swFn(sabaq.course);
    }

    const juzSel = document.getElementById('wb-juz-select') as HTMLSelectElement | null;
    if (juzSel) {
      juzSel.value = String(sabaq.parahNum);
    }

    const wbSel = document.getElementById('wb-verse-select') as HTMLSelectElement | null;
    if (sabaq.course === 'qaida') {
      if (wbSel) wbSel.value = String(sabaq.qaidaLessonId);
      if (typeof chVerseFn === 'function') {
        chVerseFn(sabaq.qaidaLessonId);
      }
    } else {
      if (wbSel) wbSel.value = String(sabaq.surahNum);
      if (typeof chVerseFn === 'function') {
        chVerseFn(sabaq.surahNum);
      }
    }
  } finally {
    isApplyingRemoteBoardUpdate = false;
  }
}

/**
 * Loads the student's authoritative Last Sabaq from `studentProgress/{studentId}` in Firestore
 * (with immediate local storage / profile fallback) and auto-opens the classroom board to that spot.
 */
export async function loadAndApplyStudentLastSabaq(studentIdInput?: string): Promise<StudentLastSabaqProgress> {
  const siblings = Array.isArray(window.FAMILY_SIBLINGS) ? window.FAMILY_SIBLINGS : [];
  const activeIdx = Number(window.APP_STATE?.activeSiblingIndex ?? 0);
  const matchedStu =
    siblings.find((s) => s.id === studentIdInput) || siblings[activeIdx] || siblings[0];

  const stuProfile = {
    id: studentIdInput || matchedStu?.id || 'zaid',
    name: matchedStu?.name || 'Zaid Ahmed',
    course: matchedStu?.course || 'Structured Hifz-ul-Quran',
    tutor: matchedStu?.tutor || 'Qari Abdullah Al-Makki',
    inProgressParah: Number(matchedStu?.inProgressParah || 15),
  };

  let resolvedSabaq: StudentLastSabaqProgress =
    loadLocalProgressMap()[stuProfile.id] || buildDefaultStudentLastSabaq(stuProfile);

  const user = auth.currentUser;
  if (user && user.emailVerified) {
    try {
      const snap = await getDoc(doc(db, 'studentProgress', stuProfile.id));
      if (snap.exists()) {
        const d = snap.data();
        resolvedSabaq = {
          studentId: String(d.studentId || stuProfile.id),
          studentName: String(d.studentName || stuProfile.name),
          teacherId: String(d.teacherId || resolvedSabaq.teacherId),
          teacherName: String(d.teacherName || stuProfile.tutor),
          course: (['qaida', 'nazra', 'hifz', 'tafseer'].includes(d.course)
            ? d.course
            : resolvedSabaq.course) as LiveCourseKey,
          parahNum: Number(d.parahNum || resolvedSabaq.parahNum),
          surahNum: Number(d.surahNum || resolvedSabaq.surahNum),
          surahName: String(d.surahName || resolvedSabaq.surahName),
          fromAyah: Number(d.fromAyah || 1),
          toAyah: Number(d.toAyah || 7),
          qaidaLessonId: Number(d.qaidaLessonId || 1),
          sabqiStatus: String(d.sabqiStatus || resolvedSabaq.sabqiStatus),
          manzilStatus: String(d.manzilStatus || resolvedSabaq.manzilStatus),
          lastRemarks: String(d.lastRemarks || resolvedSabaq.lastRemarks),
          lastRating: Number(d.lastRating || 5),
          totalSessionsCompleted: Number(d.totalSessionsCompleted || 1),
          updatedByUid: String(d.updatedByUid || user.uid),
        };
        saveLocalProgressRecord(resolvedSabaq);
      }
    } catch {
      // Use local progress fallback if user does not have Firestore document yet
    }

    // Also fetch recent classSessions for this student
    try {
      const q = query(
        collection(db, 'classSessions'),
        where('studentId', '==', stuProfile.id),
        orderBy('createdAt', 'desc'),
        limit(10)
      );
      const querySnap = await getDocs(q);
      if (!querySnap.empty) {
        const fetchedSessions: CompletedClassSessionRecord[] = querySnap.docs.map((docSnap) => {
          const sd = docSnap.data();
          return {
            sessionId: docSnap.id,
            roomId: String(sd.roomId || runtimeState.roomId),
            studentId: String(sd.studentId || stuProfile.id),
            studentName: String(sd.studentName || stuProfile.name),
            teacherId: String(sd.teacherId || resolvedSabaq.teacherId),
            teacherName: String(sd.teacherName || stuProfile.tutor),
            course: (sd.course || 'hifz') as LiveCourseKey,
            parahNum: Number(sd.parahNum || 1),
            surahNum: Number(sd.surahNum || 1),
            surahName: String(sd.surahName || 'Al-Fatihah'),
            fromAyah: Number(sd.fromAyah || 1),
            toAyah: Number(sd.toAyah || 7),
            qaidaLessonId: Number(sd.qaidaLessonId || 1),
            sabqiStatus: String(sd.sabqiStatus || 'Completed'),
            manzilStatus: String(sd.manzilStatus || 'Completed'),
            attendance: (sd.attendance || 'Present') as SessionAttendanceStatus,
            durationMinutes: Number(sd.durationMinutes || 30),
            tajweedRating: Number(sd.tajweedRating || 5),
            homeworkRemarks: String(sd.homeworkRemarks || ''),
            cuesCount: Number(sd.cuesCount || 0),
            completedAtIso: String(sd.completedAtIso || new Date().toISOString().slice(0, 10)),
          };
        });
        updateRuntimeState({ recentSessions: fetchedSessions });
      }
    } catch {
      // Fallback to local session history
    }
  }

  applyLastSabaqToClassroomBoard(resolvedSabaq);
  return resolvedSabaq;
}

/**
 * Saves Today's Sabaq, updates `studentProgress/{studentId}`, creates a new `classSessions/{sessionId}`
 * record in Firestore, and syncs the Student & Teacher Portal dashboards.
 */
export async function saveCompletedClassSabaqAndSession(input: {
  course: LiveCourseKey;
  parahNum: number;
  surahNum: number;
  surahName: string;
  fromAyah: number;
  toAyah: number;
  qaidaLessonId: number;
  sabqiStatus: string;
  manzilStatus: string;
  attendance: SessionAttendanceStatus;
  durationMinutes?: number;
  tajweedRating: number;
  homeworkRemarks: string;
}): Promise<{
  ok: true;
  updatedProgress: StudentLastSabaqProgress;
  sessionRecord: CompletedClassSessionRecord;
}> {
  const user = auth.currentUser;
  const actorUid = user?.uid || 'local_teacher';
  const now = new Date();
  const dateIso = now.toISOString().slice(0, 10);

  const safeCourse: LiveCourseKey = ['qaida', 'nazra', 'hifz', 'tafseer'].includes(input.course)
    ? input.course
    : runtimeState.activeCourse;
  const safeParah = Math.min(30, Math.max(1, Math.round(Number(input.parahNum) || 1)));
  const safeSurah = Math.min(114, Math.max(1, Math.round(Number(input.surahNum) || 1)));
  const safeSurahName = sanitizePlainText(input.surahName || `Surah ${safeSurah}`, 80);
  const safeFromAyah = Math.min(286, Math.max(1, Math.round(Number(input.fromAyah) || 1)));
  const safeToAyah = Math.min(286, Math.max(safeFromAyah, Math.round(Number(input.toAyah) || safeFromAyah)));
  const safeQaidaLesson = Math.min(17, Math.max(1, Math.round(Number(input.qaidaLessonId) || 1)));
  const safeSabqi = sanitizePlainText(input.sabqiStatus || 'Sabqi Verified', 160);
  const safeManzil = sanitizePlainText(input.manzilStatus || 'Manzil Verified', 160);
  const safeRemarks = sanitizePlainText(
    input.homeworkRemarks || 'Practice today’s Sabaq with Tajweed rules.',
    300
  );
  const safeRating = Math.min(5, Math.max(1, Math.round(Number(input.tajweedRating) || 5)));
  const safeAttendance: SessionAttendanceStatus = ['Present', 'Late', 'Absent'].includes(
    input.attendance
  )
    ? input.attendance
    : 'Present';
  const durationMinutes =
    input.durationMinutes && input.durationMinutes > 0
      ? Math.min(240, Math.max(1, Math.round(input.durationMinutes)))
      : calculateClassDurationMinutes(runtimeState.sessionStartedAtMs);

  const updatedProgress: StudentLastSabaqProgress = {
    studentId: runtimeState.studentId,
    studentName: runtimeState.studentName,
    teacherId: runtimeState.teacherId || actorUid,
    teacherName: runtimeState.teacherName,
    course: safeCourse,
    parahNum: safeParah,
    surahNum: safeSurah,
    surahName: safeSurahName,
    fromAyah: safeFromAyah,
    toAyah: safeToAyah,
    qaidaLessonId: safeQaidaLesson,
    sabqiStatus: safeSabqi,
    manzilStatus: safeManzil,
    lastRemarks: safeRemarks,
    lastRating: safeRating,
    totalSessionsCompleted: (runtimeState.lastSabaq.totalSessionsCompleted || 0) + 1,
    updatedByUid: actorUid,
    updatedAtIso: dateIso,
  };

  const sessionId = `sess_${runtimeState.studentId}_${Date.now()}`;
  const sessionRecord: CompletedClassSessionRecord = {
    sessionId,
    roomId: runtimeState.roomId,
    studentId: runtimeState.studentId,
    studentName: runtimeState.studentName,
    teacherId: runtimeState.teacherId || actorUid,
    teacherName: runtimeState.teacherName,
    course: safeCourse,
    parahNum: safeParah,
    surahNum: safeSurah,
    surahName: safeSurahName,
    fromAyah: safeFromAyah,
    toAyah: safeToAyah,
    qaidaLessonId: safeQaidaLesson,
    sabqiStatus: safeSabqi,
    manzilStatus: safeManzil,
    attendance: safeAttendance,
    durationMinutes,
    tajweedRating: safeRating,
    homeworkRemarks: safeRemarks,
    cuesCount: runtimeState.sessionCuesLog.length,
    completedAtIso: dateIso,
  };

  // Persist locally immediately (Optimistic update per realtime_guidelines)
  saveLocalProgressRecord(updatedProgress);
  saveLocalSessionRecord(sessionRecord);

  // Sync into Student & Teacher Portal global state (`window.FAMILY_SIBLINGS` & `window.ADMIN_RECORDS`)
  const siblings = Array.isArray(window.FAMILY_SIBLINGS) ? window.FAMILY_SIBLINGS : [];
  const targetSibling = siblings.find((s) => s.id === runtimeState.studentId);
  if (targetSibling) {
    targetSibling.inProgressParah = safeParah;
    targetSibling.dailyAttendanceStatus = safeAttendance === 'Absent' ? 'Pending Check-In' : 'Present';
    targetSibling.lastCheckInDate = dateIso;
    if (!Array.isArray(targetSibling.diary)) {
      targetSibling.diary = [];
    }
    const portionText =
      safeCourse === 'qaida'
        ? `Noorani Qaida Lesson ${safeQaidaLesson}`
        : `Parah ${safeParah} • Surah ${safeSurahName} (Ayah ${safeFromAyah}–${safeToAyah})`;
    targetSibling.diary.unshift({
      date: 'Today',
      type: 'Sabaq',
      portion: portionText,
      grade: `${safeRating}/5 ★`,
      note: `${safeRemarks} [Sabqi: ${safeSabqi} | Manzil: ${safeManzil}]`,
      teacherFeedback: safeRemarks,
      teacherName: runtimeState.teacherName,
      feedbackTimestamp: 'Just now',
      selfReflectCompleted: false,
    });
  }

  window.saveAcademyStateToStorage?.();
  window.renderStudentPortal?.();
  window.renderTeacherPortal?.();
  window.dispatchEvent(new CustomEvent('noorly:student-portal-updated'));

  // Persist to Firestore `studentProgress/{studentId}` and `classSessions/{sessionId}` when signed in
  if (user && user.emailVerified) {
    try {
      const progressRef = doc(db, 'studentProgress', runtimeState.studentId);
      const existingSnap = await getDoc(progressRef);
      const progressDocData = {
        studentId: updatedProgress.studentId,
        studentName: updatedProgress.studentName,
        teacherId: user.uid,
        teacherName: updatedProgress.teacherName,
        course: updatedProgress.course,
        parahNum: updatedProgress.parahNum,
        surahNum: updatedProgress.surahNum,
        surahName: updatedProgress.surahName,
        fromAyah: updatedProgress.fromAyah,
        toAyah: updatedProgress.toAyah,
        qaidaLessonId: updatedProgress.qaidaLessonId,
        sabqiStatus: updatedProgress.sabqiStatus,
        manzilStatus: updatedProgress.manzilStatus,
        lastRemarks: updatedProgress.lastRemarks,
        lastRating: updatedProgress.lastRating,
        totalSessionsCompleted: updatedProgress.totalSessionsCompleted,
        updatedByUid: user.uid,
        createdAt: existingSnap.exists() ? existingSnap.data().createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(progressRef, progressDocData);

      await setDoc(doc(db, 'classSessions', sessionId), {
        sessionId,
        roomId: sessionRecord.roomId,
        studentId: sessionRecord.studentId,
        studentName: sessionRecord.studentName,
        teacherId: user.uid,
        teacherName: sessionRecord.teacherName,
        course: sessionRecord.course,
        parahNum: sessionRecord.parahNum,
        surahNum: sessionRecord.surahNum,
        surahName: sessionRecord.surahName,
        fromAyah: sessionRecord.fromAyah,
        toAyah: sessionRecord.toAyah,
        qaidaLessonId: sessionRecord.qaidaLessonId,
        sabqiStatus: sessionRecord.sabqiStatus,
        manzilStatus: sessionRecord.manzilStatus,
        attendance: sessionRecord.attendance,
        durationMinutes: sessionRecord.durationMinutes,
        tajweedRating: sessionRecord.tajweedRating,
        homeworkRemarks: sessionRecord.homeworkRemarks,
        cuesCount: sessionRecord.cuesCount,
        completedAtIso: sessionRecord.completedAtIso,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      try {
        handleFirestoreError(
          error,
          OperationType.WRITE,
          `studentProgress/${runtimeState.studentId}`
        );
      } catch {
        // Saved locally if user lacks teacher/admin Firestore write role
      }
    }
  }

  const nextSessions = [
    sessionRecord,
    ...runtimeState.recentSessions.filter((s) => s.sessionId !== sessionRecord.sessionId),
  ].slice(0, 15);

  updateRuntimeState({
    lastSabaq: updatedProgress,
    recentSessions: nextSessions,
  });

  applyLastSabaqToClassroomBoard(updatedProgress);

  return {
    ok: true,
    updatedProgress,
    sessionRecord,
  };
}

/**
 * Disconnects the active LiveKit WebRTC room, releases all local media hardware tracks,
 * and cleans up active Firestore board/progress listeners.
 */
export function cleanupLiveClassroomWebRtcAndListeners(): void {
  if (boardSyncDebounceTimer) {
    window.clearTimeout(boardSyncDebounceTimer);
    boardSyncDebounceTimer = null;
  }
  if (boardUnsubscribe) {
    boardUnsubscribe();
    boardUnsubscribe = null;
  }
  if (progressUnsubscribe) {
    progressUnsubscribe();
    progressUnsubscribe = null;
  }
  if (engineUnsubscribe) {
    engineUnsubscribe();
    engineUnsubscribe = null;
  }
  void liveClassroomEngine.cleanupRoomAndMedia({ resetUi: true });
}

/**
 * Joins/selects an isolated per-session LiveKit room (`room_${teacherId}_${studentId}_${sessionId}`)
 * and keeps real-time board sync (`liveRooms/{roomId}/boardState/current`) & Last Sabaq active.
 */
export async function joinIsolatedLiveClassroomRoom(params: {
  studentId: string;
  customRoomId?: string;
}): Promise<void> {
  if (boardUnsubscribe) {
    boardUnsubscribe();
    boardUnsubscribe = null;
  }
  if (progressUnsubscribe) {
    progressUnsubscribe();
    progressUnsubscribe = null;
  }

  const siblings = Array.isArray(window.FAMILY_SIBLINGS) ? window.FAMILY_SIBLINGS : [];
  const stuIndex = siblings.findIndex((s) => s.id === params.studentId);
  if (stuIndex >= 0 && window.APP_STATE) {
    window.APP_STATE.activeSiblingIndex = stuIndex;
  }
  const stu = siblings[stuIndex >= 0 ? stuIndex : 0] || {
    id: params.studentId || 'zaid',
    name: 'Zaid Ahmed',
    course: 'Structured Hifz-ul-Quran',
    tutor: 'Qari Abdullah Al-Makki',
    inProgressParah: 15,
  };

  const sabaq = await loadAndApplyStudentLastSabaq(stu.id);
  const nextRoomId = buildLiveKitSessionRoomName({
    teacherId: sabaq.teacherId || stu.tutor || 'teacher',
    studentId: stu.id,
    sessionId: 'live_1',
    customRoomName: params.customRoomId,
  });

  const startedAtMs = Date.now();
  liveClassroomEngine.setRoomIdentity({
    teacherId: sabaq.teacherId || stu.tutor || 'teacher',
    studentId: stu.id,
    sessionId: 'live_1',
    customRoomName: params.customRoomId,
    startedAtMs,
  });

  updateRuntimeState({
    roomId: nextRoomId,
    studentId: stu.id,
    studentName: stu.name,
    teacherId: sabaq.teacherId,
    teacherName: stu.tutor || sabaq.teacherName,
    sessionStartedAtMs: startedAtMs,
    lastSabaq: sabaq,
    recentSessions: loadLocalSessionHistory().filter((s) => s.studentId === stu.id),
    connectionStatus: 'Classroom Ready',
  });

  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return;
  }

  // Subscribe to real-time boardState (`liveRooms/{roomId}/boardState/current`)
  const boardRef = doc(db, 'liveRooms', nextRoomId, 'boardState', 'current');
  boardUnsubscribe = onSnapshot(
    boardRef,
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as LiveBoardStateSnapshot;
      applyRemoteBoardSnapshot(data);
    },
    () => {
      // Quietly ignore if room doc hasn't been initialized yet
    }
  );

  // Subscribe to real-time studentProgress (`studentProgress/{studentId}`)
  const progressRef = doc(db, 'studentProgress', stu.id);
  progressUnsubscribe = onSnapshot(
    progressRef,
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      const liveSabaq: StudentLastSabaqProgress = {
        studentId: String(d.studentId || stu.id),
        studentName: String(d.studentName || stu.name),
        teacherId: String(d.teacherId || sabaq.teacherId),
        teacherName: String(d.teacherName || stu.tutor),
        course: (d.course || sabaq.course) as LiveCourseKey,
        parahNum: Number(d.parahNum || sabaq.parahNum),
        surahNum: Number(d.surahNum || sabaq.surahNum),
        surahName: String(d.surahName || sabaq.surahName),
        fromAyah: Number(d.fromAyah || 1),
        toAyah: Number(d.toAyah || 7),
        qaidaLessonId: Number(d.qaidaLessonId || 1),
        sabqiStatus: String(d.sabqiStatus || ''),
        manzilStatus: String(d.manzilStatus || ''),
        lastRemarks: String(d.lastRemarks || ''),
        lastRating: Number(d.lastRating || 5),
        totalSessionsCompleted: Number(d.totalSessionsCompleted || 1),
        updatedByUid: String(d.updatedByUid || ''),
      };
      saveLocalProgressRecord(liveSabaq);
      updateRuntimeState({ lastSabaq: liveSabaq });
    },
    () => {}
  );
}

/**
 * Connects the live audio/video session via LiveClassroomEngine -> POST /api/live/issue-token.
 */
export async function connectActiveLiveClassroomRoom(): Promise<boolean> {
  return liveClassroomEngine.connectToRoom({
    teacherId: runtimeState.teacherId,
    studentId: runtimeState.studentId,
    sessionId: 'live_1',
    roomName: runtimeState.roomId,
    enableCamera: false,
  });
}

/**
 * Toggles camera via LiveClassroomEngine (blocked cleanly when Purdah Mode hardware lock is active).
 */
export async function toggleRealWebRtcCamera(): Promise<void> {
  await liveClassroomEngine.toggleCamera();
}

/**
 * Toggles strict Purdah Mode Hardware Privacy Lock via LiveClassroomEngine.
 */
export async function toggleRealPurdahMode(): Promise<void> {
  await liveClassroomEngine.togglePurdahMode();
}

/**
 * Toggles local LiveKit microphone track mute state.
 */
export async function toggleRealStudentMic(): Promise<void> {
  await liveClassroomEngine.toggleMicrophone();
}

/**
 * Toggles real-time enhanced voice isolation / noise suppression ("Clear Audio").
 */
export async function toggleRealClearAudio(): Promise<void> {
  await liveClassroomEngine.toggleClearAudio();
}

/**
 * "Hear Teacher": unlocks browser autoplay via room.startAudio() and activates remote teacher audio.
 */
export async function unlockAndPlayTeacherAudio(): Promise<void> {
  await liveClassroomEngine.hearTeacher();
}

/**
 * Copies the session-bound classroom URL (`?roomId=room_...`).
 */
export async function copyIsolatedClassroomShareLink(): Promise<string> {
  return liveClassroomEngine.copySessionShareLink(runtimeState.roomId);
}

/**
 * Ends the class session: invokes POST /api/live/end-class to delete the LiveKit room,
 * invalidates all tokens in Firestore, stops local tracks, and resets UI state.
 */
export async function endActiveLiveClassroomAndInvalidateToken(): Promise<{
  ok: boolean;
  previewFallback?: boolean;
  message: string;
}> {
  return liveClassroomEngine.endClassAndInvalidateToken({
    roomName: runtimeState.roomId,
    teacherId: runtimeState.teacherId,
    studentId: runtimeState.studentId,
    durationMinutes: calculateClassDurationMinutes(runtimeState.sessionStartedAtMs),
  });
}

/**
 * Installs real-time interceptors onto the existing Live Classroom global functions
 * (`switchLiveClassroomCourse`, `changeWhiteboardVerse`, `changeLiveClassroomJuz`,
 * `sendTajweedReaction`, `clearTajweedWhiteboard`, `undoTajweedWhiteboard`, etc.)
 * and attaches normalized vector stroke capture to `#tajweed-whiteboard-canvas`.
 */
export function installLiveClassroomDomBridge(): void {
  if (typeof window === 'undefined') return;
  const w = window as unknown as Record<string, unknown>;
  if (w.__noorlyLiveClassroomBridged) return;
  w.__noorlyLiveClassroomBridged = true;

  if (!engineUnsubscribe) {
    engineUnsubscribe = liveClassroomEngine.subscribe((snap) => {
      updateRuntimeState({
        roomId: snap.roomName,
        connectionStatus: snap.connectionStatus,
        cameraActive: snap.cameraActive,
        micMuted: snap.micMuted,
        purdahMode: snap.purdahMode,
        clearAudioEnabled: snap.clearAudioEnabled,
        remoteCameraActive: snap.remoteCameraActive,
        remotePurdahMode: snap.purdahMode,
        audioUnlocked: snap.audioUnlocked,
        livekitConnected: snap.connected,
        previewNotice: snap.previewNotice,
      });
    });
  }

  // Save references to original functions defined in public/noorly-core.js
  w.__origSwitchLiveClassroomCourse = w.switchLiveClassroomCourse;
  w.__origChangeWhiteboardVerse = w.changeWhiteboardVerse;
  w.__origChangeLiveClassroomJuz = w.changeLiveClassroomJuz;
  w.__origToggleLiveClassroomHifzMask = w.toggleLiveClassroomHifzMask;
  w.__origRevealOrPlayLiveAyah = w.revealOrPlayLiveAyah;
  w.__origSendTajweedReaction = w.sendTajweedReaction;
  w.__origClearTajweedWhiteboard = w.clearTajweedWhiteboard;
  w.__origUndoTajweedWhiteboard = w.undoTajweedWhiteboard;
  w.__origPlayLiveClassroomCurrentAudio = w.playLiveClassroomCurrentAudio;

  // 1. LiveKit Production Audio/Video & Room Controls
  w.toggleWebRTCCamera = () => {
    void toggleRealWebRtcCamera();
  };
  w.togglePurdahMode = () => {
    void toggleRealPurdahMode();
  };
  w.toggleStudentMic = () => {
    void toggleRealStudentMic();
  };
  w.toggleClearAudioMode = () => {
    void toggleRealClearAudio();
  };
  w.connectLiveClassroomSession = () => {
    void connectActiveLiveClassroomRoom();
  };
  w.endLiveClassAndInvalidateToken = () => {
    void endActiveLiveClassroomAndInvalidateToken();
  };
  w.copyClassroomInviteLink = () => {
    void copyIsolatedClassroomShareLink();
  };
  w.playLiveClassroomCurrentAudio = () => {
    void unlockAndPlayTeacherAudio();
  };

  // 2. Course, Surah, Juz & Ayah Board Sync Overrides
  w.switchLiveClassroomCourse = (courseKey: LiveCourseKey) => {
    if (typeof w.__origSwitchLiveClassroomCourse === 'function') {
      (w.__origSwitchLiveClassroomCourse as (c: string) => void)(courseKey);
    }
    pushBoardStateToFirestore({ course: courseKey });
  };

  w.changeWhiteboardVerse = (val: string | number) => {
    if (typeof w.__origChangeWhiteboardVerse === 'function') {
      (w.__origChangeWhiteboardVerse as (v: string | number) => void)(val);
    }
    const numVal = parseInt(String(val), 10) || 1;
    currentStrokes = [];
    if (runtimeState.activeCourse === 'qaida') {
      pushBoardStateToFirestore({ qaidaLessonId: numVal });
    } else {
      pushBoardStateToFirestore({ surahNum: numVal });
    }
  };

  w.changeLiveClassroomJuz = (juzVal: string | number) => {
    if (typeof w.__origChangeLiveClassroomJuz === 'function') {
      (w.__origChangeLiveClassroomJuz as (v: string | number) => void)(juzVal);
    }
    const juzNum = Math.min(30, Math.max(1, parseInt(String(juzVal), 10) || 1));
    const wbSel = document.getElementById('wb-verse-select') as HTMLSelectElement | null;
    const surahNum = wbSel ? parseInt(wbSel.value, 10) || 1 : runtimeState.activeSurahNum;
    pushBoardStateToFirestore({ juzNum, surahNum });
  };

  w.toggleLiveClassroomHifzMask = () => {
    if (typeof w.__origToggleLiveClassroomHifzMask === 'function') {
      (w.__origToggleLiveClassroomHifzMask as () => void)();
    }
    pushBoardStateToFirestore({});
  };

  w.revealOrPlayLiveAyah = (globalAyahNum: number, surahEn: string, ayahInSurah: number) => {
    if (typeof w.__origRevealOrPlayLiveAyah === 'function') {
      (w.__origRevealOrPlayLiveAyah as (g: number, s: string, a: number) => void)(
        globalAyahNum,
        surahEn,
        ayahInSurah
      );
    }
    pushBoardStateToFirestore({ activeAyahNum: ayahInSurah });
  };

  // 3. Quick Tajweed Encouragement & Cues Real-Time Sync + Session Log
  w.sendTajweedReaction = (text: string, bgClass: string) => {
    if (typeof w.__origSendTajweedReaction === 'function') {
      (w.__origSendTajweedReaction as (t: string, b: string) => void)(text, bgClass);
    }
    const cueId = `cue_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    lastProcessedCueId = cueId;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    updateRuntimeState({
      sessionCuesLog: [
        { id: cueId, text, time: nowTime },
        ...runtimeState.sessionCuesLog,
      ].slice(0, 20),
    });
    pushBoardStateToFirestore({
      latestCueId: cueId,
      latestCueText: text,
      latestCueBgClass: bgClass,
    });
  };

  // 4. Whiteboard Undo & Clear Sync Overrides
  w.undoTajweedWhiteboard = () => {
    if (typeof w.__origUndoTajweedWhiteboard === 'function') {
      (w.__origUndoTajweedWhiteboard as () => void)();
    }
    currentStrokes.pop();
    redrawWhiteboardStrokesOnCanvas();
    pushBoardStateToFirestore({});
  };

  w.clearTajweedWhiteboard = () => {
    if (typeof w.__origClearTajweedWhiteboard === 'function') {
      (w.__origClearTajweedWhiteboard as () => void)();
    }
    currentStrokes = [];
    redrawWhiteboardStrokesOnCanvas();
    pushBoardStateToFirestore({});
  };

  // 5. Attach Normalized Vector Stroke Listener to `#tajweed-whiteboard-canvas`
  const canvas = document.getElementById('tajweed-whiteboard-canvas') as HTMLCanvasElement | null;
  if (canvas) {
    const getNormalizedPoint = (e: MouseEvent | TouchEvent) => {
      const rect = canvas.getBoundingClientRect();
      const clientX = 'touches' in e && e.touches[0] ? e.touches[0].clientX : (e as MouseEvent).clientX;
      const clientY = 'touches' in e && e.touches[0] ? e.touches[0].clientY : (e as MouseEvent).clientY;
      const x = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
      const y = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
      return { x: Number(x.toFixed(4)), y: Number(y.toFixed(4)) };
    };

    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (canvas.classList.contains('pointer-events-none')) return;
      const pt = getNormalizedPoint(e);
      activeDrawingStroke = {
        id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        color: window.APP_STATE?.whiteboard?.color || '#DC2626',
        brushSize: Number(window.APP_STATE?.whiteboard?.brushSize || 4),
        points: [pt],
      };
    };

    const onPointerMove = (e: MouseEvent | TouchEvent) => {
      if (!activeDrawingStroke) return;
      const pt = getNormalizedPoint(e);
      activeDrawingStroke.points.push(pt);
    };

    const onPointerUp = () => {
      if (!activeDrawingStroke) return;
      currentStrokes.push(activeDrawingStroke);
      activeDrawingStroke = null;
      if (boardSyncDebounceTimer) {
        window.clearTimeout(boardSyncDebounceTimer);
      }
      boardSyncDebounceTimer = window.setTimeout(() => {
        pushBoardStateToFirestore({});
      }, 120);
    };

    canvas.addEventListener('mousedown', onPointerDown);
    canvas.addEventListener('mousemove', onPointerMove);
    window.addEventListener('mouseup', onPointerUp);
    canvas.addEventListener('touchstart', onPointerDown, { passive: true });
    canvas.addEventListener('touchmove', onPointerMove, { passive: true });
    window.addEventListener('touchend', onPointerUp);
  }

  // Cleanup WebRTC & Firestore listeners on tab unload
  window.addEventListener('beforeunload', () => {
    cleanupLiveClassroomWebRtcAndListeners();
  });

  // Initial room join & Last Sabaq auto-load
  joinIsolatedLiveClassroomRoom({
    studentId: runtimeState.studentId,
    customRoomId: urlRoomId || undefined,
  });
}
