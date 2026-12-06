// Oracles — Sanctuary UI (Phase 1 pages). PRESENTATION ONLY.
// All game rules come from the pure modules (data/*, engine, ranch, dex,
// bag, hatchery, state, options). This file only renders state and calls
// module functions. No game-rule numbers are hardcoded here — counts,
// rates, defaults and text that is a rule are read from the modules.
// Oracles are called Oracles, not AI. The profile helper is opt-in, OFF
// by default, and is NOT built in this phase (placeholder only).
// Source: oracles-battle-system-design.md v7.

import { STORAGE_KEY, MAX_EGG_SLOTS, MAX_PARTY, LocalStorageAdapter, loadOrCreate } from './state.js';
import { createEgg, hatchProgress, rockingSpeed, hatchEgg, ACTIONS_TO_HATCH } from './hatchery.js';
import {
  createOracleInstance, maxHpFor, spPoolFor, expForLevel, availableMoves, affordableMoves,
  LEVEL_CAP, createBattle, takeTurn, streakBonusFor, isPowerfulOracle, tempMovesFor, applyExp,
} from './engine.js';
import { BAG_MAX_SLOTS, ITEM_DEFS, slotsUsed, useItem, removeItem, addItem } from './bag.js';
import { DEFAULT_OPTIONS, isReducedAnimations, shouldPlayMusic, shouldShowCompanion, reduceFlashing, describeAnimationMode, shinyPresentation } from './options.js';
import { WREN_LINES, wrenLine } from './data/wren.js';
import { SPECIES, SKILL_STAT, getSpecies } from './data/species.js';
import { getAttitude } from './data/attitudes.js';
import { getMovesForSpecies, getMoveById, NUDGE, knownMovesForLevel } from './data/moves.js';
import { weaknessesOf, perfectOppositeOf } from './data/types.js';
import { setOwned, registerSight, recordBattle, entryTier, entrySymbol } from './dex.js';
import { TIER_SYMBOLS, TIER_LABELS } from './data/compatibility.js';
import { MALL_SHOPS, itemsForShop, getMallItem, SLOT_LABELS } from './data/mall.js';
import { createMallState, buyCosmetic, equipCosmetic, unequipCosmetic, equippedFor, isEquipped, ownsItem, isShopLocked } from './mall.js';
import { PLATFORM_FEE_RATE, SALE_CURRENCIES, feeFor, sellerReceives, SAMPLE_TRADERS, sampleCounterpartyId, createTradeState, createListing, cancelListing, markListingSold, validateSwap, createSwapOffer, acceptSwapOffer, declineSwapOffer, cancelSwapOffer } from './trade.js';
import { MALL_WALKIN_DEFS_SVG, MALL_WALKIN_SCENES, MALL_SHOP_SIGNS, MALL_LOCKED_NOTES, mallFacadeSvg } from './mall-walkin-scenes.js';
import { shouldPlayIntro, playFirstHatchIntro, hasSeenIntro, reducedMotionActive, INTRO_PLAYER_CSS, INTRO_VIDEO_DEFAULT_URL } from './intro-player.js';
import {
  DAILY_CHR_BUDGET_HOURS, RANCH_CHR_CAP, FAMILIARITY_LEARN_AT, chrGain, familiarityGain,
  ranchExpPerHour, rollVibeSkillPickup, learnSkill, vibeCheck, formatElapsed, fullHours,
} from './ranch.js';

// ---------------------------------------------------------------- state
let state = loadOrCreate(LocalStorageAdapter);
// Merge in any options keys added since this state was first saved.
state.options = { ...DEFAULT_OPTIONS, ...(state.options || {}) };
if (!state.bag) state.bag = { items: [{ id: 'egg', qty: 1 }, { id: 'health-pot', qty: 4 }, { id: 'sp-pot', qty: 4 }] };
if (!Array.isArray(state.eggs)) state.eggs = [];
if (!Array.isArray(state.oracles)) state.oracles = [];
if (!Array.isArray(state.party)) state.party = [];
if (typeof state.actionCount !== 'number') state.actionCount = 0;
// Phase 2 state (merged in when missing — older local saves predate them).
if (!Array.isArray(state.challenges)) state.challenges = [];
if (!state.ranch) state.ranch = { dropoffs: [], dailyBudgetUsedHours: 0, budgetDay: null };
if (!Array.isArray(state.ranch.dropoffs)) state.ranch.dropoffs = [];
if (typeof state.ranch.dailyBudgetUsedHours !== 'number') state.ranch.dailyBudgetUsedHours = 0;
// Phase 3 state (merged in when missing — older local saves predate them).
if (!state.mall || !Array.isArray(state.mall.owned)) state.mall = createMallState();
if (!state.mall.equipped) state.mall.equipped = {};
if (typeof state.mallFirstVisitSeen !== 'boolean') state.mallFirstVisitSeen = false;
if (!state.trade || !Array.isArray(state.trade.listings) || !Array.isArray(state.trade.swaps)) state.trade = createTradeState();
if (typeof state.lucre !== 'number') state.lucre = 0;
if (typeof state.winStreak !== 'number') state.winStreak = 0;
if (typeof state.totalPvpWins !== 'number') state.totalPvpWins = 0;
if (typeof state.totalPvpLosses !== 'number') state.totalPvpLosses = 0;
if (!state.dex) state.dex = {};
if (!state.care) state.care = {}; // { [oracleId]: { feed: ms, play: ms, rest: ms } }

function save() { LocalStorageAdapter.save(state); syncStateSoon(); }

// --- Server sync (best-effort, local-first) ---
// Attempts to push local state + Dex events to /api/oracles when it is
// reachable (functions/api/oracles.js: state/action/dex endpoints). On a
// static server the API answers 404 / db_unavailable — that is expected and
// the page degrades silently to local-only. Local state is the authority in
// this phase; nothing is ever pulled down over it, so a stale or empty
// server row can never clobber local progress.
let lastSyncAt = 0;
let syncTimer = null;
function deviceId() {
  try { return localStorage.getItem('dwc-device-id') || ''; } catch { return ''; }
}
function syncStateSoon() {
  if (!deviceId()) return;
  const now = Date.now();
  if (now - lastSyncAt < 5000 && !syncTimer) {
    syncTimer = setTimeout(() => { syncTimer = null; syncStateSoon(); }, 5000);
    return;
  }
  lastSyncAt = now;
  fetch('/api/oracles', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'state', device_id: deviceId(), state }),
  }).catch(() => { /* static server / db_unavailable — local-only, silent */ });
}
function syncDex(speciesId, subAction, result) {
  if (!deviceId()) return;
  fetch('/api/oracles', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'dex', device_id: deviceId(), dex_action: subAction, species: speciesId, ...(result ? { result } : {}) }),
  }).catch(() => { /* local-only, silent */ });
}

// A brand-new user gets their first egg in nest slot 1 (doc §8).
function ensureFirstEgg() {
  if (state.eggs.length === 0 && state.oracles.length === 0 && !state.pendingHatch && !state.waitingOracle && !state.optedOut) {
    state.eggs.push(createEgg());
    save();
  }
}
ensureFirstEgg();

