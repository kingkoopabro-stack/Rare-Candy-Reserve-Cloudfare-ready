/* ============================================================
   RCR TOOLS — Snap & Grade, Filter Mode, Card Generator
   (Dec 6, 2026) Shared helpers + Snap & Grade.
   No external libraries. No Stripe. PayPal is the checkout.
   HONESTY RULES (shop owner, non-negotiable):
   - Never present a grade as a real PSA/CGC/BGS grade.
   - Never invent a price — if the API returns nothing, say so.
   - Never claim the fake check is definitive.
   ============================================================ */

/* ---------- shared helpers (top-level: used by all three tools) ---------- */
function rcrEsc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
function rcrMoney(n){ return "$" + Number(n).toFixed(2); }
function rcrIsSignedIn(){
  try { return !!(localStorage.getItem("dwc-device-id") && localStorage.getItem("dwc-header-user")); } catch(e){ return false; }
}
/* Share row used by Filter Mode + Card Generator. The social buttons
   open the platform share page with this page's URL — they do NOT
   upload the image itself (no platform lets a plain link do that). */
function rcrShareRowHTML(){
  var url = encodeURIComponent(location.href);
  var here = rcrIsSignedIn()
    ? '<button class="btn" type="button" onclick="rcrShareHere()">Share on Heart Rise</button>'
    : '<a class="btn ghost" href="community.html">Sign in to share on Heart Rise</a>';
  return '<div class="rcr-share-row">' +
    '<button class="btn" type="button" onclick="rcrCopyLink()">Copy link</button>' +
    '<a class="btn ghost" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?url=' + url + '">Share on X</a>' +
    '<a class="btn ghost" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=' + url + '">Share on Facebook</a>' +
    '<a class="btn ghost" target="_blank" rel="noopener" href="https://www.instagram.com/">Share on Instagram</a>' +
    here + '</div>' +
    '<p class="rcr-note">Sharing sends the page link, not the image file itself — download the picture first if you want to post the actual image.</p>';
}
window.rcrCopyLink = function(){
  var u = location.href;
  function done(){ alert("Link copied:\n" + u); }
  if(navigator.clipboard && navigator.clipboard.writeText){ navigator.clipboard.writeText(u).then(done, function(){ prompt("Copy this link:", u); }); }
  else { prompt("Copy this link:", u); }
};
window.rcrShareHere = function(){
  /* Heart Rise sharing is a post with the page link. We do not fake a
     post — this opens the community page where the member can post it. */
  alert("Opening Heart Rise — paste the page link into a new post to share it there.");
  location.href = "community.html";
};
/* Download a canvas as PNG. */
function rcrDownloadCanvas(canvas, filename){
  if(canvas.toBlob){
    canvas.toBlob(function(blob){
      if(!blob){ alert("Could not make the image file — try again."); return; }
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a); a.click();
      setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 500);
    }, "image/png");
  } else {
    var a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
  }
}
function rcrDownloadDataURL(dataUrl, filename){
  var a = document.createElement("a");
  a.href = dataUrl; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
}

/* ============================================================
   ADAPTIVE CIRCULAR CROP EDITOR (Dec 6, 2026)
   "Set as profile picture" — direct, no download-and-upload
   round trip. Opens a modal over a greyed-out page (same idea as
   the loading overlay: the user cannot tap anything else while
   cropping). The source image shows inside a CIRCULAR viewport —
   the circle is the profile-picture frame. The user drags the
   image to pan it and uses the slider to zoom, so they choose how
   much of the photo shows (zoom in for a tight face crop, zoom
   out to show more of the picture). On save, the cropped circle
   is rendered to a 512x512 JPEG and sent straight to POST
   /api/profile as { device_id, avatar: { dataBase64, mimeType } }
   — a partial save: the server fills the username from the
   existing row and only writes avatar_blob_key, so nothing else
   on the profile is touched. Never claims success until the API
   returns ok with no avatar_error.
   Usage: rcrOpenCircleCrop(source, opts) where source is a canvas,
   Blob, data URL, image URL, or HTMLImageElement, and opts is
   { title, onSaved }.
   ============================================================ */
var rcrCropState = null; // active editor, or null

