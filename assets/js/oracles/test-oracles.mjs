// Oracles — Phase 1 node test harness (no DOM).
// Run: node assets/js/oracles/test-oracles.mjs
// Deterministic: fixed RNGs / seeded RNGs only. Exits non-zero on any failure.

import { SPECIES, getSpecies } from './data/species.js';
import { TYPES, effectiveness, effectivenessLabel, effectivenessText, matchupInfo, isStrongAgainst, weaknessesOf, strengthsOf, resistancesOf, immunitiesOf, IMMUNE_MULTIPLIER, STAB_MULTIPLIER, PERFECT_OPPOSITE, perfectOppositeOf, isPerfectOpposite } from './data/types.js';
import { CREATURE_EGG_WORD, CREATURE_EGG_WINDOW_MS, createCreatureEggState, normalizeCreatureEgg, pressCreatureRune, isCreatureEggUnlocked } from './creature-egg.js';
import { compatibilityTier, liftTier, tierEffects } from './data/compatibility.js';
import { ATTITUDES, tiltedChr } from './data/attitudes.js';
import { BLANK_MOVE_TABLE, NUDGE, getMovesForSpecies, getMoveById, knownMovesForLevel, EFFECT_TAGS } from './data/moves.js';
import { WREN_LINES } from './data/wren.js';
import {
  createOracleInstance, createBattle, takeTurn, applyExp, expForLevel, expYieldFor, baseExpYield, battlesToLevel,
  maxHpFor, spPoolFor, critWithstandChance, LEVEL_CAP, damageCalc,
  PERFECT_CRIT_CHANCE, PERFECT_CRIT_MULTIPLIER, applyConsumableEffect, affordableMoves,
} from './engine.js';
import { chrGain, familiarityGain, vibeCheck, ranchExpPerHour, rollVibeSkillPickup, learnSkill, formatElapsed, fullHours } from './ranch.js';
import { createDex, registerSight, recordBattle, setOwned, battleCount, unlockTier, ownedSymbol } from './dex.js';
import { createBag, addItem, removeItem, useItem, slotsUsed, slotsFree, BAG_MAX_SLOTS, CONSUMABLES } from './bag.js';
import { createEgg, hatchProgress, hatchEgg, rollShiny, rollHatchType, rockingSpeed, ACTIONS_TO_HATCH, SHINY_RATE } from './hatchery.js';
import { createDefaultState, loadOrCreate, D1Adapter, LocalStorageAdapter, STORAGE_KEY, MAX_EGG_SLOTS } from './state.js';
import { DEFAULT_OPTIONS, isReducedAnimations, shouldPlayMusic, shouldPlaySfx, shouldShowCompanion, reduceFlashing, describeAnimationMode, shinyPresentation } from './options.js';
import { MALL_SHOPS, MALL_ITEMS, OPEN_SHOPS, LOCKED_SHOPS, getShop, getMallItem, itemsForShop } from './data/mall.js';
import { createMallState, buyCosmetic, equipCosmetic, unequipCosmetic, equippedFor, isEquipped, ownsItem, isShopLocked } from './mall.js';
import { PLATFORM_FEE_RATE, SALE_CURRENCIES, feeFor, sellerReceives, SAMPLE_TRADERS, sampleCounterpartyId, createTradeState, createListing, cancelListing, markListingSold, validateSwap, createSwapOffer, acceptSwapOffer, declineSwapOffer, cancelSwapOffer } from './trade.js';
import { MAPS, stepExplore, rollEncounter, pickWild, isWalkable, DOWNSTAIRS_LINE, BOUNDARY_LINE, ENCOUNTER_RATE, NPCS, npcsOnMap, MINERVA_TEAM, GYM_REWARDS, buildMinervaTeam, chooseGymMove, DOOR_TARGETS, INTRO_SEQUENCE, NEIGHBOR_INTRO_LINES, PROFESSOR_LINES, PROFESSOR_REPEAT_LINES, PROFESSOR_NAME, NEIGHBOR_NAME, TOUR_STOPS, nextInstall, malawarLevel, researchTierFor, RESEARCH_TIERS, EARLY_SPECIES, PREVIEW_SPECIES, labGateState, LAB_UNLOCK_LEVEL, LAB_HINT_LINES, LAB_INTRO_SEQUENCE, shouldPlayLabIntro } from './explore.js';
import { VOICE_PROFILES, mouthOpenFromRms } from './cutscene-voice.js';
import { VOICE_CLIPS } from './cutscene-voice-audio.js';
import { LUCRE_PAYOUTS_PROPOSED, lucrePayout, speciesReward, teamReward, rollNpcFormat, npcTeamSize, npcLevelFor, expMultiplierForNpc, rollFloppyDrop, evolutionFor, evolveInLab, buildNpcTeam } from './battle-rules.js';
import { createStoragePod, normalizePod, nextPodUpgrade, upgradePod, podUsed, podCapacity, podHasRoom, attemptCapture, POD_START_CAPACITY, POD_UPGRADE_COST, POD_UPGRADE_INCREMENT } from './capture.js';
import { SECRET_LAB_AUDIO_META, secretLabAudioBytes } from './secret-lab-audio.js';
import { createHash } from 'node:crypto';
import { shouldPlayIntro, reducedMotionActive, hasSeenIntro, markIntroSeen, clearIntroSeen, INTRO_SEEN_KEY, INTRO_VIDEO_DEFAULT_URL } from './intro-player.js';
import { MUTATION_COST_LUCRE, MUTATION_COOLDOWN_MS, MUTATION_CHANCE, MUTATION_TRAITS, STAT_RANGES, createMutationLabState, normalizeMutationLab, parentCooldownRemaining, isParentReady, formatCooldown, contributionSpeciesId, blendName, shinyRateFor, previewFusion, validateFusion, fuseBreachlings } from './mutation-lab.js';

let passed = 0;
let failed = 0;
const failures = [];

function check(name, cond, extra = '') {
  if (cond) { passed += 1; console.log(`  PASS ${name}`); }
  else { failed += 1; failures.push(name); console.log(`  FAIL ${name} ${extra}`); }
}

function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

// Seeded RNG (mulberry32) for distribution tests.
function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIXED_RNG = () => 0.5;

// RNG that returns the given values in order (then repeats the last one).
function seqRng(values) {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)];
}

// --- Explore mode (Dec 7, 2026) ---
{
  for (const [id, map] of Object.entries(MAPS)) {
    check(`explore map ${id} is rectangular`, new Set(map.rows.map((r) => r.length)).size === 1);
    check(`explore map ${id} spawn is walkable`, isWalkable(id, map.spawn.x, map.spawn.y));
  }
  const stairs = stepExplore({ map: 'room', x: 4, y: 5, dir: 'down' }, 'down');
  check('explore stairs lead downstairs with the exact line',
    stairs.kind === 'door' && stairs.target.map === 'downstairs' && stairs.target.line === DOWNSTAIRS_LINE
    && DOWNSTAIRS_LINE === 'damn I miss moms. Wonder where she is?');
  const bound = stepExplore({ map: 'town', x: 1, y: 10, dir: 'left' }, 'left');
  check('explore north gate leads to forest route', stepExplore({ map: 'town', x: 12, y: 1, dir: 'up' }, 'up').target.map === 'forest');
  check('explore boundary blocks with the exact line',
    bound.kind === 'boundary' && bound.line === BOUNDARY_LINE
    && BOUNDARY_LINE === "I better turn back or someone will go looking for me... won't be my mom though.");
  check('explore wall blocks', stepExplore({ map: 'room', x: 1, y: 1, dir: 'left' }, 'left').kind === 'blocked');
  check('explore mall door routes to mall', stepExplore({ map: 'town', x: 11, y: 11, dir: 'up' }, 'up').target.route === 'mall');
  check('explore ranch gate routes to ranch', stepExplore({ map: 'town', x: 7, y: 15, dir: 'left' }, 'left').target.route === 'ranch');
  check('explore house door goes inside', stepExplore({ map: 'town', x: 5, y: 5, dir: 'up' }, 'up').target.map === 'downstairs');
  check('encounter only in tall grass', rollEncounter(',', 99, () => 0) === false && rollEncounter('G', 99, () => 0) === true);
  check('encounter cooldown respected', rollEncounter('G', 0, () => 0) === false);
  check('encounter rate gate', rollEncounter('G', 99, () => ENCOUNTER_RATE + 0.01) === false);
  const wild = pickWild(5, () => 0.5, { wins: 10 });
  check('pickWild returns a species near lead level', !!wild.speciesId && wild.level >= 3 && wild.level <= 7);
  check('gb opacity default saved in options', DEFAULT_OPTIONS.gbOpacity === 0.55);
}

console.log('== Species data ==');
check('17 species (10 launch + sproutle/driplet/malawar/voidpup/shardfox + 2 previews)', SPECIES.length === 17);
check('still 10 types', new Set(SPECIES.map((s) => s.type)).size === 10);
check('all base stats in doc ranges', SPECIES.every((s) => {
  const b = s.baseStats;
  return b.atk >= 8 && b.atk <= 13 && b.def >= 8 && b.def <= 13
    && b.spAtk >= 8 && b.spAtk <= 13 && b.spDef >= 8 && b.spDef <= 13
    && b.spd >= 8 && b.spd <= 14 && b.chr >= 8 && b.chr <= 13
    && b.end >= 8 && b.end <= 15;
}));
check('Apollo/Trivia carry move_limit + timeout_turns', ['dawnlet', 'lunamoth'].every((id) => {
  const s = getSpecies(id);
  return [1, 2].includes(s.move_limit) && [1, 2].includes(s.timeout_turns);
}));
check('Dawnlet is the strict 1/1', getSpecies('dawnlet').move_limit === 1 && getSpecies('dawnlet').timeout_turns === 1);
check('Lunamoth is 2/2', getSpecies('lunamoth').move_limit === 2 && getSpecies('lunamoth').timeout_turns === 2);
check('2 growth stats each', SPECIES.every((s) => s.growthStats.length === 2));
check('2 interests each', SPECIES.every((s) => s.interests.length === 2));
check('3 skills each', SPECIES.every((s) => s.skills.length === 3));
check('3 palettes each', SPECIES.every((s) => s.palettes.length === 3));
check('shiny palette has gold accent + deep purple outline', SPECIES.every((s) => s.shiny.accent === '#FFD700' && s.shiny.outline === '#4B0082'));

console.log('== Attitudes ==');
check('32 attitudes', ATTITUDES.length === 32);
check('tilt range +15%..-15%', ATTITUDES.every((a) => a.chrTilt >= -0.15 && a.chrTilt <= 0.15));
check('Sweet tilts CHR up', tiltedChr(10, 'Sweet') > 10);
check('Feral tilts CHR down', tiltedChr(10, 'Feral') < 10);
check('Quiet is neutral', tiltedChr(10, 'Quiet') === 10);

console.log('== Type chart ==');
check('Terra strong vs Jupitar (x1.5)', effectiveness('Terra', 'Jupitar') === 1.5);
check('Terra weak vs Neptune (x0.5)', effectiveness('Terra', 'Neptune') === 0.5);
check('Terra neutral vs Terra (x1.0)', effectiveness('Terra', 'Terra') === 1.0);
check('Apollo weak only to Trivia', eq(weaknessesOf('Apollo'), ['Trivia']));
check('Trivia weak only to Apollo', eq(weaknessesOf('Trivia'), ['Apollo']));
check('Aether strong vs Nox', isStrongAgainst('Aether', 'Nox'));
check('Nox strong vs Aether (mirror)', isStrongAgainst('Nox', 'Aether'));
check('Aether has 1 strength', strengthsOf('Aether').length === 1);
check('Bellona has 1 strength', strengthsOf('Bellona').length === 1);
check('every mortal type has exactly 2 weaknesses', ['Terra', 'Neptune', 'Jupitar', 'Vulcan', 'Aether', 'Minerva', 'Bellona', 'Nox'].every((t) => weaknessesOf(t).length === 2));
check('STAB is x1.25', STAB_MULTIPLIER === 1.25);
check('Neutral move has no advantage', effectiveness('Neutral', 'Terra') === 1.0);

console.log('== Type chart: perfect opposites (v8 §3) ==');
check('every type has exactly one perfect opposite', ['Terra', 'Neptune', 'Jupitar', 'Trivia', 'Vulcan', 'Aether', 'Apollo', 'Minerva', 'Bellona', 'Nox'].every((t) => typeof PERFECT_OPPOSITE[t] === 'string') && Object.keys(PERFECT_OPPOSITE).length === 10);
check('each perfect opposite is a strength of its sign', Object.entries(PERFECT_OPPOSITE).every(([t, opp]) => strengthsOf(t).includes(opp)));
check('Trivia and Apollo are each other\'s perfect opposite', perfectOppositeOf('Trivia') === 'Apollo' && perfectOppositeOf('Apollo') === 'Trivia');
check('Vulcan is the perfect prey of Terra and Neptune — and no one else', ['Terra', 'Neptune', 'Jupitar', 'Trivia', 'Vulcan', 'Aether', 'Apollo', 'Minerva', 'Bellona', 'Nox'].filter((t) => PERFECT_OPPOSITE[t] === 'Vulcan').length === 2);
check('isPerfectOpposite: Neptune move vs Vulcan', isPerfectOpposite('Neptune', 'Vulcan') === true);
check('isPerfectOpposite: Neptune move vs Terra is strong but NOT perfect', isPerfectOpposite('Neptune', 'Terra') === false);
check('isPerfectOpposite: Neutral never perfect', isPerfectOpposite('Neutral', 'Vulcan') === false);
check('perfectOppositeOf Neutral is null', perfectOppositeOf('Neutral') === null);

