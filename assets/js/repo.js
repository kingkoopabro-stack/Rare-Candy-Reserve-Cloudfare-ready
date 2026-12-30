/* My Repo — repo.html (Dec 27, 2026).
   The members' file area: everything a member stores on the site,
   in one place. Data comes ONLY from the already-staged storage
   endpoint (/api/storage, functions/api/storage.js):
     GET  ?action=usage                 -> the 10 GB meter
     GET  ?action=download-all-manifest -> the file list (scope=all)
     POST {action:"delete", file_id}    -> per-file delete (owner tap)
     POST {action:"set-color", ...}     -> colour labels (ADDITIVE,
        Dec 27: needs dec27-repo-color-label-migration.sql; until it
        runs the endpoint answers persisted:false and labels are kept
        on this device only — see loadLocalColors/saveLocalColor)
   Identity: device id in localStorage (dwc-device-id), same as
   community.js / collection.js — the profile that device resolves to
   owns the files, and the API enforces that server-side.
   Duplicates are DISPLAY ONLY here: files are never auto-deleted;
   the only delete path is the member tapping Delete on one file. */
(function () {
  "use strict";
  var API = "/api";
  var DEVICE_KEY = "dwc-device-id";
  var COLORS_KEY = "rcr-repo-colors-v1"; // { files: {id: color}, folders: {folder: color} } — device-only fallback

  // The palette mirrors REPO_COLOR_LABELS in functions/api/storage.js.
  var COLORS = [
    { id: "red", hex: "#ff5252", label: "Red" },
    { id: "amber", hex: "#ffd166", label: "Amber" },
    { id: "green", hex: "#3dffb0", label: "Green" },
    { id: "cyan", hex: "#00e5ff", label: "Cyan" },
    { id: "blue", hex: "#4da3ff", label: "Blue" },
    { id: "violet", hex: "#8b3dff", label: "Violet" },
    { id: "magenta", hex: "#ff2d95", label: "Magenta" },
    { id: "gray", hex: "#9a8fb5", label: "Gray" },
  ];
  function colorHex(id) {
    for (var i = 0; i < COLORS.length; i++) if (COLORS[i].id === id) return COLORS[i].hex;
    return "";
  }

  var state = {
    me: null,
    files: [],        // manifest entries (storage_files rows + kept packages)
    usage: null,      // usageFor() block: { seller, buyer, total, ... }
    sortKey: "name",  // name | size | type
    sortDir: 1,       // 1 = A->Z / smallest first, -1 = reversed
    pickerFor: null,  // "file:<id>" | "folder:<name>" currently showing swatches
    localColors: loadLocalColors(),
    colorNoteShown: false,
  };

  function deviceId() {
    try {
      var existing = localStorage.getItem(DEVICE_KEY);
      if (existing) return existing;
      var id = (typeof crypto !== "undefined" && crypto.randomUUID) ? crypto.randomUUID()
        : "dev-" + Date.now() + "-" + Math.random().toString(36).slice(2);
      localStorage.setItem(DEVICE_KEY, id);
      return id;
    } catch (e) { return "dev-shared-fallback"; }
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  async function apiGet(path) {
    try {
      var res = await fetch(API + path);
      var data = await res.json().catch(function () { return null; });
      if (!res.ok) return data || { ok: false, error: "Request failed." };
      return data || { ok: false, error: "Request failed." };
    } catch (e) { return { ok: false, error: "Couldn't reach the site — check your connection and try again." }; }
  }
  async function apiPost(path, body) {
    try {
      var res = await fetch(API + path, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify(body || {}),
      });
      var data = await res.json().catch(function () { return null; });
      return data || { ok: false, error: "Request failed." };
    } catch (e) { return { ok: false, error: "Couldn't reach the site — check your connection and try again." }; }
  }
  function fmtBytes(b) {
    b = Number(b || 0);
    return b >= 1073741824 ? (Math.round(b / 107374182.4) / 10) + " GB"
      : b >= 1048576 ? Math.round(b / 1048576) + " MB"
      : b >= 1024 ? Math.round(b / 1024) + " KB" : b + " B";
  }
  function fmtDate(isoStr) {
    if (!isoStr) return "";
    var d = new Date(isoStr);
    return isNaN(d.getTime()) ? "" : d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  }
  function status(msg, isError) {
    var el = document.getElementById("repoStatus");
    if (!el) return;
    el.textContent = msg || "";
    el.style.color = isError ? "var(--bad, #ff6b81)" : "var(--good, #3dffb0)";
  }

  /* ---------- device-only colour fallback ---------- */
  function loadLocalColors() {
    try {
      var raw = JSON.parse(localStorage.getItem(COLORS_KEY) || "{}");
      return { files: raw.files || {}, folders: raw.folders || {} };
    } catch (e) { return { files: {}, folders: {} }; }
  }
  function saveLocalColors() {
    try { localStorage.setItem(COLORS_KEY, JSON.stringify(state.localColors)); } catch (e) {}
  }
  // Server colour wins; then this device's per-file label; then the
  // folder group's device-only label.
  function effectiveColor(f) {
    if (f.color_label) return f.color_label;
    if (f.id != null && state.localColors.files[f.id]) return state.localColors.files[f.id];
    if (f.folder && state.localColors.folders[f.folder]) return state.localColors.folders[f.folder];
    return "";
  }

  /* ---------- sorting (client-side, on the returned list) ---------- */
  function typeOf(f) {
    if (f.mime_type) return f.mime_type;
    if (f.kind === "kept_package") return "zip package";
    if (f.kind && f.kind !== "file") return f.kind;
    var name = String(f.display_name || "");
    var dot = name.lastIndexOf(".");
    return dot > 0 ? name.slice(dot + 1).toLowerCase() : "file";
  }
  function sortedFiles() {
    var list = state.files.slice();
    var k = state.sortKey, d = state.sortDir;
    list.sort(function (a, b) {
      var r = 0;
      if (k === "size") r = Number(a.size_bytes || 0) - Number(b.size_bytes || 0);
      else if (k === "type") r = typeOf(a).localeCompare(typeOf(b)) || String(a.display_name || "").localeCompare(String(b.display_name || ""));
      else r = String(a.display_name || "").localeCompare(String(b.display_name || ""));
      return r * d;
    });
    return list;
  }

  /* ---------- duplicates: same name + same size, DISPLAY ONLY ---------- */
  function duplicateGroups() {
    var byKey = {};
    state.files.forEach(function (f) {
      if (!Number(f.size_bytes || 0)) return;
      var key = String(f.display_name || "").trim().toLowerCase() + "|" + Number(f.size_bytes || 0);
      (byKey[key] = byKey[key] || []).push(f);
    });
    return Object.keys(byKey).filter(function (k) { return byKey[k].length > 1; })
      .map(function (k) { return byKey[k]; });
  }

  /* ---------- rendering ---------- */
  var root = document.getElementById("repoRoot");

  function gateHTML() {
    return '<div class="panel lock repo-lock">' +
      '<div class="lock-ico" aria-hidden="true">📁</div>' +
      "<h2>Your Repo lives with your free account</h2>" +
      "<p>Sign in first — then everything you store here (listing files, kept purchases, pictures) " +
      "shows up in your Repo, under your account only.</p>" +
      '<p class="btn-row"><a class="btn" href="community.html">Sign in / make a free profile</a></p></div>';
  }


// Storage disk (Dec 29, 2026 — Chris): the storage card's platter
// chart. Categories come from the member's REAL file list — the same
// download-all-manifest entries the Repo page shows — grouped by
// mime_type, falling back to the file extension. Percentages are
// shares of the itemised bytes (largest-remainder rounding, so the
// legend always sums to exactly 100). The headline used/free numbers
// still come from /api/storage?action=usage, the accounting of
// record. XML/JSON/CSV ride in Documents; kept packages arrive as
// "<title>.zip" with no mime and land in Archives by extension.
var REPO_DISK_CATS = [
  { id: "images", label: "Images", color: "#00e5ff" },
  { id: "audio", label: "Audio", color: "#ff2d95" },
  { id: "video", label: "Video", color: "#8b3dff" },
  { id: "html", label: "HTML", color: "#ff9f1c" },
  { id: "docs", label: "Documents", color: "#3dffb0" },
  { id: "archives", label: "Archives", color: "#ffd166" },
  { id: "other", label: "Other", color: "#9aa7bd" },
  // Not a file type: the counted-but-unitemised remainder (seller
  // packages + kept copies the manifest never lists file by file).
  // repoDiskCatOf never returns it; repoDiskBreakdown fills it from
  // usage minus itemised bytes. Same row in community.js — keep in sync.
  { id: "packages", label: "Packages", color: "#e0aaff" }
];
function repoDiskCatOf(f) {
  var mime = String((f && f.mime_type) || "").toLowerCase();
  var name = String((f && f.display_name) || "").toLowerCase();
  var dot = name.lastIndexOf(".");
  var ext = dot > 0 ? name.slice(dot + 1) : "";
  if (mime.indexOf("image/") === 0 || /^(png|jpe?g|gif|webp|svg|heic|heif|avif|bmp|ico)$/.test(ext)) return "images";
  if (mime.indexOf("audio/") === 0 || /^(mp3|wav|ogg|oga|flac|m4a|aac|mid|midi|opus)$/.test(ext)) return "audio";
  if (mime.indexOf("video/") === 0 || /^(mp4|mov|webm|mkv|avi|m4v|3gp)$/.test(ext)) return "video";
  if (mime === "text/html" || ext === "html" || ext === "htm") return "html";
  if (/^(zip|rar|7z|tar|gz|tgz|bz2|xz)$/.test(ext) || /(zip|tar|rar|7z-compressed|gzip|bzip2|xz)/.test(mime)) return "archives";
  if (mime.indexOf("text/") === 0 || /^(pdf|doc|docx|xls|xlsx|ppt|pptx|csv|md|txt|json|xml|rtf|odt|ods|odp)$/.test(ext) || /(pdf|msword|officedocument|xml|json|csv)/.test(mime)) return "docs";
  return "other";
}
function repoDiskBreakdown(entries, usedBytes) {
  var byId = {};
  REPO_DISK_CATS.forEach(function (c) { byId[c.id] = { id: c.id, label: c.label, color: c.color, bytes: 0 }; });
  var total = 0;
  (entries || []).forEach(function (f) {
    var b = Number((f && f.size_bytes) || 0);
    if (!(b > 0)) return;
    byId[repoDiskCatOf(f)].bytes += b;
    total += b;
  });
  // Counted-but-unitemised bytes (Dec 30, 2026): usage — the
  // accounting of record — also counts seller packages (staged and
  // listed creator_packages) and kept copies that the manifest never
  // lists file by file. When usage exceeds the itemised total, the
  // exact difference rides as its own segment, labelled Packages, so
  // the disk renders for package sellers too and every segment still
  // sums to the real used total. Nothing is invented: the remainder
  // is one server number minus the other.
  var remainder = Math.max(0, Math.floor(Number(usedBytes) || 0) - total);
  if (remainder > 0 && byId.packages) { byId.packages.bytes = remainder; total += remainder; }
  var cats = REPO_DISK_CATS.map(function (c) { return byId[c.id]; }).filter(function (c) { return c.bytes > 0; });
  cats.sort(function (a, b) { return b.bytes - a.bytes; });
  if (total > 0 && cats.length) {
    var floors = cats.map(function (c) { return Math.floor((c.bytes / total) * 100); });
    var left = 100 - floors.reduce(function (s, n) { return s + n; }, 0);
    cats.map(function (c, i) { return { i: i, frac: (c.bytes / total) * 100 - floors[i] }; })
      .sort(function (a, b) { return b.frac - a.frac; })
      .forEach(function (r) { if (left > 0) { floors[r.i] += 1; left -= 1; } });
    cats.forEach(function (c, i) { c.pct = floors[i]; });
  }
  return { cats: cats, total: total, remainder: remainder };
}
// The disk row: spinning platter (the chart itself) + legend with the
// numbers. Platter segments rotate with the platter; the hubcap and
// drive arm stay put so the spin reads, and the legend carries the
// exact percentages. Empty breakdown = a clean dark platter.
function repoDiskHTML(bd, usedBytes, quotaBytes, fmtFn) {
  var segs = [];
  var acc = 0;
  bd.cats.forEach(function (c) {
    var from = (acc / bd.total) * 360;
    acc += c.bytes;
    var to = (acc / bd.total) * 360;
    segs.push(c.color + " " + from.toFixed(2) + "deg " + to.toFixed(2) + "deg");
  });
  var aria = bd.cats.length
    ? "Storage by type: " + bd.cats.map(function (c) { return c.label + " " + c.pct + "%"; }).join(", ")
    : "Storage disk — nothing uploaded yet";
  var legend = bd.cats.map(function (c) {
    return '<li><span class="dwc-disk-dot" style="background:' + c.color + '"></span>' +
      '<span class="dwc-disk-cat">' + c.label + "</span>" +
      '<span class="dwc-disk-val">' + (c.pct === 0 ? "&lt;1%" : c.pct + "%") + " · " + fmtFn(c.bytes) + "</span></li>";
  }).join("");
  return '<div class="dwc-disk-row">' +
    '<div class="dwc-disk-side">' +
      '<div class="dwc-disk-scene" role="img" aria-label="' + esc(aria) + '">' +
        '<div class="dwc-disk-spin"><div class="dwc-disk-platter"' + (segs.length ? ' style="background:conic-gradient(from -90deg,' + segs.join(",") + ')"' : "") + '></div><div class="dwc-disk-grooves"></div></div>' +
        '<div class="dwc-disk-arm" aria-hidden="true"></div>' +
        '<div class="dwc-disk-hubcap" aria-hidden="true">💾</div>' +
        '<div class="dwc-disk-shadow" aria-hidden="true"></div>' +
      "</div>" +
      '<p class="dwc-disk-usedline">' + fmtFn(usedBytes) + " of " + fmtFn(quotaBytes) + " used</p>" +
    "</div>" +
    (legend ? '<ul class="dwc-disk-legend">' + legend + "</ul>" : "") +
  "</div>" +
  (bd.remainder ? '<p class="dwc-disk-note">Packages are counted in your total, but not broken down file by file.</p>' : "");
}

  // Disk row for the Repo meter: built from state.files — the same
  // manifest entries listed below — so the chart and the file list
  // can never disagree. Counted-but-unitemised bytes (seller
  // packages, kept copies) ride as the honest Packages remainder
  // segment instead of hiding the disk.
  function repoDiskRowHTML(used, quota) {
    var bd = repoDiskBreakdown(state.files, used);
    if (!bd.cats.length && used > 0) return "";
    return repoDiskHTML(bd, used, quota, fmtBytes);
  }

  function meterHTML() {
    var u = state.usage;
    if (!u) return "";
    var t = u.total || null;
    var used = t ? t.used_bytes : ((u.seller ? u.seller.used_bytes : 0) + (u.buyer ? u.buyer.used_bytes : 0));
    var quota = t ? t.quota_bytes : 10 * 1024 * 1024 * 1024;
    var remaining = Math.max(0, quota - used);
    var pct = quota ? Math.min(100, Math.round((used / quota) * 1000) / 10) : 0;
    return '<section class="card dwc-storage-card repo-meter"><div class="dwc-storage-head">' +
      '<h3 style="margin:0">💾 Your storage</h3>' +
      '<span class="dwc-storage-free">' + fmtBytes(remaining) + " free of 10 GB</span></div>" +
      repoDiskRowHTML(used, quota) +
      '<div class="dwc-storage-bar"><div class="dwc-storage-fill" style="width:' + pct + '%"></div></div>' +
      '<p class="dwc-storage-note">' + fmtBytes(used) + " used" +
      (u.seller ? " · selling files " + fmtBytes(u.seller.used_bytes) : "") +
      (u.buyer ? " · kept purchases &amp; files " + fmtBytes(u.buyer.used_bytes) : "") + "</p>" +
      // The ONE soft line about more room — a small muted link, no
      // modal, no banner, no pricing (Chris, Dec 26 spec).
      '<p class="repo-soft"><a href="contact.html">Need more room? Storage upgrades are coming — ask Chris.</a></p></section>';
  }

  function sortBarHTML() {
    function btn(key, label) {
      var on = state.sortKey === key;
      var arrow = on ? (state.sortDir === 1 ? " ↑" : " ↓") : "";
      return '<button type="button" class="btn ghost small repo-sort-btn' + (on ? " on" : "") +
        '" data-sort="' + key + '" aria-pressed="' + on + '">' + label + arrow + "</button>";
    }
    return '<div class="repo-toolbar" role="group" aria-label="Sort files">' +
      '<span class="repo-toolbar-label">Sort by:</span>' +
      btn("name", "Name") + btn("size", "Size") + btn("type", "Type") +
      '<span class="repo-count">' + state.files.length + (state.files.length === 1 ? " file" : " files") + "</span></div>";
  }

  function swatchesHTML(target) {
    var sw = COLORS.map(function (c) {
      return '<button type="button" class="repo-swatch" data-color-target="' + esc(target) +
        '" data-color="' + c.id + '" title="' + c.label + '" aria-label="Label ' + c.label + '"' +
        ' style="background:' + c.hex + '"></button>';
    }).join("");
    return '<span class="repo-swatches" role="group" aria-label="Colour labels">' + sw +
      '<button type="button" class="repo-swatch repo-swatch-none" data-color-target="' + esc(target) +
      '" data-color="" title="No label" aria-label="Clear label">✕</button></span>';
  }

  function folderStripHTML() {
    var seen = {};
    state.files.forEach(function (f) { if (f.folder) seen[f.folder] = true; });
    var folders = Object.keys(seen).sort(function (a, b) { return a.localeCompare(b); });
    if (!folders.length) return "";
    var rows = folders.map(function (folder) {
      var rep = state.files.filter(function (f) { return f.folder === folder; })[0];
      var col = effectiveColor(rep);
      var target = "folder:" + folder;
      return '<div class="repo-folder-row">' +
        '<span class="repo-dot" style="background:' + (colorHex(col) || "transparent") + '"></span>' +
        '<span class="repo-folder-name">📂 ' + esc(folder) + "</span>" +
        '<button type="button" class="btn ghost small" data-picker="' + esc(target) + '">Label folder</button>' +
        (state.pickerFor === target ? swatchesHTML(target) : "") + "</div>";
    }).join("");
    return '<section class="card repo-folders"><h3 style="margin-top:0">📂 Folder colours</h3>' +
      "<p>Tag a whole folder group with a colour — every file in it wears the dot.</p>" + rows + "</section>";
  }

  function fileRowHTML(f) {
    var col = effectiveColor(f);
    var target = "file:" + f.id;
    var canManage = f.id != null; // kept-package entries have no storage_files id
    var meta = [typeOf(f), fmtBytes(f.size_bytes), fmtDate(f.created_at)].filter(Boolean).join(" · ");
    return '<div class="repo-file">' +
      '<span class="repo-dot" style="background:' + (colorHex(col) || "transparent") + '"></span>' +
      '<div class="repo-file-main"><span class="repo-file-name">' + esc(f.display_name || "file") + "</span>" +
      '<span class="repo-file-meta">' + esc(meta) +
      (f.folder ? ' · <span class="repo-folder-chip">📂 ' + esc(f.folder) + "</span>" : "") +
      (f.kind === "kept_package" ? ' · <span class="repo-folder-chip">kept purchase</span>' : "") +
      (f.status === "pending" ? ' · <span class="repo-folder-chip">pending</span>' : "") + "</span>" +
      (state.pickerFor === target ? swatchesHTML(target) : "") + "</div>" +
      '<div class="repo-file-actions">' +
      (f.download_url ? '<a class="btn ghost small" href="' + esc(f.download_url) + '">Save</a>' : "") +
      (canManage ? '<button type="button" class="btn ghost small" data-picker="' + esc(target) + '">🎨 Label</button>' : "") +
      (canManage ? '<button type="button" class="btn ghost small repo-delete" data-delete="' + f.id + '">Delete</button>' : "") +
      "</div></div>";
  }

  function duplicatesHTML() {
    var groups = duplicateGroups();
    if (!groups.length) return "";
    var inner = groups.map(function (g) {
      return '<div class="repo-dup-group"><p class="repo-dup-title">“' + esc(g[0].display_name || "file") + "” — " +
        fmtBytes(g[0].size_bytes) + " × " + g.length + " copies</p>" +
        g.map(fileRowHTML).join("") + "</div>";
    }).join("");
    return '<section class="card repo-dups"><h3 style="margin-top:0">👯 Possible duplicates</h3>' +
      "<p>These files share a name and size, so they <em>might</em> be copies of each other. " +
      "Nothing is removed for you — check them, and only delete one if you're sure.</p>" + inner + "</section>";
  }

  function appHTML() {
    var list = sortedFiles();
    var filesSection = list.length
      ? '<section class="card repo-files">' + list.map(fileRowHTML).join("") + "</section>"
      : '<div class="panel lock repo-lock"><div class="lock-ico" aria-hidden="true">📁</div>' +
        "<p><b>Nothing in your Repo yet.</b></p>" +
        "<p>Files you store here — listing pictures, kept purchases, things you make — will land in your Repo as you add them.</p></div>";
    return meterHTML() + sortBarHTML() + folderStripHTML() + filesSection + duplicatesHTML();
  }

  function render() {
    if (!root) return;
    root.innerHTML = state.me ? appHTML() : gateHTML();
  }

  /* ---------- actions ---------- */
  async function setColor(target, color) {
    var kind = target.split(":")[0];
    var key = target.slice(kind.length + 1);
    var body = { device_id: deviceId(), action: "set-color", color_label: color };
    if (kind === "file") body.file_id = Number(key); else body.folder = key;
    var res = await apiPost("/storage", body);
    if (res && res.ok && res.persisted) {
      // Server saved it — drop any device-only shadow for the target.
      if (kind === "file") {
        delete state.localColors.files[key];
        state.files.forEach(function (f) { if (String(f.id) === key) f.color_label = color; });
      } else {
        delete state.localColors.folders[key];
        state.files.forEach(function (f) { if (f.folder === key) f.color_label = color; });
      }
      saveLocalColors();
      status(color ? "Label saved." : "Label cleared.");
    } else {
      // Migration not run yet (persisted:false) or the call failed:
      // keep the label on this device only, and say so once.
      if (kind === "file") state.localColors.files[key] = color;
      else if (color) state.localColors.folders[key] = color; else delete state.localColors.folders[key];
      if (!color && kind === "file") delete state.localColors.files[key];
      saveLocalColors();
      if (!state.colorNoteShown) {
        state.colorNoteShown = true;
        status("Label kept on this device only for now — server colour labels switch on with a later update.", false);
      }
    }
    state.pickerFor = null;
    render();
  }

  async function deleteFile(id) {
    var f = state.files.filter(function (x) { return String(x.id) === String(id); })[0];
    if (!f) return;
    if (!window.confirm("Delete “" + (f.display_name || "this file") + "” from your storage? This removes the stored copy — it can't be undone from here.")) return;
    var res = await apiPost("/storage", { device_id: deviceId(), action: "delete", file_id: Number(id) });
    if (res && res.ok) {
      state.files = state.files.filter(function (x) { return String(x.id) !== String(id); });
      delete state.localColors.files[id];
      saveLocalColors();
      if (res.usage) state.usage = res.usage.total ? res.usage : state.usage;
      status("Deleted. Your storage meter is up to date.");
      loadUsage(true);
      render();
    } else {
      status((res && res.error) || "That delete didn't go through — try again.", true);
    }
  }

  root.addEventListener("click", function (ev) {
    var sortBtn = ev.target.closest("[data-sort]");
    if (sortBtn) {
      var key = sortBtn.getAttribute("data-sort");
      if (state.sortKey === key) state.sortDir = -state.sortDir;
      else { state.sortKey = key; state.sortDir = key === "size" ? -1 : 1; }
      render();
      return;
    }
    var picker = ev.target.closest("[data-picker]");
    if (picker) {
      var t = picker.getAttribute("data-picker");
      state.pickerFor = state.pickerFor === t ? null : t;
      render();
      return;
    }
    var sw = ev.target.closest("[data-color-target]");
    if (sw) { setColor(sw.getAttribute("data-color-target"), sw.getAttribute("data-color") || ""); return; }
    var del = ev.target.closest("[data-delete]");
    if (del) { deleteFile(del.getAttribute("data-delete")); }
  });

  /* ---------- loading ---------- */
  async function loadUsage(silent) {
    var data = await apiGet("/storage?action=usage&device_id=" + encodeURIComponent(deviceId()));
    if (data && data.ok) {
      // storage.js spreads usageFor() at the top level; tolerate a
      // nested `usage` block too so either shape renders the meter.
      state.usage = data.usage || data;
    } else if (!silent) {
      state.usage = null;
    }
  }

  async function boot() {
    if (!root) return;
    var prof = await apiGet("/profile?device_id=" + encodeURIComponent(deviceId()));
    state.me = (prof && prof.profile) || null;
    if (!state.me) { render(); return; }
    root.innerHTML = '<p style="color:var(--muted)" role="status">Loading your Repo…</p>';
    await loadUsage(false);
    var man = await apiGet("/storage?action=download-all-manifest&scope=all&device_id=" + encodeURIComponent(deviceId()));
    if (man && man.ok) {
      state.files = (man.entries || []).filter(function (e) { return e && (e.display_name || e.id != null); });
      render();
    } else {
      // Honest failure state: show what the endpoint actually said
      // (e.g. storage tables not set up yet) instead of a fake list.
      root.innerHTML = meterHTML() +
        '<div class="panel lock repo-lock"><div class="lock-ico" aria-hidden="true">📁</div>' +
        "<p><b>Your Repo couldn't load your files.</b></p><p>" +
        esc((man && man.error) || "Something went wrong reaching storage — try again in a bit.") + "</p></div>";
      status((man && man.error) || "Couldn't load your files.", true);
    }
  }

  boot();
})();
