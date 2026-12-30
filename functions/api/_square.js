// Square — the ONLY card processor (Chris, 2026-12-13: Square only,
// no other card processor, no ID-triggering changes). PayPal + Cash
// App stay as manual/alternate rails. Secrets ONLY via Cloudflare
// env: SQUARE_ACCESS_TOKEN (secret), SQUARE_APPLICATION_ID +
// SQUARE_LOCATION_ID (public identifiers), SQUARE_ENV =
// "sandbox" | "production", SQUARE_WEBHOOK_SIGNATURE_KEY (secret,
// webhook only), SQUARE_WEBHOOK_URL (exact registered URL — the
// signature is computed over it), SQUARE_TAX_RATE_BPS (optional,
// e.g. 700 = 7.00%; unset = no tax line, never invented here).
// No keys in code. Sandbox is the default until Chris flips
// SQUARE_ENV himself (see SQUARE-PRODUCTION-CHECKLIST.md).
//
// Money model: Square collects the FULL amount into Chris's Square
// account. No split/payout API is used — the 6% platform fee is
// kept by the house and the seller's 94% (item price) + shipping is
// credited to seller_balances; Chris pays sellers manually and the
// payouts table records each manual payout. Nothing here creates
// seller bank accounts or triggers identity verification.
import { PLATFORM_FEE_PERCENT, nowMs } from "./_lib.js";
import { CATALOGUE } from "./_catalogue.js";

export const SQUARE_PURPOSES = ["catalogue", "marketplace", "menu", "pay_to_unlock", "subscribe", "auto_sale", "offer", "order"];
// Coupon rule (Chris, 2026-12-18): the 8% is a CAP, not a cutoff —
// it applies to the first $200.00 of the subtotal only, so the max
// discount is $16.00 and big orders still get it without eating
// too much profit.
export const COUPONS = { MERRYCHRISTMAS67: { pct: 8, cap_cents: 20000, expires_at_ms: 1799211600000 } }; // expires end of Jan 5, 2027 America/New_York (Chris, Dec 29)

export function squareConfigured(env) {
  return Boolean(env && env.SQUARE_ACCESS_TOKEN && env.SQUARE_APPLICATION_ID && env.SQUARE_LOCATION_ID);
}
export function squareIsSandbox(env) {
  return String(env?.SQUARE_ENV || "sandbox") !== "production";
}
export function squarePublicConfig(env) {
  return {
    square_enabled: squareConfigured(env),
    square_application_id: env?.SQUARE_APPLICATION_ID || null,
    square_location_id: env?.SQUARE_LOCATION_ID || null,
    square_env: squareIsSandbox(env) ? "sandbox" : "production",
    checkout_enabled: squareConfigured(env),
    connect_enabled: false,
    payment_methods: ["square", "paypal", "cashapp"],
  };
}
// 6% on the ITEM PRICE ONLY — never on shipping or tax.
export function platformFeeCents(amountCents) {
  return Math.round((Number(amountCents) || 0) * (PLATFORM_FEE_PERCENT / 100));
}

