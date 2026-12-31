// Aeons — Sanctuary UI (Phase 1 pages). PRESENTATION ONLY.
// All game rules come from the pure modules (data/*, engine, ranch, dex,
// bag, hatchery, state, options). This file only renders state and calls
// module functions. No game-rule numbers are hardcoded here — counts,
// rates, defaults and text that is a rule are read from the modules.
// Aeons are called Aeons, not AI. The profile helper is opt-in, OFF
// by default, and is NOT built in this phase (placeholder only).
// Source: oracles-battle-system-design.md v7.

import { STORAGE_KEY, MAX_EGG_SLOTS, MAX_PARTY, LocalStorageAdapter, loadOrCreate } from './state.js';
import { createEgg, hatchProgress, rockingSpeed, hatchEgg, ACTIONS_TO_HATCH } from './hatchery.js';
import {
  createOracleInstance, maxHpFor, spPoolFor, expForLevel, availableMoves, affordableMoves,
  LEVEL_CAP, createBattle, takeTurn, streakBonusFor, isPowerfulOracle, tempMovesFor, applyExp,
  applyInfatuation,
applyConsumableEffect } from './engine.js';
import { BAG_MAX_SLOTS, ITEM_DEFS, CONSUMABLES, consumableEffect, slotsUsed, useItem, removeItem, addItem } from './bag.js';
import { DEFAULT_OPTIONS, isReducedAnimations, shouldPlayMusic, musicVolume, shouldShowCompanion, reduceFlashing, describeAnimationMode, shinyPresentation } from './options.js?v=dec30sweep1';
import { WREN_LINES, wrenLine } from './data/wren.js';
import { SPECIES, SKILL_STAT, getSpecies } from './data/species.js';
import { getAttitude } from './data/attitudes.js';
import { getMovesForSpecies, getMoveById, NUDGE, knownMovesForLevel } from './data/moves.js';
import { weaknessesOf, perfectOppositeOf, effectiveness } from './data/types.js';
import { DISC_ITEM_ID, podUsed, podCapacity, attemptCapture, normalizePod, nextPodUpgrade, upgradePod } from './capture.js';
import { mountExplore, GYM_REWARDS, RESEARCH_TIERS, researchTierFor, NPCS } from './explore.js';
import { lucrePayout, teamReward, rollFloppyDrop, evolveInLab, evolutionFor, FLOPPY_DISCS } from './battle-rules.js';
import { setOwned, registerSight, recordBattle, entryTier, entrySymbol } from './dex.js';
import { TIER_SYMBOLS, TIER_LABELS } from './data/compatibility.js';
import { MALL_SHOPS, itemsForShop, getMallItem, SLOT_LABELS } from './data/mall.js';
import { createMallState, buyCosmetic, buyBagItem, sellBagItem, buyTrainerClothing, ownsTrainerStyle, equipCosmetic, unequipCosmetic, equippedFor, isEquipped, ownsItem, isShopLocked } from './mall.js';
import { mallItemIcon, mallShopSceneSvg, heavyMetalFaceDiagram, budPortraitSvg } from './mall-icons.js';
import { createAvatarState, avatarSvg, avatarEditorHtml, avatarEnlargeHtml, ownsStyle, ownsPiercing, isAvatarDone, DEFAULT_AVATAR, AVATAR_PRESETS, AVATAR_PARTS, HAIR_COLORS, SKIN_TONES, EYE_COLORS, ICONIC_SETS, PRESET_KEEP_FIELDS } from './avatar.js';
import { PLATFORM_FEE_RATE, SALE_CURRENCIES, feeFor, sellerReceives, SAMPLE_TRADERS, sampleCounterpartyId, createTradeState, createListing, cancelListing, markListingSold, validateSwap, createSwapOffer, acceptSwapOffer, declineSwapOffer, cancelSwapOffer } from './trade.js';
import { MALL_WALKIN_DEFS_SVG, MALL_WALKIN_SCENES, MALL_SHOP_SIGNS, MALL_LOCKED_NOTES, mallFacadeSvg } from './mall-walkin-scenes.js';
import { shouldPlayIntro, playFirstHatchIntro, hasSeenIntro, reducedMotionActive, INTRO_PLAYER_CSS, INTRO_VIDEO_DEFAULT_URL } from './intro-player.js';
import { MUTATION_COST_LUCRE, MUTATION_CHANCE, normalizeMutationLab, parentCooldownRemaining, formatCooldown, previewFusion, validateFusion, fuseBreachlings } from './mutation-lab.js';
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
if (typeof state.botWins !== 'number') state.botWins = 0;
if (typeof state.welcomeSeen !== 'boolean') state.welcomeSeen = false;
if (!Array.isArray(state.celebratedLv10)) state.celebratedLv10 = [];
normalizePod(state); // pod starts at 3, free upgrade once, then 50 Lucre; legacy saves grandfathered
if (!state.gym || typeof state.gym.minervaCleared !== 'boolean') state.gym = { minervaCleared: false };
if (typeof state.displayOracleId !== 'string') state.displayOracleId = null; // Aeon shown on the profile page (chosen in My Aeons)
if (state.avatar === undefined) state.avatar = null; // player trainer avatar (avatar.js) — null = default
if (!state.dex) state.dex = {};
if (!state.care) state.care = {}; // { [oracleId]: { feed: ms, play: ms, rest: ms } }
state.mutationLab = normalizeMutationLab(state.mutationLab); // Mutation Lab (Dec 13, 2026)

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
// Care cooldown: 3 hours per kind per Aeon, client-side. The number comes
// from the server (functions/api/oracles.js CARE_COOLDOWN_MS); the server
// enforces the same 3 hours, so a forged client tap still cannot farm care.
const CARE_COOLDOWN_MS = 3 * 60 * 60 * 1000;
const CARE_HAPPINESS_GAIN = 5; // matches the API's CARE_HAPPINESS_GAIN (Phase 1 gave +1 — aligned in Phase 2)
let careMessage = '';
let eggCareNote = ''; // one-line response shown after an egg care tap (rock/sing/warm)

// Practice-bot roster (placeholder, build log): the 5 species the bot draws
// from. Chris picks the final 5. Difficulty level offsets are placeholder
// tuning: easy −2, normal +0, hard +2 vs the player's lead Aeon's level.
const BOT_ROSTER = ['boulderbit', 'bloopfin', 'sparkit', 'cindercub', 'wisplet'];
const BOT_DIFFICULTIES = { easy: { label: 'Easy', levelOffset: -2 }, normal: { label: 'Normal', levelOffset: 0 }, hard: { label: 'Hard', levelOffset: 2 } };
const WAGER_DEFAULT = 2;

let activeBattle = null; // engine battle state (createBattle/takeTurn)
let battleMeta = null; // { kind: 'bot'|'challenge'|'quick', format, wager, foeName, difficulty, challengeId }
let battleChoices = {}; // { [playerActiveSlot]: moveId }
let battleResult = null; // finished-battle summary for the win/loss screen
let pvpUi = { format: '1v1', picks: [], wager: WAGER_DEFAULT, difficulty: 'normal', quickState: null, challengeName: '', matchmakingNote: false };
let battleUi = { panel: 'moves' }; // 'moves' | 'bag' | 'switch' — which sub-panel the wooden battle menu shows
let heldItemNote = ''; // one-line confirmation after an equip/unequip (My Aeons)
let bagNote = ''; // one-line confirmation after equipping from the Bag
let battleNotice = ''; // one-line note inside the battle view (e.g. item-use result, "no usable items")
let battleAnim = null; // { oracleId, anim } — one-shot attack animation for the current round
let battleHit = null; // { oracleId, damage } — defender reaction + damage number for the current round
let battleTypeFx = null; // { oracleId, type } — the move's type effect on the defender (Ruby rule, Dec 6, 2026)
let battleNumsPrev = {}; // oracleId -> { hp, sp } — previous displayed values, so the numbers tick down in sync with the bars (Ruby rule)
let battleHeal = null; // { oracleId, healed } — heal number for the current round
let battleThrowIn = new Set(); // oracle ids that were just sent out (throw-in animation)
let battleThrowInAt = 0;
let fanfarePlayedFor = null; // battleResult object the win fanfare already played for (play once)

// Trainers (bot battles) — trainers.js is built by a parallel subagent, so
// load it dynamically and fall back to no trainer if it hasn't landed yet
// (a missing module must never break the page).
let trainersModule = null;
try {
  import('./trainers.js').then((m) => { trainersModule = m; }).catch(() => { trainersModule = null; });
} catch { trainersModule = null; }

// Player avatar — avatar.js is built in parallel by another agent, so load
// it dynamically too. If it hasn't landed yet, the player side shows a
// simple default silhouette in that spot (same size, same bob) instead of
// breaking the page.
let avatarModule = null;
try {
  import('./avatar.js').then((m) => { avatarModule = m; }).catch(() => { avatarModule = null; });
} catch { avatarModule = null; }
// Simple chibi silhouette stand-ins (same 64×96 viewBox as the real avatar).
const PLAYER_AVATAR_FALLBACK_SVG = `<svg viewBox="0 0 64 96" aria-hidden="true"><circle cx="32" cy="29" r="16.5" fill="#e8c9a0"/><path d="M16 28 Q15 12 32 11 Q49 12 48 28 Q48 19 32 18 Q16 19 16 28 Z" fill="#6b4f2a"/><circle cx="25" cy="31" r="2" fill="#20203a"/><circle cx="39" cy="31" r="2" fill="#20203a"/><rect x="19" y="50" width="26" height="19" rx="5" fill="#5b7a3a"/><rect x="22" y="69" width="8" height="16" fill="#3a4a6b"/><rect x="34" y="69" width="8" height="16" fill="#3a4a6b"/><ellipse cx="26" cy="87" rx="7" ry="3.5" fill="#7a2e1d"/><ellipse cx="38" cy="87" rx="7" ry="3.5" fill="#7a2e1d"/></svg>`;
const PLAYER_AVATAR_BACK_FALLBACK_SVG = `<svg viewBox="0 0 64 96" aria-hidden="true"><circle cx="32" cy="29" r="16.5" fill="#6b4f2a"/><rect x="19" y="50" width="26" height="19" rx="5" fill="#5b7a3a"/><rect x="22" y="69" width="8" height="16" fill="#3a4a6b"/><rect x="34" y="69" width="8" height="16" fill="#3a4a6b"/><ellipse cx="26" cy="87" rx="7" ry="3.5" fill="#7a2e1d"/><ellipse cx="38" cy="87" rx="7" ry="3.5" fill="#7a2e1d"/></svg>`;
function playerAvatarSvg() {
  try {
    if (avatarModule?.avatarSvg) {
      const avatar = state.avatar || avatarModule.DEFAULT_AVATAR;
      return avatarModule.avatarSvg(avatar);
    }
  } catch { /* fall through to the silhouette */ }
  return PLAYER_AVATAR_FALLBACK_SVG;
}
// Back view for the battle screen (Dec 6, 2026): Pokemon-style, the
// player's trainer is seen from behind, up close, like the 8/16-bit
// trainer back sprites. Opponent trainers keep the front view.
function playerAvatarBackSvg() {
  try {
    if (avatarModule?.avatarBackSvg) {
      const avatar = state.avatar || avatarModule.DEFAULT_AVATAR;
      return avatarModule.avatarBackSvg(avatar);
    }
  } catch { /* fall through to the silhouette */ }
  return PLAYER_AVATAR_BACK_FALLBACK_SVG;
}
let mallUi = { shop: null }; // null = shop list, otherwise a shop id
// --- Heavy Metal kiosk state (Dec 6, 2026) ---
// Bud's mood while you are in the kiosk: 'greet' (the welcome line),
// 'scold' (you poked the fake option), 'confused' (2 seconds later, Bud
// scratching his chin). `timer` is the 2-second scold → confused hop.
let heavyMetalUi = { stage: 'greet', timer: null };
function budLineText() {
  if (heavyMetalUi.stage === 'scold') return 'dude can\'t you read? What the hell is your damage little person? Get back to battling poke.....er, I mean those digital monsters...';
  if (heavyMetalUi.stage === 'confused') return 'wait.....where am I and what show is this again?';
  return 'Welcome to heavy metal dude, can I put some metal in ya?';
}
let mallMessage = '';
let mallCelebrate = ''; // item name just bought — confetti-lite banner, cleared on shop change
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
  oracles: { label: 'My Aeons', blurb: 'Your party of three, and the collection box.', dressing: '✨', cls: 'scenery--oracles', arrival: 'Your Aeons are here, hopping and showing off — your party up top, the rest in the box below.' },
  bag: { label: 'Bag', blurb: 'Pots, eggs, and the mystery Common Candy.', dressing: '🎒', cls: 'scenery--bag', arrival: 'You unsling your Bag — pots, eggs, and one mystery candy rattle around inside.' },
  pvp: { label: 'PvP', blurb: 'The firewall arena — captured spirits test each other.', dressing: '⚔️', cls: 'scenery--pvp', arrival: 'The arena hums under your feet. Somewhere across the firewall, an opponent is waiting.' },
  dex: { label: 'Dex', blurb: 'The Digital Grimoire — every species you have seen.', dressing: '📖', cls: 'scenery--dex', arrival: 'Dusty pages, glowing runes — every species you have ever seen, written down.' },
  ranch: { label: 'Ranch', blurb: 'Open fields where Aeons play, socialize, and learn.', dressing: '🌾', cls: 'scenery--ranch', arrival: 'Open fields, a wooden fence, and Aeons playing in the sun — Wren’s Ranch, down below the Sanctuary.' },
  mall: { label: 'The Cosmetics Mall', blurb: 'A rain-slicked neon alley of little shops — cosmetics only.', dressing: '🏬', cls: 'scenery--mall', arrival: 'Rain on the cobbles, neon in the puddles — you have walked into the alley, and every shop is lit up.' },
  trade: { label: 'Trade & Sell', blurb: 'Pass a captured spirit to another user.', dressing: '🤝', cls: 'scenery--trade', arrival: 'A busy little market corner — Aeons change hands here, for Lucre or for real money.' },
  explore: { label: 'Explore — Lantern Hollow', blurb: 'Your room, your street, tall grass full of wild Aeons.', dressing: '🧭', cls: 'scenery--explore', arrival: 'Morning in Lantern Hollow. Your house, the Mall down the path, and grass that rustles like it knows your name.' },
  options: { label: 'Options', blurb: 'Music, animations, notifications — tune it all here.', dressing: '⚙️', cls: 'scenery--options', arrival: 'A quiet side room with all the dials — music, motion, and how your Aeon follows you.' },
  mutation: { label: 'Mutation Lab', blurb: 'Two Breachlings, one brand-new baby — parents keep living their lives.', dressing: '🧬', cls: 'scenery--mutation', arrival: 'Warm glass tanks bubble softly. Two parents, one new little life — nobody gets consumed, everybody rests after.' },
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
  <h2>The Breachlings Mall</h2>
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
      <p class="muted">Walking into the Mall… tap the scene to walk faster.</p>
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
  playFirstHatchIntro({ volume: musicVolume(state.options) }); // not awaited — hatch shows underneath
}

// Ranch field mood (Dec 6, 2026) — derived from EXISTING fields only:
// happiness (0–100), HP, hours at the Ranch, time since last feed (the care
// log), and the levels of the other Aeons sharing the field. No new stats.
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
// Thought bubbles (Dec 6, 2026): every few seconds, staggered per Aeon,
// a small floating bubble pops up above one Ranch Aeon with an emotion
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
    // Field Aeons get bubbles, samples included (Dec 6, 2026 fix) — the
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

// Sample Ranch residents — placeholder stand-ins for other users' Aeons,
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
  { route: 'hatchery', title: 'Hatchery', desc: 'This is the Hatchery — it is for hatching your eggs and meeting your first Aeon.' },
  { route: 'oracles', title: 'My Aeons', desc: 'Your party of three, pinned at the top, with your collection box below — tap an Aeon to inspect it.' },
  { route: 'bag', title: 'Bag', desc: 'Your inventory — pots, eggs, and the mystery Common Candy, in 20 slots.' },
  { route: 'pvp', title: 'PvP', desc: 'Battles — challenge a friend, quick match, or practice against the bot.' },
  { route: 'dex', title: 'Dex', desc: 'The Digital Grimoire — the Aeon wiki of everything you have seen.' },
  { route: 'ranch', title: 'Ranch', desc: 'The Aeon Ranch — drop an Aeon off to play, socialize, and learn from other Aeons.' },
  { route: 'mall', title: 'Mall', desc: 'The Cosmetics Mall — capes, hats, and frames for Lucre, all cosmetic, all fair. A dressed-up Aeon fights exactly like a plain one.' },
  { route: 'trade', title: 'Trade & Sell', desc: 'Pass a captured spirit to another user — trade it, or sell it for Lucre (no fee) or real money (PayPal / Cash App, 6% platform fee).' },
  { route: 'options', title: 'Options', desc: 'Music, sound effects, animations, notifications, and the companion sprite — tune it all here.' },
];

// ---------------------------------------------------------------- rendering
const sectionEl = () => $('#oracleSection');
const noticeEl = () => $('#oracleNotice');
const companionEl = () => $('#oracleCompanion');

// Species art: a real pixel-art sprite per species when one exists. The
// letter glyph is the fallback until a species has its own sprite —
// no Aeon should ever be just a floating letter.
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

// opts.still: render the sprite with NO idle/move animation (battle field —
// Chris's rule: battle Aeons stand still except the throw-in and the attack).
function spriteHtml(oracle, size = 'md', opts = {}) {
  const species = oracle ? getSpecies(oracle.speciesId) : null;
  const shiny = oracle && oracle.isShiny;
  const pres = shinyPresentation(state.options);
  const reduced = animationsReduced() || opts.still;
  const letter = oracle ? esc((oracle.nickname || oracle.name || '?')[0]) : '🥚';
  const img = species && SPECIES_SPRITES[species.id];
  const move = img && !reduced ? spriteMoveFor(species.id) : null;
  const glyphHtml = img
    ? `<img class="oracle-sprite__img" src="${img}" alt="${esc(oracle.name)}" />`
    : `<span class="oracle-sprite__glyph" aria-hidden="true">${letter}</span>`;
  return `<div class="oracle-sprite oracle-sprite--${size} ${reduced ? 'oracle-sprite--still' : move ? 'oracle-move--' + move : 'oracle-idle'}" data-sprite="${oracle ? esc(oracle.speciesId) : 'egg'}" title="${oracle ? esc(oracle.name) : 'Aeon egg'}">
    ${glyphHtml}
    ${shiny ? `<span class="oracle-sprite__shiny ${pres.sparkles && !reduced ? 'oracle-sparkle' : 'oracle-sparkle--still'}" title="Shiny Aeon">★ SHINY</span>` : ''}
    ${oracle ? `<span class="oracle-sprite__type">${esc(oracle.type)}</span>` : ''}
  </div>`;
}

// Equipped cosmetics show on the Aeon's card, inspect view, and battle
// sprite area as text badges (placeholder sprite — no invented art).
// Cosmetics are visual only: a dressed-up Aeon fights exactly like a plain one.
function cosmeticBadgesHtml(oracle) {
  const eq = equippedFor(state.mall, oracle.id);
  const badges = [];
  if (eq.outfit) badges.push(`👗 ${eq.outfit.name}`);
  if (eq.accessory) badges.push(`🎀 ${eq.accessory.name}`);
  if (eq.treat) badges.push(`🍬 ${eq.treat.name}`);
  if (eq.frame) badges.push(`🖼 ${eq.frame.name}`);
  if (eq.background) badges.push(`🌄 ${eq.background.name}`);
  if (!badges.length) return '';
  return `<p class="cosmetic-badges" title="Cosmetics are visual only — a dressed-up Aeon fights exactly like a plain one.">${badges.map((b) => `<span class="pill">${esc(b)}</span>`).join(' ')}</p>`;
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
      <p><a href="#/oracles">My Aeons →</a></p>
    </div>`;
  } else if (state.waitingOracle) {
    el.innerHTML = `<div class="companion-card">
      <div class="companion-head">Your companion</div>
      ${spriteHtml(state.waitingOracle, 'sm')}
      <p><strong>${esc(state.waitingOracle.name)}</strong> is waiting in the Sanctuary.</p>
      <p class="companion-note">It asked to join you once — you can welcome it any time from the Hatchery.</p>
      <p><a href="#/hatchery">Hatchery →</a> · <a href="#/oracles">My Aeons →</a></p>
    </div>`;
  } else if (egg) {
    const p = hatchProgress(egg.actionsDone || 0);
    el.innerHTML = `<div class="companion-card">
      <div class="companion-head">Your companion</div>
      <div class="oracle-sprite oracle-sprite--sm ${animationsReduced() ? 'oracle-sprite--still' : 'oracle-idle'}" title="Aeon egg"><span class="oracle-sprite__glyph" aria-hidden="true">🥚</span></div>
      <p><strong>Your egg</strong> is still in its nest.</p>
      <p class="companion-note">${p.actionsDone}/${p.needed} actions — ${p.ready ? 'ready to hatch!' : 'keep using the site and it will hatch.'}</p>
      <p><a href="#/hatchery">Hatchery →</a></p>
    </div>`;
  } else {
    el.innerHTML = `<div class="companion-card"><div class="companion-head">Your companion</div>
      <p>No Aeon yet — your first egg is waiting in the <a href="#/hatchery">Hatchery</a>.</p>
      <p><a href="#/oracles">My Aeons →</a></p></div>`;
  }
}

function renderNotice() {
  const el = noticeEl();
  if (!el) return;
  if (state.pendingHatch && currentRoute !== 'hatchery') {
    el.innerHTML = `<p>🥚 Your egg hatched! A baby Aeon is waiting to meet you — <a href="#/hatchery">go to the Hatchery</a>.</p>`;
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
      ${last ? `<p><em>“not to worry I can fight my way and learn from other Aeons for new skill sets at the Ranch while socializing with other users' Aeons!”</em></p>` : ''}
      <p>
        <button class="btn" data-tour-next type="button">${last ? 'Finish the tour' : 'Next: ' + esc(TOUR_STOPS[step + 1].title)}</button>
        <button class="btn ghost" data-tour-skip type="button">Skip tour</button>
      </p>
    </div>`;
}

// --- Trainer avatar designer (Dec 6, 2026)
// The creator opens on first Aeon-area entry, BEFORE the tutorial tour
// starts, and is skippable (a default avatar is given). It reopens any time
// from Options or My Aeons ("Edit avatar"). `draft` is the in-progress
// avatar; it only lands in state.avatar on Save. `fromTour` marks the
// first-entry flow — on Save/Skip the tour starts after the creator closes.
// `enlarge` is the click-to-enlarge picker (one part at a time, with mini
// previews). `edits` counts changes for the Sims-style "look at my outfit"
// admire moment (see maybeAdmire) — after enough edits, the mirror avatar
// glances down at its outfit, then goes back to its idle loop.
let avatarUi = { open: false, fromTour: false, draft: null, enlarge: null, edits: 0, firstEditAt: 0, lastAdmireAt: 0, admireTimer: null };
function openAvatarCreator(fromTour) {
  if (!state.avatar) state.avatar = createAvatarState();
  // Merge the saved avatar OVER fresh defaults, so saves from before a
  // field existed (tattoos, piercings, second hair color…) load with
  // defaults instead of undefined.
  avatarUi = { open: true, fromTour: !!fromTour, draft: { ...createAvatarState(), ...state.avatar, piercings: [...(state.avatar.piercings || [])], wardrobe: [...(state.avatar.wardrobe || [])] }, enlarge: null, edits: 0, firstEditAt: 0, lastAdmireAt: 0, admireTimer: null };
  render();
}
function closeAvatarCreator(startTour) {
  if (avatarUi.admireTimer) { clearTimeout(avatarUi.admireTimer); avatarUi.admireTimer = null; }
  avatarUi = { open: false, fromTour: false, draft: null, enlarge: null, edits: 0, firstEditAt: 0, lastAdmireAt: 0, admireTimer: null };
  if (startTour && !state.tutorialSeen) {
    state.tutorialActive = true;
    state.tutorialStep = 0;
  }
  save();
  render();
}
function countAvatarEdit() {
  if (!avatarUi.open) return;
  avatarUi.edits = (avatarUi.edits || 0) + 1;
  if (!avatarUi.firstEditAt) avatarUi.firstEditAt = Date.now();
}
// Sims-style admire moment (Dec 6, 2026): after the player has changed
// enough pieces (3+ edits) and 25s have passed since the last one, the
// mirror avatar glances down at its own outfit for ~2.6s, then goes back
// to its idle loop. Subtle, loop-friendly, skipped under reduced motion.
function maybeAdmire() {
  if (!avatarUi.open || animationsReduced()) return;
  if ((avatarUi.edits || 0) < 3) return;
  if (Date.now() - (avatarUi.lastAdmireAt || 0) < 25000) return;
  if (avatarUi.admireTimer) return;
  avatarUi.admireTimer = setTimeout(() => {
    avatarUi.admireTimer = null;
    avatarUi.lastAdmireAt = Date.now();
    const svg = document.querySelector('#avatarPanel .av-mirror svg');
    if (!svg) return;
    svg.classList.add('av-admire');
    setTimeout(() => svg.classList.remove('av-admire'), 2600);
  }, 600);
}
function renderAvatar() {
  const el = $('#avatarPanel');
  if (!el) return;
  if (!avatarUi.open) { el.innerHTML = ''; el.hidden = true; return; }
  el.innerHTML = avatarUi.enlarge
    ? avatarEnlargeHtml(avatarUi.draft || state.avatar, avatarUi.enlarge)
    : avatarEditorHtml(avatarUi.draft || state.avatar);
  el.hidden = false;
  maybeAdmire();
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
  ${!state.welcomeSeen ? welcomeHtml() : ''}
  <div class="neon-card sanctuary-home">
    <h2>Welcome to Breachlings</h2>
    <p>Raise the Aeons who broke the firewall. Wren keeps them here in the Sanctuary — pick a sign above to walk into an area.</p>
    <p><strong>${state.oracles.length}</strong> Aeon${state.oracles.length === 1 ? '' : 's'} in your collection · <strong>${state.party.length}/${MAX_PARTY}</strong> in your party · <strong>${state.lucre}</strong> Lucre · <strong>${state.ranch.dropoffs.length}</strong> at the Ranch</p>
    ${egg ? `<p>🥚 Your egg is in its nest — ${p.actionsDone}/${p.needed} actions${p.ready ? ' — ready to hatch!' : ''}. <a href="#/hatchery">Visit the Hatchery →</a></p>` : ''}
    ${state.pendingHatch ? `<p>🥚 Your egg hatched! <a href="#/hatchery">Go meet your baby Aeon →</a></p>` : ''}
    <p><a class="game-btn game-btn--leaf explore-entry" href="#/explore">🧭 Explore Lantern Hollow</a></p>
    <p class="muted">Areas: Explore · Hatchery · My Aeons · Bag · PvP · Dex · Ranch · Mall · Trade &amp; Sell · Options. Each one opens as its own place — hit “← Leave” to come back here.</p>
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
      <p class="muted">Aeons are companions, not AI — the profile helper stays off unless you turn it on yourself.</p>
    </div>`;
  }
  // Waiting Aeon (opted out earlier) — the choice is revisitable.
  const waiting = state.waitingOracle ? `
    <div class="neon-card">
      <h3>A baby Aeon is waiting in the Sanctuary</h3>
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
      <div class="nest-egg ${reduced ? 'nest-egg--still' : 'nest-egg--rock'}" style="${reduced ? '' : `--rock-duration:${(1 / speed).toFixed(2)}s`}" role="img" aria-label="Aeon egg, ${p.actionsDone} of ${p.needed} actions">🥚</div>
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
    ${state.optedOut ? '<p class="note">You opted out of the Aeon companion. A new egg bought on the market asks the question again.</p>' : ''}`;
}

