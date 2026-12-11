/* Profile Studio UI — Wix-style: top bar, left rail, canvas, inspector.
   Drag = Pointer Events + touch-action:none (works mouse + touch).
   Saves to /api/profile-studio when signed in; local draft always kept. */
(function () {
  "use strict";
  var C = window.ProfileStudioCore;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var deviceId = ""; try { deviceId = localStorage.getItem("dwc-device-id") || ""; } catch (e) {}

  var state = { settings: C.defaultSettings(), layout: C.presetLayout("social"), panel: "presets", selected: null, menuLinks: [], catalogues: [], purchases: [], storageUsed: 0, buyerUsed: 0 };
  try { var saved = JSON.parse(localStorage.getItem("ps-draft") || "null"); if (saved && saved.settings) state = Object.assign(state, saved); } catch (e) {}
  var history = [], future = [];
  function snapshot() { history.push(JSON.stringify({ settings: state.settings, layout: state.layout, menuLinks: state.menuLinks })); if (history.length > 40) history.shift(); future = []; }
  function restore(json) { var s = JSON.parse(json); state.settings = s.settings; state.layout = s.layout; state.menuLinks = s.menuLinks || []; renderAll(); }
  function persist() { try { localStorage.setItem("ps-draft", JSON.stringify({ settings: state.settings, layout: state.layout, menuLinks: state.menuLinks })); } catch (e) {} }
  function status(msg) { $("#ps-status").textContent = msg; }

  /* ---------- canvas preview: the profile as visitors see it ---------- */
  function blockBody(b) {
    var p = (C.PRESETS[state.layout.preset] || {}).placeholders || {};
    if (b.type === "gallery" || b.type === "catalogue" || b.type === "ppv" || b.type === "shop")
      return '<div class="ps-ph">' + [1,2,3,4,5,6].map(function (i) {
        return "<div>" + esc(p[b.type] ? p[b.type].split("—")[0] : C.BLOCKS[b.type].label) + " " + i +
          (b.paywalled ? '<span class="ps-lock">🔒 PPV</span>' : b.blurred ? '<span class="ps-lock">blurred</span>' : "") + "</div>";
      }).join("") + "</div>" + (b.type === "catalogue" ? '<p class="ps-note">Samples are censored — full set (10–40 pics, 5–10 videos) unlocks on purchase.</p>' : "");
    if (b.type === "stream") return '<div class="ps-ph"><div style="grid-column:1/-1;aspect-ratio:16/9">▶ ' + esc(p.stream || "Stream player") + "</div></div>";
    if (b.type === "navmenu") return menuHtml();
    if (b.type === "links") return '<div class="ps-actions" style="padding:0">' + ["Shop","Music","Socials"].map(function (l) { return '<button class="ps-btn">' + l + " ↗</button>"; }).join("") + "</div>";
    if (b.type === "friends") return '<div class="ps-ph">' + ["♥","♥","♥"].map(function (h) { return "<div>" + h + " friend</div>"; }).join("") + "</div>";
    if (b.type === "gif") return '<div class="ps-gif">✦ your GIF here ✦</div>';
    return '<p class="ps-note">' + esc(p[b.type] || (C.BLOCKS[b.type].label + " content shows here.")) + "</p>";
  }
  function menuHtml() {
    var items = state.layout.menu.map(function (m) { return { label: m, target: /catalogue|inventory|sales/i.test(m) ? "overlay:catalogue" : "" }; }).concat(state.menuLinks);
    return '<nav class="ps-menu">' + items.map(function (m, i) {
      return state.settings.buttons.menuAsImages
        ? '<a data-menu="' + i + '" title="' + esc(m.label) + '"><img alt="' + esc(m.label) + '" src="data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="38"><rect width="120" height="38" rx="10" fill="#45307a"/><text x="60" y="24" fill="#fff" font-size="13" text-anchor="middle">' + m.label + "</text></svg>") + '"></a>'
        : '<a data-menu="' + i + '">' + esc(m.label) + "</a>";
    }).join("") + "</nav>";
  }
  function renderPreview() {
    var s = state.settings, adult = s.creator.adultEnabled;
    var menuItems = state.layout.menu.concat(state.menuLinks.map(function (m) { return m.label; }));
    var html = "";
    if (s.header.placement !== "hidden")
      html += '<div class="ps-header" style="height:' + s.header.height + "px" + (s.header.image ? ";background-image:url(" + esc(s.header.image) + ")" : "") + '">' +
        (adult ? '<span class="ps-18">18+</span>' : "") + "</div>";
    if (s.gif.placement === "below-header") html += s.gif.image ? '<img class="ps-gif" style="width:calc(100% - 32px);object-fit:cover" src="' + esc(s.gif.image) + '" alt="">' : '<div class="ps-gif">✦ GIF strip ✦</div>';
    var pfpStyle = "width:" + s.pfp.size + "px;height:" + s.pfp.size + "px;border-color:" + esc(s.pfp.frameColor);
    html += '<div class="ps-idrow" style="' + (s.pfp.placement === "overlap-center" ? "flex-direction:column;align-items:center;text-align:center" : s.pfp.placement === "below-left" ? "margin-top:12px" : "") + '">' +
      '<div class="ps-pfp ' + s.pfp.shape + (s.pfp.frame ? "" : " noframe") + '" style="' + pfpStyle + '">♥</div>' +
      '<div><p class="ps-name">Your Name ' + (adult ? '<span class="ps-18" style="position:static">18+</span>' : "") + '</p><p class="ps-bio">@username · ' + esc(C.PRESETS[state.layout.preset].label) + " profile · bio goes here</p></div></div>";
    if (!s.buttons.hideDefault)
      html += '<div class="ps-actions"><button class="ps-btn ps-btn-follow" id="pv-follow">＋ Follow</button><button class="ps-btn">Add friend</button><button class="ps-btn">✉ Message</button></div>';
    html += menuHtml();
    if (s.customHtml) html += '<div class="ps-block" style="margin:12px">' + C.sanitizeHtml(s.customHtml) + "</div>";
    html += '<div class="ps-blocks">' + state.layout.blocks.filter(function (b) { return b.visible; }).map(function (b) {
      var idx = state.layout.blocks.indexOf(b);
      var view = C.canView(b, { isFollower: true, ageVerified: true }, s);
      return '<section class="ps-block' + (view.blurred ? " ps-blurred" : "") + '" data-block="' + idx + '">' +
        '<span class="grip" data-grip="' + idx + '" title="Drag to move">⠿</span><h4>' + C.BLOCKS[b.type].icon + " " + C.BLOCKS[b.type].label + "</h4>" +
        blockBody(b) +
        '<div class="tools">' + ["public","followers","friends"].map(function (a) {
          return '<button class="ps-chip' + (b.audience === a ? " on" : "") + '" data-aud="' + idx + ":" + a + '">' + a + "</button>";
        }).join("") +
        '<button class="ps-chip' + (b.blurred ? " on" : "") + '" data-blur="' + idx + '">blur</button>' +
        '<button class="ps-chip' + (b.paywalled ? " on" : "") + '" data-pay="' + idx + '">paywall</button>' +
        '<button class="ps-chip" data-del="' + idx + '">✕ remove</button></div></section>';
    }).join("") + "</div>";
    $("#ps-preview").innerHTML = html;
    var styleEl = document.getElementById("ps-custom-css") || document.createElement("style");
    styleEl.id = "ps-custom-css"; styleEl.textContent = C.sanitizeCss(s.customCss); document.head.appendChild(styleEl);
    wireCanvas(menuItems);
  }
  function wireCanvas() {
    var follow = $("#pv-follow");
    if (follow) follow.onclick = function () { follow.textContent = follow.textContent.indexOf("Following") >= 0 ? "＋ Follow" : "✓ Following"; status("Followers see your posts + page — not your friends list, chats, or comments elsewhere."); };
    document.querySelectorAll("[data-menu]").forEach(function (a) {
      a.onclick = function () {
        var label = a.textContent || a.title;
        if (/catalogue|inventory|sales|shop/i.test(label)) openCatalogueOverlay(label);
        else status(label + " — page section.");
      };
    });
    document.querySelectorAll("[data-aud]").forEach(function (btn) { btn.onclick = function () { snapshot(); var p = btn.dataset.aud.split(":"); state.layout.blocks[+p[0]].audience = p[1]; renderAll(); }; });
    document.querySelectorAll("[data-blur]").forEach(function (btn) { btn.onclick = function () { snapshot(); var b = state.layout.blocks[+btn.dataset.blur]; b.blurred = !b.blurred; renderAll(); }; });
    document.querySelectorAll("[data-pay]").forEach(function (btn) { btn.onclick = function () { snapshot(); var b = state.layout.blocks[+btn.dataset.pay]; b.paywalled = !b.paywalled; renderAll(); }; });
    document.querySelectorAll("[data-del]").forEach(function (btn) { btn.onclick = function () { snapshot(); state.layout.blocks.splice(+btn.dataset.del, 1); renderAll(); }; });
    document.querySelectorAll(".ps-block").forEach(function (el) {
      el.addEventListener("click", function () { state.selected = +el.dataset.block; renderInspector(); renderLayersSel(); });
    });
    dragify(document.querySelectorAll("[data-grip]"), function (el) { return +el.dataset.grip; });
  }
  /* Pointer drag reorder (mouse + touch), shared by canvas grips + layers. */
  function dragify(handles, indexOf) {
    handles.forEach(function (h) {
      h.addEventListener("pointerdown", function (ev) {
        ev.preventDefault(); var from = indexOf(h), startY = ev.clientY, moved = false;
        var rows = Array.prototype.slice.call(document.querySelectorAll("#ps-preview .ps-block"));
        function move(e) {
          if (Math.abs(e.clientY - startY) < 8) return; moved = true;
          var to = from;
          rows.forEach(function (r, i) { var rect = r.getBoundingClientRect(); if (e.clientY > rect.top && e.clientY < rect.bottom) to = i; });
          if (to !== from) { state.layout.blocks = C.moveBlock(state.layout.blocks, from, to); from = to; renderPreview(); renderDrawer(); }
        }
        function up() { document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up); if (moved) { persist(); status("Section moved. Save when it looks right."); } }
        snapshot();
        document.addEventListener("pointermove", move); document.addEventListener("pointerup", up);
      });
    });
  }

  /* ---------- drawer panels (left rail) ---------- */
  var HELP = [
    ["How do I rearrange my profile?", "Drag & Drop mode: grab the ⠿ handle on any section and drag it up or down. Layers panel does the same."],
    ["Follow vs friend — what's the difference?", "Followers only see your posts and page. Friends can also see your friends list, comments and activity — only what you allow in Privacy."],
    ["How does the paywall / blur work?", "Creator panel: blur previews, or paywall a section. Even friends can be paywalled if you turn that on. Buyers unlock the full set."],
    ["Adult content sales — rules?", "ID-verified adults only can see the page. Turning it on gives 10 GB storage and locks ON for 3 months before you can turn it off."],
    ["Catalogues & PPV?", "A catalogue holds 10–40 pics + 5–10 videos, samples stay censored. PPV is single pics/videos. Purchases live in the buyer's inventory, watermarked to them."],
    ["Inbox: block or silence someone?", "Open the thread in Inbox → Block stops them contacting you; Silence mutes without them knowing. Report anything unsafe."],
    ["Custom code help?", "Custom Code mode has a reference book — tap it to enlarge. Copy a line, change the color/size, watch the preview."],
    ["I need a human", "Message Rare Candy Reserve from the Inbox panel — help is for everyone, buyer, seller or creator."]
  ];
  function renderDrawer() {
    var d = $("#ps-drawer"), s = state.settings;
    if (state.panel === "presets") {
      d.innerHTML = "<h2>Starting looks</h2><p class='ps-note'>Tap a circle — your page reshapes instantly with placeholder content you replace.</p>" +
        '<div class="ps-presets" style="flex-wrap:wrap">' + Object.keys(C.PRESETS).map(function (k) {
          var p = C.PRESETS[k];
          return '<button class="ps-preset' + (state.layout.preset === k ? " on" : "") + '" data-preset="' + k + '"><span class="dot" style="background:' + p.color + '">' + p.label[0] + "</span>" + esc(p.label) + "<small>" + esc(p.blurb) + "</small></button>";
        }).join("") + "</div>";
      d.querySelectorAll("[data-preset]").forEach(function (b) { b.onclick = function () { snapshot(); state.layout = C.presetLayout(b.dataset.preset); s.preset = b.dataset.preset; if (b.dataset.preset === "adult") status("Adult look applied — enable adult sales in Creator (ID-verified viewers, 3-month lock)."); renderAll(); }; });
    } else if (state.panel === "add") {
      d.innerHTML = "<h2>Add a section</h2>" + Object.keys(C.BLOCKS).map(function (t) {
        return '<div class="ps-row"><label>' + C.BLOCKS[t].icon + " " + C.BLOCKS[t].label + '</label><button class="ps-btn" data-add="' + t + '">＋ Add</button></div>';
      }).join("");
      d.querySelectorAll("[data-add]").forEach(function (b) { b.onclick = function () { snapshot(); state.layout.blocks.push({ id: b.dataset.add + "-" + Date.now(), type: b.dataset.add, visible: true, audience: "public", blurred: false, paywalled: b.dataset.add === "ppv" }); renderAll(); }; });
    } else if (state.panel === "layers") {
      d.innerHTML = "<h2>Layers</h2><p class='ps-note'>Drag to reorder, eye to hide.</p>" + state.layout.blocks.map(function (b, i) {
        return '<div class="ps-layer' + (state.selected === i ? " sel" : "") + '" data-layer="' + i + '">⠿ ' + C.BLOCKS[b.type].label +
          '<button class="ps-chip" data-eye="' + i + '">' + (b.visible ? "👁" : "🚫") + "</button></div>";
      }).join("");
      d.querySelectorAll("[data-eye]").forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); snapshot(); var blk = state.layout.blocks[+b.dataset.eye]; blk.visible = !blk.visible; renderAll(); }; });
      d.querySelectorAll("[data-layer]").forEach(function (el) { el.onclick = function () { state.selected = +el.dataset.layer; renderInspector(); renderDrawer(); }; });
      dragify(d.querySelectorAll("[data-layer]"), function (el) { return +el.dataset.layer; });
    } else if (state.panel === "styles") {
      d.innerHTML = "<h2>Styles</h2>" +
        row("Header placement", sel("header-place", ["top","behind","hidden"], s.header.placement)) +
        row("Header height", '<input type="range" id="st-header-h" min="90" max="320" step="10" value="' + s.header.height + '">') +
        row("Header image URL", '<input type="text" id="st-header-img" value="' + esc(s.header.image) + '" placeholder="https://…">') +
        row("GIF placement", sel("gif-place", ["below-header","above-posts","hidden"], s.gif.placement)) +
        row("GIF URL", '<input type="text" id="st-gif-img" value="' + esc(s.gif.image) + '" placeholder="https://… .gif">') +
        "<h3>Profile picture</h3>" +
        row("Size", '<input type="range" id="st-pfp-size" min="64" max="180" step="4" value="' + s.pfp.size + '">') +
        row("Placement", sel("pfp-place", ["overlap-left","overlap-center","below-left"], s.pfp.placement)) +
        row("Shape", sel("pfp-shape", ["circle","rounded","square"], s.pfp.shape)) +
        row("Frame?", '<input type="checkbox" id="st-pfp-frame"' + (s.pfp.frame ? " checked" : "") + ">") +
        row("Frame color", '<input type="color" id="st-pfp-color" value="' + esc(s.pfp.frameColor) + '">') +
        "<h3>Buttons & menu</h3>" +
        row("Hide default buttons", '<input type="checkbox" id="st-hide"' + (s.buttons.hideDefault ? " checked" : "") + ">") +
        row("Menu as clickable images", '<input type="checkbox" id="st-menuimg"' + (s.buttons.menuAsImages ? " checked" : "") + ">") +
        row("New menu label", '<input type="text" id="st-menulabel" placeholder="Catalogue">') +
        row("Opens", sel("menu-target", ["overlay:catalogue","overlay:shop","url"], "overlay:catalogue")) +
        row("Web link URL", '<input type="text" id="st-menuurl" placeholder="https://…">') +
        '<div class="ps-row"><span></span><button class="ps-btn" id="st-menuadd">Add menu button</button></div>';
      bindStyles();
    } else if (state.panel === "privacy") {
      d.innerHTML = "<h2>Privacy</h2><p class='ps-note'>Followers see posts + page only — never friends list, chats, or comments elsewhere.</p>" +
        ["posts","gallery","friendsList","comments","activity"].map(function (k) {
          return row(k.replace(/([A-Z])/g, " $1"), sel("priv-" + k, ["public","followers","friends","private"], s.privacy[k]));
        }).join("");
      ["posts","gallery","friendsList","comments","activity"].forEach(function (k) {
        $("#priv-" + k).onchange = function (e) { snapshot(); s.privacy[k] = e.target.value; renderAll(); };
      });
    } else if (state.panel === "creator") {
      var lock = C.adultLockState(s, Date.now()), q = C.quotaCheck(state.storageUsed, 0, "creator"), bq = C.quotaCheck(state.buyerUsed, 0, "buyer");
      d.innerHTML = "<h2>Creator & merchant</h2>" +
        row("Blur preview pictures", '<input type="checkbox" id="cr-blur"' + (s.creator.blurPreviews ? " checked" : "") + ">") +
        row("Paywall gallery for friends too", '<input type="checkbox" id="cr-payfriends"' + (s.creator.paywallFriends ? " checked" : "") + ">") +
        row('Adult content sales <span class="ps-18" style="position:static">18+</span>', '<input type="checkbox" id="cr-adult"' + (s.creator.adultEnabled ? " checked" : "") + (lock.enabled && !lock.canDisable ? " disabled" : "") + ">") +
        '<p class="ps-note">' + (lock.enabled ? (lock.canDisable ? "Adult sales on — you may turn it off now." : "Adult sales locked ON for " + lock.daysLeft + " more days (3-month rule). ID-verified viewers only.") : "Turning on: ID-verified adults only, 10 GB storage, locked on for 3 months.") + "</p>" +
        row("Creator storage", "<span>" + (state.storageUsed / C.GB).toFixed(1) + " / 10 GB</span>") +
        '<div class="ps-meter"><i style="width:' + q.pct + '%"></i></div>' +
        "<h3>New catalogue</h3>" +
        row("Title", '<input type="text" id="c-title" placeholder="Spring set">') +
        row("Pictures (10–40)", '<input type="number" id="c-pics" value="20" min="0" max="60">') +
        row("Videos (5–10)", '<input type="number" id="c-vids" value="6" min="0" max="20">') +
        row("Price $", '<input type="number" id="c-price" value="15" min="1" step="0.01">') +
        '<div class="ps-row"><span class="ps-note" id="c-msg"></span><button class="ps-btn" id="c-create">Create</button></div>' +
        "<h3>Find a creator</h3><p class='ps-note'>Adult creators show only to ID-verified members. Samples censored.</p><div class='ps-find' id='ps-find'></div>" +
        "<h3>My purchases</h3><p class='ps-note'>Buyer storage " + (state.buyerUsed / C.GB).toFixed(1) + " / 8 GB · tap for fullscreen. Watermarked to you.</p><div id='ps-inventory'></div>";
      $("#cr-blur").onchange = function (e) { snapshot(); s.creator.blurPreviews = e.target.checked; renderAll(); };
      $("#cr-payfriends").onchange = function (e) { snapshot(); s.creator.paywallFriends = e.target.checked; renderAll(); };
      $("#cr-adult").onchange = function (e) {
        snapshot();
        if (e.target.checked) { s.creator.adultEnabled = true; s.creator.adultEnabledAt = Date.now(); status("Adult sales ON — ID-verified viewers only, 10 GB storage, locked for 3 months."); }
        else { s.creator.adultEnabled = false; s.creator.adultEnabledAt = 0; }
        renderAll();
      };
      $("#c-create").onclick = createCatalogue;
      renderFind(); renderInventory();
    } else if (state.panel === "inbox") {
      d.innerHTML = "<h2>Inbox</h2><p class='ps-note'>One inbox for everyone — buyers, friends, creators. Your own inbox comes with your page.</p>" +
        [["♥","Rare Candy Reserve","Help, orders, anything — message us"],["🛍","A buyer","Question about my order…"],["★","A creator","Custom request?"]].map(function (t) {
          return '<button class="ps-thread" data-thread="' + esc(t[1]) + '"><span class="face">' + t[0] + "</span><span><strong>" + esc(t[1]) + "</strong><small>" + esc(t[2]) + "</small></span></button>";
        }).join("") +
        "<h3>Quick replies</h3>" + ["Thanks! Shipping today ❤️","Yes, still available!","Custom orders open — tell me your idea"].map(function (q) {
          return '<button class="ps-chip" data-quick="' + esc(q) + '">' + esc(q) + "</button> ";
        }).join("") +
        '<p class="ps-note">In any thread: Block stops contact, Silence mutes quietly, Report flags it for review.</p>';
      d.querySelectorAll("[data-thread]").forEach(function (b) { b.onclick = function () { openSheet("<h2>" + esc(b.dataset.thread) + "</h2><p class='ps-note'>Thread opens here in the live inbox. Block · Silence · Report live at the top of every thread.</p><textarea placeholder='Write a message…'></textarea><p><button class='ps-btn ps-save'>Send</button></p>"); }; });
      d.querySelectorAll("[data-quick]").forEach(function (b) { b.onclick = function () { status("Quick reply ready: " + b.dataset.quick); }; });
    } else if (state.panel === "help") {
      d.innerHTML = "<h2>Help — for everyone</h2><input type='text' id='help-q' placeholder='Search help…' style='width:100%;margin-bottom:10px'><div id='help-list'></div>";
      var renderHelp = function (q) {
        $("#help-list").innerHTML = HELP.filter(function (h) { return !q || (h[0] + h[1]).toLowerCase().indexOf(q.toLowerCase()) >= 0; })
          .map(function (h) { return '<button class="ps-btn ps-help-q" data-h="' + esc(h[0]) + '">' + esc(h[0]) + "</button>"; }).join("") || "<p class='ps-note'>No match — message us from Inbox.</p>";
        d.querySelectorAll("[data-h]").forEach(function (b) { b.onclick = function () { var h = HELP.filter(function (x) { return x[0] === b.dataset.h; })[0]; openSheet("<h2>" + esc(h[0]) + "</h2><p>" + esc(h[1]) + "</p>"); }; });
      };
      renderHelp(""); $("#help-q").oninput = function (e) { renderHelp(e.target.value); };
    }
  }
  function row(label, control) { return '<div class="ps-row"><label>' + label + "</label>" + control + "</div>"; }
  function sel(id, opts, val) { return '<select id="' + id + '">' + opts.map(function (o) { return '<option value="' + o + '"' + (o === val ? " selected" : "") + ">" + o + "</option>"; }).join("") + "</select>"; }
  function bindStyles() {
    var s = state.settings, on = function (id, fn) { var el = document.getElementById(id); if (el) el.oninput = el.onchange = function (e) { fn(e.target); renderPreview(); persist(); }; };
    on("header-place", function (el) { s.header.placement = el.value; });
    on("st-header-h", function (el) { s.header.height = +el.value; });
    on("st-header-img", function (el) { s.header.image = el.value; });
    on("gif-place", function (el) { s.gif.placement = el.value; });
    on("st-gif-img", function (el) { s.gif.image = el.value; });
    on("st-pfp-size", function (el) { s.pfp.size = +el.value; });
    on("pfp-place", function (el) { s.pfp.placement = el.value; });
    on("pfp-shape", function (el) { s.pfp.shape = el.value; });
    on("st-pfp-frame", function (el) { s.pfp.frame = el.checked; });
    on("st-pfp-color", function (el) { s.pfp.frameColor = el.value; });
    on("st-hide", function (el) { s.buttons.hideDefault = el.checked; });
    on("st-menuimg", function (el) { s.buttons.menuAsImages = el.checked; });
    $("#st-menuadd").onclick = function () {
      var label = $("#st-menulabel").value.trim(); if (!label) return status("Name the menu button first.");
      snapshot(); state.menuLinks.push({ label: label, target: $("#menu-target").value, url: $("#st-menuurl").value.trim() }); renderAll();
      status("Menu button added — catalogue/shop buttons open as an overlay.");
    };
  }
  function renderLayersSel() { if (state.panel === "layers") renderDrawer(); }

  /* ---------- inspector (right) ---------- */
  function renderInspector() {
    var el = $("#ps-inspector"), s = state.settings;
    $("#ps-crumbs").textContent = "Profile › " + C.PRESETS[state.layout.preset].label + (state.selected != null && state.layout.blocks[state.selected] ? " › " + C.BLOCKS[state.layout.blocks[state.selected].type].label : " › Canvas");
    if (s.mode === "code") {
      el.innerHTML = "<h2>Custom Code</h2><p class='ps-note'>Put what you want where you want. Preview updates live.</p>" +
        "<h3>Your HTML</h3><textarea id='in-html' placeholder='<h2>Welcome!</h2>'>" + esc(s.customHtml) + "</textarea>" +
        "<h3>Your CSS</h3><textarea id='in-css' placeholder='.ps-header{height:220px}'>" + esc(s.customCss) + "</textarea>" +
        '<p><button class="ps-btn" id="in-ref">📖 Reference book — tap to enlarge</button></p>';
      $("#in-html").oninput = function (e) { s.customHtml = e.target.value; renderPreview(); persist(); };
      $("#in-css").oninput = function (e) { s.customCss = e.target.value; renderPreview(); persist(); };
      $("#in-ref").onclick = openReference;
      return;
    }
    var b = state.selected != null ? state.layout.blocks[state.selected] : null;
    el.innerHTML = "<h2>Inspector</h2>" + (b
      ? "<p><strong>" + C.BLOCKS[b.type].label + "</strong></p>" +
        row("Visible", '<input type="checkbox" id="in-vis"' + (b.visible ? " checked" : "") + ">") +
        row("Audience", sel("in-aud", ["public","followers","friends"], b.audience)) +
        row("Blur preview", '<input type="checkbox" id="in-blur"' + (b.blurred ? " checked" : "") + ">") +
        row("Paywall", '<input type="checkbox" id="in-pay"' + (b.paywalled ? " checked" : "") + ">") +
        '<p><button class="ps-btn" id="in-del">Remove section</button></p>'
      : "<p class='ps-note'>Tap any section on the canvas to edit it here. Drag its ⠿ handle to move it.</p>") +
      "<h3>Mode</h3><p class='ps-note'>" + (s.mode === "merchant" ? "Merchant: preset circles + catalogue overlay + sales sections. Remove anything with ✕." : "Drag & Drop: sections, styles, privacy — all organized on the left.") + "</p>";
    if (b) {
      $("#in-vis").onchange = function (e) { snapshot(); b.visible = e.target.checked; renderAll(); };
      $("#in-aud").onchange = function (e) { snapshot(); b.audience = e.target.value; renderAll(); };
      $("#in-blur").onchange = function (e) { snapshot(); b.blurred = e.target.checked; renderAll(); };
      $("#in-pay").onchange = function (e) { snapshot(); b.paywalled = e.target.checked; renderAll(); };
      $("#in-del").onclick = function () { snapshot(); state.layout.blocks.splice(state.selected, 1); state.selected = null; renderAll(); };
    }
  }

  /* ---------- overlays: catalogue, reference, PPV viewer ---------- */
  function openSheet(html, big) { var sh = $("#ps-sheet"); sh.className = "ps-sheet" + (big ? " big" : ""); sh.innerHTML = html + '<p><button class="ps-btn" onclick="document.getElementById(\'ps-overlay\').classList.remove(\'open\')">Close</button></p>'; $("#ps-overlay").classList.add("open"); }
  function openCatalogueOverlay(title) {
    var cats = state.catalogues.length ? state.catalogues : [{ title: "Example catalogue", pics: 24, videos: 6, priceCents: 1500 }];
    openSheet("<h2>" + esc(title) + "</h2>" + cats.map(function (c) {
      var samples = C.samplePicks(c.pics, 4);
      return "<h3>" + esc(c.title) + " — $" + (c.priceCents / 100).toFixed(2) + "</h3><p class='ps-note'>" + c.pics + " pics · " + c.videos + " videos · censored samples below, full set unlocks on purchase.</p>" +
        '<div class="ps-ph ps-blurred">' + samples.map(function (i) { return "<div>sample " + (i + 1) + '<span class="ps-lock">censored</span></div>'; }).join("") + "</div>" +
        '<p><button class="ps-btn ps-save" data-buy="' + esc(c.title) + '">Unlock catalogue</button></p>';
    }).join(""));
    document.querySelectorAll("[data-buy]").forEach(function (btn) { btn.onclick = function () { buyPPV(btn.dataset.buy); }; });
  }
  function openReference() {
    openSheet("<h2>📖 Code reference book</h2><table class='ps-ref'>" + C.REFERENCE.map(function (r) {
      return "<tr><td><strong>" + esc(r[0]) + "</strong></td><td><code>" + esc(r[1]) + "</code></td></tr>";
    }).join("") + "</table><p class='ps-note'>Copy a line into Custom Code, change colors/sizes, watch the preview.</p>", true);
  }
  function buyPPV(title) {
    state.purchases.push({ title: title, at: Date.now() });
    status("Added to your inventory — tap it in Creator › My purchases for fullscreen. (Live checkout connects at publish.)");
    $("#ps-overlay").classList.remove("open"); if (state.panel === "creator") renderDrawer();
  }
  function renderFind() {
    var el = $("#ps-find"); if (!el) return;
    el.innerHTML = ["Creator A","Creator B","Creator C"].map(function (n) {
      return '<div class="ps-creator" data-creator="' + n + '"><div class="face">★</div><strong>' + n + '</strong><br><span class="ps-18" style="position:static">18+</span><small style="display:block;color:var(--ps-dim)">censored samples inside</small></div>';
    }).join("");
    el.querySelectorAll("[data-creator]").forEach(function (c) { c.onclick = function () { openCatalogueOverlay(c.dataset.creator + " — catalogues"); }; });
  }
  function renderInventory() {
    var el = $("#ps-inventory"); if (!el) return;
    el.innerHTML = state.purchases.length ? state.purchases.map(function (p, i) {
      return '<button class="ps-thread" data-inv="' + i + '"><span class="face">🔓</span><span><strong>' + esc(p.title) + "</strong><small>purchased · tap fullscreen</small></span></button>";
    }).join("") : "<p class='ps-note'>No purchases yet — PPV singles and catalogues land here.</p>";
    el.querySelectorAll("[data-inv]").forEach(function (b) { b.onclick = function () { openViewer(state.purchases[+b.dataset.inv].title); }; });
  }
  function openViewer(title) {
    var stage = $("#ps-stage"), plan = C.watermarkPlan("@you · RCR", 720, 960);
    stage.innerHTML = "<div>🖼 " + esc(title) + "<br><small>fullscreen purchase view</small></div>" +
      plan.marks.map(function (m) { return '<span class="ps-wm" style="left:' + (m.x / 7.2) + "%;top:" + (m.y / 9.6) + "%;font-size:" + m.size + 'px">' + esc(m.text) + "</span>"; }).join("");
    $("#ps-viewer").classList.add("open");
  }
  $("#ps-viewer").onclick = function () { $("#ps-viewer").classList.remove("open"); };
  $("#ps-overlay").addEventListener("click", function (e) { if (e.target === this) this.classList.remove("open"); });

  function createCatalogue() {
    var item = { title: $("#c-title").value, pics: +$("#c-pics").value, videos: +$("#c-vids").value, priceCents: Math.round(+$("#c-price").value * 100) };
    var v = C.validateCatalogue(item);
    if (!v.ok) { $("#c-msg").textContent = v.errors.join(" "); return; }
    state.catalogues.push(item); $("#c-msg").textContent = "Catalogue created — samples auto-censored.";
    api("catalogue-create", item);
  }

  /* ---------- top bar / rail / save ---------- */
  document.querySelectorAll(".ps-modes button").forEach(function (b) {
    b.onclick = function () {
      document.querySelectorAll(".ps-modes button").forEach(function (x) { x.classList.remove("on"); }); b.classList.add("on");
      state.settings.mode = b.dataset.mode;
      if (b.dataset.mode === "merchant") { snapshot(); state.layout = C.presetLayout(state.settings.creator.adultEnabled ? "adult" : "merchant"); state.panel = "creator"; }
      if (b.dataset.mode === "code") status("Custom Code: header area + reference book in the Inspector.");
      renderAll();
    };
  });
  document.querySelectorAll(".ps-rail button").forEach(function (b) {
    b.onclick = function () { document.querySelectorAll(".ps-rail button").forEach(function (x) { x.classList.remove("on"); }); b.classList.add("on"); state.panel = b.dataset.panel; renderDrawer(); };
  });
  $("#ps-undo").onclick = function () { if (history.length) { future.push(JSON.stringify({ settings: state.settings, layout: state.layout, menuLinks: state.menuLinks })); restore(history.pop()); } };
  $("#ps-redo").onclick = function () { if (future.length) { history.push(JSON.stringify({ settings: state.settings, layout: state.layout, menuLinks: state.menuLinks })); restore(future.pop()); } };
  $("#ps-device").onclick = function () { var c = $("#ps-canvas"); c.classList.toggle("phone"); this.textContent = c.classList.contains("phone") ? "🖥" : "📱"; };
  $("#ps-hide").onclick = function () { $("#ps-shell").classList.toggle("hide-controls"); };
  $("#ps-preview-btn").onclick = function () { $("#ps-shell").classList.add("hide-controls"); status("Preview — exactly what visitors see. 👁 brings controls back."); };
  function api(action, payload) {
    if (!deviceId) return Promise.resolve(null);
    return fetch("/api/profile-studio", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(Object.assign({ device_id: deviceId, action: action }, payload || {})) })
      .then(function (r) { return r.json(); }).catch(function () { return null; });
  }
  $("#ps-save").onclick = function () {
    persist();
    api("save", { settings: state.settings, layout: state.layout, menuLinks: state.menuLinks }).then(function (r) {
      status(r && r.ok ? "Saved to your profile ✓" : "Draft saved on this device — sign in on Heart Rise to publish it to your profile.");
    });
  };
  function renderAll() { renderPreview(); renderDrawer(); renderInspector(); persist(); }
  renderAll();
  if (deviceId) fetch("/api/profile-studio?device_id=" + encodeURIComponent(deviceId)).then(function (r) { return r.json(); }).then(function (r) {
    if (r && r.ok && r.layout) { state.settings = Object.assign(C.defaultSettings(), r.settings || {}); state.layout = r.layout; state.menuLinks = r.menuLinks || []; state.catalogues = r.catalogues || []; state.purchases = r.purchases || []; renderAll(); }
  }).catch(function () {});
})();
