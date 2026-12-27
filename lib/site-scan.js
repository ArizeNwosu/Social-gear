// Reads a small business website (homepage + up to 2 key pages) for audit context.
// Guards against SSRF: http(s) only, standard ports, public IPs only (checked on every redirect hop), size and time limits.
const dns = require('node:dns').promises;
const net = require('node:net');

const MAX_BYTES = 1_500_000, TIMEOUT_MS = 8000, MAX_REDIRECTS = 3, MAX_TEXT = 4500;

function privateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  const v = ip.toLowerCase();
  if (v.startsWith('::ffff:')) return privateIp(v.slice(7));
  return v === '::' || v === '::1' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe8') || v.startsWith('fe9') || v.startsWith('fea') || v.startsWith('feb') || v.startsWith('ff');
}

function normalizeUrl(input) {
  let raw = String(input || '').trim();
  if (!raw || raw.length > 300) return null;
  if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`;
  try {
    const u = new URL(raw);
    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return null;
    if (u.port && !['80', '443'].includes(u.port)) return null;
    if (!u.hostname.includes('.') || net.isIP(u.hostname.replace(/^\[|\]$/g, ''))) return null;
    u.hash = '';
    return u;
  } catch { return null; }
}

async function assertPublic(hostname) {
  // Any lookup failure means the domain doesn't resolve; error codes differ by host (ENOTFOUND locally, others on Vercel).
  const addrs = await dns.lookup(hostname, { all: true }).catch(() => { throw new Error('unknown host'); });
  if (!addrs.length || addrs.some(a => privateIp(a.address))) throw new Error('blocked host');
}

async function fetchPage(url) {
  let current = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublic(current.hostname);
    const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(current, { redirect: 'manual', signal: ctrl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SocialGearAudit/1.0)', Accept: 'text/html' } });
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
        const next = normalizeUrl(new URL(res.headers.get('location'), current).href);
        if (!next) throw new Error('bad redirect');
        current = next; continue;
      }
      if (!res.ok) throw Object.assign(new Error(`status ${res.status}`), { status: res.status });
      if (!/text\/html|application\/xhtml/i.test(res.headers.get('content-type') || '')) throw new Error('not html');
      const reader = res.body.getReader(); const chunks = []; let size = 0;
      while (true) {
        const { done, value } = await reader.read(); if (done) break;
        size += value.length; if (size > MAX_BYTES) { ctrl.abort(); break; }
        chunks.push(value);
      }
      return { url: current, html: Buffer.concat(chunks).toString('utf8') };
    } finally { clearTimeout(t); }
  }
  throw new Error('too many redirects');
}

const decode = s => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n) < 65536 ? Number(n) : 32));

function extract(html, base) {
  const meta = name => (html.match(new RegExp(`<meta[^>]+(?:name|property)=["']${name}["'][^>]*content=["']([^"']*)`, 'i')) || [])[1] || '';
  const title = decode(((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').trim());
  const text = decode(html.replace(/<(script|style|noscript|svg|iframe|template)[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<br\s*\/?>|<\/(p|div|li|h\d|section|tr)>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[ \t\r\f\v]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
  const links = [...html.matchAll(/<a[^>]+href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)].map(m => { try { return { url: new URL(m[1], base), label: m[2].replace(/<[^>]+>/g, '').trim().toLowerCase() }; } catch { return null; } }).filter(Boolean);
  const lower = html.toLowerCase();
  const has = re => re.test(lower);
  const signals = {
    platform: has(/wp-content|wordpress/) ? 'WordPress' : has(/wix\.com|wixstatic/) ? 'Wix' : has(/squarespace/) ? 'Squarespace' : has(/cdn\.shopify|shopify/) ? 'Shopify' : has(/godaddy|websitebuilder/) ? 'GoDaddy' : has(/webflow/) ? 'Webflow' : 'unknown',
    chat_widget: has(/intercom|drift\.com|tidio|tawk\.to|livechat|crisp\.chat|hubspot.*conversations|zendesk|olark|freshchat|podium/),
    online_booking: has(/calendly|acuityscheduling|squareup\.com\/appointments|booksy|vagaro|mindbody|setmore|zocdoc|opentable|resy|schedulicity|book now|book online|book an appointment|schedule online/),
    contact_form: has(/<form[\s\S]{0,4000}(email|message)/),
    phone_listed: /\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/.test(text),
    email_listed: /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(text),
    social_links: ['facebook', 'instagram', 'linkedin', 'tiktok', 'youtube', 'x.com', 'twitter', 'yelp'].filter(s => lower.includes(`${s}.com`) || (s === 'x.com' && lower.includes('//x.com'))),
    mobile_ready: has(/<meta[^>]+name=["']viewport/),
    online_store: has(/add to cart|cart|checkout|shopify/)
  };
  return { title, description: decode(meta('description') || meta('og:description')), text, links, signals };
}

async function scanSite(input) {
  const url = normalizeUrl(input);
  if (!url) throw new Error('invalid url');
  const home = await fetchPage(url);
  const main = extract(home.html, home.url);
  // Read the most informative pages first: how customers reach them, then what they offer.
  const PRIORITY = [/contact|get-in-touch|reach-us/, /book|schedule|appointment|reserv/, /about|our-story|team/, /service|what-we-do|treatment|menu|product/, /pricing|price|rates|faq/];
  const seen = new Set([home.url.pathname]);
  const candidates = main.links.filter(l => l.url.hostname === home.url.hostname && !seen.has(l.url.pathname) && !/\.(pdf|jpe?g|png|gif|zip)$/i.test(l.url.pathname));
  const extra = [];
  for (const re of PRIORITY) {
    const hit = candidates.find(l => !seen.has(l.url.pathname) && (re.test(l.url.pathname.toLowerCase()) || re.test(l.label)));
    if (hit) { seen.add(hit.url.pathname); extra.push(hit); }
    if (extra.length === 3) break;
  }
  const pages = [{ path: home.url.pathname || '/', text: main.text }];
  const raw = [{ url: home.url, html: home.html }]; // kept for the quick-fix checks (lib/site-checks.js)
  const signals = { ...main.signals };
  await Promise.all(extra.map(async l => {
    try {
      const p = await fetchPage(normalizeUrl(l.url.href)); const x = extract(p.html, p.url);
      pages.push({ path: l.url.pathname, text: x.text }); raw.push({ url: p.url, html: p.html });
      // Combine evidence from every page read, so a contact form on /contact isn't reported as missing.
      for (const [k, v] of Object.entries(x.signals)) {
        if (typeof v === 'boolean') signals[k] = signals[k] || v;
        else if (Array.isArray(v)) signals[k] = [...new Set([...signals[k], ...v])];
        else if (signals[k] === 'unknown') signals[k] = v;
      }
    } catch {}
  }));
  let budget = MAX_TEXT;
  const content = pages.map(p => { const t = p.text.slice(0, Math.max(0, budget)); budget -= t.length; return `--- ${p.path}\n${t}`; }).join('\n');
  return { url: home.url.href, host: home.url.hostname.replace(/^www\./, ''), title: main.title.slice(0, 200), description: main.description.slice(0, 400), signals, pagesRead: pages.map(p => p.path), content, raw };
}

// Why a scan failed, so the visitor gets a useful message instead of "check the address".
// 'address': the URL is invalid or its domain doesn't resolve. 'blocked': the site answered but refused us
// (401/403/429, or a 5xx such as Cloudflare's 520 while the site works in a browser). 'unknown': anything else.
function scanFailure(err) {
  const msg = String(err && err.message || '');
  const code = err && (err.code || (err.cause && err.cause.code));
  if (msg === 'invalid url' || msg === 'unknown host' || msg === 'blocked host' || msg === 'bad redirect' || code === 'ENOTFOUND' || code === 'EAI_AGAIN') return 'address';
  const status = err && err.status;
  if (status === 401 || status === 403 || status === 429 || status >= 500) return 'blocked';
  return 'unknown';
}

module.exports = { scanSite, scanFailure, normalizeUrl, privateIp, extract, assertPublic };
