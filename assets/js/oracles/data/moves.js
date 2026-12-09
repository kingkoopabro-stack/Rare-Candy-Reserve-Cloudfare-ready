// Oracles — move system (pure data, no DOM).
// Source: oracles-battle-system-design.md v6 §6.
// Move fields, the 13 effect tags, the blank 6-move table structure, and
// PLACEHOLDER 6-move lists per TYPE (1 species per type at launch, so
// per-type = per-species). Chris + Priscilla replace the placeholder lists
// with their own — the blank structure below is the menu they fill in.
// Rules kept from the doc: power 0-90, accuracy 85-100, level learned
// 1/1/3/5/7/10 — a new move every couple levels (Chris, Dec 9, 2026), SP cost 1 (2 for power 60+), animation keys lunge/spin/burst/glow/flash.

export const EFFECT_TAGS = [
  'none',
  'heal',
  'lower foe ATK',
  'lower foe DEF',
  'lower foe Sp ATK',
  'lower foe Sp DEF',
  'raise own DEF',
  'raise own Sp DEF',
  'priority',
  'flinch chance',
  'confuse',
  'paralyze',
  'poison',
  'sleep', // Dec 7, 2026 — Minerva's Nox combo (Chris)
  'lag', // Dec 7, 2026 — install-family status variant: packet lag (Chris)
  'corruption', // Dec 7, 2026 — Malawar mind damage (Chris)
];

export const ANIMATION_KEYS = ['lunge', 'spin', 'burst', 'glow', 'flash'];
export const MOVE_CATEGORIES = ['Physical', 'Special', 'Status'];

// The blank menu, copy-per-species, from doc §6. Levels are fixed by the doc.
export const BLANK_MOVE_TABLE = [
  { slot: 1, name: '', type: '', category: '', power: null, accuracy: null, effect: 'none', levelLearned: 1, spCost: 1, animation: '' },
  { slot: 2, name: '', type: '', category: '', power: null, accuracy: null, effect: 'none', levelLearned: 1, spCost: 1, animation: '' },
  { slot: 3, name: '', type: '', category: '', power: null, accuracy: null, effect: 'none', levelLearned: 3, spCost: 1, animation: '' },
  { slot: 4, name: '', type: '', category: '', power: null, accuracy: null, effect: 'none', levelLearned: 5, spCost: 1, animation: '' },
  { slot: 5, name: '', type: '', category: '', power: null, accuracy: null, effect: 'none', levelLearned: 7, spCost: 1, animation: '' },
  { slot: 6, name: '', type: '', category: '', power: null, accuracy: null, effect: 'none', levelLearned: 10, spCost: 1, animation: '' },
];

// Free fallback move when ALL equipped moves are out of SP (doc §6).
export const NUDGE = {
  id: 'nudge',
  name: 'Nudge',
  type: 'Neutral',
  category: 'Physical',
  power: 20,
  accuracy: 100,
  effect: 'none',
  levelLearned: 1,
  spCost: 0,
  animation: 'lunge',
};

