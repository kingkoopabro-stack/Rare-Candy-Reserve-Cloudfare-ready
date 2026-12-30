// POST /api/orders/:id/shipping — updateOrderShipping (seller only).
// paid -> shipped -> delivered. Shipped requires a tracking number.
// Marking delivered credits the seller's wallet with their share
// (price minus the 6% street cut) — once only, guarded by the
// sale_credit row for that order — BUT ONLY for manual orders.
// Square card orders were ledger-credited at payment; crediting the
// wallet too would pay twice. Lucre (40 each) still awards.
import {
  json, noDb, getDb, readJson, profileByDevice, CARRIERS,
  PLATFORM_FEE_PERCENT, nowMs, awardLucre, LUCRE_AWARDS,
  notifyBuyerSeller,
} from "../../_lib.js";

export async function onRequestPost({ env, request, params }) {
  const db = getDb(env);
  if (!db) return noDb();
  const a = await readJson(request);
  const me = await profileByDevice(db, String(a.device_id || ""));
  if (!me) return json({ ok: false, error: "No profile on this device." });
  const carrier = String(a.carrier || "").trim();
  if (carrier && !CARRIERS.includes(carrier)) return json({ ok: false, error: "Pick a carrier from the list (USPS, UPS, FedEx, DHL, or Other)." });
  if (a.status === "shipped" && !String(a.tracking_number || "").trim()) return json({ ok: false, error: "Add the tracking number when you mark it shipped — that's what your buyer tracks with." });
  if (!["paid", "shipped", "delivered"].includes(a.status)) return json({ ok: false, error: "Pick paid, shipped, or delivered." });
  const id = Number(params.id);
  const o = await db.prepare("SELECT * FROM orders WHERE id = ? LIMIT 1").bind(id).first();
  if (!o) return json({ ok: false, error: "That order is gone." });
  if (o.seller_id !== me.id) return json({ ok: false, error: "Only the seller updates shipping on an order." });
  // Forward-only state machine (Dec 29, 2026 security fix): an
  // order may only move paid -> shipped -> delivered. Before this,
  // the handler had NO state check: a seller could mark a
  // never-paid (pending_payment) manual order "delivered" and the
  // block below credited their wallet the full amount minus the 6%
  // fee as an immediately-available sale_credit — money for a sale
  // that never happened. It also allowed delivered -> paid
  // regressions. (mark-paid already requires pending_payment and
  // confirm-received already requires buyer + shipped; this brings
  // the shipping handler to the same standard.)
  const ORDER_FLOW = { paid: ["paid", "shipped", "delivered"], shipped: ["shipped", "delivered"], delivered: ["delivered"] };
  if (!(ORDER_FLOW[o.status] || []).includes(a.status)) {
    return json({ ok: false, error: "That order is " + String(o.status).replace(/_/g, " ") + " — it can't be marked " + a.status + "." });
  }
  await db.prepare("UPDATE orders SET status = ?, carrier = ?, tracking_number = ?, updated_at = ? WHERE id = ?")
    .bind(a.status, carrier.slice(0, 20), String(a.tracking_number || "").trim().slice(0, 60), nowMs(), id).run();
  if (a.status === "shipped") {
    // The buyer hears it the moment it ships — in-app, plus email/text
    // if they asked for them. Tracking is right there in My Orders.
    const buyerProfile = await db.prepare("SELECT * FROM profiles WHERE id = ? LIMIT 1").bind(o.buyer_id).first();
    await notifyBuyerSeller(db, buyerProfile, me, "shipping",
      "📦 Your order \"" + o.item_title + "\" shipped — " + carrier + " tracking " + String(a.tracking_number || "").trim() + ". Follow it in My Orders, and tap \"I got it\" when it lands.",
      "#/orders", "order", id);
  }
  if (a.status === "delivered") {
    const existing = await db.prepare("SELECT id FROM payout_entries WHERE order_id = ? AND kind = 'sale_credit' LIMIT 1").bind(id).first();
    if (!existing) {
      // Wallet credit only for manual orders (see header).
      if (!o.square_payment_id && !o.stripe_session_id && !o.stripe_payment_intent_id) {
        const fee = Math.round((o.amount_cents * PLATFORM_FEE_PERCENT) / 100);
        await db.prepare(
          "INSERT INTO payout_entries (profile_id, kind, amount_cents, note, status, order_id, created_at) VALUES (?, 'sale_credit', ?, ?, 'available', ?, ?)",
        ).bind(me.id, o.amount_cents - fee + (o.shipping_cents || 0), o.item_title, id, nowMs()).run();
      }
      // Lucre (v3.11) — 40 each for a completed transaction: the seller
      // and the buyer both did the deal. Once per order (ledger key).
      await awardLucre(db, me.id, LUCRE_AWARDS.transaction, "transaction", "order:" + String(id) + ":seller");
      if (o.buyer_id && o.buyer_id !== me.id) {
        await awardLucre(db, o.buyer_id, LUCRE_AWARDS.transaction, "transaction", "order:" + String(id) + ":buyer");
      }
    }
  }
  return json({ ok: true, error: null });
}
