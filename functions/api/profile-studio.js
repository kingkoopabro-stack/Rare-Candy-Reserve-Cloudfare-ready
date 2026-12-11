// Profile Studio API — staged Dec 10 2026, fail-soft until migration runs.
// GET  ?device_id=            → my saved layout/settings/catalogues/purchases
// GET  ?device_id=&find=1     → adult creators (ID-verified viewers only)
// POST {device_id, action}    → save | follow | unfollow | adult-enable |
//                               adult-disable | catalogue-create | ppv-buy
// Adult rules: page visible only to age_verified profiles; enabling locks
// ON 90 days; creator quota 10GB, buyer quota 8GB; catalogue 10–40 pics,
// 5–10 videos. PPV purchase row is the inventory record; payment itself
// rides the existing receipts/checkout flow (never trust client amounts
// for money — price is read from the catalogue row server-side).
import { json, noDb, getDb, readJson, profileByDevice, nowMs } from "./_lib.js";

const ADULT_LOCK_MS = 90 * 24 * 3600 * 1000;
const CREATOR_QUOTA = 10 * 1024 ** 3, BUYER_QUOTA = 8 * 1024 ** 3;
const notSetup = () => json({ ok: false, error: "Profile Studio isn't switched on yet — database update pending." });

export async function onRequestGet({ env, request }) {
  const db = getDb(env); if (!db) return noDb();
  const q = new URL(request.url).searchParams;
  const me = await profileByDevice(db, q.get("device_id") || "");
  if (!me) return json({ ok: false, error: "Create your account first." });
  try {
    if (q.get("find")) {
      if (!me.age_verified) return json({ ok: false, error: "ID verification required to view adult creators.", creators: [] });
      const { results } = await db.prepare(
        "SELECT p.id, p.username, p.bio FROM creator_adult a JOIN profiles p ON p.id=a.profile_id WHERE a.enabled=1 LIMIT 100").all();
      return json({ ok: true, creators: results || [] });
    }
    const row = await db.prepare("SELECT * FROM profile_studio WHERE profile_id=?").bind(me.id).first();
    const cats = await db.prepare("SELECT id,title,pics,videos,price_cents FROM catalogues WHERE seller_id=? ORDER BY id DESC").bind(me.id).all();
    const buys = await db.prepare("SELECT id,title,price_cents,created_at FROM ppv_purchases WHERE buyer_id=? ORDER BY id DESC").bind(me.id).all();
    return json({ ok: true,
      settings: row ? JSON.parse(row.settings_json || "{}") : null,
      layout: row ? JSON.parse(row.layout_json || "null") : null,
      menuLinks: row ? JSON.parse(row.menu_json || "[]") : [],
      catalogues: (cats.results || []).map(c => ({ ...c, priceCents: c.price_cents })),
      purchases: buys.results || [] });
  } catch (e) { if (/no such table/i.test(String(e.message || e))) return notSetup(); throw e; }
}

