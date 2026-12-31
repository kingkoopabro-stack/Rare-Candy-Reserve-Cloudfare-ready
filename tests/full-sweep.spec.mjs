// FULL-COVERAGE SWEEP — surface suite (Dec 30, 2026, Chris's rule:
// "always have bots check every button and feature on the site to
// make sure they work as intended").
//
// Runs the whole site on a LOCAL MIRROR of the exact staging bytes
// with fixture data + write-capturing API stubs (see
// full-sweep.world.mjs): no writes ever reach production D1/R2
// (staging shares production data). A separate describe at the
// bottom runs a READ-ONLY pass against live production, only with
// SWEEP_LIVE=1. Deep end-to-end feature tests (Studio save/load/WAV,
// uploads, card scan, Repo, Layout Generator, checkout payload) live
// in full-sweep-deep.spec.mjs.
import { test, expect } from "@playwright/test";
import { writeFileSync } from "node:fs";
import * as FX from "./full-sweep.fixtures.mjs";
import {
  installWorld, makeWrites, watch, capturePayPal, walkSurface,
  summarise, deadList, VISITOR_DEVICE, TINY_MP3_B64,
} from "./full-sweep.world.mjs";

test.describe("fixture: home & shop", () => {
  test("home: loads clean, cart drawer opens, payment labels consistent", async ({ page }) => {
    const writes = makeWrites();
    const errors = watch(page);
    await installWorld(page, { writes });
    await page.goto("/");
    await expect(page).toHaveTitle(/Rare Candy Reserve/);
    await expect(page.locator("#cartDrawer")).toContainText("PayPal");
    const cartBtn = page.locator('[onclick="openCart()"], #cartBtn, .cart-btn').first();
    if (await cartBtn.count()) {
      await cartBtn.click();
      await expect(page.locator("#cartDrawer")).toHaveClass(/open/);
    } else {
      await page.evaluate(() => window.openCart && window.openCart());
      await expect(page.locator("#cartDrawer")).toHaveClass(/open/);
    }
    expect(errors, errors.join(" | ")).toEqual([]);
  });

  test("radio badge: playable stream -> 'Live now' shows (regression pin for the preview.spec failures)", async ({ page }) => {
    const writes = makeWrites();
    await installWorld(page, { writes, radioMode: "live" });
    // A REACHABLE stream means audio a browser can actually play — the
    // site probe (deliberately) counts only playable streams as live,
    // so the stub serves real MP3 bytes, not a placeholder body.
    await page.route("https://radio.rarecandyreserve.org/vitanova", (route) =>
      route.fulfill({ status: 200, contentType: "audio/mpeg", body: Buffer.from(TINY_MP3_B64, "base64") })
    );
    await page.goto("/");
    await expect(page.locator("#swStatusLive")).toBeVisible({ timeout: 15000 });
    await expect(page.locator("#swStatusOff")).toBeHidden();
  });

  test("radio badge: unreachable stream -> OFF AIR stays (truthfulness pin)", async ({ page }) => {
    const writes = makeWrites();
    await installWorld(page, { writes });
    await page.route("https://radio.rarecandyreserve.org/vitanova", (route) => route.abort("connectionrefused"));
    await page.goto("/");
    await page.waitForTimeout(2500);
    await expect(page.locator("#swStatusOff")).toBeVisible();
    await expect(page.locator("#swStatusLive")).toBeHidden();
  });

  test("shop: grids render real listings; sold-out item cannot be added", async ({ page }) => {
    const writes = makeWrites();
    const errors = watch(page);
    await installWorld(page, { writes });
    await page.goto("/shop.html");
    await page.waitForFunction(
      () => document.querySelectorAll("#productGrid .card, #productGrid > div, #catalogGrid .card, #catalogGrid > div").length > 0,
      null, { timeout: 20000 }
    );
    const cards = await page.evaluate(() => document.querySelectorAll("#productGrid > *, #catalogGrid > *").length);
    expect(cards).toBeGreaterThan(3);
    // Buster Sword is sold out in the stock fixture (qty 0): its card
    // must say so and offer no working Add button.
    const soldCard = page.locator("#catalogGrid > *, #productGrid > *", { hasText: "Buster Sword" }).first();
    await expect(soldCard).toContainText(/SOLD OUT/i);
    expect(errors, errors.join(" | ")).toEqual([]);
  });

  test("shop: add to cart → drawer totals → coupon applies and discounts", async ({ page }) => {
    const writes = makeWrites();
    const errors = watch(page);
    await installWorld(page, { writes });
    await page.goto("/shop.html");
    await page.waitForFunction(
      () => document.querySelectorAll("button[onclick^=\"addCatalogToCart\"], button[onclick^=\"addToCart\"], button[onclick^=\"addProductVarToCart\"]").length > 0,
      null, { timeout: 20000 }
    );
    const addBtn = page.locator("button[onclick^=\"addCatalogToCart\"]:not([disabled]), button[onclick^=\"addToCart\"]:not([disabled]), button[onclick^=\"addProductVarToCart\"]:not([disabled])").first();
    await addBtn.click();
    await page.waitForFunction(() => (document.getElementById("cartCount") || {}).textContent?.trim() !== "0", null, { timeout: 10000 });
    await page.evaluate(() => window.openCart && window.openCart());
    await expect(page.locator("#cartDrawer")).toHaveClass(/open/);
    // The coupon box lives in the page's checkout section, not in the
    // drawer — close the drawer (its scrim covers the page) to use it.
    await page.evaluate(() => window.closeCart && window.closeCart());
    await page.waitForTimeout(300);
    // Bad coupon first: the checkout must refuse it in words.
    await page.locator("#couponCode").fill("NOTACODE");
    await page.locator('#cartPageBody button[onclick="applyCoupon()"]').click();
    await expect(page.locator("#cartPageBody")).toContainText(/doesn't look right/i);
    // The real holiday code: 8% off must show in the totals.
    await page.locator("#couponCode").fill("MERRYCHRISTMAS67");
    await page.locator('#cartPageBody button[onclick="applyCoupon()"]').click();
    await expect(page.locator("#cartPageBody")).toContainText(/applied — 8% off/i);
    expect(errors, errors.join(" | ")).toEqual([]);
  });

  test("checkout: classic PayPal form is correctly built in the cart", async ({ page }) => {
    const writes = makeWrites();
    await installWorld(page, { writes });
    await page.goto("/shop.html");
    await page.waitForFunction(
      () => document.querySelectorAll("button[onclick^=\"addCatalogToCart\"], button[onclick^=\"addToCart\"]").length > 0,
      null, { timeout: 20000 }
    );
    await page.locator("button[onclick^=\"addCatalogToCart\"]:not([disabled]), button[onclick^=\"addToCart\"]:not([disabled])").first().click();
    await page.evaluate(() => window.openCart && window.openCart());
    const form = page.locator('#paypalCartBox form[action="https://www.paypal.com/cgi-bin/webscr"]');
    await expect(form).toHaveCount(1);
    const fields = await form.evaluate((f) => {
      const o = {};
      f.querySelectorAll("input[name]").forEach((i) => (o[i.name] = i.value));
      return o;
    });
    expect(fields.business).toBe("7acrewoodnursery@gmail.com");
    expect(fields.notify_url).toBe("https://rarecandyreserve.org/api/paypal-ipn");
    expect(Number(fields.amount)).toBeGreaterThan(0);
    expect(fields.custom, "cart custom payload must be present").toBeTruthy();
    expect(fields.custom.length, "cart custom payload must fit PayPal's 255-char limit").toBeLessThanOrEqual(255);
    const parsed = JSON.parse(fields.custom);
    const itemsMap = parsed.items || (parsed.ref ? null : parsed);
    expect(itemsMap, "small-cart custom must carry the flat {id:qty} map").toBeTruthy();
    expect(Object.keys(itemsMap).length).toBeGreaterThan(0);
  });

  test("checkout: big cart can never truncate — ref payload + /api/shop-order registration (E3 guard)", async ({ page, context }) => {
    const writes = makeWrites();
    const handoffs = [];
    await capturePayPal(context, handoffs);
    await installWorld(page, { writes });
    await page.goto("/shop.html");
    await page.waitForFunction(
      () => document.querySelectorAll("button[onclick^=\"addCatalogToCart\"], button[onclick^=\"addToCart\"], button[onclick^=\"addProductVarToCart\"]").length >= 10,
      null, { timeout: 20000 }
    );
    const btns = page.locator("button[onclick^=\"addCatalogToCart\"]:not([disabled]), button[onclick^=\"addToCart\"]:not([disabled]), button[onclick^=\"addProductVarToCart\"]:not([disabled])");
    const n = Math.min(14, await btns.count());
    for (let i = 0; i < n; i++) {
      await btns.nth(i).click();
      // Each add opens the cart drawer; its scrim would intercept the
      // next click, so close it again — a member does the same.
      await page.evaluate(() => window.closeCart && window.closeCart());
      await page.waitForTimeout(120);
    }
    await page.evaluate(() => window.openCart && window.openCart());
    const form = page.locator('#paypalCartBox form[action="https://www.paypal.com/cgi-bin/webscr"]');
    await expect(form).toHaveCount(1);
    const data = await form.evaluate((f) => ({
      custom: (f.querySelector('input[name="custom"]') || {}).value || "",
      ref: f.getAttribute("data-order-ref") || "",
      itemsJson: f.getAttribute("data-items-json") || "",
    }));
    expect(data.custom.length, "custom must fit PayPal's 255-char limit").toBeLessThanOrEqual(255);
    const parsed = JSON.parse(data.custom); // throws if truncated mid-JSON
    if (parsed.ref) {
      // Big-cart path: the form must carry the SAME ref + the full map,
      // and submitting must register the order BEFORE PayPal.
      expect(data.ref).toBe(parsed.ref);
      const items = JSON.parse(data.itemsJson);
      expect(Object.keys(items).length).toBe(n);
      await form.locator('button[type="submit"]').click();
      await page.waitForTimeout(1200);
      const reg = writes.find((w) => w.method === "POST" && /\/shop-order$/.test(w.path));
      expect(reg, "big-cart submit must POST /api/shop-order before the PayPal handoff").toBeTruthy();
      expect(reg.body.ref).toBe(parsed.ref);
      expect(Object.keys(reg.body.items || {}).length).toBe(n);
    } else {
      const itemsMap = parsed.items || parsed;
      expect(Object.keys(itemsMap).length).toBe(n);
    }
  });

  test("DEFECT-CHECK checkout: PayPal Smart Buttons render real buttons", async ({ page }) => {
    // Intended behaviour (Dec 29, 2026): with a PayPal REST app created
    // and its client ID + secret in the Cloudflare env, the cart's
    // Smart Buttons must render live buttons next to the classic form.
    // If the served site.js still carries a blank PAYPAL_CLIENT_ID, the
    // host renders empty and THIS TEST FAILS — that failure is the
    // sweep doing its job. Do not weaken it to match the defect.
    const writes = makeWrites();
    await installWorld(page, { writes });
    // The real SDK is replaced by a faithful stub: if the site asks
    // PayPal for buttons (which requires a non-blank client ID), the
    // stub renders one, exactly like the real SDK would.
    await page.route("https://www.paypal.com/sdk/js**", (route) =>
      route.fulfill({
        contentType: "application/javascript",
        body: "window.paypal={Buttons:function(cfg){return{render:function(host){var d=document.createElement('div');d.className='sweep-paypal-stub';d.innerHTML='<button type=\"button\">PayPal</button>';host.appendChild(d);}};}};",
      })
    );
    await page.goto("/shop.html");
    await page.waitForFunction(
      () => document.querySelectorAll("button[onclick^=\"addCatalogToCart\"], button[onclick^=\"addToCart\"]").length > 0,
      null, { timeout: 20000 }
    );
    await page.locator("button[onclick^=\"addCatalogToCart\"]:not([disabled]), button[onclick^=\"addToCart\"]:not([disabled])").first().click();
    await page.evaluate(() => window.openCart && window.openCart());
    await page.waitForTimeout(2500);
    const rendered = await page.evaluate(() => {
      const host = document.getElementById("paypalSmartButtons");
      if (!host) return { host: false, buttons: 0 };
      return { host: true, buttons: host.querySelectorAll("iframe, button, div[id*='paypal']").length, html: host.innerHTML.length };
    });
    expect(rendered.host, "#paypalSmartButtons host exists in the cart").toBe(true);
    expect(rendered.buttons, "Smart Buttons host must contain a rendered PayPal button (blank client ID renders nothing)").toBeGreaterThan(0);
  });

  test("checkout: single Buy with PayPal hands off with the right fields", async ({ page, context }) => {
    const writes = makeWrites();
    const handoffs = [];
    await capturePayPal(context, handoffs);
    await installWorld(page, { writes });
    await page.goto("/shop.html");
    await page.waitForFunction(
      () => document.querySelectorAll("button[onclick^=\"addCatalogToCart\"], button[onclick^=\"addToCart\"]").length > 0,
      null, { timeout: 20000 }
    );
    // Each card carries its own Buy with PayPal button in its action
    // row (buyWithPayPal(id)) — use the first in-stock card's button.
    // (Clicking the card itself only opens the photo lightbox.)
    const card = page.locator("#catalogGrid > *, #productGrid > *").filter({ hasNotText: /SOLD OUT/i }).first();
    const buyBtn = card.locator("button", { hasText: /Buy with PayPal/ }).first();
    await expect(buyBtn).toHaveCount(1, { timeout: 10000 });
    await buyBtn.click();
    await page.waitForTimeout(1200);
    const hit = handoffs.find((h) => h.url.includes("webscr"));
    expect(hit, "clicking Buy with PayPal must hand off to PayPal").toBeTruthy();
    const params = new URLSearchParams(hit.body || "");
    expect(params.get("business")).toBe("7acrewoodnursery@gmail.com");
    expect(params.get("notify_url")).toBe("https://rarecandyreserve.org/api/paypal-ipn");
    expect(params.get("item_number")).toBeTruthy();
    expect(Number(params.get("amount"))).toBeGreaterThan(0);
  });

  test("walker: shop page — every clickable gets a verdict", async ({ page }) => {
    test.setTimeout(300000);
    const writes = makeWrites();
    await installWorld(page, { writes });
    await page.goto("/shop.html");
    await page.waitForTimeout(2500);
    const v = await walkSurface(page, { label: "shop", writes, max: 300, url: "/shop.html", skip: ["buy with paypal", "cash app", "paypal", "pay $", "sign out"] });
    const s = summarise(v);
    expect(v.length).toBeGreaterThan(15);
    // Hand-adjudicated no-op-by-design controls (Dec 30, 2026 — each
    // verified by hand in probe5/probe6, see the sweep RESULTS):
    //  - "All" category filter: already the active filter.
    //  - "Rainbow Forest — Silk PLA+": filament option, already selected.
    //  - "Join the list →": works — POSTs /api/subscribe once an email
    //    is typed; with an empty box the form validation stops it.
    //  - "Close ✕": the cart drawer's close button, drawer already shut.
    const NOOP_BY_DESIGN = ["All", "Rainbow Forest — Silk PLA+", "Join the list →", "Close ✕"];
    const realDead = deadList(v).filter((d) => !NOOP_BY_DESIGN.includes(d.text));
    expect(realDead, "genuinely dead buttons on shop: " + JSON.stringify(realDead)).toEqual([]);
  });
});

// ------------------------------------------------------------------
// Community (community.html) — street, member page, editor, inbox,
// market, headlines, layouts, members, chat
// ------------------------------------------------------------------
async function gotoCommunity(page, hash = "") {
  await page.goto("/community.html" + hash);
  await page.waitForFunction(() => document.body && document.body.textContent.includes("@RareCandyReserve"), null, { timeout: 25000 });
  await page.waitForTimeout(1200);
}

test.describe("fixture: community", () => {
  test("street: composer posts to the feed (write captured, right shape)", async ({ page }) => {
    const writes = makeWrites();
    const errors = watch(page);
    await installWorld(page, { writes });
    await gotoCommunity(page);
    const prompt = page.locator("#dwc-composer-mini button, .dwc-composer-prompt").first();
    await prompt.click();
    const box = page.locator("#dwc-composer-full textarea").first();
    await expect(box).toBeVisible({ timeout: 10000 });
    // The signed-in composer's default kind is Card Check (which
    // refuses to post without a card photo) — a plain feed post is the
    // Forum kind, so pick it explicitly, like a member would.
    await page.locator('#dwc-composer-full [data-kind="forum"]').click();
    // Forum posts require a title — the form (correctly) refuses to
    // submit without one, so fill it like a member would.
    await page.locator('#dwc-composer-full [name="title"]').fill("Sweep test thread");
    await box.fill("Sweep test post — please ignore");
    const postBtn = page.locator("#dwc-composer-full button", { hasText: /Post it/ }).first();
    await postBtn.click();
    await page.waitForTimeout(800);
    const hit = writes.find((w) => w.method === "POST" && /\/posts$/.test(w.path));
    expect(hit, "posting must call POST /api/posts").toBeTruthy();
    expect(JSON.stringify(hit.body)).toContain("Sweep test post");
    expect(hit.body.kind).toBe("forum");
    expect(hit.body.title).toBe("Sweep test thread");
    expect(errors, errors.join(" | ")).toEqual([]);
  });

  test("street: reacting to a post and commenting both reach the API", async ({ page }) => {
    const writes = makeWrites();
    await installWorld(page, { writes });
    await gotoCommunity(page);
    const heart = page.locator("button[onclick*=\"reactPost\"]").first();
    await expect(heart).toHaveCount(1, { timeout: 15000 });
    await heart.click();
    await page.waitForTimeout(600);
    expect(writes.some((w) => w.method !== "GET" && /\/posts\/\d+\/(vote|react)/.test(w.path) || /vote/.test(w.path)), "reaction must call the vote endpoint").toBeTruthy();
    // Open comments on the same post and submit one.
    const card = heart.locator("xpath=ancestor::div[contains(@class,'dwc-post') or contains(@class,'card')][1]");
    const commentToggle = card.locator("button", { hasText: /comment/i }).first();
    if (await commentToggle.count()) {
      await commentToggle.click();
      const input = card.locator("textarea, input[type='text']").last();
      await input.fill("Sweep test comment");
      const send = card.locator("button", { hasText: /comment|reply|send|post/i }).last();
      await send.click();
      await page.waitForTimeout(600);
      expect(writes.some((w) => /\/posts\/\d+\/comments/.test(w.path)), "comment must call POST /api/posts/:id/comments").toBeTruthy();
    }
  });

  test("member page (owner): view-bar shows the share URL and visitor preview opens", async ({ page }) => {
    const writes = makeWrites();
    const errors = watch(page);
    await installWorld(page, { writes });
    await gotoCommunity(page, "#/member/1");
    await page.waitForSelector(".dwc-myprofile", { timeout: 20000 });
    const bar = page.locator(".dwc-owner-viewbar");
    await expect(bar).toHaveCount(1);
    await expect(bar).toContainText("rarecandyreserve.org/member/1");
    await bar.locator("button", { hasText: /visitors see it/ }).click();
    await page.waitForTimeout(900);
    const bodyText = await page.evaluate(() => document.body.innerText);
    expect(bodyText).toContain("this is the link to share");
    expect(bodyText).toContain("https://rarecandyreserve.org/member/1");
    await page.evaluate(() => window.DWC && DWC.closePagePreview && DWC.closePagePreview());
    expect(errors, errors.join(" | ")).toEqual([]);
  });

  test("member page (visitor): action buttons work — Message opens a window, Subscribe writes", async ({ page }) => {
    const writes = makeWrites();
    await installWorld(page, { device: VISITOR_DEVICE, writes });
    await gotoCommunity(page, "#/member/1");
    await page.waitForSelector(".dwc-myprofile", { timeout: 20000 });
    await expect(page.locator(".dwc-owner-viewbar")).toHaveCount(0);
    const msg = page.locator("button", { hasText: /^Message$|Message/ }).filter({ hasNotText: /Message Chris/ }).first();
    await expect(msg).toBeVisible({ timeout: 10000 });
    await msg.click();
    await page.waitForTimeout(800);
    const imOpen = await page.evaluate(() => !!document.querySelector("#dwc-imwins > *, .dwc-imwin, [id*='imwin']"));
    expect(imOpen, "Message must open an IM window").toBe(true);
    const sub = page.locator('[data-action-btn="subscribe"]').first();
    await expect(sub, "visitor must be offered a Subscribe button").toHaveCount(1);
    await sub.click();
    await page.waitForTimeout(700);
    const hit = writes.find((w) => w.method === "POST" && /\/follows$/.test(w.path));
    expect(hit, "Subscribe must POST /api/follows").toBeTruthy();
    expect(hit.body.follow_id).toBe(1);
    expect(hit.body.action).toBe("add");
  });

  test("member page: social order — posts above friends above comments above About", async ({ page }) => {
    const writes = makeWrites();
    await installWorld(page, { writes });
    await gotoCommunity(page, "#/member/1");
    await page.waitForSelector(".dwc-myprofile", { timeout: 20000 });
    await page.waitForTimeout(1500);
    const ys = await page.evaluate(() => {
      const y = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return Math.round(r.top + window.scrollY); };
      return { feed: y(".dwc-member-feed"), friends: y(".dwc-topfriends-box"), comments: y("#dwc-page-comments"), about: y(".dwc-about-card") };
    });
    expect(ys.feed, "member feed renders").not.toBeNull();
    expect(ys.friends, "Top Friends renders").not.toBeNull();
    expect(ys.comments, "page comments render").not.toBeNull();
    expect(ys.feed).toBeLessThan(ys.friends);
    expect(ys.friends).toBeLessThan(ys.comments);
    if (ys.about !== null) expect(ys.comments).toBeLessThan(ys.about);
  });

  test("editor: Simple/Advanced modes, preset gallery, drawer, preview, save, rollback presence", async ({ page }) => {
    const writes = makeWrites();
    const errors = watch(page);
    await installWorld(page, { writes });
    await gotoCommunity(page);
    await page.locator("button", { hasText: "Edit profile" }).first().click();
    await page.waitForSelector("#dwc-profile-form", { timeout: 20000 });
    // Mode bar: both modes offered, Simple is the default view.
    await expect(page.locator('.dwc-modebtn[data-mode="simple"]')).toHaveCount(1);
    await expect(page.locator('.dwc-modebtn[data-mode="advanced"]')).toHaveCount(1);
    // Preset gallery: exactly the 10 looks, each with a real card image.
    const cards = page.locator("#dwc-sec-gallery .dwc-gallery-card, #dwc-sec-gallery [class*='preset'], #dwc-sec-gallery figure, #dwc-sec-gallery li");
    const cardCount = await cards.count();
    expect(cardCount, "preset gallery should offer the 10 looks").toBeGreaterThanOrEqual(10);
    const galleryImgs = await page.locator("#dwc-sec-gallery img").count();
    expect(galleryImgs).toBeGreaterThanOrEqual(10);
    // Apply one look → the plain-words reset note must appear.
    const useBtn = page.locator("#dwc-sec-gallery button", { hasText: /Use this look/ }).first();
    await useBtn.click();
    await page.waitForTimeout(700);
    const noteText = await page.evaluate(() => document.body.innerText);
    expect(noteText).toContain("your words, links, posts and blocks stay");
    // Drawer: blocks listed with move controls.
    const drawer = page.locator("#dwc-sec-drawer");
    await expect(drawer).toHaveCount(1);
    const moveBtns = drawer.locator("button", { hasText: /Move (up|down)/ });
    expect(await moveBtns.count()).toBeGreaterThan(0);
    // Rollback is present and prominent in Simple mode.
    const rollback = page.locator("button", { hasText: /Undo last save|Rollback|roll back/i }).first();
    await expect(rollback).toHaveCount(1);
    // Advanced mode reveals the advanced groups.
    await page.locator('.dwc-modebtn[data-mode="advanced"]').click();
    await page.waitForTimeout(500);
    const advVisible = await page.evaluate(() => [...document.querySelectorAll("details.dwc-edit-cat.dwc-adv-only")].filter((d) => d.offsetParent !== null || getComputedStyle(d).display !== "none").length);
    expect(advVisible).toBeGreaterThan(3);
    await page.locator('.dwc-modebtn[data-mode="simple"]').click();
    // Preview renders the member page.
    const previewBtn = page.locator(".dwc-preview-page-btn").first();
    await previewBtn.click();
    await page.waitForTimeout(900);
    expect(await page.evaluate(() => !!document.querySelector(".dwc-fullpreview-page .dwc-myprofile, .dwc-fullpreview .dwc-myprofile"))).toBe(true);
    await page.evaluate(() => window.DWC && DWC.closePagePreview && DWC.closePagePreview());
    // Save reaches the API with a theme payload.
    const saveBtn = page.locator("button", { hasText: /Save profile/ }).first();
    await saveBtn.click();
    await page.waitForTimeout(900);
    const saveHit = writes.find((w) => w.method === "POST" && /\/profile$/.test(w.path));
    expect(saveHit, "Save must POST /api/profile").toBeTruthy();
    expect(errors, errors.join(" | ")).toEqual([]);
  });

  test("inbox: conversations render; opening one gives a working message box", async ({ page }) => {
    const writes = makeWrites();
    await installWorld(page, { writes });
    await gotoCommunity(page, "#/inbox");
    await page.waitForTimeout(1800);
    const text = await page.evaluate(() => document.body.innerText);
    expect(text).toContain("FixtureFriend");
    const convo = page.locator("button.dwc-linklike", { hasText: "FixtureFriend" }).first();
    await expect(convo, "the inbox must list the fixture conversation").toHaveCount(1);
    await convo.click();
    await page.waitForTimeout(900);
    const input = page.locator('#dwc-imwins input[name="body"], #dwc-imwins textarea[name="body"]').first();
    await expect(input, "opening a conversation must give a message box").toBeVisible({ timeout: 10000 });
    await input.fill("Sweep test message");
    const sendBtn = page.locator("#dwc-imwins button", { hasText: /Send/ }).first();
    if (await sendBtn.count()) await sendBtn.click();
    else await input.press("Enter");
    await page.waitForTimeout(800);
    expect(writes.some((w) => w.method === "POST" && /direct-messages|ephemeral/.test(w.path)), "sending a message must POST to the messages API").toBeTruthy();
  });

  test("market & flea: listings render and open; headlines open a thread; layouts and members render", async ({ page }) => {
    const writes = makeWrites();
    const errors = watch(page);
    await installWorld(page, { writes });
    await gotoCommunity(page, "#/market");
    await page.waitForTimeout(1800);
    expect(await page.evaluate(() => document.body.innerText)).toContain("Fixture market listing");
    const listing = page.locator('a[href^="#/listing/"]').first();
    await expect(listing, "market cards must link to their listing page").toHaveCount(1);
    await listing.click();
    await page.waitForTimeout(1200);
    expect(await page.evaluate(() => location.hash)).toContain("listing");
    await gotoCommunity(page, "#/headlines");
    await page.waitForTimeout(1500);
    const headlineCount = await page.evaluate(() => document.querySelectorAll("[class*='headline'], article").length);
    expect(headlineCount).toBeGreaterThan(0);
    await gotoCommunity(page, "#/layouts");
    await page.waitForTimeout(1500);
    const layoutCards = await page.evaluate(() => document.querySelectorAll("img, [class*='layout'], [class*='card']").length);
    expect(layoutCards).toBeGreaterThan(3);
    await gotoCommunity(page, "#/members");
    await page.waitForTimeout(1500);
    expect(await page.evaluate(() => document.body.innerText)).toContain("FixtureFriend");
    expect(errors, errors.join(" | ")).toEqual([]);
  });

  test("chat: messages render and sending reaches the API", async ({ page }) => {
    const writes = makeWrites();
    await installWorld(page, { writes });
    await gotoCommunity(page, "#/chat");
    await page.waitForTimeout(1800);
    expect(await page.evaluate(() => document.body.innerText)).toContain("Fixture chat");
    const input = page.locator('form [name="body"]').first();
    await expect(input, "chat view must offer a message box").toHaveCount(1);
    await input.fill("Sweep chat hello");
    const send = page.locator("form:has([name=\"body\"]) button[type='submit'], form:has([name=\"body\"]) button").filter({ hasText: /Send/ }).first();
    if (await send.count()) await send.click();
    else await input.press("Enter");
    await page.waitForTimeout(800);
    expect(writes.some((w) => w.method === "POST" && /\/chat/.test(w.path)), "chat send must POST /api/chat").toBeTruthy();
  });

  test("walker: street — every clickable gets a verdict", async ({ page }) => {
    test.setTimeout(300000);
    const writes = makeWrites();
    await installWorld(page, { writes });
    await gotoCommunity(page);
    const v = await walkSurface(page, { label: "street", writes, max: 200, url: "/community.html", skip: ["sign out", "delete", "block"] });
    expect(v.length).toBeGreaterThan(20);
  });

  test("walker: member page — every clickable gets a verdict", async ({ page }) => {
    test.setTimeout(300000);
    const writes = makeWrites();
    await installWorld(page, { writes });
    await gotoCommunity(page, "#/member/1");
    await page.waitForSelector(".dwc-myprofile", { timeout: 20000 });
    const v = await walkSurface(page, { label: "member-owner", writes, max: 200, url: "/community.html#/member/1", skip: ["sign out", "delete"] });
    expect(v.length).toBeGreaterThan(15);
  });
});

