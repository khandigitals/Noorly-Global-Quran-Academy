import {
  evaluateAdhanAudioSetting,
  evaluatePrePrayerNotificationState,
  formatCountdownHMS,
  formatSecondsTo12HourTime,
  parsePrayerTimeStrToSeconds,
  resolveNearestCityForCoordinates,
  type PrePrayerNotificationEvaluation,
} from '../utils/academyLogic';

export const STORAGE_KEY = 'noorly_prayer_notifications_v1';
export const CUSTOM_ADHAN_AUDIO_STORAGE_KEY = 'noorly_custom_adhan_audio_v1';
export const PRE_PRAYER_LEAD_TIME_STORAGE_KEY = 'noorly_pre_prayer_lead_time_minutes_v1';
export const PRE_PRAYER_LEAD_TIME_MINUTES = 15;
export const TEST_NOTIFICATION_PREVIEW_DURATION_MS = 5000;
export const TEST_NOTIFICATION_PREVIEW_DURATION_SECONDS = 5;

export interface PrePrayerLeadTimeOption {
  minutes: number;
  label: string;
  shortLabel: string;
}

export const PRE_PRAYER_LEAD_TIME_OPTIONS: PrePrayerLeadTimeOption[] = [
  { minutes: 5, label: '5 Minutes Before Waqt', shortLabel: '5m Before' },
  { minutes: 10, label: '10 Minutes Before Waqt', shortLabel: '10m Before' },
  { minutes: 15, label: '15 Minutes Before Waqt (Default)', shortLabel: '15m Before' },
  { minutes: 20, label: '20 Minutes Before Waqt', shortLabel: '20m Before' },
  { minutes: 30, label: '30 Minutes Before Waqt', shortLabel: '30m Before' },
  { minutes: 45, label: '45 Minutes Before Waqt', shortLabel: '45m Before' },
  { minutes: 60, label: '60 Minutes (1 Hour) Before Waqt', shortLabel: '60m Before' },
];

export function normalizePrePrayerLeadTimeMinutes(value: unknown): number {
  const num = Number(value);
  if (Number.isFinite(num) && num >= 1 && num <= 120) {
    return Math.round(num);
  }
  return PRE_PRAYER_LEAD_TIME_MINUTES;
}

export interface AdhanAudioPreset {
  id: 'makkah-default' | 'madinah-nabawi' | 'al-aqsa-quds';
  label: string;
  arabicTitle: string;
  audioUrl: string;
}

export const ADHAN_AUDIO_PRESETS: AdhanAudioPreset[] = [
  {
    id: 'makkah-default',
    label: 'Makkah Al-Haram Adhan (Default)',
    arabicTitle: 'أذان الحرم المكي',
    audioUrl: 'https://cdn.islamic.network/quran/audio/128/ar.alafasy/1.mp3',
  },
  {
    id: 'madinah-nabawi',
    label: 'Madinah Al-Munawwarah Adhan',
    arabicTitle: 'أذان المسجد النبوي',
    audioUrl: 'https://cdn.islamic.network/quran/audio/128/ar.alafasy/2.mp3',
  },
  {
    id: 'al-aqsa-quds',
    label: 'Masjid Al-Aqsa Melodic Adhan',
    arabicTitle: 'أذان المسجد الأقصى',
    audioUrl: 'https://cdn.islamic.network/quran/audio/128/ar.alafasy/3.mp3',
  },
];

export interface StoredNotificationPrefs {
  enabled: boolean;
  soundChimeEnabled: boolean;
  leadTimeMinutes: number;
  lastNotifiedKey: string | null;
  selectedAdhanPresetId: string;
  customAdhanFileName: string | null;
  customAdhanDataUrl: string | null;
  customAdhanMimeType: string | null;
}

export interface DispatchedAlertRecord {
  id: string;
  waqtName: string;
  waqtArabic: string;
  waqtTimeStr: string;
  alertTriggerTimeStr: string;
  locationLabel: string;
  title: string;
  body: string;
  triggeredAt: string;
  deliveryChannel: 'Browser + In-App Alert' | 'In-App Worship Alert';
  adhanSoundPlayed: boolean;
  adhanAudioLabel: string;
  adhanTrackLabel: string;
  adhanAudioSourceUrl: string | null;
  previewDurationSeconds?: number;
}

