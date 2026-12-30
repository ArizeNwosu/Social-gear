const { test } = require('node:test');
const assert = require('node:assert/strict');
const lib = require('../lib/openai');

function call(handler, body, headers = {}) {
  return new Promise(resolve => {
    const res = { headers: {}, statusCode: 0, headersSent: false, writableEnded: false,
      setHeader(k, v) { this.headers[k] = v; }, status(c) { this.statusCode = c; return this; },
      json(o) { this.writableEnded = true; resolve({ status: this.statusCode, body: o }); return this; },
      send(b) { this.writableEnded = true; resolve({ status: this.statusCode, body: b, type: this.headers['Content-Type'] }); return this; } };
    handler({ method: 'POST', headers: { 'x-forwarded-for': `ip-${Math.random()}`, ...headers }, body }, res);
  });
}

function mockOpenAI(content) {
  global.fetch = async (url, init) => {
    if (url.endsWith('/audio/speech')) return new Response(Buffer.from('ID3'), { status: 200 });
    if (url.endsWith('/audio/transcriptions')) return Response.json({ text: ' hello there ' });
    return Response.json({ choices: [{ message: { content: JSON.stringify(typeof content === 'function' ? content(JSON.parse(init.body)) : content) } }] });
  };
}

test('origin allowlist accepts the site and local dev, rejects others', () => {
  assert.equal(lib.allowedOrigin('https://www.social-gear.com'), true);
  assert.equal(lib.allowedOrigin('http://localhost:5173'), true);
  assert.equal(lib.allowedOrigin(undefined), true);
  assert.equal(lib.allowedOrigin('https://evil.example'), false);
  assert.equal(lib.allowedOrigin('https://social-gear.com.evil.example'), false);
});

test('rate limiter blocks after the limit within the window', () => {
  lib.hits.clear();
  let blocked = false;
  for (let i = 0; i < 151; i++) blocked = lib.rateLimited('1.2.3.4', 1000 + i);
  assert.equal(blocked, true);
  assert.equal(lib.rateLimited('1.2.3.4', 1000 + 11 * 60 * 1000), false);
});

test('conversation validation rejects bad roles and trims long content', () => {
  assert.throws(() => lib.cleanMessages([{ role: 'system', content: 'x' }], 10));
  assert.throws(() => lib.cleanMessages('nope', 10));
  assert.throws(() => lib.cleanMessages(new Array(11).fill({ role: 'user', content: 'a' }), 10));
  assert.equal(lib.cleanMessages([{ role: 'user', content: 'a'.repeat(5000) }], 10)[0].content.length, 1200);
});

test('endpoints refuse without a key, unknown actions and foreign origins', async () => {
  delete process.env.OPENAI_API_KEY;
  const chamber = require('../api/receptionist');
  assert.equal((await call(chamber, { action: 'reply', messages: [] })).status, 503);
  process.env.OPENAI_API_KEY = 'test';
  assert.equal((await call(chamber, { action: 'constructor' })).status, 400);
  assert.equal((await call(chamber, { action: 'reply', messages: [] }, { origin: 'https://evil.example' })).status, 403);
});

test('chamber summary keeps only known fields; session mints a short-lived Realtime secret', async () => {
  process.env.OPENAI_API_KEY = 'test';
  const chamber = require('../api/receptionist');
  let secretReq;
  global.fetch = async (url, init) => {
    if (url.endsWith('/realtime/client_secrets')) { secretReq = JSON.parse(init.body); return Response.json({ value: 'ek_test', expires_at: 123 }); }
    return Response.json({ choices: [{ message: { content: JSON.stringify({ caller_name: 'Riz', message: 'Hi Riz!', invented: 'x' }) } }] });
  };
  const s = await call(chamber, { action: 'summary', business: 'conejo-chamber', messages: [{ role: 'user', content: 'Riz here' }] });
  assert.equal(s.body.message, 'Hi Riz!'); assert.deepEqual(s.body.fields, [{ label: 'Name', value: 'Riz' }]); assert.equal(JSON.stringify(s.body).includes('invented'), false);
  const t = await call(chamber, { action: 'session', business: 'conejo-chamber' });
  assert.equal(t.body.secret, 'ek_test'); assert.match(t.body.greeting, /this is Grace/);
  assert.equal(secretReq.session.type, 'realtime');
  assert.equal(secretReq.session.tools[0].name, 'end_call');
  assert.equal(secretReq.expires_after.seconds, 60);
  assert.match(secretReq.session.instructions, /end_call/);
  assert.doesNotMatch(secretReq.session.instructions, /JSON object/);
  assert.equal((await call(chamber, { action: 'reply', messages: [] })).status, 400); // typed reply no longer exposed
});

test('lead rows neutralize spreadsheet formulas and fall back to logs without a sheet', async () => {
  const { toRow, saveLead } = require('../lib/leads');
  const row = toRow({ name: '=HYPERLINK("http://evil")', business: '+1', email: 'a@b.com' });
  assert.equal(row[5], `'=HYPERLINK("http://evil")`); assert.equal(row[6], "'+1"); assert.equal(row[7], 'a@b.com');
  delete process.env.AUDIT_LEADS_SHEET_ID;
  const logs = []; const orig = console.log; console.log = (...a) => logs.push(a.join(' '));
  try { assert.equal(await saveLead({ status: 'completed', name: 'Maria' }), false); } finally { console.log = orig; }
  assert.match(logs[0], /AUDIT_LEAD .*Maria/);
});

test('audit session includes website profile and finish tool; lead action validates status', async () => {
  process.env.OPENAI_API_KEY = 'test';
  const audit = require('../api/audit');
  let secretReq;
  global.fetch = async (url, init) => { secretReq = JSON.parse(init.body); return Response.json({ value: 'ek_test' }); };
  const r = await call(audit, { action: 'session', profile: 'Website: oak.com', opening: 'Hi Maria' });
  assert.equal(r.body.secret, 'ek_test');
  assert.match(secretReq.session.instructions, /WEBSITE PROFILE[\s\S]*oak\.com/);
  assert.match(secretReq.session.instructions, /Hi Maria/);
  assert.equal(secretReq.session.tools[0].name, 'finish_interview');
  assert.equal(secretReq.session.audio.input.turn_detection.type, 'server_vad');
  assert.equal(secretReq.session.audio.input.turn_detection.create_response, true);
  assert.equal(secretReq.session.audio.input.noise_reduction.type, 'far_field');
  const orig = console.log; console.log = () => {};
  try {
    assert.equal((await call(audit, { action: 'lead', status: 'hacked' })).status, 400);
    assert.deepEqual((await call(audit, { action: 'lead', status: 'started', sessionId: 'abc', mode: 'voice' })).body, { saved: true });
    assert.deepEqual((await call(audit, { action: 'lead', status: 'abandoned', messages: [] })).body, { saved: false });
  } finally { console.log = orig; }
});

