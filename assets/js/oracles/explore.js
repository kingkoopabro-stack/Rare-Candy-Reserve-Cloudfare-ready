// Aeons — Explore mode (Dec 7, 2026, Chris). Tile/block overworld in the
// classic handheld style: start in your room, go downstairs, walk out into
// a small original town (Lantern Hollow), tall-grass wild Aeon encounters,
// capture-disc throws, Game Boy overlay controls (touch + keyboard).
// Original map/art/names only — no copied game assets.
// Pure map logic is exported for tests; DOM/canvas lives in mountExplore().

import { SPECIES, getSpecies } from './data/species.js';
import { createOracleInstance, createBattle, takeTurn, availableMoves, affordableMoves, applyExp } from './engine.js';
import { NUDGE, getMoveById } from './data/moves.js';
import { LUCRE_PAYOUTS_PROPOSED, rollNpcFormat, buildNpcTeam, expMultiplierForNpc } from './battle-rules.js';
import { createVoicePlayer } from './cutscene-voice.js?v=1';

export const ENCOUNTER_RATE = 0.12; // PROPOSED — Chris confirms (per tall-grass step)
export const ENCOUNTER_COOLDOWN_STEPS = 3; // PROPOSED — grace steps after an encounter
export const DOWNSTAIRS_LINE = 'damn I miss moms. Wonder where she is?';
export const BOUNDARY_LINE = "I better turn back or someone will go looking for me... won't be my mom though.";
export const TOWN_NAME = 'Lantern Hollow';

// Tile legend. Walkable: . , G F R D M N U S(openings are doors/stairs)
// Solid: # W B T C K P f ~ ^ H L ! (boundary) and furniture letters per map.
export const SOLID = new Set(['#', 'W', 'B', 'T', 'C', 'K', 'P', 'f', '~', '^', 'H', 'L', '!', 'b', 'd', 's', 'V']);
export const DOOR_TILES = { D: 'door', M: 'mall', N: 'ranch', U: 'stairs-up', S: 'stairs-down', E: 'exit', 1: 'diner', 2: 'library', 3: 'podhouse', 4: 'gym', 5: 'research', 6: 'lab', 7: 'forest' };

export const MAPS = {
  room: {
    name: 'Your room',
    spawn: { x: 4, y: 3, dir: 'down' },
    rows: [
      '##########',
      '#WW..bb.P#',
      '#....RR..#',
      '#.B..RRd.#',
      '#.B......#',
      '#....TT..#',
      '####S#####',
    ],
    signs: { '7,3': 'Your desk. Sketches of Aeons you have not met yet.', '2,3': 'Your bed. Still warm. The day is not going to explore itself.' },
  },
  downstairs: {
    name: 'Downstairs',
    spawn: { x: 4, y: 1, dir: 'down' },
    rows: [
      '####U#####',
      '#........#',
      '#.CC..KKK#',
      '#.CC..K..#',
      '#....TT..#',
      '#.P......#',
      '####D#####',
    ],
    signs: { '2,2': 'The couch. Nobody on it. The house is quiet.', '7,2': 'Kitchen counter. A note you have read a hundred times.' },
  },
  town: {
    name: TOWN_NAME,
    spawn: { x: 5, y: 6, dir: 'down' },
    rows: [
      'TTTTTTTTTTTT7TTTTTTTTTTTTT',
      'T,,,,,,,,,,,.,,,,,,,,,,,,T',
      'T,^^^^^,,,,,.,,,,^^^^^,,,T',
      'T,HHHHH,,,,,.,,,,HHHHH,,,T',
      'T,HHHDHH,,,,.,,,,HH1HH,,,T',
      'T,,,,.,^^^^^,.,,,,,.,,,,,T',
      'T,,,,.,HHHHH,.,,,,,.,GGG,T',
      'T,FF,.,HH3HH,.,,LL,.,GGG,T',
      'T,,,,....,,,,,,,,,.,,GGG,T',
      'T,,,,.^^^^^^^^^^^,.,,,,,,T',
      '!,....HHHHHMHHHHH,....GGG!',
      'T,,,,.HHHHH.HHHHH,.,,GGG,T',
      'T,,,,,,,,,.,,,,,,.,^^^^^,T',
      'T,fffff,,,.,,,,,,.,,HHHH,T',
      'T,f,,,f,,,.,,GGGG,.,H2HH,T',
      'T,f,,,N,,,.,,GGGG,.,~~~~,T',
      'T,fffff,,,.,,GGGG,.,,,,,,T',
      'T,,,,,,,,,.,,,,,,,,,,,,,,T',
      'T,,,,,,,,,.,,,,,,FF,,,aV,T',
      'T,^^^^^,,,,.,,,,,,,,,,aH,T',
      'T,HHHHH,,,,.,,,,,,,,,,a6,T',
      'T,HH5HH,,,,.,,,,,,,,,,aH,T',
      'T,,,,.,,,,,.,,,,,,,,,,aa,T',
      'TTTTTTTTTTTT!TTTTTTTTTTTTT',
    ],
    signs: {
      '19,3': 'Lantern Diner. Smells like soup and somebody else\'s good decisions.',
      '9,6': 'Pod Keeper\'s cottage. A hand-painted sign: POD UPGRADES — FIRST ONE FREE.',
      '21,13': 'Lantern Hollow Library. Quiet outside. Somehow quieter inside.',
      '3,7': 'Flower bed. Somebody waters these every morning. You never see who.',
      '2,20': 'Breachlings Research Center. A taped sign: PLEASE KNOCK — STUDYING HOW TO SEND THEM HOME.',
      '23,18': 'A vending machine hums in a tucked-away alley. Crates, puddles, neon reflections. Nothing else. Probably.',
      '12,1': 'North gate: forest route to the next pin city. Tall grass, taller trees.',
    },
  },
  diner: {
    name: 'Lantern Diner',
    spawn: { x: 5, y: 6, dir: 'up' },
    rows: [
      '############',
      '#KKKK..TT..#',
      '#..........#',
      '#.TT....TT.#',
      '#.TT....TT.#',
      '#....PP....#',
      '#..........#',
      '#####E######',
    ],
    signs: { '2,1': 'Soup of the day: something with lantern peppers. It glows a little.' },
  },
  podhouse: {
    name: "Pod Keeper's Cottage",
    spawn: { x: 5, y: 6, dir: 'up' },
    rows: [
      '############',
      '#.bb....bb.#',
      '#..........#',
      '#..TT..TT..#',
      '#..........#',
      '#.P..RR..P.#',
      '#..........#',
      '#####E######',
    ],
    signs: { '2,1': 'Spare pod shells, polished and humming softly.' },
  },
  library: {
    name: 'Lantern Hollow Library',
    spawn: { x: 5, y: 7, dir: 'up' },
    rows: [
      '############',
      '#bb.bb..bb4#',
      '#..........#',
      '#.bb....bb.#',
      '#..........#',
      '#.bb....bb.#',
      '#....TT....#',
      '#..........#',
      '#####E######',
    ],
    signs: {
      '2,1': 'Star charts and tide tables. Someone has dog-eared every page about the moon.',
      '9,1': 'A plain door. STORAGE, says the sign. The handle is polished from use.',
    },
  },
  research: {
    name: 'Breachlings Research Center',
    spawn: { x: 5, y: 6, dir: 'up' },
    rows: [
      '############',
      '#KK..bb..KK#',
      '#..........#',
      '#.TT....TT.#',
      '#..........#',
      '#..PP..PP..#',
      '#..........#',
      '#####E######',
    ],
    signs: {
      '2,1': 'A whiteboard: FIREWALL VULNERABILITY — PATCH IN PROGRESS. Under it, smaller: "They seem scared, not dangerous."',
      '9,1': 'Charts of Breachling sightings. Every arrow points away from the firewall, toward home — wherever that is.',
    },
  },
  gym: {
    name: 'Nox Gym — under the library',
    spawn: { x: 5, y: 7, dir: 'up' },
    rows: [
      '############',
      '#..PP..PP..#',
      '#..........#',
      '#.,,,,,,,,.#',
      '#.,,,,,,,,.#',
      '#.,,,,,,,,.#',
      '#..........#',
      '#..L....L..#',
      '#####E######',
    ],
    signs: { '3,1': 'A crescent banner, hand-stitched. The stitches are perfect.' },
  },
  lab: {
    name: 'Secret Lab',
    spawn: { x: 5, y: 6, dir: 'up' },
    rows: [
      '############',
      '#KK..PP..KK#',
      '#..........#',
      '#.TT....TT.#',
      '#....PP....#',
      '#..........#',
      '#..........#',
      '#####E######',
    ],
    signs: {
      '2,1': 'A fancy machine with two egg cradles — pink and blue. Floppy discs slot in the side.',
      '9,1': 'Charts of Aeon evolution. Someone has circled every floppy-disc note three times.',
    },
  },
  forest: {
    name: 'Forest Route — to the next pin city',
    spawn: { x: 7, y: 10, dir: 'up' },
    rows: [
      'TTTTTT!TTTTTTT',
      'T,GG,,.,,GG,,T',
      'T,GG,,.,,GG,TT',
      'TT,,,F.,,,,G,T',
      'T,GGGG.,GGGG,T',
      'T,GGGG.,GGGG,T',
      'TT,,,,.,,,,,TT',
      'T,FF,,.,,GG,,T',
      'T,GG,,.,,GG,,T',
      'T,,,,,.,,,,,,T',
      'TTTTTTTETTTTTT',
    ],
    signs: {
      '7,1': 'A weathered sign: NEXT PIN CITY — through the forest. The gate beyond is not open yet.',
      '3,3': 'Forest flowers. The city neon is just a glow behind the trees now.',
    },
  },
};

// Where each door tile leads: { map, x, y, dir } or { route } for existing areas.
export const DOOR_TARGETS = {
  'room:S': { map: 'downstairs', x: 4, y: 1, dir: 'down', line: DOWNSTAIRS_LINE },
  'downstairs:U': { map: 'room', x: 4, y: 5, dir: 'up' },
  'downstairs:D': { map: 'town', x: 5, y: 6, dir: 'down' },
  'town:D': { map: 'downstairs', x: 4, y: 5, dir: 'up' },
  'town:M': { route: 'mall' },
  'town:N': { route: 'ranch' },
  'town:1': { map: 'diner', x: 6, y: 6, dir: 'up' },
  'town:2': { map: 'library', x: 6, y: 7, dir: 'up' },
  'town:3': { map: 'podhouse', x: 6, y: 6, dir: 'up' },
  'diner:E': { map: 'town', x: 19, y: 5, dir: 'down' },
  'library:E': { map: 'town', x: 21, y: 15, dir: 'down' },
  'podhouse:E': { map: 'town', x: 9, y: 8, dir: 'down' },
  'library:4': { map: 'gym', x: 6, y: 7, dir: 'up' },
  'gym:E': { map: 'library', x: 9, y: 2, dir: 'down' },
  'town:5': { map: 'research', x: 5, y: 6, dir: 'up' },
  'research:E': { map: 'town', x: 4, y: 22, dir: 'down' },
  'town:6': { map: 'lab', x: 5, y: 6, dir: 'up', line: 'The shutter rolls up. Neon, machine hum, egg cradles — the Secret Lab.' },
  'lab:E': { map: 'town', x: 23, y: 20, dir: 'left' },
  'town:7': { map: 'forest', x: 7, y: 9, dir: 'up', line: 'Forest route. The city glow fades behind the trees.' },
  'forest:E': { map: 'town', x: 12, y: 1, dir: 'down' },
};

export function tileAt(mapId, x, y) {
  const map = MAPS[mapId];
  if (!map || y < 0 || y >= map.rows.length) return '!';
  const row = map.rows[y];
  if (x < 0 || x >= row.length) return '!';
  return row[x];
}
export function isWalkable(mapId, x, y) {
  return !SOLID.has(tileAt(mapId, x, y));
}
export const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

// Pure step: given {map,x,y,dir} and a direction, returns the outcome.
// kind: 'move' | 'blocked' | 'boundary' | 'door'
export function stepExplore(pos, dir) {
  const [dx, dy] = DIRS[dir];
  const nx = pos.x + dx, ny = pos.y + dy;
  const tile = tileAt(pos.map, nx, ny);
  if (tile === '!') return { kind: 'boundary', pos: { ...pos, dir }, line: BOUNDARY_LINE };
  if (SOLID.has(tile)) return { kind: 'blocked', pos: { ...pos, dir }, tile, x: nx, y: ny };
  const next = { map: pos.map, x: nx, y: ny, dir };
  if (DOOR_TILES[tile]) return { kind: 'door', pos: next, tile, target: DOOR_TARGETS[`${pos.map}:${tile}`] || null };
  return { kind: 'move', pos: next, tile };
}

// Secret Lab gate (Chris, Dec 9): tucked in a neo-Shibuya alley, hidden
// and inert until BOTH (a) an Aeon in the party reaches level 4+ AND
// (b) the player has heard the NPC story hint about the lab/alley.
// Before that the alley is ordinary — plain shutter, no access.
export const LAB_UNLOCK_LEVEL = 4;
export const LAB_HINT_NPC_ID = 'scientist-sable';
export const LAB_HINT_LINES = [
  'Dr. Sable: Wait. Your Aeon — level 4 already? You are ready to hear this.',
  'Dr. Sable: There is a lab. Not ours. Tucked in an alley southeast of town, past the vending machine, where the neon reflects in the puddles.',
  'Dr. Sable: The shutter only opens for trainers who know to look. Bring floppy discs — the machine in there evolves Aeons with them.',
  'Dr. Sable: Tell no one I told you. Especially not the professor. …Especially not Kit.',
];
export const LAB_LOCKED_LINE = 'A plain shutter in a tucked-away alley. Crates, puddles, a humming vending machine. Nothing here. Probably.';
export function labGateState(party, story = {}) {
  const levels = (party || []).map((o) => (typeof o === 'number' ? o : o?.level || 0));
  const maxLevel = levels.length ? Math.max(...levels) : 0;
  const levelOk = maxLevel >= LAB_UNLOCK_LEVEL;
  const hintHeard = !!story.labHintHeard;
  return { maxLevel, levelOk, hintHeard, unlocked: levelOk && hintHeard };
}

// One-time Secret Lab intro (Chris, Dec 9): walk in on Dr. Edbert
// accidentally blowing up a test, slow soot-faced turn, handshake, then
// his explanation — anime scene, tap to advance, skippable, fade out.
// Chris typed "bound"/"radiatino" (dictation); in-game uses bond/radiation.
export const LAB_INTRO_SEQUENCE = [
  { id: 'explosion', expression: 'shock', voice: null, lines: [
    'BOOM. A test rig pops in a shower of sparks, and smoke rolls across the lab.',
  ] },
  { id: 'turn', expression: 'cough', voice: 'edbert-cough', lines: [
    'The scientist turns around slowly… soot all over his face.',
  ] },
  { id: 'handshake', expression: 'grin', voice: 'edbert-intro', lines: [
    "Dr. Edbert: I'm Dr. Edbert, or Edbert E. Lution is my full name not that YOU need it, who sent you by the way?",
  ] },
  { id: 'explaining', expression: 'listening', voice: 'player-mumble', lines: [
    '(You explain who sent you, and why you came.)',
  ] },
  { id: 'explain', expression: 'serious', voice: 'edbert-explain', lines: [
    'Dr. Edbert: oh that makes more sense, well time to show you some stuff I discovered about the magical bond between low dose radiation and the Aeons we have entering our world in droves, let me explain.',
  ] },
];
export function shouldPlayLabIntro(story = {}) { return !story.labIntroSeen; }

export function rollEncounter(tile, stepsSinceEncounter, rng = Math.random) {
  if (tile !== 'G') return false;
  if (stepsSinceEncounter < ENCOUNTER_COOLDOWN_STEPS) return false;
  return rng() < ENCOUNTER_RATE;
}

// Early-game scaling (Chris, Dec 7): starting-route curve like Pokemon —
// town grass starts at level 1-3 with new unseen species (Sproutle/Driplet
// at 1-2), then scales up as the player wins battles / earns badges.
export const EARLY_SPECIES = ['sproutle', 'driplet', 'voidpup', 'boulderbit', 'bloopfin', 'sparkit', 'murmlet'];
export const PREVIEW_SPECIES = ['briarback', 'dreadwindow']; // second stages previewed early, not catchable yet
export function pickWild(leadLevel, rng = Math.random, progress = {}) {
  const wins = progress.wins || 0;
  const badges = progress.badges || 0;
  const early = wins < 5 && badges === 0;
  const pool = early
    ? EARLY_SPECIES.map(getSpecies).filter(Boolean)
    : SPECIES.filter((sp) => sp.rarity === 'common');
  const species = pool[Math.floor(rng() * pool.length)] || SPECIES[0];
  let level;
  if (early) {
    const r = rng();
    level = r < 0.5 ? 1 : r < 0.85 ? 2 : 3;
    if (species.id === 'sproutle' || species.id === 'driplet') level = Math.min(level, 2);
  } else {
    const center = Math.max(2, (leadLevel || 1) + Math.floor(wins / 6) + badges);
    level = Math.max(2, center + Math.floor(rng() * 5) - 2);
  }
  return { speciesId: species.id, level };
}

