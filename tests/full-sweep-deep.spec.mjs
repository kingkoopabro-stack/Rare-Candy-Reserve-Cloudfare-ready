// FULL-COVERAGE SWEEP — DEEP FUNCTIONAL TESTS (Dec 30, 2026).
//
// Companion to full-sweep.spec.mjs. Where that suite checks that
// every button exists and does something, this one USES the features
// end-to-end and verifies the actual OUTPUT: a Studio pattern that
// survives save/load, a WAV export that is a real, non-silent WAV,
// every upload box accepting a real file, the card scan returning a
// verdict, the Repo's numbers agreeing with each other, the Layout
// Generator producing a theme that saves AND renders, and a checkout
// whose PayPal payload is asserted on the wire.
//
// Same safety design: local mirror + fixture world + write-capturing
// stubs (imported from full-sweep.spec.mjs). No production writes.
// Shared machinery lives in full-sweep.world.mjs (Playwright forbids
// test files importing each other).
import { test, expect } from "@playwright/test";
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { installWorld, makeWrites, watch, capturePayPal } from "./full-sweep.world.mjs";
import * as FX from "./full-sweep.fixtures.mjs";

const PNG_B64 = "iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAIAAADYYG7QAAAAQUlEQVR4nO3OQQ0AIAwAsRlCLnrBBcejSQV0ztpfmXwgJCQkVA+EhISE6oGQkJBQPRASEhKqB0JCQkL1QEhI6LELwMzJ4ijc7BIAAAAASUVORK5CYII=";
mkdirSync("sweep-out/deep", { recursive: true });
const IMG_PATH = "sweep-out/deep/test-image.png";
writeFileSync(IMG_PATH, Buffer.from(PNG_B64, "base64"));

async function gotoCommunity(page, hash = "") {
  await page.goto("/community.html" + hash);
  await page.waitForFunction(() => document.body && document.body.textContent.includes("@RareCandyReserve"), null, { timeout: 25000 });
  await page.waitForTimeout(1200);
}
async function openEditor(page) {
  await gotoCommunity(page);
  await page.locator("button", { hasText: "Edit profile" }).first().click();
  await page.waitForSelector("#dwc-profile-form", { timeout: 20000 });
}