export interface PrePrayerAlertCalculation {
  waqtName: string;
  waqtArabic: string;
  waqtTimeStr: string;
  waqtTimeSeconds: number;
  leadTimeMinutes: number;
  alertTriggerSeconds: number;
  alertTriggerTimeStr: string;
  secondsUntilWaqt: number;
  secondsUntilAlert: number;
  minutesUntilWaqt: number;
  formattedCountdownToWaqt: string;
  formattedCountdownToAlert: string;
  isWithin15MinWindow: boolean;
}

export interface ActiveAdhanAudioSource {
  sourceType: 'custom' | 'preset';
  presetId: string;
  label: string;
  audioUrl: string;
  fileName: string | null;
}

export interface AdhanPreviewStatusEventDetail {
  isPlaying: boolean;
  durationMs: number;
  durationSeconds: number;
  source: ActiveAdhanAudioSource | null;
}

// In-memory cache for custom Adhan audio URLs in case a large audio file exceeds localStorage quota
let inMemoryCustomAdhan: {
  fileName: string | null;
  dataUrl: string | null;
  mimeType: string | null;
} = {
  fileName: null,
  dataUrl: null,
  mimeType: null,
};

let inMemoryLeadTimeMinutes: number = PRE_PRAYER_LEAD_TIME_MINUTES;
let activeCustomAudioElement: HTMLAudioElement | null = null;
let activePreviewTimeoutId: ReturnType<typeof setTimeout> | null = null;

/**
 * Calculates the pre-prayer alert time for a given Waqt time string using the user's configured
 * lead time in minutes (default 15 minutes) and determines whether `nowSeconds` is inside the alert window.
 */
export function calculate15MinutePrePrayerAlert(params: {
  waqtName: string;
  waqtArabic?: string;
  waqtTimeStr: string;
  nowSeconds: number;
  leadTimeMinutes?: number;
}): PrePrayerAlertCalculation {
  const fallbackLeadTime = loadNotificationPrefs().leadTimeMinutes;
  const leadTimeMinutes = normalizePrePrayerLeadTimeMinutes(
    params.leadTimeMinutes ?? fallbackLeadTime
  );
  const leadTimeSeconds = leadTimeMinutes * 60;
  const waqtTimeSeconds = parsePrayerTimeStrToSeconds(params.waqtTimeStr);
  const nowSecs = ((Math.floor(params.nowSeconds) % 86400) + 86400) % 86400;

  const alertTriggerSeconds =
    ((waqtTimeSeconds - leadTimeSeconds) % 86400 + 86400) % 86400;
  const alertTriggerTimeStr = formatSecondsTo12HourTime(alertTriggerSeconds);

  const secondsUntilWaqt =
    nowSecs <= waqtTimeSeconds
      ? waqtTimeSeconds - nowSecs
      : 86400 - nowSecs + waqtTimeSeconds;

  const secondsUntilAlert = Math.max(0, secondsUntilWaqt - leadTimeSeconds);
  const minutesUntilWaqt = Math.max(1, Math.ceil(secondsUntilWaqt / 60));
  const isWithin15MinWindow =
    secondsUntilWaqt > 0 && secondsUntilWaqt <= leadTimeSeconds;

  return {
    waqtName: params.waqtName,
    waqtArabic: params.waqtArabic || '',
    waqtTimeStr: params.waqtTimeStr,
    waqtTimeSeconds,
    leadTimeMinutes,
    alertTriggerSeconds,
    alertTriggerTimeStr,
    secondsUntilWaqt,
    secondsUntilAlert,
    minutesUntilWaqt,
    formattedCountdownToWaqt: formatCountdownHMS(secondsUntilWaqt),
    formattedCountdownToAlert: formatCountdownHMS(secondsUntilAlert),
    isWithin15MinWindow,
  };
}

export const calculatePrePrayerAlert = calculate15MinutePrePrayerAlert;

