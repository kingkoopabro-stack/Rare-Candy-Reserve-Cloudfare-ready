// Oracles — Mall data (pure data, no DOM).
// Source: oracles-battle-system-design.md v8 §12.
// Shop names are the doc's proposed names — Chris can rename any of them.
// PRICES ARE PROPOSED PLACEHOLDERS (doc §12 sets no prices): the doc's rule
// is only that common costs a few Lucre (a few days of check-ins) and rare /
// limited costs a lot more (weeks of saving, or a lucky wager streak).
// Every price below is marked PROPOSED for Chris to correct.
// Cosmetics, potions, and trainer clothes only — visual / consumable only,
// NEVER a stat/move/battle effect: a dressed-up Oracle fights exactly like
// a plain one, and a potion only restores HP/SP from the Bag.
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
  { id: 'alchemist', name: 'The Alchemist', tagline: 'Potions & elixirs', kind: 'potions', locked: false, blurb: 'Bubbling flasks and bottled wonders — potions for battle, brewed fresh.' },
  { id: 'trainers-trunk', name: "The Trainer's Trunk", tagline: 'Trainer threads', kind: 'clothing', locked: false, blurb: 'Shirts, pants, shoes, and hats for your trainer — dress the part.' },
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
  consumable: 'Consumable', held: 'Held item',
  'trainer-shirt': 'Trainer shirt', 'trainer-pants': 'Trainer pants',
  'trainer-shoes': 'Trainer shoes', 'trainer-hat': 'Trainer hat',
};

// Trainer-clothing slots (avatar wardrobe styles, one style id per item).
// A clothing item's id IS the avatar style id it unlocks (see avatar.js).
export const TRAINER_SLOTS = ['trainer-shirt', 'trainer-pants', 'trainer-shoes', 'trainer-hat'];
// Avatar styles every trainer starts with for free — never sold in the Mall.
export const DEFAULT_TRAINER_STYLES = ['plain-tee', 'plain-pants', 'plain-shoes', 'no-hat'];

