// Chamber receptionist demo ("Grace"): a live Realtime voice call plus the follow-up text summary.
// Nothing is stored: the call transcript lives only in the caller's browser.
const { GREETING, systemPrompt, SUMMARY_PROMPT, END_CALL_TOOL } = require('../lib/chamber-knowledge');
const { cleanMessages, chatJson, realtimeSecret, endpoint } = require('../lib/openai');

const MAX_TURNS = 60;
const VOICE = () => process.env.OPENAI_GRACE_VOICE || 'marin';
const VOICES = ['alloy', 'ash', 'ballad', 'coral', 'echo', 'sage', 'shimmer', 'verse', 'marin', 'cedar'];

module.exports = endpoint({
  async session(body, res, ctx) {
    return { ...(await realtimeSecret(ctx, {
      instructions: systemPrompt(new Date(), { voice: true }), voice: VOICES.includes(body.voice) ? body.voice : VOICE(), tools: [END_CALL_TOOL], silenceMs: 500, device: body.device === 'phone' ? 'phone' : 'computer'
    })), greeting: GREETING };
  },
  async summary(body) {
    const messages = cleanMessages(body.messages, MAX_TURNS);
    const transcript = [`Grace: ${GREETING}`, ...messages.map(m => `${m.role === 'user' ? 'Caller' : 'Grace'}: ${m.content}`)].join('\n');
    const out = await chatJson([{ role: 'system', content: SUMMARY_PROMPT }, { role: 'user', content: `Call transcript:\n${transcript}` }]);
    const field = k => String(out[k] || '').trim().slice(0, 600);
    return Object.fromEntries(['caller_name', 'business', 'employees', 'phone', 'email', 'interest', 'dues', 'notes', 'message'].map(k => [k, field(k)]));
  }
});