// PLACEHOLDER move lists — one per type (= one per launch species).
// Chris + Priscilla replace these. Every value stays inside the doc's ranges.
export const PLACEHOLDER_MOVES_BY_TYPE = {
  Terra: [
    { id: 'terra-pebble-toss', name: 'Pebble Toss', type: 'Terra', category: 'Physical', power: 35, accuracy: 95, effect: 'none', levelLearned: 1, spCost: 1, animation: 'lunge' },
    { id: 'terra-mud-slap', name: 'Mud Slap', type: 'Terra', category: 'Status', power: 0, accuracy: 90, effect: 'poison', levelLearned: 1, spCost: 1, animation: 'burst' },
    { id: 'terra-stone-guard', name: 'Stone Guard', type: 'Terra', category: 'Status', power: 0, accuracy: 100, effect: 'raise own DEF', levelLearned: 3, spCost: 1, animation: 'glow' },
    { id: 'terra-rock-slide', name: 'Rock Slide', type: 'Terra', category: 'Physical', power: 55, accuracy: 90, effect: 'flinch chance', levelLearned: 5, spCost: 1, animation: 'burst' },
    { id: 'terra-quake-stomp', name: 'Quake Stomp', type: 'Terra', category: 'Physical', power: 65, accuracy: 90, effect: 'none', levelLearned: 7, spCost: 2, animation: 'spin' },
    { id: 'terra-boulder-crash', name: 'Boulder Crash', type: 'Terra', category: 'Physical', power: 80, accuracy: 85, effect: 'none', levelLearned: 10, spCost: 2, animation: 'burst' },
  ],
  Neptune: [
    { id: 'neptune-bubble-pop', name: 'Bubble Pop', type: 'Neptune', category: 'Special', power: 35, accuracy: 95, effect: 'none', levelLearned: 1, spCost: 1, animation: 'burst' },
    { id: 'neptune-splash', name: 'Splash', type: 'Neptune', category: 'Special', power: 40, accuracy: 95, effect: 'none', levelLearned: 1, spCost: 1, animation: 'lunge' },
    { id: 'neptune-soothe', name: 'Soothe', type: 'Neptune', category: 'Status', power: 0, accuracy: 100, effect: 'heal', levelLearned: 3, spCost: 1, animation: 'glow' },
    { id: 'neptune-tide-pull', name: 'Tide Pull', type: 'Neptune', category: 'Special', power: 50, accuracy: 95, effect: 'lower foe Sp DEF', levelLearned: 5, spCost: 1, animation: 'spin' },
    { id: 'neptune-rain-burst', name: 'Rain Burst', type: 'Neptune', category: 'Special', power: 65, accuracy: 90, effect: 'none', levelLearned: 7, spCost: 2, animation: 'burst' },
    { id: 'neptune-tidal-wave', name: 'Tidal Wave', type: 'Neptune', category: 'Special', power: 85, accuracy: 85, effect: 'none', levelLearned: 10, spCost: 2, animation: 'flash' },
  ],
  Jupitar: [
    { id: 'jupitar-static-zap', name: 'Static Zap', type: 'Jupitar', category: 'Special', power: 35, accuracy: 95, effect: 'none', levelLearned: 1, spCost: 1, animation: 'flash' },
    { id: 'jupitar-quick-jolt', name: 'Quick Jolt', type: 'Jupitar', category: 'Special', power: 30, accuracy: 100, effect: 'priority', levelLearned: 1, spCost: 1, animation: 'flash' },
    { id: 'jupitar-spark-dust', name: 'Spark Dust', type: 'Jupitar', category: 'Status', power: 0, accuracy: 90, effect: 'paralyze', levelLearned: 3, spCost: 1, animation: 'glow' },
    { id: 'jupitar-bolt-strike', name: 'Bolt Strike', type: 'Jupitar', category: 'Special', power: 55, accuracy: 90, effect: 'flinch chance', levelLearned: 5, spCost: 1, animation: 'flash' },
    { id: 'jupitar-storm-surge', name: 'Storm Surge', type: 'Jupitar', category: 'Special', power: 65, accuracy: 90, effect: 'none', levelLearned: 7, spCost: 2, animation: 'burst' },
    { id: 'jupitar-thunder-crash', name: 'Thunder Crash', type: 'Jupitar', category: 'Special', power: 85, accuracy: 85, effect: 'none', levelLearned: 10, spCost: 2, animation: 'flash' },
  ],
  Trivia: [
    { id: 'trivia-moon-glint', name: 'Moon Glint', type: 'Trivia', category: 'Special', power: 35, accuracy: 95, effect: 'none', levelLearned: 1, spCost: 1, animation: 'glow' },
    { id: 'trivia-dream-drift', name: 'Dream Drift', type: 'Trivia', category: 'Status', power: 0, accuracy: 90, effect: 'confuse', levelLearned: 1, spCost: 1, animation: 'spin' },
    { id: 'trivia-lullaby', name: 'Lullaby', type: 'Trivia', category: 'Status', power: 0, accuracy: 100, effect: 'heal', levelLearned: 3, spCost: 1, animation: 'glow' },
    { id: 'trivia-crescent-cut', name: 'Crescent Cut', type: 'Trivia', category: 'Physical', power: 55, accuracy: 95, effect: 'none', levelLearned: 5, spCost: 1, animation: 'lunge' },
    { id: 'trivia-moonbeam', name: 'Moonbeam', type: 'Trivia', category: 'Special', power: 65, accuracy: 90, effect: 'none', levelLearned: 7, spCost: 2, animation: 'flash' },
    { id: 'trivia-eclipse', name: 'Eclipse', type: 'Trivia', category: 'Special', power: 85, accuracy: 85, effect: 'none', levelLearned: 10, spCost: 2, animation: 'flash' },
  ],
  Vulcan: [
    { id: 'vulcan-ember-nip', name: 'Ember Nip', type: 'Vulcan', category: 'Physical', power: 35, accuracy: 95, effect: 'none', levelLearned: 1, spCost: 1, animation: 'lunge' },
    { id: 'vulcan-warm-glow', name: 'Warm Glow', type: 'Vulcan', category: 'Status', power: 0, accuracy: 100, effect: 'raise own Sp DEF', levelLearned: 1, spCost: 1, animation: 'glow' },
    { id: 'vulcan-cinder-puff', name: 'Cinder Puff', type: 'Vulcan', category: 'Special', power: 40, accuracy: 90, effect: 'lower foe DEF', levelLearned: 3, spCost: 1, animation: 'burst' },
    { id: 'vulcan-flame-burst', name: 'Flame Burst', type: 'Vulcan', category: 'Special', power: 55, accuracy: 90, effect: 'none', levelLearned: 5, spCost: 1, animation: 'burst' },
    { id: 'vulcan-fire-spin', name: 'Fire Spin', type: 'Vulcan', category: 'Special', power: 65, accuracy: 90, effect: 'flinch chance', levelLearned: 7, spCost: 2, animation: 'spin' },
    { id: 'vulcan-inferno', name: 'Inferno', type: 'Vulcan', category: 'Special', power: 85, accuracy: 85, effect: 'none', levelLearned: 10, spCost: 2, animation: 'burst' },
  ],
  Aether: [
    { id: 'aether-light-tap', name: 'Light Tap', type: 'Aether', category: 'Physical', power: 35, accuracy: 95, effect: 'none', levelLearned: 1, spCost: 1, animation: 'lunge' },
    { id: 'aether-glow-up', name: 'Glow Up', type: 'Aether', category: 'Status', power: 0, accuracy: 100, effect: 'raise own DEF', levelLearned: 1, spCost: 1, animation: 'glow' },
    { id: 'aether-ray-beam', name: 'Ray Beam', type: 'Aether', category: 'Status', power: 0, accuracy: 95, effect: 'paralyze', levelLearned: 3, spCost: 1, animation: 'flash' },
    { id: 'aether-pure-light', name: 'Pure Light', type: 'Aether', category: 'Special', power: 55, accuracy: 90, effect: 'lower foe Sp DEF', levelLearned: 5, spCost: 1, animation: 'flash' },
    { id: 'aether-radiance', name: 'Radiance', type: 'Aether', category: 'Special', power: 65, accuracy: 90, effect: 'none', levelLearned: 7, spCost: 2, animation: 'flash' },
    { id: 'aether-holy-flare', name: 'Holy Flare', type: 'Aether', category: 'Special', power: 85, accuracy: 85, effect: 'none', levelLearned: 10, spCost: 2, animation: 'flash' },
  ],
  Apollo: [
    { id: 'apollo-sun-peck', name: 'Sun Peck', type: 'Apollo', category: 'Physical', power: 35, accuracy: 95, effect: 'none', levelLearned: 1, spCost: 1, animation: 'lunge' },
    { id: 'apollo-dawn-ray', name: 'Dawn Ray', type: 'Apollo', category: 'Special', power: 40, accuracy: 95, effect: 'none', levelLearned: 1, spCost: 1, animation: 'flash' },
    { id: 'apollo-warm-bask', name: 'Warm Bask', type: 'Apollo', category: 'Status', power: 0, accuracy: 100, effect: 'heal', levelLearned: 3, spCost: 1, animation: 'glow' },
    { id: 'apollo-solar-flare', name: 'Solar Flare', type: 'Apollo', category: 'Special', power: 60, accuracy: 90, effect: 'none', levelLearned: 5, spCost: 2, animation: 'flash' },
    { id: 'apollo-sunburst', name: 'Sunburst', type: 'Apollo', category: 'Special', power: 70, accuracy: 90, effect: 'flinch chance', levelLearned: 7, spCost: 2, animation: 'burst' },
    { id: 'apollo-noon-blaze', name: 'Noon Blaze', type: 'Apollo', category: 'Special', power: 90, accuracy: 85, effect: 'none', levelLearned: 10, spCost: 2, animation: 'flash' },
  ],
  Minerva: [
    { id: 'minerva-mind-prod', name: 'Mind Prod', type: 'Minerva', category: 'Special', power: 35, accuracy: 95, effect: 'none', levelLearned: 1, spCost: 1, animation: 'glow' },
    { id: 'minerva-riddle', name: 'Riddle', type: 'Minerva', category: 'Status', power: 0, accuracy: 90, effect: 'confuse', levelLearned: 1, spCost: 1, animation: 'glow' },
    { id: 'minerva-owl-hoot', name: 'Owl Hoot', type: 'Minerva', category: 'Special', power: 40, accuracy: 95, effect: 'lower foe DEF', levelLearned: 3, spCost: 1, animation: 'spin' },
    { id: 'minerva-psy-wave', name: 'Psy Wave', type: 'Minerva', category: 'Special', power: 55, accuracy: 90, effect: 'none', levelLearned: 5, spCost: 1, animation: 'flash' },
    { id: 'minerva-mind-maze', name: 'Mind Maze', type: 'Minerva', category: 'Special', power: 65, accuracy: 90, effect: 'lower foe Sp DEF', levelLearned: 7, spCost: 2, animation: 'spin' },
    { id: 'minerva-grand-plan', name: 'Grand Plan', type: 'Minerva', category: 'Special', power: 85, accuracy: 85, effect: 'none', levelLearned: 10, spCost: 2, animation: 'flash' },
  ],
  Bellona: [
    { id: 'bellona-iron-paw', name: 'Iron Paw', type: 'Bellona', category: 'Physical', power: 35, accuracy: 95, effect: 'none', levelLearned: 1, spCost: 1, animation: 'lunge' },
    { id: 'bellona-plate-up', name: 'Plate Up', type: 'Bellona', category: 'Status', power: 0, accuracy: 100, effect: 'raise own DEF', levelLearned: 1, spCost: 1, animation: 'glow' },
    { id: 'bellona-clang', name: 'Clang', type: 'Bellona', category: 'Physical', power: 40, accuracy: 90, effect: 'flinch chance', levelLearned: 3, spCost: 1, animation: 'burst' },
    { id: 'bellona-shield-bash', name: 'Shield Bash', type: 'Bellona', category: 'Physical', power: 55, accuracy: 90, effect: 'lower foe ATK', levelLearned: 5, spCost: 1, animation: 'lunge' },
    { id: 'bellona-steel-rush', name: 'Steel Rush', type: 'Bellona', category: 'Physical', power: 65, accuracy: 90, effect: 'priority', levelLearned: 7, spCost: 2, animation: 'spin' },
    { id: 'bellona-grand-slam', name: 'Grand Slam', type: 'Bellona', category: 'Physical', power: 85, accuracy: 85, effect: 'none', levelLearned: 10, spCost: 2, animation: 'burst' },
  ],
  Nox: [
    { id: 'nox-shadow-poke', name: 'Shadow Poke', type: 'Nox', category: 'Physical', power: 35, accuracy: 95, effect: 'none', levelLearned: 1, spCost: 1, animation: 'lunge' },
    { id: 'nox-whisper', name: 'Whisper', type: 'Nox', category: 'Status', power: 0, accuracy: 90, effect: 'lower foe Sp ATK', levelLearned: 1, spCost: 1, animation: 'glow' },
    { id: 'nox-night-nip', name: 'Night Nip', type: 'Nox', category: 'Status', power: 0, accuracy: 85, effect: 'sleep', levelLearned: 3, spCost: 1, animation: 'spin' },
    { id: 'nox-dark-swirl', name: 'Dark Swirl', type: 'Nox', category: 'Special', power: 55, accuracy: 90, effect: 'lower foe Sp DEF', levelLearned: 5, spCost: 1, animation: 'burst' },
    { id: 'nox-shadow-claw', name: 'Shadow Claw', type: 'Nox', category: 'Physical', power: 65, accuracy: 90, effect: 'flinch chance', levelLearned: 7, spCost: 2, animation: 'lunge' },
    { id: 'nox-abyss', name: 'Abyss', type: 'Nox', category: 'Special', power: 85, accuracy: 85, effect: 'none', levelLearned: 10, spCost: 2, animation: 'flash' },
  ],
};

