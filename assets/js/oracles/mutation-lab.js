// Breachlings — Mutation Lab (pure logic, no DOM). Dec 13, 2026.
// Two owned Breachlings -> one brand-new baby. Parents are NOT consumed;
// each parent then rests on a 7-day cooldown. One fusion costs 150 Lucre.
//
// Offspring rules (all original to Breachlings):
// - Species: 50/50 one parent's species. An evolved/preview parent
//   (Briarback, Dreadwindow) contributes its BASE form — babies are babies.
// - Type: the chosen species' type (engine-compatible). The other parent's
//   type is kept as fusion.secondaryType for look/flavor; battle math is
//   unchanged until/unless Chris asks for dual-type rules.
// - Stats: level 1. Each stat blends the chosen species' base with the
//   average of both parents' species base stats, +/-1 jitter, clamped to
//   the doc ranges (species.js). CHR then gets the attitude tilt.
// - Growth stats: one inherited from each parent species.
// - Attitude: 45% parent A, 45% parent B, 10% a wild-card attitude.
// - Look: blended palette label ("<A palette> × <B palette>") + markings.
// - Name: an original blend of the two species names (never a parent name).
// - Mutation: 12% chance of a visible trait + a +1 stat nudge.
// - Shiny: 1/1024 base (hatchery rate); 1/256 with one shiny parent,
//   1/64 with two — shiny parents pass a little sparkle down.
//
// State shape (state.mutationLab):
//   { cooldowns: { [oracleId]: readyAtMs }, history: [...], totalFusions: n }
// History entries are capped at MUTATION_HISTORY_MAX, newest first.
// fuseBreachlings() is pure like mall.js: inputs untouched, returns a new
// state. The UI swaps state, saves, and re-renders.

import { getSpecies } from './data/species.js';
import { ATTITUDES, getAttitude, tiltedChr } from './data/attitudes.js';
import { createOracleInstance, maxHpFor, spPoolFor } from './engine.js';
import { podHasRoom } from './capture.js';
import { setOwned } from './dex.js';
import { SHINY_RATE } from './hatchery.js';

export const MUTATION_COST_LUCRE = 150;
export const MUTATION_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days per parent
export const MUTATION_CHANCE = 0.12;
export const MUTATION_HISTORY_MAX = 20;
export const SHINY_RATE_ONE_SHINY_PARENT = 256;
export const SHINY_RATE_TWO_SHINY_PARENTS = 64;

// Doc stat ranges (species.js header) — offspring stats clamp inside these
// (a mutation nudge may push one stat 1 past its cap; that is the point).
export const STAT_RANGES = {
  atk: [8, 13], def: [8, 13], spAtk: [8, 13], spDef: [8, 13],
  spd: [8, 14], chr: [8, 13], end: [8, 15],
};
export const STAT_KEYS = Object.keys(STAT_RANGES);

// Original visible mutation traits. `stat` gets the +1 nudge.
export const MUTATION_TRAITS = [
  { id: 'prism-freckles', name: 'Prism Freckles', look: 'tiny rainbow freckles that catch the light', stat: 'chr' },
  { id: 'twin-spark-tails', name: 'Twin Spark Tails', look: 'a second, smaller tail that crackles when it is happy', stat: 'spd' },
  { id: 'moss-antlers', name: 'Moss Antlers', look: 'soft green antlers with a flower that opens at dawn', stat: 'end' },
  { id: 'glass-feather', name: 'Glass Feather', look: 'one clear feather/ear-fin that rings like a bell', stat: 'spDef' },
  { id: 'ember-mane', name: 'Ember Mane', look: 'a warm mane of slow-floating embers', stat: 'atk' },
  { id: 'tide-fin', name: 'Tide Fin', look: 'a translucent fin that ripples like shallow water', stat: 'spAtk' },
  { id: 'star-patch', name: 'Star Patch', look: 'a glowing star-shaped patch over one eye', stat: 'chr' },
  { id: 'velvet-horn', name: 'Velvet Horn', look: 'a single soft horn, warm to the touch', stat: 'def' },
  { id: 'circuit-whiskers', name: 'Circuit Whiskers', look: 'whiskers traced with faint glowing circuit lines', stat: 'spd' },
  { id: 'hollow-bell-chime', name: 'Hollow Bell Chime', look: 'a tiny bell-shaped marking that chimes when it hops', stat: 'spDef' },
];

