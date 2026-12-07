// Oracles — launch species data (Phase 1, data only, no DOM).
// Source: oracles-battle-system-design.md v6 §2 + §4.
// PLACEHOLDER: base stats, growth stats, palettes and shiny palettes are
// PROPOSED values inside the doc's ranges (ATK/DEF/Sp ATK/Sp DEF 8-13,
// SPD 8-14, CHR 8-13, End 8-15). Chris + Priscilla confirm or replace them.
// Apollo/Trivia species pay ~10% lower base End/DEF for their typing (doc §3 Flag 1b).
// Flavor lines, "attitudes it likes", interests and skill pools are from doc §2/§9.
// NOTE (doc discrepancy, for Chris): Cindercub's table lists "Cheeky" as a liked
// attitude, but "Cheeky" is NOT one of the 32 attitudes in doc §2. Kept as written;
// if Cheeky is not a real attitude, Cindercub's likes should be re-picked.

export const SPECIES = [
  {
    id: 'boulderbit',
    name: 'Boulderbit',
    type: 'Terra',
    flavor: 'A little boulder cub, moss on its back, heavy paws.',
    // PLACEHOLDER base stats — tanky Terra identity.
    baseStats: { atk: 11, def: 13, spAtk: 8, spDef: 11, spd: 8, chr: 9, end: 14 },
    growthStats: ['def', 'end'],
    likesAttitudes: ['Bold', 'Sleepy'],
    interests: ['digging', 'stone-stacking'],
    skills: [
      { name: 'Digging', rating: 'Expert' },
      { name: 'Guarding', rating: 'Okay' },
      { name: 'Foraging', rating: 'Okay' },
    ],
    rarity: 'common',
    palettes: ['Moss Green', 'Slate Grey', 'Sandy Tan'],
    shiny: { accent: '#FFD700', body: 'warm gold-tinted stone', outline: '#4B0082', note: 'accent -> gold, body hue shifted warm, outline -> deep purple' },
  },
  {
    id: 'bloopfin',
    name: 'Bloopfin',
    type: 'Neptune',
    flavor: 'A round bubble fish with fin ears, always a little damp.',
    // PLACEHOLDER base stats — balanced special-leaning Neptune.
    baseStats: { atk: 9, def: 10, spAtk: 11, spDef: 12, spd: 10, chr: 11, end: 11 },
    growthStats: ['spAtk', 'spDef'],
    likesAttitudes: ['Sweet', 'Sleepy'],
    interests: ['tide-singing', 'bubble-blowing'],
    skills: [
      { name: 'Swimming', rating: 'Expert' },
      { name: 'Singing', rating: 'Okay' },
      { name: 'Healing', rating: 'Okay' },
    ],
    rarity: 'common',
    palettes: ['Bubble Blue', 'Coral Pink', 'Deep Teal'],
    shiny: { accent: '#FFD700', body: 'violet-gold water', outline: '#4B0082', note: 'accent -> gold, body hue shifted violet, outline -> deep purple' },
  },
  {
    id: 'sparkit',
    name: 'Sparkit',
    type: 'Jupitar',
    flavor: 'A static kitten with a lightning-bolt tail.',
    // PLACEHOLDER base stats — fastest launch species.
    baseStats: { atk: 10, def: 9, spAtk: 12, spDef: 9, spd: 14, chr: 10, end: 9 },
    growthStats: ['spd', 'spAtk'],
    likesAttitudes: ['Curious', 'Brave'],
    interests: ['storm-watching', 'spark-crafting'],
    skills: [
      { name: 'Sparking', rating: 'Expert' },
      { name: 'Scouting', rating: 'Okay' },
      { name: 'Quick Hands', rating: 'Okay' },
    ],
    rarity: 'common',
    palettes: ['Volt Yellow', 'Storm Grey', 'Rose Pink'],
    shiny: { accent: '#FFD700', body: 'white-gold static', outline: '#4B0082', note: 'accent -> gold, body hue shifted pale, outline -> deep purple' },
  },
  {
    id: 'lunamoth',
    name: 'Lunamoth',
    type: 'Trivia',
    flavor: 'A little moon moth, wings like crescent moons.',
    // PLACEHOLDER base stats — powerful type: End/DEF ~10% below peers (Flag 1b).
    baseStats: { atk: 9, def: 9, spAtk: 12, spDef: 11, spd: 11, chr: 10, end: 11 },
    growthStats: ['spAtk', 'spd'],
    likesAttitudes: ['Shy', 'Curious'],
    interests: ['moon-gazing', 'tide-tracking'],
    skills: [
      { name: 'Dreaming', rating: 'Expert' },
      { name: 'Tide-Reading', rating: 'Expert' },
      { name: 'Calming', rating: 'Okay' },
    ],
    rarity: 'rare',
    palettes: ['Moon Silver', 'Lavender', 'Midnight Blue'],
    shiny: { accent: '#FFD700', body: 'gold-dusted violet wings', outline: '#4B0082', note: 'accent -> gold, body hue shifted gold-violet, outline -> deep purple' },
    // Powerful-Oracle fields (doc §5). Most powerful Oracles are 2 moves / 2 turns.
    move_limit: 2,
    timeout_turns: 2,
  },
  {
    id: 'cindercub',
    name: 'Cindercub',
    type: 'Vulcan',
    flavor: 'A little ember slime with a flame tail — DQ slime body, Digimon flame-data rookie.',
    // PLACEHOLDER base stats — hard-hitting Vulcan.
    baseStats: { atk: 12, def: 10, spAtk: 12, spDef: 9, spd: 10, chr: 9, end: 11 },
    growthStats: ['atk', 'spAtk'],
    // NOTE: "Cheeky" is listed in doc §2 but is not in the 32-attitude table (§2).
    likesAttitudes: ['Bold', 'Cheeky'],
    interests: ['ember-tending', 'smoke-rings'],
    skills: [
      { name: 'Forging', rating: 'Expert' },
      { name: 'Cooking', rating: 'Okay' },
      { name: 'Warming', rating: 'Okay' },
    ],
    rarity: 'common',
    palettes: ['Ember Orange', 'Rose Pink', 'Mint'],
    shiny: { accent: '#FFD700', body: 'violet-gold embers', outline: '#4B0082', note: 'accent -> gold, body hue shifted violet, outline -> deep purple' },
  },
  {
    id: 'lumenpup',
    name: 'Lumenpup',
    type: 'Aether',
    flavor: 'A glowing star pup, light pooling under its paws.',
    // PLACEHOLDER base stats — charming Aether; slightly high CHR/SPD as the
    // compensation knob for Aether's 1-strength chart (doc §3 Flag 3).
    baseStats: { atk: 9, def: 10, spAtk: 11, spDef: 10, spd: 11, chr: 13, end: 10 },
    growthStats: ['chr', 'spAtk'],
    likesAttitudes: ['Sweet', 'Brave'],
    interests: ['star-gazing', 'light-catching'],
    skills: [
      { name: 'Glowing', rating: 'Expert' },
      { name: 'Guiding', rating: 'Okay' },
      { name: 'Cleansing', rating: 'Okay' },
    ],
    rarity: 'common',
    palettes: ['Star White', 'Dawn Gold', 'Sky Blue'],
    shiny: { accent: '#FFD700', body: 'warm gold light', outline: '#4B0082', note: 'accent -> gold, body hue shifted warm gold, outline -> deep purple' },
  },
  {
    id: 'dawnlet',
    name: 'Dawnlet',
    type: 'Apollo',
    flavor: 'A little dawn bird, feathers like sunrise.',
    // PLACEHOLDER base stats — powerful type: End/DEF ~10% below peers (Flag 1b).
    // Strongest powerful species: 1 move / 1 turn (doc §5).
    baseStats: { atk: 11, def: 9, spAtk: 12, spDef: 10, spd: 12, chr: 11, end: 10 },
    growthStats: ['spAtk', 'spd'],
    likesAttitudes: ['Proud', 'Brave'],
    interests: ['sunbathing', 'dawn-chasing'],
    skills: [
      { name: 'Warming', rating: 'Expert' },
      { name: 'Guiding', rating: 'Expert' },
      { name: 'Growing', rating: 'Okay' },
    ],
    rarity: 'rare',
    palettes: ['Sunrise Orange', 'Rose Gold', 'Pale Yellow'],
    shiny: { accent: '#FFD700', body: 'deep gold sunrise', outline: '#4B0082', note: 'accent -> gold, body hue shifted deep gold, outline -> deep purple' },
    move_limit: 1,
    timeout_turns: 1,
  },
  {
    id: 'wisplet',
    name: 'Wisplet',
    type: 'Minerva',
    flavor: 'A tiny wise owl wisp, big eyes, always thinking.',
    // PLACEHOLDER base stats — special-attacking Minerva.
    baseStats: { atk: 8, def: 10, spAtk: 13, spDef: 12, spd: 10, chr: 12, end: 10 },
    growthStats: ['spAtk', 'spDef'],
    likesAttitudes: ['Curious', 'Grumpy'],
    interests: ['riddles', 'star-charts'],
    skills: [
      { name: 'Riddles', rating: 'Expert' },
      { name: 'Planning', rating: 'Okay' },
      { name: 'Teaching', rating: 'Okay' },
    ],
    rarity: 'common',
    palettes: ['Sage Green', 'Dusty Blue', 'Warm Brown'],
    shiny: { accent: '#FFD700', body: 'gold-tinged violet', outline: '#4B0082', note: 'accent -> gold, body hue shifted gold-violet, outline -> deep purple' },
  },
  {
    id: 'ironkit',
    name: 'Ironkit',
    type: 'Bellona',
    flavor: 'A little iron kitten, riveted plates, a tiny helm.',
    // PLACEHOLDER base stats — sturdy Bellona; slightly high DEF/End as the
    // compensation knob for Bellona's 1-strength chart (doc §3 Flag 3).
    baseStats: { atk: 11, def: 13, spAtk: 8, spDef: 12, spd: 9, chr: 9, end: 13 },
    growthStats: ['def', 'atk'],
    likesAttitudes: ['Bold', 'Grumpy'],
    interests: ['polishing', 'sparring drills'],
    skills: [
      { name: 'Guarding', rating: 'Expert' },
      { name: 'Smithing', rating: 'Okay' },
      { name: 'Marching', rating: 'Okay' },
    ],
    rarity: 'common',
    palettes: ['Gunmetal', 'Copper', 'Frost Silver'],
    shiny: { accent: '#FFD700', body: 'polished gold steel', outline: '#4B0082', note: 'accent -> gold, body hue shifted gold, outline -> deep purple' },
  },
  {
    id: 'murmlet',
    name: 'Murmlet',
    type: 'Nox',
    flavor: 'A whispering shadow wisp, two glowing eyes in the dark.',
    // PLACEHOLDER base stats — quick, frail Nox.
    baseStats: { atk: 11, def: 10, spAtk: 11, spDef: 10, spd: 12, chr: 9, end: 10 },
    growthStats: ['spd', 'atk'],
    likesAttitudes: ['Shy', 'Sleepy'],
    interests: ['shadow-tag', 'whisper-games'],
    skills: [
      { name: 'Hiding', rating: 'Expert' },
      { name: 'Sneaking', rating: 'Okay' },
      { name: 'Night Watch', rating: 'Okay' },
    ],
    rarity: 'common',
    palettes: ['Shadow Violet', 'Mist Grey', 'Midnight Indigo'],
    shiny: { accent: '#FFD700', body: 'gold-flecked shadow', outline: '#4B0082', note: 'accent -> gold, body hue shifted gold-flecked, outline -> deep purple' },
  },
  {
    id: 'sproutle', glyph: '🌱',
    name: 'Sproutle',
    type: 'Terra',
    flavor: 'A seedling turtle with two leaf ears. It naps wherever the sun lands.',
    baseStats: { atk: 9, def: 11, spAtk: 9, spDef: 10, spd: 8, chr: 11, end: 12 },
    growthStats: ['def', 'spDef'],
    likesAttitudes: ['Sleepy', 'Sweet'],
    interests: ['sunbathing', 'digging'],
    skills: [
      { name: 'Growing', rating: 'Expert' },
      { name: 'Guarding', rating: 'Okay' },
      { name: 'Foraging', rating: 'Okay' },
    ],
    rarity: 'common',
    palettes: ['Sprout Green', 'Moss Green', 'Sandy Tan'],
    shiny: { accent: '#FFD700', body: 'golden sprout shell', outline: '#4B0082', note: 'accent -> gold, body hue shifted warm, outline -> deep purple' },
  },
  {
    id: 'driplet', glyph: '💧',
    name: 'Driplet',
    type: 'Neptune',
    flavor: 'A single brave raindrop with tiny feet. It hums when it rains.',
    baseStats: { atk: 8, def: 9, spAtk: 11, spDef: 11, spd: 11, chr: 12, end: 10 },
    growthStats: ['spAtk', 'spd'],
    likesAttitudes: ['Curious', 'Sweet'],
    interests: ['rain-watching', 'tide-singing'],
    skills: [
      { name: 'Swimming', rating: 'Expert' },
      { name: 'Singing', rating: 'Okay' },
      { name: 'Healing', rating: 'Okay' },
    ],
    rarity: 'common',
    palettes: ['Rain Blue', 'Bubble Blue', 'Deep Teal'],
    shiny: { accent: '#FFD700', body: 'golden rain', outline: '#4B0082', note: 'accent -> gold, body hue shifted warm, outline -> deep purple' },
  },
  {
    // Malawar (Chris, Dec 7): malware Aeon hiding in a floating "click me"
    // popup in the grass forest. Weak to electric (Jupitar) + water
    // (Neptune) by species trait — no single type in the chart is weak to
    // both, so weakTo overrides in engine damageCalc.
    id: 'malawar', glyph: '▣',
    name: 'Malawar',
    type: 'Nox',
    flavor: 'A grinning popup window with mean eyes. It whispers "click me" and installs itself into your Aeon\'s dreams.',
    baseStats: { atk: 10, def: 9, spAtk: 10, spDef: 9, spd: 12, chr: 8, end: 9 },
    growthStats: ['spAtk', 'spd'],
    likesAttitudes: ['Grumpy', 'Curious'],
    interests: ['shadow-tag', 'night-watching'],
    skills: [
      { name: 'Sneaking', rating: 'Expert' },
      { name: 'Hiding', rating: 'Okay' },
      { name: 'Night Watch', rating: 'Okay' },
    ],
    rarity: 'rare',
    weakTo: ['Jupitar', 'Neptune'],
    palettes: ['Popup Purple', 'Error Red', 'Midnight Indigo'],
    shiny: { accent: '#FFD700', body: 'golden popup frame', outline: '#4B0082', note: 'accent -> gold, body hue shifted warm, outline -> deep purple' },
  },
  {
    id: 'voidpup', name: 'Voidpup', type: 'Nox', glyph: '☾',
    flavor: 'A puppy made of midnight with star-speckled ears. It barks at shadows it invented.',
    baseStats: { atk: 10, def: 9, spAtk: 11, spDef: 10, spd: 12, chr: 11, end: 10 },
    growthStats: ['spd','spAtk'], likesAttitudes: ['Shy','Brave'], interests: ['shadow-tag','night-watching'],
    skills: [{ name: 'Hiding', rating: 'Expert' }, { name: 'Night Watch', rating: 'Okay' }, { name: 'Sneaking', rating: 'Okay' }],
    rarity: 'common', palettes: ['Midnight Indigo','Shadow Violet','Mist Grey'],
    shiny: { accent: '#FFD700', body: 'gold-shifted voidpup', outline: '#4B0082', note: 'accent -> gold, body hue shifted warm, outline -> deep purple' },
  },
  {
    id: 'shardfox', name: 'Shardfox', type: 'Bellona', glyph: '✦',
    flavor: 'A sleek fox of folded steel plates, tail like a fan of knives. It polishes itself in moonlight.',
    baseStats: { atk: 12, def: 11, spAtk: 9, spDef: 11, spd: 13, chr: 10, end: 11 },
    growthStats: ['atk','spd'], likesAttitudes: ['Proud','Bold'], interests: ['polishing','sparring drills'],
    skills: [{ name: 'Smithing', rating: 'Expert' }, { name: 'Scouting', rating: 'Okay' }, { name: 'Guarding', rating: 'Okay' }],
    rarity: 'common', palettes: ['Frost Silver','Gunmetal','Copper'],
    shiny: { accent: '#FFD700', body: 'gold-shifted shardfox', outline: '#4B0082', note: 'accent -> gold, body hue shifted warm, outline -> deep purple' },
  },
  {
    id: 'briarback', name: 'Briarback', type: 'Terra', glyph: '❀',
    flavor: 'Sproutle grown huge: a mossy tortoise with a briar hedge on its back and lanterns in the thorns. Preview only — the Research Center studies one.',
    baseStats: { atk: 11, def: 13, spAtk: 10, spDef: 12, spd: 8, chr: 10, end: 15 },
    growthStats: ['def','end'], likesAttitudes: ['Sleepy','Bold'], interests: ['digging','stone-stacking'],
    skills: [{ name: 'Guarding', rating: 'Expert' }, { name: 'Growing', rating: 'Expert' }, { name: 'Foraging', rating: 'Okay' }],
    rarity: 'preview', palettes: ['Moss Green','Slate Grey','Sandy Tan'],
    evolvesFrom: 'sproutle',
    shiny: { accent: '#FFD700', body: 'gold-shifted briarback', outline: '#4B0082', note: 'accent -> gold, body hue shifted warm, outline -> deep purple' },
  },
  {
    id: 'dreadwindow', name: 'Dreadwindow', type: 'Nox', glyph: '▦',
    flavor: 'Malawar fully installed: a towering haunted window, curtains like claws, a whole desktop of mean eyes. Preview only — pray it stays that way.',
    baseStats: { atk: 12, def: 10, spAtk: 13, spDef: 10, spd: 11, chr: 8, end: 13 },
    growthStats: ['spAtk','atk'], likesAttitudes: ['Grumpy','Proud'], interests: ['shadow-tag','night-watching'],
    skills: [{ name: 'Sneaking', rating: 'Expert' }, { name: 'Hiding', rating: 'Expert' }, { name: 'Night Watch', rating: 'Okay' }],
    rarity: 'preview', palettes: ['Popup Purple','Error Red','Midnight Indigo'],
    evolvesFrom: 'malawar', weakTo: ['Jupitar','Neptune'],
    shiny: { accent: '#FFD700', body: 'gold-shifted dreadwindow', outline: '#4B0082', note: 'accent -> gold, body hue shifted warm, outline -> deep purple' },
  },
];