// ------------------------------------------------------------------
// Static surfaces — Music, Studio, Repo, Create, Nerd Hub, admin
// ------------------------------------------------------------------
test.describe("fixture: static surfaces", () => {
  test("music: featured songs render, play, and Add to my profile saves via /api/profile", async ({ page }) => {
    const writes = makeWrites();
    const errors = watch(page);
    await installWorld(page, { writes });
    await page.goto("/music.html");
    await page.waitForFunction(() => document.querySelectorAll("#featuredList > *").length > 0, null, { timeout: 20000 });
    const songs = await page.locator("#featuredList > *").count();
    expect(songs).toBeGreaterThan(3);
    // Radio truthfulness: fixture says off air, badge must say so.
    await expect(page.locator("#liveBadge, #liveBadgeText").first()).toContainText(/OFF AIR/i, { timeout: 10000 });
    // Add to my profile → the member's own profile save, carrying the track.
    const add = page.locator(".featured-add").first();
    await expect(add).toHaveCount(1);
    await add.click();
    await page.waitForTimeout(1000);
    const hit = writes.find((w) => w.method === "POST" && /\/profile$/.test(w.path) && JSON.stringify(w.body || {}).includes("music_file_url"));
    expect(hit, "Add to my profile must POST /api/profile with music_file_url").toBeTruthy();
    expect(errors, errors.join(" | ")).toEqual([]);
  });

  test("studio: transport, step toggle, and the share panel carries the song title", async ({ page }) => {
    const writes = makeWrites();
    const errors = watch(page);
    await installWorld(page, { writes });
    await page.goto("/vn-studio-v2.html");
    await page.waitForSelector("#playBtn", { timeout: 20000 });
    await page.locator("#songTitle").fill("Sweep Test Song");
    // Toggle a step cell: its state class/attribute must flip.
    const cell = page.locator("#tracks .steps .step").first();
    if (await cell.count()) {
      const before = await cell.evaluate((el) => el.className + "|" + (el.getAttribute("aria-pressed") || ""));
      await cell.click();
      await page.waitForTimeout(300);
      const after = await cell.evaluate((el) => el.className + "|" + (el.getAttribute("aria-pressed") || ""));
      expect(after, "clicking a step must toggle it").not.toBe(before);
    }
    await page.locator("#playBtn").click();
    // Playing flips the button to Pause and lights the current step.
    await expect(page.locator("#playBtn")).toContainText("Pause", { timeout: 8000 });
    await page.waitForSelector(".step.playing", { timeout: 8000 });
    await page.locator("#stopBtn").click();
    await expect(page.locator("#playBtn")).toContainText("Play", { timeout: 8000 });
    // Share panel: opens, and its text carries the typed title.
    await page.locator("#shareBtn").click();
    await expect(page.locator("#shareOverlay")).toBeVisible({ timeout: 10000 });
    await expect(page.locator("#shareText")).toHaveValue(/Sweep Test Song/);
    await expect(page.locator("#shareText")).toHaveValue(/VN-StudioV2/);
    expect(errors, errors.join(" | ")).toEqual([]);
  });

  test("repo: storage page renders its meter and file area", async ({ page }) => {
    const writes = makeWrites();
    const errors = watch(page);
    await installWorld(page, { writes });
    await page.goto("/repo.html");
    await page.waitForTimeout(2500);
    const rootText = await page.locator("#repoRoot").textContent().catch(() => "");
    expect((rootText || "").trim().length, "Repo root must render content").toBeGreaterThan(0);
    expect(errors, errors.join(" | ")).toEqual([]);
  });

  test("create + nerd hub: load clean with their key surfaces present", async ({ page }) => {
    const writes = makeWrites();
    const errors = watch(page);
    await installWorld(page, { writes });
    await page.goto("/create.html");
    await page.waitForTimeout(2500);
    expect(await page.evaluate(() => document.body.innerText.length)).toBeGreaterThan(200);
    await page.goto("/nerd.html");
    await page.waitForTimeout(1500);
    expect(await page.evaluate(() => document.body.innerText.length)).toBeGreaterThan(200);
    expect(errors, errors.join(" | ")).toEqual([]);
  });

  test("admin-listings (fixture): listings load and Mark sold reaches the API", async ({ page }) => {
    const writes = makeWrites();
    await installWorld(page, { writes });
    page.on("dialog", (d) => d.accept());
    await page.goto("/admin-listings.html");
    await page.waitForTimeout(2500);
    const text = await page.evaluate(() => document.body.innerText);
    expect(text).toContain("Buster Sword");
    // Open the first listing's editor, then use Mark sold.
    await page.waitForSelector("#ed-list .card", { timeout: 15000 });
    await page.locator("#ed-list button", { hasText: /^Edit$/ }).first().click();
    // Ensure the form passes the editor's own validation (id pattern,
    // name, price) — a validation stop is correct behaviour, but the
    // sweep needs the save WRITE exercised, so repair invalid fields.
    await page.evaluate(() => {
      const idEl = document.getElementById("ed-f-id");
      const nameEl = document.getElementById("ed-f-name");
      const priceEl = document.getElementById("ed-f-price");
      if (idEl && !/^[a-z0-9-]{3,60}$/.test(idEl.value.trim().toLowerCase())) idEl.value = "sweep-listing-1";
      if (nameEl && nameEl.value.trim().length < 3) nameEl.value = "Sweep Listing One";
      if (priceEl && !(parseFloat(priceEl.value) > 0)) priceEl.value = "9.99";
    });
    // Mirror-only repair: local listings carry relative photo paths;
    // the editor absolutises them against the page origin and its URL
    // check requires https:// — the local mirror is http, so swap in
    // an https photo URL (a normal operator action) before saving.
    await page.evaluate(() => {
      if (typeof window.edPhotoUrl === "function") {
        for (let i = 0; i < 8; i++) {
          try { window.edPhotoUrl(i, i === 0 ? "https://rarecandyreserve.org/images/sweep-listing.jpg" : ""); } catch {}
        }
      }
    });
    const soldBtn = page.locator("#ed-sold-btn");
    await expect(soldBtn, "the listing editor must offer the Mark sold toggle").toHaveCount(1, { timeout: 10000 });
    await soldBtn.click();
    await page.waitForTimeout(400);
    // The toggle only marks the form — Save listing is the write.
    await page.locator('button[onclick="edSave()"]').click();
    await page.waitForTimeout(900);
    expect(writes.some((w) => w.method === "POST" && /\/shop-listings/.test(w.path)), "saving a sold-marked listing must POST /api/shop-listings").toBeTruthy();
  });

  test("walker: music + studio + repo verdicts", async ({ page }) => {
    test.setTimeout(300000);
    const writes = makeWrites();
    await installWorld(page, { writes });
    await page.goto("/music.html");
    await page.waitForTimeout(2500);
    const v1 = await walkSurface(page, { label: "music", writes, max: 150, url: "/music.html", skip: ["add to my profile"] });
    expect(v1.length).toBeGreaterThan(10);
    await page.goto("/vn-studio-v2.html");
    await page.waitForTimeout(1500);
    const v2 = await walkSurface(page, { label: "studio", writes, max: 150, url: "/vn-studio-v2.html" });
    expect(v2.length).toBeGreaterThan(10);
  });
});

