// POST /api/checkout/confirm — Square era. There is no hosted
// checkout to return from: paying happens by POSTing a Square card
// token to /api/square-pay (or here with {sourceId}). This endpoint
// stays so old clients get a clear answer instead of a broken route:
//  - already paid -> ok already:true
//  - {sourceId}   -> charges via Square + finalizes (reroute)
//  - otherwise    -> payment_required payload with Square config
import { json, noDb, getDb, readJson, profileByDevice } from "../_lib.js";
import { squareConfigured, createSquarePayment, squarePaymentRequired, platformFeeCents } from "../_square.js";
import { finalizePaidOrder } from "../_creator.js";

export async function onRequestPost({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const a = await readJson(request);
  const fail = (error, status = 200) => json({ ok: false, error, order_id: null }, status);
  const me = await profileByDevice(db, String(a.device_id || ""));
  if (!me) return fail("Create your account first.");
  const orderId = Number(a.order_id || 0);
  if (!orderId) return fail("Missing the order — open it from My Orders and try again.");
  const o = await db.prepare("SELECT * FROM orders WHERE id = ? LIMIT 1").bind(orderId).first();
  if (!o) return fail("That order is gone.");
  if (o.buyer_id !== me.id) return fail("Only the buyer pays for their own order.");
  if (o.status === "paid" || o.status === "shipped" || o.status === "delivered") {
    return json({ ok: true, error: null, order_id: orderId, already: true });
  }
  if (o.status !== "pending_payment") return fail("That order isn't waiting on a payment.");
  const ship = Math.max(0, Math.round(Number(o.shipping_cents) || 0));
  if (!a.sourceId) {
    return json({
      ok: false, error: null, order_id: orderId,
      ...squarePaymentRequired(env, { orderId, amountCents: o.amount_cents, shippingCents: ship, purpose: (o.menu_item_id || o.package_id) ? "pay_to_unlock" : "auto_sale" }),
    });
  }
  if (!squareConfigured(env)) return fail("Square checkout isn't switched on yet — the order stays pending. Nothing was charged.", 503);
  const r = await createSquarePayment(env, {
    sourceId: a.sourceId, amountCents: o.amount_cents + ship,
    idempotencyKey: String(a.idempotencyKey || crypto.randomUUID()).slice(0, 45),
    purpose: (o.menu_item_id || o.package_id) ? "pay_to_unlock" : "auto_sale",
    referenceId: "rcr-order-" + o.id, sellerId: o.seller_id, note: o.item_title,
  });
  if (!r.ok) return fail(r.error, 402);
  const res = await finalizePaidOrder(db, o, { payment_id: r.payment.id }, request.headers.get("cf-connecting-ip") || "", me);
  return json({
    ok: true, error: null, order_id: orderId, payment_id: r.payment.id,
    receipt_url: r.payment.receipt_url || null, fee_cents: platformFeeCents(o.amount_cents),
    cs_number: res.csNumber, watermark_text: res.watermarkText,
  });
}