// Species id -> its 6-move list. 1 species per type at launch, so this is a
// per-type lookup keyed by species id. (When a 2nd species per type lands,
// give it its own list here.)
// Malawar's own kit (Chris, Dec 7): Corruption = mind damage scaled to
// the target; Packet Lag = install-family status (skip chance + SPD drop).
export const MALAWAR_MOVES = [
  { id: 'malawar-corruption', name: 'Corruption', type: 'Nox', category: 'Special', power: 20, accuracy: 95, effect: 'corruption', levelLearned: 1, spCost: 1, animation: 'burst' },
  { id: 'malawar-packet-lag', name: 'Packet Lag', type: 'Nox', category: 'Status', power: 0, accuracy: 90, effect: 'lag', levelLearned: 1, spCost: 1, animation: 'glow' },
  { id: 'malawar-popup-bite', name: 'Popup Bite', type: 'Nox', category: 'Physical', power: 35, accuracy: 95, effect: 'none', levelLearned: 3, spCost: 1, animation: 'lunge' },
  { id: 'malawar-data-drain', name: 'Data Drain', type: 'Nox', category: 'Special', power: 50, accuracy: 90, effect: 'lower foe Sp DEF', levelLearned: 5, spCost: 1, animation: 'spin' },
  { id: 'malawar-trojan-grin', name: 'Trojan Grin', type: 'Nox', category: 'Status', power: 0, accuracy: 90, effect: 'confuse', levelLearned: 7, spCost: 2, animation: 'flash' },
  { id: 'malawar-system-crash', name: 'System Crash', type: 'Nox', category: 'Special', power: 80, accuracy: 85, effect: 'none', levelLearned: 10, spCost: 2, animation: 'flash' },
];

