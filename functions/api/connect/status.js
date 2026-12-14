// GET /api/connect/status?device_id= — payout readiness, Square era:
// ready = the seller saved a payout method + handle. There is no
// bank-linking state anymore. Field names kept for old clients.
import { json, noDb, getDb, profileByDevice } from "../_lib.js";
export async function onRequestGet({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const q = new URL(request.url).searchParams;
  const me = await profileByDevice(db, q.get("device_id") || "");
  if (!me) return json({ ok: false, error: "Create your account first." });
  const ready = Boolean(me.payout_method && me.payout_handle);
  let balance = null;
  try {
    const row = await db.prepare("SELECT balance_cents FROM seller_balances WHERE seller_id = ? LIMIT 1").bind(me.id).first();
    balance = row ? row.balance_cents : 0;
  } catch { balance = null; /* ledger migration not run yet */ }
  return json({
    ok: true, onboarded: ready, payout_ready: ready,
    charges_enabled: true, payouts_enabled: ready, account_id: null,
    payout_method: me.payout_method || "", payout_handle: me.payout_handle || "",
    balance_cents: balance,
    note: ready
      ? "Card sales are collected by Square; your balance is paid out manually to your " + me.payout_method + "."
      : "Add a payout method + handle in Edit Profile so Chris can pay your sale balance out manually.",
  });
}
