import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDoc, getDocs, setDoc, updateDoc, collection, serverTimestamp } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType, testConnection } from './firebase';
import {
  getZeroTrustAuthState,
  signInAdminWithEmailPassword,
  signInAdminWithGooglePopup,
  signOutZeroTrustUser,
  writeSecurityAuditLog,
} from './services/zeroTrustAuthService';
import {
  persistDiarySelfReflectToFirestore,
  persistStudentCheckInToFirestore,
  persistTeacherLeaveRequestToFirestore,
  persistVoiceHomeworkToFirestore,
} from './services/portalPersistenceService';
import { dispatchOpenZeroTrustModal } from './components/ZeroTrustAuthModal';
import {
  computeAdminHeaderAlertIndicator,
  DEFAULT_ADMIN_AUDIT_LOGS,
  appendAdminAuditLog,
  filterAndSortAdminAuditLogs,
  exportAdminAuditLogsToCsv,
  evaluateStudentDailyAttendance,
  performStudentDailyCheckIn,
  getTodayAttendanceDateKey,
  type AdminAuditLogCategory,
  type AdminAuditLogEntry,
  type DailyAttendanceStatus
} from './utils/academyLogic';
import qaidaCourseImg from './assets/images/noorani_qaida_course_1795858812954.jpg';
import tajweedCourseImg from './assets/images/tajweed_mushaf_course_1795858813376.jpg';
import irfanCourseImg from './assets/images/irfan_tafseer_course_1795858812332.jpg';
import hifzCourseImg from './assets/images/structured_hifz_course_1795858817819.jpg';

export type AcademyRole = 'student' | 'teacher' | 'admin';

export interface FeePricingConfig {
  discountPercent: number; // 0 to 90
  planBaseUSD: {
    2: number;
    3: number;
    5: number;
    6: number;
  };
  courseFeeUSD: {
    qaida: number;
    tajweed16: number;
    irfan: number;
    hifz: number;
  };
}

export interface TrialLead {
  id: string;
  studentName: string;
  phone: string;
  email: string;
  country: string;
  courseTrack: string;
  tutorPref: string;
  preferredSlot: string;
  assignedTutor: string;
  status: 'Pending Assignment' | 'Tutor Assigned' | 'Enrolled';
  createdAt: string;
}

export interface GlobalShift {
  id: string;
  region: string;
  timezone: string;
  hoursUTC: string;
  leadCoordinator: string;
  activeTutors: number;
  enrolledStudents: number;
  status: 'Active Shift' | 'Peak Demand' | 'Standby';
}

export interface FamilyInvoice {
  invoiceNo: string;
  studentName: string;
  guardianEmail: string;
  country: string;
  course: string;
  amountUSD: number;
  billingMonth: string;
  status: 'Paid' | 'Pending';
}

const ADMIN_EXT_STORAGE_KEY = 'noorly_global_admin_control_v1';
const FEE_DISCOUNT_STORAGE_KEY = 'noorly_fee_discount_config_v1';

const DEFAULT_FEE_PRICING: FeePricingConfig = {
  discountPercent: 0,
  planBaseUSD: {
    2: 32,
    3: 45,
    5: 68,
    6: 78
  },
  courseFeeUSD: {
    qaida: 45,
    tajweed16: 55,
    irfan: 60,
    hifz: 65
  }
};

const DEFAULT_TRIAL_LEADS: TrialLead[] = [
  {
    id: 'TRL-901',
    studentName: 'Amina & Yusuf Rahman',
    phone: '+44 7700 900412',
    email: 'rahman.family.uk@example.com',
    country: 'United Kingdom (GMT)',
    courseTrack: '16-Line Tajweed-ul-Quran',
    tutorPref: 'Female Ustadha (Purdah)',
    preferredSlot: '3 Days/wk • 30m • 05:00 PM GMT',
    assignedTutor: 'Ustadha Fatima Zahra',
    status: 'Tutor Assigned',
    createdAt: '2026-11-26'
  },
  {
    id: 'TRL-902',
    studentName: 'Omar Farooq Siddiqui',
    phone: '+1 972 555 0184',
    email: 'omar.dallas@example.com',
    country: 'United States (EST/CST)',
    courseTrack: 'Hifz-ul-Quran & Sabqi',
    tutorPref: 'Male Qari (Ijazah)',
    preferredSlot: '5 Days/wk • 45m • 06:30 PM CST',
    assignedTutor: 'Unassigned',
    status: 'Pending Assignment',
    createdAt: '2026-11-27'
  },
  {
    id: 'TRL-903',
    studentName: 'Zoya Khan',
    phone: '+971 50 555 2910',
    email: 'zoya.dubai@example.com',
    country: 'United Arab Emirates (GST)',
    courseTrack: 'Interactive Noorani Qaida',
    tutorPref: 'Female Ustadha (Purdah)',
    preferredSlot: '5 Days/wk • 30m • 04:30 PM GST',
    assignedTutor: 'Unassigned',
    status: 'Pending Assignment',
    createdAt: '2026-11-27'
  },
  {
    id: 'TRL-904',
    studentName: 'Bilal Ahmed',
    phone: '+1 416 555 0199',
    email: 'bilal.toronto@example.com',
    country: 'Canada (EST)',
    courseTrack: 'Tafseer, Sirah & Fiqh',
    tutorPref: 'Any Available Senior Tutor',
    preferredSlot: '2 Days/wk (Weekend) • 45m',
    assignedTutor: 'Dr. Maryam Al-Azhari',
    status: 'Tutor Assigned',
    createdAt: '2026-11-25'
  }
];

const DEFAULT_GLOBAL_SHIFTS: GlobalShift[] = [
  {
    id: 'SHF-UK-EU',
    region: 'UK & Western Europe Shift (London, Birmingham, Paris, Berlin)',
    timezone: 'GMT / CET',
    hoursUTC: '14:00 – 21:00 UTC',
    leadCoordinator: 'Ustadha Fatima Zahra',
    activeTutors: 112,
    enrolledStudents: 1640,
    status: 'Peak Demand'
  },
  {
    id: 'SHF-NA',
    region: 'USA & Canada Evening Shift (New York, Toronto, Houston, Chicago)',
    timezone: 'EST / CST / PST',
    hoursUTC: '21:00 – 04:00 UTC',
    leadCoordinator: 'Qari Abdullah Al-Makki',
    activeTutors: 98,
    enrolledStudents: 1490,
    status: 'Active Shift'
  },
  {
    id: 'SHF-GULF',
    region: 'Middle East & Gulf Shift (Dubai, Riyadh, Doha, Muscat)',
    timezone: 'GST / AST',
    hoursUTC: '11:00 – 18:00 UTC',
    leadCoordinator: 'Sheikh Ibrahim Khalil',
    activeTutors: 64,
    enrolledStudents: 980,
    status: 'Active Shift'
  },
  {
    id: 'SHF-APAC',
    region: 'Pakistan, Australia & Asia-Pacific Shift (Islamabad, Sydney, KL)',
    timezone: 'PKT / AEST / MYT',
    hoursUTC: '04:00 – 12:00 UTC',
    leadCoordinator: 'Dr. Maryam Al-Azhari',
    activeTutors: 50,
    enrolledStudents: 742,
    status: 'Active Shift'
  }
];

const DEFAULT_INVOICES: FamilyInvoice[] = [
  {
    invoiceNo: 'INV-2026-9842',
    studentName: 'Zayd Al-Mansoor (Sibling 1)',
    guardianEmail: 'mansoor.family@example.com',
    country: 'United Kingdom',
    course: '16-Line Tajweed-ul-Quran',
    amountUSD: 55,
    billingMonth: 'November 2026',
    status: 'Paid'
  },
  {
    invoiceNo: 'INV-2026-9843',
    studentName: 'Maryam Al-Mansoor (Sibling 2)',
    guardianEmail: 'mansoor.family@example.com',
    country: 'United Kingdom',
    course: 'Hifz-ul-Quran & Sabqi',
    amountUSD: 50,
    billingMonth: 'November 2026',
    status: 'Paid'
  },
  {
    invoiceNo: 'INV-2026-9890',
    studentName: 'Hamza Tariq',
    guardianEmail: 'tariq.houston@example.com',
    country: 'United States',
    course: 'Noorani Qaida & Salah',
    amountUSD: 45,
    billingMonth: 'November 2026',
    status: 'Pending'
  },
  {
    invoiceNo: 'INV-2026-9904',
    studentName: 'Ayesha Siddiqa',
    guardianEmail: 'ayesha.toronto@example.com',
    country: 'Canada',
    course: 'Tafseer & Islamic Studies',
    amountUSD: 60,
    billingMonth: 'November 2026',
    status: 'Paid'
  }
];

interface AdminControlState {
  announcement: string;
  whatsappHotline: string;
  feePricing: FeePricingConfig;
  trialLeads: TrialLead[];
  globalShifts: GlobalShift[];
  invoices: FamilyInvoice[];
  auditLogs: AdminAuditLogEntry[];
  auditCategoryFilter: 'all' | AdminAuditLogCategory;
}

const ADMIN_CTRL: AdminControlState = {
  announcement: 'Admissions Open Worldwide (UK, USA, Canada, Europe, Gulf & Pakistan) — 3-Day Free Trial!',
  whatsappHotline: '+44 20 7946 0921',
  feePricing: JSON.parse(JSON.stringify(DEFAULT_FEE_PRICING)),
  trialLeads: [...DEFAULT_TRIAL_LEADS],
  globalShifts: [...DEFAULT_GLOBAL_SHIFTS],
  invoices: [...DEFAULT_INVOICES],
  auditLogs: [...DEFAULT_ADMIN_AUDIT_LOGS],
  auditCategoryFilter: 'all'
};

let currentCourseGridFilter = 'all';

declare global {
  interface Window {
    APP_STATE: any;
    COURSES_DATA: Array<{
      id: string;
      category: string;
      badge: string;
      title: string;
      arabicTitle: string;
      icon: string;
      duration: string;
      students: string;
      level: string;
      schedule: string;
      libraryTarget: string;
      image: string;
      fallbackImage: string;
      desc: string;
      highlights: string[];
      syllabus: string[];
      feeUSD?: number;
    }>;
    ADMIN_RECORDS: Array<{
      id: string;
      name: string;
      role: string;
      track: string;
      country?: string;
      amount: string;
      attendanceStatus?: DailyAttendanceStatus | string;
      lastCheckInDate?: string;
      lastCheckInTime?: string;
    }>;
    TEACHER_LEAVES: Array<{
      date: string;
      type: string;
      notes: string;
      status: string;
    }>;
    TEACHER_HW_QUEUE?: Array<{
      id: number;
      student: string;
      course: string;
      portion: string;
      duration: string;
      ayahAudioId: number;
      status: string;
    }>;
    updateHeaderAdminAlertIndicator?: () => void;
    refreshStudentQrAttendanceScanner?: () => void;
    recordQrAttendanceAuditLog?: (receipt: {
      sessionId: string;
      studentId: string;
      studentName: string;
      instructorName: string;
      courseName: string;
      checkInDate: string;
      checkInTime: string;
    }) => void;
    FAMILY_SIBLINGS: any[];
    HONOUR_STUDENTS: any[];
    switchMainTab: (tabId: string) => void;
    switchPortalRole: (role: string) => void;
    switchAdminSubTab: (sub: string) => void;
    showToast: (msg: string, color?: string) => void;
    openModal: (html: string) => void;
    closeModal: () => void;
    saveAcademyStateToStorage: () => void;
    renderCourseMovingSlider: () => void;
    renderCourses: (filter?: string) => void;
    updateCourseSliderThumbs: () => void;
    startCourseSliderAutoplay: () => void;
    updateFeeCalculator: (field?: string, value?: any) => void;
    renderStudentPortal: () => void;
    renderTeacherPortal: () => void;
    renderAdminRecordsTable: () => void;
    previewPrintableDocument: (docType?: string, idx?: number) => void;
    submitTrialBooking: (e: Event) => void;
    submitTeacherLeaveRequest: () => void;
    openAddRecordModal: () => void;
    saveNewAdminRecord: (e: Event) => void;
    handleLoginSubmit: (e: Event) => void;
    // Firebase Auth & Executive Admin Control functions
    openAdminDirectControl: () => void;
    handleHeaderAdminSecretClick: () => void;
    handleExecutiveAdminLogin: (e: Event) => void;
    quickFillAndUnlockAdmin: () => void;
    lockExecutiveAdmin: () => void;
    signInAdminWithGoogle: () => Promise<void>;
    signInWithFirebaseRole: (role: AcademyRole) => Promise<void>;
    signOutFirebaseUser: () => Promise<void>;
    syncAcademyStateToFirestore: (silent?: boolean) => Promise<void>;
    assignTutorToTrialLead: (leadId: string) => void;
    convertTrialLeadToStudent: (leadId: string) => void;
    cycleGlobalShiftStatus: (shiftId: string) => void;
    decideTeacherLeaveRequest: (index: number, decision: 'Approved' | 'Declined') => void;
    toggleAdminInvoiceStatus: (invoiceNo: string) => void;
    saveAdminGlobalSettings: () => void;
    // Dynamic Fee & Global Discount Control functions
    setGlobalAcademyDiscount: (pct: number | string) => void;
    saveAdminFeeConfigFromInputs: () => void;
    resetAdminFeeAndDiscounts: () => void;
    formatPriceWithDiscountHTML: (baseUSD: number, currencyCode?: string) => string;
    deleteAdminRecord?: (idOrIdx: string | number) => void;
    // Audit Logs functions
    renderAdminAuditLogsTable: () => void;
    setAdminAuditCategoryFilter: (cat: 'all' | AdminAuditLogCategory) => void;
    openLogAdminAuditModal: () => void;
    submitManualAdminAuditEntry: (e: Event) => void;
    exportAdminAuditLogsCSV: () => void;
    // Daily Attendance Check-In & Firestore Portal Persistence Bridges
    handleStudentDailyAttendanceCheckIn: (studentIdOrName?: string) => void;
    syncStudentSelfReflectToFirestore?: (params: {
      studentName: string;
      portion: string;
      completed: boolean;
      note?: string;
      entryKey?: string;
    }) => Promise<boolean>;
    submitVoiceHomeworkToFirestore?: (params: {
      teacherId?: string;
      studentName: string;
      course: string;
      portion: string;
      duration: string;
    }) => Promise<boolean>;
    submitTeacherLeaveRequestToFirestore?: (params: {
      teacherName?: string;
      leaveDate: string;
      leaveType: string;
      notes: string;
    }) => Promise<boolean>;
  }
}

