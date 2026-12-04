import { sanitizePlainText } from './authSecurity';

export type LiveCourseKey = 'qaida' | 'nazra' | 'hifz' | 'tafseer';
export type SessionAttendanceStatus = 'Present' | 'Late' | 'Absent';
export type WebRtcConnectionStatus =
  | 'Classroom Ready'
  | 'Connecting...'
  | 'Live Connected'
  | 'Reconnecting...'
  | 'Teacher/Student Offline';

export interface NormalizedCanvasPoint {
  x: number; // 0..1 normalized
  y: number; // 0..1 normalized
}

export interface SyncedWhiteboardStroke {
  id: string;
  color: string;
  brushSize: number;
  points: NormalizedCanvasPoint[];
}

export interface LiveBoardStateSnapshot {
  roomId: string;
  updatedByUid: string;
  course: LiveCourseKey;
  surahNum: number;
  juzNum: number;
  qaidaLessonId: number;
  activeAyahNum: number;
  hifzMasked: boolean;
  scrollTopRatio: number;
  strokesJson: string;
  latestCueId: string;
  latestCueText: string;
  latestCueBgClass: string;
}

export interface StudentLastSabaqProgress {
  studentId: string;
  studentName: string;
  teacherId: string;
  teacherName: string;
  course: LiveCourseKey;
  parahNum: number;
  surahNum: number;
  surahName: string;
  fromAyah: number;
  toAyah: number;
  qaidaLessonId: number;
  sabqiStatus: string;
  manzilStatus: string;
  lastRemarks: string;
  lastRating: number;
  totalSessionsCompleted: number;
  updatedByUid: string;
  updatedAtIso?: string;
}

export interface CompletedClassSessionRecord {
  sessionId: string;
  roomId: string;
  studentId: string;
  studentName: string;
  teacherId: string;
  teacherName: string;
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
  durationMinutes: number;
  tajweedRating: number;
  homeworkRemarks: string;
  cuesCount: number;
  completedAtIso: string;
}

/**
 * Default Google STUN servers + plug-and-play TURN configuration placeholder
 * for strict mobile or carrier NAT networks.
 */
export const WEBRTC_ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    {
      urls: [
        'stun:stun.l.google.com:19302',
        'stun:stun1.l.google.com:19302',
        'stun:stun2.l.google.com:19302',
      ],
    },
    // Optional TURN server configuration for strict mobile carrier firewalls:
    // Uncomment or populate via VITE_TURN_URL / VITE_TURN_USERNAME / VITE_TURN_CREDENTIAL
    ...(typeof import.meta !== 'undefined' &&
    import.meta.env &&
    import.meta.env.VITE_TURN_URL
      ? [
          {
            urls: String(import.meta.env.VITE_TURN_URL),
            username: String(import.meta.env.VITE_TURN_USERNAME || ''),
            credential: String(import.meta.env.VITE_TURN_CREDENTIAL || ''),
          },
        ]
      : []),
  ],
  iceCandidatePoolSize: 10,
};

/**
 * High-clarity audio constraints tuned for 1-on-1 Quran & Tajweed recitation.
 */
export function buildQuranRecitationMediaConstraints(options: {
  enableVideo: boolean;
  purdahMode: boolean;
}): MediaStreamConstraints {
  const shouldRequestVideo = Boolean(options.enableVideo && !options.purdahMode);
  return {
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
    video: shouldRequestVideo
      ? {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'user',
        }
      : false,
  };
}

/**
 * Sanitizes and builds an isolated, deterministic room ID (`room_{teacherKey}_{studentKey}`)
 * matching Firestore's `^[a-zA-Z0-9_\-]+$` ID guard.
 */
export function buildIsolatedClassroomRoomId(params: {
  teacherIdOrName: string;
  studentIdOrName: string;
  customRoomId?: string;
}): string {
  const toSlug = (raw: string, fallback: string) => {
    const cleaned = String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
    return cleaned || fallback;
  };

  if (params.customRoomId && params.customRoomId.trim()) {
    const cleanCustom = String(params.customRoomId)
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 96);
    if (cleanCustom.length >= 3) {
      return cleanCustom;
    }
  }

  const teacherSlug = toSlug(params.teacherIdOrName, 'ustadh_qari_abdullah');
  const studentSlug = toSlug(params.studentIdOrName, 'zaid');
  return `room_${teacherSlug}_${studentSlug}`.slice(0, 120);
}

/**
 * Extracts `?roomId=XXXX` from a URL search string if present and valid.
 */
export function parseRoomIdFromSearch(search: string): string | null {
  try {
    const params = new URLSearchParams(search || '');
    const raw = params.get('roomId');
    if (!raw) return null;
    const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]+/g, '');
    return cleaned.length >= 3 && cleaned.length <= 120 ? cleaned : null;
  } catch {
    return null;
  }
}

/**
 * Builds a shareable 1-click direct join link (`?roomId=XXXX`) for the active room.
 */