// ------------------------------------------------------------------
// Every page loads — the long tail. One test, full inventory: any
// page that throws a page error is named in the failure message.
// ------------------------------------------------------------------
const ALL_PAGES = [
  "/", "/about.html", "/admin-listings.html", "/alerts.html", "/businesses-we-support.html",
  "/card-generator.html", "/chart-prices.html", "/checkout-options.html", "/collection.html",
  "/community.html", "/console.html", "/contact.html", "/create.html", "/custom-prints.html",
  "/dj-console.html", "/dj-lite.html", "/donate.html", "/filters.html", "/forgot-password.html",
  "/game-maker.html", "/layouts.html", "/link-device.html", "/mental-health-tool.html",
  "/merch.html", "/merch-amanita-muscaria.html", "/merch-baba-yaga.html", "/merch-baba-yaga-sweatshirt.html",
  "/merch-black-scarab.html", "/merch-blue-mana-tree.html", "/merch-i-like-you-better.html",
  "/merch-luna-moth-moon-phases.html", "/merch-shouldnt-i-be-happy-again.html",
  "/merch-steady-heart-gradient-band.html", "/merch-steady-wave-records.html", "/music.html",
  "/nerd.html", "/oracle.html", "/pixel-art.html", "/play-game.html", "/podcast.html",
  "/profile-studio.html", "/radio.html", "/repo.html", "/shop.html", "/tos.html",
  "/unsubscribe.html", "/vicinova-editor.html", "/vn-studio-v2.html", "/admin-app/index.html",
];