export function loadNotificationPrefs(): StoredNotificationPrefs {
  let customFileName = inMemoryCustomAdhan.fileName;
  let customDataUrl = inMemoryCustomAdhan.dataUrl;
  let customMimeType = inMemoryCustomAdhan.mimeType;
  let savedLeadTime = inMemoryLeadTimeMinutes;

  try {
    if (typeof localStorage !== 'undefined') {
      const rawLeadTime = localStorage.getItem(PRE_PRAYER_LEAD_TIME_STORAGE_KEY);
      if (rawLeadTime !== null && rawLeadTime !== '') {
        savedLeadTime = normalizePrePrayerLeadTimeMinutes(rawLeadTime);
        inMemoryLeadTimeMinutes = savedLeadTime;
      }

      const rawCustom = localStorage.getItem(CUSTOM_ADHAN_AUDIO_STORAGE_KEY);
      if (rawCustom) {
        const parsedCustom = JSON.parse(rawCustom);
        if (parsedCustom.fileName && parsedCustom.dataUrl) {
          customFileName = String(parsedCustom.fileName);
          customDataUrl = String(parsedCustom.dataUrl);
          customMimeType = parsedCustom.mimeType ? String(parsedCustom.mimeType) : 'audio/mpeg';
          inMemoryCustomAdhan = {
            fileName: customFileName,
            dataUrl: customDataUrl,
            mimeType: customMimeType,
          };
        }
      }

      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const resolvedFileName = parsed.customAdhanFileName || customFileName || null;
        const resolvedDataUrl = parsed.customAdhanDataUrl || customDataUrl || null;
        const resolvedMimeType = parsed.customAdhanMimeType || customMimeType || null;
        const selectedAdhanPresetId =
          parsed.selectedAdhanPresetId ||
          (resolvedFileName && resolvedDataUrl ? 'custom' : 'makkah-default');
        const resolvedLeadTime = normalizePrePrayerLeadTimeMinutes(
          parsed.leadTimeMinutes ?? savedLeadTime
        );
        inMemoryLeadTimeMinutes = resolvedLeadTime;

        return {
          enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
          soundChimeEnabled:
            typeof parsed.soundChimeEnabled === 'boolean'
              ? parsed.soundChimeEnabled
              : true,
          leadTimeMinutes: resolvedLeadTime,
          lastNotifiedKey: parsed.lastNotifiedKey || null,
          selectedAdhanPresetId,
          customAdhanFileName: resolvedFileName,
          customAdhanDataUrl: resolvedDataUrl,
          customAdhanMimeType: resolvedMimeType,
        };
      }
    }
  } catch {
    // ignore storage errors
  }

  return {
    enabled: true,
    soundChimeEnabled: true,
    leadTimeMinutes: normalizePrePrayerLeadTimeMinutes(savedLeadTime),
    lastNotifiedKey: null,
    selectedAdhanPresetId: customFileName && customDataUrl ? 'custom' : 'makkah-default',
    customAdhanFileName: customFileName || null,
    customAdhanDataUrl: customDataUrl || null,
    customAdhanMimeType: customMimeType || null,
  };
}

export function saveNotificationPrefs(prefs: StoredNotificationPrefs): void {
  const normalizedLeadTime = normalizePrePrayerLeadTimeMinutes(prefs.leadTimeMinutes);
  inMemoryLeadTimeMinutes = normalizedLeadTime;
  inMemoryCustomAdhan = {
    fileName: prefs.customAdhanFileName,
    dataUrl: prefs.customAdhanDataUrl,
    mimeType: prefs.customAdhanMimeType,
  };

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PRE_PRAYER_LEAD_TIME_STORAGE_KEY, String(normalizedLeadTime));

      if (prefs.customAdhanFileName && prefs.customAdhanDataUrl) {
        try {
          localStorage.setItem(
            CUSTOM_ADHAN_AUDIO_STORAGE_KEY,
            JSON.stringify({
              fileName: prefs.customAdhanFileName,
              dataUrl: prefs.customAdhanDataUrl,
              mimeType: prefs.customAdhanMimeType || 'audio/mpeg',
            })
          );
        } catch {
          // If the Data URL exceeds localStorage quota, keep it in inMemoryCustomAdhan
        }
      } else {
        localStorage.removeItem(CUSTOM_ADHAN_AUDIO_STORAGE_KEY);
      }

      const lightweightPrefs: StoredNotificationPrefs = {
        ...prefs,
        leadTimeMinutes: normalizedLeadTime,
        customAdhanDataUrl:
          prefs.customAdhanDataUrl && prefs.customAdhanDataUrl.length < 2500000
            ? prefs.customAdhanDataUrl
            : null,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(lightweightPrefs));
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Updates and persists the user's pre-prayer notification timing preference (in minutes)
 * in localStorage and broadcasts the change across Worship Hub components.
 */
