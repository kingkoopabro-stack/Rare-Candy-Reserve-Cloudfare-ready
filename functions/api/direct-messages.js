// AIM-style 1:1 instant messages between members.
// GET /api/direct-messages?device_id=&with=<profileId> — one conversation
//   (oldest first; opening it marks their messages to me as read).
// GET /api/direct-messages?device_id=&inbox=1 — recent conversations with
//   last message + unread counts.
// POST /api/direct-messages — send an IM { device_id, to, body, attachment? }.
// Members only (guests can't IM — the main room is the guest area).
// If the v2 migration hasn't run yet, every call answers a clean
// "not set up yet" instead of crashing.
//
// PRIVATE MESSAGE AUTO-DELETE (decided 2026-11-21): every DM lives
// ONE DAY. Each message carries expires_at = sent + 24h; the GET
// never returns an expired message, and the purge (POST /api/dm-purge,
// plus lazy blob deletion on read) removes the rows AND their attached
// file blobs. The chat text stays only until its day is up — the whole
// thread is gone after a day, so data does not build up. This is DMs
// ONLY — the public live chat and group chats keep their messages.
// NO CHAT ARCHIVING, for privacy: no archive table, no export of old
// chats, no "archived chats" view — expired DMs are deleted, not kept.
import { json, noDb, getDb, readJson, profileByDevice, imageUrl, iso, nowMs, createNotification, putFileAttachment, deleteBlob, parseTheme } from "./_lib.js";
import { SELF_DESTRUCT_MS, detectOffsiteSale, offsiteBlock, OFFSITE_WARNING, raiseAdminFlag } from "./_moderation.js";
import { squareConfigured, squareCreatePayment } from "./_square.js";
import { viewerAdultVerified } from "./profile.js";

const DM_TTL_MS = 24 * 60 * 60 * 1000;
// Optional self-destruct (Chris, Dec 10 2026): sender ticks it, popup
// warns first, message + attachment delete 5 hours after sending
// instead of the normal 24h. Same purge path, shorter fuse.

// Block / silence (Dec 8, Chris: block/silence any user right in the
// inbox). One row per (me, other): kind 'block' stops IMs both ways,
// kind 'silence' keeps messages but kills notifications + unread nag.
// Table is created lazily so no separate migration run is needed.
async function ensureBlocks(db) {
  await db.prepare(
    "CREATE TABLE IF NOT EXISTS member_blocks (profile_id INTEGER NOT NULL, other_id INTEGER NOT NULL, kind TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (profile_id, other_id, kind))",
  ).run();
}
async function blockKinds(db, meId, otherId) {
  try {
    await ensureBlocks(db);
    const { results } = await db.prepare(
      "SELECT profile_id, kind FROM member_blocks WHERE (profile_id = ? AND other_id = ?) OR (profile_id = ? AND other_id = ?)",
    ).bind(meId, otherId, otherId, meId).all();
    const out = { iBlocked: false, theyBlocked: false, iSilenced: false, theySilenced: false };
    for (const r of (results || [])) {
      if (r.profile_id === meId && r.kind === "block") out.iBlocked = true;
      if (r.profile_id === otherId && r.kind === "block") out.theyBlocked = true;
      if (r.profile_id === meId && r.kind === "silence") out.iSilenced = true;
      if (r.profile_id === otherId && r.kind === "silence") out.theySilenced = true;
    }
    return out;
  } catch { return { iBlocked: false, theyBlocked: false, iSilenced: false, theySilenced: false }; }
}


