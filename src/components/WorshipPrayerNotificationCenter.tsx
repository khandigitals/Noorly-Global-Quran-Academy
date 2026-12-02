import React, { useEffect, useState, useCallback, useRef } from 'react';
import { createRoot, Root } from 'react-dom/client';
import {
  ADHAN_AUDIO_PRESETS,
  clearCustomAdhanAudio,
  evaluateAdhanAudioSetting,
  evaluatePrePrayerNotificationState,
  getBrowserNotificationPermission,
  handleCustomAdhanFileUpload,
  loadNotificationPrefs,
  playConfiguredAdhanAudio,
  PRE_PRAYER_LEAD_TIME_OPTIONS,
  readCurrentNamazAppState,
  requestBrowserNotificationPermission,
  resolveActiveAdhanAudioSource,
  resolveNearestCityForCoordinates,
  saveNotificationPrefs,
  selectAdhanAudioPreset,
  setPrePrayerLeadTimeMinutes,
  stopConfiguredAdhanAudio,
  TEST_NOTIFICATION_PREVIEW_DURATION_MS,
  TEST_NOTIFICATION_PREVIEW_DURATION_SECONDS,
  triggerBrowserPrePrayerNotification,
  triggerFiveSecondAdhanTestNotification,
  type AdhanPreviewStatusEventDetail,
  type DispatchedAlertRecord,
  type PrePrayerNotificationEvaluation,
  type StoredNotificationPrefs,
} from './WorshipPrayerNotificationCenter.ts';

