/* Vicinova simple editor (Dec 13 2026, staged local — NOT live until Chris taps push)
   Wix-model front door: starter presets by default, 20-background dropdown,
   fancy centered Drag & Drop button above Edit Profile, simple canvas with
   insert/drag/resize/fonts/links/buttons/pics/GIFs/cart/Content catalogue.
   Persistence (hre2): loads GET /api/profile and saves through the existing
   Puck save path — POST /api/profile {device_id, username, profile_theme}
   with the FULL merged theme (page_blocks for the live renderer + puck
   content carrying exact hre_* props for round-trip), layout_css carrying
   the exact background gradient (marker block, member CSS preserved), and
   age_restricted / hre_preset / hre_bg flags. Signed out = localStorage
   draft only, labelled as such. Inbox: threads + thread view over
   /api/direct-messages, pay-to-unlock media (Square SANDBOX hook only —
   server refuses production/fake unlocks), block/silence/report. */
(function () {
  "use strict";
  /* [name, gradient, theme hex fallback, bg_preset id or ""] */
  var BGS = [
    ["Midnight Neon", "linear-gradient(160deg,#0a0e1a,#1a0533)", "#0a0e1a", "midnight-neon"],
    ["Candy Sunset", "linear-gradient(160deg,#ff2d95,#ff9a00)", "#ff2d95", "sunset-drive"],
    ["Ocean Wave", "linear-gradient(160deg,#003399,#00e5ff)", "#003399", ""],
    ["Forest", "linear-gradient(160deg,#0a2a12,#2e7d32)", "#0a2a12", ""],
    ["Bubblegum", "linear-gradient(160deg,#ffd7ef,#ff2d95)", "#ffd7ef", "cotton-candy"],
    ["Gold Stage", "linear-gradient(160deg,#161210,#c9962e)", "#161210", ""],
    ["Arcade Grid", "repeating-linear-gradient(0deg,#070714 0 24px,#1a1a3a 24px 25px),repeating-linear-gradient(90deg,#070714 0 24px,#1a1a3a 24px 25px)", "#070714", ""],
    ["Retro Cream", "linear-gradient(160deg,#fff6e5,#ffe0b2)", "#fff6e5", ""],
    ["Vampire Dark", "linear-gradient(160deg,#0d0d0d,#4a0000)", "#0d0d0d", "blackout"],
    ["Galaxy", "radial-gradient(circle at 30% 20%,#7c4dff,#0a0e1a 70%)", "#1a0533", "vaporwave"],
    ["Cotton Candy", "linear-gradient(160deg,#aee9ff,#ffc7ec)", "#ffc7ec", "cotton-candy"],
    ["Matrix", "linear-gradient(160deg,#000000,#003b00)", "#000000", "blackout"],
    ["Sunset Drive", "linear-gradient(180deg,#2b1055,#ff6a00)", "#2b1055", "sunset-drive"],
    ["Mint Fresh", "linear-gradient(160deg,#e0fff4,#7fe7c4)", "#e0fff4", ""],
    ["Royal Purple", "linear-gradient(160deg,#2a0050,#7c4dff)", "#2a0050", "vaporwave"],
    ["Paper White", "linear-gradient(160deg,#ffffff,#e9ebee)", "#ffffff", ""],
    ["Charcoal", "linear-gradient(160deg,#222222,#000000)", "#222222", "blackout"],
    ["Peach Soda", "linear-gradient(160deg,#ffe5d4,#ffb59e)", "#ffe5d4", ""],
    ["Ice Blue", "linear-gradient(160deg,#dff6ff,#8fd8ff)", "#dff6ff", ""],
    ["Rainbow Silk", "linear-gradient(90deg,#ff2d95,#ff9a00,#ffee00,#33ff66,#00e5ff,#7c4dff)", "#ff2d95", "rgb-gradient"]
  ];
  /* Preset names per Chris (Dec 19): neutral kinds anyone can pick —
     no trade-specific starters (no card shop / nursery). Same order,
     same background index, same layout slots as before; only the name,
     blurb and template wording changed. YourSpace carries a small
     "social media" sub-line under its name. */
  var PRESETS = [
    ["🏪 Merchant/Store", "Sell anything — your shop front", 0], ["🎵 Musician Page", "Songs, shows, merch", 1],
    ["🎨 Content Creator", "Art, files, commissions", 9], ["🎮 Streamer", "Stream, chat, followers", 5],
    ["📝 Blogger", "Posts, stories, updates", 3], ["👥 YourSpace", "", 16],
    ["✨ Blank Canvas", "Start from scratch", 16]
  ];
  var FONTS = { "": "inherit", serif: "Georgia,serif", typewriter: "'Courier New',monospace", comic: "'Comic Sans MS',cursive", rounded: "'Arial Rounded MT Bold',Arial,sans-serif", playfair: "'Playfair Display',Georgia,serif", vibes: "'Great Vibes',cursive", cinzel: "Cinzel,Georgia,serif", orbitron: "Orbitron,monospace", bangers: "Bangers,Impact,sans-serif", dancing: "'Dancing Script',cursive", pacifico: "Pacifico,cursive", lobster: "Lobster,cursive" };
  /* Dec 14 MAX: per-block style FX. Renderer already supported color/bg/
     size/align/bold + minicard/divider; simple editor never exposed them,
     so profiles looked default/bland. fx tokens are allow-listed classes. */
  var FX = { "": "Plain", glow: "✨ Pink glow", neon: "💠 Neon", rainbow: "🌈 Rainbow", glass: "🪟 Glass card", candy: "🍬 Candy pill", gold: "👑 Gold frame", float: "🎈 Float", spin: "🌀 Slow spin", pulse: "💓 Pulse", sticker: "🏷️ Sticker tilt" };
  function fxClass(b){ return FX[b.fx] && b.fx ? " hre-fx-" + b.fx : ""; }
  var SITE = "https://rarecandyreserve.org";
  var state = { bg: 0, preset: null, blocks: [], ageGate: false, cart: [], extCatalogue: "" };
  var server = { profile: null, theme: null, layoutCss: "", loaded: false, bgDirty: false, saveTimer: null };
  var frontOpened = false; /* legacy (Dec 21 collapsed bar) — the Dec 22 dashboard cleanup replaced the bar with a plain link door; kept so the canvas close path below still resets cleanly */
  try { var saved = JSON.parse(localStorage.getItem("hre-layout") || "null"); if (saved) state = Object.assign(state, saved); } catch (e) {}
  if (typeof state.bg === "string") { /* hre1 stored the gradient */ var bi = BGS.findIndex(function (b) { return b[1] === state.bg; }); state.bg = bi >= 0 ? bi : 0; }

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function deviceId() { try { return localStorage.getItem("dwc-device-id") || ""; } catch (e) { return ""; } }
  function saveLocal() { try { localStorage.setItem("hre-layout", JSON.stringify(state)); } catch (e) {} }
  function status(msg) { var el = document.getElementById("hre-status"); if (el) el.textContent = msg; var el2 = document.getElementById("hre-canvas-status"); if (el2) el2.textContent = msg; }
  function api(path, body) {
    return fetch("/api" + path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {})
      .then(function (r) { return r.json().catch(function () { return null; }); })
      .catch(function () { return null; });
  }
  function absUrl(u) {
    u = String(u || "").trim();
    if (/^https:\/\//i.test(u)) return u;
    if (u.charAt(0) === "/") return SITE + u;
    if (/^images\//.test(u)) return SITE + "/" + u;
    return "";
  }
  function safeHref(u) {
    u = String(u || "").trim();
    if (/^https:\/\//i.test(u) || u.indexOf("#/") === 0 || u.charAt(0) === "/") return u;
    return SITE + "/community.html";
  }
  var uid = 0;
  function newId() { return "hre" + (++uid) + Date.now().toString(36).slice(-4); }
  /* F1 guard (Dec 19, settings-clash audit): blocks this canvas cannot
     represent must survive a round-trip untouched. blocksFromTheme
     stashes every foreign page_block and every puck item without
     hre_type here at load; mergedTheme re-appends them AFTER the
     canvas blocks on save, so nothing a member built in the Design /
     Puck editor can be silently deleted by opening this editor.
     Foreign blocks the member cannot see here are never dropped —
     worst case they sit below the canvas blocks on the live page.
     F1b (Dec 19, round-trip test): a MIXED page — HRE puck items AND
     older page_blocks side by side — must keep BOTH families. When the
     puck branch is taken, the page_blocks are stashed whole in
     foreignBlocks too (the canvas never edits page_blocks directly —
     it rebuilds them from its own puck items — so the stash can never
     double up), and toPageBlocks re-appends them after the canvas
     blocks, exactly like the blocks-branch case. */
  var foreignBlocks = [];
  var foreignPuck = [];

  /* ---------- server load / save (existing Puck save path) ---------- */
  function blocksFromTheme(theme) {
    foreignBlocks = []; foreignPuck = [];
    if (!theme) return null;
    var puck = theme.puck && Array.isArray(theme.puck.content) ? theme.puck.content : [];
    var hre = puck.filter(function (it) { return it && it.props && it.props.hre_type; });
    foreignPuck = puck.filter(function (it) { return !(it && it.props && it.props.hre_type); });
    if (hre.length) {
      /* F1b: mixed page — the older page_blocks ride along whole. */
      foreignBlocks = (Array.isArray(theme.page_blocks) ? theme.page_blocks : []).slice();
      return hre.map(function (it) {
      var p = it.props;
      return { id: it.id || newId(), type: p.hre_type, text: p.hre_text || "", href: p.hre_href || "#",
        x: Number(p.hre_x) || 5, y: Number(p.hre_y) || 30, w: Number(p.hre_w) || 35, font: p.hre_font || "", price: p.hre_price || "", fx: FX[p.hre_fx] ? p.hre_fx : "", color: /^#[0-9a-fA-F]{6}$/.test(p.hre_color||"") ? p.hre_color : "", size: Number(p.hre_size) || 0, align: ["left","center","right"].indexOf(p.hre_align)>=0 ? p.hre_align : "left" };
      });
    }
    var pbs = Array.isArray(theme.page_blocks) ? theme.page_blocks : [];
    if (!pbs.length) return null;
    var rev = { text: "text", image: "pic", gif: "gif", link: "link", button: "button", catalogue: "catalogue" };
    foreignBlocks = pbs.filter(function (b) { return !rev[b.type]; });
    return pbs.filter(function (b) { return rev[b.type]; }).map(function (b) {
      return { id: b.id || newId(), type: rev[b.type], text: b.type === "image" || b.type === "gif" ? (b.src || "") : (b.label || b.text || ""),
        href: b.url || "#", x: b.x || 5, y: Math.round((b.y || 5) * 6), w: b.w || 35, font: b.font || "", price: "" };
    });
  }
  function loadServer() {
    var did = deviceId();
    if (!did) { status("Signed out — edits save as a local draft on this device only. Sign in to save to your page."); return Promise.resolve(false); }
    return api("/profile?device_id=" + encodeURIComponent(did)).then(function (data) {
      if (!data || !data.profile) { status("Couldn't load your saved page — showing local draft."); return false; }
      server.profile = data.profile;
      server.theme = (data.profile.profile_theme && typeof data.profile.profile_theme === "object") ? data.profile.profile_theme : {};
      server.layoutCss = data.profile.layout_css || "";
      server.loaded = true;
      if (typeof data.profile.age_restricted === "boolean") state.ageGate = data.profile.age_restricted;
      if (Number.isInteger(data.profile.hre_preset)) state.preset = data.profile.hre_preset;
      var bgIdx = BGS.findIndex(function (b) { return b[0] === data.profile.hre_bg; });
      if (bgIdx >= 0) state.bg = bgIdx;
      var blocks = blocksFromTheme(server.theme);
      if (blocks) state.blocks = blocks;
      saveLocal(); mountRefresh();
      // (2026-12-18, profile fix) honest cross-editor warning: this
      // page was last built in the Design editor (flow layout).
      // Saving here switches it to this drag canvas and replaces the
      // Design editor's blocks — say so BEFORE it happens, not after.
      if (server.theme.page_layout === "flow" && server.theme.puck && Array.isArray(server.theme.puck.content) && server.theme.puck.content.length) {
        status("⚠️ This page was last built in the Design editor. Saving here switches it to the drag canvas and replaces those blocks — your words and pictures above are what will be on the page.");
      } else if (foreignBlocks.length || foreignPuck.length) {
        status("Loaded your saved page ✓ (@ " + (data.profile.username || "member") + ") — " + (foreignBlocks.length + foreignPuck.length) + " block(s) from the other editor ride along untouched; this canvas can't move them, and saving here never deletes them.");
      } else {
        status("Loaded your saved page ✓ (@ " + (data.profile.username || "member") + ")");
      }
      return true;
    });
  }
  function toPageBlocks() {
    var own = state.blocks.slice(0, 40).map(function (b) {
      var base = { id: String(b.id || newId()).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 12) || newId(),
        x: Math.max(0, Math.min(95, Math.round(b.x))), y: Math.max(0, Math.min(95, Math.round(b.y / 6))),
        w: Math.max(10, Math.min(100, Math.round(b.w))), h: 0, font: FONTS[b.font] ? b.font : "", opacity: 100, align: ["left","center","right"].indexOf(b.align)>=0 ? b.align : "left", color: /^#[0-9a-fA-F]{6}$/.test(b.color||"") ? b.color : "", size: b.size ? Math.max(8,Math.min(96,Math.round(b.size))) : "",
        fx: FX[b.fx] ? b.fx : "" };
      if (b.type === "heading") return Object.assign(base, { type: "text", text: b.text, label: "", url: "", src: "", size: base.size || 32, bold: true });
      if (b.type === "sticker") return Object.assign(base, { type: "text", text: b.text, label: "", url: "", src: "", size: base.size || 20, bold: true });
      if (b.type === "music") return Object.assign(base, { type: "minicard", text: b.text, label: "", url: "", src: "" });
      if (b.type === "divider") return Object.assign(base, { type: "divider", text: "", label: "", url: "", src: "" });
      if (b.type === "text") return Object.assign(base, { type: "text", text: b.text, label: "", url: "", src: "", size: 16, bold: false });
      if (b.type === "pic" || b.type === "gif") return Object.assign(base, { type: b.type === "pic" ? "image" : "gif", text: "", label: "", url: "", src: absUrl(b.text) });
      if (b.type === "link" || b.type === "button") return Object.assign(base, { type: b.type, text: "", label: b.text.slice(0, 40), url: absUrl(safeHref(b.href)) || SITE + "/community.html", src: "" });
      if (b.type === "cart") return Object.assign(base, { type: "catalogue", text: b.text, label: "", url: "", src: "" });
      if (b.type === "subscribe") return Object.assign(base, { type: "button", text: "", label: ("⭐ Subscribe " + b.text + "/mo").slice(0, 40), url: SITE + "/community.html", src: "" });
      return Object.assign(base, { type: "catalogue", text: b.text || "My catalogue", label: "", url: "", src: "" });
    }).filter(function (b) {
      if ((b.type === "image" || b.type === "gif") && !b.src) return false;
      if ((b.type === "link" || b.type === "button") && (!b.label || !b.url)) return false;
      if (b.type === "text" && !String(b.text || "").trim()) return false;
      if (b.type === "divider" || b.type === "minicard") return true;
      return true;
    });
    /* F1 guard: foreign blocks ride along untouched, after the canvas
       blocks, never dropped. */
    return own.concat(foreignBlocks);
  }
  function toPuck() {
    var map = { text: "Text", heading: "Text", sticker: "Text", music: "MiniPlayerCard", divider: "Divider", pic: "Image", gif: "Gif", link: "LinkButton", button: "LinkButton", cart: "Catalogue", subscribe: "LinkButton", catalogue: "Catalogue" };
    var ownContent = state.blocks.slice(0, 40).map(function (b) {
      return { type: map[b.type] || "Text", id: String(b.id || newId()).slice(0, 24),
        props: { hre_type: b.type, hre_text: String(b.text || "").slice(0, 500), hre_href: String(b.href || "#").slice(0, 500),
          hre_x: Math.round(b.x), hre_y: Math.round(b.y), hre_w: Math.round(b.w), hre_font: b.font || "", hre_price: String(b.price || ""), hre_fx: FX[b.fx] ? b.fx : "", hre_color: b.color || "", hre_size: Number(b.size) || 0, hre_align: b.align || "left",
          text: String(b.text || "").slice(0, 500), label: String(b.text || "").slice(0, 40),
          src: absUrl(b.text), url: absUrl(safeHref(b.href)) || SITE + "/community.html" } };
    });
    /* F1 guard: puck items without hre_type (built in the Design/Puck
       editor) ride along untouched too. */
    return { content: ownContent.concat(foreignPuck), root: { props: {} } };
  }
  function mergedTheme() {
    var theme = Object.assign({}, server.theme || {});
    theme.page_blocks = toPageBlocks();
    theme.puck = toPuck();
    theme.puck_draft = null;
    theme.page_layout = ""; /* absolute canvas — drag positions are the point */
    if (server.bgDirty) {
      theme.bg_color = BGS[state.bg][2];
      theme.bg_preset = BGS[state.bg][3];
      theme.bg_image_url = ""; theme.bg_gif_url = "";
    }
    return theme;
  }
  function layoutCssWithBg() {
    var css = String(server.layoutCss || "").replace(/\/\*hre-bg\*\/[\s\S]*?\/\*\/hre-bg\*\//g, "").trim();
    var rule = "/*hre-bg*/.dwc-myprofile{background:" + BGS[state.bg][1] + ";}/*/hre-bg*/";
    var out = css ? css + "\n" + rule : rule;
    return out.length <= 8000 ? out : null; /* never truncate member CSS */
  }
  function saveServer(reason) {
    saveLocal();
    var did = deviceId();
    if (!did || !server.profile) { status("Local draft saved on this device (sign in to save to your page)."); return Promise.resolve(false); }
    status("Saving…");
    var body = { device_id: did, username: server.profile.username,
      profile_theme: JSON.stringify(mergedTheme()),
      age_restricted: !!state.ageGate, hre_preset: state.preset, hre_bg: BGS[state.bg][0] };
    var css = layoutCssWithBg();
    if (css != null && server.bgDirty) body.layout_css = css;
    return api("/profile", body).then(function (data) {
      if (data && data.ok) {
        if (data.profile) { server.profile = data.profile; server.theme = data.profile.profile_theme || server.theme; server.layoutCss = data.profile.layout_css || server.layoutCss; }
        server.bgDirty = false;
        status("Saved to your page ✓" + (reason ? " (" + reason + ")" : "") + (css == null && body.layout_css === undefined ? " Background gradient kept in editor only — your custom CSS is full." : ""));
        return true;
      }
      status("Save failed: " + ((data && data.error) || "check your connection") + " — local draft kept.");
      return false;
    });
  }
  function saveSoon(reason) {
    saveLocal();
    clearTimeout(server.saveTimer);
    server.saveTimer = setTimeout(function () { saveServer(reason); }, 700);
  }

  /* ---------- front door ---------- */
  function mount() {
    var app = document.getElementById("dwc-app");
    if (!app || document.getElementById("hre-front")) return;
    var sec = document.createElement("section");
    sec.className = "hre"; sec.id = "hre-front";
    sec.innerHTML =
      "<h2>🎨 Make your page — start with a template</h2>" +
      '<p class="hre-sub">Wix order: 1 Templates → 2 Background → 3 Add your stuff → 4 Style it. Everything saves to your profile.</p>' +
      '<p class="hre-note">1 · Templates — tap one, that exact page (miniature above) becomes yours:</p>' +
      '<div class="hre-presets">' + PRESETS.map(function (p, i) {
        return '<button type="button" class="hre-preset' + (state.preset === i ? " sel" : "") + '" data-preset="' + i + '">' + templateMini(i) + '<b>' + p[0] + "</b>" + (p[0].indexOf("YourSpace") >= 0 ? '<span class="hre-preset-sub">social media</span>' : "<span>" + p[1] + "</span>") + "</button>";
      }).join("") + "</div>" +
      '<div class="hre-row"><label>🖼️ Background <select id="hre-bg">' +
      BGS.map(function (b, i) { return '<option value="' + i + '"' + (state.bg === i ? " selected" : "") + ">" + b[0] + "</option>"; }).join("") +
      '</select></label><span class="hre-bg-swatch" id="hre-bg-swatch" style="background:' + BGS[state.bg][1] + '"></span></div>' +
      '<button type="button" class="hre-dd" id="hre-open">✋ Drag &amp; Drop Editor</button>' +
      '<div class="hre-row">' +
      '<button type="button" class="hre-btn" id="hre-edit">✏️ Edit Profile</button>' +
      '<button type="button" class="hre-btn" id="hre-inbox-btn">📨 Inbox</button>' +
      '<button type="button" class="hre-btn" id="hre-content-btn">🛍️ Content / Catalogue</button>' +
      '<button type="button" class="hre-btn" id="hre-publish">📤 Publish layout</button>' +
      '<label class="hre-btn"><input type="checkbox" id="hre-age" ' + (state.ageGate ? "checked" : "") + "> 🔞 Age-restrict my page (18+ verified only)</label>" +
      "</div>" +
      '<p class="hre-note" id="hre-status">Loading your saved page…</p>' +
      '<p class="hre-note">Unverified / under-18 visitors see age-restricted pages censored (server-enforced). Selling, subscribe &amp; auto-sale buttons are ready — payments turn on with Square production; inbox unlocks are Square sandbox test only, no real money.</p>' +
      '<div id="hre-inbox"></div>';
    app.parentNode.insertBefore(sec, app);
    sec.querySelectorAll("[data-preset]").forEach(function (b) {
      b.addEventListener("click", function () {
        applyTemplate(Number(b.getAttribute("data-preset")), false);
        mountRefresh();
      });
    });
    document.getElementById("hre-bg").addEventListener("change", function (e) {
      state.bg = Number(e.target.value); server.bgDirty = true;
      document.getElementById("hre-bg-swatch").style.background = BGS[state.bg][1];
      saveSoon("background applied");
    });
    document.getElementById("hre-open").addEventListener("click", function () { location.href = "vicinova-editor.html"; });
    document.getElementById("hre-edit").addEventListener("click", function () {
      if (window.DWC && DWC.editProfile) DWC.editProfile(); else location.hash = "#/street";
    });
    document.getElementById("hre-content-btn").addEventListener("click", function () { location.href = "vicinova-editor.html#catalogue"; });
    document.getElementById("hre-inbox-btn").addEventListener("click", renderInbox);
    document.getElementById("hre-publish").addEventListener("click", publishLayout);
    document.getElementById("hre-age").addEventListener("change", function (e) { state.ageGate = e.target.checked; saveSoon(state.ageGate ? "age-restricted" : "age restriction off"); });
  }
  /* (2026-12-21, Chris) A signed-in member who already has a saved page
     lands on the community, NOT the first-timer template picker. For
     them the front door collapses to a single Edit button; the full
     picker still opens when they tap it, and still greets brand-new
     members and signed-out visitors exactly as before. Placement and
     gating only — no editor behaviour changes.
     (2026-12-22, Chris) SUPERSEDED by the dashboard cleanup below: the
     presets now come off the dashboard for EVERYONE — see mountDoor. */
  function hasSavedPage() {
    if (!server.loaded || !server.profile) return false;
    var t = server.theme || {};
    if (Array.isArray(t.page_blocks) && t.page_blocks.length) return true;
    if (t.puck && Array.isArray(t.puck.content) && t.puck.content.length) return true;
    if (Number.isInteger(server.profile.hre_preset)) return true;
    return false;
  }
  /* (2026-12-22, Chris) DASHBOARD CLEANUP — the dashboard goes back to
     clean and simple, easy to find everything. The editing feature
     presets (the "Make your page" template picker, the background
     dropdown, the editor button row) NO LONGER live on the community
     dashboard — for anyone: guests, brand-new members, and members
     with a saved page all meet the community first. Editing is NOT
     deleted: the full builder keeps its own home on
     vicinova-editor.html (same canvas, templates inside), the Layout
     Library keeps its own route (#/layouts), and the SPA's Edit
     Profile view is untouched. All that remains on the dashboard is
     ONE slim door for signed-in members — a plain navigation link to
     the editor, not the editing features themselves. The full mount()
     picker above stays in this file (hide-not-delete) but is no
     longer mounted on the dashboard; mountRefresh/frontSync now only
     ever mount this door.
     (2026-12-22, Chris: "there is still a giant 'edit my page'
     banner") SIZE FIX: the door was slim in the DOM but NOT on
     screen — it was built from .hre (the gradient banner panel) and
     .hre-dd (the giant rainbow CTA button), so it rendered 168px
     tall on desktop / 190px on phones. It now uses its own compact
     classes (.hre-door / .hre-door-link / .hre-door-note in
     heart-rise-editor.css): a plain text link + one small note line,
     no panel, no gradient, no hero padding. Same mount conditions,
     same target (vicinova-editor.html), same note wording. */
  function mountDoor() {
    var app = document.getElementById("dwc-app");
    if (!app || document.getElementById("hre-front-mini")) return;
    var sec = document.createElement("section");
    sec.className = "hre-door"; sec.id = "hre-front-mini";
    sec.innerHTML =
      '<a class="hre-door-link" id="hre-edit-door" href="vicinova-editor.html">🎨 Edit my page</a>' +
      '<p class="hre-door-note">' + (hasSavedPage()
        ? "Your page, your look — the builder (templates, background &amp; blocks) lives on its own page now. The community is below."
        : "New here? When you&rsquo;re ready to build your page — templates, background &amp; blocks — the builder lives on its own page. The community is below.") + "</p>";
    app.parentNode.insertBefore(sec, app);
  }
  function frontSync() {
    if (typeof hreFrontWanted === "function" && !hreFrontWanted()) return;
    /* Signed-in members only: one slim Edit-my-page door. Guests and
       anyone whose profile did not load meet the community itself —
       no picker, no preset cards, no editor panels on the dashboard. */
    if (server.profile) mountDoor();
  }
  function mountRefresh() { var old = document.getElementById("hre-front"); if (old) old.remove(); var mini = document.getElementById("hre-front-mini"); if (mini) mini.remove(); frontSync(); }
  /* Templates: each preset is a real distinct page (bg + 4 styled blocks).
     The miniature previews render THESE blocks on THE bg, scaled down —
     what you see in the mini is what tapping it puts on your page. */
  function presetBlocks(i) {
    var T = [
      [ { type: "heading", text: "My Store", y: 24, w: 85, font: "playfair", fx: "glow", color: "#ffd7ef", size: 34, align: "center" },
        { type: "sticker", text: "⭐ Featured picks", y: 120, w: 62, font: "", fx: "sticker", align: "center" },
        { type: "cart", text: "Featured item — $25", y: 215, w: 78, font: "", fx: "glass", align: "center" },
        { type: "catalogue", text: "My catalogue", y: 345, w: 82, font: "", fx: "candy", align: "center" } ],
      [ { type: "heading", text: "My Music", y: 24, w: 85, font: "pacifico", fx: "rainbow", size: 36, align: "center" },
        { type: "music", text: "Latest song — press play", y: 125, w: 84, font: "", fx: "float", align: "center" },
        { type: "subscribe", text: "$5", y: 300, w: 70, font: "", fx: "candy", align: "center" },
        { type: "button", text: "🎧 Listen everywhere", y: 395, w: 72, font: "", fx: "neon", align: "center" } ],
      [ { type: "heading", text: "My Creations", y: 24, w: 85, font: "orbitron", fx: "neon", color: "#dffbff", size: 30, align: "center" },
        { type: "sticker", text: "🎨 Commissions open", y: 120, w: 68, font: "", fx: "sticker", align: "center" },
        { type: "text", text: "Art, files & custom work — made by hand, made to order.", y: 215, w: 84, font: "", fx: "glass", align: "center" },
        { type: "catalogue", text: "My catalogue", y: 345, w: 82, font: "", fx: "glow", align: "center" } ],
      [ { type: "heading", text: "My Stream", y: 24, w: 85, font: "cinzel", fx: "gold", color: "#ffe9a8", size: 34, align: "center" },
        { type: "cart", text: "🔴 Live — come hang out", y: 125, w: 78, font: "", fx: "glass", align: "center" },
        { type: "catalogue", text: "My catalogue", y: 255, w: 82, font: "", fx: "gold", align: "center" },
        { type: "button", text: "🎮 Follow me", y: 385, w: 64, font: "", fx: "candy", align: "center" } ],
      [ { type: "heading", text: "My Blog", y: 24, w: 85, font: "dancing", fx: "float", color: "#d8ffd8", size: 36, align: "center" },
        { type: "text", text: "New posts, stories and updates — written by me, in my own words.", y: 125, w: 84, font: "", fx: "glass", align: "center" },
        { type: "cart", text: "📝 Latest post — read it here", y: 255, w: 76, font: "", fx: "candy", align: "center" },
        { type: "catalogue", text: "My catalogue", y: 375, w: 82, font: "", fx: "glow", align: "center" } ],
      [ { type: "heading", text: "Your name here", y: 24, w: 85, font: "rounded", fx: "rainbow", size: 34, align: "center" },
        { type: "text", text: "About me — my page, my people, my posts.", y: 125, w: 84, font: "", fx: "glass", align: "center" },
        { type: "music", text: "My song — press play", y: 255, w: 84, font: "", fx: "float", align: "center" },
        { type: "button", text: "👋 Add me", y: 385, w: 64, font: "", fx: "candy", align: "center" } ],
      [ { type: "heading", text: "Your name here", y: 24, w: 85, font: "", fx: "", size: 32, align: "center" },
        { type: "text", text: "Hold the ⠿ bar on a block to move it. Corners resize. Double-tap to edit.", y: 125, w: 85, font: "", fx: "glass", align: "center" },
        { type: "divider", text: "", y: 250, w: 84, font: "", fx: "", align: "center" },
        { type: "button", text: "✨ Make it yours", y: 300, w: 64, font: "", fx: "candy", align: "center" } ]
    ];
    return (T[i] || T[6]).map(function (b) {
      return { id: newId(), type: b.type, text: b.text, href: "#", x: Math.round((100 - b.w) / 2), y: b.y, w: b.w,
        font: b.font || "", fx: b.fx || "", color: b.color || "", size: b.size || 0, align: b.align || "left" };
    });
  }
  /* Clean miniature (Dec 17 fix): stacked flow layout of the template's
     real heading/chip/item/bar — never absolute blocks, so nothing can
     overlap or blob at any size. What you see is the page structure. */
  function templateMini(i) {
    var bs = presetBlocks(i);
    var head = bs[0] || {}, chip = bs[1] || {}, item = bs[2] || {}, bar = bs[3] || {};
    function short(s,n){ s=String(s||""); return s.length>n ? s.slice(0,n-1)+"\u2026" : s; }
    var chipTxt = chip.type==="music" ? "\uD83C\uDFB5 Latest song" : short(chip.text,26);
    var itemTxt = item.type==="divider" ? "\uD83C\uDF08\u2501\u2501\u2501\u2501\u2501" : short(item.text,34);
    var barTxt = bar.type==="subscribe" ? "\u2B50 Subscribe "+bar.text+"/mo" : short(bar.text,26);
    return '<span class="hre-mini" style="background:' + esc(BGS[PRESETS[i][2]][1]) + '" aria-hidden="true">' +
      '<span class="hre-mini-title" style="font-family:' + esc(FONTS[head.font] || "inherit") + '">' + esc(short(head.text,22)) + "</span>" +
      '<span class="hre-mini-chip">' + esc(chipTxt) + "</span>" +
      '<span class="hre-mini-item">' + esc(itemTxt) + "</span>" +
      '<span class="hre-mini-bar">' + esc(barTxt) + "</span></span>";
  }
  function applyTemplate(i, replace) {
    state.preset = i; state.bg = PRESETS[i][2]; server.bgDirty = true;
    if (replace || !state.blocks.length) state.blocks = presetBlocks(i);
    saveSoon("template applied");
  }
  function publishLayout() {
    if (!deviceId() || !server.profile) { status("Sign in first to publish a layout."); return; }
    var name = prompt("Layout name (free for everyone, with your name on it):", (PRESETS[state.preset] ? PRESETS[state.preset][0].replace(/^\S+\s/, "") : "My layout"));
    if (!name) return;
    api("/layouts", { device_id: deviceId(), action: "publish", name: name, description: "Made with the Vicinova Drag & Drop editor",
      css: ".dwc-myprofile{background:" + BGS[state.bg][1] + ";}", theme_json: JSON.stringify(mergedTheme()) })
      .then(function (d) { status(d && d.ok ? "Layout published ✓ Code " + (d.code || "") + " — others can grab it in the Layout Store." : "Publish failed: " + ((d && d.error) || "try again")); });
  }

  /* ---------- inbox ---------- */
  function money(c) { return "$" + (Number(c || 0) / 100).toFixed(2); }
  function renderInbox() {
    var el = document.getElementById("hre-inbox");
    if (!el) return;
    if (!deviceId()) { el.innerHTML = '<div class="hre-inbox"><h3>📨 Inbox</h3><p class="hre-msg">Sign in to use your inbox.</p></div>'; return; }
    el.innerHTML = '<div class="hre-inbox"><h3>📨 Inbox</h3><p class="hre-note">Loading threads…</p></div>';
    api("/direct-messages?device_id=" + encodeURIComponent(deviceId()) + "&inbox=1").then(function (data) {
      if (!data || !data.inbox) { el.innerHTML = '<div class="hre-inbox"><h3>📨 Inbox</h3><p class="hre-msg">' + esc((data && data.error) || "Couldn\'t load your inbox — check your connection and tap Inbox again.") + "</p></div>"; return; }
      var threads = data.inbox;
      el.innerHTML = '<div class="hre-inbox"><h3>📨 Inbox</h3>' +
        '<p class="hre-note">🔒 Pay-to-unlock media: locked attachments stay blurred with no file link until unlocked. Unlocks run on Square <b>sandbox</b> (test only, no real money) until production is approved. DMs auto-delete after a day.</p>' +
        (threads.length ? threads.map(function (t) {
          return '<div class="hre-msg"><b>@' + esc(t.partner_username) + "</b>" +
            (t.unread ? ' <span class="hre-badge">' + t.unread + " new</span>" : "") +
            (t.blocked ? ' <span class="hre-badge">🚫 blocked</span>' : "") + (t.silenced ? ' <span class="hre-badge">🔇 silenced</span>' : "") +
            (t.last_locked ? ' <span class="hre-badge">🔒 locked media ' + money(t.last_lock_price_cents) + "</span>" : "") +
            '<br><span class="hre-note">' + esc(String(t.last_body || "").slice(0, 90)) + "</span><br>" +
            '<button type="button" class="hre-btn hre-small" data-thread="' + t.partner_id + '" data-name="' + esc(t.partner_username) + '">Open</button> ' +
            '<button type="button" class="hre-btn hre-small" data-act="' + (t.blocked ? "unblock" : "block") + '" data-to="' + t.partner_id + '">' + (t.blocked ? "Unblock" : "🚫 Block") + "</button> " +
            '<button type="button" class="hre-btn hre-small" data-act="' + (t.silenced ? "unsilence" : "silence") + '" data-to="' + t.partner_id + '">' + (t.silenced ? "Unsilence" : "🔇 Silence") + "</button> " +
            '<button type="button" class="hre-btn hre-small" data-report="' + t.partner_id + '">⚠️ Report</button></div>';
        }).join("") : '<p class="hre-msg">No threads yet — message someone from their profile.</p>') +
        '<div id="hre-thread"></div></div>';
      el.querySelectorAll("[data-thread]").forEach(function (b) { b.addEventListener("click", function () { openThread(Number(b.getAttribute("data-thread")), b.getAttribute("data-name")); }); });
      el.querySelectorAll("[data-act]").forEach(function (b) { b.addEventListener("click", function () {
        api("/direct-messages", { device_id: deviceId(), to: Number(b.getAttribute("data-to")), action: b.getAttribute("data-act") })
          .then(function (d) { status(d && d.ok ? "Done ✓" : "Failed: " + ((d && d.error) || "")); renderInbox(); });
      }); });
      el.querySelectorAll("[data-report]").forEach(function (b) { b.addEventListener("click", function () {
        var reason = prompt("Report to admins — what happened?");
        if (!reason) return;
        api("/direct-messages", { device_id: deviceId(), to: Number(b.getAttribute("data-report")), action: "report", reason: reason })
          .then(function (d) { status(d && d.ok ? "Reported ✓ Admins will review (flag #" + (d.flag_id || "?") + ")." : "Report failed: " + ((d && d.error) || "")); });
      }); });
    });
  }
  function openThread(partnerId, name) {
    var host = document.getElementById("hre-thread");
    if (!host) return;
    host.innerHTML = '<p class="hre-note">Loading @' + esc(name) + "…</p>";
    api("/direct-messages?device_id=" + encodeURIComponent(deviceId()) + "&with=" + partnerId).then(function (data) {
      if (!data || !data.messages) { host.innerHTML = '<p class="hre-msg">' + esc((data && data.error) || "Couldn\'t load this thread — try again.") + "</p>"; return; }
      var msgs = data.messages;
      host.innerHTML = '<div class="hre-thread"><h4>💬 @' + esc(name) + '</h4><div class="hre-log">' +
        msgs.map(function (m) {
          var att = "";
          if (m.locked && !m.unlocked) {
            att = '<div class="hre-locked"><div class="hre-locked-blur">🔒</div><b>Locked media — ' + money(m.lock_price_cents) + '</b><br>' +
              '<span class="hre-note">Blurred until unlocked. Square sandbox test payment only — no real money.</span><br>' +
              '<button type="button" class="hre-btn hre-small" data-unlock="' + m.id + '">Unlock for ' + money(m.lock_price_cents) + " (sandbox)</button></div>";
          } else if (m.attachment && m.attachment.url) {
            att = (m.locked ? '<span class="hre-badge">🔓 unlocked</span><br>' : "") +
              (m.attachment.is_image ? '<img class="hre-att" src="' + esc(m.attachment.url) + '" alt="">'
                : '<a href="' + esc(m.attachment.url) + '" target="_blank" rel="noopener">📎 ' + esc(m.attachment.name || "file") + "</a>");
          }
          return '<div class="hre-msg' + (m.from_me ? " mine" : "") + '"><b>' + (m.from_me ? "You" : "@" + esc(m.sender_username)) + "</b> " + esc(m.body || "") + att + "</div>";
        }).join("") + "</div>" +
        '<div class="hre-row"><input id="hre-dm-body" maxlength="500" placeholder="Message…" style="flex:1;min-width:160px;padding:10px;border-radius:10px">' +
        '<label class="hre-btn hre-small">📎 Attach<input type="file" id="hre-dm-file" style="display:none"></label>' +
        '<label class="hre-note">🔒 Lock $ <input id="hre-dm-lock" type="number" min="0" step="0.01" value="0" style="width:80px;padding:8px;border-radius:8px"></label>' +
        '<button type="button" class="hre-btn" id="hre-dm-send">Send</button></div>' +
        '<p class="hre-note" id="hre-dm-note">Lock price &gt; $0 sends the attachment as pay-to-unlock (ID-verified 18+ both sides).</p></div>';
      host.querySelectorAll("[data-unlock]").forEach(function (b) { b.addEventListener("click", function () {
        b.disabled = true;
        api("/direct-messages", { device_id: deviceId(), action: "unlock", message_id: Number(b.getAttribute("data-unlock")) })
          .then(function (d) {
            var note = document.getElementById("hre-dm-note");
            if (note) note.textContent = d && d.ok ? ("Unlocked ✓ " + (d.note || "")) : ((d && d.error) || "Unlock failed — nothing was charged.");
            if (d && d.ok) openThread(partnerId, name); else b.disabled = false;
          });
      }); });
      document.getElementById("hre-dm-send").addEventListener("click", function () {
        var body = document.getElementById("hre-dm-body").value.trim();
        if (!body && !(document.getElementById("hre-dm-file").files || []).length) { document.getElementById("hre-dm-note").textContent = "Write a message or attach a file first."; return; }
        var fileInput = document.getElementById("hre-dm-file");
        var lock = Math.round((parseFloat(document.getElementById("hre-dm-lock").value) || 0) * 100);
        var file = fileInput.files && fileInput.files[0];
        function send(att) {
          api("/direct-messages", { device_id: deviceId(), to: partnerId, body: body, attachment: att || undefined, lock_price_cents: lock || undefined })
            .then(function (d) {
              if (d && d.ok) { if (d.message && d.message.lock_failed) status("Sent, but the lock didn't save — media is NOT locked. Tell an admin."); openThread(partnerId, name); }
              else { var n = document.getElementById("hre-dm-note"); if (n) n.textContent = (d && d.error) || "Couldn't send."; }
            });
        }
        if (!file) { send(null); return; }
        if (file.size > 10000000) { document.getElementById("hre-dm-note").textContent = "File too big — 10 MB max (images 2.5 MB)."; return; }
        var reader = new FileReader();
        reader.onload = function () {
          send({ dataBase64: String(reader.result || "").split(",")[1] || "", mimeType: file.type || "application/octet-stream", fileName: file.name || "file" });
        };
        reader.readAsDataURL(file);
      });
    });
  }

  function blockHTML(b) {
    var st = (b.color ? "color:" + b.color + ";" : "") + (b.size ? "font-size:" + Math.round(b.size) + "px;" : "") + "text-align:" + (b.align || "left") + ";white-space:pre-wrap";
    if (b.type === "music") return '<div class="hre-music" style="' + st + '">🎵 <b>' + esc(b.text || "My music") + '</b><div class="hre-eq"><i></i><i></i><i></i><i></i><i></i></div><span class="hre-note">Mini player shows here on your page</span></div>';
    if (b.type === "divider") return '<hr class="hre-rainbow-hr">';
    if (b.type === "sticker") return '<div class="hre-sticker" style="' + st + '">' + esc(b.text) + "</div>";
    if (b.type === "pic" || b.type === "gif") return '<img src="' + esc(absUrl(b.text) || b.text) + '" alt="">';
    if (b.type === "heading") return "<h2 style='margin:0;" + st + "'>" + esc(b.text) + "</h2>";
    if (b.type === "button") return '<button type="button" style="font:inherit;padding:10px 18px;border-radius:14px 4px 14px 4px">' + esc(b.text) + "</button>";
    if (b.type === "link") return '<a href="' + esc(safeHref(b.href)) + '" style="color:#00e5ff">' + esc(b.text) + "</a>";
    if (b.type === "cart") return "🛒 " + esc(b.text) + ' <button type="button" data-addcart="' + esc(b.text) + '">+ Add</button>';
    if (b.type === "subscribe") return "⭐ Subscribe — " + esc(b.text) + "/mo <span class='hre-note'>(payments pending Square production)</span>";
    if (b.type === "catalogue") return "🛍️ <b>" + esc(b.text || "My catalogue") + "</b><br><span class='hre-note'>Your shop items show here on your page.</span>";
    return '<div style="' + st + '">' + esc(b.text) + "</div>";
  }
  /* ---------- canvas: dedicated Wix-style editor (Dec 14 mobile fix) ----------
     Chris phone feedback: elements were little resize spots, tapping resized,
     moving was near-impossible, add buttons messed up, giant buttons.
     Fix: every block gets a big dedicated MOVE handle bar on top (hold-drag
     that spot to move, 44px touch target); resize lives ONLY on corner
     handles, visually distinct; add panel neatly grouped (left on desktop,
     bottom sheet on phone); top bar Save/Preview/Done. No re-render during
     a drag (the old draw-on-pointerdown detached the element mid-drag). */
  var ADD_GROUPS = [
    ["Text", [["heading", "H  Heading"], ["text", "¶  Text"]]],
    ["Media", [["pic", "🖼️ Image"], ["gif", "🎞️ GIF"]]],
    ["Buttons & links", [["button", "🔘 Button"], ["link", "🔗 Link"]]],
    ["Sell", [["cart", "🛒 Cart item"], ["subscribe", "⭐ Subscribe"], ["catalogue", "🛍️ Catalogue"]]],
    ["Style & fun", [["sticker", "🏷️ Sticker/badge"], ["music", "🎵 Music player"], ["divider", "🌈 Rainbow divider"]]]
  ];
  function openCanvas(showCatalogue) {
    if (document.getElementById("hre-canvas-wrap")) return;
    if (!state.blocks.length) state.blocks = presetBlocks(state.preset == null ? 6 : state.preset);
    var wrap = document.createElement("div");
    wrap.className = "hre-canvas-wrap hre-editor"; wrap.id = "hre-canvas-wrap";
    wrap.innerHTML =
      '<div class="hre-topbar"><b>🎨 Vicinova Editor</b>' +
      '<span id="hre-canvas-status" class="hre-note"></span><span class="hre-spacer"></span>' +
      '<span id="hre-cartview"></span>' +
      '<button type="button" id="hre-preview">👁️ Preview my page</button>' +
      '<button type="button" id="hre-save">💾 Save</button>' +
      '<button type="button" id="hre-close">✓ Done</button></div>' +
      '<div class="hre-editor-main">' +
      /* Wix order (Chris Dec 14): 1 Templates (miniature previews) ->
         2 Background -> 3 Add -> 4 Style/FX -> 5 Settings. Desktop: left
         rail, all 6 template minis visible. Phone: lite-touch bottom
         sheet, tabs Templates/Add/Style scroll to the section — every
         option labeled, nothing hidden behind mystery menus. */
      '<aside class="hre-addpanel" id="hre-addpanel">' +
      '<nav class="hre-tabs" aria-label="Editor sections">' +
      '<button type="button" data-tab="templates">🎨 Templates</button>' +
      '<button type="button" id="hre-add-toggle" data-tab="add" aria-expanded="false">＋ Add</button>' +
      '<button type="button" data-tab="style">✨ Style</button></nav>' +
      '<div class="hre-add-body" id="hre-add-body">' +
      '<section class="hre-sec" id="hre-sec-templates"><h3>1 · Templates</h3>' +
      '<p class="hre-note">Tap a miniature — that exact page becomes yours. Replaces blocks (asks first).</p>' +
      '<div class="hre-tpl-grid">' + PRESETS.map(function (p, i) {
        return '<button type="button" class="hre-tpl' + (state.preset === i ? " sel" : "") + '" data-template="' + i + '">' +
          templateMini(i) + "<b>" + p[0] + "</b></button>";
      }).join("") + "</div></section>" +
      '<section class="hre-sec" id="hre-sec-bg"><h3>2 · Background</h3>' +
      '<div class="hre-bg-grid">' + BGS.map(function (b, i) {
        return '<button type="button" class="hre-bg-sw' + (state.bg === i ? " sel" : "") + '" data-bg="' + i + '" title="' + esc(b[0]) + '" aria-label="Background ' + esc(b[0]) + '" style="background:' + esc(b[1]) + '"></button>';
      }).join("") + "</div>" +
      '<label class="hre-add-label">Background name <select id="hre-ed-bg">' +
      BGS.map(function (b, i) { return '<option value="' + i + '"' + (state.bg === i ? " selected" : "") + ">" + b[0] + "</option>"; }).join("") +
      "</select></label></section>" +
      '<section class="hre-sec" id="hre-sec-add"><h3>3 · Add to your page</h3>' +
      ADD_GROUPS.map(function (g) {
        return '<div class="hre-add-group"><h4>' + g[0] + "</h4>" + g[1].map(function (it) {
          return '<button type="button" data-insert="' + it[0] + '">' + it[1] + "</button>";
        }).join("") + "</div>";
      }).join("") + "</section>" +
      '<section class="hre-sec hre-seltools" id="hre-sec-style"><h3>4 · Style the selected block</h3>' +
      '<p class="hre-note" id="hre-selname">Tap a block, then hold its ⠿ bar to move it.</p>' +
      '<label class="hre-add-label">✨ Effect <select id="hre-fx">' + Object.keys(FX).map(function (f) { return '<option value="' + f + '">' + FX[f] + "</option>"; }).join("") + "</select></label>" +
      '<label class="hre-add-label">↔ Align <select id="hre-align"><option value="left">⬅ Left</option><option value="center">⬌ Center</option><option value="right">➡ Right</option></select></label>' +
      '<label class="hre-add-label">🎨 Text color <input type="color" id="hre-color" value="#ffffff"></label>' +
      '<label class="hre-add-label">🔠 Size <input type="range" id="hre-size" min="12" max="64" value="16"></label>' +
      '<label class="hre-add-label">🔤 Font <select id="hre-font"><option value="">Default font</option>' + Object.keys(FONTS).filter(Boolean).map(function (f) { return '<option value="' + f + '">' + f + "</option>"; }).join("") + "</select></label>" +
      '<button type="button" id="hre-edit-block">✏️ Edit text / link</button>' +
      '<div class="hre-pair"><button type="button" id="hre-wider">↔ Wider</button><button type="button" id="hre-narrower">↔ Narrower</button></div>' +
      '<button type="button" id="hre-del">🗑️ Delete selected</button></section>' +
      '<section class="hre-sec" id="hre-sec-settings"><h3>5 · Settings</h3>' +
      '<label class="hre-add-label hre-check"><input type="checkbox" id="hre-age-ed" ' + (state.ageGate ? "checked" : "") + "> 🔞 Age-restrict my page (18+ verified only)</label>" +
      '<button type="button" id="hre-tidy">✨ Tidy spacing (no overlaps)</button>' +
      '<button type="button" id="hre-cat">🛍️ Content catalogue</button>' +
      '<button type="button" id="hre-publish-ed">📤 Publish layout for others</button>' +
      '<button type="button" id="hre-full">🎨 Full Puck editor (advanced)</button></section>' +
      "</div></aside>" +
      '<div class="hre-canvas" id="hre-canvas" style="background:' + esc(BGS[state.bg][1]) + '"></div>' +
      "</div>";
    document.body.appendChild(wrap);
    var canvas = wrap.querySelector("#hre-canvas");
    var selected = null, preview = false;
    function cartView() {
      var total = state.cart.reduce(function (sum, item) { var m = /\$([\d.]+)/.exec(item); return sum + (m ? parseFloat(m[1]) : 0); }, 0);
      wrap.querySelector("#hre-cartview").innerHTML = state.cart.length
        ? "🛒 " + state.cart.length + " — $" + total.toFixed(2) + ' <button type="button" id="hre-checkout">Checkout</button>' : "";
      var co = wrap.querySelector("#hre-checkout");
      if (co) co.addEventListener("click", function () { status("Checkout turns on with Square production — no fake charges. Your cart is saved here."); });
    }
    function selName() {
      var fs = wrap.querySelector("#hre-font"); if (fs && selected != null && state.blocks[selected]) fs.value = state.blocks[selected].font || "";
      if (selected != null && state.blocks[selected]) { var sb = state.blocks[selected];
        var fx = wrap.querySelector("#hre-fx"); if (fx) fx.value = sb.fx || "";
        var al = wrap.querySelector("#hre-align"); if (al) al.value = sb.align || "left";
        var co = wrap.querySelector("#hre-color"); if (co && sb.color) co.value = sb.color;
        var sz = wrap.querySelector("#hre-size"); if (sz) sz.value = sb.size || 16; }
      var el = wrap.querySelector("#hre-selname");
      if (el) el.textContent = selected != null && state.blocks[selected]
        ? "Selected: " + state.blocks[selected].type + " — hold its ⠿ bar and drag to move. Corners resize."
        : "Tap a block, then hold its ⠿ bar to move it.";
    }
    function draw() {
      canvas.classList.toggle("hre-previewing", preview);
      canvas.innerHTML = state.blocks.map(function (b, i) {
        return '<div class="hre-block' + fxClass(b) + (selected === i ? " sel" : "") + '" data-i="' + i +
          '" style="left:' + b.x + "%;top:" + b.y + "px;width:" + b.w + "%;font-family:" + esc(FONTS[b.font] || "inherit") + '">' +
          (preview ? "" : '<div class="hre-move" data-move="' + i + '" role="button" aria-label="Hold and drag to move" title="Hold and drag to move">⠿ hold to move</div>') +
          '<div class="hre-block-body">' + blockHTML(b) + "</div>" +
          (preview ? "" : '<div class="hre-resize hre-resize-se" data-resize="se" aria-label="Drag to resize"></div><div class="hre-resize hre-resize-e" data-resize="e" aria-label="Drag to resize width"></div>') +
          "</div>";
      }).join("") + (state.ageGate ? '<div class="hre-note" style="position:absolute;bottom:8px;left:12px;color:#fff">🔞 Age-restricted: unverified visitors see this censored.</div>' : "");
      canvas.querySelectorAll(".hre-block").forEach(function (el) {
        var i = Number(el.getAttribute("data-i"));
        el.addEventListener("pointerdown", function (ev) {
          if (preview || ev.target.hasAttribute("data-addcart")) return;
          if (selected !== i) { selected = i; canvas.querySelectorAll(".hre-block").forEach(function (x) { x.classList.toggle("sel", Number(x.getAttribute("data-i")) === i); }); selName(); }
        });
        el.addEventListener("dblclick", function () { editBlock(i); });
        var handle = el.querySelector("[data-move]");
        if (handle) handle.addEventListener("pointerdown", function (ev) {
          ev.preventDefault(); ev.stopPropagation();
          selected = i; selName();
          var b = state.blocks[i], rect = canvas.getBoundingClientRect();
          var startX = ev.clientX, startY = ev.clientY, origX = b.x, origY = b.y, moved = false;
          handle.setPointerCapture && ev.pointerId != null && handle.setPointerCapture(ev.pointerId);
          function move(e) {
            moved = true;
            b.x = Math.max(0, Math.min(Math.max(0, 100 - b.w), origX + ((e.clientX - startX) / rect.width) * 100));
            b.y = Math.max(0, origY + (e.clientY - startY));
            el.style.left = b.x + "%"; el.style.top = b.y + "px"; /* size untouched */
          }
          function up() {
            document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up);
            if (moved) saveSoon("layout"); draw();
          }
          document.addEventListener("pointermove", move); document.addEventListener("pointerup", up);
        });
        el.querySelectorAll("[data-resize]").forEach(function (rz) {
          rz.addEventListener("pointerdown", function (ev) {
            ev.preventDefault(); ev.stopPropagation();
            selected = i; selName();
            var b = state.blocks[i], rect = canvas.getBoundingClientRect();
            var startX = ev.clientX, origW = b.w, moved = false;
            function move(e) {
              moved = true;
              b.w = Math.max(10, Math.min(100, origW + ((e.clientX - startX) / rect.width) * 100));
              el.style.width = b.w + "%"; /* position untouched */
            }
            function up() {
              document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up);
              if (moved) saveSoon("resize"); draw();
            }
            document.addEventListener("pointermove", move); document.addEventListener("pointerup", up);
          });
        });
      });
      canvas.querySelectorAll("[data-addcart]").forEach(function (btn) {
        btn.addEventListener("click", function () { state.cart.push(btn.getAttribute("data-addcart")); saveLocal(); cartView(); });
      });
      cartView(); selName();
    }
    function editBlock(i) {
      var b = state.blocks[i]; if (!b) return;
      var label = (b.type === "pic" || b.type === "gif") ? "Image/GIF URL (https):" : "Edit text:";
      var t = prompt(label, b.text); if (t == null) return;
      b.text = t;
      if (b.type === "link" || b.type === "button") {
        var h = prompt("Link URL (https://… or #/route):", b.href || "#");
        if (h != null) b.href = h;
      }
      draw(); saveSoon("block edited");
    }
    draw();
    /* Lite-touch tabs (phone): tap opens sheet + scrolls to section;
       tap the same tab again closes. Desktop rail ignores tabs. */
    var activeTab = null;
    wrap.querySelectorAll("[data-tab]").forEach(function (tab) {
      tab.addEventListener("click", function () {
        var panel = wrap.querySelector("#hre-addpanel"), name = tab.getAttribute("data-tab");
        if (panel.classList.contains("open") && activeTab === name) {
          panel.classList.remove("open"); activeTab = null;
        } else {
          panel.classList.add("open"); activeTab = name;
          var sec = wrap.querySelector("#hre-sec-" + name);
          if (sec) sec.scrollIntoView({ block: "start", behavior: "smooth" });
        }
        wrap.querySelectorAll("[data-tab]").forEach(function (t) { t.classList.toggle("sel", t.getAttribute("data-tab") === activeTab); });
        var tg = wrap.querySelector("#hre-add-toggle");
        if (tg) tg.setAttribute("aria-expanded", panel.classList.contains("open") ? "true" : "false");
      });
    });
    wrap.querySelectorAll("[data-template]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var i = Number(btn.getAttribute("data-template"));
        if (state.blocks.length && !confirm("Use the " + PRESETS[i][0] + " template? It replaces the blocks on your page (background too).")) return;
        applyTemplate(i, true); selected = null;
        wrap.querySelectorAll("[data-template]").forEach(function (x) { x.classList.toggle("sel", Number(x.getAttribute("data-template")) === i); });
        var bgSel = wrap.querySelector("#hre-ed-bg"); if (bgSel) bgSel.value = String(state.bg);
        wrap.querySelectorAll("[data-bg]").forEach(function (x) { x.classList.toggle("sel", Number(x.getAttribute("data-bg")) === state.bg); });
        canvas.style.background = BGS[state.bg][1]; draw();
        status(PRESETS[i][0] + " template applied ✓");
      });
    });
    wrap.querySelectorAll("[data-bg]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        state.bg = Number(btn.getAttribute("data-bg")); server.bgDirty = true;
        canvas.style.background = BGS[state.bg][1];
        var bgSel = wrap.querySelector("#hre-ed-bg"); if (bgSel) bgSel.value = String(state.bg);
        wrap.querySelectorAll("[data-bg]").forEach(function (x) { x.classList.toggle("sel", x === btn); });
        saveSoon("background applied"); status("Background: " + BGS[state.bg][0] + " ✓");
      });
    });
    wrap.querySelector("#hre-age-ed").addEventListener("change", function (e) {
      state.ageGate = e.target.checked; draw(); saveSoon(state.ageGate ? "age-restricted" : "age restriction off");
    });
    wrap.querySelector("#hre-publish-ed").addEventListener("click", publishLayout);
    wrap.querySelector("#hre-tidy").addEventListener("click", function () {
      /* Restack in current top-to-bottom order using real rendered heights
         at THIS screen width — fixes phone overlaps from desktop layouts. */
      var heights = {};
      canvas.querySelectorAll(".hre-block").forEach(function (el) { heights[el.getAttribute("data-i")] = el.offsetHeight; });
      var order = state.blocks.map(function (b, i) { return i; }).sort(function (a, b) { return state.blocks[a].y - state.blocks[b].y; });
      var y = 24;
      order.forEach(function (i) { state.blocks[i].y = y; y += (heights[i] || 120) + 24; });
      draw(); saveSoon("tidy spacing"); status("Spacing tidied ✓ No overlaps at this screen size.");
    });
    wrap.querySelectorAll("[data-insert]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var t = btn.getAttribute("data-insert");
        var def = { text: "New text", heading: "Heading", button: "Click me", link: "My link",
          pic: SITE + "/images/steady-heart.svg", gif: SITE + "/images/memes/rickroll.gif",
          cart: "Item — $10", subscribe: "$5", catalogue: "My catalogue", sticker: "⭐ NEW!", music: "A Steady Heart — End of the year", divider: "" }[t];
        /* Place below the lowest block so new blocks never bury (or get
           buried under) existing ones — overlapping inserts made the ⠿
           move handle unreachable (bot test Dec 14). */
        /* Below the lowest block BOTTOM (real rendered height), so tall
           text blocks never get overlapped by the next insert. */
        var lowestBottom = 0;
        canvas.querySelectorAll(".hre-block").forEach(function (el) {
          lowestBottom = Math.max(lowestBottom, el.offsetTop + el.offsetHeight);
        });
        if (!lowestBottom) lowestBottom = state.blocks.reduce(function (m, b) { return Math.max(m, (b.y || 0) + 120); }, 0);
        state.blocks.push({ id: newId(), type: t, text: def, href: "#/street", x: 8, y: Math.round(lowestBottom + 90), w: t === "divider" ? 84 : 60, font: "", fx: t === "sticker" ? "sticker" : "", align: "center" });
        selected = state.blocks.length - 1;
        draw(); saveSoon(t + " added");
        var nb = canvas.querySelector('[data-i="' + selected + '"]'); if (nb) nb.scrollIntoView({ block: "center", behavior: "smooth" });
      });
    });
    wrap.querySelector("#hre-ed-bg").addEventListener("change", function (e) {
      state.bg = Number(e.target.value); server.bgDirty = true;
      canvas.style.background = BGS[state.bg][1];
      wrap.querySelectorAll("[data-bg]").forEach(function (x) { x.classList.toggle("sel", Number(x.getAttribute("data-bg")) === state.bg); });
      saveSoon("background applied");
    });
    wrap.querySelector("#hre-font").addEventListener("change", function (e) {
      if (selected != null && state.blocks[selected]) { state.blocks[selected].font = e.target.value; draw(); saveSoon("font"); }
    });
    [["#hre-fx","fx"],["#hre-align","align"],["#hre-color","color"]].forEach(function (pair) {
      wrap.querySelector(pair[0]).addEventListener("change", function (e) {
        if (selected != null && state.blocks[selected]) { state.blocks[selected][pair[1]] = e.target.value; draw(); saveSoon(pair[1]); }
      });
    });
    wrap.querySelector("#hre-size").addEventListener("input", function (e) {
      if (selected != null && state.blocks[selected]) { state.blocks[selected].size = Number(e.target.value); draw(); saveSoon("size"); }
    });
    wrap.querySelector("#hre-edit-block").addEventListener("click", function () { if (selected != null) editBlock(selected); });
    wrap.querySelector("#hre-wider").addEventListener("click", function () { if (selected != null) { state.blocks[selected].w = Math.min(100, state.blocks[selected].w + 10); draw(); saveSoon("resize"); } });
    wrap.querySelector("#hre-narrower").addEventListener("click", function () { if (selected != null) { state.blocks[selected].w = Math.max(10, state.blocks[selected].w - 10); draw(); saveSoon("resize"); } });
    wrap.querySelector("#hre-del").addEventListener("click", function () {
      if (selected != null) { state.blocks.splice(selected, 1); selected = null; draw(); saveSoon("block deleted"); }
    });
    wrap.querySelector("#hre-preview").addEventListener("click", function () {
      // True page preview (Dec 23, 2026): this button used to only
      // hide the canvas drag handles, which read as "preview doesn't
      // work" — it never showed the member's page at all. Now it
      // saves, then opens the saved page in the community full-page
      // preview, rendered exactly as a visitor sees it. Signed out
      // there is no saved page to show, so say that plainly instead
      // of previewing starter blocks.
      if (!deviceId() || !server.profile) { status("Preview shows your saved page exactly as visitors see it — sign in on the community page first, then Preview can open it."); return; }
      status("Saving, then opening your page as visitors see it…");
      saveServer("preview").then(function (ok) {
        if (!ok) { status("Couldn't save — Preview needs your saved page. Try Save first."); return; }
        try { sessionStorage.setItem("dwc-true-preview", "1"); } catch (e) {}
        location.href = "community.html";
      });
    });
    wrap.querySelector("#hre-save").addEventListener("click", function () { saveServer("manual save"); });
    wrap.querySelector("#hre-full").addEventListener("click", function () { saveServer("before Puck").then(function () { wrap.remove(); location.href = "community.html#/design"; }); });
    wrap.querySelector("#hre-close").addEventListener("click", function () {
      var btn = this; btn.disabled = true; btn.textContent = "Saving…";
      saveServer("done").then(function () {
        if (document.body.hasAttribute("data-hre-editor-page")) { location.href = "community.html"; }
        else { wrap.remove(); frontOpened = false; mountRefresh(); }
      });
    });
    function catalogue() {
      var cat = document.createElement("div"); cat.className = "hre-catalogue"; cat.style.top = canvas.scrollTop + "px"; cat.style.bottom = "auto"; cat.style.maxHeight = canvas.clientHeight + "px";
      var items = state.blocks.filter(function (b) { return b.type === "cart" || b.type === "subscribe" || b.type === "catalogue"; });
      cat.innerHTML = "<h2>🛍️ Content catalogue</h2><p>Your items, pictures and prices — these show on your page. Buyers pay at checkout once Square production is on (6% platform fee, you keep the rest).</p>" +
        '<p>External catalogue (saves bandwidth): <input id="hre-ext" placeholder="https://…" value="' + esc(state.extCatalogue || "") + '" style="padding:8px;border-radius:8px;width:min(420px,90%)"> ' +
        '<button type="button" class="hre-btn" id="hre-ext-add">Add as link block</button></p>' +
        '<div class="hre-cat-grid">' + (items.length ? items.map(function (b) { return '<div class="hre-cat-item">' + blockHTML(b) + "</div>"; }).join("") : "<p>No items yet — add a cart or subscribe block from the Add panel.</p>") + "</div>" +
        '<p><button type="button" class="hre-btn" id="hre-cat-close">← Back to my page</button></p>';
      canvas.appendChild(cat);
      cat.querySelector("#hre-cat-close").addEventListener("click", function () { cat.remove(); });
      cat.querySelector("#hre-ext-add").addEventListener("click", function () {
        var url = cat.querySelector("#hre-ext").value.trim();
        if (!/^https:\/\//i.test(url)) { status("External catalogue needs an https:// link."); return; }
        state.extCatalogue = url;
        state.blocks.push({ id: newId(), type: "link", text: "🛍️ Full catalogue", href: url, x: 8, y: 320, w: 60, font: "" });
        cat.remove(); draw(); saveSoon("external catalogue linked");
      });
    }
    wrap.querySelector("#hre-cat").addEventListener("click", catalogue);
    if (showCatalogue) catalogue();
    return wrap;
  }

  // (2026-12-18, profile fix) the front door belongs on the community
  // home view ONLY. It used to mount above #dwc-app on every route —
  // and since it lives outside #dwc-app, the giant template picker
  // then sat on top of member pages, the design editor, everything,
  // for the whole session. Mount on home hashes, remove on all
  // others, and follow hash changes.
  function hreFrontWanted() {
    var h = location.hash || "";
    return h === "" || h === "#/" || h === "#/street" || h === "#/home";
  }
  function hreFrontSync() {
    if (hreFrontWanted()) { frontSync(); }
    else { var f = document.getElementById("hre-front"); if (f) f.remove(); var m = document.getElementById("hre-front-mini"); if (m) m.remove(); }
  }
  function boot() { if (document.body.hasAttribute("data-hre-editor-page")) { openCanvas(location.hash === "#catalogue"); loadServer().then(function (ok) { if (ok) { var w = document.getElementById("hre-canvas-wrap"); if (w) { w.remove(); openCanvas(location.hash === "#catalogue"); status("Loaded your saved page ✓ (@ " + ((server.profile && server.profile.username) || "member") + ")"); } } }); } else { window.addEventListener("hashchange", hreFrontSync); Promise.resolve(loadServer()).then(hreFrontSync, hreFrontSync); } }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
  window.HeartRiseEditor = { mount: mount, openCanvas: openCanvas, renderInbox: renderInbox, saveServer: saveServer, backgrounds: BGS, presets: PRESETS };
})();
