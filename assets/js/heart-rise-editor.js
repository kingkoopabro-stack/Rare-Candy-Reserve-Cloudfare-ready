/* Heart Rise simple editor (Dec 13 2026, staged local — NOT live until Chris taps push)
   Wix-model front door: starter presets by default, ~20 background dropdown,
   fancy centered Drag & Drop button above Edit Profile, simple canvas with
   insert/drag/resize/fonts/links/buttons/pics/GIFs/cart/Content catalogue,
   age-gate censor preview, inbox pay-to-unlock UI (payment backend stubbed
   honestly — Square production not live). Full page design still uses the
   existing Puck editor at #/design (structured JSON, one renderer). */
(function () {
  "use strict";
  var BGS = [
    ["Midnight Neon", "linear-gradient(160deg,#0a0e1a,#1a0533)"], ["Candy Sunset", "linear-gradient(160deg,#ff2d95,#ff9a00)"],
    ["Ocean Wave", "linear-gradient(160deg,#003399,#00e5ff)"], ["Forest", "linear-gradient(160deg,#0a2a12,#2e7d32)"],
    ["Bubblegum", "linear-gradient(160deg,#ffd7ef,#ff2d95)"], ["Gold Stage", "linear-gradient(160deg,#161210,#c9962e)"],
    ["Arcade Grid", "repeating-linear-gradient(0deg,#070714 0 24px,#1a1a3a 24px 25px),repeating-linear-gradient(90deg,#070714 0 24px,#1a1a3a 24px 25px)"],
    ["Retro Cream", "linear-gradient(160deg,#fff6e5,#ffe0b2)"], ["Vampire Dark", "linear-gradient(160deg,#0d0d0d,#4a0000)"],
    ["Galaxy", "radial-gradient(circle at 30% 20%,#7c4dff,#0a0e1a 70%)"], ["Cotton Candy", "linear-gradient(160deg,#aee9ff,#ffc7ec)"],
    ["Matrix", "linear-gradient(160deg,#000,#003b00)"], ["Sunset Drive", "linear-gradient(180deg,#2b1055,#ff6a00)"],
    ["Mint Fresh", "linear-gradient(160deg,#e0fff4,#7fe7c4)"], ["Royal Purple", "linear-gradient(160deg,#2a0050,#7c4dff)"],
    ["Paper White", "linear-gradient(160deg,#ffffff,#e9ebee)"], ["Charcoal", "linear-gradient(160deg,#222,#000)"],
    ["Peach Soda", "linear-gradient(160deg,#ffe5d4,#ffb59e)"], ["Ice Blue", "linear-gradient(160deg,#dff6ff,#8fd8ff)"],
    ["Rainbow Silk", "linear-gradient(90deg,#ff2d95,#ff9a00,#ffee00,#33ff66,#00e5ff,#7c4dff)"]
  ];
  var PRESETS = [
    ["🎴 Card Shop", "Sell cards & collectibles", BGS[0][1]], ["🎵 Musician", "Songs, shows, merch", BGS[1][1]],
    ["🎨 Creator", "Art, files, commissions", BGS[9][1]], ["🛍️ Store", "Catalogue + cart buttons", BGS[5][1]],
    ["🌱 Nursery", "Plants & local pickup", BGS[3][1]], ["✨ Blank Canvas", "Start from scratch", BGS[16][1]]
  ];
  var state = { bg: BGS[0][1], preset: null, blocks: [], ageGate: false, cart: [] };
  try { var saved = JSON.parse(localStorage.getItem("hre-layout") || "null"); if (saved) state = Object.assign(state, saved); } catch (e) {}
  function save() { try { localStorage.setItem("hre-layout", JSON.stringify(state)); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  function mount() {
    var app = document.getElementById("dwc-app");
    if (!app || document.getElementById("hre-front")) return;
    var sec = document.createElement("section");
    sec.className = "hre"; sec.id = "hre-front";
    sec.innerHTML =
      "<h2>🎨 Make your page — pick a starter</h2>" +
      '<p class="hre-sub">Pick a preset, pick a background, then drag &amp; drop your stuff where you want it. Simple.</p>' +
      '<div class="hre-presets">' + PRESETS.map(function (p, i) {
        return '<button type="button" class="hre-preset' + (state.preset === i ? " sel" : "") + '" data-preset="' + i + '" style="background:' + p[2] + '"><b>' + p[0] + "</b><span>" + p[1] + "</span></button>";
      }).join("") + "</div>" +
      '<div class="hre-row"><label>🖼️ Background <select id="hre-bg">' +
      BGS.map(function (b) { return '<option value="' + esc(b[1]) + '"' + (state.bg === b[1] ? " selected" : "") + ">" + b[0] + "</option>"; }).join("") +
      "</select></label></div>" +
      '<button type="button" class="hre-dd" id="hre-open">✋ Drag &amp; Drop Editor</button>' +
      '<div class="hre-row">' +
      '<button type="button" class="hre-btn" id="hre-edit">✏️ Edit Profile</button>' +
      '<button type="button" class="hre-btn" id="hre-inbox-btn">📨 Inbox</button>' +
      '<button type="button" class="hre-btn" id="hre-content-btn">🛍️ Content / Catalogue</button>' +
      '<label class="hre-btn"><input type="checkbox" id="hre-age" ' + (state.ageGate ? "checked" : "") + "> 🔞 Age-restrict my page (18+ verified only)</label>" +
      "</div>" +
      '<p class="hre-note">Unverified / under-18 visitors see age-restricted pages censored. Selling, subscribe &amp; auto-sale buttons are ready in the editor — payments turn on when Square production is approved.</p>' +
      '<div id="hre-inbox"></div>';
    app.parentNode.insertBefore(sec, app);
    sec.querySelectorAll("[data-preset]").forEach(function (b) {
      b.addEventListener("click", function () {
        state.preset = Number(b.getAttribute("data-preset"));
        state.bg = PRESETS[state.preset][2]; save(); mountRefresh();
      });
    });
    document.getElementById("hre-bg").addEventListener("change", function (e) { state.bg = e.target.value; save(); });
    document.getElementById("hre-open").addEventListener("click", openCanvas);
    document.getElementById("hre-edit").addEventListener("click", function () {
      if (window.DWC && DWC.editProfile) DWC.editProfile(); else location.hash = "#/street";
    });
    document.getElementById("hre-content-btn").addEventListener("click", function () { openCanvas(true); });
    document.getElementById("hre-inbox-btn").addEventListener("click", renderInbox);
    document.getElementById("hre-age").addEventListener("change", function (e) { state.ageGate = e.target.checked; save(); });
  }
  function mountRefresh() { var old = document.getElementById("hre-front"); if (old) old.remove(); mount(); }

  function renderInbox() {
    var el = document.getElementById("hre-inbox");
    el.innerHTML = '<div class="hre-inbox"><h3>📨 Inbox</h3>' +
      '<div class="hre-msg"><b>Messages live in your Heart Rise inbox.</b><br>' +
      '<button type="button" class="hre-btn" onclick="location.hash=\'#/inbox\'">Open my inbox</button></div>' +
      '<div class="hre-msg">🔒 <b>Pay-to-unlock media:</b> senders can attach media behind a price; buyers unlock after payment. ' +
      '<span class="hre-note">UI ready — payment unlock turns on with Square production (not live yet, no fake charges).</span></div></div>';
  }

  function blockHTML(b) {
    if (b.type === "pic" || b.type === "gif") return '<img src="' + esc(b.text) + '" alt="">';
    if (b.type === "button") return '<button type="button" style="font:inherit;padding:10px 18px;border-radius:999px">' + esc(b.text) + "</button>";
    if (b.type === "link") return '<a href="' + esc(b.href || "#") + '" style="color:#00e5ff">' + esc(b.text) + "</a>";
    if (b.type === "cart") return "🛒 " + esc(b.text) + ' <button type="button" data-addcart="' + esc(b.text) + '">+ Add</button>';
    if (b.type === "subscribe") return "⭐ Subscribe — " + esc(b.text) + "/mo <span class='hre-note'>(payments pending Square)</span>";
    return esc(b.text);
  }

  function openCanvas(showCatalogue) {
    var wrap = document.createElement("div");
    wrap.className = "hre-canvas-wrap"; wrap.id = "hre-canvas-wrap";
    wrap.innerHTML =
      '<div class="hre-toolbar"><b>✋ Drag &amp; Drop</b>' +
      ["text", "heading", "button", "link", "pic", "gif", "cart", "subscribe"].map(function (t) {
        return '<button type="button" data-insert="' + t + '">+ ' + t + "</button>";
      }).join("") +
      '<button type="button" id="hre-cat">🛍️ Content</button>' +
      '<select id="hre-font"><option value="">Font</option><option>serif</option><option>monospace</option><option>cursive</option><option>Impact</option></select>' +
      '<button type="button" id="hre-del">🗑️ Delete selected</button>' +
      '<button type="button" id="hre-full">🎨 Full Puck editor</button>' +
      '<button type="button" id="hre-close">✓ Done</button>' +
      '<span id="hre-cartview"></span></div>' +
      '<div class="hre-canvas" id="hre-canvas" style="background:' + esc(state.bg) + '"></div>';
    document.body.appendChild(wrap);
    var canvas = wrap.querySelector("#hre-canvas");
    var selected = null;
    function draw() {
      canvas.innerHTML = state.blocks.map(function (b, i) {
        return '<div class="hre-block' + (selected === i ? " sel" : "") + (state.ageGate ? "" : "") +
          '" data-i="' + i + '" style="left:' + b.x + "px;top:" + b.y + "px;width:" + b.w + "px;font-family:" + esc(b.font || "inherit") + '">' + blockHTML(b) + "</div>";
      }).join("") + (state.ageGate ? '<div class="hre-note" style="position:absolute;bottom:8px;left:12px;color:#fff">🔞 Age-restricted: unverified visitors see this censored.</div>' : "");
      canvas.querySelectorAll(".hre-block").forEach(function (el) {
        el.addEventListener("pointerdown", function (ev) {
          if (ev.target.hasAttribute("data-addcart")) return;
          selected = Number(el.getAttribute("data-i")); draw();
          var b = state.blocks[selected], sx = ev.clientX - b.x, sy = ev.clientY - b.y;
          function move(e) { b.x = Math.max(0, e.clientX - sx); b.y = Math.max(0, e.clientY - sy); el.style.left = b.x + "px"; el.style.top = b.y + "px"; }
          function up() { document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up); b.w = el.offsetWidth; save(); }
          document.addEventListener("pointermove", move); document.addEventListener("pointerup", up);
        });
        el.addEventListener("dblclick", function () {
          var b = state.blocks[Number(el.getAttribute("data-i"))];
          var t = prompt("Edit text / image URL:", b.text); if (t != null) { b.text = t; save(); draw(); }
        });
      });
      canvas.querySelectorAll("[data-addcart]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          state.cart.push(btn.getAttribute("data-addcart")); save();
          wrap.querySelector("#hre-cartview").textContent = "🛒 Cart: " + state.cart.join(", ");
        });
      });
    }
    if (!state.blocks.length) {
      state.blocks = [
        { type: "heading", text: "Your name here", x: 30, y: 30, w: 280 },
        { type: "text", text: "Double-click any block to edit. Drag to move, corner to resize.", x: 30, y: 110, w: 320 },
        { type: "cart", text: "My first item — $10", x: 30, y: 200, w: 260 }
      ];
    }
    draw();
    wrap.querySelectorAll("[data-insert]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var t = btn.getAttribute("data-insert");
        var def = { text: "New text", heading: "Heading", button: "Click me", link: "My link", pic: "images/steady-heart.svg", gif: "images/memes/rickroll.gif", cart: "Item — $10", subscribe: "$5" }[t];
        state.blocks.push({ type: t, text: def, x: 40 + state.blocks.length * 18, y: 40 + state.blocks.length * 18, w: 240, href: "#" });
        save(); draw();
      });
    });
    wrap.querySelector("#hre-font").addEventListener("change", function (e) {
      if (selected != null && state.blocks[selected]) { state.blocks[selected].font = e.target.value; save(); draw(); }
    });
    wrap.querySelector("#hre-del").addEventListener("click", function () {
      if (selected != null) { state.blocks.splice(selected, 1); selected = null; save(); draw(); }
    });
    wrap.querySelector("#hre-full").addEventListener("click", function () { wrap.remove(); location.hash = "#/design"; });
    wrap.querySelector("#hre-close").addEventListener("click", function () { save(); wrap.remove(); });
    function catalogue() {
      var cat = document.createElement("div"); cat.className = "hre-catalogue";
      cat.innerHTML = "<h2>🛍️ Content catalogue</h2><p>Your items, pictures and prices. Buyers pay immediately at checkout once Square production is on. " +
        "Or link an external catalogue to save bandwidth: <input id='hre-ext' placeholder='https://…' style='padding:8px;border-radius:8px;width:min(420px,90%)'></p>" +
        '<div class="hre-cat-grid">' + state.blocks.filter(function (b) { return b.type === "cart" || b.type === "subscribe"; }).map(function (b) {
          return '<div class="hre-cat-item">' + blockHTML(b) + "</div>";
        }).join("") + '</div><p><button type="button" class="hre-btn" id="hre-cat-close">← Back to my page</button></p>';
      canvas.appendChild(cat);
      cat.querySelector("#hre-cat-close").addEventListener("click", function () { cat.remove(); });
    }
    wrap.querySelector("#hre-cat").addEventListener("click", catalogue);
    if (showCatalogue) catalogue();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
  window.HeartRiseEditor = { mount: mount, openCanvas: openCanvas, backgrounds: BGS, presets: PRESETS };
})();
