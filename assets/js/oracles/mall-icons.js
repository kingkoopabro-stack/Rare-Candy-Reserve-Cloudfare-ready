// Oracles — Mall icons + shop scenes (pure SVG strings, no DOM, no images).
// Product pictures: mallItemIcon(item) — a small inline SVG per item.
// Shop pictures: mallShopSceneSvg(shopId) — a larger storefront/interior
// scene per shop, in the rain-slicked neon alley look of the walk-in.
// All art is original and code-drawn (bandwidth rule — no images, no
// trademarked art/names). Flat colors, readable at small size; any
// animation is CSS transforms only (the scenes themselves are static).
// Icon approach: each new MALL_ITEMS entry carries `icon: '<item id>'`;
// this module resolves it through MALL_ITEM_ICONS, falling back to a
// generic shape per slot for the older cosmetics that have no icon field
// yet. The coordinator wires mallItemIcon into the shop cards (picture
// next to every name + price — no bare name + price rows) and
// mallShopSceneSvg into the shop view (the selected shop's picture,
// shown prominently), so a shop feels like a place you walk into, not a
// catalog you read. Sign text reuses the shared #glow filter + .neon
// class exactly like mallFacadeSvg in mall-walkin-scenes.js (ui.js
// injects MALL_WALKIN_DEFS_SVG when the Mall renders).

import { getShop, getMallItem } from './data/mall.js';
import { MALL_SHOP_SIGNS } from './mall-walkin-scenes.js';

// ---------- tiny helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function iconSvg(inner, label) {
  return '<svg viewBox="0 0 48 48" role="img" aria-label="' + esc(label) + '">' + inner + '</svg>';
}

// ---------- product icon builders (48x48) ----------

// Potion bottle: cork + neck + round body, liquid color, glass highlight.
function potionIcon(liquid, label, deco) {
  return iconSvg(
    '<rect x="20" y="3" width="8" height="7" rx="2" fill="#a9743f"/>'
    + '<rect x="19" y="9" width="10" height="9" fill="' + liquid + '"/>'
    + '<circle cx="24" cy="30" r="11" fill="' + liquid + '"/>'
    + '<ellipse cx="19.5" cy="28" rx="2.5" ry="5" fill="#fff" opacity=".45"/>'
    + '<circle cx="28" cy="30" r="1.6" fill="#fff" opacity=".6"/>'
    + '<circle cx="25" cy="34" r="1.2" fill="#fff" opacity=".5"/>'
    + (deco || ''),
    label);
}

// T-shirt shape (shared path, recolored per item). `back` draws behind the
// body (hood); `deco` draws on top (star, flame, crescent, buttons).
const SHIRT_PATH = 'M15 11 21 8h6l6 3 9 6-5 8-4-3v18H15V22l-4 3-5-8Z';
function shirtIcon(body, trim, deco, label, back) {
  return iconSvg(
    (back || '')
    + '<path d="' + SHIRT_PATH + '" fill="' + body + '"/>'
    + '<path d="M21 9q3 6 6 0" fill="none" stroke="' + trim + '" stroke-width="2" stroke-linecap="round"/>'
    + (deco || ''),
    label);
}

// Pants: waistband + two legs. `deco` draws pockets / stripes / crescent.
const PANTS_PATH = 'M14 8h20v32h-8l-2-20-2 20h-8Z';
function pantsIcon(body, trim, deco, label) {
  return iconSvg(
    '<path d="' + PANTS_PATH + '" fill="' + body + '"/>'
    + '<rect x="14" y="8" width="20" height="5" fill="' + trim + '"/>'
    + (deco || ''),
    label);
}

// Shoes: sneaker (low) or boot (tall shaft + cuff). Laces on sneakers.
function shoeIcon(body, sole, accent, label, tall, deco) {
  const upper = tall
    ? '<path d="M13 32V10h10v13l11 3q8 2 8 6v0Z" fill="' + body + '"/>'
    : '<path d="M10 32v-6l6-6q4-3 10-1l12 5q5 2 5 6v2Z" fill="' + body + '"/>';
  const extra = tall
    ? '<rect x="13" y="10" width="10" height="4" fill="' + accent + '"/>'
    : '<path d="M20 22l4 2M23 25l4 2" stroke="' + accent + '" stroke-width="1.6" stroke-linecap="round"/>';
  return iconSvg(
    upper
    + '<rect x="8" y="32" width="35" height="6" rx="3" fill="' + sole + '"/>'
    + extra + (deco || ''),
    label);
}

// Hats: cap / beanie / wide-brim / headband.
function hatIcon(kind, body, trim, label) {
  let inner = '';
  if (kind === 'cap') {
    inner = '<path d="M10 27a14 13 0 0 1 28 0Z" fill="' + body + '"/>'
      + '<rect x="36" y="25" width="9" height="5" rx="2.5" fill="' + trim + '"/>'
      + '<circle cx="24" cy="13" r="2" fill="' + trim + '"/>'
      + '<path d="M24 15v12" stroke="' + trim + '" stroke-width="1.5"/>';
  } else if (kind === 'beanie') {
    inner = '<path d="M12 32a12 12 0 0 1 24 0v2H12Z" fill="' + body + '"/>'
      + '<rect x="10" y="30" width="28" height="8" rx="4" fill="' + trim + '"/>'
      + '<circle cx="24" cy="17" r="4" fill="' + trim + '"/>';
  } else if (kind === 'wide-hat') {
    inner = '<ellipse cx="24" cy="28" rx="20" ry="6" fill="' + body + '"/>'
      + '<path d="M14 28a10 10 0 0 1 20 0Z" fill="' + body + '"/>'
      + '<rect x="14" y="24" width="20" height="4" fill="' + trim + '"/>';
  } else if (kind === 'bandana') {
    inner = '<path d="M10 27a14 13 0 0 1 28 0Z" fill="' + body + '"/>'
      + '<path d="M10 27q14-8 28 0" fill="none" stroke="' + trim + '" stroke-width="2"/>'
      + '<path d="M36 25l7 8-4 2-5-7Z" fill="' + body + '"/>'
      + '<circle cx="24" cy="14" r="2.5" fill="' + trim + '"/>';
  } else { // headband
    inner = '<path d="M8 22q16-12 32 0v5q-16-11-32 0Z" fill="' + body + '"/>'
      + '<circle cx="24" cy="12" r="3" fill="' + trim + '"/>'
      + '<path d="M22 14l-3 7M26 14l3 7" stroke="' + trim + '" stroke-width="2" stroke-linecap="round"/>';
  }
  return iconSvg(inner, label);
}

// Skirts: flared trapezoid + waistband. `deco` draws pleats / stripes.
function skirtIcon(body, trim, deco, label) {
  return iconSvg(
    '<path d="M14 12h20l4 24q-14 4-28 0Z" fill="' + body + '"/>'
    + '<rect x="14" y="12" width="20" height="5" fill="' + trim + '"/>'
    + (deco || ''),
    label);
}