test('audit report is normalized to known builds, offers and score range', async () => {
  process.env.OPENAI_API_KEY = 'test';
  const audit = require('../api/audit');
  mockOpenAI({ score: 140, business: 'Oak Dental', opportunities: new Array(7).fill({ title: 'x', build: 'Blockchain', impact: 'Huge' }), quick_wins: ['a', 'b', 'c', 'd'], recommended_start: { offer: 'Free yacht' } });
  const orig = console.log; console.log = () => {};
  const contact = { name: 'Maria', email: 'Maria@OakDental.com', phone: '(805) 555-0142' };
  const r = await call(audit, { action: 'report', contact, messages: [{ role: 'user', content: 'We are a dental office' }] });
  // No report without a name, email and mobile number.
  const noPhone = await call(audit, { action: 'report', contact: { ...contact, phone: '555' }, messages: [{ role: 'user', content: 'hi' }] });
  const noContact = await call(audit, { action: 'report', messages: [{ role: 'user', content: 'hi' }] });
  console.log = orig;
  assert.equal(noPhone.status, 400);
  assert.match(noPhone.body.error, /name, email and mobile number/);
  assert.equal(noContact.status, 400);
  assert.equal(r.body.name, 'Maria');
  assert.equal(r.body.email, 'maria@oakdental.com');
  assert.equal(r.status, 200);
  assert.equal(r.body.score, 100);
  assert.equal(r.body.opportunities.length, 5);
  assert.equal(r.body.opportunities[0].build, 'Workflow automation');
  assert.equal(r.body.opportunities[0].impact, 'Medium');
  assert.equal(r.body.quick_wins.length, 3);
  assert.equal(r.body.recommended_start.offer, 'Free inbox map');
  assert.equal((await call(audit, { action: 'report', messages: [] })).status, 400);
});

test('audit finish forces done', async () => {
  process.env.OPENAI_API_KEY = 'test';
  const audit = require('../api/audit');
  mockOpenAI({ reply: 'Thanks!', progress: 40, done: false });
  const r = await call(audit, { action: 'reply', messages: [{ role: 'user', content: 'hi' }], finish: true });
  assert.deepEqual(r.body, { reply: 'Thanks!', progress: 40, done: true });
});

test('site scan only allows public http(s) sites on standard ports', () => {
  const { normalizeUrl, privateIp } = require('../lib/site-scan');
  assert.equal(normalizeUrl('oakdental.com').href, 'https://oakdental.com/');
  for (const bad of ['', 'localhost', '127.0.0.1', 'http://[::1]/', 'file:///etc/passwd', 'ftp://a.com', 'https://a.com:8080', 'https://user:pw@a.com']) assert.equal(normalizeUrl(bad), null, bad);
  for (const ip of ['10.1.2.3', '127.0.0.1', '169.254.169.254', '172.20.0.1', '192.168.1.1', '100.64.0.1', '::1', 'fd00::1', '::ffff:10.0.0.1']) assert.equal(privateIp(ip), true, ip);
  for (const ip of ['93.184.216.34', '8.8.8.8', '2606:4700::1111']) assert.equal(privateIp(ip), false, ip);
});

test('site extraction strips scripts and detects booking, chat and platform signals', () => {
  const { extract } = require('../lib/site-scan');
  const html = '<title>Oak Dental</title><meta name="description" content="Family dentist"><script>evil()</script><p>Call (805) 555-0100</p><a href="/about-us">About</a><a href="https://calendly.com/oak">Book</a><link href="/wp-content/x.css"><script src="https://widget.intercom.io"></script>';
  const r = extract(html, new URL('https://oakdental.com/'));
  assert.equal(r.title, 'Oak Dental'); assert.equal(r.description, 'Family dentist');
  assert.doesNotMatch(r.text, /evil/);
  assert.equal(r.signals.online_booking, true); assert.equal(r.signals.chat_widget, true);
  assert.equal(r.signals.platform, 'WordPress'); assert.equal(r.signals.phone_listed, true);
});

test('audit reply carries the website profile and personalized opening to the model', async () => {
  process.env.OPENAI_API_KEY = 'test';
  const audit = require('../api/audit');
  let sent;
  global.fetch = async (url, init) => { sent = JSON.parse(init.body); return Response.json({ choices: [{ message: { content: JSON.stringify({ reply: 'So how do bookings happen today?', progress: 20, done: false }) } }] }); };
  await call(audit, { action: 'reply', profile: 'Website: oak.com\nWebsite observations:\n- No online booking found', opening: 'Hi from the Sherpa', messages: [{ role: 'user', content: 'Maria, owner' }] });
  assert.match(sent.messages[0].content, /WEBSITE PROFILE[\s\S]*No online booking found/);
  assert.equal(sent.messages[1].content, 'Hi from the Sherpa');
  assert.equal((await call(audit, { action: 'scan', url: 'localhost' })).status, 422);
});

function loadRealtime() {
  global.window = {}; global.navigator = { userAgent: 'Mac' };
  delete require.cache[require.resolve('../realtime.js')];
  require('../realtime.js');
  return global.window.Realtime;
}

test('noise guard cancels and erases a reply to phantom speech, then resumes an interrupted answer', () => {
  const R = loadRealtime();
  const sent = [], log = R.transcript(), erased = [];
  const call = { send: e => sent.push(e) };
  const guard = R.noiseGuard(() => call, log, { onErase: ids => erased.push(...ids) });
  const feed = ev => { log.handle(ev); guard(ev); };
  // Grace is answering, then gets cut off by a noise burst that Whisper turns into "Thank you."
  feed({ type: 'conversation.item.added', item: { id: 'a1', type: 'message', role: 'assistant' } });
  feed({ type: 'response.done', response: { status: 'cancelled' } });
  feed({ type: 'input_audio_buffer.speech_started', item_id: 'u1', audio_start_ms: 1000 });
  feed({ type: 'input_audio_buffer.speech_stopped', item_id: 'u1', audio_end_ms: 1600 });
  feed({ type: 'conversation.item.added', item: { id: 'u1', type: 'message', role: 'user' } });
  feed({ type: 'conversation.item.added', item: { id: 'a2', type: 'message', role: 'assistant' } });
  feed({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'u1', transcript: 'Thank you.' });
  assert.deepEqual(sent.map(e => e.type), ['response.cancel', 'output_audio_buffer.clear', 'conversation.item.delete', 'conversation.item.delete', 'response.create']);
  assert.deepEqual(erased, ['u1', 'a2']);
  assert.match(sent[4].response.instructions, /cut off by background noise/);
  assert.equal(log.messages().some(m => m.role === 'user'), false);
});

