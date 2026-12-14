// POST /api/square-pay — Square card payments, server-priced only.
// Actions / purposes (shared createSquarePayment helper, _square.js):
//  {action:"quote", items:[{id,qty,varLabel}], coupon}
//      -> server recomputed breakdown, no charge. Client totals ignored.
//  {sourceId, items, coupon, buyer:{name,email,address...}, note,
//   device_id, idempotencyKey}                purpose=catalogue
//      -> recompute, record square_orders, charge, decrement stock,
//         redeem coupon, email album downloads.
//  {sourceId, purpose:"order"|"pay_to_unlock"|"auto_sale"|"menu"|
//   "marketplace"|"offer", order_id, device_id}
//      -> charge an existing pending_payment orders row at its DB
//         amount+shipping, finalize (unlock/sold/notify) + 6% ledger.
//  {sourceId, purpose:"subscribe", seller_id, device_id}
//      -> amount from seller's theme subscribe_fee (DB), 30-day
//         creator_subscriptions row + 6% ledger credit. One-time
//         charge per period — no card-on-file recurring billing.
// Nothing charges when Square env keys are absent (503, plain words).
import { json, noDb, getDb, readJson, profileByDevice, nowMs, parseTheme } from "./_lib.js";
import {
  squareConfigured, squareIsSandbox, createSquarePayment, recomputeCart, ensureSquareTables,
  creditSeller, platformFeeCents, squarePaymentRequired,
} from "./_square.js";
import { decrementStock } from "./_stock.js";
import { finalizePaidOrder } from "./_creator.js";
import { sendMail } from "./_mail.js";
import { albumDownloadUrl } from "./album-download.js";

const clean = (v, n) => String(v || "").trim().slice(0, n);

async function couponAlreadyUsed(db, profileId, code) {
  if (!profileId || !code) return false;
  try {
    await db.prepare("CREATE TABLE IF NOT EXISTS coupon_redemptions (code TEXT NOT NULL, profile_id INTEGER NOT NULL, redeemed_at INTEGER NOT NULL, PRIMARY KEY (code, profile_id))").run();
    const row = await db.prepare("SELECT redeemed_at FROM coupon_redemptions WHERE code = ? AND profile_id = ?").bind(code, profileId).first();
    return !!row;
  } catch { return false; }
}
async function redeemCoupon(db, profileId, code) {
  if (!profileId || !code) return;
  try {
    await db.prepare("INSERT OR IGNORE INTO coupon_redemptions (code, profile_id, redeemed_at) VALUES (?, ?, ?)").bind(code, profileId, nowMs()).run();
  } catch { /* ledger hiccup never un-pays an order */ }
}

