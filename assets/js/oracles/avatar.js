// Trainer avatar designer — Oracle battle system, Dec 6, 2026.
// Code-drawn CHIBI cute-anime avatar (big round head ~half the height,
// big anime eyes with highlights, short cute body, stubby legs), original
// art, matching trainers.js. SVG only, no images.
// Chibi geometry (viewBox 0 0 64 96): head circle (32,29) r=16.5, torso
// y 50-69, legs y 69-85, shoes y ~87. Front view = avatarSvg, back view
// (Pokemon-style trainer back sprite for battle) = avatarBackSvg.
// Shared part ids are the contract with the Mall (mall.js) — do not rename.
// EXPANSION (Dec 6, 2026): tattoos (arms/legs/face, 10 each), scars,
// two-tone hair (second color + accent mode), undershirt / overshirt /
// skirts / dresses, accessories (shades, wolf ears, crescent mark),
// back items (swords worn on the back), piercings, iconic callback sets
// (secret callbacks, never named after an IP holder), and an editor with
// left/right arrows + a click-to-enlarge picker with mini previews.
// Idle animation: the avatar bobs + blinks in a repeated SNES/DS loop
// (CSS, oracle.html); after enough edits it does a Sims-style
// "look at my outfit" admire moment (JS timer in ui.js).

// ---- tattoo glyphs: 10 designs per location, same glyph set, placed per
// location (arms = hands, legs = shins, face = cheek). All free at first;
// more unlock / are bought in the Mall later.
const TATTOO_GLYPHS = [
  { id: 'dragon', name: 'Dragon' },
  { id: 'flame', name: 'Flame' },
  { id: 'rose', name: 'Rose' },
  { id: 'skull', name: 'Skull' },
  { id: 'star', name: 'Star' },
  { id: 'snake', name: 'Snake' },
  { id: 'moon', name: 'Moon' },
  { id: 'anchor', name: 'Anchor' },
  { id: 'bolt', name: 'Bolt' },
  { id: 'vine', name: 'Vine' },
];
function tattooOptions(prefix) {
  return [{ id: 'none', name: 'None' }, ...TATTOO_GLYPHS.map((g) => ({ id: `${prefix}-${g.id}`, name: g.name, glyph: g.id }))];
}

export const AVATAR_PARTS = {
  body: [
    { id: 'male', name: 'Male' },
    { id: 'female', name: 'Female' },
  ],
  hairStyles: [
    { id: 'spiky', name: 'Spiky' },
    { id: 'long', name: 'Long' },
    { id: 'curly', name: 'Curly' },
    { id: 'bob', name: 'Bob' },
    { id: 'ponytail', name: 'Ponytail' },
    { id: 'mohawk', name: 'Mohawk' },
    { id: 'braid', name: 'Braid' },
    { id: 'afro', name: 'Afro' },
    { id: 'pixie', name: 'Pixie' },
    { id: 'topknot', name: 'Topknot' },
    // Anime expansion (Dec 6, 2026): Korean soft style, Japanese
    // straightened, hero spikes, gunslinger flow, emo fringe over one eye.
    { id: 'kpop', name: 'K-Pop Soft' },
    { id: 'straight', name: 'Straight Sheet' },
    { id: 'hero-spikes', name: 'Hero Spikes' },
    { id: 'gunslinger', name: 'Gunslinger' },
    { id: 'emo-fringe', name: 'Emo Fringe' },
  ],
  hairLengths: [
    { id: 'short', name: 'Short' },
    { id: 'medium', name: 'Medium' },
    { id: 'long', name: 'Long' },
  ],
  eyeStyles: [
    { id: 'round', name: 'Round' },
    { id: 'sharp', name: 'Sharp' },
    { id: 'sleepy', name: 'Sleepy' },
    { id: 'sparkle', name: 'Sparkle' },
  ],
  bustSizes: [
    { id: 'small', name: 'Small' },
    { id: 'big', name: 'Big' },
  ],
  hairAccents: [
    { id: 'none', name: 'None' },
    { id: 'undertones', name: 'Undertones' },
    { id: 'streaks', name: 'Streaks' },
    { id: 'bleached', name: 'Bleached Spots' },
  ],
  tattoos: {
    arms: tattooOptions('arm'),
    legs: tattooOptions('leg'),
    face: tattooOptions('face'),
  },
  scars: {
    face: [
      { id: 'none', name: 'None' },
      { id: 'brow-slash', name: 'Brow Slash' },
      { id: 'cheek-slash', name: 'Cheek Slash' },
      { id: 'lip-nick', name: 'Lip Nick' },
      { id: 'eye-scar', name: 'Eye Scar' },
    ],
    arms: [
      { id: 'none', name: 'None' },
      { id: 'forearm-slash', name: 'Forearm Slash' },
      { id: 'bicep-cut', name: 'Bicep Cut' },
      { id: 'knuckle-scars', name: 'Knuckle Scars' },
    ],
  },
  undershirts: [
    { id: 'plain-undershirt', name: 'Plain Undershirt' },
    { id: 'striped-undershirt', name: 'Striped Undershirt' },
    { id: 'lace-undershirt', name: 'Lace Undershirt' },
  ],
  overshirts: [
    { id: 'no-overshirt', name: 'No Overshirt' },
    { id: 'flannel', name: 'Flannel' },
    { id: 'drifter-coat', name: 'Drifter Coat' },
    { id: 'fur-stole', name: 'Fur Stole' },
    { id: 'long-coat', name: 'Long Coat' },
  ],
  shirts: [
    { id: 'plain-tee', name: 'Plain Tee' },
    { id: 'ember-tee', name: 'Ember Tee' },
    { id: 'moon-tee', name: 'Moon Tee' },
    { id: 'star-hoodie', name: 'Star Hoodie' },
    { id: 'royal-jacket', name: 'Royal Jacket' },
    // School-girl + tomboy basics (Dec 6, 2026) — free starters, so
    // players can roleplay those looks from day one.
    { id: 'school-blouse', name: 'School Blouse' },
    { id: 'tomboy-tank', name: 'Tomboy Tank' },
    { id: 'sailor-top', name: 'Sailor Top' },
    { id: 'turtleneck', name: 'Turtleneck' },
    { id: 'sleeveless-sweater', name: 'Sleeveless Sweater' },
    { id: 'crimson-kimono', name: 'Crimson Kimono' },
    { id: 'pale-kimono', name: 'Pale Kimono' },
  ],
  skirts: [
    { id: 'no-skirt', name: 'No Skirt' },
    { id: 'pleated-school', name: 'Pleated School Skirt' },
    { id: 'skater-skirt', name: 'Skater Skirt' },
    { id: 'long-skirt', name: 'Long Skirt' },
    { id: 'denim-skirt', name: 'Denim Skirt' },
  ],
  dresses: [
    { id: 'no-dress', name: 'No Dress' },
    { id: 'school-dress', name: 'School Dress' },
    { id: 'sundress', name: 'Sundress' },
    { id: 'party-dress', name: 'Party Dress' },
    { id: 'tomboy-overalls', name: 'Tomboy Overalls' },
  ],
  pants: [
    { id: 'plain-pants', name: 'Plain Pants' },
    { id: 'denim-jeans', name: 'Denim Jeans' },
    { id: 'cargo-pants', name: 'Cargo Pants' },
    { id: 'moon-leggings', name: 'Moon Leggings' },
    { id: 'royal-slacks', name: 'Royal Slacks' },
    { id: 'denim-shorts', name: 'Denim Shorts' },
    { id: 'school-shorts', name: 'School Shorts' },
    { id: 'cargo-shorts', name: 'Cargo Shorts' },
  ],
  shoes: [
    { id: 'plain-shoes', name: 'Plain Shoes' },
    { id: 'sneakers', name: 'Sneakers' },
    { id: 'boots', name: 'Boots' },
    { id: 'moon-slippers', name: 'Moon Slippers' },
    { id: 'royal-boots', name: 'Royal Boots' },
    { id: 'mary-janes', name: 'Mary Janes' },
    { id: 'combat-boots', name: 'Combat Boots' },
  ],
  hats: [
    { id: 'no-hat', name: 'No Hat' },
    { id: 'cap', name: 'Cap' },
    { id: 'beanie', name: 'Beanie' },
    { id: 'wide-hat', name: 'Wide Hat' },
    { id: 'headband', name: 'Headband' },
    { id: 'bandana', name: 'Bandana' },
  ],
  accessories: [
    { id: 'none', name: 'None' },
    { id: 'round-shades', name: 'Round Shades' },
    { id: 'wolf-ears', name: 'Wolf Ears' },
    { id: 'crescent-mark', name: 'Crescent Mark' },
  ],
  backItems: [
    { id: 'none', name: 'None' },
    { id: 'moon-fang-blade', name: 'Moon-Fang Blade' },
    { id: 'broad-blade', name: 'Broad Blade' },
  ],
  piercings: [
    { id: 'pierce-brow-left', name: 'Left Eyebrow' },
    { id: 'pierce-brow-right', name: 'Right Eyebrow' },
    { id: 'pierce-nostril-left', name: 'Left Nostril' },
    { id: 'pierce-nostril-right', name: 'Right Nostril' },
    { id: 'pierce-septum', name: 'Septum' },
    { id: 'pierce-belly', name: 'Belly Button' },
    { id: 'pierce-ear-left', name: 'Left Ear' },
    { id: 'pierce-ear-right', name: 'Right Ear' },
    { id: 'pierce-lip', name: 'Lip Ring' },
    { id: 'pierce-monroe', name: 'Monroe' },
  ],
};

export const SKIN_TONES = [
  { id: 'fair', name: 'Fair', hex: '#f2c89b' },
  { id: 'light', name: 'Light', hex: '#e0ac69' },
  { id: 'tan', name: 'Tan', hex: '#c68642' },
  { id: 'brown', name: 'Brown', hex: '#8d5524' },
  { id: 'deep', name: 'Deep', hex: '#5c3a21' },
];

export const HAIR_COLORS = [
  { id: 'black', name: 'Black', hex: '#20203a' },
  { id: 'brown', name: 'Brown', hex: '#6b4226' },
  { id: 'blond', name: 'Blond', hex: '#f2d13c' },
  { id: 'red', name: 'Red', hex: '#d63c2f' },
  { id: 'purple', name: 'Purple', hex: '#6b3fa0' },
  { id: 'blue', name: 'Blue', hex: '#2b6cb0' },
  { id: 'silver', name: 'Silver', hex: '#c9c9d6' },
  { id: 'pink', name: 'Pink', hex: '#f27ba7' },
];

export const EYE_COLORS = [
  { id: 'brown', name: 'Brown', hex: '#5a3a1e' },
  { id: 'blue', name: 'Blue', hex: '#2b6cb0' },
  { id: 'green', name: 'Green', hex: '#2e7d4f' },
  { id: 'hazel', name: 'Hazel', hex: '#8a6d2b' },
  { id: 'grey', name: 'Grey', hex: '#6b7280' },
];

export const DEFAULT_AVATAR = {
  body: 'male',
  hairStyle: 'spiky',
  hairLength: 'medium',
  hairColor: 'black',
  hairColorCustom: null,
  hairColor2: 'none',
  hairAccent: 'none',
  skin: 'light',
  eyeColor: 'brown',
  eyeStyle: 'round',
  bustSize: 'small',
  tattooArms: 'none',
  tattooLegs: 'none',
  tattooFace: 'none',
  scarFace: 'none',
  scarArm: 'none',
  undershirt: 'plain-undershirt',
  overshirt: 'no-overshirt',
  shirt: 'plain-tee',
  skirt: 'no-skirt',
  dress: 'no-dress',
  pants: 'plain-pants',
  shoes: 'plain-shoes',
  hat: 'no-hat',
  accessory: 'none',
  backItem: 'none',
  piercings: [],
  wardrobe: [],
  done: false,
};