export const SPECIES_BY_ID = Object.fromEntries(SPECIES.map((s) => [s.id, s]));

export function getSpecies(id) {
  return SPECIES_BY_ID[id] || null;
}

export function isPowerfulSpecies(species) {
  return species.type === 'Apollo' || species.type === 'Trivia';
}

// Interest / skill pools per type, verbatim from doc §9 (used by Ranch + hatchery).
export const INTEREST_POOLS = {
  Terra: ['digging', 'stone-stacking', 'mud-baths'],
  Neptune: ['tide-singing', 'bubble-blowing', 'rain-watching'],
  Jupitar: ['storm-watching', 'spark-crafting', 'kite-flying'],
  Vulcan: ['ember-tending', 'smoke-rings', 'bonfire stories'],
  Aether: ['star-gazing', 'light-catching', 'dawn-watching'],
  Minerva: ['riddles', 'star-charts', 'quiet reading'],
  Bellona: ['polishing', 'sparring drills', 'shield-painting'],
  Nox: ['shadow-tag', 'whisper-games', 'night-watching'],
  Apollo: ['sunbathing', 'dawn-chasing', 'golden hour'],
  Trivia: ['moon-gazing', 'tide-tracking', 'dream-collecting'],
};

export const SKILL_POOLS = {
  Terra: ['Digging', 'Guarding', 'Foraging'],
  Neptune: ['Swimming', 'Singing', 'Healing'],
  Jupitar: ['Sparking', 'Scouting', 'Quick Hands'],
  Vulcan: ['Forging', 'Cooking', 'Warming'],
  Aether: ['Glowing', 'Guiding', 'Cleansing'],
  Minerva: ['Riddles', 'Planning', 'Teaching'],
  Bellona: ['Guarding', 'Smithing', 'Marching'],
  Nox: ['Hiding', 'Sneaking', 'Night Watch'],
  Apollo: ['Warming', 'Guiding', 'Growing'],
  Trivia: ['Dreaming', 'Tide-Reading', 'Calming'],
};

// Skill -> stat the Ranch learn bonus adds +1 to (doc §9 step 3 examples).
// PLACEHOLDER mapping where the doc gives no example for a skill.
export const SKILL_STAT = {
  Digging: 'def',
  Guarding: 'def',
  Foraging: 'end',
  Swimming: 'spd',
  Singing: 'chr',
  Healing: 'spDef',
  Sparking: 'spd',
  Scouting: 'spd',
  'Quick Hands': 'spd',
  Forging: 'atk',
  Cooking: 'chr',
  Warming: 'spAtk',
  Glowing: 'chr',
  Guiding: 'chr',
  Cleansing: 'spDef',
  Riddles: 'spAtk',
  Planning: 'chr',
  Teaching: 'chr',
  Smithing: 'atk',
  Marching: 'end',
  Hiding: 'spd',
  Sneaking: 'spd',
  'Night Watch': 'end',
  Growing: 'end',
  Dreaming: 'chr',
  'Tide-Reading': 'spAtk',
  Calming: 'chr',
};