export function createMutationLabState() {
  return { cooldowns: {}, history: [], totalFusions: 0 };
}

// Bring any saved/legacy lab slice into shape. Returns a NEW lab object.
export function normalizeMutationLab(lab) {
  const base = createMutationLabState();
  if (!lab || typeof lab !== 'object') return base;
  if (lab.cooldowns && typeof lab.cooldowns === 'object') {
    for (const [id, readyAt] of Object.entries(lab.cooldowns)) {
      if (typeof readyAt === 'number' && Number.isFinite(readyAt)) base.cooldowns[id] = readyAt;
    }
  }
  if (Array.isArray(lab.history)) base.history = lab.history.slice(0, MUTATION_HISTORY_MAX);
  if (typeof lab.totalFusions === 'number' && lab.totalFusions >= 0) base.totalFusions = Math.floor(lab.totalFusions);
  return base;
}

// Ms until this parent can fuse again (0 = ready now).
export function parentCooldownRemaining(lab, oracleId, now = Date.now()) {
  const readyAt = normalizeMutationLab(lab).cooldowns[oracleId];
  if (!readyAt) return 0;
  return Math.max(0, readyAt - now);
}

export function isParentReady(lab, oracleId, now = Date.now()) {
  return parentCooldownRemaining(lab, oracleId, now) === 0;
}

