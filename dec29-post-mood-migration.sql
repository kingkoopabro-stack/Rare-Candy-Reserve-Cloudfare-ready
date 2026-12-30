-- Dec 29, 2026 — FB-style feeling/mood on posts. One new column.
--
-- Run this once on the D1 database (dashboard console or wrangler).
-- The code degrades gracefully without it: posts save as today and
-- the poster is told the feeling didn't save (mood_skipped) until
-- this column exists. Nothing else changes.
ALTER TABLE posts ADD COLUMN mood TEXT NOT NULL DEFAULT '';
