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
  { id: 'gear-heads', name: 'Gear Heads', tagline: 'Clothing, front and center', kind: 'clothing', locked: false, blurb: 'Outfits, capes, hats, scarves, and boots — capes on display, hats on stands, outfits in the windows. Dressing your Oracle is the Mall\'s headline.' },
  { id: 'charm-offensive', name: 'The Charm Offensive', tagline: 'Accessories', kind: 'accessories', locked: false, blurb: 'Bows, glasses, charms, and ribbons — the little things that make an Oracle yours.' },
  { id: 'frame-of-reference', name: 'Frame of Reference', tagline: 'Picture frames', kind: 'frames', locked: false, blurb: 'Profile and showcase frames, plain to ornate — one frame dresses every picture you show.' },
  { id: 'scene-it-all', name: 'Scene It All', tagline: 'Battle backgrounds', kind: 'backgrounds', locked: false, blurb: 'Arena backdrops for the battle page — fight somewhere beautiful.' },
  { id: 'sweet-roll', name: 'The Sweet Roll', tagline: 'Candy shop', kind: 'candy', locked: false, blurb: 'Candy-themed treats for your Oracle\'s showcase — jars of every color.' },
  { id: 'yeast-of-burden', name: 'The Yeast of Burden', tagline: 'Bakery', kind: 'bakery', locked: false, blurb: 'Cake-, roll-, and sweet-themed treats — fresh from the ovens, still warm.' },
  { id: 'daily-grind', name: 'The Daily Grind', tagline: 'Coffee shop', kind: 'coffee', locked: false, blurb: 'Cozy drinks, mugs, and warm scarves — steam, warm light, cups on counters.' },
  { id: 'alchemist', name: 'The Alchemist', tagline: 'Potions & elixirs', kind: 'potions', locked: false, blurb: 'Bubbling flasks and bottled wonders — potions for battle, brewed fresh.' },
  { id: 'trainers-trunk', name: "The Trainer's Trunk", tagline: 'Trainer threads', kind: 'clothing', locked: false, blurb: 'Shirts, pants, shoes, and hats for your trainer — dress the part.' },
  { id: 'forever-23', name: 'Forever 23', tagline: "Girls' fashion", kind: 'clothing', locked: false, blurb: 'Skirts, dresses, and sweet things for the girls — school-girl plaids, skater flares, and party dresses. Forever young, forever 23.' },
  { id: 'pac-buns', name: 'Pac Buns', tagline: "Boys' threads", kind: 'clothing', locked: false, blurb: 'Coats, shades, and broad blades for the boys — drifter coats, merc sweaters, and gear that means business.' },
  { id: 'common-thread', name: 'The Common Thread', tagline: 'For every trainer', kind: 'clothing', locked: false, blurb: 'One shop for every trainer — kimonos, fur stoles, wolf ears, and blades. No labels, just looks.' },
  { id: 'jimbobs', name: "Jimbob's", tagline: 'Held gear & traps', kind: 'held-gear', locked: false, blurb: 'A crooked wooden shack nailed together by Jimbob himself — traps, brands, boots and battle gear for your Aeon. Every piece helps one way and hurts another. That is the deal.' },
  { id: 'heavy-metal', name: 'Heavy Metal', tagline: 'Piercing kiosk', kind: 'piercings', locked: false, blurb: 'A little pagoda kiosk that sells piercings — run by Bud. He will put some metal in ya. Probably.' },
  { id: 'plate-expectations', name: 'Plate Expectations', tagline: 'Armor shop', kind: 'armor', locked: true, blurb: 'Armor for Oracles — shining plate on stands. Doors shut for now — the fitting room is still being built.' },
  { id: 'axe-me-anything', name: 'Axe Me Anything', tagline: 'Weapon shop', kind: 'weapons', locked: true, blurb: 'Weapons for Oracles — blades on the wall. Doors shut for now — the fitting room is still being built.' },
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
  'trainer-undershirt': 'Trainer undershirt', 'trainer-overshirt': 'Trainer overshirt',
  'trainer-skirt': 'Trainer skirt', 'trainer-dress': 'Trainer dress',
  'trainer-accessory': 'Trainer accessory', 'trainer-backitem': 'Trainer back item',
  'trainer-piercing': 'Trainer piercing',
};