export function buildClassroomShareUrl(originAndPath: string, roomId: string): string {
  const safeRoomId = buildIsolatedClassroomRoomId({
    teacherIdOrName: '',
    studentIdOrName: '',
    customRoomId: roomId,
  });
  const base = (originAndPath || 'https://noorly.academy/').split('?')[0];
  return `${base}?roomId=${encodeURIComponent(safeRoomId)}`;
}

/**
 * Maps a human-readable student course name to one of the 4 live classroom board course keys.
 */
export function mapCourseTitleToLiveCourseKey(courseTitle: string): LiveCourseKey {
  const lower = String(courseTitle || '').toLowerCase();
  if (lower.includes('qaida')) return 'qaida';
  if (lower.includes('hifz')) return 'hifz';
  if (lower.includes('tafseer') || lower.includes('irfan')) return 'tafseer';
  return 'nazra';
}

/**
 * Builds default initial Last Sabaq progress for a student profile when no Firestore record exists yet.
 */
export function buildDefaultStudentLastSabaq(student: {
  id?: string;
  name?: string;
  course?: string;
  tutor?: string;
  completedParahs?: number;
  inProgressParah?: number;
}): StudentLastSabaqProgress {
  const stuId = sanitizePlainText(student.id || 'zaid', 64) || 'zaid';
  const stuName = sanitizePlainText(student.name || 'Zaid Ahmed', 120) || 'Zaid Ahmed';
  const teacherName =
    sanitizePlainText(student.tutor || 'Qari Abdullah Al-Makki', 120) ||
    'Qari Abdullah Al-Makki';
  const courseKey = mapCourseTitleToLiveCourseKey(student.course || 'Structured Hifz-ul-Quran');

  if (stuId === 'hamza' || courseKey === 'qaida') {
    return {
      studentId: stuId,
      studentName: stuName,
      teacherId: 'teacher_bilal',
      teacherName,
      course: 'qaida',
      parahNum: 1,
      surahNum: 1,
      surahName: 'Al-Fatihah',
      fromAyah: 1,
      toAyah: 7,
      qaidaLessonId: 7,
      sabqiStatus: 'Qaida Lesson 6 Letters Verified',
      manzilStatus: 'Lessons 1–5 Makharij Mastered',
      lastRemarks: 'Focus on throat letters (ح، ع، غ، خ) and heavy standing Fatha.',
      lastRating: 5,
      totalSessionsCompleted: 18,
      updatedByUid: 'system',
    };
  }

  if (stuId === 'aisha') {
    return {
      studentId: stuId,
      studentName: stuName,
      teacherId: 'teacher_fatima',
      teacherName,
      course: 'nazra',
      parahNum: 15,
      surahNum: 18,
      surahName: 'Al-Kahf',
      fromAyah: 1,
      toAyah: 15,
      qaidaLessonId: 1,
      sabqiStatus: 'Surah Al-Kahf Ayahs 1–10 Fluent',
      manzilStatus: 'Juz 14 Complete with Tarteel',
      lastRemarks: 'MashaAllah excellent Ikhfa and Madd-e-Muttasil application.',
      lastRating: 5,
      totalSessionsCompleted: 24,
      updatedByUid: 'system',
    };
  }

  const parahNum = Math.min(30, Math.max(1, Number(student.inProgressParah || 15)));
  return {
    studentId: stuId,
    studentName: stuName,
    teacherId: 'teacher_abdullah',
    teacherName,
    course: courseKey === 'nazra' ? 'hifz' : courseKey,
    parahNum,
    surahNum: 17,
    surahName: 'Al-Isra',
    fromAyah: 1,
    toAyah: 12,
    qaidaLessonId: 1,
    sabqiStatus: `Parah ${parahNum} — Ruku 1 Retained (99%)`,
    manzilStatus: `Parah ${Math.max(1, parahNum - 1)} Full Audit Passed`,
    lastRemarks: 'Hold Ghunnah for full 2 counts on Noon Mushaddad.',
    lastRating: 5,
    totalSessionsCompleted: 32,
    updatedByUid: 'system',
  };
}

/**
 * Calculates elapsed class duration in minutes (minimum 1 minute for completed sessions).
 */
export function calculateClassDurationMinutes(startedAtMs: number, endedAtMs: number = Date.now()): number {
  if (!Number.isFinite(startedAtMs) || startedAtMs <= 0) return 30;
  const diffMs = Math.max(0, endedAtMs - startedAtMs);
  return Math.max(1, Math.min(240, Math.round(diffMs / 60000) || 1));
}

/**
 * Serializes and bounds canvas stroke history so it always fits safely inside Firestore's schema limits.
 */
export function serializeWhiteboardStrokes(
  strokes: SyncedWhiteboardStroke[],
  maxBytes = 40000
): string {
  const safeStrokes = Array.isArray(strokes) ? strokes.slice(-60) : [];
  let json = JSON.stringify(safeStrokes);
  if (json.length <= maxBytes) return json;

  const trimmed = safeStrokes.slice(-20);
  json = JSON.stringify(trimmed);
  return json.length <= maxBytes ? json : '[]';
}

