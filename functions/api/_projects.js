// Project Repo — core logic for Vicinova project repositories.
// NOT a route (leading underscore) — imported by functions/api/projects.js,
// which is a thin action-dispatched route in the same style as storage.js
// and alerts.js. Split this way so the local bot suite
// (~/workspace/your_files/project-repo-dec18/test-project-repo.mjs) can
// import and exercise the real handlers against a mocked D1 + R2.
//
// WHAT THIS IS (Chris spec, Dec 18 2026): a GitHub-like-but-simpler home
// for members' project folders. A repo lives in the owner's existing
// storage allocation (same quotas as _creator.js: 10 GB when the member
// sells, 5 GB otherwise), holds uploaded files in the IMAGES R2 bucket
// under the "projects/" prefix, and carries a plain-language status,
// a visibility setting, followers, gated comments, progress updates,
// save-state snapshots with rollback, and one-tap Fork.
//
// TABLES (project-repo-migration.sql, also appended to schema.sql):
//   project_repos, repo_files, repo_follows, repo_comments,
//   repo_snapshots, repo_updates.
//
// INTEGRATIONS — HONEST STATE:
//   * Upload from this device: REAL (file bytes -> R2, row -> repo_files).
//   * Import by link (GitHub repo URL / Google Drive share link / any
//     https URL): REAL as a "link file" row — the repo stores the link
//     and shows it in the file list. No bytes are copied.
//   * GitHub / Google Drive OAuth connect: NOT built. The UI says so
//     plainly and offers import-by-link instead. Do not present the
//     connect buttons as working — they are disabled follow-ups.
//
// FORK / BRANCH JUDGMENT CALL (Chris authorized judgment): Fork is IN —
// one tap copies a public or open-source repo (metadata + file rows +
// file bytes references; link files copy as links) into the forker's
// own storage, charged against the forker's quota, credited with
// forked_from_id. Branch is OUT for v1: branches are the part of GitHub
// normal folks bounce off; snapshots + rollback give the same safety
// ("go back to how it was") in words people already understand.
import { json, noDb, getDb, readJson, profileByDevice, isOperator, nowMs, iso, createNotification } from "./_lib.js";
import { VAULT_MAX_BYTES, MY_STUFF_QUOTA_BYTES } from "./_creator.js";

// --- Status system (Chris's exact meanings, Dec 18 2026) -----------------
// key -> { label, color, blurb }. The two symbol statuses (finished,
// open-source) render as gradient symbols in the UI instead of a dot:
// finished = a happy face with a gradient HEARTBEAT (pulse line);
// open-source = a regular gradient heart. open_source is ALSO a repo
// flag (owner allows others to build on it) because a finished project
// can be open too — the flag shows the heart beside any status.
export const REPO_STATUSES = {
  not_started:   { label: "Not yet started", color: "#7cfc9a", blurb: "Pre-started — still in the planning stage. The idea is saved, the work hasn't begun." },
  started:       { label: "Started", color: "#22b45e", blurb: "Over a month in — early, slow progress. It's real, it's moving, give it time." },
  in_progress:   { label: "In progress", color: "#22d3ee", blurb: "In progress and going well — steady work is happening." },
  collaborative: { label: "Collaborative", color: "#2563eb", blurb: "Multiple people are working on this one together." },
  stuck:         { label: "Stuck — needs help", color: "#facc15", blurb: "Stuck and needs help. Follow the project and offer a hand if you can." },
  stuck_help:    { label: "Stuck — getting help", color: "#fb923c", blurb: "Stuck, but help has arrived — could still use more hands." },
  crisis:        { label: "Crisis", color: "#ef4444", blurb: "Needs professional or admin help, and possibly a rollback to a save state." },
  almost_done:   { label: "Almost done", color: "#e879f9", blurb: "Almost done — polished so far, final touches to go." },
  finished:      { label: "Finished", color: "#ff2d95", symbol: "heartbeat", blurb: "Finished! Done and beating — the happy face with the gradient heartbeat." },
};
export const REPO_STATUS_KEYS = Object.keys(REPO_STATUSES);
export const OPEN_SOURCE_BLURB = "Always open / open-source — the owner allows others to build on this. Shown with a regular gradient heart.";

export const REPO_VISIBILITIES = ["public", "members", "friends", "private"];
export const COMMENT_POLICIES = ["followers", "friends", "open", "off"];

const MAX_FILE_BYTES = 25 * 1024 * 1024; // per file, decoded — JSON upload ceiling, same spirit as storage.js
const MAX_NAME = 80, MAX_DESC = 2000, MAX_NOTES = 5000, MAX_COMMENT = 1000, MAX_UPDATE = 1000;