// Stock — real inventory for the 9 open shops, nothing for the 2 locked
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
  // Wearwolves — held items (slot: held, one per Oracle at a time, battle
  // effect when held; bought into the Bag like potions, equipped in battle)
  { id: 'divers-suit', shopId: 'wearwolves', name: 'Divers Suit', slot: 'held', rarity: 'uncommon', priceLucre: 15, icon: 'divers-suit', blurb: 'A sleek diving suit. Halves damage from Neptune (water) moves while your Oracle wears it.' },
  { id: 'spiked-armor', shopId: 'wearwolves', name: 'Spiked Armor', slot: 'held', rarity: 'rare', priceLucre: 30, icon: 'spiked-armor', blurb: 'Armor covered in spikes. Anyone who hits the wearer with a physical move takes damage back.' },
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
  // The Alchemist — potions (PROPOSED prices, see header). Potions live
  // in the Bag (see bag.js), never in state.mall.owned.
  // `icon` is the key mall-icons.js resolves to the item's picture.
  { id: 'health-pot', shopId: 'alchemist', name: 'Health Pot', slot: 'consumable', rarity: 'common', priceLucre: 3, icon: 'health-pot', blurb: 'Restores 20 HP. Stock up before a battle — your Bag holds them ready.' },
  { id: 'sp-pot', shopId: 'alchemist', name: 'SP Pot', slot: 'consumable', rarity: 'common', priceLucre: 3, icon: 'sp-pot', blurb: 'Restores 10 Skill Points. For when the moves run dry mid-fight.' },
  { id: 'love-potion', shopId: 'alchemist', name: 'Love Potion', slot: 'consumable', rarity: 'uncommon', priceLucre: 10, icon: 'love-potion', blurb: 'A rose-pink potion. In battle, it makes the opposing Oracle fall head over heels for 3 turns — but only if your Oracle and theirs are different genders.' },
  // Extra Alchemist stock (PROPOSED, Dec 6): the shop felt sparse at 3
  // items next to the 16-item Trunk. These reuse ONLY the existing HP/SP
  // restore mechanics — no new effect types. FLAG FOR COORDINATOR: bag.js
  // useItem() only knows health-pot / sp-pot today, so the Mighty pots,
  // Grand Elixir, and Love Potion need their use/battle effects wired by
  // the bag/engine work (out of Mall scope). Drop these three rows if
  // Chris prefers the exact 3-potion list.
  { id: 'mighty-health-pot', shopId: 'alchemist', name: 'Mighty Health Pot', slot: 'consumable', rarity: 'uncommon', priceLucre: 8, icon: 'mighty-health-pot', blurb: 'A double-strength brew. Restores 50 HP — for battles that really hurt.' },
  { id: 'mighty-sp-pot', shopId: 'alchemist', name: 'Mighty SP Pot', slot: 'consumable', rarity: 'uncommon', priceLucre: 6, icon: 'mighty-sp-pot', blurb: 'A double-strength brew. Restores 25 Skill Points — keep the moves flowing.' },
  { id: 'grand-elixir', shopId: 'alchemist', name: 'Grand Elixir', slot: 'consumable', rarity: 'rare', priceLucre: 30, icon: 'grand-elixir', blurb: 'A golden elixir, the Alchemist\'s masterpiece. Restores all HP and all SP in one sparkling sip.' },
  // The Trainer's Trunk — trainer clothes (PROPOSED prices, see header).
  // Each item's id IS the avatar style id it unlocks, and `avatarStyle`
  // repeats it for the shop UI. Defaults (plain-tee / plain-pants /
  // plain-shoes / no-hat) are free, never sold.
  // Trainer shirts (slot: trainer-shirt, avatar wardrobe)
  { id: 'ember-tee', shopId: 'trainers-trunk', name: 'Ember Tee', slot: 'trainer-shirt', rarity: 'common', priceLucre: 5, icon: 'ember-tee', avatarStyle: 'ember-tee', blurb: 'An ember-orange tee, warm as a campfire. Goes with everything in the Sanctuary.' },
  { id: 'moon-tee', shopId: 'trainers-trunk', name: 'Moon Tee', slot: 'trainer-shirt', rarity: 'uncommon', priceLucre: 12, icon: 'moon-tee', avatarStyle: 'moon-tee', blurb: 'A soft moon-pale tee with a little crescent stitched over the heart. Trivia-approved.' },
  { id: 'star-hoodie', shopId: 'trainers-trunk', name: 'Star Hoodie', slot: 'trainer-shirt', rarity: 'uncommon', priceLucre: 14, icon: 'star-hoodie', avatarStyle: 'star-hoodie', blurb: 'A deep-blue hoodie scattered with stitched stars. Cozy enough to nap in.' },
  { id: 'royal-jacket', shopId: 'trainers-trunk', name: 'Royal Jacket', slot: 'trainer-shirt', rarity: 'rare', priceLucre: 35, icon: 'royal-jacket', avatarStyle: 'royal-jacket', blurb: 'A gold-trimmed royal jacket, fit for a Sanctuary monarch. Weeks of saving, worth every Lucre.' },
  // Trainer pants (slot: trainer-pants, avatar wardrobe)
  { id: 'denim-jeans', shopId: 'trainers-trunk', name: 'Denim Jeans', slot: 'trainer-pants', rarity: 'common', priceLucre: 5, icon: 'denim-jeans', avatarStyle: 'denim-jeans', blurb: 'Classic denim jeans, broken in just right. The everyday pair.' },
  { id: 'cargo-pants', shopId: 'trainers-trunk', name: 'Cargo Pants', slot: 'trainer-pants', rarity: 'common', priceLucre: 6, icon: 'cargo-pants', avatarStyle: 'cargo-pants', blurb: 'Sturdy cargo pants with pockets for everything — potions, candy, spare Oracles.' },
  { id: 'moon-leggings', shopId: 'trainers-trunk', name: 'Moon Leggings', slot: 'trainer-pants', rarity: 'uncommon', priceLucre: 12, icon: 'moon-leggings', avatarStyle: 'moon-leggings', blurb: 'Dark leggings with a pale crescent at the ankle. Quiet, quick, moonlit.' },
  { id: 'royal-slacks', shopId: 'trainers-trunk', name: 'Royal Slacks', slot: 'trainer-pants', rarity: 'rare', priceLucre: 30, icon: 'royal-slacks', avatarStyle: 'royal-slacks', blurb: 'Pressed royal slacks with a gold stripe. For trainers with somewhere fancy to be.' },
  // Trainer shoes (slot: trainer-shoes, avatar wardrobe)
  { id: 'sneakers', shopId: 'trainers-trunk', name: 'Sneakers', slot: 'trainer-shoes', rarity: 'common', priceLucre: 4, icon: 'sneakers', avatarStyle: 'sneakers', blurb: 'Bright everyday sneakers, built for chasing Oracles down the alley.' },
  { id: 'boots', shopId: 'trainers-trunk', name: 'Boots', slot: 'trainer-shoes', rarity: 'common', priceLucre: 6, icon: 'boots', avatarStyle: 'boots', blurb: 'Sturdy boots, rain-slicked and ready. The cobbles do not stand a chance.' },
  { id: 'moon-slippers', shopId: 'trainers-trunk', name: 'Moon Slippers', slot: 'trainer-shoes', rarity: 'uncommon', priceLucre: 10, icon: 'moon-slippers', avatarStyle: 'moon-slippers', blurb: 'Soft moon-pale slippers, quiet as a night in the Sanctuary. Indoor royalty.' },
  { id: 'royal-boots', shopId: 'trainers-trunk', name: 'Royal Boots', slot: 'trainer-shoes', rarity: 'rare', priceLucre: 32, icon: 'royal-boots', avatarStyle: 'royal-boots', blurb: 'Polished royal boots with gold trim. Every step sounds important.' },
  // Trainer hats (slot: trainer-hat, avatar wardrobe)
  { id: 'cap', shopId: 'trainers-trunk', name: 'Cap', slot: 'trainer-hat', rarity: 'common', priceLucre: 4, icon: 'cap', avatarStyle: 'cap', blurb: 'A bright cap with a stiff brim. Keeps the alley sun out of your eyes.' },
  { id: 'beanie', shopId: 'trainers-trunk', name: 'Beanie', slot: 'trainer-hat', rarity: 'common', priceLucre: 5, icon: 'beanie', avatarStyle: 'beanie', blurb: 'A soft knitted beanie, warm as a hug from the Daily Grind.' },
  { id: 'wide-hat', shopId: 'trainers-trunk', name: 'Wide Hat', slot: 'trainer-hat', rarity: 'uncommon', priceLucre: 11, icon: 'wide-hat', avatarStyle: 'wide-hat', blurb: 'A wide-brimmed hat, moonlit at the edges. The brim glows faintly at night.' },
  { id: 'headband', shopId: 'trainers-trunk', name: 'Headband', slot: 'trainer-hat', rarity: 'common', priceLucre: 5, icon: 'headband', avatarStyle: 'headband', blurb: 'A sunny headband that keeps your hair out of the battle. Simple, sporty, ready.' },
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
