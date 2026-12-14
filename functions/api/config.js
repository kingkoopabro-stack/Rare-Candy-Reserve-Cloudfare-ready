// GET /api/config — public site config: Square card checkout state
// (public app/location ids only) + mail state. Secret keys are
// never exposed here. Square is the only card processor; PayPal and
// Cash App need no config.
import { json, noDb, getDb } from "./_lib.js";
import { mailConfigured } from "./_mail.js";
import { squarePublicConfig } from "./_square.js";

export async function onRequestGet({ env }) {
  const db = getDb(env);
  if (!db) return noDb();
  return json({
    ok: true,
    mail_configured: mailConfigured(env),
    ...squarePublicConfig(env),
  });
}
