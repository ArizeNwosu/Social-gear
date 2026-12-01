// AI phone receptionist demos (Grace for the Conejo Chamber, Sofia for Stone Supply Co., ...): a live Realtime voice
// call plus the follow-up text summary. Each completed call's details and transcript are emailed to Social Gear.
const RECEPTIONISTS = require('../lib/receptionists');
const { END_CALL_TOOL } = require('../lib/receptionists/common');
const { HttpError, cleanMessages, chatJson, realtimeSecret, endpoint } = require('../lib/openai');
const { notifyLead } = require('../lib/lead-mail');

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
    const result = { message: val('message'), fields: r.summaryFields.map(f => ({ label: f.label, value: val(f.key) })).filter(f => f.value) };
    const caller = val('caller_name') || 'a caller';
    await notifyLead({
      subject: `New call to ${r.receptionist} (${r.business} demo): ${caller}`, replyTo: val('email'),
      heading: `Someone just called ${r.receptionist}, the AI receptionist demo for ${r.business}.`,
      fields: result.fields.map(f => [f.label, f.value]),
      sections: [['Text message they received', result.message], ['Call transcript', transcript]]
    });
    return result;
  }
});
