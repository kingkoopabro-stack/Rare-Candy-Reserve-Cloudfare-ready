// GET /api/paypal-config — serves the PayPal REST app's client ID to
// the shop pages so site.js can render the Smart Payment Buttons
// without the ID being hard-coded (and going stale) in a public JS
// file. A client ID is NOT a secret — it ships in every Smart
// Buttons SDK URL. The SECRET stays server-side only:
// paypal-capture.js reads env.PAYPAL_CLIENT_SECRET and never exposes
// it. Both values live in the Cloudflare Pages env (set Dec 29,
// 2026). Added Dec 30, 2026 by the full-coverage sweep: the buttons
// were inert because site.js's hard-coded ID was blank while the
// real ID sat unused in the env.
import { json } from "./_lib.js";

export async function onRequestGet({ env }) {
  return json({ ok: true, client_id: (env && env.PAYPAL_CLIENT_ID) || "" });
}
