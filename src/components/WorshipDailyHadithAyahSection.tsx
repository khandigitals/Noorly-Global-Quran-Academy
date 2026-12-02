import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createRoot, Root } from 'react-dom/client';
import {
  DAILY_HADITH_AND_AYAH_COLLECTION,
  DailyHadithAndAyahEntry,
  DailyInspirationShareLang,
  DailyInspirationShareScope,
  buildDailyInspirationSocialSharePayload,
  getDailyHadithAndAyah,
  mergeLiveAyahApiData,
} from '../utils/academyLogic';

const BOOKMARK_STORAGE_KEY = 'noorly_saved_daily_inspirations_v1';

function loadSavedInspirationIds(): string[] {
  try {
    const raw = localStorage.getItem(BOOKMARK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function saveInspirationIds(ids: string[]): void {
  try {
    localStorage.setItem(BOOKMARK_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // ignore storage errors
  }
}

export const WorshipDailyHadithAyahSection: React.FC = () => {
  const [dayOffset, setDayOffset] = useState<number>(0);
  const [activeSlide, setActiveSlide] = useState<'ayah' | 'hadith'>('ayah');
  const [shareScope, setShareScope] = useState<DailyInspirationShareScope>('both');
  const [shareLang, setShareLang] = useState<DailyInspirationShareLang>('bilingual');
  const [apiOverrides, setApiOverrides] = useState<Record<string, DailyHadithAndAyahEntry>>({});
  const [isSyncingApi, setIsSyncingApi] = useState<boolean>(false);
  const [shareFeedback, setShareFeedback] = useState<string>('');
  const [showSharePreview, setShowSharePreview] = useState<boolean>(false);
  const [savedIds, setSavedIds] = useState<string[]>(() => loadSavedInspirationIds());

  const baseEntry = useMemo(() => getDailyHadithAndAyah(new Date(), dayOffset), [dayOffset]);
  const activeEntry = apiOverrides[baseEntry.id] || baseEntry;

  // Alternate automatically between Ayah and Hadith ("aik bar ayah aae aik bar hadith")
  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev === 'ayah' ? 'hadith' : 'ayah'));
    }, 5500);
    return () => window.clearInterval(timer);
  }, []);

  const sharePayload = useMemo(
    () =>
      buildDailyInspirationSocialSharePayload({
        entry: activeEntry,
        scope: shareScope,
        lang: shareLang,
        appUrl:
          typeof window !== 'undefined' && window.location?.origin
            ? window.location.origin
            : 'https://noorly-global-quran-academy.app',
      }),
    [activeEntry, shareScope, shareLang]
  );

  const showToastMessage = useCallback((msg: string, color = 'teal') => {
    const w = window as unknown as {
      showToast?: (message: string, tone?: string) => void;
    };
    if (typeof w.showToast === 'function') {
      w.showToast(msg, color);
    }
  }, []);

  const syncWithAlQuranCloudApi = useCallback(
    async (targetEntry: DailyHadithAndAyahEntry, notifyUser = false) => {
      setIsSyncingApi(true);
      try {
        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), 5000);
        const url = `https://api.alquran.cloud/v1/ayah/${targetEntry.ayah.globalAyahNumber}/editions/quran-uthmani,en.sahih,ur.jalandhry`;
        const response = await fetch(url, { signal: controller.signal });
        window.clearTimeout(timeoutId);

        if (response.ok) {
          const json = await response.json();
          if (json && Array.isArray(json.data)) {
            const hydrated = mergeLiveAyahApiData(targetEntry, json.data);
            setApiOverrides((prev) => ({
              ...prev,
              [targetEntry.id]: hydrated,
            }));
            if (notifyUser) {
              setShareFeedback(
                `Synced ${targetEntry.ayah.reference} with AlQuran Cloud API & verified Sahih Hadith database.`
              );
              showToastMessage(
                `Live Ayah & Hadith of the Day synced (${targetEntry.ayah.reference})`,
                'teal'
              );
            }
            setIsSyncingApi(false);
            return;
          }
        }
      } catch {
        // fallback to curated verified entry
      } finally {
        setIsSyncingApi(false);
      }
    },
    [showToastMessage]
  );

  // Use the concise curated Ayah & Hadith texts by default; manual API sync remains available via Sync API button

  const handleCopyShareText = async (channelLabel = 'Clipboard') => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(sharePayload.shareText);
      }
    } catch {
      // fallback if clipboard permission denied
    }
    const confirmation = `Copied ${
      shareScope === 'both'
        ? 'Daily Hadith & Ayah'
        : shareScope === 'ayah'
        ? 'Ayah of the Day'
        : 'Hadith of the Day'
    } for ${channelLabel}!`;
    setShareFeedback(confirmation);
    showToastMessage(confirmation, 'teal');
  };

  const handleSocialChannelClick = (platformName: string) => {
    const label = `Prepared ${
      shareScope === 'both'
        ? 'Hadith & Ayah of the Day'
        : shareScope === 'ayah'
        ? 'Ayah of the Day'
        : 'Hadith of the Day'
    } to share on ${platformName}.`;
    setShareFeedback(label);
    showToastMessage(label, 'teal');
  };

  const handleOpenSurahInReader = () => {
    const w = window as unknown as {
      switchWorshipCategory?: (cat: string) => void;
      loadCompleteQuranBySurah?: (surahNum: number) => void;
    };
    if (typeof w.switchWorshipCategory === 'function') {
      w.switchWorshipCategory('quran');
    }
    if (typeof w.loadCompleteQuranBySurah === 'function') {
      w.loadCompleteQuranBySurah(activeEntry.ayah.surahNumber);
    }
  };

  const handleToggleSaveInspiration = () => {
    const exists = savedIds.includes(activeEntry.id);
    const next = exists
      ? savedIds.filter((id) => id !== activeEntry.id)
      : [...savedIds, activeEntry.id];
    setSavedIds(next);
    saveInspirationIds(next);
  };

  const isSaved = savedIds.includes(activeEntry.id);

  return (
    <section
      id="worship-daily-inspiration-section"
      aria-label="Daily Hadith and Ayah of the Day"
      className="bg-white rounded-2xl px-4 py-3 border border-slate-200/80 shadow-soft"
    >
      {/* Compact Single-Card Layout: Academy Info + Alternating Ayah / Hadith */}
      <div className="grid lg:grid-cols-12 gap-3 items-center">
        {/* Left Compact Column: Academy Info + Ayah/Hadith Switcher (Hidden per user request) */}
        <div className="hidden lg:col-span-4 flex-col justify-between gap-2 bg-gradient-to-br from-teal-50/70 via-white to-[#FAF7F2] rounded-xl p-3 border border-teal-200/70">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-teal-600 text-white text-[10px] font-extrabold uppercase tracking-wider">
              <i className="fa-solid fa-graduation-cap"></i>
              Noorly Global Academy
            </span>

            <div
              className="inline-flex items-center bg-white p-0.5 rounded-lg border border-slate-200/90"
              role="tablist"
              aria-label="Toggle Ayah or Hadith"
            >
              <button
                type="button"
                id="home-toggle-ayah-btn"
                role="tab"
                aria-selected={activeSlide === 'ayah'}
                onClick={() => setActiveSlide('ayah')}
                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold transition ${
                  activeSlide === 'ayah'
                    ? 'bg-teal-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Ayah
              </button>
              <button
                type="button"
                id="home-toggle-hadith-btn"
                role="tab"
                aria-selected={activeSlide === 'hadith'}
                onClick={() => setActiveSlide('hadith')}
                className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold transition ${
                  activeSlide === 'hadith'
                    ? 'bg-amber-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Hadith
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <p className="text-xs font-extrabold text-slate-900 leading-snug">
              1-on-1 Live Quran, Tajweed, Hifz &amp; Tafseer Classes Worldwide
            </p>
            <p className="text-[11px] text-slate-600 leading-snug">
              Certified Male &amp; Female Teachers • Purdah-Friendly • 3-Day Free Trial &amp; 20% Sibling Discount
            </p>
          </div>
        </div>

        {/* Right Compact Column: Alternating Ayah OR Hadith (Only Arabic + Urdu + English) */}
        <div className="lg:col-span-12">
          {/* Card 1: Ayah of the Day (Visible when activeSlide === 'ayah') */}
          <article
            id="daily-ayah-card"
            className={`${
              activeSlide === 'ayah' ? 'block' : 'hidden'
            } rounded-xl px-4 py-2.5 bg-[#FAF7F2]/80 border border-teal-200/80 space-y-1.5`}
          >
            {/* Extra metadata hidden as requested ("baki cheezin hidden kr do") */}
            <div className="hidden">
              <h4 id="daily-ayah-reference">
                {activeEntry.ayah.reference} • Juz {activeEntry.ayah.juzNumber}
              </h4>
              <span>{activeEntry.ayah.surahNameArabic}</span>
              <p>{activeEntry.ayah.transliteration}</p>
              <p>{activeEntry.ayah.reflection}</p>
              <button
                type="button"
                id="daily-ayah-open-surah-btn"
                onClick={handleOpenSurahInReader}
              >
                Read in Mushaf
              </button>
            </div>

            <p
              id="daily-ayah-arabic-text"
              dir="rtl"
              className="font-quran text-lg sm:text-xl leading-relaxed text-slate-900 text-right"
            >
              {activeEntry.ayah.arabicText}
            </p>

            <p
              id="daily-ayah-urdu-text"
              dir="rtl"
              className="font-urdu text-xs sm:text-sm text-teal-900 leading-relaxed text-right"
            >
              {activeEntry.ayah.urduTranslation}
            </p>

            <p
              id="daily-ayah-english-text"
              className="text-xs font-semibold text-slate-700 leading-snug"
            >
              &ldquo;{activeEntry.ayah.englishTranslation}&rdquo;
            </p>
          </article>

          {/* Card 2: Hadith of the Day (Visible when activeSlide === 'hadith') */}
          <article
            id="daily-hadith-card"
            className={`${
              activeSlide === 'hadith' ? 'block' : 'hidden'
            } rounded-xl px-4 py-2.5 bg-amber-50/50 border border-amber-200/80 space-y-1.5`}
          >
            {/* Extra metadata hidden as requested ("baki cheezin hidden kr do") */}
            <div className="hidden">
              <h4 id="daily-hadith-reference">{activeEntry.hadith.reference}</h4>
              <span>{activeEntry.hadith.grade}</span>
              <p>
                Narrated by {activeEntry.hadith.narrator} • {activeEntry.hadith.bookName}
              </p>
              <p>{activeEntry.hadith.takeaway}</p>
            </div>

            <p
              id="daily-hadith-arabic-text"
              dir="rtl"
              className="font-quran text-lg sm:text-xl leading-relaxed text-slate-900 text-right"
            >
              {activeEntry.hadith.arabicText}
            </p>

            <p
              id="daily-hadith-urdu-text"
              dir="rtl"
              className="font-urdu text-xs sm:text-sm text-amber-950 leading-relaxed text-right"
            >
              {activeEntry.hadith.urduTranslation}
            </p>

            <p
              id="daily-hadith-english-text"
              className="text-xs font-semibold text-slate-700 leading-snug"
            >
              &ldquo;{activeEntry.hadith.englishTranslation}&rdquo;
            </p>
          </article>
        </div>
      </div>

      {/* All extra controls & social share panels hidden as requested ("baki cheezin hidden kr do") */}
      <div className="hidden">
        <span id="daily-inspiration-source-badge">
          {activeEntry.sourceMode === 'live-api-synced'
            ? 'AlQuran Cloud API + Sahih Sunnah Synced'
            : 'Verified Sahih Sunnah & Quran Database'}
        </span>
        <span>
          Day {activeEntry.dayNumber} of {DAILY_HADITH_AND_AYAH_COLLECTION.length}
        </span>
        <button
          type="button"
          id="daily-inspiration-prev-btn"
          onClick={() => setDayOffset((prev) => prev - 1)}
        >
          Prev
        </button>
        <button
          type="button"
          id="daily-inspiration-today-btn"
          onClick={() => setDayOffset(0)}
        >
          Today
        </button>
        <button
          type="button"
          id="daily-inspiration-next-btn"
          onClick={() => setDayOffset((prev) => prev + 1)}
        >
          Next
        </button>
        <button
          type="button"
          id="daily-inspiration-sync-api-btn"
          onClick={() => void syncWithAlQuranCloudApi(baseEntry, true)}
          disabled={isSyncingApi}
        >
          Sync API
        </button>
        <button
          type="button"
          id="daily-inspiration-bookmark-btn"
          onClick={handleToggleSaveInspiration}
        >
          {isSaved ? 'Saved' : 'Save'}
        </button>

        <div id="daily-inspiration-share-panel">
          <button
            type="button"
            id="share-scope-both-btn"
            onClick={() => setShareScope('both')}
          >
            Both
          </button>
          <button
            type="button"
            id="share-scope-ayah-btn"
            onClick={() => setShareScope('ayah')}
          >
            Ayah Only
          </button>
          <button
            type="button"
            id="share-scope-hadith-btn"
            onClick={() => setShareScope('hadith')}
          >
            Hadith Only
          </button>
          <button
            type="button"
            id="share-lang-bilingual-btn"
            onClick={() => setShareLang('bilingual')}
          >
            English + Urdu
          </button>
          <button
            type="button"
            id="share-lang-en-btn"
            onClick={() => setShareLang('en')}
          >
            English
          </button>
          <button
            type="button"
            id="share-lang-ur-btn"
            onClick={() => setShareLang('ur')}
          >
            Urdu
          </button>
          <a
            id="share-daily-whatsapp-link"
            href={sharePayload.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => handleSocialChannelClick('WhatsApp')}
          >
            WhatsApp
          </a>
          <a
            id="share-daily-twitter-link"
            href={sharePayload.twitterUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => handleSocialChannelClick('X (Twitter)')}
          >
            Post on X
          </a>
          <a
            id="share-daily-facebook-link"
            href={sharePayload.facebookUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => handleSocialChannelClick('Facebook')}
          >
            Facebook
          </a>
          <a
            id="share-daily-telegram-link"
            href={sharePayload.telegramUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => handleSocialChannelClick('Telegram')}
          >
            Telegram
          </a>
          <button
            type="button"
            id="share-daily-copy-btn"
            onClick={() => void handleCopyShareText('Social Media')}
          >
            Copy Text
          </button>
          <button
            type="button"
            id="share-daily-preview-toggle-btn"
            onClick={() => setShowSharePreview((prev) => !prev)}
          >
            Preview Share Post
          </button>
          {shareFeedback && <div id="daily-inspiration-share-feedback">{shareFeedback}</div>}
          {showSharePreview && (
            <div id="daily-inspiration-share-preview-box">
              <pre id="daily-inspiration-share-preview-text">{sharePayload.shareText}</pre>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

let dailyInspirationRoot: Root | null = null;

export function mountWorshipDailyHadithAyahSection(): void {
  const container = document.getElementById('worship-daily-hadith-ayah-root');
  if (!container) return;
  if (!dailyInspirationRoot) {
    dailyInspirationRoot = createRoot(container);
  }
  dailyInspirationRoot.render(<WorshipDailyHadithAyahSection />);
}