// Reduced motion (Dec 6, 2026): EITHER the Options REDUCED setting OR the
// OS prefers-reduced-motion setting counts — the brief says respect both.
// Every animation gate in this file goes through animationsReduced().
function prefersReducedMotion() {
  try { return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}
function animationsReduced() {
  return isReducedAnimations(state.options) || prefersReducedMotion();
}

// ---------------------------------------------------------------- helpers
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STAT_LABELS = [['atk', 'ATK'], ['def', 'DEF'], ['spd', 'SPD'], ['chr', 'CHR'], ['spAtk', 'Sp ATK'], ['spDef', 'Sp DEF'], ['end', 'End']];

let currentRoute = 'hatchery';
let inspectId = null;
let wrenLineIndex = 0;
let cycleTimer = null;

// --- Phase 2 module state (in-memory only; the battle itself is not
// persisted — a reload mid-battle abandons it. Results land in state.) ---
// Care cooldown: 3 hours per kind per Oracle, client-side. The number comes
// from the server (functions/api/oracles.js CARE_COOLDOWN_MS); the server
// enforces the same 3 hours, so a forged client tap still cannot farm care.
const CARE_COOLDOWN_MS = 3 * 60 * 60 * 1000;
const CARE_HAPPINESS_GAIN = 5; // matches the API's CARE_HAPPINESS_GAIN (Phase 1 gave +1 — aligned in Phase 2)
let careMessage = '';
let eggCareNote = ''; // one-line response shown after an egg care tap (rock/sing/warm)

// Practice-bot roster (placeholder, build log): the 5 species the bot draws
// from. Chris picks the final 5. Difficulty level offsets are placeholder
// tuning: easy −2, normal +0, hard +2 vs the player's lead Oracle's level.
const BOT_ROSTER = ['boulderbit', 'bloopfin', 'sparkit', 'cindercub', 'wisplet'];
const BOT_DIFFICULTIES = { easy: { label: 'Easy', levelOffset: -2 }, normal: { label: 'Normal', levelOffset: 0 }, hard: { label: 'Hard', levelOffset: 2 } };
const WAGER_DEFAULT = 2;

let activeBattle = null; // engine battle state (createBattle/takeTurn)
let battleMeta = null; // { kind: 'bot'|'challenge'|'quick', format, wager, foeName, difficulty, challengeId }
let battleChoices = {}; // { [playerActiveSlot]: moveId }
let battleResult = null; // finished-battle summary for the win/loss screen
let pvpUi = { format: '1v1', picks: [], wager: WAGER_DEFAULT, difficulty: 'normal', quickState: null, challengeName: '', matchmakingNote: false };
let mallUi = { shop: null }; // null = shop list, otherwise a shop id
let mallMessage = '';
let tradeUi = { listingOracleId: '', listingPrice: '', listingCurrency: 'PayPal' };
let tradeMessage = '';
let ranchTimer = null;
let ranchSettleTimer = null;
let lastRanchNote = null; // summary of the last Ranch settle, shown on the board

// ================================================================ Dec 6, 2026 — Sanctuary overhaul (Chris's feedback).
// Menu buttons NAVIGATE: each area opens as a full overlay with its own
// scenery and a "Leave" button back to the Sanctuary greeting. The overlay
// WRAPS the existing route rendering — it does not replace it.
let overlayOpen = false; // an area overlay is open (currentRoute is the area shown)
let overlayFirstSeen = {}; // route -> true once its longer first-entry animation played
try { overlayFirstSeen = JSON.parse(localStorage.getItem('rcr-oracles-areas-seen') || '{}') || {}; } catch { overlayFirstSeen = {}; }
function markAreaSeen(route) {
  if (overlayFirstSeen[route]) return false;
  overlayFirstSeen[route] = true;
  try { localStorage.setItem('rcr-oracles-areas-seen', JSON.stringify(overlayFirstSeen)); } catch {}
  return true;
}

// Per-area scenery (Dec 6, 2026): the hero background, tint, and dressing
// change per area. The area music already changes per area (syncAreaMusic) —
// the scenery matches it. Ranch reuses the Ranch background, re-framed.
const AREA_SCENERY = {
  hatchery: { label: 'Hatchery', blurb: 'Warm nests, rocking eggs, new friends hatching.', dressing: '🥚', cls: 'scenery--hatchery', arrival: 'You step through the gate and the smell of warm hay hits you — eggs rock gently in their nests.' },
  oracles: { label: 'My Oracles', blurb: 'Your party of three, and the collection box.', dressing: '✨', cls: 'scenery--oracles', arrival: 'Your Oracles are here, hopping and showing off — your party up top, the rest in the box below.' },
  bag: { label: 'Bag', blurb: 'Pots, eggs, and the mystery Common Candy.', dressing: '🎒', cls: 'scenery--bag', arrival: 'You unsling your Bag — pots, eggs, and one mystery candy rattle around inside.' },
  pvp: { label: 'PvP', blurb: 'The firewall arena — captured spirits test each other.', dressing: '⚔️', cls: 'scenery--pvp', arrival: 'The arena hums under your feet. Somewhere across the firewall, an opponent is waiting.' },
  dex: { label: 'Dex', blurb: 'The Digital Grimoire — every species you have seen.', dressing: '📖', cls: 'scenery--dex', arrival: 'Dusty pages, glowing runes — every species you have ever seen, written down.' },
  ranch: { label: 'Ranch', blurb: 'Open fields where Oracles play, socialize, and learn.', dressing: '🌾', cls: 'scenery--ranch', arrival: 'Open fields, a wooden fence, and Oracles playing in the sun — Wren’s Ranch, down below the Sanctuary.' },
  mall: { label: 'The Cosmetics Mall', blurb: 'A rain-slicked neon alley of little shops — cosmetics only.', dressing: '🏬', cls: 'scenery--mall', arrival: 'Rain on the cobbles, neon in the puddles — you have walked into the alley, and every shop is lit up.' },
  trade: { label: 'Trade & Sell', blurb: 'Pass a captured spirit to another user.', dressing: '🤝', cls: 'scenery--trade', arrival: 'A busy little market corner — Oracles change hands here, for Lucre or for real money.' },
  options: { label: 'Options', blurb: 'Music, animations, notifications — tune it all here.', dressing: '⚙️', cls: 'scenery--options', arrival: 'A quiet side room with all the dials — music, motion, and how your Oracle follows you.' },
};

// Wren first-visit talk bubble (Dec 6, 2026): shows once per user, replayable
// with the "Hear Wren's intro again" button under her box.
const WREN_INTRO_KEY = 'rcr-oracles-wren-intro-seen';
let wrenBubbleDismissed = false;
let wrenBubbleForced = false; // replayed via the button — stays up until dismissed
function wrenIntroSeen() {
  try { return localStorage.getItem(WREN_INTRO_KEY) === '1'; } catch { return true; }
}
function renderWrenBubble() {
  const bubble = $('#wrenBubble');
  if (!bubble) return;
  bubble.hidden = !(wrenBubbleForced || (!wrenIntroSeen() && !wrenBubbleDismissed));
}

// Guest prompt (Dec 6, 2026) — Chris's exact words, used whenever a
// not-logged-in user tries to buy or interact in the Mall. Signed-in =
// a device id is stored (the same mechanism the site header uses).
const GUEST_PROMPT = 'create an account silly if you want to join the fun, its free!';
function guestGuard() {
  if (deviceId()) return false;
  mallMessage = GUEST_PROMPT;
  return true;
}

// 16-bit Bag opening animation (Dec 6, 2026): plays when the Bag overlay
// opens, under ~1.2s, skippable, skipped under reduced-motion.
let bagUi = { anim: undefined }; // 'playing' | 'done'
let bagAnimTimer = null;
function stopBagAnimTimer() { if (bagAnimTimer) { clearTimeout(bagAnimTimer); bagAnimTimer = null; } }
function syncBagAnim() {
  if (bagUi.anim === undefined) {
    if (animationsReduced()) { bagUi.anim = 'done'; return; }
    bagUi.anim = 'playing';
  }
  if (bagUi.anim === 'playing' && !bagAnimTimer) {
    bagAnimTimer = setTimeout(() => { bagAnimTimer = null; bagUi.anim = 'done'; render(); }, 1200);
  }
}
function bagAnimHtml() {
  return `<h2>Bag</h2>
  <div class="bag-anim" role="status" aria-label="Opening your Bag">
    <div class="bag-anim__bag" aria-hidden="true">🎒</div>
    <div class="bag-anim__sparks" aria-hidden="true"><span>✦</span><span>✦</span><span>✦</span><span>✦</span></div>
    <p><strong>Opening your Bag…</strong></p>
    <p><button class="btn ghost" data-bag-anim-skip type="button">Skip</button></p>
  </div>`;
}

// Mall walk-in (Dec 6, 2026) — Hawkins's alley storyboard, integrated: the 9
// SVG shots + storefront facades from the accepted walk-in draft
// (mall-walkin-scenes.js, extracted verbatim from
// hawkins-drafts/drafts/mall-walkin-alley.html — Decision #19). The draft's
// placeholder stock/prices and hardcoded Lucre 42 were NOT carried over —
// the frozen frame and shop panels use the live shop data (data/mall.js) and
// real Lucre. First visit plays the walk-in (~2s a shot, skippable,
// click-to-advance); repeat visits go straight to the frozen frame.
const MALL_WALKIN_SHOT_MS = 2000;
let mallWalkinTimer = null;
let mallWalkinShot = 0;
function stopMallWalkinTimers() { if (mallWalkinTimer) { clearTimeout(mallWalkinTimer); mallWalkinTimer = null; } }
function scheduleMallWalkinShot() {
  stopMallWalkinTimers();
  mallWalkinTimer = setTimeout(() => {
    mallWalkinTimer = null;
    mallWalkinShot += 1;
    if (mallWalkinShot >= MALL_WALKIN_SCENES.length) { finishMallWalkin(); return; }
    render();
  }, MALL_WALKIN_SHOT_MS);
}
function startMallWalkin() {
  stopMallWalkinTimers();
  mallUi.walkin = 'playing';
  mallWalkinShot = 0;
  scheduleMallWalkinShot();
}
function finishMallWalkin() {
  stopMallWalkinTimers();
  mallUi.walkin = 'done';
  if (!state.mallFirstVisitSeen) { state.mallFirstVisitSeen = true; save(); }
  render();
}
function syncMallWalkin() {
  // Called from render() while the Mall overlay is open.
  if (mallUi.walkin === undefined) {
    if (animationsReduced() || state.mallFirstVisitSeen) { mallUi.walkin = 'done'; return; }
    mallUi.walkin = 'playing';
    mallWalkinShot = 0;
  }
  if (mallUi.walkin === 'playing' && !mallWalkinTimer) scheduleMallWalkinShot();
}
// The shared SVG defs (glow filter, alley gradients, lantern/ivy/tower
// symbols) must exist once in the document for the walk-in shots and the
// storefront facades to render.
function ensureMallDefs() {
  if (document.getElementById('mallWalkinDefs')) return;
  const wrap = document.createElement('div');
  wrap.innerHTML = MALL_WALKIN_DEFS_SVG;
  document.body.appendChild(wrap);
}
function mallWalkinHtml() {
  return `
  <h2>The Cosmetics Mall</h2>
  <div class="mall-walkin">
    <div class="mall-walkin__stage" data-mall-walkin-stage role="button" tabindex="0" aria-label="Mall walk-in — click to walk faster" title="Click to walk faster">
      <div class="mall-walkin__rain" aria-hidden="true"></div>
      ${MALL_WALKIN_SCENES.map((s, i) => `<div class="shot ${i === mallWalkinShot ? 'active' : ''}" ${i === mallWalkinShot ? '' : 'aria-hidden="true"'}>
        <div class="dolly">${s.svg}</div>
        <span class="shot-num">${esc(s.label)}</span>
        <p class="caption">${s.caption}</p>
      </div>`).join('')}
    </div>
    <div class="mall-walkin__dots">${MALL_WALKIN_SCENES.map((s, i) => `<span class="${i === mallWalkinShot ? 'on' : ''}"></span>`).join('')}</div>
    <div class="mall-walkin__foot">
      <p class="muted">Walking into the Mall… shot ${mallWalkinShot + 1} of ${MALL_WALKIN_SCENES.length} — click the scene to walk faster.</p>
      <p><button class="btn ghost" data-mall-walkin-skip type="button">Skip the walk-in</button></p>
    </div>
  </div>`;
}

// ORACLE NET first-hatch intro (Dec 6, 2026, doc §16) — the intro player
// (intro-player.js) wired to the first hatch. The 77 MB video file is
// uploaded separately (see the report); when it is NOT on the server yet the
// intro is skipped silently and the seen flag is NOT set, so nothing errors
// and nothing is lost. Fire-and-forget: the hatch UI is never blocked.
let introCssInjected = false;
async function maybePlayIntro(isFirstHatch) {
  if (!shouldPlayIntro({ introSeen: hasSeenIntro(), isFirstHatch, reducedMotion: reducedMotionActive(state.options) })) return;
  try {
    const res = await fetch(INTRO_VIDEO_DEFAULT_URL, { method: 'HEAD' });
    if (!res.ok) return; // video not uploaded yet — skip silently, don't mark seen
  } catch { return; }
  if (!introCssInjected) {
    const style = document.createElement('style');
    style.textContent = INTRO_PLAYER_CSS;
    document.head.appendChild(style);
    introCssInjected = true;
  }
  playFirstHatchIntro(); // not awaited — the hatch result shows underneath
}

// Ranch field mood (Dec 6, 2026) — derived from EXISTING fields only:
// happiness (0–100), HP, hours at the Ranch, time since last feed (the care
// log), and the levels of the other Oracles sharing the field. No new stats.
function ranchMood(oracle, drop, others) {
  const now = Date.now();
  const hoursHere = Math.floor((now - (drop?.droppedAtMs || now)) / 3600000);
  const lastFeed = state.care[oracle.id]?.feed || 0;
  const hoursSinceFeed = lastFeed ? Math.floor((now - lastFeed) / 3600000) : 99;
  const hpPctVal = oracle.maxHp ? oracle.hp / oracle.maxHp : 1;
  const bigNeighbor = (others || []).find((o) => o && o.id !== oracle.id && o.level >= oracle.level + 5);
  if (bigNeighbor) return { key: 'scared', icon: '😨', label: `scared of ${bigNeighbor.nickname || bigNeighbor.name} — it is much bigger` };
  if (hpPctVal < 0.5) return { key: 'hurt', icon: '🤕', label: 'hurt — low HP, needs a Health Pot or some rest' };
  if (hoursSinceFeed >= 3 && (oracle.happiness || 0) < 50) return { key: 'hungry', icon: '🍗', label: 'hungry — it has not been fed in a while' };
  if (hoursHere >= 12) return { key: 'sleepy', icon: '😴', label: 'sleepy — it has been at the Ranch a long time' };
  if (hoursHere >= 8) return { key: 'bored', icon: '🥱', label: 'bored — it has been here a while without being picked up' };
  if ((oracle.happiness || 0) >= 60) {
    let playful = false;
    if (drop?.partner) {
      const ps = getSpecies(drop.partner.speciesId);
      const vibe = vibeCheck(withInterests(oracle), withInterests({ ...drop.partner, interests: ps?.interests || [], type: drop.partner.type || ps?.type }));
      playful = vibe.vibing;
    }
    return playful
      ? { key: 'playful', icon: '🎉', label: 'playful — vibing with its Ranch partner' }
      : { key: 'happy', icon: '😊', label: 'happy' };
  }
  return { key: 'content', icon: '🙂', label: 'content' };
}
function happinessHearts(happiness) {
  const filled = Math.max(0, Math.min(5, Math.round((happiness || 0) / 20)));
  return '♥'.repeat(filled) + '♡'.repeat(5 - filled);
}
// Thought bubbles (Dec 6, 2026): every few seconds, staggered per Oracle,
// a small floating bubble pops up above one Ranch Oracle with an emotion
// icon for its current mood. Light and occasional, never all at once.
// Reduced-motion: the bubble still appears, without the float animation.
let ranchBubbleTimer = null;
let ranchBubbleIndex = 0;
function stopRanchBubbleTimer() { if (ranchBubbleTimer) { clearInterval(ranchBubbleTimer); ranchBubbleTimer = null; } }
function startRanchBubbleTimer() {
  stopRanchBubbleTimer();
  // Show one bubble right away (Dec 6, 2026 fix) — otherwise a quick look
  // at the Ranch can miss the 4.5s cycle entirely. Then keep cycling.
  const firstIds = [...state.ranch.dropoffs.map((d) => d.oracleId), ...ranchSampleOracles().map((s) => s.id)];
  if (firstIds.length) showRanchThoughtBubble(firstIds[0]);
  ranchBubbleTimer = setInterval(() => {
    // Field Oracles get bubbles, samples included (Dec 6, 2026 fix) — the
    // samples are in the field now, so they bubble too.
    const ids = [...state.ranch.dropoffs.map((d) => d.oracleId), ...ranchSampleOracles().map((s) => s.id)];
    if (!ids.length) return;
    const id = ids[ranchBubbleIndex % ids.length];
    ranchBubbleIndex += 1;
    showRanchThoughtBubble(id);
  }, 3000);
}
function showRanchThoughtBubble(oracleId) {
  const slot = document.querySelector(`[data-ranch-thought-slot="${oracleId}"]`);
  const oracle = state.oracles.find((o) => o.id === oracleId) || ranchSampleOracles().find((o) => o.id === oracleId);
  const drop = ranchDropoffFor(oracleId);
  if (!slot || !oracle) return;
  const others = [
    ...state.ranch.dropoffs.map((d) => state.oracles.find((o) => o.id === d.oracleId)).filter(Boolean),
    ...ranchSampleOracles(),
  ];
  const mood = ranchMood(oracle, drop, others);
  slot.innerHTML = '';
  const bubble = document.createElement('div');
  bubble.className = 'ranch-thought';
  bubble.setAttribute('role', 'status');
  bubble.title = mood.label;
  bubble.textContent = mood.icon;
  slot.appendChild(bubble);
  setTimeout(() => { bubble.remove(); }, 3500);
}

// Sample Ranch residents — placeholder stand-ins for other users' Oracles,
// built from the species data so the board can be verified locally. They are
// clearly marked as samples in the UI; real residents arrive with accounts.
const RANCH_SAMPLES = [
  { speciesId: 'wisplet', attitude: 'Curious', level: 6 },
  { speciesId: 'ironkit', attitude: 'Grumpy', level: 4 },
  { speciesId: 'murmlet', attitude: 'Shy', level: 5 },
  { speciesId: 'lumenpup', attitude: 'Sweet', level: 3 },
];
function ranchSampleOracles() {
  // Samples arrive happy (Dec 6, 2026): createOracleInstance defaults
  // happiness to 0, which would show empty hearts and a hungry mood in the
  // field. Give each sample a warm, varied happiness so the field reads
  // alive, not neglected.
  const sampleHappiness = { wisplet: 82, ironkit: 68, murmlet: 74, lumenpup: 88 };
  return RANCH_SAMPLES.map((s) => {
    const o = createOracleInstance(s.speciesId, {
      id: `ranch-sample-${s.speciesId}`, level: s.level, attitude: s.attitude,
    });
    o.happiness = sampleHappiness[s.speciesId] ?? 75;
    return o;
  });
}
// ranch.js vibeCheck reads oracle.interests — instances carry speciesId only,
// so merge the species interests in before checking.
function withInterests(oracle) {
  const species = getSpecies(oracle.speciesId);
  return { ...oracle, interests: species ? species.interests : [] };
}

function partnerOracle() {
  return state.oracles.find((o) => o.id === state.partnerId) || null;
}
function firstEgg() { return state.eggs[0] || null; }

// ---------------------------------------------------------------- actions
// Counts ANY site action toward the hatch (doc §8: any 10 site actions).
// Called by menu visits, care taps, hatching steps, and from other pages
// via window.RCROracles.recordAction().
function recordAction(source) {
  state.actionCount = (state.actionCount || 0) + 1;
  const egg = firstEgg();
  if (egg) egg.actionsDone = Math.min(ACTIONS_TO_HATCH, (egg.actionsDone || 0) + 1);
  save();
  if (egg && egg.actionsDone >= ACTIONS_TO_HATCH && !state.pendingHatch) triggerHatch();
  render();
  return state.actionCount;
}

function triggerHatch() {
  const egg = state.eggs.shift();
  if (!egg) return;
  // First hatch ever? (doc §16: the intro plays on the FIRST hatch only.)
  const isFirstHatch = state.oracles.length === 0 && !state.waitingOracle;
  const result = hatchEgg(egg);
  const oracle = createOracleInstance(result.speciesId, {
    attitude: result.attitude, palette: result.palette, isShiny: result.isShiny,
  });
  state.pendingHatch = { oracle, hatched: result };
  // The egg leaves the Bag — its slot frees up (doc §8/§12).
  const removed = removeItem(state.bag, 'egg', 1);
  if (removed.ok) state.bag = removed.bag;
  save();
  // ORACLE NET intro (Dec 6, 2026): plays on the first hatch, if the video
  // file is on the server — skipped silently until it is uploaded.
  maybePlayIntro(isFirstHatch);
}

function introFor(oracle) {
  const attitude = getAttitude(oracle.attitude);
  const species = getSpecies(oracle.speciesId);
  const talks = attitude ? attitude.talks : '';
  return `Hi! I'm ${esc(oracle.name)} — a ${esc(oracle.attitude)} ${esc(species ? species.name : oracle.speciesId)}. ${esc(talks)} ${esc(species ? species.flavor : '')}`;
}

const TOUR_STOPS = [
  { route: 'hatchery', title: 'Hatchery', desc: 'This is the Hatchery — it is for hatching your eggs and meeting your first Oracle.' },
  { route: 'oracles', title: 'My Oracles', desc: 'Your party of three, pinned at the top, with your collection box below — tap an Oracle to inspect it.' },
  { route: 'bag', title: 'Bag', desc: 'Your inventory — pots, eggs, and the mystery Common Candy, in 20 slots.' },
  { route: 'pvp', title: 'PvP', desc: 'Battles — challenge a friend, quick match, or practice against the bot.' },
  { route: 'dex', title: 'Dex', desc: 'The Digital Grimoire — the Oracle wiki of everything you have seen.' },
  { route: 'ranch', title: 'Ranch', desc: 'The Oracle Ranch — drop an Oracle off to play, socialize, and learn from other Oracles.' },
  { route: 'mall', title: 'Mall', desc: 'The Cosmetics Mall — capes, hats, and frames for Lucre, all cosmetic, all fair. A dressed-up Oracle fights exactly like a plain one.' },
  { route: 'trade', title: 'Trade & Sell', desc: 'Pass a captured spirit to another user — trade it, or sell it for Lucre (no fee) or real money (PayPal / Cash App, 6% platform fee).' },
  { route: 'options', title: 'Options', desc: 'Music, sound effects, animations, notifications, and the companion sprite — tune it all here.' },
];

// ---------------------------------------------------------------- rendering
const sectionEl = () => $('#oracleSection');
const noticeEl = () => $('#oracleNotice');
const companionEl = () => $('#oracleCompanion');

// Species art: a real pixel-art sprite per species when one exists. The
// letter glyph is the fallback until a species has its own sprite —
// no Oracle should ever be just a floating letter.
const SPECIES_SPRITES = {
  boulderbit: 'images/oracle-boulderbit.webp',
  bloopfin: 'images/oracle-bloopfin.webp',
  sparkit: 'images/oracle-sparkit.webp',
  lunamoth: 'images/oracle-lunamoth.webp',
  cindercub: 'images/oracle-cindercub.webp',
  lumenpup: 'images/oracle-lumenpup.webp',
  dawnlet: 'images/oracle-dawnlet.webp',
  wisplet: 'images/oracle-wisplet.webp',
  ironkit: 'images/oracle-ironkit.webp',
  murmlet: 'images/oracle-murmlet-nox.webp',
};

// SNES-style movement (Dec 6, 2026): each species gets ONE repeatable move
// pattern, picked deterministically from its id — hop in place, hop
// side-to-side, or a little bounce-spin. Glyph fallbacks keep the gentle bob.
const SPRITE_MOVES = ['hop', 'side', 'spin'];
function spriteMoveFor(speciesId) {
  let h = 0;
  for (const c of String(speciesId)) h = (h * 17 + c.charCodeAt(0)) % 997;
  return SPRITE_MOVES[h % SPRITE_MOVES.length];
}

function spriteHtml(oracle, size = 'md') {
  const species = oracle ? getSpecies(oracle.speciesId) : null;
  const shiny = oracle && oracle.isShiny;
  const pres = shinyPresentation(state.options);
  const reduced = animationsReduced();
  const letter = oracle ? esc((oracle.nickname || oracle.name || '?')[0]) : '🥚';
  const img = species && SPECIES_SPRITES[species.id];
  const move = img && !reduced ? spriteMoveFor(species.id) : null;
  const glyphHtml = img
    ? `<img class="oracle-sprite__img" src="${img}" alt="${esc(oracle.name)}" />`
    : `<span class="oracle-sprite__glyph" aria-hidden="true">${letter}</span>`;
  return `<div class="oracle-sprite oracle-sprite--${size} ${reduced ? 'oracle-sprite--still' : move ? 'oracle-move--' + move : 'oracle-idle'}" data-sprite="${oracle ? esc(oracle.speciesId) : 'egg'}" title="${oracle ? esc(oracle.name) : 'Oracle egg'}">
    ${glyphHtml}
    ${shiny ? `<span class="oracle-sprite__shiny ${pres.sparkles && !reduced ? 'oracle-sparkle' : 'oracle-sparkle--still'}" title="Shiny Oracle">★ SHINY</span>` : ''}
    ${oracle ? `<span class="oracle-sprite__type">${esc(oracle.type)}</span>` : ''}
  </div>`;
}

// Equipped cosmetics show on the Oracle's card, inspect view, and battle
// sprite area as text badges (placeholder sprite — no invented art).
// Cosmetics are visual only: a dressed-up Oracle fights exactly like a plain one.
function cosmeticBadgesHtml(oracle) {
  const eq = equippedFor(state.mall, oracle.id);
  const badges = [];
  if (eq.outfit) badges.push(`👗 ${eq.outfit.name}`);
  if (eq.accessory) badges.push(`🎀 ${eq.accessory.name}`);
  if (eq.treat) badges.push(`🍬 ${eq.treat.name}`);
  if (eq.frame) badges.push(`🖼 ${eq.frame.name}`);
  if (eq.background) badges.push(`🌄 ${eq.background.name}`);
  if (!badges.length) return '';
  return `<p class="cosmetic-badges" title="Cosmetics are visual only — a dressed-up Oracle fights exactly like a plain one.">${badges.map((b) => `<span class="pill">${esc(b)}</span>`).join(' ')}</p>`;
}

function renderCompanion() {
  const el = companionEl();
  if (!el) return;
  if (!shouldShowCompanion(state.options)) {
    el.innerHTML = `<div class="companion-card"><p class="companion-note">Companion sprite is hidden — turn “Show companion sprite” back on in <a href="#/options">Options</a>.</p></div>`;
    return;
  }
  const partner = partnerOracle();
  const egg = firstEgg();
  if (partner) {
    el.innerHTML = `<div class="companion-card">
      <div class="companion-head">Your companion</div>
      ${spriteHtml(partner, 'sm')}
      <p><strong>${esc(partner.nickname || partner.name)}</strong> · Lv ${partner.level} ${esc(partner.type)}</p>
      <p class="companion-note">${esc(getAttitude(partner.attitude)?.talks || '')}</p>
      <p><a href="#/oracles">My Oracles →</a></p>
    </div>`;
  } else if (state.waitingOracle) {
    el.innerHTML = `<div class="companion-card">
      <div class="companion-head">Your companion</div>
      ${spriteHtml(state.waitingOracle, 'sm')}
      <p><strong>${esc(state.waitingOracle.name)}</strong> is waiting in the Sanctuary.</p>
      <p class="companion-note">It asked to join you once — you can welcome it any time from the Hatchery.</p>
      <p><a href="#/hatchery">Hatchery →</a> · <a href="#/oracles">My Oracles →</a></p>
    </div>`;
  } else if (egg) {
    const p = hatchProgress(egg.actionsDone || 0);
    el.innerHTML = `<div class="companion-card">
      <div class="companion-head">Your companion</div>
      <div class="oracle-sprite oracle-sprite--sm ${animationsReduced() ? 'oracle-sprite--still' : 'oracle-idle'}" title="Oracle egg"><span class="oracle-sprite__glyph" aria-hidden="true">🥚</span></div>
      <p><strong>Your egg</strong> is still in its nest.</p>
      <p class="companion-note">${p.actionsDone}/${p.needed} actions — ${p.ready ? 'ready to hatch!' : 'keep using the site and it will hatch.'}</p>
      <p><a href="#/hatchery">Hatchery →</a></p>
    </div>`;
  } else {
    el.innerHTML = `<div class="companion-card"><div class="companion-head">Your companion</div>
      <p>No Oracle yet — your first egg is waiting in the <a href="#/hatchery">Hatchery</a>.</p>
      <p><a href="#/oracles">My Oracles →</a></p></div>`;
  }
}

function renderNotice() {
  const el = noticeEl();
  if (!el) return;
  if (state.pendingHatch && currentRoute !== 'hatchery') {
    el.innerHTML = `<p>🥚 Your egg hatched! A baby Oracle is waiting to meet you — <a href="#/hatchery">go to the Hatchery</a>.</p>`;
    el.hidden = false;
  } else { el.innerHTML = ''; el.hidden = true; }
}

function renderWren() {
  const el = $('#wrenLine');
  if (!el) return;
  // A brand-new keeper visit gets Wren's first-visit greeting, not "welcome back".
  if (wrenLineIndex === 0 && state.oracles.length === 0 && !state.pendingHatch && !state.waitingOracle) {
    el.textContent = wrenLine('firstVisit', 0);
    return;
  }
  const lines = [...WREN_LINES.greetings, ...WREN_LINES.tips];
  el.textContent = lines[wrenLineIndex % lines.length];
}

// The tour card HTML (Dec 6, 2026: the card rides inside the area overlay
// too, so the tour still shows while an area is open — the main-page panel
// is cleared while the overlay is up, so the buttons never duplicate).
function tourCardHtml() {
  if (!state.tutorialActive) return '';
  const step = state.tutorialStep || 0;
  const stop = TOUR_STOPS[Math.min(step, TOUR_STOPS.length - 1)];
  const partner = partnerOracle();
  const last = step >= TOUR_STOPS.length - 1;
  return `
    <div class="tour-card">
      <div class="kicker">Tutorial tour · stop ${step + 1} of ${TOUR_STOPS.length}</div>
      <h3>${esc(stop.title)}</h3>
      <p>${esc(stop.desc)}</p>
      ${partner && step === 0 ? `<p class="tour-self">${introFor(partner)}</p>
      <p>What I'm good at: ${esc((getSpecies(partner.speciesId)?.skills || []).filter((s) => s.rating === 'Expert').map((s) => s.name).join(', ') || 'still finding out')} — and I'm still learning the rest.</p>` : ''}
      ${last ? `<p><em>“not to worry I can fight my way and learn from other Oracles for new skill sets at the Ranch while socializing with other users oracles!”</em></p>` : ''}
      <p>
        <button class="btn" data-tour-next type="button">${last ? 'Finish the tour' : 'Next: ' + esc(TOUR_STOPS[step + 1].title)}</button>
        <button class="btn ghost" data-tour-skip type="button">Skip tour</button>
      </p>
    </div>`;
}

function renderTour() {
  const el = $('#tourPanel');
  if (!el) return;
  // While an area overlay is open the tour card lives inside the overlay
  // (renderRouteContent prepends it) — the main-page panel stays empty.
  if (overlayOpen) { el.innerHTML = ''; el.hidden = true; }
  else {
    const html = tourCardHtml();
    el.innerHTML = html;
    el.hidden = !html;
  }
  if (state.tutorialActive) {
    const step = state.tutorialStep || 0;
    const stop = TOUR_STOPS[Math.min(step, TOUR_STOPS.length - 1)];
    document.querySelectorAll('.wood-sign').forEach((b) => {
      b.classList.toggle('tour-highlight', b.dataset.route === stop.route);
    });
  } else {
    document.querySelectorAll('.wood-sign').forEach((b) => b.classList.remove('tour-highlight'));
  }
}

// Sanctuary home (Dec 6, 2026): the main page behind the overlays — the
// greeting Wren tends, with a quick status line. Menu buttons navigate into
// areas from here; "Leave" brings the user back.
function renderSanctuaryHome() {
  const egg = firstEgg();
  const p = egg ? hatchProgress(egg.actionsDone || 0) : null;
  return `
  <div class="neon-card sanctuary-home">
    <h2>Welcome to the Sanctuary</h2>
    <p>Wren keeps the captured spirits here — Oracles of the digital realm, caught by the firewall. Pick a sign above to walk into an area.</p>
    <p><strong>${state.oracles.length}</strong> Oracle${state.oracles.length === 1 ? '' : 's'} in your collection · <strong>${state.party.length}/${MAX_PARTY}</strong> in your party · <strong>${state.lucre}</strong> Lucre · <strong>${state.ranch.dropoffs.length}</strong> at the Ranch</p>
    ${egg ? `<p>🥚 Your egg is in its nest — ${p.actionsDone}/${p.needed} actions${p.ready ? ' — ready to hatch!' : ''}. <a href="#/hatchery">Visit the Hatchery →</a></p>` : ''}
    ${state.pendingHatch ? `<p>🥚 Your egg hatched! <a href="#/hatchery">Go meet your baby Oracle →</a></p>` : ''}
    <p class="muted">Areas: Hatchery · My Oracles · Bag · PvP · Dex · Ranch · Mall · Trade &amp; Sell · Options. Each one opens as its own place — hit “← Leave” to come back here.</p>
  </div>`;
}

// --- Hatchery
function renderHatchery() {
  const egg = firstEgg();
  // Pending hatch: notification + intro + join dialogue.
  if (state.pendingHatch) {
    const { oracle, hatched } = state.pendingHatch;
    const reduced = animationsReduced();
    const pres = shinyPresentation(state.options);
    return `
    <h2>Hatchery</h2>
    <div class="hatch-notice" role="status">
      <div class="hatch-egg-pic" aria-hidden="true">🥚</div>
      <p><strong>Congratulations! You are now a parent of a beautiful baby oracle!! Treat it right and teach it all you can!</strong></p>
      ${hatched.isShiny ? `<p>${pres.sparkles && !reduced ? '✨ Sparkles burst off it as it hatches — a shiny!' : '★ A shiny! (still ★ badge — sparkles are off under your options.)'}</p>` : ''}
    </div>
    <div class="neon-card hatch-card ${reduced ? 'hatch-card--still' : 'hatch-card--anim'}">
      ${spriteHtml(oracle, 'lg')}
      <p class="hatch-intro">${introFor(oracle)}</p>
      <p class="muted">A ${esc(hatched.palette)} ${esc(oracle.name)} · ${esc(oracle.type)} type · attitude ${esc(oracle.attitude)}${hatched.isShiny ? ' · ★ SHINY (1 in 1024!)' : ''}</p>
      <p>It looks up at you and asks to join you:</p>
      <p>
        <button class="btn" data-join="yes" type="button">Yes I'd love a pal who can help me on my digital adventure!</button>
      </p>
      <p>
        <button class="btn ghost" data-join="no" type="button">No, I don't trust AI. Even if it only learns from what I do &amp; train it for</button>
      </p>
      <p class="muted">Oracles are companions, not AI — the profile helper stays off unless you turn it on yourself.</p>
    </div>`;
  }
  // Waiting Oracle (opted out earlier) — the choice is revisitable.
  const waiting = state.waitingOracle ? `
    <div class="neon-card">
      <h3>A baby Oracle is waiting in the Sanctuary</h3>
      ${spriteHtml(state.waitingOracle, 'md')}
      <p>${introFor(state.waitingOracle)}</p>
      <p class="muted">You said no last time — it waited, it was never deleted. A new egg from the market asks the question again, or you can welcome this one now.</p>
      <p><button class="btn" data-welcome-waiting type="button">Welcome it as my partner</button></p>
    </div>` : '';
  // Nests.
  const nests = [];
  for (let i = 0; i < MAX_EGG_SLOTS; i++) {
    const nestEgg = state.eggs[i];
    if (!nestEgg) { nests.push(`<div class="nest nest--empty"><div class="nest-hay" aria-hidden="true">🌾</div><p>Empty nest</p><p class="muted">Extra eggs come from the market.</p></div>`); continue; }
    const p = hatchProgress(nestEgg.actionsDone || 0);
    const speed = rockingSpeed(nestEgg.actionsDone || 0);
    const reduced = animationsReduced();
    const almost = p.actionsDone >= 7 && !p.ready;
    nests.push(`<div class="nest">
      <div class="nest-hay" aria-hidden="true">🌾</div>
      <div class="nest-egg ${reduced ? 'nest-egg--still' : 'nest-egg--rock'}" style="${reduced ? '' : `--rock-duration:${(1 / speed).toFixed(2)}s`}" role="img" aria-label="Oracle egg, ${p.actionsDone} of ${p.needed} actions">🥚</div>
      <p><strong>${esc(nestEgg.color)} ${esc(nestEgg.shape)} egg</strong></p>
      <p class="muted">${esc(nestEgg.size)} · ${esc(nestEgg.look)} · ${esc(nestEgg.shellFeature)}</p>
      <p class="egg-progress"><strong>${p.actionsDone}/${p.needed} actions${almost ? ' — almost there!' : ''}${p.ready ? ' — ready!' : ''}</strong></p>
      <p>
        <button class="btn ghost" data-care-egg="rock" type="button">Rock the egg gently</button>
        <button class="btn ghost" data-care-egg="sing" type="button">Sing to the egg</button>
        <button class="btn ghost" data-care-egg="warm" type="button">Warm the nest</button>
      </p>
      ${eggCareNote ? `<p class="care-note">${esc(eggCareNote)}</p>` : ''}
      <p class="muted">Rocking speed: ${speed.toFixed(1)} rocks a second — the closer to hatching, the faster it rocks.</p>
    </div>`);
  }
  return `
    <h2>Hatchery</h2>
    <p>${esc(wrenLine('hatchery', 0))} ${esc(wrenLine('hatchery', 2))}</p>
    ${waiting}
    <div class="nests">${nests.join('')}</div>
    <p class="muted">Your egg hatches after any ${ACTIONS_TO_HATCH} actions on the site — posting, shopping, listening to music, browsing. It all counts, and every visit here counts too.</p>
    ${state.optedOut ? '<p class="note">You opted out of the Oracle companion. A new egg bought on the market asks the question again.</p>' : ''}`;
}

// --- My Oracles
function oracleCard(o) {
  const inParty = state.party.includes(o.id);
  const isPartner = state.partnerId === o.id;
  const species = getSpecies(o.speciesId);
  return `<article class="neon-card oracle-card" data-oracle-id="${esc(o.id)}">
    ${spriteHtml(o, 'md')}
    <h3>${esc(o.nickname || o.name)} ${o.isShiny ? '<span title="Shiny">★</span>' : ''}</h3>
    <p>${esc(o.type)} · Lv ${o.level} · ${esc(o.attitude)}</p>
    ${cosmeticBadgesHtml(o)}
    <p class="muted">${esc(species ? species.flavor : '')}</p>
    <p>
      ${isPartner ? '<span class="pill"><b>Partner</b></span>' : `<button class="btn ghost" data-set-partner="${esc(o.id)}" type="button">Set as partner</button>`}
      ${inParty ? `<button class="btn ghost" data-party-remove="${esc(o.id)}" type="button">Remove from party</button>` : `<button class="btn ghost" data-party-add="${esc(o.id)}" type="button">Add to party</button>`}
      <button class="btn" data-inspect="${esc(o.id)}" type="button">Inspect</button>
    </p>
  </article>`;
}

function renderMyOracles() {
  const party = state.party.map((id) => state.oracles.find((o) => o.id === id)).filter(Boolean);
  const box = state.oracles.filter((o) => !state.party.includes(o.id));
  let inspectHtml = '';
  if (inspectId) {
    const o = state.oracles.find((x) => x.id === inspectId);
    if (o) inspectHtml = renderInspect(o);
  }
  return `
    <h2>My Oracles</h2>
    <p class="muted">Your party of up to ${MAX_PARTY}, pinned at the top — your collection box is below. Tap an Oracle to inspect it.</p>
    <h3>Party (${party.length}/${MAX_PARTY})</h3>
    <div class="oracle-grid">${party.length ? party.map(oracleCard).join('') : '<p class="muted">No Oracles in your party yet — hatch your egg in the Hatchery first.</p>'}</div>
    <h3>Collection box (${box.length})</h3>
    <div class="oracle-grid">${box.length ? box.map(oracleCard).join('') : '<p class="muted">Nothing in the box yet.</p>'}</div>
    ${inspectHtml}`;
}

function renderInspect(o) {
  const species = getSpecies(o.speciesId);
  const attitude = getAttitude(o.attitude);
  const tiltPct = attitude ? Math.round(attitude.chrTilt * 100) : 0;
  const tiltText = tiltPct > 0 ? `+${tiltPct}% CHR` : tiltPct < 0 ? `${tiltPct}% CHR` : '±0% CHR';
  const expNow = o.exp - expForLevel(o.level);
  const expNext = o.level >= LEVEL_CAP ? 0 : expForLevel(o.level + 1) - expForLevel(o.level);
  const expPct = o.level >= LEVEL_CAP ? 100 : Math.max(0, Math.min(100, Math.round((expNow / expNext) * 100)));
  const moves = availableMoves(o);
  const known = knownMovesForLevel(o.speciesId, o.level);
  const later = known.filter((m) => !o.equippedMoves.includes(m.id));
  const allSpeciesMoves = getMovesForSpecies(o.speciesId);
  const locked = allSpeciesMoves.filter((m) => m.levelLearned > o.level);
  const reduced = animationsReduced();
  return `
  <div class="neon-card inspect-card" id="oracleInspect">
    <h3>Inspect — ${esc(o.nickname || o.name)} ${o.isShiny ? '★ SHINY' : ''}</h3>
    <div class="inspect-top">
      <div class="move-cycle ${reduced ? 'move-cycle--still' : ''}" data-move-cycle="${esc(o.id)}" aria-live="polite">
        ${spriteHtml(o, 'lg')}
        <p class="move-cycle__now" data-move-cycle-now>Showing off: ${moves.length ? `${esc(moves[0].name)} (${esc(moves[0].type)} · ${esc(moves[0].animation)})` : 'no moves equipped — Nudge is the fallback'}</p>
        ${reduced ? '<p class="muted">Move-cycle animation is off — animations are set to REDUCED in Options.</p>' : '<p class="muted">Move cycle: each equipped move plays its type attack animation in turn, about 2 seconds per move.</p>'}
      </div>
      <div class="inspect-stats">
        <p><strong>${esc(o.type)}</strong> · Level ${o.level} ${o.level >= LEVEL_CAP ? '(max)' : ''}</p>
        <p class="muted">Born under ${esc(o.type)} — its perfect opposite is <strong>${esc(perfectOppositeOf(o.type) || '—')}</strong>: this Oracle's ${esc(o.type)} moves crit hardest against ${esc(perfectOppositeOf(o.type) || '—')} Oracles — a perfect pairing means a 15% crit chance and ×2.0 crit damage. The battle page shows the same for both sides — the crit is a mechanic to play around, not a gotcha.</p>
        ${cosmeticBadgesHtml(o)}
        <div class="exp-bar" role="img" aria-label="Experience ${expPct} percent to next level"><div class="exp-bar__fill" style="width:${expPct}%"></div></div>
        <p class="muted">EXP ${o.exp} · ${o.level >= LEVEL_CAP ? 'Level cap reached.' : `${expNow}/${expNext} to level ${o.level + 1}.`}</p>
        <p>HP ${o.hp}/${o.maxHp} · SP ${o.sp}/${o.maxSp}</p>
        <table class="stat-table"><tbody>
          ${STAT_LABELS.map(([key, label]) => `<tr><th>${label}</th><td>${o.stats[key]}</td></tr>`).join('')}
        </tbody></table>
        <p>Attitude: <strong>${esc(o.attitude)}</strong> (${tiltText}) — ${esc(attitude ? attitude.talks : '')}</p>
        <p>Interests: ${esc((species?.interests || []).join(', ') || '—')}</p>
        <p>Skills: ${(species?.skills || []).map((s) => `${esc(s.name)} (${esc(s.rating)})`).join(', ') || '—'}${o.learnedSkills?.length ? ` · Learned: ${esc(o.learnedSkills.join(', '))}` : ''}</p>
        <p>Happiness: ${o.happiness || 0} — a happy Oracle earns +10% EXP.</p>
        <p>
          <button class="btn ghost" data-care="feed" data-oracle="${esc(o.id)}" type="button">Feed</button>
          <button class="btn ghost" data-care="play" data-oracle="${esc(o.id)}" type="button">Play</button>
          <button class="btn ghost" data-care="rest" data-oracle="${esc(o.id)}" type="button">Rest</button>
        </p>
        <p>${careMessage ? `<span class="care-note">${esc(careMessage)}</span><br>` : ''}Feed, Play, and Rest each have a 3-hour cooldown per Oracle — the server enforces the same 3 hours, so the timer is real, not just this page. Each care is +${CARE_HAPPINESS_GAIN} Happiness.</p>
      </div>
    </div>
    <h4>Moveset (${o.equippedMoves.length} equipped)</h4>
    ${moves.length ? `<ul class="move-list">${moves.map((m) => `<li><strong>${esc(m.name)}</strong> · ${esc(m.type)} · ${esc(m.category)} · Power ${m.power} · ${m.accuracy}% · ${m.spCost} SP · ${esc(m.animation)} <button class="btn ghost" data-delete-move="${esc(m.id)}" data-oracle="${esc(o.id)}" type="button">Delete move</button></li>`).join('')}</ul>` : `<p>No moves equipped. The free fallback is <strong>${esc(NUDGE.name)}</strong> (${esc(NUDGE.type)}, ${NUDGE.power} power, ${NUDGE.accuracy}% accuracy, ${NUDGE.spCost} SP).</p>`}
    <h4>Remember / learn moves — later</h4>
    <p class="muted">Remembering deleted moves and learning new moves arrive in a later phase. These slots are shown now so you can see what is coming:</p>
    <ul class="move-list move-list--later">
      ${later.map((m) => `<li><button disabled type="button">${esc(m.name)}</button> <span class="muted">Known, not equipped — remember/learn is “later”.</span></li>`).join('') || '<li class="muted">No known-but-unequipped moves yet.</li>'}
      ${locked.map((m) => `<li><button disabled type="button">${esc(m.name)}</button> <span class="muted">Unlocks at level ${m.levelLearned}.</span></li>`).join('')}
    </ul>
    <p><button class="btn ghost" data-inspect-close type="button">Close inspect</button></p>
  </div>`;
}

// --- Bag
function renderBag() {
  const used = slotsUsed(state.bag);
  const candy = state.bag.items.find((i) => i.id === 'common-candy');
  const rows = state.bag.items.map((item) => {
    const def = ITEM_DEFS[item.id] || { name: item.id, description: '' };
    const usable = item.id === 'health-pot' || item.id === 'sp-pot';
    return `<li><strong>${esc(def.name)}</strong> × ${item.qty} <span class="muted">— ${esc(def.description)}</span>
      ${usable ? `<button class="btn ghost" data-use-item="${esc(item.id)}" type="button">Use</button>` : ''}
      ${item.id === 'egg' ? '<span class="muted">Eggs hatch on their own after 10 site actions — they are not used from the Bag.</span>' : ''}</li>`;
  }).join('');
  return `
    <h2>Bag</h2>
    <p><strong>${used}/${BAG_MAX_SLOTS} slots used.</strong></p>
    <ul class="move-list">${rows || '<li class="muted">Your Bag is empty.</li>'}</ul>
    <h3>Common Candy</h3>
    ${candy ? `<p><strong>Common Candy</strong> × ${candy.qty} — <em>“${esc(ITEM_DEFS['common-candy'].description)}”</em></p>`
      : `<p class="muted">Common Candy slot — empty until earned. Win 10 PvP battles and one appears here. <em>“${esc(ITEM_DEFS['common-candy'].description)}”</em></p>`}
    <p class="muted">A new user starts with an egg, 4 health pots, and 4 SP pots. Note: the design doc says a new user “starts at 1/20 — the one slot is the egg”, while the starting loadout is egg + 4 health pots + 4 SP pots — one slot per item stack, so that loadout shows as 3/20 here. That discrepancy is logged in the build log for Chris to confirm.</p>`;
}

// --- Options
const OPTION_ROWS = [
  { key: 'music', label: 'Music while playing', explain: 'The Sanctuary / battle music. OFF = silent everywhere — no music starts.' },
  { key: 'sfx', label: 'Sound effects', explain: 'Battle sounds, hatch chimes, button clicks, notification pings. OFF = silent.' },
  { key: 'animations', label: 'Game animations', explain: 'FULL = idle loops, attack animations, screen shake, the Mall walk-in, the hatching animation. REDUCED = the slow-PC mode: static sprites, no screen shake, shorter transitions, the Mall walk-in replaced by the frozen-frame menu, the hatching animation replaced by a still frame.' },
  { key: 'battleNotifications', label: 'Battle notifications', explain: '“Your opponent moved” / “Your turn” pings for async battles.' },
  { key: 'eggTradeNotifications', label: 'Egg + trade notifications', explain: 'Egg-ready, hatch, trade-offer, and Mall-drop alerts.' },
  { key: 'showCompanion', label: 'Show companion sprite', explain: 'Whether the Oracle companion sprite follows you on the edit page and other pages. OFF hides the sprite; the helper button stays available in the menu.' },
  { key: 'reduceFlashing', label: 'Reduce flashing', explain: 'When ON: no rapid flashes, no sparkle bursts (shiny sparkles become a still ★ badge), no strobe-like effects. A safety setting, always available.' },
];

function renderOptions() {
  const rows = OPTION_ROWS.map((row) => {
    if (row.key === 'animations') {
      const mode = describeAnimationMode(state.options);
      return `<div class="toggle-row">
        <div><strong>${esc(row.label)}</strong><p class="muted">${esc(row.explain)}</p>
        <ul class="muted">${mode.changes.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></div>
        <div class="toggle-choices" role="group" aria-label="Game animations">
          <button class="btn ${state.options.animations === 'FULL' ? '' : 'ghost'}" data-option-animations="FULL" type="button">FULL</button>
          <button class="btn ${state.options.animations === 'REDUCED' ? '' : 'ghost'}" data-option-animations="REDUCED" type="button">REDUCED</button>
        </div>
      </div>`;
    }
    const on = !!state.options[row.key];
    return `<div class="toggle-row">
      <div><strong>${esc(row.label)}</strong><p class="muted">${esc(row.explain)}</p></div>
      <button class="toggle-switch" data-option-toggle="${esc(row.key)}" type="button" role="switch" aria-checked="${on}" aria-label="${esc(row.label)}">${on ? 'ON' : 'OFF'}</button>
    </div>`;
  }).join('');
  return `
    <h2>Options</h2>
    <p class="muted">Settings save per user and apply immediately — no restart, no reload.</p>
    ${rows}
    <div class="neon-card">
      <h3>Oracle helper — opt-in, off by default</h3>
      <p>The Oracle helper arranges your profile for you — but only if you turn it on. It is <strong>${state.helperOptIn ? 'ON' : 'OFF'}</strong> right now, and nothing about it runs while it is off.</p>
      <p><button class="btn ghost" data-helper-toggle type="button">${state.helperOptIn ? 'Turn the helper off' : 'Turn the helper on'}</button>
      <button class="btn" data-helper-ask type="button">Ask my Oracle to arrange my profile</button></p>
      <p id="helperNote" class="muted">${state.helperOptIn ? 'Helper is on, but the helper itself is not built in this phase — it will arrange your profile when it lands in a later phase. No AI runs yet.' : 'The helper is off by default. Turn it on and your Oracle will arrange your profile for you when the helper lands — it only ever learns from what you do and what you train it for.'}</p>
    </div>`;
}

// ================================================================ Phase 2
// PvP battles, Ranch, Dex. Presentation only — every rule comes from the
// pure modules (engine.js createBattle/takeTurn, ranch.js, dex.js).
// Battles are client-side in this phase; server-authoritative moves land
// with the API work running in parallel (functions/api/oracles.js).

// --- Battle helpers ---
function battleOracleById(battle, oracleId) {
  for (const side of battle.sides) {
    const found = side.party.find((o) => o.id === oracleId);
    if (found) return found;
  }
  return null;
}
function oracleDisplayName(o) {
  return o ? (o.nickname || o.name) : '???';
}
function hpPct(o) { return Math.max(0, Math.round((o.hp / Math.max(1, o.maxHp)) * 100)); }

function logLineText(ev) {
  const who = (side, id) => {
    const o = activeBattle ? battleOracleById(activeBattle, id) : null;
    const label = side === 0 ? 'You' : (battleMeta?.foeName || 'Foe');
    return o ? `${label}'s ${oracleDisplayName(o)}` : label;
  };
  switch (ev.type) {
    case 'battle-start': return `The battle begins — ${ev.format} format.`;
    case 'send-out': return `${who(ev.side, ev.oracleId)} is sent out!`;
    case 'damage': {
      const move = getMoveById(ev.moveId);
      const target = activeBattle ? battleOracleById(activeBattle, ev.targetId) : null;
      let s = `${who(ev.side, ev.oracleId)} used ${move ? move.name : ev.moveId} — ${ev.damage} damage to ${target ? oracleDisplayName(target) : 'the foe'}!`;
      if (ev.typeMult === 1.5) s += " It's super effective!";
      if (ev.typeMult === 0.5) s += " It's not very effective…";
      if (ev.crit && ev.perfectPairing) s += ' ✨ PERFECT CRIT! (perfect pairing — the move hit its perfect opposite)';
      else if (ev.crit) s += ' A critical hit!';
      if (ev.withstood) s += ' (The defender withstood the crit.)';
      return s;
    }
    case 'miss': { const move = getMoveById(ev.moveId); return `${who(ev.side, ev.oracleId)} used ${move ? move.name : ev.moveId} — but it missed!`; }
    case 'heal': { const move = getMoveById(ev.moveId); return `${who(ev.side, ev.oracleId)} used ${move ? move.name : ev.moveId} and recovered ${ev.healed} HP.`; }
    case 'stat-stage': { const move = getMoveById(ev.moveId); return `${who(ev.side, ev.oracleId)} used ${move ? move.name : ev.moveId} — ${ev.stat} ${ev.stage > 0 ? 'rose' : 'fell'} (stage ${ev.stage}).`; }
    case 'status': { const move = getMoveById(ev.moveId); return `${who(ev.side, ev.oracleId)} used ${move ? move.name : ev.moveId} (${ev.effect}).`; }
    case 'flinch': return `${who(ev.side, ev.targetId)} flinched!`;
    case 'flinched': return `${who(ev.side, ev.oracleId)} flinched and couldn't move!`;
    case 'faint': return `${who(ev.side, ev.oracleId)} fainted!`;
    case 'nudge': return `${who(ev.side, ev.oracleId)} is out of SP and uses Nudge, the free fallback move.`;
    case 'sp-blocked': return `${who(ev.side, ev.oracleId)} tried a move it can't afford — it does nothing this turn.`;
    case 'pass': return `${who(ev.side, ev.oracleId)} waits.`;
    case 'invalid-move': return `${who(ev.side, ev.oracleId)} tried an unknown move — nothing happens.`;
    case 'powerful-recall': {
      const o = activeBattle ? battleOracleById(activeBattle, ev.oracleId) : null;
      const reason = ev.reason === 'move-limit'
        ? `used up its moves (${o?.move_limit ?? '?'} max)`
        : `timed out (${o?.timeout_turns ?? '?'} turn${(o?.timeout_turns ?? 2) > 1 ? 's' : ''} with no move)`;
      return `⚡ ${who(ev.side, ev.oracleId)} — a powerful Oracle — ${reason} and returns to the party for good. It cannot come back out in this battle.`;
    }
    case 'move-unlocked': { const move = getMoveById(ev.moveId); return `${who(0, ev.oracleId)} learned ${move ? move.name : ev.moveId}!`; }
    case 'level-up': return `${who(0, ev.oracleId)} leveled up to level ${ev.level}!`;
    case 'exp': return `${who(ev.side, ev.oracleId)} gained ${ev.amount} EXP${ev.levelsGained ? ` and leveled up ${ev.levelsGained} time${ev.levelsGained > 1 ? 's' : ''}` : ''}.`;
    case 'battle-end': return ev.winner === null ? 'The battle ended in a draw.' : ev.winner === 0 ? 'You won the battle!' : `${battleMeta?.foeName || 'The foe'} won the battle.`;
    default: return ev.type;
  }
}

// The practice bot picks a move for each of its active Oracles.
// Easy/normal: random affordable move. Hard: the strongest affordable move.
function botChooseMoves(battle, difficulty) {
  const side = battle.sides[1];
  return side.active.map((partyIdx, slot) => {
    const oracle = side.party[partyIdx];
    const affordable = affordableMoves(oracle, { powerfulActive: true });
    if (affordable.length === 0) return { slot, moveId: NUDGE.id };
    let move;
    if (difficulty === 'hard') {
      move = [...affordable].sort((a, b) => b.power - a.power)[0];
    } else {
      move = affordable[Math.floor(Math.random() * affordable.length)];
    }
    return { slot, moveId: move.id };
  });
}

function startBattle(myPicks, foeParty, meta) {
  const myParty = myPicks.map((id) => state.oracles.find((o) => o.id === id)).filter(Boolean);
  if (myParty.length === 0) return false;
  // 2v2: the two picks lead, and the third party member (if any) waits on the
  // bench — KO sends the next Oracle in (doc §7/§10). 1v1 ends on the KO.
  if (meta.format === '2v2') {
    const bench = state.party.filter((id) => !myPicks.includes(id))
      .map((id) => state.oracles.find((o) => o.id === id)).filter(Boolean);
    myParty.push(...bench.slice(0, 1));
  }
  const expMultiplier = meta.kind === 'bot' ? 0.5 : 1; // doc §5: bot pays half EXP
  try {
    activeBattle = createBattle(myParty, foeParty, meta.format, { expMultiplier });
  } catch (err) {
    battleResult = { error: String(err.message || err) };
    return false;
  }
  battleMeta = meta;
  battleChoices = {};
  battleResult = null;
  return true;
}

function botPartyFor(leadLevel, format) {
  const count = format === '2v2' ? 3 : 1;
  const pool = [...BOT_ROSTER];
  const chosen = [];
  while (chosen.length < count && pool.length > 0) {
    const i = Math.floor(Math.random() * pool.length);
    chosen.push(pool.splice(i, 1)[0]);
  }
  const offset = BOT_DIFFICULTIES[pvpUi.difficulty]?.levelOffset || 0;
  const level = Math.max(1, Math.min(LEVEL_CAP, leadLevel + offset));
  return chosen.map((speciesId, i) => createOracleInstance(speciesId, {
    id: `bot-${speciesId}-${i}-${Math.floor(Math.random() * 1e6).toString(36)}`,
    level, attitude: 'Brave',
  }));
}

// Copy the battle's Oracle snapshots back onto the real owned Oracles when a
// battle ends (EXP, levels, stats, SP spent). HP is restored to full after
// the fight — an interpretation for this local phase, logged in the build log:
// the doc never says battles leave Oracles hurt between fights, and a hurt
// party would make the next bot fight unwinnable without pots.
function copyBattleBack(battle) {
  for (const oracle of battle.sides[0].party) {
    const real = state.oracles.find((o) => o.id === oracle.id);
    if (!real) continue;
    real.exp = oracle.exp;
    real.level = oracle.level;
    real.stats = { ...oracle.stats };
    real.maxHp = oracle.maxHp;
    real.maxSp = oracle.maxSp;
    real.sp = oracle.sp;
    real.knownMoves = [...oracle.knownMoves];
    real.equippedMoves = [...oracle.equippedMoves];
    real.learnedSkills = [...(oracle.learnedSkills || [])];
    real.statStages = { atk: 0, def: 0, spAtk: 0, spDef: 0, spd: 0 };
    real.flinched = false;
    real.hp = real.maxHp; // restored after the battle (see above)
  }
}

function finishBattle() {
  const battle = activeBattle;
  const meta = battleMeta;
  const winner = battle.winner; // 0 = you, 1 = foe, null = draw
  const isBot = meta.kind === 'bot';
  const expEvents = battle.log.filter((e) => e.type === 'exp' && e.side === 0);
  const expGained = expEvents.reduce((sum, e) => sum + e.amount, 0);
  const expLines = expEvents.map((e) => {
    const o = battleOracleById(battle, e.oracleId);
    return `${oracleDisplayName(o)} +${e.amount} EXP${e.levelsGained ? ` (leveled up ×${e.levelsGained})` : ''}`;
  });

  copyBattleBack(battle);

  let lucreDelta = 0;
  let streakBonus = 0;
  let streakAfter = state.winStreak;
  let candyAwarded = false;
  if (!isBot && winner !== null) {
    if (winner === 0) {
      const before = state.totalPvpWins;
      state.totalPvpWins += 1;
      state.winStreak += 1;
      streakAfter = state.winStreak;
      streakBonus = streakBonusFor(state.winStreak);
      lucreDelta = meta.wager + streakBonus;
      state.lucre = Math.max(0, state.lucre + lucreDelta);
      // Common Candy: one per 10-win milestone (doc §10/§12).
      if (Math.floor(state.totalPvpWins / 10) > Math.floor(before / 10)) {
        const added = addItem(state.bag, 'common-candy', 1);
        if (added.ok) { state.bag = added.bag; candyAwarded = true; }
      }
    } else {
      state.totalPvpLosses += 1;
      state.winStreak = 0;
      streakAfter = 0;
      lucreDelta = -meta.wager;
      state.lucre = Math.max(0, state.lucre - meta.wager);
    }
    // Dex: real battles register the species fought (bot battles never do).
    const foeSpecies = [...new Set(battle.sides[1].party.map((o) => o.speciesId))];
    for (const speciesId of foeSpecies) {
      state.dex = recordBattle(state.dex, speciesId);
      syncDex(speciesId, 'battle', winner === 0 ? 'win' : winner === 1 ? 'loss' : 'draw');
    }
  }

  battleResult = {
    winner, isBot, expGained, expLines, lucreDelta, streakBonus, streakAfter,
    candyAwarded, totalPvpWins: state.totalPvpWins, wager: meta.wager,
    foeName: meta.foeName, format: meta.format,
  };
  save();
}

function resolveRound() {
  if (!activeBattle || activeBattle.status !== 'active') return;
  const mySide = activeBattle.sides[0];
  const playerChoices = mySide.active.map((partyIdx, slot) => {
    const moveId = battleChoices[slot];
    if (!moveId) return { slot, moveId: null };
    return { slot, moveId };
  });
  const botChoices = botChooseMoves(activeBattle, battleMeta.kind === 'bot' ? battleMeta.difficulty : 'normal');
  const beforeLog = activeBattle.log.length;
  activeBattle = takeTurn(activeBattle, [playerChoices, botChoices]);
  battleChoices = {};
  if (activeBattle.status === 'finished') finishBattle();
  render();
}

// --- Ranch settle ---
// Applies the gains for the full hours since the last settle, against the
// shared daily budget (ranch.js chrGain) and the +10 per-Oracle cap. Called
// on render and every 30s while the Ranch board is open, so the budget
// visibly counts down as hours pass. Partial hours never count (doc §9).
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function resetRanchBudgetIfNewDay() {
  if (state.ranch.budgetDay !== todayStr()) {
    state.ranch.dailyBudgetUsedHours = 0;
    state.ranch.budgetDay = todayStr();
  }
}
function settleRanch(now = Date.now()) {
  resetRanchBudgetIfNewDay();
  const notes = [];
  for (const drop of state.ranch.dropoffs) {
    const oracle = state.oracles.find((o) => o.id === drop.oracleId);
    if (!oracle) continue;
    const hours = fullHours(now - (drop.lastSettledAtMs || drop.droppedAtMs));
    if (hours <= 0) continue;
    const partner = drop.partner; // snapshot stored at drop-off
    const vibe = vibeCheck(withInterests(oracle), withInterests({
      ...partner, speciesId: partner.speciesId, attitude: partner.attitude,
      type: partner.type || getSpecies(partner.speciesId)?.type, // older saves stored no type — derive it from the species
      interests: getSpecies(partner.speciesId)?.interests || [],
    }));
    const chr = chrGain(hours, {
      dailyBudgetUsed: state.ranch.dailyBudgetUsedHours,
      ranchChrGained: oracle.ranchChrGained || 0,
      tier: vibe.tier, // v8 §9: kindred +1 per 45 min, good/neutral +1 per hour, clash +1 per 2 hours
    });
    if (chr.chrGained > 0) {
      oracle.stats.chr += chr.chrGained;
      oracle.ranchChrGained = (oracle.ranchChrGained || 0) + chr.chrGained;
    }
    state.ranch.dailyBudgetUsedHours = chr.budgetUsed;
    // Familiarity toward the partner's Expert skill (first Expert listed).
    const partnerSpecies = getSpecies(partner.speciesId);
    const expertSkill = (partnerSpecies?.skills || []).find((s) => s.rating === 'Expert');
    let famNote = '';
    if (expertSkill) {
      const gain = familiarityGain(hours, oracle.stats.chr, oracle.isShiny, vibe.tier); // clash pairs learn +10% Familiarity (friction teaches, v8 §9)
      drop.familiarity = drop.familiarity || {};
      drop.familiarity[expertSkill.name] = Math.min(
        FAMILIARITY_LEARN_AT,
        (drop.familiarity[expertSkill.name] || 0) + gain,
      );
      if (drop.familiarity[expertSkill.name] >= FAMILIARITY_LEARN_AT) {
        oracle.learnedSkills = learnSkill(oracle.learnedSkills, expertSkill.name);
        const stat = SKILL_STAT[expertSkill.name];
        if (stat) oracle.stats[stat] = (oracle.stats[stat] || 0) + 1;
        drop.familiarity[expertSkill.name] = 0;
        famNote = ` learned ${expertSkill.name} from ${partner.name}!`;
      } else {
        famNote = ` +${gain} Familiarity in ${expertSkill.name} (${drop.familiarity[expertSkill.name]}/${FAMILIARITY_LEARN_AT}).`;
      }
    }
    // EXP trickle (base 2/h; Good 4/h, Kindred 6/h) + occasional skill pickup.
    const expGain = Math.floor(ranchExpPerHour(vibe.tier) * hours);
    let pickupNote = '';
    if (expGain > 0) applyExp(oracle, expGain);
    if (vibe.vibing) {
      const okaySkills = (partnerSpecies?.skills || []).filter((s) => s.rating === 'Okay').map((s) => s.name);
      for (let h = 0; h < hours; h++) {
        if (rollVibeSkillPickup(Math.random, vibe.tier)) { // ~10%/h at Good, ~20%/h at Kindred
          const candidates = okaySkills.filter((s) => !(oracle.learnedSkills || []).includes(s));
          if (candidates.length > 0) {
            const picked = candidates[Math.floor(Math.random() * candidates.length)];
            oracle.learnedSkills = learnSkill(oracle.learnedSkills, picked);
            pickupNote = ` picked up ${picked} while vibing!`;
            break;
          }
        }
      }
    }
    drop.lastSettledAtMs = (drop.lastSettledAtMs || drop.droppedAtMs) + hours * 3600000; // keep the partial-hour remainder — only full hours count
    const chrNote = chr.chrGained > 0 ? `+${chr.chrGained} CHR` : (chr.hoursCounted < hours ? 'no more CHR today (daily budget used up — Familiarity and Happiness still accrue)' : '+0 CHR (cap reached)');
    notes.push(`${oracleDisplayName(oracle)}: ${hours}h at the Ranch — ${chrNote}, +${expGain} EXP.${famNote}${pickupNote} ${TIER_SYMBOLS[vibe.tier]} ${TIER_LABELS[vibe.tier]}${vibe.lifted ? ' (lifted a tier by a shared interest or getting-along attitudes)' : ''}${vibe.vibing ? ' 💛 Vibing!' : ''}`);
  }
  if (notes.length > 0) {
    lastRanchNote = notes.join(' ');
    save();
  }
  return notes;
}

function ranchDropoffFor(oracleId) {
  return state.ranch.dropoffs.find((d) => d.oracleId === oracleId) || null;
}
function isAtRanch(oracleId) { return !!ranchDropoffFor(oracleId); }
function partyOracles() {
  return state.party.map((id) => state.oracles.find((o) => o.id === id)).filter(Boolean);
}

// --- PvP (#/pvp) ---
function renderPvp() {
  if (activeBattle || battleResult) return renderBattle();
  const party = partyOracles();
  // Picks only ever hold battle-ready Oracles (Ranch'd Oracles can't fight).
  pvpUi.picks = pvpUi.picks.filter((id) => party.some((o) => o.id === id) && !isAtRanch(id));
  const challengeMatch = (location.hash || '').match(/challenge=([\w-]+)/);
  const incoming = challengeMatch ? state.challenges.find((c) => c.id === challengeMatch[1] && c.status === 'waiting') : null;
  const waiting = state.challenges.filter((c) => c.status === 'waiting');
  const need = pvpUi.format === '1v1' ? 1 : 2;
  const canPick = party.filter((o) => !isAtRanch(o.id));
  const streakNext = streakBonusFor(Math.max(1, state.winStreak + 1));
  const candyToGo = 10 - (state.totalPvpWins % 10 || 10);
  // Keep the wager inside what the player actually holds (Dec 6, 2026):
  // if Lucre was spent elsewhere, the wager steps down to match.
  if (pvpUi.wager > state.lucre) pvpUi.wager = state.lucre;
  const wagerNote = state.lucre < pvpUi.wager && pvpUi.wager > 0
    ? `<p class="note">You hold ${state.lucre} Lucre — you must hold at least the wager to start. Fight for 0 Lucre, or check in tomorrow to build your stash.</p>` : '';

  return `
  <h2>PvP</h2>
  <p class="muted">The firewall's arena — where captured spirits test each other. Battles are turn-based: pick a move, the faster Oracle goes first (SPD, then level), and the first side to knock out all of the other's fighting Oracles wins.</p>
  <p><strong>Win streak: ${state.winStreak}</strong> — your next win vs a real player pays <strong>${streakNext} Lucre</strong> (100 → 200 → 300, max triple; a loss breaks the streak). · Lucre: <strong>${state.lucre}</strong> · PvP record: ${state.totalPvpWins} wins / ${state.totalPvpLosses} losses · Common Candy: ${state.totalPvpWins % 10}/10 wins (${candyToGo} to go — one candy per 10 wins).</p>

  ${incoming ? `
  <div class="neon-card">
    <h3>⚔️ You've been challenged!</h3>
    <p><strong>${esc(incoming.fromName || 'A friend')}</strong> challenged you to a ${esc(incoming.format)} battle${incoming.wager ? ` for a ${incoming.wager} Lucre wager` : ' (friendly, 0 Lucre)'}.</p>
    <p class="muted">The battle starts only when you accept. Declining costs nothing — the challenge just expires.</p>
    <p><button class="btn" data-pvp-accept-challenge="${esc(incoming.id)}" type="button">Accept the challenge</button>
    <button class="btn ghost" data-pvp-decline-challenge="${esc(incoming.id)}" type="button">Decline</button></p>
  </div>` : ''}

  <div class="neon-card">
    <h3>1. Pick your format</h3>
    <p>
      <button class="btn ${pvpUi.format === '1v1' ? '' : 'ghost'}" data-pvp-format="1v1" type="button">1v1</button>
      <button class="btn ${pvpUi.format === '2v2' ? '' : 'ghost'}" data-pvp-format="2v2" type="button">2v2</button>
    </p>
    <h3>2. Pick your Oracles (${pvpUi.format === '1v1' ? '1' : '2'} from your party of ${MAX_PARTY})</h3>
    ${party.length === 0 ? '<p class="muted">No Oracles in your party yet — hatch your egg in the Hatchery first.</p>' : ''}
    <div class="oracle-grid">
      ${party.map((o) => {
        const atRanch = isAtRanch(o.id);
        const picked = pvpUi.picks.includes(o.id);
        return `<article class="neon-card oracle-card">
          ${spriteHtml(o, 'sm')}
          <h3>${esc(o.nickname || o.name)} ${o.isShiny ? '★' : ''}</h3>
          <p>${esc(o.type)} · Lv ${o.level} · HP ${o.hp}/${o.maxHp} · SP ${o.sp}/${o.maxSp}</p>
          ${atRanch ? '<p class="muted">At the Ranch — pick it up before it can battle.</p>'
            : `<button class="btn ${picked ? '' : 'ghost'}" data-pvp-pick="${esc(o.id)}" type="button">${picked ? '✓ Picked' : 'Pick for battle'}</button>`}
        </article>`;
      }).join('')}
    </div>
    <h3>3. The wager</h3>
    <div class="wager-box">
      <p class="lucre-balance"><span class="lucre-symbol" aria-hidden="true">◈</span> <strong>${state.lucre}</strong> Lucre available</p>
      <p class="wager-stepper">
        <button class="btn wager-arrow" data-pvp-wager-down type="button" aria-label="Lower the wager">▼</button>
        <span class="wager-amount"><strong>${pvpUi.wager}</strong> Lucre on this fight</span>
        <button class="btn wager-arrow" data-pvp-wager-up type="button" aria-label="Raise the wager">▲</button>
      </p>
      <p class="muted">Or type it: <input type="number" data-pvp-wager-input value="${pvpUi.wager}" min="0" max="${state.lucre}" step="1" inputmode="numeric" aria-label="Wager in Lucre"> Lucre <span class="muted">(0 = friendly, nothing at stake)</span></p>
      <p class="muted">The loser pays the winner when the battle ends — no fee, no debt, and you must hold at least the wager to start. Practice-bot battles are always 0 Lucre.</p>
      ${wagerNote}
    </div>
    <h3>4. How do you want to fight?</h3>
    <p>
      <button class="btn" data-pvp-mode="challenge" type="button">Challenge a friend</button>
      <button class="btn" data-pvp-mode="quick" type="button">Quick match</button>
      <button class="btn" data-pvp-mode="bot" type="button">Practice bot</button>
    </p>
    ${pvpUi.quickState ? `<p class="note">${esc(pvpUi.quickState)}</p>
      <p><button class="btn" data-pvp-mode="bot" type="button">Fight the practice bot instead</button></p>` : ''}
    <div data-pvp-mode-panel></div>
  </div>

  <div class="neon-card" data-pvp-challenge-panel>
    <h3>Challenge a friend</h3>
    <p class="muted">Send a challenge from their profile, or share the link. <strong>Nothing happens until they accept</strong> — a declined or ignored challenge just expires, no fight, no penalty.</p>
    <p><label>Friend's name <input type="text" data-challenge-name value="${esc(pvpUi.challengeName)}" placeholder="e.g. Priscilla" maxlength="40"></label></p>
    <p>
      <button class="btn" data-pvp-create-challenge type="button">Create challenge</button>
      <button class="btn matchmaking-btn" data-pvp-matchmaking type="button" aria-label="Matchmaking — coming soon">
        <span class="matchmaking-btn__art" aria-hidden="true"><svg viewBox="0 0 64 64" width="30" height="30"><path d="M32 3 L55 9 V31 C55 47 45 57 32 61 C19 57 9 47 9 31 V9 Z" fill="#241a08" stroke="#ffd97a" stroke-width="2.5"/><line x1="20" y1="14" x2="44" y2="50" stroke="#f0f0f5" stroke-width="3.5" stroke-linecap="round"/><line x1="44" y1="14" x2="20" y2="50" stroke="#f0f0f5" stroke-width="3.5" stroke-linecap="round"/><line x1="15" y1="21" x2="24" y2="12" stroke="#ffd97a" stroke-width="3" stroke-linecap="round"/><line x1="49" y1="21" x2="40" y2="12" stroke="#ffd97a" stroke-width="3" stroke-linecap="round"/></svg></span>
        Matchmaking
      </button>
    </p>
    ${pvpUi.matchmakingNote ? `<p class="note">⚔️ Matchmaking is coming soon — queue up and the arena will find you a worthy opponent. For now, challenge a friend above or fight the practice bot below.</p>` : '<p class="muted">Matchmaking — soon to come!</p>'}
    ${waiting.length ? `<h4>Waiting challenges</h4><ul class="move-list">${waiting.map((c) => `
      <li><strong>${esc(c.fromName || 'You')}</strong> → ${esc(c.toName || 'a friend')} · ${esc(c.format)} · ${c.wager ? `${c.wager} Lucre wager` : 'friendly (0 Lucre)'} · waiting for acceptance
      <br><span class="muted">Shareable link (local):</span> <code>${esc(c.link)}</code>
      <br><button class="btn ghost" data-pvp-copy-link="${esc(c.id)}" type="button">Copy link</button>
      <button class="btn ghost" data-pvp-cancel-challenge="${esc(c.id)}" type="button">Cancel</button></li>`).join('')}</ul>` : '<p class="muted">No challenges waiting.</p>'}
  </div>

  <div class="neon-card" data-pvp-bot-panel>
    <h3>Practice bot</h3>
    <p class="muted">Nobody on? Fight a decent bot instead. The bot draws a random Oracle out of only 5 — Boulderbit, Bloopfin, Sparkit, Cindercub, and Wisplet (placeholder roster; Chris picks the final 5).</p>
    <p>Challenge level:
      ${Object.entries(BOT_DIFFICULTIES).map(([key, d]) => `<button class="btn ${pvpUi.difficulty === key ? '' : 'ghost'}" data-pvp-difficulty="${key}" type="button">${d.label}</button>`).join('')}
    </p>
    <p><button class="btn" data-pvp-start-bot type="button">Start practice battle</button></p>
    <p class="muted">Bot battles give a little EXP only (half the normal win amount) — <strong>no Dex entries, no Lucre, no wager, no streak</strong>. For learning and testing, not for profit.</p>
  </div>`;
}

function battleFighterHtml(battle, sideIdx, partyIdx) {
  const oracle = battle.sides[sideIdx].party[partyIdx];
  const powerful = isPowerfulOracle(oracle);
  const movesUsed = oracle.powerfulMovesUsed || 0;
  const limit = oracle.move_limit || 2;
  return `<div class="battle-fighter ${oracle.hp <= 0 ? 'battle-fighter--fainted' : ''}">
    ${spriteHtml(oracle, 'sm')}
    <p><strong>${esc(oracleDisplayName(oracle))}</strong> ${oracle.isShiny ? '★' : ''} · Lv ${oracle.level} · ${esc(oracle.type)}</p>
    <p class="muted">Perfect opposite: <strong>${esc(perfectOppositeOf(oracle.type) || '—')}</strong> — ${esc(oracle.type)} moves crit hardest against it (15% crit, ×2.0 damage).</p>
    ${cosmeticBadgesHtml(oracle)}
    <div class="hp-bar" role="img" aria-label="HP ${oracle.hp} of ${oracle.maxHp}"><div class="hp-bar__fill" style="width:${hpPct(oracle)}%"></div></div>
    <p class="hp-text">HP ${oracle.hp}/${oracle.maxHp} · SP ${oracle.sp}/${oracle.maxSp}</p>
    ${powerful ? `<p class="powerful-note">⚡ Powerful Oracle — ${movesUsed}/${limit} moves used${(oracle.timeout_turns || 2) === 1 ? ' · 1 turn to move or it times out' : ''}. Recalled Oracles cannot return in this battle.</p>` : ''}
  </div>`;
}

function renderBattle() {
  if (battleResult && battleResult.error) {
    return `<h2>PvP</h2><div class="neon-card"><p><strong>That battle couldn't start:</strong> ${esc(battleResult.error)}</p>
    <p><button class="btn" data-pvp-back type="button">Back to PvP</button></p></div>`;
  }
  if (battleResult) {
    const r = battleResult;
    const won = r.winner === 0;
    const draw = r.winner === null;
    return `<h2>PvP — ${draw ? 'Draw' : won ? 'You won!' : 'You lost'}</h2>
    <div class="neon-card battle-result">
      <p><strong>${draw ? 'A draw — nobody wins, nobody loses.' : won ? `Victory over ${esc(r.foeName)}!` : `${esc(r.foeName)} won this one.`}</strong></p>
      <h3>EXP gained</h3>
      <ul class="move-list">${r.expLines.length ? r.expLines.map((l) => `<li>${esc(l)}</li>`).join('') : '<li class="muted">No EXP this time.</li>'}</ul>
      ${r.isBot ? `<p class="muted">Practice battle — a little EXP only. No Lucre, no wager, no streak, no Dex entries from bot battles.</p>` : `
      <h3>Lucre</h3>
      <p>${r.lucreDelta > 0 ? `+${r.lucreDelta} Lucre — ${r.wager} wager${r.streakBonus ? ` + ${r.streakBonus} win-streak bonus` : ''}.` : r.lucreDelta < 0 ? `${r.lucreDelta} Lucre — the ${r.wager} Lucre wager goes to ${esc(r.foeName)}.` : 'No Lucre changed hands (friendly battle, 0 wager).'}</p>
      <p>Win streak: <strong>${r.streakAfter}</strong> — your next win vs a real player pays <strong>${streakBonusFor(Math.max(1, r.streakAfter + 1))} Lucre</strong>.</p>
      <p>Common Candy progress: <strong>${r.totalPvpWins % 10}/10</strong> PvP wins vs real players${r.candyAwarded ? ' — 🎉 <strong>Common Candy earned!</strong> One appeared in your Bag: <em>“not sure what it does but I will find out soon enough”</em>' : ''}.</p>`}
      <p>
        <button class="btn" data-pvp-back type="button">Back to PvP</button>
        ${r.isBot ? `<button class="btn ghost" data-pvp-rematch-bot type="button">Rematch the bot</button>` : ''}
        <a class="btn ghost" href="#/dex">Check the Dex</a>
      </p>
    </div>`;
  }
  const battle = activeBattle;
  const meta = battleMeta;
  const mySide = battle.sides[0];
  const foeSide = battle.sides[1];
  const logEvents = battle.log.slice(-40);
  const moveArea = mySide.active.map((partyIdx, slot) => {
    const oracle = mySide.party[partyIdx];
    const moves = availableMoves(oracle, { powerfulActive: true });
    const affordable = affordableMoves(oracle, { powerfulActive: true });
    const chosen = battleChoices[slot];
    const buttons = moves.map((m) => {
      const canAfford = m.spCost <= oracle.sp;
      return `<button class="btn move-btn ${chosen === m.id ? 'move-btn--chosen' : ''} ${canAfford ? '' : 'move-btn--grey'}" data-battle-move="${esc(m.id)}" data-battle-slot="${slot}" type="button" ${canAfford ? '' : 'disabled'}>${esc(m.name)} · ${esc(m.type)} · ${m.power ? `${m.power} pow` : 'Status'} · ${m.spCost} SP${canAfford ? '' : ' — not enough SP'}</button>`;
    }).join('');
    const nudgeBtn = affordable.length === 0
      ? `<button class="btn move-btn move-btn--nudge" data-battle-move="${esc(NUDGE.id)}" data-battle-slot="${slot}" type="button">${esc(NUDGE.name)} — free fallback (all SP spent, ${NUDGE.power} power, ${NUDGE.accuracy}% accuracy)</button>` : '';
    return `<div class="battle-moves">
      <p><strong>${esc(oracleDisplayName(oracle))}</strong> — pick a move:</p>
      <div class="move-grid">${buttons}${nudgeBtn}</div>
      ${chosen ? `<p class="muted">Chosen: ${esc((getMoveById(chosen) || {}).name || chosen)} — waiting for your other Oracle…</p>` : ''}
    </div>`;
  }).join('');

  return `<h2>PvP — ${esc(meta.format)} vs ${esc(meta.foeName)}</h2>
  <div class="neon-card battle-arena">
    <p class="muted">Round ${battle.round + 1} · ${esc(meta.kind === 'bot' ? `Practice bot (${BOT_DIFFICULTIES[meta.difficulty]?.label || meta.difficulty})` : 'Real PvP')} · Wager: ${meta.wager ? `${meta.wager} Lucre` : 'friendly (0 Lucre)'}${meta.kind === 'bot' ? ' · Bot battles pay a little EXP only — no Lucre, no Dex, no streak.' : ''}</p>
    <div class="battle-sides">
      <div class="battle-side"><h3>Your side</h3>${mySide.active.map((pi) => battleFighterHtml(battle, 0, pi)).join('') || '<p class="muted">No Oracles out.</p>'}</div>
      <div class="battle-side"><h3>${esc(meta.foeName)}</h3>${foeSide.active.map((pi) => battleFighterHtml(battle, 1, pi)).join('') || '<p class="muted">No Oracles out.</p>'}</div>
    </div>
    ${moveArea}
    <p><button class="btn ghost" data-pvp-forfeit type="button">Forfeit this battle</button></p>
    <h3>Battle log</h3>
    <ol class="battle-log" data-battle-log>${logEvents.map((e) => `<li>${esc(logLineText(e))}</li>`).join('')}</ol>
  </div>`;
}

// --- Ranch (#/ranch) ---
function renderRanch() {
  settleRanch();
  resetRanchBudgetIfNewDay();
  const budgetLeft = Math.max(0, DAILY_CHR_BUDGET_HOURS - state.ranch.dailyBudgetUsedHours);
  const samples = ranchSampleOracles();
  const myOracles = state.oracles;
  const dropoffs = state.ranch.dropoffs;
  const dropoffCard = (drop) => {
    const oracle = state.oracles.find((o) => o.id === drop.oracleId);
    if (!oracle) return '';
    const partner = drop.partner;
    const partnerSpecies = getSpecies(partner.speciesId);
    const vibe = vibeCheck(withInterests(oracle), withInterests({ ...partner, interests: partnerSpecies?.interests || [], type: partner.type || partnerSpecies?.type }));
    const expertSkill = (partnerSpecies?.skills || []).find((s) => s.rating === 'Expert');
    const fam = expertSkill ? (drop.familiarity?.[expertSkill.name] || 0) : 0;
    // Birth-sign compatibility (v8 §9) drives the vibe; a shared interest or
    // attitudes that get along lifts the pair one tier (max Kindred).
    const tier = vibe.tier;
    const chrRate = tier === 'kindred' ? '+1 CHR per 45 minutes' : tier === 'clash' ? '+1 CHR per 2 hours' : '+1 CHR per hour';
    const expRate = tier === 'kindred' ? '6 EXP/hour' : tier === 'good' ? '4 EXP/hour' : '2 EXP/hour (base trickle)';
    const pickupRate = tier === 'kindred' ? 'about a 20% chance each vibing hour' : tier === 'good' ? 'about a 10% chance each vibing hour' : 'no skill pickups';
    const liftNote = vibe.lifted ? ` Lifted a tier by ${vibe.liftReason === 'shared-interest' ? 'a shared interest' : 'attitudes that get along'} (base: ${TIER_LABELS[vibe.baseTier]}).` : '';
    const vibeText = vibe.vibing
      ? `💛 ${TIER_SYMBOLS[tier]} ${TIER_LABELS[tier]} — vibing! ${expRate} · ${pickupRate} to pick up one of ${esc(partner.name)}'s Okay skills · ${chrRate}.${liftNote}`
      : tier === 'clash'
        ? `✕ Clash — ${esc(oracle.type)} and ${esc(partnerSpecies?.type || '')} rub each other the wrong way. No vibe bonus, ${chrRate}, but Familiarity grows +10% faster — friction teaches.${liftNote} Still earns Familiarity and the base EXP trickle.`
        : `— Neutral — ${esc(oracle.type)} and ${esc(partnerSpecies?.type || '')} get along fine, nothing special. ${expRate} · ${chrRate} · no skill pickups.${liftNote} Still earns CHR, Familiarity, and the base EXP trickle.`;
    return `<article class="neon-card ranch-card" data-ranch-drop="${esc(oracle.id)}">
      ${spriteHtml(oracle, 'sm')}
      <h3>${esc(oracleDisplayName(oracle))} ${oracle.isShiny ? '★' : ''}</h3>
      <p>⏱️ <strong data-ranch-timer="${esc(oracle.id)}" data-dropped-at="${drop.droppedAtMs}">—</strong> at the Ranch</p>
      <p>With: <strong>${esc(partner.name)}</strong> (${esc(partnerSpecies?.name || partner.speciesId)} · ${esc(partner.attitude)})</p>
      <p>${vibeText}</p>
      <p>CHR from the Ranch: +${oracle.ranchChrGained || 0}/${RANCH_CHR_CAP} total cap · CHR now ${oracle.stats.chr}</p>
      ${expertSkill ? `<p>Familiarity in <strong>${esc(expertSkill.name)}</strong> (Expert): ${fam}/${FAMILIARITY_LEARN_AT} — learns at ${FAMILIARITY_LEARN_AT}${oracle.learnedSkills?.length ? ` · Learned skills: ${esc(oracle.learnedSkills.join(', '))}` : ''}</p>` : ''}
      ${(() => {
        const others = [...state.ranch.dropoffs.map((d) => state.oracles.find((o) => o.id === d.oracleId)).filter(Boolean), ...ranchSampleOracles()];
        const mood = ranchMood(oracle, drop, others);
        return `<p><strong>Happiness ${oracle.happiness || 0}/100</strong> <span class="ranch-field__hearts" title="Happiness ${oracle.happiness || 0} of 100">${happinessHearts(oracle.happiness || 0)}</span> <span title="${esc(mood.label)}">${mood.icon} ${esc(mood.label)}</span></p>`;
      })()}
      <p class="ranch-actions">
        <button class="btn ghost" data-ranch-feed="${esc(oracle.id)}" type="button">Feed</button>
        <button class="btn ghost" data-ranch-play="${esc(oracle.id)}" type="button">Play with Oracle</button>
        <button class="btn ghost" data-ranch-add type="button">Add another Oracle</button>
        <button class="btn ghost" data-ranch-giveaway="${esc(oracle.id)}" type="button">Give away Oracle</button>
      </p>
      <p class="muted">Feed uses the usual care for now (+5 Happiness, 3-hour cooldown) — there is no feed item in the Bag yet; Chris to confirm what Oracles eat.</p>
      <p><button class="btn" data-ranch-pickup="${esc(oracle.id)}" type="button">Pick up</button></p>
    </article>`;
  };

  // The Ranch field (Dec 6, 2026) — its OWN section, not the hero: the same
  // Ranch background re-framed (lower crop, warm morning tint, fence strip),
  // with the Oracles actually in it, hopping and drifting toward each other.
  // Sample residents join the field too (Dec 6, 2026 fix): otherwise a Ranch
  // with no dropped-off Oracle looks dead, and the whole point of the Ranch
  // is a few Oracles hopping around and socializing. Samples are marked.
  const fieldOracles = dropoffs.map((d) => state.oracles.find((o) => o.id === d.oracleId)).filter(Boolean);
  const fieldSamples = samples.filter((s) => !fieldOracles.some((o) => o.speciesId === s.speciesId));
  const fieldAll = [...fieldOracles, ...fieldSamples];
  const FIELD_SPOTS = [{ left: 10, bottom: 28 }, { left: 28, bottom: 46 }, { left: 46, bottom: 28 }, { left: 64, bottom: 48 }, { left: 82, bottom: 30 }, { left: 55, bottom: 58 }];
  const fieldHtml = `
  <div class="ranch-field" aria-label="The Ranch field">
    <img class="ranch-field__bg" src="images/oracle-ranch-background.webp" alt="">
    <div class="ranch-field__tint" aria-hidden="true"></div>
    <div class="ranch-field__fence" aria-hidden="true"></div>
    ${fieldAll.length ? fieldAll.map((o, i) => {
      const drop = dropoffs.find((d) => d.oracleId === o.id) || null;
      const isSample = o.id.startsWith('ranch-sample-');
      const others = [...fieldAll, ...samples];
      const mood = ranchMood(o, drop, others);
      const spot = FIELD_SPOTS[i % FIELD_SPOTS.length];
      return `<div class="ranch-field__oracle" style="left:${spot.left}%;bottom:${spot.bottom}px" data-ranch-field-oracle="${esc(o.id)}">
        <div class="ranch-field__drifter" style="animation-delay:${(-i * 1.7).toFixed(1)}s">
          <div class="ranch-field__thought-slot" data-ranch-thought-slot="${esc(o.id)}"></div>
          ${spriteHtml(o, 'sm')}
          <div class="ranch-field__label"><strong>${esc(o.nickname || o.name)}</strong>${isSample ? ' <span class="muted">sample</span>' : ''} <span title="${esc(mood.label)}">${mood.icon}</span><br><span class="ranch-field__hearts" title="Happiness ${o.happiness || 0} of 100">${happinessHearts(o.happiness || 0)}</span> <span class="muted">${o.happiness || 0}</span></div>
        </div>
      </div>`;
    }).join('') : `<p class="ranch-field__empty">Nobody is playing in the field right now — drop an Oracle off below and it will show up here, hopping around with the others.</p>`}
  </div>`;

  return `
  <h2>Oracle Ranch</h2>
  <p class="muted">The bottom part of the Sanctuary — where captured spirits play, socialize, and learn from each other. Drop an Oracle off, pick a Ranch Oracle to spend time with, and pick it back up whenever you like. While it's here it's out of your party — it can't battle until you pick it up.</p>
  ${fieldHtml}
  <div class="neon-card ranch-budget">
    <p><strong>Daily CHR budget: ${state.ranch.dailyBudgetUsedHours}h used of ${DAILY_CHR_BUDGET_HOURS}h</strong> (${budgetLeft}h left today — resets tomorrow). The 5 hours are shared across ALL of your Oracles: 2 hours on one + 3 hours on another = the day's budget used. When the budget is used up, Oracles can still visit and socialize, but they earn no more CHR until tomorrow — Familiarity and Happiness still accrue.</p>
    <p class="muted">CHR grows by time at the Ranch — <strong>Kindred signs +1 per 45 minutes, Good and Neutral +1 per hour, Clash +1 per 2 hours</strong> (but Clash pairs learn Familiarity 10% faster). Up to +${RANCH_CHR_CAP} total per Oracle. A shared interest or attitudes that get along lifts a pair one tier — a Clash pair with something in common softens to Neutral. CHR is social-only — it makes an Oracle warmer, more precise, and more helpful when it talks to you, and faster at learning here. It never adds battle power.</p>
    ${lastRanchNote ? `<p class="ranch-note">🌾 ${esc(lastRanchNote)}</p>` : ''}
  </div>

  <h3>Your Oracles at the Ranch (${dropoffs.length})</h3>
  <div class="oracle-grid">${dropoffs.length ? dropoffs.map(dropoffCard).join('') : '<p class="muted">Nobody is at the Ranch right now. Drop an Oracle off below.</p>'}</div>

  <h3 id="ranchDropoffPicker">Drop an Oracle off</h3>
  <div class="oracle-grid" id="ranchDropoffGrid">
    ${myOracles.filter((o) => !isAtRanch(o.id)).map((o) => `
    <article class="neon-card oracle-card">
      ${spriteHtml(o, 'sm')}
      <h3>${esc(oracleDisplayName(o))} ${o.isShiny ? '★' : ''}</h3>
      <p>${esc(o.type)} · Lv ${o.level} · CHR ${o.stats.chr} · Ranch CHR +${o.ranchChrGained || 0}/${RANCH_CHR_CAP}</p>
      <p class="muted">Spend time with:</p>
      <p>${samples.map((s) => `<button class="btn ghost" data-ranch-drop="${esc(o.id)}" data-ranch-partner="${esc(s.id)}" type="button">${esc(s.name)} (${esc(s.type)})</button>`).join(' ')}</p>
    </article>`).join('') || '<p class="muted">No Oracles to drop off — hatch your egg in the Hatchery first.</p>'}
  </div>

  <h3>Ranch residents — other users' Oracles</h3>
  <p class="muted">Owners choose which of their Oracles to place in the Ranch — nothing is displayed without the owner choosing it. The residents below are <strong>sample Ranch residents (placeholder stand-ins built from the species data, for local verification)</strong> — real residents from other users arrive with accounts.</p>
  <div class="oracle-grid">
    ${samples.map((s) => {
      const species = getSpecies(s.speciesId);
      return `<article class="neon-card oracle-card">
        ${spriteHtml(s, 'sm')}
        <h3>${esc(s.name)} <span class="pill">sample resident</span></h3>
        <p>${esc(s.type)} · Lv ${s.level} · ${esc(s.attitude)}</p>
        <p class="muted">${esc(species?.flavor || '')}</p>
        <p>Interests: ${esc((species?.interests || []).join(', '))}</p>
        <p>Skills: ${(species?.skills || []).map((sk) => `${esc(sk.name)} (${esc(sk.rating)})`).join(', ')}</p>
        <p class="muted">Seeing a species here registers it in your Dex as seen.</p>
      </article>`;
    }).join('')}
  </div>`;
}

// --- Dex (#/dex) ---
function renderDex() {
  const tierLabel = (tier, battles, owned) => {
    if (owned) return 'Owned — full entry';
    if (tier === 'full') return `Full entry unlocked (${battles} battles)`;
    if (tier === 'specialties') return `Specialties unlocked (${battles} battles — 15 for the full entry)`;
    if (tier === 'skillset') return `Skillset unlocked (${battles} battles — 10 for specialties)`;
    return `Seen (${battles} battles — 5 for the skillset)`;
  };
  const cards = SPECIES.map((species) => {
    const entry = state.dex[species.id];
    if (!entry) {
      return `<article class="neon-card dex-card dex-card--unseen">
        <div class="dex-silhouette" aria-hidden="true">?</div>
        <h3>???</h3>
        <p class="muted">Not seen yet — battle this species, or meet it at the Ranch, and it appears here.</p>
        <p><span class="dex-symbol dex-symbol--empty" title="Never owned">○ empty slot</span></p>
      </article>`;
    }
    const { tier, reveals } = entryTier(state.dex, species.id);
    const owned = entry.owned || entry.previouslyOwned;
    const symbol = entrySymbol(state.dex, species.id);
    const show = (key) => reveals.includes(key);
    const okaySkills = species.skills.filter((s) => s.rating === 'Okay').map((s) => s.name);
    return `<article class="neon-card dex-card">
      ${spriteHtml({ speciesId: species.id, name: species.name, type: species.type, isShiny: false }, 'sm')}
      <h3>${esc(species.name)}</h3>
      <p><span class="dex-symbol ${symbol === 'filled' ? 'dex-symbol--filled' : 'dex-symbol--empty'}" title="${owned ? 'Owned now or in the past' : 'Never owned'}">${symbol === 'filled' ? '● owned' : '○ never owned'}</span></p>
      <p class="muted">${tierLabel(tier, entry.battles, entry.owned)} · Seen via ${esc(entry.seenVia || 'battle')} · ${entry.battles} battle${entry.battles === 1 ? '' : 's'} vs this species</p>
      ${show('element') ? `<p>Element: <strong>${esc(species.type)}</strong></p>` : ''}
      ${show('skillset') ? `<p>Skillset: ${(species.skills || []).map((s) => `${esc(s.name)} (${esc(s.rating)})`).join(', ')}</p>` : ''}
      ${show('specialties') ? `<p>Specialties (interests): ${esc(species.interests.join(', '))}</p><p>Traits — attitudes it likes: ${esc(species.likesAttitudes.join(', '))}</p>` : ''}
      ${show('weakness') ? `<p>Weakness: ${esc(weaknessesOf(species.type).join(', ') || 'none — it has no type weakness')}.</p><p>Perfect opposite: <strong>${esc(perfectOppositeOf(species.type) || '—')}</strong> — the type its ${esc(species.type)} moves crit hardest (perfect pairing: 15% crit chance, ×2.0 crit damage).</p>` : ''}
      ${show('not-good-at') ? `<p>Not good at: ${esc(okaySkills.join(', '))} (its Okay skills)</p>` : ''}
      ${show('full-description') ? `<p>${esc(species.flavor)}</p>` : ''}
      ${tier === 'seen' ? '<p class="muted">Name only for now — battle this species 5 times to see its skillset and element.</p>' : ''}
    </article>`;
  }).join('');
  const seenCount = SPECIES.filter((s) => state.dex[s.id]).length;
  const ownedCount = SPECIES.filter((s) => state.dex[s.id]?.owned || state.dex[s.id]?.previouslyOwned).length;
  return `
  <h2>Dex — the Digital Grimoire</h2>
  <p class="muted">The Oracle wiki — a bestiary of every species, ones you have owned, ones you traded away, and ones you have only seen. Seen in battle or at the Ranch registers the entry. Owning a species shows everything immediately; the owned symbol stays <strong>empty</strong> for a species you have never owned, even if you have unlocked its full info by battling it 15 times — that empty slot is the collector's itch.</p>
  <p><strong>${seenCount}/10 seen · ${ownedCount}/10 owned (now or ever)</strong></p>
  <div class="dex-grid">${cards}</div>
  <p class="muted">Tiers: seen → name only · 5 battles → skillset + element · 10 battles → specialties + skills + traits · 15 battles → weakness + not-good-at + full description · owned → everything immediately. Bot battles never register Dex entries — only real battles and Ranch encounters do.</p>`;
}

// --- Mall (#/mall) ---
// Cosmetics only, visual only — a dressed-up Oracle fights exactly like a
// plain one. Bought with Lucre (client-side deduction; the best-effort state
// sync carries it — server-authoritative purchase is a later hardening item).
// The first-visit walk-in animation is Phase 4 (Hawkins): this page records
// the visit in `mallFirstVisitSeen` (the hook for it) and walks straight in.
// There is deliberately NO "Replay the walk-in" button yet — it arrives
// with the Phase 4 animation.
function mallItemControls(item) {
  const owned = ownsItem(state.mall, item.id);
  const shop = MALL_SHOPS.find((s) => s.id === item.shopId);
  const accountWide = ['frame', 'background'].includes(item.slot);
  if (!owned) {
    const afford = state.lucre >= item.priceLucre;
    return `<p><strong>${item.priceLucre} Lucre</strong> <span class="muted">(PROPOSED price — Chris to confirm)</span></p>
      <p><button class="btn" data-mall-buy="${esc(item.id)}" type="button" ${afford ? '' : 'disabled'}>Buy for ${item.priceLucre} Lucre</button>
      ${afford ? '' : `<span class="muted">Not enough Lucre — you hold ${state.lucre}.</span>`}</p>`;
  }
  let equipHtml = '';
  if (accountWide) {
    const worn = state.mall[item.slot] === item.id;
    equipHtml = worn
      ? `<p><span class="pill"><b>Equipped</b> (account-wide — dresses every picture you show)</span> <button class="btn ghost" data-mall-unequip="${esc(item.id)}" type="button">Unequip</button></p>`
      : `<p><button class="btn" data-mall-equip="${esc(item.id)}" type="button">Equip (account-wide)</button></p>`;
  } else {
    const wearerId = Object.keys(state.mall.equipped || {}).find((oid) => state.mall.equipped[oid]?.[item.slot] === item.id);
    const wearer = wearerId ? state.oracles.find((o) => o.id === wearerId) : null;
    const options = state.oracles.map((o) => `<option value="${esc(o.id)}" ${wearerId === o.id ? 'selected' : ''}>${esc(o.nickname || o.name)} (${esc(o.type)} · Lv ${o.level})</option>`).join('');
    equipHtml = wearer
      ? `<p><span class="pill"><b>Worn by ${esc(wearer.nickname || wearer.name)}</b></span> <button class="btn ghost" data-mall-unequip="${esc(item.id)}" data-mall-oracle="${esc(wearer.id)}" type="button">Unequip</button></p>`
      : '';
    equipHtml += state.oracles.length
      ? `<p><label>Equip on <select data-mall-equip-select="${esc(item.id)}">${options}</select></label>
        <button class="btn" data-mall-equip="${esc(item.id)}" type="button">Equip</button></p>`
      : '<p class="muted">No Oracles to dress yet — hatch your egg first.</p>';
  }
  return `<p><span class="pill"><b>Owned</b></span> <span class="muted">Bought items stay yours — unequippable, never resold for Lucre.</span></p>${equipHtml}`;
}

function renderMall() {
  // The first-visit walk-in is driven by syncMallWalkin() (render()): it
  // plays on first visit, then finishMallWalkin() records mallFirstVisitSeen.
  // Repeat visits open straight to the frozen frame below.
  const shop = mallUi.shop ? MALL_SHOPS.find((s) => s.id === mallUi.shop) : null;
  const ownedCount = state.mall.owned.length;
  const wardrobe = state.mall.owned.map((id) => getMallItem(id)).filter(Boolean);

  let body = '';
  if (shop) {
    if (shop.locked) {
      // Locked shops (Dec 6, 2026): the frozen frame lets you tap the
      // storefront, but the doors are shut — a "Coming soon" note, nothing
      // buyable, equippable, or previewable before the later patch.
      body = `
      <p><button class="btn ghost" data-mall-shop="" type="button">← All shops</button></p>
      <h3>${esc(shop.name)} — ${esc(shop.tagline)}</h3>
      <div class="locked-note">${esc(MALL_LOCKED_NOTES[shop.id] || 'This shop opens in a later patch.')}</div>`;
    } else {
      const stock = itemsForShop(shop.id);
      body = `
      <p><button class="btn ghost" data-mall-shop="" type="button">← All shops</button></p>
      <h3>${esc(shop.name)} — ${esc(shop.tagline)}</h3>
      <p class="muted">${esc(shop.blurb)}</p>
      <div class="oracle-grid">
        ${stock.map((item) => `<article class="neon-card oracle-card">
          <h3>${esc(item.name)}</h3>
          <p>${esc(SLOT_LABELS[item.slot])} · ${esc(item.rarity)}</p>
          <p class="muted">${esc(item.blurb)}</p>
          ${mallItemControls(item)}
        </article>`).join('')}
      </div>`;
    }
  } else {
    // The frozen frame IS the navigation (Dec 6, 2026): the draft's
    // storefront buttons, with live shop data — tap one to step inside.
    body = `
    <h3>Shops</h3>
    <p class="muted">Tap a storefront to step inside. The menu is the mall itself — you shop from inside it.</p>
    <div class="mall-grid">
      ${MALL_SHOPS.map((s) => {
        const meta = MALL_SHOP_SIGNS[s.id] || { sign: '#00e5ff', cat: '' };
        return `<button type="button" class="store${s.locked ? ' locked' : ''}" data-mall-shop="${esc(s.id)}" aria-label="${esc(s.name)}, ${esc(meta.cat)} — ${s.locked ? 'locked, coming soon' : 'open, tap to enter'}">
          <span class="store-art">${mallFacadeSvg(s)}${s.locked ? '<span class="coming-soon">COMING SOON</span>' : ''}</span>
          <span class="store-meta"><span><span class="store-name">${esc(s.name)}</span><br><span class="store-cat">${esc(meta.cat)}</span></span>${s.locked ? '<span class="locked-badge">LOCKED</span>' : '<span class="open-badge">OPEN</span>'}</span>
        </button>`;
      }).join('')}
    </div>`;
  }

  return `
  <h2>The Cosmetics Mall</h2>
  <p class="muted">A rain-slicked neon alley of little shops — ivy over old shopfronts, warm lanterns, wet cobblestones reflecting cyan and gold, a glowing city behind. <strong>Cosmetics only, visual only:</strong> nothing here changes a stat, a move, or a battle outcome. A dressed-up Oracle fights exactly like a plain one.</p>
  <div class="mall-frozen">
    <div class="mall-frozen__sign">📍 YOU ARE HERE<small>THE COSMETICS MALL · TAP A STOREFRONT TO STEP INSIDE</small></div>
    <p class="muted">The frozen frame IS the menu — you shop from inside the mall. ${state.mallFirstVisitSeen ? 'Welcome back — straight to the shops.' : ''}</p>
    <p><button class="btn ghost" data-mall-walkin-replay type="button">↻ Replay the walk-in</button></p>
  </div>
  <p><strong>Your Lucre: ${state.lucre}</strong> · Wardrobe: ${ownedCount} item${ownedCount === 1 ? '' : 's'} owned · ${state.mall.frame ? `Frame: ${esc(getMallItem(state.mall.frame)?.name || '')}` : 'No frame equipped'} · ${state.mall.background ? `Background: ${esc(getMallItem(state.mall.background)?.name || '')}` : 'No battle background equipped'}</p>
  <p class="muted">All prices below are <strong>PROPOSED placeholders</strong> — the design doc sets no prices (common = a few Lucre / a few days of check-ins; rare / limited = weeks of saving or a lucky streak). Chris corrects them.</p>
  ${mallMessage ? `<p class="note">${esc(mallMessage)}</p>` : ''}
  ${body}
  ${wardrobe.length ? `<h3>My wardrobe (${wardrobe.length})</h3>
  <p class="muted">Bought items stay yours. Equipped for free, swapped any time — unequippable, never resold for Lucre.</p>
  <div class="oracle-grid">
    ${wardrobe.map((item) => `<article class="neon-card oracle-card">
      <h3>${esc(item.name)}</h3>
      <p>${esc(SLOT_LABELS[item.slot])} · ${esc(item.rarity)} · from ${esc(MALL_SHOPS.find((s) => s.id === item.shopId)?.name || item.shopId)}</p>
      <p class="muted">${esc(item.blurb)}</p>
      ${mallItemControls(item)}
    </article>`).join('')}
  </div>` : '<h3>My wardrobe</h3><p class="muted">Nothing bought yet — your wardrobe is empty. Common items cost a few Lucre; check in daily and save up.</p>'}`;
}

// --- Trade & Sell (#/trade) ---
// Local stand-in: no real money moves locally, and counterparties are
// clearly-marked SAMPLE stand-ins (same pattern as the Ranch's sample
// residents). Real-user matching/trading lands with accounts.
function tradeGuards() {
  const ranchIds = state.ranch.dropoffs.map((d) => d.oracleId);
  const battleIds = activeBattle ? activeBattle.sides[0].party.map((o) => o.id) : [];
  return { ranchOracleIds: ranchIds, battleOracleIds: battleIds };
}

// Remove an Oracle from the collection (sale completed / swap accepted).
// Party + partner are cleaned up; the Dex keeps it as previously-owned
// (the empty-symbol rule: owned now or ever).
function removeOracleFromCollection(oracleId) {
  const o = state.oracles.find((x) => x.id === oracleId);
  if (!o) return null;
  state.oracles = state.oracles.filter((x) => x.id !== oracleId);
  state.party = state.party.filter((id) => id !== oracleId);
  if (state.partnerId === oracleId) state.partnerId = state.oracles[0]?.id || null;
  state.dex = setOwned(state.dex, o.speciesId, false);
  return o;
}

function listingCardHtml(listing) {
  const o = state.oracles.find((x) => x.id === listing.oracleId);
  const species = o ? getSpecies(o.speciesId) : null;
  const moves = o ? o.equippedMoves.map((id) => getMoveById(id)?.name || id).join(', ') : '—';
  const stats = o ? STAT_LABELS.map(([k, label]) => `${label} ${o.stats[k]}`).join(' · ') : '—';
  // Fee line, by currency (doc §12, Chris's Dec 5 rule): Lucre sales take
  // zero fee — the seller keeps the full Lucre price. Real-money sales
  // take the 6% platform fee.
  const feeLine = listing.currency === 'Lucre'
    ? `<strong>${listing.price} Lucre</strong> · No fee — Lucre sale · you receive ${listing.sellerReceives} Lucre`
    : `<strong>$${listing.price.toFixed(2)} ${esc(listing.currency)}</strong> · 6% platform fee $${listing.fee.toFixed(2)} · you receive $${listing.sellerReceives.toFixed(2)}`;
  const soldNote = listing.currency === 'Lucre'
    ? `No Lucre moves locally yet — with accounts, the buyer pays ${listing.price} Lucre and you receive the full ${listing.sellerReceives} Lucre, no fee.`
    : 'No real money moves locally.';
  return `<article class="neon-card oracle-card">
    <h3>${o ? esc(o.nickname || o.name) : 'Sold Oracle'} ${o?.isShiny ? '★ SHINY' : ''}</h3>
    <p>${feeLine}</p>
    <p>Status: <strong>${esc(listing.status)}</strong></p>
    ${o ? `
    <p>${esc(o.type)} · Lv ${o.level} · ${esc(o.attitude)}</p>
    <p class="muted">${stats}</p>
    <p>Moves: ${esc(moves)}</p>
    <p>Interests: ${esc((species?.interests || []).join(', ') || '—')}</p>
    <p>Skills: ${esc((species?.skills || []).map((s) => `${s.name} (${s.rating})`).join(', ') || '—')}${o.learnedSkills?.length ? ` · Learned: ${esc(o.learnedSkills.join(', '))}` : ''}</p>
    <p>Win record: ${state.totalPvpWins} wins / ${state.totalPvpLosses} losses (your PvP record vs real players)</p>` : '<p class="muted">This Oracle has left your collection.</p>'}
    ${listing.status === 'active' ? `<p>
      <button class="btn ghost" data-trade-cancel-listing="${esc(listing.id)}" type="button">Cancel / delist</button>
      <button class="btn" data-trade-mark-sold="${esc(listing.id)}" type="button">Mark as sold</button>
    </p><p class="muted">“Mark as sold” is the local stand-in for a completed sale — it removes the Oracle from your collection. ${soldNote}</p>` : ''}
  </article>`;
}

function renderTrade() {
  const guards = tradeGuards();
  const activeListings = state.trade.listings.filter((l) => l.status === 'active');
  const listedIds = new Set(activeListings.map((l) => l.oracleId));
  const listable = state.oracles.filter((o) => !guards.ranchOracleIds.includes(o.id) && !listedIds.has(o.id));
  const swappable = state.oracles.filter((o) => !guards.ranchOracleIds.includes(o.id) && !guards.battleOracleIds.includes(o.id));
  const pendingSwaps = state.trade.swaps.filter((s) => s.status === 'pending');
  const pastSwaps = state.trade.swaps.filter((s) => s.status !== 'pending');

  return `
  <h2>Trade &amp; Sell</h2>
  <p class="muted">Pass a captured spirit to another user — sell it for Lucre or real money, or swap it directly. <strong>Local stand-in:</strong> no real money moves locally, and the traders below are <strong>sample stand-ins</strong> (built from the species data, labelled sample, like the Ranch's sample residents). Real-user matching and trading land with accounts.</p>
  ${tradeMessage ? `<p class="note">${esc(tradeMessage)}</p>` : ''}

  <div class="neon-card">
    <h3>Sell an Oracle — Lucre or real money</h3>
    <p class="muted">Sell for <strong>Lucre</strong> (site-only play money) or for <strong>real money (PayPal / Cash App — the working checkouts)</strong>. <strong>No fee on a sale unless it costs real money:</strong> a Lucre sale takes <strong>zero fee</strong> — you keep the full Lucre price. A real-money sale takes the existing <strong>6% platform fee</strong>: e.g. a $20 sale → $1.20 fee, you receive $18.80.</p>
    ${listable.length ? `
    <p><label>Oracle
      <select data-trade-oracle>
        ${listable.map((o) => `<option value="${esc(o.id)}"${tradeUi.listingOracleId === o.id ? ' selected' : ''}>${esc(o.nickname || o.name)} — ${esc(o.type)} · Lv ${o.level}${o.isShiny ? ' ★ SHINY' : ''}</option>`).join('')}
      </select></label></p>
    <p><label>Price <input type="number" data-trade-price min="0.01" step="0.01" placeholder="20.00" style="width:7em"></label>
    <label>Paid by
      <select data-trade-currency>
        ${SALE_CURRENCIES.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}
      </select></label></p>
    <p><button class="btn" data-trade-create-listing type="button">List for sale</button></p>
    <p class="muted" data-trade-fee-preview>Enter a price to see the fee.</p>
    <p class="muted">Oracles at the Ranch can't be listed — pick them up first. The listing shows everything a buyer needs: shiny, type, level, stats, moves, interests, skills, and win record.</p>`
    : '<p class="muted">Nothing listable right now — hatch an Oracle first, pick it up from the Ranch, or wait until your active listings close.</p>'}
  </div>

  <h3>Your listings (${state.trade.listings.length})</h3>
  <div class="oracle-grid">${state.trade.listings.length ? state.trade.listings.map(listingCardHtml).join('') : '<p class="muted">No listings yet.</p>'}</div>

  <div class="neon-card">
    <h3>Direct swap — offer one of yours for theirs</h3>
    <p class="muted">No money changes hands on a swap, so <strong>no fee on swaps</strong>. Accept → ownership swaps. Decline or cancel → both Oracles stay where they are, cleanly. A swap refuses Oracles at the Ranch or in an active battle, and never lets one Oracle be on both sides.</p>
    ${swappable.length ? SAMPLE_TRADERS.map((t) => {
      const cpId = sampleCounterpartyId(t.name);
      return `<article class="neon-card oracle-card">
        <h3>${esc(t.name)} <span class="pill">sample trader</span></h3>
        <p><strong>${esc(t.oracle.name)}</strong> · ${esc(getSpecies(t.oracle.speciesId)?.type || '')} · Lv ${t.oracle.level} · ${esc(t.oracle.attitude)}</p>
        <p class="muted">${esc(getSpecies(t.oracle.speciesId)?.flavor || '')}</p>
        <p><label>Offer
          <select data-trade-swap-oracle="${esc(t.name)}">
            ${swappable.map((o) => `<option value="${esc(o.id)}">${esc(o.nickname || o.name)} — ${esc(o.type)} · Lv ${o.level}${o.isShiny ? ' ★ SHINY' : ''}</option>`).join('')}
          </select></label>
        <button class="btn" data-trade-offer-swap="${esc(t.name)}" data-trade-counterparty="${esc(cpId)}" data-trade-species="${esc(t.oracle.speciesId)}" type="button">Offer a swap</button></p>
      </article>`;
    }).join('') : '<p class="muted">Nothing swappable right now — your Oracles are at the Ranch or in an active battle. Pick them up or finish the fight first.</p>'}
  </div>

  <h3>Swap offers (${state.trade.swaps.length})</h3>
  ${pendingSwaps.length ? `<div class="oracle-grid">${pendingSwaps.map((s) => {
    const mine = state.oracles.find((o) => o.id === s.myOracleId);
    const theirs = getSpecies(s.counterpartySpeciesId);
    return `<article class="neon-card oracle-card">
      <h3>Swap with ${esc(s.counterpartyName)} <span class="pill">sample</span></h3>
      <p>Your <strong>${mine ? esc(mine.nickname || mine.name) : 'Oracle (gone)'}</strong> (${mine ? esc(mine.type) : '?'}) ↔ their <strong>${esc(theirs?.name || s.counterpartySpeciesId)}</strong> (${esc(theirs?.type || '')})</p>
      <p class="muted">Pending — no fee on swaps. Accepting swaps ownership: yours leaves, theirs joins your collection.</p>
      <p><button class="btn" data-trade-accept-swap="${esc(s.id)}" type="button">Accept swap</button>
      <button class="btn ghost" data-trade-decline-swap="${esc(s.id)}" type="button">Decline</button>
      <button class="btn ghost" data-trade-cancel-swap="${esc(s.id)}" type="button">Cancel</button></p>
    </article>`;
  }).join('')}</div>` : '<p class="muted">No pending swap offers.</p>'}
  ${pastSwaps.length ? `<p class="muted">Past offers: ${pastSwaps.map((s) => `${esc(s.counterpartyName)} — ${esc(s.status)}`).join(' · ')}</p>` : ''}`;
}

// --- Placeholders (Phase 2/3)
function renderPlaceholder(title, phase, blurb) {
  return `<h2>${esc(title)}</h2>
    <div class="neon-card"><p><strong>Coming in ${esc(phase)}.</strong></p><p>${esc(blurb)}</p>
    <p class="muted">The wooden-sign menu already walks here — the room is built in its phase, not before.</p></div>`;
}

const ROUTES = {
  hatchery: { label: 'Hatchery', render: renderHatchery },
  oracles: { label: 'My Oracles', render: renderMyOracles },
  bag: { label: 'Bag', render: renderBag },
  pvp: { label: 'PvP', render: renderPvp },
  dex: { label: 'Dex', render: renderDex },
  ranch: { label: 'Ranch', render: renderRanch },
  mall: { label: 'Mall', render: renderMall },
  trade: { label: 'Trade & Sell', render: renderTrade },
  options: { label: 'Options', render: renderOptions },
};

// Route the overlay was last opened for — the longer first-entry animation
// is decided on open, not on every re-render.
let lastOverlayRoute = null;

function routeFromHash() {
  const raw = (location.hash || '').replace(/^#\/?/, '').split('?')[0].split('/')[0];
  return ROUTES[raw] ? raw : null; // null = the Sanctuary greeting, no overlay
}

function applyOptionsToPage() {
  document.body.classList.toggle('oracle-anim-reduced', animationsReduced());
  document.body.classList.toggle('oracle-reduce-flashing', reduceFlashing(state.options));
}

function startMoveCycle() {
  stopMoveCycle();
  if (animationsReduced()) return;
  const nowEl = document.querySelector('[data-move-cycle-now]');
  const cycleEl = document.querySelector('[data-move-cycle]');
  if (!nowEl || !cycleEl) return;
  const o = state.oracles.find((x) => x.id === cycleEl.dataset.moveCycle);
  if (!o) return;
  const moves = availableMoves(o);
  if (moves.length < 2) return;
  let i = 0;
  cycleTimer = setInterval(() => {
    i = (i + 1) % moves.length;
    const m = moves[i];
    nowEl.textContent = `Showing off: ${m.name} (${m.type} · ${m.animation})`;
    cycleEl.classList.remove('move-cycle--lunge', 'move-cycle--spin', 'move-cycle--burst', 'move-cycle--glow', 'move-cycle--flash');
    cycleEl.classList.add(`move-cycle--${m.animation}`);
  }, 2000);
}
function stopMoveCycle() { if (cycleTimer) { clearInterval(cycleTimer); cycleTimer = null; } }
function stopRanchTimers() {
  if (ranchTimer) { clearInterval(ranchTimer); ranchTimer = null; }
  if (ranchSettleTimer) { clearInterval(ranchSettleTimer); ranchSettleTimer = null; }
}
// Live Ranch timers: every second the h:m:s clocks tick; every 30s the
// gains settle, so the daily budget visibly counts down as hours pass.
function startRanchTimers() {
  stopRanchTimers();
  const tick = () => {
    const now = Date.now();
    document.querySelectorAll('[data-ranch-timer]').forEach((el) => {
      const droppedAt = Number(el.dataset.droppedAt || 0);
      const elapsed = Math.max(0, now - droppedAt);
      const totalSeconds = Math.floor(elapsed / 1000);
      const h = Math.floor(totalSeconds / 3600);
      const m = Math.floor((totalSeconds % 3600) / 60);
      const s = totalSeconds % 60;
      el.textContent = `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s (${formatElapsed(elapsed)})`;
    });
  };
  tick();
  ranchTimer = setInterval(tick, 1000);
  ranchSettleTimer = setInterval(() => { settleRanch(); render(); }, 30000);
}

// Route content inside the overlay (Dec 6, 2026). The Bag animation and
// the Mall walk-in play first; everything else renders the existing route.
function renderRouteContent(route) {
  if (route === 'bag' && bagUi.anim === 'playing') return bagAnimHtml();
  if (route === 'mall' && mallUi.walkin === 'playing') return mallWalkinHtml();
  let html = ROUTES[route].render();
  if (state.tutorialActive) html = tourCardHtml() + html; // the tour rides along inside the overlay
  return html;
}

function render() {
  applyOptionsToPage();
  renderCompanion();
  renderNotice();
  renderWren();
  renderTour();
  renderWrenBubble();
  const el = sectionEl();
  if (!el) return;
  stopMoveCycle();
  stopRanchTimers();
  stopRanchBubbleTimer();
  // Bag / Mall entry animations keep their own timers across re-renders
  // while their area is open; leaving the area resets them.
  if (currentRoute !== 'bag') { stopBagAnimTimer(); bagUi.anim = undefined; }
  if (currentRoute !== 'mall') { stopMallWalkinTimers(); mallUi.walkin = undefined; }
  if (overlayOpen && currentRoute) {
    const overlay = $('#areaOverlay');
    const panel = $('#areaOverlayPanel');
    const scenery = AREA_SCENERY[currentRoute] || AREA_SCENERY.hatchery;
    // Longer entry animation the first time an area is entered — decided
    // when the overlay OPENS for a route, not on every re-render, so the
    // class doesn't flicker off while the area is open.
    let first = panel.classList.contains('area-overlay--first');
    if (currentRoute !== lastOverlayRoute) {
      first = markAreaSeen(currentRoute);
      lastOverlayRoute = currentRoute;
    }
    panel.classList.toggle('area-overlay--first', first);
    $('#areaOverlayTitle').textContent = scenery.label;
    $('#areaOverlayBlurb').textContent = scenery.blurb;
    $('#areaOverlayArrival').textContent = scenery.arrival || '';
    $('#areaOverlayDressing').textContent = scenery.dressing;
    $('#areaOverlayScenery').className = 'area-overlay__scenery ' + scenery.cls;
    overlay.hidden = false;
    document.body.classList.add('area-overlay-open');
    if (currentRoute === 'bag') syncBagAnim();
    if (currentRoute === 'mall') { ensureMallDefs(); syncMallWalkin(); }
    $('#areaOverlayContent').innerHTML = renderRouteContent(currentRoute);
    // The main page behind the overlay stays the Sanctuary greeting.
    el.innerHTML = renderSanctuaryHome();
    if (currentRoute === 'ranch') { startRanchTimers(); startRanchBubbleTimer(); }
  } else {
    const overlay = $('#areaOverlay');
    overlay.hidden = true;
    document.body.classList.remove('area-overlay-open');
    lastOverlayRoute = null;
    el.innerHTML = renderSanctuaryHome();
  }
  // Keep the battle log scrolled to the latest lines.
  const logEl = document.querySelector('#areaOverlayContent [data-battle-log]');
  if (logEl) logEl.scrollTop = logEl.scrollHeight;
  document.querySelectorAll('.wood-sign').forEach((b) => {
    b.classList.toggle('active', overlayOpen && b.dataset.route === currentRoute);
    b.setAttribute('aria-current', overlayOpen && b.dataset.route === currentRoute ? 'page' : 'false');
  });
  startMoveCycle();
  syncAreaMusic();
}

// ---------------------------------------------------------------- events
function onRouteChange(countAsAction) {
  const next = routeFromHash(); // null = back to the Sanctuary greeting
  const changed = next !== currentRoute;
  // Leaving PvP mid-battle abandons the in-memory battle (results only land
  // when a battle finishes; nothing is half-saved).
  if (changed && next !== 'pvp' && activeBattle && !battleResult) {
    activeBattle = null;
    battleMeta = null;
    battleChoices = {};
  }
  currentRoute = next;
  overlayOpen = !!next;
  // Tour follows direct navigation (Dec 6, 2026 fix): if the user walks into
  // an area on their own while the tour is active, the tour jumps to that
  // stop instead of sitting on the Hatchery card.
  if (state.tutorialActive && next) {
    const stopIdx = TOUR_STOPS.findIndex((s) => s.route === next);
    if (stopIdx > (state.tutorialStep || 0)) { state.tutorialStep = stopIdx; save(); }
  }
  if (changed && countAsAction) { recordAction('menu:' + (next || 'sanctuary')); return; }
  render();
}

// Live fee preview on the Trade & Sell form — the seller sees the fee
// (or "No fee — Lucre sale") while filling the form, before confirming
// the listing (doc §12, Chris's Dec 5 rule).
function tradeFeePreviewText(priceRaw, currency) {
  const p = Number(priceRaw);
  if (!Number.isFinite(p) || p <= 0) return 'Enter a price to see the fee.';
  if (currency === 'Lucre') {
    if (!Number.isInteger(p)) return 'Lucre prices are whole numbers — no cents.';
    return `No fee — Lucre sale: you receive the full ${p} Lucre.`;
  }
  const fee = feeFor(p, currency);
  const rec = sellerReceives(p, currency);
  return `6% platform fee $${fee.toFixed(2)} — you receive $${rec.toFixed(2)} on a $${(Math.round(p * 100) / 100).toFixed(2)} sale.`;
}
function updateTradeFeePreview() {
  const el = document.querySelector('[data-trade-fee-preview]');
  if (!el) return;
  const priceInput = document.querySelector('[data-trade-price]');
  const currencySel = document.querySelector('[data-trade-currency]');
  el.textContent = tradeFeePreviewText(priceInput?.value || '', currencySel?.value || 'PayPal');
}
document.addEventListener('input', (e) => {
  if (e.target.closest('[data-trade-price], [data-trade-currency]')) updateTradeFeePreview();
});
document.addEventListener('change', (e) => {
  if (e.target.closest('[data-trade-price], [data-trade-currency]')) updateTradeFeePreview();
  // Wager number input (Dec 6, 2026): type any amount; it clamps to what
  // the player holds (0 to Lucre balance) and re-renders the stepper.
  const wagerInput = e.target.closest('[data-pvp-wager-input]');
  if (wagerInput) {
    const v = Math.round(Number(wagerInput.value));
    pvpUi.wager = Number.isFinite(v) ? Math.max(0, Math.min(state.lucre, v)) : 0;
    pvpUi.quickState = null;
    render();
  }
});

// One care tap (feed / play / rest): +5 Happiness, 3-hour cooldown per
// Oracle per kind (the server enforces the same 3 hours). Shared by the
// Inspect buttons and the Ranch field buttons (Dec 6, 2026). Returns the
// one-line message for the caller to display; the caller renders.
function doCare(oracleId, kind) {
  const o = state.oracles.find((x) => x.id === oracleId);
  if (!o) return null;
  const last = state.care[o.id]?.[kind] || 0;
  const now = Date.now();
  const remaining = CARE_COOLDOWN_MS - (now - last);
  if (last && remaining > 0) {
    const mins = Math.ceil(remaining / 60000);
    const hrs = Math.floor(mins / 60);
    const rest = hrs > 0 ? `${hrs}h ${mins % 60}m` : `${mins}m`;
    return `${o.nickname || o.name} needs a little rest before ${kind} again — try again in about ${rest}. The server enforces the same 3-hour cooldown.`;
  }
  if (!state.care[o.id]) state.care[o.id] = {};
  state.care[o.id][kind] = now;
  o.happiness = Math.min(100, (o.happiness || 0) + CARE_HAPPINESS_GAIN);
  save();
  recordAction('care:' + kind); // renders
  return `${o.nickname || o.name} enjoyed that ${kind}! +${CARE_HAPPINESS_GAIN} Happiness (now ${o.happiness}). Next ${kind} in 3 hours.`;
}

document.addEventListener('click', (e) => {
  // Wren line rotation — Wren's box is a div, not a button, so check first.
  // The big Wren in the Ranch hero (#wrenHero) cycles lines too.
  if (e.target.closest('#wrenBox') || e.target.closest('#wrenHero')) {
    wrenLineIndex += 1;
    renderWren();
    return;
  }
  // Mall walk-in: click the scene to walk faster (Dec 6, 2026).
  if (e.target.closest('[data-mall-walkin-stage]')) {
    if (mallUi.walkin !== 'playing') return;
    stopMallWalkinTimers();
    mallWalkinShot += 1;
    if (mallWalkinShot >= MALL_WALKIN_SCENES.length) { finishMallWalkin(); return; }
    render(); // syncMallWalkin re-arms the timer
    return;
  }
  const t = e.target.closest('button, a');
  if (!t) return;
  // Leave the area overlay — back to the Sanctuary greeting (Dec 6, 2026).
  // pushState (not a hash set) so leaving doesn't count as a menu action.
  if (t.id === 'areaLeave') {
    if (activeBattle && !battleResult) { activeBattle = null; battleMeta = null; battleChoices = {}; }
    history.pushState(null, '', '#/');
    currentRoute = null;
    overlayOpen = false;
    render();
    return;
  }
  // Wren's first-visit bubble: "Got it!" dismisses it (marks it seen);
  // "Hear Wren's intro again" brings it back until dismissed.
  if (t.id === 'wrenBubbleGotIt') {
    wrenBubbleDismissed = true;
    wrenBubbleForced = false;
    try { localStorage.setItem(WREN_INTRO_KEY, '1'); } catch {}
    renderWrenBubble();
    return;
  }
  if (t.id === 'wrenReplay') {
    wrenBubbleDismissed = false;
    wrenBubbleForced = true;
    renderWrenBubble();
    return;
  }
  // Bag animation skip (Dec 6, 2026).
  if (t.hasAttribute('data-bag-anim-skip')) {
    stopBagAnimTimer();
    bagUi.anim = 'done';
    render();
    return;
  }
  // Mall walk-in: skip it, or replay it from the frozen frame (Dec 6, 2026).
  if (t.hasAttribute('data-mall-walkin-skip')) { finishMallWalkin(); return; }
  if (t.hasAttribute('data-mall-walkin-replay')) { startMallWalkin(); render(); return; }
  const join = t.dataset.join;
  if (join && state.pendingHatch) {
    const { oracle } = state.pendingHatch;
    if (join === 'yes') {
      state.oracles.push(oracle);
      state.party = [oracle.id];
      state.partnerId = oracle.id;
      state.dex = setOwned(state.dex, oracle.speciesId, true);
      state.pendingHatch = null;
      state.optedOut = false;
      state.tutorialSeen = false;
      state.tutorialActive = true;
      state.tutorialStep = 0;
      save();
      render();
    } else {
      // Opting out: the Oracle is NOT deleted — it waits in the Sanctuary
      // and the choice can be revisited (or a market egg asks again).
      state.waitingOracle = oracle;
      state.pendingHatch = null;
      state.optedOut = true;
      save();
      render();
    }
    return;
  }
  if (t.hasAttribute('data-welcome-waiting') && state.waitingOracle) {
    const oracle = state.waitingOracle;
    state.oracles.push(oracle);
    state.party = [oracle.id];
    state.partnerId = oracle.id;
    state.dex = setOwned(state.dex, oracle.speciesId, true);
    state.waitingOracle = null;
    state.optedOut = false;
    state.tutorialActive = true;
    state.tutorialStep = 0;
    save();
    render();
    return;
  }
  if (t.dataset.careEgg) {
    // (2026-12-05) Egg care taps (rock/sing/warm) do NOT count toward the
    // 10-action hatch — they are for bonding, not for hatching. Only real
    // site actions (menu visits, posting, shopping, listening to music,
    // browsing) count, so tapping care buttons back and forth can no longer
    // hatch the egg on the spot. The egg still answers the tap.
    const careKind = t.dataset.careEgg;
    eggCareNote = careKind === 'rock' ? 'The egg wiggles happily in its nest.'
      : careKind === 'sing' ? 'The egg rocks a little faster, like it likes the song.'
      : 'The egg feels warmer and settles deeper into the hay.';
    render();
    return;
  }
  if (t.dataset.care && t.dataset.oracle) {
    const msg = doCare(t.dataset.oracle, t.dataset.care);
    if (msg) { careMessage = msg; render(); }
    return;
  }
  if (t.dataset.deleteMove && t.dataset.oracle) {
    const o = state.oracles.find((x) => x.id === t.dataset.oracle);
    if (o) {
      o.equippedMoves = o.equippedMoves.filter((id) => id !== t.dataset.deleteMove);
      save();
      render();
    }
    return;
  }
  if (t.dataset.inspect) { inspectId = t.dataset.inspect; render(); return; }
  if (t.hasAttribute('data-inspect-close')) { inspectId = null; render(); return; }
  if (t.dataset.setPartner) {
    state.partnerId = t.dataset.setPartner;
    if (!state.party.includes(state.partnerId)) state.party.unshift(state.partnerId);
    state.party = state.party.slice(0, MAX_PARTY);
    save(); render(); return;
  }
  if (t.dataset.partyAdd) {
    if (state.party.length >= MAX_PARTY) { alert(`Your party already has ${MAX_PARTY} Oracles — remove one first.`); return; }
    state.party.push(t.dataset.partyAdd);
    save(); render(); return;
  }
  if (t.dataset.partyRemove) {
    state.party = state.party.filter((id) => id !== t.dataset.partyRemove);
    save(); render(); return;
  }
  if (t.dataset.useItem) {
    const res = useItem(state.bag, t.dataset.useItem);
    if (res.ok) {
      state.bag = res.bag;
      const target = partnerOracle() || state.oracles.find((o) => state.party.includes(o.id));
      if (target && res.effect?.kind === 'heal-hp') target.hp = Math.min(target.maxHp, target.hp + res.effect.amount);
      if (target && res.effect?.kind === 'restore-sp') target.sp = Math.min(target.maxSp, target.sp + res.effect.amount);
      save(); render();
    }
    return;
  }
  // --- PvP ---
  if (t.dataset.pvpFormat) {
    pvpUi.format = t.dataset.pvpFormat;
    const need = pvpUi.format === '1v1' ? 1 : 2;
    pvpUi.picks = pvpUi.picks.slice(0, need);
    pvpUi.quickState = null;
    render(); return;
  }
  if (t.dataset.pvpPick) {
    const need = pvpUi.format === '1v1' ? 1 : 2;
    const id = t.dataset.pvpPick;
    if (pvpUi.picks.includes(id)) pvpUi.picks = pvpUi.picks.filter((x) => x !== id);
    else if (pvpUi.picks.length < need) pvpUi.picks.push(id);
    render(); return;
  }
  // Wager stepper (Dec 6, 2026): up/down arrows, 1 Lucre a tap, never above
  // what the player holds and never below 0. The number input covers big jumps.
  if (t.hasAttribute('data-pvp-wager-up')) { pvpUi.wager = Math.min(state.lucre, pvpUi.wager + 1); pvpUi.quickState = null; render(); return; }
  if (t.hasAttribute('data-pvp-wager-down')) { pvpUi.wager = Math.max(0, pvpUi.wager - 1); pvpUi.quickState = null; render(); return; }
  if (t.dataset.pvpDifficulty) { pvpUi.difficulty = t.dataset.pvpDifficulty; render(); return; }
  if (t.dataset.pvpMode) {
    const mode = t.dataset.pvpMode;
    if (mode === 'quick') {
      pvpUi.quickState = 'Looking for a waiting player…';
      render();
      setTimeout(() => {
        if (currentRoute !== 'pvp') return;
        pvpUi.quickState = 'No one is waiting for a match right now — the Sanctuary is quiet. The practice bot is ready whenever you are.';
        render();
      }, 1500);
      return;
    }
    const panel = mode === 'challenge'
      ? document.querySelector('[data-pvp-challenge-panel]')
      : document.querySelector('[data-pvp-bot-panel]');
    if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  if (t.hasAttribute('data-pvp-start-bot')) {
    const need = pvpUi.format === '1v1' ? 1 : 2;
    if (pvpUi.picks.length !== need) { alert(`Pick ${need} Oracle${need > 1 ? 's' : ''} for a ${pvpUi.format} battle first.`); return; }
    const lead = state.oracles.find((o) => o.id === pvpUi.picks[0]);
    const foeParty = botPartyFor(lead ? lead.level : 1, pvpUi.format);
    if (startBattle(pvpUi.picks, foeParty, { kind: 'bot', format: pvpUi.format, wager: 0, foeName: 'Practice Bot', difficulty: pvpUi.difficulty })) render();
    return;
  }
  // Matchmaking (Dec 6, 2026): button only for now — the queue itself is
  // coming soon. Tapping it says so, instead of pretending to match.
  if (t.hasAttribute('data-pvp-matchmaking')) { pvpUi.matchmakingNote = true; render(); return; }
  if (t.hasAttribute('data-pvp-create-challenge')) {
    const need = pvpUi.format === '1v1' ? 1 : 2;
    if (pvpUi.picks.length !== need) { alert(`Pick ${need} Oracle${need > 1 ? 's' : ''} for a ${pvpUi.format} battle first.`); return; }
    if (pvpUi.wager > 0 && state.lucre < pvpUi.wager) { alert(`You hold ${state.lucre} Lucre — you must hold at least the ${pvpUi.wager} Lucre wager to start. Fight for 0, or check in tomorrow.`); return; }
    const nameInput = document.querySelector('[data-challenge-name]');
    const toName = (nameInput?.value || '').trim() || 'a friend';
    const id = `ch-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
    const challengerOracles = pvpUi.picks.map((oid) => {
      const o = state.oracles.find((x) => x.id === oid);
      return o ? JSON.parse(JSON.stringify(o)) : null;
    }).filter(Boolean);
    state.challenges.push({
      id, format: pvpUi.format, wager: pvpUi.wager, toName, fromName: 'You',
      challengerOracles, createdAt: Date.now(), status: 'waiting',
      link: `${location.origin}${location.pathname}#/pvp?challenge=${id}`,
    });
    save(); render(); return;
  }
  if (t.dataset.pvpCopyLink) {
    const c = state.challenges.find((x) => x.id === t.dataset.pvpCopyLink);
    if (c && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(c.link).catch(() => { /* clipboard unavailable — the link is shown in full above */ });
    }
    return;
  }
  if (t.dataset.pvpCancelChallenge) {
    const c = state.challenges.find((x) => x.id === t.dataset.pvpCancelChallenge);
    if (c) { c.status = 'cancelled'; save(); render(); }
    return;
  }
  if (t.dataset.pvpAcceptChallenge) {
    const c = state.challenges.find((x) => x.id === t.dataset.pvpAcceptChallenge);
    if (!c) return;
    const need = c.format === '1v1' ? 1 : 2;
    if (pvpUi.picks.length !== need) { alert(`Pick ${need} Oracle${need > 1 ? 's' : ''} from your party first — the challenge is ${c.format}.`); return; }
    if (c.wager > 0 && state.lucre < c.wager) { alert(`You hold ${state.lucre} Lucre — you must hold at least the ${c.wager} Lucre wager to accept.`); return; }
    if (pvpUi.picks.some((id) => c.challengerOracles.some((o) => o.id === id))) { alert('One of your picks is already fighting on the challenger side of this challenge — pick different Oracles.'); return; }
    pvpUi.format = c.format;
    c.status = 'accepted';
    save();
    history.replaceState(null, '', '#/pvp');
    if (startBattle(pvpUi.picks, c.challengerOracles, { kind: 'challenge', format: c.format, wager: c.wager, foeName: c.fromName || 'Challenger', challengeId: c.id })) render();
    return;
  }
  if (t.dataset.pvpDeclineChallenge) {
    const c = state.challenges.find((x) => x.id === t.dataset.pvpDeclineChallenge);
    if (c) { c.status = 'declined'; save(); }
    history.replaceState(null, '', '#/pvp');
    render(); return;
  }
  if (t.hasAttribute('data-pvp-back')) {
    activeBattle = null; battleMeta = null; battleChoices = {}; battleResult = null;
    render(); return;
  }
  if (t.hasAttribute('data-pvp-rematch-bot')) {
    const need = pvpUi.format === '1v1' ? 1 : 2;
    if (pvpUi.picks.length !== need) { activeBattle = null; battleMeta = null; battleResult = null; render(); return; }
    const lead = state.oracles.find((o) => o.id === pvpUi.picks[0]);
    battleResult = null;
    const foeParty = botPartyFor(lead ? lead.level : 1, pvpUi.format);
    if (startBattle(pvpUi.picks, foeParty, { kind: 'bot', format: pvpUi.format, wager: 0, foeName: 'Practice Bot', difficulty: pvpUi.difficulty })) render();
    return;
  }
  if (t.hasAttribute('data-pvp-forfeit')) {
    if (activeBattle && activeBattle.status === 'active') {
      activeBattle.winner = 1;
      activeBattle.status = 'finished';
      activeBattle.log.push({ type: 'battle-end', winner: 1 });
      finishBattle();
      render();
    }
    return;
  }
  if (t.dataset.battleMove && t.dataset.battleSlot !== undefined) {
    if (!activeBattle || activeBattle.status !== 'active') return;
    const slot = Number(t.dataset.battleSlot);
    battleChoices[slot] = t.dataset.battleMove;
    const mySide = activeBattle.sides[0];
    const allChosen = mySide.active.every((_, s) => battleChoices[s]);
    if (allChosen) resolveRound();
    else render();
    return;
  }
  // --- Ranch ---
  if (t.dataset.ranchDrop && t.dataset.ranchPartner) {
    const oracle = state.oracles.find((o) => o.id === t.dataset.ranchDrop);
    const partner = ranchSampleOracles().find((s) => s.id === t.dataset.ranchPartner);
    if (!oracle || !partner) return;
    const now = Date.now();
    state.ranch.dropoffs.push({
      oracleId: oracle.id,
      droppedAtMs: now,
      lastSettledAtMs: now,
      partner: { oracleId: partner.id, speciesId: partner.speciesId, name: partner.name, type: partner.type, attitude: partner.attitude },
      familiarity: {},
    });
    // While at the Ranch the Oracle is out of the party — it can't battle
    // until picked up (doc §9).
    state.party = state.party.filter((id) => id !== oracle.id);
    // A Ranch encounter registers the species as seen in the Dex (doc §12).
    state.dex = registerSight(state.dex, partner.speciesId, 'ranch');
    syncDex(partner.speciesId, 'sight');
    lastRanchNote = `${oracleDisplayName(oracle)} was dropped off at the Ranch with ${partner.name}. The timer is running — CHR, Familiarity, and EXP accrue by the full hour.`;
    save(); render(); return;
  }
  if (t.dataset.ranchPickup) {
    const drop = ranchDropoffFor(t.dataset.ranchPickup);
    if (!drop) return;
    settleRanch();
    state.ranch.dropoffs = state.ranch.dropoffs.filter((d) => d.oracleId !== drop.oracleId);
    const oracle = state.oracles.find((o) => o.id === drop.oracleId);
    if (oracle) {
      if (state.party.length < MAX_PARTY && !state.party.includes(oracle.id)) state.party.push(oracle.id);
      else if (state.party.length >= MAX_PARTY) lastRanchNote = `${oracleDisplayName(oracle)} is back from the Ranch and waiting in your collection box — your party of ${MAX_PARTY} is full.`;
    }
    save(); render(); return;
  }
  // Ranch field actions (Dec 6, 2026). Feed and Play use the same care
  // system as Inspect (+5 Happiness, 3-hour cooldown). There is no feed
  // item in the Bag yet — Feed is wired to that care path and the card says
  // so plainly; Chris to confirm what Oracles eat.
  if (t.dataset.ranchFeed) {
    const msg = doCare(t.dataset.ranchFeed, 'feed');
    if (msg) { lastRanchNote = msg; render(); }
    return;
  }
  if (t.dataset.ranchPlay) {
    const msg = doCare(t.dataset.ranchPlay, 'play');
    if (msg) {
      lastRanchNote = msg;
      render();
      // A little play bounce on the field sprite.
      const img = document.querySelector(`[data-ranch-field-oracle="${t.dataset.ranchPlay}"] .oracle-sprite__img`);
      if (img && !animationsReduced()) {
        img.classList.add('ranch-play-bounce');
        setTimeout(() => img.classList.remove('ranch-play-bounce'), 950);
      }
    }
    return;
  }
  if (t.hasAttribute('data-ranch-add')) {
    lastRanchNote = 'Pick an Oracle below to drop off at the Ranch — choose who it spends time with.';
    render();
    const picker = document.getElementById('ranchDropoffPicker');
    const grid = document.getElementById('ranchDropoffGrid');
    if (picker) picker.scrollIntoView({ behavior: animationsReduced() ? 'auto' : 'smooth', block: 'start' });
    if (grid) {
      grid.classList.add('ranch-picker--flash');
      setTimeout(() => grid.classList.remove('ranch-picker--flash'), 2000);
    }
    return;
  }
  if (t.dataset.ranchGiveaway) {
    const o = state.oracles.find((x) => x.id === t.dataset.ranchGiveaway);
    if (!o) return;
    const name = o.nickname || o.name;
    if (!confirm(`Give away ${name}? This picks it up from the Ranch and takes you to Trade & Sell, where you list it for sale or offer it in a swap. Nothing is final until you confirm the listing there.`)) return;
    // Give away = pick up from the Ranch, then list it (the existing
    // Trade & Sell path — Ranch'd Oracles can't be listed while dropped off).
    const drop = ranchDropoffFor(o.id);
    if (drop) {
      settleRanch();
      state.ranch.dropoffs = state.ranch.dropoffs.filter((d) => d.oracleId !== o.id);
      if (state.party.length < MAX_PARTY && !state.party.includes(o.id)) state.party.push(o.id);
    }
    tradeUi.listingOracleId = o.id;
    tradeMessage = `${name} is picked up from the Ranch and ready to give away — list it for sale below, or offer it in a swap.`;
    save();
    location.hash = '#/trade'; // hashchange opens the Trade overlay
    return;
  }
  // --- Mall ---
  if (t.dataset.mallShop !== undefined) {
    mallUi.shop = t.dataset.mallShop || null;
    mallMessage = '';
    render(); return;
  }
  if (t.dataset.mallBuy) {
    // Guests can look around the Mall but cannot buy (Dec 6, 2026) — Chris's
    // exact words, no paraphrase.
    if (guestGuard()) { save(); render(); return; }
    const item = getMallItem(t.dataset.mallBuy);
    const res = buyCosmetic(state.mall, state.lucre, t.dataset.mallBuy);
    if (res.ok) {
      state.mall = res.mall;
      state.lucre = res.lucre;
      mallMessage = `Bought ${item.name} for ${item.priceLucre} Lucre — it is yours now. Equip it from the shop or your wardrobe below. (Cosmetics are visual only — no stat, move, or battle effect.)`;
    } else if (res.reason === 'not-enough-lucre') {
      mallMessage = `Not enough Lucre for ${item ? item.name : 'that item'} — it costs ${item ? item.priceLucre : '?'} Lucre and you hold ${state.lucre}. Check in daily to build your stash.`;
    } else if (res.reason === 'already-owned') {
      mallMessage = `You already own ${item ? item.name : 'that item'} — bought items stay yours.`;
    } else if (res.reason === 'locked-shop') {
      mallMessage = 'That shop is locked — its doors are shut until the later weapons/armor patch. Nothing from it can be bought.';
    } else {
      mallMessage = 'That item is not on sale here.';
    }
    save(); render(); return;
  }
  if (t.dataset.mallEquip) {
    if (guestGuard()) { save(); render(); return; }
    const item = getMallItem(t.dataset.mallEquip);
    const select = document.querySelector(`[data-mall-equip-select="${t.dataset.mallEquip}"]`);
    const oracleId = select?.value || null;
    const res = equipCosmetic(state.mall, t.dataset.mallEquip, oracleId);
    if (res.ok) {
      state.mall = res.mall;
      const wearer = oracleId ? state.oracles.find((o) => o.id === oracleId) : null;
      mallMessage = item && ['frame', 'background'].includes(item.slot)
        ? `${item.name} equipped — account-wide, it dresses every picture you show.`
        : `${item ? item.name : 'Item'} equipped on ${wearer ? (wearer.nickname || wearer.name) : 'your Oracle'} — free, and swappable any time.`;
    } else if (res.reason === 'needs-oracle') {
      mallMessage = 'Pick an Oracle to dress first.';
    } else if (res.reason === 'not-owned') {
      mallMessage = 'Buy it first — you can only equip what you own.';
    } else if (res.reason === 'locked-shop') {
      mallMessage = 'That shop is locked — nothing from it can be equipped before the later patch.';
    } else {
      mallMessage = 'That item cannot be equipped.';
    }
    save(); render(); return;
  }
  if (t.dataset.mallUnequip) {
    if (guestGuard()) { save(); render(); return; }
    const item = getMallItem(t.dataset.mallUnequip);
    const oracleId = t.dataset.mallOracle || null;
    const res = unequipCosmetic(state.mall, item ? item.slot : '', oracleId);
    if (res.ok) {
      state.mall = res.mall;
      mallMessage = `${item ? item.name : 'Item'} unequipped — it stays in your wardrobe, never resold for Lucre.`;
    } else {
      mallMessage = 'That item is not equipped.';
    }
    save(); render(); return;
  }
  // --- Trade & Sell ---
  // Guests can look at the market, but listing or offering a swap is
  // selling/claiming — it needs an account (Dec 6, 2026, Chris's exact words).
  if (t.hasAttribute('data-trade-create-listing')) {
    if (!deviceId()) { tradeMessage = GUEST_PROMPT; render(); return; }
    const oracleSel = document.querySelector('[data-trade-oracle]');
    const priceInput = document.querySelector('[data-trade-price]');
    const currencySel = document.querySelector('[data-trade-currency]');
    const res = createListing(state.trade.listings, {
      oracleId: oracleSel?.value || '',
      price: priceInput?.value || '',
      currency: currencySel?.value || '',
    });
    if (res.ok) {
      state.trade.listings = res.listings;
      tradeUi.listingOracleId = ''; // the give-away pick is spent once listed
      const o = state.oracles.find((x) => x.id === res.listing.oracleId);
      const name = o ? (o.nickname || o.name) : 'Oracle';
      tradeMessage = res.listing.currency === 'Lucre'
        ? `${name} listed for ${res.listing.price} Lucre — No fee — Lucre sale, you receive the full ${res.listing.sellerReceives} Lucre on sale. (Local stand-in: no Lucre moves here yet.)`
        : `${name} listed for $${res.listing.price.toFixed(2)} ${res.listing.currency} — 6% platform fee $${res.listing.fee.toFixed(2)}, you receive $${res.listing.sellerReceives.toFixed(2)} on sale. (Local stand-in: no real money moves here.)`;
    } else if (res.reason === 'bad-price') {
      tradeMessage = 'Give the listing a real price above $0 — whole Lucre for a Lucre sale, or dollars and cents for PayPal / Cash App.';
    } else {
      tradeMessage = 'That listing could not be created — check the price and the payment method (PayPal, Cash App, or Lucre).';
    }
    save(); render(); return;
  }
  if (t.dataset.tradeCancelListing) {
    const res = cancelListing(state.trade.listings, t.dataset.tradeCancelListing);
    if (res.ok) { state.trade.listings = res.listings; tradeMessage = 'Listing cancelled — the Oracle stays in your collection.'; }
    save(); render(); return;
  }
  if (t.dataset.tradeMarkSold) {
    const res = markListingSold(state.trade.listings, t.dataset.tradeMarkSold);
    if (res.ok) {
      state.trade.listings = res.listings;
      const removed = removeOracleFromCollection(res.listing.oracleId);
      tradeMessage = removed
        ? res.listing.currency === 'Lucre'
          ? `${removed.nickname || removed.name} is sold for ${res.listing.price} Lucre — you receive the full ${res.listing.sellerReceives} Lucre, no fee. It has left your collection (and stays in your Dex as previously-owned). Local stand-in: no Lucre moved yet.`
          : `${removed.nickname || removed.name} is sold — it has left your collection (and stays in your Dex as previously-owned). Local stand-in: no real money moved.`
        : 'Listing marked sold.';
    }
    save(); render(); return;
  }
  if (t.dataset.tradeOfferSwap) {
    if (!deviceId()) { tradeMessage = GUEST_PROMPT; render(); return; }
    const traderName = t.dataset.tradeOfferSwap;
    const select = document.querySelector(`[data-trade-swap-oracle="${traderName}"]`);
    const myOracleId = select?.value || '';
    const res = createSwapOffer(state.trade.swaps, {
      myOracleId,
      counterpartyName: traderName,
      counterpartyOracleId: t.dataset.tradeCounterparty,
      counterpartySpeciesId: t.dataset.tradeSpecies,
    }, tradeGuards());
    if (res.ok) {
      state.trade.swaps = res.swaps;
      tradeMessage = `Swap offered to ${traderName} (sample trader) — your Oracle for their ${getSpecies(res.offer.counterpartySpeciesId)?.name || 'Oracle'}. No fee on swaps. (Local stand-in: accept it below to complete the swap.)`;
    } else if (res.reason === 'at-ranch') {
      tradeMessage = 'That Oracle is at the Ranch — pick it up before offering it in a swap.';
    } else if (res.reason === 'in-battle') {
      tradeMessage = 'That Oracle is in an active battle — finish the fight before offering it in a swap.';
    } else if (res.reason === 'same-oracle-both-sides') {
      tradeMessage = 'One Oracle can never be on both sides of a swap.';
    } else {
      tradeMessage = 'That swap could not be offered.';
    }
    save(); render(); return;
  }
  if (t.dataset.tradeAcceptSwap) {
    if (!deviceId()) { tradeMessage = GUEST_PROMPT; render(); return; }
    const offer = state.trade.swaps.find((s) => s.id === t.dataset.tradeAcceptSwap);
    if (!offer) return;
    const guard = validateSwap(offer.myOracleId, offer.counterpartyOracleId, tradeGuards());
    if (!guard.ok) {
      tradeMessage = guard.reason === 'at-ranch'
        ? 'Your Oracle is at the Ranch now — pick it up before accepting this swap.'
        : guard.reason === 'in-battle'
          ? 'Your Oracle is in an active battle — finish the fight before accepting this swap.'
          : 'This swap can no longer be accepted.';
      render(); return;
    }
    const res = acceptSwapOffer(state.trade.swaps, offer.id);
    if (res.ok) {
      state.trade.swaps = res.swaps;
      const mine = removeOracleFromCollection(offer.myOracleId);
      const trader = SAMPLE_TRADERS.find((x) => x.name === offer.counterpartyName);
      const gained = createOracleInstance(offer.counterpartySpeciesId, {
        level: trader?.oracle.level || 1, attitude: trader?.oracle.attitude || 'Brave',
      });
      state.oracles.push(gained);
      if (state.party.length < MAX_PARTY) state.party.push(gained.id);
      state.dex = setOwned(state.dex, offer.counterpartySpeciesId, true);
      tradeMessage = `Swap complete — ${mine ? (mine.nickname || mine.name) : 'your Oracle'} went to ${offer.counterpartyName}, and their ${gained.name} (Lv ${gained.level}) joined your collection. No fee on swaps. (Sample trader — real-user swaps land with accounts.)`;
    }
    save(); render(); return;
  }
  if (t.dataset.tradeDeclineSwap) {
    const res = declineSwapOffer(state.trade.swaps, t.dataset.tradeDeclineSwap);
    if (res.ok) { state.trade.swaps = res.swaps; tradeMessage = 'Swap declined — both Oracles stay where they are.'; }
    save(); render(); return;
  }
  if (t.dataset.tradeCancelSwap) {
    const res = cancelSwapOffer(state.trade.swaps, t.dataset.tradeCancelSwap);
    if (res.ok) { state.trade.swaps = res.swaps; tradeMessage = 'Swap offer cancelled — both Oracles stay where they are.'; }
    save(); render(); return;
  }
  if (t.dataset.optionToggle) {
    const key = t.dataset.optionToggle;
    state.options[key] = !state.options[key];
    save(); render(); syncAreaMusic(); return;
  }
  if (t.dataset.optionAnimations) {
    state.options.animations = t.dataset.optionAnimations;
    save(); render(); return;
  }
  if (t.hasAttribute('data-helper-toggle')) {
    state.helperOptIn = !state.helperOptIn;
    save(); render(); return;
  }
  if (t.hasAttribute('data-helper-ask')) {
    const note = $('#helperNote');
    if (note) {
      note.textContent = state.helperOptIn
        ? 'Helper is on, but the helper itself is not built in this phase — it will arrange your profile when it lands in a later phase. No AI runs yet.'
        : 'The helper is off by default. Turn it on and your Oracle will arrange your profile for you when the helper lands — it only ever learns from what you do and what you train it for.';
    }
    return;
  }
  if (t.hasAttribute('data-tour-next')) {
    const step = state.tutorialStep || 0;
    if (step >= TOUR_STOPS.length - 1) {
      state.tutorialActive = false;
      state.tutorialSeen = true;
      save();
      // Tour finished — back to the Sanctuary greeting.
      history.pushState(null, '', '#/');
      currentRoute = null;
      overlayOpen = false;
    } else {
      state.tutorialStep = step + 1;
      save();
      // The tour walks into each area's overlay in turn (Dec 6, 2026).
      const nextStop = TOUR_STOPS[state.tutorialStep];
      const target = '#/' + nextStop.route;
      if (location.hash !== target) { location.hash = target; return; } // hashchange renders
    }
    render();
    return;
  }
  if (t.hasAttribute('data-tour-skip')) {
    state.tutorialActive = false;
    state.tutorialSeen = true;
    save();
    history.pushState(null, '', '#/');
    currentRoute = null;
    overlayOpen = false;
    render();
    return;
  }
});

