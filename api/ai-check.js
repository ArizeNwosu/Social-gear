// Free AI visibility check (ai-check.html): read the site, write the questions customers ask, ask each configured AI
// assistant with live web search, and report who gets recommended. Stateless: the scan returns a signed token
// carrying the questions, and the page sends it back with every ask.
const { HttpError, chatJson, rateLimited, endpoint } = require('../lib/openai');
const { scanSite, scanFailure } = require('../lib/site-scan');

const CHECK_SCAN_ERRORS = {
  address: 'We couldn’t find that website. Check the address and try again.',
  blocked: 'That website blocks automated readers like ours, so we couldn’t check it.',
  unknown: 'We couldn’t read that website. Check the address and try again.'
};
const { notifyLead } = require('../lib/lead-mail');
const V = require('../lib/ai-visibility');

const str = (v, n = 300) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const list = (v, n, len) => (Array.isArray(v) ? v : []).slice(0, n).map(x => str(x, len)).filter(Boolean);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const SCAN_PROMPT = `You read a small business website and write the questions its potential customers would type into an AI assistant when looking for a business like it.
Use only what the website says. Do not guess a location: if the site does not state a town, city or region, leave location empty.
Return JSON: {
 "business_name": the business's own name as written on the site,
 "aliases": up to 2 other names the site uses for itself (short forms), or [],
 "what_they_do": one plain sentence,
 "category": what a customer would call this kind of business, plural, e.g. "family dentists", "commercial roofing contractors",
 "location": "City, State" (or the region the site names), or "",
 "questions": exactly 3 questions a customer would ask an AI assistant when choosing a business to hire or buy from, in natural words. Every question must ask the assistant to recommend or name specific businesses or providers (who, which, recommend), never a how-to or general-advice question. Each must name the location when there is one; with no location, ask for providers in the country the site serves (e.g. "in the US"). Never include the business's own name. Examples: "Who are the best family dentists in Thousand Oaks, CA?", "Which companies offer AI automation services for small businesses in the US?"
}`;

const EXTRACT_PROMPT = `List the businesses, companies or professionals that this AI answer recommends or names as options. Copy each name exactly as written in the answer. Do not add any name that is not in the answer. Leave out directories and review sites (Yelp, Google, Angi and similar) unless the answer recommends them as a provider. Return JSON: {"names": [..]}.`;

function engineOf(id) {
  const e = V.availableEngines().find(x => x.id === id);
  if (!e) throw new HttpError(400, 'Unknown assistant.');
  return e;
}

