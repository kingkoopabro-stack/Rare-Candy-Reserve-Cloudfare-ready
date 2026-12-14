// Square catalog + inventory sync — SANDBOX-FIRST, env-gated,
// dry-run by default (2026-12-13). Nothing here runs on its own:
// no cron, no auto-sync on listing save, no Square call without
// keys + explicit gates + an operator trigger with a confirm word.
//
//   GET  /api/square-catalog-sync?device_id=…   operator: gate status
//   POST /api/square-catalog-sync               operator only:
//     {device_id, action:"plan"}                       dry-run plan
//     {device_id, action:"sync", dry_run:true}         same plan
//     {device_id, action:"sync", dry_run:false,
//      confirm:"SYNC", ids?, limit?, offset?}          push to Square
//     {device_id, action:"pull-inventory", dry_run?,
//      confirm:"PULL"}                                 Square counts -> D1
//     {device_id, action:"map", listing_id,
//      square_item_id, square_variation_id, variation_label?}
//     {device_id, action:"unmap", listing_id, variation_label?}
//
// Source of truth for what to push = the SAME merge checkout uses:
// _catalogue.js snapshot, with D1 shop_listing_overrides winning
// (editor-only listings included), quantity from shop_stock.
// Mapping website listing id <-> Square catalog object ids lives in
// D1 square_catalog_map (one row per listing+variation label);
// square_sync_events is the webhook idempotency ledger. Both tables
// lazy-create (also square-catalog-sync-migration.sql).
//
// GATES (all must pass before any non-dry-run Square call):
//   1. SQUARE_CATALOG_SYNC_ENABLED = "1"|"true"   (default OFF)
//   2. squareConfigured(env): SQUARE_ACCESS_TOKEN +
//      SQUARE_APPLICATION_ID + SQUARE_LOCATION_ID present
//   3. SQUARE_ENV sandbox (default), OR production only with the
//      extra SQUARE_CATALOG_SYNC_ALLOW_PRODUCTION=1
//   4. operator profile (isOperator) + confirm word in the request
// Dry-run needs only the operator: it makes NO Square call and
// writes NOTHING to D1 — it returns the exact payloads that a live
// sync would send. No identity-verification step exists anywhere in
// this flow; if Square ever asks for ID, stop and ask Chris.
import { json, noDb, getDb, readJson, profileByDevice, isOperator, nowMs } from "./_lib.js";
import { squareConfigured, squareIsSandbox } from "./_square.js";
import { CATALOGUE } from "./_catalogue.js";
import { setStock } from "./_stock.js";

const ID_RE = /^[a-z0-9-]{3,60}$/;
const SQUARE_ID_RE = /^[A-Za-z0-9_-]{6,64}$/;
const truthy = (v) => ["1", "true", "yes", "on"].includes(String(v || "").trim().toLowerCase());