// --- My Aeons
function oracleCard(o) {
  const inParty = state.party.includes(o.id);
  const isPartner = state.partnerId === o.id;
  const species = getSpecies(o.speciesId);
  return `<article class="neon-card oracle-card" data-oracle-id="${esc(o.id)}">
    ${spriteHtml(o, 'md')}
    <h3>${esc(o.nickname || o.name)}${genderMarkerHtml(o)} ${o.isShiny ? '<span title="Shiny">★</span>' : ''}</h3>
    <p>${esc(o.type)} · Lv ${o.level} · ${esc(o.attitude)}</p>
    ${cosmeticBadgesHtml(o)}
    ${heldItemRowHtml(o)}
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
  const displayed = state.displayOracleId ? state.oracles.find((o) => o.id === state.displayOracleId) : null;
  let inspectHtml = '';
  if (inspectId) {
    const o = state.oracles.find((x) => x.id === inspectId);
    if (o) inspectHtml = renderInspect(o);
  }
  // Trainer avatar area (Dec 6, 2026): a SIMPLE background, small by far
  // — the avatar stays tiny and cute — with a Gym Pins badge case on the
  // right. No badge system exists yet, so the case starts as 8 labeled
  // empty slots; state.badges (pin1..pin8) fills them as pins are earned.
  const BADGE_SLOTS = ['pin1', 'pin2', 'pin3', 'pin4', 'pin5', 'pin6', 'pin7', 'pin8'];
  const earnedBadges = Array.isArray(state.badges) ? state.badges : [];
  const badgeCaseHtml = BADGE_SLOTS.map((id, i) => {
    const earned = earnedBadges.includes(id);
    return `<span class="av-badge-slot${earned ? ' av-badge-slot--earned' : ''}" title="Gym Pin ${i + 1}${earned ? ' — earned!' : ' — not earned yet'}">${earned ? '★' : '?'}</span>`;
  }).join('');
  const avatarAreaHtml = `<div class="av-area">
    <div class="av-area__trainer">
      <span class="av-mini">${avatarSvg(state.avatar || DEFAULT_AVATAR)}</span>
      <span class="av-area__label">Your trainer</span>
      <button class="av-area__edit" data-avatar-edit type="button">✏️ Edit avatar</button>
    </div>
    <div class="av-area__badges">
      <div class="av-area__badges-title">🏅 Gym Pins</div>
      <div class="av-badge-case">${badgeCaseHtml}</div>
      <div class="av-area__badges-note">Pins you earn in battle will fill this case.</div>
    </div>
  </div>`;
  return `
    <h2>My Aeons</h2>
    <p class="muted">Your party of up to ${MAX_PARTY}, pinned at the top — your collection box is below. Tap an Aeon to inspect it.</p>
    ${avatarAreaHtml}
    ${displayed ? `<p><strong>${esc(displayed.nickname || displayed.name)}</strong> is showing on your profile. (Change it from its Inspect card.)</p>` : ''}
    ${heldItemNote ? `<p class="note">${esc(heldItemNote)}</p>` : ''}
    <h3>Party (${party.length}/${MAX_PARTY})</h3>
    <div class="oracle-grid">${party.length ? party.map(oracleCard).join('') : '<p class="muted">No Aeons in your party yet — hatch your egg in the Hatchery first.</p>'}</div>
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
    <h3>Inspect — ${esc(o.nickname || o.name)}${genderMarkerHtml(o)} ${o.isShiny ? '★ SHINY' : ''}</h3>
    <div class="inspect-top">
      <div class="move-cycle ${reduced ? 'move-cycle--still' : ''}" data-move-cycle="${esc(o.id)}" aria-live="polite">
        ${spriteHtml(o, 'lg')}
        <p class="move-cycle__now" data-move-cycle-now>Showing off: ${moves.length ? `${esc(moves[0].name)} (${esc(moves[0].type)} · ${esc(moves[0].animation)})` : 'no moves equipped — Nudge is the fallback'}</p>
        ${reduced ? '<p class="muted">Move-cycle animation is off — animations are set to REDUCED in Options.</p>' : '<p class="muted">Move cycle: each equipped move plays its type attack animation in turn, about 2 seconds per move.</p>'}
      </div>
      <div class="inspect-stats">
        <p><strong>${esc(o.type)}</strong> · Level ${o.level} ${o.level >= LEVEL_CAP ? '(max)' : ''}</p>
        <p class="muted">Born under ${esc(o.type)} — its perfect opposite is <strong>${esc(perfectOppositeOf(o.type) || '—')}</strong>: this Aeon's ${esc(o.type)} moves crit hardest against ${esc(perfectOppositeOf(o.type) || '—')} Aeons — a perfect pairing means a 15% crit chance and ×2.0 crit damage. The battle page shows the same for both sides — the crit is a mechanic to play around, not a gotcha.</p>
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
        <p>Happiness: ${o.happiness || 0} — a happy Aeon earns +10% EXP.</p>
        <p>
          <button class="btn ghost" data-care="feed" data-oracle="${esc(o.id)}" type="button">Feed</button>
          <button class="btn ghost" data-care="play" data-oracle="${esc(o.id)}" type="button">Play</button>
          <button class="btn ghost" data-care="rest" data-oracle="${esc(o.id)}" type="button">Rest</button>
        </p>
        <p><button class="btn ghost" data-display-oracle="${esc(o.id)}" type="button">${state.displayOracleId === o.id ? '✓ Shown on profile' : 'Display on profile'}</button>
        <span class="muted">${state.displayOracleId === o.id ? 'This Aeon shows on your profile page.' : 'Show this Aeon off on your profile page.'}</span></p>
        <p>${careMessage ? `<span class="care-note">${esc(careMessage)}</span><br>` : ''}Feed, Play, and Rest each have a 3-hour cooldown per Aeon — the server enforces the same 3 hours, so the timer is real, not just this page. Each care is +${CARE_HAPPINESS_GAIN} Happiness.</p>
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
    const usable = ['health-pot','sp-pot','mighty-health-pot','mighty-sp-pot','grand-elixir'].includes(item.id) || ['heal-hp','heal-fraction','restore-sp','restore-sp-all','cure-status'].includes(consumableEffect(item.id)?.kind);
    const isHeld = item.id === 'divers-suit' || item.id === 'spiked-armor';
    return `<li class="bag-item-row">${itemIconHtml(item.id)}<strong>${esc(def.name)}</strong> <span class="bag-item-row__qty">× ${item.qty}</span> <span class="muted">— ${esc(def.description)}</span>
      ${usable ? `<button class="btn ghost" data-use-item="${esc(item.id)}" type="button">Use</button>` : ''}
      ${isHeld && state.oracles.length ? `<label class="held-equip">Equip on <select data-held-equip-for="${esc(item.id)}">${state.oracles.map((oo) => `<option value="${esc(oo.id)}">${esc(oo.nickname || oo.name)}${oo.heldItem ? ` (holds ${esc((ITEM_DEFS[oo.heldItem] || {}).name || oo.heldItem)})` : ''}</option>`).join('')}</select> <button class="btn ghost" data-held-equip-btn="${esc(item.id)}" type="button">Equip</button></label>` : ''}
      ${item.id === 'egg' ? '<span class="muted">Eggs hatch on their own after 10 site actions — they are not used from the Bag.</span>' : ''}</li>`;
  }).join('');
  return `
    <h2>Bag</h2>
    ${bagNote ? `<p class="note">${esc(bagNote)}</p>` : ''}
    <p><strong>${used}/${BAG_MAX_SLOTS} slots used.</strong></p>
    <ul class="move-list">${rows || '<li class="muted">Your Bag is empty.</li>'}</ul>
    <h3>Common Candy</h3>
    ${candy ? `<p class="bag-item-row">${itemIconHtml('common-candy')}<strong>Common Candy</strong> <span class="bag-item-row__qty">× ${candy.qty}</span> — <em>“${esc(ITEM_DEFS['common-candy'].description)}”</em></p>`
      : `<p class="muted">Common Candy slot — empty until earned. Win 10 PvP battles and one appears here. <em>“${esc(ITEM_DEFS['common-candy'].description)}”</em></p>`}
    <p class="muted">You start with an egg, 4 health pots, and 4 SP pots — one Bag slot per item stack.</p>`;
}

// --- Options
const OPTION_ROWS = [
  { key: 'music', label: 'Music while playing', explain: 'The Sanctuary / battle music. OFF = silent everywhere — no music starts.' },
  { key: 'sfx', label: 'Sound effects', explain: 'Battle sounds, hatch chimes, button clicks, notification pings. OFF = silent.' },
  { key: 'animations', label: 'Game animations', explain: 'FULL = idle loops, attack animations, screen shake, the Mall walk-in, the hatching animation. REDUCED = the slow-PC mode: static sprites, no screen shake, shorter transitions, the Mall walk-in replaced by the frozen-frame menu, the hatching animation replaced by a still frame.' },
  { key: 'battleNotifications', label: 'Battle notifications', explain: '“Your opponent moved” / “Your turn” pings for async battles.' },
  { key: 'eggTradeNotifications', label: 'Egg + trade notifications', explain: 'Egg-ready, hatch, trade-offer, and Mall-drop alerts.' },
  { key: 'showCompanion', label: 'Show companion sprite', explain: 'Whether the Aeon companion sprite follows you on the edit page and other pages. OFF hides the sprite; the helper button stays available in the menu.' },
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
    <div class="toggle-row">
      <div><strong>Music volume</strong><p class="muted">How loud the area, battle, lab and tour music plays. 0% mutes it; the Music toggle above still turns it fully off.</p></div>
      <label><input type="range" min="0" max="100" step="5" value="${Math.round(musicVolume(state.options) * 100)}" data-option-music-volume aria-label="Music volume"> <span data-option-music-volume-val>${Math.round(musicVolume(state.options) * 100)}%</span></label>
    </div>
    <div class="toggle-row">
      <div><strong>Game Boy controls opacity</strong><p class="muted">How see-through the Explore D-pad / A / B / START / SELECT overlay is. Lower = more of the town shows through.</p></div>
      <label><input type="range" min="15" max="100" step="5" value="${Math.round((state.options.gbOpacity ?? 0.55) * 100)}" data-option-gb-opacity aria-label="Game Boy controls opacity"> <span data-option-gb-opacity-val>${Math.round((state.options.gbOpacity ?? 0.55) * 100)}%</span></label>
    </div>
    <div class="neon-card">
      <h3>Aeon helper — opt-in, off by default</h3>
      <p>The Aeon helper arranges your profile for you — but only if you turn it on. It is <strong>${state.helperOptIn ? 'ON' : 'OFF'}</strong> right now, and nothing about it runs while it is off.</p>
      <p><button class="btn ghost" data-helper-toggle type="button">${state.helperOptIn ? 'Turn the helper off' : 'Turn the helper on'}</button>
      <button class="btn" data-helper-ask type="button">Ask my Aeon to arrange my profile</button></p>
      <p id="helperNote" class="muted">${state.helperOptIn ? 'Helper is on, but the helper itself is not built in this phase — it will arrange your profile when it lands in a later phase. No AI runs yet.' : 'The helper is off by default. Turn it on and your Aeon will arrange your profile for you when the helper lands — it only ever learns from what you do and what you train it for.'}</p>
    </div>
    <div class="neon-card">
      <h3>Your trainer</h3>
      <p class="muted">Your avatar — what opponents see standing next to your Aeon in battle.</p>
      <p><span class="av-mini">${avatarSvg(state.avatar || DEFAULT_AVATAR)}</span></p>
      <p><button class="btn" data-avatar-edit type="button">✏️ Edit avatar</button></p>
      <p class="muted">New shirts, pants, shoes, and hats are sold in the Mall (The Trainer's Trunk) — buy them there, then pick them here.</p>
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
      if (ev.effectivenessLabel === "super-effective" || ev.typeMult === 1.5) s += " It's super effective!";
      else if (ev.effectivenessLabel === "not-very-effective" || ev.typeMult === 0.5) s += " It's not very effective...";
      else if (ev.effectivenessLabel === "immune" || ev.typeMult === 0) s += " It has no effect!";
      if (ev.typeMult === 0.5) s += " It's not very effective…";
      if (ev.crit && ev.perfectPairing) s += ' ✨ PERFECT CRIT! (perfect pairing — the move hit its perfect opposite)';
      else if (ev.crit) s += ' A critical hit!';
      if (ev.withstood) s += ' (The defender withstood the crit.)';
      if (ev.diversSuit) s += ' (The Divers Suit halved the damage.)';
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
      return `⚡ ${who(ev.side, ev.oracleId)} — a powerful Aeon — ${reason} and returns to the party for good. It cannot come back out in this battle.`;
    }
    case 'move-unlocked': { const move = getMoveById(ev.moveId); return `${who(0, ev.oracleId)} learned ${move ? move.name : ev.moveId}!`; }
    case 'level-up': return `${who(0, ev.oracleId)} leveled up to level ${ev.level}!`;
    case 'exp': return `${who(ev.side, ev.oracleId)} gained ${ev.amount} EXP${ev.levelsGained ? ` and leveled up ${ev.levelsGained} time${ev.levelsGained > 1 ? 's' : ''}` : ''}.`;
    // Status-effect events (engine contract — the engine sets oracle.status
    // on the battle-state Aeon and emits these; if they never arrive the
    // lines simply never render).
    case 'status-inflicted': {
      const o = activeBattle ? battleOracleById(activeBattle, ev.targetId) : null;
      const word = ev.status === 'confused' ? 'dizzy and confused' : ev.status === 'paralyzed' ? 'shocked and paralyzed' : ev.status === 'poisoned' ? 'poisoned' : ev.status === 'infatuated' ? 'infatuated — hearts in its eyes!' : ev.status;
      return o ? `${oracleDisplayName(o)} is ${word}!` : `A status was inflicted (${ev.status}).`;
    }
    case 'confused-self-hit': return `${who(ev.side, ev.oracleId)} is dizzy and hurt itself! (${ev.damage} damage)`;
    case 'paralyzed': return `${who(ev.side, ev.oracleId)} is shocked and couldn't move!`;
    case 'poison-tick': return `${who(ev.side, ev.oracleId)} is hurt by poison! (${ev.damage} damage)`;
    case 'infatuated': return `${who(ev.side, ev.oracleId)} is infatuated and can't attack — hearts in its eyes!`;
    case 'infatuation-end': return `${who(ev.side, ev.oracleId)} snapped out of it — the infatuation wore off.`;
    case 'thorns': {
      const attacker = activeBattle ? battleOracleById(activeBattle, ev.oracleId) : null;
      const defender = activeBattle ? battleOracleById(activeBattle, ev.targetId) : null;
      return `${attacker ? oracleDisplayName(attacker) : 'The attacker'} is hurt by ${defender ? oracleDisplayName(defender) : 'the defender'}'s Spiked Armor! (${ev.damage} damage)`;
    }
    case 'item-used': {
      const def = ITEM_DEFS[ev.itemId] || { name: ev.itemId };
      const what = ev.kind === 'heal-hp' ? 'HP' : ev.kind === 'restore-sp' ? 'SP' : '';
      return `${who(0, ev.oracleId)} used a ${def.name} and recovered ${ev.amount} ${what}.`;
    }
    case 'switch': {
      const inO = activeBattle ? battleOracleById(activeBattle, ev.oracleId) : null;
      const outO = activeBattle ? battleOracleById(activeBattle, ev.outId) : null;
      return `You withdrew ${outO ? oracleDisplayName(outO) : 'your Aeon'} and sent out ${inO ? oracleDisplayName(inO) : 'another Aeon'}!`;
    }
    case 'battle-end': return ev.winner === null ? 'The battle ended in a draw.' : ev.winner === 0 ? 'You won the battle!' : `${battleMeta?.foeName || 'The foe'} won the battle.`;
    default: return ev.type;
  }
}

// The practice bot picks a move for each of its active Aeons.
// Easy/normal: random affordable move. Hard: the strongest affordable move.
function botChooseMoves(battle, difficulty) {
  const side = battle.sides[1];
  return side.active.map((partyIdx, slot) => {
    const oracle = side.party[partyIdx];
    const affordable = affordableMoves(oracle, { powerfulActive: true });
    if (affordable.length === 0) return { slot, moveId: NUDGE.id };
    let move;
    if (difficulty === 'easy') {
      move = affordable[Math.floor(Math.random() * affordable.length)];
    } else {
      // Normal/Hard NPCs fight smart (Dec 7, 2026): score by power x type
      // effectiveness vs the player's lead. Normal picks from the top 2,
      // Hard always takes the best. Medium was too easy — no more random
      // status spam into a super-effective matchup.
      const foe = battle.sides[0].party[battle.sides[0].active[0]];
      const scored = [...affordable].sort((a, b) =>
        (b.power * effectiveness(b.type, foe?.type)) - (a.power * effectiveness(a.type, foe?.type)));
      move = difficulty === 'hard' ? scored[0] : scored[Math.floor(Math.random() * Math.min(2, scored.length))];
    }
    return { slot, moveId: move.id };
  });
}

// --- Chiptune battle music + win fanfare (Web Audio, no audio files) ---
// A short square/triangle loop (A-minor, 132 BPM) that starts with a battle
// and stops when it ends; the win fanfare is a few ascending notes on the
// same shared AudioContext. Both respect the Options music toggle —
// syncAreaMusic() stops the loop when music is OFF or no battle is active,
// and the fanfare checks shouldPlayMusic before playing. The context is
// created inside the battle-start click (a user gesture), so autoplay
// blocking doesn't apply.
let battleAudioCtx = null;
let battleMusicTimer = null;
let battleMusicMaster = null;
let battleMusicStep = 0;
let battleMusicNextTime = 0;
const BATTLE_MUSIC_BPM = 132;
const BATTLE_STEP_DUR = 60 / BATTLE_MUSIC_BPM / 4; // one 16th note
// 32 steps = 2 bars. 0 = rest. Melody (square) + bass (triangle).
const BATTLE_MELODY = [69, 0, 72, 0, 76, 0, 81, 0, 79, 0, 76, 0, 72, 0, 76, 0, 74, 0, 77, 0, 81, 0, 77, 0, 76, 0, 72, 0, 69, 0, 72, 0];
const BATTLE_BASS = [45, 0, 45, 0, 41, 0, 41, 0, 48, 0, 48, 0, 43, 0, 43, 0, 45, 0, 45, 0, 41, 0, 41, 0, 43, 0, 43, 0, 40, 0, 40, 0];
function battleNoteFreq(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }
function ensureBattleAudioCtx() {
  if (!battleAudioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    battleAudioCtx = new AC();
  }
  if (battleAudioCtx.state === 'suspended') {
    const p = battleAudioCtx.resume();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  }
  return battleAudioCtx;
}
function battlePlayTone(ctx, dest, when, midi, dur, type, vol) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.value = battleNoteFreq(midi);
  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(vol, when + 0.012);
  g.gain.exponentialRampToValueAtTime(0.001, when + dur);
  osc.connect(g); g.connect(dest);
  osc.start(when); osc.stop(when + dur + 0.05);
}
function startBattleMusic() {
  if (!shouldPlayMusic(state.options)) return;
  const ctx = ensureBattleAudioCtx();
  if (!ctx) return;
  stopBattleMusic(); // never stack loops — stop the old one first
  battleMusicMaster = ctx.createGain();
  battleMusicMaster.gain.value = 0.5 * musicVolume(state.options);
  battleMusicMaster.connect(ctx.destination);
  battleMusicStep = 0;
  battleMusicNextTime = ctx.currentTime + 0.06;
  battleMusicTimer = setInterval(() => {
    if (!battleMusicMaster) return;
    while (battleMusicNextTime < ctx.currentTime + 0.25) {
      const i = battleMusicStep % 32;
      const mel = BATTLE_MELODY[i];
      const bass = BATTLE_BASS[i];
      if (mel) battlePlayTone(ctx, battleMusicMaster, battleMusicNextTime, mel, BATTLE_STEP_DUR * 1.8, 'square', 0.10);
      if (bass) battlePlayTone(ctx, battleMusicMaster, battleMusicNextTime, bass, BATTLE_STEP_DUR * 1.8, 'triangle', 0.16);
      battleMusicNextTime += BATTLE_STEP_DUR;
      battleMusicStep += 1;
    }
  }, 90);
}
function stopBattleMusic() {
  if (battleMusicTimer) { clearInterval(battleMusicTimer); battleMusicTimer = null; }
  if (battleMusicMaster && battleAudioCtx) {
    try {
      const m = battleMusicMaster; battleMusicMaster = null;
      m.gain.setTargetAtTime(0, battleAudioCtx.currentTime, 0.03);
      setTimeout(() => { try { m.disconnect(); } catch {} }, 300);
    } catch { battleMusicMaster = null; }
  } else { battleMusicMaster = null; }
}
function playWinFanfare() {
  if (!shouldPlayMusic(state.options)) return;
  const ctx = ensureBattleAudioCtx();
  if (!ctx) return;
  const master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  // Ascending jingle: C E G C(high), then a held chord — square wave, an
  // original little melody (no copyrighted music, no audio file), like the
  // Ghost Buddy boo in filters.html.
  const notes = [72, 76, 79, 84];
  const t0 = ctx.currentTime + 0.05;
  notes.forEach((midi, i) => battlePlayTone(ctx, master, t0 + i * 0.13, midi, 0.22, 'square', 0.12));
  [72, 76, 79, 84].forEach((midi, i) => battlePlayTone(ctx, master, t0 + 4 * 0.13, midi, 0.5, i === 3 ? 'square' : 'triangle', i === 3 ? 0.10 : 0.14));
  setTimeout(() => { try { master.disconnect(); } catch {} }, 1600);
}

