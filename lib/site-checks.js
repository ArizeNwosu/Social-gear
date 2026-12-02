// Quick website fixes for the free AI audit: deterministic checks on the pages the scan already read, plus a broken
// link check. Every finding is something the code verified (no AI judgement), worded for a business owner with the
// business reason and the fix. Analytics is deliberately not checked: it is often loaded after cookie consent or by a
// tag manager, so its absence from the page source proves nothing. Absences are phrased as "on the pages we reviewed", since only a few pages are read.
const { assertPublic, normalizeUrl } = require('./site-scan');

const LINK_LIMIT = 30, LINK_TIMEOUT_MS = 4000, LINK_CONCURRENCY = 8, MAX_FINDINGS = 6;
const UA = 'Mozilla/5.0 (compatible; SocialGearAudit/1.0)';

// Returns 'broken' only when a link is clearly gone (404/410 or the domain doesn't exist). Anything else, including
// sites that block automated visitors (403, 429, 5xx, timeouts), counts as fine so we never raise a false alarm.
async function probe(url, fetchImpl = fetch, assertHost = assertPublic) {
  const request = async (target, method) => {
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), LINK_TIMEOUT_MS);
    try {
      const res = await fetchImpl(target, { method, redirect: 'manual', signal: ctrl.signal, headers: { 'User-Agent': UA, Accept: 'text/html,*/*' } });
      try { await res.body?.cancel?.(); } catch {}
      return res;
    } catch { return null; } finally { clearTimeout(t); }
  };
  const nextOf = (res, from) => (res.status >= 300 && res.status < 400 && res.headers.get('location')) ? normalizeUrl(new URL(res.headers.get('location'), from).href) : undefined;
  let current = url;
  for (let hop = 0; hop <= 3; hop++) {
    try { await assertHost(current.hostname); }
    catch (e) { return e.code === 'ENOTFOUND' ? 'broken' : 'ok'; }
    let res = await request(current, 'HEAD'); if (!res) return 'ok';
    // Some servers mishandle HEAD: confirm anything doubtful with a normal GET before deciding.
    if ([403, 404, 405, 410, 501].includes(res.status)) { res = await request(current, 'GET'); if (!res) return 'ok'; }
    const next = nextOf(res, current);
    if (next === null) return 'ok';
    if (next) { current = next; continue; }
    return res.status === 404 || res.status === 410 ? 'broken' : 'ok';
  }
  return 'ok';
}

async function brokenLinks(pages, fetchImpl, assertHost) {
  const seen = new Map();
  for (const p of pages) {
    for (const m of p.html.matchAll(/<a\b[^>]*\bhref=["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
      let u; try { u = new URL(m[1].trim(), p.url); } catch { continue; }
      if (!['http:', 'https:'].includes(u.protocol)) continue;
      u.hash = '';
      const n = normalizeUrl(u.href); if (!n || seen.has(n.href)) continue;
      const label = m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
      seen.set(n.href, { url: n, page: p.url.pathname || '/', label });
      if (seen.size >= LINK_LIMIT) break;
    }
    if (seen.size >= LINK_LIMIT) break;
  }
  const items = [...seen.values()], broken = [];
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(LINK_CONCURRENCY, items.length) }, async () => {
    while (i < items.length) { const it = items[i++]; if (await probe(it.url, fetchImpl, assertHost) === 'broken') broken.push(it); }
  }));
  return { checked: items.length, broken };
}