// Trainer-clothing slots (avatar wardrobe styles, one style id per item).
// A clothing item's id IS the avatar style id it unlocks (see avatar.js).
export const TRAINER_SLOTS = ['trainer-shirt', 'trainer-pants', 'trainer-shoes', 'trainer-hat', 'trainer-undershirt', 'trainer-overshirt', 'trainer-skirt', 'trainer-dress', 'trainer-accessory', 'trainer-backitem', 'trainer-piercing'];
// Avatar styles every trainer starts with for free — never sold in the Mall.
export const DEFAULT_TRAINER_STYLES = ['plain-tee', 'plain-pants', 'plain-shoes', 'no-hat'];

// Stock — real inventory for the 9 open shops, nothing for the 2 locked
// shops (they have no stock rows at all, so nothing can leak into a cart).
// priceLucre: PROPOSED placeholder (see header). rarity: common | uncommon |
// rare | limited. Limited items are the seasonal/limited drops (doc §12).
export const MALL_ITEMS = [
  // Gear Heads — clothing (slot: outfit, per Oracle, one at a time)
  { id: 'ember-cape', shopId: 'gear-heads', name: 'Ember Cape', slot: 'outfit', rarity: 'common', priceLucre: 5, blurb: 'A warm ember-orange cape, singed at the hem. Smells faintly of campfire.' },
  { id: 'moss-cloak', shopId: 'gear-heads', name: 'Moss Cloak', slot: 'outfit', rarity: 'common', priceLucre: 4, blurb: 'A soft green cloak with real moss on the shoulders. Very Terra.' },
  { id: 'moonlit-hat', shopId: 'gear-heads', name: 'Moonlit Hat', slot: 'outfit', rarity: 'common', priceLucre: 5, blurb: 'A wide-brimmed hat the color of moonlight. The brim glows faintly at night.' },
  { id: 'starry-scarf', shopId: 'gear-heads', name: 'Starry Scarf', slot: 'outfit', rarity: 'common', priceLucre: 6, blurb: 'A long scarf patterned with tiny stitched stars. Trails behind dramatically.' },
  { id: 'storm-boots', shopId: 'gear-heads', name: 'Storm Boots', slot: 'outfit', rarity: 'uncommon', priceLucre: 12, blurb: 'Little boots that spark faintly with every step. Jupitar-approved.' },
  { id: 'royal-regalia', shopId: 'gear-heads', name: 'Royal Regalia', slot: 'outfit', rarity: 'rare', priceLucre: 40, blurb: 'A gold-trimmed robe fit for a Sanctuary monarch. Weeks of saving, worth every Lucre.' },
  // Gear Heads — held items (slot: held, one per Oracle at a time, battle
  // effect when held; bought into the Bag like potions, equipped in battle)
  { id: 'divers-suit', shopId: 'gear-heads', name: 'Divers Suit', slot: 'held', rarity: 'uncommon', priceLucre: 15, icon: 'divers-suit', blurb: 'A sleek diving suit. Halves damage from Neptune (water) moves while your Oracle wears it.' },
  { id: 'spiked-armor', shopId: 'gear-heads', name: 'Spiked Armor', slot: 'held', rarity: 'rare', priceLucre: 30, icon: 'spiked-armor', blurb: 'Armor covered in spikes. Anyone who hits the wearer with a physical move takes damage back.' },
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
  // Consumables (Chris, Dec 7 2026) — prices PROPOSED, Chris confirms.
  { id: 'atk-tonic', shopId: 'alchemist', name: 'ATK Tonic', slot: 'consumable', rarity: 'common', priceLucre: 5, blurb: 'In battle: ATK up one stage until the battle ends.' },
  { id: 'def-tonic', shopId: 'alchemist', name: 'DEF Tonic', slot: 'consumable', rarity: 'common', priceLucre: 5, blurb: 'In battle: DEF up one stage until the battle ends.' },
  { id: 'focus-tea', shopId: 'alchemist', name: 'Focus Tea', slot: 'consumable', rarity: 'common', priceLucre: 5, blurb: 'In battle: Sp ATK up one stage until the battle ends.' },
  { id: 'ward-tea', shopId: 'alchemist', name: 'Ward Tea', slot: 'consumable', rarity: 'common', priceLucre: 5, blurb: 'In battle: Sp DEF up one stage until the battle ends.' },
  { id: 'quickstep-soda', shopId: 'alchemist', name: 'Quickstep Soda', slot: 'consumable', rarity: 'common', priceLucre: 5, blurb: 'In battle: SPD up one stage until the battle ends.' },
  { id: 'energy-drink', shopId: 'alchemist', name: 'Energy Drink', slot: 'consumable', rarity: 'uncommon', priceLucre: 12, blurb: 'In battle: moves cost no SP for 3 turns.' },
  { id: 'lemonade', shopId: 'alchemist', name: 'Lemonade', slot: 'consumable', rarity: 'common', priceLucre: 4, blurb: 'Restores 15 Skill Points. Sweet, tart, ready.' },
  { id: 'citrus-soda', shopId: 'alchemist', name: 'Citrus Soda', slot: 'consumable', rarity: 'common', priceLucre: 3, blurb: 'Restores 8 Skill Points. Fizzy little pick-me-up.' },
  { id: 'sp-surge', shopId: 'alchemist', name: 'SP Surge', slot: 'consumable', rarity: 'uncommon', priceLucre: 14, blurb: 'Restores all Skill Points in one electric gulp.' },
  { id: 'berry-juice', shopId: 'alchemist', name: 'Berry Juice', slot: 'consumable', rarity: 'common', priceLucre: 6, blurb: 'Restores 35 HP. Pressed from Lantern Hollow berries.' },
  { id: 'honey-milk', shopId: 'alchemist', name: 'Honey Milk', slot: 'consumable', rarity: 'common', priceLucre: 3, blurb: 'Restores 15 HP. Warm, sweet, calming.' },
  { id: 'second-wind', shopId: 'alchemist', name: 'Second Wind', slot: 'consumable', rarity: 'uncommon', priceLucre: 16, blurb: 'Restores half of max HP. For when the fight turns.' },
  { id: 'wake-up-tea', shopId: 'alchemist', name: 'Wake-Up Tea', slot: 'consumable', rarity: 'common', priceLucre: 4, blurb: 'Wakes a sleeping Aeon right up.' },
  { id: 'antidote', shopId: 'alchemist', name: 'Antidote', slot: 'consumable', rarity: 'common', priceLucre: 4, blurb: 'Cures poison.' },
  { id: 'clarity-mint', shopId: 'alchemist', name: 'Clarity Mint', slot: 'consumable', rarity: 'common', priceLucre: 4, blurb: 'Cures confusion.' },
  { id: 'steady-tonic', shopId: 'alchemist', name: 'Steady Tonic', slot: 'consumable', rarity: 'common', priceLucre: 4, blurb: 'Cures paralysis.' },
  { id: 'heartbreak-cocoa', shopId: 'alchemist', name: 'Heartbreak Cocoa', slot: 'consumable', rarity: 'common', priceLucre: 4, blurb: 'Cures infatuation.' },
  { id: 'full-cure', shopId: 'alchemist', name: 'Full Cure', slot: 'consumable', rarity: 'uncommon', priceLucre: 10, blurb: 'Cures any status condition.' },
  { id: 'battle-broth', shopId: 'alchemist', name: 'Battle Broth', slot: 'consumable', rarity: 'uncommon', priceLucre: 9, blurb: 'Restores 25 HP and raises ATK one stage in battle.' },
  { id: 'guardian-soup', shopId: 'alchemist', name: 'Guardian Soup', slot: 'consumable', rarity: 'uncommon', priceLucre: 9, blurb: 'Restores 25 HP and raises DEF one stage in battle.' },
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
  // Forever 23 — girls' fashion (Dec 6, 2026). School-girl basics
  // (school blouse, pleated skirt) and tomboy basics (tomboy tank, denim
  // shorts) are FREE starters — never sold. Everything here is the
  // fancier half of the wardrobe. PROPOSED prices, Chris confirms.
  { id: 'skater-skirt', shopId: 'forever-23', name: 'Skater Skirt', slot: 'trainer-skirt', rarity: 'common', priceLucre: 8, icon: 'skater-skirt', avatarStyle: 'skater-skirt', blurb: 'A flared skater skirt that spins when you do. Pink, obviously.' },
  { id: 'long-skirt', shopId: 'forever-23', name: 'Long Skirt', slot: 'trainer-skirt', rarity: 'common', priceLucre: 10, icon: 'long-skirt', avatarStyle: 'long-skirt', blurb: 'A long flowing skirt, violet as dusk. For trainers who glide.' },
  { id: 'denim-skirt', shopId: 'forever-23', name: 'Denim Skirt', slot: 'trainer-skirt', rarity: 'common', priceLucre: 7, icon: 'denim-skirt', avatarStyle: 'denim-skirt', blurb: 'A sturdy denim skirt, everyday tough. Goes with everything.' },
  { id: 'sundress', shopId: 'forever-23', name: 'Sundress', slot: 'trainer-dress', rarity: 'common', priceLucre: 14, icon: 'sundress', avatarStyle: 'sundress', blurb: 'A sunny yellow sundress with tiny flowers. Summer, wearable.' },
  { id: 'party-dress', shopId: 'forever-23', name: 'Party Dress', slot: 'trainer-dress', rarity: 'rare', priceLucre: 30, icon: 'party-dress', avatarStyle: 'party-dress', blurb: 'A violet party dress with gold sparkle. For the grandest nights in the Sanctuary.' },
  { id: 'school-dress', shopId: 'forever-23', name: 'School Dress', slot: 'trainer-dress', rarity: 'uncommon', priceLucre: 16, icon: 'school-dress', avatarStyle: 'school-dress', blurb: 'The full school dress — sailor collar, pleated skirt, red ribbon. Class is in session.' },
  { id: 'sailor-top', shopId: 'forever-23', name: 'Sailor Top', slot: 'trainer-shirt', rarity: 'uncommon', priceLucre: 9, icon: 'sailor-top', avatarStyle: 'sailor-top', blurb: 'A sailor-collar top with a red ribbon. Pairs with the pleated skirt, obviously.' },
  { id: 'tomboy-overalls', shopId: 'forever-23', name: 'Tomboy Overalls', slot: 'trainer-dress', rarity: 'uncommon', priceLucre: 18, icon: 'tomboy-overalls', avatarStyle: 'tomboy-overalls', blurb: 'Denim overalls, built for climbing fences and chasing Oracles. Tomboy approved.' },
  { id: 'mary-janes', shopId: 'forever-23', name: 'Mary Janes', slot: 'trainer-shoes', rarity: 'common', priceLucre: 6, icon: 'mary-janes', avatarStyle: 'mary-janes', blurb: 'Classic black Mary Janes with a pale strap. School-girl standard issue.' },
  { id: 'lace-undershirt', shopId: 'forever-23', name: 'Lace Undershirt', slot: 'trainer-undershirt', rarity: 'common', priceLucre: 6, icon: 'lace-undershirt', avatarStyle: 'lace-undershirt', blurb: 'A cream undershirt with a lace edge and tiny red dots. Peeks out just so.' },
  // Pac Buns — boys' threads (Dec 6, 2026). Home of the Crimson Drifter
  // and Midnight Merc callback sets (see avatar.js ICONIC_SETS — secret
  // callbacks, never named after an IP holder). PROPOSED prices.
  { id: 'drifter-coat', shopId: 'pac-buns', name: 'Drifter Coat', slot: 'trainer-overshirt', rarity: 'rare', priceLucre: 35, icon: 'drifter-coat', avatarStyle: 'drifter-coat', blurb: 'A long red coat with gold trim, made for wandering. The Crimson Drifter look.' },
  { id: 'round-shades', shopId: 'pac-buns', name: 'Round Shades', slot: 'trainer-accessory', rarity: 'uncommon', priceLucre: 12, icon: 'round-shades', avatarStyle: 'round-shades', blurb: 'Round dark shades. Cool in any weather, indoors or out.' },
  { id: 'sleeveless-sweater', shopId: 'pac-buns', name: 'Sleeveless Sweater', slot: 'trainer-shirt', rarity: 'uncommon', priceLucre: 14, icon: 'sleeveless-sweater', avatarStyle: 'sleeveless-sweater', blurb: 'A deep-violet sleeveless turtleneck. The Midnight Merc look.' },
  { id: 'broad-blade', shopId: 'pac-buns', name: 'Broad Blade', slot: 'trainer-backitem', rarity: 'rare', priceLucre: 30, icon: 'broad-blade', avatarStyle: 'broad-blade', blurb: 'A huge broad blade worn on the back. Heavy, heroic, and impossible to miss.' },
  { id: 'cargo-shorts', shopId: 'pac-buns', name: 'Cargo Shorts', slot: 'trainer-pants', rarity: 'common', priceLucre: 6, icon: 'cargo-shorts', avatarStyle: 'cargo-shorts', blurb: 'Khaki cargo shorts with pockets for everything — potions, candy, spare Oracles.' },
  { id: 'flannel', shopId: 'pac-buns', name: 'Flannel', slot: 'trainer-overshirt', rarity: 'common', priceLucre: 10, icon: 'flannel', avatarStyle: 'flannel', blurb: 'A red flannel overshirt, open over whatever you are wearing. Lumberjack casual.' },
  { id: 'long-coat', shopId: 'pac-buns', name: 'Long Coat', slot: 'trainer-overshirt', rarity: 'rare', priceLucre: 28, icon: 'long-coat', avatarStyle: 'long-coat', blurb: 'A long black coat with a high collar. Mysterious, dramatic, dry in the rain.' },
  // The Common Thread — for every trainer (Dec 6, 2026). Home of the
  // Moonlit Pup and Pale Moon Lord callback sets. PROPOSED prices.
  { id: 'crimson-kimono', shopId: 'common-thread', name: 'Crimson Kimono', slot: 'trainer-shirt', rarity: 'uncommon', priceLucre: 20, icon: 'crimson-kimono', avatarStyle: 'crimson-kimono', blurb: 'A crimson kimono top with white trim. The Moonlit Pup look.' },
  { id: 'wolf-ears', shopId: 'common-thread', name: 'Wolf Ears', slot: 'trainer-accessory', rarity: 'uncommon', priceLucre: 15, icon: 'wolf-ears', avatarStyle: 'wolf-ears', blurb: 'Soft grey wolf ears with pink insides. They perk up when you are excited.' },
  { id: 'moon-fang-blade', shopId: 'common-thread', name: 'Moon-Fang Blade', slot: 'trainer-backitem', rarity: 'rare', priceLucre: 30, icon: 'moon-fang-blade', avatarStyle: 'moon-fang-blade', blurb: 'A huge fang-blade worn on the back, silver as moonlight. The Moonlit Pup look.' },
  { id: 'pale-kimono', shopId: 'common-thread', name: 'Pale Kimono', slot: 'trainer-shirt', rarity: 'uncommon', priceLucre: 22, icon: 'pale-kimono', avatarStyle: 'pale-kimono', blurb: 'A pale kimono with violet trim. The Pale Moon Lord look.' },
  { id: 'fur-stole', shopId: 'common-thread', name: 'Fur Stole', slot: 'trainer-overshirt', rarity: 'rare', priceLucre: 25, icon: 'fur-stole', avatarStyle: 'fur-stole', blurb: 'A fluffy white fur stole around the shoulders. Regal, warm, unbothered.' },
  { id: 'crescent-mark', shopId: 'common-thread', name: 'Crescent Mark', slot: 'trainer-accessory', rarity: 'common', priceLucre: 8, icon: 'crescent-mark', avatarStyle: 'crescent-mark', blurb: 'A small violet crescent on the brow. It glows faintly under the moon.' },
  { id: 'turtleneck', shopId: 'common-thread', name: 'Turtleneck', slot: 'trainer-shirt', rarity: 'common', priceLucre: 8, icon: 'turtleneck', avatarStyle: 'turtleneck', blurb: 'A soft grey turtleneck, high collar, no fuss. Warm as a hug.' },
  { id: 'combat-boots', shopId: 'common-thread', name: 'Combat Boots', slot: 'trainer-shoes', rarity: 'uncommon', priceLucre: 12, icon: 'combat-boots', avatarStyle: 'combat-boots', blurb: 'Dark combat boots with laces and a thick sole. The cobbles do not stand a chance.' },
  { id: 'bandana', shopId: 'common-thread', name: 'Bandana', slot: 'trainer-hat', rarity: 'common', priceLucre: 5, icon: 'bandana', avatarStyle: 'bandana', blurb: 'A red bandana, tied at the back. Keeps the hair out of the battle.' },
  { id: 'striped-undershirt', shopId: 'common-thread', name: 'Striped Undershirt', slot: 'trainer-undershirt', rarity: 'common', priceLucre: 5, icon: 'striped-undershirt', avatarStyle: 'striped-undershirt', blurb: 'A white undershirt with blue stripes. Peeks out at the collar and cuffs.' },
  // Jimbobs — held battle gear (Dec 7, 2026). Tradeoff items; effects in
  // engine.js HELD_MODS. PROPOSED prices, Chris confirms. Sell-back at
  // Jimbobs only, half price (mall.js sellBagItem).
  { id: 'dust-runner-boots', shopId: 'jimbobs', name: 'Dust Runner Boots', slot: 'held', rarity: 'common', priceLucre: 14, blurb: 'SPD +20%, ATK and Sp ATK -8%. Fast feet, light hands.' },
  { id: 'rusty-bear-trap', shopId: 'jimbobs', name: 'Rusty Bear Trap', slot: 'held', rarity: 'uncommon', priceLucre: 16, blurb: 'Physical attackers: 25% chance to get trapped and lose a turn. SPD -10%. It still snaps.' },
  { id: 'brute-knuckles', shopId: 'jimbobs', name: 'Brute Knuckles', slot: 'held', rarity: 'uncommon', priceLucre: 18, blurb: 'ATK +15%, Sp ATK -15%. For Aeons who solve problems up close.' },
  { id: 'sage-lens', shopId: 'jimbobs', name: 'Sage Lens', slot: 'held', rarity: 'uncommon', priceLucre: 18, blurb: 'Sp ATK +15%, ATK -15%. See the weak point, hit the weak point.' },
  { id: 'ember-brand', shopId: 'jimbobs', name: 'Ember Brand', slot: 'held', rarity: 'uncommon', priceLucre: 20, blurb: 'Vulcan moves +20% damage. DEF and Sp DEF -8%. Hot to hold.' },
  { id: 'tide-pearl', shopId: 'jimbobs', name: 'Tide Pearl', slot: 'held', rarity: 'uncommon', priceLucre: 20, blurb: 'Neptune moves +20% damage. ATK -10%. It hums when it rains.' },
  { id: 'storm-coil', shopId: 'jimbobs', name: 'Storm Coil', slot: 'held', rarity: 'uncommon', priceLucre: 20, blurb: 'Jupitar moves +20% damage. Sp DEF -8%. Do not lick it.' },
  { id: 'moon-sickle', shopId: 'jimbobs', name: 'Moon Sickle', slot: 'held', rarity: 'uncommon', priceLucre: 22, blurb: 'Trivia moves +20% damage. DEF -8%. Harvests moonlight, mostly.' },
  { id: 'iron-hide-plate', shopId: 'jimbobs', name: 'Iron Hide Plate', slot: 'held', rarity: 'rare', priceLucre: 24, blurb: 'DEF and Sp DEF +18%. SPD -20%. A wall that walks. Slowly.' },
  { id: 'gamblers-tooth', shopId: 'jimbobs', name: "Gambler's Tooth", slot: 'held', rarity: 'rare', priceLucre: 28, blurb: 'Crit chance +10%. DEF and Sp DEF -15%. Luck favors the fragile.' },
  { id: 'fleet-sheeted-disc', shopId: 'jimbobs', name: 'Fleet Sheeted Disc', slot: 'consumable', rarity: 'common', priceLucre: 8, blurb: 'Throw it over a wild Aeon — it teleports to your storage pod if there is room.' },
  // Heavy Metal — piercing kiosk (Dec 6, 2026). Bud runs it. ONLY the
  // belly-button piercing is actually on the menu for now — that is the
  // joke (see ui.js: the face diagram + the fake "We can't pierce that"
  // option). The other piercing rows exist in the data with PROPOSED
  // prices for a later unlock, when Bud relents — they are NOT rendered
  // in the kiosk view, so nothing but belly buttons can be bought yet.
  // The Monroe costs the most (25 Lucre) when it does unlock.
  { id: 'pierce-belly', shopId: 'heavy-metal', name: 'Belly Button Piercing', slot: 'trainer-piercing', rarity: 'common', priceLucre: 6, icon: 'pierce-belly', avatarStyle: 'pierce-belly', blurb: 'A silver belly ring with a tiny gem. Bud\'s one and only actual piercing. For now.' },
  { id: 'pierce-brow-left', shopId: 'heavy-metal', name: 'Left Eyebrow Piercing', slot: 'trainer-piercing', rarity: 'common', priceLucre: 5, icon: 'pierce-brow-left', avatarStyle: 'pierce-brow-left', blurb: 'A silver stud over the left brow. NOT on Bud\'s menu yet.' },
  { id: 'pierce-brow-right', shopId: 'heavy-metal', name: 'Right Eyebrow Piercing', slot: 'trainer-piercing', rarity: 'common', priceLucre: 5, icon: 'pierce-brow-right', avatarStyle: 'pierce-brow-right', blurb: 'A silver stud over the right brow. NOT on Bud\'s menu yet.' },
  { id: 'pierce-nostril-left', shopId: 'heavy-metal', name: 'Left Nostril Piercing', slot: 'trainer-piercing', rarity: 'common', priceLucre: 4, icon: 'pierce-nostril-left', avatarStyle: 'pierce-nostril-left', blurb: 'A tiny silver nostril stud, left side. NOT on Bud\'s menu yet.' },
  { id: 'pierce-nostril-right', shopId: 'heavy-metal', name: 'Right Nostril Piercing', slot: 'trainer-piercing', rarity: 'common', priceLucre: 4, icon: 'pierce-nostril-right', avatarStyle: 'pierce-nostril-right', blurb: 'A tiny silver nostril stud, right side. NOT on Bud\'s menu yet.' },
  { id: 'pierce-septum', shopId: 'heavy-metal', name: 'Septum Piercing', slot: 'trainer-piercing', rarity: 'uncommon', priceLucre: 8, icon: 'pierce-septum', avatarStyle: 'pierce-septum', blurb: 'A silver septum ring. NOT on Bud\'s menu yet.' },
  { id: 'pierce-ear-left', shopId: 'heavy-metal', name: 'Left Ear Piercing', slot: 'trainer-piercing', rarity: 'common', priceLucre: 4, icon: 'pierce-ear-left', avatarStyle: 'pierce-ear-left', blurb: 'A silver ear stud, left ear. NOT on Bud\'s menu yet.' },
  { id: 'pierce-ear-right', shopId: 'heavy-metal', name: 'Right Ear Piercing', slot: 'trainer-piercing', rarity: 'common', priceLucre: 4, icon: 'pierce-ear-right', avatarStyle: 'pierce-ear-right', blurb: 'A silver ear stud, right ear. NOT on Bud\'s menu yet.' },
  { id: 'pierce-lip', shopId: 'heavy-metal', name: 'Lip Ring', slot: 'trainer-piercing', rarity: 'uncommon', priceLucre: 7, icon: 'pierce-lip', avatarStyle: 'pierce-lip', blurb: 'A silver lip ring. NOT on Bud\'s menu yet.' },
  { id: 'pierce-monroe', shopId: 'heavy-metal', name: 'Monroe Piercing', slot: 'trainer-piercing', rarity: 'rare', priceLucre: 25, icon: 'pierce-monroe', avatarStyle: 'pierce-monroe', blurb: 'A tiny gem above the lip — the beauty-mark piercing. The priciest metal in the kiosk. NOT on Bud\'s menu yet.' },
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
