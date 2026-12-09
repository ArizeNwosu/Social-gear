/* Demand radar board, restyled for Matt Heyn's team. Reads LEADS and FIT from prospects/manufacturing-data.js. */
(function () {
  const $ = (id) => document.getElementById(id);
  if (typeof LEADS === 'undefined') return;
  const TYPE = { expand: 'Growing now', backfill: 'Space coming back', watch: 'Context' };
  const FILTERS = [['all', 'All leads'], ['in-market', 'Already in the Valley and Ventura'], ['spillover', 'Spilling over from the South Bay'], ['expand', 'Growing now'], ['backfill', 'Space coming back']];
  let filter = 'all';
  let sel = LEADS.slice().sort((a, b) => b.score - a.score)[0].id;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  function draft(l) {
    if (l.type === 'watch') return `Talking point: ${l.angle}`;
    if (l.type === 'backfill') return `To the owner of a building ${l.name} leases today:\n\nHi [Name],\n\n${l.name} has announced it is bringing its teams onto its own campus, with the move expected around 2029. If your building is one of the spaces they lease today, the time to plan the backfill is now, not the year they leave.\n\nMy team leases buildings for owners across the Conejo and the Valley. Worth a 15-minute call?\n\n[Your name]`;
    return `Hi [Name],\n\nCongratulations on the momentum: ${l.facts[0].charAt(0).toLowerCase() + l.facts[0].slice(1)}.\n\nIf your next search includes office or engineering space north of the 405, my team covers the Conejo Valley and the San Fernando Valley, and works with Colliers colleagues on industrial. Happy to share what is available before you start. Worth a 15-minute call?\n\n[Your name]`;
  }

  function list() {
    const items = LEADS.filter((l) => filter === 'all' || l.cut === filter || l.type === filter).sort((a, b) => b.score - a.score);
    if (!items.some((l) => l.id === sel) && items[0]) sel = items[0].id;
    $('list').replaceChildren(...items.map((l) => {
      const li = el('li');
      const b = el('button'); b.type = 'button'; b.setAttribute('aria-current', String(l.id === sel));
      const body = el('span');
      body.append(el('b', null, l.name), el('span', 'need', `${TYPE[l.type]}. ${l.need}`));
      b.append(el('span', 'score', String(l.score)), body);
      b.addEventListener('click', () => { sel = l.id; list(); detail(); });
      li.append(b); return li;
    }));
  }

  function detail() {
    const l = LEADS.find((x) => x.id === sel); const d = $('detail');
    if (!l) { d.replaceChildren(); return; }
    const dl = el('dl');
    const row = (k, nodes) => { const dd = el('dd'); dd.append(...nodes); dl.append(el('dt', null, k), dd); };
    const tagged = (t, fact) => { const p = el('p'); p.append(el('span', 'tag ' + (fact ? 'tag--fact' : 'tag--inf'), fact ? 'Fact' : 'Inference'), document.createTextNode(t)); return p; };
    row('Signals', l.facts.map((f) => tagged(f, true)));
    row('Why it’s a lead', l.inf.map((f) => tagged(f, false)));
    row('Likely need', [el('p', null, l.need)]);
    row('Angle', [el('p', null, l.angle)]);
    const srcs = el('p', 'srcs'); l.src.forEach(([n, u]) => { const a = el('a', null, n); a.href = u; a.rel = 'noopener'; srcs.append(a); });
    row('Sources', [srcs]);
    const out = el('pre', 'draft-out', draft(l));
    const copy = el('button', 'btn btn--small', 'Copy the draft'); copy.type = 'button';
    copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(out.textContent); copy.textContent = 'Copied'; setTimeout(() => { copy.textContent = 'Copy the draft'; }, 1500); } catch (_) { copy.textContent = 'Select the text to copy'; } });
    const actions = el('div', 'actions'); actions.style.marginTop = 'var(--space-lg)'; actions.append(copy);
    d.replaceChildren(el('h3', null, l.name), el('p', 'what', `${l.what}. Based in ${l.base}.`), dl, out, el('p', 'note', 'A template draft from the published facts. Edit before sending; nothing is sent.'), actions);
  }

  function filters() {
    const host = $('filters');
    host.replaceChildren(...FILTERS.map(([k, label]) => {
      const b = el('button', null, label); b.type = 'button'; b.setAttribute('aria-pressed', String(k === filter));
      b.addEventListener('click', () => { filter = k; [...host.children].forEach((c, i) => c.setAttribute('aria-pressed', String(FILTERS[i][0] === k))); list(); detail(); });
      return b;
    }));
  }

  function fit() {
    const host = $('fit'); if (!host || typeof FIT === 'undefined') return;
    host.replaceChildren(...FIT.map(([req, a, b]) => { const tr = el('tr'); tr.append(el('td', null, req), el('td', a[0], a[1]), el('td', b[0], b[1])); return tr; }));
  }

  filters(); list(); detail(); fit();
})();
