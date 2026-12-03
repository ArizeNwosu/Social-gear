(() => {
  const OPENING = "Hi, I'm the Social Gear AI Sherpa. In about five minutes I'll learn how your business runs, then show you exactly where AI can save time and win more customers. To start, what's your name, and what does your business do?";
  const $ = id => document.getElementById(id);
  const steps = ['step-site', 'step-mode', 'step-interview', 'step-contact', 'step-building', 'step-report'];
  const show = id => steps.forEach(s => { $(s).hidden = s !== id; });
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let mode = 'type', messages = [], busy = false, done = false, profile = '', opening = OPENING;
  let host = '', business = '', sessionId = newId(), started = false, reported = false;
  let contact = null; // { name, email, phone } from the form before the report; required to see it
  let fixes = [], fixInfo = null; // verified website quick fixes from the scan (lib/site-checks.js)
  const fixTitles = () => fixes.map(f => f.title);
  let call, log, guard, closer, echo, debug, bubbles = new Map(), openingItem = null, finishing = false, finishTimer;

  function newId() { return (crypto.randomUUID && crypto.randomUUID()) || String(Date.now()) + Math.random().toString(16).slice(2); }

  async function api(body) {
    if (body.action === 'reply' || body.action === 'report') body = { ...body, profile, opening, sessionId, mode: mode.startsWith('voice') ? 'voice' : mode, website: host, fixes: fixTitles(), contact };
    const res = await fetch('/api/audit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!res.ok) { let msg = 'Something went wrong. Please try again.'; try { msg = (await res.json()).error || msg; } catch {} throw new Error(msg); }
    return res.json();
  }

  // ---------- Leads: every audit is recorded, finished or not ----------
  function recordStart() {
    if (started) return; started = true;
    fetch('/api/audit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'lead', status: 'started', sessionId, mode, website: host, business, fixes: fixTitles() }) }).catch(() => {});
  }
  function recordAbandon() {
    if (!started || reported) return;
    const msgs = currentMessages();
    if (!msgs.some(m => m.role === 'user')) return;
    reported = true;
    const payload = JSON.stringify({ action: 'lead', status: 'abandoned', sessionId, mode, website: host, business, fixes: fixTitles(), contact: contact || { name: $('c-name').value, email: $('c-email').value, phone: $('c-phone').value }, opening, messages: msgs.slice(-60) });
    navigator.sendBeacon('/api/audit', new Blob([payload], { type: 'application/json' }));
  }
  window.addEventListener('pagehide', recordAbandon);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') recordAbandon(); });

  // ---------- Chat UI ----------
  function bubble(text, who) {
    const el = document.createElement('div'); el.className = `msg ${who}`; el.textContent = text;
    $('chat').append(el); $('chat').scrollTop = $('chat').scrollHeight; return el;
  }
  function setProgress(p) { $('progress-bar').style.width = `${Math.max(5, p)}%`; $('progress-bar').parentElement.setAttribute('aria-valuenow', String(p)); }
  const userTurns = () => currentMessages().filter(m => m.role === 'user').length;
  function updateFinish() { $('finish').hidden = done || userTurns() < 3; }
  function voiceState(kind, text) {
    const bar = $('voice-bar'); bar.hidden = mode !== 'voice' || !kind; bar.className = `voice-bar ${kind || ''}`;
    $('voice-state').textContent = text || '';
  }

  // ---------- Voice: OpenAI Realtime (live, interruptible) ----------
  const currentMessages = () => mode === 'voice' && log ? log.messages().filter((m, i) => !(i === 0 && m.role === 'assistant')) : messages;

  function onEvent(ev) {
    const item = log.handle(ev);
    if (guard) guard(ev);
    if (echo) echo(ev);
    if (debug) debug(ev);
    if (closer && closer(ev) === 'spoken') { finishing = true; clearTimeout(finishTimer); finishTimer = setTimeout(finishVoice, 15000); } // normally ends when the audio stops
    switch (ev.type) {
      case 'conversation.item.created': case 'conversation.item.added':
        if (!item || bubbles.has(item.id)) break;
        if (item.role === 'assistant' && !openingItem) { openingItem = item.id; bubbles.set(item.id, $('chat').querySelector('.msg.ai')); break; }
        bubbles.set(item.id, bubble(item.role === 'user' ? '…' : '', item.role === 'user' ? 'me pending' : 'ai'));
        break;
      case 'conversation.item.input_audio_transcription.completed': {
        const el = bubbles.get(ev.item_id);
        if (el) { if (item.content) { el.textContent = item.content; el.classList.remove('pending'); } else el.remove(); }
        setProgress(Math.min(95, 5 + userTurns() * 10)); updateFinish();
        break;
      }
      case 'response.output_audio_transcript.delta': {
        const el = bubbles.get(ev.item_id);
        if (el && ev.item_id !== openingItem) { el.textContent += ev.delta || ''; $('chat').scrollTop = $('chat').scrollHeight; }
        break;
      }
      case 'response.output_audio_transcript.done': { const el = bubbles.get(ev.item_id); if (el && ev.item_id !== openingItem && item?.content) el.textContent = item.content; break; }
      case 'input_audio_buffer.speech_started':
        if (finishing) { finishing = false; clearTimeout(finishTimer); } // they kept talking: keep the interview going
        voiceState('listening', 'Listening… just talk naturally'); break;
      case 'output_audio_buffer.started': voiceState('speaking', 'Sherpa is speaking… interrupt any time'); break;
      case 'output_audio_buffer.stopped':
        if (finishing) { clearTimeout(finishTimer); finishTimer = setTimeout(finishVoice, 9000); call.waitForSilence().then(() => { if (finishing) finishVoice(); }); } // let the last words finish playing else voiceState('listening', 'Listening… just talk naturally');
        break;
      case 'error': console.warn('Realtime error', ev.error); break;
    }
  }

  async function startVoice() {
    const audio = new Audio(); audio.autoplay = true; audio.setAttribute('playsinline', ''); audio.play().catch(() => {}); // unlock playback inside the tap
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia(Realtime.micConstraints); }
    catch { bubble('I couldn’t access your microphone, so let’s type instead. You can turn the microphone on in your browser settings any time.', 'ai'); return toTyping(); }
    stream.getAudioTracks()[0].enabled = false;
    log = Realtime.transcript(); bubbles = new Map(); openingItem = null; finishing = false;
    echo = Realtime.echoGuard(() => call); debug = debug || Realtime.debugPanel(() => call);
    closer = Realtime.closingGuard(() => call, 'finish_interview', 'Reply warmly and specifically to what they just said, thank them by name, and tell them their AI audit is being prepared now. Two short sentences.', /\b(audit|report)\b/i);
    guard = Realtime.noiseGuard(() => call, log, { onErase: ids => ids.forEach(id => { const el = bubbles.get(id); if (el && id !== openingItem) el.remove(); bubbles.delete(id); }) });
    voiceState('thinking', 'Connecting…');
    try { call = await Realtime.connect({ endpoint: '/api/audit', body: { profile, opening, device: Realtime.isPhone() ? 'phone' : 'computer' }, stream, audio, onEvent }); }
    catch (e) { stream.getTracks().forEach(t => t.stop()); bubble(`${e.message} Let’s type instead.`, 'ai'); return toTyping(); }
    if (mode !== 'voice') { call.close(); return; }
    call.say(opening);
    setTimeout(() => { if (call) call.track.enabled = true; }, 1200);
  }

  function closeVoice() {
    clearTimeout(finishTimer);
    const msgs = currentMessages();
    if (call) { call.close(); call = null; }
    $('chat').querySelectorAll('.msg.pending').forEach(el => el.remove());
    return msgs;
  }
  function toTyping() {
    messages = closeVoice(); mode = 'type'; voiceState(null);
    $('composer').hidden = false; $('switch-mode').hidden = true; $('answer').focus(); updateFinish();
  }
  function finishVoice() {
    if (mode !== 'voice' || done) return;
    messages = closeVoice(); mode = 'voice-done'; voiceState(null); done = true; setProgress(100);
    buildReport();
  }

  // ---------- Interview (typed) ----------
  async function answer(text, finish = false) {
    if (busy || done) return;
    busy = true;
    if (text) { bubble(text, 'me'); messages.push({ role: 'user', content: text }); }
    const typing = bubble('', 'ai typing');
    try {
      const out = await api({ action: 'reply', messages, finish });
      typing.remove();
      bubble(out.reply, 'ai'); messages.push({ role: 'assistant', content: out.reply });
      setProgress(out.done ? 100 : out.progress);
      done = out.done; updateFinish();
      if (done) return buildReport();
    } catch (e) {
      typing.remove(); bubble(e.message, 'ai');
      if (text) { messages.pop(); }
    } finally { busy = false; }
  }

  async function start(chosen) {
    mode = chosen; show('step-interview'); $('chat').innerHTML = ''; messages = []; done = false; reported = false; setProgress(5);
    $('composer').hidden = mode === 'voice'; $('switch-mode').hidden = mode !== 'voice'; updateFinish();
    bubble(opening, 'ai');
    recordStart();
    if (mode === 'voice') startVoice(); else $('answer').focus();
  }

  // ---------- Report ----------
  // Nobody sees the report without leaving a name, email and mobile number, so every audit can be followed up.
  const digits = v => v.replace(/\D/g, '').length;
  function contactProblem(c) {
    if (c.name.length < 2) return ['c-name', 'Add your name.'];
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.email)) return ['c-email', 'Add a valid email, like you@yourbusiness.com.'];
    if (digits(c.phone) < 10 || digits(c.phone) > 15) return ['c-phone', 'Add your mobile number with area code.'];
    return null;
  }
  function askContact() {
    show('step-contact'); $('contact-error').textContent = '';
    $('step-contact').scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => $('c-name').focus({ preventScroll: true }), 300);
  }
  $('contact-form').onsubmit = e => {
    e.preventDefault();
    const c = { name: $('c-name').value.trim(), email: $('c-email').value.trim(), phone: $('c-phone').value.trim() };
    const problem = contactProblem(c);
    if (problem) { $('contact-error').textContent = problem[1]; $(problem[0]).focus(); return; }
    contact = c; buildReport();
  };

  async function buildReport() {
    if (!contact) return askContact();
    show('step-building');
    const lines = ['Reviewing your answers', 'Mapping where your time goes', 'Matching AI tools to your workflows', 'Estimating hours saved', 'Writing your recommendations'];
    let i = 0; const t = setInterval(() => { $('building-text').textContent = lines[++i % lines.length]; }, 1800);
    try {
      const r = await api({ action: 'report', messages });
      reported = true; renderReport(r); show('step-report');
      $('step-report').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      if (/mobile number/.test(e.message)) { contact = null; askContact(); $('contact-error').textContent = e.message; return; }
      show('step-interview'); mode = 'type'; $('composer').hidden = false; $('switch-mode').hidden = true;
      bubble(`${e.message} Tap “Finish and get my audit” to try again.`, 'ai'); done = false; $('finish').hidden = false;
    } finally { clearInterval(t); }
  }

  function renderReport(r) {
    const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    const opps = r.opportunities.map((o, i) => `<div class="opp"><span class="opp-num">${i + 1}</span><div><h4>${esc(o.title)}</h4>${o.today ? `<p><b>Today:</b> ${esc(o.today)}</p>` : ''}<p><b>With AI:</b> ${esc(o.solution)}</p><div class="tags"><span class="tag">${esc(o.build)}</span><span class="tag ${o.impact === 'High' ? 'high' : ''}">${esc(o.impact)} impact</span>${o.hours_saved ? `<span class="tag">${esc(o.hours_saved)}</span>` : ''}</div></div></div>`).join('');
    const wins = r.quick_wins.map(w => `<li>${esc(w)}</li>`).join('');
    const notes = encodeURIComponent(`From my AI audit (${r.business}): ${r.headline}`);
    $('step-report').innerHTML = `
      <div class="report-hero"><div><p class="eyebrow">AI INTELLIGENCE AUDIT · ${esc(date)}</p><h2>${esc(r.headline)}</h2><p>${esc(r.summary)}</p></div>
      <div class="score" style="--s:${r.score}" role="img" aria-label="AI opportunity score ${r.score} out of 100"><div><b>${r.score}</b><small>AI opportunity</small></div></div></div>
      <div class="stats"><div class="stat"><b>${esc(r.hours_per_week || '–')}</b><span>hours a week AI could give back</span></div><div class="stat"><b>${r.opportunities.length}</b><span>opportunities identified</span></div><div class="stat"><b>${esc(r.opportunities[0]?.build || '–')}</b><span>where we’d start</span></div></div>
      <h3>Where AI can help ${esc(r.business || 'your business')}</h3><div class="opps">${opps}</div>
      ${fixes.length ? `<h3>Website fixes you can make today</h3><ol class="fix-list">${fixItems()}</ol>` : ''}
      ${wins ? `<h3>Quick wins you can try this week</h3><ul class="wins">${wins}</ul>` : ''}
      <div class="next"><div><p class="eyebrow">OUR RECOMMENDATION</p><h3>Start with: ${esc(r.recommended_start.offer)}</h3><p>${esc(r.recommended_start.why)}</p>${r.first_build ? `<p><b>First build:</b> ${esc(r.first_build)}</p>` : ''}</div>
      <div class="next-actions"><a class="button" href="book.html?notes=${notes}">Book a free review of my audit ↗</a><button type="button" class="link-button" id="print-report">Save as PDF</button><button type="button" class="link-button" id="restart">Start a new audit</button></div></div>
      <p class="quiet">Estimates are directional and based only on your answers. We’ll confirm scope, costs, data access and security in writing before any work begins.</p>`;
    $('print-report').onclick = () => window.print();
    $('restart').onclick = () => { resetSite(); contact = null; ['c-name', 'c-email', 'c-phone'].forEach(id => { $(id).value = ''; }); sessionId = newId(); started = false; reported = false; show('step-site'); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  }

  // ---------- Website step ----------
  function resetSite() { profile = ''; opening = OPENING; host = ''; business = ''; fixes = []; fixInfo = null; $('site-found').hidden = true; $('site-status').textContent = ''; $('site-status').className = 'site-status'; }
  $('site-form').onsubmit = async e => {
    e.preventDefault();
    const url = $('site-url').value.trim(), status = $('site-status');
    if (!url) { status.className = 'site-status error'; status.textContent = 'Enter your website address, like yourbusiness.com.'; return; }
    $('site-go').disabled = true; status.className = 'site-status loading';
    const lines = ['Reading your homepage…', 'Looking at your services…', 'Checking how customers reach you…', 'Preparing questions for your business…'];
    let i = 0; status.textContent = lines[0];
    const t = setInterval(() => { status.textContent = lines[Math.min(++i, lines.length - 1)]; }, 1800);
    try {
      const r = await api({ action: 'scan', url });
      profile = r.profile; opening = r.opening || OPENING; host = r.host || ''; business = r.business || '';
      setFixes(r); foundNote(r); status.textContent = '';
      show('step-mode');
    } catch (err) {
      status.className = 'site-status error'; status.textContent = err.message;
      $('no-site').textContent = 'Continue without my website';
    } finally { clearInterval(t); $('site-go').disabled = false; }
  };
  $('no-site').onclick = () => { resetSite(); show('step-mode'); };

  // Arriving from the homepage console: reuse its scan, or prefill the address it was given.
  function foundNote(r) {
    const obs = (String(r.profile || '').split('Website observations:\n')[1] || '').split('\n').map(l => l.replace(/^- /, '')).filter(Boolean).slice(0, 3);
    $('site-found').innerHTML = `<b>✓ I’ve read ${esc(r.host)}${r.business ? ` · ${esc(r.business)}` : ''}</b>Your questions will be tailored to what I found.${obs.length ? `<ul>${obs.map(o => `<li>${esc(o)}</li>`).join('')}</ul>` : ''}${fixCard()}`;
    $('site-found').hidden = false;
  }
  function setFixes(r) {
    fixes = (Array.isArray(r.fixes) ? r.fixes : []).filter(f => f && f.title).slice(0, 6);
    fixInfo = Array.isArray(r.fixes) ? { total: Number(r.fixes_total) || fixes.length, links: Number(r.links_checked) || 0, pages: (r.pages_checked || []).length } : null;
  }
  const fixItems = () => fixes.map(f => `<li><b>${esc(f.title)}</b><span>${esc(f.why)}</span><span class="fix-how"><b>Fix:</b> ${esc(f.fix)}</span></li>`).join('');
  // Immediate value before the interview: verified quick fixes for their site.
  function fixCard() {
    if (!fixInfo) return '';
    const checked = `We checked ${fixInfo.pages} page${fixInfo.pages === 1 ? '' : 's'}${fixInfo.links ? ` and ${fixInfo.links} links` : ''}.`;
    if (!fixes.length) return `<div class="quick-fixes ok"><p class="eyebrow">QUICK WINS ON YOUR SITE</p><h3>No quick fixes needed. Nice work.</h3><p class="fix-note">${checked} Next, a few questions about how your business runs, so we can show where AI fits.</p></div>`;
    const more = fixInfo.total > fixes.length ? ` Showing the top ${fixes.length} of ${fixInfo.total}.` : '';
    return `<div class="quick-fixes"><p class="eyebrow">QUICK WINS ON YOUR SITE</p><h3>${fixes.length === 1 ? 'One quick fix' : `${fixes.length} quick fixes`} you can make today</h3><ol class="fix-list">${fixItems()}</ol><p class="fix-note">${checked}${more} These will also be in your written audit. Next, a few questions about how your business runs, so we can show where AI fits.</p></div>`;
  }
  try {
    const saved = JSON.parse(sessionStorage.getItem('sg-audit-scan') || 'null');
    sessionStorage.removeItem('sg-audit-scan');
    const site = new URLSearchParams(location.search).get('site');
    if (saved && saved.profile && Date.now() - saved.at < 30 * 60 * 1000) {
      profile = String(saved.profile); opening = saved.opening || OPENING; host = saved.host || ''; business = saved.business || '';
      setFixes(saved); foundNote({ profile, host, business }); show('step-mode');
    } else if (site) $('site-url').value = site.slice(0, 200);
  } catch {}

  // ---------- Wiring ----------
  document.querySelectorAll('.mode-card').forEach(b => { b.onclick = () => start(b.dataset.mode); });
  $('composer').onsubmit = e => { e.preventDefault(); const v = $('answer').value.trim(); if (!v || busy) return; $('answer').value = ''; answer(v); };
  $('answer').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('composer').requestSubmit(); } });
  $('switch-mode').onclick = toTyping;
  $('finish').onclick = () => { if (mode === 'voice') return finishVoice(); answer('', true); };
})();
