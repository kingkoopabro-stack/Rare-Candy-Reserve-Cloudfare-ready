// Trainer avatar designer — Oracle battle system, Dec 6, 2026.
// Code-drawn chibi SNES-style avatar, original art, matching trainers.js
// (viewBox 0 0 64 96, flat colors, #20203a outline). SVG only, no images.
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
  hairColor: 'black',
  skin: 'light',
  eyeColor: 'brown',
  shirt: 'plain-tee',
  pants: 'plain-pants',
  shoes: 'plain-shoes',
  hat: 'no-hat',
  wardrobe: [],
  done: false,
};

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
    hairColor: pick(HAIR_COLORS, src.hairColor, 'black'),
    skin: pick(SKIN_TONES, src.skin, 'light'),
    eyeColor: pick(EYE_COLORS, src.eyeColor, 'brown'),
    shirt: pick(AVATAR_PARTS.shirts, src.shirt, 'plain-tee').id,
    pants: pick(AVATAR_PARTS.pants, src.pants, 'plain-pants').id,
    shoes: pick(AVATAR_PARTS.shoes, src.shoes, 'plain-shoes').id,
    hat: pick(AVATAR_PARTS.hats, src.hat, 'no-hat').id,
    wardrobe: Array.isArray(src.wardrobe) ? src.wardrobe : [],
  };
}

// Hair drawn BEHIND the body (long styles fall down the back).
function backHair(style, hc) {
  switch (style) {
    case 'long':
      return `<path d="M19 18 Q16 44 18 64 L24 64 Q22 44 23 24 Z" fill="${hc}"/><path d="M45 18 Q48 44 46 64 L40 64 Q42 44 41 24 Z" fill="${hc}"/>`;
    case 'braid':
      return `<path d="M45 18 Q48 44 46 62 L40 62 Q42 44 41 24 Z" fill="${hc}"/><circle cx="43" cy="52" r="4" fill="${hc}"/><circle cx="43" cy="60" r="4" fill="${hc}"/><circle cx="43" cy="68" r="3" fill="${hc}"/>`;
    case 'curly':
      return `<circle cx="20" cy="22" r="5" fill="${hc}"/><circle cx="44" cy="22" r="5" fill="${hc}"/>`;
    case 'afro':
      return `<circle cx="18" cy="20" r="6" fill="${hc}"/><circle cx="46" cy="20" r="6" fill="${hc}"/>`;
    default:
      return '';
  }
}

// Hair drawn OVER the head (front cap / fringe).
function frontHair(style, hc) {
  switch (style) {
    case 'spiky':
      return `<path d="M19 24 L15 8 L23 14 L27 4 L32 12 L37 4 L41 14 L49 8 L45 24 Z" fill="${hc}"/>`;
    case 'long':
    case 'braid':
      return `<path d="M21 24 Q20 12 32 11 Q44 12 43 24 Q43 16 32 15 Q21 16 21 24 Z" fill="${hc}"/>`;
    case 'curly':
      return `<circle cx="22" cy="14" r="6" fill="${hc}"/><circle cx="32" cy="10" r="7" fill="${hc}"/><circle cx="42" cy="14" r="6" fill="${hc}"/><path d="M21 22 Q32 12 43 22 L43 17 Q32 9 21 17 Z" fill="${hc}"/>`;
    case 'bob':
      return `<path d="M21 26 Q19 11 32 10 Q45 11 43 26 L43 38 L38 38 L39 22 Q38 15 32 15 Q26 15 25 22 L26 38 L21 38 Z" fill="${hc}"/>`;
    case 'ponytail':
      return `<path d="M21 24 Q20 12 32 11 Q44 12 43 24 Q43 16 32 15 Q21 16 21 24 Z" fill="${hc}"/><path d="M42 16 Q52 20 50 32 Q48 40 44 34 Q48 26 42 20 Z" fill="${hc}"/><circle cx="49" cy="22" r="3" fill="${hc}"/>`;
    case 'mohawk':
      return `<path d="M28 18 L28 2 L32 7 L36 2 L36 18 Q32 14 28 18 Z" fill="${hc}"/><path d="M21 22 Q32 12 43 22 L43 17 Q32 9 21 17 Z" fill="${hc}"/>`;
    case 'afro':
      return `<circle cx="32" cy="16" r="13" fill="${hc}"/><circle cx="21" cy="22" r="6" fill="${hc}"/><circle cx="43" cy="22" r="6" fill="${hc}"/>`;
    case 'pixie':
      return `<path d="M21 22 Q32 11 43 22 L43 19 Q32 8 21 19 Z" fill="${hc}"/><path d="M21 20 L26 24 L24 18 Z" fill="${hc}"/><path d="M43 20 L38 24 L40 18 Z" fill="${hc}"/>`;
    case 'topknot':
      return `<path d="M21 24 Q20 12 32 11 Q44 12 43 24 Q43 16 32 15 Q21 16 21 24 Z" fill="${hc}"/><circle cx="32" cy="8" r="5" fill="${hc}"/>`;
    default:
      return `<path d="M21 22 Q32 12 43 22 L43 17 Q32 9 21 17 Z" fill="${hc}"/>`;
  }
}

