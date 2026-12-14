// /api/instagram-embed — Heart Rise / Rare Candy Reserve "works with
// Instagram" helper (staged, Dec 13 2026). Ally, not competitor:
// Facebook and Instagram stay the social home; Heart Rise is the
// teaching layer that links back to them.
//
// What this endpoint does:
//   GET  ?url=<instagram post/reel url>
//        -> validates the URL, returns the canonical permalink, the
//           OFFICIAL embed blockquote HTML, and the embed.js URL.
//   POST { url }  -> same, for long URLs.
//   GET  (no url) -> positioning + the @steadyheartmusic profile link.
//
// What it NEVER does:
//   - Scrape Instagram. It never fetches instagram.com pages, never
//     downloads or re-hosts media, never reads follower counts.
//     The only outbound call it can ever make is Meta's official
//     oEmbed endpoint (graph.facebook.com/…/instagram_oembed), and
//     only when a token is configured in env (see below).
//   - Accept or store an Instagram/Meta token from a request — a
//     request carrying one is rejected outright, same as
//     /api/facebook-share.
//   - Like, follow, comment, or post. There is no write path to
//     Instagram here at all; engagement happens in Instagram's own
//     player, on the visitor's tap.
//
// Env (Cloudflare Pages, Production AND Preview):
//   INSTAGRAM_OEMBED_TOKEN  (optional) Meta app access token
//                    ("<app-id>|<app-secret>") for the official
//                    oEmbed lookup, which returns embed HTML +
//                    author name for a public post. Server-side
//                    only — never sent to the browser, never logged.
//                    Without it, oembed.configured is false and the
//                    client-side official embed (blockquote +
//                    embed.js) still works fully; oEmbed metadata
//                    is a nice-to-have, not a dependency.
//   INSTAGRAM_HANDLE (optional) overrides the profile handle below
//                    without a code change, once Chris confirms the
//                    exact spelling.
import { json, readJson } from "./_lib.js";

const EMBED_SCRIPT = "https://www.instagram.com/embed.js";
const OEMBED_ENDPOINT = "https://graph.facebook.com/v21.0/instagram_oembed";
// Supplied by Chris Dec 13; confirm spelling before live (shop email
// is "asteadyheartmusic"). Env INSTAGRAM_HANDLE wins over this.
const DEFAULT_HANDLE = "steadyheartmusic";

const POSITIONING =
  "Heart Rise and Rare Candy Reserve work with Instagram and Facebook — allies, not competitors. " +
  "Your posts stay on Instagram in Instagram's own player; Heart Rise is where the teaching happens.";

function cleanText(value, max) {
  return String(value == null ? "" : value).replace(/\0/g, "").trim().slice(0, max);
}

// Mirror of parseInstagramUrl in assets/js/instagram-ally.js — keep
// the two in sync. Only https instagram.com /p/, /reel/, /reels/,
// /tv/ (optionally username-prefixed) validate; tracking params are
// stripped into the canonical permalink Instagram's embed expects.
function parseInstagramUrl(input) {
  const raw = cleanText(input, 2000);
  if (!raw) return null;
  let url;
  try { url = new URL(raw); } catch { return null; }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase();
  if (host !== "instagram.com" && host !== "www.instagram.com") return null;
  let parts = url.pathname.split("/").filter(Boolean);
  let username = "";
  if (parts.length === 3 && ["p", "reel", "reels", "tv"].includes(parts[1])) {
    username = parts[0];
    parts = parts.slice(1);
  }
  if (parts.length !== 2) return null;
  const kind = parts[0];
  if (!["p", "reel", "reels", "tv"].includes(kind)) return null;
  const code = parts[1];
  if (!/^[A-Za-z0-9_-]{5,30}$/.test(code)) return null;
  if (username && !/^[A-Za-z0-9._]{1,30}$/.test(username)) username = "";
  const canonicalKind = kind === "reels" ? "reel" : kind;
  return {
    kind: canonicalKind === "p" ? "post" : canonicalKind,
    code,
    username,
    canonical: `https://www.instagram.com/${canonicalKind}/${code}/`,
  };
}

function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

