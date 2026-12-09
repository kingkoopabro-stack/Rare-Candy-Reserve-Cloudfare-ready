// Aeons — Bag (inventory) ops (pure, no DOM).
// Source: oracles-battle-system-design.md v6 §12.
// 20 slots max. One slot per item STACK (egg = 1 slot, health pots x4 = 1 slot).
// Starting loadout: egg x1, health pots x4, SP pots x4 (3 slots used).
// NOTE: the doc says a new user "starts at 1/20 — the one slot is the egg";
// the 4+4 pots are the starting items on top of the egg, so the starting
// loadout uses 3 slots. Flagged in the build log for Chris to confirm.
// Common Candy: mystery item, does nothing yet (doc §10/§12).
// PLACEHOLDER (doc silent on amounts): health pot restores 20 HP, SP pot restores 10 SP.

export const BAG_MAX_SLOTS = 20;
export const HEALTH_POT_HEAL = 20; // PLACEHOLDER
export const SP_POT_RESTORE = 10; // PLACEHOLDER
export const MIGHTY_HEALTH_POT_HEAL = 50; // Alchemist double-strength brew (Dec 6, 2026)
export const MIGHTY_SP_POT_RESTORE = 25; // Alchemist double-strength brew (Dec 6, 2026)

export const ITEM_DEFS = {
  egg: { id: 'egg', name: 'Aeon Egg', kind: 'egg', description: 'A spirit still hatching. Hatches after 10 site actions.' },
  'health-pot': { id: 'health-pot', name: 'Health Pot', kind: 'potion', description: 'Restores HP. Use from the Bag or in battle.' },
  'sp-pot': { id: 'sp-pot', name: 'SP Pot', kind: 'potion', description: 'Restores Skill Points. Use from the Bag or in battle.' },
  'mighty-health-pot': { id: 'mighty-health-pot', name: 'Mighty Health Pot', kind: 'potion', description: 'Restores 50 HP. Use from the Bag or in battle.' },
  'mighty-sp-pot': { id: 'mighty-sp-pot', name: 'Mighty SP Pot', kind: 'potion', description: 'Restores 25 Skill Points. Use from the Bag or in battle.' },
  'grand-elixir': { id: 'grand-elixir', name: 'Grand Elixir', kind: 'potion', description: 'Restores all HP and all SP. Use from the Bag or in battle.' },
  'common-candy': { id: 'common-candy', name: 'Common Candy', kind: 'mystery', description: 'not sure what it does but I will find out soon enough' },
  // Held items + Love Potion (Dec 6, 2026). Held items are EQUIPPED onto an
  // Aeon (heldItem), not consumed — useItem deliberately has no case for
  // them. The Love Potion is likewise not a generic useItem effect: the UI
  // checks the genders in battle, consumes the potion, and applies
  // infatuation via the engine's applyInfatuation() helper.
  'divers-suit': { id: 'divers-suit', name: 'Divers Suit', kind: 'held', description: 'Halves Neptune (water) move damage to the Aeon holding it.' },
  'spiked-armor': { id: 'spiked-armor', name: 'Spiked Armor', kind: 'held', description: 'Attackers who hit the holder with a physical move take damage back.' },
  'love-potion': { id: 'love-potion', name: 'Love Potion', kind: 'potion', description: 'In battle, infatuates the opposing Aeon for 3 turns — only if your Aeon and theirs are different genders.' },
  // Jimbobs held gear (Dec 7, 2026) — tradeoffs, see engine HELD_MODS.
  'ember-brand': { id: 'ember-brand', name: 'Ember Brand', kind: 'held', description: 'Vulcan moves +20% damage. DEF and Sp DEF -8%.' },
  'tide-pearl': { id: 'tide-pearl', name: 'Tide Pearl', kind: 'held', description: 'Neptune moves +20% damage. ATK -10%.' },
  'storm-coil': { id: 'storm-coil', name: 'Storm Coil', kind: 'held', description: 'Jupitar moves +20% damage. Sp DEF -8%.' },
  'moon-sickle': { id: 'moon-sickle', name: 'Moon Sickle', kind: 'held', description: 'Trivia moves +20% damage. DEF -8%.' },
  'gamblers-tooth': { id: 'gamblers-tooth', name: "Gambler's Tooth", kind: 'held', description: 'Crit chance +10%. DEF and Sp DEF -15%.' },
  'iron-hide-plate': { id: 'iron-hide-plate', name: 'Iron Hide Plate', kind: 'held', description: 'DEF and Sp DEF +18%. SPD -20%.' },
  'dust-runner-boots': { id: 'dust-runner-boots', name: 'Dust Runner Boots', kind: 'held', description: 'SPD +20%. ATK and Sp ATK -8%.' },
  'brute-knuckles': { id: 'brute-knuckles', name: 'Brute Knuckles', kind: 'held', description: 'ATK +15%. Sp ATK -15%.' },
  'sage-lens': { id: 'sage-lens', name: 'Sage Lens', kind: 'held', description: 'Sp ATK +15%. ATK -15%.' },
  'rusty-bear-trap': { id: 'rusty-bear-trap', name: 'Rusty Bear Trap', kind: 'held', description: 'Physical attackers have a 25% chance to get trapped and lose a turn. SPD -10%.' },
  // Capture disc (Dec 7, 2026) — NAME UNCONFIRMED placeholder, Chris confirms.
  'fleet-sheeted-disc': { id: 'fleet-sheeted-disc', name: 'Fleet Sheeted Disc', kind: 'capture', description: 'Throw it over a wild Aeon — whatever it lands under teleports to your storage pod, if there is room.' },
  // Floppy discs (Chris, Dec 9, 2026) — Secret Lab evolution media. Rare:
  // overworld finds, battle drops, or a rare NPC after a battle.
  'briar-floppy': { id: 'briar-floppy', name: 'Briar Floppy Disc', kind: 'evolution', description: 'Old media humming with briar data. In the Secret Lab it can evolve a Sproutle into Briarback.' },
  'dread-floppy': { id: 'dread-floppy', name: 'Dread Floppy Disc', kind: 'evolution', description: 'A haunted floppy that whispers in popup windows. In the Secret Lab it can evolve a Malawar into Dreadwindow.' },
};


