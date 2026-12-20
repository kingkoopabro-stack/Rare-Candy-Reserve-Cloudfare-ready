# HANDOFF — staging preview tasks (Dec 19, 2026, late)

- **Agent Role:** Slabb (main chat + after-conversation verification pass)
- **Branch:** `staging` @ `9485f04cbab7ca4e51980186bb89e40216a0bc15` (base; the
  changes below are in this staging tree, NOT pushed, production untouched)
- **Preview URL:** https://staging.rarecandyreserve.pages.dev —
  remote browser check **REMOTE_UNVERIFIED** (VM headless Chromium cannot
  tunnel HTTPS through the outbound proxy; tested — fails for example.com
  too, not pages.dev-specific). Local equivalent:
  `http://127.0.0.1:8788` serving this exact folder, `Cache-Control: no-store`.
- **Served directory:**
  `~/workspace/goals/rare-candy-reserve-website-publishing/hidden_files/staging-branch/`

## What was done (Chris's 4 tasks, staging only)

1. **Local preview + Playwright harness:** `tests/serve.mjs` (127.0.0.1:8788,
   no-store, benign `/api/*` stubs), `tests/playwright.config.mjs`
   (desktop 1440×900 + mobile 390×844), `tests/preview.spec.mjs`,
   `tests/package.json` (`@playwright/test` pinned 1.65.1 to match cached
   Chromium 1255). No build step added to the site.
2. **Steady Wave radio status:** `index.html` tune-in line starts with only
   "Currently off air" visible, "Live now" `hidden` + `aria-hidden="true"`;
   `assets/js/site.js` probes the stream (headers within 4.5s or it counts
   as off air) combined with admin `live_mode`, flipping exactly one state
   visible via `hidden` + ARIA. Cache bumped `site.js?v=swstatus1` (31 pages).
3. **Checkout labels aligned to Square · PayPal · Cash App** (checkout code
   untouched): top-bar chip on index/shop (was "Secure checkout by Square"),
   Holiday Sale banner, cart drawer, homepage + shop footers, and the same
   footer line on 26 other pages that still read only "PayPal · Cash App".
   `console.html` already read "Square (card) · PayPal · Cash App" — left.
   The `checkout-options.html` section heading "Secure checkout by Square"
   is about Square specifically — left.
4. **This handoff + verification below.**

## Files touched

- `index.html`, `shop.html` (chip, banner/footer, radio line)
- 26 other `*.html` (footer label only): about, admin-listings,
  businesses-we-support, card-generator, chart-prices, community, contact,
  create, dj-lite, filters, merch*, music, nerd, oracle, podcast, radio
- `assets/js/site.js` (radio probe + cart drawer label)
- 31 pages: `site.js?v=swstatus1` cache bump
- `tests/serve.mjs`, `tests/playwright.config.mjs`, `tests/preview.spec.mjs`,
  `tests/package.json`, `tests/screenshots/*.png` (+ `-stripped` copies)
- `HANDOFF.md` (this file)

## Contract changes

- None. No API, schema, or checkout behavior changed. Label text and the
  homepage radio status rendering only.

## Bot test results

- `pnpm install` in `tests/` timed out resolving `@playwright/test@1.65.1`
  and its approval expired — the pnpm suite itself has **not** run yet.
- The same assertions were run equivalently via the already-installed
  playwright package + cached Chromium against `http://127.0.0.1:8788`
  (script: `~/workspace/proactivity/staging-verify-dec19/verify.mjs`,
  output: `verify-output.txt` beside it): **30/30 checks passed** —
  desktop + mobile home/shop load, no-store header, chip/banner/footer/
  drawer labels, radio LIVE (mocked answering stream: only "Live now"
  visible, correct hidden/ARIA) and OFF AIR (mocked refused stream: only
  "Currently off air"), zero console errors, zero broken local assets.
- Two harness bugs found and fixed in `tests/preview.spec.mjs` so the pnpm
  run will pass when installed: `.v37-sub2` matched two hero lines
  (strict-mode violation — now pinned with `hasText: "Checkout is up"`),
  and the deliberately-aborted stream logs a Chromium console error that
  the watcher now ignores; a chip assertion was added.
- Screenshots: `tests/screenshots/{home,radio-live,radio-offair,shop}-{desktop,mobile}.png`
  (metadata stripped, verified read-back NONE; `-stripped` copies beside).

## Open bugs / unverified

- Remote preview browser check: **REMOTE_UNVERIFIED** (proxy, above).
- pnpm `@playwright/test` suite not yet run (install blocked, above) —
  equivalent checks passed, but do not claim the pnpm run happened.
- Nothing here is pushed to the staging branch on GitHub yet, and nothing
  is merged to production. Both wait for Chris's tap.

## Next action

- Chris: tap to retry `pnpm install` in `tests/` (or accept the equivalent
  30/30), then tap to push this staging tree to the `staging` branch for
  the Cloudflare preview + gate check. Production stays untouched until
  a separate tap.
