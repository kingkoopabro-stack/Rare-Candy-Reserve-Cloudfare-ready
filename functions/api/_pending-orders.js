// Shared pending-order store (E3 fix, Dec 30, 2026).
// PayPal's classic-form `custom` field caps at 255 chars, so a big
// cart's {id:qty} map cannot always ride in it. Before redirecting
// to PayPal, site.js registers the full map here via /api/shop-order
// under an unguessable ref token; `custom` carries {"ref": token}
// and paypal-ipn.js resolves it after the payment verifies. Rows
// are tiny and self-cleaning: registrations older than 30 days are
// swept on each new registration, and a resolved row is stamped
// used_at but kept, so a retried IPN resolves to the same map.
import { nowMs } from "./_lib.js";

const REF_RE = /^[a-z0-9]{8,32}$/;
const ID_RE = /^[a-z0-9-]{3,60}$/;
const MAX_ITEMS = 100;
const SWEEP_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export async function ensurePendingOrders(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS shop_pending_orders (
    ref TEXT PRIMARY KEY, items TEXT NOT NULL,
    created_at INTEGER NOT NULL, used_at INTEGER)`).run();
}

// Validate a client-supplied {id:qty} map; returns the cleaned map
// or null. Quantities are held to the same 1..999 range _stock.js
// applies when decrementing.
export function cleanItemsMap(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out = {};
  for (const [id, qtyRaw] of Object.entries(raw)) {
    if (!ID_RE.test(id)) return null;
    const qty = parseInt(qtyRaw, 10);
    if (!Number.isFinite(qty) || qty < 1 || qty > 999) return null;
    out[id] = qty;
  }
  const keys = Object.keys(out);
  if (!keys.length || keys.length > MAX_ITEMS) return null;
  return out;
}

export async function savePendingOrder(db, ref, items) {
  if (!REF_RE.test(ref || "")) return false;
  const clean = cleanItemsMap(items);
  if (!clean) return false;
  await ensurePendingOrders(db);
  await db.prepare("DELETE FROM shop_pending_orders WHERE created_at < ?")
    .bind(nowMs() - SWEEP_AGE_MS).run();
  await db.prepare(`INSERT INTO shop_pending_orders (ref, items, created_at, used_at) VALUES (?,?,?,NULL)
    ON CONFLICT(ref) DO UPDATE SET items=excluded.items, created_at=excluded.created_at, used_at=NULL`)
    .bind(ref, JSON.stringify(clean), nowMs()).run();
  return true;
}

export async function getPendingOrder(db, ref) {
  if (!REF_RE.test(ref || "")) return null;
  await ensurePendingOrders(db);
  const row = await db.prepare("SELECT items FROM shop_pending_orders WHERE ref = ? LIMIT 1").bind(ref).first();
  if (!row || !row.items) return null;
  let items = null;
  try { items = JSON.parse(row.items); } catch { items = null; }
  if (!items || typeof items !== "object") return null;
  await db.prepare("UPDATE shop_pending_orders SET used_at = ? WHERE ref = ?").bind(nowMs(), ref).run();
  return items;
}