console.log('== Engine: perfect-pairing crits (v8 §6) ==');
check('perfect crit chance is 15%, multiplier x2.0', PERFECT_CRIT_CHANCE === 0.15 && PERFECT_CRIT_MULTIPLIER === 2.0);
{
  // Fixed stats so the formula is exact: Bubble Pop (Neptune, Special, 35)
  // with SpAtk 10 vs SpDef 10 -> 35 x 1.5 (type) x 1.25 (STAB) = 65.625 base.
  const atk = createOracleInstance('bloopfin', { id: 'pp-atk' });
  atk.stats = { atk: 10, def: 10, spAtk: 10, spDef: 10, spd: 10, chr: 10, end: 10 };
  atk.statStages = { atk: 0, def: 0, spAtk: 0, spDef: 0, spd: 0 };
  const vulcan = createOracleInstance('cindercub', { id: 'pp-def-v' });
  vulcan.stats = { atk: 10, def: 10, spAtk: 10, spDef: 10, spd: 10, chr: 10, end: 10 };
  vulcan.statStages = { atk: 0, def: 0, spAtk: 0, spDef: 0, spd: 0 };
  const terra = createOracleInstance('boulderbit', { id: 'pp-def-t' });
  terra.stats = { atk: 10, def: 10, spAtk: 10, spDef: 10, spd: 10, chr: 10, end: 10 };
  terra.statStages = { atk: 0, def: 0, spAtk: 0, spDef: 0, spd: 0 };
  const bubble = getMoveById('neptune-bubble-pop');
  // Perfect pairing, crit roll 0.10 (< 0.15), no withstand (0.99 > 5%), random 0.9.
  const pc = damageCalc(atk, vulcan, bubble, seqRng([0.10, 0.99, 0.0]));
  check('perfect pairing crits at a 0.10 roll (base 5% would miss)', pc.crit === true && pc.perfectPairing === true, JSON.stringify(pc));
  check('perfect crit deals x2.0: floor(7.923 x 1.5 x 1.25 x 2.0 x 0.85) = 25', pc.damage === 25, `damage=${pc.damage}`);
  // Same hit, no crit: floor(65.625 x 0.9) = 59.
  const nc = damageCalc(atk, vulcan, bubble, seqRng([0.5, 0.0]));
  check('perfect pairing without a crit roll deals normal damage (12)', nc.crit === false && nc.perfectPairing === true && nc.damage === 12, `damage=${nc.damage}`);
  // Strong-but-not-perfect (Neptune vs Terra): a 0.10 roll does NOT crit.
  const np = damageCalc(atk, terra, bubble, seqRng([0.10, 0.0]));
  check('strong-but-not-perfect: 0.10 roll is no crit', np.crit === false && np.perfectPairing === false && np.damage === 12, JSON.stringify(np));
  // Base crit on the strong-but-not-perfect hit is x1.5: floor(65.625 x 1.5 x 0.9) = 88.
  const bc = damageCalc(atk, terra, bubble, seqRng([0.04, 0.99, 0.0]));
  check('base crit is x1.5: floor(7.923 x 1.5 x 1.25 x 1.5 x 0.85) = 18', bc.crit === true && bc.perfectPairing === false && bc.damage === 18, `damage=${bc.damage}`);
  // End withstand still answers a perfect crit: damage back to normal (59).
  const ws = damageCalc(atk, vulcan, bubble, seqRng([0.10, 0.01, 0.0]));
  check('perfect crit withstood by End -> normal damage (12)', ws.withstood === true && ws.crit === false && ws.damage === 12, JSON.stringify(ws));
  // Status moves never crit, even with a 0.00 roll.
  const st = damageCalc(atk, vulcan, getMoveById('neptune-soothe'), () => 0.0);
  check('status move never crits', st.damage === 0 && st.crit === false && st.perfectPairing === false);
  // The bonus is about the MOVE's type, not the attacker's sign: a Terra
  // Oracle using a Neptune move vs Vulcan still gets the perfect pairing.
  const terraAtk = createOracleInstance('boulderbit', { id: 'pp-atk-t' });
  terraAtk.stats = { atk: 10, def: 10, spAtk: 10, spDef: 10, spd: 10, chr: 10, end: 10 };
  terraAtk.statStages = { atk: 0, def: 0, spAtk: 0, spDef: 0, spd: 0 };
  const off = damageCalc(terraAtk, vulcan, bubble, seqRng([0.10, 0.99, 0.0]));
  check('off-type move still gets perfect pairing (move type, not sign)', off.perfectPairing === true && off.crit === true, JSON.stringify(off));
  check('off-type perfect crit has no STAB: floor(7.923 x 1.5 x 2.0 x 0.85) = 20', off.damage === 20, `damage=${off.damage}`);
  // Battle log carries the perfectPairing flag on the damage event.
  const b = createOracleInstance('bloopfin', { id: 'pp-b1' });
  const c = createOracleInstance('cindercub', { id: 'pp-b2' });
  let battle = createBattle([b], [c], '1v1');
  battle = takeTurn(battle, [
    [{ slot: 0, moveId: 'neptune-bubble-pop' }],
    [{ slot: 0, moveId: 'vulcan-ember-nip' }],
  ], () => 0.10);
  const perfectEvent = battle.log.find((e) => e.type === 'damage' && e.perfectPairing === true);
  check('battle log marks the perfect-pairing damage event', !!perfectEvent && perfectEvent.crit === true, JSON.stringify(battle.log.filter((e) => e.type === 'damage')));
  const plainEvent = battle.log.find((e) => e.type === 'damage' && e.perfectPairing === false);
  check('non-perfect damage event is marked false', !!plainEvent, JSON.stringify(battle.log.filter((e) => e.type === 'damage')));
}

console.log('== Moves ==');
check('16 effect tags (sleep/lag/corruption added Dec 7)', EFFECT_TAGS.length === 16 && EFFECT_TAGS.includes('sleep') && EFFECT_TAGS.includes('lag') && EFFECT_TAGS.includes('corruption'));
check('blank table learns every couple levels 1/1/3/5/7/10 (Chris Dec 9)', eq(BLANK_MOVE_TABLE.map((r) => r.levelLearned), [1, 1, 3, 5, 7, 10]));
check('every species has a 6-move placeholder list', SPECIES.every((s) => getMovesForSpecies(s.id).length === 6));
check('placeholder powers 0-90, acc 85-100', SPECIES.every((s) => getMovesForSpecies(s.id).every((m) => m.power >= 0 && m.power <= 90 && m.accuracy >= 85 && m.accuracy <= 100)));
check('level 1 knows 2 moves, level 3 learns third', knownMovesForLevel('boulderbit', 1).length === 2 && knownMovesForLevel('boulderbit', 3).length === 3);
check('level 10 knows all 6', knownMovesForLevel('boulderbit', 10).length === 6);
check('Nudge: Neutral/Physical/20/100%/0 SP', NUDGE.type === 'Neutral' && NUDGE.category === 'Physical' && NUDGE.power === 20 && NUDGE.accuracy === 100 && NUDGE.spCost === 0);

console.log('== Wren ==');
check('Wren has greeting + tip + pointer lines', WREN_LINES.greetings.length > 0 && WREN_LINES.tips.length > 0 && WREN_LINES.hatchery.length > 0 && WREN_LINES.battle.length > 0 && WREN_LINES.ranch.length > 0);

console.log('== Engine: instance + formulas ==');
const boulder = createOracleInstance('boulderbit', { attitude: 'Bold' });
check('Max HP = 20 + End*3 at level 1', boulder.maxHp === 20 + 14 * 3 && maxHpFor(1, 10) === 50);
check('SP pool = 10 + level', boulder.sp === 11 && spPoolFor(50) === 60 && spPoolFor(100) === 110);
check('EXP curve medium-slow (Chris Dec 9)', expForLevel(1) === 0 && expForLevel(2) === 9 && expForLevel(4) === 96 && expForLevel(10) === 560 && expForLevel(20) === 5460 && expForLevel(30) === 21760 && expForLevel(50) === 117360 && expForLevel(100) === 1059860);
check('crit withstand: End 10 -> 5%', critWithstandChance(10) === 0.05);
check('crit withstand: End 15 -> 10%', critWithstandChance(15) === 0.10);
check('crit withstand caps at 25%', critWithstandChance(40) === 0.25);
check('crit withstand floors at 0%', critWithstandChance(0) === 0);

console.log('== Engine: scripted 1v1 to KO (fixed RNG 0.5) ==');
{
  const a = createOracleInstance('boulderbit', { id: 'a1' });
  const b = createOracleInstance('bloopfin', { id: 'b1' });
  let state = createBattle([a], [b], '1v1');
  let rounds = 0;
  while (state.status === 'active' && rounds < 50) {
    state = takeTurn(state, [
      [{ slot: 0, moveId: 'terra-pebble-toss' }],
      [{ slot: 0, moveId: 'neptune-bubble-pop' }],
    ], FIXED_RNG);
    rounds += 1;
  }
  check('battle finished', state.status === 'finished', `status=${state.status} rounds=${rounds}`);
  check('Bloopfin (Neptune strong vs Terra) wins', state.winner === 1, `winner=${state.winner}`);
  check('finished in few rounds', rounds <= 5, `rounds=${rounds}`);
  check('log has damage events', state.log.some((e) => e.type === 'damage'));
  check('log has battle-end', state.log.some((e) => e.type === 'battle-end'));
  check('winner gained EXP', state.log.some((e) => e.type === 'exp' && e.side === 1 && e.amount === 9));
  check('loser gained consolation EXP', state.log.some((e) => e.type === 'exp' && e.side === 0 && e.amount === 2));
}

console.log('== Engine: SP exhaustion -> Nudge ==');
{
  const a = createOracleInstance('boulderbit', { id: 'a2' });
  a.sp = 0;
  const b = createOracleInstance('ironkit', { id: 'b2' }); // Iron Paw deals 35, Boulderbit survives at 27
  let state = createBattle([a], [b], '1v1');
  state = takeTurn(state, [
    [{ slot: 0, moveId: 'terra-pebble-toss' }],
    [{ slot: 0, moveId: 'bellona-iron-paw' }],
  ], FIXED_RNG);
  check('Nudge used when all SP spent', state.log.some((e) => e.type === 'nudge'), JSON.stringify(state.log.map((e) => e.type)));
  const nudgeDmg = state.log.find((e) => e.type === 'damage' && e.moveId === 'nudge');
  check('Nudge deals its 20-power damage', !!nudgeDmg && nudgeDmg.damage > 0 && nudgeDmg.damage < 30, JSON.stringify(nudgeDmg));
}

console.log('== Engine: SP-blocked when another move is affordable ==');
{
  const a = createOracleInstance('boulderbit', { id: 'a3' });
  a.sp = 1;
  // Make the chosen move cost 2 by picking the level-10 move after forcing it known.
  a.knownMoves.push('terra-quake-stomp');
  a.equippedMoves = ['terra-quake-stomp', 'terra-pebble-toss'];
  const b = createOracleInstance('ironkit', { id: 'b3' }); // Iron Paw deals 35, Boulderbit survives
  let state = createBattle([a], [b], '1v1');
  state = takeTurn(state, [
    [{ slot: 0, moveId: 'terra-quake-stomp' }],
    [{ slot: 0, moveId: 'bellona-iron-paw' }],
  ], FIXED_RNG);
  check('2-SP move blocked at 1 SP, no Nudge', state.log.some((e) => e.type === 'sp-blocked') && !state.log.some((e) => e.type === 'nudge'));
}

console.log('== Engine: powerful Oracle — 2-move recall (Lunamoth 2/2) ==');
{
  const luna = createOracleInstance('lunamoth', { id: 'luna1' });
  const foe = createOracleInstance('boulderbit', { id: 'foe1' });
  let state = createBattle([luna], [foe], '1v1');
  // Lullaby (heal) twice — counts as moves used, deals no damage, so no KO.
  state = takeTurn(state, [[{ slot: 0, moveId: 'trivia-lullaby' }], [{ slot: 0, moveId: 'terra-pebble-toss' }]], FIXED_RNG);
  check('no recall after 1 move', !state.log.some((e) => e.type === 'powerful-recall'));
  state = takeTurn(state, [[{ slot: 0, moveId: 'trivia-lullaby' }], [{ slot: 0, moveId: 'terra-pebble-toss' }]], FIXED_RNG);
  const recall = state.log.find((e) => e.type === 'powerful-recall');
  check('recalled after 2nd move (move-limit)', !!recall && recall.reason === 'move-limit', JSON.stringify(recall));
  check('Lunamoth no longer active', !state.sides[0].active.includes(0));
}

console.log('== Engine: powerful Oracle — timeout recall (Dawnlet 1/1) ==');
{
  const dawn = createOracleInstance('dawnlet', { id: 'dawn1' });
  const foe = createOracleInstance('bloopfin', { id: 'foe2' }); // Bubble Pop deals 45, Dawnlet (50 HP) survives
  let state = createBattle([dawn], [foe], '1v1');
  state = takeTurn(state, [[], [{ slot: 0, moveId: 'neptune-bubble-pop' }]], FIXED_RNG); // Dawnlet passes
  check('no recall yet after 1 idle turn', !state.log.some((e) => e.type === 'powerful-recall'));
  state = takeTurn(state, [[{ slot: 0, moveId: 'apollo-sun-peck' }], [{ slot: 0, moveId: 'neptune-bubble-pop' }]], FIXED_RNG);
  const recall = state.log.find((e) => e.type === 'powerful-recall');
  check('recalled at start of next round (timeout)', !!recall && recall.reason === 'timeout', JSON.stringify(recall));
}

