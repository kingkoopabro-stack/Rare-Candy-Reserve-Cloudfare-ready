// Admin safety panel API — staged Dec 10 2026, NOT live until Chris taps
// push + migration. Team only (operator/admin/mod — Chris included).
// GET  ?device_id=            → open flags, severity first (the panel)
// POST {device_id, action:"resolve", flag_id, status}  → reviewed/dismissed
// POST {action:"nudity-scan", ...} → detector-provider hook: score +
//      seller/sale context in, classification + admin flag out. Auth:
//      team device, or x-scan-secret header matching env
//      MODERATION_SCAN_SECRET (set when the detector is wired).
// Every nudity detection lands in the panel showing legal-sale +
// ID-verified status; unverified detections return hold=true so the
// caller keeps the content hidden until an admin reviews it.
import { json, noDb, getDb, readJson, profileByDevice, roleOf, isTeamRole, iso } from "./_lib.js";
import { classifyNudity, ensureFlags, raiseAdminFlag } from "./_moderation.js";

export async function onRequestGet({ env, request }) {
  const db = getDb(env); if (!db) return noDb();
  const me = await profileByDevice(db, new URL(request.url).searchParams.get("device_id") || "");
  if (!me || !isTeamRole(roleOf(me))) return json({ ok: false, error: "Admins only.", flags: [] });
  try {
    await ensureFlags(db);
    const { results } = await db.prepare(
      `SELECT f.*, s.username AS subject_username, r.username AS reporter_username
       FROM admin_flags f
       LEFT JOIN profiles s ON s.id = f.subject_profile_id
       LEFT JOIN profiles r ON r.id = f.reporter_profile_id
       ORDER BY CASE f.status WHEN 'open' THEN 0 ELSE 1 END,
         CASE f.severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
         f.created_at DESC LIMIT 200`,
    ).all();
    return json({ ok: true, flags: (results || []).map((f) => ({
      id: f.id, kind: f.kind, severity: f.severity, status: f.status,
      subject_profile_id: f.subject_profile_id, subject_username: f.subject_username || null,
      reporter_username: f.reporter_username || null,
      context_type: f.context_type, context_id: f.context_id, detail: f.detail,
      legal_sale: f.legal_sale === 1, id_verified: f.id_verified === 1,
      created_at: iso(f.created_at), reviewed_at: iso(f.reviewed_at ?? null),
    })) });
  } catch { return json({ ok: true, flags: [], note: "Flags table not set up yet." }); }
}

export async function onRequestPost({ env, request }) {
  const db = getDb(env); if (!db) return noDb();
  const a = await readJson(request);
  const me = a.device_id ? await profileByDevice(db, String(a.device_id)) : null;
  const team = me && isTeamRole(roleOf(me));

  if (a.action === "nudity-scan") {
    const secretOk = env.MODERATION_SCAN_SECRET &&
      request.headers.get("x-scan-secret") === env.MODERATION_SCAN_SECRET;
    if (!team && !secretOk) return json({ ok: false, error: "Scan hook not authorized." });
    // Seller ID/adult status is read server-side, never trusted from caller.
    let sellerIdVerified = false, adultEnabled = false;
    const sellerId = Number(a.seller_id || 0) || null;
    if (sellerId) {
      try {
        const p = await db.prepare("SELECT age_verified FROM profiles WHERE id = ? LIMIT 1").bind(sellerId).first();
        sellerIdVerified = !!(p && p.age_verified === 1);
        const c = await db.prepare("SELECT enabled FROM creator_adult WHERE profile_id = ? LIMIT 1").bind(sellerId).first();
        adultEnabled = !!(c && c.enabled === 1);
      } catch { /* tables pending — treated as unverified, the safe side */ }
    }
    const verdict = classifyNudity({ score: a.score, sellerIdVerified, adultEnabled,
      catalogueId: a.catalogue_id, ppvPurchaseId: a.ppv_purchase_id, saleRecordId: a.sale_record_id });
    let flag = null;
    if (verdict.detected) {
      flag = await raiseAdminFlag(db, me, {
        kind: "nudity", severity: verdict.severity, subjectProfileId: sellerId,
        contextType: String(a.context_type || "upload").slice(0, 30),
        contextId: Number(a.context_id || 0) || null,
        detail: verdict.note, legalSale: verdict.legalSale, idVerified: verdict.idVerified,
        dedupeKey: `nudity:${a.context_type || "upload"}:${a.context_id || ""}:${sellerId || ""}`,
      });
    }
    return json({ ok: true, ...verdict, hold: verdict.action === "hold-and-flag-admin", flag_id: flag ? flag.id : null });
  }

  if (!team) return json({ ok: false, error: "Admins only." });
  if (a.action === "resolve") {
    const status = a.status === "dismissed" ? "dismissed" : "reviewed";
    try {
      await ensureFlags(db);
      await db.prepare("UPDATE admin_flags SET status = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?")
        .bind(status, me.id, Date.now(), Number(a.flag_id || 0)).run();
      return json({ ok: true, status });
    } catch { return json({ ok: false, error: "Flags table not set up yet." }); }
  }
  if (a.action === "note") { // anything noteworthy an admin spots by hand
    const flag = await raiseAdminFlag(db, me, {
      kind: "noteworthy", severity: ["low", "medium", "high", "critical"].includes(a.severity) ? a.severity : "medium",
      subjectProfileId: Number(a.subject_profile_id || 0) || null,
      contextType: String(a.context_type || "").slice(0, 30),
      contextId: Number(a.context_id || 0) || null,
      detail: String(a.detail || "").slice(0, 500),
      dedupeKey: `noteworthy:${Date.now()}:${me.id}`,
    });
    return json({ ok: true, flag_id: flag.id });
  }
  return json({ ok: false, error: "Unknown action." });
}