export const MOVES_BY_SPECIES = {
  boulderbit: PLACEHOLDER_MOVES_BY_TYPE.Terra,
  bloopfin: PLACEHOLDER_MOVES_BY_TYPE.Neptune,
  sparkit: PLACEHOLDER_MOVES_BY_TYPE.Jupitar,
  lunamoth: PLACEHOLDER_MOVES_BY_TYPE.Trivia,
  cindercub: PLACEHOLDER_MOVES_BY_TYPE.Vulcan,
  lumenpup: PLACEHOLDER_MOVES_BY_TYPE.Aether,
  dawnlet: PLACEHOLDER_MOVES_BY_TYPE.Apollo,
  wisplet: PLACEHOLDER_MOVES_BY_TYPE.Minerva,
  ironkit: PLACEHOLDER_MOVES_BY_TYPE.Bellona,
  murmlet: PLACEHOLDER_MOVES_BY_TYPE.Nox,
  sproutle: PLACEHOLDER_MOVES_BY_TYPE.Terra,
  driplet: PLACEHOLDER_MOVES_BY_TYPE.Neptune,
  malawar: MALAWAR_MOVES,
  voidpup: PLACEHOLDER_MOVES_BY_TYPE.Nox,
  shardfox: PLACEHOLDER_MOVES_BY_TYPE.Bellona,
  briarback: PLACEHOLDER_MOVES_BY_TYPE.Terra,
  dreadwindow: MALAWAR_MOVES,
};

export function getMovesForSpecies(speciesId) {
  return MOVES_BY_SPECIES[speciesId] || [];
}

export function getMoveById(moveId) {
  if (moveId === NUDGE.id) return NUDGE;
  for (const list of Object.values(MOVES_BY_SPECIES)) {
    const found = list.find((m) => m.id === moveId);
    if (found) return found;
  }
  return null;
}

// Moves an Oracle knows at a given level (unlocks at 1/1/3/5/7/10 —
// a new move every couple levels, Chris Dec 9, 2026).
export function knownMovesForLevel(speciesId, level) {
  return getMovesForSpecies(speciesId).filter((m) => m.levelLearned <= level);
}
