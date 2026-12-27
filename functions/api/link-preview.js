// GET /api/link-preview?url=<url>&device_id=<device id>
// Link previews (Dec 27, 2026) — server-side Open Graph fetch so a post
// with a URL can show a Facebook-style card (image, title, description,
// domain), like the link previews Chris asked for in the Dec 26 specs.
//
// Auth: same pattern as posts.js — the caller is identified by
// device_id (query param, exactly as GET /api/posts takes it) and must
// resolve to a member profile via profileByDevice. Guests get
// { ok:false } — previews are a member feature, and the gate also keeps
// this from becoming a public open-proxy / SSRF toy for anonymous bots.
//
// Safety (SSRF): only http/https; the host is checked BEFORE every
// fetch and AFTER every redirect (max 3 redirects, each re-checked):
//   - literal private / loopback / link-local / reserved IPs are
//     blocked (IPv4 + IPv6, including IPv4-mapped IPv6),
//   - localhost / *.localhost / *.local hostnames are blocked,
//   - a best-effort DNS-over-HTTPS lookup (Cloudflare) checks the
//     RESOLVED A/AAAA addresses too; if that lookup fails the fetch
//     still proceeds for a public-looking hostname (fail-open is
//     documented here on purpose: DoH is an extra layer, the literal
//     checks + redirect re-checks are the hard gate, and a DoH outage
//     must not break previews for every normal link).
// Fetch: browser-like UA, 5s timeout, response capped at 512 KB, only
// text/html (or XHTML) is parsed.
//
// Errors: EVERY error answers HTTP 200 with { ok:false, error } — the
// composer must never break on a bad URL, so the client only ever has
// to check data.ok.
//
// Cache: a successful preview answers with
// Cache-Control: public, max-age=3600 so the CDN/browser can reuse it,
// and — when the optional link_previews D1 table exists (see
// link-preview-migration.sql in this staged folder) — the row is read
// / written best-effort. The table is NOT required: every cache query
// is wrapped so a missing table just means "no cache", never an error,
// and no migration action is needed for this endpoint to work.
import { json, getDb, profileByDevice } from "./_lib.js";

export const PREVIEW_MAX_BYTES = 512 * 1024;
export const PREVIEW_TIMEOUT_MS = 5000;
export const PREVIEW_MAX_REDIRECTS = 3;
const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

// --- IP / host blocking ---------------------------------------------------

export function isPrivateIp(ip) {
  const s = String(ip || "").trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!s) return true; // an empty host is never fetchable
  if (s.includes(":")) {
    // IPv6. IPv4-mapped / compatible forms carry the v4 address at the end.
    const mapped = s.match(/(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
    if (mapped) return isPrivateIp(mapped[1]);
    if (s === "::1" || s === "::") return true;
    const first = s.split(":")[0];
    const h = parseInt(first || "0", 16);
    if (/^fe[89ab]/.test(s)) return true; // fe80::/10 link-local
    if (/^f[cd]/.test(s)) return true; // fc00::/7 unique-local
    if (Number.isFinite(h) && h >= 0xfe80 && h <= 0xfebf) return true;
    return false;
  }
  const parts = s.split(".");
  if (parts.length !== 4 || parts.some((p) => !/^\d{1,3}$/.test(p))) return false; // not an IP literal
  const [a, b] = parts.map(Number);
  if (a === 10) return true; // 10/8
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16/12
  if (a === 192 && b === 168) return true; // 192.168/16
  if (a === 127) return true; // 127/8 loopback
  if (a === 169 && b === 254) return true; // 169.254/16 link-local
  if (a === 0) return true; // 0/8 "this host"
  if (a === 192 && b === 0) return true; // 192.0.0/24 + 192.0.2/24 (TEST-NET-1)
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a === 198 && b === 51) return true; // TEST-NET-2
  if (a === 203 && b === 0) return true; // TEST-NET-3
  if (a >= 240) return true; // 240/4 reserved + 255.255.255.255
  if (a >= 224 && a <= 239) return true; // multicast
  return false;
}

function isIpLiteral(host) {
  const s = String(host || "").toLowerCase();
  return s.includes(":") || /^\d{1,3}(\.\d{1,3}){3}$/.test(s);
}

export function isBlockedHost(hostname) {
  const host = String(hostname || "").trim().toLowerCase().replace(/\.$/, "");
  if (!host) return true;
  if (host === "localhost" || host.endsWith(".localhost")) return true;
  if (host.endsWith(".local")) return true; // mDNS names never leave the LAN in spirit
  if (isIpLiteral(host)) return isPrivateIp(host);
  return false;
}

