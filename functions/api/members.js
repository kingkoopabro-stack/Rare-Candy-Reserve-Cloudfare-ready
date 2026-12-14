// GET /api/members?device_id=&limit= — member directory, ROLE-GATED.
// (2026-11-21) Only the team (operator/admin/mod) sees the full list.
// A regular member gets ONLY their own friends list (the mutual friends
// table, plus themself so their own card still shows). Guests get
// nothing. The gate is server-side on purpose — a client-only hide would
// still leak the directory to anyone calling the endpoint directly.
// The response carries `scope` ("all" | "friends" | "none") so the
// client can label the view honestly.
import { json, noDb, getDb, shapeMember, profileByDevice, roleOf, isTeamRole, isOperator } from "./_lib.js";
import { hreFlagsFor, viewerAdultVerified } from "./profile.js";

// Age-gate censor (Dec 13 2026): an owner age-restricted page shows
// censored in the directory to anyone not ID age-verified 18+ (owner
// and operator exempt). Server-side: bio/avatar/banner/theme/shop
// fields never leave in the response, not just blurred client-side.
async function censoredMembers(db, env, me, rows) {
  const canSee = viewerAdultVerified(me) || isOperator(env, me);
  const out = [];
  for (const row of rows || []) {
    const m = shapeMember(row);
    const flags = await hreFlagsFor(db, row.id);
    m.age_restricted = flags.age_restricted;
    if (flags.age_restricted && !canSee && me.id !== row.id) {
      out.push({ id: m.id, username: m.username, age_restricted: true, censored: true,
        censor_reason: "Age-restricted page — ID-verified 18+ members only.",
        bio: "", occupation: "", avatar_url: null, banner_url: null,
        profile_theme: null, shop_name: "", shop_tagline: "", my_links: [],
        presence: m.presence, created_at: m.created_at });
    } else out.push(m);
  }
  return out;
}

export async function onRequestGet({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const q = new URL(request.url).searchParams;
  const limit = Math.min(Math.max(parseInt(q.get("limit") || "24", 10) || 24, 1), 60);
  const offset = Math.max(parseInt(q.get("offset") || "0", 10) || 0, 0);
  const me = await profileByDevice(db, q.get("device_id") || "");
  if (!me) return json({ members: [], scope: "none" });
  if (isOperator(env, me) || isTeamRole(roleOf(me))) {
    const { results } = await db.prepare("SELECT * FROM profiles ORDER BY id DESC LIMIT ? OFFSET ?").bind(limit, offset).all();
    return json({ members: await censoredMembers(db, env, me, results), scope: "all" });
  }
  // Regular member: their own friends only. Wrapped so a DB without the
  // friends table yet just answers empty instead of erroring.
  let rows = [];
  try {
    const { results } = await db.prepare(
      "SELECT p.* FROM profiles p WHERE p.id = ? OR p.id IN (SELECT friend_id FROM friends WHERE profile_id = ?) ORDER BY p.username ASC LIMIT ? OFFSET ?"
    ).bind(me.id, me.id, limit, offset).all();
    rows = results || [];
  } catch { rows = []; }
  return json({ members: await censoredMembers(db, env, me, rows), scope: "friends" });
}
