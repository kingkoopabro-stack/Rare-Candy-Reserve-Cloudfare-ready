// POST /api/paypal-ipn — PayPal Instant Payment Notification.
// The shop's PayPal buttons are classic _xclick forms; they now carry
// item_number=<listing id>, quantity, custom=<json id:qty map for cart
// orders, or {"ref": token} for big carts>, and notify_url pointing here. PayPal POSTs here after a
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
import { getPendingOrder } from "./_pending-orders.js";
import { sendMail } from "./_mail.js";
import { albumDownloadUrl } from "./album-download.js";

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
  let parsed = {};
  try {
    parsed = JSON.parse(p.get("custom") || "{}") || {};
    // The cart form's older shape was the nested {items:{id:qty},
    // vars, coupon, note}; the current form sends the flat {id:qty}
    // map (see site.js renderCart). Read the items map out of
    // whichever shape arrived. (Bug fix, Dec 25, 2026: the flat-only
    // parse treated the key "items" as a listing id holding an object,
    // so cart orders would never have decremented stock once IPN is
    // switched on.)
    items = (parsed && typeof parsed === "object" && parsed.items && typeof parsed.items === "object")
      ? parsed.items : parsed;
  } catch { items = {}; parsed = {}; }
  // Big carts (E3 fix, Dec 30, 2026): PayPal caps `custom` at 255
  // chars, so when the flat map would overflow it, site.js registers
  // the full map with /api/shop-order before redirecting and
  // `custom` carries only {"ref": token}. Resolve that here. The
  // items check above saw the ref object itself (one non-listing
  // key), so only trust this branch when the ref resolves to a real
  // stored map. A lookup failure must never break the IPN — worst
  // case the order records no items, same as before this fix.
  if (parsed && typeof parsed === "object" && typeof parsed.ref === "string" &&
      /^[a-z0-9]{8,32}$/.test(parsed.ref) && !(parsed.items && typeof parsed.items === "object")) {
    // A ref payload is not an items map: clear it first so the token
    // can never be read as a listing called "ref" by the decrement
    // loop below if the lookup comes back empty.
    items = {};
    try {
      const stored = await getPendingOrder(db, parsed.ref);
      if (stored && typeof stored === "object" && Object.keys(stored).length) items = stored;
    } catch { /* pending-order lookup is best-effort */ }
  }
  if (!Object.keys(items).length) {
    const id = String(p.get("item_number") || "").toLowerCase();
    if (ID_RE.test(id)) items[id] = parseInt(p.get("quantity") || "1", 10) || 1;
  }
  for (const [id, qty] of Object.entries(items)) {
    if (ID_RE.test(id)) await decrementStock(db, id, qty, "paypal", "paypal-" + txn + "-" + id);
  }
  // Instant digital delivery (Chris 2026-12-09): album/single buys get
  // a signed 7-day download link emailed to the PayPal payer. Needs
  // env ALBUM_DOWNLOAD_SECRET + ZIP in R2 albums/<id>.zip (see
  // album-download.js). Cash App stays manual-confirm.
  const payer = String(p.get("payer_email") || "").trim();
  // Order alert (Dec 29, 2026): email Chris on every accepted payment
  // so a sale is never missed. Wrapped so a mail failure can never
  // break the IPN response — PayPal must still get its 200 "ok".
  try {
    const lines = [];
    for (let i = 1; ; i++) {
      const nm = p.get("item_name" + i);
      if (!nm) break;
      lines.push("- " + nm + " × " + (p.get("quantity" + i) || "1"));
    }
    if (!lines.length && p.get("item_name")) {
      lines.push("- " + p.get("item_name") + " × " + (p.get("quantity") || "1"));
    }
    if (!lines.length) {
      for (const [id, qty] of Object.entries(items)) lines.push("- " + id + " × " + qty);
    }
    if (!lines.length) lines.push("- (item details in the PayPal receipt)");
    const gross = p.get("mc_gross") || "";
    await sendMail(env, {
      to: "kingkoopabro@gmail.com",
      subject: "New RCR order — $" + gross,
      text: "A PayPal order just completed on Rare Candy Reserve.\n\nItems:\n" + lines.join("\n") + "\n\nGross: $" + gross + "\nPayer: " + (payer || "(unknown)") + "\nTransaction: " + txn + "\n",
    });
  } catch { /* order alert is best-effort only */ }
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
  return new Response("ok", { status: 200 });
}
