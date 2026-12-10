// The desk guide: ask the EPOCH Proposal Desk how it works, out loud or typed, and it shows you where to click.
// Voice runs on OpenAI Realtime (../../realtime.js); if voice can't start, the same panel works typed through
// /api/desk-guide. Its tools run here, against the desk's live records (window.EpochDesk in proposal-desk.html), so
// answers always reflect the data the desk holds now. It can switch tabs, open records and highlight things; it
// never changes data.
(() => {
  const ENDPOINT = '/api/desk-guide';
  const MAX_VOICE_MS = 8 * 60 * 1000;
  const MAX_TOOL_ROUNDS = 5;
  const desk = window.EpochDesk;
  if (!desk) return;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  // ---------- Who is trying the demo ----------
  // Each prospect gets a link with a code (?r=alli), remembered on this device so a later visit without it still
  // counts. Codes riz/test mark this browser as Social Gear's own: nothing from it is tracked. Only the steps are
  // sent (opened, asked, talked), never the questions themselves.
  const DEMO_KEY = 'epoch-proposal-desk';
  const REF = (() => {
    const key = `sg-demo-ref:${DEMO_KEY}`, valid = v => /^[a-z0-9][a-z0-9-]{0,39}$/.test(v || '');
    let ref = (new URLSearchParams(location.search).get('r') || '').trim().toLowerCase();
    try {
      if (['riz', 'test', 'internal', 'socialgear', 'social-gear'].includes(ref)) localStorage.setItem('sg-demo-internal', '1');
      if (valid(ref)) localStorage.setItem(key, ref); else ref = localStorage.getItem(key) || '';
    } catch {}
    return valid(ref) ? ref : '';
  })();
  const INTERNAL = (() => { try { return localStorage.getItem('sg-demo-internal') === '1'; } catch { return false; } })();
  const isPhone = () => (window.Realtime ? Realtime.isPhone() : /Android|iPhone|iPad|iPod/i.test(navigator.userAgent));
  const once = new Set();
  function trackEvent(event, extra = {}, onlyOnce = false) {
    if (INTERNAL || (onlyOnce && once.has(event))) return; once.add(event);
    fetch(ENDPOINT, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'track', event, ref: REF, device: isPhone() ? 'phone' : 'computer', ...extra }) }).catch(() => {});
  }
  (() => {
    let first = false;
    try { const k = `sg-demo-opened:${DEMO_KEY}:${REF}`; first = !localStorage.getItem(k); localStorage.setItem(k, '1'); } catch {}
    let referrer = ''; try { referrer = document.referrer ? new URL(document.referrer).hostname : ''; } catch {}
    trackEvent('open', { first, referrer });
  })();
  let voiceStartedAt = 0;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Each highlight target: the tab it lives on and how to find it. Ids match lib/desk-guide TARGETS (tests check).
  const first = sel => () => document.querySelector(sel);
  const nth = (sel, i) => () => document.querySelectorAll(sel)[i];
  const TARGETS = {
    'tabs': { find: first('nav.tabs') },
    'reset-demo': { find: first('#reset') },
    'book-walkthrough': { find: first('.top .cta') },
    'log-call': { tab: 'inbox', find: first('#log-call') },
    'try-steps': { tab: 'inbox', find: first('#try:not([hidden])') },
    'request-filters': { tab: 'inbox', find: first('#req-filter') },
    'request-list': { tab: 'inbox', find: first('#req-list') },
    'request-detail': { tab: 'inbox', work: true, find: nth('#work .panel', 0) },
    'past-site-match': { tab: 'inbox', work: true, find: first('#work .match') },
    'proposal-draft': { tab: 'inbox', work: true, find: nth('#work .panel', 1) },
    'fee-inputs': { tab: 'inbox', work: true, find: () => document.querySelector('#work input.money')?.closest('table') },
    'review-check': { tab: 'inbox', work: true, find: () => nth('#work .panel', 1)()?.querySelector('.flag, .ok') },
    'preview-proposal': { tab: 'inbox', work: true, find: first('#work [data-act="preview"]') },
    'send-to-president': { tab: 'inbox', work: true, find: first('#work [data-act="review"]') },
    'approve': { tab: 'inbox', work: true, find: first('#work [data-act="approve"]') },
    'send-to-client': { tab: 'inbox', work: true, find: first('#work [data-act="send"]') },
    'export-unanet': { tab: 'inbox', work: true, find: first('#work [data-unanet]') },
    'owner-select': { tab: 'inbox', work: true, find: () => document.querySelector('#work [data-owner]')?.closest('p') },
    'follow-up-calls': { tab: 'pipeline', find: first('#calls') },
    'follow-up-person': { tab: 'pipeline', find: () => document.querySelector('#who')?.closest('label') },
    'whos-in': { tab: 'pipeline', find: first('.cover-panel') },
    'pipeline-board': { tab: 'pipeline', find: first('#board') },
    'client-search': { tab: 'clients', find: first('[data-panel="clients"] .search') },
    'client-list': { tab: 'clients', find: first('#client-list') },
    'client-detail': { tab: 'clients', find: nth('#client-detail .panel', 0) },
    'new-request-for-client': { tab: 'clients', find: first('#client-detail [data-new-for]') },
    'client-referrals': { tab: 'clients', find: () => [...document.querySelectorAll('#client-detail .panel h2')].find(h => /Work they/.test(h.textContent))?.closest('.panel') },
    'client-note': { tab: 'clients', find: () => document.querySelector('#add-note')?.closest('.panel') },
    'client-history': { tab: 'clients', find: () => document.querySelector('#client-detail .tl')?.closest('.panel') },
    'past-search': { tab: 'projects', find: first('[data-panel="projects"] .search') },
    'past-table': { tab: 'projects', find: () => document.querySelector('#proj')?.closest('.panel') },
    'stats': { tab: 'numbers', find: first('#stats') },
    'charts': { tab: 'numbers', find: first('[data-panel="numbers"] .grid2') },
    'fee-table': { tab: 'setup', find: () => document.querySelector('#fees')?.closest('.panel') },
    'review-rules': { tab: 'setup', find: () => document.querySelector('#rules')?.closest('.panel') }
  };
  const LABELS = { inbox: 'Requests', pipeline: 'Follow-ups', clients: 'Clients', projects: 'Past projects', numbers: 'Numbers', setup: 'Fee schedule' };
  const NAMES = { 'tabs': 'the tabs', 'whos-in': 'Who’s in today', 'past-site-match': 'Past work on this site', 'send-to-president': 'Send to the President', 'approve': 'Approve', 'export-unanet': 'Export for Unanet', 'owner-select': 'Follow-up owner', 'follow-up-person': 'Show calls for', 'new-request-for-client': '+ New request', 'client-note': 'Log a call, email or note', 'client-referrals': 'Work they’ve sent EPOCH', 'log-call': '+ Log a call', 'try-steps': 'Try-it steps', 'stats': 'The numbers', 'charts': 'The charts', 'review-rules': 'Review rules', 'fee-inputs': 'Fee boxes' };
  const PRETTY = id => NAMES[id] || id.replace(/-/g, ' ').replace(/^\w/, c => c.toUpperCase());

  // ---------- Highlight ----------
  const ring = document.createElement('div');
  ring.className = 'dg-ring'; ring.hidden = true; ring.setAttribute('aria-hidden', 'true');
  document.body.append(ring);
  let ringEl = null, ringTimer, ringFrame;
  function place() {
    if (!ringEl || ring.hidden) return;
    const r = ringEl.getBoundingClientRect(), pad = 6;
    Object.assign(ring.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
    ringFrame = requestAnimationFrame(place);
  }
  // On wide screens, move the panel to the other side if it would cover what is highlighted.
  function dodge() {
    if (!ringEl || panel.hidden || innerWidth < 700) return;
    const t = ringEl.getBoundingClientRect(), p = panel.getBoundingClientRect();
    const overlaps = !(t.right < p.left || t.left > p.right || t.bottom < p.top || t.top > p.bottom);
    if (overlaps) panel.classList.toggle('dg-left');
  }
  function unhighlight() { ring.hidden = true; ringEl = null; cancelAnimationFrame(ringFrame); clearTimeout(ringTimer); }
  function highlight(id) {
    const t = TARGETS[id]; if (!t) return { shown: false, why: 'Unknown target.' };
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    const on = document.querySelector('nav.tabs [aria-selected="true"]')?.dataset.tab;
    if (t.tab && t.tab !== on) desk.showTab(t.tab);
    if (t.work && desk.isPhone()) desk.openRequest(desk.selectedRequestId());
    const el = t.find();
    if (!el || !el.getClientRects().length) return { shown: false, why: `That isn't on screen right now. It only appears when it applies to the selected item.` };
    el.style.scrollMarginTop = '84px'; el.style.scrollMarginBottom = panelCovers() ? `${panel.offsetHeight + 16}px` : '24px';
    el.scrollIntoView({ block: panelCovers() ? 'start' : 'center', behavior: reduced() ? 'auto' : 'smooth' });
    unhighlight(); ringEl = el; ring.hidden = false; ring.classList.remove('dg-pulse'); void ring.offsetWidth; ring.classList.add('dg-pulse'); place();
    ringTimer = setTimeout(unhighlight, 8000);
    // Check again once the scroll has settled (scrollend where supported, a timer elsewhere).
    // dodge() only moves the panel while it overlaps, so running it twice is safe.
    addEventListener('scrollend', dodge, { once: true }); setTimeout(dodge, reduced() ? 50 : 900);
    return { shown: true, tab: LABELS[t.tab] || undefined };
  }
  addEventListener('pointerdown', e => { if (!ring.hidden && !panel.contains(e.target)) unhighlight(); }, true);

  // ---------- Tools (run here, on the live desk) ----------
  function runTool(name, args) {
    try {
      switch (name) {
        case 'get_screen': return desk.screen();
        case 'show_tab': return desk.showTab(args.tab) ? { shown: LABELS[args.tab] } : { error: 'Unknown tab.' };
        case 'highlight': return highlight(args.target);
        case 'open_request': return desk.openRequest(args.request_id) || { error: 'No request with that id.' };
        case 'open_client': return desk.openClient(args.client_id) || { error: 'No client with that id.' };
        case 'find_requests': return desk.findRequests(args);
        case 'get_request': return desk.getRequest(args.request_id);
        case 'find_clients': return desk.findClients(args);
        case 'get_client': return desk.getClient(args.client_id);
        case 'follow_ups_due': return desk.followUpsDue(args);
        case 'team_status': return desk.teamStatus();
        case 'search_past_jobs': return desk.searchPastJobs(args);
        case 'get_fee_schedule': return desk.feeSchedule();
        case 'get_numbers': return desk.numbers();
        default: return { error: 'Unknown tool.' };
      }
    } catch (err) { return { error: 'Could not read that just now.' }; }
  }
  function toolNote(name, args, out) {
    if (name === 'highlight' && out.shown) return `Showing: ${PRETTY(args.target)}`;
    if (name === 'show_tab' && out.shown) return `Opened ${out.shown}`;
    if (name === 'open_request' && out.client) return `Opened ${out.client}`;
    if (name === 'open_client' && out.name) return `Opened ${out.name}`;
    return '';
  }
  function call(name, rawArgs) {
    let args = {}; try { args = JSON.parse(rawArgs || '{}') || {}; } catch {}
    const out = runTool(name, args);
    const note = toolNote(name, args, out); if (note) addLine('act', note);
    return JSON.stringify(out).slice(0, 6000);
  }

  // ---------- Panel ----------
  const fab = document.createElement('button');
  fab.type = 'button'; fab.className = 'dg-fab'; fab.setAttribute('aria-expanded', 'false'); fab.setAttribute('aria-controls', 'dg');
  fab.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Z"/><path d="M19 11a7 7 0 0 1-14 0M12 18v3"/></svg><span>Ask the guide</span>`;
  const panel = document.createElement('section');
  panel.className = 'dg'; panel.id = 'dg'; panel.hidden = true; panel.setAttribute('aria-labelledby', 'dg-title');
  panel.innerHTML = `
   <header class="dg-head"><div><h2 id="dg-title">Desk guide</h2><p class="dg-status" id="dg-status" role="status">Ask out loud or type. I’ll show you where to click.</p></div>
    <button type="button" class="dg-x" aria-label="Close the guide"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></header>
   <ol class="dg-log" id="dg-log" aria-live="polite"></ol>
   <div class="dg-try" id="dg-try" role="group" aria-label="Try asking">
    <button type="button">How do I send a proposal?</button><button type="button">What’s overdue right now?</button><button type="button">Who’s covering calls today?</button><button type="button">Where do I log a call?</button>
   </div>
   <form class="dg-foot" id="dg-form" autocomplete="off">
    <button type="button" class="dg-mic" id="dg-mic" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3Z"/><path d="M19 11a7 7 0 0 1-14 0M12 18v3"/></svg><span id="dg-mic-t">Talk</span></button>
    <input id="dg-in" type="text" enterkeyhint="send" placeholder="Type a question…" aria-label="Type a question for the guide" maxlength="500">
    <button type="submit" class="dg-send" aria-label="Send"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg></button>
   </form>`;
  document.body.append(fab, panel);
  const $ = id => panel.querySelector('#' + id);
  const logEl = $('dg-log'), input = $('dg-in'), micBtn = $('dg-mic');
  const panelCovers = () => !panel.hidden && innerWidth < 700;
  const status = t => { $('dg-status').textContent = t; };

  const lines = new Map(); let lineSeq = 0;
  function addLine(role, text, key) {
    const id = key || `l${++lineSeq}`;
    let li = lines.get(id);
    if (!li) { li = document.createElement('li'); li.className = `dg-${role}`; lines.set(id, li); logEl.append(li); }
    li.textContent = text; li.hidden = !text;
    logEl.scrollTop = logEl.scrollHeight;
    return id;
  }
  function dropLine(id) { const li = lines.get(id); if (li) { li.remove(); lines.delete(id); } }

  let greeted = false;
  function open() {
    panel.hidden = false; fab.setAttribute('aria-expanded', 'true'); fab.hidden = true; trackEvent('guide_open', {}, true);
    hello.preload = 'auto'; // fetch the spoken greeting now, so Talk can play it at once
    if (!greeted) { greeted = true; addLine('ai', 'Hi, I’m the desk guide. Ask me how anything here works, or what’s waiting today, and I’ll show you where to click.'); }
    input.focus({ preventScroll: true });
  }
  function close() { stopVoice('Voice off.'); unhighlight(); panel.hidden = true; fab.hidden = false; fab.setAttribute('aria-expanded', 'false'); fab.focus({ preventScroll: true }); }
  fab.addEventListener('click', open);
  panel.querySelector('.dg-x').addEventListener('click', close);
  panel.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  $('dg-try').addEventListener('click', e => { const b = e.target.closest('button'); if (b) ask(b.textContent); });
  $('dg-form').addEventListener('submit', e => { e.preventDefault(); const t = input.value.trim(); if (!t) return; input.value = ''; ask(t); });
  micBtn.addEventListener('click', () => voice ? stopVoice('Voice off. You can still type.') : startVoice());

  function ask(text) {
    $('dg-try').hidden = true;
    addLine('me', text);
    if (voice) return voiceText(text);
    typed(text);
  }

  // ---------- Typed ----------
  const chat = []; let busy = false;
  async function typed(text) {
    if (busy) return; busy = true; trackEvent('question', {}, true); const mark = chat.length; chat.push({ role: 'user', content: text });
    const wait = addLine('ai dg-wait', 'Looking…'); status('Thinking…');
    try {
      for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
        const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'reply', messages: chat.slice(-60) }) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'The guide is unavailable right now.');
        if (data.tool_calls?.length && round < MAX_TOOL_ROUNDS) {
          chat.push({ role: 'assistant', content: data.reply || null, tool_calls: data.tool_calls.map(c => ({ id: c.id, type: 'function', function: { name: c.name, arguments: c.arguments } })) });
          for (const c of data.tool_calls) chat.push({ role: 'tool', tool_call_id: c.id, content: call(c.name, c.arguments) });
          continue;
        }
        const reply = data.reply || 'Sorry, I couldn’t find an answer to that.';
        chat.push({ role: 'assistant', content: reply }); dropLine(wait); addLine('ai', reply);
        break;
      }
      status('Ask another question, or press Talk to ask out loud.');
    } catch (err) {
      chat.length = mark; dropLine(wait); addLine('err', err.message || 'The guide is unavailable right now. Please try again.'); status('Something went wrong. Try again in a moment.');
    } finally { busy = false; }
  }

  // ---------- Voice ----------
  let voice = null, stream = null, voiceTimer = null, starting = false;
  const audio = new Audio(); audio.autoplay = true;
  // The spoken greeting is a recording (same voice), so it plays the moment the mic opens instead of after
  // the ~2s it takes to connect and have the AI say it. The connection is made while it plays.
  const HELLO = 'I’m listening. What would you like to know about the desk?';
  const hello = new Audio('desk-guide-hello.mp3?v=1'); hello.preload = 'none';
  function playHello() {
    return new Promise(done => {
      const end = () => { clearTimeout(t); hello.onended = hello.onerror = null; done(); };
      const t = setTimeout(end, 6000);
      hello.onended = hello.onerror = end;
      hello.currentTime = 0; hello.muted = false;
      if (hello.paused) hello.play().catch(end);
    });
  }
  function setMic(on) { micBtn.setAttribute('aria-pressed', String(on)); $('dg-mic-t').textContent = on ? 'Stop' : 'Talk'; panel.classList.toggle('dg-live', on); }
  async function startVoice() {
    if (voice || starting) return; starting = true;
    $('dg-try').hidden = true; setMic(true); status('Connecting…');
    audio.play().catch(() => {}); // unlock playback inside the tap (iOS)
    hello.muted = true; hello.play().catch(() => {}); // start it silently inside the tap (iOS); unmuted once the mic is open
    try {
      if (!window.Realtime || !navigator.mediaDevices?.getUserMedia || !window.RTCPeerConnection) throw new Error('unsupported');
      stream = await navigator.mediaDevices.getUserMedia(Realtime.micConstraints);
      // Keep the mic silent while the greeting plays, so it can't hear the greeting and take it for a question.
      const track = stream.getAudioTracks()[0]; track.enabled = false;
      addLine('ai', HELLO); status('Connecting…');
      const greeting = playHello();
      const log = Realtime.transcript();
      const getCall = () => voice;
      const erase = ids => ids.forEach(dropLine);
      const guards = [Realtime.noiseGuard(getCall, log, { onErase: erase }), Realtime.echoGuard(getCall, 0.25, { holdFloor: true, log, onErase: erase })];
      voice = await Realtime.connect({ endpoint: ENDPOINT, body: { device: Realtime.isPhone() ? 'phone' : 'computer' }, stream, audio, onEvent: ev => { log.handle(ev); guards.forEach(g => g(ev)); onVoiceEvent(ev); } });
      // The AI didn't say the greeting itself, so add it to the conversation for context.
      voice.send({ type: 'conversation.item.create', item: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: HELLO }] } });
      await greeting; if (!voice) return;
      track.enabled = true; voiceStartedAt = Date.now(); trackEvent('call_start');
      status('Listening. Ask anything, or type below.');
      checkMic(voice);
      voiceTimer = setTimeout(() => stopVoice('Voice paused after 8 minutes. Press Talk to keep going.'), MAX_VOICE_MS);
    } catch (err) {
      stopVoice();
      const denied = err && (err.name === 'NotAllowedError' || err.name === 'SecurityError');
      addLine('note', denied ? 'The microphone is blocked, so let’s type instead. You can allow it in your browser settings and press Talk again.' : 'Voice isn’t available right now, so let’s type instead. Everything works the same.');
      status('Type your question below.'); input.focus({ preventScroll: true });
    } finally { starting = false; }
  }
  // Some computers hand the browser a microphone that sends pure silence (a blocked or busy mic, a system
  // setting). Voice would then just sit there, so say so after a few seconds instead.
  const SILENT = 0.0002;
  async function checkMic(call) {
    let loudest = 0;
    for (let i = 0; i < 10; i++) {
      await new Promise(r => setTimeout(r, 500));
      if (voice !== call) return;
      const level = await call.micLevel(); if (level == null) return; // this browser doesn't report it
      loudest = Math.max(loudest, level); if (loudest >= SILENT) return;
    }
    addLine('note', 'I can’t hear anything from your microphone. Check that your browser and computer allow it (or pick another mic), then press Talk again. You can type below in the meantime.');
    status('No sound from your microphone. Type below, or check your mic.');
  }
  function stopVoice(msg) {
    clearTimeout(voiceTimer); hello.pause();
    if (voiceStartedAt) { trackEvent('call_end', { seconds: Math.round((Date.now() - voiceStartedAt) / 1000) }); voiceStartedAt = 0; }
    if (voice) { try { voice.close(); } catch {} voice = null; }
    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
    setMic(false); if (msg) status(msg);
  }
  function voiceText(text) {
    voice.send({ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] } });
    voice.send({ type: 'response.create' });
  }
  const typedIds = new Set();
  function onVoiceEvent(ev) {
    switch (ev.type) {
      case 'conversation.item.created': case 'conversation.item.added':
        // A spoken question: hold its place in the log until the transcript arrives. Typed ones are shown already.
        if (ev.item?.type === 'message' && ev.item.role === 'user') {
          if ((ev.item.content || []).some(c => c.type === 'input_text')) typedIds.add(ev.item.id);
          else addLine('me', '…', ev.item.id);
        }
        break;
      case 'conversation.item.input_audio_transcription.completed':
        if (!typedIds.has(ev.item_id)) addLine('me', String(ev.transcript || '').trim(), ev.item_id);
        break;
      case 'response.output_audio_transcript.delta': {
        const li = lines.get(ev.item_id); addLine('ai', (li ? li.textContent : '') + (ev.delta || ''), ev.item_id); break;
      }
      case 'output_audio_buffer.started': status('Speaking… (you can type too)'); break;
      case 'output_audio_buffer.stopped': case 'output_audio_buffer.cleared': if (voice) status('Listening.'); break;
      case 'response.done': {
        const fns = (ev.response?.output || []).filter(o => o.type === 'function_call');
        if (!fns.length || !voice) break;
        for (const f of fns) voice.send({ type: 'conversation.item.create', item: { type: 'function_call_output', call_id: f.call_id, output: call(f.name, f.arguments) } });
        voice.send({ type: 'response.create' });
        break;
      }
      case 'error': if (ev.error?.type === 'invalid_request_error') console.warn('Guide:', ev.error.message); break;
    }
  }
  addEventListener('pagehide', () => stopVoice());
})();
