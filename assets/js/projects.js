/* Project Repo — Vicinova project repositories (Chris spec, Dec 18 2026).
   Loaded AFTER community.js (community.html). Views are globals called
   from community.js renderView(); actions hang off window.DWC like the
   rest of the app. Self-contained fetch helpers (same /api + device_id
   idiom as community.js) so this file can grow without touching the
   big file again. Styling is injected once, scoped .prj-*, in the site
   brand: dark glass, neon RGB-gradient borders, candy-ticket buttons —
   never a plain pill, never GitHub's look. */
(function () {
  "use strict";
  var API = "/api/projects";
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function deviceId() {
    try { return localStorage.getItem("dwc-device-id") || ""; } catch (e) { return ""; }
  }
  async function apiGet(qs) {
    try {
      var res = await fetch(API + "?" + qs);
      return await res.json().catch(function () { return { ok: false, error: "Request failed." }; });
    } catch (e) { return { ok: false, error: "Couldn't reach Project Repo — check your connection." }; }
  }
  async function apiPost(body) {
    body = body || {};
    body.device_id = deviceId();
    try {
      var res = await fetch(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      return await res.json().catch(function () { return { ok: false, error: "Request failed." }; });
    } catch (e) { return { ok: false, error: "Couldn't reach Project Repo — check your connection." }; }
  }
  function notice(msg) {
    var el = document.getElementById("dwc-notice");
    if (el) { el.style.display = ""; el.innerHTML = esc(msg); }
  }
  function rerender() { if (window.DWC && DWC.go) { var h = location.hash; location.hash = ""; location.hash = h; } if (typeof window.__prjRefresh === "function") window.__prjRefresh(); }

  var CSS = [
    ".prj-wrap{max-width:980px;margin:0 auto;padding:6px}",
    ".prj-card{background:rgba(10,8,24,.88);border:2px solid transparent;border-radius:14px;background-clip:padding-box;box-shadow:0 0 0 2px rgba(255,45,149,.55),0 0 18px rgba(34,211,238,.25);padding:16px;margin:0 0 16px;color:#f4f0ff}",
    ".prj-title{font-size:24px;margin:0 0 4px;background:linear-gradient(90deg,#ff2d95,#ffb347,#22d3ee,#a3e635);-webkit-background-clip:text;background-clip:text;color:transparent}",
    ".prj-sub{color:#bdb4e6;font-size:14px;margin:0 0 10px}",
    ".prj-btn{cursor:pointer;border-radius:10px;border:2px solid #22d3ee;background:rgba(34,211,238,.12);color:#eafcff;font-weight:700;padding:8px 14px;font-size:14px}",
    ".prj-btn:hover{box-shadow:0 0 12px rgba(34,211,238,.6)}",
    ".prj-btn-pink{border-color:#ff2d95;background:rgba(255,45,149,.14)}",
    ".prj-btn:disabled{opacity:.45;cursor:not-allowed;box-shadow:none}",
    ".prj-dot{display:inline-block;width:12px;height:12px;border-radius:50%;margin-right:6px;vertical-align:-1px;box-shadow:0 0 8px currentColor}",
    ".prj-heart{display:inline-block;font-size:15px;background:linear-gradient(90deg,#ff2d95,#ffb347,#22d3ee);-webkit-background-clip:text;background-clip:text;color:transparent}",
    ".prj-beat{display:inline-block;font-size:15px;background:linear-gradient(90deg,#22d3ee,#a3e635,#ff2d95);-webkit-background-clip:text;background-clip:text;color:transparent;animation:prjPulse 1.1s ease-in-out infinite}",
    "@keyframes prjPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.25)}}",
    ".prj-table{width:100%;border-collapse:collapse;font-size:13.5px}",
    ".prj-table td{padding:6px 8px;border-bottom:1px solid rgba(189,180,230,.18);vertical-align:top}",
    ".prj-file{display:flex;justify-content:space-between;gap:10px;padding:7px 10px;border:1px solid rgba(189,180,230,.22);border-radius:9px;margin:0 0 6px;background:rgba(255,255,255,.03)}",
    ".prj-langbar{display:flex;height:12px;border-radius:6px;overflow:hidden;margin:6px 0}",
    ".prj-langbar span{display:block;height:100%}",
    ".prj-input,.prj-select,.prj-area{width:100%;box-sizing:border-box;background:#171233;color:#f4f0ff;border:1.5px solid rgba(34,211,238,.5);border-radius:9px;padding:8px 10px;font-size:14px;margin:0 0 8px}",
    ".prj-area{min-height:70px}",
    ".prj-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}",
    ".prj-meta{color:#bdb4e6;font-size:12.5px}",
    ".prj-gear{float:right}",
    ".prj details.prj-settings{margin:0 0 12px}.prj summary{cursor:pointer;font-weight:700}"
  ].join("\n");
  var cssDone = false;
  function ensureCSS() {
    if (cssDone) return; cssDone = true;
    var st = document.createElement("style"); st.id = "prj-css"; st.textContent = CSS;
    document.head.appendChild(st);
  }
  var LANG_COLORS = ["#ff2d95", "#22d3ee", "#ffb347", "#a3e635", "#e879f9", "#818cf8", "#facc15", "#fb923c"];
  function statusBadge(repo) {
    if (repo.status === "finished") return '<span class="prj-beat" title="Finished">☺╱╲</span> <strong>Finished</strong>';
    var dot = '<span class="prj-dot" style="background:' + esc(repo.status_color) + ";color:" + esc(repo.status_color) + '"></span>';
    var heart = repo.open_source ? ' <span class="prj-heart" title="Open-source — the owner allows others to build on this">♥</span>' : "";
    return dot + "<strong>" + esc(repo.status_label) + "</strong>" + heart;
  }
  function statusTableHTML(statuses, openBlurb) {
    var rows = Object.keys(statuses || {}).map(function (k) {
      var s = statuses[k];
      var mark = s.symbol === "heartbeat"
        ? '<span class="prj-beat">☺╱╲</span>'
        : '<span class="prj-dot" style="background:' + esc(s.color) + ";color:" + esc(s.color) + '"></span>';
      return "<tr><td style=\"white-space:nowrap\">" + mark + "<strong>" + esc(s.label) + "</strong></td><td>" + esc(s.blurb) + "</td></tr>";
    }).join("");
    rows += '<tr><td style="white-space:nowrap"><span class="prj-heart">♥</span> <strong>Open / open-source</strong></td><td>' + esc(openBlurb || "") + "</td></tr>";
    return '<table class="prj-table">' + rows + "</table>";
  }

  // ---------- List view (#/projects) ----------
  window.viewProjectRepo = async function (el) {
    ensureCSS();
    el.innerHTML = '<div class="prj-wrap prj"><div class="prj-card"><h2 class="prj-title">📁 Project Repo</h2><p class="prj-sub">Loading projects…</p></div></div>';
    var data = await apiGet("action=list&device_id=" + encodeURIComponent(deviceId()));
    if (!data || !data.ok) {
      el.innerHTML = '<div class="prj-wrap prj"><div class="prj-card"><h2 class="prj-title">📁 Project Repo</h2><p class="prj-sub">' + esc((data && data.error) || "Project Repo is being set up — check back soon.") + "</p></div></div>";
      return;
    }
    var signedIn = !!deviceId();
    var create = signedIn ? [
      '<div class="prj-card"><h3 style="margin:0 0 8px">✨ Start a project</h3>',
      '<input class="prj-input" id="prj-new-name" maxlength="80" placeholder="Project name — e.g. My Card Binder App">',
      '<textarea class="prj-area" id="prj-new-desc" maxlength="2000" placeholder="What is it? A sentence or two is plenty."></textarea>',
      '<div class="prj-row"><select class="prj-select" id="prj-new-vis" style="max-width:230px">',
      '<option value="public">🌍 Public — anyone can view or download</option><option value="members">🏠 Site members only</option><option value="friends">👥 Friends only</option><option value="private">🔒 Private — just me</option></select>',
      '<select class="prj-select" id="prj-new-status" style="max-width:230px">' +
      Object.keys(data.statuses).map(function (k) { return '<option value="' + k + '">' + esc(data.statuses[k].label) + "</option>"; }).join("") + "</select>",
      '<label class="prj-meta"><input type="checkbox" id="prj-new-open"> ♥ Open-source — others may build on it</label></div>',
      '<button type="button" class="prj-btn prj-btn-pink" onclick="DWC.projectCreate()">Create project</button>',
      '<p class="prj-meta">Your project lives in your own storage space, same as the rest of your stuff. You can change every one of these later from the ⚙️ settings on the project page.</p></div>'
    ].join("") : '<div class="prj-card"><p class="prj-sub">Project Repo is for members — make a free profile (or sign in) to browse projects and start your own.</p></div>';
    var cards = (data.repos || []).map(function (r) {
      return '<div class="prj-card"><div class="prj-row" style="justify-content:space-between"><strong style="font-size:17px"><a href="#/project/' + r.id + '" style="color:#7df9ff">' + esc(r.name) + "</a></strong><span>" + statusBadge(r) + "</span></div>" +
        '<p class="prj-sub" style="margin:4px 0">' + esc(r.description || "No description yet.") + "</p>" +
        '<p class="prj-meta">by @' + esc(r.owner_username) + " · " + (r.visibility === "public" ? "🌍 Public — anyone" : r.visibility === "members" ? "🏠 Members only" : r.visibility === "friends" ? "👥 Friends only" : "🔒 Private") +
        " · " + r.follower_count + " follower" + (r.follower_count === 1 ? "" : "s") + (r.forked_from_id ? " · forked from another project" : "") + "</p></div>";
    }).join("");
    el.innerHTML = '<div class="prj-wrap prj">' +
      '<div class="prj-card"><h2 class="prj-title">📁 Project Repo</h2>' +
      '<p class="prj-sub">Everyone\'s projects, in plain language — like a friendly GitHub. Follow the ones you love, fork the open ones, and cheer people on.</p>' +
      "<details><summary>🎨 What do the status colors mean?</summary>" + statusTableHTML(data.statuses, data.open_source_blurb) + "</details></div>" +
      create + (cards || '<div class="prj-card"><p class="prj-sub">No projects to show yet — yours could be the first.</p></div>') + "</div>";
  };

  // ---------- Detail view (#/project/<id>) ----------
  window.viewProjectRepoDetail = async function (el, repoId) {
    ensureCSS();
    window.__prjRefresh = function () { window.viewProjectRepoDetail(el, repoId); };
    el.innerHTML = '<div class="prj-wrap prj"><div class="prj-card"><p class="prj-sub">Loading project…</p></div></div>';
    var data = await apiGet("action=repo&repo_id=" + repoId + "&device_id=" + encodeURIComponent(deviceId()));
    if (!data || !data.ok) {
      el.innerHTML = '<div class="prj-wrap prj"><div class="prj-card"><h2 class="prj-title">📁 Project Repo</h2><p class="prj-sub">' + esc((data && data.error) || "That project is private, or it doesn't exist.") + '</p><button type="button" class="prj-btn" onclick="DWC.go(\'projects\')">← All projects</button></div></div>';
      return;
    }
    var r = data.repo;
    var files = (data.files || []).map(function (f) {
      var right = f.source === "link"
        ? '<a href="' + esc(f.external_url) + '" target="_blank" rel="noopener" style="color:#7df9ff">open link ↗</a>'
        : '<a href="/api/projects?action=download&repo_id=' + r.id + "&file_id=" + f.id + "&device_id=" + encodeURIComponent(deviceId()) + '" style="color:#7df9ff">download</a>';
      var del = r.is_mine ? ' <button type="button" class="prj-btn" style="padding:2px 8px" onclick="DWC.projectDeleteFile(' + r.id + "," + f.id + ')">✕</button>' : "";
      return '<div class="prj-file"><span>📄 <strong>' + esc(f.name) + '</strong> <span class="prj-meta">' + esc(f.language) + (f.source === "link" ? " · link" : " · " + Math.max(1, Math.round(f.size_bytes / 102.4) / 10) + " KB") + '</span></span><span>' + right + del + "</span></div>";
    }).join("");
    var langs = data.languages || [];
    var langBar = langs.length ? '<div class="prj-langbar">' + langs.map(function (l, i) {
      return '<span style="width:' + l.pct + "%;background:" + LANG_COLORS[i % LANG_COLORS.length] + '" title="' + esc(l.language) + " " + l.pct + '%"></span>';
    }).join("") + "</div><p class=\"prj-meta\">" + langs.map(function (l, i) {
      return '<span class="prj-dot" style="background:' + LANG_COLORS[i % LANG_COLORS.length] + ";color:" + LANG_COLORS[i % LANG_COLORS.length] + '"></span>' + esc(l.language) + " " + l.pct + "%";
    }).join(" · ") + "</p>" : "";
    var updates = (data.updates || []).map(function (u) {
      return '<div class="prj-file"><span>' + (u.kind === "triumph" ? "🏆" : "🚀") + " <strong>" + esc(u.title || "Big step") + "</strong> — " + esc(u.body) + '</span><span class="prj-meta">' + esc(String(u.created_at || "").slice(0, 10)) + "</span></div>";
    }).join("");
    var comments = (data.comments || []).map(function (c) {
      return '<div class="prj-file"><span><strong>@' + esc(c.username) + "</strong> " + esc(c.body) + '</span><span class="prj-meta">' + esc(String(c.created_at || "").slice(0, 10)) + "</span></div>";
    }).join("");
    var snaps = (data.snapshots || []).map(function (s) {
      return '<div class="prj-file"><span>💾 <strong>' + esc(s.label) + "</strong>" + (s.is_rollback_point ? ' <span class="prj-heart">⬅ main rollback point</span>' : "") + '</span><span>' +
        (r.is_mine ? '<button type="button" class="prj-btn" style="padding:2px 8px" onclick="DWC.projectSetRollback(' + r.id + "," + s.id + ')">Make rollback point</button> <button type="button" class="prj-btn" style="padding:2px 8px" onclick="DWC.projectRollback(' + r.id + "," + s.id + ')">Roll back to this</button>' : "") + "</span></div>";
    }).join("");
    var settings = r.is_mine ? [
      '<details class="prj-settings"><summary>⚙️ Project settings</summary>',
      '<label class="prj-meta">Status</label><select class="prj-select" id="prj-set-status">' +
      Object.keys(data.statuses).map(function (k) { return '<option value="' + k + '"' + (r.status === k ? " selected" : "") + ">" + esc(data.statuses[k].label) + "</option>"; }).join("") + "</select>",
      '<label class="prj-meta">Who can see it</label><select class="prj-select" id="prj-set-vis">' +
      [["public", "🌍 Public — anyone can view or download"], ["members", "🏠 Site members only"], ["friends", "👥 Friends only"], ["private", "🔒 Private — just me"]].map(function (v) { return '<option value="' + v[0] + '"' + (r.visibility === v[0] ? " selected" : "") + ">" + v[1] + "</option>"; }).join("") + "</select>",
      '<label class="prj-meta">Who can comment</label><select class="prj-select" id="prj-set-policy">' +
      [["followers", "Followers (and my friends)"], ["friends", "Friends only"], ["open", "Anyone who can see it"], ["off", "Comments off"]].map(function (v) { return '<option value="' + v[0] + '"' + (r.comment_policy === v[0] ? " selected" : "") + ">" + v[1] + "</option>"; }).join("") + "</select>",
      '<label class="prj-meta"><input type="checkbox" id="prj-set-open"' + (r.open_source ? " checked" : "") + "> ♥ Open-source — others may fork &amp; build on it</label>",
      '<label class="prj-meta">Description</label><textarea class="prj-area" id="prj-set-desc">' + esc(r.description) + "</textarea>",
      '<label class="prj-meta">Notes (plans, to-dos, anything)</label><textarea class="prj-area" id="prj-set-notes">' + esc(r.notes) + "</textarea>",
      '<label class="prj-meta">README (shows on the project page)</label><textarea class="prj-area" id="prj-set-readme">' + esc(r.readme) + "</textarea>",
      '<label class="prj-meta">GitHub link (optional)</label><input class="prj-input" id="prj-set-github" value="' + esc(r.github_url) + '" placeholder="https://github.com/you/project">',
      '<label class="prj-meta">Google Drive link (optional)</label><input class="prj-input" id="prj-set-drive" value="' + esc(r.drive_url) + '" placeholder="https://drive.google.com/…">',
      '<div class="prj-row"><button type="button" class="prj-btn prj-btn-pink" onclick="DWC.projectSaveSettings(' + r.id + ')">Save settings</button>',
      '<button type="button" class="prj-btn" onclick="DWC.projectDelete(' + r.id + ')">Delete project</button></div></details>'
    ].join("") : "";
    var ownerTools = r.is_mine ? [
      '<div class="prj-card"><h3 style="margin:0 0 8px">➕ Add work</h3>',
      '<div class="prj-row"><input type="file" id="prj-file-input"><button type="button" class="prj-btn" onclick="DWC.projectUpload(' + r.id + ')">Upload file</button></div>',
      '<p class="prj-meta">Files up to 25 MB. They count against your storage space.</p>',
      '<div class="prj-row"><input class="prj-input" id="prj-link-url" style="flex:2" placeholder="Paste a GitHub repo link, a Google Drive share link, or any https:// file link">',
      '<button type="button" class="prj-btn" onclick="DWC.projectImportLink(' + r.id + ')">Add by link</button></div>',
      '<div class="prj-row"><button type="button" class="prj-btn" disabled title="Coming later">Connect GitHub (coming later)</button>',
      '<button type="button" class="prj-btn" disabled title="Coming later">Connect Google Drive (coming later)</button></div>',
      '<p class="prj-meta">One-tap GitHub / Drive sign-in isn\'t built yet — for now, paste a share link above and it lands in your file list as a link. No fake buttons here: if it\'s greyed out, it isn\'t live yet.</p>',
      '<h4 style="margin:12px 0 6px">📣 Post a big step or triumph</h4>',
      '<input class="prj-input" id="prj-upd-title" maxlength="120" placeholder="Title — e.g. First playable build!">',
      '<textarea class="prj-area" id="prj-upd-body" maxlength="1000" placeholder="Tell your followers what happened…"></textarea>',
      '<div class="prj-row"><button type="button" class="prj-btn" onclick="DWC.projectPostUpdate(' + r.id + ",'step')\">Post big step</button>",
      '<button type="button" class="prj-btn prj-btn-pink" onclick="DWC.projectPostUpdate(' + r.id + ",'triumph')\">🏆 Post triumph</button></div>",
      '<h4 style="margin:12px 0 6px">💾 Save states &amp; rollback</h4>',
      '<div class="prj-row"><input class="prj-input" id="prj-snap-label" style="flex:2" maxlength="120" placeholder="Name this save state — e.g. Before the big rewrite">',
      '<label class="prj-meta"><input type="checkbox" id="prj-snap-main"> Main rollback point</label>',
      '<button type="button" class="prj-btn" onclick="DWC.projectSnapshot(' + r.id + ')">Save state</button></div>',
      (snaps || '<p class="prj-meta">No save states yet.</p>') + "</div>"
    ].join("") : "";
    el.innerHTML = '<div class="prj-wrap prj">' +
      '<div class="prj-card"><button type="button" class="prj-btn" onclick="DWC.go(\'projects\')">← All projects</button>' +
      '<h2 class="prj-title" style="margin-top:10px">📁 ' + esc(r.name) + "</h2>" +
      '<p class="prj-sub">by @' + esc(r.owner_username) + " · " + (r.visibility === "public" ? "🌍 Public — anyone" : r.visibility === "members" ? "🏠 Members only" : r.visibility === "friends" ? "👥 Friends only" : "🔒 Private") + (r.forked_from_id ? " · forked from another project" : "") + "</p>" +
      '<p style="margin:6px 0">' + statusBadge(r) + "</p>" + langBar +
      '<div class="prj-row" style="margin-top:8px">' +
      (r.is_mine ? "" : '<button type="button" class="prj-btn prj-btn-pink" onclick="DWC.projectFollow(' + r.id + "," + (r.is_following ? "false" : "true") + ')">' + (r.is_following ? "✓ Following" : "+ Follow Project") + "</button>") +
      '<span class="prj-meta">' + r.follower_count + " follower" + (r.follower_count === 1 ? "" : "s") + "</span>" +
      (!r.is_mine && (r.visibility === "public" || r.open_source) ? '<button type="button" class="prj-btn" onclick="DWC.projectFork(' + r.id + ')">🍴 Fork — copy it into my projects</button>' : "") +
      (r.github_url ? '<a href="' + esc(r.github_url) + '" target="_blank" rel="noopener" style="color:#7df9ff">GitHub ↗</a>' : "") +
      (r.drive_url ? '<a href="' + esc(r.drive_url) + '" target="_blank" rel="noopener" style="color:#7df9ff">Google Drive ↗</a>' : "") +
      "</div></div>" +
      settings +
      '<div class="prj-card"><h3 style="margin:0 0 8px">📄 Files</h3>' + (files || '<p class="prj-sub">No files yet.</p>') + "</div>" +
      ownerTools +
      '<div class="prj-card"><h3 style="margin:0 0 8px">📖 About this project</h3>' +
      "<p>" + esc(r.readme || r.description || "The owner hasn't written a README yet.") + "</p>" +
      (r.notes ? '<h4 style="margin:10px 0 4px">📝 Notes</h4><p>' + esc(r.notes) + "</p>" : "") +
      "<details style=\"margin-top:10px\"><summary>🎨 What do the status colors mean?</summary>" + statusTableHTML(data.statuses, data.open_source_blurb) + "</details></div>" +
      '<div class="prj-card"><h3 style="margin:0 0 8px">🚀 Big steps &amp; triumphs</h3>' + (updates || '<p class="prj-sub">Nothing posted yet — followers hear about big steps here.</p>') + "</div>" +
      '<div class="prj-card"><h3 style="margin:0 0 8px">💬 Comments</h3>' + (comments || '<p class="prj-sub">No comments yet.</p>') +
      (data.can_comment
        ? '<textarea class="prj-area" id="prj-comment-body" maxlength="1000" placeholder="Say something kind or helpful…"></textarea><button type="button" class="prj-btn" onclick="DWC.projectComment(' + r.id + ')">Comment</button>'
        : '<p class="prj-meta">' + (r.comment_policy === "off" ? "Comments are turned off for this project." : r.comment_policy === "friends" ? "Only the owner's friends can comment here." : "Followers can comment — tap +Follow Project above to join in. The owner's friends can comment too.") + "</p>") +
      "</div></div>";
  };

  // ---------- Actions ----------
  window.DWC = window.DWC || {};
  DWC.projectCreate = async function () {
    var name = document.getElementById("prj-new-name").value;
    var data = await apiPost({
      action: "create", name: name,
      description: document.getElementById("prj-new-desc").value,
      visibility: document.getElementById("prj-new-vis").value,
      status: document.getElementById("prj-new-status").value,
      open_source: document.getElementById("prj-new-open").checked
    });
    if (data && data.ok) { location.hash = "#/project/" + data.repo.id; }
    else notice((data && data.error) || "Couldn't create the project.");
  };
  DWC.projectSaveSettings = async function (id) {
    var data = await apiPost({
      action: "update", repo_id: id,
      status: document.getElementById("prj-set-status").value,
      visibility: document.getElementById("prj-set-vis").value,
      comment_policy: document.getElementById("prj-set-policy").value,
      open_source: document.getElementById("prj-set-open").checked,
      description: document.getElementById("prj-set-desc").value,
      notes: document.getElementById("prj-set-notes").value,
      readme: document.getElementById("prj-set-readme").value,
      github_url: document.getElementById("prj-set-github").value,
      drive_url: document.getElementById("prj-set-drive").value
    });
    if (data && data.ok) { notice("Settings saved."); rerender(); } else notice((data && data.error) || "Couldn't save settings.");
  };
  DWC.projectUpload = function (id) {
    var input = document.getElementById("prj-file-input");
    var file = input && input.files && input.files[0];
    if (!file) { notice("Pick a file first."); return; }
    var reader = new FileReader();
    reader.onload = async function () {
      var b64 = String(reader.result || "").split(",")[1] || "";
      var data = await apiPost({ action: "upload", repo_id: id, file: { fileName: file.name, mimeType: file.type || "", dataBase64: b64 } });
      if (data && data.ok) { notice("Uploaded " + file.name + "."); rerender(); } else notice((data && data.error) || "Upload failed.");
    };
    reader.readAsDataURL(file);
  };
  DWC.projectImportLink = async function (id) {
    var url = document.getElementById("prj-link-url").value;
    var data = await apiPost({ action: "import-link", repo_id: id, url: url });
    if (data && data.ok) { notice("Link added to the file list."); rerender(); } else notice((data && data.error) || "That link didn't work.");
  };
  DWC.projectDeleteFile = async function (repoId, fileId) {
    var data = await apiPost({ action: "delete-file", repo_id: repoId, file_id: fileId });
    if (data && data.ok) rerender(); else notice((data && data.error) || "Couldn't delete that file.");
  };
  DWC.projectFollow = async function (id, follow) {
    var data = await apiPost({ action: follow ? "follow" : "unfollow", repo_id: id });
    if (data && data.ok) rerender(); else notice((data && data.error) || "Couldn't update following.");
  };
  DWC.projectComment = async function (id) {
    var body = document.getElementById("prj-comment-body").value;
    var data = await apiPost({ action: "comment", repo_id: id, body: body });
    if (data && data.ok) rerender(); else notice((data && data.error) || "Couldn't post that comment.");
  };
  DWC.projectPostUpdate = async function (id, kind) {
    var data = await apiPost({ action: "post-update", repo_id: id, kind: kind, title: document.getElementById("prj-upd-title").value, body: document.getElementById("prj-upd-body").value });
    if (data && data.ok) { notice("Posted — your followers got the news."); rerender(); } else notice((data && data.error) || "Couldn't post that update.");
  };
  DWC.projectSnapshot = async function (id) {
    var data = await apiPost({ action: "snapshot", repo_id: id, label: document.getElementById("prj-snap-label").value, make_rollback_point: document.getElementById("prj-snap-main").checked });
    if (data && data.ok) { notice("Save state saved."); rerender(); } else notice((data && data.error) || "Couldn't save that state.");
  };
  DWC.projectSetRollback = async function (repoId, snapId) {
    var data = await apiPost({ action: "set-rollback", repo_id: repoId, snapshot_id: snapId });
    if (data && data.ok) { notice("That's your main rollback point now."); rerender(); } else notice((data && data.error) || "Couldn't set the rollback point.");
  };
  DWC.projectRollback = async function (repoId, snapId) {
    if (!window.confirm("Roll back to this save state? Files added after it will be removed from the project.")) return;
    var data = await apiPost({ action: "rollback", repo_id: repoId, snapshot_id: snapId });
    if (data && data.ok) { notice("Rolled back. Welcome back to how it was."); rerender(); } else notice((data && data.error) || "Rollback failed.");
  };
  DWC.projectFork = async function (id) {
    var data = await apiPost({ action: "fork", repo_id: id });
    if (data && data.ok) { location.hash = "#/project/" + data.repo.id; } else notice((data && data.error) || "Couldn't fork that project.");
  };
  DWC.projectDelete = async function (id) {
    if (!window.confirm("Delete this whole project and its files? This can't be undone.")) return;
    var data = await apiPost({ action: "delete", repo_id: id });
    if (data && data.ok) { location.hash = "#/projects"; } else notice((data && data.error) || "Couldn't delete the project.");
  };
})();