// Dresses: bodice + flared skirt. `deco` draws the collar / sparkle / straps.
function dressIcon(body, trim, deco, label) {
  return iconSvg(
    '<path d="M18 8h12l2 12 6 18q-14 5-28 0l6-18Z" fill="' + body + '"/>'
    + '<path d="M18 8l6 4 6-4" fill="none" stroke="' + trim + '" stroke-width="2" stroke-linecap="round"/>'
    + (deco || ''),
    label);
}

// Piercings: a silver stud or ring on a dark dot. `kind` = 'stud' | 'ring'.
function piercingIcon(kind, label) {
  const inner = kind === 'ring'
    ? '<circle cx="24" cy="24" r="9" fill="none" stroke="#d8d8e0" stroke-width="3.5"/><circle cx="24" cy="33" r="2.5" fill="#8ef4ff"/>'
    : '<circle cx="24" cy="24" r="7" fill="#d8d8e0" stroke="#5a5a6e" stroke-width="2"/><circle cx="24" cy="24" r="2.5" fill="#8ef4ff"/>';
  return iconSvg(inner, label);
}

// Swords worn on the back: a diagonal blade + hilt.
function swordIcon(blade, hilt, label) {
  return iconSvg(
    '<path d="M14 38 L36 12" stroke="' + blade + '" stroke-width="5" stroke-linecap="round"/>'
    + '<path d="M36 12 L40 6" stroke="' + blade + '" stroke-width="3" stroke-linecap="round"/>'
    + '<rect x="31" y="15" width="10" height="4" rx="1.5" fill="' + hilt + '" transform="rotate(-52 36 17)"/>'
    + '<path d="M14 38 L10 42" stroke="' + hilt + '" stroke-width="3" stroke-linecap="round"/>',
    label);
}

// Wolf ears: two pointed ears with pink insides.
function earsIcon(label) {
  return iconSvg(
    '<path d="M12 30 L10 10 L24 22 Z" fill="#c9c9d6" stroke="#20203a" stroke-width="2" stroke-linejoin="round"/>'
    + '<path d="M36 30 L38 10 L24 22 Z" fill="#c9c9d6" stroke="#20203a" stroke-width="2" stroke-linejoin="round"/>'
    + '<path d="M13.5 26 L13 15 L20 21 Z" fill="#f27ba7"/>'
    + '<path d="M34.5 26 L35 15 L28 21 Z" fill="#f27ba7"/>',
    label);
}

// Held items.
function wetsuitIcon() {
  return iconSvg(
    '<path d="' + SHIRT_PATH + '" fill="#14586b"/>'
    + '<path d="M24 9v31" stroke="#8ef4ff" stroke-width="2.5"/>'
    + '<rect x="18" y="14" width="12" height="9" rx="2" fill="#8ef4ff" opacity=".35"/>'
    + '<path d="M15 22h18" stroke="#0d3d4d" stroke-width="1.5"/>',
    'Divers Suit');
}

function armorIcon() {
  return iconSvg(
    '<path d="M14 13h20l2 23q-11 5-24 0Z" fill="#8a94b8"/>'
    + '<path d="M16 13l2.5-8 2.5 8ZM22.5 13l2.5-8 2.5 8ZM29 13l2.5-8 2.5 8Z" fill="#e8ecff"/>'
    + '<path d="M24 15v19" stroke="#5a5a78" stroke-width="2"/>'
    + '<circle cx="18.5" cy="21" r="1.3" fill="#5a5a78"/><circle cx="29.5" cy="21" r="1.3" fill="#5a5a78"/>'
    + '<circle cx="18.5" cy="29" r="1.3" fill="#5a5a78"/><circle cx="29.5" cy="29" r="1.3" fill="#5a5a78"/>',
    'Spiked Armor');
}

// ---------- shared decals ----------
const STAR_DECO = '<path d="M24 21l1.5 3.5 3.5.5-2.8 2.6 1-3.6-3.2-2-3.2 2 1-3.6-2.8-2.6 3.5-.5Z" fill="#ffd24d"/>';
const FLAME_DECO = '<path d="M24 20c3 3.5 4.5 5.5 4.5 8a4.5 4.5 0 1 1-9 0c0-2.5 1.5-4.5 4.5-8Z" fill="#ffd24d"/>';
const HEART_DECO = '<path d="M24 34C14 27 15 19 20 19c2 0 4 2 4 3 0-1 2-3 4-3 5 0 6 8-4 15Z" fill="#fff" opacity=".9"/>';
const PLUS_DECO = '<path d="M24 21v11M18.5 26.5h11" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/>';
const BOLT_DECO = '<path d="M26 20l-5.5 8h4l-2.5 7 6.5-9h-4Z" fill="#fff"/>';
const SPARKLE_DECO = '<path d="M33 18l1.2 2.8 2.8 1.2-2.8 1.2L33 26l-1.2-2.8L29 22l2.8-1.2Z" fill="#fff"/><path d="M16 30l.9 2 2 .9-2 .9-.9 2-.9-2-2-.9 2-.9Z" fill="#fff" opacity=".8"/>';
const HOOD_BACK = '<path d="M17 13a7 7 0 0 1 14 0l-2.5 5h-9Z" fill="#22315e"/>';
const GOLD_BUTTONS = '<rect x="15" y="37" width="18" height="3" fill="#ffd24d"/><circle cx="24" cy="20" r="1.6" fill="#ffd24d"/><circle cx="24" cy="27" r="1.6" fill="#ffd24d"/><circle cx="24" cy="34" r="1.6" fill="#ffd24d"/>';
const DENIM_STITCH = '<path d="M24 14v26" stroke="#33507e" stroke-width="1.5" stroke-dasharray="2 2"/><rect x="16" y="15" width="5" height="4" rx="1" fill="#33507e"/><rect x="27" y="15" width="5" height="4" rx="1" fill="#33507e"/>';
const CARGO_POCKETS = '<rect x="15.5" y="17" width="6" height="5" rx="1" fill="#5a6b3e"/><rect x="26.5" y="17" width="6" height="5" rx="1" fill="#5a6b3e"/><rect x="15.5" y="28" width="6" height="5" rx="1" fill="#5a6b3e"/><rect x="26.5" y="28" width="6" height="5" rx="1" fill="#5a6b3e"/>';
const GOLD_STRIPE = '<rect x="30" y="13" width="2.5" height="27" fill="#ffd24d"/>';

// Crescent moon decal: pale moon with a body-colored cutout circle.
function moonDeco(cx, cy, r, body) {
  return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="#ffe9b0"/>'
    + '<circle cx="' + (cx + r * 0.45) + '" cy="' + (cy - r * 0.3) + '" r="' + (r * 0.9) + '" fill="' + body + '"/>';
}

