// POST /api/square-webhook — Square's server-side payment notice.
// Backstop for /api/square-pay: if the buyer paid but the browser
// died before we recorded it, a signature-verified payment.updated
// (COMPLETED) finalizes the order here. Idempotent everywhere:
// square_orders flips pending->paid once, stock decrement is keyed
// by payment id, seller ledger credit is UNIQUE(source,reference).
//
// SECURITY: raw body first, HMAC-SHA256 signature verified with
// SQUARE_WEBHOOK_SIGNATURE_KEY over SQUARE_WEBHOOK_URL + raw body
// (see _square.js). No key configured -> 200 {ok:false} and NOTHING
// happens. Chris registers this URL in the Square developer
// dashboard and pastes the signature key into Cloudflare env —
// no identity-verification step is part of that.
import { json, getDb, nowMs } from "./_lib.js";
import { verifySquareWebhook, ensureSquareTables, creditSeller } from "./_square.js";
import { decrementStock } from "./_stock.js";
import { finalizePaidOrder } from "./_creator.js";

export async function onRequestGet() {
  return json({ ok: false, error: "Square webhooks POST here." }, 405);
}

export async function onRequestPost({ env, request }) {
  const raw = await request.text();
  const sig = request.headers.get("x-square-hmacsha256-signature") || "";
  const verdict = await verifySquareWebhook(env, raw, sig, request.url);
  if (!verdict.ok) return json({ ok: false, reason: verdict.reason }, verdict.reason === "webhook not configured" ? 200 : 401);
  let event; try { event = JSON.parse(raw); } catch { return json({ ok: false, reason: "bad json" }, 400); }
  const payment = event?.data?.object?.payment;
  if (!payment || !String(event.type || "").startsWith("payment.")) {
    return json({ ok: true, ignored: event.type || null });
  }
  if (payment.status !== "COMPLETED") return json({ ok: true, ignored_status: payment.status });
  const db = getDb(env);
  if (!db) return json({ ok: false, reason: "no db" }, 200);
  const ref = String(payment.reference_id || "");
  const amount = payment.amount_money?.amount ?? null;

  // Marketplace / menu order: rcr-order-<orders.id>
  const orderMatch = ref.match(/^rcr-order-(\d+)$/);
  if (orderMatch) {
    const o = await db.prepare("SELECT * FROM orders WHERE id = ? LIMIT 1").bind(Number(orderMatch[1])).first();
    if (!o) return json({ ok: true, ignored: "order gone" });
    const expected = o.amount_cents + Math.max(0, Math.round(Number(o.shipping_cents) || 0));
    if (amount != null && amount !== expected) return json({ ok: false, reason: "amount mismatch — not finalized" }, 200);
    try { await db.prepare("UPDATE orders SET square_payment_id = ? WHERE id = ?").bind(payment.id, o.id).run(); } catch { /* migration column */ }
    const fin = await finalizePaidOrder(db, o, { payment_id: payment.id }, "", null);
    return json({ ok: true, order_id: o.id, ...fin });
  }

  // Catalogue / subscribe: rcr-shop-<square_orders.id>
  const shopMatch = ref.match(/^rcr-shop-(\d+)$/);
  if (shopMatch) {
    await ensureSquareTables(db);
    const so = await db.prepare("SELECT * FROM square_orders WHERE id = ? LIMIT 1").bind(Number(shopMatch[1])).first();
    if (!so) return json({ ok: true, ignored: "square order gone" });
    if (amount != null && amount !== so.total_cents) return json({ ok: false, reason: "amount mismatch — not finalized" }, 200);
    if (so.status === "paid") return json({ ok: true, already: true, order_id: so.id });
    await db.prepare("UPDATE square_orders SET status='paid', square_payment_id=?, receipt_url=?, updated_at=? WHERE id=?")
      .bind(payment.id, payment.receipt_url || so.receipt_url || null, nowMs(), so.id).run();
    if (so.purpose === "catalogue") {
      let lines = []; try { lines = JSON.parse(so.items_json || "[]"); } catch { lines = []; }
      for (const l of lines) {
        if (l && l.id) await decrementStock(db, l.id, l.qty || 1, "square", "square-" + payment.id + "-" + l.id);
      }
    }
    if (so.purpose === "subscribe" && so.seller_id && so.buyer_id) {
      const now = nowMs();
      const existing = await db.prepare("SELECT id FROM creator_subscriptions WHERE square_payment_id = ? LIMIT 1").bind(payment.id).first();
      if (!existing) {
        await db.prepare(
          "INSERT INTO creator_subscriptions (buyer_id, seller_id, amount_cents, square_payment_id, starts_at, expires_at, created_at) VALUES (?,?,?,?,?,?,?)",
        ).bind(so.buyer_id, so.seller_id, so.total_cents, payment.id, now, now + 30 * 24 * 60 * 60 * 1000, now).run();
      }
      await creditSeller(db, { sellerId: so.seller_id, grossCents: so.total_cents, source: "square", reference: "square-" + payment.id });
    }
    return json({ ok: true, order_id: so.id, purpose: so.purpose });
  }
  return json({ ok: true, ignored: "unknown reference" });
}
