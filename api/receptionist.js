// AI phone receptionist demos (Grace for the Conejo Chamber, Sofia for Stone Supply Co., ...): a live Realtime voice
// call plus the follow-up text summary. Nothing is stored: the call transcript lives only in the caller's browser.
const RECEPTIONISTS = require('../lib/receptionists');
const { END_CALL_TOOL } = require('../lib/receptionists/common');
const { HttpError, cleanMessages, chatJson, realtimeSecret, endpoint } = require('../lib/openai');

const MAX_TURNS = 60;
const VOICES = ['alloy', 'ash', 'ballad', 'coral', 'echo', 'sage', 'shimmer', 'verse', 'marin', 'cedar'];

function receptionist(body) {
  const r = Object.prototype.hasOwnProperty.call(RECEPTIONISTS, body.business) ? RECEPTIONISTS[body.business] : null;
  if (!r) throw new HttpError(400, 'Unknown business.');
  return r;
}

module.exports = endpoint({
  async session(body, res, ctx) {
    const r = receptionist(body);
    return { ...(await realtimeSecret(ctx, {
      instructions: r.systemPrompt(new Date(), { voice: true }), voice: VOICES.includes(body.voice) ? body.voice : r.voice,
      tools: [END_CALL_TOOL], silenceMs: 500, device: body.device === 'phone' ? 'phone' : 'computer'
    })), greeting: r.greeting, receptionist: r.receptionist };
  },
  async summary(body) {
    const r = receptionist(body);
    const messages = cleanMessages(body.messages, MAX_TURNS);
    const transcript = [`${r.receptionist}: ${r.greeting}`, ...messages.map(m => `${m.role === 'user' ? 'Caller' : r.receptionist}: ${m.content}`)].join('\n');
    const out = await chatJson([{ role: 'system', content: r.summaryPrompt }, { role: 'user', content: `Call transcript:\n${transcript}` }]);
    const val = k => String(out[k] || '').trim().slice(0, 600);
    return { message: val('message'), fields: r.summaryFields.map(f => ({ label: f.label, value: val(f.key) })).filter(f => f.value) };
  }
});