// Consumables (Chris, Dec 7 2026) — ~20 drinks/tonics/cures. Effects are
// descriptors; engine.applyConsumableEffect() applies them in battle, the
// Bag UI applies heal/SP/cure outside battle. Stat stages + unlimited-SP
// are battle-only (temporary, reset when the battle ends).
export const CONSUMABLES = {
  'atk-tonic': { name: 'ATK Tonic', effect: { kind: 'stat-stage', stat: 'atk', delta: 1 }, description: 'In battle: ATK up one stage until the battle ends.' },
  'def-tonic': { name: 'DEF Tonic', effect: { kind: 'stat-stage', stat: 'def', delta: 1 }, description: 'In battle: DEF up one stage until the battle ends.' },
  'focus-tea': { name: 'Focus Tea', effect: { kind: 'stat-stage', stat: 'spAtk', delta: 1 }, description: 'In battle: Sp ATK up one stage until the battle ends.' },
  'ward-tea': { name: 'Ward Tea', effect: { kind: 'stat-stage', stat: 'spDef', delta: 1 }, description: 'In battle: Sp DEF up one stage until the battle ends.' },
  'quickstep-soda': { name: 'Quickstep Soda', effect: { kind: 'stat-stage', stat: 'spd', delta: 1 }, description: 'In battle: SPD up one stage until the battle ends.' },
  'energy-drink': { name: 'Energy Drink', effect: { kind: 'sp-free', turns: 3 }, description: 'In battle: moves cost no SP for 3 turns.' },
  'lemonade': { name: 'Lemonade', effect: { kind: 'restore-sp', amount: 15 }, description: 'Restores 15 Skill Points. Sweet, tart, ready.' },
  'citrus-soda': { name: 'Citrus Soda', effect: { kind: 'restore-sp', amount: 8 }, description: 'Restores 8 Skill Points. Fizzy little pick-me-up.' },
  'sp-surge': { name: 'SP Surge', effect: { kind: 'restore-sp-all' }, description: 'Restores all Skill Points in one electric gulp.' },
  'berry-juice': { name: 'Berry Juice', effect: { kind: 'heal-hp', amount: 35 }, description: 'Restores 35 HP. Pressed from Lantern Hollow berries.' },
  'honey-milk': { name: 'Honey Milk', effect: { kind: 'heal-hp', amount: 15 }, description: 'Restores 15 HP. Warm, sweet, calming.' },
  'second-wind': { name: 'Second Wind', effect: { kind: 'heal-fraction', fraction: 0.5 }, description: 'Restores half of max HP. For when the fight turns.' },
  'wake-up-tea': { name: 'Wake-Up Tea', effect: { kind: 'cure-status', status: 'asleep' }, description: 'Wakes a sleeping Aeon right up. Minerva hates this stuff.' },
  'antidote': { name: 'Antidote', effect: { kind: 'cure-status', status: 'poisoned' }, description: 'Cures poison.' },
  'clarity-mint': { name: 'Clarity Mint', effect: { kind: 'cure-status', status: 'confused' }, description: 'Cures confusion. Brain fog, gone.' },
  'steady-tonic': { name: 'Steady Tonic', effect: { kind: 'cure-status', status: 'paralyzed' }, description: 'Cures paralysis. Feet remember how to move.' },
  'heartbreak-cocoa': { name: 'Heartbreak Cocoa', effect: { kind: 'cure-status', status: 'infatuated' }, description: 'Cures infatuation. It was not meant to be.' },
  'full-cure': { name: 'Full Cure', effect: { kind: 'cure-status', status: 'any' }, description: 'Cures any status condition.' },
  'battle-broth': { name: 'Battle Broth', effect: { kind: 'combo', parts: [{ kind: 'heal-hp', amount: 25 }, { kind: 'stat-stage', stat: 'atk', delta: 1 }] }, description: 'Restores 25 HP and raises ATK one stage in battle.' },
  'guardian-soup': { name: 'Guardian Soup', effect: { kind: 'combo', parts: [{ kind: 'heal-hp', amount: 25 }, { kind: 'stat-stage', stat: 'def', delta: 1 }] }, description: 'Restores 25 HP and raises DEF one stage in battle.' },
};
for (const [id, c] of Object.entries(CONSUMABLES)) {
  ITEM_DEFS[id] = { id, name: c.name, kind: 'consumable', description: c.description };
}
export function consumableEffect(itemId) { return CONSUMABLES[itemId]?.effect || null; }