export function catalogSyncGates(env) {
  const sandbox = squareIsSandbox(env);
  return {
    enabled: truthy(env?.SQUARE_CATALOG_SYNC_ENABLED),
    configured: squareConfigured(env),
    env: sandbox ? "sandbox" : "production",
    production_allowed: truthy(env?.SQUARE_CATALOG_SYNC_ALLOW_PRODUCTION),
    location_id: env?.SQUARE_LOCATION_ID || null,
    inventory_webhook_configured: Boolean(env?.SQUARE_INVENTORY_WEBHOOK_SIGNATURE_KEY || env?.SQUARE_WEBHOOK_SIGNATURE_KEY),
  };
}
// Returns null when a live call may proceed, else the plain reason.
export function liveBlockReason(env) {
  const g = catalogSyncGates(env);
  if (!g.enabled) return "Catalog sync is switched off (SQUARE_CATALOG_SYNC_ENABLED is not set) — dry-run only, nothing was sent to Square.";
  if (!g.configured) return "Square keys aren't set (access token / application id / location id) — nothing was sent to Square.";
  if (g.env === "production" && !g.production_allowed)
    return "SQUARE_ENV is production but SQUARE_CATALOG_SYNC_ALLOW_PRODUCTION is not set — refusing to touch the live Square catalog.";
  return null;
}
function squareBase(env) {
  return squareIsSandbox(env) ? "https://connect.squareupsandbox.com" : "https://connect.squareup.com";
}
async function squareFetch(env, path, body, fetchImpl) {
  const doFetch = fetchImpl || fetch;
  let res;
  try {
    res = await doFetch(squareBase(env) + path, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + env.SQUARE_ACCESS_TOKEN,
        "Content-Type": "application/json",
        "Square-Version": "2025-01-23",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
  } catch { return { ok: false, error: "Couldn't reach Square — nothing was changed there." }; }
  let data = null; try { data = await res.json(); } catch { /* non-JSON */ }
  if (!res.ok) return { ok: false, error: data?.errors?.[0]?.detail || data?.errors?.[0]?.code || ("Square error " + res.status), status: res.status };
  return { ok: true, data };
}

export async function ensureCatalogSyncTables(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS square_catalog_map (
    listing_id TEXT NOT NULL,
    variation_label TEXT NOT NULL DEFAULT '',
    square_item_id TEXT,
    square_variation_id TEXT,
    square_item_version INTEGER,
    square_variation_version INTEGER,
    sku TEXT NOT NULL DEFAULT '',
    last_synced_price_cents INTEGER,
    last_synced_qty INTEGER,
    last_count_at INTEGER,
    sync_status TEXT NOT NULL DEFAULT 'mapped',
    last_error TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
    PRIMARY KEY (listing_id, variation_label))`).run();
  await db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS idx_square_catalog_map_variation ON square_catalog_map (square_variation_id) WHERE square_variation_id IS NOT NULL").run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS square_sync_events (
    event_id TEXT PRIMARY KEY, type TEXT NOT NULL DEFAULT '',
    detail TEXT NOT NULL DEFAULT '', processed_at INTEGER NOT NULL)`).run();
}

