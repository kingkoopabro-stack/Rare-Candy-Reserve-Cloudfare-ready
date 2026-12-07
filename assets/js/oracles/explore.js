// Aeons — Explore mode (Dec 7, 2026, Chris). Tile/block overworld in the
// classic handheld style: start in your room, go downstairs, walk out into
// a small original town (Lantern Hollow), tall-grass wild Aeon encounters,
// capture-disc throws, Game Boy overlay controls (touch + keyboard).
// Original map/art/names only — no copied game assets.
// Pure map logic is exported for tests; DOM/canvas lives in mountExplore().

import { SPECIES, getSpecies } from './data/species.js';
import { createOracleInstance, createBattle, takeTurn, availableMoves, affordableMoves, applyExp } from './engine.js';
import { NUDGE, getMoveById } from './data/moves.js';

export const ENCOUNTER_RATE = 0.12; // PROPOSED — Chris confirms (per tall-grass step)
export const ENCOUNTER_COOLDOWN_STEPS = 3; // PROPOSED — grace steps after an encounter
export const DOWNSTAIRS_LINE = 'damn I miss moms. Wonder where she is?';
export const BOUNDARY_LINE = "I better turn back or someone will go looking for me... won't be my mom though.";
export const TOWN_NAME = 'Lantern Hollow';

