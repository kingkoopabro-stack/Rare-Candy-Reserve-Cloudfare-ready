// Storage quotas + inventory-helper role + phone transactions tab
// (Chris spec Dec 13, 2026 — seller 10 GB / buyer 5 GB).
//
// UPDATED Dec 25, 2026 — Chris's new spec: ONE free 10 GB pool for
// EVERY member, covering everything they store (seller packages,
// kept purchases, storage files). usageFor now also returns a
// `total` block and quotaCheck enforces the single pool. The
// per-scope blocks remain as a display breakdown only.
//
// NEW FILE, staged only — nothing here is live until Chris taps a push,
// runs storage-migration.sql on D1, and confirms the bindings below.
//
// WHAT ALREADY EXISTED (reused, not duplicated):
//   _creator.js  VAULT_MAX_BYTES     = 10 GB seller vault
//                MY_STUFF_QUOTA_BYTES = 5 GB buyer "My stuff"
//   packages upload-start/complete already enforce the 10 GB vault on
//   creator_packages (staged+listed); my-stuff/keep already enforces
//   the 5 GB buyer quota on my_stuff_kept. This endpoint is the ONE
//   accounting view over both, plus generic storage_files rows
//   (inventory photos, profile media, buyer-kept files) so every byte
//   a member stores counts somewhere. Buying is NEVER blocked by a
//   quota — only storing/keeping a copy is (existing rule, kept).
//   Double-count guard: never register a creator_packages zip or a
//   my_stuff_kept copy as a storage_files row; those are counted from
//   their own tables.
//
// BINDINGS (set by Chris in the Cloudflare dashboard — NOT done by code,
// no paid signup done by the agent):
//   DB      D1 (already expected site-wide).
//   IMAGES  R2 bucket (already expected site-wide; files.js, packages
//           download, deleteBlob all use it). NO new bucket is required
//           for this feature — inventory + generic files live under
//           prefixes in the same bucket. IF the IMAGES binding is not
//           actually bound in Production+Preview yet, Chris must:
//           Cloudflare dashboard -> R2 -> Create bucket (any name,
//           e.g. rcr-images) -> Pages project -> Settings -> Functions
//           -> R2 bucket bindings -> add IMAGES -> that bucket, for
//           BOTH Production and Preview. Until then uploads/downloads
//           here answer a clean 503 and usage/manifest still work
//           DB-only (r2_configured:false in the response).
//           OPTIONAL later: a separate private bucket bound as
//           INVENTORY for inventory photos only. Not required; if it
//           is ever bound, swap bucketFor() below to prefer it.
//   STORAGE_CRON_TOKEN  secret (Chris sets it; never in chat/code).
//           Falls back to the existing ALERTS_ADMIN_TOKEN if unset.
//           The purge endpoint FAILS CLOSED (503) when neither is set.
//   CRON: Pages Functions have no cron triggers. The daily purge needs
//           an external caller Chris controls: a tiny separate Worker
//           with a cron trigger, or any scheduler, POSTing
//           {action:"cron-purge"} with the token header once a day.
//           Nothing is scheduled by this file.
//
// ROUTES (single file, action-dispatched like alerts.js):
//   GET  ?device_id=&action=usage
//   GET  ?device_id=&action=transactions&limit=100   (phone tab)
//   GET  ?device_id=&action=download-all-manifest[&scope=buyer|seller|inventory]
//   GET  ?device_id=&action=download&file_id=N      (save one file)
//   GET  ?device_id=&action=inventory-list[&owner_id=N]
//   POST {device_id, action:"check-quota", scope, incoming_bytes}
//   POST {device_id, action:"register-file", scope, r2_key, display_name}
//   POST {device_id, action:"touch", file_id}  |  {content_sale_id}
//   POST {device_id, action:"inventory-upload", file:{fileName,mimeType,dataBase64}}
//   POST {device_id, action:"delete"|"rename"|"move", file_id, ...}
//   POST {device_id, action:"set-color", file_id|folder, color_label}
//        (Repo page, Dec 27, 2026 — ADDITIVE/OPTIONAL, see below)
//   POST {device_id, action:"grant-inventory-helper", profile_id}  (operator)
//   POST {device_id, action:"revoke-inventory-helper", profile_id} (operator)
//   POST {action:"cron-purge", dry_run?} + Authorization: Bearer <token>
//
// PRISCILLA SCOPED ROLE ("inventory_helper", Chris Dec 13): view, save
// (download) and UPLOAD Rare Candy inventory pictures only, into the
// owner's pending queue. NO delete, NO rename, NO move — enforced
// server-side below for every mutating action, even if the DB flags
// were flipped: the role itself hard-denies those verbs. She never
// gets a raw R2 key she can reuse elsewhere; downloads go through
// file_id + this role check every time. Uploads land status='pending'
// for Chris to approve; they count against the OWNER's seller quota.
import { json, noDb, getDb, readJson, profileByDevice, isOperator, nowMs, iso, money, deleteBlob } from "./_lib.js";
import { VAULT_MAX_BYTES, MY_STUFF_QUOTA_BYTES, CREATOR_NOT_SETUP_MSG } from "./_creator.js";

