// POST /api/paypal-ipn — PayPal Instant Payment Notification.
// The shop's PayPal buttons are classic _xclick forms; they now carry
// item_number=<listing id>, quantity, custom=<json id:qty map for cart
// orders>, and notify_url pointing here. PayPal POSTs here after a
// completed payment; we verify by posting the exact body back to
// PayPal with cmd=_notify-validate (only VERIFIED is trusted), check
// payment_status=Completed and the receiver is the shop's PayPal
// email, then decrement stock idempotently by txn_id.
//
// Setup Chris must do once (honest limit): nothing in PayPal's
// dashboard — notify_url rides on each button. But IPN must be
// enabled on the PayPal account (Settings → Notifications → Instant
// payment notifications → on). Until then PayPal sales need the
// editor's Mark sold tap, same as Cash App.
import { getDb } from "./_lib.js";
import { decrementStock } from "./_stock.js";

// Same business email the buttons pay (site.js PAYPAL_EMAIL, Chris
// 2026-11-10). Env var overrides if he ever changes accounts.
const DEFAULT_RECEIVER = "7acrewoodnursery@gmail.com";
const ID_RE = /^[a-z0-9-]{3,60}$/;

export async function onRequestPost({ env, request }) {
  const db = getDb(env);
  if (!db) return new Response("no db", { status: 200 });
  const raw = await request.text();
  // Verify with PayPal: post back verbatim + cmd=_notify-validate.
  let verdict = "";
  try {
    const r = await fetch("https://ipnpb.paypal.com/cgi-bin/webscr", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "cmd=_notify-validate&" + raw,
    });
    verdict = (await r.text()).trim();
  } catch { return new Response("verify failed", { status: 200 }); }
  if (verdict !== "VERIFIED") return new Response("invalid", { status: 200 });

  const p = new URLSearchParams(raw);
  if (p.get("payment_status") !== "Completed") return new Response("not completed", { status: 200 });
  const receiver = String(env.PAYPAL_RECEIVER_EMAIL || DEFAULT_RECEIVER).toLowerCase();
  const got = String(p.get("receiver_email") || p.get("business") || "").toLowerCase();
  if (got !== receiver) return new Response("wrong receiver", { status: 200 });
  const txn = p.get("txn_id") || "";
  if (!txn) return new Response("no txn", { status: 200 });

  // Cart orders carry custom={"id":qty,...}; single buys carry
  // item_number + quantity.
  let items = {};
  try { items = JSON.parse(p.get("custom") || "{}") || {}; } catch { items = {}; }
  if (!Object.keys(items).length) {
    const id = String(p.get("item_number") || "").toLowerCase();
    if (ID_RE.test(id)) items[id] = parseInt(p.get("quantity") || "1", 10) || 1;
  }
  for (const [id, qty] of Object.entries(items)) {
    if (ID_RE.test(id)) await decrementStock(db, id, qty, "paypal", "paypal-" + txn + "-" + id);
  }
  return new Response("ok", { status: 200 });
}
