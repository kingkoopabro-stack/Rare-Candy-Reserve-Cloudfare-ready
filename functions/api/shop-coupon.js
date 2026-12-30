// POST /api/shop-coupon — coupon once-per-account ledger.
// {action:"check"|"redeem", device_id, code}
// MERRYCHRISTMAS67: 8% off the first $200 of the cart (max $16.00;
// amount math is client-side at PayPal/Cash App checkout and
// server-side at Square checkout; this ledger enforces once per account).
// Guests (no profile) get ok:true, guest:true — client device flag applies.
import { json, noDb, getDb, readJson, profileByDevice, nowMs } from "./_lib.js";

const CODES = { MERRYCHRISTMAS67: { pct: 8, cap_cents: 20000, expires_at_ms: 1799211600000 } }; // expires end of Jan 5, 2027 America/New_York (Chris, Dec 29)

async function ensure(db) {
  await db.prepare(
    "CREATE TABLE IF NOT EXISTS coupon_redemptions (code TEXT NOT NULL, profile_id INTEGER NOT NULL, redeemed_at INTEGER NOT NULL, PRIMARY KEY (code, profile_id))",
  ).run();
}

export async function onRequestPost({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const a = await readJson(request);
  const code = String(a.code || "").trim().toUpperCase();
  if (!CODES[code]) return json({ ok: false, error: "Unknown coupon." });
  if (CODES[code].expires_at_ms && Date.now() >= CODES[code].expires_at_ms) return json({ ok: false, expired: true, error: "That coupon code ended Jan 5." });
  const me = a.device_id ? await profileByDevice(db, String(a.device_id)) : null;
  if (!me) return json({ ok: true, guest: true, used: false, ...CODES[code] });
  await ensure(db);
  const row = await db.prepare(
    "SELECT redeemed_at FROM coupon_redemptions WHERE code = ? AND profile_id = ?",
  ).bind(code, me.id).first();
  if (a.action === "redeem") {
    if (row) return json({ ok: false, used: true, error: "Already used on this account." });
    await db.prepare(
      "INSERT INTO coupon_redemptions (code, profile_id, redeemed_at) VALUES (?, ?, ?)",
    ).bind(code, me.id, nowMs()).run();
    return json({ ok: true, redeemed: true });
  }
  return json({ ok: !row, used: !!row, ...CODES[code] });
}
