// POST /api/contact — website contact / quote / site forms.
//
// The site's forms used to be mailto-only: on a phone or a machine
// without a mail client configured, the draft never opened and the
// message silently vanished. This endpoint stores every message in
// D1 (contact_messages) and, when Resend is configured, emails it to
// the shop. A stored message is never lost even if email is down —
// the form tells the visitor honestly which happened.
//
// Body: { kind: "contact"|"quote"|"site", name, email, subject?,
//         body | message | fields? } — fields is the site form's
//   "Label: value" lines, joined into the body.
// Rate limit: 5 messages per hour per IP (auth_rate_limits).
// Reply: { ok:true, emailed: true|false, id } — emailed=false means
//   the message is stored but email delivery is unavailable right now.

import { getDb, json, readJson } from "./_lib.js";
import { isValidEmail, checkRateLimit } from "./_auth.js";
import { sendMail, mailConfigured } from "./_mail.js";

const KINDS = { contact: "Contact", quote: "Quote request", site: "Site form" };
const SHOP_EMAIL = "asteadyheartmusic@gmail.com";

export async function onRequestPost(context) {
  const { env, request } = context;
  const db = getDb(env);
  if (!db) return json({ ok: false, error: "The site database is unavailable right now — please try again shortly." }, 503);

  let body;
  try { body = await readJson(request); } catch { return json({ ok: false, error: "That message could not be read — please try again." }, 400); }
  const kind = String(body.kind || "contact").toLowerCase();
  if (!KINDS[kind]) return json({ ok: false, error: "Unknown form kind." }, 400);

  const name = String(body.name || "").trim().slice(0, 100);
  const email = String(body.email || "").trim().slice(0, 200);
  const subject = String(body.subject || "").trim().slice(0, 200);
  let message = String(body.body || body.message || "").trim();
  if (Array.isArray(body.fields)) message = body.fields.map((l) => String(l)).join("\n").trim();
  message = message.slice(0, 5000);

  if (!name) return json({ ok: false, error: "Please include your name." }, 400);
  // Email is required for contact + quote (the shop has to reply);
  // the generic site forms (music submission, etc.) don't always ask
  // for one, so kind "site" accepts an empty email and stores it as-is.
  if (kind !== "site" && !isValidEmail(email)) return json({ ok: false, error: "That email address doesn't look right — please check it and try again." }, 400);
  if (email && !isValidEmail(email)) return json({ ok: false, error: "That email address doesn't look right — please check it and try again." }, 400);
  if (!message) return json({ ok: false, error: "Please write a message first." }, 400);

  // Rate limit runs AFTER validation, so a typo'd email or an empty
  // message doesn't eat one of the visitor's 5 messages per hour.
  const ip = (request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
  const rl = await checkRateLimit(db, "contact:" + ip, 5, 60 * 60 * 1000);
  if (!rl.allowed) return json({ ok: false, error: "Too many messages — please wait a little while and try again." }, 429);

  await db.prepare(
    "CREATE TABLE IF NOT EXISTS contact_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, subject TEXT NOT NULL DEFAULT '', body TEXT NOT NULL, created_at INTEGER NOT NULL, mailed INTEGER NOT NULL DEFAULT 0)"
  ).run();

  let id = null;
  try {
    const r = await db.prepare(
      "INSERT INTO contact_messages (kind, name, email, subject, body, created_at, mailed) VALUES (?, ?, ?, ?, ?, ?, 0)"
    ).bind(kind, name, email, subject, message, Date.now()).run();
    id = r.meta && r.meta.last_row_id ? r.meta.last_row_id : null;
  } catch (e) {
    console.error("[contact] insert failed:", e);
    return json({ ok: false, error: "The message could not be saved right now — please try again shortly." }, 500);
  }

  // Email is best-effort: the message is already stored, so a mail
  // failure never loses it — the visitor just gets the honest version.
  let emailed = false;
  if (mailConfigured(env)) {
    const mail = await sendMail(env, {
      to: SHOP_EMAIL,
      subject: (KINDS[kind] + " — " + name + (subject ? ": " + subject : "")),
      text: "Kind: " + KINDS[kind] + "\nFrom: " + name + " <" + email + ">\n" +
            (subject ? "Subject: " + subject + "\n" : "") +
            "\n" + message + "\n\n— sent from rarecandyreserve.org (stored in contact_messages#" + (id || "?") + ")",
    });
    if (mail.ok) {
      emailed = true;
      try { await db.prepare("UPDATE contact_messages SET mailed = 1 WHERE id = ?").bind(id).run(); } catch {}
    } else {
      console.error("[contact] mail failed:", mail.error || "unknown");
    }
  }

  return json({ ok: true, emailed, id });
}
