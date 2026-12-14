// POST /api/offers/:id/respond — answer an offer. Actions:
//   accept — seller accepts a buyer's open offer, or buyer accepts a
//     seller's counter. Square era (no saved cards): a pending_payment
//     order is recorded and the buyer pays by Square card token,
//     PayPal, or Cash App from My Orders (6% fee, seller net ledger-
//     credited, manual payout). {sourceId} from the buyer charges
//     immediately. Listing marked sold only once money is captured.
//   decline — seller declines an offer, or buyer declines a counter.
//     Nothing is ever charged.
//   counter — seller only, on a buyer's open offer. Names a new price;
//     the buyer then accepts or declines the counter. The original
//     offer is replaced, not revived.
import { json, noDb, getDb, readJson, profileByDevice, nowMs, notifyBuyerSeller, notifyTeam, money, createContentSale, } from "../../_lib.js";
import { squareConfigured, createSquarePayment, squarePaymentRequired, platformFeeCents } from "../../_square.js";
import { finalizePaidOrder } from "../../_creator.js";

const OFFER_TTL_MS = 3 * 24 * 60 * 60 * 1000;

export async function onRequestPost({ env, request, params }) {
  const db = getDb(env);
  if (!db) return noDb();
  const a = await readJson(request);
  const fail = (error) => json({ ok: false, error, order_id: null, checkout_url: null });
  const me = await profileByDevice(db, String(a.device_id || ""));
  if (!me) return fail("Create your account first.");
  const id = Number(params.id);
  const action = String(a.action || "");
  let offer;
  try {
    offer = await db.prepare("SELECT * FROM listing_offers WHERE id = ? LIMIT 1").bind(id).first();
  } catch {
    return fail("Offers aren't switched on yet — the shop is still running a quick database update. Try again in a bit.");
  }
  if (!offer) return fail("That offer is gone.");
  const l = await db.prepare("SELECT * FROM listings WHERE id = ? LIMIT 1").bind(offer.listing_id).first();
  if (!l) return fail("That listing is gone.");
  if (offer.status !== "open") return fail("That offer is already " + offer.status + ".");
  if (offer.expires_at && offer.expires_at < nowMs()) {
    await db.prepare("UPDATE listing_offers SET status = 'expired', updated_at = ? WHERE id = ?").bind(nowMs(), id).run();
    return fail("That offer expired — offers last 3 days. Make a fresh one.");
  }
  const isCounter = !!offer.parent_offer_id;
  const now = nowMs();

  if (action === "counter") {
    if (isCounter) return fail("You can't counter a counter — accept it, decline it, or make a fresh offer.");
    if (offer.seller_id !== me.id) return fail("Only the seller counters an offer.");
    const amount = Math.round(Number(a.amount_cents) || 0);
    if (amount <= 0) return fail("Counter with an amount above $0.");
    if (amount >= l.price_cents) return fail("A counter at or above the listed price makes no sense — the buyer can just buy it.");
    if (amount === offer.amount_cents) return fail("That's the same as their offer — accept it instead.");
    await db.prepare("UPDATE listing_offers SET status = 'countered', updated_at = ? WHERE id = ?").bind(now, id).run();
    const r = await db.prepare(
      "INSERT INTO listing_offers (listing_id, buyer_id, seller_id, amount_cents, status, payment_method_id, message, parent_offer_id, created_at, updated_at, expires_at) VALUES (?, ?, ?, ?, 'open', ?, ?, ?, ?, ?, ?)",
    ).bind(offer.listing_id, offer.buyer_id, offer.seller_id, amount, offer.payment_method_id || "", "", id, now, now, now + OFFER_TTL_MS).run();
    const buyerProfile = await db.prepare("SELECT * FROM profiles WHERE id = ? LIMIT 1").bind(offer.buyer_id).first();
    await notifyBuyerSeller(db, buyerProfile, me, "offer",
      "🤝 @" + me.username + " countered your offer on \"" + l.title + "\" at " + money(amount) + " (you offered " + money(offer.amount_cents) + "). Accept or decline it from the listing — nothing is charged unless you accept.",
      "#/listing/" + l.id, "offer", r.meta.last_row_id);
    return json({ ok: true, error: null, offer_id: r.meta.last_row_id, action: "countered" });
  }

  if (action === "decline") {
    const allowed = isCounter ? offer.buyer_id === me.id : offer.seller_id === me.id;
    if (!allowed) return fail(isCounter ? "Only the buyer declines a counter." : "Only the seller declines an offer.");
    await db.prepare("UPDATE listing_offers SET status = 'declined', updated_at = ? WHERE id = ?").bind(now, id).run();
    const otherId = isCounter ? offer.seller_id : offer.buyer_id;
    const other = await db.prepare("SELECT * FROM profiles WHERE id = ? LIMIT 1").bind(otherId).first();
    await notifyBuyerSeller(db, other, me, "offer",
      (isCounter ? "🤝 @" + me.username + " declined your counter of " + money(offer.amount_cents) + " on \"" + l.title + "\"." : "🤝 @" + me.username + " declined your offer of " + money(offer.amount_cents) + " on \"" + l.title + "\".") + " Nothing was charged.",
      "#/listing/" + l.id, "offer", id);
    return json({ ok: true, error: null, action: "declined" });
  }

  if (action === "accept") {
    const allowed = isCounter ? offer.buyer_id === me.id : offer.seller_id === me.id;
    if (!allowed) return fail(isCounter ? "Only the buyer accepts a counter." : "Only the seller accepts an offer.");
    if (l.status !== "active") return fail("That item already sold.");
    const seller = await db.prepare("SELECT * FROM profiles WHERE id = ? LIMIT 1").bind(offer.seller_id).first();
    if (!seller) return fail("That seller is gone.");
    const buyer = await db.prepare("SELECT * FROM profiles WHERE id = ? LIMIT 1").bind(offer.buyer_id).first();
    const listingType = l.listing_type ?? "physical";
    const shipCents = listingType === "digital" ? 0 : Math.round(Number(l.shipping_cents) || 0);
    const amount = offer.amount_cents;
    let r2;
    try {
      r2 = await db.prepare(
        "INSERT INTO orders (listing_id, buyer_id, seller_id, item_title, amount_cents, shipping_cents, status, offer_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'pending_payment', ?, ?, ?)",
      ).bind(l.id, offer.buyer_id, offer.seller_id, l.title, amount, shipCents, id, now, now).run();
    } catch (e) {
      if (/no such column/i.test(String((e && e.message) || e))) {
        r2 = await db.prepare(
          "INSERT INTO orders (listing_id, buyer_id, seller_id, item_title, amount_cents, shipping_cents, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'pending_payment', ?, ?)",
        ).bind(l.id, offer.buyer_id, offer.seller_id, l.title, amount, shipCents, now, now).run();
      } else throw e;
    }
    const orderId2 = r2.meta.last_row_id;
    await db.prepare("UPDATE listing_offers SET status = 'accepted', updated_at = ? WHERE id = ?").bind(now, id).run();
    // Buyer accepting a counter may pay in the same call.
    if (a.sourceId && offer.buyer_id === me.id) {
      if (!squareConfigured(env)) return json({ ok: false, error: "Square checkout isn't switched on yet — nothing was charged. The order waits in My Orders.", order_id: orderId2, checkout_url: null }, 503);
      const pay = await createSquarePayment(env, {
        sourceId: a.sourceId, amountCents: amount + shipCents,
        idempotencyKey: String(a.idempotencyKey || crypto.randomUUID()).slice(0, 45),
        purpose: "offer", referenceId: "rcr-order-" + orderId2, sellerId: offer.seller_id, note: l.title + " (accepted offer)",
      });
      if (!pay.ok) return json({ ok: false, error: pay.error, order_id: orderId2, checkout_url: null }, 402);
      const o = await db.prepare("SELECT * FROM orders WHERE id = ? LIMIT 1").bind(orderId2).first();
      await finalizePaidOrder(db, o, { payment_id: pay.payment.id }, request.headers.get("cf-connecting-ip") || "", me);
      return json({ ok: true, error: null, order_id: orderId2, checkout_url: null, action: "accepted", charged: true, paid: true, payment_id: pay.payment.id, fee_cents: platformFeeCents(amount) });
    }
    await notifyBuyerSeller(db, buyer, me, "offer",
      "✅ Your offer of " + money(amount) + " for \"" + l.title + "\" was accepted! Pay by Square card, PayPal, or Cash App from My Orders to finish it — nothing is charged until you pay.",
      "#/orders", "offer", id);
    return json({ ok: true, error: null, checkout_url: null, action: "accepted", charged: false, ...squarePaymentRequired(env, { orderId: orderId2, amountCents: amount, shippingCents: shipCents, purpose: "offer" }) });
  }

  return fail("Pick accept, decline, or counter.");
}
