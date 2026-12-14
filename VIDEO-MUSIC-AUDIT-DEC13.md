# Video intros + music audit (Dec 13, 2026) — staged locally, nothing live

## ORACLE NET intro video — DONE, staged
- Source: `files/oracles-vision-work/oracle-net-intro-v3.mp4` — 77,531,614 B (74 MiB), 1280×720, 71.0s, 8.74 Mbps.
- Compressed with ffmpeg 8.1.2: `scale=min(1280,iw)`, libx264 preset medium **crf 28**, yuv420p/high, AAC 128k, `+faststart` (moov verified before mdat).
- Staged: `assets/media/oracle-net-intro-v3.mp4` — **22,727,042 B (21.7 MiB / 22.7 MB)**, 1280×720, 71.0s, 2.56 Mbps. Under the 25 MB target.
- Poster: `assets/media/oracle-net-intro-v3-poster.jpg` — 97,409 B, frame at 10s (cliff + glowing Aeon at sunset; frames at 3/10/30/60s inspected, 10s chosen).
- Wiring (already present, verified): `ui.js maybePlayIntro()` → first hatch only, `shouldPlayIntro` gates seen-flag + first-hatch + reduced-motion (Options REDUCED or OS `prefers-reduced-motion`), HEAD-checks the file first and does NOT mark seen if missing, fire-and-forget so hatch UI is never blocked. Skip button + Escape; seen flag `rcr-oracles-intro-seen-v1` in localStorage, marked on full/skipped/error so it never replays or traps.
- Added Dec 13: poster + `preload=metadata`, mute toggle + volume slider in the overlay, intro volume follows the new Options music-volume.

### Hosting / push limits — read before pushing
- **Cloudflare Pages: 25 MiB per-file limit** — 21.7 MiB fits, but with little headroom; any re-export must stay under it.
- **GitHub: warns >50 MB, hard-blocks >100 MB** — pushable, but a 22 MB binary bloats every clone forever. Preferred: **Cloudflare R2** (or Pages direct upload) and point `INTRO_VIDEO_DEFAULT_URL` at it; keep the local staged copy as the upload source. Do not commit the 77 MB source.
- Same caution already applies to `audio/` (181 MB total, e.g. `vnr-station-loop.mp3` 16 MB) and `videos/` (60 MB) if they are ever pushed through git.

## Mall intro — checked, working as designed
- First-visit walk-in is a native 9-shot SVG storyboard (`mall-walkin-scenes.js`), not a video: skip button, tap-to-walk-faster, dots, `mallFirstVisitSeen` flag, Replay button in the Mall, REDUCED animations → frozen-frame menu. No change needed.
- Mall music: `audio/sunny-town-square-loop.mp3` (Chris's loop) via `#mallMusic`, plus a native-controls "Shopping tune" player in the Mall panel.

## Editor VCR fox intro — storyboard only, correctly not wired
- `~/workspace/your_files/heart-rise-editor/VIDEO-STORYBOARD-POLISH-DEC13.md` exists (VCR/TV drop-in, "Editing your profile" tape, training fox, presets tour, FIN + TV rolls off right; hidden RCR sticker easter egg). Status line: **after editor fixes ship, no generation yet** — so no video asset and no editor wiring, per Chris's order. `heart-rise-editor.js`/`profile-studio.js` contain zero audio/video refs. (`assets/js/vcr.js` is VCR Coin, unrelated.)

## Music audit (game / Mall / editor)
Chris's tracks in `audio/` are primary everywhere in the game; no copyrighted tracks found.
| Where | Track | Source |
|---|---|---|
| Lobby/Sanctuary | `audio/creature-ranch-hub-loop.mp3` | Chris loop (`#lobbyMusic`) |
| Ranch | `audio/ranch-of-discovery-loop.mp3` | Chris loop (`#ranchMusic`) |
| Mall + Explore tour | `audio/sunny-town-square-loop.mp3` | Chris loop (`#mallMusic`) |
| Secret Lab | Chris's own 2:02 track, base64 in `secret-lab-audio.js` (3.9 MB JS, lazy-imported; source `audio/secret-lab-loop.mp3`) | Chris, primary not recreation |
| Battle + win fanfare | Web Audio chiptune, original notes in `ui.js` | No file, no copyrighted melody |
| Music page | `audio/01–21 …mp3` album | Chris's album |
| Profile soundscapes (editor/community) | `assets/audio/*.mp3` rain/storm/night/city/cafe/paris/violin + Canon/Für Elise | CC0/CC-BY, documented in `assets/audio/SOUNDSCAPES.md` — keep CC-BY attribution visible wherever credits show |
- Note: `community.js` labels Canon "Canon in D minor" — it is D major; cosmetic label fix for Chris's tap, not changed here.

### Mute/volume — was missing in game, added Dec 13
- Before: Options had music ON/OFF only; area/lab/tour/battle volumes were hardcoded.
- Added: `musicVolume` option (default 0.7, clamped, legacy saves default via `musicVolume()` helper), Options slider (0–100%, live-applies), wired to area tracks (`syncAreaMusic`), battle master gain, Secret Lab fade target, Explore tour, and the intro video. Intro overlay also got its own mute + slider. Profile soundscapes already have play/pause; uploaded-track/radio players use native `<audio controls>` (built-in volume).

## Bot test (local only)
- `node assets/js/oracles/test-oracles.mjs` — **437 passed, 0 failed**.
- `node --check` clean: intro-player, options, ui, explore.
- Node logic check: first-hatch plays, reduced-motion blocks, seen flag persists and blocks replay, volume default/clamp/legacy = 0.7/1/0/0.7.
- Local HTTP: video/poster/oracle.html/intro-player.js all 200 with correct sizes/types. (Python test server ignores Range; Cloudflare serves ranges — verify seeking on the real host after upload.)
- Not done: real-browser playback/autoplay check (needs Chris's tap + live/staging host), R2 upload, any push. Nothing live.