function escapeHtml(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function loadAdminControlState() {
  try {
    const raw = localStorage.getItem(ADMIN_EXT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      // Zero-Trust Mandate: NEVER load auth state, unlocked flags, roles, or passwords from localStorage
      if (parsed.announcement) ADMIN_CTRL.announcement = String(parsed.announcement);
      if (parsed.whatsappHotline) ADMIN_CTRL.whatsappHotline = String(parsed.whatsappHotline);
      if (parsed.feePricing) {
        ADMIN_CTRL.feePricing = {
          discountPercent: Number(parsed.feePricing.discountPercent) || 0,
          planBaseUSD: {
            ...DEFAULT_FEE_PRICING.planBaseUSD,
            ...(parsed.feePricing.planBaseUSD || {})
          },
          courseFeeUSD: {
            ...DEFAULT_FEE_PRICING.courseFeeUSD,
            ...(parsed.feePricing.courseFeeUSD || {})
          }
        };
      }
      if (Array.isArray(parsed.trialLeads) && parsed.trialLeads.length > 0) {
        ADMIN_CTRL.trialLeads = parsed.trialLeads;
      }
      if (Array.isArray(parsed.globalShifts) && parsed.globalShifts.length > 0) {
        ADMIN_CTRL.globalShifts = parsed.globalShifts;
      }
      if (Array.isArray(parsed.invoices) && parsed.invoices.length > 0) {
        ADMIN_CTRL.invoices = parsed.invoices;
      }
      if (Array.isArray(parsed.auditLogs) && parsed.auditLogs.length > 0) {
        ADMIN_CTRL.auditLogs = parsed.auditLogs;
      }
    }

    const rawFee = localStorage.getItem(FEE_DISCOUNT_STORAGE_KEY);
    if (rawFee) {
      const parsedFee = JSON.parse(rawFee);
      ADMIN_CTRL.feePricing = {
        discountPercent: Math.max(0, Math.min(90, Number(parsedFee.discountPercent) || 0)),
        planBaseUSD: {
          ...DEFAULT_FEE_PRICING.planBaseUSD,
          ...(parsedFee.planBaseUSD || {})
        },
        courseFeeUSD: {
          ...DEFAULT_FEE_PRICING.courseFeeUSD,
          ...(parsedFee.courseFeeUSD || {})
        }
      };
    }
  } catch {
    // Keep defaults if localStorage is unavailable or malformed
  }
}

function saveAdminControlState() {
  try {
    localStorage.setItem(ADMIN_EXT_STORAGE_KEY, JSON.stringify(ADMIN_CTRL));
    localStorage.setItem(FEE_DISCOUNT_STORAGE_KEY, JSON.stringify(ADMIN_CTRL.feePricing));
  } catch {
    // Ignore storage quota issues
  }
}

function getCourseBaseFeeUSD(courseTitleOrId: string): number {
  const key = (courseTitleOrId || '').toLowerCase();
  const fees = ADMIN_CTRL.feePricing.courseFeeUSD;
  if (key.includes('qaida')) return fees.qaida;
  if (key.includes('tajweed') || key.includes('16-line')) return fees.tajweed16;
  if (key.includes('irfan') || key.includes('tafseer')) return fees.irfan;
  if (key.includes('hifz')) return fees.hifz;
  return fees.tajweed16;
}

function formatCurrencyValue(amountLocal: number, currencyCode = 'USD'): string {
  const fxRates = window.APP_STATE?.fxRates || {
    USD: { symbol: '$', rate: 1 },
    GBP: { symbol: '£', rate: 0.79 },
    EUR: { symbol: '€', rate: 0.92 },
    CAD: { symbol: 'CA$', rate: 1.38 },
    AUD: { symbol: 'A$', rate: 1.52 },
    AED: { symbol: 'د.إ', rate: 3.67 },
    PKR: { symbol: '₨', rate: 278 }
  };
  const fx = fxRates[currencyCode] || fxRates.USD;
  if (currencyCode === 'PKR' || currencyCode === 'AED') {
    return `${fx.symbol} ${Math.round(amountLocal).toLocaleString()}`;
  }
  return `${fx.symbol}${Math.round(amountLocal).toLocaleString()}`;
}

function formatPriceWithDiscountHTML(baseUSD: number, currencyCode = 'USD', suffix = '/mo'): string {
  const fxRates = window.APP_STATE?.fxRates || {
    USD: { symbol: '$', rate: 1 },
    GBP: { symbol: '£', rate: 0.79 },
    EUR: { symbol: '€', rate: 0.92 },
    CAD: { symbol: 'CA$', rate: 1.38 },
    AUD: { symbol: 'A$', rate: 1.52 },
    AED: { symbol: 'د.إ', rate: 3.67 },
    PKR: { symbol: '₨', rate: 278 }
  };
  const fx = fxRates[currencyCode] || fxRates.USD;
  const origLocal = baseUSD * fx.rate;
  const discPct = ADMIN_CTRL.feePricing.discountPercent || 0;

  if (discPct <= 0) {
    return `<span class="font-extrabold text-teal-700">${formatCurrencyValue(origLocal, currencyCode)}${suffix}</span>`;
  }

  const finalLocal = origLocal * (1 - discPct / 100);
  return `
    <span class="inline-flex flex-wrap items-center gap-1.5">
      <span class="line-through text-slate-400 font-semibold text-[11px]">${formatCurrencyValue(origLocal, currencyCode)}</span>
      <span class="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold uppercase tracking-wider shadow-xs">${discPct}% OFF</span>
      <span class="font-extrabold text-teal-700">${formatCurrencyValue(finalLocal, currencyCode)}${suffix}</span>
    </span>
  `;
}

function syncCourseAndSiblingFeesFromAdminConfig(recalculatePendingInvoices = false) {
  if (Array.isArray(window.COURSES_DATA)) {
    window.COURSES_DATA.forEach((c) => {
      c.feeUSD = getCourseBaseFeeUSD(c.id || c.title);
    });
  }
  if (Array.isArray(window.FAMILY_SIBLINGS)) {
    window.FAMILY_SIBLINGS.forEach((sib) => {
      sib.feeUSD = getCourseBaseFeeUSD(sib.course);
    });
  }
  if (recalculatePendingInvoices) {
    ADMIN_CTRL.invoices.forEach((inv) => {
      if (inv.status === 'Pending') {
        inv.amountUSD = getCourseBaseFeeUSD(inv.course);
      }
    });
  }
  if (Array.isArray(window.ADMIN_RECORDS)) {
    window.ADMIN_RECORDS.forEach((rec) => {
      if (rec.role === 'Student') {
        const base = getCourseBaseFeeUSD(rec.track);
        const disc = ADMIN_CTRL.feePricing.discountPercent;
        const finalAmt = disc > 0 ? Math.round(base * (1 - disc / 100)) : base;
        rec.amount = `$${finalAmt}/mo`;
      }
    });
  }
}

function renderRegionalShiftFeeSchedules() {
  const base3DayUSD = ADMIN_CTRL.feePricing.planBaseUSD[3] || 45;
  const gbpEl = document.getElementById('regional-fee-gbp');
  const usdEl = document.getElementById('regional-fee-usd');
  const aedEl = document.getElementById('regional-fee-aed');
  const pkrEl = document.getElementById('regional-fee-pkr');

  if (gbpEl) {
    gbpEl.innerHTML = `1,840+ Enrolled · ${formatPriceWithDiscountHTML(base3DayUSD, 'GBP', '/mo base')}`;
  }
  if (usdEl) {
    usdEl.innerHTML = `1,520+ Enrolled · ${formatPriceWithDiscountHTML(base3DayUSD, 'USD', '/mo base')}`;
  }
  if (aedEl) {
    aedEl.innerHTML = `920+ Enrolled · ${formatPriceWithDiscountHTML(base3DayUSD, 'AED', '/mo base')}`;
  }
  if (pkrEl) {
    pkrEl.innerHTML = `570+ Enrolled · ${formatPriceWithDiscountHTML(base3DayUSD, 'PKR', '/mo base')}`;
  }
}

function populateAdminFeeAndDiscountControls() {
  const cfg = ADMIN_CTRL.feePricing;
  const discPct = cfg.discountPercent || 0;

  const pill = document.getElementById('admin-active-discount-pill');
  if (pill) {
    if (discPct > 0) {
      pill.textContent = `Active Promo: ${discPct}% OFF Worldwide`;
      pill.className = 'px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-extrabold shadow-xs';
    } else {
      pill.textContent = 'Discount: OFF (0%)';
      pill.className = 'px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-600 text-xs font-extrabold';
    }
  }

  const customDiscInput = document.getElementById('admin-custom-discount-input') as HTMLInputElement | null;
  if (customDiscInput) customDiscInput.value = String(discPct);

  document.querySelectorAll('.adm-disc-btn').forEach((btn) => {
    const btnPct = Number(btn.getAttribute('data-disc'));
    const active = btnPct === discPct;
    btn.className = active
      ? 'adm-disc-btn px-4 py-2 rounded-xl text-xs font-extrabold bg-teal-600 text-white shadow-sm transition'
      : 'adm-disc-btn px-4 py-2 rounded-xl text-xs font-bold bg-white text-slate-700 border border-slate-200 hover:bg-teal-50 transition';
  });

  const p2 = document.getElementById('adm-plan-fee-2') as HTMLInputElement | null;
  const p3 = document.getElementById('adm-plan-fee-3') as HTMLInputElement | null;
  const p5 = document.getElementById('adm-plan-fee-5') as HTMLInputElement | null;
  const p6 = document.getElementById('adm-plan-fee-6') as HTMLInputElement | null;
  if (p2) p2.value = String(cfg.planBaseUSD[2]);
  if (p3) p3.value = String(cfg.planBaseUSD[3]);
  if (p5) p5.value = String(cfg.planBaseUSD[5]);
  if (p6) p6.value = String(cfg.planBaseUSD[6]);

  const cQaida = document.getElementById('adm-course-fee-qaida') as HTMLInputElement | null;
  const cTajweed = document.getElementById('adm-course-fee-tajweed16') as HTMLInputElement | null;
  const cIrfan = document.getElementById('adm-course-fee-irfan') as HTMLInputElement | null;
  const cHifz = document.getElementById('adm-course-fee-hifz') as HTMLInputElement | null;
  if (cQaida) cQaida.value = String(cfg.courseFeeUSD.qaida);
  if (cTajweed) cTajweed.value = String(cfg.courseFeeUSD.tajweed16);
  if (cIrfan) cIrfan.value = String(cfg.courseFeeUSD.irfan);
  if (cHifz) cHifz.value = String(cfg.courseFeeUSD.hifz);
}

function isServerVerifiedAdminSession(): boolean {
  return getZeroTrustAuthState().isVerifiedAdmin;
}

function updateFirebaseAuthBannerUI(user: User | null, role: AcademyRole) {
  const headerUserLabel = document.getElementById('header-user-label');
  const bannerTitle = document.getElementById('fb-auth-banner-title');
  const bannerBadge = document.getElementById('fb-auth-banner-badge');
  const bannerSub = document.getElementById('fb-auth-banner-sub');
  const signOutBtn = document.getElementById('fb-auth-signout-btn');

  const roleLabels: Record<AcademyRole, string> = {
    student: 'Student & Family',
    teacher: 'Certified Teacher',
    admin: 'Executive Administrator'
  };

  if (user && user.emailVerified) {
    const nameOrEmail = user.displayName || user.email || 'Authenticated User';
    if (headerUserLabel) {
      headerUserLabel.textContent = `${nameOrEmail} (${role.toUpperCase()})`;
    }
    if (bannerTitle) {
      bannerTitle.textContent = `Signed in via Firebase Auth: ${nameOrEmail}`;
    }
    if (bannerBadge) {
      bannerBadge.textContent = `${roleLabels[role]} • Verified`;
    }
    if (bannerSub) {
      bannerSub.textContent = `Protected by Firebase Auth & Firestore Security Rules (${user.email}).`;
    }
    if (signOutBtn) {
      signOutBtn.classList.remove('hidden');
      signOutBtn.classList.add('flex');
    }
  } else {
    if (headerUserLabel) {
      headerUserLabel.textContent = 'Sign In Required';
    }
    if (bannerTitle) {
      bannerTitle.textContent = 'Firebase Authentication Ready';
    }
    if (bannerBadge) {
      bannerBadge.textContent = 'Authentication Required';
    }
    if (bannerSub) {
      bannerSub.textContent =
        'Sign in with a verified Email/Password or Google account to access academy portals.';
    }
    if (signOutBtn) {
      signOutBtn.classList.add('hidden');
      signOutBtn.classList.remove('flex');
    }
  }
}

function applyAdminLockUI() {
  const gate = document.getElementById('admin-auth-gate');
  const workspace = document.getElementById('admin-unlocked-workspace');
  const headerBtnLabel = document.getElementById('header-admin-btn-label');

  if (isServerVerifiedAdminSession()) {
    gate?.classList.add('hidden');
    workspace?.classList.remove('hidden');
    if (headerBtnLabel) headerBtnLabel.textContent = 'Admin Verified';
    renderAllAdminControlViews();
  } else {
    gate?.classList.remove('hidden');
    workspace?.classList.add('hidden');
    if (headerBtnLabel) headerBtnLabel.textContent = 'Admin Control';
  }
}

function updateAdminKpiCards() {
  const records = Array.isArray(window.ADMIN_RECORDS) ? window.ADMIN_RECORDS : [];
  const studentRows = records.filter((r) => r.role === 'Student').length;
  const teacherRows = records.filter((r) => r.role === 'Teacher').length;
  const pendingTrials = ADMIN_CTRL.trialLeads.filter((t) => t.status !== 'Enrolled').length;
  const leaves = Array.isArray(window.TEACHER_LEAVES) ? window.TEACHER_LEAVES : [];
  const pendingLeaves = leaves.filter((l) => l.status.toLowerCase().includes('pending')).length;

  const totalStudentsCount = 4848 + studentRows;
  const totalTutorsCount = 322 + teacherRows;
  const invoiceSumUSD = (ADMIN_CTRL.invoices || []).reduce(
    (sum, inv) => sum + (Number(inv.amountUSD) || 0),
    0
  );
  const grossTuitionUSD = 142500 + invoiceSumUSD;
  const salariesUSD = Math.round(teacherRows * 450 + 73300);
  const opsExpenseUSD = 13750;
  const netBalanceUSD = grossTuitionUSD - salariesUSD - opsExpenseUSD;

  const heroStuEl = document.getElementById('hero-metric-students');
  const heroTchEl = document.getElementById('hero-metric-tutors');
  const stuEl = document.getElementById('admin-kpi-students');
  const tchEl = document.getElementById('admin-kpi-teachers');
  const trlEl = document.getElementById('admin-kpi-trials');
  const revEl = document.getElementById('admin-kpi-revenue');
  const leavesSubEl = document.getElementById('admin-kpi-leaves-sub');
  const summaryTuitionEl = document.getElementById('admin-summary-tuition');
  const summarySalariesEl = document.getElementById('admin-summary-salaries');
  const summaryOpsEl = document.getElementById('admin-summary-ops');
  const summaryBalanceEl = document.getElementById('admin-summary-balance');

  if (heroStuEl) heroStuEl.textContent = `${totalStudentsCount.toLocaleString()}+`;
  if (heroTchEl) heroTchEl.textContent = `${totalTutorsCount.toLocaleString()}+`;
  if (stuEl) stuEl.textContent = totalStudentsCount.toLocaleString();
  if (tchEl) tchEl.textContent = totalTutorsCount.toLocaleString();
  if (trlEl) trlEl.textContent = String(pendingTrials);
  if (revEl) revEl.textContent = `$${grossTuitionUSD.toLocaleString()}`;
  if (summaryTuitionEl) summaryTuitionEl.textContent = `$${grossTuitionUSD.toLocaleString()}`;
  if (summarySalariesEl) summarySalariesEl.textContent = `-$${salariesUSD.toLocaleString()}`;
  if (summaryOpsEl) summaryOpsEl.textContent = `-$${opsExpenseUSD.toLocaleString()}`;
  if (summaryBalanceEl) summaryBalanceEl.textContent = `$${netBalanceUSD.toLocaleString()}`;
  if (leavesSubEl) {
    leavesSubEl.textContent =
      pendingLeaves > 0
        ? `${pendingLeaves} leave request(s) awaiting approval`
        : 'All teacher leave requests reviewed';
  }
  updateHeaderAdminAlertIndicator();
}

function updateHeaderAdminAlertIndicator() {
  const pendingTrialCount = ADMIN_CTRL.trialLeads.filter((t) => t.status !== 'Enrolled').length;
  const hwQueue = Array.isArray(window.TEACHER_HW_QUEUE) ? window.TEACHER_HW_QUEUE : [];
  const unreviewedHomeworkCount = hwQueue.filter(
    (h) => h.status !== 'Approved' && h.status !== 'Reviewed'
  ).length;

  const indicator = computeAdminHeaderAlertIndicator({
    pendingTrialCount,
    unreviewedHomeworkCount
  });

  const dotEl = document.getElementById('header-admin-red-dot');
  const btnEl = document.getElementById('header-admin-control-btn');

  if (dotEl) {
    dotEl.classList.toggle('hidden', !indicator.hasPendingItems);
    dotEl.setAttribute('data-has-pending', String(indicator.hasPendingItems));
    dotEl.setAttribute('data-pending-trials', String(indicator.pendingTrialCount));
    dotEl.setAttribute('data-unreviewed-hw', String(indicator.unreviewedHomeworkCount));
    dotEl.setAttribute('data-total-alerts', String(indicator.totalAlertCount));
  }
  if (btnEl) {
    btnEl.setAttribute('title', indicator.tooltipText);
  }
}

function renderEnhancedAdminDirectory() {
  const tbody = document.getElementById('admin-records-tbody');
  if (!tbody) return;
  const records = Array.isArray(window.ADMIN_RECORDS) ? window.ADMIN_RECORDS : [];
  const siblings = Array.isArray(window.FAMILY_SIBLINGS) ? window.FAMILY_SIBLINGS : [];
  const todayKey = getTodayAttendanceDateKey();
  const roleFilter = (document.getElementById('admin-role-filter') as HTMLSelectElement | null)?.value || 'all';
  const query = ((document.getElementById('admin-search-input') as HTMLInputElement | null)?.value || '').toLowerCase();

  const defaultCountries = ['UK (GMT)', 'USA (EST)', 'Canada (EST)', 'UAE (GST)', 'Pakistan (PKT)'];

  const filtered = records.filter((r, idx) => {
    const country = r.country || defaultCountries[idx % defaultCountries.length];
    const matchesRole = roleFilter === 'all' || r.role === roleFilter;
    const matchesQuery =
      !query ||
      r.name.toLowerCase().includes(query) ||
      r.role.toLowerCase().includes(query) ||
      r.track.toLowerCase().includes(query) ||
      country.toLowerCase().includes(query) ||
      String(r.attendanceStatus || '').toLowerCase().includes(query);
    return matchesRole && matchesQuery;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" class="py-6 text-center text-slate-400 font-semibold">
          No matching student or teacher records found.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered
    .map((r, idx) => {
      const country = r.country || defaultCountries[idx % defaultCountries.length];
      const safeId = escapeHtml(r.id);
      const safeName = escapeHtml(r.name);
      const safeRole = escapeHtml(r.role);
      const safeTrack = escapeHtml(r.track);
      const safeCountry = escapeHtml(country);
      const safeAmount = escapeHtml(r.amount);
      const priceCell =
        r.role === 'Student'
          ? formatPriceWithDiscountHTML(getCourseBaseFeeUSD(r.track), 'USD', '/mo')
          : `<span class="font-bold text-slate-900">${safeAmount}</span>`;

      let attendanceCell = '';
      if (r.role === 'Student') {
        const matchedSib = siblings.find(
          (s) => (s.name || '').trim().toLowerCase() === (r.name || '').trim().toLowerCase()
        );
        const isPresentFromRecord =
          r.attendanceStatus === 'Present' && (!r.lastCheckInDate || r.lastCheckInDate === todayKey);
        const sibEval = matchedSib
          ? evaluateStudentDailyAttendance(matchedSib, todayKey)
          : null;
        const isPresent = isPresentFromRecord || Boolean(sibEval?.isPresentToday);
        const checkInTime = escapeHtml(r.lastCheckInTime || sibEval?.checkInTime || '');

        if (isPresent) {
          r.attendanceStatus = 'Present';
          attendanceCell = `
            <span
              data-testid="admin-record-attendance-${safeId}"
              data-student-name="${safeName}"
              data-attendance-status="Present"
              class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-extrabold whitespace-nowrap"
            >
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              <span>Present${checkInTime ? ` · ${checkInTime}` : ''}</span>
            </span>
          `;
        } else {
          attendanceCell = `
            <span
              data-testid="admin-record-attendance-${safeId}"
              data-student-name="${safeName}"
              data-attendance-status="Pending Check-In"
              class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold whitespace-nowrap"
            >
              <span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
              <span>Pending Check-In</span>
            </span>
          `;
        }
      } else {
        attendanceCell = `
          <span
            data-testid="admin-record-attendance-${safeId}"
            data-attendance-status="Faculty Active"
            class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold whitespace-nowrap"
          >
            <span class="w-1.5 h-1.5 rounded-full bg-sky-500"></span>
            <span>Faculty Active</span>
          </span>
        `;
      }

      return `
        <tr class="hover:bg-slate-50/80 transition" data-testid="admin-record-row-${safeId}">
          <td class="py-3 px-2 font-mono text-[11px] text-slate-400">${safeId}</td>
          <td class="py-3 px-2 font-extrabold text-slate-900">${safeName}</td>
          <td class="py-3 px-2">
            <span class="px-2.5 py-0.5 rounded-md text-[10px] font-bold ${
              r.role === 'Teacher' ? 'bg-sky-50 text-sky-700' : 'bg-teal-50 text-teal-700'
            }">${safeRole}</span>
          </td>
          <td class="py-3 px-2">${safeTrack}</td>
          <td class="py-3 px-2 text-slate-500 font-semibold">${safeCountry}</td>
          <td class="py-3 px-2">${attendanceCell}</td>
          <td class="py-3 px-2">${priceCell}</td>
          <td class="py-3 px-2 text-right">
            <button onclick="deleteAdminRecord('${safeId}')" class="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-[11px] transition">
              Remove
            </button>
          </td>
        </tr>
      `;
    })
    .join('');

  updateAdminKpiCards();
}

function renderAdminTrialsList() {
  updateHeaderAdminAlertIndicator();
  const container = document.getElementById('admin-trials-list');
  if (!container) return;

  if (ADMIN_CTRL.trialLeads.length === 0) {
    container.innerHTML = `<div class="p-6 text-center text-slate-400 text-xs font-semibold">No pending trial bookings at the moment.</div>`;
    return;
  }

  container.innerHTML = ADMIN_CTRL.trialLeads
    .map((lead) => {
      const badgeColor =
        lead.status === 'Enrolled'
          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
          : lead.status === 'Tutor Assigned'
          ? 'bg-sky-50 text-sky-700 border-sky-200'
          : 'bg-amber-50 text-amber-700 border-amber-200';

      const safeLeadId = escapeHtml(lead.id);
      return `
        <div class="p-4 rounded-2xl border border-slate-200/80 bg-slate-50/70 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div class="space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-mono text-[11px] font-bold text-slate-400">${safeLeadId}</span>
              <span class="text-sm font-extrabold text-slate-900">${escapeHtml(lead.studentName)}</span>
              <span class="px-2.5 py-0.5 rounded-md border text-[10px] font-bold ${badgeColor}">${escapeHtml(lead.status)}</span>
            </div>
            <p class="text-xs text-slate-600 font-semibold">
              <span class="text-teal-700 font-bold">${escapeHtml(lead.courseTrack)}</span> • ${escapeHtml(lead.country)} • ${escapeHtml(lead.preferredSlot)}
            </p>
            <p class="text-[11px] text-slate-500">
              <i class="fa-brands fa-whatsapp text-emerald-600 mr-1"></i>${escapeHtml(lead.phone)} •
              <i class="fa-regular fa-envelope text-slate-400 mx-1"></i>${escapeHtml(lead.email)} •
              Tutor: <strong class="text-slate-800">${escapeHtml(lead.assignedTutor)}</strong>
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <button onclick="assignTutorToTrialLead('${safeLeadId}')" class="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold transition">
              <i class="fa-solid fa-chalkboard-user mr-1 text-teal-600"></i>Assign Tutor
            </button>
            ${
              lead.status !== 'Enrolled'
                ? `<button onclick="convertTrialLeadToStudent('${safeLeadId}')" class="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-sm transition">
                    <i class="fa-solid fa-user-check mr-1"></i>Approve & Enroll
                  </button>`
                : `<span class="px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-bold">
                    <i class="fa-solid fa-check mr-1"></i>Enrolled in Directory
                  </span>`
            }
          </div>
        </div>
      `;
    })
    .join('');

  updateAdminKpiCards();
}

function renderAdminGlobalShiftsAndLeaves() {
  const shiftsBox = document.getElementById('admin-global-shifts-list');
  if (shiftsBox) {
    shiftsBox.innerHTML = ADMIN_CTRL.globalShifts
      .map((s) => {
        const badgeClass =
          s.status === 'Peak Demand'
            ? 'bg-amber-50 text-amber-700 border-amber-200'
            : s.status === 'Active Shift'
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
            : 'bg-slate-100 text-slate-600 border-slate-200';
        const safeShiftId = escapeHtml(s.id);
        return `
          <div class="p-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div class="flex items-center gap-2">
                <span class="font-extrabold text-slate-900">${escapeHtml(s.region)}</span>
                <span class="px-2 py-0.5 rounded-md border text-[10px] font-bold ${badgeClass}">${escapeHtml(s.status)}</span>
              </div>
              <p class="text-[11px] text-slate-500 mt-0.5">
                ${escapeHtml(s.timezone)} (${escapeHtml(s.hoursUTC)}) • Lead: <strong class="text-slate-700">${escapeHtml(s.leadCoordinator)}</strong>
              </p>
              <p class="text-[11px] text-teal-700 font-bold mt-0.5">
                ${s.activeTutors} Certified Tutors • ${s.enrolledStudents.toLocaleString()} Active Students
              </p>
            </div>
            <button onclick="cycleGlobalShiftStatus('${safeShiftId}')" class="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold text-[11px] shrink-0 transition">
              Cycle Status
            </button>
          </div>
        `;
      })
      .join('');
  }

  const leavesBox = document.getElementById('admin-leaves-approval-list');
  if (leavesBox) {
    const leaves = Array.isArray(window.TEACHER_LEAVES) ? window.TEACHER_LEAVES : [];
    if (leaves.length === 0) {
      leavesBox.innerHTML = `<div class="p-4 text-center text-slate-400 font-semibold">No faculty leave requests found.</div>`;
    } else {
      leavesBox.innerHTML = leaves
        .map((l, idx) => {
          const isApproved = l.status.toLowerCase().includes('approved');
          const isDeclined = l.status.toLowerCase().includes('declined');
          const statusBadge = isApproved
            ? 'bg-emerald-50 text-emerald-700'
            : isDeclined
            ? 'bg-rose-50 text-rose-700'
            : 'bg-amber-50 text-amber-700';

          return `
            <div class="p-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 space-y-2">
              <div class="flex items-center justify-between">
                <span class="font-extrabold text-slate-900">${escapeHtml(l.type)} (${escapeHtml(l.date)})</span>
                <span class="px-2 py-0.5 rounded-md text-[10px] font-bold ${statusBadge}">${escapeHtml(l.status)}</span>
              </div>
              <p class="text-[11px] text-slate-600">${escapeHtml(l.notes || 'Substitute tutor coverage requested.')}</p>
              <div class="flex items-center gap-2 pt-1">
                <button onclick="decideTeacherLeaveRequest(${idx}, 'Approved')" class="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] transition">
                  Approve Leave
                </button>
                <button onclick="decideTeacherLeaveRequest(${idx}, 'Declined')" class="px-3 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-700 font-bold text-[11px] transition">
                  Decline
                </button>
              </div>
            </div>
          `;
        })
        .join('');
    }
  }
}

function renderAdminInvoicesList() {
  const box = document.getElementById('admin-invoices-list');
  if (!box) return;

  box.innerHTML = ADMIN_CTRL.invoices
    .map((inv) => {
      const isPaid = inv.status === 'Paid';
      // Preserve custom/sibling discounted amountUSD when present
      const displayAmount = Number(inv.amountUSD) > 0 ? Number(inv.amountUSD) : getCourseBaseFeeUSD(inv.course);
      const safeInvNo = escapeHtml(inv.invoiceNo);
      return `
        <div class="p-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-mono text-[11px] font-bold text-slate-400">${safeInvNo}</span>
              <span class="font-extrabold text-slate-900">${escapeHtml(inv.studentName)}</span>
              <span class="px-2 py-0.5 rounded-md text-[10px] font-bold ${
                isPaid ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
              }">${escapeHtml(inv.status)}</span>
            </div>
            <p class="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
              <span>${escapeHtml(inv.course)} • ${escapeHtml(inv.country)} • ${escapeHtml(inv.billingMonth)} •</span>
              ${formatPriceWithDiscountHTML(displayAmount, 'USD', '/mo')}
            </p>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <button onclick="toggleAdminInvoiceStatus('${safeInvNo}')" class="px-3 py-1.5 rounded-xl ${
              isPaid
                ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
            } font-bold text-[11px] transition">
              ${isPaid ? 'Mark Pending' : 'Mark Paid'}
            </button>
            <button onclick="previewPrintableDocument('invoice')" class="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold text-[11px] transition">
              <i class="fa-solid fa-print mr-1"></i>A4 Receipt
            </button>
          </div>
        </div>
      `;
    })
    .join('');
}

function populateAdminSettingsInputs() {
  const annInput = document.getElementById('admin-announcement-input') as HTMLInputElement | null;
  const phoneInput = document.getElementById('admin-whatsapp-hotline') as HTMLInputElement | null;
  const bannerText = document.getElementById('global-announcement-text');
  const sidebarBanner = document.getElementById('global-announcement-banner');

  if (annInput) annInput.value = ADMIN_CTRL.announcement;
  if (phoneInput) phoneInput.value = ADMIN_CTRL.whatsappHotline;
  if (bannerText) bannerText.textContent = ADMIN_CTRL.announcement;
  if (sidebarBanner) sidebarBanner.textContent = ADMIN_CTRL.announcement;
}

function renderDynamicCourseMovingSlider() {
  const track = document.getElementById('courses-moving-slider-track');
  const thumbs = document.getElementById('course-slider-thumbs');
  if (!track || !thumbs || !Array.isArray(window.COURSES_DATA)) return;

  const currency = window.APP_STATE?.calc?.currency || 'USD';

  track.innerHTML = window.COURSES_DATA.map((course) => {
    const baseUSD = getCourseBaseFeeUSD(course.id || course.title);
    const priceHtml = formatPriceWithDiscountHTML(baseUSD, currency, '/mo');
    const safeTitle = escapeHtml(course.title);
    const safeBadge = escapeHtml(course.badge);
    const safeArabic = escapeHtml(course.arabicTitle);
    const safeStudents = escapeHtml(course.students);
    const safeLevel = escapeHtml(course.level);
    const safeDuration = escapeHtml(course.duration);
    const safeDesc = escapeHtml(course.desc);
    const safeSchedule = escapeHtml(course.schedule);
    const safeIcon = escapeHtml(course.icon);
    const safeLibTarget = escapeHtml(course.libraryTarget);
    const safeCourseId = escapeHtml(course.id);

    return `
      <div class="w-full shrink-0 grid lg:grid-cols-12 items-stretch">
        <div class="lg:col-span-5 relative min-h-[240px] sm:min-h-[300px] bg-slate-900 overflow-hidden">
          <img src="${escapeHtml(course.image)}"
               onerror="this.onerror=null;this.src='${escapeHtml(course.fallbackImage)}';"
               alt="${safeTitle}"
               class="w-full h-full object-cover opacity-90 hover:scale-105 transition-transform duration-700" />
          <div class="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/35 to-transparent p-5 sm:p-6 flex flex-col justify-between text-white">
            <div class="flex items-center justify-between">
              <span class="px-3 py-1 rounded-full bg-teal-500/90 backdrop-blur-sm text-[11px] font-extrabold uppercase tracking-wider">
                ${safeBadge}
              </span>
              <span class="w-9 h-9 rounded-xl bg-white/15 backdrop-blur-sm flex items-center justify-center text-sm">
                <i class="fa-solid ${safeIcon}"></i>
              </span>
            </div>
            <div class="space-y-1">
              <div class="font-quran text-2xl sm:text-3xl text-amber-300">${safeArabic}</div>
              <div class="text-xs text-slate-200 font-semibold"><i class="fa-solid fa-users text-teal-400 mr-1.5"></i>${safeStudents} • ${safeLevel}</div>
            </div>
          </div>
        </div>

        <div class="lg:col-span-7 p-5 sm:p-7 lg:p-8 flex flex-col justify-between space-y-4 bg-white">
          <div class="space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-xs font-extrabold uppercase tracking-wider text-teal-600">
                <i class="fa-solid fa-certificate mr-1"></i>Accredited Noorly Curriculum
              </span>
              <div class="flex flex-wrap items-center gap-2">
                <div class="px-3 py-1 rounded-xl bg-teal-50 border border-teal-200 text-xs">
                  ${priceHtml}
                </div>
                <span class="text-xs font-bold text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
                  <i class="fa-regular fa-clock text-teal-600 mr-1"></i>${safeDuration}
                </span>
              </div>
            </div>

            <h3 class="text-xl sm:text-2xl font-extrabold text-slate-900">${safeTitle}</h3>
            <p class="text-xs sm:text-sm text-slate-600 leading-relaxed">${safeDesc}</p>

            <div class="grid sm:grid-cols-2 gap-2.5 pt-1">
              ${course.highlights
                .map(
                  (h) => `
                <div class="p-2.5 sm:p-3 rounded-2xl bg-[#FAF7F2] border border-amber-200/70 flex items-center gap-2.5 text-xs font-bold text-slate-800">
                  <span class="w-5 h-5 rounded-full bg-teal-600 text-white flex items-center justify-center text-[10px] shrink-0">
                    <i class="fa-solid fa-check"></i>
                  </span>
                  <span>${escapeHtml(h)}</span>
                </div>
              `
                )
                .join('')}
            </div>
          </div>

          <div class="pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div class="text-xs text-slate-500">
              <span class="font-bold text-slate-700 block">Monthly Tuition Fee:</span>
              <div class="mt-0.5">${priceHtml} <span class="text-[11px] text-slate-400">(${safeSchedule})</span></div>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button onclick="openCourseInLibrary('${safeLibTarget}')" class="px-3.5 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-bold flex items-center gap-1.5 transition">
                <i class="fa-solid fa-book-open-reader"></i>
                <span>Open Study Material</span>
              </button>
              <button onclick="openCourseSyllabusModal('${safeCourseId}')" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition">
                Full Syllabus
              </button>
              <button onclick="openTrialModal('${safeTitle}')" class="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs flex items-center gap-1.5 transition">
                <span>Enroll Free Trial</span>
                <i class="fa-solid fa-arrow-right text-[10px]"></i>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');

  window.updateCourseSliderThumbs?.();
}

function renderDynamicCoursesGrid(filter?: string) {
  if (typeof filter === 'string') {
    currentCourseGridFilter = filter;
  }
  const activeFilter = currentCourseGridFilter || 'all';
  const grid = document.getElementById('course-showcase-grid');
  if (!grid || !Array.isArray(window.COURSES_DATA)) return;
  const currency = window.APP_STATE?.calc?.currency || 'USD';
  const list = activeFilter === 'all' ? window.COURSES_DATA : window.COURSES_DATA.filter((c) => c.category === activeFilter);

  grid.innerHTML = list
    .map((course) => {
      const baseUSD = getCourseBaseFeeUSD(course.id || course.title);
      const priceHtml = formatPriceWithDiscountHTML(baseUSD, currency, '/mo');
      const safeTitle = escapeHtml(course.title);
      const safeBadge = escapeHtml(course.badge);
      const safeArabic = escapeHtml(course.arabicTitle);
      const safeStudents = escapeHtml(course.students);
      const safeDuration = escapeHtml(course.duration);
      const safeDesc = escapeHtml(course.desc);
      const safeIcon = escapeHtml(course.icon);
      const safeLibTarget = escapeHtml(course.libraryTarget);
      const safeCourseId = escapeHtml(course.id);

      return `
        <div class="bg-white rounded-3xl overflow-hidden border border-slate-200/80 shadow-soft hover:shadow-xl transition-all flex flex-col justify-between group">
          <div>
            <div class="relative h-44 bg-slate-900 overflow-hidden">
              <img src="${escapeHtml(course.image)}"
                   onerror="this.onerror=null;this.src='${escapeHtml(course.fallbackImage)}';"
                   alt="${safeTitle}"
                   class="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
              <div class="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-900/20 to-transparent p-4 flex flex-col justify-between">
                <div class="flex items-center justify-between">
                  <span class="px-2.5 py-1 rounded-full bg-white/95 text-teal-800 text-[10px] font-extrabold shadow-sm">${safeBadge}</span>
                  <span class="w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center text-xs shadow-sm">
                    <i class="fa-solid ${safeIcon}"></i>
                  </span>
                </div>
                <span class="font-quran text-xl text-amber-200">${safeArabic}</span>
              </div>
            </div>

            <div class="p-5 space-y-2">
              <div class="flex items-center justify-between gap-2">
                <h4 class="text-lg font-extrabold text-slate-900">${safeTitle}</h4>
              </div>
              <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs flex items-center justify-between">
                <span class="text-[11px] font-bold text-slate-500">Monthly Tuition:</span>
                ${priceHtml}
              </div>
              <p class="text-xs text-slate-500 leading-relaxed line-clamp-3">${safeDesc}</p>
            </div>
          </div>

          <div class="px-5 pb-5 pt-3 border-t border-slate-100 space-y-3">
            <div class="flex items-center justify-between text-[11px] font-semibold text-slate-600">
              <span><i class="fa-regular fa-clock text-teal-600 mr-1"></i>${safeDuration}</span>
              <span><i class="fa-solid fa-user-graduate text-sky-600 mr-1"></i>${safeStudents}</span>
            </div>
            <div class="grid grid-cols-3 gap-1.5">
              <button onclick="openCourseInLibrary('${safeLibTarget}')" class="py-2 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 text-[11px] font-bold transition">Study Now</button>
              <button onclick="openCourseSyllabusModal('${safeCourseId}')" class="py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition">Syllabus</button>
              <button onclick="openTrialModal('${safeTitle}')" class="py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold transition">Free Trial</button>
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}

function updateDynamicFeeCalculator(field?: string, value?: any) {
  if (!window.APP_STATE?.calc) return;
  if (field) window.APP_STATE.calc[field] = value;
  const { currency, days, duration, siblings } = window.APP_STATE.calc;
  const fx = window.APP_STATE.fxRates[currency] || window.APP_STATE.fxRates.USD;

  document.querySelectorAll('.calc-curr-btn').forEach((b) => {
    b.className =
      b.getAttribute('data-curr') === currency
        ? 'calc-curr-btn px-3.5 py-2 rounded-xl text-xs font-bold bg-teal-600 text-white shadow-sm'
        : 'calc-curr-btn px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200';
  });
  document.querySelectorAll('.calc-days-btn').forEach((b) => {
    b.className =
      parseInt(b.getAttribute('data-days') || '0', 10) === days
        ? 'calc-days-btn py-2.5 rounded-xl text-xs font-bold bg-teal-600 text-white shadow-sm'
        : 'calc-days-btn py-2.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700';
  });
  document.querySelectorAll('.calc-dur-btn').forEach((b) => {
    b.className =
      parseInt(b.getAttribute('data-dur') || '0', 10) === duration
        ? 'calc-dur-btn py-2.5 rounded-xl text-xs font-bold bg-teal-600 text-white shadow-sm'
        : 'calc-dur-btn py-2.5 rounded-xl text-xs font-bold bg-slate-100 text-slate-700';
  });

  const planBaseMap = ADMIN_CTRL.feePricing.planBaseUSD;
  const baseDaysUSD = planBaseMap[days as 2 | 3 | 5 | 6] || planBaseMap[3] || 45;
  const durationMultiplier = ({ 30: 1, 45: 1.35, 60: 1.65 } as Record<number, number>)[duration] || 1;
  const perStudentOriginalLocal = baseDaysUSD * durationMultiplier * fx.rate;

  const promoPct = ADMIN_CTRL.feePricing.discountPercent || 0;
  const perStudentAfterPromoLocal = perStudentOriginalLocal * (1 - promoPct / 100);
  const grossOriginalLocal = perStudentOriginalLocal * siblings;
  const grossAfterPromoLocal = perStudentAfterPromoLocal * siblings;

  let siblingDiscountPct = 0;
  if (siblings === 2) siblingDiscountPct = 10;
  else if (siblings === 3) siblingDiscountPct = 15;
  else if (siblings >= 4) siblingDiscountPct = 20;

  const siblingDiscountLocal = grossAfterPromoLocal * (siblingDiscountPct / 100);
  const netLocal = grossAfterPromoLocal - siblingDiscountLocal;
  const totalSavedLocal = grossOriginalLocal - netLocal;

  const fmt = (num: number) =>
    currency === 'PKR' ? `${fx.symbol}${Math.round(num).toLocaleString()}` : `${fx.symbol}${num.toFixed(2)}`;

  const sibBadge = document.getElementById('calc-sibling-badge');
  if (sibBadge) {
    sibBadge.textContent =
      siblings === 1 ? '1 Student (Standard Rate)' : `${siblings} Siblings (${siblingDiscountPct}% Family Discount)`;
  }

  const planTitle = document.getElementById('calc-summary-plan-title');
  if (planTitle) {
    planTitle.textContent = `${days * 4} Live 1-on-1 Sessions / mo (${duration}m)`;
  }

  const basePerStuEl = document.getElementById('calc-base-per-student');
  if (basePerStuEl) {
    if (promoPct > 0) {
      basePerStuEl.innerHTML = `<span class="line-through text-slate-400 mr-1.5">${fmt(perStudentOriginalLocal)}</span><span class="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-extrabold mr-1">${promoPct}% OFF</span><span class="text-teal-700 font-extrabold">${fmt(perStudentAfterPromoLocal)}</span>`;
    } else {
      basePerStuEl.textContent = fmt(perStudentOriginalLocal);
    }
  }

  const sibCountEl = document.getElementById('calc-siblings-count-label');
  if (sibCountEl) sibCountEl.textContent = `× ${siblings} Student${siblings > 1 ? 's' : ''}`;

  const grossEl = document.getElementById('calc-gross-total');
  if (grossEl) {
    if (promoPct > 0) {
      grossEl.innerHTML = `<span class="line-through text-slate-400 mr-1.5">${fmt(grossOriginalLocal)}</span><span>${fmt(grossAfterPromoLocal)}</span>`;
    } else {
      grossEl.textContent = fmt(grossOriginalLocal);
    }
  }

  const discLabelEl = document.getElementById('calc-discount-label');
  const discAmtEl = document.getElementById('calc-discount-amount');
  if (discLabelEl && discAmtEl) {
    if (promoPct > 0 && siblingDiscountPct > 0) {
      discLabelEl.innerHTML = `<i class="fa-solid fa-tags mr-1"></i> Promo (${promoPct}% OFF) + Sibling (${siblingDiscountPct}%):`;
      discAmtEl.textContent = `-${fmt(totalSavedLocal)}`;
    } else if (promoPct > 0) {
      discLabelEl.innerHTML = `<i class="fa-solid fa-tags mr-1"></i> Academy Promo Discount (${promoPct}% OFF):`;
      discAmtEl.textContent = `-${fmt(totalSavedLocal)}`;
    } else {
      discLabelEl.innerHTML = `<i class="fa-solid fa-tags mr-1"></i> Sibling Discount (${siblingDiscountPct}%):`;
      discAmtEl.textContent = `-${fmt(siblingDiscountLocal)}`;
    }
  }

  const netEl = document.getElementById('calc-net-total');
  if (netEl) {
    if (promoPct > 0) {
      netEl.innerHTML = `
        <div class="flex flex-col items-end">
          <div class="flex items-center gap-1.5">
            <span class="text-xs line-through text-slate-400 font-bold">${fmt(grossOriginalLocal)}</span>
            <span class="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold uppercase">${promoPct}% OFF</span>
          </div>
          <span>${fmt(netLocal)}</span>
        </div>
      `;
    } else {
      netEl.textContent = fmt(netLocal);
    }
  }

  // Refresh course cards in the active currency without resetting the user's selected category filter
  renderDynamicCourseMovingSlider();
  renderDynamicCoursesGrid(currentCourseGridFilter);
}

function updateStudentPortalFeeBanner() {
  const siblings = Array.isArray(window.FAMILY_SIBLINGS) ? window.FAMILY_SIBLINGS : [];
  const idx = window.APP_STATE?.activeSiblingIndex || 0;
  const sib = siblings[idx] || siblings[0] || {
    name: 'Zaid Ahmed',
    course: 'Structured Hifz-ul-Quran',
    tutor: 'Qari Abdullah Al-Makki',
    feeUSD: 65
  };

  const baseUSD = getCourseBaseFeeUSD(sib.course);
  sib.feeUSD = baseUSD;

  const feePill = document.getElementById('student-portal-fee-pill');
  if (feePill) {
    feePill.innerHTML = `<i class="fa-solid fa-coins text-teal-600 mr-1"></i><span>Monthly Tuition:</span> ${formatPriceWithDiscountHTML(
      baseUSD,
      'USD',
      '/mo'
    )}`;
  }

  const courseLabel = document.getElementById('student-active-course-label');
  if (courseLabel) {
    courseLabel.innerHTML = `Track: <strong>${escapeHtml(sib.course)}</strong> • Tutor: <strong>${escapeHtml(sib.tutor)}</strong> • Fee: ${formatPriceWithDiscountHTML(
      baseUSD,
      'USD',
      '/mo'
    )}`;
  }
}

function broadcastFeeAndDiscountChangesEverywhere(recalculatePendingInvoices = false) {
  syncCourseAndSiblingFeesFromAdminConfig(recalculatePendingInvoices);
  populateAdminFeeAndDiscountControls();
  renderDynamicCourseMovingSlider();
  renderDynamicCoursesGrid(currentCourseGridFilter);
  renderRegionalShiftFeeSchedules();
  updateDynamicFeeCalculator();
  updateStudentPortalFeeBanner();
  renderEnhancedAdminDirectory();
  renderAdminInvoicesList();
}

function recordAdminAuditLog(params: {
  category: AdminAuditLogCategory;
  actionTitle: string;
  targetEntity: string;
  details: string;
  status?: 'Verified' | 'Completed' | 'Reviewed';
}) {
  const actorEmail = auth.currentUser?.email || 'admin@noorly.academy';
  const actor = `${actorEmail} (Executive Admin)`;
  ADMIN_CTRL.auditLogs = appendAdminAuditLog(ADMIN_CTRL.auditLogs, {
    ...params,
    actor
  });
  saveAdminControlState();
  renderAdminAuditLogsTable();
}

function renderAdminAuditLogsTable() {
  const tbody = document.getElementById('admin-audit-logs-tbody');
  const visibleSummary = document.getElementById('audit-logs-visible-summary');
  const statTotal = document.getElementById('audit-stat-total');
  const statReg = document.getElementById('audit-stat-registrations');
  const statFees = document.getElementById('audit-stat-fees');
  const statLeaves = document.getElementById('audit-stat-leaves');

  const allLogs = Array.isArray(ADMIN_CTRL.auditLogs) ? ADMIN_CTRL.auditLogs : [];

  const searchInput = document.getElementById('admin-audit-search-input') as HTMLInputElement | null;
  const sortSelect = document.getElementById('admin-audit-sort-select') as HTMLSelectElement | null;
  const searchQuery = searchInput?.value || '';
  const sortOrder = (sortSelect?.value === 'oldest' ? 'oldest' : 'newest') as 'newest' | 'oldest';

  const { filteredLogs, counts } = filterAndSortAdminAuditLogs({
    logs: allLogs,
    category: ADMIN_CTRL.auditCategoryFilter || 'all',
    searchQuery,
    sortOrder
  });

  if (statTotal) statTotal.textContent = String(counts.total);
  if (statReg) statReg.textContent = String(counts.studentRegistration);
  if (statFees) statFees.textContent = String(counts.feeUpdate);
  if (statLeaves) statLeaves.textContent = String(counts.leaveApproval);

  if (visibleSummary) {
    visibleSummary.textContent = `Showing ${filteredLogs.length} chronological ${
      filteredLogs.length === 1 ? 'record' : 'records'
    }`;
  }

  document.querySelectorAll('.admin-audit-cat-btn').forEach((btn) => {
    const el = btn as HTMLElement;
    const cat = el.getAttribute('data-audit-cat');
    if (cat === (ADMIN_CTRL.auditCategoryFilter || 'all')) {
      el.className =
        'admin-audit-cat-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-white text-slate-900 shadow-xs transition whitespace-nowrap';
    } else {
      el.className =
        'admin-audit-cat-btn px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:text-slate-900 transition whitespace-nowrap';
    }
  });

  if (!tbody) return;

  if (filteredLogs.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="py-8 text-center text-slate-400 font-medium">
          No administrative audit logs match the selected category or search query.
        </td>
      </tr>
    `;
    return;
  }

  const categoryColorMap: Record<AdminAuditLogCategory, string> = {
    student_registration: 'text-teal-700',
    fee_update: 'text-sky-700',
    leave_approval: 'text-amber-700',
    settings_shift: 'text-indigo-700'
  };

  const statusColorMap: Record<string, string> = {
    Completed: 'text-slate-700',
    Verified: 'text-teal-700',
    Reviewed: 'text-emerald-700'
  };

  tbody.innerHTML = filteredLogs
    .map((entry: AdminAuditLogEntry) => {
      const catColor = categoryColorMap[entry.category] || 'text-slate-700';
      const stColor = statusColorMap[entry.status] || 'text-teal-700';
      return `
        <tr class="hover:bg-slate-50/90 transition-colors align-top">
          <td class="py-2.5 px-2.5 whitespace-nowrap font-mono tabular-nums text-[11px] font-bold text-slate-900">
            ${escapeHtml(entry.id)}
          </td>
          <td class="py-2.5 px-2.5 whitespace-nowrap font-mono tabular-nums text-[11px] font-semibold text-slate-600">
            ${escapeHtml(entry.timestampDisplay)}
          </td>
          <td class="py-2.5 px-2.5 whitespace-nowrap text-[11px] font-extrabold ${catColor}">
            ${escapeHtml(entry.categoryLabel)}
          </td>
          <td class="py-2.5 px-2.5 max-w-[300px]">
            <div class="font-extrabold text-slate-900 text-xs">${escapeHtml(entry.actionTitle)}</div>
            <div class="text-[11px] text-slate-500 mt-0.5 leading-snug">${escapeHtml(entry.details)}</div>
          </td>
          <td class="py-2.5 px-2.5 text-xs font-bold text-slate-800 max-w-[190px]">
            ${escapeHtml(entry.targetEntity)}
          </td>
          <td class="py-2.5 px-2.5 text-[11px] font-medium text-slate-500 max-w-[175px]">
            ${escapeHtml(entry.actor)}
          </td>
          <td class="py-2.5 px-2.5 text-right whitespace-nowrap font-mono tabular-nums text-[11px] font-extrabold ${stColor}">
            ${escapeHtml(entry.status)}
          </td>
        </tr>
      `;
    })
    .join('');
}

function renderAllAdminControlViews() {
  populateAdminFeeAndDiscountControls();
  renderEnhancedAdminDirectory();
  renderAdminTrialsList();
  renderAdminGlobalShiftsAndLeaves();
  renderAdminInvoicesList();
  populateAdminSettingsInputs();
  updateAdminKpiCards();
  renderAdminAuditLogsTable();
}

export function initExecutiveAdminControl() {
  loadAdminControlState();
  window.formatPriceWithDiscountHTML = formatPriceWithDiscountHTML;

  const COURSE_AUTHENTIC_IMAGES: Record<string, string> = {
    qaida: qaidaCourseImg,
    tajweed16: tajweedCourseImg,
    irfan: irfanCourseImg,
    hifz: hifzCourseImg,
  };

  if (Array.isArray(window.COURSES_DATA)) {
    window.COURSES_DATA.forEach((course) => {
      const authenticImg = COURSE_AUTHENTIC_IMAGES[course.id];
      if (authenticImg) {
        course.image = authenticImg;
        course.fallbackImage = authenticImg;
      }
    });
  }

  // Override core pricing & course rendering functions so all price displays stay in sync
  window.renderCourseMovingSlider = () => {
    renderDynamicCourseMovingSlider();
    window.startCourseSliderAutoplay?.();
  };
  window.renderCourses = renderDynamicCoursesGrid;
  window.updateFeeCalculator = updateDynamicFeeCalculator;

  const origRenderStudentPortal = window.renderStudentPortal;
  window.renderStudentPortal = () => {
    try {
      if (
        typeof origRenderStudentPortal === 'function' &&
        document.getElementById('portal-view-student') &&
        document.getElementById('tab-studio')
      ) {
        origRenderStudentPortal();
      }
    } catch {
      // Safe when restricted portal nodes are detached by RBAC DOM isolation
    }
    updateStudentPortalFeeBanner();
    updateHeaderAdminAlertIndicator();
  };
  window.updateHeaderAdminAlertIndicator = updateHeaderAdminAlertIndicator;
  updateHeaderAdminAlertIndicator();

  // Override previewPrintableDocument for 'invoice' with escaped HTML & dynamic current date
  const origPreviewPrintable = window.previewPrintableDocument;
  window.previewPrintableDocument = (docType = 'certificate', idx = 0) => {
    if (docType !== 'invoice') {
      origPreviewPrintable?.(docType, idx);
      return;
    }
    const sib =
      (Array.isArray(window.FAMILY_SIBLINGS) &&
        (window.FAMILY_SIBLINGS[window.APP_STATE?.activeSiblingIndex || 0] || window.FAMILY_SIBLINGS[0])) || {
        name: 'Zaid Ahmed',
        age: 11,
        course: 'Structured Hifz-ul-Quran',
        invoiceNo: 'INV-2026-9842',
        feeUSD: 65
      };

    const baseUSD = getCourseBaseFeeUSD(sib.course);
    const promoPct = ADMIN_CTRL.feePricing.discountPercent || 0;
    const promoDiscountUSD = baseUSD * (promoPct / 100);
    const afterPromoUSD = baseUSD - promoDiscountUSD;
    const siblingDiscountUSD = afterPromoUSD * 0.1;
    const netPaidUSD = afterPromoUSD - siblingDiscountUSD;
    const todayStr = new Date().toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });

    const safeInvNo = escapeHtml(sib.invoiceNo || 'INV-2026-9842');
    const safeName = escapeHtml(sib.name);
    const safeAge = escapeHtml(sib.age);
    const safeCourse = escapeHtml(sib.course);

    const docHtml = `
      <div class="p-6 sm:p-8 bg-white border-2 border-slate-300 rounded-2xl space-y-5 text-xs">
        <div class="flex items-center justify-between border-b-2 border-sky-600 pb-4">
          <div>
            <h2 class="text-xl font-extrabold text-slate-900">Noorly Global Quran Academy</h2>
            <p class="text-slate-500">Official Monthly Tuition Fee Invoice</p>
          </div>
          <div class="text-right">
            <div class="font-extrabold text-sky-700">${safeInvNo}</div>
            <div class="text-slate-500">Date: ${escapeHtml(todayStr)}</div>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
          <div><span class="text-slate-400 block">Billed To Family Account</span><strong class="text-sm">${safeName} (Age ${safeAge})</strong></div>
          <div class="text-right"><span class="text-slate-400 block">Payment Status</span><strong class="text-emerald-700 uppercase">PAID • VERIFIED</strong></div>
        </div>
        <table class="w-full text-left border-collapse">
          <thead><tr class="border-b border-slate-300 text-slate-500"><th class="py-2">Description</th><th class="py-2 text-right">Amount (USD)</th></tr></thead>
          <tbody class="divide-y divide-slate-200">
            <tr>
              <td class="py-2.5 font-bold">${safeCourse} — 1-on-1 Live Classes (Monthly)</td>
              <td class="py-2.5 text-right font-bold">
                ${
                  promoPct > 0
                    ? `<span class="line-through text-slate-400 mr-1.5">$${baseUSD.toFixed(2)}</span><span class="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-extrabold mr-1">${promoPct}% OFF</span><span>$${afterPromoUSD.toFixed(2)}</span>`
                    : `$${baseUSD.toFixed(2)}`
                }
              </td>
            </tr>
            ${
              promoPct > 0
                ? `<tr><td class="py-2.5 text-rose-600 font-bold">Promotional Academy Discount (${promoPct}% OFF)</td><td class="py-2.5 text-right font-bold text-rose-600">-$${promoDiscountUSD.toFixed(2)}</td></tr>`
                : ''
            }
            <tr><td class="py-2.5 text-teal-700">Family Sibling Loyalty Discount (10%)</td><td class="py-2.5 text-right font-bold text-teal-700">-$${siblingDiscountUSD.toFixed(2)}</td></tr>
            <tr class="bg-slate-50"><td class="py-3 font-extrabold text-sm">Net Total Paid</td><td class="py-3 text-right font-extrabold text-sm">$${netPaidUSD.toFixed(2)}</td></tr>
          </tbody>
        </table>
      </div>
    `;

    const printArea = document.getElementById('printable-area');
    if (printArea) printArea.innerHTML = docHtml;

    window.openModal(`
      <div class="p-6 sm:p-8 space-y-5">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 class="text-base font-extrabold text-slate-900">Tuition Fee Invoice — ${safeInvNo}</h3>
          <button onclick="closeModal()" class="w-8 h-8 rounded-xl bg-slate-100"><i class="fa-solid fa-xmark"></i></button>
        </div>
        ${docHtml}
        <div class="flex justify-end gap-2">
          <button onclick="closeModal()" class="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">Close</button>
          <button onclick="window.print()" class="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5">
            <i class="fa-solid fa-print"></i><span>Print Official A4 Copy</span>
          </button>
        </div>
      </div>
    `);
  };

  // Admin Panel Fee & Discount handlers
  window.setGlobalAcademyDiscount = (pct: number | string) => {
    const cleanPct = Math.max(0, Math.min(90, Math.round(Number(pct) || 0)));
    ADMIN_CTRL.feePricing.discountPercent = cleanPct;
    saveAdminControlState();
    broadcastFeeAndDiscountChangesEverywhere(true);
    void publishPublicAcademyConfigToFirestore();
    recordAdminAuditLog({
      category: 'fee_update',
      actionTitle: cleanPct > 0 ? `Global Promo Discount Set (${cleanPct}% OFF)` : 'Global Promo Discount Cleared',
      targetEntity: 'Academy-Wide Tuition & Fee Calculator',
      details:
        cleanPct > 0
          ? `Activated ${cleanPct}% promotional discount across all courses, family fee calculators, and invoices.`
          : 'Restored standard tuition fees across all courses and calculators (0% promo discount).',
      status: 'Verified'
    });
    window.showToast(
      cleanPct > 0
        ? `Global ${cleanPct}% OFF discount activated across all courses & calculators!`
        : 'Global promotional discount turned OFF (standard fees active).',
      'teal'
    );
  };

  window.saveAdminFeeConfigFromInputs = () => {
    const p2 = Math.max(5, Number((document.getElementById('adm-plan-fee-2') as HTMLInputElement)?.value) || 32);
    const p3 = Math.max(5, Number((document.getElementById('adm-plan-fee-3') as HTMLInputElement)?.value) || 45);
    const p5 = Math.max(5, Number((document.getElementById('adm-plan-fee-5') as HTMLInputElement)?.value) || 68);
    const p6 = Math.max(5, Number((document.getElementById('adm-plan-fee-6') as HTMLInputElement)?.value) || 78);

    const cQaida = Math.max(5, Number((document.getElementById('adm-course-fee-qaida') as HTMLInputElement)?.value) || 45);
    const cTajweed = Math.max(
      5,
      Number((document.getElementById('adm-course-fee-tajweed16') as HTMLInputElement)?.value) || 55
    );
    const cIrfan = Math.max(5, Number((document.getElementById('adm-course-fee-irfan') as HTMLInputElement)?.value) || 60);
    const cHifz = Math.max(5, Number((document.getElementById('adm-course-fee-hifz') as HTMLInputElement)?.value) || 65);

    ADMIN_CTRL.feePricing.planBaseUSD = { 2: p2, 3: p3, 5: p5, 6: p6 };
    ADMIN_CTRL.feePricing.courseFeeUSD = {
      qaida: cQaida,
      tajweed16: cTajweed,
      irfan: cIrfan,
      hifz: cHifz
    };

    saveAdminControlState();
    broadcastFeeAndDiscountChangesEverywhere(true);
    void publishPublicAcademyConfigToFirestore();
    recordAdminAuditLog({
      category: 'fee_update',
      actionTitle: 'Monthly Plan & Course Tuition Rates Updated',
      targetEntity: 'Global Tuition Schedule (USD Base)',
      details: `Updated base rates — Qaida: $${cQaida}, Tajweed: $${cTajweed}, Tafseer: $${cIrfan}, Hifz: $${cHifz} · Plans: 2d/$${p2}, 3d/$${p3}, 5d/$${p5}, 6d/$${p6}.`,
      status: 'Verified'
    });
    window.showToast('Monthly plan rates and course tuition fees updated across the academy!', 'teal');
  };

  window.resetAdminFeeAndDiscounts = () => {
    ADMIN_CTRL.feePricing = JSON.parse(JSON.stringify(DEFAULT_FEE_PRICING));
    saveAdminControlState();
    broadcastFeeAndDiscountChangesEverywhere(true);
    void publishPublicAcademyConfigToFirestore();
    recordAdminAuditLog({
      category: 'fee_update',
      actionTitle: 'Fee Schedule & Discounts Reset to Default',
      targetEntity: 'Global Tuition Schedule',
      details: 'Reset all course fees, weekly plan rates, and promotional discounts to baseline defaults.',
      status: 'Completed'
    });
    window.showToast('All course fees, plan rates, and discounts reset to default values.', 'amber');
  };

  // Override renderAdminRecordsTable so directory filter + country column always render
  window.renderAdminRecordsTable = renderEnhancedAdminDirectory;

  // Zero-Trust Mandate: Legacy fake login & preview role switches are strictly removed.
  window.handleLoginSubmit = (e: Event) => {
    e.preventDefault();
    dispatchOpenZeroTrustModal('login');
  };

  window.signInWithFirebaseRole = async (role: AcademyRole) => {
    if (role === 'admin') {
      dispatchOpenZeroTrustModal('admin');
      return;
    }
    dispatchOpenZeroTrustModal('login', role);
  };

  window.signOutFirebaseUser = async () => {
    try {
      await signOutZeroTrustUser();
      applyAdminLockUI();
      updateFirebaseAuthBannerUI(null, 'student');
      window.switchMainTab?.('home');
      window.showToast('Signed out of Firebase Authentication and returned to Home.', 'amber');
    } catch {
      window.showToast('Could not complete sign-out.', 'rose');
    }
  };

  // Wrap openAddRecordModal to include Country / Shift field
  window.openAddRecordModal = () => {
    window.openModal(`
      <div class="p-6 space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 class="text-base font-extrabold text-slate-900">Add Worldwide Student or Faculty Member</h3>
          <button onclick="closeModal()" class="w-8 h-8 rounded-xl bg-slate-100"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <form onsubmit="saveNewAdminRecord(event)" class="space-y-3 text-xs">
          <input id="new-rec-name" required type="text" placeholder="Full Name (e.g. Yusuf Al-Farooq)" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-semibold" />
          <div class="grid grid-cols-2 gap-2.5">
            <select id="new-rec-role" class="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-bold">
              <option value="Student">Student</option>
              <option value="Teacher">Teacher</option>
            </select>
            <input id="new-rec-amount" required type="text" placeholder="e.g. $55/mo" class="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-semibold" />
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            <input id="new-rec-track" required type="text" placeholder="Course Track or Department" class="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-semibold" />
            <input id="new-rec-country" required type="text" value="UK (GMT)" placeholder="Country / Timezone" class="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-semibold" />
          </div>
          <button type="submit" class="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold">Save to Academy Directory</button>
        </form>
      </div>
    `);
  };

  window.saveNewAdminRecord = (e: Event) => {
    e.preventDefault();
    const name = (document.getElementById('new-rec-name') as HTMLInputElement)?.value?.trim();
    const role = (document.getElementById('new-rec-role') as HTMLSelectElement)?.value || 'Student';
    const amount = (document.getElementById('new-rec-amount') as HTMLInputElement)?.value?.trim() || '$50/mo';
    const track = (document.getElementById('new-rec-track') as HTMLInputElement)?.value?.trim() || 'Tajweed-ul-Quran';
    const country = (document.getElementById('new-rec-country') as HTMLInputElement)?.value?.trim() || 'UK (GMT)';
    if (!name) return;

    const newId = `${role === 'Teacher' ? 'TUT' : 'STU'}-${Math.floor(300 + Math.random() * 600)}`;
    window.ADMIN_RECORDS.unshift({
      id: newId,
      name,
      role,
      track,
      country,
      amount
    });
    window.saveAcademyStateToStorage?.();
    window.closeModal();
    renderEnhancedAdminDirectory();
    recordAdminAuditLog({
      category: 'student_registration',
      actionTitle: `${role} Registered in Directory`,
      targetEntity: `${newId} · ${name}`,
      details: `Added ${role} to ${track} · Region: ${country} · Tuition/Stipend: ${amount}.`,
      status: 'Verified'
    });
    window.showToast(`Added ${name} (${role}) to Worldwide Directory.`, 'teal');
  };

  // Safe index lookup by exact string ID or numeric index (prevents string-to-0 coercion bug)
  window.deleteAdminRecord = (idOrIdx: string | number) => {
    const records = Array.isArray(window.ADMIN_RECORDS) ? window.ADMIN_RECORDS : [];
    const targetIdx =
      typeof idOrIdx === 'number'
        ? idOrIdx
        : records.findIndex((r) => String(r.id) === String(idOrIdx));
    if (targetIdx < 0 || targetIdx >= records.length) return;

    const [removed] = records.splice(targetIdx, 1);
    window.saveAcademyStateToStorage?.();
    renderEnhancedAdminDirectory();

    if (removed) {
      recordAdminAuditLog({
        category: 'student_registration',
        actionTitle: `${removed.role} Record Removed`,
        targetEntity: `${removed.id} · ${removed.name}`,
        details: `Removed ${removed.role} record (${removed.track}) from Worldwide Directory.`,
        status: 'Completed'
      });
      window.showToast(`Removed ${removed.name} from Academy Directory.`, 'amber');
    }
  };

  // Public 3-Day Free Trial Booking -> Delivers to backend Admin SDK (/api/live/trial-lead) + local Admin Queue
  window.submitTrialBooking = async (e: Event) => {
    e.preventDefault();
    const studentName = (document.getElementById('trial-name') as HTMLInputElement)?.value?.trim() || 'New Trial Student';
    const phone = (document.getElementById('trial-phone') as HTMLInputElement)?.value?.trim() || '+44 7700 900000';
    const email = (document.getElementById('trial-email') as HTMLInputElement)?.value?.trim() || 'family@example.com';
    const courseTrack = (document.getElementById('trial-course') as HTMLSelectElement)?.value || '16-Line Tajweed-ul-Quran';
    const tutorPref = (document.getElementById('trial-tutor-pref') as HTMLSelectElement)?.value || 'Any Available Senior Tutor';
    const preferredSlot = (document.getElementById('trial-slot') as HTMLInputElement)?.value?.trim() || '3 Days/wk • 30 mins';

    const newLeadId = `TRL-${Math.floor(100 + Math.random() * 899)}`;
    const newLead: TrialLead = {
      id: newLeadId,
      studentName,
      phone,
      email,
      country: window.APP_STATE?.calc?.currency || 'Global',
      courseTrack,
      tutorPref,
      preferredSlot,
      assignedTutor: tutorPref.includes('Female') ? 'Ustadha Fatima Zahra' : 'Qari Abdullah Al-Makki',
      status: 'Pending Assignment',
      createdAt: new Date().toISOString().slice(0, 10)
    };

    ADMIN_CTRL.trialLeads.unshift(newLead);
    saveAdminControlState();
    renderAdminTrialsList();
    recordAdminAuditLog({
      category: 'student_registration',
      actionTitle: '3-Day Free Trial Booking Logged',
      targetEntity: `${newLeadId} · ${studentName}`,
      details: `Booked trial for ${courseTrack} (${preferredSlot}) · Pref: ${tutorPref}.`,
      status: 'Completed'
    });
    window.closeModal();
    window.showToast(`JazakAllah Khair, ${studentName}! Your 3-Day Free Trial has been sent to Admissions.`, 'teal');

    // Deliver to server endpoint so unauthenticated public bookings reach Admin Cloud Firestore
    let deliveredViaApi = false;
    try {
      const resp = await fetch('/api/live/trial-lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newLead),
      });
      if (resp.ok) {
        deliveredViaApi = true;
      }
    } catch {
      // Fallback to authenticated Firestore client write if available
    }

    if (!deliveredViaApi && auth.currentUser) {
      try {
        await setDoc(doc(collection(db, 'trial_leads'), newLeadId), {
          ownerId: auth.currentUser.uid,
          name: newLead.studentName.slice(0, 120),
          studentName: newLead.studentName.slice(0, 120),
          phone: newLead.phone.slice(0, 40),
          email: newLead.email.slice(0, 120),
          course: newLead.courseTrack.slice(0, 120),
          courseTrack: newLead.courseTrack.slice(0, 120),
          country: newLead.country.slice(0, 80),
          tutorPref: newLead.tutorPref.slice(0, 80),
          preferredSlot: newLead.preferredSlot.slice(0, 120),
          assignedTutor: newLead.assignedTutor.slice(0, 120),
          status: 'Pending Assignment',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      } catch (error) {
        try {
          handleFirestoreError(error, OperationType.CREATE, `trial_leads/${newLeadId}`);
        } catch {
          // Local lead already saved
        }
      }
    }
  };

  // Enhance submitTeacherLeaveRequest so Admin Leave Approval list refreshes immediately
  const origSubmitLeave = window.submitTeacherLeaveRequest;
  window.submitTeacherLeaveRequest = () => {
    if (typeof origSubmitLeave === 'function') {
      origSubmitLeave();
    }
    renderAdminGlobalShiftsAndLeaves();
    updateAdminKpiCards();
  };

  // Direct Admin Entry -> Requires Verified Firebase Admin Session or opens isolated Firebase Admin Sign-In
  window.openAdminDirectControl = () => {
    if (isServerVerifiedAdminSession()) {
      window.switchMainTab('portal');
      applyAdminLockUI();
      return;
    }
    dispatchOpenZeroTrustModal('admin');
  };

  // Header Admin Icon Secret 11-Click Gate -> Requires 11 clicks to open Firebase Admin Sign-In
  let headerAdminClickCount = 0;
  let headerAdminClickResetTimer: ReturnType<typeof setTimeout> | null = null;
  window.handleHeaderAdminSecretClick = () => {
    if (isServerVerifiedAdminSession()) {
      window.openAdminDirectControl();
      return;
    }
    headerAdminClickCount += 1;
    if (headerAdminClickResetTimer) {
      clearTimeout(headerAdminClickResetTimer);
    }
    if (headerAdminClickCount >= 11) {
      headerAdminClickCount = 0;
      headerAdminClickResetTimer = null;
      dispatchOpenZeroTrustModal('admin');
      return;
    }
    headerAdminClickResetTimer = setTimeout(() => {
      headerAdminClickCount = 0;
      headerAdminClickResetTimer = null;
    }, 6000);
  };

  // Real Firebase Admin Sign-In (Zero hardcoded passwords/PINs)
  window.handleExecutiveAdminLogin = async (e: Event) => {
    e.preventDefault();
    const emailInput = (document.getElementById('exec-admin-email') as HTMLInputElement)?.value?.trim() || '';
    const passInput = (document.getElementById('exec-admin-pin') as HTMLInputElement)?.value || '';
    const res = await signInAdminWithEmailPassword(emailInput, passInput);
    if (!res.ok) {
      window.showToast(res.error, 'rose');
      return;
    }
    applyAdminLockUI();
    window.switchMainTab('portal');
    window.showToast('Verified Administrator signed in via Firebase Authentication.', 'teal');
  };

  window.quickFillAndUnlockAdmin = () => {
    dispatchOpenZeroTrustModal('admin');
  };

  window.lockExecutiveAdmin = async () => {
    await signOutZeroTrustUser();
    applyAdminLockUI();
    window.showToast('Administrator session signed out securely.', 'amber');
  };

  window.signInAdminWithGoogle = async () => {
    const res = await signInAdminWithGooglePopup();
    if (!res.ok) {
      window.showToast(res.error, 'rose');
      return;
    }
    applyAdminLockUI();
    window.switchMainTab('portal');
    window.showToast('Verified Administrator signed in with Google.', 'teal');
  };

  window.assignTutorToTrialLead = (leadId: string) => {
    const tutors = [
      'Ustadha Fatima Zahra (Tajweed & Hifz)',
      'Qari Abdullah Al-Makki (Ijazah Recitation)',
      'Dr. Maryam Al-Azhari (Tafseer & Fiqh)',
      'Sheikh Ibrahim Khalil (Arabic & Qaida)'
    ];
    const lead = ADMIN_CTRL.trialLeads.find((l) => l.id === leadId);
    if (!lead) return;
    const nextIdx = (tutors.findIndex((t) => t.startsWith(lead.assignedTutor.split(' ')[0])) + 1) % tutors.length;
    lead.assignedTutor = tutors[nextIdx];
    if (lead.status === 'Pending Assignment') {
      lead.status = 'Tutor Assigned';
    }
    saveAdminControlState();
    renderAdminTrialsList();
    recordAdminAuditLog({
      category: 'student_registration',
      actionTitle: 'Trial Lead Tutor Assigned',
      targetEntity: `${lead.id} · ${lead.studentName}`,
      details: `Assigned ${lead.assignedTutor} for 3-Day Free Trial assessment in ${lead.courseTrack}.`,
      status: 'Completed'
    });
    window.showToast(`Assigned ${lead.assignedTutor} to ${lead.studentName}.`, 'teal');
  };

  window.convertTrialLeadToStudent = (leadId: string) => {
    const lead = ADMIN_CTRL.trialLeads.find((l) => l.id === leadId);
    if (!lead || lead.status === 'Enrolled') return;

    lead.status = 'Enrolled';
    const newStuId = `STU-${Math.floor(400 + Math.random() * 500)}`;
    const courseFee = getCourseBaseFeeUSD(lead.courseTrack);

    window.ADMIN_RECORDS.unshift({
      id: newStuId,
      name: lead.studentName,
      role: 'Student',
      track: lead.courseTrack,
      country: lead.country,
      amount: `$${courseFee}/mo`
    });

    const newInvoiceNo = `INV-2026-${Math.floor(1000 + Math.random() * 8999)}`;
    ADMIN_CTRL.invoices.unshift({
      invoiceNo: newInvoiceNo,
      studentName: lead.studentName,
      guardianEmail: lead.email,
      country: lead.country,
      course: lead.courseTrack,
      amountUSD: courseFee,
      billingMonth: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      status: 'Pending'
    });

    if (Array.isArray(window.FAMILY_SIBLINGS)) {
      window.FAMILY_SIBLINGS.push({
        id: `stu-${Date.now()}`,
        name: lead.studentName,
        age: 11,
        course: lead.courseTrack,
        tutor: lead.assignedTutor === 'Unassigned' ? 'Ustadha Fatima Zahra' : lead.assignedTutor,
        attendance: '100%',
        feeUSD: courseFee,
        invoiceNo: newInvoiceNo,
        completedParahs: 1,
        inProgressParah: 2,
        schedule: [
          {
            day: 'Mon, Wed & Fri',
            timePKT: '09:00 PM',
            timeGMT: '04:00 PM',
            timeEST: '11:00 AM',
            timeGST: '08:00 PM',
            topic: `${lead.courseTrack} — Regular Class`
          }
        ],
        diary: [
          {
            date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
            type: 'Trial Completed & Enrolled',
            portion: 'Tajweed & Makharij Placement',
            grade: 'Excellent',
            note: `Enrolled by Executive Admin from Trial Lead ${lead.id}`
          }
        ]
      });
    }

    saveAdminControlState();
    window.saveAcademyStateToStorage?.();
    broadcastFeeAndDiscountChangesEverywhere(false);
    window.renderStudentPortal?.();
    window.renderTeacherPortal?.();
    recordAdminAuditLog({
      category: 'student_registration',
      actionTitle: 'Trial Student Converted & Enrolled',
      targetEntity: `${newStuId} · ${lead.studentName}`,
      details: `Converted Trial Lead ${lead.id} into enrolled student (${lead.courseTrack}) · Invoice ${newInvoiceNo} ($${courseFee}/mo).`,
      status: 'Verified'
    });
    window.showToast(`${lead.studentName} enrolled as ${newStuId} & added to Student Portal!`, 'teal');
  };

  window.cycleGlobalShiftStatus = (shiftId: string) => {
    const order: GlobalShift['status'][] = ['Active Shift', 'Peak Demand', 'Standby'];
    const shift = ADMIN_CTRL.globalShifts.find((s) => s.id === shiftId);
    if (!shift) return;
    const next = order[(order.indexOf(shift.status) + 1) % order.length];
    shift.status = next;
    saveAdminControlState();
    renderAdminGlobalShiftsAndLeaves();
    recordAdminAuditLog({
      category: 'settings_shift',
      actionTitle: 'Regional Shift Status Updated',
      targetEntity: `${shift.id} · ${shift.timezone}`,
      details: `Updated shift status to "${next}" · Lead Coordinator: ${shift.leadCoordinator}.`,
      status: 'Completed'
    });
    window.showToast(`${shift.timezone} shift updated to ${next}.`, 'teal');
  };

  window.decideTeacherLeaveRequest = (index: number, decision: 'Approved' | 'Declined') => {
    if (!Array.isArray(window.TEACHER_LEAVES) || !window.TEACHER_LEAVES[index]) return;
    const leaveObj = window.TEACHER_LEAVES[index];
    leaveObj.status =
      decision === 'Approved' ? 'Approved • Substitute Assigned' : 'Declined by Admin';
    window.saveAcademyStateToStorage?.();
    window.renderTeacherPortal?.();
    renderAdminGlobalShiftsAndLeaves();
    updateAdminKpiCards();
    recordAdminAuditLog({
      category: 'leave_approval',
      actionTitle: `Teacher Leave Request ${decision}`,
      targetEntity: `${leaveObj.type} · ${leaveObj.date}`,
      details: `${decision} faculty leave request (${leaveObj.notes || 'Standard leave'}) · Status: ${leaveObj.status}.`,
      status: 'Reviewed'
    });
    window.showToast(`Teacher leave request marked as ${decision}.`, decision === 'Approved' ? 'teal' : 'amber');
  };

  window.toggleAdminInvoiceStatus = (invoiceNo: string) => {
    const inv = ADMIN_CTRL.invoices.find((i) => i.invoiceNo === invoiceNo);
    if (!inv) return;
    inv.status = inv.status === 'Paid' ? 'Pending' : 'Paid';
    saveAdminControlState();
    renderAdminInvoicesList();
    recordAdminAuditLog({
      category: 'fee_update',
      actionTitle: `Family Invoice Marked as ${inv.status}`,
      targetEntity: `${inv.invoiceNo} · ${inv.studentName}`,
      details: `Toggled invoice status to ${inv.status} ($${inv.amountUSD} · ${inv.course} · ${inv.billingMonth}).`,
      status: inv.status === 'Paid' ? 'Verified' : 'Completed'
    });
    window.showToast(`Invoice ${invoiceNo} marked as ${inv.status}.`, 'teal');
  };

  window.saveAdminGlobalSettings = () => {
    const ann = (document.getElementById('admin-announcement-input') as HTMLInputElement)?.value?.trim();
    const hotline = (document.getElementById('admin-whatsapp-hotline') as HTMLInputElement)?.value?.trim();

    if (ann) ADMIN_CTRL.announcement = ann;
    if (hotline) ADMIN_CTRL.whatsappHotline = hotline;

    saveAdminControlState();
    populateAdminSettingsInputs();
    void publishPublicAcademyConfigToFirestore();
    recordAdminAuditLog({
      category: 'settings_shift',
      actionTitle: 'Global Academy Settings Updated',
      targetEntity: 'Announcement & WhatsApp Hotline',
      details: `Updated global configuration · Hotline: ${ADMIN_CTRL.whatsappHotline}.`,
      status: 'Verified'
    });
    if (auth.currentUser) {
      void writeSecurityAuditLog({
        eventType: 'FEE_UPDATED',
        targetUid: auth.currentUser.uid,
        details: `Admin updated global announcement and hotline (${ADMIN_CTRL.whatsappHotline}).`,
      });
    }
    window.showToast('Global announcement banner & WhatsApp hotline updated!', 'teal');
  };

  // Audit Logs Interactive Window Handlers
  window.renderAdminAuditLogsTable = renderAdminAuditLogsTable;

  window.setAdminAuditCategoryFilter = (cat: 'all' | AdminAuditLogCategory) => {
    ADMIN_CTRL.auditCategoryFilter = cat;
    renderAdminAuditLogsTable();
  };

  window.openLogAdminAuditModal = () => {
    window.openModal(`
      <div class="p-6 space-y-4">
        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 class="text-base font-extrabold text-slate-900">Record Administrative Audit Log Entry</h3>
          <button onclick="closeModal()" class="w-8 h-8 rounded-xl bg-slate-100"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <form onsubmit="submitManualAdminAuditEntry(event)" class="space-y-3 text-xs">
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">Action Category</label>
              <select id="manual-audit-category" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-bold text-slate-800">
                <option value="student_registration">Student Registration</option>
                <option value="fee_update">Fee Updates</option>
                <option value="leave_approval">Leave Approvals</option>
                <option value="settings_shift">Settings & Shifts</option>
              </select>
            </div>
            <div>
              <label class="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">Verification Status</label>
              <select id="manual-audit-status" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-bold text-slate-800">
                <option value="Verified">Verified</option>
                <option value="Completed">Completed</option>
                <option value="Reviewed">Reviewed</option>
              </select>
            </div>
          </div>
          <div>
            <label class="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">Action Title</label>
            <input id="manual-audit-title" required type="text" placeholder="e.g. Sibling Scholarship Fee Adjustment" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-semibold" />
          </div>
          <div>
            <label class="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">Target Entity / Record ID</label>
            <input id="manual-audit-target" required type="text" placeholder="e.g. STU-418 · Zayd Al-Mansoor" class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-semibold" />
          </div>
          <div>
            <label class="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">Detailed Administrative Summary</label>
            <textarea id="manual-audit-summary" required rows="2" placeholder="Describe the administrative action for compliance transparency..." class="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-semibold"></textarea>
          </div>
          <button type="submit" class="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold">
            Append to Chronological Audit Ledger
          </button>
        </form>
      </div>
    `);
  };

  window.submitManualAdminAuditEntry = (e: Event) => {
    e.preventDefault();
    const category = ((document.getElementById('manual-audit-category') as HTMLSelectElement)?.value ||
      'student_registration') as AdminAuditLogCategory;
    const status = ((document.getElementById('manual-audit-status') as HTMLSelectElement)?.value ||
      'Verified') as AdminAuditLogEntry['status'];
    const actionTitle = (document.getElementById('manual-audit-title') as HTMLInputElement)?.value?.trim();
    const targetEntity = (document.getElementById('manual-audit-target') as HTMLInputElement)?.value?.trim();
    const details = (document.getElementById('manual-audit-summary') as HTMLTextAreaElement)?.value?.trim();
    if (!actionTitle || !targetEntity) return;

    recordAdminAuditLog({
      category,
      actionTitle,
      targetEntity,
      details: details || actionTitle,
      status
    });
    window.closeModal();
    window.showToast('Audit log entry recorded in the chronological ledger.', 'teal');
  };

  window.exportAdminAuditLogsCSV = () => {
    const csvContent = exportAdminAuditLogsToCsv(ADMIN_CTRL.auditLogs || []);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `noorly-admin-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    window.showToast(`Exported ${(ADMIN_CTRL.auditLogs || []).length} audit log entries to CSV.`, 'teal');
  };

  window.handleStudentDailyAttendanceCheckIn = (studentIdOrName?: string) => {
    const siblings = Array.isArray(window.FAMILY_SIBLINGS) ? window.FAMILY_SIBLINGS : [];
    const activeIdx = Number(window.APP_STATE?.activeSiblingIndex || 0);
    const activeStudent = siblings[activeIdx] || siblings[0];
    const targetKey = (studentIdOrName || activeStudent?.id || activeStudent?.name || '').trim();
    if (!targetKey) return;

    const result = performStudentDailyCheckIn({
      siblings,
      adminRecords: Array.isArray(window.ADMIN_RECORDS) ? window.ADMIN_RECORDS : [],
      studentIdOrName: targetKey,
      now: new Date(),
    });

    if (Array.isArray(window.FAMILY_SIBLINGS) && result.updatedSiblings.length > 0) {
      window.FAMILY_SIBLINGS.splice(0, window.FAMILY_SIBLINGS.length, ...result.updatedSiblings);
    }
    if (Array.isArray(window.ADMIN_RECORDS) && result.updatedAdminRecords.length > 0) {
      window.ADMIN_RECORDS.splice(0, window.ADMIN_RECORDS.length, ...result.updatedAdminRecords);
    }

    const stuName = result.checkedInStudent?.name || activeStudent?.name || 'Student';
    const stuCourse = result.checkedInStudent?.course || activeStudent?.course || 'Quran Track';
    const adminRefId = result.matchedAdminRecord?.id || 'STU-101';

    if (!result.matchedAdminRecord && Array.isArray(window.ADMIN_RECORDS)) {
      const newRecId = `STU-${Math.floor(400 + Math.random() * 500)}`;
      window.ADMIN_RECORDS.unshift({
        id: newRecId,
        name: stuName,
        role: 'Student',
        track: stuCourse,
        country: 'Global',
        amount: `$${getCourseBaseFeeUSD(stuCourse)}/mo`,
        attendanceStatus: 'Present',
        lastCheckInDate: result.checkInDate,
        lastCheckInTime: result.checkInTime,
      });
    }

    saveAdminControlState();
    window.saveAcademyStateToStorage?.();
    window.renderStudentPortal?.();
    window.renderTeacherPortal?.();
    window.refreshStudentQrAttendanceScanner?.();
    renderEnhancedAdminDirectory();

    recordAdminAuditLog({
      category: 'student_registration',
      actionTitle: 'Student Daily Attendance Check-In (Present)',
      targetEntity: `${adminRefId} · ${stuName}`,
      details: `${stuName} checked in for today's ${stuCourse} class at ${result.checkInTime} (${result.checkInDate}) · Admin record status set to Present.`,
      status: 'Verified',
    });

    window.showToast?.(
      `${stuName} checked in as Present for today (${result.checkInTime})! Status updated in Admin Student Records.`,
      'teal'
    );

    void persistStudentCheckInToFirestore({
      studentName: stuName,
      course: stuCourse,
      checkInDate: result.checkInDate,
      checkInTime: result.checkInTime,
      status: 'Present',
    });
  };

  window.syncStudentSelfReflectToFirestore = (params) => persistDiarySelfReflectToFirestore(params);
  window.submitVoiceHomeworkToFirestore = (params) => persistVoiceHomeworkToFirestore(params);
  window.submitTeacherLeaveRequestToFirestore = (params) =>
    persistTeacherLeaveRequestToFirestore(params);

  window.recordQrAttendanceAuditLog = (receipt) => {
    if (!receipt) return;
    if (Array.isArray(window.ADMIN_RECORDS)) {
      const exists = window.ADMIN_RECORDS.some(
        (r) =>
          (r.name || '').toLowerCase() === receipt.studentName.toLowerCase() ||
          (r.id || '').toLowerCase() === receipt.studentId.toLowerCase()
      );
      if (!exists) {
        window.ADMIN_RECORDS.unshift({
          id: `STU-${Math.floor(400 + Math.random() * 500)}`,
          name: receipt.studentName,
          role: 'Student',
          track: receipt.courseName,
          country: 'Global',
          amount: `$${getCourseBaseFeeUSD(receipt.courseName)}/mo`,
          attendanceStatus: 'Present',
          lastCheckInDate: receipt.checkInDate,
          lastCheckInTime: receipt.checkInTime,
        });
      }
    }
    saveAdminControlState();
    renderEnhancedAdminDirectory();
    recordAdminAuditLog({
      category: 'student_registration',
      actionTitle: 'QR Code Class Attendance Scan (Present)',
      targetEntity: `${receipt.sessionId} · ${receipt.studentName}`,
      details: `${receipt.studentName} scanned Instructor ${receipt.instructorName}'s QR code (${receipt.sessionId}) for ${receipt.courseName} at ${receipt.checkInTime} (${receipt.checkInDate}).`,
      status: 'Verified',
    });
  };

  async function publishPublicAcademyConfigToFirestore() {
    if (!auth.currentUser || !isServerVerifiedAdminSession()) return;
    try {
      const publicRef = doc(db, 'academy_public', 'config');
      await setDoc(publicRef, {
        announcement: (
          ADMIN_CTRL.announcement ||
          'Admissions Open Worldwide (UK, USA, Canada, Europe, Gulf & Pakistan) — 3-Day Free Trial!'
        ).slice(0, 500),
        whatsappHotline: (ADMIN_CTRL.whatsappHotline || '+44 20 7946 0921').slice(0, 40),
        feePricingJson: JSON.stringify(ADMIN_CTRL.feePricing).slice(0, 10000),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal if offline or unprivileged
    }
  }

  async function loadPublicAcademyConfigFromFirestore() {
    try {
      const snap = await getDoc(doc(db, 'academy_public', 'config'));
      if (!snap.exists()) return;
      const data = snap.data();
      if (typeof data?.announcement === 'string' && data.announcement.trim()) {
        ADMIN_CTRL.announcement = data.announcement.trim();
      }
      if (typeof data?.whatsappHotline === 'string' && data.whatsappHotline.trim()) {
        ADMIN_CTRL.whatsappHotline = data.whatsappHotline.trim();
      }
      if (typeof data?.feePricingJson === 'string') {
        try {
          const parsedFees = JSON.parse(data.feePricingJson);
          if (parsedFees && typeof parsedFees === 'object') {
            ADMIN_CTRL.feePricing = {
              discountPercent: Math.max(0, Math.min(90, Number(parsedFees.discountPercent) || 0)),
              planBaseUSD: {
                ...DEFAULT_FEE_PRICING.planBaseUSD,
                ...(parsedFees.planBaseUSD || {}),
              },
              courseFeeUSD: {
                ...DEFAULT_FEE_PRICING.courseFeeUSD,
                ...(parsedFees.courseFeeUSD || {}),
              },
            };
          }
        } catch {
          // Ignore malformed public fee JSON
        }
      }
      saveAdminControlState();
      populateAdminSettingsInputs();
      broadcastFeeAndDiscountChangesEverywhere(false);
    } catch {
      // Ignore if offline or document not yet published
    }
  }

  async function syncCloudTrialLeadsForAdmin() {
    try {
      const leadsSnap = await getDocs(collection(db, 'trial_leads'));
      if (leadsSnap.empty) return;
      const existingIds = new Set(ADMIN_CTRL.trialLeads.map((l) => l.id));
      let addedCount = 0;

      leadsSnap.forEach((docSnap) => {
        const d = docSnap.data();
        const leadId = docSnap.id;
        if (existingIds.has(leadId)) return;

        ADMIN_CTRL.trialLeads.unshift({
          id: leadId,
          studentName: String(d.studentName || d.name || 'Trial Applicant'),
          phone: String(d.phone || 'Provided on Portal'),
          email: String(d.email || 'family@example.com'),
          country: String(d.country || 'Global'),
          courseTrack: String(d.courseTrack || d.course || '16-Line Tajweed-ul-Quran'),
          tutorPref: String(d.tutorPref || 'Any Available Senior Tutor'),
          preferredSlot: String(d.preferredSlot || 'Flexible Schedule'),
          assignedTutor: String(d.assignedTutor || 'Unassigned'),
          status:
            d.status === 'Enrolled' || d.status === 'Tutor Assigned'
              ? d.status
              : 'Pending Assignment',
          createdAt: typeof d.createdAt === 'string' ? d.createdAt : new Date().toISOString().slice(0, 10),
        });
        existingIds.add(leadId);
        addedCount += 1;
      });

      if (addedCount > 0) {
        saveAdminControlState();
        renderAdminTrialsList();
      }
    } catch {
      // Ignore if offline or permissions pending
    }
  }

  window.syncAcademyStateToFirestore = async (silent = false) => {
    const syncText = document.getElementById('cloud-sync-text');
    const badge = document.getElementById('admin-cloud-badge');
    try {
      if (syncText) syncText.textContent = 'Syncing Cloud...';
      if (!auth.currentUser || !isServerVerifiedAdminSession()) {
        saveAdminControlState();
        window.saveAcademyStateToStorage?.();
        if (syncText) syncText.textContent = 'Local + Cloud Ready';
        if (!silent) {
          window.showToast('Saved locally. Sign in as a verified Administrator to sync to Cloud Firestore.', 'teal');
        }
        return;
      }

      const rawSnapshot = {
        lang: window.APP_STATE?.lang || 'en',
        bookmarks: window.APP_STATE?.bookmarks || [],
        siblings: window.FAMILY_SIBLINGS || [],
        records: window.ADMIN_RECORDS || [],
        leaves: window.TEACHER_LEAVES || [],
        feePricing: ADMIN_CTRL.feePricing,
        trialLeads: ADMIN_CTRL.trialLeads,
        globalShifts: ADMIN_CTRL.globalShifts,
        invoices: ADMIN_CTRL.invoices,
        auditLogs: ADMIN_CTRL.auditLogs,
        announcement: ADMIN_CTRL.announcement,
        whatsappHotline: ADMIN_CTRL.whatsappHotline
      };

      const payloadJson = JSON.stringify(rawSnapshot).slice(0, 495000);
      const globalRef = doc(db, 'academy_state', 'global');
      const existingSnap = await getDoc(globalRef);

      if (!existingSnap.exists()) {
        await setDoc(globalRef, {
          ownerId: auth.currentUser.uid,
          payloadJson,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      } else {
        await updateDoc(globalRef, {
          payloadJson,
          updatedAt: serverTimestamp()
        });
      }

      await publishPublicAcademyConfigToFirestore();

      if (syncText) syncText.textContent = 'Cloud Synced';
      if (badge) badge.textContent = 'Firestore Synced';
      if (!silent) {
        window.showToast('Entire Academy Directory, Fees & Portals synced to Firebase Cloud Firestore!', 'teal');
      }
    } catch (error) {
      if (syncText) syncText.textContent = 'Local Saved';
      try {
        handleFirestoreError(error, OperationType.WRITE, 'academy_state/global');
      } catch {
        if (!silent) {
          window.showToast('Saved locally. Sign in with authorized Admin account for cloud write.', 'amber');
        }
      }
    }
  };

  // Load public configuration for all visitors & sync full admin state only for verified admins
  testConnection();
  void loadPublicAcademyConfigFromFirestore();
  onAuthStateChanged(auth, async (user) => {
    const syncText = document.getElementById('cloud-sync-text');
    if (user && user.emailVerified) {
      if (syncText) syncText.textContent = 'Cloud Connected';
      let resolvedRole: AcademyRole = 'student';
      try {
        const userSnap = await getDoc(doc(db, 'users', user.uid));
        if (userSnap.exists()) {
          const profileData = userSnap.data();
          if (profileData?.role && ['student', 'teacher', 'admin'].includes(profileData.role)) {
            resolvedRole = profileData.role as AcademyRole;
          }
        }
      } catch {
        // Ignore if user doc not created yet
      }

      const isAdminUser = isServerVerifiedAdminSession() || resolvedRole === 'admin';
      if (isAdminUser) {
        resolvedRole = 'admin';
      }

      applyAdminLockUI();
      updateFirebaseAuthBannerUI(user, resolvedRole);

      if (!isAdminUser) {
        return;
      }

      try {
        const snap = await getDoc(doc(db, 'academy_state', 'global'));
        if (snap.exists()) {
          const data = snap.data();
          if (typeof data.payloadJson === 'string') {
            const parsed = JSON.parse(data.payloadJson);
            if (Array.isArray(parsed.records) && parsed.records.length > 0) {
              window.ADMIN_RECORDS = parsed.records;
            }
            if (Array.isArray(parsed.siblings) && parsed.siblings.length > 0 && Array.isArray(window.FAMILY_SIBLINGS)) {
              window.FAMILY_SIBLINGS.splice(0, window.FAMILY_SIBLINGS.length, ...parsed.siblings);
            }
            if (Array.isArray(parsed.leaves) && parsed.leaves.length > 0 && Array.isArray(window.TEACHER_LEAVES)) {
              window.TEACHER_LEAVES.splice(0, window.TEACHER_LEAVES.length, ...parsed.leaves);
            }
            if (Array.isArray(parsed.trialLeads) && parsed.trialLeads.length > 0) {
              ADMIN_CTRL.trialLeads = parsed.trialLeads;
            }
            if (Array.isArray(parsed.globalShifts) && parsed.globalShifts.length > 0) {
              ADMIN_CTRL.globalShifts = parsed.globalShifts;
            }
            if (Array.isArray(parsed.invoices) && parsed.invoices.length > 0) {
              ADMIN_CTRL.invoices = parsed.invoices;
            }
            if (Array.isArray(parsed.auditLogs) && parsed.auditLogs.length > 0) {
              ADMIN_CTRL.auditLogs = parsed.auditLogs;
            }
            if (parsed.feePricing) {
              ADMIN_CTRL.feePricing = {
                ...DEFAULT_FEE_PRICING,
                ...parsed.feePricing
              };
            }
            if (parsed.announcement) {
              ADMIN_CTRL.announcement = parsed.announcement;
            }
            if (parsed.whatsappHotline) {
              ADMIN_CTRL.whatsappHotline = parsed.whatsappHotline;
            }
            saveAdminControlState();
            window.saveAcademyStateToStorage?.();
            broadcastFeeAndDiscountChangesEverywhere(false);
            window.renderStudentPortal?.();
            window.renderTeacherPortal?.();
            renderAllAdminControlViews();
          }
        }
      } catch {
        // Ignore initial read if document doesn't exist yet or user lacks admin claims
      }

      await syncCloudTrialLeadsForAdmin();
    } else {
      if (syncText) syncText.textContent = 'Cloud Ready';
      applyAdminLockUI();
      updateFirebaseAuthBannerUI(null, 'student');
    }
  });

  applyAdminLockUI();
  broadcastFeeAndDiscountChangesEverywhere(false);
  renderAllAdminControlViews();
}