export function setPrePrayerLeadTimeMinutes(
  leadTimeMinutesInput: number | string
): StoredNotificationPrefs {
  const nextMinutes = normalizePrePrayerLeadTimeMinutes(leadTimeMinutesInput);
  const current = loadNotificationPrefs();
  const updated: StoredNotificationPrefs = {
    ...current,
    leadTimeMinutes: nextMinutes,
    lastNotifiedKey:
      current.leadTimeMinutes !== nextMinutes ? null : current.lastNotifiedKey,
  };
  saveNotificationPrefs(updated);
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent('noorly:prayer-notif-prefs-updated'));
  }
  return updated;
}

/**
 * Validates that a user-selected file is an acceptable audio file (.mp3, .wav, .ogg, .m4a, .aac, .webm).
 */
export function validateCustomAdhanAudioFile(file: {
  name: string;
  type?: string;
  size?: number;
}): { valid: boolean; error?: string } {
  if (!file || !file.name) {
    return { valid: false, error: 'Please select an audio file.' };
  }
  const lowerName = file.name.trim().toLowerCase();
  const allowedExtensions = ['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.webm', '.flac'];
  const hasAllowedExt = allowedExtensions.some((ext) => lowerName.endsWith(ext));
  const hasAudioMime = Boolean(file.type && file.type.toLowerCase().startsWith('audio/'));

  if (!hasAllowedExt && !hasAudioMime) {
    return {
      valid: false,
      error: 'Unsupported file format. Please choose an audio file (MP3, WAV, OGG, M4A, or AAC).',
    };
  }

  // Max 15 MB audio file
  if (typeof file.size === 'number' && file.size > 15 * 1024 * 1024) {
    return {
      valid: false,
      error: 'Audio file is too large (maximum 15 MB). Please choose a shorter Adhan clip.',
    };
  }

  return { valid: true };
}

/**
 * Reads a browser File object into a persistent Data URL string for storage and playback.
 */
export function readAudioFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof FileReader !== 'undefined') {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('Failed to read audio file data.'));
        }
      };
      reader.onerror = () => reject(new Error('Could not read the selected audio file.'));
      reader.readAsDataURL(file);
      return;
    }
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      resolve(URL.createObjectURL(file));
      return;
    }
    reject(new Error('File reading is not supported in this environment.'));
  });
}

/**
 * Stores a custom Adhan audio file selection (filename + Data URL / Object URL),
 * sets the active preset to `'custom'`, ensures Adhan notification sounds are enabled,
 * and broadcasts the update across Worship Hub components.
 */
export function storeCustomAdhanAudioSelection(params: {
  fileName: string;
  dataUrl: string;
  mimeType?: string;
}): StoredNotificationPrefs {
  const current = loadNotificationPrefs();
  const cleanName = params.fileName.trim();
  const updated: StoredNotificationPrefs = {
    ...current,
    soundChimeEnabled: true,
    selectedAdhanPresetId: 'custom',
    customAdhanFileName: cleanName,
    customAdhanDataUrl: params.dataUrl,
    customAdhanMimeType: params.mimeType || 'audio/mpeg',
  };
  saveNotificationPrefs(updated);
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent('noorly:prayer-notif-prefs-updated'));
  }
  return updated;
}

/**
 * Handles a File object from an `<input type="file" accept="audio/*" />`,
 * validates it, converts it to a Data URL, stores it in preferences, and returns the updated state.
 */
export async function handleCustomAdhanFileUpload(file: File): Promise<{
  success: boolean;
  prefs: StoredNotificationPrefs;
  error?: string;
}> {
  const validation = validateCustomAdhanAudioFile(file);
  if (!validation.valid) {
    return {
      success: false,
      prefs: loadNotificationPrefs(),
      error: validation.error,
    };
  }

  try {
    const dataUrl = await readAudioFileAsDataUrl(file);
    const updatedPrefs = storeCustomAdhanAudioSelection({
      fileName: file.name,
      dataUrl,
      mimeType: file.type || 'audio/mpeg',
    });
    return {
      success: true,
      prefs: updatedPrefs,
    };
  } catch (err) {
    return {
      success: false,
      prefs: loadNotificationPrefs(),
      error: err instanceof Error ? err.message : 'Could not load custom Adhan file.',
    };
  }
}

