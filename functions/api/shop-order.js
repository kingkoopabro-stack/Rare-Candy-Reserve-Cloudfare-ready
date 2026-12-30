// POST /api/shop-order — register a big cart's item map before the
// buyer is redirected to PayPal (E3 fix, Dec 30, 2026).
// PayPal's `custom` field caps at 255 chars; when the cart's flat
// {id:qty} map doesn't fit, site.js stores the map here under a
// random ref token and `custom` carries {"ref": token} instead.
// paypal-ipn.js resolves the ref after the payment verifies.
// The ref is the only credential: 16 random base36 chars generated
// in the buyer's browser. This endpoint stores ONLY an {id:qty} map
// (validated in _pending-orders.js) — never prices or amounts; the
// IPN still takes every amount from PayPal's own verified fields.
import { json, noDb, getDb, readJson } from "./_lib.js";
import { savePendingOrder } from "./_pending-orders.js";

export async function onRequestPost({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const a = await readJson(request);
  const ref = a && typeof a.ref === "string" ? a.ref : "";
  const ok = await savePendingOrder(db, ref, a ? a.items : null);
  if (!ok) return json({ ok: false, error: "That order could not be registered." });
  return json({ ok: true });
}
