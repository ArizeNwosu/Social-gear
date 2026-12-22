// Shared browser client for OpenAI Realtime over WebRTC (used by the Grace call and the voice audit).
// The server mints a short-lived secret; audio streams directly between the browser and OpenAI.
(() => {
  const CALLS_URL = 'https://api.openai.com/v1/realtime/calls';

  // `audio` must be an <audio> element created/played inside a user gesture (iOS autoplay rules).
  // holdAudio: connect now but don't start playing the AI's audio until startAudio() is called. Used when the page
  // plays its own sounds first (the ringing phone), so the two never compete for the speakers.
  // onDrop: called once if the connection dies on its own mid-call (network lost, server hung up); not on close().
  async function connect({ endpoint, body = {}, stream, audio, onEvent, holdAudio = false, onDrop }) {
    const tokenRes = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, action: 'session' }) });
    if (!tokenRes.ok) { let msg = 'The line is busy right now. Please try again.'; try { msg = (await tokenRes.json()).error || msg; } catch {} throw new Error(msg); }
    const token = await tokenRes.json();

    const pc = new RTCPeerConnection();
    let remote = null, attached = false;
    const attach = () => { if (attached || !remote) return Promise.resolve(); attached = true; audio.volume = 0.85; audio.srcObject = remote; return audio.play().catch(() => {}); }; // volume: headroom so laptop speakers don't distort
    let gotTrack; const trackReady = new Promise(r => { gotTrack = r; });
    pc.ontrack = e => {
      // A small playback buffer smooths network jitter, which otherwise sounds like crackle or static.
      try { if ('jitterBufferTarget' in e.receiver) e.receiver.jitterBufferTarget = 120; else e.receiver.playoutDelayHint = 0.12; } catch {}
      remote = e.streams[0]; gotTrack();
      if (!holdAudio) attach();
    };
    const track = stream.getAudioTracks()[0];
    pc.addTrack(track, stream);
    const dc = pc.createDataChannel('oai-events');
    dc.onmessage = e => { let ev; try { ev = JSON.parse(e.data); } catch { return; } onEvent(ev); };
    const opened = new Promise((resolve, reject) => { dc.onopen = resolve; setTimeout(() => reject(new Error('Could not connect. Please try again.')), 15000); });

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    const sdp = await fetch(CALLS_URL, { method: 'POST', body: offer.sdp, headers: { Authorization: `Bearer ${token.secret}`, 'Content-Type': 'application/sdp' } });
    if (!sdp.ok) { pc.close(); throw new Error('Could not connect. Please try again.'); }
    await pc.setRemoteDescription({ type: 'answer', sdp: await sdp.text() });
    await opened;

    let closed = false, dropped = false;
    const drop = () => { if (closed || dropped) return; dropped = true; if (onDrop) onDrop(); };
    dc.onclose = drop;
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') drop(); };
    return {
      token, track,
      // autoReply false: the caller's speech is still heard and transcribed, but the server no longer answers it on
      // its own. Used once she has said goodbye, so a cough, an echo or "thanks, bye" can't start her talking again.
      autoReply: true,
      // Starts playing the AI's audio (see holdAudio). Waits for playback to begin so nothing said is lost.
      async startAudio() { await Promise.race([trackReady, new Promise(r => setTimeout(r, 2000))]); await attach(); },
      // Loudest level the microphone has sent recently (0–1), or null if this browser doesn't report it.
      async micLevel() {
        try { let level = null; (await pc.getStats()).forEach(r => { if (r.type === 'media-source' && r.kind === 'audio' && typeof r.audioLevel === 'number') level = r.audioLevel; }); return level; }
        catch { return null; }
      },
      send(event) { if (dc.readyState === 'open') dc.send(JSON.stringify(event)); },
      // While the AI is talking, require louder speech to interrupt, so its own voice leaking from laptop
      // speakers into the microphone can't cut it off (heard as crackle) or be mistaken for the person.
      // interrupt=false: speech no longer stops the AI mid-sentence (it is still heard and answered afterwards).
      // reply=false: the server doesn't answer speech on its own either; the page decides (see echoGuard's holdFloor).
      setInterruptThreshold(threshold, interrupt = true, reply = true) {
        const vad = token.vad || { threshold: 0.6, silenceMs: 500 };
        this.send({ type: 'session.update', session: { type: 'realtime', audio: { input: { turn_detection: { type: 'server_vad', threshold, prefix_padding_ms: 300, silence_duration_ms: vad.silenceMs, interrupt_response: interrupt && this.autoReply !== false, create_response: reply && this.autoReply !== false } } } } });
      },
      setAutoReply(on) { this.autoReply = !!on; const vad = token.vad || { threshold: 0.6 }; this.setInterruptThreshold(vad.threshold, !!on); },
      say(line) { this.send({ type: 'response.create', response: { instructions: `Say exactly this, warmly and naturally, and nothing else: "${line}"` } }); },
      // Resolves once the AI's incoming audio has been quiet for `quietMs` (measured from what this browser
      // actually receives), plus a margin for the playback buffer and speakers. Used so goodbyes aren't cut off.
      async waitForSilence({ quietMs = 800, marginMs = 600, maxMs = 8000 } = {}) {
        const start = Date.now(); let quietSince = null;
        while (Date.now() - start < maxMs) {
          let level = 0;
          try { (await pc.getStats()).forEach(r => { if (r.type === 'inbound-rtp' && r.kind === 'audio') level = r.audioLevel || 0; }); } catch { break; }
          if (level < 0.01) { quietSince = quietSince || Date.now(); if (Date.now() - quietSince >= quietMs) break; }
          else quietSince = null;
          await new Promise(r => setTimeout(r, 100));
        }
        await new Promise(r => setTimeout(r, marginMs));
      },
      // Audio quality of the call so far, for diagnosing static (packet loss and concealed audio = network trouble).
      async quality() {
        try {
          const stats = await pc.getStats(); let q = null;
          stats.forEach(r => { if (r.type === 'inbound-rtp' && r.kind === 'audio') q = { packetsReceived: r.packetsReceived, packetsLost: r.packetsLost, jitterMs: Math.round((r.jitter || 0) * 1000), concealedPct: r.totalSamplesReceived ? +(100 * (r.concealedSamples || 0) / r.totalSamplesReceived).toFixed(2) : 0 }; });
          return q;
        } catch { return null; }
      },
      close() {
        if (closed) return; closed = true;
        try { dc.close(); } catch {}
        pc.getSenders().forEach(s => s.track && s.track.stop());
        pc.close(); audio.srcObject = null;
      }
    };
  }

  // Keeps user/assistant turns in conversation order, even though user transcripts arrive asynchronously.
  function transcript() {
    const order = [], items = new Map();
    const ensure = (id, role) => { if (!items.has(id)) { items.set(id, { id, role, content: '' }); order.push(id); } return items.get(id); };
    return {
      handle(ev) {
        if ((ev.type === 'conversation.item.created' || ev.type === 'conversation.item.added') && ev.item && ev.item.type === 'message' && ['user', 'assistant'].includes(ev.item.role)) {
          const m = ensure(ev.item.id, ev.item.role);
          const typed = (ev.item.content || []).filter(c => c.type === 'input_text').map(c => c.text).join(' ').trim();
          if (typed) m.content = typed; // typed turns (no audio transcript) still count
          return m;
        }
        if (ev.type === 'conversation.item.input_audio_transcription.completed') { const m = ensure(ev.item_id, 'user'); m.content = String(ev.transcript || '').trim(); return m; }
        if (ev.type === 'response.output_audio_transcript.done') { const m = ensure(ev.item_id, 'assistant'); m.content = String(ev.transcript || '').trim(); return m; }
        return null;
      },
      remove(id) { items.delete(id); const i = order.indexOf(id); if (i >= 0) order.splice(i, 1); },
      messages() { return order.map(id => items.get(id)).filter(m => m.content).map(({ role, content }) => ({ role, content })); }
    };
  }

  // Whisper's typical inventions on silence/noise, and anything with no real words.
  const PHANTOM = /^(thank you|thanks for watching|thank you for watching|thank you so much for watching|you|uh+|um+|hmm+|mm+|ah+|oh)[.!?…\s]*$/i;
  function isNoise(transcript, ms) {
    const text = String(transcript || '').trim();
    if (!/[a-z0-9]/i.test(text)) return true;
    if (ms != null && ms < 200) return true;
    return PHANTOM.test(text) && (ms == null || ms < 1200);
  }

  // Replies start instantly. If Whisper then shows the "speech" was noise, cancel that reply and erase the
  // exchange from the conversation, so the AI never responds to (or builds on) words nobody said.
  function noiseGuard(getCall, log, { onErase } = {}) {
    const spans = new Map(), replyTo = new Map(); let lastUser = null, interrupted = false, cancellingNoise = false;
    // Her own voice leaking from the speakers back into the mic is erased the same way, so she never answers herself.
    // Speech that starts while she is talking or just after (1.5s) is checked more strictly: three echoed words are
    // enough. (Two erased real answers like "One Westlake?" and left the caller in silence.)
    let aiSaid = '', prevSaid = '', aiPlaying = false, aiStoppedAt = 0;
    return ev => {
      const call = getCall(); if (!call) return;
      switch (ev.type) {
        case 'response.created': prevSaid = aiSaid || prevSaid; aiSaid = ''; break;
        case 'response.output_audio_transcript.delta': aiSaid += ev.delta || ''; break;
        case 'output_audio_buffer.started': aiPlaying = true; break;
        case 'output_audio_buffer.stopped': case 'output_audio_buffer.cleared': aiPlaying = false; aiStoppedAt = Date.now(); break;
        case 'input_audio_buffer.speech_started': spans.set(ev.item_id, { start: ev.audio_start_ms, nearAi: aiPlaying || Date.now() - aiStoppedAt < 1500 }); break;
        case 'response.done':
          if (ev.response?.status === 'cancelled' && !cancellingNoise) interrupted = true;
          else if (ev.response?.status === 'completed') interrupted = false;
          cancellingNoise = false;
          break;
        case 'input_audio_buffer.speech_stopped': { const sp = spans.get(ev.item_id); if (sp) sp.end = ev.audio_end_ms; break; }
        case 'conversation.item.created': case 'conversation.item.added':
          if (ev.item?.type === 'message' && ev.item.role === 'user') lastUser = ev.item.id;
          else if (ev.item?.type === 'message' && ev.item.role === 'assistant' && lastUser && !replyTo.has(lastUser)) replyTo.set(lastUser, ev.item.id);
          break;
        case 'conversation.item.input_audio_transcription.completed': {
          const sp = spans.get(ev.item_id), ms = sp && sp.end != null && sp.start != null ? sp.end - sp.start : null;
          const echoed = isEcho(ev.transcript, `${prevSaid} ${aiSaid}`, sp && sp.nearAi ? 3 : 4);
          if (!isNoise(ev.transcript, ms) && !echoed) break;
          const reply = replyTo.get(ev.item_id);
          if (reply) {
            cancellingNoise = true;
            call.send({ type: 'response.cancel' });
            call.send({ type: 'output_audio_buffer.clear' });
            call.send({ type: 'conversation.item.delete', item_id: reply });
            log.remove(reply);
          }
          call.send({ type: 'conversation.item.delete', item_id: ev.item_id });
          log.remove(ev.item_id);
          if (onErase) onErase([ev.item_id, reply].filter(Boolean), { echo: echoed });
          // Noise cut the AI off mid-sentence: let it pick up where it left off.
          if (interrupted && call.autoReply !== false) { interrupted = false; call.send({ type: 'response.create', response: { instructions: 'You were cut off by background noise, not by the person. Briefly finish your previous point naturally, without repeating all of it.' } }); }
          break;
        }
      }
    };
  }

  const isPhone = () => /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  // Auto-gain off: it pumps up background hiss between words (heard as static, and mistaken for speech).
  const micConstraints = { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false } };

  // Makes sure the AI never ends the conversation in silence. If it uses the closing tool (end_call /
  // finish_interview) without speaking in that response, it's told to reply to the person's last words and say
  // goodbye first. Returns 'spoken' when it's safe to end after the audio finishes, 'asked' when a spoken goodbye
  // was requested (end after that next response), otherwise null.
  // `beforeEnd(args)` may return a reason the call must not end yet (e.g. contact details still missing); the AI is
  // then told why and keeps the call going. It can block at most `maxBlocks` times so a call can never get stuck.
  function closingGuard(getCall, toolName, goodbyeInstructions, closingPattern = /\b(bye|goodbye|good night|goodnight|have a (great|good|wonderful|lovely|nice)|take care|talk soon)\b/i, { beforeEnd, maxBlocks = 2 } = {}) {
    let spoke = false, said = '', waitingForGoodbye = false, blocks = 0;
    return ev => {
      if (ev.type === 'response.created') { spoke = false; said = ''; return null; }
      if (ev.type === 'response.output_audio_transcript.delta') { said += ev.delta || ''; if (said.trim()) spoke = true; return null; }
      if (ev.type !== 'response.done') return null;
      const out = ev.response?.output || [];
      const fn = out.find(o => o.type === 'function_call' && o.name === toolName);
      const text = said + ' ' + out.flatMap(o => (o.content || []).map(c => c.transcript || c.text || '')).join(' ');
      const spokeAny = spoke || text.trim().length > 0;
      if (waitingForGoodbye && ev.response?.status === 'completed' && spokeAny) { waitingForGoodbye = false; return 'spoken'; }
      if (!fn) return null;
      if (beforeEnd && blocks < maxBlocks) {
        let args = {}; try { args = JSON.parse(fn.arguments || '{}'); } catch {}
        const reason = beforeEnd(args);
        const call = reason && getCall();
        if (call) {
          blocks++; waitingForGoodbye = false;
          call.send({ type: 'conversation.item.create', item: { type: 'function_call_output', call_id: fn.call_id, output: JSON.stringify({ ended: false, reason }) } });
          call.send({ type: 'response.create', response: { instructions: reason } });
          return 'blocked';
        }
      }
      // Only end if what it actually said is a real closing (a goodbye), not narration like "I'll wrap this up".
      if (spokeAny && closingPattern.test(text)) return 'spoken';
      const call = getCall(); if (!call) return null;
      call.send({ type: 'conversation.item.create', item: { type: 'function_call_output', call_id: fn.call_id, output: JSON.stringify({ ended: false, reason: 'The call is still open. Say a proper spoken closing first.' }) } });
      call.send({ type: 'response.create', response: { tool_choice: 'none', instructions: goodbyeInstructions } });
      waitingForGoodbye = true;
      return 'asked';
    };
  }

  // Which contact details the caller has not given yet, judged from what the caller actually said (not what the AI
  // claims). `args` are the end_call arguments: caller_name, and contact_declined when they refused twice.
  const DIGIT_WORDS = /\b(zero|oh|one|two|three|four|five|six|seven|eight|nine)\b/gi;
  function missingContact(messages, args = {}) {
    if (args.contact_declined === true) return [];
    const said = (messages || []).filter(m => m.role === 'user').map(m => String(m.content || ''));
    const digits = t => (t.match(/\d/g) || []).length + (t.match(DIGIT_WORDS) || []).length;
    const missing = [];
    if (!String(args.caller_name || '').trim()) missing.push('name');
    if (!said.some(t => digits(t) >= 7) && said.reduce((n, t) => n + digits(t), 0) < 10) missing.push('mobile number');
    if (!said.some(t => /@|\bat\b[^.?!]{0,40}\bdot\b|\b(gmail|yahoo|hotmail|outlook|icloud|aol|proton)\b|\.(com|net|org|io|co)\b/i.test(t))) missing.push('email');
    return missing;
  }

  // True when what the "person" said is really the AI's own voice leaking from the speakers back into the mic:
  // at least four words, nearly all of them a run of words the AI just said, in the same order and close together
  // (one dropped word allowed). Answers that reuse her words, like "looking to lease" after "looking to buy or
  // lease?", or short replies like "yes that's right", are never mistaken for echo.
  function isEcho(transcript, aiSaid, minWords = 4) {
    const words = t => (String(t || '').toLowerCase().match(/[a-z0-9']+/g) || []);
    const heard = words(transcript); if (heard.length < minWords) return false;
    const said = words(aiSaid);
    for (let i = 0; i < said.length; i++) {
      const end = Math.min(said.length, i + heard.length + 1);
      let k = i, matched = 0;
      for (const w of heard) { const p = said.indexOf(w, k); if (p >= 0 && p < end) { matched++; k = p + 1; } }
      if (matched / heard.length >= 0.9) return true;
    }
    return false;
  }

  // Raises the interrupt threshold while the AI speaks and restores it when it stops.
  // holdFloor (with `log`): while the AI is speaking nothing can cut it off, so room noise or its own echo never
  // makes it stop mid-sentence and restart. Anything the person says meanwhile is still heard: once the AI finishes,
  // it answers that (unless it was only noise, or its own voice echoed back, which is erased).
  // With holdFloor the floor is taken as soon as a reply starts (not when its audio starts, which left a gap while
  // the change reached the server) and kept `tailMs` after the audio stops, while the last words still play
  // through the speaker and can echo back into the mic.
  // The caller can still interrupt: speech that keeps going for `yieldMs` while she talks (her echo and room noise
  // come in short bursts at the raised threshold) makes her stop and listen, and she answers once they finish.
  // She never starts answering while the caller is still mid-sentence.
  function echoGuard(getCall, boost = 0.25, { holdFloor = false, log, onErase, tailMs = 700, yieldMs = 800 } = {}) {
    let raised = false, responding = false, said = '', lastSaid = '', playing = false, releaseTimer, noAudioTimer;
    let callerSpeaking = false, yieldTimer;
    const pending = new Map(); // user turns heard while the AI was talking: item_id -> transcript (null until known)
    const busy = () => raised || responding;
    let waitTimer;
    function flush(call) {
      if (!holdFloor || busy() || callerSpeaking || !pending.size) return;
      // Still waiting for a transcript: give it a few seconds, then answer anyway rather than leave them in silence.
      if ([...pending.values()].some(t => t === null)) { clearTimeout(waitTimer); waitTimer = setTimeout(() => { pending.forEach((t, id) => { if (t === null) pending.set(id, '?'); }); flush(call); }, 3000); return; }
      clearTimeout(waitTimer);
      const real = [...pending.values()].some(Boolean); pending.clear();
      if (real && call.autoReply !== false) call.send({ type: 'response.create' });
    }
    function raise(call, base) {
      clearTimeout(releaseTimer); releaseTimer = null;
      // Holding the floor, the server must not answer on its own: it would reply to her own echo, and when the page
      // then cancelled that reply, clearing its audio also cut off the end of her real line still playing.
      if (!raised) { raised = true; call.setInterruptThreshold(Math.min(0.92, base + boost), !holdFloor, !holdFloor); }
    }
    function lower(call, base) {
      clearTimeout(releaseTimer); releaseTimer = null; clearTimeout(noAudioTimer);
      if (raised) { raised = false; call.setInterruptThreshold(base, call.autoReply !== false); }
      flush(call);
    }
    // Hands the floor back after the tail, unless she has started talking again by then.
    function release(call, base) {
      if (!holdFloor || tailMs <= 0) return lower(call, base);
      clearTimeout(releaseTimer);
      releaseTimer = setTimeout(() => { if (!playing && !responding) lower(call, base); }, tailMs);
    }
    return ev => {
      const call = getCall(); if (!call) return;
      const base = (call.token.vad && call.token.vad.threshold) || 0.6;
      switch (ev.type) {
        case 'output_audio_buffer.started':
          playing = true; clearTimeout(noAudioTimer); raise(call, base);
          break;
        case 'output_audio_buffer.stopped': case 'output_audio_buffer.cleared':
          playing = false;
          if (raised) release(call, base); else flush(call);
          break;
        case 'response.created':
          responding = true; said = '';
          if (holdFloor) raise(call, base);
          pending.clear(); clearTimeout(waitTimer); // the server is answering already
          break;
        case 'response.output_audio_transcript.delta': said += ev.delta || ''; break;
        case 'response.done':
          responding = false; lastSaid = said || lastSaid;
          // A reply with no audio (a tool call, or cancelled before it spoke) never sends "stopped": hand the floor
          // back once it is clear no audio is coming.
          if (holdFloor && raised && !playing) { clearTimeout(noAudioTimer); noAudioTimer = setTimeout(() => { if (!playing && !responding) lower(call, base); }, said ? 1500 : 0); }
          flush(call); break;
        case 'input_audio_buffer.speech_started':
          callerSpeaking = true; clearTimeout(yieldTimer);
          if (holdFloor && (playing || responding) && call.autoReply !== false) yieldTimer = setTimeout(() => {
            if (!callerSpeaking || !(playing || responding)) return;
            call.send({ type: 'response.cancel' }); call.send({ type: 'output_audio_buffer.clear' });
          }, yieldMs);
          break;
        case 'input_audio_buffer.speech_stopped':
          callerSpeaking = false; clearTimeout(yieldTimer); flush(call);
          break;
        case 'input_audio_buffer.committed':
          if (holdFloor && busy()) pending.set(ev.item_id, null);
          break;
        case 'conversation.item.input_audio_transcription.failed':
          if (pending.has(ev.item_id)) { pending.set(ev.item_id, '?'); flush(call); }
          break;
        case 'conversation.item.input_audio_transcription.completed': {
          if (!pending.has(ev.item_id)) break;
          const text = String(ev.transcript || '').trim();
          if (isNoise(text)) { pending.set(ev.item_id, ''); } // the noise guard erases it
          else if (isEcho(text, `${lastSaid} ${said}`)) {
            pending.set(ev.item_id, '');
            call.send({ type: 'conversation.item.delete', item_id: ev.item_id });
            if (log) log.remove(ev.item_id);
            if (onErase) onErase([ev.item_id]);
          } else pending.set(ev.item_id, text);
          flush(call); break;
        }
      }
    };
  }

  // Safety net so the line never goes quiet with the AI waiting: after `idleMs` of silence it picks back up if
  //  - its last reply was cut off (cancelled, or its audio cleared): by the caller, noise, or a reply to noise that
  //    the page threw away after a few words. It finishes its point briefly, or repeats its last question.
  //  - the caller said something real that nothing answered (a reply lost or erased): it answers it.
  // It never fires while either side is talking, a reply is being made, or a transcript is still on its way, and
  // never after the goodbye (autoReply off). At most `maxNudges` in a row without the caller speaking.
  const RESUME = 'Background noise on the line cut you off. If you were in the middle of a sentence, finish that point briefly without repeating all of it; otherwise briefly repeat your last question. Never mention the noise.';
  function stallGuard(getCall, { idleMs = 3000, maxNudges = 2, onNudge } = {}) {
    let responding = false, playing = false, callerSpeaking = false, cut = false, nudges = 0, timer = null;
    const awaiting = new Set(), owed = new Set(), answered = new Set(); // answered: turns a reply already started on, whose transcript came late
    const idle = () => !responding && !playing && !callerSpeaking && !awaiting.size;
    function arm() {
      clearTimeout(timer); timer = null;
      if (!idle() || !(cut || owed.size) || nudges >= maxNudges) return;
      timer = setTimeout(() => {
        const call = getCall(); timer = null;
        if (!call || call.autoReply === false || !idle() || !(cut || owed.size)) return;
        nudges++; const why = owed.size ? 'unanswered' : 'cut off';
        call.send(owed.size ? { type: 'response.create' } : { type: 'response.create', response: { instructions: RESUME } });
        if (onNudge) onNudge(why);
      }, idleMs);
    }
    return ev => {
      switch (ev.type) {
        case 'response.created': responding = true; owed.clear(); for (const id of awaiting) answered.add(id); break;
        case 'response.done': responding = false; cut = ev.response?.status === 'cancelled'; break;
        case 'output_audio_buffer.started': playing = true; break;
        case 'output_audio_buffer.stopped': playing = false; break;
        case 'output_audio_buffer.cleared': playing = false; cut = true; break;
        case 'input_audio_buffer.speech_started': callerSpeaking = true; break;
        case 'input_audio_buffer.speech_stopped': callerSpeaking = false; break;
        case 'input_audio_buffer.committed': awaiting.add(ev.item_id); break;
        case 'conversation.item.input_audio_transcription.failed': awaiting.delete(ev.item_id); answered.delete(ev.item_id); break;
        case 'conversation.item.input_audio_transcription.completed':
          awaiting.delete(ev.item_id);
          if (!isNoise(ev.transcript)) { if (!answered.delete(ev.item_id)) owed.add(ev.item_id); nudges = 0; }
          break;
        case 'conversation.item.deleted': owed.delete(ev.item_id); break; // erased as noise or echo: nothing owed
        default: return;
      }
      arm();
    };
  }

  // ?debug=1 shows live audio stats during a call, to tell network trouble from echo or device problems.
  function debugPanel(getCall) {
    if (!/[?&]debug=1\b/.test(location.search)) return () => {};
    const el = document.createElement('pre');
    el.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99;margin:0;padding:10px 12px;background:#000c;color:#d9fa62;font:12px/1.5 ui-monospace,monospace;border-radius:8px;pointer-events:none;white-space:pre';
    document.body.append(el);
    let cutOffs = 0, turns = 0, noise = 0, talking = false; const why = {}, recent = [];
    const t0 = Date.now(), note = line => { recent.push(`${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s ${line}`); if (recent.length > 8) recent.shift(); };
    setInterval(async () => {
      const call = getCall(); if (!call) return;
      const q = await call.quality(); if (!q) return;
      el.textContent = `packets lost  ${q.packetsLost} / ${q.packetsReceived}\njitter        ${q.jitterMs} ms\naudio patched ${q.concealedPct}%\nAI cut off    ${cutOffs}${cutOffs ? `  (${Object.entries(why).map(([k, n]) => `${k} ${n}`).join(', ')})` : ''}\nyour turns    ${turns}\nnoise dropped ${noise}${recent.length ? '\n\n' + recent.join('\n') : ''}`;
    }, 1000);
    return ev => {
      if (ev.type === 'output_audio_buffer.started') { talking = true; note('she starts'); }
      if (ev.type === 'output_audio_buffer.stopped' || ev.type === 'output_audio_buffer.cleared') { if (talking) note(ev.type.endsWith('cleared') ? 'she is stopped' : 'she ends'); talking = false; }
      if (ev.type === 'input_audio_buffer.speech_started') note('you start');
      if (ev.type === 'conversation.item.deleted') note('a turn erased');
      if (ev.type === 'conversation.item.input_audio_transcription.completed') note(`you: ${String(ev.transcript || '').trim().slice(0, 28)}`);
      // Why each reply was cut off: the server heard speech (turn_detected) or the page cancelled it (client:
      // a reply to noise or echo), and whether she was already talking.
      if (ev.type === 'response.done' && ev.response?.status === 'cancelled') {
        cutOffs++;
        const k = `${ev.response.status_details?.reason === 'turn_detected' ? 'heard' : 'page'}${talking ? ' mid' : ' pre'}`;
        why[k] = (why[k] || 0) + 1;
      }
      if (ev.type === 'conversation.item.input_audio_transcription.completed') { turns++; if (isNoise(ev.transcript)) noise++; }
    };
  }

  const functionCalls = ev => ev.type === 'response.done' ? (ev.response?.output || []).filter(o => o.type === 'function_call').map(o => o.name) : [];

    // Part of the day where the business is, so greetings and goodbyes fit ("good night" only late in the evening).
  function partOfDay(now = new Date(), timeZone = 'America/Los_Angeles') {
    const h = +new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone }).format(now);
    return h < 12 ? 'morning' : h < 17 ? 'afternoon' : h < 21 ? 'evening' : 'night';
  }

  window.Realtime = { connect, transcript, functionCalls, noiseGuard, closingGuard, missingContact, echoGuard, stallGuard, isEcho, debugPanel, isNoise, isPhone, micConstraints, partOfDay };
})();