// Shirt: torso + sleeves. Each style has its own shape/color/accent.
function shirtSvg(style, female) {
  const torso = female
    ? `<path d="M21 38 L43 38 L41 56 L46 68 L18 68 L23 56 Z" fill="COLOR"/>`
    : `<rect x="20" y="38" width="24" height="22" rx="4" fill="COLOR"/>`;
  const sleeves = female
    ? `<rect x="13" y="40" width="7" height="14" rx="3" fill="COLOR"/><rect x="44" y="40" width="7" height="14" rx="3" fill="COLOR"/>`
    : `<rect x="13" y="40" width="7" height="18" rx="3" fill="COLOR"/><rect x="44" y="40" width="7" height="18" rx="3" fill="COLOR"/>`;
  switch (style) {
    case 'ember-tee':
      return sleeves.replaceAll('COLOR', '#d63c2f') + torso.replaceAll('COLOR', '#d63c2f')
        + `<path d="M32 46 Q35 50 32 54 Q29 50 32 46 Z" fill="#f2c230" stroke="none"/><path d="M32 52 Q34 54 32 56 Q30 54 32 52 Z" fill="#f2d13c" stroke="none"/>`;
    case 'moon-tee':
      return sleeves.replaceAll('COLOR', '#2b3a67') + torso.replaceAll('COLOR', '#2b3a67')
        + `<path d="M35 44 A6 6 0 1 0 35 56 A4.5 4.5 0 1 1 35 44 Z" fill="#f2d13c" stroke="none"/>`;
    case 'star-hoodie': {
      const hood = `<path d="M22 38 Q32 28 42 38 L42 42 Q32 34 22 42 Z" fill="#6b3fa0"/>`;
      return sleeves.replaceAll('COLOR', '#6b3fa0') + torso.replaceAll('COLOR', '#6b3fa0') + hood
        + `<path d="M32 45 L33.5 49 L38 49 L34.5 51.5 L35.8 55.5 L32 53 L28.2 55.5 L29.5 51.5 L26 49 L30.5 49 Z" fill="#f2c230" stroke="none"/>`
        + `<line x1="28" y1="40" x2="28" y2="48" stroke="#f2c230" stroke-width="1.5"/><line x1="36" y1="40" x2="36" y2="48" stroke="#f2c230" stroke-width="1.5"/>`;
    }
    case 'royal-jacket':
      return sleeves.replaceAll('COLOR', '#7a1f2b') + torso.replaceAll('COLOR', '#7a1f2b')
        + `<path d="M28 38 L32 46 L36 38" fill="none" stroke="#f2c230" stroke-width="2"/>`
        + `<line x1="32" y1="46" x2="32" y2="60" stroke="#f2c230" stroke-width="2"/>`
        + `<circle cx="32" cy="50" r="1.5" fill="#f2c230" stroke="none"/><circle cx="32" cy="56" r="1.5" fill="#f2c230" stroke="none"/>`;
    case 'plain-tee':
    default:
      return sleeves.replaceAll('COLOR', '#7a8ba8') + torso.replaceAll('COLOR', '#7a8ba8')
        + `<line x1="32" y1="40" x2="32" y2="58" stroke="#5d6f8a" stroke-width="2"/>`;
  }
}

