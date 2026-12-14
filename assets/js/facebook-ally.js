/* ============================================================
   Heart Rise / Rare Candy Reserve — Facebook Ally (staged, Dec 13 2026)
   ------------------------------------------------------------
   POSITIONING (Chris): Heart Rise / Rare Candy Reserve is an ALLY of
   Facebook, not a competitor. This site works with Facebook.

   Hard rules baked into this file:
   - Official Facebook surfaces only: the sharer.php share dialog,
     the Facebook JavaScript SDK (Login / Graph) when an App ID is
     configured, public Page links, and a deep link into Marketplace's
     own create-listing flow.
   - NO scraping, NO fake engagement, NO automated posting, liking,
     following, friending, or messaging. Every share / post / login
     happens only on the member's own tap, inside Facebook's own UI,
     and the member can edit or cancel there.
   - Marketplace cross-posting is a MANUAL helper: it copies the
     listing text, lists the photos to save, and opens Marketplace.
     The member pastes, uploads, reviews, and taps Publish themselves.
     There is no public Graph API for creating a personal Marketplace
     listing, so anything claiming to auto-post one is a ToS violation.
   - The FB SDK is loaded LAZILY, only when a member taps a Facebook
     login / friends button AND an App ID is configured. With no App
     ID, share buttons and Page links still work; login shows a calm
     "coming soon" state instead of breaking.
   - Access tokens are never stored (no localStorage), never sent to
     our API, and never logged. If a future server flow needs one, it
     must verify it server-side (debug_token with the app secret,
     which lives only in Cloudflare env — never in this file).

   Config (set BEFORE this script loads, e.g. in the page <head>):
     window.RCR_FACEBOOK_CONFIG = {
       appId: "",            // Meta app ID (public identifier, not a secret)
       graphVersion: "v21.0",// match the version on the Meta app
       pages: { vitaNova: "" } // exact Vita Nova Page URL once Chris confirms it
     };
   Or call FacebookAlly.configure({...}) after load.
   ============================================================ */