// Pay-to-unlock media (Dec 13 2026, staged): sender attaches media
// behind a price; the attachment URL is withheld server-side until an
// entitlement row exists. Payment hook is Square SANDBOX only in this
// build — production unlock is refused honestly, never a fake charge
// or a free unlock. 6% platform fee recorded in the entitlement row
// (payout ledger / manual seller payout until Square split verified).
async function ensureLockedMedia(db) {
  await db.prepare(
    "CREATE TABLE IF NOT EXISTS dm_locked_media (message_id INTEGER PRIMARY KEY, sender_id INTEGER NOT NULL, recipient_id INTEGER NOT NULL, price_cents INTEGER NOT NULL, created_at INTEGER NOT NULL)",
  ).run();
  await db.prepare(
    "CREATE TABLE IF NOT EXISTS dm_unlocks (message_id INTEGER NOT NULL, buyer_id INTEGER NOT NULL, seller_id INTEGER NOT NULL, amount_cents INTEGER NOT NULL, fee_cents INTEGER NOT NULL, seller_gets_cents INTEGER NOT NULL, payment_ref TEXT NOT NULL DEFAULT '', payment_env TEXT NOT NULL DEFAULT 'sandbox', created_at INTEGER NOT NULL, PRIMARY KEY (message_id, buyer_id))",
  ).run();
}
async function lockMapFor(db, meId, messageIds) {
  const map = new Map();
  if (!messageIds.length) return map;
  try {
    await ensureLockedMedia(db);
    const ph = messageIds.map(() => "?").join(",");
    const { results } = await db.prepare(
      `SELECT l.message_id, l.price_cents, l.sender_id, u.buyer_id AS unlocked_by FROM dm_locked_media l LEFT JOIN dm_unlocks u ON u.message_id = l.message_id AND u.buyer_id = ? WHERE l.message_id IN (${ph})`,
    ).bind(meId, ...messageIds).all();
    for (const r of (results || [])) map.set(r.message_id, r);
  } catch { /* tables not there yet — nothing locked */ }
  return map;
}

function dmShape(r, meId, lock) {
  const attachment = r.attachment_key ? {
    url: imageUrl(r.attachment_key),
    name: r.attachment_name ?? "file",
    mime: r.attachment_mime ?? "",
    size: r.attachment_size ?? 0,
    is_image: typeof r.attachment_mime === "string" && r.attachment_mime.startsWith("image/"),
  } : null;
  const locked = !!lock;
  const entitled = !locked || r.sender_id === meId || lock.unlocked_by === meId;
  return {
    id: r.id, from_me: r.sender_id === meId,
    sender_id: r.sender_id, sender_username: r.sender_username,
    body: r.body, is_read: r.is_read === 1, created_at: iso(r.created_at),
    expires_at: iso(r.expires_at ?? null),
    self_destruct: !!(r.expires_at && r.created_at && r.expires_at - r.created_at <= SELF_DESTRUCT_MS + 60000),
    // Locked + not entitled: NO url leaves the server. Client shows a
    // blurred placeholder + price; blur alone would leak the file.
    attachment: entitled ? attachment : (attachment ? { url: null, name: attachment.name, mime: attachment.mime, size: attachment.size, is_image: attachment.is_image } : null),
    locked, unlocked: entitled && locked,
    lock_price_cents: locked ? lock.price_cents : 0,
  };
}

// Delete the R2 blobs of expired messages in one thread (lazy purge —
// runs when someone opens the thread, so a dead file never sits there
// waiting on the scheduled purge).
async function purgeExpiredBlobs(env, db, meId, withId) {
  try {
    const { results } = await db.prepare(
      "SELECT attachment_key FROM direct_messages WHERE ((sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)) AND expires_at IS NOT NULL AND expires_at <= ? AND attachment_key IS NOT NULL",
    ).bind(meId, withId, withId, meId, nowMs()).all();
    for (const r of (results || [])) await deleteBlob(env, r.attachment_key);
  } catch { /* attachment columns not there yet — nothing to purge */ }
}

function notSetup() {
  return json({ ok: false, error: "Instant messages aren't set up yet — the shop is still running a quick database update." });
}

