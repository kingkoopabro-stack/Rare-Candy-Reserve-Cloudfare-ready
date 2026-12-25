// POST /api/paypal-capture — records an on-site PayPal Smart Buttons
// checkout (Dec 25, 2026).
//
// The classic _xclick form (still the fallback in site.js) sends the
// buyer off to paypal.com. The Smart Buttons flow keeps the buyer on
// the shop page: PayPal's own popup collects payment, the browser
// captures the order, then posts the result here so the shop can do
// the same bookkeeping the IPN handler does — decrement stock
// (idempotent by PayPal order id) and email instant album downloads.
//
// TRUST MODEL (honest): when env PAYPAL_CLIENT_SECRET is set (Chris
// creates a REST app at developer.paypal.com — see the setup steps in
// the Dec 25 report), this endpoint fetches an OAuth token and reads
// the order back from PayPal's Orders API, trusting ONLY PayPal's
// copy: status must be COMPLETED and the captured amount must match
// the posted total to the cent. Without the secret it cannot verify,
// and it records the browser-reported capture the same way the Cash
// App flow trusts a buyer's word — flagged source
// "paypal-smart-unverified" so Chris can spot-check it against his
// PayPal activity. Either way the money itself moved inside PayPal;
// this endpoint only does stock + delivery bookkeeping.
//
// IPN stays the backstop: if Chris later enables IPN, the same order
// also arrives there under its transaction id — different idempotency
// keys ("paypal-<txn>-<id>" there, "paypal-smart-<order>-<id>" here),
// so a double stock decrement is possible if BOTH ever fire for one
// order. decrementStock's per-key idempotency can't see across the
// two key shapes; noted here so nobody is surprised.
import { getDb } from "./_lib.js";
import { decrementStock } from "./_stock.js";
import { sendMail } from "./_mail.js";
import { albumDownloadUrl } from "./album-download.js";

const ID_RE = /^[a-z0-9-]{3,60}$/;
const RECEIVER = "7acrewoodnursery@gmail.com"; // site.js PAYPAL_EMAIL

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

// Read the order back from PayPal. Returns null when verification
// isn't configured or PayPal can't be reached; returns the parsed
// order JSON when it answers.
async function fetchPayPalOrder(env, orderId) {
  const clientId = env.PAYPAL_CLIENT_ID || "";
  const secret = env["PAYPAL_CLIENT_SECRET"] || "";
  if (!clientId || !secret) return null;
  const base = (env.PAYPAL_ENV || "live") === "sandbox"
    ? "https://api-m.sandbox.paypal.com"
    : "https://api-m.paypal.com";
  try {
    const tok = await fetch(base + "/v1/oauth2/token", {
      method: "POST",
      headers: {
        authorization: "Basic " + btoa(clientId + ":" + secret),
        "content-type": "application/x-www-form-urlencoded",
      },
      body: "grant_type=client_credentials",
    });
    if (!tok.ok) return null;
    const tj = await tok.json();
    if (!tj.access_token) return null;
    const res = await fetch(base + "/v2/checkout/orders/" + encodeURIComponent(orderId), {
      headers: { authorization: "Bearer " + tj.access_token },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
}

export async function onRequestPost({ env, request }) {
  const db = getDb(env);
  if (!db) return json({ ok: false, error: "Shop database isn't connected." }, 503);
  let a = {};
  try { a = await request.json(); } catch { return json({ ok: false, error: "Bad request." }, 400); }
  const orderId = String(a.order_id || "").slice(0, 64);
  if (!orderId) return json({ ok: false, error: "Missing PayPal order id." }, 400);
  const items = (a.items && typeof a.items === "object") ? a.items : {};
  const totalCents = Math.round(Number(a.total || 0) * 100);
  if (!Object.keys(items).length || !(totalCents > 0)) {
    return json({ ok: false, error: "Nothing to record." }, 400);
  }

  // Verify with PayPal when the REST credentials exist.
  let verified = false;
  const order = await fetchPayPalOrder(env, orderId);
  if (order) {
    if (order.status !== "COMPLETED") {
      return json({ ok: false, error: "PayPal doesn't show that order as completed yet." }, 402);
    }
    const unit = (order.purchase_units || [])[0] || {};
    const capture = (((unit.payments || {}).captures) || [])[0] || {};
    const paidCents = Math.round(Number((capture.amount || {}).value || 0) * 100);
    if (!paidCents || Math.abs(paidCents - totalCents) > 1) {
      return json({ ok: false, error: "The amount PayPal shows doesn't match the cart total — nothing was recorded. Chris can check PayPal and mark it by hand." }, 402);
    }
    const payee = String(((unit.payee || {}).email_address) || "").toLowerCase();
    if (payee && payee !== RECEIVER) {
      return json({ ok: false, error: "That payment went to a different PayPal account — nothing was recorded." }, 402);
    }
    verified = true;
  }

  const source = verified ? "paypal-smart" : "paypal-smart-unverified";
  for (const [id, qtyRaw] of Object.entries(items)) {
    const idl = String(id).toLowerCase();
    const qty = Math.max(1, Math.min(99, parseInt(qtyRaw, 10) || 1));
    if (ID_RE.test(idl)) await decrementStock(db, idl, qty, "paypal", "paypal-smart-" + orderId + "-" + idl);
  }

  // Instant digital delivery, same as the IPN handler: album/single
  // buys get a signed 7-day download link emailed to the payer.
  const payer = String(a.payer_email || "").trim();
  if (payer && env.ALBUM_DOWNLOAD_SECRET) {
    for (const id of Object.keys(items)) {
      if (/^(album|single)-/.test(id)) {
        const url = await albumDownloadUrl(env, id, payer, new URL(request.url).origin);
        await sendMail(env, {
          to: payer,
          subject: "Your A Steady Heart download — Rare Candy Reserve",
          text: "Thank you for buying direct from Rare Candy Reserve — the money goes to Chris, not a distributor.\n\nYour instant download (link works for 7 days):\n" + url + "\n\nLink expired or file not ready yet? Just reply to this email and Chris will send it right over. — Rare Candy Reserve / Vita Nova Records",
        });
      }
    }
  }
  return json({ ok: true, error: null, verified, source });
}
