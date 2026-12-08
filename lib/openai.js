// Shared OpenAI helpers for the voice demos (chat, Whisper transcription, text-to-speech) and request guards.
const OPENAI = 'https://api.openai.com/v1';
const CHAT_MODEL = () => process.env.OPENAI_CHAT_MODEL || 'gpt-4.1-mini';
const MAX_CHARS = 1200;
const LIMIT = 150, WINDOW_MS = 10 * 60 * 1000;
const hits = new Map();

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }

function rateLimited(ip, now = Date.now(), limit = LIMIT) {
  const recent = (hits.get(ip) || []).filter(t => now - t < WINDOW_MS);
  recent.push(now); hits.set(ip, recent);
  return recent.length > limit;
}

function allowedOrigin(origin) {
  if (!origin) return true;
  try {
    const { hostname } = new URL(origin);
    return hostname === 'social-gear.com' || hostname.endsWith('.social-gear.com') || hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('.vercel.app');
  } catch { return false; }
}

function cleanMessages(messages, maxTurns) {
  if (!Array.isArray(messages) || messages.length > maxTurns) throw new HttpError(400, 'Invalid conversation.');
  return messages.map(m => {
    if (!m || !['user', 'assistant'].includes(m.role) || typeof m.content !== 'string') throw new HttpError(400, 'Invalid conversation.');
    return { role: m.role, content: m.content.slice(0, MAX_CHARS) };
  });
}

async function openai(path, init) {
  const res = await fetch(`${OPENAI}${path}`, { ...init, headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, ...(init.headers || {}) } });
  if (!res.ok) { console.error('OpenAI request failed:', path, res.status); throw new HttpError(502, 'The assistant is unavailable right now. Please try again.'); }
  return res;
}

async function chatJson(messages, { temperature = 0.5, model = CHAT_MODEL() } = {}) {
  const res = await openai('/chat/completions', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, temperature, response_format: { type: 'json_object' }, messages })
  });
  const data = await res.json();
  try { return JSON.parse(data.choices[0].message.content); } catch { throw new HttpError(502, 'The assistant is unavailable right now. Please try again.'); }
}

// One chat turn that may call tools. Returns the assistant message: { content, tool_calls }.
async function chatTools(messages, tools, { temperature = 0.3, model = CHAT_MODEL() } = {}) {
  const res = await openai('/chat/completions', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, temperature, messages, tools, tool_choice: 'auto', parallel_tool_calls: true })
  });
  const data = await res.json();
  const msg = data.choices && data.choices[0] && data.choices[0].message;
  if (!msg) throw new HttpError(502, 'The assistant is unavailable right now. Please try again.');
  return { content: msg.content || '', tool_calls: msg.tool_calls || [] };
}

const REALTIME_MODEL =() => process.env.OPENAI_REALTIME_MODEL || 'gpt-realtime-2.1';
const TRANSCRIBE_MODEL = () => process.env.OPENAI_TRANSCRIBE_MODEL || 'whisper-1';
const SESSION_LIMIT = 20;
const VAD_THRESHOLD = () => Math.min(0.9, Math.max(0.3, Number(process.env.OPENAI_VAD_THRESHOLD) || 0.6));

// Mints a short-lived Realtime client secret so the browser can talk to OpenAI directly over WebRTC.
// The real API key never leaves the server; the secret only works to start a session within 60 seconds.
async function realtimeSecret(ctx, { instructions, voice, tools = [], silenceMs = 500, device = 'computer' }) {
  if (rateLimited(`${ctx.ip}:session`, Date.now(), SESSION_LIMIT)) throw new HttpError(429, 'Too many calls. Please try again in a few minutes.');
  const res = await openai('/realtime/client_secrets', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      expires_after: { anchor: 'created_at', seconds: 60 },
      session: {
        type: 'realtime', model: REALTIME_MODEL(), instructions,
        audio: {
          input: {
            noise_reduction: { type: device === 'phone' ? 'near_field' : 'far_field' },
            transcription: { model: TRANSCRIBE_MODEL(), language: 'en' },
            // Plain silence detection replies ~0.5s after the person stops; the threshold ignores quiet background noise.
            // If a reply was triggered by noise after all, the browser cancels and erases it (see realtime.js).
            turn_detection: { type: 'server_vad', threshold: VAD_THRESHOLD(), prefix_padding_ms: 300, silence_duration_ms: silenceMs, interrupt_response: true, create_response: true }
          },
          output: { voice }
        },
        tools, tool_choice: 'auto'
      }
    })
  });
  const data = await res.json();
  if (!data.value) throw new HttpError(502, 'The line is busy right now. Please try again.');
  return { secret: data.value, expires_at: data.expires_at, vad: { threshold: VAD_THRESHOLD(), silenceMs } };
}

// Wraps a handler with method/origin/rate-limit/key checks and consistent error responses.
function endpoint(actions) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (req.method !== 'POST') throw new HttpError(405, 'Method not allowed');
      if (!allowedOrigin(req.headers.origin)) throw new HttpError(403, 'Forbidden');
      const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
      if (rateLimited(ip)) throw new HttpError(429, 'Too many requests. Please try again in a few minutes.');
      if (!process.env.OPENAI_API_KEY) throw new HttpError(503, 'This demo is not configured yet.');
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      const action = Object.prototype.hasOwnProperty.call(actions, body.action) ? actions[body.action] : null;
      if (!action) throw new HttpError(400, 'Unknown action.');
      const out = await action(body, res, { ip });
      if (!res.headersSent && !res.writableEnded) return res.status(200).json(out);
    } catch (err) {
      const status = err instanceof HttpError ? err.status : (err instanceof SyntaxError ? 400 : 500);
      if (status === 500) console.error('Assistant endpoint error:', err.message);
      return res.status(status).json({ error: status === 500 ? 'Something went wrong.' : err.message });
    }
  };
}

module.exports = { HttpError, rateLimited, allowedOrigin, cleanMessages, chatJson, chatTools, realtimeSecret, endpoint, hits };
