const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { render, built } = require('../scripts/build-receptionist-pages');

test('website receptionists: pages on disk match the generator', () => {
  assert.ok(built.length >= 2);
  for (const r of built) assert.equal(fs.readFileSync(path.join(__dirname, '..', 'proposals', `${r.slug}.html`), 'utf8'), render(r), `${r.slug}: run node scripts/build-receptionist-pages.js`);
});

test('website receptionists: prompt is grounded, safe, and can name every page', () => {
  for (const r of built) {
    const prompt = r.systemPrompt(new Date(), { voice: true });
    assert.match(prompt, /^WEBSITE FACTS/, r.slug); assert.match(prompt, /call 911/, r.slug); assert.match(prompt, /NEVER INVENT/, r.slug); assert.match(prompt, /UNCLEAR AUDIO/, r.slug);
    const contact = r.page.phone || r.page.email; assert.ok(contact && r.FACTS.includes(contact), `${r.slug}: phone (or email, when no phone is published) on the page is in the facts`);
    const names = r.pages.map(p => p.name.toLowerCase());
    assert.equal(new Set(names).size, names.length, r.slug);
    for (const p of r.pages) { assert.match(p.url, /^https:\/\//); assert.ok(prompt.includes(`"${p.name}"`), p.name); }
  }
});