// ------------------------------------------------------------------
// 1) STUDIO — build a pattern, play it, save it, reload it, export it
// ------------------------------------------------------------------
test.describe("deep: studio (VN-StudioV2)", () => {
  test("pattern survives save -> scramble -> load; WAV export is real and non-silent; share text carries the title", async ({ page }) => {
    const writes = makeWrites();
    const errors = watch(page);
    await installWorld(page, { writes });
    await page.goto("/vn-studio-v2.html");
    await page.waitForSelector("#playBtn", { timeout: 20000 });
    await page.locator("#songTitle").fill("Sweep Deep Song");

    // Build an exact pattern on the step-sequencer grid: steps 0,4,8,12
    // on. (The pattern grid is the .steps container that holds .step
    // cells; each track's first .steps is its hidden automation lane.)
    const gridIdx = await page.evaluate(() => {
      const grids = [...document.querySelectorAll("#tracks .steps")];
      return grids.findIndex((g) => g.querySelector(".step"));
    });
    expect(gridIdx, "a step grid must exist").toBeGreaterThanOrEqual(0);
    const cells = page.locator("#tracks .steps").nth(gridIdx).locator(".step");
    await expect(cells).toHaveCount(16);
    const want = [true, false, false, false, true, false, false, false, true, false, false, false, true, false, false, false];
    for (let i = 0; i < 16; i++) {
      const on = (await cells.nth(i).getAttribute("class")).includes(" on");
      if (on !== want[i]) await cells.nth(i).click();
    }
    const readRow = async () => {
      const out = [];
      for (let i = 0; i < 16; i++) out.push(((await cells.nth(i).getAttribute("class")) || "").includes(" on"));
      return out;
    };
    expect(await readRow()).toEqual(want);

    // Play: Pause label + a lit playing step prove the transport runs.
    await page.locator("#playBtn").click();
    await expect(page.locator("#playBtn")).toContainText("Pause", { timeout: 8000 });
    await page.waitForSelector(".step.playing", { timeout: 8000 });
    await page.locator("#stopBtn").click();

    // Save the project (download) and inspect the file itself.
    const dlPromise = page.waitForEvent("download", { timeout: 15000 });
    await page.locator("#saveProjBtn").click();
    const dl = await dlPromise;
    const projPath = "sweep-out/deep/sweep-deep-song.rcr";
    await dl.saveAs(projPath);
    expect(dl.suggestedFilename().toLowerCase()).toContain("sweep-deep-song");
    const proj = JSON.parse(readFileSync(projPath, "utf8"));
    expect(JSON.stringify(proj)).toContain("Sweep Deep Song");

    // Scramble the live state, then load the file back: state must
    // return to the saved pattern and title.
    await cells.nth(0).click(); // 0 off
    await cells.nth(1).click(); // 1 on
    await page.locator("#songTitle").fill("Scrambled");
    await page.locator("#loadProjInput").setInputFiles(projPath);
    await page.waitForTimeout(900);
    expect(await readRow()).toEqual(want);
    await expect(page.locator("#songTitle")).toHaveValue("Sweep Deep Song");

    // Export WAV: a real download, RIFF/WAVE, with actual signal.
    const wavPromise = page.waitForEvent("download", { timeout: 30000 });
    await page.locator("#exportBtn").click();
    const wav = await wavPromise;
    const wavPath = "sweep-out/deep/sweep-deep-song.wav";
    await wav.saveAs(wavPath);
    expect(wav.suggestedFilename().toLowerCase()).toContain("sweep-deep-song");
    expect(wav.suggestedFilename().toLowerCase().endsWith(".wav")).toBe(true);
    const buf = readFileSync(wavPath);
    expect(buf.length).toBeGreaterThan(10000);
    expect(buf.toString("ascii", 0, 4)).toBe("RIFF");
    expect(buf.toString("ascii", 8, 12)).toBe("WAVE");
    // Find the data chunk and measure peak amplitude (16-bit PCM and
    // float32 interpretations — either proving signal is enough).
    let dataOff = -1, dataLen = 0;
    for (let i = 12; i < buf.length - 8; i++) {
      if (buf.toString("ascii", i, i + 4) === "data") { dataOff = i + 8; dataLen = buf.readUInt32LE(i + 4); break; }
    }
    expect(dataOff, "WAV must contain a data chunk").toBeGreaterThan(0);
    let peak16 = 0;
    for (let i = dataOff; i + 1 < Math.min(buf.length, dataOff + dataLen); i += 2) {
      const v = Math.abs(buf.readInt16LE(i));
      if (v > peak16) peak16 = v;
    }
    let peakF = 0;
    for (let i = dataOff; i + 3 < Math.min(buf.length, dataOff + dataLen); i += 4) {
      const v = Math.abs(buf.readFloatLE(i));
      if (Number.isFinite(v) && v > peakF) peakF = v;
    }
    expect(peak16 > 500 || peakF > 0.02, `exported WAV must not be silent (peak16=${peak16}, peakF=${peakF})`).toBe(true);

    // Share panel: the text carries the title + the Studio name.
    await page.locator("#shareBtn").click();
    await expect(page.locator("#shareOverlay")).toBeVisible({ timeout: 10000 });
    await expect(page.locator("#shareText")).toHaveValue(/Sweep Deep Song/);
    await expect(page.locator("#shareText")).toHaveValue(/VN-StudioV2/);
    expect(errors, errors.join(" | ")).toEqual([]);
  });
});