console.log('== Engine: powerful boost applies while out ==');
{
  const dawn = createOracleInstance('dawnlet', { id: 'dawn2' });
  const foe = createOracleInstance('boulderbit', { id: 'foe3' });
  const boosted = damageCalc(dawn, foe, getMovesForSpecies('dawnlet')[0], FIXED_RNG, { powerfulActive: true });
  const plain = damageCalc(dawn, foe, getMovesForSpecies('dawnlet')[0], FIXED_RNG, { powerfulActive: false });
  check('boosted hit deals more than unboosted', boosted.damage > plain.damage, `boosted=${boosted.damage} plain=${plain.damage}`);
}

console.log('== Engine: EXP / level-up math ==');
{
  const o = createOracleInstance('bloopfin', { id: 'lvl1' });
  const before = { ...o.stats };
  const res = applyExp(o, 9); // exactly level 2 (medium-slow)
  check('9 EXP -> level 2', o.level === 2 && res.levelsGained === 1);
  check('level-up: +3 Max HP', o.maxHp === before.end * 3 + 20 + 3);
  check('level-up: +1 to both growth stats', o.stats.spAtk === before.spAtk + 1 && o.stats.spDef === before.spDef + 1);
  check('level-up: SP refills', o.sp === o.maxSp);
  check('level-up unlocks move at 5', (() => {
    const o2 = createOracleInstance('bloopfin', { id: 'lvl5' });
    applyExp(o2, expForLevel(5) - o2.exp);
    return o2.level === 5 && o2.knownMoves.length === 4;
  })());
  check('level cap 100 (decided v9)', (() => {
    const o3 = createOracleInstance('bloopfin', { id: 'lvlcap' });
    applyExp(o3, 10_000_000);
    return o3.level === LEVEL_CAP;
  })());
}

console.log('== Ranch ==');
check('CHR +1/hour within budget', eq(chrGain(3, { dailyBudgetUsed: 0, ranchChrGained: 0 }), { chrGained: 3, budgetUsed: 3, hoursCounted: 3 }));
check('shared 5h budget caps gain', eq(chrGain(3, { dailyBudgetUsed: 3, ranchChrGained: 0 }), { chrGained: 2, budgetUsed: 5, hoursCounted: 2 }));
check('no CHR past budget', chrGain(2, { dailyBudgetUsed: 5, ranchChrGained: 0 }).chrGained === 0);
check('+10 total CHR cap per Oracle', chrGain(5, { dailyBudgetUsed: 0, ranchChrGained: 10 }).chrGained === 0);
check('partial hours do not count', chrGain(1.9, { dailyBudgetUsed: 0, ranchChrGained: 0 }).chrGained === 1);
check('familiarity base 25/hour', familiarityGain(1, 10, false) === 25);
check('familiarity +5% per CHR above 10', familiarityGain(1, 12, false) === 27.5);
check('shiny learns 25% faster', familiarityGain(1, 10, true) === 31.25);
check('vibe: shared interest', vibeCheck(
  { interests: ['digging', 'stone-stacking'], attitude: 'Bold' },
  { interests: ['digging', 'mud-baths'], attitude: 'Shy' },
).vibing === true);
check('vibe: compatible attitudes (Calm settles Wild)', vibeCheck(
  { interests: ['digging'], attitude: 'Calm' },
  { interests: ['shadow-tag'], attitude: 'Wild' },
).reason === 'compatible-attitudes');
check('no vibe: nothing shared', vibeCheck(
  { interests: ['digging'], attitude: 'Bold' },
  { interests: ['shadow-tag'], attitude: 'Shy' },
).vibing === false);
check('vibe EXP: base 2, vibing 4/hour', ranchExpPerHour(false) === 2 && ranchExpPerHour(true) === 4);

console.log('== Ranch: birth-sign compatibility matrix (v8 §9) ==');
check('same sign is always kindred', compatibilityTier('Terra', 'Terra') === 'kindred' && compatibilityTier('Nox', 'Nox') === 'kindred');
check('matrix: Terra-Vulcan kindred (earth + forge)', compatibilityTier('Terra', 'Vulcan') === 'kindred');
check('matrix: Neptune-Vulcan clash (water vs fire)', compatibilityTier('Neptune', 'Vulcan') === 'clash');
check('matrix: Aether-Nox clash (light vs dark mirror feud)', compatibilityTier('Aether', 'Nox') === 'clash');
check('matrix: Trivia-Apollo kindred (sun + moon, two halves of the sky)', compatibilityTier('Trivia', 'Apollo') === 'kindred' && compatibilityTier('Apollo', 'Trivia') === 'kindred');
check('matrix: Terra-Nox neutral', compatibilityTier('Terra', 'Nox') === 'neutral');
check('matrix: Minerva-Aether kindred (light + mind = clarity)', compatibilityTier('Minerva', 'Aether') === 'kindred');
check('matrix: Bellona-Neptune clash (steel rusts)', compatibilityTier('Bellona', 'Neptune') === 'clash');
check('matrix: Jupitar-Apollo kindred (storm + sun = open sky)', compatibilityTier('Jupitar', 'Apollo') === 'kindred');
check('matrix: unknown signs read neutral', compatibilityTier('Terra', 'Bogus') === 'neutral' && compatibilityTier(null, 'Terra') === 'neutral');
check('matrix is symmetric', ['Terra', 'Neptune', 'Jupitar', 'Trivia', 'Vulcan', 'Aether', 'Apollo', 'Minerva', 'Bellona', 'Nox'].every((a) => ['Terra', 'Neptune', 'Jupitar', 'Trivia', 'Vulcan', 'Aether', 'Apollo', 'Minerva', 'Bellona', 'Nox'].every((b) => compatibilityTier(a, b) === compatibilityTier(b, a))));
check('liftTier steps one tier, max kindred', liftTier('clash') === 'neutral' && liftTier('neutral') === 'good' && liftTier('good') === 'kindred' && liftTier('kindred') === 'kindred');
check('tier effects: kindred 6 EXP/h, 20% pickup, 45 min/CHR', tierEffects('kindred').expPerHour === 6 && tierEffects('kindred').skillPickupChance === 0.2 && tierEffects('kindred').chrMinutesPerPoint === 45);
check('tier effects: good 4 EXP/h, 10% pickup, 60 min/CHR', tierEffects('good').expPerHour === 4 && tierEffects('good').skillPickupChance === 0.1 && tierEffects('good').chrMinutesPerPoint === 60);
check('tier effects: neutral 2 EXP/h, no pickup, 60 min/CHR', tierEffects('neutral').expPerHour === 2 && tierEffects('neutral').skillPickupChance === 0 && tierEffects('neutral').chrMinutesPerPoint === 60);
check('tier effects: clash 2 EXP/h, no pickup, 120 min/CHR, Familiarity x1.1', tierEffects('clash').expPerHour === 2 && tierEffects('clash').skillPickupChance === 0 && tierEffects('clash').chrMinutesPerPoint === 120 && tierEffects('clash').familiarityMultiplier === 1.1);
{
  // Matrix drives the vibe; interests/attitudes only lift one tier.
  const terraKindred = vibeCheck(
    { type: 'Terra', interests: ['digging'], attitude: 'Bold' },
    { type: 'Vulcan', interests: ['ember-tending'], attitude: 'Grumpy' },
  );
  check('kindred base tier vibes with no lift', terraKindred.tier === 'kindred' && terraKindred.baseTier === 'kindred' && terraKindred.lifted === false && terraKindred.vibing === true);
  const clash = vibeCheck(
    { type: 'Neptune', interests: ['tide-singing'], attitude: 'Sweet' },
    { type: 'Vulcan', interests: ['ember-tending'], attitude: 'Grumpy' },
  );
  check('clash base tier does not vibe', clash.tier === 'clash' && clash.baseTier === 'clash' && clash.vibing === false);
  const softened = vibeCheck(
    { type: 'Neptune', interests: ['ember-tending'], attitude: 'Sweet' },
    { type: 'Vulcan', interests: ['ember-tending'], attitude: 'Grumpy' },
  );
  check('clash + shared interest softens to Neutral (still no vibe)', softened.tier === 'neutral' && softened.lifted === true && softened.reason === 'shared-interest' && softened.vibing === false);
  const neutralLift = vibeCheck(
    { type: 'Terra', interests: ['digging'], attitude: 'Calm' },
    { type: 'Nox', interests: ['shadow-tag'], attitude: 'Wild' },
  );
  check('neutral + compatible attitudes lifts to Good (vibes)', neutralLift.tier === 'good' && neutralLift.baseTier === 'neutral' && neutralLift.reason === 'compatible-attitudes' && neutralLift.vibing === true);
  const goodLift = vibeCheck(
    { type: 'Terra', interests: ['moon-gazing'], attitude: 'Bold' },
    { type: 'Trivia', interests: ['moon-gazing'], attitude: 'Shy' },
  );
  check('good + shared interest lifts to Kindred', goodLift.tier === 'kindred' && goodLift.baseTier === 'good' && goodLift.lifted === true);
}
check('CHR rate: kindred +1 per 45 min (2h = 2 CHR)', chrGain(2, { tier: 'kindred' }).chrGained === 2);
check('CHR rate: kindred 1h = 1 CHR', chrGain(1, { tier: 'kindred' }).chrGained === 1);
check('CHR rate: clash +1 per 2h (2h = 1, 3h = 1, 4h = 2)', chrGain(2, { tier: 'clash' }).chrGained === 1 && chrGain(3, { tier: 'clash' }).chrGained === 1 && chrGain(4, { tier: 'clash' }).chrGained === 2);
check('CHR rate: good/neutral +1 per hour (unchanged)', chrGain(2, { tier: 'good' }).chrGained === 2 && chrGain(2, { tier: 'neutral' }).chrGained === 2);
check('CHR rate: budget still counts hours, not points (kindred, 4h used)', chrGain(5, { dailyBudgetUsed: 4, tier: 'kindred' }).chrGained === 1 && chrGain(5, { dailyBudgetUsed: 4, tier: 'kindred' }).hoursCounted === 1);
check('familiarity: clash pair learns +10% (25 -> 27.5)', familiarityGain(1, 10, false, 'clash') === 27.5);
check('familiarity: kindred pair learns at the base rate', familiarityGain(1, 10, false, 'kindred') === 25);
check('EXP trickle by tier: kindred 6, good 4, neutral 2, clash 2', ranchExpPerHour('kindred') === 6 && ranchExpPerHour('good') === 4 && ranchExpPerHour('neutral') === 2 && ranchExpPerHour('clash') === 2);
check('skill pickup: no pickup when not vibing, even on a 0.00 roll', rollVibeSkillPickup(() => 0.0, 'clash') === false && rollVibeSkillPickup(() => 0.0, 'neutral') === false);
check('skill pickup ~20% at Kindred (seeded)', (() => {
  const rng = mulberry32(11);
  let hits = 0;
  for (let i = 0; i < 1000; i++) if (rollVibeSkillPickup(rng, 'kindred')) hits += 1;
  console.log(`    (kindred pickup hits in 1000 seeded rolls: ${hits})`);
  return hits >= 140 && hits <= 270;
})());
check('vibe skill pickup ~10% (seeded)', (() => {
  const rng = mulberry32(7);
  let hits = 0;
  for (let i = 0; i < 1000; i++) if (rollVibeSkillPickup(rng)) hits += 1;
  console.log(`    (vibe pickup hits in 1000 seeded rolls: ${hits})`);
  return hits >= 60 && hits <= 150;
})());
check('learned skills cap 2, 3rd replaces oldest', eq(learnSkill(['A', 'B'], 'C'), ['B', 'C']));
check('timer format 2h 15m', formatElapsed(2 * 3600000 + 15 * 60000) === '2h 15m');
check('timer format minutes only', formatElapsed(45 * 60000) === '45m');
check('full hours floors', fullHours(3599999) === 0 && fullHours(3600000) === 1);

console.log('== Dex ==');
check('tier seen at 0 battles', unlockTier(0, false).tier === 'seen');
check('tier skillset at 5', unlockTier(5, false).tier === 'skillset');
check('tier specialties at 10', unlockTier(10, false).tier === 'specialties');
check('tier full at 15', unlockTier(15, false).tier === 'full');
check('owned -> everything immediately', unlockTier(0, true).tier === 'owned' && unlockTier(0, true).reveals.includes('weakness'));
check('15 battles reveals weakness', unlockTier(15, false).reveals.includes('weakness'));
check('owned symbol filled when owned', ownedSymbol(true, false) === 'filled');
check('owned symbol filled when previously owned', ownedSymbol(false, true) === 'filled');
check('owned symbol empty when never owned', ownedSymbol(false, false) === 'empty');
{
  let dex = createDex();
  dex = registerSight(dex, 'boulderbit', 'ranch');
  check('ranch sighting registers species', dex.boulderbit && dex.boulderbit.seenVia === 'ranch');
  for (let i = 0; i < 5; i++) dex = recordBattle(dex, 'boulderbit');
  check('battle count tracks', battleCount(dex, 'boulderbit') === 5);
  dex = setOwned(dex, 'boulderbit', true);
  dex = setOwned(dex, 'boulderbit', false);
  check('previously-owned stays true after trade-away', dex.boulderbit.previouslyOwned === true);
}