// ---- source listings (catalogue snapshot + editor overrides) ------
const stripHtml = (s) => String(s || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

export async function loadSyncListings(db) {
  const overrides = {};
  try {
    const { results } = await db.prepare("SELECT * FROM shop_listing_overrides").all();
    for (const r of results || []) overrides[r.id] = r;
  } catch { /* editor table absent — snapshot only */ }
  const stock = {};
  try {
    const { results } = await db.prepare("SELECT id, qty, sold_out_at, updated_at FROM shop_stock").all();
    for (const r of results || []) stock[r.id] = r;
  } catch { /* untracked everything */ }

  const ids = [...new Set([...Object.keys(CATALOGUE), ...Object.keys(overrides)])].sort();
  return ids.map((id) => {
    const base = CATALOGUE[id] || null;
    const ov = overrides[id] || null;
    const warnings = [];
    let ovOptions = null;
    try { ovOptions = ov?.options ? JSON.parse(ov.options) : null; } catch { ovOptions = null; }
    const hasOptions = Array.isArray(ovOptions) && ovOptions.length > 0;
    const ovPrice = ov && typeof ov.price === "number" ? Math.round(ov.price * 100) : null;

    // Variation prices mirror recomputeCart (_square.js) exactly:
    // editor options -> single price (+deltas not synced, warned);
    // editor price -> that price for every variation label;
    // otherwise the snapshot's per-variation prices.
    let variations;
    if (hasOptions) {
      warnings.push("editor options (price deltas) are not synced as Square variations/modifiers — base price only");
      variations = [{ label: "", price_cents: ovPrice ?? base?.price_cents ?? null }];
    } else if (base?.variations && Object.keys(base.variations).length) {
      variations = Object.entries(base.variations).map(([label, cents]) => ({
        label, price_cents: ovPrice ?? cents,
      }));
    } else {
      variations = [{ label: "", price_cents: ovPrice ?? base?.price_cents ?? null }];
    }

    const outOfStock = ov ? ov.out_of_stock === 1 : Boolean(base?.out_of_stock);
    const tracked = Object.prototype.hasOwnProperty.call(stock, id);
    // Untracked = unlimited on the website. Only a tracked row (or an
    // explicit sold-out flag) gives Square a quantity to hold.
    const qty = outOfStock ? 0 : (tracked ? Math.max(0, Math.floor(Number(stock[id].qty) || 0)) : null);
    if (variations.length > 1 && qty != null)
      warnings.push("website stock is per-listing, Square stock is per-variation — quantity NOT pushed for multi-variation listings (set counts in Square, or split the listing)");
    if (qty == null) warnings.push("no tracked quantity on the website — item syncs without inventory tracking");

    return {
      id,
      name: String(ov?.name || base?.name || id).slice(0, 255),
      description: stripHtml(ov?.description || "").slice(0, 2000),
      variations, qty, out_of_stock: outOfStock, warnings,
      source: ov ? (base ? "catalogue+override" : "editor-only") : "catalogue",
    };
  });
}

async function loadMap(db) {
  const map = {}; // "listing_id\0variation_label" -> row
  try {
    const { results } = await db.prepare("SELECT * FROM square_catalog_map").all();
    for (const r of results || []) map[r.listing_id + "\0" + (r.variation_label || "")] = r;
  } catch { /* table not created yet (dry-run before first live sync) */ }
  return map;
}

// ---- plan: exact Square payloads, no calls, no writes --------------
const tempItemId = (id) => "#rcr-" + id;
const tempVarId = (id, i) => "#rcr-" + id + "-v" + i;

export function buildSyncPlan(listings, map, env, now = nowMs()) {
  const locationId = env?.SQUARE_LOCATION_ID || null;
  const objects = [], inventoryChanges = [], items = [], skipped = [];
  for (const l of listings) {
    if (l.variations.some((v) => v.price_cents == null || v.price_cents < 0)) {
      skipped.push({ id: l.id, reason: "no price set — set a price in the listing editor first" });
      continue;
    }
    const firstMap = map[l.id + "\0" + (l.variations[0].label || "")] || null;
    const itemId = firstMap?.square_item_id || tempItemId(l.id);
    const single = l.variations.length === 1;
    const track = single && l.qty != null;
    const varObjects = l.variations.map((v, i) => {
      const m = map[l.id + "\0" + (v.label || "")] || null;
      return {
        type: "ITEM_VARIATION",
        id: m?.square_variation_id || tempVarId(l.id, i),
        ...(m?.square_variation_id && m.square_variation_version != null ? { version: m.square_variation_version } : {}),
        ...(locationId ? { present_at_location_ids: [locationId] } : { present_at_all_locations: true }),
        item_variation_data: {
          item_id: itemId,
          name: v.label || "Regular",
          sku: ("RCR-" + l.id + (single ? "" : "-" + (i + 1))).toUpperCase().slice(0, 64),
          pricing_type: "FIXED_PRICING",
          price_money: { amount: v.price_cents, currency: "USD" },
          track_inventory: track,
        },
      };
    });
    objects.push({
      type: "ITEM",
      id: itemId,
      ...(firstMap?.square_item_id && firstMap.square_item_version != null ? { version: firstMap.square_item_version } : {}),
      ...(locationId ? { present_at_location_ids: [locationId] } : { present_at_all_locations: true }),
      item_data: {
        name: l.name,
        ...(l.description ? { description: l.description } : {}),
        product_type: "REGULAR",
        variations: varObjects,
      },
    });
    // Inventory: PHYSICAL_COUNT sets the absolute IN_STOCK count, so
    // re-running a sync is naturally idempotent (no double-decrement).
    // Only for single-variation tracked listings with a real mapped
    // variation id — a first sync resolves temp ids after upsert.
    let inventory = null;
    if (track) {
      const m = map[l.id + "\0" + (l.variations[0].label || "")] || null;
      inventory = {
        listing_id: l.id, qty: l.qty,
        catalog_object_id: m?.square_variation_id || tempVarId(l.id, 0),
        resolved_after_upsert: !m?.square_variation_id,
      };
      if (m?.square_variation_id && locationId) {
        inventoryChanges.push({
          type: "PHYSICAL_COUNT",
          physical_count: {
            catalog_object_id: m.square_variation_id, state: "IN_STOCK",
            location_id: locationId, quantity: String(l.qty),
            occurred_at: new Date(now).toISOString(),
          },
        });
      }
    }
    items.push({
      id: l.id, name: l.name, source: l.source, qty: l.qty,
      out_of_stock: l.out_of_stock, warnings: l.warnings,
      mapped: Boolean(firstMap?.square_item_id),
      square_item_id: firstMap?.square_item_id || null,
      variations: l.variations.map((v, i) => ({
        label: v.label, price_cents: v.price_cents,
        square_variation_id: map[l.id + "\0" + (v.label || "")]?.square_variation_id || null,
        temp_id: tempVarId(l.id, i),
      })),
      inventory,
    });
  }
  return { objects, inventoryChanges, items, skipped };
}

const chunk = (arr, n) => { const out = []; for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n)); return out; };

