// Bot check — Dec 20, 2026 layout work (Chris):
//  A. The Layout Library is its OWN page (#/layouts, doorway at
//     layouts.html): Wix-style big visual cards, grouped by kind,
//     search + kind chips. One big card per row on mobile (no
//     overlap), several across on desktop, tall previews — not the
//     old 160px cramped minis.
//  B. Preview = your own page wearing the look, scroll-only, with
//     NO Save button inside the preview.
//  C. Apply ("Use this look" AND the store's storeApply, incl. a
//     priced layout) stages the look and fires ZERO POSTs — no
//     forced save, no forced purchase. Saving stays a choice.
//  D. Edit Profile: the layout picker no longer sits on top; the
//     premade section is one expandable with a button to the Library.
// Runs against the exact staging tree served locally (serve.mjs)
// with a fake signed-in member; /api/profile + /api/lucre are
// stubbed at the route layer and every POST is counted.
import { chromium } from "/home/hatch/workspace/puck-editor/node_modules/playwright/index.mjs";
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";

const BASE = "http://127.0.0.1:8788";
const STREAM = "https://radio.rarecandyreserve.org/vitanova";
const SHOTS = new URL("./screenshots/", import.meta.url).pathname;
mkdirSync(SHOTS, { recursive: true });

const FAKE = {
  id: 999, username: "testmember", chat_name: "Test Member", bio: "",
  occupation: "", payout_method: "", payout_handle: "",
  profile_theme: "{}", layout_preset: "", layout_css: "",
  top_friend_ids: [], avatar_url: "", age_verified: false,
  is_operator: false, website_mode: false, has_password: true,
};

const server = spawn("node", ["serve.mjs"], { cwd: new URL(".", import.meta.url).pathname, stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1200));

let failures = 0;
function check(name, ok, extra) {
  console.log((ok ? "PASS " : "FAIL ") + name + (extra ? " — " + extra : ""));
  if (!ok) failures++;
}

const browser = await chromium.launch({
  executablePath: process.env.HOME + "/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome",
  args: ["--no-sandbox"],
});

const MEMBER123 = {
  id: 123, username: "samplepage", chat_name: "Sample Page", bio: "A page for the button checks.", occupation: "",
  avatar_url: "", profile_theme: "{}", layout_css: "", layout_preset: "", top_friends: [], top_friend_ids: [],
  is_mine: false, is_friend: false, is_favorite: false, is_following: false, is_blocked: false,
  my_groups: [], profile_buttons: null, my_links: [], badges: [], age_verified: false, is_operator: false, website_mode: false,
};

async function newPage(viewport, profileOverride) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  const counters = { profilePosts: 0, lucrePosts: 0, followPosts: 0, dmPosts: [] };
  const memberState = { following: false, blocked: false };
  page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("ERR_CONNECTION_REFUSED")) errors.push("console: " + m.text()); });
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  await page.addInitScript(() => { try { localStorage.setItem("dwc-device-id", "test-device-1"); } catch (e) {} });
  await page.route("**/*", async (route) => {
    const req = route.request();
    const url = req.url();
    if (url.startsWith(BASE)) {
      const u = new URL(url);
      if (u.pathname === "/api/profile") {
        if (req.method() === "POST") { counters.profilePosts++; return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) }); }
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(profileOverride === null ? { profile: null } : { profile: profileOverride || FAKE }) });
      }
      if (u.pathname === "/api/lucre") {
        if (req.method() === "POST") { counters.lucrePosts++; return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, balance: 100, owned: [] }) }); }
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, balance: 100, ledger: [], checkin: null, owned: [] }) });
      }
      if (u.pathname === "/api/members/123") {
        const m = Object.assign({}, MEMBER123, { is_following: memberState.following, is_blocked: memberState.blocked });
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ member: m }) });
      }
      if (u.pathname === "/api/follows" && req.method() === "POST") {
        counters.followPosts++;
        let act = "";
        try { act = JSON.parse(req.postData() || "{}").action || ""; } catch (e) {}
        memberState.following = act === "add";
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, is_following: memberState.following }) });
      }
      if (u.pathname === "/api/direct-messages" && req.method() === "POST") {
        let body = {};
        try { body = JSON.parse(req.postData() || "{}"); } catch (e) {}
        counters.dmPosts.push(body);
        if (body.action === "block") memberState.blocked = true;
        if (body.action === "unblock") memberState.blocked = false;
        return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, blocked: memberState.blocked }) });
      }
      return route.continue();
    }
    if (url === STREAM) return route.fulfill({ status: 200, contentType: "audio/mpeg", body: "" });
    const type = req.resourceType();
    const ct = type === "stylesheet" ? "text/css" : type === "script" ? "text/javascript" : type === "image" ? "image/png" : "text/plain";
    return route.fulfill({ status: 200, contentType: ct, body: "" });
  });
  return { page, errors, counters };
}

