// Oracles — per-user state shape + storage adapter interface (no DOM).
// Source: oracles-battle-system-design.md v6 §7-§12 + v7 §8 (Options area).
// Local storage first (key `rcr-oracles-v1`) for local verification.
// D1 API adapter is Phase 2/3 work, behind the SAME interface — pages do not
// change when D1 lands. D1Adapter below is a stub that throws until connected.

import { DEFAULT_OPTIONS } from './options.js';
import { createBag } from './bag.js';
import { createDex } from './dex.js';
import { createMallState } from './mall.js';
import { createTradeState } from './trade.js';
import { createAvatarState } from './avatar.js';
import { createMutationLabState, normalizeMutationLab } from './mutation-lab.js';
import { createCreatureEggState, normalizeCreatureEgg } from './creature-egg.js';
import { ensureGender, expForLevel, LEVEL_CAP } from './engine.js';

export const STORAGE_KEY = 'rcr-oracles-v1';
export const MAX_EGG_SLOTS = 3;
export const MAX_PARTY = 3;

export function createDefaultState() {
  return {
    version: 1,
    // Hatchery: 3 nest spots (doc §8). Eggs are egg objects (see hatchery.js).
    eggs: [],
    // Oracles owned (collection box). Oracle instances (see engine.js).
    oracles: [],
    // Battle party of 3 — array of oracle ids, in send-out order (doc §7).
    party: [],
    // Partner: the companion / profile-helper Oracle (oracle id or null).
    partnerId: null,
    // Bag inventory (see bag.js).
    bag: createBag(),
    // Lucre balance (doc §12).
    lucre: 0,
    // PvP records (doc §10).
    winStreak: 0,
    totalPvpWins: 0,
    totalPvpLosses: 0,
    botWins: 0, // NPC wins — drives NPC scaling (Dec 7, 2026)
    welcomeSeen: false, // newcomer welcome sequence (Dec 7, 2026)
    celebratedLv10: [], // Aeon ids that got the town celebration
    storagePod: { capacity: 3, freeUpgradeUsed: false, upgrades: 0 }, // capture pod: starts 3, 1 free upgrade, then 50 Lucre (Chris, Dec 7)
    gym: { minervaCleared: false }, // Nox gym under the library (Dec 7, 2026)
    // PvP challenges (doc §10): [{ id, format, oracleIds, wager, status, createdAtMs }].
    // Normalized here (Dec 6, 2026 — coordinator fix): createDefaultState
    // never defined it, so a fresh state (reset) crashed renderPvp on
    // state.challenges.filter — it only existed via a module-load
    // normalization in ui.js, which reset() bypassed.
    challenges: [],
    // Mall (doc §12): owned cosmetics + equipped slots (see mall.js).
    // mallFirstVisitSeen is the hook for the first-visit walk-in animation
    // (built Dec 6, 2026 in ui.js — native storyboard, plays on first visit,
    // repeat visits go straight to the frozen-frame menu, replayable).
    mall: createMallState(),
    mallFirstVisitSeen: false,
    // Trade & Sell (doc §12): sale listings + direct swap offers (see trade.js).
    trade: createTradeState(),
    // DGdex progress (see dex.js).
    dex: createDex(),
    // Ranch: drop-offs [{ oracleId, droppedAtMs, partnerOracleId }] + daily budget.
    ranch: {
      dropoffs: [],
      dailyBudgetUsedHours: 0,
      budgetDay: null, // YYYY-MM-DD the budget belongs to; resets daily.
    },
    // Site actions counted toward the next egg hatch (doc §8: 10 actions).
    actionCount: 0,
    // Opt-in helper flag — OFF by default (doc §1). The Oracle helper never
    // runs unless the user turns this on.
    helperOptIn: false,
    // Tutorial tour seen (doc §8).
    tutorialSeen: false,
    // Trainer avatar (Dec 6, 2026): the player's own character — designed
    // in the creator on first Oracle-area entry, before the tour starts.
    // Skippable (a default is given); changeable later from Options.
    avatar: createAvatarState(),
    // Display Oracle id for the profile page (Dec 6, 2026): the Oracle
    // the player chooses to show off on their profile, or null.
    displayOracleId: null,
    // Gym Pins earned in battle (Dec 6, 2026): pin1..pin8, shown in the
    // badge case on My Oracles. No badge system exists yet — empty until
    // pins are earned; the case renders 8 labeled empty slots meanwhile.
    badges: [],
    npcGiftsClaimed: [], // one-time NPC gift ids (Explore, Dec 7 2026) — not farmable
    npcBattles: {}, // overworld NPC challenge record { npcId: { defeated: n } } — rebattle EXP decay + rare-disc claims (Chris, Dec 9 2026)
    story: { introSeen: false, neighborMet: false, professorMet: false, tourDone: false, malawarSeen: false, malawarResolved: false, researchTier: 0, labHintHeard: false, labFound: false, labIntroSeen: false }, // Breachlings story (Dec 7-9, 2026)
    // Mutation Lab (Dec 13, 2026): two Breachlings -> a new baby for
    // 150 Lucre, 7-day cooldown per parent (see mutation-lab.js).
    mutationLab: createMutationLabState(),
    // CREATURE easter egg (Dec 14, 2026): ordered rune sequence only,
    // permanent unlock flag, grants nothing by itself (see creature-egg.js).
    creatureEgg: createCreatureEggState(),
    // Options area (doc v7 §8) — saved per user, apply immediately, no restart.
    options: { ...DEFAULT_OPTIONS },
  };
}

