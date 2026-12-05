import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {
  ACADEMY_SUPPORT_CONTACTS,
  HelpAudience,
  HelpCategory,
  SupportTicketItem,
  buildEmailSupportUrl,
  buildWhatsAppSupportUrl,
  createSupportTicketRecord,
  filterHelpFaqs,
  findInstantAnswerForQuestion,
  checkRestrictedPersonalOrAdminQuery,
} from '../utils/helpSupportEngine';
import {
  getRbacSnapshot,
  subscribeRbacAuth,
  RbacAuthSnapshot,
} from '../services/rbacAuthService';

const TICKETS_STORAGE_KEY = 'noorly_help_support_tickets_v1';

function loadStoredTickets(): SupportTicketItem[] {
  try {
    const raw = localStorage.getItem(TICKETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveStoredTickets(tickets: SupportTicketItem[]): void {
  try {
    localStorage.setItem(TICKETS_STORAGE_KEY, JSON.stringify(tickets.slice(0, 20)));
  } catch {
    // ignore storage errors
  }
}

interface InlinePortalHelpBannerProps {
  mode: 'STUDENT' | 'TEACHER' | 'HOME' | 'STUDIO' | 'WORSHIP';
  onOpenModal: (audience: HelpAudience, category?: HelpCategory, prefillTopic?: string) => void;
  userName?: string;
}

const InlinePortalHelpBanner: React.FC<InlinePortalHelpBannerProps> = ({
  mode,
  onOpenModal,
  userName,
}) => {
  const [copiedField, setCopiedField] = useState<'WA' | 'EMAIL' | null>(null);

  const handleCopy = (type: 'WA' | 'EMAIL', value: string) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(value).catch(() => {});
    }
    setCopiedField(type);
    setTimeout(() => setCopiedField(null), 2200);
  };

  const roleLabel =
    mode === 'TEACHER' ? 'TEACHER' : mode === 'STUDENT' ? 'STUDENT' : 'STUDENT_OR_TEACHER';

  const defaultTopic =
    mode === 'TEACHER'
      ? 'Teacher Classes, Attendance & Payroll Help'
      : mode === 'STUDENT'
      ? 'Student Tuition Fees & Live Classes Help'
      : 'Questions About Fees, Classes & Admission';

  const waUrl = buildWhatsAppSupportUrl({
    role: roleLabel,
    userName,
    topic: defaultTopic,
  });

  const emailUrl = buildEmailSupportUrl({
    role: roleLabel,
    userName,
    topic: defaultTopic,
  });

  if (mode === 'STUDIO' || mode === 'WORSHIP') {
    return (
      <section
        data-testid={`inline-help-banner-${mode.toLowerCase()}`}
        aria-label="Student and Teacher Help & Support Bar"
        className={`${
          mode === 'WORSHIP'
            ? 'hidden'
            : 'flex flex-col lg:flex-row lg:items-center justify-between'
        } rounded-3xl bg-gradient-to-r from-teal-900 via-slate-900 to-teal-950 text-white p-4 sm:p-5 border border-teal-700/50 shadow-md gap-4`}
      >
        <div className="flex items-start sm:items-center gap-3.5">
          <span className="w-11 h-11 rounded-2xl bg-teal-500/20 border border-teal-400/40 text-teal-300 flex items-center justify-center shrink-0 text-lg">
            <i className="fa-solid fa-headset"></i>
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-teal-500/20 text-teal-200 border border-teal-400/30">
                24/7 Student &amp; Teacher Help Desk
              </span>
              <span className="text-xs text-slate-300 font-semibold">
                Questions about Fees, Classes, Schedules, or Audio/Video?
              </span>
            </div>
            <p className="text-sm sm:text-base font-extrabold text-white mt-0.5">
              WhatsApp:{' '}
              <span className="text-emerald-300 font-mono">
                {ACADEMY_SUPPORT_CONTACTS.whatsappDisplay}
              </span>{' '}
              <span className="text-slate-400 mx-1.5">|</span> Email:{' '}
              <span className="text-amber-300 font-mono">{ACADEMY_SUPPORT_CONTACTS.email}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm transition"
          >
            <i className="fa-brands fa-whatsapp text-sm"></i>
            <span>WhatsApp {ACADEMY_SUPPORT_CONTACTS.whatsappDisplay}</span>
          </a>
          <a
            href={emailUrl}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <i className="fa-solid fa-envelope text-amber-300"></i>
            <span>{ACADEMY_SUPPORT_CONTACTS.email}</span>
          </a>
          <button
            type="button"
            onClick={() => onOpenModal('ALL', 'ALL')}
            className="px-3.5 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 transition"
          >
            <i className="fa-solid fa-circle-question"></i>
            <span>Open Help Center</span>
          </button>
        </div>
      </section>
    );
  }

  const isTeacher = mode === 'TEACHER';
  const isStudent = mode === 'STUDENT';

  return (
    <section
      data-testid={`inline-help-section-${mode.toLowerCase()}`}
      aria-label={
        isTeacher
          ? 'Teacher Help & Support Section'
          : isStudent
          ? 'Student Help & Support Section'
          : 'Academy Student & Teacher Help & Support Section'
      }
      className={`${
        mode === 'HOME' ? 'hidden ' : ''
      }bg-white rounded-3xl border border-teal-200/90 shadow-soft overflow-hidden`}
    >
      {/* Top Banner Header */}
      <div
        className={`${
          mode === 'HOME' || mode === 'STUDENT' ? 'hidden' : 'flex'
        } bg-gradient-to-r from-slate-900 via-teal-950 to-slate-900 px-5 sm:px-7 py-5 text-white flex-col lg:flex-row lg:items-center justify-between gap-4`}
      >
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/20 border border-teal-400/30 text-teal-200 text-[11px] font-extrabold uppercase tracking-wider">
            <i className="fa-solid fa-life-ring"></i>
            <span>
              {isTeacher
                ? 'Teacher & Faculty Support Desk'
                : isStudent
                ? 'Student & Parent Help Desk'
                : '24/7 Student & Teacher Help Center'}
            </span>
          </div>
          <div
            role="heading"
            aria-level={3}
            className="text-lg sm:text-xl font-extrabold text-white"
          >
            {isTeacher
              ? 'Need Help With Classes, Attendance, Substitute Duty, or Monthly Payroll?'
              : isStudent
              ? 'Need Help With Tuition Fees, Unlocking Classes, Schedules, or Course Material?'
              : 'Any Questions or Help Needed for Contact Details, Tuition Fees, or Live Classes?'}
          </div>
          <p className="text-xs sm:text-sm text-slate-300">
            Direct support for all Students and Teachers — reach our official Help Desk anytime via
            WhatsApp or Email.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              onOpenModal(
                isTeacher ? 'TEACHER' : isStudent ? 'STUDENT' : 'ALL',
                isStudent ? 'FEES' : isTeacher ? 'CLASSES' : 'ALL'
              )
            }
            className="px-4 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs shadow-md flex items-center gap-2 transition"
          >
            <i className="fa-solid fa-comments"></i>
            <span>Ask a Question / Open Help Center</span>
          </button>
        </div>
      </div>

      {/* Contact Cards + Quick Topic Pills */}
      <div className={`${mode === 'HOME' ? 'hidden ' : ''}p-5 sm:p-7 space-y-5`}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Direct WhatsApp Card */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <span className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center text-xl shadow-sm shrink-0">
                <i className="fa-brands fa-whatsapp"></i>
              </span>
              <div>
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
                  Official WhatsApp Support (Fees &amp; Classes)
                </span>
                <div className="text-lg sm:text-xl font-extrabold text-slate-900 font-mono mt-0.5">
                  {ACADEMY_SUPPORT_CONTACTS.whatsappDisplay}
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  Instant help for fee receipts, class links, schedule changes &amp; teacher support
                </p>
              </div>
            </div>
            <div className="flex sm:flex-col gap-2 shrink-0">
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid={`whatsapp-direct-link-${mode.toLowerCase()}`}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-xs transition"
              >
                <i className="fa-brands fa-whatsapp"></i>
                <span>Chat on WhatsApp</span>
              </a>
              <button
                type="button"
                onClick={() => handleCopy('WA', ACADEMY_SUPPORT_CONTACTS.whatsappDisplay)}
                className="px-3 py-1.5 rounded-xl bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-bold flex items-center justify-center gap-1.5 transition"
              >
                <i className={copiedField === 'WA' ? 'fa-solid fa-check' : 'fa-regular fa-copy'}></i>
                <span>{copiedField === 'WA' ? 'Copied Number!' : 'Copy Number'}</span>
              </button>
            </div>
          </div>

          {/* Direct Email Card */}
          <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <span className="w-12 h-12 rounded-2xl bg-sky-600 text-white flex items-center justify-center text-lg shadow-sm shrink-0">
                <i className="fa-solid fa-envelope-open-text"></i>
              </span>
              <div>
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-sky-800">
                  Official Email Help Desk
                </span>
                <div className="text-base sm:text-lg font-extrabold text-slate-900 font-mono mt-0.5 break-all">
                  {ACADEMY_SUPPORT_CONTACTS.email}
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  Send fee invoices, admission queries, salary questions, or official documents
                </p>
              </div>
            </div>
            <div className="flex sm:flex-col gap-2 shrink-0">
              <a
                href={emailUrl}
                data-testid={`email-direct-link-${mode.toLowerCase()}`}
                className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-xs transition"
              >
                <i className="fa-solid fa-paper-plane"></i>
                <span>Send Email</span>
              </a>
              <button
                type="button"
                onClick={() => handleCopy('EMAIL', ACADEMY_SUPPORT_CONTACTS.email)}
                className="px-3 py-1.5 rounded-xl bg-white hover:bg-sky-100 text-sky-800 border border-sky-200 text-[11px] font-bold flex items-center justify-center gap-1.5 transition"
              >
                <i
                  className={copiedField === 'EMAIL' ? 'fa-solid fa-check' : 'fa-regular fa-copy'}
                ></i>
                <span>{copiedField === 'EMAIL' ? 'Copied Email!' : 'Copy Email'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Quick Topic Buttons tailored for Students & Teachers */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-extrabold text-slate-600 flex items-center gap-1.5">
            <i className="fa-solid fa-bolt text-amber-500"></i>
            <span>Quick Help Topics for Students &amp; Teachers:</span>
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onOpenModal(
                  isTeacher ? 'TEACHER' : 'STUDENT',
                  'FEES',
                  'Fee Payment, Slip Verification & Account Unlock'
                )
              }
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-700 border border-slate-200/80 text-xs font-bold transition flex items-center gap-1.5"
            >
              <i className="fa-solid fa-file-invoice-dollar text-teal-600"></i>
              <span>Fees &amp; Payment Help</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenModal(
                  isTeacher ? 'TEACHER' : 'STUDENT',
                  'CLASSES',
                  'Joining Live Classes & Classroom Access'
                )
              }
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-700 border border-slate-200/80 text-xs font-bold transition flex items-center gap-1.5"
            >
              <i className="fa-solid fa-video text-teal-600"></i>
              <span>Live Classes Help</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenModal(
                  isTeacher ? 'TEACHER' : 'STUDENT',
                  'SCHEDULE',
                  'Class Timing Reschedule & Leave Request'
                )
              }
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-700 border border-slate-200/80 text-xs font-bold transition flex items-center gap-1.5"
            >
              <i className="fa-solid fa-calendar-check text-teal-600"></i>
              <span>Schedule &amp; Timing Help</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenModal(
                  'TEACHER',
                  'PAYROLL',
                  'Teacher Attendance, Substitute Classes & Monthly Salary'
                )
              }
              className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-teal-50 text-slate-700 hover:text-teal-700 border border-slate-200/80 text-xs font-bold transition flex items-center gap-1.5"
            >
              <i className="fa-solid fa-chalkboard-user text-teal-600"></i>
              <span>Teacher &amp; Payroll Help</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};

