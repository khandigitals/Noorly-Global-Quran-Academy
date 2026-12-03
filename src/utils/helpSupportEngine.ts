export const ACADEMY_SUPPORT_CONTACTS = {
  whatsappDisplay: '+923056621321',
  whatsappDigits: '923056621321',
  email: 'mnc.sahjavi@yahoo.com',
  supportHours: '24/7 Student & Teacher Support Desk',
} as const;

export type HelpAudience = 'ALL' | 'STUDENT' | 'TEACHER';
export type HelpCategory =
  | 'ALL'
  | 'FEES'
  | 'CLASSES'
  | 'SCHEDULE'
  | 'TECHNICAL'
  | 'PAYROLL'
  | 'GENERAL';

export interface HelpFaqItem {
  id: string;
  audience: 'STUDENT' | 'TEACHER' | 'BOTH';
  category: Exclude<HelpCategory, 'ALL'>;
  question: string;
  answer: string;
  quickActionTopic: string;
}

export interface SupportTicketItem {
  ticketId: string;
  createdAtIso: string;
  role: string;
  userName: string;
  contactValue: string;
  category: Exclude<HelpCategory, 'ALL'>;
  message: string;
  channel: 'WHATSAPP' | 'EMAIL';
  status: 'SENT_TO_SUPPORT';
}

export const ACADEMY_HELP_FAQS: HelpFaqItem[] = [
  {
    id: 'faq-student-fees-1',
    audience: 'STUDENT',
    category: 'FEES',
    question: 'How do I pay my monthly tuition fee or unlock my classes?',
    answer:
      'You can pay your monthly fee via Bank Transfer, Wise, PayPal, or local payment methods and upload your payment slip in the Student Portal. For urgent fee verification or direct payment details, message us on WhatsApp at +923056621321 or email mnc.sahjavi@yahoo.com.',
    quickActionTopic: 'Fee Payment & Class Unlock Assistance',
  },
  {
    id: 'faq-student-fees-2',
    audience: 'STUDENT',
    category: 'FEES',
    question: 'Why does my portal say "Classes Locked — Fee Required"?',
    answer:
      'Our system automatically locks classroom access when a 3-Day Free Trial expires or a monthly fee due date passes. Contact +923056621321 on WhatsApp or mnc.sahjavi@yahoo.com with your payment receipt for immediate unlocking.',
    quickActionTopic: 'Urgent Account Unlock & Fee Verification',
  },
  {
    id: 'faq-student-classes-1',
    audience: 'STUDENT',
    category: 'CLASSES',
    question: 'How do I join my 1-on-1 Live Quran or Tajweed class?',
    answer:
      'Sign in to your Student Portal and click "Join Live Class" during your scheduled class time. If you face any connection issue or need the class link, contact support on WhatsApp (+923056621321) or email (mnc.sahjavi@yahoo.com).',
    quickActionTopic: 'Help Joining Live Quran Class',
  },
  {
    id: 'faq-student-schedule-1',
    audience: 'STUDENT',
    category: 'SCHEDULE',
    question: 'Can I reschedule my class timing or request a female/male teacher?',
    answer:
      'Yes! We offer flexible 24/7 global timings and dedicated male Qaris and female Ustadhas. Message +923056621321 on WhatsApp or email mnc.sahjavi@yahoo.com to adjust your class schedule or teacher preference.',
    quickActionTopic: 'Class Timing Reschedule / Teacher Preference',
  },
  {
    id: 'faq-teacher-classes-1',
    audience: 'TEACHER',
    category: 'CLASSES',
    question: 'What should a teacher do if a student is locked (unpaid) or absent?',
    answer:
      'If a student is marked LOCKED — UNPAID, do not conduct off-platform sessions; advise Admin via WhatsApp (+923056621321) or mnc.sahjavi@yahoo.com. If a paid student does not join within 10 minutes of your on-time entry, click "Mark Student Absent (Verified Wait)" to receive 100% class credit.',
    quickActionTopic: 'Teacher Support: Student Absence / Locked Status',
  },
  {
    id: 'faq-teacher-payroll-1',
    audience: 'TEACHER',
    category: 'PAYROLL',
    question: 'How are teacher attendance, late penalties, and monthly salaries calculated?',
    answer:
      'Join classes within the 5-minute grace window to be marked ON_TIME. Verified paid sessions, student no-show waits, and substitute classes are automatically credited to your Teacher Payroll ledger. For salary queries or penalty disputes, contact Admin at +923056621321 or mnc.sahjavi@yahoo.com.',
    quickActionTopic: 'Teacher Payroll & Attendance Inquiry',
  },
  {
    id: 'faq-teacher-schedule-1',
    audience: 'TEACHER',
    category: 'SCHEDULE',
    question: 'How do teachers apply for leave or request a substitute teacher?',
    answer:
      'Submit your leave request inside the Teacher Portal at least 24 hours in advance, or notify the Admin Dispatch Desk directly via WhatsApp at +923056621321 or email mnc.sahjavi@yahoo.com so a substitute teacher can be assigned without a no-show penalty.',
    quickActionTopic: 'Teacher Leave & Substitute Dispatch Request',
  },
  {
    id: 'faq-both-contact-1',
    audience: 'BOTH',
    category: 'GENERAL',
    question: 'What are the official contact details for any questions about fees, classes, or help?',
    answer:
      'For any questions regarding classes, tuition fees, admissions, schedules, or teacher support across the app, reach out directly on WhatsApp at +923056621321 or email mnc.sahjavi@yahoo.com.',
    quickActionTopic: 'General Help & Academy Support Inquiry',
  },
];