// Shared payment helper for every purpose: catalogue cart, marketplace
// buy, menu / pay-to-unlock, subscribe, auto-sale, accepted offer.
// purpose + reference ride in Square reference_id/note so the webhook
// can reconcile without trusting the browser.
export async function createSquarePayment(env, opts) {
  const { sourceId, amountCents, idempotencyKey, note, buyerEmail } = opts || {};
  const purpose = SQUARE_PURPOSES.includes(opts?.purpose) ? opts.purpose : "order";
  const referenceId = String(opts?.referenceId || "").slice(0, 40) || null;
  if (!squareConfigured(env)) return { ok: false, error: "Square checkout isn't switched on yet — nothing was charged. PayPal and Cash App still work." };
  const amount = Math.round(Number(amountCents) || 0);
  if (!sourceId || amount < 100 || amount > 10000000) return { ok: false, error: "Invalid payment amount — nothing was charged." };
  const base = squareIsSandbox(env) ? "https://connect.squareupsandbox.com" : "https://connect.squareup.com";
  let res;
  try {
    res = await fetch(base + "/v2/payments", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + env.SQUARE_ACCESS_TOKEN,
        "Content-Type": "application/json",
        "Square-Version": "2025-01-23",
      },
      body: JSON.stringify({
        source_id: sourceId,
        idempotency_key: String(idempotencyKey || crypto.randomUUID()).slice(0, 45),
        amount_money: { amount, currency: "USD" },
        location_id: env.SQUARE_LOCATION_ID,
        autocomplete: true,
        ...(referenceId ? { reference_id: referenceId } : {}),
        note: ("RCR " + purpose + (opts?.sellerId ? " seller:" + opts.sellerId : "") + " — " + (note || "Rare Candy Reserve order")).slice(0, 500),
        ...(buyerEmail ? { buyer_email_address: buyerEmail } : {}),
      }),
      signal: AbortSignal.timeout(15000),
    });
  } catch { return { ok: false, error: "Couldn't reach Square — nothing was charged." }; }
  let data = null; try { data = await res.json(); } catch { /* non-JSON */ }
  if (!res.ok) {
    const msg = data?.errors?.[0]?.detail || data?.errors?.[0]?.code || ("Square error " + res.status);
    return { ok: false, error: msg };
  }
  return { ok: true, payment: data.payment, purpose, reference_id: referenceId };
}
export const squareCreatePayment = createSquarePayment;

// Ledger tables (also square-ledger-migration.sql). Lazy-created so a
// missing manual migration never breaks checkout.
export async function ensureSquareTables(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS square_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    purpose TEXT NOT NULL DEFAULT 'catalogue',
    status TEXT NOT NULL DEFAULT 'pending_payment',
    buyer_id INTEGER, seller_id INTEGER,
    buyer_name TEXT NOT NULL DEFAULT '', buyer_email TEXT NOT NULL DEFAULT '',
    shipping_address TEXT NOT NULL DEFAULT '',
    items_json TEXT NOT NULL DEFAULT '[]',
    subtotal_cents INTEGER NOT NULL DEFAULT 0,
    discount_cents INTEGER NOT NULL DEFAULT 0,
    shipping_cents INTEGER NOT NULL DEFAULT 0,
    shipping_tbd INTEGER NOT NULL DEFAULT 0,
    tax_cents INTEGER NOT NULL DEFAULT 0,
    total_cents INTEGER NOT NULL DEFAULT 0,
    fee_cents INTEGER NOT NULL DEFAULT 0,
    coupon TEXT, note TEXT NOT NULL DEFAULT '',
    square_payment_id TEXT, receipt_url TEXT,
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS seller_balances (
    seller_id INTEGER PRIMARY KEY,
    balance_cents INTEGER NOT NULL DEFAULT 0,
    lifetime_earned_cents INTEGER NOT NULL DEFAULT 0,
    lifetime_paid_cents INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL)`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS seller_ledger_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    seller_id INTEGER NOT NULL, kind TEXT NOT NULL,
    gross_cents INTEGER NOT NULL DEFAULT 0,
    fee_cents INTEGER NOT NULL DEFAULT 0,
    net_cents INTEGER NOT NULL DEFAULT 0,
    source TEXT NOT NULL, reference TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    UNIQUE(source, reference, seller_id))`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS payouts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    seller_id INTEGER NOT NULL, amount_cents INTEGER NOT NULL,
    method TEXT NOT NULL DEFAULT '', handle TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending',
    note TEXT NOT NULL DEFAULT '', created_by INTEGER,
    created_at INTEGER NOT NULL, paid_at INTEGER)`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS creator_subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    buyer_id INTEGER NOT NULL, seller_id INTEGER NOT NULL,
    amount_cents INTEGER NOT NULL, square_payment_id TEXT,
    starts_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL)`).run();
}

