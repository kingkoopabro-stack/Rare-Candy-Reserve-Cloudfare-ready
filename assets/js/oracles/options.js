// Oracles — Options (pure data + helpers, no DOM).
// Source: oracles-battle-system-design.md v7 §8 (Options area, Phase 1).
// Options are saved per user and apply immediately, no restart.
// The UI calls these helpers; this module never touches the DOM.

export const ANIMATION_MODES = ['FULL', 'REDUCED'];

export const DEFAULT_OPTIONS = {
  music: true, // Music while playing: ON
  sfx: true, // Sound effects: ON
  animations: 'FULL', // Game animations: FULL | REDUCED
  battleNotifications: true, // Battle notifications: ON
  eggTradeNotifications: true, // Egg + trade notifications: ON
  showCompanion: true, // Show companion sprite: ON
  reduceFlashing: false, // Reduce flashing: OFF
  gbOpacity: 0.55, // Explore Game Boy overlay opacity (Dec 7, 2026)
};

export function isReducedAnimations(options) {
  return (options || DEFAULT_OPTIONS).animations === 'REDUCED';
}

export function shouldPlayMusic(options) {
  return (options || DEFAULT_OPTIONS).music === true;
}

export function shouldPlaySfx(options) {
  return (options || DEFAULT_OPTIONS).sfx === true;
}

export function shouldShowCompanion(options) {
  return (options || DEFAULT_OPTIONS).showCompanion === true;
}

// When ON: no rapid flashes, no sparkle bursts — shiny sparkles become a still ★ badge.
export function reduceFlashing(options) {
  return (options || DEFAULT_OPTIONS).reduceFlashing === true;
}

// What REDUCED changes (for the UI to explain / apply).
export function describeAnimationMode(options) {
  if (!isReducedAnimations(options)) {
    return {
      mode: 'FULL',
      changes: [
        'Idle loops play on all Oracle sprites.',
        'Screen shake, hit flash, and particles play in battle.',
        'Full transitions between screens.',
        'Mall walk-in animation plays on first visit.',
        'Hatching plays the full hatching animation.',
      ],
    };
  }
  return {
    mode: 'REDUCED',
    changes: [
      'Static sprites instead of idle loops.',
      'No screen shake.',
      'Shorter transitions.',
      'Mall walk-in replaced by a frozen-frame menu.',
      'Hatching animation replaced by a still frame.',
    ],
  };
}

// Shiny presentation under the current options: sparkles, or a still ★ badge.
export function shinyPresentation(options) {
  if (reduceFlashing(options)) return { sparkles: false, badge: '★', note: 'still ★ badge (reduce flashing ON)' };
  return { sparkles: true, badge: '★', note: 'sparkle animation' };
}
