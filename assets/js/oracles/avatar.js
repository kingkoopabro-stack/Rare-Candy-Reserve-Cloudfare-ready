// Trainer avatar designer — Oracle battle system, Dec 6, 2026.
// Code-drawn CHIBI cute-anime avatar (big round head ~half the height,
// big anime eyes with highlights, short cute body, stubby legs), original
// art, matching trainers.js. SVG only, no images.
// Chibi geometry (viewBox 0 0 64 96): head circle (32,29) r=16.5, torso
// y 50-69, legs y 69-85, shoes y ~87. Front view = avatarSvg, back view
// (Pokemon-style trainer back sprite for battle) = avatarBackSvg.
// Shared part ids are the contract with the Mall (mall.js) — do not rename.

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
  shirts: [
    { id: 'plain-tee', name: 'Plain Tee' },
    { id: 'ember-tee', name: 'Ember Tee' },
    { id: 'moon-tee', name: 'Moon Tee' },
    { id: 'star-hoodie', name: 'Star Hoodie' },
    { id: 'royal-jacket', name: 'Royal Jacket' },
  ],
  pants: [
    { id: 'plain-pants', name: 'Plain Pants' },
    { id: 'denim-jeans', name: 'Denim Jeans' },
    { id: 'cargo-pants', name: 'Cargo Pants' },
    { id: 'moon-leggings', name: 'Moon Leggings' },
    { id: 'royal-slacks', name: 'Royal Slacks' },
  ],
  shoes: [
    { id: 'plain-shoes', name: 'Plain Shoes' },
    { id: 'sneakers', name: 'Sneakers' },
    { id: 'boots', name: 'Boots' },
    { id: 'moon-slippers', name: 'Moon Slippers' },
    { id: 'royal-boots', name: 'Royal Boots' },
  ],
  hats: [
    { id: 'no-hat', name: 'No Hat' },
    { id: 'cap', name: 'Cap' },
    { id: 'beanie', name: 'Beanie' },
    { id: 'wide-hat', name: 'Wide Hat' },
    { id: 'headband', name: 'Headband' },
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
  skin: 'light',
  eyeColor: 'brown',
  eyeStyle: 'round',
  bustSize: 'small',
  shirt: 'plain-tee',
  pants: 'plain-pants',
  shoes: 'plain-shoes',
  hat: 'no-hat',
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

// Styles every player owns from the start — everything else comes from the Mall.
export const DEFAULT_STYLES = ['plain-tee', 'plain-pants', 'plain-shoes', 'no-hat'];

export function createAvatarState() {
  return { ...DEFAULT_AVATAR, wardrobe: [...DEFAULT_AVATAR.wardrobe] };
}

export function ownsStyle(avatar, styleId) {
  if (DEFAULT_STYLES.includes(styleId)) return true;
  const wardrobe = (avatar && Array.isArray(avatar.wardrobe)) ? avatar.wardrobe : [];
  return wardrobe.includes(styleId);
}

export function isAvatarDone(avatar) {
  return !!(avatar && avatar.done === true);
}

// ---- internal helpers ----

function pick(list, id, fallbackId) {
  return list.find((e) => e.id === id) || list.find((e) => e.id === fallbackId) || list[0];
}

function normalize(a) {
  const src = (a && typeof a === 'object') ? a : {};
  return {
    body: pick(AVATAR_PARTS.body, src.body, 'male').id,
    hairStyle: pick(AVATAR_PARTS.hairStyles, src.hairStyle, 'spiky').id,
    hairLength: pick(AVATAR_PARTS.hairLengths, src.hairLength, 'medium').id,
    hairColor: pick(HAIR_COLORS, src.hairColor, 'black'),
    skin: pick(SKIN_TONES, src.skin, 'light'),
    eyeColor: pick(EYE_COLORS, src.eyeColor, 'brown'),
    eyeStyle: pick(AVATAR_PARTS.eyeStyles, src.eyeStyle, 'round').id,
    bustSize: pick(AVATAR_PARTS.bustSizes, src.bustSize, 'small').id,
    shirt: pick(AVATAR_PARTS.shirts, src.shirt, 'plain-tee').id,
    pants: pick(AVATAR_PARTS.pants, src.pants, 'plain-pants').id,
    shoes: pick(AVATAR_PARTS.shoes, src.shoes, 'plain-shoes').id,
    hat: pick(AVATAR_PARTS.hats, src.hat, 'no-hat').id,
    wardrobe: Array.isArray(src.wardrobe) ? src.wardrobe : [],
  };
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
    default:
      return fringe;
  }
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
    case 'plain-tee':
    default:
      return sleeves.replaceAll('COLOR', '#7a8ba8') + torso.replaceAll('COLOR', '#7a8ba8') + bustLine
        + `<line x1="32" y1="53" x2="32" y2="66" stroke="#5d6f8a" stroke-width="2"/>`;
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
  const color = { 'ember-tee': '#d63c2f', 'moon-tee': '#2b3a67', 'star-hoodie': '#6b3fa0', 'royal-jacket': '#7a1f2b', 'plain-tee': '#7a8ba8' }[style] || '#7a8ba8';
  const hood = style === 'star-hoodie'
    ? `<path d="M21 50 Q32 42 43 50 L43 54 Q32 47 21 54 Z" fill="#6b3fa0"/>`
    : '';
  return sleeves.replaceAll('COLOR', color) + torso.replaceAll('COLOR', color) + hood
    + `<rect x="28" y="50" width="8" height="3" rx="1" fill="#20203a" stroke="none" opacity=".18"/>`
    + `<line x1="32" y1="54" x2="32" y2="68" stroke="#20203a" stroke-width="1" opacity=".18"/>`;
}

