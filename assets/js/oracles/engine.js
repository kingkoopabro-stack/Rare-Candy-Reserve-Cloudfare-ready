// Oracles — pure battle engine (no DOM, no AI).
// Source: oracles-battle-system-design.md v8 §4-§6, §10.
// Damage: power x (ATK/DEF or Sp ATK/Sp DEF) x type x STAB x crit x random 0.9-1.0, floored.
// Crit 5% x1.5; End withstand 5% + (End-10)x1%, cap 25%, floor 0%.
// Perfect pairing (v8 §3/§6): a move hitting its type's perfect opposite
// crits at 15% (+10%) for x2.0 damage instead of x1.5. Status moves never crit.
// Turn order: SPD -> level -> random. SP pool 10 + level; Nudge when all SP spent.
// Powerful Oracles (Apollo/Trivia): +20% ATK/Sp ATK/SPD + 2 temp moves while out,
// move_limit 1|2, timeout 1|2 turns with no move, recall permanent for that battle.
// EXP (Chris, Dec 9): Pokemon medium-slow curve; yield = species base yield
// x foe level / 7, scaled down when outleveling the foe (Gen V style),
// trainer battles x1.5. Cap 100.
// Level-up: +3 Max HP, +1 to the species' 2 growth stats, SP refills fully.
// RNG is injectable (default Math.random) so tests are deterministic.
// PLACEHOLDER (doc silent): heal restores 25% Max HP; flinch chance is 30%.
// Stat stages: each stage = +/-20% of the stat, clamped -3..+3.
// Status effects (Dec 6, 2026): confusion — 1-in-3 chance to hurt itself for
// max(1, floor(maxHp/8)) instead of acting; paralysis — 25% chance the Oracle
// cannot move that turn; poison — 1/8 max HP damage at end of turn. One status
// at a time (a new status replaces the old); statuses last until the battle
// ends and are cleared then, so nothing leaks to the real owned Oracle.
// Gender, infatuation + held items (Dec 6, 2026): gender is random at
// hatching ('male' | 'female', see ensureGender for the stable backfill of
// older Oracles); infatuation (Love Potion) blocks the Oracle from acting
// for INFATUATION_TURNS (3) turns, then wears off; held items — Divers Suit
// halves Neptune damage, Spiked Armor deals THORNS_FRACTION (1/8 max HP)
// back to physical attackers.

import { getSpecies, isPowerfulSpecies } from './data/species.js';
import { matchupInfo, stabMultiplier, isPerfectOpposite } from './data/types.js';
import { getMovesForSpecies, knownMovesForLevel, getMoveById, NUDGE } from './data/moves.js';
import { tiltedChr } from './data/attitudes.js';

export const LEVEL_CAP = 100; // Decided v9 (doc §15 decision 4) — was 50 proposed.
export const CRIT_CHANCE = 0.05;
export const CRIT_MULTIPLIER = 1.5;
// Perfect-pairing crits (doc v8 §6): +10% crit chance, x2.0 crit damage.
export const PERFECT_CRIT_CHANCE = 0.15;
export const PERFECT_CRIT_MULTIPLIER = 2.0;
export const POWERFUL_STAT_BOOST = 1.2; // +20% ATK / Sp ATK / SPD while out
export const HEAL_FRACTION = 0.25; // PLACEHOLDER: heal restores 25% Max HP
export const FLINCH_CHANCE = 0.3; // PLACEHOLDER: flinch-chance moves flinch 30% of the time
export const CONFUSION_CHANCE = 1 / 3; // confused Oracle hurts itself 1 time in 3
export const CONFUSION_SELF_HIT_FRACTION = 0.125; // self-hit = max(1, floor(maxHp / 8))
export const PARALYSIS_CHANCE = 0.25; // paralyzed Oracle cannot move 25% of the time
export const POISON_FRACTION = 0.125; // poison tick = max(1, floor(maxHp / 8)) per turn
export const THORNS_FRACTION = 0.125; // Spiked Armor thorns = max(1, floor(attacker maxHp / 8)) — same 1/8 rule as poison/confusion (Dec 6, 2026)
export const INFATUATION_TURNS = 3;
export const SLEEP_WAKE_CHANCE = 0.35; // PROPOSED: asleep Aeon wakes (and can act) 35% each turn
export const SLEEP_MAX_TURNS = 3;
export const LAG_SKIP_CHANCE = 0.25; // Packet Lag: 25% to lose the turn (install-family variant)
export const LAG_TURNS = 3;
export const CORRUPTION_FRACTION = 0.04; // Corruption mind damage = 4% of target max HP on top of move damage // PROPOSED: guaranteed wake after 3 asleep turns // Love Potion infatuation lasts 3 turns (Dec 6, 2026)
export const STAGE_STEP = 0.2; // each stat stage is +/-20%
export const MAX_STAGE = 3;

export function maxHpFor(level, end) {
  return 20 + end * 3 + (level - 1) * 3;
}

export function spPoolFor(level) {
  return 10 + level;
}