test('noise guard leaves real speech alone', () => {
  const R = loadRealtime();
  const sent = [], log = R.transcript();
  const guard = R.noiseGuard(() => ({ send: e => sent.push(e) }), log);
  const feed = ev => { log.handle(ev); guard(ev); };
  feed({ type: 'input_audio_buffer.speech_started', item_id: 'u1', audio_start_ms: 0 });
  feed({ type: 'input_audio_buffer.speech_stopped', item_id: 'u1', audio_end_ms: 1400 });
  feed({ type: 'conversation.item.added', item: { id: 'u1', type: 'message', role: 'user' } });
  feed({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'u1', transcript: 'How do I join the Chamber?' });
  assert.equal(sent.length, 0);
  assert.deepEqual(log.messages(), [{ role: 'user', content: 'How do I join the Chamber?' }]);
  assert.equal(R.isNoise('Yes', 250), false);
  assert.equal(R.isNoise('Thank you.', 600), true);
});

test('closing guard: a silent hang-up is turned into a spoken goodbye first', () => {
  const R = loadRealtime();
  const sent = [];
  const closer = R.closingGuard(() => ({ send: e => sent.push(e) }), 'end_call', 'Say goodbye.');
  // The AI calls end_call without saying anything.
  assert.equal(closer({ type: 'response.created' }), null);
  assert.equal(closer({ type: 'response.done', response: { status: 'completed', output: [{ type: 'function_call', name: 'end_call', call_id: 'c1' }] } }), 'asked');
  assert.deepEqual(sent.map(e => e.type), ['conversation.item.create', 'response.create']);
  assert.equal(sent[0].item.call_id, 'c1');
  assert.equal(sent[1].response.tool_choice, 'none');
  // Its spoken goodbye then completes: now it's safe to hang up after the audio.
  closer({ type: 'response.created' });
  closer({ type: 'response.output_audio_transcript.delta', delta: 'So glad to have you! Goodbye.' });
  assert.equal(closer({ type: 'response.done', response: { status: 'completed', output: [{ type: 'message' }] } }), 'spoken');
});

test('closing guard: a spoken goodbye with the tool call ends normally; ordinary replies do not end', () => {
  const R = loadRealtime();
  const sent = [];
  const closer = R.closingGuard(() => ({ send: e => sent.push(e) }), 'end_call', 'Say goodbye.');
  closer({ type: 'response.created' });
  closer({ type: 'response.output_audio_transcript.delta', delta: 'Thanks so much!' });
  assert.equal(closer({ type: 'response.done', response: { status: 'completed', output: [{ type: 'message' }] } }), null);
  closer({ type: 'response.created' });
  closer({ type: 'response.output_audio_transcript.delta', delta: 'Wonderful, welcome aboard. Goodbye!' });
  assert.equal(closer({ type: 'response.done', response: { status: 'completed', output: [{ type: 'message' }, { type: 'function_call', name: 'end_call', call_id: 'c2' }] } }), 'spoken');
  assert.equal(sent.length, 0);
});

test('closing guard: narrating instead of saying goodbye does not hang up', () => {
  const R = loadRealtime();
  const sent = [];
  const closer = R.closingGuard(() => ({ send: e => sent.push(e) }), 'end_call', 'Say goodbye.');
  closer({ type: 'response.created' });
  closer({ type: 'response.output_audio_transcript.delta', delta: "Got it. I'll send a summary and then we can wrap up." });
  assert.equal(closer({ type: 'response.done', response: { status: 'completed', output: [{ type: 'message' }, { type: 'function_call', name: 'end_call', call_id: 'c3' }] } }), 'asked');
  assert.equal(sent[1].type, 'response.create');
});

test('receptionist registry: unknown business is refused; Stone Supply Co. has its own grounded persona', async () => {
  process.env.OPENAI_API_KEY = 'test';
  const api = require('../api/receptionist');
  let secretReq;
  global.fetch = async (url, init) => { secretReq = JSON.parse(init.body); return Response.json({ value: 'ek_test' }); };
  assert.equal((await call(api, { action: 'session', business: 'nope' })).status, 400);
  assert.equal((await call(api, { action: 'session', business: '__proto__' })).status, 400);
  const r = await call(api, { action: 'session', business: 'stone-supply-co' });
  assert.equal(r.body.receptionist, 'Sofia'); assert.match(r.body.greeting, /Stone Supply Co\., this is Sofia/);
  const prompt = secretReq.session.instructions;
  assert.match(prompt, /^WEBSITE FACTS/);
  assert.match(prompt, /9036 Winnetka Ave/);
  assert.match(prompt, /Never quote prices/);
  assert.match(prompt, /UNCLEAR AUDIO/);
  assert.doesNotMatch(prompt, /Chamber/);
});

function captureMail() {
  const sent = [];
  const mail = require('../lib/sign-mail');
  const original = mail.sendMail;
  mail.sendMail = async m => { sent.push(m); };
  return { sent, restore: () => { mail.sendMail = original; } };
}

test('each receptionist call is emailed to Social Gear with details and transcript', async () => {
  process.env.OPENAI_API_KEY = 'test';
  const mail = captureMail();
  try {
    const api = require('../api/receptionist');
    global.fetch = async () => Response.json({ choices: [{ message: { content: JSON.stringify({ caller_name: 'Maria', email: 'maria@studiom.com', stones: 'Taj Mahal', message: 'Hi Maria!' }) } }] });
    const r = await call(api, { action: 'summary', business: 'stone-supply-co', messages: [{ role: 'user', content: 'Hi, I need Taj Mahal quartzite.' }] });
    assert.equal(r.status, 200);
    assert.equal(mail.sent.length, 1);
    const m = mail.sent[0];
    assert.equal(m.to[0], 'riz@social-gear.com');
    assert.equal(m.replyTo, 'maria@studiom.com');
    assert.match(m.subject, /New call to Sofia \(Stone Supply Co\. demo\): Maria/);
    assert.match(m.text, /Stones of interest: Taj Mahal/);
    assert.match(m.text, /Caller: Hi, I need Taj Mahal quartzite\./);
    assert.match(m.text, /Hi Maria!/);
  } finally { mail.restore(); }
});

test('audit leads are emailed for started and completed audits; a mail failure never breaks the request', async () => {
  process.env.OPENAI_API_KEY = 'test'; process.env.LEADS_EMAIL = 'leads@example.com';
  const mail = captureMail();
  const orig = console.log; console.log = () => {};
  try {
    const audit = require('../api/audit');
    await call(audit, { action: 'lead', status: 'started', sessionId: 's1', mode: 'voice', website: 'oakdental.com', business: 'Oak Dental' });
    assert.equal(mail.sent[0].to[0], 'leads@example.com');
    assert.match(mail.sent[0].subject, /AI audit started: Oak Dental/);
    assert.match(mail.sent[0].text, /Website: oakdental\.com/);
    await call(audit, { action: 'lead', status: 'abandoned', sessionId: 's1', contact: { name: 'Maria', email: 'maria@oakdental.com', phone: '805-555-0142' }, messages: [{ role: 'user', content: 'We are a dental office' }] });
    assert.match(mail.sent[1].text, /Mobile: 805-555-0142/);
    assert.match(mail.sent[1].text, /Email: maria@oakdental\.com/);
    // If sending fails, the visitor still gets their response.
    require('../lib/sign-mail').sendMail = async () => { throw new Error('SMTP down'); };
    const errs = []; const oe = console.error; console.error = (...a) => errs.push(a.join(' '));
    const r = await call(audit, { action: 'lead', status: 'started', sessionId: 's2' });
    console.error = oe;
    assert.equal(r.status, 200);
    assert.match(errs.join(' '), /Lead email failed: SMTP down/);
  } finally { console.log = orig; mail.restore(); delete process.env.LEADS_EMAIL; }
});

