// Writes proposals/<slug>.html for every receptionist made with lib/receptionists/define.js.
// Run after adding or editing one: node scripts/build-receptionist-pages.js
const fs = require('node:fs'), path = require('node:path');
const RECEPTIONISTS = require('../lib/receptionists');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function render(r) {
  const b = esc(r.business), n = esc(r.receptionist), i = esc(r.receptionist[0]), p = r.page;
  const pages = JSON.stringify(r.pages.map(({ name, url }) => ({ name, url }))).replace(/</g, '\\u003c');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content"><meta name="theme-color" media="(prefers-color-scheme: light)" content="#10221a"><meta name="theme-color" media="(prefers-color-scheme: dark)" content="#10221a"><title>Call ${n} · ${b} AI Receptionist Demo · Social Gear AI</title><meta name="description" content="A live AI receptionist demo built by Social Gear AI from ${b}'s public website."><link rel="canonical" href="https://www.social-gear.com/proposals/${r.slug}.html"><meta name="robots" content="noindex, nofollow"><link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Manrope:wght@500;600;700;800&display=swap" rel="stylesheet"><link rel="icon" href="../favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="../mobile.css"><link rel="stylesheet" href="../receptionist.css?v=8"></head>
<body data-business="${r.slug}" data-receptionist="${n}" data-caller-id="${b}" data-site="${esc(r.site)}">
<main class="stage">
 <section class="phone" aria-live="polite">
  <div class="statusbar" aria-hidden="true"><span id="clock">9:41</span><span>●●●● 5G ▮</span></div>
  <div class="notification" id="notification" hidden>
   <button type="button" id="open-message"><span class="n-app"><b>💬 MESSAGES</b><small>now</small></span><strong>${n} · ${b}</strong><span id="notification-text"></span></button>
  </div>
  <div class="screen" id="screen-idle">
   <div class="idle-top"><h1>${b}</h1><p class="sub">${esc(p.sub)}</p></div>
   <div class="avatar large" aria-hidden="true">${i}</div>
   <button class="call-button" id="call" type="button"><span aria-hidden="true">✆</span> Call our website</button>
   <p class="hint" id="idle-hint">Tap to call. Allow the microphone, then just talk. ${n} will put the right page on your screen.</p>
  </div>
  <div class="screen" id="screen-call" hidden>
   <div class="call-top"><div class="avatar" id="avatar" aria-hidden="true">${i}</div><h2 id="call-name">${b}</h2><p id="call-status">calling…</p></div>
   <p class="caption" id="caption"></p>
   <div class="state" id="state" hidden><span class="meter" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><span id="state-text"></span></div>
   <div class="call-controls"><button type="button" class="hangup" id="hangup" aria-label="End call">✆</button></div>
  </div>
  <div class="screen messages" id="screen-messages" hidden>
   <header class="thread-head"><div class="avatar small" aria-hidden="true">${i}</div><div><b>${n} · ${b}</b><small>Text message · now</small></div></header>
   <div class="thread" id="thread"></div>
   <details class="card"><summary>Details ${n} took down</summary><dl id="details"></dl></details>
   <details class="card"><summary>Full call transcript</summary><ol class="transcript" id="transcript"></ol></details>
   <div class="again"><button type="button" class="ctl" id="call-again">Call again</button></div>
  </div>
 </section>
 <aside class="about">
  <h2>${esc(p.headline)}</h2>
  <p>${esc(p.about)}</p>
  <p class="tries-label">Try saying</p>
  <ul class="tries">${p.tries.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
  <p><a class="button" href="../book.html">Talk to Social Gear about this ↗</a></p>
  <p class="fine">Independent demo by Social Gear AI. Not an official ${b} service, and no real calls or texts are made. ${n} cannot dispatch anyone or reach the ${b} team. Voice is processed live by OpenAI to run the demo. When you hang up, the details you shared and the call transcript are sent to Social Gear so we can follow up. For real help, ${p.phone ? `call ${b} at ${esc(p.phone)}` : `email ${b} at ${esc(p.email)}`}.</p>
 </aside>
</main>
<script type="application/json" id="site-pages">${pages}</script>
<script src="../realtime.js?v=15"></script><script src="../receptionist.js?v=14"></script><script src="../site-pages.js?v=1"></script>
</body></html>
`;
}

const built = Object.values(RECEPTIONISTS).filter(r => r.page);
if (require.main === module) for (const r of built) { fs.writeFileSync(path.join(__dirname, '..', 'proposals', `${r.slug}.html`), render(r)); console.log(`proposals/${r.slug}.html`); }
module.exports = { render, built };
