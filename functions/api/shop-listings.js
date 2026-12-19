// Shop listing overrides (listing editor) — GET /api/shop-listings
// (public: all override rows) and POST /api/shop-listings (operator
// only: create/replace one override).
// The overrides layer over the hardcoded PRODUCTS/CATALOG in site.js:
// same id → name/price/description/photos/options/video/shipping
// replaced; unknown id → a brand-new listing. The table holds edits
// only, so an empty or missing table changes nothing on the shop —
// GET answers { listings: [] } instead of crashing when the migration
// hasn't run yet.
import { json, noDb, getDb, readJson, profileByDevice, isOperator, nowMs } from "./_lib.js";
import { ensureStockTables } from "./_stock.js";
import { ensureSoldRuleTables } from "./_sold-rule.js";

const ID_RE = /^[a-z0-9-]{3,60}$/;
// Photos/video: absolute https:// links, or the site's own R2 URLs
// (/api/images?key=...) returned by the upload endpoint.
const URL_RE = /^(https:\/\/[^\s"'<>]+|\/api\/images\?key=[^\s"'<>]+)$/;
const ABSOLUTE_URL_RE = /^https:\/\/[^\s"'<>]+$/;

function parseJsonArray(stored) {
  if (!stored) return [];
  try {
    const v = JSON.parse(stored);
    return Array.isArray(v) ? v : [];
  } catch { return []; }
}

function shapeOverride(row) {
  return {
    id: row.id, name: row.name, price: row.price, description: row.description ?? "",
    photos: parseJsonArray(row.photos), options: parseJsonArray(row.options),
    video: row.video || null, payment_link: null, stripe_link: null, // legacy link retired — Square checkout, no per-item links
    shipping: (typeof row.shipping === "number" ? row.shipping : null),
    // Sold flag (listing-sold-flag migration). Null when the column
    // hasn't been added yet — the shop then leaves the hardcoded
    // outOfStock value alone instead of wrongly clearing it.
    out_of_stock: (typeof row.out_of_stock === "number" ? row.out_of_stock : null),
    updated_at: row.updated_at,
  };
}

// True when the shop_listing_overrides table has the out_of_stock
// column (listing-sold-flag migration). The editor code goes live
// before Chris runs the migration, so the save must not break over a
// missing column — it just saves without the sold flag and says so.
async function hasOutOfStockColumn(db) {
  try {
    const r = await db.prepare("PRAGMA table_info(shop_listing_overrides)").all();
    return (r.results || []).some((c) => c && c.name === "out_of_stock");
  } catch { return false; }
}

// Clean an options array from the editor into the stored shape:
// [{label, options:[{label, price_delta}]}]. Max 4 groups, max 12
// options per group. Bad groups/options are dropped, never stored.
export function cleanOptions(input) {
  const out = [];
  if (!Array.isArray(input)) return out;
  for (const g of input) {
    if (out.length >= 4) break;
    if (!g || typeof g !== "object") continue;
    const label = String(g.label || "").trim().slice(0, 40);
    if (!label) continue;
    const opts = [];
    for (const o of (Array.isArray(g.options) ? g.options : [])) {
      if (opts.length >= 12) break;
      if (!o || typeof o !== "object") continue;
      const ol = String(o.label || "").trim().slice(0, 60);
      if (!ol) continue;
      let delta = Number(o.price_delta);
      if (!Number.isFinite(delta)) delta = 0;
      delta = Math.round(delta * 100) / 100;
      opts.push({ label: ol, price_delta: delta });
    }
    if (!opts.length) continue;
    out.push({ label, options: opts });
  }
  return out;
}

function cleanPhotos(input) {
  const out = [];
  if (!Array.isArray(input)) return out;
  for (const u of input) {
    if (out.length >= 4) break;
    const s = String(u || "").trim();
    if (URL_RE.test(s)) out.push(s);
  }
  return out;
}

// Square era (2026-12-13): no per-listing payment links are created
// or stored. Catalogue checkout recomputes this row's price/shipping/
// options server-side in _square.js and charges via Square (PayPal /
// Cash App unchanged). The legacy link column is cleared on save.
function squareLinkAction() {
  return json({
    ok: true, square_status: "square_ready",
    square_message: "No payment link needed — buyers check out by Square card, PayPal, or Cash App at the saved price. Nothing to create.",
  });
}

export async function onRequestGet({ env }) {
  const db = getDb(env);
  if (!db) return noDb();
  let rows;
  try {
    const q = await db.prepare("SELECT * FROM shop_listing_overrides ORDER BY updated_at DESC").all();
    rows = q.results || [];
  } catch (e) {
    // Table not created yet (migration not run) — the shop falls back
    // to its hardcoded data; never crash the shop over this.
    return json({ ok: true, listings: [], setup: false, note: "Shop listing edits aren't set up yet." });
  }
  return json({ ok: true, listings: rows.map(shapeOverride), setup: true });
}

export async function onRequestPost({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const a = await readJson(request);
  const me = a.device_id ? await profileByDevice(db, String(a.device_id)) : null;
  if (!me || !isOperator(env, me)) return json({ ok: false, error: "Operator only." });
  if (a.action === "square-check" || a.action === "stripe-create") return squareLinkAction(); // legacy action name, Square answer
  const id = String(a.id || "").trim().toLowerCase();
  if (!ID_RE.test(id)) return json({ ok: false, error: "Listing id must be 3–60 characters of lowercase letters, numbers, and dashes." });
  const name = String(a.name || "").trim().slice(0, 120);
  if (name.length < 3) return json({ ok: false, error: "Name must be at least 3 characters." });
  const price = Number(a.price);
  if (!Number.isFinite(price) || price < 0) return json({ ok: false, error: "Price must be a number, 0 or more." });
  const description = String(a.description || "").slice(0, 4000);
  const photos = cleanPhotos(a.photos);
  const options = cleanOptions(a.options);
  let video = null;
  if (a.video != null && String(a.video).trim() !== "") {
    const v = String(a.video).trim();
    if (!URL_RE.test(v)) return json({ ok: false, error: "Video must be a valid https:// URL." });
    video = v;
  }
  let shipping = null;
  if (a.shipping != null && String(a.shipping).trim() !== "") {
    const s = Number(a.shipping);
    if (!Number.isFinite(s) || s < 0 || s > 9999) return json({ ok: false, error: "Shipping must be $0 or more (blank = no shipping charge)." });
    shipping = Math.round(s * 100) / 100;
  }
  const legacyLink = null; // incoming legacy links ignored + cleared
  // Mark-sold flag (listing-sold-flag migration). 1 = sold out,
  // 0 = for sale. Null when the editor didn't send one.
  let outOfStock = null;
  if (a.out_of_stock != null && a.out_of_stock !== "") {
    const v = Number(a.out_of_stock);
    if (Number.isFinite(v)) outOfStock = v ? 1 : 0;
  }
  // Rename: the editor sends original_id when the listing id was
  // changed (e.g. a repurposed listing getting an id that matches its
  // new name). The old override row is removed after the new one
  // saves, so the old id doesn't linger as a second listing.
  const originalId = String(a.original_id || "").trim().toLowerCase();
  const isRename = ID_RE.test(originalId) && originalId !== id;
  const hasSoldCol = await hasOutOfStockColumn(db);
  const soldUnsupported = outOfStock != null && !hasSoldCol;
  if (hasSoldCol && outOfStock != null) {
    await db.prepare(
      `INSERT INTO shop_listing_overrides (id, name, price, description, photos, options, video, stripe_link, shipping, out_of_stock, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name=excluded.name, price=excluded.price, description=excluded.description, photos=excluded.photos, options=excluded.options, video=excluded.video, stripe_link=excluded.stripe_link, shipping=excluded.shipping, out_of_stock=excluded.out_of_stock, updated_at=excluded.updated_at`,
    ).bind(id, name, Math.round(price * 100) / 100, description, JSON.stringify(photos), JSON.stringify(options), video, legacyLink, shipping, outOfStock, nowMs()).run();
  } else {
    await db.prepare(
      `INSERT INTO shop_listing_overrides (id, name, price, description, photos, options, video, stripe_link, shipping, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name=excluded.name, price=excluded.price, description=excluded.description, photos=excluded.photos, options=excluded.options, video=excluded.video, stripe_link=excluded.stripe_link, shipping=excluded.shipping, updated_at=excluded.updated_at`,
    ).bind(id, name, Math.round(price * 100) / 100, description, JSON.stringify(photos), JSON.stringify(options), video, legacyLink, shipping, nowMs()).run();
  }
  if (isRename) {
    await db.prepare("DELETE FROM shop_listing_overrides WHERE id = ?").bind(originalId).run();
  }
  // Sold-listing rule (Chris 2026-12-19): an editor mark-sold starts
  // the 5-day clock (first flip only — INSERT OR IGNORE keeps the
  // original date); setting a listing back to for-sale un-retires it
  // and clears any seeded clock.
  if (hasSoldCol && outOfStock === 1) {
    try {
      await ensureStockTables(db);
      await db.prepare(`INSERT OR IGNORE INTO shop_stock (id, qty, sold_out_at, updated_at)
        VALUES (?, 0, ?, ?)`).bind(id, nowMs(), nowMs()).run();
    } catch { /* stock tables are best-effort here */ }
  } else if (hasSoldCol && outOfStock === 0) {
    try {
      await ensureSoldRuleTables(db);
      await db.prepare("DELETE FROM shop_retired WHERE id = ?").bind(id).run();
      await db.prepare("DELETE FROM shop_meta WHERE key = ?").bind("sold_clock_seed:" + id).run();
    } catch { /* best-effort */ }
  }
  const row = await db.prepare("SELECT * FROM shop_listing_overrides WHERE id = ? LIMIT 1").bind(id).first();
  return json({ ok: true, listing: row ? shapeOverride(row) : null, square_status: "square_ready", square_message: "Saved — Square / PayPal / Cash App checkout uses this price.", sold_unsupported: soldUnsupported });
}