// ---- live push (gates already checked by caller) -------------------
export async function pushCatalogSync(db, env, listings, fetchImpl) {
  await ensureCatalogSyncTables(db);
  const map = await loadMap(db);
  const plan = buildSyncPlan(listings, map, env);
  const result = { upserted: 0, inventory_set: 0, errors: [], skipped: plan.skipped, items: plan.items };
  if (!plan.objects.length) return result;

  // Existing objects need their current version or Square rejects
  // the update. Rows mapped by hand may lack versions — fetch them.
  const needVersions = [];
  for (const o of plan.objects) {
    if (!o.id.startsWith("#") && o.version == null) needVersions.push(o.id);
    for (const v of o.item_data.variations)
      if (!v.id.startsWith("#") && v.version == null) needVersions.push(v.id);
  }
  if (needVersions.length) {
    for (const ids of chunk([...new Set(needVersions)], 100)) {
      const r = await squareFetch(env, "/v2/catalog/batch-retrieve", { object_ids: ids, include_related_objects: true }, fetchImpl);
      if (!r.ok) { result.errors.push({ stage: "retrieve-versions", error: r.error }); return result; }
      const versions = {};
      for (const o of [...(r.data.objects || []), ...(r.data.related_objects || [])]) versions[o.id] = o.version;
      for (const o of plan.objects) {
        if (versions[o.id] != null) o.version = versions[o.id];
        for (const v of o.item_data.variations) if (versions[v.id] != null) v.version = versions[v.id];
      }
    }
  }

  // BatchUpsert: <=1000 objects/batch counting variations; stay well
  // under with 100 items per request. Each batch is all-or-nothing.
  const idMap = {}; // temp id -> real id
  const versions = {}; // real id -> version
  for (const batch of chunk(plan.objects, 100)) {
    const r = await squareFetch(env, "/v2/catalog/batch-upsert", {
      idempotency_key: crypto.randomUUID(),
      batches: [{ objects: batch }],
    }, fetchImpl);
    if (!r.ok) { result.errors.push({ stage: "batch-upsert", error: r.error, ids: batch.map((o) => o.id) }); continue; }
    for (const m of r.data.id_mappings || []) idMap[m.client_object_id] = m.object_id;
    for (const o of r.data.objects || []) {
      versions[o.id] = o.version;
      for (const v of o.item_data?.variations || []) versions[v.id] = v.version;
    }
    result.upserted += batch.length;
  }

  // Persist mapping rows (temp ids resolved via id_mappings).
  const now = nowMs();
  for (const item of plan.items) {
    const obj = plan.objects.find((o) => o.id === (item.square_item_id || tempItemId(item.id)));
    if (!obj) continue;
    const realItemId = idMap[obj.id] || (obj.id.startsWith("#") ? null : obj.id);
    if (!realItemId) continue; // upsert failed for this batch; error already recorded
    item.square_item_id = realItemId;
    for (let i = 0; i < item.variations.length; i++) {
      const v = item.variations[i];
      const varObj = obj.item_data.variations[i];
      const realVarId = idMap[varObj.id] || (varObj.id.startsWith("#") ? null : varObj.id);
      if (!realVarId) continue;
      v.square_variation_id = realVarId;
      await db.prepare(`INSERT INTO square_catalog_map
        (listing_id, variation_label, square_item_id, square_variation_id,
         square_item_version, square_variation_version, sku,
         last_synced_price_cents, last_synced_qty, sync_status, last_error,
         created_at, updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,'synced','',?,?)
        ON CONFLICT(listing_id, variation_label) DO UPDATE SET
          square_item_id=excluded.square_item_id,
          square_variation_id=excluded.square_variation_id,
          square_item_version=excluded.square_item_version,
          square_variation_version=excluded.square_variation_version,
          sku=excluded.sku,
          last_synced_price_cents=excluded.last_synced_price_cents,
          last_synced_qty=excluded.last_synced_qty,
          sync_status='synced', last_error='', updated_at=excluded.updated_at`)
        .bind(item.id, v.label || "", realItemId, realVarId,
          versions[realItemId] ?? null, versions[realVarId] ?? null,
          varObj.item_variation_data.sku, v.price_cents,
          item.inventory ? item.qty : null, now, now).run();
    }
  }

  // Inventory counts, now that every variation id is real.
  const changes = [];
  for (const item of plan.items) {
    if (!item.inventory || !item.variations[0]?.square_variation_id) continue;
    changes.push({
      type: "PHYSICAL_COUNT",
      physical_count: {
        catalog_object_id: item.variations[0].square_variation_id,
        state: "IN_STOCK", location_id: env.SQUARE_LOCATION_ID,
        quantity: String(item.qty), occurred_at: new Date(now).toISOString(),
      },
    });
  }
  for (const batch of chunk(changes, 100)) {
    const r = await squareFetch(env, "/v2/inventory/changes/batch-create", {
      idempotency_key: crypto.randomUUID(), changes: batch,
    }, fetchImpl);
    if (!r.ok) { result.errors.push({ stage: "batch-change-inventory", error: r.error }); continue; }
    result.inventory_set += batch.length;
    for (const c of batch) {
      await db.prepare("UPDATE square_catalog_map SET last_count_at = ? WHERE square_variation_id = ?")
        .bind(now, c.physical_count.catalog_object_id).run();
    }
  }
  return result;
}