window.addEventListener('hashchange', () => onRouteChange(true));

// Expose the action counter so other pages can count site actions
// toward the hatch later (doc §8: any 10 site actions).
window.RCROracles = {
  recordAction,
  getState: () => state,
  getBattle: () => (activeBattle ? { battle: activeBattle, meta: battleMeta, result: battleResult } : null),
  storageKey: STORAGE_KEY,
  reset() { LocalStorageAdapter.clear(); state = loadOrCreate(LocalStorageAdapter); ensureFirstEgg(); render(); },
  // Dev hooks for local verification only (documented in the build log).
  // They seed test data so a full battle / Ranch / Dex flow can be checked
  // without waiting hours or hatching dozens of eggs. Never used by the UI.
  dev: {
    // Hatch/seed an Oracle of any species straight into the collection.
    // e.g. dev.seedOracle('dawnlet') — a powerful Oracle (1 move / 1 turn).
    seedOracle(speciesId, opts = {}) {
      const oracle = createOracleInstance(speciesId, {
        level: opts.level || 1, attitude: opts.attitude || 'Brave',
        isShiny: !!opts.isShiny, palette: opts.palette,
      });
      state.oracles.push(oracle);
      if (state.party.length < MAX_PARTY) state.party.push(oracle.id);
      if (!state.partnerId) state.partnerId = oracle.id;
      state.dex = setOwned(state.dex, speciesId, true);
      save(); render();
      return oracle;
    },
    setLucre(n) { state.lucre = Math.max(0, Math.round(n)); save(); render(); return state.lucre; },
    addActions(n) { for (let i = 0; i < n; i++) recordAction('dev'); return state.actionCount; },
    // Set an owned Oracle's HP (local verification: force a KO in a 2v2).
    setHp(oracleId, hp) {
      const o = state.oracles.find((x) => x.id === oracleId);
      if (!o) return false;
      o.hp = Math.max(1, Math.min(o.maxHp, hp));
      save(); render();
      return true;
    },
    seedRanchHours(oracleId, hours) {
      const drop = ranchDropoffFor(oracleId);
      if (!drop) return false;
      const ms = hours * 3600000;
      drop.droppedAtMs -= ms;
      drop.lastSettledAtMs -= ms;
      save(); render();
      return true;
    },
  },
};