test.describe("fixture: every page loads", () => {
  test("all pages: no page errors, sane titles, interactive inventory recorded", async ({ page }) => {
    test.setTimeout(300000);
    const writes = makeWrites();
    await installWorld(page, { writes });
    const inventory = [];
    const bad = [];
    const ctx = page.context();
    for (const p of ALL_PAGES) {
      const pg = await ctx.newPage();
      await installWorld(pg, { writes });
      const errors = watch(pg);
      try {
        await pg.goto(p, { waitUntil: "domcontentloaded", timeout: 30000 });
        await pg.waitForTimeout(900);
        const info = await pg.evaluate(() => ({
          title: document.title || "",
          text: (document.body ? document.body.innerText.length : 0),
          clickables: document.querySelectorAll('a[href], button, input, select, textarea, [role="button"], [onclick], summary').length,
        }));
        inventory.push({ page: p, ...info, errors: [...errors] });
        if (errors.length) bad.push(p + " → " + errors.join(" | "));
      } catch (e) {
        inventory.push({ page: p, title: "", text: 0, clickables: 0, errors: ["goto: " + String(e.message || e).slice(0, 120)] });
        bad.push(p + " → goto failed");
      }
      await pg.close().catch(() => {});
    }
    writeFileSync("sweep-out/pages.json", JSON.stringify(inventory, null, 1));
    expect(bad, "pages with errors:\n" + bad.join("\n")).toEqual([]);
  });
});