// ---------- item icon map (every new Mall item, by id) ----------
export const MALL_ITEM_ICONS = {
  // The Alchemist — potions (red health, blue SP, rose-pink love, deeper
  // mighty brews, golden grand elixir)
  'health-pot': potionIcon('#ff4d5e', 'Health Pot'),
  'sp-pot': potionIcon('#4da6ff', 'SP Pot'),
  'love-potion': potionIcon('#ff8fb0', 'Love Potion', HEART_DECO),
  'mighty-health-pot': potionIcon('#ff2d3e', 'Mighty Health Pot', PLUS_DECO),
  'mighty-sp-pot': potionIcon('#7c4dff', 'Mighty SP Pot', BOLT_DECO),
  'grand-elixir': potionIcon('#ffd24d', 'Grand Elixir', SPARKLE_DECO),
  // The Trainer's Trunk — shirts
  'ember-tee': shirtIcon('#ff6b35', '#c33d12', FLAME_DECO, 'Ember Tee'),
  'moon-tee': shirtIcon('#dfe9ff', '#9fb4dd', moonDeco(29, 26, 5, '#dfe9ff'), 'Moon Tee'),
  'star-hoodie': shirtIcon('#2b3a67', '#ffd24d', STAR_DECO + '<rect x="19" y="31" width="10" height="6" rx="2" fill="#22315e"/>', 'Star Hoodie', HOOD_BACK),
  'royal-jacket': shirtIcon('#6b3fa0', '#ffd24d', GOLD_BUTTONS, 'Royal Jacket'),
  // The Trainer's Trunk — pants
  'denim-jeans': pantsIcon('#4a6fa5', '#33507e', DENIM_STITCH, 'Denim Jeans'),
  'cargo-pants': pantsIcon('#7a8b5a', '#5a6b3e', CARGO_POCKETS, 'Cargo Pants'),
  'moon-leggings': pantsIcon('#2c3e6b', '#1c2c50', moonDeco(28, 30, 4, '#2c3e6b'), 'Moon Leggings'),
  'royal-slacks': pantsIcon('#5b2d8e', '#3d1c66', GOLD_STRIPE, 'Royal Slacks'),
  // The Trainer's Trunk — shoes
  'sneakers': shoeIcon('#f5f0e6', '#e23b3b', '#e23b3b', 'Sneakers', false),
  'boots': shoeIcon('#8b5a2b', '#5a3a1e', '#d9a441', 'Boots', true),
  'moon-slippers': shoeIcon('#bcd3ff', '#f5f0e6', '#8fb0ff', 'Moon Slippers', false, moonDeco(30, 26, 3, '#bcd3ff')),
  'royal-boots': shoeIcon('#6b3fa0', '#3d1c66', '#ffd24d', 'Royal Boots', true),
  // The Trainer's Trunk — hats
  'cap': hatIcon('cap', '#e23b3b', '#8b1e1e', 'Cap'),
  'beanie': hatIcon('beanie', '#2e8b8b', '#1e5e5e', 'Beanie'),
  'wide-hat': hatIcon('wide-hat', '#d9a441', '#8b5a2b', 'Wide Hat'),
  'headband': hatIcon('headband', '#ffd24d', '#e23b8a', 'Headband'),
  // Forever 23 — skirts, dresses, sailor top, overalls, Mary Janes
  'skater-skirt': skirtIcon('#f27ba7', '#d65a8a', '<path d="M20 18l-2 14M24 18v14M28 18l2 14" stroke="#d65a8a" stroke-width="1.5"/>', 'Skater Skirt'),
  'long-skirt': skirtIcon('#6b3fa0', '#4b3a6e', '<path d="M22 18v16M26 18v16" stroke="#4b3a6e" stroke-width="1.5"/>', 'Long Skirt'),
  'denim-skirt': skirtIcon('#3a5a8c', '#2b4a73', '<path d="M24 18v16" stroke="#7ba0d6" stroke-width="1.5"/>', 'Denim Skirt'),
  'sundress': dressIcon('#f2d13c', '#d65a8a', '<circle cx="22" cy="18" r="2" fill="#f27ba7"/><circle cx="28" cy="24" r="2" fill="#f27ba7"/>', 'Sundress'),
  'party-dress': dressIcon('#6b3fa0', '#f2c230', '<circle cx="24" cy="18" r="2" fill="#f2c230"/><circle cx="20" cy="26" r="1.5" fill="#f2c230"/><circle cx="28" cy="26" r="1.5" fill="#f2c230"/>', 'Party Dress'),
  'school-dress': dressIcon('#f5f0e6', '#2b3a67', '<path d="M18 12l6 5 6-5" fill="none" stroke="#2b3a67" stroke-width="2"/>', 'School Dress'),
  'sailor-top': shirtIcon('#f5f0e6', '#2b3a67', '<path d="M15 12l9 6 9-6" fill="none" stroke="#2b3a67" stroke-width="2.5"/>', 'Sailor Top'),
  'tomboy-overalls': dressIcon('#3a5a8c', '#2b4a73', '<rect x="20" y="8" width="3" height="8" fill="#3a5a8c"/><rect x="25" y="8" width="3" height="8" fill="#3a5a8c"/>', 'Tomboy Overalls'),
  'mary-janes': shoeIcon('#1d1d2b', '#3a3a4a', '#f5f0e6', 'Mary Janes', false),
  'lace-undershirt': shirtIcon('#f2e6d8', '#d63c2f', '<circle cx="21" cy="20" r="1.5" fill="#d63c2f"/><circle cx="27" cy="20" r="1.5" fill="#d63c2f"/>', 'Lace Undershirt'),
  // Pac Buns — drifter coat, shades, merc sweater, broad blade, shorts, flannel, long coat
  'drifter-coat': shirtIcon('#d63c2f', '#f2c230', '<path d="M24 14v20" stroke="#f2c230" stroke-width="1.5"/>', 'Drifter Coat'),
  'round-shades': iconSvg('<circle cx="17" cy="24" r="7" fill="#1d1d2b" stroke="#d8d8e0" stroke-width="1.5"/><circle cx="31" cy="24" r="7" fill="#1d1d2b" stroke="#d8d8e0" stroke-width="1.5"/><path d="M24 23h0" stroke="#d8d8e0" stroke-width="2"/>', 'Round Shades'),
  'sleeveless-sweater': shirtIcon('#6b3fa0', '#4b3a6e', '<rect x="20" y="8" width="8" height="5" rx="2" fill="#4b3a6e"/>', 'Sleeveless Sweater'),
  'broad-blade': swordIcon('#8a94b8', '#3a2a1e', 'Broad Blade'),
  'cargo-shorts': pantsIcon('#6b7a3a', '#5a6b3e', CARGO_POCKETS, 'Cargo Shorts'),
  'flannel': shirtIcon('#d63c2f', '#8b1e1e', '<path d="M16 16h16M16 24h16M16 32h16" stroke="#8b1e1e" stroke-width="1.5"/>', 'Flannel'),
  'long-coat': shirtIcon('#1d1d2b', '#8a94b8', '<path d="M24 14v20" stroke="#8a94b8" stroke-width="1.5"/>', 'Long Coat'),
  // The Common Thread — kimonos, wolf ears, fang blade, fur stole, crescent, turtleneck, combat boots, bandana, striped undershirt
  'crimson-kimono': shirtIcon('#d63c2f', '#f5f0e6', '<path d="M24 12l-5 6 5 6 5-6Z" fill="#f5f0e6"/>', 'Crimson Kimono'),
  'wolf-ears': earsIcon('Wolf Ears'),
  'moon-fang-blade': swordIcon('#e8ecff', '#5a3a1e', 'Moon-Fang Blade'),
  'pale-kimono': shirtIcon('#f5f0e6', '#6b3fa0', '<path d="M24 12l-5 6 5 6 5-6Z" fill="#6b3fa0"/>', 'Pale Kimono'),
  'fur-stole': iconSvg('<ellipse cx="24" cy="22" rx="15" ry="7" fill="#f5f0e6"/><circle cx="14" cy="20" r="4" fill="#f5f0e6"/><circle cx="24" cy="18" r="4.5" fill="#f5f0e6"/><circle cx="34" cy="20" r="4" fill="#f5f0e6"/>', 'Fur Stole'),
  'crescent-mark': iconSvg('<path d="M28 14 A10 10 0 1 0 28 34 A8 8 0 1 1 28 14 Z" fill="#6b3fa0"/>', 'Crescent Mark'),
  'turtleneck': shirtIcon('#6b7280', '#4b5563', '<rect x="20" y="8" width="8" height="5" rx="2" fill="#4b5563"/>', 'Turtleneck'),
  'combat-boots': shoeIcon('#23232e', '#101018', '#8a94b8', 'Combat Boots', true),
  'bandana': hatIcon('bandana', '#d63c2f', '#f2c230', 'Bandana'),
  'striped-undershirt': shirtIcon('#f5f0e6', '#2b6cb0', '<path d="M16 18h16M16 24h16" stroke="#2b6cb0" stroke-width="2"/>', 'Striped Undershirt'),
  // Heavy Metal — piercings (stud or ring)
  'pierce-belly': piercingIcon('ring', 'Belly Button Piercing'),
  'pierce-brow-left': piercingIcon('stud', 'Left Eyebrow Piercing'),
  'pierce-brow-right': piercingIcon('stud', 'Right Eyebrow Piercing'),
  'pierce-nostril-left': piercingIcon('stud', 'Left Nostril Piercing'),
  'pierce-nostril-right': piercingIcon('stud', 'Right Nostril Piercing'),
  'pierce-septum': piercingIcon('ring', 'Septum Piercing'),
  'pierce-ear-left': piercingIcon('stud', 'Left Ear Piercing'),
  'pierce-ear-right': piercingIcon('stud', 'Right Ear Piercing'),
  'pierce-lip': piercingIcon('ring', 'Lip Ring'),
  'pierce-monroe': piercingIcon('stud', 'Monroe Piercing'),
  // Gear Heads — held items
  'divers-suit': wetsuitIcon(),
  'spiked-armor': armorIcon(),
};

