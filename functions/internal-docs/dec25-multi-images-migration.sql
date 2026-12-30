-- Dec 25, 2026 — multi-photo support (up to 10 photos per post and
-- per listing). Photos 1-3 keep using the classic columns; photos
-- 4-10 store their R2 keys as a JSON array in extra_image_keys.
--
-- Run this once on the D1 database (dashboard console or wrangler)
-- BEFORE or AFTER pushing the Dec 25 staging batch — the code is
-- written to degrade gracefully without it: posts and listings save
-- their first photos as today and report extra_photos_skipped until
-- these columns exist. Nothing else changes.
ALTER TABLE posts ADD COLUMN extra_image_keys TEXT NOT NULL DEFAULT '';
ALTER TABLE listings ADD COLUMN extra_image_keys TEXT NOT NULL DEFAULT '';
