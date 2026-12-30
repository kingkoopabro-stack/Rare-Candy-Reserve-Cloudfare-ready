// GET /api/media?post=<id>&device_id=&kind=image|video — the ONLY door
// to pay-locked originals (Dec 19, 2026).
//
// Originals live in the PRIVATE R2 bucket (binding VAULT — no r2.dev
// subdomain, no custom domain) under random UUID keys. This route:
//   1. resolves the caller from device_id,
//   2. allows ONLY the post's author, a buyer with a paid content_sales
//      row for this post, or the operator,
//   3. streams the object straight from the VAULT binding (no presigned
//      URLs, no R2 S3 keys stored anywhere, access revocable the moment
//      a sale row disappears),
//   4. answers Cache-Control: private, no-store + Vary: Cookie,
//      Authorization — the edge and shared browsers must never keep or
//      re-serve an unlocked copy to the next visitor.
// Everyone else gets 403 and learns nothing — not even whether the post
// has media. HTTP Range is supported so unlocked videos can seek.
import { getDb, noDb, profileByDevice, isOperator, viewerOwnsPost } from "./_lib.js";

export async function onRequestGet({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  if (!env.VAULT) return new Response("Locked media isn't switched on yet.", { status: 503 });
  const q = new URL(request.url).searchParams;
  const postId = Number(q.get("post") || 0);
  const kind = q.get("kind") === "video" ? "video" : q.get("kind") === "extra" ? "extra" : "image";
  const deny = () => new Response("Not found", { status: 404, headers: { "cache-control": "private, no-store" } });
  if (!postId) return deny();
  const me = await profileByDevice(db, q.get("device_id") || "");
  if (!me) return deny();
  let post = null;
  try {
    post = await db.prepare("SELECT id, profile_id, image_blob_key, video_blob_key, media_vault, extra_image_keys FROM posts WHERE id = ? LIMIT 1").bind(postId).first();
  } catch { return deny(); }
  if (!post) return deny();
  // Extra photos (Dec 25, 2026): kind=extra&idx=N serves the Nth extra
  // photo under exactly the same entitlement rules as the main image.
  let key = kind === "video" ? post.video_blob_key : post.image_blob_key;
  if (kind === "extra") {
    let extras = [];
    try { extras = JSON.parse(post.extra_image_keys || "[]"); } catch { extras = []; }
    const idx = Number(q.get("idx") || -1);
    key = Array.isArray(extras) && idx >= 0 && idx < extras.length ? extras[idx] : null;
  }
  // Only vault-held originals are served here. Public-bucket media keeps
  // flowing through /api/images exactly as before.
  if (!key || post.media_vault !== 1) return deny();
  const entitled = isOperator(env, me) || (await viewerOwnsPost(db, post, me));
  if (!entitled) return new Response("Locked — buy it from the seller to unlock.", { status: 403, headers: { "cache-control": "private, no-store", "vary": "Cookie, Authorization" } });
  const range = request.headers.get("range");
  const obj = range ? await env.VAULT.get(key, { range: request.headers }) : await env.VAULT.get(key);
  if (!obj) return deny();
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("cache-control", "private, no-store");
  headers.set("vary", "Cookie, Authorization");
  headers.set("accept-ranges", "bytes");
  if (range && obj.range) {
    const end = obj.range.offset + obj.range.length - 1;
    headers.set("content-range", `bytes ${obj.range.offset}-${end}/${obj.size}`);
    headers.set("content-length", String(obj.range.length));
    return new Response(obj.body, { status: 206, headers });
  }
  return new Response(obj.body, { headers });
}
