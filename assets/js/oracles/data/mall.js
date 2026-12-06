// Oracles — Cosmetics Mall data (pure data, no DOM).
// Source: oracles-battle-system-design.md v8 §12.
// Shop names are the doc's proposed names — Chris can rename any of them.
// PRICES ARE PROPOSED PLACEHOLDERS (doc §12 sets no prices): the doc's rule
// is only that common costs a few Lucre (a few days of check-ins) and rare /
// limited costs a lot more (weeks of saving, or a lucky wager streak).
// Every price below is marked PROPOSED for Chris to correct.
// Cosmetics only, visual only, NEVER a stat/move/battle effect — a
// dressed-up Oracle fights exactly like a plain one.
// Locked shops (Plate Expectations — armor; Axe Me Anything — weapons) are
// visible with lit signs + "Coming soon" signs, doors shut: NOTHING from
// them is buyable, equippable, or previewable before the later patch.

export const MALL_SHOPS = [
  { id: 'wearwolves', name: 'Wearwolves', tagline: 'Clothing, front and center', kind: 'clothing', locked: false, blurb: 'Outfits, capes, hats, scarves, and boots — capes on display, hats on stands, outfits in the windows. Dressing your Oracle is the Mall\'s headline.' },
  { id: 'charm-offensive', name: 'The Charm Offensive', tagline: 'Accessories', kind: 'accessories', locked: false, blurb: 'Bows, glasses, charms, and ribbons — the little things that make an Oracle yours.' },
  { id: 'frame-of-reference', name: 'Frame of Reference', tagline: 'Picture frames', kind: 'frames', locked: false, blurb: 'Profile and showcase frames, plain to ornate — one frame dresses every picture you show.' },
  { id: 'scene-it-all', name: 'Scene It All', tagline: 'Battle backgrounds', kind: 'backgrounds', locked: false, blurb: 'Arena backdrops for the battle page — fight somewhere beautiful.' },
  { id: 'sweet-roll', name: 'The Sweet Roll', tagline: 'Candy shop', kind: 'candy', locked: false, blurb: 'Candy-themed treats for your Oracle\'s showcase — jars of every color.' },
  { id: 'yeast-of-burden', name: 'The Yeast of Burden', tagline: 'Bakery', kind: 'bakery', locked: false, blurb: 'Cake-, roll-, and sweet-themed treats — fresh from the ovens, still warm.' },
  { id: 'daily-grind', name: 'The Daily Grind', tagline: 'Coffee shop', kind: 'coffee', locked: false, blurb: 'Cozy drinks, mugs, and warm scarves — steam, warm light, cups on counters.' },
  { id: 'plate-expectations', name: 'Plate Expectations', tagline: 'Armor shop', kind: 'armor', locked: true, blurb: 'Armor for Oracles — shining plate on stands. Locked until the later weapons/armor patch.' },
  { id: 'axe-me-anything', name: 'Axe Me Anything', tagline: 'Weapon shop', kind: 'weapons', locked: true, blurb: 'Weapons for Oracles — blades on the wall. Locked until the later weapons/armor patch.' },
];

export const OPEN_SHOPS = MALL_SHOPS.filter((s) => !s.locked);
export const LOCKED_SHOPS = MALL_SHOPS.filter((s) => s.locked);

// Slots: outfit / accessory / treat are equipped PER ORACLE (one of each at
// a time); frame / background are ACCOUNT-WIDE (one frame dresses every
// picture you show, one background dresses every battle).
export const MALL_SLOTS = ['outfit', 'accessory', 'treat', 'frame', 'background'];
export const PER_ORACLE_SLOTS = ['outfit', 'accessory', 'treat'];
export const ACCOUNT_SLOTS = ['frame', 'background'];
export const SLOT_LABELS = {
  outfit: 'Outfit', accessory: 'Accessory', treat: 'Showcase treat',
  frame: 'Frame', background: 'Battle background',
};

