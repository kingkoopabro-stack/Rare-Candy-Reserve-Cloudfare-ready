// POST /api/page-image — upload ONE picture for a member's page
// drawer (Dec 30, 2026). The drawer's "Upload an image" flow
// posts the shrunk picture here; it lands in the same IMAGES
// bucket every other member picture uses (via putImage, which
// validates the type and size) and the absolute URL comes back
// ready to store as a page block's src (page blocks require an
// https:// src). Auth is the caller's device id, like every
// other member write on the site.
import { json, noDb, getDb, readJson, profileByDevice, putImage, imageUrl } from "./_lib.js";

export async function onRequestPost({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const body = await readJson(request);
  const me = await profileByDevice(db, body.device_id || "");
  if (!me) return json({ ok: false, error: "Create your account first." }, 401);
  const img = body.image || {};
  if (!img.dataBase64 || !img.mimeType) return json({ ok: false, error: "No picture was sent." }, 400);
  const saved = await putImage(env, "page-images", String(me.id), img, 2500000);
  if (!saved || !saved.key) {
    return json({ ok: false, error: (saved && saved.error) || "That picture could not be saved." }, 400);
  }
  return json({ ok: true, url: "https://rarecandyreserve.org" + imageUrl(saved.key) });
}
