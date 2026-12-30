# Square catalog + inventory sync — staged Dec 13, 2026, NOT live

Sandbox-first. No cron, no auto-sync on listing save, no Square
call without keys + env gates + an operator trigger. Account-side
steps (and what never to touch): `SQUARE-ACCOUNT-CHECKLIST.md` in
the heart-rise-editor folder. Payments are untouched — see
`SQUARE-PRODUCTION-CHECKLIST.md`.

## Pieces

- `functions/api/square-catalog-sync.js` — operator-only endpoint.
  - `GET ?device_id=` — gate status + mapped count (no secrets).
  - `POST {device_id, action:"plan"}` — dry-run plan with the exact
    Square payloads. **Dry-run is the default for every action**:
    no Square call, no D1 write. Live needs `dry_run:false` plus
    `confirm:"SYNC"` (push) / `confirm:"PULL"` (pull).
  - `action:"sync"` — push website listings to Square Catalog
    (`POST /v2/catalog/batch-upsert`), then absolute stock counts
    (`POST /v2/inventory/changes/batch-create`, `PHYSICAL_COUNT`,
    so re-runs can't double-decrement). `ids`, `limit` (default 25,
    max 200), `offset` scope the run.
  - `action:"pull-inventory"` — read `IN_STOCK` counts for mapped
    variations (`/v2/inventory/counts/batch-retrieve`) into
    `shop_stock`. The reconciliation button if a webhook is missed.
  - `action:"map" / "unmap"` — hand-map a listing to Square item /
    variation ids Chris already created in Square (local D1 only).
- `functions/api/square-inventory-webhook.js` — Square
  `inventory.count.updated` (POS sale, dashboard recount) updates
  `shop_stock`. Separate subscription/URL/signature key from the
  payment webhook so neither breaks the other. HMAC-SHA256 verified
  over `SQUARE_INVENTORY_WEBHOOK_URL + raw body`; no key = refuse
  all; `event_id` deduped in `square_sync_events`.
- D1 `square_catalog_map` — website listing id (+ variation label)
  <-> Square item/variation object ids, object versions (Square
  requires them to update), SKU `RCR-<listing-id>`, last synced
  price/qty. Lazy-created; `square-catalog-sync-migration.sql`
  (heart-rise-editor folder) makes it explicit.

## Source of truth

Same merge checkout prices from: `_catalogue.js` snapshot with D1
`shop_listing_overrides` winning (editor-only listings included),
quantity from `shop_stock`. Variation prices mirror `recomputeCart`
exactly (editor options → base price only, deltas warned not
synced; editor price → that price on every variation label).

## Env gates (all required for any live call)

| Var | Meaning |
|---|---|
| `SQUARE_CATALOG_SYNC_ENABLED=1` | master switch, default OFF |
| `SQUARE_ACCESS_TOKEN` / `SQUARE_APPLICATION_ID` / `SQUARE_LOCATION_ID` | existing Square keys (sandbox first) |
| `SQUARE_ENV=sandbox` | default; production also needs the next flag |
| `SQUARE_CATALOG_SYNC_ALLOW_PRODUCTION=1` | extra lock before touching the live catalog / applying production counts |
| `SQUARE_INVENTORY_WEBHOOK_SIGNATURE_KEY` + `SQUARE_INVENTORY_WEBHOOK_URL` | inventory webhook subscription |

With gates off the webhook still answers 200 `{ignored}` after
signature verification, so Square doesn't retry-storm during
sandbox testing — and no count is applied.

## Honest limits

- **Multi-variation listings don't sync quantity either way.**
  Website stock is one number per listing; Square stock is per
  variation. Pushing/pulling one number would corrupt the other
  side, so the plan warns and skips counts for those (items/prices
  still sync, `track_inventory:false`). Fix later = per-variation
  stock on the website, Chris's call.
- **Untracked listings** (no `shop_stock` row = unlimited) sync
  without inventory tracking until a quantity is set.
- **Editor option price deltas** aren't Square modifiers yet.
- **Photos, categories, taxes** aren't pushed — no invented tax
  rates, ever. Item name/description/price/SKU/stock only.
- A count whose `calculated_at` predates the last website stock
  change is ignored as stale, so our own push's webhook echo can't
  resurrect a just-sold item.
- Nothing here creates seller accounts or triggers identity
  verification. If Square ever asks for ID: stop, ask Chris.

## Bot test

`qa-square-catalog-sync-bot.mjs` (heart-rise-editor folder): mock
D1 (node:sqlite), mock Square fetch, signed mock webhook payloads —
34 checks: operator gate, dry-run default (zero calls/writes), every
live gate, sandbox push + mapping + versioned update, manual
map/unmap, pull, webhook HMAC/idempotency/location/state/stale
guards. No real Square calls.