console.log('== Bag ==');
{
  const bag = createBag();
  check('starting loadout: egg x1, health x4, SP x4', eq(bag.items, [{ id: 'egg', qty: 1 }, { id: 'health-pot', qty: 4 }, { id: 'sp-pot', qty: 4 }]));
  check('starting loadout uses 3/20 slots', slotsUsed(bag) === 3 && slotsFree(bag) === 17);
  let b = bag;
  for (let i = 0; i < 17; i++) {
    const r = addItem(b, `item-${i}`, 1);
    check(`add distinct item ${i + 1}/17 fits`, r.ok);
    b = r.bag;
  }
  check('bag full at 20 slots', slotsUsed(b) === BAG_MAX_SLOTS && slotsFree(b) === 0);
  const over = addItem(b, 'one-too-many', 1);
  check('21st distinct item rejected', over.ok === false && over.reason === 'bag-full');
  const stacked = addItem(b, 'egg', 1);
  check('stacking onto existing stack still works when full', stacked.ok === true);
  const used = useItem(bag, 'health-pot');
  check('health pot use: heal-hp effect, qty drops to 3', used.ok && used.effect.kind === 'heal-hp' && used.effect.amount === 20 && used.bag.items.find((i) => i.id === 'health-pot').qty === 3);
  const candy = useItem(addItem(bag, 'common-candy', 1).bag, 'common-candy');
  check('Common Candy does nothing yet', candy.ok && candy.effect.kind === 'none');
  const missing = removeItem(bag, 'health-pot', 99);
  check('removing more than held fails', missing.ok === false);
}

console.log('== Hatchery ==');
check('hatch needs exactly 10 actions', hatchProgress(9).ready === false && hatchProgress(10).ready === true && ACTIONS_TO_HATCH === 10);
check('hatch progress counts remaining', hatchProgress(7).remaining === 3);
check('rocking speeds up near hatch', rockingSpeed(10) > rockingSpeed(5) && rockingSpeed(5) > rockingSpeed(0));
{
  const egg = createEgg(mulberry32(42));
  check('egg has color/size/shape/look/shell feature', !!(egg.color && egg.size && egg.shape && egg.look && egg.shellFeature));
  const hatched = hatchEgg(egg, mulberry32(99));
  check('hatch yields valid species + attitude + palette', !!getSpecies(hatched.speciesId) && !!hatched.attitude && !!hatched.palette);
  check('hatch type is one of the 10', SPECIES.some((s) => s.type === hatched.type));
}
check('shiny roll is 1/1024 (seeded distribution sanity, decided v9)', (() => {
  const rng = mulberry32(1234);
  let shinies = 0;
  const rolls = 10240; // expect ~10
  for (let i = 0; i < rolls; i++) if (rollShiny(rng)) shinies += 1;
  console.log(`    (shiny rolls in ${rolls} seeded: ${shinies}, expected ~${rolls / SHINY_RATE})`);
  return shinies >= 2 && shinies <= 25;
})());
check('rare types hatch ~2% each (seeded)', (() => {
  const rng = mulberry32(555);
  let apollo = 0, trivia = 0;
  for (let i = 0; i < 5000; i++) {
    const t = rollHatchType(rng);
    if (t === 'Apollo') apollo += 1;
    if (t === 'Trivia') trivia += 1;
  }
  console.log(`    (Apollo ${apollo}/5000, Trivia ${trivia}/5000, expected ~100 each)`);
  return apollo >= 50 && apollo <= 160 && trivia >= 50 && trivia <= 160;
})());

console.log('== State + Options (v7) ==');
{
  const state = createDefaultState();
  check('default state: helper opt-in OFF', state.helperOptIn === false);
  check('default state: tutorial unseen', state.tutorialSeen === false);
  check('default state: 3 egg slots max', MAX_EGG_SLOTS === 3);
  check('default state: party empty, lucre 0, streak 0', state.party.length === 0 && state.lucre === 0 && state.winStreak === 0);
  check('default state: Mall empty, walk-in not yet seen (Phase 4 hook)', state.mall && state.mall.owned.length === 0 && state.mallFirstVisitSeen === false);
  check('default state: Trade & Sell empty (no listings, no swaps)', state.trade && state.trade.listings.length === 0 && state.trade.swaps.length === 0);
  check('default state: options match DEFAULT_OPTIONS', eq(state.options, DEFAULT_OPTIONS));
  check('storage key is rcr-oracles-v1', STORAGE_KEY === 'rcr-oracles-v1');
  check('LocalStorageAdapter has load/save/clear', typeof LocalStorageAdapter.load === 'function' && typeof LocalStorageAdapter.save === 'function' && typeof LocalStorageAdapter.clear === 'function');
  let threw = false;
  try { D1Adapter.load(); } catch (e) { threw = /not connected locally/.test(e.message); }
  check('D1Adapter stub throws "not connected locally"', threw);
}
check('options defaults: music ON, sfx ON, animations FULL', DEFAULT_OPTIONS.music === true && DEFAULT_OPTIONS.sfx === true && DEFAULT_OPTIONS.animations === 'FULL');
check('options defaults: battle + egg/trade notifications ON', DEFAULT_OPTIONS.battleNotifications === true && DEFAULT_OPTIONS.eggTradeNotifications === true);
check('options defaults: companion ON, reduce flashing OFF', DEFAULT_OPTIONS.showCompanion === true && DEFAULT_OPTIONS.reduceFlashing === false);
check('isReducedAnimations true only for REDUCED', isReducedAnimations({ ...DEFAULT_OPTIONS, animations: 'REDUCED' }) === true && isReducedAnimations(DEFAULT_OPTIONS) === false);
check('shouldPlayMusic / shouldPlaySfx follow flags', shouldPlayMusic(DEFAULT_OPTIONS) === true && shouldPlaySfx({ ...DEFAULT_OPTIONS, sfx: false }) === false);
check('shouldShowCompanion follows flag', shouldShowCompanion({ ...DEFAULT_OPTIONS, showCompanion: false }) === false);
check('reduceFlashing follows flag', reduceFlashing(DEFAULT_OPTIONS) === false && reduceFlashing({ ...DEFAULT_OPTIONS, reduceFlashing: true }) === true);
check('REDUCED mode: static sprites, no shake, shorter transitions, frozen Mall, still hatch', (() => {
  const d = describeAnimationMode({ ...DEFAULT_OPTIONS, animations: 'REDUCED' });
  return d.mode === 'REDUCED' && d.changes.some((c) => /Static sprites/.test(c)) && d.changes.some((c) => /No screen shake/.test(c)) && d.changes.some((c) => /frozen-frame menu/.test(c)) && d.changes.some((c) => /still frame/.test(c));
})());
check('reduce flashing: shiny sparkles become still star badge', (() => {
  const p = shinyPresentation({ ...DEFAULT_OPTIONS, reduceFlashing: true });
  return p.sparkles === false && p.badge === '★';
})());
check('full mode: shiny sparkles on', shinyPresentation(DEFAULT_OPTIONS).sparkles === true);

console.log('== Mall (v8 §12) ==');
check('16 shops: 14 open, 2 locked', MALL_SHOPS.length === 16 && OPEN_SHOPS.length === 14 && LOCKED_SHOPS.length === 2);
check('locked shops are Plate Expectations + Axe Me Anything', LOCKED_SHOPS.map((s) => s.id).sort().join(',') === 'axe-me-anything,plate-expectations');
check('open shops are the 14 open shops', OPEN_SHOPS.every((s) => ['gear-heads', 'charm-offensive', 'frame-of-reference', 'scene-it-all', 'sweet-roll', 'yeast-of-burden', 'daily-grind', 'alchemist', 'trainers-trunk', 'forever-23', 'pac-buns', 'common-thread', 'heavy-metal', 'jimbobs'].includes(s.id)));
check('every open shop has real stock (5-6 items)', OPEN_SHOPS.every((s) => itemsForShop(s.id).length >= 5));
check('locked shops have NO stock rows', LOCKED_SHOPS.every((s) => itemsForShop(s.id).length === 0));
check('all Mall items have a shop, slot, rarity, and a PROPOSED price', MALL_ITEMS.every((i) => getShop(i.shopId) && ['outfit', 'accessory', 'treat', 'frame', 'background', 'consumable', 'held', 'trainer-shirt', 'trainer-pants', 'trainer-shoes', 'trainer-hat', 'trainer-undershirt', 'trainer-overshirt', 'trainer-skirt', 'trainer-dress', 'trainer-accessory', 'trainer-backitem', 'trainer-piercing'].includes(i.slot) && i.priceLucre > 0));
check('common items cost a few Lucre (3-14), rare cost weeks of saving (24-45)', MALL_ITEMS.filter((i) => i.rarity === 'common').every((i) => i.priceLucre >= 3 && i.priceLucre <= 14) && MALL_ITEMS.filter((i) => i.rarity === 'rare').every((i) => i.priceLucre >= 24 && i.priceLucre <= 45));
{
  let mall = createMallState();
  let lucre = 10;
  const buy = buyCosmetic(mall, lucre, 'ember-cape');
  check('buy deducts Lucre (10 - 5 = 5)', buy.ok && buy.lucre === 5, JSON.stringify(buy));
  mall = buy.mall; lucre = buy.lucre;
  check('bought item is owned', ownsItem(mall, 'ember-cape'));
  const again = buyCosmetic(mall, lucre, 'ember-cape');
  check('buying twice is refused (already-owned)', again.ok === false && again.reason === 'already-owned');
  const broke = buyCosmetic(mall, 4, 'royal-regalia');
  check('insufficient Lucre blocked plainly', broke.ok === false && broke.reason === 'not-enough-lucre' && broke.lucre === 4);
  const unknown = buyCosmetic(mall, 100, 'no-such-item');
  check('unknown item refused', unknown.ok === false && unknown.reason === 'unknown-item');
  const locked = buyCosmetic(mall, 100, 'plate-armor');
  check('locked-shop item cannot be bought (no such stock)', locked.ok === false);
  check('isShopLocked: armor + weapons locked, clothing open', isShopLocked('plate-expectations') && isShopLocked('axe-me-anything') && !isShopLocked('gear-heads'));
  // Equip: per-Oracle, one outfit at a time; equipping is free.
  const e1 = equipCosmetic(mall, 'ember-cape', 'oracle-1');
  check('equip owned outfit on an Oracle', e1.ok);
  mall = e1.mall;
  check('equipped outfit shows for that Oracle', equippedFor(mall, 'oracle-1').outfit?.id === 'ember-cape');
  check('isEquipped true for the worn item', isEquipped(mall, 'ember-cape', 'oracle-1'));
  check('other Oracle wears nothing yet', equippedFor(mall, 'oracle-2').outfit === null);
  const notOwned = equipCosmetic(mall, 'storm-boots', 'oracle-1');
  check('cannot equip what you do not own', notOwned.ok === false && notOwned.reason === 'not-owned');
  const noOracle = equipCosmetic(mall, 'ember-cape', null);
  check('per-Oracle slot needs an Oracle', noOracle.ok === false && noOracle.reason === 'needs-oracle');
  // Buy + equip a second outfit: it replaces the first (one at a time).
  const b2 = buyCosmetic(mall, 100, 'moss-cloak');
  mall = b2.mall;
  const e2 = equipCosmetic(mall, 'moss-cloak', 'oracle-1');
  mall = e2.mall;
  check('second outfit replaces the first (one outfit at a time)', equippedFor(mall, 'oracle-1').outfit?.id === 'moss-cloak' && isEquipped(mall, 'ember-cape', 'oracle-1') === false);
  check('replaced outfit is still owned, never lost', ownsItem(mall, 'ember-cape'));
  // Account-wide frame: no Oracle needed, one frame for every picture.
  const bf = buyCosmetic(mall, 100, 'neon-frame');
  mall = bf.mall;
  const ef = equipCosmetic(mall, 'neon-frame');
  mall = ef.mall;
  check('frame equips account-wide (no Oracle needed)', ef.ok && equippedFor(mall, 'oracle-1').frame?.id === 'neon-frame' && equippedFor(mall, 'oracle-2').frame?.id === 'neon-frame');
  // Unequip keeps ownership, never refunds.
  const u = unequipCosmetic(mall, 'outfit', 'oracle-1');
  mall = u.mall;
  check('unequip clears the slot but keeps ownership', equippedFor(mall, 'oracle-1').outfit === null && ownsItem(mall, 'moss-cloak'));
  const uf = unequipCosmetic(mall, 'frame');
  check('unequip frame account-wide', unequipCosmetic(uf.mall, 'frame').mall.frame === null);
}

