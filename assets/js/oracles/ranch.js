// Oracles — Ranch math (pure, no DOM).
// Source: oracles-battle-system-design.md v8 §9.
// CHR: +1 per full hour at the standard rate, shared 5h/day/person budget,
// +10 total cap per Oracle. The rate depends on birth-sign compatibility:
// kindred +1 per 45 min, good/neutral +1 per hour, clash +1 per 2 hours.
// Familiarity: +25/hour, +5% per CHR above 10, shiny +25%, clash +10%
// (friction teaches). Vibe: the birth-sign compatibility matrix
// (data/compatibility.js) is the base layer; a shared interest OR
// compatible attitudes lifts a pair ONE tier (max kindred).
// Vibe bonuses (doc §9, rates proposed): base 2 EXP/hour; +2/hour while
// vibing at Good (4/h total), +4/hour at Kindred (6/h total); ~10% skill
// pickup per vibing hour at Good, ~20% at Kindred; max 2 learned skills
// (learning a 3rd replaces the oldest).

import { compatibilityTier, liftTier, tierEffects } from './data/compatibility.js';

export const DAILY_CHR_BUDGET_HOURS = 5;
export const RANCH_CHR_CAP = 10;
export const FAMILIARITY_PER_HOUR = 25;
export const FAMILIARITY_LEARN_AT = 100;
export const BASE_EXP_PER_HOUR = 2;
export const VIBE_EXP_PER_HOUR = 2;
export const KINDRED_EXP_PER_HOUR = 6;
export const VIBE_SKILL_PICKUP_CHANCE = 0.1;
export const KINDRED_SKILL_PICKUP_CHANCE = 0.2;
export const MAX_LEARNED_SKILLS = 2;

// Proposed attitude-compatibility table (doc §9 examples: Bubbly+Playful,
// Calm settling Wild). Pairs are bidirectional. Marked PROPOSED in the
// build log. In v8 this table no longer decides vibing on its own — it is
// one of the two lifts (shared interest OR compatible attitudes) that raise
// a pair one tier above its birth-sign base tier.
export const COMPATIBLE_ATTITUDES = [
  ['Bubbly', 'Playful'],
  ['Calm', 'Wild'],
  ['Sweet', 'Shy'],
  ['Sweet', 'Warm'],
  ['Cheerful', 'Bubbly'],
  ['Gentle', 'Shy'],
  ['Loyal', 'Brave'],
  ['Playful', 'Curious'],
  ['Calm', 'Grumpy'],
  ['Warm', 'Dreamy'],
  ['Helpful', 'Curious'],
  ['Brave', 'Proud'],
  ['Quiet', 'Calm'],
  ['Honest', 'Stern'],
];

function attitudesCompatible(a, b) {
  if (a === b) return true;
  return COMPATIBLE_ATTITUDES.some(
    ([x, y]) => (x === a && y === b) || (x === b && y === a),
  );
}

export function sharesInterest(oracleA, oracleB) {
  const a = oracleA.interests || [];
  const b = oracleB.interests || [];
  return a.some((i) => b.includes(i));
}

// vibeCheck(oracleA, oracleB) -> { tier, baseTier, lifted, vibing, reason, liftReason }
// tier: 'kindred' | 'good' | 'neutral' | 'clash' (after any lift).
// baseTier: the birth-sign matrix tier before lifts. lifted: a lift applied.
// vibing: true at kindred/good — the pair vibes (EXP bonus + skill pickup).
// reason: the lift reason ('shared-interest' | 'compatible-attitudes') or null.
// A clash pair with a shared interest softens to Neutral; a neutral pair
// with one becomes Good; a good pair with one becomes Kindred.
export function vibeCheck(oracleA, oracleB) {
  const baseTier = compatibilityTier(oracleA.type, oracleB.type);
  let liftReason = null;
  if (sharesInterest(oracleA, oracleB)) liftReason = 'shared-interest';
  else if (attitudesCompatible(oracleA.attitude, oracleB.attitude)) liftReason = 'compatible-attitudes';
  const tier = liftReason ? liftTier(baseTier) : baseTier;
  return {
    tier,
    baseTier,
    lifted: !!liftReason,
    liftReason,
    reason: liftReason,
    vibing: tierEffects(tier).vibing,
  };
}

