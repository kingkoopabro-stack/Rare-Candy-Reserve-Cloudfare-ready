// Oracles — first-hatch intro player (ORACLE NET intro video).
// Source: oracles-battle-system-design.md v11 §16 + §8 Options.
// Plays `oracle-net-intro-v3.mp4` (71s, ends on the "enjoy the adventure! —
// A Mysterious Benefactor" letter card) when a user FIRST HATCHES their egg.
// First hatch only. Skippable on first viewing; reduced-motion skips it.
// Plays once: a per-user "intro seen" flag is persisted in localStorage for
// now (key INTRO_SEEN_KEY below). DB-backed flag is the follow-up — see the
// integration notes in oracles-build-log.md (Job 2) — the player reads/writes
// ONLY through hasSeenIntro()/markIntroSeen(), so swapping the store is a
// one-spot change and no caller needs to change.
//
// This module is NOT wired into ui.js yet (deliberate — see build log).
// Pure decision logic (shouldPlayIntro) has no DOM and is node-testable;
// playFirstHatchIntro() is the DOM overlay and no-ops without a document.
//
// Video file: the player takes `videoUrl` as a parameter and defaults to
// 'assets/media/oracle-net-intro-v3.mp4' (relative to oracle.html).
// Dec 13, 2026: the 77 MB source (files/oracles-vision-work/) was
// compressed with ffmpeg (720p, x264 crf28, AAC 128k, faststart) to
// ~22.7 MB and staged at assets/media/oracle-net-intro-v3.mp4 with a
// poster frame beside it. Under Cloudflare Pages' 25 MiB per-file limit,
// but a binary this size bloats git — R2 (or a Pages direct upload) is
// the preferred home before any push; see VIDEO-MUSIC-AUDIT-DEC13.md.

import { isReducedAnimations } from './options.js';

// --- Seen flag (localStorage for now; DB-backed flag is the follow-up) ---
export const INTRO_SEEN_KEY = 'rcr-oracles-intro-seen-v1';
export const INTRO_VIDEO_DEFAULT_URL = 'assets/media/oracle-net-intro-v3.mp4';
export const INTRO_POSTER_DEFAULT_URL = 'assets/media/oracle-net-intro-v3-poster.jpg';

export function hasSeenIntro(storage) {
  try {
    const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    return store ? store.getItem(INTRO_SEEN_KEY) === '1' : false;
  } catch (e) {
    return false;
  }
}

export function markIntroSeen(storage) {
  try {
    const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (store) store.setItem(INTRO_SEEN_KEY, '1');
    return true;
  } catch (e) {
    return false;
  }
}

export function clearIntroSeen(storage) {
  try {
    const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (store) store.removeItem(INTRO_SEEN_KEY);
    return true;
  } catch (e) {
    return false;
  }
}

// --- Pure play decision (no DOM) ---
// introSeen: hasSeenIntro() (or the future DB flag).
// isFirstHatch: true only when THIS hatch is the user's first hatch ever —
//   the caller (ui.js triggerHatch) computes it as
//   state.oracles.length === 0 && no waiting Oracle && no prior hatch.
//   The player does NOT guess it from the flag alone: a returning user whose
//   flag was cleared must still only see the video on a first hatch.
// reducedMotion: true when Options Game animations = REDUCED, or the OS
//   prefers-reduced-motion. The caller passes the resolved value; see
//   reducedMotionActive() below for the DOM-side resolution.
export function shouldPlayIntro({ introSeen, isFirstHatch, reducedMotion }) {
  if (introSeen) return false; // plays once, ever
  if (!isFirstHatch) return false; // first hatch only — later hatches never replay
  if (reducedMotion) return false; // reduced-motion skips it (doc §8/§16)
  return true;
}

// Resolve reduced motion from the user's Options + the OS setting.
// options: the user's Options object (see options.js isReducedAnimations).
// matchMediaFn: injectable for tests; defaults to window.matchMedia.
export function reducedMotionActive(options, matchMediaFn) {
  if (isReducedAnimations(options)) return true;
  try {
    const mm = matchMediaFn
      || (typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia.bind(window)
        : null);
    return mm ? mm('(prefers-reduced-motion: reduce)').matches : false;
  } catch (e) {
    return false;
  }
}

