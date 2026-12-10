// The EPOCH Proposal Desk guide (proposals/epoch-projects/proposal-desk.html): voice through OpenAI Realtime, with a
// typed chat as the fallback. Tools run in the browser against the desk's live records; this server only relays the
// conversation, so it never stores or sees more of the desk's data than the tool results the browser sends back.
const GUIDE = require('../lib/desk-guide');
const { HttpError, chatTools, realtimeSecret, endpoint } = require('../lib/openai');
const { trackDemo } = require('../lib/demo-activity');

const DEMO = 'EPOCH Projects Proposal Desk', GUIDE_LABEL = 'Desk guide';
const TRACKED = ['open', 'guide_open', 'question', 'call_start', 'call_end'];

const MAX_MESSAGES = 80;
const MAX_TEXT = 1200, MAX_TOOL_OUTPUT = 6000, MAX_CALLS = 8;

const str = v => typeof v === 'string';

// Accepts user, assistant (optionally with tool calls) and tool messages, in the Chat Completions shape.
function cleanConversation(messages) {
  if (!Array.isArray(messages) || !messages.length || messages.length > MAX_MESSAGES) throw new HttpError(400, 'Invalid conversation.');
  const asked = new Set();
  const out = messages.map(m => {
    if (!m || typeof m !== 'object') throw new HttpError(400, 'Invalid conversation.');
    if (m.role === 'user') {
      if (!str(m.content) || !m.content.trim()) throw new HttpError(400, 'Invalid conversation.');
      return { role: 'user', content: m.content.slice(0, MAX_TEXT) };
    }
    if (m.role === 'assistant') {
      const calls = m.tool_calls == null ? [] : m.tool_calls;
      if (!Array.isArray(calls) || calls.length > MAX_CALLS || (!calls.length && !str(m.content))) throw new HttpError(400, 'Invalid conversation.');
      const clean = calls.map(c => {
        const name = c && c.function && c.function.name, args = c && c.function && c.function.arguments;
        if (!c || !str(c.id) || c.id.length > 80 || !GUIDE.TOOL_NAMES.includes(name) || !str(args) || args.length > 500) throw new HttpError(400, 'Invalid conversation.');
        asked.add(c.id);
        return { id: c.id, type: 'function', function: { name, arguments: args } };
      });
      return clean.length ? { role: 'assistant', content: str(m.content) ? m.content.slice(0, MAX_TEXT) : null, tool_calls: clean } : { role: 'assistant', content: m.content.slice(0, MAX_TEXT) };
    }
    if (m.role === 'tool') {
      if (!str(m.tool_call_id) || !asked.has(m.tool_call_id) || !str(m.content)) throw new HttpError(400, 'Invalid conversation.');
      return { role: 'tool', tool_call_id: m.tool_call_id, content: m.content.slice(0, MAX_TOOL_OUTPUT) };
    }
    throw new HttpError(400, 'Invalid conversation.');
  });
  const last = out[out.length - 1];
  if (last.role === 'assistant') throw new HttpError(400, 'Invalid conversation.');
  return out;
}

module.exports = endpoint({
  // Voice: a short-lived Realtime secret with the guide's instructions and tools.
  async session(body, res, ctx) {
    const secret = await realtimeSecret(ctx, {
      instructions: GUIDE.systemPrompt({ voice: true }), voice: GUIDE.VOICE,
      tools: GUIDE.REALTIME_TOOLS, silenceMs: 600, device: body.device === 'phone' ? 'phone' : 'computer'
    });
    return { ...secret, greeting: GUIDE.GREETING };
  },
  // Typed: one step of the conversation. Returns either a reply or tool calls for the browser to run and send back.
  async reply(body) {
    const messages = cleanConversation(body.messages);
    const out = await chatTools([{ role: 'system', content: GUIDE.systemPrompt({ voice: false }) }, { role: 'assistant', content: GUIDE.GREETING }, ...messages], GUIDE.CHAT_TOOLS);
    const calls = out.tool_calls
      .filter(c => c.type === 'function' && GUIDE.TOOL_NAMES.includes(c.function && c.function.name))
      .slice(0, MAX_CALLS)
      .map(c => ({ id: c.id, name: c.function.name, arguments: c.function.arguments || '{}' }));
    const reply = String(out.content || '').trim().slice(0, 1500);
    if (!calls.length && !reply) throw new HttpError(502, 'The assistant is unavailable right now. Please try again.');
    return { reply, tool_calls: calls };
  },
  // Who is trying the desk: page opened, guide opened, first typed question, voice started/ended, tied to the
  // prospect's link code (?r=alli). Never receives what they asked.
  async track(body) {
    if (!TRACKED.includes(body.event)) throw new HttpError(400, 'Unknown event.');
    return trackDemo({ business: DEMO, receptionist: GUIDE_LABEL, ref: body.ref, event: body.event, device: body.device,
      seconds: body.seconds, first: body.first === true, referrer: String(body.referrer || '').slice(0, 200) });
  }
});

module.exports.cleanConversation = cleanConversation;
