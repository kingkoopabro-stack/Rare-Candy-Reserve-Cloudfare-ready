import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";

mkdirSync("screenshots", { recursive: true });

// Repo page (Dec 27, 2026): repo.html renders ONLY from /api/storage
// (usage + download-all-manifest) behind a /api/profile sign-in check.
// The local serve.mjs stubs /api/* with "{}", so this spec intercepts
// the API routes with shaped sample data — the same shapes storage.js
// actually returns — and verifies the populated page, the duplicates
// section, client-side sorting, and the signed-out gate.

const GB = 1024 * 1024 * 1024;
const USAGE = {
  ok: true,
  seller: { used_bytes: 734003200, quota_bytes: 10 * GB, remaining_bytes: 10 * GB - 734003200, percent_used: 6.8, full: false, warning: null, packages_bytes: 0, files_bytes: 734003200, auto_delete: false },
  buyer: { used_bytes: 52428800, quota_bytes: 5 * GB, remaining_bytes: 5 * GB - 52428800, percent_used: 1, full: false, warning: null, kept_bytes: 52428800, files_bytes: 0, auto_delete_unused_days: 30 },
  total: { used_bytes: 786432000, quota_bytes: 10 * GB, remaining_bytes: 10 * GB - 786432000, percent_used: 7.3, full: false, warning: null },
  tables: { creator_packages: true, my_stuff_kept: true, storage_files: true },
  r2_configured: true,
  inventory_helper: null,
};
const ENTRY = (id, name, size, folder, mime, extra) => ({
  id, owner_id: 7, scope: "seller", kind: "file", display_name: name, folder: folder || "",
  mime_type: mime || "", size_bytes: size, color_label: "", status: "approved",
  uploaded_by: 7, created_at: "2026-12-20T15:00:00.000Z", last_used_at: "2026-12-20T15:00:00.000Z",
  download_url: "/api/storage?action=download&file_id=" + id + "&device_id=spec", ...(extra || {}),
});
const MANIFEST = {
  ok: true, scope: "all", count: 5, total_bytes: 786432,
  zip: { server_side: false, how: "spec" }, r2_configured: true, r2_objects_under_my_prefix: 4, unregistered_r2_objects: [],
  entries: [
    ENTRY(1, "charizard-photo.jpg", 400000, "cards", "image/jpeg"),
    ENTRY(2, "charizard-photo.jpg", 400000, "cards", "image/jpeg"), // duplicate pair with #1
    ENTRY(3, "price-list.pdf", 250000, "shop docs", "application/pdf", { color_label: "amber" }),
    ENTRY(4, "theme-song.mp3", 9000000, "", "audio/mpeg"),
    { id: null, kind: "kept_package", display_name: "Cool Pack.zip", size_bytes: 52428800, download_url: "/api/packages/9/download?device_id=spec" },
  ],
};

async function stubApis(page, { signedIn = true } = {}) {
  await page.route("**/*", async (route) => {
    const url = route.request().url();
    if (url.startsWith("http://127.0.0.1:8788/api/")) {
      let body = {};
      if (url.includes("/api/profile")) body = signedIn ? { ok: true, profile: { id: 7, username: "ash" } } : { ok: false, error: "Create your account first." };
      else if (url.includes("action=usage")) body = USAGE;
      else if (url.includes("action=download-all-manifest")) body = MANIFEST;
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
    }
    if (url.startsWith("http://127.0.0.1:8788")) return route.continue();
    const type = route.request().resourceType();
    const ct = type === "stylesheet" ? "text/css" : type === "script" ? "text/javascript" : type === "image" ? "image/png" : "text/plain";
    return route.fulfill({ status: 200, contentType: ct, body: "" });
  });
}

function watch(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("response", (r) => {
    if (r.url().startsWith("http://127.0.0.1:8788") && !r.url().includes("/api/") && r.status() >= 400)
      errors.push("HTTP " + r.status() + ": " + r.url());
  });
  return errors;
}

test("repo: populated page — meter, files, duplicates, sort, screenshot", async ({ page }, testInfo) => {
  const errors = watch(page);
  await stubApis(page);
  await page.goto("/repo.html");
  await expect(page).toHaveTitle(/My Repo/);
  await expect(page.getByText("free of 10 GB")).toBeVisible();
  await expect(page.getByText("theme-song.mp3")).toBeVisible();
  await expect(page.getByText("Cool Pack.zip")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Possible duplicates/ })).toBeVisible();
  await expect(page.getByText("× 2 copies")).toBeVisible();
  // The ONE soft storage-upgrade line, and nothing louder.
  await expect(page.getByText("Need more room? Storage upgrades are coming — ask Chris.")).toBeVisible();
  // Sort by size: first click = largest first, so the kept package
  // (52,428,800 B) leads the main list.
  await page.getByRole("button", { name: /Size/ }).click();
  const firstName = await page.locator(".repo-files .repo-file-name").first().textContent();
  expect(firstName).toContain("Cool Pack.zip");
  await page.screenshot({ path: "screenshots/repo-" + testInfo.project.name + ".png", fullPage: true });
  expect(errors, errors.join("\n")).toEqual([]);
});

test("repo: signed-out gate", async ({ page }, testInfo) => {
  await stubApis(page, { signedIn: false });
  await page.goto("/repo.html");
  await expect(page.getByText("Your Repo lives with your free account")).toBeVisible();
  await expect(page.getByText("Sign in / make a free profile")).toBeVisible();
  await page.screenshot({ path: "screenshots/repo-signedout-" + testInfo.project.name + ".png", fullPage: true });
});