// Bag shape: { items: [{ id, qty }] } — one entry per stack = one slot.
export function createBag() {
  return {
    items: [
      { id: 'egg', qty: 1 },
      { id: 'health-pot', qty: 4 },
      { id: 'sp-pot', qty: 4 },
    ],
  };
}

export function slotsUsed(bag) {
  return bag.items.length;
}

export function slotsFree(bag) {
  return BAG_MAX_SLOTS - slotsUsed(bag);
}

export function findItem(bag, itemId) {
  return bag.items.find((i) => i.id === itemId) || null;
}

export function hasItem(bag, itemId, qty = 1) {
  const item = findItem(bag, itemId);
  return !!item && item.qty >= qty;
}

// Add qty of an item. Returns { bag, ok, reason } — new bag, input untouched.
// A new stack needs a free slot; stacking onto an existing stack is always fine.
export function addItem(prevBag, itemId, qty = 1) {
  const bag = { items: prevBag.items.map((i) => ({ ...i })) };
  const existing = bag.items.find((i) => i.id === itemId);
  if (existing) {
    existing.qty += qty;
    return { bag, ok: true, reason: null };
  }
  if (slotsFree(bag) < 1) {
    return { bag: prevBag, ok: false, reason: 'bag-full' };
  }
  bag.items.push({ id: itemId, qty });
  return { bag, ok: true, reason: null };
}

// Remove qty of an item. Returns { bag, ok, reason }.
export function removeItem(prevBag, itemId, qty = 1) {
  const bag = { items: prevBag.items.map((i) => ({ ...i })) };
  const existing = bag.items.find((i) => i.id === itemId);
  if (!existing || existing.qty < qty) {
    return { bag: prevBag, ok: false, reason: 'not-enough' };
  }
  existing.qty -= qty;
  if (existing.qty === 0) bag.items = bag.items.filter((i) => i.id !== itemId);
  return { bag, ok: true, reason: null };
}

// Use one item. Returns { bag, ok, reason, effect }.
// effect describes what the UI should apply: { kind, amount } or { kind: 'none' }.
// Using an item never costs SP (doc §12).
export function useItem(prevBag, itemId) {
  if (!hasItem(prevBag, itemId, 1)) {
    return { bag: prevBag, ok: false, reason: 'not-enough', effect: null };
  }
  const { bag } = removeItem(prevBag, itemId, 1);
  let effect;
  switch (itemId) {
    case 'health-pot':
      effect = { kind: 'heal-hp', amount: HEALTH_POT_HEAL };
      break;
    case 'sp-pot':
      effect = { kind: 'restore-sp', amount: SP_POT_RESTORE };
      break;
    case 'mighty-health-pot':
      effect = { kind: 'heal-hp', amount: MIGHTY_HEALTH_POT_HEAL };
      break;
    case 'mighty-sp-pot':
      effect = { kind: 'restore-sp', amount: MIGHTY_SP_POT_RESTORE };
      break;
    case 'grand-elixir':
      effect = { kind: 'heal-all' };
      break;
    case 'love-potion':
      // Applied by the UI + the engine's applyInfatuation (opposite
      // genders only) — useItem just consumes it; the battle handler
      // checks genders BEFORE calling useItem, so a failed use never
      // reaches here and the potion is not consumed.
      effect = { kind: 'infatuate' };
      break;
    case 'common-candy':
      effect = { kind: 'none', note: 'Common Candy does nothing yet — it is a mystery item.' };
      break;
    case 'egg':
      effect = { kind: 'none', note: 'Eggs hatch on their own after 10 site actions — they are not used from the Bag.' };
      break;
    default:
      effect = consumableEffect(itemId) || { kind: 'none', note: 'Unknown item.' };
      break;
  }
  return { bag, ok: true, reason: null, effect };
}