export async function onRequestPost({ request, env }) {
  const db = getDb(env);
  if (!db) return noDb();
  const b = await readJson(request);
  const me = b.device_id ? await profileByDevice(db, String(b.device_id)) : null;
  const purpose = clean(b.purpose, 30) || "catalogue";

  // ---- quote (catalogue, no charge) ----
  if (b.action === "quote") {
    const q = await recomputeCart(db, env, b.items, b.coupon);
    if (!q.ok) return json({ ok: false, error: q.error }, 400);
    if (q.coupon && me && await couponAlreadyUsed(db, me.id, q.coupon)) {
      return json({ ok: false, error: q.coupon + " was already used on this account — once per account.", coupon_used: true }, 400);
    }
    return json({ ok: true, quote: q, square_enabled: squareConfigured(env), square_env: squareIsSandbox(env) ? "sandbox" : "production" });
  }

  if (!squareConfigured(env)) {
    return json({ ok: false, error: "Square checkout isn't switched on yet — nothing was charged. PayPal and Cash App still work.", square_enabled: false }, 503);
  }
  if (!b.sourceId) return json({ ok: false, error: "Card details missing — nothing was charged." }, 400);
  const idem = clean(b.idempotencyKey, 45) || crypto.randomUUID();

  // ---- existing marketplace/menu order (pay-to-unlock / auto-sale) ----
  if (purpose !== "catalogue" && purpose !== "subscribe") {
    if (!me) return json({ ok: false, error: "Create your account first." }, 400);
    const orderId = Number(b.order_id || 0);
    const o = orderId ? await db.prepare("SELECT * FROM orders WHERE id = ? LIMIT 1").bind(orderId).first() : null;
    if (!o) return json({ ok: false, error: "That order is gone." }, 404);
    if (o.buyer_id !== me.id) return json({ ok: false, error: "Only the buyer pays for their order." }, 403);
    if (o.status === "paid" || o.status === "shipped" || o.status === "delivered") {
      return json({ ok: true, already_paid: true, order_id: o.id });
    }
    if (o.status !== "pending_payment") return json({ ok: false, error: "That order isn't waiting on a payment." }, 400);
    const ship = Math.max(0, Math.round(Number(o.shipping_cents) || 0));
    const total = o.amount_cents + ship;
    const payPurpose = (o.menu_item_id || o.package_id) ? "pay_to_unlock" : "auto_sale";
    const r = await createSquarePayment(env, {
      sourceId: b.sourceId, amountCents: total, idempotencyKey: idem,
      purpose: payPurpose, referenceId: "rcr-order-" + o.id, sellerId: o.seller_id,
      note: o.item_title, buyerEmail: clean(b.buyerEmail || me.contact_email, 120) || undefined,
    });
    if (!r.ok) return json({ ok: false, error: r.error, order_id: o.id }, 402);
    if (squareIsSandbox(env)) return json({ ok: true, sandbox: true, order_id: o.id, payment_id: r.payment.id,
      message: "Square SANDBOX test payment — no real money moved, nothing unlocked or shipped, and this order is still waiting on a real payment." });
    try { await db.prepare("UPDATE orders SET square_payment_id = ? WHERE id = ?").bind(r.payment.id, o.id).run(); } catch { /* column via migration */ }
    const fin = await finalizePaidOrder(db, o, { payment_id: r.payment.id, purpose: payPurpose }, request.headers.get("cf-connecting-ip") || "", me);
    return json({
      ok: true, order_id: o.id, payment_id: r.payment.id, status: r.payment.status,
      receipt_url: r.payment.receipt_url || null, total_cents: total,
      fee_cents: platformFeeCents(o.amount_cents), purpose: payPurpose, ...fin,
    });
  }

  // ---- creator subscribe (30 days, one-time charge) ----
  if (purpose === "subscribe") {
    if (!me) return json({ ok: false, error: "Create your account first." }, 400);
    const sellerId = Number(b.seller_id || 0);
    const seller = sellerId ? await db.prepare("SELECT * FROM profiles WHERE id = ? LIMIT 1").bind(sellerId).first() : null;
    if (!seller) return json({ ok: false, error: "That creator is gone." }, 404);
    if (seller.id === me.id) return json({ ok: false, error: "You can't subscribe to yourself." }, 400);
    const feeDollars = parseTheme(seller.profile_theme).subscribe_fee;
    if (!feeDollars) return json({ ok: false, error: "That creator hasn't set a subscribe price." }, 400);
    const amount = feeDollars * 100;
    await ensureSquareTables(db);
    const now = nowMs();
    const ins = await db.prepare(
      "INSERT INTO square_orders (purpose, status, buyer_id, seller_id, items_json, subtotal_cents, total_cents, fee_cents, created_at, updated_at) VALUES ('subscribe','pending_payment',?,?,?,?,?,?,?,?)",
    ).bind(me.id, seller.id, JSON.stringify([{ subscribe_to: seller.username }]), amount, amount, platformFeeCents(amount), now, now).run();
    const sqOrderId = ins.meta.last_row_id;
    const r = await createSquarePayment(env, {
      sourceId: b.sourceId, amountCents: amount, idempotencyKey: idem,
      purpose: "subscribe", referenceId: "rcr-shop-" + sqOrderId, sellerId: seller.id,
      note: "Subscribe to @" + seller.username + " (30 days)",
      buyerEmail: clean(me.contact_email, 120) || undefined,
    });
    if (!r.ok) {
      await db.prepare("UPDATE square_orders SET status='failed', updated_at=? WHERE id=?").bind(nowMs(), sqOrderId).run();
      return json({ ok: false, error: r.error }, 402);
    }
    if (squareIsSandbox(env)) {
      await db.prepare("UPDATE square_orders SET status='sandbox_test', square_payment_id=?, updated_at=? WHERE id=?").bind(r.payment.id, nowMs(), sqOrderId).run();
      return json({ ok: true, sandbox: true, purpose: "subscribe", payment_id: r.payment.id,
        message: "Square SANDBOX test payment — no real money moved and no subscription started." });
    }
    const expires = now + 30 * 24 * 60 * 60 * 1000;
    await db.prepare("UPDATE square_orders SET status='paid', square_payment_id=?, receipt_url=?, updated_at=? WHERE id=?")
      .bind(r.payment.id, r.payment.receipt_url || null, nowMs(), sqOrderId).run();
    await db.prepare(
      "INSERT INTO creator_subscriptions (buyer_id, seller_id, amount_cents, square_payment_id, starts_at, expires_at, created_at) VALUES (?,?,?,?,?,?,?)",
    ).bind(me.id, seller.id, amount, r.payment.id, now, expires, now).run();
    const credit = await creditSeller(db, { sellerId: seller.id, grossCents: amount, source: "square", reference: "square-" + r.payment.id });
    return json({
      ok: true, purpose: "subscribe", payment_id: r.payment.id, receipt_url: r.payment.receipt_url || null,
      amount_cents: amount, fee_cents: platformFeeCents(amount), seller_gets_cents: credit.net_cents,
      expires_at: expires,
    });
  }

  // ---- catalogue cart ----
  const q = await recomputeCart(db, env, b.items, b.coupon);
  if (!q.ok) return json({ ok: false, error: q.error }, 400);
  if (q.coupon && me && await couponAlreadyUsed(db, me.id, q.coupon)) {
    return json({ ok: false, error: q.coupon + " was already used on this account — once per account.", coupon_used: true }, 400);
  }
  const buyer = (b.buyer && typeof b.buyer === "object") ? b.buyer : {};
  const buyerName = clean(buyer.name || b.buyerName, 120);
  const buyerEmail = clean(buyer.email || b.buyerEmail, 120);
  if (buyerEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(buyerEmail)) {
    return json({ ok: false, error: "That email doesn't look right — nothing was charged." }, 400);
  }
  const address = {
    line1: clean(buyer.address1, 160), line2: clean(buyer.address2, 160),
    city: clean(buyer.city, 80), state: clean(buyer.state, 40),
    postal: clean(buyer.postal, 20), country: clean(buyer.country, 40) || "US",
  };
  await ensureSquareTables(db);
  const now = nowMs();
  const ins = await db.prepare(
    `INSERT INTO square_orders (purpose, status, buyer_id, buyer_name, buyer_email, shipping_address,
       items_json, subtotal_cents, discount_cents, shipping_cents, shipping_tbd, tax_cents, total_cents,
       coupon, note, created_at, updated_at)
     VALUES ('catalogue','pending_payment',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).bind(me ? me.id : null, buyerName, buyerEmail, JSON.stringify(address), JSON.stringify(q.lines),
    q.subtotal_cents, q.discount_cents, q.shipping_cents, q.shipping_tbd ? 1 : 0, q.tax_cents,
    q.total_cents, q.coupon, clean(b.note, 200), now, now).run();
  const sqOrderId = ins.meta.last_row_id;
  const r = await createSquarePayment(env, {
    sourceId: b.sourceId, amountCents: q.total_cents, idempotencyKey: idem,
    purpose: "catalogue", referenceId: "rcr-shop-" + sqOrderId,
    note: q.lines.map((l) => l.id + " x" + l.qty).join(", ") + (q.coupon ? " coupon " + q.coupon : ""),
    buyerEmail: buyerEmail || undefined,
  });
  if (!r.ok) {
    await db.prepare("UPDATE square_orders SET status='failed', updated_at=? WHERE id=?").bind(nowMs(), sqOrderId).run();
    return json({ ok: false, error: r.error, order_id: sqOrderId, quote: q }, 402);
  }
  if (squareIsSandbox(env)) {
    await db.prepare("UPDATE square_orders SET status='sandbox_test', square_payment_id=?, updated_at=? WHERE id=?")
      .bind(r.payment.id, nowMs(), sqOrderId).run();
    return json({ ok: true, sandbox: true, purpose: "catalogue", order_id: sqOrderId, payment_id: r.payment.id, quote: q,
      message: "Square SANDBOX test payment — no real money moved, nothing will ship, and no download was sent. This was only a checkout test." });
  }
  await db.prepare("UPDATE square_orders SET status='paid', square_payment_id=?, receipt_url=?, updated_at=? WHERE id=?")
    .bind(r.payment.id, r.payment.receipt_url || null, nowMs(), sqOrderId).run();
  for (const l of q.lines) {
    await decrementStock(db, l.id, l.qty, "square", "square-" + r.payment.id + "-" + l.id);
  }
  await redeemCoupon(db, me ? me.id : null, q.coupon);
  // Instant digital delivery, same as PayPal IPN path.
  if (buyerEmail && env.ALBUM_DOWNLOAD_SECRET) {
    for (const l of q.lines) {
      if (/^(album|single)-/.test(l.id)) {
        try {
          const url = await albumDownloadUrl(env, l.id, buyerEmail, new URL(request.url).origin);
          await sendMail(env, {
            to: buyerEmail,
            subject: "Your A Steady Heart download — Rare Candy Reserve",
            text: "Thank you for buying direct from Rare Candy Reserve — the money goes to Chris, not a distributor.\n\nYour instant download (link works for 7 days):\n" + url + "\n\nLink expired or file not ready yet? Just reply to this email and Chris will send it right over. — Rare Candy Reserve / Vita Nova Records",
          });
        } catch { /* mail hiccup never un-pays an order */ }
      }
    }
  }
  return json({
    ok: true, purpose: "catalogue", order_id: sqOrderId, payment_id: r.payment.id,
    status: r.payment.status, receipt_url: r.payment.receipt_url || null, quote: q,
    shipping_tbd: q.shipping_tbd,
    message: q.shipping_tbd
      ? "Paid! Shipping for part of this order is by location — Chris will confirm it with you before it ships."
      : "Paid! Thank you — Chris will ship your order.",
  });
}

export async function onRequestGet({ env }) {
  return json({ ok: true, ...squarePaymentRequired(env, { amountCents: 0, purpose: "catalogue" }), payment_required: false });
}
