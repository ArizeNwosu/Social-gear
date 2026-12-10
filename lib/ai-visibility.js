// Free AI visibility check: asks AI assistants (with live web search) the questions a business's customers ask,
// then checks whether the business is named, who is named instead, and which sites the assistants cite.
// Each assistant is used only when its API key is configured, so the page never claims to check one it didn't.
// Site basics are deterministic checks on pages the scan already read; nothing here is AI judgement except
// pulling business names out of an answer, and every name kept must appear word for word in that answer.
const crypto = require('node:crypto');
const { assertPublic } = require('./site-scan');

const ENGINES = [
  { id: 'chatgpt', label: 'ChatGPT', key: 'OPENAI_API_KEY' },
  { id: 'gemini', label: 'Google Gemini', key: 'GEMINI_API_KEY' },
  { id: 'claude', label: 'Claude', key: 'ANTHROPIC_API_KEY' },
  { id: 'perplexity', label: 'Perplexity', key: 'PERPLEXITY_API_KEY' }
];
const availableEngines = (env = process.env) => ENGINES.filter(e => env[e.key]).map(({ id, label }) => ({ id, label }));
const ASKS_PER_QUESTION = 2; // AI answers vary from one ask to the next, so each question is asked twice per assistant
const ASK_TIMEOUT_MS = 45000;

// ---------- Signed check token: the questions are written server-side, so the ask endpoint can't be used as a free AI proxy.
const secret = () => crypto.createHash('sha256').update(`ai-check:${process.env.AI_CHECK_SECRET || process.env.SIGN_SECRET || process.env.OPENAI_API_KEY || 'dev'}`).digest();
function signToken(data, now = Date.now()) {
  const body = Buffer.from(JSON.stringify({ ...data, exp: now + 30 * 60 * 1000 })).toString('base64url');
  return `${body}.${crypto.createHmac('sha256', secret()).update(body).digest('base64url')}`;
}
function readToken(token, now = Date.now()) {
  const [body, sig] = String(token || '').split('.');
  if (!body || !sig) return null;
  const want = crypto.createHmac('sha256', secret()).update(body).digest('base64url');
  if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
  try { const d = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); return d.exp > now ? d : null; } catch { return null; }
}

// ---------- Is the business named?
const norm = s => ` ${String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim()} `;
const SUFFIX = /\b(llc|l l c|inc|incorporated|co|corp|corporation|company|ltd|limited|pllc|pc|lp|llp|group)\b/g;
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };

// Name variants worth matching: the full name, the name without "LLC"/"Inc", and the bare domain ("acmeplumbing.com").
function nameVariants(business, host, aliases = []) {
  const out = new Set();
  for (const n of [business, ...aliases]) {
    const full = norm(n).trim(); if (full.length >= 4) out.add(full);
    const bare = norm(n).replace(SUFFIX, ' ').replace(/\s+/g, ' ').trim(); if (bare.length >= 4) out.add(bare);
  }
  return [...out];
}
function isNamed(text, { business, host, aliases }) {
  const t = norm(text);
  if (host && t.includes(norm(host))) return true;
  if (host && String(text).toLowerCase().includes(host)) return true;
  return nameVariants(business, host, aliases).some(v => t.includes(` ${v} `));
}
const isCited = (sources, host) => !!host && sources.some(s => s === host || s.endsWith(`.${host}`));

// Keep only rival names that appear in the answer itself, and drop the business being checked.
function cleanRivals(names, answer, target) {
  const t = norm(answer), seen = new Set(), out = [];
  for (const raw of Array.isArray(names) ? names : []) {
    const name = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    const n = norm(name).trim();
    if (n.length < 3 || seen.has(n) || !t.includes(` ${n} `)) continue;
    if (isNamed(name, target)) continue;
    seen.add(n); out.push(name);
    if (out.length >= 10) break;
  }
  return out;
}

// ---------- robots.txt: are AI crawlers allowed?
const AI_BOTS = ['GPTBot', 'OAI-SearchBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended'];
// Returns the bots whose group (or, if none, the * group) disallows the whole site.
function blockedBots(robots) {
  const groups = []; let cur = null, lastWasAgent = false;
  for (const rawLine of String(robots || '').split(/\r?\n/)) {
    const line = rawLine.replace(/#.*/, '').trim(); if (!line) continue;
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i); if (!m) continue;
    const field = m[1].toLowerCase(), value = m[2].trim();
    if (field === 'user-agent') {
      if (!lastWasAgent || !cur) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(value.toLowerCase()); lastWasAgent = true;
    } else {
      lastWasAgent = false;
      if (cur && (field === 'disallow' || field === 'allow')) cur.rules.push({ field, value });
    }
  }
  const blocksAll = g => g.rules.some(r => r.field === 'disallow' && r.value === '/') && !g.rules.some(r => r.field === 'allow' && r.value === '/');
  return AI_BOTS.filter(bot => {
    const own = groups.filter(g => g.agents.includes(bot.toLowerCase()));
    const use = own.length ? own : groups.filter(g => g.agents.includes('*'));
    return use.some(blocksAll);
  });
}