// --- Storage adapter interface ---
// Every adapter implements: load() -> state|null, save(state) -> void,
// clear() -> void. Callers only use this interface, never localStorage directly.
export const LocalStorageAdapter = {
  load() {
    if (typeof localStorage === 'undefined') {
      throw new Error('localStorage is not available in this environment');
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  },
  save(state) {
    if (typeof localStorage === 'undefined') {
      throw new Error('localStorage is not available in this environment');
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  },
  clear() {
    if (typeof localStorage === 'undefined') {
      throw new Error('localStorage is not available in this environment');
    }
    localStorage.removeItem(STORAGE_KEY);
  },
};

// D1-backed adapter — Phase 2/3 work. Same interface; throws until connected
// so nothing silently pretends the server is saving state.
export const D1Adapter = {
  load() {
    throw new Error('D1Adapter: not connected locally — D1 API lands in Phase 2/3');
  },
  save() {
    throw new Error('D1Adapter: not connected locally — D1 API lands in Phase 2/3');
  },
  clear() {
    throw new Error('D1Adapter: not connected locally — D1 API lands in Phase 2/3');
  },
};

// Load-or-create: returns stored state, or a fresh default when none exists.
export function loadOrCreate(adapter) {
  const stored = adapter.load();
  if (stored) {
    // Normalize owned Oracles hatched before gender existed (Dec 6, 2026):
    // ensureGender() assigns a stable gender from the Oracle's id, once —
    // Oracles that already have one are left untouched.
    for (const oracle of stored.oracles || []) {
      ensureGender(oracle);
      // EXP curve migration (Chris, Dec 9): old saves used total = L^3;
      // remap progress fraction onto the medium-slow curve, level kept.
      const lv = Math.max(1, Math.min(LEVEL_CAP, oracle.level || 1));
      const lo = expForLevel(lv), hi = lv >= LEVEL_CAP ? lo : expForLevel(lv + 1);
      if (typeof oracle.exp !== 'number' || oracle.exp < lo || (hi > lo && oracle.exp >= hi)) {
        const oldLo = lv ** 3, oldHi = (lv + 1) ** 3;
        const frac = Math.max(0, Math.min(0.99, ((oracle.exp || oldLo) - oldLo) / Math.max(1, oldHi - oldLo)));
        oracle.exp = hi > lo ? Math.floor(lo + frac * (hi - lo)) : lo;
      }
    }
    // Normalize the avatar for saves from before it existed (Dec 6, 2026):
    // a fresh default the player can change later from Options.
    if (!stored.avatar) stored.avatar = createAvatarState();
    if (!('displayOracleId' in stored)) stored.displayOracleId = null;
    if (!Array.isArray(stored.challenges)) stored.challenges = [];
    if (!Array.isArray(stored.badges)) stored.badges = [];
    if (!Array.isArray(stored.npcGiftsClaimed)) stored.npcGiftsClaimed = [];
    if (!stored.npcBattles || typeof stored.npcBattles !== 'object') stored.npcBattles = {};
    if (!stored.story || typeof stored.story !== 'object') stored.story = {};
    stored.story = { introSeen: false, neighborMet: false, professorMet: false, tourDone: false, malawarSeen: false, malawarResolved: false, researchTier: 0, labHintHeard: false, labFound: false, labIntroSeen: false, ...stored.story };
    // Mutation Lab slice for saves from before it existed (Dec 13, 2026).
    stored.mutationLab = normalizeMutationLab(stored.mutationLab);
    // CREATURE easter-egg slice for saves from before it existed (Dec 14).
    stored.creatureEgg = normalizeCreatureEgg(stored.creatureEgg);
    return stored;
  }
  const fresh = createDefaultState();
  adapter.save(fresh);
  return fresh;
}
