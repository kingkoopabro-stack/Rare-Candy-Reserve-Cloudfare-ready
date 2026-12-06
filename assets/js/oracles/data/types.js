// Oracles — 10-type effectiveness chart (pure data + helpers, no DOM).
// Source: oracles-battle-system-design.md v8 §3. Exact chart, verbatim.
// ● = strong (x1.5) · ○ = weak (x0.5) · — = neutral (x1.0).
// STAB (same-type attack bonus): x1.25.
// Perfect opposite (v8 §3/§6): one per type — the single type it is most
// perfectly matched against. A move hitting its perfect opposite gets
// +10% crit chance and x2.0 crit damage (see engine.js damageCalc).
// Spellings kept as Chris wrote them: "Jupitar" (not Jupiter), Bellona = steel.

export const TYPES = [
  'Terra', 'Neptune', 'Jupitar', 'Trivia', 'Vulcan',
  'Aether', 'Apollo', 'Minerva', 'Bellona', 'Nox',
];

export const STRONG_MULTIPLIER = 1.5;
export const WEAK_MULTIPLIER = 0.5;
export const NEUTRAL_MULTIPLIER = 1.0;
export const STAB_MULTIPLIER = 1.25;

// Attacker row -> set of defender types it is STRONG against (●).
const STRONG_AGAINST = {
  Terra: ['Jupitar', 'Vulcan'],
  Neptune: ['Terra', 'Vulcan'],
  Jupitar: ['Neptune', 'Bellona'],
  Trivia: ['Apollo', 'Minerva'],
  Vulcan: ['Terra', 'Bellona'],
  Aether: ['Nox'],
  Apollo: ['Trivia', 'Nox'],
  Minerva: ['Neptune', 'Aether'],
  Bellona: ['Jupitar'],
  Nox: ['Aether', 'Minerva'],
};

// Attacker row -> set of defender types it is WEAK against (○).
const WEAK_AGAINST = {
  Terra: ['Neptune'],
  Neptune: ['Jupitar'],
  Jupitar: ['Terra'],
  Trivia: [],
  Vulcan: ['Neptune'],
  Aether: [],
  Apollo: [],
  Minerva: [],
  Bellona: ['Vulcan'],
  Nox: [],
};

// 'Neutral' moves (e.g. Nudge) have no type advantage either way.
export function effectiveness(attackType, defendType) {
  if (!attackType || attackType === 'Neutral' || !defendType) return NEUTRAL_MULTIPLIER;
  if (STRONG_AGAINST[attackType]?.includes(defendType)) return STRONG_MULTIPLIER;
  if (WEAK_AGAINST[attackType]?.includes(defendType)) return WEAK_MULTIPLIER;
  return NEUTRAL_MULTIPLIER;
}

export function isStrongAgainst(attackType, defendType) {
  return effectiveness(attackType, defendType) === STRONG_MULTIPLIER;
}

// Types that are strong AGAINST this type (the ●s in its column) — its weaknesses.
export function weaknessesOf(type) {
  return TYPES.filter((t) => STRONG_AGAINST[t]?.includes(type));
}

// Types this type is strong against (the ●s in its row).
export function strengthsOf(type) {
  return [...(STRONG_AGAINST[type] || [])];
}

export function stabMultiplier(moveType, oracleType) {
  if (!moveType || moveType === 'Neutral') return 1;
  return moveType === oracleType ? STAB_MULTIPLIER : 1;
}

// Perfect opposite — one per type (doc v8 §3). Always a type the sign is
// already strong against (a ● in its row); the most perfect of its strengths.
// Trivia <-> Apollo are each other's perfect opposite; Vulcan is the perfect
// prey of two signs (Terra and Neptune) — no other type is prey of more than one.
export const PERFECT_OPPOSITE = {
  Terra: 'Vulcan', // Earth smothers fire.
  Neptune: 'Vulcan', // Water douses fire.
  Jupitar: 'Neptune', // Lightning rides water.
  Trivia: 'Apollo', // The moon eclipses the sun.
  Vulcan: 'Bellona', // Fire melts steel.
  Aether: 'Nox', // Light banishes dark.
  Apollo: 'Trivia', // The sun eclipses the moon.
  Minerva: 'Aether', // The mind sees through light.
  Bellona: 'Jupitar', // Steel channels the lightning — the blade catches the bolt.
  Nox: 'Minerva', // Dark clouds the mind.
};

// The type this move type crits hardest (its perfect opposite), or null.
export function perfectOppositeOf(moveType) {
  if (!moveType || moveType === 'Neutral') return null;
  return PERFECT_OPPOSITE[moveType] || null;
}

// True when a move of `moveType` hits a defender of `defendType` that is
// the move type's perfect opposite (doc v8 §6). This is about the MOVE's
// type vs the defender's type, not the attacker's own sign.
export function isPerfectOpposite(moveType, defendType) {
  return !!moveType && moveType !== 'Neutral' && PERFECT_OPPOSITE[moveType] === defendType;
}
