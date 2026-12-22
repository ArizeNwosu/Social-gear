/* Client project dashboard. Reads ./project.json and draws the page.
   To add a client: copy a client folder, edit project.json. See proposals/README.md. */
(function () {
  'use strict';
  var root = document.getElementById('dashboard');
  var LABEL = { done: 'Done', active: 'In progress', waiting: 'Waiting on you', upcoming: 'Coming up' };
  var ICON = {
    done: '<path d="M4 12.5l5 5L20 6.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
    active: '<circle cx="12" cy="12" r="5" fill="currentColor"/>',
    waiting: '<path d="M12 6v7m0 4.5v.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
    upcoming: '<circle cx="12" cy="12" r="3" fill="currentColor" opacity=".45"/>'
  };

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function svg(name) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICON[name] || ICON.upcoming;      // fixed strings from ICON only, never project data
    return s;
  }
  function link(l, cls) {
    var a = el('a', cls, l.label);
    // Only web links and paths on this site. Anything else in project.json is dropped.
    if (/^(https:\/\/|mailto:|\/)/.test(l.href || '')) a.href = l.href;
    if (/^https:\/\//.test(l.href || '')) { a.target = '_blank'; a.rel = 'noopener'; }
    return a;
  }
  // Before -> after pictures for an approval item. Only image paths on this site are used.
  function compare(n) {
    if (!n.compare || n.done) return null;
    var box = el('div', 'compare');
    [['before', 'What you sent'], ['after', 'Our version']].forEach(function (k, i) {
      var c = n.compare[k[0]]; if (!c || !/^\/[\w\/.-]+\.(jpg|jpeg|png|webp)$/.test(c.src || '')) return;
      if (i && box.firstChild) box.appendChild(el('span', 'arrow', '\u2192'));
      var fig = el('figure'), im = el('img');
      im.src = c.src; im.alt = c.alt || k[1]; im.loading = 'lazy';
      fig.appendChild(im); fig.appendChild(el('figcaption', null, c.label || k[1]));
      box.appendChild(fig);
    });
    return box.firstChild ? box : null;
  }
  function status(s) { return LABEL[s.status] ? s.status : 'upcoming'; }

  function render(p) {
    document.title = p.project + ' — Project dashboard | Social Gear';
    var tracks = p.tracks || [], all = [], open = [];
    tracks.forEach(function (t) {
      (t.steps || []).forEach(function (s) {
        all.push(s);
        (s.needs || []).forEach(function (n) { if (!n.done && status(s) !== 'upcoming') open.push({ need: n, step: s }); });
      });
    });
    var done = all.filter(function (s) { return status(s) === 'done'; }).length;

    // Hero
    var hero = el('header', 'hero'), hw = el('div', 'wrap');
    hw.appendChild(el('p', 'eyebrow', 'Project dashboard · ' + p.client));
    hw.appendChild(el('h1', null, p.project));
    hw.appendChild(el('p', 'sub', p.summary));
    // Optional "live" badge: { "label": "Live and ready for use", "href": "https://...", "linkLabel": "...", "note": "..." }
    if (p.live) {
      var lv = el('p', 'live');
      lv.appendChild(el('span', 'live-pill', p.live.label || 'Live'));
      if (p.live.href) { var la = link({ label: p.live.linkLabel || p.live.href.replace(/^https?:\/\//, ''), href: p.live.href }); lv.appendChild(la); }
      if (p.live.note) lv.appendChild(el('span', 'live-note', p.live.note));
      hw.appendChild(lv);
    }
    var bar = el('div', 'bar'), track = el('div', 'bar-track'), fill = el('div', 'bar-fill');
    fill.style.width = (all.length ? Math.round(done / all.length * 100) : 0) + '%';
    track.setAttribute('role', 'img'); track.setAttribute('aria-label', done + ' of ' + all.length + ' steps done');
    track.appendChild(fill); bar.appendChild(track);
    var bl = el('div', 'bar-label');
    bl.appendChild(el('span', null, done + ' of ' + all.length + ' steps done'));
    bl.appendChild(el('span', null, 'Updated ' + p.updated));
    bar.appendChild(bl); hw.appendChild(bar); hero.appendChild(hw); root.appendChild(hero);

    var main = el('main'), w = el('div', 'wrap'); main.appendChild(w); root.appendChild(main);

    // What we need from you now
    var now = el('section', 'now');
    now.appendChild(el('h2', null, open.length ? 'What we need from you' : 'Nothing needed from you now'));
    if (open.length) {
      now.appendChild(el('p', 'lead', p.needsIntro || 'These items are open. Each one you send moves the project forward.'));
      var ul = el('ul', 'todo');
      // Items marked "first": true are shown here. The rest stay in the timeline, so the list is short.
      var first = open.filter(function (o) { return o.need.first; });
      var shown = first.length ? first : open;
      shown.forEach(function (o) {
        var li = el('li'); li.appendChild(el('span', 'box'));
        var d = el('div'); d.appendChild(el('span', 'from', o.step.title)); d.appendChild(el('b', null, o.need.text));
        if (o.need.detail) d.appendChild(el('small', null, o.need.detail));
        var cmp = compare(o.need); if (cmp) d.appendChild(cmp);
        li.appendChild(d); ul.appendChild(li);
      });
      now.appendChild(ul);
      if (shown.length < open.length) {
        var more = el('p', 'more');
        var a = el('a', null, (open.length - shown.length) + ' more items are in the timeline');
        a.href = '#timeline'; more.appendChild(a); now.appendChild(more);
      }
    } else {
      now.appendChild(el('p', 'clear', p.clearText || 'We have all that we need. The next update comes from us.'));
    }
    w.appendChild(now);

    // Timeline
    var th = el('h2', null, 'Timeline'); th.id = 'timeline'; w.appendChild(th);
    if (p.timelineIntro) w.appendChild(el('p', 'lead', p.timelineIntro));
    tracks.forEach(function (t) {
      if (tracks.length > 1 || t.title) w.appendChild(el('p', 'track-title', t.title));
      var ol = el('ol', 'steps');
      (t.steps || []).forEach(function (s) {
        var st = status(s), li = el('li', 'step ' + st), ico = el('span', 'ico');
        ico.appendChild(svg(st)); li.appendChild(ico);
        var b = el('div', 'step-body'), h = el('h3');
        h.appendChild(el('span', null, s.title)); h.appendChild(el('span', 'pill ' + st, LABEL[st]));
        b.appendChild(h);
        if (s.when) b.appendChild(el('p', 'when', s.when));
        if (s.note) b.appendChild(el('p', 'note', s.note));
        (s.links || []).forEach(function (l) { b.appendChild(link(l, 'go')); });
        if (s.needs && s.needs.length) {
          var nl = el('ul', 'needs'); nl.appendChild(el('li', 'needs-h', 'From you'));
          s.needs.forEach(function (n) {
            var ni = el('li', n.done ? 'got' : null), tk = el('i', 'tick');
            if (n.done) tk.appendChild(svg('done'));
            ni.appendChild(tk);
            var nt = el('span', null, n.text + (n.done ? ' (received)' : ''));
            if (n.detail && !n.done) nt.appendChild(el('small', null, n.detail));
            var cp = compare(n); if (cp) nt.appendChild(cp);
            ni.appendChild(nt);
            nl.appendChild(ni);
          });
          b.appendChild(nl);
        }
        li.appendChild(b); ol.appendChild(li);
      });
      w.appendChild(ol);
    });

    // Documents
    if (p.documents && p.documents.length) {
      w.appendChild(el('h2', null, 'Your documents'));
      var g = el('div', 'grid');
      p.documents.forEach(function (d) {
        var a = link({ label: '', href: d.href }, 'tile');
        a.appendChild(el('b', null, d.label)); if (d.note) a.appendChild(el('small', null, d.note));
        g.appendChild(a);
      });
      w.appendChild(g);
    }

    // Costs
    if (p.costs && p.costs.length) {
      w.appendChild(el('h2', null, 'What it costs'));
      if (p.costsIntro) w.appendChild(el('p', 'lead', p.costsIntro));
      var c = el('div', 'costs');
      p.costs.forEach(function (x) {
        var r = el('div', 'cost'); r.appendChild(el('b', null, x.item)); r.appendChild(el('span', 'amt', x.amount));
        if (x.note) r.appendChild(el('small', null, x.note));
        c.appendChild(r);
      });
      w.appendChild(c);
    }

    // FAQ
    if (p.faq && p.faq.length) {
      w.appendChild(el('h2', null, 'Questions and answers'));
      p.faq.forEach(function (f) {
        var d = el('details'); d.appendChild(el('summary', null, f.q)); d.appendChild(el('p', null, f.a));
        w.appendChild(d);
      });
    }

    // Contact
    if (p.contact) {
      var ct = el('section', 'contact');
      ct.appendChild(el('h2', null, 'A question that is not here?'));
      var cp = el('p', null, p.contact.name + ', ' + p.contact.role + '. ');
      ct.appendChild(cp);
      var line = el('p');
      line.appendChild(link({ label: p.contact.email, href: 'mailto:' + p.contact.email }));
      if (p.contact.phone) line.appendChild(document.createTextNode(' · ' + p.contact.phone));
      ct.appendChild(line); w.appendChild(ct);
    }
  }

  fetch(root.getAttribute('data-project'), { cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(render)
    .catch(function () {
      var w = el('div', 'wrap');
      w.appendChild(el('p', 'err', 'The dashboard did not load. Refresh the page, or email riz@social-gear.com.'));
      root.appendChild(w);
    });
})();
