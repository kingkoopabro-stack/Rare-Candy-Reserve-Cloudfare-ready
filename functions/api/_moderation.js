// Admin safety flags — staged Dec 10 2026, NOT live until Chris taps push
// + migration. One queue for everything noteworthy: nudity detections,
// off-site sale attempts, member reports, anything admins/Chris must see.
// Flags are review items, never auto-punishment. Table is also in
// profile-studio-migration.sql; created lazily here so a missing
// migration fails soft instead of breaking messaging.
import { nowMs, notifyTeam } from "./_lib.js";

export const SELF_DESTRUCT_MS = 5 * 3600 * 1000;
export const NUDITY_THRESHOLD = 0.75;

const OFFSITE_SIGNALS = [
  ["other-app", /\b(telegram|whatsapp|signal app|snapchat|kik|discord dm|instagram dm|ig dm)\b/i],
  ["direct-contact", /\b(text|call|email) me (at|on)\b/i],
  ["leave-platform", /\b(off[- ]?site|off[- ]?platform|outside (the )?(site|app|platform)|take (this|it) (off|outside)|move (this|it) (off|to)|avoid (the )?(fee|fees|cut|street cut)|dodge (the )?(fee|cut)|no (fee|fees) if)\b/i],
  ["contact-detail", /(\$[a-z][a-z0-9_]{2,}|\b\d{3}[-. ]\d{3}[-. ]\d{4}\b|[\w.+-]+@[\w-]+\.[\w.]+)/i],
];
const SALE_CONTEXT = /\b(pay|paid|buy|sell|sale|price|deal|order|ship|send (me )?(the )?money|\$\s?\d|offer)\b/i;

// Ordinary on-site payment talk is not flagged alone; it takes a
// move-off-platform signal tied to a sale.
export function detectOffsiteSale(text) {
  const t = String(text || ""), reasons = [];
  for (const [name, re] of OFFSITE_SIGNALS) if (re.test(t)) reasons.push(name);
  const strong = reasons.includes("leave-platform") || reasons.includes("other-app");
  const flagged = strong || (reasons.length > 0 && SALE_CONTEXT.test(t));
  return { flagged, reasons: flagged ? reasons : [], severity: !flagged ? "none" : strong ? "high" : "medium" };
}

// score comes from the nudity-detector provider wired at publish
// (scan hook in moderation.js). No score = pending, never a claim.
export function classifyNudity(input = {}) {
  const score = Number(input.score);
  const legalSale = !!(input.saleRecordId || input.catalogueId || input.ppvPurchaseId);
  const idVerified = !!input.sellerIdVerified && !!input.adultEnabled;
  if (!Number.isFinite(score))
    return { detected: false, action: "pending-scan", severity: "none", legalSale, idVerified,
      note: "No detector score yet — scan pending, nothing claimed." };
  if (score < (input.threshold || NUDITY_THRESHOLD))
    return { detected: false, action: "allow", severity: "none", legalSale, idVerified, note: "Below nudity threshold." };
  if (legalSale && idVerified)
    return { detected: true, action: "flag-admin", severity: "low", legalSale: true, idVerified: true,
      note: "Nudity detected in a legal sale by an ID-verified adult seller — listed for admin review." };
  return { detected: true, action: "hold-and-flag-admin", severity: "high", legalSale, idVerified,
    note: "Nudity detected without a verified legal sale — held for admin review." };
}

export async function ensureFlags(db) {
  await db.prepare(
    `CREATE TABLE IF NOT EXISTS admin_flags (
       id INTEGER PRIMARY KEY AUTOINCREMENT,
       kind TEXT NOT NULL,            -- nudity | offsite-sale | report | noteworthy
       severity TEXT NOT NULL DEFAULT 'medium', -- low | medium | high | critical
       status TEXT NOT NULL DEFAULT 'open',     -- open | reviewed | dismissed
       subject_profile_id INTEGER, reporter_profile_id INTEGER,
       context_type TEXT NOT NULL DEFAULT '',   -- dm | post | catalogue | ppv | profile | upload
       context_id INTEGER, detail TEXT NOT NULL DEFAULT '',
       legal_sale INTEGER NOT NULL DEFAULT 0, id_verified INTEGER NOT NULL DEFAULT 0,
       dedupe_key TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL DEFAULT 0,
       reviewed_by INTEGER, reviewed_at INTEGER)`,
  ).run();
  await db.prepare("CREATE INDEX IF NOT EXISTS idx_admin_flags_status ON admin_flags (status, severity, created_at)").run();
}

// Insert one flag (deduped while open) and ping the team for
// medium+ severity. Low severity (verified legal sale) is panel-only.
export async function raiseAdminFlag(db, actor, flag) {
  try {
    await ensureFlags(db);
    const dedupeKey = flag.dedupeKey || `${flag.kind}:${flag.contextType || ""}:${flag.contextId || ""}:${flag.subjectProfileId || ""}`;
    const open = await db.prepare(
      "SELECT id FROM admin_flags WHERE dedupe_key = ? AND status = 'open' LIMIT 1",
    ).bind(dedupeKey).first();
    if (open) return { id: open.id, deduped: true };
    const r = await db.prepare(
      `INSERT INTO admin_flags (kind, severity, status, subject_profile_id, reporter_profile_id,
         context_type, context_id, detail, legal_sale, id_verified, dedupe_key, created_at)
       VALUES (?, ?, 'open', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(flag.kind, flag.severity || "medium", flag.subjectProfileId || null,
      actor ? actor.id : null, flag.contextType || "", flag.contextId || null,
      String(flag.detail || "").slice(0, 500), flag.legalSale ? 1 : 0,
      flag.idVerified ? 1 : 0, dedupeKey, nowMs()).run();
    const id = r.meta ? r.meta.last_row_id : null;
    const rank = { low: 1, medium: 2, high: 3, critical: 4 }[flag.severity || "medium"] || 2;
    if (rank >= 2 && actor)
      await notifyTeam(db, actor,
        `⚠ Admin flag (${flag.kind}, ${flag.severity || "medium"}): ${String(flag.detail || "").slice(0, 120)}`,
        "#/team", id);
    return { id, deduped: false };
  } catch { return { id: null, deduped: false, error: "flags-not-set-up" }; }
}