// Best-effort resolved-address check via DNS-over-HTTPS. Returns true
// when ANY resolved address is private. Any failure (no fetch, DoH
// down, bad JSON) returns false — see the fail-open note at the top.
export async function resolvesToPrivate(hostname, fetchImpl) {
  const host = String(hostname || "").toLowerCase();
  if (!host || isIpLiteral(host)) return isBlockedHost(host);
  const doFetch = fetchImpl || fetch;
  for (const type of ["A", "AAAA"]) {
    try {
      const res = await doFetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`, {
        headers: { accept: "application/dns-json" },
        signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(2000) : undefined,
      });
      if (!res || !res.ok && res.status >= 400) continue;
      const data = typeof res.json === "function" ? await res.json() : null;
      for (const ans of (data && data.Answer) || []) {
        if (ans && typeof ans.data === "string" && isPrivateIp(ans.data)) return true;
      }
    } catch { /* DoH unavailable — literal checks already ran */ }
  }
  return false;
}

async function assertFetchable(url, fetchImpl) {
  if (!url || (url.protocol !== "http:" && url.protocol !== "https:")) return "Only http and https links can be previewed.";
  if (url.username || url.password) return "Links with a username or password in them can't be previewed.";
  if (isBlockedHost(url.hostname)) return "That link points at a private or local address, so it can't be previewed.";
  if (await resolvesToPrivate(url.hostname, fetchImpl)) return "That link resolves to a private or local address, so it can't be previewed.";
  return null;
}

// --- HTML / Open Graph parsing ---------------------------------------------

function decodeEntities(s) {
  return String(s || "")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch { return ""; } })
    .replace(/&#(\d+);/g, (_, d) => { try { return String.fromCodePoint(parseInt(d, 10)); } catch { return ""; } })
    .replace(/&quot;/gi, '"').replace(/&apos;|&#0*39;/gi, "'")
    .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&"); // &amp; LAST so &amp;lt; stays literal text
}
function cleanText(s, max) {
  return decodeEntities(String(s || "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim().slice(0, max);
}
function metaContent(html, keys) {
  // Meta tags in the wild put property/name and content in either
  // order and use either quote style — scan whole tags, then pull the
  // attributes out of the one tag that matches.
  const tags = html.match(/<meta\b[^>]*>/gi) || [];
  // Key priority beats document order: og:description must win over a
  // plain meta description even when the plain one appears first.
  for (const want of keys) {
    for (const tag of tags) {
      const attr = (name) => {
        const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"));
        return m ? (m[1] ?? m[2] ?? "") : "";
      };
      const key = (attr("property") || attr("name") || "").toLowerCase();
      if (key === want) {
        const v = cleanText(attr("content"), 2000);
        if (v) return v;
      }
    }
  }
  return "";
}

export function parsePreviewHtml(html, finalUrl) {
  const doc = String(html || "").slice(0, PREVIEW_MAX_BYTES);
  const title = metaContent(doc, ["og:title", "twitter:title"]) || cleanText((doc.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "", 300);
  const description = metaContent(doc, ["og:description", "twitter:description", "description"]) || "";
  let image = metaContent(doc, ["og:image", "og:image:url", "twitter:image"]) || "";
  const siteName = metaContent(doc, ["og:site_name"]) || "";
  let imageUrl = null;
  if (image) {
    try {
      const u = new URL(image, finalUrl);
      // The card <img> loads straight from the publisher, so never hand
      // the browser a private/loopback image URL either.
      if ((u.protocol === "http:" || u.protocol === "https:") && !isBlockedHost(u.hostname)) imageUrl = u.href;
    } catch { imageUrl = null; }
  }
  let host = "";
  try { host = new URL(finalUrl).hostname; } catch { /* finalUrl was validated upstream */ }
  return {
    ok: true,
    url: String(finalUrl),
    title: cleanText(title, 300),
    description: cleanText(description, 500),
    image: imageUrl,
    site_name: cleanText(siteName, 120) || host,
  };
}

// --- Fetch with manual, re-validated redirects + size cap -------------------

async function readCapped(res) {
  const declared = Number((res.headers && res.headers.get && res.headers.get("content-length")) || 0);
  if (declared > PREVIEW_MAX_BYTES) return { tooLarge: true, text: "" };
  if (res.body && typeof res.body.getReader === "function") {
    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > PREVIEW_MAX_BYTES) { try { await reader.cancel(); } catch { /* already closing */ } return { tooLarge: true, text: "" }; }
      chunks.push(value);
    }
    const all = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) { all.set(c, off); off += c.length; }
    return { tooLarge: false, text: new TextDecoder().decode(all) };
  }
  const text = typeof res.text === "function" ? await res.text() : "";
  if (text.length > PREVIEW_MAX_BYTES) return { tooLarge: true, text: "" };
  return { tooLarge: false, text };
}

function timeoutSignal(ms) {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") return AbortSignal.timeout(ms);
  const ctl = new AbortController();
  setTimeout(() => { try { ctl.abort(); } catch { /* noop */ } }, ms);
  return ctl.signal;
}

// fetchImpl is injectable so work/test-link-preview.mjs can stub the
// network (no live fetches in tests). Returns a preview object with
// ok:true, or { ok:false, error } — never throws.
export async function fetchLinkPreview(rawUrl, fetchImpl) {
  const doFetch = fetchImpl || fetch;
  let url;
  try { url = new URL(String(rawUrl || "").trim()); } catch { return { ok: false, error: "That doesn't look like a link." }; }
  if (String(rawUrl || "").length > 2000) return { ok: false, error: "That link is too long to preview." };
  let current = url;
  for (let hop = 0; hop <= PREVIEW_MAX_REDIRECTS; hop++) {
    const blocked = await assertFetchable(current, doFetch);
    if (blocked) return { ok: false, error: blocked };
    let res;
    try {
      res = await doFetch(current.href, {
        method: "GET",
        redirect: "manual",
        signal: timeoutSignal(PREVIEW_TIMEOUT_MS),
        headers: { "user-agent": BROWSER_UA, accept: "text/html,application/xhtml+xml", "accept-language": "en-US,en;q=0.9" },
      });
    } catch { return { ok: false, error: "Couldn't reach that link (timeout or network error)." }; }
    const status = Number(res.status || 0);
    if ([301, 302, 303, 307, 308].includes(status)) {
      if (hop === PREVIEW_MAX_REDIRECTS) return { ok: false, error: "That link redirects too many times to preview." };
      const loc = res.headers && res.headers.get ? res.headers.get("location") : null;
      if (!loc) return { ok: false, error: "That link redirects without saying where to." };
      try { current = new URL(loc, current); } catch { return { ok: false, error: "That link redirects somewhere unreadable." }; }
      continue; // loop re-validates the redirect target before fetching it
    }
    if (status < 200 || status >= 300) return { ok: false, error: `That link answered ${status || "with an error"}, so there's no preview.` };
    const ctype = String((res.headers && res.headers.get && res.headers.get("content-type")) || "").toLowerCase();
    if (ctype && !ctype.includes("text/html") && !ctype.includes("application/xhtml+xml")) {
      return { ok: false, error: "That link isn't a web page, so there's no preview." };
    }
    if (!ctype) return { ok: false, error: "That link didn't say it's a web page, so there's no preview." };
    const body = await readCapped(res);
    if (body.tooLarge) return { ok: false, error: "That page is too large to preview." };
    const preview = parsePreviewHtml(body.text, current.href);
    if (!preview.title && !preview.description && !preview.image) return { ok: false, error: "No preview details were found on that page." };
    return preview;
  }
  return { ok: false, error: "That link redirects too many times to preview." };
}

// --- Optional D1 cache (best-effort, table may not exist) -------------------

async function cacheGet(db, url) {
  if (!db) return null;
  try {
    const row = await db.prepare("SELECT url, title, description, image, site_name FROM link_previews WHERE url = ? LIMIT 1").bind(url).first();
    if (!row) return null;
    return { ok: true, url: row.url, title: row.title || "", description: row.description || "", image: row.image || null, site_name: row.site_name || "" };
  } catch { return null; /* table not created yet — no cache, no error */ }
}
async function cachePut(db, p) {
  if (!db || !p || !p.ok) return;
  try {
    await db.prepare(
      "INSERT INTO link_previews (url, title, description, image, site_name, fetched_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(url) DO UPDATE SET title = excluded.title, description = excluded.description, image = excluded.image, site_name = excluded.site_name, fetched_at = excluded.fetched_at",
    ).bind(p.url, p.title || "", p.description || "", p.image || null, p.site_name || "", Date.now()).run();
  } catch { /* table not created yet — skip quietly */ }
}

function previewResponse(data) {
  // json() from _lib forces no-store; previews are public page metadata,
  // so answer with an explicit cacheable response instead.
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=3600" },
  });
}

export async function onRequestGet({ env, request }) {
  const fail = (error) => json({ ok: false, error }, 200);
  const q = new URL(request.url).searchParams;
  const rawUrl = q.get("url") || "";
  if (!rawUrl) return fail("No link was given.");
  const db = getDb(env);
  if (!db) return fail("Link previews aren't switched on yet — the community database isn't connected.");
  const me = await profileByDevice(db, String(q.get("device_id") || ""));
  if (!me) return fail("Link previews are for signed-in members — create your profile first.");
  const cached = await cacheGet(db, rawUrl.trim());
  if (cached) return previewResponse(cached);
  const preview = await fetchLinkPreview(rawUrl);
  if (!preview.ok) return fail(preview.error || "No preview could be loaded for that link.");
  await cachePut(db, preview);
  return previewResponse(preview);
}
