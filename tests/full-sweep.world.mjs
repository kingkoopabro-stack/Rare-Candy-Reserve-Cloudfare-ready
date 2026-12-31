// FULL-COVERAGE SWEEP — shared fixture world (Dec 30, 2026).
//
// Everything the sweep needs to run the site hermetically on a local
// mirror: the fixture router (reads fulfilled from data cloned from
// real production shapes), the write-capturing API stubs (every
// POST/PUT/DELETE the UI attempts is recorded and answered with the
// shape the real endpoint returns), the PayPal handoff capture, the
// console/page-error collector, and the surface walker. Both spec
// files (full-sweep.spec.mjs, full-sweep-deep.spec.mjs) import from
// here — Playwright forbids one test file importing another, so the
// shared machinery lives in this non-test module.
// Full-coverage sweep — Dec 30, 2026 (Chris's standing rule: "always
// have bots check every button and feature on the site to make sure
// they work as intended"). Born from the Smart Buttons lesson: a
// checkout feature was claimed live while inert (blank client ID in
// served site.js) because nobody bot-clicked the real checkout. This
// suite exists so that class of claim cannot be made again.
//
// HOW IT RUNS (two modes, one suite):
//  1. FIXTURE MODE (default): runs against the repo's local preview
//     server (tests/serve.mjs, http://127.0.0.1:8788) serving the exact
//     branch bytes. Every /api/** call is intercepted: reads are
//     fulfilled from fixtures cloned from real production response
//     shapes (tests/full-sweep.fixtures.mjs), and every write
//     (POST/PUT/DELETE) is CAPTURED — recorded with its path + body and
//     answered with a plausible success — so the full click-through
//     exercises every button without ever touching a real database.
//     Staging and production share D1/R2, so mutating clicks must
//     NEVER run against staging.pages.dev or production. Fixture mode
//     is the only mode that clicks mutating controls.
//  2. LIVE READ-ONLY MODE (SWEEP_LIVE=1): loads the real production
//     pages, asserts elements render and are enabled/disabled as
//     expected, and verifies the checkout surface STOPS at the PayPal
//     handoff (it inspects the served config + rendered containers —
//     the exact check that catches inert Smart Buttons). It never
//     submits, posts, likes, saves, buys or messages.
//
// Every interactive element the walker touches gets a verdict
// (navigates / api-write / dom-change / external / dead) written to
// sweep-out/*.json next to the run, so a re-run regenerates the full
// inventory. Named tests hard-fail on the must-work features; the
// walker reports everything else it finds.
import { mkdirSync, writeFileSync } from "node:fs";
import * as FX from "./full-sweep.fixtures.mjs";

const STREAM = "https://radio.rarecandyreserve.org/vitanova";
export const TINY_MP3_B64 = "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";
const LOCAL = "http://127.0.0.1:8788";
mkdirSync("sweep-out", { recursive: true });

export const OWNER_DEVICE = "sweep-owner-device";
export const VISITOR_DEVICE = "sweep-visitor-device";
const PNG_1PX = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",
  "base64"
);

// ------------------------------------------------------------------
// Fixture router + write capture
// ------------------------------------------------------------------
export function makeWrites() {
  return [];
}

