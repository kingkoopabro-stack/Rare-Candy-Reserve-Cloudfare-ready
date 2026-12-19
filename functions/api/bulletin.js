// Site bulletin (Dec 19, 2026, Chris) — ONE site-wide notice the
// operator posts; every signed-in member sees it as a dismissible
// banner at the top of the community home until they close it or a
// newer bulletin replaces it. Deliberately NOT a DM and NOT a
// per-user notification fan-out: the current bulletin lives in one
// shop_meta row ('site_bulletin'), so posting is a single write and
// members who join later still see it. Dismissal is per-device
// (the client remembers the bulletin id it closed).
//
// GET  /api/bulletin            -> { bulletin: {id,title,body,link_label,link_url,updated_at} | null }
// POST /api/bulletin { device_id, action: "set", title, body, link_label?, link_url? }  (operator only)
// POST /api/bulletin { device_id, action: "clear" }                                      (operator only)
import { json, noDb, getDb, readJson, profileByDevice, isOperator, nowMs } from "./_lib.js";

const KEY = "site_bulletin";

async function readBulletin(db) {
  try {
    const row = await db.prepare("SELECT value FROM shop_meta WHERE key = ? LIMIT 1").bind(KEY).first();
    if (!row || !row.value) return null;
    const b = JSON.parse(row.value);
    if (!b || !b.id || !b.title) return null;
    return b;
  } catch { return null; /* shop_meta not there yet — no bulletin */ }
}

export async function onRequestGet({ env }) {
  const db = getDb(env);
  if (!db) return noDb();
  return json({ bulletin: await readBulletin(db) });
}

export async function onRequestPost({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const a = await readJson(request);
  const me = await profileByDevice(db, String(a.device_id || ""));
  if (!me) return json({ ok: false, error: "Create your account first." });
  if (!isOperator(env, me)) return json({ ok: false, error: "Only the site operator can post a bulletin." });
  const action = String(a.action || "");
  try {
    await db.prepare("CREATE TABLE IF NOT EXISTS shop_meta (key TEXT PRIMARY KEY, value TEXT)").run();
    if (action === "clear") {
      await db.prepare("DELETE FROM shop_meta WHERE key = ?").bind(KEY).run();
      return json({ ok: true, bulletin: null });
    }
    if (action === "set") {
      const title = String(a.title || "").trim().slice(0, 120);
      const body = String(a.body || "").trim().slice(0, 2000);
      if (!title || !body) return json({ ok: false, error: "A bulletin needs a title and a message." });
      let linkUrl = String(a.link_url || "").trim().slice(0, 300);
      if (linkUrl && !/^https:\/\//i.test(linkUrl) && linkUrl.charAt(0) !== "/" && linkUrl.charAt(0) !== "#") linkUrl = "";
      const b = {
        id: "b" + nowMs().toString(36),
        title, body,
        link_label: String(a.link_label || "").trim().slice(0, 60),
        link_url: linkUrl,
        updated_at: nowMs(),
      };
      await db.prepare("INSERT INTO shop_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
        .bind(KEY, JSON.stringify(b)).run();
      return json({ ok: true, bulletin: b });
    }
  } catch (e) {
    return json({ ok: false, error: "Bulletin save failed — try again." });
  }
  return json({ ok: false, error: "Unknown action." });
}
