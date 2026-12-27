// Free AI business audit: optional website scan, adaptive interview (voice or typed) and a structured report.
const { OPENING, interviewPrompt, FINISH_TOOL, reportPrompt, verifyPrompt, SCAN_PROMPT } = require('../lib/audit-prompts');
const { HttpError, cleanMessages, chatJson, realtimeSecret, endpoint } = require('../lib/openai');
const { saveLead } = require('../lib/leads');
const { scanSite, scanFailure } = require('../lib/site-scan');

const AUDIT_SCAN_ERRORS = {
  address: 'We couldn’t find that website. Check the address, or continue without it.',
  blocked: 'That website blocks automated readers like ours, so we couldn’t read it. You can continue without it.',
  unknown: 'We couldn’t read that website. Check the address, or continue without it.'
};
const { checkSite } = require('../lib/site-checks');

const MAX_TURNS = 80;
const VOICE = () => process.env.OPENAI_AUDIT_VOICE || 'cedar';
const str = (v, n = 600) => String(v ?? '').trim().slice(0, n);
const list = (v, n, len) => (Array.isArray(v) ? v : []).slice(0, n).map(x => str(x, len)).filter(Boolean);
const BUILDS = ['AI chatbot', 'AI voice receptionist', 'Email agent', 'Workflow automation', 'Custom software', 'Website', 'Social media system', 'Team training'];
const fixesOf = body => list(body.fixes, 8, 160);
// Contact details come from the form shown before the report (audit.js), never from the AI. The report needs all three,
// so every completed audit reaches Social Gear with a way to follow up.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
function contactOf(body) {
  const c = body.contact && typeof body.contact === 'object' ? body.contact : {};
  const name = str(c.name, 80), email = str(c.email, 254).toLowerCase(), phone = str(c.phone, 30), digits = phone.replace(/\D/g, '').length;
  return { name: name.length >= 2 ? name : '', email: EMAIL_RE.test(email) ? email : '', phone: digits >= 10 && digits <= 15 ? phone : '' };
}
const OFFERS = ['Free inbox map', 'Team AI map (US$1,500)', 'AI Sherpa (from US$4,500/month)'];

// The client keeps the profile and opening from `scan` and sends them back with each call (no server-side state).
const profileOf = body => str(body.profile, 3000);
const openingOf = body => str(body.opening, 600) || OPENING;

function transcriptOf(body, messages) {
  return [`Sherpa: ${openingOf(body)}`, ...messages.map(m => `${m.role === 'user' ? 'Owner' : 'Sherpa'}: ${m.content}`)].join('\n');
}