// Total EXP needed to REACH level L — Pokemon MEDIUM-SLOW curve
// (Chris, Dec 9: not easy to level, higher levels much harder):
//   total(L) = floor(6/5 L^3 - 15 L^2 + 100 L - 140), L1 = 0.
// L2=9 L4=96 L10=560 L20=5460 L30=21760 L50=117360 L100=1059860.
export function expForLevel(level) {
  const L = Math.max(1, Math.min(LEVEL_CAP, Math.floor(level) || 1));
  if (L <= 1) return 0;
  return Math.floor((6 / 5) * L ** 3 - 15 * L * L + 100 * L - 140);
}
// Species base EXP yield (Chris, Dec 9): rarer / evolved species pay more.
export function baseExpYield(speciesId) {
  const sp = getSpecies(speciesId);
  if (!sp) return 64;
  if (sp.evolvesFrom) return 128; // second stage
  return sp.rarity === 'rare' ? 96 : 64;
}
// EXP for defeating `foe` by a recipient at `recipientLevel`.
// Classic formula baseYield * foeLevel / 7, trainer x1.5, then the
// scaled-EXP factor ((2*foe+10)/(foe+recipient+10))^2.5 so farming weak
// foes at high level pays almost nothing and stronger foes pay properly.
export function expYieldFor(foe, recipientLevel, { trainer = false } = {}) {
  const foeLevel = Math.max(1, foe?.level || 1);
  const mine = Math.max(1, recipientLevel || 1);
  const scale = ((2 * foeLevel + 10) / (foeLevel + mine + 10)) ** 2.5;
  const raw = (baseExpYield(foe?.speciesId) * foeLevel / 7) * scale * (trainer ? 1.5 : 1);
  return Math.max(1, Math.floor(raw));
}
// Playtest math: wild battles (common species, foe at your level; early
// grass foes cycle Lv1-3) needed to go from one level to another.
export function battlesToLevel(fromLevel, toLevel, { trainer = false } = {}) {
  let exp = expForLevel(fromLevel), level = fromLevel, battles = 0;
  while (level < toLevel && battles < 100000) {
    const foeLevel = level < 4 ? [1, 2, 3, 2][battles % 4] : level;
    exp += expYieldFor({ speciesId: 'sproutle', level: foeLevel }, level, { trainer });
    battles += 1;
    while (level < LEVEL_CAP && exp >= expForLevel(level + 1)) level += 1;
  }
  return battles;
}