// Credit seller net (item - 6% + shipping) exactly once per reference.
export async function creditSeller(db, { sellerId, grossCents, shippingCents = 0, source, reference }) {
  const seller = Number(sellerId) || 0;
  if (!seller || !reference) return { credited: false, reason: "house sale — no seller ledger" };
  await ensureSquareTables(db);
  const gross = Math.max(0, Math.round(Number(grossCents) || 0));
  const fee = platformFeeCents(gross);
  const net = gross - fee + Math.max(0, Math.round(Number(shippingCents) || 0));
  const ins = await db.prepare(
    "INSERT OR IGNORE INTO seller_ledger_entries (seller_id, kind, gross_cents, fee_cents, net_cents, source, reference, created_at) VALUES (?, 'sale_credit', ?, ?, ?, ?, ?, ?)",
  ).bind(seller, gross, fee, net, String(source || "square"), String(reference), nowMs()).run();
  if (!ins.meta || ins.meta.changes === 0) return { credited: false, already: true, net_cents: net, fee_cents: fee };
  await db.prepare(
    `INSERT INTO seller_balances (seller_id, balance_cents, lifetime_earned_cents, lifetime_paid_cents, updated_at)
     VALUES (?, ?, ?, 0, ?)
     ON CONFLICT(seller_id) DO UPDATE SET balance_cents = balance_cents + excluded.balance_cents,
       lifetime_earned_cents = lifetime_earned_cents + excluded.lifetime_earned_cents,
       updated_at = excluded.updated_at`,
  ).bind(seller, net, net, nowMs()).run();
  return { credited: true, net_cents: net, fee_cents: fee };
}

// Server-side cart recompute: _catalogue.js snapshot + D1 editor
// overrides (override wins; editor-only listings exist only in D1).
// Variation by exact label; editor options by "Group: Label" deltas.
// Client prices/totals ignored entirely.
async function loadOverrides(db, ids) {
  const map = {};
  if (!db || !ids.length) return map;
  try {
    const ph = ids.map(() => "?").join(",");
    const { results } = await db.prepare(
      `SELECT id, name, price, options, shipping, out_of_stock FROM shop_listing_overrides WHERE id IN (${ph})`,
    ).bind(...ids).all();
    for (const r of results || []) map[r.id] = r;
  } catch { /* overrides table absent — snapshot prices stand */ }
  return map;
}

export async function recomputeCart(db, env, rawItems, couponCode) {
  const items = (Array.isArray(rawItems) ? rawItems : []).slice(0, 50)
    .map((i) => ({ id: String(i?.id || "").slice(0, 80), qty: Math.max(1, Math.min(99, parseInt(i?.qty, 10) || 1)), varLabel: i?.varLabel ? String(i.varLabel).slice(0, 200) : null }))
    .filter((i) => i.id);
  if (!items.length) return { ok: false, error: "Your cart is empty." };
  const overrides = await loadOverrides(db, [...new Set(items.map((i) => i.id))]);
  const lines = [];
  let subtotal = 0, shipping = 0, shippingTbd = false;
  for (const i of items) {
    const base = CATALOGUE[i.id] || null;
    const ov = overrides[i.id] || null;
    if (!base && !ov) return { ok: false, error: "One item in your cart is no longer for sale — remove it and try again." };
    if (ov && ov.out_of_stock === 1) return { ok: false, error: (ov.name || base?.name || i.id) + " just sold out — remove it and try again." };
    if (!ov && base?.out_of_stock) return { ok: false, error: base.name + " is sold out — remove it and try again." };
    if (base?.max_qty && i.qty > base.max_qty) return { ok: false, error: base.name + " is one-only — quantity capped at " + base.max_qty + "." };
    let unit = null;
    let ovOptions = null;
    try { ovOptions = ov?.options ? JSON.parse(ov.options) : null; } catch { ovOptions = null; }
    if (ovOptions && Array.isArray(ovOptions) && ovOptions.length) {
      unit = typeof ov.price === "number" ? Math.round(ov.price * 100) : (base ? base.price_cents : null);
      if (unit == null) return { ok: false, error: "That item has no price set yet — message Chris." };
      const picked = i.varLabel ? i.varLabel.split(" · ") : [];
      for (const g of ovOptions) {
        const want = picked.find((p) => p.startsWith(g.label + ": "));
        const opt = want ? (g.options || []).find((o) => g.label + ": " + o.label === want) : (g.options || [])[0];
        if (want && !opt) return { ok: false, error: "That option is no longer available — re-pick it and try again." };
        if (opt) unit += Math.round((Number(opt.price_delta) || 0) * 100);
      }
    } else if (i.varLabel && base?.variations && base.variations[i.varLabel] != null && !(ov && typeof ov.price === "number")) {
      unit = base.variations[i.varLabel];
    } else if (ov && typeof ov.price === "number") {
      unit = Math.round(ov.price * 100);
    } else if (base) {
      unit = base.price_cents;
    }
    if (unit == null || unit < 0) return { ok: false, error: "That item has no price set yet — message Chris." };
    let shipUnit = null;
    if (ov && ov.shipping != null && ov.shipping !== "" && isFinite(Number(ov.shipping))) shipUnit = Math.round(Number(ov.shipping) * 100);
    else if (base) shipUnit = base.shipping_cents;
    if (shipUnit == null) shippingTbd = true; else shipping += shipUnit * i.qty;
    subtotal += unit * i.qty;
    lines.push({ id: i.id, name: (ov?.name || base?.name || i.id), qty: i.qty, varLabel: i.varLabel, unit_cents: unit, shipping_cents: shipUnit });
  }
  let discount = 0, coupon = null;
  const code = String(couponCode || "").trim().toUpperCase();
  if (code) {
    const c = COUPONS[code];
    if (!c) return { ok: false, error: "That coupon code doesn't look right." };
    if (c.expires_at_ms && Date.now() >= c.expires_at_ms) return { ok: false, error: "That coupon code ended Jan 5." };
    discount = Math.round(Math.min(subtotal, c.cap_cents) * c.pct / 100);
    coupon = code;
  }
  const taxBps = Math.max(0, Math.min(2000, parseInt(env?.SQUARE_TAX_RATE_BPS, 10) || 0));
  const tax = taxBps ? Math.round((subtotal - discount) * taxBps / 10000) : 0;
  return {
    ok: true, lines, subtotal_cents: subtotal, discount_cents: discount,
    shipping_cents: shipping, shipping_tbd: shippingTbd, tax_cents: tax,
    tax_rate_bps: taxBps, total_cents: subtotal - discount + shipping + tax, coupon,
  };
}