console.log('== Trade & Sell (v8 §12) ==');
check('platform fee is 6%', PLATFORM_FEE_RATE === 0.06);
check('fee: $20 sale -> $1.20 fee, seller receives $18.80', feeFor(20) === 1.2 && sellerReceives(20) === 18.8);
check('fee: $10 sale -> $0.60 fee, seller receives $9.40', feeFor(10) === 0.6 && sellerReceives(10) === 9.4);
check('fee: Lucre sale takes ZERO fee (Chris, Dec 5 — Lucre is play money, not real money)', feeFor(50, 'Lucre') === 0 && sellerReceives(50, 'Lucre') === 50);
check('fee: PayPal/Cash App keep the 6% fee, Lucre does not', feeFor(20, 'Cash App') === 1.2 && feeFor(20, 'Lucre') === 0);
check('sale currencies are PayPal + Cash App + Lucre', SALE_CURRENCIES.join(',') === 'PayPal,Cash App,Lucre');
check('sample traders are labelled samples (4 of them)', SAMPLE_TRADERS.length === 4 && SAMPLE_TRADERS.every((t) => t.name && t.oracle?.speciesId));
{
  let listings = [];
  const bad = createListing(listings, { oracleId: 'o1', price: 0, currency: 'PayPal' });
  check('listing with $0 price refused', bad.ok === false && bad.reason === 'bad-price');
  const badCur = createListing(listings, { oracleId: 'o1', price: 20, currency: 'Bitcoin' });
  check('listing in an unknown currency refused', badCur.ok === false && badCur.reason === 'bad-currency');
  const lucre = createListing(listings, { oracleId: 'o1', price: 50, currency: 'Lucre' });
  check('Lucre listing created with ZERO fee, seller keeps the full price', lucre.ok && lucre.listing.fee === 0 && lucre.listing.sellerReceives === 50 && lucre.listing.price === 50 && lucre.listing.status === 'active');
  const lucreFrac = createListing(listings, { oracleId: 'o1', price: 50.5, currency: 'Lucre' });
  check('fractional Lucre price refused (Lucre is whole numbers)', lucreFrac.ok === false && lucreFrac.reason === 'bad-price');
  const lucreSold = markListingSold(lucre.listings, lucre.listing.id);
  check('Lucre sale settles the full amount to the seller (fee 0)', lucreSold.ok && lucreSold.listing.fee === 0 && lucreSold.listing.sellerReceives === 50 && lucreSold.listing.status === 'sold');
  const made = createListing(listings, { oracleId: 'o1', price: 20, currency: 'PayPal' });
  check('listing created with fee shown', made.ok && made.listing.fee === 1.2 && made.listing.sellerReceives === 18.8 && made.listing.status === 'active');
  listings = made.listings;
  const cancelled = cancelListing(listings, made.listing.id);
  check('cancel/delist works, Oracle stays listed nowhere', cancelled.ok && cancelled.listings[0].status === 'cancelled');
  const made2 = createListing(cancelled.listings, { oracleId: 'o2', price: 15.5, currency: 'Cash App' });
  listings = made2.listings;
  const sold = markListingSold(listings, made2.listing.id);
  check('mark sold works and returns the Oracle id for removal', sold.ok && sold.listing.oracleId === 'o2' && sold.listing.status === 'sold');
  const soldAgain = markListingSold(sold.listings, made2.listing.id);
  check('cannot sell an already-sold listing', soldAgain.ok === false);
  // Swap guards.
  check('swap guard: same Oracle on both sides refused', validateSwap('o1', 'o1').ok === false && validateSwap('o1', 'o1').reason === 'same-oracle-both-sides');
  check('swap guard: Oracle at the Ranch refused', validateSwap('o1', 'o2', { ranchOracleIds: ['o1'] }).reason === 'at-ranch');
  check('swap guard: Oracle in an active battle refused', validateSwap('o1', 'o2', { battleOracleIds: ['o1'] }).reason === 'in-battle');
  check('swap guard: clean swap passes', validateSwap('o1', 'o2').ok === true);
  let swaps = [];
  const offered = createSwapOffer(swaps, { myOracleId: 'o1', counterpartyName: 'Pip', counterpartyOracleId: sampleCounterpartyId('Pip'), counterpartySpeciesId: 'bloopfin' });
  check('swap offer created (pending, no fee)', offered.ok && offered.offer.status === 'pending');
  swaps = offered.swaps;
  const guarded = createSwapOffer(swaps, { myOracleId: 'o1', counterpartyName: 'Pip', counterpartyOracleId: sampleCounterpartyId('Pip'), counterpartySpeciesId: 'bloopfin' }, { ranchOracleIds: ['o1'] });
  check('swap offer refused for a Ranch Oracle', guarded.ok === false && guarded.reason === 'at-ranch');
  const accepted = acceptSwapOffer(swaps, offered.offer.id);
  check('accept swaps ownership, no fee', accepted.ok && accepted.offer.status === 'accepted');
  const declined = declineSwapOffer(accepted.swaps, offered.offer.id);
  check('cannot decline an already-accepted offer', declined.ok === false);
  const offered2 = createSwapOffer(accepted.swaps, { myOracleId: 'o2', counterpartyName: 'Juno', counterpartyOracleId: sampleCounterpartyId('Juno'), counterpartySpeciesId: 'lumenpup' });
  swaps = offered2.swaps;
  const cancelledSwap = cancelSwapOffer(swaps, offered2.offer.id);
  check('cancel swap closes cleanly', cancelledSwap.ok && cancelledSwap.swaps.find((s) => s.id === offered2.offer.id).status === 'cancelled');
  const offered3 = createSwapOffer(cancelledSwap.swaps, { myOracleId: 'o3', counterpartyName: 'Sable', counterpartyOracleId: sampleCounterpartyId('Sable'), counterpartySpeciesId: 'murmlet' });
  const declined3 = declineSwapOffer(offered3.swaps, offered3.offer.id);
  check('decline swap closes cleanly', declined3.ok && declined3.swaps.find((s) => s.id === offered3.offer.id).status === 'declined');
}

console.log('== Engine: loser EXP is 3x FOE level (doc §5 regression) ==');
{
  const loser = createOracleInstance('murmlet', { id: 'm-low' }); // level 1
  const winner = createOracleInstance('ironkit', { id: 'i-high', level: 20 });
  let state = createBattle([loser], [winner], '1v1');
  let rounds = 0;
  while (state.status === 'active' && rounds < 60) {
    const aMove = state.sides[0].active.length ? state.sides[0].party[state.sides[0].active[0]].equippedMoves[0] : null;
    const bMove = state.sides[1].active.length ? state.sides[1].party[state.sides[1].active[0]].equippedMoves[0] : null;
    state = takeTurn(state, [[{ slot: 0, moveId: aMove }], [{ slot: 0, moveId: bMove }]], FIXED_RNG);
    rounds += 1;
  }
  check('L20 Ironkit beats L1 Murmlet', state.winner === 1, `winner=${state.winner}`);
  check('loser consolation scales with FOE level/species, not own level', state.log.some((e) => e.type === 'exp' && e.side === 0 && e.amount === Math.floor(expYieldFor({ speciesId: 'ironkit', level: 20 }, 1) * 0.3)), JSON.stringify(state.log.filter((e) => e.type === 'exp')));
}

console.log('== Engine: direct creation above level 1 unlocks moves (regression) ==');
{
  const b5 = createOracleInstance('boulderbit', { level: 5 });
  check('L5 Boulderbit knows Rock Slide (level-5 move)', b5.knownMoves.includes('terra-rock-slide'), b5.knownMoves.join(','));
  check('L5 Boulderbit has 4 equipped moves', b5.equippedMoves.length === 4);
  const b15 = createOracleInstance('boulderbit', { level: 15 });
  check('L15 Boulderbit knows all 6 moves', b15.knownMoves.length === 6, b15.knownMoves.join(','));
}

console.log('== Intro player: first-hatch cinematic (doc v11 §16) ==');
{
  // Pure decision: first hatch only, once ever, never under reduced motion.
  check('intro plays on first hatch, unseen, full motion',
    shouldPlayIntro({ introSeen: false, isFirstHatch: true, reducedMotion: false }) === true);
  check('intro never replays once seen',
    shouldPlayIntro({ introSeen: true, isFirstHatch: true, reducedMotion: false }) === false);
  check('intro never plays on later hatches',
    shouldPlayIntro({ introSeen: false, isFirstHatch: false, reducedMotion: false }) === false);
  check('intro skipped under reduced motion',
    shouldPlayIntro({ introSeen: false, isFirstHatch: true, reducedMotion: true }) === false);
  // Reduced-motion resolution: Options REDUCED wins; OS setting wins; neither = full.
  check('reducedMotionActive: Options REDUCED',
    reducedMotionActive({ ...DEFAULT_OPTIONS, animations: 'REDUCED' }, () => ({ matches: false })) === true);
  check('reducedMotionActive: OS prefers-reduced-motion',
    reducedMotionActive({ ...DEFAULT_OPTIONS }, () => ({ matches: true })) === true);
  check('reducedMotionActive: full motion when neither set',
    reducedMotionActive({ ...DEFAULT_OPTIONS }, () => ({ matches: false })) === false);
  // Seen flag round-trips through a fake store (localStorage shape, no DOM).
  const fakeStore = { _v: {}, getItem(k) { return this._v[k] ?? null; }, setItem(k, v) { this._v[k] = v; }, removeItem(k) { delete this._v[k]; } };
  check('intro unseen by default', hasSeenIntro(fakeStore) === false);
  check('markIntroSeen persists the flag', markIntroSeen(fakeStore) === true && hasSeenIntro(fakeStore) === true);
  check('clearIntroSeen resets for tests', clearIntroSeen(fakeStore) === true && hasSeenIntro(fakeStore) === false);
  check('intro flag key is versioned', INTRO_SEEN_KEY === 'rcr-oracles-intro-seen-v1');
  check('intro video default URL is the v3 file', INTRO_VIDEO_DEFAULT_URL.includes('oracle-net-intro-v3.mp4'));
}

// --- Pod upgrades + Minerva gym (Dec 7, 2026) ---
{
  const st = { oracles: [], party: [], lucre: 0, storagePod: createStoragePod() };
  check('pod starts at 3', podCapacity(st) === 3 && POD_START_CAPACITY === 3);
  check('first pod upgrade is free', nextPodUpgrade(st).free === true && nextPodUpgrade(st).cost === 0);
  const free = upgradePod(st);
  check('free upgrade claims +3 room', free.ok && podCapacity(st) === 3 + POD_UPGRADE_INCREMENT && st.lucre === 0);
  check('second upgrade costs 50 Lucre', nextPodUpgrade(st).cost === 50 && POD_UPGRADE_COST === 50);
  check('paid upgrade refused without Lucre', upgradePod(st).ok === false && podCapacity(st) === 6);
  st.lucre = 120;
  const paid = upgradePod(st);
  check('paid upgrade spends 50 Lucre', paid.ok && st.lucre === 70 && podCapacity(st) === 9);
  // Grandfather: legacy save, capacity 12, 5 stored -> capacity 5, none lost.
  const legacy = { oracles: [1,2,3,4,5].map((i) => ({ id: 'o' + i })), party: [], lucre: 0, storagePod: { capacity: 12 } };
  normalizePod(legacy);
  check('legacy pod grandfathers stored Aeons', podUsed(legacy) === 5 && podCapacity(legacy) === 5 && legacy.oracles.length === 5);
  check('legacy pod still has free upgrade', nextPodUpgrade(legacy).free === true);
  const legacyEmpty = { oracles: [], party: [], lucre: 0, storagePod: { capacity: 12 } };
  normalizePod(legacyEmpty);
  check('empty legacy pod resets to start 3', podCapacity(legacyEmpty) === 3);
  const full = { oracles: [1,2,3].map((i) => ({ id: 'f' + i })), party: [], storagePod: createStoragePod() };
  check('full pod refuses capture, disc kept', podHasRoom(full) === false
    && attemptCapture(full, 5, 5, () => 0).reason === 'pod-full'
    && attemptCapture(full, 5, 5, () => 0).discSpent === false);
}
{
  // Buildings + clue chain + NPCs
  check('diner door enters diner', stepExplore({ map: 'town', x: 19, y: 5, dir: 'up' }, 'up').target.map === 'diner');
  check('library door enters library', stepExplore({ map: 'town', x: 21, y: 15, dir: 'up' }, 'up').target.map === 'library');
  check('podhouse door enters cottage', stepExplore({ map: 'town', x: 9, y: 8, dir: 'up' }, 'up').target.map === 'podhouse');
  check('library storage door leads to gym', DOOR_TARGETS['library:4'].map === 'gym');
  check('every interior has an exit target', ['diner:E','library:E','podhouse:E','gym:E'].every((k) => !!DOOR_TARGETS[k]));
  check('wandering NPCs patrol town', NPCS.filter((n) => n.patrol).length >= 4);
  check('patrol waypoints are walkable, no doors/grass', NPCS.filter((n) => n.patrol)
    .every((n) => n.patrol.every(([x, y]) => isWalkable('town', x, y) && !'1234DMN'.includes(MAPS.town.rows[y][x]) && MAPS.town.rows[y][x] !== 'G')));
  check('clue chain mentions library across NPCs', ['cook-mara','mall-greeter','plaza-pip']
    .every((id) => NPCS.find((n) => n.id === id).lines.join(' ').toLowerCase().includes('library')));
  check('pod keeper + Minerva have actions', NPCS.find((n) => n.id === 'pod-keeper').action === 'pod'
    && NPCS.find((n) => n.id === 'minerva').action === 'gym');
  check('NPCs stand on walkable tiles', NPCS.every((n) => isWalkable(n.map, n.x, n.y)));
}
{
  // Minerva team + combo AI + sleep status
  const team = buildMinervaTeam();
  check('Minerva team is Nox Lv9 + Lv11', team.length === 2 && team.every((o) => o.type === 'Nox')
    && team[0].level === 9 && team[1].level === 11 && MINERVA_TEAM.length === 2);
  check('ace carries sleep move', team[1].equippedMoves.includes('nox-night-nip')
    && getMoveById('nox-night-nip').effect === 'sleep');
  const player = createOracleInstance('lumenpup', { level: 10 });
  check('combo AI sleeps first', chooseGymMove(team[1], player, () => 0) === 'nox-night-nip');
  const sleeper = { ...player, status: 'asleep' };
  check('combo AI hits the sleeper hard', getMoveById(chooseGymMove(team[1], sleeper, () => 0)).power >= 55);
  check('gym rewards proposed 30/10 (Chris tap pending)', GYM_REWARDS.firstClearLucre === 30 && GYM_REWARDS.rematchLucre === 10 && GYM_REWARDS.badge === 'pin1');
  // Sleep in engine: asleep Aeon loses turns, wakes by turn 3 at latest.
  let battle = createBattle([createOracleInstance('lumenpup', { level: 10 })],
    [createOracleInstance('murmlet', { level: 11 })], '1v1');
  battle.sides[1].party[0].equippedMoves = ['nox-night-nip', 'nox-dark-swirl', 'nox-shadow-claw', 'nox-whisper'];
  // Force sleep: Minerva acts, player passes; rng 0 = hit + no wake... wake roll uses rng too.
  battle = takeTurn(battle, [[{ slot: 0, moveId: 'aether-light-tap' }], [{ slot: 0, moveId: 'nox-night-nip' }]], () => 0.01);
  check('sleep inflicted by Night Nip', battle.sides[0].party[0].status === 'asleep'
    || battle.log.some((e) => e.type === 'status-inflicted' && e.status === 'asleep'));
  let woke = false;
  for (let i = 0; i < 4 && battle.status === 'active'; i++) {
    battle = takeTurn(battle, [[{ slot: 0, moveId: 'aether-light-tap' }], [{ slot: 0, moveId: 'nox-dark-swirl' }]], () => 0.99);
    if (battle.log.some((e) => e.type === 'woke-up')) woke = true;
  }
  check('asleep Aeon eventually wakes', woke || battle.sides[0].party[0].status !== 'asleep');
}


