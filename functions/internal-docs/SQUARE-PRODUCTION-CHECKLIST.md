# Square production switch — checklist (staged Dec 13, 2026, NOT live)

Chris's rules baked in: **Square only** for cards (PayPal + Cash App
stay), **no ID-triggering changes**, nothing pushes without his tap.
This list contains **no identity-verification steps** — if Square ever
asks for ID during any step, STOP and ask Chris; do not submit anything.

## Already built (this staging)
- Server-side price recompute (`_square.js` + `_catalogue.js` snapshot
  + D1 editor overrides) — client totals are never trusted.
- Catalogue checkout: quote → Square card token → charge → order
  recorded (`square_orders`) → stock decremented → coupon redeemed.
- Marketplace / menu pay-to-unlock / auto-sale / accepted-offer /
  subscribe all charge through `createSquarePayment` with purpose
  metadata; 6% fee kept, seller net credited to `seller_balances`,
  manual payouts recorded in `payouts`.
- Webhook `/api/square-webhook` verifies Square's HMAC signature and
  finalizes paid orders idempotently. No signature key = refuses all.
- Old card-processor routes answer 410 with plain words (no broken
  routes); legacy `payment_method:"stripe"` is read as Square.

## Sandbox test (do this first, no real money)
1. In the Square developer dashboard, open/create the "Rare Candy
   Reserve" app. Copy the **sandbox** application id, sandbox access
   token, and a sandbox location id. (Creating a developer app does
   not ask for ID; stop if it ever does.)
2. Cloudflare Pages → Settings → Environment variables (Preview):
   `SQUARE_ACCESS_TOKEN` (secret), `SQUARE_APPLICATION_ID`,
   `SQUARE_LOCATION_ID`, `SQUARE_ENV=sandbox`.
3. Push only on Chris's tap. Open shop, add an item, card form shows
   the server-quoted total. Test card `4111 1111 1111 1111`, any
   future expiry/CVV/ZIP → "Paid", order row in `square_orders`,
   stock decremented. Tamper test: edit the client total in devtools
   — the charge must still be the server quote.
4. Webhook (sandbox): register `https://<preview-host>/api/square-webhook`
   for `payment.updated`; put its signature key in
   `SQUARE_WEBHOOK_SIGNATURE_KEY` and the exact URL in
   `SQUARE_WEBHOOK_URL`. Re-send a test event; order finalizes once.
5. Run `square-ledger-migration.sql` on the preview D1 (optional —
   tables also lazy-create; the `orders.square_payment_id` column
   only comes from the migration).

## Production switch (Chris's tap, his keys)
1. Same app → production credentials: production access token +
   application id + the Rare Candy Reserve location id.
2. Cloudflare Pages → Environment variables (Production): set the
   three values + `SQUARE_ENV=production`. Optionally
   `SQUARE_TAX_RATE_BPS` (e.g. `700` = 7%) **only if Chris confirms
   the rate** — unset means no tax line is charged.
3. Register the production webhook
   `https://rarecandyreserve.org/api/square-webhook`
   (`payment.updated`), set `SQUARE_WEBHOOK_SIGNATURE_KEY` +
   `SQUARE_WEBHOOK_URL` to match exactly.
4. Run the ledger migration on production D1.
5. One real $1-ish self-test purchase, confirm: Square dashboard
   payment, `square_orders` paid row, stock, receipt email/link,
   seller ledger credit on a marketplace test sale. Refund it from
   the Square dashboard if Chris wants.
6. Delete any old card-processor env vars from Cloudflare and
   unregister its webhook — the site no longer reads them.

## Honest limits (not built / manual by design)
- **No automatic seller payouts.** Square collects into Chris's
  account; seller balances are a ledger and Chris pays out manually
  to each seller's PayPal/Cash App/Venmo/Chime handle. No split API.
- **No saved cards / recurring billing.** Subscribe = one 30-day
  charge per purchase; offers can't charge a saved card later.
- **Shipping by location** items charge items (+known shipping) now;
  Chris confirms the rest with the buyer (`shipping_tbd` flag).
- **Tax** is a single optional env rate, not address-based tax.
- Community (Heart Rise) card-element UI still needs wiring to the
  `payment_required` payloads these APIs return — API side is ready.
- Catalogue snapshot `_catalogue.js` must be regenerated when
  hardcoded prices in `site.js` change (editor/D1 prices are live).