test('contact check: name, mobile and email come from what the caller actually said', () => {
  const R = loadRealtime();
  const user = content => ({ role: 'user', content });
  // The failing live call: a tangent, a goodbye, and no contact details at all.
  assert.deepEqual(R.missingContact([user('Do you do installs?'), user("No that's all, thanks.")], {}), ['name', 'mobile number', 'email']);
  assert.deepEqual(R.missingContact([user("It's 818-555-0142")], { caller_name: 'Riz' }), ['email']);
  assert.deepEqual(R.missingContact([user('eight one eight five five five zero one four two'), user('riz at gmail dot com')], { caller_name: 'Riz' }), []);
  assert.deepEqual(R.missingContact([user('riz@example.com')], { caller_name: 'Riz' }), ['mobile number']);
  // The AI saying it has a number does not count; only a refusal (asked twice) lets the call end without them.
  assert.deepEqual(R.missingContact([user('no thanks')], { contact_declined: true }), []);
});

test('closing guard: a goodbye without contact details keeps the call open, but never forever', () => {
  const R = loadRealtime();
  const sent = [];
  const closer = R.closingGuard(() => ({ send: e => sent.push(e) }), 'end_call', 'Say goodbye.', undefined, { beforeEnd: () => 'Ask for their mobile number.' });
  const goodbye = id => { closer({ type: 'response.created' }); closer({ type: 'response.output_audio_transcript.delta', delta: 'Your summary text is on its way. Goodbye!' });
    return closer({ type: 'response.done', response: { status: 'completed', output: [{ type: 'message' }, { type: 'function_call', name: 'end_call', call_id: id, arguments: '{}' }] } }); };
  assert.equal(goodbye('c1'), 'blocked');
  assert.equal(JSON.parse(sent[0].item.output).ended, false);
  assert.equal(sent[1].response.instructions, 'Ask for their mobile number.');
  assert.equal(sent[1].response.tool_choice, undefined);
  assert.equal(goodbye('c2'), 'blocked');
  assert.equal(goodbye('c3'), 'spoken'); // after two blocks it may end, so a call can never get stuck
});