// --- Consumables + NPC gifts (Dec 7 2026) ---
{
  check('20 consumables defined', Object.keys(CONSUMABLES).length === 20);
  const o = createOracleInstance('lumenpup', { level: 10 });
  o.hp = 10; o.sp = 0;
  applyConsumableEffect(o, CONSUMABLES['berry-juice'].effect);
  check('berry juice heals 35', o.hp === 45);
  applyConsumableEffect(o, CONSUMABLES['lemonade'].effect);
  check('lemonade restores 15 SP', o.sp === 15);
  applyConsumableEffect(o, CONSUMABLES['atk-tonic'].effect);
  check('atk tonic +1 stage', o.statStages.atk === 1);
  for (let i = 0; i < 5; i++) applyConsumableEffect(o, CONSUMABLES['atk-tonic'].effect);
  check('stat stage clamps at +3', o.statStages.atk === 3);
  o.status = 'asleep';
  applyConsumableEffect(o, CONSUMABLES['antidote'].effect);
  check('antidote does not cure sleep', o.status === 'asleep');
  applyConsumableEffect(o, CONSUMABLES['wake-up-tea'].effect);
  check('wake-up tea cures sleep', o.status === null);
  o.status = 'poisoned';
  applyConsumableEffect(o, CONSUMABLES['full-cure'].effect);
  check('full cure clears any status', o.status === null);
  // Energy Drink: 3 turns of free SP in a real battle
  let b = createBattle([createOracleInstance('lumenpup', { level: 10 })],
    [createOracleInstance('murmlet', { level: 5 })], '1v1');
  const mine = b.sides[0].party[0];
  mine.sp = 0;
  applyConsumableEffect(mine, CONSUMABLES['energy-drink'].effect);
  check('energy drink sets 3 free-SP turns', mine.spFreeTurns === 3);
  check('free-SP makes moves affordable at 0 SP', affordableMoves(mine, { powerfulActive: true }).length > 0);
  const moveId = mine.equippedMoves[0];
  b = takeTurn(b, [[{ slot: 0, moveId }], []], () => 0.5);
  check('free-SP turn spent, SP untouched', b.sides[0].party[0].spFreeTurns === 2 && b.sides[0].party[0].sp === 0);
  const giftNpcs = NPCS.filter((n) => n.gift);
  check('NPC gifts exist and are consumables', giftNpcs.length >= 6 && giftNpcs.every((n) => CONSUMABLES[n.gift.itemId]));
  const everyBuilding = ['diner','library','podhouse','gym'].every((m) => NPCS.some((n) => n.map === m));
  check('every interior has NPCs', everyBuilding);
}


// --- Breachlings story intro (Dec 7, 2026) ---
{
  check('intro sequence order', eq(INTRO_SEQUENCE.map((x) => x.id),
    ['living-room', 'news', 'interview', 'reaction', 'run-out']));
  const introText = INTRO_SEQUENCE.flatMap((x) => x.lines).join(' ');
  check('intro names the Breachlings + firewall breach',
    introText.includes('Breachlings') && introText.includes('squeezed through our firewall'));
  check('intro scientist warns do not approach + repair underway',
    introText.includes('do not approach') && introText.includes('on the fritz')
    && introText.includes('working fast to repair it'));
  check('intro premise: study them, send them back home',
    introText.includes('study the Breachlings') && introText.includes('send them back home'));
  const neighbor = NPCS.find((n) => n.id === 'neighbor-rowan');
  check('neighbor waits outside player house', neighbor && neighbor.map === 'town'
    && neighbor.x === 6 && neighbor.y === 6 && Array.isArray(neighbor.patrol));
  const neighborText = NEIGHBOR_INTRO_LINES.join(' ');
  check('neighbor explains core mechanics',
    ['D-pad', 'A talks', 'Hold B to run', 'Tall grass', 'capture disc', 'storage pod', 'Mall', 'gym leader']
      .every((k) => neighborText.includes(k)));
  check('research door enters Research Center',
    stepExplore({ map: 'town', x: 4, y: 22, dir: 'up' }, 'up').target.map === 'research');
  check('research exit returns to town', DOOR_TARGETS['research:E'].map === 'town');
  check('research center staffed (professor, scientist, assistant)',
    ['professor', 'scientist-sable', 'research-assistant']
      .every((id) => NPCS.some((n) => n.id === id && n.map === 'research')));
  check('professor action wired', NPCS.find((n) => n.id === 'professor').action === 'professor');
  const profText = PROFESSOR_LINES.join(' ');
  check('professor teaches mechanics + send-them-home lore',
    profText.includes('moves cost SP') && profText.includes('super-effective')
    && profText.includes('send them home'));
  check('evolution teased, locked for later',
    profText.includes('Evolution?') && profText.includes('Come back when yours is')
    && PROFESSOR_REPEAT_LINES.join(' ').includes('Evolution'));
  check('professor placeholder name flagged in code', PROFESSOR_NAME === 'Dr. Birch');
  const fresh = createDefaultState();
  check('default state story flags', eq(fresh.story,
    { introSeen: false, neighborMet: false, professorMet: false, tourDone: false, malawarSeen: false, malawarResolved: false, researchTier: 0, labHintHeard: false, labFound: false, labIntroSeen: false }));
  const legacy = loadOrCreate({ load: () => ({ oracles: [] }), save: () => {} });
  check('legacy save gains story flags, nothing lost',
    legacy.story.introSeen === false && Array.isArray(legacy.oracles));
}

// --- Addendum 9: Willa tour, early scaling, Malawar, research (Dec 7) ---
{
  check('neighbor is female greeter Willa', NEIGHBOR_NAME === 'Willa'
    && NPCS.find((n) => n.id === 'neighbor-rowan').name === 'Willa');
  check('tour stops house->diner->mall->forgot->grass', eq(TOUR_STOPS.map((t) => t.id),
    ['house', 'diner', 'mall', 'forgot', 'grass']));
  check('tour stops walkable', TOUR_STOPS.every((t) => isWalkable('town', t.x, t.y) && isWalkable('town', t.nx, t.ny)));
  check('tour grass stop warns about Malawar popup',
    TOUR_STOPS.at(-1).lines.join(' ').includes('click me'));
  // early scaling: level 1-3, early pool only
  let earlyOk = true;
  for (let i = 0; i < 200; i++) {
    const w = pickWild(1, Math.random, { wins: 0, badges: 0 });
    if (w.level < 1 || w.level > 3 || !EARLY_SPECIES.includes(w.speciesId)) earlyOk = false;
    if ((w.speciesId === 'sproutle' || w.speciesId === 'driplet') && w.level > 2) earlyOk = false;
  }
  check('early wilds level 1-3 from early pool, new species 1-2', earlyOk);
  const late = pickWild(10, () => 0.99, { wins: 30, badges: 1 });
  check('wilds scale up with wins/badges', late.level >= 10);
  check('preview species not in wild pools', PREVIEW_SPECIES.every((id) => getSpecies(id).rarity === 'preview'));
  // install math
  check('install +25/turn, caps 100', nextInstall(0,false)===25 && nextInstall(75,false)===100 && nextInstall(100,false)===100);
  check('install interrupt resets', nextInstall(75,true)===0);
  check('malawar level 2 early, scales cap 5', malawarLevel({})===2 && malawarLevel({badges:1})===3 && malawarLevel({badges:9})===5);
  const mal = createOracleInstance('malawar', { level: 3 });
  check('malawar weakTo electric+water', eq(mal.weakTo, ['Jupitar','Neptune']));
  const sparkit = createOracleInstance('sparkit', { level: 3 });
  const zap = getMoveById('jupitar-static-zap');
  check('electric move super-effective vs malawar', damageCalc(sparkit, mal, zap, () => 0.99).typeMult === 1.5);
  const bloop = createOracleInstance('bloopfin', { level: 3 });
  check('water move super-effective vs malawar',
    damageCalc(bloop, mal, getMoveById('neptune-bubble-pop'), () => 0.99).typeMult === 1.5);
  check('neutral move not boosted vs malawar',
    damageCalc(sparkit, mal, getMoveById('nudge'), () => 0.99).typeMult === 1);
  // corruption mind damage + packet lag in a real battle
  const lead = createOracleInstance('boulderbit', { level: 5 });
  let b = createBattle([lead], [createOracleInstance('malawar', { level: 3 })], '1v1');
  b.sides[1].party[0].equippedMoves = ['malawar-corruption'];
  b = takeTurn(b, [[{ slot: 0, moveId: 'terra-pebble-toss' }], [{ slot: 0, moveId: 'malawar-corruption' }]], () => 0.5);
  check('corruption deals mind damage', b.log.some((e) => e.type === 'corruption' && e.damage >= 1));
  let b2 = createBattle([createOracleInstance('boulderbit', { level: 5 })],
    [createOracleInstance('malawar', { level: 3 })], '1v1');
  b2.sides[1].party[0].equippedMoves = ['malawar-packet-lag'];
  b2.sides[1].party[0].stats.spd = 99; // malawar acts first
  b2 = takeTurn(b2, [[{ slot: 0, moveId: 'terra-pebble-toss' }], [{ slot: 0, moveId: 'malawar-packet-lag' }]], () => 0.5);
  check('packet lag inflicts lagging + spd drop',
    b2.sides[0].party[0].status === 'lagging' && b2.sides[0].party[0].statStages.spd === -1);
  // research tiers
  check('research tiers by seen count', researchTierFor(0)===0 && researchTierFor(3)===1
    && researchTierFor(6)===2 && researchTierFor(99)===RESEARCH_TIERS.length);
  check('new species have glyphs', ['sproutle','driplet','malawar','voidpup','shardfox','briarback','dreadwindow']
    .every((id) => !!getSpecies(id).glyph));
  check('second stages evolveFrom set', getSpecies('briarback').evolvesFrom === 'sproutle'
    && getSpecies('dreadwindow').evolvesFrom === 'malawar');
}