// Language names by extension — the breakdown bar is computed from the
// uploaded files' sizes, GitHub-style, but in plain words.
const EXT_LANG = {
  js: "JavaScript", mjs: "JavaScript", cjs: "JavaScript", ts: "TypeScript", tsx: "TypeScript", jsx: "JavaScript",
  html: "HTML", htm: "HTML", css: "CSS", scss: "CSS", json: "JSON", md: "Markdown", txt: "Text",
  py: "Python", rb: "Ruby", go: "Go", rs: "Rust", java: "Java", c: "C", h: "C", cpp: "C++", cs: "C#",
  php: "PHP", swift: "Swift", kt: "Kotlin", sql: "SQL", sh: "Shell", png: "Images", jpg: "Images",
  jpeg: "Images", gif: "Images", webp: "Images", svg: "Images", mp3: "Audio", wav: "Audio", mp4: "Video",
  stl: "3D Print Files", "3mf": "3D Print Files", zip: "Archives", pdf: "Documents",
};
export function languageFor(fileName) {
  const ext = String(fileName || "").split(".").pop().toLowerCase();
  return EXT_LANG[ext] || "Other";
}
// Pure + exported for the bot suite: [{language, bytes, pct}] biggest first.
export function languageBreakdown(files) {
  const by = new Map();
  let total = 0;
  for (const f of files || []) {
    const bytes = Math.max(1, Number(f.size_bytes || 0)); // link files count 1 so they still show
    const lang = languageFor(f.name);
    by.set(lang, (by.get(lang) || 0) + bytes);
    total += bytes;
  }
  if (!total) return [];
  return [...by.entries()]
    .map(([language, bytes]) => ({ language, bytes, pct: Math.round((bytes / total) * 1000) / 10 }))
    .sort((a, b) => b.bytes - a.bytes);
}

function isMissingTable(e) { return /no such table/i.test(String((e && e.message) || e)); }
function notSetup() {
  return json({ ok: false, error: "Project Repo isn't switched on yet — the shop still needs to run the project-repo database update. Nothing was saved." }, 503);
}
function bucketFor(env) { return env.IMAGES || null; }
function r2NotSetup() {
  return json({ ok: false, error: "File storage isn't bound yet — Chris needs to bind the IMAGES R2 bucket in the Cloudflare Pages settings. Nothing was uploaded.", r2_configured: false }, 503);
}

// The owner's existing storage allocation (same numbers as the rest of
// the site: sellers/creators 10 GB, everyone else 5 GB). Repo files are
// charged against it here; folding them into the storage.js usage view
// is a follow-up note in the build report, not silently skipped.
export function repoQuotaBytes(profile) {
  const sells = String((profile && profile.seller_types) || "").trim().length > 0;
  return sells ? VAULT_MAX_BYTES : MY_STUFF_QUOTA_BYTES;
}
async function repoBytesUsed(db, ownerId) {
  const r = await db.prepare("SELECT COALESCE(SUM(size_bytes),0) AS n FROM repo_files WHERE owner_id = ?").bind(ownerId).first();
  return Number(r?.n || 0);
}

async function isFriend(db, aId, bId) {
  if (!aId || !bId || aId === bId) return false;
  const r = await db.prepare("SELECT 1 AS x FROM friends WHERE (profile_id = ? AND friend_id = ?) OR (profile_id = ? AND friend_id = ?) LIMIT 1")
    .bind(aId, bId, bId, aId).first();
  return !!r;
}
async function isFollower(db, repoId, profileId) {
  if (!profileId) return false;
  const r = await db.prepare("SELECT 1 AS x FROM repo_follows WHERE repo_id = ? AND profile_id = ? LIMIT 1").bind(repoId, profileId).first();
  return !!r;
}

// Who may SEE a repo (Chris's four-way owner choice, Dec 19 2026):
// owner + operator always; public = anyone, view or download, including
// a guest with the direct link; members = any signed-in site member;
// friends = owner + owner's friends; private = owner + operator only.
// The repo SECTION itself (list/browse) is members-only — see the list
// action in handleProjectsGet; guests only ever reach a public repo
// through its direct link.
export async function canViewRepo(db, env, repo, me) {
  if (!repo) return false;
  if (me && (repo.owner_id === me.id || isOperator(env, me))) return true;
  if (repo.visibility === "public") return true;
  if (repo.visibility === "members") return !!me;
  if (repo.visibility === "friends" && me) return isFriend(db, repo.owner_id, me.id);
  return false;
}
// Who may COMMENT: signed in + can view + the owner's policy.
// Default followers: follow the project OR be the owner's friend.
// Owner can always comment on their own repo (replies, updates).
export async function canCommentRepo(db, repo, me) {
  if (!me || !repo) return false;
  if (repo.owner_id === me.id) return true;
  const policy = repo.comment_policy || "followers";
  if (policy === "off") return false;
  if (policy === "open") return true; // caller already checked canViewRepo
  if (policy === "friends") return isFriend(db, repo.owner_id, me.id);
  // followers (default)
  return (await isFollower(db, repo.id, me.id)) || (await isFriend(db, repo.owner_id, me.id));
}

