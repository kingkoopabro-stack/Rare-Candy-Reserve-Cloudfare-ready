// Breachlings — overworld battle rules (pure logic, no DOM).
// Chris spec Dec 9, 2026 00:04 EST: Pokemon-like NPC battles, level playing
// field, party-size matching (starting zone 1 Aeon; once the player has 2,
// NPCs show up with 2 and duo 2v2 battles get introduced), RNG 1v1 vs 2v2,
// rebattle only by asking with almost no EXP, floppy-disc evolution via the
// Secret Lab, battles pay Lucre.
// Presentation (NPC avatar still, animated only throwing their disc) lives
// in explore.js/ui.js — this module is rules only.

import { createOracleInstance, baseExpYield } from './engine.js';
import { getSpecies } from './data/species.js';
import { removeItem, hasItem } from './bag.js';

// Lucre payouts APPROVED by Chris Dec 9: wild 1-2, NPC 3-5, Minerva 30/10.
// One place to change when he decides.
export const LUCRE_PAYOUTS_PROPOSED = {
  wild: [1, 2], // inclusive range, rolled per win
  npc: [3, 5],
  minervaFirst: 30,
  minervaRematch: 10,
};

export function lucrePayout(kind, rng = Math.random) {
  const range = LUCRE_PAYOUTS_PROPOSED[kind];
  if (Array.isArray(range)) return range[0] + Math.floor(rng() * (range[1] - range[0] + 1));
  return range || 0;
}

// Species reward table (Chris, Dec 9): rewards scale with opponent LEVEL
// and SPECIES — EXP (engine baseExpYield), Lucre, and item drops.
// Lucre formula, economy-sane around Chris's approved base ranges
// (wild 1-2 / NPC 3-5 at starting levels):
//   lucre = round( base(kind roll) * speciesMult * (1 + foeLevel/25) )
//   speciesMult: common 1, rare 1.5, second-stage 2. Trainer kind = npc.
// So a Lv3 common wild pays 1-2, a Lv20 rare wild ~4-5, a Lv20 NPC duo
// foe ~7-11 per foe — stronger opponents pay properly, no inflation flood.
export const SPECIES_DROP_ITEMS = {
  Terra: 'berry-juice', Neptune: 'lemonade', Jupitar: 'citrus-soda',
  Vulcan: 'atk-tonic', Aether: 'focus-tea', Apollo: 'honey-milk',
  Nox: 'wake-up-tea', Bellona: 'def-tonic', Minerva: 'clarity-mint',
  Trivia: 'energy-drink',
};
export function speciesReward(foe, kind = 'wild', rng = Math.random) {
  const sp = getSpecies(foe?.speciesId);
  const level = Math.max(1, foe?.level || 1);
  const mult = sp?.evolvesFrom ? 2 : sp?.rarity === 'rare' ? 1.5 : 1;
  const base = lucrePayout(kind === 'npc' ? 'npc' : 'wild', rng);
  const lucre = Math.max(1, Math.round(base * mult * (1 + level / 25)));
  // Item drop: species-type item, chance rises slightly with level/rarity.
  // Floppy discs stay on their own rare roll (rollFloppyDrop).
  const dropChance = 0.08 + Math.min(0.12, level * 0.004) + (mult - 1) * 0.06;
  const itemId = rng() < dropChance ? (SPECIES_DROP_ITEMS[sp?.type] || 'berry-juice') : null;
  return { lucre, itemId, baseExpYield: baseExpYield(foe?.speciesId), speciesMult: mult };
}
// Sum rewards over a defeated team (duo pays per foe).
export function teamReward(foes, kind = 'wild', rng = Math.random) {
  let lucre = 0; const items = [];
  for (const foe of foes || []) {
    const r = speciesReward(foe, kind, rng);
    lucre += r.lucre;
    if (r.itemId) items.push(r.itemId);
  }
  return { lucre, items };
}

// Duo introduction (Chris, Dec 9): with fewer than 2 Aeons every NPC fight
// is 1v1. Once the player has 2+, NPCs may want a duo battle — RNG decides,
// duo more often than not once introduced.
export const DUO_CHANCE = 0.55; // tuning
export function rollNpcFormat(playerAeonCount, rng = Math.random) {
  if ((playerAeonCount || 0) < 2) return '1v1';
  return rng() < DUO_CHANCE ? '2v2' : '1v1';
}
// NPC team size matches the format exactly — starting zone NPCs carry 1,
// duo NPCs carry 2. No hidden bench stacking the deck.
export function npcTeamSize(format) {
  return format === '2v2' ? 2 : 1;
}

// Level playing field (Chris, Dec 9): NPC Aeons sit at the player's lead
// level, nudged only slightly by how many NPC battles the player has won,
// and never more than +2 over the lead in the starting areas.
export function npcLevelFor(playerLeadLevel, npcWins = 0) {
  const lead = Math.max(1, playerLeadLevel || 1);
  const nudge = Math.min(2, Math.floor((npcWins || 0) / 4));
  return lead + nudge;
}

