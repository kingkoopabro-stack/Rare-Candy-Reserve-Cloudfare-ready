# HANDOFF — staging preview tasks (Dec 19, 2026, late)

- **Agent Role:** Slabb (main chat + after-conversation verification pass)
- **Branch:** `staging` @ `4b508cd7e02c29b92b95a502c4f8167ea1160730`
  (pushed Dec 20, 2026 ~02:36 EST at Chris's tap; base was
  `9485f04cbab7ca4e51980186bb89e40216a0bc15`. Production `main` untouched.)
- **Preview URL:** https://staging.rarecandyreserve.pages.dev —
  remote browser check **REMOTE_UNVERIFIED** (VM headless Chromium cannot
  tunnel HTTPS through the outbound proxy; tested — fails for example.com
  too, not pages.dev-specific). Local equivalent:
  `http://127.0.0.1:8788` serving this exact folder, `Cache-Control: no-store`.
- **Served directory:**
  `~/workspace/goals/rare-candy-reserve-website-publishing/hidden_files/staging-branch/`

## What was done (Chris's 4 tasks, staging only)

1. **Local preview + Playwright harness:** `tests/serve.mjs` (127.0.0.1:8788,
   no-store, benign `/api/*` stubs), `tests/playwright.config.mjs`
   (desktop 1440×900 + mobile 390×844), `tests/preview.spec.mjs`,
   `tests/package.json` (`@playwright/test` pinned 1.65.1 to match cached
   Chromium 1255). No build step added to the site.
2. **Steady Wave radio status:** `index.html` tune-in line starts with only
   "Currently off air" visible, "Live now" `hidden` + `aria-hidden="true"`;
   `assets/js/site.js` probes the stream (headers within 4.5s or it counts
   as off air) combined with admin `live_mode`, flipping exactly one state
   visible via `hidden` + ARIA. Cache bumped `site.js?v=swstatus1` (31 pages).
3. **Checkout labels aligned to Square · PayPal · Cash App** (checkout code
   untouched): top-bar chip on index/shop (was "Secure checkout by Square"),
   Holiday Sale banner, cart drawer, homepage + shop footers, and the same
   footer line on 26 other pages that still read only "PayPal · Cash App".
   `console.html` already read "Square (card) · PayPal · Cash App" — left.
   The `checkout-options.html` section heading "Secure checkout by Square"
   is about Square specifically — left.
4. **This handoff + verification below.**

## Files touched

- `index.html`, `shop.html` (chip, banner/footer, radio line)
- 26 other `*.html` (footer label only): about, admin-listings,
  businesses-we-support, card-generator, chart-prices, community, contact,
  create, dj-lite, filters, merch*, music, nerd, oracle, podcast, radio
- `assets/js/site.js` (radio probe + cart drawer label)
- 31 pages: `site.js?v=swstatus1` cache bump
- `tests/serve.mjs`, `tests/playwright.config.mjs`, `tests/preview.spec.mjs`,
  `tests/package.json`, `tests/screenshots/*.png` (+ `-stripped` copies)
- `HANDOFF.md` (this file)

## Contract changes

- None. No API, schema, or checkout behavior changed. Label text and the
  homepage radio status rendering only.

## Bot test results

- `pnpm install` in `tests/` timed out resolving `@playwright/test@1.65.1`
  and its approval expired — the pnpm suite itself has **not** run yet.
- The same assertions were run equivalently via the already-installed
  playwright package + cached Chromium against `http://127.0.0.1:8788`
  (script: `~/workspace/proactivity/staging-verify-dec19/verify.mjs`,
  output: `verify-output.txt` beside it): **30/30 checks passed** —
  desktop + mobile home/shop load, no-store header, chip/banner/footer/
  drawer labels, radio LIVE (mocked answering stream: only "Live now"
  visible, correct hidden/ARIA) and OFF AIR (mocked refused stream: only
  "Currently off air"), zero console errors, zero broken local assets.
- Two harness bugs found and fixed in `tests/preview.spec.mjs` so the pnpm
  run will pass when installed: `.v37-sub2` matched two hero lines
  (strict-mode violation — now pinned with `hasText: "Checkout is up"`),
  and the deliberately-aborted stream logs a Chromium console error that
  the watcher now ignores; a chip assertion was added.
- Screenshots: `tests/screenshots/{home,radio-live,radio-offair,shop}-{desktop,mobile}.png`
  (metadata stripped, verified read-back NONE; `-stripped` copies beside).

## Push + gate check (Dec 20, 2026 ~02:36 EST)

- 37 files pushed to `staging` at Chris's tap → commit
  `4b508cd7e02c29b92b95a502c4f8167ea1160730`. Read-back on GitHub confirmed:
  `swStatusLive` in `index.html`, `probeSwStream` in `assets/js/site.js`,
  `HANDOFF.md` and `tests/preview.spec.mjs` present.
- Gate check (`gate-check.mjs`, preview vs production): **DIFF** on exactly
  `/`, `/shop.html`, `/community.html`, `/assets/js/site.js`; **SAME** on
  `/assets/js/community.js`, `/assets/css/style.css` — the intended change
  set only, nothing extra.
- Screenshot PNGs were NOT pushed (the GitHub snapshot tool takes text
  files only); they stay local in `tests/screenshots/` as evidence.

## Open bugs / unverified

- Remote preview browser check: **REMOTE_UNVERIFIED** (proxy, above) —
  the gate check above verifies served bytes, not a browser render.
- pnpm `@playwright/test` suite not yet run (install blocked, above) —
  equivalent checks passed, but do not claim the pnpm run happened.
- Nothing is merged to production. That waits for Chris's separate tap
  after he reviews the staging preview.

## Next action

- Chris: review https://staging.rarecandyreserve.pages.dev, then tap to
  merge the same verified files to `main` (with live md5 verify after),
  or hold. Optional: tap to retry `pnpm install` in `tests/`.

---

## Dec 20, 2026 — daily always-improving (Slabb, staging tree only, NOT pushed)

