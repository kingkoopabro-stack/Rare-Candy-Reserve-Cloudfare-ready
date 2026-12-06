// Oracles — pure battle engine (no DOM, no AI).
// Source: oracles-battle-system-design.md v8 §4-§6, §10.
// Damage: power x (ATK/DEF or Sp ATK/Sp DEF) x type x STAB x crit x random 0.9-1.0, floored.
// Crit 5% x1.5; End withstand 5% + (End-10)x1%, cap 25%, floor 0%.
// Perfect pairing (v8 §3/§6): a move hitting its type's perfect opposite
// crits at 15% (+10%) for x2.0 damage instead of x1.5. Status moves never crit.
// Turn order: SPD -> level -> random. SP pool 10 + level; Nudge when all SP spent.
// Powerful Oracles (Apollo/Trivia): +20% ATK/Sp ATK/SPD + 2 temp moves while out,
// move_limit 1|2, timeout 1|2 turns with no move, recall permanent for that battle.
// EXP: win 10 x defeated foe level per foe, loss 3 x foe level; curve total EXP = L^3, cap 100 (decided v9, doc §15).
// Level-up: +3 Max HP, +1 to the species' 2 growth stats, SP refills fully.
// RNG is injectable (default Math.random) so tests are deterministic.
// PLACEHOLDER (doc silent): heal restores 25% Max HP; flinch chance is 30%.
// Stat stages: each stage = +/-20% of the stat, clamped -3..+3.

import { getSpecies, isPowerfulSpecies } from './data/species.js';
import { effectiveness, stabMultiplier, isPerfectOpposite } from './data/types.js';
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
export const STAGE_STEP = 0.2; // each stat stage is +/-20%
export const MAX_STAGE = 3;

export function maxHpFor(level, end) {
  return 20 + end * 3 + (level - 1) * 3;
}

export function spPoolFor(level) {
  return 10 + level;
}

// Total EXP needed to REACH level L (medium-fast curve, doc §5).
export function expForLevel(level) {
  return level * level * level;
}