// pages: [{ url: URL, html }], the homepage first. signals: the scan's combined signals.
async function checkSite({ pages, signals = {}, now = new Date(), fetchImpl, assertHost } = {}) {
  const home = pages[0];
  const empty = skipped => ({ findings: [], total: 0, linksChecked: 0, pagesChecked: pages.map(p => p.url.pathname || '/'), skipped });
  if (!home) return empty(true);
  // A bot wall, a challenge page or a site that builds its content with JavaScript would look like it is "missing"
  // everything. If the page we received is too thin to judge, report nothing rather than raise false alarms.
  const visible = home.html.replace(/<(script|style|noscript|template)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (visible.length < 250 || /just a moment|cf-browser-verification|challenge-platform|captcha|access denied|attention required|enable javascript/i.test(home.html.slice(0, 20000))) return empty(true);
  const all = pages.map(p => p.html).join('\n');
  const h = home.html;
  const found = [];
  const add = (id, title, why, fix) => found.push({ id, title, why, fix });

  const links = await brokenLinks(pages, fetchImpl, assertHost);
  if (links.broken.length) {
    const n = links.broken.length;
    const where = links.broken.slice(0, 3).map(b => `${b.label ? `“${b.label}”` : b.url.href} on ${b.page}`).join('; ');
    add('broken-links', `${n} broken link${n > 1 ? 's' : ''} on your site`, `Visitors who click ${n > 1 ? 'them' : 'it'} hit a dead page and often leave. Found: ${where}.`, 'Update or remove each link so it points to a live page.');
  }
  if (home.url.protocol === 'http:') add('no-https', 'Your site is not secure (no https)', 'Browsers label it “Not secure”, which puts visitors off, especially on forms.', 'Turn on SSL (usually free with your host) and redirect http to https.');
  if (!/<meta[^>]+name=["']viewport/i.test(h)) add('no-viewport', 'Your homepage isn’t set up for phones', 'Without a mobile viewport setting, phones show a shrunken desktop page that is hard to read and tap.', 'Add a mobile viewport tag, or switch to a mobile-friendly theme.');
  if (signals.phone_listed && !/href=["']tel:/i.test(all)) add('no-tap-to-call', 'Your phone number can’t be tapped to call', 'Mobile visitors have to copy the number by hand, and some won’t bother.', 'Make the number a tap-to-call link (href="tel:...").');
  const title = ((h.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').trim();
  if (!title || /^(home|untitled|homepage|index|my site)$/i.test(title)) add('weak-title', title ? `Your page title is just “${title.slice(0, 30)}”` : 'Your homepage has no page title', 'The title is the headline Google shows in search results and the label on the browser tab.', 'Use your business name plus what you do and where, for example “Acme Plumbing · 24/7 Plumber in Ventura”.');
  if (!/<meta[^>]+(?:name|property)=["'](?:description|og:description)["'][^>]*content=["'][^"']{10,}/i.test(h)) add('no-description', 'No description for Google search results', 'Without one, Google picks a random snippet of your page to show under your name.', 'Add a one or two sentence meta description that says what you do and for whom.');
  if (!/<h1\b/i.test(h)) add('no-h1', 'Your homepage has no main heading', 'Search engines and screen readers use the main heading to understand what the page is about.', 'Make the headline at the top of your homepage a proper H1 heading.');
  if (!/application\/ld\+json/i.test(all)) add('no-schema', 'Google can’t read your business details directly', 'Business data markup lets Google show your hours, address and reviews accurately. None was found on the pages we reviewed.', 'Add LocalBusiness structured data (many site builders and SEO plugins do this in a few clicks).');
  if (!/<meta[^>]+property=["']og:image["']/i.test(h)) add('no-share-image', 'Shared links to your site show no preview image', 'When someone posts or texts your link, it shows as plain text instead of an eye-catching card.', 'Add a share image (og:image), ideally your logo or a photo of your work.');
  const imgs = [...h.matchAll(/<img\b[^>]*>/gi)].map(m => m[0]);
  const noAlt = imgs.filter(t => !/\balt\s*=/i.test(t)).length;
  if (noAlt >= 3) add('missing-alt', `${noAlt} of ${imgs.length} homepage images have no description`, 'Image descriptions (alt text) help Google understand your photos and are needed for visitors using screen readers.', 'Add a short description to each image in your site editor.');
  const years = [...all.matchAll(/(?:©|&copy;|&#169;|copyright)\s*(?:\d{4}\s*(?:-|–|&ndash;)\s*)?(\d{4})/gi)].map(m => Number(m[1])).filter(y => y > 1990 && y <= now.getFullYear());
  if (years.length && Math.max(...years) < now.getFullYear() - 1) add('old-copyright', `Your footer still says © ${Math.max(...years)}`, 'An old year makes the site look unmaintained, and visitors may wonder if you’re still in business.', 'Update the year, or set it to update automatically.');

  return { findings: found.slice(0, MAX_FINDINGS), total: found.length, linksChecked: links.checked, pagesChecked: pages.map(p => p.url.pathname || '/'), skipped: false };
}

module.exports = { checkSite, probe, brokenLinks };