export function filterHelpFaqs(
  audience: HelpAudience,
  category: HelpCategory = 'ALL',
  searchQuery = ''
): HelpFaqItem[] {
  const normalizedQuery = searchQuery.trim().toLowerCase();
  return ACADEMY_HELP_FAQS.filter((item) => {
    const matchesAudience =
      audience === 'ALL' || item.audience === 'BOTH' || item.audience === audience;
    if (!matchesAudience) return false;

    const matchesCategory = category === 'ALL' || item.category === category;
    if (!matchesCategory) return false;

    if (!normalizedQuery) return true;
    return (
      item.question.toLowerCase().includes(normalizedQuery) ||
      item.answer.toLowerCase().includes(normalizedQuery) ||
      item.quickActionTopic.toLowerCase().includes(normalizedQuery) ||
      item.category.toLowerCase().includes(normalizedQuery)
    );
  });
}

export function buildWhatsAppSupportUrl(params: {
  role?: string;
  userName?: string;
  topic?: string;
  customMessage?: string;
}): string {
  const roleLabel = params.role ? params.role.toUpperCase() : 'VISITOR';
  const nameLabel = params.userName?.trim() || 'Academy Member';
  const topicLabel = params.topic?.trim() || 'Fees & Classes Help';
  const detailText =
    params.customMessage?.trim() ||
    'Assalamu Alaikum! I need help regarding classes and fee details.';

  const fullText = [
    `Assalamu Alaikum Noorly Global Quran Academy Support (${ACADEMY_SUPPORT_CONTACTS.whatsappDisplay})`,
    `Role: ${roleLabel}`,
    `Name: ${nameLabel}`,
    `Topic: ${topicLabel}`,
    `Message: ${detailText}`,
  ].join('\n');

  return `https://wa.me/${ACADEMY_SUPPORT_CONTACTS.whatsappDigits}?text=${encodeURIComponent(
    fullText
  )}`;
}

