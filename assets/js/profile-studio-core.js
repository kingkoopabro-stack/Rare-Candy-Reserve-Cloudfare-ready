/* Profile Studio core — pure logic, shared by page + tests. No DOM. */
(function (root, factory) { if (typeof module === "object" && module.exports) module.exports = factory(); else root.ProfileStudioCore = factory(); })(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var GB = 1024 * 1024 * 1024;
  var CREATOR_QUOTA = 10 * GB, BUYER_QUOTA = 8 * GB, ADULT_LOCK_MS = 90 * 24 * 3600 * 1000;

  var BLOCKS = {
    header:   { label: "Header banner", icon: "▭" },
    navmenu:  { label: "Menu links", icon: "☰" },
    about:    { label: "About me", icon: "✎" },
    posts:    { label: "Posts feed", icon: "▤" },
    gallery:  { label: "Photo gallery", icon: "▦" },
    catalogue:{ label: "Catalogue", icon: "▧" },
    shop:     { label: "Shop / sales", icon: "⬢" },
    stream:   { label: "Stream player", icon: "▶" },
    schedule: { label: "Stream schedule", icon: "◷" },
    music:    { label: "Music player", icon: "♪" },
    friends:  { label: "Friends", icon: "♥" },
    comments: { label: "Comments wall", icon: "✉" },
    gif:      { label: "GIF strip", icon: "✦" },
    links:    { label: "Link buttons", icon: "↗" },
    ppv:      { label: "Pay-per-view shelf", icon: "🔒" }
  };

  /* Presets = real starting pages with placeholder content, not name blocks. */
  var PRESETS = {
    website: { label: "Website", blurb: "Menu up top, pages like a real site", color: "#7c5cff",
      blocks: ["header","navmenu","about","gallery","shop","links","comments"],
      menu: ["Home","About Us","Our Sales","All Inventory","Contact Us"],
      placeholders: { header:"Your banner image", about:"Welcome! Tell visitors who you are and what you make.", gallery:"Product / work photos", shop:"Featured items for sale" } },
    social: { label: "Social", blurb: "Classic profile: posts, friends, comments", color: "#ff5c8a",
      blocks: ["header","about","posts","gallery","friends","comments","gif"],
      menu: ["Posts","Photos","Friends","About"],
      placeholders: { header:"Cover photo", about:"A little about me…", posts:"Your latest posts show here", gallery:"Your photos" } },
    streaming: { label: "Streaming", blurb: "Player first, schedule + clips", color: "#22c3aa",
      blocks: ["header","stream","schedule","posts","links","comments"],
      menu: ["Watch","Schedule","Clips","About"],
      placeholders: { header:"Channel banner", stream:"Live player / latest VOD", schedule:"Mon/Wed/Fri 8pm ET" } },
    merchant: { label: "Merchant", blurb: "Storefront: catalogue, sales, contact", color: "#ffb020",
      blocks: ["header","navmenu","catalogue","shop","about","links","comments"],
      menu: ["Home","Catalogue","Our Sales","All Inventory","Contact Us"],
      placeholders: { header:"Shop banner", catalogue:"Tap a category — catalogue opens as an overlay", shop:"Best sellers", about:"Shipping, returns, custom orders" } },
    adult: { label: "Adult creator 18+", blurb: "ID-verified viewers only, catalogues + PPV", color: "#ff3860",
      blocks: ["header","about","catalogue","ppv","gallery","links"],
      menu: ["Catalogues","PPV","Samples","About"],
      placeholders: { header:"Creator banner (keep it tasteful here)", catalogue:"Censored samples — full set unlocks on purchase", ppv:"Single pics/videos, pay per view", gallery:"Free preview pics (blurred until unlocked)" } }
  };

  function defaultSettings() {
    return {
      preset: "social", mode: "dragdrop",
      header: { placement: "top", height: 180, image: "" },
      gif: { placement: "below-header", image: "" },
      pfp: { size: 112, placement: "overlap-left", shape: "circle", frame: true, frameColor: "#ff5c8a" },
      buttons: { hideDefault: false, style: "pill", menuAsImages: false },
      privacy: { posts: "public", gallery: "public", friendsList: "friends", comments: "public", activity: "friends" },
      creator: { blurPreviews: true, paywallFriends: false, adultEnabled: false, adultEnabledAt: 0 },
      background: "", accent: "#ff5c8a", customCss: "", customHtml: ""
    };
  }
  function presetLayout(name) {
    var p = PRESETS[name] || PRESETS.social;
    return { preset: name in PRESETS ? name : "social",
      blocks: p.blocks.map(function (t, i) { return { id: t + "-" + i, type: t, visible: true, audience: "public", blurred: t === "gallery" && name === "adult", paywalled: t === "ppv" }; }),
      menu: p.menu.slice() };
  }
  function moveBlock(blocks, from, to) {
    var out = blocks.slice();
    if (from < 0 || from >= out.length || to < 0 || to >= out.length || from === to) return out;
    var item = out.splice(from, 1)[0]; out.splice(to, 0, item); return out;
  }
  /* viewer: {isOwner,isFriend,isFollower,ageVerified,hasPaid} block:{audience,blurred,paywalled}
     Followers see posts/page only — never friends list, comments-to-others, activity. */
  function canView(block, viewer, settings) {
    viewer = viewer || {}; settings = settings || defaultSettings();
    if (viewer.isOwner) return { view: true, blurred: false, reason: "owner" };
    if (settings.creator.adultEnabled && !viewer.ageVerified) return { view: false, blurred: true, reason: "id-required" };
    var aud = block.audience || "public";
    if (aud === "friends" && !viewer.isFriend) return { view: false, blurred: true, reason: "friends-only" };
    if (aud === "followers" && !(viewer.isFollower || viewer.isFriend)) return { view: false, blurred: true, reason: "followers-only" };
    if ((block.paywalled || (settings.creator.paywallFriends && viewer.isFriend && block.type === "gallery")) && !viewer.hasPaid)
      return { view: true, blurred: true, reason: "paywall" };
    if (block.blurred && settings.creator.blurPreviews && !viewer.hasPaid) return { view: true, blurred: true, reason: "blurred-preview" };
    return { view: true, blurred: false, reason: "ok" };
  }
  function followerCanSee(what) { return ["posts","page","gallery-public","catalogue-samples"].indexOf(what) >= 0; }

  function adultLockState(settings, now) {
    var c = settings.creator;
    if (!c.adultEnabled) return { enabled: false, canDisable: true, unlockAt: 0, daysLeft: 0 };
    var unlockAt = (c.adultEnabledAt || 0) + ADULT_LOCK_MS;
    return { enabled: true, canDisable: now >= unlockAt, unlockAt: unlockAt,
      daysLeft: Math.max(0, Math.ceil((unlockAt - now) / 86400000)) };
  }
  function quotaCheck(usedBytes, addBytes, kind) {
    var quota = kind === "buyer" ? BUYER_QUOTA : CREATOR_QUOTA;
    return { ok: usedBytes + addBytes <= quota, quota: quota, used: usedBytes,
      remaining: Math.max(0, quota - usedBytes), pct: Math.min(100, Math.round(100 * usedBytes / quota)) };
  }
  /* Catalogue item: 10–40 pics, 5–10 videos. Samples = censored subset. */
  function validateCatalogue(item) {
    var errs = [], pics = item.pics || 0, vids = item.videos || 0;
    if (!String(item.title || "").trim()) errs.push("Give the catalogue a title.");
    if (pics < 10 || pics > 40) errs.push("Catalogues hold 10–40 pictures (you have " + pics + ").");
    if (vids < 5 || vids > 10) errs.push("Catalogues hold 5–10 videos (you have " + vids + ").");
    if (!(item.priceCents > 0)) errs.push("Set a price.");
    return { ok: errs.length === 0, errors: errs };
  }
  function samplePicks(total, n) { /* evenly-spaced censored sample indexes */
    n = Math.min(n || 4, total); var out = [];
    for (var i = 0; i < n; i++) out.push(Math.floor(i * total / n));
    return out;
  }
  /* Watermark plan: repeating diagonal buyer tag in edge bands + corners,
     center kept clear so it never covers the subject; cropping it out
     would cut the picture apart. Rendered server-side on purchase. */
  function watermarkPlan(buyerTag, w, h) {
    var marks = [], rows = [0.08, 0.30, 0.70, 0.92]; /* avoid 0.38–0.62 center band */
    rows.forEach(function (ry, r) {
      for (var i = 0; i < 3; i++) marks.push({ text: buyerTag, x: Math.round(w * (0.16 + i * 0.34 + (r % 2) * 0.08)), y: Math.round(h * ry), angle: -24, opacity: 0.32, size: Math.max(13, Math.round(w / 42)) });
    });
    return { marks: marks, centerClear: [0.38, 0.62], note: "Edge-band diagonal repeat; center subject area untouched." };
  }
  function sanitizeCss(css) {
    return String(css || "").replace(/@import[^;]+;/gi, "").replace(/url\s*\([^)]*\)/gi, "")
      .replace(/expression\s*\([^)]*\)/gi, "").replace(/javascript:/gi, "")
      .replace(/position\s*:\s*fixed/gi, "position:absolute").slice(0, 8000);
  }
  function sanitizeHtml(html) {
    return String(html || "").replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
      .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, "$1=$2#$2").slice(0, 12000);
  }
  var REFERENCE = [
    ["Page background", "body{background:#14101f}  — or use the Background box in settings"],
    ["Header banner", ".ps-header{height:220px;border-radius:18px}"],
    ["Profile picture", ".ps-pfp{border:4px solid #ff5c8a;border-radius:50%}"],
    ["Name / bio", ".ps-name{color:#fff;font-size:28px} .ps-bio{color:#cfc8ff}"],
    ["Menu buttons", ".ps-menu a{background:#241b3a;color:#fff;border-radius:999px;padding:8px 16px}"],
    ["Hide a button", ".ps-btn-follow{display:none}"],
    ["Section boxes", ".ps-block{background:#1d1730;border:1px solid #3a2d5e;border-radius:16px;padding:16px}"],
    ["Gallery grid", ".ps-gallery{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}"],
    ["Blurred preview", ".ps-blurred img{filter:blur(18px)}"],
    ["Link in custom HTML", "<a href=\"https://example.com\">My shop</a>"],
    ["Image in custom HTML", "<img src=\"PASTE-IMAGE-URL\" alt=\"\">"],
    ["Heading in custom HTML", "<h2>Welcome!</h2><p>Text here.</p>"]
  ];
  return { GB: GB, CREATOR_QUOTA: CREATOR_QUOTA, BUYER_QUOTA: BUYER_QUOTA, ADULT_LOCK_MS: ADULT_LOCK_MS,
    BLOCKS: BLOCKS, PRESETS: PRESETS, REFERENCE: REFERENCE, defaultSettings: defaultSettings,
    presetLayout: presetLayout, moveBlock: moveBlock, canView: canView, followerCanSee: followerCanSee,
    adultLockState: adultLockState, quotaCheck: quotaCheck, validateCatalogue: validateCatalogue,
    samplePicks: samplePicks, watermarkPlan: watermarkPlan, sanitizeCss: sanitizeCss, sanitizeHtml: sanitizeHtml };
});
