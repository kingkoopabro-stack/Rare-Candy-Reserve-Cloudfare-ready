/* Profile Studio UI — Rare Candy Studio: top bar, left rail, canvas, inspector.
   Drag = Pointer Events + touch-action:none (works mouse + touch).
   Saves to /api/profile-studio when signed in; local draft always kept. */
(function () {
  "use strict";
  var C = window.ProfileStudioCore;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var deviceId = ""; try { deviceId = localStorage.getItem("dwc-device-id") || ""; } catch (e) {}

  var state = { settings: C.defaultSettings(), layout: C.presetLayout("social"), panel: "dashboard", addTab: "elements", mobilePreviewed: false, selected: null, menuLinks: [], catalogues: [], purchases: [], storageUsed: 0, buyerUsed: 0 };
  try { var saved = JSON.parse(localStorage.getItem("ps-draft") || "null"); if (saved && saved.settings) state = Object.assign(state, saved); } catch (e) {}
  /* Older drafts predate onboarding — fill defaults, never lose work. */
  state.settings = Object.assign(C.defaultSettings(), state.settings);
  state.settings.onboarding = Object.assign(C.defaultSettings().onboarding, state.settings.onboarding || {});
  state.settings.brand = Object.assign(C.defaultSettings().brand, state.settings.brand || {});
  state.settings.modules = Object.assign(C.defaultSettings().modules, state.settings.modules || {});
  state.settings.plan = state.settings.plan || []; state.settings.planReviewed = state.settings.planReviewed || [];
  if (!state.layout.pages || !state.layout.pages.length) { state.layout.pages = C.defaultPages(state.layout.menu); state.layout.pages[0].blocks = state.layout.blocks; state.layout.currentPage = state.layout.pages[0].id; }
  var history = [], future = [];
  function snapJson() { return JSON.stringify({ settings: state.settings, layout: state.layout, menuLinks: state.menuLinks }); }
  function snapshot(label) { history.push({ label: label || "Edit", at: Date.now(), json: snapJson() }); if (history.length > 40) history.shift(); future = []; syncUndo(); }
  function restore(json) { var s = JSON.parse(json); state.settings = s.settings; state.layout = s.layout; state.menuLinks = s.menuLinks || [];
    state.settings.brand = Object.assign(C.defaultSettings().brand, state.settings.brand || {}); renderAll(); }
  function syncUndo() { var u = $("#ps-undo"), r = $("#ps-redo"); if (u) u.disabled = !history.length; if (r) r.disabled = !future.length;
    if (u) u.title = history.length ? "Undo: " + history[history.length-1].label : "Undo"; }
  function doUndo() { if (!history.length) return; var e = history.pop(); future.push({ label: e.label, at: Date.now(), json: snapJson() }); restore(e.json); syncUndo(); status("Undid: " + e.label); }
  function doRedo() { if (!future.length) return; var e = future.pop(); history.push({ label: e.label, at: Date.now(), json: snapJson() }); restore(e.json); syncUndo(); status("Redid: " + e.label); }
  function applyBrand() { var vars = C.brandVars(state.settings.brand);
    Object.keys(vars).forEach(function (k) { document.documentElement.style.setProperty(k, vars[k]); }); }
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
    if (b.type === "divider") return '<hr style="border:0;border-top:2px solid var(--ps-line);margin:6px 0">';
    if (b.type === "spacer") return '<div style="height:36px"></div>';
    if (b.type === "button") return '<div class="ps-actions" style="padding:0"><button class="ps-btn ps-save">Tap here ♥</button></div>';
    if (b.type === "image" || b.type === "video" || b.type === "hero")
      return '<div class="ps-ph"><div style="grid-column:1/-1;aspect-ratio:16/9">' + C.BLOCKS[b.type].icon + " " + esc(p[b.type] || C.BLOCKS[b.type].label) + "</div></div>";
    if (b.type === "form" || b.type === "newsletter")
      return '<div class="ps-row"><input type="text" placeholder="Your email / message…" style="flex:1"><button class="ps-btn ps-save">Send</button></div>';
    if (b.type === "socials") return '<div class="ps-actions" style="padding:0">' + ["IG","FB","YT","TT","Bluesky"].map(function (x) { return '<button class="ps-btn">' + x + "</button>"; }).join("") + "</div>";
    if (b.type === "faq") return '<p class="ps-note"><strong>Q: How do I order?</strong><br>Message me here — shipping + custom options in my bio.</p>';
    if (b.type === "pricing") return '<div class="ps-ph">' + ["Starter $16","Popular $35","Best deal $55"].map(function (x) { return "<div>" + x + "</div>"; }).join("") + "</div>";
    if (b.type === "countdown") return '<p class="ps-name" style="text-align:center">◷ 3d 04h 12m</p><p class="ps-note" style="text-align:center">until the drop</p>';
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
      '<div><p class="ps-name">Your Name ' + (adult ? '<span class="ps-18" style="position:static">18+</span>' : "") +
      (C.setupStatusLabel(s) ? '<span class="ps-setup-chip"><span class="pulse"></span>' + esc(C.setupStatusLabel(s)) + "</span>" : "") +
      '</p><p class="ps-bio">@username · ' + esc(C.PRESETS[state.layout.preset].label) + " profile · " +
      esc(s.onboarding.about || "bio goes here") + "</p></div></div>";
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
        '<div class="tools"><button class="ps-chip ps-move" data-move="' + idx + ':-1" aria-label="Move section up"' + (idx === 0 ? " disabled" : "") + '>↑ Up</button>' +
        '<button class="ps-chip ps-move" data-move="' + idx + ':1" aria-label="Move section down"' + (idx === state.layout.blocks.length - 1 ? " disabled" : "") + '>↓ Down</button>' +
        ["public","followers","friends"].map(function (a) {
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
    document.querySelectorAll("[data-move]").forEach(function (btn) { btn.onclick = function (e) { e.stopPropagation(); var p = btn.dataset.move.split(":"), from = +p[0], to = from + (+p[1]); if (to < 0 || to >= state.layout.blocks.length) return; snapshot(); state.layout.blocks = C.moveBlock(state.layout.blocks, from, to); state.selected = to; renderAll(); status("Section moved " + (+p[1] < 0 ? "up" : "down") + ". Save when it looks right."); }; });
    document.querySelectorAll("[data-aud]").forEach(function (btn) { btn.onclick = function () { snapshot(); var p = btn.dataset.aud.split(":"); state.layout.blocks[+p[0]].audience = p[1]; renderAll(); }; });
    document.querySelectorAll("[data-blur]").forEach(function (btn) { btn.onclick = function () { snapshot(); var b = state.layout.blocks[+btn.dataset.blur]; b.blurred = !b.blurred; renderAll(); }; });
    document.querySelectorAll("[data-pay]").forEach(function (btn) { btn.onclick = function () { snapshot(); var b = state.layout.blocks[+btn.dataset.pay]; b.paywalled = !b.paywalled; renderAll(); }; });
    document.querySelectorAll("[data-del]").forEach(function (btn) { btn.onclick = function () { snapshot(); state.layout.blocks.splice(+btn.dataset.del, 1); renderAll(); }; });
    document.querySelectorAll(".ps-block").forEach(function (el) {
      el.addEventListener("click", function (e) { state.selected = +el.dataset.block; renderInspector(); sheetChrome($("#ps-inspector"), "Inspector"); renderLayersSel(); if (isMobile() && !e.target.closest("button,a,input,select,textarea,.grip")) openSheetPanel("inspector"); });
    });
    dragify(document.querySelectorAll("[data-grip]"), function (el) { return +el.dataset.grip; }, "#ps-preview .ps-block", "block");
  }
  /* Pointer drag reorder (mouse + touch), shared by canvas grips + layers.
     Lite on phones: big grip, edge auto-scroll, plus tap ↑/↓ buttons. */
  function dragify(handles, indexOf, rowSel, rowKey) {
    handles.forEach(function (h) {
      h.addEventListener("pointerdown", function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        var from = indexOf(h), startY = ev.clientY, moved = false;
        var scroller = h.closest(".ps-canvas-wrap, .ps-drawer") || document.scrollingElement;
        function move(e) {
          if (Math.abs(e.clientY - startY) < 6) return; moved = true;
          if (scroller && scroller.scrollHeight > scroller.clientHeight) {
            var sr = scroller.getBoundingClientRect();
            if (e.clientY < sr.top + 56) scroller.scrollTop -= 14;
            else if (e.clientY > sr.bottom - 56) scroller.scrollTop += 14;
          }
          var to = from;
          document.querySelectorAll(rowSel).forEach(function (r) {
            var rect = r.getBoundingClientRect();
            if (e.clientY > rect.top && e.clientY < rect.bottom) to = +r.dataset[rowKey];
          });
          if (to !== from) { state.layout.blocks = C.moveBlock(state.layout.blocks, from, to); state.selected = to; from = to; renderPreview(); if (state.panel === "layers") renderDrawer(); }
          document.querySelectorAll(rowSel).forEach(function (r) { r.classList.toggle("dragging", +r.dataset[rowKey] === from); });
        }
        function up() { document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up); document.removeEventListener("pointercancel", up);
          document.querySelectorAll(".dragging").forEach(function (r) { r.classList.remove("dragging"); });
          if (moved) { persist(); status("Section moved. Save when it looks right."); } }
        snapshot();
        document.addEventListener("pointermove", move); document.addEventListener("pointerup", up); document.addEventListener("pointercancel", up);
      });
    });
  }

  /* ---------- mobile lite: bottom nav + panels as bottom sheets ----------
     Same editor, phone-shaped: canvas fills the screen (no long page
     scroll), the rail becomes a bottom nav, drawer/inspector slide up
     as sheets over the canvas and close with ✕, swipe-down, or re-tap. */
  var mqMobile = window.matchMedia("(max-width:760px)");
  function isMobile() { return mqMobile.matches; }
  function closeSheets() { document.querySelectorAll(".ps-drawer,.ps-inspector").forEach(function (el) { el.classList.remove("sheet-open"); }); }
  function openSheetPanel(which) {
    if (!isMobile()) return;
    var el = which === "inspector" ? $("#ps-inspector") : $("#ps-drawer");
    var other = which === "inspector" ? $("#ps-drawer") : $("#ps-inspector");
    other.classList.remove("sheet-open"); el.classList.add("sheet-open"); el.scrollTop = 0;
  }
  function sheetChrome(el, label) {
    if (!el || el.querySelector(".ps-sheet-bar")) return;
    var bar = document.createElement("div"); bar.className = "ps-sheet-bar";
    bar.innerHTML = '<span class="ps-sheet-grip" aria-hidden="true"></span><strong>' + esc(label) + '</strong><button class="ps-sheet-close" aria-label="Close panel">✕</button>';
    el.insertBefore(bar, el.firstChild);
    bar.querySelector(".ps-sheet-close").onclick = closeSheets;
    var y0 = null;
    bar.addEventListener("pointerdown", function (e) { y0 = e.clientY; });
    bar.addEventListener("pointermove", function (e) { if (y0 != null && e.clientY - y0 > 44) { closeSheets(); y0 = null; } });
    bar.addEventListener("pointerup", function () { y0 = null; });
  }

  /* ---------- drawer panels (left rail) ---------- */
  var HELP = [
    ["How do I rearrange my profile?", "Drag & Drop mode: grab the ⠿ handle on any section and drag it up or down — or tap its ↑ Up / ↓ Down buttons (easiest on phones). Layers panel does the same. On mobile, panels slide up from the bottom nav."],
    ["Follow vs friend — what's the difference?", "Followers only see your posts and page. Friends can also see your friends list, comments and activity — only what you allow in Privacy."],
    ["How does the paywall / blur work?", "Creator panel: blur previews, or paywall a section. Even friends can be paywalled if you turn that on. Buyers unlock the full set."],
    ["Adult content sales — rules?", "ID-verified adults only can see the page. Turning it on gives 10 GB storage and locks ON for 3 months before you can turn it off."],
    ["Catalogues & PPV?", "A catalogue holds 10–40 pics + 5–10 videos, samples stay censored. PPV is single pics/videos. Purchases live in the buyer's inventory, watermarked to them."],
    ["Inbox: block or silence someone?", "Open the thread in Inbox → 🚫 Block stops them contacting you; 🔇 Silence mutes without them knowing; 🚩 Report sends it to the admin panel."],
    ["Self-destruct messages?", "Tick ⏳ Self-destruct in a thread — a popup warns you first, then the message deletes itself in 5 hours. Screenshots are still possible. Normal messages delete after a day."],
    ["Sending files / off-site sales?", "📎 Send files attaches pics/files in any thread. Taking a sale off-site (other apps, avoiding fees) gets flagged for admins — keep deals here so you're protected."],
    ["Custom code help?", "Custom Code mode has a reference book — tap it to enlarge. Copy a line, change the color/size, watch the preview."],
    ["I need a human", "Message Rare Candy Reserve from the Inbox panel — help is for everyone, buyer, seller or creator."]
  ];
  function renderDrawer() {
    var d = $("#ps-drawer"), s = state.settings;
    if (state.panel === "dashboard") {
      var chk = C.setupChecklist(s, state.layout, { mobilePreviewed: state.mobilePreviewed });
      var plan = s.plan || [];
      d.innerHTML = "<h2>🏠 Dashboard</h2><p class='ps-note'>Your page at a glance — finish the checklist, then Save to go live.</p>" +
        row("Setup progress", "<strong>" + chk.done + "/" + chk.total + " · " + chk.pct + "%</strong>") +
        '<div class="ps-meter"><i style="width:' + chk.pct + '%"></i></div>' +
        "<h3>Setup checklist</h3>" + chk.items.map(function (i) {
          return '<button class="ps-check' + (i.done ? " done" : "") + '" data-act="' + i.action + '"><span class="box">' + (i.done ? "✓" : "") +
            "</span><span><strong>" + esc(i.label) + "</strong><small>" + esc(i.hint) + "</small></span></button>";
        }).join("") +
        "<h3>Quick actions</h3><div class='ps-quick'>" +
        [["intro","✦ New page"],["panel:add","＋ Add element"],["preview:mobile","📱 Mobile preview"],["panel:inbox","✉ Inbox"],["panel:help","? Help"],["save","♥ Save"]].map(function (q) {
          return '<button class="ps-btn" data-act="' + q[0] + '">' + q[1] + "</button>"; }).join("") + "</div>" +
        (plan.length ? "<h3>Your generation plan</h3>" + plan.map(function (pl) {
          var reviewed = (s.planReviewed || []).indexOf(pl.id) >= 0;
          return '<div class="ps-plan-item"><h4>' + esc(pl.title) + " " +
            (pl.needsReview ? '<span class="ps-review">' + (reviewed ? "reviewed ✓" : "needs review") + "</span>" : '<span class="ps-ready">ready</span>') +
            "</h4><p><b>Purpose:</b> " + esc(pl.purpose) + "</p><p><b>Why:</b> " + esc(pl.why) + "</p>" +
            (pl.needsReview && !reviewed ? '<button class="ps-chip" data-reviewed="' + pl.id + '">✓ I checked this</button>' : "") + "</div>";
        }).join("") : "") +
        "<h3>Modules</h3><p class='ps-note'>Turn features on/off — sections appear or hide, nothing is deleted.</p>" +
        C.MODULES.map(function (m) {
          return '<div class="ps-mod"><span class="ic">' + m.icon + "</span><span><strong>" + esc(m.label) +
            (m.needsReview ? ' <span class="ps-review">needs review</span>' : "") + "</strong><small>" + esc(m.blurb) + "</small></span>" +
            '<input type="checkbox" data-module="' + m.id + '"' + (s.modules[m.id] ? " checked" : "") + ' aria-label="Toggle ' + esc(m.label) + '"></div>';
        }).join("");
      d.querySelectorAll("[data-act]").forEach(function (b) { b.onclick = function () { runAction(b.dataset.act); }; });
      d.querySelectorAll("[data-reviewed]").forEach(function (b) { b.onclick = function () { snapshot("Review plan item"); s.planReviewed.push(b.dataset.reviewed); renderAll(); status("Marked reviewed ✓"); }; });
      d.querySelectorAll("[data-module]").forEach(function (cb) { cb.onchange = function () {
        snapshot((cb.checked ? "Enable " : "Disable ") + cb.dataset.module + " module");
        s.modules[cb.dataset.module] = cb.checked;
        var mod = C.MODULES.filter(function (m) { return m.id === cb.dataset.module; })[0];
        (mod.blocks || []).forEach(function (t) {
          var found = state.layout.blocks.filter(function (b) { return b.type === t; })[0];
          if (cb.checked && !found) state.layout.blocks.push({ id: t + "-" + Date.now(), type: t, visible: true, audience: "public", blurred: false, paywalled: t === "ppv" });
          if (found) found.visible = cb.checked;
        });
        renderAll(); status(mod.label + (cb.checked ? " on — section added/shown." : " off — section hidden, not deleted."));
      }; });
    } else if (state.panel === "pages") {
      var pages = state.layout.pages || [];
      d.innerHTML = "<h2>▭ Pages</h2><p class='ps-note'>Each page has its own sections. Tap a page to edit it; hidden pages leave the menu.</p>" +
        pages.map(function (pg) {
          return '<div class="ps-page-row' + (state.layout.currentPage === pg.id ? " cur" : "") + '"><span><strong>' + esc(pg.title) +
            "</strong><small>/" + esc(pg.slug) + (pg.visible ? "" : " · hidden") + "</small></span>" +
            '<span class="tools"><button class="ps-chip" data-page-open="' + pg.id + '">Edit</button>' +
            '<button class="ps-chip" data-page-rename="' + pg.id + '">Rename</button>' +
            '<button class="ps-chip" data-page-dup="' + pg.id + '">Duplicate</button>' +
            '<button class="ps-chip" data-page-hide="' + pg.id + '">' + (pg.visible ? "Hide" : "Show") + "</button>" +
            '<button class="ps-chip" data-page-del="' + pg.id + '">✕</button></span></div>';
        }).join("") +
        row("New page name", '<input type="text" id="pg-name" placeholder="About Us">') +
        '<div class="ps-row"><span></span><button class="ps-btn ps-save" id="pg-add">＋ Add page</button></div>';
      var switchPage = function (id) {
        var cur = pages.filter(function (x) { return x.id === state.layout.currentPage; })[0];
        if (cur) cur.blocks = state.layout.blocks;
        var next = pages.filter(function (x) { return x.id === id; })[0];
        if (!next) return;
        state.layout.currentPage = id;
        state.layout.blocks = next.blocks && next.blocks.length ? next.blocks :
          [{ id: "about-" + id, type: "about", visible: true, audience: "public", blurred: false, paywalled: false }];
        next.blocks = state.layout.blocks; state.selected = null;
        renderAll(); status("Editing page: " + next.title + " (/" + next.slug + ")");
      };
      d.querySelectorAll("[data-page-open]").forEach(function (b) { b.onclick = function () { switchPage(b.dataset.pageOpen); }; });
      d.querySelectorAll("[data-page-rename]").forEach(function (b) { b.onclick = function () {
        var pg = pages.filter(function (x) { return x.id === b.dataset.pageRename; })[0];
        openSheet("<h2>Rename page</h2><input type='text' id='pg-ren' value='" + esc(pg.title) + "' style='width:100%'>" +
          "<p><button class='ps-btn ps-save' id='pg-ren-save'>Rename</button></p>");
        $("#pg-ren-save").onclick = function () { snapshot("Rename page"); pg.title = $("#pg-ren").value.trim() || pg.title; pg.slug = C.slugify(pg.title);
          state.layout.menu = pages.filter(function (x) { return x.visible; }).map(function (x) { return x.title; });
          $("#ps-overlay").classList.remove("open"); renderAll(); };
      }; });
      d.querySelectorAll("[data-page-dup]").forEach(function (b) { b.onclick = function () { snapshot("Duplicate page"); state.layout.pages = C.duplicatePage(pages, b.dataset.pageDup); renderAll(); }; });
      d.querySelectorAll("[data-page-hide]").forEach(function (b) { b.onclick = function () { snapshot("Show/hide page");
        var pg = pages.filter(function (x) { return x.id === b.dataset.pageHide; })[0]; pg.visible = !pg.visible;
        state.layout.menu = pages.filter(function (x) { return x.visible; }).map(function (x) { return x.title; }); renderAll(); }; });
      d.querySelectorAll("[data-page-del]").forEach(function (b) { b.onclick = function () {
        if (pages.length <= 1) return status("You need at least one page.");
        snapshot("Delete page"); state.layout.pages = C.removePage(pages, b.dataset.pageDel);
        if (state.layout.currentPage === b.dataset.pageDel) switchPage(state.layout.pages[0].id); else renderAll(); }; });
      $("#pg-add").onclick = function () { snapshot("Add page"); state.layout.pages = C.addPage(pages, $("#pg-name").value);
        state.layout.menu = state.layout.pages.filter(function (x) { return x.visible; }).map(function (x) { return x.title; });
        switchPage(state.layout.pages[state.layout.pages.length - 1].id); };
    } else if (state.panel === "brand") {
      var br = s.brand;
      d.innerHTML = "<h2>🎨 Brand kit</h2><p class='ps-note'>Set it once — colors, fonts and buttons update everywhere, desktop + mobile.</p>" +
        row("Brand / shop name", '<input type="text" id="br-name" value="' + esc(br.name) + '" placeholder="Rare Candy Reserve">') +
        row("Logo mark", '<input type="text" id="br-logo" value="' + esc(br.logoText) + '" maxlength="3" style="width:64px;text-align:center">') +
        "<h3>Colors</h3><div class='ps-swatch-row'>" +
        [["primary","Primary"],["secondary","Secondary"],["background","Background"],["text","Text"]].map(function (c) {
          return '<label class="ps-swatch"><input type="color" id="br-' + c[0] + '" value="' + esc(br[c[0]]) + '"><br>' + c[1] + "</label>";
        }).join("") + "</div>" +
        row("Heading font", sel("br-hfont", Object.keys(C.BRAND_FONTS), br.headingFont)) +
        row("Body font", sel("br-bfont", Object.keys(C.BRAND_FONTS), br.bodyFont)) +
        row("Button roundness", '<input type="range" id="br-radius" min="0" max="999" step="1" value="' + br.buttonRadius + '">') +
        '<div class="ps-card"><strong>' + esc(br.logoText || "♥") + " " + esc(br.name || "Your brand") + '</strong><small class="ps-note">Live brand preview</small>' +
        '<div class="ps-actions" style="padding:8px 0 0"><button class="ps-btn ps-save">Primary button</button><button class="ps-btn">Secondary</button></div></div>' +
        '<p class="ps-note">Tip: onboarding color schemes set Primary for you — fine-tune here any time.</p>';
      var bindBrand = function (id, key, num) { var el = document.getElementById(id); if (el) el.oninput = el.onchange = function (e) {
        br[key] = num ? +e.target.value : e.target.value; if (key === "primary") { s.accent = br.primary; s.pfp.frameColor = br.primary; }
        applyBrand(); renderPreview(); persist(); }; };
      bindBrand("br-name", "name"); bindBrand("br-logo", "logoText");
      ["primary","secondary","background","text"].forEach(function (k) { bindBrand("br-" + k, k); });
      bindBrand("br-hfont", "headingFont"); bindBrand("br-bfont", "bodyFont"); bindBrand("br-radius", "buttonRadius", true);
    } else if (state.panel === "history") {
      d.innerHTML = "<h2>↩ Undo history</h2><p class='ps-note'>Every change is labeled — tap one to jump back to before it. Redo brings it forward again.</p>" +
        '<div class="ps-quick"><button class="ps-btn" id="hist-undo"' + (history.length ? "" : " disabled") + '>↩ Undo</button>' +
        '<button class="ps-btn" id="hist-redo"' + (future.length ? "" : " disabled") + '>↪ Redo</button></div>' +
        '<div class="ps-hist">' + (history.length ? history.slice().reverse().map(function (e, i) {
          return '<button data-hist="' + (history.length - 1 - i) + '"><strong>' + esc(e.label) + "</strong><small>" +
            new Date(e.at).toLocaleTimeString() + " · tap to restore before this</small></button>";
        }).join("") : "<p class='ps-note'>No changes yet this session.</p>") + "</div>";
      $("#hist-undo").onclick = doUndo; $("#hist-redo").onclick = doRedo;
      d.querySelectorAll("[data-hist]").forEach(function (b) { b.onclick = function () {
        var idx = +b.dataset.hist, entry = history[idx]; if (!entry) return;
        future.push({ label: entry.label, at: Date.now(), json: snapJson() });
        history = history.slice(0, idx); restore(entry.json); syncUndo(); status("Restored before: " + entry.label);
      }; });
    } else if (state.panel === "presets") {
      d.innerHTML = "<h2>Starting looks</h2><p class='ps-note'>Tap a circle — your page reshapes instantly with placeholder content you replace.</p>" +
        '<p><button class="ps-btn ps-newpage" id="ps-newpage-2" style="width:100%">✦ New page from scratch</button></p>' +
        '<div class="ps-presets" style="flex-wrap:wrap">' + Object.keys(C.PRESETS).map(function (k) {
          var p = C.PRESETS[k];
          return '<button class="ps-preset' + (state.layout.preset === k ? " on" : "") + '" data-preset="' + k + '"><span class="dot" style="background:' + p.color + '">' + p.label[0] + "</span>" + esc(p.label) + "<small>" + esc(p.blurb) + "</small></button>";
        }).join("") + "</div>";
      d.querySelectorAll("[data-preset]").forEach(function (b) { b.onclick = function () { snapshot(); state.layout = C.presetLayout(b.dataset.preset); s.preset = b.dataset.preset; if (b.dataset.preset === "adult") status("Adult look applied — enable adult sales in Creator (ID-verified viewers, 3-month lock)."); renderAll(); }; });
      var np2 = $("#ps-newpage-2"); if (np2) np2.onclick = function () { openIntro(true); };
    } else if (state.panel === "add") {
      var tabs = '<div class="ps-tabs" role="tablist">' +
        [["elements","＋ Elements"],["sections","▦ Sections"]].map(function (t) {
          return '<button data-addtab="' + t[0] + '"' + (state.addTab === t[0] ? ' class="on"' : "") + ">" + t[1] + "</button>";
        }).join("") + "</div>";
      if (state.addTab === "sections") {
        d.innerHTML = "<h2>Add</h2>" + tabs + "<p class='ps-note'>Ready-made section groups — added to this page, drag them anywhere.</p>" +
          C.SECTION_TEMPLATES.map(function (t) {
            return '<div class="ps-card"><strong>' + t.icon + " " + esc(t.label) +
              (t.needsReview ? ' <span class="ps-review">needs review</span>' : "") + "</strong>" +
              '<small class="ps-note">' + esc(t.purpose) + " · " + t.blocks.map(function (b) { return C.BLOCKS[b].label; }).join(" + ") + "</small>" +
              '<div><button class="ps-btn" data-addsection="' + t.id + '">＋ Add section</button></div></div>';
          }).join("");
        d.querySelectorAll("[data-addsection]").forEach(function (b) { b.onclick = function () {
          var t = C.SECTION_TEMPLATES.filter(function (x) { return x.id === b.dataset.addsection; })[0];
          snapshot("Add section: " + t.label);
          t.blocks.forEach(function (bt) { state.layout.blocks.push({ id: bt + "-" + Date.now() + "-" + bt, type: bt, visible: true, audience: "public", blurred: false, paywalled: bt === "ppv" }); });
          renderAll(); status(t.label + " added" + (t.needsReview ? " — check prices/paywall before Save." : "."));
        }; });
      } else {
        d.innerHTML = "<h2>Add</h2>" + tabs + "<p class='ps-note'>Single building blocks for this page.</p>" +
          C.ELEMENTS.map(function (e) {
            return '<div class="ps-row"><label>' + e.icon + " " + esc(e.label) + '<small class="ps-note" style="display:block">' + esc(e.purpose) +
              '</small></label><button class="ps-btn" data-add="' + e.type + '">＋ Add</button></div>';
          }).join("") + "<h3>All section types</h3>" + Object.keys(C.BLOCKS).map(function (t) {
            return '<div class="ps-row"><label>' + C.BLOCKS[t].icon + " " + C.BLOCKS[t].label + '</label><button class="ps-btn" data-add="' + t + '">＋ Add</button></div>';
          }).join("");
        d.querySelectorAll("[data-add]").forEach(function (b) { b.onclick = function () { snapshot("Add " + C.BLOCKS[b.dataset.add].label); state.layout.blocks.push({ id: b.dataset.add + "-" + Date.now(), type: b.dataset.add, visible: true, audience: "public", blurred: false, paywalled: b.dataset.add === "ppv" }); renderAll(); }; });
      }
      d.querySelectorAll("[data-addtab]").forEach(function (b) { b.onclick = function () { state.addTab = b.dataset.addtab; renderDrawer(); sheetChrome(d, "Add"); }; });
    } else if (state.panel === "layers") {
      d.innerHTML = "<h2>Layers</h2><p class='ps-note'>Drag to reorder, eye to hide.</p>" + state.layout.blocks.map(function (b, i) {
        return '<div class="ps-layer' + (state.selected === i ? " sel" : "") + '" data-layer="' + i + '"><span class="ps-layer-grip">⠿</span> ' + C.BLOCKS[b.type].label +
          '<span class="ps-layer-tools"><button class="ps-chip ps-move" data-lmove="' + i + ':-1" aria-label="Move up"' + (i === 0 ? " disabled" : "") + '>↑</button>' +
          '<button class="ps-chip ps-move" data-lmove="' + i + ':1" aria-label="Move down"' + (i === state.layout.blocks.length - 1 ? " disabled" : "") + '>↓</button>' +
          '<button class="ps-chip" data-eye="' + i + '" aria-label="Show or hide">' + (b.visible ? "👁" : "🚫") + "</button></span></div>";
      }).join("");
      d.querySelectorAll("[data-lmove]").forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); var p = b.dataset.lmove.split(":"), from = +p[0], to = from + (+p[1]); if (to < 0 || to >= state.layout.blocks.length) return; snapshot(); state.layout.blocks = C.moveBlock(state.layout.blocks, from, to); state.selected = to; renderAll(); }; });
      d.querySelectorAll("[data-eye]").forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); snapshot(); var blk = state.layout.blocks[+b.dataset.eye]; blk.visible = !blk.visible; renderAll(); }; });
      d.querySelectorAll("[data-layer]").forEach(function (el) { el.onclick = function (e) { if (e.target.closest("button")) return; state.selected = +el.dataset.layer; renderInspector(); renderDrawer(); }; });
      dragify(d.querySelectorAll(".ps-layer-grip"), function (el) { return +el.closest("[data-layer]").dataset.layer; }, ".ps-layer", "layer");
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
        '<p class="ps-note">Every thread has 🚫 Block, 🔇 Silence, 🚩 Report up top, 📎 Send files, and a ⏳ self-destruct option (deletes in 5 hours).</p>';
      d.querySelectorAll("[data-thread]").forEach(function (b) { b.onclick = function () { openThread(b.dataset.thread); }; });
      d.querySelectorAll("[data-quick]").forEach(function (b) { b.onclick = function () { status("Quick reply ready: " + b.dataset.quick); }; });
    } else if (state.panel === "admin") {
      /* Team-only in live (operator/admin/mod + Chris). Preview shows the
         queue shape with examples. Live: GET /api/moderation. */
      var examples = [
        { kind: "nudity", severity: "high", detail: "Nudity detected without a verified legal sale — held for admin review.", legal: false, idv: false },
        { kind: "offsite-sale", severity: "high", detail: "May be taking a sale off-site (other-app, leave-platform).", legal: false, idv: false },
        { kind: "report", severity: "high", detail: "Member reported in inbox — reason attached.", legal: false, idv: false },
        { kind: "nudity", severity: "low", detail: "Nudity detected in a legal sale by an ID-verified adult seller.", legal: true, idv: true }
      ];
      d.innerHTML = "<h2>🛡 Admin panel</h2><p class='ps-note'>Team only. Nudity detections, off-site sales, reports and anything noteworthy land here — medium+ also pings the team. Verified legal sales stay up but are listed.</p>" +
        examples.map(function (f) {
          return '<div class="ps-flag sev-' + f.severity + '"><strong>' + esc(f.kind) + " · " + f.severity + "</strong>" +
            "<small>" + esc(f.detail) + "</small>" +
            '<span class="ps-chip' + (f.legal ? " on" : "") + '">legal sale: ' + (f.legal ? "yes" : "no") + "</span> " +
            '<span class="ps-chip' + (f.idv ? " on" : "") + '">ID-verified: ' + (f.idv ? "yes" : "no") + "</span>" +
            '<div><button class="ps-chip" data-flag-done>✓ Reviewed</button> <button class="ps-chip" data-flag-done>Dismiss</button></div></div>';
        }).join("");
      d.querySelectorAll("[data-flag-done]").forEach(function (b) { b.onclick = function () { b.closest(".ps-flag").style.opacity = "0.45"; status("Flag closed — recorded with who reviewed it."); }; });
    } else if (state.panel === "help") {
      d.innerHTML = "<h2>Help — for everyone</h2><input type='text' id='help-q' placeholder='Search help…' style='width:100%;margin-bottom:10px'><div id='help-list'></div>";
      var renderHelp = function (q) {
        $("#help-list").innerHTML = HELP.filter(function (h) { return !q || (h[0] + h[1]).toLowerCase().indexOf(q.toLowerCase()) >= 0; })
          .map(function (h) { return '<button class="ps-btn ps-help-q" data-h="' + esc(h[0]) + '">' + esc(h[0]) + "</button>"; }).join("") || "<p class='ps-note'>No match — message us from Inbox.</p>";
        d.querySelectorAll("[data-h]").forEach(function (b) { b.onclick = function () { var h = HELP.filter(function (x) { return x[0] === b.dataset.h; })[0]; openSheet("<h2>" + esc(h[0]) + "</h2><p>" + esc(h[1]) + "</p>"); }; });
      };
      renderHelp(""); $("#help-q").oninput = function (e) { renderHelp(e.target.value); };
    }
    sheetChrome(d, { dashboard: "Dashboard", presets: "Looks", add: "Add", pages: "Pages", layers: "Layers", brand: "Brand kit", history: "History", styles: "Styles", privacy: "Privacy", creator: "Creator", inbox: "Inbox", help: "Help", admin: "Admin" }[state.panel] || "Panel");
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
    var curPage = (state.layout.pages || []).filter(function (x) { return x.id === state.layout.currentPage; })[0];
    $("#ps-crumbs").textContent = "Profile › " + C.PRESETS[state.layout.preset].label + (curPage ? " › " + curPage.title : "") + (state.selected != null && state.layout.blocks[state.selected] ? " › " + C.BLOCKS[state.layout.blocks[state.selected].type].label : " › Canvas");
    if (s.mode === "code") {
      el.innerHTML = "<h2>Custom Code</h2><p class='ps-note'>Put what you want where you want. Preview updates live.</p>" +
        "<h3>Your HTML</h3><textarea id='in-html' placeholder='<h2>Welcome!</h2>'>" + esc(s.customHtml) + "</textarea>" +
        "<h3>Your CSS</h3><textarea id='in-css' placeholder='.ps-header{height:220px}'>" + esc(s.customCss) + "</textarea>" +
        '<p><button class="ps-btn" id="in-ref">📖 Reference book — tap to enlarge</button></p>';
      $("#in-html").oninput = function (e) { s.customHtml = e.target.value; renderPreview(); persist(); };
      $("#in-css").oninput = function (e) { s.customCss = e.target.value; renderPreview(); persist(); };
      $("#in-ref").onclick = openReference;
      sheetChrome(el, "Custom Code");
      return;
    }
    var b = state.selected != null ? state.layout.blocks[state.selected] : null;
    el.innerHTML = "<h2>Inspector</h2>" + (b
      ? "<p><strong>" + C.BLOCKS[b.type].icon + " " + C.BLOCKS[b.type].label + "</strong></p>" +
        '<p class="ps-note"><b>Why it is here:</b> ' + esc(C.BLOCK_WHY[b.type] || "") + "</p>" +
        '<div class="ps-ctx"><button class="ps-chip" id="in-up">↑ Move up</button><button class="ps-chip" id="in-down">↓ Move down</button>' +
        '<button class="ps-chip" id="in-dup">⧉ Duplicate</button><button class="ps-chip" id="in-hide">' + (b.visible ? "🚫 Hide" : "👁 Show") + "</button></div>" +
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
      $("#in-del").onclick = function () { snapshot("Remove " + C.BLOCKS[b.type].label); state.layout.blocks.splice(state.selected, 1); state.selected = null; renderAll(); };
      $("#in-up").onclick = function () { if (state.selected > 0) { snapshot("Move section up"); state.layout.blocks = C.moveBlock(state.layout.blocks, state.selected, state.selected - 1); state.selected--; renderAll(); } };
      $("#in-down").onclick = function () { if (state.selected < state.layout.blocks.length - 1) { snapshot("Move section down"); state.layout.blocks = C.moveBlock(state.layout.blocks, state.selected, state.selected + 1); state.selected++; renderAll(); } };
      $("#in-dup").onclick = function () { snapshot("Duplicate " + C.BLOCKS[b.type].label); var copy = JSON.parse(JSON.stringify(b)); copy.id = b.type + "-" + Date.now(); state.layout.blocks.splice(state.selected + 1, 0, copy); state.selected++; renderAll(); };
      $("#in-hide").onclick = function () { snapshot((b.visible ? "Hide " : "Show ") + C.BLOCKS[b.type].label); b.visible = !b.visible; renderAll(); };
    }
    sheetChrome(el, "Inspector");
  }

  /* ---------- inbox thread: Block / Silence / Report / files / self-destruct ----------
     Live wiring: POST /api/direct-messages actions block|silence|report,
     send {body, attachment, self_destruct}. Preview keeps local state so
     every control can be tried before publish. */
  var threadState = { blocked: {}, silenced: {}, msgs: {} };
  function openThread(name) {
    var blocked = !!threadState.blocked[name], silenced = !!threadState.silenced[name];
    var msgs = threadState.msgs[name] || (threadState.msgs[name] = []);
    var now = Date.now();
    msgs = threadState.msgs[name] = msgs.filter(function (m) { return !C.isExpired(m.expiresAt, now); });
    openSheet("<h2>" + esc(name) + "</h2>" +
      '<div class="ps-thread-tools">' +
      '<button class="ps-chip' + (blocked ? " on" : "") + '" id="th-block">🚫 ' + (blocked ? "Blocked — tap to unblock" : "Block") + "</button>" +
      '<button class="ps-chip' + (silenced ? " on" : "") + '" id="th-silence">🔇 ' + (silenced ? "Silenced" : "Silence") + "</button>" +
      '<button class="ps-chip" id="th-report">🚩 Report</button></div>' +
      '<div class="ps-thread-msgs" id="th-msgs">' + (msgs.length ? msgs.map(function (m) {
        return '<div class="ps-msg"><span>' + esc(m.body) + "</span>" +
          (m.file ? '<small>📎 ' + esc(m.file) + "</small>" : "") +
          '<small class="ps-msg-exp">⏳ ' + C.timeLeftLabel(m.expiresAt, now) + "</small></div>";
      }).join("") : "<p class='ps-note'>No messages yet. Normal messages delete after a day.</p>") + "</div>" +
      (blocked ? "<p class='ps-note'>You blocked this member — unblock to message them.</p>" : "") +
      "<textarea id='th-body' placeholder='Write a message…' " + (blocked ? "disabled" : "") + "></textarea>" +
      '<div class="ps-thread-tools">' +
      '<label class="ps-chip" for="th-file">📎 Send files</label><input type="file" id="th-file" hidden>' +
      '<span class="ps-note" id="th-file-name"></span>' +
      '<label class="ps-chip"><input type="checkbox" id="th-destruct"> ⏳ Self-destruct (5h)</label>' +
      '<button class="ps-btn ps-save" id="th-send" ' + (blocked ? "disabled" : "") + ">Send</button></div>");
    var fileName = "";
    $("#th-block").onclick = function () { threadState.blocked[name] = !blocked; status(threadState.blocked[name] ? "Blocked — they can't message you, you can't message them." : "Unblocked."); openThread(name); };
    $("#th-silence").onclick = function () { threadState.silenced[name] = !silenced; status(threadState.silenced[name] ? "Silenced — no notifications from them, they aren't told." : "Silence off."); openThread(name); };
    $("#th-report").onclick = function () {
      openSheet("<h2>🚩 Report " + esc(name) + "</h2><p class='ps-note'>Goes straight to the admin panel — Chris and the team see it.</p>" +
        "<textarea id='rp-reason' placeholder='What happened?'></textarea>" +
        '<p><button class="ps-btn ps-save" id="rp-send">Send report</button></p>');
      $("#rp-send").onclick = function () {
        if (!$("#rp-reason").value.trim()) return status("Say what happened first — a blank report helps nobody.");
        status("Report sent to the admin panel ✓"); openThread(name);
      };
    };
    $("#th-file").onchange = function (e) { fileName = e.target.files[0] ? e.target.files[0].name : ""; $("#th-file-name").textContent = fileName; };
    /* Short popup warning before self-destruct is armed. */
    $("#th-destruct").onchange = function (e) {
      if (!e.target.checked) return;
      openSheet("<h2>⏳ Self-destruct message</h2><p>" + esc(C.SELF_DESTRUCT_WARNING) + "</p>" +
        '<p><button class="ps-btn ps-save" id="sd-yes">Got it — 5 hours</button> <button class="ps-btn" id="sd-no">Cancel</button></p>');
      $("#sd-yes").onclick = function () { openThread(name); setTimeout(function () { var c = $("#th-destruct"); if (c) c.checked = true; }, 0); };
      $("#sd-no").onclick = function () { openThread(name); };
    };
    $("#th-send").onclick = function () {
      var body = $("#th-body").value.trim();
      if (!body && !fileName) return status("Write a message or attach a file.");
      var sd = $("#th-destruct").checked, sentAt = Date.now();
      var off = C.detectOffsiteSale(body);
      msgs.push({ body: body, file: fileName, expiresAt: C.messageExpiry(sentAt, sd), selfDestruct: sd });
      status(sd ? "Sent — self-destructs in 5 hours ⏳" : "Sent — deletes after a day." +
        (off.flagged ? " (Off-site sale wording gets flagged for admins.)" : ""));
      openThread(name);
    };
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

  /* ---------- intro onboarding (Rare Candy colors) ----------
     Shown on first profile setup, on Drag & Drop click before setup is
     done, and from "New page from scratch" (top bar + Looks panel).
     While setting up, visitors see "Setting up their profile…" —
     saving flips setupStatus to live and the chip disappears. */
  var intro = { step: 1, answers: null };
  function openIntro(fresh) {
    var ob = state.settings.onboarding;
    intro = { step: 1, answers: fresh
      ? { about: "", type: "", goals: [], scheme: "candy" }
      : { about: ob.about || "", type: ob.type || "", goals: (ob.goals || []).slice(), scheme: ob.scheme || "candy" } };
    state.settings.setupStatus = "setting-up";
    $("#ps-intro").hidden = false;
    renderIntro();
  }
  function closeIntro() { $("#ps-intro").hidden = true; }
  function introHead(step, title, sub) {
    return '<div class="ps-intro-brand"><span class="heart">♥</span> Rare Candy Reserve · Profile Studio' +
      '<span style="margin-left:auto;display:flex;gap:6px"><button class="ps-btn" id="in-help">? Help</button>' +
      '<button class="ps-btn" id="in-skip-top">Skip setup</button></span></div>' +
      "<h1>" + title + '</h1><p class="sub">' + sub + "</p>" +
      '<div class="ps-steps">' + [1,2,3,4].map(function (i) { return '<i class="' + (i <= step ? "on" : "") + '"></i>'; }).join("") + "</div>";
  }
  function wireIntroChrome() {
    var h = $("#in-help"), sk = $("#in-skip-top");
    if (sk) sk.onclick = skipIntro;
    if (h) h.onclick = function () {
      openSheet("<h2>? Setup help</h2><p>Four quick steps: what your page is about, what kind of page, goals + colors, then a <b>generation plan</b> showing the purpose of everything we will build and what needs your review (prices, paywall, adult, privacy) before anything goes live.</p>" +
        "<p>Nothing is locked in — drag, hide or remove anything later. <b>Skip setup</b> any time and pick a starting look yourself. Visitors see “Setting up their profile…” until you Save.</p>");
    };
  }
  function renderIntro() {
    var a = intro.answers, card = $("#ps-intro-card");
    if (intro.step === 1) {
      card.innerHTML = introHead(1, 'What is your page <span class="grad">all about?</span>',
        "Tell us in your own words — we will shape your profile around it. You can change everything later, nothing is locked in.") +
        '<textarea id="in-about" placeholder="e.g. I sell Pokémon cards and 3D-printed stands, custom orders welcome…">' + esc(a.about) + "</textarea>" +
        '<div class="ps-examples"><span class="ps-note">Need a starting line?</span>' +
        ["I sell handmade stuff, custom orders welcome","Musician — new songs + live shows","Streamer — games most nights 8pm","Creator — exclusive sets for subscribers"].map(function (x) {
          return '<button class="ps-chip" data-example="' + esc(x) + '">' + esc(x) + "</button>"; }).join("") + "</div>" +
        '<p class="ps-intro-err" id="in-err"></p>' +
        '<div class="ps-intro-actions"><button class="ps-btn" id="in-skip">Skip setup</button><span class="spacer"></span>' +
        '<button class="ps-btn ps-save" id="in-next">Next — pick a page type →</button></div>';
      wireIntroChrome();
      $("#in-about").oninput = function (e) { a.about = e.target.value; };
      card.querySelectorAll("[data-example]").forEach(function (b) { b.onclick = function () { a.about = b.dataset.example; renderIntro(); }; });
      $("#in-next").onclick = function () { intro.step = 2; renderIntro(); };
      $("#in-skip").onclick = skipIntro;
    } else if (intro.step === 2) {
      card.innerHTML = introHead(2, 'What kind of <span class="grad">page</span> are you making?',
        "Pick the closest one — your page starts with real sections and placeholder content in that style, ready to drag around.") +
        '<div class="ps-type-grid">' + C.PAGE_TYPES.map(function (t) {
          return '<button class="ps-type' + (a.type === t.id ? " on" : "") + '" data-type="' + t.id + '">' +
            '<span class="ic" style="background:' + t.color + '">' + t.icon + "</span><strong>" + esc(t.label) +
            (t.adult ? ' <span class="ps-18" style="position:static">18+</span>' : "") + "</strong><small>" + esc(t.blurb) + "</small></button>";
        }).join("") + "</div>" +
        '<p class="ps-intro-err" id="in-err"></p>' +
        '<div class="ps-intro-actions"><button class="ps-btn" id="in-back">← Back</button><span class="spacer"></span>' +
        '<button class="ps-btn ps-save" id="in-next">Next — goals + colors →</button></div>';
      wireIntroChrome();
      card.querySelectorAll("[data-type]").forEach(function (b) {
        b.onclick = function () { a.type = a.type === b.dataset.type ? "" : b.dataset.type; renderIntro(); };
      });
      $("#in-back").onclick = function () { intro.step = 1; renderIntro(); };
      $("#in-next").onclick = function () {
        var v = C.validateOnboarding(a);
        if (!v.ok) { $("#in-err").textContent = v.errors.join(" "); return; }
        intro.step = 3; renderIntro();
      };
    } else if (intro.step === 3) {
      card.innerHTML = introHead(3, 'Last bit — <span class="grad">goals + colors</span>',
        "What do you want this page to do for you? Pick any that fit, then choose your colors.") +
        '<div class="ps-goals">' + C.PAGE_GOALS.map(function (g) {
          return '<button class="ps-goal' + (a.goals.indexOf(g[0]) >= 0 ? " on" : "") + '" data-goal="' + g[0] + '">' + esc(g[1]) + "</button>";
        }).join("") + "</div><h3>Your colors</h3>" +
        '<div class="ps-schemes">' + Object.keys(C.COLOR_SCHEMES).map(function (k) {
          var sc = C.COLOR_SCHEMES[k];
          return '<button class="ps-scheme' + (a.scheme === k ? " on" : "") + '" data-scheme="' + k + '">' +
            '<span class="sw" style="background:' + sc.gradient + ';display:block"></span>' + esc(sc.label) + "</button>";
        }).join("") + "</div>" +
        '<div class="ps-intro-actions"><button class="ps-btn" id="in-back">← Back</button><span class="spacer"></span>' +
        '<button class="ps-btn ps-save" id="in-create">Next — see my generation plan →</button></div>';
      wireIntroChrome();
      card.querySelectorAll("[data-goal]").forEach(function (b) {
        b.onclick = function () {
          var i = a.goals.indexOf(b.dataset.goal);
          if (i >= 0) a.goals.splice(i, 1); else a.goals.push(b.dataset.goal);
          renderIntro();
        };
      });
      card.querySelectorAll("[data-scheme]").forEach(function (b) {
        b.onclick = function () { a.scheme = b.dataset.scheme; renderIntro(); };
      });
      $("#in-back").onclick = function () { intro.step = 2; renderIntro(); };
      $("#in-create").onclick = function () { intro.plan = C.generationPlan(a); intro.step = 4; renderIntro(); };
    } else if (intro.step === 4) {
      if (!intro.plan) intro.plan = C.generationPlan(a);
      var needs = intro.plan.filter(function (x) { return x.needsReview; }).length;
      card.innerHTML = introHead(4, 'Your <span class="grad">generation plan</span>',
        "Here is exactly what we will build, the purpose of each piece, and why. " +
        (needs ? needs + " item" + (needs > 1 ? "s need" : " needs") + " your review before selling/going live — they are flagged, never silently published." : "Nothing risky here.")) +
        '<div class="ps-plan">' + intro.plan.map(function (pl, i) {
          return '<div class="ps-plan-item"><h4><label><input type="checkbox" data-plan-include="' + i + '"' + (pl.include ? " checked" : "") + "> " + esc(pl.title) + "</label> " +
            (pl.needsReview ? '<span class="ps-review">needs review</span>' : '<span class="ps-ready">ready</span>') + "</h4>" +
            "<p><b>Purpose:</b> " + esc(pl.purpose) + "</p><p><b>Why:</b> " + esc(pl.why) + "</p></div>";
        }).join("") + "</div>" +
        '<div class="ps-intro-actions"><button class="ps-btn" id="in-back">← Back</button><span class="spacer"></span>' +
        '<button class="ps-btn ps-save" id="in-create">✦ Create my page</button></div>';
      wireIntroChrome();
      card.querySelectorAll("[data-plan-include]").forEach(function (cb) { cb.onchange = function () { intro.plan[+cb.dataset.planInclude].include = cb.checked; }; });
      $("#in-back").onclick = function () { intro.step = 3; renderIntro(); };
      $("#in-create").onclick = finishIntro;
    }
  }
  function skipIntro() {
    state.settings.onboarding.done = true;
    closeIntro(); renderAll();
    status("No problem — pick a starting look on the left, or tap ✦ New page from scratch any time. Visitors see “Setting up their profile…” until you Save.");
  }
  function finishIntro() {
    var a = intro.answers, preset = C.recommendPreset(a), scheme = C.COLOR_SCHEMES[a.scheme] || C.COLOR_SCHEMES.candy;
    var steps = ["Setting up your profile…", "Laying out your " + C.PRESETS[preset].label + " page…",
      "Painting it " + scheme.label + "…", "Ready — drag anything where you want it ♥"];
    $("#ps-intro-card").innerHTML = introHead(3, 'Building your <span class="grad">page</span>', "One sec — shaping it around your answers.") +
      '<div class="ps-building">' + steps.map(function (s, i) {
        return '<div data-build="' + i + '"><span class="tick">♥</span>' + esc(s) + "</div>";
      }).join("") + "</div>";
    steps.forEach(function (_, i) {
      setTimeout(function () {
        var el = document.querySelector('[data-build="' + i + '"]'); if (el) el.classList.add("on");
      }, 260 * (i + 1));
    });
    setTimeout(function () {
      snapshot("Create page from intro plan");
      state.layout = C.presetLayout(preset);
      var drop = C.planBlocksToDrop(intro.plan || []);
      if (drop.length) state.layout.blocks = state.layout.blocks.filter(function (b) { return drop.indexOf(b.type) < 0; });
      state.settings.plan = intro.plan || C.generationPlan(a);
      state.settings.planReviewed = [];
      state.settings.preset = preset;
      state.settings.mode = "dragdrop";
      state.settings.accent = scheme.accent;
      state.settings.pfp.frameColor = scheme.accent;
      state.settings.brand.primary = scheme.accent;
      state.settings.onboarding = { done: true, about: a.about.trim(), type: a.type, goals: a.goals.slice(), scheme: a.scheme };
      state.settings.setupStatus = "setting-up"; /* until first Save */
      document.documentElement.style.setProperty("--ps-accent", scheme.accent);
      document.querySelectorAll(".ps-modes button").forEach(function (x) { x.classList.toggle("on", x.dataset.mode === "dragdrop"); });
      state.panel = "dashboard";
      document.querySelectorAll(".ps-rail button").forEach(function (x) { x.classList.toggle("on", x.dataset.panel === "dashboard"); });
      closeIntro(); renderAll();
      var t = C.pageType(a.type);
      status("Your " + C.PRESETS[preset].label + " page is ready — Dashboard checklist shows what is left, including plan items that need review. Drag sections by their ⠿ handle, then Save to go live." +
        (t && t.adult ? " Adult sales still need turning on in Creator (ID-verified viewers, 3-month lock)." : ""));
    }, 260 * steps.length + 320);
  }
  $("#ps-newpage").onclick = function () { openIntro(true); };

  /* ---------- shared actions + command palette ---------- */
  function setPanel(panel) {
    state.panel = panel;
    document.querySelectorAll(".ps-rail button").forEach(function (x) { x.classList.toggle("on", x.dataset.panel === panel); });
    renderDrawer(); sheetChrome($("#ps-drawer"), panel);
    if (isMobile()) openSheetPanel("drawer");
    var btn = document.querySelector('.ps-rail button[data-panel="' + panel + '"]');
    if (btn) btn.scrollIntoView({ block: "nearest", inline: "center" });
  }
  function setDevice(mobile) {
    $("#ps-canvas").classList.toggle("phone", mobile);
    $("#ps-dev-desktop").classList.toggle("on", !mobile);
    $("#ps-dev-mobile").classList.toggle("on", mobile);
    if (mobile) state.mobilePreviewed = true;
    status(mobile ? "Mobile preview — how phone visitors see it." : "Desktop preview — full-width profile.");
  }
  function setMode(mode) {
    document.querySelectorAll(".ps-modes button").forEach(function (x) { x.classList.toggle("on", x.dataset.mode === mode); });
    state.settings.mode = mode;
    if (mode === "dragdrop" && !state.settings.onboarding.done) openIntro(false);
    if (mode === "merchant") { snapshot("Merchant mode layout"); state.layout = C.presetLayout(state.settings.creator.adultEnabled ? "adult" : "merchant"); state.panel = "creator"; }
    if (mode === "code") status("Custom Code: header area + reference book in the Inspector.");
    renderAll();
    if (isMobile() && mode === "code") openSheetPanel("inspector");
    else if (isMobile() && mode === "merchant") openSheetPanel("drawer");
    else if (isMobile()) closeSheets();
  }
  function savePage() {
    state.settings.setupStatus = "live";
    state.settings.onboarding.done = true;
    renderPreview(); persist();
    api("save", { settings: state.settings, layout: state.layout, menuLinks: state.menuLinks }).then(function (r) {
      status(r && r.ok ? "Saved to your profile ✓" : "Draft saved on this device — sign in on Heart Rise to publish it to your profile.");
      if (state.panel === "dashboard") renderDrawer();
    });
  }
  function runAction(action) {
    closePalette();
    if (!action) return;
    if (action === "intro") return openIntro(true);
    if (action === "save") return savePage();
    if (action === "undo") return doUndo();
    if (action === "redo") return doRedo();
    if (action.indexOf("preview:") === 0) return setDevice(action === "preview:mobile");
    if (action.indexOf("mode:") === 0) return setMode(action.slice(5));
    if (action.indexOf("panel:") === 0) {
      var parts = action.split(":");
      if (parts[2]) state.addTab = parts[2];
      return setPanel(parts[1]);
    }
  }
  var paletteSel = 0;
  function renderPalette() {
    var list = C.filterCommands($("#ps-palette-q").value);
    paletteSel = Math.max(0, Math.min(paletteSel, list.length - 1));
    $("#ps-palette-list").innerHTML = list.length ? list.map(function (c, i) {
      return '<button data-cmd="' + c.action + '"' + (i === paletteSel ? ' class="sel"' : "") + ">" + esc(c.label) + "</button>";
    }).join("") : "<p class='ps-note'>No tool matches — try “add”, “brand” or “inbox”.</p>";
    $("#ps-palette-list").querySelectorAll("[data-cmd]").forEach(function (b) { b.onclick = function () { runAction(b.dataset.cmd); }; });
    return list;
  }
  function openPalette() { $("#ps-palette").hidden = false; $("#ps-palette-q").value = ""; paletteSel = 0; renderPalette(); $("#ps-palette-q").focus(); }
  function closePalette() { var el = $("#ps-palette"); if (el) el.hidden = true; }
  $("#ps-palette-btn").onclick = openPalette;
  $("#ps-palette").addEventListener("click", function (e) { if (e.target === this) closePalette(); });
  $("#ps-palette-q").addEventListener("input", function () { paletteSel = 0; renderPalette(); });
  $("#ps-palette-q").addEventListener("keydown", function (e) {
    var list = C.filterCommands(this.value);
    if (e.key === "ArrowDown") { e.preventDefault(); paletteSel = Math.min(list.length - 1, paletteSel + 1); renderPalette(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); paletteSel = Math.max(0, paletteSel - 1); renderPalette(); }
    else if (e.key === "Enter" && list[paletteSel]) runAction(list[paletteSel].action);
    else if (e.key === "Escape") closePalette();
  });

  /* ---------- top bar / rail / save ---------- */
  document.querySelectorAll(".ps-modes button").forEach(function (b) {
    b.onclick = function () { setMode(b.dataset.mode); };
  });
  document.querySelectorAll(".ps-rail button").forEach(function (b) {
    b.onclick = function () {
      var wasOpen = isMobile() && state.panel === b.dataset.panel && $("#ps-drawer").classList.contains("sheet-open");
      document.querySelectorAll(".ps-rail button").forEach(function (x) { x.classList.remove("on"); }); b.classList.add("on");
      state.panel = b.dataset.panel; renderDrawer(); sheetChrome($("#ps-drawer"), b.textContent.trim());
      if (wasOpen) closeSheets(); else openSheetPanel("drawer");
      b.scrollIntoView({ block: "nearest", inline: "center" });
    };
  });
  $("#ps-undo").onclick = doUndo;
  $("#ps-redo").onclick = doRedo;
  $("#ps-dev-desktop").onclick = function () { setDevice(false); };
  $("#ps-dev-mobile").onclick = function () { setDevice(true); };
  $("#ps-hide").onclick = function () { $("#ps-shell").classList.toggle("hide-controls"); closeSheets(); };
  $("#ps-preview-btn").onclick = function () { $("#ps-shell").classList.add("hide-controls"); closeSheets(); status("Preview — exactly what visitors see. 👁 brings controls back."); };
  function api(action, payload) {
    if (!deviceId) return Promise.resolve(null);
    return fetch("/api/profile-studio", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(Object.assign({ device_id: deviceId, action: action }, payload || {})) })
      .then(function (r) { return r.json(); }).catch(function () { return null; });
  }
  $("#ps-save").onclick = savePage;
  function renderAll() { applyBrand(); renderPreview(); renderDrawer(); renderInspector(); sheetChrome($("#ps-drawer"), "Panel"); sheetChrome($("#ps-inspector"), state.settings.mode === "code" ? "Custom Code" : "Inspector"); persist(); syncUndo(); }
  $("#ps-status").onclick = function () { this.classList.toggle("expanded"); };
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openPalette(); }
    else if (e.key === "Escape") { closeSheets(); closePalette(); }
  });
  if (mqMobile.addEventListener) mqMobile.addEventListener("change", closeSheets);
  if (state.settings.accent) document.documentElement.style.setProperty("--ps-accent", state.settings.accent);
  /* Deep links: ?panel=dashboard|add|pages|brand|history|… , ?palette=1 */
  var panelParam = (location.search.match(/[?&]panel=([a-z]+)/) || [])[1];
  if (panelParam && document.querySelector('.ps-rail button[data-panel="' + panelParam + '"]')) {
    state.panel = panelParam;
    document.querySelectorAll(".ps-rail button").forEach(function (x) { x.classList.toggle("on", x.dataset.panel === panelParam); });
  }
  renderAll();
  if (/[?&]palette=1/.test(location.search)) openPalette();
  /* First profile setup (or ?setup=1) opens the intro right away. */
  else if (!panelParam && (!state.settings.onboarding.done || /[?&]setup=1/.test(location.search))) openIntro(false);
  if (deviceId) fetch("/api/profile-studio?device_id=" + encodeURIComponent(deviceId)).then(function (r) { return r.json(); }).then(function (r) {
    if (r && r.ok && r.layout) { state.settings = Object.assign(C.defaultSettings(), r.settings || {});
      state.settings.brand = Object.assign(C.defaultSettings().brand, state.settings.brand || {});
      state.settings.modules = Object.assign(C.defaultSettings().modules, state.settings.modules || {});
      state.layout = r.layout;
      if (!state.layout.pages || !state.layout.pages.length) { state.layout.pages = C.defaultPages(state.layout.menu); state.layout.pages[0].blocks = state.layout.blocks; state.layout.currentPage = state.layout.pages[0].id; }
      state.menuLinks = r.menuLinks || []; state.catalogues = r.catalogues || []; state.purchases = r.purchases || []; renderAll(); }
  }).catch(function () {});
})();
