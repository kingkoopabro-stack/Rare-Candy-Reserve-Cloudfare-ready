// GET /api/shop-stock — public stock levels for the shop grids.
// POST /api/shop-stock — operator only: {action:"set", id, qty} sets
// quantity (the listing editor's quantity field), {action:"mark-sold",
// id, qty} decrements for a sale the site cannot see itself (Cash App
// — Chris verifies his balance, then taps Mark sold; same for in-person
// / eBay / Marketplace sales). Sold-out rows carry sold_out_at so the
// shop can show SOLD OUT for a few days, then hide the listing.
import { json, noDb, getDb, readJson, profileByDevice, isOperator, nowMs } from "./_lib.js";
import { ensureStockTables, decrementStock, setStock } from "./_stock.js";

const ID_RE = /^[a-z0-9-]{3,60}$/;

export async function onRequestGet({ env }) {
  const db = getDb(env);
  if (!db) return noDb();
  try {
    await ensureStockTables(db);
    const q = await db.prepare("SELECT id, qty, sold_out_at FROM shop_stock").all();
    return json({ ok: true, stock: q.results || [] });
  } catch {
    return json({ ok: true, stock: [], setup: false });
  }
}

export async function onRequestPost({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const a = await readJson(request);
  const me = a.device_id ? await profileByDevice(db, String(a.device_id)) : null;
  if (!me || !isOperator(env, me)) return json({ ok: false, error: "Operator only." });
  const id = String(a.id || "").trim().toLowerCase();
  if (!ID_RE.test(id)) return json({ ok: false, error: "Bad listing id." });
  if (a.action === "set") {
    const r = await setStock(db, id, a.qty);
    return json({ ok: true, stock: r });
  }
  if (a.action === "mark-sold") {
    const r = await decrementStock(db, id, a.qty || 1, "manual", "manual-" + id + "-" + nowMs());
    return json({ ok: true, result: r });
  }
  return json({ ok: false, error: "Unknown action." });
}