// Pants: two legs. Female legs slightly slimmer.
function pantsSvg(style, female) {
  const w = female ? 7 : 8;
  const x1 = female ? 23 : 22;
  const x2 = female ? 34 : 34;
  const y = female ? 68 : 62;
  const h = female ? 18 : 24;
  const legs = `<rect x="${x1}" y="${y}" width="${w}" height="${h}" fill="COLOR"/><rect x="${x2}" y="${y}" width="${w}" height="${h}" fill="COLOR"/>`;
  switch (style) {
    case 'denim-jeans':
      return legs.replaceAll('COLOR', '#3a5a8c')
        + `<line x1="${x1 + 2}" y1="${y + 4}" x2="${x1 + 2}" y2="${y + h - 4}" stroke="#7ba0d6" stroke-width="1"/>`
        + `<line x1="${x2 + 2}" y1="${y + 4}" x2="${x2 + 2}" y2="${y + h - 4}" stroke="#7ba0d6" stroke-width="1"/>`
        + `<rect x="${x1}" y="${y}" width="16" height="3" fill="#2b4a73" stroke="none"/>`;
    case 'cargo-pants':
      return legs.replaceAll('COLOR', '#6b7a3a')
        + `<rect x="${x1 - 1}" y="${y + 8}" width="6" height="6" rx="1" fill="#55632c"/>`
        + `<rect x="${x2 + 3}" y="${y + 8}" width="6" height="6" rx="1" fill="#55632c"/>`;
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

// Shoes: foot ellipses at y~89.
function shoesSvg(style) {
  switch (style) {
    case 'sneakers':
      return `<ellipse cx="26" cy="89" rx="7" ry="4" fill="#e8e8e8"/><ellipse cx="38" cy="89" rx="7" ry="4" fill="#e8e8e8"/><rect x="20" y="87" width="12" height="2" fill="#d63c2f" stroke="none"/><rect x="32" y="87" width="12" height="2" fill="#d63c2f" stroke="none"/>`;
    case 'boots':
      return `<rect x="22" y="78" width="8" height="10" fill="#5a3a1e"/><rect x="34" y="78" width="8" height="10" fill="#5a3a1e"/><ellipse cx="26" cy="89" rx="7" ry="4" fill="#5a3a1e"/><ellipse cx="38" cy="89" rx="7" ry="4" fill="#5a3a1e"/>`;
    case 'moon-slippers':
      return `<ellipse cx="26" cy="89" rx="7" ry="4" fill="#b79ced"/><ellipse cx="38" cy="89" rx="7" ry="4" fill="#b79ced"/><circle cx="26" cy="86" r="2" fill="#f2d13c" stroke="none"/><circle cx="38" cy="86" r="2" fill="#f2d13c" stroke="none"/>`;
    case 'royal-boots':
      return `<rect x="22" y="78" width="8" height="10" fill="#1d1d2b"/><rect x="34" y="78" width="8" height="10" fill="#1d1d2b"/><ellipse cx="26" cy="89" rx="7" ry="4" fill="#1d1d2b"/><ellipse cx="38" cy="89" rx="7" ry="4" fill="#1d1d2b"/><rect x="20" y="87" width="12" height="2" fill="#f2c230" stroke="none"/><rect x="32" y="87" width="12" height="2" fill="#f2c230" stroke="none"/>`;
    case 'plain-shoes':
    default:
      return `<ellipse cx="26" cy="89" rx="7" ry="4" fill="#7a2e1d"/><ellipse cx="38" cy="89" rx="7" ry="4" fill="#7a2e1d"/>`;
  }
}

// Hats drawn last, over hair.
function hatSvg(style) {
  switch (style) {
    case 'cap':
      return `<path d="M20 20 Q20 10 32 10 Q44 10 44 20 L44 22 L20 22 Z" fill="#d63c2f"/><rect x="20" y="19" width="24" height="4" rx="2" fill="#e8452c"/><rect x="40" y="20" width="12" height="3" rx="1.5" fill="#d63c2f"/>`;
    case 'beanie':
      return `<path d="M20 22 Q20 9 32 9 Q44 9 44 22 L44 24 L20 24 Z" fill="#2e7d4f"/><rect x="20" y="19" width="24" height="5" rx="2" fill="#1d5c38"/><circle cx="32" cy="9" r="3" fill="#f2c230"/>`;
    case 'wide-hat':
      return `<ellipse cx="32" cy="20" rx="18" ry="4" fill="#c9a227"/><path d="M22 20 Q22 8 32 8 Q42 8 42 20 Z" fill="#e8c84a"/><rect x="22" y="16" width="20" height="3" fill="#7a1f2b" stroke="none"/>`;
    case 'headband':
      return `<rect x="21" y="17" width="22" height="4" rx="2" fill="#d63c2f"/><circle cx="32" cy="19" r="2" fill="#f2c230" stroke="none"/>`;
    case 'no-hat':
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
  const handY = female ? 56 : 60;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 96"><g stroke="#20203a" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">`
    + backHair(a.hairStyle, hc)
    + pantsSvg(a.pants, female)
    + shoesSvg(a.shoes)
    + shirtSvg(a.shirt, female)
    + (female ? `<rect x="20" y="56" width="24" height="4" fill="#5a3a1e" stroke="none"/>` : `<rect x="20" y="58" width="24" height="4" fill="#5a3a1e" stroke="none"/>`)
    + `<circle cx="16" cy="${handY}" r="4" fill="${skin}"/><circle cx="48" cy="${handY}" r="4" fill="${skin}"/>`
    + `<circle cx="32" cy="27" r="11" fill="${skin}"/>`
    + frontHair(a.hairStyle, hc)
    + `<circle cx="27" cy="28" r="2" fill="${ec}" stroke="none"/><circle cx="37" cy="28" r="2" fill="${ec}" stroke="none"/>`
    + `<circle cx="27.7" cy="27.3" r="0.7" fill="#ffffff" stroke="none"/><circle cx="37.7" cy="27.3" r="0.7" fill="#ffffff" stroke="none"/>`
    + `<path d="M29 33 Q32 35 35 33" fill="none"/>`
    + hatSvg(a.hat)
    + `</g></svg>`;
}

// ---- creator / dressing-room UI ----

const EDITOR_CSS = `<style>
.av-wrap{max-width:520px;margin:0 auto;padding:10px;font-family:inherit;color:#f5e9c8}
.av-title{text-align:center;font-size:20px;letter-spacing:1px;color:#f2c230;margin:4px 0 2px}
.av-sub{text-align:center;font-size:12px;opacity:.85;margin:0 0 10px}
.av-mirror{border:3px solid #c9a227;border-radius:14px;background:linear-gradient(#2a4a2a,#1d3a24);padding:14px 10px 8px;text-align:center;box-shadow:inset 0 0 0 2px #5a3a1e,0 4px 0 #5a3a1e}
.av-mirror svg{width:120px;height:180px;filter:drop-shadow(0 4px 2px rgba(0,0,0,.4))}
.av-mirror-cap{font-size:12px;color:#bfe3b0;margin-top:4px}
.av-group{margin:12px 0}
.av-label{font-size:13px;font-weight:700;color:#f2c230;margin-bottom:6px;letter-spacing:.5px}
.av-row{display:flex;flex-wrap:wrap;gap:6px}
.av-opt{flex:1 1 auto;min-width:64px;min-height:38px;padding:7px 10px;border-radius:10px;border:2px solid #5a3a1e;background:#2a2a3a;color:#f5e9c8;font-size:13px;cursor:pointer}
.av-opt[aria-pressed="true"]{border-color:#f2c230;background:#4a3a1e;box-shadow:0 0 0 2px #f2c230 inset}
.av-opt:disabled{opacity:.55;cursor:not-allowed}
.av-swatch{width:38px;height:38px;min-width:38px;padding:0;border-radius:50%;border:2px solid #5a3a1e;cursor:pointer}
.av-swatch[aria-pressed="true"]{border-color:#f2c230;box-shadow:0 0 0 2px #f2c230}
.av-lock{font-size:11px;display:block;color:#f2c230}
.av-actions{display:flex;gap:10px;margin-top:16px}
.av-actions .btn{flex:1;min-height:46px;font-size:16px}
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

export function avatarEditorHtml(avatar) {
  const a = normalize(avatar);
  const full = (avatar && typeof avatar === 'object') ? avatar : {};
  const groups = [
    { label: '🧍 Body', part: 'body', options: AVATAR_PARTS.body, current: a.body },
    { label: '💇 Hair Style', part: 'hairStyle', options: AVATAR_PARTS.hairStyles, current: a.hairStyle },
    { label: '🎨 Hair Color', part: 'hairColor', options: HAIR_COLORS, current: a.hairColor.id, color: true },
    { label: '🖐️ Skin Tone', part: 'skin', options: SKIN_TONES, current: a.skin.id, color: true },
    { label: '👁️ Eye Color', part: 'eyeColor', options: EYE_COLORS, current: a.eyeColor.id, color: true },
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
    + pickers
    + `<div class="av-actions"><button type="button" class="btn" data-avatar-save>💾 Save Trainer</button><button type="button" class="btn" data-avatar-skip>Skip for now</button></div>`
    + `</div>`;
}
