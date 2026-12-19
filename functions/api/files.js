// GET /api/files?key= — downloads a 3D print file attached to a creator
// post. Serves R2 objects under the "3d/" prefix only (the IMAGES bucket
// also holds photos, which are served by /api/images instead). Age gate:
// the caller must be age-verified — 3D print files on creator posts are
// adult-area content. The response is a download (Content-Disposition:
// attachment) with the original filename.
export async function onRequestGet({ env, request }) {
  const q = new URL(request.url).searchParams;
  const key = q.get("key") || "";
  if (!key || !key.startsWith("3d/") || key.includes("..")) {
    return new Response("Not found", { status: 404 });
  }
  if (!env.IMAGES) return new Response("File storage is being set up", { status: 503 });
  const db = env.DB || null;
  if (db) {
    const deviceId = q.get("device_id") || "";
    if (!deviceId) return new Response("Age-verified members only", { status: 403 });
    const me = await db.prepare("SELECT id, age_verified, is_operator FROM profiles WHERE device_id = ? LIMIT 1").bind(deviceId).first();
    if (!me || me.age_verified !== 1) return new Response("Age-verified members only", { status: 403 });
    // Pay-locked posts (Dec 19, 2026): when this file belongs to a
    // pay-locked post, age verification alone is NOT enough — the caller
    // must be the author, a paid buyer, or the operator. Files on free
    // posts keep the age gate only, exactly as before.
    try {
      const post = await db.prepare("SELECT id, profile_id, pay_unlock, price_cents FROM posts WHERE file_blob_key = ? LIMIT 1").bind(key).first();
      if (post && post.pay_unlock === 1 && (post.price_cents ?? 0) > 0 && me.id !== post.profile_id && me.is_operator !== 1) {
        const sale = await db.prepare("SELECT id FROM content_sales WHERE post_id = ? AND buyer_id = ? LIMIT 1").bind(post.id, me.id).first();
        if (!sale) return new Response("Locked — buy it from the seller to unlock.", { status: 403, headers: { "cache-control": "private, no-store" } });
      }
    } catch { /* posts/sales tables not there yet — age gate still applies */ }
  }
  const obj = await env.IMAGES.get(key);
  if (!obj) return new Response("Not found", { status: 404 });
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  const fileName = key.split("/").pop() || "print-file";
  headers.set("content-disposition", `attachment; filename="${fileName.replace(/"/g, "")}"`);
  headers.set("cache-control", "private, max-age=3600");
  return new Response(obj.body, { headers });
}
