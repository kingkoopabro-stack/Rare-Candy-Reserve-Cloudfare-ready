-- Dec 30, 2026 — storage table SHAPE repair.
--
-- WHY: the four storage tables reached the live D1 database in an OLDER
-- shape (they pre-existed the Dec 29 storage-migration.sql, whose
-- CREATE TABLE IF NOT EXISTS statements were therefore no-ops for the
-- tables that already existed). The Dec 29 verification confirmed the
-- tables EXIST by name, and storage_files' PRAGMA showed the older shape
-- (name / visibility / updated_at, TEXT id) — but the columns were never
-- compared against what functions/api/storage.js actually queries.
-- Result: storage.js asked storage_roles for its `role` / `revoked_at`
-- columns, D1 answered "no such column", and EVERY /api/storage action
-- returned HTTP 500 for EVERY signed-in member — the hub storage meter
-- and disk never rendered live (Dec 30 live probes: usage, transactions,
-- inventory-list, manifest, check-quota and set-color all 500; the same
-- calls without a signed-in device answered cleanly).
--
-- The Dec 30 code fix makes storage.js degrade honestly on a missing
-- column (usage answers from the tables it can read), so the meter works
-- without this file. This repair restores the FULL shape so the file
-- list / manifest / inventory / uploads all work too.
--
-- HOW TO RUN (D1 console, one statement at a time, like the others):
-- 1. Run the two PRAGMA checks first and note which columns you HAVE.
-- 2. Run ONLY the ALTER lines for columns your PRAGMA shows MISSING.
--    A "duplicate column name" error just means that line was already
--    fine — carry on to the next. A "no such column: name" error on the
--    RENAME line means storage_files already calls it display_name —
--    skip the rename.
-- 3. Re-run the PRAGMAs to confirm the shapes below.

PRAGMA table_info(storage_files);
PRAGMA table_info(storage_roles);

-- storage_files should end with: id, owner_id, scope, kind, r2_key,
-- display_name, folder, mime_type, size_bytes, status, uploaded_by,
-- created_at, last_used_at, deleted_at, color_label
-- (the older name/visibility/updated_at columns may also be present —
-- harmless; `name` is renamed to display_name because it IS the name
-- the code reads and writes.)
ALTER TABLE storage_files RENAME COLUMN name TO display_name;
ALTER TABLE storage_files ADD COLUMN scope TEXT NOT NULL DEFAULT 'seller';
ALTER TABLE storage_files ADD COLUMN kind TEXT NOT NULL DEFAULT 'file';
ALTER TABLE storage_files ADD COLUMN folder TEXT NOT NULL DEFAULT '';
ALTER TABLE storage_files ADD COLUMN status TEXT NOT NULL DEFAULT 'approved';
ALTER TABLE storage_files ADD COLUMN uploaded_by INTEGER;
ALTER TABLE storage_files ADD COLUMN last_used_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE storage_files ADD COLUMN deleted_at INTEGER;

-- storage_roles should end with: id, profile_id, owner_id, role,
-- can_view, can_save, can_upload, can_delete, can_rename, can_move,
-- granted_by, created_at, revoked_at
ALTER TABLE storage_roles ADD COLUMN owner_id INTEGER NOT NULL DEFAULT 0;
ALTER TABLE storage_roles ADD COLUMN role TEXT NOT NULL DEFAULT 'inventory_helper';
ALTER TABLE storage_roles ADD COLUMN can_view INTEGER NOT NULL DEFAULT 1;
ALTER TABLE storage_roles ADD COLUMN can_save INTEGER NOT NULL DEFAULT 1;
ALTER TABLE storage_roles ADD COLUMN can_upload INTEGER NOT NULL DEFAULT 1;
ALTER TABLE storage_roles ADD COLUMN can_delete INTEGER NOT NULL DEFAULT 0;
ALTER TABLE storage_roles ADD COLUMN can_rename INTEGER NOT NULL DEFAULT 0;
ALTER TABLE storage_roles ADD COLUMN can_move INTEGER NOT NULL DEFAULT 0;
ALTER TABLE storage_roles ADD COLUMN granted_by INTEGER;
ALTER TABLE storage_roles ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE storage_roles ADD COLUMN revoked_at INTEGER;