// One-shot battle animations live in the DOM only: clear the markers and
// strip the classes (no re-render) so a later render can't replay them.
function clearBattleAnims() {
  battleAnim = null;
  battleHit = null;
  battleHeal = null;
  battleTypeFx = null;
  battleThrowIn.clear();
  battleThrowInAt = 0;
  document.querySelectorAll('.battle-atk--lunge, .battle-atk--spin, .battle-atk--burst, .battle-atk--glow, .battle-atk--flash, .battle-throw-in--you, .battle-throw-in--foe, .battle-hit, .battle-plate--hit').forEach((el) => el.classList.remove('battle-atk--lunge', 'battle-atk--spin', 'battle-atk--burst', 'battle-atk--glow', 'battle-atk--flash', 'battle-throw-in--you', 'battle-throw-in--foe', 'battle-hit', 'battle-plate--hit'));
  document.querySelectorAll('.battle-dmg-num').forEach((el) => el.remove());
  document.querySelectorAll('.battle-type-fx').forEach((el) => el.remove());
}

// HP/SP numbers tick down in sync with the bars (Dec 6, 2026 — Ruby rule):
// the bar's CSS transition drops the fill over 0.5s, and the number beside
// it counts down at the same rate, smoothly, until it reaches the new
// value — the number and the bar move together, like the game. The plates
// are re-created on every render (innerHTML), so a fresh fill would jump
// straight to its new width with no transition — the fill is first set
// back to its previous percentage, then to the target in the next frame,
// so the CSS transition has something to animate from. Called after every
// render while a battle is on screen; the previous displayed value per
// Aeon lives in battleNumsPrev (reset when a battle starts).
function animateBattleNums() {
  if (animationsReduced()) { battleNumsPrev = {}; return; }
  // Bar fills: set back to the previous percentage, then to the target —
  // the CSS transition animates the drop.
  for (const fill of document.querySelectorAll('[data-battle-fill]')) {
    const kind = fill.dataset.battleFill; // 'hp' | 'sp'
    const id = fill.dataset.oracleId;
    const targetPct = Number(fill.dataset.value);
    const prev = battleNumsPrev[id]?.[kind];
    battleNumsPrev[id] = { ...(battleNumsPrev[id] || {}), [kind]: { ...(battleNumsPrev[id]?.[kind] || {}), pct: targetPct } };
    if (prev && prev.pct !== undefined && prev.pct !== targetPct) {
      fill.style.width = `${prev.pct}%`;
      // Force a reflow so the transition starts from the old width.
      void fill.offsetWidth;
      requestAnimationFrame(() => { fill.style.width = `${targetPct}%`; });
    }
  }
  // Numbers: count from the previous value to the target over 600ms.
  const els = document.querySelectorAll('[data-battle-nums]');
  if (!els.length) return;
  for (const el of els) {
    const kind = el.dataset.battleNums; // 'hp' | 'sp'
    const id = el.dataset.oracleId;
    const target = Number(el.dataset.value);
    const max = Number(el.dataset.max);
    const prev = battleNumsPrev[id]?.[kind]?.value;
    battleNumsPrev[id] = { ...(battleNumsPrev[id] || {}), [kind]: { ...(battleNumsPrev[id]?.[kind] || {}), value: target } };
    if (prev === undefined || prev === target) continue;
    const start = performance.now();
    const dur = 600;
    const step = (now) => {
      const t = Math.min(1, (now - start) / dur);
      // Ease-out: fast at first, settling into the final number.
      const eased = 1 - (1 - t) * (1 - t);
      const val = Math.round(prev + (target - prev) * eased);
      el.textContent = `${val}/${max}`;
      if (t < 1) requestAnimationFrame(step);
      else el.textContent = `${target}/${max}`;
    };
    el.textContent = `${prev}/${max}`;
    requestAnimationFrame(step);
  }
}

// Status badges on the HP plate (engine contract: oracle.status is null |
// 'confused' | 'paralyzed' | 'poisoned' | 'infatuated' on the battle-state Aeon).
const STATUS_LABELS = {
  confused: ['💫', 'Dizzy'],
  paralyzed: ['⚡', 'Shocked'],
  poisoned: ['☠️', 'Poisoned'],
  infatuated: ['💕', 'Infatuated'],
};

// Gender marker (Dec 6, 2026): read oracle.gender, never guess — missing
// gender shows nothing. Aeons hatched before gender existed get a stable
// one from their id (engine ensureGender, applied at load).
function genderMarkerHtml(oracle) {
  if (!oracle) return '';
  if (oracle.gender === 'male') return ' <span class="gender-marker gender-marker--male" title="Male">♂</span>';
  if (oracle.gender === 'female') return ' <span class="gender-marker gender-marker--female" title="Female">♀</span>';
  return '';
}

// Held-item pill for the battle plate (engine contract: oracle.heldItem is
// null | 'divers-suit' | 'spiked-armor'). No held item = no pill.
function heldItemPillHtml(heldItem) {
  if (!heldItem) return '';
  const def = ITEM_DEFS[heldItem] || { name: heldItem };
  const icon = heldItem === 'divers-suit' ? '🛡' : heldItem === 'spiked-armor' ? '🗡' : '🎒';
  return ` <span class="held-item-pill" title="${esc(def.description || '')}">${icon} ${esc(def.name)}</span>`;
}

// Held items (Dec 6, 2026): one per Aeon. Equipping swaps the old one
// back into the Bag; unequipping returns it. Both persist with save().
const HELD_ITEM_IDS = ['divers-suit', 'spiked-armor'];
function equipHeldItem(oracleId, itemId) {
  const o = state.oracles.find((x) => x.id === oracleId);
  if (!o || !HELD_ITEM_IDS.includes(itemId)) return 'That item cannot be held.';
  if (!((state.bag.items.find((i) => i.id === itemId) || {}).qty > 0)) return `No ${ITEM_DEFS[itemId].name} in your Bag.`;
  const taken = removeItem(state.bag, itemId, 1);
  if (!taken.ok) return `No ${ITEM_DEFS[itemId].name} in your Bag.`;
  state.bag = taken.bag;
  if (o.heldItem) {
    const back = addItem(state.bag, o.heldItem, 1);
    if (!back.ok) { // Bag full — put the new item back and stop
      const refund = addItem(state.bag, itemId, 1);
      if (refund.ok) state.bag = refund.bag;
      return 'Your Bag is full — the old held item has nowhere to go.';
    }
    state.bag = back.bag;
  }
  o.heldItem = itemId;
  save();
  return `${o.nickname || o.name} is now holding ${ITEM_DEFS[itemId].name}.`;
}
function unequipHeldItem(oracleId) {
  const o = state.oracles.find((x) => x.id === oracleId);
  if (!o || !o.heldItem) return 'Nothing to unequip.';
  const back = addItem(state.bag, o.heldItem, 1);
  if (!back.ok) return 'Your Bag is full — no free slot for the held item.';
  state.bag = back.bag;
  const name = ITEM_DEFS[o.heldItem].name;
  o.heldItem = null;
  save();
  return `${o.nickname || o.name} put the ${name} back in the Bag.`;
}
// Held-item row on an Aeon card: current held item (or None) + Equip
// buttons for the held items in the Bag + Unequip.
function heldItemRowHtml(o) {
  const held = o.heldItem || null;
  const heldDef = held ? ITEM_DEFS[held] : null;
  const available = HELD_ITEM_IDS.filter((id) => id !== held && ((state.bag.items.find((i) => i.id === id) || {}).qty || 0) > 0);
  return `<p class="held-item-row">${held ? itemIconHtml(held) : ''}<strong>Held item:</strong> ${held ? esc(heldDef.name) : '<span class="muted">None</span>'}
    ${available.map((id) => `<button class="btn ghost" data-held-equip="${esc(o.id)}" data-held-item="${esc(id)}" type="button">Equip ${esc(ITEM_DEFS[id].name)}</button>`).join(' ')}
    ${held ? `<button class="btn ghost" data-held-unequip="${esc(o.id)}" type="button">Unequip</button>` : ''}
  </p>`;
}

// Move-type dot colors (feel pass: the move buttons read as game UI, not a
// form — one colored dot per move type).
const TYPE_COLORS = {
  Terra: '#8a5a2b', Neptune: '#3b82f6', Jupitar: '#eab308', Trivia: '#a855f7',
  Vulcan: '#ef4444', Aether: '#7dd3fc', Apollo: '#f59e0b', Minerva: '#22c55e',
  Bellona: '#f97316', Nox: '#64748b',
};

// Transient status FX: the matching event among the last few log entries
// puts a little swirl / zap / bubbles above the sprite.
function battleStatusFxFor(battle, oracleId) {
  const recent = battle.log.slice(-6);
  for (let i = recent.length - 1; i >= 0; i--) {
    const ev = recent[i];
    if (ev.type === 'status-inflicted' && ev.targetId === oracleId) return ev.status;
    if ((ev.type === 'confused-self-hit' || ev.type === 'paralyzed' || ev.type === 'poison-tick') && ev.oracleId === oracleId) {
      return ev.type === 'confused-self-hit' ? 'confused' : ev.type === 'paralyzed' ? 'paralyzed' : 'poisoned';
    }
  }
  return null;
}

// Tiny inline-SVG item icons (no images): red potion bottle, blue potion
// bottle, wrapped candy, egg. Used wherever items are picked — the
// in-battle Bag menu and the main Bag area — always as icon + name +
// quantity, never a bare button with just a name.
const ITEM_ICON_SVG = {
  'health-pot': `<svg class="battle-item-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="10" y="2" width="4" height="4" fill="#8a5a2b"/><rect x="9" y="6" width="6" height="3" fill="#c98f2e"/><path d="M7 9 h10 l2 4 v7 a2 2 0 0 1 -2 2 H7 a2 2 0 0 1 -2 -2 v-7 z" fill="#e5484d"/><rect x="9" y="12" width="3" height="6" fill="#ffb3b3"/><rect x="14" y="12" width="2" height="4" fill="#b91c1c"/></svg>`,
  'sp-pot': `<svg class="battle-item-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="10" y="2" width="4" height="4" fill="#8a5a2b"/><rect x="9" y="6" width="6" height="3" fill="#c98f2e"/><path d="M7 9 h10 l2 4 v7 a2 2 0 0 1 -2 2 H7 a2 2 0 0 1 -2 -2 v-7 z" fill="#3b82f6"/><rect x="9" y="12" width="3" height="6" fill="#bfdbfe"/><rect x="14" y="12" width="2" height="4" fill="#1d4ed8"/></svg>`,
  'common-candy': `<svg class="battle-item-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12 L7 8 v8 z" fill="#f472b6"/><path d="M22 12 L17 8 v8 z" fill="#f472b6"/><circle cx="12" cy="12" r="6" fill="#a855f7"/><circle cx="10" cy="10" r="2" fill="#e9d5ff"/><path d="M8 14 q4 3 8 0" stroke="#e9d5ff" stroke-width="1.5" fill="none"/></svg>`,
  'love-potion': `<svg class="battle-item-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="10" y="2" width="4" height="4" fill="#be185d"/><rect x="9" y="6" width="6" height="3" fill="#f472b6"/><path d="M7 9 h10 l2 4 v7 a2 2 0 0 1 -2 2 H7 a2 2 0 0 1 -2 -2 v-7 z" fill="#ec4899"/><path d="M12 13 c -2 -1.5 -3 -3 -1.5 -4.5 c 1 -1 2.5 0 1.5 1 c 0.5 -0.5 1.5 -0.5 2 0.5 c 0.5 1 -0.5 2.5 -2 3 z" fill="#fff1f2"/><rect x="9" y="12" width="2" height="5" fill="#fbcfe8"/></svg>`,
  'mighty-health-pot': `<svg class="battle-item-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="10" y="2" width="4" height="4" fill="#7f1d1d"/><rect x="9" y="6" width="6" height="3" fill="#dc2626"/><path d="M7 9 h10 l2 4 v7 a2 2 0 0 1 -2 2 H7 a2 2 0 0 1 -2 -2 v-7 z" fill="#991b1b"/><rect x="11" y="12" width="2" height="6" fill="#fff"/><rect x="9" y="14" width="6" height="2" fill="#fff"/></svg>`,
  'mighty-sp-pot': `<svg class="battle-item-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="10" y="2" width="4" height="4" fill="#4c1d95"/><rect x="9" y="6" width="6" height="3" fill="#8b5cf6"/><path d="M7 9 h10 l2 4 v7 a2 2 0 0 1 -2 2 H7 a2 2 0 0 1 -2 -2 v-7 z" fill="#7c3aed"/><path d="M13 11 l-3 4 h2 l-1 3 3 -4 h-2 z" fill="#ede9fe"/></svg>`,
  'grand-elixir': `<svg class="battle-item-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="10" y="2" width="4" height="4" fill="#92400e"/><rect x="9" y="6" width="6" height="3" fill="#f59e0b"/><path d="M7 9 h10 l2 4 v7 a2 2 0 0 1 -2 2 H7 a2 2 0 0 1 -2 -2 v-7 z" fill="#fbbf24"/><path d="M12 12 l1 2 2 0 -1.5 1.5 0.5 2 -2 -1 -2 1 0.5 -2 -1.5 -1.5 2 0 z" fill="#fffbeb"/><rect x="9" y="12" width="2" height="5" fill="#fde68a"/></svg>`,
  'divers-suit': `<svg class="battle-item-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 L20 5 v6 c0 5 -3.5 8.5 -8 11 c-4.5 -2.5 -8 -6 -8 -11 V5 z" fill="#0ea5e9"/><path d="M12 2 L20 5 v6 c0 5 -3.5 8.5 -8 11 z" fill="#0284c7"/><path d="M7 12 q5 -2 10 0" stroke="#e0f2fe" stroke-width="1.5" fill="none"/></svg>`,
  'spiked-armor': `<svg class="battle-item-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4 h12 v16 H6 z" fill="#94a3b8"/><path d="M6 4 h12 v16 H6 z" fill="none" stroke="#475569" stroke-width="1.5"/><path d="M12 1 v4 M7 2 l2 4 M17 2 l-2 4 M4 8 l4 2 M20 8 l-4 2" stroke="#64748b" stroke-width="2" stroke-linecap="round"/><rect x="10" y="10" width="4" height="4" fill="#475569"/></svg>`,
  egg: `<svg class="battle-item-icon" viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="13" rx="7" ry="9" fill="#fff7e0" stroke="#c98f2e" stroke-width="1.5"/><path d="M7 12 q5 -3 10 0" stroke="#f0c040" stroke-width="1.5" fill="none"/></svg>`,
};
function itemIconHtml(itemId) { return ITEM_ICON_SVG[itemId] || ''; }

// Wooden-menu vines: a curling stem with leaves, drawn as inline SVG
// (no images). One instance goes top-left, one rotated bottom-right.
const BATTLE_VINE_SVG = `<svg class="battle-menu__vine battle-menu__vine--tl" viewBox="0 0 60 60" aria-hidden="true"><path d="M4 56 C 18 40, 10 28, 26 20 C 38 14, 40 6, 56 4" fill="none" stroke="#3f7a2e" stroke-width="3" stroke-linecap="round"/><path d="M18 38 q -12 -2 -14 -14 q 12 0 14 14" fill="#5da244"/><path d="M30 22 q -2 -12 8 -16 q 4 10 -8 16" fill="#6fb457"/><path d="M44 12 q 10 -4 12 6 q -10 4 -12 -6" fill="#5da244"/></svg><svg class="battle-menu__vine battle-menu__vine--br" viewBox="0 0 60 60" aria-hidden="true"><path d="M4 56 C 18 40, 10 28, 26 20 C 38 14, 40 6, 56 4" fill="none" stroke="#3f7a2e" stroke-width="3" stroke-linecap="round"/><path d="M18 38 q -12 -2 -14 -14 q 12 0 14 14" fill="#5da244"/><path d="M30 22 q -2 -12 8 -16 q 4 10 -8 16" fill="#6fb457"/><path d="M44 12 q 10 -4 12 6 q -10 4 -12 -6" fill="#5da244"/></svg>`;

// Two CSS/SVG arenas, no images, no trademarked art. Same structure,
// different palette. Arena rule: grassy field for practice-bot battles,
// rocky ember field for real PvP.
function battleArenaSceneHtml(arena) {
  if (arena === 'rock') {
    return `<div class="battle-scene__sky" aria-hidden="true">
      <svg class="battle-scene__moon" viewBox="0 0 60 60"><circle cx="30" cy="30" r="22" fill="#f5e9c8"/><circle cx="22" cy="24" r="5" fill="#d8cfae"/><circle cx="38" cy="36" r="4" fill="#d8cfae"/></svg>
      <span class="battle-scene__ember"></span><span class="battle-scene__ember battle-scene__ember--2"></span>
      <span class="battle-scene__ember battle-scene__ember--3"></span>
    </div>
    <div class="battle-scene__ground battle-scene__ground--rock" aria-hidden="true"></div>
    <svg class="battle-scene__rock" viewBox="0 0 60 40" aria-hidden="true"><path d="M4 40 L14 12 L28 4 L44 14 L56 40 Z" fill="#5d4030"/><path d="M14 12 L28 4 L34 18 Z" fill="#7a5a44"/></svg>`;
  }
  return `<div class="battle-scene__sky" aria-hidden="true">
    <svg class="battle-scene__sun" viewBox="0 0 60 60"><circle cx="30" cy="30" r="20" fill="#ffd94d"/><circle cx="30" cy="30" r="26" fill="none" stroke="#ffd94d" stroke-width="3" opacity=".5"/></svg>
    <svg class="battle-scene__cloud battle-scene__cloud--1" viewBox="0 0 120 40"><ellipse cx="40" cy="24" rx="34" ry="14" fill="#fff"/><ellipse cx="80" cy="20" rx="26" ry="12" fill="#fff"/></svg>
    <svg class="battle-scene__cloud battle-scene__cloud--2" viewBox="0 0 120 40"><ellipse cx="40" cy="24" rx="30" ry="12" fill="#fff"/><ellipse cx="78" cy="22" rx="22" ry="10" fill="#fff"/></svg>
  </div>
  <div class="battle-scene__ground battle-scene__ground--grass" aria-hidden="true"></div>
  <svg class="battle-scene__tuft" viewBox="0 0 40 24" aria-hidden="true"><path d="M4 24 L10 6 L14 24 M16 24 L20 4 L26 24 M28 24 L34 8 L38 24" stroke="#2e7d32" stroke-width="3" fill="none" stroke-linecap="round"/></svg>
  <svg class="battle-scene__flower" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="#ffd94d"/><circle cx="12" cy="4" r="4" fill="#ff8fb3"/><circle cx="12" cy="20" r="4" fill="#ff8fb3"/><circle cx="4" cy="12" r="4" fill="#ff8fb3"/><circle cx="20" cy="12" r="4" fill="#ff8fb3"/></svg>`;
}

function startBattle(myPicks, foeParty, meta) {
  const myParty = myPicks.map((id) => state.oracles.find((o) => o.id === id)).filter(Boolean);
  if (myParty.length === 0) return false;
  // 2v2: the two picks lead, and the third party member (if any) waits on the
  // bench — KO sends the next Aeon in (doc §7/§10). 1v1 ends on the KO.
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
  battleUi.panel = 'moves';
  battleNotice = '';
  battleAnim = null;
  battleTypeFx = null;
  battleNumsPrev = {};
  // The actives get thrown onto the field (one-shot throw-in animation).
  battleThrowIn = new Set([
    ...activeBattle.sides[0].active.map((i) => activeBattle.sides[0].party[i].id),
    ...activeBattle.sides[1].active.map((i) => activeBattle.sides[1].party[i].id),
  ]);
  battleThrowInAt = Date.now();
  // Bot battles get a random trainer standing beside the foe's Aeon.
  // trainers.js is built in parallel — if it hasn't landed yet, no trainer
  // shows rather than breaking the page. The bot pairing stays RANDOM.
  if (meta.kind === 'bot') {
    try { meta.trainer = trainersModule?.randomTrainer ? trainersModule.randomTrainer(Math.random) : null; }
    catch { meta.trainer = null; }
  } else { meta.trainer = null; }
  // Chiptune battle music starts with the fight (created inside this click,
  // a user gesture, so autoplay blocking doesn't apply).
  startBattleMusic();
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
  // NPCs get harder the more you beat them (Chris, Dec 7, 2026): +1 level
  // per 3 NPC wins, capped +5, on Normal/Hard. Easy stays gentle.
  const scale = pvpUi.difficulty === 'easy' ? 0 : Math.min(5, Math.floor((state.botWins || 0) / 3));
  const level = Math.max(1, Math.min(LEVEL_CAP, leadLevel + offset + scale));
  return chosen.map((speciesId, i) => createOracleInstance(speciesId, {
    id: `bot-${speciesId}-${i}-${Math.floor(Math.random() * 1e6).toString(36)}`,
    level, attitude: 'Brave',
  }));
}

// Copy the battle's Aeon snapshots back onto the real owned Aeons when a
// battle ends (EXP, levels, stats, SP spent). HP is restored to full after
// the fight — an interpretation for this local phase, logged in the build log:
// the doc never says battles leave Aeons hurt between fights, and a hurt
// party would make the next bot fight unwinnable without pots.
function copyBattleBack(battle) {
  // Post-battle refill (Dec 6, 2026 — Ruby rule): a regular battle leaves
  // the Aeon ready for the next fight — HP + SP both back to full.
  // Tournaments (future, Chris will make them) do NOT auto-heal between
  // rounds, so the refill is a per-battle-type rule, not a hard-coded
  // "always refill" — a tournament battle opts out by kind.
  const refill = shouldRefillAfterBattle(battleMeta);
  for (const oracle of battle.sides[0].party) {
    const real = state.oracles.find((o) => o.id === oracle.id);
    if (!real) continue;
    real.exp = oracle.exp;
    real.level = oracle.level;
    real.stats = { ...oracle.stats };
    real.maxHp = oracle.maxHp;
    real.maxSp = oracle.maxSp;
    real.sp = refill ? real.maxSp : oracle.sp;
    real.knownMoves = [...oracle.knownMoves];
    real.equippedMoves = [...oracle.equippedMoves];
    real.learnedSkills = [...(oracle.learnedSkills || [])];
    real.statStages = { atk: 0, def: 0, spAtk: 0, spDef: 0, spd: 0 };
    real.flinched = false;
    real.hp = refill ? real.maxHp : oracle.hp; // restored after a regular battle; tournaments heal up themselves
  }
}
// Post-battle refill rule (Dec 6, 2026): regular battles (bot, PvP
// challenge, quick match) refill HP + SP to full after the fight.
// Tournaments do NOT — the player must heal up (HP and SP) before the
// next round. `kind` is the battleMeta kind; anything that isn't a
// tournament refills.
function shouldRefillAfterBattle(meta) {
  return (meta?.kind || 'bot') !== 'tournament';
}