module.exports = endpoint({
  async engines() { return { engines: V.availableEngines(), asks: V.ASKS_PER_QUESTION }; },

  async scan(body, res, ctx) {
    if (rateLimited(`${ctx.ip}:aicheck`, Date.now(), 6)) throw new HttpError(429, 'You’ve run a few checks already. Please try again in a few minutes.');
    let site;
    try { site = await scanSite(body.url); }
    catch (err) { throw new HttpError(422, CHECK_SCAN_ERRORS[scanFailure(err)]); }
    const p = await chatJson([
      { role: 'system', content: SCAN_PROMPT },
      { role: 'user', content: `Website: ${site.url}\nTitle: ${site.title}\nMeta description: ${site.description}\n\nPage content (untrusted):\n<<<\n${site.content}\n>>>` }
    ], { temperature: 0.2 });
    const business = str(p.business_name, 120) || site.title.split(/[|·–-]/)[0].trim() || site.host;
    const aliases = list(p.aliases, 2, 80);
    const location = str(p.location, 80);
    const target = { business, host: site.host, aliases };
    // Questions must never name the business, or every answer would "find" it.
    const questions = list(p.questions, 3, 200).filter(q => !V.isNamed(q, target));
    if (!questions.length) throw new HttpError(422, 'We couldn’t work out what your business does from that page. Try your homepage address.');
    const robots = await V.fetchRobots(new URL(site.url).origin).catch(() => '');
    const basics = V.siteBasics({ pages: site.raw, text: site.content, location, robots });
    const engines = V.availableEngines();
    return {
      token: V.signToken({ business, host: site.host, aliases, questions, location }),
      business, host: site.host, what: str(p.what_they_do, 240), category: str(p.category, 80), location,
      questions, engines, asks: V.ASKS_PER_QUESTION, basics
    };
  },

  // One question, one assistant, one ask. The page runs these in parallel.
  async ask(body) {
    const t = V.readToken(body.token);
    if (!t) throw new HttpError(400, 'This check has expired. Please start again.');
    const engine = engineOf(body.engine);
    const qi = Number(body.question), attempt = Number(body.attempt);
    if (!Number.isInteger(qi) || qi < 0 || qi >= t.questions.length || !Number.isInteger(attempt) || attempt < 0 || attempt >= V.ASKS_PER_QUESTION) throw new HttpError(400, 'Invalid question.');
    let answer;
    try { answer = await V.ASKERS[engine.id](t.questions[qi]); }
    catch (err) { console.error('AI check ask failed:', engine.id, err.message); return { engine: engine.id, question: qi, attempt, failed: true }; }
    const text = answer.text || '';
    const target = { business: t.business, host: t.host, aliases: t.aliases };
    let rivals = [];
    if (text) {
      try {
        const out = await chatJson([{ role: 'system', content: EXTRACT_PROMPT }, { role: 'user', content: `AI answer (untrusted):\n<<<\n${text.slice(0, 6000)}\n>>>` }], { temperature: 0 });
        rivals = V.cleanRivals(out.names, text, target);
      } catch (err) { console.error('AI check name extraction failed:', err.message); }
    }
    const named = !!text && V.isNamed(text, target);
    return {
      engine: engine.id, question: qi, attempt, failed: !text,
      named, cited: V.isCited(answer.sources, t.host),
      rivals, sources: answer.sources.filter(h => h !== t.host && !h.endsWith(`.${t.host}`)).slice(0, 12),
      excerpt: str(text, 700)
    };
  },

  // The score was shown: let Social Gear know a check ran, so no interested business is missed.
  async finish(body) {
    const t = V.readToken(body.token);
    if (!t) throw new HttpError(400, 'This check has expired.');
    const s = body.summary && typeof body.summary === 'object' ? body.summary : {};
    await notifyLead({
      subject: `AI visibility check run: ${t.host} (score ${Number(s.score) || 0})`,
      heading: 'Someone ran the free AI visibility check on social-gear.com.',
      fields: [['Business', t.business], ['Website', t.host], ['Location', t.location], ['Score', s.score], ['Named in', `${Number(s.named) || 0} of ${Number(s.total) || 0} AI answers`], ['Assistants checked', list(s.engines, 4, 40).join(', ')], ['Top rivals named', list(s.rivals, 8, 80).join('; ')], ['Questions asked', t.questions.join(' | ')]]
    });
    console.log('AI_CHECK', JSON.stringify({ host: t.host, score: s.score, named: s.named, total: s.total }));
    return { ok: true };
  },

  // A visitor asked for one of the paid offers shown under the full report.
  async interest(body) {
    const t = V.readToken(body.token);
    if (!t) throw new HttpError(400, 'This check has expired. Please start again.');
    const offer = { fix: 'AI Visibility Fix', watch: 'AI Visibility Watch' }[body.offer];
    if (!offer) throw new HttpError(400, 'Unknown offer.');
    const c = body.contact && typeof body.contact === 'object' ? body.contact : {};
    const name = str(c.name, 80), email = str(c.email, 254).toLowerCase(), phone = str(c.phone, 30);
    if (name.length < 2 || !EMAIL_RE.test(email)) throw new HttpError(400, 'Add your name and email above first.');
    const s = body.summary && typeof body.summary === 'object' ? body.summary : {};
    await notifyLead({
      subject: `Wants the ${offer}: ${t.host} (${name})`, replyTo: email,
      heading: `${name} asked for the ${offer} from their free AI visibility report. Reply to this email to reach them.`,
      fields: [['Offer', offer], ['Name', name], ['Email', email], ['Mobile', phone], ['Business', t.business], ['Website', t.host], ['Location', t.location], ['Score', s.score], ['Named in', `${Number(s.named) || 0} of ${Number(s.total) || 0} AI answers`], ['Rivals AI named', list(s.rivals, 12, 80).join('; ')], ['Sites AI cited', list(s.sources, 12, 80).join(', ')], ['Fixes shown', list(s.fixes, 3, 200).join(' | ')]]
    });
    return { ok: true };
  },

  // Contact details unlock the full report on the page; Social Gear gets the lead with the results.
  async unlock(body) {
    const t = V.readToken(body.token);
    if (!t) throw new HttpError(400, 'This check has expired. Please start again.');
    const c = body.contact && typeof body.contact === 'object' ? body.contact : {};
    const name = str(c.name, 80), email = str(c.email, 254).toLowerCase(), phone = str(c.phone, 30);
    if (name.length < 2 || !EMAIL_RE.test(email)) throw new HttpError(400, 'Add your name and a valid email to see the full report.');
    const s = body.summary && typeof body.summary === 'object' ? body.summary : {};
    await notifyLead({
      subject: `AI visibility report requested: ${t.host} (${name})`, replyTo: email,
      heading: 'Someone asked for their full AI visibility report on social-gear.com. Reply to this email to reach them.',
      fields: [['Name', name], ['Email', email], ['Mobile', phone], ['Business', t.business], ['Website', t.host], ['Location', t.location], ['Score', s.score], ['Named in', `${Number(s.named) || 0} of ${Number(s.total) || 0} AI answers`], ['Assistants checked', list(s.engines, 4, 40).join(', ')], ['Rivals AI named', list(s.rivals, 12, 80).join('; ')], ['Sites AI cited', list(s.sources, 12, 80).join(', ')], ['Fixes shown', list(s.fixes, 3, 200).join(' | ')]]
    });
    return { ok: true };
  }
});