export function deserializeWhiteboardStrokes(strokesJson: string): SyncedWhiteboardStroke[] {
  if (!strokesJson || typeof strokesJson !== 'string') return [];
  try {
    const parsed = JSON.parse(strokesJson);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item) =>
          item &&
          typeof item.id === 'string' &&
          typeof item.color === 'string' &&
          typeof item.brushSize === 'number' &&
          Array.isArray(item.points)
      )
      .map((item) => ({
        id: String(item.id).slice(0, 64),
        color: String(item.color).slice(0, 24),
        brushSize: Math.max(1, Math.min(20, Number(item.brushSize) || 4)),
        points: item.points
          .filter(
            (pt: unknown): pt is NormalizedCanvasPoint =>
              Boolean(pt) &&
              typeof (pt as NormalizedCanvasPoint).x === 'number' &&
              typeof (pt as NormalizedCanvasPoint).y === 'number'
          )
          .slice(0, 400)
          .map((pt: NormalizedCanvasPoint) => ({
            x: Math.max(0, Math.min(1, Number(pt.x.toFixed(4)))),
            y: Math.max(0, Math.min(1, Number(pt.y.toFixed(4)))),
          })),
      }));
  } catch {
    return [];
  }
}

export const PREVIEW_BACKEND_NOTICE = 'Live backend active only on deployed Netlify HTTPS URL';

export interface LiveKitPurdahLockState {
  cameraAllowed: boolean;
  effectiveCameraOn: boolean;
  lockCameraButton: boolean;
  overlayTitle: string;
  overlaySubtitle: string;
}

/**
 * Pure state guard for Purdah Mode (Hardware Privacy Lock):
 * When Purdah Mode is ON, video publishing and camera toggling are strictly locked OFF.
 */
export function resolvePurdahCameraState(
  purdahMode: boolean,
  requestedCameraOn: boolean
): LiveKitPurdahLockState {
  if (purdahMode) {
    return {
      cameraAllowed: false,
      effectiveCameraOn: false,
      lockCameraButton: true,
      overlayTitle: 'Your Camera is Off — Purdah Mode active',
      overlaySubtitle:
        'Hardware camera track released • High-clarity voice-only recitation active',
    };
  }

  return {
    cameraAllowed: true,
    effectiveCameraOn: Boolean(requestedCameraOn),
    lockCameraButton: false,
    overlayTitle: 'Your Camera is Off',
    overlaySubtitle:
      'Turn on your camera or keep Purdah Mode active for voice-only classes',
  };
}

/**
 * Builds isolated per-session LiveKit room names:
 * `room_${teacherId}_${studentId}_${sessionId}`
 */
export function buildLiveKitSessionRoomName(params: {
  teacherId: string;
  studentId: string;
  sessionId?: string;
  customRoomName?: string;
}): string {
  const cleanSeg = (raw: string, fallback: string) => {
    const cleaned = String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 34);
    return cleaned || fallback;
  };

  if (params.customRoomName && params.customRoomName.trim()) {
    const cleanedCustom = params.customRoomName
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 128);
    if (cleanedCustom.length >= 3) {
      return cleanedCustom.startsWith('room_') ? cleanedCustom : `room_${cleanedCustom}`.slice(0, 128);
    }
  }

  const teacher = cleanSeg(params.teacherId, 'teacher');
  const student = cleanSeg(params.studentId, 'student');
  const session = cleanSeg(params.sessionId || 'live', 'live');
  return `room_${teacher}_${student}_${session}`.slice(0, 128);
}

/**
 * Opus 48kHz audio-first Qirat/Tajweed capture constraints with toggleable Clear Audio voice isolation.
 */
export function buildLiveKitAudioCaptureOptions(clearAudioEnabled: boolean): {
  sampleRate: number;
  channelCount: number;
  echoCancellation: boolean;
  noiseSuppression: boolean;
  autoGainControl: boolean;
  voiceIsolation: boolean;
} {
  return {
    sampleRate: 48000,
    channelCount: 1,
    echoCancellation: true,
    noiseSuppression: Boolean(clearAudioEnabled),
    autoGainControl: true,
    voiceIsolation: Boolean(clearAudioEnabled),
  };
}

/**
 * LiveKit Room options tuned for 3G/4G Qirat & Tajweed clarity (`adaptiveStream`, `dynacast`, `dtx`).
 */
export function buildLiveKitRoomConfigOptions(clearAudioEnabled: boolean) {
  return {
    adaptiveStream: true,
    dynacast: true,
    disconnectOnPageLeave: true,
    stopLocalTrackOnUnpublish: true,
    audioCaptureDefaults: buildLiveKitAudioCaptureOptions(clearAudioEnabled),
    publishDefaults: {
      dtx: true,
      red: true,
    },
  };
}

/**
 * Detects static preview environments (e.g. AI Studio preview) where Netlify Functions
 * are not mounted (`/api/live/*` returns 404 or HTML instead of JSON).
 */
export function isStaticPreviewApiFallback(status: number, contentType?: string | null): boolean {
  if (status === 404) return true;
  const ct = String(contentType || '').toLowerCase();
  if (ct && !ct.includes('application/json')) return true;
  return false;
}