export const SELLER_QUOTA_BYTES = VAULT_MAX_BYTES; // 10 GB
export const BUYER_QUOTA_BYTES = MY_STUFF_QUOTA_BYTES; // 10 GB (Dec 25 pool)
export const BUYER_UNUSED_TTL_MS = 30 * 24 * 60 * 60 * 1000; // auto-delete buyer copies unused > 30 days
const INVENTORY_MAX_BYTES = 12 * 1024 * 1024; // per photo, decoded (client should compress phone photos first)
const INVENTORY_MIMES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
const PURGE_BATCH = 500;
// Repo colour labels (Dec 27, 2026): the fixed palette a member can tag
// a file — or a whole folder group — with from repo.html. The label
// lives in storage_files.color_label, a column that ONLY exists after
// dec27-repo-color-label-migration.sql runs; the set-color action
// degrades gracefully (persisted:false) until then.
export const REPO_COLOR_LABELS = ["red", "amber", "green", "cyan", "blue", "violet", "magenta", "gray"];

function notSetup() {
  return json({ ok: false, error: CREATOR_NOT_SETUP_MSG + " (storage-migration.sql has not run yet.)" });
}
function isMissingTable(e) { return /no such table/i.test(String((e && e.message) || e)); }
function isMissingColumn(e) { return /no such column/i.test(String((e && e.message) || e)); }
// Dec 30, 2026 — the storage tables reached production in an OLDER shape
// (they pre-existed the Dec 29 migration, whose CREATE TABLE IF NOT EXISTS
// was a no-op for them): storage_roles has no role/revoked_at columns and
// storage_files has no scope/kind/deleted_at columns. A missing COLUMN
// must degrade exactly like a missing table — count 0 / not-setup — never
// throw: one bad column was 500ing EVERY storage action for EVERY member
// (inventoryGrant runs before every dispatch), which is why the hub
// storage meter + disk never rendered live while every fixture passed.
function isNotReady(e) { return isMissingTable(e) || isMissingColumn(e); }
function bucketFor(env) { return env.INVENTORY || env.IMAGES || null; }
function r2NotSetup() {
  return json({ ok: false, error: "File storage isn't bound yet — Chris needs to bind the IMAGES R2 bucket in the Cloudflare Pages settings (Production and Preview). Nothing was uploaded.", r2_configured: false }, 503);
}

