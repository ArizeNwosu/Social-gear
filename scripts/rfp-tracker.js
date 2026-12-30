#!/usr/bin/env node
// RFP tracker for the daily pipeline. rfps/tracker.json is the source of truth; rfps/tracker.md is generated.
//   node scripts/rfp-tracker.js add <items.json> [--date YYYY-MM-DD]   add new finds (duplicates are skipped)
//   node scripts/rfp-tracker.js expire [--date YYYY-MM-DD]             drop open RFPs past their due date
//   node scripts/rfp-tracker.js render                                 rewrite rfps/tracker.md
//   node scripts/rfp-tracker.js digest [--date YYYY-MM-DD]             print the digest for Riz
const fs = require('fs');
const path = require('path');

const STATUSES = ['new', 'drafting', 'ready for Riz', 'submitted', 'dropped'];
const CLOSED = ['submitted', 'dropped'];
const REQUIRED = ['title', 'issuer', 'source_url', 'due_date', 'status', 'next_action'];
const TRACKING = /^(utm_|fbclid|gclid|mc_|ref$|source$)/i;

function normUrl(u) {
  try {
    const url = new URL(u);
    url.hash = '';
    [...url.searchParams.keys()].forEach(k => { if (TRACKING.test(k)) url.searchParams.delete(k); });
    const host = url.hostname.toLowerCase().replace(/^www\./, '');
    return `${host}${url.pathname.replace(/\/+$/, '').toLowerCase()}${url.search}`;
  } catch { return String(u || '').trim().toLowerCase(); }
}
const norm = s => String(s || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();
const keyFor = i => normUrl(i.source_url);
const sameRfp = (a, b) => keyFor(a) === keyFor(b) || (norm(a.issuer) === norm(b.issuer) && norm(a.title) === norm(b.title));

function slugFor(i, taken) {
  const base = norm(`${i.issuer} ${i.title}`).split(' ').filter(w => !['the', 'of', 'for', 'and', 'a', 'an', 'rfp', 'rfq', 'rfi'].includes(w))
    .slice(0, 7).join('-').slice(0, 60).replace(/-+$/, '') || 'rfp';
  let s = base, n = 2;
  while (taken.has(s)) s = `${base}-${n++}`;
  return s;
}

function validate(i) {
  REQUIRED.forEach(f => { if (!i[f] && i[f] !== 0) throw new Error(`RFP "${i.title || '?'}" is missing ${f}`); });
  if (!STATUSES.includes(i.status)) throw new Error(`RFP "${i.title}" has unknown status "${i.status}" (use ${STATUSES.join(' / ')})`);
  if (i.status === 'dropped' && !i.drop_reason) throw new Error(`RFP "${i.title}" is dropped without a drop_reason`);
}

function addItems(tracker, items, today) {
  const added = [], duplicates = [];
  const taken = new Set(tracker.items.map(i => i.slug));
  for (const raw of items) {
    const i = { ...raw };
    validate(i);
    const existing = tracker.items.find(x => sameRfp(x, i)) || added.find(x => sameRfp(x, i));
    if (existing) { duplicates.push({ title: i.title, issuer: i.issuer, matches: existing.slug }); continue; }
    i.slug = i.slug && !taken.has(i.slug) ? i.slug : slugFor(i, taken);
    taken.add(i.slug);
    i.first_seen = i.first_seen || today;
    i.last_checked = today;
    tracker.items.push(i);
    added.push(i);
  }
  tracker.updated = today;
  return { added, duplicates };
}

function expire(tracker, today) {
  let n = 0;
  for (const i of tracker.items) {
    if (CLOSED.includes(i.status) || !/^\d{4}-\d{2}-\d{2}/.test(i.due_date || '')) continue;
    if (i.due_date.slice(0, 10) < today) {
      i.status = 'dropped';
      i.drop_reason = `Expired: due ${i.due_date.slice(0, 10)}, not submitted`;
      i.next_action = 'None';
      n++;
    }
  }
  tracker.updated = today;
  return n;
}

const cell = v => (v === undefined || v === null || v === '' ? '—' : String(v)).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const byDue = (a, b) => String(a.due_date).localeCompare(String(b.due_date));
const daysBetween = (a, b) => Math.round((Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / 864e5);

function render(tracker, today = tracker.updated) {
  const active = tracker.items.filter(i => i.status !== 'dropped').sort(byDue);
  const dropped = tracker.items.filter(i => i.status === 'dropped').sort(byDue);
  const out = [
    '# RFP tracker', '',
    `Generated from \`rfps/tracker.json\` by \`node scripts/rfp-tracker.js render\`. Do not edit by hand. Updated ${today}.`, '',
    'Nothing here is submitted without Riz\'s explicit yes for that RFP.', '',
    `## Active (${active.length})`, '',
    '| Due | Score | Status | Issuer | Title | Questions by | Next action | Folder |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...active.map(i => `| ${cell(i.due_date)} | ${cell(i.score)} | ${cell(i.status)} | ${cell(i.issuer)} | [${cell(i.title)}](${i.source_url}) | ${cell(i.questions_deadline)} | ${cell(i.next_action)} | ${i.folder ? `[${i.slug}](${i.folder.replace(/^rfps\//, '')})` : '—'} |`),
    '', `## Dropped (${dropped.length})`, '',
    '| Due | Issuer | Title | Why dropped |', '| --- | --- | --- | --- |',
    ...dropped.map(i => `| ${cell(i.due_date)} | ${cell(i.issuer)} | [${cell(i.title)}](${i.source_url}) | ${cell(i.drop_reason)} |`), ''
  ];
  return out.join('\n');
}

function digest(tracker, today) {
  const isNew = tracker.items.filter(i => i.first_seen === today);
  const kept = isNew.filter(i => i.status !== 'dropped').sort((a, b) => (b.score || 0) - (a.score || 0));
  const ready = tracker.items.filter(i => i.status === 'ready for Riz').sort(byDue);
  const soon = tracker.items.filter(i => !CLOSED.includes(i.status) && /^\d{4}/.test(i.due_date || '') && daysBetween(today, i.due_date) <= 14).sort(byDue);
  const line = i => `- ${i.issuer}: ${i.title} (due ${i.due_date}${i.score !== undefined ? `, score ${i.score}` : ''}) — ${i.next_action}`;
  return [
    `RFP digest, ${today}`, '',
    `New finds (${isNew.length}): ${kept.length} kept, ${isNew.length - kept.length} dropped`, ...kept.map(line), '',
    `Ready for Riz (${ready.length})`, ...(ready.length ? ready.map(line) : ['- none']), '',
    'Upcoming deadlines (next 14 days)', ...(soon.length ? soon.map(i => `- ${i.due_date} (${daysBetween(today, i.due_date)} days): ${i.issuer}: ${i.title} [${i.status}]`) : ['- none'])
  ].join('\n');
}

module.exports = { STATUSES, keyFor, sameRfp, addItems, expire, render, digest };

if (require.main === module) {
  const dir = path.join(__dirname, '..', 'rfps');
  const file = path.join(dir, 'tracker.json');
  const args = process.argv.slice(2);
  const dIdx = args.indexOf('--date');
  const today = dIdx >= 0 ? args[dIdx + 1] : new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
  const tracker = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { updated: today, items: [] };
  const save = () => {
    fs.writeFileSync(file, JSON.stringify(tracker, null, 2) + '\n');
    fs.writeFileSync(path.join(dir, 'tracker.md'), render(tracker, today));
  };
  const cmd = args[0];
  if (cmd === 'add') {
    const r = addItems(tracker, JSON.parse(fs.readFileSync(args[1], 'utf8')), today);
    save();
    console.log(JSON.stringify({ added: r.added.map(i => i.slug), duplicates: r.duplicates }, null, 2));
  } else if (cmd === 'expire') {
    console.log(`expired ${expire(tracker, today)}`); save();
  } else if (cmd === 'render') {
    save();
  } else if (cmd === 'digest') {
    console.log(digest(tracker, today));
  } else {
    console.error('usage: rfp-tracker.js add <items.json> | expire | render | digest  [--date YYYY-MM-DD]');
    process.exit(1);
  }
}