// Stock — real inventory for the 7 open shops, nothing for the 2 locked
// shops (they have no stock rows at all, so nothing can leak into a cart).
// priceLucre: PROPOSED placeholder (see header). rarity: common | uncommon |
// rare | limited. Limited items are the seasonal/limited drops (doc §12).
export const MALL_ITEMS = [
  // Wearwolves — clothing (slot: outfit, per Oracle, one at a time)
  { id: 'ember-cape', shopId: 'wearwolves', name: 'Ember Cape', slot: 'outfit', rarity: 'common', priceLucre: 5, blurb: 'A warm ember-orange cape, singed at the hem. Smells faintly of campfire.' },
  { id: 'moss-cloak', shopId: 'wearwolves', name: 'Moss Cloak', slot: 'outfit', rarity: 'common', priceLucre: 4, blurb: 'A soft green cloak with real moss on the shoulders. Very Terra.' },
  { id: 'moonlit-hat', shopId: 'wearwolves', name: 'Moonlit Hat', slot: 'outfit', rarity: 'common', priceLucre: 5, blurb: 'A wide-brimmed hat the color of moonlight. The brim glows faintly at night.' },
  { id: 'starry-scarf', shopId: 'wearwolves', name: 'Starry Scarf', slot: 'outfit', rarity: 'common', priceLucre: 6, blurb: 'A long scarf patterned with tiny stitched stars. Trails behind dramatically.' },
  { id: 'storm-boots', shopId: 'wearwolves', name: 'Storm Boots', slot: 'outfit', rarity: 'uncommon', priceLucre: 12, blurb: 'Little boots that spark faintly with every step. Jupitar-approved.' },
  { id: 'royal-regalia', shopId: 'wearwolves', name: 'Royal Regalia', slot: 'outfit', rarity: 'rare', priceLucre: 40, blurb: 'A gold-trimmed robe fit for a Sanctuary monarch. Weeks of saving, worth every Lucre.' },
  // The Charm Offensive — accessories (slot: accessory, per Oracle)
  { id: 'ribbon-bow', shopId: 'charm-offensive', name: 'Ribbon Bow', slot: 'accessory', rarity: 'common', priceLucre: 3, blurb: 'A big bright bow. Ties any look together.' },
  { id: 'round-glasses', shopId: 'charm-offensive', name: 'Round Glasses', slot: 'accessory', rarity: 'common', priceLucre: 5, blurb: 'Round spectacles for a very wise little Oracle. Minerva-approved.' },
  { id: 'lucky-charm', shopId: 'charm-offensive', name: 'Lucky Charm', slot: 'accessory', rarity: 'common', priceLucre: 4, blurb: 'A tiny four-leaf clover charm. Does nothing — it is cosmetic, like everything here.' },
  { id: 'moon-earring', shopId: 'charm-offensive', name: 'Moon Earring', slot: 'accessory', rarity: 'uncommon', priceLucre: 10, blurb: 'A crescent-moon earring that catches the light. Trivia-approved.' },
  { id: 'star-spectacles', shopId: 'charm-offensive', name: 'Star Spectacles', slot: 'accessory', rarity: 'uncommon', priceLucre: 14, blurb: 'Star-shaped glasses. Impossible to look serious in. That is the point.' },
  { id: 'golden-locket', shopId: 'charm-offensive', name: 'Golden Locket', slot: 'accessory', rarity: 'rare', priceLucre: 35, blurb: 'A golden locket that opens to a tiny portrait of your partner Oracle.' },
  // Frame of Reference — frames (slot: frame, account-wide)
  { id: 'wooden-frame', shopId: 'frame-of-reference', name: 'Wooden Frame', slot: 'frame', rarity: 'common', priceLucre: 3, blurb: 'A carved-wood frame to match the Sanctuary signs. Simple, honest, warm.' },
  { id: 'neon-frame', shopId: 'frame-of-reference', name: 'Neon Frame', slot: 'frame', rarity: 'common', priceLucre: 6, blurb: 'A glowing RGB neon frame — the futuristic look from the battle page, around your picture.' },
  { id: 'starlight-frame', shopId: 'frame-of-reference', name: 'Starlight Frame', slot: 'frame', rarity: 'uncommon', priceLucre: 15, blurb: 'A frame of woven starlight. Your showcase picture shimmers at the edges.' },
  { id: 'gilded-frame', shopId: 'frame-of-reference', name: 'Gilded Frame', slot: 'frame', rarity: 'rare', priceLucre: 45, blurb: 'An ornate gilded frame with tiny candy motifs in the corners. The fancy one.' },
  { id: 'festival-frame', shopId: 'frame-of-reference', name: 'Festival Frame', slot: 'frame', rarity: 'limited', priceLucre: 80, blurb: 'A limited festival frame — paper lanterns and falling confetti. Rotates out; when it is gone, it is gone.' },
  // Scene It All — battle backgrounds (slot: background, account-wide)
  { id: 'meadow-dawn-bg', shopId: 'scene-it-all', name: 'Meadow Dawn', slot: 'background', rarity: 'common', priceLucre: 4, blurb: 'A sunny meadow at dawn. Your battles start with birdsong.' },
  { id: 'storm-sky-bg', shopId: 'scene-it-all', name: 'Storm Sky', slot: 'background', rarity: 'common', priceLucre: 6, blurb: 'Dark clouds, distant lightning. The arena feels bigger under a storm.' },
  { id: 'moonlit-glade-bg', shopId: 'scene-it-all', name: 'Moonlit Glade', slot: 'background', rarity: 'uncommon', priceLucre: 12, blurb: 'A quiet glade under a full moon. Trivia Oracles feel right at home.' },
  { id: 'ember-field-bg', shopId: 'scene-it-all', name: 'Ember Field', slot: 'background', rarity: 'uncommon', priceLucre: 12, blurb: 'A field of drifting embers at dusk. Vulcan Oracles love it.' },
  { id: 'aurora-veil-bg', shopId: 'scene-it-all', name: 'Aurora Veil', slot: 'background', rarity: 'rare', priceLucre: 38, blurb: 'The sky itself ripples green and violet over the arena. Breathtaking.' },
  // The Sweet Roll — candy (slot: treat, per Oracle showcase treat)
  { id: 'candy-cane-treat', shopId: 'sweet-roll', name: 'Candy Cane Treat', slot: 'treat', rarity: 'common', priceLucre: 3, blurb: 'A striped candy cane for your Oracle to show off. Sweet, not edible (probably).' },
  { id: 'gumdrop-buddy', shopId: 'sweet-roll', name: 'Gumdrop Buddy', slot: 'treat', rarity: 'common', priceLucre: 4, blurb: 'A wobbly gumdrop companion that rides on your Oracle\'s shoulder.' },
  { id: 'swirl-lollipop', shopId: 'sweet-roll', name: 'Swirl Lollipop', slot: 'treat', rarity: 'common', priceLucre: 5, blurb: 'A giant swirl lollipop, bigger than your Oracle\'s head. A statement piece.' },
  { id: 'rock-candy-cluster', shopId: 'sweet-roll', name: 'Rock Candy Cluster', slot: 'treat', rarity: 'uncommon', priceLucre: 9, blurb: 'A glittering cluster of rock candy crystals. Catches the light beautifully.' },
  { id: 'golden-truffle', shopId: 'sweet-roll', name: 'Golden Truffle', slot: 'treat', rarity: 'rare', priceLucre: 30, blurb: 'A single golden truffle in a tiny velvet box. The candy shop\'s crown jewel.' },
  // The Yeast of Burden — bakery (slot: treat, per Oracle showcase treat)
  { id: 'warm-bread-roll', shopId: 'yeast-of-burden', name: 'Warm Bread Roll', slot: 'treat', rarity: 'common', priceLucre: 3, blurb: 'A warm bread roll, still steaming. Your Oracle carries it like treasure.' },
  { id: 'cinnamon-roll', shopId: 'yeast-of-burden', name: 'Cinnamon Roll', slot: 'treat', rarity: 'common', priceLucre: 5, blurb: 'A cinnamon roll with a perfect swirl. The bakery\'s best seller.' },
  { id: 'berry-tart', shopId: 'yeast-of-burden', name: 'Berry Tart', slot: 'treat', rarity: 'uncommon', priceLucre: 11, blurb: 'A glossy berry tart, jewel-bright. Almost too pretty to show off. Almost.' },
  { id: 'honey-bun', shopId: 'yeast-of-burden', name: 'Honey Bun', slot: 'treat', rarity: 'uncommon', priceLucre: 10, blurb: 'A sticky honey bun, glazed to a shine. Your Oracle will not share it.' },
  { id: 'royal-cake', shopId: 'yeast-of-burden', name: 'Royal Celebration Cake', slot: 'treat', rarity: 'rare', priceLucre: 42, blurb: 'A three-tier celebration cake with candy candles. For the grandest Oracles.' },
  // The Daily Grind — coffee (slot: treat, per Oracle showcase treat)
  { id: 'warm-mug', shopId: 'daily-grind', name: 'Warm Mug', slot: 'treat', rarity: 'common', priceLucre: 4, blurb: 'A chipped ceramic mug, warm to the touch. The coffee shop\'s house mug.' },
  { id: 'steamy-latte', shopId: 'daily-grind', name: 'Steamy Latte', slot: 'treat', rarity: 'common', priceLucre: 5, blurb: 'A steamy latte with a heart in the foam. Cozy, always.' },
  { id: 'cozy-knit-scarf', shopId: 'daily-grind', name: 'Cozy Knit Scarf', slot: 'treat', rarity: 'common', priceLucre: 6, blurb: 'A hand-knitted scarf from the coffee shop\'s lost-and-found basket. Warm and soft.' },
  { id: 'midnight-cocoa', shopId: 'daily-grind', name: 'Midnight Cocoa', slot: 'treat', rarity: 'uncommon', priceLucre: 10, blurb: 'A dark cocoa with a swirl of cream, served after midnight. Nox-approved.' },
  { id: 'golden-roast-beans', shopId: 'daily-grind', name: 'Golden Roast Beans', slot: 'treat', rarity: 'rare', priceLucre: 32, blurb: 'A pouch of golden-roasted beans from the far background roastery. The smell alone is worth it.' },
];

export function getShop(shopId) {
  return MALL_SHOPS.find((s) => s.id === shopId) || null;
}

export function getMallItem(itemId) {
  return MALL_ITEMS.find((i) => i.id === itemId) || null;
}

// Stock for one shop — empty for locked shops (they have no stock rows).
export function itemsForShop(shopId) {
  const shop = getShop(shopId);
  if (!shop || shop.locked) return [];
  return MALL_ITEMS.filter((i) => i.shopId === shopId);
}