// ---------- generic icon per slot (covers the 31 older cosmetics) ----------
function slotIcon(slot, label) {
  switch (slot) {
    case 'outfit': // cape on display
      return iconSvg('<path d="M14 10h20l3 30-13-5-13 5Z" fill="#7c4dff"/><circle cx="24" cy="12" r="2.5" fill="#ffd24d"/>', label);
    case 'accessory': // bow
      return iconSvg('<path d="M24 24 8 14v20Z" fill="#ff7ac0"/><path d="M24 24l16-10v20Z" fill="#ff7ac0"/><circle cx="24" cy="24" r="3.5" fill="#e23b8a"/>', label);
    case 'frame': // picture frame with a star
      return iconSvg('<rect x="10" y="10" width="28" height="28" rx="3" fill="#2a1a3d" stroke="#ffd24d" stroke-width="4"/><path d="M24 18l2 4.5 5 .5-3.5 3.5 1 5-4.5-2.5-4.5 2.5 1-5-3.5-3.5 5-.5Z" fill="#ffd24d"/>', label);
    case 'background': // little landscape
      return iconSvg('<rect x="8" y="8" width="32" height="20" rx="3" fill="#7ec8ff"/><circle cx="32" cy="15" r="4" fill="#ffe9b0"/><path d="M8 28q8-8 16 0t16 0v12H8Z" fill="#5da86a"/>', label);
    case 'treat': // swirl lollipop
      return iconSvg('<circle cx="24" cy="18" r="10" fill="#ff7ac0"/><path d="M17 13a8 8 0 0 1 10-3" stroke="#fff" stroke-width="2.5" fill="none" stroke-linecap="round"/><rect x="22" y="28" width="4" height="12" rx="2" fill="#f5f0e6"/>', label);
    case 'consumable':
      return potionIcon('#8ef4ff', label);
    case 'held':
      return armorIcon();
    default: // sparkle
      return iconSvg('<path d="M24 10l3 9 9 3-9 3-3 9-3-9-9-3 9-3Z" fill="#ffd24d"/>', label);
  }
}

// Picture for one Mall item — pass the item object or its id. New items
// resolve through MALL_ITEM_ICONS (by `icon` field, else id); older
// cosmetics fall back to a generic shape for their slot.
export function mallItemIcon(item) {
  const resolved = typeof item === 'string' ? getMallItem(item) : item;
  const key = typeof item === 'string' ? item : (item?.icon || item?.id);
  if (key && MALL_ITEM_ICONS[key]) return MALL_ITEM_ICONS[key];
  return slotIcon(resolved?.slot, resolved?.name || 'Item');
}

// ---------- shop scenes (800x380, same frame as mallFacadeSvg) ----------

function caption(color, text) {
  return '<text x="400" y="340" text-anchor="middle" class="neon" font-size="15" fill="' + color + '" opacity=".85">' + esc(text) + '</text>';
}

function shopSceneShell(shop, signColor, inner) {
  const name = esc(shop.name).toUpperCase();
  return '<svg viewBox="0 0 800 380" preserveAspectRatio="xMidYMid slice" role="img" aria-label="' + esc(shop.name) + '">'
    + '<rect width="800" height="380" fill="#17102e"/>'
    + '<rect y="300" width="800" height="80" fill="#0d1c26"/>'
    + '<rect x="60" y="30" width="680" height="280" rx="12" fill="#1a1a2e" stroke="' + signColor + '" stroke-width="3"/>'
    + '<text x="400" y="86" text-anchor="middle" class="neon" font-size="34" fill="' + signColor + '" filter="url(#glow)" font-weight="800">' + name + '</text>'
    + inner
    + '</svg>';
}