async function runLibrary(name, viewport) {
  const { page, errors, counters } = await newPage(viewport);
  await page.goto(BASE + "/community.html#/layouts", { waitUntil: "load" });
  await page.waitForSelector(".dwc-lib-card", { timeout: 20000 });
  await page.waitForTimeout(400);

  const cardCount = await page.locator(".dwc-lib-card").count();
  check(name + ": library shows the whole library (20+ cards)", cardCount >= 20, cardCount + " cards");
  const groupHeads = await page.locator(".dwc-lib-group > h3").allTextContents();
  check(name + ": library grouped by kind", groupHeads.some((t) => t.includes("Quick looks")) && groupHeads.some((t) => t.includes("Free layouts")), groupHeads.join(" | ").slice(0, 110));

  const cards = page.locator(".dwc-lib-card");
  const b1 = await cards.nth(0).boundingBox();
  const b2 = await cards.nth(1).boundingBox();
  const frameH = await page.locator(".dwc-lib-card .dwc-lib-frame").first().evaluate((el) => el.getBoundingClientRect().height);
  if (viewport.width < 500) {
    check(name + ": mobile — one big card per row, no overlap", !!b1 && !!b2 && b2.y >= b1.y + b1.height - 2, b1 && b2 ? "card2 y=" + Math.round(b2.y) + " card1 bottom=" + Math.round(b1.y + b1.height) : "no boxes");
    check(name + ": mobile — template frame tall", frameH >= 360, Math.round(frameH) + "px tall");
  } else {
    check(name + ": desktop — several cards across", !!b1 && !!b2 && Math.abs(b2.y - b1.y) < 4 && b1.width >= 320, b1 ? Math.round(b1.width) + "px wide cards" : "no boxes");
    check(name + ": desktop — template frame tall", frameH >= 400, Math.round(frameH) + "px tall");
  }
  // The card holds the ENTIRE template, scrollable (Dec 20 — Chris):
  // the frame's content must be much taller than the frame, and the
  // full section stack must be in there (head → guestbook → end mark).
  const frameInfo = await page.locator(".dwc-lib-card .dwc-lib-frame").first().evaluate((el) => ({ sh: el.scrollHeight, ch: el.clientHeight, text: el.innerText }));
  check(name + ": card frame scrolls through the whole template", frameInfo.sh > frameInfo.ch + 60, "content " + frameInfo.sh + "px in a " + frameInfo.ch + "px frame");
  check(name + ": card shows the full section stack", frameInfo.text.includes("Top Friends") && frameInfo.text.includes("Guestbook") && frameInfo.text.includes("end of the template"), frameInfo.text.slice(0, 60).replace(/\n/g, " "));
  // hide_sections is honored in the card: Rainy Night hides Top
  // Friends + links, so its card must NOT show a Top Friends section.
  const rainyText = await page.locator(".dwc-lib-card", { hasText: "Rainy Night" }).first().locator(".dwc-lib-frame").innerText();
  check(name + ": hidden sections stay hidden in the card (Rainy Night)", !rainyText.includes("Top Friends"), rainyText.slice(0, 50).replace(/\n/g, " "));
  await page.locator(".dwc-lib").scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.screenshot({ path: SHOTS + "layout-library-" + name + ".png" });
  check(name + ": hub nav has a Layouts pill", (await page.locator(".dwc-pill", { hasText: "Layouts" }).count()) >= 1);

  // Search filter: "arcade" leaves only matching cards visible.
  await page.fill("#dwc-lib-search", "arcade");
  await page.waitForTimeout(250);
  const visNames = await page.locator(".dwc-lib-card:visible").evaluateAll((els) => els.map((e) => e.getAttribute("data-lib-name") || ""));
  check(name + ": search filters to matching layouts", visNames.length >= 1 && visNames.every((n) => n.includes("arcade")), visNames.length + " visible");
  await page.fill("#dwc-lib-search", "");
  await page.waitForTimeout(250);
  // Kind chip: Lucre only.
  await page.locator("[data-libchip='lucre']").click();
  await page.waitForTimeout(250);
  const visGroups = await page.locator(".dwc-lib-card:visible").evaluateAll((els) => els.map((e) => e.getAttribute("data-lib-group") || ""));
  check(name + ": Lucre chip filters to Lucre layouts", visGroups.length >= 1 && visGroups.every((g) => g === "lucre"), visGroups.length + " visible");
  await page.locator("[data-libchip='all']").click();
  await page.waitForTimeout(250);
  // Elegant & sleek chip: style filter over name + tag (Dec 20 set).
  await page.locator("[data-libchip='elegant']").click();
  await page.waitForTimeout(250);
  const elNames = await page.locator(".dwc-lib-card:visible").evaluateAll((els) => els.map((e) => e.getAttribute("data-lib-name") || ""));
  check(name + ": Elegant & sleek chip shows only elegant/sleek layouts", elNames.length >= 8 && elNames.every((n) => /elegant|sleek/.test(n)), elNames.length + " visible");
  check(name + ": new Ivory & Gold layout is in the library", elNames.some((n) => n.includes("ivory")), elNames.slice(0, 4).join(" | "));
  await page.locator(".dwc-lib").scrollIntoViewIfNeeded();
  await page.screenshot({ path: SHOTS + "layout-elegant-" + name + ".png" });
  await page.locator("[data-libchip='all']").click();
  await page.waitForTimeout(250);

  // Preview on my page — scroll-only, no Save inside.
  await page.locator(".dwc-lib-card button", { hasText: "Preview on my page" }).first().click();
  await page.waitForSelector("#dwc-style-preview-host button", { timeout: 15000 });
  const hostText = await page.locator("#dwc-style-preview-host").innerText();
  check(name + ": preview offers Use this look", hostText.includes("Use this look"));
  check(name + ": preview has no Save button (scroll-only)", (await page.locator("#dwc-style-preview-host button", { hasText: "Save" }).count()) === 0);
  await page.locator("#dwc-style-preview-host").scrollIntoViewIfNeeded();
  await page.screenshot({ path: SHOTS + "layout-preview-" + name + ".png" });

  // Use this look — stages only, zero POSTs.
  await page.locator("#dwc-style-preview-host button", { hasText: "Use this look" }).click();
  await page.waitForTimeout(700);
  check(name + ": Use this look fired no profile save", counters.profilePosts === 0, counters.profilePosts + " POSTs");
  check(name + ": Use this look fired no Lucre purchase", counters.lucrePosts === 0, counters.lucrePosts + " POSTs");
  check(name + ": try banner shows (staged, save optional)", await page.locator("#dwc-try-banner").isVisible());
  check(name + ": unsaved-changes note shows (not saved)", await page.locator("#dwc-unsaved-note").isVisible());

  // storeApply on a priced layout — still zero POSTs.
  await page.evaluate(() => window.DWC.storeApply("store:neon-rain"));
  await page.waitForTimeout(700);
  check(name + ": storeApply (priced) fired no profile save", counters.profilePosts === 0, counters.profilePosts + " POSTs");
  check(name + ": storeApply (priced) fired no Lucre purchase", counters.lucrePosts === 0, counters.lucrePosts + " POSTs");
  const banner = await page.locator("#dwc-try-banner-text").innerText().catch(() => "");
  check(name + ": storeApply staged with save-optional banner", banner.includes("hit Save to keep it"), banner.slice(0, 80));
  check(name + ": banner says you're in the editor", banner.includes("You're in the editor"), banner.slice(0, 60));

  // "Use this layout" on a Library card — the Wix flow (Dec 20):
  // applies the layout AND lands you in the editor, still zero POSTs.
  await page.goto(BASE + "/community.html#/layouts", { waitUntil: "load" });
  await page.waitForSelector(".dwc-lib-card", { timeout: 20000 });
  await page.locator(".dwc-lib-card button", { hasText: "Use this layout" }).first().click();
  await page.waitForSelector("#dwc-account form", { timeout: 15000 });
  await page.waitForTimeout(500);
  check(name + ": Use this layout lands in the editor", (await page.locator("#dwc-account form").count()) >= 1);
  check(name + ": Use this layout fired no profile save", counters.profilePosts === 0, counters.profilePosts + " POSTs");
  check(name + ": Use this layout fired no Lucre purchase", counters.lucrePosts === 0, counters.lucrePosts + " POSTs");

  // Themed set 2 (Dec 20): goth, celtic, gamer, neon retro, vaporwave,
  // landscapes — and the landscape + soundscape bundles.
  await page.goto(BASE + "/community.html#/layouts", { waitUntil: "load" });
  await page.waitForSelector(".dwc-lib-card", { timeout: 20000 });
  const allNames = await page.locator(".dwc-lib-card").evaluateAll((els) => els.map((e) => e.getAttribute("data-lib-name") || ""));
  const wanted = ["gothic rose", "celtic mist", "respawn", "neon grid", "vapor mall", "rainy forest", "firefly meadow", "mountain dawn"];
  check(name + ": themed set 2 all present", wanted.every((w) => allNames.some((n) => n.includes(w))), allNames.length + " cards total");
  const scGroupNames = await page.locator(".dwc-lib-group", { hasText: "Soundscape presets" }).first().locator(".dwc-lib-card").evaluateAll((els) => els.map((e) => e.getAttribute("data-lib-name") || ""));
  check(name + ": Rainy Forest + Firefly Meadow sit in the Soundscape group", scGroupNames.some((n) => n.includes("rainy forest")) && scGroupNames.some((n) => n.includes("firefly meadow")), scGroupNames.length + " soundscape cards");
  // Bundle staging: Rainy Forest brings the rain sound INTO the
  // editor's own "What plays on my page" select — the member can
  // keep it, change it, or pick "Nothing". Still zero POSTs.
  const forestCard = page.locator(".dwc-lib-card", { hasText: "Rainy Forest" }).first();
  await forestCard.locator("button", { hasText: "Use this layout" }).click();
  await page.waitForSelector("#dwc-account form", { timeout: 15000 });
  await page.waitForTimeout(500);
  const scVal = await page.locator('select[name="theme_soundscape"]').inputValue().catch(() => "(missing)");
  check(name + ": Rainy Forest stages the rain soundscape in the editor", scVal === "rain", "select=" + scVal);
  const scOpts = await page.locator('select[name="theme_soundscape"] option').evaluateAll((els) => els.map((e) => e.value));
  check(name + ": member can turn the sound off (Nothing option)", scOpts.includes(""), scOpts.slice(0, 4).join(","));
  const banner2 = await page.locator("#dwc-try-banner-text").innerText().catch(() => "");
  check(name + ": banner explains the sound is the member's choice", banner2.includes("What plays on my page"), banner2.slice(-90));
  check(name + ": bundle staging fired no profile save", counters.profilePosts === 0, counters.profilePosts + " POSTs");
  check(name + ": bundle staging fired no Lucre purchase", counters.lucrePosts === 0, counters.lucrePosts + " POSTs");

  check(name + ": no console/page errors", errors.length === 0, errors.slice(0, 3).join(" ;; "));
  await page.close();
}