(function () {
  "use strict";

  var SITE_ORIGIN = "https://rarecandyreserve.org";
  var SHARER = "https://www.facebook.com/sharer/sharer.php";
  var MARKETPLACE_CREATE = "https://www.facebook.com/marketplace/create/item";
  var MARKETPLACE_HOME = "https://www.facebook.com/marketplace/";

  var config = {
    appId: "",
    graphVersion: "v21.0",
    siteOrigin: SITE_ORIGIN,
    pages: {
      // Exact URLs already used across the site (site.js MUSIC_LINKS,
      // page footers). Do not invent variants.
      steadyHeart: { label: "A Steady Heart", url: "https://facebook.com/ASteadyheartmusic", blurb: "Ash's music Page" },
      rareCandyReserve: { label: "Rare Candy Reserve", url: "https://www.facebook.com/RareCandyReserve", blurb: "The shop Page" },
      // No Vita Nova Page URL exists anywhere in the site yet. Left
      // empty on purpose: the link renders only once Chris supplies
      // the exact URL via config. Never guess a handle.
      vitaNova: { label: "Vita Nova", url: "", blurb: "Vita Nova Records / Radio" }
    }
  };

  function configure(partial) {
    if (!partial || typeof partial !== "object") return config;
    if (typeof partial.appId === "string") config.appId = partial.appId.trim();
    if (typeof partial.graphVersion === "string" && /^v\d+\.\d+$/.test(partial.graphVersion)) {
      config.graphVersion = partial.graphVersion;
    }
    if (typeof partial.siteOrigin === "string" && /^https:\/\//.test(partial.siteOrigin)) {
      config.siteOrigin = partial.siteOrigin.replace(/\/+$/, "");
    }
    if (partial.pages && typeof partial.pages === "object") {
      Object.keys(partial.pages).forEach(function (key) {
        var incoming = partial.pages[key];
        if (!config.pages[key]) config.pages[key] = { label: key, url: "", blurb: "" };
        if (typeof incoming === "string") config.pages[key].url = incoming.trim();
        else if (incoming && typeof incoming === "object") {
          if (typeof incoming.url === "string") config.pages[key].url = incoming.url.trim();
          if (typeof incoming.label === "string") config.pages[key].label = incoming.label;
          if (typeof incoming.blurb === "string") config.pages[key].blurb = incoming.blurb;
        }
      });
    }
    return config;
  }
  if (typeof window !== "undefined" && window.RCR_FACEBOOK_CONFIG) {
    configure(window.RCR_FACEBOOK_CONFIG);
  }

  function loginConfigured() {
    return /^\d{5,}$/.test(config.appId || "");
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  /* ---------- URL building ---------- */

  // Accept an absolute https URL on our site (or facebook.com, for
  // sharing a Page) or a site-relative path; return an absolute URL,
  // or "" if it isn't shareable. Hash routes are kept:
  // community.html#/u/name is a real, shareable Heart Rise profile.
  function absoluteUrl(input) {
    var raw = String(input || "").trim();
    if (!raw) return "";
    if (/^https:\/\/(www\.)?(rarecandyreserve\.org|facebook\.com)\//i.test(raw)) return raw;
    if (/^https:\/\//i.test(raw)) return "";
    if (/^\//.test(raw)) return config.siteOrigin + raw;
    if (/^[a-z0-9._-]+\.html/i.test(raw)) return config.siteOrigin + "/" + raw;
    return "";
  }

  // Official share dialog. Only `u` is supported — Facebook reads the
  // title / description / image from the shared page's Open Graph
  // tags, so good OG tags on the target page are what make a share
  // look right (the old `quote` parameter is deprecated; not used).
  function shareUrl(input) {
    var url = absoluteUrl(input);
    if (!url) return "";
    return SHARER + "?u=" + encodeURIComponent(url);
  }

  function profileUrl(usernameOrId) {
    var who = String(usernameOrId || "").trim().replace(/^@/, "");
    if (!who) return config.siteOrigin + "/community.html";
    return config.siteOrigin + "/community.html#/u/" + encodeURIComponent(who);
  }
  function listingUrl(idOrSlug) {
    var id = String(idOrSlug || "").trim();
    if (!id) return config.siteOrigin + "/shop.html";
    return config.siteOrigin + "/community.html#/listing/" + encodeURIComponent(id);
  }
  function musicUrl(track) {
    var t = String(track || "").trim();
    return config.siteOrigin + "/music.html" + (t ? "#track=" + encodeURIComponent(t) : "");
  }

  // Open Facebook's share dialog. Call ONLY from a member's tap.
  // Returns the share URL ("" if the target wasn't shareable).
  function share(input) {
    var href = shareUrl(typeof input === "string" ? input : (input && input.url));
    if (!href) return "";
    var win = window.open(href, "rcr-fb-share", "noopener,width=640,height=560");
    if (!win) window.location.href = href; // popup blocked: same-tab fallback
    return href;
  }
  function shareProfile(usernameOrId) { return share(profileUrl(usernameOrId)); }
  function shareListing(idOrSlug) { return share(listingUrl(idOrSlug)); }
  function shareMusic(track) { return share(musicUrl(track)); }

  /* ---------- Rendering helpers ---------- */

  var FB_F =
    '<svg class="fba-f" viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">' +
    '<path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>';

  function el(target) {
    if (!target) return null;
    return typeof target === "string" ? document.querySelector(target) : target;
  }

  var SHARE_LABELS = {
    profile: "Share my Heart Rise profile on Facebook",
    listing: "Share this listing on Facebook",
    music: "Share this music on Facebook",
    page: "Share on Facebook"
  };

  // renderShareButton(mount, { kind, url, username, listingId, track, label })
  function renderShareButton(target, opts) {
    var mount = el(target);
    if (!mount) return null;
    opts = opts || {};
    var kind = SHARE_LABELS[opts.kind] ? opts.kind : "page";
    var targetUrl = opts.url ||
      (kind === "profile" ? profileUrl(opts.username) :
       kind === "listing" ? listingUrl(opts.listingId) :
       kind === "music" ? musicUrl(opts.track) : window.location.href);
    var href = shareUrl(targetUrl);
    var label = opts.label || SHARE_LABELS[kind];
    mount.innerHTML =
      '<a class="fba-btn fba-btn-share" href="' + esc(href) + '" target="_blank" rel="noopener">' +
      FB_F + "<span>" + esc(label) + "</span></a>" +
      '<p class="fba-note">Opens Facebook\'s own share dialog — you review and post it yourself. ' +
      "Heart Rise works with Facebook; nothing is posted for you.</p>";
    return mount.querySelector("a");
  }

  // renderPageLinks(mount) — our official Pages. Pages with no
  // confirmed URL (Vita Nova until Chris supplies it) are skipped,
  // never guessed.
  function renderPageLinks(target) {
    var mount = el(target);
    if (!mount) return null;
    var items = Object.keys(config.pages).map(function (key) { return config.pages[key]; })
      .filter(function (p) { return /^https:\/\/(www\.)?facebook\.com\//.test(p.url || ""); });
    mount.innerHTML =
      '<div class="fba-card fba-pages">' +
      "<h3>" + FB_F + " Find us on Facebook</h3>" +
      "<p>Heart Rise and Rare Candy Reserve work with Facebook — follow the Pages for " +
      "drops, live shows, and shop news, and share your profile, listings, and music back to your timeline.</p>" +
      '<ul class="fba-page-list">' +
      items.map(function (p) {
        return '<li><a href="' + esc(p.url) + '" target="_blank" rel="noopener">' +
          "<strong>" + esc(p.label) + "</strong>" +
          (p.blurb ? ' <span class="fba-blurb">' + esc(p.blurb) + "</span>" : "") +
          "</a></li>";
      }).join("") +
      "</ul></div>";
    return mount;
  }

  // The positioning banner. Copy is Chris's line: ally, not competitor.
  function renderAllyBanner(target) {
    var mount = el(target);
    if (!mount) return null;
    mount.innerHTML =
      '<div class="fba-card fba-banner">' +
      "<h3>Heart Rise works with Facebook</h3>" +
      "<p>We're an ally of Facebook, not a competitor. Keep your friends, Pages, and " +
      "Marketplace right where they are — Heart Rise just gives your profile, your shop, " +
      "and your music a home of their own, with one-tap sharing back to Facebook whenever " +
      "you choose. Nothing is ever posted, liked, or messaged for you.</p>" +
      "</div>";
    return mount;
  }

  /* ---------- Facebook Login (SDK, lazy, graceful) ---------- */

  var sdkPromise = null;
  function loadSdk() {
    if (!loginConfigured()) {
      return Promise.resolve({ ok: false, reason: "app_id_unset" });
    }
    if (window.FB) return Promise.resolve({ ok: true });
    if (sdkPromise) return sdkPromise;
    sdkPromise = new Promise(function (resolve) {
      window.fbAsyncInit = function () {
        window.FB.init({
          appId: config.appId,
          cookie: false,       // we do not need FB cookies on our domain
          xfbml: false,        // no social plugins auto-parsing the page
          version: config.graphVersion
        });
        resolve({ ok: true });
      };
      var s = document.createElement("script");
      s.id = "facebook-jssdk";
      s.async = true;
      s.defer = true;
      s.crossOrigin = "anonymous";
      s.src = "https://connect.facebook.net/en_US/sdk.js";
      s.onerror = function () { sdkPromise = null; resolve({ ok: false, reason: "sdk_load_failed" }); };
      document.head.appendChild(s);
    });
    return sdkPromise;
  }

  // login({ scope }) — scope defaults to the minimum. Request
  // "user_friends" only from the explicit friends-import tap, never
  // bundled into plain sign-in. Resolves { ok, status, authResponse? }
  // — the caller decides what to do; the token is not stored here.
  function login(opts) {
    opts = opts || {};
    var scope = opts.scope || "public_profile,email";
    return loadSdk().then(function (loaded) {
      if (!loaded.ok) return { ok: false, reason: loaded.reason, status: "not_configured" };
      return new Promise(function (resolve) {
        window.FB.login(function (response) {
          if (response && response.status === "connected" && response.authResponse) {
            resolve({ ok: true, status: "connected", authResponse: response.authResponse });
          } else {
            resolve({ ok: false, status: (response && response.status) || "unknown" });
          }
        }, { scope: scope });
      });
    });
  }

  // renderLoginButton(mount, { onLogin }) — with no App ID this is a
  // calm disabled state; share/Page links elsewhere keep working.
  function renderLoginButton(target, opts) {
    var mount = el(target);
    if (!mount) return null;
    opts = opts || {};
    if (!loginConfigured()) {
      mount.innerHTML =
        '<button type="button" class="fba-btn fba-btn-login" disabled aria-disabled="true">' +
        FB_F + "<span>Continue with Facebook — coming soon</span></button>" +
        '<p class="fba-note">Facebook sign-in switches on once our Meta app is approved. ' +
        "Sharing to Facebook and our Page links already work — Heart Rise works with Facebook.</p>";
      return mount.querySelector("button");
    }
    mount.innerHTML =
      '<button type="button" class="fba-btn fba-btn-login">' + FB_F +
      "<span>Continue with Facebook</span></button>" +
      '<p class="fba-note">Uses Facebook\'s official login. We only ask for your public ' +
      "profile and email, and we never post anything for you.</p>" +
      '<p class="fba-status" role="status" aria-live="polite"></p>';
    var btn = mount.querySelector("button");
    var status = mount.querySelector(".fba-status");
    btn.addEventListener("click", function () {
      btn.disabled = true;
      status.textContent = "Opening Facebook…";
      login({ scope: opts.scope }).then(function (result) {
        btn.disabled = false;
        if (result.ok) {
          status.textContent = "Connected with Facebook. Welcome to Heart Rise!";
          if (typeof opts.onLogin === "function") opts.onLogin(result);
        } else if (result.reason === "app_id_unset") {
          status.textContent = "Facebook sign-in isn't switched on yet.";
        } else {
          status.textContent = "Facebook sign-in was cancelled — no worries, your Heart Rise account works as-is.";
        }
      });
    });
    return btn;
  }

  /* ---------- Friends / Top Friends import (Graph API limits) ----------
     Honest limits, shown to the member in the UI:
     - /me/friends with the user_friends permission returns ONLY
       friends who also use THIS app and granted the same permission.
       It is not, and cannot be, the member's full Facebook friend
       list. There is no API for that, and scraping one would violate
       Facebook's terms — we don't.
     - So this import finds "friends already on Heart Rise" and lets
       the member pick who goes in their Top Friends, one tap each.
       Nobody is added automatically.                          */

  function getAppFriends() {
    return login({ scope: "public_profile,user_friends" }).then(function (result) {
      if (!result.ok) return { ok: false, reason: result.reason || result.status, friends: [] };
      return new Promise(function (resolve) {
        window.FB.api("/me/friends", { fields: "id,name,picture{url}", limit: 100 }, function (response) {
          if (!response || response.error) {
            resolve({ ok: false, reason: "graph_error", friends: [] });
            return;
          }
          var friends = (response.data || []).map(function (f) {
            return {
              facebookId: String(f.id || ""),
              name: String(f.name || ""),
              pictureUrl: (f.picture && f.picture.data && f.picture.data.url) || ""
            };
          });
          resolve({
            ok: true,
            friends: friends,
            totalCount: (response.summary && response.summary.total_count) || friends.length
          });
        });
      });
    });
  }

  // renderFriendsImport(mount, { onPick(friend) })
  function renderFriendsImport(target, opts) {
    var mount = el(target);
    if (!mount) return null;
    opts = opts || {};
    mount.innerHTML =
      '<div class="fba-card fba-friends">' +
      "<h3>Find Facebook friends on Heart Rise</h3>" +
      "<p>Facebook only lets an app see friends who <strong>also use that app</strong> and " +
      "agreed to share their friend list with it — so this finds friends who are already " +
      "on Heart Rise. It can't (and we won't) pull your whole Facebook friend list.</p>" +
      (loginConfigured()
        ? '<button type="button" class="fba-btn fba-btn-login">' + FB_F +
          "<span>Find my friends with Facebook</span></button>"
        : '<button type="button" class="fba-btn fba-btn-login" disabled aria-disabled="true">' + FB_F +
          "<span>Find my friends — coming soon</span></button>" +
          '<p class="fba-note">Switches on with Facebook sign-in. Until then, share your ' +
          "profile link on Facebook and friends can find you here.</p>") +
      '<p class="fba-status" role="status" aria-live="polite"></p>' +
      '<ul class="fba-friend-list"></ul></div>';
    var btn = mount.querySelector("button");
    if (!btn || btn.disabled) return mount;
    var status = mount.querySelector(".fba-status");
    var list = mount.querySelector(".fba-friend-list");
    btn.addEventListener("click", function () {
      btn.disabled = true;
      status.textContent = "Asking Facebook which of your friends are on Heart Rise…";
      getAppFriends().then(function (result) {
        btn.disabled = false;
        if (!result.ok) {
          status.textContent = "That didn't go through — nothing was changed. Try again whenever.";
          return;
        }
        if (!result.friends.length) {
          status.textContent = "No Facebook friends on Heart Rise yet. Share your profile " +
            "on Facebook and they'll show up here once they join.";
          list.innerHTML = "";
          return;
        }
        status.textContent = result.friends.length + " friend(s) already on Heart Rise. " +
          "Tap to add someone to your Top Friends — nobody is added automatically.";
        list.innerHTML = result.friends.map(function (f, i) {
          return "<li>" +
            (f.pictureUrl ? '<img class="fba-avatar" src="' + esc(f.pictureUrl) + '" alt="" width="40" height="40">' : "") +
            "<span>" + esc(f.name) + "</span>" +
            '<button type="button" class="fba-btn fba-btn-small" data-fba-pick="' + i + '">Add to Top Friends</button></li>';
        }).join("");
        list.querySelectorAll("[data-fba-pick]").forEach(function (pickBtn) {
          pickBtn.addEventListener("click", function () {
            var friend = result.friends[Number(pickBtn.getAttribute("data-fba-pick"))];
            pickBtn.disabled = true;
            pickBtn.textContent = "Adding…";
            var done = function (ok) {
              pickBtn.textContent = ok ? "In your Top Friends ✓" : "Try again";
              pickBtn.disabled = !!ok;
            };
            if (typeof opts.onPick === "function") {
              Promise.resolve(opts.onPick(friend)).then(function () { done(true); }, function () { done(false); });
            } else done(true);
          });
        });
      });
    });
    return mount;
  }

  /* ---------- Marketplace cross-post helper (manual, ToS-safe) ---------- */

  function money(v) {
    var n = Number(v);
    return isFinite(n) && n > 0 ? "$" + n.toFixed(2) : "";
  }

  // The exact text a seller pastes into Marketplace. Their words,
  // their price — we only assemble what they already wrote here.
  function buildListingText(listing) {
    listing = listing || {};
    var lines = [];
    if (listing.title) lines.push(String(listing.title).trim());
    var price = money(listing.price);
    if (price) lines.push(price + (listing.shipping ? " + shipping" : ""));
    if (listing.condition) lines.push("Condition: " + String(listing.condition).trim());
    if (listing.description) lines.push("", String(listing.description).trim());
    var url = listing.url ? absoluteUrl(listing.url) : (listing.id ? listingUrl(listing.id) : "");
    if (url) lines.push("", "See it on Rare Candy Reserve (works with Facebook): " + url);
    return lines.join("\n");
  }

  function copyText(text, statusEl) {
    function done(ok) {
      if (statusEl) statusEl.textContent = ok ? "Copied — paste it into Marketplace." :
        "Copy didn't work here — long-press / select the text to copy it by hand.";
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
    } else done(false);
  }

  // renderMarketplaceHelper(mount, listing)
  // listing: { id, title, price, shipping, condition, category,
  //            description, url, photos: [url, ...] }
  function renderMarketplaceHelper(target, listing) {
    var mount = el(target);
    if (!mount) return null;
    listing = listing || {};
    // Photos may live on the images CDN, so they get their own
    // https-or-relative check (share targets stay site-only above).
    var photos = (listing.photos || []).map(function (p) {
      var raw = String(p || "").trim();
      if (/^https:\/\//i.test(raw)) return raw;
      if (/^\//.test(raw)) return config.siteOrigin + raw;
      return "";
    }).filter(Boolean).slice(0, 10);
    var fullText = buildListingText(listing);
    mount.innerHTML =
      '<div class="fba-card fba-marketplace">' +
      "<h3>Also list it on Facebook Marketplace</h3>" +
      "<p>Heart Rise works with Facebook, so cross-posting is easy — and it's done by " +
      "<strong>you</strong>, in Marketplace's own flow. Facebook doesn't offer an API to " +
      "create a personal Marketplace listing, so we prep everything and you tap Publish. " +
      "No bots, no auto-posting, nothing against Facebook's rules.</p>" +
      '<ol class="fba-checklist">' +
      "<li><strong>Save your photos</strong> (" + photos.length + " ready below) — Marketplace needs the files uploaded there.</li>" +
      "<li><strong>Copy the listing text</strong> with the button below.</li>" +
      "<li><strong>Open Marketplace</strong>, paste, set price" +
      (money(listing.price) ? " (" + esc(money(listing.price)) + ")" : "") +
      (listing.category ? ", category (" + esc(listing.category) + ")" : "") +
      (listing.condition ? ", condition (" + esc(listing.condition) + ")" : "") +
      ", and your pickup / shipping choice.</li>" +
      "<li><strong>Review and tap Publish</strong> — you're in control the whole way.</li>" +
      "</ol>" +
      (photos.length
        ? '<div class="fba-photos">' + photos.map(function (src, i) {
            return '<a href="' + esc(src) + '" target="_blank" rel="noopener" download>' +
              '<img src="' + esc(src) + '" alt="Listing photo ' + (i + 1) + ' — tap to save" loading="lazy"></a>';
          }).join("") + "</div>" +
          '<p class="fba-note">Tap each photo to open / save it, then upload them in Marketplace in the same order.</p>'
        : '<p class="fba-note">Add photos to your Heart Rise listing first — Marketplace listings need at least one.</p>') +
      '<label class="fba-label" for="fba-listing-text">Listing text (edit before copying if you like)</label>' +
      '<textarea id="fba-listing-text" class="fba-textarea" rows="8">' + esc(fullText) + "</textarea>" +
      '<div class="fba-row">' +
      '<button type="button" class="fba-btn" data-fba-copy>Copy listing text</button>' +
      '<a class="fba-btn fba-btn-share" href="' + MARKETPLACE_CREATE + '" target="_blank" rel="noopener">' +
      FB_F + "<span>Open Marketplace — create listing</span></a>" +
      "</div>" +
      '<p class="fba-status" role="status" aria-live="polite"></p>' +
      '<p class="fba-note">Sold it here first? Mark it sold on Marketplace too (and the other ' +
      'way around) so nobody buys a ghost. <a href="' + MARKETPLACE_HOME + '" target="_blank" rel="noopener">Open Marketplace</a></p>' +
      "</div>";
    var status = mount.querySelector(".fba-status");
    mount.querySelector("[data-fba-copy]").addEventListener("click", function () {
      copyText(mount.querySelector(".fba-textarea").value, status);
    });
    return mount;
  }

  /* ---------- Cross-post draft queue (our API, drafts only) ----------
     Queuing a draft saves the seller's own text on OUR site so they
     can finish the manual Marketplace step later. It never posts to
     Facebook and never carries a Facebook token. */

  function queueCrossPostDraft(draft) {
    return fetch("/api/facebook-share", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(Object.assign({ action: "queue_draft" }, draft || {}))
    }).then(function (r) { return r.json(); });
  }
  function listCrossPostDrafts(deviceId) {
    return fetch("/api/facebook-share?action=queue&device_id=" + encodeURIComponent(deviceId || ""))
      .then(function (r) { return r.json(); });
  }

  /* ---------- Auto-init from data attributes ----------
     <div data-fb-ally="banner"></div>
     <div data-fb-ally="pages"></div>
     <div data-fb-ally="login"></div>
     <div data-fb-ally="friends"></div>
     <div data-fb-ally="share" data-fb-kind="profile" data-fb-username="ash"></div>
     Marketplace needs listing data, so it is JS-only:
       FacebookAlly.renderMarketplaceHelper("#mount", listing)   */
  function autoInit(root) {
    (root || document).querySelectorAll("[data-fb-ally]").forEach(function (mount) {
      if (mount.getAttribute("data-fb-ally-done")) return;
      mount.setAttribute("data-fb-ally-done", "1");
      var kind = mount.getAttribute("data-fb-ally");
      if (kind === "banner") renderAllyBanner(mount);
      else if (kind === "pages") renderPageLinks(mount);
      else if (kind === "login") renderLoginButton(mount);
      else if (kind === "friends") renderFriendsImport(mount);
      else if (kind === "share") {
        renderShareButton(mount, {
          kind: mount.getAttribute("data-fb-kind") || "page",
          url: mount.getAttribute("data-fb-url") || "",
          username: mount.getAttribute("data-fb-username") || "",
          listingId: mount.getAttribute("data-fb-listing") || "",
          track: mount.getAttribute("data-fb-track") || "",
          label: mount.getAttribute("data-fb-label") || ""
        });
      }
    });
  }

  var api = {
    configure: configure,
    config: function () { return JSON.parse(JSON.stringify(config)); },
    loginConfigured: loginConfigured,
    shareUrl: shareUrl,
    profileUrl: profileUrl,
    listingUrl: listingUrl,
    musicUrl: musicUrl,
    share: share,
    shareProfile: shareProfile,
    shareListing: shareListing,
    shareMusic: shareMusic,
    renderShareButton: renderShareButton,
    renderPageLinks: renderPageLinks,
    renderAllyBanner: renderAllyBanner,
    renderLoginButton: renderLoginButton,
    renderFriendsImport: renderFriendsImport,
    renderMarketplaceHelper: renderMarketplaceHelper,
    buildListingText: buildListingText,
    login: login,
    getAppFriends: getAppFriends,
    queueCrossPostDraft: queueCrossPostDraft,
    listCrossPostDrafts: listCrossPostDrafts,
    autoInit: autoInit,
    MARKETPLACE_CREATE: MARKETPLACE_CREATE
  };

  if (typeof window !== "undefined") {
    window.FacebookAlly = api;
    window.RCRFacebookAlly = api;
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () { autoInit(); });
    } else autoInit();
  }
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