// ------------------------------------------------------------------
// 2) UPLOADS — every upload box takes a real file
// ------------------------------------------------------------------
test.describe("deep: uploads", () => {
  test("avatar + banner: picking a photo stages it and the save carries it", async ({ page }) => {
    const writes = makeWrites();
    await installWorld(page, { writes });
    await openEditor(page);
    const avatar = page.locator('#dwc-profile-form input[name="avatar"]').first();
    await avatar.setInputFiles(IMG_PATH);
    await expect(page.locator("#dwc-avatar-note")).toContainText(/Good to go/, { timeout: 10000 });
    const banner = page.locator('#dwc-profile-form input[name="banner"]').first();
    if (await banner.count()) {
      await banner.setInputFiles(IMG_PATH);
      await page.waitForTimeout(600);
    }
    await page.locator("button", { hasText: /Save profile/ }).first().click();
    await page.waitForTimeout(900);
    const save = writes.find((w) => w.method === "POST" && /\/profile$/.test(w.path));
    expect(save, "Save must POST /api/profile").toBeTruthy();
    expect(JSON.stringify(save.body), "the save payload must carry the picked avatar image data").toMatch(/data:image|avatar/);
  });

  test("page-block image upload (drawer): file goes to /api/page-image and a block appears", async ({ page }) => {
    const writes = makeWrites();
    await installWorld(page, { writes });
    await openEditor(page);
    const drawer = page.locator("#dwc-sec-drawer");
    await drawer.scrollIntoViewIfNeeded();
    // The drawer's Add control offers an image upload.
    const addSel = drawer.locator("select").first();
    if (await addSel.count()) {
      const options = await addSel.locator("option").allTextContents();
      const imgOpt = options.find((o) => /image|picture|photo/i.test(o));
      expect(imgOpt, "drawer Add menu must offer an image upload").toBeTruthy();
      const val = await addSel.locator("option", { hasText: imgOpt }).getAttribute("value");
      await addSel.selectOption(val || undefined);
    } else {
      await drawer.locator("button", { hasText: /Add/ }).first().click();
    }
    await page.waitForTimeout(500);
    const fileInput = drawer.locator('input[type="file"]').last();
    await expect(fileInput, "choosing image upload must reveal a file input").toHaveCount(1);
    await fileInput.setInputFiles(IMG_PATH);
    await page.waitForTimeout(1200);
    const hit = writes.find((w) => w.method === "POST" && /\/page-image$/.test(w.path));
    expect(hit, "the drawer upload must POST /api/page-image").toBeTruthy();
    expect(hit.body.image && hit.body.image.dataBase64, "the upload must carry base64 image data").toBeTruthy();
    expect(String(hit.body.image.dataBase64).length).toBeGreaterThan(50);
  });

  test("listing photo upload (operator editor): file goes to /api/shop-listings/upload and the URL lands in the form", async ({ page }) => {
    const writes = makeWrites();
    await installWorld(page, { writes });
    page.on("dialog", (d) => d.accept());
    await page.goto("/admin-listings.html");
    await page.waitForSelector("#ed-list .card", { timeout: 15000 });
    await page.locator("#ed-list button", { hasText: /^Edit$/ }).first().click();
    await page.waitForTimeout(600);
    const fileInput = page.locator('#ed-form input[type="file"], input[type="file"]').first();
    await expect(fileInput, "the listing editor must offer a photo upload").toHaveCount(1);
    await fileInput.setInputFiles(IMG_PATH);
    await page.waitForTimeout(1500);
    const hit = writes.find((w) => w.method === "POST" && /\/shop-listings\/upload$/.test(w.path));
    expect(hit, "the photo must POST /api/shop-listings/upload").toBeTruthy();
    expect(hit.body.image && hit.body.image.dataBase64, "the upload must carry base64 image data").toBeTruthy();
    expect(String(hit.body.image.dataBase64).length).toBeGreaterThan(50);
    expect(String(hit.body.image.mimeType || "")).toContain("image");
    const formText = await page.evaluate(() => document.body.innerText);
    expect(formText).not.toContain("Upload failed");
  });

  test("post image upload: photo attaches through the cropper and rides the post", async ({ page }) => {
    const writes = makeWrites();
    await installWorld(page, { writes });
    await gotoCommunity(page);
    await page.locator("#dwc-composer-mini button, .dwc-composer-prompt").first().click();
    const form = page.locator("#dwc-composer-full form").first();
    await form.locator('input[name="photo"]').setInputFiles(IMG_PATH);
    // The cropper opens; applying the crop attaches the photo.
    const apply = page.locator('button[onclick="DWC.applyCrop()"]');
    await expect(apply, "picking a photo must open the cropper").toHaveCount(1, { timeout: 10000 });
    await apply.click();
    await page.waitForTimeout(600);
    await page.locator('#dwc-composer-full [data-kind="forum"]').click();
    await page.locator('#dwc-composer-full [name="title"]').fill("Sweep photo thread");
    await page.locator("#dwc-composer-full textarea").first().fill("Post with a photo attached by the sweep.");
    await page.locator("#dwc-composer-full button", { hasText: /Post it/ }).first().click();
    await page.waitForTimeout(1000);
    const hit = writes.find((w) => w.method === "POST" && /\/posts$/.test(w.path));
    expect(hit, "the post must reach the API").toBeTruthy();
    expect(hit.body.image && hit.body.image.dataBase64, "the post must carry the attached photo").toBeTruthy();
  });
});