async function runEditor(name, viewport) {
  const { page, errors } = await newPage(viewport);
  await page.goto(BASE + "/community.html", { waitUntil: "load" });
  await page.getByRole("button", { name: "Edit profile" }).first().click();
  await page.waitForSelector("#dwc-account form", { timeout: 15000 });
  await page.waitForSelector("#dwc-sec-taffy", { state: "attached", timeout: 15000 });
  check(name + ": old Style ideas strip is gone", (await page.locator('section[aria-label="Style ideas"]').count()) === 0);
  await page.locator('summary[data-sum="layouts"]').click();
  const premade = page.locator("#dwc-sec-taffy details", { hasText: "Open to look at premade layouts" }).first();
  await premade.locator("summary").click();
  check(name + ": premade section links to the Library", (await premade.locator("button", { hasText: "Open the Layout Library" }).count()) === 1);
  check(name + ": no minis crammed in the editor", (await premade.locator(".dwc-layout-mini").count()) === 0);
  await premade.locator("button", { hasText: "Open the Layout Library" }).click();
  await page.waitForSelector(".dwc-lib-card", { timeout: 15000 });
  check(name + ": Library button lands on the Library page", page.url().includes("#/layouts"));
  check(name + ": editor flow — no console/page errors", errors.length === 0, errors.slice(0, 3).join(" ;; "));
  await page.close();
}