export function critWithstandChance(end) {
  return Math.min(0.25, Math.max(0, 0.05 + (end - 10) * 0.01));
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

// Build a level-1 (or higher) Oracle instance from a species id.
// opts: { id, level, attitude, isShiny, palette, nickname, gender, heldItem, rng }
export function createOracleInstance(speciesId, opts = {}) {
  const species = getSpecies(speciesId);
  if (!species) throw new Error(`Unknown species: ${speciesId}`);
  const rng = opts.rng || Math.random;
  const level = Math.min(LEVEL_CAP, Math.max(1, opts.level || 1));
  const attitude = opts.attitude || 'Quiet';
  const stats = { ...species.baseStats };
  // Attitude tilt applies to CHR on top of base (doc §2).
  stats.chr = tiltedChr(species.baseStats.chr, attitude);
  const oracle = {
    id: opts.id || `${speciesId}-${Math.floor(rng() * 1e9).toString(36)}`,
    speciesId,
    name: species.name,
    nickname: opts.nickname || null,
    // Gender (Dec 6, 2026): random at hatching, 50/50 via the injectable rng.
    // Explicit opts.gender wins (e.g. tests / restores); older Oracles without
    // one get a stable gender from ensureGender() at load time.
    gender: opts.gender || (rng() < 0.5 ? 'male' : 'female'),
    type: species.type,
    weakTo: species.weakTo ? [...species.weakTo] : null, // species trait weakness (Malawar: Jupitar+Neptune)
    immuneTo: species.immuneTo ? [...species.immuneTo] : null, // species trait immunity (Dec 14; no species uses it yet)
    level,
    exp: expForLevel(level),
    isShiny: !!opts.isShiny,
    attitude,
    palette: opts.palette || species.palettes[0],
    stats,
    growthStats: [...species.growthStats],
    maxHp: maxHpFor(1, stats.end),
    hp: 0,
    sp: spPoolFor(1),
    maxSp: spPoolFor(1),
    knownMoves: knownMovesForLevel(speciesId, level).map((m) => m.id),
    equippedMoves: [],
    statStages: { atk: 0, def: 0, spAtk: 0, spDef: 0, spd: 0 },
    learnedSkills: [],
    ranchChrGained: 0,
    happiness: 0,
    flinched: false,
    status: null, // battle-only status: null | 'confused' | 'paralyzed' | 'poisoned' | 'infatuated' | 'asleep' (Dec 6-7, 2026)
    statusTurns: 0, // turns left on a timed status (infatuation); 0 = no timed status
    spFreeTurns: 0, // Energy Drink: moves cost no SP while > 0 (battle-only)
    // Held item (Dec 6, 2026): null = nothing held, else an item id from
    // bag.js ITEM_DEFS (e.g. 'divers-suit', 'spiked-armor'). Battles clone
    // the party, so battle snapshots carry it; it never changes mid-battle
    // and is not copied back — the UI equips/unequips it outside battle.
    heldItem: opts.heldItem || null,
    // Powerful-Oracle per-instance fields (doc §5).
    move_limit: species.move_limit ?? null,
    timeout_turns: species.timeout_turns ?? null,
  };
  // Apply level-up gains for levels 2..level.
  for (let lv = 2; lv <= level; lv++) applyLevelUpGains(oracle);
  oracle.hp = oracle.maxHp;
  oracle.sp = oracle.maxSp;
  oracle.equippedMoves = oracle.knownMoves.slice(0, 4);
  return oracle;
}

function applyLevelUpGains(oracle) {
  oracle.maxHp += 3;
  for (const stat of oracle.growthStats) oracle.stats[stat] += 1;
  oracle.maxSp = spPoolFor(oracle.level);
}

// Stable gender backfill for Oracles hatched before gender existed (Dec 6, 2026).
// Derives gender from the Oracle's id: sum the char codes, even -> 'male',
// odd -> 'female'. Deterministic, so the same id always gets the same gender
// across loads — it is assigned ONCE and never changes. Oracles that already
// have a gender are left untouched. Returns the Oracle.
export function ensureGender(oracle) {
  if (!oracle) return oracle;
  if (oracle.gender === 'male' || oracle.gender === 'female') return oracle;
  let sum = 0;
  for (const ch of String(oracle.id || '')) sum += ch.charCodeAt(0);
  oracle.gender = sum % 2 === 0 ? 'male' : 'female';
  return oracle;
}

// Canonical way to apply infatuation (Love Potion) in battle (Dec 6, 2026).
// Sets status = 'infatuated' + statusTurns on the Oracle at
// battle.sides[sideIdx].party[partyIdx] and logs the infliction. The UI does
// the gender check (opposite genders only) and consumes the potion, then
// calls this. Inflicting it replaces any existing status (one status at a
// time); a later status move replaces infatuation. Returns the Oracle (null
// if the slot does not exist).
export function applyInfatuation(battle, sideIdx, partyIdx, turns = INFATUATION_TURNS) {
  const oracle = battle?.sides?.[sideIdx]?.party?.[partyIdx];
  if (!oracle) return null;
  oracle.status = 'infatuated';
  oracle.statusTurns = turns;
  battle.log.push({ type: 'status-inflicted', side: sideIdx, oracleId: oracle.id, moveId: 'love-potion', status: 'infatuated', targetId: oracle.id });
  return oracle;
}

// Apply EXP; returns { oracle, levelsGained, events }. Mutates the passed oracle.
export function applyExp(oracle, amount) {
  const events = [];
  oracle.exp += amount;
  let levelsGained = 0;
  while (oracle.level < LEVEL_CAP && oracle.exp >= expForLevel(oracle.level + 1)) {
    oracle.level += 1;
    levelsGained += 1;
    applyLevelUpGains(oracle);
    // Move unlocks every couple levels: 3/5/7/10 (Chris, Dec 9, 2026).
    const newlyKnown = knownMovesForLevel(oracle.speciesId, oracle.level)
      .map((m) => m.id)
      .filter((id) => !oracle.knownMoves.includes(id));
    for (const id of newlyKnown) {
      oracle.knownMoves.push(id);
      events.push({ type: 'move-unlocked', oracleId: oracle.id, moveId: id, level: oracle.level });
    }
    events.push({ type: 'level-up', oracleId: oracle.id, level: oracle.level, maxHp: oracle.maxHp });
  }
  if (levelsGained > 0) {
    oracle.sp = oracle.maxSp; // SP refills fully on level-up (doc §6).
    oracle.hp = Math.min(oracle.maxHp, oracle.hp);
  }
  return { oracle, levelsGained, events };
}

export function isPowerfulOracle(oracle) {
  return isPowerfulSpecies(getSpecies(oracle.speciesId));
}

// Effective stat after powerful boost (+20% ATK/Sp ATK/SPD while out) and stages.
// Held-item stat modifiers (Jimbobs, Dec 7 2026): every item is a tradeoff —
// a boost paid for with a cut somewhere else. Multipliers on effective stats.
export const HELD_MODS = {
  'ember-brand': { def: 0.92, spDef: 0.92, typeBoost: { Vulcan: 1.2 } },
  'tide-pearl': { atk: 0.9, typeBoost: { Neptune: 1.2 } },
  'storm-coil': { spDef: 0.92, typeBoost: { Jupitar: 1.2 } },
  'moon-sickle': { def: 0.92, typeBoost: { Trivia: 1.2 } },
  'gamblers-tooth': { def: 0.85, spDef: 0.85, critBonus: 0.1 },
  'iron-hide-plate': { def: 1.18, spDef: 1.18, spd: 0.8 },
  'dust-runner-boots': { spd: 1.2, atk: 0.92, spAtk: 0.92 },
  'brute-knuckles': { atk: 1.15, spAtk: 0.85 },
  'sage-lens': { spAtk: 1.15, atk: 0.85 },
  'rusty-bear-trap': { spd: 0.9, trapChance: 0.25 },
};
export function heldMods(oracle) { return HELD_MODS[oracle?.heldItem] || {}; }

export function effectiveStat(oracle, stat, powerfulActive = false) {
  let value = oracle.stats[stat];
  const mod = heldMods(oracle)[stat];
  if (mod) value *= mod;
  if (powerfulActive && isPowerfulOracle(oracle) && (stat === 'atk' || stat === 'spAtk' || stat === 'spd')) {
    value *= POWERFUL_STAT_BOOST;
  }
  const stage = oracle.statStages?.[stat] || 0;
  value *= 1 + stage * STAGE_STEP;
  return value;
}

// The 2 temporary moves a powerful Oracle gains while out (doc §5).
// PLACEHOLDER: drawn from the species' extended list — its level 7 + 10 moves.
export function tempMovesFor(oracle) {
  if (!isPowerfulOracle(oracle)) return [];
  const all = getMovesForSpecies(oracle.speciesId);
  return all.filter((m) => m.levelLearned >= 7 && !oracle.knownMoves.includes(m.id));
}

// Moves the Oracle can pick right now: equipped (affordable or not) + temp moves
// when a powerful Oracle is out. Nudge is listed separately by the caller when
// nothing else is affordable.
export function availableMoves(oracle, { powerfulActive = false } = {}) {
  const moves = oracle.equippedMoves.map((id) => getMoveById(id)).filter(Boolean);
  if (powerfulActive && isPowerfulOracle(oracle)) {
    for (const m of tempMovesFor(oracle)) {
      if (!moves.some((x) => x.id === m.id)) moves.push(m);
    }
  }
  return moves;
}

export function affordableMoves(oracle, opts) {
  if ((oracle.spFreeTurns || 0) > 0) return availableMoves(oracle, opts);
  return availableMoves(oracle, opts).filter((m) => m.spCost <= oracle.sp);
}

// Consumable effects (Chris, Dec 7 2026) — descriptors from bag.js
// CONSUMABLES applied to one Oracle (battle clone or real party member).
// Stat stages clamp to +/-MAX_STAGE; cures only clear a matching status
// (or any). Returns a short result string for the UI/log.
export function applyConsumableEffect(oracle, effect) {
  if (!oracle || !effect) return 'Nothing happened.';
  switch (effect.kind) {
    case 'heal-hp': {
      const healed = Math.min(effect.amount, oracle.maxHp - oracle.hp);
      oracle.hp += healed; return `Restored ${healed} HP.`;
    }
    case 'heal-fraction': {
      const healed = Math.min(Math.floor(oracle.maxHp * effect.fraction), oracle.maxHp - oracle.hp);
      oracle.hp += healed; return `Restored ${healed} HP.`;
    }
    case 'restore-sp': {
      const got = Math.min(effect.amount, oracle.maxSp - oracle.sp);
      oracle.sp += got; return `Restored ${got} SP.`;
    }
    case 'restore-sp-all': oracle.sp = oracle.maxSp; return 'SP fully restored.';
    case 'heal-all': oracle.hp = oracle.maxHp; oracle.sp = oracle.maxSp; return 'HP and SP fully restored.';
    case 'stat-stage': {
      if (!oracle.statStages) oracle.statStages = { atk: 0, def: 0, spAtk: 0, spDef: 0, spd: 0 };
      const before = oracle.statStages[effect.stat] || 0;
      oracle.statStages[effect.stat] = Math.max(-MAX_STAGE, Math.min(MAX_STAGE, before + effect.delta));
      return oracle.statStages[effect.stat] === before ? 'That stat cannot go any higher.' : `${effect.stat.toUpperCase()} rose!`;
    }
    case 'sp-free':
      oracle.spFreeTurns = Math.max(oracle.spFreeTurns || 0, effect.turns);
      return `Moves cost no SP for ${effect.turns} turns!`;
    case 'cure-status':
      if (oracle.status && (effect.status === 'any' || oracle.status === effect.status)) {
        const was = oracle.status; oracle.status = null; oracle.statusTurns = 0;
        return `Cured ${was}.`;
      }
      return 'No matching status to cure.';
    case 'combo':
      return effect.parts.map((part) => applyConsumableEffect(oracle, part)).join(' ');
    default: return 'Nothing happened.';
  }
}

export function damageCalc(attacker, defender, move, rng = Math.random, { powerfulActive = false } = {}) {
  if (move.category === 'Status' || move.power === 0) return { damage: 0, crit: false, withstood: false, typeMult: 1, effectivenessLabel: 'neutral', immune: false, perfectPairing: false, diversSuit: false };
  // Type matchup incl. species traits (Dec 14): immuneTo (x0) > weakTo
  // (at least x1.5) > chart. Immune = 0 damage, never crits, no RNG spent,
  // and takeTurn skips damage side effects (flinch/corruption/thorns).
  const matchup = matchupInfo(move.type, defender);
  if (matchup.immune) {
    return { damage: 0, crit: false, withstood: false, typeMult: 0, effectivenessLabel: 'immune', immune: true, perfectPairing: false, diversSuit: false };
  }
  const isPhysical = move.category === 'Physical';
  const atkStat = effectiveStat(attacker, isPhysical ? 'atk' : 'spAtk', powerfulActive);
  const defStat = effectiveStat(defender, isPhysical ? 'def' : 'spDef', false);
  const typeMult = matchup.multiplier;
  const stab = stabMultiplier(move.type, attacker.type);
  // Perfect pairing (doc v8 §6): the move's type vs the defender's type —
  // not the attacker's own sign. A Neptune move from a Terra Oracle against
  // a Vulcan defender still gets the bonus. The x1.5 super-effective
  // multiplier still applies on top; a same-type perfect-pairing crit stacks
  // to x1.5 (type) x x1.25 (STAB) x x2.0 (crit) = x3.75.
  const perfectPairing = isPerfectOpposite(move.type, defender.type);
  const critChance = (perfectPairing ? PERFECT_CRIT_CHANCE : CRIT_CHANCE) + (heldMods(attacker).critBonus || 0);
  const critMult = perfectPairing ? PERFECT_CRIT_MULTIPLIER : CRIT_MULTIPLIER;
  let crit = rng() < critChance;
  let withstood = false;
  if (crit) {
    // End still answers perfect crits too (doc §6): a successful withstand
    // turns the crit back into a normal hit (the x2.0 becomes x1.0 on the
    // crit part; the x1.5 super-effective type multiplier stays).
    withstood = rng() < critWithstandChance(defender.stats.end);
    if (withstood) crit = false;
  }
  const randomFactor = 0.85 + rng() * 0.15;
  // Pokemon-style damage (Chris, Dec 7 2026): level factor x power x
  // (effective ATK / effective DEF), scaled so parity fights run 3-4 hits
  // and nothing one-hit-KOs at parity. Stats get a level pad on both sides
  // because only 2 growth stats rise per level — without the pad the
  // ATK/DEF ratio explodes at high level and everything OHKOs.
  //   base = ((2 + min(level,30)/5) * power * effAtk/effDef) / 13 + 2
  //   damage = base x type x STAB x crit x held-type-boost x roll(0.85-1.0)
  const levelFactor = 2 + Math.min(attacker.level, 30) / 5;
  const effAtk = atkStat + attacker.level * 1.2;
  const effDef = defStat + defender.level * 1.2;
  const base = (levelFactor * move.power * (effAtk / Math.max(1, effDef))) / 13 + 2;
  const typeBoost = heldMods(attacker).typeBoost?.[move.type] || 1;
  const raw = base * typeMult * stab * (crit ? critMult : 1) * typeBoost * (attacker.damageBoost || 1) * randomFactor; // damageBoost: Malawar install 2x turn
  let damage = Math.max(1, Math.floor(raw));
  // No-OHKO guarantee (Chris, Dec 9, 2026): a full-HP defender is NEVER
  // one-hit KO'd unless the attacker is 10-20 levels over them — and even
  // then only rarely (a crit at +10..19, anything at +20). Type advantage
  // alone never earns a one-hit. Below that bar a single hit caps at 85%
  // of max HP, so parity fights always run at least two hits.
  let ohkoGuarded = false;
  const levelGap = attacker.level - defender.level;
  const ohkoAllowed = levelGap >= 20 || (levelGap >= 10 && crit);
  if (defender.hp >= defender.maxHp && !ohkoAllowed) {
    const cap = Math.max(1, Math.floor(defender.maxHp * 0.85));
    if (damage > cap) { damage = cap; ohkoGuarded = true; }
  }
  // Divers Suit (Dec 6, 2026): the holder takes half damage from WATER
  // (Neptune) moves. Halves the final damage, floored, minimum 0.
  let diversSuit = false;
  if (defender.heldItem === 'divers-suit' && move.type === 'Neptune') {
    damage = Math.max(0, Math.floor(damage / 2));
    diversSuit = true;
  }
  return { damage, crit, withstood, typeMult, effectivenessLabel: matchup.label, immune: false, perfectPairing, diversSuit, ohkoGuarded };
}

// --- Battle state ---
// createBattle(partyA, partyB, format, opts)
// party: array of Oracle instances (party order = send-out order).
// format: '1v1' | '2v2'. opts: { expMultiplier } (practice bot passes 0.5, doc §5).
export function createBattle(partyA, partyB, format, opts = {}) {
  if (!['1v1', '2v2'].includes(format)) throw new Error(`Unknown format: ${format}`);
  const count = format === '1v1' ? 1 : 2;
  if (partyA.length < count || partyB.length < count) {
    throw new Error(`Format ${format} needs ${count} Oracles per side`);
  }
  const makeSide = (party) => ({
    party: clone(party),
    active: party.slice(0, count).map((_, i) => i), // party indexes currently out
    bench: party.slice(count).map((_, i) => i + count), // party indexes waiting
    recalled: [], // powerful Oracles recalled for good (party indexes)
  });
  return {
    format,
    status: 'active',
    round: 0,
    winner: null, // 0 | 1 | null (draw)
    expMultiplier: opts.expMultiplier ?? 1,
    trainer: !!opts.trainer, // trainer/NPC/gym battles pay 1.5x EXP (Chris, Dec 9)
    sides: [makeSide(partyA), makeSide(partyB)],
    log: [{ type: 'battle-start', format }],
  };
}

function sideOracle(state, sideIdx, partyIdx) {
  return state.sides[sideIdx].party[partyIdx];
}

function recallPowerful(state, sideIdx, partyIdx, reason, log) {
  const side = state.sides[sideIdx];
  side.active = side.active.filter((i) => i !== partyIdx);
  if (!side.recalled.includes(partyIdx)) side.recalled.push(partyIdx);
  const oracle = sideOracle(state, sideIdx, partyIdx);
  oracle.powerfulMovesUsed = 0;
  oracle.powerfulIdleTurns = 0;
  log.push({ type: 'powerful-recall', side: sideIdx, oracleId: oracle.id, reason });
  // Send in the next bench Oracle, if any.
  if (side.bench.length > 0) {
    const next = side.bench.shift();
    side.active.push(next);
    log.push({ type: 'send-out', side: sideIdx, oracleId: sideOracle(state, sideIdx, next).id });
  }
}

function faintOracle(state, sideIdx, partyIdx, log) {
  const side = state.sides[sideIdx];
  side.active = side.active.filter((i) => i !== partyIdx);
  const oracle = sideOracle(state, sideIdx, partyIdx);
  log.push({ type: 'faint', side: sideIdx, oracleId: oracle.id });
  if (side.bench.length > 0) {
    const next = side.bench.shift();
    side.active.push(next);
    log.push({ type: 'send-out', side: sideIdx, oracleId: sideOracle(state, sideIdx, next).id });
  }
}

// takeTurn(state, sideChoices, rng)
// sideChoices: [choicesSide0, choicesSide1]; each is an array of
// { slot, moveId } — slot = index into that side's active array.
// A missing/null choice = pass (counts as idle for powerful timeout).
// Returns a NEW state (input untouched) with log events appended.
export function takeTurn(prevState, sideChoices, rng = Math.random) {
  const state = clone(prevState);
  if (state.status !== 'active') return state;
  const log = state.log;
  state.round += 1;

  // 1. Powerful timeout check at round start: no move for timeout_turns -> recall.
  for (let s = 0; s < 2; s++) {
    for (const partyIdx of [...state.sides[s].active]) {
      const oracle = sideOracle(state, s, partyIdx);
      if (!isPowerfulOracle(oracle)) continue;
      if ((oracle.powerfulIdleTurns || 0) >= (oracle.timeout_turns || 2)) {
        recallPowerful(state, s, partyIdx, 'timeout', log);
      }
    }
  }

  // 2. Build the action list.
  const actions = [];
  for (let s = 0; s < 2; s++) {
    const choices = sideChoices?.[s] || [];
    state.sides[s].active.forEach((partyIdx, slot) => {
      const oracle = sideOracle(state, s, partyIdx);
      const choice = choices.find((c) => c && c.slot === slot);
      actions.push({ side: s, partyIdx, slot, oracle, moveId: choice?.moveId || null });
    });
  }

  // 3. Order: priority moves first, then SPD (powerful-boosted), then level, then random.
  const priorityOf = (a) => {
    if (!a.moveId) return 0;
    const move = getMoveById(a.moveId);
    return move && move.effect === 'priority' ? 1 : 0;
  };
  actions.sort((a, b) => {
    const p = priorityOf(b) - priorityOf(a);
    if (p !== 0) return p;
    const spdA = effectiveStat(a.oracle, 'spd', isPowerfulOracle(a.oracle));
    const spdB = effectiveStat(b.oracle, 'spd', isPowerfulOracle(b.oracle));
    if (spdB !== spdA) return spdB - spdA;
    if (b.oracle.level !== a.oracle.level) return b.oracle.level - a.oracle.level;
    return rng() < 0.5 ? -1 : 1;
  });

  // 4. Resolve actions in order.
  for (const action of actions) {
    const { side, partyIdx } = action;
    const oracle = sideOracle(state, side, partyIdx);
    // Skip if fainted / recalled earlier this round.
    if (!state.sides[side].active.includes(partyIdx)) continue;
    if (oracle.hp <= 0) continue;
    const powerful = isPowerfulOracle(oracle);

    // Flinch: lose the turn.
    if (oracle.flinched) {
      oracle.flinched = false;
      log.push({ type: 'flinched', side, oracleId: oracle.id });
      if (powerful) oracle.powerfulIdleTurns = (oracle.powerfulIdleTurns || 0) + 1;
      continue;
    }

    if (!action.moveId) {
      // Pass — counts as idle for powerful timeout.
      if (powerful) oracle.powerfulIdleTurns = (oracle.powerfulIdleTurns || 0) + 1;
      log.push({ type: 'pass', side, oracleId: oracle.id });
      continue;
    }

    let move = getMoveById(action.moveId);
    if (!move) {
      log.push({ type: 'invalid-move', side, oracleId: oracle.id, moveId: action.moveId });
      if (powerful) oracle.powerfulIdleTurns = (oracle.powerfulIdleTurns || 0) + 1;
      continue;
    }

    // Status effects that can stop the Oracle acting (Dec 6, 2026). Checked
    // after flinch, before the move is used: no move spent, no SP spent, the
    // turn is consumed, and a powerful Oracle counts it as an idle turn.
    // Sleep (Dec 7, 2026 — Minerva's combo): each turn the asleep Aeon
    // rolls to wake; waking lets it act that same turn. Guaranteed wake
    // after SLEEP_MAX_TURNS asleep turns so nobody sleeps to death forever.
    if (oracle.status === 'asleep') {
      oracle.statusTurns = (oracle.statusTurns || 0) + 1;
      if (rng() < SLEEP_WAKE_CHANCE || oracle.statusTurns >= SLEEP_MAX_TURNS) {
        oracle.status = null;
        oracle.statusTurns = 0;
        log.push({ type: 'woke-up', side, oracleId: oracle.id });
      } else {
        log.push({ type: 'asleep', side, oracleId: oracle.id, turnsAsleep: oracle.statusTurns });
        if (powerful) oracle.powerfulIdleTurns = (oracle.powerfulIdleTurns || 0) + 1;
        continue;
      }
    }
    if (oracle.status === 'confused' && rng() < (oracle.confusionChance ?? CONFUSION_CHANCE)) { // Malawar full install: 50/50
      const damage = Math.max(1, Math.floor(oracle.maxHp * CONFUSION_SELF_HIT_FRACTION));
      oracle.hp = Math.max(0, oracle.hp - damage);
      log.push({ type: 'confused-self-hit', side, oracleId: oracle.id, damage, hp: oracle.hp });
      if (powerful) oracle.powerfulIdleTurns = (oracle.powerfulIdleTurns || 0) + 1;
      continue;
    }
    if (oracle.status === 'paralyzed' && rng() < PARALYSIS_CHANCE) {
      log.push({ type: 'paralyzed', side, oracleId: oracle.id });
      if (powerful) oracle.powerfulIdleTurns = (oracle.powerfulIdleTurns || 0) + 1;
      continue;
    }
    if (oracle.status === 'lagging' && rng() < LAG_SKIP_CHANCE) {
      log.push({ type: 'lagging', side, oracleId: oracle.id });
      if (powerful) oracle.powerfulIdleTurns = (oracle.powerfulIdleTurns || 0) + 1;
      continue;
    }
    // Infatuation (Dec 6, 2026): the Oracle WILL NOT attack — no move, no SP
    // spent. Counts as an idle turn for the powerful timeout, same as a pass.
    if (oracle.status === 'infatuated') {
      log.push({ type: 'infatuated', side, oracleId: oracle.id });
      if (powerful) oracle.powerfulIdleTurns = (oracle.powerfulIdleTurns || 0) + 1;
      continue;
    }

    // SP: unaffordable move is greyed out. If ANY equipped move is affordable,
    // the Oracle does nothing this turn; if NONE are, it uses free Nudge.
    if (move.spCost > oracle.sp && !(oracle.spFreeTurns > 0)) {
      if (affordableMoves(oracle, { powerfulActive: true }).length > 0) {
        log.push({ type: 'sp-blocked', side, oracleId: oracle.id, moveId: move.id });
        if (powerful) oracle.powerfulIdleTurns = (oracle.powerfulIdleTurns || 0) + 1;
        continue;
      }
      move = NUDGE;
      log.push({ type: 'nudge', side, oracleId: oracle.id, reason: 'all SP spent' });
    }

    // The move is used — counts against the powerful move limit.
    if (powerful) {
      oracle.powerfulMovesUsed = (oracle.powerfulMovesUsed || 0) + 1;
      oracle.powerfulIdleTurns = 0;
    }
    if (oracle.spFreeTurns > 0) oracle.spFreeTurns -= 1;
    else oracle.sp = Math.max(0, oracle.sp - move.spCost);

    // Pick the defender: the opposing side's first active Oracle still standing.
    const foeSide = 1 - side;
    const foePartyIdx = state.sides[foeSide].active.find(
      (i) => sideOracle(state, foeSide, i).hp > 0,
    );
    if (foePartyIdx === undefined) continue; // no foe left; battle ends below.
    const defender = sideOracle(state, foeSide, foePartyIdx);

    // Accuracy.
    if (rng() * 100 >= move.accuracy) {
      log.push({ type: 'miss', side, oracleId: oracle.id, moveId: move.id, targetId: defender.id });
    } else if (move.category === 'Status' || move.power === 0) {
      applyStatusEffect(state, side, oracle, foeSide, defender, move, log, rng);
    } else {
      const result = damageCalc(oracle, defender, move, rng, { powerfulActive: true });
      defender.hp = Math.max(0, defender.hp - result.damage);
      log.push({
        type: 'damage', side, oracleId: oracle.id, moveId: move.id, targetId: defender.id,
        damage: result.damage, crit: result.crit, withstood: result.withstood,
        typeMult: result.typeMult, effectivenessLabel: result.effectivenessLabel, immune: result.immune,
        perfectPairing: result.perfectPairing, diversSuit: result.diversSuit, targetHp: defender.hp,
      });
      // Damage-move side effects (lower foe stat / flinch). An immune hit
      // connects with nothing: no flinch/corruption/stat drop/thorns/trap.
      if (!result.immune) applyDamageSideEffect(state, side, oracle, foeSide, defender, move, log, rng);
    }

    // Powerful move-limit recall, right after the move resolves.
    if (powerful && (oracle.powerfulMovesUsed || 0) >= (oracle.move_limit || 2)) {
      recallPowerful(state, side, partyIdx, 'move-limit', log);
    }
  }

  // 5. KO handling: fainted actives leave; bench slides in.
  for (let s = 0; s < 2; s++) {
    for (const partyIdx of [...state.sides[s].active]) {
      const oracle = sideOracle(state, s, partyIdx);
      if (oracle.hp <= 0) faintOracle(state, s, partyIdx, log);
    }
  }

  // 5b. Poison ticks at end of turn (Dec 6, 2026): after the action loop and
  // KO handling, before win detection. Every still-standing poisoned Oracle
  // on both sides takes 1/8 max HP. A tick KO faints normally (bench slides
  // in) and win detection below still runs.
  for (let s = 0; s < 2; s++) {
    for (const partyIdx of [...state.sides[s].active]) {
      const oracle = sideOracle(state, s, partyIdx);
      if (oracle.status !== 'poisoned' || oracle.hp <= 0) continue;
      const damage = Math.max(1, Math.floor(oracle.maxHp * POISON_FRACTION));
      oracle.hp = Math.max(0, oracle.hp - damage);
      log.push({ type: 'poison-tick', side: s, oracleId: oracle.id, damage, hp: oracle.hp });
      if (oracle.hp <= 0) faintOracle(state, s, partyIdx, log);
    }
  }

  // 5c. Infatuation countdown at end of turn (Dec 6, 2026): same step as the
  // poison tick. Every still-standing infatuated Oracle loses one turn of
  // the effect; at 0 the status clears. An Oracle has only one status at a
  // time, so this never runs on the same Oracle as the poison tick above.
  // Count: applied with 3 turns, the Oracle fails to act on its next 3
  // turns (one decrement per turn), then the effect wears off.
  for (let s = 0; s < 2; s++) {
    for (const partyIdx of [...state.sides[s].active]) {
      const oracle = sideOracle(state, s, partyIdx);
      if ((oracle.status !== 'infatuated' && oracle.status !== 'lagging') || oracle.hp <= 0) continue;
      const wasLagging = oracle.status === 'lagging';
      oracle.statusTurns = (oracle.statusTurns ?? (wasLagging ? LAG_TURNS : INFATUATION_TURNS)) - 1;
      if (oracle.statusTurns <= 0) {
        oracle.status = null;
        oracle.statusTurns = 0;
        log.push({ type: wasLagging ? 'lag-end' : 'infatuation-end', side: s, oracleId: oracle.id });
      }
    }
  }

  // 6. Win / loss / draw detection.
  const sideOut = (s) => state.sides[s].active.length === 0 && state.sides[s].bench.length === 0;
  const out0 = sideOut(0);
  const out1 = sideOut(1);
  if (out0 || out1) {
    state.status = 'finished';
    state.winner = out0 && out1 ? null : out0 ? 1 : 0;
    // Statuses end with the battle: clear them so nothing leaks back to the
    // real owned Oracle if the UI copies battle state back.
    for (const side of state.sides) {
      for (const oracle of side.party) { oracle.status = null; oracle.statusTurns = 0; oracle.spFreeTurns = 0; oracle.statStages = { atk: 0, def: 0, spAtk: 0, spDef: 0, spd: 0 }; }
    }
    log.push({ type: 'battle-end', winner: state.winner });
    awardExp(state, log);
  }
  return state;
}

function applyStatusEffect(state, side, oracle, foeSide, defender, move, log, rng) {
  const stageOf = (effect) => {
    if (effect === 'lower foe ATK') return { target: defender, stat: 'atk', delta: -1 };
    if (effect === 'lower foe DEF') return { target: defender, stat: 'def', delta: -1 };
    if (effect === 'lower foe Sp ATK') return { target: defender, stat: 'spAtk', delta: -1 };
    if (effect === 'lower foe Sp DEF') return { target: defender, stat: 'spDef', delta: -1 };
    if (effect === 'raise own DEF') return { target: oracle, stat: 'def', delta: 1 };
    if (effect === 'raise own Sp DEF') return { target: oracle, stat: 'spDef', delta: 1 };
    return null;
  };
  if (move.effect === 'heal') {
    const healed = Math.min(oracle.maxHp - oracle.hp, Math.floor(oracle.maxHp * HEAL_FRACTION));
    oracle.hp += healed;
    log.push({ type: 'heal', side, oracleId: oracle.id, moveId: move.id, healed, hp: oracle.hp });
    return;
  }
  // Status infliction (Dec 6, 2026): one status at a time — a new status
  // replaces any existing one on the defender. Lasts until the battle ends.
  // Clear statusTurns so a replaced timed status (infatuation) leaves no
  // stale counter behind.
  const STATUS_FOR_EFFECT = { confuse: 'confused', paralyze: 'paralyzed', poison: 'poisoned', sleep: 'asleep', lag: 'lagging' };
  const status = STATUS_FOR_EFFECT[move.effect];
  if (status) {
    defender.status = status;
    defender.statusTurns = status === 'lagging' ? LAG_TURNS : 0;
    if (status === 'lagging') defender.statStages.spd = Math.max(-MAX_STAGE, defender.statStages.spd - 1);
    log.push({ type: 'status-inflicted', side, oracleId: oracle.id, moveId: move.id, status, targetId: defender.id });
    return;
  }
  const stage = stageOf(move.effect);
  if (stage) {
    stage.target.statStages[stage.stat] = Math.max(-MAX_STAGE, Math.min(MAX_STAGE, stage.target.statStages[stage.stat] + stage.delta));
    log.push({ type: 'stat-stage', side, oracleId: oracle.id, moveId: move.id, targetId: stage.target.id, stat: stage.stat, stage: stage.target.statStages[stage.stat] });
    return;
  }
  log.push({ type: 'status', side, oracleId: oracle.id, moveId: move.id, effect: move.effect });
}

function applyDamageSideEffect(state, side, oracle, foeSide, defender, move, log, rng) {
  // Corruption (Malawar): mind damage scaled to the target Aeon — 6% of
  // its max HP, so it always stings but never deletes a healthy Aeon.
  if (move.effect === 'corruption' && defender.hp > 0) {
    const damage = Math.max(1, Math.floor(defender.maxHp * CORRUPTION_FRACTION));
    defender.hp = Math.max(0, defender.hp - damage);
    log.push({ type: 'corruption', side, oracleId: oracle.id, targetId: defender.id, damage, hp: defender.hp });
  }
  if (move.effect === 'lower foe ATK' || move.effect === 'lower foe DEF' ||
      move.effect === 'lower foe Sp ATK' || move.effect === 'lower foe Sp DEF') {
    const stat = move.effect === 'lower foe ATK' ? 'atk'
      : move.effect === 'lower foe DEF' ? 'def'
      : move.effect === 'lower foe Sp ATK' ? 'spAtk' : 'spDef';
    defender.statStages[stat] = Math.max(-MAX_STAGE, defender.statStages[stat] - 1);
    log.push({ type: 'stat-stage', side, oracleId: oracle.id, moveId: move.id, targetId: defender.id, stat, stage: defender.statStages[stat] });
  }
  if (move.effect === 'flinch chance' && defender.hp > 0 && rng() < FLINCH_CHANCE) {
    defender.flinched = true;
    log.push({ type: 'flinch', side, oracleId: oracle.id, moveId: move.id, targetId: defender.id });
  }
  // Spiked Armor thorns (Dec 6, 2026): if the defender holds Spiked Armor
  // and was hit by a PHYSICAL move, the attacker takes damage back equal to
  // max(1, floor(attacker maxHp / 8)) — the same 1/8 fraction as the
  // poison tick and the confusion self-hit (THORNS_FRACTION). Only when the
  // defender is still standing (hp > 0) and the attacker is still standing.
  // A thorns KO is caught by the normal KO check in takeTurn (step 5) —
  // no second KO pass here.
  // Rusty Bear Trap (Jimbobs, Dec 7 2026): physical attackers have a 25%
  // chance to get caught and lose their next turn (flinch).
  const trapChance = heldMods(defender).trapChance || 0;
  if (trapChance && move.category === 'Physical' && defender.hp > 0 && oracle.hp > 0 && rng() < trapChance) {
    oracle.flinched = true;
    log.push({ type: 'trap', side, oracleId: oracle.id, moveId: move.id, targetId: defender.id });
  }
  if (defender.heldItem === 'spiked-armor' && move.category === 'Physical' && defender.hp > 0 && oracle.hp > 0) {
    const damage = Math.max(1, Math.floor(oracle.maxHp * THORNS_FRACTION));
    oracle.hp = Math.max(0, oracle.hp - damage);
    log.push({ type: 'thorns', side, oracleId: oracle.id, moveId: move.id, targetId: defender.id, damage, hp: oracle.hp });
  }
}

// EXP awards on battle end (Chris, Dec 9). Winners: species/level-scaled
// yield per defeated foe (expYieldFor), to every Oracle that fought.
// Losers: 30% of the same yield vs the winner's party. Practice-bot and
// rebattle multipliers still apply via createBattle opts.
function awardExp(state, log) {
  if (state.winner === null) return; // draw: no EXP (doc: streak breaks; no award specced)
  const winnerSide = state.winner;
  const loserSide = 1 - winnerSide;
  const defeatedFoes = state.sides[loserSide].party.filter((o) => o.hp <= 0);
  // Loser consolation: 3 x each FOE's level — foes are the WINNER's party
  // (doc §5). Do not use the loser's own party here. Snapshot the winner's
  // levels BEFORE awarding any EXP: the winner's own level-up must not
  // inflate the loser's consolation (levels are as fought, not as leveled).
  const winnerParty = state.sides[winnerSide].party.map((o) => ({ speciesId: o.speciesId, level: o.level }));
  const fought = (sideIdx) => {
    const side = state.sides[sideIdx];
    const foughtIdx = new Set([...side.active, ...side.recalled]);
    // Bench Oracles that were sent out and fainted are no longer in active/bench;
    // every party member that is not still benched fought.
    side.party.forEach((_, i) => { if (!side.bench.includes(i)) foughtIdx.add(i); });
    return [...foughtIdx].map((i) => side.party[i]);
  };
  for (const oracle of fought(winnerSide)) {
    let gain = 0;
    for (const foe of defeatedFoes) gain += expYieldFor(foe, oracle.level, { trainer: state.trainer });
    gain = Math.floor(gain * state.expMultiplier);
    if (gain > 0) {
      const { levelsGained, events } = applyExp(oracle, gain);
      log.push({ type: 'exp', side: winnerSide, oracleId: oracle.id, amount: gain, levelsGained });
      log.push(...events);
    }
  }
  for (const oracle of fought(loserSide)) {
    let gain = 0;
    for (const foe of winnerParty) gain += Math.floor(expYieldFor(foe, oracle.level) * 0.3);
    gain = Math.floor(gain * state.expMultiplier);
    if (gain > 0) {
      const { levelsGained, events } = applyExp(oracle, gain);
      log.push({ type: 'exp', side: loserSide, oracleId: oracle.id, amount: gain, levelsGained });
      log.push(...events);
    }
  }
}

// Win-streak Lucre bonus (doc §10): 1st win 100, 2nd 200, 3rd+ 300.
export function streakBonusFor(streak) {
  if (streak <= 0) return 0;
  if (streak === 1) return 100;
  if (streak === 2) return 200;
  return 300;
}