// ---- apply Square counts to D1 (webhook + pull share this) ---------
// counts: [{catalog_object_id, state, location_id, quantity,
//           calculated_at}] — Square's inventory_counts shape.
// Guards: IN_STOCK only, our location only, mapped variations only,
// single-variation listings only (per-listing stock can't represent
// one variation of many), and never overwrite a website stock row
// that changed AFTER Square calculated the count (stale echo guard —
// our own push triggers a webhook; a sale after the push must win).
export async function applyInventoryCounts(db, env, counts) {
  await ensureCatalogSyncTables(db);
  const applied = [], ignored = [];
  for (const c of counts || []) {
    const varId = String(c?.catalog_object_id || "");
    const label = { catalog_object_id: varId || null };
    if (!varId) { ignored.push({ ...label, reason: "no catalog_object_id" }); continue; }
    if (String(c.state || "IN_STOCK") !== "IN_STOCK") { ignored.push({ ...label, reason: "state " + c.state + " (only IN_STOCK applies)" }); continue; }
    if (env?.SQUARE_LOCATION_ID && c.location_id && c.location_id !== env.SQUARE_LOCATION_ID) {
      ignored.push({ ...label, reason: "other location " + c.location_id }); continue;
    }
    const row = await db.prepare("SELECT * FROM square_catalog_map WHERE square_variation_id = ? LIMIT 1").bind(varId).first();
    if (!row) { ignored.push({ ...label, reason: "unmapped variation (not a website listing)" }); continue; }
    const siblings = await db.prepare("SELECT COUNT(*) AS n FROM square_catalog_map WHERE listing_id = ?").bind(row.listing_id).first();
    if ((siblings?.n || 0) > 1) { ignored.push({ ...label, listing_id: row.listing_id, reason: "multi-variation listing — website stock is per-listing, not overwritten" }); continue; }
    const qtyRaw = Number(c.quantity);
    if (!Number.isFinite(qtyRaw)) { ignored.push({ ...label, listing_id: row.listing_id, reason: "unparseable quantity" }); continue; }
    const qty = Math.max(0, Math.floor(qtyRaw));
    const calculatedAt = c.calculated_at ? Date.parse(c.calculated_at) : NaN;
    if (Number.isFinite(calculatedAt)) {
      const stockRow = await db.prepare("SELECT qty, updated_at FROM shop_stock WHERE id = ? LIMIT 1").bind(row.listing_id).first().catch(() => null);
      if (stockRow && stockRow.updated_at > calculatedAt && stockRow.qty !== qty) {
        ignored.push({ ...label, listing_id: row.listing_id, reason: "stale count (website stock changed after Square calculated it)" });
        continue;
      }
    }
    const r = await setStock(db, row.listing_id, qty);
    await db.prepare("UPDATE square_catalog_map SET last_synced_qty = ?, last_count_at = ?, updated_at = ? WHERE listing_id = ? AND variation_label = ?")
      .bind(qty, Number.isFinite(calculatedAt) ? calculatedAt : nowMs(), nowMs(), row.listing_id, row.variation_label || "").run();
    applied.push({ listing_id: row.listing_id, qty, sold_out: r.qty === 0 });
  }
  return { applied, ignored };
}

