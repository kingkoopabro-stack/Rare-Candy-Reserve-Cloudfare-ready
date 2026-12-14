// POST /api/connect/onboard — RETIRED 2026-12-13 (Square only, no
// bank-linking / identity-verification flow). Sellers add a payout
// method + handle (PayPal / Cash App / Venmo / Chime) in their
// profile; sale money is collected by Square and Chris pays out
// manually from the seller ledger. 410 with plain words, no break.
import { json } from "../_lib.js";
export async function onRequestPost() {
  return json({
    ok: false, retired: true,
    error: "Bank linking is retired — no identity check needed. Add your payout method + handle in Edit Profile; card sales are collected by Square and paid out to you manually (6% platform fee).",
    payout_model: "square_collect_manual_payout",
  }, 410);
}