async function runDoorway() {
  const { page } = await newPage({ width: 1280, height: 800 });
  await page.goto(BASE + "/layouts.html", { waitUntil: "load" });
  await page.waitForSelector(".dwc-lib-card", { timeout: 20000 });
  check("doorway: layouts.html lands on the Library", page.url().includes("community.html#/layouts"));
  await page.close();
}

// Designer gate (Dec 20, 2026 — Chris): the drag-and-drop designer
// is operator-only. Members never see its buttons, and the #/design
// route itself shows them the simple path instead — the Puck bundle
// must not even load. The operator still gets in.
async function runDesignerGate() {
  const { page } = await newPage({ width: 1440, height: 900 });
  await page.goto(BASE + "/community.html", { waitUntil: "load" });
  await page.getByRole("button", { name: "Edit profile" }).first().click();
  await page.waitForSelector("#dwc-account form", { timeout: 15000 });
  check("gate: member Edit Profile has no designer button", (await page.locator('button[onclick*="designOpenEditor"]').count()) === 0);
  const formText = await page.locator("#dwc-account").innerText();
  check("gate: member sees the simple-path pointer instead", formText.includes("Want a new look?"), formText.slice(0, 60).replace(/\n/g, " "));
  await page.goto(BASE + "/community.html#/design", { waitUntil: "load" });
  await page.waitForTimeout(1500);
  const gateText = await page.locator("#dwc-view").innerText().catch(() => "");
  check("gate: member at #/design gets the switched-off card", gateText.includes("switched off"), gateText.slice(0, 60).replace(/\n/g, " "));
  check("gate: Puck bundle never loaded for the member", await page.evaluate(() => typeof window.PuckEditor === "undefined"));
  await page.locator("#dwc-view").screenshot({ path: SHOTS + "designer-gate-member.png" });
  await page.close();

  const op = await newPage({ width: 1440, height: 900 }, Object.assign({}, FAKE, { is_operator: true, role: "operator" }));
  await op.page.goto(BASE + "/community.html#/design", { waitUntil: "load" });
  await op.page.waitForTimeout(3000);
  const opText = await op.page.locator("#dwc-view").innerText().catch(() => "");
  check("gate: operator is NOT shown the switched-off card", !opText.includes("switched off"), opText.slice(0, 60).replace(/\n/g, " "));
  await op.page.close();
}

