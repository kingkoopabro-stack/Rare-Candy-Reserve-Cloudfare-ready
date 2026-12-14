// POST /api/square-inventory-webhook — Square inventory.count.updated
// notices (POS sale / dashboard recount / API count change) update
// website stock (shop_stock) for mapped listings. Separate from
// /api/square-webhook (payments) so each Square subscription has its
// own URL + signature key and neither can break the other.
//
// SECURITY: raw body first, HMAC-SHA256 verified (same scheme as
// payments: key over notification_url + raw_body, base64, header
// x-square-hmacsha256-signature). Env:
//   SQUARE_INVENTORY_WEBHOOK_SIGNATURE_KEY  (secret, this sub only)
//   SQUARE_INVENTORY_WEBHOOK_URL            (exact registered URL)
// Falls back to SQUARE_WEBHOOK_SIGNATURE_KEY only if the dedicated
// key is unset — register a dedicated subscription anyway, its key
// will differ from the payment one. No key = 200 {ok:false}, nothing
// happens. Bad signature = 401, nothing happens.
//
// GATES: even with a valid signature, counts are applied only when
// SQUARE_CATALOG_SYNC_ENABLED is on, and in production only with
// SQUARE_CATALOG_SYNC_ALLOW_PRODUCTION too (see square-catalog-sync
// .js). Otherwise 200 {ignored:"sync disabled"} so Square does not
// retry-storm while Chris is still sandbox-testing.
// Idempotent: event_id is claimed in square_sync_events before
// applying; a redelivery answers {already:true}. If applying throws,
// the claim is released so Square's retry can succeed.
import { json, getDb, nowMs } from "./_lib.js";
import { verifySquareWebhook } from "./_square.js";
import { ensureCatalogSyncTables, applyInventoryCounts, catalogSyncGates } from "./square-catalog-sync.js";

export async function onRequestGet() {
  return json({ ok: false, error: "Square inventory webhooks POST here." }, 405);
}

export async function onRequestPost({ env, request }) {
  const raw = await request.text();
  const sig = request.headers.get("x-square-hmacsha256-signature") || "";
  const verdict = await verifySquareWebhook({
    SQUARE_WEBHOOK_SIGNATURE_KEY: env?.SQUARE_INVENTORY_WEBHOOK_SIGNATURE_KEY || env?.SQUARE_WEBHOOK_SIGNATURE_KEY || "",
    SQUARE_WEBHOOK_URL: env?.SQUARE_INVENTORY_WEBHOOK_URL || request.url,
  }, raw, sig, request.url);
  if (!verdict.ok) return json({ ok: false, reason: verdict.reason }, verdict.reason === "webhook not configured" ? 200 : 401);

  let event; try { event = JSON.parse(raw); } catch { return json({ ok: false, reason: "bad json" }, 400); }
  if (event?.type !== "inventory.count.updated") return json({ ok: true, ignored: event?.type || null });

  const gates = catalogSyncGates(env);
  if (!gates.enabled) return json({ ok: true, ignored: "catalog sync disabled (SQUARE_CATALOG_SYNC_ENABLED off) — count not applied" });
  if (gates.env === "production" && !gates.production_allowed)
    return json({ ok: true, ignored: "production counts not allowed yet (SQUARE_CATALOG_SYNC_ALLOW_PRODUCTION off) — count not applied" });

  const db = getDb(env);
  if (!db) return json({ ok: false, reason: "no db" }, 200);
  const counts = event?.data?.object?.inventory_counts;
  if (!Array.isArray(counts) || !counts.length) return json({ ok: true, ignored: "no inventory_counts" });

  await ensureCatalogSyncTables(db);
  const eventId = String(event.event_id || event?.data?.id || "").slice(0, 128);
  if (eventId) {
    const claim = await db.prepare(
      "INSERT OR IGNORE INTO square_sync_events (event_id, type, detail, processed_at) VALUES (?, ?, ?, ?)",
    ).bind(eventId, event.type, counts.length + " count(s)", nowMs()).run();
    if (claim.meta && claim.meta.changes === 0) return json({ ok: true, already: true, event_id: eventId });
  }
  try {
    const r = await applyInventoryCounts(db, env, counts);
    return json({ ok: true, event_id: eventId || null, ...r });
  } catch (e) {
    if (eventId) {
      try { await db.prepare("DELETE FROM square_sync_events WHERE event_id = ?").bind(eventId).run(); } catch { /* retry will dedupe */ }
    }
    return json({ ok: false, reason: "apply failed — retry welcome", error: String(e?.message || e).slice(0, 200) }, 500);
  }
}
