// Oracles — Wren's written lines (pure data, no DOM).
// Source: oracles-battle-system-design.md v6 §8.
// PLACEHOLDER: Wren is a character with FIXED written lines, never AI chat.
// Chris rewrites these lines; the keys are the structure the UI reads.
export const WREN_LINES = {
  greetings: [
    'Welcome back to the Sanctuary!',
    'Hello there! The Oracles have been waiting for you.',
    'Good to see you — the nests are warm and the Oracles are lively today.',
  ],
  firstVisit: [
    'Welcome to Breachlings! I am Wren, keeper of the Aeons who broke the firewall.',
    'Every Oracle here was caught by the firewall — spirits of the digital realm, every one.',
    'Your first egg is waiting in the Hatchery. Give it some love and it will hatch before you know it.',
  ],
  tips: [
    'Tip: your egg hatches after any 10 actions on the site — posting, shopping, listening, browsing. It all counts!',
    'Tip: the closer your egg gets to hatching, the faster it rocks in its nest.',
    'Tip: a happy Oracle earns +10% EXP. Feed, play, and rest with yours every day.',
    'Tip: Oracles learn new skills from each other at the Ranch — drop yours off and let it socialize.',
    'Tip: type matchups matter more than levels. Check the Dex before a big battle.',
    'Tip: shiny Oracles are rare — 1 in 1024 hatches. If yours sparkles, show it off!',
  ],
  hatchery: [
    'This is the Hatchery — where eggs wait in their nests and spirits hatch.',
    'Three nests, three chances. Extra eggs come from the market.',
    'Watch the rocking — slow at first, faster and faster as hatching gets closer.',
  ],
  ranch: [
    'The Ranch is down below — drop your Oracle off and let it play with the others.',
    'Oracles at the Ranch gain CHR the longer they stay — up to 5 hours a day, shared across all your Oracles.',
    'If two Oracles vibe, they learn from each other even faster. Watch for the spark!',
  ],
  battle: [
    'The battle page is where the captured spirits test each other.',
    'Pick your party of three, then choose 1v1 or 2v2. The faster Oracle goes first!',
    'Win streaks pay Lucre — 100, then 200, then 300. Ten wins earns you a Common Candy.',
  ],
  mall: [
    'The Mall is where Lucre gets spent — capes, hats, frames, all cosmetic, all fair.',
    'Nothing in the Mall changes a battle. It only changes how good your Oracle looks winning it.',
  ],
  dex: [
    'The Digital Grimoire is the Oracle wiki — everything you have seen in battle or at the Ranch.',
    'Battle a species 5, 10, 15 times to unlock more of its entry. Own one and you see everything.',
  ],
  eggReady: [
    'Your egg is ready! It is rocking fit to burst — go see it hatch!',
  ],
};

export function wrenLine(category, index = 0) {
  const lines = WREN_LINES[category];
  if (!lines || !lines.length) return '';
  return lines[index % lines.length];
}
