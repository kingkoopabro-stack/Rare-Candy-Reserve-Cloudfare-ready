// Oracles — DGdex (Digital Grimoire) logic (pure, no DOM).
// Source: oracles-battle-system-design.md v6 §12.
// A species gets in by being seen in battle or at the Ranch.
// Detail tiers by battles vs that species: seen (0-4) -> 5 skillset+element ->
// 10 specialties+skills+traits -> 15 weakness+not-good-at+full description.
// Owning gives full info immediately. Owned symbol: filled if owned now or
// previously owned, empty if never owned — even at 15 battles.

export const TIER_SEEN = 'seen';
export const TIER_SKILLSET = 'skillset';
export const TIER_SPECIALTIES = 'specialties';
export const TIER_FULL = 'full';
export const TIER_OWNED = 'owned';

// Dex state shape: { [speciesId]: { battles, seenVia: 'battle'|'ranch'|null,
// owned: bool, previouslyOwned: bool } }
export function createDex() {
  return {};
}

export function registerSight(dex, speciesId, source) {
  const next = { ...dex };
  const entry = next[speciesId] || { battles: 0, seenVia: null, owned: false, previouslyOwned: false };
  next[speciesId] = {
    ...entry,
    seenVia: entry.seenVia || source,
  };
  return next;
}

export function recordBattle(dex, speciesId) {
  const next = registerSight(dex, speciesId, 'battle');
  next[speciesId] = { ...next[speciesId], battles: next[speciesId].battles + 1 };
  return next;
}

// owned=true when the user owns it now; previouslyOwned stays true forever
// once owned (traded-away Oracles keep their full Dex info, doc §12).
export function setOwned(dex, speciesId, owned) {
  const next = registerSight(dex, speciesId, 'battle');
  const entry = next[speciesId];
  next[speciesId] = {
    ...entry,
    owned,
    previouslyOwned: entry.previouslyOwned || owned,
  };
  return next;
}

export function battleCount(dex, speciesId) {
  return dex[speciesId]?.battles || 0;
}

export function isSeen(dex, speciesId) {
  return !!dex[speciesId];
}

// What the Dex reveals for a species, from battle count + owned status.
// Returns { tier, reveals: [...] }.
export function unlockTier(battles, owned) {
  if (owned) {
    return { tier: TIER_OWNED, reveals: ['name', 'element', 'skillset', 'specialties', 'skills', 'traits', 'weakness', 'not-good-at', 'full-description'] };
  }
  if (battles >= 15) {
    return { tier: TIER_FULL, reveals: ['name', 'element', 'skillset', 'specialties', 'skills', 'traits', 'weakness', 'not-good-at', 'full-description'] };
  }
  if (battles >= 10) {
    return { tier: TIER_SPECIALTIES, reveals: ['name', 'element', 'skillset', 'specialties', 'skills', 'traits'] };
  }
  if (battles >= 5) {
    return { tier: TIER_SKILLSET, reveals: ['name', 'element', 'skillset'] };
  }
  return { tier: TIER_SEEN, reveals: ['name'] };
}

export function entryTier(dex, speciesId) {
  const entry = dex[speciesId];
  if (!entry) return { tier: TIER_SEEN, reveals: [] };
  return unlockTier(entry.battles, entry.owned);
}

// Pokedex-style owned symbol: filled if owned now or ever owned, else empty.
export function ownedSymbol(owned, previouslyOwned) {
  return owned || previouslyOwned ? 'filled' : 'empty';
}

export function entrySymbol(dex, speciesId) {
  const entry = dex[speciesId];
  if (!entry) return 'empty';
  return ownedSymbol(entry.owned, entry.previouslyOwned);
}
