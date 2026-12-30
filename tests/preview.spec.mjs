import { test, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";

const STREAM = "https://radio.rarecandyreserve.org/vitanova";
mkdirSync("screenshots", { recursive: true });

// Hermetic local preview: anything that is not the local server gets a
// benign stub, so this sandbox's network limits never masquerade as
// site errors. The stream URL defaults to "answering" here; the radio
// tests register their own stream route (registered later, so it wins)
// to force each state.
test.beforeEach(async ({ page }) => {
  await page.route("**/*", async (route) => {
    const url = route.request().url();
    if (url.startsWith("http://127.0.0.1:8788")) return route.continue();
    if (url === STREAM)
      return route.fulfill({ status: 200, contentType: "audio/mpeg", body: "" });
    const type = route.request().resourceType();
    const ct =
      type === "stylesheet"
        ? "text/css"
        : type === "script"
          ? "text/javascript"
          : type === "image"
            ? "image/png"
            : "text/plain";
    return route.fulfill({ status: 200, contentType: ct, body: "" });
  });
});

// Fail on any console error, any page exception, and any broken LOCAL
// asset (failed request or HTTP >= 400 from 127.0.0.1:8788).
function watch(page) {
  const errors = [];
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    // The off-air radio test aborts the stream on purpose; Chromium logs
    // that refused load as a console error. It is the mock, not the page.
    if (m.text().includes("ERR_CONNECTION_REFUSED")) return;
    errors.push("console: " + m.text());
  });
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("requestfailed", (r) => {
    if (r.url().startsWith("http://127.0.0.1:8788"))
      errors.push("requestfailed: " + r.url());
  });
  page.on("response", (r) => {
    if (r.url().startsWith("http://127.0.0.1:8788") && r.status() >= 400)
      errors.push("HTTP " + r.status() + ": " + r.url());
  });
  return errors;
}

test("homepage: payment labels aligned, clean console, screenshot", async ({
  page,
}, testInfo) => {
  const errors = watch(page);
  await page.goto("/");
  await expect(page).toHaveTitle(/Rare Candy Reserve/);
  // Top-bar checkout chip lists every active payment method.
  await expect(page.locator(".square-chip")).toContainText(
    "Secure checkout · Square · PayPal · Cash App"
  );
  // Holiday Sale banner lists every active payment method.
  await expect(page.locator(".v37-sub2", { hasText: "Checkout is up" })).toContainText(
    "Square · PayPal · Cash App"
  );
  // Footer lists every active payment method.
  await expect(page.locator("footer.site")).toContainText(
    "Square · PayPal · Cash App"
  );
  // Cart drawer (injected by site.js on every page) lists them too.
  await expect(page.locator("#cartDrawer")).toContainText(
    "Secure checkout · Square · PayPal · Cash App"
  );
  await page.screenshot({
    path: `screenshots/home-${testInfo.project.name}.png`,
  });
  expect(errors).toEqual([]);
});

test("radio status: stream reachable -> only 'Live now' shows", async ({
  page,
}, testInfo) => {
  await page.route(STREAM, (route) =>
    route.fulfill({ status: 200, contentType: "audio/mpeg", body: "ID3" })
  );
  const errors = watch(page);
  await page.goto("/");
  const live = page.locator("#swStatusLive");
  const off = page.locator("#swStatusOff");
  await expect(live).toBeVisible();
  await expect(off).toBeHidden();
  await expect(live).not.toHaveAttribute("hidden", "");
  await expect(off).toHaveAttribute("hidden", "");
  await expect(live).toHaveAttribute("aria-hidden", "false");
  await expect(off).toHaveAttribute("aria-hidden", "true");
  await page.screenshot({
    path: `screenshots/radio-live-${testInfo.project.name}.png`,
  });
  expect(errors).toEqual([]);
});

test("radio status: stream unreachable -> only 'Currently off air' shows", async ({
  page,
}, testInfo) => {
  await page.route(STREAM, (route) => route.abort("connectionrefused"));
  const errors = watch(page);
  await page.goto("/");
  const live = page.locator("#swStatusLive");
  const off = page.locator("#swStatusOff");
  await expect(off).toBeVisible();
  await expect(live).toBeHidden();
  await expect(off).not.toHaveAttribute("hidden", "");
  await expect(live).toHaveAttribute("hidden", "");
  await expect(off).toHaveAttribute("aria-hidden", "false");
  await expect(live).toHaveAttribute("aria-hidden", "true");
  await page.screenshot({
    path: `screenshots/radio-offair-${testInfo.project.name}.png`,
  });
  expect(errors).toEqual([]);
});

test("shop page: payment labels aligned, clean console, screenshot", async ({
  page,
}, testInfo) => {
  const errors = watch(page);
  await page.goto("/shop.html");
  await expect(page.locator("footer.site")).toContainText(
    "Square · PayPal · Cash App"
  );
  await expect(page.locator("#cartDrawer")).toContainText(
    "Secure checkout · Square · PayPal · Cash App"
  );
  await page.screenshot({
    path: `screenshots/shop-${testInfo.project.name}.png`,
  });
  expect(errors).toEqual([]);
});