async function fetchRobots(origin, fetchImpl = fetch) {
  let url = new URL('/robots.txt', origin);
  for (let hop = 0; hop < 3; hop++) {
    await assertPublic(url.hostname);
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 5000);
    try {
      const res = await fetchImpl(url, { redirect: 'manual', signal: ctrl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SocialGearAICheck/1.0)' } });
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) { url = new URL(res.headers.get('location'), url); if (!/^https?:$/.test(url.protocol)) return ''; continue; }
      if (!res.ok) return '';
      return (await res.text()).slice(0, 200000);
    } catch { return ''; } finally { clearTimeout(t); }
  }
  return '';
}

// ---------- Site basics (up to 30 points). pages: [{ url, html }], text: the readable text the scan kept.
function siteBasics({ pages, text = '', location = '', robots = '' }) {
  const all = pages.map(p => p.html).join('\n'), home = (pages[0] && pages[0].html) || '';
  const blocked = blockedBots(robots);
  const title = ((home.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').trim();
  const hasDesc = /<meta[^>]+(?:name|property)=["'](?:description|og:description)["'][^>]*content=["'][^"']{10,}/i.test(home);
  const city = String(location).split(',')[0].trim();
  const checks = [
    { id: 'crawlers', label: 'AI crawlers can read your site', points: 8, earned: Math.round(8 * (AI_BOTS.length - blocked.length) / AI_BOTS.length),
      detail: blocked.length ? `Your robots.txt blocks ${blocked.join(', ')}.` : 'Your robots.txt doesn’t block the main AI crawlers.',
      fix: 'Allow GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot and Google-Extended in robots.txt.' },
    { id: 'schema', label: 'Business details in structured data', points: 6, earned: /application\/ld\+json/i.test(all) ? 6 : 0,
      detail: /application\/ld\+json/i.test(all) ? 'Structured data was found on the pages we read.' : 'No structured data was found on the pages we read.',
      fix: 'Add LocalBusiness (or Organization) structured data with your name, address, hours and services.' },
    { id: 'title', label: 'Clear page title and description', points: 4, earned: (title && !/^(home|untitled|homepage|index)$/i.test(title) ? 2 : 0) + (hasDesc ? 2 : 0),
      detail: `${title ? `Title: “${title.slice(0, 70)}”.` : 'No page title.'} ${hasDesc ? 'Has a meta description.' : 'No meta description.'}`,
      fix: 'Use your business name plus what you do and where in the title, and a one-sentence description.' },
    { id: 'faq', label: 'Answers to common questions (FAQ)', points: 4, earned: /FAQPage|frequently asked|\bfaqs?\b/i.test(all) ? 4 : 0,
      detail: /FAQPage|frequently asked|\bfaqs?\b/i.test(all) ? 'FAQ content was found.' : 'No FAQ content was found on the pages we read.',
      fix: 'Add an FAQ that answers what customers ask, in plain sentences AI can quote.' },
    { id: 'area', label: 'Says where you work', points: 4, earned: city.length >= 3 && norm(text).includes(norm(city)) ? 4 : 0,
      detail: city.length >= 3 && norm(text).includes(norm(city)) ? `Your site mentions ${city}.` : 'We couldn’t find your town or service area on the pages we read.',
      fix: 'State the towns and areas you serve on your homepage and service pages.' },
    { id: 'proof', label: 'Proof AI can quote', points: 4, earned: /testimonial|reviews?\b|★|\bstars?\b|years of experience|since (19|20)\d\d|clients served|customers served/i.test(text) ? 4 : 0,
      detail: /testimonial|reviews?\b|★|\bstars?\b|years of experience|since (19|20)\d\d|clients served|customers served/i.test(text) ? 'Reviews, testimonials or track record were found.' : 'No reviews, testimonials or track record were found on the pages we read.',
      fix: 'Show reviews, years in business and results as plain text, not only in images or widgets.' }
  ];
  return { checks, earned: checks.reduce((s, c) => s + c.earned, 0), blocked };
}

// ---------- Score: up to 70 points from how often AI names the business, up to 30 from site basics.
function score({ named, total, basics }) {
  const mention = total ? Math.round(70 * named / total) : 0;
  return Math.max(0, Math.min(100, mention + Math.max(0, Math.min(30, Number(basics) || 0))));
}

// ---------- Asking each assistant. Each returns { text, sources: [hostnames] }.
async function timed(url, init) {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), ASK_TIMEOUT_MS);
  try { return await fetch(url, { ...init, signal: ctrl.signal }); } finally { clearTimeout(t); }
}
const uniqHosts = urls => [...new Set(urls.map(hostOf).filter(Boolean))];
// A refused request logs the provider's own reason (e.g. "API not enabled"), never the key.
async function failed(name, res) {
  let why = '';
  try { const j = await res.json(); const e = Array.isArray(j) ? j[0] && j[0].error : j.error; why = e ? [e.status || e.type || e.code, e.message].filter(Boolean).join(': ') : ''; } catch {}
  return new Error(`${name} ${res.status}${why ? ` ${String(why).slice(0, 300)}` : ''}`);
}

async function askChatGPT(question) {
  const res = await timed('https://api.openai.com/v1/responses', {
    method: 'POST', headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: process.env.OPENAI_SEARCH_MODEL || 'gpt-4.1-mini', tools: [{ type: 'web_search' }], input: question })
  });
  if (!res.ok) throw await failed('chatgpt', res);
  const data = await res.json(); let text = ''; const urls = [];
  for (const item of data.output || []) {
    if (item.type !== 'message') continue;
    for (const c of item.content || []) if (c.type === 'output_text') { text += c.text; for (const a of c.annotations || []) if (a.url) urls.push(a.url); }
  }
  return { text, sources: uniqHosts(urls) };
}

