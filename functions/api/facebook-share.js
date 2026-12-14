// /api/facebook-share — Heart Rise / Rare Candy Reserve "works with
// Facebook" helper (staged, Dec 13 2026). Ally, not competitor.
//
// What this endpoint does:
//   GET  ?url=<site url>&kind=profile|listing|music|page
//        -> builds the OFFICIAL Facebook share-dialog URL
//           (https://www.facebook.com/sharer/sharer.php?u=...) plus
//           our Page links and the Marketplace create deep link.
//   GET  ?action=queue&device_id=<id>
//        -> lists the member's saved cross-post DRAFTS (our DB only).
//   POST { action:"build_share", url }
//        -> same share-URL builder, for long URLs.
//   POST { action:"queue_draft", device_id, kind, title, body, url,
//          price, photo_urls[] }
//        -> saves a cross-post draft for the MANUAL Marketplace flow.
//   POST { action:"mark_posted", device_id, draft_id }
//   POST { action:"discard_draft", device_id, draft_id }
//        -> member bookkeeping after they post it themselves.
//
// What it NEVER does:
//   - Post, like, follow, friend, or message on Facebook. There is
//     no server-side posting here and no Facebook token is accepted,
//     stored, or used — a request carrying one is rejected outright.
//     Sharing/posting happens only on the member's tap, in
//     Facebook's own dialog / Marketplace flow.
//   - Scrape Facebook or fake engagement of any kind.
//
// Env (Cloudflare Pages, Production AND Preview):
//   FACEBOOK_APP_ID  (optional) Meta app ID. It is a public
//                    identifier (it ships in the browser SDK init),
//                    so GET returns it for the login button hook.
//                    The app SECRET must never be set for this file
//                    or sent to the browser; if a future login flow
//                    verifies tokens server-side, the secret lives
//                    only in env and is read only there.
//   DB               (optional) D1 binding. Without it, or before
//                    the migration below runs, queue_draft returns
//                    the sanitized draft with queued:false instead
//                    of failing — the manual flow still works.
//
// Migration (run once, Chris's tap — not run by this file):
//   CREATE TABLE IF NOT EXISTS facebook_crosspost_drafts (
//     id INTEGER PRIMARY KEY AUTOINCREMENT,
//     profile_id INTEGER NOT NULL,
//     kind TEXT NOT NULL DEFAULT 'listing',
//     title TEXT NOT NULL DEFAULT '',
//     body TEXT NOT NULL DEFAULT '',
//     url TEXT NOT NULL DEFAULT '',
//     price REAL,
//     photo_urls TEXT NOT NULL DEFAULT '[]',
//     status TEXT NOT NULL DEFAULT 'draft',  -- draft|posted|discarded
//     created_at INTEGER NOT NULL,
//     updated_at INTEGER NOT NULL
//   );
//   CREATE INDEX IF NOT EXISTS idx_fb_drafts_profile
//     ON facebook_crosspost_drafts(profile_id, status, created_at);
import { json, getDb, readJson, profileByDevice } from "./_lib.js";

const SITE_ORIGIN = "https://rarecandyreserve.org";
const SHARER = "https://www.facebook.com/sharer/sharer.php";
const MARKETPLACE_CREATE = "https://www.facebook.com/marketplace/create/item";

// Exact Page URLs already used across the site. Vita Nova has no
// confirmed Page URL anywhere in the site yet — left empty until
// Chris supplies it (env FACEBOOK_VITA_NOVA_PAGE_URL can fill it
// without a code change). Never guess a handle.
function pages(env) {
  const vitaNova = String(env.FACEBOOK_VITA_NOVA_PAGE_URL || "").trim();
  return [
    { label: "A Steady Heart", url: "https://facebook.com/ASteadyheartmusic" },
    { label: "Rare Candy Reserve", url: "https://www.facebook.com/RareCandyReserve" },
    ...( /^https:\/\/(www\.)?facebook\.com\//.test(vitaNova)
      ? [{ label: "Vita Nova", url: vitaNova }]
      : [] ),
  ];
}

const POSITIONING =
  "Heart Rise and Rare Candy Reserve work with Facebook — an ally, not a competitor. " +
  "Share your profile, listings, and music to Facebook whenever you choose; nothing is ever posted for you.";