/**
 * Switches between built-in Adhan audio presets or the user's uploaded custom Adhan file.
 */
export function selectAdhanAudioPreset(presetId: string): StoredNotificationPrefs {
  const current = loadNotificationPrefs();
  const isCustomValid =
    presetId === 'custom' &&
    Boolean(current.customAdhanFileName && current.customAdhanDataUrl);
  const matchingPreset = ADHAN_AUDIO_PRESETS.find((p) => p.id === presetId);

  const nextPresetId = isCustomValid
    ? 'custom'
    : matchingPreset
    ? matchingPreset.id
    : 'makkah-default';

  const updated: StoredNotificationPrefs = {
    ...current,
    selectedAdhanPresetId: nextPresetId,
  };
  saveNotificationPrefs(updated);
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent('noorly:prayer-notif-prefs-updated'));
  }
  return updated;
}

/**
 * Clears any stored custom Adhan audio file and resets back to the default Makkah Adhan.
 */
export function clearCustomAdhanAudio(): StoredNotificationPrefs {
  const current = loadNotificationPrefs();
  const updated: StoredNotificationPrefs = {
    ...current,
    selectedAdhanPresetId: 'makkah-default',
    customAdhanFileName: null,
    customAdhanDataUrl: null,
    customAdhanMimeType: null,
  };
  saveNotificationPrefs(updated);
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent('noorly:prayer-notif-prefs-updated'));
  }
  return updated;
}

/**
 * Resolves which Adhan audio track (custom uploaded file vs built-in preset) should be played
 * when a prayer notification triggers.
 */
export function resolveActiveAdhanAudioSource(
  prefsInput?: StoredNotificationPrefs
): ActiveAdhanAudioSource {
  const prefs = prefsInput || loadNotificationPrefs();
  if (
    prefs.selectedAdhanPresetId === 'custom' &&
    prefs.customAdhanFileName &&
    prefs.customAdhanDataUrl
  ) {
    return {
      sourceType: 'custom',
      presetId: 'custom',
      label: `Custom Adhan: ${prefs.customAdhanFileName}`,
      audioUrl: prefs.customAdhanDataUrl,
      fileName: prefs.customAdhanFileName,
    };
  }

  const preset =
    ADHAN_AUDIO_PRESETS.find((p) => p.id === prefs.selectedAdhanPresetId) ||
    ADHAN_AUDIO_PRESETS[0];

  return {
    sourceType: 'preset',
    presetId: preset.id,
    label: preset.label,
    audioUrl: preset.audioUrl,
    fileName: null,
  };
}

export function stopConfiguredAdhanAudio(): void {
  if (activePreviewTimeoutId !== null) {
    clearTimeout(activePreviewTimeoutId);
    activePreviewTimeoutId = null;
  }
  if (activeCustomAudioElement) {
    try {
      activeCustomAudioElement.pause();
      activeCustomAudioElement.currentTime = 0;
    } catch {
      // ignore
    }
    activeCustomAudioElement = null;
  }
  if (typeof window !== 'undefined') {
    const w = window as unknown as {
      stopAllAudio?: () => void;
    };
    if (typeof w.stopAllAudio === 'function') {
      try {
        w.stopAllAudio();
      } catch {
        // ignore
      }
    }
    if (typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(
        new CustomEvent<AdhanPreviewStatusEventDetail>('noorly:adhan-preview-state', {
          detail: {
            isPlaying: false,
            durationMs: 0,
            durationSeconds: 0,
            source: null,
          },
        })
      );
    }
  }
}

/**
 * Plays the currently configured Adhan audio file (either the user's custom uploaded Adhan file
 * or the selected Adhan preset). When `options.durationMs` (e.g. 5000ms for a 5-second preview)
 * is provided, automatically stops the Adhan playback after that duration.
 */
