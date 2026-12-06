// Oracles — Bag (inventory) ops (pure, no DOM).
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
  egg: { id: 'egg', name: 'Oracle Egg', kind: 'egg', description: 'A spirit still hatching. Hatches after 10 site actions.' },
  'health-pot': { id: 'health-pot', name: 'Health Pot', kind: 'potion', description: 'Restores HP. Use from the Bag or in battle.' },
  'sp-pot': { id: 'sp-pot', name: 'SP Pot', kind: 'potion', description: 'Restores Skill Points. Use from the Bag or in battle.' },
  'mighty-health-pot': { id: 'mighty-health-pot', name: 'Mighty Health Pot', kind: 'potion', description: 'Restores 50 HP. Use from the Bag or in battle.' },
  'mighty-sp-pot': { id: 'mighty-sp-pot', name: 'Mighty SP Pot', kind: 'potion', description: 'Restores 25 Skill Points. Use from the Bag or in battle.' },
  'grand-elixir': { id: 'grand-elixir', name: 'Grand Elixir', kind: 'potion', description: 'Restores all HP and all SP. Use from the Bag or in battle.' },
  'common-candy': { id: 'common-candy', name: 'Common Candy', kind: 'mystery', description: 'not sure what it does but I will find out soon enough' },
  // Held items + Love Potion (Dec 6, 2026). Held items are EQUIPPED onto an
  // Oracle (heldItem), not consumed — useItem deliberately has no case for
  // them. The Love Potion is likewise not a generic useItem effect: the UI
  // checks the genders in battle, consumes the potion, and applies
  // infatuation via the engine's applyInfatuation() helper.
  'divers-suit': { id: 'divers-suit', name: 'Divers Suit', kind: 'held', description: 'Halves Neptune (water) move damage to the Oracle holding it.' },
  'spiked-armor': { id: 'spiked-armor', name: 'Spiked Armor', kind: 'held', description: 'Attackers who hit the holder with a physical move take damage back.' },
  'love-potion': { id: 'love-potion', name: 'Love Potion', kind: 'potion', description: 'In battle, infatuates the opposing Oracle for 3 turns — only if your Oracle and theirs are different genders.' },
};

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
      effect = { kind: 'none', note: 'Unknown item.' };
      break;
  }
  return { bag, ok: true, reason: null, effect };
}