// Quick-pick presets (Dec 6, 2026): 10 full-avatar configs, all using
// styles a brand-new player already owns (plain-tee / plain-pants /
// plain-shoes / no-hat) — free, no Mall lock, tap one to start from it.
export const AVATAR_PRESETS = [
  { id: 'blitz', name: 'Blitz', avatar: { body: 'male', hairStyle: 'spiky', hairLength: 'medium', hairColor: 'red', skin: 'tan', eyeColor: 'brown', eyeStyle: 'round', bustSize: 'small', shirt: 'plain-tee', pants: 'plain-pants', shoes: 'plain-shoes', hat: 'no-hat' } },
  { id: 'luna', name: 'Luna', avatar: { body: 'female', hairStyle: 'long', hairLength: 'long', hairColor: 'purple', skin: 'fair', eyeColor: 'blue', eyeStyle: 'sparkle', bustSize: 'small', shirt: 'plain-tee', pants: 'plain-pants', shoes: 'plain-shoes', hat: 'no-hat' } },
  { id: 'kai', name: 'Kai', avatar: { body: 'male', hairStyle: 'curly', hairLength: 'short', hairColor: 'blond', skin: 'light', eyeColor: 'green', eyeStyle: 'sharp', bustSize: 'small', shirt: 'plain-tee', pants: 'plain-pants', shoes: 'plain-shoes', hat: 'no-hat' } },
  { id: 'nova', name: 'Nova', avatar: { body: 'male', hairStyle: 'mohawk', hairLength: 'short', hairColor: 'blue', skin: 'brown', eyeColor: 'grey', eyeStyle: 'round', bustSize: 'small', shirt: 'plain-tee', pants: 'plain-pants', shoes: 'plain-shoes', hat: 'no-hat' } },
  { id: 'ivy', name: 'Ivy', avatar: { body: 'female', hairStyle: 'bob', hairLength: 'medium', hairColor: 'silver', skin: 'light', eyeColor: 'hazel', eyeStyle: 'sleepy', bustSize: 'small', shirt: 'plain-tee', pants: 'plain-pants', shoes: 'plain-shoes', hat: 'no-hat' } },
  { id: 'ember', name: 'Ember', avatar: { body: 'female', hairStyle: 'ponytail', hairLength: 'long', hairColor: 'red', skin: 'tan', eyeColor: 'brown', eyeStyle: 'sparkle', bustSize: 'big', shirt: 'plain-tee', pants: 'plain-pants', shoes: 'plain-shoes', hat: 'no-hat' } },
  { id: 'frost', name: 'Frost', avatar: { body: 'male', hairStyle: 'topknot', hairLength: 'medium', hairColor: 'silver', skin: 'fair', eyeColor: 'blue', eyeStyle: 'sharp', bustSize: 'small', shirt: 'plain-tee', pants: 'plain-pants', shoes: 'plain-shoes', hat: 'no-hat' } },
  { id: 'clover', name: 'Clover', avatar: { body: 'female', hairStyle: 'braid', hairLength: 'long', hairColor: 'brown', skin: 'deep', eyeColor: 'green', eyeStyle: 'round', bustSize: 'small', shirt: 'plain-tee', pants: 'plain-pants', shoes: 'plain-shoes', hat: 'no-hat' } },
  { id: 'ash', name: 'Ash', avatar: { body: 'male', hairStyle: 'pixie', hairLength: 'short', hairColor: 'black', skin: 'light', eyeColor: 'brown', eyeStyle: 'sleepy', bustSize: 'small', shirt: 'plain-tee', pants: 'plain-pants', shoes: 'plain-shoes', hat: 'no-hat' } },
  { id: 'rose', name: 'Rose', avatar: { body: 'female', hairStyle: 'afro', hairLength: 'medium', hairColor: 'pink', skin: 'brown', eyeColor: 'hazel', eyeStyle: 'sparkle', bustSize: 'big', shirt: 'plain-tee', pants: 'plain-pants', shoes: 'plain-shoes', hat: 'no-hat' } },
];

// Iconic callback outfit sets (Dec 6, 2026) — SECRET callbacks, never
// named after an IP holder: the names read as a nod, not a copy. Each set
// is a bundle of avatar pieces sold in the Mall (see data/mall.js); the
// editor's "Iconic Looks" row applies the pieces the player already owns
// and notes the locked ones. `shop` is where the pieces are sold.
export const ICONIC_SETS = [
  { id: 'crimson-drifter', name: 'Crimson Drifter', shop: 'pac-buns', blurb: 'A long red coat, blond spikes, round shades — a drifter with a past and a big heart.', pieces: { hairStyle: 'gunslinger', hairColor: 'blond', overshirt: 'drifter-coat', accessory: 'round-shades' } },
  { id: 'moonlit-pup', name: 'Moonlit Pup', shop: 'common-thread', blurb: 'Silver hair, a crimson kimono, wolf ears, and a huge fang-blade on the back.', pieces: { hairStyle: 'long', hairColor: 'silver', shirt: 'crimson-kimono', accessory: 'wolf-ears', backItem: 'moon-fang-blade' } },
  { id: 'pale-moon-lord', name: 'Pale Moon Lord', shop: 'common-thread', blurb: 'Flowing silver hair, a pale kimono, a fur stole, and a crescent mark on the brow.', pieces: { hairStyle: 'straight', hairColor: 'silver', shirt: 'pale-kimono', overshirt: 'fur-stole', accessory: 'crescent-mark' } },
  { id: 'midnight-merc', name: 'Midnight Merc', shop: 'pac-buns', blurb: 'Hero spikes, a sleeveless sweater, and a broad blade on the back — a merc with a soft side.', pieces: { hairStyle: 'hero-spikes', hairColor: 'blond', shirt: 'sleeveless-sweater', backItem: 'broad-blade' } },
];

// Styles every player owns from the start — everything else comes from the Mall.
// School-girl (blouse + pleated skirt) and tomboy (tank + denim shorts)
// basics are free starters, so players can roleplay those looks day one.
export const DEFAULT_STYLES = ['plain-tee', 'plain-pants', 'plain-shoes', 'no-hat', 'plain-undershirt', 'no-overshirt', 'no-skirt', 'no-dress', 'school-blouse', 'pleated-school', 'tomboy-tank', 'denim-shorts', 'school-shorts'];

export function createAvatarState() {
  return { ...DEFAULT_AVATAR, piercings: [...DEFAULT_AVATAR.piercings], wardrobe: [...DEFAULT_AVATAR.wardrobe] };
}

export function ownsStyle(avatar, styleId) {
  if (DEFAULT_STYLES.includes(styleId)) return true;
  const wardrobe = (avatar && Array.isArray(avatar.wardrobe)) ? avatar.wardrobe : [];
  return wardrobe.includes(styleId);
}

// Piercings are owned the same way as clothes (wardrobe holds the style
// id); `piercings` is the worn list. Only the belly-button piercing is
// buyable at Heavy Metal for now — the rest are locked until Bud relents.
export function ownsPiercing(avatar, piercingId) {
  return ownsStyle(avatar, piercingId);
}

export function isAvatarDone(avatar) {
  return !!(avatar && avatar.done === true);
}

// ---- internal helpers ----

function pick(list, id, fallbackId) {
  return list.find((e) => e.id === id) || list.find((e) => e.id === fallbackId) || list[0];
}

function validHex(v) {
  return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : null;
}

// Normalize one saved avatar: fill every field a newer version added with
// its default, so saves from before a field existed still load. Exported
// so state.js / tests can normalize an old save explicitly.
export function normalize(a) {
  const src = (a && typeof a === 'object') ? a : {};
  const hairColor2 = (src.hairColor2 === 'none' || !src.hairColor2) ? 'none'
    : (HAIR_COLORS.find((c) => c.id === src.hairColor2)?.id || 'none');
  return {
    body: pick(AVATAR_PARTS.body, src.body, 'male').id,
    hairStyle: pick(AVATAR_PARTS.hairStyles, src.hairStyle, 'spiky').id,
    hairLength: pick(AVATAR_PARTS.hairLengths, src.hairLength, 'medium').id,
    hairColor: pick(HAIR_COLORS, src.hairColor, 'black'),
    hairColorCustom: validHex(src.hairColorCustom),
    hairColor2,
    hairAccent: pick(AVATAR_PARTS.hairAccents, src.hairAccent, 'none').id,
    skin: pick(SKIN_TONES, src.skin, 'light'),
    eyeColor: pick(EYE_COLORS, src.eyeColor, 'brown'),
    eyeStyle: pick(AVATAR_PARTS.eyeStyles, src.eyeStyle, 'round').id,
    bustSize: pick(AVATAR_PARTS.bustSizes, src.bustSize, 'small').id,
    tattooArms: pick(AVATAR_PARTS.tattoos.arms, src.tattooArms, 'none').id,
    tattooLegs: pick(AVATAR_PARTS.tattoos.legs, src.tattooLegs, 'none').id,
    tattooFace: pick(AVATAR_PARTS.tattoos.face, src.tattooFace, 'none').id,
    scarFace: pick(AVATAR_PARTS.scars.face, src.scarFace, 'none').id,
    scarArm: pick(AVATAR_PARTS.scars.arms, src.scarArm, 'none').id,
    undershirt: pick(AVATAR_PARTS.undershirts, src.undershirt, 'plain-undershirt').id,
    overshirt: pick(AVATAR_PARTS.overshirts, src.overshirt, 'no-overshirt').id,
    shirt: pick(AVATAR_PARTS.shirts, src.shirt, 'plain-tee').id,
    skirt: pick(AVATAR_PARTS.skirts, src.skirt, 'no-skirt').id,
    dress: pick(AVATAR_PARTS.dresses, src.dress, 'no-dress').id,
    pants: pick(AVATAR_PARTS.pants, src.pants, 'plain-pants').id,
    shoes: pick(AVATAR_PARTS.shoes, src.shoes, 'plain-shoes').id,
    hat: pick(AVATAR_PARTS.hats, src.hat, 'no-hat').id,
    accessory: pick(AVATAR_PARTS.accessories, src.accessory, 'none').id,
    backItem: pick(AVATAR_PARTS.backItems, src.backItem, 'none').id,
    piercings: Array.isArray(src.piercings)
      ? src.piercings.filter((p) => AVATAR_PARTS.piercings.some((o) => o.id === p))
      : [],
    wardrobe: Array.isArray(src.wardrobe) ? src.wardrobe : [],
  };
}

// Effective hair hex: a custom-picked color wins over the preset swatch.
function hairHex(a) {
  return a.hairColorCustom || a.hairColor.hex;
}
function hairHex2(a) {
  if (a.hairColor2 === 'none') return null;
  return HAIR_COLORS.find((c) => c.id === a.hairColor2)?.hex || null;
}

// How far hair falls down the back, by hairLength.
function hairFallEnd(length) {
  return length === 'long' ? 82 : length === 'short' ? 56 : 68;
}

// Hair drawn BEHIND the body (long styles fall down the back).
function backHair(style, hc, length) {
  const end = hairFallEnd(length);
  switch (style) {
    case 'long':
      return `<path d="M18 16 Q14 42 16 ${end} L23 ${end} Q22 42 22 24 Z" fill="${hc}"/><path d="M46 16 Q50 42 48 ${end} L41 ${end} Q42 42 42 24 Z" fill="${hc}"/>`;
    case 'braid':
      return `<path d="M44 16 Q48 40 46 ${end} L40 ${end} Q42 40 41 24 Z" fill="${hc}"/><circle cx="43" cy="${end - 16}" r="3.5" fill="${hc}"/><circle cx="43" cy="${end - 8}" r="3.5" fill="${hc}"/><circle cx="43" cy="${end - 1}" r="3" fill="${hc}"/>`;
    case 'ponytail': {
      const ty = length === 'long' ? 48 : length === 'short' ? 30 : 38;
      return `<path d="M42 18 Q54 22 52 ${ty} Q51 ${ty + 4} 46 ${ty} Q49 ${ty - 8} 43 22 Z" fill="${hc}"/><circle cx="47" cy="20" r="3" fill="${hc}"/>`;
    }
    case 'curly':
      return `<circle cx="19" cy="24" r="5" fill="${hc}"/><circle cx="45" cy="24" r="5" fill="${hc}"/>`;
    case 'afro':
      return `<circle cx="17" cy="22" r="6" fill="${hc}"/><circle cx="47" cy="22" r="6" fill="${hc}"/>`;
    case 'bob': {
      const bend = length === 'long' ? 56 : length === 'short' ? 40 : 48;
      return `<path d="M16 18 L48 18 L48 ${bend} Q32 ${bend + 4} 16 ${bend} Z" fill="${hc}"/>`;
    }
    case 'straight': {
      const bend = length === 'long' ? 72 : length === 'short' ? 44 : 58;
      return `<path d="M15 16 L49 16 L49 ${bend} L44 ${bend} L43 22 L21 22 L20 ${bend} L15 ${bend} Z" fill="${hc}"/>`;
    }
    case 'gunslinger': {
      const bend = length === 'long' ? 78 : length === 'short' ? 52 : 64;
      return `<path d="M17 16 Q13 44 15 ${bend} L24 ${bend} Q22 44 22 24 Z" fill="${hc}"/><path d="M47 16 Q51 44 49 ${bend} L40 ${bend} Q42 44 42 24 Z" fill="${hc}"/><path d="M24 20 Q32 30 40 20 L40 34 Q32 40 24 34 Z" fill="${hc}"/>`;
    }
    case 'emo-fringe': {
      const bend = length === 'long' ? 58 : length === 'short' ? 42 : 50;
      return `<path d="M16 18 L48 18 L48 ${bend} Q32 ${bend + 4} 16 ${bend} Z" fill="${hc}"/><path d="M16 26 Q14 36 15 ${bend} L20 ${bend} Q19 36 20 26 Z" fill="${hc}"/>`;
    }
    case 'kpop': {
      const bend = length === 'long' ? 52 : length === 'short' ? 38 : 44;
      return `<path d="M16 18 L48 18 L48 ${bend} Q32 ${bend + 4} 16 ${bend} Z" fill="${hc}"/>`;
    }
    default:
      return '';
  }
}