// Small potion bottle for scenes (shelves, counters).
function miniPotion(x, y, color, s) {
  s = s || 1;
  return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">'
    + '<rect x="-3" y="-26" width="6" height="6" rx="2" fill="#a9743f"/>'
    + '<rect x="-4" y="-20" width="8" height="6" fill="' + color + '"/>'
    + '<circle cx="0" cy="-6" r="11" fill="' + color + '"/>'
    + '<ellipse cx="-4" cy="-8" rx="2.5" ry="4.5" fill="#fff" opacity=".45"/>'
    + '</g>';
}

function miniShirt(x, y, body, s) {
  return '<g transform="translate(' + x + ' ' + y + ') scale(' + (s || 1) + ')"><path d="' + SHIRT_PATH + '" fill="' + body + '"/></g>';
}

function miniPants(x, y, body, s) {
  return '<g transform="translate(' + x + ' ' + y + ') scale(' + (s || 1) + ')"><path d="' + PANTS_PATH + '" fill="' + body + '"/></g>';
}

function miniJar(x, y, w, h, color) {
  return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="12" fill="' + color + '" opacity=".85"/>'
    + '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + Math.round(h * 0.3) + '" rx="10" fill="#ffe9b0" opacity=".45"/>'
    + '<rect x="' + (x + Math.round(w * 0.25)) + '" y="' + (y - 12) + '" width="' + Math.round(w * 0.5) + '" height="12" rx="5" fill="#8b5a2b"/>';
}

// --- the two new shops ---

function alchemistInner() {
  const row1 = ['#ff4d5e', '#4da6ff', '#ff8fb0', '#39ff88', '#ffd24d', '#b967ff'];
  const row2 = ['#4da6ff', '#ff4d5e', '#c9a6ff', '#ff8fb0', '#39ff88', '#ffd24d'];
  const shelf = (y) => '<rect x="96" y="' + y + '" width="252" height="10" rx="4" fill="#8b5a2b"/>';
  const bottles = (colors, y) => colors.map((c, i) => miniPotion(118 + i * 40, y, c, 0.95)).join('');
  return '<ellipse cx="400" cy="215" rx="310" ry="95" fill="#b967ff" opacity=".12"/>'
    + shelf(192) + bottles(row1, 187)
    + shelf(258) + bottles(row2, 253)
    + '<rect x="392" y="242" width="40" height="48" rx="6" fill="#3d2712"/>'
    + '<rect x="406" y="224" width="12" height="18" fill="#ffe9b0"/>'
    + '<ellipse cx="412" cy="220" rx="4" ry="6" fill="#ffb347"/>'
    + '<path d="M470 205h140l-10 55q-60 22-120 0Z" fill="#2a1a3d" stroke="#b967ff" stroke-width="3"/>'
    + '<ellipse cx="540" cy="205" rx="66" ry="10" fill="#b967ff"/>'
    + '<circle cx="510" cy="186" r="6" fill="#b967ff" opacity=".8"/>'
    + '<circle cx="545" cy="172" r="8" fill="#b967ff" opacity=".7"/>'
    + '<circle cx="575" cy="188" r="5" fill="#b967ff" opacity=".8"/>'
    + '<path class="steam" d="M520 158q6-12 0-22" stroke="#e8d5ff" stroke-width="4" fill="none" stroke-linecap="round"/>'
    + '<path class="steam s2" d="M555 158q6-12 0-22" stroke="#e8d5ff" stroke-width="4" fill="none" stroke-linecap="round"/>'
    + '<text x="540" y="296" text-anchor="middle" font-size="14" fill="#e8d5ff">the cauldron never sleeps</text>'
    + caption('#b967ff', 'BUBBLING FLASKS · BOTTLED WONDERS');
}

function trainersTrunkInner() {
  return '<path d="M110 152h150" stroke="#8b5a2b" stroke-width="7" stroke-linecap="round"/>'
    + miniShirt(120, 152, '#ff6b35', 0.85) + miniShirt(180, 152, '#dfe9ff', 0.85)
    + '<path d="M550 152h140" stroke="#8b5a2b" stroke-width="7" stroke-linecap="round"/>'
    + miniPants(560, 152, '#4a6fa5', 0.85) + miniPants(620, 152, '#5b2d8e', 0.85)
    + miniShirt(300, 128, '#2b3a67', 0.9) + miniShirt(360, 138, '#ff6b35', 0.9) + miniShirt(420, 128, '#dfe9ff', 0.9)
    + '<rect x="280" y="196" width="240" height="30" rx="10" fill="#7d4f2e" stroke="#8b5a2b" stroke-width="4"/>'
    + '<rect x="280" y="222" width="240" height="84" rx="10" fill="#6b4226" stroke="#8b5a2b" stroke-width="4"/>'
    + '<rect x="330" y="196" width="14" height="110" fill="#3d2712"/>'
    + '<rect x="456" y="196" width="14" height="110" fill="#3d2712"/>'
    + '<rect x="386" y="232" width="28" height="20" rx="4" fill="#ffd24d"/>'
    + caption('#ffb347', 'SHIRTS · PANTS · SHOES · HATS');
}

// --- the four new shops (Dec 6, 2026) ---

function forever23Inner() {
  return '<ellipse cx="400" cy="215" rx="310" ry="95" fill="#ff7ac0" opacity=".10"/>'
    + '<path d="M150 152h500" stroke="#8b5a2b" stroke-width="7" stroke-linecap="round"/>'
    + '<path d="M170 152 L180 152 L188 236 L162 236 Z" fill="#2b3a67"/>'
    + '<path d="M180 152 L190 152 L196 240 L174 240 Z" fill="#f27ba7"/>'
    + '<path d="M190 152 L200 152 L204 236 L184 236 Z" fill="#f2d13c"/>'
    + '<path d="M560 152 L570 152 L578 236 L552 236 Z" fill="#6b3fa0"/>'
    + '<path d="M570 152 L580 152 L586 240 L564 240 Z" fill="#f5f0e6"/>'
    + '<path d="M580 152 L590 152 L594 236 L574 236 Z" fill="#ff7ac0"/>'
    + '<ellipse cx="400" cy="200" rx="60" ry="40" fill="#f27ba7"/><circle cx="400" cy="180" r="10" fill="#fff"/>'
    + '<path d="M340 240h120l-8 40H348Z" fill="#ff7ac0"/><circle cx="400" cy="252" r="8" fill="#ffd24d"/>'
    + '<path d="M300 150 L320 200 L300 250" fill="none" stroke="#ff7ac0" stroke-width="3"/>'
    + '<path d="M500 150 L480 200 L500 250" fill="none" stroke="#ff7ac0" stroke-width="3"/>'
    + caption('#ff7ac0', 'SKIRTS · DRESSES · SWEET THINGS');
}

