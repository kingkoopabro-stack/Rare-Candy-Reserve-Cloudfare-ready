// GET /api/members/:id — public member page: profile card + Top Friends
// + custom layout + presence. The layout CSS is returned exactly as stored
// (it was sanitized to CSS-only on save); the frontend injects it scoped
// to the member page and removes it on navigation. Never leaks full_name,
// payout handle, birthday year, or device id.
// v3.6: also returns is_friend / is_favorite (for the viewer) and
// my_groups (the viewer's own groups, with member ids) so the member
// page can render the action buttons and the Add-to-group picker.
import { json, noDb, getDb, profileByDevice, shapeMember, parseTopFriendIds, topFriendCards, adultCreatorIds, badgesForProfiles, isOperator, parseTheme } from "../_lib.js";
import { hreFlagsFor, viewerAdultVerified } from "../profile.js";

export async function onRequestGet({ env, request, params }) {
  const db = getDb(env);
  if (!db) return noDb();
  const id = Number(params.id);
  if (!id) return json({ member: null });
  const row = await db.prepare("SELECT * FROM profiles WHERE id = ? LIMIT 1").bind(id).first();
  if (!row) return json({ member: null });
  const deviceId = new URL(request.url).searchParams.get("device_id") || "";
  const me = deviceId ? await profileByDevice(db, deviceId) : null;
  // Age gate (v3.9): an adult creator's profile page is 18+ only. If the
  // owner posts adult content and the viewer hasn't verified their own ID
  // (and isn't the owner or the operator), show the gate instead of the
  // profile — no profile details leak through. The #/adult area gate and
  // the posts API adult filtering are untouched; this is the profile page
  // only.
  const isAdultCreator = (await adultCreatorIds(db, [row.id])).has(row.id);
  const canViewAdult = !!me && (me.id === row.id || isOperator(env, me) || me.age_verified === 1);
  if (isAdultCreator && !canViewAdult) {
    return json({ member: null, gated: true, gate_reason: "adult_creator", username: row.username });
  }
  // Owner age-restricted flag (Dec 13 2026, Vicinova editor): the
  // owner ticked "age-restrict my page" — unverified / under-18
  // viewers get the gate, no profile details leak. Owner + operator
  // + ID-verified 18+ pass. Server-enforced here, not client blur.
  const hreFlags = await hreFlagsFor(db, row.id);
  const canViewRestricted = !!me && (me.id === row.id || isOperator(env, me) || viewerAdultVerified(me));
  if (hreFlags.age_restricted && !canViewRestricted) {
    return json({ member: null, gated: true, censored: true, age_restricted: true, gate_reason: "age_restricted", username: row.username });
  }
  // Member page layout (v3.20) — Top Friends show only the count the
  // member picked (3/4/5/8/10, default 8); the page slices to it.
  const tfCount = parseTheme(row.profile_theme).topfriends_count || 8;
  const friends = await topFriendCards(db, parseTopFriendIds(row.top_friends).slice(0, tfCount));
  const m = shapeMember(row);
  const badgeMap = await badgesForProfiles(db, [row.id]);
  // v3.6 viewer state — wrapped so a DB that hasn't run the v3.6
  // migration yet just returns the defaults instead of erroring.
  let isFriend = false;
  let isFavorite = false;
  let isFollowing = false;
  let isBlocked = false;
  let myGroups = [];
  if (me && me.id !== row.id) {
    try {
      const f = await db.prepare("SELECT 1 FROM friends WHERE profile_id = ? AND friend_id = ? LIMIT 1").bind(me.id, row.id).first();
      isFriend = !!f;
      const fav = await db.prepare("SELECT 1 FROM favorites WHERE profile_id = ? AND favorite_id = ? LIMIT 1").bind(me.id, row.id).first();
      isFavorite = !!fav;
    } catch { /* v3.6 tables not there yet — defaults stand */ }
    // Subscribe (follow) + block state for the four-button row
    // (Dec 20, 2026). Both tables self-create in their own
    // endpoints; a missing table here just means "not yet".
    try {
      const fol = await db.prepare("SELECT 1 FROM member_follows WHERE profile_id = ? AND follow_id = ? LIMIT 1").bind(me.id, row.id).first();
      isFollowing = !!fol;
    } catch { /* follows table not there yet — default stands */ }
    try {
      const blk = await db.prepare("SELECT 1 FROM member_blocks WHERE profile_id = ? AND other_id = ? AND kind = 'block' LIMIT 1").bind(me.id, row.id).first();
      isBlocked = !!blk;
    } catch { /* blocks table not there yet — default stands */ }
  }
  if (me) {
    try {
      const { results: groups } = await db.prepare("SELECT id, name FROM groups WHERE owner_id = ? ORDER BY name ASC").bind(me.id).all();
      for (const g of (groups || [])) {
        const { results: members } = await db.prepare("SELECT profile_id FROM group_members WHERE group_id = ?").bind(g.id).all();
        myGroups.push({ id: g.id, name: g.name, member_ids: (members || []).map((x) => x.profile_id) });
      }
    } catch { myGroups = []; }
  }
  return json({
    member: {
      ...m,
      age_verified: row.age_verified === 1,
      is_operator: row.is_operator === 1,
      is_adult_creator: isAdultCreator,
      age_restricted: hreFlags.age_restricted,
      badges: badgeMap.get(row.id) || [],
      layout_css: row.layout_css ?? "",
      layout_preset: row.layout_preset ?? "",
      top_friends: friends,
      is_mine: !!me && me.id === row.id,
      is_friend: isFriend,
      is_favorite: isFavorite,
      is_following: isFollowing,
      is_blocked: isBlocked,
      my_groups: myGroups,
    },
  });
}