// --- Malawar install (Chris, Dec 7) ---
// Floating "click me" popup in the grass. Install +25% per turn unless the
// player interrupts with a Jupitar (electric) / Neptune (water) move or an
// antivirus-style item that turn — interrupt resets install to 0. At 25%
// Malawar's next turn deals 2x damage. At 100% the player's Aeon is
// confused with a 50/50 self-hit chance.
export const MALAWAR_ID = 'malawar';
export const INSTALL_STEP = 25;
export const INSTALL_INTERRUPT_TYPES = ['Jupitar', 'Neptune'];
export const INSTALL_INTERRUPT_ITEMS = ['clarity-mint', 'antidote', 'full-cure'];
export function nextInstall(install, interrupted) {
  if (interrupted) return 0;
  return Math.min(100, (install || 0) + INSTALL_STEP);
}
export function malawarLevel(progress = {}) {
  return Math.min(5, 2 + (progress.badges || 0) + Math.floor((progress.wins || 0) / 10));
}
// Research milestones: study Breachlings to send them home. Seen-count
// tiers the professor rewards (Lucre amounts PROPOSED).
export const RESEARCH_TIERS = [
  { seen: 3, lucre: 50 },
  { seen: 6, lucre: 100 },
  { seen: 10, lucre: 200 },
];
export function researchTierFor(seenCount) {
  let tier = 0;
  RESEARCH_TIERS.forEach((t, i) => { if (seenCount >= t.seen) tier = i + 1; });
  return tier;
}

// ------------------------------------------------------------------ Story
// Breachlings story intro (Chris, Dec 7): study them to send them home.
// Opening cutscene plays on first Explore entry (skippable B/START,
// replayable from the START menu). Original code-drawn SVG art only.
// NOTE: "Dr. Birch" is Chris's placeholder — Birch is a Pokemon professor
// name and needs an original rename before this is final.
export const PROFESSOR_NAME = 'Dr. Birch'; // PLACEHOLDER — rename needed
export const INTRO_SEQUENCE = [
  { id: 'living-room', lines: [
    'A day off. Couch, TV, and absolutely nothing happening in Lantern Hollow. As usual.',
  ] },
  { id: 'news', lines: [
    'Anchor: Breaking news from Lantern Hollow. Strange creatures have been appearing around town — scientists are calling them Breachlings.',
  ] },
  { id: 'interview', lines: [
    'Dr. Sable: Please, do not approach them until we learn more. Somehow, these creatures squeezed through our firewall.',
    "Dr. Sable: It's been on the fritz since they found the vulnerability, but we're working fast to repair it.",
    'Dr. Sable: Our goal is to study the Breachlings gently, learn where they came from — and how to send them back home.',
    'Anchor: Until then, officials ask everyone to stay calm, stay home, and leave the tall grass alone.',
  ] },
  { id: 'reaction', lines: [
    'Squeezed through the firewall… and they want us to just stay home?',
  ] },
  { id: 'run-out', lines: [
    'Nope. Not staying home.',
  ] },
];
export const NEIGHBOR_NAME = 'Willa'; // female greeter (Chris, Dec 7) — name invented, flag for Chris
export const NEIGHBOR_INTRO_LINES = [
  'Willa: Hey! Have you heard the news? Breachlings — actually here in Lantern Hollow!',
  'Willa: Quick version: D-pad or arrow keys to walk. A talks to people and checks things. Hold B to run.',
  "Willa: Tall grass rustles with wild Aeons. Battle with moves — watch your SP — or throw a capture disc. Jimbob's in the Mall sells discs.",
  "Willa: Caught Aeons teleport to your storage pod. It holds 3 to start; the Pod Keeper's cottage does the first upgrade free.",
  'Willa: The Mall is the big building south. Diner, library, Research Center — go in anywhere, folks talk. Some even hand out free stuff.',
  'Willa: And keep an ear out: rumor says a gym leader is hiding somewhere in town. A badge would prove you are ready to help study these Breachlings.',
  'Willa: The scientists want to send them home someday. Me? I want to meet one first. See you in the grass!',
];
export const TOUR_STOPS = [
  { id: 'house', x: 5, y: 6, nx: 6, ny: 6, lines: [
    'Willa: This is your house. Obviously. You live here. Tour guide of the year, me.',
    'Willa: Quick version while we walk: D-pad or arrows to move, A to talk, hold B to run.',
  ] },
  { id: 'diner', x: 19, y: 5, nx: 18, ny: 5, lines: [
    'Willa: Lantern Diner! Mara cooks, Juno basically lives here, soup fixes most problems.',
    'Willa: Every building in town is enterable. Folks talk, some hand out free stuff. Go in anywhere.',
  ] },
  { id: 'mall', x: 11, y: 11, nx: 11, ny: 12, lines: [
    "Willa: And THIS is the Mall. Fountain, shops, Jimbob's capture discs, the item shop — spend Lucre, look fabulous.",
    'Willa: Caught Aeons teleport to your storage pod. Holds 3 to start; Pod Keeper cottage does the first upgrade free.',
  ] },
  { id: 'forgot', x: 14, y: 12, nx: 13, ny: 12, lines: [
    'Willa: And over there is… uh. The library? Research Center? Ranch gate? I definitely know this town.',
    'Willa: Okay I forget where everything else is. BUT I remember the important part. Follow me!',
  ] },
  { id: 'grass', x: 20, y: 8, nx: 19, ny: 8, lines: [
    'Willa: The grass forest! Trees, tall grass, Aeons hiding everywhere. Walk through and they jump out — random battles!',
    'Willa: They start tiny, level 1 to 3. Battle with moves, watch your SP, or throw a disc to catch one.',
    'Willa: One warning: if a floating popup window says "click me"… that is Malawar. Electric and water moves mess up its install. Do not just click it. …You are going to click it, aren\'t you.',
    'Willa: The scientists want to send the Breachlings home someday. Me? I want to meet one first. See you in the grass!',
  ] },
];
export const PROFESSOR_LINES = [
  `${PROFESSOR_NAME}: Ah, a trainer with questions. I study the Breachlings — how they slipped the firewall, and how we might one day send them home.`,
  `${PROFESSOR_NAME}: Battle basics: moves cost SP, so a strong move you cannot afford is just a wish. Type matchups matter too — a super-effective hit lands half again as hard.`,
  `${PROFESSOR_NAME}: Status matters. Sleep, poison, and confusion can turn a whole fight — cures live at the item shop, and Wake-Up Tea is exactly what it sounds like.`,
  `${PROFESSOR_NAME}: A capture disc teleports a caught Aeon to your storage pod. Study them, train them, treat them well — data gathered kindly is data we can trust.`,
  `${PROFESSOR_NAME}: Evolution? Ah. Some Aeons change form when they are ready. Come back when yours is, and I will teach you what we know. Not today. Not rushed.`,
];
export const PROFESSOR_REPEAT_LINES = [
  `${PROFESSOR_NAME}: Still studying, still hopeful. Every Aeon you raise kindly teaches us how to send them home.`,
  `${PROFESSOR_NAME}: Evolution takes readiness, not pressure. Come back when your Aeon is ready.`,
  `${PROFESSOR_NAME}: Remember: SP, type matchups, and a cure for sleep. The rest is heart.`,
];

// ------------------------------------------------------------------ NPCs
// Townsfolk (Chris, Dec 7): some wander a patrol in town, some keep their
// building. A-button dialogue, rotating lines. The clue chain to Minerva
// is spread across people — no map marker: diner cook -> library light,
// pod keeper -> discs hum near the library, grass watcher -> sleep combo,
// librarian -> the "storage" door. Colors are code-drawn chibi figures.
export const NPCS = [
  // Neighbor (Chris, Dec 7): waits outside your house at game start and
  // explains the mechanics; afterwards wanders near the house with hints.
  { id: 'neighbor-rowan', map: 'town', x: 6, y: 6, name: NEIGHBOR_NAME, hair: '#a63d5e', shirt: '#e07a2f',
    patrol: [[6, 6], [6, 8], [8, 8], [5, 8]],
    lines: [
      'Willa: The Research Center is south, past the Mall. The professor there knows more about Breachlings than anyone.',
      'Willa: Discs from Jimbob\'s, pod upgrades at the cottage, soup at the diner. Town has everything except answers.',
      'Willa: If an Aeon falls asleep mid-battle, Wake-Up Tea. Learned that one the snoring way.',
    ] },
  // Wandering townsfolk (patrol = waypoint loop, walkable tiles only)
  { id: 'plaza-pip', map: 'town', x: 8, y: 8, name: 'Pip', hair: '#d63c2f', shirt: '#2b6cb0',
    challenge: { species: ['sparkit', 'bloopfin'], line: 'Pip: Lanterns counted. Now — battle me! My Aeon versus yours, fair and square.' },
    gift: { itemId: 'citrus-soda', qty: 2, line: 'Pip: Here — two Citrus Sodas. Counting lanterns is thirsty work.' },
    patrol: [[8, 8], [11, 8], [11, 12], [8, 12]],
    lines: [
      "Pip: I counted the lanterns again. Same number. Suspicious.",
      "Pip: Capture discs come from Jimbob's in the Mall. Pod full? The disc bounces back — no waste.",
      "Pip: The library light stays on WAY past closing. Who reads that much?",
    ] },
  { id: 'grass-wrenna', map: 'town', x: 18, y: 12, name: 'Wrenna', hair: '#6b4226', shirt: '#588157',
    challenge: { species: ['sproutle', 'voidpup'], line: 'Wrenna: Grass watcher rules — you walk my grass, you battle my Aeon first.' },
    gift: { itemId: 'antidote', qty: 1, line: 'Wrenna: Take an Antidote. Grass bites back sometimes.' },
    patrol: [[18, 12], [18, 17], [16, 17], [16, 12]],
    lines: [
      "Wrenna: Tall grass east and south. Walk slow, discs ready.",
      "Wrenna: Heard about the Nox gym leader? Puts your Aeon to sleep, then hits it while it dreams. Bring a partner who can take a nap and a punch.",
      "Wrenna: Aether and Apollo moves hit Nox hard. Just saying.",
    ] },
  { id: 'mall-greeter', map: 'town', x: 9, y: 12, name: 'Bram', hair: '#20203a', shirt: '#c94f4f',
    gift: { itemId: 'atk-tonic', qty: 1, line: 'Bram: An ATK Tonic, on me. Mall greeters look out for trainers.' },
    patrol: [[9, 12], [14, 12], [14, 17], [9, 17]],
    lines: [
      "Bram: Mall's the big building. Fountain inside, Jimbob's held items, the works.",
      "Bram: First pod upgrade is free at the Pod Keeper's cottage, west side. After that it's 50 Lucre a pop.",
      "Bram: Someone in a crescent cloak buys soup at the diner every night. Never eats it there. Heads library-ward with it. Library's closed, mind.",
    ] },
  { id: 'diner-regular', map: 'town', x: 17, y: 5, name: 'Old Tam', hair: '#c9ccd6', shirt: '#8a6a4a',
    gift: { itemId: 'berry-juice', qty: 1, line: 'Old Tam: Berry Juice. Diner-pressed. Do not tell Mara I gave it away.' },
    patrol: [[17, 5], [20, 5], [20, 8], [16, 8]],
    lines: [
      "Old Tam: Diner soup'll fix what ails you. Mostly.",
      "Old Tam: Gym leader's hidden in this town, mark me. First badge isn't handed out at a counter.",
      "Old Tam: When your Aeon hits level 10, whole town celebrates. Tradition.",
    ] },
  // Building NPCs
  { id: 'cook-mara', map: 'diner', x: 3, y: 2, name: 'Mara the cook', hair: '#6b3fa0', shirt: '#e07a2f',
    gift: { itemId: 'lemonade', qty: 2, line: 'Mara: Two Lemonades for the road, hon. SP back in the tank.' },
    lines: [
      "Mara: Sit anywhere, hon. Soup's on, Aeons eat free.",
      "Mara: Night owl in the crescent cloak orders two bowls, takes both to go. Heads toward the library. Library's CLOSED at night, hon.",
      "Mara: If your Aeon falls asleep in a fight, it might wake up swinging — or not. Hope is not a strategy, but it is a seasoning.",
    ] },
  { id: 'diner-patron', map: 'diner', x: 10, y: 4, name: 'Juno', hair: '#2b6cb0', shirt: '#a63d5e',
    challenge: { species: ['cindercub', 'lumenpup'], line: 'Juno: I train at the Ranch gate every morning. Prove you can keep up — battle me!' },
    gift: { itemId: 'wake-up-tea', qty: 1, line: 'Juno: Wake-Up Tea. For gym leaders who sing lullabies. Trust me.' },
    lines: [
      "Juno: I train at the Ranch gate every morning. My Aeon still naps through alarms.",
      "Juno: Pod holds 3 to start. Free upgrade at the cottage, then 50 Lucre. I learned that the full-pod way.",
    ] },
  { id: 'pod-keeper', map: 'podhouse', x: 6, y: 3, name: 'Pod Keeper', hair: '#f2d13c', shirt: '#3f9e4d', action: 'pod',
    lines: [
      "Pod Keeper: Comfortable pods, happy Aeons. Yours holds what it holds — want it roomier?",
    ] },
  { id: 'librarian', map: 'library', x: 4, y: 4, name: 'Sister Wren', hair: '#5c3a21', shirt: '#3a3a55',
    gift: { itemId: 'clarity-mint', qty: 1, line: 'Sister Wren: A Clarity Mint. For clear heads and quiet floors.' },
    lines: [
      "Sister Wren: Shh. The books are sleeping. Some of them snore.",
      "Sister Wren: The back room is storage. Mind the crescent banner. I mean — mind the dust.",
      "Sister Wren: Nox Aeons dream louder than other types. The floor hums some nights. Storage, I'm sure.",
    ] },
  { id: 'library-kid', map: 'library', x: 8, y: 6, name: 'Kit', hair: '#20203a', shirt: '#ffd94d',
    challenge: { species: ['wisplet', 'murmlet'], rareDisc: true, line: 'Kit: Shh. I found a weird old floppy disc in the storage room. Beat me in a battle and it is yours. Do not tell Sister Wren.' },
    gift: { itemId: 'energy-drink', qty: 1, line: 'Kit: Shh. Energy Drink. Moves cost no SP for 3 turns. You did not get it from me.' },
    lines: [
      "Kit: I hid in the storage room once. There's a whole arena under— I mean. Books. Just books.",
      "Kit: Minerva? Never heard of her. Nope. Definitely not through that door.",
    ] },
  { id: 'professor', map: 'research', x: 6, y: 2, name: PROFESSOR_NAME, hair: '#c9ccd6', shirt: '#f5f5f5', action: 'professor',
    lines: PROFESSOR_LINES },
  { id: 'scientist-sable', map: 'research', x: 3, y: 4, name: 'Dr. Sable', hair: '#6b4226', shirt: '#f5f5f5',
    lines: [
      'Dr. Sable: You saw my interview. I meant it — do not approach them carelessly. Gently is another matter.',
      'Dr. Sable: They squeezed through a vulnerability in the firewall. We are repairing it, but slamming the door helps no one until we know how to send them home.',
      'Dr. Sable: Every Breachling sighting you log helps. Study first, conclusions second.',
      'Dr. Sable: And if a popup window in the grass says \'click me\' — that is Malawar. It installs itself into an Aeon\'s dreams. Electric or water moves interrupt the install.',
    ] },
  { id: 'research-assistant', map: 'research', x: 9, y: 4, name: 'Assistant Theo', hair: '#20203a', shirt: '#2b6cb0',
    lines: [
      'Theo: I feed the pod readings into the charts. Comfortable Aeons, calmer data.',
      'Theo: Evolution is the professor\'s favorite subject. Ask, and clear your afternoon.',
      'Theo: Some of them hum near lantern trees. Homesick, maybe. We are working on it.',
      'Theo: Your Breachling Log is in the START menu out in the field. Seen, caught, research milestones — the professor pays Lucre for good data.',
    ] },
  { id: 'lab-keeper', map: 'lab', x: 6, y: 3, name: 'Dr. Edbert', hair: '#3f9e4d', shirt: '#20203a', action: 'lab',
    lines: [
      'Dr. Edbert: You found the alley. Most people walk past the vending machine their whole lives.',
      'Dr. Edbert: The machine evolves Aeons with floppy discs. Pink egg, blue egg, old media, new form. Bring a disc and an Aeon it belongs to.',
    ] },
  { id: 'minerva', map: 'gym', x: 6, y: 3, name: 'Minerva', hair: '#1a1a2e', shirt: '#2a1a4a', action: 'gym',
    lines: [
      "Minerva: You found the quiet under the library. Most people need the whole town to point them here.",
      "Minerva: I am Minerva, Nox gym leader. My Murmlets sing yours to sleep, then we see what your dreams are made of.",
    ] },
];
export function npcsOnMap(mapId) { return NPCS.filter((n) => n.map === mapId); }