// The documented official embed blockquote (data-instgrm-version=14,
// as Instagram's own Embed dialog emits). Inner link = fallback if
// embed.js is blocked. The script tag is returned separately so the
// page loads embed.js once, lazily — never inline per embed.
function buildEmbedHtml(parsed) {
  const label = parsed.kind === "reel" ? "reel" : parsed.kind === "tv" ? "video" : "post";
  return `<blockquote class="instagram-media" data-instgrm-permalink="${esc(parsed.canonical)}" data-instgrm-version="14">` +
    `<a href="${esc(parsed.canonical)}" target="_blank" rel="noopener noreferrer">` +
    `View this ${label} on Instagram${parsed.username ? ` by @${esc(parsed.username)}` : ""}</a></blockquote>`;
}

function profile(env) {
  const handle = cleanText(env.INSTAGRAM_HANDLE, 30).replace(/^@/, "") || DEFAULT_HANDLE;
  if (!/^[A-Za-z0-9._]{1,30}$/.test(handle)) return null;
  return { handle, url: `https://www.instagram.com/${handle}/` };
}

// Official oEmbed hook (stub until INSTAGRAM_OEMBED_TOKEN is set).
// When configured, asks Meta — not instagram.com — for the embed
// metadata of this one public post. Failure is soft: the client
// embed works regardless, so oEmbed errors never fail the request.
async function oembedHook(env, canonical) {
  const token = String(env.INSTAGRAM_OEMBED_TOKEN || "").trim();
  if (!token) {
    return {
      configured: false,
      note: "Set INSTAGRAM_OEMBED_TOKEN (Meta app token, server-side only) to enable official oEmbed metadata. The embed works without it.",
    };
  }
  try {
    const url = `${OEMBED_ENDPOINT}?url=${encodeURIComponent(canonical)}&omitscript=true&access_token=${encodeURIComponent(token)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return { configured: true, ok: false, status: res.status };
    const data = await res.json();
    return {
      configured: true,
      ok: true,
      author_name: cleanText(data.author_name, 120),
      provider_name: cleanText(data.provider_name, 60),
      // Meta's own embed HTML for this post; omitscript=true above
      // keeps embed.js loading under our control, once per page.
      html: typeof data.html === "string" ? data.html.slice(0, 20000) : "",
    };
  } catch {
    return { configured: true, ok: false, status: 0 };
  }
}

// A Meta/Instagram token must never arrive in a request (same rule
// as facebook-share.js): reject loudly instead of dropping silently.
function carriesToken(body) {
  return Object.keys(body || {}).some((k) =>
    /^(access_?token|ig_?token|instagram_?token|token|app_?secret|secret)$/i.test(k) &&
    body[k] != null && String(body[k]).length > 0);
}

const TOKEN_REJECTION = {
  ok: false,
  error: "tokens_not_accepted",
  message: "This endpoint never accepts Instagram or Meta tokens. Embedding uses Instagram's official player.",
};

async function build(env, input) {
  const parsed = parseInstagramUrl(input);
  if (!parsed) {
    return json({ ok: false, error: "url_not_embeddable",
      message: "Paste a public Instagram post or reel link (instagram.com/p/… or /reel/…). Stories, private posts, and profile links can't be embedded." }, 400);
  }
  return json({
    ok: true,
    positioning: POSITIONING,
    kind: parsed.kind,
    code: parsed.code,
    username: parsed.username || null,
    canonical_url: parsed.canonical,
    embed_html: buildEmbedHtml(parsed),
    embed_script_url: EMBED_SCRIPT,
    profile: profile(env),
    oembed: await oembedHook(env, parsed.canonical),
  });
}

export async function onRequestGet({ env, request }) {
  const params = new URL(request.url).searchParams;
  const url = params.get("url");
  if (!url) {
    return json({
      ok: true,
      positioning: POSITIONING,
      profile: profile(env),
      embed_script_url: EMBED_SCRIPT,
      usage: "GET /api/instagram-embed?url=<instagram post or reel url>",
    });
  }
  return build(env, url);
}

export async function onRequestPost({ env, request }) {
  const body = await readJson(request);
  if (carriesToken(body)) return json(TOKEN_REJECTION, 400);
  return build(env, body.url);
}