test('every receptionist requires name, mobile and email on every call', async () => {
  const RECEPTIONISTS = require('../lib/receptionists');
  const { END_CALL_TOOL } = require('../lib/receptionists/common');
  for (const r of Object.values(RECEPTIONISTS)) {
    const prompt = r.systemPrompt(new Date(), { voice: true });
    assert.match(prompt, /CONTACT DETAILS \(required on EVERY call/, r.slug);
    assert.match(prompt, /Never say a summary text is on its way unless they gave you a mobile number/, r.slug);
    assert.doesNotMatch(prompt, /When (they are working on a project|the caller is interested in joining), (help them|collect)/, r.slug);
  }
  assert.deepEqual(Object.keys(END_CALL_TOOL.parameters.properties), ['caller_name', 'contact_declined']);
});

test('every receptionist, voice and typed, is told never to invent anything', async () => {
  const RECEPTIONISTS = require('../lib/receptionists');
  assert.ok(Object.keys(RECEPTIONISTS).length >= 2);
  for (const r of Object.values(RECEPTIONISTS)) {
    for (const voice of [true, false]) {
      const prompt = r.systemPrompt(new Date(), { voice });
      assert.match(prompt, /answer ONLY from the WEBSITE FACTS/, r.slug);
      assert.match(prompt, /Never invent, guess or assume anything/, r.slug);
      assert.match(prompt, /Never put words in the caller's mouth/, r.slug);
    }
    assert.match(r.SUMMARY_PROMPT || '', /Never invent details/, r.slug);
  }
});

test('site quick fixes: only verified problems, worded for owners, broken links confirmed', async () => {
  const { checkSite } = require('../lib/site-checks');
  const status = { '/gone': 404, '/blocked': 403, '/ok': 200, '/moved': 301 };
  const fetchImpl = async (url, init) => {
    const s = status[new URL(url).pathname] ?? 200;
    return { status: s, headers: new Headers(s === 301 ? { location: '/gone' } : {}), body: null, method: init.method };
  };
  const assertHost = async host => { if (host === 'nowhere.example') { const e = new Error('dns'); e.code = 'ENOTFOUND'; throw e; } };
  const bare = `<html><head><title>Home</title></head><body><p>Bare Co has served Ventura County families for twenty years with honest, fast plumbing repairs, water heater installs and drain cleaning. Our licensed team shows up on time, explains every option and cleans up after the job. Call (805) 555-0100</p>
    <a href="/gone">Our menu</a><a href="/blocked">Members</a><a href="/ok">About</a><a href="/moved">Old page</a><a href="https://nowhere.example/x">Partner</a>
    <img src=a.jpg><img src=b.jpg><img src=c.jpg><footer>© 2019 Bare Co</footer></body></html>`;
  const r = await checkSite({ pages: [{ url: new URL('http://bare.example/'), html: bare }], signals: { phone_listed: true, platform: 'unknown' }, now: new Date('2026-12-01'), fetchImpl, assertHost });
  const ids = r.findings.map(f => f.id);
  assert.equal(r.linksChecked, 5);
  assert.equal(ids[0], 'broken-links');
  assert.match(r.findings[0].title, /^3 broken links/); // 404, a redirect to a 404, and a domain that doesn't exist; never the 403
  assert.doesNotMatch(r.findings[0].why, /Members/);
  for (const id of ['no-https', 'no-viewport', 'no-tap-to-call', 'weak-title']) assert.ok(ids.includes(id), id);
  assert.equal(r.findings.length, 6); assert.ok(r.total > 6); // capped, most important first
  for (const f of r.findings) { assert.ok(f.why.length > 30 && f.fix.length > 20, f.id); assert.doesNotMatch(f.title + f.why, /\d+(\.\d+)?%/); }

  const good = `<html><head><title>Oak Dental · Family Dentist in Thousand Oaks</title><meta name="viewport" content="width=device-width"><meta name="description" content="Gentle family dentistry in Thousand Oaks.">
    <meta property="og:image" content="/og.jpg"><script type="application/ld+json">{}</script><script src="https://www.googletagmanager.com/gtag/js"></script></head>
    <body><h1>Oak Dental</h1><p>Oak Dental offers gentle family dentistry in Thousand Oaks, from cleanings and fillings to crowns and whitening. New patients are always welcome, and we accept most insurance plans. Our friendly team makes every visit calm and easy for kids and adults alike.</p><a href="tel:8055550100">(805) 555-0100</a><a href="/ok">About</a><img src=a.jpg alt="Our office"><footer>© 2026</footer></body></html>`;
  const g = await checkSite({ pages: [{ url: new URL('https://oak.example/'), html: good }], signals: { phone_listed: true }, now: new Date('2026-12-01'), fetchImpl, assertHost });
  assert.deepEqual(g.findings, []);
});

test('site quick fixes: a bot wall or a JavaScript-only page is skipped, never reported as missing everything', async () => {
  const { checkSite } = require('../lib/site-checks');
  const opts = { signals: {}, fetchImpl: async () => ({ status: 200, headers: new Headers() }), assertHost: async () => {} };
  for (const html of ['<html><head><title>Just a moment...</title></head><body>Checking your browser</body></html>', '<html><body><div id="root"></div><script src="/app.js"></script></body></html>']) {
    const r = await checkSite({ pages: [{ url: new URL('https://x.example/'), html }], ...opts });
    assert.equal(r.skipped, true); assert.deepEqual(r.findings, []);
  }
});

test('the audit interview leaves contact details to the form, and the page requires them before the report', () => {
  const { INTERVIEW_PROMPT } = require('../lib/audit-prompts');
  assert.match(INTERVIEW_PROMPT, /Do NOT ask for their email or phone number/);
  const fs = require('node:fs'), path = require('node:path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'audit.html'), 'utf8');
  for (const id of ['c-name', 'c-email', 'c-phone']) assert.match(html, new RegExp(`id="${id}"`));
  const js = fs.readFileSync(path.join(__dirname, '..', 'audit.js'), 'utf8');
  assert.match(js, /if \(!contact\) return askContact\(\);/);
});

test('receptionist call: her audio starts after the ringing and before the greeting; pages load the current scripts', () => {
  const fs = require('node:fs'), path = require('node:path');
  const js = fs.readFileSync(path.join(__dirname, '..', 'receptionist.js'), 'utf8');
  assert.match(js, /holdAudio: true/);
  const start = js.indexOf('await c.startAudio()'), say = js.indexOf('c.say(greeting)'), suspend = js.indexOf('await ctx.suspend()');
  assert.ok(suspend > 0 && suspend < start && start < say, 'ring engine stops, then audio starts, then she speaks');
  for (const page of ['proposals/conejo-chamber.html', 'proposals/stone-supply-co.html', 'audit.html']) {
    const html = fs.readFileSync(path.join(__dirname, '..', page), 'utf8');
    assert.match(html, /realtime\.js\?v=15/, page);
  }
});

test('hold the floor: nothing cuts the receptionist off; real speech is answered after, echo and noise are dropped', () => {
  const R = loadRealtime();
  const sent = [];
  const call = { token: { vad: { threshold: 0.6, silenceMs: 500 } }, send: e => sent.push(e), setInterruptThreshold(t, i = true) { sent.push({ type: 'threshold', t, interrupt: i }); } };
  const log = R.transcript();
  const g = R.echoGuard(() => call, undefined, { holdFloor: true, log, tailMs: 0 });
  const speak = text => { g({ type: 'response.created' }); g({ type: 'response.output_audio_transcript.delta', delta: text }); g({ type: 'output_audio_buffer.started' }); };
  const finish = () => { g({ type: 'response.done', response: { status: 'completed' } }); g({ type: 'output_audio_buffer.stopped' }); };
  const creates = () => sent.filter(e => e.type === 'response.create').length;

  // While she talks, speech can't interrupt her.
  speak('Thanks for calling the Chamber, this is Grace, how can I help you today');
  assert.deepEqual(sent.find(e => e.type === 'threshold'), { type: 'threshold', t: 0.85, interrupt: false });
  // Her own voice leaks back into the mic: erased, and she doesn't answer herself.
  g({ type: 'input_audio_buffer.committed', item_id: 'u1' });
  g({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'u1', transcript: 'this is Grace how can I help you' });
  finish();
  assert.ok(sent.some(e => e.type === 'conversation.item.delete' && e.item_id === 'u1'));
  assert.equal(creates(), 0);
  assert.deepEqual(sent.filter(e => e.type === "threshold").at(-1), { type: "threshold", t: 0.6, interrupt: true }); // restored, interruptions back on

  // The caller really talks over her: once she finishes, she answers it.
  speak('Our breakfast is on Friday at seven thirty');
  g({ type: 'input_audio_buffer.committed', item_id: 'u2' });
  g({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'u2', transcript: 'Do I need to be a member?' });
  assert.equal(creates(), 0, 'not while she is still talking');
  finish();
  assert.equal(creates(), 1);

  // Noise while she talks: nothing to answer.
  speak('Members get in free');
  g({ type: 'input_audio_buffer.committed', item_id: 'u3' });
  g({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'u3', transcript: 'um' });
  finish();
  assert.equal(creates(), 1);

  // Short answers that repeat her words are never mistaken for echo.
  assert.equal(R.isEcho("yes that's right", "is that right? yes"), false);
});

test('hold the floor: taken when a reply starts, kept while her last words play, released when no audio comes', async () => {
  const R = loadRealtime();
  const sent = [];
  const call = { token: { vad: { threshold: 0.6, silenceMs: 500 } }, send: e => sent.push(e), setInterruptThreshold(t, i = true) { sent.push({ type: 'threshold', t, interrupt: i }); } };
  const g = R.echoGuard(() => call, undefined, { holdFloor: true, log: R.transcript(), tailMs: 40 });
  const thresholds = () => sent.filter(e => e.type === 'threshold');
  const wait = ms => new Promise(r => setTimeout(r, ms));

  // Interruptions are off as soon as the reply starts, before any audio plays.
  g({ type: 'response.created' });
  assert.deepEqual(thresholds().at(-1), { type: 'threshold', t: 0.85, interrupt: false });
  g({ type: 'response.output_audio_transcript.delta', delta: 'One Westlake and 30301 Agoura Road both fit' });
  g({ type: 'output_audio_buffer.started' });
  assert.equal(thresholds().length, 1, 'no second update when the audio starts');
  g({ type: 'response.done', response: { status: 'completed' } });
  g({ type: 'output_audio_buffer.stopped' });
  // Her last words are still coming out of the speaker: the floor stays hers for the tail.
  assert.equal(thresholds().length, 1);
  await wait(60);
  assert.deepEqual(thresholds().at(-1), { type: 'threshold', t: 0.6, interrupt: true });

  // She starts again inside the tail: the floor is never handed back in between.
  sent.length = 0;
  g({ type: 'response.created' }); g({ type: 'output_audio_buffer.started' });
  g({ type: 'response.done', response: { status: 'completed' } }); g({ type: 'output_audio_buffer.stopped' });
  await wait(10);
  g({ type: 'response.created' }); g({ type: 'output_audio_buffer.started' });
  await wait(60);
  assert.equal(thresholds().length, 1, 'still held while she talks');
  g({ type: 'response.done', response: { status: 'completed' } }); g({ type: 'output_audio_buffer.stopped' });
  await wait(60);
  assert.deepEqual(thresholds().at(-1), { type: 'threshold', t: 0.6, interrupt: true });

  // A reply with no audio (a tool call) hands the floor straight back.
  sent.length = 0;
  g({ type: 'response.created' });
  g({ type: 'response.done', response: { status: 'completed', output: [{ type: 'function_call', name: 'end_call' }] } });
  await wait(5);
  assert.deepEqual(thresholds().at(-1), { type: 'threshold', t: 0.6, interrupt: true });
});

test('the caller can still interrupt, and she never answers while they are mid-sentence', async () => {
  const R = loadRealtime();
  const sent = [];
  const call = { token: { vad: { threshold: 0.6, silenceMs: 500 } }, send: e => sent.push(e), setInterruptThreshold() {} };
  const g = R.echoGuard(() => call, undefined, { holdFloor: true, log: R.transcript(), tailMs: 0, yieldMs: 30 });
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const cancels = () => sent.filter(e => e.type === 'response.cancel').length;

  // A short burst while she talks (echo, a cough, "uh-huh") does not stop her.
  g({ type: 'response.created' }); g({ type: 'output_audio_buffer.started' });
  g({ type: 'input_audio_buffer.speech_started' }); await wait(10); g({ type: 'input_audio_buffer.speech_stopped' });
  await wait(40);
  assert.equal(cancels(), 0);

  // The caller keeps talking: she stops and listens.
  g({ type: 'input_audio_buffer.speech_started' }); await wait(50);
  assert.equal(cancels(), 1);
  assert.ok(sent.some(e => e.type === 'output_audio_buffer.clear'));

  // Something said over her is not answered while the caller is still talking, only once they stop.
  sent.length = 0;
  g({ type: 'response.created' }); g({ type: 'output_audio_buffer.started' });
  g({ type: 'input_audio_buffer.speech_started' }); g({ type: 'input_audio_buffer.speech_stopped' });
  g({ type: 'input_audio_buffer.committed', item_id: 'u1' });
  g({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'u1', transcript: 'Which floor is it on?' });
  g({ type: 'input_audio_buffer.speech_started' }); // they carry on
  g({ type: 'response.done', response: { status: 'completed' } }); g({ type: 'output_audio_buffer.stopped' });
  assert.equal(sent.filter(e => e.type === 'response.create').length, 0, 'not while they are mid-sentence');
  g({ type: 'input_audio_buffer.speech_stopped' });
  assert.equal(sent.filter(e => e.type === 'response.create').length, 1);
});

test('a short reply that repeats her words is not erased as echo', () => {
  const R = loadRealtime();
  const sent = []; const call = { token: {}, send: e => sent.push(e) }; const g = R.noiseGuard(() => call, R.transcript());
  g({ type: 'response.created' });
  g({ type: 'response.output_audio_transcript.delta', delta: 'One Westlake and 30301 Agoura Road both fit 8,000 square feet.' });
  g({ type: 'output_audio_buffer.started' }); g({ type: 'output_audio_buffer.stopped' });
  g({ type: 'input_audio_buffer.speech_started', item_id: 'u1', audio_start_ms: 0 });
  g({ type: 'input_audio_buffer.speech_stopped', item_id: 'u1', audio_end_ms: 900 });
  g({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'u1', transcript: 'One Westlake?' });
  assert.equal(sent.length, 0);
});

test('debug panel says why each reply was cut off', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'realtime.js'), 'utf8');
  assert.match(src, /status_details\?\.reason === 'turn_detected'/);
});