// Square webhook: HMAC-SHA256(key, notification_url + raw_body),
// base64, header x-square-hmacsha256-signature. No key = refuse all.
export async function verifySquareWebhook(env, rawBody, signatureHeader, requestUrl) {
  const key = env?.SQUARE_WEBHOOK_SIGNATURE_KEY || "";
  if (!key) return { ok: false, reason: "webhook not configured" };
  if (!signatureHeader) return { ok: false, reason: "missing signature" };
  const url = env.SQUARE_WEBHOOK_URL || requestUrl;
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", cryptoKey, enc.encode(url + rawBody));
  const expected = btoa(String.fromCharCode(...new Uint8Array(sig)));
  const got = String(signatureHeader);
  let diff = expected.length ^ got.length;
  for (let i = 0; i < Math.max(expected.length, got.length); i++) {
    diff |= (expected.charCodeAt(i) || 0) ^ (got.charCodeAt(i) || 0);
  }
  return diff === 0 ? { ok: true } : { ok: false, reason: "bad signature" };
}

// Payload for a recorded-but-unpaid Square checkout: public config +
// server amount so the client card element can tokenize and POST the
// sourceId back. There is no hosted checkout URL in this flow.
export function squarePaymentRequired(env, { orderId, amountCents, shippingCents = 0, purpose }) {
  const fee = platformFeeCents(amountCents);
  return {
    payment_required: true,
    payment_method: "square",
    purpose: purpose || "order",
    order_id: orderId ?? null,
    amount_cents: amountCents,
    shipping_cents: shippingCents,
    total_cents: amountCents + shippingCents,
    fee_cents: fee,
    seller_gets_cents: amountCents - fee + shippingCents,
    square: squarePublicConfig(env),
    checkout_url: null,
    message: squareConfigured(env)
      ? "Order recorded — pay by card with Square to finish. Nothing is charged until you pay."
      : "Order recorded — card checkout (Square) isn't switched on yet, so nothing was charged. PayPal / Cash App still work; the order waits in My Orders.",
  };
}