// ------------------------------------------------------------------ Gym
// Minerva, Nox gym leader (Chris, Dec 7). Assumed player: lead ~Lv10
// (the town-celebration point) with a party. Team levels 9 + 11 ace.
// Rewards PROPOSED — Chris confirms. EXP comes from the engine's normal
// award (10 x foe level per foe to fighters = 200 EXP first clear).
export const MINERVA_TEAM = [
  { speciesId: 'murmlet', level: 9, nickname: 'Lull' },
  { speciesId: 'murmlet', level: 11, nickname: 'Nocturne' },
];
export const GYM_REWARDS = {
  firstClearLucre: LUCRE_PAYOUTS_PROPOSED.minervaFirst, // PROPOSED — Chris tap pending
  rematchLucre: LUCRE_PAYOUTS_PROPOSED.minervaRematch, // PROPOSED
  badge: 'pin1',
};
export function buildMinervaTeam() {
  return MINERVA_TEAM.map((t) => {
    const o = createOracleInstance(t.speciesId, { level: t.level, nickname: t.nickname });
    // Ace carries the full combo kit; opener uses its level-known moves.
    if (t.level >= 10) o.equippedMoves = ['nox-night-nip', 'nox-dark-swirl', 'nox-shadow-claw', 'nox-whisper'];
    return o;
  });
}
// Combo AI: sleep first, then hit the sleeper with the strongest move.
// Deterministic given rng. foe = Minerva's active, target = player's active.
export function chooseGymMove(foe, target, rng = Math.random) {
  const moves = affordableMoves(foe, { powerfulActive: true });
  if (!moves.length) return NUDGE.id;
  const sleepMove = moves.find((m) => m.effect === 'sleep');
  const damaging = moves.filter((m) => m.power > 0);
  const strongest = damaging.sort((a, b) => b.power - a.power)[0];
  if (target?.status !== 'asleep' && sleepMove && rng() < 0.85) return sleepMove.id;
  if (target?.status === 'asleep' && strongest) return strongest.id;
  if (strongest && rng() < 0.8) return strongest.id;
  return moves[Math.floor(rng() * moves.length)].id;
}

// ------------------------------------------------------------------ DOM part
const TILE = 32;
const HAIR_HEX = { black: '#20203a', brown: '#6b4226', blond: '#f2d13c', red: '#d63c2f', purple: '#6b3fa0', blue: '#2b6cb0', pink: '#f2a7c3', green: '#3f9e4d', silver: '#c9ccd6', white: '#f5f5f5' };
const SKIN_HEX = { fair: '#f2c89b', light: '#e0ac69', tan: '#c68642', brown: '#8d5524', deep: '#5c3a21' };

