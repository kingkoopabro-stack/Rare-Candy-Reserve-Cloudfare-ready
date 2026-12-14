/* ============================================================
   Heart Rise / Rare Candy Reserve — Instagram Ally (staged, Dec 13 2026)
   ------------------------------------------------------------
   POSITIONING (Chris): Heart Rise / Vita Nova is an ALLY of Facebook
   and Instagram, not a competitor — a good neighbor that sends people
   back to their social home, while Heart Rise does the teaching.
   "Cousin of Meta" is an aspiration we say out loud, NOT an
   affiliation claim: we are not Meta, not endorsed by Meta, and this
   file never implies otherwise.

   Hard rules baked into this file:
   - Official Instagram embed ONLY: the documented
     <blockquote class="instagram-media" data-instgrm-permalink="…">
     + https://www.instagram.com/embed.js (instgrm.Embeds.process()).
     The post stays hosted, counted, and controlled by Instagram and
     its creator; if they delete it or make it private, the embed
     stops showing it. That is the point.
   - NO scraping, NO downloading/re-hosting media, NO fake engagement,
     NO automated liking/following/commenting. A member pastes a link
     to a public post/reel; we render Instagram's own player for it.
   - embed.js loads LAZILY, once, only when an embed is actually on
     the page. Until it loads (or if a blocker stops it), a plain
     link fallback to the post on Instagram is always visible.
   - Only instagram.com /p/, /reel/, /reels/, /tv/ URLs validate.
     Tracking query params (?igsh=…) are stripped; the canonical
     permalink is what gets embedded and stored.
   - No Instagram token ever touches the browser. The optional
     oEmbed lookup lives server-side in /api/instagram-embed.

   Config (set BEFORE this script loads, e.g. in the page <head>):
     window.RCR_INSTAGRAM_CONFIG = {
       handle: "steadyheartmusic"  // Ash's Instagram, per Chris
     };
   Or call InstagramAlly.configure({...}) after load.
   ============================================================ */