const StudentTeacherHelpCenterApp: React.FC = () => {
  const [rbacSnap, setRbacSnap] = useState<RbacAuthSnapshot>(() => getRbacSnapshot());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isQuickQnaOpen, setIsQuickQnaOpen] = useState(false);
  const [isBtnHovered, setIsBtnHovered] = useState(false);
  const [quickQuestionQuery, setQuickQuestionQuery] = useState('');
  const [expandedQuickFaqId, setExpandedQuickFaqId] = useState<string | null>('faq-student-fees-1');
  const [aiChatHistory, setAiChatHistory] = useState<
    Array<{ id: string; question: string; answer: string; blocked: boolean }>
  >([]);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [audience, setAudience] = useState<HelpAudience>('ALL');
  const [category, setCategory] = useState<HelpCategory>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const handleAskAcademyAi = async (customQuery?: string) => {
    const questionText = (customQuery ?? quickQuestionQuery).trim();
    if (!questionText) return;
    if (customQuery !== undefined) {
      setQuickQuestionQuery(customQuery);
    }
    setAiError(null);

    // Client-side pre-check for personal or Admin secrets
    const localGuard = checkRestrictedPersonalOrAdminQuery(questionText);
    if (localGuard.blocked) {
      setAiChatHistory((prev) => [
        {
          id: `ai-${Date.now()}`,
          question: questionText,
          answer: localGuard.refusalMessage,
          blocked: true,
        },
        ...prev,
      ]);
      return;
    }

    setIsAiLoading(true);
    try {
      const historyPayload = aiChatHistory
        .slice(0, 3)
        .reverse()
        .flatMap((turn) => [
          { role: 'user', text: turn.question },
          { role: 'assistant', text: turn.answer },
        ]);

      const response = await fetch('/api/help-ai-ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: questionText,
          history: historyPayload,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setAiError(data?.error || 'Could not fetch AI response.');
        return;
      }

      setAiChatHistory((prev) => [
        {
          id: `ai-${Date.now()}`,
          question: questionText,
          answer: String(data.answer || ''),
          blocked: Boolean(data.blockedByPrivacyGuard),
        },
        ...prev,
      ]);
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : 'Network error calling AI Help Assistant.');
    } finally {
      setIsAiLoading(false);
    }
  };

  // Support Inquiry Form State
  const [senderName, setSenderName] = useState('');
  const [senderRole, setSenderRole] = useState<'STUDENT' | 'TEACHER'>('STUDENT');
  const [senderContact, setSenderContact] = useState('');
  const [inquiryCategory, setInquiryCategory] =
    useState<Exclude<HelpCategory, 'ALL'>>('FEES');
  const [inquiryMessage, setInquiryMessage] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [tickets, setTickets] = useState<SupportTicketItem[]>(() => loadStoredTickets());
  const [copiedBanner, setCopiedBanner] = useState<string | null>(null);

  // Portal container references across the DOM
  const [portalContainers, setPortalContainers] = useState<{
    homeHost: HTMLElement | null;
    studentHost: HTMLElement | null;
    teacherHost: HTMLElement | null;
    studioHost: HTMLElement | null;
    worshipHost: HTMLElement | null;
  }>({
    homeHost: null,
    studentHost: null,
    teacherHost: null,
    studioHost: null,
    worshipHost: null,
  });

  useEffect(() => {
    const unsubscribe = subscribeRbacAuth((snap) => {
      setRbacSnap(snap);
      if (snap.currentUser) {
        setSenderName(snap.currentUser.displayName);
        if (snap.role === 'TEACHER') {
          setSenderRole('TEACHER');
        } else if (snap.role === 'STUDENT') {
          setSenderRole('STUDENT');
        }
      }
    });
    return unsubscribe;
  }, []);

  const openHelpModal = (
    targetAudience: HelpAudience = 'ALL',
    targetCategory: HelpCategory = 'ALL',
    prefillTopic?: string
  ) => {
    setAudience(targetAudience);
    setCategory(targetCategory);
    if (targetAudience === 'TEACHER') {
      setSenderRole('TEACHER');
    } else if (targetAudience === 'STUDENT') {
      setSenderRole('STUDENT');
    }
    if (targetCategory !== 'ALL') {
      setInquiryCategory(targetCategory);
    }
    if (prefillTopic) {
      setInquiryMessage(`Assalamu Alaikum, I need help regarding: ${prefillTopic}.`);
    }
    setFormError(null);
    setFormSuccess(null);
    setIsModalOpen(true);
  };

  useEffect(() => {
    const win = window as unknown as {
      openAcademyHelpModal?: (
        audience?: HelpAudience,
        category?: HelpCategory,
        prefillTopic?: string
      ) => void;
    };
    win.openAcademyHelpModal = openHelpModal;

    const ensureMountHosts = () => {
      const ensureSectionHost = (parentId: string, hostId: string): HTMLElement | null => {
        const parent = document.getElementById(parentId);
        if (!parent) return null;
        let host = document.getElementById(hostId);
        if (!host) {
          host = document.createElement('div');
          host.id = hostId;
          parent.appendChild(host);
        }
        return host;
      };

      // Keep Top Header Help button hidden per Focus Mode selection
      const existingHeaderHelpBtn = document.getElementById('header-help-support-btn');
      if (existingHeaderHelpBtn) {
        existingHeaderHelpBtn.classList.add('hidden');
      }

      // Inject Sidebar Help Card if not present
      const sidebarNavParent = document.getElementById('sidebar-nav')?.parentElement?.parentElement;
      if (sidebarNavParent && !document.getElementById('sidebar-help-support-card')) {
        const card = document.createElement('div');
        card.id = 'sidebar-help-support-card';
        card.setAttribute('data-testid', 'sidebar-help-support-card');
        card.className =
          'p-3.5 rounded-2xl bg-gradient-to-br from-emerald-50 via-teal-50/70 to-sky-50 border border-emerald-200/80 space-y-2';
        card.innerHTML = `
          <div class="flex items-center justify-between">
            <span class="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
              <i class="fa-solid fa-headset text-emerald-600"></i>
              <span>Help &amp; Support</span>
            </span>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white">24/7</span>
          </div>
          <p class="text-[11px] text-slate-600 leading-snug">
            Students &amp; Teachers help for <strong>Fees</strong>, <strong>Classes</strong> &amp; <strong>Contact</strong>:
          </p>
          <div class="space-y-1 text-[11px] font-bold">
            <a href="https://wa.me/${ACADEMY_SUPPORT_CONTACTS.whatsappDigits}" target="_blank" rel="noopener noreferrer" class="flex items-center gap-1.5 text-emerald-800 hover:underline font-mono">
              <i class="fa-brands fa-whatsapp text-emerald-600"></i>
              <span>${ACADEMY_SUPPORT_CONTACTS.whatsappDisplay}</span>
            </a>
            <a href="mailto:${ACADEMY_SUPPORT_CONTACTS.email}" class="flex items-center gap-1.5 text-sky-800 hover:underline font-mono break-all">
              <i class="fa-solid fa-envelope text-sky-600"></i>
              <span>${ACADEMY_SUPPORT_CONTACTS.email}</span>
            </a>
          </div>
          <button type="button" id="sidebar-open-help-modal-btn" class="w-full py-1.5 px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition shadow-2xs">
            <i class="fa-solid fa-circle-question"></i>
            <span>Open Help Section</span>
          </button>
        `;
        sidebarNavParent.appendChild(card);
        const triggerBtn = document.getElementById('sidebar-open-help-modal-btn');
        triggerBtn?.addEventListener('click', () => openHelpModal('ALL', 'ALL'));
      }

      setPortalContainers({
        homeHost: ensureSectionHost('tab-home', 'home-student-teacher-help-host'),
        studentHost: ensureSectionHost('portal-view-student', 'student-portal-help-host'),
        teacherHost: ensureSectionHost('portal-view-teacher', 'teacher-portal-help-host'),
        studioHost: ensureSectionHost('tab-studio', 'studio-classroom-help-host'),
        worshipHost: ensureSectionHost('tab-worship', 'worship-hub-help-host'),
      });
    };

    ensureMountHosts();
    const intervalId = window.setInterval(ensureMountHosts, 1200);
    return () => window.clearInterval(intervalId);
  }, [rbacSnap.role]);

  const filteredFaqs = filterHelpFaqs(audience, category, searchQuery);

  const handleCopyText = (label: string, value: string) => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(value).catch(() => {});
    }
    setCopiedBanner(`${label} (${value}) copied to clipboard!`);
    setTimeout(() => setCopiedBanner(null), 2500);
  };

  const handleCreateSupportRequest = (channel: 'WHATSAPP' | 'EMAIL') => {
    setFormError(null);
    setFormSuccess(null);

    const validation = createSupportTicketRecord({
      role: senderRole,
      userName: senderName,
      contactValue: senderContact,
      category: inquiryCategory,
      message: inquiryMessage,
      channel,
    });

    if (!validation.ok) {
      setFormError(validation.error);
      return;
    }

    const updated = [validation.ticket, ...tickets];
    setTickets(updated);
    saveStoredTickets(updated);
    setFormSuccess(
      `Help request ${validation.ticket.ticketId} logged! You can also click the ${
        channel === 'WHATSAPP' ? 'WhatsApp (+923056621321)' : 'Email (mnc.sahjavi@yahoo.com)'
      } direct link below to send immediately.`
    );
  };

  const currentUserName = rbacSnap.currentUser?.displayName || senderName || 'Academy Member';
  const liveWhatsAppUrl = buildWhatsAppSupportUrl({
    role: senderRole,
    userName: currentUserName,
    topic: `${inquiryCategory} Help Request`,
    customMessage: inquiryMessage,
  });
  const liveEmailUrl = buildEmailSupportUrl({
    role: senderRole,
    userName: currentUserName,
    topic: `${inquiryCategory} Help Request`,
    customMessage: inquiryMessage,
  });

  return (
    <>
      {/* 1. Home & Courses Inline Help Section */}
      {portalContainers.homeHost &&
        createPortal(
          <InlinePortalHelpBanner
            mode="HOME"
            onOpenModal={openHelpModal}
            userName={rbacSnap.currentUser?.displayName}
          />,
          portalContainers.homeHost
        )}

      {/* 2. Student Portal Inline Help Section */}
      {portalContainers.studentHost &&
        createPortal(
          <InlinePortalHelpBanner
            mode="STUDENT"
            onOpenModal={openHelpModal}
            userName={rbacSnap.currentUser?.displayName}
          />,
          portalContainers.studentHost
        )}

      {/* 3. Teacher Portal Inline Help Section */}
      {portalContainers.teacherHost &&
        createPortal(
          <InlinePortalHelpBanner
            mode="TEACHER"
            onOpenModal={openHelpModal}
            userName={rbacSnap.currentUser?.displayName}
          />,
          portalContainers.teacherHost
        )}

      {/* 4. Live Classroom Inline Help Bar */}
      {portalContainers.studioHost &&
        createPortal(
          <InlinePortalHelpBanner
            mode="STUDIO"
            onOpenModal={openHelpModal}
            userName={rbacSnap.currentUser?.displayName}
          />,
          portalContainers.studioHost
        )}

      {/* 5. Worship Hub Inline Help Bar */}
      {portalContainers.worshipHost &&
        createPortal(
          <InlinePortalHelpBanner
            mode="WORSHIP"
            onOpenModal={openHelpModal}
            userName={rbacSnap.currentUser?.displayName}
          />,
          portalContainers.worshipHost
        )}

      {/* 6. Persistent Floating Help & Support Button (Compact when idle, Expands on hover/use, No WhatsApp number shown on button, with Sawal Jawab & Question Search inside) */}
      <div className="fixed bottom-20 lg:bottom-5 right-4 z-40 flex flex-col items-end gap-2.5">
        <button
          type="button"
          data-testid="floating-help-support-btn"
          aria-label="Help & Support"
          aria-expanded={isQuickQnaOpen}
          onMouseEnter={() => setIsBtnHovered(true)}
          onMouseLeave={() => setIsBtnHovered(false)}
          onFocus={() => setIsBtnHovered(true)}
          onBlur={() => setIsBtnHovered(false)}
          onClick={() => setIsQuickQnaOpen((prev) => !prev)}
          className={`group rounded-full bg-gradient-to-r from-emerald-600 via-teal-600 to-sky-600 hover:from-emerald-500 hover:to-teal-500 text-white font-extrabold text-xs shadow-lg shadow-teal-900/25 border border-white/25 flex items-center justify-center transition-all duration-300 overflow-hidden ${
            isQuickQnaOpen || isBtnHovered || isModalOpen
              ? 'px-4 py-2.5 gap-2.5 min-w-[152px]'
              : 'w-11 h-11 p-0 gap-0'
          }`}
        >
          <span className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center text-sm shrink-0">
            <i className={isQuickQnaOpen ? 'fa-solid fa-xmark' : 'fa-solid fa-headset'}></i>
          </span>
          <span
            data-testid="floating-help-btn-label"
            className={`whitespace-nowrap text-xs font-extrabold tracking-wide transition-all duration-300 ${
              isQuickQnaOpen || isBtnHovered || isModalOpen
                ? 'max-w-[140px] opacity-100'
                : 'max-w-0 opacity-0 overflow-hidden'
            }`}
          >
            Help &amp; Support
          </span>
        </button>

        {isQuickQnaOpen && (() => {
          const instantResult = findInstantAnswerForQuestion(quickQuestionQuery);
          return (
            <div
              data-testid="floating-help-qna-widget"
              role="region"
              aria-label="Help & Support Sawal Jawab and Question Search"
              className="w-[340px] sm:w-[385px] max-h-[76vh] bg-white rounded-3xl border border-slate-200/90 shadow-2xl overflow-hidden flex flex-col order-first"
            >
              {/* Widget Header */}
              <div className="bg-gradient-to-r from-slate-900 via-teal-950 to-slate-900 px-4 py-3.5 text-white flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-xl bg-teal-500/20 border border-teal-400/30 text-teal-300 flex items-center justify-center text-sm">
                    <i className="fa-solid fa-wand-magic-sparkles"></i>
                  </span>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-extrabold text-white leading-tight">
                        Help &amp; Support
                      </span>
                      <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-300 border border-emerald-400/30">
                        AI Powered
                      </span>
                    </div>
                    <div className="text-[11px] text-teal-200 font-semibold">
                      Ask Anything About App (Personal/Admin Protected)
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Minimize Help & Support"
                  data-testid="close-floating-qna-btn"
                  onClick={() => setIsQuickQnaOpen(false)}
                  className="w-7 h-7 rounded-lg bg-white/10 hover:bg-rose-600 text-white flex items-center justify-center text-xs transition"
                >
                  <i className="fa-solid fa-minus"></i>
                </button>
              </div>

              {/* Search / Ask AI Any Question Input Bar */}
              <div className="p-3.5 bg-slate-50 border-b border-slate-200/80 space-y-2 shrink-0">
                <label
                  htmlFor="floating-qna-search-input"
                  className="block text-[11px] font-extrabold text-slate-700"
                >
                  <i className="fa-solid fa-wand-magic-sparkles text-teal-600 mr-1.5"></i>
                  Ask AI Any Question About This App (Sawal likhen):
                </label>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleAskAcademyAi();
                  }}
                  className="relative flex items-center gap-1.5"
                >
                  <input
                    id="floating-qna-search-input"
                    data-testid="floating-qna-search-input"
                    type="text"
                    value={quickQuestionQuery}
                    onChange={(e) => setQuickQuestionQuery(e.target.value)}
                    placeholder="Ask anything: fees, courses, quran, classes..."
                    className="flex-1 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                  <button
                    type="submit"
                    data-testid="floating-ask-ai-btn"
                    disabled={isAiLoading}
                    className="px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-xs font-extrabold flex items-center gap-1 shadow-2xs transition shrink-0"
                  >
                    <i
                      className={
                        isAiLoading
                          ? 'fa-solid fa-spinner fa-spin'
                          : 'fa-solid fa-paper-plane'
                      }
                    ></i>
                    <span>{isAiLoading ? 'Asking...' : 'Ask AI'}</span>
                  </button>
                </form>

                {/* Quick Question Chips */}
                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  {[
                    { label: 'Fee & Unlock?', query: 'How to pay fee and unlock classes?' },
                    { label: 'Join Class?', query: 'How do I join my live Quran class?' },
                    { label: 'Worship Tools?', query: 'Worship Hub me kya kya features hain?' },
                    { label: 'Teacher Rules?', query: 'Teacher attendance and monthly salary rules?' },
                  ].map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => handleAskAcademyAi(chip.query)}
                      className="px-2 py-1 rounded-lg bg-white hover:bg-teal-50 text-slate-700 hover:text-teal-700 border border-slate-200 text-[10px] font-extrabold transition"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Scrollable AI Answers, Instant Guide & Sawal Jawab List */}
              <div className="p-3.5 overflow-y-auto space-y-3 flex-1">
                {aiError && (
                  <div
                    role="alert"
                    data-testid="floating-ai-error"
                    className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-bold text-rose-800"
                  >
                    <i className="fa-solid fa-triangle-exclamation mr-1.5"></i>
                    {aiError}
                  </div>
                )}

                {/* AI Generated Answer Thread */}
                {aiChatHistory.length > 0 && (
                  <div className="space-y-2" data-testid="floating-ai-answer-thread">
                    {aiChatHistory.slice(0, 3).map((item) => (
                      <div
                        key={item.id}
                        data-testid="floating-ai-answer-card"
                        className={`rounded-2xl border p-3.5 space-y-1.5 ${
                          item.blocked
                            ? 'border-amber-300 bg-amber-50/90'
                            : 'border-emerald-300 bg-gradient-to-br from-emerald-50/90 via-teal-50/60 to-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            data-testid={item.blocked ? 'ai-privacy-guard-badge' : 'ai-verified-answer-badge'}
                            className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                              item.blocked
                                ? 'bg-amber-600 text-white'
                                : 'bg-emerald-600 text-white'
                            }`}
                          >
                            {item.blocked ? 'Privacy & Admin Guard' : 'AI Assistant Answer'}
                          </span>
                          <span className="text-[10px] font-bold text-slate-500">
                            Noorly AI
                          </span>
                        </div>
                        <div className="text-xs font-extrabold text-slate-900">
                          Q: {item.question}
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                          {item.answer}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Instant Knowledge Base Answer Box */}
                <div
                  data-testid="floating-qna-instant-answer"
                  className="rounded-2xl border border-teal-200 bg-gradient-to-br from-teal-50/90 via-emerald-50/50 to-white p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md bg-teal-600 text-white">
                      {quickQuestionQuery.trim() ? 'Instant Answer (Jawab)' : 'Sawal Jawab Guide'}
                    </span>
                    <span className="text-[10px] font-bold text-teal-700 uppercase">
                      {instantResult.category}
                    </span>
                  </div>
                  <div className="text-xs font-extrabold text-slate-900">
                    {instantResult.title}
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {instantResult.answer}
                  </p>
                </div>

                {/* Matching Questions & Answers (Sawal Jawab Accordion) */}
                <div className="space-y-2">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center justify-between">
                    <span>Sawal Jawab ({instantResult.matchedFaqs.length})</span>
                    <span className="text-[10px] text-teal-700 font-bold">Click question for answer</span>
                  </div>

                  {instantResult.matchedFaqs.map((faq) => {
                    const isExpanded = expandedQuickFaqId === faq.id;
                    return (
                      <div
                        key={faq.id}
                        className="rounded-2xl border border-slate-200/90 bg-white overflow-hidden transition"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedQuickFaqId(isExpanded ? null : faq.id)
                          }
                          aria-expanded={isExpanded}
                          className="w-full px-3.5 py-2.5 text-left flex items-start justify-between gap-2 hover:bg-slate-50 transition"
                        >
                          <div className="space-y-0.5">
                            <span
                              className={`inline-block text-[9px] font-extrabold uppercase px-2 py-0.5 rounded ${
                                faq.audience === 'TEACHER'
                                  ? 'bg-indigo-50 text-indigo-700'
                                  : faq.audience === 'STUDENT'
                                  ? 'bg-teal-50 text-teal-700'
                                  : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {faq.audience === 'BOTH' ? 'Student & Teacher' : faq.audience}
                            </span>
                            <div className="text-xs font-extrabold text-slate-900 leading-snug">
                              {faq.question}
                            </div>
                          </div>
                          <i
                            className={`fa-solid ${
                              isExpanded ? 'fa-chevron-up text-teal-600' : 'fa-chevron-down text-slate-400'
                            } text-xs mt-1 shrink-0`}
                          ></i>
                        </button>

                        {isExpanded && (
                          <div className="px-3.5 pb-3 pt-1 border-t border-slate-100 bg-slate-50/60 space-y-2">
                            <p className="text-xs text-slate-700 leading-relaxed">
                              {faq.answer}
                            </p>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Footer Action to Open Full Help & Ticket Modal */}
              <div className="p-3 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  data-testid="open-full-help-modal-from-widget"
                  onClick={() => {
                    if (quickQuestionQuery.trim()) {
                      setSearchQuery(quickQuestionQuery);
                    }
                    setIsModalOpen(true);
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-2xs transition"
                >
                  <i className="fa-solid fa-up-right-from-square"></i>
                  <span>Open Full Help &amp; Support Center</span>
                </button>
              </div>
            </div>
          );
        })()}
      </div>

      {/* 7. Full Student & Teacher Help & Support Modal */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="academy-help-modal-title"
          data-testid="academy-help-support-modal"
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <div className="bg-white w-full max-w-4xl rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
            {/* Modal Header */}
            <div className="bg-gradient-to-r from-slate-900 via-teal-950 to-slate-900 px-5 sm:px-7 py-5 text-white flex items-start justify-between gap-4 shrink-0">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[11px] font-extrabold uppercase tracking-wider">
                  <i className="fa-solid fa-headset"></i>
                  <span>{ACADEMY_SUPPORT_CONTACTS.supportHours}</span>
                </div>
                <div
                  id="academy-help-modal-title"
                  role="heading"
                  aria-level={2}
                  className="text-xl sm:text-2xl font-extrabold text-white"
                >
                  Student &amp; Teacher Help &amp; Support Center
                </div>
                <p className="text-xs sm:text-sm text-slate-300">
                  Any questions or help regarding contact details, tuition fees, live classes,
                  schedules, or teacher payroll.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close Help Center"
                data-testid="close-help-modal-btn"
                onClick={() => setIsModalOpen(false)}
                className="w-9 h-9 rounded-xl bg-white/10 hover:bg-rose-600 text-white flex items-center justify-center transition shrink-0"
              >
                <i className="fa-solid fa-xmark text-base"></i>
              </button>
            </div>

            {/* Scrollable Modal Body */}
            <div className="p-5 sm:p-7 overflow-y-auto space-y-6 flex-1">
              {copiedBanner && (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-300 px-4 py-2.5 text-xs font-extrabold text-emerald-900 flex items-center justify-between">
                  <span>
                    <i className="fa-solid fa-circle-check text-emerald-600 mr-1.5"></i>
                    {copiedBanner}
                  </span>
                </div>
              )}

              {/* Direct Official Contact Details Banner */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/70 p-4 flex flex-col justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center text-xl shrink-0">
                      <i className="fa-brands fa-whatsapp"></i>
                    </span>
                    <div>
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
                        Direct WhatsApp Help Line
                      </span>
                      <div
                        data-testid="modal-whatsapp-number"
                        className="text-xl font-extrabold text-slate-900 font-mono"
                      >
                        {ACADEMY_SUPPORT_CONTACTS.whatsappDisplay}
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">
                        For Students &amp; Teachers: Fee verification, class unlock, schedule &amp;
                        payroll help
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <a
                      href={liveWhatsAppUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid="modal-whatsapp-chat-link"
                      className="flex-1 py-2 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
                    >
                      <i className="fa-brands fa-whatsapp"></i>
                      <span>Message on WhatsApp</span>
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText('WhatsApp Number', ACADEMY_SUPPORT_CONTACTS.whatsappDisplay)
                      }
                      className="py-2 px-3 rounded-xl bg-white hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold transition"
                    >
                      <i className="fa-regular fa-copy mr-1"></i>
                      Copy
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border-2 border-sky-200 bg-sky-50/70 p-4 flex flex-col justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="w-11 h-11 rounded-2xl bg-sky-600 text-white flex items-center justify-center text-lg shrink-0">
                      <i className="fa-solid fa-envelope"></i>
                    </span>
                    <div>
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-sky-800">
                        Direct Email Support
                      </span>
                      <div
                        data-testid="modal-support-email"
                        className="text-lg font-extrabold text-slate-900 font-mono break-all"
                      >
                        {ACADEMY_SUPPORT_CONTACTS.email}
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">
                        For fee receipts, enrollment questions, teacher documents &amp; official
                        inquiries
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <a
                      href={liveEmailUrl}
                      data-testid="modal-email-send-link"
                      className="flex-1 py-2 px-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition"
                    >
                      <i className="fa-solid fa-paper-plane"></i>
                      <span>Email Support Desk</span>
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText('Support Email', ACADEMY_SUPPORT_CONTACTS.email)
                      }
                      className="py-2 px-3 rounded-xl bg-white hover:bg-sky-100 text-sky-800 border border-sky-200 text-xs font-bold transition"
                    >
                      <i className="fa-regular fa-copy mr-1"></i>
                      Copy
                    </button>
                  </div>
                </div>
              </div>

              {/* Audience & Category Filter Controls */}
              <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200/80 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'ALL', label: 'All Help (Students & Teachers)', icon: 'fa-users' },
                        { id: 'STUDENT', label: 'For Students & Parents', icon: 'fa-user-graduate' },
                        { id: 'TEACHER', label: 'For Teachers & Tutors', icon: 'fa-chalkboard-user' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        data-testid={`help-audience-tab-${tab.id.toLowerCase()}`}
                        onClick={() => setAudience(tab.id)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition ${
                          audience === tab.id
                            ? 'bg-teal-600 text-white shadow-xs'
                            : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200/80'
                        }`}
                      >
                        <i className={`fa-solid ${tab.icon}`}></i>
                        <span>{tab.label}</span>
                      </button>
                    ))}
                  </div>

                  <div className="relative flex-1 max-w-xs">
                    <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
                    <input
                      type="text"
                      aria-label="Search Help Questions"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search fees, classes, unlock, salary..."
                      className="w-full pl-8 pr-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>
                </div>

                {/* Category Filter Buttons */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {(
                    [
                      { id: 'ALL', label: 'All Topics' },
                      { id: 'FEES', label: 'Tuition & Fees' },
                      { id: 'CLASSES', label: 'Live Classes' },
                      { id: 'SCHEDULE', label: 'Timings & Leave' },
                      { id: 'PAYROLL', label: 'Teacher Payroll' },
                      { id: 'GENERAL', label: 'Contact Details' },
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id)}
                      className={`px-3 py-1 rounded-lg text-[11px] font-bold transition ${
                        category === cat.id
                          ? 'bg-slate-900 text-white'
                          : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* FAQ Accordion / Cards */}
              <div className="space-y-3">
                <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-2">
                  <i className="fa-solid fa-circle-question text-teal-600"></i>
                  <span>Frequently Asked Questions ({filteredFaqs.length})</span>
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredFaqs.map((faq) => {
                    const faqWaUrl = buildWhatsAppSupportUrl({
                      role: faq.audience === 'TEACHER' ? 'TEACHER' : 'STUDENT',
                      userName: currentUserName,
                      topic: faq.quickActionTopic,
                      customMessage: `I have a question regarding: "${faq.question}"`,
                    });
                    const faqMailUrl = buildEmailSupportUrl({
                      role: faq.audience === 'TEACHER' ? 'TEACHER' : 'STUDENT',
                      userName: currentUserName,
                      topic: faq.quickActionTopic,
                      customMessage: `I have a question regarding: "${faq.question}"`,
                    });

                    return (
                      <div
                        key={faq.id}
                        className="rounded-2xl border border-slate-200/90 bg-white p-4 flex flex-col justify-between gap-3 hover:border-teal-300 transition"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-md ${
                                faq.audience === 'TEACHER'
                                  ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                                  : faq.audience === 'STUDENT'
                                  ? 'bg-teal-50 text-teal-700 border border-teal-200'
                                  : 'bg-amber-50 text-amber-800 border border-amber-200'
                              }`}
                            >
                              {faq.audience === 'BOTH'
                                ? 'Students & Teachers'
                                : `${faq.audience} Help`}
                            </span>
                            <span className="text-[10px] font-bold text-slate-400 uppercase">
                              {faq.category}
                            </span>
                          </div>
                          <h4 className="text-xs sm:text-sm font-extrabold text-slate-900">
                            {faq.question}
                          </h4>
                          <p className="text-xs text-slate-600 leading-relaxed">{faq.answer}</p>
                        </div>

                        <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
                          <a
                            href={faqWaUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-extrabold flex items-center gap-1.5 transition"
                          >
                            <i className="fa-brands fa-whatsapp text-emerald-600"></i>
                            <span>Ask on WhatsApp</span>
                          </a>
                          <a
                            href={faqMailUrl}
                            className="px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-800 text-[11px] font-extrabold flex items-center gap-1.5 transition"
                          >
                            <i className="fa-solid fa-envelope text-sky-600"></i>
                            <span>Ask via Email</span>
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Direct Support Request Composer */}
              <div className="rounded-2xl border border-teal-200 bg-gradient-to-br from-teal-50/50 via-white to-slate-50 p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                      Send a Direct Help Request (Fees, Classes, Schedules &amp; Contact)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Fill in your question below to log your support ticket and send directly to{' '}
                      <strong className="text-slate-700">
                        {ACADEMY_SUPPORT_CONTACTS.whatsappDisplay}
                      </strong>{' '}
                      or{' '}
                      <strong className="text-slate-700">{ACADEMY_SUPPORT_CONTACTS.email}</strong>.
                    </p>
                  </div>
                </div>

                {formError && (
                  <div
                    role="alert"
                    data-testid="help-form-error"
                    className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-800"
                  >
                    <i className="fa-solid fa-triangle-exclamation mr-1.5"></i>
                    {formError}
                  </div>
                )}

                {formSuccess && (
                  <div
                    role="status"
                    data-testid="help-form-success"
                    className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-bold text-emerald-900"
                  >
                    <i className="fa-solid fa-circle-check mr-1.5 text-emerald-600"></i>
                    {formSuccess}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label
                      htmlFor="help-sender-name"
                      className="block text-[11px] font-extrabold text-slate-700 mb-1"
                    >
                      Your Name *
                    </label>
                    <input
                      id="help-sender-name"
                      type="text"
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      placeholder="e.g., Zaid Ahmed / Qari Abdullah"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="help-sender-role"
                      className="block text-[11px] font-extrabold text-slate-700 mb-1"
                    >
                      I am a *
                    </label>
                    <select
                      id="help-sender-role"
                      value={senderRole}
                      onChange={(e) => setSenderRole(e.target.value as 'STUDENT' | 'TEACHER')}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                    >
                      <option value="STUDENT">Student / Parent</option>
                      <option value="TEACHER">Teacher / Tutor</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="help-inquiry-topic"
                      className="block text-[11px] font-extrabold text-slate-700 mb-1"
                    >
                      Help Topic *
                    </label>
                    <select
                      id="help-inquiry-topic"
                      value={inquiryCategory}
                      onChange={(e) =>
                        setInquiryCategory(e.target.value as Exclude<HelpCategory, 'ALL'>)
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                    >
                      <option value="FEES">Tuition Fees &amp; Payment Unlock</option>
                      <option value="CLASSES">Live Classes &amp; Joining Link</option>
                      <option value="SCHEDULE">Class Schedule &amp; Leave</option>
                      <option value="PAYROLL">Teacher Attendance &amp; Payroll</option>
                      <option value="TECHNICAL">Audio / Video Technical Help</option>
                      <option value="GENERAL">General Contact &amp; Admission</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="help-sender-contact"
                      className="block text-[11px] font-extrabold text-slate-700 mb-1"
                    >
                      Your WhatsApp / Email
                    </label>
                    <input
                      id="help-sender-contact"
                      type="text"
                      value={senderContact}
                      onChange={(e) => setSenderContact(e.target.value)}
                      placeholder="Optional callback contact"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="help-inquiry-message"
                    className="block text-[11px] font-extrabold text-slate-700 mb-1"
                  >
                    Your Question or Help Request *
                  </label>
                  <textarea
                    id="help-inquiry-message"
                    rows={2}
                    value={inquiryMessage}
                    onChange={(e) => setInquiryMessage(e.target.value)}
                    placeholder="Describe your question about fees, classes, schedule, or teacher support..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-[11px] text-slate-500 font-semibold">
                    Official Contacts:{' '}
                    <span className="font-mono font-bold text-emerald-700">
                      {ACADEMY_SUPPORT_CONTACTS.whatsappDisplay}
                    </span>{' '}
                    •{' '}
                    <span className="font-mono font-bold text-sky-700">
                      {ACADEMY_SUPPORT_CONTACTS.email}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid="submit-help-whatsapp-btn"
                      onClick={() => handleCreateSupportRequest('WHATSAPP')}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs transition"
                    >
                      <i className="fa-brands fa-whatsapp text-sm"></i>
                      <span>Log &amp; Prepare WhatsApp ({ACADEMY_SUPPORT_CONTACTS.whatsappDisplay})</span>
                    </button>
                    <button
                      type="button"
                      data-testid="submit-help-email-btn"
                      onClick={() => handleCreateSupportRequest('EMAIL')}
                      className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-xs transition"
                    >
                      <i className="fa-solid fa-envelope"></i>
                      <span>Log &amp; Prepare Email ({ACADEMY_SUPPORT_CONTACTS.email})</span>
                    </button>
                  </div>
                </div>

                {tickets.length > 0 && (
                  <div className="pt-3 border-t border-slate-200/80 space-y-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                      Recent Logged Help Requests ({tickets.length})
                    </span>
                    <div className="space-y-1.5 max-h-28 overflow-y-auto">
                      {tickets.slice(0, 4).map((t) => (
                        <div
                          key={t.ticketId}
                          data-testid="logged-help-ticket-item"
                          className="rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2"
                        >
                          <div>
                            <span className="font-mono font-extrabold text-teal-700 mr-2">
                              {t.ticketId}
                            </span>
                            <span className="font-bold text-slate-800">{t.userName}</span>{' '}
                            <span className="text-slate-400">({t.role})</span> —{' '}
                            <span className="text-slate-600">{t.message}</span>
                          </div>
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {t.channel} • {t.category}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

let helpCenterMounted = false;

export function mountStudentTeacherHelpCenter(): void {
  if (helpCenterMounted) return;
  helpCenterMounted = true;

  let host = document.getElementById('student-teacher-help-center-root');
  if (!host) {
    host = document.createElement('div');
    host.id = 'student-teacher-help-center-root';
    document.body.appendChild(host);
  }

  const root = createRoot(host);
  root.render(<StudentTeacherHelpCenterApp />);
}