function rcrCropLoadSource(source){
  return new Promise(function(resolve){
    if(!source){ resolve(null); return; }
    if(source instanceof HTMLImageElement){
      if(source.complete && source.naturalWidth){ resolve({ img: source, revoke: null }); }
      else {
        source.onload = function(){ resolve({ img: source, revoke: null }); };
        source.onerror = function(){ resolve(null); };
      }
      return;
    }
    if(source instanceof HTMLCanvasElement){
      var img = new Image();
      img.onload = function(){ resolve({ img: img, revoke: null }); };
      img.onerror = function(){ resolve(null); };
      img.src = source.toDataURL("image/png");
      return;
    }
    if(typeof Blob !== "undefined" && source instanceof Blob){
      var url = URL.createObjectURL(source);
      var img2 = new Image();
      img2.onload = function(){ resolve({ img: img2, revoke: url }); };
      img2.onerror = function(){ try { URL.revokeObjectURL(url); } catch(e){} resolve(null); };
      img2.src = url;
      return;
    }
    if(typeof source === "string"){
      var img3 = new Image();
      img3.onload = function(){ resolve({ img: img3, revoke: null }); };
      img3.onerror = function(){ resolve(null); };
      img3.src = source;
      return;
    }
    resolve(null);
  });
}
function rcrCanvasToBlob(canvas, type, quality){
  return new Promise(function(resolve){
    if(canvas.toBlob){ canvas.toBlob(function(b){ resolve(b || null); }, type, quality); }
    else {
      try {
        var parts = canvas.toDataURL(type, quality).split(",");
        var bin = atob(parts[1] || "");
        var bytes = new Uint8Array(bin.length);
        for(var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        resolve(new Blob([bytes], { type: type }));
      } catch(e){ resolve(null); }
    }
  });
}
function rcrBlobToBase64(blob){
  return new Promise(function(resolve){
    var r = new FileReader();
    r.onload = function(){ var p = String(r.result || "").split(","); resolve(p[1] || ""); };
    r.onerror = function(){ resolve(""); };
    r.readAsDataURL(blob);
  });
}
/* The one call that sets the profile picture. Partial save: only
   device_id + avatar are sent, so the server only writes
   avatar_blob_key. Returns { ok, error?, avatar_url? }. A save
   that returns ok:true but sets avatar_error means the picture
   did NOT stick — that counts as a failure here. */
async function rcrSetProfileAvatar(dataBase64, mimeType){
  var deviceId = null;
  try { deviceId = localStorage.getItem("dwc-device-id"); } catch(e){}
  if(!deviceId) return { ok: false, error: "Sign in first — your profile picture lives on your account." };
  try {
    var res = await fetch("/api/profile", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ device_id: deviceId, avatar: { dataBase64: dataBase64, mimeType: mimeType } })
    });
    var data = await res.json().catch(function(){ return null; });
    if(!data) return { ok: false, error: "The save didn't come back — check your connection and try again." };
    if(data.error) return { ok: false, error: data.error };
    if(data.avatar_error) return { ok: false, error: data.avatar_error };
    if(!data.ok) return { ok: false, error: "The save didn't go through — try again." };
    var url = (data.profile && (data.profile.avatar_url || data.profile.avatar)) || null;
    return { ok: true, avatar_url: url };
  } catch(err){
    return { ok: false, error: "Couldn't reach the site — check your connection and try again." };
  }
}
window.rcrCloseCircleCrop = function(){
  if(rcrCropState){
    if(rcrCropState.revoke){ try { URL.revokeObjectURL(rcrCropState.revoke); } catch(e){} }
    if(rcrCropState.overlay && rcrCropState.overlay.parentNode) rcrCropState.overlay.parentNode.removeChild(rcrCropState.overlay);
    rcrCropState = null;
  }
  try { document.body.style.overflow = ""; } catch(e){}
};
window.rcrOpenCircleCrop = async function(source, opts){
  opts = opts || {};
  if(!rcrIsSignedIn()){ alert("Sign in first — your profile picture lives on your account."); location.href = "community.html"; return; }
  rcrCloseCircleCrop();
  showLoading("Loading your picture…");
  var loaded = await rcrCropLoadSource(source);
  hideLoading();
  if(!loaded || !loaded.img || !loaded.img.naturalWidth){
    alert("Could not read that picture — try capturing or generating it again.");
    return;
  }
  var img = loaded.img;
  var overlay = document.createElement("div");
  overlay.className = "rcr-crop-overlay";
  overlay.innerHTML =
    '<div class="rcr-crop-panel" role="dialog" aria-label="Crop your profile picture">' +
    '<h2>' + rcrEsc(opts.title || "Crop your profile picture") + '</h2>' +
    '<p class="rcr-note">Drag the picture to move it, and use the slider to zoom — choose how much of it shows inside the circle. That circle is your new profile picture.</p>' +
    '<div class="rcr-crop-circle" id="rcrCropCircle"><img id="rcrCropImg" alt="Your picture, cropped to a circle"></div>' +
    '<div class="rcr-crop-zoom"><span>Show more</span><input id="rcrCropZoom" type="range" min="1" max="3" step="0.01" value="1" aria-label="Zoom: slide right to show less of the picture, left to show more"><span>Show less</span></div>' +
    '<p style="text-align:center;margin:6px 0 0"><button class="btn ghost" type="button" id="rcrCropReset">Reset</button></p>' +
    '<p class="rcr-crop-status" id="rcrCropStatus"></p>' +
    '<p style="text-align:center;margin:12px 0 0"><button class="btn" type="button" id="rcrCropSave">Save as profile picture</button> <button class="btn ghost" type="button" id="rcrCropCancel">Cancel</button></p>' +
    '</div>';
  document.body.appendChild(overlay);
  try { document.body.style.overflow = "hidden"; } catch(e){}
  var st = { img: img, zoom: 1, panX: 0, panY: 0, dragging: false, startX: 0, startY: 0, startPanX: 0, startPanY: 0 };
  rcrCropState = { overlay: overlay, state: st, opts: opts, revoke: loaded.revoke };
  var circle = overlay.querySelector("#rcrCropCircle");
  var cimg = overlay.querySelector("#rcrCropImg");
  cimg.src = img.src;
  var statusEl = overlay.querySelector("#rcrCropStatus");
  var saveBtn = overlay.querySelector("#rcrCropSave");
  var zoomEl = overlay.querySelector("#rcrCropZoom");
  function setStatus(msg, cls){
    if(!statusEl) return;
    statusEl.textContent = msg || "";
    statusEl.className = "rcr-crop-status" + (cls ? " " + cls : "");
  }
  /* Render: the image covers the circle (like object-fit: cover),
     scaled by the zoom, panned by the drag. Pan is clamped so the
     image always covers the circle — it can never slide out and
     show empty space. */
  function render(){
    var D = circle.clientWidth;
    if(!D) return;
    var iw = img.naturalWidth, ih = img.naturalHeight;
    var s0 = Math.max(D / iw, D / ih);
    var dw = iw * s0 * st.zoom, dh = ih * s0 * st.zoom;
    var maxX = Math.max(0, (dw - D) / 2), maxY = Math.max(0, (dh - D) / 2);
    st.panX = Math.max(-maxX, Math.min(maxX, st.panX));
    st.panY = Math.max(-maxY, Math.min(maxY, st.panY));
    cimg.style.width = dw + "px";
    cimg.style.height = dh + "px";
    cimg.style.transform = "translate(-50%,-50%) translate(" + st.panX + "px," + st.panY + "px)";
  }
  /* Drag to pan — pointer events cover mouse and touch. The circle
     has touch-action:none in CSS so a touch drag moves the picture
     instead of scrolling the page. */
  circle.addEventListener("pointerdown", function(e){
    st.dragging = true;
    st.startX = e.clientX; st.startY = e.clientY;
    st.startPanX = st.panX; st.startPanY = st.panY;
    circle.classList.add("dragging");
    try { circle.setPointerCapture(e.pointerId); } catch(err){}
    e.preventDefault();
  });
  circle.addEventListener("pointermove", function(e){
    if(!st.dragging) return;
    st.panX = st.startPanX + (e.clientX - st.startX);
    st.panY = st.startPanY + (e.clientY - st.startY);
    render();
  });
  function endDrag(){ st.dragging = false; circle.classList.remove("dragging"); }
  circle.addEventListener("pointerup", endDrag);
  circle.addEventListener("pointercancel", endDrag);
  zoomEl.addEventListener("input", function(){
    st.zoom = parseFloat(zoomEl.value) || 1;
    render();
  });
  overlay.querySelector("#rcrCropReset").addEventListener("click", function(){
    st.zoom = 1; st.panX = 0; st.panY = 0;
    zoomEl.value = "1";
    render();
  });
  overlay.querySelector("#rcrCropCancel").addEventListener("click", function(){ rcrCloseCircleCrop(); });
  overlay.addEventListener("click", function(e){ if(e.target === overlay) rcrCloseCircleCrop(); });
  saveBtn.addEventListener("click", async function(){
    saveBtn.disabled = true;
    setStatus("");
    showLoading("Saving your profile picture…");
    try {
      /* Render the cropped circle to a 512x512 JPEG — same size and
         quality as the profile editor's avatar shrinker (512px,
         JPEG 0.85, well under the 1.5 MB avatar cap). The output is
         a square with a white background and the photo clipped to a
         circle; the profile picture displays in a circle, so the
         white corners never show. */
      var S = 512;
      var D = circle.clientWidth || 320;
      var k = S / D;
      var iw = img.naturalWidth, ih = img.naturalHeight;
      var s0 = Math.max(D / iw, D / ih);
      var dw = iw * s0 * st.zoom * k, dh = ih * s0 * st.zoom * k;
      var px = st.panX * k, py = st.panY * k;
      var cv = document.createElement("canvas");
      cv.width = S; cv.height = S;
      var x = cv.getContext("2d");
      x.fillStyle = "#ffffff"; x.fillRect(0, 0, S, S);
      x.save();
      x.beginPath(); x.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); x.clip();
      x.drawImage(img, (S - dw) / 2 + px, (S - dh) / 2 + py, dw, dh);
      x.restore();
      var blob = await rcrCanvasToBlob(cv, "image/jpeg", 0.85);
      if(!blob) throw new Error("render");
      var b64 = await rcrBlobToBase64(blob);
      if(!b64) throw new Error("encode");
      var res = await rcrSetProfileAvatar(b64, "image/jpeg");
      hideLoading();
      if(!res.ok){
        /* Failure: say so plainly and keep the editor open so the
           member can retry — never claim it saved when it didn't. */
        saveBtn.disabled = false;
        setStatus(res.error || "The save didn't go through — try again.", "err");
        try { document.body.style.overflow = "hidden"; } catch(e){}
        return;
      }
      setStatus("Your profile picture is updated ✓", "ok");
      if(opts.onSaved){ try { opts.onSaved(res); } catch(e){} }
      setTimeout(function(){ rcrCloseCircleCrop(); }, 1400);
    } catch(err){
      hideLoading();
      saveBtn.disabled = false;
      setStatus("Could not save the picture — try again.", "err");
      try { document.body.style.overflow = "hidden"; } catch(e){}
    }
  });
  /* First paint once the panel is laid out (clientWidth is 0 before
     it is in the document flow). */
  requestAnimationFrame(function(){ render(); });
  window.addEventListener("resize", render);
};