test('receptionist never sits in silence after a goodbye', () => {
  const fs = require('node:fs'), path = require('node:path');
  const js = fs.readFileSync(path.join(__dirname, '..', 'receptionist.js'), 'utf8');
  // Goodbye with no end_call: hang up after 5 quiet seconds (or ask for missing contact details first).
  assert.match(js, /function goodbyeWithoutHangUp/);
  assert.match(js, /else if \(closing === null\) goodbyeWithoutHangUp\(ev\)/);
  // end_call after her audio already finished: hang up now instead of waiting for an event that already happened.
  assert.match(js, /if \(endingAfterGoodbye && !playing && !callerTalking\) hangUpWhenQuiet\(\)/);
  for (const page of ['proposals/conejo-chamber.html', 'proposals/stone-supply-co.html']) assert.match(fs.readFileSync(path.join(__dirname, '..', page), 'utf8'), /receptionist\.js\?v=14/);
});

test('every registered receptionist has a noindex call page wired to it', () => {
  const fs = require('node:fs'), path = require('node:path');
  const RECEPTIONISTS = require('../lib/receptionists');
  for (const [slug, r] of Object.entries(RECEPTIONISTS)) {
    assert.equal(r.slug, slug);
    for (const k of ['business', 'receptionist', 'site', 'greeting', 'voice', 'summaryPrompt']) assert.ok(r[k], `${slug}.${k}`);
    assert.ok(r.greeting.includes(r.receptionist), `${slug} greeting names ${r.receptionist}`);
    const html = fs.readFileSync(path.join(__dirname, '..', 'proposals', `${slug}.html`), 'utf8');
    assert.match(html, new RegExp(`data-business="${slug}"`), slug);
    assert.match(html, /<meta name="robots" content="noindex, nofollow">/, slug);
    assert.match(html, /realtime\.js\?v=15/, slug); assert.match(html, /receptionist\.js\?v=14/, slug);
    assert.match(html, /Not an official/i, slug);
  }
});

test('her own voice echoed back is erased and never answered, even just after she stops talking', () => {
  const R = loadRealtime();
  const sent = []; const call = { token: {}, send: e => sent.push(e) }; const log = R.transcript();
  const g = R.noiseGuard(() => call, log);
  g({ type: 'response.created' });
  g({ type: 'response.output_audio_transcript.delta', delta: 'Thank you for calling Royalty Tree Services, this is Rosa. How can I help you today?' });
  g({ type: 'output_audio_buffer.started' }); g({ type: 'output_audio_buffer.stopped' });
  g({ type: 'input_audio_buffer.speech_started', item_id: 'u1', audio_start_ms: 0 });
  g({ type: 'conversation.item.added', item: { type: 'message', role: 'user', id: 'u1' } });
  g({ type: 'response.created' });
  g({ type: 'conversation.item.added', item: { type: 'message', role: 'assistant', id: 'a2' } });
  g({ type: 'input_audio_buffer.speech_stopped', item_id: 'u1', audio_end_ms: 900 });
  g({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'u1', transcript: 'help you today' });
  assert.ok(sent.some(e => e.type === 'response.cancel'), 'her reply to herself is cancelled');
  assert.ok(sent.some(e => e.type === 'conversation.item.delete' && e.item_id === 'a2'));
  assert.ok(sent.some(e => e.type === 'conversation.item.delete' && e.item_id === 'u1'));

  // A real answer that shares a word with her is kept.
  sent.length = 0;
  g({ type: 'input_audio_buffer.speech_started', item_id: 'u3', audio_start_ms: 2000 });
  g({ type: 'input_audio_buffer.speech_stopped', item_id: 'u3', audio_end_ms: 3500 });
  g({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'u3', transcript: 'I need a tree removed today' });
  assert.equal(sent.length, 0);
});

