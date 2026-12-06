// Oracles — birth-sign compatibility matrix (pure data + helpers, no DOM).
// Source: oracles-battle-system-design.md v8 §9. Exact matrix, verbatim.
// Your Oracle's sign down the side, the other Oracle's sign across the top.
// ★★ = kindred (great vibe) · ★ = good vibe · — = neutral · ✕ = clash.
// The matrix is the base layer of the Ranch vibe system: it decides whether
// two Oracles vibe at all, and how strongly. A shared interest OR attitudes
// that get along lifts a pair ONE tier (max ★★) — see ranch.js vibeCheck.
// The matrix is symmetric: every pair reads the same from either side.

export const COMPAT_TIERS = ['kindred', 'good', 'neutral', 'clash'];

export const TIER_SYMBOLS = { kindred: '★★', good: '★', neutral: '—', clash: '✕' };
export const TIER_LABELS = { kindred: 'Kindred', good: 'Good vibe', neutral: 'Neutral', clash: 'Clash' };

// Tier effects (doc v8 §9, rates proposed — see §15):
// kindred: base 2 EXP/h + 4/h (6/h total), ~20% skill pickup/h, +1 CHR per 45 min.
// good: base 2 EXP/h + 2/h (4/h total), ~10% skill pickup/h, +1 CHR per hour.
// neutral: base 2 EXP/h only, no pickup, +1 CHR per hour (socializing still earns CHR).
// clash: base 2 EXP/h only, no pickup, +1 CHR per 2 hours — BUT Familiarity +10%.
export const TIER_EFFECTS = {
  kindred: { expPerHour: 6, skillPickupChance: 0.2, chrMinutesPerPoint: 45, familiarityMultiplier: 1, vibing: true },
  good: { expPerHour: 4, skillPickupChance: 0.1, chrMinutesPerPoint: 60, familiarityMultiplier: 1, vibing: true },
  neutral: { expPerHour: 2, skillPickupChance: 0, chrMinutesPerPoint: 60, familiarityMultiplier: 1, vibing: false },
  clash: { expPerHour: 2, skillPickupChance: 0, chrMinutesPerPoint: 120, familiarityMultiplier: 1.1, vibing: false },
};

// Rows = your sign, columns = their sign. Order:
// Terra, Neptune, Jupitar, Trivia, Vulcan, Aether, Apollo, Minerva, Bellona, Nox.
const MATRIX_ROWS = {
  Terra: ['kindred', 'kindred', 'clash', 'good', 'kindred', 'good', 'clash', 'good', 'kindred', 'neutral'],
  Neptune: ['kindred', 'kindred', 'good', 'kindred', 'clash', 'good', 'neutral', 'good', 'clash', 'kindred'],
  Jupitar: ['clash', 'good', 'kindred', 'clash', 'kindred', 'kindred', 'kindred', 'clash', 'good', 'neutral'],
  Trivia: ['good', 'kindred', 'clash', 'kindred', 'clash', 'good', 'kindred', 'good', 'neutral', 'kindred'],
  Vulcan: ['kindred', 'clash', 'kindred', 'clash', 'kindred', 'good', 'good', 'clash', 'kindred', 'good'],
  Aether: ['good', 'good', 'kindred', 'good', 'good', 'kindred', 'kindred', 'kindred', 'clash', 'clash'],
  Apollo: ['clash', 'neutral', 'kindred', 'kindred', 'good', 'kindred', 'kindred', 'good', 'neutral', 'clash'],
  Minerva: ['good', 'good', 'clash', 'good', 'clash', 'kindred', 'good', 'kindred', 'kindred', 'kindred'],
  Bellona: ['kindred', 'clash', 'good', 'neutral', 'kindred', 'clash', 'neutral', 'kindred', 'kindred', 'neutral'],
  Nox: ['neutral', 'kindred', 'neutral', 'kindred', 'good', 'clash', 'clash', 'kindred', 'neutral', 'kindred'],
};

export const SIGN_ORDER = ['Terra', 'Neptune', 'Jupitar', 'Trivia', 'Vulcan', 'Aether', 'Apollo', 'Minerva', 'Bellona', 'Nox'];

// Same sign is always kindred (they understand each other instantly).
// Base tier for a pair of signs; unknown/missing signs read as neutral.
export function compatibilityTier(signA, signB) {
  if (!signA || !signB) return 'neutral';
  if (signA === signB) return 'kindred';
  const row = MATRIX_ROWS[signA];
  if (!row) return 'neutral';
  return row[SIGN_ORDER.indexOf(signB)] || 'neutral';
}

// One tier up (max kindred): clash -> neutral -> good -> kindred.
export function liftTier(tier) {
  if (tier === 'clash') return 'neutral';
  if (tier === 'neutral') return 'good';
  return 'kindred';
}

export function tierEffects(tier) {
  return TIER_EFFECTS[tier] || TIER_EFFECTS.neutral;
}
