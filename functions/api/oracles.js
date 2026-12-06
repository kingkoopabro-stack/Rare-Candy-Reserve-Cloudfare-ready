// GET /api/oracles?device_id= — the member's Oracle state (Sanctuary
// state JSON, DGdex rows, Options).
// POST /api/oracles — action-dispatched (Phase 1):
//   state   save the per-user Oracle state JSON (loosely validated).
//   action  record one site action toward the next hatch (10 to hatch).
//   hatch   store a client-hatched Oracle (server validates egg + actions).
//   care    Feed / Play / Rest — server-enforced cooldown, bumps happiness.
//   options save the v7 Options object (unknown keys ignored).
//   dex     sight (register a sighting, idempotent) / battle (battle count).
// Phase 1 only: battle resolution stays client-side (assets/js/oracles/
// engine.js). Server-authoritative battle moves are a Phase 2/3 item —
// this endpoint never decides a battle outcome, damage, or wager.
// Lucre never moves here: no awardLucre calls in Phase 1 (wager +
// streak payouts land with battle v1 in Phase 3).
// Phase 2 (Dec 5, 2026): server-authoritative battles — battle-create,
// battle-move, battle-state, battle-list. The server decides damage,
// KO, turn, EXP, Lucre, and the winner; the client only ever sends
// "I choose move X" (moveIndex into the acting Oracle's available
// moves). Rules mirror assets/js/oracles/engine.js (damage formula,
// crit + End withstand, SP, powerful-Oracle limit/timeout, EXP curve)
// except the turn structure: async alternating single moves (doc §10
// "turns alternate"), opener by SPD -> level -> random, one active
// Oracle per side at a time (lead fights, next slides in on KO —
// doc §7). The client engine's simultaneous-round doubles model is
// the live-mode model, not the async API model.
// Live battle state lives in oracle_state.state_json.battles (keyed by
// the shared battle id) — oracle_battles has no state column, and no
// schema change is allowed in this phase. oracle_battles holds one
// durable row per participant (result from their side, lucre_delta,
// streak_after); the shared battle id is the creator's row id.
// Defensive by design, like lucre.js: a missing Oracle table returns
// empty / 0, never a crash, so the site works before the migration runs.
import {
  json, noDb, getDb, readJson, profileByDevice, createNotification, nowMs,
  awardLucre, lucreBalance,
} from "./_lib.js";

// Doc §8: an egg hatches after any 10 site actions.
export const ACTIONS_TO_HATCH = 10;
// Doc §9: Feed / Play / Rest have a short cooldown ("a few hours").
// No client value exists yet (Phase 1-data has no care module) — 3 hours
// is the server value; the client must use the same number when it lands.
export const CARE_COOLDOWN_MS = 3 * 60 * 60 * 1000;
export const CARE_HAPPINESS_GAIN = 5;
export const HAPPINESS_MAX = 100;
// Doc §12: DGdex battle-count tiers top out at 15; the stored count is
// capped sanely so a replayed request can never run it away.
export const DEX_BATTLE_CAP = 10000;

// --- Phase 2 battle constants (doc §5/§6/§10/§11) ---
export const BATTLE_LEVEL_CAP = 100; // Decided v9 (doc §15 decision 4) — was 50 proposed.
export const BATTLE_WAGERS = [0, 1, 2, 5];
export const BATTLE_WAGER_DEFAULT = 2; // doc §11 default
// Practice-bot roster (build-log placeholder 5) + levels per difficulty.
// The doc leaves bot levels open; easy 1 / normal 3 / hard 5 is the
// server value until Chris picks the final roster/levels.
export const BOT_ROSTER = ["boulderbit", "bloopfin", "sparkit", "cindercub", "wisplet"];
export const BOT_LEVELS = { easy: 1, normal: 3, hard: 5 };
// Doc §10: win-streak bonus 1st win 100, 2nd 200, 3rd+ 300 (max triple).
export const STREAK_BONUSES = [100, 200, 300];
// Doc §10/§12: Common Candy, one per 10 career PvP wins. The verbatim
// description lives in the Bag item data (assets/js/oracles/bag.js);
// oracle_bag has no description column, so the row carries item_id + qty.
export const COMMON_CANDY_ITEM_ID = "common-candy";
export const COMMON_CANDY_DESCRIPTION = "not sure what it does but I will find out soon enough";
export const COMMON_CANDY_MILESTONE = 10;
export const MAX_BATTLE_LOG = 200;
export const MAX_FINISHED_BATTLES_KEPT = 10;

// Launch species ids — mirrors assets/js/oracles/data/species.js (the
// 10 launch species, 1 per type). Hatch + dex reject anything else.
export const ORACLE_SPECIES = [
  "boulderbit", "bloopfin", "sparkit", "lunamoth", "cindercub",
  "lumenpup", "dawnlet", "wisplet", "ironkit", "murmlet",
];

// v7 §8 Options defaults — mirrors assets/js/oracles/options.js
// DEFAULT_OPTIONS. Keys + types are the allowlist for POST options.
export const DEFAULT_OPTIONS = {
  music: true,
  sfx: true,
  animations: "FULL",
  battleNotifications: true,
  eggTradeNotifications: true,
  showCompanion: true,
  reduceFlashing: false,
};
const OPTION_KEYS = Object.keys(DEFAULT_OPTIONS);

// Top-level keys of the per-user state (assets/js/oracles/state.js
// createDefaultState). POST state keeps only these — anything else the
// client sends is dropped, never stored.
const STATE_KEYS = [
  "version", "eggs", "oracles", "party", "partnerId", "bag", "lucre",
  "winStreak", "totalPvpWins", "totalPvpLosses", "dex", "ranch",
  "actionCount", "helperOptIn", "tutorialSeen", "options",
  // Server-managed, kept in the same JSON so one row holds everything:
  // care = { [oracleId]: { feed, play, rest } } last-care ms timestamps;
  // actionRefs = ["name:ref", ...] seen idempotency refs for POST action.
  // battles = { [battleId]: battleState } live + recent finished battles
  // (Phase 2 — the server is the only writer; the client never sends it).
  "care", "actionRefs", "battles",
];
const MAX_EGG_SLOTS = 3;
const MAX_PARTY = 3;
const CARE_KINDS = ["feed", "play", "rest"];
// Doc §8, verbatim — the hatching notification text.
const HATCH_NOTIFICATION_TEXT = "Congratulations! You are now a parent of a beautiful baby oracle!! Treat it right and teach it all you can!";

function defaultState() {
  return {
    version: 1, eggs: [], oracles: [], party: [], partnerId: null,
    bag: { slots: [], maxSlots: 20 }, lucre: 0,
    winStreak: 0, totalPvpWins: 0, totalPvpLosses: 0,
    dex: {}, ranch: { dropoffs: [], dailyBudgetUsedHours: 0, budgetDay: null },
    actionCount: 0, helperOptIn: false, tutorialSeen: false,
    options: { ...DEFAULT_OPTIONS }, care: {}, actionRefs: [], battles: {},
  };
}

function asObject(v) {
  return v && typeof v === "object" && !Array.isArray(v) ? v : null;
}
function safeParse(text) {
  try { return asObject(JSON.parse(text || "")); } catch { return null; }
}
function cleanStr(v, max) {
  return String(v ?? "").trim().slice(0, max);
}

// --- D1 access (all defensive: a missing table is empty, never a crash) ---

async function loadState(db, profileId) {
  try {
    const row = await db.prepare("SELECT state_json FROM oracle_state WHERE profile_id = ? LIMIT 1").bind(profileId).first();
    return safeParse(row?.state_json);
  } catch { return null; }
}

async function saveState(db, profileId, state) {
  try {
    await db.prepare(
      "INSERT INTO oracle_state (profile_id, state_json, updated_at) VALUES (?, ?, ?) " +
      "ON CONFLICT(profile_id) DO UPDATE SET state_json = excluded.state_json, updated_at = excluded.updated_at",
    ).bind(profileId, JSON.stringify(state), nowMs()).run();
    return true;
  } catch { return false; /* oracle_state table not there yet */ }
}

async function loadOptions(db, profileId) {
  try {
    const row = await db.prepare("SELECT options_json FROM oracle_options WHERE profile_id = ? LIMIT 1").bind(profileId).first();
    return safeParse(row?.options_json);
  } catch { return null; }
}

async function saveOptions(db, profileId, options) {
  try {
    await db.prepare(
      "INSERT INTO oracle_options (profile_id, options_json, updated_at) VALUES (?, ?, ?) " +
      "ON CONFLICT(profile_id) DO UPDATE SET options_json = excluded.options_json, updated_at = excluded.updated_at",
    ).bind(profileId, JSON.stringify(options), nowMs()).run();
    return true;
  } catch { return false; }
}

async function loadDex(db, profileId) {
  try {
    const { results } = await db.prepare(
      "SELECT species, seen_at, battles, owned_now, owned_before FROM oracle_dex WHERE profile_id = ? ORDER BY species ASC",
    ).bind(profileId).all();
    return (results || []).map((r) => ({
      species: r.species, seen_at: r.seen_at,
      battles: Number(r.battles || 0),
      owned_now: r.owned_now === 1, owned_before: r.owned_before === 1,
    }));
  } catch { return []; }
}

async function loadDexRow(db, profileId, species) {
  try {
    const row = await db.prepare(
      "SELECT species, seen_at, battles, owned_now, owned_before FROM oracle_dex WHERE profile_id = ? AND species = ? LIMIT 1",
    ).bind(profileId, species).first();
    if (!row) return null;
    return {
      species: row.species, seen_at: row.seen_at,
      battles: Number(row.battles || 0),
      owned_now: row.owned_now === 1, owned_before: row.owned_before === 1,
    };
  } catch { return null; }
}

// Loosely validate a client state object: keep known keys, coerce the
// shapes the server reads (eggs/oracles arrays, party of 3 max), and
// never trust a client-supplied balance — Lucre lives in the ledger.
function cleanState(input) {
  const out = defaultState();
  if (!asObject(input)) return out;
  for (const k of STATE_KEYS) {
    if (!(k in input)) continue;
    out[k] = input[k];
  }
  if (!Array.isArray(out.eggs)) out.eggs = [];
  out.eggs = out.eggs.slice(0, MAX_EGG_SLOTS).filter((e) => asObject(e) && cleanStr(e.id, 80));
  if (!Array.isArray(out.oracles)) out.oracles = [];
  if (!Array.isArray(out.party)) out.party = [];
  out.party = out.party.map((p) => cleanStr(p, 80)).filter(Boolean).slice(0, MAX_PARTY);
  if (typeof out.actionCount !== "number" || !Number.isFinite(out.actionCount) || out.actionCount < 0) out.actionCount = 0;
  out.actionCount = Math.floor(out.actionCount);
  if (!asObject(out.options)) out.options = { ...DEFAULT_OPTIONS };
  if (!asObject(out.care)) out.care = {};
  if (!asObject(out.battles)) out.battles = {};
  if (!Array.isArray(out.actionRefs)) out.actionRefs = [];
  out.actionRefs = out.actionRefs.map((r) => cleanStr(r, 200)).filter(Boolean).slice(-200);
  out.helperOptIn = out.helperOptIn === true;
  out.tutorialSeen = out.tutorialSeen === true;
  return out;
}

