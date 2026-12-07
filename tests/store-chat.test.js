const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function call(handler, body, headers = {}) {
  return new Promise(resolve => {
    const res = { headers: {}, statusCode: 0, headersSent: false, writableEnded: false,
      setHeader(k, v) { this.headers[k] = v; }, status(c) { this.statusCode = c; return this; },
      json(o) { this.writableEnded = true; resolve({ status: this.statusCode, body: o }); return this; } };
    handler({ method: 'POST', headers: { 'x-forwarded-for': `ip-${Math.random()}`, ...headers }, body }, res);
  });
}

const STORES = require('../lib/store-chats');
const jc = STORES.jessicurl;

test('store chat prompt grounds every answer in the site and never invents', () => {
  const p = jc.systemPrompt(new Date('2026-12-06T20:00:00Z'));
  assert.match(p, /Today is Sunday, December 6, 2026/);
  assert.match(p, /answer ONLY from the STORE FACTS and CATALOG/);
  assert.match(p, /Never invent, guess or assume anything/);
  assert.match(p, /Never put words in the shopper's mouth/);
  assert.match(p, /not an official Jessicurl service/);
  for (const prod of jc.CATALOG.products) assert.ok(p.includes(`[${prod.handle}]`), prod.handle);
  assert.doesNotMatch(p, /reviews\)|total reviews|\d\.\d+ \/ 5/); // no review counts or star ratings
});

test('store chat builds a routine per hair type instead of a generic collection', () => {
  const p = jc.systemPrompt();
  for (const t of ['Type 1', 'Type 2A', 'Type 2B', 'Type 2C', 'Type 3A', 'Type 3B', 'Type 3C', 'Type 4']) assert.match(p, new RegExp(`- ${t}[ :(]`), t);
  assert.match(p, /Lead with the individual products, not a collection/);
  assert.match(p, /never fall back on a generic answer/);
  assert.match(p, /up to 4 catalog products you recommended in this reply, in routine order/);
});

test('store chat offers no collection for straight hair and never assumes hair traits', () => {
  const p = jc.systemPrompt();
  assert.match(p, /Type 1 \(straight\)[^\n]*No collection either/);
  assert.match(p, /A specific type always outranks a pattern word/);
  assert.match(p, /never call it thick, fine, coarse, dry, porous or damaged unless they said so/);
});

test('server looks up the shopper\'s stated curl type so a pattern word cannot override it', () => {
  const note = t => jc.shopperNote([{ role: 'user', content: t }]);
  assert.match(note('I have 2C waves that get frizzy'), /Type 2C: Hair Cleansing Cream; Too Shea!/);
  assert.match(note('my 4c hair is so dry'), /Type 4 \(4A-4C\): Hair Cleansing Cream/);
  assert.match(note('fine 3a curls'), /Type 3A: Gentle Lather Shampoo/);
  assert.doesNotMatch(note('fine 3a curls'), /not said their strand texture/);
  assert.match(note('I have 2C waves'), /not said their strand texture/);
  assert.doesNotMatch(note('do you sell a 2 oz size?'), /curl type/);
  assert.match(jc.shopperNote([{ role: 'user', content: 'I have 3B curls' }, { role: 'assistant', content: 'Type 2A is different' }, { role: 'user', content: 'sorry, I meant 3C' }]), /Type 3C:/);
});

test('catalog has real products only, with prices and links', () => {
  const handles = jc.CATALOG.products.map(p => p.handle);
  assert.ok(handles.includes('spiralicious-styling-gel') && handles.includes('starter-sample-pack'));
  for (const bad of ['cleanse-condition', '32-oz-pump', 'deep-conditioning-treatment-copy-1']) assert.ok(!handles.includes(bad), bad);
  for (const p of jc.CATALOG.products) { assert.match(p.from, /^\d+\.\d\d$/); assert.ok(Number(p.from) > 0, p.handle); }
  assert.equal(jc.card('nope'), null || undefined);
  assert.equal(jc.card('spiralicious-styling-gel').url, 'https://jessicurl.com/products/spiralicious-styling-gel');
});

test('page greeting matches the server greeting used in transcripts', () => {
  const html = fs.readFileSync(path.join(__dirname, '../proposals/jessicurl.html'), 'utf8');
  const g = html.match(/data-greeting="([^"]*)"/)[1].replace(/&#39;/g, "'");
  assert.equal(g, jc.greeting);
  assert.match(html, /data-store="jessicurl"/);
});

test('reply returns the model text and catalog cards, dropping unknown products', async () => {
  process.env.OPENAI_API_KEY = 'test';
  let sent;
  global.fetch = async (url, init) => { sent = JSON.parse(init.body); return Response.json({ choices: [{ message: { content: JSON.stringify({ reply: 'Try Spiralicious!', products: ['spiralicious-styling-gel', 'made-up-gel', 'spiralicious-styling-gel'] }) } }] }); };
  const api = require('../api/store-chat');
  const r = await call(api, { action: 'reply', store: 'jessicurl', messages: [{ role: 'user', content: 'frizzy 3B curls' }] });
  assert.equal(r.status, 200);
  assert.equal(r.body.reply, 'Try Spiralicious!');
  assert.deepEqual(r.body.products.map(p => p.handle), ['spiralicious-styling-gel']);
  assert.equal(r.body.products[0].from, '8.80');
  assert.equal(sent.messages[0].role, 'system');
  assert.match(sent.messages[0].content, /ABOUT THIS SHOPPER\n[^\n]*Type 3B: Hair Cleansing Cream; Too Shea!/);
  assert.equal(sent.messages[1].content, jc.greeting);
  assert.equal((await call(api, { action: 'reply', store: 'nope', messages: [{ role: 'user', content: 'hi' }] })).status, 400);
  assert.equal((await call(api, { action: 'reply', store: 'jessicurl', messages: [] })).status, 400);
  assert.equal((await call(api, { action: 'reply', store: 'jessicurl', messages: [{ role: 'user', content: 'hi' }] }, { origin: 'https://evil.example' })).status, 403);
});

test('end emails the transcript only when the shopper said something', async () => {
  process.env.OPENAI_API_KEY = 'test';
  const mail = require('../lib/sign-mail');
  const sentMail = [];
  const orig = mail.sendMail; mail.sendMail = async m => { sentMail.push(m); };
  try {
    const api = require('../api/store-chat');
    assert.equal((await call(api, { action: 'end', store: 'jessicurl', messages: [] })).status, 200);
    assert.equal(sentMail.length, 0);
    await call(api, { action: 'end', store: 'jessicurl', messages: [{ role: 'user', content: 'wavy hair' }, { role: 'assistant', content: 'Try Gelebration.' }] });
    assert.equal(sentMail.length, 1);
    assert.match(sentMail[0].subject, /Jessicurl Curl Guide demo/);
    assert.match(sentMail[0].text, /Shopper: wavy hair/);
  } finally { mail.sendMail = orig; }
});
