// POST /api/orders/:id/checkout — resume a pending_payment order
// (Square era). No hosted checkout URL: returns the payment_required
// payload for the client card element, or charges immediately when
// {sourceId} is supplied. Amount always re-read from the DB row.
import { json, noDb, getDb, readJson, profileByDevice } from "../../_lib.js";
import { squareConfigured, createSquarePayment, squarePaymentRequired, platformFeeCents } from "../../_square.js";
import { finalizePaidOrder } from "../../_creator.js";

export async function onRequestPost({ env, request, params }) {
  const db = getDb(env);
  if (!db) return noDb();
  const a = await readJson(request);
  const me = await profileByDevice(db, String(a.device_id || ""));
  if (!me) return json({ ok: false, error: "Create your account first." });
  const id = Number(params.id);
  const o = await db.prepare("SELECT * FROM orders WHERE id = ? LIMIT 1").bind(id).first();
  if (!o) return json({ ok: false, error: "That order is gone." });
  if (o.buyer_id !== me.id) return json({ ok: false, error: "Only the buyer pays for their order." });
  if (o.status === "paid" || o.status === "shipped" || o.status === "delivered") {
    return json({ ok: true, already_paid: true, order_id: id, checkout_url: null });
  }
  if (o.status !== "pending_payment") return json({ ok: false, error: "That order isn't waiting on a payment." });
  // Menu/package orders have no listing row (listing_id 0 sentinel) —
  // they stay payable; listing orders need the listing still active.
  if (o.listing_id) {
    const l = await db.prepare("SELECT status FROM listings WHERE id = ? LIMIT 1").bind(o.listing_id).first();
    if (!l || l.status !== "active") return json({ ok: false, error: "That listing is gone — the order can't be paid anymore." });
  }
  const ship = Math.max(0, Math.round(Number(o.shipping_cents) || 0));
  const purpose = (o.menu_item_id || o.package_id) ? "pay_to_unlock" : "auto_sale";
  if (!a.sourceId) {
    return json({ ok: true, error: null, checkout_url: null, ...squarePaymentRequired(env, { orderId: id, amountCents: o.amount_cents, shippingCents: ship, purpose }) });
  }
  if (!squareConfigured(env)) return json({ ok: false, error: "Square checkout isn't switched on yet — nothing was charged." }, 503);
  const pay = await createSquarePayment(env, {
    sourceId: a.sourceId, amountCents: o.amount_cents + ship,
    idempotencyKey: String(a.idempotencyKey || crypto.randomUUID()).slice(0, 45),
    purpose, referenceId: "rcr-order-" + id, sellerId: o.seller_id, note: o.item_title,
  });
  if (!pay.ok) return json({ ok: false, error: pay.error, order_id: id }, 402);
  const fin = await finalizePaidOrder(db, o, { payment_id: pay.payment.id }, request.headers.get("cf-connecting-ip") || "", me);
  return json({ ok: true, error: null, order_id: id, checkout_url: null, paid: true, payment_id: pay.payment.id, receipt_url: pay.payment.receipt_url || null, fee_cents: platformFeeCents(o.amount_cents), ...fin });
}
