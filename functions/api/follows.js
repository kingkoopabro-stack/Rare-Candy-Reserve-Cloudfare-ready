// GET /api/follows?device_id= — who I subscribe to (follow).
// POST /api/follows — subscribe / unsubscribe from a member.
//
// Subscribe (follow) is a SEPARATE switch from friendship (Dec 20,
// 2026 — Chris, the Facebook model): friends are a connection (they
// can message you even on a private page); subscribing is how their
// posts and updates reach your feed and alerts. Either, both, or
// neither. Subscribing is FREE unless the page's owner set a
// subscription fee on their own page — the paid path is the creator
// subscribe button (PayPal/Square), never this endpoint.
//
// The table is created on first use (same self-healing pattern as
// member_blocks in direct-messages.js) so no migration run is
// needed; without a DB the writes fail with a clear error.
import { json, noDb, getDb, readJson, profileByDevice, imageUrl, nowMs, createNotification } from "./_lib.js";

async function ensureFollows(db) {
  await db.prepare(
    "CREATE TABLE IF NOT EXISTS member_follows (profile_id INTEGER NOT NULL, follow_id INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (profile_id, follow_id))",
  ).run();
}

export async function onRequestGet({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const deviceId = new URL(request.url).searchParams.get("device_id") || "";
  const me = await profileByDevice(db, deviceId);
  if (!me) return json({ follows: [] });
  let rows = [];
  try {
    await ensureFollows(db);
    const { results } = await db.prepare(
      "SELECT p.id, p.username, p.avatar_blob_key FROM member_follows f JOIN profiles p ON p.id = f.follow_id WHERE f.profile_id = ? ORDER BY p.username ASC",
    ).bind(me.id).all();
    rows = results || [];
  } catch { rows = []; }
  return json({ follows: rows.map((p) => ({ id: p.id, username: p.username, avatar_url: imageUrl(p.avatar_blob_key) })) });
}

export async function onRequestPost({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const a = await readJson(request);
  const me = await profileByDevice(db, String(a.device_id || ""));
  if (!me) return json({ ok: false, error: "Create your account first — subscribing is for members." });
  const followId = Math.round(Number(a.follow_id) || 0);
  if (followId <= 0) return json({ ok: false, error: "Missing member." });
  if (followId === me.id) return json({ ok: false, error: "That's you — you always see your own page." });
  const target = await db.prepare("SELECT id FROM profiles WHERE id = ? LIMIT 1").bind(followId).first();
  if (!target) return json({ ok: false, error: "That member doesn't exist." });
  const action = String(a.action || "");
  if (action !== "add" && action !== "remove") return json({ ok: false, error: "Pick add or remove." });
  try {
    await ensureFollows(db);
    if (action === "add") {
      await db.prepare("INSERT OR IGNORE INTO member_follows (profile_id, follow_id, created_at) VALUES (?, ?, ?)").bind(me.id, followId, nowMs()).run();
      await createNotification(db, {
        profile_id: followId, actor_profile_id: me.id, kind: "follow",
        ref_type: "follow", ref_id: me.id,
        text: `@${me.username} subscribed to your page`,
        link: `#/member/${me.id}`,
      });
      return json({ ok: true, error: null, is_following: true });
    }
    await db.prepare("DELETE FROM member_follows WHERE profile_id = ? AND follow_id = ?").bind(me.id, followId).run();
    return json({ ok: true, error: null, is_following: false });
  } catch {
    return json({ ok: false, error: "Subscribing isn't available right now — try again in a bit." });
  }
}