export function buildEmailSupportUrl(params: {
  role?: string;
  userName?: string;
  topic?: string;
  customMessage?: string;
}): string {
  const roleLabel = params.role ? params.role.toUpperCase() : 'VISITOR';
  const nameLabel = params.userName?.trim() || 'Academy Member';
  const topicLabel = params.topic?.trim() || 'Fees & Classes Help';
  const detailText =
    params.customMessage?.trim() ||
    'Assalamu Alaikum! I would like assistance regarding classes and fee details.';

  const subject = `[Noorly Academy Help - ${roleLabel}] ${topicLabel}`;
  const body = [
    'Assalamu Alaikum Noorly Global Quran Academy Support,',
    '',
    `Role: ${roleLabel}`,
    `Name: ${nameLabel}`,
    `Topic: ${topicLabel}`,
    `WhatsApp Contact: ${ACADEMY_SUPPORT_CONTACTS.whatsappDisplay}`,
    '',
    'Message:',
    detailText,
  ].join('\n');

  return `mailto:${ACADEMY_SUPPORT_CONTACTS.email}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`;
}

export function createSupportTicketRecord(params: {
  role: string;
  userName: string;
  contactValue: string;
  category: Exclude<HelpCategory, 'ALL'>;
  message: string;
  channel: 'WHATSAPP' | 'EMAIL';
}): { ok: true; ticket: SupportTicketItem } | { ok: false; error: string } {
  const cleanName = params.userName.trim();
  const cleanMessage = params.message.trim();
  if (!cleanName) {
    return { ok: false, error: 'Please enter your name.' };
  }
  if (!cleanMessage) {
    return { ok: false, error: 'Please enter your question or help request about fees or classes.' };
  }

  const ticket: SupportTicketItem = {
    ticketId: `HLP-${Date.now().toString(36).toUpperCase()}`,
    createdAtIso: new Date().toISOString(),
    role: params.role || 'GUEST',
    userName: cleanName,
    contactValue: params.contactValue.trim() || 'Not specified',
    category: params.category,
    message: cleanMessage,
    channel: params.channel,
    status: 'SENT_TO_SUPPORT',
  };

  return { ok: true, ticket };
}

export interface InstantAnswerResult {
  query: string;
  title: string;
  answer: string;
  category: Exclude<HelpCategory, 'ALL'>;
  matchedFaqs: HelpFaqItem[];
}

export interface PrivacyGuardDecision {
  blocked: boolean;
  refusalMessage: string;
}

const RESTRICTED_PERSONAL_OR_ADMIN_PATTERNS: RegExp[] = [
  /admin\s*(password|pin|pass|code|login|credential|secret|key|id|email|account|data|info|malomat|maloomat|detail)/i,
  /(password|pin|passcode|credentials?|secret)\s*(kya|kia|what|batao|tell|show|share|admin|student|teacher)/i,
  /Admin@786|Student@123|Teacher@123/i,
  /(personal|private|zati|khufia)\s*(data|info|information|malomat|maloomat|number|phone|email|address|record|detail)/i,
  /(student|teacher|ustad|qari|bache|bachon)\s*(ka|ki|ke|s)?\s*(personal|private|phone|mobile|whatsapp|home|ghar|address|bank|account|salary\s*sheet)/i,
  /(audit\s*log|security\s*log|all\s*students\s*list|all\s*teachers\s*salary|database\s*dump)/i,
];

export function checkRestrictedPersonalOrAdminQuery(rawQuery: string): PrivacyGuardDecision {
  const q = rawQuery.trim();
  const isRestricted = RESTRICTED_PERSONAL_OR_ADMIN_PATTERNS.some((pattern) =>
    pattern.test(q)
  );

  if (isRestricted) {
    return {
      blocked: true,
      refusalMessage:
        'Security & Privacy Notice: Personal student/teacher records and confidential Admin credentials or internal Admin controls cannot be shared. I can gladly answer any questions about Noorly Global Quran Academy courses, classes, tuition fees, schedules, or Worship Hub tools. (سیکیورٹی اور پرائیویسی کے تحت کسی کی ذاتی یا ایڈمن کی خفیہ معلومات شیئر نہیں کی جا سکتیں۔)',
    };
  }

  return {
    blocked: false,
    refusalMessage: '',
  };
}