// The four standard buttons (Dec 20, 2026 — Chris): every member
// page opens with Add me · Subscribe · Message · Block, in that
// order; Favorite/Group are opt-in extras, absent by default.
// Subscribe is the free follow toggle wired to /api/follows; Block
// opens a panel with Block + Block and report, wired to the inbox's
// block endpoint.
async function runButtons() {
  const { page, errors, counters } = await newPage({ width: 1440, height: 900 });
  await page.goto(BASE + "/community.html#/member/123", { waitUntil: "load" });
  await page.waitForSelector("[data-action-btn]", { timeout: 20000 });
  const keys = await page.locator("#dwc-action-buttons [data-action-btn]").evaluateAll((els) => els.map((e) => e.getAttribute("data-action-btn")));
  const avatarSrc = await page.locator(".dwc-mypage-head img.dwc-avatar, .dwc-page-head img.dwc-avatar, img.dwc-avatar").first().getAttribute("src");
  check("buttons: no-photo members wear the hang-in-there poster", !!avatarSrc && avatarSrc.includes("hang-in-there"), String(avatarSrc));
  check("buttons: the standard four, in order", JSON.stringify(keys) === JSON.stringify(["add", "subscribe", "message", "block"]), keys.join(","));
  check("buttons: Favorite/Group absent by default", !keys.includes("favorite") && !keys.includes("group"), keys.join(","));
  await page.locator(".dwc-connect-card").scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.screenshot({ path: SHOTS + "four-buttons.png" });
  // Subscribe toggles through the real endpoint.
  await page.locator('[data-action-btn="subscribe"]').click();
  await page.waitForTimeout(800);
  check("buttons: Subscribe fired one follow POST", counters.followPosts === 1, counters.followPosts + " POSTs");
  const subText = await page.locator('[data-action-btn="subscribe"]').innerText();
  check("buttons: Subscribe shows Subscribed after following", subText.includes("Subscribed"), subText);
  // Block opens its panel with the report option inside.
  await page.locator('[data-action-btn="block"]').click();
  await page.waitForTimeout(400);
  const panelText = await page.locator("#dwc-group-picker").innerText();
  check("buttons: Block panel offers Block and report", panelText.includes("Block and report"), panelText.slice(0, 60).replace(/\n/g, " "));
  await page.locator("#dwc-group-picker button", { hasText: "Block and report" }).click();
  await page.waitForTimeout(300);
  await page.keyboard.press("Escape");
  const blockCall = counters.dmPosts.find((b) => b.action === "block");
  check("buttons: Block fired the inbox block endpoint", !!blockCall && blockCall.to === 123, JSON.stringify(counters.dmPosts).slice(0, 80));
  check("buttons: no console/page errors", errors.length === 0, errors.slice(0, 3).join(" ;; "));
  await page.close();
}

