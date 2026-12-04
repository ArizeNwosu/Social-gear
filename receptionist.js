(() => {
  // Page config: <body data-business="stone-supply-co" data-receptionist="Sofia" data-caller-id="Stone Supply Co." data-site="stonesupplyco.la">
  const PAGE = document.body.dataset;
  const BUSINESS = PAGE.business, NAME = PAGE.receptionist || 'the receptionist', CALLER_ID = PAGE.callerId || '', SITE = PAGE.site || '';
  const $ = id => document.getElementById(id);
  const screens = { idle: $('screen-idle'), call: $('screen-call'), messages: $('screen-messages') };
  const show = name => Object.entries(screens).forEach(([k, el]) => { el.hidden = k !== name; });
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const MAX_CALL_MS = 8 * 60 * 1000;

  let playing = false, ctx, stream, call, log, guard, closer, echo, debug, active = false, timerId, startedAt, greeting = '', hangupTimer, endingAfterGoodbye = false, maxTimer, liveCaption = '', captionItem = null;

  const tick = () => { $('clock').textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/, ''); };
  tick(); setInterval(tick, 20000);

  async function api(body) {
    const res = await fetch('/api/receptionist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, business: BUSINESS }) });
    if (!res.ok) { let msg = 'The line dropped.'; try { msg = (await res.json()).error || msg; } catch {} throw new Error(msg); }
    return res.json();
  }

  // ---------- Phone sounds (synthesized) ----------
  function tone(freqs, seconds, gain = 0.12) {
    const g = ctx.createGain(); g.gain.value = 0; g.connect(ctx.destination);
    const t = ctx.currentTime;
    g.gain.linearRampToValueAtTime(gain, t + 0.03); g.gain.setValueAtTime(gain, t + seconds - 0.05); g.gain.linearRampToValueAtTime(0, t + seconds);
    freqs.forEach(f => { const o = ctx.createOscillator(); o.frequency.value = f; o.connect(g); o.start(t); o.stop(t + seconds); });
    return sleep(seconds * 1000);
  }
  const ringOnce = () => tone([440, 480], 2, 0.1);          // North American ringback
  const hangupTone = async () => { for (let i = 0; i < 3; i++) { await tone([480, 620], 0.25, 0.08); await sleep(200); } };
  const textChime = async () => { await tone([1318], 0.12, 0.08); await tone([1760], 0.2, 0.08); };

  // ---------- UI ----------
  function setState(kind, text) { const s = $('state'); s.hidden = !kind; s.className = `state ${kind || ''}`; $('state-text').textContent = text || ''; }
  // Show only the newest few lines so long replies never spill over the name and timer.
  function caption(text) {
    const max = 170; let t = text;
    if (t.length > max) { t = t.slice(-max); t = '…' + t.slice(t.indexOf(' ') + 1); }
    $('caption').textContent = t;
  }
  function startTimer() {
    startedAt = Date.now();
    timerId = setInterval(() => { const s = Math.floor((Date.now() - startedAt) / 1000); $('call-status').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, 500);
  }

  // ---------- Realtime events ----------
  function onEvent(ev) {
    log.handle(ev);
    if (guard) guard(ev);
    if (echo) echo(ev);
    if (debug) debug(ev);
    const closing = closer ? closer(ev) : null;
    if (closing === 'spoken') { endingAfterGoodbye = true; clearTimeout(hangupTimer); hangupTimer = setTimeout(endCall, 15000); if (!playing) hangUpWhenQuiet(); } // safety net; normally ends when her audio stops
    else if (closing === null) goodbyeWithoutHangUp(ev);
    switch (ev.type) {
      case 'input_audio_buffer.speech_started':
        heard = true;
        if (endingAfterGoodbye || saidGoodbye) { endingAfterGoodbye = false; saidGoodbye = false; clearTimeout(hangupTimer); } // caller kept talking: don't hang up on them
        setState('listening', 'Listening…'); break;
      case 'response.created': liveCaption = ''; break;
      case 'response.output_audio_transcript.delta':
        if (ev.item_id !== captionItem) { captionItem = ev.item_id; liveCaption = ''; }
        liveCaption += ev.delta || ''; caption(liveCaption); break;
      case 'output_audio_buffer.started': playing = true; setState('speaking', `${NAME} is speaking`); break;
      case 'output_audio_buffer.stopped': case 'output_audio_buffer.cleared':
        playing = false;
        // 'stopped' means OpenAI finished sending; the last words are still in the playback buffer and speakers.
        if (endingAfterGoodbye) hangUpWhenQuiet();
        else if (saidGoodbye) { clearTimeout(hangupTimer); hangupTimer = setTimeout(() => { if (saidGoodbye) { endingAfterGoodbye = true; endCall(); } }, 5000); setState('listening', 'Listening…'); }
        else setState('listening', 'Listening…');
        break;
      case 'error': console.warn('Realtime error', ev.error); break;
    }
  }

  // Hang up once her last words have finished playing.
  function hangUpWhenQuiet() {
    clearTimeout(hangupTimer); const c = call; if (!c) return;
    hangupTimer = setTimeout(endCall, 9000);
    c.waitForSilence().then(() => { if (endingAfterGoodbye) endCall(); });
  }

  // She said goodbye but forgot to hang up (no end_call): rather than sit in silence, hang up if the caller says
  // nothing for 5 seconds after she finishes. If contact details are still missing, she asks for them instead.
  const GOODBYE = /\b(bye|goodbye|good night|goodnight|have a (great|good|wonderful|lovely|nice)|take care|talk soon)\b/i;
  let saidGoodbye = false, goodbyeNudges = 0;
  function goodbyeWithoutHangUp(ev) {
    if (ev.type === 'response.created') { saidGoodbye = false; return; }
    if (ev.type !== 'response.done' || ev.response?.status !== 'completed' || endingAfterGoodbye || !active) return;
    const out = ev.response.output || [];
    if (out.some(o => o.type === 'function_call')) return;
    const text = out.flatMap(o => (o.content || []).map(c => c.transcript || c.text || '')).join(' ').trim();
    if (!GOODBYE.test(text) || /\?\s*$/.test(text)) return; // a question means she's waiting for an answer
    const missing = Realtime.missingContact(log.messages(), { caller_name: 'known' }); // her name check needs end_call
    if (missing.length && goodbyeNudges < 2) {
      goodbyeNudges++;
      call.send({ type: 'response.create', response: { instructions: `The call is NOT over: you still need the caller's ${missing.join(' and ')}. In one short, warm sentence ask only for their ${missing[0]}, then wait for their answer.` } });
      return;
    }
    saidGoodbye = true;
    if (!playing) { clearTimeout(hangupTimer); hangupTimer = setTimeout(() => { if (saidGoodbye) { endingAfterGoodbye = true; endCall(); } }, 5000); }
  }

  // ---------- The call ----------
  async function startCall() {
    $('call').disabled = true; $('notification').hidden = true;
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    await ctx.resume();
    const audio = new Audio(); audio.autoplay = true; audio.setAttribute('playsinline', ''); audio.play().catch(() => {}); // unlock playback inside the tap
    try {
      stream = await navigator.mediaDevices.getUserMedia(Realtime.micConstraints);
    } catch {
      $('idle-hint').textContent = `Microphone access is needed to talk to ${NAME}. Allow it in your browser settings and try again.`;
      $('call').disabled = false; return;
    }
    stream.getAudioTracks()[0].enabled = false; // stay muted until the receptionist has answered
    log = Realtime.transcript(); guard = Realtime.noiseGuard(() => call, log, { onErase: () => { caption(''); setState('listening', 'Listening…'); } });
    echo = Realtime.echoGuard(() => call, undefined, { holdFloor: true, log, onErase: () => setState('listening', 'Listening…') }); debug = debug || Realtime.debugPanel(() => call);
    closer = Realtime.closingGuard(() => call, 'end_call', "Reply warmly and specifically to what the caller just said. Only if they gave you a mobile number, tell them their summary text is on its way; otherwise tell them how to reach the team. Then say a friendly goodbye such as 'Have a wonderful night!'. Two short sentences, spoken naturally, no narration.", undefined, { beforeEnd: contactCheck }); active = true; endingAfterGoodbye = false; saidGoodbye = false; goodbyeNudges = 0; playing = false; liveCaption = ''; startedAt = 0;
    show('call'); $('hangup').hidden = false; $('call-name').textContent = CALLER_ID; $('call-status').textContent = 'calling…'; caption(''); setState(null);
    screens.call.classList.add('ringing');

    // Connect while the phone rings, so the receptionist answers the moment the second ring ends.
    const connecting = Realtime.connect({ endpoint: '/api/receptionist', body: { business: BUSINESS, device: Realtime.isPhone() ? 'phone' : 'computer', voice: new URLSearchParams(location.search).get('voice') || undefined }, stream, audio, onEvent, holdAudio: true }).then(c => { call = c; return c; });
    connecting.catch(() => {});
    await ringOnce(); if (!active) return; await sleep(2500); if (!active) return; await ringOnce(); if (!active) return;
    let c;
    try { c = await connecting; } catch (e) { return failCall(e.message); }
    if (!active) { c.close(); return; }
    greeting = c.token.greeting || '';
    screens.call.classList.remove('ringing');
    $('call-name').textContent = c.token.receptionist || NAME; startTimer();
    // Stop the ring-tone engine and start her audio BEFORE she speaks. Switching audio over mid-greeting stalled
    // playback, and the browser then played the backlog sped up to catch up.
    await ctx.suspend().catch(() => {});
    await c.startAudio(); if (!active) return;
    await sleep(150);
    c.say(greeting);
    setTimeout(() => { if (active) { c.track.enabled = true; watchMic(c); } }, 1200);
    maxTimer = setTimeout(endCall, MAX_CALL_MS);
  }

  // If the caller's microphone sends no sound at all, tell them on screen instead of leaving them in silence.
  let heard = false;
  function watchMic(c) {
    heard = false; let loudest = 0, checks = 0;
    const id = setInterval(async () => {
      if (!active || call !== c || heard) return clearInterval(id);
      const level = await c.micLevel();
      if (level == null) return clearInterval(id); // this browser can't tell us; don't guess
      loudest = Math.max(loudest, level);
      if (++checks >= 16 && loudest < 0.0005) { clearInterval(id); setState('warning', 'We can’t hear your microphone. Check it’s on and allowed for this site, then call again.'); }
    }, 500);
  }

  // No call ends without the caller's name, mobile number and email (unless they refused twice).
  function contactCheck(args) {
    const missing = Realtime.missingContact(log.messages(), args);
    if (!missing.length) return null;
    return `The call is NOT over: you still need the caller's ${missing.join(', ')}. Do not say goodbye. In one short, warm sentence ask only for their ${missing[0]} (for example "Before I let you go, what's the best mobile number for the team to text your summary to?"), then wait for their answer. If you already have it, confirm it back to them. Only if they have refused twice, call end_call with contact_declined set to true.`;
  }

  async function failCall(message) {
    active = false; screens.call.classList.remove('ringing');
    stream && stream.getTracks().forEach(t => t.stop());
    $('call-status').textContent = 'Call failed'; caption(message); setState(null); $('hangup').hidden = true;
    await sleep(2500); show('idle'); $('call').disabled = false;
  }

  async function endCall() {
    if (!active) return; active = false;
    clearTimeout(hangupTimer); clearTimeout(maxTimer); clearInterval(timerId);
    if (call) { call.quality().then(q => { if (q) console.info('Call audio quality', q); window.__lastCallQuality = q; }); await sleep(50); call.close(); call = null; }
    stream && stream.getTracks().forEach(t => t.stop());
    setState(null); screens.call.classList.remove('ringing'); caption('');
    $('call-status').textContent = startedAt ? `Call ended · ${$('call-status').textContent}` : 'Call ended';
    $('hangup').hidden = true;
    await ctx.resume().catch(() => {});
    await hangupTone();
    $('call').disabled = false;
    const messages = log.messages().filter((m, i) => !(i === 0 && m.role === 'assistant')); // the scripted greeting is added server-side
    if (!messages.some(m => m.role === 'user')) { show('idle'); return; }
    let sum;
    try { sum = await api({ action: 'summary', messages }); } catch { show('idle'); return; }
    renderMessage(sum, messages);
    $('notification-text').textContent = sum.message;
    $('notification').hidden = false;
    textChime().catch(() => {});
    if (navigator.vibrate) navigator.vibrate([80, 60, 80]);
  }

  function linkify(text) {
    const esc = text.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    if (!SITE) return esc;
    const re = new RegExp(String.raw`\b((?:https?:\/\/)?(?:www\.)?` + SITE.replace(/\./g, '\\.') + String.raw`[^\s,)]*)`, 'g');
    return esc.replace(re, m => {
      const tail = (m.match(/[.!?;:]+$/) || [''])[0], url = m.slice(0, m.length - tail.length); // keep sentence punctuation out of the link
      return `<a href="${url.startsWith('http') ? url : 'https://' + url}" target="_blank" rel="noopener">${url}</a>${tail}`;
    });
  }
  function renderMessage(sum, messages) {
    $('thread').innerHTML = `<div class="bubble">${linkify(sum.message)}</div>`;
    const dl = $('details'); dl.innerHTML = '';
    (sum.fields || []).forEach(({ label, value }) => { const dt = document.createElement('dt'); dt.textContent = label; const dd = document.createElement('dd'); dd.textContent = value; dl.append(dt, dd); });
    const ol = $('transcript'); ol.innerHTML = '';
    [{ role: 'assistant', content: greeting }, ...messages].forEach(m => { const li = document.createElement('li'); const b = document.createElement('b'); b.textContent = m.role === 'user' ? 'You: ' : `${NAME}: `; li.append(b, m.content); ol.append(li); });
  }

  $('call').onclick = () => startCall();
  $('hangup').onclick = () => endCall();
  $('open-message').onclick = () => { $('notification').hidden = true; show('messages'); };
  $('call-again').onclick = () => { show('idle'); };
})();
