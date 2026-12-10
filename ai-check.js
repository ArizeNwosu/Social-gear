// Free AI visibility check page (ai-check.html). Talks to /api/ai-check: scan the site, then ask every
// configured assistant each question twice in parallel, then score and show who AI recommends.
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const listWords = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;
  const CONCURRENCY = 6;
  let check = null, results = [], unlocked = false, contact = null;
  // The paid follow-on to the free check. Prices live here only.
  const OFFER = {
    fix: { name: 'AI Visibility Fix', price: 'US$1,500', unit: 'one time' },
    watch: { name: 'AI Visibility Watch', price: 'US$300', unit: 'a month' }
  };

  async function api(body) {
    const res = await fetch('/api/ai-check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    let data = {}; try { data = await res.json(); } catch {}
    if (!res.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
    return data;
  }
  const show = id => ['vc-start', 'vc-run', 'vc-report'].forEach(x => { $(x).hidden = x !== id; });
  function fillEngines(engines) {
    if (!engines || !engines.length) return;
    const words = listWords(engines.map(e => e.label));
    document.querySelectorAll('[data-engines]').forEach(el => { el.textContent = words; });
  }
  api({ action: 'engines' }).then(d => fillEngines(d.engines)).catch(() => {});

  $('vc-form').addEventListener('submit', async e => {
    e.preventDefault();
    const url = $('vc-url').value.trim(), status = $('vc-status');
    if (!/\.[a-z]{2,}/i.test(url)) { status.className = 'site-status error'; status.textContent = 'Enter your website address, like yourbusiness.com'; $('vc-url').focus(); return; }
    $('vc-go').disabled = true; status.className = 'site-status loading'; status.textContent = 'Reading your website…';
    try {
      check = await api({ action: 'scan', url });
      fillEngines(check.engines);
      status.textContent = ''; status.className = 'site-status';
      await run();
    } catch (err) { status.className = 'site-status error'; status.textContent = err.message; }
    finally { $('vc-go').disabled = false; }
  });

  async function run() {
    results = []; unlocked = false;
    $('vc-found').innerHTML = `<b>${esc(check.business)}</b>${esc(check.what || '')}${check.location ? ` · ${esc(check.location)}` : ''}`;
    $('vc-run-title').textContent = `Asking ${listWords(check.engines.map(e => e.label))} about ${check.category || 'your market'}…`;
    $('vc-run-lead').textContent = `Each question is asked ${check.asks} times on each assistant, with live web search on. This takes about a minute.`;
    $('vc-questions').innerHTML = check.questions.map(q => `<li>“${esc(q)}”</li>`).join('');
    show('vc-run'); $('vc-run').scrollIntoView({ behavior: 'smooth', block: 'start' });
    const jobs = [];
    for (const e of check.engines) for (let q = 0; q < check.questions.length; q++) for (let a = 0; a < check.asks; a++) jobs.push({ engine: e.id, question: q, attempt: a });
    let done = 0, i = 0;
    const tick = () => {
      const pct = Math.round(100 * done / jobs.length);
      $('vc-bar').style.width = `${Math.max(4, pct)}%`; document.querySelector('#vc-run .progress').setAttribute('aria-valuenow', pct);
      const named = results.filter(r => r.named).length;
      $('vc-run-status').textContent = `${done} of ${jobs.length} answers in${done ? ` · you were named in ${named}` : ''}`;
    };
    tick();
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, jobs.length) }, async () => {
      while (i < jobs.length) {
        const job = jobs[i++];
        try { results.push(await api({ action: 'ask', token: check.token, ...job })); }
        catch { results.push({ ...job, failed: true }); }
        done++; tick();
      }
    }));
    report();
  }

  function tally() {
    const ok = results.filter(r => !r.failed);
    const named = ok.filter(r => r.named).length;
    const rivals = new Map(), sources = new Map();
    for (const r of ok) {
      for (const n of new Set(r.rivals || [])) { const k = n.toLowerCase(); const cur = rivals.get(k) || { name: n, count: 0 }; cur.count++; rivals.set(k, cur); }
      for (const s of new Set(r.sources || [])) sources.set(s, (sources.get(s) || 0) + 1);
    }
    const byEngine = check.engines.map(e => { const rs = ok.filter(r => r.engine === e.id); return { ...e, total: rs.length, named: rs.filter(r => r.named).length }; });
    const basics = check.basics.earned;
    const mention = ok.length ? Math.round(70 * named / ok.length) : 0;
    return {
      ok, named, total: ok.length, failed: results.length - ok.length, byEngine, basics, mention, score: Math.min(100, mention + basics),
      rivals: [...rivals.values()].sort((a, b) => b.count - a.count),
      sources: [...sources.entries()].sort((a, b) => b[1] - a[1]).map(([host, count]) => ({ host, count }))
    };
  }

  // Top fixes come only from what this check measured.
  function fixesOf(t) {
    const out = [];
    if (t.named < t.total / 2 && t.sources.length) out.push({ title: 'Get listed on the sites AI reads', text: `When recommending ${check.category || 'businesses like yours'}, the assistants cited ${listWords(t.sources.slice(0, 3).map(s => s.host))}. Make sure you have a complete, reviewed profile on each.` });
    if (t.named === 0) out.push({ title: 'Answer the question AI is being asked', text: `Publish a page that plainly answers “${check.questions[0]}”, with your services, area and proof.` });
    for (const c of check.basics.checks.filter(c => c.earned < c.points).sort((a, b) => (b.points - b.earned) - (a.points - a.earned))) out.push({ title: c.label, text: `${c.detail} ${c.fix}` });
    return out.slice(0, 3);
  }

  function summary(t) {
    return { score: t.score, named: t.named, total: t.total, engines: check.engines.map(e => e.label), rivals: t.rivals.slice(0, 12).map(r => `${r.name} (${r.count})`), sources: t.sources.slice(0, 12).map(s => s.host), fixes: fixesOf(t).map(f => f.title) };
  }

  function band(score) { return score >= 70 ? 'AI regularly recommends you.' : score >= 40 ? 'AI names you sometimes, but others more often.' : 'AI isn’t recommending you yet.'; }

  function report() {
    const t = tally();
    if (!t.total) {
      $('vc-report').innerHTML = `<div class="audit-panel"><h2 class="panel-title">The assistants didn’t answer this time.</h2><p class="panel-lead">That’s on our side, not yours. Please try again in a few minutes.</p><button class="button" id="vc-restart">Try again</button></div>`;
      show('vc-report'); $('vc-restart').onclick = restart; return;
    }
    api({ action: 'finish', token: check.token, summary: summary(t) }).catch(() => {});
    const engineRows = t.byEngine.map(e => `<li><b>${esc(e.label)}</b><span>${e.total ? `named you in ${e.named} of ${e.total} answers` : 'didn’t answer'}</span></li>`).join('');
    $('vc-report').innerHTML = `
      <p class="vc-print-head">✳ Social Gear AI · Free AI visibility check · ${esc(new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }))} · social-gear.com/free-ai-check</p>
      <div class="report-hero"><div><p class="eyebrow">AI visibility · ${esc(check.host)}</p><h2>${esc(band(t.score))}</h2>
        <p>We asked ${esc(listWords(check.engines.map(e => e.label)))} ${t.total} times who to choose for ${esc(check.category || 'your kind of business')}${check.location ? ` in ${esc(check.location)}` : ''}. ${esc(check.business)} was named in <b>${t.named}</b> of those answers.${t.failed ? ` (${t.failed} ask${t.failed > 1 ? 's' : ''} didn’t come back and ${t.failed > 1 ? 'aren’t' : 'isn’t'} counted.)` : ''}</p></div>
        <div class="score" style="--s:${t.score}"><div><b>${t.score}</b><small>out of 100</small></div></div></div>
      <div class="stats"><div class="stat"><b>${t.named}/${t.total}</b><span>AI answers that named you (${t.mention} of 70 points)</span></div><div class="stat"><b>${t.rivals.length}</b><span>other businesses AI recommended</span></div><div class="stat"><b>${t.basics}/30</b><span>site basics points</span></div></div>
      <ul class="vc-engines">${engineRows}</ul>
      <div id="vc-gate"></div><div id="vc-full"></div>`;
    show('vc-report'); $('vc-report').scrollIntoView({ behavior: 'smooth', block: 'start' });
    gate(t);
  }

  function gate(t) {
    $('vc-gate').innerHTML = `<div class="audit-panel vc-unlock"><h3>See who AI recommends instead of you</h3>
      <p class="panel-lead">Add your name and email to see the full report here: every business AI named and how often, the sites it relied on, what it said, and your top 3 fixes.</p>
      <form class="contact-form" id="vc-contact" novalidate><label for="vc-name">Your name</label><input id="vc-name" autocomplete="name" maxlength="80"><label for="vc-email">Email</label><input id="vc-email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" maxlength="254"><label for="vc-phone">Mobile number (optional)</label><input id="vc-phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="30"><p class="site-status error" id="vc-contact-error" role="alert"></p><button class="button">Show my full report →</button></form>
      <p class="quiet">Social Gear gets your details and results so we can follow up. Nothing else.</p></div>`;
    $('vc-contact').addEventListener('submit', async e => {
      e.preventDefault();
      contact = { name: $('vc-name').value.trim(), email: $('vc-email').value.trim(), phone: $('vc-phone').value.trim() };
      const err = $('vc-contact-error');
      if (contact.name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact.email)) { err.textContent = 'Add your name and a valid email.'; return; }
      err.textContent = ''; e.submitter && (e.submitter.disabled = true);
      try { await api({ action: 'unlock', token: check.token, contact, summary: summary(t) }); unlocked = true; $('vc-gate').innerHTML = ''; full(t); }
      catch (x) { err.textContent = x.message; e.submitter && (e.submitter.disabled = false); }
    });
  }

  function full(t) {
    const rivals = t.rivals.length ? `<ol class="vc-rivals">${t.rivals.slice(0, 15).map(r => `<li><b>${esc(r.name)}</b><span>named in ${r.count} of ${t.total} answers</span></li>`).join('')}</ol>` : '<p class="vc-p">The assistants didn’t name specific businesses in their answers.</p>';
    const sources = t.sources.length ? `<ul class="vc-sources">${t.sources.slice(0, 12).map(s => `<li>${esc(s.host)}<span>${s.count}×</span></li>`).join('')}</ul>` : '<p class="vc-p">The assistants didn’t cite any websites.</p>';
    const fixes = fixesOf(t);
    const basics = check.basics.checks.map(c => `<li class="${c.earned >= c.points ? 'pass' : 'miss'}"><b>${esc(c.label)}</b><span>${esc(c.detail)}</span><em>${c.earned}/${c.points}</em></li>`).join('');
    const samples = check.questions.map((q, qi) => {
      const rs = t.ok.filter(r => r.question === qi);
      const pick = rs.find(r => r.named) || rs[0]; if (!pick) return '';
      const label = (check.engines.find(e => e.id === pick.engine) || {}).label;
      return `<details class="vc-answer"><summary>“${esc(q)}”<span>${rs.filter(r => r.named).length}/${rs.length} named you</span></summary><p class="vc-said"><b>${esc(label)} said:</b> ${esc(pick.excerpt)}${pick.excerpt.length >= 700 ? '…' : ''}</p></details>`;
    }).join('');
    $('vc-full').innerHTML = `
      <div class="vc-export"><button type="button" class="button" id="vc-pdf">Download report (PDF) ↓</button><span>Saves the whole report as a PDF you can keep or share.</span></div>
      <h3>Who AI recommends</h3>${rivals}
      <h3>The sites AI relied on</h3><p class="vc-p">The websites the assistants cited while answering. Being listed and reviewed on these is how you get into the answer.</p>${sources}
      ${fixes.length ? `<h3>Your top ${fixes.length} fix${fixes.length > 1 ? 'es' : ''}</h3><div class="opps">${fixes.map((f, i) => `<div class="opp"><div class="opp-num">${i + 1}</div><div><h4>${esc(f.title)}</h4><p>${esc(f.text)}</p></div></div>`).join('')}</div>` : ''}
      <h3>Site basics</h3><ul class="vc-basics">${basics}</ul>
      <h3>What the assistants said</h3>${samples}
      ${offerBlock(t)}
      <div class="next-actions vc-tail"><button class="link-button" id="vc-pdf2">Download report (PDF)</button><button class="link-button" id="vc-restart">Check another website</button></div>
      <p class="quiet">Results are a snapshot of answers given today. AI answers vary, so re-check now and then.</p>`;
    $('vc-restart').onclick = restart;
    $('vc-pdf').onclick = $('vc-pdf2').onclick = exportPdf;
    document.querySelectorAll('[data-offer]').forEach(b => { b.onclick = () => interest(b); });
  }

  // What Social Gear would do, built from this report's own findings.
  function offerBlock(t) {
    const missed = check.basics.checks.filter(c => c.earned < c.points);
    const sites = t.sources.slice(0, 5).map(x => x.host);
    const fixItems = [
      missed.length ? `Fix the ${missed.length} site basic${missed.length > 1 ? 's' : ''} this check flagged: ${listWords(missed.map(c => c.label.charAt(0).toLowerCase() + c.label.slice(1)))}.` : 'Tighten the structured data, FAQ and service-area wording AI reads.',
      `Write and publish a page that answers “${check.questions[0]}”, with your services, area and proof.`,
      sites.length ? `Claim or complete your profiles on the sites AI relied on: ${listWords(sites)}.` : 'Claim or complete your profiles on the directories and review sites in your market.',
      'Re-run this check 30 days later and send you the before and after.'
    ];
    const watchItems = [
      `A fresh check every month on ${listWords(check.engines.map(e => e.label))}, with the same questions, so changes are real.`,
      'A short email: your score, who gained or lost ground, and the sites AI is reading.',
      'One improvement made for you each month: a new answer page, a listing fix or a review push.'
    ];
    const lead = t.score < 70 ? 'fix' : 'watch';
    const card = (key, items, note) => `<div class="vc-offer${key === lead ? ' lead' : ''}"><p class="eyebrow">${key === lead ? 'Recommended for you' : key === 'fix' ? 'Get recommended' : 'Stay recommended'}</p>
      <h4>${OFFER[key].name}</h4><p class="vc-price"><b>${OFFER[key].price}</b> ${OFFER[key].unit}</p>
      <ul>${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>${note ? `<p class="vc-note">${note}</p>` : ''}
      <button type="button" class="button${key === lead ? '' : ' secondary'}" data-offer="${key}">I want the ${OFFER[key].name.replace('AI Visibility ', '')} →</button></div>`;
    return `<section class="vc-offers" aria-labelledby="vc-offer-title"><h3 id="vc-offer-title">Want AI to recommend ${esc(check.business)}?</h3>
      <p class="vc-p">Social Gear does the work this report points to. No one can promise what an AI will say, but every step goes after the reasons it picks someone else.</p>
      <div class="vc-offer-grid">${card('fix', fixItems)}${card('watch', watchItems, 'Monthly. Cancel any time.')}</div>
      <p class="vc-p vc-or">Not sure yet? <a href="book.html">Book a free call ↗</a></p>
      <p class="site-status" id="vc-offer-status" role="status"></p></section>`;
  }

  async function interest(btn) {
    const status = $('vc-offer-status'), offer = btn.dataset.offer;
    document.querySelectorAll('[data-offer]').forEach(b => { b.disabled = true; });
    status.className = 'site-status loading'; status.textContent = 'Sending…';
    try {
      await api({ action: 'interest', token: check.token, offer, contact, summary: summary(tally()) });
      status.className = 'site-status'; status.textContent = `Thanks, ${contact.name.split(' ')[0]}. Social Gear will email you at ${contact.email} about the ${OFFER[offer].name}.`;
    } catch (err) {
      status.className = 'site-status error'; status.textContent = err.message;
      document.querySelectorAll('[data-offer]').forEach(b => { b.disabled = false; });
    }
  }


  // The browser's print dialog saves the report as a PDF ("Save as PDF"); print styles in ai-check.css keep only the report.
  function exportPdf() {
    const title = document.title, open = [...document.querySelectorAll('#vc-report details:not([open])')];
    const date = new Date().toLocaleDateString('en-CA');
    document.title = `AI visibility report - ${check.host} - ${date}`;
    open.forEach(d => { d.open = true; });
    document.body.classList.add('vc-printing');
    const done = () => { document.title = title; open.forEach(d => { d.open = false; }); document.body.classList.remove('vc-printing'); removeEventListener('afterprint', done); };
    addEventListener('afterprint', done);
    window.print();
  }

  function restart() { check = null; results = []; $('vc-url').value = ''; show('vc-start'); $('vc-start').scrollIntoView({ behavior: 'smooth', block: 'start' }); $('vc-url').focus(); }
  $('vc-again').addEventListener('click', e => { if (!$('vc-start').hidden) return; e.preventDefault(); $('vc-report').scrollIntoView({ behavior: 'smooth' }); });
})();