// Only our own site (or a relative path on it) is shareable through
// this builder — it exists for member profiles, listings, and music,
// not as a general-purpose share proxy for arbitrary URLs.
function shareableUrl(input) {
  const raw = String(input || "").trim().slice(0, 2000);
  if (!raw) return "";
  let url;
  try {
    url = new URL(raw, SITE_ORIGIN + "/");
  } catch {
    return "";
  }
  if (url.protocol !== "https:") return "";
  const host = url.hostname.toLowerCase();
  if (host !== "rarecandyreserve.org" && host !== "www.rarecandyreserve.org") return "";
  return url.toString();
}

function buildShare(input) {
  const url = shareableUrl(input);
  if (!url) return null;
  // Only `u` is supported by the share dialog; Facebook reads the
  // title/description/image from the page's Open Graph tags.
  return { url, share_url: SHARER + "?u=" + encodeURIComponent(url) };
}

function cleanText(value, max) {
  return String(value == null ? "" : value).replace(/\0/g, "").trim().slice(0, max);
}

function cleanDraft(body) {
  const kind = ["listing", "profile", "music", "page"].includes(body.kind) ? body.kind : "listing";
  const priceNum = Number(body.price);
  // Photos may live on the images CDN, so https photo URLs are kept
  // as-is (they are only ever shown back to the seller); the shared
  // listing URL above stays restricted to our own site.
  const photoUrls = Array.isArray(body.photo_urls)
    ? body.photo_urls
        .map((u) => String(u || "").trim().slice(0, 2000))
        .filter((u) => /^https:\/\//i.test(u))
        .slice(0, 10)
    : [];
  return {
    kind,
    title: cleanText(body.title, 200),
    body: cleanText(body.body, 5000),
    url: shareableUrl(body.url),
    price: Number.isFinite(priceNum) && priceNum > 0 ? Math.round(priceNum * 100) / 100 : null,
    photo_urls: photoUrls,
  };
}

// A Facebook token must never reach this endpoint. If one shows up,
// reject the whole request rather than silently dropping the field,
// so a future client bug can't quietly start shipping tokens around.
function carriesToken(body) {
  return Object.keys(body || {}).some((k) =>
    /^(access_?token|fb_?token|facebook_?token|token|app_?secret|secret)$/i.test(k) &&
    body[k] != null && String(body[k]).length > 0);
}

const TOKEN_REJECTION = {
  ok: false,
  error: "tokens_not_accepted",
  message: "This endpoint never accepts Facebook tokens. Sharing happens in Facebook's own dialog, on your tap.",
};

async function requireProfile(env, deviceId) {
  const db = getDb(env);
  if (!db) return { db: null, profile: null };
  const profile = await profileByDevice(db, String(deviceId || ""));
  return { db, profile };
}

function shapeDraft(row) {
  let photoUrls = [];
  try { photoUrls = JSON.parse(row.photo_urls || "[]"); } catch { photoUrls = []; }
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    body: row.body,
    url: row.url,
    price: row.price,
    photo_urls: Array.isArray(photoUrls) ? photoUrls : [],
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
    marketplace_create_url: MARKETPLACE_CREATE,
  };
}

export async function onRequestGet({ env, request }) {
  const params = new URL(request.url).searchParams;
  const appId = String(env.FACEBOOK_APP_ID || "").trim();
  const base = {
    ok: true,
    positioning: POSITIONING,
    pages: pages(env),
    marketplace_create_url: MARKETPLACE_CREATE,
    // Public identifier only; login stays "coming soon" in the UI
    // until this is set AND the Meta app is approved.
    facebook_app_id: /^\d{5,}$/.test(appId) ? appId : null,
    login_configured: /^\d{5,}$/.test(appId),
  };

  if (params.get("action") === "queue") {
    const { db, profile } = await requireProfile(env, params.get("device_id"));
    if (!db || !profile) {
      return json({ ...base, drafts: [], queue_available: false,
        note: "Draft queue needs a signed-in member and the database; the manual Marketplace flow works without it." });
    }
    try {
      const { results } = await db.prepare(
        "SELECT * FROM facebook_crosspost_drafts WHERE profile_id = ? AND status = 'draft' ORDER BY created_at DESC LIMIT 50",
      ).bind(profile.id).all();
      return json({ ...base, drafts: (results || []).map(shapeDraft), queue_available: true });
    } catch (e) {
      if (/no such table/i.test(String((e && e.message) || e))) {
        return json({ ...base, drafts: [], queue_available: false,
          note: "Draft queue table isn't migrated yet; the manual Marketplace flow works without it." });
      }
      throw e;
    }
  }

  const kind = cleanText(params.get("kind"), 20) || "page";
  const built = buildShare(params.get("url") || SITE_ORIGIN + "/community.html");
  if (!built) {
    return json({ ok: false, error: "url_not_shareable",
      message: "Only rarecandyreserve.org pages can be shared through this builder." }, 400);
  }
  return json({ ...base, kind, ...built });
}

