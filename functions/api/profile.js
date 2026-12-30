// GET /api/profile?device_id= — getMyProfile
// POST /api/profile — saveProfile (create or update the account for a device).
// One account per person: full name (>= 2 chars) + date of birth, unique as
// a pair; username 2-24 [A-Za-z0-9_.-], unique. Full name is never shown
// publicly. New accounts also need the rules agreement + the math
// human-check. No age proof is required to join — only for the 18+ area.
import {
  json, noDb, getDb, readJson, profileByDevice, shapeProfile,
  checkChallenge, putImage, putVideo, putAudio, fileUrl, imageUrl, nowMs, sanitizeLayoutCss, parseTopFriendIds,
  cleanTheme, cleanMyLinks, cleanProfileButtons, SLUG_RE, slugChangeCheck,
  createNotification, cleanWebsiteShow, RELATIONSHIP_IDS, ZODIAC_IDS,
  recordActivityDay, grantUnlocks, parseTheme, isFreeFrame, unlockForFrame,
  isFreeDivider, unlockForDivider,
  badgeListFor, cleanDisplayBadges, adultCreatorIds, awardLucre, LUCRE_AWARDS, lucreOwned, LUCRE_STORE_PRICES,
  deliverOutbound, isOperator, recordAuditLog, topFriendCards, snapshotProfileLook,
} from "./_lib.js";

// Top Friends, resolved server-side (2026-12-18, structural fix) —
// shapeProfile carries only top_friend_ids, so every client consumer
// that renders a member page from the OWN-profile shape (above all the
// Design editor's Preview) had to re-resolve the cards itself, and the
// preview's fetch-based resolution raced/missed in the real browser:
// Preview showed NO Top Friends box while the live page (which uses
// /api/members/:id, resolved server-side) showed Top 4. Resolve here,
// exactly as members/[id].js does — ids sliced to the member's picked
// topfriends_count, cards built by topFriendCards — so the profile
// shape ALWAYS carries the same top_friends the live page renders.
// Best-effort: any failure leaves an empty list, never an error.
async function withTopFriends(db, row, shaped) {
  try {
    const tfCount = parseTheme(row.profile_theme).topfriends_count || 8;
    shaped.top_friends = await topFriendCards(db, (shaped.top_friend_ids || []).slice(0, tfCount));
  } catch { shaped.top_friends = []; }
  return shaped;
}
import { txEmailHtml } from "./_mail.js";
import {
  hashPassword, checkPasswordStrength, isValidEmail, issueToken,
  VERIFY_TOKEN_TTL_MS,
} from "./_auth.js";


// Vicinova simple-editor flags (Dec 13 2026, staged) — owner-set
// age_restricted + starter preset/background name. _lib.js parseTheme
// strips unknown theme keys, so these live in a lazy table (same
// pattern as member_blocks in direct-messages.js); no migration run
// needed, and a missing table reads as "not restricted".
export async function ensureHreFlags(db) {
  await db.prepare(
    "CREATE TABLE IF NOT EXISTS hre_profile_flags (profile_id INTEGER PRIMARY KEY, age_restricted INTEGER NOT NULL DEFAULT 0, hre_preset INTEGER, hre_bg TEXT NOT NULL DEFAULT '', updated_at INTEGER NOT NULL DEFAULT 0)",
  ).run();
}
export async function hreFlagsFor(db, profileId) {
  try {
    await ensureHreFlags(db);
    const r = await db.prepare("SELECT age_restricted, hre_preset, hre_bg FROM hre_profile_flags WHERE profile_id = ? LIMIT 1").bind(profileId).first();
    return { age_restricted: !!(r && r.age_restricted === 1), hre_preset: r && r.hre_preset != null ? Number(r.hre_preset) : null, hre_bg: r ? String(r.hre_bg || "") : "" };
  } catch { return { age_restricted: false, hre_preset: null, hre_bg: "" }; }
}
// A viewer may see age-restricted pages only when ID age-verified AND
// not under 18 by their stored birthday (a typed birthday alone never
// verifies; it can only ever further restrict).
export function viewerAdultVerified(row) {
  if (!row || row.age_verified !== 1) return false;
  const b = String(row.birthday || "");
  if (/^\d{4}-\d{2}-\d{2}$/.test(b)) {
    const dob = new Date(b + "T00:00:00Z"), now = new Date();
    let age = now.getUTCFullYear() - dob.getUTCFullYear();
    if (now.getUTCMonth() < dob.getUTCMonth() || (now.getUTCMonth() === dob.getUTCMonth() && now.getUTCDate() < dob.getUTCDate())) age--;
    if (age < 18) return false;
  }
  return true;
}