export async function onRequestPost({ env, request }) {
  const db = getDb(env); if (!db) return noDb();
  const a = await readJson(request);
  const me = a.device_id ? await profileByDevice(db, String(a.device_id)) : null;
  if (!me) return json({ ok: false, error: "Sign in first." });
  const now = nowMs();
  try {
    switch (String(a.action || "")) {
      case "save": {
        const settings = a.settings || {};
        // Adult lock is enforced server-side, not just in the UI.
        const cur = await db.prepare("SELECT enabled, enabled_at FROM creator_adult WHERE profile_id=?").bind(me.id).first();
        if (cur && cur.enabled && settings.creator && !settings.creator.adultEnabled && now < cur.enabled_at + ADULT_LOCK_MS)
          return json({ ok: false, error: "Adult sales stay on for 3 months before they can be turned off." });
        await db.prepare(
          "INSERT INTO profile_studio (profile_id,settings_json,layout_json,menu_json,updated_at) VALUES (?,?,?,?,?) " +
          "ON CONFLICT(profile_id) DO UPDATE SET settings_json=excluded.settings_json,layout_json=excluded.layout_json,menu_json=excluded.menu_json,updated_at=excluded.updated_at")
          .bind(me.id, JSON.stringify(settings).slice(0, 20000), JSON.stringify(a.layout || {}).slice(0, 20000), JSON.stringify(a.menuLinks || []).slice(0, 4000), now).run();
        return json({ ok: true });
      }
      case "follow": case "unfollow": {
        const target = Number(a.target_id); if (!target || target === me.id) return json({ ok: false, error: "Who?" });
        if (a.action === "follow")
          await db.prepare("INSERT OR IGNORE INTO follows (follower_id,followed_id,created_at) VALUES (?,?,?)").bind(me.id, target, now).run();
        else await db.prepare("DELETE FROM follows WHERE follower_id=? AND followed_id=?").bind(me.id, target).run();
        return json({ ok: true });
      }
      case "adult-enable": {
        if (!me.age_verified) return json({ ok: false, error: "Verify your ID before enabling adult sales." });
        await db.prepare(
          "INSERT INTO creator_adult (profile_id,enabled,enabled_at,quota_bytes) VALUES (?,1,?,?) " +
          "ON CONFLICT(profile_id) DO UPDATE SET enabled=1, enabled_at=CASE WHEN creator_adult.enabled=1 THEN creator_adult.enabled_at ELSE excluded.enabled_at END")
          .bind(me.id, now, CREATOR_QUOTA).run();
        return json({ ok: true, unlockAt: now + ADULT_LOCK_MS, quotaBytes: CREATOR_QUOTA });
      }
      case "adult-disable": {
        const cur = await db.prepare("SELECT enabled,enabled_at FROM creator_adult WHERE profile_id=?").bind(me.id).first();
        if (cur && cur.enabled && now < cur.enabled_at + ADULT_LOCK_MS)
          return json({ ok: false, error: "Locked on until the 3 months are up.", unlockAt: cur.enabled_at + ADULT_LOCK_MS });
        await db.prepare("UPDATE creator_adult SET enabled=0 WHERE profile_id=?").bind(me.id).run();
        return json({ ok: true });
      }
      case "catalogue-create": {
        const pics = Number(a.pics) || 0, videos = Number(a.videos) || 0, price = Number(a.priceCents) || 0;
        if (!String(a.title || "").trim()) return json({ ok: false, error: "Give the catalogue a title." });
        if (pics < 10 || pics > 40) return json({ ok: false, error: "Catalogues hold 10–40 pictures." });
        if (videos < 5 || videos > 10) return json({ ok: false, error: "Catalogues hold 5–10 videos." });
        if (price <= 0) return json({ ok: false, error: "Set a price." });
        const res = await db.prepare("INSERT INTO catalogues (seller_id,title,pics,videos,price_cents,created_at) VALUES (?,?,?,?,?,?)")
          .bind(me.id, String(a.title).slice(0, 80), pics, videos, price, now).run();
        return json({ ok: true, id: res.meta ? res.meta.last_row_id : null });
      }
      case "ppv-buy": {
        // Inventory record only; money moves through existing checkout/receipts.
        const cat = a.catalogue_id ? await db.prepare("SELECT * FROM catalogues WHERE id=?").bind(Number(a.catalogue_id)).first() : null;
        const title = cat ? cat.title : String(a.title || "PPV item").slice(0, 80);
        const price = cat ? cat.price_cents : 0;
        const used = await db.prepare("SELECT COALESCE(SUM(bytes),0) AS n FROM ppv_purchases WHERE buyer_id=?").bind(me.id).first();
        if (used && Number(used.n) > BUYER_QUOTA) return json({ ok: false, error: "Buyer storage full (8 GB)." });
        const res = await db.prepare(
          "INSERT INTO ppv_purchases (buyer_id,seller_id,catalogue_id,title,price_cents,watermark_tag,bytes,created_at) VALUES (?,?,?,?,?,?,?,?)")
          .bind(me.id, cat ? cat.seller_id : null, cat ? cat.id : null, title, price, "@" + me.username + " · RCR", 0, now).run();
        return json({ ok: true, id: res.meta ? res.meta.last_row_id : null, watermarkTag: "@" + me.username + " · RCR" });
      }
      default: return json({ ok: false, error: "Unknown action." });
    }
  } catch (e) { if (/no such table/i.test(String(e.message || e))) return notSetup(); throw e; }
}