function pacBunsInner() {
  return '<ellipse cx="400" cy="215" rx="310" ry="95" fill="#ff9a00" opacity=".10"/>'
    + '<path d="M110 152h220" stroke="#8b5a2b" stroke-width="7" stroke-linecap="round"/>'
    + '<path d="M120 152 L128 152 L124 240 L116 240 Z" fill="#d63c2f"/><path d="M150 152 L158 152 L154 240 L146 240 Z" fill="#1d1d2b"/><path d="M180 152 L188 152 L184 240 L176 240 Z" fill="#d63c2f"/>'
    + '<path d="M470 152h180" stroke="#8b5a2b" stroke-width="7" stroke-linecap="round"/>'
    + '<path d="M480 152 L488 152 L484 236 L476 236 Z" fill="#6b7a3a"/><path d="M520 152 L528 152 L524 236 L516 236 Z" fill="#3a5a8c"/><path d="M560 152 L568 152 L564 236 L556 236 Z" fill="#6b7a3a"/>'
    + '<path d="M330 130 L430 130 L430 150 L330 150 Z" fill="#d63c2f"/>'
    + '<circle cx="340" cy="140" r="7" fill="#1d1d2b"/><circle cx="420" cy="140" r="7" fill="#1d1d2b"/>'
    + '<path d="M330 170 L400 230 L390 240 L330 180 Z" fill="#8a94b8"/>'
    + '<rect x="300" y="240" width="200" height="40" rx="8" fill="#7d4f2e" stroke="#8b5a2b" stroke-width="4"/>'
    + caption('#ff9a00', 'COATS · SHADES · BROAD BLADES');
}

function commonThreadInner() {
  return '<ellipse cx="400" cy="215" rx="310" ry="95" fill="#39ff88" opacity=".10"/>'
    + '<path d="M110 152h240" stroke="#8b5a2b" stroke-width="7" stroke-linecap="round"/>'
    + '<path d="M120 152 L130 152 L126 240 L116 240 Z" fill="#d63c2f"/><path d="M160 152 L170 152 L166 240 L156 240 Z" fill="#f5f0e6"/><path d="M200 152 L210 152 L206 240 L196 240 Z" fill="#6b3fa0"/>'
    + '<path d="M460 152h180" stroke="#8b5a2b" stroke-width="7" stroke-linecap="round"/>'
    + '<path d="M470 152 L478 152 L474 236 L466 236 Z" fill="#f5f0e6"/><path d="M510 152 L518 152 L514 236 L506 236 Z" fill="#d63c2f"/><path d="M550 152 L558 152 L554 236 L546 236 Z" fill="#6b3fa0"/>'
    + '<ellipse cx="400" cy="190" rx="46" ry="30" fill="#f5f0e6"/>'
    + '<circle cx="380" cy="180" r="6" fill="#f5f0e6"/><circle cx="420" cy="180" r="6" fill="#f5f0e6"/>'
    + '<path d="M370 150 L380 120 L390 150 Z" fill="#c9c9d6"/><path d="M410 150 L420 120 L430 150 Z" fill="#c9c9d6"/>'
    + '<path d="M330 230 L460 140" stroke="#8a94b8" stroke-width="5" stroke-linecap="round"/>'
    + caption('#39ff88', 'KIMONOS · WOLF EARS · BLADES · FOR EVERY TRAINER');
}

function heavyMetalInner() {
  // Pagoda kiosk: tiered roofs, red pillars, hanging lanterns, metal glint.
  return '<path d="M200 150 L400 100 L600 150 Z" fill="#8b1e1e"/>'
    + '<path d="M180 152 L620 152 L600 168 L200 168 Z" fill="#5a1414"/>'
    + '<path d="M230 210 L400 168 L570 210 Z" fill="#a32626"/>'
    + '<path d="M215 212 L585 212 L570 226 L230 226 Z" fill="#6b1a1a"/>'
    + '<rect x="240" y="226" width="16" height="80" fill="#8b1e1e"/>'
    + '<rect x="544" y="226" width="16" height="80" fill="#8b1e1e"/>'
    + '<rect x="300" y="240" width="200" height="66" rx="8" fill="#2a1a3d" stroke="#c9d2ee" stroke-width="3"/>'
    + '<circle cx="340" cy="272" r="9" fill="none" stroke="#d8d8e0" stroke-width="3.5"/><circle cx="340" cy="281" r="2.5" fill="#8ef4ff"/>'
    + '<circle cx="400" cy="262" r="7" fill="#d8d8e0" stroke="#5a5a6e" stroke-width="2"/>'
    + '<circle cx="460" cy="272" r="9" fill="none" stroke="#d8d8e0" stroke-width="3.5"/><circle cx="460" cy="281" r="2.5" fill="#8ef4ff"/>'
    + '<circle cx="280" cy="120" r="8" fill="#ffb347" opacity=".9"/><circle cx="520" cy="120" r="8" fill="#ffb347" opacity=".9"/>'
    + '<path class="steam" d="M280 108q4-8 0-14" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>'
    + '<path class="steam s2" d="M520 108q4-8 0-14" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/>'
    + caption('#c9d2ee', 'PIERCINGS · PUT SOME METAL IN YA');
}

// --- Heavy Metal kiosk extras (Dec 6, 2026) ---

// Face diagram: the piercing-location graph Bud shows you. Dots mark
// every place metal can go — brows, nostrils, septum, lip, monroe, ears,
// belly. Only the belly dot is actually buyable (the joke).
export function heavyMetalFaceDiagram() {
  const dot = (cx, cy, label) => `<circle cx="${cx}" cy="${cy}" r="5" fill="#d8d8e0" stroke="#5a5a6e" stroke-width="1.5"><title>${label}</title></circle>`;
  return `<svg viewBox="0 0 200 220" role="img" aria-label="Face piercing location diagram" style="width:150px;height:165px;display:block;margin:0 auto">`
    + `<ellipse cx="100" cy="90" rx="52" ry="62" fill="#f2c89b" stroke="#20203a" stroke-width="2"/>`
    + `<circle cx="78" cy="88" r="5" fill="#20203a"/><circle cx="122" cy="88" r="5" fill="#20203a"/>`
    + `<path d="M96 118 Q100 122 104 118" fill="none" stroke="#20203a" stroke-width="2"/>`
    + `<path d="M88 136 Q100 142 112 136" fill="none" stroke="#20203a" stroke-width="2"/>`
    + `<circle cx="48" cy="90" r="7" fill="#f2c89b" stroke="#20203a" stroke-width="2"/><circle cx="152" cy="90" r="7" fill="#f2c89b" stroke="#20203a" stroke-width="2"/>`
    + dot(78, 74, 'Left eyebrow') + dot(122, 74, 'Right eyebrow')
    + dot(90, 112, 'Left nostril') + dot(110, 112, 'Right nostril')
    + dot(100, 124, 'Septum') + dot(112, 136, 'Lip ring') + dot(86, 130, 'Monroe')
    + dot(48, 90, 'Left ear') + dot(152, 90, 'Right ear')
    + `<ellipse cx="100" cy="192" rx="40" ry="18" fill="#f2c89b" stroke="#20203a" stroke-width="2"/>`
    + dot(100, 192, 'Belly button')
    + `<text x="100" y="215" text-anchor="middle" font-size="9" fill="#f5e9c8">where the metal goes</text>`
    + `</svg>`;
}