// Page types (Dec 20, 2026 — Chris): signup opens with "What type
// of page do you want to build?"; the pick rides the form; in Edit
// Profile the type shows its few-months change lock honestly.
async function runPageTypes() {
  // Guest: the question is the first thing on the signup form.
  const g = await newPage({ width: 1440, height: 900 }, null);
  await g.page.goto(BASE + "/community.html", { waitUntil: "load" });
  await g.page.waitForTimeout(600);
  await g.page.evaluate(() => window.DWC.openSignup());
  await g.page.waitForSelector(".dwc-pagetype-pick", { timeout: 20000 });
  const q = await g.page.locator(".dwc-pagetype-pick h4").innerText();
  check("pagetype: signup opens with the type question", q.includes("What type of page do you want to build?"), q);
  const pillCount = await g.page.locator(".dwc-pagetype-pill").count();
  check("pagetype: three type choices", pillCount === 3, pillCount + " pills");
  await g.page.locator('[data-pagetype="creator"]').click();
  const pickVal = await g.page.locator('[name="page_type_pick"]').inputValue();
  check("pagetype: picking Creator sets the form pick", pickVal === "creator", pickVal);
  const desc = await g.page.locator("#dwc-pagetype-desc").innerText();
  check("pagetype: the pick explains itself", desc.includes("free unless YOU set a fee"), desc.slice(0, 60));
  check("pagetype: guest flow error-free", g.errors.length === 0, g.errors.slice(0, 3).join(" ;; "));
  await g.page.close();

  // Member whose type was just set: Edit Profile shows the lock.
  const themed = Object.assign({}, FAKE, { profile_theme: JSON.stringify({ page_type: "creator", page_type_set_at: Date.now() }) });
  const m = await newPage({ width: 1440, height: 900 }, themed);
  await m.page.goto(BASE + "/community.html", { waitUntil: "load" });
  await m.page.waitForTimeout(600);
  await m.page.evaluate(() => window.DWC.editProfile());
  await m.page.waitForSelector("#dwc-pagetype-picker", { timeout: 20000 });
  const lockText = await m.page.locator("#dwc-pagetype-picker").innerText();
  check("pagetype: editor shows the change lock", lockText.includes("locked until"), lockText.slice(0, 80).replace(/\n/g, " "));
  const shopDisabled = await m.page.locator('[data-pagetype="shop"]').isDisabled();
  check("pagetype: other types are disabled during the lock", shopDisabled, "shop disabled=" + shopDisabled);
  const curVal = await m.page.locator('#dwc-pagetype-picker [name="page_type_pick"]').inputValue();
  check("pagetype: the saved type rides the editor form", curVal === "creator", curVal);
  check("pagetype: editor flow error-free", m.errors.length === 0, m.errors.slice(0, 3).join(" ;; "));
  await m.page.close();
}

await runPageTypes();
await runButtons();
await runLibrary("desktop", { width: 1440, height: 900 });
await runLibrary("mobile", { width: 390, height: 844 });
await runEditor("desktop", { width: 1440, height: 900 });
await runEditor("mobile", { width: 390, height: 844 });
await runDoorway();
await runDesignerGate();

await browser.close();
server.kill();
console.log(failures === 0 ? "ALL CHECKS PASSED" : failures + " CHECK(S) FAILED");
process.exit(failures === 0 ? 0 : 1);
