// AI phone receptionist demos (Grace for the Conejo Chamber, Sofia for Stone Supply Co., ...): a live Realtime voice
// call plus the follow-up text summary. Each completed call's details and transcript are emailed to Social Gear, and
// every step of a visit (opened, call started/ended/completed) is logged per prospect link code (lib/demo-activity.js).
const RECEPTIONISTS = require('../lib/receptionists');
const { END_CALL_TOOL } = require('../lib/receptionists/common');
const { HttpError, cleanMessages, chatJson, realtimeSecret, endpoint } = require('../lib/openai');
const { notifyLead } = require('../lib/lead-mail');
const { trackDemo, cleanRef, isInternal } = require('../lib/demo-activity');

const MAX_TURNS = 60;
// How a call ended. Calls cut short still email what was said, marked so it's clear the caller didn't finish.
const ENDINGS = {
  hangup: { subject: 'New call to', heading: 'Someone just called {who}', label: 'hung up normally' },
  dropped: { subject: 'Call dropped:', heading: 'A call to {who} dropped partway through (connection lost)', label: 'connection dropped mid-call' },
  left: { subject: 'Call cut off:', heading: 'A caller left the page partway through a call to {who} (closed the tab, switched away or locked the phone). This is what was said so far; if they came back and finished, a full call email follows', label: 'caller left the page mid-call' }
};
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
    const ref = cleanRef(body.ref), via = ref ? (isInternal(ref) ? ' [your test]' : ` via link "${ref}"`) : '';
    const ended = ENDINGS[body.ended] ? body.ended : 'hangup', how = ENDINGS[ended];
    await Promise.all([notifyLead({
      subject: `${how.subject} ${r.receptionist} (${r.business} demo): ${caller}${via}`, replyTo: val('email'),
      heading: `${how.heading.replace('{who}', r.receptionist)}, the AI receptionist demo for ${r.business}.`,
      fields: [['Link code', ref || 'none (untracked link)'], ['How the call ended', how.label], ...result.fields.map(f => [f.label, f.value])],
      sections: [['Text message they received', result.message], ['Call transcript', transcript]]
    }), trackDemo({ business: r.business, receptionist: r.receptionist, ref, event: ended === 'hangup' ? 'completed' : 'cut_off', device: body.device, seconds: body.seconds, caller })]);
    return result;
  },
  // Visit and call steps from the demo page, tied to the prospect's link code (?r=...).
  async track(body) {
    const r = receptionist(body);
    if (!['open', 'call_start', 'call_end'].includes(body.event)) throw new HttpError(400, 'Unknown event.');
    return trackDemo({ business: r.business, receptionist: r.receptionist, ref: body.ref, event: body.event, device: body.device,
      seconds: body.seconds, first: body.first === true, referrer: String(body.referrer || '').slice(0, 200) });
  }
});