export async function pullInventory(db, env, fetchImpl) {
  await ensureCatalogSyncTables(db);
  const { results } = await db.prepare(
    "SELECT square_variation_id FROM square_catalog_map WHERE square_variation_id IS NOT NULL").all();
  const ids = (results || []).map((r) => r.square_variation_id);
  if (!ids.length) return { applied: [], ignored: [], note: "No mapped Square variations yet — run a catalog sync (or map items) first." };
  const counts = [];
  for (const batch of chunk(ids, 100)) {
    const r = await squareFetch(env, "/v2/inventory/counts/batch-retrieve", {
      catalog_object_ids: batch, location_ids: [env.SQUARE_LOCATION_ID], states: ["IN_STOCK"],
    }, fetchImpl);
    if (!r.ok) return { applied: [], ignored: [], error: r.error };
    counts.push(...(r.data.counts || []));
  }
  return { ...(await applyInventoryCounts(db, env, counts)), counts_seen: counts.length };
}

// ---- HTTP endpoint (operator only, dry-run default) ----------------
async function requireOperator(db, env, deviceId) {
  const me = deviceId ? await profileByDevice(db, String(deviceId)) : null;
  return me && isOperator(env, me) ? me : null;
}

export async function onRequestGet({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const url = new URL(request.url);
  if (!(await requireOperator(db, env, url.searchParams.get("device_id"))))
    return json({ ok: false, error: "Operator only." }, 403);
  let mapped = 0;
  try {
    const r = await db.prepare("SELECT COUNT(*) AS n FROM square_catalog_map").first();
    mapped = r?.n || 0;
  } catch { /* not created yet */ }
  return json({ ok: true, gates: catalogSyncGates(env), live_block: liveBlockReason(env), mapped_variations: mapped, dry_run_default: true });
}

export async function onRequestPost({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const a = await readJson(request);
  if (!(await requireOperator(db, env, a.device_id)))
    return json({ ok: false, error: "Operator only." }, 403);
  const action = String(a.action || "plan");
  const dryRun = a.dry_run !== false; // DEFAULT DRY-RUN: only explicit false goes live

  if (action === "map" || action === "unmap") {
    const listingId = String(a.listing_id || "").trim().toLowerCase();
    const label = String(a.variation_label || "").slice(0, 200);
    if (!ID_RE.test(listingId)) return json({ ok: false, error: "Bad listing id." }, 400);
    await ensureCatalogSyncTables(db);
    if (action === "unmap") {
      const r = await db.prepare("DELETE FROM square_catalog_map WHERE listing_id = ? AND variation_label = ?").bind(listingId, label).run();
      return json({ ok: true, unmapped: listingId, removed: r.meta?.changes ?? null });
    }
    const itemId = String(a.square_item_id || "").trim();
    const varId = String(a.square_variation_id || "").trim();
    if (!SQUARE_ID_RE.test(itemId) || !SQUARE_ID_RE.test(varId))
      return json({ ok: false, error: "Square item/variation ids look wrong — copy them from the Square item library / API, nothing was saved." }, 400);
    const now = nowMs();
    await db.prepare(`INSERT INTO square_catalog_map
      (listing_id, variation_label, square_item_id, square_variation_id, sku, sync_status, created_at, updated_at)
      VALUES (?,?,?,?,?,'mapped',?,?)
      ON CONFLICT(listing_id, variation_label) DO UPDATE SET
        square_item_id=excluded.square_item_id, square_variation_id=excluded.square_variation_id,
        square_item_version=NULL, square_variation_version=NULL,
        sync_status='mapped', updated_at=excluded.updated_at`)
      .bind(listingId, label, itemId, varId, ("RCR-" + listingId).toUpperCase(), now, now).run();
    return json({ ok: true, mapped: { listing_id: listingId, variation_label: label, square_item_id: itemId, square_variation_id: varId }, note: "Mapping saved locally only — no Square call was made." });
  }

  if (action === "plan" || action === "sync") {
    let listings = await loadSyncListings(db);
    const total = listings.length;
    if (Array.isArray(a.ids) && a.ids.length) {
      const want = new Set(a.ids.map((x) => String(x).toLowerCase()));
      listings = listings.filter((l) => want.has(l.id));
    }
    const offset = Math.max(0, parseInt(a.offset, 10) || 0);
    const limit = Math.max(1, Math.min(200, parseInt(a.limit, 10) || 25));
    listings = listings.slice(offset, offset + limit);

    if (dryRun) {
      const map = await loadMap(db);
      const plan = buildSyncPlan(listings, map, env);
      return json({
        ok: true, dry_run: true, gates: catalogSyncGates(env), live_block: liveBlockReason(env),
        total_listings: total, offset, limit,
        would_upsert: plan.objects.length, would_set_inventory: plan.items.filter((i) => i.inventory).length,
        items: plan.items, skipped: plan.skipped,
        payloads: { catalog_batch_upsert_objects: plan.objects, inventory_changes_already_mapped: plan.inventoryChanges },
        note: "Dry-run: no Square call made, nothing written. A live sync also sets inventory for newly-created variations once Square returns their real ids.",
      });
    }
    const block = liveBlockReason(env);
    if (block) return json({ ok: false, dry_run: false, error: block, gates: catalogSyncGates(env) }, 503);
    if (a.confirm !== "SYNC") return json({ ok: false, error: 'Live sync needs confirm:"SYNC" in the request — nothing was sent.' }, 400);
    const r = await pushCatalogSync(db, env, listings);
    return json({ ok: r.errors.length === 0, dry_run: false, env: catalogSyncGates(env).env, ...r });
  }

  if (action === "pull-inventory") {
    if (dryRun) {
      let mapped = 0;
      try { mapped = (await db.prepare("SELECT COUNT(*) AS n FROM square_catalog_map WHERE square_variation_id IS NOT NULL").first())?.n || 0; } catch { /* none */ }
      return json({ ok: true, dry_run: true, gates: catalogSyncGates(env), live_block: liveBlockReason(env), mapped_variations: mapped, note: "Dry-run: would read IN_STOCK counts from Square for mapped variations and set shop_stock from them. No Square call made." });
    }
    const block = liveBlockReason(env);
    if (block) return json({ ok: false, dry_run: false, error: block, gates: catalogSyncGates(env) }, 503);
    if (a.confirm !== "PULL") return json({ ok: false, error: 'Live pull needs confirm:"PULL" in the request — nothing was read or written.' }, 400);
    const r = await pullInventory(db, env);
    return json({ ok: !r.error, dry_run: false, ...r });
  }

  return json({ ok: false, error: "Unknown action. Use plan, sync, pull-inventory, map, or unmap." }, 400);
}
