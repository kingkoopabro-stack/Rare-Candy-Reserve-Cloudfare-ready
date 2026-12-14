// POST /api/listings/:id/buy — start a Flea Market purchase (Square
// era). Buyer taps Buy -> pending_payment order at the DB price ->
// payment_required payload; the client tokenizes a card and POSTs
// /api/square-pay {purpose:"auto_sale", order_id}. Square collects
// the full amount, 6% is kept, seller net is ledger-credited and
// paid out manually. NOTHING is charged here and the listing is NOT
// marked sold until payment finalizes. No bank linking / ID step.
// {sourceId} in this call charges immediately instead.
import { json, noDb, getDb, readJson, profileByDevice, nowMs, imageUrl } from "../../_lib.js";
import { squareConfigured, createSquarePayment, squarePaymentRequired, platformFeeCents } from "../../_square.js";
import { finalizePaidOrder } from "../../_creator.js";

export async function onRequestPost({ env, request, params }) {
  const db = getDb(env);
  if (!db) return noDb();
  const a = await readJson(request);
  const fail = (error) => json({ ok: false, error, order_id: null, checkout_url: null });
  const me = await profileByDevice(db, String(a.device_id || ""));
  if (!me) return fail("Create your profile first to buy — orders live on your profile.");
  const id = Number(params.id);
  const l = await db.prepare("SELECT * FROM listings WHERE id = ? LIMIT 1").bind(id).first();
  if (!l) return fail("That listing is gone.");
  if (l.status !== "active") return fail("That item already sold.");
  if (l.profile_id === me.id) return fail("You can't buy your own listing.");
  // Creator menu / packages (2026-11-21, §12.8 build-time check): the
  // list/single GETs already gate private listings, but the buy
  // endpoint never did — anyone who guessed the id could pay for a
  // private sale meant for someone else. Only the designated buyer
  // can buy a private listing (the operator included: they review
  // sales, they don't take them).
  if (l.is_private === 1 && l.private_buyer_id !== me.id) {
    return fail("That private sale was set up for someone else — only the buyer it was set up for can pay for it.");
  }
  if (l.kind === "trade") return fail("Trade listings aren't bought — leave a comment on the listing to offer your trade.");
  let amount = l.price_cents;
  if (l.kind === "flea") {
    const { results } = await db.prepare("SELECT profile_id, amount_cents FROM bids WHERE listing_id = ?").bind(id).all();
    const lb = results || [];
    const top = lb.length ? Math.max(...lb.map((b) => b.amount_cents)) : null;
    if (top == null || !lb.some((b) => b.profile_id === me.id && b.amount_cents === top)) {
      return fail("Only the high bidder can complete a flea-market purchase.");
    }
    amount = top;
  }
  const seller = await db.prepare("SELECT id, username, payout_method, payout_handle FROM profiles WHERE id = ? LIMIT 1").bind(l.profile_id).first();
  if (!seller) return fail("That seller is gone.");
  const listingType = l.listing_type ?? "physical";
  const shipCents = listingType === "digital" ? 0 : Math.round(Number(l.shipping_cents) || 0);
  const now = nowMs();
  const isNoColumn = (e) => /no such column|no column named/i.test(String((e && e.message) || e));
  let r;
  try {
    r = await db.prepare(
      "INSERT INTO orders (listing_id, buyer_id, seller_id, item_title, amount_cents, shipping_cents, status, created_at, updated_at, package_id) VALUES (?, ?, ?, ?, ?, ?, 'pending_payment', ?, ?, ?)",
    ).bind(id, me.id, l.profile_id, l.title, amount, shipCents, now, now, l.package_id ?? null).run();
  } catch (e) {
    // Missing-column fallbacks, one tier at a time — the tax
    // migration (shipping_cents) and the creator-menu migration
    // (package_id) may each be un-run. The CS# log still recovers
    // the package from the listing row at confirm time, so dropping
    // the column here never loses the delivery.
    if (!isNoColumn(e)) throw e;
    try {
      r = await db.prepare(
        "INSERT INTO orders (listing_id, buyer_id, seller_id, item_title, amount_cents, shipping_cents, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'pending_payment', ?, ?)",
      ).bind(id, me.id, l.profile_id, l.title, amount, shipCents, now, now).run();
    } catch (e2) {
      if (!isNoColumn(e2)) throw e2;
      r = await db.prepare(
        "INSERT INTO orders (listing_id, buyer_id, seller_id, item_title, amount_cents, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'pending_payment', ?, ?)",
      ).bind(id, me.id, l.profile_id, l.title, amount, now, now).run();
    }
  }
  const orderId = r.meta.last_row_id;
  if (a.sourceId) {
    if (!squareConfigured(env)) return json({ ok: false, error: "Square checkout isn't switched on yet — nothing was charged.", order_id: orderId, checkout_url: null }, 503);
    const pay = await createSquarePayment(env, {
      sourceId: a.sourceId, amountCents: amount + shipCents,
      idempotencyKey: String(a.idempotencyKey || crypto.randomUUID()).slice(0, 45),
      purpose: "auto_sale", referenceId: "rcr-order-" + orderId, sellerId: l.profile_id, note: l.title,
    });
    if (!pay.ok) return json({ ok: false, error: pay.error, order_id: orderId, checkout_url: null }, 402);
    const o = await db.prepare("SELECT * FROM orders WHERE id = ? LIMIT 1").bind(orderId).first();
    await finalizePaidOrder(db, o, { payment_id: pay.payment.id }, request.headers.get("cf-connecting-ip") || "", me);
    return json({ ok: true, error: null, order_id: orderId, checkout_url: null, paid: true, payment_id: pay.payment.id, receipt_url: pay.payment.receipt_url || null, amount_cents: amount, shipping_cents: shipCents, fee_cents: platformFeeCents(amount) });
  }
  return json({ ok: true, error: null, checkout_url: null, ...squarePaymentRequired(env, { orderId, amountCents: amount, shippingCents: shipCents, purpose: "auto_sale" }) });
}
