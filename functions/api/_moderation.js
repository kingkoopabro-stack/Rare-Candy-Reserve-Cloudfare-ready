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

// OFF-SITE BLOCK (Dec 19, 2026 — Chris: "like eBay and Mercari does").
// The detector above only FLAGS for review. This gate is what callers
// use BEFORE saving a message/comment: a STRONG signal (explicit
// leave-platform language or naming another chat app) BLOCKS the send
// and the sender sees the warning; softer signals (a lone phone
// number / handle / email, or "text me at") still just flag, so an
// innocent message never gets eaten. Every block is ALSO raised as an
// admin flag, so repeats are visible in the queue even though the
// message itself never landed. The warning copy is deliberately about
// protection, not punishment — it never mentions fees being dodged.
export const OFFSITE_WARNING = "Heads up — that message looks like it's moving a sale off Rare Candy Reserve, so it wasn't sent. Keeping sales on the site is what protects both sides: the sale is recorded, the seller's payout is covered, and there's a trail if anything goes wrong. Please keep the deal here — you can send payments, receipts and locked content right in this chat.";

const DEAL_CONTEXT = /\b(pay|paid|buy|sell|sale|price|deal|order|ship|offer|money|fee|checkout|finish|complete|send)\b|\$\s?\d/i;

export function offsiteBlock(text) {
  const d = detectOffsiteSale(text);
  if (!d.flagged) return { block: false, flagged: false, reasons: [], severity: "none" };
  // leave-platform language is a block on its own (it only ever means
  // one thing). Naming another app blocks only with a deal in the
  // same breath — "check out my telegram channel for art streams" is
  // a member sharing their stuff, not moving a sale, and eating that
  // message would punish exactly the wrong person.
  const strong = d.reasons.includes("leave-platform")
    || (d.reasons.includes("other-app") && DEAL_CONTEXT.test(String(text || "")));
  return { block: strong, flagged: true, reasons: d.reasons, severity: d.severity };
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