function fixtureFor(path, url, self) {
  const J = (o) => o;
  const m = (re) => re.test(path);
  if (m(/\/profile$/)) return J({ ok: true, profile: self });
  if (m(/\/members\/by-slug/)) return J({ ok: true, member: FX.MEMBER1 });
  const mm = path.match(/\/members\/(\d+)$/);
  if (mm) {
    const id = Number(mm[1]);
    if (id === 1) return J({ ok: true, member: { ...FX.MEMBER1, is_mine: self.id === 1 } });
    if (id === 2) return J({ ok: true, member: FX.MEMBER2 });
    if (id === 99) return J({ ok: true, member: FX.SPARSE });
    return J({ ok: true, member: { ...FX.SPARSE, id, username: "Member" + id } });
  }
  if (m(/\/members$/)) return J({ ok: true, members: [FX.MEMBER1, FX.MEMBER2, FX.SPARSE], scope: "all" });
  if (m(/\/posts\/\d+$/)) return J({ ok: true, post: FX.POSTS.posts[0] });
  if (m(/\/posts/)) {
    if (url.searchParams.get("kind") === "adult") return J({ ok: true, posts: [], has_more: false });
    return J(FX.POSTS);
  }
  if (m(/\/profile-comments/)) return J(FX.COMMENTS);
  if (m(/\/headlines/)) return J(FX.HEADLINES);
  if (m(/\/layouts/)) return J(FX.LAYOUTS);
  if (m(/\/shop-listings\/[^/]+$/)) {
    const id = decodeURIComponent(path.split("/").pop());
    const l = FX.SHOP_LISTINGS.listings.find((x) => x.id === id);
    return J({ ok: !!l, listing: l || null });
  }
  if (m(/\/shop-listings/)) return J(FX.SHOP_LISTINGS);
  if (m(/\/shop-stock/)) return J(FX.SHOP_STOCK);
  if (m(/\/sellers\/\d+\/rating/)) return J({ ok: true, seller_id: 1, average_stars: null, review_count: 0 });
  if (m(/\/sellers\/\d+\/reviews/)) return J({ ok: true, reviews: [] });
  if (m(/\/storage/)) {
    // One consistent storage world: three files whose sizes sum to the
    // usage total, so meter/platter/list must all agree.
    const REPO_FILES = [
      { id: 101, key: "alpha-notes.txt", name: "alpha-notes.txt", display_name: "alpha-notes.txt", size: 2048, size_bytes: 2048, kind: "document", folder: "Cards", created_at: 1797000000000, uploaded_at: 1797000000000 },
      { id: 102, key: "beta-photo.png", name: "beta-photo.png", display_name: "beta-photo.png", size: 1048576, size_bytes: 1048576, kind: "image", folder: "", created_at: 1797000100000, uploaded_at: 1797000100000 },
      { id: 103, key: "gamma-list.txt", name: "gamma-list.txt", display_name: "gamma-list.txt", size: 512, size_bytes: 512, kind: "document", folder: "Cards", created_at: 1797000200000, uploaded_at: 1797000200000 },
    ];
    if (url.searchParams.get("action") === "download-all-manifest")
      return J({ ok: true, scope: "all", count: REPO_FILES.length, total_bytes: 1050624, entries: REPO_FILES });
    return J({
      ok: true,
      seller: { used_bytes: 1050624, quota_bytes: 10737418240 },
      buyer: { used_bytes: 0, quota_bytes: 10737418240 },
      total: { used_bytes: 1050624, quota_bytes: 10737418240, remaining_bytes: 10736369152, percent_used: 0.01, full: false, warning: null },
      breakdown: [
        { id: "documents", label: "Documents", bytes: 2560, color: "#3dffb0" },
        { id: "images", label: "Images", bytes: 1048576, color: "#00e5ff" },
      ],
      files: REPO_FILES,
    });
  }
  if (m(/\/lucre/))
    return J({ ok: true, symbol: "◈", balance: 181, ledger: [], checkin: { can_check_in: true, streak: 3, last_checkin_day: "" }, owned: [] });
  if (m(/\/direct-messages/) || m(/\/ephemeral/))
    return J({
      ok: true,
      messages: [{ id: 1, sender_id: 2, body: "Fixture hello", created_at: 1797000000000 }],
      inbox: [{ partner_id: 2, partner_username: "FixtureFriend", partner_avatar_url: "", last_body: "Fixture hello", last_from_me: false, last_at: 1797000000000, unread: 1 }],
      conversations: [{ member_id: 2, username: "FixtureFriend", last_message: "Fixture hello", last_at: 1797000000000, unread: 1 }],
    });
  if (m(/\/chat/)) return J({ ok: true, messages: [{ id: 1, author_id: 2, author_username: "FixtureFriend", body: "Fixture chat", created_at: 1797000000000 }] });
  if (m(/\/team-chat/)) return J({ ok: true, messages: [] });
  if (m(/\/presence/)) return J({ ok: true, buddies: [] });
  if (m(/\/listings\/\d+$/)) return J({ ok: true, listing: MARKET_LISTINGS[0] });
  if (m(/\/listings/)) return J({ ok: true, listings: MARKET_LISTINGS });
  if (m(/\/my-listings/)) return J({ ok: true, listings: MARKET_LISTINGS });
  if (m(/\/my-orders/) || m(/\/orders/)) return J({ ok: true, orders: [] });
  if (m(/\/my-sales/)) return J({ ok: true, sales: [] });
  if (m(/\/receipts/)) return J({ ok: true, receipts: [] });
  if (m(/\/stats/)) return J({ ok: true, members: 17, posts: 62, comments: 4, listings: 0, card_checks: 0, open_reports: 0 });
  if (m(/\/radio-settings/)) return J({ settings: { live_mode: RADIO_MODE } });
  if (m(/\/profile-history/))
    return J({ ok: true, history: [{ id: 1, created_at: 1797000000000, label: "Fixture snapshot", theme: FX.MEMBER1.profile_theme }] });
  if (m(/\/notifications/)) return J({ ok: true, notifications: [] });
  if (m(/\/alerts/)) return J({ ok: true, alerts: [] });
  if (m(/\/paypal-config/)) return J({ ok: true, client_id: "sb-sweep-client" });
  if (m(/\/config/)) return J({ ok: true });
  if (m(/\/connect\/status/)) return J({ ok: true, connected: false, status: "not_connected" });
  if (m(/\/age-verification\/status/)) return J({ ok: true, verified: true, status: "verified" });
  if (m(/\/adult-welcome/)) return J({ ok: true, welcomed: true });
  if (m(/\/card-sales/)) return J({ ok: true, sales: [] });
  if (m(/\/card-check/)) return J({ ok: true });
  if (m(/\/find/)) return J({ ok: true, results: [], members: [] });
  if (m(/\/groups/) || m(/\/squads/)) return J({ ok: true, groups: [], squads: [] });
  if (m(/\/projects/)) return J({ ok: true, projects: [] });
  if (m(/\/packages/)) return J({ ok: true, packages: [] });
  if (m(/\/menu\/requests/)) return J({ ok: true, requests: [] });
  if (m(/\/menu/)) return J({ ok: true, items: [] });
  if (m(/\/reports/)) return J({ ok: true, reports: [] });
  if (m(/\/team/)) return J({ ok: true, team: [] });
  if (m(/\/admin/)) return J({ ok: true, members: [], reports: [], stats: {} });
  if (m(/\/tags/)) return J({ ok: true, tags: [] });
  if (m(/\/bulletin/)) return J({ ok: false });
  if (m(/\/gif-search/)) return J({ ok: true, gifs: [], results: [] });
  if (m(/\/link-preview/)) return J({ ok: true, title: "Fixture link title", description: "Fixture description", image: "" });
  if (m(/\/wallet/)) return J({ ok: true, balance_cents: 0, payouts: [] });
  if (m(/\/content-sales/)) return J({ ok: true, sales: [] });
  if (m(/\/models/)) return J({ ok: true, models: [], matches: [] });
  if (m(/\/favorites/) || m(/\/follows/) || m(/\/friends/) || m(/\/post-saves/) || m(/\/notes/) || m(/\/signals/))
    return J({ ok: true, items: [], favorites: [], follows: [], friends: [], saves: [], notes: [] });
  if (m(/\/gallery/)) return J({ ok: true, photos: [], images: [] });
  return J({ ok: true });
}

