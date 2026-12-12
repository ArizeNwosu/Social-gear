// "Call our website": while the receptionist talks, the page she names appears on the phone screen as a card that
// opens the real page. Reads the live caption, so the call code in receptionist.js is untouched.
(() => {
  const data = document.getElementById('site-pages'), caption = document.getElementById('caption'), call = document.getElementById('screen-call');
  if (!data || !caption || !call) return;
  const pages = JSON.parse(data.textContent);
  const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const keys = pages.map(p => ` ${norm(p.name)} `);

  const card = document.createElement('a');
  card.className = 'page-card'; card.target = '_blank'; card.rel = 'noopener'; card.hidden = true;
  const small = document.createElement('small'), name = document.createElement('b'), go = document.createElement('span');
  small.textContent = 'On your screen'; go.textContent = 'Open ↗';
  card.append(small, name, go);
  caption.after(card);

  let current = -1;
  function show(i) {
    if (i === current) return;
    current = i; name.textContent = pages[i].name; card.href = pages[i].url; card.hidden = false;
  }
  // The page named last wins, so the card follows the conversation.
  function latest(text) {
    const t = ` ${norm(text)} `; let best = -1, at = -1;
    keys.forEach((k, i) => { const p = t.lastIndexOf(k); if (p > at) { at = p; best = i; } });
    return best;
  }
  new MutationObserver(() => { const i = latest(caption.textContent); if (i >= 0) show(i); }).observe(caption, { childList: true, characterData: true, subtree: true });
  // A new call starts with an empty card.
  document.getElementById('call').addEventListener('click', () => { current = -1; card.hidden = true; });
})();