// Hair drawn OVER the head (front cap / fringe).
function frontHair(style, hc, length) {
  const fringe = `<path d="M16 28 Q15 12 32 11 Q49 12 48 28 Q48 19 32 18 Q16 19 16 28 Z" fill="${hc}"/>`;
  switch (style) {
    case 'spiky':
      return `<path d="M15 30 L12 12 L19 18 L23 8 L27 16 L32 6 L37 16 L41 8 L45 18 L52 12 L49 30 Q46 20 32 20 Q18 20 15 30 Z" fill="${hc}"/>`;
    case 'long':
    case 'braid': {
      const lockEnd = length === 'long' ? 54 : length === 'short' ? 38 : 46;
      return fringe
        + `<path d="M16 26 Q14 34 15 ${lockEnd} L20 ${lockEnd} Q19 34 20 26 Z" fill="${hc}"/>`
        + `<path d="M48 26 Q50 34 49 ${lockEnd} L44 ${lockEnd} Q45 34 44 26 Z" fill="${hc}"/>`;
    }
    case 'curly':
      return `<circle cx="22" cy="15" r="6" fill="${hc}"/><circle cx="32" cy="11" r="7" fill="${hc}"/><circle cx="42" cy="15" r="6" fill="${hc}"/>` + fringe;
    case 'bob': {
      const bobEnd = length === 'long' ? 48 : length === 'short' ? 36 : 42;
      return `<path d="M16 32 Q14 11 32 10 Q50 11 48 32 L48 ${bobEnd} L43 ${bobEnd} L44 24 Q43 16 32 16 Q21 16 20 24 L21 ${bobEnd} L16 ${bobEnd} Z" fill="${hc}"/>`;
    }
    case 'ponytail': {
      const ty = length === 'long' ? 48 : length === 'short' ? 30 : 38;
      return fringe
        + `<path d="M43 16 Q54 20 52 ${ty} Q51 ${ty + 4} 46 ${ty} Q49 ${ty - 8} 42 21 Z" fill="${hc}"/><circle cx="47" cy="20" r="3" fill="${hc}"/>`;
    }
    case 'mohawk':
      return `<path d="M28 24 L28 4 L32 9 L36 4 L36 24 Q32 18 28 24 Z" fill="${hc}"/>` + fringe;
    case 'afro':
      return `<circle cx="32" cy="17" r="13" fill="${hc}"/><circle cx="20" cy="23" r="6" fill="${hc}"/><circle cx="44" cy="23" r="6" fill="${hc}"/>`;
    case 'pixie':
      return `<path d="M16 27 Q17 12 32 11 Q47 12 48 27 Q46 18 32 17 Q18 18 16 27 Z" fill="${hc}"/><path d="M16 25 L21 29 L19 23 Z" fill="${hc}"/><path d="M48 25 L43 29 L45 23 Z" fill="${hc}"/>`;
    case 'topknot':
      return fringe + `<circle cx="32" cy="8" r="5" fill="${hc}"/>`;
    case 'kpop':
      return `<path d="M16 28 Q15 11 32 10 Q49 11 48 28 Q47 17 32 16 Q17 17 16 28 Z" fill="${hc}"/>`
        + `<path d="M16 26 Q15 32 16 38 L21 38 Q20 32 21 26 Z" fill="${hc}"/>`
        + `<path d="M48 26 Q49 34 48 42 L43 42 Q44 34 43 26 Z" fill="${hc}"/>`
        + `<path d="M24 18 Q32 14 40 18 Q36 20 32 20 Q28 20 24 18 Z" fill="${hc}"/>`;
    case 'straight': {
      const end = length === 'long' ? 52 : length === 'short' ? 38 : 45;
      return `<path d="M16 30 Q15 10 32 9 Q49 10 48 30 L48 ${end} L43 ${end} L44 22 Q43 15 32 15 Q21 15 20 22 L21 ${end} L16 ${end} Z" fill="${hc}"/>`;
    }
    case 'hero-spikes':
      return `<path d="M14 30 L10 8 L18 16 L22 2 L27 13 L32 0 L37 13 L42 2 L46 16 L54 8 L50 30 Q46 18 32 18 Q18 18 14 30 Z" fill="${hc}"/>`;
    case 'gunslinger': {
      const lockEnd = length === 'long' ? 50 : length === 'short' ? 36 : 42;
      return `<path d="M15 30 L12 12 L19 18 L23 8 L27 16 L32 6 L37 16 L41 8 L45 18 L52 12 L49 30 Q46 20 32 20 Q18 20 15 30 Z" fill="${hc}"/>`
        + `<path d="M16 26 Q14 34 15 ${lockEnd} L20 ${lockEnd} Q19 34 20 26 Z" fill="${hc}"/>`
        + `<path d="M48 26 Q50 34 49 ${lockEnd} L44 ${lockEnd} Q45 34 44 26 Z" fill="${hc}"/>`;
    }
    case 'emo-fringe':
      return `<path d="M16 28 Q15 11 32 10 Q49 11 48 28 Q47 17 32 16 Q17 17 16 28 Z" fill="${hc}"/>`
        + `<path d="M30 16 Q44 14 48 24 Q47 34 44 38 Q42 28 34 22 Q30 19 30 16 Z" fill="${hc}"/>`
        + `<path d="M16 26 Q14 34 15 44 L20 44 Q19 34 20 26 Z" fill="${hc}"/>`
        + `<path d="M48 26 Q50 34 49 44 L44 44 Q45 34 44 26 Z" fill="${hc}"/>`;
    default:
      return fringe;
  }
}

// Second hair color (Dec 6, 2026): undertones (colored lock tips),
// streaks (thin colored lines in the fringe), bleached spots (colored
// patches — white or red, the player's choice — at the fringe edges).
function hairAccentSvg(style, hc2, mode, length) {
  if (!hc2 || mode === 'none') return '';
  if (mode === 'streaks') {
    return `<path d="M24 17 L23 27" stroke="${hc2}" stroke-width="2.4" stroke-linecap="round" fill="none"/>`
      + `<path d="M40 17 L41 27" stroke="${hc2}" stroke-width="2.4" stroke-linecap="round" fill="none"/>`;
  }
  if (mode === 'bleached') {
    return `<path d="M16 26 Q15 30 16 34 L21 34 Q20 29 21 25 Z" fill="${hc2}"/>`
      + `<path d="M48 26 Q49 30 48 34 L43 34 Q44 29 43 25 Z" fill="${hc2}"/>`
      + `<circle cx="32" cy="13" r="2.5" fill="${hc2}"/>`;
  }
  // undertones — colored tips on the side locks
  const tip = length === 'long' ? 54 : length === 'short' ? 38 : 46;
  return `<path d="M15 ${tip - 6} L20 ${tip - 6} L20 ${tip} L15 ${tip} Z" fill="${hc2}"/>`
    + `<path d="M44 ${tip - 6} L49 ${tip - 6} L49 ${tip} L44 ${tip} Z" fill="${hc2}"/>`;
}

// Second-color accents visible from behind (streaks / undertone tips on
// the back hair; bleached patches at the back-hair tips).
function backHairAccentSvg(style, hc2, mode, length) {
  if (!hc2 || mode === 'none') return '';
  const end = hairFallEnd(length);
  if (mode === 'bleached') {
    return `<circle cx="19" cy="${end - 2}" r="2.5" fill="${hc2}"/><circle cx="45" cy="${end - 2}" r="2.5" fill="${hc2}"/>`;
  }
  return `<path d="M21 22 L20 ${end - 4}" stroke="${hc2}" stroke-width="2" stroke-linecap="round" fill="none"/>`
    + `<path d="M43 22 L44 ${end - 4}" stroke="${hc2}" stroke-width="2" stroke-linecap="round" fill="none"/>`;
}

// Big anime eyes with highlights. cx = eye center x, cy = 31.
function eyeSvg(style, ec, cx) {
  const cy = 31;
  switch (style) {
    case 'sharp':
      return `<path d="M${cx - 4} ${cy} Q${cx} ${cy - 4.5} ${cx + 4} ${cy} Q${cx} ${cy + 3} ${cx - 4} ${cy} Z" fill="${ec}" stroke="none"/><ellipse cx="${cx - 0.8}" cy="${cy - 1.4}" rx="1" ry="1.6" fill="#ffffff" stroke="none"/>`;
    case 'sleepy':
      return `<path d="M${cx - 4} ${cy - 1} Q${cx} ${cy - 4} ${cx + 4} ${cy - 1} L${cx + 4} ${cy + 1.5} Q${cx} ${cy + 3.5} ${cx - 4} ${cy + 1.5} Z" fill="${ec}" stroke="none"/><path d="M${cx - 4.5} ${cy - 2} Q${cx} ${cy - 4.5} ${cx + 4.5} ${cy - 2}" fill="none" stroke="#20203a" stroke-width="1.2"/><circle cx="${cx - 1}" cy="${cy}" r="0.8" fill="#ffffff" stroke="none"/>`;
    case 'sparkle':
      return `<path d="M${cx} ${cy - 5} L${cx + 1.2} ${cy - 1.2} L${cx + 5} ${cy} L${cx + 1.2} ${cy + 1.2} L${cx} ${cy + 5} L${cx - 1.2} ${cy + 1.2} L${cx - 5} ${cy} L${cx - 1.2} ${cy - 1.2} Z" fill="${ec}" stroke="none"/><circle cx="${cx}" cy="${cy}" r="1" fill="#ffffff" stroke="none"/>`;
    case 'round':
    default:
      return `<ellipse cx="${cx}" cy="${cy}" rx="3.6" ry="5" fill="${ec}" stroke="none"/><circle cx="${cx - 1.2}" cy="${cy - 1.8}" r="1.3" fill="#ffffff" stroke="none"/><circle cx="${cx + 1.3}" cy="${cy + 2}" r="0.6" fill="#ffffff" stroke="none" opacity=".8"/>`;
  }
}

// ---- tattoos, scars, piercings, accessories, back items (Dec 6, 2026) ----

const TATTOO_INK = '#20203a';
const TATTOO_INK_RED = '#8b2e2e';
function tattooGlyph(glyph, cx, cy, s) {
  // One small distinct glyph per design, drawn at (cx,cy) scaled by s.
  switch (glyph) {
    case 'dragon':
      return `<path d="M${cx - 3 * s} ${cy + 2 * s} Q${cx} ${cy - 3 * s} ${cx + 3 * s} ${cy + 2 * s} Q${cx} ${cy} ${cx - 3 * s} ${cy + 2 * s} Z" fill="${TATTOO_INK}"/><circle cx="${cx + 2 * s}" cy="${cy - 1 * s}" r="${0.7 * s}" fill="#f2d13c"/>`;
    case 'flame':
      return `<path d="M${cx} ${cy - 3.5 * s} Q${cx + 2.5 * s} ${cy} ${cx + 1.5 * s} ${cy + 2.5 * s} Q${cx} ${cy + 3.5 * s} ${cx - 1.5 * s} ${cy + 2.5 * s} Q${cx - 2.5 * s} ${cy} ${cx} ${cy - 3.5 * s} Z" fill="${TATTOO_INK_RED}"/>`;
    case 'rose':
      return `<circle cx="${cx}" cy="${cy}" r="${2.2 * s}" fill="${TATTOO_INK_RED}"/><circle cx="${cx}" cy="${cy}" r="${1 * s}" fill="#f27ba7"/><path d="M${cx - 3 * s} ${cy + 1 * s} Q${cx - 4 * s} ${cy - 2 * s} ${cx - 1 * s} ${cy - 1 * s}" fill="none" stroke="#2e7d4f" stroke-width="${0.9 * s}"/>`;
    case 'skull':
      return `<circle cx="${cx}" cy="${cy - 0.5 * s}" r="${2.4 * s}" fill="${TATTOO_INK}"/><rect x="${cx - 1.4 * s}" y="${cy + 1 * s}" width="${2.8 * s}" height="${1.8 * s}" fill="${TATTOO_INK}"/><circle cx="${cx - 0.9 * s}" cy="${cy - 0.8 * s}" r="${0.6 * s}" fill="#f5f0e6"/><circle cx="${cx + 0.9 * s}" cy="${cy - 0.8 * s}" r="${0.6 * s}" fill="#f5f0e6"/>`;
    case 'star':
      return `<path d="M${cx} ${cy - 3 * s} L${cx + 0.9 * s} ${cy - 0.9 * s} L${cx + 3 * s} ${cy - 0.9 * s} L${cx + 1.5 * s} ${cy + 0.9 * s} L${cx + 2.2 * s} ${cy + 3 * s} L${cx} ${cy + 1.6 * s} L${cx - 2.2 * s} ${cy + 3 * s} L${cx - 1.5 * s} ${cy + 0.9 * s} L${cx - 3 * s} ${cy - 0.9 * s} L${cx - 0.9 * s} ${cy - 0.9 * s} Z" fill="${TATTOO_INK}"/>`;
    case 'snake':
      return `<path d="M${cx - 2.5 * s} ${cy - 2.5 * s} Q${cx + 3 * s} ${cy - 1 * s} ${cx - 2.5 * s} ${cy + 1 * s} Q${cx + 3 * s} ${cy + 2.5 * s} ${cx} ${cy + 3 * s}" fill="none" stroke="${TATTOO_INK}" stroke-width="${1.1 * s}" stroke-linecap="round"/>`;
    case 'moon':
      return `<path d="M${cx + 1 * s} ${cy - 2.5 * s} A${2.8 * s} ${2.8 * s} 0 1 0 ${cx + 1 * s} ${cy + 2.5 * s} A${2.2 * s} ${2.2 * s} 0 1 1 ${cx + 1 * s} ${cy - 2.5 * s} Z" fill="${TATTOO_INK}"/>`;
    case 'anchor':
      return `<circle cx="${cx}" cy="${cy - 2.5 * s}" r="${1 * s}" fill="none" stroke="${TATTOO_INK}" stroke-width="${1 * s}"/><path d="M${cx} ${cy - 1.5 * s} L${cx} ${cy + 3 * s} M${cx - 2.5 * s} ${cy} L${cx + 2.5 * s} ${cy} M${cx - 2.5 * s} ${cy + 3 * s} Q${cx} ${cy + 1 * s} ${cx + 2.5 * s} ${cy + 3 * s}" fill="none" stroke="${TATTOO_INK}" stroke-width="${1 * s}" stroke-linecap="round"/>`;
    case 'bolt':
      return `<path d="M${cx + 0.8 * s} ${cy - 3 * s} L${cx - 1.8 * s} ${cy + 0.5 * s} L${cx - 0.2 * s} ${cy + 0.5 * s} L${cx - 0.8 * s} ${cy + 3 * s} L${cx + 1.8 * s} ${cy - 0.5 * s} L${cx + 0.2 * s} ${cy - 0.5 * s} Z" fill="${TATTOO_INK}"/>`;
    case 'vine':
      return `<path d="M${cx - 2 * s} ${cy + 3 * s} Q${cx - 3 * s} ${cy} ${cx} ${cy - 2 * s} Q${cx + 3 * s} ${cy - 3 * s} ${cx + 2 * s} ${cy}" fill="none" stroke="#2e7d4f" stroke-width="${1 * s}" stroke-linecap="round"/><circle cx="${cx - 1 * s}" cy="${cy - 1 * s}" r="${0.9 * s}" fill="#2e7d4f"/><circle cx="${cx + 1.5 * s}" cy="${cy - 2 * s}" r="${0.9 * s}" fill="#2e7d4f"/>`;
    default:
      return '';
  }
}
function glyphOf(tattooId) {
  if (!tattooId || tattooId === 'none') return null;
  return tattooId.split('-').slice(1).join('-');
}
// Tattoos per location: arms = on both hands, legs = on both shins,
// face = one small mark on the left cheek.
function tattooSvg(location, tattooId) {
  const glyph = glyphOf(tattooId);
  if (!glyph) return '';
  if (location === 'arms') {
    return tattooGlyph(glyph, 15.5, 64, 1) + tattooGlyph(glyph, 48.5, 64, 1);
  }
  if (location === 'legs') {
    return tattooGlyph(glyph, 26, 77, 0.9) + tattooGlyph(glyph, 38, 77, 0.9);
  }
  return tattooGlyph(glyph, 20, 37, 0.9);
}