console.log('== Battle rules Dec 9 (Chris) ==');
{
  // No-OHKO guarantee: parity + super-effective + crit still cannot one-hit.
  const atk = createOracleInstance('driplet', { level: 10 });
  const def = createOracleInstance('cindercub', { level: 10 });
  const tidal = getMoveById('neptune-tidal-wave');
  let maxSeen = 0;
  for (let i = 0; i < 200; i++) {
    const r = damageCalc(atk, def, tidal, mulberry32(i + 1));
    maxSeen = Math.max(maxSeen, r.damage);
  }
  check('no OHKO at parity even super-effective crit', maxSeen < def.maxHp, `max ${maxSeen}/${def.maxHp}`);
  check('single hit caps at 85% max HP below +10 levels', maxSeen <= Math.floor(def.maxHp * 0.85));
  const bigAtk = createOracleInstance('driplet', { level: 35 });
  const smallDef = createOracleInstance('cindercub', { level: 5 });
  const bigHit = damageCalc(bigAtk, smallDef, tidal, () => 0.99);
  check('OHKO allowed 20+ levels over', bigHit.damage >= smallDef.maxHp, `${bigHit.damage}/${smallDef.maxHp}`);
  // Duo RNG + party-size matching
  check('1 Aeon = always 1v1', rollNpcFormat(1, () => 0) === '1v1' && rollNpcFormat(0, () => 0) === '1v1');
  check('2 Aeons unlocks duo RNG', rollNpcFormat(2, () => 0.1) === '2v2' && rollNpcFormat(2, () => 0.99) === '1v1');
  check('npc team size matches format', npcTeamSize('1v1') === 1 && npcTeamSize('2v2') === 2);
  check('npc level playing field', npcLevelFor(5, 0) === 5 && npcLevelFor(5, 100) === 7);
  const duo = buildNpcTeam(['sparkit', 'bloopfin'], '2v2', 5, 0, () => 0);
  check('duo team built at lead level, ace +1', duo.length === 2 && duo[0].level === 5 && duo[1].level === 6);
  // Rebattle EXP decay
  check('rebattle EXP almost none', expMultiplierForNpc(0) === 1 && expMultiplierForNpc(1) === 0.05);
  // Lucre payouts proposed ranges
  check('lucre wild 1-2 npc 3-5 proposed', lucrePayout('wild', () => 0) === 1 && lucrePayout('wild', () => 0.99) === 2
    && lucrePayout('npc', () => 0) === 3 && lucrePayout('npc', () => 0.99) === 5
    && LUCRE_PAYOUTS_PROPOSED.minervaFirst === 30 && LUCRE_PAYOUTS_PROPOSED.minervaRematch === 10);
  // Floppy discs + lab evolution
  check('floppy drop rare, rareNpc guaranteed', rollFloppyDrop('wild', () => 0.99) === null && !!rollFloppyDrop('rareNpc', () => 0.5));
  const sprout = createOracleInstance('sproutle', { level: 8, nickname: 'Buddy' });
  const bag0 = createBag();
  check('no evolution without disc', evolutionFor(sprout, bag0) === null && !evolveInLab(sprout, bag0).ok);
  const withDisc = addItem(bag0, 'briar-floppy', 1).bag;
  const evo = evolveInLab(sprout, withDisc);
  check('lab evolution consumes disc, keeps identity', evo.ok && evo.oracle.speciesId === 'briarback'
    && evo.oracle.nickname === 'Buddy' && evo.oracle.level === 8 && !evo.bag.items.some((i) => i.id === 'briar-floppy'));
  check('npc challenge data present', NPCS.filter((n) => n.challenge).length === 4
    && NPCS.some((n) => n.challenge?.rareDisc));
  // Medium-slow leveling (Chris, Dec 9): not easy, higher = much harder.
  const b14 = battlesToLevel(1, 4), b410 = battlesToLevel(4, 10);
  const b1020 = battlesToLevel(10, 20), b2030 = battlesToLevel(20, 30);
  console.log(`   battles (wild, parity): 1->4=${b14} 4->10=${b410} 10->20=${b1020} 20->30=${b2030}`);
  check('level 4 lab trigger reachable not trivial', b14 >= 5 && b14 <= 10, `${b14}`);
  check('higher levels much harder', b2030 > b1020 * 1.5 && b1020 > b410 * 2, `${b410}/${b1020}/${b2030}`);
  check('exp to next rises steeply', (expForLevel(31) - expForLevel(30)) > (expForLevel(11) - expForLevel(10)) * 8);
  // Species/level-scaled rewards: stronger + rarer pays more, outleveling pays little.
  check('base yield rare > common, stage2 highest',
    baseExpYield('sproutle') === 64 && baseExpYield('briarback') === 128
    && SPECIES.some((sp) => sp.rarity === 'rare' && baseExpYield(sp.id) === 96));
  check('same species higher level pays more EXP',
    expYieldFor({ speciesId: 'sproutle', level: 20 }, 20) > expYieldFor({ speciesId: 'sproutle', level: 5 }, 5) * 3);
  check('outleveling weak foe pays little',
    expYieldFor({ speciesId: 'sproutle', level: 5 }, 30) < expYieldFor({ speciesId: 'sproutle', level: 30 }, 30) / 5);
  check('trainer bonus 1.5x EXP',
    expYieldFor({ speciesId: 'sproutle', level: 10 }, 10, { trainer: true })
    > expYieldFor({ speciesId: 'sproutle', level: 10 }, 10));
  const lowReward = speciesReward({ speciesId: 'sproutle', level: 2 }, 'wild', () => 0.99);
  const highReward = speciesReward({ speciesId: 'briarback', level: 25 }, 'wild', () => 0.99);
  check('lucre scales level+species, sane economy', lowReward.lucre <= 3 && highReward.lucre >= 6 && highReward.lucre <= 12,
    `${lowReward.lucre} vs ${highReward.lucre}`);
  check('species item drop table', speciesReward({ speciesId: 'sproutle', level: 5 }, 'wild', () => 0).itemId === 'berry-juice'
    && speciesReward({ speciesId: 'sproutle', level: 5 }, 'wild', () => 0.99).itemId === null);
  check('duo team reward sums per foe',
    teamReward([{ speciesId: 'sproutle', level: 10 }, { speciesId: 'sproutle', level: 10 }], 'npc', () => 0).lucre
    > speciesReward({ speciesId: 'sproutle', level: 10 }, 'npc', () => 0).lucre);
  // Secret Lab gate: level 4+ AND NPC hint heard, both required.
  check('lab locked below level 4 even with hint', !labGateState([{ level: 3 }], { labHintHeard: true }).unlocked);
  check('lab locked at level 4 without hint', !labGateState([{ level: 4 }], {}).unlocked);
  check('lab unlocked level 4 + hint', labGateState([{ level: 2 }, { level: LAB_UNLOCK_LEVEL }], { labHintHeard: true }).unlocked);
  check('lab hint lines mention alley', LAB_HINT_LINES.join(' ').includes('alley'));
  check('lab + forest maps exist, doors wired',
    !!MAPS.lab && !!MAPS.forest && DOOR_TARGETS['town:6'].map === 'lab'
    && DOOR_TARGETS['town:7'].map === 'forest' && DOOR_TARGETS['lab:E'].map === 'town');
  // Secret Lab theme: Chris's track base64 asset decodes byte-identical.
  const labBytes = secretLabAudioBytes();
  check('lab theme bytes match meta', labBytes.length === SECRET_LAB_AUDIO_META.bytes);
  check('lab theme sha256 matches original MP3',
    createHash('sha256').update(labBytes).digest('hex') === SECRET_LAB_AUDIO_META.sha256);
  check('lab theme is MP3 frame sync', labBytes[0] === 0xff && (labBytes[1] & 0xe0) === 0xe0 || labBytes[0] === 0x49);
  // One-time Dr. Edbert lab intro (Chris, Dec 9).
  check('lab intro scene order', eq(LAB_INTRO_SEQUENCE.map((x) => x.id),
    ['explosion', 'turn', 'handshake', 'explaining', 'explain']));
  const labIntroText = LAB_INTRO_SEQUENCE.flatMap((x) => x.lines).join(' ');
  check('lab intro Edbert exact intro line', labIntroText.includes(
    "I'm Dr. Edbert, or Edbert E. Lution is my full name not that YOU need it, who sent you by the way?"));
  check('lab intro bond/radiation line (dictation fixed)', labIntroText.includes(
    'magical bond between low dose radiation and the Aeons we have entering our world in droves, let me explain')
    && !labIntroText.includes('radiatino'));
  check('lab intro one-time flag', shouldPlayLabIntro({}) && shouldPlayLabIntro({ labFound: true })
    && !shouldPlayLabIntro({ labIntroSeen: true }));
  check('lab intro voice per scene', eq(LAB_INTRO_SEQUENCE.map((x) => x.voice),
    [null, 'edbert-cough', 'edbert-intro', 'player-mumble', 'edbert-explain']));
  check('lab intro expressions per scene', eq(LAB_INTRO_SEQUENCE.map((x) => x.expression),
    ['shock', 'cough', 'grin', 'listening', 'serious']));
  check('voice clips embedded MP3', ['edbert-cough','edbert-intro','edbert-explain','player-mumble']
    .every((id) => VOICE_CLIPS[id] && VOICE_CLIPS[id].bytes > 10000
      && Buffer.from(VOICE_CLIPS[id].chunks.join(''), 'base64').length === VOICE_CLIPS[id].bytes));
  check('voice profiles kokoro stock voices', VOICE_PROFILES.edbert.voice === 'bm_george'
    && VOICE_PROFILES.edbert.engine === 'kokoro-82m-onnx');
  check('mouth flap from amplitude', mouthOpenFromRms(0) === 0 && mouthOpenFromRms(0.01) === 0
    && mouthOpenFromRms(0.1) > 0.4 && mouthOpenFromRms(1) === 1);
  check('lab NPC is Dr. Edbert', NPCS.find((n) => n.id === 'lab-keeper').name === 'Dr. Edbert');
  check('alley vending + lab shutter on town map',
    MAPS.town.rows.some((r) => r.includes('V')) && MAPS.town.rows.some((r) => r.includes('6'))
    && MAPS.town.rows.some((r) => r.includes('a')));
}

console.log('== Mutation Lab (Dec 13, 2026) ==');
{
  const NOW = 1766000000000;
  const mkState = (lucre = 500) => {
    const s = createDefaultState();
    s.lucre = lucre;
    s.storagePod = { capacity: 12, freeUpgradeUsed: true, upgrades: 3 };
    const a = createOracleInstance('boulderbit', { id: 'parent-a', attitude: 'Brave', palette: 'Moss Green', rng: mulberry32(11) });
    const b = createOracleInstance('sparkit', { id: 'parent-b', attitude: 'Curious', palette: 'Volt Yellow', rng: mulberry32(22) });
    s.oracles = [a, b];
    s.party = [a.id];
    return s;
  };
  check('mutation constants 150 Lucre / 7d / 12%', MUTATION_COST_LUCRE === 150
    && MUTATION_COOLDOWN_MS === 7 * 24 * 60 * 60 * 1000 && MUTATION_CHANCE === 0.12);
  check('default state carries mutationLab slice', eq(createDefaultState().mutationLab, createMutationLabState()));
  check('normalizeMutationLab repairs junk', eq(normalizeMutationLab(null), createMutationLabState())
    && normalizeMutationLab({ cooldowns: { x: 'soon', y: NOW }, history: 'no', totalFusions: -3 }).cooldowns.y === NOW
    && normalizeMutationLab({ cooldowns: { x: 'soon' } }).cooldowns.x === undefined);
  check('loadOrCreate backfills mutationLab on old saves', (() => {
    const old = createDefaultState(); delete old.mutationLab;
    const store = { v: JSON.stringify(old), load() { return JSON.parse(this.v); }, save(s) { this.v = JSON.stringify(s); }, clear() {} };
    return eq(loadOrCreate(store).mutationLab, createMutationLabState());
  })());
  check('formatCooldown', formatCooldown(0) === 'ready' && formatCooldown(45 * 60000) === '45m'
    && formatCooldown(MUTATION_COOLDOWN_MS) === '7d 0h');
  check('preview mixes species/type/palette', (() => {
    const s = mkState(); const p = previewFusion(s.oracles[0], s.oracles[1]);
    return p.costLucre === 150 && eq(p.speciesOptions.sort(), ['boulderbit', 'sparkit'])
      && p.paletteBlend === 'Moss Green × Volt Yellow' && p.shinyRate === 1024
      && p.statRanges.spd[0] <= 8 && p.statRanges.spd[1] >= 14;
  })());
  check('shiny odds improve with shiny parents', shinyRateFor({}, {}) === 1024
    && shinyRateFor({ isShiny: true }, {}) === 256
    && shinyRateFor({ isShiny: true }, { isShiny: true }) === 64);
  check('blendName original, never a parent name', (() => {
    const rng = mulberry32(7);
    for (let i = 0; i < 200; i++) {
      const n = blendName('Boulderbit', 'Sparkit', rng);
      if (n === 'Boulderbit' || n === 'Sparkit' || n.length < 5) return false;
    }
    return blendName('Murmlet', 'Murmlet', mulberry32(3)) !== 'Murmlet';
  })());
  check('validate: same/unknown/poor/pod-full refuse', (() => {
    const s = mkState();
    const poor = mkState(149);
    const full = mkState(); full.storagePod.capacity = 1; // 1 in pod (parent-b), party holds parent-a
    return validateFusion(s, 'parent-a', 'parent-a', NOW).reason === 'same-parent'
      && validateFusion(s, 'parent-a', 'nope', NOW).reason === 'unknown-parent'
      && validateFusion(poor, 'parent-a', 'parent-b', NOW).reason === 'not-enough-lucre'
      && validateFusion(full, 'parent-a', 'parent-b', NOW).reason === 'pod-full'
      && validateFusion(s, 'parent-a', 'parent-b', NOW).ok;
  })());
  // Happy path, deterministic rng.
  const s0 = mkState();
  const snapshot = JSON.stringify(s0);
  const res = fuseBreachlings(s0, 'parent-a', 'parent-b', { now: NOW, rng: mulberry32(42) });
  const baby = res.offspring;
  check('fusion succeeds, input state untouched', res.ok && JSON.stringify(s0) === snapshot && res.state !== s0);
  check('cost deducted, parents kept, baby added to box not party', res.state.lucre === 350
    && res.state.oracles.length === 3 && eq(res.state.party, ['parent-a'])
    && res.state.oracles.some((o) => o.id === 'parent-a') && res.state.oracles.some((o) => o.id === 'parent-b'));
  check('baby is level-1 mix of parents', baby.level === 1
    && ['boulderbit', 'sparkit'].includes(baby.speciesId)
    && baby.type === getSpecies(baby.speciesId).type
    && baby.fusion.secondaryType === (baby.speciesId === 'boulderbit' ? 'Jupitar' : 'Terra')
    && baby.palette === 'Moss Green × Volt Yellow'
    && baby.name !== 'Boulderbit' && baby.name !== 'Sparkit' && baby.fusion.speciesName === getSpecies(baby.speciesId).name
    && eq(baby.fusion.parentIds, ['parent-a', 'parent-b']));
  check('baby stats inside doc ranges (+1 mutation slack), hp/sp full', Object.entries(STAT_RANGES).every(([k, [lo, hi]]) =>
    baby.stats[k] >= lo - 2 && baby.stats[k] <= hi + 2) // chr tilt may dip 2 under
    && baby.hp === baby.maxHp && baby.maxHp === maxHpFor(1, baby.stats.end) && baby.sp === baby.maxSp);
  check('baby growth stats one from each parent species', baby.growthStats.length === 2
    && baby.growthStats[0] !== baby.growthStats[1]
    && getSpecies('boulderbit').growthStats.includes(baby.growthStats[0]));
  check('dex marked owned for baby species', res.state.dex[baby.speciesId]?.owned === true);
  check('both parents on 7d cooldown, history recorded', !isParentReady(res.state.mutationLab, 'parent-a', NOW)
    && parentCooldownRemaining(res.state.mutationLab, 'parent-b', NOW) === MUTATION_COOLDOWN_MS
    && isParentReady(res.state.mutationLab, 'parent-a', NOW + MUTATION_COOLDOWN_MS)
    && res.state.mutationLab.totalFusions === 1 && res.state.mutationLab.history[0].offspringId === baby.id);
  check('refuse while cooling down, allow after 7d', (() => {
    const again = fuseBreachlings(res.state, 'parent-a', 'parent-b', { now: NOW + 1000, rng: mulberry32(1) });
    const later = fuseBreachlings(res.state, 'parent-a', 'parent-b', { now: NOW + MUTATION_COOLDOWN_MS, rng: mulberry32(1) });
    return !again.ok && again.reason === 'parent-cooling-down' && again.state === res.state
      && later.ok && later.state.lucre === 200 && later.state.mutationLab.totalFusions === 2;
  })());
  check('evolved parent contributes base form', (() => {
    const s = mkState();
    s.oracles[0] = createOracleInstance('briarback', { id: 'parent-a', rng: mulberry32(5) });
    return contributionSpeciesId(s.oracles[0]) === 'sproutle'
      && previewFusion(s.oracles[0], s.oracles[1]).speciesOptions.includes('sproutle');
  })());
  // Bot sweep: 400 fusions — distribution + invariants every time.
  {
    let mutations = 0; let shinies = 0; let speciesA = 0; let okAll = true;
    for (let i = 0; i < 400; i++) {
      const s = mkState(1000);
      if (i % 2 === 0) { s.oracles[0].isShiny = true; s.oracles[1].isShiny = true; }
      const r = fuseBreachlings(s, 'parent-a', 'parent-b', { now: NOW + i, rng: mulberry32(1000 + i) });
      const b = r.offspring;
      if (!r.ok || !b || r.state.lucre !== 850 || b.level !== 1
        || !['boulderbit', 'sparkit'].includes(b.speciesId)
        || !ATTITUDES.some((a) => a.name === b.attitude)
        || (b.fusion.mutation && !MUTATION_TRAITS.some((t) => t.id === b.fusion.mutation.id))) okAll = false;
      if (r.mutation) mutations += 1;
      if (b?.isShiny) shinies += 1;
      if (b?.speciesId === 'boulderbit') speciesA += 1;
    }
    console.log(`   mutation bot sweep: mutations ${mutations}/400, shinies ${shinies}/400 (half two-shiny-parent), parent-A species ${speciesA}/400`);
    check('bot sweep invariants hold 400/400', okAll);
    check('mutation rate near 12%', mutations > 24 && mutations < 80, `${mutations}`);
    check('species coin-flip near 50/50', speciesA > 150 && speciesA < 250, `${speciesA}`);
    check('shiny parents pass sparkle down (some shinies in sweep)', shinies >= 1, `${shinies}`);
  }
}