// ------------------------------------------------------------------
// LIVE READ-ONLY PASS — production. Only runs with SWEEP_LIVE=1.
// No mutating clicks: non-GET /api requests from the page itself are
// aborted and recorded; checkout verification stops at the PayPal
// handoff (config + rendered containers only).
// ------------------------------------------------------------------
const LIVE = "https://rarecandyreserve.org";
test.describe("live read-only (SWEEP_LIVE=1)", () => {
  test.skip(process.env.SWEEP_LIVE !== "1", "live pass only runs with SWEEP_LIVE=1");
  test.use({ baseURL: LIVE });

  async function liveGuard(page, blocked) {
    await page.route("**/*", async (route) => {
      const req = route.request();
      if (req.url().includes("rarecandyreserve.org/api/") && req.method() !== "GET") {
        blocked.push({ method: req.method(), url: req.url() });
        return route.abort();
      }
      return route.continue();
    });
  }

  test("live: key pages render their defining elements", async ({ page }) => {
    const blocked = [];
    await liveGuard(page, blocked);
    await page.goto(LIVE + "/");
    await expect(page).toHaveTitle(/Rare Candy Reserve/);
    await page.goto(LIVE + "/shop.html");
    await page.waitForFunction(() => document.querySelectorAll("#productGrid > *, #catalogGrid > *").length > 0, null, { timeout: 30000 });
    await page.goto(LIVE + "/music.html");
    await page.waitForFunction(() => document.querySelectorAll("#featuredList > *").length > 0, null, { timeout: 30000 });
    await page.goto(LIVE + "/member/1");
    await page.waitForFunction(() => location.hash.includes("member/1"), null, { timeout: 30000 });
    await page.waitForSelector(".dwc-myprofile", { timeout: 30000 });
    const bar = await page.evaluate(() => !!document.querySelector(".dwc-owner-viewbar"));
    expect(typeof bar).toBe("boolean"); // owner bar only exists signed-in; guests must still get the page
    expect(blocked.filter((b) => !b.url.includes("presence")), "no unexpected write attempts were needed to render").toEqual([]);
  });

  test("live checkout: classic PayPal form renders on production (the working path)", async ({ page }) => {
    const blocked = [];
    await liveGuard(page, blocked);
    await page.goto(LIVE + "/shop.html");
    await page.waitForFunction(() => document.querySelectorAll("button[onclick^=\"addCatalogToCart\"], button[onclick^=\"addToCart\"]").length > 0, null, { timeout: 30000 });
    await page.locator("button[onclick^=\"addCatalogToCart\"]:not([disabled]), button[onclick^=\"addToCart\"]:not([disabled])").first().click();
    await page.evaluate(() => window.openCart && window.openCart());
    const form = page.locator('#paypalCartBox form[action="https://www.paypal.com/cgi-bin/webscr"]');
    await expect(form).toHaveCount(1);
    const business = await form.evaluate((f) => (f.querySelector('input[name="business"]') || {}).value || "");
    expect(business).toBe("7acrewoodnursery@gmail.com");
  });

  test("KNOWN-DEFECT live: Smart Buttons render on production (fix staged, awaiting merge)", async ({ page, request }) => {
    // Pinned as an EXPECTED failure until the staged fix (client ID
    // served from /api/paypal-config, populated from the Cloudflare
    // env) merges to main. The day this starts passing, remove the
    // test.fail() pin — the defect is then closed on production.
    test.fail(true, "Smart Buttons inert on production: site.js PAYPAL_CLIENT_ID blank and /api/paypal-config not yet live. Fix is staged + fixture-verified; merge to main closes this.");
    const cfg = await request.get(LIVE + "/api/paypal-config").catch(() => null);
    let clientId = "";
    if (cfg && cfg.ok()) { const j = await cfg.json().catch(() => null); clientId = (j && j.client_id) || ""; }
    expect(clientId.length, "production /api/paypal-config must serve the PayPal client ID").toBeGreaterThan(0);
    const blocked = [];
    await liveGuard(page, blocked);
    await page.goto(LIVE + "/shop.html");
    await page.waitForFunction(() => document.querySelectorAll("button[onclick^=\"addCatalogToCart\"], button[onclick^=\"addToCart\"]").length > 0, null, { timeout: 30000 });
    await page.locator("button[onclick^=\"addCatalogToCart\"]:not([disabled]), button[onclick^=\"addToCart\"]:not([disabled])").first().click();
    await page.evaluate(() => window.openCart && window.openCart());
    await page.waitForTimeout(2500);
    const buttons = await page.evaluate(() => {
      const host = document.getElementById("paypalSmartButtons");
      return host ? host.querySelectorAll("iframe, button").length : -1;
    });
    expect(buttons, "Smart Buttons host must contain a rendered button on production").toBeGreaterThan(0);
  });
});
