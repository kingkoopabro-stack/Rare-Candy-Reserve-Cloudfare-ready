// Project Repo — route file (thin).
// All logic lives in _projects.js so the local bot suite can import and
// test the real handlers; this file only dispatches, in the same style
// as the other action-dispatched endpoints (storage.js, alerts.js).
//
// ROUTES:
//   GET  /api/projects?action=list[&device_id=]
//   GET  /api/projects?action=repo&repo_id=N[&device_id=]
//   GET  /api/projects?action=download&repo_id=N&file_id=N[&device_id=]
//   POST /api/projects { device_id, action: "create" | "update" |
//     "upload" | "import-link" | "delete-file" | "follow" | "unfollow" |
//     "comment" | "post-update" | "snapshot" | "set-rollback" |
//     "rollback" | "fork" | "delete", ... }
import { handleProjectsGet, handleProjectsPost } from "./_projects.js";

export async function onRequestGet(ctx) { return handleProjectsGet(ctx); }
export async function onRequestPost(ctx) { return handleProjectsPost(ctx); }