// Bud — the Heavy Metal kiosk employee. Stoner-looking: beanie, half-closed
// eyes, goatee, chill smile. Same Animal-Crossing-style voice as every NPC
// (the voice system hooks into the NPC talk box — see ui.js).
export function budPortraitSvg(mood) {
  const eyes = mood === 'confused'
    ? `<path d="M82 92 Q88 88 94 92" fill="none" stroke="#20203a" stroke-width="2.5"/><path d="M106 92 Q112 88 118 92" fill="none" stroke="#20203a" stroke-width="2.5"/>`
    : `<path d="M82 92 Q88 95 94 92" fill="none" stroke="#20203a" stroke-width="2.5"/><path d="M106 92 Q112 95 118 92" fill="none" stroke="#20203a" stroke-width="2.5"/>`;
  const mouth = mood === 'confused'
    ? `<path d="M94 118 Q100 115 106 118" fill="none" stroke="#20203a" stroke-width="2"/>`
    : `<path d="M92 116 Q100 122 108 116" fill="none" stroke="#20203a" stroke-width="2"/>`;
  const chinScratch = mood === 'confused'
    ? `<circle cx="128" cy="118" r="7" fill="#e0ac69" stroke="#20203a" stroke-width="2"/><path d="M128 112 L128 106" stroke="#20203a" stroke-width="2"/>` : '';
  return `<svg viewBox="0 0 200 160" role="img" aria-label="Bud, the Heavy Metal kiosk employee" style="width:120px;height:96px;display:block;margin:0 auto">`
    + `<circle cx="100" cy="80" r="46" fill="#e0ac69" stroke="#20203a" stroke-width="2.5"/>`
    + `<path d="M56 78 Q56 34 100 34 Q144 34 144 78 L144 82 L56 82 Z" fill="#2e7d4f"/><rect x="56" y="72" width="88" height="12" rx="6" fill="#1d5c38"/>`
    + `<circle cx="100" cy="34" r="7" fill="#f2c230"/>`
    + eyes + mouth
    + `<path d="M88 128 Q100 134 112 128 Q100 142 88 128 Z" fill="#5a3a1e" stroke="#20203a" stroke-width="1.5"/>`
    + `<path d="M70 70 Q100 60 130 70" fill="none" stroke="#20203a" stroke-width="1.5" opacity=".4"/>`
    + chinScratch
    + `</svg>`;
}

// --- the seven older open shops ---

function gearHeadsInner() {
  const colors = ['#ff2d95', '#00e5ff', '#ff9a00', '#7c4dff', '#39ff88'];
  const capes = colors.map((c, i) => '<path d="M0 0l-13 84h26Z" transform="translate(' + (190 + i * 100) + ' 152)" fill="' + c + '"/>').join('');
  return '<path d="M150 152h500" stroke="#8b5a2b" stroke-width="7" stroke-linecap="round"/>'
    + capes
    + '<ellipse cx="140" cy="290" rx="30" ry="10" fill="#ff9a00"/><rect x="137" y="262" width="6" height="28" fill="#8b5a2b"/>'
    + '<ellipse cx="660" cy="290" rx="30" ry="10" fill="#00e5ff"/><rect x="657" y="262" width="6" height="28" fill="#8b5a2b"/>'
    + caption('#7c4dff', 'OUTFITS · CAPES · HATS · BOOTS');
}

function charmOffensiveInner() {
  return '<rect x="110" y="200" width="580" height="10" rx="4" fill="#8b5a2b"/>'
    + '<path d="M200 160 150 130v60Z" fill="#ff7ac0"/><path d="M200 160l50-30v60Z" fill="#ff7ac0"/><circle cx="200" cy="160" r="10" fill="#e23b8a"/>'
    + '<circle cx="375" cy="160" r="22" fill="none" stroke="#00e5ff" stroke-width="5"/><circle cx="425" cy="160" r="22" fill="none" stroke="#00e5ff" stroke-width="5"/><path d="M397 160h6" stroke="#00e5ff" stroke-width="5"/>'
    + '<circle cx="560" cy="160" r="18" fill="#ffe9b0"/><circle cx="568" cy="154" r="15" fill="#1a1a2e"/>'
    + '<path d="M300 210v22" stroke="#ffd24d" stroke-width="3"/><circle cx="300" cy="250" r="18" fill="#ffd24d"/><circle cx="300" cy="250" r="8" fill="#fff" opacity=".6"/>'
    + '<path d="M500 250l-14-10v20Z" fill="#ff7ac0"/><path d="M500 250l14-10v20Z" fill="#ff7ac0"/><circle cx="500" cy="250" r="4" fill="#e23b8a"/>'
    + caption('#00e5ff', 'BOWS · GLASSES · CHARMS · RIBBONS');
}

function frameOfReferenceInner() {
  return '<rect x="120" y="140" width="140" height="120" fill="#2a1a3d" stroke="#8b5a2b" stroke-width="8"/>'
    + '<circle cx="190" cy="195" r="26" fill="#ffe9b0"/><path d="M140 245h100" stroke="#5da86a" stroke-width="6"/>'
    + '<rect x="330" y="140" width="140" height="120" fill="#101d24" stroke="#00e5ff" stroke-width="5" filter="url(#glow)"/>'
    + '<path d="M400 165l8 18 19 2-14 13 4 19-17-10-17 10 4-19-14-13 19-2Z" fill="#ffd24d"/>'
    + '<rect x="540" y="140" width="140" height="120" fill="#2a1a3d" stroke="#ffd24d" stroke-width="8"/>'
    + '<circle cx="570" cy="170" r="6" fill="#ffd24d"/><circle cx="650" cy="170" r="6" fill="#ffd24d"/><circle cx="570" cy="230" r="6" fill="#ffd24d"/><circle cx="650" cy="230" r="6" fill="#ffd24d"/>'
    + '<ellipse cx="610" cy="205" rx="34" ry="24" fill="#ff7ac0"/>'
    + caption('#ff2d95', 'ONE FRAME DRESSES EVERY PICTURE');
}

function sceneItAllInner() {
  return '<rect x="140" y="120" width="520" height="170" rx="10" fill="#1a1a2e" stroke="#ff9a00" stroke-width="3"/>'
    + '<rect x="160" y="138" width="480" height="134" rx="6" fill="#ffb347"/>'
    + '<circle cx="400" cy="190" r="26" fill="#ffe9b0"/>'
    + '<path d="M160 150q240-50 480 0" stroke="#39ff88" stroke-width="6" fill="none" opacity=".75"/>'
    + '<path d="M160 170q240-50 480 0" stroke="#b967ff" stroke-width="5" fill="none" opacity=".6"/>'
    + '<path d="M160 240q120-50 240 0t240 0v32H160Z" fill="#5da86a"/>'
    + caption('#ff9a00', 'FIGHT SOMEWHERE BEAUTIFUL');
}

