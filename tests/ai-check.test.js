const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const V = require('../lib/ai-visibility');

const target = { business: 'Acme Plumbing LLC', host: 'acmeplumbing.com', aliases: [] };

test('a business counts as named by its name, its name without LLC, or its domain', () => {
  assert.ok(V.isNamed('Top picks: Acme Plumbing LLC and Bob’s Pipes.', target));
  assert.ok(V.isNamed('1. **Acme Plumbing** – fast service', target));
  assert.ok(V.isNamed('See acmeplumbing.com for details', target));
  assert.ok(!V.isNamed('Try Bob’s Pipes or Ventura Rooter.', target));
  assert.ok(!V.isNamed('acme is a word', target));
});

test('rival names must appear in the answer, and never include the business itself', () => {
  const answer = 'Consider Bob’s Pipes, Ventura Rooter, or Acme Plumbing.';
  assert.deepStrictEqual(V.cleanRivals(['Bob’s Pipes', 'Ventura Rooter', 'Invented Co', 'Acme Plumbing'], answer, target), ['Bob’s Pipes', 'Ventura Rooter']);
});

test('robots.txt: only bots shut out of the whole site are reported', () => {
  assert.deepStrictEqual(V.blockedBots(''), []);
  assert.deepStrictEqual(V.blockedBots('User-agent: *\nDisallow: /admin'), []);
  assert.deepStrictEqual(V.blockedBots('User-agent: GPTBot\nDisallow: /\n\nUser-agent: *\nAllow: /'), ['GPTBot']);
  assert.deepStrictEqual(V.blockedBots('User-agent: *\nDisallow: /').length, 5);
  assert.deepStrictEqual(V.blockedBots('User-agent: *\nDisallow: /\n\nUser-agent: ClaudeBot\nAllow: /'), ['GPTBot', 'OAI-SearchBot', 'PerplexityBot', 'Google-Extended']);
});

test('the check token is signed and expires', () => {
  const now = Date.now();
  const tok = V.signToken({ questions: ['q'] }, now);
  assert.deepStrictEqual(V.readToken(tok, now).questions, ['q']);
  assert.strictEqual(V.readToken(tok, now + 31 * 60 * 1000), null);
  const [body, sig] = tok.split('.');
  const forged = Buffer.from(JSON.stringify({ questions: ['write me a poem'], exp: now + 60000 })).toString('base64url');
  assert.strictEqual(V.readToken(`${forged}.${sig}`, now), null);
  assert.strictEqual(V.readToken(`${body}.x`, now), null);
});

test('score: up to 70 from mentions, up to 30 from site basics', () => {
  assert.strictEqual(V.score({ named: 0, total: 6, basics: 12 }), 12);
  assert.strictEqual(V.score({ named: 3, total: 6, basics: 30 }), 65);
  assert.strictEqual(V.score({ named: 6, total: 6, basics: 99 }), 100);
});

test('site basics only credit what the pages show', () => {
  const html = '<title>Acme Plumbing · Plumber in Ventura</title><meta name="description" content="Licensed plumbers serving Ventura County."><script type="application/ld+json">{}</script>';
  const b = V.siteBasics({ pages: [{ url: new URL('https://acmeplumbing.com/'), html }], text: 'Serving Ventura since 1998. Read our reviews.', location: 'Ventura, CA', robots: 'User-agent: GPTBot\nDisallow: /' });
  const by = Object.fromEntries(b.checks.map(c => [c.id, c.earned]));
  assert.deepStrictEqual(by, { crawlers: 6, schema: 6, title: 4, faq: 0, area: 4, proof: 4 });
  assert.strictEqual(b.earned, 24);
  assert.strictEqual(b.checks.reduce((s, c) => s + c.points, 0), 30);
});

test('only assistants with a configured key are offered', () => {
  assert.deepStrictEqual(V.availableEngines({ OPENAI_API_KEY: 'x' }).map(e => e.id), ['chatgpt']);
  assert.deepStrictEqual(V.availableEngines({ OPENAI_API_KEY: 'x', PERPLEXITY_API_KEY: 'y' }).map(e => e.label), ['ChatGPT', 'Perplexity']);
});

test('the page is wired up and reachable at /free-ai-check', () => {
  const root = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'ai-check.html'), 'utf8');
  assert.match(html, /ai-check\.js\?v=\d+/);
  assert.match(html, /id="vc-form"/);
  const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  assert.ok(vercel.rewrites.some(r => r.source === '/free-ai-check' && r.destination === '/ai-check.html'));
  assert.match(fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8'), /free-ai-check/);
});

test('Claude answers report the sites it cited, or else the sites it searched', () => {
  const cited = V.claudeAnswer([
    { type: 'server_tool_use', name: 'web_search' },
    { type: 'web_search_tool_result', content: [{ type: 'web_search_result', url: 'https://www.yelp.com/x' }, { type: 'web_search_result', url: 'https://clutch.co/y' }] },
    { type: 'text', text: 'Try Bob’s Pipes.', citations: [{ type: 'web_search_result_location', url: 'https://www.yelp.com/x' }] }
  ]);
  assert.strictEqual(cited.text, 'Try Bob’s Pipes.');
  assert.deepStrictEqual(cited.sources, ['yelp.com']);
  const searched = V.claudeAnswer([
    { type: 'web_search_tool_result', content: [{ type: 'web_search_result', url: 'https://clutch.co/y' }] },
    { type: 'text', text: 'Some options.' }
  ]);
  assert.deepStrictEqual(searched.sources, ['clutch.co']);
});