console.log('== Type chart: labels + immunity tier (Dec 14 fix-all) ==');
{
  check('label super-effective', effectivenessLabel(1.5) === 'super-effective' && effectivenessText(1.5) === "It's super effective!");
  check('label not-very-effective', effectivenessLabel(0.5) === 'not-very-effective' && effectivenessText(0.5).includes('not very effective'));
  check('label neutral has no battle text', effectivenessLabel(1.0) === 'neutral' && effectivenessText(1.0) === '');
  check('label immune', effectivenessLabel(IMMUNE_MULTIPLIER) === 'immune' && effectivenessText(0).includes('immune'));
  // Exhaustive chart audit: every one of the 100 pairings is exactly
  // strong/weak/neutral — the v8 chart has no chart-level immunity.
  check('chart exhaustive: 100 pairings, only x1.5/x0.5/x1.0, no immunity',
    TYPES.length === 10 && TYPES.every((a) => TYPES.every((d) => [1.5, 0.5, 1.0].includes(effectiveness(a, d))))
    && TYPES.every((t) => immunitiesOf(t).length === 0));
  check('every species/move type is a real chart type (or Neutral)',
    SPECIES.every((s) => TYPES.includes(s.type))
    && SPECIES.every((s) => getMovesForSpecies(s.id).every((m) => m.type === 'Neutral' || TYPES.includes(m.type))));
  check('resistancesOf mirrors weak rows', eq(resistancesOf('Neptune'), ['Terra', 'Vulcan'])
    && eq(resistancesOf('Terra'), ['Jupitar']));
  // matchupInfo: chart tiers + species traits.
  check('matchup super-effective (Neptune move vs Vulcan)', (() => {
    const m = matchupInfo('Neptune', { type: 'Vulcan' });
    return m.multiplier === 1.5 && m.label === 'super-effective' && !m.immune && m.trait === null;
  })());
  check('matchup not-very-effective (Terra move vs Neptune)', (() => {
    const m = matchupInfo('Terra', { type: 'Neptune' });
    return m.multiplier === 0.5 && m.label === 'not-very-effective';
  })());
  check('matchup neutral (Terra move vs Terra, Neutral move vs anything)',
    matchupInfo('Terra', { type: 'Terra' }).label === 'neutral'
    && matchupInfo('Neutral', { type: 'Terra', immuneTo: ['Neutral'] }).multiplier === 1.0);
  check('matchup immune via immuneTo trait (x0)', (() => {
    const m = matchupInfo('Jupitar', { type: 'Nox', immuneTo: ['Jupitar'] });
    return m.multiplier === 0 && m.label === 'immune' && m.immune && m.trait === 'immuneTo';
  })());
  check('immuneTo beats weakTo when both list the type',
    matchupInfo('Jupitar', { type: 'Nox', weakTo: ['Jupitar'], immuneTo: ['Jupitar'] }).multiplier === 0);
  check('weakTo trait raises a neutral pairing to super-effective', (() => {
    const m = matchupInfo('Neptune', { type: 'Nox', weakTo: ['Neptune'] });
    return m.multiplier === 1.5 && m.trait === 'weakTo';
  })());
  // Battle damage honors immunity: 0 damage, no crit even on a 0.00 roll.
  const atk = createOracleInstance('sparkit', { id: 'imm-atk' });
  const def = createOracleInstance('murmlet', { id: 'imm-def' });
  def.immuneTo = ['Jupitar'];
  const zap = getMovesForSpecies('sparkit').find((m) => m.type === 'Jupitar' && m.power > 0);
  const hit = damageCalc(atk, def, zap, () => 0.0);
  check('immune hit deals 0, never crits, labeled immune',
    hit.damage === 0 && hit.crit === false && hit.typeMult === 0 && hit.immune === true && hit.effectivenessLabel === 'immune',
    JSON.stringify(hit));
  check('same hit without the trait is super/neutral and damages', (() => {
    const plain = createOracleInstance('murmlet', { id: 'imm-def2' });
    const r = damageCalc(atk, plain, zap, () => 0.99);
    return r.damage > 0 && r.immune === false && r.effectivenessLabel === effectivenessLabel(r.typeMult);
  })());
  // In a real turn: log carries immune + label, defender HP untouched,
  // and no side effects (flinch move + Spiked Armor thorns both skipped).
  const a2 = createOracleInstance('boulderbit', { id: 'imm-a2', level: 10 });
  a2.equippedMoves = ['terra-rock-slide'];
  const d2 = createOracleInstance('murmlet', { id: 'imm-d2', level: 10, heldItem: 'spiked-armor' });
  d2.immuneTo = ['Terra'];
  d2.equippedMoves = [getMovesForSpecies('murmlet')[0].id];
  let battle = createBattle([a2], [d2], '1v1');
  const hpBefore = battle.sides[1].party[0].hp;
  const atkHpBefore = battle.sides[0].party[0].hp;
  battle = takeTurn(battle, [[{ slot: 0, moveId: 'terra-rock-slide' }], [{ slot: 0, moveId: d2.equippedMoves[0] }]], () => 0.0);
  const ev = battle.log.find((e) => e.type === 'damage' && e.oracleId === 'imm-a2');
  check('battle log: immune event, 0 damage, label for UI',
    !!ev && ev.immune === true && ev.damage === 0 && ev.effectivenessLabel === 'immune', JSON.stringify(ev));
  check('immune defender HP untouched, no flinch/thorns side effects',
    battle.sides[1].party[0].hp === hpBefore
    && !battle.log.some((e) => e.type === 'flinch' || e.type === 'thorns')
    && battle.sides[0].party[0].hp <= atkHpBefore);
}

console.log('== Mutation Lab: Dec 14 fixes ==');
{
  const NOW2 = 1766000000000;
  const s = createDefaultState();
  s.lucre = 5000;
  s.storagePod = { capacity: 99, freeUpgradeUsed: true, upgrades: 9 };
  const a = createOracleInstance('boulderbit', { id: 'fix-a', rng: mulberry32(3) });
  const b = createOracleInstance('sparkit', { id: 'fix-b', rng: mulberry32(4) });
  s.oracles = [a, b]; s.party = [a.id];
  // Preview ranges must contain every baby actually produced.
  const preview = previewFusion(a, b);
  let contained = true;
  for (let i = 0; i < 300; i++) {
    const r = fuseBreachlings(s, 'fix-a', 'fix-b', { now: NOW2 + i, rng: mulberry32(5000 + i) });
    for (const k of Object.keys(preview.statRanges)) {
      const [lo, hi] = preview.statRanges[k];
      if (r.offspring.stats[k] < lo || r.offspring.stats[k] > hi) contained = false;
    }
  }
  check('preview stat ranges contain 300/300 actual babies', contained, JSON.stringify(preview.statRanges));
  // A fusion baby that evolves keeps its blended name/palette/fusion record.
  const s2 = createDefaultState();
  s2.lucre = 500; s2.storagePod = { capacity: 12, freeUpgradeUsed: true, upgrades: 3 };
  const sprout = createOracleInstance('sproutle', { id: 'fix-sprout', rng: mulberry32(8) });
  const spark = createOracleInstance('sparkit', { id: 'fix-spark', rng: mulberry32(9) });
  s2.oracles = [sprout, spark]; s2.party = [sprout.id];
  let baby = null; let fusedState = null;
  for (let i = 0; i < 50 && !baby; i++) {
    const r = fuseBreachlings(s2, 'fix-sprout', 'fix-spark', { now: NOW2, rng: mulberry32(700 + i) });
    if (r.ok && r.offspring.speciesId === 'sproutle') { baby = r.offspring; fusedState = r.state; }
  }
  check('fusion baby of sproutle species obtained for evolution test', !!baby);
  if (baby) {
    const bag = addItem(fusedState.bag, 'briar-floppy', 1).bag || fusedState.bag;
    const evo = evolveInLab(baby, bag);
    check('evolved fusion baby keeps blended name + fusion record',
      evo.ok && evo.oracle.speciesId === 'briarback' && evo.oracle.name === baby.name
      && evo.oracle.palette === baby.palette && eq(evo.oracle.fusion.parentIds, baby.fusion.parentIds),
      JSON.stringify(evo.oracle?.name));
  }
}

console.log('== CREATURE easter egg (Dec 14) ==');
{
  const T0 = 1766000000000;
  const pressWord = (egg, word, start = T0) => {
    let r = { egg, unlocked: false, justUnlocked: false };
    [...word].forEach((ch, i) => { r = pressCreatureRune(r.egg, ch, start + i * 1000); });
    return r;
  };
  check('single random letter does nothing (no unlock, progress 0)',
    pressCreatureRune(createCreatureEggState(), 'E', T0).progress === 0
    && !pressCreatureRune(createCreatureEggState(), 'T', T0).unlocked);
  check('partial sequence does not unlock', (() => {
    const r = pressWord(createCreatureEggState(), 'CREAT');
    return r.progress === 5 && !r.unlocked && !r.justUnlocked;
  })());
  check('full ordered CREATURE unlocks exactly once', (() => {
    const r = pressWord(createCreatureEggState(), CREATURE_EGG_WORD);
    const again = pressCreatureRune(r.egg, 'C', T0 + 99999);
    return r.unlocked && r.justUnlocked && r.egg.unlockedAtMs === T0 + 7000
      && again.unlocked && !again.justUnlocked;
  })());
  check('wrong letter resets; C restarts an attempt', (() => {
    const bad = pressWord(createCreatureEggState(), 'CREX');
    const restart = pressWord(createCreatureEggState(), 'CCREATURE');
    return bad.progress === 0 && !bad.unlocked && restart.unlocked;
  })());
  check('stale progress expires after the window', (() => {
    const half = pressWord(createCreatureEggState(), 'CREA');
    const late = pressCreatureRune(half.egg, 'T', T0 + CREATURE_EGG_WINDOW_MS + 10000);
    return late.progress === 0 && !late.unlocked;
  })());
  check('lowercase letters count, junk input is ignored safely',
    pressWord(createCreatureEggState(), 'creature').unlocked
    && pressCreatureRune(createCreatureEggState(), '', T0).progress === 0
    && pressCreatureRune(null, null, T0).progress === 0);
  check('press is pure (input egg untouched)', (() => {
    const egg = createCreatureEggState();
    pressCreatureRune(egg, 'C', T0);
    return eq(egg, createCreatureEggState());
  })());
  check('normalize repairs junk, keeps a real unlock',
    eq(normalizeCreatureEgg('nope'), createCreatureEggState())
    && normalizeCreatureEgg({ unlocked: true, unlockedAtMs: T0 }).unlocked
    && normalizeCreatureEgg({ progress: 99 }).progress === CREATURE_EGG_WORD.length - 1);
  check('state slice: default + old-save backfill + isCreatureEggUnlocked', (() => {
    const fresh = createDefaultState();
    const old = createDefaultState(); delete old.creatureEgg;
    const store = { v: JSON.stringify(old), load() { return JSON.parse(this.v); }, save(x) { this.v = JSON.stringify(x); }, clear() {} };
    return eq(fresh.creatureEgg, createCreatureEggState())
      && eq(loadOrCreate(store).creatureEgg, createCreatureEggState())
      && !isCreatureEggUnlocked(fresh)
      && isCreatureEggUnlocked({ creatureEgg: { unlocked: true } });
  })());
}


console.log(`\n${passed} passed, ${failed} failed.`);
if (failed > 0) {
  console.log('Failures:', failures.join(', '));
  process.exit(1);
}
console.log('ALL ORACLES PHASE 1 TESTS GREEN');