function finishBattle() {
  stopBattleMusic(); // the fight is over — the chiptune loop stops here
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
  // EXP bars for the win screen: per-Aeon fill from the progress it had
  // before the award to the progress it has after (100% when it leveled up).
  // EXP uses the existing formula — this only surfaces it.
  const pctInLevel = (exp, lv) => {
    if (lv >= LEVEL_CAP) return 100;
    const lo = expForLevel(lv), hi = expForLevel(lv + 1);
    return Math.max(0, Math.min(100, Math.round(((exp - lo) / (hi - lo)) * 100)));
  };
  const expBars = expEvents.map((e) => {
    const o = battleOracleById(battle, e.oracleId);
    const levelAfter = o.level;
    const levelsGained = e.levelsGained || 0;
    const levelBefore = Math.max(1, levelAfter - levelsGained);
    const expAfter = o.exp;
    const expBefore = Math.max(expForLevel(levelBefore), expAfter - e.amount);
    return {
      name: oracleDisplayName(o), amount: e.amount, levelsGained,
      levelBefore, levelAfter,
      fromPct: pctInLevel(expBefore, levelBefore),
      toPct: levelsGained > 0 ? 100 : pctInLevel(expAfter, levelAfter),
    };
  });

  copyBattleBack(battle);
  if (isBot && winner === 0) state.botWins = (state.botWins || 0) + 1;
  const botLucre = (isBot && winner === 0) ? lucrePayout('npc') : 0; // PROPOSED amounts
  if (botLucre) state.lucre += botLucre;
  // Level-10 town celebration (Chris, Dec 7, 2026): first time an Aeon
  // crosses level 10, the whole town celebrates. Once per Aeon.
  const celebration = [];
  for (const b of expBars) {
    if (b.levelBefore < 10 && b.levelAfter >= 10) celebration.push(b.name);
  }
  const newCelebrants = celebration.filter((n) => !state.celebratedLv10.includes(n));
  if (newCelebrants.length) state.celebratedLv10.push(...newCelebrants);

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
    winner, isBot, expGained, expLines, expBars, lucreDelta, streakBonus, streakAfter,
    candyAwarded, totalPvpWins: state.totalPvpWins, wager: meta.wager,
    celebration: newCelebrants, botWins: state.botWins || 0, botLucre,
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
  // One-shot animations from this round's new log events: the attacker's
  // move animation (from the move data's ANIMATION_KEYS), any send-outs,
  // and the defender's hit reaction + damage number (the action must be
  // visible in the scene itself — the log is secondary).
  const newEvents = activeBattle.log.slice(beforeLog);
  battleAnim = null;
  battleHit = null;
  battleHeal = null;
  battleTypeFx = null;
  for (let i = newEvents.length - 1; i >= 0; i--) {
    const ev = newEvents[i];
    if ((ev.type === 'damage' || ev.type === 'miss' || ev.type === 'heal' || ev.type === 'stat-stage' || ev.type === 'status') && ev.oracleId && ev.moveId) {
      const move = getMoveById(ev.moveId);
      if (move?.animation) { battleAnim = { oracleId: ev.oracleId, anim: move.animation }; break; }
    }
  }
  for (let i = newEvents.length - 1; i >= 0; i--) {
    const ev = newEvents[i];
    if (ev.type === 'damage' && ev.targetId && ev.damage > 0) {
      battleHit = { oracleId: ev.targetId, damage: ev.damage };
      // Ruby rule: the move's type effect plays on the defender (a
      // lightning bolt for a shock move, flames for fire…) — the effect
      // shows the move happening, then the damage number lands.
      const move = ev.moveId ? getMoveById(ev.moveId) : null;
      if (move?.type) battleTypeFx = { oracleId: ev.targetId, type: move.type };
      break;
    }
    if (ev.type === 'thorns' && ev.oracleId && ev.damage > 0) { battleHit = { oracleId: ev.oracleId, damage: ev.damage }; break; }
    if (ev.type === 'heal' && ev.oracleId && ev.healed > 0) { battleHeal = { oracleId: ev.oracleId, healed: ev.healed }; break; }
  }
  for (const ev of newEvents) {
    if (ev.type === 'send-out') battleThrowIn.add(ev.oracleId);
  }
  if (battleThrowIn.size) battleThrowInAt = Date.now();
  battleNotice = '';
  if (activeBattle.status === 'finished') finishBattle();
  render();
  // Clear the one-shot markers after they play (no re-render — the
  // keyframes are one-shot, so stripping the classes stops later renders
  // from replaying them).
  if (battleAnim || battleHit || battleHeal || battleThrowIn.size) {
    setTimeout(clearBattleAnims, 1100);
  }
}

// --- Ranch settle ---
// Applies the gains for the full hours since the last settle, against the
// shared daily budget (ranch.js chrGain) and the +10 per-Aeon cap. Called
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
  // Picks only ever hold battle-ready Aeons (Ranch'd Aeons can't fight).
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
  <p class="muted">The firewall's arena — where captured spirits test each other. Battles are turn-based: pick a move, the faster Aeon goes first (SPD, then level), and the first side to knock out all of the other's fighting Aeons wins.</p>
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
    <h3>2. Pick your Aeons (${pvpUi.format === '1v1' ? '1' : '2'} from your party of ${MAX_PARTY})</h3>
    ${party.length === 0 ? '<p class="muted">No Aeons in your party yet — hatch your egg in the Hatchery first.</p>' : ''}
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
    <p class="muted">Nobody on? Fight a decent bot instead. The bot draws a random Aeon out of only 5 — Boulderbit, Bloopfin, Sparkit, Cindercub, and Wisplet (placeholder roster; Chris picks the final 5).</p>
    <p>Challenge level:
      ${Object.entries(BOT_DIFFICULTIES).map(([key, d]) => `<button class="btn ${pvpUi.difficulty === key ? '' : 'ghost'}" data-pvp-difficulty="${key}" type="button">${d.label}</button>`).join('')}
    </p>
    <p><button class="btn" data-pvp-start-bot type="button">Start practice battle</button></p>
    <p class="muted">Trainer battles give half EXP and pay a little Lucre when you win — <strong>no Dex entries, no wager, no streak</strong>.</p>
    <p class="muted">NPC record: <strong>${state.botWins || 0} wins</strong> — trainers level up as you beat them (+1 level per 3 wins, up to +5 on Normal/Hard).</p>
  </div>
  ${wildEncounterHtml()}`;
}

// Pokemon-style status plate: name + level + status badge above chunky
// HP (green → yellow → red) and SP (blue) bars with the numbers beside.
// Visual rework only — the HP/SP values and logic are unchanged.
function battleFighterHtml(battle, sideIdx, partyIdx) {
  const oracle = battle.sides[sideIdx].party[partyIdx];
  const powerful = isPowerfulOracle(oracle);
  const movesUsed = oracle.powerfulMovesUsed || 0;
  const limit = oracle.move_limit || 2;
  const hpP = hpPct(oracle);
  const hpClass = hpP > 50 ? 'battle-bar__fill--hp-high' : hpP > 25 ? 'battle-bar__fill--hp-mid' : 'battle-bar__fill--hp-low';
  const spP = Math.max(0, Math.round((oracle.sp / Math.max(1, oracle.maxSp)) * 100));
  const status = oracle.status || null; // engine contract: null | confused | paralyzed | poisoned | infatuated
  const statusLabel = status ? STATUS_LABELS[status] : null;
  const hit = battleHit && battleHit.oracleId === oracle.id;
  return `<div class="battle-plate ${oracle.hp <= 0 ? 'battle-plate--fainted' : ''} ${hit && !animationsReduced() ? 'battle-plate--hit' : ''}">
    <p class="battle-plate__name"><strong>${esc(oracleDisplayName(oracle))}</strong>${genderMarkerHtml(oracle)} ${oracle.isShiny ? '★' : ''} <span class="battle-plate__level">Lv ${oracle.level}</span>${statusLabel ? ` <span class="battle-status-badge battle-status-badge--${esc(status)}">${esc(statusLabel[0])} ${esc(statusLabel[1])}</span>` : ''}${heldItemPillHtml(oracle.heldItem)}</p>
    <p class="battle-plate__type muted">${esc(oracle.type)} · Perfect opposite: <strong>${esc(perfectOppositeOf(oracle.type) || '—')}</strong></p>
    <div class="battle-bar-row"><span class="battle-bar__label">HP</span><div class="battle-bar battle-bar--hp" role="img" aria-label="HP ${oracle.hp} of ${oracle.maxHp}"><div class="battle-bar__fill ${hpClass}" data-battle-fill="hp" data-oracle-id="${esc(oracle.id)}" data-value="${hpP}" style="width:${hpP}%"></div></div><span class="battle-bar__nums" data-battle-nums="hp" data-oracle-id="${esc(oracle.id)}" data-value="${oracle.hp}" data-max="${oracle.maxHp}">${oracle.hp}/${oracle.maxHp}</span></div>
    <div class="battle-bar-row"><span class="battle-bar__label">SP</span><div class="battle-bar battle-bar--sp" role="img" aria-label="SP ${oracle.sp} of ${oracle.maxSp}"><div class="battle-bar__fill battle-bar__fill--sp" data-battle-fill="sp" data-oracle-id="${esc(oracle.id)}" data-value="${spP}" style="width:${spP}%"></div></div><span class="battle-bar__nums" data-battle-nums="sp" data-oracle-id="${esc(oracle.id)}" data-value="${oracle.sp}" data-max="${oracle.maxSp}">${oracle.sp}/${oracle.maxSp}</span></div>
    ${powerful ? `<p class="powerful-note">⚡ Powerful Aeon — ${movesUsed}/${limit} moves used${(oracle.timeout_turns || 2) === 1 ? ' · 1 turn to move or it times out' : ''}. Recalled Aeons cannot return in this battle.</p>` : ''}
  </div>`;
}

// Type move effects (Dec 6, 2026 — Ruby rule): a small inline-SVG effect
// per type, shown on the defender when a move lands — the move happening,
// not just a number. Jupitar = a lightning bolt striking down; Vulcan =
// flames; Neptune = a water splash; Terra = rock shards; Trivia = a
// moonbeam; Aether = light rays; Apollo = a sun flare; Minerva = a psychic
// swirl; Bellona = a steel slash; Nox = a shadow burst.
function battleTypeFxSvg(type) {
  const S = {
    Jupitar: `<svg viewBox="0 0 72 72" aria-hidden="true"><path d="M40 4 L18 40 h12 L26 68 L52 30 h-12 z" fill="#facc15" stroke="#a16207" stroke-width="2" stroke-linejoin="round"/></svg>`,
    Vulcan: `<svg viewBox="0 0 72 72" aria-hidden="true"><path d="M36 6 C44 20 56 26 56 42 a20 20 0 1 1 -40 0 C16 30 26 24 28 14 c4 6 6 8 8 8 c0 -6 -2 -10 0 -16z" fill="#f97316" stroke="#7c2d12" stroke-width="2" stroke-linejoin="round"/><path d="M36 34 c6 6 10 10 10 16 a10 10 0 1 1 -20 0 c0 -6 4 -10 10 -16z" fill="#fde047"/></svg>`,
    Neptune: `<svg viewBox="0 0 72 72" aria-hidden="true"><path d="M36 8 C48 24 56 32 56 44 a20 20 0 1 1 -40 0 C16 32 24 24 36 8z" fill="#38bdf8" stroke="#075985" stroke-width="2" stroke-linejoin="round"/><circle cx="28" cy="46" r="3" fill="#e0f2fe"/><circle cx="44" cy="50" r="2.5" fill="#e0f2fe"/><circle cx="36" cy="56" r="2" fill="#e0f2fe"/></svg>`,
    Terra: `<svg viewBox="0 0 72 72" aria-hidden="true"><path d="M20 52 L32 28 L44 44 L52 34 L60 52 z" fill="#a16207" stroke="#451a03" stroke-width="2" stroke-linejoin="round"/><path d="M12 56 L22 40 L30 52 z" fill="#92400e"/><path d="M46 58 L54 46 L62 58 z" fill="#78350f"/></svg>`,
    Trivia: `<svg viewBox="0 0 72 72" aria-hidden="true"><path d="M46 6 a26 26 0 1 0 6 50 a21 21 0 1 1 -6 -50z" fill="#c4b5fd" stroke="#5b21b6" stroke-width="2" stroke-linejoin="round"/><circle cx="52" cy="20" r="2.5" fill="#ede9fe"/><circle cx="58" cy="34" r="2" fill="#ede9fe"/></svg>`,
    Aether: `<svg viewBox="0 0 72 72" aria-hidden="true"><g stroke="#fde047" stroke-width="3" stroke-linecap="round"><path d="M36 6 v12 M36 54 v12 M6 36 h12 M54 36 h12 M15 15 l8 8 M49 49 l8 8 M57 15 l-8 8 M23 49 l-8 8"/></g><circle cx="36" cy="36" r="10" fill="#fef9c3" stroke="#a16207" stroke-width="2"/></svg>`,
    Apollo: `<svg viewBox="0 0 72 72" aria-hidden="true"><circle cx="36" cy="36" r="16" fill="#facc15" stroke="#b45309" stroke-width="2"/><g stroke="#f59e0b" stroke-width="3" stroke-linecap="round"><path d="M36 8 v8 M36 56 v8 M8 36 h8 M56 36 h8 M16 16 l6 6 M50 50 l6 6 M56 16 l-6 6 M22 50 l-6 6"/></g></svg>`,
    Minerva: `<svg viewBox="0 0 72 72" aria-hidden="true"><path d="M36 10 a26 26 0 1 1 -26 26" fill="none" stroke="#a855f7" stroke-width="4" stroke-linecap="round"/><path d="M36 22 a14 14 0 1 1 -14 14" fill="none" stroke="#c084fc" stroke-width="4" stroke-linecap="round"/><circle cx="36" cy="36" r="5" fill="#e9d5ff" stroke="#7e22ce" stroke-width="2"/></svg>`,
    Bellona: `<svg viewBox="0 0 72 72" aria-hidden="true"><path d="M14 58 L52 20 L58 14 L60 22 L22 60 z" fill="#cbd5e1" stroke="#475569" stroke-width="2" stroke-linejoin="round"/><path d="M52 20 L58 14 L64 20 L58 26 z" fill="#94a3b8"/><path d="M10 62 L18 54" stroke="#64748b" stroke-width="4" stroke-linecap="round"/></svg>`,
    Nox: `<svg viewBox="0 0 72 72" aria-hidden="true"><path d="M36 8 C50 20 58 28 58 42 a22 22 0 1 1 -44 0 C14 28 22 20 36 8z" fill="#4c1d95" stroke="#1e1b4b" stroke-width="2" stroke-linejoin="round"/><circle cx="28" cy="38" r="3" fill="#a78bfa"/><circle cx="44" cy="44" r="2.5" fill="#a78bfa"/><circle cx="36" cy="52" r="2" fill="#a78bfa"/></svg>`,
  };
  return S[type] || S.Nox;
}

// The field sprite: STILL by default (no idle hop/bob/drift on the battle
// field — Chris's rule, and it costs no bandwidth). Only the throw-in and
// the attack lunge/spin/burst/glow/flash animate, once each.
// The player's Aeon is shown FROM BEHIND: the existing front sprite
// flipped horizontally + scaled up — a placeholder until true back-view
// sprites exist.
function battleFighterSpriteHtml(battle, sideIdx, partyIdx) {
  const oracle = battle.sides[sideIdx].party[partyIdx];
  const isYou = sideIdx === 0;
  const size = isYou ? 'lg' : 'md';
  const reduced = animationsReduced();
  const anim = battleAnim && battleAnim.oracleId === oracle.id ? battleAnim.anim : null;
  const throwIn = battleThrowIn.has(oracle.id) && Date.now() - battleThrowInAt < 1500;
  // Status FX: the persistent status shows while it lasts (hearts for
  // infatuation), falling back to the most recent matching log event.
  const fx = oracle.status || battleStatusFxFor(battle, oracle.id);
  const hit = battleHit && battleHit.oracleId === oracle.id;
  const heal = battleHeal && battleHeal.oracleId === oracle.id;
  const typeFx = battleTypeFx && battleTypeFx.oracleId === oracle.id ? battleTypeFx.type : null;
  const classes = [
    'battle-fighter__sprite',
    isYou ? 'battle-fighter__sprite--you' : 'battle-fighter__sprite--foe',
    isYou ? 'battle-back' : '',
    anim && !reduced ? `battle-atk--${anim}` : '',
    throwIn && !reduced ? (isYou ? 'battle-throw-in--you' : 'battle-throw-in--foe') : '',
    hit && !reduced ? 'battle-hit' : '',
    oracle.hp <= 0 ? 'battle-fighter__sprite--fainted' : '',
  ].filter(Boolean).join(' ');
  const fxText = fx === 'confused' ? '✦ ✦' : fx === 'paralyzed' ? '⚡' : fx === 'poisoned' ? '● ●' : fx === 'infatuated' ? '💕' : '';
  return `<div class="${classes}">
    ${fx ? `<span class="battle-status-fx battle-status-fx--${fx}" aria-hidden="true">${fxText}</span>` : ''}
    ${typeFx && !reduced ? `<span class="battle-type-fx" aria-hidden="true">${battleTypeFxSvg(typeFx)}</span>` : ''}
    ${hit ? `<span class="battle-dmg-num" aria-hidden="true">-${battleHit.damage}</span>` : ''}
    ${heal ? `<span class="battle-dmg-num battle-dmg-num--heal" aria-hidden="true">+${battleHeal.healed}</span>` : ''}
    ${spriteHtml(oracle, size, { still: true })}
  </div>`;
}

// One green EXP bar per Aeon on the win screen, filling from the progress
// it had before the award to the progress it has after (100% + "Leveled
// up!" when it crossed a level). Most Aeons start at level 1, so the
// first win fills from 0% — visible and satisfying by design.
function expBarHtml(bar) {
  return `<div class="battle-exp-bar">
    <p><strong>${esc(bar.name)}</strong> +${bar.amount} EXP${bar.levelsGained ? ` — <span class="battle-exp-bar__levelup">Leveled up! Lv ${bar.levelAfter}</span>` : ''}</p>
    <div class="battle-exp-bar__track" role="img" aria-label="Experience ${bar.toPct} percent to next level">
      <div class="battle-exp-bar__fill" style="--exp-from:${bar.fromPct}%;--exp-to:${bar.toPct}%;width:${bar.toPct}%"></div>
    </div>
    <p class="muted">Lv ${bar.levelBefore} → Lv ${bar.levelAfter}</p>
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
    // Win fanfare — once per result, only when sound is on.
    if (won && shouldPlayMusic(state.options) && fanfarePlayedFor !== r) {
      fanfarePlayedFor = r;
      playWinFanfare();
    }
    // The result is a game screen, not a receipt: a big VICTORY / DEFEAT
    // banner and the player's surviving Aeons standing in it.
    const survivors = activeBattle ? activeBattle.sides[0].party.filter((o) => o.hp > 0) : [];
    return `<h2>PvP — ${draw ? 'Draw' : won ? 'You won!' : 'You lost'}</h2>
    <div class="neon-card battle-result">
      <div class="battle-result__banner battle-result__banner--${won ? 'win' : draw ? 'draw' : 'loss'}" role="status">${won ? '★ VICTORY! ★' : draw ? 'DRAW' : 'DEFEAT'}</div>
      ${survivors.length ? `<div class="battle-result__party">${survivors.map((o) => spriteHtml(o, 'sm', { still: true })).join('')}</div>` : ''}
      <p><strong>${draw ? 'A draw — nobody wins, nobody loses.' : won ? `Victory over ${esc(r.foeName)}!` : `${esc(r.foeName)} won this one.`}</strong></p>
      ${r.celebration?.length ? celebrationHtml(r.celebration) : ''}
      <h3>EXP gained</h3>
      ${won && r.expBars?.length ? `<div class="battle-exp-bars">${r.expBars.map(expBarHtml).join('')}</div>` : ''}
      <ul class="move-list">${r.expLines.length ? r.expLines.map((l) => `<li>${esc(l)}</li>`).join('') : '<li class="muted">No EXP this time.</li>'}</ul>
      ${r.isBot ? `<p class="muted">Trainer battle — half EXP${r.botLucre ? `, +${r.botLucre} Lucre` : ''}. No wager, no streak, no Dex entries.</p>` : `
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
  const isBot = meta.kind === 'bot';
  // Arena rule: grassy field for practice-bot battles, rocky ember field
  // for real PvP.
  const arena = isBot ? 'grass' : 'rock';
  const trainer = meta.trainer || null;
  const bench = mySide.bench.map((pi) => mySide.party[pi]);
  const usableItems = (state.bag.items || []).filter((i) => i.qty > 0 && (CONSUMABLES[i.id] || ['health-pot','sp-pot','love-potion','mighty-health-pot','mighty-sp-pot','grand-elixir'].includes(i.id)));
  const trainerHtml = trainer ? `<div class="battle-trainer" title="${esc(trainer.name)} — the practice bot's trainer">
    <div class="battle-trainer__art">${trainer.svg}</div>
    <p class="battle-trainer__name">${esc(trainer.name)}</p>
  </div>` : '';
  const movePanel = `<div class="battle-panel">${mySide.active.map((partyIdx, slot) => {
    const oracle = mySide.party[partyIdx];
    const moves = availableMoves(oracle, { powerfulActive: true });
    const affordable = affordableMoves(oracle, { powerfulActive: true });
    const chosen = battleChoices[slot];
    const buttons = moves.map((m) => {
      const canAfford = m.spCost <= oracle.sp;
      const dotColor = TYPE_COLORS[m.type] || '#8a6d3b';
      return `<button class="btn move-btn ${chosen === m.id ? 'move-btn--chosen' : ''} ${canAfford ? '' : 'move-btn--grey'}" data-battle-move="${esc(m.id)}" data-battle-slot="${slot}" type="button" ${canAfford ? '' : 'disabled'}><span class="move-type-dot" style="background:${dotColor}" aria-hidden="true"></span>${esc(m.name)} · ${esc(m.type)} · ${m.power ? `${m.power} pow` : 'Status'} · ${m.spCost} SP${canAfford ? '' : ' — not enough SP'}</button>`;
    }).join('');
    const nudgeBtn = affordable.length === 0
      ? `<button class="btn move-btn move-btn--nudge" data-battle-move="${esc(NUDGE.id)}" data-battle-slot="${slot}" type="button">${esc(NUDGE.name)} — free fallback (all SP spent, ${NUDGE.power} power, ${NUDGE.accuracy}% accuracy)</button>` : '';
    return `<div class="battle-moves">
      <p><strong>${esc(oracleDisplayName(oracle))}</strong> — pick a move:</p>
      <div class="move-grid">${buttons}${nudgeBtn}</div>
      ${chosen ? `<p class="muted">Chosen: ${esc((getMoveById(chosen) || {}).name || chosen)} — waiting for your other Aeon…</p>` : ''}
    </div>`;
  }).join('')}</div>`;
  const bagPanel = usableItems.length ? `<div class="battle-panel">
    <p><strong>Use an item — it takes the turn.</strong> Your Aeon doesn't attack this round; the foe still does.</p>
    ${usableItems.map((item) => {
      const def = ITEM_DEFS[item.id];
      const effect = CONSUMABLES[item.id]?.description || (item.id === 'health-pot' ? 'restores 20 HP' : item.id === 'sp-pot' ? 'restores 10 SP' : item.id === 'mighty-health-pot' ? 'restores 50 HP' : item.id === 'mighty-sp-pot' ? 'restores 25 SP' : item.id === 'grand-elixir' ? 'restores all HP and all SP' : 'infatuates the foe for 3 turns — opposite genders only');
      return `<p><button class="btn battle-item-btn" data-battle-use-item="${esc(item.id)}" type="button">${itemIconHtml(item.id)}<span class="battle-item-btn__name">${esc(def.name)}</span><span class="battle-item-btn__qty">×${item.qty}</span><span class="battle-item-btn__effect">— ${effect}</span></button></p>`;
    }).join('')}
  </div>` : `<div class="battle-panel"><p class="muted">No usable items in your Bag — potions, drinks, tonics, and cures from The Alchemist show up here when you have them.</p></div>`;
  const switchPanel = bench.length ? `<div class="battle-panel">
    <p><strong>Switching takes the turn.</strong> Your Aeon doesn't attack this round; the foe still does. The new Aeon comes in with a throw-in.</p>
    ${bench.map((o) => {
      const benchIdx = mySide.party.indexOf(o);
      return mySide.active.map((pi, slot) => {
        const out = mySide.party[pi];
        return `<p><button class="btn" data-battle-switch="${benchIdx}" data-battle-slot="${slot}" type="button">Send in ${esc(oracleDisplayName(o))} (Lv ${o.level}) — swap out ${esc(oracleDisplayName(out))}</button></p>`;
      }).join('');
    }).join('')}
  </div>` : `<div class="battle-panel"><p class="muted">No bench Aeon to switch in — in 1v1 your party fights with just the one Aeon out; in 2v2 the third party member waits on the bench.</p></div>`;
  const menuHtml = `<div class="battle-menu" role="group" aria-label="Battle menu">
    ${BATTLE_VINE_SVG}
    <div class="battle-menu__grid">
      <button class="battle-menu__btn ${battleUi.panel === 'moves' ? 'battle-menu__btn--active' : ''}" data-battle-menu="moves" type="button">⚔️ Attack</button>
      <button class="battle-menu__btn" data-battle-escape type="button">💨 Escape${isBot ? '' : '<small>(forfeit in PvP)</small>'}</button>
      <button class="battle-menu__btn ${battleUi.panel === 'bag' ? 'battle-menu__btn--active' : ''}" data-battle-menu="bag" type="button">🎒 Bag</button>
      <button class="battle-menu__btn ${battleUi.panel === 'switch' ? 'battle-menu__btn--active' : ''}" data-battle-menu="switch" type="button" ${bench.length ? '' : 'disabled'}>🔄 Switch</button>
    </div>
    ${bench.length ? '' : '<p class="battle-menu__note">Switch is off — no bench Aeon in this battle.</p>'}
  </div>`;

  return `<h2>PvP — ${esc(meta.format)} vs ${esc(meta.foeName)}</h2>
  <div class="neon-card battle-arena">
    <p class="muted">Round ${battle.round + 1} · ${esc(isBot ? `Practice bot (${BOT_DIFFICULTIES[meta.difficulty]?.label || meta.difficulty})` : 'Real PvP')} · Wager: ${meta.wager ? `${meta.wager} Lucre` : 'friendly (0 Lucre)'}${isBot ? ' · Trainer battles pay half EXP + a little Lucre on a win — no Dex, no streak.' : ''}</p>
    <div class="battle-layout">
      <div class="battle-scene battle-scene--${arena}">
        ${battleArenaSceneHtml(arena)}
        <div class="battle-field">
          <div class="battle-field__cell battle-field__foe-plate">${foeSide.active.map((pi) => battleFighterHtml(battle, 1, pi)).join('') || '<p class="muted">No Aeons out.</p>'}</div>
          <div class="battle-field__cell battle-field__foe-sprites">${trainerHtml}${foeSide.active.map((pi) => battleFighterSpriteHtml(battle, 1, pi)).join('') || '<p class="muted">No Aeons out.</p>'}</div>
          <div class="battle-field__cell battle-field__you-sprites"><div class="battle-trainer battle-trainer--you" title="You — your trainer avatar">
    <div class="battle-trainer__art">${playerAvatarBackSvg()}</div>
    <p class="battle-trainer__name">You</p>
  </div>${mySide.active.map((pi) => battleFighterSpriteHtml(battle, 0, pi)).join('') || '<p class="muted">No Aeons out.</p>'}</div>
          <div class="battle-field__cell battle-field__you-plate">${mySide.active.map((pi) => battleFighterHtml(battle, 0, pi)).join('') || '<p class="muted">No Aeons out.</p>'}</div>
        </div>
      </div>
      ${menuHtml}
    </div>
    ${battleNotice ? `<p class="note">${esc(battleNotice)}</p>` : ''}
    ${battleUi.panel === 'moves' ? movePanel : battleUi.panel === 'bag' ? bagPanel : switchPanel}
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
        <button class="btn ghost" data-ranch-play="${esc(oracle.id)}" type="button">Play with Aeon</button>
        <button class="btn ghost" data-ranch-add type="button">Add another Aeon</button>
        <button class="btn ghost" data-ranch-giveaway="${esc(oracle.id)}" type="button">Give away Aeon</button>
      </p>
      <p class="muted">Feed uses the usual care for now (+5 Happiness, 3-hour cooldown) — there is no feed item in the Bag yet; Chris to confirm what Aeons eat.</p>
      <p><button class="btn" data-ranch-pickup="${esc(oracle.id)}" type="button">Pick up</button></p>
    </article>`;
  };

  // The Ranch field (Dec 6, 2026) — its OWN section, not the hero: the same
  // Ranch background re-framed (lower crop, warm morning tint, fence strip),
  // with the Aeons actually in it, hopping and drifting toward each other.
  // Sample residents join the field too (Dec 6, 2026 fix): otherwise a Ranch
  // with no dropped-off Aeon looks dead, and the whole point of the Ranch
  // is a few Aeons hopping around and socializing. Samples are marked.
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
    }).join('') : `<p class="ranch-field__empty">Nobody is playing in the field right now — drop an Aeon off below and it will show up here, hopping around with the others.</p>`}
  </div>`;

  return `
  <h2>Aeon Ranch</h2>
  <p class="muted">The bottom part of the Sanctuary — where captured spirits play, socialize, and learn from each other. Drop an Aeon off, pick a Ranch Aeon to spend time with, and pick it back up whenever you like. While it's here it's out of your party — it can't battle until you pick it up.</p>
  ${fieldHtml}
  <div class="neon-card ranch-budget">
    <p><strong>Daily CHR budget: ${state.ranch.dailyBudgetUsedHours}h used of ${DAILY_CHR_BUDGET_HOURS}h</strong> (${budgetLeft}h left today — resets tomorrow). The 5 hours are shared across ALL of your Aeons: 2 hours on one + 3 hours on another = the day's budget used. When the budget is used up, Aeons can still visit and socialize, but they earn no more CHR until tomorrow — Familiarity and Happiness still accrue.</p>
    <p class="muted">CHR grows by time at the Ranch — <strong>Kindred signs +1 per 45 minutes, Good and Neutral +1 per hour, Clash +1 per 2 hours</strong> (but Clash pairs learn Familiarity 10% faster). Up to +${RANCH_CHR_CAP} total per Aeon. A shared interest or attitudes that get along lifts a pair one tier — a Clash pair with something in common softens to Neutral. CHR is social-only — it makes an Aeon warmer, more precise, and more helpful when it talks to you, and faster at learning here. It never adds battle power.</p>
    ${lastRanchNote ? `<p class="ranch-note">🌾 ${esc(lastRanchNote)}</p>` : ''}
  </div>

  <h3>Your Aeons at the Ranch (${dropoffs.length})</h3>
  <div class="oracle-grid">${dropoffs.length ? dropoffs.map(dropoffCard).join('') : '<p class="muted">Nobody is at the Ranch right now. Drop an Aeon off below.</p>'}</div>

  <h3 id="ranchDropoffPicker">Drop an Aeon off</h3>
  <div class="oracle-grid" id="ranchDropoffGrid">
    ${myOracles.filter((o) => !isAtRanch(o.id)).map((o) => `
    <article class="neon-card oracle-card">
      ${spriteHtml(o, 'sm')}
      <h3>${esc(oracleDisplayName(o))} ${o.isShiny ? '★' : ''}</h3>
      <p>${esc(o.type)} · Lv ${o.level} · CHR ${o.stats.chr} · Ranch CHR +${o.ranchChrGained || 0}/${RANCH_CHR_CAP}</p>
      <p class="muted">Spend time with:</p>
      <p>${samples.map((s) => `<button class="btn ghost" data-ranch-drop="${esc(o.id)}" data-ranch-partner="${esc(s.id)}" type="button">${esc(s.name)} (${esc(s.type)})</button>`).join(' ')}</p>
    </article>`).join('') || '<p class="muted">No Aeons to drop off — hatch your egg in the Hatchery first.</p>'}
  </div>

  <h3>Ranch residents — other users' Aeons</h3>
  <p class="muted">Owners choose which of their Aeons to place in the Ranch — nothing is displayed without the owner choosing it. The residents below are <strong>sample Ranch residents (placeholder stand-ins built from the species data, for local verification)</strong> — real residents from other users arrive with accounts.</p>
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
    const ownedOracle = state.oracles.find((x) => x.speciesId === species.id);
    const symbol = entrySymbol(state.dex, species.id);
    const show = (key) => reveals.includes(key);
    const okaySkills = species.skills.filter((s) => s.rating === 'Okay').map((s) => s.name);
    return `<article class="neon-card dex-card">
      ${spriteHtml({ speciesId: species.id, name: species.name, type: species.type, isShiny: false }, 'sm')}
      <h3>${esc(species.name)}${ownedOracle ? genderMarkerHtml(ownedOracle) : ''}</h3>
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
  <p class="muted">The Aeon wiki — a bestiary of every species, ones you have owned, ones you traded away, and ones you have only seen. Seen in battle or at the Ranch registers the entry. Owning a species shows everything immediately; the owned symbol stays <strong>empty</strong> for a species you have never owned, even if you have unlocked its full info by battling it 15 times — that empty slot is the collector's itch.</p>
  <p><strong>${seenCount}/10 seen · ${ownedCount}/10 owned (now or ever)</strong></p>
  <div class="dex-grid">${cards}</div>
  <p class="muted">Tiers: seen → name only · 5 battles → skillset + element · 10 battles → specialties + skills + traits · 15 battles → weakness + not-good-at + full description · owned → everything immediately. Bot battles never register Dex entries — only real battles and Ranch encounters do.</p>`;
}