(function(){
"use strict";

/* ---------- shared: loading overlay ---------- */
/* The spinner image is images/loading-cat.jpg (Smudge the white table
   cat, 320x320). If it ever fails to load, a plain CSS circle spinner
   shows instead, so nothing breaks. While loading, the overlay covers
   the whole viewport and blocks every click; the page behind it is
   greyed out. */
var overlayEl = null;
function ensureOverlay(){
  if(overlayEl) return overlayEl;
  var o = document.createElement("div");
  o.id = "rcr-loading-overlay";
  o.setAttribute("aria-hidden", "true");
  o.innerHTML =
    '<img class="rcr-loading-cat" src="images/loading-cat.jpg" alt="" onerror="this.style.display=\'none\';var f=this.parentNode.querySelector(\'.rcr-loading-fallback\');if(f)f.style.display=\'block\';">' +
    '<div class="rcr-loading-fallback" style="display:none"></div>' +
    '<div class="rcr-loading-label">Working on it…</div>';
  document.body.appendChild(o);
  overlayEl = o;
  return o;
}
window.showLoading = function(label){
  var o = ensureOverlay();
  var l = o.querySelector(".rcr-loading-label");
  if(l) l.textContent = label || "Working on it…";
  o.classList.add("on");
  try { document.body.style.overflow = "hidden"; } catch(e){}
};
window.hideLoading = function(){
  var o = ensureOverlay();
  o.classList.remove("on");
  try { document.body.style.overflow = ""; } catch(e){}
};

/* ============================================================
   SNAP & GRADE (chart-prices.html)
   Photo + card identity + 4 condition inputs -> raw price from
   the existing /api/chart-prices endpoint, a THEORETICAL grade
   estimate, and a Real-or-Fake checklist verdict.
   5 free uses per device (localStorage). After that, a $3.00/month
   subscribe panel (PayPal, first month $3.00 — recurring billing is
   set up by the shop, no plan ID is invented here).
   ============================================================ */
var SNAP_USES_KEY = "rcr-snapgrade-uses";
var SNAP_FREE = 5;
function snapUses(){
  try { return parseInt(localStorage.getItem(SNAP_USES_KEY) || "0", 10) || 0; } catch(e){ return 0; }
}
function snapUsesLeft(){ return Math.max(0, SNAP_FREE - snapUses()); }
function snapBumpUses(){
  try { localStorage.setItem(SNAP_USES_KEY, String(snapUses() + 1)); } catch(e){}
}
function snapRefreshUsesLabel(){
  var el = document.getElementById("snapUsesLabel");
  if(el) el.innerHTML = "<b>" + snapUsesLeft() + " of " + SNAP_FREE + " free uses left</b> on this device.";
  var sub = document.getElementById("snapSubscribe");
  if(sub) sub.style.display = snapUsesLeft() <= 0 ? "block" : "none";
}

/* Photo: upload or phone camera. Preview shown; the photo is a
   visual reference only — the grade comes from the condition inputs,
   never from an automated look at the photo. */
var snapPhotoDataUrl = null;
window.snapPhotoPicked = function(input){
  var f = input.files && input.files[0];
  if(!f) return;
  if(!/^image\//.test(f.type)){ alert("That file is not an image — pick a photo."); return; }
  var r = new FileReader();
  r.onload = function(){
    snapPhotoDataUrl = r.result;
    var img = document.getElementById("snapPreview");
    if(img){ img.src = snapPhotoDataUrl; img.style.display = "block"; }
    var note = document.getElementById("snapPhotoNote");
    if(note) note.textContent = "Photo attached — it is a visual reference only. The grade below comes from the condition you pick, not from the photo.";
  };
  r.readAsDataURL(f);
};

/* Theoretical grade: each condition maps to a score (Mint 10, Light
   wear 8, Moderate wear 6, Heavy wear 4). The score blends the
   average with the worst condition, so one rough corner caps the
   grade. Shown as a range, and labelled THEORETICAL every time. */
var COND_SCORE = { mint: 10, light: 8, moderate: 6, heavy: 4 };
function theoreticalGrade(vals){
  var scores = vals.map(function(v){ return COND_SCORE[v] == null ? 10 : COND_SCORE[v]; });
  var avg = scores.reduce(function(a, b){ return a + b; }, 0) / scores.length;
  var worst = Math.min.apply(null, scores);
  var score = avg * 0.6 + worst * 0.4;
  if(score >= 9.5) return "about 9–10";
  if(score >= 8.5) return "about 8–9";
  if(score >= 7.5) return "about 7–8";
  if(score >= 6.5) return "about 6–7";
  if(score >= 5.0) return "about 5–6";
  return "about 4–5";
}

/* Real-or-Fake checklist: the user taps Pass / Fail on each check.
   0 fails = Looks real. 1 fail = Suspicious. 2+ fails = Likely fake.
   This is a guide only — only a professional grading service can
   definitively authenticate a card. */
var FAKE_CHECKS = [
  { id: "print", label: "Print is sharp — text and art are crisp, not blurry or pixelated" },
  { id: "text", label: "Text is right — no misspellings, correct font, attack text matches the real card" },
  { id: "stock", label: "Card stock feels firm and layered, not flimsy or waxy" },
  { id: "light", label: "Light test — the card blocks most light (dark inner layer)" },
  { id: "holo", label: "Holo looks right — crisp pattern inside the art window, shifts cleanly when tilted" },
  { id: "borders", label: "Borders are even and the back is sharp with the right colors" }
];
var fakeState = {};
window.snapCheck = function(id, pass, btn){
  fakeState[id] = !!pass;
  var row = btn.closest(".rcr-check-row");
  if(row){
    var ps = row.querySelectorAll("button");
    ps.forEach(function(b){ b.classList.remove("on-pass", "on-fail"); });
    btn.classList.add(pass ? "on-pass" : "on-fail");
  }
};
function fakeVerdict(){
  var fails = 0, answered = 0;
  FAKE_CHECKS.forEach(function(c){ if(fakeState[c.id] === true) answered++; else if(fakeState[c.id] === false){ answered++; fails++; } });
  if(answered < FAKE_CHECKS.length) return { cls: "susp", text: "Answer all 6 checks for a verdict — you have " + answered + " of 6 so far.", done: false };
  if(fails === 0) return { cls: "real", text: "Looks real — every check passed. Still not a guarantee: only a professional grading service can definitively authenticate a card.", done: true };
  if(fails === 1) return { cls: "susp", text: "Suspicious — check again. One check failed. Compare it side by side with a card you know is real before you buy or sell.", done: true };
  return { cls: "fake", text: "Likely fake — " + fails + " checks failed. Do not buy or sell it as real. Get it checked by the shop or a professional grading service.", done: true };
}

/* Raw price: reuse the same /api/chart-prices endpoint the lookup
   form uses. No grade is sent — this is the raw market price. If
   the API returns nothing, we say so instead of inventing a price. */
async function snapFetchRawPrice(name, number, set, game){
  var params = new URLSearchParams({ name: name, game: game || "pokemon" });
  if(number) params.set("number", number);
  if(set) params.set("set", set);
  try {
    var res = await fetch("/api/chart-prices?" + params.toString());
    var data = await res.json();
    if(!data || !data.ok) return { error: (data && data.error) || "The price check didn't come back." };
    if(data.raw && data.raw.market_cents != null) return { cents: data.raw.market_cents, card: data.card_name, setName: data.set_name, numberOut: data.number, source: data.source, low: data.raw.low_cents, mid: data.raw.mid_cents, high: data.raw.high_cents };
    return { error: null, none: true, card: data.card_name };
  } catch(err){ return { error: "The price check didn't come back — check your connection and try again." }; }
}

window.snapGradeSubmit = async function(e){
  if(e) e.preventDefault();
  var out = document.getElementById("snapResult");
  var name = (document.getElementById("snapName") || {}).value || "";
  name = name.trim();
  if(name.length < 2){ if(out) out.innerHTML = '<p class="dwc-chart-error">Type at least 2 letters of the card name first.</p>'; return false; }
  if(snapUsesLeft() <= 0){ snapRefreshUsesLabel(); if(out) out.innerHTML = '<p class="dwc-chart-error">Your 5 free Snap &amp; Grade uses are done — subscribe below for unlimited uses.</p>'; return false; }
  var number = ((document.getElementById("snapNumber") || {}).value || "").trim();
  var set = ((document.getElementById("snapSet") || {}).value || "").trim();
  var game = (document.getElementById("snapGame") || {}).value || "pokemon";
  var vals = ["snapCorners", "snapEdges", "snapSurface", "snapCentering"].map(function(id){
    var el = document.getElementById(id); return el ? el.value : "mint";
  });
  showLoading("Pricing & grading your card…");
  var price = await snapFetchRawPrice(name, number, set, game);
  var grade = theoreticalGrade(vals);
  var verdict = fakeVerdict();
  snapBumpUses();
  hideLoading();
  snapRefreshUsesLabel();
  var html = '<div class="rcr-result"><h3>Snap &amp; Grade result — ' + rcrEsc(name) + '</h3>';
  if(price.error){
    html += '<p class="dwc-chart-error">' + rcrEsc(price.error) + '</p>';
  } else if(price.none){
    html += '<p>No market price came back for this card — we are not going to guess one. Check the name, number, and set and try again.</p>';
  } else {
    html += '<p class="rcr-big-price">' + rcrMoney(price.cents / 100) + ' <span class="dwc-chart-price-label">estimated raw market price' + (price.card ? ' — ' + rcrEsc(price.card) : '') + (price.setName ? ' · ' + rcrEsc(price.setName) : '') + '</span></p>';
    if(price.low != null || price.mid != null || price.high != null){
      html += '<p class="rcr-note">' + (price.low != null ? 'Low ' + rcrMoney(price.low / 100) : '') + (price.mid != null ? ' · Mid ' + rcrMoney(price.mid / 100) : '') + (price.high != null ? ' · High ' + rcrMoney(price.high / 100) : '') + '</p>';
    }
    if(price.source) html += '<p class="rcr-note">Source: ' + rcrEsc(price.source) + '</p>';
  }
  html += '<p class="rcr-grade">Theoretical grade: ' + grade + '</p>';
  html += '<p class="rcr-disclaimer"><b>THEORETICAL grade only — not a real PSA, CGC, or BGS grade.</b> This is an estimate from the condition you picked (corners, edges, surface, centering), for guidance and entertainment only. A real grade can only come from a professional grading service that holds the card.</p>';
  html += '<h3 style="margin-top:14px">Real-or-Fake check</h3><p class="rcr-verdict ' + verdict.cls + '">' + rcrEsc(verdict.text) + '</p>';
  html += '<p class="rcr-disclaimer">This checklist is a guide, not proof. A fake that fools one check rarely fools all of them — and only a professional grading service can definitively authenticate a card.</p>';
  html += '</div>';
  if(out) out.innerHTML = html;
  return false;
};

/* $3.00/month subscribe: a plain PayPal one-time payment for the
   first month, same _xclick pattern the shop uses everywhere else.
   No PayPal subscription plan ID is invented here — recurring
   billing is set up by the shop after the first payment. */
window.snapSubscribe = function(){
  var f = document.createElement("form");
  f.method = "post"; f.action = "https://www.paypal.com/cgi-bin/webscr"; f.target = "_blank";
  var fields = { cmd: "_xclick", business: (typeof PAYPAL_EMAIL !== "undefined" ? PAYPAL_EMAIL : "7acrewoodnursery@gmail.com"), item_name: "Snap & Grade — unlimited (first month)", amount: "3.00", currency_code: "USD", no_shipping: "1" };
  for(var k in fields){
    var inp = document.createElement("input");
    inp.type = "hidden"; inp.name = k; inp.value = fields[k];
    f.appendChild(inp);
  }
  document.body.appendChild(f); f.submit(); f.remove();
};

/* Build the fake-check rows + wire the uses label when the page loads. */
function snapInit(){
  var wrap = document.getElementById("snapFakeChecks");
  if(wrap){
    wrap.innerHTML = FAKE_CHECKS.map(function(c){
      return '<div class="rcr-check-row"><span>' + rcrEsc(c.label) + '</span>' +
        '<button type="button" onclick="snapCheck(\'' + c.id + '\', true, this)">Pass</button>' +
        '<button type="button" onclick="snapCheck(\'' + c.id + '\', false, this)">Fail</button></div>';
    }).join("");
  }
  snapRefreshUsesLabel();
}
if(document.readyState === "loading"){ document.addEventListener("DOMContentLoaded", snapInit); } else { snapInit(); }
})();

/* ============================================================
   FILTER MODE (filters.html) — "RCR Filter Mode"
   Camera (getUserMedia) or uploaded photo, drawn on a canvas.
   Every filter is drawn with code — no trademarked character art,
   no external libraries. Generic lookalikes only: a super power-up
   look, a cute ghost buddy, a green dino buddy, a mini-gun horde
   game scene, and 8-bit / 16-bit monster-trainer pixel frames.
   ============================================================ */
(function(){
"use strict";
var stage = null, videoEl = null, canvasEl = null, ctx = null;
var stream = null, facing = "user";
var sourceImage = null;      // uploaded photo (HTMLImageElement) or null
var currentFilter = "none";
var trainerName = "Trainer";
var rafId = null;

function $(id){ return document.getElementById(id); }
function stageEls(){
  stage = $("filterStage"); videoEl = $("filterVideo"); canvasEl = $("filterCanvas");
  if(canvasEl) ctx = canvasEl.getContext("2d");
  return !!(stage && videoEl && canvasEl);
}
function stopStream(){
  if(stream){ stream.getTracks().forEach(function(t){ t.stop(); }); stream = null; }
  if(rafId){ cancelAnimationFrame(rafId); rafId = null; }
}

/* ---------- camera ---------- */
window.filterUseCamera = async function(){
  if(!stageEls()) return;
  showLoading("Starting camera…");
  try {
    stopStream();
    sourceImage = null;
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing }, audio: false });
    videoEl.srcObject = stream;
    /* The canvas IS the preview: each frame is drawn from the video
       with the active filter on top. The <video> stays hidden as the
       source, so what the user sees is always the filtered view. */
    videoEl.style.display = "none";
    canvasEl.style.display = "block";
    var empty = document.getElementById("filterStageEmpty");
    if(empty) empty.style.display = "none";
    await videoEl.play();
    startLoop();
    var note = $("filterNote");
    if(note) note.textContent = "Camera on — tap a filter below, then the big round button to capture.";
  } catch(err){
    alert("Could not start the camera (" + (err && err.name ? err.name : "blocked") + "). Try Upload a photo instead.");
  }
  hideLoading();
};
window.filterFlipCamera = function(){
  facing = (facing === "user") ? "environment" : "user";
  if(stream) window.filterUseCamera();
};
window.filterUploadPhoto = function(input){
  var f = input.files && input.files[0];
  if(!f) return;
  if(!/^image\//.test(f.type)){ alert("That file is not an image — pick a photo."); return; }
  showLoading("Loading your photo…");
  var r = new FileReader();
  r.onload = function(){
    var img = new Image();
    img.onload = function(){
      stopStream();
      sourceImage = img;
      videoEl.style.display = "none";
      canvasEl.style.display = "block";
      var empty = document.getElementById("filterStageEmpty");
      if(empty) empty.style.display = "none";
      drawOnce();
      var note = $("filterNote");
      if(note) note.textContent = "Photo loaded — tap a filter below, then the big round button to capture.";
      hideLoading();
    };
    img.onerror = function(){ hideLoading(); alert("Could not read that photo — try another one."); };
    img.src = r.result;
  };
  r.readAsDataURL(f);
};

/* ---------- filter selection ---------- */
window.filterPick = function(name, btn){
  currentFilter = name;
  var row = document.querySelectorAll(".rcr-lens");
  row.forEach(function(b){ b.classList.remove("active"); });
  if(btn) btn.classList.add("active");
  if(name === "ghost") booSound();
  if(sourceImage){ drawOnce(); }
  /* With the live camera, the animation loop picks the filter up on
     the next frame — nothing else to do. */
};

/* Short synthesized "boo" — a descending sine blip via Web Audio.
   No audio file, no IP, just an oscillator. */
function booSound(){
  try {
    var AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) return;
    var ac = new AC();
    var o = ac.createOscillator(), g = ac.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(620, ac.currentTime);
    o.frequency.exponentialRampToValueAtTime(180, ac.currentTime + 0.45);
    g.gain.setValueAtTime(0.18, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.5);
    o.connect(g); g.connect(ac.destination);
    o.start(); o.stop(ac.currentTime + 0.5);
  } catch(e){}
}