export function playConfiguredAdhanAudio(
  prefsInput?: StoredNotificationPrefs,
  options?: {
    durationMs?: number;
    onPreviewComplete?: () => void;
  }
): {
  played: boolean;
  source: ActiveAdhanAudioSource;
  previewDurationMs: number | null;
} {
  const prefs = prefsInput || loadNotificationPrefs();
  const source = resolveActiveAdhanAudioSource(prefs);
  const previewDurationMs =
    typeof options?.durationMs === 'number' && options.durationMs > 0
      ? options.durationMs
      : null;

  stopConfiguredAdhanAudio();

  if (typeof window === 'undefined') {
    return { played: false, source, previewDurationMs };
  }

  const w = window as unknown as {
    showToast?: (msg: string, color?: string) => void;
    playAdhanPreview?: () => void;
    APP_STATE?: {
      currentAudio?: HTMLAudioElement | null;
    };
    Audio?: typeof Audio;
  };

  let played = false;

  if (typeof w.Audio === 'function') {
    try {
      const audio = new w.Audio(source.audioUrl);
      activeCustomAudioElement = audio;
      if (w.APP_STATE) {
        w.APP_STATE.currentAudio = audio;
      }
      const playPromise = audio.play();
      played = true;
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            if (typeof w.showToast === 'function') {
              const durationNote = previewDurationMs
                ? ` (${Math.round(previewDurationMs / 1000)}s Preview)`
                : '';
              w.showToast(`Playing: ${source.label}${durationNote}`, 'teal');
            }
          })
          .catch(() => {
            // In headless or restricted environments where data URL or remote audio cannot decode, fall back cleanly
            if (source.sourceType === 'preset' && typeof w.playAdhanPreview === 'function') {
              try {
                w.playAdhanPreview();
              } catch {
                // ignore
              }
            }
          });
      }
    } catch {
      played = false;
    }
  } else if (typeof w.playAdhanPreview === 'function') {
    try {
      w.playAdhanPreview();
      played = true;
    } catch {
      played = false;
    }
  }

  if (previewDurationMs !== null) {
    const durationSeconds = Math.max(1, Math.round(previewDurationMs / 1000));
    if (typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(
        new CustomEvent<AdhanPreviewStatusEventDetail>('noorly:adhan-preview-state', {
          detail: {
            isPlaying: true,
            durationMs: previewDurationMs,
            durationSeconds,
            source,
          },
        })
      );
    }

    activePreviewTimeoutId = setTimeout(() => {
      activePreviewTimeoutId = null;
      stopConfiguredAdhanAudio();
      if (typeof options?.onPreviewComplete === 'function') {
        options.onPreviewComplete();
      }
    }, previewDurationMs);
  }

  return { played, source, previewDurationMs };
}

export function getBrowserNotificationPermission():
  | 'granted'
  | 'denied'
  | 'default'
  | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<
  'granted' | 'denied' | 'default' | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (window.Notification.permission === 'default') {
    try {
      const result = await window.Notification.requestPermission();
      return result;
    } catch {
      return window.Notification.permission;
    }
  }
  return window.Notification.permission;
}

export function readCurrentNamazAppState(): {
  city: string;
  fiqh: 'hanafi' | 'shafi';
  gpsLocked: boolean;
  lat: number;
  lng: number;
} {
  if (typeof window === 'undefined') {
    return {
      city: 'Islamabad',
      fiqh: 'hanafi',
      gpsLocked: false,
      lat: 33.6844,
      lng: 73.0479,
    };
  }
  const w = window as unknown as {
    APP_STATE?: {
      namaz?: {
        city?: string;
        fiqh?: 'hanafi' | 'shafi';
        gpsLocked?: boolean;
        lat?: number;
        lng?: number;
      };
    };
  };
  const namaz = w.APP_STATE?.namaz;
  return {
    city: namaz?.city || 'Islamabad',
    fiqh: namaz?.fiqh === 'shafi' ? 'shafi' : 'hanafi',
    gpsLocked: Boolean(namaz?.gpsLocked),
    lat: typeof namaz?.lat === 'number' ? namaz.lat : 33.6844,
    lng: typeof namaz?.lng === 'number' ? namaz.lng : 73.0479,
  };
}

/**
 * Triggers the browser's Notification API (when granted) along with the user's selected/custom
 * Adhan audio file and in-app Worship Hub alert banner when a prayer time is within the 15-minute pre-Waqt window,
 * or when triggered as a 5-second Test Notification preview.
 */