async function askGemini(question) {
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const res = await timed(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST', headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: question }] }], tools: [{ google_search: {} }] })
  });
  if (!res.ok) throw await failed('gemini', res);
  const data = await res.json(); const cand = (data.candidates || [])[0] || {};
  const text = ((cand.content && cand.content.parts) || []).map(p => p.text || '').join('');
  // Grounding links are Google redirect URLs; the chunk title carries the source's domain.
  const sources = [...new Set(((cand.groundingMetadata && cand.groundingMetadata.groundingChunks) || []).map(c => c.web && (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(c.web.title || '') ? c.web.title.toLowerCase().replace(/^www\./, '') : hostOf(c.web.uri))).filter(h => h && !/vertexaisearch|googleapis/.test(h)))];
  return { text, sources };
}

let anthropicClient;
async function askClaude(question) {
  if (!anthropicClient) { const Anthropic = require('@anthropic-ai/sdk'); anthropicClient = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, timeout: ASK_TIMEOUT_MS, maxRetries: 1 }); }
  const msg = await anthropicClient.messages.create({
    model: process.env.ANTHROPIC_MODEL || 'claude-opus-5-5', max_tokens: 4000,
    output_config: { effort: 'low' },
    tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 3 }],
    messages: [{ role: 'user', content: question }]
  });
  if (msg.stop_reason === 'refusal') return { text: '', sources: [] };
  return claudeAnswer(msg.content);
}

// Text plus the sites Claude cited. If no sentence carries a citation, fall back to the search results it read.
function claudeAnswer(content) {
  let text = ''; const cited = [], read = [];
  const walk = v => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (!v || typeof v !== 'object') return;
    if (v.type === 'web_search_result' && v.url) read.push(v.url);
    if (v.type === 'web_search_result_location' && v.url) cited.push(v.url);
    for (const k of Object.keys(v)) if (v[k] && typeof v[k] === 'object') walk(v[k]);
  };
  for (const b of content || []) { if (b.type === 'text') text += b.text; walk(b); }
  return { text, sources: uniqHosts(cited.length ? cited : read) };
}

async function askPerplexity(question) {
  const res = await timed('https://api.perplexity.ai/chat/completions', {
    method: 'POST', headers: { Authorization: `Bearer ${process.env.PERPLEXITY_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: process.env.PERPLEXITY_MODEL || 'sonar', messages: [{ role: 'user', content: question }] })
  });
  if (!res.ok) throw await failed('perplexity', res);
  const data = await res.json();
  const text = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
  const urls = [...(data.citations || []), ...((data.search_results || []).map(r => r.url))];
  return { text, sources: uniqHosts(urls) };
}

const ASKERS = { chatgpt: askChatGPT, gemini: askGemini, claude: askClaude, perplexity: askPerplexity };

module.exports = { claudeAnswer, ENGINES, availableEngines, ASKS_PER_QUESTION, signToken, readToken, isNamed, isCited, cleanRivals, blockedBots, fetchRobots, siteBasics, score, ASKERS, hostOf, nameVariants };