const MARKET_LISTINGS = [
  { id: 9001, seller_id: 2, seller_username: "FixtureFriend", title: "Fixture market listing", description: "A fixture listing for the sweep.", category: "TCG", kind: "market", price_cents: 2500, seller_gets_cents: 2350, current_bid_cents: null, image_url: "", status: "active", condition: "Near mint", quantity: 1, is_adult: false, created_at: 1797000000000 },
  { id: 9002, seller_id: 1, seller_username: "RareCandyReserve", title: "Fixture flea listing", description: "A fixture auction listing for the sweep.", category: "TCG", kind: "flea", price_cents: 1000, seller_gets_cents: 940, current_bid_cents: 1200, image_url: "", status: "active", condition: "Played", quantity: 1, is_adult: false, created_at: 1797000000000 },
];

function writeEcho(path, body) {
  let b = {};
  try { b = typeof body === "string" ? JSON.parse(body || "{}") : body || {}; } catch { b = {}; }
  if (/\/posts$/.test(path))
    return { ok: true, post: { ...FX.POSTS.posts[0], id: 555001, body: b.body || b.text || "", title: b.title || "", created_at: Date.now() } };
  if (/\/posts\/\d+\/comments$/.test(path) || /\/profile-comments$/.test(path))
    return { ok: true, comment: { id: 555002, author_id: 1, author_username: "RareCandyReserve", body: b.body || "", created_at: Date.now() } };
  if (/\/direct-messages$/.test(path) || /\/ephemeral$/.test(path))
    return { ok: true, message: { id: 555003, sender_id: 1, body: b.body || "", created_at: Date.now() } };
  if (/\/chat$/.test(path) || /\/team-chat$/.test(path))
    return { ok: true, message: { id: 555004, author_id: 1, author_username: "RareCandyReserve", body: b.body || "", created_at: Date.now() } };
  if (/\/listings$/.test(path)) return { ok: true, listing: { ...MARKET_LISTINGS[0], id: 555005, title: b.title || MARKET_LISTINGS[0].title } };
  if (/\/profile$/.test(path)) return { ok: true, profile: FX.MEMBER1 };
  if (/\/page-image$/.test(path)) return { ok: true, url: "/api/images/fixture-block.png" };
  if (/\/shop-listings\/upload$/.test(path)) return { ok: true, url: "/api/images/fixture-listing.jpg" };
  if (/\/shop-coupon$/.test(path)) {
    if (b.action === "check" && b.code !== "MERRYCHRISTMAS67") return { ok: false, used: false, error: "unknown_code" };
    return { ok: true };
  }
  if (/\/lucre$/.test(path)) return { ok: true, balance: 182, checkin: { can_check_in: false, streak: 4, last_checkin_day: "2026-12-30" } };
  if (/\/storage$/.test(path)) {
    if (b && b.action === "set-color") return { ok: true, persisted: true };
    if (b && b.action === "delete") return { ok: true };
    return { ok: true };
  }
  if (/\/card-check$/.test(path))
    return { ok: true, status: "looks_consistent", summary: "Fixture verdict: print texture and holo pattern read consistent.", card_name: "Fixture Card EX", raw_price: "$12.00", graded_price: "$40.00" };
  return { ok: true };
}

