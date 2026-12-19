// Sold-listing rule (Chris, 2026-12-19, final synthesis 01:44 ET):
// a sold listing displays SOLD OUT (real photo, greyed + crossed —
// client side, site.js photoHTML). Then: any listing that is a GRADED
// CARD or any other one-time (non-restockable) sale AUTO-REMOVES
// itself after 5 days of showing sold out. Restockable items (3D
// prints made to order, handhelds, supplies, the temporarily-sold-out
// booster packs) NEVER auto-remove — they stay greyed until restocked.
//
// How "sold" and "when" are known (all pre-existing systems):
// - shop_stock (functions/api/_stock.js): tracked listings carry qty
//   and sold_out_at (set the moment qty hits 0).
// - shop_sales: EVERY confirmed sale is ledgered here with created_at
//   (Square pay + webhook, PayPal IPN, operator Mark-sold), even for
//   untracked listings. For a one-off, any sale = the item is gone,
//   so MAX(created_at) is its sold date.
// - shop_listing_overrides.out_of_stock = 1: Chris's editor mark-sold.
//   The shop-listings.js patch starts a shop_stock sold_out_at clock
//   when this flips on, so editor-sold items age too.
// - UNDATED_SEED_IDS below: listings already sold out before this
//   rule existed, with no sale date anywhere (hardcoded outOfStock in
//   site.js, or an old editor override). Their 5-day clock starts at
//   the first sweep after this file deploys (seeded once into
//   shop_meta, never reset) — Chris, Dec 19 2026 01:44: start their
//   clock at the push, do not instantly delete them.
//
// Restockable classification: defaultRestockable() mirrors
// restockable-classification.csv (Dec 19 2026). The D1 table
// shop_restock overrides the default per listing, so any single
// listing can be flipped without a code push (operator action
// set-restockable in shop-stock.js). CSV "review" bucket listings
// default to NON-restockable (safe side) EXCEPT the three
// temporarily-sold-out packs, which Chris's final rule names as
// restockable — they stay greyed until he restocks them.
import { nowMs } from "./_lib.js";

export const SOLD_REMOVE_DAYS = 5; // Chris's rule: 5 days.

const EXPLICIT = {
  "cat-custom-mini": true,   // printed to order
  "cat-pi-nes": true,        // built to order
  // Temporarily sold out Dec 19 2026, restocking — NEVER auto-remove:
  "cat-mega-evo": true,
  "cat-mega-evo-pack": true,
  "cat-jp-pack": true,
  "enamel-pins": false,      // review bucket -> safe side until Chris confirms pin stock
  "cd-end-of-the-year": false,
  "cd-blooming-season": false,
  "cat-cyberjudge": false,   // sold-out sealed pack, one-off (seeded below)
  "cat-konami-sealed": false,
  "cat-deadlands-booster": false, // repacks: safe side until Chris confirms bulk stock
  "cat-football-booster": false,
  "dicks-gift-card-80": false,    // listing removed Dec 19 2026 anyway
};

// Already sold out with no recorded sale date when this rule shipped.
// First sweep seeds their clock in shop_meta ('sold_clock_seed:<id>');
// they retire 5 days after the seed, exactly like a fresh sale.
// cat-shield is sold out via an editor override; the other three are
// hardcoded outOfStock:true in site.js. If an override later sets any
// of them back to in-stock (out_of_stock = 0), the seed is cleared
// and they never retire from it.
export const UNDATED_SEED_IDS = ["cat-rayquaza", "cat-grovyle", "cat-cyberjudge", "cat-shield"];

export function defaultRestockable(id, name) {
  if (Object.prototype.hasOwnProperty.call(EXPLICIT, id)) return EXPLICIT[id];
  const n = String(name || "").toLowerCase();
  if (/^(album|single|ep)-/.test(id)) return true;               // digital music
  if (/3d print/.test(n)) return true;                           // made to order
  if (/^(tsp|bricktsp|nds-tsp|tsp-slide|amby-deck|amby-flip)$/.test(id)) return true;
  if (/^cat-(amby|trimui|bricktsp|nds-tsp|tsp-slide)/.test(id)) return true; // order-after-sale handhelds
  return false;                                                  // specific physical item = one-off
}