export function critWithstandChance(end) {
  return Math.min(0.25, Math.max(0, 0.05 + (end - 10) * 0.01));
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

// Build a level-1 (or higher) Oracle instance from a species id.
// opts: { id, level, attitude, isShiny, palette, nickname, rng }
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
    type: species.type,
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

// Apply EXP; returns { oracle, levelsGained, events }. Mutates the passed oracle.
export function applyExp(oracle, amount) {
  const events = [];
  oracle.exp += amount;
  let levelsGained = 0;
  while (oracle.level < LEVEL_CAP && oracle.exp >= expForLevel(oracle.level + 1)) {
    oracle.level += 1;
    levelsGained += 1;
    applyLevelUpGains(oracle);
    // Move unlocks at 5/10/15 (doc §5).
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
export function effectiveStat(oracle, stat, powerfulActive = false) {
  let value = oracle.stats[stat];
  if (powerfulActive && isPowerfulOracle(oracle) && (stat === 'atk' || stat === 'spAtk' || stat === 'spd')) {
    value *= POWERFUL_STAT_BOOST;
  }
  const stage = oracle.statStages?.[stat] || 0;
  value *= 1 + stage * STAGE_STEP;
  return value;
}

// The 2 temporary moves a powerful Oracle gains while out (doc §5).
// PLACEHOLDER: drawn from the species' extended list — its level 10 + 15 moves.
export function tempMovesFor(oracle) {
  if (!isPowerfulOracle(oracle)) return [];
  const all = getMovesForSpecies(oracle.speciesId);
  return all.filter((m) => m.levelLearned >= 10 && !oracle.knownMoves.includes(m.id));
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
  return availableMoves(oracle, opts).filter((m) => m.spCost <= oracle.sp);
}

export function damageCalc(attacker, defender, move, rng = Math.random, { powerfulActive = false } = {}) {
  if (move.category === 'Status' || move.power === 0) return { damage: 0, crit: false, withstood: false, typeMult: 1, perfectPairing: false };
  const isPhysical = move.category === 'Physical';
  const atkStat = effectiveStat(attacker, isPhysical ? 'atk' : 'spAtk', powerfulActive);
  const defStat = effectiveStat(defender, isPhysical ? 'def' : 'spDef', false);
  const typeMult = effectiveness(move.type, defender.type);
  const stab = stabMultiplier(move.type, attacker.type);
  // Perfect pairing (doc v8 §6): the move's type vs the defender's type —
  // not the attacker's own sign. A Neptune move from a Terra Oracle against
  // a Vulcan defender still gets the bonus. The x1.5 super-effective
  // multiplier still applies on top; a same-type perfect-pairing crit stacks
  // to x1.5 (type) x x1.25 (STAB) x x2.0 (crit) = x3.75.
  const perfectPairing = isPerfectOpposite(move.type, defender.type);
  const critChance = perfectPairing ? PERFECT_CRIT_CHANCE : CRIT_CHANCE;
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
  const randomFactor = 0.9 + rng() * 0.1;
  const raw = move.power * (atkStat / Math.max(1, defStat)) * typeMult * stab * (crit ? critMult : 1) * randomFactor;
  return { damage: Math.max(0, Math.floor(raw)), crit, withstood, typeMult, perfectPairing };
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

    // SP: unaffordable move is greyed out. If ANY equipped move is affordable,
    // the Oracle does nothing this turn; if NONE are, it uses free Nudge.
    if (move.spCost > oracle.sp) {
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
    oracle.sp = Math.max(0, oracle.sp - move.spCost);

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
        typeMult: result.typeMult, perfectPairing: result.perfectPairing, targetHp: defender.hp,
      });
      // Damage-move side effects (lower foe stat / flinch).
      applyDamageSideEffect(state, side, oracle, foeSide, defender, move, log, rng);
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

  // 6. Win / loss / draw detection.
  const sideOut = (s) => state.sides[s].active.length === 0 && state.sides[s].bench.length === 0;
  const out0 = sideOut(0);
  const out1 = sideOut(1);
  if (out0 || out1) {
    state.status = 'finished';
    state.winner = out0 && out1 ? null : out0 ? 1 : 0;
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
  const stage = stageOf(move.effect);
  if (stage) {
    stage.target.statStages[stage.stat] = Math.max(-MAX_STAGE, Math.min(MAX_STAGE, stage.target.statStages[stage.stat] + stage.delta));
    log.push({ type: 'stat-stage', side, oracleId: oracle.id, moveId: move.id, targetId: stage.target.id, stat: stage.stat, stage: stage.target.statStages[stage.stat] });
    return;
  }
  log.push({ type: 'status', side, oracleId: oracle.id, moveId: move.id, effect: move.effect });
}

function applyDamageSideEffect(state, side, oracle, foeSide, defender, move, log, rng) {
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
}

// EXP awards on battle end (doc §5). Winners: 10 x each defeated foe's level,
// per foe, to every Oracle that fought. Losers: 3 x each foe's level.
// Practice-bot battles pass expMultiplier 0.5 via createBattle opts.
function awardExp(state, log) {
  if (state.winner === null) return; // draw: no EXP (doc: streak breaks; no award specced)
  const winnerSide = state.winner;
  const loserSide = 1 - winnerSide;
  const defeatedFoes = state.sides[loserSide].party.filter((o) => o.hp <= 0);
  // Loser consolation: 3 x each FOE's level — foes are the WINNER's party
  // (doc §5). Do not use the loser's own party here. Snapshot the winner's
  // levels BEFORE awarding any EXP: the winner's own level-up must not
  // inflate the loser's consolation (levels are as fought, not as leveled).
  const winnerLevels = state.sides[winnerSide].party.map((o) => o.level);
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
    for (const foe of defeatedFoes) gain += 10 * foe.level;
    gain = Math.floor(gain * state.expMultiplier);
    if (gain > 0) {
      const { levelsGained, events } = applyExp(oracle, gain);
      log.push({ type: 'exp', side: winnerSide, oracleId: oracle.id, amount: gain, levelsGained });
      log.push(...events);
    }
  }
  for (const oracle of fought(loserSide)) {
    let gain = 0;
    for (const lv of winnerLevels) gain += 3 * lv;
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