async function shapeRepo(db, env, row, me) {
  const owner = await db.prepare("SELECT id, username FROM profiles WHERE id = ? LIMIT 1").bind(row.owner_id).first();
  const fc = await db.prepare("SELECT COUNT(*) AS n FROM repo_follows WHERE repo_id = ?").bind(row.id).first();
  const st = REPO_STATUSES[row.status] || REPO_STATUSES.not_started;
  return {
    id: row.id, owner_id: row.owner_id, owner_username: owner?.username ?? "member",
    name: row.name, description: row.description || "", notes: row.notes || "",
    readme: row.readme || "",
    visibility: row.visibility, status: row.status,
    status_label: st.label, status_color: st.color, status_symbol: st.symbol || null,
    open_source: row.open_source === 1,
    comment_policy: row.comment_policy || "followers",
    github_url: row.github_url || "", drive_url: row.drive_url || "",
    forked_from_id: row.forked_from_id || null,
    rollback_snapshot_id: row.rollback_snapshot_id || null,
    follower_count: Number(fc?.n || 0),
    is_mine: !!me && row.owner_id === me.id,
    is_following: me ? await isFollower(db, row.id, me.id) : false,
    created_at: iso(row.created_at), updated_at: iso(row.updated_at),
  };
}
async function shapeFile(row) {
  return {
    id: row.id, repo_id: row.repo_id, name: row.name, size_bytes: Number(row.size_bytes || 0),
    mime: row.mime || "", source: row.source || "upload", // upload | link | fork
    external_url: row.external_url || null, language: languageFor(row.name),
    created_at: iso(row.created_at),
  };
}
async function getRepo(db, id) {
  if (!id) return null;
  return await db.prepare("SELECT * FROM project_repos WHERE id = ? LIMIT 1").bind(id).first();
}
async function notifyFollowers(db, repo, actor, kind, text) {
  try {
    const { results } = await db.prepare("SELECT profile_id FROM repo_follows WHERE repo_id = ?").bind(repo.id).all();
    for (const f of results || []) {
      await createNotification(db, {
        profile_id: f.profile_id, actor_profile_id: actor.id, kind,
        ref_type: "project_repo", ref_id: repo.id, text,
        link: "#/project/" + repo.id,
      });
    }
  } catch { /* follows table missing — migration not run; never break the action */ }
}

