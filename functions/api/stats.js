// GET /api/stats — community counts (getStats).
import { json, noDb, getDb } from "./_lib.js";

export async function onRequestGet({ env }) {
  const db = getDb(env);
  if (!db) return noDb();
  const count = async (table, where) => {
    const r = await db.prepare(`SELECT COUNT(*) AS n FROM ${table}${where ? ` WHERE ${where}` : ""}`).first();
    return r?.n ?? 0;
  };
  // listing_comments is newer than the other tables — if a database
  // predates it, count 0 instead of failing the whole stats call.
  const countSafe = async (table, where) => { try { return await count(table, where); } catch { return 0; } };
  // (2026-11-30, QA #4) six COUNTs in series paid six round-trips;
  // run them in one batch. (QA #3) comments also counts listing
  // comments, which the old total left out.
  const [members, posts, comments, listingComments, listings, cardChecks, openReports] = await Promise.all([
    count("profiles"),
    count("posts"),
    count("comments"),
    countSafe("listing_comments"),
    count("listings"),
    count("posts", "kind = 'card_auth'"),
    count("reports", "status IN ('open', 'claimed')"),
  ]);
  return json({
    members,
    posts,
    comments: comments + listingComments,
    listings,
    card_checks: cardChecks,
    open_reports: openReports,
  });
}