// Constant-time-ish compare, same pattern as alerts.js.
function secretEqual(a, b) {
  const x = String(a || ""), y = String(b || "");
  if (!x || !y || x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}
function adminTokenOk(env, request) {
  const expected = env.STORAGE_CRON_TOKEN || env.ALERTS_ADMIN_TOKEN || "";
  if (!expected) return null; // not configured -> fail closed
  const header = request.headers.get("authorization") || "";
  const bearer = header.startsWith("Bearer ") ? header.slice(7) : "";
  return secretEqual(bearer || request.headers.get("x-admin-token") || "", expected);
}

// --- Usage accounting -----------------------------------------------------
// Seller = creator_packages (staged+listed) + storage_files scope seller
// (inventory photos included, they belong to the owner). Buyer =
// my_stuff_kept + storage_files scope buyer. Missing tables count 0 so
// usage still answers before the migration, with setup flags saying so.
async function sumOrZero(db, sql, id) {
  try {
    const r = await db.prepare(sql).bind(id).first();
    return { bytes: Number(r?.n || 0), table: true };
  } catch (e) {
    if (isNotReady(e)) return { bytes: 0, table: false };
    throw e;
  }
}
async function usageFor(db, profileId) {
  const pkg = await sumOrZero(db, "SELECT COALESCE(SUM(size_bytes),0) AS n FROM creator_packages WHERE profile_id = ? AND status IN ('staged','listed')", profileId);
  const kept = await sumOrZero(db, "SELECT COALESCE(SUM(size_bytes),0) AS n FROM my_stuff_kept WHERE buyer_id = ? AND deleted_at IS NULL", profileId);
  const sFiles = await sumOrZero(db, "SELECT COALESCE(SUM(size_bytes),0) AS n FROM storage_files WHERE owner_id = ? AND scope = 'seller' AND deleted_at IS NULL", profileId);
  const bFiles = await sumOrZero(db, "SELECT COALESCE(SUM(size_bytes),0) AS n FROM storage_files WHERE owner_id = ? AND scope = 'buyer' AND deleted_at IS NULL", profileId);
  const sellerUsed = pkg.bytes + sFiles.bytes;
  const buyerUsed = kept.bytes + bFiles.bytes;
  const block = (used, quota) => ({
    used_bytes: used, quota_bytes: quota,
    remaining_bytes: Math.max(0, quota - used),
    percent_used: quota ? Math.min(100, Math.round((used / quota) * 1000) / 10) : 0,
    full: used >= quota,
    warning: used >= quota ? "full" : used >= quota * 0.95 ? "95%" : used >= quota * 0.8 ? "80%" : null,
  });
  return {
    seller: { ...block(sellerUsed, SELLER_QUOTA_BYTES), packages_bytes: pkg.bytes, files_bytes: sFiles.bytes, auto_delete: false },
    buyer: { ...block(buyerUsed, BUYER_QUOTA_BYTES), kept_bytes: kept.bytes, files_bytes: bFiles.bytes, auto_delete_unused_days: 30 },
    // One pool (Dec 25, 2026): every member's total across all scopes
    // counts against a single free 10 GB.
    total: block(sellerUsed + buyerUsed, TOTAL_FREE_BYTES),
    tables: { creator_packages: pkg.table, my_stuff_kept: kept.table, storage_files: sFiles.table && bFiles.table },
  };
}
const TOTAL_FREE_BYTES = 10 * 1024 * 1024 * 1024; // 10 GB — one pool per member (Dec 25, 2026)
function quotaCheck(usage, scope, incomingBytes) {
  // One pool (Dec 25, 2026): the check runs against the member's TOTAL
  // usage, whichever scope the new bytes belong to.
  const u = usage.total || usage.seller;
  const incoming = Math.max(0, Number(incomingBytes || 0));
  const allowed = u.used_bytes + incoming <= u.quota_bytes;
  return {
    ok: true, allowed, scope: scope === "buyer" ? "buyer" : "seller",
    used_bytes: u.used_bytes, quota_bytes: u.quota_bytes,
    incoming_bytes: incoming, remaining_bytes: u.remaining_bytes,
    error: allowed ? null : "Your free 10 GB of storage is full — delete something you're not using to make room. Everything you store shares the one 10 GB. (Buying is never blocked — only keeping a stored copy.)",
  };
}

// --- Scoped role ------------------------------------------------------------
async function inventoryGrant(db, helperId) {
  try {
    return await db.prepare(
      "SELECT * FROM storage_roles WHERE profile_id = ? AND role = 'inventory_helper' AND revoked_at IS NULL LIMIT 1",
    ).bind(helperId).first();
  } catch (e) {
    if (isNotReady(e)) return null;
    throw e;
  }
}
// The hard rule, in one place: an inventory_helper may view/save/upload
// inventory only. Delete/rename/move are denied by ROLE, not by flag.
function helperVerbDenied(grant, verb) {
  if (!grant) return null;
  if (["delete", "rename", "move"].includes(verb)) {
    return "Inventory helpers can view, save and upload inventory pictures only — delete, rename and move stay with Chris.";
  }
  return null;
}
async function audit(db, actorId, ownerId, verb, fileId, note) {
  try {
    await db.prepare(
      "INSERT INTO storage_events (actor_id, owner_id, verb, file_id, note, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).bind(actorId ?? null, ownerId ?? null, verb, fileId ?? null, String(note || "").slice(0, 200), nowMs()).run();
  } catch { /* audit table not there yet — never block the action */ }
}

function shapeFile(r) {
  return {
    id: r.id, owner_id: r.owner_id, scope: r.scope, kind: r.kind ?? "file",
    display_name: r.display_name ?? "", folder: r.folder ?? "",
    mime_type: r.mime_type ?? "", size_bytes: r.size_bytes ?? 0,
    color_label: r.color_label ?? "", // "" until the Dec 27 migration adds the column
    status: r.status ?? "approved", uploaded_by: r.uploaded_by ?? null,
    created_at: iso(r.created_at), last_used_at: iso(r.last_used_at ?? r.created_at),
  };
}

// --- GET ---------------------------------------------------------------------
export async function onRequestGet({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const q = new URL(request.url).searchParams;
  const action = q.get("action") || "usage";
  const me = await profileByDevice(db, q.get("device_id") || "");
  if (!me) return json({ ok: false, error: "Create your account first." });
  const grant = await inventoryGrant(db, me.id);

  if (action === "usage") {
    const usage = await usageFor(db, me.id);
    return json({
      ok: true, ...usage, r2_configured: !!bucketFor(env),
      inventory_helper: grant ? { owner_id: grant.owner_id, can: ["view", "save", "upload"], cannot: ["delete", "rename", "move"] } : null,
    });
  }

  if (action === "transactions") {
    // Phone tab: every dated transaction, newest first. content_sales
    // (CS# digital sales) + orders (shop orders) merged. NOTE: one
    // digital purchase can appear in BOTH tables (order + CS# record)
    // until an order_id link exists on content_sales — `source` labels
    // each row so the phone tab can group instead of double-counting.
    // No buyer IP ever leaves here (same rule as content-sales.js).
    const limit = Math.min(200, Math.max(1, Number(q.get("limit") || 100)));
    const rows = [];
    try {
      const { results } = await db.prepare(
        "SELECT * FROM content_sales WHERE buyer_id = ? OR seller_id = ? ORDER BY created_at DESC LIMIT ?",
      ).bind(me.id, me.id, limit).all();
      for (const r of results || []) {
        const mine = r.seller_id === me.id;
        rows.push({
          source: "content_sale", id: r.id, cs_number: r.cs_number ?? null,
          direction: mine ? "sale" : "purchase", item_title: r.item_title ?? "",
          counterparty: mine ? (r.buyer_username ?? "") : (r.seller_username ?? ""),
          amount_cents: r.amount_cents, amount: money(r.amount_cents),
          fee_estimate_cents_6pct: mine ? Math.round(Number(r.amount_cents || 0) * 0.06) : null,
          status: "paid", created_at: iso(r.created_at), _ts: Number(r.created_at || 0),
        });
      }
    } catch (e) { if (!isMissingTable(e)) throw e; }
    try {
      const { results } = await db.prepare(
        "SELECT * FROM orders WHERE buyer_id = ? OR seller_id = ? ORDER BY created_at DESC LIMIT ?",
      ).bind(me.id, me.id, limit).all();
      for (const r of results || []) {
        const mine = r.seller_id === me.id;
        rows.push({
          source: "order", id: r.id, cs_number: null,
          direction: mine ? "sale" : "purchase", item_title: r.item_title ?? "",
          counterparty: "", amount_cents: r.amount_cents, amount: money(r.amount_cents),
          fee_estimate_cents_6pct: mine ? Math.round(Number(r.amount_cents || 0) * 0.06) : null,
          status: r.status ?? "", created_at: iso(r.created_at), _ts: Number(r.created_at || 0),
        });
      }
    } catch (e) { if (!isMissingTable(e)) throw e; }
    rows.sort((a, b) => b._ts - a._ts);
    return json({ ok: true, transactions: rows.slice(0, limit).map(({ _ts, ...r }) => r) });
  }

  if (action === "inventory-list") {
    const ownerId = grant ? grant.owner_id : (Number(q.get("owner_id") || me.id));
    if (!grant && ownerId !== me.id && !isOperator(env, me)) {
      return json({ ok: false, error: "Inventory pictures are private — only the owner and their inventory helper see them.", files: [] });
    }
    try {
      const { results } = await db.prepare(
        "SELECT * FROM storage_files WHERE owner_id = ? AND kind = 'inventory' AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 500",
      ).bind(ownerId).all();
      return json({ ok: true, owner_id: ownerId, files: (results || []).map(shapeFile) });
    } catch (e) {
      if (isNotReady(e)) return notSetup();
      throw e;
    }
  }

  if (action === "download") {
    const fileId = Number(q.get("file_id") || 0);
    if (!fileId) return new Response("Pick a file to save.", { status: 400 });
    let row = null;
    try {
      row = await db.prepare("SELECT * FROM storage_files WHERE id = ? AND deleted_at IS NULL LIMIT 1").bind(fileId).first();
    } catch (e) {
      if (isNotReady(e)) return new Response("Storage isn't set up yet.", { status: 503 });
      throw e;
    }
    if (!row) return new Response("That file is gone.", { status: 404 });
    const own = row.owner_id === me.id || isOperator(env, me);
    const helperOk = !!(grant && row.kind === "inventory" && row.owner_id === grant.owner_id);
    if (!own && !helperOk) return new Response("That file isn't yours to save.", { status: 403 });
    const bucket = bucketFor(env);
    if (!bucket) return new Response("File storage is being set up", { status: 503 });
    const obj = await bucket.get(row.r2_key);
    if (!obj) return new Response("That file is gone.", { status: 404 });
    try { await db.prepare("UPDATE storage_files SET last_used_at = ? WHERE id = ?").bind(nowMs(), row.id).run(); } catch { /* touch is best-effort */ }
    await audit(db, me.id, row.owner_id, "save", row.id, helperOk && !own ? "inventory_helper" : "");
    const headers = new Headers();
    obj.writeHttpMetadata(headers);
    headers.set("content-disposition", `attachment; filename="${String(row.display_name || "file").replace(/"/g, "")}"`);
    headers.set("cache-control", "private, max-age=3600");
    return new Response(obj.body, { headers });
  }

  if (action === "download-all-manifest") {
    // Download All HOOK. Honest label: there is NO server-side zip
    // streaming here — Workers has no built-in zip, and hand-rolling a
    // streaming STORE zip over R2 is untested risk. The site already
    // zips/unzips client-side with JSZip (creator packages), so the
    // cyan Download All button should fetch this manifest, download
    // each entry, and JSZip them in the browser/phone. Entries carry
    // a ready download_url; package zips point at the existing
    // ownership-checked /api/packages/:id/download.
    const scope = q.get("scope") || "all";
    const deviceId = q.get("device_id") || "";
    const entries = [];
    const knownKeys = new Set();
    let r2Listed = 0;
    try {
      let sql = "SELECT * FROM storage_files WHERE owner_id = ? AND deleted_at IS NULL";
      const binds = [me.id];
      if (scope === "buyer" || scope === "seller") { sql += " AND scope = ?"; binds.push(scope); }
      if (scope === "inventory") sql += " AND kind = 'inventory'";
      sql += " ORDER BY created_at DESC LIMIT 1000";
      const { results } = await db.prepare(sql).bind(...binds).all();
      for (const r of results || []) {
        if (r.r2_key) knownKeys.add(r.r2_key);
        entries.push({ ...shapeFile(r), download_url: `/api/storage?action=download&file_id=${r.id}&device_id=${encodeURIComponent(deviceId)}` });
      }
      if (scope === "all" || scope === "buyer") {
        const { results: kept } = await db.prepare(
          `SELECT k.content_sale_id, k.package_id, k.size_bytes, cs.item_title
           FROM my_stuff_kept k JOIN content_sales cs ON cs.id = k.content_sale_id
           WHERE k.buyer_id = ? AND k.deleted_at IS NULL AND k.package_id IS NOT NULL LIMIT 500`,
        ).bind(me.id).all();
        for (const k of kept || []) {
          entries.push({
            id: null, kind: "kept_package", display_name: `${k.item_title || "package"}.zip`,
            size_bytes: k.size_bytes ?? 0,
            download_url: `/api/packages/${k.package_id}/download?device_id=${encodeURIComponent(deviceId)}`,
          });
        }
      }
      // Helper manifest: inventory only, owner's files, save URLs only.
      if (grant && scope === "inventory") {
        const { results } = await db.prepare(
          "SELECT * FROM storage_files WHERE owner_id = ? AND kind = 'inventory' AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1000",
        ).bind(grant.owner_id).all();
        entries.length = 0;
        for (const r of results || []) {
          entries.push({ ...shapeFile(r), download_url: `/api/storage?action=download&file_id=${r.id}&device_id=${encodeURIComponent(deviceId)}` });
        }
      }
    } catch (e) {
      if (isNotReady(e)) return notSetup();
      throw e;
    }
    // R2 cross-check: list the caller's own prefix so orphaned objects
    // (uploaded but never registered) are visible, not silently lost.
    const bucket = bucketFor(env);
    let orphans = [];
    if (bucket && !grant) {
      try {
        const listed = await bucket.list({ prefix: `users/${me.id}/`, limit: 1000 });
        r2Listed = (listed.objects || []).length;
        orphans = (listed.objects || [])
          .filter((o) => !knownKeys.has(o.key))
          .map((o) => ({ key: o.key, size_bytes: o.size, note: "In R2 but not registered in storage_files — register-file it or it does not count against quota." }));
      } catch { orphans = []; }
    }
    const total = entries.reduce((s, e) => s + Number(e.size_bytes || 0), 0);
    return json({
      ok: true, scope, count: entries.length, total_bytes: total,
      zip: { server_side: false, how: "Client-side JSZip over these download_urls (same pattern as creator packages). No server zip streaming is implemented — labelled, not faked." },
      r2_configured: !!bucket, r2_objects_under_my_prefix: r2Listed,
      entries, unregistered_r2_objects: orphans,
    });
  }

  return json({ ok: false, error: "Unknown storage action." });
}

// --- POST ----------------------------------------------------------------------
export async function onRequestPost({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const a = await readJson(request);
  const action = String(a.action || "");

  if (action === "cron-purge") {
    // Buyer auto-delete: stored copies unused > 30 days. Seller files
    // are NEVER auto-deleted. my_stuff_kept rows soft-delete only —
    // the CS# receipt persists and the seller's package zip is never
    // touched, so re-download stays possible (existing my-stuff rule).
    const ok = adminTokenOk(env, request);
    if (ok === null) return json({ ok: false, error: "Cron token isn't set on the server yet (STORAGE_CRON_TOKEN). Purge stays off — fail closed." }, 503);
    if (!ok) return json({ ok: false, error: "unauthorized" }, 401);
    const cutoff = nowMs() - BUYER_UNUSED_TTL_MS;
    const dryRun = a.dry_run === true;
    let filesDeleted = 0, keptDeleted = 0, bytesFreed = 0;
    try {
      const { results } = await db.prepare(
        "SELECT * FROM storage_files WHERE scope = 'buyer' AND deleted_at IS NULL AND COALESCE(last_used_at, created_at) < ? LIMIT ?",
      ).bind(cutoff, PURGE_BATCH).all();
      for (const r of results || []) {
        if (!dryRun) {
          if (r.r2_key) await deleteBlob(env, r.r2_key);
          await db.prepare("UPDATE storage_files SET deleted_at = ? WHERE id = ?").bind(nowMs(), r.id).run();
          await audit(db, null, r.owner_id, "auto-delete", r.id, "buyer unused >30d");
        }
        filesDeleted++; bytesFreed += Number(r.size_bytes || 0);
      }
      const { results: kept } = await db.prepare(
        `SELECT k.id, k.buyer_id, k.size_bytes FROM my_stuff_kept k
         LEFT JOIN storage_activity act ON act.profile_id = k.buyer_id AND act.content_sale_id = k.content_sale_id
         WHERE k.deleted_at IS NULL AND COALESCE(act.last_used_at, k.kept_at) < ? LIMIT ?`,
      ).bind(cutoff, PURGE_BATCH).all();
      for (const k of kept || []) {
        if (!dryRun) {
          await db.prepare("UPDATE my_stuff_kept SET deleted_at = ? WHERE id = ?").bind(nowMs(), k.id).run();
          await audit(db, null, k.buyer_id, "auto-delete-kept", null, "buyer unused >30d; receipt kept");
        }
        keptDeleted++; bytesFreed += Number(k.size_bytes || 0);
      }
    } catch (e) {
      if (isNotReady(e)) return notSetup();
      throw e;
    }
    return json({ ok: true, dry_run: dryRun, cutoff: iso(cutoff), files_deleted: filesDeleted, kept_deleted: keptDeleted, bytes_freed: bytesFreed });
  }

  const me = await profileByDevice(db, String(a.device_id || ""));
  if (!me) return json({ ok: false, error: "Create your account first." });
  const grant = await inventoryGrant(db, me.id);

  if (action === "check-quota") {
    const usage = await usageFor(db, me.id);
    return json(quotaCheck(usage, a.scope === "buyer" ? "buyer" : "seller", a.incoming_bytes));
  }

  if (action === "touch") {
    // Mark a buyer copy as used so the 30-day clock resets. Opening /
    // downloading in the phone tab should call this.
    const now = nowMs();
    try {
      if (a.file_id) {
        const r = await db.prepare("UPDATE storage_files SET last_used_at = ? WHERE id = ? AND owner_id = ? AND deleted_at IS NULL").bind(now, Number(a.file_id), me.id).run();
        return json({ ok: true, touched: (r.meta && r.meta.changes) || 0 });
      }
      if (a.content_sale_id) {
        await db.prepare(
          `INSERT INTO storage_activity (profile_id, content_sale_id, last_used_at) VALUES (?, ?, ?)
           ON CONFLICT(profile_id, content_sale_id) DO UPDATE SET last_used_at = excluded.last_used_at`,
        ).bind(me.id, Number(a.content_sale_id), now).run();
        return json({ ok: true, touched: 1 });
      }
    } catch (e) {
      if (isMissingTable(e)) return notSetup();
      throw e;
    }
    return json({ ok: false, error: "Pick a file or purchase to mark used." });
  }

  if (action === "inventory-upload") {
    // Owner, operator, or the owner's inventory_helper. Helper uploads
    // land pending; nobody else can use this route at all.
    const ownerId = grant ? grant.owner_id : me.id;
    const file = a.file || {};
    const mime = String(file.mimeType || "").toLowerCase();
    if (!INVENTORY_MIMES.includes(mime)) return json({ ok: false, error: "Inventory uploads are pictures only (JPEG, PNG, WebP or HEIC)." });
    let bytes;
    try {
      const bin = atob(String(file.dataBase64 || "").replace(/\s/g, ""));
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    } catch { return json({ ok: false, error: "That picture couldn't be read — try uploading it again." }); }
    if (!bytes.length) return json({ ok: false, error: "That picture looks empty." });
    if (bytes.length > INVENTORY_MAX_BYTES) return json({ ok: false, error: "That picture is over 12 MB — the app should shrink phone photos before uploading." });
    const usage = await usageFor(db, ownerId);
    const check = quotaCheck(usage, "seller", bytes.length);
    if (!check.allowed) return json(check);
    const bucket = bucketFor(env);
    if (!bucket) return r2NotSetup();
    const safeName = String(file.fileName || "inventory-photo").replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 100) || "inventory-photo";
    const key = `inventory/${ownerId}/pending/${nowMs()}-${Math.floor(Math.random() * 1e6)}-${safeName}`;
    await bucket.put(key, bytes, { httpMetadata: { contentType: mime } });
    const now = nowMs();
    let r;
    try {
      r = await db.prepare(
        `INSERT INTO storage_files (owner_id, scope, kind, r2_key, display_name, folder, mime_type, size_bytes, status, uploaded_by, created_at, last_used_at, deleted_at)
         VALUES (?, 'seller', 'inventory', ?, ?, 'inventory', ?, ?, ?, ?, ?, ?, NULL)`,
      ).bind(ownerId, key, safeName, mime, bytes.length, grant ? "pending" : "approved", me.id, now, now).run();
    } catch (e) {
      await deleteBlob(env, key); // never orphan bytes the DB refused
      if (isMissingTable(e)) return notSetup();
      throw e;
    }
    await audit(db, me.id, ownerId, "inventory-upload", r.meta.last_row_id, grant ? "inventory_helper, pending" : "owner");
    return json({ ok: true, error: null, file_id: r.meta.last_row_id, status: grant ? "pending" : "approved", size_bytes: bytes.length, owner_id: ownerId });
  }

  if (action === "register-file") {
    // Register an object the client already put in R2 under its own
    // prefix. Size is read back from R2 head() — never trusted from
    // the client — and the key must live under users/<my id>/.
    if (grant) return json({ ok: false, error: "Inventory helpers upload through inventory-upload only." });
    const scope = a.scope === "buyer" ? "buyer" : "seller";
    const key = String(a.r2_key || "");
    if (!key.startsWith(`users/${me.id}/`) || key.includes("..")) {
      return json({ ok: false, error: "Files register only under your own storage prefix." });
    }
    const bucket = bucketFor(env);
    if (!bucket) return r2NotSetup();
    const head = await bucket.head(key);
    if (!head) return json({ ok: false, error: "That file isn't in storage yet — upload it first." });
    const usage = await usageFor(db, me.id);
    const check = quotaCheck(usage, scope, head.size);
    if (!check.allowed) return json(check);
    const now = nowMs();
    try {
      const r = await db.prepare(
        `INSERT INTO storage_files (owner_id, scope, kind, r2_key, display_name, folder, mime_type, size_bytes, status, uploaded_by, created_at, last_used_at, deleted_at)
         VALUES (?, ?, 'file', ?, ?, ?, ?, ?, 'approved', ?, ?, ?, NULL)
         ON CONFLICT(owner_id, r2_key) DO UPDATE SET size_bytes = excluded.size_bytes, deleted_at = NULL, last_used_at = excluded.last_used_at`,
      ).bind(me.id, scope, key, String(a.display_name || key.split("/").pop() || "file").slice(0, 120),
        String(a.folder || "").slice(0, 80), head.httpMetadata?.contentType || "", head.size, me.id, now, now).run();
      return json({ ok: true, error: null, file_id: r.meta.last_row_id, size_bytes: head.size });
    } catch (e) {
      if (isMissingTable(e)) return notSetup();
      throw e;
    }
  }

  if (action === "set-color") {
    // Repo page (Dec 27, 2026): tag ONE file (file_id) or a whole
    // folder group (folder, exact label match) with a colour from
    // REPO_COLOR_LABELS; "" clears the label. Owner-only (the WHERE
    // pins owner_id = me), and inventory helpers are denied by role,
    // same as rename — organising stays with the owner.
    // GRACEFUL DEGRADE: if dec27-repo-color-label-migration.sql has
    // not run yet, the UPDATE fails with "no such column" and this
    // answers { ok:false, persisted:false } — repo.html then keeps the
    // label on this device only (localStorage) and says so. No other
    // storage action reads color_label, so nothing breaks either way.
    const denied = helperVerbDenied(grant, "rename");
    if (denied) return json({ ok: false, error: denied }, 403);
    const color = String(a.color_label || "").trim().toLowerCase();
    if (color && !REPO_COLOR_LABELS.includes(color)) {
      return json({ ok: false, error: "Pick one of the Repo colours: " + REPO_COLOR_LABELS.join(", ") + "." });
    }
    const fileId = Number(a.file_id || 0);
    const folder = String(a.folder || "").trim().slice(0, 80);
    if (!fileId && !folder) return json({ ok: false, error: "Pick a file or a folder group first." });
    try {
      let r;
      if (fileId) {
        r = await db.prepare(
          "UPDATE storage_files SET color_label = ? WHERE id = ? AND owner_id = ? AND deleted_at IS NULL",
        ).bind(color, fileId, me.id).run();
      } else {
        r = await db.prepare(
          "UPDATE storage_files SET color_label = ? WHERE owner_id = ? AND folder = ? AND deleted_at IS NULL",
        ).bind(color, me.id, folder).run();
      }
      const changed = (r.meta && r.meta.changes) || 0;
      if (!changed) return json({ ok: false, error: fileId ? "That file is gone." : "No files in that folder group." });
      await audit(db, me.id, me.id, "set-color", fileId || null, (folder ? "folder:" + folder + " " : "") + (color || "(cleared)"));
      return json({ ok: true, error: null, persisted: true, color_label: color, changed });
    } catch (e) {
      if (isMissingTable(e)) return notSetup();
      if (/no such column/i.test(String((e && e.message) || e))) {
        return json({ ok: false, persisted: false, color_label: color, error: "Colour labels aren't switched on on the server yet (dec27-repo-color-label-migration.sql hasn't run) — the label is kept on this device only for now." });
      }
      throw e;
    }
  }

  if (action === "delete" || action === "rename" || action === "move") {
    const denied = helperVerbDenied(grant, action);
    if (denied) return json({ ok: false, error: denied }, 403);
    const fileId = Number(a.file_id || 0);
    if (!fileId) return json({ ok: false, error: "Pick a file first." });
    let row = null;
    try {
      row = await db.prepare("SELECT * FROM storage_files WHERE id = ? AND deleted_at IS NULL LIMIT 1").bind(fileId).first();
    } catch (e) {
      if (isMissingTable(e)) return notSetup();
      throw e;
    }
    if (!row) return json({ ok: false, error: "That file is gone." });
    if (row.owner_id !== me.id && !isOperator(env, me)) return json({ ok: false, error: "Only the owner can change that file." }, 403);
    if (action === "delete") {
      if (row.r2_key) await deleteBlob(env, row.r2_key);
      await db.prepare("UPDATE storage_files SET deleted_at = ? WHERE id = ?").bind(nowMs(), row.id).run();
      await audit(db, me.id, row.owner_id, "delete", row.id, "");
      return json({ ok: true, error: null, usage: await usageFor(db, row.owner_id) });
    }
    if (action === "rename") {
      // Display name only — the R2 key never changes, so no link or
      // manifest entry breaks. Labelled honestly in the response.
      const name = String(a.display_name || "").trim().slice(0, 120);
      if (!name) return json({ ok: false, error: "Give it a name first." });
      await db.prepare("UPDATE storage_files SET display_name = ? WHERE id = ?").bind(name, row.id).run();
      await audit(db, me.id, row.owner_id, "rename", row.id, name);
      return json({ ok: true, error: null, display_name: name, note: "Display name only; the stored file key is unchanged." });
    }
    // move: folder label within the same scope. A cross-scope or
    // cross-owner R2 copy is deliberately NOT done here.
    const folder = String(a.folder || "").trim().slice(0, 80);
    await db.prepare("UPDATE storage_files SET folder = ? WHERE id = ?").bind(folder, row.id).run();
    await audit(db, me.id, row.owner_id, "move", row.id, folder);
    return json({ ok: true, error: null, folder, note: "Folder label only; bytes stay in place." });
  }

  if (action === "grant-inventory-helper" || action === "revoke-inventory-helper") {
    if (!isOperator(env, me)) return json({ ok: false, error: "Only Chris can grant or revoke inventory help." }, 403);
    const profileId = Number(a.profile_id || 0);
    if (!profileId) return json({ ok: false, error: "Pick the member first." });
    const now = nowMs();
    try {
      if (action === "grant-inventory-helper") {
        await db.prepare(
          `INSERT INTO storage_roles (profile_id, owner_id, role, can_view, can_save, can_upload, can_delete, can_rename, can_move, granted_by, created_at, revoked_at)
           VALUES (?, ?, 'inventory_helper', 1, 1, 1, 0, 0, 0, ?, ?, NULL)
           ON CONFLICT(profile_id, role) DO UPDATE SET owner_id = excluded.owner_id, can_delete = 0, can_rename = 0, can_move = 0, revoked_at = NULL`,
        ).bind(profileId, me.id, me.id, now).run();
        await audit(db, me.id, me.id, "grant-inventory-helper", null, `profile ${profileId}`);
        return json({ ok: true, error: null, can: ["view", "save", "upload"], cannot: ["delete", "rename", "move"] });
      }
      await db.prepare(
        "UPDATE storage_roles SET revoked_at = ? WHERE profile_id = ? AND role = 'inventory_helper' AND revoked_at IS NULL",
      ).bind(now, profileId).run();
      await audit(db, me.id, me.id, "revoke-inventory-helper", null, `profile ${profileId}`);
      return json({ ok: true, error: null });
    } catch (e) {
      if (isMissingTable(e)) return notSetup();
      throw e;
    }
  }

  return json({ ok: false, error: "Unknown storage action." });
}
