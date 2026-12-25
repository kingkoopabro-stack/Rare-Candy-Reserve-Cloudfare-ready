// POST /api/profile-reset — return every member profile to the clean
// BASIC default (Chris, Dec 25, 2026: "every profile starts basic
// FIRST, and customization only appears when the member enables it").
//
// WHAT "BASIC" MEANS HERE: profile_theme '{}', layout_css '',
// layout_preset '', profile_buttons '' — exactly the state of a
// brand-new member (verified against production: a zero-customization
// profile renders the clean dark Vicinova default). Saving any preset,
// template, or setting afterwards re-customizes the page, because the
// editor and renderer already work that way.
//
// WHAT IT PRESERVES: bio, avatar, banner photo, occupation, links,
// posts, listings, friends / top friends, page slug, badges — identity
// and content are never touched. Only the four look/layout fields
// above are cleared.
//
// SAFETY — three locks, all required for action=run:
//   1. the caller must be the operator (device session),
//   2. the request body must carry confirm: "RESET",
//   3. env ALLOW_PROFILE_RESET must be exactly "1" — set it in the
//      Cloudflare dashboard for the run, remove it after.
// action=preview is read-only and only needs lock 1: it reports how
// many profiles are customized today and what a run would clear.
// THE STAGING PREVIEW SHARES THE PRODUCTION DATABASE — preview is
// safe to call there; run is not, until Chris taps it for real.
import { getDb, noDb, json, readJson, profileByDevice, isOperator, recordAuditLog } from "./_lib.js";

const BASIC = { profile_theme: "{}", layout_css: "", layout_preset: "", profile_buttons: "" };

function isCustomized(row) {
  const t = String(row.profile_theme || "{}").trim();
  return (t && t !== "{}") ||
    String(row.layout_css || "").trim() !== "" ||
    String(row.layout_preset || "").trim() !== "" ||
    String(row.profile_buttons || "").trim() !== "";
}

export async function onRequestPost({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const a = await readJson(request);
  if (!a) return json({ ok: false, error: "Bad request." }, 400);
  const me = await profileByDevice(db, String(a.device_id || ""));
  if (!me || !isOperator(env, me)) {
    return json({ ok: false, error: "Operator only." }, 403);
  }
  const { results } = await db.prepare(
    "SELECT id, username, profile_theme, layout_css, layout_preset, profile_buttons FROM profiles",
  ).all();
  const rows = results || [];
  const customized = rows.filter(isCustomized);

  if (a.action === "preview") {
    return json({
      ok: true, error: null, action: "preview",
      profiles_total: rows.length,
      profiles_customized: customized.length,
      profiles_already_basic: rows.length - customized.length,
      customized_usernames: customized.map((r) => r.username),
      would_clear: ["profile_theme", "layout_css", "layout_preset", "profile_buttons"],
      preserves: ["bio", "avatar", "banner", "occupation", "links", "posts", "listings", "friends", "top_friends", "page_slug", "badges"],
      run_enabled: env.ALLOW_PROFILE_RESET === "1",
    });
  }

  if (a.action === "run") {
    if (env.ALLOW_PROFILE_RESET !== "1") {
      return json({
        ok: false,
        error: "The reset is locked. Set ALLOW_PROFILE_RESET=1 in the Cloudflare dashboard, run it, then remove the variable. Nothing was changed.",
      }, 403);
    }
    if (String(a.confirm || "") !== "RESET") {
      return json({ ok: false, error: "Type RESET to confirm — nothing was changed." }, 400);
    }
    const r = await db.prepare(
      "UPDATE profiles SET profile_theme = ?, layout_css = ?, layout_preset = ?, profile_buttons = ?",
    ).bind(BASIC.profile_theme, BASIC.layout_css, BASIC.layout_preset, BASIC.profile_buttons).run();
    try {
      await recordAuditLog(db, {
        actorId: me.id, action: "profile_reset_all",
        targetId: 0,
        detail: `Reset ${customized.length} customized profiles (of ${rows.length}) to the basic default.`,
      });
    } catch { /* audit table may not be there — the reset itself already landed */ }
    return json({
      ok: true, error: null, action: "run",
      profiles_total: rows.length,
      profiles_customized_before: customized.length,
      rows_changed: (r.meta && r.meta.changes) || 0,
    });
  }

  return json({ ok: false, error: "Unknown action — use preview or run." }, 400);
}
