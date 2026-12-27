-- OPTIONAL — link previews (Dec 27, 2026).
-- /api/link-preview works WITHOUT this table (it just skips its cache).
-- Run this in D1 only if Chris wants server-side preview caching on top
-- of the endpoint's Cache-Control header. No other table is touched.
CREATE TABLE IF NOT EXISTS link_previews (
  url TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  image TEXT,
  site_name TEXT NOT NULL DEFAULT '',
  fetched_at INTEGER NOT NULL DEFAULT 0
);
