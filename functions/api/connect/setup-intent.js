// POST /api/connect/setup-intent — RETIRED 2026-12-13. Cards are no
// longer saved for offers (no card-on-file). An accepted offer
// records a pending order and the buyer pays by Square card token
// (or PayPal / Cash App) from My Orders. 410, plain words.
import { json } from "../_lib.js";
export async function onRequestPost() {
  return json({
    ok: false, retired: true,
    error: "Saved cards are retired — nothing was charged. Make the offer without a card; if it's accepted, pay by Square, PayPal, or Cash App from My Orders.",
  }, 410);
}