// "6d 4h" / "3h 12m" / "45m" / "ready" — for UI copy.
export function formatCooldown(ms) {
  if (!ms || ms <= 0) return 'ready';
  const mins = Math.ceil(ms / 60000);
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

// The species a parent contributes: base form for evolved/preview parents.
export function contributionSpeciesId(oracle) {
  const sp = oracle ? getSpecies(oracle.speciesId) : null;
  if (!sp) return null;
  return sp.evolvesFrom || sp.id;
}

function pick(list, rng) {
  return list[Math.floor(rng() * list.length)];
}

function clampStat(key, value) {
  const [lo, hi] = STAT_RANGES[key];
  return Math.max(lo, Math.min(hi, Math.round(value)));
}

// Original blended name from two species names, e.g. Boulderbit + Sparkit
// -> "Boulkit" / "Sparkbit"-style mixes. Never returns a parent species
// name; a suffix is added when the blend would collide or come out short.
const NAME_SUFFIXES = ['ling', 'let', 'kin', 'ora', 'wyn', 'pip'];
export function blendName(nameA, nameB, rng = Math.random) {
  const a = String(nameA || 'Aeon').replace(/[^A-Za-z]/g, '');
  const b = String(nameB || 'Aeon').replace(/[^A-Za-z]/g, '');
  const headLen = 3 + Math.floor(rng() * 3); // 3-5 chars of A
  const tailLen = 3 + Math.floor(rng() * 2); // 3-4 chars of B
  let name = a.slice(0, headLen) + b.slice(-tailLen).toLowerCase();
  name = name.charAt(0).toUpperCase() + name.slice(1);
  if (name.length < 5 || name.toLowerCase() === a.toLowerCase() || name.toLowerCase() === b.toLowerCase()) {
    name += pick(NAME_SUFFIXES, rng);
  }
  return name;
}

export function shinyRateFor(parentA, parentB) {
  const shinyCount = [parentA, parentB].filter((p) => p?.isShiny).length;
  if (shinyCount === 2) return SHINY_RATE_TWO_SHINY_PARENTS;
  if (shinyCount === 1) return SHINY_RATE_ONE_SHINY_PARENT;
  return SHINY_RATE;
}

// What a fusion WOULD look like, without rolling it — UI preview copy.
// Returns null when either parent is unknown.
export function previewFusion(parentA, parentB) {
  const spA = getSpecies(contributionSpeciesId(parentA));
  const spB = getSpecies(contributionSpeciesId(parentB));
  if (!spA || !spB) return null;
  const statRanges = {};
  for (const key of STAT_KEYS) {
    const lo = Math.min(spA.baseStats[key], spB.baseStats[key]);
    const hi = Math.max(spA.baseStats[key], spB.baseStats[key]);
    // +1 on top for a possible mutation nudge; CHR also swings with the
    // attitude tilt (+/-15%), so widen it by 2 each way (Dec 14 fix:
    // preview must contain every baby the Lab can actually produce).
    const chrPad = key === 'chr' ? 2 : 0;
    statRanges[key] = [
      Math.max(1, clampStat(key, lo - 1) - chrPad),
      clampStat(key, hi + 1) + 1 + chrPad,
    ];
  }
  return {
    costLucre: MUTATION_COST_LUCRE,
    cooldownMs: MUTATION_COOLDOWN_MS,
    mutationChance: MUTATION_CHANCE,
    shinyRate: shinyRateFor(parentA, parentB),
    speciesOptions: [...new Set([spA.id, spB.id])],
    typeOptions: [...new Set([spA.type, spB.type])],
    paletteBlend: `${parentA.palette || spA.palettes[0]} × ${parentB.palette || spB.palettes[0]}`,
    attitudeOptions: [...new Set([parentA.attitude, parentB.attitude].filter(Boolean))],
    statRanges,
  };
}

// Can this fusion happen right now? Pure check, no rolls.
// Reasons: 'same-parent' | 'unknown-parent' | 'not-enough-lucre' |
// 'parent-cooling-down' (with coolingDown: [{oracleId, remainingMs}]) |
// 'pod-full' (no room in the storage pod for the baby).
export function validateFusion(state, parentAId, parentBId, now = Date.now()) {
  if (!parentAId || !parentBId || parentAId === parentBId) {
    return { ok: false, reason: 'same-parent' };
  }
  const oracles = state?.oracles || [];
  const parentA = oracles.find((o) => o.id === parentAId);
  const parentB = oracles.find((o) => o.id === parentBId);
  if (!parentA || !parentB || !contributionSpeciesId(parentA) || !contributionSpeciesId(parentB)) {
    return { ok: false, reason: 'unknown-parent' };
  }
  if ((state.lucre || 0) < MUTATION_COST_LUCRE) {
    return { ok: false, reason: 'not-enough-lucre', costLucre: MUTATION_COST_LUCRE, lucre: state.lucre || 0 };
  }
  const lab = normalizeMutationLab(state.mutationLab);
  const coolingDown = [parentA, parentB]
    .map((p) => ({ oracleId: p.id, remainingMs: parentCooldownRemaining(lab, p.id, now) }))
    .filter((c) => c.remainingMs > 0);
  if (coolingDown.length) return { ok: false, reason: 'parent-cooling-down', coolingDown };
  if (!podHasRoom(state)) return { ok: false, reason: 'pod-full' };
  return { ok: true, reason: null, parentA, parentB };
}

function rollAttitude(parentA, parentB, rng) {
  const roll = rng();
  // Only inherit real attitudes (a legacy/invalid parent attitude, e.g.
  // 'Bold' from a species likes-list, falls through to the wild card).
  if (roll < 0.45 && getAttitude(parentA.attitude)) return parentA.attitude;
  if (roll < 0.9 && getAttitude(parentB.attitude)) return parentB.attitude;
  return pick(ATTITUDES, rng).name;
}

function blendedStats(chosenSpecies, spA, spB, attitude, rng) {
  const stats = {};
  for (const key of STAT_KEYS) {
    const parentAvg = (spA.baseStats[key] + spB.baseStats[key]) / 2;
    const blend = (chosenSpecies.baseStats[key] + parentAvg) / 2;
    const jitter = Math.floor(rng() * 3) - 1; // -1, 0, +1
    stats[key] = clampStat(key, blend + jitter);
  }
  stats.chr = tiltedChr(stats.chr, attitude);
  return stats;
}

function inheritedGrowthStats(chosenSpecies, spA, spB, rng) {
  const growth = [pick(spA.growthStats, rng)];
  const fromB = spB.growthStats.filter((s) => s !== growth[0]);
  growth.push(fromB.length ? pick(fromB, rng) : chosenSpecies.growthStats.find((s) => s !== growth[0]));
  return growth;
}

// Fuse two owned Breachlings into a new baby.
// Returns { ok, reason, state, offspring, mutation, costLucre }.
// On success `state` is a NEW state: Lucre deducted, baby in state.oracles
// (collection box / pod — party untouched), Dex marked owned, both parents
// on cooldown, history prepended. On failure the ORIGINAL state is returned
// untouched and offspring is null. rng/now injectable for bot tests.
export function fuseBreachlings(state, parentAId, parentBId, { now = Date.now(), rng = Math.random } = {}) {
  const check = validateFusion(state, parentAId, parentBId, now);
  if (!check.ok) return { ok: false, reason: check.reason, state, offspring: null, mutation: null, costLucre: MUTATION_COST_LUCRE, ...check };
  const { parentA, parentB } = check;
  const spA = getSpecies(contributionSpeciesId(parentA));
  const spB = getSpecies(contributionSpeciesId(parentB));

  const chosenSpecies = rng() < 0.5 ? spA : spB;
  const otherSpecies = chosenSpecies === spA ? spB : spA;
  const attitude = rollAttitude(parentA, parentB, rng);
  const paletteBlend = `${parentA.palette || spA.palettes[0]} × ${parentB.palette || spB.palettes[0]}`;
  const isShiny = Math.floor(rng() * shinyRateFor(parentA, parentB)) === 0;
  const mutation = rng() < MUTATION_CHANCE ? pick(MUTATION_TRAITS, rng) : null;
  const name = blendName(spA.name, spB.name, rng);

  const baby = createOracleInstance(chosenSpecies.id, {
    level: 1,
    attitude,
    palette: paletteBlend,
    isShiny,
    rng,
  });
  baby.name = name; // original fusion name; species identity stays in speciesId
  const takenIds = new Set((state.oracles || []).map((o) => o.id));
  if (takenIds.has(baby.id)) {
    let n = 2;
    while (takenIds.has(`${baby.id}-${n}`)) n += 1;
    baby.id = `${baby.id}-${n}`;
  }
  baby.stats = blendedStats(chosenSpecies, spA, spB, attitude, rng);
  baby.growthStats = inheritedGrowthStats(chosenSpecies, spA, spB, rng);
  if (mutation) baby.stats[mutation.stat] += 1; // may sit 1 past the doc cap
  baby.maxHp = maxHpFor(1, baby.stats.end);
  baby.hp = baby.maxHp;
  baby.maxSp = spPoolFor(1);
  baby.sp = baby.maxSp;
  baby.happiness = Math.floor(((parentA.happiness || 0) + (parentB.happiness || 0)) / 4);
  baby.fusion = {
    parentIds: [parentA.id, parentB.id],
    parentSpeciesIds: [spA.id, spB.id],
    parentNames: [parentA.nickname || parentA.name, parentB.nickname || parentB.name],
    speciesName: chosenSpecies.name,
    secondaryType: otherSpecies.type !== chosenSpecies.type ? otherSpecies.type : null,
    paletteBlend,
    markings: mutation ? mutation.look : `a mix of ${spA.name} and ${spB.name} markings`,
    mutation: mutation ? { id: mutation.id, name: mutation.name, look: mutation.look, stat: mutation.stat } : null,
    bornAtMs: now,
  };

  const next = JSON.parse(JSON.stringify(state));
  next.lucre = (next.lucre || 0) - MUTATION_COST_LUCRE;
  next.oracles = [...(next.oracles || []), baby];
  next.dex = setOwned(next.dex || {}, baby.speciesId, true);
  const lab = normalizeMutationLab(next.mutationLab);
  lab.cooldowns[parentA.id] = now + MUTATION_COOLDOWN_MS;
  lab.cooldowns[parentB.id] = now + MUTATION_COOLDOWN_MS;
  lab.totalFusions += 1;
  lab.history = [{
    atMs: now,
    parentIds: [parentA.id, parentB.id],
    parentNames: baby.fusion.parentNames,
    offspringId: baby.id,
    offspringName: baby.name,
    speciesId: baby.speciesId,
    mutationId: mutation ? mutation.id : null,
    isShiny,
    costLucre: MUTATION_COST_LUCRE,
  }, ...lab.history].slice(0, MUTATION_HISTORY_MAX);
  next.mutationLab = lab;

  return { ok: true, reason: null, state: next, offspring: baby, mutation, costLucre: MUTATION_COST_LUCRE };
}