- **Agent Role:** Slabb (scheduled daily run)
- **Branch:** staging tree (local) — production untouched, nothing pushed
- **Files Touched:** `music.html` only (backup: `hidden_files/daily-2026-12-20/backups/music.html.bak`)
- **Fix:** the "End of the year" album button linked to `shop.html?item=album-end-of-the-year`, but that catalog entry is `draft:true` and `showDetail()` refuses drafts — visitors landed on the generic shop grid (dead end, 11 days before the Dec 31 release). Button now goes to the Spotify pre-save (`tiny.cc/asteadyheart`, the link already used on the same card) labelled "Pre-save on Spotify — free / Auto-adds to your library on December 31, 2026"; the duplicate pre-save line under it now honestly notes direct download opens when Chris sets the price + iTunes pre-sale is live. Same dead-end pattern removed from all 20 "Direct single — price soon" links in the singles grid (now plain text: "Direct single — opens when Chris sets the price" — matches the section's own header text). No prices, no other copy changed.
- **Contract Changes:** none (links/text only).
- **Bot Test Results:** diff vs backup = 44 lines (22 out / 22 in, exactly the intended changes); HTML parses clean; local no-store serve of the staging tree returned music.html HTTP 200 with the new CTA present exactly once; zero remaining `shop.html?item=album-end-of-the-year` or `shop.html?item=single-` links in music.html. Remote preview: REMOTE_UNVERIFIED (not run — local tree only).
- **Open Bugs:** direct-download delivery for albums still email-manual (copy already says so); End of the Year direct price still Chris's call.
- **Next Action:** Chris tap to push `music.html` to the staging branch → gate check + preview → separate tap for main.

---

## Dec 20, 2026 — Layout Library page + apply never forces a save (Slabb, staging tree only, NOT pushed)

- **Agent Role:** Slabb (main chat, at Chris's direction)
- **Branch:** staging tree (local) — production untouched, nothing pushed
- **Files Touched:** `assets/js/community.js`, `community.html` (cache-bust `community.js?v=codehide1` → `?v=layoutlib1`), NEW `layouts.html`, NEW `tests/layout-hub.check.mjs`. Backup: `hidden_files/backups-dec20/community.js.pre-layout-hub-fix`.
- **What changed (Chris's asks, in order):**
  1. The layout picker no longer sits on top of the signed-in hub/editor. The old "Style ideas" strip is deleted from the top of Edit Profile.
  2. Premade layouts now live on a dedicated page — the **Layout Library** (route `#/layouts`, doorway page `layouts.html`, 🎨 Layouts pill in the hub's More row). Wix-style per Chris's reference screenshots: the visual IS the card (tall 300px desktop / 230px mobile live renders in each layout's own colors/fonts — not the old 160px minis), name + price UNDER the card, Preview/Apply under that. Grouped by kind (⚡ Quick looks / Free / Lucre / 🎵 Soundscape / Website templates / Your published) with a search box and kind chips on top — members pick what their page is for and the library sorts to it. One big card per row on mobile, several across on desktop.
  3. Edit Profile keeps one expandable — "🎨 Open to look at premade layouts" — holding a short note + the Library button. Nothing else about layouts crowds the editor.
  4. **Applying a layout never forces a save or a purchase.** `useStyleIdea` no longer saves the form first; `storeApply` no longer buys + POSTs `/profile` on the spot. Both stage the look in the editor (same path as Try): the member hits Save profile only if they want to keep it, and a priced layout is bought at that save via saveProfile's existing staged-purchase route. Store card button now reads "Apply · N ◈ on save". Copy fixed to match (Taffy help text, mixer note — saving keeps a look on YOUR page only, never publishes for everyone; publishing stays the separate 📣 button).
  5. Preview = your own page wearing the look, scroll-only — verified there is no Save button inside the preview.
- **Contract Changes:** none (no API/D1 changes). New client route `layouts` + NAV entry.
- **Bot Test Results:** `tests/layout-hub.check.mjs` (local no-store server, fake signed-in member, POST-counting stubs): **45/45 PASS** across desktop 1440×900 + mobile 390×844 + editor flow + layouts.html doorway. Includes: 56 library cards, grouped, search filter, Lucre chip filter, tall previews (300px/230px), mobile single-column no-overlap, zero POSTs to /profile and /lucre on Apply (free and priced), try banner + unsaved note shown, hub Layouts pill present, no console/page errors. Screenshots in `tests/screenshots/` (layout-library-desktop/mobile, layout-preview-desktop/mobile). Found + fixed during testing: viewLayouts re-render loop when /api/layouts returns nothing usable (loadUserLayouts resolves with userLayouts still null) — now loads once and re-renders only on success. Remote preview: **REMOTE_UNVERIFIED** (not pushed yet; local tree only).
- **Open Bugs:** none new. The drag-and-drop design editor's own template gallery (Wix-editor-style) is NOT part of this change — Chris is testing the app's drag-and-drop himself first.
- **Next Action:** Chris tap to push the 5 files above to the staging branch → gate check → he reviews the preview → separate tap for main.

---

## Dec 20, 2026 (later) — pick→editor flow, REAL templates, soundscape bundles (Slabb, staging tree only, NOT pushed)

- **Agent Role:** Slabb (main chat, at Chris's direction)
- **Branch:** staging tree (local) — production untouched, nothing pushed
- **Files Touched:** `assets/js/community.js`, `tests/layout-hub.check.mjs` (same push set as the Layout Library entry above: community.js, community.html, layouts.html, HANDOFF.md, tests/layout-hub.check.mjs)
- **What changed:**
  1. **Pick → editor flow (Wix-style, Chris's ask):** the Library card button is now "Use this layout →". It applies the layout and drops the member straight into Edit Profile with it staged (existing `storeTry` path) — rearrange, rename, change any field, then Save or walk away. Library header copy and the try banner say exactly that ("You're in the editor with 'X' applied — rearrange it, rename things, change any field…"). The Wix reference pass (Chris's browser, read-only) confirmed this is Wix's own flow: card → Edit → editor.
  2. **Templates are templates now, not color schemes (Chris's note):** the 10 elegant/sleek layouts from the earlier entry were reworked so each changes the page SCENE (composed background), the CONTAINERS (shape/border/shadow), the BUTTONS (shape/fill/lettering) and the avatar frame — e.g. Ivory & Gold has a gold page frame + outline serif buttons + square avatar; Noir Glass has frosted 18px-radius glass cards + pill glass buttons; Golden Hour has an actual sun disc in its sky.
  3. **8 more templates:** Gothic Rose (goth), Celtic Mist (Celtic hills landscape), Respawn (gamer, RGB gradient-border containers), Neon Grid '84 (neon retro), Vapor Mall (vaporwave), Mountain Dawn (landscape), plus two **landscape + soundscape bundles**: Rainy Forest (animated rain + `soundscape:"rain"`) and Firefly Meadow (drifting fireflies + `soundscape:"night"`). All pure CSS, zero credits, no external files. Library now holds **74 cards**.
  4. **Soundscape choice is the member's (Chris's ask):** bundles stage their sound into the editor's existing "What plays on my page" select (verified value = rain), which already offers every soundscape, the radio, Spotify/SoundCloud, and "Nothing — no sound on my page". The try banner now says when a sound comes with a layout and where to change/turn it off.
  5. **Background pictures:** layouts already support full picture backgrounds (`bg_image_url` — Kitsune Shrine ships one) and Edit Profile already has a background-picture link field. If Chris supplies background images, new layouts can be built on them directly.
- **Contract Changes:** none (no API/D1 changes).
- **Bot Test Results:** `tests/layout-hub.check.mjs` — **ALL CHECKS PASSED** (59 checks: desktop 1440×900 + mobile 390×844 + editor flow + doorway). New coverage: themed set 2 all present (74 cards), bundles sit in the 🎵 Soundscape group, Rainy Forest stages `theme_soundscape=rain`, the "Nothing" off option exists, banner carries the sound-choice note, zero POSTs to /profile and /lucre across every apply path. Found+fixed during the first run of the Library build: viewLayouts re-render loop on empty /api/layouts (see earlier entry). Screenshots: `tests/screenshots/` (layout-library-*, layout-elegant-*, tpl-rainy-forest, tpl-celtic-mist, tpl-gothic-rose, tpl-respawn). Remote preview: **REMOTE_UNVERIFIED** (not pushed yet).
- **Open Bugs:** none new.
- **Next Action:** Chris tap to push the 5 files to staging → gate check → he reviews the preview → separate tap for main.

---

## Dec 20, 2026 (follow-up) — Library cards now hold the ENTIRE template (Slabb, staging tree only, NOT pushed)

- **Chris's note:** the mini cards "are not helpful for choosing a layout — you cannot get enough information about what you are choosing." Correct: the old mini was a 4-section stub (banner/head/about/post) clipped at 300px.
- **Fix:** Library cards rebuilt. Name on top, then the ENTIRE template in a scrollable frame inside the card (440px desktop / 400px mobile, `overflow-y:auto`) — banner, page head, About, What I sell, links, Now playing (soundscape bundles name their sound), posts, Top Friends, guestbook, "— end of the template —". New builder `layoutFullDemoHTML` reuses the mini's scoped-CSS method; `hide_sections` is honored (Rainy Night's card shows no Top Friends, because the layout hides them). Website templates show their actual custom page HTML. Description + price under the frame, then Preview / Use this layout. Phone-store minis unchanged (compact surface, different job).
- **Bot Test Results:** suite re-run — **ALL CHECKS PASSED**. New checks: frame content 1,848px tall inside the 440px frame (desktop), full section stack present in the card, hidden sections stay hidden. Screenshots: `tests/screenshots/card-rainyforest-top.png` / `card-rainyforest-bottom.png` (same card, frame scrolled to the bottom — Guestbook + end mark visible).
- **Next Action:** unchanged — Chris tap to push the 5 files to staging.

---

## Dec 20, 2026 (follow-up 2) — the SIMPLE editor: designer hidden from members (Slabb, staging tree only, NOT pushed)

- **Chris's call:** after weeks of the "Wix-akin" designer not converging and members quitting over complexity, member editing becomes the simple path only. Editor effort stops here.
- **What changed (community.js only):** (1) Edit Profile's "🎨 Design my page (drag & drop)" button renders ONLY for team profiles (`isTeamProfile`); members see a one-line pointer to the Layouts group instead. (2) The same gate on the member-page action row (profileNavRowHTML). (3) Route guard at the top of `viewDesignEditor`: non-team members get a plain card explaining the designer is switched off + buttons to Edit Profile and the Layout Library; the Puck bundle never loads for them. Hide-not-delete: bundle, route, and all saved member blocks untouched; the operator's designer works exactly as before.
- **Bot Test Results:** full suite re-run — **ALL CHECKS PASSED**, including 5 new gate checks: member form has no designer button, member sees the simple-path pointer, member at #/design gets the switched-off card, `window.PuckEditor` stays undefined for members, operator is NOT shown the gate card. Screenshot: `tests/screenshots/designer-gate-member.png`.
- **Next Action:** Chris tap to push the same 5 files to staging.

---

## Dec 20, 2026 (follow-up 3) — the four standard buttons, the follow switch, who-can-message-me (Slabb, staging tree only, NOT pushed)

- **Chris's spec:** every member page starts with Add me · Subscribe · Message · Block (Block carries a report option), MySpace four-button format; Subscribe = follow (Facebook model — separate from friendship, free by default, paid only when the page's owner set a fee); every page type has the same inbox, and the owner picks who can message them.
- **Files Touched:** `assets/js/community.js`, `functions/api/follows.js` (NEW), `functions/api/members/[id].js`, `functions/api/direct-messages.js`, `tests/layout-hub.check.mjs`.
- **What changed:**
  1. **Four standard buttons:** ACTION_BUTTON_DEFS gains `subscribe` and `block`; default order is add, subscribe, message, block, favorite, group; with no saved `buttons_visible`, exactly the core four show (ACTION_BUTTON_CORE). Favorite/Group remain opt-in via Edit Profile > Buttons. All key lists updated to match (theme sanitizers ×2, save filter, overlay targets, Layout Bot, per-button label/colour editor, visibility checkboxes + intro copy).
  2. **Subscribe = follow:** NEW `functions/api/follows.js` (member_follows table, CREATE IF NOT EXISTS on first use — the member_blocks self-healing pattern; notification on subscribe). Free toggle via POST /api/follows; members payload gains `is_following` + `is_blocked` (members/[id].js, defaults-false try/catch pattern). Paid pages (owner-set fee + link) keep the creator path in the button itself — price shown, never this endpoint.
  3. **Block:** button opens a panel (Block / Block and report / Cancel, or Unblock) riding the inbox's existing block + report actions in direct-messages.js — the same block that stops DMs, reports land in the operator queue.
  4. **Who can message me:** new theme field `dm_who` (everyone default / circles = friends+subscribers / friends), full field trail (form select beside feed privacy, save, draft gather, apply-to-form, structural capture/restore, sanitizer). Enforced server-side in the DM send path after the block checks, with a plain-language refusal.
- **Bot Test Results:** full suite re-run — **ALL CHECKS PASSED**, including 7 new button checks against a stubbed member page: the four render in order, Favorite/Group absent by default, Subscribe fires exactly one /api/follows POST and re-renders "✓ Subscribed", the Block panel offers Block and report, and Block fires the inbox endpoint with the right target. Backend files parse-checked (esbuild). The DM gate itself is server code — not exercised by the local harness (no D1 here); marked **SERVER_UNVERIFIED** until staging.
- **Next Action:** Chris tap to push the staging batch (now 8 files: the 5 + follows.js, members/[id].js, direct-messages.js, and community.js carries everything client-side). Signup page-type flow is the next batch.

---

## Dec 20, 2026 (follow-up 4) — page types at signup + the server whitelist catch (Slabb, staging tree only, NOT pushed)

- **Chris's spec:** signup opens with "What type of page do you want to build?"; the type applies its preset; type changes allowed only once every few months (anti-abuse). Subscribe never forces payment — the owner sets the terms; only creator pages may charge.
- **Files Touched:** `assets/js/community.js`, `functions/api/_lib.js`, `functions/api/profile.js`, `tests/layout-hub.check.mjs`, `tests/lib-theme.check.mjs` (NEW).
- **⚠️ THE CATCH (would have silently killed follow-up 3):** the server's `parseTheme`/`cleanTheme` in `_lib.js` rebuild every theme from a field whitelist — `dm_who` was NOT in it, so the who-can-message-me setting would have been dropped on every profile save and the DM gate would have read "everyone" forever. Same for the Subscribe/Block button customisations (`PROFILE_BUTTON_IDS` had only the old four — the Subscribe → "Follow" rename would not have saved). All fixed in `_lib.js` (defaults + assignments + cleanTheme all-default guard + button ids), and pinned by the new `tests/lib-theme.check.mjs` — **ALL LIB CHECKS PASSED**. Any future theme field MUST be added to `_lib.js` too, or it does not exist.
- **Page types:** client registry `PAGE_TYPES` (social / creator / shop) + cooldown helper. Signup Step 1 opens with the type question (three pills, plain-language descriptions, pick rides the form as `page_type_pick`); a returning member sees their type read-only. Edit Profile gains a Page type control beside Page format: current type, the lock date when in cooldown, other types disabled while locked. `profile.js` enforces it server-side twice: stamped onto the new profile at creation (with the matching page format — shop → seller — as the starter), and guarded on later saves (a change inside 90 days is refused by keeping the stored type). The Subscribe button now honours a fee only on creator pages (or legacy pages with no type picked yet).
- **Bot Test Results:** full browser suite re-run — **ALL CHECKS PASSED**, including 9 new page-type checks (guest sees the question first, picking Creator sets the form pick + description; a just-typed member's editor shows "locked until" with the other types disabled). Server logic verified by `tests/lib-theme.check.mjs` (7/7). The profile.js create/guard paths themselves run only against real D1 — marked **SERVER_UNVERIFIED** until staging, same as the DM gate.
- **Next Action:** Chris tap to push the staging batch — now **11 files** (follow-up 3's 8 + `_lib.js`, `profile.js`, `tests/lib-theme.check.mjs`). Then the template brush-up + royalty-free backgrounds batch.

---

## Dec 20, 2026 (follow-up 5) — hang-in-there placeholder avatar (Slabb, staging tree only, NOT pushed)

- **Chris's call:** the balloon placeholder is out. A member with no photo gets the "Hang in there, baby!" work-poster kitten (his upload) as their base profile picture — the stereotypical motivational poster reads as "page under construction," which is the joke he wants. On their own page the slot note now says "This could be you — upload your picture." The starter banner needed no change: new pages already open with the Rare Candy Reserve header (`images/rcr-header-default.jpg`).
- **Files Touched:** `assets/js/community.js` (RCR_AVATAR_SRC + comment, alt text, owner note), `images/hang-in-there.jpg` (NEW — Chris's upload, metadata stripped and verified: 0 EXIF tags), `tests/layout-hub.check.mjs` (one new check).
- **Bot Test Results:** full suite — **ALL CHECKS PASSED**, incl. "no-photo members wear the hang-in-there poster."
- **Push note:** `images/hang-in-there.jpg` is binary — it rides the GitHub web-upload route (like the podcast audio), not the text snapshot push. Batch is now 11 text files + this image.

---

## Dec 20, 2026 (follow-up 6) — real royalty-free photo backgrounds for 9 templates (Slabb, staging tree only, NOT pushed)

- **Chris's spec:** templates ship complete with real backgrounds pulled from free-to-use libraries, so tech-naive members never have to supply their own.
- **Files Touched:** `assets/js/community.js` (9 store items), `images/backgrounds/` (NEW: 9 photos + CREDITS.md).
- **What changed:** sourced 9 photographs from Wikimedia Commons (Openverse's anonymous API is throttled/registration-gated — not used; no accounts created). Licenses: CC0 ×4, Public domain ×3, CC BY 4.0 ×1 (Tokyo Tower), CC BY 2.0 ×1 (Connemara) — every file's title, license, artist, and source page are recorded in `images/backgrounds/CREDITS.md`. Each photo: resized to 1600px wide, recompressed (53–353 KB), **metadata stripped and verified (0 EXIF)**. Wired as `theme.bg_image_url` (absolute production URL, the Kitsune Shrine precedent) into: Rainy Forest (misty forest, CC0), Deep Ocean (Laguna surf, PD), Mountain Dawn (Hallstatt lake, CC0), Starfield Drift (Milky Way, PD), Firefly Meadow (night sky, CC0 — fireflies still animate on top), Golden Hour (sky/sea sunset, CC0), Vapor Mall (Tokyo night, CC BY 4.0), Gothic Rose (roses on black, CC0), Celtic Mist (Connemara, CC BY 2.0). Each item's painted page-background scene was removed (it overrode the photo via the background shorthand) — containers/buttons/avatar styling and the animated overlays (rain, fireflies, stars) are untouched, and the misleading descriptions were rewritten to match the real photos.
- **Bot Test Results:** full suite — **ALL CHECKS PASSED (99)**. Visually verified on the full-page preview: Rainy Forest wearing the real misty-forest photograph (screenshot `tests/screenshots/fullpage-rainy-forest-photo-stripped.png`). Known presentation note: inside the small library cards the photo shows mainly in the gaps between demo sections (the demo cards are near-opaque) — the full effect is in Preview, which is one tap from every card.
- **Push note:** the 9 background photos are binary — web-upload route, like the kitten and the podcast audio. Batch is now 11 text files + `images/hang-in-there.jpg` + `images/backgrounds/` (9 photos + CREDITS.md).

---

## Dec 20, 2026 (follow-up 7) — personal photo OUT of the default header + photo templates show their photo in cards (Slabb, staging tree only, NOT pushed)

- **Chris's catch:** the default member header showed a personal photo (him + friends, St. Augustine) stretched across the banner. **Root cause (hunted down and proven by isolation tests):** `images/vita-nova-scarab-still.png` is mislabeled — the file actually contains the lantern-restaurant photo (320×180), and the default header's corner-mark `<img class="dwc-header-vnr">` renders at the FULL banner size (measured 1378×200, object-fit cover), painting that photo over the candy banner on every page using the default header. The site default banner file itself (`rcr-header-default.jpg`, crystal candy) verified byte-identical local vs live; Chris's own live profile banner is his clean RCR logo (verified via the public API) — the photo was never his banner; it was baked into the header code.
- **Files Touched:** `assets/js/community.js` only — removed the vnr `<img>` from `defaultHeaderHTML` and from the `headerSourceHTML` template, updated the stale comments. The scarab GIF features (Gilded Scarab layout, GIF picker) use a different file and are untouched.
- **Also:** photo-template library cards now fit the whole photograph into the demo's first screenful (demo-only `background-size:auto 500px` override in `layoutFullDemoHTML`) — the Rainy Forest card now visibly shows the misty forest instead of reading as a colour swatch.
- **Bot Test Results:** full suite — **ALL CHECKS PASSED**. After screenshot: `tests/screenshots/header-fixed-stripped.png` (banner = candy/vaporwave gradient + RARE CANDY RESERVE, no photo).

---

## Dec 20, 2026 (follow-up 8) — simple vaporwave header + glass photo templates + the REAL header root cause (Slabb, staging tree only, NOT pushed)

- **Chris's asks:** (1) the header should be a simple vaporwave background that just says RARE CANDY RESERVE — no busy picture, no username inside the banner confusing it with the member's name; (2) the Rainy Forest card showed "no forest at all."
- **REAL root cause of the whole header saga (found by computed-style + stylesheet-rule interrogation):** blanket rules `.dwc-banner-default img{width:100%;height:240px}` and `.dwc-banner-wide img{...}` (specificity 0,1,1) beat `.dwc-header-logo`/`.dwc-header-vnr` (0,1,0), so EVERY img inside the banner — the corner marks included — was stretched to full banner size with object-fit:cover. That one bug explains the personal photo stretched across the header (follow-up 7) AND the diagonal candy-SVG stripes that kept painting over both banner images after it.
- **Fixes:**
  - `assets/css/style.css`: all 7 blanket banner-img rules scoped to the direct child (`>img`): lines 1271, 1358, 1365, 1479, 1658, 2081, 2082. `style.css?v=` bumped to `headerfix1` in all 39 HTML pages (cache-bust rule).
  - NEW `images/rcr-header-vapor.jpg` (1600×500 PIL vaporwave gradient, metadata stripped + verified NONE) is the default header background; `defaultHeaderHTML` drops the in-banner @username span (brand only: logo + name + tagline); `headerSourceHTML` default src updated.
  - Photo templates went glass: card alpha lowered on all 9 photo templates (FORESTSOUND .82→.55, FIREFLY .85→.58, OCEAN .75→.5, STARFIELD .86→.6, GOTHIC solid→.72, VAPOR .82→.68, DAWN .93→.8, GOLDHOUR/CELTICMIST .94→.82) — the photograph now reads through the sections in the card AND on the real page (demo = real).
- **Bot Test Results:** full suite — **ALL CHECKS PASSED**. Screenshots: `tests/screenshots/header-vapor2-stripped.png` (simple vapor gradient, 48px logo, brand-only text), `tests/screenshots/tpl-rainy-forest-glass2-stripped.png` (forest visible through the demo panels).
- **Push scope grows:** + `assets/css/style.css`, + 39 HTML files (version-string only), + `images/rcr-header-vapor.jpg` (binary, web upload).

---

## Dec 21, 2026 — FULL staging → main merge at Chris's tap (Slabb subagent)

- **Agent Role:** merge executor (subagent). **Chris's tap:** Dec 21, 2026, 07:37 EST — "Merge everything staged to live now — 18+ gone for guests today."
- **Pre-merge steps:** (1) The signed-in-only 18+ community change (local-only until today) was pushed to staging FIRST: staging commit `78b1ac2` — `assets/js/community.js` (gated version; diff vs staging's previous copy proven to be exactly the 7 signed-in-only gating hunks: guest nav-pill filter, plain "Rules" label for guests, rules After Dark panel member-only + `renderAgeBlock()` member-only, adult tag gate → sign-in prompt, member-page gate → sign-in prompt, 🔞 badge guest filter, member-only panel cross-reference) + one-line `community.js?v=signonly1` bumps in `community.html` / `create.html` built from staging's own copies. Fetch-back md5s matched; preview host serves the gated community.js (md5 `243a8a18…`).
- **Staging Currency check: PASSED.** Full tree comparison (810 staging files vs 785 main files): **0 files exist on main that staging lacks**; main's only post-divergence commit `f796343` (18+ footer-sign removal) proven contained in staging's supersets — staging `site.js` has `dwc-18-entry` count 0 + the radio probe block (main→staging diff = 1 label line replaced + 57 lines added, nothing lost), and all 31 of f796343's HTML files carry `site.js?v=no18sign1` on staging.
- **Merged to main (70 files):** 57 text files in commits `17fa4895` (pages, tests, docs, HANDOFF.md, PREVIEW-GATE.md, layouts.html) and `eb458966` (assets + functions). Includes: member batch (Layout Library, simple editor gating, four buttons + page types), `functions/api/follows.js` (NEW), `functions/api/_lib.js` / `profile.js` / `direct-messages.js` / `members/[id].js`, radio live-detection fix, "Square · PayPal · Cash App" labels, podcast page with Episodes 3 + 4, `assets/css/style.css` (headerfix1), `tests/` suite. Every merged file was downloaded from staging @ `78b1ac2` and verified byte-identical by git blob SHA before pushing. Post-merge tree comparison: **0 differing files** between branches for everything present on both.
- **`collection.html` EXCLUDED** — staging's copy is a byte-duplicate of index.html; it was NOT created on main. The local-only reskin batch and Collection batch did not ride along.
- **⚠️ 13 BINARY FILES STILL PENDING — need the GitHub web-upload route (browser), same as their original staging pushes.** The connector's `push_files` reads files as UTF-8 and failed on the first binary ("invalid utf-8 sequence of 1 bytes from index 0"); nothing corrupt was committed (main head stayed at `eb458966`). Files: `audio/wta-ep3-learn-grow-create.mp3`, `audio/wta-ep4-selling-the-rainbow.mp3`, `images/hang-in-there.jpg`, `images/rcr-header-vapor.jpg`, `images/backgrounds/bg-celtic.jpg`, `images/backgrounds/bg-forest.jpg`, `images/backgrounds/bg-gothic.jpg`, `images/backgrounds/bg-mountain.jpg`, `images/backgrounds/bg-neon.jpg`, `images/backgrounds/bg-night.jpg`, `images/backgrounds/bg-ocean.jpg`, `images/backgrounds/bg-stars.jpg`, `images/backgrounds/bg-sunset.jpg`. Until they land, those URLs on production return the HTML fallback (verified `Content-Type: text/html`) — podcast Ep3/Ep4 audio won't play and the photo-background templates / kitten avatar / vapor header image won't load. Byte-exact local copies are in the staging tree (`hidden_files/staging-branch/`) and in `/tmp/merge-dec21/push-main/` (blob-SHA-verified against staging).
- **Live verification (byte-level; rendering REMOTE_UNVERIFIED per the VM proxy limit):** `assets/js/site.js` md5 `de61f8b8…` = staging's, `dwc-18-entry` count 0, radio probe present. `assets/js/community.js` md5 `243a8a18…` = the gated copy, 5 "18+ signed-in only" markers. `assets/css/style.css` md5 `cd50860c…` = staging's. `index.html` / `shop.html` / `community.html` / `podcast.html` / `music.html` byte-identical to the merged copies after stripping Cloudflare's per-request challenge script (each live page exactly 1,114 B larger). podcast.html references both Ep3/Ep4 audio files; footer labels read "Square · PayPal · Cash App" on index/shop; community.html references `community.js?v=signonly1`.
- **Standing note:** `functions/api/follows.js` D1 behavior is **SERVER_UNVERIFIED** — the code is now live, but its D1 table/notifications behavior has never been exercised against production D1; first real follow/subscribe actions should be watched.
- **Next Action:** parent uploads the 13 binary files to main via GitHub web upload, then re-checks their live Content-Types (image/jpeg, audio/mpeg). After that, staging and main differ ONLY by `collection.html` (excluded on purpose).

---

## Dec 21, 2026 — PayPal is the main checkout; Square card option HIDDEN until Square clears the account (Slabb subagent, STAGING ONLY)

- **Agent Role:** checkout change executor (subagent). **Branch:** staging. **Preview URL:** https://staging.rarecandyreserve.pages.dev
- **Chris's tap:** Dec 21, 2026, 18:03 EST — "Yes — PayPal as the main checkout, hide the Square card button until Square clears it." Cash App QR stays visible as the backup option. NOTHING pushed to main; main merge waits for Chris's later tap.
- **Staging Currency:** the push files were built from MAIN's own copies (fetched per-file from main @ `56edc91` via the GitHub connector), NOT from the local staging tree (which carries the unpushed reskin + Collection batches). Local `assets/js/site.js` was first proven byte-identical to production (md5 `de61f8b8…`). Post-push tree note: staging branch content for the 32 pushed paths = main + exactly this change. `collection.html` does not exist on main (excluded Dec 21) and was not touched.
- **Files Touched (staging commit `ce2e7bd451c47c50e3ca7b5f5273c39804482943`, 32 files):**
  - `assets/js/site.js` — 3 hunks only: (1) NEW flag `const SQUARE_CARD_HIDDEN = true;` at the top payment-config block with a restore comment (set it to `false` when Square answers the case; production keys/env per SQUARE-PRODUCTION-CHECKLIST.md); (2) gate at the top of `initSquareCheckout()` — while the flag is set, `#squareCartBox` is emptied, `display:none`, and the function returns before any Square SDK/quote work; the entire Square checkout below is KEPT INTACT (hide-not-delete); (3) PayPal cart block gains a "Checkout — pay with PayPal" heading so PayPal reads as THE checkout. PayPal wiring itself untouched (real payments to the PayPal business account, shipping as its own line, `custom` payload, IPN notify).
  - `shop.html` — `#paypalCartBox` now renders BEFORE `#squareCartBox` in the checkout box; intro copy now "Checkout is by PayPal — Cash App is also available."; the "Pay by card: use the Square card form above" instruction removed (it pointed at the now-hidden form); PayPal + Cash App instructions kept.
  - 31 HTML pages (incl. shop.html) — cache-bust only: `site.js?v=no18sign1` → `site.js?v=paypalmain1`. Verified by full diff vs pristine main copies: every page except shop.html differs by exactly that one line; shop.html by that line + the checkout hunks above; site.js by exactly the 3 hunks above.
- **Contract Changes:** none. No API, D1, env, or payment-flow changes. PayPal notify/IPN URL the code sends (unchanged, quoted from `assets/js/site.js`, both the cart form and `buyWithPayPal`): `https://rarecandyreserve.org/api/paypal-ipn`. Whether IPN is enabled inside the PayPal account itself remains UNVERIFIED (account-side setting).
- **Bot Test Results:** local Playwright suite `hidden_files/paypal-main-dec21/checkout-paypal-main.check.mjs` against a local no-store server (tests/serve.mjs) serving the exact changed files — **32/32 PASS** (16 checks × 1440x900 + 390x844): squareCartBox display:none / empty / 0-height, no `#squarePayBtn`, no `#square-card`, no Square form heading text, PayPal form present with notify_url + business + `_xclick` correct, PayPal heading present, PayPal box first in DOM, Cash App QR + text present, zero horizontal overflow. **Negative control:** the same suite against the UNMODIFIED code fails exactly the 16 Square/primacy checks (Square box renders 2,036 chars / 762px tall) and passes the PayPal/Cash App checks — the suite discriminates. Screenshots (metadata stripped, read-back NONE): `hidden_files/paypal-main-dec21/shots/checkout-paypal-main-{desktop,mobile}-stripped.png`. Remote preview rendering: **REMOTE_UNVERIFIED** (VM proxy limit — headless Chromium cannot tunnel to pages.dev; gate check is content-level).
- **Open Bugs / deliberately NOT changed in this batch (Square still presented as a payment method — Chris's call whether/when to update):** the "Square · PayPal · Cash App" footer label on 31 pages; the "🔒 Secure checkout · Square · PayPal · Cash App" chip on index.html + in the shop checkout box; index.html "Checkout is up and running — Square · PayPal · Cash App."; shop.html "Payment methods: Card (Square) · PayPal · Cash App…" note; checkout-options.html (meta/OG descriptions + the whole "Secure checkout by Square" card with card-entry steps); console.html footer variant "Square (card) · PayPal · Cash App"; the site.js Data Collection & Checkout Privacy Notice (Square processing paragraphs); community.js Vicinova copy ("Card sales are collected through Square…", several spots, + creator-subscribe Square copy); admin-listings.html operator copy + "Check Square checkout" button; tos.html third-party processor list; admin-app/index.html TOS line.
- **Next Action:** Chris reviews the staging preview; on his tap, the same verified files merge to main (live md5 verify after). When Square answers his case: set `SQUARE_CARD_HIDDEN = false` + production env per the checklist to restore card checkout in one step.

---

## Dec 21, 2026 (follow-up) — customer notice at checkout added to the same batch (Slabb subagent, STAGING ONLY)

- **Chris's addition:** Dec 21, 2026, 18:32–18:33 EST — a short customer-facing notice at the checkout payment area, his meaning: the shop is verifying with Square BEFORE using them for checkout, to make sure nothing goes wrong; PayPal is the main checkout for now.
- **Exact notice text (Chris's corrected wording, verbatim):** "PayPal is our main checkout for now. We're finishing verification with Square before card payments go live — making sure everything's safe first."
- **Placement:** `shop.html`, inside `#checkoutBox`, directly under the checkout intro copy and directly above `#paypalCartBox` — a bordered notice bar (site panel styling: `var(--line)` border, 12px radius, light panel background, 14px). It appears exactly when the payment options appear (cart non-empty). A second matching line on the shop page was NOT added separately: the checkout section is on shop.html itself, and the "Payment methods" note sits immediately below it — a duplicate line there would repeat the same sentence one screen down. The batch diff stays exactly: PayPal primary + Square card hidden + this notice (+ this log).
- **Bot Test Results:** suite re-run with a verbatim-notice assertion added — **34/34 PASS** (17 checks × 1440x900 + 390x844), screenshots re-taken + re-stripped (read-back NONE), same paths as the main entry above. Full final diff of shop.html vs main proven to be exactly: intro copy line, +1 notice line, PayPal/Square box order swap, removed "Pay by card" instruction, version bump.

---

## Dec 21, 2026 — ONE personal photo removed from About page (Slabb subagent, STAGING ONLY)

- **Agent Role:** photo-removal executor (subagent). **Branch:** `staging`. **Preview URL:** https://staging.rarecandyreserve.pages.dev
- **Chris's order:** Dec 21, 2026, 19:15 EST — "take down this pic i dont want pics of priscilla and her kid especially bad ones on the site", with the photo attached (his copy: 1188x775 PNG of the flea-market table wide shot). Scope clarification 19:16 EST: remove ONLY that one photo — nothing else, even on the same page.
- **Photo identified:** `images/dec5-40-flea-market-2.jpg` (4032x3024, 3,109,025 B; md5 `ab1778b76e80c93cdfb06f084e48aa79` — byte-identical in the local tree, on the staging preview, and on production). Visual match confirmed: woman in the black Metallica shirt at the left of the table, second person at the right edge, blue truck behind. Perceptual-hash scan of all 479 repo images ranked it the clear #1 match (distance 33; next candidate 66). It is a repo site asset (added with the Dec 5, 2026 About additions), NOT a member upload / R2 / D1 object.
- **Where it appeared:** exactly ONE place — `about.html`, `#flea-market-story` section, the second `<figure>` ("Another angle of the same table — busy days, full table."). Grep of the whole tree + the live production about.html found no other reference (no CSS/JS/OG/sitemap use).
- **Files Touched (staging only; main untouched):**
  - `about.html` — commit `efdfb5824e17035728110d2eed4fd009a8cb8d3b`: removed ONLY that one `<figure>` line (line 85). Built from the staging branch's own about.html (fetched via connector, blob SHA `32d45ea5…`, byte-identical to the preview copy) — the local working tree's about.html was NOT used (it carries the unpushed Collection cache-bust line). Every other figure on the page left exactly as-is.
  - `images/dec5-40-flea-market-2.jpg` — DELETED from staging, commit `4047fd95fe1feeaecfd3cc6b43791dc64d1e7762`.
  - `HANDOFF.md` — this entry.
- **Contract Changes:** none. No API/D1/R2/env changes. Production data untouched.
- **Bot Test Results:** local Playwright suite `hidden_files/photo-removal-dec21/about-photo-removal.check.mjs` — **26/26 PASS**: BEFORE tree (branch about.html + image present) control: target figure present + loads at 1440x900 and 390x844; AFTER tree (exact pushed about.html + image deleted): target gone from DOM, all 6 neighbouring photos (dec5-38, 51, 57, 42, 44, 47) still present AND loading, zero broken images, zero failed image requests, zero horizontal overflow, both viewports. (One pre-existing non-image failure in BOTH trees: the radio stream fetch — unrelated.) Screenshots, metadata stripped + read-back NONE: `hidden_files/photo-removal-dec21/shots/about-flea-{before,after}-{desktop,mobile}-stripped.png`. Remote preview rendering: **REMOTE_UNVERIFIED** (VM proxy limit); preview content verified by byte-compare after deploy (see gate note in the run report).
- **Open Bugs:** none from this change. NOTE for Chris (no action taken, per his one-photo scope): two neighbouring flea-market shots in the same section (`dec5-38-flea-market-1.jpg`, rotated close angle; `dec5-42-flea-market-story.jpg`, table close-up) also show parts of the same people — they were left untouched because he ordered only the one photo removed.
- **Next Action:** Chris reviews the staging preview About page; on his tap, the same change merges to main (delete the image on main + the same one-line about.html removal), then live-verify (image URL 404 + about.html md5).

---

## Dec 21, 2026 (evening) — The Lounge: music sales OFF, Featured Stream IN, podcasts current, shop fixes, community front-door gating (Slabb subagent, STAGING ONLY)

- **Agent Role:** staged-batch executor (subagent). **Branch:** `staging` (built on staging head `ba1ae37`; the unmerged PayPal-main batch on staging is untouched and rides along in these files exactly as it was). **Preview URL:** https://staging.rarecandyreserve.pages.dev
- **Chris's orders (Dec 21, 2026, 19:42–20:00 ET):** take ALL music sales/downloads off the site ("keep it at the stream"); the chosen stream for now is https://www.youtube.com/watch?v=HqdA0-FKmVs ; take down the upcoming-shows part; the LIVE VIDEO section becomes "Featured Stream" (gameplay/reviews/live streams; members who stream get featured too); the Music page is renamed "The Lounge" (display only — music.html URL unchanged); album PROMOTION off the Lounge too, not just sales; the page-level music sampler at the bottom comes off; the banner-size Spotify pre-save bar shrinks to a small button (pre-save STAYS — it's free); gradient buttons get white text with a black outline; the radio page's "Press play — a taste of the station" SAMPLE player + the on-air thing under it come off; podcasts brought up to date (he had a lot more than one episode); foldable gift boxes = $8.00 for a set of 5; Aztec Death Whistle photo — replace the flimsy chain with the real string rope or take the listing down; the Custom Mini card must not reuse the Beholder photo; shop cards print a stray "undefined" in price lines — fix it; most things on the site should be CENTERED (standing rule, saved to MEMORY.md); signed-in members with a saved page must NOT land on the community template picker/editor panel.
- **Files Touched (staging only; main untouched):**
  - `assets/js/site.js` — ALL 31 Music catalog entries now `draft:true` (hide-not-delete; only album-blooming-season $10.00 and album-self-titled $9.99 were live). Price-line bug fixed: the shop grid renderer interpolated `${p.ship}` unconditionally in 3 templates → literal "undefined" on every item without a ship field (e.g. Beholder "Total: $20.00 undefined (...)"); now guarded exactly like the catalog/detail renderers already were (`p.ship ? ... : ""`). Gift boxes: `cat-giftbox-gable` renamed "Foldable Gift Boxes — Set of 5, Any Color Choice, 3D Printed" (price was ALREADY $8.00 for the Pack of 5 option; the set-of-5 now reads in the title; prices/variations untouched so the server catalogue mirror still matches). `cat-custom-mini` photo: `mini-beholder-group.jpg` (same as the Beholder card) → `horror-miniature-chained-figure-1.jpg`, a real, previously unused photo of an actual custom miniature print. `cat-death-whistle` photo → `images/death-whistle-rope.jpg` (see Open Bugs — binary upload still needed). Cache-bust `site.js?v=lounge1` applied on all pages.
  - `music.html` → **The Lounge**: title/OG/Twitter = "The Lounge · Rare Candy Reserve"; hero rewritten (stream only); the ~195px-tall pre-save banner box replaced by ONE small `.btn` (measured after: 371×43 desktop / 341×40 mobile, centered exactly) with the white-text/black-outline treatment (page-local `.cta-outline`); the entire `#buy-albums` sales section (2 album cards + 20 single cards + platform dropdowns) removed → dated comment; the full-album 21-track sampler (`.vnr-album-list`) removed → dated comment (MP3s stay on disk); "LIVE VIDEO — CONCERTS, SHOWS & INTERVIEWS" reworked to **Featured Stream** with Chris's copy; the stage now carries the chosen stream (static youtube-nocookie embed + `live-video.json`, below); "Upcoming shows" + the Bandsintown widget + its venue-scrub script + the schedule note REMOVED from the aside (aside kept as "📅 Stream schedule"); gradient buttons on the page (share-row, chat send, pre-save, AllMyLinks incl. its logo/sub spans, Shop button) got white text + black outline.
  - `live-video.json` — now `{"mode":"live","schedule":[],"src":"https://www.youtube.com/watch?v=HqdA0-FKmVs","title":"Featured Stream","type":"youtube"}` so the page's own player renders the chosen video as the Featured Stream.
  - `radio.html` — the whole "Press play — a taste of the station" SAMPLE player section removed (incl. the `● SAMPLE` badge, class `vnr-onair`, inside it), plus its hero button/lede references and the two "sample player below still plays" lines; the `vnr-radio.js` script tag dropped from this page only (it drove only the sampler; the file itself is untouched). The live-stream section above it (`.live-viz`, OFF AIR badge, `#liveAudio`) is WIRED into the site-wide radio settings/plumbing and was NOT removed — see Open Bugs. Podcast block: the single STALE Episode 1 card (old cut, 12:41) replaced with all four current "What's the Alternative?" episodes, newest first.
  - `podcast.html` — stale "⏳ Coming up" countdown section + its auto-roll script + countdown CSS removed; Episodes grid rebuilt NEWEST FIRST with the five missing website-updates episodes added from the show feed's own records (v3.9 Nov 23 · 8:02, v4.0 Nov 30 · 8:21, v4.2 Dec 7 · 10:49, v4.3 Dec 14 · 8:10, v4.4 Dec 21 · 8:18 — muse.ai episode URLs taken from the podcast database, not invented). Full grid now: v4.4, WTA Ep4, v4.3, v4.2, WTA Ep3, WTA Ep2, v4.1, v4.0, v3.9, v3.7, WTA Ep1, Future-episodes card last.
  - `shop.html` — the "🎵 A Steady Heart Music" category chip removed (it would filter to an empty grid); page-local rule giving `.btn` white text + black outline. PayPal checkout content byte-identical to the staged PayPal batch (verified live in the suite: notice visible with an item in the cart, PayPal box first, Square box display:none/0-height).
  - `assets/js/heart-rise-editor.js` + `community.html` (cache-bust `?v=frontdoor1`) — FRONT-DOOR GATING: a signed-in member whose saved page exists (page_blocks, puck content, or a saved template preset) now gets ONE collapsed bar — "🎨 Edit my page — templates, background & blocks" — above the community instead of the full template picker/editor panel; tapping it opens the exact same panel (all functionality preserved). Brand-new members and signed-out visitors still get the full picker. The first mount now waits for the saved-page load to settle, so the picker never flashes at members with pages. Leaving the drag canvas returns a saved-page member to the collapsed bar.
  - 32 HTML pages — nav label "Music" → "Lounge" (incl. custom-prints.html's footer link) + the `site.js?v=lounge1` cache-bust.
- **Contract Changes:** none. No API/D1/env/payment changes. `functions/api/_catalogue.js` still carries the music entries + the gift box's old name server-side (prices identical; checkout-side code — separate call, listed for Chris). `functions/api/album-download.js` untouched.
- **Bot Test Results:** local Playwright suite `hidden_files/lounge-dec21/lounge.check.mjs` against local no-store servers serving the exact pushed files — **75/75 PASS** (Lounge ×2 viewports: title/H1, zero sales/promo strings, embed present, pre-save before 1404×195 → after 371×43 desktop / 341×40 mobile and exactly centered, stream block centered, no overflow; Shop ×2: zero "undefined" anywhere, Beholder line clean, gift boxes read Set of 5 / $8.00, custom-mini + whistle photos swapped, no music chip/cards, PayPal notice + box intact, Square hidden; Radio: sampler + stale episode gone, live section + bottom bar intact, 4 WTA episodes; Podcast: countdown gone, 11 episode cards newest-first; Community: mock signed-in-with-page → collapsed bar + community first + Edit opens builder, guest + new-member → picker offered). Inline `<script>` blocks of all edited pages parse-checked with `node --check`; site.js + heart-rise-editor.js `node --check` PASS. Site-hosted episode MP3s verified live on the staging deployment (HTTP 200 audio/mpeg); muse.ai episode URLs verified from the podcast database records (the feed itself is unreachable from this VM). Screenshots (metadata stripped, read-back NONE): `hidden_files/lounge-dec21/shots/` (lounge desktop/mobile/stream, shop grid + checkout desktop/mobile, podcast desktop). Remote preview rendering: **REMOTE_UNVERIFIED** (VM proxy limit — the YouTube embed also cannot load inside headless Chromium here; its iframe src is asserted in the DOM).
- **Open Bugs / left for Chris's call:**
  1. ⚠️ `images/death-whistle-rope.jpg` (the edited photo: ball chain replaced by a natural twisted rope cord via a masked edit of ONLY the cord region, composited onto the original photo so the whistle/hand/background are the original pixels; metadata stripped, read-back NONE; file at `hidden_files/lounge-dec21/death-whistle-rope.jpg`) — the listing now points at it, but the binary still needs the GitHub-web upload route to reach staging (push_files is text-only). Upload it BEFORE merging this batch to main, or the whistle card 404s its photo on the preview until then.
  2. The radio page's live-stream section (`.live-viz` with the OFF AIR badge) sits ABOVE where the sampler was and is wired into the site-wide radio settings (`applyRadioLiveMode`, `/api/radio-settings` polling) — it was left in place deliberately; if Chris meant that block too, removing it needs a radio-plumbing decision, not a display edit.
  3. index.html still carries its own album pre-save banner section (promo on the home page, outside the Lounge) — left untouched, listed for his call (and it's banner-sized there too).
  4. The site-wide header "Make a profile!" gradient button (site.js-injected, every page) still has dark text on the gradient — same readability issue, outside this batch's pages; listed for his call.
  5. community.js off-air fallback string still says "listen to the album on the Music page" (not a sales surface; left). The "Listen everywhere" platform-links row + hero AllMyLinks button on the Lounge were KEPT (standalone listen links, no sales context).
- **Next Action:** Chris reviews the staging preview (after the whistle photo binary lands); on his tap, the same verified files merge to main (live md5 verify after). Nothing in this batch touches main.

---

## Dec 21, 2026 (late evening) — FOLLOW-UP: category-banner screenshot diagnosis (cause A) + automatic ON/OFF AIR indicator + radio-truth fixes (Slabb subagent, STAGING ONLY)

- **Agent Role:** staged-batch follow-up executor (subagent). **Branch:** `staging` (on top of Lounge commit `57b0af3`; PayPal-main batch untouched). **Preview URL:** https://staging.rarecandyreserve.pages.dev
- **Chris's reports/orders (Dec 21, 2026, 20:22–20:31 ET):** (1) the category pictures under "Featured from the shop floor" show blank in the Lounge screenshots; (2) an "ON AIR" is still visible; the static ON AIR at the bottom should be cropped out and replaced by an indicator that flips AUTOMATICALLY with the real stream state — he must not have to click it, and visitors must not be able to click it to change anything; (3) root cause handed down from the site sweep (P1-6): `/api/radio-settings` has NO `live_mode` key and site.js defaulted missing → "live", and the stream probe counted ANY response headers (even the stream endpoint's HTTP 502) as live.
- **Diagnosis (1) — cause A, screenshot artifact, NOT a site breakage:** the grey box in the shop screenshots is the category banner (`.dwc-cat-banner`, inserted by `renderShopGrids()` in site.js before `#productGrid`, labelled e.g. "ALL"). Its image is `/api/images?key=cat-banners%2F<cat>.webp` (R2-backed Pages Function). The Lounge suite's local server was static-only (no Functions runtime), so that URL 404'd locally and the frame rendered grey. Verified TODAY with curl: **all 24 category banners return 200 image/webp with identical byte sizes on staging AND live** (all 53,702 B; cards 72,430 B; pokemon 98,950 B; music 90,886 B; prints 32,250 B; …), and the static entry photo `images/dec5-29-magic-johnson-pikachu-display.jpg` returns 200 image/jpeg 417,311 B on both (it exists on disk in the staging tree; it is hidden by design while a category banner shows). No Lounge-batch file caused it — categories (B), (C), (D) ruled out with the byte-identical 200s. Re-verified locally with the banners served from a curl-pulled cache of the real staging responses: banner loads (naturalWidth 1200) on desktop + mobile, Pokemon chip swap loads too. Screenshots: `hidden_files/lounge-dec21/shots2/shop-featured-banner-{desktop,mobile}-stripped.png`, `shop-pokemon-banner-desktop-stripped.png` (metadata stripped, read-back NONE).
- **Files Touched (staging only):**
  - `assets/js/site.js` — (a) `renderSwStatus()` now also drives every `[data-sw-air]` badge (text ON AIR/OFF AIR + `.on` class + aria-label) from the same single live computation. (b) `applyRadioLiveMode()`: missing/unknown `live_mode` now means OFF AIR — only an explicit `"live"` counts (was: missing defaulted to "live"). (c) `probeSwStream()` rewritten: hidden audio-element probe (same method radio.html's own badge uses) — only a genuinely playable stream (canplay / data arriving) counts as live; a 502, error, hang or timeout reads OFF AIR (was: no-cors fetch counting any headers, including the endpoint's current 502, as live). Comments updated to match. Cache-bust `site.js?v=onair1` on radio.html + podcast.html.
  - `assets/css/style.css` — new `.sw-air-wrap` / `.sw-air-badge` styles (pill; muted off state; red lit + blinking dot when `.on`, mirroring radio.html's `.live-badge`).
  - `radio.html` — the podcasts-section banner now uses the cropped city image `images/steady-wave-banner-city.jpg` (the static "ON AIR..." band baked into the bottom of `steady-wave-banner-bottom.jpg` is cropped out; old file left in place, hide-not-delete), plus the `[data-sw-air]` indicator directly under the figure.
  - `podcast.html` — hero banner swapped to the same cropped image (alt no longer says ON AIR), plus the `[data-sw-air]` indicator under the hero figure.
- **The indicator (Chris's design):** a `<span role="status" aria-live="polite">` — NOT a button; clicking it changes nothing (verified by click test in the suite). It shows ON AIR only when BOTH hold: `live_mode` is explicitly "live" in the owner-gated radio settings AND the stream probe finds the stream actually playable. site.js re-polls `/api/radio-settings` and re-probes every 60s, so it flips on its own when Chris starts/stops streaming. Manual override stays where it already lives — the owner-gated radio settings — never on the public pages. The station's house state only (Steady Wave); members' own live features are untouched. The radio page's pre-existing `#liveBadge` (already probe-driven) is unchanged and now agrees with the new badge.
- **Contract Changes:** none. No API/D1/R2/env changes; no new state store. Server-side remainder (reported, not done): the `live_mode` key itself is still unset in the radio-settings store — that is an operator action in the existing owner-gated radio settings (set it to "offline" now / "live" when broadcasting). With this client fix, the missing key no longer lies: everything now reads OFF AIR until it is explicitly set AND the stream is really up.
- **Bot Test Results:** local Playwright suite `hidden_files/lounge-dec21/followup.check.mjs` (test tree = staging base + Lounge build + this follow-up; `/api/images` answered from the real staging responses; radio settings + stream fully mocked, never production data) — **31/31 PASS**: shop banners load both viewports + Pokemon swap; radio + podcast badge in 7 state scenarios (live+playable → ON AIR; offline → OFF AIR; live+stream-down → OFF AIR; live+stream-502 → OFF AIR; NO live_mode key + healthy stream → OFF AIR on both pages); badge is a SPAN and clicking changes nothing in every scenario; cropped banner loads at 327×217 with zero references to the old image. Homepage tune-in line separately verified in both states (no key → "Currently off air" + `radio-offline` root class; explicit live + playable stream → "Live now"). Screenshots (metadata stripped, read-back NONE): `hidden_files/lounge-dec21/shots2/` (shop banners desktop/mobile/Pokemon, radio ON AIR + OFF AIR, podcast OFF AIR). Remote preview rendering: **REMOTE_UNVERIFIED** (VM proxy limit); preview content verified by byte-compare after deploy.
- **Open Bugs / flags:**
  1. ⚠️ `images/steady-wave-banner-city.jpg` (cropped banner, 327×217, metadata stripped + read-back NONE; file at `hidden_files/lounge-dec21/steady-wave-banner-city.jpg`) — binary; needs the same GitHub-web upload route as `death-whistle-rope.jpg` to reach staging. Until it lands, the two banner figures on the preview point at a not-yet-uploaded file. Upload BEFORE merging to main.
  2. The Lounge Featured Stream box still carries a static red "● LIVE" pill in music.html (added with the Lounge batch for the YouTube embed) — it is not wired to any state. Chris did not name it in this round; flagged, not changed.
  3. Real-time granularity: the badge re-checks on the existing 60-second settings poll/probe cycle (and at page load) — it does not flip the same second a stream starts for a visitor already sitting on the page; it is correct on load and within one poll cycle after a change.
- **Next Action:** Chris reviews on the staging preview (after the two binary uploads land); on his tap, merge to main with the rest of the staged batches as he directs. Nothing here touches main.

---

## Dec 21, 2026 (late evening) — FOLLOW-UP 2: static "● LIVE" pill REMOVED from the Lounge Featured Stream (Slabb subagent, STAGING ONLY)

- **Agent Role:** staged-batch follow-up executor (subagent). **Branch:** `staging` (on top of Lounge `57b0af3` + ON AIR follow-up `049f08d` + binary uploads `b179e1b` / `aaf2115`; PayPal-main batch untouched). **Preview URL:** https://staging.rarecandyreserve.pages.dev
- **Chris's ruling (Dec 21, 2026, 20:44 ET):** on the Featured Stream "● LIVE" pill (flag #2 in the entry above): "leave it if its wired right otherwise drop it." It is NOT wired right and cannot be: the pill was a static element from the Lounge batch — the stage script set it to "● LIVE" whenever live-video.json held any video at all, and a YouTube embed exposes no reliable live-status signal to the page (no YouTube API key in this project), so the page can never truthfully know the stream is live. Per the ruling, it comes OFF.
- **Files Touched (staging only, this commit):**
  - `music.html` — exactly 3 hunks (full diff vs the branch's previous music.html, md5 `3d1fdf2b…`): (1) the pill element `<span class="live-video-badge on" id="liveVideoBadge">…● LIVE…</span>` in the Featured Stream frame's top bar replaced by a dated HTML comment recording why it was removed (ON AIR truth rule); (2) the stage script's two dead lookups (`liveVideoBadge` / `liveVideoBadgeText`) removed; (3) the two badge-driving lines in `render()` removed — required, not optional: with the element gone they would have thrown on a null node mid-render and taken the embed down with them. NOTHING else changed: the YouTube embed (HqdA0-FKmVs, the holiday lo-fi stream — Chris's stream choice, untouched), `live-video.json`, the "Featured Stream" title + Chris's copy, the stream schedule aside, the share row, the preview tool and the chat all render exactly as before. The inert `.live-video-badge` CSS rules stay in the page's style block (hide-not-delete; no element uses them now). The automatic `sw-air-badge` (radio/podcast) and radio.html's `#liveBadge` are NOT touched — those ARE wired and truthful.
  - `HANDOFF.md` — this entry.
- **Same-pattern sweep:** the pill markup/class was searched across the whole staged tree — it existed ONLY in music.html as part of the Featured Stream. (create.html carries two "● LIVE NOW" prose lines about the on-page DAW/code tools being available — different copy, not the Featured Stream pill, not a stream-state claim about a broadcast; left alone and flagged here for Chris if he wants them looked at separately.)
- **Contract Changes:** none. No API/D1/R2/env changes.
- **Bot Test Results:** local Playwright suite `hidden_files/lounge-dec21/pillfix.check.mjs` (after-tree = staging test tree + edited music.html, before-tree = pristine branch music.html; repo `tests/serve.mjs` no-store stub servers on 127.0.0.1, mocks only, no production data) — **28/28 PASS**: both viewports (1440×900 + 390×844) — page title "The Lounge", stream embed present in `#liveVideoStage` with the HqdA0-FKmVs src after the stage script's live-video.json render, ZERO `#liveVideoBadge` / `.live-video-badge` elements, rendered page text contains no "● LIVE", stage title still "Featured Stream", Chris's copy + schedule aside + share row intact, zero horizontal overflow, zero JS page errors. **Negative control:** the same checks against the UNEDITED page find the badge present and showing "● LIVE" — the suite discriminates. Inline `<script>` blocks of the edited file extracted and parse-checked (2/2 OK). Screenshots (metadata stripped, read-back NONE): `hidden_files/lounge-dec21/shots3/lounge-featured-stream-{desktop,mobile}-stripped.png` — eyeballed: frame top bar shows title + Full screen only, no pill; schedule aside below; the grey iframe body in the shots is the known local-sandbox artifact (headless Chromium on this VM cannot load YouTube through the proxy; the iframe element + src are DOM-verified).
- **Open Bugs / flags:** none from this change. Remote preview rendering: **REMOTE_UNVERIFIED** (VM proxy limit); preview content verified by byte-compare after the push.
- **Next Action:** Chris reviews on the staging preview; on his tap, merge to main with the rest of the staged batches as he directs. Nothing here touches main.

---

## Dec 21, 2026 — create.html: false "● LIVE NOW" claims removed from the DAW / code-practice cards (Slabb subagent, STAGING ONLY)

- **Agent Role:** live-claim cleanup executor (subagent). **Branch:** staging. **Preview URL:** https://staging.rarecandyreserve.pages.dev
- **Chris's instruction:** Dec 21, 2026, 21:23 ET — "well fix it", on the flag from the Featured Stream pill fix: create.html had two "● LIVE NOW" prose lines about the on-page DAW / code tools. Same truth rule as the ON AIR rebuild and the pill removal: nothing on the site claims to be LIVE when it isn't a real live state. These tools are on-page utilities that load when opened — not a broadcast, nothing "live now."
- **Base verified:** the edited file was built from the STAGING BRANCH's own create.html (fetched via the GitHub connector at staging head `09aa3aa`; blob SHA `e2537605…`, md5 `e927f729…`), NOT from the local `hidden_files/staging-branch/` tree — that tree's create.html is a different, staler copy (style.css `?v=collection1`, nav label "Music", site.js `?v=paypalmain1`) and was not used. Working copy: `hidden_files/lounge-dec21/build4/create.html`.
- **Files Touched (1 content file + this log):** `create.html` — exactly 2 lines changed (full-file diff vs the branch copy = those 2 lines, nothing else):
  - **VN-StudioV2 card — before:** `● LIVE NOW</b> — the in-browser DAW is live on this page. Make beats, record vocals, export WAV, and save .rcr projects.`
    **after:** `● READY WHEN YOU ARE</b> — the in-browser DAW is right here on this page. Make beats, record vocals, export WAV, and save .rcr projects.`
  - **More free programs card — before:** `● LIVE NOW</b> — the code practice center is live below in Learn a Skill — write HTML, CSS, and JavaScript and see it run. More programs coming, with tutorials to learn them, and custom-made ways to learn that fit you.`
    **after:** `● READY WHEN YOU ARE</b> — the code practice center is right below in Learn a Skill — write HTML, CSS, and JavaScript and see it run. More programs coming, with tutorials to learn them, and custom-made ways to learn that fit you.`
  - The green `●` status dot and the sibling `○ COMING SOON` cards (Tutorials, Tutors) are untouched; only the false-live wording changed.
- **Rest-of-page sweep (reviewed, deliberately NOT changed — none are false-live claims about the site's own tools):** "It's live! 🎉" in the share-composer success box (it appears only after a member's own post actually publishes to the feed — a success confirmation, not a standing claim); "Ableton Live" / "FL studio" (product names); OBS "live streaming" + CodePen "see your design live" (accurate descriptions of third-party tools); Kerala Ayurveda "live online course" (a real scheduled third-party course); "a live site" in the site-builder section (publishing terminology); "watch it come alive" (figurative). No ON AIR / broadcast claims anywhere else in the file.
- **Contract Changes:** none. No JS, CSS, or API changes — two lines of copy only.
- **Bot Test Results:** local Playwright suite `hidden_files/lounge-dec21/livenowfix.check.mjs` (branch-faithful test-tree served by repo `tests/serve.mjs` on 127.0.0.1:8788, no-store, API stubs; the edited file was route-fulfilled as the `/create.html` document — mocks only, no production data) — **28/28 PASS**: both viewports (1440×900 + 390×844) — rendered text contains ZERO "LIVE NOW" and zero "● LIVE", "READY WHEN YOU ARE" appears exactly twice, both new sentences present verbatim, both card bodies intact, both COMING SOON sibling cards untouched, learn tabs (≥4) present, VN-StudioV2 open link present, zero horizontal overflow, zero JS page errors. **Negative control:** the pristine branch page under the same harness shows "● LIVE NOW" exactly twice and no "READY WHEN YOU ARE" — the suite discriminates. Screenshots (metadata stripped, read-back NONE): `hidden_files/lounge-dec21/shots4/create-livenow-cards-{desktop,mobile}-stripped.png` — eyeballed: both cards show the green "● READY WHEN YOU ARE" with the corrected sentences, layout unchanged.
- **Open Bugs / flags:** none from this change. Remote preview rendering: **REMOTE_UNVERIFIED** (VM proxy limit); preview content verified by byte-compare after the push.
- **Next Action:** Chris reviews on the staging preview; on his tap, merge to main with the rest of the staged batches as he directs. Nothing here touches main.