// ------------------------------------------------------------------
// 3) CARD SCAN — composer Card Check end-to-end (AI stubbed at the
//    boundary; the full UI + API shape is exercised)
// ------------------------------------------------------------------
test.describe("deep: card scan", () => {
  test("scan returns a verdict, displays it, and the post carries it", async ({ page }) => {
    const writes = makeWrites();
    await installWorld(page, { writes });
    await gotoCommunity(page);
    await page.locator("#dwc-composer-mini button, .dwc-composer-prompt").first().click();
    const form = page.locator("#dwc-composer-full form").first();
    await expect(form).toBeVisible({ timeout: 10000 });
    // Signed-in default kind is Card Check already; make it explicit.
    await page.locator('#dwc-composer-full [data-kind="card_auth"]').click();
    await form.locator('input[name="title"]').fill("Sweep card check");
    await form.locator('input[name="photo"]').setInputFiles(IMG_PATH);
    const apply = page.locator('button[onclick="DWC.applyCrop()"]');
    await expect(apply, "picking a photo must open the cropper").toHaveCount(1, { timeout: 10000 });
    await apply.click();
    await page.waitForTimeout(500);
    await page.locator("button", { hasText: /Run AI authenticity/ }).click();
    const slot = form.locator("[data-checkresult]");
    await expect(slot).toContainText(/Looks consistent/, { timeout: 15000 });
    await expect(slot).toContainText("Fixture Card EX");
    const hit = writes.find((w) => w.method === "POST" && /\/card-check$/.test(w.path));
    expect(hit, "the scan must POST /api/card-check").toBeTruthy();
    expect(hit.body.image, "the scan payload must carry the photo").toBeTruthy();
    // Post it: the post must carry the verdict.
    await page.locator("#dwc-composer-full textarea").first().fill("Checking this card with the sweep.");
    await page.locator("#dwc-composer-full button", { hasText: /Post it/ }).first().click();
    await page.waitForTimeout(1000);
    const post = writes.find((w) => w.method === "POST" && /\/posts$/.test(w.path));
    expect(post, "the card-check post must reach the API").toBeTruthy();
    expect(post.body.kind).toBe("card_auth");
    expect(post.body.verification_status).toBe("looks_consistent");
  });
});