export function triggerBrowserPrePrayerNotification(params: {
  evalState: PrePrayerNotificationEvaluation;
  adhanSoundEnabled: boolean;
  isManualPreview?: boolean;
  prefsOverride?: StoredNotificationPrefs;
  previewDurationMs?: number;
  onPreviewComplete?: () => void;
}): DispatchedAlertRecord {
  const {
    evalState,
    adhanSoundEnabled,
    isManualPreview = false,
    prefsOverride,
    previewDurationMs,
    onPreviewComplete,
  } = params;
  let browserDispatched = false;
  const currentPerm = getBrowserNotificationPermission();
  const prefs = prefsOverride || loadNotificationPrefs();
  const activeSource = resolveActiveAdhanAudioSource(prefs);

  const effectivePreviewDurationMs =
    typeof previewDurationMs === 'number' && previewDurationMs > 0
      ? previewDurationMs
      : isManualPreview
      ? TEST_NOTIFICATION_PREVIEW_DURATION_MS
      : undefined;

  const previewDurationSeconds = effectivePreviewDurationMs
    ? Math.max(1, Math.round(effectivePreviewDurationMs / 1000))
    : undefined;

  const audioSetting = evaluateAdhanAudioSetting({
    notificationsEnabled: true,
    adhanSoundEnabled,
    isAlertTriggered: true,
  });

  const title = isManualPreview
    ? `Test Notification (5s Adhan Preview): ${evalState.nextWaqtName} (${evalState.nextWaqtArabic})`
    : evalState.notificationTitle;
  const body = evalState.notificationBody;

  if (
    currentPerm === 'granted' &&
    typeof window !== 'undefined' &&
    'Notification' in window
  ) {
    try {
      new window.Notification(title, {
        body,
        silent: !audioSetting.shouldPlayAdhanAudio,
        tag: isManualPreview
          ? `noorly-pre-waqt-preview-${Date.now()}`
          : evalState.notificationKey,
      });
      browserDispatched = true;
    } catch {
      browserDispatched = false;
    }
  }

  if (audioSetting.shouldPlayAdhanAudio) {
    playConfiguredAdhanAudio(prefs, {
      durationMs: effectivePreviewDurationMs,
      onPreviewComplete,
    });
  } else {
    stopConfiguredAdhanAudio();
  }

  const trackDisplayName =
    activeSource.sourceType === 'custom' && activeSource.fileName
      ? activeSource.fileName
      : activeSource.label;

  const adhanAudioLabel = audioSetting.shouldPlayAdhanAudio
    ? previewDurationSeconds
      ? `Adhan Audio Played (${trackDisplayName} · ${previewDurationSeconds}s Preview)`
      : `Adhan Audio Played (${trackDisplayName})`
    : 'Silent Alert (Adhan Muted)';

  if (typeof window !== 'undefined') {
    const w = window as unknown as {
      showToast?: (msg: string, color?: string) => void;
    };
    if (typeof w.showToast === 'function') {
      w.showToast(
        `${title} — ${evalState.nextWaqtName} at ${evalState.nextWaqtTimeStr} (${evalState.locationLabel}) • ${adhanAudioLabel}`,
        'teal'
      );
    }
  }

  const nowStr = new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const alertRecord: DispatchedAlertRecord = {
    id: `${evalState.notificationKey}-${Date.now()}`,
    waqtName: evalState.nextWaqtName,
    waqtArabic: evalState.nextWaqtArabic,
    waqtTimeStr: evalState.nextWaqtTimeStr,
    alertTriggerTimeStr: evalState.alertTriggerTimeStr,
    locationLabel: evalState.locationLabel,
    title,
    body,
    triggeredAt: nowStr,
    deliveryChannel: browserDispatched
      ? 'Browser + In-App Alert'
      : 'In-App Worship Alert',
    adhanSoundPlayed: audioSetting.shouldPlayAdhanAudio,
    adhanAudioLabel,
    adhanTrackLabel: activeSource.label,
    adhanAudioSourceUrl: audioSetting.shouldPlayAdhanAudio ? activeSource.audioUrl : null,
    previewDurationSeconds,
  };

  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(
      new CustomEvent('noorly:prayer-notif-dispatched', { detail: alertRecord })
    );
  }

  return alertRecord;
}

/**
 * Triggers a 'Test Notification' with a 5-second Adhan audio preview so users can verify
 * their notification settings and custom or preset Adhan audio files in the Worship Hub.
 */
