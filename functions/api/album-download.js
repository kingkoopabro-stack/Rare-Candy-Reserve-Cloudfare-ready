// GET /api/album-download?item=<album-id>&exp=<unix>&sig=<hmac>
// Instant digital delivery for direct album sales (Chris, 2026-12-09).
// PayPal IPN (paypal-ipn.js) emails the buyer a signed link after a
// verified Completed payment; this endpoint verifies the HMAC and
// streams the album ZIP from the IMAGES R2 bucket under
// albums/<item>.zip. Honest limits / setup Chris must do once:
//   1. Cloudflare env ALBUM_DOWNLOAD_SECRET (long random, secret —
//      never in git/chat). Without it this endpoint refuses (503).
//   2. Upload each album ZIP to R2 IMAGES bucket as
//      albums/album-blooming-season.zip (etc). Until uploaded, a valid
//      link returns 404 "being prepared" — no fake instant claim.
//   3. PayPal IPN enabled on the account (see paypal-ipn.js header).
//      Cash App has no IPN: Chris confirms payment, then sends the
//      download email manually (same manual flow as cards).
// Links expire (7 days from IPN) and are per-buyer-email bound in the
// signature payload, so a leaked link dies on its own.
const ITEM_RE = /^(album|single)-[a-z0-9-]{3,60}$/;

async function hmacHex(secret, msg) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, "0")).join("");
}
export async function albumDownloadUrl(env, item, email, origin) {
  const exp = Math.floor(Date.now() / 1000) + 7 * 24 * 3600;
  const sig = await hmacHex(env.ALBUM_DOWNLOAD_SECRET, `${item}|${String(email).toLowerCase()}|${exp}`);
  return `${origin}/api/album-download?item=${encodeURIComponent(item)}&email=${encodeURIComponent(email)}&exp=${exp}&sig=${sig}`;
}

export async function onRequestGet({ env, request }) {
  if (!env.ALBUM_DOWNLOAD_SECRET) return new Response("Downloads not configured yet.", { status: 503 });
  const u = new URL(request.url);
  const item = String(u.searchParams.get("item") || "").toLowerCase();
  const email = String(u.searchParams.get("email") || "").toLowerCase();
  const exp = parseInt(u.searchParams.get("exp") || "0", 10);
  const sig = String(u.searchParams.get("sig") || "");
  if (!ITEM_RE.test(item) || !email || !exp || exp < Math.floor(Date.now() / 1000)) {
    return new Response("This download link has expired. Reply to your order email and we will send a fresh one.", { status: 410 });
  }
  const expect = await hmacHex(env.ALBUM_DOWNLOAD_SECRET, `${item}|${email}|${exp}`);
  if (sig.length !== expect.length || sig !== expect) return new Response("Invalid download link.", { status: 403 });
  if (!env.IMAGES) return new Response("Download storage not configured yet.", { status: 503 });
  const obj = await env.IMAGES.get(`albums/${item}.zip`);
  if (!obj) return new Response("Your album download is being prepared — reply to your order email and Chris will send it right over.", { status: 404 });
  return new Response(obj.body, {
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="${item}.zip"`,
      "cache-control": "private, no-store",
    },
  });
}
