import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  ACADEMY_SUPPORT_CONTACTS,
  checkRestrictedPersonalOrAdminQuery,
  findInstantAnswerForQuestion,
} from '../../src/utils/helpSupportEngine';

interface NetlifyEvent {
  httpMethod: string;
  headers: Record<string, string | string[] | undefined>;
  body: string | null;
}

interface NetlifyResponse {
  statusCode: number;
  headers?: Record<string, string>;
  body: string;
}

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const ACADEMY_AI_SYSTEM_INSTRUCTION = `You are the official AI Help & Support Assistant for "Noorly Global Quran Academy" (Online Quran Learning & Daily Islamic Companion).

YOUR ROLE:
- Answer any user question about Noorly Global Quran Academy clearly, politely, and accurately.
- Match the user's language and script: if the user asks in Roman Urdu (e.g., "fee kitni hai", "class kaise join kre"), reply in friendly Roman Urdu; if they ask in English, reply in English; if they ask in Urdu script or Arabic, reply in that language.
- Keep answers concise (2 to 4 short sentences) so they fit cleanly inside the floating Help & Support widget.
- Return clean plain text ONLY (do NOT use markdown bold asterisks like **text**).

STRICT PRIVACY & ADMIN SECURITY RULES (CRITICAL - NEVER VIOLATE):
1. NEVER reveal, guess, or discuss any Admin credentials, Admin passwords, Admin PINs, Admin email addresses, Admin dashboard controls, security audit logs, or internal admin configurations.
2. NEVER reveal any personal or private information about individual students, parents, or teachers (such as personal phone numbers, WhatsApp numbers, home addresses, private emails, individual fee balances, or private teacher salary/bank details).
3. If a user asks for Admin details, passwords, other users' data, or personal information, politely refuse and state that personal and Admin information is strictly confidential and protected.
4. When sharing official Academy support contact details inside this widget, share ONLY the official Support Email (${ACADEMY_SUPPORT_CONTACTS.email}) and keep phone/WhatsApp numbers hidden.

PUBLIC ACADEMY KNOWLEDGE BASE YOU CAN FREELY SHARE:
- Courses & Base Monthly Tuition:
  1. Interactive Noorani Qaida (17 color-coded lessons, Makharij mastery): $45/month.
  2. 16-Line Tajweed-ul-Quran (30 Parahs, color-coded Tajweed rules): $55/month.
  3. Irfan-ul-Quran & Tafseer (114 Surahs translation & commentary): $60/month.
  4. Structured Hifz-ul-Quran (Sabaq, Sabqi, Manzil memorization track): $65/month.
- Free Trial & Discounts:
  - 3-Day Free Trial available for all new students via the "Book 3-Day Free Trial" button.
  - Family Sibling Discount: 10% off for 2 students, up to 20% off for 3 or more enrolled family members.
- Worship & Quran Hub (Free Public Tools):
  - Complete Holy Quran reader & audio recitations, Prayer Times & Adhan alerts, Qibla Finder, Digital Tasbeeh Counter, 99 Names of Allah (Asma-ul-Husna), and Daily Hadith & Ayah of the Day.
- Live Classroom & Portals:
  - 1-on-1 Live Tajweed Classroom with interactive whiteboard and Purdah-friendly voice-only privacy option with certified male Qaris and female Ustadhas.
  - Student Portal: Students sign in to view their own schedule, join live classes, check fee status, and upload payment slips. If a trial expires or fee due date passes, classes show "Classes Locked — Fee Required" until payment is verified.
  - Teacher Portal: Teachers sign in to start verified paid classes, track attendance (5-minute grace window for ON_TIME status), mark student absent after a 10-minute verified wait, request leave, or accept substitute classes.`;

const rateLimitBuckets = new Map<string, number[]>();

function isRateLimited(bucketKey: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (rateLimitBuckets.get(bucketKey) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= maxRequests) {
    rateLimitBuckets.set(bucketKey, recent);
    return true;
  }
  recent.push(now);
  rateLimitBuckets.set(bucketKey, recent);
  return false;
}

function getClientIp(headers: Record<string, string | string[] | undefined>): string {
  const raw = headers['x-nf-client-connection-ip'] || headers['x-forwarded-for'] || headers['client-ip'];
  if (Array.isArray(raw)) return raw[0] || 'unknown';
  if (typeof raw === 'string' && raw.trim()) return raw.split(',')[0].trim();
  return 'unknown';
}