const WorshipPrayerNotificationManager: React.FC<{ mode: 'header' | 'namaz-panel' }> = ({
  mode,
}) => {
  const [prefs, setPrefs] = useState<StoredNotificationPrefs>(() => loadNotificationPrefs());
  const [permission, setPermission] = useState<'granted' | 'denied' | 'default' | 'unsupported'>(
    () => getBrowserNotificationPermission()
  );
  const [activeAlert, setActiveAlert] = useState<DispatchedAlertRecord | null>(null);
  const [recentAlerts, setRecentAlerts] = useState<DispatchedAlertRecord[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewCountdown, setPreviewCountdown] = useState<{
    isPlaying: boolean;
    secondsLeft: number;
    trackLabel: string;
  }>({
    isPlaying: false,
    secondsLeft: 0,
    trackLabel: '',
  });
  const [evaluation, setEvaluation] = useState<PrePrayerNotificationEvaluation>(() => {
    const namaz = readCurrentNamazAppState();
    const initialPrefs = loadNotificationPrefs();
    const now = new Date();
    const nowSeconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    return evaluatePrePrayerNotificationState({
      city: namaz.city,
      fiqh: namaz.fiqh,
      gpsLocked: namaz.gpsLocked,
      lat: namaz.lat,
      lng: namaz.lng,
      nowSeconds,
      enabled: initialPrefs.enabled,
      adhanSoundEnabled: initialPrefs.soundChimeEnabled,
      leadTimeMinutes: initialPrefs.leadTimeMinutes,
    });
  });

  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync prefs across both header and namaz-panel instances via custom event
  useEffect(() => {
    const handleSync = () => {
      setPrefs(loadNotificationPrefs());
      setPermission(getBrowserNotificationPermission());
    };
    const handleAlertDispatched = (e: Event) => {
      const custom = e as CustomEvent<DispatchedAlertRecord>;
      if (custom.detail) {
        setActiveAlert(custom.detail);
        setRecentAlerts((prev) =>
          [custom.detail, ...prev.filter((a) => a.id !== custom.detail.id)].slice(0, 4)
        );
      }
    };
    const handleAlertDismissed = () => {
      setActiveAlert(null);
    };
    const handlePreviewState = (e: Event) => {
      const custom = e as CustomEvent<AdhanPreviewStatusEventDetail>;
      if (custom.detail?.isPlaying) {
        setPreviewCountdown({
          isPlaying: true,
          secondsLeft: custom.detail.durationSeconds || TEST_NOTIFICATION_PREVIEW_DURATION_SECONDS,
          trackLabel: custom.detail.source?.label || 'Adhan Preview',
        });
      } else {
        setPreviewCountdown({
          isPlaying: false,
          secondsLeft: 0,
          trackLabel: '',
        });
      }
    };

    window.addEventListener('noorly:prayer-notif-prefs-updated', handleSync);
    window.addEventListener('noorly:prayer-notif-dispatched', handleAlertDispatched);
    window.addEventListener('noorly:prayer-notif-dismissed', handleAlertDismissed);
    window.addEventListener('noorly:adhan-preview-state', handlePreviewState);
    return () => {
      window.removeEventListener('noorly:prayer-notif-prefs-updated', handleSync);
      window.removeEventListener('noorly:prayer-notif-dispatched', handleAlertDispatched);
      window.removeEventListener('noorly:prayer-notif-dismissed', handleAlertDismissed);
      window.removeEventListener('noorly:adhan-preview-state', handlePreviewState);
    };
  }, []);

  // Decrement 5-second preview countdown every second while active
  useEffect(() => {
    if (!previewCountdown.isPlaying || previewCountdown.secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setPreviewCountdown((prev) => {
        if (!prev.isPlaying || prev.secondsLeft <= 1) {
          return { isPlaying: false, secondsLeft: 0, trackLabel: '' };
        }
        return { ...prev, secondsLeft: prev.secondsLeft - 1 };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [previewCountdown.isPlaying, previewCountdown.secondsLeft]);

  const dispatchPrePrayerAlert = useCallback(
    (evalState: PrePrayerNotificationEvaluation, isManualPreview = false) => {
      setPermission(getBrowserNotificationPermission());
      triggerBrowserPrePrayerNotification({
        evalState,
        adhanSoundEnabled: prefsRef.current.soundChimeEnabled,
        isManualPreview,
        prefsOverride: prefsRef.current,
      });
    },
    []
  );

  // Real-time 1-second monitor for location & 15-minute pre-Waqt threshold
  useEffect(() => {
    const tick = () => {
      const currentPrefs = prefsRef.current;
      const namaz = readCurrentNamazAppState();
      const now = new Date();
      const nowSeconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
      const dateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}`;

      const nextEval = evaluatePrePrayerNotificationState({
        city: namaz.city,
        fiqh: namaz.fiqh,
        gpsLocked: namaz.gpsLocked,
        lat: namaz.lat,
        lng: namaz.lng,
        nowSeconds,
        enabled: currentPrefs.enabled,
        adhanSoundEnabled: currentPrefs.soundChimeEnabled,
        leadTimeMinutes: currentPrefs.leadTimeMinutes,
        lastNotifiedKey: currentPrefs.lastNotifiedKey,
        dateKey,
      });

      setEvaluation(nextEval);

      // Only the header instance triggers the automatic notification so it never fires twice
      if (mode === 'header' && nextEval.shouldTriggerNotification) {
        const updatedPrefs: StoredNotificationPrefs = {
          ...currentPrefs,
          lastNotifiedKey: nextEval.notificationKey,
        };
        saveNotificationPrefs(updatedPrefs);
        setPrefs(updatedPrefs);
        window.dispatchEvent(new CustomEvent('noorly:prayer-notif-prefs-updated'));
        dispatchPrePrayerAlert(nextEval, false);
      }
    };

    tick();
    const intervalId = window.setInterval(tick, 1000);
    return () => window.clearInterval(intervalId);
  }, [mode, dispatchPrePrayerAlert, prefs.leadTimeMinutes]);

  const requestBrowserPermissionIfNeeded = async (): Promise<
    'granted' | 'denied' | 'default' | 'unsupported'
  > => {
    const result = await requestBrowserNotificationPermission();
    setPermission(result);
    return result;
  };

  const handleToggleNotifications = async () => {
    const nextEnabled = !prefs.enabled;
    const updatedPrefs: StoredNotificationPrefs = {
      ...prefs,
      enabled: nextEnabled,
    };
    saveNotificationPrefs(updatedPrefs);
    setPrefs(updatedPrefs);
    window.dispatchEvent(new CustomEvent('noorly:prayer-notif-prefs-updated'));

    const w = window as unknown as {
      showToast?: (msg: string, color?: string) => void;
    };

    if (nextEnabled) {
      const perm = await requestBrowserPermissionIfNeeded();
      if (typeof w.showToast === 'function') {
        w.showToast(
          `${prefs.leadTimeMinutes}-minute Pre-Prayer notifications enabled for ${evaluation.locationLabel} (${
            perm === 'granted' ? 'Browser & In-App' : 'In-App Worship Alerts'
          }).`,
          'teal'
        );
      }
    } else {
      if (typeof w.showToast === 'function') {
        w.showToast(`${prefs.leadTimeMinutes}-minute Pre-Prayer notifications turned off.`, 'amber');
      }
    }
  };

  const handleLeadTimeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextMinutes = Number(e.target.value);
    const updated = setPrePrayerLeadTimeMinutes(nextMinutes);
    setPrefs(updated);
    prefsRef.current = updated;

    const namaz = readCurrentNamazAppState();
    const now = new Date();
    const nowSeconds = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    setEvaluation(
      evaluatePrePrayerNotificationState({
        city: namaz.city,
        fiqh: namaz.fiqh,
        gpsLocked: namaz.gpsLocked,
        lat: namaz.lat,
        lng: namaz.lng,
        nowSeconds,
        enabled: updated.enabled,
        adhanSoundEnabled: updated.soundChimeEnabled,
        leadTimeMinutes: updated.leadTimeMinutes,
      })
    );

    const w = window as unknown as {
      showToast?: (msg: string, color?: string) => void;
    };
    if (typeof w.showToast === 'function') {
      w.showToast(
        `Pre-prayer notification timing set to ${updated.leadTimeMinutes} minutes before Waqt (saved in local storage).`,
        'teal'
      );
    }
  };

  const handleToggleSoundChime = () => {
    const nextSoundEnabled = !prefs.soundChimeEnabled;
    const updatedPrefs: StoredNotificationPrefs = {
      ...prefs,
      soundChimeEnabled: nextSoundEnabled,
    };
    saveNotificationPrefs(updatedPrefs);
    setPrefs(updatedPrefs);
    window.dispatchEvent(new CustomEvent('noorly:prayer-notif-prefs-updated'));

    if (!nextSoundEnabled) {
      stopConfiguredAdhanAudio();
    }

    const w = window as unknown as {
      showToast?: (msg: string, color?: string) => void;
    };

    if (typeof w.showToast === 'function') {
      if (nextSoundEnabled) {
        w.showToast('Adhan notification sounds enabled for prayer time alerts.', 'teal');
      } else {
        w.showToast(
          'Adhan notification sounds disabled — prayer time alerts will be silent.',
          'amber'
        );
      }
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);

    const result = await handleCustomAdhanFileUpload(file);
    const w = window as unknown as {
      showToast?: (msg: string, color?: string) => void;
    };

    if (!result.success) {
      setUploadError(result.error || 'Invalid audio file.');
      if (typeof w.showToast === 'function') {
        w.showToast(result.error || 'Could not load custom Adhan audio file.', 'rose');
      }
      e.target.value = '';
      return;
    }

    setPrefs(result.prefs);
    if (typeof w.showToast === 'function') {
      w.showToast(
        `Custom Adhan audio "${file.name}" saved! It will play automatically when prayer alerts trigger.`,
        'teal'
      );
    }
    e.target.value = '';
  };

  const handlePresetChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const nextPresetId = e.target.value;
    setUploadError(null);
    const updated = selectAdhanAudioPreset(nextPresetId);
    setPrefs(updated);
    const source = resolveActiveAdhanAudioSource(updated);

    const w = window as unknown as {
      showToast?: (msg: string, color?: string) => void;
    };
    if (typeof w.showToast === 'function') {
      w.showToast(`Selected Adhan notification audio: ${source.label}`, 'teal');
    }
  };

  const handleClearCustomAdhan = () => {
    setUploadError(null);
    const updated = clearCustomAdhanAudio();
    setPrefs(updated);
    const w = window as unknown as {
      showToast?: (msg: string, color?: string) => void;
    };
    if (typeof w.showToast === 'function') {
      w.showToast('Custom Adhan audio removed. Reverted to Makkah Al-Haram Adhan.', 'amber');
    }
  };

  const handlePreviewAdhanSound = () => {
    const w = window as unknown as {
      showToast?: (msg: string, color?: string) => void;
    };
    if (!prefs.soundChimeEnabled) {
      if (typeof w.showToast === 'function') {
        w.showToast(
          'Adhan notification sounds are currently disabled. Toggle "Adhan Sound: On" to hear Adhan alerts.',
          'amber'
        );
      }
      return;
    }
    const { source } = playConfiguredAdhanAudio(prefs, {
      durationMs: TEST_NOTIFICATION_PREVIEW_DURATION_MS,
    });
    if (typeof w.showToast === 'function') {
      w.showToast(`Playing 5-Second Adhan Preview: ${source.label}`, 'teal');
    }
  };

  const handleTriggerPreviewAlert = async () => {
    let activePrefs = prefs;
    if (!prefs.enabled) {
      activePrefs = {
        ...prefs,
        enabled: true,
      };
      saveNotificationPrefs(activePrefs);
      setPrefs(activePrefs);
      prefsRef.current = activePrefs;
      window.dispatchEvent(new CustomEvent('noorly:prayer-notif-prefs-updated'));
    }
    await requestBrowserPermissionIfNeeded();
    triggerFiveSecondAdhanTestNotification({
      evalState: evaluation,
      prefsOverride: activePrefs,
      durationMs: TEST_NOTIFICATION_PREVIEW_DURATION_MS,
    });
  };

  const handleStopAdhanPreview = () => {
    stopConfiguredAdhanAudio();
    const w = window as unknown as {
      showToast?: (msg: string, color?: string) => void;
    };
    if (typeof w.showToast === 'function') {
      w.showToast('Stopped 5-second Adhan preview.', 'amber');
    }
  };

  const handleOpenPrayerTimesView = () => {
    const w = window as unknown as {
      switchWorshipCategory?: (cat: string) => void;
      switchWorshipSubTab?: (sub: string) => void;
    };
    if (typeof w.switchWorshipCategory === 'function') {
      w.switchWorshipCategory('prayer');
    }
    if (typeof w.switchWorshipSubTab === 'function') {
      w.switchWorshipSubTab('namaz');
    }
  };

  const handleDismissBanner = () => {
    window.dispatchEvent(new CustomEvent('noorly:prayer-notif-dismissed'));
  };

  const audioSetting = evaluateAdhanAudioSetting({
    notificationsEnabled: prefs.enabled,
    adhanSoundEnabled: prefs.soundChimeEnabled,
  });
  const activeAdhanSource = resolveActiveAdhanAudioSource(prefs);

  if (mode === 'header') {
    return (
      <div className="pt-3 border-t border-slate-100 space-y-3" id="worship-header-notif-bar">
        <div className="hidden flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50/90 rounded-2xl px-4 py-3 border border-slate-200/80">
          <div className="flex items-start sm:items-center gap-3">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center text-sm shrink-0 transition-colors ${
                prefs.enabled
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'bg-slate-200 text-slate-600'
              }`}
            >
              <i className={`fa-solid ${prefs.enabled ? 'fa-bell' : 'fa-bell-slash'}`}></i>
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-extrabold text-slate-900">
                  {prefs.leadTimeMinutes}-Minute Pre-Prayer (Waqt) Notification
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span
                  id="worship-header-notif-status-text"
                  className={`font-bold ${
                    prefs.enabled ? 'text-teal-700' : 'text-slate-500'
                  }`}
                >
                  {prefs.enabled
                    ? `Active (${prefs.leadTimeMinutes}m Before Waqt)`
                    : 'Notifications Off'}
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span
                  id="worship-header-adhan-sound-status"
                  className={`font-bold inline-flex items-center gap-1 ${
                    prefs.soundChimeEnabled ? 'text-amber-800' : 'text-slate-500'
                  }`}
                >
                  <i
                    className={`fa-solid text-[11px] ${
                      prefs.soundChimeEnabled ? 'fa-volume-high text-amber-600' : 'fa-volume-xmark'
                    }`}
                  ></i>
                  <span>{audioSetting.statusBadgeText}</span>
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span
                  id="worship-header-active-adhan-track"
                  className="text-[11px] font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200"
                >
                  {activeAdhanSource.label}
                </span>
                {previewCountdown.isPlaying && (
                  <span
                    id="worship-header-5s-preview-badge"
                    className="text-[11px] font-extrabold text-amber-950 bg-amber-100 px-2 py-0.5 rounded-md border border-amber-300 tabular-nums"
                  >
                    5s Adhan Preview Playing ({previewCountdown.secondsLeft}s)
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                Location: <strong className="text-slate-800">{evaluation.locationLabel}</strong> · Next Waqt:{' '}
                <strong className="text-teal-800">
                  {evaluation.nextWaqtName} ({evaluation.nextWaqtTimeStr})
                </strong>{' '}
                · {prefs.leadTimeMinutes}m Alert at{' '}
                <strong
                  id="worship-header-alert-trigger-time"
                  className="text-slate-900 underline decoration-teal-400 decoration-2 underline-offset-2"
                >
                  {evaluation.alertTriggerTimeStr}
                </strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-xl border border-slate-300">
              <label
                htmlFor="worship-header-lead-time-select"
                className="text-[11px] font-bold text-slate-600 whitespace-nowrap"
              >
                Alert Timing:
              </label>
              <select
                id="worship-header-lead-time-select"
                aria-label="Pre-Prayer Notification Timing in Worship Hub Header"
                value={prefs.leadTimeMinutes}
                onChange={handleLeadTimeChange}
                className="bg-transparent text-xs font-extrabold text-teal-800 focus:outline-none cursor-pointer"
              >
                {PRE_PRAYER_LEAD_TIME_OPTIONS.map((opt) => (
                  <option key={opt.minutes} value={opt.minutes}>
                    {opt.shortLabel}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              id="worship-hub-prayer-notif-toggle"
              role="switch"
              aria-checked={prefs.enabled}
              aria-label="Toggle pre-prayer notifications in Worship Hub"
              onClick={handleToggleNotifications}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition whitespace-nowrap shrink-0 cursor-pointer ${
                prefs.enabled
                  ? 'bg-teal-600 hover:bg-teal-700 text-white shadow-xs'
                  : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-300'
              }`}
            >
              <span
                className={`w-7 h-4 rounded-full relative inline-flex items-center transition-colors ${
                  prefs.enabled ? 'bg-teal-900/40' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`w-3 h-3 rounded-full bg-white transition-transform ${
                    prefs.enabled ? 'translate-x-3.5' : 'translate-x-0.5'
                  }`}
                />
              </span>
              <span>{prefs.enabled ? 'Alerts On' : 'Alerts Off'}</span>
            </button>

            <button
              type="button"
              id="worship-hub-adhan-sound-toggle"
              role="switch"
              aria-checked={prefs.soundChimeEnabled}
              aria-label="Toggle Adhan notification sounds for prayer time alerts"
              onClick={handleToggleSoundChime}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition whitespace-nowrap shrink-0 cursor-pointer ${
                prefs.soundChimeEnabled
                  ? 'bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300 shadow-xs'
                  : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-300'
              }`}
            >
              <span
                className={`w-7 h-4 rounded-full relative inline-flex items-center transition-colors ${
                  prefs.soundChimeEnabled ? 'bg-amber-500' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`w-3 h-3 rounded-full bg-white transition-transform ${
                    prefs.soundChimeEnabled ? 'translate-x-3.5' : 'translate-x-0.5'
                  }`}
                />
              </span>
              <i
                className={`fa-solid ${
                  prefs.soundChimeEnabled ? 'fa-volume-high text-amber-700' : 'fa-volume-xmark text-slate-500'
                }`}
              ></i>
              <span>{audioSetting.toggleButtonLabel}</span>
            </button>

            <label
              htmlFor="header-custom-adhan-file-input"
              className="px-3 py-2 rounded-xl bg-white hover:bg-amber-50 text-amber-900 border border-amber-300 text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <i className="fa-solid fa-file-audio text-[11px] text-amber-600"></i>
              <span>
                {prefs.customAdhanFileName ? 'Change Adhan File' : 'Custom Adhan File'}
              </span>
              <input
                id="header-custom-adhan-file-input"
                type="file"
                accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac"
                aria-label="Upload custom Adhan audio file in Worship Hub header"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            <button
              type="button"
              id="worship-hub-test-notif-btn"
              aria-label="Test Notification - Trigger 5-second Adhan preview"
              onClick={handleTriggerPreviewAlert}
              className="px-3 py-2 rounded-xl bg-white hover:bg-teal-50 text-teal-800 border border-teal-200 text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <i className="fa-regular fa-paper-plane text-[11px]"></i>
              <span>
                {previewCountdown.isPlaying
                  ? `Test Notification (${previewCountdown.secondsLeft}s)`
                  : 'Test Notification'}
              </span>
            </button>

            {previewCountdown.isPlaying && (
              <button
                type="button"
                id="worship-header-stop-preview-btn"
                onClick={handleStopAdhanPreview}
                className="px-2.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1 transition whitespace-nowrap shrink-0 cursor-pointer"
              >
                <i className="fa-solid fa-stop text-[10px]"></i>
                <span>Stop</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleOpenPrayerTimesView}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <i className="fa-solid fa-clock text-[11px] text-teal-600"></i>
              <span>Prayer Schedule</span>
            </button>
          </div>
        </div>

        {activeAlert && (
          <div
            id="pre-waqt-live-alert-banner"
            role="alert"
            className="rounded-2xl bg-teal-900 text-white p-4 border border-teal-700 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-300/40 text-amber-300 flex items-center justify-center text-base shrink-0">
                <i className="fa-solid fa-mosque"></i>
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-extrabold text-amber-300">{activeAlert.title}</span>
                  <span aria-hidden="true" className="text-teal-400">
                    ·
                  </span>
                  <span className="text-teal-200 text-[11px]">
                    {activeAlert.deliveryChannel} · Triggered {activeAlert.triggeredAt}
                  </span>
                  <span aria-hidden="true" className="text-teal-400">
                    ·
                  </span>
                  <span
                    id="pre-waqt-alert-audio-badge"
                    className={`text-[11px] font-bold inline-flex items-center gap-1 ${
                      activeAlert.adhanSoundPlayed ? 'text-amber-300' : 'text-teal-200'
                    }`}
                  >
                    <i
                      className={`fa-solid ${
                        activeAlert.adhanSoundPlayed ? 'fa-volume-high' : 'fa-volume-xmark'
                      }`}
                    ></i>
                    <span>{activeAlert.adhanAudioLabel}</span>
                  </span>
                </div>
                <p className="text-xs text-teal-50 mt-1">{activeAlert.body}</p>
              </div>
            </div>
            <button
              type="button"
              id="dismiss-pre-waqt-alert-btn"
              onClick={handleDismissBanner}
              className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition whitespace-nowrap shrink-0 self-end sm:self-center cursor-pointer"
            >
              Dismiss Alert
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      id="worship-namaz-notification-panel"
      className="hidden bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-soft space-y-6"
    >
      <div className="flex flex-col gap-4 pb-5 border-b border-slate-100">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-teal-700 font-bold">
            <span>Location-Based Browser Notification System</span>
            <span aria-hidden="true">·</span>
            <span id="namaz-panel-lead-time-badge">
              {prefs.leadTimeMinutes} Minutes Before Next Waqt
            </span>
            <span aria-hidden="true">·</span>
            <span
              id="namaz-panel-adhan-status-badge"
              className={prefs.soundChimeEnabled ? 'text-amber-800' : 'text-slate-500'}
            >
              {audioSetting.statusBadgeText}
            </span>
            {previewCountdown.isPlaying && (
              <span
                id="namaz-panel-5s-preview-active-badge"
                className="text-[11px] font-extrabold text-amber-950 bg-amber-100 px-2.5 py-0.5 rounded-md border border-amber-300 tabular-nums"
              >
                5s Adhan Preview Playing ({previewCountdown.secondsLeft}s remaining)
              </span>
            )}
          </div>
          <h4 className="text-lg sm:text-xl font-extrabold text-slate-900">
            Pre-Prayer ({prefs.leadTimeMinutes}-Minute Waqt) Notifications & Custom Adhan Audio
          </h4>
          <p className="text-xs text-slate-500 max-w-3xl">
            Automatically alerts you {prefs.leadTimeMinutes} minutes before the next prayer time
            based on your selected city or GPS coordinates ({evaluation.locationLabel} ·{' '}
            {evaluation.coordinatesLabel}), and plays your chosen Adhan preset or custom uploaded
            Adhan audio file.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            id="namaz-pre-waqt-notif-switch"
            role="switch"
            aria-checked={prefs.enabled}
            aria-label="Enable or disable pre-prayer notifications"
            onClick={handleToggleNotifications}
            className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2.5 transition whitespace-nowrap cursor-pointer ${
              prefs.enabled
                ? 'bg-teal-600 hover:bg-teal-700 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300'
            }`}
          >
            <i className={`fa-solid ${prefs.enabled ? 'fa-bell' : 'fa-bell-slash'}`}></i>
            <span>
              {prefs.enabled
                ? 'Pre-Waqt Notifications: ON'
                : 'Pre-Waqt Notifications: OFF'}
            </span>
          </button>

          <div
            id="pre-prayer-timing-selector-group"
            className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-teal-50/80 border border-teal-300"
          >
            <i className="fa-regular fa-clock text-teal-700 text-xs"></i>
            <label
              htmlFor="pre-prayer-lead-time-select"
              className="text-xs font-bold text-teal-950 whitespace-nowrap"
            >
              Pre-Prayer Timing:
            </label>
            <select
              id="pre-prayer-lead-time-select"
              aria-label="Pre-Prayer Notification Timing"
              value={prefs.leadTimeMinutes}
              onChange={handleLeadTimeChange}
              className="rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-xs font-extrabold text-teal-900 focus:outline-none focus:ring-2 focus:ring-teal-500 cursor-pointer"
            >
              {PRE_PRAYER_LEAD_TIME_OPTIONS.map((opt) => (
                <option key={opt.minutes} value={opt.minutes}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            id="namaz-pre-waqt-chime-toggle"
            role="switch"
            aria-checked={prefs.soundChimeEnabled}
            aria-label="Enable or disable Adhan notification sounds for prayer time alerts"
            onClick={handleToggleSoundChime}
            className={`px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition whitespace-nowrap cursor-pointer ${
              prefs.soundChimeEnabled
                ? 'bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300 shadow-xs'
                : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-300'
            }`}
          >
            <span
              className={`w-7 h-4 rounded-full relative inline-flex items-center transition-colors ${
                prefs.soundChimeEnabled ? 'bg-amber-500' : 'bg-slate-300'
              }`}
            >
              <span
                className={`w-3 h-3 rounded-full bg-white transition-transform ${
                  prefs.soundChimeEnabled ? 'translate-x-3.5' : 'translate-x-0.5'
                }`}
              />
            </span>
            <i
              className={`fa-solid ${
                prefs.soundChimeEnabled ? 'fa-volume-high text-amber-700' : 'fa-volume-xmark text-slate-500'
              }`}
            ></i>
            <span>{audioSetting.toggleButtonLabel}</span>
          </button>

          <button
            type="button"
            id="namaz-preview-adhan-sound-btn"
            onClick={handlePreviewAdhanSound}
            className="px-3.5 py-2.5 rounded-xl bg-white hover:bg-amber-50 text-amber-900 border border-amber-200 text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer"
          >
            <i className="fa-solid fa-play text-[10px] text-amber-600"></i>
            <span>5s Adhan Audio Preview</span>
          </button>

          <button
            type="button"
            id="btn-test-15m-prayer-notif"
            aria-label="Test Notification - Trigger 5-second Adhan preview"
            onClick={handleTriggerPreviewAlert}
            className="px-4 py-2.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-300 text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer"
          >
            <i className="fa-regular fa-bell"></i>
            <span>
              {previewCountdown.isPlaying
                ? `Test Notification (${previewCountdown.secondsLeft}s Preview)`
                : 'Test Notification (5s Adhan Preview)'}
            </span>
          </button>

          {previewCountdown.isPlaying && (
            <button
              type="button"
              id="namaz-stop-5s-preview-btn"
              onClick={handleStopAdhanPreview}
              className="px-3 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer"
            >
              <i className="fa-solid fa-stop text-[10px]"></i>
              <span>Stop 5s Preview</span>
            </button>
          )}
        </div>
      </div>

      {/* Custom Adhan Audio File Upload & Preset Selection Mechanism */}
      <div
        id="custom-adhan-audio-selector-card"
        className="p-4 sm:p-5 rounded-2xl bg-amber-50/50 border border-amber-200/80 space-y-3.5"
      >
        <div className="flex flex-col gap-3.5">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                <i className="fa-solid fa-music text-amber-600"></i>
                <span>Custom Adhan Audio Selection & File Upload</span>
              </span>
              <span
                id="active-adhan-track-label"
                className="text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-white text-amber-900 border border-amber-300"
              >
                Active Audio: {activeAdhanSource.label}
              </span>
            </div>
            <p className="text-[11px] text-slate-600 max-w-3xl">
              Choose a traditional Adhan recitation preset or upload your own custom Adhan audio file
              (MP3, WAV, OGG, M4A) to be stored and played automatically when the{' '}
              {prefs.leadTimeMinutes}-minute pre-Waqt notification triggers.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2">
              <label
                htmlFor="adhan-preset-select"
                className="text-xs font-bold text-slate-700 whitespace-nowrap"
              >
                Adhan Track:
              </label>
              <select
                id="adhan-preset-select"
                aria-label="Select Adhan Audio Track"
                value={prefs.selectedAdhanPresetId}
                onChange={handlePresetChange}
                className="rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
              >
                {ADHAN_AUDIO_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
                {prefs.customAdhanFileName && (
                  <option value="custom">
                    Custom Adhan: {prefs.customAdhanFileName}
                  </option>
                )}
              </select>
            </div>

            <input
              ref={fileInputRef}
              id="custom-adhan-file-input"
              type="file"
              accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac"
              aria-label="Upload custom Adhan audio file"
              onChange={handleFileChange}
              className="sr-only"
            />

            <button
              type="button"
              id="choose-custom-adhan-file-btn"
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition whitespace-nowrap cursor-pointer"
            >
              <i className="fa-solid fa-upload text-[11px]"></i>
              <span>Upload Custom Adhan File</span>
            </button>

            {prefs.customAdhanFileName && (
              <button
                type="button"
                id="clear-custom-adhan-file-btn"
                onClick={handleClearCustomAdhan}
                className="px-3 py-2 rounded-xl bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap cursor-pointer"
              >
                <i className="fa-solid fa-trash-can text-[11px]"></i>
                <span>Remove Custom File</span>
              </button>
            )}
          </div>
        </div>

        {prefs.customAdhanFileName && (
          <div
            id="stored-custom-adhan-summary"
            className="pt-2 border-t border-amber-200/70 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div className="flex items-center gap-2 text-amber-950 font-semibold">
              <i className="fa-solid fa-circle-check text-teal-600"></i>
              <span>Stored Custom Adhan File:</span>
              <strong id="stored-custom-adhan-filename" className="font-extrabold text-teal-900">
                {prefs.customAdhanFileName}
              </strong>
              <span className="text-[11px] text-slate-500">
                ({prefs.selectedAdhanPresetId === 'custom' ? 'Selected for Prayer Alerts' : 'Saved in Library'})
              </span>
            </div>
          </div>
        )}

        {uploadError && (
          <div
            id="custom-adhan-upload-error"
            role="alert"
            className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2"
          >
            {uploadError}
          </div>
        )}
      </div>

      {/* Key Metrics Row for Current Location & Next Pre-Waqt Trigger */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-1">
          <span className="text-[11px] font-bold text-slate-500">Current Location Schedule</span>
          <div
            id="notif-panel-location-label"
            className="text-sm font-extrabold text-slate-900 truncate"
          >
            {evaluation.locationLabel}
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            {evaluation.coordinatesLabel} · {evaluation.fiqh === 'hanafi' ? 'Hanafi' : "Shafi'i"}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-1">
          <span className="text-[11px] font-bold text-slate-500">Next Prayer Time (Waqt)</span>
          <div className="flex items-baseline justify-between gap-2">
            <span
              id="notif-panel-next-waqt-name"
              className="text-base font-extrabold text-teal-800"
            >
              {evaluation.nextWaqtName} ({evaluation.nextWaqtTimeStr})
            </span>
            <span className="font-quran text-base text-slate-600">
              {evaluation.nextWaqtArabic}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 tabular-nums">
            Waqt begins in <strong className="text-slate-800">{evaluation.formattedTimeUntilNextWaqt}</strong>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-teal-50/70 border border-teal-200 space-y-1">
          <span
            id="notif-panel-lead-time-card-title"
            className="text-[11px] font-bold text-teal-800"
          >
            {prefs.leadTimeMinutes}-Minute Pre-Waqt Alert Time
          </span>
          <div
            id="notif-panel-15m-trigger-time"
            className="text-base font-extrabold text-teal-950 tabular-nums"
          >
            {evaluation.alertTriggerTimeStr}
          </div>
          <div className="text-[11px] text-teal-700 tabular-nums">
            {evaluation.isWithinPreAlertWindow
              ? `Within ${prefs.leadTimeMinutes}m Pre-Waqt Window Now`
              : `Triggers in ${evaluation.formattedTimeUntilAlert}`}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/80 space-y-1">
          <span className="text-[11px] font-bold text-slate-500">Notification & Adhan Audio Status</span>
          <div className="text-sm font-extrabold text-slate-900">
            {permission === 'granted'
              ? 'Browser + In-App Active'
              : permission === 'default'
              ? 'In-App Ready · Browser Prompt Available'
              : 'In-App Worship Alert Mode'}
          </div>
          <div
            id="notif-panel-adhan-audio-status"
            className={`text-[11px] font-bold truncate ${
              prefs.soundChimeEnabled ? 'text-amber-800' : 'text-slate-500'
            }`}
          >
            {prefs.soundChimeEnabled
              ? `Playing: ${activeAdhanSource.label}`
              : 'Adhan Sound: Muted (Silent Alerts Only)'}
          </div>
        </div>
      </div>

      {/* 6-Waqt Daily Pre-Alert Schedule Table */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h5 className="text-xs font-extrabold text-slate-700">
            Daily {prefs.leadTimeMinutes}-Minute Pre-Waqt Notification Schedule ({evaluation.locationLabel})
          </h5>
          <span className="text-[11px] text-slate-500">
            Each notification triggers {prefs.leadTimeMinutes} minutes before the scheduled Waqt ({audioSetting.statusBadgeText})
          </span>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {evaluation.schedule.map((item) => (
            <div
              key={item.name}
              className={`p-3.5 rounded-2xl border transition-all ${
                item.isNextWaqt
                  ? 'bg-teal-50/90 border-teal-500 shadow-xs'
                  : 'bg-slate-50/60 border-slate-200/80'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span
                  className={`text-xs font-extrabold ${
                    item.isNextWaqt ? 'text-teal-900' : 'text-slate-800'
                  }`}
                >
                  {item.name}
                </span>
                <span className="font-quran text-sm text-slate-500">{item.arabic}</span>
              </div>
              <div className="text-xs font-bold text-slate-600 tabular-nums">
                Waqt: <strong className="text-slate-900">{item.timeStr}</strong>
              </div>
              <div
                className={`mt-1.5 pt-1.5 border-t text-[11px] font-bold tabular-nums ${
                  item.isNextWaqt
                    ? 'border-teal-200 text-teal-800'
                    : 'border-slate-200/70 text-slate-500'
                }`}
              >
                <i className="fa-regular fa-bell mr-1"></i>
                {prefs.leadTimeMinutes}m Alert: {item.alert15MinBeforeStr}
              </div>
              {item.isNextWaqt && (
                <div className="mt-1 text-[10px] font-extrabold text-teal-700">
                  Next Scheduled Alert
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {recentAlerts.length > 0 && (
        <div className="pt-4 border-t border-slate-100 space-y-2">
          <div className="text-xs font-extrabold text-slate-700">
            Recent Pre-Waqt Notifications Dispatched
          </div>
          <div className="space-y-2">
            {recentAlerts.map((alert) => (
              <div
                key={alert.id}
                className="p-3 rounded-xl bg-teal-50/60 border border-teal-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-extrabold text-teal-950">{alert.title}</span>
                  <span aria-hidden="true" className="mx-1.5 text-slate-400">
                    ·
                  </span>
                  <span className="text-slate-600">{alert.body}</span>
                </div>
                <span className="text-[11px] font-semibold text-teal-800 whitespace-nowrap shrink-0 tabular-nums">
                  {alert.deliveryChannel} · {alert.adhanAudioLabel} · {alert.triggeredAt}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

let headerNotifRoot: Root | null = null;
let namazNotifRoot: Root | null = null;

export function mountWorshipPrayerNotificationSystem(): void {
  const headerEl = document.getElementById('worship-header-notif-root');
  if (headerEl && !headerNotifRoot) {
    headerNotifRoot = createRoot(headerEl);
    headerNotifRoot.render(<WorshipPrayerNotificationManager mode="header" />);
  }

  const namazEl = document.getElementById('worship-namaz-notif-root');
  if (namazEl && !namazNotifRoot) {
    namazNotifRoot = createRoot(namazEl);
    namazNotifRoot.render(<WorshipPrayerNotificationManager mode="namaz-panel" />);
  }

  // Enhance detectUserGeolocation so GPS lock also syncs the closest city prayer times
  const w = window as unknown as {
    detectUserGeolocation?: (silent?: boolean) => void;
    __noorlyGeoWrapped?: boolean;
    APP_STATE?: {
      namaz?: {
        city?: string;
        gpsLocked?: boolean;
        lat?: number;
        lng?: number;
      };
    };
    renderNamazTimings?: () => void;
  };

  if (typeof w.detectUserGeolocation === 'function' && !w.__noorlyGeoWrapped) {
    const origDetect = w.detectUserGeolocation;
    w.__noorlyGeoWrapped = true;
    w.detectUserGeolocation = (silent = false) => {
      origDetect(silent);
      if (w.APP_STATE?.namaz?.gpsLocked && typeof w.APP_STATE.namaz.lat === 'number') {
        const nearest = resolveNearestCityForCoordinates(
          w.APP_STATE.namaz.lat,
          w.APP_STATE.namaz.lng || 73.0479
        );
        w.APP_STATE.namaz.city = nearest.cityKey;
        w.renderNamazTimings?.();
      }
    };
  }
}
