-- Dec 29, 2026 — storage tables (the missing storage-migration.sql).
-- functions/api/storage.js (Dec 25, 2026) was written against these
-- four tables, and dec27-repo-color-label-migration.sql states it
-- "must have run first (it creates storage_files)" — but the file
-- itself never landed in the repo, so the tables were never created.
-- Until this runs, storage.js degrades by design: usageFor counts
-- missing tables as 0, the manifest / inventory-list / touch /
-- set-color paths answer notSetup, the audit log silently skips,
-- and the hub storage meter simply doesn't render (no fake numbers).
--
-- Creates exactly what storage.js reads and writes:
--   storage_files    one row per stored file (seller + buyer scopes;
--                    inventory pictures are kind='inventory' rows)
--   storage_roles    scoped grants (the inventory_helper role)
--   storage_events   append-only audit log (best-effort writes)
--   storage_activity buyer "last used" stamps for kept purchases
--                    (drives the 30-day unused purge clock)
-- NOT created here: creator_packages, my_stuff_kept, content_sales
-- and orders already exist (creator / my-stuff systems), and
-- storage_files.color_label is added separately by
-- dec27-repo-color-label-migration.sql — run that AFTER this one.
--
-- Safe to run more than once (IF NOT EXISTS throughout; the two
-- UNIQUE constraints are what register-file's and the role grant's
-- ON CONFLICT clauses rely on).
-- STATUS: authored Dec 29, 2026, staged only — NOT run by the agent.
-- Chris runs this on the D1 database himself (Cloudflare dashboard
-- -> D1 -> console, or wrangler d1 execute), same as the other
-- migrations.

CREATE TABLE IF NOT EXISTS storage_files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL,
  scope TEXT NOT NULL DEFAULT 'seller',
  kind TEXT NOT NULL DEFAULT 'file',
  r2_key TEXT NOT NULL DEFAULT '',
  display_name TEXT NOT NULL DEFAULT '',
  folder TEXT NOT NULL DEFAULT '',
  mime_type TEXT NOT NULL DEFAULT '',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'approved',
  uploaded_by INTEGER,
  created_at INTEGER NOT NULL DEFAULT 0,
  last_used_at INTEGER NOT NULL DEFAULT 0,
  deleted_at INTEGER,
  UNIQUE (owner_id, r2_key)
);
CREATE INDEX IF NOT EXISTS idx_storage_files_owner_scope
  ON storage_files (owner_id, scope, deleted_at);
CREATE INDEX IF NOT EXISTS idx_storage_files_owner_kind
  ON storage_files (owner_id, kind, deleted_at);
CREATE INDEX IF NOT EXISTS idx_storage_files_purge
  ON storage_files (scope, last_used_at);

CREATE TABLE IF NOT EXISTS storage_roles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profile_id INTEGER NOT NULL,
  owner_id INTEGER NOT NULL DEFAULT 0,
  role TEXT NOT NULL DEFAULT 'inventory_helper',
  can_view INTEGER NOT NULL DEFAULT 1,
  can_save INTEGER NOT NULL DEFAULT 1,
  can_upload INTEGER NOT NULL DEFAULT 1,
  can_delete INTEGER NOT NULL DEFAULT 0,
  can_rename INTEGER NOT NULL DEFAULT 0,
  can_move INTEGER NOT NULL DEFAULT 0,
  granted_by INTEGER,
  created_at INTEGER NOT NULL DEFAULT 0,
  revoked_at INTEGER,
  UNIQUE (profile_id, role)
);

CREATE TABLE IF NOT EXISTS storage_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id INTEGER,
  owner_id INTEGER,
  verb TEXT NOT NULL DEFAULT '',
  file_id INTEGER,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_storage_events_owner
  ON storage_events (owner_id, created_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS storage_activity (
  profile_id INTEGER NOT NULL,
  content_sale_id INTEGER NOT NULL,
  last_used_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (profile_id, content_sale_id)
);