// Scars: thin faded lines with stitch ticks. Face scars sit on the face;
// arm scars sit on the left sleeve / hand.
function scarSvg(location, scarId) {
  const C = '#c98a7a';
  const S = (d) => `<path d="${d}" fill="none" stroke="${C}" stroke-width="1.1" stroke-linecap="round"/>`;
  if (location === 'face') {
    switch (scarId) {
      case 'brow-slash': return S('M22 24 L28 27') + S('M24 23.5 L24 27.5') + S('M26.5 24.5 L26.5 28');
      case 'cheek-slash': return S('M18 35 L24 41') + S('M20 35.5 L21.5 38') + S('M22 37.5 L23.5 40');
      case 'lip-nick': return S('M35.5 40.5 L37 42') + S('M36 40 L36.5 42.5');
      case 'eye-scar': return S('M39 25 L39 33') + S('M37.5 28 L40.5 28') + S('M37.5 31 L40.5 31');
      default: return '';
    }
  }
  switch (scarId) {
    case 'forearm-slash': return S('M12 60 L19 66') + S('M14 60.5 L15.5 63') + S('M16.5 62.5 L18 65');
    case 'bicep-cut': return S('M13 54 L20 57') + S('M15.5 54 L16.5 57.5');
    case 'knuckle-scars': return S('M13 62 L14 64') + S('M15.5 61.5 L16.5 63.5') + S('M46 62 L47 64') + S('M48.5 61.5 L49.5 63.5');
    default: return '';
  }
}

// Piercings: small silver studs / rings. Belly ring peeks below the shirt
// hem (y ~70) so it reads on the chibi body.
function piercingSvg(piercings) {
  if (!Array.isArray(piercings) || !piercings.length) return '';
  const SILVER = '#d8d8e0';
  const OUT = '#5a5a6e';
  const stud = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${SILVER}" stroke="${OUT}" stroke-width="0.7"/>`;
  const ring = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${SILVER}" stroke-width="1" />`;
  let out = '';
  if (piercings.includes('pierce-brow-left')) out += stud(25, 24.5, 1.1);
  if (piercings.includes('pierce-brow-right')) out += stud(39, 24.5, 1.1);
  if (piercings.includes('pierce-nostril-left')) out += stud(28.8, 36, 0.9);
  if (piercings.includes('pierce-nostril-right')) out += stud(35.2, 36, 0.9);
  if (piercings.includes('pierce-septum')) out += ring(32, 38.5, 1.4);
  if (piercings.includes('pierce-lip')) out += ring(36.5, 41, 1.2);
  if (piercings.includes('pierce-monroe')) out += stud(27.5, 38.5, 1);
  if (piercings.includes('pierce-ear-left')) out += stud(15.5, 30, 1.1);
  if (piercings.includes('pierce-ear-right')) out += stud(48.5, 30, 1.1);
  if (piercings.includes('pierce-belly')) out += ring(32, 70.5, 1.6) + stud(32, 72.2, 0.8);
  return out;
}

// Accessories: round shades over the eyes, wolf ears on the head,
// crescent mark on the forehead.
function accessorySvg(accessory, hc) {
  switch (accessory) {
    case 'round-shades':
      return `<circle cx="25" cy="31" r="4.6" fill="#1d1d2b" stroke="#d8d8e0" stroke-width="1"/><circle cx="39" cy="31" r="4.6" fill="#1d1d2b" stroke="#d8d8e0" stroke-width="1"/><path d="M29.5 30 Q32 28.5 34.5 30" fill="none" stroke="#d8d8e0" stroke-width="1"/><path d="M20.5 30 L17 28" stroke="#d8d8e0" stroke-width="1"/><path d="M43.5 30 L47 28" stroke="#d8d8e0" stroke-width="1"/><circle cx="23.5" cy="29.5" r="1" fill="#ffffff" opacity=".7"/><circle cx="37.5" cy="29.5" r="1" fill="#ffffff" opacity=".7"/>`;
    case 'wolf-ears':
      return `<path d="M20 14 L17 2 L26 9 Z" fill="#c9c9d6" stroke="#20203a" stroke-width="1.5" stroke-linejoin="round"/><path d="M21 11 L19.5 5 L24 8.5 Z" fill="#f27ba7" stroke="none"/><path d="M44 14 L47 2 L38 9 Z" fill="#c9c9d6" stroke="#20203a" stroke-width="1.5" stroke-linejoin="round"/><path d="M43 11 L44.5 5 L40 8.5 Z" fill="#f27ba7" stroke="none"/>`;
    case 'crescent-mark':
      return `<path d="M33.5 14.5 A3 3 0 1 0 33.5 20.5 A2.4 2.4 0 1 1 33.5 14.5 Z" fill="#6b3fa0" stroke="none"/>`;
    default:
      return '';
  }
}

// Back items: swords worn on the back. Front view shows the hilt peeking
// over the shoulder; back view shows the full diagonal blade.
function backItemFrontSvg(backItem) {
  if (backItem === 'moon-fang-blade') {
    return `<path d="M44 12 L50 6" stroke="#8a94b8" stroke-width="3" stroke-linecap="round"/><rect x="42" y="10" width="7" height="3" rx="1" fill="#5a3a1e" transform="rotate(-45 45 11)"/><path d="M50 6 L54 2" stroke="#e8ecff" stroke-width="2.5" stroke-linecap="round"/>`;
  }
  if (backItem === 'broad-blade') {
    return `<path d="M43 13 L49 5" stroke="#8a94b8" stroke-width="4.5" stroke-linecap="round"/><rect x="41" y="11" width="8" height="3.5" rx="1" fill="#3a2a1e" transform="rotate(-45 45 12)"/><path d="M49 5 L53 1" stroke="#e8ecff" stroke-width="3" stroke-linecap="round"/>`;
  }
  return '';
}
function backItemBackSvg(backItem) {
  if (backItem === 'moon-fang-blade') {
    return `<path d="M20 78 L46 16" stroke="#8a94b8" stroke-width="3.5" stroke-linecap="round"/><path d="M46 16 L50 8" stroke="#e8ecff" stroke-width="2.5" stroke-linecap="round"/><rect x="42" y="14" width="9" height="4" rx="1.5" fill="#5a3a1e" transform="rotate(-58 46 16)"/><path d="M20 78 L16 84" stroke="#5a3a1e" stroke-width="3" stroke-linecap="round"/>`;
  }
  if (backItem === 'broad-blade') {
    return `<path d="M18 80 L46 14" stroke="#8a94b8" stroke-width="6" stroke-linecap="round"/><path d="M46 14 L50 6" stroke="#e8ecff" stroke-width="3.5" stroke-linecap="round"/><rect x="41" y="12" width="10" height="4.5" rx="1.5" fill="#3a2a1e" transform="rotate(-58 46 14)"/><path d="M18 80 L14 86" stroke="#3a2a1e" stroke-width="3.5" stroke-linecap="round"/>`;
  }
  return '';
}

// Shirt: torso + sleeves. Chibi torso y 50-69. Bust is female-only and
// tasteful: a modest shape difference in the torso outline (small = slim
// straight torso, big = gently wider chest), never explicit.
function shirtSvg(style, female, bust) {
  const torso = !female
    ? `<rect x="19" y="50" width="26" height="19" rx="5" fill="COLOR"/>`
    : bust === 'big'
      ? `<path d="M18 50 Q17 57 19 61 L20 69 L44 69 L45 61 Q47 57 46 50 Z" fill="COLOR"/>`
      : `<path d="M20 50 L44 50 L42 69 L22 69 Z" fill="COLOR"/>`;
  const sleeves = female
    ? `<rect x="12" y="51" width="7" height="10" rx="3" fill="COLOR"/><rect x="45" y="51" width="7" height="10" rx="3" fill="COLOR"/>`
    : `<rect x="12" y="51" width="7" height="12" rx="3" fill="COLOR"/><rect x="45" y="51" width="7" height="12" rx="3" fill="COLOR"/>`;
  const bustLine = (female && bust === 'big')
    ? `<path d="M21 63 Q32 66 43 63" fill="none" stroke="#20203a" stroke-width="1" opacity=".35"/>`
    : '';
  switch (style) {
    case 'ember-tee':
      return sleeves.replaceAll('COLOR', '#d63c2f') + torso.replaceAll('COLOR', '#d63c2f') + bustLine
        + `<path d="M32 56 Q35 60 32 63 Q29 60 32 56 Z" fill="#f2c230" stroke="none"/><path d="M32 61 Q34 63 32 65 Q30 63 32 61 Z" fill="#f2d13c" stroke="none"/>`;
    case 'moon-tee':
      return sleeves.replaceAll('COLOR', '#2b3a67') + torso.replaceAll('COLOR', '#2b3a67') + bustLine
        + `<path d="M35 53 A6 6 0 1 0 35 63 A4.5 4.5 0 1 1 35 53 Z" fill="#f2d13c" stroke="none"/>`;
    case 'star-hoodie': {
      const hood = `<path d="M21 50 Q32 41 43 50 L43 54 Q32 46 21 54 Z" fill="#6b3fa0"/>`;
      return sleeves.replaceAll('COLOR', '#6b3fa0') + torso.replaceAll('COLOR', '#6b3fa0') + hood + bustLine
        + `<path d="M32 57 L33.2 60.4 L37 60.4 L34 62.6 L35 66 L32 64 L29 66 L30 62.6 L27 60.4 L30.8 60.4 Z" fill="#f2c230" stroke="none"/>`
        + `<line x1="28" y1="52" x2="28" y2="59" stroke="#f2c230" stroke-width="1.5"/><line x1="36" y1="52" x2="36" y2="59" stroke="#f2c230" stroke-width="1.5"/>`;
    }
    case 'royal-jacket':
      return sleeves.replaceAll('COLOR', '#7a1f2b') + torso.replaceAll('COLOR', '#7a1f2b') + bustLine
        + `<path d="M28 50 L32 57 L36 50" fill="none" stroke="#f2c230" stroke-width="2"/>`
        + `<line x1="32" y1="57" x2="32" y2="68" stroke="#f2c230" stroke-width="2"/>`
        + `<circle cx="32" cy="61" r="1.5" fill="#f2c230" stroke="none"/><circle cx="32" cy="66" r="1.5" fill="#f2c230" stroke="none"/>`;
    case 'school-blouse':
      return sleeves.replaceAll('COLOR', '#f5f0e6') + torso.replaceAll('COLOR', '#f5f0e6') + bustLine
        + `<path d="M26 50 L32 56 L38 50 L38 53 L32 58 L26 53 Z" fill="#f5f0e6" stroke="#c9c2b2" stroke-width="1"/>`
        + `<path d="M29 56 L35 56 L33 62 L31 62 Z" fill="#d63c2f" stroke="none"/>`
        + `<line x1="32" y1="58" x2="32" y2="68" stroke="#c9c2b2" stroke-width="1.5"/>`;
    case 'tomboy-tank': {
      const tank = `<path d="M21 50 L43 50 L42 69 L22 69 Z" fill="#2e7d4f"/>`;
      return `<rect x="14" y="51" width="5" height="6" rx="2" fill="#2e7d4f"/><rect x="45" y="51" width="5" height="6" rx="2" fill="#2e7d4f"/>` + tank + bustLine
        + `<line x1="32" y1="53" x2="32" y2="66" stroke="#1d5c38" stroke-width="2"/>`;
    }
    case 'sailor-top':
      return sleeves.replaceAll('COLOR', '#2b3a67') + torso.replaceAll('COLOR', '#f5f0e6') + bustLine
        + `<path d="M20 50 L32 60 L44 50 L44 55 L32 64 L20 55 Z" fill="#2b3a67"/>`
        + `<path d="M29 60 L35 60 L33 64 L31 64 Z" fill="#d63c2f" stroke="none"/>`;
    case 'turtleneck':
      return sleeves.replaceAll('COLOR', '#6b7280') + torso.replaceAll('COLOR', '#6b7280') + bustLine
        + `<rect x="27" y="44" width="10" height="7" rx="2" fill="#4b5563"/>`;
    case 'sleeveless-sweater': {
      const body = `<path d="M21 50 L43 50 L42 69 L22 69 Z" fill="#6b3fa0"/>`;
      return `<rect x="14" y="51" width="5" height="6" rx="2" fill="#6b3fa0"/><rect x="45" y="51" width="5" height="6" rx="2" fill="#6b3fa0"/>` + body + bustLine
        + `<rect x="27" y="44" width="10" height="7" rx="2" fill="#4b3a6e"/>`
        + `<line x1="32" y1="53" x2="32" y2="68" stroke="#4b3a6e" stroke-width="2"/>`;
    }
    case 'crimson-kimono':
      return sleeves.replaceAll('COLOR', '#d63c2f') + torso.replaceAll('COLOR', '#d63c2f') + bustLine
        + `<path d="M32 50 L26 60 L32 68 L38 60 Z" fill="#f5f0e6" stroke="#8b1e1e" stroke-width="1"/>`
        + `<path d="M24 52 L32 58 L40 52" fill="none" stroke="#f5f0e6" stroke-width="1.5"/>`;
    case 'pale-kimono':
      return sleeves.replaceAll('COLOR', '#f5f0e6') + torso.replaceAll('COLOR', '#f5f0e6') + bustLine
        + `<path d="M32 50 L26 60 L32 68 L38 60 Z" fill="#6b3fa0" stroke="#4b3a6e" stroke-width="1"/>`
        + `<path d="M24 52 L32 58 L40 52" fill="none" stroke="#6b3fa0" stroke-width="1.5"/>`;
    case 'plain-tee':
    default:
      return sleeves.replaceAll('COLOR', '#7a8ba8') + torso.replaceAll('COLOR', '#7a8ba8') + bustLine
        + `<line x1="32" y1="53" x2="32" y2="66" stroke="#5d6f8a" stroke-width="2"/>`;
  }
}