// ------------------------------------------------------------------
// 4) REPO — meter, list, sort, label, delete all agree
//    (Upload/folder-create/rename have no Repo UI — files arrive from
//    other flows; that gap is reported in the sweep RESULTS, and the
//    upload boxes themselves are covered in "deep: uploads".)
// ------------------------------------------------------------------
test.describe("deep: repo", () => {
  test("files render with folder chips; sort reorders; label + delete write and stick", async ({ page }) => {
    const writes = makeWrites();
    const errors = watch(page);
    await installWorld(page, { writes });
    page.on("dialog", (d) => d.accept());
    await page.goto("/repo.html");
    await page.waitForSelector(".repo-file", { timeout: 20000 });
    const rootText = await page.locator("#repoRoot").innerText();
    expect(rootText).toContain("alpha-notes.txt");
    expect(rootText).toContain("beta-photo.png");
    expect(rootText).toContain("Cards");
    expect(rootText).toContain("3 files");
    const names = async () => page.evaluate(() => [...document.querySelectorAll(".repo-file-name")].map((e) => e.textContent.trim()));
    // Sort by name: the order must become monotonic (either direction —
    // the button toggles) over exactly the three files.
    await page.locator('[data-sort="name"]').click();
    await page.waitForTimeout(400);
    const byName = await names();
    const asc = [...byName].sort();
    const desc = [...asc].reverse();
    expect(JSON.stringify(byName) === JSON.stringify(asc) || JSON.stringify(byName) === JSON.stringify(desc),
      `name sort must order alphabetically one way or the other, got ${byName}`).toBe(true);
    // Sort by size: the 1 MB photo must sit at an end.
    await page.locator('[data-sort="size"]').click();
    await page.waitForTimeout(400);
    const bySize = await names();
    expect(bySize[0] === "beta-photo.png" || bySize[bySize.length - 1] === "beta-photo.png").toBe(true);
    // Label alpha: picker -> swatch -> persisted write + status.
    await page.locator('[data-picker="file:101"]').click();
    await page.waitForTimeout(300);
    await page.locator('.repo-swatch[data-color="red"], .repo-swatch[data-color]:not([data-color=""])').first().click();
    await page.waitForTimeout(700);
    const labelHit = writes.find((w) => w.method === "POST" && /\/storage$/.test(w.path) && w.body && w.body.action === "set-color");
    expect(labelHit, "labelling must POST /api/storage set-color").toBeTruthy();
    expect(labelHit.body.file_id).toBe(101);
    await expect(page.locator("#repoStatus")).toContainText(/Label saved/, { timeout: 8000 });
    // Delete beta: confirm -> write -> row gone.
    await page.locator('[data-delete="102"]').click();
    await page.waitForTimeout(900);
    const delHit = writes.find((w) => w.method === "POST" && /\/storage$/.test(w.path) && w.body && w.body.action === "delete");
    expect(delHit, "delete must POST /api/storage delete").toBeTruthy();
    expect(delHit.body.file_id).toBe(102);
    expect(await names()).not.toContain("beta-photo.png");
    expect(errors, errors.join(" | ")).toEqual([]);
  });
});

// ------------------------------------------------------------------
// 5) LAYOUT GENERATOR — generate, save through the real path, and the
//    saved theme is what renders
// ------------------------------------------------------------------
test.describe("deep: layout generator", () => {
  test("picking a generated look changes the form, saves, and renders on the member page", async ({ page }) => {
    const writes = makeWrites();
    await installWorld(page, { writes });
    await openEditor(page);
    const gen = page.locator("#dwc-layout-generator");
    await gen.scrollIntoViewIfNeeded();
    const picks = gen.locator("[data-recipe]");
    expect(await picks.count(), "the generator must offer its recipes").toBeGreaterThan(3);
    const lookOf = () => page.evaluate(() => {
      const f = document.getElementById("dwc-profile-form");
      const grab = (n) => { const el = f.querySelector(`[name="${n}"]`); return el ? el.value : null; };
      return {
        accent: grab("theme_accent_color"), bg: grab("theme_bg_color"),
        vibe: grab("theme_vibe"), preset: grab("theme_bg_preset"), font: grab("theme_font"),
        active: [...f.querySelectorAll("[data-recipe]")].filter((b) => b.className.includes("active")).map((b) => b.getAttribute("data-recipe")).join(","),
      };
    });
    const before = await lookOf();
    // Pick a recipe that is not already active.
    let picked = null;
    for (let i = 0; i < (await picks.count()); i++) {
      const cls = (await picks.nth(i).getAttribute("class")) || "";
      if (!cls.includes("active")) { picked = picks.nth(i); break; }
    }
    expect(picked, "a non-active recipe must be available").toBeTruthy();
    const pickedId = await picked.getAttribute("data-recipe");
    await picked.click();
    await page.waitForTimeout(600);
    const after = await lookOf();
    expect(after.active, "the picked recipe must become the active one").toBe(pickedId);
    expect(JSON.stringify(after), "applying a generated look must change the form's look fields").not.toBe(JSON.stringify(before));
    // Save through the real path and dig the theme out of the payload.
    await page.locator("button", { hasText: /Save profile/ }).first().click();
    await page.waitForTimeout(900);
    const save = writes.find((w) => w.method === "POST" && /\/profile$/.test(w.path));
    expect(save, "Save must POST /api/profile").toBeTruthy();
    let theme = null;
    const hunt = (o, depth = 0) => {
      if (depth > 6) return null;
      if (typeof o === "string" && o.trim().startsWith("{")) {
        try { return hunt(JSON.parse(o), depth + 1); } catch { return null; }
      }
      if (!o || typeof o !== "object") return null;
      const acc = o.accent_color || o.accent;
      if (typeof acc === "string" && acc.startsWith("#")) return { ...o, accent_color: acc };
      for (const v of Object.values(o)) { const r = hunt(v, depth + 1); if (r) return r; }
      return null;
    };
    theme = hunt(save.body);
    expect(theme, "the save payload must carry a theme with an accent colour").toBeTruthy();
    // Render check: serve that exact theme as member 1's and load the page.
    const patched = JSON.parse(JSON.stringify(FX.MEMBER1));
    const baseTheme = typeof patched.profile_theme === "string" ? JSON.parse(patched.profile_theme) : { ...patched.profile_theme };
    patched.profile_theme = { ...baseTheme, accent_color: theme.accent_color };
    const page2 = await page.context().newPage();
    await installWorld(page2, { writes: makeWrites() });
    await page2.route("**/api/members/1**", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, member: patched }) })
    );
    await page2.goto("/community.html#/member/1");
    await page2.waitForSelector(".dwc-myprofile", { timeout: 20000 });
    const html = await page2.evaluate(() => document.documentElement.innerHTML.toLowerCase());
    expect(html.includes(theme.accent_color.toLowerCase()), `the rendered page must carry the saved accent ${theme.accent_color}`).toBe(true);
    await page2.close();
  });
});