/* ---------- drawing ---------- */
function fitCanvasToSource(){
  var w, h;
  if(sourceImage){ w = sourceImage.naturalWidth; h = sourceImage.naturalHeight; }
  else if(videoEl && videoEl.videoWidth){ w = videoEl.videoWidth; h = videoEl.videoHeight; }
  else { w = 640; h = 480; }
  var max = 1080;
  if(w > max){ h = Math.round(h * max / w); w = max; }
  canvasEl.width = w; canvasEl.height = h;
  return { w: w, h: h };
}
/* Draw the base photo (camera frame or uploaded image) onto the
   canvas, then the active filter on top. */
function drawBase(){
  var d = fitCanvasToSource();
  var w = d.w, h = d.h;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  if(sourceImage){
    ctx.drawImage(sourceImage, 0, 0, w, h);
  } else if(videoEl && videoEl.videoWidth){
    /* Mirror the front camera so it feels like a selfie. */
    if(facing === "user"){ ctx.translate(w, 0); ctx.scale(-1, 1); }
    ctx.drawImage(videoEl, 0, 0, w, h);
  }
  ctx.restore();
  return { w: w, h: h };
}
function drawOnce(){
  if(!ctx) return;
  var d = drawBase();
  applyFilter(d.w, d.h);
}
function drawLoop(){
  if(!ctx) return;
  if(!stream) return;
  var d = drawBase();
  applyFilter(d.w, d.h);
  rafId = requestAnimationFrame(drawLoop);
}
/* Start the live loop when the camera is running. Called on load
   and whenever the camera starts. */