// Undershirt: collar + sleeve cuffs peeking out from under the shirt.
function undershirtSvg(style) {
  const colors = { 'plain-undershirt': '#f5f0e6', 'striped-undershirt': '#f5f0e6', 'lace-undershirt': '#f2e6d8' };
  const c = colors[style] || '#f5f0e6';
  const stripes = style === 'striped-undershirt'
    ? `<line x1="28" y1="51" x2="36" y2="51" stroke="#2b6cb0" stroke-width="1.5"/><line x1="28" y1="53.5" x2="36" y2="53.5" stroke="#2b6cb0" stroke-width="1.5"/>` : '';
  const lace = style === 'lace-undershirt'
    ? `<circle cx="29" cy="51" r="1" fill="#d63c2f"/><circle cx="32" cy="52" r="1" fill="#d63c2f"/><circle cx="35" cy="51" r="1" fill="#d63c2f"/>` : '';
  return `<path d="M27 50 L32 55 L37 50 L37 52 L32 57 L27 52 Z" fill="${c}"/>`
    + `<rect x="12" y="59" width="7" height="3" fill="${c}"/><rect x="45" y="59" width="7" height="3" fill="${c}"/>`
    + stripes + lace;
}

// Overshirt: open jacket panels over the shirt (shirt still shows in the
// middle). Long coats fall past the waist; the fur stole is a fluffy collar.
function overshirtSvg(style) {
  switch (style) {
    case 'flannel':
      return `<path d="M19 50 L26 50 L25 69 L19 69 Z" fill="#d63c2f"/><path d="M38 50 L45 50 L45 69 L39 69 Z" fill="#d63c2f"/>`
        + `<path d="M19 56 L26 56 M19 62 L26 62 M38 56 L45 56 M38 62 L45 62" stroke="#8b1e1e" stroke-width="1"/>`
        + `<path d="M26 50 L32 54 L38 50 L38 53 L32 57 L26 53 Z" fill="#d63c2f"/>`;
    case 'drifter-coat':
      return `<path d="M17 50 L25 50 L23 84 L16 84 Z" fill="#d63c2f"/><path d="M39 50 L47 50 L48 84 L41 84 Z" fill="#d63c2f"/>`
        + `<path d="M17 50 L25 50 L25 54 L17 54 Z" fill="#8b1e1e"/><path d="M39 50 L47 50 L47 54 L39 54 Z" fill="#8b1e1e"/>`
        + `<path d="M25 50 L32 56 L39 50 L39 53 L32 59 L25 53 Z" fill="#d63c2f"/>`
        + `<line x1="21" y1="60" x2="21" y2="80" stroke="#f2c230" stroke-width="1"/><line x1="43" y1="60" x2="43" y2="80" stroke="#f2c230" stroke-width="1"/>`;
    case 'fur-stole':
      return `<ellipse cx="32" cy="51" rx="13" ry="5" fill="#f5f0e6"/><circle cx="22" cy="50" r="3" fill="#f5f0e6"/><circle cx="32" cy="49" r="3.5" fill="#f5f0e6"/><circle cx="42" cy="50" r="3" fill="#f5f0e6"/>`;
    case 'long-coat':
      return `<path d="M17 50 L25 50 L23 84 L16 84 Z" fill="#1d1d2b"/><path d="M39 50 L47 50 L48 84 L41 84 Z" fill="#1d1d2b"/>`
        + `<path d="M25 50 L32 56 L39 50 L39 53 L32 59 L25 53 Z" fill="#1d1d2b"/>`
        + `<line x1="32" y1="57" x2="32" y2="68" stroke="#8a94b8" stroke-width="1.5"/>`;
    default:
      return '';
  }
}
function overshirtBackSvg(style) {
  switch (style) {
    case 'flannel':
      return `<path d="M19 50 L26 50 L25 69 L19 69 Z" fill="#d63c2f"/><path d="M38 50 L45 50 L45 69 L39 69 Z" fill="#d63c2f"/><rect x="19" y="50" width="26" height="19" rx="5" fill="#d63c2f" opacity=".35"/>`;
    case 'drifter-coat':
      return `<path d="M17 50 L25 50 L23 84 L16 84 Z" fill="#d63c2f"/><path d="M39 50 L47 50 L48 84 L41 84 Z" fill="#d63c2f"/><rect x="25" y="50" width="14" height="34" rx="3" fill="#d63c2f"/>`;
    case 'fur-stole':
      return `<ellipse cx="32" cy="51" rx="13" ry="5" fill="#f5f0e6"/><circle cx="22" cy="50" r="3" fill="#f5f0e6"/><circle cx="32" cy="49" r="3.5" fill="#f5f0e6"/><circle cx="42" cy="50" r="3" fill="#f5f0e6"/>`;
    case 'long-coat':
      return `<path d="M17 50 L25 50 L23 84 L16 84 Z" fill="#1d1d2b"/><path d="M39 50 L47 50 L48 84 L41 84 Z" fill="#1d1d2b"/><rect x="25" y="50" width="14" height="34" rx="3" fill="#1d1d2b"/>`;
    default:
      return '';
  }
}

// Back of the shirt: same torso, no front details — collar + center seam.
function shirtBackSvg(style, female, bust) {
  const torso = !female
    ? `<rect x="19" y="50" width="26" height="19" rx="5" fill="COLOR"/>`
    : bust === 'big'
      ? `<path d="M18 50 Q17 57 19 61 L20 69 L44 69 L45 61 Q47 57 46 50 Z" fill="COLOR"/>`
      : `<path d="M20 50 L44 50 L42 69 L22 69 Z" fill="COLOR"/>`;
  const sleeves = female
    ? `<rect x="12" y="51" width="7" height="10" rx="3" fill="COLOR"/><rect x="45" y="51" width="7" height="10" rx="3" fill="COLOR"/>`
    : `<rect x="12" y="51" width="7" height="12" rx="3" fill="COLOR"/><rect x="45" y="51" width="7" height="12" rx="3" fill="COLOR"/>`;
  const color = { 'ember-tee': '#d63c2f', 'moon-tee': '#2b3a67', 'star-hoodie': '#6b3fa0', 'royal-jacket': '#7a1f2b', 'school-blouse': '#f5f0e6', 'tomboy-tank': '#2e7d4f', 'sailor-top': '#f5f0e6', 'turtleneck': '#6b7280', 'sleeveless-sweater': '#6b3fa0', 'crimson-kimono': '#d63c2f', 'pale-kimono': '#f5f0e6', 'plain-tee': '#7a8ba8' }[style] || '#7a8ba8';
  const hood = style === 'star-hoodie'
    ? `<path d="M21 50 Q32 42 43 50 L43 54 Q32 47 21 54 Z" fill="#6b3fa0"/>`
    : '';
  const collar = (style === 'turtleneck' || style === 'sleeveless-sweater')
    ? `<rect x="27" y="44" width="10" height="7" rx="2" fill="#4b3a6e"/>` : '';
  return sleeves.replaceAll('COLOR', color) + torso.replaceAll('COLOR', color) + hood + collar
    + `<rect x="28" y="50" width="8" height="3" rx="1" fill="#20203a" stroke="none" opacity=".18"/>`
    + `<line x1="32" y1="54" x2="32" y2="68" stroke="#20203a" stroke-width="1" opacity=".18"/>`;
}

// Pants: two stubby legs, y 69-85. Female legs slightly slimmer.
// Shorts end at y ~76 with skin below.
function pantsSvg(style, female) {
  const w = female ? 7 : 8;
  const x1 = female ? 23 : 22;
  const x2 = 34;
  const y = 69;
  const h = 16;
  const legs = `<rect x="${x1}" y="${y}" width="${w}" height="${h}" fill="COLOR"/><rect x="${x2}" y="${y}" width="${w}" height="${h}" fill="COLOR"/>`;
  switch (style) {
    case 'denim-jeans':
      return legs.replaceAll('COLOR', '#3a5a8c')
        + `<line x1="${x1 + 2}" y1="${y + 4}" x2="${x1 + 2}" y2="${y + h - 4}" stroke="#7ba0d6" stroke-width="1"/>`
        + `<line x1="${x2 + 2}" y1="${y + 4}" x2="${x2 + 2}" y2="${y + h - 4}" stroke="#7ba0d6" stroke-width="1"/>`
        + `<rect x="${x1}" y="${y}" width="16" height="3" fill="#2b4a73" stroke="none"/>`;
    case 'cargo-pants':
      return legs.replaceAll('COLOR', '#6b7a3a')
        + `<rect x="${x1 - 1}" y="${y + 7}" width="6" height="6" rx="1" fill="#55632c"/>`
        + `<rect x="${x2 + 3}" y="${y + 7}" width="6" height="6" rx="1" fill="#55632c"/>`;
    case 'moon-leggings':
      return `<rect x="${x1 + 1}" y="${y}" width="6" height="${h}" fill="#3a2a5a"/><rect x="${x2 + 1}" y="${y}" width="6" height="${h}" fill="#3a2a5a"/>`
        + `<path d="M${x1 + 4} ${y + 6} A3 3 0 1 0 ${x1 + 4} ${y + 12} A2.2 2.2 0 1 1 ${x1 + 4} ${y + 6} Z" fill="#f2d13c" stroke="none"/>`;
    case 'royal-slacks':
      return legs.replaceAll('COLOR', '#23232e')
        + `<line x1="${x1 + 1}" y1="${y}" x2="${x1 + 1}" y2="${y + h}" stroke="#f2c230" stroke-width="1.5"/>`
        + `<line x1="${x2 + 1}" y1="${y}" x2="${x2 + 1}" y2="${y + h}" stroke="#f2c230" stroke-width="1.5"/>`;
    case 'denim-shorts':
      return `<rect x="${x1}" y="${y}" width="${w}" height="8" fill="#3a5a8c"/><rect x="${x2}" y="${y}" width="${w}" height="8" fill="#3a5a8c"/>`
        + `<rect x="${x1}" y="${y}" width="16" height="3" fill="#2b4a73" stroke="none"/>`;
    case 'school-shorts':
      return `<rect x="${x1}" y="${y}" width="${w}" height="8" fill="#2b3a67"/><rect x="${x2}" y="${y}" width="${w}" height="8" fill="#2b3a67"/>`
        + `<line x1="${x1 + 1}" y1="${y + 6}" x2="${x1 + w - 1}" y2="${y + 6}" stroke="#f5f0e6" stroke-width="1"/>`
        + `<line x1="${x2 + 1}" y1="${y + 6}" x2="${x2 + w - 1}" y2="${y + 6}" stroke="#f5f0e6" stroke-width="1"/>`;
    case 'cargo-shorts':
      return `<rect x="${x1}" y="${y}" width="${w}" height="8" fill="#6b7a3a"/><rect x="${x2}" y="${y}" width="${w}" height="8" fill="#6b7a3a"/>`
        + `<rect x="${x1 - 1}" y="${y + 3}" width="5" height="4" rx="1" fill="#55632c"/>`
        + `<rect x="${x2 + 3}" y="${y + 3}" width="5" height="4" rx="1" fill="#55632c"/>`;
    case 'plain-pants':
    default:
      return legs.replaceAll('COLOR', '#3a4a6b');
  }
}

// Skirts (female): replace pants. Bare legs (skin) show below the hem.
function skirtSvg(style, skin) {
  switch (style) {
    case 'pleated-school':
      return `<path d="M22 66 L42 66 L46 82 L18 82 Z" fill="#2b3a67"/>`
        + `<path d="M26 66 L25 82 M32 66 L32 82 M38 66 L39 82" stroke="#1d2c50" stroke-width="1.2"/>`
        + `<rect x="22" y="66" width="20" height="3" fill="#1d2c50"/>`;
    case 'skater-skirt':
      return `<path d="M22 66 L42 66 L48 80 Q32 84 16 80 Z" fill="#f27ba7"/>`
        + `<path d="M24 66 Q23 74 20 80 M32 66 L32 82 M40 66 Q41 74 44 80" stroke="#d65a8a" stroke-width="1"/>`;
    case 'long-skirt':
      return `<path d="M22 66 L42 66 L46 86 L18 86 Z" fill="#6b3fa0"/>`
        + `<path d="M26 66 L25 86 M38 66 L39 86" stroke="#4b3a6e" stroke-width="1.2"/>`;
    case 'denim-skirt':
      return `<path d="M22 66 L42 66 L44 80 L20 80 Z" fill="#3a5a8c"/>`
        + `<line x1="32" y1="66" x2="32" y2="80" stroke="#7ba0d6" stroke-width="1"/>`
        + `<rect x="22" y="66" width="20" height="3" fill="#2b4a73"/>`;
    default:
      return '';
  }
}

