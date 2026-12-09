// Cutscene voice acting (Chris, Dec 9): pre-rendered character voices,
// anime mouth flap synced to playback amplitude via WebAudio analyser.
// Tool choice (best-tool-first): Kokoro-82M ONNX (Apache-2.0, top open
// TTS quality, CPU-feasible offline) over Piper (MIT, more robotic),
// Coqui XTTS (non-commercial license), edge-tts (online service, unclear
// commercial terms). No voice cloning of real people — stock voices only.
// Reusable: add a profile + clips per character, call playVoiceLine().

export const VOICE_PROFILES = {
  edbert: { name: 'Dr. Edbert', engine: 'kokoro-82m-onnx', voice: 'bm_george', pitch: 0.96, lang: 'en-gb', character: 'eccentric older scientist' },
  player: { name: 'Player', engine: 'kokoro-82m-onnx', voice: 'am_michael', pitch: 1.0, lang: 'en-us', character: 'muffled mumble, words not meant to be clear' },
};

// Pure: RMS amplitude -> mouth openness 0..1 (anime flap, not lip-sync).
export function mouthOpenFromRms(rms) {
  if (!rms || rms < 0.02) return 0;
  return Math.min(1, (rms - 0.02) * 6);
}

let clipsPromise = null;
function loadClips() {
  if (!clipsPromise) clipsPromise = import('./cutscene-voice-audio.js?v=1').then((m) => m.VOICE_CLIPS);
  return clipsPromise;
}

function clipUrl(clip) {
  const bin = atob(clip.chunks.join(''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return URL.createObjectURL(new Blob([bytes], { type: clip.mime }));
}

// Plays one clip; onMouth(open01) fires per animation frame from the
// analyser (fallback: timed flap), onStart/onStop bracket playback so
// mouth/expression start and stop exactly with the voice.
export function createVoicePlayer({ onMouth = () => {}, onStart = () => {}, onStop = () => {} } = {}) {
  let audio = null; let raf = 0; let actx = null; let token = 0;
  function stop() {
    token += 1;
    cancelAnimationFrame(raf);
    if (audio) { try { audio.pause(); } catch { /* noop */ } audio = null; }
    onMouth(0); onStop();
  }
  async function play(clipId) {
    stop();
    const my = token;
    let clips;
    try { clips = await loadClips(); } catch { return false; }
    if (my !== token || !clips[clipId]) return false;
    audio = new Audio(clipUrl(clips[clipId]));
    audio.volume = 0.95;
    let analyser = null;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') await actx.resume();
      const src = actx.createMediaElementSource(audio);
      analyser = actx.createAnalyser(); analyser.fftSize = 512;
      src.connect(analyser); analyser.connect(actx.destination);
    } catch { analyser = null; }
    const buf = analyser ? new Float32Array(analyser.fftSize) : null;
    const tick = () => {
      if (my !== token || !audio) return;
      if (analyser) {
        analyser.getFloatTimeDomainData(buf);
        let sum = 0; for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        onMouth(mouthOpenFromRms(Math.sqrt(sum / buf.length)));
      } else {
        onMouth(0.35 + 0.45 * Math.abs(Math.sin(Date.now() / 90)));
      }
      raf = requestAnimationFrame(tick);
    };
    audio.addEventListener('ended', () => { if (my === token) stop(); });
    try { await audio.play(); } catch { return false; }
    if (my !== token) return false;
    onStart(); tick();
    return true;
  }
  return { play, stop, get playing() { return !!audio; } };
}
