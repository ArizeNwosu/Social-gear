/* Render helpers reused from case-studies/manufacturing-radar.html, with
   optional filters for prospect-specific cuts. */
const $ = (id) => document.getElementById(id);
let sample = null;
let filter = "all";
let leadSet = typeof LEADS !== "undefined" ? LEADS.slice() : [];
let sel = leadSet[0] ? leadSet[0].id : null;

const TYPE_LABEL = { expand: "Growing now", backfill: "Space coming back", watch: "Context" };

function setLeadSet(list) {
  leadSet = list.slice();
  if (!leadSet.some((l) => l.id === sel)) sel = leadSet[0] ? leadSet[0].id : null;
}

function renderStats(hostId) {
  const host = $(hostId || "stats");
  if (!host || typeof STATS === "undefined") return;
  host.replaceChildren();
  STATS.forEach((s) => {
    const d = document.createElement("div");
    d.className = "stat";
    const b = document.createElement("b");
    b.textContent = s.n;
    const t = document.createElement("span");
    t.textContent = s.t;
    const a = document.createElement("a");
    a.href = s.u;
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = s.s;
    d.append(b, t, a);
    host.append(d);
  });
}

function renderFilters(kind) {
  const host = $("filters");
  if (!host) return;
  const FILTERS = kind === "cut"
    ? [["all", "All leads"], ["in-market", "In Valley & Ventura"], ["spillover", "Spillover from the South Bay"], ["expand", "Growing now"], ["backfill", "Space coming back"], ["watch", "Context"]]
    : [["all", "All leads"], ["expand", "Growing now"], ["backfill", "Space coming back"], ["watch", "Context"]];
  host.replaceChildren();
  FILTERS.forEach(([k, l]) => {
    const b = document.createElement("button");
    b.className = "chip";
    b.type = "button";
    b.textContent = l;
    b.setAttribute("aria-pressed", k === filter);
    b.onclick = () => {
      filter = k;
      [...host.children].forEach((c, i) => c.setAttribute("aria-pressed", FILTERS[i][0] === k));
      renderList();
    };
    host.append(b);
  });
}

function matchesFilter(l) {
  if (filter === "all") return true;
  if (filter === "in-market" || filter === "spillover") return l.cut === filter;
  return l.type === filter;
}

function renderList() {
  const host = $("list");
  if (!host) return;
  const items = leadSet.filter(matchesFilter).sort((a, b) => b.score - a.score);
  host.replaceChildren(...items.map((l) => {
    const b = document.createElement("button");
    b.className = "lead";
    b.type = "button";
    b.setAttribute("aria-current", l.id === sel);
    const sc = document.createElement("div");
    sc.className = "sc";
    sc.textContent = l.score;
    const body = document.createElement("div");
    const h = document.createElement("h3");
    h.textContent = l.name;
    const p = document.createElement("p");
    p.textContent = l.need;
    const pill = document.createElement("span");
    pill.className = "pill " + l.type;
    pill.textContent = TYPE_LABEL[l.type];
    body.append(h, p, pill);
    if (l.cut && typeof CUT_LABELS !== "undefined") {
      const cut = document.createElement("span");
      cut.className = "pill";
      cut.style.marginLeft = "6px";
      cut.textContent = CUT_LABELS[l.cut];
      body.append(cut);
    }
    b.append(sc, body);
    b.onclick = () => { sel = l.id; renderList(); renderDetail(); };
    return b;
  }));
}

function li(text, kind) {
  const d = document.createElement("div");
  const t = document.createElement("span");
  t.className = "tag " + kind;
  t.textContent = kind === "fact" ? "Fact" : "Inference";
  d.append(t, document.createTextNode(text));
  return d;
}

function template(l) {
  if (l.type === "watch") return `Talking point: ${l.angle}`;
  if (l.type === "backfill") return `To the owner of a building ${l.name} leases today:\n\nHi [Name],\n\nYou may have seen that ${l.name} is consolidating onto its own campus, with the move expected around 2029. If your building is one of the spaces they lease today, the time to plan the backfill is now, not the year they leave.\n\nMy team has been tracking where aerospace and advanced manufacturing demand is moving as South Bay supply runs out, and the Valley and Ventura County are next. I'd like to show you who is likely to be in the market by then. Worth a 15-minute call?\n\n[Broker name]`;
  return `Hi [Name],\n\nCongratulations on the momentum: ${l.facts[0].charAt(0).toLowerCase() + l.facts[0].slice(1)}. My team has been focused on space for fast-growing aerospace and advanced manufacturing companies across the Valley, Santa Clarita and Ventura County.\n\nWith South Bay supply essentially gone, I've been mapping buildings north of the 405 that meet the power, clear height and security specs your kind of operation needs. Happy to share what's available before you start a search. Worth a 15-minute call?\n\n[Broker name]`;
}