function startLoop(){
  if(rafId) cancelAnimationFrame(rafId);
  if(stream) rafId = requestAnimationFrame(drawLoop);
}
window.filterStartLoop = startLoop;

/* --- filter drawing (all code-drawn, no trademarked art) --- */
function spikyHair(x, y, w, h, color){
  /* A row of spiky triangles across the top of the head area. */
  ctx.fillStyle = color;
  var n = 9, step = w / n;
  ctx.beginPath();
  for(var i = 0; i < n; i++){
    var bx = x + i * step;
    ctx.moveTo(bx, y);
    ctx.lineTo(bx + step / 2, y - h * (0.7 + (i % 3) * 0.25));
    ctx.lineTo(bx + step, y);
  }
  ctx.closePath(); ctx.fill();
}
function ghostShape(cx, cy, s, color){
  /* Cute generic ghost: domed top, wavy bottom, two eyes, open mouth. */
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, s, Math.PI, 0);
  ctx.lineTo(cx + s, cy + s * 0.9);
  var waves = 4, step = (2 * s) / waves;
  for(var i = 0; i < waves; i++){
    ctx.quadraticCurveTo(cx + s - step * (i + 0.5), cy + s * (i % 2 ? 1.35 : 0.55), cx + s - step * (i + 1), cy + s * 0.9);
  }
  ctx.lineTo(cx - s, cy);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#222";
  ctx.beginPath(); ctx.arc(cx - s * 0.35, cy - s * 0.1, s * 0.14, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + s * 0.35, cy - s * 0.1, s * 0.14, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.35, s * 0.16, s * 0.22, 0, 0, Math.PI * 2); ctx.fill();
}
function applyFilter(w, h){
  var nameEl = $("trainerName");
  if(nameEl && nameEl.value.trim()) trainerName = nameEl.value.trim();
  ctx.save();
  if(currentFilter === "powerup"){
    /* Golden aura glow + spiky yellow hair + energy streaks. */
    var g = ctx.createRadialGradient(w / 2, h * 0.42, h * 0.1, w / 2, h * 0.42, h * 0.75);
    g.addColorStop(0, "rgba(255,215,0,.45)"); g.addColorStop(1, "rgba(255,215,0,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(255,240,150,.9)"; ctx.lineWidth = Math.max(3, w * 0.006);
    ctx.shadowColor = "#ffd700"; ctx.shadowBlur = 18;
    for(var i = 0; i < 6; i++){
      var x0 = w * (0.08 + i * 0.16);
      ctx.beginPath(); ctx.moveTo(x0, h * (0.9 - Math.random() * 0.1)); ctx.lineTo(x0 + w * 0.05, h * 0.12); ctx.stroke();
    }
    ctx.shadowBlur = 0;
    spikyHair(w * 0.32, h * 0.30, w * 0.36, h * 0.16, "#ffd700");
    ctx.fillStyle = "#fff"; ctx.font = "900 " + Math.round(h * 0.05) + "px sans-serif";
    ctx.textAlign = "center"; ctx.fillText("POWER UP!", w / 2, h * 0.94);
  } else if(currentFilter === "ghost"){
    /* Ghost buddy floating top-right, "Boo!" bubble, tongue out. */
    var gx = w * 0.78, gy = h * 0.24, gs = w * 0.09;
    ghostShape(gx, gy, gs, "rgba(255,255,255,.95)");
    ctx.fillStyle = "#ff7eb6";
    ctx.beginPath();
    ctx.roundRect(gx - gs * 0.22, gy + gs * 0.5, gs * 0.44, gs * 0.75, gs * 0.18);
    ctx.fill();
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#222"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(w * 0.08, h * 0.06, w * 0.3, h * 0.09, 12); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#222"; ctx.font = "900 " + Math.round(h * 0.05) + "px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("Boo!", w * 0.23, h * 0.125);
  } else if(currentFilter === "dino"){
    /* Green dino spikes + horns on top, tail at bottom-right. */
    ctx.fillStyle = "#3fae5a";
    var n = 7, step = w * 0.5 / n, x0 = w * 0.25;
    ctx.beginPath();
    for(var i = 0; i < n; i++){
      var bx = x0 + i * step;
      ctx.moveTo(bx, h * 0.26); ctx.lineTo(bx + step / 2, h * (0.12 + (i % 2) * 0.04)); ctx.lineTo(bx + step, h * 0.26);
    }
    ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(w * 0.36, h * 0.24); ctx.lineTo(w * 0.40, h * 0.12); ctx.lineTo(w * 0.44, h * 0.24); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(w * 0.58, h * 0.24); ctx.lineTo(w * 0.62, h * 0.12); ctx.lineTo(w * 0.66, h * 0.24); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#3fae5a"; ctx.lineWidth = Math.max(8, w * 0.02); ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(w * 0.86, h * 0.92); ctx.quadraticCurveTo(w * 0.98, h * 0.78, w * 0.9, h * 0.62); ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.font = "900 " + Math.round(h * 0.045) + "px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("RAWR!", w / 2, h * 0.94);
  } else if(currentFilter === "horde"){
    /* Mini-gun horde scene: dark backdrop, pixel enemy blobs
       approaching, mini-gun at the bottom, hero photo in a circle. */
    ctx.fillStyle = "rgba(10,10,26,.55)"; ctx.fillRect(0, 0, w, h);
    var rows = 3;
    for(var r = 0; r < rows; r++){
      for(var c = 0; c < 5; c++){
        var ex = w * (0.1 + c * 0.18) + (r % 2 ? w * 0.03 : 0);
        var ey = h * (0.10 + r * 0.13);
        var es = w * 0.05;
        ctx.fillStyle = ["#7CFC00", "#ff5a5a", "#b26bff"][r % 3];
        ctx.fillRect(ex - es / 2, ey - es / 2, es, es);
        ctx.fillStyle = "#fff";
        ctx.fillRect(ex - es * 0.28, ey - es * 0.1, es * 0.14, es * 0.14);
        ctx.fillRect(ex + es * 0.14, ey - es * 0.1, es * 0.14, es * 0.14);
      }
    }
    /* Hero circle: the user's photo, bottom-center. */
    var hx = w / 2, hy = h * 0.78, hr = w * 0.13;
    ctx.save();
    ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.clip();
    if(sourceImage){ ctx.drawImage(sourceImage, hx - hr, hy - hr, hr * 2, hr * 2); }
    else if(videoEl && videoEl.videoWidth){ ctx.drawImage(videoEl, hx - hr, hy - hr, hr * 2, hr * 2); }
    ctx.restore();
    ctx.strokeStyle = "#ffd700"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.stroke();
    /* Mini-gun at the bottom. */
    ctx.fillStyle = "#333";
    ctx.fillRect(w * 0.42, h * 0.93, w * 0.16, h * 0.05);
    ctx.fillStyle = "#555";
    ctx.fillRect(w * 0.47, h * 0.88, w * 0.06, h * 0.06);
    ctx.fillStyle = "#ffd700"; ctx.font = "900 " + Math.round(h * 0.04) + "px sans-serif"; ctx.textAlign = "center";
    ctx.fillText("HOLD THE LINE!", w / 2, h * 0.06);
  } else if(currentFilter === "bit8" || currentFilter === "bit16"){
    /* Pixelate: draw to a tiny offscreen canvas, then scale back up
       with smoothing off. 8-bit is chunkier, 16-bit finer + brighter. */
    var px = currentFilter === "bit8" ? 48 : 96;
    var off = document.createElement("canvas");
    off.width = px; off.height = Math.max(1, Math.round(px * h / w));
    var octx = off.getContext("2d");
    octx.drawImage(canvasEl, 0, 0, off.width, off.height);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(off, 0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    if(currentFilter === "bit16"){ ctx.fillStyle = "rgba(255,220,80,.08)"; ctx.fillRect(0, 0, w, h); }
    /* Retro frame + capture orb + caption. */
    ctx.strokeStyle = "#222"; ctx.lineWidth = Math.max(8, w * 0.015);
    ctx.strokeRect(0, 0, w, h);
    ctx.strokeStyle = "#ffd700"; ctx.lineWidth = 3;
    ctx.strokeRect(w * 0.02, h * 0.02, w * 0.96, h * 0.96);
    var ox = w / 2, oy = h * 0.86, orr = w * 0.06;
    ctx.fillStyle = "#e33"; ctx.beginPath(); ctx.arc(ox, oy, orr, Math.PI, 0); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(ox, oy, orr, 0, Math.PI); ctx.fill();
    ctx.fillStyle = "#222"; ctx.beginPath(); ctx.arc(ox, oy, orr * 0.28, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(ox, oy, orr * 0.16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.font = "900 " + Math.round(h * 0.05) + "px monospace"; ctx.textAlign = "center";
    ctx.strokeStyle = "#222"; ctx.lineWidth = 5;
    ctx.strokeText("Go, " + trainerName + "!", w / 2, h * 0.97);
    ctx.fillText("Go, " + trainerName + "!", w / 2, h * 0.97);
  }
  ctx.restore();
}

/* ---------- capture / save / profile ---------- */
window.filterCapture = function(){
  if(!ctx || (!stream && !sourceImage)){ alert("Use the camera or upload a photo first."); return; }
  showLoading("Capturing…");
  setTimeout(function(){
    /* Draw one clean final frame, then hand it to the result area. */
    drawOnce();
    var dataUrl = canvasEl.toDataURL("image/png");
    var res = $("filterResult");
    if(res){
      /* Profile button depends on sign-in: signed in members get the
         direct set (crop editor), everyone else gets a sign-in link. */
      var pfpBtn = rcrIsSignedIn()
        ? '<button class="btn ghost" type="button" onclick="filterUseAsProfile()">Use as profile picture</button>'
        : '<a class="btn ghost" href="community.html">Sign in to set as profile picture</a>';
      res.innerHTML = '<img src="' + dataUrl + '" alt="Your filtered photo">' +
        '<div class="rcr-share-row" style="justify-content:center">' +
        '<button class="btn" type="button" onclick="filterDownload()">Download</button>' +
        pfpBtn +
        '</div>' + rcrShareRowHTML() +
        '<p class="rcr-note">Set it as your profile picture and you will crop it to a circle first — drag to move it, slide to zoom, so your face fits just right.</p>';
    }
    window._filterLastDataUrl = dataUrl;
    hideLoading();
    if(res) res.scrollIntoView({ behavior: "smooth", block: "center" });
  }, 60);
};
window.filterDownload = function(){
  if(window._filterLastDataUrl) rcrDownloadDataURL(window._filterLastDataUrl, "rcr-filter-photo.png");
};
window.filterUseAsProfile = function(){
  /* Direct set (Dec 6, 2026): open the circular crop editor with the
     captured filtered photo, then save it as the profile picture in
     one tap. No download-and-upload round trip. */
  if(!rcrIsSignedIn()){ location.href = "community.html"; return; }
  if(!window._filterLastDataUrl){ alert("Capture a photo first."); return; }
  rcrOpenCircleCrop(window._filterLastDataUrl, { title: "Crop your filtered photo" });
};

function filterInit(){
  if(!stageEls()) return;
  /* If the browser has no camera API, hide the camera buttons so the
     page never promises something it cannot do. */
  if(!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)){
    var b = $("filterCameraBtn"); if(b) b.style.display = "none";
    var f = $("filterFlipBtn"); if(f) f.style.display = "none";
  }
  var share = $("filterShareMount");
  if(share) share.innerHTML = rcrShareRowHTML();
  /* Keep the live loop running once the camera starts. */
  if(videoEl) videoEl.addEventListener("play", startLoop);
}
if(document.readyState === "loading"){ document.addEventListener("DOMContentLoaded", filterInit); } else { filterInit(); }
})();

/* ============================================================
   CARD GENERATOR (card-generator.html)
   Step 1: set up the card (name, HP max 420, type, two moves,
   description, background theme). Step 2 (unlocked once the card
   has a name + HP + type): take a photo / upload one — it goes in
   the art window, cropped to fit. The card renders live in a
   trading-card-style layout. Download renders the card manually
   on a canvas (no html2canvas) — background, photo, text, energy
   icons all drawn by hand.
   ============================================================ */
(function(){
"use strict";
var TYPES = {
  fire:      { label: "Fire",      color: "#f08030" },
  water:     { label: "Water",     color: "#6890f0" },
  grass:     { label: "Grass",     color: "#78c850" },
  lightning: { label: "Lightning", color: "#f8d030" },
  psychic:   { label: "Psychic",   color: "#f85888" },
  fighting:  { label: "Fighting",  color: "#c03028" },
  darkness:  { label: "Darkness",  color: "#705898" },
  metal:     { label: "Metal",     color: "#b8b8d0" },
  fairy:     { label: "Fairy",     color: "#ee99ac" },
  dragon:    { label: "Dragon",    color: "#7038f8" },
  colorless: { label: "Colorless", color: "#a8a878" }
};
var THEMES = {
  yellow:  { label: "Sunny Yellow", bg: "#f7d02c", ink: "#111" },
  blue:    { label: "Ocean Blue",   bg: "#3b82f6", ink: "#fff" },
  green:   { label: "Forest Green", bg: "#22c55e", ink: "#fff" },
  red:     { label: "Ember Red",    bg: "#ef4444", ink: "#fff" },
  purple:  { label: "Mystic Purple",bg: "#8b5cf6", ink: "#fff" },
  dark:    { label: "Midnight",     bg: "#1f2937", ink: "#fff" },
  gold:    { label: "Champion Gold",bg: "#d4af37", ink: "#111" },
  rainbow: { label: "Rainbow",      bg: "rainbow", ink: "#111" }
};
var genTheme = "yellow";
var genPhoto = null;   // HTMLImageElement for the art window
var genPhotoDataUrl = null;

function $(id){ return document.getElementById(id); }
function val(id){ var el = $(id); return el ? el.value.trim() : ""; }
function num(id, dflt){ var n = parseInt(val(id), 10); return isNaN(n) ? dflt : n; }

function cardData(){
  var hp = num("genHp", 0);
  if(hp < 0) hp = 0; if(hp > 420) hp = 420;
  return {
    name: val("genName") || "Unnamed Card",
    hp: hp,
    type: val("genType") || "colorless",
    move1: { name: val("genMove1Name") || "—", cost: Math.max(0, Math.min(4, num("genMove1Cost", 1))), energy: val("genMove1Energy") || "colorless" },
    move2: { name: val("genMove2Name") || "—", cost: Math.max(0, Math.min(4, num("genMove2Cost", 1))), energy: val("genMove2Energy") || "colorless" },
    desc: val("genDesc") || "A one-of-a-kind card, made by you.",
    theme: genTheme
  };
}
function themeBg(t){
  return THEMES[t] ? THEMES[t].bg : "#f7d02c";
}
function themeInk(t){
  return THEMES[t] ? THEMES[t].ink : "#111";
}

/* Live preview (HTML). Step 2 unlocks once name + HP + type exist. */
window.genRender = function(){
  var d = cardData();
  var prev = $("genCardPreview");
  if(!prev) return;
  var t = TYPES[d.type] || TYPES.colorless;
  prev.style.background = themeBg(d.theme) === "rainbow"
    ? "linear-gradient(135deg,#f87171,#fbbf24,#34d399,#60a5fa,#a78bfa)"
    : themeBg(d.theme);
  prev.style.color = themeInk(d.theme);
  var set = function(id, txt){ var el = $(id); if(el) el.textContent = txt; };
  set("genOutName", d.name);
  set("genOutHp", d.hp);
  set("genOutType", t.label);
  var badge = $("genOutTypeBadge");
  if(badge){ badge.textContent = t.label; badge.style.background = t.color; }
  set("genOutMove1", d.move1.name);
  set("genOutMove2", d.move2.name);
  set("genOutDesc", d.desc);
  var e1 = $("genOutEnergy1"), e2 = $("genOutEnergy2");
  if(e1) e1.innerHTML = energyDots(d.move1.energy, d.move1.cost);
  if(e2) e2.innerHTML = energyDots(d.move2.energy, d.move2.cost);
  /* Step 2 unlock: name (real, not placeholder) + HP over 0 + a type. */
  var ready = val("genName").length > 0 && d.hp > 0 && !!val("genType");
  var step2 = $("genStep2");
  if(step2){
    step2.style.opacity = ready ? "1" : ".45";
    step2.querySelectorAll("input,button").forEach(function(el){ el.disabled = !ready; });
  }
  var hint = $("genStep2Hint");
  if(hint) hint.textContent = ready ? "Your card is set up — take the perfect picture for the art window." : "Fill in a name, HP, and type above to unlock the photo step.";
};
function energyDots(type, cost){
  var c = (TYPES[type] || TYPES.colorless).color;
  var out = "";
  for(var i = 0; i < cost; i++) out += '<i style="background:' + c + '"></i>';
  return out;
}

/* Theme swatches. */
window.genPickTheme = function(name, btn){
  genTheme = name;
  document.querySelectorAll(".rcr-swatch").forEach(function(b){ b.classList.remove("active"); });
  if(btn) btn.classList.add("active");
  window.genRender();
};

/* Step 2: photo for the art window (camera or upload). Cropped to
   fit with object-fit: cover in the preview. */
window.genPhotoPicked = function(input){
  var f = input.files && input.files[0];
  if(!f) return;
  if(!/^image\//.test(f.type)){ alert("That file is not an image — pick a photo."); return; }
  showLoading("Adding your photo to the card…");
  var r = new FileReader();
  r.onload = function(){
    var img = new Image();
    img.onload = function(){
      genPhoto = img; genPhotoDataUrl = r.result;
      var art = $("genOutArt");
      if(art){ art.innerHTML = ""; var im = document.createElement("img"); im.src = genPhotoDataUrl; im.alt = "Card art"; art.appendChild(im); }
      hideLoading();
    };
    img.onerror = function(){ hideLoading(); alert("Could not read that photo — try another one."); };
    img.src = r.result;
  };
  r.readAsDataURL(f);
};

/* ---------- download: draw the card manually on canvas ---------- */
function drawCover(ctx, img, x, y, w, h){
  /* Draw img cropped to fill the (x,y,w,h) box, like object-fit:cover. */
  var iw = img.naturalWidth, ih = img.naturalHeight;
  var s = Math.max(w / iw, h / ih);
  var dw = iw * s, dh = ih * s;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}
function roundRect(ctx, x, y, w, h, r){
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function wrapText(ctx, text, x, y, maxW, lineH){
  var words = String(text).split(/\s+/), line = "";
  for(var i = 0; i < words.length; i++){
    var test = line ? line + " " + words[i] : words[i];
    if(ctx.measureText(test).width > maxW && line){ ctx.fillText(line, x, y); line = words[i]; y += lineH; }
    else line = test;
  }
  if(line) ctx.fillText(line, x, y);
  return y;
}
/* Draw the card to a canvas and return it (throws on error). Shared
   by Download and by "Use as profile picture" — the crop editor
   takes the canvas as its source. (Dec 6, 2026 refactor.) */
function genRenderCardCanvas(){
  var d = cardData();
  var W = 630, H = 880;
  var c = document.createElement("canvas");
  c.width = W; c.height = H;
  var x = c.getContext("2d");
  /* Background theme. */
  if(themeBg(d.theme) === "rainbow"){
    var g = x.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, "#f87171"); g.addColorStop(0.25, "#fbbf24"); g.addColorStop(0.5, "#34d399"); g.addColorStop(0.75, "#60a5fa"); g.addColorStop(1, "#a78bfa");
    x.fillStyle = g;
  } else x.fillStyle = themeBg(d.theme);
  x.fillRect(0, 0, W, H);
  x.strokeStyle = "rgba(255,255,255,.4)"; x.lineWidth = 6;
  roundRect(x, 6, 6, W - 12, H - 12, 24); x.stroke();
  var ink = themeInk(d.theme);
  /* Header: name + HP. */
  x.fillStyle = ink; x.textBaseline = "top";
  x.font = "900 44px sans-serif"; x.textAlign = "left";
  x.fillText(d.name, 28, 26, W - 220);
  x.textAlign = "right";
  x.font = "900 30px sans-serif";
  x.fillText("HP ", W - 118, 34);
  x.fillStyle = "#c00"; x.font = "900 46px sans-serif";
  x.fillText(String(d.hp), W - 28, 22);
  /* Art window. */
  var ax = 28, ay = 96, aw = W - 56, ah = Math.round(H * 0.42);
  x.save();
  roundRect(x, ax, ay, aw, ah, 10); x.clip();
  if(genPhoto) drawCover(x, genPhoto, ax, ay, aw, ah);
  else { x.fillStyle = "#222"; x.fillRect(ax, ay, aw, ah); x.fillStyle = "#fff"; x.font = "700 26px sans-serif"; x.textAlign = "center"; x.fillText("No photo yet — take one!", ax + aw / 2, ay + ah / 2 - 14); }
  x.restore();
  x.strokeStyle = "rgba(0,0,0,.35)"; x.lineWidth = 5;
  roundRect(x, ax, ay, aw, ah, 10); x.stroke();
  /* Type badge. */
  var t = TYPES[d.type] || TYPES.colorless;
  x.textAlign = "left"; x.font = "800 28px sans-serif";
  x.fillStyle = t.color;
  roundRect(x, 28, ay + ah + 18, 190, 44, 22); x.fill();
  x.fillStyle = "#fff"; x.textAlign = "center";
  x.fillText(t.label, 123, ay + ah + 28);
  /* Moves. */
  var my = ay + ah + 88;
  x.textAlign = "left"; x.fillStyle = ink;
  [[d.move1, "move1"], [d.move2, "move2"]].forEach(function(pair, idx){
    var m = pair[0], y = my + idx * 62;
    var mc = (TYPES[m.energy] || TYPES.colorless).color;
    for(var i = 0; i < m.cost; i++){
      x.fillStyle = mc;
      x.beginPath(); x.arc(44 + i * 34, y + 14, 13, 0, Math.PI * 2); x.fill();
      x.strokeStyle = "rgba(0,0,0,.4)"; x.lineWidth = 2; x.stroke();
    }
    x.fillStyle = ink; x.font = "800 30px sans-serif";
    x.fillText(m.name, 44 + m.cost * 34 + 10, y);
    x.strokeStyle = "rgba(0,0,0,.18)"; x.lineWidth = 2;
    x.beginPath(); x.moveTo(28, y + 46); x.lineTo(W - 28, y + 46); x.stroke();
  });
  /* Description box. */
  var dy = my + 140;
  x.fillStyle = "rgba(255,255,255,.55)";
  roundRect(x, 28, dy, W - 56, H - dy - 28, 12); x.fill();
  x.fillStyle = "#111"; x.font = "italic 26px sans-serif";
  wrapText(x, d.desc, 44, dy + 16, W - 88, 34);
  /* Footer. */
  x.fillStyle = ink; x.font = "700 20px sans-serif"; x.textAlign = "center";
  x.fillText("Made with Rare Candy Reserve — Card Generator", W / 2, H - 34);
  return c;
}
window.genDownload = function(){
  showLoading("Rendering your card…");
  setTimeout(function(){
    try {
      var c = genRenderCardCanvas();
      rcrDownloadCanvas(c, "rcr-custom-card.png");
    } catch(err){
      alert("Could not render the card — " + (err && err.message ? err.message : "try again."));
    }
    hideLoading();
  }, 60);
};
window.genSaveToPhone = function(){ window.genDownload(); };
/* Direct set (Dec 6, 2026): render the card, open the circular crop
   editor with it, and save it as the profile picture in one tap.
   No download-and-upload round trip. */
window.genUseAsProfile = function(){
  if(!rcrIsSignedIn()){ location.href = "community.html"; return; }
  showLoading("Rendering your card…");
  setTimeout(function(){
    var c = null;
    try { c = genRenderCardCanvas(); } catch(err){ c = null; }
    hideLoading();
    if(!c){ alert("Could not render the card — try again."); return; }
    rcrOpenCircleCrop(c, { title: "Crop your card for your profile picture" });
  }, 60);
};

function genInit(){
  var share = $("genShareMount");
  if(share) share.innerHTML = rcrShareRowHTML();
  /* Profile-picture button: signed in members get the direct set
     (crop editor); everyone else gets a sign-in link instead. */
  var pfp = $("genPfpBtn");
  if(pfp && !rcrIsSignedIn()){
    var a = document.createElement("a");
    a.className = "btn ghost"; a.href = "community.html";
    a.textContent = "Sign in to set as profile picture";
    pfp.replaceWith(a);
  }
  /* Theme swatches. */
  var row = $("genThemeRow");
  if(row){
    row.innerHTML = Object.keys(THEMES).map(function(k){
      var t = THEMES[k];
      var bg = t.bg === "rainbow" ? "linear-gradient(135deg,#f87171,#fbbf24,#34d399,#60a5fa,#a78bfa)" : t.bg;
      return '<button type="button" class="rcr-swatch' + (k === genTheme ? " active" : "") + '" style="background:' + bg + '" title="' + t.label + '" aria-label="' + t.label + '" onclick="genPickTheme(\'' + k + '\', this)"></button>';
    }).join("");
  }
  /* Type + energy selects. */
  ["genType", "genMove1Energy", "genMove2Energy"].forEach(function(id){
    var el = $(id);
    if(el && !el.options.length){
      Object.keys(TYPES).forEach(function(k){
        var o = document.createElement("option");
        o.value = k; o.textContent = TYPES[k].label;
        el.appendChild(o);
      });
      if(id === "genType") el.value = "colorless";
      if(id === "genMove1Energy") el.value = "fire";
      if(id === "genMove2Energy") el.value = "water";
    }
  });
  /* HP clamp at 420. */
  var hp = $("genHp");
  if(hp) hp.addEventListener("change", function(){
    var n = parseInt(hp.value, 10);
    if(isNaN(n)) n = 0;
    if(n > 420){ hp.value = 420; alert("HP tops out at 420."); }
    if(n < 0) hp.value = 0;
    window.genRender();
  });
  window.genRender();
}
if(document.readyState === "loading"){ document.addEventListener("DOMContentLoaded", genInit); } else { genInit(); }
})();