// Dresses (female): replace shirt + bottoms. Bodice over the torso, flared
// skirt below. Bare legs (skin) show below the hem.
function dressSvg(style, female, bust) {
  const bodice = `<path d="M20 50 L44 50 L42 66 L22 66 Z" fill="COLOR"/>`;
  switch (style) {
    case 'school-dress':
      return bodice.replaceAll('COLOR', '#f5f0e6')
        + `<path d="M20 50 L32 60 L44 50 L44 55 L32 64 L20 55 Z" fill="#2b3a67"/>`
        + `<path d="M22 66 L42 66 L46 82 L18 82 Z" fill="#2b3a67"/>`
        + `<path d="M26 66 L25 82 M32 66 L32 82 M38 66 L39 82" stroke="#1d2c50" stroke-width="1.2"/>`
        + `<path d="M29 60 L35 60 L33 64 L31 64 Z" fill="#d63c2f" stroke="none"/>`;
    case 'sundress':
      return bodice.replaceAll('COLOR', '#f2d13c')
        + `<path d="M22 66 L42 66 L48 82 Q32 86 16 82 Z" fill="#f2d13c"/>`
        + `<circle cx="28" cy="58" r="2" fill="#f27ba7"/><circle cx="38" cy="56" r="2" fill="#f27ba7"/><circle cx="33" cy="62" r="1.5" fill="#f27ba7"/>`
        + `<path d="M24 50 L26 54 M40 50 L38 54" stroke="#d65a8a" stroke-width="1.5"/>`;
    case 'party-dress':
      return bodice.replaceAll('COLOR', '#6b3fa0')
        + `<path d="M22 66 L42 66 L50 84 Q32 88 14 84 Z" fill="#6b3fa0"/>`
        + `<path d="M20 50 Q32 46 44 50" fill="none" stroke="#f2c230" stroke-width="1.5"/>`
        + `<circle cx="32" cy="58" r="2" fill="#f2c230"/><circle cx="26" cy="62" r="1.2" fill="#f2c230"/><circle cx="38" cy="62" r="1.2" fill="#f2c230"/>`;
    case 'tomboy-overalls':
      return bodice.replaceAll('COLOR', '#3a5a8c')
        + `<rect x="24" y="48" width="4" height="10" fill="#3a5a8c"/><rect x="36" y="48" width="4" height="10" fill="#3a5a8c"/>`
        + `<path d="M22 66 L42 66 L44 80 L20 80 Z" fill="#3a5a8c"/>`
        + `<circle cx="26" cy="58" r="1.5" fill="#f2c230"/><circle cx="38" cy="58" r="1.5" fill="#f2c230"/>`
        + `<rect x="28" y="66" width="8" height="6" rx="1" fill="#2b4a73"/>`;
    default:
      return '';
  }
}
function dressBackSvg(style) {
  const colors = { 'school-dress': '#2b3a67', 'sundress': '#f2d13c', 'party-dress': '#6b3fa0', 'tomboy-overalls': '#3a5a8c' };
  const c = colors[style] || '#7a8ba8';
  return `<path d="M20 50 L44 50 L42 66 L22 66 Z" fill="${c}"/>`
    + `<path d="M22 66 L42 66 L46 82 L18 82 Z" fill="${c}"/>`
    + `<line x1="32" y1="54" x2="32" y2="68" stroke="#20203a" stroke-width="1" opacity=".18"/>`;
}

// Bare legs (skin) for skirts / dresses / shorts — skin stubs y 69-85.
function bareLegsSvg(skin, female) {
  const w = female ? 6 : 7;
  const x1 = female ? 24 : 23;
  return `<rect x="${x1}" y="69" width="${w}" height="16" fill="${skin}"/><rect x="34" y="69" width="${w}" height="16" fill="${skin}"/>`;
}

// Shoes: foot ellipses at cy~87, boots rise to y~76.
function shoesSvg(style) {
  switch (style) {
    case 'sneakers':
      return `<ellipse cx="26" cy="87" rx="7" ry="3.5" fill="#e8e8e8"/><ellipse cx="38" cy="87" rx="7" ry="3.5" fill="#e8e8e8"/><rect x="20" y="85" width="12" height="2" fill="#d63c2f" stroke="none"/><rect x="32" y="85" width="12" height="2" fill="#d63c2f" stroke="none"/>`;
    case 'boots':
      return `<rect x="22" y="76" width="8" height="10" fill="#5a3a1e"/><rect x="34" y="76" width="8" height="10" fill="#5a3a1e"/><ellipse cx="26" cy="87" rx="7" ry="3.5" fill="#5a3a1e"/><ellipse cx="38" cy="87" rx="7" ry="3.5" fill="#5a3a1e"/>`;
    case 'moon-slippers':
      return `<ellipse cx="26" cy="87" rx="7" ry="3.5" fill="#b79ced"/><ellipse cx="38" cy="87" rx="7" ry="3.5" fill="#b79ced"/><circle cx="26" cy="84" r="2" fill="#f2d13c" stroke="none"/><circle cx="38" cy="84" r="2" fill="#f2d13c" stroke="none"/>`;
    case 'royal-boots':
      return `<rect x="22" y="76" width="8" height="10" fill="#1d1d2b"/><rect x="34" y="76" width="8" height="10" fill="#1d1d2b"/><ellipse cx="26" cy="87" rx="7" ry="3.5" fill="#1d1d2b"/><ellipse cx="38" cy="87" rx="7" ry="3.5" fill="#1d1d2b"/><rect x="20" y="85" width="12" height="2" fill="#f2c230" stroke="none"/><rect x="32" y="85" width="12" height="2" fill="#f2c230" stroke="none"/>`;
    case 'mary-janes':
      return `<ellipse cx="26" cy="87" rx="6.5" ry="3.5" fill="#1d1d2b"/><ellipse cx="38" cy="87" rx="6.5" ry="3.5" fill="#1d1d2b"/><rect x="21" y="83" width="10" height="2" fill="#f5f0e6" stroke="none"/><rect x="33" y="83" width="10" height="2" fill="#f5f0e6" stroke="none"/>`;
    case 'combat-boots':
      return `<rect x="21" y="74" width="9" height="12" fill="#23232e"/><rect x="34" y="74" width="9" height="12" fill="#23232e"/><ellipse cx="26" cy="87" rx="7.5" ry="3.5" fill="#23232e"/><ellipse cx="38" cy="87" rx="7.5" ry="3.5" fill="#23232e"/><line x1="25" y1="76" x2="25" y2="84" stroke="#8a94b8" stroke-width="1"/><line x1="39" y1="76" x2="39" y2="84" stroke="#8a94b8" stroke-width="1"/>`;
    case 'plain-shoes':
    default:
      return `<ellipse cx="26" cy="87" rx="7" ry="3.5" fill="#7a2e1d"/><ellipse cx="38" cy="87" rx="7" ry="3.5" fill="#7a2e1d"/>`;
  }
}

// Hats drawn last, over hair. Fit the big chibi head (top y~8).
function hatSvg(style) {
  switch (style) {
    case 'cap':
      return `<path d="M18 22 Q18 8 32 8 Q46 8 46 22 L46 24 L18 24 Z" fill="#d63c2f"/><rect x="18" y="20" width="28" height="4" rx="2" fill="#e8452c"/><rect x="42" y="21" width="12" height="3" rx="1.5" fill="#d63c2f"/>`;
    case 'beanie':
      return `<path d="M18 24 Q18 8 32 8 Q46 8 46 24 L46 26 L18 26 Z" fill="#2e7d4f"/><rect x="18" y="20" width="28" height="5" rx="2" fill="#1d5c38"/><circle cx="32" cy="8" r="3" fill="#f2c230"/>`;
    case 'wide-hat':
      return `<ellipse cx="32" cy="20" rx="19" ry="4.5" fill="#c9a227"/><path d="M21 20 Q21 7 32 7 Q43 7 43 20 Z" fill="#e8c84a"/><rect x="21" y="16" width="22" height="3" fill="#7a1f2b" stroke="none"/>`;
    case 'headband':
      return `<rect x="19" y="17" width="26" height="4.5" rx="2" fill="#d63c2f"/><circle cx="32" cy="19" r="2" fill="#f2c230" stroke="none"/>`;
    case 'bandana':
      return `<path d="M18 22 Q18 9 32 9 Q46 9 46 22 L46 24 L18 24 Z" fill="#d63c2f"/><path d="M18 22 Q32 14 46 22" fill="none" stroke="#8b1e1e" stroke-width="1.5"/><path d="M44 22 L50 30 L46 31 L42 24 Z" fill="#d63c2f"/><circle cx="32" cy="16" r="2" fill="#f2c230" stroke="none"/>`;
    case 'no-hat':
    default:
      return '';
  }
}

// Hats from behind.
function hatBackSvg(style) {
  switch (style) {
    case 'cap':
      return `<path d="M18 22 Q18 8 32 8 Q46 8 46 22 L46 24 L18 24 Z" fill="#d63c2f"/><rect x="26" y="20" width="12" height="3" rx="1.5" fill="#7a1f2b" stroke="none"/>`;
    case 'beanie':
      return `<path d="M18 24 Q18 8 32 8 Q46 8 46 24 L46 26 L18 26 Z" fill="#2e7d4f"/><rect x="18" y="20" width="28" height="5" rx="2" fill="#1d5c38"/><circle cx="32" cy="8" r="3" fill="#f2c230"/>`;
    case 'wide-hat':
      return `<ellipse cx="32" cy="20" rx="19" ry="4.5" fill="#c9a227"/><path d="M21 20 Q21 7 32 7 Q43 7 43 20 Z" fill="#e8c84a"/><rect x="21" y="16" width="22" height="3" fill="#7a1f2b" stroke="none"/>`;
    case 'headband':
      return `<rect x="19" y="17" width="26" height="4.5" rx="2" fill="#d63c2f"/><circle cx="32" cy="19" r="2.5" fill="#7a1f2b" stroke="none"/>`;
    case 'bandana':
      return `<path d="M18 22 Q18 9 32 9 Q46 9 46 22 L46 24 L18 24 Z" fill="#d63c2f"/><path d="M20 22 L14 30 L18 31 L22 24 Z" fill="#d63c2f"/><path d="M44 22 L50 30 L46 31 L42 24 Z" fill="#d63c2f"/>`;
    case 'no-hat':
    default:
      return '';
  }
}

// Hair details visible from behind, on top of the hair-colored head.
function backHeadExtras(style, hc, length) {
  switch (style) {
    case 'spiky':
      return `<path d="M15 30 L12 12 L19 18 L23 8 L27 16 L32 6 L37 16 L41 8 L45 18 L52 12 L49 30 Q46 20 32 20 Q18 20 15 30 Z" fill="${hc}"/>`;
    case 'hero-spikes':
      return `<path d="M14 30 L10 8 L18 16 L22 2 L27 13 L32 0 L37 13 L42 2 L46 16 L54 8 L50 30 Q46 18 32 18 Q18 18 14 30 Z" fill="${hc}"/>`;
    case 'gunslinger':
      return `<path d="M15 30 L12 12 L19 18 L23 8 L27 16 L32 6 L37 16 L41 8 L45 18 L52 12 L49 30 Q46 20 32 20 Q18 20 15 30 Z" fill="${hc}"/>`;
    case 'curly':
      return `<circle cx="20" cy="16" r="5" fill="${hc}"/><circle cx="44" cy="16" r="5" fill="${hc}"/>`;
    case 'afro':
      return `<circle cx="32" cy="17" r="13" fill="${hc}"/><circle cx="20" cy="23" r="6" fill="${hc}"/><circle cx="44" cy="23" r="6" fill="${hc}"/>`;
    case 'mohawk':
      return `<path d="M28 24 L28 4 L32 9 L36 4 L36 24 Q32 18 28 24 Z" fill="${hc}"/>`;
    case 'topknot':
      return `<circle cx="32" cy="8" r="5" fill="${hc}"/>`;
    default:
      return '';
  }
}

export function avatarSvg(avatar) {
  const a = normalize(avatar);
  const female = a.body === 'female';
  const skin = a.skin.hex;
  const hc = hairHex(a);
  const hc2 = hairHex2(a);
  const ec = a.eyeColor.hex;
  const hasDress = a.dress !== 'no-dress';
  const hasSkirt = !hasDress && a.skirt !== 'no-skirt';
  const legs = hasDress || hasSkirt ? bareLegsSvg(skin, female) : pantsSvg(a.pants, female);
  const top = hasDress
    ? dressSvg(a.dress, female, a.bustSize)
    : shirtSvg(a.shirt, female, a.bustSize)
      + undershirtSvg(a.undershirt)
      + overshirtSvg(a.overshirt)
      + (hasSkirt ? skirtSvg(a.skirt, skin) : '');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 96"><g stroke="#20203a" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">`
    + backHair(a.hairStyle, hc, a.hairLength)
    + backHairAccentSvg(a.hairStyle, hc2, a.hairAccent, a.hairLength)
    + backItemBackSvg(a.backItem)
    + legs
    + tattooSvg('legs', a.tattooLegs)
    + shoesSvg(a.shoes)
    + top
    + `<circle cx="15.5" cy="64" r="3.5" fill="${skin}"/><circle cx="48.5" cy="64" r="3.5" fill="${skin}"/>`
    + tattooSvg('arms', a.tattooArms)
    + scarSvg('arms', a.scarArm)
    + `<rect x="29" y="44" width="6" height="6" fill="${skin}"/>`
    + `<g class="av-head">`
    + `<circle cx="15.5" cy="30" r="3" fill="${skin}"/><circle cx="48.5" cy="30" r="3" fill="${skin}"/>`
    + `<circle cx="32" cy="29" r="16.5" fill="${skin}"/>`
    + frontHair(a.hairStyle, hc, a.hairLength)
    + hairAccentSvg(a.hairStyle, hc2, a.hairAccent, a.hairLength)
    + `<g class="av-eyes">` + eyeSvg(a.eyeStyle, ec, 25) + eyeSvg(a.eyeStyle, ec, 39) + `</g>`
    + `<ellipse cx="20.5" cy="37" rx="2.5" ry="1.5" fill="#f2a0a0" stroke="none" opacity=".55"/><ellipse cx="43.5" cy="37" rx="2.5" ry="1.5" fill="#f2a0a0" stroke="none" opacity=".55"/>`
    + `<path d="M29 40 Q32 42.5 35 40" fill="none"/>`
    + tattooSvg('face', a.tattooFace)
    + scarSvg('face', a.scarFace)
    + accessorySvg(a.accessory, hc)
    + piercingSvg(a.piercings)
    + hatSvg(a.hat)
    + `</g>`
    + backItemFrontSvg(a.backItem)
    + `</g></svg>`;
}