async function runDraft(l, out, note, btn) {
  if (!sample) { out.textContent = template(l); return; }
  btn.disabled = true;
  out.textContent = "Thinking…";
  const facts = { company: l.name, what: l.what, base: l.base, published_facts: l.facts, our_inferences_not_facts: l.inf, likely_need: l.need, angle: l.angle };
  try {
    await sample(`Write a short first-touch email from a commercial real estate broker whose team is expanding from office into manufacturing and advanced-industrial space in the San Fernando Valley, Santa Clarita and Ventura County. Recipient: the person who handles real estate at the company below.
Rules: use only the published facts; never state an inference as fact; no invented numbers, buildings or names; under 120 words; warm, specific, no hype; one clear ask (a 15-minute call); sign "[Broker name]". If the lead type is landlord-side backfill, write to the owner of a building the company leases instead and say so in one line above the email.
Lead type: ${l.type}
Company facts (JSON): ${JSON.stringify(facts)}`, { modelTier: "quick", onText: ({ text }) => { out.textContent = text; } });
    note.textContent = "Drafted by Claude from the published facts. Review before sending; nothing is sent.";
  } catch (e) {
    if (e && e.code === "not_granted") sample = null;
    out.textContent = (e && e.text) || template(l);
    note.textContent = "Showing the template draft.";
  }
  btn.disabled = false;
}

function renderDetail() {
  const d = $("detail");
  if (!d) return;
  const l = leadSet.find((x) => x.id === sel);
  d.replaceChildren();
  if (!l) return;
  const h = document.createElement("h3");
  h.textContent = l.name;
  const w = document.createElement("p");
  w.className = "what";
  w.textContent = `${l.what} · ${l.base}`;
  const kv = document.createElement("dl");
  kv.className = "kv";
  const add = (k, nodes) => {
    const dt = document.createElement("dt");
    dt.textContent = k;
    const dd = document.createElement("dd");
    dd.append(...nodes);
    kv.append(dt, dd);
  };
  add("Signals", l.facts.map((f) => li(f, "fact")));
  add("Why it's a lead", l.inf.map((f) => li(f, "inf")));
  const need = document.createElement("span");
  need.textContent = l.need;
  add("Likely need", [need]);
  const ang = document.createElement("span");
  ang.textContent = l.angle;
  add("Angle", [ang]);
  const src = document.createElement("div");
  src.className = "sources";
  l.src.forEach(([n, u]) => {
    const a = document.createElement("a");
    a.href = u;
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = n;
    src.append(a);
  });
  const row = document.createElement("div");
  row.className = "row";
  const draft = document.createElement("button");
  draft.className = "btn";
  draft.type = "button";
  draft.textContent = sample ? "Draft outreach with Claude" : "Draft outreach";
  const copy = document.createElement("button");
  copy.className = "btn ghost";
  copy.type = "button";
  copy.textContent = "Copy";
  row.append(draft, copy);
  const out = document.createElement("pre");
  out.className = "out";
  out.textContent = template(l);
  const note = document.createElement("p");
  note.className = "note";
  note.textContent = "Template draft. Nothing is sent.";
  d.append(h, w, kv, src, row, out, note);
  draft.onclick = () => runDraft(l, out, note, draft);
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(out.textContent);
      copy.textContent = "Copied";
      setTimeout(() => { copy.textContent = "Copy"; }, 1500);
    } catch (_) {
      const r = document.createRange();
      r.selectNodeContents(out);
      const s = getSelection();
      s.removeAllRanges();
      s.addRange(r);
    }
  };
}

function renderFit() {
  const host = $("fit");
  if (!host || typeof FIT === "undefined") return;
  host.replaceChildren();
  FIT.forEach(([req, a, b]) => {
    const tr = document.createElement("tr");
    const t = document.createElement("td");
    t.textContent = req;
    tr.append(t);
    [a, b].forEach(([k, v]) => {
      const td = document.createElement("td");
      td.className = k;
      td.textContent = (k === "ok" ? "✓ " : k === "no" ? "✕ " : "? ") + v;
      tr.append(td);
    });
    host.append(tr);
  });
}