// Install the fixture world on a page. `writes` collects every
// non-GET /api call: {method, path, body}.
let RADIO_MODE = "off";
export async function installWorld(page, { device = OWNER_DEVICE, writes = [], radioMode = "off" } = {}) {
  RADIO_MODE = radioMode;
  const self =
    device === OWNER_DEVICE
      ? { ...FX.MEMBER1, is_mine: true }
      : { ...FX.SPARSE, id: 77, username: "FixtureVisitor", is_mine: true };
  await page.addInitScript((d) => {
    try { localStorage.setItem("dwc-device-id", d); } catch (e) {}
  }, device);
  await page.route("**/*", async (route) => {
    const req = route.request();
    const url = req.url();
    if (url === STREAM) return route.fulfill({ status: 200, contentType: "audio/mpeg", body: "" });
    if (url.includes("api.coingecko.com"))
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ bitcoin: { usd: 97412, usd_24h_change: 1.23 } }) });
    if (!url.includes("/api/")) {
      if (url.startsWith(LOCAL)) return route.continue();
      const type = req.resourceType();
      const ct = type === "stylesheet" ? "text/css" : type === "script" ? "text/javascript" : type === "image" ? "image/png" : "text/plain";
      return route.fulfill({ status: 200, contentType: ct, body: "" });
    }
    const u = new URL(url);
    const path = u.pathname;
    if (/\/(images|files|media|background)$/.test(path) || path.includes("/images?") || path.includes("/media?") || path.includes("/images/"))
      return route.fulfill({ status: 200, contentType: "image/png", body: PNG_1PX });
    const method = req.method();
    if (method !== "GET") {
      let body = null;
      try { body = req.postDataJSON(); } catch { body = req.postData(); }
      writes.push({ method, path, body });
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(writeEcho(path, body)) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(fixtureFor(path, u, self)) });
  });
  return { self, writes };
}

// PayPal handoff capture: records any request to paypal.com (the form
// POST the classic flow builds) and aborts it, so checkout tests can
// assert the handoff payload without leaving the sandbox.
export async function capturePayPal(context, sink) {
  await context.route("https://www.paypal.com/**", async (route) => {
    const req = route.request();
    let body = null;
    try { body = req.postData(); } catch {}
    sink.push({ url: req.url(), method: req.method(), body });
    return route.abort();
  });
}