// chrGain(hours, { dailyBudgetUsed, ranchChrGained, tier })
// hours: full hours at the Ranch (partial hours do not count — caller floors).
// The CHR rate follows the compatibility tier: kindred +1 per 45 min,
// good/neutral +1 per hour, clash +1 per 2 hours. The shared 5h daily
// budget counts HOURS, not points — a kindred hour still uses 1 budget hour.
// Returns { chrGained, budgetUsed, hoursCounted }.
export function chrGain(hours, { dailyBudgetUsed = 0, ranchChrGained = 0, tier = 'neutral' } = {}) {
  const fullHours = Math.floor(hours);
  const budgetLeft = Math.max(0, DAILY_CHR_BUDGET_HOURS - dailyBudgetUsed);
  const capLeft = Math.max(0, RANCH_CHR_CAP - ranchChrGained);
  const hoursCounted = Math.min(fullHours, budgetLeft);
  const minutesPerPoint = tierEffects(tier).chrMinutesPerPoint;
  const points = Math.floor((hoursCounted * 60) / minutesPerPoint);
  const chrGained = Math.min(points, capLeft);
  return { chrGained, budgetUsed: dailyBudgetUsed + hoursCounted, hoursCounted };
}

// Familiarity gained in the other Oracle's Expert skill for `hours` spent together.
// CHR speeds learning (+5% per CHR point above 10); shiny Oracles learn 25% faster.
// A clash pair learns +10% Familiarity (friction teaches — doc §9).
export function familiarityGain(hours, chr, isShiny = false, tier = 'neutral') {
  const chrBonus = 1 + Math.max(0, chr - 10) * 0.05;
  const shinyBonus = isShiny ? 1.25 : 1;
  const clashBonus = tierEffects(tier).familiarityMultiplier;
  // Round to 2dp so game values stay clean (25 * 1.1 is 27.500000000000004 raw).
  return Math.round(FAMILIARITY_PER_HOUR * hours * chrBonus * shinyBonus * clashBonus * 100) / 100;
}

// EXP trickle per hour at the Ranch: base 2/h, +2/h while vibing at Good
// (4/h), +4/h at Kindred (6/h). Accepts a tier string ('kindred' | 'good' |
// 'neutral' | 'clash'), or a boolean for the old call shape (true = Good,
// false = no vibe). Neutral and clash both earn the base 2/h only.
export function ranchExpPerHour(tierOrVibing) {
  if (typeof tierOrVibing === 'string') return tierEffects(tierOrVibing).expPerHour;
  if (tierOrVibing === true) return BASE_EXP_PER_HOUR + VIBE_EXP_PER_HOUR;
  return BASE_EXP_PER_HOUR;
}

// Roll the per-vibing-hour skill pickup (Okay skill from the other Oracle).
// ~10% at Good, ~20% at Kindred, 0% when not vibing. rng injectable for
// tests. The second arg accepts a tier string, or defaults to 'good'
// (the old call shape, ~10%). Returns true when a skill is picked up.
export function rollVibeSkillPickup(rng = Math.random, tier = 'good') {
  return rng() < tierEffects(tier).skillPickupChance;
}

// Add a learned skill, enforcing the 2-learned-skills max (3rd replaces oldest).
// Returns a NEW array.
export function learnSkill(learnedSkills, skillName) {
  const next = [...(learnedSkills || [])];
  if (next.includes(skillName)) return next;
  next.push(skillName);
  while (next.length > MAX_LEARNED_SKILLS) next.shift();
  return next;
}

// --- Timer helpers ---
// Elapsed ms -> whole hours + remaining minutes (the Ranch timer shows h + m, ticking live).
export function elapsedHoursMinutes(elapsedMs) {
  const totalMinutes = Math.floor(Math.max(0, elapsedMs) / 60000);
  return { hours: Math.floor(totalMinutes / 60), minutes: totalMinutes % 60 };
}

export function formatElapsed(elapsedMs) {
  const { hours, minutes } = elapsedHoursMinutes(elapsedMs);
  if (hours === 0) return `${minutes}m`;
  return `${hours}h ${minutes}m`;
}

// Whole hours in an elapsed span (CHR only counts full hours).
export function fullHours(elapsedMs) {
  return Math.floor(Math.max(0, elapsedMs) / 3600000);
}