export async function onRequestGet({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const params = new URL(request.url).searchParams;
  const me = await profileByDevice(db, params.get("device_id") || "");
  if (!me) return json({ ok: false, error: "Create your account first to use instant messages." });
  try {
    if (params.get("inbox") === "1") {
      let results;
      try {
        ({ results } = await db.prepare(
          `SELECT
             CASE WHEN sender_id = ? THEN recipient_id ELSE sender_id END AS partner_id,
             MAX(created_at) AS last_at
           FROM direct_messages WHERE (sender_id = ? OR recipient_id = ?)
             AND (expires_at IS NULL OR expires_at > ?)
           GROUP BY partner_id ORDER BY last_at DESC LIMIT 30`,
        ).bind(me.id, me.id, me.id, nowMs()).all());
      } catch (e) {
        if (!/no such column/i.test(String((e && e.message) || e))) throw e;
        ({ results } = await db.prepare(
          `SELECT
             CASE WHEN sender_id = ? THEN recipient_id ELSE sender_id END AS partner_id,
             MAX(created_at) AS last_at
           FROM direct_messages WHERE sender_id = ? OR recipient_id = ?
           GROUP BY partner_id ORDER BY last_at DESC LIMIT 30`,
        ).bind(me.id, me.id, me.id).all());
      }
      const inbox = [];
      for (const p of (results || [])) {
        const other = await db.prepare("SELECT id, username, avatar_blob_key FROM profiles WHERE id = ? LIMIT 1").bind(p.partner_id).first();
        if (!other) continue;
        let last, unread;
        try {
          last = await db.prepare(
            `SELECT * FROM direct_messages WHERE ((sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)) AND (expires_at IS NULL OR expires_at > ?) ORDER BY id DESC LIMIT 1`,
          ).bind(me.id, p.partner_id, p.partner_id, me.id, nowMs()).first();
          unread = await db.prepare(
            "SELECT COUNT(*) AS n FROM direct_messages WHERE sender_id = ? AND recipient_id = ? AND is_read = 0 AND (expires_at IS NULL OR expires_at > ?)",
          ).bind(p.partner_id, me.id, nowMs()).first();
        } catch (e) {
          if (!/no such column/i.test(String((e && e.message) || e))) throw e;
          last = await db.prepare(
            `SELECT * FROM direct_messages WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?) ORDER BY id DESC LIMIT 1`,
          ).bind(me.id, p.partner_id, p.partner_id, me.id).first();
          unread = await db.prepare(
            "SELECT COUNT(*) AS n FROM direct_messages WHERE sender_id = ? AND recipient_id = ? AND is_read = 0",
          ).bind(p.partner_id, me.id).first();
        }
        const bk = await blockKinds(db, me.id, p.partner_id);
        const lastLocks = last ? await lockMapFor(db, me.id, [last.id]) : new Map();
        const lastLock = last ? lastLocks.get(last.id) : null;
        inbox.push({
          partner_id: other.id, partner_username: other.username,
          partner_avatar_url: imageUrl(other.avatar_blob_key),
          last_body: last ? ((lastLock && last.sender_id !== me.id && !lastLock.unlocked_by) ? "🔒 Locked media" : last.body) : "", last_from_me: last ? last.sender_id === me.id : false,
          last_at: last ? iso(last.created_at) : null,
          unread: bk.iSilenced ? 0 : (unread?.n ?? 0),
          blocked: bk.iBlocked, silenced: bk.iSilenced,
          last_locked: !!lastLock, last_lock_price_cents: lastLock ? lastLock.price_cents : 0,
        });
      }
      return json({ inbox });
    }
    const withId = Number(params.get("with") || 0);
    if (!withId) return json({ ok: false, error: "Pick someone to message." });
    const other = await db.prepare("SELECT id, username, payout_method, payout_handle FROM profiles WHERE id = ? LIMIT 1").bind(withId).first();
    if (!other) return json({ ok: false, error: "That member doesn't exist." });
    // Auto-delete: never return a message past its day. The lazy purge
    // below also deletes the attached file blobs for this thread.
    await purgeExpiredBlobs(env, db, me.id, withId);
    // The expiry filter needs the chat-attachments migration
    // (expires_at on direct_messages). If it hasn't run yet, load the
    // thread without the filter rather than failing the whole
    // conversation — a missing column used to leave the DM stuck on
    // "Loading…" forever. Run
    // chat-attachments-autodelete-migration.sql and the filter applies.
    let results;
    try {
      ({ results } = await db.prepare(
        `SELECT dm.*, s.username AS sender_username FROM direct_messages dm
         JOIN profiles s ON s.id = dm.sender_id
         WHERE ((dm.sender_id = ? AND dm.recipient_id = ?) OR (dm.sender_id = ? AND dm.recipient_id = ?))
           AND (dm.expires_at IS NULL OR dm.expires_at > ?)
         ORDER BY dm.id ASC LIMIT 100`,
      ).bind(me.id, withId, withId, me.id, nowMs()).all());
    } catch (e) {
      if (!/no such column/i.test(String((e && e.message) || e))) throw e;
      ({ results } = await db.prepare(
        `SELECT dm.*, s.username AS sender_username FROM direct_messages dm
         JOIN profiles s ON s.id = dm.sender_id
         WHERE ((dm.sender_id = ? AND dm.recipient_id = ?) OR (dm.sender_id = ? AND dm.recipient_id = ?))
         ORDER BY dm.id ASC LIMIT 100`,
      ).bind(me.id, withId, withId, me.id).all());
    }
    await db.prepare(
      "UPDATE direct_messages SET is_read = 1 WHERE sender_id = ? AND recipient_id = ? AND is_read = 0",
    ).bind(withId, me.id).run();
    return json({
      with_id: other.id, with_username: other.username,
      // Payment buttons in the IM window deep-link to the other
      // person's payout method with their handle prefilled. This is
      // the ONLY place the handle is shown to another member — never
      // on a public page. Manual payment only; it never touches Square.
      with_payout_method: other.payout_method || "",
      with_payout_handle: other.payout_handle || "",
      messages: await (async () => {
        const locks = await lockMapFor(db, me.id, (results || []).map((r) => r.id));
        return (results || []).map((r) => dmShape(r, me.id, locks.get(r.id)));
      })(),
    });
  } catch (e) {
    if (/no such table/i.test(String((e && e.message) || e))) return notSetup();
    throw e;
  }
}

export async function onRequestPost({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const a = await readJson(request);
  const me = await profileByDevice(db, String(a.device_id || ""));
  if (!me) return json({ ok: false, error: "Create your account first to send instant messages." });
  // Block / silence toggles from the inbox (Dec 8).
  if (a.action === "block" || a.action === "unblock" || a.action === "silence" || a.action === "unsilence") {
    const otherId = Number(a.to || 0);
    if (!otherId || otherId === me.id) return json({ ok: false, error: "Pick someone else." });
    const other = await db.prepare("SELECT id, username FROM profiles WHERE id = ? LIMIT 1").bind(otherId).first();
    if (!other) return json({ ok: false, error: "That member doesn't exist." });
    const kind = (a.action === "block" || a.action === "unblock") ? "block" : "silence";
    await ensureBlocks(db);
    if (a.action === "block" || a.action === "silence") {
      await db.prepare("INSERT OR IGNORE INTO member_blocks (profile_id, other_id, kind, created_at) VALUES (?, ?, ?, ?)").bind(me.id, otherId, kind, nowMs()).run();
    } else {
      await db.prepare("DELETE FROM member_blocks WHERE profile_id = ? AND other_id = ? AND kind = ?").bind(me.id, otherId, kind).run();
    }
    const bk = await blockKinds(db, me.id, otherId);
    return json({ ok: true, blocked: bk.iBlocked, silenced: bk.iSilenced });
  }
  // Report from inside the thread (Chris, Dec 10 2026): lands in the
  // admin panel queue + pings the team. Reason required, deduped while open.
  if (a.action === "report") {
    const otherId = Number(a.to || 0);
    const reason = String(a.reason || "").trim().slice(0, 300);
    if (!otherId || otherId === me.id) return json({ ok: false, error: "Pick someone else." });
    if (!reason) return json({ ok: false, error: "Say what happened — a blank report helps nobody." });
    const other = await db.prepare("SELECT id, username FROM profiles WHERE id = ? LIMIT 1").bind(otherId).first();
    if (!other) return json({ ok: false, error: "That member doesn't exist." });
    const flag = await raiseAdminFlag(db, me, {
      kind: "report", severity: "high", subjectProfileId: otherId,
      contextType: "dm", contextId: Number(a.message_id || 0) || null,
      detail: `@${me.username} reported @${other.username} in inbox: ${reason}`,
      dedupeKey: `report:dm:${me.id}:${otherId}`,
    });
    return json({ ok: true, reported: true, flag_id: flag.id });
  }

  // Pay-to-unlock (Dec 13 2026): Square SANDBOX hook only. Production
  // env or missing Square config = honest stub answer, NO entitlement
  // and NO charge. Entitlement is recorded only after a successful
  // sandbox payment, with the 6% fee split in the row.
  if (a.action === "unlock") {
    const messageId = Number(a.message_id || 0);
    if (!messageId) return json({ ok: false, error: "Which locked media?" });
    if (!viewerAdultVerified(me)) return json({ ok: false, error: "Pay-to-unlock media is for ID age-verified 18+ members only.", payment_status: "age_gate" });
    await ensureLockedMedia(db);
    const lock = await db.prepare("SELECT * FROM dm_locked_media WHERE message_id = ? LIMIT 1").bind(messageId).first();
    if (!lock) return json({ ok: false, error: "That media isn't locked." });
    if (lock.recipient_id !== me.id) return json({ ok: false, error: "That locked media wasn't sent to you." });
    const msg = await db.prepare("SELECT id, expires_at, attachment_key FROM direct_messages WHERE id = ? LIMIT 1").bind(messageId).first();
    if (!msg || (msg.expires_at && msg.expires_at <= nowMs())) return json({ ok: false, error: "That message has expired (DMs auto-delete after a day)." });
    const already = await db.prepare("SELECT message_id FROM dm_unlocks WHERE message_id = ? AND buyer_id = ? LIMIT 1").bind(messageId, me.id).first();
    if (already) return json({ ok: true, unlocked: true, already_unlocked: true, payment_status: "already_unlocked" });
    const sandbox = String(env.SQUARE_ENV || "sandbox") !== "production";
    if (!sandbox) return json({ ok: false, unlocked: false, payment_status: "square_production_not_enabled", error: "Square production unlock isn't switched on in this staged build — nothing was charged and the media stays locked." });
    if (!squareConfigured(env)) return json({ ok: false, unlocked: false, payment_status: "square_sandbox_not_configured", error: "Square sandbox isn't configured yet — nothing was charged and the media stays locked. (Test unlock turns on with sandbox keys; no fake unlocks.)" });
    const sourceId = String(a.square_source_id || "");
    if (!sourceId) return json({ ok: false, unlocked: false, payment_status: "square_source_required", error: "Square sandbox is configured but no card token was sent — the sandbox card form still needs wiring. Nothing was charged." });
    const pay = await squareCreatePayment(env, {
      sourceId, amountCents: lock.price_cents,
      idempotencyKey: ("dm-unlock-" + messageId + "-" + me.id).slice(0, 45),
      note: "Vicinova inbox pay-to-unlock (SANDBOX TEST — no real money)",
    });
    if (!pay.ok) return json({ ok: false, unlocked: false, payment_status: "square_sandbox_declined", error: pay.error || "Square sandbox declined — nothing was charged." });
    const fee = Math.round(lock.price_cents * 0.06);
    await db.prepare(
      "INSERT OR IGNORE INTO dm_unlocks (message_id, buyer_id, seller_id, amount_cents, fee_cents, seller_gets_cents, payment_ref, payment_env, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'sandbox', ?)",
    ).bind(messageId, me.id, lock.sender_id, lock.price_cents, fee, lock.price_cents - fee, String(pay.payment && pay.payment.id || ""), nowMs()).run();
    await createNotification(db, {
      profile_id: lock.sender_id, actor_profile_id: me.id, kind: "message",
      ref_type: "direct_message", ref_id: messageId,
      text: `@${me.username} unlocked your locked media (sandbox test payment)`,
      link: `#/member/${me.id}`,
    });
    return json({ ok: true, unlocked: true, payment_status: "square_sandbox_paid", sandbox: true,
      amount_cents: lock.price_cents, fee_cents: fee, seller_gets_cents: lock.price_cents - fee,
      note: "Sandbox test payment — no real money moved. Production unlock is not enabled yet." });
  }
  const toId = Number(a.to || 0);
  const body = String(a.body || "").trim();
  if (!toId || toId === me.id) return json({ ok: false, error: "Pick someone else to message." });
  // A message is text, a file, or both — but never neither.
  if ((!body || body.length > 500) && !a.attachment) return json({ ok: false, error: "Write a message (up to 500 characters) or attach a file." });
  if (body.length > 500) return json({ ok: false, error: "Write a message (up to 500 characters)." });
  const other = await db.prepare("SELECT id, username, profile_theme FROM profiles WHERE id = ? LIMIT 1").bind(toId).first();
  if (!other) return json({ ok: false, error: "That member doesn't exist." });
  // OFF-SITE BLOCK (Dec 19, 2026): a strong move-off-platform signal
  // stops the send BEFORE anything is stored or uploaded, the sender
  // sees the protection warning, and the attempt is flagged for the
  // admin queue (contextId 0 — the message never landed). Soft
  // signals keep the old behaviour: send + flag, below.
  if (body) {
    const gate = offsiteBlock(body);
    if (gate.block) {
      await raiseAdminFlag(db, me, {
        kind: "offsite-sale", severity: "high", subjectProfileId: me.id,
        contextType: "dm", contextId: 0,
        detail: `@${me.username} tried to move a sale off-site in a DM to @${other.username} — message BLOCKED before sending (${gate.reasons.join(", ")}): “${body.slice(0, 140)}”`,
        dedupeKey: `offsite-block:dm:${me.id}:${toId}:${nowMs()}`,
      });
      return json({ ok: false, error: OFFSITE_WARNING, offsite_blocked: true });
    }
  }
  const bk = await blockKinds(db, me.id, toId);
  if (bk.iBlocked) return json({ ok: false, error: "You blocked @" + other.username + " — unblock them in your Inbox to message them." });
  if (bk.theyBlocked) return json({ ok: false, error: "This member isn't accepting messages from you." });
  // WHO CAN MESSAGE ME (Dec 20, 2026 — Chris): the page owner picks
  // who may DM them — everyone (the default, nothing changes), their
  // friends + subscribers (their circles), or friends only. People
  // outside the chosen circles get a plain refusal, never a silent
  // drop. Stored as the dm_who theme field on the recipient.
  const dmWho = parseTheme(other.profile_theme).dm_who || "everyone";
  if (dmWho === "friends" || dmWho === "circles") {
    let inCircles = false;
    try {
      const fr = await db.prepare("SELECT 1 FROM friends WHERE profile_id = ? AND friend_id = ? LIMIT 1").bind(me.id, toId).first();
      inCircles = !!fr;
      if (!inCircles && dmWho === "circles") {
        const fol = await db.prepare("SELECT 1 FROM member_follows WHERE profile_id = ? AND follow_id = ? LIMIT 1").bind(me.id, toId).first();
        inCircles = !!fol;
      }
    } catch { inCircles = false; }
    if (!inCircles) {
      return json({ ok: false, error: dmWho === "friends"
        ? "@" + other.username + " only accepts messages from friends — add them first."
        : "@" + other.username + " only accepts messages from friends and subscribers — add or subscribe to them first." });
    }
  }
  // Locked-media price (Dec 13 2026): $1–$500, attachment required,
  // seller must be ID age-verified (content-sale rule), recipient too
  // (they can never unlock otherwise — don't take their thread hostage).
  const lockPrice = Math.round(Number(a.lock_price_cents) || 0);
  if (lockPrice > 0) {
    if (!a.attachment) return json({ ok: false, error: "Locked media needs an attachment — attach the photo/file first." });
    if (lockPrice < 100 || lockPrice > 50000) return json({ ok: false, error: "Locked-media price needs to be $1–$500." });
    if (!viewerAdultVerified(me)) return json({ ok: false, error: "Selling locked media needs ID age verification first (18+ verified sellers only)." });
    const recip = await db.prepare("SELECT age_verified, birthday FROM profiles WHERE id = ? LIMIT 1").bind(toId).first();
    if (!viewerAdultVerified(recip)) return json({ ok: false, error: "That member isn't ID age-verified 18+, so they could never unlock paid media." });
  }
  // Optional attachment: images ≤ 2.5 MB, other files ≤ 10 MB (see
  // _lib.js putFileAttachment). Same R2 bucket, "dm-attachments/".
  let attKey = null, attName = "", attMime = "", attSize = 0;
  if (a.attachment) {
    const up = await putFileAttachment(env, "dm-attachments", String(a.device_id), a.attachment);
    if (!up.ok) return json({ ok: false, error: up.error });
    attKey = up.key;
    attName = String(a.attachment.fileName || a.attachment.name || "file").slice(0, 120);
    attMime = up.mime;
    attSize = up.bytes;
  }
  try {
    const now = nowMs();
    const ttl = a.self_destruct ? SELF_DESTRUCT_MS : DM_TTL_MS;
    let r;
    try {
      r = await db.prepare(
        "INSERT INTO direct_messages (sender_id, recipient_id, body, is_read, created_at, attachment_key, attachment_name, attachment_mime, attachment_size, expires_at) VALUES (?, ?, ?, 0, ?, ?, ?, ?, ?, ?)",
      ).bind(me.id, toId, body, now, attKey, attName, attMime, attSize, now + ttl).run();
    } catch (e) {
      if (!/no such column/i.test(String((e && e.message) || e))) throw e;
      // The chat migration hasn't run yet — save the text without the
      // attachment/expiry columns rather than losing the message.
      if (attKey) await deleteBlob(env, attKey);
      r = await db.prepare(
        "INSERT INTO direct_messages (sender_id, recipient_id, body, is_read, created_at) VALUES (?, ?, ?, 0, ?)",
      ).bind(me.id, toId, body, now).run();
    }
    // Notification (v3.8) — skips quietly if the table isn't there yet,
    // and never fires for a silenced sender (Dec 8).
    // Off-site sale attempt? Flag for the admin panel + ping the team.
    // The message still sends — review, not auto-punishment.
    let lockSaved = false;
    if (lockPrice > 0 && attKey) {
      try {
        await ensureLockedMedia(db);
        await db.prepare(
          "INSERT OR REPLACE INTO dm_locked_media (message_id, sender_id, recipient_id, price_cents, created_at) VALUES (?, ?, ?, ?, ?)",
        ).bind(r.meta.last_row_id, me.id, toId, lockPrice, now).run();
        lockSaved = true;
        // Admin visibility: paid media in DMs is flagged low for review
        // (legal-sale pattern), never auto-punished.
        await raiseAdminFlag(db, me, {
          kind: "noteworthy", severity: "low", subjectProfileId: me.id,
          contextType: "dm", contextId: r.meta.last_row_id,
          detail: `@${me.username} sent pay-to-unlock media ($${(lockPrice / 100).toFixed(2)}) to @${other.username} — sandbox payments only in this build.`,
          dedupeKey: `locked-media:dm:${r.meta.last_row_id}`, legalSale: true, idVerified: true,
        });
      } catch { /* lock table unavailable — message sent unlocked; client is told below */ }
    }
    const offsite = detectOffsiteSale(body);
    if (offsite.flagged) await raiseAdminFlag(db, me, {
      kind: "offsite-sale", severity: offsite.severity, subjectProfileId: me.id,
      contextType: "dm", contextId: r.meta.last_row_id,
      detail: `@${me.username} may be taking a sale off-site (${offsite.reasons.join(", ")}): “${body.slice(0, 140)}”`,
      dedupeKey: `offsite-sale:dm:${r.meta.last_row_id}`,
    });
    if (!bk.theySilenced) await createNotification(db, {
      profile_id: toId, actor_profile_id: me.id, kind: "message",
      ref_type: "direct_message", ref_id: r.meta.last_row_id,
      text: `@${me.username} sent you a message`,
      link: `#/member/${me.id}`,
    });
    return json({
      ok: true, error: null,
      message: { id: r.meta.last_row_id, from_me: true, sender_id: me.id, sender_username: me.username, body, is_read: false, created_at: iso(now), expires_at: iso(now + ttl), self_destruct: !!a.self_destruct, locked: lockSaved, unlocked: lockSaved, lock_price_cents: lockSaved ? lockPrice : 0, lock_failed: lockPrice > 0 && !lockSaved, attachment: attKey ? { url: imageUrl(attKey), name: attName, mime: attMime, size: attSize, is_image: attMime.startsWith("image/") } : null },
    });
  } catch (e) {
    if (/no such table/i.test(String((e && e.message) || e))) return notSetup();
    throw e;
  }
}