// Back view — Pokemon-style trainer back sprite for the battle screen.
// Same avatar, same chibi proportions, seen from behind: hair covers the
// back of the head (hairStyle + hairColor + hairLength, so long hair shows
// down the back), back of the shirt, back of the pants/shoes, hat behind.
export function avatarBackSvg(avatar) {
  const a = normalize(avatar);
  const female = a.body === 'female';
  const skin = a.skin.hex;
  const hc = hairHex(a);
  const hc2 = hairHex2(a);
  const hasDress = a.dress !== 'no-dress';
  const hasSkirt = !hasDress && a.skirt !== 'no-skirt';
  const legs = hasDress || hasSkirt ? bareLegsSvg(skin, female) : pantsSvg(a.pants, female);
  const top = hasDress
    ? dressBackSvg(a.dress)
    : shirtBackSvg(a.shirt, female, a.bustSize)
      + overshirtBackSvg(a.overshirt)
      + (hasSkirt ? skirtSvg(a.skirt, skin) : '');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 96"><g stroke="#20203a" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">`
    + backHair(a.hairStyle, hc, a.hairLength)
    + backHairAccentSvg(a.hairStyle, hc2, a.hairAccent, a.hairLength)
    + legs
    + shoesSvg(a.shoes)
    + top
    + `<circle cx="15.5" cy="64" r="3.5" fill="${skin}"/><circle cx="48.5" cy="64" r="3.5" fill="${skin}"/>`
    + `<rect x="29" y="44" width="6" height="6" fill="${skin}"/>`
    + `<circle cx="32" cy="29" r="16.5" fill="${hc}"/>`
    + backHeadExtras(a.hairStyle, hc, a.hairLength)
    + (a.accessory === 'wolf-ears' ? accessorySvg('wolf-ears', hc) : '')
    + backItemBackSvg(a.backItem)
    + hatBackSvg(a.hat)
    + `</g></svg>`;
}

// ---- creator / dressing-room UI ----

const PIXEL_FONT = `"Press Start 2P","Courier New",ui-monospace,monospace`;

// Themed buttons (Dec 6, 2026 — site rule): wooden SNES buttons with the
// pixel font, gold accents, chunky borders — NEVER a plain pill button
// with a flat RGB background. The global .btn is a 999px pill, so the
// editor styles its own buttons here, scoped to the editor only.
const EDITOR_CSS = `<style>
.av-wrap{max-width:520px;margin:0 auto;padding:10px;font-family:inherit;color:#f5e9c8}
.av-title{text-align:center;font-family:${PIXEL_FONT};font-size:15px;line-height:1.6;letter-spacing:1px;color:#f2c230;margin:4px 0 2px}
.av-sub{text-align:center;font-size:12px;opacity:.85;margin:0 0 10px}
.av-mirror{border:3px solid #c9a227;border-radius:14px;background:radial-gradient(ellipse at 50% 0%,rgba(0,229,255,.22),transparent 60%),radial-gradient(ellipse at 85% 30%,rgba(255,45,149,.18),transparent 55%),linear-gradient(180deg,#141433,#0b1a20 70%,#12082a);padding:14px 10px 8px;text-align:center;box-shadow:inset 0 0 0 2px #5a3a1e,0 4px 0 #5a3a1e,0 0 18px rgba(0,229,255,.25)}
.av-mirror-cap{color:#8ef4ff;text-shadow:0 0 8px rgba(0,229,255,.8)}
@media (max-width:480px){.av-wrap{padding:6px}.av-presets{grid-template-columns:repeat(5,minmax(0,1fr))}.av-preset__art svg{width:30px;height:45px}.av-mirror svg{width:104px;height:156px}.av-opt{min-width:56px}}
.av-mirror svg{width:120px;height:180px;filter:drop-shadow(0 4px 2px rgba(0,0,0,.4))}
.av-mirror-cap{font-size:12px;margin-top:4px}
.av-group{margin:12px 0}
.av-label{font-family:${PIXEL_FONT};font-size:10px;line-height:1.6;font-weight:400;color:#f2c230;margin-bottom:6px;letter-spacing:.5px}
.av-row{display:flex;flex-wrap:wrap;gap:6px}
.av-opt{flex:1 1 auto;min-width:64px;min-height:44px;padding:8px 10px;border-radius:12px;border:3px solid #3d2410;background:linear-gradient(180deg,#8a5a2b,#6b4423);color:#ffe9a8;font-family:${PIXEL_FONT};font-size:10px;line-height:1.5;cursor:pointer;box-shadow:0 3px 0 #2a1808}
.av-opt[aria-pressed="true"]{border-color:#f2c230;background:linear-gradient(180deg,#a06a32,#7a4f24);box-shadow:0 3px 0 #2a1808,0 0 0 2px #f2c230 inset;color:#fff}
.av-opt:disabled{opacity:.55;cursor:not-allowed}
.av-swatch{width:38px;height:38px;min-width:38px;padding:0;border-radius:50%;border:3px solid #3d2410;cursor:pointer;box-shadow:0 2px 0 #2a1808}
.av-swatch[aria-pressed="true"]{border-color:#f2c230;box-shadow:0 2px 0 #2a1808,0 0 0 2px #f2c230}
.av-lock{font-size:11px;display:block;color:#f2c230}
.av-presets{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}
.av-preset{background:linear-gradient(180deg,#8a5a2b,#6b4423);border:3px solid #3d2410;border-radius:12px;padding:4px 2px 3px;cursor:pointer;color:#ffe9a8;font-family:${PIXEL_FONT};font-size:9px;line-height:1.5;box-shadow:0 3px 0 #2a1808}
.av-preset[aria-pressed="true"]{border-color:#f2c230;background:linear-gradient(180deg,#a06a32,#7a4f24);box-shadow:0 3px 0 #2a1808,0 0 0 2px #f2c230 inset}
.av-preset__art svg{width:36px;height:54px;display:block;margin:0 auto}
.av-preset__name{display:block;text-align:center;margin-top:2px}
.av-actions{display:flex;gap:10px;margin-top:16px}
.av-actions .btn{flex:1;min-height:48px;font-size:12px;font-family:${PIXEL_FONT};line-height:1.5;background:linear-gradient(180deg,#8a5a2b,#6b4423);border:3px solid #3d2410;border-radius:12px;color:#ffe9a8;box-shadow:0 3px 0 #2a1808}
.av-ctrl{display:flex;align-items:center;gap:8px;margin-bottom:6px}
.av-arrow{min-width:44px;min-height:36px;padding:6px 10px;border-radius:10px;border:3px solid #3d2410;background:linear-gradient(180deg,#8a5a2b,#6b4423);color:#ffe9a8;font-family:${PIXEL_FONT};font-size:11px;cursor:pointer;box-shadow:0 3px 0 #2a1808}
.av-current{flex:1;text-align:center;font-family:${PIXEL_FONT};font-size:10px;line-height:1.5;color:#fff}
.av-viewall{min-height:36px;padding:6px 10px;border-radius:10px;border:3px solid #3d2410;background:linear-gradient(180deg,#a06a32,#7a4f24);color:#ffe9a8;font-family:${PIXEL_FONT};font-size:10px;line-height:1.5;cursor:pointer;box-shadow:0 3px 0 #2a1808}
.av-color-pick{display:flex;align-items:center;gap:8px;margin-top:8px;font-size:12px}
.av-color-pick input[type="color"]{width:44px;height:36px;padding:2px;border:3px solid #3d2410;border-radius:10px;background:#6b4423;cursor:pointer}
.av-color-clear{min-height:36px;padding:6px 10px;border-radius:10px;border:3px solid #3d2410;background:linear-gradient(180deg,#8a5a2b,#6b4423);color:#ffe9a8;font-family:${PIXEL_FONT};font-size:10px;cursor:pointer;box-shadow:0 3px 0 #2a1808}
.av-enlarge-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.av-enlarge-card{background:linear-gradient(180deg,#8a5a2b,#6b4423);border:3px solid #3d2410;border-radius:12px;padding:8px 4px 6px;cursor:pointer;color:#ffe9a8;font-family:${PIXEL_FONT};font-size:9px;line-height:1.5;box-shadow:0 3px 0 #2a1808;text-align:center}
.av-enlarge-card[aria-pressed="true"]{border-color:#f2c230;box-shadow:0 3px 0 #2a1808,0 0 0 2px #f2c230 inset}
.av-enlarge-card:disabled{opacity:.55;cursor:not-allowed}
.av-enlarge-card__art svg{width:40px;height:60px;display:block;margin:0 auto}
.av-enlarge-card__swatch{width:36px;height:36px;border-radius:50%;border:3px solid #3d2410;margin:0 auto;display:block}
.av-enlarge-card__name{display:block;margin-top:4px}
.av-enlarge-back{margin-bottom:10px}
/* Avatar idle loop + admire moment (Dec 6, 2026) — the same SNES/DS spirit
   as Wren's idle: the mirror avatar bobs gently in a 2.8s loop and blinks
   every ~4s. .av-admire (toggled by a timer in ui.js after enough edits)
   is the Sims-style "look at my own outfit" moment: the avatar leans in
   and glances down at its outfit for 2.6s, then back to idle.
   Transform-only, loop-friendly. */
.av-mirror svg{animation:av-idle-bob 2.8s ease-in-out infinite}
@keyframes av-idle-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
.av-mirror svg .av-eyes{transform-box:fill-box;transform-origin:center;animation:av-blink 4s ease-in-out infinite}
@keyframes av-blink{0%,92%,100%{transform:scaleY(1)}95%,97%{transform:scaleY(.08)}}
.av-mirror svg.av-admire{animation:av-admire-head 2.6s ease-in-out 1}
@keyframes av-admire-head{0%,100%{transform:translateY(0) rotate(0)}25%{transform:translateY(1px) rotate(4deg)}60%{transform:translateY(2px) rotate(5deg)}80%{transform:translateY(0) rotate(2deg)}}
</style>`;

// Parts whose options are Mall-gated clothes (hair / body / tattoos /
// scars / accessories are part of designing your trainer, always pickable;
// piercings are gated by ownership in the wardrobe, checked separately).
const CLOTHING_PARTS = ['shirt', 'pants', 'shoes', 'hat', 'undershirt', 'overshirt', 'skirt', 'dress'];

function pickerRow(part, options, current, avatar, isColor) {
  const btns = options.map((o) => {
    const locked = !isColor && CLOTHING_PARTS.includes(part) && !ownsStyle(avatar, o.id);
    const selected = current === o.id;
    const style = isColor ? ` style="background:${o.hex}"` : '';
    const label = isColor
      ? `<span class="av-lock" style="color:transparent">.</span>`
      : (locked ? `<span class="av-lock">🔒 in the Mall</span>` : '');
    const title = locked ? ` title="${o.name} — available in the Mall"` : ` title="${o.name}"`;
    return `<button type="button" class="av-opt${isColor ? ' av-swatch' : ''}" data-avatar-part="${part}" data-avatar-value="${o.id}" aria-pressed="${selected}"${locked ? ' disabled' : ''}${style}${title}>${isColor ? '' : o.name}${label}</button>`;
  }).join('');
  return `<div class="av-row">${btns}</div>`;
}

// Left/right arrows + current value + "View all" (enlarge) control row
// above each option group. Arrows cycle owned options only, wrapping.
function groupControls(part, options, current, avatar) {
  const currentOpt = options.find((o) => o.id === current) || options[0];
  const currentName = currentOpt ? currentOpt.name : '—';
  return `<div class="av-ctrl"><button type="button" class="av-arrow" data-avatar-cycle="${part}" data-avatar-dir="-1" title="Previous ${part}" aria-label="Previous option">◀</button><span class="av-current">${currentName}</span><button type="button" class="av-arrow" data-avatar-cycle="${part}" data-avatar-dir="1" title="Next ${part}" aria-label="Next option">▶</button><button type="button" class="av-viewall" data-avatar-enlarge="${part}" title="See every ${part} option with a preview">🔍 View all</button></div>`;
}

function groupHtml(g, full) {
  const lockNote = (!g.color && g.options.some((o) => !ownsStyle(full, o.id)))
    ? ' <span style="font-size:11px;color:#f2c230">🔒 = find it in the Mall</span>' : '';
  const controls = g.noCycle ? '' : groupControls(g.part, g.options, g.current, full);
  const extra = g.extra || '';
  return `<div class="av-group"><div class="av-label">${g.label}${lockNote}</div>${controls}${pickerRow(g.part, g.options, g.current, full, !!g.color)}${extra}</div>`;
}