// --- DOM overlay player ---
// Plays the intro in a fullscreen overlay with a Skip button (and Escape to
// skip). Resolves with { played: 'full' | 'skipped' | 'error', seen: true }
// once the video ends, is skipped, or fails to load — in ALL THREE cases the
// seen flag is marked, so a broken video can never trap the user in a loop
// and the video never replays. The hatch itself is never blocked: callers
// should invoke this WITHOUT awaiting it before showing the hatch result
// (fire-and-forget, or await in parallel with the hatch UI — see build log).
// Returns a Promise; resolves immediately with { played: 'skipped' } when
// there is no document (node / SSR) or no video element can be created.
export function playFirstHatchIntro({
  videoUrl = INTRO_VIDEO_DEFAULT_URL,
  posterUrl = INTRO_POSTER_DEFAULT_URL,
  volume = 0.85,
  onDone = null,
  onSkip = null,
  storage,
  doc = (typeof document !== 'undefined' ? document : null),
} = {}) {
  return new Promise((resolve) => {
    const finish = (played) => {
      markIntroSeen(storage);
      const result = { played, seen: true };
      if (played === 'full' && typeof onDone === 'function') onDone(result);
      if (played !== 'full' && typeof onSkip === 'function') onSkip(result);
      resolve(result);
    };
    if (!doc || typeof doc.createElement !== 'function') {
      finish('skipped');
      return;
    }

    const overlay = doc.createElement('div');
    overlay.className = 'oracle-intro-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-label', 'ORACLE NET intro video');
    overlay.setAttribute('aria-modal', 'true');

    const video = doc.createElement('video');
    video.className = 'oracle-intro-video';
    video.src = videoUrl;
    video.controls = false;
    video.playsInline = true;
    video.preload = 'metadata';
    if (posterUrl) video.poster = posterUrl;
    video.volume = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : 0.85;
    video.setAttribute('aria-label', 'ORACLE NET intro — enjoy the adventure!');

    const skip = doc.createElement('button');
    skip.type = 'button';
    skip.className = 'oracle-intro-skip';
    skip.textContent = 'Skip intro →';
    skip.setAttribute('aria-label', 'Skip the intro video');

    const note = doc.createElement('p');
    note.className = 'oracle-intro-note';
    note.textContent = 'A little welcome film for your first hatch — skip it any time.';

    // Mute + volume (Dec 13, 2026): the intro has sound, so give the
    // player its own controls instead of relying on the device volume.
    const controls = doc.createElement('div');
    controls.className = 'oracle-intro-controls';
    const mute = doc.createElement('button');
    mute.type = 'button';
    mute.className = 'oracle-intro-mute';
    mute.textContent = '🔊 Sound on';
    mute.setAttribute('aria-label', 'Mute the intro video');
    mute.setAttribute('aria-pressed', 'false');
    const vol = doc.createElement('input');
    vol.type = 'range';
    vol.className = 'oracle-intro-volume';
    vol.min = '0'; vol.max = '100'; vol.step = '5';
    vol.value = String(Math.round(video.volume * 100));
    vol.setAttribute('aria-label', 'Intro video volume');
    mute.addEventListener('click', () => {
      video.muted = !video.muted;
      mute.textContent = video.muted ? '🔇 Muted' : '🔊 Sound on';
      mute.setAttribute('aria-pressed', String(video.muted));
      mute.setAttribute('aria-label', video.muted ? 'Unmute the intro video' : 'Mute the intro video');
    });
    vol.addEventListener('input', () => {
      video.volume = Number(vol.value) / 100;
      if (video.volume > 0 && video.muted) mute.click();
    });
    controls.appendChild(mute);
    controls.appendChild(vol);
    controls.appendChild(skip);

    overlay.appendChild(video);
    overlay.appendChild(note);
    overlay.appendChild(controls);
    doc.body.appendChild(overlay);

    let done = false;
    const close = (played) => {
      if (done) return;
      done = true;
      try { video.pause(); } catch (e) {}
      try { video.removeAttribute('src'); video.load(); } catch (e) {}
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      if (doc.removeEventListener) doc.removeEventListener('keydown', onKey, true);
      finish(played);
    };
    const onKey = (event) => {
      if (event && (event.key === 'Escape' || event.key === 'Esc')) close('skipped');
    };
    skip.addEventListener('click', () => close('skipped'));
    video.addEventListener('ended', () => close('full'));
    video.addEventListener('error', () => close('error'));
    if (doc.addEventListener) doc.addEventListener('keydown', onKey, true);

    const playPromise = video.play ? video.play() : null;
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => close('error'));
    }
  });
}

// --- Minimal CSS for the overlay (callers inject once; kept here as a string
// so the player stays self-contained — ui.js can inline it or link it). ---
export const INTRO_PLAYER_CSS = [
  '.oracle-intro-overlay{position:fixed;inset:0;z-index:9999;background:#05050c;box-sizing:border-box;',
  'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:16px;overflow-y:auto}',
  '.oracle-intro-video{width:min(100%,960px);max-width:100%;max-height:min(82vh,82dvh);height:auto;background:#000;border-radius:8px}',
  '@media (max-width:640px){.oracle-intro-overlay{padding:10px}.oracle-intro-video{max-height:70dvh}.oracle-intro-skip{width:min(100%,320px)}}',
  '.oracle-intro-skip{padding:10px 18px;border-radius:8px;border:1px solid #2a2a44;',
  'background:#1a1a2e;color:#f2f2f8;font:inherit;font-weight:700;cursor:pointer;min-height:44px}',
  '.oracle-intro-skip:hover,.oracle-intro-skip:focus-visible{border-color:#00e5ff;outline:none}',
  '.oracle-intro-note{color:#a9a9c0;font-size:.9rem;margin:0;text-align:center}',
  '.oracle-intro-controls{display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:center}',
  '.oracle-intro-mute{padding:10px 14px;border-radius:8px;border:1px solid #2a2a44;background:#1a1a2e;color:#f2f2f8;font:inherit;font-weight:700;cursor:pointer;min-height:44px}',
  '.oracle-intro-volume{width:140px;min-height:44px;accent-color:#00e5ff}',
  '@media (prefers-reduced-motion:reduce){.oracle-intro-overlay{display:none}}',
].join('\n');
