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
// Wired into ui.js maybePlayIntro() (first hatch).
// Pure decision logic (shouldPlayIntro) has no DOM and is node-testable;
// playFirstHatchIntro() is the DOM overlay and no-ops without a document.
//
// Video file (Dec 14, 2026): the ~22.7 MB / 71s / 720p file lives in R2
// (dwc-images bucket, key `media/oracle-net-intro-v3.mp4`, content-type
// video/mp4) and is served through /api/images?key=… — the same route
// the category banners use. The staged local copy at
// assets/media/oracle-net-intro-v3.mp4 stays as a fallback source for
// local preview; if both fail (or streaming stalls), the player shows
// the poster card + a Begin button instead of trapping the hatch.
// NOTE for whoever uploads: set the R2 object's content-type to
// video/mp4 — /api/images serves the stored metadata verbatim.

import { isReducedAnimations } from './options.js';

// --- Seen flag (localStorage for now; DB-backed flag is the follow-up) ---
export const INTRO_SEEN_KEY = 'rcr-oracles-intro-seen-v1';
export const INTRO_VIDEO_R2_KEY = 'media/oracle-net-intro-v3.mp4';
export const INTRO_VIDEO_DEFAULT_URL = '/api/images?key=' + encodeURIComponent(INTRO_VIDEO_R2_KEY);
export const INTRO_VIDEO_LOCAL_URL = 'assets/media/oracle-net-intro-v3.mp4';
export const INTRO_VIDEO_SOURCES = [INTRO_VIDEO_DEFAULT_URL, INTRO_VIDEO_LOCAL_URL];
export const INTRO_POSTER_R2_KEY = 'media/oracle-net-intro-v3-poster.jpg';
// Poster ships with the page (97 KB) so the fallback card always renders,
// even before the R2 upload exists.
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
  fallbackUrl = INTRO_VIDEO_LOCAL_URL,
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
    // Reduced motion: never create the overlay at all. (The CSS also hides
    // it, but a hidden <video> would still play its audio — Dec 14 fix.)
    try {
      const mm = typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
      if (mm && mm.matches) { finish('skipped'); return; }
    } catch (e) { /* keep playing */ }

    const overlay = doc.createElement('div');
    overlay.className = 'oracle-intro-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-label', 'ORACLE NET intro video');
    overlay.setAttribute('aria-modal', 'true');

    const video = doc.createElement('video');
    video.className = 'oracle-intro-video';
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
    if (typeof skip.focus === 'function') { try { skip.focus(); } catch (e) {} }

    let done = false;
    let stallTimer = null;
    const clearStall = () => { if (stallTimer) { clearTimeout(stallTimer); stallTimer = null; } };
    const close = (played) => {
      if (done) return;
      done = true;
      clearStall();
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
    if (doc.addEventListener) doc.addEventListener('keydown', onKey, true);

    // Poster fallback (Dec 14, 2026): every source failed or stalled —
    // show the poster as a welcome card with a clear Begin button. The
    // hatch underneath is one tap away; seen is marked on that tap.
    const showPosterFallback = () => {
      if (done) return;
      clearStall();
      try { video.pause(); } catch (e) {}
      const img = doc.createElement('img');
      img.className = 'oracle-intro-poster';
      img.src = posterUrl || '';
      img.alt = 'ORACLE NET — enjoy the adventure!';
      if (video.parentNode) video.parentNode.replaceChild(img, video);
      note.textContent = 'The welcome film could not load — no worries. Enjoy the adventure!';
      mute.style.display = 'none';
      vol.style.display = 'none';
      skip.textContent = 'Begin →';
      skip.setAttribute('aria-label', 'Begin — close the intro card');
      if (typeof skip.focus === 'function') { try { skip.focus(); } catch (e) {} }
    };

    // Autoplay can be refused (sound on, gesture spent on the hatch +
    // the HEAD check). Instead of giving up, offer a Play button.
    const showPlayButton = () => {
      if (done || overlay.querySelector('.oracle-intro-play')) return;
      const play = doc.createElement('button');
      play.type = 'button';
      play.className = 'oracle-intro-skip oracle-intro-play';
      play.textContent = '▶ Play the intro';
      play.setAttribute('aria-label', 'Play the intro video');
      play.addEventListener('click', () => {
        play.remove();
        const pp = video.play ? video.play() : null;
        if (pp && typeof pp.catch === 'function') pp.catch(() => showPosterFallback());
      });
      controls.insertBefore(play, skip);
      note.textContent = 'Your first hatch! Tap Play for the welcome film — or skip it any time.';
      if (typeof play.focus === 'function') { try { play.focus(); } catch (e) {} }
    };

    // Source chain: R2 first, staged local copy second, poster last.
    // A source that errors — or never reaches canplay in 12s (broken
    // Range streaming can hang instead of erroring) — falls through.
    const sources = [videoUrl, fallbackUrl].filter(
      (u, i, a) => u && a.indexOf(u) === i);
    let sourceIdx = 0;
    let canPlay = false;
    const trySource = () => {
      if (done) return;
      if (sourceIdx >= sources.length) { showPosterFallback(); return; }
      canPlay = false;
      video.src = sources[sourceIdx];
      clearStall();
      stallTimer = setTimeout(() => { if (!canPlay) { sourceIdx += 1; trySource(); } }, 12000);
      const pp = video.play ? video.play() : null;
      if (pp && typeof pp.catch === 'function') {
        pp.catch((err) => {
          // NotAllowedError = autoplay policy, not a broken file.
          if (err && err.name === 'NotAllowedError') { clearStall(); showPlayButton(); return; }
          if (!canPlay) { sourceIdx += 1; trySource(); }
        });
      }
    };
    video.addEventListener('canplay', () => { canPlay = true; clearStall(); });
    video.addEventListener('playing', () => { canPlay = true; clearStall(); });
    video.addEventListener('error', () => {
      if (done || canPlay) return;
      sourceIdx += 1;
      trySource();
    });
    trySource();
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
  '.oracle-intro-poster{width:min(100%,960px);max-width:100%;max-height:min(82vh,82dvh);height:auto;object-fit:contain;background:#000;border-radius:8px}',
  '.oracle-intro-play{border-color:#00e5ff}',
  '@media (prefers-reduced-motion:reduce){.oracle-intro-overlay{display:none}}',
].join('\n');
