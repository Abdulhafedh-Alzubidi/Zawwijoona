/* global process */
// Vercel serverless function: Gemini proxy.
// Requires a valid Firebase ID token so strangers cannot burn the Gemini quota.

const MAX_PROMPT_CHARS = 8000;
const RATE_LIMIT = 30; // requests per user per hour (best effort, per instance)
const RATE_WINDOW_MS = 60 * 60 * 1000;
const requestLog = new Map(); // uid -> number[] (timestamps)

export function isRateLimited(uid, now = Date.now()) {
  const recent = (requestLog.get(uid) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= RATE_LIMIT) {
    requestLog.set(uid, recent);
    return true;
  }
  recent.push(now);
  requestLog.set(uid, recent);
  return false;
}

// Verify a Firebase ID token via the Identity Toolkit REST API.
// Returns the uid, or null when the token is missing/invalid.
export async function verifyFirebaseIdToken(idToken, apiKey, fetchFn = fetch) {
  if (!idToken || !apiKey) return null;
  try {
    const res = await fetchFn(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    return data.users?.[0]?.localId || null;
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const firebaseApiKey = process.env.FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY;
  if (!firebaseApiKey) {
    console.error('FIREBASE_API_KEY / VITE_FIREBASE_API_KEY is not set; refusing unauthenticated Gemini access.');
    return res.status(500).json({ error: 'Server is not configured' });
  }

  const authHeader = req.headers?.authorization || req.headers?.Authorization || '';
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  const uid = await verifyFirebaseIdToken(idToken, firebaseApiKey);
  if (!uid) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (isRateLimited(uid)) {
    return res.status(429).json({ error: 'Too many requests, please try again later' });
  }

  const prompt = req.body?.prompt;
  if (typeof prompt !== 'string' || !prompt.trim()) {
    return res.status(400).json({ error: 'Prompt is required' });
  }
  if (prompt.length > MAX_PROMPT_CHARS) {
    return res.status(413).json({ error: 'Prompt is too long' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn('Server-side Gemini API key is missing. Returning simulated response.');
    return res.status(200).json({ simulated: true, text: 'Simulated AI response. Please add GEMINI_API_KEY to your server environment.' });
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
  const payload = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: { maxOutputTokens: 1024 },
  };

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      console.error('Gemini API error status:', response.status);
      return res.status(502).json({ error: 'Failed to generate content' });
    }

    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (text) {
      return res.status(200).json({ text });
    }

    return res.status(502).json({ error: 'Invalid response format from Gemini API' });
  } catch (error) {
    console.error('Error communicating with Gemini:', error?.message);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}
