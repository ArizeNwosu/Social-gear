// Homepage live console: runs the audit's website scan in place, then hands the result to audit.html.
(() => {
  const form = document.getElementById('lx-form');
  if (!form) return;
  const input = document.getElementById('lx-url'), out = document.getElementById('lx-out'), go = form.querySelector('.lx-go');
  const idle = out.innerHTML;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const LINES = ['Reading your homepage', 'Looking at your services', 'Checking how customers reach you', 'Preparing questions for your business'];

  function progress() {
    const list = el('ol', 'lx-steps');
    const items = LINES.map((text, i) => { const li = el('li', i ? 'is-wait' : 'is-now'); li.append(el('i', '', '✓'), el('span', '', text)); list.append(li); return li; });
    out.replaceChildren(list);
    let i = 0;
    const timer = setInterval(() => {
      if (i >= items.length - 1) return;
      items[i].className = 'is-done'; items[++i].className = 'is-now';
    }, 1800);
    return () => clearInterval(timer);
  }

  function fail(message, url) {
    const box = el('div', 'lx-result');
    box.append(el('p', 'lx-error', message));
    const link = el('a', 'lx-continue', 'Open the full audit →');
    link.href = 'audit.html' + (url ? '?site=' + encodeURIComponent(url) : '');
    box.append(link);
    out.replaceChildren(box);
  }

  function done(r) {
    const observations = (String(r.profile || '').split('Website observations:\n')[1] || '').split('\n').map(l => l.replace(/^- /, '')).filter(Boolean).slice(0, 3);
    try { sessionStorage.setItem('sg-audit-scan', JSON.stringify({ profile: r.profile, opening: r.opening, host: r.host, business: r.business, fixes: r.fixes, fixes_total: r.fixes_total, links_checked: r.links_checked, pages_checked: r.pages_checked, at: Date.now() })); } catch {}
    const box = el('div', 'lx-result');
    box.append(el('h3', '', `✓ I’ve read ${r.host || 'your site'}${r.business ? ' · ' + r.business : ''}`));
    if (observations.length) { const ul = el('ul'); observations.forEach(o => ul.append(el('li', '', o))); box.append(ul); }
    const fixes = Array.isArray(r.fixes) ? r.fixes : [];
    if (fixes.length) {
      box.append(el('p', 'lx-fixes', `Quick wins: ${fixes.length === 1 ? 'one fix' : fixes.length + ' fixes'} you can make today, starting with “${fixes[0].title}”.`));
    } else if (Array.isArray(r.fixes)) box.append(el('p', 'lx-fixes', 'Quick check: no broken links or missing basics found.'));
    box.append(el('p', '', fixes.length ? 'Continue to see every fix, then a few questions and your written audit.' : 'Next: a few questions, by voice or typing, then your written audit.'));
    const link = el('a', 'lx-continue', 'Continue my audit →'); link.href = 'audit.html';
    box.append(link);
    out.replaceChildren(box);
    link.focus({ preventScroll: true });
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const url = input.value.trim();
    if (!url) { out.replaceChildren(el('p', 'lx-error', 'Enter your website address, like yourbusiness.com.')); input.focus(); return; }
    go.disabled = true;
    const stop = progress();
    try {
      const res = await fetch('/api/audit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'scan', url }) });
      if (!res.ok) { let msg = 'I couldn’t read that site just now.'; try { msg = (await res.json()).error || msg; } catch {} throw new Error(msg); }
      done(await res.json());
    } catch (err) {
      fail(err.message || 'Something went wrong. Please try again.', url);
    } finally { stop(); go.disabled = false; }
  });
  input.addEventListener('input', () => { if (!input.value && !go.disabled) out.innerHTML = idle; });
})();
