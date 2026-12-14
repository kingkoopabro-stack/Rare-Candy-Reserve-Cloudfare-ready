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
export const IMMUNE_MULTIPLIER = 0; // Dec 14 fix-all: immunity tier (see below)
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

// Immunity (Dec 14, 2026 fix-all): the v8 chart itself has NO type-vs-type
// immunities — every pairing is strong / weak / neutral, and that chart is
// Chris's design verbatim, so no immunity pairing is invented here.
// Immunity is a SPECIES TRAIT instead, mirroring the existing weakTo trait
// (Malawar): a species may list `immuneTo: ['SomeType']` and moves of that
// type deal 0 to it. No current species uses it; it exists so a future
// Breachling (e.g. the CREATURE/Glitch design) can opt in via data only.
// Trait precedence in matchupInfo(): immuneTo beats weakTo beats chart.
const IMMUNE_AGAINST = Object.fromEntries(TYPES.map((t) => [t, []]));

// 'Neutral' moves (e.g. Nudge) have no type advantage either way.
export function effectiveness(attackType, defendType) {
  if (!attackType || attackType === 'Neutral' || !defendType) return NEUTRAL_MULTIPLIER;
  if (IMMUNE_AGAINST[attackType]?.includes(defendType)) return IMMUNE_MULTIPLIER;
  if (STRONG_AGAINST[attackType]?.includes(defendType)) return STRONG_MULTIPLIER;
  if (WEAK_AGAINST[attackType]?.includes(defendType)) return WEAK_MULTIPLIER;
  return NEUTRAL_MULTIPLIER;
}

// --- Effectiveness labels for UI (Dec 14, 2026) ---
// UI should render these instead of hard-coding `typeMult === 1.5` checks,
// so the immune tier and any future multiplier never silently lose their
// battle text. Labels are stable machine strings; TEXT is player copy.
export const EFFECTIVENESS_TEXT = {
  'super-effective': "It's super effective!",
  'not-very-effective': "It's not very effective…",
  immune: 'No effect — immune!',
  neutral: '',
};
export function effectivenessLabel(multiplier) {
  if (multiplier === IMMUNE_MULTIPLIER) return 'immune';
  if (multiplier > NEUTRAL_MULTIPLIER) return 'super-effective';
  if (multiplier < NEUTRAL_MULTIPLIER) return 'not-very-effective';
  return 'neutral';
}
export function effectivenessText(multiplier) {
  return EFFECTIVENESS_TEXT[effectivenessLabel(multiplier)];
}

// Full matchup for one move type vs one defender. `defender` is the Oracle
// instance (or species-like object) so species traits apply: immuneTo
// (x0) wins over weakTo (raises to at least x1.5), which wins over chart.
// Returns { multiplier, label, text, immune, trait } where trait is
// 'immuneTo' | 'weakTo' | null — which rule decided it, for UI/debug.
export function matchupInfo(attackType, defender) {
  const defendType = typeof defender === 'string' ? defender : defender?.type;
  let multiplier = effectiveness(attackType, defendType);
  let trait = null;
  if (attackType && attackType !== 'Neutral' && defender && typeof defender === 'object') {
    if (defender.immuneTo?.includes(attackType)) {
      multiplier = IMMUNE_MULTIPLIER;
      trait = 'immuneTo';
    } else if (defender.weakTo?.includes(attackType) && multiplier < STRONG_MULTIPLIER) {
      multiplier = STRONG_MULTIPLIER;
      trait = 'weakTo';
    }
  }
  const label = effectivenessLabel(multiplier);
  return { multiplier, label, text: EFFECTIVENESS_TEXT[label], immune: label === 'immune', trait };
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

// Types whose moves this type resists (the ○s in their rows) — x0.5 taken.
export function resistancesOf(type) {
  return TYPES.filter((t) => WEAK_AGAINST[t]?.includes(type));
}

// Types this type is immune to by chart alone. Always [] in the v8 chart;
// species-trait immunity lives on the species (immuneTo), not here.
export function immunitiesOf(type) {
  return TYPES.filter((t) => IMMUNE_AGAINST[t]?.includes(type));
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
