// GET /api/listings — listListings (kind / category; active only).
// POST /api/listings — createListing (sale / trade / flea, up to 3 photos;
// listing_type physical / digital / dropship; adult listings need
// age_verified, sale only).
// Requires a payout method on the seller profile. Blocks the banned-term
// list. Trade listings need a photo + a completed AI check; a
// likely-fake/proxy check blocks trades AND card listings of any kind.
import {
  json, noDb, getDb, readJson, profileByDevice, shapeListing,
  LISTING_CATEGORIES, sanitizeListingHtml, bannedCheck, putImage, putVideo, nowMs,
  awardLucre, LUCRE_AWARDS, isOperator, isBanActive, bannedMemberCheck,
  aiCardVerdict,
} from "./_lib.js";

const CARD_CATEGORIES = ["Pokemon Cards", "Sports Cards", "Other TCG", "Graded Slabs"];

export async function onRequestGet({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const q = new URL(request.url).searchParams;
  const kind = q.get("kind") || null;
  const category = q.get("category") || null;
  const profileId = q.get("profile_id") ? Number(q.get("profile_id")) : null;
  const limit = Math.min(Math.max(parseInt(q.get("limit") || "60", 10) || 60, 1), 100);
  // Adult listings stay hidden unless the caller is age-verified —
  // same gate as the 18+ forum (posts.js). Anonymous callers see
  // no adult listings at all, including on a member's shop page.
  const caller = q.get("device_id") ? await profileByDevice(db, String(q.get("device_id"))) : null;
  const callerVerified = !!caller && caller.age_verified === 1;
  const noCol = (e) => /no such column|no column named/i.test(String((e && e.message) || e));
  let results;
  try {
    const q = await db.prepare(
      `SELECT l.*, s.id AS seller_id, s.username AS seller_username, s.occupation AS seller_occupation,
              s.avatar_blob_key AS seller_avatar, s.payout_method AS seller_payout_method, s.payout_handle AS seller_payout_handle,
              s.banned AS seller_banned, s.banned_until AS seller_banned_until
       FROM listings l JOIN profiles s ON s.id = l.profile_id ORDER BY l.id DESC LIMIT 200`,
    ).all();
    results = q.results;
  } catch (e) {
    if (!noCol(e)) throw e;
    // banned_until column not there yet — a ban reads as permanent
    // (the old flag), which is the safe direction.
    const q = await db.prepare(
      `SELECT l.*, s.id AS seller_id, s.username AS seller_username, s.occupation AS seller_occupation,
              s.avatar_blob_key AS seller_avatar, s.payout_method AS seller_payout_method, s.payout_handle AS seller_payout_handle,
              s.banned AS seller_banned
       FROM listings l JOIN profiles s ON s.id = l.profile_id ORDER BY l.id DESC LIMIT 200`,
    ).all();
    results = q.results;
  }
  const out = [];
  for (const r of (results || [])) {
    if (r.status !== "active") continue;
    // Banned sellers (Build 5) — their existing listings stay in the
    // database but stop showing anywhere, server-side. The operator
    // still sees them (to review / unban); the seller sees their own.
    // A timed ban that already expired doesn't hide anything.
    if (isBanActive({ banned: r.seller_banned, banned_until: r.seller_banned_until }) && !(caller && (caller.id === r.profile_id || isOperator(env, caller)))) continue;
    // Private sales are invisible to everyone except the seller, the
    // one buyer, and the operator (who sees every sale).
    if (r.is_private === 1 && !(caller && (caller.id === r.profile_id || caller.id === r.private_buyer_id || isOperator(env, caller)))) continue;
    if (r.is_adult === 1 && !callerVerified) continue;
    if (kind && r.kind !== kind) continue;
    if (category && r.category !== category) continue;
    if (profileId && r.profile_id !== profileId) continue;
    out.push(await shapeListing(db, r, {
      id: r.seller_id, username: r.seller_username, occupation: r.seller_occupation,
      avatar_blob_key: r.seller_avatar, payout_method: r.seller_payout_method, payout_handle: r.seller_payout_handle,
    }));
    if (out.length >= limit) break;
  }
  return json({ listings: out });
}

export async function onRequestPost({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const a = await readJson(request);
  const fail = (error) => json({ ok: false, error, listing_id: null });
  const me = await profileByDevice(db, String(a.device_id || ""));
  if (!me) return fail("Create your profile first — selling needs a storefront.");
  // Ban (Build 5) — a banned member can't list at all. This was the
  // hole: posts and comments checked bannedMemberCheck, listings didn't.
  const bannedMember = bannedMemberCheck(me);
  if (bannedMember) return fail(bannedMember);
  if (!["sale", "trade", "flea"].includes(a.kind)) return fail("Pick sale, trade, or flea.");
  // Square era: no bank-linking / identity gate on listing. Card
  // sales are collected by Square, the seller net (minus 6%) is
  // ledger-credited and paid out manually to the payout method +
  // handle on their profile.
  if (!LISTING_CATEGORIES.includes(a.category)) return fail("Pick a category for the listing.");
  // Private sales (DMs) — same Square system as the Flea Market, one
  // buyer only. source_listing_id = AUTO-ATTACH (the primary path): the
  // sale started from a listing, so the title, price, description, and
  // photos carry over exactly — no retyping, no mistyped price, the
  // price is right. Manual entry (title + price typed in) is
  // the fallback when no listing is attached. Before payment the seller
  // must pick PHYSICAL or DIGITAL — that choice drives checkout
  // (physical: item + shipping; digital: no shipping, "Digital
  // Asset" label + CS# + watermarked copy).
  let privateBuyerId = null;
  let isPrivate = false;
  let sourceListing = null;
  if (a.private_buyer_id != null) {
    isPrivate = true;
    privateBuyerId = Number(a.private_buyer_id);
    if (!privateBuyerId || privateBuyerId === me.id) return fail("A private sale needs a real buyer — someone other than you.");
    const pb = await db.prepare("SELECT id FROM profiles WHERE id = ? LIMIT 1").bind(privateBuyerId).first();
    if (!pb) return fail("That buyer doesn't exist.");
    if (a.kind !== "sale") return fail("Private sales are sale listings — trades and auctions stay public.");
    if (a.source_listing_id != null) {
      sourceListing = await db.prepare("SELECT * FROM listings WHERE id = ? LIMIT 1").bind(Number(a.source_listing_id)).first();
      if (!sourceListing) return fail("The listing this sale started from is gone — type the item in manually instead.");
      if (sourceListing.profile_id !== me.id) return fail("You can only attach your own listing to a private sale.");
      if (sourceListing.status !== "active") return fail("That listing already sold — type the item in manually instead.");
      if (sourceListing.is_private === 1) return fail("That listing is already a private sale — start from a public listing instead.");
    }
  }
  const title = sourceListing ? sourceListing.title : String(a.title || "").trim();
  if (title.length < 3 || title.length > 120) return fail("Title needs 3–120 characters.");
  const rawDescription = sourceListing ? sourceListing.description : String(a.description || "").trim();
  const description = sanitizeListingHtml(rawDescription);
  if (description.length < 1 || rawDescription.length > 6000) return fail("Description needs 1–6000 characters.");
  const priceCents = sourceListing ? sourceListing.price_cents : Math.round(Number(a.price_cents) || 0);
  if (priceCents < 0 || priceCents > 100000000) return fail("Price has to be between $0 and $1,000,000.");
  const banned = bannedCheck(`${title} ${description}`);
  if (banned) return fail(`That listing mentions "${banned}", which is not allowed here. No firearms, ammunition, or illegal items — ever.`);
  // Member shops — listing type: physical (ships), digital (the photos
  // ARE the product — watermarked + CS#-logged on sale), or dropship
  // (seller ships from their supplier; no supplier integration — the
  // seller fulfils and states the handling time).
  const listingType = ["physical", "digital", "dropship"].includes(a.listing_type) ? a.listing_type : "physical";
  if (isPrivate && listingType === "dropship") return fail("Private sales are physical or digital only — pick one before payment.");
  const isAdult = a.is_adult === true || a.is_adult === 1;
  if (isAdult) {
    // Same gate as adult posts (posts.js): operator-reviewed photo ID
    // only — a typed birthday alone is never enough. Adult listings
    // are sale listings only (no adult trades or auctions).
    if (me.age_verified !== 1) return fail("Adult listings need age verification first — verify your age with a photo ID (Rules & After Dark). A typed birthday alone is never enough.");
    if (a.kind !== "sale") return fail("Adult content lists as a sale listing only — no adult trades or auctions.");
  }
  let shippingCents = Math.round(Number(a.shipping_cents) || 0);
  if (shippingCents < 0 || shippingCents > 999900) return fail("Shipping has to be between $0 and $9,999.");
  if (listingType === "digital") {
    shippingCents = 0; // digital content has no shipping
  } else if (shippingCents <= 0) {
    // Buyer always pays shipping on physical goods — never free shipping.
    return fail("Set a shipping charge — the buyer pays shipping on physical items, never free shipping.");
  }
  // Seller payment links are retired for member listings: buys run
  // through Square collection + the 6% ledger, so a hand-pasted link
  // (which would bypass the cut) is ignored. The legacy link column
  // is written '' (NOT NULL on the member-shops migration) and never
  // read as a link.
  const legacyLink = "";
  const handlingTime = String(a.handling_time || "").trim().slice(0, 120);
  // Best Offer: sale listings take offers unless the seller opts out.
  const allowsOffers = a.kind === "sale" && a.allows_offers !== false && a.allows_offers !== 0 ? 1 : 0;
  const allowsOffersOptOut = a.kind === "sale" && (a.allows_offers === false || a.allows_offers === 0);
  // Photos (Dec 25, 2026): up to 10 per listing. The first three keys
  // fill the classic columns; keys 4-10 are saved as JSON in
  // listings.extra_image_keys (migration file:
  // dec25-multi-images-migration.sql — saved best-effort after the
  // insert, so a not-yet-migrated table keeps the first 3 and the
  // response says the rest were skipped, never silent).
  const photoInputs = [...(a.images || [])];
  if (a.image && photoInputs.length === 0) photoInputs.push(a.image);
  if (photoInputs.length > 10) {
    return fail("Listings take up to 10 photos — pick your best ten.");
  }
  const firstPhoto = photoInputs[0] ?? null;
  // Creator menu / packages (2026-11-21, §12.8 fix): a digital private
  // sale may attach a staged package INSTEAD of photos — the package
  // files are the product, delivered to "My stuff" via the CS# record
  // on payment confirmation. The package must be the seller's, with
  // its zip uploaded. (Also fixes a latent bug in the old rule: a
  // source listing's photos carry over below, but the old check
  // refused the listing before that carry-over could happen.)
  let packageId = null;
  if (a.package_id != null) {
    if (listingType !== "digital") return fail("Packages attach to digital listings only — a package is the product the buyer downloads.");
    const pkg = await db.prepare("SELECT * FROM creator_packages WHERE id = ? LIMIT 1").bind(Number(a.package_id)).first();
    if (!pkg) return fail("That package is gone — pick a staged package from your vault.");
    if (pkg.profile_id !== me.id) return fail("That package isn't yours.");
    if (!pkg.zip_key) return fail("That package has no uploaded zip yet — upload it in your vault first.");
    packageId = pkg.id;
  }
  if (listingType === "digital" && !firstPhoto && !packageId && !sourceListing) return fail("Digital listings need at least one photo — the photos are the product the buyer gets — or attach a package from your vault.");
  // Server-verdict rule (Dec 29, 2026 security fix): the verdict
  // stored — and gated on below — is the SERVER's own, never the
  // client's claim. Before this, a member could submit
  // verification_status "looks_consistent" with no check ever
  // running and sail through the trade gate. The server re-runs the
  // AI check on the first photo right here; a relist with no fresh
  // photos carries the SOURCE listing's stored verdict (already a
  // server verdict). When the check can't run, vs stays
  // "not_checked" and the trade gate below fails the listing
  // plainly, same as card-check's own honest unavailable message.
  let vs = "not_checked";
  let vsSummary = "";
  if (sourceListing && photoInputs.length === 0) {
    vs = String(sourceListing.verification_status || "not_checked");
    vsSummary = String(sourceListing.verification_summary || "");
  } else if (photoInputs.length) {
    const verdict = await aiCardVerdict(env, photoInputs[0]);
    if (verdict) { vs = verdict.status; vsSummary = verdict.summary; }
  }
  if (a.kind === "trade") {
    if (!firstPhoto) return fail("Trades need a clear photo of the actual item — verification before trade is the rule here, so a photo is required.");
    if (!vs || vs === "not_checked") return fail("Run the AI authenticity check on the photo first — trade listings can't go live unverified (not_checked).");
    if (vs === "likely_fake_or_proxy") return fail("The AI check flagged this photo as likely fake or a proxy, so it can't be offered for trade. If you think that's wrong, post it in Card Check first and let the community vote, then try again with their verdict in the description.");
    if (vs === "needs_clearer_photo") return fail("The AI check couldn't judge that photo — retake it clearer (front, straight-on, good light) and run the check again before listing for trade.");
  }
  if (CARD_CATEGORIES.includes(a.category) && vs === "likely_fake_or_proxy") {
    return fail("The AI check flagged this photo as likely fake or a proxy, so it can't be listed for sale or auction either. Post it in Card Check for a community verdict first.");
  }
  if (a.kind !== "trade" && priceCents <= 0) return fail("Set a starting price above $0.");
  const photoKeys = [null, null, null];
  const extraPhotoKeys = [];
  for (let i = 0; i < photoInputs.length; i++) {
    const up = await putImage(env, "listing-images", String(a.device_id), photoInputs[i], 2500000);
    if (!up.ok) return fail(up.error);
    if (i < 3) photoKeys[i] = up.key; else extraPhotoKeys.push(up.key);
  }
  // Auto-attach: no fresh photos on the form means the source listing's
  // photos carry over (same R2 objects — no bytes copied).
  if (sourceListing && photoInputs.length === 0) {
    try { for (const k of JSON.parse(sourceListing.extra_image_keys || "[]")) if (k) extraPhotoKeys.push(String(k)); } catch { /* no extras to carry */ }
    photoKeys[0] = sourceListing.image_blob_key ?? null;
    photoKeys[1] = sourceListing.image2_blob_key ?? null;
    photoKeys[2] = sourceListing.image3_blob_key ?? null;
  }
  // One short video clip: max 30 seconds (checked in the browser before
  // upload) and 15 MB (checked here) — enough to show the item moving,
  // light enough not to eat data. Stored in the same IMAGES R2 bucket
  // under "listing-videos/" — no new bucket.
  let videoClipKey = null;
  if (a.video_clip) {
    const vup = await putVideo(env, "listing-videos", String(a.device_id), a.video_clip, 15000000);
    if (!vup.ok) return fail(vup.error);
    videoClipKey = vup.key;
  }
  const now = nowMs();
  const insertVals = [me.id, a.kind, a.category, title, description, priceCents,
    String(a.trade_wanted || "").trim().slice(0, 500), a.allow_comments === false ? 0 : 1,
    photoKeys[0], photoKeys[1], photoKeys[2],
    a.gif_url ? String(a.gif_url).slice(0, 500) : null,
    vs.slice(0, 40), vsSummary.slice(0, 800), "active", now, now,
    listingType, shippingCents, isAdult ? 1 : 0, legacyLink, handlingTime, allowsOffers, videoClipKey, isPrivate ? 1 : 0, privateBuyerId, packageId];
  let r;
  try {
    r = await db.prepare(
      `INSERT INTO listings (profile_id, kind, category, title, description, price_cents, trade_wanted, allow_comments,
         image_blob_key, image2_blob_key, image3_blob_key, gif_url, verification_status, verification_summary, status, created_at, updated_at,
         listing_type, shipping_cents, is_adult, stripe_link, handling_time, allows_offers, video_clip_key, is_private, private_buyer_id, package_id)
       VALUES (${insertVals.map(() => "?").join(", ")})`,
    ).bind(...insertVals).run();
  } catch (e) {
    if (!/no such column|no column named/i.test(String((e && e.message) || e))) throw e;
    // The member-shops migration hasn't run yet. Saving without the
    // new columns would silently lose the type/shipping/adult/link/
    // handling — and an adult listing saved unflagged would show to
    // everyone. So when any of them is set, fail plainly instead of
    // saving a wrong listing; a plain physical listing saves as before.
    // A private listing MUST fail here — saved without is_private it
    // would show publicly to everyone. A package link MUST fail here
    // too — saved without it, the digital sale would have no file to
    // deliver.
    if (isAdult || listingType !== "physical" || shippingCents > 0 || legacyLink || handlingTime || allowsOffersOptOut || videoClipKey || isPrivate || packageId) {
      return fail("The shop is still running a quick database update — try listing again in a bit. Nothing saved yet.");
    }
    r = await db.prepare(
      `INSERT INTO listings (profile_id, kind, category, title, description, price_cents, trade_wanted, allow_comments,
         image_blob_key, image2_blob_key, image3_blob_key, gif_url, verification_status, verification_summary, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
    ).bind(me.id, a.kind, a.category, title, description, priceCents,
      String(a.trade_wanted || "").trim().slice(0, 500), a.allow_comments === false ? 0 : 1,
      photoKeys[0], photoKeys[1], photoKeys[2],
      a.gif_url ? String(a.gif_url).slice(0, 500) : null,
      vs.slice(0, 40), vsSummary.slice(0, 800), now, now).run();
  }
  // Buy request (DM): if this private sale answers one, close the loop
  // — the request becomes 'listed' with the new listing attached, so
  // the buyer sees it as done. Silent if the requests table isn't
  // there yet (then no request could exist to link).
  if (isPrivate && a.private_sale_request_id != null) {
    try {
      await db.prepare(
        "UPDATE private_sale_requests SET status = 'listed', listing_id = ?, updated_at = ? WHERE id = ? AND seller_id = ? AND buyer_id = ? AND status IN ('open', 'accepted')",
      ).bind(r.meta.last_row_id, now, Number(a.private_sale_request_id), me.id, privateBuyerId).run();
    } catch { /* requests table not there yet — nothing to link */ }
  }
  // Lucre (v3.11) — 10 for putting up a listing, once per listing.
  const lw = await awardLucre(db, me.id, LUCRE_AWARDS.listing, "listing", String(r.meta.last_row_id));
  const out = { ok: true, error: null, listing_id: r.meta.last_row_id };
  // Extra photos 4-10 (Dec 25, 2026) — best-effort: if the
  // extra_image_keys column isn't there yet (migration not run), the
  // listing still goes live with its first 3 photos and the response
  // says the rest were skipped, never silent.
  if (extraPhotoKeys.length) {
    try {
      await db.prepare("UPDATE listings SET extra_image_keys = ? WHERE id = ?").bind(JSON.stringify(extraPhotoKeys), r.meta.last_row_id).run();
    } catch { out.extra_photos_skipped = true; }
  }
  if (lw.awarded) out.lucre = { awarded: true, balance: lw.balance };
  return json(out);
}
