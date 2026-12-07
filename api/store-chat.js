// AI store-chat demos (the Jessicurl Curl Guide, ...): typed product advice grounded in the store's public website.
// Product cards come from the store catalog, not the model. Each finished chat's transcript is emailed to Social Gear.
const STORES = require('../lib/store-chats');
const { HttpError, cleanMessages, chatJson, endpoint } = require('../lib/openai');
const { notifyLead } = require('../lib/lead-mail');

const MAX_TURNS = 40;

function store(body) {
  const s = Object.prototype.hasOwnProperty.call(STORES, body.store) ? STORES[body.store] : null;
  if (!s) throw new HttpError(400, 'Unknown store.');
  return s;
}

function transcriptOf(s, messages) {
  return [`${s.assistant}: ${s.greeting}`, ...messages.map(m => `${m.role === 'user' ? 'Shopper' : s.assistant}: ${m.content}`)].join('\n');
}

module.exports = endpoint({
  async reply(body) {
    const s = store(body);
    const messages = cleanMessages(body.messages, MAX_TURNS);
    if (!messages.length || messages[messages.length - 1].role !== 'user') throw new HttpError(400, 'Invalid conversation.');
    const out = await chatJson([{ role: 'system', content: s.systemPrompt() + (s.shopperNote ? s.shopperNote(messages) : '') }, { role: 'assistant', content: s.greeting }, ...messages], { temperature: 0.4 });
    const reply = String(out.reply || '').trim().slice(0, 900);
    if (!reply) throw new HttpError(502, 'The assistant is unavailable right now. Please try again.');
    const handles = [...new Set((Array.isArray(out.products) ? out.products : []).map(String))];
    return { reply, products: handles.map(s.card).filter(Boolean).slice(0, 4) };
  },
  // Called when the shopper leaves or resets the chat; conversations with no shopper message are not sent.
  async end(body) {
    const s = store(body);
    const messages = cleanMessages(body.messages, MAX_TURNS);
    if (!messages.some(m => m.role === 'user')) return { ok: true };
    await notifyLead({
      subject: `New chat with the ${s.business} ${s.assistant} demo`,
      heading: `Someone just chatted with the ${s.assistant}, the AI store chat demo for ${s.business}.`,
      fields: [['Shopper messages', messages.filter(m => m.role === 'user').length]],
      sections: [['Chat transcript', transcriptOf(s, messages)]]
    });
    return { ok: true };
  }
});