// ------------------------------------------------------------------
// 6) CHECKOUT deep — coupon math on the wire, handoff payload exact
// ------------------------------------------------------------------
test.describe("deep: checkout", () => {
  test("coupon cart: the PayPal form amount equals subtotal minus the 8% discount, and the handoff carries it", async ({ page, context }) => {
    const writes = makeWrites();
    const handoffs = [];
    await capturePayPal(context, handoffs);
    await installWorld(page, { writes });
    await page.goto("/shop.html");
    await page.waitForFunction(
      () => document.querySelectorAll("button[onclick^=\"addCatalogToCart\"], button[onclick^=\"addToCart\"]").length > 0,
      null, { timeout: 20000 }
    );
    const btns = page.locator("button[onclick^=\"addCatalogToCart\"]:not([disabled]), button[onclick^=\"addToCart\"]:not([disabled])");
    for (let i = 0; i < 3; i++) {
      await btns.nth(i).click();
      await page.evaluate(() => window.closeCart && window.closeCart());
      await page.waitForTimeout(120);
    }
    await page.locator("#couponCode").fill("MERRYCHRISTMAS67");
    await page.locator('#cartPageBody button[onclick="applyCoupon()"]').click({ force: true });
    await expect(page.locator("#cartPageBody")).toContainText(/applied — 8% off/i, { timeout: 10000 });
    const totals = await page.evaluate(() => {
      const txt = document.getElementById("cartPageBody").innerText;
      const sub = txt.match(/Subtotal\s*\n?\s*\$([\d.]+)/) || txt.match(/Subtotal[^$]*\$([\d.]+)/);
      return { subtotal: sub ? Number(sub[1]) : null, text: txt.slice(0, 400) };
    });
    expect(totals.subtotal, "the cart must show a subtotal").toBeTruthy();
    const form = page.locator('#paypalCartBox form[action="https://www.paypal.com/cgi-bin/webscr"]');
    const amount = Number(await form.evaluate((f) => (f.querySelector('input[name="amount"]') || {}).value));
    const expected = Math.round((totals.subtotal - Math.min(totals.subtotal, 200) * 0.08) * 100) / 100;
    expect(Math.abs(amount - expected), `form amount ${amount} must equal subtotal ${totals.subtotal} minus 8% (=${expected})`).toBeLessThanOrEqual(0.011);
    await form.locator('button[type="submit"]').click();
    await page.waitForTimeout(1200);
    const hit = handoffs.find((h) => h.url.includes("webscr"));
    expect(hit, "submitting must hand off to PayPal").toBeTruthy();
    const params = new URLSearchParams(hit.body || "");
    expect(params.get("business")).toBe("7acrewoodnursery@gmail.com");
    expect(Number(params.get("amount"))).toBe(amount);
  });
});