// Rebattle EXP decay (Chris, Dec 9): first win pays full EXP; asking for a
// rebattle pays almost none (5%, minimum 1 so the bar still twitches).
export const REBATTLE_EXP_MULTIPLIER = 0.05;
export function expMultiplierForNpc(npcDefeatedCount) {
  return (npcDefeatedCount || 0) >= 1 ? REBATTLE_EXP_MULTIPLIER : 1;
}

// --- Floppy discs + Secret Lab evolution (Chris, Dec 9) ---
// Evolution happens in the Lab using certain floppy discs. Discs are hard
// to find: rare overworld pickups, rare battle drops, or a rare NPC who
// hands one over only after you beat them.
export const FLOPPY_DISCS = {
  'briar-floppy': { id: 'briar-floppy', name: 'Briar Floppy Disc', from: 'sproutle', to: 'briarback' },
  'dread-floppy': { id: 'dread-floppy', name: 'Dread Floppy Disc', from: 'malawar', to: 'dreadwindow' },
};
export const EVOLUTIONS = Object.fromEntries(
  Object.values(FLOPPY_DISCS).map((d) => [d.from, { to: d.to, discId: d.id }]),
);

// Drop chances per battle win — deliberately rare ("harder to find").
export const FLOPPY_DROP_CHANCE = { wild: 0.02, npc: 0.05, rareNpc: 1 };
export function rollFloppyDrop(source, rng = Math.random) {
  const chance = FLOPPY_DROP_CHANCE[source] ?? 0;
  if (rng() >= chance) return null;
  const ids = Object.keys(FLOPPY_DISCS);
  return ids[Math.floor(rng() * ids.length)];
}

// Can this Aeon evolve with a disc in the bag? Returns the disc def or null.
export function evolutionFor(oracle, bag) {
  if (!oracle) return null;
  const evo = EVOLUTIONS[oracle.speciesId];
  if (!evo) return null;
  if (bag && !hasItem(bag, evo.discId, 1)) return null;
  return FLOPPY_DISCS[evo.discId];
}

// Secret Lab evolution hook: consumes the floppy disc, returns
// { ok, bag, oracle, reason }. The evolved Aeon keeps its identity —
// id, nickname, gender, level, EXP, held item, happiness — in the new
// species' body (stats/moves recomputed for its level). HP keeps the
// same fraction so evolving is never a free full heal.
export function evolveInLab(oracle, bag) {
  const disc = evolutionFor(oracle, bag);
  if (!disc) return { ok: false, bag, oracle, reason: 'no-evolution' };
  const spent = removeItem(bag, disc.id, 1);
  if (!spent.ok) return { ok: false, bag, oracle, reason: 'no-disc' };
  const evolved = createOracleInstance(disc.to, {
    id: oracle.id,
    level: oracle.level,
    nickname: oracle.nickname,
    gender: oracle.gender,
    attitude: oracle.attitude,
    isShiny: oracle.isShiny,
    heldItem: oracle.heldItem || null,
  });
  evolved.exp = oracle.exp;
  evolved.happiness = oracle.happiness || 0;
  // A Mutation Lab baby that evolves keeps its blended name, palette and
  // fusion record (Dec 14) — evolution changes the body, not who it is.
  if (oracle.fusion) {
    evolved.name = oracle.name;
    evolved.palette = oracle.palette;
    evolved.fusion = JSON.parse(JSON.stringify(oracle.fusion));
  }
  evolved.learnedSkills = [...(oracle.learnedSkills || [])];
  evolved.ranchChrGained = oracle.ranchChrGained || 0;
  const hpFraction = oracle.maxHp > 0 ? oracle.hp / oracle.maxHp : 1;
  evolved.hp = Math.max(1, Math.round(evolved.maxHp * hpFraction));
  return { ok: true, bag: spent.bag, oracle: evolved, reason: null, disc };
}

// Build an NPC team at a level playing field: species pool cycled to the
// format size, levels at npcLevelFor (ace +1 in a duo, like classic
// trainers whose second Pokemon is a touch stronger).
export function buildNpcTeam(speciesPool, format, playerLeadLevel, npcWins = 0, rng = Math.random) {
  const size = npcTeamSize(format);
  const base = npcLevelFor(playerLeadLevel, npcWins);
  const pool = [...speciesPool];
  const team = [];
  for (let i = 0; i < size; i++) {
    const speciesId = pool.length ? pool.splice(Math.floor(rng() * pool.length), 1)[0] : speciesPool[0];
    team.push(createOracleInstance(speciesId, { level: base + (i === size - 1 && size > 1 ? 1 : 0) }));
  }
  return team;
}