test('after her goodbye nothing answers on its own, so she never repeats her last line', () => {
  const R = loadRealtime();
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'realtime.js'), 'utf8');
  assert.match(src, /create_response: reply && this\.autoReply !== false/);
  const sent = [];
  const call = { token: { vad: { threshold: 0.6, silenceMs: 500 } }, autoReply: false, send: e => sent.push(e), setInterruptThreshold() {} };
  const g = R.echoGuard(() => call, undefined, { holdFloor: true, log: R.transcript() });
  g({ type: 'response.created' }); g({ type: 'output_audio_buffer.started' });
  g({ type: 'input_audio_buffer.committed', item_id: 'u1' });
  g({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'u1', transcript: 'okay great thanks so much' });
  g({ type: 'response.done', response: { status: 'completed' } }); g({ type: 'output_audio_buffer.stopped' });
  assert.equal(sent.filter(e => e.type === 'response.create').length, 0);

  const js = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'receptionist.js'), 'utf8');
  assert.match(js, /function enterClosing/); assert.match(js, /call\.setAutoReply\(false\)/);
  assert.match(js, /reopened < 1/); // a real new question is answered once, then the call closes
  // The mic stays off until her greeting has finished playing, so her greeting can't interrupt itself.
  assert.match(js, /const greetingDone = new Promise/);
  assert.ok(js.indexOf('c.say(greeting)') < js.indexOf('c.track.enabled = true'));
  assert.doesNotMatch(js, /wonderful night/);
});

test('receptionists use female American voices and greet for the time of day in California', () => {
  const RECEPTIONISTS = require('../lib/receptionists');
  for (const r of Object.values(RECEPTIONISTS)) {
    assert.ok(['marin', 'coral', 'sage', 'shimmer'].includes(r.voice), `${r.slug}: ${r.voice}`);
    const morning = r.systemPrompt(new Date('2026-12-05T17:00:00Z'), { voice: true }); // 9 AM in California
    assert.match(morning, /9:00 AM \(morning\) in California/, r.slug);
    assert.match(morning, /never "good night"/, r.slug);
    assert.match(morning, /standard American accent/, r.slug);
  }
  const { partOfDay } = require('../lib/receptionists/common');
  assert.equal(partOfDay(new Date('2026-12-06T06:00:00Z')), 'night'); // 10 PM
  assert.equal(partOfDay(new Date('2026-12-06T01:00:00Z')), 'evening'); // 5 PM
});

test('demo tracking: tracked link opens email once per device, steps are logged, own tests and bad codes are ignored', async () => {
  process.env.OPENAI_API_KEY = 'test'; delete process.env.AUDIT_LEADS_SHEET_ID;
  const mail = captureMail();
  const logs = []; const orig = console.log; console.log = (...a) => logs.push(a.join(' '));
  try {
    const api = require('../api/receptionist');
    let r = await call(api, { action: 'track', business: 'colliers-heyn', event: 'open', ref: 'Matt', first: true, device: 'phone', referrer: 'mail.google.com' });
    assert.equal(r.status, 200); assert.equal(r.body.logged, true);
    assert.equal(mail.sent.length, 1); assert.match(mail.sent[0].subject, /Demo opened: Nora .* via link "matt"/);
    assert.ok(logs.some(l => /DEMO_ACTIVITY/.test(l) && /"Link code":"matt"/.test(l) && /page opened/.test(l)));
    await call(api, { action: 'track', business: 'colliers-heyn', event: 'open', ref: 'matt', first: false });
    await call(api, { action: 'track', business: 'colliers-heyn', event: 'call_end', ref: 'matt', seconds: 95 });
    assert.equal(mail.sent.length, 1, 'repeat opens and call steps do not email');
    assert.ok(logs.some(l => /call ended/.test(l) && /"Call length \(s\)":95/.test(l)));
    r = await call(api, { action: 'track', business: 'colliers-heyn', event: 'open', ref: 'riz', first: true });
    assert.equal(r.body.logged, false); assert.equal(mail.sent.length, 1);
    r = await call(api, { action: 'track', business: 'colliers-heyn', event: 'hack' });
    assert.equal(r.status, 400);
    const { toRow, cleanRef } = require('../lib/demo-activity');
    assert.equal(cleanRef('=cmd|x'), ''); assert.equal(toRow({ business: 'X', event: 'open', ref: '' })[3], '(no code)');
    assert.equal(toRow({ business: '=HYPERLINK("x")', event: 'open' })[1][0], "'");
  } finally { mail.restore(); console.log = orig; }
});

test('call emails name the link code; the page sends its code with each step', async () => {
  process.env.OPENAI_API_KEY = 'test';
  const mail = captureMail(); const orig = console.log; console.log = () => {};
  try {
    const api = require('../api/receptionist');
    global.fetch = async () => Response.json({ choices: [{ message: { content: JSON.stringify({ caller_name: 'Matt', message: 'Thanks Matt' }) } }] });
    await call(api, { action: 'summary', business: 'colliers-heyn', ref: 'matt', seconds: 120, messages: [{ role: 'user', content: 'Hi, Matt here.' }] });
    assert.match(mail.sent[0].subject, /New call to Nora .*: Matt via link "matt"/);
    assert.match(mail.sent[0].text, /Link code: matt/);
  } finally { mail.restore(); console.log = orig; }
  const js = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'receptionist.js'), 'utf8');
  for (const ev of ["track('open'", "track('call_start')", "track('call_end'"]) assert.ok(js.includes(ev), ev);
  assert.match(js, /keepalive: true/);
});

