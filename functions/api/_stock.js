// Shared stock logic (2026-12-07, Chris: auto stock removal).
// shop_stock holds quantity per listing id; shop_sales is the
// idempotency ledger so a retried PayPal IPN / Stripe webhook can
// never decrement twice. Untracked listing (no row) = unlimited,
// exactly as before this system existed.
import { nowMs } from "./_lib.js";

export async function ensureStockTables(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS shop_stock (
    id TEXT PRIMARY KEY, qty INTEGER NOT NULL DEFAULT 1,
    sold_out_at INTEGER, updated_at INTEGER NOT NULL)`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS shop_sales (
    txn_id TEXT PRIMARY KEY, listing_id TEXT NOT NULL,
    qty INTEGER NOT NULL DEFAULT 1, source TEXT NOT NULL,
    created_at INTEGER NOT NULL)`).run();
  // First tracked listing (one-only gift card) seeds itself so it is
  // tracked even if the migration SQL is never run by hand. OR IGNORE
  // means a sold-out row is never resurrected.
  await db.prepare("INSERT OR IGNORE INTO shop_stock (id, qty, sold_out_at, updated_at) VALUES ('dicks-gift-card-80', 1, NULL, 0)").run();
}

// Decrement qty for a confirmed sale. Returns {ok, already, qty}.
// txnId makes it idempotent; pass a unique id per real sale.
export async function decrementStock(db, listingId, qty, source, txnId) {
  const n = Math.max(1, Math.min(999, parseInt(qty, 10) || 1));
  await ensureStockTables(db);
  const seen = await db.prepare("SELECT txn_id FROM shop_sales WHERE txn_id = ? LIMIT 1").bind(txnId).first();
  if (seen) return { ok: true, already: true };
  const row = await db.prepare("SELECT * FROM shop_stock WHERE id = ? LIMIT 1").bind(listingId).first();
  if (!row) {
    // Untracked listing: record the sale, nothing to decrement.
    await db.prepare("INSERT OR IGNORE INTO shop_sales (txn_id, listing_id, qty, source, created_at) VALUES (?,?,?,?,?)")
      .bind(txnId, listingId, n, source, nowMs()).run();
    return { ok: true, untracked: true };
  }
  const next = Math.max(0, row.qty - n);
  await db.prepare("INSERT OR IGNORE INTO shop_sales (txn_id, listing_id, qty, source, created_at) VALUES (?,?,?,?,?)")
    .bind(txnId, listingId, n, source, nowMs()).run();
  await db.prepare("UPDATE shop_stock SET qty = ?, sold_out_at = ?, updated_at = ? WHERE id = ?")
    .bind(next, next === 0 ? (row.sold_out_at || nowMs()) : null, nowMs(), listingId).run();
  return { ok: true, qty: next, soldOut: next === 0 };
}

export async function setStock(db, listingId, qty) {
  const n = Math.max(0, Math.min(9999, parseInt(qty, 10) || 0));
  await ensureStockTables(db);
  const row = await db.prepare("SELECT * FROM shop_stock WHERE id = ? LIMIT 1").bind(listingId).first();
  const soldOutAt = n === 0 ? ((row && row.sold_out_at) || nowMs()) : null;
  await db.prepare(`INSERT INTO shop_stock (id, qty, sold_out_at, updated_at) VALUES (?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET qty=excluded.qty, sold_out_at=excluded.sold_out_at, updated_at=excluded.updated_at`)
    .bind(listingId, n, soldOutAt, nowMs()).run();
  return { id: listingId, qty: n, sold_out_at: soldOutAt };
}
