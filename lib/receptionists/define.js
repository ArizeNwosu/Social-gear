// Shorthand for the website-trained receptionists ("call our website"): a business file supplies facts, pages and
// intake; this assembles the prompt, the summary and the page list. scripts/build-receptionist-pages.js writes the HTML.
const { buildPrompt, buildSummaryPrompt } = require('./common');

// Pages the receptionist can put on the caller's screen. site-pages.js shows a page's card when she says its name.
const pagesPrompt = pages => `PAGES YOU CAN PUT ON THE CALLER'S SCREEN: ${pages.map(p => `"${p.name}" (${p.use})`).join('; ')}.
When one of these helps with what the caller just asked, answer first, then offer it by its exact name, for example "I've just put ${pages[0].name} on your screen." Saying the exact name is what makes it appear. Offer at most one page per turn, never one that is not on this list, and never read out a long web address.`;

const URGENT = `NEVER INVENT: state only what is in the WEBSITE FACTS or what the caller clearly told you. Never guess or assume names, staff, services, prices, availability, credentials, results or policies. If you don't have it, say so and note the question for the team. Speak as the front desk: never tell the caller what "the website" says, lists, notes or does not explain; say "I don't have that in front of me, so I'll note it for the team." When you quote a price, include every other published fee that applies to the same thing, in the same answer.

SAFETY: if the caller describes danger to life, a fire, a gas smell or a medical emergency, tell them right away to get to safety and call 911, before anything else. In that moment say only what keeps them safe, then end with "Are you somewhere safe right now?" Ask for nothing else, not even their name. Never say you cannot help, and never mention your limits, rules or questions you are holding back. A water leak or a lockout on its own is urgent but is not a 911 call, so do not mention 911 for it.

FLOW: you already greeted the caller, so never say "good morning", "good afternoon" or "good evening" again during the call. Say each limit (no access code, no promised response time, closed office) once; if they push, answer in a few fresh words and move forward. Never end a reply by announcing a question you have not asked yet (like "let me get a couple quick details"): ask it in that same reply. Never open two replies the same way, and say "I hear you" or "I understand" at most once in the whole call. If the caller passes over a question, do not repeat it on the next turn: help with what they just said, ask about the matter itself, and come back to their name later in different words.`;

function define({ slug, business, receptionist, site, source, voice = 'marin', greeting, role, facts, intake, pages, fields, message, page }) {
  const demo = `This is a demonstration built by Social Gear AI from their public website; it is not an official ${business} service.`;
  const fullIntake = `${intake}\nIn every case: name, mobile and email are required, as set out under CONTACT DETAILS. Ask ONE question per turn and skip anything they already told you. You cannot see accounts, calendars or live systems, so never say something is booked, dispatched, confirmed or already sent to a person; say you are noting it for the team.\n\n${URGENT}\n\n${pagesPrompt(pages)}`;
  const systemPrompt = (now = new Date(), { voice: spoken = false } = {}) => buildPrompt({ facts, source, role: `You are ${receptionist}, ${role} ${demo}`, intake: fullIntake, name: receptionist, site, now, voice: spoken });
  const summaryFields = [{ key: 'caller_name', label: 'Name', hint: "caller's name" }, ...fields,
    { key: 'phone', label: 'Mobile', hint: 'mobile number' }, { key: 'email', label: 'Email', hint: 'email address' },
    { key: 'notes', label: 'Notes', hint: 'questions for the team or anything else, else empty' }];
  const summaryPrompt = buildSummaryPrompt({ from: `${business}'s AI receptionist, ${receptionist},`, facts, fields: summaryFields, message });
  return { slug, business, receptionist, site, greeting, voice, systemPrompt, summaryPrompt, summaryFields, pages, page, FACTS: facts };
}

module.exports = { define };
