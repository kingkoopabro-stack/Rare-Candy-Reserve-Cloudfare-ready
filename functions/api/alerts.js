// /api/alerts — private Web Push alerts for Chris's iPhone (RCR Alerts PWA).
//
// GET  /api/alerts            → { ok, vapidPublicKey } (public key only;
//                               null until Cloudflare env is configured)
// POST /api/alerts            → actions:
//   { action:"subscribe", enroll_code, label, subscription }
//       Stores a push subscription in D1. Requires ALERTS_ENROLL_CODE
//       (Chris types it once in the PWA). Without the env var set,
//       subscribing is refused — this is never an open signup.
//   { action:"unsubscribe", endpoint }
//       Removes that endpoint. Knowing the endpoint is proof enough
//       (it is a long unguessable push-service URL).
//   { action:"send", title, body, url, tag }
//       Sends to every stored subscription. Requires header
//       Authorization: Bearer <ALERTS_ADMIN_TOKEN>. Automation (deposit /
//       order / inbox checks) calls this; Pushbullet on the Anbernic and
//       email carry the details, the lock-screen text stays vague.
//   { action:"list" }  (admin token) → labels + created dates, no endpoints.
//
// Cloudflare Pages env (Production + Preview, encrypted where secret):
//   ALERTS_ENROLL_CODE    secret — code Chris types in the PWA
//   ALERTS_ADMIN_TOKEN    secret — bearer token for automation sends
//   VAPID_PUBLIC_KEY      base64url P-256 public key
//   VAPID_PRIVATE_KEY_JWK secret — JSON JWK private key
//   VAPID_SUBJECT         e.g. mailto:kingkoopabro@gmail.com
// D1 binding DB (same database as the Community). The table is created
// at runtime if missing, and documented in schema.sql.
import { json, noDb, getDb, readJson } from "./_lib.js";
import { sendWebPush } from "./_webpush.js";

async function ensureTable(db) {
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS push_subscriptions (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       endpoint TEXT NOT NULL UNIQUE,
       p256dh TEXT NOT NULL,
       auth TEXT NOT NULL,
       label TEXT NOT NULL DEFAULT 'Chris iPhone',
       created_at INTEGER NOT NULL,
       last_seen_at INTEGER NOT NULL
     )`,
  ).run();
}

// Constant-time-ish compare so the enroll code / token can't be guessed
// byte-by-byte from response timing.
function secretEqual(a, b) {
  const x = String(a || "");
  const y = String(b || "");
  if (!x || !y || x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

function isAdmin(env, request) {
  const header = request.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  return secretEqual(token, env.ALERTS_ADMIN_TOKEN);
}

function validSubscription(sub) {
  if (!sub || typeof sub !== "object") return false;
  try {
    const url = new URL(String(sub.endpoint || ""));
    if (url.protocol !== "https:") return false;
  } catch { return false; }
  const keys = sub.keys || {};
  return typeof keys.p256dh === "string" && keys.p256dh.length > 40
    && typeof keys.auth === "string" && keys.auth.length >= 16;
}

export async function onRequestGet({ env }) {
  return json({
    ok: true,
    vapidPublicKey: env.VAPID_PUBLIC_KEY || null,
    enrollConfigured: Boolean(env.ALERTS_ENROLL_CODE),
  });
}

export async function onRequestPost({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const a = await readJson(request);
  const action = String(a.action || "");

  if (action === "subscribe") {
    if (!env.ALERTS_ENROLL_CODE) {
      return json({ ok: false, error: "enroll_not_configured", message: "Enrollment isn't set up on the server yet." }, 503);
    }
    if (!secretEqual(a.enroll_code, env.ALERTS_ENROLL_CODE)) {
      return json({ ok: false, error: "bad_code", message: "That enrollment code isn't right." }, 403);
    }
    if (!validSubscription(a.subscription)) {
      return json({ ok: false, error: "bad_subscription", message: "The phone didn't hand over a valid push subscription." }, 400);
    }
    await ensureTable(db);
    const now = Date.now();
    await db.prepare(
      `INSERT INTO push_subscriptions (endpoint, p256dh, auth, label, created_at, last_seen_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth,
         label = excluded.label, last_seen_at = excluded.last_seen_at`,
    ).bind(
      String(a.subscription.endpoint),
      String(a.subscription.keys.p256dh),
      String(a.subscription.keys.auth),
      String(a.label || "Chris iPhone").slice(0, 60),
      now, now,
    ).run();
    return json({ ok: true, message: "Alerts on for this phone." });
  }

  if (action === "unsubscribe") {
    const endpoint = String(a.endpoint || "");
    if (!endpoint) return json({ ok: false, error: "missing_endpoint" }, 400);
    await ensureTable(db);
    await db.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").bind(endpoint).run();
    return json({ ok: true });
  }

  if (action === "list" || action === "send") {
    if (!env.ALERTS_ADMIN_TOKEN) {
      return json({ ok: false, error: "admin_not_configured", message: "Admin token isn't set on the server yet." }, 503);
    }
    if (!isAdmin(env, request)) {
      return json({ ok: false, error: "unauthorized" }, 401);
    }
    await ensureTable(db);
    const { results } = await db.prepare(
      "SELECT id, endpoint, p256dh, auth, label, created_at, last_seen_at FROM push_subscriptions ORDER BY created_at ASC",
    ).all();
    const rows = results || [];

    if (action === "list") {
      return json({
        ok: true,
        subscriptions: rows.map((r) => ({
          id: r.id, label: r.label, created_at: r.created_at, last_seen_at: r.last_seen_at,
        })),
      });
    }

    // send
    const payload = {
      title: String(a.title || "RCR Alert").slice(0, 80),
      body: String(a.body || "Something needs your attention, Chris.").slice(0, 240),
      url: typeof a.url === "string" && a.url.startsWith("/") ? a.url.slice(0, 300) : "/alerts.html",
      tag: String(a.tag || "rcr-alert").slice(0, 60),
    };
    let sent = 0;
    let failed = 0;
    let removed = 0;
    for (const row of rows) {
      const sub = { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } };
      try {
        const result = await sendWebPush(sub, payload, env);
        if (result.ok) {
          sent++;
          await db.prepare("UPDATE push_subscriptions SET last_seen_at = ? WHERE id = ?")
            .bind(Date.now(), row.id).run();
        } else if (result.gone) {
          removed++;
          await db.prepare("DELETE FROM push_subscriptions WHERE id = ?").bind(row.id).run();
        } else {
          failed++;
        }
      } catch {
        failed++;
      }
    }
    return json({ ok: failed === 0, sent, failed, removed, total: rows.length });
  }

  return json({ ok: false, error: "unknown_action" }, 400);
}
