// Server theme-whitelist checks (Dec 20, 2026). The server's
// parseTheme/cleanTheme in functions/api/_lib.js rebuild every theme
// from known fields only — a field missing there is silently dropped
// on every profile save. These checks pin the fields the member
// experience depends on: dm_who (who-can-message-me), page_type +
// page_type_set_at (signup page types), and the subscribe/block
// button customisations (the Subscribe → "Follow" rename).
// Run: node tests/lib-theme.check.mjs
import { parseTheme, cleanTheme, cleanProfileButtons } from "../functions/api/_lib.js";

let fails = 0;
function check(name, ok, detail) {
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? " — " + detail : ""));
  if (!ok) fails++;
}

const t = parseTheme(JSON.stringify({ dm_who: "circles", page_type: "creator", page_type_set_at: 1234567890, subscribe_fee: 5 }));
check("parseTheme keeps dm_who", t.dm_who === "circles", t.dm_who);
check("parseTheme keeps page_type + set_at", t.page_type === "creator" && t.page_type_set_at === 1234567890, t.page_type + "@" + t.page_type_set_at);
check("parseTheme defaults dm_who to everyone", parseTheme("{}").dm_who === "everyone", parseTheme("{}").dm_who);
check("parseTheme rejects a bogus page_type", parseTheme(JSON.stringify({ page_type: "admin" })).page_type === "", "admin → ''");

const only = cleanTheme({ page_type: "shop", page_type_set_at: 99 });
check("cleanTheme keeps a type-only theme", typeof only === "string" && only.includes('"page_type":"shop"'), String(only).slice(0, 60));
const dmOnly = cleanTheme({ dm_who: "friends" });
check("cleanTheme keeps a dm_who-only theme", typeof dmOnly === "string" && dmOnly.includes('"dm_who":"friends"'), String(dmOnly).slice(0, 60));

const pb = cleanProfileButtons(JSON.stringify({ mode: "buttons", buttons: { subscribe: { label: "Follow" }, block: { label: "Block" } } }));
check("cleanProfileButtons keeps subscribe + block", pb.includes('"subscribe"') && pb.includes('"Follow"') && pb.includes('"block"'), pb.slice(0, 80));

// Background presets (Dec 23, 2026): the Layout Generator's "Original
// Rare Candy" look rides on bg_preset "rcr-blue" — it must survive a
// save, and a bogus preset id must still be dropped.
check("parseTheme keeps bg_preset rcr-blue", parseTheme(JSON.stringify({ bg_preset: "rcr-blue" })).bg_preset === "rcr-blue", parseTheme(JSON.stringify({ bg_preset: "rcr-blue" })).bg_preset);
check("parseTheme drops a bogus bg_preset", parseTheme(JSON.stringify({ bg_preset: "bogus-preset" })).bg_preset === "", "bogus-preset → ''");
const rcrOnly = cleanTheme({ bg_preset: "rcr-blue", vibe: "classic" });
check("cleanTheme keeps an rcr-blue theme", typeof rcrOnly === "string" && rcrOnly.includes('"bg_preset":"rcr-blue"'), String(rcrOnly).slice(0, 60));

// Dedicated look controls (Dec 26, 2026): section-heading colour,
// display-name colour, avatar ring style + ring colour. All four must
// survive parseTheme/cleanTheme or the new Edit Profile controls would
// silently drop on save.
const look = parseTheme(JSON.stringify({ heading_color: "#00e5ff", name_color: "#00e5ff", avatar_ring: "rainbow", avatar_ring_color: "#ff2d95" }));
check("parseTheme keeps heading_color", look.heading_color === "#00e5ff", look.heading_color);
check("parseTheme keeps name_color", look.name_color === "#00e5ff", look.name_color);
check("parseTheme keeps avatar_ring rainbow", look.avatar_ring === "rainbow", look.avatar_ring);
check("parseTheme keeps avatar_ring_color", look.avatar_ring_color === "#ff2d95", look.avatar_ring_color);
check("parseTheme drops a bogus avatar_ring", parseTheme(JSON.stringify({ avatar_ring: "sparkly" })).avatar_ring === "", "sparkly → ''");
check("parseTheme drops a bad heading_color", parseTheme(JSON.stringify({ heading_color: "cyan" })).heading_color === "", "cyan → ''");
const lookOnly = cleanTheme({ heading_color: "#00e5ff", avatar_ring: "rainbow" });
check("cleanTheme keeps a heading/ring-only theme", typeof lookOnly === "string" && lookOnly.includes('"heading_color":"#00e5ff"') && lookOnly.includes('"avatar_ring":"rainbow"'), String(lookOnly).slice(0, 80));
const ringOnly = cleanTheme({ avatar_ring: "none" });
check("cleanTheme keeps a ring-only theme", typeof ringOnly === "string" && ringOnly.includes('"avatar_ring":"none"'), String(ringOnly).slice(0, 60));

// Page structure (Dec 30, 2026): theme.layout_structure picks the
// member-page skeleton — "" = single-column stack, "twocol" = the
// Classic 2005 two-column page. It rides the layout preset, so it
// must survive parseTheme/cleanTheme like every other look field or
// a saved two-column page would silently revert on the next save.
check("parseTheme keeps layout_structure twocol", parseTheme(JSON.stringify({ layout_structure: "twocol" })).layout_structure === "twocol");
check("parseTheme defaults layout_structure to stack", parseTheme("{}").layout_structure === "");
check("parseTheme drops a bogus layout_structure", parseTheme(JSON.stringify({ layout_structure: "threecol" })).layout_structure === "", "threecol → ''");
const structOnly = cleanTheme({ layout_structure: "twocol" });
check("cleanTheme keeps a structure-only theme", typeof structOnly === "string" && structOnly.includes('"layout_structure":"twocol"'), String(structOnly).slice(0, 60));
const structRoundTrip = parseTheme(cleanTheme({ layout_structure: "twocol", bg_color: "#112233" }));
check("layout_structure round-trips clean → parse", structRoundTrip.layout_structure === "twocol" && structRoundTrip.bg_color === "#112233");
check("layout_structure flips back to stack", parseTheme(cleanTheme({ layout_structure: "" })).layout_structure === "");

console.log(fails ? fails + " CHECK(S) FAILED" : "ALL LIB CHECKS PASSED");
process.exit(fails ? 1 : 0);
