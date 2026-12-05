import 'dotenv/config';
import express from 'express';
import fs from 'fs';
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

// Lightweight in-memory sliding-window rate limiter
const rateLimitBuckets = new Map<string, number[]>();

function isRateLimited(bucketKey: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const timestamps = (rateLimitBuckets.get(bucketKey) || []).filter((ts) => now - ts < windowMs);
  if (timestamps.length >= maxRequests) {
    rateLimitBuckets.set(bucketKey, timestamps);
    return true;
  }
  timestamps.push(now);
  rateLimitBuckets.set(bucketKey, timestamps);
  return false;
}

function getClientIp(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function sanitizeFloatingAiText(text: string): string {
  return text
    .replace(/\*\*/g, '')
    // Redact any international or mobile phone numbers while keeping prices/dates intact
    .replace(/\+\d{1,3}(?:[\s.-]?\d){7,13}/g, ACADEMY_SUPPORT_CONTACTS.email)
    .replace(/\b03\d{2}[\s.-]?\d{7}\b/g, ACADEMY_SUPPORT_CONTACTS.email)
    .replace(/\b07\d{3}[\s.-]?\d{6}\b/g, ACADEMY_SUPPORT_CONTACTS.email)
    .trim();
}

function readFirebaseAppletConfig(): { projectId?: string; firestoreDatabaseId?: string } {
  try {
    const configPath = path.join(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf-8'));
    }
  } catch {
    // Fallback to environment defaults
  }
  return {};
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
  app.use(express.json({ limit: '64kb' }));

  const handleHelpAiAsk = async (req: express.Request, res: express.Response) => {
    try {
      const clientIp = getClientIp(req);
      if (isRateLimited(`help-ai:${clientIp}`, 25, 60_000)) {
        res.status(429).json({
          error: 'Too many requests. Please wait a minute before asking another question.',
        });
        return;
      }

      const question = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 600) : '';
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
                `${turn.role === 'assistant' ? 'Assistant' : 'User'}: ${String(turn.text || '').slice(0, 400)}`
              )
              .join('\n') + `\nUser: ${question}`
          : question;

      const rawText = await generateAcademyAiAnswerWithRetry(ai, conversationContext, question);
      const postCheck = checkRestrictedPersonalOrAdminQuery(rawText);

      if (postCheck.blocked) {
        res.json({
          answer:
            postCheck.refusalMessage ||
            'For privacy and security reasons, personal and administrative details are strictly confidential and protected.',
          blockedByPrivacyGuard: true,
          category: 'SECURITY_GUARD',
        });
        return;
      }

      res.json({
        answer:
          rawText ||
          'I am here to help with any questions about Noorly Global Quran Academy courses, classes, worship tools, and tuition fees.',
        blockedByPrivacyGuard: false,
        category: 'AI_ASSISTANT',
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unable to reach the AI Help Assistant right now.';
      res.status(500).json({ error: message });
    }
  };

  app.post('/api/help-ai-ask', handleHelpAiAsk);
  app.post('/api/live/help-ai-ask', handleHelpAiAsk);

  // Public 3-Day Free Trial Lead Delivery (Writes via Firebase Admin SDK so unauthenticated visitors reach Admin)
  app.post('/api/live/trial-lead', async (req, res) => {
    try {
      const clientIp = getClientIp(req);
      if (isRateLimited(`trial-lead:${clientIp}`, 6, 10 * 60_000)) {
        res.status(429).json({ error: 'Too many trial submissions. Please try again shortly.' });
        return;
      }

      const studentName = String(req.body?.studentName || '').trim().slice(0, 120);
      const phone = String(req.body?.phone || '').trim().slice(0, 40);
      const email = String(req.body?.email || '').trim().slice(0, 120);
      const courseTrack = String(req.body?.courseTrack || '16-Line Tajweed-ul-Quran').trim().slice(0, 120);

      if (!studentName || (!phone && !email)) {
        res.status(400).json({ error: 'Student name and contact phone or email are required.' });
        return;
      }

      const rawId = String(req.body?.id || `TRL-${Math.floor(100 + Math.random() * 899)}`)
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 40);

      const leadPayload = {
        name: studentName,
        studentName,
        phone,
        email,
        country: String(req.body?.country || 'Global').trim().slice(0, 80),
        course: courseTrack,
        courseTrack,
        tutorPref: String(req.body?.tutorPref || 'Any Available Senior Tutor').trim().slice(0, 80),
        preferredSlot: String(req.body?.preferredSlot || '3 Days/wk • 30 mins').trim().slice(0, 120),
        assignedTutor: String(req.body?.assignedTutor || 'Unassigned').trim().slice(0, 120),
        status: 'Pending Assignment',
        createdAt: new Date().toISOString().slice(0, 10),
        updatedAt: new Date().toISOString(),
      };

      try {
        const { getApps, initializeApp } = await import('firebase-admin/app');
        const { getFirestore } = await import('firebase-admin/firestore');
        const appletCfg = readFirebaseAppletConfig();
        const adminApp =
          getApps()[0] ||
          initializeApp(appletCfg.projectId ? { projectId: appletCfg.projectId } : undefined);
        const adminDb = appletCfg.firestoreDatabaseId
          ? getFirestore(adminApp, appletCfg.firestoreDatabaseId)
          : getFirestore(adminApp);

        await adminDb.collection('trial_leads').doc(rawId).set(leadPayload, { merge: true });
        res.json({ ok: true, id: rawId, persisted: 'firestore_admin' });
      } catch {
        // Graceful fallback when local preview runs without GCP service credentials
        res.json({ ok: true, id: rawId, persisted: 'local_fallback' });
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unable to submit trial lead.';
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
    try {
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
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Live function execution failed.';
      res.status(500).json({ error: message });
    }
  };

  app.all('/api/live/token', async (req, res) => {
    try {
      const { handleLiveTokenRequest } = await import('./netlify/functions/token.ts');
      await forwardLiveFunction(req, res, handleLiveTokenRequest);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Token service unavailable.';
      res.status(500).json({ error: message });
    }
  });

  app.all('/api/live/issue-token', async (req, res) => {
    try {
      const { handleLiveTokenRequest } = await import('./netlify/functions/token.ts');
      await forwardLiveFunction(req, res, handleLiveTokenRequest);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Token service unavailable.';
      res.status(500).json({ error: message });
    }
  });

  app.all('/api/live/end-class', async (req, res) => {
    try {
      const { handler: endClassHandler } = await import('./netlify/functions/end-class.js');
      await forwardLiveFunction(req, res, endClassHandler);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'End-class service unavailable.';
      res.status(500).json({ error: message });
    }
  });

  app.all('/api/live/provision-admin', async (req, res) => {
    try {
      const { handleProvisionAdminRequest } = await import('./netlify/functions/provision-admin.ts');
      await forwardLiveFunction(req, res, handleProvisionAdminRequest);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Admin provisioning unavailable.';
      res.status(500).json({ error: message });
    }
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