// ---------- Own-page URL bar + preview share URL (Dec 30, 2026) ----------
// Chris could not see his own page as visitors see it and had no way
// to learn his page URL. The fix, pinned here so every future staged
// push re-verifies it:
//  (1) the Preview overlay banner names the member's PUBLIC page URL
//      ("the link to share") on own-page previews — clean AND dirty;
//  (2) the owner's own page carries a slim owner-only bar with that
//      URL + a "See my page as visitors see it" button; a visitor
//      viewing the same page sees NO bar;
//  (3) the preview renders the visitor view (is_mine off — Subscribe /
//      Message present, owner Edit chrome absent, no bar inside).
// Fixture API below is registered per test; Playwright runs
// later-registered routes first, so these win over serve.mjs's generic
// /api stubs. Each context carries ONE device id, like the real app.
const SPEC_OWNER_DEVICE = "spec-owner-device";
const SPEC_VISITOR_DEVICE = "spec-visitor-device";
const SPEC_URL_LINE = "🔗 Your page: https://rarecandyreserve.org/member/1 — this is the link to share.";

function specProfile(over = {}) {
  return Object.assign(
    {
      id: 1, username: "SpecOwner", chat_name: "Spec Owner", bio: "Spec page bio.",
      occupation: "", shop_name: "", shop_tagline: "", ticker_text: "",
      ticker_enabled: false, ticker_color: "", avatar_url: "", banner_url: "",
      website_mode: false, page_slug: "", birthday: "", layout_css: "",
      layout_preset: null, profile_theme: "{}", seller_tags: [], seller_types: [],
      seller_open_to: "", seller_price_min_cents: 0, seller_price_max_cents: 0,
      my_links: [], top_friends: [], top_friend_ids: [], badges: [],
      is_operator: false, role: "member", profile_buttons: null,
      has_password: true, is_mine: true, is_friend: false,
    },
    over
  );
}

async function specCommunity(page, device) {
  const self =
    device === SPEC_VISITOR_DEVICE
      ? specProfile({ id: 77, username: "SpecVisitor" })
      : specProfile({});
  const member1 = specProfile({ is_mine: device === SPEC_OWNER_DEVICE });
  await page.addInitScript((d) => {
    try { localStorage.setItem("dwc-device-id", d); } catch (e) {}
  }, device);
  await page.route("**/api/**", async (route) => {
    const u = new URL(route.request().url());
    const path = u.pathname;
    const json = (obj) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(obj) });
    if (path.includes("/images")) {
      return route.fulfill({
        status: 200, contentType: "image/png",
        body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=", "base64"),
      });
    }
    if (route.request().method() !== "GET") return json({ ok: true });
    if (path.endsWith("/profile")) return json({ ok: true, profile: self });
    const mm = path.match(/\/members\/(\d+)$/);
    if (mm) {
      const id = Number(mm[1]);
      if (id === 1) return json({ ok: true, member: member1 });
      return json({ ok: true, member: specProfile({ id, username: "SpecMember" + id, is_mine: false }) });
    }
    if (path.endsWith("/members")) return json({ ok: true, members: [member1] });
    if (path.endsWith("/posts")) return json({ ok: true, posts: [] });
    if (path.includes("/profile-comments")) return json({ ok: true, comments: [] });
    if (path.endsWith("/listings") || path.includes("/shop-listings")) return json({ ok: true, listings: [] });
    if (path.endsWith("/lucre")) return json({ ok: true, balance: 0, ledger: [], checkin: { can_check_in: false, streak: 0, last_checkin_day: "" }, owned: [] });
    if (path.endsWith("/storage")) return json({ ok: true, seller: { used_bytes: 0, quota_bytes: 10737418240 }, buyer: { used_bytes: 0, quota_bytes: 10737418240 }, total: { used_bytes: 0, quota_bytes: 10737418240, remaining_bytes: 10737418240, percent_used: 0, full: false, warning: null } });
    if (path.includes("download-all-manifest")) return json({ ok: true, scope: "all", count: 0, total_bytes: 0, entries: [] });
    if (path.endsWith("/stats")) return json({ ok: true, members: 2, posts: 0, listings: 0 });
    if (path.includes("/presence")) return json({ ok: true, buddies: [] });
    if (path.includes("/headlines")) return json({ ok: true, headlines: [] });
    if (path.includes("/tags")) return json({ ok: true, tags: [] });
    if (path.includes("/bulletin")) return json({ ok: false });
    if (path.includes("/chat")) return json({ ok: true, messages: [] });
    if (path.includes("/direct-messages") || path.includes("/ephemeral")) return json({ ok: true, messages: [], inbox: [], conversations: [] });
    return json({ ok: true });
  });
}

async function specBootToMember1(page, selfName = "@SpecOwner") {
  await page.goto("/community.html");
  await expect(page.locator("body")).toContainText(selfName, { timeout: 20000 });
  await page.goto("/community.html#/member/1");
  await expect(page.locator(".dwc-myprofile")).toHaveCount(1, { timeout: 20000 });
  await page.waitForTimeout(800);
}

