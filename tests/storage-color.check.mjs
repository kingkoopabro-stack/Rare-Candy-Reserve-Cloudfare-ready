// Repo colour-label checks (Dec 27, 2026). Pins the ADDITIVE
// "set-color" action added to functions/api/storage.js for repo.html:
//   - owner can label one file, and a whole folder group
//   - a bogus colour is rejected; someone else's file can't be labelled
//   - WITHOUT the color_label column (dec27 migration not run yet) the
//     action degrades gracefully: ok:false + persisted:false, no throw
//   - the download-all-manifest (the Repo file list) carries color_label
// Run: node tests/storage-color.check.mjs
import { onRequestGet, onRequestPost, REPO_COLOR_LABELS } from "../functions/api/storage.js";

let fails = 0;
function check(name, ok, detail) {
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? " — " + detail : ""));
  if (!ok) fails++;
}

// --- Minimal fake D1 over in-memory rows --------------------------------
function makeDb({ hasColorColumn = true } = {}) {
  const profiles = [{ id: 7, device_id: "dev-me", is_operator: 0 }];
  const files = [
    { id: 1, owner_id: 7, scope: "seller", kind: "file", r2_key: "users/7/a.png", display_name: "a.png", folder: "cards", mime_type: "image/png", size_bytes: 100, status: "approved", uploaded_by: 7, created_at: 1000, last_used_at: 1000, deleted_at: null, color_label: "" },
    { id: 2, owner_id: 7, scope: "seller", kind: "file", r2_key: "users/7/b.png", display_name: "b.png", folder: "cards", mime_type: "image/png", size_bytes: 200, status: "approved", uploaded_by: 7, created_at: 2000, last_used_at: 2000, deleted_at: null, color_label: "" },
    { id: 3, owner_id: 8, scope: "seller", kind: "file", r2_key: "users/8/c.png", display_name: "c.png", folder: "", mime_type: "image/png", size_bytes: 300, status: "approved", uploaded_by: 8, created_at: 3000, last_used_at: 3000, deleted_at: null, color_label: "" },
  ];
  const stmt = (sql, binds) => ({
    async first() {
      if (sql.includes("FROM profiles")) return profiles.find((p) => p.device_id === binds[0]) || null;
      return null; // storage_roles etc.
    },
    async all() {
      if (sql.includes("FROM storage_files") && sql.includes("owner_id = ?"))
        return { results: files.filter((f) => f.owner_id === binds[0] && f.deleted_at === null) };
      return { results: [] }; // my_stuff_kept join etc.
    },
    async run() {
      if (sql.includes("SET color_label")) {
        if (!hasColorColumn) throw new Error("no such column: color_label");
        const [color, ...rest] = binds;
        let targets = [];
        if (sql.includes("WHERE id = ?")) targets = files.filter((f) => f.id === rest[0] && f.owner_id === rest[1] && f.deleted_at === null);
        else if (sql.includes("folder = ?")) targets = files.filter((f) => f.owner_id === rest[0] && f.folder === rest[1] && f.deleted_at === null);
        targets.forEach((f) => { f.color_label = color; });
        return { meta: { changes: targets.length, last_row_id: 0 } };
      }
      return { meta: { changes: 1, last_row_id: 0 } }; // audit inserts etc.
    },
  });
  return { db: { prepare: (sql) => ({ bind: (...binds) => stmt(sql, binds) }) }, files };
}

const post = (db, body) => onRequestPost({ env: { DB: db }, request: { json: async () => body } }).then((r) => r.json());
const get = (db, qs) => onRequestGet({ env: { DB: db }, request: { url: "https://example.test/api/storage?" + qs } }).then((r) => r.json());

check("palette exported", Array.isArray(REPO_COLOR_LABELS) && REPO_COLOR_LABELS.includes("magenta") && REPO_COLOR_LABELS.length === 8, REPO_COLOR_LABELS.join(","));

{ // column present: per-file label
  const { db, files } = makeDb();
  const r = await post(db, { device_id: "dev-me", action: "set-color", file_id: 1, color_label: "cyan" });
  check("set-color file ok+persisted", r.ok === true && r.persisted === true && r.color_label === "cyan", JSON.stringify(r));
  check("row actually recoloured", files[0].color_label === "cyan", files[0].color_label);
  const clear = await post(db, { device_id: "dev-me", action: "set-color", file_id: 1, color_label: "" });
  check("set-color '' clears", clear.ok === true && files[0].color_label === "", JSON.stringify(clear));
}
{ // column present: folder group label
  const { db, files } = makeDb();
  const r = await post(db, { device_id: "dev-me", action: "set-color", folder: "cards", color_label: "amber" });
  check("set-color folder changed=2", r.ok === true && r.changed === 2, JSON.stringify(r));
  check("both folder files recoloured", files[0].color_label === "amber" && files[1].color_label === "amber");
}
{ // rejections
  const { db, files } = makeDb();
  const bad = await post(db, { device_id: "dev-me", action: "set-color", file_id: 1, color_label: "sparkly" });
  check("bogus colour rejected", bad.ok === false && files[0].color_label === "", bad.error);
  const other = await post(db, { device_id: "dev-me", action: "set-color", file_id: 3, color_label: "red" });
  check("someone else's file not labelled", other.ok === false && files[2].color_label === "", other.error);
  const none = await post(db, { device_id: "dev-me", action: "set-color", color_label: "red" });
  check("no file/folder rejected", none.ok === false, none.error);
}
{ // column MISSING: graceful degrade, never a throw / 500
  const { db } = makeDb({ hasColorColumn: false });
  const r = await post(db, { device_id: "dev-me", action: "set-color", file_id: 1, color_label: "cyan" });
  check("missing column -> persisted:false", r.ok === false && r.persisted === false && r.color_label === "cyan", JSON.stringify(r));
  check("missing column -> honest device-only message", /device only/i.test(r.error || ""), r.error);
}
{ // manifest (the Repo list) carries color_label through shapeFile
  const { db } = makeDb();
  await post(db, { device_id: "dev-me", action: "set-color", file_id: 2, color_label: "violet" });
  const man = await get(db, "action=download-all-manifest&scope=all&device_id=dev-me");
  const entry = (man.entries || []).find((e) => e.id === 2);
  check("manifest entry carries color_label", !!entry && entry.color_label === "violet", entry && entry.color_label);
  check("manifest lists only my files", (man.entries || []).every((e) => e.owner_id === 7), "count=" + (man.entries || []).length);
}

console.log(fails ? fails + " CHECK(S) FAILED" : "ALL STORAGE-COLOR CHECKS PASSED");
process.exit(fails ? 1 : 0);
