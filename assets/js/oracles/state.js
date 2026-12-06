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
    // Mall (doc §12): owned cosmetics + equipped slots (see mall.js).
    // mallFirstVisitSeen is the clean hook for the Phase 4 first-visit
    // walk-in animation — the animation + its "Replay the walk-in" button
    // arrive with that phase, not before.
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
  if (stored) return stored;
  const fresh = createDefaultState();
  adapter.save(fresh);
  return fresh;
}
