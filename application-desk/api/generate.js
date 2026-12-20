// Server-side bridge between the Application desk page and the Gemini API.
// The Gemini key and the shared password live only in Vercel environment variables:
//   GEMINI_API_KEY   the key from Google AI Studio (required)
//   APP_PASSWORD     the password you give your friends (required)
//   GEMINI_MODEL     optional, defaults to gemini-flash-latest
//   GEMINI_FALLBACK  optional, used when the main model is busy, defaults to gemini-flash-lite-latest
import { createHash, timingSafeEqual } from 'node:crypto';

const API = 'https://generativelanguage.googleapis.com/v1beta/models/';
const MAX_PROMPT = 150000;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 40;
const hits = new Map();

const sha = s => createHash('sha256').update(String(s)).digest();
function passwordOk(given) {
  const want = process.env.APP_PASSWORD;
  return !!want && typeof given === 'string' && timingSafeEqual(sha(given), sha(want));
}

// Best effort only: counts requests per visitor on the instance that serves them.
function tooMany(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < WINDOW_MS);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > MAX_PER_WINDOW;
}

function parseJSON(text) {
  try { return JSON.parse(text); } catch {}
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(text.slice(a, b + 1)); } catch {} }
  return undefined;
}

async function callGemini(model, prompt, temperature, signal) {
  const r = await fetch(API + encodeURIComponent(model) + ':generateContent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json', temperature },
    }),
    signal,
  });
  const body = await r.json().catch(() => ({}));
  return { status: r.status, body };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const send = (code, obj) => res.status(code).json(obj);
  if (req.method !== 'POST') return send(405, { error: 'method' });
  if (!process.env.GEMINI_API_KEY || !process.env.APP_PASSWORD) return send(500, { error: 'not_configured' });

  if (!passwordOk(req.headers['x-desk-password'])) return send(401, { error: 'bad_password' });
  const body = typeof req.body === 'string' ? parseJSON(req.body) || {} : req.body || {};
  if (body.ping) return send(200, { ok: true });

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  if (tooMany(ip)) return send(429, { error: 'rate_limited' });

  const prompt = body.prompt;
  if (typeof prompt !== 'string' || !prompt.trim()) return send(400, { error: 'bad_request' });
  if (prompt.length > MAX_PROMPT) return send(413, { error: 'prompt_too_large' });

  const main = process.env.GEMINI_MODEL || 'gemini-flash-latest';
  const fallback = process.env.GEMINI_FALLBACK || 'gemini-flash-lite-latest';
  const temperature = body.tier === 'default' ? 0.2 : 0.7;

  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 240000);
  res.on && res.on('close', () => { if (!res.writableEnded) ctl.abort(); });
  try {
    let last = null;
    for (const model of [...new Set([main, fallback])]) {
      const { status, body: out } = await callGemini(model, prompt, temperature, ctl.signal);
      last = { status, out };
      // Busy, over quota or missing model: try the next model.
      if (status === 429 || status === 404 || status >= 500) continue;
      if (status === 400 && /API key/i.test(JSON.stringify(out))) return send(500, { error: 'bad_key' });
      if (status !== 200) return send(502, { error: 'upstream', detail: out.error && out.error.message });

      const cand = (out.candidates || [])[0];
      if (!cand || (out.promptFeedback && out.promptFeedback.blockReason) || cand.finishReason === 'SAFETY') return send(422, { error: 'refused' });
      const text = (cand.content && cand.content.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
      const data = parseJSON(text);
      if (data === undefined) return send(502, { error: 'invalid_json' });
      return send(200, { data, model });
    }
    if (last && last.status === 429) return send(429, { error: 'rate_limited' });
    return send(502, { error: 'upstream', detail: last && last.out.error && last.out.error.message });
  } catch (e) {
    if (ctl.signal.aborted) return send(504, { error: 'timeout' });
    return send(502, { error: 'upstream' });
  } finally {
    clearTimeout(timer);
  }
}