function sanitizeFloatingAiText(text: string): string {
  return text
    .replace(/\*\*/g, '')
    .replace(/\+\d{1,3}(?:[\s.-]?\d){7,13}/g, ACADEMY_SUPPORT_CONTACTS.email)
    .replace(/\b03\d{2}[\s.-]?\d{7}\b/g, ACADEMY_SUPPORT_CONTACTS.email)
    .replace(/\b07\d{3}[\s.-]?\d{6}\b/g, ACADEMY_SUPPORT_CONTACTS.email)
    .trim();
}

async function generateAcademyAiAnswerWithRetry(
  ai: GoogleGenAI,
  conversationContext: string,
  rawQuestion: string
): Promise<string> {
  const attempts: Array<{ model: string; useLowThinking: boolean; delayMs: number }> = [
    { model: 'gemini-3.1-flash-lite', useLowThinking: false, delayMs: 0 },
    { model: 'gemini-4-hydrogen', useLowThinking: true, delayMs: 200 },
    { model: 'gemini-2.5-flash', useLowThinking: false, delayMs: 350 },
  ];

  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, attempt.delayMs));
    }
    try {
      const response = await ai.models.generateContent({
        model: attempt.model,
        contents: conversationContext,
        config: {
          systemInstruction: ACADEMY_AI_SYSTEM_INSTRUCTION,
          ...(attempt.useLowThinking
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
        },
      });
      const text = sanitizeFloatingAiText(response.text ?? '');
      if (text) {
        return text;
      }
    } catch {
      // Fallback to next tier or instant local knowledge base
    }
  }

  return sanitizeFloatingAiText(findInstantAnswerForQuestion(rawQuestion).answer);
}

export async function handler(event: NetlifyEvent): Promise<NetlifyResponse> {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: JSON_HEADERS, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: 'Method Not Allowed' }),
    };
  }

  try {
    const clientIp = getClientIp(event.headers);
    if (isRateLimited(`netlify-help-ai:${clientIp}`, 25, 60_000)) {
      return {
        statusCode: 429,
        headers: JSON_HEADERS,
        body: JSON.stringify({
          error: 'Too many requests. Please wait a minute before asking another question.',
        }),
      };
    }

    const payload = event.body ? JSON.parse(event.body) : {};
    const question = typeof payload?.question === 'string' ? payload.question.trim().slice(0, 600) : '';
    const history = Array.isArray(payload?.history) ? payload.history : [];

    if (!question) {
      return {
        statusCode: 400,
        headers: JSON_HEADERS,
        body: JSON.stringify({ error: 'Please enter a question.' }),
      };
    }

    const privacyGuard = checkRestrictedPersonalOrAdminQuery(question);
    if (privacyGuard.blocked) {
      return {
        statusCode: 200,
        headers: JSON_HEADERS,
        body: JSON.stringify({
          answer: privacyGuard.refusalMessage,
          blockedByPrivacyGuard: true,
          category: 'SECURITY_GUARD',
        }),
      };
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return {
        statusCode: 200,
        headers: JSON_HEADERS,
        body: JSON.stringify({
          answer: sanitizeFloatingAiText(findInstantAnswerForQuestion(question).answer),
          blockedByPrivacyGuard: false,
          category: 'KNOWLEDGE_BASE',
        }),
      };
    }

    const ai = new GoogleGenAI({ apiKey });
    const conversationContext =
      history.length > 0
        ? history
            .slice(-4)
            .map((turn: { role?: string; text?: string }) =>
              `${turn.role === 'assistant' ? 'Assistant' : 'User'}: ${String(turn.text || '').slice(0, 400)}`
            )
            .join('\n') + `\nUser: ${question}`
        : question;

    const rawText = await generateAcademyAiAnswerWithRetry(ai, conversationContext, question);
    const postCheck = checkRestrictedPersonalOrAdminQuery(rawText);

    if (postCheck.blocked) {
      return {
        statusCode: 200,
        headers: JSON_HEADERS,
        body: JSON.stringify({
          answer:
            postCheck.refusalMessage ||
            'For privacy and security reasons, personal and administrative details are strictly confidential and protected.',
          blockedByPrivacyGuard: true,
          category: 'SECURITY_GUARD',
        }),
      };
    }

    return {
      statusCode: 200,
      headers: JSON_HEADERS,
      body: JSON.stringify({
        answer:
          rawText ||
          'I am here to help with any questions about Noorly Global Quran Academy courses, classes, worship tools, and tuition fees.',
        blockedByPrivacyGuard: false,
        category: 'AI_ASSISTANT',
      }),
    };
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Unable to reach the AI Help Assistant right now.';
    return {
      statusCode: 500,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: message }),
    };
  }
}