// Console/page-error collector, same policy as preview.spec.mjs.
export function watch(page) {
  const errors = [];
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    if (m.text().includes("ERR_CONNECTION_REFUSED") || m.text().includes("ERR_ABORTED") || m.text().includes("ERR_FAILED")) return;
    errors.push("console: " + m.text());
  });
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("requestfailed", (r) => {
    if (!r.url().startsWith(LOCAL)) return;
    const ft = (r.failure() && r.failure().errorText) || "";
    if (ft.includes("ERR_ABORTED")) return; // navigation aborts are not defects
    errors.push("requestfailed: " + r.url());
  });
  page.on("response", (r) => {
    if (r.url().startsWith(LOCAL) && r.status() >= 400 && !r.url().includes("/api/")) errors.push("HTTP " + r.status() + ": " + r.url());
  });
  return errors;
}

// ------------------------------------------------------------------
// The walker — clicks every visible, enabled interactive element in
// a root and records what observably happened.
// ------------------------------------------------------------------
function sigOf(page) {
  return page.evaluate(() => {
    const dialogs = document.querySelectorAll('[role="dialog"], dialog[open], .dwc-modal, .modal.open, [class*="overlay"]:not([hidden])').length;
    return {
      hash: location.hash,
      href: location.href,
      text: (document.body ? document.body.innerText.length : 0),
      els: document.querySelectorAll("*").length,
      dialogs,
    };
  });
}

