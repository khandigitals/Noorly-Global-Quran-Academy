import fs from 'fs';
import path from 'path';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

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
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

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

function readFirebaseAppletConfig(): { projectId?: string; firestoreDatabaseId?: string } {
  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(__dirname, '../../firebase-applet-config.json'),
  ];
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      }
    } catch {
      // Try next candidate
    }
  }
  return {};
}

function getAdminFirestore() {
  const appletCfg = readFirebaseAppletConfig();
  const projectId = process.env.FIREBASE_PROJECT_ID || appletCfg.projectId;
  const databaseId = process.env.FIREBASE_DATABASE_ID || appletCfg.firestoreDatabaseId;

  let app = getApps()[0];
  if (!app) {
    const serviceAccountRaw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (serviceAccountRaw) {
      const parsed = JSON.parse(serviceAccountRaw);
      if (typeof parsed.private_key === 'string') {
        parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
      }
      app = initializeApp({
        credential: cert(parsed),
        projectId: parsed.project_id || projectId,
      });
    } else if (process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY && projectId) {
      app = initializeApp({
        credential: cert({
          projectId,
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
          privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
        }),
        projectId,
      });
    } else {
      app = initializeApp(projectId ? { projectId } : undefined);
    }
  }

  return databaseId ? getFirestore(app, databaseId) : getFirestore(app);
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
    if (isRateLimited(`netlify-trial:${clientIp}`, 6, 10 * 60_000)) {
      return {
        statusCode: 429,
        headers: JSON_HEADERS,
        body: JSON.stringify({ error: 'Too many trial submissions. Please try again shortly.' }),
      };
    }

    const payload = event.body ? JSON.parse(event.body) : {};
    const studentName = String(payload?.studentName || '').trim().slice(0, 120);
    const phone = String(payload?.phone || '').trim().slice(0, 40);
    const email = String(payload?.email || '').trim().slice(0, 120);
    const courseTrack = String(payload?.courseTrack || '16-Line Tajweed-ul-Quran').trim().slice(0, 120);

    if (!studentName || (!phone && !email)) {
      return {
        statusCode: 400,
        headers: JSON_HEADERS,
        body: JSON.stringify({ error: 'Student name and contact phone or email are required.' }),
      };
    }

    const rawId = String(payload?.id || `TRL-${Math.floor(100 + Math.random() * 899)}`)
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 40);

    const leadDoc = {
      name: studentName,
      studentName,
      phone,
      email,
      country: String(payload?.country || 'Global').trim().slice(0, 80),
      course: courseTrack,
      courseTrack,
      tutorPref: String(payload?.tutorPref || 'Any Available Senior Tutor').trim().slice(0, 80),
      preferredSlot: String(payload?.preferredSlot || '3 Days/wk • 30 mins').trim().slice(0, 120),
      assignedTutor: String(payload?.assignedTutor || 'Unassigned').trim().slice(0, 120),
      status: 'Pending Assignment',
      createdAt: new Date().toISOString().slice(0, 10),
      updatedAt: new Date().toISOString(),
    };

    const adminDb = getAdminFirestore();
    await adminDb.collection('trial_leads').doc(rawId).set(leadDoc, { merge: true });

    return {
      statusCode: 200,
      headers: JSON_HEADERS,
      body: JSON.stringify({ ok: true, id: rawId, persisted: 'firestore_admin' }),
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unable to submit trial lead.';
    return {
      statusCode: 500,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: message }),
    };
  }
}