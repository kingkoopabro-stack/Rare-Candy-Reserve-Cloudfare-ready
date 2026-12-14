// Breachlings — CREATURE easter egg (pure logic, no DOM). Dec 14, 2026.
// Design: ~/workspace/your_files/breachlings/creature-design-dec13.md —
// a future-release ghost Breachling (codename CREATURE). Nothing about the
// creature itself is in-game yet; this module is ONLY the hidden trigger.
//
// The weirdness this replaces: the header runes spelling CREATURE treated
// ANY single letter click as "open the Sanctuary" — a random letter did
// something, which reads as a bug, not a secret. The intentional trigger
// is pressing the runes IN ORDER: C -> R -> E -> A -> T -> U -> R -> E.
// A wrong letter quietly resets progress (pressing C always restarts the
// sequence at 1, so overlapping attempts still work). Progress also
// expires after CREATURE_EGG_WINDOW_MS so half-typed sequences from an
// hour ago don't combine with fresh clicks. Unlocking sets a permanent
// flag only — it grants no species/item; the reveal is UI's job.
//
// UI HOOKS (art/site agent — runes display lives in site.js initOracleRunes):
//   import { pressCreatureRune, isCreatureEggUnlocked } from './creature-egg.js';
//   On each rune click:  const r = pressCreatureRune(state.creatureEgg, letter);
//                        state.creatureEgg = r.egg; save(state);
//                        if (r.justUnlocked) { /* reveal moment */ }
//                        else if (r.unlocked) { /* already found: normal nav ok */ }
//                        else { /* do NOTHING — no navigation on partial/random clicks */ }
//   r.progress (0-8) may drive a subtle glow so intentional players get
//   feedback; do not show the target word or a counter (it is a secret).

export const CREATURE_EGG_WORD = 'CREATURE';
export const CREATURE_EGG_WINDOW_MS = 30 * 1000; // finish the word within 30s

export function createCreatureEggState() {
  return { progress: 0, unlocked: false, unlockedAtMs: null, lastPressMs: null };
}

// Bring any saved/legacy slice into shape. Returns a NEW object.
export function normalizeCreatureEgg(egg) {
  const base = createCreatureEggState();
  if (!egg || typeof egg !== 'object') return base;
  if (egg.unlocked === true) {
    base.unlocked = true;
    base.progress = CREATURE_EGG_WORD.length;
    if (typeof egg.unlockedAtMs === 'number' && Number.isFinite(egg.unlockedAtMs)) {
      base.unlockedAtMs = egg.unlockedAtMs;
    }
    return base;
  }
  if (typeof egg.progress === 'number' && Number.isFinite(egg.progress)) {
    base.progress = Math.max(0, Math.min(CREATURE_EGG_WORD.length - 1, Math.floor(egg.progress)));
  }
  if (typeof egg.lastPressMs === 'number' && Number.isFinite(egg.lastPressMs)) {
    base.lastPressMs = egg.lastPressMs;
  }
  return base;
}

export function isCreatureEggUnlocked(state) {
  return normalizeCreatureEgg(state?.creatureEgg).unlocked;
}

// Press one rune letter. Pure: input untouched, returns
// { egg, progress, unlocked, justUnlocked }.
// - Correct next letter: progress + 1 (unlocks at the full word).
// - Wrong letter: progress resets to 0 — unless it is 'C', which starts
//   a fresh attempt at progress 1 (so C-C-R-E-A-T-U-R-E still unlocks).
// - Stale progress (older than the window) is discarded before judging.
// - Already unlocked: stays unlocked, justUnlocked stays false.
export function pressCreatureRune(egg, letter, now = Date.now()) {
  const cur = normalizeCreatureEgg(egg);
  if (cur.unlocked) {
    return { egg: cur, progress: cur.progress, unlocked: true, justUnlocked: false };
  }
  let progress = cur.progress;
  if (cur.lastPressMs !== null && now - cur.lastPressMs > CREATURE_EGG_WINDOW_MS) {
    progress = 0;
  }
  const ch = String(letter || '').toUpperCase();
  if (ch.length === 1 && ch === CREATURE_EGG_WORD[progress]) {
    progress += 1;
  } else if (ch === CREATURE_EGG_WORD[0]) {
    progress = 1;
  } else {
    progress = 0;
  }
  const unlocked = progress === CREATURE_EGG_WORD.length;
  const next = {
    progress,
    unlocked,
    unlockedAtMs: unlocked ? now : null,
    lastPressMs: now,
  };
  return { egg: next, progress, unlocked, justUnlocked: unlocked };
}