// Area music (Dec 6, 2026): Chris's three Suno loops, cleaned + looped.
// One track per area, only one plays at a time, only when the Options music
// toggle is ON. Lobby ("Creature Ranch Hub") is the Sanctuary default —
// Hatchery, My Oracles, Bag, PvP, Dex, Trade, Options. Ranch
// ("Ranch of Discovery") takes over on the Ranch route; Mall
// ("Sunny Town Square") takes over on the Mall route. render() calls this
// on every route change, so entering/leaving an area switches the track.
// Browsers block sound until the user interacts, so the first tap/click on
// the page starts it; the toggle pauses/resumes it after that.
function syncAreaMusic() {
  const targetId = currentRoute === 'ranch' ? 'ranchMusic'
    : currentRoute === 'mall' ? 'mallMusic'
    : 'lobbyMusic';
  const wantPlay = shouldPlayMusic(state.options);
  ['ranchMusic', 'mallMusic', 'lobbyMusic'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (id === targetId && wantPlay) {
      if (el.paused) {
        const p = el.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } else if (!el.paused) {
      el.pause();
    }
  });
}
document.addEventListener('pointerdown', function areaMusicFirstTouch() {
  syncAreaMusic();
}, { once: true });

// Boot: no hash = the Sanctuary greeting, no overlay. A route hash (a link
// like oracle.html#/ranch) opens that area's overlay straight away.
currentRoute = routeFromHash();
overlayOpen = !!currentRoute;
// Tour follows the boot route too (Dec 6, 2026 fix): a hard reload straight
// into an area sets currentRoute directly, bypassing onRouteChange, so the
// tour would otherwise sit on the Hatchery card.
if (state.tutorialActive && currentRoute) {
  const bootIdx = TOUR_STOPS.findIndex((s) => s.route === currentRoute);
  if (bootIdx > (state.tutorialStep || 0)) { state.tutorialStep = bootIdx; save(); }
}
render();
syncAreaMusic();