// Fields a preset sets (everything except wardrobe/done, which stay yours,
// and the personal touches — tattoos, scars, piercings, accessories, hair
// accent — which a preset never wipes).
const PRESET_FIELDS = ['body', 'hairStyle', 'hairLength', 'hairColor', 'skin', 'eyeColor', 'eyeStyle', 'bustSize', 'shirt', 'pants', 'shoes', 'hat'];

// Personal touches a preset NEVER wipes (ui.js keeps these from the draft
// when a preset is applied).
export const PRESET_KEEP_FIELDS = ['hairColorCustom', 'hairColor2', 'hairAccent', 'tattooArms', 'tattooLegs', 'tattooFace', 'scarFace', 'scarArm', 'undershirt', 'overshirt', 'skirt', 'dress', 'accessory', 'backItem', 'piercings'];

function presetRow(draft) {
  const btns = AVATAR_PRESETS.map((p) => {
    const isCurrent = PRESET_FIELDS.every((f) => draft[f] === p.avatar[f]);
    return `<button type="button" class="av-preset" data-avatar-preset="${p.id}" aria-pressed="${isCurrent}" title="${p.name} — tap to use this look"><span class="av-preset__art">${avatarSvg(p.avatar)}</span><span class="av-preset__name">${p.name}</span></button>`;
  }).join('');
  return `<div class="av-group"><div class="av-label">⭐ Quick Presets — tap one to start from it (free)</div><div class="av-presets">${btns}</div></div>`;
}

function iconicSetsRow(draft) {
  const btns = ICONIC_SETS.map((s) => {
    const lockedPieces = Object.entries(s.pieces).filter(([part, value]) => {
      if (['shirt', 'pants', 'shoes', 'hat', 'undershirt', 'overshirt', 'skirt', 'dress'].includes(part)) return !ownsStyle(draft, value);
      if (part === 'accessory' || part === 'backItem') return !ownsStyle(draft, value);
      return false;
    }).map(([part]) => part);
    const owned = Object.entries(s.pieces).every(([part, value]) => {
      if (part === 'hairStyle' || part === 'hairColor') return true;
      return ownsStyle(draft, value);
    });
    return `<button type="button" class="av-preset" data-avatar-iconic="${s.id}" aria-pressed="${owned}" title="${s.name} — ${s.blurb}"><span class="av-preset__name">${s.name}</span><span class="av-lock">${lockedPieces.length ? '🔒 ' + lockedPieces.length + ' piece' + (lockedPieces.length === 1 ? '' : 's') + ' in the Mall' : '✓ all pieces owned'}</span></button>`;
  }).join('');
  return `<div class="av-group"><div class="av-label">🌟 Iconic Looks — secret callbacks, sold in the Mall (tap one to wear the pieces you own)</div><div class="av-presets" style="grid-template-columns:repeat(2,1fr)">${btns}</div></div>`;
}

// Enlarge picker: every option for one part as a mini card with a tiny
// live preview (the whole avatar wearing that option), so the player sees
// what it is before picking — e.g. sunglasses on the face.
export function avatarEnlargeHtml(draft, part) {
  const a = normalize(draft);
  const full = (draft && typeof draft === 'object') ? draft : {};
  const PART_META = {
    body: { label: 'Body', options: AVATAR_PARTS.body },
    eyeStyle: { label: 'Eye Style', options: AVATAR_PARTS.eyeStyles },
    hairStyle: { label: 'Hair Style', options: AVATAR_PARTS.hairStyles },
    hairLength: { label: 'Hair Length', options: AVATAR_PARTS.hairLengths },
    hairColor: { label: 'Hair Color', options: HAIR_COLORS, color: true },
    hairColor2: { label: 'Second Hair Color', options: [{ id: 'none', name: 'None', hex: 'transparent' }, ...HAIR_COLORS], color: true },
    hairAccent: { label: 'Hair Accent', options: AVATAR_PARTS.hairAccents },
    skin: { label: 'Skin Tone', options: SKIN_TONES, color: true },
    eyeColor: { label: 'Eye Color', options: EYE_COLORS, color: true },
    tattooArms: { label: 'Arm Tattoo', options: AVATAR_PARTS.tattoos.arms },
    tattooLegs: { label: 'Leg Tattoo', options: AVATAR_PARTS.tattoos.legs },
    tattooFace: { label: 'Face Tattoo', options: AVATAR_PARTS.tattoos.face },
    scarFace: { label: 'Face Scar', options: AVATAR_PARTS.scars.face },
    scarArm: { label: 'Arm Scar', options: AVATAR_PARTS.scars.arms },
    undershirt: { label: 'Undershirt', options: AVATAR_PARTS.undershirts },
    shirt: { label: 'Shirt', options: AVATAR_PARTS.shirts },
    overshirt: { label: 'Overshirt', options: AVATAR_PARTS.overshirts },
    skirt: { label: 'Skirt', options: AVATAR_PARTS.skirts },
    dress: { label: 'Dress', options: AVATAR_PARTS.dresses },
    pants: { label: 'Pants / Shorts', options: AVATAR_PARTS.pants },
    shoes: { label: 'Shoes', options: AVATAR_PARTS.shoes },
    hat: { label: 'Hat', options: AVATAR_PARTS.hats },
    accessory: { label: 'Accessory', options: AVATAR_PARTS.accessories },
    backItem: { label: 'Back Item', options: AVATAR_PARTS.backItems },
    bustSize: { label: 'Bust Size', options: AVATAR_PARTS.bustSizes },
    piercings: { label: 'Piercings', options: AVATAR_PARTS.piercings, multi: true },
  };
  const meta = PART_META[part];
  if (!meta) return '';
  const cards = meta.options.map((o) => {
    const locked = !meta.color && CLOTHING_PARTS.includes(part) && !ownsStyle(full, o.id);
    const lockedPiercing = meta.multi && !ownsPiercing(full, o.id);
    const isCurrent = meta.multi
      ? (a.piercings || []).includes(o.id)
      : (part === 'hairColor' || part === 'skin' || part === 'eyeColor' ? a[part].id === o.id : a[part] === o.id);
    const preview = meta.color
      ? `<span class="av-enlarge-card__swatch" style="background:${o.hex === 'transparent' ? '#3a2a5e' : o.hex}"></span>`
      : (() => {
          const previewDraft = { ...a };
          if (meta.multi) {
            const worn = new Set(a.piercings || []);
            if (worn.has(o.id)) worn.delete(o.id); else worn.add(o.id);
            previewDraft.piercings = [...worn];
          } else if (part === 'hairColor' || part === 'skin' || part === 'eyeColor') {
            previewDraft[part] = o.id;
          } else {
            previewDraft[part] = o.id;
          }
          return `<span class="av-enlarge-card__art">${avatarSvg(previewDraft)}</span>`;
        })();
    const lockLabel = locked ? '🔒 in the Mall' : lockedPiercing ? '🔒 Heavy Metal' : '';
    return `<button type="button" class="av-enlarge-card" data-avatar-enlarge-pick="${part}" data-avatar-value="${o.id}" aria-pressed="${isCurrent}"${(locked || lockedPiercing) ? ' disabled' : ''} title="${o.name}${lockLabel ? ' — ' + lockLabel : ''}">${preview}<span class="av-enlarge-card__name">${o.name}</span>${lockLabel ? `<span class="av-lock">${lockLabel}</span>` : ''}</button>`;
  }).join('');
  return `${EDITOR_CSS}<div class="av-wrap">`
    + `<div class="av-title">🔍 Choose ${meta.label}</div>`
    + `<p class="av-sub">Tap one to try it on — the mirror updates right away.</p>`
    + `<div class="av-mirror">${avatarSvg(a)}<div class="av-mirror-cap">🪞 The Mirror of Beginnings</div></div>`
    + `<p><button type="button" class="btn av-viewall av-enlarge-back" data-avatar-enlarge-back>← Back to the editor</button></p>`
    + `<div class="av-enlarge-grid">${cards}</div>`
    + `</div>`;
}

export function avatarEditorHtml(avatar) {
  const a = normalize(avatar);
  const full = (avatar && typeof avatar === 'object') ? avatar : {};
  const hairColorExtra = `<div class="av-color-pick"><label for="avCustomHair">🎨 Or pick any color:</label><input type="color" id="avCustomHair" data-avatar-color="hairColorCustom" value="${a.hairColorCustom || a.hairColor.hex}">${a.hairColorCustom ? `<button type="button" class="av-color-clear" data-avatar-color-clear="hairColorCustom">Clear custom</button>` : ''}</div>`;
  const groups = [
    { label: '🧍 Body', part: 'body', options: AVATAR_PARTS.body, current: a.body },
    { label: '👀 Eye Style', part: 'eyeStyle', options: AVATAR_PARTS.eyeStyles, current: a.eyeStyle },
    { label: '💇 Hair Style', part: 'hairStyle', options: AVATAR_PARTS.hairStyles, current: a.hairStyle },
    { label: '📏 Hair Length', part: 'hairLength', options: AVATAR_PARTS.hairLengths, current: a.hairLength },
    { label: '🎨 Hair Color', part: 'hairColor', options: HAIR_COLORS, current: a.hairColor.id, color: true, extra: hairColorExtra },
    { label: '🎨 Second Hair Color (undertones / streaks / bleached)', part: 'hairColor2', options: [{ id: 'none', name: 'None', hex: 'transparent' }, ...HAIR_COLORS], current: a.hairColor2, color: true },
    { label: '✨ Hair Accent', part: 'hairAccent', options: AVATAR_PARTS.hairAccents, current: a.hairAccent },
    { label: '🖐️ Skin Tone', part: 'skin', options: SKIN_TONES, current: a.skin.id, color: true },
    { label: '👁️ Eye Color', part: 'eyeColor', options: EYE_COLORS, current: a.eyeColor.id, color: true },
    { label: '🖋️ Arm Tattoo', part: 'tattooArms', options: AVATAR_PARTS.tattoos.arms, current: a.tattooArms },
    { label: '🖋️ Leg Tattoo', part: 'tattooLegs', options: AVATAR_PARTS.tattoos.legs, current: a.tattooLegs },
    { label: '🖋️ Face Tattoo', part: 'tattooFace', options: AVATAR_PARTS.tattoos.face, current: a.tattooFace },
    { label: '🩹 Face Scar', part: 'scarFace', options: AVATAR_PARTS.scars.face, current: a.scarFace },
    { label: '🩹 Arm Scar', part: 'scarArm', options: AVATAR_PARTS.scars.arms, current: a.scarArm },
    ...(a.body === 'female' ? [{ label: '💃 Bust Size', part: 'bustSize', options: AVATAR_PARTS.bustSizes, current: a.bustSize }] : []),
    { label: '👕 Undershirt', part: 'undershirt', options: AVATAR_PARTS.undershirts, current: a.undershirt },
    { label: '👕 Shirt', part: 'shirt', options: AVATAR_PARTS.shirts, current: a.shirt },
    { label: '🧥 Overshirt', part: 'overshirt', options: AVATAR_PARTS.overshirts, current: a.overshirt },
    ...(a.body === 'female' ? [
      { label: '👗 Skirt', part: 'skirt', options: AVATAR_PARTS.skirts, current: a.skirt },
      { label: '👗 Dress', part: 'dress', options: AVATAR_PARTS.dresses, current: a.dress },
    ] : []),
    { label: '👖 Pants / Shorts', part: 'pants', options: AVATAR_PARTS.pants, current: a.pants },
    { label: '👟 Shoes', part: 'shoes', options: AVATAR_PARTS.shoes, current: a.shoes },
    { label: '🎩 Hat', part: 'hat', options: AVATAR_PARTS.hats, current: a.hat },
    { label: '🕶️ Accessory', part: 'accessory', options: AVATAR_PARTS.accessories, current: a.accessory },
    { label: '🗡️ Back Item', part: 'backItem', options: AVATAR_PARTS.backItems, current: a.backItem },
  ];
  const pickers = groups.map((g) => groupHtml(g, full)).join('');
  // Piercings are multi-select toggles (worn list), not a single pick.
  const piercingBtns = AVATAR_PARTS.piercings.map((o) => {
    const owned = ownsPiercing(full, o.id);
    const worn = (a.piercings || []).includes(o.id);
    return `<button type="button" class="av-opt" data-avatar-piercing="${o.id}" aria-pressed="${worn}"${owned ? '' : ' disabled'} title="${o.name}${owned ? '' : ' — buy it at Heavy Metal in the Mall'}">${o.name}${owned ? '' : '<span class="av-lock">🔒 Heavy Metal</span>'}</button>`;
  }).join('');
  const piercingsGroup = `<div class="av-group"><div class="av-label">💎 Piercings <span style="font-size:11px;color:#f2c230">🔒 = buy at Heavy Metal in the Mall</span></div><div class="av-ctrl"><span class="av-current">${(a.piercings || []).length ? (a.piercings || []).length + ' worn' : 'none worn'}</span><button type="button" class="av-viewall" data-avatar-enlarge="piercings" title="See every piercing with a preview">🔍 View all</button></div><div class="av-row">${piercingBtns}</div></div>`;
  return `${EDITOR_CSS}<div class="av-wrap">`
    + `<div class="av-title">✨ Design Your Trainer ✨</div>`
    + `<p class="av-sub">Your avatar battles beside your Oracles. Make it yours!</p>`
    + `<div class="av-mirror">${avatarSvg(a)}<div class="av-mirror-cap">🪞 The Mirror of Beginnings</div></div>`
    + presetRow(full)
    + iconicSetsRow(full)
    + pickers
    + piercingsGroup
    + `<div class="av-actions"><button type="button" class="btn" data-avatar-save>💾 Save Trainer</button><button type="button" class="btn" data-avatar-skip>Skip for now</button></div>`
    + `</div>`;
}