// Server-managed fields the client must never overwrite: care cooldown
// timestamps, the action idempotency refs, and the live battle states.
// Keep the stored copies.
function keepServerFields(stored, next) {
  if (stored) {
    if (asObject(stored.care)) next.care = stored.care;
    if (Array.isArray(stored.actionRefs)) next.actionRefs = stored.actionRefs;
    if (asObject(stored.battles)) next.battles = stored.battles;
  }
  return next;
}

function shapeOwned(row) {
  if (!row) return null;
  const extra = safeParse(row.stats_json) || {};
  return {
    id: row.id, species: row.species, nickname: row.nickname ?? null,
    level: Number(row.level || 1), exp: Number(row.exp || 0),
    attitude: row.attitude ?? null, palette: row.palette ?? null,
    shiny: row.shiny === 1, partner: row.partner === 1,
    party_slot: row.party_slot == null ? null : Number(row.party_slot),
    happiness: Number(extra.happiness || 0),
    stats: extra.stats || null, created_at: row.created_at,
  };
}

async function loadOwned(db, profileId, oracleId) {
  try {
    return await db.prepare(
      "SELECT * FROM oracle_owned WHERE id = ? AND profile_id = ? LIMIT 1",
    ).bind(oracleId, profileId).first();
  } catch { return null; }
}