// Tile legend. Walkable: . , G F R D M N U S(openings are doors/stairs)
// Solid: # W B T C K P f ~ ^ H L ! (boundary) and furniture letters per map.
export const SOLID = new Set(['#', 'W', 'B', 'T', 'C', 'K', 'P', 'f', '~', '^', 'H', 'L', '!', 'b', 'd', 's']);
export const DOOR_TILES = { D: 'door', M: 'mall', N: 'ranch', U: 'stairs-up', S: 'stairs-down', E: 'exit', 1: 'diner', 2: 'library', 3: 'podhouse', 4: 'gym' };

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
      'TTTTTTTTTTTT!TTTTTTTTTTTTT',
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
      'T,,,,,,,,,.,,,,,,FF,,,,,,T',
      'TTTTTTTTTTTT!TTTTTTTTTTTTT',
    ],
    signs: {
      '19,3': 'Lantern Diner. Smells like soup and somebody else\'s good decisions.',
      '9,6': 'Pod Keeper\'s cottage. A hand-painted sign: POD UPGRADES — FIRST ONE FREE.',
      '21,13': 'Lantern Hollow Library. Quiet outside. Somehow quieter inside.',
      '3,7': 'Flower bed. Somebody waters these every morning. You never see who.',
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

export function rollEncounter(tile, stepsSinceEncounter, rng = Math.random) {
  if (tile !== 'G') return false;
  if (stepsSinceEncounter < ENCOUNTER_COOLDOWN_STEPS) return false;
  return rng() < ENCOUNTER_RATE;
}

export function pickWild(leadLevel, rng = Math.random) {
  const pool = SPECIES.filter((s) => s.rarity === 'common');
  const species = pool[Math.floor(rng() * pool.length)] || SPECIES[0];
  const level = Math.max(1, (leadLevel || 1) + Math.floor(rng() * 5) - 2);
  return { speciesId: species.id, level };
}

// ------------------------------------------------------------------ NPCs
// Townsfolk (Chris, Dec 7): some wander a patrol in town, some keep their
// building. A-button dialogue, rotating lines. The clue chain to Minerva
// is spread across people — no map marker: diner cook -> library light,
// pod keeper -> discs hum near the library, grass watcher -> sleep combo,
// librarian -> the "storage" door. Colors are code-drawn chibi figures.
export const NPCS = [
  // Wandering townsfolk (patrol = waypoint loop, walkable tiles only)
  { id: 'plaza-pip', map: 'town', x: 8, y: 8, name: 'Pip', hair: '#d63c2f', shirt: '#2b6cb0',
    gift: { itemId: 'citrus-soda', qty: 2, line: 'Pip: Here — two Citrus Sodas. Counting lanterns is thirsty work.' },
    patrol: [[8, 8], [11, 8], [11, 12], [8, 12]],
    lines: [
      "Pip: I counted the lanterns again. Same number. Suspicious.",
      "Pip: Capture discs come from Jimbob's in the Mall. Pod full? The disc bounces back — no waste.",
      "Pip: The library light stays on WAY past closing. Who reads that much?",
    ] },
  { id: 'grass-wrenna', map: 'town', x: 18, y: 12, name: 'Wrenna', hair: '#6b4226', shirt: '#588157',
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
    gift: { itemId: 'energy-drink', qty: 1, line: 'Kit: Shh. Energy Drink. Moves cost no SP for 3 turns. You did not get it from me.' },
    lines: [
      "Kit: I hid in the storage room once. There's a whole arena under— I mean. Books. Just books.",
      "Kit: Minerva? Never heard of her. Nope. Definitely not through that door.",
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
  firstClearLucre: 150, // PROPOSED
  rematchLucre: 40, // PROPOSED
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
//        upgradePod()->message, gymCleared(), onGymEnd(partyClones, won)->message }
export function mountExplore(root, ctx) {
  let pos = { map: 'room', ...MAPS.room.spawn };
  let px = pos.x * TILE, py = pos.y * TILE; // pixel position (smooth walk)
  let moving = null; // {fromX,fromY,toX,toY,t}
  let held = new Set();
  let dialogue = null; // {lines:[], idx, text, shown, onDone}
  let encounter = null; // {wild, battle, message, busy}
  let menuOpen = false;
  let stepsSinceEncounter = ENCOUNTER_COOLDOWN_STEPS;
  const npcState = NPCS.map((def) => ({ def, x: def.x, y: def.y, px: def.x * TILE, py: def.y * TILE, wp: 0, lineIdx: 0, timer: 400 + Math.random() * 600 }));
  let destroyed = false;
  let raf = 0, lastTs = 0, typeTimer = 0;

  root.innerHTML = `
  <div class="explore-wrap">
    <div class="explore-stage">
      <canvas class="explore-canvas" width="480" height="384" aria-label="Explore ${TOWN_NAME}"></canvas>
      <div class="explore-area-tag" data-explore-area></div>
      <div class="explore-dialogue" data-explore-dialogue hidden><p data-explore-dialogue-text></p><span class="explore-dialogue__hint">A ▸</span></div>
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
  const encEl = root.querySelector('[data-explore-encounter]');
  const menuEl = root.querySelector('[data-explore-menu]');
  const gbEl = root.querySelector('[data-gb-controls]');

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
  say('Your room. Morning light through the window. Downstairs is quiet.');

  function teleport(target) {
    pos = { map: target.map, x: target.x, y: target.y, dir: target.dir || 'down' };
    px = pos.x * TILE; py = pos.y * TILE; moving = null;
    setAreaTag();
    if (target.line) say(target.line);
  }

  function tryStep(dir) {
    if (moving || dialogue || encounter || menuOpen) return;
    const res = stepExplore(pos, dir);
    pos.dir = dir;
    if (res.kind === 'move' || res.kind === 'door') {
      const blocker = npcState.find((n) => n.def.map === pos.map && n.x === res.pos.x && n.y === res.pos.y);
      if (blocker) return; // townsfolk are solid; talk with A instead
    }
    if (res.kind === 'boundary') { say(res.line); return; }
    if (res.kind === 'blocked') return;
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
    if (rollEncounter(res.tile, stepsSinceEncounter)) {
      stepsSinceEncounter = 0;
      startEncounter();
    }
  }

  function interact() {
    if (advanceDialogue()) return;
    if (encounter || menuOpen || moving) return;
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
    // One-time NPC gift (Chris, Dec 7): ctx tracks claimed ids in saved
    // state so gifts cannot be farmed; bag-full leaves the gift unclaimed.
    if (def.gift && ctx.claimGift) {
      const res = ctx.claimGift(def.id, def.gift.itemId, def.gift.qty);
      if (res?.claimed) { say([line, def.gift.line, res.message]); return; }
      if (res?.reason === 'bag-full') { say([line, 'Your Bag is full — make room and come back, the gift will keep.']); return; }
    }
    say(line);
  }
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
    const wild = pickWild(lead?.level || 1);
    const species = getSpecies(wild.speciesId);
    encounter = { wild, species, battle: null, message: `A wild ${species.name} (Lv ${wild.level}) bursts out of the tall grass!`, busy: false };
    renderEncounter();
  }
  function startGymBattle() {
    const party = (ctx.getParty ? ctx.getParty() : []).filter((o) => o.hp > 0);
    if (!party.length) { say('Minerva: Rest first. Dreams need a dreamer.'); return; }
    encounter = {
      kind: 'gym', wild: null, species: null, busy: false,
      battle: createBattle(party, buildMinervaTeam(), '1v1'),
      message: 'Minerva sends out Lull. A lullaby hums under the library…',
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
    const moves = myClone ? availableMoves(myClone, { powerfulActive: true }) : [];
    encEl.hidden = false;
    encEl.innerHTML = `
      <div class="explore-enc__scene">
        <div class="explore-enc__wild" data-enc-wild><span class="explore-enc__glyph">${isGym ? '☾' : encounter.species.name[0]}</span>
          <div>${isGym
            ? `<strong>Minerva</strong> · Nox gym leader<br>${foeClone ? `${foeClone.nickname || foeClone.name} · Lv ${foeClone.level}` : ''}`
            : `<strong>${encounter.species.name}</strong> · ${encounter.species.type} · Lv ${encounter.wild.level}`}</div></div>
        <div class="explore-enc__disc" data-enc-disc hidden>◎</div>
      </div>
      ${encFighterHtml(foeClone, isGym ? `Minerva's ${foeClone?.nickname || foeClone?.name || 'Aeon'}` : `Wild ${encounter.species.name}`)}
      ${encFighterHtml(myClone, myClone ? (myClone.nickname || myClone.name) : 'No Aeon in party')}
      <p class="explore-enc__msg" role="status">${encounter.message}</p>
      <div class="explore-enc__actions">
        ${myClone && myClone.hp > 0 ? moves.map((m) => `<button type="button" class="game-btn game-btn--leaf" data-enc-move="${m.id}" ${encounter.busy || (m.spCost > myClone.sp && !(myClone.spFreeTurns > 0)) ? 'disabled' : ''}>${m.name} · ${m.spCost} SP</button>`).join('') : ''}
        ${isGym ? '' : `<button type="button" class="game-btn game-btn--wood" data-enc-throw ${encounter.busy || !ctx.discCount() ? 'disabled' : ''}>◎ Throw disc (${ctx.discCount()})</button>`}
        ${myClone && myClone.hp > 0 && ctx.battleItems && ctx.battleItems().length ? `<span class="explore-enc__items"><select data-enc-item aria-label="Use an item (takes the turn)">${ctx.battleItems().map((i) => `<option value="${i.id}">${i.name} ×${i.qty}</option>`).join('')}</select><button type="button" class="game-btn game-btn--wood" data-enc-use-item ${encounter.busy ? 'disabled' : ''}>Use item</button></span>` : ''}
        <button type="button" class="game-btn game-btn--ghost" data-enc-run ${encounter.busy ? 'disabled' : ''}>${isGym ? 'Forfeit' : 'Run'}</button>
      </div>`;
    encEl.querySelectorAll('[data-enc-move]').forEach((btn) => btn.addEventListener('click', () => encMove(btn.dataset.encMove)));
    encEl.querySelector('[data-enc-throw]')?.addEventListener('click', encThrow);
    encEl.querySelector('[data-enc-use-item]')?.addEventListener('click', () => {
      const sel = encEl.querySelector('[data-enc-item]');
      if (sel) encUseItem(sel.value);
    });
    encEl.querySelector('[data-enc-run]')?.addEventListener('click', () => {
      if (encounter?.kind === 'gym' && encounter.battle) {
        const msg = ctx.onGymEnd(encounter.battle.sides[0].party, false);
        encounter = null; renderEncounter(); say(msg);
        return;
      }
      encounter = null; renderEncounter(); say('Got away safely.');
    });
  }
  function ensureBattle() {
    if (encounter.battle) return encounter.battle;
    const lead = ctx.getLead();
    const wildInst = createOracleInstance(encounter.wild.speciesId, { level: encounter.wild.level });
    encounter.battle = createBattle([lead], [wildInst], '1v1', { expMultiplier: 0.5 });
    return encounter.battle;
  }
  function encMove(moveId) {
    if (!encounter || encounter.busy) return;
    const isGym = encounter.kind === 'gym';
    const battle = isGym ? encounter.battle : ensureBattle();
    const foe = battle.sides[1].party[battle.sides[1].active[0] ?? 0];
    const mine = battle.sides[0].party[battle.sides[0].active[0] ?? 0];
    let foeMove;
    if (isGym) {
      foeMove = chooseGymMove(foe, mine);
    } else {
      const foeMoves = affordableMoves(foe, { powerfulActive: true });
      foeMove = foeMoves.length ? foeMoves[Math.floor(Math.random() * foeMoves.length)].id : NUDGE.id;
    }
    const before = battle.log.length;
    encounter.battle = takeTurn(battle, [moveId ? [{ slot: 0, moveId }] : [], [{ slot: 0, moveId: foeMove }]]);
    const events = encounter.battle.log.slice(before);
    const parts = [];
    for (const e of events) {
      if (e.type === 'damage') parts.push(`${e.damage} damage${e.crit ? ' — critical!' : ''}${e.typeMult === 1.5 ? ' Super effective!' : ''}`);
      else if (e.type === 'status-inflicted' && e.status === 'asleep') parts.push('Fell asleep! 💤');
      else if (e.type === 'asleep') parts.push('Fast asleep… 💤');
      else if (e.type === 'woke-up') parts.push('Woke up!');
      else if (e.type === 'miss') parts.push('Missed!');
      else if (e.type === 'faint') parts.push('Fainted!');
      else if (e.type === 'send-out') parts.push('Next Aeon steps in!');
    }
    encounter.message = parts.length ? parts.join(' ') : 'The moves clash…';
    const b = encounter.battle;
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
      const exp = 10 + encounter.wild.level * 4; // PROPOSED wild EXP
      ctx.onBattleEnd(myClone, true, encounter.wild, exp);
      encounter.message = `Wild ${encounter.species.name} fainted! Your Aeon gained ${exp} EXP.`;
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
    const battle = encounter.kind === 'gym' ? encounter.battle : ensureBattle();
    const mine = battle.sides[0].party[battle.sides[0].active[0] ?? 0];
    const res = ctx.useBattleItem(itemId, mine);
    if (!res?.ok) { encounter.message = res?.message || 'That item cannot be used now.'; renderEncounter(); return; }
    encounter.message = res.message;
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
      <div class="dialogue-choices"><button type="button" class="game-btn game-btn--wood" data-explore-pod-upgrade>${ctx.podInfo().free ? `Claim FREE pod upgrade (+${ctx.podInfo().increment} room)` : `Pod upgrade +${ctx.podInfo().increment} room — ${ctx.podInfo().cost} Lucre`}</button></div>
      <label class="explore-menu__opacity">Game Boy controls opacity
        <input type="range" min="15" max="100" step="5" value="${Math.round(ctx.getOpacity() * 100)}" data-explore-opacity>
      </label>
      <div class="dialogue-choices">
        <button type="button" class="game-btn game-btn--leaf" data-explore-menu-close>Keep exploring</button>
        <button type="button" class="game-btn game-btn--ghost" data-explore-leave>Leave Explore</button>
      </div></div>`;
    menuEl.querySelector('[data-explore-pod-upgrade]').addEventListener('click', () => {
      toggleMenu(false); say(ctx.upgradePod());
    });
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
    const indoor = pos.map !== 'town';
    // base
    g.fillStyle = indoor ? ((x + y) % 2 ? '#c9a06a' : '#bd9257') : ((x + y) % 2 ? '#7ec850' : '#74bd48');
    if (tile === '.') g.fillStyle = indoor ? g.fillStyle : '#e3cf9e';
    if (tile === 'R') g.fillStyle = '#a63d5e';
    if (tile === '~') g.fillStyle = '#3f8fd2';
    if (tile === 'G') g.fillStyle = '#4e9a3d';
    if (tile === '#') g.fillStyle = '#8a6a4a';
    if (tile === 'W') g.fillStyle = '#bfe3f2';
    if (tile === '^') g.fillStyle = '#b5533c';
    if (tile === 'H') g.fillStyle = '#f2e2c4';
    g.fillRect(X, Y, TILE, TILE);
    // JRPG shading (Chris, Dec 7): soft top-light + bottom shade on every
    // tile so flat color reads as lit ground; checkerboard kept subtle.
    g.fillStyle = 'rgba(255,255,235,.10)'; g.fillRect(X, Y, TILE, 9);
    g.fillStyle = 'rgba(20,40,20,.10)'; g.fillRect(X, Y + TILE - 8, TILE, 8);
    if (!indoor && tileHash(x, y, 31) > .72) { // sun-dapple patch
      g.fillStyle = 'rgba(255,246,180,.13)';
      g.beginPath(); g.ellipse(X + 8 + tileHash(x, y, 32) * 16, Y + 8 + tileHash(x, y, 33) * 16, 9, 6, .4, 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(0,0,0,.05)'; g.strokeRect(X + .5, Y + .5, TILE - 1, TILE - 1);
    // Chunk detail (Chris, Dec 7): cobblestone walkways, grassy fields,
    // plank floors indoors — code-drawn, deterministic, cheap on mobile.
    if (tile === '.' && !indoor) { // cobblestone walkway
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
        const jx = (tileHash(x, y, r * 3 + c) - .5) * 3, jy = (tileHash(y, x, r * 3 + c) - .5) * 3;
        const sx = X + 6 + c * 10 + (r % 2 ? 3 : -2) + jx, sy = Y + 6 + r * 10 + jy;
        g.fillStyle = ['#d8c49a', '#cdb586', '#e6d5ac'][Math.floor(tileHash(x + c, y + r, 7) * 3)];
        g.beginPath(); g.ellipse(sx, sy, 5.2, 4.2, tileHash(x, y, c) * .6, 0, 7); g.fill();
        g.strokeStyle = 'rgba(120,95,55,.45)'; g.lineWidth = 1; g.stroke();
      }
    } else if (tile === ',' && !indoor) { // grassy field texture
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
    if (tile === 'H') { // brick walls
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
    if (tile === '^') { // roof shingles + ridge light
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
    if (tile === 'T' && !indoor) { // lantern tree, layered JRPG canopy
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
        const gx = X + 5 + i * 6, sway = Math.sin(t / 500 + x + i) * 2;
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
    else if (tile === 'L') { g.fillStyle = '#4a4a55'; g.fillRect(cx - 2, Y + 8, 4, TILE - 8); g.fillStyle = '#ffd97a'; g.beginPath(); g.arc(cx, Y + 8, 6, 0, 7); g.fill(); }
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
    else if (tile === '!') { // boundary: trees / path fading out
      g.fillStyle = pos.map === 'town' ? '#74bd48' : '#c9a06a'; g.fillRect(X, Y, TILE, TILE);
      g.fillStyle = '#2e7d32'; g.beginPath(); g.arc(cx, cy, 13, 0, 7); g.fill();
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
      if (dialogue || encounter || menuOpen) continue;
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
    if (pos.map === 'town') {
      const sky = g.createLinearGradient(0, 0, 0, canvas.height);
      sky.addColorStop(0, '#6ec1f2'); sky.addColorStop(.55, '#a8dff7'); sky.addColorStop(1, '#dff4ff');
      g.fillStyle = sky;
    } else {
      const wall = g.createLinearGradient(0, 0, 0, canvas.height);
      wall.addColorStop(0, '#4a3626'); wall.addColorStop(1, '#2e2015');
      g.fillStyle = wall;
    }
    g.fillRect(0, 0, canvas.width, canvas.height);
    if (pos.map === 'town') {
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
      cancelAnimationFrame(raf);
      clearInterval(typeTimer);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    },
  };
}