// --- GET -------------------------------------------------------------------
// ?action=list[&device_id=]            repos the viewer may see (+ mine)
// ?action=repo&repo_id=N[&device_id=]  one repo: files, breakdown, comments,
//                                      updates, snapshots, permissions
// ?action=download&repo_id=N&file_id=N[&device_id=]   file bytes (view-gated)
export async function handleProjectsGet({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const q = new URL(request.url).searchParams;
  const action = q.get("action") || "list";
  const deviceId = q.get("device_id") || "";
  const me = deviceId ? await profileByDevice(db, deviceId) : null;
  try {
    if (action === "list") {
      // Project Repo is members-only (Chris, Dec 19 2026): guests don't
      // browse the section. A guest can still open a "public" repo
      // through its direct link (repo/download actions below).
      if (!me) return json({ ok: true, repos: [], members_only: true, statuses: REPO_STATUSES, open_source_blurb: OPEN_SOURCE_BLURB });
      const { results } = await db.prepare("SELECT * FROM project_repos ORDER BY updated_at DESC LIMIT 200").all();
      const out = [];
      for (const row of results || []) {
        if (await canViewRepo(db, env, row, me)) out.push(await shapeRepo(db, env, row, me));
      }
      return json({ ok: true, repos: out, statuses: REPO_STATUSES, open_source_blurb: OPEN_SOURCE_BLURB });
    }
    if (action === "repo") {
      const repo = await getRepo(db, Number(q.get("repo_id") || 0));
      if (!repo || !(await canViewRepo(db, env, repo, me))) {
        return json({ ok: false, error: "That project is private, or it doesn't exist.", repo: null }, 404);
      }
      const { results: fileRows } = await db.prepare("SELECT * FROM repo_files WHERE repo_id = ? ORDER BY name ASC").bind(repo.id).all();
      const files = [];
      for (const f of fileRows || []) files.push(await shapeFile(f));
      const { results: commentRows } = await db.prepare(
        "SELECT c.*, p.username FROM repo_comments c JOIN profiles p ON p.id = c.profile_id WHERE c.repo_id = ? ORDER BY c.created_at ASC LIMIT 300",
      ).bind(repo.id).all();
      const { results: updateRows } = await db.prepare("SELECT * FROM repo_updates WHERE repo_id = ? ORDER BY created_at DESC LIMIT 100").bind(repo.id).all();
      const { results: snapRows } = await db.prepare("SELECT id, repo_id, label, created_at FROM repo_snapshots WHERE repo_id = ? ORDER BY created_at DESC").bind(repo.id).all();
      const shaped = await shapeRepo(db, env, repo, me);
      return json({
        ok: true, repo: shaped, files,
        languages: languageBreakdown(fileRows || []),
        can_comment: await canCommentRepo(db, repo, me),
        comments: (commentRows || []).map((c) => ({ id: c.id, profile_id: c.profile_id, username: c.username, body: c.body, created_at: iso(c.created_at) })),
        updates: (updateRows || []).map((u) => ({ id: u.id, title: u.title, body: u.body, kind: u.kind, created_at: iso(u.created_at) })),
        snapshots: (snapRows || []).map((s) => ({ id: s.id, label: s.label, is_rollback_point: repo.rollback_snapshot_id === s.id, created_at: iso(s.created_at) })),
        statuses: REPO_STATUSES, open_source_blurb: OPEN_SOURCE_BLURB,
      });
    }
    if (action === "download") {
      const repo = await getRepo(db, Number(q.get("repo_id") || 0));
      if (!repo || !(await canViewRepo(db, env, repo, me))) return new Response("That project is private, or it doesn't exist.", { status: 404 });
      const row = await db.prepare("SELECT * FROM repo_files WHERE id = ? AND repo_id = ? LIMIT 1").bind(Number(q.get("file_id") || 0), repo.id).first();
      if (!row) return new Response("That file is gone.", { status: 404 });
      if (row.source === "link" || !row.r2_key) return new Response("That file is a link, not an upload — open its link from the project page.", { status: 400 });
      const bucket = bucketFor(env);
      if (!bucket) return new Response("File storage is being set up", { status: 503 });
      const obj = await bucket.get(row.r2_key);
      if (!obj) return new Response("That file is gone.", { status: 404 });
      const headers = new Headers();
      if (obj.writeHttpMetadata) obj.writeHttpMetadata(headers);
      if (row.mime) headers.set("content-type", row.mime);
      headers.set("content-disposition", `attachment; filename="${String(row.name).replace(/"/g, "")}"`);
      headers.set("cache-control", "private, max-age=3600");
      return new Response(obj.body, { headers });
    }
    return json({ ok: false, error: "Unknown action." }, 400);
  } catch (e) {
    if (isMissingTable(e)) return notSetup();
    throw e;
  }
}

// --- POST (action-dispatched, like storage.js) -----------------------------
export async function handleProjectsPost({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const a = await readJson(request);
  const action = String(a.action || "");
  const me = a.device_id ? await profileByDevice(db, String(a.device_id)) : null;
  if (!me) return json({ ok: false, error: "Create your account first — projects belong to members." });
  try {
    // -- create ------------------------------------------------------------
    if (action === "create") {
      const name = String(a.name || "").trim().slice(0, MAX_NAME);
      if (!name) return json({ ok: false, error: "Give your project a name." });
      const visibility = REPO_VISIBILITIES.includes(a.visibility) ? a.visibility : "public";
      const status = REPO_STATUS_KEYS.includes(a.status) ? a.status : "not_started";
      const now = nowMs();
      const r = await db.prepare(
        "INSERT INTO project_repos (owner_id, name, description, notes, readme, visibility, status, open_source, comment_policy, github_url, drive_url, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'followers', ?, ?, ?, ?)",
      ).bind(me.id, name, String(a.description || "").slice(0, MAX_DESC), String(a.notes || "").slice(0, MAX_NOTES),
        String(a.readme || "").slice(0, MAX_DESC), visibility, status, a.open_source ? 1 : 0,
        String(a.github_url || "").slice(0, 300), String(a.drive_url || "").slice(0, 300), now, now).run();
      const repo = await getRepo(db, r.meta.last_row_id);
      return json({ ok: true, repo: await shapeRepo(db, env, repo, me) });
    }

    const repo = await getRepo(db, Number(a.repo_id || 0));
    if (!repo) return json({ ok: false, error: "That project doesn't exist." }, 404);
    const mine = repo.owner_id === me.id || isOperator(env, me);

    // -- settings (owner gear menu): visibility, status, comment policy,
    //    description, notes, readme, open-source, integration links -------
    if (action === "update") {
      if (!mine) return json({ ok: false, error: "Only the project owner can change its settings." }, 403);
      const sets = [], vals = [];
      if (typeof a.name === "string" && a.name.trim()) { sets.push("name = ?"); vals.push(a.name.trim().slice(0, MAX_NAME)); }
      if (typeof a.description === "string") { sets.push("description = ?"); vals.push(a.description.slice(0, MAX_DESC)); }
      if (typeof a.notes === "string") { sets.push("notes = ?"); vals.push(a.notes.slice(0, MAX_NOTES)); }
      if (typeof a.readme === "string") { sets.push("readme = ?"); vals.push(a.readme.slice(0, MAX_DESC)); }
      if (REPO_VISIBILITIES.includes(a.visibility)) { sets.push("visibility = ?"); vals.push(a.visibility); }
      if (REPO_STATUS_KEYS.includes(a.status)) { sets.push("status = ?"); vals.push(a.status); }
      if (COMMENT_POLICIES.includes(a.comment_policy)) { sets.push("comment_policy = ?"); vals.push(a.comment_policy); }
      if (typeof a.open_source === "boolean") { sets.push("open_source = ?"); vals.push(a.open_source ? 1 : 0); }
      if (typeof a.github_url === "string") { sets.push("github_url = ?"); vals.push(a.github_url.slice(0, 300)); }
      if (typeof a.drive_url === "string") { sets.push("drive_url = ?"); vals.push(a.drive_url.slice(0, 300)); }
      if (!sets.length) return json({ ok: false, error: "Nothing to change." });
      sets.push("updated_at = ?"); vals.push(nowMs(), repo.id);
      await db.prepare(`UPDATE project_repos SET ${sets.join(", ")} WHERE id = ?`).bind(...vals).run();
      return json({ ok: true, repo: await shapeRepo(db, env, await getRepo(db, repo.id), me) });
    }

    // -- upload a file (base64 JSON, same upload idiom as storage.js) -----
    if (action === "upload") {
      if (!mine) return json({ ok: false, error: "Only the project owner can add files." }, 403);
      const file = a.file || {};
      const name = String(file.fileName || "file").replace(/[\\/:*?"<>|]/g, "_").slice(0, 160);
      const b64 = String(file.dataBase64 || "");
      if (!b64) return json({ ok: false, error: "Pick a file to upload." });
      let bytes;
      try { bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); } catch { return json({ ok: false, error: "That file couldn't be read — try again." }); }
      if (bytes.length > MAX_FILE_BYTES) return json({ ok: false, error: "That file is over the 25 MB per-file limit." });
      const used = await repoBytesUsed(db, me.id);
      const quota = repoQuotaBytes(me);
      if (used + bytes.length > quota) return json({ ok: false, error: "That would go over your storage space. Delete something first, then try again." });
      const bucket = bucketFor(env);
      if (!bucket) return r2NotSetup();
      const key = `projects/${repo.id}/${Date.now()}-${name}`;
      await bucket.put(key, bytes, { httpMetadata: { contentType: String(file.mimeType || "application/octet-stream") } });
      const r = await db.prepare(
        "INSERT INTO repo_files (repo_id, owner_id, name, r2_key, size_bytes, mime, source, external_url, created_at) VALUES (?, ?, ?, ?, ?, ?, 'upload', NULL, ?)",
      ).bind(repo.id, me.id, name, key, bytes.length, String(file.mimeType || ""), nowMs()).run();
      await db.prepare("UPDATE project_repos SET updated_at = ? WHERE id = ?").bind(nowMs(), repo.id).run();
      const row = await db.prepare("SELECT * FROM repo_files WHERE id = ?").bind(r.meta.last_row_id).first();
      return json({ ok: true, file: await shapeFile(row), used_bytes: used + bytes.length, quota_bytes: quota });
    }

    // -- import by link (GitHub / Drive / any https URL) -------------------
    if (action === "import-link") {
      if (!mine) return json({ ok: false, error: "Only the project owner can add files." }, 403);
      const url = String(a.url || "").trim();
      if (!/^https:\/\/[^\s]+$/i.test(url)) return json({ ok: false, error: "Paste a full https:// link (a GitHub repo link, a Google Drive share link, or any file link)." });
      const name = String(a.name || "").trim().slice(0, 160) || (url.includes("github.com") ? "GitHub repo (link)" : url.includes("drive.google") ? "Google Drive (link)" : "Linked file");
      const r = await db.prepare(
        "INSERT INTO repo_files (repo_id, owner_id, name, r2_key, size_bytes, mime, source, external_url, created_at) VALUES (?, ?, ?, NULL, 0, '', 'link', ?, ?)",
      ).bind(repo.id, me.id, name, url.slice(0, 500), nowMs()).run();
      const row = await db.prepare("SELECT * FROM repo_files WHERE id = ?").bind(r.meta.last_row_id).first();
      return json({ ok: true, file: await shapeFile(row) });
    }

    // -- delete a file -------------------------------------------------------
    if (action === "delete-file") {
      if (!mine) return json({ ok: false, error: "Only the project owner can remove files." }, 403);
      const row = await db.prepare("SELECT * FROM repo_files WHERE id = ? AND repo_id = ? LIMIT 1").bind(Number(a.file_id || 0), repo.id).first();
      if (!row) return json({ ok: false, error: "That file is already gone." });
      await db.prepare("DELETE FROM repo_files WHERE id = ?").bind(row.id).run();
      const bucket = bucketFor(env);
      if (bucket && row.r2_key) { try { await bucket.delete(row.r2_key); } catch { /* row is gone; a stray blob is a cleanup note, not a failure */ } }
      return json({ ok: true });
    }

    // -- follow / unfollow ---------------------------------------------------
    if (action === "follow" || action === "unfollow") {
      if (!(await canViewRepo(db, env, repo, me))) return json({ ok: false, error: "You can't see that project, so you can't follow it." }, 403);
      if (action === "follow") {
        await db.prepare("INSERT OR IGNORE INTO repo_follows (repo_id, profile_id, created_at) VALUES (?, ?, ?)").bind(repo.id, me.id, nowMs()).run();
      } else {
        await db.prepare("DELETE FROM repo_follows WHERE repo_id = ? AND profile_id = ?").bind(repo.id, me.id).run();
      }
      const fc = await db.prepare("SELECT COUNT(*) AS n FROM repo_follows WHERE repo_id = ?").bind(repo.id).first();
      return json({ ok: true, following: action === "follow", follower_count: Number(fc?.n || 0) });
    }

    // -- comment (gated: visibility + owner policy) --------------------------
    if (action === "comment") {
      if (!(await canViewRepo(db, env, repo, me))) return json({ ok: false, error: "You can't see that project." }, 403);
      if (!(await canCommentRepo(db, repo, me))) {
        const why = repo.comment_policy === "off" ? "Comments are turned off for this project."
          : repo.comment_policy === "friends" ? "Only the owner's friends can comment on this project."
          : "Only followers can comment — tap +Follow Project first (the owner's friends can comment too).";
        return json({ ok: false, error: why }, 403);
      }
      const body = String(a.body || "").trim().slice(0, MAX_COMMENT);
      if (!body) return json({ ok: false, error: "Write a comment first." });
      const r = await db.prepare("INSERT INTO repo_comments (repo_id, profile_id, body, created_at) VALUES (?, ?, ?, ?)").bind(repo.id, me.id, body, nowMs()).run();
      if (repo.owner_id !== me.id) {
        await createNotification(db, { profile_id: repo.owner_id, actor_profile_id: me.id, kind: "comment", ref_type: "project_repo", ref_id: repo.id, text: `@${me.username} commented on your project “${repo.name}”`, link: "#/project/" + repo.id });
      }
      return json({ ok: true, comment: { id: r.meta.last_row_id, profile_id: me.id, username: me.username, body, created_at: iso(nowMs()) } });
    }

    // -- progress update / milestone (owner only; followers get notified) ---
    if (action === "post-update") {
      if (!mine) return json({ ok: false, error: "Only the project owner posts its progress updates." }, 403);
      const title = String(a.title || "").trim().slice(0, 120);
      const body = String(a.body || "").trim().slice(0, MAX_UPDATE);
      if (!title && !body) return json({ ok: false, error: "Write the big step first." });
      const kind = a.kind === "triumph" ? "triumph" : "step";
      const r = await db.prepare("INSERT INTO repo_updates (repo_id, profile_id, title, body, kind, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(repo.id, me.id, title, body, kind, nowMs()).run();
      await notifyFollowers(db, repo, me, kind === "triumph" ? "triumph" : "update",
        `@${me.username} posted ${kind === "triumph" ? "a triumph" : "a big step"} on “${repo.name}”: ${title || body.slice(0, 80)}`);
      return json({ ok: true, update: { id: r.meta.last_row_id, title, body, kind, created_at: iso(nowMs()) } });
    }

    // -- snapshot (save state) ----------------------------------------------
    if (action === "snapshot") {
      if (!mine) return json({ ok: false, error: "Only the project owner can save a state." }, 403);
      const { results: fileRows } = await db.prepare("SELECT * FROM repo_files WHERE repo_id = ? ORDER BY id ASC").bind(repo.id).all();
      const payload = JSON.stringify({
        repo: { name: repo.name, description: repo.description, notes: repo.notes, readme: repo.readme, visibility: repo.visibility, status: repo.status, open_source: repo.open_source, comment_policy: repo.comment_policy, github_url: repo.github_url, drive_url: repo.drive_url },
        files: (fileRows || []).map((f) => ({ name: f.name, r2_key: f.r2_key, size_bytes: f.size_bytes, mime: f.mime, source: f.source, external_url: f.external_url })),
      });
      const r = await db.prepare("INSERT INTO repo_snapshots (repo_id, owner_id, label, payload, created_at) VALUES (?, ?, ?, ?, ?)")
        .bind(repo.id, me.id, String(a.label || "Save state").slice(0, 120), payload, nowMs()).run();
      if (a.make_rollback_point) {
        await db.prepare("UPDATE project_repos SET rollback_snapshot_id = ? WHERE id = ?").bind(r.meta.last_row_id, repo.id).run();
      }
      return json({ ok: true, snapshot: { id: r.meta.last_row_id, label: String(a.label || "Save state").slice(0, 120), is_rollback_point: !!a.make_rollback_point, created_at: iso(nowMs()) } });
    }

    // -- designate the main rollback point -----------------------------------
    if (action === "set-rollback") {
      if (!mine) return json({ ok: false, error: "Only the project owner picks the rollback point." }, 403);
      const snap = await db.prepare("SELECT id FROM repo_snapshots WHERE id = ? AND repo_id = ? LIMIT 1").bind(Number(a.snapshot_id || 0), repo.id).first();
      if (!snap) return json({ ok: false, error: "That save state isn't part of this project." });
      await db.prepare("UPDATE project_repos SET rollback_snapshot_id = ? WHERE id = ?").bind(snap.id, repo.id).run();
      return json({ ok: true, rollback_snapshot_id: snap.id });
    }

    // -- rollback to the designated save state --------------------------------
    // Restores repo metadata + the file LIST. File bytes are never deleted
    // by uploads, so a file that existed at snapshot time still has its R2
    // object and comes straight back; files added after the snapshot are
    // removed from the list (their blobs are deleted too — a rollback is
    // meant to undo). Snapshot payloads are plain JSON in D1.
    if (action === "rollback") {
      if (!mine) return json({ ok: false, error: "Only the project owner can roll a project back." }, 403);
      const snapId = Number(a.snapshot_id || repo.rollback_snapshot_id || 0);
      const snap = snapId ? await db.prepare("SELECT * FROM repo_snapshots WHERE id = ? AND repo_id = ? LIMIT 1").bind(snapId, repo.id).first() : null;
      if (!snap) return json({ ok: false, error: "No rollback point yet — save a state and mark it as the rollback point first." });
      let payload;
      try { payload = JSON.parse(snap.payload); } catch { return json({ ok: false, error: "That save state is damaged and can't be restored." }); }
      const keepKeys = new Set((payload.files || []).map((f) => f.r2_key).filter(Boolean));
      const { results: current } = await db.prepare("SELECT * FROM repo_files WHERE repo_id = ?").bind(repo.id).all();
      const bucket = bucketFor(env);
      for (const f of current || []) {
        if (f.r2_key && !keepKeys.has(f.r2_key)) {
          await db.prepare("DELETE FROM repo_files WHERE id = ?").bind(f.id).run();
          if (bucket) { try { await bucket.delete(f.r2_key); } catch { /* best effort */ } }
        }
      }
      const haveKeys = new Set((current || []).map((f) => f.r2_key).filter(Boolean));
      for (const f of payload.files || []) {
        if (f.r2_key && haveKeys.has(f.r2_key)) continue;
        await db.prepare("INSERT INTO repo_files (repo_id, owner_id, name, r2_key, size_bytes, mime, source, external_url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
          .bind(repo.id, repo.owner_id, f.name, f.r2_key || null, Number(f.size_bytes || 0), f.mime || "", f.source || "upload", f.external_url || null, nowMs()).run();
      }
      const m = payload.repo || {};
      await db.prepare("UPDATE project_repos SET name = ?, description = ?, notes = ?, readme = ?, visibility = ?, status = ?, open_source = ?, comment_policy = ?, github_url = ?, drive_url = ?, updated_at = ? WHERE id = ?")
        .bind(m.name || repo.name, m.description || "", m.notes || "", m.readme || "", m.visibility || repo.visibility,
          m.status || repo.status, m.open_source ? 1 : 0, m.comment_policy || "followers", m.github_url || "", m.drive_url || "", nowMs(), repo.id).run();
      return json({ ok: true, repo: await shapeRepo(db, env, await getRepo(db, repo.id), me), restored_snapshot_id: snap.id });
    }

    // -- fork (copy a public / open-source repo into my storage) -------------
    if (action === "fork") {
      if (repo.owner_id === me.id) return json({ ok: false, error: "That's already your project." });
      if (!(repo.visibility === "public" || repo.open_source === 1)) {
        return json({ ok: false, error: "Only public or open-source projects can be forked." }, 403);
      }
      if (!(await canViewRepo(db, env, repo, me))) return json({ ok: false, error: "You can't see that project, so you can't fork it." }, 403);
      const { results: fileRows } = await db.prepare("SELECT * FROM repo_files WHERE repo_id = ? ORDER BY id ASC").bind(repo.id).all();
      const totalBytes = (fileRows || []).reduce((s, f) => s + (f.source === "link" ? 0 : Number(f.size_bytes || 0)), 0);
      const used = await repoBytesUsed(db, me.id);
      if (used + totalBytes > repoQuotaBytes(me)) return json({ ok: false, error: "Forking this would go over your storage space." });
      const now = nowMs();
      const r = await db.prepare(
        "INSERT INTO project_repos (owner_id, name, description, notes, readme, visibility, status, open_source, comment_policy, github_url, drive_url, forked_from_id, created_at, updated_at) VALUES (?, ?, ?, '', ?, 'private', 'not_started', ?, 'followers', ?, ?, ?, ?, ?)",
      ).bind(me.id, (repo.name + " (fork)").slice(0, MAX_NAME), repo.description || "", repo.readme || "",
        repo.open_source, repo.github_url || "", repo.drive_url || "", repo.id, now, now).run();
      const newId = r.meta.last_row_id;
      const bucket = bucketFor(env);
      for (const f of fileRows || []) {
        let key = null;
        if (f.r2_key && bucket) {
          // Copy the bytes to a NEW key under the fork — never share the
          // original's key, or a rollback/delete on one side would break
          // the other.
          const obj = await bucket.get(f.r2_key);
          if (obj) {
            key = `projects/${newId}/${Date.now()}-${f.name}`;
            await bucket.put(key, await obj.arrayBuffer(), { httpMetadata: { contentType: f.mime || "application/octet-stream" } });
          }
        }
        await db.prepare("INSERT INTO repo_files (repo_id, owner_id, name, r2_key, size_bytes, mime, source, external_url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
          .bind(newId, me.id, f.name, key, key ? Number(f.size_bytes || 0) : 0, f.mime || "", f.source === "link" ? "link" : "fork", f.external_url || null, now).run();
      }
      await createNotification(db, { profile_id: repo.owner_id, actor_profile_id: me.id, kind: "fork", ref_type: "project_repo", ref_id: repo.id, text: `@${me.username} forked your project “${repo.name}”`, link: "#/project/" + repo.id });
      return json({ ok: true, repo: await shapeRepo(db, env, await getRepo(db, newId), me) });
    }

    // -- delete the whole repo -------------------------------------------------
    if (action === "delete") {
      if (!mine) return json({ ok: false, error: "Only the project owner can delete it." }, 403);
      const { results: fileRows } = await db.prepare("SELECT r2_key FROM repo_files WHERE repo_id = ?").bind(repo.id).all();
      const bucket = bucketFor(env);
      for (const f of fileRows || []) if (bucket && f.r2_key) { try { await bucket.delete(f.r2_key); } catch { /* best effort */ } }
      for (const t of ["repo_files", "repo_follows", "repo_comments", "repo_snapshots", "repo_updates"]) {
        await db.prepare(`DELETE FROM ${t} WHERE repo_id = ?`).bind(repo.id).run();
      }
      await db.prepare("DELETE FROM project_repos WHERE id = ?").bind(repo.id).run();
      return json({ ok: true });
    }

    return json({ ok: false, error: "Unknown action." }, 400);
  } catch (e) {
    if (isMissingTable(e)) return notSetup();
    throw e;
  }
}