// --- Mall (#/mall) ---
// Cosmetics only, visual only — a dressed-up Aeon fights exactly like a
// plain one. Bought with Lucre (client-side deduction; the best-effort state
// sync carries it — server-authoritative purchase is a later hardening item).
// The first-visit walk-in animation is Phase 4 (Hawkins): this page records
// the visit in `mallFirstVisitSeen` (the hook for it) and walks straight in.
// There is deliberately NO "Replay the walk-in" button yet — it arrives
// with the Phase 4 animation.
function mallItemControls(item) {
  const shop = MALL_SHOPS.find((s) => s.id === item.shopId);
  const accountWide = ['frame', 'background'].includes(item.slot);
  // Consumables + held items live in the Bag (stackable) — always buyable
  // while affordable and the Bag has room; "owned" doesn't apply.
  if (item.slot === 'consumable' || item.slot === 'held') {
    const inBag = state.bag.items.find((i) => i.id === item.id);
    const afford = state.lucre >= item.priceLucre;
    return `<p><strong>${item.priceLucre} Lucre</strong>${inBag ? ` · In your Bag ×${inBag.qty}` : ''}</p>
      <p><button class="btn" data-mall-buy="${esc(item.id)}" type="button" ${afford ? '' : 'disabled'}>Buy for ${item.priceLucre} Lucre</button>
      ${afford ? '' : `<span class="muted">Not enough Lucre — you hold ${state.lucre}.</span>`}</p>
      <p class="muted">${item.slot === 'held' ? 'Held item — equip it on an Aeon from My Aeons or the Bag.' : 'Goes straight into your Bag, ready for battle.'}</p>`;
  }
  // Trainer clothes live in the avatar wardrobe — owned means the style is
  // unlocked in the avatar editor, not in state.mall.owned.
  if (item.slot.startsWith('trainer-')) {
    const owned = ownsTrainerStyle(state.avatar, item.id);
    if (!owned) {
      const afford = state.lucre >= item.priceLucre;
      return `<p><strong>${item.priceLucre} Lucre</strong></p>
        <p><button class="btn" data-mall-buy="${esc(item.id)}" type="button" ${afford ? '' : 'disabled'}>Buy for ${item.priceLucre} Lucre</button>
        ${afford ? '' : `<span class="muted">Not enough Lucre — you hold ${state.lucre}.</span>`}</p>
        <p class="muted">Unlocks this style in the avatar editor.</p>`;
    }
    return `<p><span class="pill"><b>Owned</b></span> <span class="muted">In your wardrobe — pick it in the avatar editor (Options or My Aeons).</span></p>`;
  }
  const owned = ownsItem(state.mall, item.id);
  if (!owned) {
    const afford = state.lucre >= item.priceLucre;
    return `<p><strong>${item.priceLucre} Lucre</strong></p>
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
      : '<p class="muted">No Aeons to dress yet — hatch your egg first.</p>';
  }
  return `<p><span class="pill"><b>Owned</b></span> <span class="muted">Bought items stay yours — unequippable, never resold for Lucre.</span></p>${equipHtml}`;
}


// --- Aeon Mall overhaul (Dec 7, 2026): map stand, fountain intro,
// Jimbob's shack. Original code-drawn art, themed game UI only. ---
let jimbobUi = { stage: 'talk' }; // talk | buy | sell
let wildUi = { speciesId: null, level: 1, message: '' };
let welcomeUi = { step: 0 };

function mallFountainIntroHtml() {
  return `<div class="mall-intro" role="img" aria-label="The Breachlings Mall atrium — a fountain plaza ringed by glowing storefronts">
    <svg viewBox="0 0 800 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><linearGradient id="mallSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b1b4d"/><stop offset=".6" stop-color="#173a5e"/><stop offset="1" stop-color="#0d2137"/></linearGradient></defs>
      <rect width="800" height="300" fill="url(#mallSky)"/>
      ${[60,180,300,470,590,700].map((x,i)=>`<g class="mall-intro__shop" style="animation-delay:${i*0.35}s"><rect x="${x}" y="90" width="92" height="130" rx="8" fill="#1a1a2e" stroke="${['#ff7ac0','#00e5ff','#ffd28a','#39ff88','#b967ff','#ff9a00'][i]}" stroke-width="3"/><rect x="${x+14}" y="120" width="64" height="52" rx="5" fill="#ffe9b0" opacity=".85"/><path d="M${x-6} 92 L${x+46} 62 L${x+98} 92 Z" fill="${['#ff7ac0','#00e5ff','#ffd28a','#39ff88','#b967ff','#ff9a00'][i]}" opacity=".8"/></g>`).join('')}
      <ellipse cx="400" cy="262" rx="190" ry="26" fill="#123a52" stroke="#8ef4ff" stroke-width="2"/>
      <g class="mall-intro__fountain"><path d="M400 262 Q360 170 318 196 M400 262 Q400 150 400 178 M400 262 Q440 170 482 196" fill="none" stroke="#aee6ff" stroke-width="5" stroke-linecap="round" class="mall-intro__jets"/><circle cx="400" cy="176" r="9" fill="#dff6ff"/><rect x="388" y="196" width="24" height="52" rx="6" fill="#8b6f47"/></g>
      ${[120,250,400,550,680].map((x,i)=>`<circle cx="${x}" cy="${36+(i%2)*16}" r="7" fill="#ffd28a" class="mall-intro__lantern" style="animation-delay:${i*0.5}s"/>`).join('')}
      <text x="400" y="46" text-anchor="middle" font-size="30" font-weight="900" fill="#fff3d6" letter-spacing="3">THE AEON MALL</text>
    </svg>
    <p class="mall-intro__caption">Fountains, lanterns, and every shop in town under one roof. Train, battle, dress up, shop — make it nicer.</p>
  </div>`;
}

function mallMapStandHtml() {
  return `<div class="mall-mapstand">
    <div class="mall-mapstand__board">
      <div class="mall-mapstand__title">📍 YOU ARE HERE</div>
      <div class="mall-mapstand__sub">AEON MALL DIRECTORY — pick a sign, step inside</div>
      <div class="mall-mapstand__list">
      ${MALL_SHOPS.map((s) => {
        const meta = MALL_SHOP_SIGNS[s.id] || { sign: '#00e5ff', cat: s.tagline };
        return `<button type="button" class="mall-mapstand__row${s.locked ? ' is-locked' : ''}" data-mall-shop="${esc(s.id)}" style="--sign:${meta.sign}">
          <span class="mall-mapstand__pin" aria-hidden="true">●</span>
          <span class="mall-mapstand__name">${esc(s.name)}</span>
          <span class="mall-mapstand__desc">${esc(s.tagline)} — ${esc(s.blurb.split('.')[0])}.</span>
          <span class="mall-mapstand__badge">${s.locked ? 'COMING SOON' : 'OPEN'}</span>
        </button>`;
      }).join('')}
      </div>
    </div>
    <div class="mall-mapstand__post" aria-hidden="true"></div>
  </div>`;
}

function jimbobSceneSvg() {
  return `<svg viewBox="0 0 800 340" role="img" aria-label="Jimbob's crooked wooden shack" class="jimbob-scene">
    <rect width="800" height="340" fill="#241a10"/>
    <g class="jimbob-shack">
      ${[0,1,2,3,4,5,6,7].map(i=>`<rect x="${90+i*78}" y="${70+(i%2)*7}" width="72" height="230" rx="4" fill="${i%2?'#7a5230':'#8a5f36'}" stroke="#4a2f18" stroke-width="3" transform="rotate(${i%2?1.2:-1} ${126+i*78} 300)"/>`).join('')}
      <path d="M60 86 L400 26 L748 96 L730 122 L400 60 L78 114 Z" fill="#5a3a1e" stroke="#3a2410" stroke-width="4"/>
      <g transform="rotate(-3 400 92)"><rect x="252" y="62" width="296" height="58" rx="8" fill="#a9743f" stroke="#4a2f18" stroke-width="4"/><text x="400" y="102" text-anchor="middle" font-size="36" font-weight="900" fill="#fff3d6" letter-spacing="2">JIMBOB'S</text></g>
      <rect x="330" y="190" width="140" height="112" rx="6" fill="#2a1a0c" stroke="#4a2f18" stroke-width="4"/>
      <rect x="130" y="150" width="150" height="92" rx="6" fill="#ffe9b0" opacity=".9" stroke="#4a2f18" stroke-width="4"/>
      <rect x="524" y="150" width="150" height="92" rx="6" fill="#ffe9b0" opacity=".9" stroke="#4a2f18" stroke-width="4"/>
      ${[160,205,250,554,599,644].map((x,i)=>`<circle cx="${x}" cy="${196-(i%2)*22}" r="14" fill="${['#ff7ac0','#39ff88','#ffd28a','#00e5ff','#b967ff','#ff9a00'][i]}" class="jimbob-shelf-item" style="animation-delay:${i*0.3}s"/>`).join('')}
      ${[110,300,500,690].map(x=>`<circle cx="${x}" cy="132" r="5" fill="#c9c9d6"/><circle cx="${x+16}" cy="286" r="5" fill="#c9c9d6"/>`).join('')}
    </g>
    <g class="jimbob-owner" aria-hidden="true">
      <circle cx="400" cy="196" r="26" fill="#e8b88a" stroke="#20203a" stroke-width="3"/>
      <path d="M376 206 Q400 252 424 206 L418 240 Q400 256 382 240 Z" fill="#c9c9d6" stroke="#20203a" stroke-width="2"/>
      <path d="M372 182 Q400 160 428 182 L428 172 Q400 152 372 172 Z" fill="#8a5a2b" stroke="#20203a" stroke-width="2"/>
      <rect x="368" y="176" width="64" height="9" rx="4" fill="#6b4423"/>
      <circle cx="390" cy="196" r="3" fill="#20203a"/><circle cx="410" cy="196" r="3" fill="#20203a"/>
      <rect x="372" y="238" width="56" height="64" rx="6" fill="#2b6cb0" stroke="#20203a" stroke-width="3"/>
      <rect x="380" y="238" width="10" height="30" fill="#2b6cb0" stroke="#20203a" stroke-width="2"/><rect x="410" y="238" width="10" height="30" fill="#2b6cb0" stroke="#20203a" stroke-width="2"/>
      <circle cx="385" cy="272" r="4" fill="#ffd28a"/><circle cx="415" cy="272" r="4" fill="#ffd28a"/>
      <path d="M372 250 L344 286 M428 250 L458 282" stroke="#e8b88a" stroke-width="13" stroke-linecap="round"/>
      <circle cx="462" cy="278" r="10" fill="#ffd28a" stroke="#b8860b" stroke-width="3"/>
    </g>
  </svg>`;
}

function jimbobsHtml(shop) {
  const stock = itemsForShop(shop.id);
  const sellable = state.bag.items.filter((i) => getMallItem(i.id)?.shopId === 'jimbobs' && getMallItem(i.id)?.slot === 'held');
  let inner = '';
  if (jimbobUi.stage === 'buy') {
    inner = `<div class="jimbob-shelves">${stock.map((item, i) => `
      <article class="jimbob-shelf" style="animation-delay:${(i % 5) * 0.25}s">
        <div class="jimbob-shelf__item" aria-hidden="true">${['🥾','🪤','🥊','🔍','🔥','💧','⚡','🌙','🛡️','🦷','💿'][i] || '✦'}</div>
        <h3>${esc(item.name)}</h3><p class="muted">${esc(item.blurb)}</p>
        ${mallItemControls(item)}
      </article>`).join('')}</div>`;
  } else if (jimbobUi.stage === 'sell') {
    inner = sellable.length ? `<div class="jimbob-shelves">${sellable.map((i) => { const item = getMallItem(i.id); return `
      <article class="jimbob-shelf"><h3>${esc(item.name)} ×${i.qty}</h3>
      <p class="muted">Jimbob pays ${Math.floor(item.priceLucre / 2)} Lucre (half of ${item.priceLucre}).</p>
      <p><button class="game-btn game-btn--wood" data-jimbob-sell="${esc(item.id)}" type="button">Sell one for ${Math.floor(item.priceLucre / 2)} Lucre</button></p></article>`; }).join('')}</div>`
      : '<p class="muted">Jimbob squints at your Bag. “Ain\'t got none of my gear in there, friend. I only buy back my own kind of goods.”</p>';
  }
  return `
  <p><button class="game-btn game-btn--wood" data-mall-shop="" type="button">← Back to the mall map</button></p>
  <h3>Jimbob's — Held gear &amp; traps</h3>
  <div class="mall-shop-scene">${jimbobSceneSvg()}</div>
  <div class="dialogue-box">
    <p><strong>Jimbob:</strong> “Well hey there! Mind the loose boards. Everything here's got a catch — helps ya one way, bites ya another. That's honest gear.”</p>
    <p class="dialogue-choices">
      <button class="game-btn game-btn--wood" data-jimbob-stage="buy" type="button">Can I see your items?</button>
      <button class="game-btn game-btn--wood" data-jimbob-stage="sell" type="button">Sell my items</button>
    </p>
    <p class="muted">🎵 Shopping tune: <audio controls preload="none" loop src="audio/sunny-town-square-loop.mp3" style="vertical-align:middle;max-width:220px"></audio></p>
  </div>
  ${inner}`;
}

function celebrationHtml(names) {
  return `<div class="town-celebration" role="status">
    <div class="town-celebration__confetti" aria-hidden="true">${Array.from({length:24},(_,i)=>`<span style="left:${(i*41)%100}%;animation-delay:${(i%8)*0.3}s;background:${['#ff7ac0','#ffd28a','#39ff88','#00e5ff','#b967ff'][i%5]}"></span>`).join('')}</div>
    <h3>🎉 The whole town is celebrating ${esc(names.join(' & '))}!</h3>
    <p>Level 10! Wren hangs lanterns, Bud rings the kiosk bell, Jimbob fires his hat into the air and misses catching it. Everyone came out for this one.</p>
    <p class="muted">“That's our Aeon!” — the whole Sanctuary, probably in unison.</p>
  </div>`;
}

function welcomeHtml() {
  const scenes = [
    { title: 'Breachlings: a little town, a big sky', text: 'Welcome to Breachlings — raise the Aeons who broke the firewall. They settled in this cozy town to live, train, and get into friendly trouble. Wren keeps the lanterns lit for newcomers like you.' },
    { title: 'Your first friend is waiting', text: 'An egg is resting in the Hatchery. Use the site, and it hatches into your partner Aeon. Train it, battle with it, dress it up — it grows with you.' },
    { title: 'The daily loop', text: 'Check in for Lucre, train at the Ranch, battle trainers who get tougher as you win, and spend it all at the Breachlings Mall. Small days, steady heart.' },
  ];
  const s = scenes[Math.min(welcomeUi.step, scenes.length - 1)];
  const last = welcomeUi.step >= scenes.length - 1;
  return `<div class="welcome-scene">
    <svg viewBox="0 0 800 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="800" height="240" fill="#bfe3f2"/>
      <circle cx="680" cy="52" r="34" fill="#fff3b0"/>
      <path d="M0 170 Q200 90 420 150 T800 130 V240 H0 Z" fill="#7fb069"/>
      <path d="M0 205 Q260 150 520 190 T800 180 V240 H0 Z" fill="#588157"/>
      ${[120,260,430,600].map((x,i)=>`<g><rect x="${x}" y="${128-(i%2)*14}" width="64" height="48" rx="5" fill="#fff8e7" stroke="#8b6f47" stroke-width="3"/><path d="M${x-8} ${130-(i%2)*14} L${x+32} ${102-(i%2)*14} L${x+72} ${130-(i%2)*14} Z" fill="${['#e07a5f','#3d405b','#81b29a','#f2cc8f'][i]}"/></g>`).join('')}
      ${[80,200,340,520,700].map((x,i)=>`<circle cx="${x}" cy="${70+(i%3)*18}" r="8" fill="#ffd28a" class="mall-intro__lantern" style="animation-delay:${i*0.4}s"/>`).join('')}
      <path d="M60 96 Q400 40 740 92" fill="none" stroke="#8b6f47" stroke-width="2" stroke-dasharray="5 6"/>
    </svg>
    <h3>${esc(s.title)}</h3><p>${esc(s.text)}</p>
    <p class="dialogue-choices">
      <button class="game-btn game-btn--leaf" data-welcome-next type="button">${last ? 'Start my adventure' : 'Next'}</button>
      <button class="game-btn game-btn--ghost" data-welcome-skip type="button">Skip welcome</button>
    </p>
  </div>`;
}

function wildEncounterHtml() {
  const discs = state.bag.items.find((i) => i.id === DISC_ITEM_ID)?.qty || 0;
  const wild = wildUi.speciesId ? getSpecies(wildUi.speciesId) : null;
  return `<div class="neon-card wild-card">
    <h3>🌿 Wild Aeon</h3>
    <p class="muted">Storage pod: <strong>${podUsed(state)}/${podCapacity(state)}</strong> resting · Fleet Sheeted Discs in Bag: <strong>${discs}</strong> (buy more at Jimbob's in the Mall)</p>
    ${wild ? `<p>A wild <strong>${esc(wild.name)}</strong> (${esc(wild.type)} · Lv ${wildUi.level}) is watching you from the grass!</p>
    <p><button class="game-btn game-btn--leaf" data-wild-throw type="button" ${discs ? '' : 'disabled'}>Throw a Fleet Sheeted Disc</button>
    <button class="game-btn game-btn--ghost" data-wild-look type="button">Look for another</button></p>`
    : `<p><button class="game-btn game-btn--leaf" data-wild-look type="button">Look in the tall grass</button></p>`}
    ${wildUi.message ? `<p class="note">${esc(wildUi.message)}</p>` : ''}
  </div>`;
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
      <div class="locked-note">${esc(MALL_LOCKED_NOTES[shop.id] || 'This shop is not open yet — the sign is lit, but the doors are still shut. Your Lucre is safe.')}</div>`;
    } else if (shop.id === 'jimbobs') {
      body = jimbobsHtml(shop);
    } else if (shop.id === 'heavy-metal') {
      // Heavy Metal piercing kiosk (Dec 6, 2026): Bud's card + the face
      // diagram + ONE real buyable (belly buttons) + the fake option.
      // The fake option LOOKS selectable — Bud has words for anyone who
      // tries it (see the data-heavy-metal-fake handler).
      const belly = getMallItem('pierce-belly');
      body = `
      <p><button class="btn ghost" data-mall-shop="" type="button">← All shops</button></p>
      <h3>${esc(shop.name)} — ${esc(shop.tagline)}</h3>
      <p class="muted">${esc(shop.blurb)}</p>
      <div class="mall-shop-scene">${mallShopSceneSvg(shop.id)}</div>
      <div class="neon-card heavy-metal-card">
        ${budPortraitSvg(heavyMetalUi.stage === 'confused' ? 'confused' : 'chill')}
        <p class="bud-line"><strong>Bud:</strong> “${esc(budLineText())}”</p>
        ${heavyMetalUi.stage === 'scold' ? '<p class="muted">Bud is scratching his chin, looking confused…</p>' : ''}
      </div>
      <h3>Where the metal goes</h3>
      ${heavyMetalFaceDiagram()}
      <div class="oracle-grid">
        <article class="neon-card oracle-card">
          <div class="mall-item-pic">${belly ? mallItemIcon(belly) : ''}</div>
          <h3>Belly buttons</h3>
          <p>Trainer piercing · common</p>
          <p class="muted">A silver belly ring with a tiny gem. Bud's one and only actual piercing. For now.</p>
          ${belly ? mallItemControls(belly) : ''}
        </article>
        <article class="neon-card oracle-card">
          <div class="mall-item-pic"><svg viewBox="0 0 48 48" role="img" aria-label="Not a piercing"><circle cx="24" cy="24" r="15" fill="none" stroke="#ff4d5e" stroke-width="4"/><path d="M14 14 L34 34" stroke="#ff4d5e" stroke-width="4" stroke-linecap="round"/></svg></div>
          <h3>We can't pierce that</h3>
          <p>??? · ???</p>
          <p class="muted">Looks selectable. It is not. Try it and see what Bud says.</p>
          <p><button class="hm-btn" data-heavy-metal-fake type="button">We can't pierce that</button></p>
        </article>
      </div>`;
    } else {
      const stock = itemsForShop(shop.id);
      body = `
      <p><button class="btn ghost" data-mall-shop="" type="button">← All shops</button></p>
      <h3>${esc(shop.name)} — ${esc(shop.tagline)}</h3>
      <p class="muted">${esc(shop.blurb)}</p>
      <div class="mall-shop-scene">${mallShopSceneSvg(shop.id)}</div>
      <div class="oracle-grid">
        ${stock.map((item) => `<article class="neon-card oracle-card">
          <div class="mall-item-pic">${mallItemIcon(item)}</div>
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
    ${mallFountainIntroHtml()}
    ${mallMapStandHtml()}
    <h3>Storefronts</h3>
    <p class="muted">Tap a storefront to step inside. The menu is the mall itself — you shop from inside it.</p>
    <div class="mall-grid">
      ${MALL_SHOPS.map((s) => {
        const meta = MALL_SHOP_SIGNS[s.id] || { sign: '#00e5ff', cat: '' };
        return `<button type="button" class="store${s.locked ? ' locked' : ''}" data-mall-shop="${esc(s.id)}" aria-label="${esc(s.name)}, ${esc(meta.cat)} — ${s.locked ? 'locked, coming soon' : 'open, tap to enter'}">
          <span class="store-art">${mallFacadeSvg(s)}${s.locked ? '<span class="coming-soon">COMING SOON</span>' : ''}</span>
          <span class="store-meta"><span><span class="store-name">${esc(s.name)}</span><br><span class="store-cat">${esc(meta.cat)}</span></span>${s.locked ? '<span class="locked-badge">LOCKED</span>' : '<span class="open-badge">OPEN</span>'}</span>
        </button>`;
      }).join('')}
    </div>
    <aside class="mall-teaser" aria-label="Coming to Breachlings">
      <div class="mall-teaser__art" aria-hidden="true"><span class="mall-teaser__egg">🥚</span><span class="mall-teaser__q">?</span></div>
      <div><h3>New Breachlings are on the way</h3>
      <p class="muted">Fresh Aeons, new shop stock, and seasonal surprises land over time — the two shuttered shops on this street are part of it. Keep checking in, keep your Lucre growing, and watch this space: the next drop gets announced right here.</p></div>
    </aside>`;
  }

  return `
  <h2>The Breachlings Mall</h2>
  <p class="muted">Lanterns lit, windows glowing, every shop in town under one roof. Spend the Lucre you earned battling and checking in — dress your Aeons up, frame your pictures, stock your Bag. <strong>Looks only:</strong> a dressed-up Aeon fights exactly like a plain one (Jimbob's held gear is the one trade-off).</p>
  <div class="mall-purse" role="status" aria-label="Your Lucre balance">
    <span class="mall-purse__coin" aria-hidden="true">◉</span>
    <span class="mall-purse__bal"><strong>${state.lucre}</strong> Lucre</span>
    <span class="mall-purse__meta">Wardrobe ${ownedCount} item${ownedCount === 1 ? '' : 's'} · ${state.mall.frame ? `Frame: ${esc(getMallItem(state.mall.frame)?.name || '')}` : 'No frame yet'} · ${state.mall.background ? `Backdrop: ${esc(getMallItem(state.mall.background)?.name || '')}` : 'No backdrop yet'}</span>
    <button class="btn ghost mall-purse__replay" data-mall-walkin-replay type="button">↻ Replay the walk-in</button>
  </div>
  ${mallCelebrate ? `<div class="mall-celebrate" role="status"><span class="mall-celebrate__confetti" aria-hidden="true">${'<i></i>'.repeat(14)}</span><strong>🎉 ${esc(mallCelebrate)} is yours!</strong> <span>Balance now ${state.lucre} Lucre — equip it below or keep browsing.</span></div>` : ''}
  ${mallMessage ? `<p class="note mall-note">${esc(mallMessage)}</p>` : ''}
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

// Remove an Aeon from the collection (sale completed / swap accepted).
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
    <h3>${o ? esc(o.nickname || o.name) : 'Sold Aeon'} ${o?.isShiny ? '★ SHINY' : ''}</h3>
    <p>${feeLine}</p>
    <p>Status: <strong>${esc(listing.status)}</strong></p>
    ${o ? `
    <p>${esc(o.type)} · Lv ${o.level} · ${esc(o.attitude)}</p>
    <p class="muted">${stats}</p>
    <p>Moves: ${esc(moves)}</p>
    <p>Interests: ${esc((species?.interests || []).join(', ') || '—')}</p>
    <p>Skills: ${esc((species?.skills || []).map((s) => `${s.name} (${s.rating})`).join(', ') || '—')}${o.learnedSkills?.length ? ` · Learned: ${esc(o.learnedSkills.join(', '))}` : ''}</p>
    <p>Win record: ${state.totalPvpWins} wins / ${state.totalPvpLosses} losses (your PvP record vs real players)</p>` : '<p class="muted">This Aeon has left your collection.</p>'}
    ${listing.status === 'active' ? `<p>
      <button class="btn ghost" data-trade-cancel-listing="${esc(listing.id)}" type="button">Cancel / delist</button>
      <button class="btn" data-trade-mark-sold="${esc(listing.id)}" type="button">Mark as sold</button>
    </p><p class="muted">“Mark as sold” is the local stand-in for a completed sale — it removes the Aeon from your collection. ${soldNote}</p>` : ''}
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
    <h3>Sell an Aeon — Lucre or real money</h3>
    <p class="muted">Sell for <strong>Lucre</strong> (site-only play money) or for <strong>real money (PayPal / Cash App — the working checkouts)</strong>. <strong>No fee on a sale unless it costs real money:</strong> a Lucre sale takes <strong>zero fee</strong> — you keep the full Lucre price. A real-money sale takes the existing <strong>6% platform fee</strong>: e.g. a $20 sale → $1.20 fee, you receive $18.80.</p>
    ${listable.length ? `
    <p><label>Aeon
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
    <p class="muted">Aeons at the Ranch can't be listed — pick them up first. The listing shows everything a buyer needs: shiny, type, level, stats, moves, interests, skills, and win record.</p>`
    : '<p class="muted">Nothing listable right now — hatch an Aeon first, pick it up from the Ranch, or wait until your active listings close.</p>'}
  </div>

  <h3>Your listings (${state.trade.listings.length})</h3>
  <div class="oracle-grid">${state.trade.listings.length ? state.trade.listings.map(listingCardHtml).join('') : '<p class="muted">No listings yet.</p>'}</div>

  <div class="neon-card">
    <h3>Direct swap — offer one of yours for theirs</h3>
    <p class="muted">No money changes hands on a swap, so <strong>no fee on swaps</strong>. Accept → ownership swaps. Decline or cancel → both Aeons stay where they are, cleanly. A swap refuses Aeons at the Ranch or in an active battle, and never lets one Aeon be on both sides.</p>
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
    }).join('') : '<p class="muted">Nothing swappable right now — your Aeons are at the Ranch or in an active battle. Pick them up or finish the fight first.</p>'}
  </div>

  <h3>Swap offers (${state.trade.swaps.length})</h3>
  ${pendingSwaps.length ? `<div class="oracle-grid">${pendingSwaps.map((s) => {
    const mine = state.oracles.find((o) => o.id === s.myOracleId);
    const theirs = getSpecies(s.counterpartySpeciesId);
    return `<article class="neon-card oracle-card">
      <h3>Swap with ${esc(s.counterpartyName)} <span class="pill">sample</span></h3>
      <p>Your <strong>${mine ? esc(mine.nickname || mine.name) : 'Aeon (gone)'}</strong> (${mine ? esc(mine.type) : '?'}) ↔ their <strong>${esc(theirs?.name || s.counterpartySpeciesId)}</strong> (${esc(theirs?.type || '')})</p>
      <p class="muted">Pending — no fee on swaps. Accepting swaps ownership: yours leaves, theirs joins your collection.</p>
      <p><button class="btn" data-trade-accept-swap="${esc(s.id)}" type="button">Accept swap</button>
      <button class="btn ghost" data-trade-decline-swap="${esc(s.id)}" type="button">Decline</button>
      <button class="btn ghost" data-trade-cancel-swap="${esc(s.id)}" type="button">Cancel</button></p>
    </article>`;
  }).join('')}</div>` : '<p class="muted">No pending swap offers.</p>'}
  ${pastSwaps.length ? `<p class="muted">Past offers: ${pastSwaps.map((s) => `${esc(s.counterpartyName)} — ${esc(s.status)}`).join(' · ')}</p>` : ''}`;
}

// --- Mutation Lab (#/mutation, Dec 13, 2026) — two Breachlings -> a new
// baby. All rules live in mutation-lab.js; this only renders + calls it.
let mutationUi = { picks: [], message: '', lastBabyId: null };
function renderMutationLab() {
  const now = Date.now();
  mutationUi.picks = mutationUi.picks.filter((id) => state.oracles.some((o) => o.id === id));
  const [pickA, pickB] = mutationUi.picks.map((id) => state.oracles.find((o) => o.id === id));
  const preview = pickA && pickB ? previewFusion(pickA, pickB) : null;
  const check = pickA && pickB ? validateFusion(state, pickA.id, pickB.id, now) : null;
  const baby = mutationUi.lastBabyId ? state.oracles.find((o) => o.id === mutationUi.lastBabyId) : null;
  const reasonText = {
    'same-parent': 'Pick two different Breachlings.',
    'unknown-parent': 'One of those Breachlings is not in your collection anymore.',
    'not-enough-lucre': `You hold ${state.lucre} Lucre — a fusion costs ${MUTATION_COST_LUCRE}.`,
    'parent-cooling-down': 'A parent is still resting from its last fusion (7-day cooldown).',
    'pod-full': `Your storage pod is full (${podUsed(state)}/${podCapacity(state)}) — free a spot or upgrade the pod first, so the baby has somewhere to land.`,
  };
  const parentCard = (o) => {
    const remaining = parentCooldownRemaining(state.mutationLab, o.id, now);
    const picked = mutationUi.picks.includes(o.id);
    const slot = mutationUi.picks.indexOf(o.id);
    return `<article class="neon-card oracle-card">
      ${spriteHtml(o, 'md')}
      <h3>${esc(o.nickname || o.name)}${genderMarkerHtml(o)} ${o.isShiny ? '<span title="Shiny">★</span>' : ''}</h3>
      <p>${esc(o.type)} · Lv ${o.level} · ${esc(o.attitude)} · ${esc(o.palette || '')}</p>
      <p class="muted">${remaining > 0 ? `Resting — ready in ${formatCooldown(remaining)}` : 'Ready to fuse'}</p>
      <p><button class="btn ${picked ? '' : 'ghost'}" data-mutation-pick="${esc(o.id)}" type="button" ${remaining > 0 && !picked ? 'disabled' : ''}>${picked ? `Parent ${slot === 0 ? 'A' : 'B'} ✓ (tap to unpick)` : 'Pick as parent'}</button></p>
    </article>`;
  };
  return `
  <h2>🧬 Mutation Lab</h2>
  <p class="muted">Pick <strong>two</strong> of your Breachlings and the Lab blends them into <strong>one brand-new baby</strong> — mixed species, stats, palette, attitude, and an original name. Parents are <strong>never consumed</strong>; each one rests for <strong>7 days</strong> after. One fusion costs <strong>${MUTATION_COST_LUCRE} Lucre</strong> (you hold ${state.lucre}). There's a <strong>${Math.round(MUTATION_CHANCE * 100)}% mutation chance</strong> for a visible trait + a stat nudge, and shiny parents pass down better shiny odds. The baby lands in your collection box (pod ${podUsed(state)}/${podCapacity(state)}).</p>
  ${mutationUi.message ? `<p class="note" role="status">${esc(mutationUi.message)}</p>` : ''}
  ${baby ? `<div class="neon-card hatch-card">
      ${spriteHtml(baby, 'lg')}
      <h3>Meet ${esc(baby.nickname || baby.name)}! ${baby.isShiny ? '★ SHINY' : ''}</h3>
      <p>${esc(baby.fusion?.speciesName || baby.name)} · ${esc(baby.type)}${baby.fusion?.secondaryType ? ` (with a ${esc(baby.fusion.secondaryType)} streak)` : ''} · Lv ${baby.level} · ${esc(baby.attitude)}</p>
      <p class="muted">Palette: ${esc(baby.palette || '')} · Markings: ${esc(baby.fusion?.markings || '')}${baby.fusion?.mutation ? ` · <strong>Mutation: ${esc(baby.fusion.mutation.name)}!</strong>` : ''}</p>
      <p class="muted">${STAT_LABELS.map(([k, label]) => `${label} ${baby.stats[k]}`).join(' · ')}</p>
      <p><a class="btn ghost" href="#/oracles">See it in My Aeons →</a></p>
    </div>` : ''}
  ${state.oracles.length < 2 ? '<p class="muted">You need at least two Breachlings to fuse — hatch or capture another one first.</p>' : `
  <h3>Pick two parents (${mutationUi.picks.length}/2)</h3>
  <div class="oracle-grid">${state.oracles.map(parentCard).join('')}</div>`}
  ${preview ? `<div class="neon-card">
      <h3>Fusion preview</h3>
      <p><strong>${esc(pickA.nickname || pickA.name)}</strong> × <strong>${esc(pickB.nickname || pickB.name)}</strong></p>
      <p class="muted">Baby species: ${preview.speciesOptions.map((id) => esc(getSpecies(id)?.name || id)).join(' or ')} · Type: ${preview.typeOptions.map(esc).join(' / ')} · Palette: ${esc(preview.paletteBlend)} · Attitude: ${preview.attitudeOptions.map(esc).join(' or ')} (small wild-card chance) · Shiny: 1 in ${preview.shinyRate} · Mutation: ${Math.round(preview.mutationChance * 100)}%</p>
      <p class="muted">Stat ranges: ${STAT_LABELS.map(([k, label]) => `${label} ${preview.statRanges[k][0]}–${preview.statRanges[k][1]}`).join(' · ')}</p>
      ${check && !check.ok ? `<p class="note">${esc(reasonText[check.reason] || check.reason)}</p>` : ''}
      <p>
        <button class="btn" data-mutation-fuse type="button" ${check?.ok ? '' : 'disabled'}>Fuse for ${MUTATION_COST_LUCRE} Lucre 🧬</button>
        <button class="btn ghost" data-mutation-clear type="button">Clear picks</button>
      </p>
    </div>` : ''}
  ${state.mutationLab.history.length ? `<h3>Lab history (${state.mutationLab.totalFusions} fusion${state.mutationLab.totalFusions === 1 ? '' : 's'})</h3>
  <div class="oracle-grid">${state.mutationLab.history.map((h) => `<article class="neon-card oracle-card">
      <h3>${esc(h.offspringName)} ${h.isShiny ? '★' : ''}</h3>
      <p class="muted">${esc((h.parentNames || []).join(' × '))} → ${esc(getSpecies(h.speciesId)?.name || h.speciesId)}${h.mutationId ? ` · mutation: ${esc(h.mutationId)}` : ''}</p>
      <p class="muted">${new Date(h.atMs).toLocaleDateString()} · ${h.costLucre} Lucre</p>
    </article>`).join('')}</div>` : ''}`;
}

// --- Placeholders (Phase 2/3)
// --- Explore (#/explore) — tile overworld (Dec 7, 2026). The canvas game
// mounts after render; destroyed when leaving the route so keyboard
// listeners never leak into other areas.
let exploreHandle = null;
let exploreRootEl = null;
function renderExplore() {
  return `<h2>Explore — Lantern Hollow</h2>
  <p class="muted">Start in your room. Head downstairs, out the door, and into town — the Mall and Ranch gate are real doors, and the tall grass hides wild Aeons. Bring capture discs!</p>
  <div data-explore-root></div>`;
}
function syncExploreMount() {
  const rootEl = document.querySelector('[data-explore-root]');
  if (currentRoute !== 'explore' || !rootEl) {
    if (exploreHandle) { exploreHandle.destroy(); exploreHandle = null; exploreRootEl = null; }
    return;
  }
  if (exploreHandle && exploreRootEl === rootEl) return; // already mounted here
  if (exploreHandle) exploreHandle.destroy();
  exploreRootEl = rootEl;
  const lead = () => state.oracles.find((o) => o.id === state.party[0]) || state.oracles[0] || null;
  exploreHandle = mountExplore(rootEl, {
    avatar: state.avatar,
    getLead: lead,
    discCount: () => state.bag.items.find((i) => i.id === DISC_ITEM_ID)?.qty || 0,
    podText: () => `${podUsed(state)}/${podCapacity(state)}`,
    getParty: () => state.party.map((id) => state.oracles.find((o) => o.id === id)).filter(Boolean).length
      ? state.party.map((id) => state.oracles.find((o) => o.id === id)).filter(Boolean)
      : (lead() ? [lead()] : []),
    podInfo: () => ({ used: podUsed(state), capacity: podCapacity(state), lucre: state.lucre, ...nextPodUpgrade(state) }),
    upgradePod: () => {
      const res = upgradePod(state);
      save();
      if (!res.ok) return `Not enough Lucre — pod upgrade costs ${res.cost}, you have ${state.lucre}. Win battles, sell at the Mall, then come back.`;
      return res.free
        ? `Free upgrade claimed! Your storage pod now holds ${res.newCapacity} Aeons (${podUsed(state)}/${res.newCapacity} resting).`
        : `Pod upgraded for ${res.cost} Lucre! It now holds ${res.newCapacity} Aeons (${podUsed(state)}/${res.newCapacity} resting).`;
    },
    gymCleared: () => !!state.gym?.minervaCleared,
    introSeen: () => !!state.story?.introSeen,
    onIntroSeen: () => { state.story = { ...state.story, introSeen: true }; save(); },
    neighborMet: () => !!state.story?.neighborMet,
    onNeighborMet: () => { state.story = { ...state.story, neighborMet: true }; save(); },
    professorMet: () => !!state.story?.professorMet,
    onProfessorMet: () => { state.story = { ...state.story, professorMet: true }; save(); },
    getStory: () => ({ ...state.story }),
    setStory: (patch) => { state.story = { ...state.story, ...patch }; save(); },
    musicEnabled: () => shouldPlayMusic(state.options),
    musicVolume: () => musicVolume(state.options),
    onLabMusic: (on) => { labMusicActive = !!on; syncAreaMusic(); },
    labInfo: () => {
      const target = state.oracles.find((o) => evolutionFor(o, state.bag));
      const discs = (state.bag.items || []).filter((i) => FLOPPY_DISCS[i.id] && i.qty > 0);
      return { message: target
        ? `<strong>${target.nickname || target.name}</strong> can evolve here with the <strong>${ITEM_DEFS[evolutionFor(target, state.bag).id]?.name}</strong> in your Bag.`
        : discs.length
          ? 'You carry a floppy disc, but no Aeon you own matches it yet. The machine waits.'
          : 'No floppy discs in your Bag. They are rare — battle drops, rare NPCs, hidden places.' };
    },
    labEvolve: () => {
      const target = state.oracles.find((o) => evolutionFor(o, state.bag));
      if (!target) return 'Dr. Edbert: No matching Aeon and disc. Bring both, and the machine does the rest.';
      const res = evolveInLab(target, state.bag);
      if (!res.ok) return 'Dr. Edbert: The machine hums, then stops. Something is missing.';
      state.bag = res.bag;
      const i = state.oracles.findIndex((o) => o.id === target.id);
      state.oracles[i] = res.oracle;
      state.dex = setOwned(state.dex, res.oracle.speciesId, true);
      save();
      return `The disc spins up, pink and blue eggs glow… ${target.nickname || target.name} evolved into ${res.oracle.name}!`;
    },
    exploreProgress: () => ({ wins: state.botWins || 0, badges: (state.badges || []).length }),
    onPreviewSighting: (speciesId) => { state.dex = registerSight(state.dex, speciesId, 'battle'); save(); },
    logText: () => {
      const seen = Object.keys(state.dex || {}).length;
      const owned = Object.values(state.dex || {}).filter((e) => e.owned || e.previouslyOwned).length;
      return `${seen} seen · ${owned} caught · research tier ${state.story?.researchTier || 0}/${RESEARCH_TIERS.length}`;
    },
    questText: () => {
      if (!state.story?.neighborMet) return 'Objective: head outside and meet your neighbor.';
      if (!state.story?.malawarResolved) return 'Objective: study the Breachlings. Watch the grass for a popup that says CLICK ME…';
      if (!state.story?.labHintHeard && state.oracles.some((o) => o.level >= 4)) return 'Objective: Dr. Sable at the Research Center wants a word — your Aeon looks ready.';
      if (state.story?.labHintHeard && !state.story?.labFound) return 'Objective: southeast alley, past the vending machine. Look for the shutter.';
      if (!state.gym?.minervaCleared) return 'Objective: a gym leader hides somewhere in town. Ask around.';
      return 'Objective: keep studying them — every sighting brings them closer to home.';
    },
    researchCheck: () => {
      const seen = Object.keys(state.dex || {}).length;
      const tier = researchTierFor(seen);
      const claimed = state.story?.researchTier || 0;
      if (tier <= claimed) return null;
      const reward = RESEARCH_TIERS[tier - 1].lucre;
      state.lucre += reward;
      state.story = { ...state.story, researchTier: tier };
      save();
      return `Professor: ${seen} Breachling species logged! This data brings us closer to sending them home. Research grant: ${reward} Lucre. (Tier ${tier}/${RESEARCH_TIERS.length})`;
    },
    claimGift: (npcId, itemId, qty) => {
      if (!Array.isArray(state.npcGiftsClaimed)) state.npcGiftsClaimed = [];
      if (state.npcGiftsClaimed.includes(npcId)) return { claimed: false, reason: 'already' };
      const added = addItem(state.bag, itemId, qty);
      if (!added.ok) return { claimed: false, reason: 'bag-full' };
      state.bag = added.bag;
      state.npcGiftsClaimed.push(npcId);
      save();
      return { claimed: true, message: `Received ${ITEM_DEFS[itemId]?.name || itemId} ×${qty} — it is in your Bag.` };
    },
    battleItems: () => (state.bag.items || [])
      .filter((i) => i.qty > 0 && (CONSUMABLES[i.id] || ['health-pot','sp-pot','mighty-health-pot','mighty-sp-pot','grand-elixir'].includes(i.id)))
      .map((i) => ({ id: i.id, name: ITEM_DEFS[i.id]?.name || i.id, qty: i.qty })),
    useBattleItem: (itemId, target) => {
      const res = useItem(state.bag, itemId);
      if (!res.ok || !target) return { ok: false, message: 'That item cannot be used now.' };
      state.bag = res.bag; save();
      return { ok: true, message: `${ITEM_DEFS[itemId]?.name || itemId}: ${applyConsumableEffect(target, res.effect)}` };
    },
    onGymEnd: (partyClones, won) => {
      // Sync battle clones back to the real party (HP/SP/EXP/levels/stats).
      for (const clone of partyClones || []) {
        const real = state.oracles.find((o) => o.id === clone.id);
        if (!real) continue;
        real.hp = Math.max(0, clone.hp); real.sp = Math.max(0, clone.sp);
        real.exp = clone.exp; real.level = clone.level;
        real.maxHp = clone.maxHp; real.maxSp = clone.maxSp;
        real.stats = clone.stats; real.knownMoves = clone.knownMoves;
        real.status = null; real.statusTurns = 0;
      }
      if (!won) {
        // Minerva's attendant patches the party to half before sending you home.
        for (const clone of partyClones || []) {
          const real = state.oracles.find((o) => o.id === clone.id);
          if (real) real.hp = Math.max(real.hp, Math.floor(real.maxHp / 2));
        }
        save();
        return 'Minerva: Sleep on it. Train, catch, come back downstairs. (Your party was patched to half HP.)';
      }
      const first = !state.gym.minervaCleared;
      const lucre = first ? GYM_REWARDS.firstClearLucre : GYM_REWARDS.rematchLucre;
      state.lucre += lucre;
      if (first) {
        state.gym.minervaCleared = true;
        if (!state.badges.includes(GYM_REWARDS.badge)) state.badges.push(GYM_REWARDS.badge);
      }
      save();
      return first
        ? `Minerva: …Wide awake, then. The Nox Gym Pin is yours, plus ${lucre} Lucre. Tell the town — they will pretend they knew all along.`
        : `Minerva: Still awake. ${lucre} Lucre, well earned. Same time tomorrow?`;
    },
    getOpacity: () => state.options.gbOpacity ?? 0.55,
    setOpacity: (v) => { state.options.gbOpacity = v; save(); },
    reducedMotion: () => animationsReduced(),
    goRoute: (route) => { location.hash = route ? '#/' + route : '#/'; },
    throwDisc: (wild) => {
      const res = attemptCapture(state, wild.level, lead()?.level || 1);
      if (res.reason === 'pod-full') {
        return { ok: false, message: `Your storage pod is full (${podUsed(state)}/${podCapacity(state)}) — the disc bounces back. Upgrade it (START menu or Pod Keeper's cottage${nextPodUpgrade(state).free ? ' — first upgrade FREE' : ''}) or make room first!` };
      }
      const spent = removeItem(state.bag, DISC_ITEM_ID, 1);
      if (spent.ok) state.bag = spent.bag;
      if (res.ok) {
        const caught = createOracleInstance(wild.speciesId, { level: wild.level });
        state.oracles.push(caught);
        state.dex = setOwned(state.dex, caught.speciesId, true);
        save();
        return { ok: true, message: `Gotcha! ${caught.name} teleported into your storage pod (${podUsed(state)}/${podCapacity(state)}).` };
      }
      save();
      return { ok: false, message: 'The disc lands… shakes… and the wild Aeon slips out from under it!' };
    },
    onBattleEnd: (leadClone, won, wild, exp) => {
      const real = lead();
      if (real && leadClone) {
        real.hp = Math.max(0, leadClone.hp);
        real.sp = Math.max(0, leadClone.sp);
        if (won && exp) applyExp(real, exp);
      }
      state.dex = registerSight(state.dex, wild.speciesId);
      // Battles pay species/level-scaled Lucre + item drop (Chris, Dec 9)
      // around his approved base ranges, plus the rare floppy roll.
      let extra = '';
      if (won) {
        const reward = teamReward([{ speciesId: wild.speciesId, level: wild.level }], 'wild');
        state.lucre += reward.lucre;
        extra = `+${reward.lucre} Lucre.`;
        for (const itemId of reward.items) {
          const addedItem = addItem(state.bag, itemId, 1);
          if (addedItem.ok) { state.bag = addedItem.bag; extra += ` It dropped a ${ITEM_DEFS[itemId]?.name || itemId}!`; }
        }
        const drop = rollFloppyDrop('wild');
        if (drop) {
          const added = addItem(state.bag, drop, 1);
          if (added.ok) { state.bag = added.bag; extra += ` It dropped a ${ITEM_DEFS[drop]?.name || drop}!`; }
        }
      }
      save();
      return extra;
    },
    npcDefeatedCount: (npcId) => state.npcBattles?.[npcId]?.defeated || 0,
    onNpcBattleEnd: (npcId, partyClones, won, format, foeTeam) => {
      for (const clone of partyClones || []) {
        const real = state.oracles.find((o) => o.id === clone.id);
        if (!real) continue;
        real.hp = Math.max(0, clone.hp); real.sp = Math.max(0, clone.sp);
        real.exp = clone.exp; real.level = clone.level;
        real.maxHp = clone.maxHp; real.maxSp = clone.maxSp;
        real.stats = clone.stats; real.knownMoves = clone.knownMoves;
        real.equippedMoves = clone.equippedMoves;
        real.status = null; real.statusTurns = 0;
      }
      const def = NPCS.find((n) => n.id === npcId);
      const name = def?.name || 'Trainer';
      if (!won) { save(); return `${name}: Good battle! Heal up and challenge me again anytime.`; }
      if (!state.npcBattles) state.npcBattles = {};
      const rec = state.npcBattles[npcId] || { defeated: 0 };
      const firstWin = rec.defeated === 0;
      rec.defeated += 1;
      state.npcBattles[npcId] = rec;
      state.botWins = (state.botWins || 0) + 1;
      const reward = teamReward(foeTeam?.length ? foeTeam : [{ speciesId: def?.challenge?.species?.[0], level: lead()?.level || 1 }], 'npc');
      const lucre = firstWin ? reward.lucre : Math.max(1, Math.round(reward.lucre * 0.25));
      state.lucre += lucre;
      let msg = `${name}: You win${format === '2v2' ? ' the duo battle' : ''}! +${lucre} Lucre${firstWin ? '' : ' (rebattle — almost no EXP, as agreed)'}.`;
      if (firstWin) for (const itemId of reward.items) {
        const addedItem = addItem(state.bag, itemId, 1);
        if (addedItem.ok) { state.bag = addedItem.bag; msg += ` Dropped a ${ITEM_DEFS[itemId]?.name || itemId}!`; }
      }
      // Rare NPC hands over a floppy disc after their first defeat (Chris, Dec 9).
      const drop = def?.challenge?.rareDisc && firstWin ? rollFloppyDrop('rareNpc') : rollFloppyDrop('npc');
      if (drop) {
        const added = addItem(state.bag, drop, 1);
        if (added.ok) {
          state.bag = added.bag;
          msg += def?.challenge?.rareDisc && firstWin
            ? ` ${name}: A deal is a deal — the ${ITEM_DEFS[drop]?.name || drop} is yours. The Secret Lab will know what to do with it.`
            : ` They dropped a ${ITEM_DEFS[drop]?.name || drop}!`;
        } else msg += ' Your Bag is full, so the floppy disc stays with them for now.';
      }
      save();
      return msg;
    },
  });
}