export async function onRequestGet({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const params = new URL(request.url).searchParams;
  const deviceId = params.get("device_id") || "";
  const view = (params.get("view") || "state").trim();
  let me = null;
  try { me = await profileByDevice(db, deviceId); } catch { me = null; }
  if (!me) return json({ ok: false, error: "Create your profile first — your Oracles live on it.", state: null, dex: [], options: { ...DEFAULT_OPTIONS } });

  if (view === "dex") {
    return json({ ok: true, error: null, dex: await loadDex(db, me.id) });
  }
  if (view === "options") {
    const stored = await loadOptions(db, me.id);
    return json({ ok: true, error: null, options: { ...DEFAULT_OPTIONS, ...(stored || {}) } });
  }

  // Phase 2 — battle-state: the current state of one battle, for a
  // participant only. A non-participant simply has no copy of it, so
  // an unknown id is a 404 (there is no shared battle id to look up
  // globally — oracle_battles has no state column).
  if (view === "battle") {
    const battleId = String(params.get("battleId") || params.get("battle_id") || "");
    if (!battleId) return json({ ok: false, error: "battle-state needs a battleId.", battle: null });
    const stored = await loadState(db, me.id);
    const state = stored ? cleanState(stored) : defaultState();
    const battle = asObject(state.battles || {})[battleId] || null;
    if (!battle) return json({ ok: false, error: "No battle with that id.", battle: null }, 404);
    const youAreSide = battle.sides.findIndex((s) => s.profile_id === me.id);
    if (youAreSide < 0) return json({ ok: false, error: "That battle isn't yours.", battle: null }, 403);
    return json({
      ok: true, error: null, battle, youAreSide,
      yourTurn: battle.status === "fighting" && battle.turn === youAreSide,
    });
  }

  // Phase 2 — battle-list: the caller's recent battles, newest first
  // (last 20), with result + Lucre delta + streak after. The shared
  // battle id is the creator's oracle_battles row id; it is resolved
  // from the caller's stored battle states (recordIds map).
  if (view === "battles") {
    let rows = [];
    try {
      const { results } = await db.prepare(
        "SELECT b.id, b.opponent_profile_id, p.username AS opponent_username, b.format, b.result, b.lucre_delta, b.streak_after, b.created_at FROM oracle_battles b LEFT JOIN profiles p ON p.id = b.opponent_profile_id WHERE b.profile_id = ? ORDER BY b.created_at DESC, b.id DESC LIMIT 20",
      ).bind(me.id).all();
      rows = results || [];
    } catch { rows = []; }
    const stored = await loadState(db, me.id);
    const state = stored ? cleanState(stored) : defaultState();
    const rowToBattle = new Map();
    for (const [bid, b] of Object.entries(asObject(state.battles) || {})) {
      for (const rowId of Object.values(b.recordIds || {})) rowToBattle.set(Number(rowId), Number(bid));
    }
    return json({
      ok: true, error: null,
      battles: rows.map((r) => ({
        id: r.id, battle_id: rowToBattle.get(Number(r.id)) ?? Number(r.id),
        opponent_profile_id: r.opponent_profile_id ?? null,
        opponent_username: r.opponent_username ?? null,
        format: r.format, result: r.result, lucre_delta: Number(r.lucre_delta || 0),
        streak_after: Number(r.streak_after || 0), created_at: r.created_at,
      })),
    });
  }

  // Default view: the user's Oracle state row, or empty defaults.
  const stored = await loadState(db, me.id);
  const state = stored ? cleanState(stored) : defaultState();
  // Options live in their own table too — the stored row wins over the
  // copy inside the state JSON when both exist.
  const storedOptions = await loadOptions(db, me.id);
  if (storedOptions) state.options = { ...DEFAULT_OPTIONS, ...storedOptions };
  return json({ ok: true, error: null, state });
}

export async function onRequestPost({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const a = await readJson(request);
  const fail = (error, status = 400) => json({ ok: false, error }, status);
  let me = null;
  try { me = await profileByDevice(db, String(a.device_id || "")); } catch { me = null; }
  if (!me) return fail("Create your profile first — your Oracles live on it.");
  const action = String(a.action || "");

  // Save the per-user Oracle state JSON. Loose validation only — the
  // client owns the shape; the server keeps known keys and guards the
  // server-managed fields (care timestamps, action refs) from overwrite.
  if (action === "state") {
    const incoming = asObject(a.state);
    if (!incoming) return fail("State needs to be an object.");
    const stored = await loadState(db, me.id);
    const next = keepServerFields(stored, cleanState(incoming));
    await saveState(db, me.id, next);
    return json({ ok: true, error: null, state: next });
  }

  // Record one site action toward the next hatch. Any site action counts
  // (shopping, browsing, listening, posting — doc §8). Idempotent per
  // (profile, name, ref) when the client sends a ref, so a double-tap
  // or a retried request can never count twice.
  if (action === "action") {
    const name = cleanStr(a.name || a.action_name || "site", 60) || "site";
    const ref = cleanStr(a.ref || "", 120);
    const stored = await loadState(db, me.id);
    const state = stored ? cleanState(stored) : defaultState();
    const refKey = ref ? `${name}:${ref}` : "";
    if (refKey && state.actionRefs.includes(refKey)) {
      const actions = state.eggs.length
        ? Math.max(0, ...state.eggs.map((e) => Number(e.actionsDone || 0)))
        : state.actionCount;
      return json({ ok: true, error: null, duplicate: true, actions, needed: ACTIONS_TO_HATCH, ready: actions >= ACTIONS_TO_HATCH });
    }
    state.actionCount += 1;
    for (const egg of state.eggs) {
      egg.actionsDone = Math.min(ACTIONS_TO_HATCH, Math.max(0, Number(egg.actionsDone || 0)) + 1);
    }
    if (refKey) {
      state.actionRefs.push(refKey);
      state.actionRefs = state.actionRefs.slice(-200);
    }
    await saveState(db, me.id, state);
    const actions = state.eggs.length
      ? Math.max(0, ...state.eggs.map((e) => Number(e.actionsDone || 0)))
      : state.actionCount;
    return json({
      ok: true, error: null, duplicate: false, actions, needed: ACTIONS_TO_HATCH,
      ready: actions >= ACTIONS_TO_HATCH,
      eggs: state.eggs.map((e) => ({ egg_id: e.id, actions: Number(e.actionsDone || 0), ready: Number(e.actionsDone || 0) >= ACTIONS_TO_HATCH })),
    });
  }

  // Hatch an egg. The client sends the hatched Oracle (hatchery.js
  // logic); the server validates the egg exists AND has 10 actions,
  // stores the Oracle, clears the egg slot, and notifies. A failed
  // validation returns a plain 400 — an Oracle the user didn't earn
  // is never created.
  if (action === "hatch") {
    const eggId = cleanStr(a.egg_id || "", 80);
    const oracle = asObject(a.oracle);
    if (!eggId) return fail("Hatch needs the egg to hatch.");
    if (!oracle) return fail("Hatch needs the hatched Oracle.");
    const stored = await loadState(db, me.id);
    const state = stored ? cleanState(stored) : defaultState();
    const egg = state.eggs.find((e) => e.id === eggId);
    if (!egg) return fail("That egg isn't in your Hatchery.");
    const done = Number(egg.actionsDone ?? state.actionCount ?? 0);
    if (done < ACTIONS_TO_HATCH) {
      return fail(`Your egg isn't ready to hatch yet — ${done}/${ACTIONS_TO_HATCH} actions.`);
    }
    const species = cleanStr(oracle.species || oracle.speciesId || "", 60);
    if (!ORACLE_SPECIES.includes(species)) return fail("That isn't a known Oracle species.");
    const nickname = oracle.nickname == null ? null : cleanStr(oracle.nickname, 40) || null;
    const attitude = cleanStr(oracle.attitude || "", 40) || null;
    const palette = cleanStr(oracle.palette || "", 60) || null;
    const shiny = oracle.isShiny === true || oracle.shiny === true;
    const stats = asObject(oracle.stats) ? oracle.stats : null;
    const extra = {
      type: cleanStr(oracle.type || "", 30) || null,
      name: cleanStr(oracle.name || "", 60) || null,
      stats, happiness: 0,
      maxHp: Number(oracle.maxHp || 0) || null,
      maxSp: Number(oracle.maxSp || 0) || null,
      knownMoves: Array.isArray(oracle.knownMoves) ? oracle.knownMoves.map((m) => cleanStr(m, 60)).filter(Boolean).slice(0, 12) : [],
      equippedMoves: Array.isArray(oracle.equippedMoves) ? oracle.equippedMoves.map((m) => cleanStr(m, 60)).filter(Boolean).slice(0, 4) : [],
      learnedSkills: Array.isArray(oracle.learnedSkills) ? oracle.learnedSkills.slice(0, 2) : [],
      move_limit: oracle.move_limit == null ? null : Number(oracle.move_limit),
      timeout_turns: oracle.timeout_turns == null ? null : Number(oracle.timeout_turns),
      eggId,
    };
    let insertedId = null;
    // The new Oracle becomes the partner by default and joins the party
    // if there is room (doc §8) — decided before the insert so the row
    // and the state agree.
    const becomesPartner = state.partnerId == null;
    const partySlot = (Array.isArray(state.party) && state.party.length < MAX_PARTY) ? state.party.length : null;
    try {
      const r = await db.prepare(
        "INSERT INTO oracle_owned (profile_id, species, nickname, level, exp, stats_json, attitude, palette, shiny, partner, party_slot, created_at) VALUES (?, ?, ?, 1, 0, ?, ?, ?, ?, ?, ?, ?)",
      ).bind(me.id, species, nickname, JSON.stringify(extra), attitude, palette, shiny ? 1 : 0, becomesPartner ? 1 : 0, partySlot, nowMs()).run();
      insertedId = Number(r?.meta?.last_row_id || 0) || null;
    } catch { return fail("The Oracle couldn't be stored yet — the Oracle tables aren't on the database. Try again once the migration has run."); }
    if (!insertedId) return fail("The Oracle couldn't be stored yet.");
    // The egg leaves the Hatchery (its slot frees up).
    state.eggs = state.eggs.filter((e) => e.id !== eggId);
    if (becomesPartner) state.partnerId = insertedId;
    if (partySlot != null) state.party.push(insertedId);
    await saveState(db, me.id, state);
    // DGdex: owning a species gives full info immediately (doc §12).
    try {
      await db.prepare(
        "INSERT OR IGNORE INTO oracle_dex (profile_id, species, seen_at, battles, owned_now, owned_before) VALUES (?, ?, ?, 0, 1, 1)",
      ).bind(me.id, species, nowMs()).run();
      await db.prepare(
        "UPDATE oracle_dex SET owned_now = 1, owned_before = 1 WHERE profile_id = ? AND species = ?",
      ).bind(me.id, species).run();
    } catch { /* dex table not there yet — the Oracle row is the record */ }
    // Doc §8, verbatim notification text. createNotification never
    // throws and skips quietly when the table isn't there yet.
    await createNotification(db, {
      profile_id: me.id, kind: "oracle", ref_type: "oracle", ref_id: insertedId,
      text: HATCH_NOTIFICATION_TEXT, link: "oracle.html#/hatchery",
    });
    const row = await loadOwned(db, me.id, insertedId);
    return json({ ok: true, error: null, oracle: shapeOwned(row) || { id: insertedId, species, nickname, level: 1, exp: 0, attitude, palette, shiny, partner: false, party_slot: null, happiness: 0, stats, created_at: nowMs() }, state });
  }

  // Care — Feed / Play / Rest. The Oracle must belong to the caller,
  // the cooldown is enforced server-side, and happiness bumps by a
  // fixed amount. A double-tap inside the cooldown returns the wait.
  if (action === "care") {
    const kind = cleanStr(a.kind || a.care_kind || "", 20);
    if (!CARE_KINDS.includes(kind)) return fail("Care needs a kind: feed, play, or rest.");
    const oracleId = Math.round(Number(a.oracle_id) || 0);
    if (oracleId <= 0) return fail("Care needs the Oracle to care for.");
    const row = await loadOwned(db, me.id, oracleId);
    if (!row) return fail("That Oracle isn't yours.");
    const now = nowMs();
    const stored = await loadState(db, me.id);
    const state = stored ? cleanState(stored) : defaultState();
    if (!asObject(state.care)) state.care = {};
    const key = String(oracleId);
    const last = asObject(state.care[key]) ? state.care[key] : {};
    const lastAt = Number(last[kind] || 0);
    if (lastAt && now - lastAt < CARE_COOLDOWN_MS) {
      const waitMs = CARE_COOLDOWN_MS - (now - lastAt);
      return json({ ok: false, error: `Your Oracle needs a little rest before ${kind} again — try again in about ${Math.ceil(waitMs / 60000)} minutes.`, cooldown_ms_remaining: waitMs, happiness: Number((safeParse(row.stats_json) || {}).happiness || 0) });
    }
    const extra = safeParse(row.stats_json) || {};
    const happiness = Math.min(HAPPINESS_MAX, Number(extra.happiness || 0) + CARE_HAPPINESS_GAIN);
    extra.happiness = happiness;
    try {
      await db.prepare("UPDATE oracle_owned SET stats_json = ? WHERE id = ? AND profile_id = ?").bind(JSON.stringify(extra), oracleId, me.id).run();
    } catch { return fail("Care couldn't be saved yet — the Oracle tables aren't on the database."); }
    state.care[key] = { ...last, [kind]: now };
    await saveState(db, me.id, state);
    return json({ ok: true, error: null, oracle_id: oracleId, kind, happiness, next_care_at: now + CARE_COOLDOWN_MS });
  }

  // Save the v7 Options object. Only the defaults-list keys are kept,
  // with the right types — unknown keys are ignored, never stored.
  if (action === "options") {
    const incoming = asObject(a.options);
    if (!incoming) return fail("Options needs an options object.");
    const stored = await loadOptions(db, me.id);
    const merged = { ...DEFAULT_OPTIONS, ...(stored || {}) };
    const ignored = [];
    for (const [k, v] of Object.entries(incoming)) {
      if (!OPTION_KEYS.includes(k)) { ignored.push(k); continue; }
      if (k === "animations") {
        if (v === "FULL" || v === "REDUCED") merged[k] = v;
        else ignored.push(k);
        continue;
      }
      if (typeof v === "boolean") merged[k] = v;
      else ignored.push(k);
    }
    await saveOptions(db, me.id, merged);
    return json({ ok: true, error: null, options: merged, ignored });
  }

  // DGdex. sight registers a seen species (battle or Ranch) —
  // idempotent by primary key. battle increments the battle count
  // against a species (result recorded for the caller, count capped).
  if (action === "dex") {
    const dexAction = cleanStr(a.dex_action || a.sub_action || "", 20);
    const species = cleanStr(a.species || "", 60);
    if (!ORACLE_SPECIES.includes(species)) return fail("That isn't a known Oracle species.");
    if (dexAction === "sight") {
      try {
        await db.prepare(
          "INSERT OR IGNORE INTO oracle_dex (profile_id, species, seen_at, battles, owned_now, owned_before) VALUES (?, ?, ?, 0, 0, 0)",
        ).bind(me.id, species, nowMs()).run();
      } catch { return fail("The DGdex couldn't be saved yet — the Oracle tables aren't on the database."); }
      const row = await loadDexRow(db, me.id, species);
      return json({ ok: true, error: null, dex: row });
    }
    if (dexAction === "battle") {
      const result = cleanStr(a.result || "", 10);
      if (!["win", "loss", "draw"].includes(result)) return fail("A battle sighting needs a result: win, loss, or draw.");
      try {
        await db.prepare(
          "INSERT OR IGNORE INTO oracle_dex (profile_id, species, seen_at, battles, owned_now, owned_before) VALUES (?, ?, ?, 0, 0, 0)",
        ).bind(me.id, species, nowMs()).run();
        await db.prepare(
          "UPDATE oracle_dex SET battles = MIN(?, battles + 1) WHERE profile_id = ? AND species = ?",
        ).bind(DEX_BATTLE_CAP, me.id, species).run();
      } catch { return fail("The DGdex couldn't be saved yet — the Oracle tables aren't on the database."); }
      const row = await loadDexRow(db, me.id, species);
      return json({ ok: true, error: null, dex: row, result });
    }
    return fail("Dex needs a sub-action: sight or battle.");
  }

  // --- Phase 2: server-authoritative battles ---
  // battle-create: { format 1v1|2v2, myOracleIds[1..2],
  //   opponentProfileId | bot:true, botLevel easy|normal|hard,
  //   wager 0|1|2|5 }. The caller picks their own party Oracles; the
  // opponent fights with their party (lead first, party_slot order) or,
  // for a bot, with a fixed-roster Oracle per difficulty. Bot battles
  // always wager 0. The shared battle id is the creator's
  // oracle_battles row id; both players' state JSON holds a copy of the
  // live state, and the server is the only writer of either copy.
  if (action === "battle-create") {
    const format = cleanStr(a.format || "1v1", 10);
    if (!["1v1", "2v2"].includes(format)) return fail("Battle format needs to be 1v1 or 2v2.");
    const count = format === "1v1" ? 1 : 2;
    const myOracleIds = Array.isArray(a.myOracleIds)
      ? a.myOracleIds.map((v) => Math.round(Number(v) || 0)).filter((n) => n > 0) : [];
    if (myOracleIds.length !== count) return fail(`A ${format} battle needs exactly ${count} Oracle${count > 1 ? "s" : ""} from your party.`);
    if (new Set(myOracleIds).size !== myOracleIds.length) return fail("Pick different Oracles — no duplicates.");
    const isBot = a.bot === true;
    let wager = Math.round(Number(a.wager ?? BATTLE_WAGER_DEFAULT) || 0);
    if (!BATTLE_WAGERS.includes(wager)) return fail("Wager needs to be 0, 1, 2, or 5 Lucre.");
    if (isBot) wager = 0; // practice-bot battles are always 0 (doc §11)
    const botLevel = cleanStr(a.botLevel || a.bot_level || "normal", 10);
    if (isBot && !["easy", "normal", "hard"].includes(botLevel)) return fail("Bot level needs to be easy, normal, or hard.");

    // The caller's Oracles: theirs, in the party, not at the Ranch.
    const myRows = [];
    for (const oid of myOracleIds) {
      const row = await loadOwned(db, me.id, oid);
      if (!row) return fail("That Oracle isn't yours.");
      if (row.party_slot == null) return fail("Battle Oracles need to be in your party of 3 first.");
      if (await isAtRanch(db, me.id, oid)) return fail("An Oracle at the Ranch can't battle — pick it up first.");
      myRows.push(row);
    }
    const mySnapshots = myRows.map(snapshotFromOwnedRow);
    if (mySnapshots.some((s) => !s)) return fail("One of those Oracles can't battle yet.");
    if (wager > 0 && (await lucreBalance(db, me.id)) < wager) {
      return fail(`You need at least ${wager} Lucre to wager ${wager} — fight for 0 or check in tomorrow.`);
    }

    const now = nowMs();
    const rng = battleRng;
    let opponent = null;
    let oppSnapshots = null;
    let oppState = null;
    if (isBot) {
      const level = BOT_LEVELS[botLevel];
      const pool = [...BOT_ROSTER];
      const picked = [];
      while (picked.length < count && pool.length) {
        picked.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
      }
      oppSnapshots = picked.map((species) => snapshotBotOracle(species, level, rng));
    } else {
      const opponentProfileId = Math.round(Number(a.opponentProfileId || a.opponent_profile_id || 0));
      if (!opponentProfileId) return fail("Challenge needs an opponentProfileId, or bot:true for a practice bot.");
      if (opponentProfileId === me.id) return fail("You can't battle yourself.");
      let oppRow = null;
      try {
        oppRow = await db.prepare("SELECT id, username FROM profiles WHERE id = ? LIMIT 1").bind(opponentProfileId).first();
      } catch { oppRow = null; }
      if (!oppRow) return fail("That opponent doesn't exist.");
      opponent = oppRow;
      oppState = await loadStateFor(db, opponentProfileId);
      if (wager > 0 && (await lucreBalance(db, opponentProfileId)) < wager) {
        return fail("Your opponent can't cover that wager — pick a smaller one or fight for 0.");
      }
      // The opponent fights with their party, lead first. Ranch'd
      // Oracles are out of the party, so they are skipped.
      let partyRows = [];
      try {
        const { results } = await db.prepare(
          "SELECT * FROM oracle_owned WHERE profile_id = ? AND party_slot IS NOT NULL ORDER BY party_slot ASC",
        ).bind(opponentProfileId).all();
        partyRows = results || [];
      } catch { partyRows = []; }
      const usable = [];
      for (const r of partyRows) {
        if (usable.length >= count) break;
        if (await isAtRanch(db, opponentProfileId, r.id)) continue;
        usable.push(r);
      }
      if (usable.length < count) return fail("Your opponent doesn't have a battle-ready party for that format.");
      oppSnapshots = usable.map(snapshotFromOwnedRow);
      if (oppSnapshots.some((s) => !s)) return fail("Your opponent's party can't battle yet.");
    }

    // Opener (doc §6): higher SPD first, then higher level, then random.
    const myLead = mySnapshots[0];
    const oppLead = oppSnapshots[0];
    let turn = 0;
    const mySpd = battleEffectiveStat(myLead, "spd", true);
    const oppSpd = battleEffectiveStat(oppLead, "spd", true);
    if (oppSpd > mySpd) turn = 1;
    else if (oppSpd === mySpd) {
      if (oppLead.level > myLead.level) turn = 1;
      else if (oppLead.level === myLead.level) turn = rng() < 0.5 ? 0 : 1;
    }
    mySnapshots[0].fought = true;
    oppSnapshots[0].fought = true;
    const battle = {
      id: 0, // set from the creator's battle row below
      format, status: "fighting", isBot, botLevel: isBot ? botLevel : null,
      wager, winner: null, turn, round: 1,
      created_at: now, updated_at: now,
      recordIds: {},
      sides: [
        { profile_id: me.id, username: me.username || "member", isBot: false, oracles: mySnapshots, activeIdx: 0, bench: mySnapshots.map((_, i) => i).slice(1), recalled: [] },
        isBot
          ? { profile_id: null, username: `Practice Bot (${botLevel})`, isBot: true, oracles: oppSnapshots, activeIdx: 0, bench: oppSnapshots.map((_, i) => i).slice(1), recalled: [] }
          : { profile_id: opponent.id, username: opponent.username || "member", isBot: false, oracles: oppSnapshots, activeIdx: 0, bench: oppSnapshots.map((_, i) => i).slice(1), recalled: [] },
      ],
      log: [{ type: "battle-start", format, wager, isBot, turn }],
      settlement: null,
    };

    const state = await loadStateFor(db, me.id);
    let battleId = null;
    try {
      const r = await db.prepare(
        "INSERT INTO oracle_battles (profile_id, opponent_profile_id, format, result, lucre_delta, streak_after, created_at) VALUES (?, ?, ?, 'fighting', 0, ?, ?)",
      ).bind(me.id, isBot ? null : opponent.id, format, Number(state.winStreak) || 0, now).run();
      battleId = Number(r?.meta?.last_row_id || 0) || null;
    } catch { battleId = null; }
    if (!battleId) return fail("The battle couldn't be started yet — the Oracle tables aren't on the database.");
    battle.id = battleId;
    battle.recordIds[String(me.id)] = battleId;
    if (!isBot) {
      try {
        const r = await db.prepare(
          "INSERT INTO oracle_battles (profile_id, opponent_profile_id, format, result, lucre_delta, streak_after, created_at) VALUES (?, ?, ?, 'fighting', 0, ?, ?)",
        ).bind(opponent.id, me.id, format, Number(oppState.winStreak) || 0, now).run();
        const oppRowId = Number(r?.meta?.last_row_id || 0) || null;
        if (oppRowId) battle.recordIds[String(opponent.id)] = oppRowId;
      } catch { /* the creator's row is the record; the opponent lists from state */ }
    }

    const states = new Map([[me.id, state]]);
    if (!isBot) states.set(opponent.id, oppState);
    const log = battle.log;
    if (isBot && turn === 1) {
      // The bot opens: resolve its move now, so the player is never
      // stuck waiting on a turn nobody will take.
      resolveBotTurns(battle, rng, log);
    }
    battle.updated_at = nowMs();
    if (battle.status === "finished" && !battle.settlement) {
      // The bot's opening move ended it (a one-shot KO either way).
      const settlement = await settleBattle(db, battle, states);
      return json({ ok: true, error: null, battleId, battle, youAreSide: 0, yourTurn: false, settlement, events: battle.log });
    }
    await writeBattleStates(db, battle, states);
    if (!isBot) {
      await createNotification(db, {
        profile_id: opponent.id, actor_profile_id: me.id, kind: "oracle",
        ref_type: "oracle_battle", ref_id: battleId,
        text: `@${me.username || "Someone"} challenged your Oracles to a ${format} battle${turn === 1 ? " — it's your move!" : "."}`,
        link: "oracle.html#/pvp",
      });
    }
    return json({
      ok: true, error: null, battleId, battle, youAreSide: 0,
      yourTurn: battle.turn === 0, settlement: null, events: battle.log,
    });
  }

  // battle-move: { battleId, moveIndex }. The client only ever sends
  // "I choose move X" — moveIndex indexes the acting Oracle's available
  // moves (equipped, then powerful temp moves; Nudge alone when nothing
  // else is affordable). The server validates the battle, the turn,
  // the move, and the SP, then rolls its own RNG and resolves the move.
  // Illegal moves are plain 400s with no state change. In a bot battle
  // the bot's reply move resolves in the same call.
  if (action === "battle-move") {
    const battleId = Math.round(Number(a.battleId || a.battle_id || 0));
    if (!battleId) return fail("battle-move needs a battleId.");
    const state = await loadStateFor(db, me.id);
    const battle = asObject(state.battles || {})[String(battleId)] || null;
    if (!battle) return json({ ok: false, error: "No battle with that id.", battle: null }, 404);
    if (battle.status !== "fighting") return fail("That battle is already over.");
    const mySide = battle.sides.findIndex((s) => s.profile_id === me.id);
    if (mySide < 0) return json({ ok: false, error: "That battle isn't yours.", battle: null }, 403);
    if (battle.turn !== mySide) return fail("It's not your turn yet.");
    const log = battle.log || (battle.log = []);
    const logStart = log.length;
    const rng = battleRng;
    const oracle = activeOracle(battle, mySide);
    if (!oracle || oracle.hp <= 0) return fail("Your active Oracle can't move right now.");
    const states = new Map([[me.id, state]]);

    if (oracle.flinched) {
      // Flinched: the turn is lost, whatever move was sent. The move is
      // never validated or resolved — the turn just goes.
      consumeFlinchedTurn(battle, mySide, log);
    } else {
      const moves = availableMovesForSnapshot(oracle);
      const moveIndex = Number(a.moveIndex ?? a.move_index);
      if (!Number.isInteger(moveIndex) || moveIndex < 0 || moveIndex >= moves.length) {
        return fail("That move isn't available to your Oracle right now.");
      }
      const move = moves[moveIndex];
      if (move.spCost > oracle.sp) {
        return fail(`Not enough SP for ${move.name} — pick another move.`);
      }
      resolveActingMove(battle, mySide, move, rng, log);
    }

    if (battle.status === "fighting") {
      battle.turn = 1 - mySide;
      if (battle.isBot) resolveBotTurns(battle, rng, log);
    }
    battle.updated_at = nowMs();
    if (battle.log.length > MAX_BATTLE_LOG) battle.log.splice(0, battle.log.length - MAX_BATTLE_LOG);
    let settlement = null;
    if (battle.status === "finished" && !battle.settlement) {
      settlement = await settleBattle(db, battle, states);
    } else {
      await writeBattleStates(db, battle, states);
    }
    return json({
      ok: true, error: null, battle, youAreSide: mySide,
      yourTurn: battle.status === "fighting" && battle.turn === mySide,
      settlement, events: battle.log.slice(logStart),
    });
  }

  return fail("Unknown Oracles action.");
}

// =====================================================================
// Phase 2 — server battle data + engine (mirrors assets/js/oracles/).
// The server implements the rules itself and never trusts client
// numbers. These tables are a server-side copy of the client data
// modules (data/species.js, data/moves.js, data/types.js, engine.js):
// when Chris + Priscilla replace the PLACEHOLDER move lists or base
// stats, this copy must be updated in the same edit, or server and
// client battles will disagree. The values below are the same
// PLACEHOLDER values, transcribed verbatim.
// =====================================================================

// Server RNG — crypto-based, never client-supplied. The harness injects
// a deterministic RNG through _setTestRng; production always uses crypto.
let testRng = null;
export function _setTestRng(fn) { testRng = typeof fn === "function" ? fn : null; }
export function _resetTestRng() { testRng = null; }
function battleRng() {
  if (testRng) return testRng();
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] / 4294967296;
}

function streakBonusFor(streak) {
  if (streak <= 0) return 0;
  if (streak === 1) return 100;
  if (streak === 2) return 200;
  return 300;
}

// Species battle data — mirrors data/species.js (PLACEHOLDER base
// stats; Apollo/Trivia already pay ~10% lower End/DEF, doc §3 Flag 1b).
// move_limit / timeout_turns are the powerful-Oracle fields (doc §5):
// most powerful Oracles 2 moves / 2 turns, the strongest 1 / 1.
const BATTLE_SPECIES = {
  boulderbit: { type: "Terra", baseStats: { atk: 11, def: 13, spAtk: 8, spDef: 11, spd: 8, chr: 9, end: 14 }, growthStats: ["def", "end"], move_limit: null, timeout_turns: null },
  bloopfin: { type: "Neptune", baseStats: { atk: 9, def: 10, spAtk: 11, spDef: 12, spd: 10, chr: 11, end: 11 }, growthStats: ["spAtk", "spDef"], move_limit: null, timeout_turns: null },
  sparkit: { type: "Jupitar", baseStats: { atk: 10, def: 9, spAtk: 12, spDef: 9, spd: 14, chr: 10, end: 9 }, growthStats: ["spd", "spAtk"], move_limit: null, timeout_turns: null },
  lunamoth: { type: "Trivia", baseStats: { atk: 9, def: 9, spAtk: 12, spDef: 11, spd: 11, chr: 10, end: 11 }, growthStats: ["spAtk", "spd"], move_limit: 2, timeout_turns: 2 },
  cindercub: { type: "Vulcan", baseStats: { atk: 12, def: 10, spAtk: 12, spDef: 9, spd: 10, chr: 9, end: 11 }, growthStats: ["atk", "spAtk"], move_limit: null, timeout_turns: null },
  lumenpup: { type: "Aether", baseStats: { atk: 9, def: 10, spAtk: 11, spDef: 10, spd: 11, chr: 13, end: 10 }, growthStats: ["chr", "spAtk"], move_limit: null, timeout_turns: null },
  dawnlet: { type: "Apollo", baseStats: { atk: 11, def: 9, spAtk: 12, spDef: 10, spd: 12, chr: 11, end: 10 }, growthStats: ["spAtk", "spd"], move_limit: 1, timeout_turns: 1 },
  wisplet: { type: "Minerva", baseStats: { atk: 8, def: 10, spAtk: 13, spDef: 12, spd: 10, chr: 12, end: 10 }, growthStats: ["spAtk", "spDef"], move_limit: null, timeout_turns: null },
  ironkit: { type: "Bellona", baseStats: { atk: 11, def: 13, spAtk: 8, spDef: 12, spd: 9, chr: 9, end: 13 }, growthStats: ["def", "atk"], move_limit: null, timeout_turns: null },
  murmlet: { type: "Nox", baseStats: { atk: 11, def: 10, spAtk: 11, spDef: 10, spd: 12, chr: 9, end: 10 }, growthStats: ["spd", "atk"], move_limit: null, timeout_turns: null },
};

// Move lists — mirrors data/moves.js PLACEHOLDER_MOVES_BY_TYPE.
// [id, name, type, category, power, accuracy, effect, levelLearned, spCost]
const MOVE_ROWS = [
  ["terra-pebble-toss", "Pebble Toss", "Terra", "Physical", 35, 95, "none", 1, 1],
  ["terra-mud-slap", "Mud Slap", "Terra", "Physical", 40, 90, "lower foe ATK", 1, 1],
  ["terra-stone-guard", "Stone Guard", "Terra", "Status", 0, 100, "raise own DEF", 1, 1],
  ["terra-rock-slide", "Rock Slide", "Terra", "Physical", 55, 90, "flinch chance", 5, 1],
  ["terra-quake-stomp", "Quake Stomp", "Terra", "Physical", 65, 90, "none", 10, 2],
  ["terra-boulder-crash", "Boulder Crash", "Terra", "Physical", 80, 85, "none", 15, 2],
  ["neptune-bubble-pop", "Bubble Pop", "Neptune", "Special", 35, 95, "none", 1, 1],
  ["neptune-splash", "Splash", "Neptune", "Special", 40, 95, "none", 1, 1],
  ["neptune-soothe", "Soothe", "Neptune", "Status", 0, 100, "heal", 1, 1],
  ["neptune-tide-pull", "Tide Pull", "Neptune", "Special", 50, 95, "lower foe Sp DEF", 5, 1],
  ["neptune-rain-burst", "Rain Burst", "Neptune", "Special", 65, 90, "none", 10, 2],
  ["neptune-tidal-wave", "Tidal Wave", "Neptune", "Special", 85, 85, "none", 15, 2],
  ["jupitar-static-zap", "Static Zap", "Jupitar", "Special", 35, 95, "none", 1, 1],
  ["jupitar-quick-jolt", "Quick Jolt", "Jupitar", "Special", 30, 100, "priority", 1, 1],
  ["jupitar-spark-dust", "Spark Dust", "Jupitar", "Status", 0, 90, "lower foe ATK", 1, 1],
  ["jupitar-bolt-strike", "Bolt Strike", "Jupitar", "Special", 55, 90, "flinch chance", 5, 1],
  ["jupitar-storm-surge", "Storm Surge", "Jupitar", "Special", 65, 90, "none", 10, 2],
  ["jupitar-thunder-crash", "Thunder Crash", "Jupitar", "Special", 85, 85, "none", 15, 2],
  ["trivia-moon-glint", "Moon Glint", "Trivia", "Special", 35, 95, "none", 1, 1],
  ["trivia-dream-drift", "Dream Drift", "Trivia", "Special", 40, 90, "lower foe Sp ATK", 1, 1],
  ["trivia-lullaby", "Lullaby", "Trivia", "Status", 0, 100, "heal", 1, 1],
  ["trivia-crescent-cut", "Crescent Cut", "Trivia", "Physical", 55, 95, "none", 5, 1],
  ["trivia-moonbeam", "Moonbeam", "Trivia", "Special", 65, 90, "none", 10, 2],
  ["trivia-eclipse", "Eclipse", "Trivia", "Special", 85, 85, "none", 15, 2],
  ["vulcan-ember-nip", "Ember Nip", "Vulcan", "Physical", 35, 95, "none", 1, 1],
  ["vulcan-warm-glow", "Warm Glow", "Vulcan", "Status", 0, 100, "raise own Sp DEF", 1, 1],
  ["vulcan-cinder-puff", "Cinder Puff", "Vulcan", "Special", 40, 90, "lower foe DEF", 1, 1],
  ["vulcan-flame-burst", "Flame Burst", "Vulcan", "Special", 55, 90, "none", 5, 1],
  ["vulcan-fire-spin", "Fire Spin", "Vulcan", "Special", 65, 90, "flinch chance", 10, 2],
  ["vulcan-inferno", "Inferno", "Vulcan", "Special", 85, 85, "none", 15, 2],
  ["aether-light-tap", "Light Tap", "Aether", "Physical", 35, 95, "none", 1, 1],
  ["aether-glow-up", "Glow Up", "Aether", "Status", 0, 100, "raise own DEF", 1, 1],
  ["aether-ray-beam", "Ray Beam", "Aether", "Special", 40, 95, "none", 1, 1],
  ["aether-pure-light", "Pure Light", "Aether", "Special", 55, 90, "lower foe Sp DEF", 5, 1],
  ["aether-radiance", "Radiance", "Aether", "Special", 65, 90, "none", 10, 2],
  ["aether-holy-flare", "Holy Flare", "Aether", "Special", 85, 85, "none", 15, 2],
  ["apollo-sun-peck", "Sun Peck", "Apollo", "Physical", 35, 95, "none", 1, 1],
  ["apollo-dawn-ray", "Dawn Ray", "Apollo", "Special", 40, 95, "none", 1, 1],
  ["apollo-warm-bask", "Warm Bask", "Apollo", "Status", 0, 100, "heal", 1, 1],
  ["apollo-solar-flare", "Solar Flare", "Apollo", "Special", 60, 90, "none", 5, 2],
  ["apollo-sunburst", "Sunburst", "Apollo", "Special", 70, 90, "flinch chance", 10, 2],
  ["apollo-noon-blaze", "Noon Blaze", "Apollo", "Special", 90, 85, "none", 15, 2],
  ["minerva-mind-prod", "Mind Prod", "Minerva", "Special", 35, 95, "none", 1, 1],
  ["minerva-riddle", "Riddle", "Minerva", "Status", 0, 90, "lower foe ATK", 1, 1],
  ["minerva-owl-hoot", "Owl Hoot", "Minerva", "Special", 40, 95, "lower foe DEF", 1, 1],
  ["minerva-psy-wave", "Psy Wave", "Minerva", "Special", 55, 90, "none", 5, 1],
  ["minerva-mind-maze", "Mind Maze", "Minerva", "Special", 65, 90, "lower foe Sp DEF", 10, 2],
  ["minerva-grand-plan", "Grand Plan", "Minerva", "Special", 85, 85, "none", 15, 2],
  ["bellona-iron-paw", "Iron Paw", "Bellona", "Physical", 35, 95, "none", 1, 1],
  ["bellona-plate-up", "Plate Up", "Bellona", "Status", 0, 100, "raise own DEF", 1, 1],
  ["bellona-clang", "Clang", "Bellona", "Physical", 40, 90, "flinch chance", 1, 1],
  ["bellona-shield-bash", "Shield Bash", "Bellona", "Physical", 55, 90, "lower foe ATK", 5, 1],
  ["bellona-steel-rush", "Steel Rush", "Bellona", "Physical", 65, 90, "priority", 10, 2],
  ["bellona-grand-slam", "Grand Slam", "Bellona", "Physical", 85, 85, "none", 15, 2],
  ["nox-shadow-poke", "Shadow Poke", "Nox", "Physical", 35, 95, "none", 1, 1],
  ["nox-whisper", "Whisper", "Nox", "Status", 0, 90, "lower foe Sp ATK", 1, 1],
  ["nox-night-nip", "Night Nip", "Nox", "Special", 40, 95, "none", 1, 1],
  ["nox-dark-swirl", "Dark Swirl", "Nox", "Special", 55, 90, "lower foe Sp DEF", 5, 1],
  ["nox-shadow-claw", "Shadow Claw", "Nox", "Physical", 65, 90, "flinch chance", 10, 2],
  ["nox-abyss", "Abyss", "Nox", "Special", 85, 85, "none", 15, 2],
];
const BATTLE_MOVES = {};
for (const [id, name, type, category, power, accuracy, effect, levelLearned, spCost] of MOVE_ROWS) {
  BATTLE_MOVES[id] = { id, name, type, category, power, accuracy, effect, levelLearned, spCost };
}
// 1 species per type at launch, so a species' moves are its type's list.
const MOVES_BY_SPECIES = {};
for (const [speciesId, s] of Object.entries(BATTLE_SPECIES)) {
  MOVES_BY_SPECIES[speciesId] = MOVE_ROWS.filter((r) => r[2] === s.type).map((r) => r[0]);
}
// Free fallback when ALL equipped moves are out of SP (doc §6).
const NUDGE_MOVE = { id: "nudge", name: "Nudge", type: "Neutral", category: "Physical", power: 20, accuracy: 100, effect: "none", levelLearned: 1, spCost: 0 };

// Type chart — mirrors data/types.js (doc §3, verbatim).
const STRONG_AGAINST = {
  Terra: ["Jupitar", "Vulcan"], Neptune: ["Terra", "Vulcan"], Jupitar: ["Neptune", "Bellona"],
  Trivia: ["Apollo", "Minerva"], Vulcan: ["Terra", "Bellona"], Aether: ["Nox"],
  Apollo: ["Trivia", "Nox"], Minerva: ["Neptune", "Aether"], Bellona: ["Jupitar"], Nox: ["Aether", "Minerva"],
};
const WEAK_AGAINST = {
  Terra: ["Neptune"], Neptune: ["Jupitar"], Jupitar: ["Terra"], Trivia: [],
  Vulcan: ["Neptune"], Aether: [], Apollo: [], Minerva: [], Bellona: ["Vulcan"], Nox: [],
};
// Perfect opposite — one per type (doc v8 §3). Mirrors data/types.js
// PERFECT_OPPOSITE exactly. Trivia <-> Apollo are each other's perfect
// opposite; Vulcan is the perfect prey of two signs (Terra and Neptune).
const PERFECT_OPPOSITE = {
  Terra: "Vulcan", Neptune: "Vulcan", Jupitar: "Neptune", Trivia: "Apollo",
  Vulcan: "Bellona", Aether: "Nox", Apollo: "Trivia", Minerva: "Aether",
  Bellona: "Jupitar", Nox: "Minerva",
};

// --- Pure battle math (mirrors engine.js) ---

function maxHpFor(level, end) { return 20 + end * 3 + (level - 1) * 3; }
function spPoolFor(level) { return 10 + level; }
function expForLevel(level) { return level * level * level; }
function critWithstandChance(end) { return Math.min(0.25, Math.max(0, 0.05 + (end - 10) * 0.01)); }

function battleEffectiveness(attackType, defendType) {
  if (!attackType || attackType === "Neutral" || !defendType) return 1;
  if ((STRONG_AGAINST[attackType] || []).includes(defendType)) return 1.5;
  if ((WEAK_AGAINST[attackType] || []).includes(defendType)) return 0.5;
  return 1;
}
function battleStab(moveType, oracleType) {
  if (!moveType || moveType === "Neutral") return 1;
  return moveType === oracleType ? 1.25 : 1;
}
function isPowerfulSnapshot(o) {
  const s = BATTLE_SPECIES[o.species];
  return !!s && (s.type === "Apollo" || s.type === "Trivia");
}
// Effective stat after the powerful +20% (ATK/Sp ATK/SPD only, while
// out) and stat stages (±20% per stage, clamped -3..+3).
function battleEffectiveStat(oracle, stat, powerfulActive) {
  let value = oracle.stats[stat];
  if (powerfulActive && isPowerfulSnapshot(oracle) && (stat === "atk" || stat === "spAtk" || stat === "spd")) value *= 1.2;
  const stage = oracle.statStages?.[stat] || 0;
  value *= 1 + stage * 0.2;
  return value;
}
// The 2 temporary moves a powerful Oracle gains while out (doc §5):
// its level-10 + level-15 moves from the extended list.
function tempMovesForSnapshot(oracle) {
  if (!isPowerfulSnapshot(oracle)) return [];
  return (MOVES_BY_SPECIES[oracle.species] || [])
    .map((id) => BATTLE_MOVES[id]).filter(Boolean)
    .filter((m) => m.levelLearned >= 10 && !oracle.knownMoves.includes(m.id));
}
// Moves the acting Oracle can pick: equipped + powerful temp moves.
// Nudge alone when nothing else is affordable (doc §6).
function availableMovesForSnapshot(oracle) {
  const moves = (oracle.equippedMoves || []).map((id) => BATTLE_MOVES[id]).filter(Boolean);
  for (const m of tempMovesForSnapshot(oracle)) {
    if (!moves.some((x) => x.id === m.id)) moves.push(m);
  }
  if (!moves.some((m) => m.spCost <= oracle.sp)) return [NUDGE_MOVE];
  return moves;
}
function knownMovesForLevel(speciesId, level) {
  return (MOVES_BY_SPECIES[speciesId] || [])
    .map((id) => BATTLE_MOVES[id]).filter((m) => m && m.levelLearned <= level).map((m) => m.id);
}

// Damage (doc §6, mirrors engine.js damageCalc exactly, including the
// order RNG is consumed: crit roll, withstand roll, random factor).
// Perfect pairing (doc v8 §6): a move hitting its type's perfect opposite
// crits at 15% (+10%) for x2.0 damage instead of 5% / x1.5. Status moves
// never crit. End withstand still answers perfect crits too.
function battleDamageCalc(attacker, defender, move, rng) {
  if (move.category === "Status" || move.power === 0) return { damage: 0, crit: false, withstood: false, typeMult: 1, perfectPairing: false };
  const isPhysical = move.category === "Physical";
  const atkStat = battleEffectiveStat(attacker, isPhysical ? "atk" : "spAtk", true);
  const defStat = battleEffectiveStat(defender, isPhysical ? "def" : "spDef", false);
  const typeMult = battleEffectiveness(move.type, defender.type);
  const stab = battleStab(move.type, attacker.type);
  const perfectPairing = !!move.type && move.type !== "Neutral" && PERFECT_OPPOSITE[move.type] === defender.type;
  const critChance = perfectPairing ? 0.15 : 0.05;
  const critMult = perfectPairing ? 2.0 : 1.5;
  let crit = rng() < critChance;
  let withstood = false;
  if (crit) {
    withstood = rng() < critWithstandChance(defender.stats.end);
    if (withstood) crit = false;
  }
  const randomFactor = 0.9 + rng() * 0.1;
  const raw = move.power * (atkStat / Math.max(1, defStat)) * typeMult * stab * (crit ? critMult : 1) * randomFactor;
  return { damage: Math.max(0, Math.floor(raw)), crit, withstood, typeMult, perfectPairing };
}

// Apply EXP to a battle snapshot; mirrors engine.js applyExp (L^3
// curve, cap 100, +3 Max HP, +1 to the 2 growth stats, SP refills fully
// on level-up, move unlocks at 5/10/15). Mutates the snapshot.
function applyExpToSnapshot(oracle, amount) {
  const events = [];
  oracle.exp += amount;
  let levelsGained = 0;
  while (oracle.level < BATTLE_LEVEL_CAP && oracle.exp >= expForLevel(oracle.level + 1)) {
    oracle.level += 1;
    levelsGained += 1;
    oracle.maxHp += 3;
    for (const stat of oracle.growthStats) oracle.stats[stat] += 1;
    oracle.maxSp = spPoolFor(oracle.level);
    const newlyKnown = knownMovesForLevel(oracle.species, oracle.level)
      .filter((id) => !oracle.knownMoves.includes(id));
    for (const id of newlyKnown) {
      oracle.knownMoves.push(id);
      events.push({ type: "move-unlocked", oracleId: oracle.id, moveId: id, level: oracle.level });
    }
    events.push({ type: "level-up", oracleId: oracle.id, level: oracle.level, maxHp: oracle.maxHp });
  }
  if (levelsGained > 0) {
    oracle.sp = oracle.maxSp;
    oracle.hp = Math.min(oracle.maxHp, oracle.hp);
  }
  return { levelsGained, events };
}

// --- Battle state helpers ---

async function isAtRanch(db, profileId, oracleId) {
  try {
    const row = await db.prepare(
      "SELECT 1 AS n FROM oracle_ranch WHERE profile_id = ? AND oracle_id = ? LIMIT 1",
    ).bind(profileId, oracleId).first();
    return !!row;
  } catch { return false; /* ranch table not there yet — not at the Ranch */ }
}

async function loadStateFor(db, profileId) {
  const stored = await loadState(db, profileId);
  return stored ? cleanState(stored) : defaultState();
}

// Keep the stored battle map small: all fighting battles + the 10 most
// recent finished ones. oracle_battles rows are the durable record, so
// pruning the JSON never loses history.
function pruneBattles(state) {
  if (!asObject(state.battles)) { state.battles = {}; return; }
  const entries = Object.entries(state.battles);
  if (entries.length <= MAX_FINISHED_BATTLES_KEPT + 5) return;
  const fighting = entries.filter(([, b]) => b.status === "fighting");
  const finished = entries.filter(([, b]) => b.status !== "fighting")
    .sort((a, b) => Number(b[1].updated_at || 0) - Number(a[1].updated_at || 0))
    .slice(0, MAX_FINISHED_BATTLES_KEPT);
  state.battles = Object.fromEntries([...fighting, ...finished]);
}

// Write the battle into every participant's state JSON (the server is
// the only writer of either copy, so they stay in sync). knownStates is
// a Map profileId -> state object, reused so a caller passes the state
// it already loaded instead of re-reading it.
async function writeBattleStates(db, battle, knownStates) {
  const states = knownStates || new Map();
  for (const side of battle.sides) {
    if (side.isBot || side.profile_id == null) continue;
    let st = states.get(side.profile_id);
    if (!st) {
      st = await loadStateFor(db, side.profile_id);
      states.set(side.profile_id, st);
    }
    if (!asObject(st.battles)) st.battles = {};
    st.battles[String(battle.id)] = battle;
    pruneBattles(st);
    await saveState(db, side.profile_id, st);
  }
  return states;
}

// Build a battle snapshot from an oracle_owned row. HP starts full;
// SP starts at the stored value (doc §6: SP does not refill between
// battles on its own), defaulting to a full pool for older rows.
// CHR is stored as-is — the attitude tilt is social-only and never
// changes battle math.
function snapshotFromOwnedRow(row) {
  const extra = safeParse(row.stats_json) || {};
  const species = BATTLE_SPECIES[row.species];
  if (!species) return null;
  const level = Math.max(1, Math.min(BATTLE_LEVEL_CAP, Number(row.level || 1)));
  const stats = { ...species.baseStats, ...(asObject(extra.stats) || {}) };
  for (const k of ["atk", "def", "spAtk", "spDef", "spd", "chr", "end"]) {
    if (!Number.isFinite(stats[k])) stats[k] = species.baseStats[k];
  }
  const maxHp = Number(extra.maxHp) > 0 ? Number(extra.maxHp) : maxHpFor(level, stats.end);
  const maxSp = Number(extra.maxSp) > 0 ? Number(extra.maxSp) : spPoolFor(level);
  const speciesMoves = MOVES_BY_SPECIES[row.species] || [];
  const known = (Array.isArray(extra.knownMoves) ? extra.knownMoves : [])
    .map((m) => cleanStr(m, 60)).filter((id) => BATTLE_MOVES[id] && speciesMoves.includes(id));
  const knownMoves = known.length ? known : knownMovesForLevel(row.species, level);
  let equipped = (Array.isArray(extra.equippedMoves) ? extra.equippedMoves : [])
    .map((m) => cleanStr(m, 60)).filter((id) => knownMoves.includes(id)).slice(0, 4);
  if (!equipped.length) equipped = knownMoves.slice(0, 4);
  const sp = Number.isFinite(Number(extra.sp))
    ? Math.max(0, Math.min(maxSp, Number(extra.sp))) : maxSp;
  return {
    id: row.id, species: row.species, name: extra.name || row.species,
    type: species.type, level, exp: Number(row.exp || 0),
    attitude: row.attitude ?? null, palette: row.palette ?? null, shiny: row.shiny === 1,
    stats, growthStats: [...species.growthStats],
    maxHp, hp: maxHp, maxSp, sp,
    knownMoves, equippedMoves: equipped,
    statStages: { atk: 0, def: 0, spAtk: 0, spDef: 0, spd: 0 },
    flinched: false, fought: false, isBot: false,
    move_limit: extra.move_limit == null ? (species.move_limit ?? null) : Number(extra.move_limit),
    timeout_turns: extra.timeout_turns == null ? (species.timeout_turns ?? null) : Number(extra.timeout_turns),
    powerfulMovesUsed: 0, powerfulIdleTurns: 0,
  };
}

// A practice-bot Oracle is an ephemeral snapshot, never a stored row.
function snapshotBotOracle(speciesId, level, rng) {
  const species = BATTLE_SPECIES[speciesId];
  const stats = { ...species.baseStats };
  const maxHp = maxHpFor(level, stats.end);
  const maxSp = spPoolFor(level);
  const known = knownMovesForLevel(speciesId, level);
  return {
    id: `bot-${speciesId}-${Math.floor(rng() * 1e9).toString(36)}`,
    species: speciesId, name: speciesId, type: species.type, level,
    exp: expForLevel(level), attitude: "Quiet", palette: null, shiny: false,
    stats, growthStats: [...species.growthStats],
    maxHp, hp: maxHp, maxSp, sp: maxSp,
    knownMoves: known, equippedMoves: known.slice(0, 4),
    statStages: { atk: 0, def: 0, spAtk: 0, spDef: 0, spd: 0 },
    flinched: false, fought: false, isBot: true,
    move_limit: null, timeout_turns: null, powerfulMovesUsed: 0, powerfulIdleTurns: 0,
  };
}

function activeOracle(battle, sideIdx) {
  const side = battle.sides[sideIdx];
  return side.activeIdx == null ? null : side.oracles[side.activeIdx];
}
function sideIsOut(battle, sideIdx) {
  const side = battle.sides[sideIdx];
  return side.activeIdx == null && side.bench.length === 0;
}
function checkBattleEnd(battle, log) {
  if (battle.status !== "fighting") return;
  const out0 = sideIsOut(battle, 0);
  const out1 = sideIsOut(battle, 1);
  if (!out0 && !out1) return;
  battle.status = "finished";
  battle.winner = out0 && out1 ? null : out0 ? 1 : 0;
  log.push({ type: "battle-end", winner: battle.winner });
}

// A powerful Oracle returns to the party for good — by move limit, by
// timeout, or by KO. Once recalled it cannot be sent out again in this
// battle. The next bench Oracle slides in, if there is one.
function recallPowerful(battle, sideIdx, reason, log) {
  const side = battle.sides[sideIdx];
  const idx = side.activeIdx;
  if (idx == null) return;
  const oracle = side.oracles[idx];
  side.activeIdx = null;
  if (!side.recalled.includes(idx)) side.recalled.push(idx);
  oracle.powerfulMovesUsed = 0;
  oracle.powerfulIdleTurns = 0;
  log.push({ type: "powerful-recall", side: sideIdx, oracleId: oracle.id, reason });
  if (side.bench.length > 0) {
    const next = side.bench.shift();
    side.activeIdx = next;
    side.oracles[next].fought = true;
    log.push({ type: "send-out", side: sideIdx, oracleId: side.oracles[next].id });
  }
}

function faintActive(battle, sideIdx, log) {
  const side = battle.sides[sideIdx];
  const idx = side.activeIdx;
  if (idx == null) return;
  const oracle = side.oracles[idx];
  side.activeIdx = null;
  log.push({ type: "faint", side: sideIdx, oracleId: oracle.id });
  if (side.bench.length > 0) {
    const next = side.bench.shift();
    side.activeIdx = next;
    side.oracles[next].fought = true;
    log.push({ type: "send-out", side: sideIdx, oracleId: side.oracles[next].id });
  }
}

// A flinched Oracle loses its turn. For a powerful Oracle that counts
// as an idle turn toward its timeout — the only way idle accrues in the
// async API (there is no pass action and no turn clock in v1; the move
// limit is the main powerful check).
function consumeFlinchedTurn(battle, sideIdx, log) {
  const oracle = activeOracle(battle, sideIdx);
  if (!oracle) return;
  oracle.flinched = false;
  log.push({ type: "flinched", side: sideIdx, oracleId: oracle.id });
  if (isPowerfulSnapshot(oracle)) {
    oracle.powerfulIdleTurns = (oracle.powerfulIdleTurns || 0) + 1;
    if (oracle.powerfulIdleTurns >= (oracle.timeout_turns || 2)) {
      recallPowerful(battle, sideIdx, "timeout", log);
    }
  }
  checkBattleEnd(battle, log);
}

function applyStatusEffect(battle, sideIdx, oracle, defender, move, log) {
  if (move.effect === "heal") {
    // PLACEHOLDER (doc silent): heal restores 25% of Max HP.
    const healed = Math.min(oracle.maxHp - oracle.hp, Math.floor(oracle.maxHp * 0.25));
    oracle.hp += healed;
    log.push({ type: "heal", side: sideIdx, oracleId: oracle.id, moveId: move.id, healed, hp: oracle.hp });
    return;
  }
  const stageMap = {
    "lower foe ATK": [defender, "atk", -1],
    "lower foe DEF": [defender, "def", -1],
    "lower foe Sp ATK": [defender, "spAtk", -1],
    "lower foe Sp DEF": [defender, "spDef", -1],
    "raise own DEF": [oracle, "def", 1],
    "raise own Sp DEF": [oracle, "spDef", 1],
  };
  const hit = stageMap[move.effect];
  if (hit) {
    const [target, stat, delta] = hit;
    target.statStages[stat] = Math.max(-3, Math.min(3, target.statStages[stat] + delta));
    log.push({ type: "stat-stage", side: sideIdx, oracleId: oracle.id, moveId: move.id, targetId: target.id, stat, stage: target.statStages[stat] });
    return;
  }
  log.push({ type: "status", side: sideIdx, oracleId: oracle.id, moveId: move.id, effect: move.effect });
}

// Resolve one acting Oracle's move against the foe's active Oracle.
// Mirrors engine.js takeTurn's resolution order: SP deducted and the
// move counted (hit or miss), accuracy, damage/status, damage-move side
// effects, powerful move-limit recall, KO handling, win detection.
function resolveActingMove(battle, sideIdx, move, rng, log) {
  const oracle = activeOracle(battle, sideIdx);
  if (!oracle || oracle.hp <= 0) return;
  const powerful = isPowerfulSnapshot(oracle);
  if (powerful) {
    oracle.powerfulMovesUsed = (oracle.powerfulMovesUsed || 0) + 1;
    oracle.powerfulIdleTurns = 0;
  }
  oracle.sp = Math.max(0, oracle.sp - move.spCost);
  const foeSide = 1 - sideIdx;
  const defender = activeOracle(battle, foeSide);
  if (!defender) { checkBattleEnd(battle, log); return; }
  if (rng() * 100 >= move.accuracy) {
    log.push({ type: "miss", side: sideIdx, oracleId: oracle.id, moveId: move.id, targetId: defender.id });
  } else if (move.category === "Status" || move.power === 0) {
    applyStatusEffect(battle, sideIdx, oracle, defender, move, log);
  } else {
    const result = battleDamageCalc(oracle, defender, move, rng);
    defender.hp = Math.max(0, defender.hp - result.damage);
    log.push({
      type: "damage", side: sideIdx, oracleId: oracle.id, moveId: move.id, targetId: defender.id,
      damage: result.damage, crit: result.crit, withstood: result.withstood,
      typeMult: result.typeMult, perfectPairing: result.perfectPairing, targetHp: defender.hp,
    });
    if ((move.effect === "lower foe ATK" || move.effect === "lower foe DEF" ||
        move.effect === "lower foe Sp ATK" || move.effect === "lower foe Sp DEF") && defender.hp > 0) {
      const stat = move.effect === "lower foe ATK" ? "atk"
        : move.effect === "lower foe DEF" ? "def"
        : move.effect === "lower foe Sp ATK" ? "spAtk" : "spDef";
      defender.statStages[stat] = Math.max(-3, defender.statStages[stat] - 1);
      log.push({ type: "stat-stage", side: sideIdx, oracleId: oracle.id, moveId: move.id, targetId: defender.id, stat, stage: defender.statStages[stat] });
    }
    // PLACEHOLDER (doc silent): flinch chance is 30%.
    if (move.effect === "flinch chance" && defender.hp > 0 && rng() < 0.3) {
      defender.flinched = true;
      log.push({ type: "flinch", side: sideIdx, oracleId: oracle.id, moveId: move.id, targetId: defender.id });
    }
  }
  // Powerful move-limit recall, right after the move resolves.
  if (powerful && (oracle.powerfulMovesUsed || 0) >= (oracle.move_limit || 2)) {
    recallPowerful(battle, sideIdx, "move-limit", log);
  }
  // KO handling for the defender.
  const foe = activeOracle(battle, foeSide);
  if (foe && foe.hp <= 0) faintActive(battle, foeSide, log);
  // A side-1 move completes the round.
  if (sideIdx === 1) battle.round += 1;
  checkBattleEnd(battle, log);
}

// The bot picks its move: highest-power affordable equipped move
// (first on ties); Nudge when nothing is affordable.
function botChooseMove(oracle) {
  const moves = availableMovesForSnapshot(oracle);
  if (moves.length === 1 && moves[0].id === "nudge") return moves[0];
  let best = null;
  for (const m of moves) {
    if (m.spCost > oracle.sp) continue;
    if (!best || m.power > best.power) best = m;
  }
  return best || NUDGE_MOVE;
}

// Resolve bot turns until it is the player's turn again or the battle
// ends. The bot is side 1.
function resolveBotTurns(battle, rng, log) {
  let guard = 0;
  while (battle.isBot && battle.status === "fighting" && battle.turn === 1 && guard++ < 10) {
    const oracle = activeOracle(battle, 1);
    if (!oracle) break;
    if (oracle.flinched) consumeFlinchedTurn(battle, 1, log);
    else resolveActingMove(battle, 1, botChooseMove(oracle), rng, log);
    if (battle.status === "fighting") battle.turn = 0;
  }
}

// --- Settlement (runs once, when a battle finishes) ---
// EXP (doc §5, bot battles half), wager via awardLucre (loser pays
// winner; clamped to what the loser still holds, so Lucre never goes
// negative), win-streak bonus 100 -> 200 -> 300 (real players only),
// Common Candy at every 10th career PvP win, DGdex battle counts
// (real players only), oracle_battles rows, and a kind "oracle"
// notification for each side.
// NOTE (engine discrepancy, RESOLVED 2026-12-05): the client engine's
// awardExp used to compute the loser's EXP as 3x the LOSER's own party
// levels. The doc (§5) says "3x the foe's level", and the server follows
// the doc. The client engine was fixed to match (winner's party levels,
// snapshotted before any EXP is awarded so the winner's own level-up
// cannot inflate the loser's consolation), and the server snapshots the
// winner's levels the same way. Client and server now agree.
async function settleBattle(db, battle, knownStates) {
  const log = battle.log || (battle.log = []);
  const now = nowMs();
  const winnerSide = battle.winner; // 0 | 1 | null (draw)
  const isDraw = winnerSide == null;
  const isBot = battle.isBot;
  const wager = battle.wager || 0;
  const expMultiplier = isBot ? 0.5 : 1;
  const settlement = {
    winnerSide, draw: isDraw, wager: 0, streakBonus: 0,
    lucreDelta: {}, results: {}, streakAfter: {}, exp: [],
    commonCandyAwarded: false,
  };

  // --- EXP ---
  if (!isDraw) {
    const loserSide = 1 - winnerSide;
    const defeatedFoes = battle.sides[loserSide].oracles.filter((o) => o.hp <= 0);
    // Snapshot the winner's levels BEFORE awarding any EXP: the winner's
    // own level-up must not inflate the loser's consolation (doc §5:
    // "3x the foe's level" — levels as fought). Same snapshot rule as
    // the client engine's awardExp.
    const winnerLevels = battle.sides[winnerSide].oracles.filter((o) => o.fought).map((o) => o.level);
    for (const oracle of battle.sides[winnerSide].oracles.filter((o) => o.fought)) {
      let gain = 0;
      for (const foe of defeatedFoes) gain += 10 * foe.level;
      gain = Math.floor(gain * expMultiplier);
      if (gain > 0) {
        const { levelsGained, events } = applyExpToSnapshot(oracle, gain);
        log.push({ type: "exp", side: winnerSide, oracleId: oracle.id, amount: gain, levelsGained });
        log.push(...events);
        settlement.exp.push({ side: winnerSide, oracleId: oracle.id, amount: gain, levelsGained });
      }
    }
    for (const oracle of battle.sides[loserSide].oracles.filter((o) => o.fought)) {
      let gain = 0;
      for (const lv of winnerLevels) gain += 3 * lv;
      gain = Math.floor(gain * expMultiplier);
      if (gain > 0) {
        const { levelsGained, events } = applyExpToSnapshot(oracle, gain);
        log.push({ type: "exp", side: loserSide, oracleId: oracle.id, amount: gain, levelsGained });
        log.push(...events);
        settlement.exp.push({ side: loserSide, oracleId: oracle.id, amount: gain, levelsGained });
      }
    }
  }

  // --- Persist level / EXP / SP back to oracle_owned. ---
  // HP is NOT persisted: every battle starts at full HP. SP IS
  // persisted (doc §6: SP does not refill between battles on its own).
  for (let s = 0; s < 2; s++) {
    for (const oracle of battle.sides[s].oracles) {
      if (oracle.isBot || !oracle.fought) continue;
      const profileId = battle.sides[s].profile_id;
      const row = await loadOwned(db, profileId, oracle.id);
      if (!row) continue;
      const extra = safeParse(row.stats_json) || {};
      extra.stats = oracle.stats;
      extra.maxHp = oracle.maxHp;
      extra.maxSp = oracle.maxSp;
      extra.sp = oracle.sp;
      extra.knownMoves = oracle.knownMoves;
      extra.equippedMoves = oracle.equippedMoves;
      try {
        await db.prepare(
          "UPDATE oracle_owned SET level = ?, exp = ?, stats_json = ? WHERE id = ? AND profile_id = ?",
        ).bind(oracle.level, oracle.exp, JSON.stringify(extra), oracle.id, profileId).run();
      } catch { /* the battle state is the record; the row keeps old numbers */ }
    }
  }

  // Both sides' states (the caller's comes from the passed-in map).
  const states = knownStates || new Map();
  const sideStates = [];
  for (let s = 0; s < 2; s++) {
    const pid = battle.sides[s].profile_id;
    if (pid == null) { sideStates[s] = null; continue; }
    let st = states.get(pid);
    if (!st) {
      st = await loadStateFor(db, pid);
      states.set(pid, st);
    }
    sideStates[s] = st;
  }

  if (!isBot) {
    const winnerId = !isDraw ? battle.sides[winnerSide].profile_id : null;
    const loserId = !isDraw ? battle.sides[1 - winnerSide].profile_id : null;

    // --- Wager: loser pays winner (exact when the loser still holds
    // it; clamped to their balance so Lucre never goes negative). ---
    let pay = 0;
    if (!isDraw && wager > 0) {
      const loserBal = await lucreBalance(db, loserId);
      pay = Math.max(0, Math.min(wager, loserBal));
      settlement.wager = pay;
      if (pay < wager) log.push({ type: "wager-short", side: 1 - winnerSide, wanted: wager, paid: pay });
      if (pay > 0) {
        await awardLucre(db, winnerId, pay, "oracle_wager_win", `battle-${battle.id}`);
        await awardLucre(db, loserId, -pay, "oracle_wager_loss", `battle-${battle.id}`);
      }
    }

    // --- Win-streak bonus: system-paid, 100 -> 200 -> 300. ---
    let bonus = 0;
    if (!isDraw) {
      const wst = sideStates[winnerSide];
      const newStreak = (Number(wst.winStreak) || 0) + 1;
      wst.winStreak = newStreak;
      bonus = streakBonusFor(newStreak);
      settlement.streakBonus = bonus;
      await awardLucre(db, winnerId, bonus, "oracle_streak", `battle-${battle.id}`);
    }

    // --- Per-side records: totals, streaks, Common Candy, DGdex. ---
    for (let s = 0; s < 2; s++) {
      const pid = battle.sides[s].profile_id;
      const st = sideStates[s];
      const result = isDraw ? "draw" : (s === winnerSide ? "win" : "loss");
      settlement.results[pid] = result;
      if (result === "win") {
        st.totalPvpWins = (Number(st.totalPvpWins) || 0) + 1;
        settlement.lucreDelta[pid] = pay + bonus;
        if (st.totalPvpWins % COMMON_CANDY_MILESTONE === 0) {
          try {
            await db.prepare(
              "INSERT INTO oracle_bag (profile_id, item_id, qty) VALUES (?, ?, 1) ON CONFLICT(profile_id, item_id) DO UPDATE SET qty = qty + 1",
            ).bind(pid, COMMON_CANDY_ITEM_ID).run();
            settlement.commonCandyAwarded = true;
            log.push({ type: "common-candy", side: s, oracleId: null, totalPvpWins: st.totalPvpWins });
          } catch { /* bag table not there yet — the win still counts */ }
        }
      } else if (result === "loss") {
        st.winStreak = 0;
        st.totalPvpLosses = (Number(st.totalPvpLosses) || 0) + 1;
        settlement.lucreDelta[pid] = -pay;
      } else {
        st.winStreak = 0;
        settlement.lucreDelta[pid] = 0;
      }
      settlement.streakAfter[pid] = Number(st.winStreak) || 0;
    }

    // DGdex: real-player battles only — each side registers the
    // opposing species it actually fought (sent out), +1 count each.
    for (let s = 0; s < 2; s++) {
      const pid = battle.sides[s].profile_id;
      const seen = [...new Set(
        battle.sides[1 - s].oracles.filter((o) => o.fought).map((o) => o.species),
      )];
      for (const species of seen) {
        if (!ORACLE_SPECIES.includes(species)) continue;
        try {
          await db.prepare(
            "INSERT OR IGNORE INTO oracle_dex (profile_id, species, seen_at, battles, owned_now, owned_before) VALUES (?, ?, ?, 0, 0, 0)",
          ).bind(pid, species, now).run();
          await db.prepare(
            "UPDATE oracle_dex SET battles = MIN(?, battles + 1) WHERE profile_id = ? AND species = ?",
          ).bind(DEX_BATTLE_CAP, pid, species).run();
        } catch { /* dex table not there yet */ }
      }
    }

    // Durable per-player battle rows.
    for (let s = 0; s < 2; s++) {
      const pid = battle.sides[s].profile_id;
      const rowId = battle.recordIds?.[String(pid)];
      if (!rowId) continue;
      try {
        await db.prepare(
          "UPDATE oracle_battles SET result = ?, lucre_delta = ?, streak_after = ? WHERE id = ?",
        ).bind(settlement.results[pid], settlement.lucreDelta[pid] || 0, settlement.streakAfter[pid] || 0, rowId).run();
      } catch { /* battles table not there yet */ }
    }

    // Notify both sides (kind "oracle").
    for (let s = 0; s < 2; s++) {
      const pid = battle.sides[s].profile_id;
      const otherName = battle.sides[1 - s].username || "Someone";
      const result = settlement.results[pid];
      const delta = settlement.lucreDelta[pid] || 0;
      const text = result === "win"
        ? `You won your Oracle battle vs @${otherName}! +${delta} Lucre.`
        : result === "loss"
          ? `You lost your Oracle battle vs @${otherName}. ${delta} Lucre.`
          : `Your Oracle battle vs @${otherName} ended in a draw.`;
      await createNotification(db, {
        profile_id: pid, actor_profile_id: battle.sides[1 - s].profile_id,
        kind: "oracle", ref_type: "oracle_battle", ref_id: battle.id,
        text, link: "oracle.html#/pvp",
      });
    }
  } else {
    // Bot battle: half EXP already applied above. No Lucre, no streak,
    // no dex, no wager — the single battle row records the result.
    const pid = battle.sides[0].profile_id;
    const st = sideStates[0];
    const result = isDraw ? "draw" : (winnerSide === 0 ? "win" : "loss");
    settlement.results[pid] = result;
    settlement.lucreDelta[pid] = 0;
    settlement.streakAfter[pid] = Number(st.winStreak) || 0;
    const rowId = battle.recordIds?.[String(pid)];
    if (rowId) {
      try {
        await db.prepare(
          "UPDATE oracle_battles SET result = ?, lucre_delta = ?, streak_after = ? WHERE id = ?",
        ).bind(result, 0, settlement.streakAfter[pid], rowId).run();
      } catch { /* battles table not there yet */ }
    }
    const expTotal = settlement.exp.filter((e) => e.side === 0)
      .reduce((n, e) => n + e.amount, 0);
    const text = result === "win"
      ? `You beat the ${battle.botLevel} practice bot! +${expTotal} EXP.`
      : result === "loss"
        ? `The ${battle.botLevel} practice bot beat your Oracles. +${expTotal} EXP for the effort.`
        : `Your practice battle vs the ${battle.botLevel} bot ended in a draw.`;
    await createNotification(db, {
      profile_id: pid, actor_profile_id: null, kind: "oracle",
      ref_type: "oracle_battle", ref_id: battle.id, text, link: "oracle.html#/pvp",
    });
  }

  battle.settlement = settlement;
  battle.updated_at = now;
  await writeBattleStates(db, battle, states);
  return settlement;
}
