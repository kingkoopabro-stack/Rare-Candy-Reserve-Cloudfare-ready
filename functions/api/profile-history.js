// POST /api/profile-history — member profile-look rollback (Dec 26, 2026).
// A member can only ever see or restore their OWN saved looks:
//   action "list"    → { ok, available, auto: [...], pinned: [...] }
//   action "pin"     → snapshot the current saved look under a label
//   action "undo"    → restore the newest automatic snapshot
//   action "restore" → restore one snapshot by id (own profile only)
//   action "delete"  → delete one pinned snapshot (own profile only)
// Snapshots hold ONLY profile_theme / layout_css / layout_preset /
// profile_buttons. Restoring first snapshots the current look as an
// automatic entry, so a restore is itself undoable. When the
// dec26-profile-look-history migration has not run yet, every action
// answers { ok: true, available: false } instead of erroring.
import { json, noDb, getDb, readJson, profileByDevice, recordAuditLog, snapshotProfileLook } from "./_lib.js";

const LOOK_COLS = "profile_theme, layout_css, layout_preset, profile_buttons";

function shapeEntry(r) {
  return {
    id: r.id, kind: r.kind, label: r.label || "",
    profile_theme: r.profile_theme || "", layout_css: r.layout_css || "",
    layout_preset: r.layout_preset || "", profile_buttons: r.profile_buttons || "",
    created_at: r.created_at || 0,
  };
}

export async function onRequestPost({ request, env }) {
  const db = getDb(env);
  if (!db) return noDb();
  const a = await readJson(request);
  const me = await profileByDevice(db, a.device_id);
  if (!me) return json({ error: "Sign in first." }, 401);
  const action = String(a.action || "list");

  try {
    if (action === "list") {
      const rows = await db.prepare(
        "SELECT * FROM profile_look_history WHERE profile_id = ? ORDER BY created_at DESC, id DESC LIMIT 30",
      ).bind(me.id).all();
      const all = (rows.results || []).map(shapeEntry);
      return json({ ok: true, available: true, auto: all.filter((r) => r.kind === "auto").slice(0, 10), pinned: all.filter((r) => r.kind === "pinned") });
    }

    if (action === "pin") {
      const label = String(a.label || "").replace(/[<>\n\r]/g, "").trim().slice(0, 40) || "My rollback look";
      const ok = await snapshotProfileLook(db, me, "pinned", label);
      if (!ok) return json({ ok: true, available: false });
      await recordAuditLog(db, { actorId: me.id, action: "profile_look_pin", targetId: me.id, detail: label });
      return json({ ok: true, available: true, pinned: true });
    }

    if (action === "undo" || action === "restore") {
      let target = null;
      if (action === "undo") {
        target = await db.prepare(
          "SELECT * FROM profile_look_history WHERE profile_id = ? AND kind = 'auto' ORDER BY created_at DESC, id DESC LIMIT 1",
        ).bind(me.id).first();
        if (!target) return json({ ok: true, available: true, restored: false, error: "Nothing to undo yet — rollback points appear after your next save." });
      } else {
        const hid = Number(a.history_id);
        if (!Number.isInteger(hid) || hid <= 0) return json({ error: "Bad rollback point." }, 400);
        target = await db.prepare(
          "SELECT * FROM profile_look_history WHERE id = ? AND profile_id = ? LIMIT 1",
        ).bind(hid, me.id).first();
        if (!target) return json({ error: "That rollback point is not yours (or no longer exists)." }, 404);
      }
      // Snapshot the CURRENT look first, so this restore can be undone.
      await snapshotProfileLook(db, me, "auto", "");
      await db.prepare(
        `UPDATE profiles SET ${LOOK_COLS.split(", ").map((c) => c + " = ?").join(", ")}, updated_at = ? WHERE id = ?`,
      ).bind(target.profile_theme || "", target.layout_css || "", target.layout_preset || "", target.profile_buttons || "", Date.now(), me.id).run();
      // An "undo" consumes the snapshot it restored; a pinned restore
      // keeps the pin so it can be used again.
      if (action === "undo") {
        await db.prepare("DELETE FROM profile_look_history WHERE id = ? AND profile_id = ?").bind(target.id, me.id).run();
      }
      await recordAuditLog(db, { actorId: me.id, action: "profile_look_restore", targetId: me.id, detail: (action === "undo" ? "undo" : "restore #" + target.id) });
      const row = await db.prepare("SELECT * FROM profiles WHERE id = ? LIMIT 1").bind(me.id).first();
      return json({ ok: true, available: true, restored: true, profile_theme: row ? (row.profile_theme || "") : target.profile_theme, layout_css: row ? (row.layout_css || "") : target.layout_css, layout_preset: row ? (row.layout_preset || "") : target.layout_preset, profile_buttons: row ? (row.profile_buttons || "") : target.profile_buttons });
    }

    if (action === "delete") {
      const hid = Number(a.history_id);
      if (!Number.isInteger(hid) || hid <= 0) return json({ error: "Bad rollback point." }, 400);
      await db.prepare("DELETE FROM profile_look_history WHERE id = ? AND profile_id = ? AND kind = 'pinned'").bind(hid, me.id).run();
      return json({ ok: true, available: true, deleted: true });
    }

    return json({ error: "Unknown action." }, 400);
  } catch (e) {
    // Migration not run yet (no such table) → rollback is simply
    // unavailable; never surface a 500 for it.
    if (/no such table/i.test(String((e && e.message) || e))) return json({ ok: true, available: false });
    throw e;
  }
}