// Pants: two stubby legs, y 69-85. Female legs slightly slimmer.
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
    case 'plain-pants':
    default:
      return legs.replaceAll('COLOR', '#3a4a6b');
  }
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
  const hc = a.hairColor.hex;
  const ec = a.eyeColor.hex;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 96"><g stroke="#20203a" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">`
    + backHair(a.hairStyle, hc, a.hairLength)
    + pantsSvg(a.pants, female)
    + shoesSvg(a.shoes)
    + shirtSvg(a.shirt, female, a.bustSize)
    + `<circle cx="15.5" cy="64" r="3.5" fill="${skin}"/><circle cx="48.5" cy="64" r="3.5" fill="${skin}"/>`
    + `<rect x="29" y="44" width="6" height="6" fill="${skin}"/>`
    + `<circle cx="15.5" cy="30" r="3" fill="${skin}"/><circle cx="48.5" cy="30" r="3" fill="${skin}"/>`
    + `<circle cx="32" cy="29" r="16.5" fill="${skin}"/>`
    + frontHair(a.hairStyle, hc, a.hairLength)
    + eyeSvg(a.eyeStyle, ec, 25)
    + eyeSvg(a.eyeStyle, ec, 39)
    + `<ellipse cx="20.5" cy="37" rx="2.5" ry="1.5" fill="#f2a0a0" stroke="none" opacity=".55"/><ellipse cx="43.5" cy="37" rx="2.5" ry="1.5" fill="#f2a0a0" stroke="none" opacity=".55"/>`
    + `<path d="M29 40 Q32 42.5 35 40" fill="none"/>`
    + hatSvg(a.hat)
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
  const hc = a.hairColor.hex;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 96"><g stroke="#20203a" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">`
    + backHair(a.hairStyle, hc, a.hairLength)
    + pantsSvg(a.pants, female)
    + shoesSvg(a.shoes)
    + shirtBackSvg(a.shirt, female, a.bustSize)
    + `<circle cx="15.5" cy="64" r="3.5" fill="${skin}"/><circle cx="48.5" cy="64" r="3.5" fill="${skin}"/>`
    + `<rect x="29" y="44" width="6" height="6" fill="${skin}"/>`
    + `<circle cx="32" cy="29" r="16.5" fill="${hc}"/>`
    + backHeadExtras(a.hairStyle, hc, a.hairLength)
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
.av-mirror{border:3px solid #c9a227;border-radius:14px;background:linear-gradient(#2a4a2a,#1d3a24);padding:14px 10px 8px;text-align:center;box-shadow:inset 0 0 0 2px #5a3a1e,0 4px 0 #5a3a1e}
.av-mirror svg{width:120px;height:180px;filter:drop-shadow(0 4px 2px rgba(0,0,0,.4))}
.av-mirror-cap{font-size:12px;color:#bfe3b0;margin-top:4px}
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
</style>`;

function pickerRow(part, options, current, avatar, isColor) {
  // Only CLOTHES are Mall-gated (Dec 6, 2026 — coordinator fix): hair
  // styles and body types are part of designing your trainer, always
  // pickable. Before this fix every hair style was locked (ownsStyle
  // only knows the 4 default clothes) with no way to buy one — the Mall
  // sells clothes, not hair — so the creator offered no real choice.
  const CLOTHING_PARTS = ['shirt', 'pants', 'shoes', 'hat'];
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

// Fields a preset sets (everything except wardrobe/done, which stay yours).
const PRESET_FIELDS = ['body', 'hairStyle', 'hairLength', 'hairColor', 'skin', 'eyeColor', 'eyeStyle', 'bustSize', 'shirt', 'pants', 'shoes', 'hat'];

function presetRow(draft) {
  const btns = AVATAR_PRESETS.map((p) => {
    const isCurrent = PRESET_FIELDS.every((f) => draft[f] === p.avatar[f]);
    return `<button type="button" class="av-preset" data-avatar-preset="${p.id}" aria-pressed="${isCurrent}" title="${p.name} — tap to use this look"><span class="av-preset__art">${avatarSvg(p.avatar)}</span><span class="av-preset__name">${p.name}</span></button>`;
  }).join('');
  return `<div class="av-group"><div class="av-label">⭐ Quick Presets — tap one to start from it (free)</div><div class="av-presets">${btns}</div></div>`;
}

export function avatarEditorHtml(avatar) {
  const a = normalize(avatar);
  const full = (avatar && typeof avatar === 'object') ? avatar : {};
  const groups = [
    { label: '🧍 Body', part: 'body', options: AVATAR_PARTS.body, current: a.body },
    { label: '👀 Eye Style', part: 'eyeStyle', options: AVATAR_PARTS.eyeStyles, current: a.eyeStyle },
    { label: '💇 Hair Style', part: 'hairStyle', options: AVATAR_PARTS.hairStyles, current: a.hairStyle },
    { label: '📏 Hair Length', part: 'hairLength', options: AVATAR_PARTS.hairLengths, current: a.hairLength },
    { label: '🎨 Hair Color', part: 'hairColor', options: HAIR_COLORS, current: a.hairColor.id, color: true },
    { label: '🖐️ Skin Tone', part: 'skin', options: SKIN_TONES, current: a.skin.id, color: true },
    { label: '👁️ Eye Color', part: 'eyeColor', options: EYE_COLORS, current: a.eyeColor.id, color: true },
    ...(a.body === 'female' ? [{ label: '💃 Bust Size', part: 'bustSize', options: AVATAR_PARTS.bustSizes, current: a.bustSize }] : []),
    { label: '👕 Shirt', part: 'shirt', options: AVATAR_PARTS.shirts, current: a.shirt },
    { label: '👖 Pants', part: 'pants', options: AVATAR_PARTS.pants, current: a.pants },
    { label: '👟 Shoes', part: 'shoes', options: AVATAR_PARTS.shoes, current: a.shoes },
    { label: '🎩 Hat', part: 'hat', options: AVATAR_PARTS.hats, current: a.hat },
  ];
  const pickers = groups.map((g) => {
    const lockNote = (!g.color && g.options.some((o) => !ownsStyle(full, o.id)))
      ? ' <span style="font-size:11px;color:#f2c230">🔒 = find it in the Mall</span>' : '';
    return `<div class="av-group"><div class="av-label">${g.label}${lockNote}</div>${pickerRow(g.part, g.options, g.current, full, !!g.color)}</div>`;
  }).join('');
  return `${EDITOR_CSS}<div class="av-wrap">`
    + `<div class="av-title">✨ Design Your Trainer ✨</div>`
    + `<p class="av-sub">Your avatar battles beside your Oracles. Make it yours!</p>`
    + `<div class="av-mirror">${avatarSvg(a)}<div class="av-mirror-cap">🪞 The Mirror of Beginnings</div></div>`
    + presetRow(full)
    + pickers
    + `<div class="av-actions"><button type="button" class="btn" data-avatar-save>💾 Save Trainer</button><button type="button" class="btn" data-avatar-skip>Skip for now</button></div>`
    + `</div>`;
}
