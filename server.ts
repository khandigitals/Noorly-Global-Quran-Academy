import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  ACADEMY_SUPPORT_CONTACTS,
  checkRestrictedPersonalOrAdminQuery,
  findInstantAnswerForQuestion,
} from './src/utils/helpSupportEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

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

function sanitizeFloatingAiText(text: string): string {
  return text
    .replace(/\*\*/g, '')
    .replace(/\+?92\s*305\s*6621321/g, ACADEMY_SUPPORT_CONTACTS.email)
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
      // Proceed to next model tier or knowledge-base synthesis on transient 503 spikes
    }
  }

  return sanitizeFloatingAiText(findInstantAnswerForQuestion(rawQuestion).answer);
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.post('/api/help-ai-ask', async (req, res) => {
    try {
      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      const history = Array.isArray(req.body?.history) ? req.body.history : [];

      if (!question) {
        res.status(400).json({ error: 'Please enter a question.' });
        return;
      }

      // Hard deterministic guardrail against personal or admin information probes
      const privacyGuard = checkRestrictedPersonalOrAdminQuery(question);
      if (privacyGuard.blocked) {
        res.json({
          answer: privacyGuard.refusalMessage,
          blockedByPrivacyGuard: true,
          category: 'SECURITY_GUARD',
        });
        return;
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured on the server. Please check the Settings > Secrets panel.',
        });
        return;
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const conversationContext =
        history.length > 0
          ? history
              .slice(-4)
              .map((turn: { role?: string; text?: string }) =>
                `${turn.role === 'assistant' ? 'Assistant' : 'User'}: ${String(turn.text || '')}`
              )
              .join('\n') + `\nUser: ${question}`
          : question;

      const rawText = await generateAcademyAiAnswerWithRetry(ai, conversationContext, question);
      const postCheck = checkRestrictedPersonalOrAdminQuery(rawText);

      res.json({
        answer: postCheck.blocked
          ? privacyGuard.refusalMessage
          : rawText ||
            'I am here to help with any questions about Noorly Global Quran Academy courses, classes, worship tools, and tuition fees.',
        blockedByPrivacyGuard: false,
        category: 'AI_ASSISTANT',
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unable to reach the AI Help Assistant right now.';
      res.status(500).json({ error: message });
    }
  });

  const forwardLiveFunction = async (
    req: express.Request,
    res: express.Response,
    fnHandler: (
      event: {
        httpMethod: string;
        headers: Record<string, string | string[] | undefined>;
        body: string | null;
      },
      options?: { allowDefaultCredentials?: boolean }
    ) => Promise<{ statusCode: number; headers?: Record<string, string>; body: string }>
  ) => {
    const result = await fnHandler(
      {
        httpMethod: req.method,
        headers: req.headers,
        body: req.body && Object.keys(req.body).length > 0 ? JSON.stringify(req.body) : null,
      },
      { allowDefaultCredentials: true }
    );
    if (result.headers) {
      for (const [key, val] of Object.entries(result.headers)) {
        res.setHeader(key, val);
      }
    }
    res.status(result.statusCode).send(result.body);
  };

  app.all('/api/live/token', async (req, res) => {
    const { handleLiveTokenRequest } = await import('./netlify/functions/token.ts');
    await forwardLiveFunction(req, res, handleLiveTokenRequest);
  });

  app.all('/api/live/issue-token', async (req, res) => {
    const { handleLiveTokenRequest } = await import('./netlify/functions/token.ts');
    await forwardLiveFunction(req, res, handleLiveTokenRequest);
  });

  app.all('/api/live/end-class', async (req, res) => {
    const { handler: endClassHandler } = await import('./netlify/functions/end-class.js');
    await forwardLiveFunction(req, res, endClassHandler);
  });

  app.all('/api/live/provision-admin', async (req, res) => {
    const { handleProvisionAdminRequest } = await import('./netlify/functions/provision-admin.ts');
    await forwardLiveFunction(req, res, handleProvisionAdminRequest);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Noorly Global Quran Academy server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
