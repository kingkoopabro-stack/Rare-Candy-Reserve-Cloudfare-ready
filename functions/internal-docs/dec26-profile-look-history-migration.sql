-- Dec 26, 2026 — profile look rollback history.
-- One row per snapshot of a member's saved look (profile_theme,
-- layout_css, layout_preset, profile_buttons only — never bio, posts,
-- listings or any other profile data).
-- kind 'auto'   = taken automatically before a look-changing save
--                 (newest 10 kept per profile; powers "Undo last save")
-- kind 'pinned' = a rollback point the member saved on purpose
--                 ("Save current look as my rollback preset")
-- Safe to run more than once. Until this runs, the rollback code paths
-- degrade gracefully: saves still work, rollback reports unavailable.
CREATE TABLE IF NOT EXISTS profile_look_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profile_id INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT 'auto',
  label TEXT NOT NULL DEFAULT '',
  profile_theme TEXT NOT NULL DEFAULT '',
  layout_css TEXT NOT NULL DEFAULT '',
  layout_preset TEXT NOT NULL DEFAULT '',
  profile_buttons TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_profile_look_history_profile
  ON profile_look_history (profile_id, kind, created_at DESC, id DESC);
