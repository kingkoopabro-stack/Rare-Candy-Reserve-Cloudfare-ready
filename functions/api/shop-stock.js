// GET /api/shop-stock — public stock levels for the shop grids.
// POST /api/shop-stock — operator only: {action:"set", id, qty} sets
// quantity (the listing editor's quantity field), {action:"mark-sold",
// id, qty} decrements for a sale the site cannot see itself (Cash App
// — Chris verifies his balance, then taps Mark sold; same for in-person
// / eBay / Marketplace sales). Sold-out rows carry sold_out_at so the
// shop can show SOLD OUT for a few days, then hide the listing.
import { json, noDb, getDb, readJson, profileByDevice, isOperator, nowMs } from "./_lib.js";
import { ensureStockTables, decrementStock, setStock } from "./_stock.js";
import { maybeSweep, sweepSoldListings, setRestockable, retiredIds, restockableFor } from "./_sold-rule.js";
import { CATALOGUE } from "./_catalogue.js";

const ID_RE = /^[a-z0-9-]{3,60}$/;

export async function onRequestGet({ env }) {
  const db = getDb(env);
  if (!db) return noDb();
  try {
    await ensureStockTables(db);
    // Sold-listing rule (Chris 2026-12-19): lazy daily sweep, then
    // serve retirements + restockable flags with the stock rows.
    const names = {};
    for (const [cid, c] of Object.entries(CATALOGUE)) names[cid] = c.name;
    try { await maybeSweep(db, names); } catch { /* sweep never blocks the shop */ }
    const retired = await retiredIds(db).catch(() => []);
    const q = await db.prepare("SELECT id, qty, sold_out_at FROM shop_stock").all();
    const rows = [];
    for (const r of q.results || []) rows.push({ ...r, restockable: await restockableFor(db, r.id, names[r.id]) });
    return json({ ok: true, stock: rows, retired });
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
  if (a.action === "sweep") {
    const names = {};
    for (const [cid, c] of Object.entries(CATALOGUE)) names[cid] = c.name;
    const r = await sweepSoldListings(db, names);
    return json({ ok: true, sweep: r });
  }
  if (a.action === "set-restockable") {
    const r = await setRestockable(db, id, !!a.restockable);
    return json({ ok: true, restock: r });
  }
  if (a.action === "mark-sold") {
    const r = await decrementStock(db, id, a.qty || 1, "manual", "manual-" + id + "-" + nowMs());
    return json({ ok: true, result: r });
  }
  return json({ ok: false, error: "Unknown action." });
}