test('calls cut short still email what was said, marked dropped or cut off; the page reports them once', async () => {
  process.env.OPENAI_API_KEY = 'test'; delete process.env.AUDIT_LEADS_SHEET_ID;
  const mail = captureMail(); const logs = []; const orig = console.log; console.log = (...a) => logs.push(a.join(' '));
  try {
    const api = require('../api/receptionist');
    global.fetch = async () => Response.json({ choices: [{ message: { content: JSON.stringify({ caller_name: 'Matt', message: 'Thanks Matt' }) } }] });
    const said = [{ role: 'user', content: 'Hi, Matt here, I have a question about a listing.' }];
    await call(api, { action: 'summary', business: 'colliers-heyn', ended: 'left', ref: 'matt', seconds: 40, messages: said });
    assert.match(mail.sent[0].subject, /^Call cut off: Nora .*: Matt via link "matt"/);
    assert.match(mail.sent[0].text, /How the call ended: caller left the page mid-call/);
    assert.match(mail.sent[0].text, /Matt here/);
    await call(api, { action: 'summary', business: 'colliers-heyn', ended: 'dropped', ref: 'matt', messages: said });
    assert.match(mail.sent[1].subject, /^Call dropped: Nora /);
    await call(api, { action: 'summary', business: 'colliers-heyn', ended: 'nonsense', ref: 'matt', messages: said });
    assert.match(mail.sent[2].subject, /^New call to Nora /, 'unknown endings count as a normal hang-up');
    assert.ok(logs.some(l => /call cut off/.test(l) && /"Link code":"matt"/.test(l)));
  } finally { mail.restore(); console.log = orig; }
  const read = f => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', f), 'utf8');
  const js = read('receptionist.js'), rt = read('realtime.js');
  assert.match(js, /addEventListener\('pagehide', reportInterrupted\)/);
  assert.match(js, /visibilityState === 'hidden'\) reportInterrupted\(\)/);
  assert.match(js, /if \(!active \|\| interrupted\) return;/, 'one cut-off email per call');
  assert.match(js, /onDrop: \(\) => \{ if \(active\) endCall\('dropped'\); \}/);
  assert.match(js, /transcriptSoFar\(\)\.slice\(-60\)/, 'never more turns than the server accepts');
  assert.match(rt, /pc\.onconnectionstatechange/); assert.match(rt, /dc\.onclose = drop/);
});

test('holding the floor, the server never answers on its own, so a reply to her echo can never cut off her line', () => {
  const R = loadRealtime();
  const sent = [];
  const call = { token: { vad: { threshold: 0.6, silenceMs: 500 } }, send: e => sent.push(e), setInterruptThreshold(t, i = true, reply = true) { sent.push({ type: 'threshold', t, interrupt: i, reply }); } };
  const g = R.echoGuard(() => call, undefined, { holdFloor: true, log: R.transcript(), tailMs: 0 });
  g({ type: 'response.created' });
  assert.deepEqual(sent.at(-1), { type: 'threshold', t: 0.85, interrupt: false, reply: false });
  g({ type: 'output_audio_buffer.started' }); g({ type: 'response.done', response: { status: 'completed' } }); g({ type: 'output_audio_buffer.stopped' });
  assert.deepEqual(sent.filter(e => e.type === 'threshold').at(-1), { type: 'threshold', t: 0.6, interrupt: true, reply: true });
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'realtime.js'), 'utf8');
  assert.match(src, /create_response: reply && this\.autoReply !== false/);
});

test('echo means her words in order; answers that reuse her words still count as the caller speaking', () => {
  const R = loadRealtime();
  assert.equal(R.isEcho('this is Grace how can I help you', 'Thanks for calling the Chamber, this is Grace, how can I help you today'), true);
  assert.equal(R.isEcho('this is Grace can I help you', 'this is Grace, how can I help you today'), true, 'one dropped word');
  assert.equal(R.isEcho('looking to lease', 'Are you looking to buy or lease?', 3), false);
  assert.equal(R.isEcho('lease a new car please', 'would you like a new car to buy or lease please', 3), false);
});

test('the line never stays quiet: after a cut-off or an unanswered turn she picks back up, never while anyone talks', async () => {
  const R = loadRealtime();
  const sent = [], nudges = [];
  const call = { send: e => sent.push(e) };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const g = R.stallGuard(() => call, { idleMs: 30, onNudge: w => nudges.push(w) });
  const creates = () => sent.filter(e => e.type === 'response.create');

  // A finished reply (a question to the caller): she waits for them, as she should.
  g({ type: 'response.created' }); g({ type: 'output_audio_buffer.started' });
  g({ type: 'response.done', response: { status: 'completed' } }); g({ type: 'output_audio_buffer.stopped' });
  await wait(50); assert.equal(creates().length, 0);

  // A noise reply is thrown away after a few words: after the silence she finishes or repeats her question.
  g({ type: 'input_audio_buffer.speech_started' }); g({ type: 'input_audio_buffer.speech_stopped' });
  g({ type: 'input_audio_buffer.committed', item_id: 'n1' });
  g({ type: 'response.created' }); g({ type: 'output_audio_buffer.started' });
  await wait(50); assert.equal(creates().length, 0, 'not while she talks or a transcript is due');
  g({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'n1', transcript: 'um' });
  g({ type: 'response.done', response: { status: 'cancelled' } }); g({ type: 'output_audio_buffer.cleared' });
  g({ type: 'input_audio_buffer.speech_started' }); await wait(50);
  assert.equal(creates().length, 0, 'not while the caller talks');
  g({ type: 'input_audio_buffer.speech_stopped' }); await wait(50);
  assert.equal(creates().length, 1); assert.match(creates()[0].response.instructions, /repeat your last question/); assert.deepEqual(nudges, ['cut off']);

  // The caller said something real and nothing answered: she answers it.
  g({ type: 'response.created' }); g({ type: 'response.done', response: { status: 'completed' } });
  g({ type: 'input_audio_buffer.committed', item_id: 'u1' });
  g({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'u1', transcript: 'I want to lease a Macan' });
  await wait(50); assert.equal(creates().length, 2); assert.equal(creates()[1].response, undefined);

  // Her reply starts before the transcript of what the caller said arrives: that turn is answered, so no second reply.
  g({ type: 'input_audio_buffer.committed', item_id: 'u2' });
  g({ type: 'response.created' }); g({ type: 'output_audio_buffer.started' });
  g({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'u2', transcript: 'I want to buy outright' });
  g({ type: 'response.done', response: { status: 'completed' } }); g({ type: 'output_audio_buffer.stopped' });
  await wait(50); assert.equal(creates().length, 2, 'a late transcript is not an unanswered turn');

  // Erased as echo: nothing owed. After the goodbye (autoReply off): never.
  g({ type: 'response.created' }); g({ type: 'response.done', response: { status: 'completed' } });
  g({ type: 'input_audio_buffer.committed', item_id: 'e1' });
  g({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'e1', transcript: 'what make and model' });
  g({ type: 'conversation.item.deleted', item_id: 'e1' });
  await wait(50); assert.equal(creates().length, 2);
  call.autoReply = false;
  g({ type: 'response.created' }); g({ type: 'response.done', response: { status: 'cancelled' } });
  await wait(50); assert.equal(creates().length, 2);

  const js = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'receptionist.js'), 'utf8');
  assert.match(js, /if \(stall\) stall\(ev\);/); assert.match(js, /Realtime\.stallGuard\(/);
});