(function () {
  "use strict";

  var EMBED_SCRIPT = "https://www.instagram.com/embed.js";
  var API = "/api/instagram-embed";

  var config = {
    // Supplied by Chris Dec 13. Confirm exact spelling before live —
    // the shop email is "asteadyheartmusic", the handle given was
    // "steadyheartmusic". Never guess a variant in code.
    handle: "steadyheartmusic",
    label: "A Steady Heart on Instagram"
  };

  function configure(partial) {
    if (!partial || typeof partial !== "object") return config;
    if (typeof partial.handle === "string" && /^[A-Za-z0-9._]{1,30}$/.test(partial.handle.trim())) {
      config.handle = partial.handle.trim();
    }
    if (typeof partial.label === "string" && partial.label.trim()) config.label = partial.label.trim();
    return config;
  }
  if (typeof window !== "undefined" && window.RCR_INSTAGRAM_CONFIG) {
    configure(window.RCR_INSTAGRAM_CONFIG);
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  /* ---------- URL validation (mirrors /api/instagram-embed) ---------- */

  // Accept: https://www.instagram.com/p/<code>/, /reel/<code>/,
  // /reels/<code>/, /tv/<code>/, and the newer username-prefixed
  // /<username>/p/<code>/ form. Return {kind, code, username,
  // canonical} or null. Anything else — profile links, stories,
  // lookalike hosts, http — is rejected, not "fixed up".
  function parseInstagramUrl(input) {
    var raw = String(input || "").trim().slice(0, 2000);
    if (!raw) return null;
    var url;
    try { url = new URL(raw); } catch (e) { return null; }
    if (url.protocol !== "https:") return null;
    var host = url.hostname.toLowerCase();
    if (host !== "instagram.com" && host !== "www.instagram.com") return null;
    var parts = url.pathname.split("/").filter(Boolean);
    var username = "";
    if (parts.length === 3 && ["p", "reel", "reels", "tv"].indexOf(parts[1]) !== -1) {
      username = parts[0];
      parts = parts.slice(1);
    }
    if (parts.length !== 2) return null;
    var kind = parts[0];
    if (["p", "reel", "reels", "tv"].indexOf(kind) === -1) return null;
    var code = parts[1];
    if (!/^[A-Za-z0-9_-]{5,30}$/.test(code)) return null;
    if (username && !/^[A-Za-z0-9._]{1,30}$/.test(username)) username = "";
    // Canonical permalink: no tracking params, no username prefix —
    // exactly the form Instagram's own embed code generates.
    var canonicalKind = kind === "reels" ? "reel" : kind;
    return {
      kind: canonicalKind === "p" ? "post" : canonicalKind,
      code: code,
      username: username,
      canonical: "https://www.instagram.com/" + canonicalKind + "/" + code + "/"
    };
  }

  function profileUrl(handle) {
    var h = String(handle || config.handle || "").trim().replace(/^@/, "");
    if (!/^[A-Za-z0-9._]{1,30}$/.test(h)) return "";
    return "https://www.instagram.com/" + h + "/";
  }

  /* ---------- Official embed markup ---------- */

  // The documented embed blockquote. data-instgrm-version="14" is
  // what Instagram's "Embed" dialog currently emits. The inner link
  // is the no-JS / blocked-script fallback and stays in the DOM.
  function buildEmbedHtml(parsed, opts) {
    opts = opts || {};
    var caption = opts.caption ? String(opts.caption).slice(0, 300) : "";
    var label = parsed.kind === "reel" ? "reel" : parsed.kind === "tv" ? "video" : "post";
    return '<blockquote class="instagram-media" data-instgrm-permalink="' + esc(parsed.canonical) +
      '" data-instgrm-version="14">' +
      '<a href="' + esc(parsed.canonical) + '" target="_blank" rel="noopener noreferrer">' +
      "View this " + label + " on Instagram" +
      (parsed.username ? " by @" + esc(parsed.username) : "") + "</a>" +
      (caption ? '<p class="iga-caption">' + esc(caption) + "</p>" : "") +
      "</blockquote>";
  }

  var scriptState = "idle"; // idle | loading | ready | failed
  var scriptWaiters = [];
  function loadEmbedScript() {
    if (typeof document === "undefined") return Promise.resolve(false);
    if (window.instgrm && window.instgrm.Embeds) { scriptState = "ready"; return Promise.resolve(true); }
    if (scriptState === "failed") return Promise.resolve(false);
    return new Promise(function (resolve) {
      scriptWaiters.push(resolve);
      if (scriptState === "loading") return;
      scriptState = "loading";
      var s = document.createElement("script");
      s.src = EMBED_SCRIPT;
      s.async = true;
      s.onload = function () {
        scriptState = "ready";
        scriptWaiters.splice(0).forEach(function (r) { r(true); });
      };
      s.onerror = function () {
        scriptState = "failed";
        scriptWaiters.splice(0).forEach(function (r) { r(false); });
      };
      document.head.appendChild(s);
    });
  }

  function processEmbeds() {
    return loadEmbedScript().then(function (ok) {
      if (ok && window.instgrm && window.instgrm.Embeds) {
        try { window.instgrm.Embeds.process(); } catch (e) { /* fallback link remains */ }
      }
      return ok;
    });
  }

  /* ---------- Rendering ---------- */

  function mountEl(mount) {
    if (typeof mount === "string") return document.querySelector(mount);
    return mount || null;
  }

  // Render one official embed + a permanent "Open on Instagram"
  // fallback link under it. Returns the parsed URL or null.
  function renderEmbed(mount, input, opts) {
    var el = mountEl(mount);
    var parsed = parseInstagramUrl(input);
    if (!el) return parsed;
    if (!parsed) {
      el.innerHTML = '<p class="iga-status iga-error">That doesn\'t look like an Instagram post or reel link. ' +
        "Copy the link from the post itself (instagram.com/p/… or /reel/…) and try again.</p>";
      return null;
    }
    el.innerHTML =
      '<figure class="iga-embed">' + buildEmbedHtml(parsed, opts) +
      '<figcaption class="iga-fallback"><a href="' + esc(parsed.canonical) +
      '" target="_blank" rel="noopener noreferrer">Open on Instagram ↗</a>' +
      '<span class="iga-note"> Embedded with Instagram\'s official player — likes, comments, and follows happen there.</span>' +
      "</figcaption></figure>";
    processEmbeds();
    return parsed;
  }

  // Paste-a-link box for the profile editor / Learn pages: member
  // pastes, previews the real embed, taps "Add to my page".
  // opts.onAccept(parsed) is the editor's save hook — this file
  // stores nothing itself.
  function renderPasteBox(mount, opts) {
    opts = opts || {};
    var el = mountEl(mount);
    if (!el) return null;
    el.innerHTML =
      '<section class="iga-card">' +
      "<h3>Add an Instagram post or reel</h3>" +
      "<p>Paste a link to a <strong>public</strong> post or reel and it shows on your Heart Rise page " +
      "in Instagram's own player. Your post stays on Instagram — we never copy it, and if you delete " +
      "it or make it private there, it disappears here too.</p>" +
      '<label class="iga-label" for="iga-url">Instagram link</label>' +
      '<div class="iga-row"><input class="iga-input" id="iga-url" type="url" inputmode="url" ' +
      'placeholder="https://www.instagram.com/reel/…" autocomplete="off">' +
      '<button type="button" class="iga-btn iga-btn-preview">Preview</button></div>' +
      '<p class="iga-status" role="status" aria-live="polite"></p>' +
      '<div class="iga-preview"></div>' +
      '<div class="iga-row iga-actions" hidden>' +
      '<button type="button" class="iga-btn iga-btn-primary iga-btn-accept">Add to my page</button>' +
      '<button type="button" class="iga-btn iga-btn-clear">Clear</button></div>' +
      '<p class="iga-note">Only public posts/reels embed. Stories and private posts can\'t — that\'s Instagram\'s rule, and we like it that way.</p>' +
      "</section>";

    var input = el.querySelector(".iga-input");
    var status = el.querySelector(".iga-status");
    var preview = el.querySelector(".iga-preview");
    var actions = el.querySelector(".iga-actions");
    var current = null;

    function previewNow() {
      current = renderEmbed(preview, input.value);
      if (current) {
        status.textContent = "Looks good — that's the official embed, exactly as visitors will see it.";
        status.classList.remove("iga-error");
        actions.hidden = false;
      } else {
        status.textContent = "";
        actions.hidden = true;
      }
      return current;
    }
    el.querySelector(".iga-btn-preview").addEventListener("click", previewNow);
    input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); previewNow(); } });
    input.addEventListener("paste", function () { setTimeout(previewNow, 0); });
    el.querySelector(".iga-btn-clear").addEventListener("click", function () {
      input.value = ""; preview.innerHTML = ""; status.textContent = "";
      actions.hidden = true; current = null; input.focus();
    });
    el.querySelector(".iga-btn-accept").addEventListener("click", function () {
      if (!current) return;
      if (typeof opts.onAccept === "function") opts.onAccept(current);
      status.textContent = "Added. It'll show on your page in Instagram's player.";
      actions.hidden = true;
    });
    return el;
  }

  // "@steadyheartmusic" follow card — a plain link out. Following
  // happens on Instagram, on the visitor's own tap. No follow button
  // fakery, no follower counts scraped or displayed.
  function renderProfileCard(mount, opts) {
    opts = opts || {};
    var el = mountEl(mount);
    if (!el) return null;
    var handle = String(opts.handle || config.handle).replace(/^@/, "");
    var url = profileUrl(handle);
    if (!url) { el.innerHTML = ""; return null; }
    el.innerHTML =
      '<section class="iga-card iga-profile">' +
      "<h3>" + esc(opts.label || config.label) + "</h3>" +
      "<p>Photos, reels, and the day-to-day live on Instagram — Heart Rise is where the lessons and the shop live. " +
      "Good neighbors, both ways.</p>" +
      '<div class="iga-row"><a class="iga-btn iga-btn-primary" href="' + esc(url) +
      '" target="_blank" rel="noopener noreferrer">@' + esc(handle) + " on Instagram ↗</a></div>" +
      "</section>";
    return el;
  }

  // Server validation/oEmbed hook. The browser embed above works
  // without this; the API exists so the editor can validate + store
  // the canonical URL server-side (and, once a Meta app token is
  // configured in Cloudflare env, fetch official oEmbed metadata).
  function validateViaApi(input) {
    return fetch(API + "?url=" + encodeURIComponent(String(input || "")))
      .then(function (r) { return r.json(); });
  }

  /* ---------- Declarative wiring ----------
     <div data-ig-ally="embed" data-ig-url="https://www.instagram.com/reel/…/"></div>
     <div data-ig-ally="paste"></div>
     <div data-ig-ally="profile"></div>                        */
  function autoInit(root) {
    (root || document).querySelectorAll("[data-ig-ally]").forEach(function (mount) {
      if (mount.getAttribute("data-ig-ally-done")) return;
      mount.setAttribute("data-ig-ally-done", "1");
      var kind = mount.getAttribute("data-ig-ally");
      if (kind === "embed") renderEmbed(mount, mount.getAttribute("data-ig-url") || "");
      else if (kind === "paste") renderPasteBox(mount);
      else if (kind === "profile") renderProfileCard(mount, {
        handle: mount.getAttribute("data-ig-handle") || "",
        label: mount.getAttribute("data-ig-label") || ""
      });
    });
  }

  var api = {
    configure: configure,
    config: function () { return JSON.parse(JSON.stringify(config)); },
    parseInstagramUrl: parseInstagramUrl,
    profileUrl: profileUrl,
    buildEmbedHtml: buildEmbedHtml,
    renderEmbed: renderEmbed,
    renderPasteBox: renderPasteBox,
    renderProfileCard: renderProfileCard,
    validateViaApi: validateViaApi,
    processEmbeds: processEmbeds,
    autoInit: autoInit,
    EMBED_SCRIPT: EMBED_SCRIPT
  };

  if (typeof window !== "undefined") {
    window.InstagramAlly = api;
    window.RCRInstagramAlly = api;
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () { autoInit(); });
    } else autoInit();
  }
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
