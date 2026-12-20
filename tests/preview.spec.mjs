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