export async function onRequestPost({ env, request }) {
  const body = await readJson(request);
  if (carriesToken(body)) return json(TOKEN_REJECTION, 400);
  const action = cleanText(body.action, 40);

  if (action === "build_share") {
    const built = buildShare(body.url);
    if (!built) {
      return json({ ok: false, error: "url_not_shareable",
        message: "Only rarecandyreserve.org pages can be shared through this builder." }, 400);
    }
    return json({ ok: true, positioning: POSITIONING, ...built });
  }

  if (action === "queue_draft") {
    const draft = cleanDraft(body);
    if (!draft.title && !draft.body) {
      return json({ ok: false, error: "empty_draft",
        message: "Give the draft a title or some listing text first." }, 400);
    }
    const { db, profile } = await requireProfile(env, body.device_id);
    if (!db || !profile) {
      // Stub behaviour: hand the sanitized draft back so the client
      // can still run the manual copy/paste flow right now.
      return json({ ok: true, queued: false, draft,
        marketplace_create_url: MARKETPLACE_CREATE,
        note: "Not saved (sign in / database needed) — copy the text and post it in Marketplace yourself whenever you're ready. Nothing was posted to Facebook." });
    }
    const now = Date.now();
    try {
      const result = await db.prepare(
        `INSERT INTO facebook_crosspost_drafts
           (profile_id, kind, title, body, url, price, photo_urls, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)`,
      ).bind(profile.id, draft.kind, draft.title, draft.body, draft.url,
             draft.price, JSON.stringify(draft.photo_urls), now, now).run();
      return json({ ok: true, queued: true,
        draft: { id: result?.meta?.last_row_id ?? null, ...draft, status: "draft" },
        marketplace_create_url: MARKETPLACE_CREATE,
        note: "Draft saved on Heart Rise only. Open Marketplace and post it yourself when you're ready — nothing was posted to Facebook." });
    } catch (e) {
      if (/no such table/i.test(String((e && e.message) || e))) {
        return json({ ok: true, queued: false, draft,
          marketplace_create_url: MARKETPLACE_CREATE,
          note: "Draft queue table isn't migrated yet, so this wasn't saved — the manual Marketplace flow still works. Nothing was posted to Facebook." });
      }
      throw e;
    }
  }

  if (action === "mark_posted" || action === "discard_draft") {
    const draftId = Math.round(Number(body.draft_id) || 0);
    if (draftId <= 0) return json({ ok: false, error: "missing_draft" }, 400);
    const { db, profile } = await requireProfile(env, body.device_id);
    if (!db || !profile) {
      return json({ ok: false, error: "sign_in_required",
        message: "Sign in to manage your cross-post drafts." }, 401);
    }
    const status = action === "mark_posted" ? "posted" : "discarded";
    try {
      await db.prepare(
        "UPDATE facebook_crosspost_drafts SET status = ?, updated_at = ? WHERE id = ? AND profile_id = ?",
      ).bind(status, Date.now(), draftId, profile.id).run();
      return json({ ok: true, draft_id: draftId, status,
        note: status === "posted"
          ? "Marked as posted by you on Marketplace. Sold it here first? Keep both listings in sync."
          : "Draft discarded. Nothing was posted to Facebook." });
    } catch (e) {
      if (/no such table/i.test(String((e && e.message) || e))) {
        return json({ ok: false, error: "queue_not_migrated",
          message: "Draft queue table isn't migrated yet." }, 503);
      }
      throw e;
    }
  }

  return json({ ok: false, error: "unknown_action",
    message: "Use build_share, queue_draft, mark_posted, or discard_draft." }, 400);
}