export function findInstantAnswerForQuestion(rawQuery: string): InstantAnswerResult {
  const q = rawQuery.trim().toLowerCase();

  // First check strict privacy & admin protection guardrail
  const guard = checkRestrictedPersonalOrAdminQuery(rawQuery);
  if (guard.blocked) {
    return {
      query: rawQuery,
      title: 'Protected Personal & Admin Information (Privacy Guard)',
      answer: guard.refusalMessage,
      category: 'GENERAL',
      matchedFaqs: ACADEMY_HELP_FAQS.filter((f) => f.category === 'GENERAL'),
    };
  }

  const matched = filterHelpFaqs('ALL', 'ALL', rawQuery);

  if (!q) {
    return {
      query: '',
      title: 'AI Help & Support Assistant (Sawal Jawab)',
      answer:
        'Ask any question about Noorly Global Quran Academy — Courses, Tuition Fees, Live Classes, Worship Hub, or Teacher Rules — and get an instant AI-powered answer!',
      category: 'GENERAL',
      matchedFaqs: ACADEMY_HELP_FAQS,
    };
  }

  // Course + Fee combined or Roman Urdu questions (e.g., "Tajweed course ki monthly fee kitni hai or trial kaise book kre?")
  if (/tajweed|qaida|hifz|tafseer|course|trial/.test(q) && /fee|fees|kitni|monthly|price|trial|book|kaise/.test(q)) {
    return {
      query: rawQuery,
      title: 'Courses, Monthly Fees & 3-Day Free Trial (کورسز اور فیس)',
      answer:
        'Noorly Global Quran Academy Monthly Fees: 1) Interactive Noorani Qaida: $45/month, 2) 16-Line Tajweed-ul-Quran: $55/month, 3) Irfan-ul-Quran & Tafseer: $60/month, 4) Structured Hifz-ul-Quran: $65/month (with 10%–20% Family Sibling Discount). 3-Day Free Trial book karne ke liye "Book 3-Day Free Trial" button par click karein ya Official Support Email (' +
        ACADEMY_SUPPORT_CONTACTS.email +
        ') par rabta karein.',
      category: 'FEES',
      matchedFaqs:
        matched.length > 0
          ? matched
          : ACADEMY_HELP_FAQS.filter((f) => f.category === 'FEES' || f.category === 'CLASSES'),
    };
  }

  // Fee / Payment / Lock keywords (English + Roman Urdu)
  if (
    /fee|fees|pay|payment|slip|unlock|lock|locked|paisay|pese|chalan|bill|due|installment|tuition|kitni/.test(
      q
    )
  ) {
    return {
      query: rawQuery,
      title: 'Tuition Fee Payment & Account Unlock Answer',
      answer:
        'Monthly Tuition Plans: Noorani Qaida ($45/mo), 16-Line Tajweed ($55/mo), Irfan-ul-Quran Tafseer ($60/mo), and Hifz-ul-Quran ($65/mo). To pay your monthly fee or unlock a "Classes Locked — Fee Required" account: open your Student Portal and click "Pay Fee Now / Upload Slip", or send your payment receipt to our official Help Desk (' +
        ACADEMY_SUPPORT_CONTACTS.email +
        ') for instant verification.',
      category: 'FEES',
      matchedFaqs:
        matched.length > 0
          ? matched
          : ACADEMY_HELP_FAQS.filter((f) => f.category === 'FEES'),
    };
  }

  // Class / Join / Trial / Course keywords
  if (/class|classes|join|live|video|link|trial|qaida|tajweed|hifz|tafseer|course|sabak|sabaq/.test(q)) {
    return {
      query: rawQuery,
      title: 'Live Classes, Courses & 3-Day Free Trial Answer',
      answer:
        'To join your 1-on-1 Live Quran class: Sign In to your Student or Teacher Portal and click "Join Live Class" at your scheduled time. New students get a 3-Day Free Trial across Noorani Qaida ($45/mo), 16-Line Tajweed ($55/mo), Irfan-ul-Quran Tafseer ($60/mo), and Hifz ($65/mo).',
      category: 'CLASSES',
      matchedFaqs:
        matched.length > 0
          ? matched
          : ACADEMY_HELP_FAQS.filter((f) => f.category === 'CLASSES'),
    };
  }

  // Worship Hub / Quran / Prayer / Qibla / Tasbeeh keywords
  if (/quran|namaz|prayer|waqt|adhan|azan|qibla|tasbeeh|allah|hadith|ayah|worship/.test(q)) {
    return {
      query: rawQuery,
      title: 'Worship Hub, Holy Quran & Prayer Tools Answer',
      answer:
        'Our public Worship & Quran Hub is free for everyone: read and listen to the complete Holy Quran with translations, check live Prayer Times & Adhan notifications, find Qibla direction, use the digital Tasbeeh counter, and explore the 99 Names of Allah.',
      category: 'GENERAL',
      matchedFaqs: ACADEMY_HELP_FAQS,
    };
  }

  // Schedule / Time / Leave / Teacher Change keywords
  if (/time|timing|schedule|reschedule|chutti|leave|absent|substitute|female|qari|ustadha/.test(q)) {
    return {
      query: rawQuery,
      title: 'Class Timing, Reschedule & Leave Answer',
      answer:
        'Students can request flexible 24/7 class timing changes or dedicated male/female teachers anytime. Teachers applying for leave should submit a Leave Request in the Teacher Portal so a Substitute Teacher can be dispatched without penalty.',
      category: 'SCHEDULE',
      matchedFaqs:
        matched.length > 0
          ? matched
          : ACADEMY_HELP_FAQS.filter((f) => f.category === 'SCHEDULE'),
    };
  }

  // Teacher Payroll / Salary / Penalty / Attendance keywords
  if (/salary|payroll|tankhwah|penalty|late|attendance|earning|payslip|teacher|tutor/.test(q)) {
    return {
      query: rawQuery,
      title: 'Teacher Attendance, Punctuality & Monthly Payroll Answer',
      answer:
        'Teachers should join sessions within the 5-minute grace buffer to be marked ON_TIME. Verified paid sessions, 10-minute student no-show waits, and substitute classes automatically credit 100% pay to your monthly Teacher Payroll ledger.',
      category: 'PAYROLL',
      matchedFaqs:
        matched.length > 0
          ? matched
          : ACADEMY_HELP_FAQS.filter((f) => f.category === 'PAYROLL' || f.audience === 'TEACHER'),
    };
  }

  // If matched a specific FAQ directly
  if (matched.length > 0) {
    return {
      query: rawQuery,
      title: matched[0].question,
      answer: matched[0].answer,
      category: matched[0].category,
      matchedFaqs: matched,
    };
  }

  // Fallback general answer for any question about the app
  return {
    query: rawQuery,
    title: 'Noorly Global Quran Academy — AI Help Answer',
    answer:
      'Noorly Global Quran Academy offers 1-on-1 Live Quran classes (Noorani Qaida $45/mo, 16-Line Tajweed $55/mo, Irfan-ul-Quran Tafseer $60/mo, Hifz-ul-Quran $65/mo) with a 3-Day Free Trial, Purdah-friendly male & female teachers, and a free Worship Hub (Holy Quran, Prayer Times, Qibla & Tasbeeh). For official help, email ' +
      ACADEMY_SUPPORT_CONTACTS.email +
      '.',
    category: 'GENERAL',
    matchedFaqs: ACADEMY_HELP_FAQS.slice(0, 4),
  };
}

