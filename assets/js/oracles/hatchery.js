// Oracles — Hatchery / egg logic (pure, no DOM).
// Source: oracles-battle-system-design.md v6 §8.
// Egg hatches after ANY 10 site actions. 3 nest spots. Rocking speeds up
// as hatching nears. Shiny roll 1/1024 at hatching (decided v9, doc §15). What hatches: random type
// weighted (Apollo/Trivia ~2% each), random attitude, random 1 of 3 palettes.

import { SPECIES, getSpecies } from './data/species.js';
import { ATTITUDES } from './data/attitudes.js';

export const ACTIONS_TO_HATCH = 10;
export const SHINY_RATE = 1024; // 1 in 1024 (decided v9, doc §15 decision 1 — was 1/512 recommended)
export const RARE_TYPE_RATE = 0.02; // Apollo / Trivia ~2% each from eggs (doc §8)

export const EGG_COLORS = ['speckled cream', 'moss green', 'sky blue', 'ember orange', 'lavender', 'charcoal'];
export const EGG_SIZES = ['small', 'medium', 'large'];
export const EGG_SHAPES = ['round', 'oval', 'tall'];
export const EGG_LOOKS = ['smooth', 'crackled', 'glossy', 'matte'];
// Shell features are hints at what is inside (doc §8).
export const EGG_SHELL_FEATURES = ['gold flecks', 'faint stripes', 'tiny sparkles', 'mossy patch', 'warm glow', 'cool shimmer', 'none'];

function pick(list, rng) {
  return list[Math.floor(rng() * list.length)];
}

export function createEgg(rng = Math.random) {
  return {
    id: `egg-${Math.floor(rng() * 1e9).toString(36)}`,
    color: pick(EGG_COLORS, rng),
    size: pick(EGG_SIZES, rng),
    shape: pick(EGG_SHAPES, rng),
    look: pick(EGG_LOOKS, rng),
    shellFeature: pick(EGG_SHELL_FEATURES, rng),
    actionsDone: 0,
    createdAt: Date.now(),
  };
}

// Progress toward hatching. actionsDone counts ANY site actions (doc §8).
export function hatchProgress(actionsDone) {
  const done = Math.max(0, actionsDone);
  return {
    actionsDone: done,
    needed: ACTIONS_TO_HATCH,
    remaining: Math.max(0, ACTIONS_TO_HATCH - done),
    ready: done >= ACTIONS_TO_HATCH,
    progress: Math.min(1, done / ACTIONS_TO_HATCH),
  };
}

// Rocking speed from progress 0-10: slow at first, faster as hatching nears.
// Returns rocks per second (0.5 at 0 actions -> 3.0 at 10 actions).
export function rockingSpeed(actionsDone) {
  const progress = hatchProgress(actionsDone).progress;
  return 0.5 + progress * 2.5;
}

// 1/1024 shiny roll. rng injectable for tests.
export function rollShiny(rng = Math.random) {
  return Math.floor(rng() * SHINY_RATE) === 0;
}

// Weighted random type: Apollo/Trivia ~2% each, the other 8 share the rest.
export function rollHatchType(rng = Math.random) {
  const roll = rng();
  if (roll < RARE_TYPE_RATE) return 'Apollo';
  if (roll < RARE_TYPE_RATE * 2) return 'Trivia';
  const common = SPECIES.filter((s) => s.type !== 'Apollo' && s.type !== 'Trivia');
  return pick(common, rng).type;
}

// Hatch an egg into an Oracle (plain data — the caller stores it via state.js).
// Returns { speciesId, type, attitude, palette, isShiny, hatchedAt }.
export function hatchEgg(egg, rng = Math.random) {
  const type = rollHatchType(rng);
  const species = SPECIES.filter((s) => s.type === type);
  const chosen = pick(species, rng);
  return {
    speciesId: chosen.id,
    type,
    attitude: pick(ATTITUDES, rng).name,
    palette: pick(chosen.palettes, rng),
    isShiny: rollShiny(rng),
    hatchedAt: Date.now(),
    eggId: egg?.id || null,
  };
}

export { getSpecies };