function startRadar(options) {
  const opts = options || {};
  if (opts.leads) setLeadSet(opts.leads);
  else setLeadSet(typeof LEADS !== "undefined" ? LEADS : []);
  filter = "all";
  renderStats();
  renderFilters(opts.filterKind || "type");
  renderList();
  renderDetail();
  renderFit();
  (async () => {
    try {
      const s = await window.claude?.use?.("sample");
      if (s) { sample = s; renderDetail(); }
    } catch (_) { /* public site has no Claude sample hook; template is shown */ }
  })();
}

function renderZoningCards(items, whyKey) {
  const host = $("zoning-cards");
  if (!host) return;
  host.replaceChildren();
  items.forEach((item) => {
    const art = document.createElement("article");
    art.className = "card";
    const head = document.createElement("div");
    head.className = "card-head";
    const left = document.createElement("div");
    const h = document.createElement("h3");
    h.textContent = item.title;
    const where = document.createElement("div");
    where.className = "where";
    where.textContent = item.where;
    left.append(h, where);
    const st = document.createElement("span");
    st.className = "status" + (item.statusKind ? " " + item.statusKind : "");
    st.textContent = item.status;
    head.append(left, st);
    const chips = document.createElement("div");
    chips.className = "chips";
    item.chips.forEach(([cls, label]) => {
      const c = document.createElement("span");
      c.className = "chip " + cls;
      c.textContent = label;
      chips.append(c);
    });
    const summary = document.createElement("p");
    summary.textContent = item.summary;
    art.append(head, chips, summary);
    if (item.update) {
      const upd = document.createElement("p");
      const tag = document.createElement("span");
      tag.className = "tag " + (item.updated ? "updated" : "snapshot");
      tag.textContent = item.updated ? "Updated Nov 29" : "Nov 5 snapshot";
      upd.append(tag, document.createTextNode(" " + item.update));
      art.append(upd);
    }
    const why = document.createElement("p");
    why.className = "why";
    const wb = document.createElement("b");
    wb.textContent = "Why it matters ";
    why.append(wb, document.createTextNode(item[whyKey] || item.whyBroker));
    art.append(why);
    const dl = document.createElement("dl");
    dl.className = "facts";
    item.facts.forEach(([k, v]) => {
      const wrap = document.createElement("div");
      const dt = document.createElement("dt");
      dt.textContent = k;
      const dd = document.createElement("dd");
      dd.textContent = v;
      wrap.append(dt, dd);
      dl.append(wrap);
    });
    const srcWrap = document.createElement("div");
    const dt = document.createElement("dt");
    dt.textContent = "Sources";
    const dd = document.createElement("dd");
    item.sources.forEach(([n, u], i) => {
      if (i) dd.append(document.createTextNode(" · "));
      const a = document.createElement("a");
      a.href = u;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = n;
      dd.append(a);
    });
    srcWrap.append(dt, dd);
    dl.append(srcWrap);
    art.append(dl);
    host.append(art);
  });
}

function renderAlsoTable(rows) {
  const host = $("zoning-also");
  if (!host) return;
  host.replaceChildren();
  rows.forEach((r) => {
    const tr = document.createElement("tr");
    const td0 = document.createElement("td");
    if (r.href) {
      const a = document.createElement("a");
      a.href = r.href;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = r.project;
      td0.append(a);
    } else {
      td0.textContent = r.project;
    }
    const td1 = document.createElement("td");
    td1.textContent = r.city;
    const td2 = document.createElement("td");
    td2.className = "num";
    td2.textContent = r.what;
    const td3 = document.createElement("td");
    td3.textContent = r.status;
    const td4 = document.createElement("td");
    td4.textContent = r.contact;
    tr.append(td0, td1, td2, td3, td4);
    host.append(tr);
  });
}

function renderListings() {
  const host = $("listings");
  if (!host || typeof AW_LISTINGS === "undefined") return;
  host.replaceChildren();
  AW_LISTINGS.forEach((l) => {
    const tr = document.createElement("tr");
    const cells = [
      [l.title, l.href],
      [l.city, null],
      [l.sf.toLocaleString("en-US") + " SF", null],
      [l.rent, null],
      [l.note || "—", null]
    ];
    cells.forEach(([text, href]) => {
      const td = document.createElement("td");
      if (href) {
        const a = document.createElement("a");
        a.href = href;
        a.target = "_blank";
        a.rel = "noopener";
        a.textContent = text;
        td.append(a);
      } else td.textContent = text;
      tr.append(td);
    });
    host.append(tr);
  });
}