export async function walkSurface(page, { root = "body", label = "surface", writes = [], max = 300, skip = [], url = null } = {}) {
  // Walker v3 (Dec 30, 2026). Lessons from v1/v2 baked in:
  //  - Anchors to other pages are LINK-CHECKED, not clicked through
  //    (clicking one navigated the walker off its surface and every
  //    later verdict became "element gone").
  //  - After a click that leaves the surface path, the surface is
  //    reloaded before continuing.
  //  - An element missing at click time gets ONE reload + retry;
  //    still missing = "gone-after-rerender" (the app re-renders),
  //    never "dead".
  //  - "dead" requires: found, clicked, and nothing changed — not
  //    the page signature, not the element's own text/class, no API
  //    write, no download, no dialog.
  const SEL = 'a[href], button, input, select, textarea, [role="button"], [onclick], summary';
  let downloads = 0;
  const onDownload = () => { downloads++; };
  page.on("download", onDownload);
  const surfacePath = url ? new URL(url, "http://x").pathname : await page.evaluate(() => location.pathname).catch(() => "");
  const describe = ([rootSel, sel]) => {
    const rootEl = document.querySelector(rootSel) || document.body;
    return [...rootEl.querySelectorAll(sel)].map((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const text = (el.innerText || el.value || el.getAttribute("aria-label") || el.getAttribute("placeholder") || "").trim().replace(/\s+/g, " ").slice(0, 60);
      const d = {
        tag: el.tagName.toLowerCase(),
        type: el.getAttribute("type") || "",
        text,
        href: el.getAttribute("href") || "",
        disabled: !!el.disabled || el.getAttribute("aria-disabled") === "true",
        visible: r.width > 0 && r.height > 0 && cs.display !== "none" && cs.visibility !== "hidden",
      };
      d.key = [d.tag, d.type, d.text, d.href].join("|");
      return d;
    });
  };
  const findAndDescribeSelf = (args) => {
    const [rootSel, sel, key] = args;
    const rootEl = document.querySelector(rootSel) || document.body;
    for (const el of rootEl.querySelectorAll(sel)) {
      const text = (el.innerText || el.value || el.getAttribute("aria-label") || el.getAttribute("placeholder") || "").trim().replace(/\s+/g, " ").slice(0, 60);
      const k = [el.tagName.toLowerCase(), el.getAttribute("type") || "", text, el.getAttribute("href") || ""].join("|");
      if (k === key) return { text, cls: el.className || "" };
    }
    return null;
  };
  const clickByKey = (args) => {
    const [rootSel, sel, key] = args;
    const rootEl = document.querySelector(rootSel) || document.body;
    for (const el of rootEl.querySelectorAll(sel)) {
      const text = (el.innerText || el.value || el.getAttribute("aria-label") || el.getAttribute("placeholder") || "").trim().replace(/\s+/g, " ").slice(0, 60);
      const k = [el.tagName.toLowerCase(), el.getAttribute("type") || "", text, el.getAttribute("href") || ""].join("|");
      if (k === key) { try { el.scrollIntoView({ block: "center" }); } catch {} el.click(); return true; }
    }
    return false;
  };
  const sig = async () => {
    const base = await sigOf(page).catch(() => null);
    return base ? { ...base, downloads } : null;
  };
  const reloadSurface = async () => {
    if (!url) return;
    await page.goto(url).catch(() => {});
    await page.waitForTimeout(900);
  };
  let items = await page.evaluate(describe, [root, SEL]).catch(() => []);
  const verdicts = [];
  const seen = new Set();
  let clicked = 0;
  for (const it of items) {
    if (!it.visible || it.disabled) { verdicts.push({ ...it, verdict: it.visible ? "disabled" : "hidden" }); continue; }
    if (skip.some((x) => it.text.toLowerCase().includes(x) || it.href.includes(x))) { verdicts.push({ ...it, verdict: "skipped-by-rule" }); continue; }
    if (seen.has(it.key)) { verdicts.push({ ...it, verdict: "duplicate-of-checked" }); continue; }
    seen.add(it.key);
    if (it.tag === "input" || it.tag === "textarea" || it.tag === "select") { verdicts.push({ ...it, verdict: "form-field (not clicked)" }); continue; }
    // Anchors: classify by href. Cross-page links are checked, not followed.
    if (it.tag === "a" && it.href) {
      const href = it.href;
      if (/^https?:\/\//.test(href) && !href.includes("127.0.0.1")) { verdicts.push({ ...it, verdict: "external (not followed)" }); continue; }
      if (href.startsWith("mailto:") || href.startsWith("tel:")) { verdicts.push({ ...it, verdict: "external (not followed)" }); continue; }
      if (!href.startsWith("#")) {
        // Local page link: verify the target exists on the mirror.
        let status = 0;
        try { status = await page.evaluate(async (h) => { try { const r = await fetch(h, { method: "HEAD" }); return r.status; } catch { return 0; } }, href); } catch {}
        verdicts.push({ ...it, verdict: status === 200 ? "link-ok" : `link-broken (${status})` });
        continue;
      }
      // "#..." and "#/..." hash links fall through to the click path.
    }
    if (clicked >= max) { verdicts.push({ ...it, verdict: "over-cap" }); continue; }
    clicked++;
    const beforeWrites = writes.length;
    const before = await sig();
    const selfBefore = await page.evaluate(findAndDescribeSelf, [root, SEL, it.key]).catch(() => null);
    let did = await page.evaluate(clickByKey, [root, SEL, it.key]).catch(() => false);
    if (!did) {
      await reloadSurface();
      did = await page.evaluate(clickByKey, [root, SEL, it.key]).catch(() => false);
      if (!did) { verdicts.push({ ...it, verdict: "gone-after-rerender" }); continue; }
    }
    await page.waitForTimeout(450);
    let after = await sig();
    const selfAfter = await page.evaluate(findAndDescribeSelf, [root, SEL, it.key]).catch(() => null);
    let verdict = "dead";
    if (writes.length > beforeWrites) verdict = "api-write";
    else if (after && before && after.downloads > before.downloads) verdict = "download";
    else if (after && before && (after.hash !== before.hash || after.href !== before.href)) verdict = "navigates";
    else if (after && before && (after.dialogs > before.dialogs || Math.abs(after.els - before.els) > 2 || Math.abs(after.text - before.text) > 12)) verdict = "dom-change";
    else if (selfBefore && selfAfter && (selfBefore.text !== selfAfter.text || selfBefore.cls !== selfAfter.cls)) verdict = "dom-change";
    else if (selfBefore && !selfAfter) verdict = "dom-change"; // the click re-labelled/re-rendered the control itself (e.g. Play -> Pause)
    verdicts.push({ ...it, verdict });
    // Restore: if the click left the surface, reload it.
    const nowPath = await page.evaluate(() => location.pathname).catch(() => surfacePath);
    if (url && nowPath !== surfacePath) await reloadSurface();
    else { try { await page.keyboard.press("Escape"); } catch {} }
  }
  page.off("download", onDownload);
  const file = `sweep-out/walk-${label}.json`;
  writeFileSync(file, JSON.stringify({ label, at: new Date().toISOString(), total: verdicts.length, verdicts }, null, 1));
  return verdicts;
}

export function summarise(verdicts) {
  const by = {};
  for (const v of verdicts) by[v.verdict] = (by[v.verdict] || 0) + 1;
  return by;
}
export function deadList(verdicts) {
  return verdicts.filter((v) => v.verdict === "dead" || (typeof v.verdict === "string" && v.verdict.startsWith("link-broken")));
}

// ------------------------------------------------------------------
// Home + shop + checkout