function renderPlaceholder(title, phase, blurb) {
  return `<h2>${esc(title)}</h2>
    <div class="neon-card"><p><strong>Coming in ${esc(phase)}.</strong></p><p>${esc(blurb)}</p>
    <p class="muted">The wooden-sign menu already walks here — the room is built in its phase, not before.</p></div>`;
}

const ROUTES = {
  hatchery: { label: 'Hatchery', render: renderHatchery },
  oracles: { label: 'My Aeons', render: renderMyOracles },
  bag: { label: 'Bag', render: renderBag },
  pvp: { label: 'PvP', render: renderPvp },
  dex: { label: 'Dex', render: renderDex },
  ranch: { label: 'Ranch', render: renderRanch },
  mall: { label: 'Mall', render: renderMall },
  trade: { label: 'Trade & Sell', render: renderTrade },
  explore: { label: 'Explore', render: renderExplore },
  mutation: { label: 'Mutation Lab', render: renderMutationLab },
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
  renderAvatar();
  renderWrenBubble();
  const el = sectionEl();
  if (!el) return;
  stopMoveCycle();
  stopRanchTimers();
  stopRanchBubbleTimer();
  // Bag / Mall entry animations keep their own timers across re-renders
  // while their area is open; leaving the area resets them.
  if (currentRoute !== 'bag') { stopBagAnimTimer(); bagUi.anim = undefined; bagNote = ''; }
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
  // Ruby rule (Dec 6, 2026): the HP/SP numbers tick down in sync with the
  // bars — animate them after the battle scene is in the DOM.
  if (activeBattle || battleResult) animateBattleNums();
  document.querySelectorAll('.wood-sign').forEach((b) => {
    b.classList.toggle('active', overlayOpen && b.dataset.route === currentRoute);
    b.setAttribute('aria-current', overlayOpen && b.dataset.route === currentRoute ? 'page' : 'false');
  });
  startMoveCycle();
  syncAreaMusic();
  syncExploreMount();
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
    stopBattleMusic();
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
  if (e.target.matches('[data-option-music-volume]')) {
    state.options.musicVolume = Number(e.target.value) / 100;
    const val = document.querySelector('[data-option-music-volume-val]');
    if (val) val.textContent = e.target.value + '%';
    save(); syncAreaMusic();
    if (battleMusicMaster) battleMusicMaster.gain.value = 0.5 * musicVolume(state.options);
    return;
  }
  if (e.target.matches('[data-option-gb-opacity]')) {
    state.options.gbOpacity = Number(e.target.value) / 100;
    const val = document.querySelector('[data-option-gb-opacity-val]');
    if (val) val.textContent = e.target.value + '%';
    save();
    return;
  }
  if (e.target.closest('[data-trade-price], [data-trade-currency]')) updateTradeFeePreview();
});
document.addEventListener('change', (e) => {
  if (e.target.closest('[data-trade-price], [data-trade-currency]')) updateTradeFeePreview();
  // Avatar custom hair color (Dec 6, 2026): the picker fires 'change'
  // when the user confirms a color — set it on the draft and re-render
  // the mirror. (Deliberately NOT on 'input': re-rendering mid-drag
  // would close the picker.)
  const colorInput = e.target.closest('[data-avatar-color]');
  if (colorInput && avatarUi.open && avatarUi.draft) {
    const field = colorInput.dataset.avatarColor;
    const v = colorInput.value;
    if (/^#[0-9a-fA-F]{6}$/.test(v)) {
      avatarUi.draft[field] = v;
      countAvatarEdit();
      renderAvatar();
    }
    return;
  }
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
// Aeon per kind (the server enforces the same 3 hours). Shared by the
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
    stopBattleMusic(); // leaving mid-battle abandons it — the loop stops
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
      save();
      // First entry (Dec 6, 2026): design your trainer BEFORE the tour
      // starts. Skippable — the tour begins after Save/Skip.
      if (!isAvatarDone(state.avatar)) openAvatarCreator(true);
      else { state.tutorialActive = true; state.tutorialStep = 0; save(); }
      render();
    } else {
      // Opting out: the Aeon is NOT deleted — it waits in the Sanctuary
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
    save();
    // First entry (Dec 6, 2026): design your trainer BEFORE the tour
    // starts. Skippable — the tour begins after Save/Skip.
    if (!isAvatarDone(state.avatar)) openAvatarCreator(true);
    else { state.tutorialActive = true; state.tutorialStep = 0; save(); }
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
    if (state.party.length >= MAX_PARTY) { alert(`Your party already has ${MAX_PARTY} Aeons — remove one first.`); return; }
    state.party.push(t.dataset.partyAdd);
    save(); render(); return;
  }
  if (t.dataset.partyRemove) {
    state.party = state.party.filter((id) => id !== t.dataset.partyRemove);
    save(); render(); return;
  }
  // --- Mutation Lab (Dec 13, 2026) ---
  if (t.dataset.mutationPick) {
    const id = t.dataset.mutationPick;
    if (mutationUi.picks.includes(id)) mutationUi.picks = mutationUi.picks.filter((x) => x !== id);
    else if (mutationUi.picks.length < 2) mutationUi.picks.push(id);
    else mutationUi.picks = [mutationUi.picks[1], id]; // third pick replaces Parent A
    mutationUi.message = '';
    render(); return;
  }
  if (t.hasAttribute('data-mutation-clear')) {
    mutationUi.picks = []; mutationUi.message = ''; render(); return;
  }
  if (t.hasAttribute('data-mutation-fuse')) {
    if (mutationUi.picks.length !== 2) { mutationUi.message = 'Pick two parents first.'; render(); return; }
    const res = fuseBreachlings(state, mutationUi.picks[0], mutationUi.picks[1]);
    if (!res.ok) {
      mutationUi.message = {
        'same-parent': 'Pick two different Breachlings.',
        'unknown-parent': 'One of those Breachlings is not in your collection anymore.',
        'not-enough-lucre': `You hold ${state.lucre} Lucre — a fusion costs ${MUTATION_COST_LUCRE}.`,
        'parent-cooling-down': 'A parent is still resting from its last fusion (7-day cooldown).',
        'pod-full': 'Your storage pod is full — free a spot or upgrade the pod first.',
      }[res.reason] || 'The Lab could not fuse those two.';
      render(); return;
    }
    state = res.state;
    mutationUi.lastBabyId = res.offspring.id;
    mutationUi.picks = [];
    mutationUi.message = res.mutation
      ? `The tanks hum… a MUTATION! ${res.offspring.name} was born with ${res.mutation.name}! Both parents are resting for 7 days.`
      : `The tanks hum… ${res.offspring.name} was born! Both parents are resting for 7 days.`;
    save(); render(); return;
  }
  if (t.dataset.useItem && FLOPPY_DISCS[t.dataset.useItem]) {
    // Secret Lab evolution (Chris, Dec 9): floppy disc evolves its Aeon.
    const target = state.oracles.find((o) => evolutionFor(o, state.bag)?.id === t.dataset.useItem);
    if (!target) { alert('No Aeon you own can evolve with this disc yet. Keep it safe — floppies are rare.'); return; }
    const res = evolveInLab(target, state.bag);
    if (res.ok) {
      state.bag = res.bag;
      const i = state.oracles.findIndex((o) => o.id === target.id);
      state.oracles[i] = res.oracle;
      state.dex = setOwned(state.dex, res.oracle.speciesId, true);
      save(); render();
      alert(`In the Secret Lab the disc spins up… ${target.nickname || target.name} evolved into ${res.oracle.name}!`);
    }
    return;
  }
  if (t.dataset.useItem) {
    const res = useItem(state.bag, t.dataset.useItem);
    if (res.ok) {
      state.bag = res.bag;
      const target = partnerOracle() || state.oracles.find((o) => state.party.includes(o.id));
      if (target && res.effect?.kind === 'heal-hp') target.hp = Math.min(target.maxHp, target.hp + res.effect.amount);
      if (target && res.effect?.kind === 'restore-sp') target.sp = Math.min(target.maxSp, target.sp + res.effect.amount);
      if (target && res.effect?.kind === 'heal-all') { target.hp = target.maxHp; target.sp = target.maxSp; }
      if (target && res.effect && !['heal-hp','restore-sp','heal-all'].includes(res.effect.kind)) applyConsumableEffect(target, res.effect);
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
    if (pvpUi.picks.length !== need) { alert(`Pick ${need} Aeon${need > 1 ? 's' : ''} for a ${pvpUi.format} battle first.`); return; }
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
    if (pvpUi.picks.length !== need) { alert(`Pick ${need} Aeon${need > 1 ? 's' : ''} for a ${pvpUi.format} battle first.`); return; }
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
    if (pvpUi.picks.length !== need) { alert(`Pick ${need} Aeon${need > 1 ? 's' : ''} from your party first — the challenge is ${c.format}.`); return; }
    if (c.wager > 0 && state.lucre < c.wager) { alert(`You hold ${state.lucre} Lucre — you must hold at least the ${c.wager} Lucre wager to accept.`); return; }
    if (pvpUi.picks.some((id) => c.challengerOracles.some((o) => o.id === id))) { alert('One of your picks is already fighting on the challenger side of this challenge — pick different Aeons.'); return; }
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
    stopBattleMusic();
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
    else { clearBattleAnims(); render(); }
    return;
  }
  // --- Battle menu (wooden SNES menu, right of the arena) ---
  if (t.dataset.battleMenu) {
    battleUi.panel = t.dataset.battleMenu; // 'moves' | 'bag' | 'switch'
    battleNotice = '';
    clearBattleAnims();
    render();
    return;
  }
  if (t.hasAttribute('data-battle-escape')) {
    if (!activeBattle) return;
    if (battleMeta?.kind === 'bot') {
      // Practice escape: a clean exit — no winner, no rewards, no result
      // screen, just back to PvP.
      activeBattle = null; battleMeta = null; battleChoices = {}; battleResult = null;
      battleUi.panel = 'moves'; battleNotice = '';
      stopBattleMusic();
      render();
    } else {
      // Real PvP: escape counts as a forfeit/loss (same path as Forfeit).
      if (activeBattle.status === 'active') {
        activeBattle.winner = 1;
        activeBattle.status = 'finished';
        activeBattle.log.push({ type: 'battle-end', winner: 1 });
        finishBattle();
        render();
      }
    }
    return;
  }
  if (t.dataset.battleUseItem) {
    if (!activeBattle || activeBattle.status !== 'active') return;
    const itemId = t.dataset.battleUseItem;
    const mySide = activeBattle.sides[0];
    // Love Potion: only works on the OPPOSITE gender. Check the two active
    // Aeons first — same gender (or a missing gender) means no effect and
    // the potion is NOT consumed.
    if (itemId === 'love-potion') {
      const foeSide = activeBattle.sides[1];
      const myOracle = mySide.party[mySide.active[0]];
      const foeOracle = foeSide.party[foeSide.active[0]];
      const g1 = myOracle?.gender;
      const g2 = foeOracle?.gender;
      if (!g1 || !g2 || g1 === g2) {
        battleNotice = "It didn't work — both Aeons are the same gender, so the Love Potion has no effect.";
        render();
        return;
      }
      const res = useItem(state.bag, 'love-potion');
      if (!res.ok) return;
      state.bag = res.bag;
      // The engine's canonical helper sets status + statusTurns (3) and
      // logs the infliction; the engine enforces "cannot act" from there.
      applyInfatuation(activeBattle, 1, foeSide.active[0], 3);
      save();
      battleUi.panel = 'moves';
      // The potion TAKES THE TURN — same pattern as a health pot.
      battleChoices = {};
      resolveRound();
      return;
    }
    if (CONSUMABLES[itemId]) {
      const target = mySide.party[mySide.active[0]];
      const res = useItem(state.bag, itemId);
      if (!res.ok || !target) return;
      state.bag = res.bag;
      const result = applyConsumableEffect(target, res.effect);
      battleNotice = `${ITEM_DEFS[itemId].name}: ${result}`;
      activeBattle.log.push({ type: 'item-used', side: 0, oracleId: target.id, itemId, kind: res.effect.kind });
      save(); battleUi.panel = 'moves'; battleChoices = {}; resolveRound();
      return;
    }
    const isElixir = itemId === 'grand-elixir';
    const wantHp = itemId === 'health-pot' || itemId === 'mighty-health-pot';
    // Apply to the first active Aeon that actually needs it — don't
    // consume the item when nothing needs healing. The Grand Elixir
    // counts if the Aeon needs HP or SP (it restores both).
    const targetIdx = mySide.active.find((pi) => {
      const o = mySide.party[pi];
      if (isElixir) return o.hp < o.maxHp || o.sp < o.maxSp;
      return wantHp ? o.hp < o.maxHp : o.sp < o.maxSp;
    });
    if (targetIdx === undefined) {
      battleNotice = isElixir ? 'Your Aeons are already at full HP and SP — nothing to restore.' : wantHp ? 'Your Aeons are already at full HP — nothing to heal.' : 'Your Aeons are already at full SP.';
      render();
      return;
    }
    const res = useItem(state.bag, itemId);
    if (!res.ok || !res.effect) return;
    state.bag = res.bag;
    const target = mySide.party[targetIdx];
    if (res.effect.kind === 'heal-hp') target.hp = Math.min(target.maxHp, target.hp + res.effect.amount);
    else if (res.effect.kind === 'restore-sp') target.sp = Math.min(target.maxSp, target.sp + res.effect.amount);
    else if (res.effect.kind === 'heal-all') { target.hp = target.maxHp; target.sp = target.maxSp; }
    activeBattle.log.push({ type: 'item-used', side: 0, oracleId: target.id, itemId, kind: res.effect.kind, amount: res.effect.amount });
    save();
    battleUi.panel = 'moves';
    // Using an item TAKES THE TURN — the Aeon doesn't attack this round,
    // so the round resolves with the player's slots as passes (the bot
    // still attacks).
    // HOOK (future ability exception): if the Aeon has an ability that
    // says using an item does NOT take the turn, resolve with its move
    // instead — no such ability exists yet, so the item always takes the
    // turn for now.
    battleChoices = {};
    resolveRound();
    return;
  }
  if (t.dataset.battleSwitch) {
    if (!activeBattle || activeBattle.status !== 'active') return;
    const benchIdx = Number(t.dataset.battleSwitch);
    const slot = Number(t.dataset.battleSlot || 0);
    const mySide = activeBattle.sides[0];
    if (!mySide.bench.includes(benchIdx) || !mySide.active.includes(mySide.active[slot])) return;
    const oldIdx = mySide.active[slot];
    mySide.active[slot] = benchIdx;
    mySide.bench = mySide.bench.filter((i) => i !== benchIdx);
    mySide.bench.push(oldIdx);
    const inOracle = mySide.party[benchIdx];
    battleThrowIn.add(inOracle.id);
    battleThrowInAt = Date.now();
    activeBattle.log.push({ type: 'switch', side: 0, oracleId: inOracle.id, outId: mySide.party[oldIdx].id });
    battleUi.panel = 'moves';
    // Switching TAKES THE TURN — the round resolves with the player's
    // slots as passes (the bot still attacks).
    battleChoices = {};
    resolveRound();
    if (battleThrowIn.size) setTimeout(clearBattleAnims, 1100);
    return;
  }
  // --- Profile display (My Aeons → Inspect) ---
  if (t.dataset.displayOracle) {
    const id = t.dataset.displayOracle;
    state.displayOracleId = state.displayOracleId === id ? null : id;
    save(); render(); return;
  }
  // --- Held items: equip / unequip (My Aeons cards + Bag rows) ---
  if (t.dataset.heldEquip && t.dataset.heldItem) {
    heldItemNote = equipHeldItem(t.dataset.heldEquip, t.dataset.heldItem) || '';
    render(); return;
  }
  if (t.dataset.heldUnequip) {
    heldItemNote = unequipHeldItem(t.dataset.heldUnequip) || '';
    render(); return;
  }
  if (t.dataset.heldEquipBtn) {
    const itemId = t.dataset.heldEquipBtn;
    const sel = document.querySelector(`[data-held-equip-for="${itemId}"]`);
    const oracleId = sel?.value;
    bagNote = oracleId ? (equipHeldItem(oracleId, itemId) || '') : 'Pick an Aeon first.';
    render(); return;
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
    // While at the Ranch the Aeon is out of the party — it can't battle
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
  // so plainly; Chris to confirm what Aeons eat.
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
    lastRanchNote = 'Pick an Aeon below to drop off at the Ranch — choose who it spends time with.';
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
    // Trade & Sell path — Ranch'd Aeons can't be listed while dropped off).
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
  if (t.hasAttribute('data-welcome-next')) {
    if (welcomeUi.step >= 2) { state.welcomeSeen = true; } else { welcomeUi.step += 1; }
    save(); render(); return;
  }
  if (t.hasAttribute('data-welcome-skip')) { state.welcomeSeen = true; save(); render(); return; }
  if (t.dataset.jimbobStage) { jimbobUi.stage = t.dataset.jimbobStage; render(); return; }
  if (t.dataset.jimbobSell) {
    if (guestGuard()) { save(); render(); return; }
    const item = getMallItem(t.dataset.jimbobSell);
    const res = sellBagItem(state.bag, state.lucre, t.dataset.jimbobSell);
    if (res.ok) { state.bag = res.bag; state.lucre = res.lucre; mallMessage = `Sold ${item.name} to Jimbob for ${res.refund} Lucre.`; }
    else mallMessage = 'Jimbob only buys back his own kind of gear.';
    save(); render(); return;
  }
  if (t.hasAttribute('data-wild-look')) {
    const lead = state.oracles.find((o) => o.id === state.party[0]) || state.oracles[0];
    const pool = SPECIES.filter((s) => s.type !== 'Apollo' && s.type !== 'Trivia');
    const sp = pool[Math.floor(Math.random() * pool.length)];
    wildUi = { speciesId: sp.id, level: Math.max(1, (lead?.level || 1) + Math.floor(Math.random() * 3) - 1), message: '' };
    render(); return;
  }
  if (t.hasAttribute('data-wild-throw')) {
    if (guestGuard()) { save(); render(); return; }
    const lead = state.oracles.find((o) => o.id === state.party[0]) || state.oracles[0];
    const res = attemptCapture(state, wildUi.level, lead?.level || 1);
    if (res.reason === 'pod-full') {
      wildUi.message = `Your storage pod is full (${podUsed(state)}/${podCapacity(state)}) — the disc bounces back. Make room first!`;
      render(); return;
    }
    const spent = removeItem(state.bag, DISC_ITEM_ID, 1);
    if (spent.ok) state.bag = spent.bag;
    if (res.ok) {
      const caught = createOracleInstance(wildUi.speciesId, { level: wildUi.level });
      state.oracles.push(caught);
      state.dex = setOwned(state.dex, caught.speciesId, true);
      wildUi = { speciesId: null, level: 1, message: `Gotcha! ${caught.name} teleported into your storage pod (${podUsed(state)}/${podCapacity(state)}).` };
    } else {
      wildUi.message = 'The disc lands… and the wild Aeon slips out from under it! It is still watching you.';
    }
    save(); render(); return;
  }
  // --- Mall ---
  if (t.dataset.mallShop !== undefined) {
    // Leaving the Heavy Metal kiosk (or stepping into another shop) resets
    // Bud — clear his scold→confused timer and put him back on the greeting.
    if (heavyMetalUi.timer) { clearTimeout(heavyMetalUi.timer); heavyMetalUi.timer = null; }
    heavyMetalUi.stage = 'greet';
    mallUi.shop = t.dataset.mallShop || null;
    mallMessage = ''; mallCelebrate = '';
    render(); return;
  }
  if (t.dataset.mallBuy) {
    // Guests can look around the Mall but cannot buy (Dec 6, 2026) — Chris's
    // exact words, no paraphrase.
    if (guestGuard()) { save(); render(); return; }
    const item = getMallItem(t.dataset.mallBuy);
    if (!item) { mallMessage = 'That item is not on sale here.'; save(); render(); return; }
    // Route by slot (Dec 6, 2026): consumables + held items go to the Bag,
    // trainer clothes go to the avatar wardrobe, cosmetics go to mall.owned.
    if (item.slot === 'consumable' || item.slot === 'held') {
      const res = buyBagItem(state.bag, state.mall, state.lucre, t.dataset.mallBuy);
      if (res.ok) {
        state.bag = res.bag; state.lucre = res.lucre; mallCelebrate = item.name;
        mallMessage = `Bought ${item.name} for ${item.priceLucre} Lucre — it is in your Bag now${item.slot === 'held' ? ', ready to equip on an Aeon from My Aeons or the Bag' : ', ready for battle'}.`;
      } else if (res.reason === 'not-enough-lucre') {
        mallMessage = `Not enough Lucre for ${item.name} — it costs ${item.priceLucre} Lucre and you hold ${state.lucre}. Check in daily to build your stash.`;
      } else if (res.reason === 'bag-full') {
        mallMessage = `Your Bag is full — ${item.name} needs a free slot. Use something first.`;
      } else {
        mallMessage = 'That item is not on sale here.';
      }
      save(); render(); return;
    }
    if (item.slot.startsWith('trainer-')) {
      if (!state.avatar) state.avatar = createAvatarState();
      const res = buyTrainerClothing(state.avatar, state.lucre, t.dataset.mallBuy);
      if (res.ok) {
        state.avatar = res.avatar; state.lucre = res.lucre; mallCelebrate = item.name;
        // A piercing is bought AND worn in one go (Dec 6, 2026) — the metal
        // goes straight on your avatar; take it off any time in the editor.
        if (item.slot === 'trainer-piercing') {
          const worn = new Set(state.avatar.piercings || []);
          worn.add(item.id);
          state.avatar.piercings = [...worn];
          mallMessage = `Bought ${item.name} for ${item.priceLucre} Lucre — it is on your avatar now. Take it off any time in the avatar editor.`;
        } else {
          mallMessage = `Bought ${item.name} for ${item.priceLucre} Lucre — it is in your wardrobe now. Pick it in the avatar editor (Options or My Aeons).`;
        }
      } else if (res.reason === 'not-enough-lucre') {
        mallMessage = `Not enough Lucre for ${item.name} — it costs ${item.priceLucre} Lucre and you hold ${state.lucre}. Check in daily to build your stash.`;
      } else if (res.reason === 'already-owned') {
        mallMessage = `You already own ${item.name} — it is in your wardrobe.`;
      } else {
        mallMessage = 'That item is not on sale here.';
      }
      save(); render(); return;
    }
    const res = buyCosmetic(state.mall, state.lucre, t.dataset.mallBuy);
    if (res.ok) {
      state.mall = res.mall;
      state.lucre = res.lucre; mallCelebrate = item.name;
      mallMessage = `Bought ${item.name} for ${item.priceLucre} Lucre — it is yours now. Equip it from the shop or your wardrobe below. (Cosmetics are visual only — no stat, move, or battle effect.)`;
    } else if (res.reason === 'not-enough-lucre') {
      mallMessage = `Not enough Lucre for ${item ? item.name : 'that item'} — it costs ${item ? item.priceLucre : '?'} Lucre and you hold ${state.lucre}. Check in daily to build your stash.`;
    } else if (res.reason === 'already-owned') {
      mallMessage = `You already own ${item ? item.name : 'that item'} — bought items stay yours.`;
    } else if (res.reason === 'locked-shop') {
      mallMessage = 'That shop is not open yet — its doors are still shut, so nothing there can be bought today. Your Lucre is safe.';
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
        : `${item ? item.name : 'Item'} equipped on ${wearer ? (wearer.nickname || wearer.name) : 'your Aeon'} — free, and swappable any time.`;
    } else if (res.reason === 'needs-oracle') {
      mallMessage = 'Pick an Aeon to dress first.';
    } else if (res.reason === 'not-owned') {
      mallMessage = 'Buy it first — you can only equip what you own.';
    } else if (res.reason === 'locked-shop') {
      mallMessage = 'That shop is not open yet — nothing from it can be equipped until its doors open.';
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
      const name = o ? (o.nickname || o.name) : 'Aeon';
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
    if (res.ok) { state.trade.listings = res.listings; tradeMessage = 'Listing cancelled — the Aeon stays in your collection.'; }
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
      tradeMessage = `Swap offered to ${traderName} (sample trader) — your Aeon for their ${getSpecies(res.offer.counterpartySpeciesId)?.name || 'Aeon'}. No fee on swaps. (Local stand-in: accept it below to complete the swap.)`;
    } else if (res.reason === 'at-ranch') {
      tradeMessage = 'That Aeon is at the Ranch — pick it up before offering it in a swap.';
    } else if (res.reason === 'in-battle') {
      tradeMessage = 'That Aeon is in an active battle — finish the fight before offering it in a swap.';
    } else if (res.reason === 'same-oracle-both-sides') {
      tradeMessage = 'One Aeon can never be on both sides of a swap.';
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
        ? 'Your Aeon is at the Ranch now — pick it up before accepting this swap.'
        : guard.reason === 'in-battle'
          ? 'Your Aeon is in an active battle — finish the fight before accepting this swap.'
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
      tradeMessage = `Swap complete — ${mine ? (mine.nickname || mine.name) : 'your Aeon'} went to ${offer.counterpartyName}, and their ${gained.name} (Lv ${gained.level}) joined your collection. No fee on swaps. (Sample trader — real-user swaps land with accounts.)`;
    }
    save(); render(); return;
  }
  if (t.dataset.tradeDeclineSwap) {
    const res = declineSwapOffer(state.trade.swaps, t.dataset.tradeDeclineSwap);
    if (res.ok) { state.trade.swaps = res.swaps; tradeMessage = 'Swap declined — both Aeons stay where they are.'; }
    save(); render(); return;
  }
  if (t.dataset.tradeCancelSwap) {
    const res = cancelSwapOffer(state.trade.swaps, t.dataset.tradeCancelSwap);
    if (res.ok) { state.trade.swaps = res.swaps; tradeMessage = 'Swap offer cancelled — both Aeons stay where they are.'; }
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
        : 'The helper is off by default. Turn it on and your Aeon will arrange your profile for you when the helper lands — it only ever learns from what you do and what you train it for.';
    }
    return;
  }
  // --- Trainer avatar designer (Dec 6, 2026) ---
  // Avatar parts whose styles live in the wardrobe (Mall-gated). Hair,
  // body, tattoos, scars, and colors are always pickable; piercings are
  // gated by ownership too, checked separately (ownsPiercing).
  const WARDROBE_GATED = ['shirt', 'pants', 'shoes', 'hat', 'undershirt', 'overshirt', 'skirt', 'dress', 'accessory', 'backItem'];
  // Option list for one avatar part (for the ◀ ▶ arrows + enlarge picker).
  const avatarPartOptions = (part) => {
    switch (part) {
      case 'body': return AVATAR_PARTS.body;
      case 'eyeStyle': return AVATAR_PARTS.eyeStyles;
      case 'hairStyle': return AVATAR_PARTS.hairStyles;
      case 'hairLength': return AVATAR_PARTS.hairLengths;
      case 'hairColor': return HAIR_COLORS;
      case 'hairColor2': return [{ id: 'none', name: 'None' }, ...HAIR_COLORS];
      case 'hairAccent': return AVATAR_PARTS.hairAccents;
      case 'skin': return SKIN_TONES;
      case 'eyeColor': return EYE_COLORS;
      case 'tattooArms': return AVATAR_PARTS.tattoos.arms;
      case 'tattooLegs': return AVATAR_PARTS.tattoos.legs;
      case 'tattooFace': return AVATAR_PARTS.tattoos.face;
      case 'scarFace': return AVATAR_PARTS.scars.face;
      case 'scarArm': return AVATAR_PARTS.scars.arms;
      case 'undershirt': return AVATAR_PARTS.undershirts;
      case 'shirt': return AVATAR_PARTS.shirts;
      case 'overshirt': return AVATAR_PARTS.overshirts;
      case 'skirt': return AVATAR_PARTS.skirts;
      case 'dress': return AVATAR_PARTS.dresses;
      case 'pants': return AVATAR_PARTS.pants;
      case 'shoes': return AVATAR_PARTS.shoes;
      case 'hat': return AVATAR_PARTS.hats;
      case 'accessory': return AVATAR_PARTS.accessories;
      case 'backItem': return AVATAR_PARTS.backItems;
      case 'bustSize': return AVATAR_PARTS.bustSizes;
      case 'piercings': return AVATAR_PARTS.piercings;
      default: return null;
    }
  };
  // Presets: tap a preset to apply the whole look to the draft (free —
  // presets only use styles a new player already owns). Personal touches
  // (tattoos, scars, piercings, accessories, hair accent…) are KEPT, never
  // wiped by a preset.
  if (t.dataset.avatarPreset) {
    if (!avatarUi.open || !avatarUi.draft) return;
    const preset = AVATAR_PRESETS.find((p) => p.id === t.dataset.avatarPreset);
    if (!preset) return;
    const keep = {};
    for (const f of PRESET_KEEP_FIELDS) keep[f] = avatarUi.draft[f];
    avatarUi.draft = { ...createAvatarState(), ...preset.avatar, ...keep, wardrobe: avatarUi.draft.wardrobe || [], done: avatarUi.draft.done };
    countAvatarEdit();
    renderAvatar();
    return;
  }
  // Iconic Looks: tap a set to wear the pieces you already own; locked
  // pieces are skipped (the set row shows how many are in the Mall).
  if (t.dataset.avatarIconic) {
    if (!avatarUi.open || !avatarUi.draft) return;
    const set = ICONIC_SETS.find((s) => s.id === t.dataset.avatarIconic);
    if (!set) return;
    for (const [part, value] of Object.entries(set.pieces)) {
      if (WARDROBE_GATED.includes(part) && !ownsStyle(avatarUi.draft, value)) continue;
      avatarUi.draft[part] = value;
    }
    countAvatarEdit();
    renderAvatar();
    return;
  }
  // Left/right arrows: cycle one part's options (owned only for
  // wardrobe-gated parts), wrapping around.
  if (t.dataset.avatarCycle) {
    if (!avatarUi.open || !avatarUi.draft) return;
    const part = t.dataset.avatarCycle;
    const dir = Number(t.dataset.avatarDir) || 1;
    const list = avatarPartOptions(part);
    if (!list || !list.length) return;
    const pool = WARDROBE_GATED.includes(part) ? list.filter((o) => ownsStyle(avatarUi.draft, o.id)) : list;
    if (!pool.length) return;
    const current = avatarUi.draft[part];
    const currentId = (current && typeof current === 'object') ? current.id : current;
    const idx = pool.findIndex((o) => o.id === currentId);
    const next = pool[(idx + dir + pool.length) % pool.length];
    if (!next) return;
    avatarUi.draft[part] = next.id;
    countAvatarEdit();
    renderAvatar();
    return;
  }
  // Click-to-enlarge: open the picker grid for one part (mini previews).
  if (t.dataset.avatarEnlarge) {
    if (!avatarUi.open || !avatarUi.draft) return;
    avatarUi.enlarge = t.dataset.avatarEnlarge;
    renderAvatar();
    return;
  }
  if (t.hasAttribute('data-avatar-enlarge-back')) {
    if (!avatarUi.open) return;
    avatarUi.enlarge = null;
    renderAvatar();
    return;
  }
  // Enlarge pick: choose one option from the grid, back to the editor.
  if (t.dataset.avatarEnlargePick) {
    if (!avatarUi.open || !avatarUi.draft) return;
    const part = t.dataset.avatarEnlargePick;
    const value = t.dataset.avatarValue;
    if (part === 'piercings') {
      if (!ownsPiercing(avatarUi.draft, value)) return;
      const worn = new Set(avatarUi.draft.piercings || []);
      if (worn.has(value)) worn.delete(value); else worn.add(value);
      avatarUi.draft.piercings = [...worn];
    } else {
      if (WARDROBE_GATED.includes(part) && !ownsStyle(avatarUi.draft, value)) return;
      avatarUi.draft[part] = value;
    }
    avatarUi.enlarge = null;
    countAvatarEdit();
    renderAvatar();
    return;
  }
  // Piercing toggle (multi-select): wear / take off one owned piercing.
  if (t.dataset.avatarPiercing) {
    if (!avatarUi.open || !avatarUi.draft) return;
    const id = t.dataset.avatarPiercing;
    if (!ownsPiercing(avatarUi.draft, id)) return;
    const worn = new Set(avatarUi.draft.piercings || []);
    if (worn.has(id)) worn.delete(id); else worn.add(id);
    avatarUi.draft.piercings = [...worn];
    countAvatarEdit();
    renderAvatar();
    return;
  }
  if (t.dataset.avatarPart && t.dataset.avatarValue) {
    if (!avatarUi.open || !avatarUi.draft) return;
    const part = t.dataset.avatarPart;
    const value = t.dataset.avatarValue;
    // Locked styles are disabled in the editor, but guard anyway — a
    // style you don't own can't be picked.
    if (WARDROBE_GATED.includes(part) && !ownsStyle(avatarUi.draft, value)) return;
    avatarUi.draft[part] = value;
    countAvatarEdit();
    renderAvatar();
    return;
  }
  // Clear a custom hair color (back to the preset swatch).
  if (t.dataset.avatarColorClear) {
    if (!avatarUi.open || !avatarUi.draft) return;
    avatarUi.draft[t.dataset.avatarColorClear] = null;
    countAvatarEdit();
    renderAvatar();
    return;
  }
  // --- Heavy Metal kiosk (Dec 6, 2026) ---
  // The fake option: "We can't pierce that" LOOKS selectable, but Bud is
  // not having it. Scold line, then a 2-second pause (Bud scratching his
  // chin, looking confused), then the confused line. His words, verbatim.
  if (t.hasAttribute('data-heavy-metal-fake')) {
    if (heavyMetalUi.timer) clearTimeout(heavyMetalUi.timer);
    heavyMetalUi.stage = 'scold';
    render();
    heavyMetalUi.timer = setTimeout(() => {
      heavyMetalUi.stage = 'confused';
      heavyMetalUi.timer = null;
      render();
    }, 2000);
    return;
  }
  if (t.hasAttribute('data-avatar-save')) {
    if (!avatarUi.open || !avatarUi.draft) return;
    state.avatar = { ...avatarUi.draft, done: true };
    closeAvatarCreator(avatarUi.fromTour);
    return;
  }
  if (t.hasAttribute('data-avatar-skip')) {
    if (!avatarUi.open) return;
    // Skip = the default avatar, marked done so the creator doesn't pop
    // up again on first entry. Changeable any time from Options.
    state.avatar = { ...createAvatarState(), done: true };
    closeAvatarCreator(avatarUi.fromTour);
    return;
  }
  if (t.hasAttribute('data-avatar-edit')) {
    openAvatarCreator(false);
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
    // Hatch/seed an Aeon of any species straight into the collection.
    // e.g. dev.seedOracle('dawnlet') — a powerful Aeon (1 move / 1 turn).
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
    // Set an owned Aeon's HP (local verification: force a KO in a 2v2).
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
// Hatchery, My Aeons, Bag, PvP, Dex, Trade, Options. Ranch
// ("Ranch of Discovery") takes over on the Ranch route; Mall
// ("Sunny Town Square") takes over on the Mall route. render() calls this
// on every route change, so entering/leaving an area switches the track.
// Browsers block sound until the user interacts, so the first tap/click on
// the page starts it; the toggle pauses/resumes it after that.
let labMusicActive = false;
function syncAreaMusic() {
  const battleActive = activeBattle && !battleResult;
  const wantPlay = shouldPlayMusic(state.options);
  // The chiptune loop only lives while a battle is active — any render
  // outside a battle (result screen, back to PvP, route change) stops it.
  if (!battleActive) stopBattleMusic();
  const ids = ['ranchMusic', 'mallMusic', 'lobbyMusic'];
  if (!wantPlay || battleActive || labMusicActive) {
    // Music OFF, or a battle is running: the chiptune loop owns the audio
    // while a battle runs — pause every area track so the two never
    // overlap. The area music resumes when the battle ends (render calls
    // this again with battleResult set).
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el && !el.paused) el.pause();
    });
    return;
  }
  const targetId = currentRoute === 'ranch' ? 'ranchMusic'
    : currentRoute === 'mall' ? 'mallMusic'
    : 'lobbyMusic';
  ids.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.volume = musicVolume(state.options);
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