function sweetRollInner() {
  const row1 = ['#ff2d95', '#00e5ff', '#ff9a00', '#39ff88', '#7c4dff'];
  const row2 = ['#ff7ac0', '#8ef4ff', '#ffd24d', '#ff6b6b', '#c9a6ff'];
  const jars1 = row1.map((c, i) => miniJar(150 + i * 100, 142, 70, 70, c)).join('');
  const jars2 = row2.map((c, i) => miniJar(160 + i * 100, 252, 50, 50, c)).join('');
  return '<rect x="120" y="212" width="560" height="10" rx="4" fill="#8b5a2b"/>'
    + jars1
    + '<rect x="120" y="302" width="560" height="8" rx="4" fill="#8b5a2b"/>'
    + jars2
    + caption('#ff7ac0', 'JARS OF EVERY COLOR');
}

function yeastOfBurdenInner() {
  return '<rect x="130" y="150" width="540" height="150" rx="12" fill="#2a1a3d" stroke="#ff9a00" stroke-width="3"/>'
    + '<rect x="150" y="170" width="500" height="110" rx="8" fill="#ffe9b0" opacity=".14"/>'
    + '<ellipse cx="220" cy="255" rx="46" ry="32" fill="#ff7ac0"/><circle cx="220" cy="232" r="10" fill="#fff"/>'
    + '<ellipse cx="340" cy="260" rx="40" ry="26" fill="#ffb347"/>'
    + '<ellipse cx="460" cy="256" rx="44" ry="30" fill="#8ef4ff"/><circle cx="450" cy="234" r="8" fill="#ff2d95"/><circle cx="470" cy="242" r="6" fill="#39ff88"/>'
    + '<ellipse cx="580" cy="260" rx="38" ry="24" fill="#c9a6ff"/>'
    + '<path class="steam" d="M220 212q5-12 0-20" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round"/>'
    + '<path class="steam s2" d="M460 214q5-12 0-20" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round"/>'
    + caption('#ffb347', 'FRESH FROM THE OVENS, STILL WARM');
}

function dailyGrindInner() {
  const mug = (x, c) => '<rect x="' + x + '" y="180" width="44" height="50" rx="6" fill="' + c + '"/>'
    + '<path d="M' + (x + 44) + ' 192q18 4 0 26" stroke="' + c + '" stroke-width="6" fill="none"/>';
  const steam = (x) => '<path class="steam" d="M' + x + ' 170q5-12 0-20" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round"/>';
  return '<path d="M400 100v14" stroke="#8b5a2b" stroke-width="4"/><circle cx="400" cy="130" r="16" fill="#ffb347" opacity=".9"/>'
    + mug(150, '#ffe9b0') + mug(250, '#ff9a00') + mug(350, '#8ef4ff') + mug(450, '#ff7ac0') + mug(550, '#39ff88')
    + steam(172) + steam(272) + steam(372) + steam(472) + steam(572)
    + '<rect x="120" y="230" width="560" height="70" rx="8" fill="#3a2a5e" stroke="#8b5a2b" stroke-width="3"/>'
    + caption('#ffd28a', 'STEAM · WARM LIGHT · CUPS ON COUNTERS');
}

// --- the two locked shops (shut doors, promise on the wall) ---

function lockedInner(kind) {
  const deco = kind === 'armor'
    ? '<path d="M250 160h70l6 90q-41 18-82 0Z" fill="#9aa4c0"/><path d="M250 160h70v22H250Z" fill="#c9d2ee"/><circle cx="285" cy="200" r="7" fill="#ffe9b0"/>'
      + '<path d="M480 160h70l6 90q-41 18-82 0Z" fill="#8a94b8"/><path d="M480 160h70v22H480Z" fill="#c9d2ee"/><circle cx="515" cy="200" r="7" fill="#ffe9b0"/>'
    : '<line x1="240" y1="160" x2="360" y2="270" stroke="#c9d2ee" stroke-width="8" stroke-linecap="round"/><line x1="360" y1="160" x2="240" y2="270" stroke="#c9d2ee" stroke-width="8" stroke-linecap="round"/>'
      + '<line x1="460" y1="160" x2="580" y2="270" stroke="#c9d2ee" stroke-width="8" stroke-linecap="round"/><line x1="580" y1="160" x2="460" y2="270" stroke="#c9d2ee" stroke-width="8" stroke-linecap="round"/>'
      + '<circle cx="400" cy="215" r="14" fill="#ffe9b0" opacity=".9"/>';
  return '<rect x="180" y="120" width="440" height="160" rx="12" fill="#1a1a2e" stroke="#5a5a78" stroke-width="3"/>'
    + deco
    + '<rect x="330" y="252" width="140" height="40" rx="8" fill="#2a1a0c" stroke="#8b5a2b" stroke-width="3"/>'
    + '<text x="400" y="279" text-anchor="middle" fill="#ffd28a" font-size="18" font-weight="800">COMING SOON</text>'
    + caption('#8a94b8', 'A PROMISE ON THE WALL, NOT YET OPEN');
}

function genericInner() {
  return '<rect x="330" y="130" width="140" height="160" rx="8" fill="#ffe9b0" opacity=".85" stroke="#8b5a2b" stroke-width="3"/>'
    + '<line x1="400" y1="130" x2="400" y2="290" stroke="#8b5a2b" stroke-width="5"/>'
    + caption('#00e5ff', 'STEP INSIDE');
}

const SHOP_SCENES = {
  'gear-heads': gearHeadsInner,
  'charm-offensive': charmOffensiveInner,
  'frame-of-reference': frameOfReferenceInner,
  'scene-it-all': sceneItAllInner,
  'sweet-roll': sweetRollInner,
  'yeast-of-burden': yeastOfBurdenInner,
  'daily-grind': dailyGrindInner,
  'alchemist': alchemistInner,
  'trainers-trunk': trainersTrunkInner,
  'forever-23': forever23Inner,
  'pac-buns': pacBunsInner,
  'common-thread': commonThreadInner,
  'heavy-metal': heavyMetalInner,
  'plate-expectations': () => lockedInner('armor'),
  'axe-me-anything': () => lockedInner('weapons'),
};

// Picture of one shop — a storefront/interior scene in the alley look.
// Unknown shop ids get a generic lit doorway, never an empty string.
export function mallShopSceneSvg(shopId) {
  const shop = getShop(shopId);
  if (!shop) return shopSceneShell({ name: 'Unknown Shop' }, '#00e5ff', genericInner());
  const meta = MALL_SHOP_SIGNS[shopId] || { sign: '#00e5ff' };
  const inner = (SHOP_SCENES[shopId] || genericInner)();
  return shopSceneShell(shop, meta.sign, inner);
}