export function triggerFiveSecondAdhanTestNotification(params?: {
  evalState?: PrePrayerNotificationEvaluation;
  prefsOverride?: StoredNotificationPrefs;
  durationMs?: number;
  onPreviewComplete?: () => void;
}): DispatchedAlertRecord & {
  previewDurationMs: number;
  previewDurationSeconds: number;
} {
  const currentPrefs = params?.prefsOverride || loadNotificationPrefs();
  const activePrefs: StoredNotificationPrefs = currentPrefs.enabled
    ? currentPrefs
    : { ...currentPrefs, enabled: true };

  if (!currentPrefs.enabled) {
    saveNotificationPrefs(activePrefs);
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('noorly:prayer-notif-prefs-updated'));
    }
  }

  const durationMs =
    typeof params?.durationMs === 'number' && params.durationMs > 0
      ? params.durationMs
      : TEST_NOTIFICATION_PREVIEW_DURATION_MS;
  const previewDurationSeconds = Math.max(1, Math.round(durationMs / 1000));

  const evalState =
    params?.evalState ||
    (() => {
      const namaz = readCurrentNamazAppState();
      const now = new Date();
      const nowSeconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
      return evaluatePrePrayerNotificationState({
        city: namaz.city,
        fiqh: namaz.fiqh,
        gpsLocked: namaz.gpsLocked,
        lat: namaz.lat,
        lng: namaz.lng,
        nowSeconds,
        enabled: activePrefs.enabled,
        adhanSoundEnabled: activePrefs.soundChimeEnabled,
        leadTimeMinutes: activePrefs.leadTimeMinutes,
      });
    })();

  const record = triggerBrowserPrePrayerNotification({
    evalState,
    adhanSoundEnabled: activePrefs.soundChimeEnabled,
    isManualPreview: true,
    prefsOverride: activePrefs,
    previewDurationMs: durationMs,
    onPreviewComplete: params?.onPreviewComplete,
  });

  return {
    ...record,
    previewDurationMs: durationMs,
    previewDurationSeconds,
  };
}

/**
 * Creates a DOM 'Test Notification' button element configured to trigger the 5-second Adhan preview
 * when clicked in the Worship Hub.
 */
export function createWorshipHubTestNotificationButton(options?: {
  id?: string;
  label?: string;
  onTriggered?: (
    record: DispatchedAlertRecord & {
      previewDurationMs: number;
      previewDurationSeconds: number;
    }
  ) => void;
}): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = options?.id || 'worship-hub-test-notification-btn';
  btn.textContent = options?.label || 'Test Notification (5s Adhan Preview)';
  btn.setAttribute('aria-label', 'Test Notification - Trigger 5-second Adhan preview');
  btn.addEventListener('click', () => {
    const result = triggerFiveSecondAdhanTestNotification();
    options?.onTriggered?.(result);
  });
  return btn;
}

/**
 * Creates a DOM `<select>` dropdown element allowing users to customize the pre-prayer notification
 * timing (e.g. 5, 10, 15, 20, 30, 45, or 60 minutes before Waqt) and persists the selection in localStorage.
 */
export function createPrePrayerTimingDropdown(options?: {
  id?: string;
  onChange?: (minutes: number, prefs: StoredNotificationPrefs) => void;
}): HTMLSelectElement {
  const select = document.createElement('select');
  select.id = options?.id || 'pre-prayer-lead-time-select';
  select.setAttribute('aria-label', 'Pre-Prayer Notification Timing');

  const currentPrefs = loadNotificationPrefs();
  for (const opt of PRE_PRAYER_LEAD_TIME_OPTIONS) {
    const optionEl = document.createElement('option');
    optionEl.value = String(opt.minutes);
    optionEl.textContent = opt.label;
    if (opt.minutes === currentPrefs.leadTimeMinutes) {
      optionEl.selected = true;
    }
    select.appendChild(optionEl);
  }

  select.addEventListener('change', () => {
    const updated = setPrePrayerLeadTimeMinutes(Number(select.value));
    options?.onChange?.(updated.leadTimeMinutes, updated);
  });

  return select;
}

export {
  evaluateAdhanAudioSetting,
  evaluatePrePrayerNotificationState,
  resolveNearestCityForCoordinates,
  type PrePrayerNotificationEvaluation,
};