test("own page: owner sees the URL bar + visitor-view button", async ({ page }) => {
  const errors = watch(page);
  await specCommunity(page, SPEC_OWNER_DEVICE);
  await specBootToMember1(page);
  const bar = page.locator(".dwc-owner-viewbar");
  await expect(bar).toHaveCount(1);
  await expect(bar).toBeVisible();
  await expect(bar).toContainText("rarecandyreserve.org/member/1");
  await expect(bar.locator("a")).toHaveAttribute("href", "https://rarecandyreserve.org/member/1");
  await expect(bar.locator("a")).toHaveAttribute("target", "_blank");
  await expect(bar.getByRole("button", { name: /See my page as visitors see it/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test("own page: visitor viewing the same page sees NO URL bar", async ({ page }) => {
  const errors = watch(page);
  await specCommunity(page, SPEC_VISITOR_DEVICE);
  await specBootToMember1(page, "@SpecVisitor");
  await expect(page.locator(".dwc-owner-viewbar")).toHaveCount(0);
  const btns = await page.evaluate(() => {
    const el = document.querySelector(".dwc-myprofile");
    const texts = el ? Array.from(el.querySelectorAll("button")).map((b) => (b.textContent || "").trim()) : [];
    return { subscribe: texts.some((t) => /subscribe/i.test(t)), message: texts.some((t) => /message/i.test(t)) };
  });
  expect(btns.subscribe).toBe(true);
  expect(btns.message).toBe(true);
  expect(errors).toEqual([]);
});

test("preview overlay: share URL line + pure visitor view (from the URL bar button)", async ({ page }) => {
  const errors = watch(page);
  await specCommunity(page, SPEC_OWNER_DEVICE);
  await specBootToMember1(page);
  await page.locator(".dwc-owner-viewbar button").click();
  const note = page.locator("#dwc-fullpreview-note");
  await expect(page.locator("#dwc-fullpreview")).toBeVisible();
  await expect(note).toContainText(SPEC_URL_LINE);
  const inner = await page.evaluate(() => {
    const pg = document.getElementById("dwc-fullpreview-page");
    const texts = pg ? Array.from(pg.querySelectorAll("button")).map((b) => (b.textContent || "").trim()) : [];
    return {
      barInside: pg ? pg.querySelectorAll(".dwc-owner-viewbar").length : -1,
      subscribe: texts.some((t) => /subscribe/i.test(t)),
      message: texts.some((t) => /message/i.test(t)),
      edit: texts.some((t) => t === "Edit profile"),
    };
  });
  expect(inner.barInside).toBe(0);
  expect(inner.subscribe).toBe(true);
  expect(inner.message).toBe(true);
  expect(inner.edit).toBe(false);
  expect(errors).toEqual([]);
});

test("preview overlay: share URL line in Edit Profile Preview — clean and dirty", async ({ page }) => {
  const errors = watch(page);
  await specCommunity(page, SPEC_OWNER_DEVICE);
  await page.goto("/community.html");
  await expect(page.locator("body")).toContainText("@SpecOwner", { timeout: 20000 });
  await page.getByRole("button", { name: "Edit profile" }).first().click();
  await page.waitForSelector("#dwc-profile-form", { timeout: 15000 });
  await page.waitForTimeout(1200);
  // Clean preview — the banner names the SAVED page + the share URL.
  await page.getByRole("button", { name: /Preview my page/ }).first().click();
  await expect(page.locator("#dwc-fullpreview")).toBeVisible();
  await expect(page.locator("#dwc-fullpreview-note")).toContainText("exactly as SAVED");
  await expect(page.locator("#dwc-fullpreview-note")).toContainText(SPEC_URL_LINE);
  await page.locator("#dwc-fullpreview-back").click();
  await page.waitForTimeout(400);
  // Dirty preview — unsaved edit, banner says UNSAVED + the share URL.
  // (The About Me code box is paused for non-operator members, so the
  // dirty edit goes in the Accomplishments field — any unsaved field
  // takes Preview down the draft path. That group lives in Advanced
  // mode, collapsed — open the mode, then the group.)
  await page.getByRole("button", { name: /Advanced mode/ }).first().click();
  await page.waitForTimeout(600);
  const bioBox = page.locator('#dwc-profile-form textarea[name="accomplishments"]');
  await page.evaluate(() => {
    const ta = document.querySelector('#dwc-profile-form textarea[name="accomplishments"]');
    const d = ta && ta.closest("details");
    if (d) d.open = true;
  });
  await bioBox.fill("Spec accomplishments. UNSAVED SPEC EDIT");
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: /Preview my page/ }).first().click();
  await expect(page.locator("#dwc-fullpreview")).toBeVisible();
  await expect(page.locator("#dwc-fullpreview-note")).toContainText("UNSAVED");
  await expect(page.locator("#dwc-fullpreview-note")).toContainText(SPEC_URL_LINE);
  await page.locator("#dwc-fullpreview-back").click();
  expect(errors).toEqual([]);
});
