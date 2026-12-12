const { test } = require('node:test');
const assert = require('node:assert/strict');
const t = require('../scripts/rfp-tracker');

const base = () => ({ updated: '2026-12-01', items: [] });
const item = (over = {}) => ({
  title: 'Website Redesign RFP', issuer: 'City of Example', source_url: 'https://example.gov/bids/42?utm_source=x',
  due_date: '2026-12-20', questions_deadline: '2026-12-12', score: 70, status: 'new', next_action: 'Read RFP', ...over
});

test('key ignores tracking params, trailing slashes, case and www', () => {
  assert.equal(t.keyFor(item()), t.keyFor(item({ source_url: 'https://WWW.example.gov/bids/42/' })));
});

test('key falls back to issuer + title when the URL differs', () => {
  const a = item(), b = item({ source_url: 'https://aggregator.example/rfp/999' });
  assert.equal(t.sameRfp(a, b), true);
  assert.equal(t.sameRfp(a, item({ title: 'Social Media Services', source_url: 'https://example.gov/bids/43' })), false);
});

test('addItems never adds the same RFP twice and reports what it skipped', () => {
  const tr = base();
  const r1 = t.addItems(tr, [item()], '2026-12-08');
  assert.equal(r1.added.length, 1);
  const r2 = t.addItems(tr, [item({ source_url: 'https://example.gov/bids/42' }), item()], '2026-12-09');
  assert.equal(r2.added.length, 0);
  assert.equal(r2.duplicates.length, 2);
  assert.equal(tr.items.length, 1);
  assert.equal(tr.items[0].first_seen, '2026-12-08');
  assert.ok(tr.items[0].slug);
});

test('addItems rejects bad status and missing fields', () => {
  assert.throws(() => t.addItems(base(), [item({ status: 'won' })], '2026-12-08'), /status/);
  assert.throws(() => t.addItems(base(), [item({ issuer: '' })], '2026-12-08'), /issuer/);
});

test('dropped items need a reason', () => {
  assert.throws(() => t.addItems(base(), [item({ status: 'dropped' })], '2026-12-08'), /drop_reason/);
});

test('expire drops open RFPs past their due date, never submitted ones', () => {
  const tr = base();
  t.addItems(tr, [item({ due_date: '2026-12-05' }), item({ title: 'B', source_url: 'https://x.gov/b', due_date: '2026-12-05', status: 'submitted' }), item({ title: 'C', source_url: 'https://x.gov/c' })], '2026-12-01');
  const n = t.expire(tr, '2026-12-08');
  assert.equal(n, 1);
  assert.equal(tr.items[0].status, 'dropped');
  assert.match(tr.items[0].drop_reason, /expired/i);
  assert.equal(tr.items[1].status, 'submitted');
  assert.equal(tr.items[2].status, 'new');
});

test('slug is unique and filesystem-safe', () => {
  const tr = base();
  t.addItems(tr, [item(), item({ source_url: 'https://other.gov/1', issuer: 'City of Example', title: 'Website Redesign RFP (2)' })], '2026-12-08');
  const slugs = tr.items.map(i => i.slug);
  assert.equal(new Set(slugs).size, 2);
  slugs.forEach(s => assert.match(s, /^[a-z0-9-]+$/));
});

test('render lists active items by due date and dropped items with reasons', () => {
  const tr = base();
  t.addItems(tr, [item({ title: 'Late', source_url: 'https://a.gov/1', due_date: '2027-01-30' }), item({ title: 'Soon', source_url: 'https://a.gov/2', due_date: '2026-12-15' }),
    item({ title: 'Nope', source_url: 'https://a.gov/3', status: 'dropped', drop_reason: 'Federal' })], '2026-12-08');
  const md = t.render(tr, '2026-12-08');
  assert.ok(md.indexOf('Soon') < md.indexOf('Late'));
  assert.match(md, /Nope[\s\S]*Federal/);
  assert.doesNotMatch(md, /undefined/);
});

test('digest names new finds, ready items and deadlines in the next 14 days', () => {
  const tr = base();
  t.addItems(tr, [item({ title: 'Soon', source_url: 'https://a.gov/2', due_date: '2026-12-15', status: 'ready for Riz' }),
    item({ title: 'Far', source_url: 'https://a.gov/9', due_date: '2027-03-01' })], '2026-12-08');
  const d = t.digest(tr, '2026-12-08');
  assert.match(d, /New finds \(2\)/);
  assert.match(d, /Ready for Riz[\s\S]*Soon/);
  assert.match(d, /Upcoming deadlines[\s\S]*Soon/);
  assert.doesNotMatch(d.split('Upcoming deadlines')[1], /Far/);
});
