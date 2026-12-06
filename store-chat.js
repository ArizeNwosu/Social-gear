(() => {
  // AI store-chat demo. Page config: <body data-store="jessicurl" data-greeting="..."> (the greeting must match the store's
  // greeting in lib/store-chats, which the emailed transcript uses; a test checks this).
  const STORE = document.body.dataset.store;
  const $ = id => document.getElementById(id);
  const log = $('log'), input = $('input'), form = $('composer'), chips = $('chips'), send = $('send');
  let messages = [], busy = false, sentUpTo = 0, greeting = '';

  async function api(body, { keepalive = false } = {}) {
    const res = await fetch('/api/store-chat', { method: 'POST', keepalive, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, store: STORE }) });
    if (!res.ok) { let msg = 'Something went wrong. Please try again.'; try { msg = (await res.json()).error || msg; } catch {} throw new Error(msg); }
    return res.json();
  }

  const scrollDown = () => { log.scrollTop = log.scrollHeight; };

  function bubble(role, text) {
    const el = document.createElement('div');
    el.className = `msg ${role}`;
    el.textContent = text;
    log.appendChild(el); scrollDown();
    return el;
  }

  function cards(products) {
    if (!products || !products.length) return;
    const row = document.createElement('div');
    row.className = 'cards';
    for (const p of products) {
      const a = document.createElement('a');
      a.className = 'card'; a.href = p.url; a.target = '_blank'; a.rel = 'noopener';
      if (p.image) {
        const img = document.createElement('img');
        img.src = `${p.image}${p.image.includes('?') ? '&' : '?'}width=240`; img.alt = ''; img.width = 120; img.height = 120; img.loading = 'lazy'; img.decoding = 'async';
        a.appendChild(img);
      }
      const t = document.createElement('b'); t.textContent = p.title; a.appendChild(t);
      const pr = document.createElement('small'); pr.textContent = p.available ? `From $${p.from}` : 'Sold out'; a.appendChild(pr);
      const go = document.createElement('span'); go.textContent = 'View product ↗'; a.appendChild(go);
      row.appendChild(a);
    }
    log.appendChild(row); scrollDown();
  }

  function typing(on) {
    let el = log.querySelector('.typing');
    if (on && !el) { el = document.createElement('div'); el.className = 'msg assistant typing'; el.setAttribute('aria-label', 'The Curl Guide is typing'); el.innerHTML = '<i></i><i></i><i></i>'; log.appendChild(el); scrollDown(); }
    if (!on && el) el.remove();
  }

  function setBusy(on) { busy = on; send.disabled = on; chips.querySelectorAll('button').forEach(b => { b.disabled = on; }); }

  async function ask(text) {
    text = text.trim();
    if (!text || busy) return;
    chips.hidden = true;
    bubble('user', text);
    messages.push({ role: 'user', content: text });
    input.value = ''; grow();
    setBusy(true); typing(true);
    try {
      const out = await api({ action: 'reply', messages });
      typing(false);
      bubble('assistant', out.reply);
      cards(out.products);
      messages.push({ role: 'assistant', content: out.reply });
    } catch (err) {
      typing(false);
      messages.pop();
      bubble('error', err.message);
    } finally { setBusy(false); input.focus({ preventScroll: true }); }
  }

  // Sends the finished chat to Social Gear once (on leaving the page or starting over).
  function finish() {
    if (!messages.some(m => m.role === 'user') || sentUpTo === messages.length) return;
    sentUpTo = messages.length;
    api({ action: 'end', messages }, { keepalive: true }).catch(() => {});
  }

  function reset() {
    finish();
    messages = []; sentUpTo = 0; log.textContent = '';
    bubble('assistant', greeting);
    chips.hidden = false;
  }

  function grow() { input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 120)}px`; input.style.overflowY = input.scrollHeight > 120 ? 'auto' : 'hidden'; }

  form.addEventListener('submit', e => { e.preventDefault(); ask(input.value); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(input.value); } });
  input.addEventListener('input', grow);
  chips.addEventListener('click', e => { const b = e.target.closest('button'); if (b) ask(b.textContent); });
  $('reset').addEventListener('click', reset);
  window.addEventListener('pagehide', finish);

  greeting = document.body.dataset.greeting || 'Hi! How can I help?';
  bubble('assistant', greeting);
})();
