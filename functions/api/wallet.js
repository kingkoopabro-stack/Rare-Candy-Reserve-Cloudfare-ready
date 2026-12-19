// GET /api/wallet — getMyWallet: available balance (delivered sales minus
// payouts requested), pending balance (paid/shipped sales not yet
// delivered), lifetime earnings, payout method on file, payout history.
//
// WALLET HOLD + BREAKDOWN (Dec 19, 2026 — Chris's approved spec):
// every sale_credit carries its own split — amount_cents is the NET the
// seller keeps; gross_cents / fee_cents ride along in the API so the
// history and the tax CSV show gross / 6% fee / net per entry instead
// of one silent net number. The row only ever stored the net, so the
// split comes from the source: the linked ORDER carries the exact
// gross (its amount_cents IS the price the fee was taken on). Credits
// with no order behind them (chat content sales) list every gross
// that could have produced the net — the 6% rounding makes a few
// neighbours share one net (net(108) = net(109) = 102), so a single
// invented gross would be a lie on a tax document; candidates are
// honest. New credits store the fee in the note ("fee $X of $Y"), so
// their split is exact from day one.
// Content (digital) sales hold for 24 HOURS: their credit is inserted
// with status 'holding' and matures by timestamp — once
// created_at + 24h passes it counts as available with NO writer
// needed; until then it shows inside pending as "on hold". Physical
// orders keep the older rule: delivery itself is the hold (credit
// lands 'available' at delivery).
// square_balance_cents surfaces the Square card-sale ledger balance
// (seller_balances) read-only, so a seller sees ONE funds picture;
// card money itself never moves through this wallet.
import { json, noDb, getDb, profileByDevice, PLATFORM_FEE_PERCENT, iso } from "./_lib.js";

const HOLD_MS = 24 * 60 * 60 * 1000;

export async function onRequestGet({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const deviceId = new URL(request.url).searchParams.get("device_id") || "";
  const empty = { ok: false, error: "Create your profile first — your wallet lives on it.", balance_cents: 0, pending_cents: 0, holding_cents: 0, lifetime_cents: 0, square_balance_cents: 0, payout_method: "", payout_handle: "", entries: [] };
  const me = await profileByDevice(db, deviceId);
  if (!me) return json(empty);
  const now = Date.now();
  const { results } = await db.prepare("SELECT * FROM payout_entries WHERE profile_id = ? ORDER BY id DESC").bind(me.id).all();
  const rows = results || [];
  // Linked orders carry the EXACT split: orders.amount_cents is the
  // gross the fee was computed on. Load them for every credited order.
  const orderById = new Map();
  const orderIds = [...new Set(rows.filter((e) => e.kind === "sale_credit" && e.order_id).map((e) => e.order_id))];
  if (orderIds.length) {
    try {
      const { results: ords } = await db.prepare("SELECT id, amount_cents, shipping_cents FROM orders WHERE id IN (" + orderIds.map(() => "?").join(",") + ")").bind(...orderIds).all();
      for (const o of (ords || [])) orderById.set(o.id, o);
    } catch { /* breakdown falls back to candidates below */ }
  }
  function splitFor(e) {
    const o = e.order_id ? orderById.get(e.order_id) : null;
    if (o) {
      return { gross_cents: o.amount_cents, fee_cents: Math.round((o.amount_cents * PLATFORM_FEE_PERCENT) / 100), shipping_cents: o.shipping_cents || 0, gross_candidates: null };
    }
    // No order behind this credit: fee stored in the note wins
    // ("fee $X of $Y"); else list every gross that yields this net.
    const nm = /fee \$([0-9]+\.[0-9]{2}) of \$([0-9]+\.[0-9]{2})/.exec(e.note || "");
    if (nm) {
      return { gross_cents: Math.round(parseFloat(nm[2]) * 100), fee_cents: Math.round(parseFloat(nm[1]) * 100), shipping_cents: 0, gross_candidates: null };
    }
    const target = e.amount_cents;
    const cands = [];
    for (let g = Math.max(0, target - 2); g <= target + Math.ceil(target / 10) + 100; g++) {
      if (g - Math.round((g * PLATFORM_FEE_PERCENT) / 100) === target) cands.push(g);
    }
    if (cands.length === 1) return { gross_cents: cands[0], fee_cents: Math.round((cands[0] * PLATFORM_FEE_PERCENT) / 100), shipping_cents: 0, gross_candidates: null };
    return { gross_cents: null, fee_cents: null, shipping_cents: 0, gross_candidates: cands };
  }
  let balance = 0;
  let holding = 0;
  let lifetime = 0;
  const entries = rows.map((e) => {
    const matured = e.kind === "sale_credit" && e.status === "holding" && (e.created_at + HOLD_MS) <= now;
    const effStatus = matured ? "available" : e.status;
    if (e.kind === "sale_credit") { lifetime += e.amount_cents; if (effStatus === "available") balance += e.amount_cents; else if (e.status === "holding") holding += e.amount_cents; }
    if (e.kind === "payout_request" && (e.status === "requested" || e.status === "sent")) balance -= e.amount_cents;
    const out = { id: e.id, kind: e.kind, amount_cents: e.amount_cents, note: e.note ?? "", status: effStatus, created_at: iso(e.created_at) };
    if (e.kind === "sale_credit") {
      const s = splitFor(e);
      out.gross_cents = s.gross_cents; out.fee_cents = s.fee_cents; out.shipping_cents = s.shipping_cents;
      if (s.gross_candidates) out.gross_candidates = s.gross_candidates;
      if (e.status === "holding" && !matured) out.available_at = iso(e.created_at + HOLD_MS);
    }
    return out;
  });
  const { results: sales } = await db.prepare("SELECT amount_cents, shipping_cents, status FROM orders WHERE seller_id = ?").bind(me.id).all();
  let pending = holding;
  for (const o of (sales || [])) {
    // Fee on item price only; shipping passes through to the seller
    // (they pay the postage); tax never lands in the wallet — it
    // belongs to the state and is remitted from Square/PayPal.
    if (o.status === "paid" || o.status === "shipped") pending += o.amount_cents - Math.round((o.amount_cents * PLATFORM_FEE_PERCENT) / 100) + (o.shipping_cents || 0);
  }
  // Square card-sale balance (read-only display merge). The table is
  // created lazily by the Square module; absence just means no card
  // sales yet.
  let squareBalance = 0;
  try {
    const sb = await db.prepare("SELECT balance_cents FROM seller_balances WHERE seller_id = ?").bind(me.id).first();
    if (sb) squareBalance = sb.balance_cents || 0;
  } catch { /* no Square ledger yet */ }
  return json({
    ok: true, error: null,
    balance_cents: Math.max(0, balance), pending_cents: pending, holding_cents: holding, lifetime_cents: lifetime,
    square_balance_cents: squareBalance,
    payout_method: me.payout_method ?? "", payout_handle: me.payout_handle ?? "",
    entries,
  });
}