// ctx: { avatar, getLead(), getParty(), discCount(), throwDisc(wild),
//        onBattleEnd(leadClone, won, wild, exp), goRoute(route),
//        getOpacity(), setOpacity(v), reducedMotion(),
//        podText(), podInfo()->{used,capacity,free,cost,increment,lucre},
//        upgradePod()->message, gymCleared(), onGymEnd(partyClones, won)->message,
//        introSeen(), onIntroSeen(), neighborMet(), onNeighborMet(),
//        professorMet(), onProfessorMet() }
export function mountExplore(root, ctx) {
  let pos = { map: 'room', ...MAPS.room.spawn };
  let px = pos.x * TILE, py = pos.y * TILE; // pixel position (smooth walk)
  let moving = null; // {fromX,fromY,toX,toY,t}
  let held = new Set();
  let dialogue = null; // {lines:[], idx, text, shown, onDone}
  let encounter = null; // {wild, battle, message, busy}
  let intro = null; // {idx, replay} while the opening cutscene plays
  let labIntro = null; // {idx} while the one-time Dr. Edbert intro plays
  let neighborMetLocal = !!(ctx.neighborMet && ctx.neighborMet());
  let menuOpen = false;
  let tour = null; // {idx} while Willa's welcome tour runs
  let tourMusic = null;
  let labMusic = null; let labFadeTimer = 0; let labMusicWanted = false;
  let malawarPopupShown = false;
  let stepsSinceEncounter = ENCOUNTER_COOLDOWN_STEPS;
  const npcState = NPCS.map((def) => ({ def, x: def.x, y: def.y, px: def.x * TILE, py: def.y * TILE, wp: 0, lineIdx: 0, timer: 400 + Math.random() * 600 }));
  let destroyed = false;
  let raf = 0, lastTs = 0, typeTimer = 0;

  root.innerHTML = `
  <div class="explore-wrap">
    <div class="explore-stage">
      <canvas class="explore-canvas" width="480" height="384" aria-label="Explore ${TOWN_NAME}"></canvas>
      <div class="explore-area-tag" data-explore-area></div>

      <div class="explore-intro" data-explore-intro hidden data-scene="living-room" role="img" aria-label="Opening cutscene: a bored trainer watches a news report about the Breachlings">
        <svg class="explore-intro__svg" viewBox="0 0 480 384" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <linearGradient id="intro-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7e3bd"/><stop offset="1" stop-color="#e8c491"/></linearGradient>
            <linearGradient id="intro-tv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe9ff"/><stop offset="1" stop-color="#5aa7d6"/></linearGradient>
            <radialGradient id="intro-doorlight" cx=".5" cy=".45" r=".65"><stop offset="0" stop-color="#fff6cf"/><stop offset="1" stop-color="#ffd97a"/></radialGradient>
            <clipPath id="intro-screen-clip"><rect x="302" y="82" width="146" height="104" rx="8"/></clipPath>
          </defs>
          <g class="explore-intro__world">
            <rect width="480" height="384" fill="url(#intro-wall)"/>
            <rect y="292" width="480" height="92" fill="#9a6a3f"/>
            <path d="M0 292h480M0 318h480M0 346h480" stroke="#7c522c" stroke-width="3"/>
            <ellipse cx="205" cy="330" rx="170" ry="34" fill="#a63d5e" opacity=".82"/>
            <ellipse cx="205" cy="330" rx="132" ry="24" fill="#c94f6d" opacity=".8"/>
            <!-- window with morning light + drifting clouds -->
            <g><rect x="26" y="42" width="104" height="122" rx="10" fill="#a8dff7" stroke="#8b6f47" stroke-width="7"/>
              <circle cx="104" cy="72" r="16" fill="#ffd94d"/>
              <g class="explore-intro__cloud" fill="#fff"><ellipse cx="58" cy="86" rx="24" ry="10"/><ellipse cx="76" cy="80" rx="17" ry="9"/></g>
              <path d="M26 132q26-18 52 0t52 0v32H26z" fill="#7ec850"/>
              <path d="M78 42v122M26 103h104" stroke="#8b6f47" stroke-width="5"/></g>
            <!-- door (right) + backpack -->
            <g class="explore-intro__door"><rect x="430" y="118" width="44" height="176" rx="6" fill="#6b4423"/>
              <rect class="explore-intro__door-glow" x="436" y="126" width="32" height="168" fill="url(#intro-doorlight)"/>
              <circle cx="440" cy="212" r="4" fill="#ffd97a"/></g>
            <g class="explore-intro__backpack"><rect x="398" y="252" width="34" height="42" rx="12" fill="#2b6cb0"/>
              <rect x="406" y="240" width="18" height="16" rx="8" fill="none" stroke="#1d4e7a" stroke-width="5"/>
              <rect x="406" y="268" width="18" height="16" rx="5" fill="#e07a2f"/></g>
            <!-- couch -->
            <g><rect x="42" y="218" width="178" height="76" rx="22" fill="#588157"/>
              <rect x="30" y="240" width="42" height="58" rx="18" fill="#4a7048"/><rect x="190" y="240" width="42" height="58" rx="18" fill="#4a7048"/>
              <rect x="66" y="232" width="58" height="48" rx="14" fill="#6da368"/><rect x="132" y="232" width="58" height="48" rx="14" fill="#6da368"/>
              <rect x="52" y="292" width="14" height="18" fill="#4a2f18"/><rect x="196" y="292" width="14" height="18" fill="#4a2f18"/></g>
            <!-- bored boy on couch -->
            <g class="explore-intro__boy explore-intro__boy--bored">
              <path d="M96 282l-14 34M126 282l8 34" stroke="#3a4a7a" stroke-width="13" stroke-linecap="round"/>
              <ellipse cx="78" cy="320" rx="13" ry="6" fill="#c94f4f"/><ellipse cx="138" cy="320" rx="13" ry="6" fill="#c94f4f"/>
              <rect x="84" y="218" width="52" height="66" rx="18" fill="#e07a2f" transform="rotate(7 110 250)"/>
              <path d="M88 238q-24 18-16 42M132 240q22 12 30-6" stroke="#e0ac69" stroke-width="11" fill="none" stroke-linecap="round"/>
              <circle cx="104" cy="198" r="27" fill="#e0ac69"/>
              <path d="M76 194q4-34 34-32 26 2 24 28-16-14-30-12-18 2-28 16z" fill="#20203a"/>
              <path d="M88 206q6 4 12 0M112 206q6 4 12 0" stroke="#20203a" stroke-width="3" fill="none" stroke-linecap="round"/>
              <path d="M100 224q8-4 16 0" stroke="#8a4a2b" stroke-width="3" fill="none" stroke-linecap="round"/>
              <text class="explore-intro__zzz" x="140" y="176" font-size="24" font-weight="900" fill="#5a6b8a">z z</text>
            </g>
            <!-- alert boy standing -->
            <g class="explore-intro__boy explore-intro__boy--alert">
              <path d="M150 286l-8 38M176 286l10 38" stroke="#3a4a7a" stroke-width="13" stroke-linecap="round"/>
              <ellipse cx="138" cy="328" rx="13" ry="6" fill="#c94f4f"/><ellipse cx="190" cy="328" rx="13" ry="6" fill="#c94f4f"/>
              <rect x="138" y="214" width="52" height="74" rx="18" fill="#e07a2f"/>
              <path d="M142 232q-26 8-30-14M186 232q26-6 34-26" stroke="#e0ac69" stroke-width="11" fill="none" stroke-linecap="round"/>
              <circle cx="164" cy="186" r="27" fill="#e0ac69"/>
              <path d="M136 182q4-34 34-32 26 2 24 28-16-14-30-12-18 2-28 16z" fill="#20203a"/>
              <circle cx="154" cy="192" r="3.4" fill="#20203a"/><circle cx="176" cy="192" r="3.4" fill="#20203a"/>
              <ellipse cx="165" cy="210" rx="6" ry="8" fill="#8a4a2b"/>
            </g>
            <!-- running boy with backpack -->
            <g class="explore-intro__boy explore-intro__boy--run">
              <path d="M330 282l-34 30M348 284l22 34" stroke="#3a4a7a" stroke-width="13" stroke-linecap="round"/>
              <ellipse cx="290" cy="316" rx="13" ry="6" fill="#c94f4f"/><ellipse cx="376" cy="322" rx="13" ry="6" fill="#c94f4f"/>
              <rect x="318" y="212" width="52" height="74" rx="18" fill="#e07a2f" transform="rotate(8 344 248)"/>
              <rect x="306" y="222" width="34" height="46" rx="13" fill="#2b6cb0"/><rect x="314" y="242" width="18" height="16" rx="5" fill="#e07a2f"/>
              <path d="M366 232q30-4 42-24M326 238q-28 14-44 4" stroke="#e0ac69" stroke-width="11" fill="none" stroke-linecap="round"/>
              <circle cx="356" cy="184" r="27" fill="#e0ac69"/>
              <path d="M328 180q4-34 34-32 26 2 24 28-16-14-30-12-18 2-28 16z" fill="#20203a"/>
              <circle cx="366" cy="190" r="3.4" fill="#20203a"/>
              <path d="M360 208q10 6 18-2" stroke="#8a4a2b" stroke-width="3" fill="none" stroke-linecap="round"/>
              <path class="explore-intro__motion" d="M250 224h44M236 252h52M258 280h38" stroke="#fff8e7" stroke-width="6" stroke-linecap="round"/>
            </g>
            <!-- TV -->
            <g><rect x="292" y="72" width="166" height="124" rx="14" fill="#20203a"/>
              <rect x="302" y="82" width="146" height="104" rx="8" fill="url(#intro-tv)"/>
              <g clip-path="url(#intro-screen-clip)">
                <g class="explore-intro__screen explore-intro__screen--news">
                  <rect x="302" y="82" width="146" height="104" fill="#274b73"/>
                  <circle cx="338" cy="122" r="20" fill="#c68642"/><path d="M316 118q4-26 24-24 18 2 17 22-12-10-22-8-12 2-19 10z" fill="#14142a"/>
                  <path d="M312 186q4-34 26-34t26 34z" fill="#a63d5e"/><path d="M332 154h12l-6 18z" fill="#fff8e7"/>
                  <!-- firewall grid + creatures squeezing through -->
                  <g stroke="#7ee2ff" stroke-width="2" opacity=".85"><path d="M382 92v58M398 92v58M414 92v58M430 92v58M374 106h70M374 122h70M374 138h70"/></g>
                  <g class="explore-intro__critter"><circle cx="398" cy="120" r="11" fill="#ffd94d"/><circle cx="394" cy="117" r="2" fill="#20203a"/><circle cx="403" cy="117" r="2" fill="#20203a"/><path d="M389 110l-5-9M407 110l5-9" stroke="#ffd94d" stroke-width="4" stroke-linecap="round"/></g>
                  <g class="explore-intro__critter explore-intro__critter--b"><circle cx="428" cy="140" r="9" fill="#f2a7c3"/><circle cx="425" cy="137" r="1.8" fill="#20203a"/><circle cx="432" cy="137" r="1.8" fill="#20203a"/></g>
                  <rect x="302" y="156" width="146" height="30" fill="#b03a2e"/>
                  <text x="375" y="177" text-anchor="middle" font-size="16" font-weight="900" fill="#fff8e7" letter-spacing="1">BREACHLINGS?</text>
                </g>
                <g class="explore-intro__screen explore-intro__screen--interview">
                  <rect x="302" y="82" width="146" height="104" fill="#dcefe8"/>
                  <path d="M302 150q36-20 72 0t74 0v36H302z" fill="#7ec850"/>
                  <g stroke="#5aa7d6" stroke-width="2" opacity=".7"><path d="M404 88v54M420 88v54M436 88v54M396 102h52M396 118h52M396 134h52"/></g>
                  <!-- girl scientist: brown hair, glasses, lab coat -->
                  <path d="M344 186q2-42 30-42t30 42z" fill="#f5f5f5"/><path d="M366 146h16l-8 40z" fill="#2b6cb0"/>
                  <circle cx="374" cy="120" r="23" fill="#f2c89b"/>
                  <path d="M348 124q-4-36 26-38 30 2 26 38-2 22-10 30 2-26-8-34-14-8-24 2-8 10-6 32-8-8-4-30z" fill="#6b4226"/>
                  <g fill="none" stroke="#20203a" stroke-width="3"><circle cx="364" cy="122" r="8"/><circle cx="386" cy="122" r="8"/><path d="M372 122h6"/></g>
                  <circle cx="364" cy="122" r="2" fill="#20203a"/><circle cx="386" cy="122" r="2" fill="#20203a"/>
                  <path d="M368 140q7 4 14 0" stroke="#8a4a2b" stroke-width="3" fill="none" stroke-linecap="round"/>
                  <rect x="398" y="132" width="8" height="34" rx="4" fill="#20203a" transform="rotate(24 402 149)"/><circle cx="390" cy="130" r="9" fill="#4a4a5e"/>
                  <rect x="306" y="86" width="42" height="18" rx="5" fill="#b03a2e"/><text x="327" y="99" text-anchor="middle" font-size="11" font-weight="900" fill="#fff">LIVE</text>
                  <rect x="302" y="164" width="146" height="22" fill="#20203a" opacity=".88"/>
                  <text x="375" y="179" text-anchor="middle" font-size="11" font-weight="800" fill="#fff8e7">DR. SABLE — RESEARCH CENTER</text>
                </g>
              </g>
              <rect x="356" y="196" width="38" height="12" fill="#20203a"/><rect x="322" y="208" width="106" height="10" rx="5" fill="#4a2f18"/>
              <rect x="306" y="218" width="138" height="52" rx="8" fill="#8a5a2b"/><path d="M306 244h138M375 218v52" stroke="#6b4423" stroke-width="4"/>
            </g>
          </g>
        </svg>
        <button type="button" class="game-btn game-btn--ghost explore-intro__skip" data-explore-intro-skip>Skip ▸▸</button>
        <span class="explore-intro__hint">A ▸ next · B / START skip</span>
      </div>

      <div class="explore-lab-intro" data-lab-intro hidden data-scene="explosion" role="img" aria-label="Secret Lab cutscene: Dr. Edbert accidentally blows up a test, turns around with soot on his face, and offers a handshake">
        <svg class="explore-lab-intro__svg" viewBox="0 0 480 384" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <linearGradient id="lab-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#23263d"/><stop offset="1" stop-color="#14162a"/></linearGradient>
            <radialGradient id="lab-boom" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6cf"/><stop offset=".55" stop-color="#ffb347"/><stop offset="1" stop-color="#ff5a3c" stop-opacity="0"/></radialGradient>
          </defs>
          <rect width="480" height="384" fill="url(#lab-wall)"/>
          <rect y="300" width="480" height="84" fill="#1c1f36"/>
          <path d="M0 300h480" stroke="#00e5ff" stroke-width="3" opacity=".55"/>
          <!-- neon signs + charts -->
          <text x="382" y="52" text-anchor="middle" font-size="26" font-weight="900" fill="#7CFC00" letter-spacing="3">LAB</text>
          <g><rect x="330" y="70" width="118" height="84" rx="8" fill="#fff8e7"/><path d="M342 136q22-44 40-24t30-34" stroke="#b03a2e" stroke-width="4" fill="none"/><path d="M342 92h94M342 110h94M342 128h94" stroke="#c9b48a" stroke-width="3"/><circle cx="412" cy="78" r="12" fill="none" stroke="#b03a2e" stroke-width="4"/></g>
          <!-- egg cradles pink/blue -->
          <g><ellipse cx="356" cy="252" rx="30" ry="40" fill="#f2a7c3"/><ellipse cx="346" cy="236" rx="10" ry="16" fill="#ffd9e8"/><path d="M318 292h76" stroke="#8a6a4a" stroke-width="10" stroke-linecap="round"/></g>
          <g><ellipse cx="428" cy="252" rx="30" ry="40" fill="#7ec8f7"/><ellipse cx="418" cy="236" rx="10" ry="16" fill="#d6f0ff"/><path d="M390 292h76" stroke="#8a6a4a" stroke-width="10" stroke-linecap="round"/></g>
          <!-- test rig / machine (left) -->
          <g class="explore-lab-intro__rig">
            <rect x="38" y="196" width="150" height="104" rx="14" fill="#2c2f45" stroke="#00e5ff" stroke-width="3"/>
            <rect x="56" y="214" width="72" height="46" rx="8" fill="#10122a"/>
            <path d="M62 248l16-18 14 12 18-24" stroke="#7CFC00" stroke-width="4" fill="none"/>
            <circle cx="152" cy="226" r="13" fill="#ff2f96"/><circle cx="152" cy="258" r="9" fill="#ffe93c"/>
            <path d="M84 196v-34M84 162h44" stroke="#cfd6ff" stroke-width="7" stroke-linecap="round"/>
            <circle cx="136" cy="162" r="16" fill="#a8dff7" opacity=".9"/>
            <path d="M52 282h118" stroke="#14162a" stroke-width="8" stroke-linecap="round"/>
          </g>
          <!-- explosion flash + sparks + smoke -->
          <g class="explore-lab-intro__flash"><circle cx="150" cy="158" r="86" fill="url(#lab-boom)"/>
            <path d="M150 58l14 58 52-34-34 52 62 8-58 22 40 44-56-24-6 62-24-56-52 34 30-54-62-6 56-24-38-46 54 26z" fill="#ffe93c" opacity=".9"/></g>
          <g class="explore-lab-intro__sparks" stroke="#ffd94d" stroke-width="5" stroke-linecap="round">
            <path d="M196 108l34-24M210 150h42M196 196l36 20M112 92l-22-34M76 140H34"/></g>
          <g class="explore-lab-intro__smoke" fill="#9aa5ad">
            <circle cx="150" cy="128" r="30" opacity=".75"/><circle cx="196" cy="104" r="24" opacity=".6"/>
            <circle cx="112" cy="98" r="20" opacity=".55"/><circle cx="232" cy="140" r="18" opacity=".45"/></g>
          <!-- Dr. Edbert, back view (explosion) -->
          <g class="explore-lab-intro__edbert explore-lab-intro__edbert--back">
            <path d="M238 300l-8-64M272 300l8-64" stroke="#2c2c3e" stroke-width="16" stroke-linecap="round"/>
            <path d="M222 238q-4-78 33-82 37 4 33 82l8 44H214z" fill="#f5f5f5"/>
            <path d="M228 190q-34 10-52-16M282 190q30 14 48-6" stroke="#f5f5f5" stroke-width="15" fill="none" stroke-linecap="round"/>
            <circle cx="255" cy="128" r="30" fill="#e0ac69"/>
            <path d="M224 126q-6-40 31-42 37 2 31 42-14-18-31-18t-31 18z" fill="#3f9e4d"/>
            <path d="M232 96l-12-22M255 88V60M278 96l14-22" stroke="#3f9e4d" stroke-width="8" stroke-linecap="round"/>
          </g>
          <!-- Dr. Edbert, front soot face + handshake arm -->
          <g class="explore-lab-intro__edbert explore-lab-intro__edbert--front">
            <path d="M238 300l-8-64M272 300l8-64" stroke="#2c2c3e" stroke-width="16" stroke-linecap="round"/>
            <path d="M222 238q-4-78 33-82 37 4 33 82l8 44H214z" fill="#f5f5f5"/>
            <path d="M244 158h22l-11 54z" fill="#20203a"/>
            <path d="M228 192q-30 18-44 44" stroke="#f5f5f5" stroke-width="15" fill="none" stroke-linecap="round"/>
            <g class="explore-lab-intro__arm">
              <path d="M284 190q44 6 66 34" stroke="#f5f5f5" stroke-width="15" fill="none" stroke-linecap="round"/>
              <circle cx="356" cy="228" r="12" fill="#e0ac69"/>
              <path d="M348 220q14-8 20 4M350 234q12 8 20-2" stroke="#c68642" stroke-width="4" fill="none" stroke-linecap="round"/>
            </g>
            <circle cx="255" cy="128" r="30" fill="#e0ac69"/>
            <path d="M224 126q-6-40 31-42 37 2 31 42-14-18-31-18t-31 18z" fill="#3f9e4d"/>
            <path d="M232 96l-12-22M255 88V60M278 96l14-22" stroke="#3f9e4d" stroke-width="8" stroke-linecap="round"/>
            <!-- soot smudges -->
            <g fill="#2c2c3e" opacity=".82"><ellipse cx="238" cy="136" rx="13" ry="9"/><ellipse cx="270" cy="120" rx="11" ry="8"/><ellipse cx="256" cy="150" rx="14" ry="7"/><circle cx="282" cy="142" r="6"/></g>
            <g fill="none" stroke="#20203a" stroke-width="3.4"><circle cx="243" cy="128" r="10"/><circle cx="269" cy="124" r="10"/><path d="M253 126h6M233 124l-10-6"/></g>
            <circle cx="243" cy="128" r="3" fill="#20203a"/><circle cx="269" cy="124" r="3" fill="#20203a"/>
            <g class="explore-lab-intro__brows" stroke="#20203a" stroke-width="3.4" stroke-linecap="round"><path d="M234 114l16-4M276 110l-14 2"/></g>
            <path class="explore-lab-intro__sweat" d="M292 108q8 12 0 18q-8-6 0-18" fill="#7ec8f7"/>
            <ellipse class="explore-lab-intro__mouth" cx="256" cy="147" rx="9" ry="7" fill="#5b2a1e"/>
            <path class="explore-lab-intro__grin" d="M244 144q12 10 24 0" stroke="#8a4a2b" stroke-width="3.6" fill="none" stroke-linecap="round"/>
          </g>
          <!-- player silhouette, foreground -->
          <g class="explore-lab-intro__player">
            <circle cx="86" cy="306" r="27" fill="#20203a"/>
            <path d="M58 300q4-30 28-30t28 30-16-12-28 0z" fill="#14142a"/>
            <path d="M44 384q4-52 42-52t42 52z" fill="#c94f4f"/>
            <rect x="104" y="336" width="30" height="40" rx="11" fill="#2b6cb0"/>
          </g>
          <!-- explaining speech dots -->
          <g class="explore-lab-intro__dots">
            <rect x="118" y="238" width="76" height="38" rx="18" fill="#fffdf4"/>
            <circle cx="140" cy="257" r="6" fill="#4a2f18"/><circle cx="158" cy="257" r="6" fill="#4a2f18"/><circle cx="176" cy="257" r="6" fill="#4a2f18"/>
          </g>
          <rect class="explore-lab-intro__fade" width="480" height="384" fill="#0b0d1f"/>
        </svg>
        <button type="button" class="game-btn game-btn--ghost explore-intro__skip" data-lab-intro-skip>Skip ▸▸</button>
        <span class="explore-intro__hint">A ▸ next · B / START skip</span>
      </div>
      <div class="explore-dialogue" data-explore-dialogue hidden><p data-explore-dialogue-text></p><span class="explore-dialogue__hint">A ▸</span></div>
      <button type="button" class="explore-malawar-popup" data-malawar-popup hidden aria-label="A floating popup window that says click me">
        <span class="explore-malawar-popup__bar"><i></i><i></i><i></i></span>
        <span class="explore-malawar-popup__eyes">◉&nbsp;&nbsp;◉</span>
        <span class="explore-malawar-popup__text">CLICK ME</span>
      </button>
      <div class="explore-encounter" data-explore-encounter hidden></div>
      <div class="explore-menu" data-explore-menu hidden></div>
      <div class="gb-controls" data-gb-controls style="opacity:${ctx.getOpacity()}">
        <div class="gb-dpad" role="group" aria-label="D-pad">
          <button type="button" class="gb-btn gb-up" data-gb="up" aria-label="Up">▲</button>
          <button type="button" class="gb-btn gb-left" data-gb="left" aria-label="Left">◀</button>
          <span class="gb-center"></span>
          <button type="button" class="gb-btn gb-right" data-gb="right" aria-label="Right">▶</button>
          <button type="button" class="gb-btn gb-down" data-gb="down" aria-label="Down">▼</button>
        </div>
        <div class="gb-ab">
          <button type="button" class="gb-btn gb-b" data-gb="b" aria-label="B button">B</button>
          <button type="button" class="gb-btn gb-a" data-gb="a" aria-label="A button">A</button>
        </div>
        <div class="gb-ss">
          <button type="button" class="gb-btn gb-pill" data-gb="select">SELECT</button>
          <button type="button" class="gb-btn gb-pill" data-gb="start">START</button>
        </div>
      </div>
    </div>
    <p class="muted explore-help">Walk: D-pad / arrows / WASD · A (Z): talk &amp; confirm · B (X): cancel / hold to run · START (Enter): menu · SELECT (Shift): where am I. Tall grass hides wild Aeons — bring capture discs from Jimbob's!</p>
  </div>`;

  const canvas = root.querySelector('.explore-canvas');
  const g = canvas.getContext('2d');
  const areaTag = root.querySelector('[data-explore-area]');
  const dlgEl = root.querySelector('[data-explore-dialogue]');
  const dlgText = root.querySelector('[data-explore-dialogue-text]');
  const introEl = root.querySelector('[data-explore-intro]');
  const labIntroEl = root.querySelector('[data-lab-intro]');
  const encEl = root.querySelector('[data-explore-encounter]');
  const menuEl = root.querySelector('[data-explore-menu]');
  const gbEl = root.querySelector('[data-gb-controls]');
  const malawarEl = root.querySelector('[data-malawar-popup]');

  function say(text, onDone) {
    const lines = Array.isArray(text) ? text : [text];
    dialogue = { lines, idx: 0, text: lines[0], shown: 0, onDone };
    dlgEl.hidden = false;
    dlgText.textContent = '';
    clearInterval(typeTimer);
    typeTimer = setInterval(() => {
      if (!dialogue) return clearInterval(typeTimer);
      dialogue.shown = Math.min(dialogue.text.length, dialogue.shown + 2);
      dlgText.textContent = dialogue.text.slice(0, dialogue.shown);
      if (dialogue.shown >= dialogue.text.length) clearInterval(typeTimer);
    }, 24);
  }
  function advanceDialogue() {
    if (!dialogue) return false;
    if (dialogue.shown < dialogue.text.length) {
      dialogue.shown = dialogue.text.length;
      dlgText.textContent = dialogue.text;
      clearInterval(typeTimer);
      if (tourMusic) { tourMusic.pause(); tourMusic = null; }
    } else if (dialogue.idx < dialogue.lines.length - 1) {
      dialogue.idx += 1;
      dialogue.text = dialogue.lines[dialogue.idx];
      dialogue.shown = 0;
      dlgText.textContent = '';
      clearInterval(typeTimer);
      typeTimer = setInterval(() => {
        if (!dialogue) return clearInterval(typeTimer);
        dialogue.shown = Math.min(dialogue.text.length, dialogue.shown + 2);
        dlgText.textContent = dialogue.text.slice(0, dialogue.shown);
        if (dialogue.shown >= dialogue.text.length) clearInterval(typeTimer);
      }, 24);
    } else {
      const done = dialogue.onDone;
      dialogue = null;
      dlgEl.hidden = true;
      if (done) done();
    }
    return true;
  }

  function setAreaTag() { areaTag.textContent = MAPS[pos.map].name; }
  setAreaTag();

  // ---------------------------------------------------------- story intro
  function playIntroScene() {
    const scene = INTRO_SEQUENCE[intro.idx];
    introEl.dataset.scene = scene.id;
    say(scene.lines, () => {
      if (!intro) return;
      intro.idx += 1;
      if (intro.idx >= INTRO_SEQUENCE.length) endIntro(false);
      else playIntroScene();
    });
  }
  function startIntro(replay) {
    intro = { idx: 0, replay: !!replay };
    introEl.hidden = false;
    areaTag.style.visibility = 'hidden';
    playIntroScene();
  }
  function endIntro(skipped) {
    if (!intro) return;
    const wasReplay = intro.replay;
    intro = null;
    introEl.hidden = true;
    areaTag.style.visibility = '';
    clearInterval(typeTimer);
    dialogue = null;
    dlgEl.hidden = true;
    if (ctx.onIntroSeen) ctx.onIntroSeen();
    if (wasReplay) {
      setAreaTag();
      say('Back to Lantern Hollow. The grass is still rustling.');
      return;
    }
    // Cutscene ends at the front door; control begins downstairs so the
    // player walks out to the waiting neighbor. Mom line kept exact.
    teleport({ map: 'downstairs', x: 4, y: 5, dir: 'down', line: DOWNSTAIRS_LINE });
  }
  // ------------------------------------------- Secret Lab intro (one-time)
  const labVoice = createVoicePlayer({
    onMouth: (open) => labIntroEl.style.setProperty('--mouth', open.toFixed(3)),
    onStart: () => labIntroEl.classList.add('is-talking'),
    onStop: () => { labIntroEl.classList.remove('is-talking'); labIntroEl.style.setProperty('--mouth', '0'); },
  });
  function playLabIntroScene() {
    const scene = LAB_INTRO_SEQUENCE[labIntro.idx];
    labIntroEl.dataset.scene = scene.id;
    labIntroEl.dataset.expression = scene.expression || 'serious';
    labVoice.stop();
    // Voice respects the Options music/voice toggle; reduced-motion
    // still gets voice (only animation is reduced).
    if (scene.voice && (!ctx.musicEnabled || ctx.musicEnabled())) labVoice.play(scene.voice);
    say(scene.lines, () => {
      if (!labIntro) return;
      labIntro.idx += 1;
      if (labIntro.idx >= LAB_INTRO_SEQUENCE.length) endLabIntro(false);
      else playLabIntroScene();
    });
  }
  function startLabIntro() {
    if (labIntro) return;
    labIntro = { idx: 0 };
    labIntroEl.hidden = false;
    labIntroEl.classList.remove('is-fading');
    labIntroEl.classList.toggle('is-reduced', !!(ctx.reducedMotion && ctx.reducedMotion()));
    areaTag.style.visibility = 'hidden';
    playLabIntroScene();
  }
  function endLabIntro(skipped) {
    if (!labIntro) return;
    labIntro = null;
    labVoice.stop();
    clearInterval(typeTimer);
    dialogue = null;
    dlgEl.hidden = true;
    if (ctx.setStory) ctx.setStory({ labIntroSeen: true, labFound: true });
    const reduced = !!(ctx.reducedMotion && ctx.reducedMotion());
    labIntroEl.classList.add('is-fading');
    setTimeout(() => {
      if (destroyed) return;
      labIntroEl.hidden = true;
      labIntroEl.classList.remove('is-fading');
      areaTag.style.visibility = '';
      setAreaTag();
    }, reduced ? 60 : 700);
  }
  if (ctx.introSeen && !ctx.introSeen()) startIntro(false);
  else say('Your room. Morning light through the window. Downstairs is quiet.');

  // Secret Lab theme (Chris's own track, base64 JS asset lazy-imported on
  // entry — snapshot push rejects the binary MP3). Starts from the door
  // step (user gesture, autoplay-safe), loops, fades out on exit, and
  // respects the Options music toggle via ctx.musicEnabled.
  function fadeLabMusic(to, done) {
    clearInterval(labFadeTimer);
    if (!labMusic) { if (done) done(); return; }
    const from = labMusic.volume; const t0 = Date.now();
    labFadeTimer = setInterval(() => {
      const k = Math.min(1, (Date.now() - t0) / 600);
      labMusic.volume = Math.max(0, Math.min(0.6, from + (to - from) * k));
      if (k >= 1) { clearInterval(labFadeTimer); if (done) done(); }
    }, 50);
  }
  async function startLabMusic() {
    labMusicWanted = true;
    if (ctx.musicEnabled && !ctx.musicEnabled()) return;
    if (ctx.onLabMusic) ctx.onLabMusic(true);
    try {
      if (!labMusic) {
        const mod = await import('./secret-lab-audio.js?v=1');
        if (!labMusicWanted || destroyed) return;
        labMusic = new Audio(mod.secretLabAudioUrl());
        labMusic.loop = true;
      }
      labMusic.volume = 0;
      await labMusic.play().catch(() => {});
      if (labMusicWanted) fadeLabMusic(0.6);
    } catch { /* theme is a bonus; lab still works silent */ }
  }
  function stopLabMusic() {
    labMusicWanted = false;
    if (ctx.onLabMusic) ctx.onLabMusic(false);
    if (labMusic && !labMusic.paused) fadeLabMusic(0, () => { labMusic.pause(); labMusic.currentTime = 0; });
  }
  function syncLabMusic(mapId) {
    if (mapId === 'lab') startLabMusic();
    else if (labMusicWanted || (labMusic && !labMusic.paused)) stopLabMusic();
  }

  function teleport(target) {
    pos = { map: target.map, x: target.x, y: target.y, dir: target.dir || 'down' };
    px = pos.x * TILE; py = pos.y * TILE; moving = null;
    setAreaTag();
    syncLabMusic(pos.map); // lab theme plays through the intro scene
    if (pos.map === 'lab' && shouldPlayLabIntro(ctx.getStory ? ctx.getStory() : {})) {
      startLabIntro();
      return;
    }
    if (target.line) say(target.line);
  }

  function tryStep(dir) {
    if (intro || labIntro || moving || dialogue || encounter || menuOpen) return;
    const res = stepExplore(pos, dir);
    pos.dir = dir;
    if (res.kind === 'move' || res.kind === 'door') {
      const blocker = npcState.find((n) => n.def.map === pos.map && n.x === res.pos.x && n.y === res.pos.y);
      if (blocker) return; // townsfolk are solid; talk with A instead
    }
    if (res.kind === 'boundary') { say(res.line); return; }
    if (res.kind === 'blocked') return;
    if (res.tile === '6') { // Secret Lab shutter: inert until level 4 + hint
      const gate = labGateState(ctx.getParty ? ctx.getParty() : [], ctx.getStory ? ctx.getStory() : {});
      if (!gate.unlocked) { say(LAB_LOCKED_LINE); return; }
      if (ctx.setStory) ctx.setStory({ labFound: true });
    }
    moving = { fromX: px, fromY: py, toX: res.pos.x * TILE, toY: res.pos.y * TILE, t: 0, res };
    pos = res.pos;
  }

  function finishStep(res) {
    stepsSinceEncounter += 1;
    if (res.kind === 'door' && res.target) {
      if (res.target.route) { ctx.goRoute(res.target.route); return; }
      teleport(res.target);
      return;
    }
    if (res.tile === 'G' && neighborMetLocal && !encounter) {
      const story = ctx.getStory ? ctx.getStory() : {};
      if (!story.malawarResolved && !malawarPopupShown
          && (!story.malawarSeen || Math.random() < 0.2)) {
        showMalawarPopup();
        return;
      }
      if (Math.random() < 0.03) { // rare second-stage preview sighting, not catchable
        const id = PREVIEW_SPECIES[Math.floor(Math.random() * PREVIEW_SPECIES.length)];
        const sp = getSpecies(id);
        if (ctx.onPreviewSighting) ctx.onPreviewSighting(id);
        say([`Something HUGE moves between the trees… a ${sp.name}! A second stage, way beyond anything in this grass.`,
          'It watches you for one breath, then is gone. Logged in your Breachling Log. Not catchable — not yet.']);
        return;
      }
    }
    if (rollEncounter(res.tile, stepsSinceEncounter)) {
      stepsSinceEncounter = 0;
      startEncounter();
    }
  }

  function interact() {
    if (advanceDialogue()) return;
    if (intro || labIntro || encounter || menuOpen || moving) return;
    const [dx, dy] = DIRS[pos.dir];
    const fx = pos.x + dx, fy = pos.y + dy;
    const npc = npcState.find((n) => n.def.map === pos.map && n.x === fx && n.y === fy);
    if (npc) { talkTo(npc); return; }
    const sign = MAPS[pos.map].signs?.[`${fx},${fy}`];
    if (sign) { say(sign); return; }
    const tile = tileAt(pos.map, fx, fy);
    if (tile === 's') say(MAPS[pos.map].signs?.[`${fx},${fy}`] || 'Locked. Curtains closed.');
    else if (tile === 'T' && pos.map === 'town') say('A lantern tree. At dusk the whole street glows.');
    else if (tile === '~') say('The pond. Something ripples, just out of reach.');
    else if (tile === 'f') say('Ranch fence. The gate is the worn part — walk through it.');
  }


  // ---------------------------------------------------------- NPC talk
  function talkTo(npc) {
    const { def } = npc;
    if (def.id === 'neighbor-rowan' && !neighborMetLocal) {
      say(['Willa: Hey! Have you heard the news? Breachlings, right here in Lantern Hollow!'], () => {
        showChoices('Willa', 'Are you new here?', [
          { label: 'Yes, I am new', fn: () => {
            say(['Willa: Knew it! New face, backpack, news still ringing in your ears.'], () => {
              showChoices('Willa', 'Want me to show you around town?', [
                { label: 'Yes, show me around!', fn: () => startTour() },
                { label: 'No thanks, skip the tour', cls: 'game-btn--ghost', fn: () => finishNeighbor(false) },
              ]);
            });
          } },
          { label: 'No, I live here', cls: 'game-btn--ghost', fn: () => {
            say(['Willa: Ha! Right, your house is RIGHT there. Okay, local. Quick refresher, then.'], () => finishNeighbor(false));
          } },
        ]);
      });
      return;
    }
    if (def.id === LAB_HINT_NPC_ID) {
      const party = ctx.getParty ? ctx.getParty() : [];
      const story = ctx.getStory ? ctx.getStory() : {};
      const gate = labGateState(party, story);
      if (gate.levelOk && !gate.hintHeard) {
        say(LAB_HINT_LINES, () => { if (ctx.setStory) ctx.setStory({ labHintHeard: true }); });
        return;
      }
      if (gate.hintHeard) {
        say(['Dr. Sable: Southeast alley, past the vending machine. The shutter knows you now. Floppy discs ready?']);
        return;
      }
      // Below level 4: ordinary lines, no hint yet.
    }
    if (def.action === 'lab') {
      say(def.lines, () => {
        const info = ctx.labInfo ? ctx.labInfo() : null;
        showChoices('Secret Lab', info?.message || 'The evolution machine hums, waiting for a floppy disc.',
          [
            { label: 'Evolve with a floppy disc', fn: () => say(ctx.labEvolve ? ctx.labEvolve() : 'The machine hums. Nothing happens yet.') },
            { label: 'Just looking', cls: 'game-btn--ghost', fn: () => say('Dr. Edbert: The alley will keep your secret.') },
          ]);
      });
      return;
    }
    if (def.action === 'professor') {
      const researchMsg = ctx.researchCheck ? ctx.researchCheck() : null;
      if (researchMsg) { say([researchMsg]); return; }
      const met = ctx.professorMet && ctx.professorMet();
      if (!met) {
        say(PROFESSOR_LINES, () => { if (ctx.onProfessorMet) ctx.onProfessorMet(); });
      } else {
        say(PROFESSOR_REPEAT_LINES[npc.lineIdx % PROFESSOR_REPEAT_LINES.length]);
        npc.lineIdx += 1;
      }
      return;
    }
    if (def.action === 'pod') {
      say(def.lines, () => showPodChoices());
      return;
    }
    if (def.action === 'gym') {
      const cleared = ctx.gymCleared && ctx.gymCleared();
      const lines = cleared
        ? ['Minerva: Back for another lullaby? The badge is yours already — this one is just for the music.']
        : def.lines;
      say(lines, () => showGymChoices(cleared));
      return;
    }
    const line = def.lines[npc.lineIdx % def.lines.length];
    npc.lineIdx += 1;
    // Overworld NPC battle challenge (Chris, Dec 9): NPCs challenge the
    // player; once defeated they only rebattle when asked, for almost no
    // EXP. Format/party-size RNG lives in battle-rules.js.
    if (def.challenge && ctx.onNpcBattleEnd) {
      const defeated = ctx.npcDefeatedCount ? ctx.npcDefeatedCount(def.id) : 0;
      const party = (ctx.getParty ? ctx.getParty() : []).filter((o) => o.hp > 0);
      if (!party.length) { say([line, `${def.name}: Come back when your Aeon is standing. No fun beating a nap.`]); return; }
      if (defeated >= 1) {
        say([line], () => showChoices(def.name,
          `${def.name} already lost to you once. Ask for a rebattle? (Almost no EXP — bragging rights only.)`,
          [
            { label: 'Ask to rebattle', fn: () => startNpcBattle(def) },
            { label: 'Just saying hi', cls: 'game-btn--ghost', fn: () => say(`${def.name}: Anytime. I will be here, training.`) },
          ]));
        return;
      }
      say([def.challenge.line], () => showChoices(def.name,
        `${def.name} challenges you to an Aeon battle!`,
        [
          { label: 'Battle!', fn: () => startNpcBattle(def) },
          { label: 'Not yet', cls: 'game-btn--ghost', fn: () => say(`${def.name}: Fine. The grass will wait. So will I.`) },
        ]));
      return;
    }
    // One-time NPC gift (Chris, Dec 7): ctx tracks claimed ids in saved
    // state so gifts cannot be farmed; bag-full leaves the gift unclaimed.
    if (def.gift && ctx.claimGift) {
      const res = ctx.claimGift(def.id, def.gift.itemId, def.gift.qty);
      if (res?.claimed) { say([line, def.gift.line, res.message]); return; }
      if (res?.reason === 'bag-full') { say([line, 'Your Bag is full — make room and come back, the gift will keep.']); return; }
    }
    say(line);
  }
  function finishNeighbor(toured) {
    neighborMetLocal = true;
    if (ctx.onNeighborMet) ctx.onNeighborMet();
    if (ctx.setStory) ctx.setStory({ tourDone: !!toured });
    if (!toured) say(NEIGHBOR_INTRO_LINES.slice(1));
  }
  function startTour() {
    tour = { idx: 0 };
    try {
      tourMusic = new Audio('audio/sunny-town-square-loop.mp3');
      tourMusic.loop = true; tourMusic.volume = 0.5;
      tourMusic.play().catch(() => {});
    } catch { tourMusic = null; }
    tourStop();
  }
  function tourStop() {
    const stop = TOUR_STOPS[tour.idx];
    const willa = npcState.find((n) => n.def.id === 'neighbor-rowan');
    teleport({ map: 'town', x: stop.x, y: stop.y, dir: 'down' });
    if (willa) { willa.x = stop.nx; willa.y = stop.ny; willa.px = stop.nx * TILE; willa.py = stop.ny * TILE; }
    say(stop.lines, () => {
      tour.idx += 1;
      if (tour.idx >= TOUR_STOPS.length) {
        tour = null;
        if (tourMusic) { tourMusic.pause(); tourMusic = null; }
        finishNeighbor(true);
      } else tourStop();
    });
  }
  function showMalawarPopup() {
    malawarPopupShown = true;
    if (ctx.setStory) ctx.setStory({ malawarSeen: true });
    malawarEl.hidden = false;
    malawarEl.style.left = `${18 + Math.random() * 55}%`;
    malawarEl.style.top = `${12 + Math.random() * 30}%`;
    say('A floating popup window drifts out of the grass. Mean little eyes. It says: CLICK ME.');
  }
  malawarEl.addEventListener('click', () => {
    malawarEl.hidden = true;
    startMalawarBattle();
  });
  function showChoices(title, body, buttons) {
    menuOpen = true;
    menuEl.hidden = false;
    menuEl.innerHTML = `<div class="explore-menu__card"><h3>${title}</h3><p>${body}</p>
      <div class="dialogue-choices">${buttons.map((b, i) =>
        `<button type="button" class="game-btn ${b.cls || 'game-btn--leaf'}" data-choice="${i}">${b.label}</button>`).join('')}
      </div></div>`;
    menuEl.querySelectorAll('[data-choice]').forEach((btn) => btn.addEventListener('click', () => {
      const b = buttons[Number(btn.dataset.choice)];
      menuOpen = false; menuEl.hidden = true; menuEl.innerHTML = '';
      if (b.fn) b.fn();
    }));
  }
  function showPodChoices() {
    const info = ctx.podInfo();
    const costText = info.free ? 'FREE (your one free upgrade)' : `${info.cost} Lucre`;
    showChoices('Storage Pod', `Pod: <strong>${info.used}/${info.capacity}</strong> Aeons resting. ` +
      `Upgrade +${info.increment} room for <strong>${costText}</strong>. You have <strong>${info.lucre} Lucre</strong>.`,
      [
        { label: info.free ? 'Claim free upgrade' : `Upgrade for ${info.cost} Lucre`, fn: () => say(ctx.upgradePod()) },
        { label: 'Not yet', cls: 'game-btn--ghost', fn: () => say('Pod Keeper: No rush. They are comfortable in there. Mostly.') },
      ]);
  }
  function showGymChoices(cleared) {
    const party = (ctx.getParty ? ctx.getParty() : []).filter((o) => o.hp > 0);
    if (!party.length) {
      say('Minerva: Your party is in no shape to dream-fight. Rest, heal, come back downstairs.');
      return;
    }
    showChoices('Nox Gym', cleared
      ? `Rematch Minerva's Murmlets (Lv 9 + Lv 11)? Win pays <strong>${GYM_REWARDS.rematchLucre} Lucre</strong> + EXP.`
      : `Challenge Minerva, Nox gym leader? Her Murmlets (Lv 9 + Lv 11) sing yours to sleep, then strike. ` +
        `Win: <strong>${GYM_REWARDS.firstClearLucre} Lucre</strong>, good EXP, and the first Gym Pin.`,
      [
        { label: cleared ? 'Rematch!' : 'Challenge Minerva!', fn: () => startGymBattle() },
        { label: 'Not yet', cls: 'game-btn--ghost', fn: () => say('Minerva: The quiet will keep. It is very good at that.') },
      ]);
  }

  // ---------------------------------------------------------- encounter UI
  function startEncounter() {
    const lead = ctx.getLead();
    const wild = pickWild(lead?.level || 1, Math.random, ctx.exploreProgress ? ctx.exploreProgress() : {});
    const species = getSpecies(wild.speciesId);
    encounter = { wild, species, battle: null, message: `A wild ${species.name} (Lv ${wild.level}) bursts out of the tall grass!`, busy: false };
    renderEncounter();
  }
  function startMalawarBattle() {
    const progress = ctx.exploreProgress ? ctx.exploreProgress() : {};
    const level = malawarLevel(progress);
    encounter = {
      kind: 'malawar', install: 0, busy: false,
      wild: { speciesId: MALAWAR_ID, level }, species: getSpecies(MALAWAR_ID), battle: null,
      message: `You clicked it. Malawar (Lv ${level}) unfolds out of the popup, grinning. INSTALLING… 0%`,
    };
    renderEncounter();
  }
  function startGymBattle() {
    const party = (ctx.getParty ? ctx.getParty() : []).filter((o) => o.hp > 0);
    if (!party.length) { say('Minerva: Rest first. Dreams need a dreamer.'); return; }
    encounter = {
      kind: 'gym', wild: null, species: null, busy: false,
      battle: createBattle(party, buildMinervaTeam(), '1v1', { trainer: true }),
      message: 'Minerva sends out Lull. A lullaby hums under the library…',
    };
    renderEncounter();
  }
  // NPC trainer battle (Chris, Dec 9): still avatar, animated only for the
  // disc throw that summons their Aeon (CSS one-shot in renderEncounter).
  // Party-size matching + duo RNG + rebattle EXP decay from battle-rules.
  function startNpcBattle(def) {
    const partyAll = (ctx.getParty ? ctx.getParty() : []).filter((o) => o.hp > 0);
    if (!partyAll.length) { say(`${def.name}: Rest first. Then we battle.`); return; }
    const format = rollNpcFormat(partyAll.length);
    const party = partyAll.slice(0, format === '2v2' ? 3 : 1); // duo: 2 out + bench
    const lead = partyAll[0];
    const wins = ctx.exploreProgress ? (ctx.exploreProgress().wins || 0) : 0;
    const foeTeam = buildNpcTeam(def.challenge.species, format, lead.level, wins);
    const defeated = ctx.npcDefeatedCount ? ctx.npcDefeatedCount(def.id) : 0;
    encounter = {
      kind: 'npc', npc: def, format, wild: null, species: null, busy: false, justThrew: true,
      battle: createBattle(party, foeTeam, format, { trainer: true, expMultiplier: expMultiplierForNpc(defeated) }),
      message: `${def.name} throws a disc — ${foeTeam.map((o) => `${o.name} Lv ${o.level}`).join(' + ')} ${format === '2v2' ? 'burst' : 'bursts'} out! ${format === '2v2' ? 'Duo battle!' : ''}`,
    };
    renderEncounter();
  }
  function encFighterHtml(o, label) {
    if (!o) return '';
    const pct = Math.max(0, Math.round((o.hp / Math.max(1, o.maxHp)) * 100));
    return `<div class="explore-enc__fighter"><strong>${label}</strong>
      <div class="hp-bar"><div class="hp-bar__fill" style="width:${pct}%"></div></div>
      <span class="hp-text">${Math.max(0, o.hp)}/${o.maxHp} HP · Lv ${o.level}</span></div>`;
  }
  function renderEncounter() {
    if (!encounter) { encEl.hidden = true; encEl.innerHTML = ''; return; }
    const lead = ctx.getLead();
    const b = encounter.battle;
    const myClone = b ? b.sides[0].party[b.sides[0].active[0] ?? 0] : lead;
    const foeClone = b ? b.sides[1].party[b.sides[1].active[0] ?? 0] : null;
    const isGym = encounter.kind === 'gym';
    const isNpc = encounter.kind === 'npc';
    const moves = myClone ? availableMoves(myClone, { powerfulActive: true }) : [];
    encEl.hidden = false;
    encEl.innerHTML = `
      <div class="explore-enc__scene">
        <div class="explore-enc__wild" data-enc-wild><span class="explore-enc__glyph">${isGym ? '☾' : isNpc ? '◎' : (encounter.species.glyph || encounter.species.name[0])}</span>
          <div>${isGym
            ? `<strong>Minerva</strong> · Nox gym leader<br>${foeClone ? `${foeClone.nickname || foeClone.name} · Lv ${foeClone.level}` : ''}`
            : isNpc
              ? `<strong>${encounter.npc.name}</strong> · trainer${encounter.format === '2v2' ? ' · duo battle' : ''}<br>${foeClone ? `${foeClone.nickname || foeClone.name} · Lv ${foeClone.level}` : ''}`
              : `<strong>${encounter.species.name}</strong> · ${encounter.species.type} · Lv ${encounter.wild.level}`}</div></div>
        ${isNpc && encounter.justThrew ? '<div class="explore-enc__npc-throw" aria-hidden="true">◎</div>' : ''}
        <div class="explore-enc__disc" data-enc-disc hidden>◎</div>
      </div>
      ${encFighterHtml(foeClone, isGym ? `Minerva's ${foeClone?.nickname || foeClone?.name || 'Aeon'}` : isNpc ? `${encounter.npc.name}'s ${foeClone?.nickname || foeClone?.name || 'Aeon'}` : `Wild ${encounter.species.name}`)}
      ${b && b.sides[1].active[1] !== undefined ? encFighterHtml(b.sides[1].party[b.sides[1].active[1]], 'Partner Aeon') : ''}
      ${b && b.sides[0].active[1] !== undefined ? encFighterHtml(b.sides[0].party[b.sides[0].active[1]], 'Your partner (auto-moves)') : ''}
      ${encounter.kind === 'malawar' ? `<div class="explore-enc__install"><span>⚠ INSTALLING MALAWAR… ${encounter.install}%</span><div class="hp-bar"><div class="hp-bar__fill explore-enc__install-fill" style="width:${encounter.install}%"></div></div><small>Electric/water moves or Clarity Mint / Antidote / Full Cure interrupt it.</small></div>` : ''}
      ${encFighterHtml(myClone, myClone ? (myClone.nickname || myClone.name) : 'No Aeon in party')}
      <p class="explore-enc__msg" role="status">${encounter.message}</p>
      <div class="explore-enc__actions">
        ${myClone && myClone.hp > 0 ? moves.map((m) => `<button type="button" class="game-btn game-btn--leaf" data-enc-move="${m.id}" ${encounter.busy || (m.spCost > myClone.sp && !(myClone.spFreeTurns > 0)) ? 'disabled' : ''}>${m.name} · ${m.spCost} SP</button>`).join('') : ''}
        ${(isGym || isNpc) ? '' : `<button type="button" class="game-btn game-btn--wood" data-enc-throw ${encounter.busy || !ctx.discCount() ? 'disabled' : ''}>◎ Throw disc (${ctx.discCount()})</button>`}
        ${myClone && myClone.hp > 0 && ctx.battleItems && ctx.battleItems().length ? `<span class="explore-enc__items"><select data-enc-item aria-label="Use an item (takes the turn)">${ctx.battleItems().map((i) => `<option value="${i.id}">${i.name} ×${i.qty}</option>`).join('')}</select><button type="button" class="game-btn game-btn--wood" data-enc-use-item ${encounter.busy ? 'disabled' : ''}>Use item</button></span>` : ''}
        <button type="button" class="game-btn game-btn--ghost" data-enc-run ${encounter.busy ? 'disabled' : ''}>${(isGym || isNpc) ? 'Forfeit' : 'Run'}</button>
      </div>`;
    encEl.querySelectorAll('[data-enc-move]').forEach((btn) => btn.addEventListener('click', () => encMove(btn.dataset.encMove)));
    encEl.querySelector('[data-enc-throw]')?.addEventListener('click', encThrow);
    encEl.querySelector('[data-enc-use-item]')?.addEventListener('click', () => {
      const sel = encEl.querySelector('[data-enc-item]');
      if (sel) encUseItem(sel.value);
    });
    encEl.querySelector('[data-enc-run]')?.addEventListener('click', () => {
      if (encounter?.kind === 'npc' && encounter.battle) {
        const msg = ctx.onNpcBattleEnd(encounter.npc.id, encounter.battle.sides[0].party, false, encounter.format);
        encounter = null; renderEncounter(); say(msg);
        return;
      }
      if (encounter?.kind === 'gym' && encounter.battle) {
        const msg = ctx.onGymEnd(encounter.battle.sides[0].party, false);
        encounter = null; renderEncounter(); say(msg);
        return;
      }
      const wasMalawar = encounter.kind === 'malawar';
      encounter = null; renderEncounter();
      say(wasMalawar ? 'You close the popup. It will be back. Popups always come back.' : 'Got away safely.');
    });
  }
  function ensureBattle() {
    if (encounter.battle) return encounter.battle;
    const lead = ctx.getLead();
    const wildInst = createOracleInstance(encounter.wild.speciesId, { level: encounter.wild.level });
    encounter.battle = createBattle([lead], [wildInst], '1v1'); // wild = full EXP (Chris, Dec 9)
    return encounter.battle;
  }
  function encMove(moveId) {
    if (!encounter || encounter.busy) return;
    const isGym = encounter.kind === 'gym';
    const isNpc = encounter.kind === 'npc';
    encounter.justThrew = false;
    const battle = (isGym || isNpc) ? encounter.battle : ensureBattle();
    const foe = battle.sides[1].party[battle.sides[1].active[0] ?? 0];
    const mine = battle.sides[0].party[battle.sides[0].active[0] ?? 0];
    let foeMove;
    if (encounter.kind === 'malawar') {
      const afford = affordableMoves(foe, { powerfulActive: true });
      foeMove = afford.find((m) => m.id === 'malawar-corruption')?.id
        || afford[Math.floor(Math.random() * afford.length)]?.id || NUDGE.id;
      if (encounter.install >= 25 && !encounter.boostUsed) { foe.damageBoost = 2; encounter.boostUsed = true; }
    } else if (isGym) {
      foeMove = chooseGymMove(foe, mine);
    } else {
      const foeMoves = affordableMoves(foe, { powerfulActive: true });
      foeMove = foeMoves.length ? foeMoves[Math.floor(Math.random() * foeMoves.length)].id : NUDGE.id;
    }
    // Duo battles: the player picks slot 0's move; partner Aeons on both
    // sides auto-pick their strongest affordable move.
    const autoChoice = (sideIdx, slot) => {
      const o = battle.sides[sideIdx].party[battle.sides[sideIdx].active[slot]];
      if (!o || o.hp <= 0) return { slot, moveId: null };
      const afford = affordableMoves(o, { powerfulActive: true }).filter((m) => m.power > 0);
      const best = afford.sort((a, b) => b.power - a.power)[0];
      return { slot, moveId: best ? best.id : NUDGE.id };
    };
    const myChoices = battle.sides[0].active.map((_, slot) =>
      slot === 0 ? (moveId ? { slot, moveId } : { slot, moveId: null }) : autoChoice(0, slot));
    const foeChoices = battle.sides[1].active.map((_, slot) =>
      slot === 0 ? { slot, moveId: foeMove } : autoChoice(1, slot));
    const before = battle.log.length;
    encounter.battle = takeTurn(battle, [myChoices, foeChoices]);
    const events = encounter.battle.log.slice(before);
    const parts = [];
    for (const e of events) {
      if (e.type === 'damage') parts.push(`${e.damage} damage${e.crit ? ' — critical!' : ''}${e.typeMult === 1.5 ? ' Super effective!' : ''}`);
      else if (e.type === 'status-inflicted' && e.status === 'asleep') parts.push('Fell asleep! 💤');
      else if (e.type === 'asleep') parts.push('Fast asleep… 💤');
      else if (e.type === 'woke-up') parts.push('Woke up!');
      else if (e.type === 'miss') parts.push('Missed!');
      else if (e.type === 'corruption') parts.push(`Corruption eats ${e.damage} HP from inside!`);
      else if (e.type === 'lagging') parts.push('Packet lag — too slow to move!');
      else if (e.type === 'confused-self-hit') parts.push(`Confused — hurt itself for ${e.damage}!`);
      else if (e.type === 'status-inflicted' && e.status === 'lagging') parts.push('Packet lag installed!');
      else if (e.type === 'faint') parts.push('Fainted!');
      else if (e.type === 'send-out') parts.push('Next Aeon steps in!');
    }
    encounter.message = parts.length ? parts.join(' ') : 'The moves clash…';
    const b = encounter.battle;
    if (encounter.kind === 'malawar' && b.sides[1].party[0].hp > 0 && b.sides[0].party[0].hp > 0) {
      const myMove = moveId ? getMoveById(moveId) : null;
      const interrupted = !!(myMove && INSTALL_INTERRUPT_TYPES.includes(myMove.type)) || !!encounter.itemInterrupt;
      encounter.itemInterrupt = false;
      const beforeInstall = encounter.install;
      encounter.install = nextInstall(encounter.install, interrupted);
      if (interrupted && beforeInstall > 0) encounter.message += ' ⚡ Install interrupted — progress wiped!';
      else if (!interrupted) encounter.message += ` Install ${encounter.install}%…`;
      if (encounter.install >= 100 && b.sides[0].party[0].status !== 'confused') {
        b.sides[0].party[0].status = 'confused';
        b.sides[0].party[0].confusionChance = 0.5;
        encounter.message += ' INSTALL COMPLETE — your Aeon is confused (50/50 self-hit)!';
      }
    }
    if (isNpc) {
      if (b.status === 'finished') {
        const won = b.winner === 0;
        const msg = ctx.onNpcBattleEnd(encounter.npc.id, b.sides[0].party, won, encounter.format, b.sides[1].party);
        encounter.message = msg;
        encounter.busy = true; renderEncounter();
        setTimeout(() => { encounter = null; renderEncounter(); }, 2200);
        return;
      }
      renderEncounter();
      return;
    }
    if (isGym) {
      if (b.status === 'finished') {
        const won = b.winner === 0;
        const msg = ctx.onGymEnd(b.sides[0].party, won);
        encounter.message = msg;
        encounter.busy = true; renderEncounter();
        setTimeout(() => {
          encounter = null; renderEncounter();
          if (!won) teleport({ map: 'town', x: 5, y: 6, dir: 'down' });
        }, 2200);
        return;
      }
      renderEncounter();
      return;
    }
    const myClone = b.sides[0].party[0];
    const foeClone = b.sides[1].party[0];
    if (foeClone.hp <= 0) {
      if (encounter.kind === 'malawar' && ctx.setStory) ctx.setStory({ malawarResolved: true });
      const exp = 10 + encounter.wild.level * 4; // PROPOSED wild EXP
      const extra = ctx.onBattleEnd(myClone, true, encounter.wild, exp);
      encounter.message = `Wild ${encounter.species.name} fainted! Your Aeon gained ${exp} EXP.${extra ? ` ${extra}` : ''}`;
      encounter.busy = true; renderEncounter();
      setTimeout(() => { encounter = null; renderEncounter(); }, 1600);
      return;
    }
    if (myClone.hp <= 0) {
      ctx.onBattleEnd(myClone, false, encounter.wild, 0);
      encounter.message = 'Your Aeon fainted! You hurry back toward town…';
      encounter.busy = true; renderEncounter();
      setTimeout(() => { encounter = null; renderEncounter(); teleport({ map: 'town', x: 5, y: 6, dir: 'down' }); }, 1600);
      return;
    }
    renderEncounter();
  }
  function encUseItem(itemId) {
    if (!encounter || encounter.busy || !ctx.useBattleItem) return;
    const battle = (encounter.kind === 'gym' || encounter.kind === 'npc') ? encounter.battle : ensureBattle();
    const mine = battle.sides[0].party[battle.sides[0].active[0] ?? 0];
    const res = ctx.useBattleItem(itemId, mine);
    if (!res?.ok) { encounter.message = res?.message || 'That item cannot be used now.'; renderEncounter(); return; }
    encounter.message = res.message;
    if (INSTALL_INTERRUPT_ITEMS.includes(itemId)) encounter.itemInterrupt = true;
    encMove(null); // item takes the turn; foe still acts
  }
  function encThrow() {
    if (!encounter || encounter.busy || !ctx.discCount()) return;
    encounter.busy = true;
    renderEncounter();
    const disc = encEl.querySelector('[data-enc-disc]');
    const wildEl = encEl.querySelector('[data-enc-wild]');
    if (disc) { disc.hidden = false; disc.classList.add('explore-enc__disc--throw'); }
    const finish = () => {
      const res = ctx.throwDisc(encounter.wild);
      if (res.ok) {
        if (encounter.kind === 'malawar' && ctx.setStory) ctx.setStory({ malawarResolved: true });
        if (wildEl) wildEl.classList.add('explore-enc__wild--caught');
        encounter.message = res.message;
        renderEncounter();
        setTimeout(() => { encounter = null; renderEncounter(); }, 1500);
      } else {
        encounter.message = res.message;
        encounter.busy = false;
        renderEncounter();
      }
    };
    // Throw arc, then three shakes (pokeball-style), then the result.
    setTimeout(() => {
      if (disc) { disc.classList.remove('explore-enc__disc--throw'); disc.classList.add('explore-enc__disc--shake'); }
      if (wildEl) wildEl.classList.add('explore-enc__wild--under');
      setTimeout(finish, ctx.reducedMotion() ? 60 : 1050);
    }, ctx.reducedMotion() ? 60 : 550);
  }

  // ---------------------------------------------------------- START menu
  function toggleMenu(force) {
    menuOpen = force !== undefined ? force : !menuOpen;
    if (!menuOpen) { menuEl.hidden = true; menuEl.innerHTML = ''; return; }
    const lead = ctx.getLead();
    menuEl.hidden = false;
    menuEl.innerHTML = `<div class="explore-menu__card">
      <h3>${MAPS[pos.map].name}</h3>
      <p>${lead ? `Lead Aeon: <strong>${lead.nickname || lead.name}</strong> Lv ${lead.level} · ${Math.max(0, lead.hp)}/${lead.maxHp} HP` : 'No Aeon in your party yet — hatch one in the Hatchery!'}</p>
      <p>Capture discs: <strong>${ctx.discCount()}</strong> · Storage pod: <strong>${ctx.podText()}</strong> · Lucre: <strong>${ctx.podInfo().lucre}</strong></p>
      ${ctx.logText ? `<p>📖 Breachling Log: <strong>${ctx.logText()}</strong></p>` : ''}
      ${ctx.questText ? `<p>🧭 ${ctx.questText()}</p>` : ''}
      <div class="dialogue-choices"><button type="button" class="game-btn game-btn--wood" data-explore-pod-upgrade>${ctx.podInfo().free ? `Claim FREE pod upgrade (+${ctx.podInfo().increment} room)` : `Pod upgrade +${ctx.podInfo().increment} room — ${ctx.podInfo().cost} Lucre`}</button></div>
      <label class="explore-menu__opacity">Game Boy controls opacity
        <input type="range" min="15" max="100" step="5" value="${Math.round(ctx.getOpacity() * 100)}" data-explore-opacity>
      </label>
      <div class="dialogue-choices">
        <button type="button" class="game-btn game-btn--wood" data-explore-replay-intro>▶ Replay opening</button>
        <button type="button" class="game-btn game-btn--leaf" data-explore-menu-close>Keep exploring</button>
        <button type="button" class="game-btn game-btn--ghost" data-explore-leave>Leave Explore</button>
      </div></div>`;
    menuEl.querySelector('[data-explore-pod-upgrade]').addEventListener('click', () => {
      toggleMenu(false); say(ctx.upgradePod());
    });
    menuEl.querySelector('[data-explore-replay-intro]').addEventListener('click', () => { toggleMenu(false); startIntro(true); });
    menuEl.querySelector('[data-explore-menu-close]').addEventListener('click', () => toggleMenu(false));
    menuEl.querySelector('[data-explore-leave]').addEventListener('click', () => ctx.goRoute(null));
    menuEl.querySelector('[data-explore-opacity]').addEventListener('input', (e) => {
      const v = Number(e.target.value) / 100;
      ctx.setOpacity(v);
      gbEl.style.opacity = String(v);
    });
  }

  // ---------------------------------------------------------- input
  function press(btn) {
    if (labIntro) {
      if (btn === 'a') advanceDialogue();
      else if (btn === 'b' || btn === 'start') endLabIntro(true);
      return;
    }
    if (intro) {
      if (btn === 'a') advanceDialogue();
      else if (btn === 'b' || btn === 'start') endIntro(true);
      return;
    }
    if (btn === 'a') { interact(); return; }
    if (btn === 'b') { if (dialogue) advanceDialogue(); else if (menuOpen) toggleMenu(false); return; }
    if (btn === 'start') { toggleMenu(); return; }
    if (btn === 'select') { say(`${MAPS[pos.map].name}. ${pos.map === 'town' ? 'Mall is the big building, Ranch gate is southwest, tall grass rustles east and south.' : 'Stairs and doors are how you move between places.'}`); return; }
    held.add(btn);
    tryStep(btn);
  }
  function release(btn) { held.delete(btn); }

  const KEYMAP = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right',
    z: 'a', Z: 'a', x: 'b', X: 'b', Enter: 'start', Shift: 'select',
  };
  function onKeyDown(e) {
    if (destroyed) return;
    const btn = KEYMAP[e.key];
    if (!btn) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (e.repeat && !DIRS[btn]) return;
    if (DIRS[btn]) { held.add(btn); tryStep(btn); }
    else press(btn);
    if (btn === 'b') held.add('run');
  }
  function onKeyUp(e) {
    const btn = KEYMAP[e.key];
    if (!btn) return;
    release(btn);
    if (btn === 'b') held.delete('run');
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  root.querySelectorAll('[data-gb]').forEach((btn) => {
    const name = btn.dataset.gb;
    const down = (e) => { e.preventDefault(); if (name === 'b') held.add('run'); press(name); };
    const up = () => { release(name); if (name === 'b') held.delete('run'); };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointerleave', up);
    btn.addEventListener('pointercancel', up);
  });
  dlgEl.addEventListener('click', advanceDialogue);
  introEl.querySelector('[data-explore-intro-skip]').addEventListener('click', (e) => { e.stopPropagation(); endIntro(true); });
  introEl.addEventListener('click', () => { if (intro) advanceDialogue(); });
  labIntroEl.querySelector('[data-lab-intro-skip]').addEventListener('click', (e) => { e.stopPropagation(); endLabIntro(true); });
  labIntroEl.addEventListener('click', () => { if (labIntro) advanceDialogue(); });

  // ---------------------------------------------------------- drawing
  // Deterministic per-tile hash for chunk-asset detail (cobblestones,
  // grass blades, brick variation) — same tile always draws the same.
  function tileHash(x, y, n) {
    let h = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0;
    h = (h ^ (h >> 13)) >>> 0;
    return (h % 1000) / 1000;
  }
  function drawTile(tile, x, y, t) {
    const X = x * TILE, Y = y * TILE;
    const indoor = pos.map !== 'town' && pos.map !== 'forest';
    const city = pos.map === 'town'; // neo-Shibuya (Chris, Dec 9)
    const reduced = !!(ctx.reducedMotion && ctx.reducedMotion());
    const flicker = reduced ? 1 : (0.82 + 0.18 * Math.sin(t / 340 + x * 3 + y * 7));
    // base — dusk city: indigo pavement, asphalt roads, neon-lit towers.
    // Canvas-drawn original tiles in a Kenney CC0 urban palette (see
    // hidden_files/aeons-neo-shibuya-assets-dec9.md for license record).
    g.fillStyle = indoor ? ((x + y) % 2 ? '#c9a06a' : '#bd9257')
      : city ? ((x + y) % 2 ? '#3a3f5e' : '#343a56')
      : ((x + y) % 2 ? '#7ec850' : '#74bd48');
    if (tile === '.') g.fillStyle = indoor ? g.fillStyle : city ? '#262a3d' : '#e3cf9e';
    if (tile === 'a') g.fillStyle = '#2c2f45'; // tucked alley pavement
    if (tile === 'R') g.fillStyle = '#a63d5e';
    if (tile === '~') g.fillStyle = city ? '#1d4e7a' : '#3f8fd2';
    if (tile === 'G') g.fillStyle = city ? '#2e6b3a' : '#4e9a3d';
    if (tile === '#') g.fillStyle = pos.map === 'lab' ? '#23263d' : '#8a6a4a';
    if (tile === 'W') g.fillStyle = '#bfe3f2';
    if (tile === '^') g.fillStyle = city ? '#2a2e4a' : '#b5533c';
    if (tile === 'H') g.fillStyle = city ? '#454b73' : '#f2e2c4';
    g.fillRect(X, Y, TILE, TILE);
    // JRPG shading (Chris, Dec 7): soft top-light + bottom shade on every
    // tile so flat color reads as lit ground; checkerboard kept subtle.
    g.fillStyle = 'rgba(255,255,235,.10)'; g.fillRect(X, Y, TILE, 9);
    g.fillStyle = 'rgba(20,40,20,.10)'; g.fillRect(X, Y + TILE - 8, TILE, 8);
    if (!indoor && !city && tileHash(x, y, 31) > .72) { // sun-dapple patch (forest)
      g.fillStyle = 'rgba(255,246,180,.13)';
      g.beginPath(); g.ellipse(X + 8 + tileHash(x, y, 32) * 16, Y + 8 + tileHash(x, y, 33) * 16, 9, 6, .4, 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(0,0,0,.05)'; g.strokeRect(X + .5, Y + .5, TILE - 1, TILE - 1);
    // Chunk detail (Chris, Dec 7): cobblestone walkways, grassy fields,
    // plank floors indoors — code-drawn, deterministic, cheap on mobile.
    if (city && tile === '.') { // asphalt road: lane dashes + neon curbs
      g.fillStyle = 'rgba(255,255,255,.75)';
      if (tileHash(x, y, 5) > .35) g.fillRect(X + 13, Y + 4, 5, 9);
      if (tileHash(x, y, 6) > .35) g.fillRect(X + 13, Y + 19, 5, 9);
      g.fillStyle = `rgba(0,229,255,${0.35 * flicker})`; g.fillRect(X, Y, 2, TILE);
      g.fillStyle = `rgba(255,47,150,${0.30 * flicker})`; g.fillRect(X + TILE - 2, Y, 2, TILE);
      // crossing stripes near intersections
      if (tileHash(x, y, 8) > .78) { g.fillStyle = 'rgba(255,255,255,.55)';
        for (let i = 0; i < 3; i++) g.fillRect(X + 4, Y + 5 + i * 10, TILE - 8, 5); }
    } else if (city && (tile === ',' || tile === 'a')) { // pavement slabs / alley
      g.strokeStyle = 'rgba(10,12,28,.55)'; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(X, Y + 16); g.lineTo(X + TILE, Y + 16);
      g.moveTo(X + 16, Y); g.lineTo(X + 16, Y + TILE); g.stroke();
      if (tileHash(x, y, 21) > .8) { // neon puddle reflection
        g.fillStyle = tileHash(x, y, 22) > .5 ? `rgba(0,229,255,${0.28 * flicker})` : `rgba(255,47,150,${0.26 * flicker})`;
        g.beginPath(); g.ellipse(X + 9 + tileHash(x, y, 23) * 14, Y + 10 + tileHash(x, y, 24) * 12, 8, 3.4, .2, 0, 7); g.fill();
      }
      if (tile === 'a' && tileHash(x, y, 25) > .55) { // alley graffiti tag stripes
        g.fillStyle = ['#00e5ff', '#ff2f96', '#ffe93c'][Math.floor(tileHash(x, y, 26) * 3)];
        g.globalAlpha = .5; g.fillRect(X + 3, Y + 6 + tileHash(x, y, 27) * 16, 10, 3); g.globalAlpha = 1;
      }
    } else if (tile === '.' && !indoor) { // cobblestone walkway (forest route)
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
        const jx = (tileHash(x, y, r * 3 + c) - .5) * 3, jy = (tileHash(y, x, r * 3 + c) - .5) * 3;
        const sx = X + 6 + c * 10 + (r % 2 ? 3 : -2) + jx, sy = Y + 6 + r * 10 + jy;
        g.fillStyle = ['#d8c49a', '#cdb586', '#e6d5ac'][Math.floor(tileHash(x + c, y + r, 7) * 3)];
        g.beginPath(); g.ellipse(sx, sy, 5.2, 4.2, tileHash(x, y, c) * .6, 0, 7); g.fill();
        g.strokeStyle = 'rgba(120,95,55,.45)'; g.lineWidth = 1; g.stroke();
      }
    } else if (tile === ',' && !indoor && !city) { // grassy field texture
      g.strokeStyle = 'rgba(46,107,36,.55)'; g.lineWidth = 1.6;
      for (let i = 0; i < 6; i++) {
        const gx = X + 4 + tileHash(x, y, i) * 24, gy = Y + 8 + tileHash(y, x, i) * 20;
        g.beginPath(); g.moveTo(gx, gy); g.lineTo(gx + (tileHash(x, y, i + 9) - .5) * 4, gy - 5); g.stroke();
      }
      if (tileHash(x, y, 21) > .82) { g.fillStyle = '#fff3b0'; g.beginPath(); g.arc(X + 8 + tileHash(x, y, 22) * 16, Y + 8 + tileHash(x, y, 23) * 16, 2, 0, 7); g.fill(); }
    } else if (indoor && (tile === '.' || tile === ',' || tile === 'R')) { // wood planks
      g.strokeStyle = 'rgba(90,58,28,.35)'; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(X, Y + 10); g.lineTo(X + TILE, Y + 10);
      g.moveTo(X, Y + 21); g.lineTo(X + TILE, Y + 21); g.stroke();
      const seam = X + 6 + tileHash(x, y, 3) * 20;
      g.beginPath(); g.moveTo(seam, Y); g.lineTo(seam, Y + 10); g.stroke();
    }
    if (tile === 'H' && city) { // neon tower facade: lit windows + sign strip
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
        const lit = tileHash(x * 3 + c, y * 3 + r, 51);
        g.fillStyle = lit > .72 ? '#ffe93c' : lit > .45 ? 'rgba(0,229,255,.85)' : 'rgba(16,18,36,.9)';
        g.fillRect(X + 4 + c * 10, Y + 4 + r * 10, 6, 7);
      }
      if (tileHash(x, y, 52) > .62) { // vertical neon sign
        g.fillStyle = ['#ff2f96', '#00e5ff', '#7CFC00'][Math.floor(tileHash(x, y, 53) * 3)];
        g.globalAlpha = .85 * flicker; g.fillRect(X + TILE - 5, Y + 2, 3, TILE - 4); g.globalAlpha = 1;
      }
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(X, Y + TILE - 4, TILE, 4);
    } else if (tile === 'H') { // brick walls
      g.strokeStyle = 'rgba(150,90,60,.55)'; g.lineWidth = 1.4;
      for (let r = 0; r < 4; r++) {
        const by = Y + 4 + r * 8;
        g.beginPath(); g.moveTo(X, by); g.lineTo(X + TILE, by); g.stroke();
        const off = r % 2 ? 8 : 0;
        for (let c = 0; c < 3; c++) {
          const bx = X + off + c * 12;
          if (bx > X && bx < X + TILE) { g.beginPath(); g.moveTo(bx, by); g.lineTo(bx, by + 8); g.stroke(); }
        }
      }
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(X, Y, TILE, 3);
      g.fillStyle = 'rgba(80,40,20,.28)'; g.fillRect(X, Y + TILE - 6, TILE, 6); // wall foot shadow
    }
    if (tile === '^' && city) { // tower rooftop: neon rim, vents, antenna
      g.strokeStyle = `rgba(0,229,255,${0.7 * flicker})`; g.lineWidth = 2;
      g.strokeRect(X + 2, Y + 2, TILE - 4, TILE - 4);
      g.fillStyle = '#1c1f36'; g.fillRect(X + 7, Y + 9, 9, 8); g.fillRect(X + 19, Y + 18, 8, 7);
      if (tileHash(x, y, 54) > .6) { g.strokeStyle = '#cfd6ff'; g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(X + 24, Y + 16); g.lineTo(X + 24, Y + 3); g.stroke();
        g.fillStyle = `rgba(255,60,60,${flicker})`; g.beginPath(); g.arc(X + 24, Y + 3, 2.2, 0, 7); g.fill(); }
    } else if (tile === '^') { // roof shingles + ridge light
      g.fillStyle = 'rgba(255,220,190,.28)'; g.fillRect(X, Y, TILE, 5);
      g.fillStyle = 'rgba(60,20,10,.30)'; g.fillRect(X, Y + TILE - 5, TILE, 5);
      g.strokeStyle = 'rgba(90,35,20,.5)'; g.lineWidth = 1.6;
      for (let r = 0; r < 3; r++) {
        const ry = Y + 8 + r * 9;
        g.beginPath();
        for (let c = 0; c < 4; c++) g.arc(X + 4 + c * 8, ry, 4.4, 0, Math.PI);
        g.stroke();
      }
    }
    const cx = X + TILE / 2, cy = Y + TILE / 2;
    if (tile === 'T' && !indoor) { // lantern tree / city planter tree, layered canopy
      g.fillStyle = 'rgba(20,50,20,.30)';
      g.beginPath(); g.ellipse(cx + 3, Y + TILE - 4, 13, 4, 0, 0, 7); g.fill();
      g.fillStyle = '#5a3a1e'; g.fillRect(cx - 3, cy, 6, 12);
      g.fillStyle = '#7a5230'; g.fillRect(cx - 3, cy, 2.4, 12);
      g.fillStyle = '#1e5c26'; g.beginPath(); g.arc(cx, cy - 3, 14.5, 0, 7); g.fill();
      g.fillStyle = '#2e7d32'; g.beginPath(); g.arc(cx - 3, cy - 7, 11.5, 0, 7); g.fill();
      g.fillStyle = '#43a047'; g.beginPath(); g.arc(cx - 6, cy - 11, 7.5, 0, 7); g.fill();
      g.fillStyle = 'rgba(190,255,170,.5)'; g.beginPath(); g.arc(cx - 8, cy - 13, 3.6, 0, 7); g.fill();
      g.fillStyle = '#ffd97a'; g.beginPath(); g.arc(cx + 7, cy - 2, 3, 0, 7); g.fill();
      g.fillStyle = 'rgba(255,190,80,.35)'; g.beginPath(); g.arc(cx + 7, cy - 2, 6, 0, 7); g.fill();
    } else if (tile === 'T') { g.fillStyle = '#8a5a2b'; g.fillRect(X + 3, Y + 6, TILE - 6, TILE - 12); }
    else if (tile === 'G') {
      g.strokeStyle = '#2e6b24'; g.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        const gx = X + 5 + i * 6, sway = reduced ? 0 : Math.sin(t / 500 + x + i) * 2;
        g.beginPath(); g.moveTo(gx, Y + TILE - 3); g.lineTo(gx + sway, Y + 8 + (i % 2) * 5); g.stroke();
      }
    } else if (tile === 'F') {
      g.fillStyle = '#ff8fb3';
      [[9, 10], [22, 8], [15, 22], [25, 24]].forEach(([fx, fy]) => { g.beginPath(); g.arc(X + fx, Y + fy, 3.4, 0, 7); g.fill(); });
      g.fillStyle = '#ffd94d'; g.beginPath(); g.arc(cx, cy, 3, 0, 7); g.fill();
    } else if (tile === '~') {
      g.fillStyle = 'rgba(20,80,150,.35)'; g.fillRect(X, Y + TILE - 11, TILE, 11);
      g.fillStyle = 'rgba(190,235,255,.35)'; g.fillRect(X, Y, TILE, 6);
      if (tileHash(x, y, 41) > .6) { g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(X + 6 + tileHash(x, y, 42) * 18, Y + 7 + tileHash(x, y, 43) * 14, 3, 1.6); }
      g.strokeStyle = 'rgba(255,255,255,.65)'; g.lineWidth = 2;
      const off = Math.sin(t / 600 + x * 2 + y) * 3;
      g.beginPath(); g.moveTo(X + 5 + off, cy - 5); g.lineTo(X + 18 + off, cy - 5);
      g.moveTo(X + 12 - off, cy + 6); g.lineTo(X + 27 - off, cy + 6); g.stroke();
    } else if (tile === 'f') {
      g.fillStyle = '#8a5a2b'; g.fillRect(X, cy - 8, TILE, 4); g.fillRect(X, cy + 4, TILE, 4);
      g.fillRect(cx - 3, Y + 3, 6, TILE - 6);
    } else if (tile === 'B' || tile === 'b') {
      g.fillStyle = tile === 'B' ? '#5b7fb5' : '#7a5a3a'; g.fillRect(X + 2, Y + 4, TILE - 4, TILE - 8);
      if (tile === 'B') { g.fillStyle = '#fff'; g.fillRect(X + 4, Y + 6, TILE - 8, 8); }
    } else if (tile === 'C') { g.fillStyle = '#7a4a6b'; g.fillRect(X + 2, Y + 6, TILE - 4, TILE - 10); }
    else if (tile === 'K') { g.fillStyle = '#9aa5ad'; g.fillRect(X + 2, Y + 4, TILE - 4, TILE - 8); }
    else if (tile === 'P') { g.fillStyle = '#b5533c'; g.fillRect(cx - 6, cy + 2, 12, 10); g.fillStyle = '#2e7d32'; g.beginPath(); g.arc(cx, cy - 4, 9, 0, 7); g.fill(); }
    else if (tile === 'L') { // neon street lamp (cyan/pink alternating)
      g.fillStyle = '#20223c'; g.fillRect(cx - 2, Y + 8, 4, TILE - 8);
      const lampCol = (x + y) % 2 ? '#00e5ff' : '#ff2f96';
      g.fillStyle = lampCol; g.globalAlpha = .35 * flicker;
      g.beginPath(); g.arc(cx, Y + 8, 11, 0, 7); g.fill(); g.globalAlpha = 1;
      g.fillStyle = '#fff8e7'; g.beginPath(); g.arc(cx, Y + 8, 4.5, 0, 7); g.fill();
    }
    else if (tile === 'V') { // glowing vending machine (alley landmark)
      g.fillStyle = '#14162a'; g.fillRect(X + 4, Y + 2, TILE - 8, TILE - 3);
      g.fillStyle = `rgba(0,229,255,${0.9 * flicker})`; g.fillRect(X + 6, Y + 4, TILE - 16, 12);
      const drinkCols = ['#ff2f96', '#ffe93c', '#7CFC00', '#ff7a1a'];
      for (let i = 0; i < 4; i++) { g.fillStyle = drinkCols[i]; g.fillRect(X + 8 + i * 4, Y + 7, 3, 7); }
      g.fillStyle = '#ffe93c'; g.fillRect(X + TILE - 9, Y + 5, 3, 16);
      g.fillStyle = 'rgba(0,229,255,.25)'; g.fillRect(X + 2, Y + TILE - 3, TILE - 4, 3);
    } else if (tile === '6') { // Secret Lab shutter — plain until unlocked
      const gate = labGateState(ctx.getParty ? ctx.getParty() : [], ctx.getStory ? ctx.getStory() : {});
      g.fillStyle = '#1a1c30'; g.fillRect(X + 2, Y, TILE - 4, TILE);
      g.strokeStyle = 'rgba(190,200,255,.35)'; g.lineWidth = 1.6;
      for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(X + 4, Y + 5 + i * 6); g.lineTo(X + TILE - 4, Y + 5 + i * 6); g.stroke(); }
      if (gate.unlocked) {
        g.fillStyle = `rgba(124,252,0,${0.9 * flicker})`;
        g.font = 'bold 9px sans-serif'; g.textAlign = 'center';
        g.fillText('LAB', X + TILE / 2, Y + 13);
        g.fillStyle = 'rgba(124,252,0,.30)'; g.fillRect(X + 2, Y + TILE - 4, TILE - 4, 4);
      }
    } else if (tile === '7') { // forest route gate (neon torii-ish arch)
      g.fillStyle = '#123524'; g.fillRect(X, Y, TILE, TILE);
      g.fillStyle = '#2e7d32'; g.beginPath(); g.arc(X + 6, Y + 10, 9, 0, 7); g.arc(X + TILE - 6, Y + 10, 9, 0, 7); g.fill();
      g.fillStyle = '#b03a2e'; g.fillRect(X + 5, Y + 8, 4, TILE - 8); g.fillRect(X + TILE - 9, Y + 8, 4, TILE - 8);
      g.fillRect(X + 2, Y + 4, TILE - 4, 5);
      g.fillStyle = `rgba(255,233,60,${0.9 * flicker})`;
      g.font = 'bold 8px sans-serif'; g.textAlign = 'center';
      g.fillText('ROUTE', X + TILE / 2, Y + 22);
    } else if (['1', '2', '3', '4', '5'].includes(tile)) { // storefront doors
      const shops = { 1: ['DINER', '#ff7a1a'], 2: ['LIBRARY', '#00e5ff'], 3: ['PODS', '#7CFC00'], 4: ['GYM', '#b388ff'], 5: ['RESEARCH', '#ffe93c'] };
      const [label, col] = shops[tile];
      g.fillStyle = '#14162a'; g.fillRect(X + 3, Y + 6, TILE - 6, TILE - 6);
      g.fillStyle = 'rgba(160,230,255,.85)'; g.fillRect(X + 7, Y + 12, TILE - 14, 12);
      g.fillStyle = col; g.globalAlpha = .9 * flicker; g.fillRect(X + 2, Y + 2, TILE - 4, 7); g.globalAlpha = 1;
      g.fillStyle = '#14162a'; g.font = 'bold 7px sans-serif'; g.textAlign = 'center';
      g.fillText(tile === '5' ? 'RESEARCH' : label, X + TILE / 2, Y + 8);
    }
    else if (tile === 'D' || tile === 'M' || tile === 'N') {
      g.fillStyle = 'rgba(255,205,110,.30)'; g.fillRect(X + 3, Y, TILE - 6, TILE);
      g.fillStyle = tile === 'M' ? '#2b6cb0' : '#6b4423';
      g.fillRect(X + 6, Y + 2, TILE - 12, TILE - 2);
      g.fillStyle = 'rgba(255,255,255,.20)'; g.fillRect(X + 6, Y + 2, TILE - 12, 4);
      g.fillStyle = '#ffd97a'; g.beginPath(); g.arc(X + TILE - 11, cy, 2.6, 0, 7); g.fill();
      if (tile === 'M') { g.fillStyle = '#fff'; g.font = 'bold 11px sans-serif'; g.textAlign = 'center'; g.fillText('MALL', cx, Y + 13); }
      if (tile === 'N') { g.fillStyle = '#ffe9a8'; g.font = 'bold 10px sans-serif'; g.textAlign = 'center'; g.fillText('RANCH', cx, Y + 13); }
    } else if (tile === 'U' || tile === 'S') {
      g.fillStyle = '#a9743f';
      for (let i = 0; i < 4; i++) g.fillRect(X + 3, Y + 4 + i * 7, TILE - 6, 5);
    } else if (tile === 'd') { g.fillStyle = '#6b4423'; g.fillRect(X + 4, Y + 8, TILE - 8, 14); }
    else if (tile === 's') { g.fillStyle = '#f2e2c4'; g.fillRect(X, Y, TILE, TILE); g.fillStyle = '#6b4423'; g.fillRect(X + 7, Y + 4, TILE - 14, TILE - 4); }
    else if (tile === '!') { // boundary: city towers / forest edge
      if (city) {
        g.fillStyle = '#22263f'; g.fillRect(X, Y, TILE, TILE);
        for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) {
          if (tileHash(x * 2 + c, y * 3 + r, 61) > .45) {
            g.fillStyle = tileHash(x, y, 62) > .5 ? 'rgba(255,233,60,.8)' : 'rgba(0,229,255,.8)';
            g.fillRect(X + 6 + c * 13, Y + 5 + r * 10, 5, 6);
          }
        }
      } else {
        g.fillStyle = pos.map === 'forest' ? '#74bd48' : '#c9a06a'; g.fillRect(X, Y, TILE, TILE);
        g.fillStyle = '#2e7d32'; g.beginPath(); g.arc(cx, cy, 13, 0, 7); g.fill();
      }
    }
  }

  function drawPlayer(t) {
    const bob = moving ? Math.abs(Math.sin(t / 90)) * 3 : 0;
    const cx = px + TILE / 2, feet = py + TILE - 3 - bob;
    const hair = HAIR_HEX[ctx.avatar?.hairColor] || '#20203a';
    const skin = SKIN_HEX[ctx.avatar?.skin] || '#e0ac69';
    g.fillStyle = 'rgba(0,0,0,.25)';
    g.beginPath(); g.ellipse(cx, py + TILE - 3, 10, 3.5, 0, 0, 7); g.fill();
    // legs
    const step = moving ? Math.sin(t / 90) * 5 : 0;
    g.fillStyle = '#3a4a7a';
    g.fillRect(cx - 7 + step * .4, feet - 10, 6, 10);
    g.fillRect(cx + 1 - step * .4, feet - 10, 6, 10);
    // body (shirt)
    g.fillStyle = '#c94f4f'; g.fillRect(cx - 8, feet - 22, 16, 13);
    // arms
    g.fillStyle = skin;
    g.fillRect(cx - 11, feet - 21 - step * .3, 4, 10);
    g.fillRect(cx + 7, feet - 21 + step * .3, 4, 10);
    // head + hair (back of head when facing up)
    g.fillStyle = skin; g.beginPath(); g.arc(cx, feet - 29, 8, 0, 7); g.fill();
    g.fillStyle = hair;
    g.beginPath(); g.arc(cx, feet - 31, 8.4, Math.PI, 0); g.fill();
    if (pos.dir === 'up') { g.beginPath(); g.arc(cx, feet - 29, 8.4, 0, 7); g.fill(); }
    if (pos.dir === 'down') { g.fillStyle = '#20203a'; g.fillRect(cx - 4.5, feet - 29, 2.4, 2.4); g.fillRect(cx + 2.2, feet - 29, 2.4, 2.4); }
    if (pos.dir === 'left') { g.fillStyle = '#20203a'; g.fillRect(cx - 6, feet - 29, 2.4, 2.4); }
    if (pos.dir === 'right') { g.fillStyle = '#20203a'; g.fillRect(cx + 3.6, feet - 29, 2.4, 2.4); }
  }

  function drawNpc(npc, t) {
    const cx = npc.px + TILE / 2, feet = npc.py + TILE - 3;
    const movingNpc = Math.abs(npc.px - npc.x * TILE) + Math.abs(npc.py - npc.y * TILE) > 2;
    const bob = movingNpc ? Math.abs(Math.sin(t / 110)) * 2.5 : Math.sin(t / 700 + npc.x) * 0.8;
    g.fillStyle = 'rgba(0,0,0,.25)';
    g.beginPath(); g.ellipse(cx, npc.py + TILE - 3, 9, 3.2, 0, 0, 7); g.fill();
    g.fillStyle = '#3a3a55'; g.fillRect(cx - 6, feet - 10 - bob, 5, 10); g.fillRect(cx + 1, feet - 10 - bob, 5, 10);
    g.fillStyle = npc.def.shirt; g.fillRect(cx - 8, feet - 22 - bob, 16, 13);
    g.fillStyle = '#e0ac69'; g.beginPath(); g.arc(cx, feet - 29 - bob, 8, 0, 7); g.fill();
    g.fillStyle = npc.def.hair; g.beginPath(); g.arc(cx, feet - 31 - bob, 8.4, Math.PI, 0); g.fill();
    if (npc.def.id === 'minerva') { // crescent cloak trim
      g.fillStyle = '#ffd97a'; g.font = 'bold 11px sans-serif'; g.textAlign = 'center';
      g.fillText('☾', cx, feet - 12 - bob);
    }
    g.fillStyle = 'rgba(20,16,31,.75)';
    const label = npc.def.name;
    g.font = 'bold 9px sans-serif';
    const w = g.measureText(label).width + 8;
    g.beginPath(); g.roundRect(cx - w / 2, feet - 48 - bob, w, 12, 6); g.fill();
    g.fillStyle = '#fff8e7'; g.textAlign = 'center';
    g.fillText(label, cx, feet - 39 - bob);
  }

  function frame(ts) {
    if (destroyed) return;
    const dt = Math.min(50, ts - lastTs || 16); lastTs = ts;
    if (moving) {
      const speed = held.has('run') ? 0.22 : 0.13; // tiles per ~frame-step, px/ms below
      moving.t += dt * speed / TILE * 3.2;
      const k = Math.min(1, moving.t);
      px = moving.fromX + (moving.toX - moving.fromX) * k;
      py = moving.fromY + (moving.toY - moving.fromY) * k;
      if (k >= 1) {
        const res = moving.res; moving = null;
        finishStep(res);
        if (!dialogue && !encounter && !menuOpen) {
          const next = ['up', 'down', 'left', 'right'].find((d) => held.has(d));
          if (next) tryStep(next);
        }
      }
    }
    // Wandering townsfolk (Chris, Dec 7): patrol waypoint loops in town,
    // pause while dialogue/encounter/menu is up or when the player is
    // adjacent (so they hold still to be talked to). They never step on
    // doors, grass, the player, or each other — paths stay unblocked.
    for (const npc of npcState) {
      const targetPx = npc.x * TILE, targetPy = npc.y * TILE;
      npc.px += (targetPx - npc.px) * Math.min(1, dt / 180);
      npc.py += (targetPy - npc.py) * Math.min(1, dt / 180);
      if (!npc.def.patrol || npc.def.map !== pos.map) continue;
      if (intro || dialogue || encounter || menuOpen) continue;
      if (npc.def.id === 'neighbor-rowan' && !neighborMetLocal) continue;
      if (Math.abs(npc.x - pos.x) + Math.abs(npc.y - pos.y) <= 1) continue;
      npc.timer -= dt;
      if (npc.timer > 0) continue;
      npc.timer = 650;
      const [wx, wy] = npc.def.patrol[npc.wp % npc.def.patrol.length];
      if (npc.x === wx && npc.y === wy) { npc.wp += 1; continue; }
      const stepX = Math.sign(wx - npc.x), stepY = Math.sign(wy - npc.y);
      const tries = Math.abs(wx - npc.x) >= Math.abs(wy - npc.y)
        ? [[stepX, 0], [0, stepY]] : [[0, stepY], [stepX, 0]];
      for (const [dx, dy] of tries) {
        if (!dx && !dy) continue;
        const nx = npc.x + dx, ny = npc.y + dy;
        const tile = tileAt(pos.map, nx, ny);
        if (SOLID.has(tile) || DOOR_TILES[tile] || tile === 'G') continue;
        if (nx === pos.x && ny === pos.y) continue;
        if (npcState.some((o) => o !== npc && o.def.map === pos.map && o.x === nx && o.y === ny)) continue;
        npc.x = nx; npc.y = ny;
        break;
      }
    }
    // camera: center player, clamp to map
    const map = MAPS[pos.map];
    const mw = map.rows[0].length * TILE, mh = map.rows.length * TILE;
    let camX = Math.max(0, Math.min(mw - canvas.width, px + TILE / 2 - canvas.width / 2));
    let camY = Math.max(0, Math.min(mh - canvas.height, py + TILE / 2 - canvas.height / 2));
    if (mw < canvas.width) camX = (mw - canvas.width) / 2;
    if (mh < canvas.height) camY = (mh - canvas.height) / 2;
    // Blue cloudy sky backdrop (Chris, Dec 7) around/above the map;
    // warm dark surround indoors. Clouds drift slowly, parallax-lite.
    if (pos.map === 'town') { // neo-Shibuya dusk
      const sky = g.createLinearGradient(0, 0, 0, canvas.height);
      sky.addColorStop(0, '#141433'); sky.addColorStop(.5, '#3a2a6b'); sky.addColorStop(.8, '#8a2a6b'); sky.addColorStop(1, '#1d4e7a');
      g.fillStyle = sky;
    } else if (pos.map === 'forest') {
      const sky = g.createLinearGradient(0, 0, 0, canvas.height);
      sky.addColorStop(0, '#6ec1f2'); sky.addColorStop(1, '#dff4ff');
      g.fillStyle = sky;
    } else {
      const wall = g.createLinearGradient(0, 0, 0, canvas.height);
      wall.addColorStop(0, '#4a3626'); wall.addColorStop(1, '#2e2015');
      g.fillStyle = wall;
    }
    g.fillRect(0, 0, canvas.width, canvas.height);
    if (pos.map === 'town') { // skyline silhouettes + neon dots (static if reduced motion)
      const drift = (ctx.reducedMotion && ctx.reducedMotion()) ? 0 : ts * 0.004;
      for (let i = 0; i < 12; i++) {
        const bw = 46 + (i % 4) * 18, bh = 90 + ((i * 53) % 130);
        const bx = ((i * 97 - camX * 0.18 - drift) % (canvas.width + 140)) - 70;
        g.fillStyle = 'rgba(12,13,32,.88)';
        g.fillRect(bx, canvas.height - bh, bw, bh);
        for (let wy = 0; wy < 6; wy++) for (let wx = 0; wx < 3; wx++) {
          if (((i * 31 + wy * 7 + wx * 13) % 5) < 2) {
            g.fillStyle = (wy + wx) % 2 ? 'rgba(0,229,255,.75)' : 'rgba(255,233,60,.75)';
            g.fillRect(bx + 7 + wx * 13, canvas.height - bh + 10 + wy * 17, 5, 7);
          }
        }
      }
    }
    if (pos.map === 'forest') {
      g.fillStyle = 'rgba(255,255,255,.92)';
      for (let i = 0; i < 7; i++) {
        const speed = 0.008 + i * 0.002;
        const cx = ((i * 173 + ts * speed - camX * 0.25) % (canvas.width + 180)) - 90;
        const cy = 18 + (i % 3) * 34 + Math.sin(ts / 2400 + i) * 3;
        const r = 15 + (i % 3) * 6;
        g.beginPath();
        g.arc(cx, cy, r, 0, 7); g.arc(cx + r, cy + 3, r * .75, 0, 7); g.arc(cx - r, cy + 4, r * .65, 0, 7);
        g.fill();
      }
    }
    g.save();
    g.translate(-camX, -camY);
    for (let y = 0; y < map.rows.length; y++)
      for (let x = 0; x < map.rows[y].length; x++) drawTile(map.rows[y][x], x, y, ts);
    drawPlayer(ts);
    for (const npc of npcState) {
      if (npc.def.map !== pos.map) continue;
      drawNpc(npc, ts);
    }
    g.restore();
    // JRPG scene light: warm center glow + soft vignette (one gradient/frame)
    const vg = g.createRadialGradient(canvas.width / 2, canvas.height / 2, canvas.height * .35, canvas.width / 2, canvas.height / 2, canvas.height * .95);
    vg.addColorStop(0, 'rgba(255,240,200,.07)');
    vg.addColorStop(1, pos.map === 'town' ? 'rgba(20,40,70,.20)' : 'rgba(20,10,5,.34)');
    g.fillStyle = vg; g.fillRect(0, 0, canvas.width, canvas.height);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  return {
    destroy() {
      destroyed = true;
      labVoice.stop();
      stopLabMusic();
      cancelAnimationFrame(raf);
      clearInterval(typeTimer);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    },
  };
}