export async function onRequestGet({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const deviceId = new URL(request.url).searchParams.get("device_id") || "";
  const row = await profileByDevice(db, deviceId);
  // Operator edit-a-member (Build 5) — the Admin panel loads a member's
  // settings into the same editor. Operator-only, and the response
  // blanks the fields the operator must never see or change from here:
  // recovery email, payout method/handle, SMS number. The password
  // hash never leaves the server (shapeProfile only carries a boolean).
  const targetId = Number(new URL(request.url).searchParams.get("profile_id") || 0);
  if (targetId && row && isOperator(env, row) && targetId !== row.id) {
    const t = await db.prepare("SELECT * FROM profiles WHERE id = ? LIMIT 1").bind(targetId).first();
    if (!t) return json({ profile: null });
    const tp = shapeProfile(t);
    await withTopFriends(db, t, tp);
    tp.recovery_email = ""; tp.pending_email = "";
    tp.payout_method = ""; tp.payout_handle = ""; tp.sms_number = "";
    Object.assign(tp, await hreFlagsFor(db, t.id));
    return json({ profile: tp, operator_edit: true });
  }
  if (!row) return json({ profile: null });
  // v3.9 — daily usage: loading the community counts as a day, and any
  // newly-earned frame unlocks are granted here. Both are best-effort
  // (missing tables before the migration just no-op).
  await recordActivityDay(db, row.id);
  const grants = await grantUnlocks(db, row.id);
  const profile = shapeProfile(row);
  await withTopFriends(db, row, profile);
  profile.unlocked_frames = grants.unlocked;
  profile.unlock_counts = grants.counts;
  // Badges (v3.9) — full list with earned flags for the Badge display,
  // plus the display-slot facts the picker needs.
  profile.badges = badgeListFor(grants.unlocked);
  profile.is_regular_seller = grants.unlocked.includes("badge:sales-5");
  profile.is_adult_seller = (await adultCreatorIds(db, [row.id])).has(row.id);
  Object.assign(profile, await hreFlagsFor(db, row.id));
  return json({ profile });
}

const USERNAME_RE = /^[A-Za-z0-9_.-]+$/;

// Payout method (2026-11-22) — the Edit Profile dropdown. Google Pay is
// NOT on it: Google killed US person-to-person payments on June 4, 2024
// (Google Wallet has no P2P in the US). A stored value outside this list
// is a legacy free-text value — it is never wiped or rejected (see below).
const PAYOUT_METHODS = ["Chime", "Varo", "Cash App", "Venmo", "PayPal", "Zelle", "Apple Cash", "Other"];

export async function onRequestPost({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const a = await readJson(request);
  const fail = (error) => json({ ok: false, error, profile: null });
  const deviceId = String(a.device_id || "");
  if (deviceId.length < 8 || deviceId.length > 128) return fail("Missing device id.");
  let existing = await profileByDevice(db, deviceId);

  // Operator edit-a-member (Build 5) — POST /api/profile accepts an
  // operator-supplied profile_id target. Operator role only (checked
  // here, server-side — the same isOperator gate admin.js uses).
  // From here on, `existing` IS the target member, so the whole save
  // below writes their row, not the operator's. EXCLUDED from operator
  // edits, always: slug (page_slug), password, recovery email,
  // contact email (it doubles as the recovery address), payout method
  // + handle, SMS number, full name, birthday, and the terms flag.
  // The operator can change the look, bio, links, Top Friends, theme,
  // avatar/banner/video (upload-for-member rides this same save).
  let operatorEdit = false;
  let operatorTargetId = null;
  let operatorActorId = null;
  if (a.profile_id != null && existing && isOperator(env, existing)) {
    const tid = Number(a.profile_id);
    if (Number.isInteger(tid) && tid > 0 && tid !== existing.id) {
      const trow = await db.prepare("SELECT * FROM profiles WHERE id = ? LIMIT 1").bind(tid).first();
      if (!trow) return fail("That member doesn't exist.");
      operatorEdit = true;
      operatorTargetId = tid;
      operatorActorId = existing.id;
      delete a.page_slug; delete a.password; delete a.password_confirm;
      delete a.recovery_email; delete a.contact_email; delete a.sms_number;
      delete a.payout_method; delete a.payout_handle;
      delete a.full_name; delete a.birthday; delete a.terms_agreed;
      existing = trow;
    }
  }

  // Payout method: only a listed value (or "" for none) is ever written.
  // A submitted value outside the list is a legacy free-text value the
  // dropdown can't spell — on edit, keep the member's existing stored
  // value instead of wiping it or storing junk; on signup there is
  // nothing to keep, so it stores "". A bare "Other" stores as-is.
  var pmRaw = typeof a.payout_method === "string" ? a.payout_method.trim() : "";
  var pm = (pmRaw === "" || PAYOUT_METHODS.indexOf(pmRaw) !== -1) ? pmRaw : (existing ? (existing.payout_method || "") : "");

  // Set the profile picture from a stored gallery photo (v3.21) — runs
  // BEFORE the username checks below on purpose: a bare set-avatar
  // call sends no username, and this branch is avatar-only (only
  // avatar_blob_key changes), so it must never blank the bio,
  // occupation, or any other field the full save rewrites.
  if (a.avatar_gallery_id) {
    if (!existing) return fail("Create your account first — the profile picture lives on an account.");
    const row = await db.prepare("SELECT * FROM gallery_photos WHERE id = ? LIMIT 1").bind(Number(a.avatar_gallery_id)).first();
    if (!row || row.profile_id !== existing.id) return fail("That photo isn't yours.");
    // The profile picture can only be Friends or Members (2026-11-21)
    // — a Public or Private photo picked as the pfp becomes Members
    // (the account-only level), so the rule holds the moment it becomes
    // the avatar. The client tells the member it changed.
    let coerced = false;
    if (row.visibility === "public" || row.visibility === "private") {
      try {
        await db.prepare("UPDATE gallery_photos SET visibility = 'members' WHERE id = ?").bind(row.id).run();
        coerced = true;
      } catch { /* visibility column not there yet — avatar still sets */ }
    }
    await db.prepare("UPDATE profiles SET avatar_blob_key = ?, updated_at = ? WHERE id = ?").bind(row.blob_key, nowMs(), existing.id).run();
    return json({ ok: true, error: null, avatar_url: imageUrl(row.blob_key), avatar_visibility: coerced ? "members" : (row.visibility || "public"), visibility_coerced: coerced });
  }

  // Username (2026-11-25, Puck editor fix): partial saves — the page
  // designer, the code saver, any future editor — post only the fields
  // they change, so an omitted username on an UPDATE keeps the member's
  // existing username instead of failing with the "Username needs 2–24"
  // error (that error is what silently broke every designer save: the
  // designer posted profile_theme only, the server rejected the whole
  // save, and the blocks never persisted). New signups still need a
  // username in the request.
  let username = String(a.username || "").trim();
  if (!username && existing) username = existing.username || "";
  if (username.length < 2 || username.length > 24 || !USERNAME_RE.test(username)) {
    return fail("Username needs 2–24 letters, numbers, _ . or - only.");
  }
  const clash = await db.prepare("SELECT id FROM profiles WHERE username = ? LIMIT 1").bind(username).first();
  if (clash && (!existing || clash.id !== existing.id)) {
    return fail("That username is already taken — try another one.");
  }

  // Password auth (2026-11-22) — new signups set a password during
  // signup; it's how they sign back in anywhere. Collected here so the
  // same save stores it; the hash is written after the INSERT below.
  let signupRecoveryEmail = "";
  let passwordPending = false;
  let recoveryEmailPending = false;
  if (!existing) {
    const fullName = String(a.full_name || "").trim();
    if (fullName.length < 2) return fail("Add your full name — one account per person, and name + date of birth is how we keep it that way. Your full name is never shown publicly.");
    if (!a.birthday || !/^\d{4}-\d{2}-\d{2}$/.test(a.birthday)) return fail("Add your date of birth — it pairs with your name for the one-account-per-person rule. Only the month and day are ever shown publicly, never the year.");
    if (!a.terms_agreed) return fail("Tick the agreement box — every member agrees to the street rules when they join.");
    if (!checkChallenge(a.bot_token || "", Number(a.bot_answer))) return fail("That human-check answer wasn't right — grab a fresh question and try again.");
    // One account per person, case-insensitive, whitespace-collapsed.
    const nameKey = fullName.toLowerCase().replace(/\s+/g, " ");
    const { results } = await db.prepare("SELECT full_name, birthday FROM profiles").all();
    const dupe = (results || []).find(
      (p) => (p.full_name || "").trim().toLowerCase().replace(/\s+/g, " ") === nameKey && p.birthday === a.birthday,
    );
    if (dupe) return fail("An account already exists for that name + date of birth — one account per person. If that's you, you're already on the street; if you lost access, that's the account to recover, not a new one.");
    // Password (required at signup) + optional recovery email.
    const pwError = checkPasswordStrength(a.password);
    if (pwError) return fail(pwError);
    if (String(a.password) !== String(a.password_confirm || "")) return fail("Those two passwords don't match — type the same one twice.");
    signupRecoveryEmail = typeof a.recovery_email === "string" ? String(a.recovery_email).trim().toLowerCase() : "";
    if (signupRecoveryEmail && !isValidEmail(signupRecoveryEmail)) return fail("That recovery email doesn't look like an email address.");
  }

  // v3.4 — avatar: a bad picture must NEVER kill the whole save. If
  // the upload fails (too big, wrong type, storage not ready), keep
  // going without it and tell the member exactly why — the client
  // shows avatar_error in the save notice.
  let avatarKey = undefined; // undefined = keep
  let avatarError = null;
  if (a.remove_avatar) avatarKey = null;
  else if (a.avatar) {
    const up = await putImage(env, "avatars", deviceId, a.avatar, 1500000);
    if (!up.ok) avatarError = up.error;
    else avatarKey = up.key;
  }
  // v3.7 — banner / cover photo: same pattern as the avatar. A bad
  // banner never kills the whole save; the client shows banner_error.
  let bannerKey = undefined; // undefined = keep
  let bannerError = null;
  if (a.remove_banner) bannerKey = null;
  else if (a.banner) {
    const up = await putImage(env, "banners", deviceId, a.banner, 2500000);
    if (!up.ok) bannerError = up.error;
    else bannerKey = up.key;
  }
  // v3.10 — one profile video (YouTube link or an uploaded clip, stored
  // in R2 under "profile-video/"). Same pattern as the avatar: a bad
  // video never kills the whole save; the client shows video_error.
  // An upload wins over a YouTube link; removing clears both.
  let videoKey = undefined; // undefined = keep
  let videoError = null;
  if (a.remove_video) videoKey = null;
  else if (a.video) {
    const up = await putVideo(env, "profile-video", deviceId, a.video, 15000000);
    if (!up.ok) videoError = up.error;
    else videoKey = up.key;
  }
  // 2026-11-23 — one uploaded track (Bands). Same pattern as the video:
  // a bad track never kills the whole save; the client shows
  // music_error. An upload is stored with the rights declaration the
  // member ticked; it only plays on the page once the operator approves
  // it. Removing clears the track and both flags.
  let musicKey = undefined; // undefined = keep
  let musicError = null;
  if (a.remove_music) musicKey = null;
  else if (a.music) {
    const up = await putAudio(env, "profile-music", deviceId, a.music, 10000000);
    if (!up.ok) musicError = up.error;
    else musicKey = up.key;
  }

  const now = nowMs();
  const str = (v, max) => String(v ?? "").trim().slice(0, max);
  // MySpace throwback v2 — only written when the request carries them.
  // If the v2 migration hasn't been run yet the UPDATE fails with
  // "no such column" and we retry with just the v1 columns, so an edit
  // never breaks — the client is told via v2_pending.
  // Layout presets the client may apply through Edit Profile. Store
  // layouts ("store:*") are in this list too — they can only be set
  // through the Layout Store (free, or bought with Lucre), and the
  // store applies them through this same POST, so the server must
  // accept them here. The client picker never lists store ids, so
  // nobody can claim a priced layout by typing its id in Edit Profile.
  const LAYOUT_PRESETS = ["", "classic", "neon", "midnight", "candy", "afterdark", "creatorgold", "candyshop", "arcade", "ocean", "custom",
    // The Layout Store's built-in presets (2026-11-25, Puck presets):
    // the client sends them as "preset:<id>" (storeItemById wraps
    // each LAYOUT_PRESETS item that way, and the hub label reads the
    // stored id back through storeLayoutName). Before this, the
    // server only listed the bare ids, so every "preset:xxx" apply
    // was silently ignored — the look saved (theme + layout_css) but
    // the preset label never updated, which is how a stale label
    // like "Horror Lover" could stick after the look had changed.
    // These nine are the free built-in presets; the priced layouts
    // are the "store:xxx" ids below, unchanged.
    "preset:classic", "preset:neon", "preset:midnight", "preset:candy", "preset:afterdark", "preset:creatorgold", "preset:candyshop", "preset:arcade", "preset:ocean",
    "store:rainy-night", "store:clean-professional", "store:facebook-style",
    "store:instagram-style", "store:80s-arcade", "store:kitsune-shrine",
    "store:horror-lover", "store:stardust-diner", "store:deep-forest",
    "store:cyber-street", "store:neon-rain", "store:golden-shrine",
    "store:vaporwave-sunset", "store:retro-terminal", "store:candy-pop",
    "store:midnight-garden", "store:arcade80s", "store:shopfront",
    "store:band-stand", "store:portfolio", "store:neojapan-rain",
    "store:neojapan-night", "store:brass-knuckles", "store:too-much",
    "store:cat-faces", "store:burton", "store:christmas-cozy",
    "store:christmas-lights",
    "store:gallery-neon-skyline", "store:gallery-midnight-typewriter", "store:gallery-candy-shop-pop",
    "store:gallery-golden-shrine", "store:gallery-arcade-insert-coin", "store:gallery-classic-2005",
    "store:gallery-rainy-dusk", "store:gallery-night-garden", "store:gallery-cafe-window",
    "store:gallery-canon-strings"];
  const v2Sets = [];
  const v2Vals = [];
  if (Array.isArray(a.top_friends)) {
    const ids = parseTopFriendIds(a.top_friends.join(","));
    v2Sets.push("top_friends = ?");
    v2Vals.push(ids.join(","));
  }
  if (typeof a.layout_css === "string") {
    v2Sets.push("layout_css = ?");
    v2Vals.push(sanitizeLayoutCss(a.layout_css));
  }
  // Layout preset (v3.10, store v3.11, user layouts v3.12) — a known
  // store preset, "custom" for hand-written CSS, or a member-published
  // layout "user:<id>" (validated as a real published layout below).
  // Anything else is ignored, never stored.
  if (typeof a.layout_preset === "string" && (LAYOUT_PRESETS.includes(a.layout_preset) || /^user:\d+$/.test(a.layout_preset))) {
    // Ownership + existence guards (Dec 29, 2026 security fix):
    // a PRICED Layout Store preset ("store:*" with a Lucre price)
    // may only be set by a member who actually owns it — before
    // this, any member could store a priced preset id directly
    // through Edit Profile and get the paid look free (the store's
    // own apply goes through this same POST, but only AFTER the
    // /lucre purchase records ownership). And a "user:<id>" preset
    // must point at a real published layout, as the comment above
    // always claimed but never checked. A blocked preset is simply
    // not stored; the rest of the save proceeds.
    let presetBlocked = false;
    if (a.layout_preset.startsWith("store:") && LUCRE_STORE_PRICES[a.layout_preset]) {
      let owned = [];
      try { owned = await lucreOwned(db, existing ? existing.id : 0); } catch { owned = []; }
      if (!owned.includes(a.layout_preset)) presetBlocked = true;
    } else if (a.layout_preset.startsWith("user:")) {
      const lid = Number(a.layout_preset.slice(5));
      let lay = null;
      try { lay = await db.prepare("SELECT id FROM user_layouts WHERE id = ? AND is_live = 1 LIMIT 1").bind(lid).first(); } catch { lay = null; }
      if (!lay) presetBlocked = true;
    }
    if (!presetBlocked) {
      v2Sets.push("layout_preset = ?");
      v2Vals.push(a.layout_preset);
    }
  }
  // Creator/Seller area (v3) — "What I sell" / "What I'm after". Same
  // graceful pattern as v2: if the v3 migration hasn't run yet, the
  // UPDATE fails with "no such column" and we retry without the v3
  // columns; the client is told via v3_pending.
  const v3Sets = [];
  const v3Vals = [];
  const cleanTypes = (list) => {
    const out = [];
    for (const t of (Array.isArray(list) ? list : [])) {
      const v = String(t || "").trim();
      if (v && !out.includes(v)) out.push(v);
    }
    return out;
  };
  const cleanTags = (list) => {
    const out = [];
    for (const t of (Array.isArray(list) ? list : [])) {
      const n = String(t || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24);
      if (n && n.length >= 2 && !out.includes(n)) out.push(n);
      if (out.length >= 8) break;
    }
    return out;
  };
  const CREATOR_GENRES_LOCAL = ["Photos", "Videos", "Custom Content", "Audio", "3D Models", "3D Print Files", "Developer Files", "Designs", "Art", "Apps", "Game Assets", "Adult Content", "Video games", "Refurbished tech", "3D prints", "Car parts", "Collectibles", "Tutor work", "Other"];
  if (Array.isArray(a.seller_types)) {
    v3Sets.push("seller_types = ?");
    v3Vals.push(cleanTypes(a.seller_types).filter((t) => CREATOR_GENRES_LOCAL.includes(t)).join(","));
  }
  if (Array.isArray(a.seller_tags)) {
    v3Sets.push("seller_tags = ?");
    v3Vals.push(cleanTags(a.seller_tags).join(","));
  }
  if (typeof a.seller_open_to === "string") {
    v3Sets.push("seller_open_to = ?");
    v3Vals.push(str(a.seller_open_to, 140));
  }
  // Member shops — the member's shop/brand name + tagline for their
  // shop page. Rides the v3 tier, so the graceful retry drops them
  // with the rest of v3 when the migration hasn't run yet.
  if (typeof a.shop_name === "string") {
    v3Sets.push("shop_name = ?");
    v3Vals.push(str(a.shop_name, 60));
  }
  if (typeof a.shop_tagline === "string") {
    v3Sets.push("shop_tagline = ?");
    v3Vals.push(str(a.shop_tagline, 140));
  }
  // Creator menu + content vault (2026-11-21) — the "Content sales
  // enabled" master toggle, near the top of Edit Profile. Rides the
  // v3 tier, same graceful retry as shop_name. Only an age-verified
  // member may turn it ON (the toggle does not replace the 18+
  // badge); anyone may turn it OFF. OFF hides the menu and stops
  // new sales; it does not delete staged content or cancel
  // in-flight orders. The toggle state itself is never public —
  // shapeMember deliberately never carries it.
  if (typeof a.content_sales_enabled === "boolean" || a.content_sales_enabled === 0 || a.content_sales_enabled === 1) {
    const want = a.content_sales_enabled === true || a.content_sales_enabled === 1 ? 1 : 0;
    if (want === 1 && (!existing || existing.age_verified !== 1)) {
      return fail("Content sales need age verification first — verify your age with a photo ID (Rules & After Dark). A typed birthday alone is never enough.");
    }
    v3Sets.push("content_sales_enabled = ?");
    v3Vals.push(want);
  }
  if (Number.isInteger(a.seller_price_min_cents) || Number.isInteger(a.seller_price_max_cents)) {
    const lo = Number.isInteger(a.seller_price_min_cents) ? Math.max(0, Math.min(a.seller_price_min_cents, 10000000)) : 0;
    const hi = Number.isInteger(a.seller_price_max_cents) ? Math.max(0, Math.min(a.seller_price_max_cents, 10000000)) : 0;
    v3Sets.push("seller_price_min_cents = ?", "seller_price_max_cents = ?");
    v3Vals.push(lo, hi >= lo ? hi : lo);
  }
  if (Array.isArray(a.buyer_types)) {
    v3Sets.push("buyer_types = ?");
    v3Vals.push(cleanTypes(a.buyer_types).filter((t) => CREATOR_GENRES_LOCAL.includes(t)).join(","));
  }
  if (Array.isArray(a.buyer_tags)) {
    v3Sets.push("buyer_tags = ?");
    v3Vals.push(cleanTags(a.buyer_tags).join(","));
  }
  if (Number.isInteger(a.buyer_budget_max_cents)) {
    v3Sets.push("buyer_budget_max_cents = ?");
    v3Vals.push(Math.max(0, Math.min(a.buyer_budget_max_cents, 10000000)));
  }
  // Music (v3.1) — A Steady Heart track picks (track numbers 1–21, max
  // 5, in the member's order) + the opt-in Vita Nova Radio player.
  // Same graceful pattern: they ride with the v3 columns, so if the
  // migration hasn't run yet the edit retries without them.
  if (Array.isArray(a.ash_tracks)) {
    const picks = [];
    for (const t of a.ash_tracks) {
      const n = Number(t);
      if (Number.isInteger(n) && n >= 1 && n <= 21 && !picks.includes(n)) picks.push(n);
      if (picks.length >= 5) break;
    }
    v3Sets.push("ash_tracks = ?");
    v3Vals.push(picks.join(","));
  }
  if (typeof a.show_vnr_player === "boolean" || a.show_vnr_player === 0 || a.show_vnr_player === 1) {
    v3Sets.push("show_vnr_player = ?");
    v3Vals.push(a.show_vnr_player === true || a.show_vnr_player === 1 ? 1 : 0);
  }
  // v3.3 — autoplay the Steady Wave player on the member page. Only
  // meaningful when show_vnr_player is on. Same graceful pattern: rides
  // with the v3 columns, so if the migration hasn't run yet the edit
  // retries without it.
  if (typeof a.autoplay_vnr === "boolean" || a.autoplay_vnr === 0 || a.autoplay_vnr === 1) {
    v3Sets.push("autoplay_vnr = ?");
    v3Vals.push(a.autoplay_vnr === true || a.autoplay_vnr === 1 ? 1 : 0);
  }
  // v3.2 — custom "Subscribe to my page" button text (max 40 chars;
  // empty falls back to the default) + the member-page theme pickers
  // (background color/image, text + accent colors, font — validated by
  // cleanTheme: hex colors, https:// image, allowlisted font only).
  // Same graceful pattern: they ride with the v3 columns.
  if (typeof a.subscribe_label === "string") {
    v3Sets.push("subscribe_label = ?");
    v3Vals.push(str(a.subscribe_label, 40) || "Subscribe to my page");
  }
  if (typeof a.profile_theme === "string" || (a.profile_theme && typeof a.profile_theme === "object")) {
    // v3.9 — locked frames can't be picked: if the submitted frame is
    // locked for this member, keep whatever frame they already had (or
    // none). Free frames and earned unlocks pass through.
    let themeIn = a.profile_theme;
    if (existing) {
      const incoming = parseTheme(a.profile_theme);
      if (incoming.pic_frame && !isFreeFrame(incoming.pic_frame)) {
        const grants = await grantUnlocks(db, existing.id);
        const need = unlockForFrame(incoming.pic_frame);
        if (need && !grants.unlocked.includes(need)) {
          const current = parseTheme(existing.profile_theme);
          incoming.pic_frame = current.pic_frame || "";
          themeIn = incoming;
        }
      }
      // v3.20 — dividers: same locked-pattern as frames. A locked
      // divider the member hasn't unlocked (Lucre / achievement — no
      // purchase flow yet) falls back to whatever they already had.
      if (incoming.divider && !isFreeDivider(incoming.divider)) {
        const grants = await grantUnlocks(db, existing.id);
        const need = unlockForDivider(incoming.divider);
        if (need && !grants.unlocked.includes(need)) {
          const current = parseTheme(existing.profile_theme);
          incoming.divider = current.divider || "";
          themeIn = incoming;
        }
      }
      // v3.9 — display badges: enforce the slot rules (adult sellers
      // always show 18+ plus one chosen; regular sellers showing Regular
      // Seller may add one secondary; everyone else shows one). Repairs
      // instead of rejecting, so a bad pick never kills the save.
      if (incoming.display_badges && incoming.display_badges.length) {
        const grants = await grantUnlocks(db, existing.id);
        const isAdult = (await adultCreatorIds(db, [existing.id])).has(existing.id);
        const isRegular = grants.unlocked.includes("badge:sales-5");
        const repaired = cleanDisplayBadges(incoming.display_badges, grants.unlocked, isAdult, isRegular);
        if (JSON.stringify(repaired) !== JSON.stringify(incoming.display_badges)) {
          incoming.display_badges = repaired;
          themeIn = incoming;
        }
      }
      // v3.10 — profile video: a fresh upload wins over a YouTube link
      // and stores the R2 file URL; removing clears both. A failed
      // upload leaves the previous video alone (video_error tells the
      // member) instead of wiping it.
      if (videoKey === null) {
        incoming.video_url = "";
        incoming.video_file_url = "";
        themeIn = incoming;
      } else if (videoKey) {
        incoming.video_file_url = fileUrl(videoKey);
        incoming.video_url = "";
        themeIn = incoming;
      }
      // Uploaded track: a fresh upload stores the R2 file URL with the
      // rights declaration; removing clears the track and both flags.
      // A failed upload leaves the previous track alone (music_error
      // tells the member) instead of wiping it.
      if (musicKey === null) {
        incoming.music_file_url = "";
        incoming.music_ip_rights = false;
        incoming.music_file_approved = false;
        themeIn = incoming;
      } else if (musicKey) {
        incoming.music_file_url = fileUrl(musicKey);
        themeIn = incoming;
      }
      // F11 guard (Dec 19, settings-clash audit): music_file_approved is
      // an OPERATOR decision. The member's own Edit Profile form used to
      // round-trip it as a hidden field, so any member could submit it
      // set. From a non-operator save, the stored value always wins —
      // the flag only ever changes through the operator path.
      if (!isOperator(env, existing)) {
        const currentTheme = parseTheme(existing.profile_theme);
        incoming.music_file_approved = !!currentTheme.music_file_approved;
        themeIn = incoming;
      }
      // Page-type lock preservation (Dec 29, 2026): page_type and
      // page_type_set_at are server-owned, exactly like
      // music_file_approved above. The Edit Profile form builds its
      // theme fresh and never carries either field, so an ordinary
      // save used to store them as "" / 0 — the type still displayed
      // ("" reads as Social) but the cooldown stamp, and with it the
      // "locked until" state, was wiped, and the next save could
      // change type freely. A forged theme could also plant a fake
      // stamp. The stored values always win here; the ONLY writer
      // is the cooldown-checked top-level page_type block below,
      // which runs after this and overwrites both fields on a
      // legitimate change (first pick, or a pick once the cooldown
      // has expired).
      const storedType = parseTheme(existing.profile_theme);
      incoming.page_type = storedType.page_type || "";
      incoming.page_type_set_at = storedType.page_type_set_at || 0;
      // Divider unlocks preservation (Dec 29, 2026 security fix):
      // divider_unlocks records which Lucre-bought divider designs
      // the member owns. Edit Profile's cleanTheme path re-derives
      // SOME unlocks from the picked divider, but a hand-built save
      // could submit any unlock list outright. Server-owned like
      // the fields above: the stored list always wins on an ordinary
      // save; unlocks only change through the Lucre purchase path.
      incoming.divider_unlocks = Array.isArray(storedType.divider_unlocks) ? storedType.divider_unlocks : [];
      themeIn = incoming;
    }
    // Page type (Dec 20, 2026 — Chris): picked at signup ("What type
    // of page do you want to build?") and changeable only once every
    // few months. The pick arrives as a top-level page_type; the
    // cooldown is enforced HERE so no client can flip types to dodge
    // terms or confuse subscribers. A first pick also drops in the
    // matching page format as the starter arrangement.
    if (typeof a.page_type === "string" && ["social", "creator", "shop"].includes(a.page_type)) {
      const curType = existing ? parseTheme(existing.profile_theme) : parseTheme("");
      const nowTs = Date.now();
      const TYPE_COOLDOWN_MS = 90 * 24 * 60 * 60 * 1000;
      const typeLocked = !!(curType.page_type && curType.page_type_set_at && (nowTs - curType.page_type_set_at) < TYPE_COOLDOWN_MS);
      if (!typeLocked && a.page_type !== curType.page_type) {
        const t2 = parseTheme(themeIn);
        t2.page_type = a.page_type;
        t2.page_type_set_at = nowTs;
        if (!curType.page_format && !t2.page_format) {
          t2.page_format = a.page_type === "shop" ? "seller" : a.page_type;
        }
        themeIn = t2;
      }
    }
    v3Sets.push("profile_theme = ?");
    v3Vals.push(cleanTheme(themeIn));
  }
  // v3.4 — My links (label + URL buttons on the member page). Stored as
  // JSON; cleanMyLinks drops bad rows (no label, non-http(s) URL, dupes)
  // and caps at 6. Same graceful pattern: rides with the v3 columns.
  if (Array.isArray(a.my_links)) {
    v3Sets.push("my_links = ?");
    v3Vals.push(JSON.stringify(cleanMyLinks(a.my_links)));
  }
  // v3.6 — profile action-button customization + custom page URL.
  // Same graceful pattern: they ride in their own v36 columns, so if
  // the v3.6 migration hasn't run yet the edit retries without them
  // and the client is told via v36_pending.
  const v36Sets = [];
  const v36Vals = [];
  let v36Pending = false;
  if (typeof a.profile_buttons === "string" || (a.profile_buttons && typeof a.profile_buttons === "object")) {
    v36Sets.push("profile_buttons = ?");
    v36Vals.push(cleanProfileButtons(a.profile_buttons));
  }
  if (typeof a.page_slug === "string" && existing) {
    const newSlug = String(a.page_slug || "").trim();
    const currentSlug = String(existing.page_slug || "").trim();
    if (newSlug === "" && currentSlug !== "") {
      // Clearing the slug — free, doesn't count as a change.
      v36Sets.push("page_slug = ?");
      v36Vals.push("");
    } else if (newSlug !== "") {
      if (!SLUG_RE.test(newSlug)) return fail("Page URL needs 3–24 letters, numbers, _ . or - only.");
      const check = slugChangeCheck(existing, newSlug, now);
      if (!check.ok) return fail(check.error);
      if (check.changed) {
        // Uniqueness (case-insensitive). If the column doesn't exist
        // yet the query throws "no such column" — the slug just can't
        // stick, so tell the member via v36_pending and save the rest.
        let slugTaken = false;
        let slugColumnMissing = false;
        try {
          const clash = await db.prepare("SELECT id FROM profiles WHERE lower(page_slug) = lower(?) LIMIT 1").bind(newSlug).first();
          if (clash && clash.id !== existing.id) slugTaken = true;
        } catch (e) {
          if (/no such column|no column named/i.test(String((e && e.message) || e))) slugColumnMissing = true;
          else throw e;
        }
        if (slugTaken) return fail("That page URL is already taken — try another one.");
        if (slugColumnMissing) {
          v36Pending = true;
        } else {
          v36Sets.push("page_slug = ?", "page_slug_changes = ?", "page_slug_window_start = ?", "page_slug_changed_at = ?");
          v36Vals.push(newSlug, check.newChanges, check.newWindowStart, check.newChangedAt);
        }
      }
    }
  }
  // v3.7 — custom text ticker / marquee (optional, off by default; custom
  // text only, never the member's name) + banner blob key. Same graceful
  // pattern: they ride in their own v37 columns, so if the v3.7 migration
  // hasn't run yet the edit retries without them and the client is told
  // via v37_pending.
  const v37Sets = [];
  const v37Vals = [];
  let v37Pending = false;
  if (typeof a.ticker_text === "string") {
    v37Sets.push("ticker_text = ?");
    v37Vals.push(str(a.ticker_text, 200));
  }
  if (typeof a.ticker_enabled === "boolean" || a.ticker_enabled === 0 || a.ticker_enabled === 1) {
    v37Sets.push("ticker_enabled = ?");
    v37Vals.push(a.ticker_enabled === true || a.ticker_enabled === 1 ? 1 : 0);
  }
  if (typeof a.ticker_color === "string") {
    v37Sets.push("ticker_color = ?");
    v37Vals.push(str(a.ticker_color, 20));
  }
  if (bannerKey !== undefined) {
    v37Sets.push("banner_blob_key = ?");
    v37Vals.push(bannerKey);
  }
  // v3.9 — website look: the five website fields + which ones show.
  // Same graceful pattern: they ride in their own v39 columns, so if
  // the v3.9 migration hasn't run yet the edit retries without them
  // and the client is told via v39_pending.
  const v39Sets = [];
  const v39Vals = [];
  let v39Pending = false;
  if (typeof a.website_mode === "boolean" || a.website_mode === 0 || a.website_mode === 1) {
    v39Sets.push("website_mode = ?");
    v39Vals.push(a.website_mode === true || a.website_mode === 1 ? 1 : 0);
  }
  if (typeof a.hobbies === "string") {
    v39Sets.push("hobbies = ?");
    v39Vals.push(str(a.hobbies, 200));
  }
  if (typeof a.workplace === "string") {
    v39Sets.push("workplace = ?");
    v39Vals.push(str(a.workplace, 120));
  }
  if (typeof a.relationship_status === "string") {
    v39Sets.push("relationship_status = ?");
    v39Vals.push(RELATIONSHIP_IDS.includes(a.relationship_status) ? a.relationship_status : "");
  }
  if (typeof a.birthsign === "string") {
    v39Sets.push("birthsign = ?");
    v39Vals.push(ZODIAC_IDS.includes(a.birthsign) ? a.birthsign : "");
  }
  if (typeof a.accomplishments === "string") {
    v39Sets.push("accomplishments = ?");
    v39Vals.push(str(a.accomplishments, 500));
  }
  if (typeof a.website_show === "string" || (a.website_show && typeof a.website_show === "object")) {
    v39Sets.push("website_show = ?");
    v39Vals.push(cleanWebsiteShow(a.website_show));
  }
  // Professional mode (2026-11-21) — contact email + its opt-in Show
  // box. Same v39 tier: if the migration hasn't run yet the edit
  // retries without them and the client is told via v39_pending.
  if (typeof a.contact_email === "string") {
    var ce = str(a.contact_email, 120);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ce)) ce = "";
    v39Sets.push("contact_email = ?");
    v39Vals.push(ce);
  }
  if (typeof a.show_contact_email === "boolean" || a.show_contact_email === 0 || a.show_contact_email === 1) {
    v39Sets.push("show_contact_email = ?");
    v39Vals.push(a.show_contact_email === true || a.show_contact_email === 1 ? 1 : 0);
  }
  // Notification prefs (Flea Market checkout) — email on by default,
  // texts opt-in only. Same tier pattern: if the migration hasn't run
  // yet the edit retries without them and the client is told via
  // v40_pending.
  const v40Sets = [], v40Vals = [];
  let v40Pending = false;
  if (typeof a.notify_email === "boolean" || a.notify_email === 0 || a.notify_email === 1) {
    v40Sets.push("notify_email = ?");
    v40Vals.push(a.notify_email === true || a.notify_email === 1 ? 1 : 0);
  }
  if (typeof a.notify_sms === "boolean" || a.notify_sms === 0 || a.notify_sms === 1) {
    v40Sets.push("notify_sms = ?");
    v40Vals.push(a.notify_sms === true || a.notify_sms === 1 ? 1 : 0);
  }
  if (typeof a.sms_number === "string") {
    v40Sets.push("sms_number = ?");
    v40Vals.push(str(a.sms_number, 20));
  }
  let row;
  let v2Pending = false;
  let v3Pending = false;
  if (existing) {
    // Partial saves (2026-11-25, Puck editor fix): the designer posts
    // only device_id + profile_theme. The old code wrote chat_name /
    // occupation / bio / payout_method / payout_handle as "" on every
    // save, so a designer save that had succeeded would have WIPED the
    // member's bio, occupation, and payouts. Only fields actually
    // present in the request are written now; the full Edit Profile
    // form sends everything, so its replace-everything behaviour is
    // unchanged. Operator edits still never touch payout fields.
    const sets = ["username = ?", "updated_at = ?"];
    const vals = [username, now];
    const addSet = (set, val) => { sets.push(set); vals.push(val); };
    if (typeof a.chat_name === "string") addSet("chat_name = ?", str(a.chat_name, 24));
    if (typeof a.occupation === "string") addSet("occupation = ?", str(a.occupation, 60));
    if (typeof a.bio === "string") addSet("bio = ?", str(a.bio, 500));
    if (!operatorEdit) {
      if (typeof a.payout_method === "string") addSet("payout_method = ?", str(pm, 40));
      if (typeof a.payout_handle === "string") addSet("payout_handle = ?", str(a.payout_handle, 80));
    }
    for (let i = 0; i < v2Sets.length; i++) addSet(v2Sets[i], v2Vals[i]);
    for (let i = 0; i < v3Sets.length; i++) addSet(v3Sets[i], v3Vals[i]);
    for (let i = 0; i < v36Sets.length; i++) addSet(v36Sets[i], v36Vals[i]);
    for (let i = 0; i < v37Sets.length; i++) addSet(v37Sets[i], v37Vals[i]);
    for (let i = 0; i < v39Sets.length; i++) addSet(v39Sets[i], v39Vals[i]);
    for (let i = 0; i < v40Sets.length; i++) addSet(v40Sets[i], v40Vals[i]);
    if (!operatorEdit && !existing.full_name && String(a.full_name || "").trim()) { sets.push("full_name = ?"); vals.push(String(a.full_name).trim().slice(0, 80)); }
    if (!operatorEdit && a.birthday) { sets.push("birthday = ?"); vals.push(a.birthday); }
    if (!operatorEdit && a.terms_agreed && !existing.terms_agreed_at) { sets.push("terms_agreed_at = ?"); vals.push(now); }
    if (avatarKey !== undefined) { sets.push("avatar_blob_key = ?"); vals.push(avatarKey); }
    vals.push(existing.id);
    // Rollback (Dec 26, 2026) — when this save changes any look/layout
    // field, snapshot the CURRENT saved look first so the member gets
    // an "Undo last save". Best-effort: snapshotProfileLook returns
    // false (never throws) when the history migration hasn't run.
    const touchesLook = sets.some((s) => s.startsWith("profile_theme = ?") || s.startsWith("layout_css = ?") || s.startsWith("layout_preset = ?") || s.startsWith("profile_buttons = ?"));
    if (touchesLook) await snapshotProfileLook(db, existing, "auto", "");
    // Surgical retry (2026-11-25, replaces the old tier-drop cascade):
    // a migration column that doesn't exist yet ("no such column: X")
    // drops ONLY that column's SET entries, then retries — one missing
    // column (e.g. shop_name before its migration runs) no longer
    // silently wipes the whole tier (seller_types, profile_theme, and
    // the designer's blocks with it). The client is still told which
    // areas didn't stick via v2_pending / v3_pending / v36_pending.
    const tierOf = new Map();
    for (const s of v2Sets) tierOf.set(s, "v2");
    for (const s of v3Sets) tierOf.set(s, "v3");
    for (const s of v36Sets) tierOf.set(s, "v36");
    for (const s of v37Sets) tierOf.set(s, "v37");
    for (const s of v39Sets) tierOf.set(s, "v39");
    for (const s of v40Sets) tierOf.set(s, "v40");
    const droppedTiers = new Set();
    let curSets = sets;
    let curVals = vals;
    let saved = false;
    let lastErr = null;
    for (let attempt = 0; attempt < 16 && !saved; attempt++) {
      try {
        await db.prepare(`UPDATE profiles SET ${curSets.join(", ")} WHERE id = ?`).bind(...curVals).run();
        saved = true;
      } catch (e) {
        lastErr = e;
        const m = /no such column:?\s*(?:[\w]+\.)?([\w]+)/i.exec(String((e && e.message) || e));
        if (!m) throw e;
        const col = m[1];
        const dropIdx = [];
        for (let i = 0; i < curSets.length; i++) {
          if (curSets[i].startsWith(col + " = ?") || curSets[i].startsWith(col + "=")) dropIdx.push(i);
        }
        if (!dropIdx.length) throw e;
        const nextSets = [];
        const nextVals = [];
        for (let i = 0; i < curSets.length; i++) {
          if (dropIdx.indexOf(i) !== -1) {
            const t = tierOf.get(curSets[i]);
            if (t) droppedTiers.add(t);
            continue;
          }
          nextSets.push(curSets[i]);
          nextVals.push(curVals[i]);
        }
        nextVals.push(existing.id);
        curSets = nextSets;
        curVals = nextVals;
      }
    }
    if (!saved) throw lastErr;
    v2Pending = droppedTiers.has("v2");
    v3Pending = droppedTiers.has("v3");
    v36Pending = droppedTiers.has("v36");
    v37Pending = droppedTiers.has("v37");
    v39Pending = droppedTiers.has("v39");
    v40Pending = droppedTiers.has("v40");
    row = await db.prepare("SELECT * FROM profiles WHERE id = ? LIMIT 1").bind(existing.id).first();
    // v3.23 (2026-11-22) — one email: a new/changed contact_email on an
    // edit also becomes the pending recovery email, so the single
    // address is verified for password resets too. No D1 migration:
    // pending_email / recovery_email / recovery_email_verified already
    // exist. Skipped when the address is already the verified recovery
    // one, or already pending — never re-verify an address that
    // already counts. Same verify link + queue as the signup path below.
    if (row && typeof ce === "string" && ce && ce !== row.recovery_email && ce !== row.pending_email) {
      try {
        await db.prepare("UPDATE profiles SET pending_email = ? WHERE id = ?").bind(ce, row.id).run();
        const token = await issueToken(db, row.id, "email_verify", VERIFY_TOKEN_TTL_MS, "");
        const link = `${new URL(request.url).origin}/forgot-password.html?verify=${encodeURIComponent(token)}`;
        await deliverOutbound(env, db, row.id, "email", "email_verify",
          "Verify your Rare Candy Reserve recovery email",
          `Confirm this email as the recovery address for @${username} — it lets you reset your password if you forget it:\n\n${link}\n\nThe link works for 24 hours. If you didn't ask for this, ignore it.`,
          ce,
          txEmailHtml({
            title: "Verify your recovery email",
            paragraphs: [
              `Confirm this email as the recovery address for @${username} — it lets you reset your password if you forget it.`,
              "The link works for 24 hours. If you didn't ask for this, ignore it.",
            ],
            action: { label: "Verify this email →", url: link },
          }));
        row.pending_email = ce;
        recoveryEmailPending = true;
      } catch { /* columns/table missing — the member can verify it later in Edit profile */ }
    }
  } else {
    const r = await db.prepare(
      `INSERT INTO profiles (device_id, username, full_name, birthday, terms_agreed_at, chat_name, occupation, bio, payout_method, payout_handle, avatar_blob_key, top_friends, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(deviceId, username, String(a.full_name).trim().slice(0, 80), a.birthday ?? null, now,
      str(a.chat_name, 24), str(a.occupation, 60), str(a.bio, 500),
      str(pm, 40), str(a.payout_handle, 80), avatarKey ?? null,
      // Chris (member id 1) is every new member's first Top Friend,
      // MySpace-Tom style — already added, they can remove him if they want.
      "1", now, now).run();
    row = await db.prepare("SELECT * FROM profiles WHERE id = ? LIMIT 1").bind(r.meta.last_row_id).first();
    // Page type (Dec 20, 2026 — Chris): the signup pick ("What type
    // of page do you want to build?") is stamped onto the brand-new
    // profile's theme, with the matching page format as the starter
    // arrangement. Best-effort like the password below — a failure
    // here never kills the account creation; the member can pick
    // again in Edit Profile.
    if (row && typeof a.page_type === "string" && ["social", "creator", "shop"].includes(a.page_type)) {
      try {
        const t3 = parseTheme(row.profile_theme);
        t3.page_type = a.page_type;
        t3.page_type_set_at = now;
        if (!t3.page_format) t3.page_format = a.page_type === "shop" ? "seller" : a.page_type;
        await db.prepare("UPDATE profiles SET profile_theme = ? WHERE id = ?").bind(cleanTheme(t3), row.id).run();
        row.profile_theme = cleanTheme(t3);
      } catch { /* theme column/write unavailable — pick again later */ }
    }
    // Password auth — hash + store best-effort. If the migration
    // hasn't run yet the UPDATE throws "no such column" and the account
    // still gets created; the client is told via password_pending so
    // the member sets a password in Edit profile once that's done.
    // A recovery email, if given, goes to pending_email with a verify
    // token queued the same way reset emails queue (waiting_provider
    // until an email provider is connected).
    if (row && a.password) {
      try {
        const { hash, salt } = await hashPassword(a.password);
        await db.prepare("UPDATE profiles SET password_hash = ?, password_salt = ?, password_set_at = ? WHERE id = ?").bind(hash, salt, now, row.id).run();
      } catch (e) {
        if (/no such column|no column named/i.test(String((e && e.message) || e))) passwordPending = true;
        else throw e;
      }
    }
    if (row && signupRecoveryEmail) {
      try {
        await db.prepare("UPDATE profiles SET pending_email = ? WHERE id = ?").bind(signupRecoveryEmail, row.id).run();
        const token = await issueToken(db, row.id, "email_verify", VERIFY_TOKEN_TTL_MS, "");
        const link = `${new URL(request.url).origin}/forgot-password.html?verify=${encodeURIComponent(token)}`;
        await deliverOutbound(env, db, row.id, "email", "email_verify",
          "Verify your Rare Candy Reserve recovery email",
          `Confirm this email as the recovery address for @${username} — it lets you reset your password if you forget it:\n\n${link}\n\nThe link works for 24 hours. If you didn't ask for this, ignore it.`,
          signupRecoveryEmail,
          txEmailHtml({
            title: "Verify your recovery email",
            paragraphs: [
              `Confirm this email as the recovery address for @${username} — it lets you reset your password if you forget it.`,
              "The link works for 24 hours. If you didn't ask for this, ignore it.",
            ],
            action: { label: "Verify this email →", url: link },
          }));
        recoveryEmailPending = true;
      } catch { /* columns/table missing — the member can add it later in Edit profile */ }
    }
    // Default first profile look (2026-11-23) — the FREE classic MySpace
    // look, so a brand-new page looks finished from the first second:
    // classic vibe, navy accent, retro buttons, ticker effect, radio
    // soundscape, vinyl player skin. Deliberately NOT the store preset
    // "Blue Skies, 2005" (20 Lucre; a new member only has 10) — granting
    // that free is a separate decision for Chris. Best-effort UPDATE,
    // same pattern as the password block above: if the profile_theme
    // column hasn't migrated yet the account still gets created.
    // The rest of the theme rides on parseTheme defaults (empty / false
    // / [] / topfriends_count 8 / buttons_show true / buttons_visible
    // null) via cleanTheme, so nothing is stripped. New signups only —
    // existing members' themes are never rewritten.
    if (row) {
      try {
        const defaultTheme = cleanTheme({
          vibe: "classic", accent_color: "#003399", button_style: "retro",
          effects: ["ticker-effect"], soundscape: "radio", player_skin: "vinyl",
          topfriends_count: 8, buttons_show: true, buttons_visible: null,
          website_buttons: false,
        });
        if (defaultTheme) {
          await db.prepare("UPDATE profiles SET profile_theme = ? WHERE id = ?").bind(defaultTheme, row.id).run();
        }
      } catch { /* profile_theme column missing — the member can pick a look in Edit profile */ }
    }
  }
  if (!row) return fail("Couldn't save that profile — try again.");
  // Audit log (Build 5) — an operator edit of a member's page.
  if (operatorEdit && row) {
    await recordAuditLog(db, { actorId: operatorActorId, action: "edit-member-page", targetId: operatorTargetId, detail: `edited @${row.username}'s page (slug, password, recovery email, payouts untouched)` });
  }
  // Notifications (v3.8) — a brand-new member just joined: tell the
  // operator (Chris, member id 1). Fresh signups only, never a profile
  // edit. createNotification skips quietly when the table isn't there
  // yet, and never notifies the operator about his own signup.
  if (!existing) {
    await createNotification(db, {
      profile_id: 1, actor_profile_id: row.id, kind: "new_member",
      ref_type: "profile", ref_id: row.id,
      text: `@${row.username} just joined the Reserve!`,
      link: `#/member/${row.id}`,
    });
  }
  let profileOut = shapeProfile(row);
  // NOTE (2026-11-23): re-read the row for a new signup and re-shape it
  // — the password UPDATE above runs after the INSERT-time SELECT, so
  // shaping the stale row always reported has_password: false and the
  // unlock card wrongly said the password hadn't saved. The re-read
  // also picks up pending_email from the recovery-email UPDATE.
  if (!existing && row) {
    const fresh = await db.prepare("SELECT * FROM profiles WHERE id = ? LIMIT 1").bind(row.id).first();
    if (fresh) { row = fresh; profileOut = shapeProfile(row); }
  }
  const lucreOut = {};
  if (row) {
    await withTopFriends(db, row, profileOut);
    const grants = await grantUnlocks(db, row.id);
    profileOut.unlocked_frames = grants.unlocked;
    profileOut.unlock_counts = grants.counts;
    // Same three fields the GET attaches — without them the client
    // replaces its profile with a badge-less copy after every save,
    // and the badge picker in Edit Profile goes empty until reload.
    profileOut.badges = badgeListFor(grants.unlocked);
    profileOut.is_regular_seller = grants.unlocked.includes("badge:sales-5");
    profileOut.is_adult_seller = (await adultCreatorIds(db, [row.id])).has(row.id);
    // Lucre (v3.11) — 10 for a new profile, once ever; 10 more the
    // first time the profile is fully set up (avatar + bio + occupation
    // + a link + a Top Friend). The ledger key makes each once-ever.
    if (!existing) {
      const np = await awardLucre(db, row.id, LUCRE_AWARDS.profile, "profile", "new");
      if (np.awarded) lucreOut.profile = np.balance;
    }
    if (grants.counts.profile_complete) {
      const pc = await awardLucre(db, row.id, LUCRE_AWARDS.profile_complete, "profile_complete", "complete");
      if (pc.awarded) lucreOut.profile_complete = pc.balance;
    }
  }
  // Vicinova flags save (Dec 13 2026): partial — only fields sent
  // change; the editor posts age_restricted / hre_preset / hre_bg
  // alongside profile_theme in the same Puck save path.
  if (row && existing && (typeof a.age_restricted === "boolean" || a.age_restricted === 0 || a.age_restricted === 1 || Number.isInteger(a.hre_preset) || typeof a.hre_bg === "string")) {
    try {
      const cur = await hreFlagsFor(db, row.id);
      const ageR = (typeof a.age_restricted === "boolean" || a.age_restricted === 0 || a.age_restricted === 1) ? (a.age_restricted === true || a.age_restricted === 1 ? 1 : 0) : (cur.age_restricted ? 1 : 0);
      const preset = Number.isInteger(a.hre_preset) ? Math.max(0, Math.min(20, a.hre_preset)) : cur.hre_preset;
      const bg = typeof a.hre_bg === "string" ? a.hre_bg.replace(/[<>"']/g, "").slice(0, 40) : cur.hre_bg;
      await ensureHreFlags(db);
      await db.prepare(
        "INSERT INTO hre_profile_flags (profile_id, age_restricted, hre_preset, hre_bg, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(profile_id) DO UPDATE SET age_restricted = excluded.age_restricted, hre_preset = excluded.hre_preset, hre_bg = excluded.hre_bg, updated_at = excluded.updated_at",
      ).bind(row.id, ageR, preset, bg, nowMs()).run();
    } catch { /* flags table unavailable — theme save still stands */ }
  }
  if (row) Object.assign(profileOut, await hreFlagsFor(db, row.id));
  const out = { ok: true, error: null, profile: profileOut, password_pending: passwordPending, recovery_email_pending: recoveryEmailPending, v2_pending: v2Pending, v3_pending: v3Pending, v36_pending: v36Pending, v37_pending: v37Pending, v39_pending: v39Pending, v40_pending: v40Pending, avatar_error: avatarError, banner_error: bannerError, video_error: videoError, music_error: musicError };
  if (operatorEdit) out.operator_edit = true;
  if (Object.keys(lucreOut).length) out.lucre = lucreOut;
  return json(out);
}
