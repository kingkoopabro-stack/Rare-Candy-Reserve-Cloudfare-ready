// Member-published layouts (v3.12) — the Layout Store's community shelf.
// A member publishes their OWN hand-written CSS from the My Code box as
// a free layout, with their name on it. Other members grab it with its
// code (U<id>) and apply it like any store preset. Priced layouts stay
// the shop's only — user layouts are free, always.
// GET /api/layouts — { ok, layouts: [{ id, name, description, css,
//   theme_json, author_id, author_name, created_at }] }
// POST /api/layouts { device_id, action: "publish", name, description,
//   css, theme_json } — { ok, id, code }
// POST /api/layouts { device_id, action: "unpublish", id } — { ok }
// CSS is sanitized server-side with the same sanitizer as the profile
// (no @import, no external url(), no javascript:, no position:fixed).
// Fails soft until the user_layouts migration has run: GET returns an
// empty shelf, POST says the store isn't switched on yet.
import { json, noDb, getDb, readJson, profileByDevice, sanitizeLayoutCss, nowMs } from "./_lib.js";
import { hreFlagsFor, viewerAdultVerified } from "./profile.js";

const MAX_NAME = 40;
const MAX_DESC = 120;
const MAX_CSS = 8000;
const MAX_PER_MEMBER = 10;

export async function onRequestGet({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  let rows = [];
  try {
    const res = await db.prepare(
      "SELECT l.id, l.name, l.description, l.css, l.theme_json, l.author_id, l.created_at, p.username AS author_name " +
      "FROM user_layouts l LEFT JOIN profiles p ON p.id = l.author_id " +
      "WHERE l.is_live = 1 ORDER BY l.created_at DESC LIMIT 100",
    ).all();
    rows = res.results || [];
  } catch { return json({ ok: true, layouts: [] }); /* table not there yet — run the migration */ }
  // Age-gate (Dec 13 2026): layouts by an owner age-restricted author
  // are censored (no css/theme) for unverified / under-18 viewers.
  const deviceId = new URL(request.url).searchParams.get("device_id") || "";
  const viewer = deviceId ? await profileByDevice(db, deviceId) : null;
  const canSeeRestricted = viewerAdultVerified(viewer);
  const layouts = [];
  for (const r of rows) {
    const flags = await hreFlagsFor(db, r.author_id);
    const censored = flags.age_restricted && !canSeeRestricted && !(viewer && viewer.id === r.author_id);
    layouts.push({
      id: r.id,
      name: String(r.name || ""),
      description: censored ? "Age-restricted — ID-verified 18+ members only." : String(r.description || ""),
      css: censored ? "" : String(r.css || ""),
      theme_json: censored ? "" : String(r.theme_json || ""),
      author_id: r.author_id,
      author_name: String(r.author_name || "member"),
      author_age_restricted: flags.age_restricted,
      censored,
      created_at: r.created_at,
    });
  }
  return json({ ok: true, layouts });
}

export async function onRequestPost({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const a = await readJson(request);
  const me = a.device_id ? await profileByDevice(db, String(a.device_id)) : null;
  if (!me) return json({ ok: false, error: "Sign in to publish a layout." });
  const action = String(a.action || "");
  if (action === "publish") {
    const name = String(a.name || "").trim().slice(0, MAX_NAME);
    if (!name) return json({ ok: false, error: "Give your layout a name first." });
    const description = String(a.description || "").trim().slice(0, MAX_DESC);
    const css = sanitizeLayoutCss(String(a.css || "").slice(0, MAX_CSS));
    let themeJson = "";
    let themeObj = {};
    try {
      const t = JSON.parse(String(a.theme_json || "{}").slice(0, 60000));
      themeObj = t && typeof t === "object" ? t : {};
      themeJson = JSON.stringify(themeObj).slice(0, 60000);
    } catch { themeJson = ""; }
    // Simple-editor layouts (Dec 13 2026) publish as theme JSON
    // (page_blocks + puck) with only a background rule as CSS — or
    // none. A layout needs usable CSS or designed blocks, not both.
    const hasBlocks = (Array.isArray(themeObj.page_blocks) && themeObj.page_blocks.length > 0) ||
      (themeObj.puck && Array.isArray(themeObj.puck.content) && themeObj.puck.content.length > 0);
    if (!css.trim() && !hasBlocks) return json({ ok: false, error: "Your layout is empty — add some blocks in the editor or CSS in the My Code box first." });
    try {
      const count = await db.prepare("SELECT COUNT(*) AS n FROM user_layouts WHERE author_id = ? AND is_live = 1").bind(me.id).first();
      if (count && Number(count.n) >= MAX_PER_MEMBER) {
        return json({ ok: false, error: "You've got 10 layouts live already — take one down before publishing another." });
      }
      const res = await db.prepare(
        "INSERT INTO user_layouts (author_id, name, description, css, theme_json, is_live, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)",
      ).bind(me.id, name, description, css, themeJson, nowMs(), nowMs()).run();
      const id = res && res.meta ? res.meta.last_row_id : null;
      return json({ ok: true, id, code: id ? "U" + id : "" });
    } catch {
      return json({ ok: false, error: "The Layout Store isn't switched on yet — run the MySpace update first." });
    }
  }
  if (action === "unpublish") {
    const id = Number(a.id);
    if (!id) return json({ ok: false, error: "Which layout? Try again." });
    try {
      const row = await db.prepare("SELECT author_id FROM user_layouts WHERE id = ? LIMIT 1").bind(id).first();
      if (!row) return json({ ok: false, error: "That layout isn't in the store anymore." });
      if (Number(row.author_id) !== Number(me.id)) return json({ ok: false, error: "Only the member who published it can take it down." });
      await db.prepare("UPDATE user_layouts SET is_live = 0, updated_at = ? WHERE id = ?").bind(nowMs(), id).run();
    } catch {
      return json({ ok: false, error: "The Layout Store isn't switched on yet — run the MySpace update first." });
    }
    return json({ ok: true });
  }
  return json({ ok: false, error: "Unknown action." });
}