module.exports = endpoint({
  async scan(body) {
    let site;
    try { site = await scanSite(body.url); }
    catch (err) { throw new HttpError(422, AUDIT_SCAN_ERRORS[scanFailure(err)]); }
    const signals = Object.entries(site.signals).map(([k, v]) => `${k}: ${Array.isArray(v) ? (v.join(', ') || 'none') : v}`).join('\n');
    // The quick-fix checks run alongside the AI read of the site, so they add little wait.
    const checking = checkSite({ pages: site.raw, signals: site.signals }).catch(err => { console.error('Site checks failed:', err.message); return null; });
    const p = await chatJson([
      { role: 'system', content: SCAN_PROMPT },
      { role: 'user', content: `Website: ${site.url}\nPages read: ${site.pagesRead.join(', ')}\nTitle: ${site.title}\nMeta description: ${site.description}\n\nTechnical signals (combined across all pages read; 'false' means not detected on those pages, not proof it doesn't exist elsewhere):\n${signals}\n\nPage content (untrusted):\n<<<\n${site.content}\n>>>` }
    ], { temperature: 0.3 });
    const profile = [
      `Website: ${site.host}`,
      p.business_name && `Business: ${str(p.business_name, 120)}`,
      p.what_they_do && `What they do: ${str(p.what_they_do, 300)}`,
      p.location && `Location: ${str(p.location, 120)}`,
      list(p.services, 6, 80).length && `Services: ${list(p.services, 6, 80).join('; ')}`,
      p.audience && `Customers: ${str(p.audience, 200)}`,
      p.contact_channels && `How customers reach them: ${str(p.contact_channels, 200)}`,
      list(p.observations, 5, 200).length && `Website observations:\n- ${list(p.observations, 5, 200).join('\n- ')}`
    ].filter(Boolean).join('\n');
    const checks = await checking;
    const ran = checks && !checks.skipped; // skipped: the page was too thin to judge, so show nothing
    const fixes = ran ? checks.findings : [];
    // The interviewer knows what the owner was already shown, so it can build on it instead of repeating it.
    const shown = fixes.length ? `\nQuick website fixes already shown to the owner (do not repeat them; AI opportunities are the focus):\n- ${fixes.map(f => f.title).join('\n- ')}` : '';
    return {
      host: site.host, business: str(p.business_name, 120), profile: profile + shown, opening: str(p.opening, 600) || OPENING,
      ...(ran ? { fixes, fixes_total: checks.total, links_checked: checks.linksChecked, pages_checked: checks.pagesChecked } : {})
    };
  },
  async reply(body) {
    const messages = cleanMessages(body.messages, MAX_TURNS);
    const finish = body.finish === true;
    const system = interviewPrompt({ profile: profileOf(body) }) + (finish ? '\n\nThe person asked to finish now: thank them and set done to true.' : '');
    const out = await chatJson([{ role: 'system', content: system }, { role: 'assistant', content: openingOf(body) }, ...messages]);
    const reply = str(out.reply);
    if (!reply) throw new HttpError(502, 'The assistant is unavailable right now. Please try again.');
    const progress = Math.max(0, Math.min(100, Math.round(Number(out.progress) || 0)));
    return { reply, progress, done: finish || out.done === true || messages.length >= MAX_TURNS - 1 };
  },
  async report(body) {
    const messages = cleanMessages(body.messages, MAX_TURNS);
    if (!messages.some(m => m.role === 'user')) throw new HttpError(400, 'Answer a few questions first.');
    const contact = contactOf(body);
    if (!contact.name || !contact.email || !contact.phone) throw new HttpError(400, 'Add your name, email and mobile number to see your audit.');
    const profile = profileOf(body), transcript = transcriptOf(body, messages);
    const reportModel = process.env.OPENAI_REPORT_MODEL ? { model: process.env.OPENAI_REPORT_MODEL } : {};
    const draft = await chatJson([{ role: 'system', content: reportPrompt(profile) }, { role: 'user', content: `Interview transcript:\n${transcript}` }], { temperature: 0.3, ...reportModel });
    // Second pass: fact-check every claim against the website profile and transcript before anyone sees it.
    let r = draft;
    try {
      const checked = await chatJson([{ role: 'system', content: verifyPrompt(profile) }, { role: 'user', content: `TRANSCRIPT:\n${transcript}\n\nDRAFT:\n${JSON.stringify(draft)}` }], { temperature: 0, ...reportModel });
      if (checked && Array.isArray(checked.opportunities)) r = checked;
      if (Array.isArray(checked?.removed) && checked.removed.length) console.log('Audit fact-check corrections:', checked.removed.length);
    } catch (err) { console.error('Audit fact-check failed, using draft:', err.message); }
    const start = r.recommended_start || {};
    const report = {
      name: contact.name, business: str(r.business, 160), email: contact.email,
      headline: str(r.headline, 300), summary: str(r.summary, 900),
      score: Math.max(0, Math.min(100, Math.round(Number(r.score) || 0))),
      hours_per_week: str(r.hours_per_week, 30),
      opportunities: (Array.isArray(r.opportunities) ? r.opportunities : []).slice(0, 5).map(o => ({
        title: str(o.title, 120), today: str(o.today), solution: str(o.solution),
        build: BUILDS.includes(o.build) ? o.build : 'Workflow automation',
        impact: o.impact === 'High' ? 'High' : 'Medium', hours_saved: str(o.hours_saved, 60)
      })),
      quick_wins: list(r.quick_wins, 3, 300),
      recommended_start: { offer: OFFERS.includes(start.offer) ? start.offer : OFFERS[0], why: str(start.why) },
      first_build: str(r.first_build)
    };
    await saveLead({
      session: str(body.sessionId, 64), status: 'completed', mode: str(body.mode, 10), website: str(body.website, 200), site_fixes: fixesOf(body).join('; '),
      name: report.name, business: report.business, email: report.email, phone: contact.phone, score: report.score, hours_per_week: report.hours_per_week,
      recommended_start: report.recommended_start.offer, headline: report.headline,
      opportunities: report.opportunities.map(o => `${o.title} (${o.build})`).join('; '), transcript
    });
    return report;
  },
  async session(body, res, ctx) {
    return realtimeSecret(ctx, {
      instructions: interviewPrompt({ voice: true, profile: profileOf(body) }) + `\n\nYour scripted opening line was: "${openingOf(body)}"`,
      voice: VOICE(), tools: [FINISH_TOOL], silenceMs: 800, device: body.device === 'phone' ? 'phone' : 'computer'
    });
  },
  // Records visitors who start an audit, and the conversation so far if they leave before the report.
  async lead(body) {
    const status = ['started', 'abandoned'].includes(body.status) ? body.status : null;
    if (!status) throw new HttpError(400, 'Invalid lead.');
    const messages = cleanMessages(Array.isArray(body.messages) ? body.messages.slice(-MAX_TURNS) : [], MAX_TURNS);
    if (status === 'abandoned' && !messages.some(m => m.role === 'user')) return { saved: false };
    await saveLead({ session: str(body.sessionId, 64), status, mode: str(body.mode, 10), website: str(body.website, 200), business: str(body.business, 200), ...contactOf(body), site_fixes: fixesOf(body).join('; '), transcript: messages.length ? transcriptOf(body, messages) : '' });
    return { saved: true };
  }
});