export async function ensureSoldRuleTables(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS shop_restock (
    id TEXT PRIMARY KEY, restockable INTEGER NOT NULL,
    updated_at INTEGER NOT NULL)`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS shop_retired (
    id TEXT PRIMARY KEY, sold_at INTEGER NOT NULL,
    retired_at INTEGER NOT NULL, reason TEXT NOT NULL DEFAULT '')`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS shop_meta (
    key TEXT PRIMARY KEY, value TEXT NOT NULL DEFAULT '')`).run();
}

export async function restockableFor(db, id, name) {
  const row = await db.prepare("SELECT restockable FROM shop_restock WHERE id = ? LIMIT 1").bind(id).first();
  if (row) return row.restockable === 1;
  return defaultRestockable(id, name);
}

export async function setRestockable(db, id, restockable) {
  await ensureSoldRuleTables(db);
  await db.prepare(`INSERT INTO shop_restock (id, restockable, updated_at) VALUES (?,?,?)
    ON CONFLICT(id) DO UPDATE SET restockable=excluded.restockable, updated_at=excluded.updated_at`)
    .bind(id, restockable ? 1 : 0, nowMs()).run();
  return { id, restockable: !!restockable };
}

async function metaGet(db, key) {
  const row = await db.prepare("SELECT value FROM shop_meta WHERE key = ? LIMIT 1").bind(key).first();
  return row ? row.value : null;
}
async function metaSet(db, key, value) {
  await db.prepare(`INSERT INTO shop_meta (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value=excluded.value`).bind(key, String(value)).run();
}
async function metaDel(db, key) {
  await db.prepare("DELETE FROM shop_meta WHERE key = ?").bind(key).run();
}

// The sweep. Finds non-restockable listings whose sold date is
// SOLD_REMOVE_DAYS+ old and retires them; un-retires anything that
// has stock again. Returns { retired, unretired, checked, seeded }.
// Retiring = a shop_retired row; the shop-stock payload serves the
// ids and the client hides them everywhere (hiddenSoldOut). Listing
// data is never deleted, so a mistake is reversible by restocking.
export async function sweepSoldListings(db, catalogueNames) {
  await ensureSoldRuleTables(db);
  const now = nowMs();
  const cutoff = now - SOLD_REMOVE_DAYS * 86400000;
  const retired = [], unretired = [], seeded = [];

  // Editor overrides: an explicit in-stock (0) beats every other
  // signal — a relisted item is not sold, whatever its history says.
  const overrideSold = new Map();
  try {
    const ov = await db.prepare("SELECT id, out_of_stock FROM shop_listing_overrides").all();
    for (const r of ov.results || []) {
      if (typeof r.out_of_stock === "number") overrideSold.set(r.id, r.out_of_stock === 1);
    }
  } catch { /* table/column may not exist yet — overrides are optional */ }

  // Sold dates from both sources, merged per listing.
  const soldAt = new Map();
  const stock = await db.prepare("SELECT id, qty, sold_out_at FROM shop_stock").all();
  const stockRows = stock.results || [];
  for (const r of stockRows) {
    if (overrideSold.get(r.id) === false) continue; // relisted in the editor
    if (r.qty > 0) {
      // Restocked: never retired, and clear any old retirement.
      const was = await db.prepare("DELETE FROM shop_retired WHERE id = ?").bind(r.id).run();
      if (was.meta && was.meta.changes) unretired.push(r.id);
      continue;
    }
    if (r.sold_out_at) soldAt.set(r.id, r.sold_out_at);
  }
  const sales = await db.prepare(
    "SELECT listing_id, MAX(created_at) AS last_sale FROM shop_sales GROUP BY listing_id").all();
  for (const r of sales.results || []) {
    // A tracked listing that still has qty is handled above; the
    // sales ledger only decides sold-ness for untracked one-offs.
    if (soldAt.has(r.listing_id)) continue;
    if (overrideSold.get(r.listing_id) === false) continue;
    const tracked = stockRows.some((s) => s.id === r.listing_id);
    if (!tracked) soldAt.set(r.listing_id, r.last_sale);
  }

  // Undated already-sold-out one-offs: seed the 5-day clock once.
  for (const id of UNDATED_SEED_IDS) {
    if (overrideSold.get(id) === false) { await metaDel(db, "sold_clock_seed:" + id); continue; }
    if (soldAt.has(id)) continue; // a real date exists — it wins
    const key = "sold_clock_seed:" + id;
    let seed = parseInt((await metaGet(db, key)) || "", 10);
    if (!seed) {
      seed = now;
      await metaSet(db, key, seed);
      seeded.push(id);
    }
    soldAt.set(id, seed);
  }

  for (const [id, when] of soldAt) {
    if (when > cutoff) continue; // still inside the 5-day SOLD OUT window
    const restockable = await restockableFor(db, id, catalogueNames && catalogueNames[id]);
    if (restockable) continue;   // restockable: stays up, marked sold out
    const already = await db.prepare("SELECT id FROM shop_retired WHERE id = ? LIMIT 1").bind(id).first();
    if (already) continue;
    await db.prepare("INSERT OR IGNORE INTO shop_retired (id, sold_at, retired_at, reason) VALUES (?,?,?,?)")
      .bind(id, when, now, "sold " + SOLD_REMOVE_DAYS + "d+, non-restockable (Chris 2026-12-19 rule)").run();
    retired.push(id);
  }
  return { retired, unretired, seeded, checked: soldAt.size };
}

// Lazy daily trigger so no cron infrastructure is needed: the public
// shop-stock GET calls this; it runs the sweep at most once per 24h.
export async function maybeSweep(db, catalogueNames) {
  await ensureSoldRuleTables(db);
  const last = parseInt((await metaGet(db, "last_sold_sweep")) || "", 10) || 0;
  if (nowMs() - last < 86400000) return { skipped: true };
  await metaSet(db, "last_sold_sweep", nowMs());
  return sweepSoldListings(db, catalogueNames);
}

export async function retiredIds(db) {
  await ensureSoldRuleTables(db);
  const q = await db.prepare("SELECT id FROM shop_retired").all();
  return (q.results || []).map((r) => r.id);
}
