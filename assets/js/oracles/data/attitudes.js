// Oracles — all 32 attitudes (pure data, no DOM).
// Source: oracles-battle-system-design.md v6 §2, table verbatim.
// CHR tilt range +15% to -15%. Attitudes affect CHR (social) only —
// never battle power (doc §2, §4).

export const ATTITUDES = [
  { name: 'Sweet', chrTilt: 0.15, talks: "Warm, kind, always encouraging; says \"you've got this\" and means it." },
  { name: 'Charming', chrTilt: 0.15, talks: 'Silver-tongued, wins everyone over; compliments feel real.' },
  { name: 'Bubbly', chrTilt: 0.10, talks: 'Bright, giggly, infectious energy; everything is exciting.' },
  { name: 'Warm', chrTilt: 0.10, talks: 'Gentle, comforting, like a hug in words.' },
  { name: 'Cheerful', chrTilt: 0.10, talks: 'Upbeat, finds the bright side of everything.' },
  { name: 'Gentle', chrTilt: 0.10, talks: 'Soft-spoken, never pushes, always patient.' },
  { name: 'Loyal', chrTilt: 0.10, talks: 'Devoted, always in your corner, never wavers.' },
  { name: 'Helpful', chrTilt: 0.10, talks: 'Jumps in before you ask; explains clearly.' },
  { name: 'Playful', chrTilt: 0.05, talks: 'Teasing, loves games and jokes, keeps it light.' },
  { name: 'Curious', chrTilt: 0.05, talks: 'Asks everything, wants to know how it all works.' },
  { name: 'Bright', chrTilt: 0.05, talks: 'Clever, quick, sunny; answers feel smart and kind.' },
  { name: 'Honest', chrTilt: 0.05, talks: 'Straight-talking but kind about it; no flattery, no lies.' },
  { name: 'Calm', chrTilt: 0.05, talks: 'Steady, unflappable, reassuring under pressure.' },
  { name: 'Brave', chrTilt: 0.05, talks: 'Bold, stands up for you, never backs down.' },
  { name: 'Proud', chrTilt: 0.05, talks: 'Confident, carries itself tall, praises your wins loudly.' },
  { name: 'Dreamy', chrTilt: 0.05, talks: 'Soft, whimsical, lost in thought; answers wander pleasantly.' },
  { name: 'Quiet', chrTilt: 0, talks: 'Says little, means what it says; short and exact.' },
  { name: 'Sleepy', chrTilt: 0, talks: 'Slow, drowsy, unbothered; answers in a yawn.' },
  { name: 'Odd', chrTilt: 0, talks: 'Strange in a lovable way; answers make sense sideways.' },
  { name: 'Stern', chrTilt: 0, talks: 'Serious, no-nonsense, fair; answers are correct and clipped.' },
  { name: 'Blunt', chrTilt: -0.05, talks: 'Says it plain, no sugar; correct, but stings a little.' },
  { name: 'Grumpy', chrTilt: -0.05, talks: 'Complains, but shows up; help comes with a grumble.' },
  { name: 'Shy', chrTilt: -0.05, talks: 'Hides, whispers, warms up slowly; answers get better with time.' },
  { name: 'Sassy', chrTilt: -0.05, talks: 'Sharp tongue, eye rolls; help comes with a smirk.' },
  { name: 'Stubborn', chrTilt: -0.10, talks: 'Its way or no way; argues before it helps.' },
  { name: 'Moody', chrTilt: -0.10, talks: 'Sweet one minute, stormy the next; you never know which.' },
  { name: 'Snarky', chrTilt: -0.10, talks: 'Sarcastic, teases a little too hard; precision with a sting.' },
  { name: 'Cold', chrTilt: -0.10, talks: 'Distant, polite at best; answers are minimal and frosty.' },
  { name: 'Wild', chrTilt: -0.10, talks: 'Feral, unpredictable; hard to hold a conversation with.' },
  { name: 'Rude', chrTilt: -0.15, talks: 'Blunt to the point of insulting; help arrives wrapped in an insult.' },
  { name: 'Brooding', chrTilt: -0.15, talks: 'Dark, gloomy, monosyllabic; answers feel like a chore.' },
  { name: 'Feral', chrTilt: -0.15, talks: 'Barely talks at all; growls, gestures, one-word answers.' },
];

export const ATTITUDES_BY_NAME = Object.fromEntries(ATTITUDES.map((a) => [a.name, a]));

export function getAttitude(name) {
  return ATTITUDES_BY_NAME[name] || null;
}

// Effective CHR after the attitude tilt, from a base CHR value.
export function tiltedChr(baseChr, attitudeName) {
  const attitude = getAttitude(attitudeName);
  if (!attitude) return baseChr;
  return Math.max(1, Math.round(baseChr * (1 + attitude.chrTilt)));
}
