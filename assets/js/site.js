/* ============================================================
   Rare Candy Reserve — shared site JS
   Single shared script for all pages. Cart is client-side only
   (localStorage). No backend, no real payments.
   ============================================================ */
const SHOP_CONTACT_EMAIL = "asteadyheartmusic@gmail.com"; // shop contact email
// PAYPAL: set this to the PayPal Business email once Ash gives it — then PayPal cart checkout is fully automated (buyer pays on PayPal, PayPal notifies the shop, no invoice from Ash). Do NOT put a password or secret here.
const PAYPAL_EMAIL = "7acrewoodnursery@gmail.com"; // PayPal Business email, given by Chris 2026-11-10 — automated PayPal cart checkout
// PAYPAL_CLIENT_ID (Dec 25, 2026) — the client-id of a PayPal REST app
// powers the ON-SITE Smart Payment Buttons below (PayPal's own popup
// on this page, buyer never leaves the shop). The REST app exists
// (created Dec 29, 2026) and the ID lives in the Cloudflare env as
// PAYPAL_CLIENT_ID — this literal stays blank and the buttons resolve
// the real ID at runtime from /api/paypal-config (see
// resolvePayPalClientId below), so the ID is managed in exactly one
// place and can never go stale in a public file again. (Dec 30, 2026,
// full-coverage sweep fix: the buttons sat inert for a day because
// this literal was blank while the env already held the ID.) The
// matching SECRET never goes in this file — it belongs in the
// Cloudflare env as PAYPAL_CLIENT_SECRET, where /api/paypal-capture
// uses it to verify orders with PayPal directly. If the endpoint
// returns no ID, the classic PayPal form under the buttons stays the
// checkout, exactly as before.
let PAYPAL_CLIENT_ID = "";
// CASH APP (2026-12-04): manual payments to $Rarecandyreserve (Chris, 2026-12-04).
// The buyer scans a QR (or taps the link) that opens cash.app/$Rarecandyreserve/<amount>
// with the amount pre-filled — the payer can still edit it before confirming,
// and Cash App links can't pre-fill a note, so the instructions next to the QR
// tell the buyer what to put in the note. The site CANNOT see a Cash App
// payment: Chris checks his Cash App balance, marks the order paid, then ships.
const CASH_APP_CASHTAG = "Rarecandyreserve";
const CASH_APP_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" style="vertical-align:-4px" aria-hidden="true"><rect width="24" height="24" rx="5" fill="#00D632"/><text x="12" y="17.5" font-size="15" font-weight="700" text-anchor="middle" fill="#fff" font-family="Arial,sans-serif">$</text></svg>';
function cashAppUrl(amount){ return "https://cash.app/$" + CASH_APP_CASHTAG + "/" + Number(amount).toFixed(2); }
// APP MODE (2026-12-04): the RCR Android app is a mini browser for this site.
// It loads the site with ?app=1 and a "RCR-App/1.0" user agent. In app mode
// ONLY the shopping area gets a compact phone layout (see style.css) —
// everything else is exactly the desktop site. The flag persists in
// localStorage so in-site navigation keeps app mode without the ?app=1 param.
(function(){
  try{
    var q = new URLSearchParams(location.search);
    var isApp = q.get("app") === "1" || /RCR-App/i.test(navigator.userAgent || "") || localStorage.getItem("rcr-app-mode") === "1";
    if(isApp){
      localStorage.setItem("rcr-app-mode", "1");
      document.documentElement.classList.add("app-mode");
    }
  }catch(e){}
})();
// Square only for cards (Chris, 2026-12-13) — PayPal + Cash App stay.
// No other card processor, no per-item payment links.
// SQUARE_CARD_HIDDEN (Chris, 2026-12-21): PayPal is the MAIN checkout and
// the Square card option is HIDDEN at checkout until Square clears Chris's
// account (deactivation-review case filed with Square support Dec 21,
// 2026). Hide-not-delete: every line of Square code below stays in place —
// to bring card checkout back when Square answers, set
// SQUARE_CARD_HIDDEN = false (production keys/env per
// SQUARE-PRODUCTION-CHECKLIST.md). Cash App QR is unaffected and stays on
// as the backup payment option.
const SQUARE_CARD_HIDDEN = true;
const ALLMYLINKS_URL = "https://allmylinks.com/Ashmusic";

/* Verified music/social links (from Ash's AllMyLinks page, 2026-11-06).
   NO Pandora link exists on that page — do not add one. */
const MUSIC_LINKS = {
  spotify:  "https://open.spotify.com/artist/5Yu8YngzEdVTot78vdFgnB?si=VS_KNNypRvWCdnMHzqO6FQ",
  apple:    "https://music.apple.com/us/artist/a-steady-heart/1870402975",
  youtube:  "https://www.youtube.com/watch?v=ZP8E9h7V6_E",
  iheart:   "https://www.iheart.com/artist/a-steady-heart-49338635/songs/grew-in-the-wrong-direction-406660075",
  soundcloud: "https://soundcloud.com/ASteadyHeart",
  lyrics:   "https://lyricsondemand.com/a_steady_heart",
  facebook: "https://facebook.com/ASteadyheartmusic",
  vote:     "https://distrokid.com/spotlight/asteadyheart/vote/",
  hyperfollow: "https://distrokid.com/hyperfollow/asteadyheart/grew-in-the-wrong-direction",
  donate:   "https://cash.app/$Rarecandyreserve" // Cash App donate path
};

/* ---------- Steady Wave banner ----------
   The station banner is FIXED now (2026-11-16) — the old time-of-day
   swap is gone. The radio page + home page show
   images/steady-wave-banner-top.jpg (the STEADY/HEART lettering) and
   the podcast pages show images/steady-wave-banner-bottom.jpg
   (cityscape + ON AIR). No JS swap — the <img> src in the HTML is
   the banner. Do not re-add a swap. */

/* ---------- filament color selector (Dec 18, 2026) ----------
   THE standard filament picker for every print listing on the site
   (Chris, Dec 18 23:32 ET): wherever a buyer picks a filament for a
   printed item, it is this "Filament color" dropdown. Each option
   carries a `swatch` — a general color scheme shown as a circular
   chip (shades matched to Chris's spool photos, Dec 18) — and
   optGroupsHTML renders ALL the chips as a preview row under the
   select, so buyers see every color at a glance; tapping a chip
   picks that filament. The Silk colors are Silk PLA+; the matte
   PETG colors were added Dec 18, 2026 when Chris confirmed the
   full 14-color set on the filament showcase poster (the poster
   hangs in the homepage filament section and under this picker
   on detail pages — images/filament-showcase.jpg).
   To put the picker on any print listing, add filamentColorGroup()
   to its options array. Edit the colors HERE and every listing
   using the picker follows. */
const FILAMENT_COLORS = [
  {label:"Rainbow Forest — Silk PLA+", swatch:"linear-gradient(135deg,#ffe066,#7ac74f 40%,#2e9e6b 70%,#1b7f9e)"},
  {label:"Rainbow Universe — Silk PLA+", swatch:"linear-gradient(135deg,#b388ff,#ff8ac2 35%,#7dd0ff 65%,#9bf6c9)"},
  {label:"Candy Rainbow — Silk PLA+", swatch:"linear-gradient(135deg,#ff5da2,#ff9f43 45%,#ffe14d 70%,#8be04e)"},
  {label:"Cosmo Canyon — Silk PLA+", swatch:"linear-gradient(135deg,#ffb37a,#ff8fab 35%,#a8d8f0 65%,#a9e5bb)"},
  {label:"Blue/Green Quad Color — Silk PLA+", swatch:"linear-gradient(135deg,#1246c9,#0e8a8a 35%,#17b169 65%,#b5bd45)"},
  {label:"Sky Blue — Silk PLA+", swatch:"linear-gradient(135deg,#f2f6ff,#bcd3f7)"},
  {label:"Clover Green — Silk PLA+", swatch:"linear-gradient(135deg,#5ec95e,#1e7d3a)"},
  {label:"Rose Red — Silk PLA+", swatch:"linear-gradient(135deg,#ff5d7a,#c9184a)"},
  {label:"Marble Stone — Silk PLA+", swatch:"linear-gradient(135deg,#f4f1ea,#c9c2b4)"},
  {label:"Dark Blue — PETG", swatch:"linear-gradient(135deg,#1b3a6b,#0a1e42)"},
  {label:"Matcha Green — PETG", swatch:"linear-gradient(135deg,#a8b97f,#7a9153)"},
  {label:"Peach Pink — PETG", swatch:"linear-gradient(135deg,#ffc4a3,#f79d84)"},
  {label:"Neon Yellow — PETG", swatch:"linear-gradient(135deg,#f4ff4d,#d8e021)"},
  {label:"White — PETG", swatch:"linear-gradient(135deg,#ffffff,#e6e6e6)"}
];
function filamentColorGroup(){
  return { label:"Filament color", options: FILAMENT_COLORS.map(f => ({ label:f.label, price_delta:0, swatch:f.swatch })) };
}

/* ---------- shop data (copy + prices verbatim from the live site / eBay) ---------- */
const PRODUCTS = [
  /* Dec 19, 2026 — Dick's Sporting Goods gift card listing REMOVED at
     Chris's direction ("id just take the dicks sporting good gift card
     down too"). Entry deleted from PRODUCTS + the server snapshot in
     functions/api/_catalogue.js; no D1 override row existed for it. */
  {id:"tsp", slug:"modded-tsp", tag:"HANDHELD · Modded TSP", name:"TSP — Modded Trimui Smart Pro (CrossMix, 128GB Card)",
   desc:"Modded TSP (Trimui Smart Pro) — better than stock. CrossMix OS installed, fresh 128GB name-brand microSD (stock card replaced). Big 4.96-inch 720p screen, RGB-lit sticks, 5000mAh battery. Plays PS1, PSP, DS and more full speed, plus Morrowind, GTA and PC classics via PortMaster. Loaded with free ports and cool stuff. Fully decked out ($101.20) comes with everything — pink protective case + wrist strap included. Machine only ($87.40) is just the handheld — add the pink case for $9.20 or the wrist strap for $4.60. Modded to order — ready to play out of the box. (we do not condone piracy of any kind)",
   price:101.20, ship:"+ shipping (by location)", icon:"🎮",
   imgs:["images/trimui-smart-pro-black.jpg","images/trimui-smart-pro.jpg"],
   variations:[{label:"Fully decked out — everything included", price:101.20},{label:"Machine only — no case, no wrist strap", price:87.40},{label:"Machine only + pink case", price:96.60},{label:"Machine only + wrist strap", price:92.00}]},
  {id:"airpods-vice-case", slug:"airpods-vice-case", tag:"3D PRINT · RCR Brand PETG", name:"Neon Vice AirPods Pro Case Cover — Teal & Hot Pink",
   desc:"Custom 3D-printed hard-shell cover for AirPods Pro 2nd generation (USB-C) — hot pink lid, teal base, embossed palms, VI emblem and Vice City script on the lid. Snug fit, lid opens free, cutouts for charging + pairing button, lanyard loop ready. AirPods and charging case NOT included — cover only. Unofficial fan-inspired design; not affiliated with Apple Inc. or Rockstar Games.",
   price:22.00, ship:"+ shipping (by location)", icon:"🎧",
   imgs:["images/airpods-case-closed.jpg"]},
  {id:"enamel-pins", slug:"enamel-pins", tag:"ENAMEL PINS · Collectible", name:"Enamel Pins — Choose Your Pin (from $5 · Retro $9 · N64 $10)",
   desc:"Enamel pins — collectible, actual size. Retro pins $9.00 each, regular pins $5.00 each, N64 logo $10.00. Pick your pin from the dropdown. Unofficial fan-inspired designs.",
   price:5.00, ship:"+ shipping (by location)", icon:"📌",
   imgs:["images/dec5-46-pins-default.jpg","images/enamel-pins-case-closeup.jpg","images/dec5-37-pins-zelda-stones.jpg","images/dec5-30-pins-display-case.jpg","images/dec5-36-pins-closeup-n64.jpg"],
   variations:[{label:"N64 Logo", price:10.00},{label:"PaRappa (PaRappa the Rapper) — retro", price:9.00},{label:"Master Onion — retro", price:9.00},{label:"Sunny Funny (Sunny Flower) — retro", price:9.00},{label:"DJ Fuzzybear — retro", price:9.00},{label:"Water Temple Stone (Zelda: Ocarina of Time) — retro", price:9.00},{label:"Fire Badge (Zelda: Ocarina of Time) — retro", price:9.00},{label:"Green Temple Badge (Zelda: Ocarina of Time) — retro", price:9.00},{label:"Autism / Artistic Pin", price:5.00},{label:"Fueled by ADHD Pin", price:5.00},{label:"Pink Seahorse", price:5.00},{label:"Tipsy Face", price:5.00},{label:"Georgia Peach", price:5.00},{label:"Rabbot", price:5.00},{label:"Apple", price:5.00},{label:"Saturn Heart", price:5.00},{label:"Leek", price:5.00},{label:"Cherries", price:5.00},{label:"Paper Airplane", price:5.00},{label:"Totoro", price:5.00},{label:"Girl in Rabbit Suit", price:5.00},{label:"Planetary Badge", price:5.00},{label:"Strawberry", price:5.00}]},
  {id:"amby-deck", slug:"modded-amby-deck", tag:"HANDHELD · Modded Amby Deck", name:"Modded Amby Deck — Fully Modded Handheld (Choose Black, Indigo or Retro Gray)",
   desc:"A poor man’s Steam Deck — better than anything you’ll find in this country. Be one of the few who own a machine this powerful, modded to add even more functionality when it arrives. The ultimate fully moddable alternative to a Switch — cheaper, better features, and way more customization, for less cost overall, since all you need to pay for is the console and me modding it to your taste. See the real photo in the gallery — I use mine like a desktop, too. Immediate payment required. 12-day money-back guarantee. Fully modded and playable — faster than most PCs out of the box. Big 120Hz touchscreen, RGB backlit sticks, 8GB RAM + 128GB storage, Android. Plays PS2, GameCube, 3DS, PSP and Dreamcast, plus PC games via Winlator. Fresh name-brand microSD (stock card replaced), tuned OS and programs pre-installed to your taste. Loaded with free ports and cool stuff. Case applied, wrist wrap installed, and anti-shock case included. Modded to order. Ordered a modded one? Message Rare Candy Reserve on Facebook and tell us how you want your console customized — OS, programs, setup, anything. We order your unit when you buy and mod it to your wants when it arrives in the mail, then ship it out to you. Please allow a little extra time. (we do not condone piracy of any kind)",
   price:230.00, ship:"+ shipping (by location)", icon:"🎮",
   imgs:["images/amby-deck-two.jpg","images/amby-rg476h-real.jpg"],
   variations:[{label:"Black", price:230.00},{label:"Indigo", price:230.00},{label:"Retro Gray", price:230.00}]},
  {id:"amby-flip", slug:"modded-amby-flip", tag:"HANDHELD · Modded Amby FLIP", name:"Amby FLIP — Modded Flip Handheld (Android 12, 3.5-inch Touchscreen)",
   desc:"A poor man’s Steam Deck — better than anything you’ll find in this country. Be one of the few who own a machine this powerful, modded to add even more functionality when it arrives. Immediate payment required. 12-day money-back guarantee. Amby FLIP — the flip handheld. Flip it open to play, spin the screen, close it up and it doubles as a clock. Gorgeous 3.5-inch IPS touchscreen at 720×720, Unisoc Tiger T618 chip, 3GB RAM + 32GB storage, Android 12, 2000mAh battery. WiFi 5 + Bluetooth 5.0, USB-C DAC to 3.5mm headphone jack, high-fidelity stereo speakers, D-pad joystick mapping, swappable high/low L2/R2 shoulder buttons. Plays PS2, Wii, GameCube, 3DS, PSP, Dreamcast, Saturn, PS1, DS, N64, Arcade, NeoGeo, GBA, GBC, GB, SNES, NES, Genesis, Master System, Game Gear, MSX, PC Engine, WonderSwan and N-Gage, plus Android games and PC games via streaming. Four ways to play: cast to TV like a home console, stream and play AAA titles, handheld mode, or Wi-Fi multiplayer with a friend. Switch watch faces, raise a virtual pet, and grab games with the RixelHK game downloader and AI assistant. Fresh name-brand microSD (stock card replaced), tuned OS and programs pre-installed to your taste. Modded to order — ready to play out of the box. Choose Polar Black (aluminum alloy + ABS plastic), Aurora Silver (full aluminum alloy), or Polar Black + Bag with the carry bag included. In the box: console, USB charging cable, lanyard, high shoulder buttons (L2/R2), user manual, color box, screen protector — bag variant adds the bag. Ordered a modded one? Message Rare Candy Reserve on Facebook and tell us how you want your console customized — OS, programs, setup, anything. We order your unit when you buy and mod it to your wants when it arrives in the mail, then ship it out to you. Please allow a little extra time. Buyer pays shipping. (we do not condone piracy of any kind)",
   price:96.60, ship:"+ shipping (by location)", icon:"🎮",
   imgs:["images/amby-flip-v2-01-lead.jpg?v=e3ab3ca","images/amby-flip-v2-02-specs.jpg","images/amby-flip-v2-03-box.jpg"],
   variations:[{label:"Polar Black — Modded, machine only", price:96.60},{label:"Aurora Silver — Modded, machine only", price:96.60},{label:"Polar Black + Bag — Modded, machine only + carry bag", price:105.80}]},
  {id:"bricktsp", slug:"modded-bricktsp", tag:"HANDHELD · Modded BrickTSP", name:"BrickTSP — Modded Pocket Handheld (CrossMix, 128GB Card)",
   desc:"BrickTSP — a pocket-size vertical handheld, modded and ready to play. CrossMix OS installed, fresh 128GB name-brand microSD (stock card replaced). Sharp 3.2-inch 4:3 screen, 3000mAh battery, WiFi + Bluetooth. Plays PS1, SNES, Genesis, GBA and more full speed, plus light N64/Dreamcast. Loaded with free ports and cool stuff. Fully decked out ($96.60) comes with everything — protective case + wrist strap included. Machine only ($82.80) is just the handheld — add the protective case for $9.20 or the wrist strap for $4.60. Modded to order — ready to play out of the box. (we do not condone piracy of any kind)",
   price:96.60, ship:"+ shipping (by location)", icon:"🎮",
   imgs:["images/bricktsp.jpg"],
   variations:[{label:"Fully decked out — everything included", price:96.60},{label:"Machine only — no case, no wrist strap", price:82.80},{label:"Machine only + protective case", price:92.00},{label:"Machine only + wrist strap", price:87.40}]},
  {id:"nds-tsp", slug:"modded-nds-tsp", tag:"HANDHELD · Modded NDS TSP", name:"NDS TSP — Dual-Screen Handheld, Tested Working (DS + GBA)",
   desc:"NDS TSP — the classic dual-screen handheld, cleaned, tested and ready to play. Two screens, touch screen, dual slots — plays DS games AND Game Boy Advance cartridges. Both screens tested, touch screen responsive, buttons and speakers checked. Fully decked out ($96.60) comes with everything — fresh battery if the old one is weak, charger, stylus + protective case included. Machine only ($82.80) is the handheld + charger — add the protective case for $9.20 or the wrist strap for $4.60. Tested working before it ships. (we do not condone piracy of any kind)",
   price:96.60, ship:"+ shipping (by location)", icon:"🎮",
   imgs:["images/nds-tsp.jpg"],
   variations:[{label:"Fully decked out — everything included", price:96.60},{label:"Machine only — no case, no wrist strap", price:82.80},{label:"Machine only + protective case", price:92.00},{label:"Machine only + wrist strap", price:87.40}]},
  {id:"tsp-slide", slug:"modded-tsp-slide", tag:"HANDHELD · Modded TSP SLIDE", name:"TSP SLIDE — Modded Flip Handheld (muOS, 128GB Card)",
   desc:"TSP SLIDE — the flip handheld, modded and ready to play. Folds closed to protect the screen in your pocket or bag, flips open to play. muOS installed, fresh 128GB name-brand microSD (stock card replaced). Crisp 3.5-inch 4:3 screen, 3300mAh battery, WiFi + Bluetooth, mini HDMI out. Plays GBA, NES, SNES, Genesis and PS1 full speed, plus light N64. Loaded with free ports and cool stuff. Fully decked out ($96.60) comes with everything — protective case + wrist strap included. Machine only ($82.80) is just the handheld — add the protective case for $9.20 or the wrist strap for $4.60. Modded to order — ready to play out of the box. (we do not condone piracy of any kind)",
   price:96.60, ship:"+ shipping (by location)", icon:"🎮",
   imgs:["images/tsp-slide.jpg"],
   variations:[{label:"Fully decked out — everything included", price:96.60},{label:"Machine only — no case, no wrist strap", price:82.80},{label:"Machine only + protective case", price:92.00},{label:"Machine only + wrist strap", price:87.40}]},
];
/* Live eBay inventory — titles + prices exact (verified 2026-11-06).
   Photos wired from Ash's Drive (drive-photo-map.md, 2026-11-09); Sunflora still has
   no photo in Drive — it keeps the placeholder until he sends one.
   Variation labels for Beholder / extender are unknown — shown as Variation 1/2/3, Style 1/2.
   comingSoon entries are photographed but unpriced (no price, not buyable);
   draft entries are approved but not posted yet — hidden from the public shop
   entirely (2026-12-04: no "DRAFT" pill on a live card, direct links fall
   back to the shop grid). Flip draft:false when the item goes live. */
const CATALOG = [
  /* Dec 9, 2026 — Chris: set up sales for both albums on the website.
     STAGED, NOT LIVE. No album price is decided on file (Dec 6 sales plan
     only proposed a $7–10 floor), so price stays null + comingSoon:true, draft:true —
     not buyable, no invented price. To open sales: Chris sets price,
     flip comingSoon off; PayPal + Cash App buttons then render
     automatically. Digital delivery
     is by email after payment is confirmed (Cash App is manual-confirm,
     same flow as cards) — no instant-download claim until a signed-link
     mechanism exists. shipping_charge 0 = digital, nothing ships. */
  {id:"album-end-of-the-year", slug:"end-of-the-year-album", ebay:null, icon:"💿", tag:"Music · Digital Album · A Steady Heart", name:"End of the year — Digital Album (18 Songs)", price:null, img:"images/end-of-the-year-cover-web.svg", comingSoon:true, draft:true,
   imgs:["images/end-of-the-year-cover-web.svg"], ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"End of the year — 18 songs by a steady heart (Vita Nova Records). Pre-save on Spotify now — out worldwide December 31, 2026. Every song written, sang and produced by Chris himself. Direct download price to be set by Chris — download delivered by email after payment is confirmed, money to Chris not a distributor. Pre-save is free on Spotify (tiny.cc/asteadyheart) and auto-adds to your library on release day. One album buy is about 1,550 streams: this is how independent music actually survives. Pre-save meanwhile: tiny.cc/asteadyheart"},
  /* Dec 21, 2026 — Chris: NO music sales or downloads on the site
     anymore — his music lives on the site only as a stream (the Lounge,
     music.html). Every Music catalog entry is draft:true (hidden from
     the public shop, the house pattern) — hide-not-delete: entries,
     prices and copy stay on file, nothing is buyable or downloadable.
     Flip a draft flag off only on Chris's say-so. */
  {id:"album-blooming-season", slug:"blooming-season-album", ebay:null, icon:"🌸", tag:"Music · Digital Album · A Steady Heart", name:"blooming season — Digital Album", price:10.00, draft:true, img:"https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/48/8c/d1/488cd1e9-9511-db1d-f10a-2a18d21ab711/artwork.jpg/600x600bb.jpg",
   ship:"Digital delivery by email — no shipping", shipping_charge:0,
   desc:"blooming season — the first a steady heart album, streaming now on Spotify and everywhere. Growing through the damage: acoustic emo-pop / hopecore, every note by Chris. Buy the whole album direct from Rare Candy Reserve for $10.00 — digital delivery by email after payment is confirmed (download-link setup being finished; Cash App after Chris confirms payment), and the money goes to Chris, not a distributor cut. Prefer your platform? Checkout happens on Apple/iTunes or whichever platform you pick from the music page. One album buy is about 1,550 streams: this is how independent music actually survives."},
  /* Dec 9, 2026 — verified Apple/iTunes catalog (iTunes lookup artist
     1870402975): select which album / EP / single to buy on platform.
     Direct RCR price unset (comingSoon); Apple price in desc is
     Apple's, checkout happens on Apple. Artwork: Apple CDN. */
  {id:"album-self-titled", slug:"self-titled-album", ebay:null, icon:"💿", tag:"Music · Digital Album · A Steady Heart", name:"Self titled — Digital Album (14 Songs)", price:9.99, draft:true, img:"https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/a9/f8/00/a9f80063-5914-c2d2-70b1-433046779e04/artwork.jpg/600x600bb.jpg",  ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"Self titled — 14 songs by a steady heart. Buy the album on iTunes/Apple Music for $9.99 (checkout happens on Apple), preview any track right here, or pick another platform from the dropdown."},
  {id:"ep-blooming-season", slug:"blooming-season-ep", ebay:null, icon:"🌸", tag:"Music · Digital EP · A Steady Heart", name:"Blooming Season — EP (4 Songs)", price:null, img:"https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/a6/d2/2e/a6d22e70-b8f5-5699-0d56-ef989078b5e5/artwork.jpg/600x600bb.jpg", comingSoon:true, draft:true, ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"Blooming Season EP — 4 songs by a steady heart. Buy on iTunes/Apple Music for $3.36 (checkout happens on Apple), pick another platform from the dropdown, or direct RCR price coming soon."},
  {id:"single-ilybwtlwd", slug:"ilybwtlwd-single", ebay:null, icon:"🎵", tag:"Music · Digital Single · A Steady Heart", name:"ILYBWTLWD — Single", price:null, img:"https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/31/49/d2/3149d2b0-607d-9d95-6a6b-73eb416ba671/artwork.jpg/600x600bb.jpg", comingSoon:true, draft:true, ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"ILYBWTLWD — single by a steady heart. Buy on iTunes/Apple Music for $0.69 (checkout happens on Apple) or pick another platform from the dropdown."},
  {id:"single-grew-in-the-wrong-direction", slug:"grew-in-the-wrong-direction-single", ebay:null, icon:"🎵", tag:"Music · Digital Single · A Steady Heart", name:"Grew in the wrong direction — Single", price:null, img:"https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/4d/d5/49/4dd54924-6d73-7ebb-8da8-6be5f9bcee9f/artwork.jpg/600x600bb.jpg", comingSoon:true, draft:true, ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"Grew in the wrong direction — single by a steady heart. Buy on iTunes/Apple Music for $0.99 (checkout happens on Apple) or pick another platform from the dropdown."},
  {id:"single-made-it-out-alive", slug:"made-it-out-alive-single", ebay:null, icon:"🎵", tag:"Music · Digital Single · A Steady Heart", name:"Made it out alive — Single", price:null, img:"https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/45/18/67/4518672b-4609-0be2-c75c-5a29c41f44bf/artwork.jpg/600x600bb.jpg", comingSoon:true, draft:true, ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"Made it out alive — single by a steady heart. Buy on iTunes/Apple Music for $0.99 (checkout happens on Apple) or pick another platform from the dropdown."},
  {id:"single-gas-station-dope", slug:"gas-station-dope-single", ebay:null, icon:"🎵", tag:"Music · Digital Single · A Steady Heart", name:"Gas station dope — Single", price:null, img:"https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/4d/4a/fa/4d4afa42-d802-0293-c97b-76bbd32decde/artwork.jpg/600x600bb.jpg", comingSoon:true, draft:true, ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"Gas station dope — single by a steady heart. Buy on iTunes/Apple Music for $0.99 (checkout happens on Apple) or pick another platform from the dropdown."},
  {id:"single-leaving-it-all-behind", slug:"leaving-it-all-behind-single", ebay:null, icon:"🎵", tag:"Music · Digital Single · A Steady Heart", name:"Leaving it all behind — Single", price:null, img:"https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/3b/dd/af/3bddaf5a-ce58-7576-f06e-3254417c8a69/artwork.jpg/600x600bb.jpg", comingSoon:true, draft:true, ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"Leaving it all behind — single by a steady heart. Buy on iTunes/Apple Music for $0.69 (checkout happens on Apple) or pick another platform from the dropdown."},
  /* Dec 9, 2026 — Chris clarify: music displays like all inventory
     listings on the shopping screen, own Music category (digital
     downloads / CDs etc.), lower down on the All tab. CD format
     listings: comingSoon, no price/inventory invented — Chris prices
     and stocks CDs, then flip comingSoon off. */
  {id:"cd-end-of-the-year", slug:"end-of-the-year-cd", ebay:null, icon:"💿", tag:"Music · CD Album · A Steady Heart", name:"End of the year — CD Album (18 Songs)", price:null, img:"images/end-of-the-year-cover-web.svg", comingSoon:true, draft:true,
   imgs:["images/end-of-the-year-cover-web.svg"], ship:"CD — shipping to be set by Chris", shipping_charge:0,
   desc:"End of the year on CD — 18 songs by a steady heart (Vita Nova Records), out December 31, 2026. CD price and stock to be set by Chris; digital album and Spotify pre-save (tiny.cc/asteadyheart) meanwhile."},
  {id:"cd-blooming-season", slug:"blooming-season-cd", ebay:null, icon:"💿", tag:"Music · CD Album · A Steady Heart", name:"blooming season — CD Album", price:null, img:null, comingSoon:true, draft:true,
   ship:"CD — shipping to be set by Chris", shipping_charge:0,
   desc:"blooming season on CD — the first a steady heart album. CD price and stock to be set by Chris; the $10 digital album is buyable direct from Rare Candy Reserve now, money to Chris not a distributor."},
  /* Dec 9, 2026 evening — Chris: singles in the Music category with the
     rest of the inventory, album art side by side in the A Steady Heart
     albums/songs area (music.html #buy-albums). Prepared 20-track list;
     final submitted album is 18 and WHICH 2 were dropped is unknown —
     Chris to confirm before push. NO single price decided: price:null +
     comingSoon, never invent. Platform buy: checkout happens on
     Apple/iTunes or the platform picked (artist links in MUSIC_LINKS);
     direct RareCandyReserve single sales open when Chris prices them. */
  {id:"single-young-and-wise", slug:"young-and-wise-single", ebay:null, icon:"🎵", tag:"Music · Digital Single · A Steady Heart", name:"Young and wise — Single (End of the year)", price:null, img:"images/end-of-the-year-cover-web.svg", comingSoon:true, draft:true,
   imgs:["images/end-of-the-year-cover-web.svg"], ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"Young and wise — single from End of the year by a steady heart (out December 31, 2026 — pre-save on Spotify now). Buy the whole album direct from Rare Candy Reserve, or buy this song individually on iTunes/Apple Music and other platforms — checkout happens on Apple or whichever platform you pick. Direct single price to be set by Chris."},
  {id:"single-pleasing-the-teaser-redux", slug:"pleasing-the-teaser-redux-single", ebay:null, icon:"🎵", tag:"Music · Digital Single · A Steady Heart", name:"Pleasing the teaser redux — Single (End of the year)", price:null, img:"images/end-of-the-year-cover-web.svg", comingSoon:true, draft:true,
   imgs:["images/end-of-the-year-cover-web.svg"], ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"Pleasing the teaser redux — single from End of the year by a steady heart (out December 31, 2026 — pre-save on Spotify now). Buy the whole album direct from Rare Candy Reserve, or buy this song individually on iTunes/Apple Music and other platforms — checkout happens on Apple or whichever platform you pick. Direct single price to be set by Chris."},
  {id:"single-voice-in-my-head-acoustic-session", slug:"voice-in-my-head-acoustic-session-single", ebay:null, icon:"🎵", tag:"Music · Digital Single · A Steady Heart", name:"Voice in my head Acoustic Session — Single (End of the year)", price:null, img:"images/end-of-the-year-cover-web.svg", comingSoon:true, draft:true,
   imgs:["images/end-of-the-year-cover-web.svg"], ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"Voice in my head Acoustic Session — single from End of the year by a steady heart (out December 31, 2026 — pre-save on Spotify now). Buy the whole album direct from Rare Candy Reserve, or buy this song individually on iTunes/Apple Music and other platforms — checkout happens on Apple or whichever platform you pick. Direct single price to be set by Chris."},
  {id:"single-i-ll-prove-everything", slug:"i-ll-prove-everything-single", ebay:null, icon:"🎵", tag:"Music · Digital Single · A Steady Heart", name:"I'll prove everything — Single (End of the year)", price:null, img:"images/end-of-the-year-cover-web.svg", comingSoon:true, draft:true,
   imgs:["images/end-of-the-year-cover-web.svg"], ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"I'll prove everything — single from End of the year by a steady heart (out December 31, 2026 — pre-save on Spotify now). Buy the whole album direct from Rare Candy Reserve, or buy this song individually on iTunes/Apple Music and other platforms — checkout happens on Apple or whichever platform you pick. Direct single price to be set by Chris."},
  {id:"single-stay-the-night", slug:"stay-the-night-single", ebay:null, icon:"🎵", tag:"Music · Digital Single · A Steady Heart", name:"Stay the night — Single (End of the year)", price:null, img:"images/end-of-the-year-cover-web.svg", comingSoon:true, draft:true,
   imgs:["images/end-of-the-year-cover-web.svg"], ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"Stay the night — single from End of the year by a steady heart (out December 31, 2026 — pre-save on Spotify now). Buy the whole album direct from Rare Candy Reserve, or buy this song individually on iTunes/Apple Music and other platforms — checkout happens on Apple or whichever platform you pick. Direct single price to be set by Chris."},
  {id:"single-i-ll-carry-it-all-for-you", slug:"i-ll-carry-it-all-for-you-single", ebay:null, icon:"🎵", tag:"Music · Digital Single · A Steady Heart", name:"I'll carry it all for you — Single (End of the year)", price:null, img:"images/end-of-the-year-cover-web.svg", comingSoon:true, draft:true,
   imgs:["images/end-of-the-year-cover-web.svg"], ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"I'll carry it all for you — single from End of the year by a steady heart (out December 31, 2026 — pre-save on Spotify now). Buy the whole album direct from Rare Candy Reserve, or buy this song individually on iTunes/Apple Music and other platforms — checkout happens on Apple or whichever platform you pick. Direct single price to be set by Chris."},
  {id:"single-give-what-you-can", slug:"give-what-you-can-single", ebay:null, icon:"🎵", tag:"Music · Digital Single · A Steady Heart", name:"Give what you can — Single (End of the year)", price:null, img:"images/end-of-the-year-cover-web.svg", comingSoon:true, draft:true,
   imgs:["images/end-of-the-year-cover-web.svg"], ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"Give what you can — single from End of the year by a steady heart (out December 31, 2026 — pre-save on Spotify now). Buy the whole album direct from Rare Candy Reserve, or buy this song individually on iTunes/Apple Music and other platforms — checkout happens on Apple or whichever platform you pick. Direct single price to be set by Chris."},
  {id:"single-let-s-travel", slug:"let-s-travel-single", ebay:null, icon:"🎵", tag:"Music · Digital Single · A Steady Heart", name:"Let's Travel — Single (End of the year)", price:null, img:"images/end-of-the-year-cover-web.svg", comingSoon:true, draft:true,
   imgs:["images/end-of-the-year-cover-web.svg"], ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"Let's Travel — single from End of the year by a steady heart (out December 31, 2026 — pre-save on Spotify now). Buy the whole album direct from Rare Candy Reserve, or buy this song individually on iTunes/Apple Music and other platforms — checkout happens on Apple or whichever platform you pick. Direct single price to be set by Chris."},
  {id:"single-the-day-she-came-to-be", slug:"the-day-she-came-to-be-single", ebay:null, icon:"🎵", tag:"Music · Digital Single · A Steady Heart", name:"The day she came to be — Single (End of the year)", price:null, img:"images/end-of-the-year-cover-web.svg", comingSoon:true, draft:true,
   imgs:["images/end-of-the-year-cover-web.svg"], ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"The day she came to be — single from End of the year by a steady heart (out December 31, 2026 — pre-save on Spotify now). Buy the whole album direct from Rare Candy Reserve, or buy this song individually on iTunes/Apple Music and other platforms — checkout happens on Apple or whichever platform you pick. Direct single price to be set by Chris."},
  {id:"single-weapons-untold", slug:"weapons-untold-single", ebay:null, icon:"🎵", tag:"Music · Digital Single · A Steady Heart", name:"Weapons untold — Single (End of the year)", price:null, img:"images/end-of-the-year-cover-web.svg", comingSoon:true, draft:true,
   imgs:["images/end-of-the-year-cover-web.svg"], ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"Weapons untold — single from End of the year by a steady heart (out December 31, 2026 — pre-save on Spotify now). Buy the whole album direct from Rare Candy Reserve, or buy this song individually on iTunes/Apple Music and other platforms — checkout happens on Apple or whichever platform you pick. Direct single price to be set by Chris."},
  {id:"single-the-monster-in-disguise", slug:"the-monster-in-disguise-single", ebay:null, icon:"🎵", tag:"Music · Digital Single · A Steady Heart", name:"The Monster in disguise — Single (End of the year)", price:null, img:"images/end-of-the-year-cover-web.svg", comingSoon:true, draft:true,
   imgs:["images/end-of-the-year-cover-web.svg"], ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"The Monster in disguise — single from End of the year by a steady heart (out December 31, 2026 — pre-save on Spotify now). Buy the whole album direct from Rare Candy Reserve, or buy this song individually on iTunes/Apple Music and other platforms — checkout happens on Apple or whichever platform you pick. Direct single price to be set by Chris."},
  {id:"single-mr-selfish-and-his-ghosts", slug:"mr-selfish-and-his-ghosts-single", ebay:null, icon:"🎵", tag:"Music · Digital Single · A Steady Heart", name:"Mr.Selfish and his ghosts — Single (End of the year)", price:null, img:"images/end-of-the-year-cover-web.svg", comingSoon:true, draft:true,
   imgs:["images/end-of-the-year-cover-web.svg"], ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"Mr.Selfish and his ghosts — single from End of the year by a steady heart (out December 31, 2026 — pre-save on Spotify now). Buy the whole album direct from Rare Candy Reserve, or buy this song individually on iTunes/Apple Music and other platforms — checkout happens on Apple or whichever platform you pick. Direct single price to be set by Chris."},
  {id:"single-on-top-of-it-feat-chest-club", slug:"on-top-of-it-feat-chest-club-single", ebay:null, icon:"🎵", tag:"Music · Digital Single · A Steady Heart", name:"On top of it Feat. Chest Club — Single (End of the year)", price:null, img:"images/end-of-the-year-cover-web.svg", comingSoon:true, draft:true,
   imgs:["images/end-of-the-year-cover-web.svg"], ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"On top of it Feat. Chest Club — single from End of the year by a steady heart (out December 31, 2026 — pre-save on Spotify now). Buy the whole album direct from Rare Candy Reserve, or buy this song individually on iTunes/Apple Music and other platforms — checkout happens on Apple or whichever platform you pick. Direct single price to be set by Chris."},
  {id:"single-guess-how-it-ends", slug:"guess-how-it-ends-single", ebay:null, icon:"🎵", tag:"Music · Digital Single · A Steady Heart", name:"Guess how it ends — Single (End of the year)", price:null, img:"images/end-of-the-year-cover-web.svg", comingSoon:true, draft:true,
   imgs:["images/end-of-the-year-cover-web.svg"], ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"Guess how it ends — single from End of the year by a steady heart (out December 31, 2026 — pre-save on Spotify now). Buy the whole album direct from Rare Candy Reserve, or buy this song individually on iTunes/Apple Music and other platforms — checkout happens on Apple or whichever platform you pick. Direct single price to be set by Chris."},
  {id:"single-stop-running-start-loving", slug:"stop-running-start-loving-single", ebay:null, icon:"🎵", tag:"Music · Digital Single · A Steady Heart", name:"Stop running & start loving — Single (End of the year)", price:null, img:"images/end-of-the-year-cover-web.svg", comingSoon:true, draft:true,
   imgs:["images/end-of-the-year-cover-web.svg"], ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"Stop running & start loving — single from End of the year by a steady heart (out December 31, 2026 — pre-save on Spotify now). Buy the whole album direct from Rare Candy Reserve, or buy this song individually on iTunes/Apple Music and other platforms — checkout happens on Apple or whichever platform you pick. Direct single price to be set by Chris."},
  {id:"single-that-shiz-toxic", slug:"that-shiz-toxic-single", ebay:null, icon:"🎵", tag:"Music · Digital Single · A Steady Heart", name:"That shiz toxic — Single (End of the year)", price:null, img:"images/end-of-the-year-cover-web.svg", comingSoon:true, draft:true,
   imgs:["images/end-of-the-year-cover-web.svg"], ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"That shiz toxic — single from End of the year by a steady heart (out December 31, 2026 — pre-save on Spotify now). Buy the whole album direct from Rare Candy Reserve, or buy this song individually on iTunes/Apple Music and other platforms — checkout happens on Apple or whichever platform you pick. Direct single price to be set by Chris."},
  {id:"single-instrumental-to-heartbreak", slug:"instrumental-to-heartbreak-single", ebay:null, icon:"🎵", tag:"Music · Digital Single · A Steady Heart", name:"Instrumental to heartbreak — Single (End of the year)", price:null, img:"images/end-of-the-year-cover-web.svg", comingSoon:true, draft:true,
   imgs:["images/end-of-the-year-cover-web.svg"], ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"Instrumental to heartbreak — single from End of the year by a steady heart (out December 31, 2026 — pre-save on Spotify now). Buy the whole album direct from Rare Candy Reserve, or buy this song individually on iTunes/Apple Music and other platforms — checkout happens on Apple or whichever platform you pick. Direct single price to be set by Chris."},
  {id:"single-sweet-bbgurl", slug:"sweet-bbgurl-single", ebay:null, icon:"🎵", tag:"Music · Digital Single · A Steady Heart", name:"Sweet BBGURL — Single (End of the year)", price:null, img:"images/end-of-the-year-cover-web.svg", comingSoon:true, draft:true,
   imgs:["images/end-of-the-year-cover-web.svg"], ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"Sweet BBGURL — single from End of the year by a steady heart (out December 31, 2026 — pre-save on Spotify now). Buy the whole album direct from Rare Candy Reserve, or buy this song individually on iTunes/Apple Music and other platforms — checkout happens on Apple or whichever platform you pick. Direct single price to be set by Chris."},
  {id:"single-dance-of-the-dead", slug:"dance-of-the-dead-single", ebay:null, icon:"🎵", tag:"Music · Digital Single · A Steady Heart", name:"Dance of the dead — Single (End of the year)", price:null, img:"images/end-of-the-year-cover-web.svg", comingSoon:true, draft:true,
   imgs:["images/end-of-the-year-cover-web.svg"], ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"Dance of the dead — single from End of the year by a steady heart (out December 31, 2026 — pre-save on Spotify now). Buy the whole album direct from Rare Candy Reserve, or buy this song individually on iTunes/Apple Music and other platforms — checkout happens on Apple or whichever platform you pick. Direct single price to be set by Chris."},
  {id:"single-taking-off-the-mask", slug:"taking-off-the-mask-single", ebay:null, icon:"🎵", tag:"Music · Digital Single · A Steady Heart", name:"Taking off the mask — Single (End of the year)", price:null, img:"images/end-of-the-year-cover-web.svg", comingSoon:true, draft:true,
   imgs:["images/end-of-the-year-cover-web.svg"], ship:"Digital delivery — no shipping", shipping_charge:0,
   desc:"Taking off the mask — single from End of the year by a steady heart (out December 31, 2026 — pre-save on Spotify now). Buy the whole album direct from Rare Candy Reserve, or buy this song individually on iTunes/Apple Music and other platforms — checkout happens on Apple or whichever platform you pick. Direct single price to be set by Chris."},
  {id:"cat-gengar", slug:"gengar-cgc9", ebay:"168803766775", icon:"👻", tag:"Graded Card · CGC 9 · Pokemon TCG", name:"CGC 9 Gengar ex 047/071 Japanese Wild Force", price:16.56, img:null,
   imgs:["images/gengar-ex-front.jpg","images/gengar-ex-display.jpg","images/gengar-ex-closeup.jpg","images/gengar-ex-cgc-9-display-with-figure.jpg","images/gengar-ex-cgc-9-display-with-figure-2.jpg"],
   desc:"Gengar ex, Japanese Wild Force 047/071, CGC 9 MINT. Graded and slabbed, in mint condition. Comes with a red PETG 3D printed slab holder for display and a purple PLA+ bumper to match the card. Free glow bracelet with this Pokémon card order."},
  {id:"cat-cyberjudge", slug:"cyber-judge-pack", ebay:"168803775765", icon:"🃏", tag:"Sealed Pack · Pokemon TCG · SOLD OUT", name:"Pokemon Cyber Judge sv5M Japanese Booster Pack", price:null, img:null, outOfStock:true,
   imgs:["images/cyber-judge-pack-front.jpg"],
   desc:"Pokémon Cyber Judge sv5M Japanese booster pack, still sealed in the plastic it came in. Brand new and in mint condition, just as it was the day it was received."},
  {id:"cat-beholder", slug:"beholder-mini", ebay:"168803858135", icon:"👁", tag:"Tabletop Miniature", name:"3D Printed Beholder Tabletop Miniature", price:18.00, img:null,
   imgs:["images/mini-beholder-group.jpg"],
   desc:"3D printed Beholder tabletop miniature, printed in-house at Rare Candy Reserve and ready for your game. Printed in PLA+ grey by default — the easiest to work with — with PETG available on request. Variations available in different sizes.",
   variations:[{label:"Variation 1", price:20.00},{label:"Variation 2", price:28.00},{label:"Variation 3", price:60.00}]},
  {id:"cat-pluspower", slug:"pluspower-psa9", ebay:"168804953637", icon:"⚡", tag:"Graded Card · PSA 9 · Pokemon TCG", name:"PSA 9 1998 Japanese PlusPower Gym Deck Trainer", price:38.64, img:null,
   imgs:["images/pluspower-psa9-front.jpg","images/pluspower-psa-9-sunflora-display.jpg","images/dec5-26-chandelure-front.jpg"],
   desc:"1998 Japanese PlusPower Gym Deck Trainer, PSA 9 MINT. A vintage Gym-era trainer, graded and slabbed, in mint condition. Free glow bracelet with this Pokémon card order."},
  {id:"cat-turok", slug:"turok-lot", ebay:"168390092126", icon:"🦖", tag:"Comic Lot", name:"Turok Comic Lot Gold Foil #1 + Turok #1-3 Blood Hunt + N64 Pin", price:35.00, img:null,
   imgs:["images/turok-1.jpg"],
   desc:"Turok comic lot: Gold Foil #1 plus Turok #1–3 Blood Hunt, and an N64 pin. A solid lot for Turok fans and Valiant collectors."},
  {id:"cat-xmen", slug:"xmen-lot", ebay:"168390280510", icon:"❌", tag:"Comic Lot", name:"Marvel X-Men / Mutant 6-comic Starter Collection", price:38.00, img:null,
   imgs:["images/xmen-xforce-1.jpg"],
   desc:"Marvel X-Men / Mutant 6-comic starter collection. Six issues to kick off your X-Men run — a great way to start the collection."},
  {id:"cat-sunflora", slug:"sunflora-cgc10", ebay:"168711754988", icon:"🌻", tag:"Graded Card · CGC Pristine 10 · Pokemon TCG", name:"2024 Sunflora AR 102/101 CGC Pristine 10", price:27.60, img:"images/sunflora-cgc10-1.jpg",
   imgs:["images/sunflora-cgc10-1.jpg","images/sunflora-cgc10-2.jpg","images/sunflora-cgc10-3.jpg"],
   desc:"2024 Sunflora AR 102/101, CGC Pristine 10 — a perfect grade. The full-art Sunflora in as mint condition as it gets. Free glow bracelet with this Pokémon card order."},
  {id:"cat-glaceon", slug:"glaceon-vmax", ebay:"168818972853", icon:"❄️", tag:"Graded Card · CGC 8.5 · Pokemon TCG", name:"CGC 8.5 Glaceon VMAX 041/203 Evolving Skies", price:27.60, img:null,
   imgs:["images/glaceon-vmax-front.jpg","images/glaceon-vmax-display.jpg","images/glaceon-vmax-closeup.jpg","images/glaceon-vmax-back.jpg"],
   desc:"Glaceon VMAX, Evolving Skies 041/203 Holo, CGC 8.5 NM/MINT+. Comes with the white PETG slab bumper. Free glow bracelet with this Pokémon card order."},
  {id:"cat-rayquaza", slug:"rayquaza-v", ebay:"168818990115", icon:"🐉", tag:"Graded Card · CGC 9 · Pokemon TCG", name:"CGC 9 Rayquaza V 107/172 Japanese VSTAR Universe", price:16.56, img:null, outOfStock:true,
   imgs:["images/rayquaza-v-front.jpg"],
   desc:"Rayquaza V, Japanese VSTAR Universe 107/172, CGC 9 MINT. Graded and slabbed, in mint condition. Free glow bracelet with this Pokémon card order."},
  {id:"cat-vulpix", slug:"vulpix-v", ebay:"168819002299", icon:"🦊", tag:"Graded Card · CGC 8.5 · Pokemon TCG", name:"CGC 8.5 Alolan Vulpix V 033/195 Silver Tempest", price:18.40, img:null,
   imgs:["images/vulpix-v-front.jpg","images/vulpix-v-display.jpg","images/vulpix-v-back.jpg","images/vulpix-v-closeup.jpg"],
   desc:"Alolan Vulpix V, Silver Tempest 033/195 Holo, CGC 8.5 NM/MINT+. Comes with the dark slab bumper. Free glow bracelet with this Pokémon card order."},
  /* Copperajah draft — approved $15.00 price, NOT posted to eBay yet. Drafts are
     hidden from the public shop (2026-12-04); flip draft:false to list it. */
  {id:"cat-copperajah", slug:"copperajah-cgc10", ebay:null, icon:"🐘", tag:"Graded Card · CGC 10 · Pokemon TCG", name:"CGC 10 Copperajah ex 088/071 Japanese Snow Hazard", price:13.80, img:null, draft:true,
   imgs:["images/copperajah-ex-front.jpg"],
   desc:"Draft listing — approved price $15.00, not posted to eBay yet. CGC GEM MINT 10, cert 6102490197, 300 HP, Snow Hazard 088/071 Super Rare Holo."},
  /* New slabs — photographed, not priced yet. comingSoon: show photo + assessment, no price, not buyable. */
  /* cat-spearow removed Dec 19, 2026 — Chris: the listing's picture never
     deployed live (the URL serves the homepage HTML, not the photo), so the
     sold-out listing looked like an error. Listing removed entirely. */
  {id:"cat-grovyle", slug:"grovyle-cgc9", ebay:null, icon:"🦎", tag:"Graded Card · CGC 9 · Pokemon TCG · SOLD OUT", name:"Grovyle — Reverse Holo, CGC 9 MINT", price:null, img:null, outOfStock:true,
   imgs:["images/grovyle-cgc9-front.jpg"],
   desc:"Grovyle, Pokémon (2009), Arceus 39/99, Reverse Holo. Attacks Quick Attack / Cut, 80 HP. CGC MINT 9, cert 6098149057."},
  /* Mega Greninja ex pair — Chaos Rising, raw / ungraded. Ultra Rare
     100/086 is the secret-rare gold-line art; Double Rare 022/086 is
     the regular art. Both ship in a top loader. */
  {id:"cat-greninja-ultra", slug:"mega-greninja-ex-100-086", ebay:null, icon:"🐸", tag:"Raw Card · Ultra Rare · Pokemon TCG", name:"Mega Greninja ex 100/086 — Ultra Rare, Chaos Rising", price:7.36, img:"images/mega-greninja-ex-pair.jpg", shipping_charge:4.00,
   imgs:["images/mega-greninja-ex-pair.jpg","images/mega-greninja-ex-100-086.jpg"],
   variations:[{label:"Card alone (penny sleeve + top loader)", price:7.36},{label:"With color-matched toploader display (+$4.00)", price:11.36}],
   desc:"Mega Greninja ex, Chaos Rising 100/086, Ultra Rare (secret rare). 350 HP, Water, Stage 2, evolves from Frogadier. Ability: Mortal Shuriken. Attack: Ninja Spinner 120+. Raw / ungraded, near-mint. Ships in a top loader for protection. Free glow bracelet with this Pokémon card order."},
  {id:"cat-greninja-double", slug:"mega-greninja-ex-022-086", ebay:null, icon:"🐸", tag:"Raw Card · Double Rare · Pokemon TCG", name:"Mega Greninja ex 022/086 — Double Rare, Chaos Rising", price:3.22, img:"images/mega-greninja-ex-022-086.jpg", shipping_charge:4.00,
   imgs:["images/mega-greninja-ex-022-086.jpg"],
   variations:[{label:"Card alone (penny sleeve + top loader)", price:3.22},{label:"With color-matched toploader display (+$4.00)", price:7.22}],
   desc:"Mega Greninja ex, Chaos Rising 022/086, Double Rare. 350 HP, Water, Stage 2, evolves from Frogadier. Ability: Mortal Shuriken. Attack: Ninja Spinner 120+. Raw / ungraded, near-mint. Ships in a top loader for protection. Free glow bracelet with this Pokémon card order."},
  /* Unpriced inventory (Drive photo map, section C) — assessment-based filler until Ash prices them. */
  {id:"cat-mewtwo-ex", slug:"mewtwo-ex-raw", ebay:null, icon:"🃏", tag:"Raw Card · Pokemon TCG", name:"Mewtwo ex — XY Black Star Promo XY107, Raw (170 HP)", price:46.00, img:null,
   imgs:["images/mewtwo-ex-raw.jpg","images/mewtwo-ex-xy107-promo-display-frame.jpg"],
   variations:[{label:"Card alone (penny sleeve + top loader)", price:46.00},{label:"With color-matched toploader display (+$4.00)", price:50.00}],
   desc:"Mewtwo ex, XY Black Star Promo XY107, 170 HP, Shatter Shot / Damage Change. Pristine condition — this card grades for a lot: a PSA 10 of this exact card sells for $1,050+ (PriceCharting $1,225). Authenticity and shape of the card guaranteed. Comes in a penny sleeve + top loader with the red/white 3D-printed slab bumper on a stand. PLUS a FREE surprise Mew card included with your order. Best Offer accepted — message the shop."},
  {id:"cat-mewtwo-130", slug:"mewtwo-130-raw", ebay:null, icon:"🃏", tag:"Raw Card · Pokemon TCG", name:"Mewtwo — Raw (130 HP)", price:7.36, img:null,
   imgs:["images/mewtwo-130-raw.jpg"],
   variations:[{label:"Card alone (penny sleeve + top loader)", price:7.36},{label:"With color-matched toploader display (+$4.00)", price:11.36}],
   desc:"Raw Mewtwo, 130 HP, attacks Life Sucker (20) / Psy Burn (110). Sleeved. Best Offer accepted — strong grading potential, message the shop."},
  {id:"cat-lycanroc", slug:"lycanroc-raw", ebay:null, icon:"🃏", tag:"Raw Card · Pokemon TCG", name:"Lycanroc — Raw (120 HP)", price:2.76, img:null,
   imgs:["images/lycanroc-raw.jpg"],
   variations:[{label:"Card alone (penny sleeve + top loader)", price:2.76},{label:"With color-matched toploader display (+$4.00)", price:6.76}],
   desc:"Raw Lycanroc, Stage 1, 120 HP. Ability Spike Clad; attack Clamping Fangs 40+. Sleeved."},
  {id:"cat-volcanion", slug:"volcanion-firered", ebay:null, icon:"🃏", tag:"Raw Card · Game", name:"Volcanion Cards + Pokémon FireRed GBA", price:92.00, img:null,
   imgs:["images/volcanion-firered.jpg"],
   desc:"Two Volcanion cards (130 HP, one English, one Japanese) plus a Pokémon FireRed GBA cartridge in a clear case, photographed with an Eevee keychain."},
  /* cat-mimikyu removed Dec 19, 2026 — Chris: the Mimikyu Horror House GX raw listing is gone entirely. */
  {id:"cat-toploader-display", slug:"toploader-display-green", ebay:null, icon:"🖼️", tag:"3D PRINT · Display", name:"3D-Printed Toploader Display Frame — Green", price:15.00, img:null,
   imgs:["images/reshiram-zekrom-gx-charizard.jpg"],
   desc:"Green 3D-printed toploader display frame — holds your card up for display. Frame only; cards shown are for display only and are NOT included. Best Offer accepted — message the shop."},
  {id:"cat-mega-evo", slug:"mega-evolution-packs", ebay:null, icon:"🃏", tag:"Sealed Pack · Pokemon TCG · TEMPORARILY SOLD OUT", name:"Pokémon Mega Evolution Sealed Booster Packs", price:7.36, img:null, outOfStock:true,
   imgs:["images/mega-evolution-pack.jpg"],
   desc:"Sealed Pokémon TCG Mega Evolution booster packs (10 additional game cards), English. TEMPORARILY SOLD OUT (Dec 19, 2026) — restocking, it will be back; the photo stays up to show what was here."},
  {id:"cat-jp-pack", slug:"japanese-pack-pink", ebay:null, icon:"🃏", tag:"Sealed Pack · Pokemon TCG · TEMPORARILY SOLD OUT", name:"Sealed Japanese Booster Pack — Pink/Red Art", price:4.60, img:null, outOfStock:true,
   imgs:["images/japanese-pack-pink.jpg"],
   desc:"Sealed Japanese booster pack, pink/red art, barcode 4 521329 283982. TEMPORARILY SOLD OUT (Dec 19, 2026) — not for sale right now; the photo stays up to show what was here."},
  {id:"cat-babe-ruth", slug:"babe-ruth-tin", ebay:null, icon:"⚾", tag:"Sports Card · Baseball", name:"Babe Ruth Metallic Impressions Collector Tin + 6-Card Set", price:16.56, img:null,
   imgs:["images/babe-ruth-tin.jpg"],
   desc:"Metallic Impressions “Special 6-Card Babe Ruth Edition” collector tin with the 6-card set — batting pose, “NEW YORK” jersey, pitching pose, and holding-bats designs, fronts and backs with bio/stats text."},
  {id:"cat-earthworm-jim", slug:"earthworm-jim-2", ebay:null, icon:"🪱", tag:"Comic · Figure", name:"Earthworm Jim #2 Comic + Figure", price:60.00, img:null,
   imgs:["images/earthworm-jim-2.jpg"],
   desc:"Earthworm Jim #2 (Marvel) front cover plus a small Earthworm Jim figure."},
  {id:"cat-buster-sword", slug:"buster-sword-keychain", ebay:null, icon:"🔑", tag:"Keychain", name:"Cloud's Buster Sword Keychain (Final Fantasy VII)", price:15.00, img:null,
   imgs:["images/buster-sword-keychain.jpg"],
   desc:"Black metal Buster Sword keychain."},
  {id:"cat-shield", slug:"pokemon-shield-switch-loose", ebay:null, icon:"🎮", tag:"Video Game · Loose Cart", name:"Pokémon Shield — Nintendo Switch, Loose Cartridge Only", price:27.59, img:null,
   imgs:["images/pokemon-shield-cart-1.jpg","images/pokemon-shield-cart-2.jpg","images/pokemon-shield-cart-3.jpg","images/pokemon-shield-cart-loose.jpg"],
   desc:"Pokémon Shield (2019) for Nintendo Switch — loose cartridge only, no case or box. Tested working. Fair eBay loose price — recent sold listings $25–$35."},
  {id:"cat-deadlands-lot", slug:"deadlands-lot-25", ebay:null, icon:"🃏", tag:"TCG Lot · Deadlands", name:"Deadlands TCG — Shrink-Wrapped Lot, 25 Cards", price:11.04, img:null,
   imgs:["images/placeholder.svg"],
   desc:"25 Deadlands cards, shrink-wrapped as a lot. Best quantity for a playable / collectible starter lot — 25 cards, mixed."},
  /* (2026-12-21, Chris) custom-mini card showed the same Beholder photo as the Beholder card — now a real photo of an actual custom miniature print. */
  {id:"cat-custom-mini", slug:"custom-mini", ebay:null, icon:"♟", tag:"Custom Miniature", name:"Custom Tabletop Mini — Choose a Type or Design Your Own", price:12.00, img:null,
   imgs:["images/horror-miniature-chained-figure-1.jpg"],
   variations:[{label:"Standard mini — from $12", price:12.00},{label:"Beholder — $20", price:20.00},{label:"Dragon — $25", price:25.00},{label:"Knight / Paladin — $18", price:18.00},{label:"Wizard — $18", price:18.00},{label:"Rogue — $18", price:18.00},{label:"Design your own — $25", price:25.00}],
   desc:"Order a custom tabletop mini: pick a type — Beholder, Dragon, Knight/Paladin, Wizard, Rogue — or design your own and describe it in the custom order form. Printed to order."},
  {id:"cat-trimui-smart-pro", slug:"trimui-smart-pro-modded", ebay:null, icon:"🎮", tag:"Handheld · Modded TSP", name:"TSP — Modded Trimui Smart Pro (CrossMix, 128GB Card)", price:101.20, img:null,
   imgs:["images/trimui-smart-pro-black.jpg","images/trimui-smart-pro.jpg"],
   variations:[{label:"Fully decked out — everything included", price:101.20},{label:"Machine only — no case, no wrist strap", price:87.40},{label:"Machine only + pink case", price:96.60},{label:"Machine only + wrist strap", price:92.00}],
   desc:"Modded TSP (Trimui Smart Pro) — better than stock. CrossMix OS installed, fresh 128GB name-brand microSD (stock card replaced). Big 4.96-inch 720p screen, RGB-lit sticks, 5000mAh battery. Plays PS1, PSP, DS and more full speed, plus Morrowind, GTA and PC classics via PortMaster. Loaded with free ports and cool stuff. Fully decked out ($101.20) comes with everything — pink protective case + wrist strap included. Machine only ($87.40) is just the handheld — add the pink case for $9.20 or the wrist strap for $4.60. Modded to order — ready to play out of the box. (we do not condone piracy of any kind)"},
  {id:"cat-ambyrg", slug:"modded-ambyrg-rg476h", ebay:null, icon:"🎮", tag:"Handheld · Modded AmbyRG", name:"Modded AmbyRG — 120Hz Android Handheld in All Its Glory", price:193.20, img:null, badge:"🔥 Hot Seller!",
   imgs:["images/rg476h-ad-1-hero.png","images/rg476h-ad-2-specs-1.png","images/rg476h-ad-3-specs-2.png","images/rg476h-ad-4-gameplay.png","images/rg476h-ad-5-protection.png","images/anbernic-rg476h-rgb.jpg"],
   variations:[{label:"Black", price:193.20},{label:"Indigo", price:193.20},{label:"Retro Gray", price:193.20}],
   desc:"A poor man’s Steam Deck — better than anything you’ll find in this country. Be one of the few who own a machine this powerful, modded to add even more functionality when it arrives. The ultimate fully moddable alternative to a Switch — cheaper, better features, and way more customization, for less cost overall, since all you need to pay for is the console and me modding it to your taste. See the real photo in the gallery — I use mine like a desktop, too. Immediate payment required. 12-day money-back guarantee. Modded AmbyRG in all its glory. Gorgeous 4.7-inch 120Hz touchscreen, RGB backlit sticks that glow blue, pink and cyan, Hall-effect sticks, 8GB RAM + 128GB storage, Android 13. Plays PS2, GameCube, 3DS, PSP and Dreamcast, plus Android apps and PC games via Winlator (Oblivion runs at low settings). Fresh name-brand microSD (stock card replaced), tuned OS and programs pre-installed to your taste. Modded to order — ready to play out of the box. Ordered a modded one? Message Rare Candy Reserve on Facebook and tell us how you want your console customized — OS, programs, setup, anything. We order your unit when you buy and mod it to your wants when it arrives in the mail, then ship it out to you. Please allow a little extra time. (we do not condone piracy of any kind)"},
  {id:"cat-bricktsp", slug:"bricktsp-modded", ebay:null, icon:"🎮", tag:"Handheld · Modded BrickTSP", name:"BrickTSP — Modded Pocket Handheld (CrossMix, 128GB Card)", price:96.60, img:null,
   imgs:["images/bricktsp.jpg"],
   variations:[{label:"Fully decked out — everything included", price:96.60},{label:"Machine only — no case, no wrist strap", price:82.80},{label:"Machine only + protective case", price:92.00},{label:"Machine only + wrist strap", price:87.40}],
   desc:"BrickTSP — a pocket-size vertical handheld, modded and ready to play. CrossMix OS installed, fresh 128GB name-brand microSD (stock card replaced). Sharp 3.2-inch 4:3 screen, 3000mAh battery, WiFi + Bluetooth. Plays PS1, SNES, Genesis, GBA and more full speed, plus light N64/Dreamcast. Loaded with free ports and cool stuff. Fully decked out ($96.60) comes with everything — protective case + wrist strap included. Machine only ($82.80) is just the handheld — add the protective case for $9.20 or the wrist strap for $4.60. Modded to order — ready to play out of the box. (we do not condone piracy of any kind)"},
  {id:"cat-nds-tsp", slug:"nds-tsp-modded", ebay:null, icon:"🎮", tag:"Handheld · Modded NDS TSP", name:"NDS TSP — Dual-Screen Handheld, Tested Working (DS + GBA)", price:96.60, img:null,
   imgs:["images/nds-tsp.jpg"],
   variations:[{label:"Fully decked out — everything included", price:96.60},{label:"Machine only — no case, no wrist strap", price:82.80},{label:"Machine only + protective case", price:92.00},{label:"Machine only + wrist strap", price:87.40}],
   desc:"NDS TSP — the classic dual-screen handheld, cleaned, tested and ready to play. Two screens, touch screen, dual slots — plays DS games AND Game Boy Advance cartridges. Both screens tested, touch screen responsive, buttons and speakers checked. Fully decked out ($96.60) comes with everything — fresh battery if the old one is weak, charger, stylus + protective case included. Machine only ($82.80) is the handheld + charger — add the protective case for $9.20 or the wrist strap for $4.60. Tested working before it ships. (we do not condone piracy of any kind)"},
  {id:"cat-tsp-slide", slug:"tsp-slide-modded", ebay:null, icon:"🎮", tag:"Handheld · Modded TSP SLIDE", name:"TSP SLIDE — Modded Flip Handheld (muOS, 128GB Card)", price:96.60, img:null,
   imgs:["images/tsp-slide.jpg"],
   variations:[{label:"Fully decked out — everything included", price:96.60},{label:"Machine only — no case, no wrist strap", price:82.80},{label:"Machine only + protective case", price:92.00},{label:"Machine only + wrist strap", price:87.40}],
   desc:"TSP SLIDE — the flip handheld, modded and ready to play. Folds closed to protect the screen in your pocket or bag, flips open to play. muOS installed, fresh 128GB name-brand microSD (stock card replaced). Crisp 3.5-inch 4:3 screen, 3300mAh battery, WiFi + Bluetooth, mini HDMI out. Plays GBA, NES, SNES, Genesis and PS1 full speed, plus light N64. Loaded with free ports and cool stuff. Fully decked out ($96.60) comes with everything — protective case + wrist strap included. Machine only ($82.80) is just the handheld — add the protective case for $9.20 or the wrist strap for $4.60. Modded to order — ready to play out of the box. (we do not condone piracy of any kind)"},
  {id:"cat-amby-glow", slug:"amby-glow", ebay:null, icon:"🎮", tag:"Handheld · Modded Amby Glow", name:"Amby Glow — Modded AMOLED Flagship (Dimensity 8300)", price:337.00, img:null,
   imgs:["images/amby-glow.jpg"],
   variations:[{label:"Modded — fully decked out (case + wrist wrap + anti-shock case)", price:337.00},{label:"Modded — machine only", price:317.00},{label:"Stock — unmodded, ordered when you buy (allow extra time)", price:277.00}],
   desc:"A poor man’s Steam Deck — better than anything you’ll find in this country. Be one of the few who own a machine this powerful, modded to add even more functionality when it arrives. Immediate payment required. 12-day money-back guarantee. Amby Glow — the brightest screen in the lineup. Big 5.48-inch AMOLED at 1920×1080, Dimensity 8300 chip, 8GB RAM + 128GB storage (12GB + 256GB available), Android 14. RGB-lit capacitive sticks, Hall triggers, 6-axis gyro, active fan + heat-pipe cooling, USB-C 1080p out, 27W fast charging, 5500mAh battery. Plays PS2, GameCube, Wii and light Switch, plus Android apps and PC games via Winlator. Fresh name-brand microSD (stock card replaced), tuned OS and programs pre-installed to your taste. Decked-out version has the case applied, wrist wrap installed, and anti-shock case included. Modded to order — ready to play out of the box. Stock version is unmodded and ordered when you buy — please allow a little extra time. Ordered a modded one? Message Rare Candy Reserve on Facebook and tell us how you want your console customized — OS, programs, setup, anything. We order your unit when you buy and mod it to your wants when it arrives in the mail, then ship it out to you. Please allow a little extra time. (we do not condone piracy of any kind)"},
  {id:"cat-amby-metal", slug:"amby-metal", ebay:null, icon:"🎮", tag:"Handheld · Modded Amby Metal", name:"Amby Metal — Modded Metal Flagship (Dimensity 8300)", price:385.00, img:null,
   imgs:["images/amby-metal.jpg"],
   variations:[{label:"Modded — fully decked out (case + wrist wrap + anti-shock case)", price:385.00},{label:"Modded — machine only", price:365.00},{label:"Stock — unmodded, ordered when you buy (allow extra time)", price:325.00}],
   desc:"A poor man’s Steam Deck — better than anything you’ll find in this country. Be one of the few who own a machine this powerful, modded to add even more functionality when it arrives. Immediate payment required. 12-day money-back guarantee. Amby Metal — CNC aluminum alloy body, premium in the hand. Gorgeous 4.7-inch 120Hz touchscreen, Dimensity 8300 chip, 12GB RAM + 256GB storage, Android 14, 5300mAh battery with 27W charging, Wi-Fi 6E. Plays PS2, GameCube, Wii and light Switch, plus Android apps and PC games via Winlator. Fresh name-brand microSD (stock card replaced), tuned OS and programs pre-installed to your taste. Silicone protective case included, plus case + wrist strap on the decked-out version. Modded to order — ready to play out of the box. Stock version is unmodded and ordered when you buy — please allow a little extra time. Ordered a modded one? Message Rare Candy Reserve on Facebook and tell us how you want your console customized — OS, programs, setup, anything. We order your unit when you buy and mod it to your wants when it arrives in the mail, then ship it out to you. Please allow a little extra time. (we do not condone piracy of any kind)"},
  {id:"cat-amby-slide", slug:"amby-slide", ebay:null, icon:"🎮", tag:"Handheld · Modded Amby Slide", name:"Amby Slide — Modded Slide-Out Handheld (120Hz)", price:193.20, img:null,
   imgs:["images/amby-slide.jpg"],
   variations:[{label:"Modded — fully decked out (case + wrist wrap + anti-shock case)", price:193.20},{label:"Modded — machine only", price:174.80},{label:"Stock — unmodded, ordered when you buy (allow extra time)", price:138.00}],
   desc:"A poor man’s Steam Deck — better than anything you’ll find in this country. Be one of the few who own a machine this powerful, modded to add even more functionality when it arrives. Immediate payment required. 12-day money-back guarantee. Amby Slide — the controls slide out, PSP Go-style, and tuck away for your pocket. Gorgeous 4.7-inch 120Hz touchscreen, Unisoc T820 chip, 8GB RAM + 128GB storage, Android 13, 5000mAh battery. Capacitive Hall joysticks, TF card up to 2TB. Plays PS2, GameCube, 3DS and light Wii, plus Android apps and PC games via Winlator. Fresh name-brand microSD (stock card replaced), tuned OS and programs pre-installed to your taste. Decked-out version has the case applied, wrist wrap installed, and anti-shock case included. Modded to order — ready to play out of the box. Stock version is unmodded and ordered when you buy — please allow a little extra time. Ordered a modded one? Message Rare Candy Reserve on Facebook and tell us how you want your console customized — OS, programs, setup, anything. We order your unit when you buy and mod it to your wants when it arrives in the mail, then ship it out to you. Please allow a little extra time. (we do not condone piracy of any kind)"},
  {id:"cat-amby-vert", slug:"amby-vert", ebay:null, icon:"🎮", tag:"Handheld · Modded Amby Vert", name:"Amby Vert — Modded Vertical Handheld (T820)", price:230.00, img:null,
   imgs:["images/amby-vert.jpg"],
   variations:[{label:"Modded — fully decked out (case + wrist wrap + anti-shock case)", price:230.00},{label:"Modded — machine only", price:193.20},{label:"Stock — unmodded, ordered when you buy (allow extra time)", price:156.40}],
   desc:"A poor man’s Steam Deck — better than anything you’ll find in this country. Be one of the few who own a machine this powerful, modded to add even more functionality when it arrives. Immediate payment required. 12-day money-back guarantee. Amby Vert — the vertical powerhouse. 4-inch 960×720 multi-touch screen, Unisoc T820 chip, 8GB RAM + 128GB storage, Android 13, 5500mAh battery (about 8 hours). Big-angle 3D Hall joysticks, RGB lighting, 6-axis gyro, fan + heat-pipe cooling, USB-C 1080p out. Plays PS2, GameCube and 3DS, plus Android apps and PC games via Winlator. Fresh name-brand microSD (stock card replaced), tuned OS and programs pre-installed to your taste. Decked-out version has the case applied, wrist wrap installed, and anti-shock case included. Modded to order — ready to play out of the box. Stock version is unmodded and ordered when you buy — please allow a little extra time. Ordered a modded one? Message Rare Candy Reserve on Facebook and tell us how you want your console customized — OS, programs, setup, anything. We order your unit when you buy and mod it to your wants when it arrives in the mail, then ship it out to you. Please allow a little extra time. (we do not condone piracy of any kind)"},
  {id:"cat-amby-cube", slug:"amby-cube", ebay:null, icon:"🎮", tag:"Handheld · Modded Amby Cube", name:"Amby Cube — Modded Square-Screen Handheld (T820)", price:177.56, img:null,
   imgs:["images/amby-cube.jpg"],
   variations:[{label:"Modded — fully decked out (case + wrist wrap + anti-shock case)", price:177.56},{label:"Modded — machine only", price:159.16},{label:"Stock — unmodded, ordered when you buy (allow extra time)", price:122.36}],
   desc:"A poor man’s Steam Deck — better than anything you’ll find in this country. Be one of the few who own a machine this powerful, modded to add even more functionality when it arrives. Immediate payment required. 12-day money-back guarantee. Amby Cube — the square one. 3.95-inch 720×720 touchscreen, Unisoc T820 chip, 8GB RAM + 128GB storage, Android 13, 5200mAh battery (about 7 hours). Hall sticks + Hall triggers, 16M-color RGB joystick lighting, 6-axis gyro, active fan cooling, USB-C 1080p out. Plays PS2, GameCube, Wii and light 3DS, plus Android apps and PC games via Winlator. Fresh name-brand microSD (stock card replaced), tuned OS and programs pre-installed to your taste. Decked-out version has the case applied, wrist wrap installed, and anti-shock case included. Modded to order — ready to play out of the box. Stock version is unmodded and ordered when you buy — please allow a little extra time. Ordered a modded one? Message Rare Candy Reserve on Facebook and tell us how you want your console customized — OS, programs, setup, anything. We order your unit when you buy and mod it to your wants when it arrives in the mail, then ship it out to you. Please allow a little extra time. (we do not condone piracy of any kind)"},
  {id:"cat-amby-big", slug:"amby-big", ebay:null, icon:"🎮", tag:"Handheld · Modded Amby Big", name:"Amby Big — Modded Big-Screen Handheld (Snapdragon)", price:189.52, img:null,
   imgs:["images/amby-big.jpg"],
   variations:[{label:"4GB — Modded — fully decked out (case + wrist wrap + anti-shock case)", price:189.52},{label:"4GB — Modded — machine only", price:171.12},{label:"8GB — Modded — fully decked out (case + wrist wrap + anti-shock case)", price:230.00},{label:"8GB — Modded — machine only", price:193.20},{label:"4GB — Stock — unmodded, ordered when you buy (allow extra time)", price:134.32},{label:"8GB — Stock — unmodded, ordered when you buy (allow extra time)", price:156.40}],
   desc:"A poor man’s Steam Deck — better than anything you’ll find in this country. Be one of the few who own a machine this powerful, modded to add even more functionality when it arrives. Immediate payment required. 12-day money-back guarantee. Amby Big — the biggest screen here. 5.5-inch 1920×1080 multi-touch screen, Snapdragon G1 Gen 2 chip, 4GB or 8GB RAM + 64GB or 128GB storage, Android 14, 6000mAh battery (about 8 hours), 18W charging. 3D Hall joysticks + Hall triggers, 16M-color RGB stick lighting, active cooling. Plays PS2, GameCube, Wii and 3DS, plus Android apps and PC games via Winlator. Fresh name-brand microSD (stock card replaced), tuned OS and programs pre-installed to your taste. Decked-out versions have the case applied, wrist wrap installed, and anti-shock case included. Modded to order — ready to play out of the box. Stock versions are unmodded and ordered when you buy — please allow a little extra time. Ordered a modded one? Message Rare Candy Reserve on Facebook and tell us how you want your console customized — OS, programs, setup, anything. We order your unit when you buy and mod it to your wants when it arrives in the mail, then ship it out to you. Please allow a little extra time. (we do not condone piracy of any kind)"},
  {id:"cat-amby-duo", slug:"amby-duo", ebay:null, icon:"🎮", tag:"Handheld · Modded Amby Duo", name:"Amby Duo — Modded Dual-Screen Handheld", price:151.80, img:null,
   imgs:["images/amby-duo.jpg"],
   variations:[{label:"Modded — fully decked out (case + wrist wrap + anti-shock case)", price:151.80},{label:"Modded — machine only", price:133.40},{label:"Stock — unmodded, ordered when you buy (allow extra time)", price:96.60}],
   desc:"A poor man’s Steam Deck — better than anything you’ll find in this country. Be one of the few who own a machine this powerful, modded to add even more functionality when it arrives. Immediate payment required. 12-day money-back guarantee. Amby Duo — two screens, the way DS games were meant to be played. Dual 4-inch IPS touch screens, Rockchip RK3568 chip, 3GB RAM + 32GB storage, Android 14 / Linux dual OS, 4000mAh battery (about 6 hours). Capacitive stylus included, Hall switch puts it to sleep when you close it, TF card up to 2TB. Plays DS natively plus PS1, N64 and light 3DS/Dreamcast. Fresh name-brand microSD (stock card replaced), tuned OS and programs pre-installed to your taste. Decked-out version has the case applied, wrist wrap installed, and anti-shock case included. Modded to order — ready to play out of the box. Stock version is unmodded and ordered when you buy — please allow a little extra time. Ordered a modded one? Message Rare Candy Reserve on Facebook and tell us how you want your console customized — OS, programs, setup, anything. We order your unit when you buy and mod it to your wants when it arrives in the mail, then ship it out to you. Please allow a little extra time. (we do not condone piracy of any kind)"},
  {id:"cat-amby-flip", slug:"amby-flip-modded", ebay:null, icon:"🎮", tag:"Handheld · Modded Amby FLIP", name:"Amby FLIP — Modded Flip Handheld (Android 12, 3.5-inch Touchscreen)", price:96.60, img:null,
   imgs:["images/amby-flip-v2-01-lead.jpg?v=e3ab3ca","images/amby-flip-v2-02-specs.jpg","images/amby-flip-v2-03-box.jpg"],
   variations:[{label:"Polar Black — Modded, machine only", price:96.60},{label:"Aurora Silver — Modded, machine only", price:96.60},{label:"Polar Black + Bag — Modded, machine only + carry bag", price:105.80}],
   desc:"A poor man’s Steam Deck — better than anything you’ll find in this country. Be one of the few who own a machine this powerful, modded to add even more functionality when it arrives. Immediate payment required. 12-day money-back guarantee. Amby FLIP — the flip handheld. Flip it open to play, spin the screen, close it up and it doubles as a clock. Gorgeous 3.5-inch IPS touchscreen at 720×720, Unisoc Tiger T618 chip, 3GB RAM + 32GB storage, Android 12, 2000mAh battery. WiFi 5 + Bluetooth 5.0, USB-C DAC to 3.5mm headphone jack, high-fidelity stereo speakers, D-pad joystick mapping, swappable high/low L2/R2 shoulder buttons. Plays PS2, Wii, GameCube, 3DS, PSP, Dreamcast, Saturn, PS1, DS, N64, Arcade, NeoGeo, GBA, GBC, GB, SNES, NES, Genesis, Master System, Game Gear, MSX, PC Engine, WonderSwan and N-Gage, plus Android games and PC games via streaming. Four ways to play: cast to TV like a home console, stream and play AAA titles, handheld mode, or Wi-Fi multiplayer with a friend. Switch watch faces, raise a virtual pet, and grab games with the RixelHK game downloader and AI assistant. Fresh name-brand microSD (stock card replaced), tuned OS and programs pre-installed to your taste. Modded to order — ready to play out of the box. Choose Polar Black (aluminum alloy + ABS plastic), Aurora Silver (full aluminum alloy), or Polar Black + Bag with the carry bag included. In the box: console, USB charging cable, lanyard, high shoulder buttons (L2/R2), user manual, color box, screen protector — bag variant adds the bag. Ordered a modded one? Message Rare Candy Reserve on Facebook and tell us how you want your console customized — OS, programs, setup, anything. We order your unit when you buy and mod it to your wants when it arrives in the mail, then ship it out to you. Please allow a little extra time. Buyer pays shipping. (we do not condone piracy of any kind)"},
  {id:"cat-amby-pro", slug:"amby-pro", ebay:null, icon:"🎮", tag:"Handheld · Modded Amby Pro", name:"Amby Pro — Modded Dual-Boot Handheld", price:187.68, img:null,
   imgs:["images/amby-pro.jpg"],
   variations:[{label:"Modded — fully decked out (case + wrist wrap + anti-shock case)", price:187.68},{label:"Modded — machine only", price:169.28},{label:"Stock — unmodded, ordered when you buy (allow extra time)", price:132.48}],
   desc:"A poor man’s Steam Deck — better than anything you’ll find in this country. Be one of the few who own a machine this powerful, modded to add even more functionality when it arrives. Immediate payment required. 12-day money-back guarantee. Amby Pro — two systems in one. 5.5-inch 1920×1080 touchscreen, Rockchip RK3576 chip, 4GB RAM + 64GB storage, Android 14 / Linux dual-boot, 5000mAh battery, Wi-Fi 6. Hall joysticks. Plays PS2, GameCube and 3DS, plus Android apps and PC games via Winlator. Fresh name-brand microSD (stock card replaced), tuned OS and programs pre-installed to your taste. Decked-out version has the case applied, wrist wrap installed, and anti-shock case included. Modded to order — ready to play out of the box. Stock version is unmodded and ordered when you buy — please allow a little extra time. Ordered a modded one? Message Rare Candy Reserve on Facebook and tell us how you want your console customized — OS, programs, setup, anything. We order your unit when you buy and mod it to your wants when it arrives in the mail, then ship it out to you. Please allow a little extra time. (we do not condone piracy of any kind)"},
  {id:"cat-amby-mini", slug:"amby-mini", ebay:null, icon:"🎮", tag:"Handheld · Modded Amby Mini", name:"Amby Mini — Modded Square Pocket Handheld", price:118.68, img:null,
   imgs:["images/amby-mini.jpg?v=bf93f61"],
   variations:[{label:"Modded — fully decked out (case + wrist wrap + anti-shock case)", price:118.68},{label:"Modded — machine only", price:100.28},{label:"Stock — unmodded, ordered when you buy (allow extra time)", price:63.48}],
   desc:"A poor man’s Steam Deck — better than anything you’ll find in this country. Be one of the few who own a machine this powerful, modded to add even more functionality when it arrives. Immediate payment required. 12-day money-back guarantee. Amby Mini — the little square one. 3.95-inch 720×720 screen (1:1, perfect for arcade and Game Boy), Allwinner H700 chip, 1GB RAM + 16GB storage, Linux, 3800mAh battery (about 6.5 hours). 16M-color RGB joystick lighting, Sega-style D-pad, dual TF slots to 512GB, Wi-Fi + Bluetooth. Plays PS1, N64 and light Dreamcast, plus some PSP. Fresh name-brand microSD (stock card replaced), tuned OS and programs pre-installed to your taste. Decked-out version has the case applied, wrist wrap installed, and anti-shock case included. Modded to order — ready to play out of the box. Stock version is unmodded and ordered when you buy — please allow a little extra time. Ordered a modded one? Message Rare Candy Reserve on Facebook and tell us how you want your console customized — OS, programs, setup, anything. We order your unit when you buy and mod it to your wants when it arrives in the mail, then ship it out to you. Please allow a little extra time. (we do not condone piracy of any kind)"},
  {id:"cat-amby-micro", slug:"amby-micro", ebay:null, icon:"🎮", tag:"Handheld · Modded Amby Micro", name:"Amby Micro — Modded Micro Pocket Handheld", price:93.84, img:null,
   imgs:["images/amby-micro.jpg"],
   variations:[{label:"Modded — fully decked out (case + wrist wrap + anti-shock case)", price:93.84},{label:"Modded — machine only", price:75.44},{label:"Stock — unmodded, ordered when you buy (allow extra time)", price:38.64}],
   desc:"A poor man’s Steam Deck — better than anything you’ll find in this country. Be one of the few who own a machine this powerful, modded to add even more functionality when it arrives. Immediate payment required. 12-day money-back guarantee. Amby Micro — fits in a coin pocket. 2.83-inch 640×480 screen, Allwinner H700 chip, 1GB RAM + 16GB storage, Linux, 3100mAh battery (about 8 hours). HD TV-out, vibration motor, dual TF slots to 512GB. No Wi-Fi — this one is all about the games in your pocket. Plays PS1, N64 and light Dreamcast, plus PSP. Fresh name-brand microSD (stock card replaced), tuned OS and programs pre-installed to your taste. Decked-out version has the case applied, wrist wrap installed, and anti-shock case included. Modded to order — ready to play out of the box. Stock version is unmodded and ordered when you buy — please allow a little extra time. Ordered a modded one? Message Rare Candy Reserve on Facebook and tell us how you want your console customized — OS, programs, setup, anything. We order your unit when you buy and mod it to your wants when it arrives in the mail, then ship it out to you. Please allow a little extra time. (we do not condone piracy of any kind)"},
  {id:"cat-amby-retro", slug:"amby-retro", ebay:null, icon:"🎮", tag:"Handheld · Modded Amby Retro", name:"Amby Retro — Modded GBA-Style Vertical Handheld", price:114.08, img:null,
   imgs:["images/amby-retro.jpg"],
   variations:[{label:"Modded — fully decked out (case + wrist wrap + anti-shock case)", price:114.08},{label:"Modded — machine only", price:95.68},{label:"Stock — unmodded, ordered when you buy (allow extra time)", price:58.88}],
   desc:"A poor man’s Steam Deck — better than anything you’ll find in this country. Be one of the few who own a machine this powerful, modded to add even more functionality when it arrives. Immediate payment required. 12-day money-back guarantee. Amby Retro — the Game Boy-shaped one. 3.4-inch 720×480 screen, Allwinner H700 chip, 1GB RAM + 16GB storage, Linux, 3500mAh battery (about 7 hours). Extra X/Y + L2/R2 buttons, HDMI TV-out, vibration motor, dual TF slots to 512GB, Wi-Fi + Bluetooth. Plays PS1, N64 and light Dreamcast. Fresh name-brand microSD (stock card replaced), tuned OS and programs pre-installed to your taste. Decked-out version has the case applied, wrist wrap installed, and anti-shock case included. Modded to order — ready to play out of the box. Stock version is unmodded and ordered when you buy — please allow a little extra time. Ordered a modded one? Message Rare Candy Reserve on Facebook and tell us how you want your console customized — OS, programs, setup, anything. We order your unit when you buy and mod it to your wants when it arrives in the mail, then ship it out to you. Please allow a little extra time. (we do not condone piracy of any kind)"},
  /* --- New listings — 2026-11-16 (Chris's batch: MCR vinyl, Pi + NES shell, death whistle, octopus, Sonic clock, Gengar stand, coin holder, used games) --- */
  {id:"cat-mcr-vinyl", slug:"mcr-vinyl-three-cheers", ebay:null, icon:"🎵", tag:"Vinyl · Used — NM Record", name:"My Chemical Romance — Three Cheers for Sweet Revenge (Vinyl)", price:20.00, img:null,
   imgs:["images/mcr-vinyl.jpg"],
   desc:"My Chemical Romance — Three Cheers for Sweet Revenge on vinyl. Record is NM, case was opened, record played once. Buyer pays shipping."},
  {id:"cat-pi-nes", slug:"raspberry-pi-nes-shell", ebay:null, icon:"🍓", tag:"Raspberry Pi · Modded + Printed Shell", name:"Your first Raspberry Pi + NES shell printed (other options available) pre installed extra parts!", price:59.80, img:null,
   imgs:["images/pi-nes-shell.jpg","images/pi-gpio-diagram.jpg"],
   variations:[{label:"Raspberry Pi 3B+ — with printed NES shell + modding", price:59.80},{label:"Raspberry Pi 4B+ — with printed NES shell + modding", price:87.40}],
   desc:"Your first Raspberry Pi, in a 3D-printed NES-style shell, modded to work exactly how you need it. Custom firmware and a personalized OS with a boot splash screen of your design or mine. Heatsink(s) installed in the critical places. Power cord is optional — message the shop if you need one. Shell printed in PETG. Good for servers, app dev and developer tools, a mini PC, retro gaming, a relay, hosting your own website for free, or blocking ads on all devices on your network. The modding and the custom shell are what set it apart — you pay for the Pi and the work. Buyer pays shipping."},
  /* (2026-12-21, Chris) whistle photo: the flimsy chain was replaced with the real braided rope cord (masked edit of the cord region only, metadata stripped); original photo file kept in place. */
  {id:"cat-death-whistle", slug:"aztec-death-whistle", ebay:null, icon:"💀", tag:"3D PRINT · Replica", name:"Aztec Death Whistle — 3D Printed Replica", price:8.00, img:null,
   imgs:["images/death-whistle-rope.jpg"],
   desc:"3D-printed replica of the actual Aztec death whistle. Comes with a braided rope authentic necklace. Available in aged or new bone feel and look. Terrifying sound when blown. Buyer pays shipping."},
  {id:"cat-octopus-holder", slug:"octopus-holder", ebay:null, icon:"🐙", tag:"3D PRINT · Mounted Holder", name:"3D Printed Octopus Holder — Screw / Bolt Mounted", price:15.00, img:null,
   imgs:["images/octopus-holder.jpg"],
   desc:"3D-printed octopus holder, screw or bolt mounted. Holds vases, drink cans, or mini hookahs — that is what it was made for, besides soda cans — and it works for controllers and remotes too. Super sturdy, made on demand. Buyer pays shipping."},
  {id:"cat-sonic-clock", slug:"sonic-alarm-clock", ebay:null, icon:"🦔", tag:"Alarm Clock · SEGA", name:"Sonic the Hedgehog Alarm Clock (SEGA)", price:18.40, img:null,
   imgs:["images/sonic-clock-front.jpg","images/sonic-clock-back.jpg"],
   desc:"Sonic the Hedgehog twin-bell alarm clock by SEGA. Blue bells, Sonic on the dial, ©SEGA on the back. See the photos for condition — front and back shown. Buyer pays shipping."},
  {id:"cat-gengar-stand", slug:"gengar-shadow-stand", ebay:null, icon:"👻", tag:"3D PRINT · Display Stand", name:"Gengar Shadow Display Stand — 3D Printed", price:8.00, img:null,
   imgs:["images/gengar-shadow-stand.jpg","images/gengar-ex-display.jpg"],
   desc:"3D-printed Gengar shadow display stand — Gengar, Haunter, and Gastly silhouettes in a round frame with bats and bare branches. Stand only — the graded card and figure in the other photo are NOT included. Perfect for showing off a Gengar slab. Buyer pays shipping."},
  {id:"cat-coin-holder", slug:"coin-case-slip-holder", ebay:null, icon:"🪙", tag:"Coin Display · 3D Printed", name:"Coin Case Slip Holder — Charizard + Zekrom Coins", price:15.00, img:null,
   imgs:["images/coin-holders-wide.jpg","images/coin-charizard.jpg","images/coin-zekrom.jpg","images/coin-holders-bracelets.jpg"],
   desc:"Two Pokémon coins in 3D-printed slip holders — Charizard and Zekrom — so you can display your coins in card cases. One listing: both coins and both holders included. Buyer pays shipping."},
  {id:"cat-used-games", slug:"used-games", ebay:null, icon:"🎮", tag:"Video Games · Used", name:"Used Games — Loose", price:11.04, img:null,
   imgs:["images/minecraft-ps3-case.jpg","images/minecraft-ps3-label.jpg","images/minecraft-ps3-back.jpg"],
   variations:[{label:"Minecraft — PlayStation 3 Edition (loose disc)", price:11.04},{label:"Just Dance Wii combo", price:13.80}],
   desc:"Used games, loose — priced for loose condition. Pick your game from the dropdown. Minecraft PS3 Edition is the loose disc in a clear case (front, label, and back shown). Just Dance Wii combo: a real photo is coming — message the shop for exactly what is in the combo. Pokémon Shield is listed on its own — see the standalone Pokémon Shield listing. Looking for sealed games? Sealed packs are in the catalog too — look for the “Sealed Pack” tag. Buyer pays shipping."},
  /* ---- Dec 4, 2026 inventory (58 item groups from the Drive "Inventory" folder) ----
     Prices are DRAFT mint values from sleeved-cards-price-list-DRAFT.md — Chris sets the
     final prices on Drive and the site prices get synced to those after. comingSoon =
     photographed, not priced yet (shows "Price coming soon", not buyable). The 8% Christmas
     sale was NOT applied to these draft prices — flag for Chris when he sets finals.
     Duplicates were NOT created: Gengar ex CGC 9, PlusPower PSA 9, Sunflora CGC Pristine 10
     and Mewtwo-EX XY107 were already listed, so only their new photos were added above. */
  {id:"cat-genesect-ex-jp", slug:"genesect-ex-japanese-119-193", ebay:null, icon:"🃏", tag:"Raw Card · Pokemon TCG", name:"Genesect ex — Japanese MEGA Dream ex 119/193, Double Rare", price:0.28, img:null,
   imgs:["images/genesect-ex-japanese-119-193-front.jpg","images/genesect-ex-japanese-119-193-back.jpg","images/genesect-ex-japanese-119-193-display-frame-1.jpg"],
   variations:[{label:"Card alone (penny sleeve + top loader)", price:0.28},{label:"With color-matched toploader display (+$4.00)", price:4.28}],
   desc:"Genesect ex, Japanese, MEGA Dream ex set, 119/193, Double Rare. HP 220. Ability Metal Signal, attack Protect Charge 150. Illustrated by 5ban Graphics. They are all mint and 100% authentic and in toploaders and sleeves and come shipped that way in a protector to ensure safe handling if they want to grade them. You can opt out when placing the order in notes or email me specifically or leave a message here on the site!"},
  {id:"cat-flygon-ex", slug:"flygon-ex-106-191", ebay:null, icon:"🃏", tag:"Raw Card · Pokemon TCG", name:"Flygon ex — Surging Sparks 106/191", price:0.60, img:null,
   imgs:["images/flygon-ex-106-191-front.jpg","images/flygon-ex-yanmega-binder-pair.jpg"],
   variations:[{label:"Card alone (penny sleeve + top loader)", price:0.60},{label:"With color-matched toploader display (+$4.00)", price:4.60}],
   desc:"Flygon ex, Surging Sparks 106/191. HP 310. Attacks Reversing Storm 130 and Sonic Peridot. They are all mint and 100% authentic and in toploaders and sleeves and come shipped that way in a protector to ensure safe handling if they want to grade them. You can opt out when placing the order in notes or email me specifically or leave a message here on the site!"},
  {id:"cat-yanma", slug:"yanma-006-185", ebay:null, icon:"🃏", tag:"Raw Card · Pokemon TCG", name:"Yanma — Vivid Voltage 006/185", price:0.11, img:null,
   imgs:["images/yanma-006-185-front.jpg","images/yanma-yanmega-binder-pair.jpg"],
   variations:[{label:"Card alone (penny sleeve + top loader)", price:0.11},{label:"With color-matched toploader display (+$4.00)", price:4.11}],
   desc:"Yanma, Vivid Voltage 006/185. HP 80. Attacks U-turn 10 and Cutting Wind 60. They are all mint and 100% authentic and in toploaders and sleeves and come shipped that way in a protector to ensure safe handling if they want to grade them. You can opt out when placing the order in notes or email me specifically or leave a message here on the site!"},
  {id:"cat-yanmega", slug:"yanmega-007-189", ebay:null, icon:"🃏", tag:"Raw Card · Pokemon TCG", name:"Yanmega — Astral Radiance 007/189", price:0.12, img:null,
   imgs:["images/yanmega-007-189-front.jpg","images/yanma-yanmega-binder-pair.jpg","images/flygon-ex-yanmega-binder-pair.jpg"],
   variations:[{label:"Card alone (penny sleeve + top loader)", price:0.12},{label:"With color-matched toploader display (+$4.00)", price:4.12}],
   desc:"Yanmega, Astral Radiance 007/189, Stage 1 (evolves from Yanma). HP 120. Attacks Razor Wing 30 and Wide Wing 40+. Illustrated by Masakazu Fukuda. They are all mint and 100% authentic and in toploaders and sleeves and come shipped that way in a protector to ensure safe handling if they want to grade them. You can opt out when placing the order in notes or email me specifically or leave a message here on the site!"},
  {id:"cat-grimmsnarl-ex", slug:"marnies-grimmsnarl-ex-136-182", ebay:null, icon:"🃏", tag:"Raw Card · Pokemon TCG", name:"Marnie's Grimmsnarl ex — Destined Rivals 136/182", price:0.58, img:null,
   imgs:["images/marnies-grimmsnarl-ex-136-182-front.jpg","images/marnies-grimmsnarl-ex-136-182-back.jpg"],
   variations:[{label:"Card alone (penny sleeve + top loader)", price:0.58},{label:"With color-matched toploader display (+$4.00)", price:4.58}],
   desc:"Marnie's Grimmsnarl ex, Destined Rivals 136/182. HP 320. Ability Punk Up, attack Shadow Bullet 180. Illustrated by PLANETA Mochizuki. They are all mint and 100% authentic and in toploaders and sleeves and come shipped that way in a protector to ensure safe handling if they want to grade them. You can opt out when placing the order in notes or email me specifically or leave a message here on the site!"},
  {id:"cat-mesprit-ir", slug:"mesprit-204-191-illustration-rare", ebay:null, icon:"🃏", tag:"Raw Card · Pokemon TCG", name:"Mesprit — Surging Sparks 204/191, Illustration Rare", price:12.49, img:null,
   imgs:["images/mesprit-204-191-illustration-rare-front.jpg"],
   variations:[{label:"Card alone (penny sleeve + top loader)", price:12.49},{label:"With color-matched toploader display (+$4.00)", price:16.49}],
   desc:"Mesprit, Surging Sparks 204/191, Illustration Rare (gold star). HP 70. Attacks Full Heart and Guardian Burst 160. Illustrated by HYOGONOSUKE. Known as 'The Being of Emotion.' They are all mint and 100% authentic and in toploaders and sleeves and come shipped that way in a protector to ensure safe handling if they want to grade them. You can opt out when placing the order in notes or email me specifically or leave a message here on the site!"},
  {id:"cat-thundurus", slug:"thundurus-070-197", ebay:null, icon:"🃏", tag:"Raw Card · Pokemon TCG", name:"Thundurus — Obsidian Flames 070/197", price:0.14, img:null,
   imgs:["images/thundurus-070-197-front.jpg","images/thundurus-landorus-binder-pair.jpg"],
   variations:[{label:"Card alone (penny sleeve + top loader)", price:0.14},{label:"With color-matched toploader display (+$4.00)", price:4.14}],
   desc:"Thundurus, Obsidian Flames 070/197. HP 110. Ability Adverse Weather, attack Gigantic Bolt 140. Illustrated by GOSSAN. They are all mint and 100% authentic and in toploaders and sleeves and come shipped that way in a protector to ensure safe handling if they want to grade them. You can opt out when placing the order in notes or email me specifically or leave a message here on the site!"},
  {id:"cat-landorus", slug:"landorus-105-196", ebay:null, icon:"🃏", tag:"Raw Card · Pokemon TCG", name:"Landorus — Lost Origin 105/196", price:0.19, img:null,
   imgs:["images/landorus-105-196-front.jpg","images/thundurus-landorus-binder-pair.jpg"],
   variations:[{label:"Card alone (penny sleeve + top loader)", price:0.19},{label:"With color-matched toploader display (+$4.00)", price:4.19}],
   desc:"Landorus, Lost Origin 105/196. HP 120. Attacks Slap Push 20 and Smashing Edge 130. Illustrated by KEIICHIRO ITO. They are all mint and 100% authentic and in toploaders and sleeves and come shipped that way in a protector to ensure safe handling if they want to grade them. You can opt out when placing the order in notes or email me specifically or leave a message here on the site!"},
  {id:"cat-zekrom", slug:"zekrom-060-185", ebay:null, icon:"🃏", tag:"Raw Card · Pokemon TCG", name:"Zekrom — Vivid Voltage 060/185", price:1.00, img:null,
   imgs:["images/dec5-25-zekrom-060-185.jpg"],
   variations:[{label:"Card alone (penny sleeve + top loader)", price:1.00},{label:"With color-matched toploader display (+$4.00)", price:5.00}],
   desc:"Zekrom, Vivid Voltage 060/185. HP 130. Attacks Slash 30 and Wild Shock 130. Illustrated by hatachu. ALL loose cards come in a FREE penny sleeve AND top loader. Every card is mint condition or it is not sold — top loader + penny sleeve brand new and transparent on both sides, 9.5-grade worthy or not sold. Bundles receive a FREE 3D printed display for your favorite top loader card or cards — stand, display, or mount — or a slab holder display stand with a Pokeball featured in any color you choose. Just buy more than one item and you qualify!"},
  {id:"cat-poltchageist", slug:"poltchageist-021-167", ebay:null, icon:"🃏", tag:"Raw Card · Pokemon TCG", name:"Poltchageist — Trick or Trade 2024 (Twilight Masquerade 021/167)", price:1.00, originalPrice:1.09, img:null,
   imgs:["images/poltchageist-021-167-display-frame-1.jpg","images/poltchageist-021-167-display-frame-2.jpg"],
   variations:[{label:"Card alone (penny sleeve + top loader)", price:1.00},{label:"With color-matched toploader display (+$4.00)", price:5.00}],
   desc:"Poltchageist — Trick or Trade 2024, the Halloween spook-or-treat edition! This is the stamped Halloween printing of the Twilight Masquerade 021/167 card — look for the pumpkin Pikachu stamp on the art. HP 40. Attacks: Tea Server (put a Basic Energy card from your discard pile into your hand) and Surprise Attack 30 (flip a coin — if tails, this attack does nothing). Poltchageist looks like a regional form of Sinistea, but it was recently discovered that the two Pokémon are entirely unrelated. We carry entire lines of Halloween cards and other promo cards — check the shop for the full set! ALL loose cards come in a FREE penny sleeve AND top loader. Every card is mint condition or it is not sold — top loader + penny sleeve brand new and transparent on both sides, 9.5-grade worthy or not sold. Bundles receive a FREE 3D printed display for your favorite top loader card or cards — stand, display, or mount — or a slab holder display stand with a Pokeball featured in any color you choose. Just buy more than one item and you qualify! Photo note: only the Poltchageist card is for sale — the Mewtwo ex in the black frame behind it and the pink Jigglypuff figure in front are NOT included."},
  {id:"cat-mega-chandelure-ex", slug:"mega-chandelure-ex-038-084", ebay:null, icon:"🃏", tag:"Raw Card · Pokemon TCG", name:"Mega Chandelure ex — Pitch Black 038/084, Double Rare", price:0.63, img:null,
   imgs:["images/dec5-26-chandelure-front.jpg","images/mega-chandelure-ex-038-084-front.jpg","images/display-table-01.jpg"],
   variations:[{label:"Card alone (penny sleeve + top loader)", price:0.63},{label:"With color-matched toploader display (+$4.00)", price:4.63}],
   desc:"Mega Chandelure ex, Pitch Black 038/084, Double Rare. HP 350. Attacks Binding Flame and Phantom Maze 130+. Art by 5ban Graphics. They are all mint and 100% authentic and in toploaders and sleeves and come shipped that way in a protector to ensure safe handling if they want to grade them. You can opt out when placing the order in notes or email me specifically or leave a message here on the site!"},
  {id:"cat-detective-pikachu-lot", slug:"detective-pikachu-9-card-lot", ebay:null, icon:"🃏", tag:"Raw Card · Pokemon TCG", name:"Detective Pikachu 9-Card Binder Page (Lot)", price:9.99, img:null,
   imgs:["images/detective-pikachu-binder-page-9-cards.jpg"],
   desc:"Detective Pikachu set 9-card binder page, all 9 cards: Magikarp 6/18, Lickitung 16/18, Greninja, Jigglypuff, Detective Pikachu 10/18, Morelull, Psyduck, Snubbull, Bulbasaur. Sold as one lot. They are all mint and 100% authentic and in toploaders and sleeves and come shipped that way in a protector to ensure safe handling if they want to grade them. You can opt out when placing the order in notes or email me specifically or leave a message here on the site!"},
  {id:"cat-suicune-ex-cgc85", slug:"suicune-ex-cgc-8-5", ebay:null, icon:"💧", tag:"Graded Card · CGC 8.5 · Pokemon TCG", name:"Suicune ex — CGC 8.5, Pokemon TCG Classic 010/034", price:5.50, img:null,
   imgs:["images/suicune-ex-cgc-8-5-front.jpg","images/suicune-ex-cgc-8-5-back.jpg"],
   desc:"Suicune ex, Pokemon (2023), Trading Card Game Classic 010/034, Blastoise & Suicune ex Deck, Holo. CGC 8.5 NM/MINT+, cert 6167599047. Ships in its slab, in a protector."},
  /* Dec 5, 2026 — Michael Jordan, ONE listing with a dropdown (Chris):
     choose the card, the photo + price follow the pick. #65 $4.99, #30
     (MVP) $4.25, McDonald's #55 (Dream Team) $5.25. Each variation carries
     its own photo(s); updateVarPrice swaps the main photo on pick. */
  {id:"cat-jordan", slug:"michael-jordan-hoops", ebay:null, icon:"🏀", tag:"Raw Card · Basketball", name:"Michael Jordan — Choose Your Card (Hoops #65 / #30 MVP / McDonald's #55)", price:4.99, img:null,
   imgs:["images/michael-jordan-hoops-65-1990-front.jpg"],
   variations:[
     {label:"1990-91 NBA Hoops #65 — Chicago Bulls", price:4.99, img:"images/michael-jordan-hoops-65-1990-front.jpg", imgs:["images/michael-jordan-hoops-65-1990-front.jpg"]},
     {label:"1991-92 NBA Hoops #30 (MVP) — PSA 10 $400–425", price:4.25, img:"images/jordan-hoops-30-1991-front.jpg", imgs:["images/jordan-hoops-30-1991-front.jpg"]},
     {label:"1991 Hoops McDonald's #55 (1992 USA Dream Team)", price:5.25, img:"images/jordan-mcdonalds-55-1991-front.jpg", imgs:["images/jordan-mcdonalds-55-1991-front.jpg","images/dec5-59-jordan-back-55.jpg"]}],
   desc:"Michael Jordan — three cards, one listing. Choose your card: 1990-91 NBA Hoops #65 (Chicago Bulls, Guard — small circular sticker bottom-left over the Hoops logo, visible in photo), 1991-92 NBA Hoops #30, the MVP card (PSA 10 of this card is $400–425), or 1991 Hoops McDonald's #55, the 1992 USA Dream Team card (in a blue one-touch magnetic holder). Raw, mint, in a top loader. ALL loose cards come in a FREE penny sleeve AND top loader. Every card is mint condition or it is not sold — top loader + penny sleeve brand new and transparent on both sides, 9.5-grade worthy or not sold. Bundles receive a FREE 3D printed display for your favorite top loader card or cards — stand, display, or mount — or a slab holder display stand with a Pokeball featured in any color you choose. Just buy more than one item and you qualify!"},
  {id:"cat-larry-bird-sticker", slug:"larry-bird-fleer-sticker-4", ebay:null, icon:"🏀", tag:"Raw Card · Basketball", name:"Larry Bird — 1987-88 Fleer Sticker #4", price:5.00, img:null,
   imgs:["images/larry-bird-fleer-sticker-4-front.jpg","images/larry-bird-fleer-sticker-4-front-2.jpg","images/larry-bird-fleer-sticker-4-front-3.jpg","images/larry-bird-fleer-sticker-4-front-4.jpg","images/larry-bird-fleer-sticker-4-back.jpg"],
   desc:"Larry Bird, 1987-88 Fleer Sticker #4, Boston Celtics, Forward. 'BEND AND PEEL' top-right, '4 OF 11'. Raw, mint, in a top loader. They are all mint and 100% authentic and in toploaders and sleeves and come shipped that way in a protector to ensure safe handling if they want to grade them. You can opt out when placing the order in notes or email me specifically or leave a message here on the site!"},
  /* Dec 5, 2026 — Magic Johnson + Pikachu display: ONE listing in BOTH the
     sports and Pokémon sections (tag carries "basketball" + "pokemon tcg"
     so both chips match). $50.00 raw per Chris (Dec 5) — his display price,
     not the card's standalone value. The Larry Bird + Jordan cards and the
     Mewtwo ex in the photo are display only and NOT included. 8% Christmas
     sale: pre-sale $54.35 (54.35 × 0.92 = $50.00), so originalPrice 54.35
     on the item and both variations. */
  {id:"cat-magic-johnson", slug:"magic-johnson-fleer-all-stars-4", ebay:null, icon:"🏀", tag:"Raw Card · Basketball · Pokemon TCG", name:"Magic Johnson + Pikachu Display — Choose Your Card (Fleer All-Stars #4 / Pikachu 40 HP)", price:50.00, originalPrice:54.35, img:null,
   imgs:["images/dec5-29-magic-johnson-pikachu-display.jpg"],
   variations:[{label:"Magic Johnson — 1990-91 Fleer All-Stars #4", price:50.00, originalPrice:54.35},{label:"Pikachu — 40 HP (original)", price:50.00, originalPrice:54.35}],
   desc:"Choose ONE card: Magic Johnson, 1990-91 Fleer All-Stars #4 (Earvin Johnson, Lakers, Guard — mint, raw) OR the original Pikachu, 40 HP, Base Set (Gnaw 10 / Thunder Jolt 30). BUNDLE DEAL: Bundle 3 or more cards together (including Magic Johnson) and spend $100 or more, and the Magic Johnson card is $20 OFF — just $30! Message me when you bundle and I'll apply it. ALL loose cards come in a FREE penny sleeve AND top loader. Every card is mint condition or it is not sold — top loader + penny sleeve brand new and transparent on both sides, 9.5-grade worthy or not sold. Bundles receive a FREE 3D printed display for your favorite top loader card or cards — stand, display, or mount — or a slab holder display stand with a Pokeball featured in any color you choose. Just buy more than one item and you qualify! The Larry Bird and Jordan cards in the photo are for display only and are not included."},
  {id:"cat-turok-valiant-1", slug:"turok-dinosaur-hunter-1-valiant-1993", ebay:null, icon:"🦖", tag:"Comic", name:"Turok: Dinosaur Hunter #1 — Valiant, July 1993", price:null, img:null, comingSoon:true, draft:true,
   imgs:["images/turok-dinosaur-hunter-1-valiant-1993-front.jpg","images/turok-dinosaur-hunter-1-valiant-1993-back.jpg"],
   desc:"Turok: Dinosaur Hunter #1, Valiant, July 1993, $3.50 cover. Bagged and boarded. Price coming soon — the shop is checking whether this copy is separate from the Turok lot already listed."},
  {id:"cat-turok-dynamite-01", slug:"turok-dynamite-01", ebay:null, icon:"🦖", tag:"Comic", name:"Turok (Dynamite) #01 — Blood Hunt", price:null, img:null, comingSoon:true, draft:true,
   imgs:["images/turok-dynamite-01-front.jpg","images/turok-dynamite-01-back.jpg"],
   desc:"Turok (Dynamite) #01, 'Blood Hunt', by Chuck Wendig / Alvaro Barrabosa. Bagged and boarded. Price coming soon — the shop is checking whether this copy is separate from the Turok lot already listed."},
  {id:"cat-turok-dynamite-02", slug:"turok-dynamite-02", ebay:null, icon:"🦖", tag:"Comic", name:"Turok (Dynamite) #02 — Blood Hunt", price:null, img:null, comingSoon:true, draft:true,
   imgs:["images/turok-dynamite-02-front.jpg","images/turok-dynamite-02-back.jpg"],
   desc:"Turok (Dynamite) #02, 'Blood Hunt'. Bagged and boarded. Price coming soon — the shop is checking whether this copy is separate from the Turok lot already listed."},
  {id:"cat-turok-dynamite-03", slug:"turok-dynamite-03", ebay:null, icon:"🦖", tag:"Comic", name:"Turok (Dynamite) #03 — Blood Hunt", price:null, img:null, comingSoon:true, draft:true,
   imgs:["images/turok-dynamite-03-front.jpg","images/turok-dynamite-03-back.jpg","images/turok-dynamite-03-back-2.jpg"],
   desc:"Turok (Dynamite) #03, 'Blood Hunt'. Bagged and boarded. Price coming soon — the shop is checking whether this copy is separate from the Turok lot already listed."},
  {id:"cat-earthworm-jim-2", slug:"earthworm-jim-2-marvel", ebay:null, icon:"🪱", tag:"Comic", name:"Earthworm Jim #2 — Marvel Absurd", price:null, img:null, comingSoon:true, draft:true,
   imgs:["images/earthworm-jim-2-marvel-front.jpg","images/earthworm-jim-2-marvel-front-2.jpg","images/earthworm-jim-2-marvel-back.jpg","images/earthworm-jim-2-marvel-back-2.jpg"],
   desc:"Earthworm Jim #2, Marvel Absurd. Bagged and boarded. Price coming soon — the shop is checking whether this copy is separate from the Earthworm Jim comic + figure listing."},
  {id:"cat-storm-4", slug:"storm-4-marvel-1996", ebay:null, icon:"🌩️", tag:"Comic", name:"Storm #4 — Marvel, May '96", price:null, img:null, comingSoon:true, draft:true,
   imgs:["images/storm-4-marvel-1996-front.jpg","images/storm-4-marvel-1996-back.jpg"],
   desc:"Storm #4, Marvel, May '96, 'Before I Die...' Bagged and boarded. Price coming soon."},
  {id:"cat-classic-xmen-28", slug:"classic-x-men-28", ebay:null, icon:"❌", tag:"Comic", name:"Classic X-Men #28 — Dec", price:null, img:null, comingSoon:true, draft:true,
   imgs:["images/classic-x-men-28-front.jpg","images/classic-x-men-28-back.jpg"],
   desc:"Classic X-Men #28, Dec, $1.25 cover, 'Cry for the Children'. Bagged and boarded. Price coming soon — the shop is checking whether this copy is separate from the X-Men starter lot already listed."},
  {id:"cat-xforce-1", slug:"x-force-1", ebay:null, icon:"❌", tag:"Comic", name:"X-Force #1", price:null, img:null, comingSoon:true, draft:true,
   imgs:["images/x-force-1-front.jpg","images/x-force-1-back.jpg"],
   desc:"X-Force #1. Bagged and boarded. Price coming soon — the shop is checking whether this copy is separate from the X-Men starter lot already listed."},
  {id:"cat-genx-1", slug:"generation-x-1", ebay:null, icon:"❌", tag:"Comic", name:"Generation X #1 — Sept, X-Men Deluxe", price:null, img:null, comingSoon:true, draft:true,
   imgs:["images/generation-x-1-front.jpg","images/generation-x-1-back.jpg"],
   desc:"Generation X #1, Sept, X-Men Deluxe. Bagged and boarded. Price coming soon — the shop is checking whether this copy is separate from the X-Men starter lot already listed."},
  {id:"cat-genx-15", slug:"generation-x-15", ebay:null, icon:"❌", tag:"Comic", name:"Generation X #15 — Mar '96", price:null, img:null, comingSoon:true, draft:true,
   imgs:["images/generation-x-15-front.jpg","images/generation-x-15-back.jpg","images/generation-x-15-back-2.jpg"],
   desc:"Generation X #15, Mar '96. Bagged and boarded. Price coming soon — the shop is checking whether this copy is separate from the X-Men starter lot already listed."},
  /* Dec 5, 2026 — Spectrum drum pad priced: closest comp is the Pyle PTED09
     8-pad kit with foot pedals, $192.99 at Target; this unit is branded
     "Spectrum", NOT confirmed as a Pyle — do not list it as one. New, with
     2 plug-in foot pedals + headset + mic + power cable. Price = 8% off the
     Pyle anchor: $192.99 × 0.92 = $177.55. Chris-adjustable — confirm the
     exact brand/model off the back label. */
  {id:"cat-drumpad-spectrum", slug:"spectrum-8-pad-drum-controller", ebay:null, icon:"🥁", tag:"Games & Tech · Electronic Drum Pad", name:"Spectrum 8-Pad Electronic Drum Pad — New, with Foot Pedals + Headset + Mic", price:177.55, originalPrice:192.99, img:null,
   imgs:["images/dec5-09-spectrum-drum-controller.jpg","images/spectrum-8-pad-drum-controller-midi-pedals.jpg","images/spectrum-8-pad-drum-controller-closeup.jpg"],
   desc:"Spectrum 8-pad electronic drum pad — brand new, with two plug-in foot pedals, a headset, a mic, and the power cable. Eight touch pads with built-in sounds and kits. Shown with a red MIDI controller and a Line 6 pedal in one shot (those are for scale — the drum pad, pedals, headset, mic and cable are what is for sale). Brand is Spectrum as shown on the unit — not a Pyle, even though the closest comparable kit is the Pyle PTED09."},
  /* Dec 6, 2026 — Konami sealed item: new clearer photo (IMG_8234) shows the
     pack + green $5 tag. Now live at $5.00 (the tag price). The set and
     edition can't be read through the wrap, so the description says so
     plainly. Tag carries "unopened" + "yu-gi-oh" for the category. */
  {id:"cat-konami-sealed", slug:"konami-sealed-item", ebay:null, icon:"🃏", tag:"Sealed Pack · Yu-Gi-Oh! · Unopened", name:"Konami Yu-Gi-Oh Booster Pack — Sealed (Green $5 Tag)", price:5.00, img:null,
   imgs:["images/konami-yugioh-booster-pack.jpg","images/dec5-08-konami-yugioh-booster-sealed.jpg"],
   desc:"Sealed Konami Yu-Gi-Oh booster pack in shrink wrap with a green $5 tag — a Yu-Gi-Oh card back is visible through the wrap. Multiple cards inside, including first edition cards, all in mint condition. The set and edition can't be read through the wrap, so it is sold as-is."},
  /* Dec 6, 2026 — RCR repack booster packs (Chris's Dec 6 plan). Deadlands:
     15 cards, hard to find. Football: 20 retro cards. Both are sealed in a
     3D-printed RCR pack box + shrink wrap + tag, and tear open like a pack.
     Prices are Slabb's recommendation — Chris sets the final numbers. */
  {id:"cat-deadlands-booster", slug:"deadlands-booster-pack", ebay:null, icon:"🃏", tag:"Booster Pack · Deadlands · Unopened", name:"Deadlands Booster Pack — RCR Repack (15 Cards)", price:14.99, img:null,
   imgs:["images/deadlands-booster-pack.jpg"],
   desc:"A Rare Candy Reserve booster pack — 15 Deadlands cards, chosen at random, sealed in a 3D-printed RCR pack box and shrink-wrapped with a tag. Tear it open to reveal your cards. These are hard-to-find older cards, so every pack is a real pull. This is an RCR-made repack, not a factory-sealed product."},
  {id:"cat-football-booster", slug:"retro-football-booster-pack", ebay:null, icon:"🏈", tag:"Booster Pack · Football · Unopened", name:"Retro Football Booster Pack — RCR Repack (20 Cards)", price:9.99, img:null,
   imgs:["images/retro-football-booster-pack.jpg"],
   desc:"A Rare Candy Reserve booster pack — 20 retro football cards, chosen at random, sealed in a 3D-printed RCR pack box and shrink-wrapped with a tag. Tear it open to reveal your cards. This is an RCR-made repack, not a factory-sealed product."},
  /* Dec 6, 2026 — factory-sealed Pokemon Mega Evolution booster pack
     (IMG_6780, two packs in hand). Single pack price, Slabb's call. */
  {id:"cat-mega-evo-pack", slug:"pokemon-mega-evolution-booster-pack", ebay:null, icon:"🃏", tag:"Sealed Pack · Pokemon TCG · TEMPORARILY SOLD OUT", name:"Pokemon Mega Evolution Booster Pack — Sealed", price:5.49, img:null, outOfStock:true,
   imgs:["images/pokemon-mega-evolution-packs.jpg"],
   desc:"Factory-sealed Pokemon Mega Evolution booster pack. Brand new and in mint condition, just as it was the day it was received. TEMPORARILY SOLD OUT (Dec 19, 2026) — restocking, it will be back; the photo stays up to show what was here."},
  /* Dec 6, 2026 — Bernie Kozar single (IMG_8236, Playoff #19, Browns).
     Common card, in a toploader. $1.00, Slabb's call. */
  {id:"cat-bernie-kozar", slug:"bernie-kozar-playoff-19", ebay:null, icon:"🏈", tag:"Sports Card · Football", name:"Bernie Kozar — Playoff #19 (Cleveland Browns)", price:1.00, img:null,
   imgs:["images/bernie-kozar-playoff.jpg"],
   desc:"Bernie Kozar, Playoff #19, Cleveland Browns. In a penny sleeve and top loader, mint condition. They are all mint and 100% authentic and in toploaders and sleeves and come shipped that way in a protector to ensure safe handling if they want to grade them."},
  {id:"cat-deckbox-green-tall", slug:"deck-box-green-tall", ebay:null, icon:"🟩", tag:"TCG Accessories · Deck Box", name:"Green Tall Deck Box — 3D Printed (60 Sleeved Cards + Dice)", price:19.99, img:null,
   imgs:["images/deck-box-green-tall-open-cards.jpg","images/deck-box-green-tall-open-cards-2.jpg","images/deck-box-green-tall-closed.jpg","images/deck-boxes-group-all-three.jpg"],
   desc:"Green tall deck box, 3D printed in-house at Rare Candy Reserve. Base holds 60 sleeved Pokemon cards plus dice room; the lid slides over the top. Made to order — printed after you order, please allow a few days. Photos show the box in hand with cards (cards not included)."},
  /* Dec 5, 2026 — honeycomb-lid deck box repriced per Chris's filename
     instruction (1/$4.50, 2/$7.00, 4/$12.00); was $19.99 — FLAG for Chris
     to confirm the drop. Lid color (purple or green) is now a message-the-
     shop choice, since the dropdown is quantity. */
  {id:"cat-deckbox-honeycomb", slug:"deck-box-honeycomb-lid", ebay:null, icon:"🍯", tag:"TCG Accessories · Deck Box", name:"Honeycomb-Lid Deck Box — 3D Printed (60 Sleeved Cards + Dice)", price:4.50, img:null,
   variations:[{label:"1 deck box", price:4.50},{label:"2 deck boxes", price:7.00},{label:"4 deck boxes", price:12.00}],
   imgs:["images/dec5-03-deck-box-honeycomb-lids-purple-green.jpg","images/deck-box-honeycomb-lids-open-electabuzz-lopunny.jpg","images/deck-box-honeycomb-lid-green-open-electabuzz.jpg","images/deck-box-honeycomb-lid-green-closed.jpg","images/dec5-56-honeycomb-lid-closeup.jpg"],
   desc:"Honeycomb-lid deck box, 3D printed in-house at Rare Candy Reserve. Base holds 60 sleeved Pokemon cards plus dice room; the lid slides over the top. Made to order — printed after you order, please allow a few days. Choose a purple or green lid — message the shop with your color. Photos show the box in hand with cards (cards not included)."},
  /* Dec 5, 2026 — dripping red/white deck box: same 1/$4.50, 2/$7, 4/$12
     pricing as the honeycomb lid — ASSUMED from file 03's filename, FLAG:
     Chris has not confirmed the honeycomb pricing applies to the drip box. */
  {id:"cat-deckbox-drip", slug:"deck-box-red-white-drip", ebay:null, icon:"🩸", tag:"TCG Accessories · Deck Box", name:"Red/White Drip Deck Box — 3D Printed (60 Sleeved Cards + Dice)", price:4.50, img:null,
   variations:[{label:"1 deck box", price:4.50},{label:"2 deck boxes", price:7.00},{label:"4 deck boxes", price:12.00}],
   imgs:["images/deck-box-drip-closed-closeup.jpg","images/deck-box-drip-lid-lift.jpg","images/dec5-05-deck-box-drip-open-poliwag.jpg","images/deck-box-red-white-drip-open-cards.jpg","images/deck-box-red-white-drip-open-cards-2.jpg","images/deck-box-red-white-drip-lid-placement.jpg","images/deck-box-red-white-drip-closed.jpg","images/dec5-01-deck-box-drip-hand.jpg"],
   desc:"Red/white 'drip' deck box, 3D printed in-house at Rare Candy Reserve. Base holds 60 sleeved Pokemon cards plus dice room; the lid slides over the top. Made to order — printed after you order, please allow a few days. Photos show it closed, with the lid lifted, and filled with cards (cards not included)."},
  {id:"cat-display-tower-hex", slug:"card-display-tower-hexagonal", ebay:null, icon:"🗼", tag:"TCG Accessories · Display Tower", name:"Hexagonal Rotating Card Display Tower — 3D Printed", price:null, img:null, comingSoon:true, draft:true,
   imgs:["images/card-display-tower-hexagonal-1.jpg","images/card-display-tower-hexagonal-2.jpg","images/card-display-tower-hexagonal-3.jpg","images/card-display-tower-hexagonal-4.jpg"],
   desc:"Hexagonal rotating card display tower, 3D printed in-house at Rare Candy Reserve — teal, white and multicolor. Made to order. Price coming soon."},
  {id:"cat-display-trifold-cards", slug:"card-display-trifold-with-cards", ebay:null, icon:"🖼️", tag:"TCG Accessories · Display Frame", name:"Tri-Fold Card Display Frame (with Cards) — 3D Printed", price:null, img:null, comingSoon:true, draft:true,
   imgs:["images/card-display-trifold-with-cards.jpg"],
   desc:"Tri-fold card display frame, 3D printed in-house at Rare Candy Reserve. Made to order. Price coming soon. Cards shown are for display only and are NOT included."},
  {id:"cat-display-trifold-blue", slug:"card-display-trifold-empty-blue", ebay:null, icon:"🖼️", tag:"TCG Accessories · Display Frame", name:"Tri-Fold Card Display Frame, Empty (Dark Blue) — 3D Printed", price:null, img:null, comingSoon:true, draft:true,
   imgs:["images/card-display-trifold-empty-blue.jpg"],
   desc:"Tri-fold card display frame (empty, dark blue), 3D printed in-house at Rare Candy Reserve. Made to order. Price coming soon."},
  {id:"cat-display-binder-safe", slug:"card-display-binder-keep-your-cards-safe", ebay:null, icon:"📁", tag:"TCG Accessories · Binder Display", name:"Keep Your Cards Safe 4-Card Binder Display — 3D Printed", price:null, img:null, comingSoon:true, draft:true,
   imgs:["images/card-display-binder-keep-your-cards-safe-1.jpg","images/card-display-binder-keep-your-cards-safe-2.jpg","images/card-display-binder-keep-your-cards-safe-3.jpg"],
   desc:"'Keep Your Cards Safe' 4-card binder display, black, 3D printed in-house at Rare Candy Reserve. Made to order. Price coming soon."},
  {id:"cat-display-stand-9card", slug:"card-display-stand-9-card-grey", ebay:null, icon:"🖼️", tag:"TCG Accessories · Display Stand", name:"Grey 9-Card Tiered Display Stand — 3D Printed", price:null, img:null, comingSoon:true, draft:true,
   imgs:["images/card-display-stand-9-card-grey-1.jpg","images/card-display-stand-9-card-grey-2.jpg","images/card-display-stand-9-card-grey-3.jpg","images/card-display-stand-9-card-grey-4.jpg","images/card-display-stand-9-card-grey-5.jpg"],
   desc:"Grey 9-card tiered display stand, 3D printed in-house at Rare Candy Reserve. Made to order. Price coming soon."},
  {id:"cat-umbreon-deckbox", slug:"umbreon-deck-box-poster", ebay:null, icon:"🌙", tag:"TCG Accessories · Deck Box", name:"Umbreon Deck Box + Poster — 3D Printed (Fan Art)", price:null, img:null, comingSoon:true, draft:true,
   imgs:["images/umbreon-deck-box-poster-1.jpg","images/umbreon-deck-box-poster-2.jpg","images/umbreon-deck-box-photo.jpg"],
   desc:"Umbreon deck box with 'MISSED THE DROP? PRINT IT YOURSELF.' poster, 3D printed in-house at Rare Candy Reserve. Fan-made print using Pokemon and McDonald's marks — unofficial fan art, not affiliated with Nintendo, The Pokemon Company, or McDonald's. Made to order. Price coming soon."},
  {id:"cat-plant-holder", slug:"plant-holder-blue-multi-hole", ebay:null, icon:"🪴", tag:"3D Print · Plant Holder", name:"Blue Multi-Hole Plant Holder — 3D Printed", price:null, img:null, comingSoon:true, draft:true,
   imgs:["images/plant-holder-blue-multi-hole-with-funnel.jpg","images/plant-holder-blue-in-use-bucket.jpg"],
   desc:"Blue multi-hole plant holder, 3D printed in-house at Rare Candy Reserve. In hand — one photo shows it in use in a bucket with plants growing. Price coming soon."},
  {id:"cat-funnel-red", slug:"red-funnel-cup", ebay:null, icon:"🔻", tag:"3D Print · Funnel", name:"Red Funnel / Cup — 3D Printed (Identity TBD)", price:null, img:null, comingSoon:true, draft:true,
   imgs:["images/plant-holder-blue-multi-hole-with-funnel.jpg"],
   desc:"Red funnel/cup, 3D printed in-house at Rare Candy Reserve. The shop is still confirming exactly what this piece is — price coming soon once it's identified."},
  {id:"cat-bust-starry", slug:"bust-statue-starry-base", ebay:null, icon:"🗿", tag:"3D Print · Bust", name:"Black Bust / Statue on Starry Base — 3D Printed", price:null, img:null, comingSoon:true, draft:true,
   imgs:["images/bust-statue-starry-base.jpg"],
   desc:"Black bust/statue on a starry base, 3D printed in-house at Rare Candy Reserve — oval plaque with moon phases and stars, a woman with flowing hair. Made to order. Price coming soon."},
  /* Dec 5, 2026 — guitar wall hangers priced per filename: pack of 2 $8.00,
     pack of 4 $16.00. Durable or money back, instructions included. */
  {id:"cat-guitar-hanger", slug:"guitar-wall-hanger-black", ebay:null, icon:"🎸", tag:"3D Print · Guitar Hanger", name:"Guitar Wall Hangers — 3D Printed (Pack of 2, 4, or 6)", price:8.00, img:null,
   variations:[{label:"Pack of 2", price:8.00},{label:"Pack of 4", price:14.00},{label:"Pack of 6", price:18.00}],
   imgs:["images/guitar-wall-hanger-in-use-red-guitar.jpg","images/guitar-wall-hanger-in-use-neck.jpg","images/guitar-wall-hanger-black-4.jpg","images/dec5-16-guitar-hanger-pack-default.jpg","images/dec5-15-guitar-hanger-closeup.jpg","images/dec5-07-guitar-hanger-in-use.jpg"],
   desc:"Guitar wall hangers, 3D printed in-house at Rare Candy Reserve. Durable or your money back. Comes with instructions. Holds acoustics and electrics, up to 40 lbs each. Each pack comes with two wall-mountable guitar holders per hanger set as shown — pick a pack of 2, a pack of 4, or a pack of 6."},
  {id:"cat-sage-sign", slug:"will-burn-sage-sign", ebay:null, icon:"🌿", tag:"3D Print · Sign", name:"WILL BURN SAGE and Bridges AS NEEDED Sign — 3D Printed", price:null, img:null, comingSoon:true, draft:true,
   imgs:["images/will-burn-sage-sign-1.jpg"],
   desc:"'WILL BURN SAGE and bridges AS NEEDED' sign, 3D printed in-house at Rare Candy Reserve. Made to order. Price coming soon."},
  {id:"cat-footrest-green", slug:"rocking-footrest-green", ebay:null, icon:"🦶", tag:"3D Print · Footrest", name:"Green Rocking Footrest — 3D Printed", price:null, img:null, comingSoon:true, draft:true,
   imgs:["images/rocking-footrest-green-lifestyle.jpg","images/rocking-footrest-green-grey-bg-1.jpg","images/rocking-footrest-green-grey-bg-2.jpg","images/rocking-footrest-green-grey-bg-3.jpg","images/rocking-footrest-green-grey-bg-4.jpg","images/rocking-footrest-green-render-1.jpg","images/rocking-footrest-green-render-2.jpg","images/rocking-footrest-green-render-3.jpg"],
   desc:"Green rocking footrest, 3D printed in-house at Rare Candy Reserve. Made to order. Price coming soon."},
  /* Dec 5, 2026 — fairy houses priced: closest comp is a 3D-printed Christmas
     tree fairy house ornament on Etsy at $14.99 each (LED tea light inside).
     Single = 8% off: $14.99 × 0.92 = $13.79. Bundle tiers are my call —
     FLAG: Chris to confirm the 4- and 6-pack prices. Multi-buy comes with
     FREE optional tough non-metal hooks. */
  {id:"cat-fairy-house", slug:"fairy-house-ornament", ebay:null, icon:"🏠", tag:"Christmas · 3D Print · Fairy House Ornament", name:"Fairy House Ornaments (Pink + Green, Lit Windows) — 3D Printed", price:13.79, originalPrice:14.99, img:null,
   variations:[{label:"1 green fairy house", price:13.79, originalPrice:14.99},{label:"1 pink fairy house", price:13.79, originalPrice:14.99},{label:"Both — 1 green + 1 pink", price:25.00, originalPrice:29.98},{label:"4 houses — 2 green + 2 pink", price:45.00, originalPrice:59.96},{label:"6 houses — 3 green + 3 pink", price:60.00, originalPrice:89.94}],
   imgs:["images/dec5-28-fairy-houses-christmas.jpg","images/fairy-house-ornament-1.jpg","images/fairy-house-ornament-2.jpg","images/fairy-house-ornament-3.jpg","images/fairy-house-ornament-4.jpg"],
   desc:"Fairy house ornaments, pink and green with lit windows, 3D printed in-house at Rare Candy Reserve. They look great on your tree — pop a small LED tea light inside (not included) and the windows glow. Buy more than one and you get FREE optional tough non-metal hooks. Made to order."},
  /* Dec 5, 2026 — honeycomb Christmas baubles priced: 3D-printed baubles on
     Etsy run $10–$20 each (personalized $14.95, fillable $14.50, mimic
     $10.00). Anchor $12.00 each, 8% off = $11.04; set of 3 (one of each
     color) $29.99. FLAG: Chris to confirm. */
  {id:"cat-baubles-honeycomb", slug:"honeycomb-christmas-baubles", ebay:null, icon:"🎄", tag:"Christmas · 3D Print · Ornament", name:"Honeycomb Christmas Baubles — 3D Printed", price:11.04, originalPrice:12.00, img:null,
   variations:[{label:"1 bauble (your color — green, red, or white)", price:11.04, originalPrice:12.00},{label:"Set of 3 — one of each color", price:29.99, originalPrice:36.00}],
   imgs:["images/honeycomb-christmas-baubles-1.jpg","images/dec5-11-ornaments-baubles-2nd.jpg","images/honeycomb-christmas-baubles-2.jpg","images/honeycomb-christmas-baubles-3.jpg","images/honeycomb-christmas-baubles-4.jpg"],
   desc:"Honeycomb Christmas baubles, green / red / white, 3D printed in-house at Rare Candy Reserve. Light, shatterproof, and made to hang on your tree. Made to order — pick one bauble in your color, or a set of three with one of each color."},
  /* Dec 18, 2026 — hideaway twist-top stash ornament, priced per Chris
     Dec 18 23:28 ET (supersedes the Dec 14 staged sheet's $9.99 base):
     1 for $5.00, 2 for $7.00, 3 for $9.00, 4 for $14.00. Quantity is an
     options group (base $5.00 + deltas) so the filament color can be a
     second group; the matching D1 override row (same options JSON) is
     in the push bundle SQL so Square checkout recomputes the same
     totals server-side. Filament colors carry a general circular
     swatch gradient matched to Chris's spool photos Dec 18 — photo-
     sourced filaments are Silk PLA+ (Chris Dec 18 23:31 ET). NO
     filament upcharge deltas here: Chris's stated prices are the
     prices for every color. */
  {id:"cat-hideaway-ornament", slug:"hideaway-twist-top-stash-ornament", ebay:null, icon:"🎄", tag:"Christmas · 3D Print · Hideaway Ornament", name:"Hideaway Twist-Top Stash Ornament — 3D Printed", price:5.00, img:null,
   options:[
    {label:"Quantity", options:[
     {label:"1 ornament", price_delta:0},
     {label:"2 ornaments", price_delta:2},
     {label:"3 ornaments", price_delta:4},
     {label:"4 ornaments", price_delta:9}]},
    filamentColorGroup()
   ],
   imgs:["/api/images?key=images%2Fhideaway-ornament-open.jpg","/api/images?key=images%2Fhideaway-ornament-lid.jpg","/api/images?key=images%2Fhideaway-ornament-inside.jpg"],
   desc:"Hideaway twist-top stash ornament, 3D printed in-house at Rare Candy Reserve. It looks like a Christmas ornament — but the lid twists off and there's a hidden stash compartment inside for small items. Hang it on the tree by the loop on the lid and nobody knows it's a stash box. These are BIG ornaments, printed with around 68 grams of filament each. Pick your quantity, then pick your filament color from the dropdown — the swatches show each filament's general color scheme, and every ornament in your set is printed in the color you choose. Made to order."},
  /* Dec 5, 2026 — foldable gift box priced per filename: any color, pack of 5
     $8.00, pack of 10 $15.00, pack of 20 $16.00. Original photos as-is
     (dark-background batch not approved yet).
     Dec 21, 2026 — Chris: "$8.00 for a set of 5" is the headline offer —
     the name now says Set of 5 so it reads that way on the card, not
     only in the options dropdown. Prices unchanged (already $8.00/5). */
  {id:"cat-giftbox-gable", slug:"gable-gift-box-orange", ebay:null, icon:"🎁", tag:"3D Print · Gift Box", name:"Foldable Gift Boxes — Set of 5, Any Color Choice, 3D Printed", price:8.00, img:null,
   variations:[{label:"Pack of 5", price:8.00},{label:"Pack of 10", price:15.00},{label:"Pack of 20", price:16.00}],
   imgs:["images/dec5-17-gift-box-flat.jpg","images/dec5-18-gift-box-assembled.jpg","images/dec5-19-gift-box-front.jpg"],
   desc:"Foldable gift box, 3D printed in-house at Rare Candy Reserve. Ships flat, folds up into a gable gift box — any color you choose, message the shop with your color. Shown flat, assembled, and from the front. Made to order."},
  {id:"cat-bag-clips", slug:"ornate-bag-clips", ebay:null, icon:"📎", tag:"3D Print · Bag Clip", name:"Ornate Bag Clips (Moth / Skull / Hamsa / Crystal) — 3D Printed", price:null, img:null, comingSoon:true, draft:true,
   imgs:["images/bag-clips-lifestyle-chip-bag.jpg","images/bag-clips-real-photo-white-1.jpg","images/bag-clips-real-photo-white-2.jpg","images/bag-clips-grey-render-1.jpg","images/bag-clips-grey-render-2.jpg","images/bag-clips-grey-render-3.jpg"],
   desc:"Ornate bag clips — moth, skull, Hamsa and crystal designs in red, magenta and white, 3D printed in-house at Rare Candy Reserve. Made to order. Price coming soon."},
  {id:"cat-lighter-knuckle", slug:"lighter-holder-knuckle", ebay:null, icon:"🔥", tag:"3D Print · Lighter Holder", name:"Knuckle-Style Lighter Holders — 3D Printed", price:null, img:null, comingSoon:true, draft:true,
   imgs:["images/lighter-holder-knuckle-black.jpg","images/lighter-holder-knuckle-red.jpg","images/lighter-holder-knuckle-multi.jpg","images/lighter-holder-knuckle-white-grey.jpg"],
   desc:"Knuckle-style lighter holders in black, red, multi and white-grey, 3D printed in-house at Rare Candy Reserve. Made to order. Price coming soon. Website only."},
  /* Dec 5, 2026 — Echo Dot amp shell priced: 3D-printed amp-style Echo Dot
     holders/organizers on Etsy run ~$20–$35 (LionsPrint amp desk organizer
     from $19.98; amp pick holders $8–$23; Echo Dot stands $10–$35). This is
     a full multi-part enclosure (box + grille + knobs + feet), so anchor
     $34.99, 8% off = $32.19. SHELL ONLY — the Echo Dot in the photo is for
     scale and is NOT included. FLAG: Chris to confirm price + Dot status. */
  {id:"cat-mini-amp-marshall", slug:"mini-amp-marshall-tan", ebay:null, icon:"🔊", tag:"3D Print · Speaker Enclosure", name:"Mini Amp / Echo Dot Speaker Enclosure (Tan) — 3D Printed", price:32.19, originalPrice:34.99, img:null,
   imgs:["images/dec5-14-echo-amp-shell-dot-inside.jpg","images/dec5-13-echo-amp-shell-open.jpg","images/dec5-12-echo-amp-shell-assembled.jpg"],
   desc:"'Marshall' mini amp / Echo Dot speaker enclosure, tan, 3D printed in-house at Rare Candy Reserve. Your Echo Dot sits inside the little amp — grille front with script logo, two knobs, and feet. Fan-inspired design — not affiliated with Marshall Amplification. Enclosure/shell only — the Echo Dot shown in the photo is for scale and is NOT included. Made to order."},
  {id:"cat-pipe-yellow", slug:"smoking-pipe-yellow-silicone", ebay:null, icon:"💨", tag:"3D Print · Pipe", name:"Yellow Silicone Smoking Pipe — 3D Printed", price:null, img:null, comingSoon:true, draft:true,
   imgs:["images/smoking-pipe-yellow-silicone.jpg"],
   desc:"Yellow silicone smoking pipe with glass bowl, base embossed 'MASON'. In hand. Price coming soon. Website only."},
  {id:"cat-gengar-figure", slug:"purple-lattice-gengar-figure", ebay:null, icon:"👻", tag:"3D Print · Figure", name:"Purple Lattice Gengar Figure — 3D Printed", price:null, img:null, comingSoon:true, draft:true,
   imgs:["images/gengar-ex-cgc-9-display-with-figure.jpg","images/gengar-ex-cgc-9-display-with-figure-2.jpg"],
   desc:"Purple lattice Gengar figure, 3D printed in-house at Rare Candy Reserve. Made to order. No standalone photos yet — the display photos with the CGC 9 Gengar slab are the only shots for now. Price coming soon."},
  /* ---- Dec 5, 2026 batch (Drive "Ready to list" uploads) ----
     New listings from the Dec 5 morning batch. Prices per Chris's
     filenames / Dec 5 decisions, or researched comps with the math in the
     comment (all under $200, so the 8% Christmas sale is already in the
     listed price where a comp anchor exists — see originalPrice). */
  /* Yanma evolutionary combo — 3 cards (filenames: "three cards total",
     "card 1 of 3"). The 4th photo is the Yanma+Yanmega binder pair, not a
     4th card — no Mega Yanmega ex exists, so there is no 4th card. Priced
     per Chris Dec 5: sum of the individual card prices (Yanma $0.31 +
     Yanmega $0.12 + Flygon ex $0.61 = $1.04 TCGplayer Dec 4), 8% off =
     $0.96 display. Holder add-on +$3.00. Flygon ex does NOT evolve
     from Yanma — it is the full-art anchor of the set. */
  {id:"cat-yanma-combo", slug:"yanma-evolutionary-combo", ebay:null, icon:"🃏", tag:"Raw Card · Pokemon TCG", name:"Yanma Evolutionary Combo — 3-Card Set (Yanma, Yanmega, Flygon ex)", price:0.96, originalPrice:1.04, img:null,
   imgs:["images/dec5-23-yanma-card.jpg","images/dec5-24-yanmega-card.jpg","images/dec5-20-flygon-ex-yanma-combo.jpg","images/dec5-22-yanma-yanmega-binder-pair.jpg"],
   variations:[{label:"Cards only", price:0.96, originalPrice:1.04},{label:"Cards + toploader display stand (your color choice)", price:3.96, originalPrice:4.30}],
   desc:"A 3-card evolutionary combo, in order: (1) Yanma — Vivid Voltage 006/185, reverse holo, 80 HP; (2) Yanmega — Astral Radiance 007/189, Stage 1, 120 HP; (3) Flygon ex — Surging Sparks 106/191, Tera, 310 HP, the full-art anchor of the set. Flygon ex is the set's full-art anchor, not a Yanma evolution. ALL loose cards come in a FREE penny sleeve AND top loader. Every card is mint condition or it is not sold — top loader + penny sleeve brand new and transparent on both sides, 9.5-grade worthy or not sold. Bundles receive a FREE 3D printed display for your favorite top loader card or cards — stand, display, or mount — or a slab holder display stand with a Pokeball featured in any color you choose. Just buy more than one item and you qualify!"},
  /* Poltchageist display frame — the frame is the listing, NOT the card.
     Main photo also shows a Mewtwo frame + a Jigglypuff figure — those are
     NOT included. Priced off the site's own toploader display frame
     ($15.00): 8% off = $13.80; frame + toploader display stand $16.80
     (stand +$3.00). FLAG: Chris to confirm price. */
  {id:"cat-poltchageist-frame", slug:"poltchageist-display-frame", ebay:null, icon:"🖼️", tag:"3D Print · Display Frame · Pokemon TCG", name:"Poltchageist Display Frame — 3D Printed (Frame Only)", price:13.80, originalPrice:15.00, img:null,
   variations:[{label:"Frame only", price:13.80, originalPrice:15.00},{label:"Frame + toploader display stand (your color choice)", price:16.80, originalPrice:18.00}],
   imgs:["images/poltchageist-021-167-display-frame-1.jpg","images/poltchageist-021-167-display-frame-2.jpg","images/dec5-31-poltchageist-frame-angled.jpg","images/dec5-32-poltchageist-frame-topdown.jpg","images/dec5-06-poltchageist-frame-stand.jpg","images/dec5-33-card-back-deckbox-extra.jpg"],
   desc:"Poltchageist display frame, 3D printed in-house at Rare Candy Reserve — green frame that holds your Poltchageist card up for display. This listing is the FRAME ONLY. The Poltchageist card shown in the frame is for display only and is NOT included (the card itself is listed separately), and the Mewtwo frame and Jigglypuff figure in the main photo are NOT included either. Add the optional toploader display stand in your color choice for $3.00 more. Made to order."},
  /* Stackable TCG cases — durable light print, holds sleeved cards, x2 for
     $8.00 (price is for the pack of 2). */
  {id:"cat-stackable-tcg-cases", slug:"stackable-tcg-cases", ebay:null, icon:"🗂️", tag:"TCG Accessories · Deck Box", name:"Stackable TCG Cases — 3D Printed (Pack of 2, Holds Sleeved Cards)", price:8.00, img:null,
   imgs:["images/dec5-21-stackable-tcg-cases.jpg"],
   desc:"Stackable TCG cases, 3D printed in-house at Rare Candy Reserve. Durable light print, envelope-flap style, holds sleeved cards — and they stack. Price is for a pack of 2 cases. Made to order."},
  /* AMS vertical holder — 3D-printed spool holder for the Bambu AMS. Comps:
     printed AMS holders run ~$10–20 (Bambu's own external spool holder is
     $30). Anchor $19.99, 8% off = $18.39. FLAG: Chris to confirm price. */
  {id:"cat-ams-vertical-holder", slug:"bambu-ams-vertical-holder", ebay:null, icon:"🧵", tag:"3D Print · AMS Spool Holder", name:"Bambu AMS Vertical Holder — 3D Printed Spool Holder", price:18.39, originalPrice:19.99, img:null,
   imgs:["images/dec5-67-ams-holder-1.jpg","images/dec5-43-ams-holder-2.jpg"],
   desc:"Bambu AMS vertical holder, 3D printed in-house at Rare Candy Reserve. Holds a filament spool upright next to your AMS so the spool feeds cleanly — shown holding a spool in the photos (filament and AMS not included). Made to order."},
  /* Umbrella pill case — 7-day pill case with sliding top. Big $8.00, small
     $5.00; buy two and get a FREE keycard keychain (optional NFC included);
     all three for $15.00 even. Every order comes with a surprise clearance
     card — never the same. */
  {id:"cat-umbrella-pill-case", slug:"umbrella-pill-case", ebay:null, icon:"☂️", tag:"3D Print · Pill Case", name:"Umbrella 7-Day Pill Case with Sliding Top — 3D Printed", price:5.00, img:null,
   variations:[{label:"Small", price:5.00},{label:"Large", price:8.00},{label:"Small + Large + keycard keychain (all three)", price:15.00}],
   imgs:["images/dec5-45-umbrella-pill-case.jpg","images/dec5-50-umbrella-extra.jpg"],
   desc:"Umbrella 7-day pill case with sliding top, 3D printed in-house at Rare Candy Reserve (Resident Evil Umbrella style). Buy two (big $8.00 and small $5.00) and you get a FREE keycard keychain with optional NFC included, to open doors or unlock whatever. All three for $15.00 even. Every order comes with a surprise clearance card — never the same. Made to order."},
];
const SOON = [
  {icon:"🃏", tag:"Graded Card", name:"PSA 9–10 slab, rotating stock", price:"Priced per card", note:"Listings loading soon"},
  {icon:"📚", tag:"Comic", name:"Mint / NM back issues", price:"Priced per issue", note:"Listings loading soon"},
  {icon:"♟", tag:"Miniature", name:"Custom-printed tabletop mini", price:"From $12", note:"Order via Character Forge"},
  {icon:"🔮", tag:"Planter", name:"Crystal-cluster planter print", price:"From $18", note:"Listings loading soon"},
  {icon:"🥧", tag:"Tech", name:"Printed Raspberry Pi enclosure", price:"From $15", note:"Listings loading soon"},
  {icon:"🎴", tag:"Manga", name:"Volume sets, various series", price:"Priced per volume", note:"Listings loading soon"},
  {icon:"💠", tag:"TCG Singles", name:"Singles across major TCGs", price:"Priced per card", note:"Listings loading soon"},
  {icon:"🗡", tag:"Cosplay", name:"LARP-ready prop weapon", price:"Quote on request", note:""},
];
const SERVICES = [
  ["🧊","High-grade 3D printing","PLA+ and PETG, eco-friendly stock, any color. Full custom jobs welcome."],
  ["🪴","Plant & mycology prints","Crystal planters, mushroom stands, and terrarium pieces printed to order."],
  ["🛡","Graded cards","PSA and CGC 8.5–10, every listing professionally authenticated before it ships."],
  ["🎨","Print-on-demand","Custom color jobs, one-offs, and small batch runs made to spec."],
  ["♟","Miniatures","Tabletop minis and terrain — send a design or pick from our library."],
  ["📖","Comics & manga","Mint and near-mint back issues, trades, and volumes."],
  ["🗡","Cosplay & LARP gear","Props and weapons printed for more than display — built to actually hold up."],
  ["🔧","Tech & gadgets","Printed Raspberry Pi shells, wiring, and small custom electronics builds."],
];
const SLABS = [
  ["images/copperajah-ex-front.jpg","Copperajah ex","Snow Hazard · CGC 10 GEM MINT"],
  ["images/vulpix-v-front.jpg","Alolan Vulpix V","Silver Tempest · CGC 8.5"],
  ["images/sabrina-mr-mime-front.jpg","Sabrina's Mr. Mime","Gym 2, 1999 JP · CGC 9 MINT"],
  ["images/grovyle-cgc9-front.jpg","Grovyle — Reverse Holo","Arceus 39/99 · CGC 9 MINT · SOLD OUT"],
  ["images/rayquaza-v-front.jpg","Rayquaza V","Japanese VSTAR Universe · CGC 9 · SOLD OUT"],
];
const VENDOR = [
  ["🎨","Airbrush & paint-station stands","Sculpted holders to keep airbrushes, paints and tools organized at a booth or bench."],
  ["🗄","Booth shelving inserts","Riser inserts sized to existing shelves for slabs, raw cards or minis."],
  ["🔧","Replacement parts","If you have a discontinued or broken piece, send a picture and measurements and we'll see if it can be modeled."],
];
/* Custom print pricing (Chris, Dec 29, 2026): flat PLA+ rates by
   filament weight ONLY. The old size-first / material-second table
   (Size × PLA Basic / PLA+ / PETG) is removed. PETG carries no price
   here until Chris sets one. Over 100g uses his placeholder line. */
const PRICE_TABLE =
  '<table style="margin:0 auto;text-align:center"><tr><th>Filament weight</th><th>PLA+ price</th></tr>'+
  '<tr><td><b>50 grams and under</b></td><td>$20</td></tr>'+
  '<tr><td><b>Up to 70 grams</b></td><td>$35</td></tr>'+
  '<tr><td><b>Up to 100 grams</b></td><td>$40</td></tr></table>'+
  '<p style="text-align:center;color:var(--muted);margin-top:10px">Over 100 grams? Ask for a quote.</p>';
const money = n => "$" + n.toFixed(2);
const PLACEHOLDER_IMG = "images/placeholder.svg";

/* ---------- shop listing overrides (listing editor) ----------
   Overrides live in D1 (shop_listing_overrides) and are fetched on
   every page load (2.5s timeout — a slow or missing endpoint never
   blocks the shop). They layer over the hardcoded PRODUCTS/CATALOG
   below: same id → name/price/description/photos/options/video/
   shipping replaced; unknown id → appended to CATALOG as a brand-
   new listing. Empty/missing table → hardcoded data renders as before. */
let SHOP_OVERRIDES = [];
let shopOverridesPromise = null;
function loadShopOverrides(){
  if(shopOverridesPromise) return shopOverridesPromise;
  shopOverridesPromise = (async () => {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 2500);
      const r = await fetch("/api/shop-listings", { cache: "no-store", signal: ctrl.signal });
      clearTimeout(t);
      const d = await r.json();
      SHOP_OVERRIDES = (d && Array.isArray(d.listings)) ? d.listings : [];
    } catch(e){ SHOP_OVERRIDES = []; }
    applyShopOverrides();
    return SHOP_OVERRIDES;
  })();
  return shopOverridesPromise;
}
// (2026-12-21, cleanup batch — sweep P2-4) Listing-editor photos live
// in R2. Older override rows carry the bare R2 key form "images/<file>";
// used as a relative URL that resolves to the Pages static fallback
// (homepage HTML), not an image — the Hideaway Ornament card rendered
// broken on the shop grid exactly this way. Rewrite that one form to
// the /api/images route that serves the R2 copy. Full URLs and
// /api/images URLs pass through untouched.
function overridePhotoURL(u){
  if(typeof u === "string" && /^images\//.test(u)) return "/api/images?key=" + encodeURIComponent(u);
  return u;
}
function applyShopOverrides(){
  for(const ov of SHOP_OVERRIDES){
    if(!ov || !ov.id) continue;
    const target = PRODUCTS.find(p => p.id === ov.id) || CATALOG.find(c => c.id === ov.id);
    if(target){
      if(ov.name) target.name = ov.name;
      if(typeof ov.price === "number") target.price = ov.price;
      if(ov.description != null) target.desc = ov.description;
      if(ov.photos && ov.photos.length) target.imgs = ov.photos.slice(0, 4).map(overridePhotoURL);
      if(ov.options) target.options = ov.options;
      if(ov.video !== undefined) target.video = ov.video || null;
      if(typeof ov.shipping === "number") target.shipping_charge = ov.shipping;
      // Mark-sold flag from the listing editor: an override can set it
      // OR clear it (0 clears a hardcoded sold-out flag, so a
      // repurposed listing stops showing "SOLD OUT"). Null means the
      // migration hasn't run yet — leave the hardcoded value alone.
      if(typeof ov.out_of_stock === "number") target.outOfStock = ov.out_of_stock === 1;
    } else {
      CATALOG.push({
        id: ov.id, slug: ov.id, icon: "🛍️", tag: "Shop listing",
        name: ov.name || ov.id, price: (typeof ov.price === "number" ? ov.price : 0),
        desc: ov.description || "",
        imgs: (ov.photos && ov.photos.length ? ov.photos.slice(0, 4).map(overridePhotoURL) : []),
        options: ov.options || null, video: ov.video || null,
        ship: "+ shipping (by location)", shipping_charge: (typeof ov.shipping === "number" ? ov.shipping : null), ebay: null,
        outOfStock: (ov.out_of_stock === 1),
      });
    }
  }
}


/* ---------- stock levels / auto removal (2026-12-07) ----------
   Quantity lives in D1 (shop_stock, /api/shop-stock). A listing with
   a stock row is tracked: qty>0 buyable (cart capped at qty), qty=0
   shows SOLD OUT with buy disabled, and SOLD_OUT_HIDE_DAYS after it
   sold out the listing hides itself entirely. No stock row =
   untracked/unlimited, exactly as before. Decrements happen server-
   side on confirmed PayPal IPN / Square webhook sales, or by Chris's
   Mark sold tap for Cash App (the site cannot see Cash App). */
const SOLD_OUT_HIDE_DAYS = 5; // Chris, Dec 19 2026 01:44 (final synthesis): sold listings display greyed + crossed SOLD OUT; a GRADED CARD or any one-time (non-restockable) sale then AUTO-REMOVES after 5 days of showing sold out. Restockable items NEVER auto-remove — they stay greyed until restocked. (The 00:45 stay-up rule and the 00:40 5-day rule combined; server sweep in functions/api/_sold-rule.js enforces the same rule for editor/hardcoded sold-out listings.)
let shopStockPromise = null;
function loadShopStock(){
  if(shopStockPromise) return shopStockPromise;
  shopStockPromise = (async () => {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 2500);
      const r = await fetch("/api/shop-stock", { cache: "no-store", signal: ctrl.signal });
      clearTimeout(t);
      const d = await r.json();
      applyShopStock((d && Array.isArray(d.stock)) ? d.stock : []);
      if(d && Array.isArray(d.retired)) for(const rid of d.retired){
        const rit = PRODUCTS.find(p => p.id === rid) || CATALOG.find(c => c.id === rid);
        if(rit) rit.hiddenSoldOut = true;
      }
    } catch(e){ /* stock endpoint down: shop renders untracked, never blocked */ }
    return true;
  })();
  return shopStockPromise;
}
function applyShopStock(rows){
  for(const row of rows){
    if(!row || !row.id) continue;
    const it = PRODUCTS.find(p => p.id === row.id) || CATALOG.find(c => c.id === row.id);
    if(!it) continue;
    it.stockQty = row.qty;
    it.soldOutAt = row.sold_out_at || null;
    if(row.qty <= 0){
      it.outOfStock = true;
      it.restockable = row.restockable === true;
      // Restockable sold-out stays up greyed + crossed; only one-offs hide at 5 days.
      if(!it.restockable && row.sold_out_at && Date.now() - row.sold_out_at > SOLD_OUT_HIDE_DAYS * 86400000) it.hiddenSoldOut = true;
    } else {
      it.maxQty = row.qty;
    }
  }
}
function stockCap(item){
  if(!item) return null;
  if(typeof item.stockQty === "number") return item.stockQty;
  return item.maxQty || null;
}

/* ---------- listing option groups (listing editor) ----------
   An "options" listing has dropdown groups [{label, options:[{label,
   price_delta}]}]. Total = base price + selected deltas, recomputed
   server-side at Square checkout (client totals never trusted).
   When a listing
   has BOTH hardcoded variations and an options override, options win
   (the editor converts variations into one options group on first
   edit, so the two never fight in practice). */
function optSel(id, gi){
  const det = document.getElementById("detailView");
  if(det && det.style.display === "block"){
    const d = det.querySelector('[id="opt-'+id+'-'+gi+'"]');
    if(d) return d;
  }
  const all = document.querySelectorAll('[id="opt-'+id+'-'+gi+'"]');
  for(const s of all){
    if(det && det.contains(s)) continue;
    return s;
  }
  return all[0] || null;
}
function optPrice(item){
  let total = (typeof item.price === "number" ? item.price : 0);
  const labels = [];
  if(item.options){
    item.options.forEach((g, gi) => {
      const sel = optSel(item.id, gi);
      const idx = sel ? parseInt(sel.value, 10) : 0;
      const opt = g.options && g.options[idx];
      if(opt){
        total += (Number(opt.price_delta) || 0);
        labels.push(g.label + ": " + opt.label);
      }
    });
  }
  return { total, labels };
}
function optDefaultTotal(item){
  let total = (typeof item.price === "number" ? item.price : 0);
  if(item.options) item.options.forEach(g => {
    const o = g.options && g.options[0];
    if(o) total += (Number(o.price_delta) || 0);
  });
  return total;
}
function optGroupsHTML(item, withShowcase){
  return item.options.map((g, gi) => {
    const opts = g.options.map((o, oi) => {
      const d = Number(o.price_delta) || 0;
      const suffix = d > 0 ? " (+$" + d.toFixed(2) + ")" : d < 0 ? " (−$" + Math.abs(d).toFixed(2) + ")" : "";
      // title = full label on hover: the select is only as wide as its
      // card/column, so long option text truncates mid-word in the
      // closed select — the title shows the whole option.
      return `<option value="${oi}" title="${o.label}${suffix}">${o.label}${suffix}</option>`;
    }).join("");
    // (Dec 18, 2026) Swatch groups: an option may carry a `swatch` CSS
    // background (a general color scheme — gradient or solid). The
    // group then gets a row of circular chips under its select; a chip
    // click picks that option, and picking in the select highlights
    // the matching chip. Groups without swatches render exactly as
    // before.
    const swRow = g.options.some(o => o.swatch)
      ? `<div class="opt-swatch-row" data-swatch-row="${item.id}-${gi}">${g.options.map((o, oi) => o.swatch ? `<button type="button" class="opt-swatch${oi===0 ? " active" : ""}" data-oi="${oi}" style="background:${o.swatch}" title="${o.label}" aria-label="${o.label}" onclick="pickOptSwatch('${item.id}',${gi},${oi})"></button>` : "").join("")}</div>`
      : "";
    // (Dec 18, 2026) Filament showcase poster: on DETAIL pages only
    // (withShowcase), the filament color group also shows Chris's
    // poster — all 14 filament colors with names — as a reference
    // under the picker. Same poster hangs in the homepage filament
    // section (it replaced the flash-sale spot). Served from R2 via
    // /api/images like every other listing photo.
    const showcase = (withShowcase && g.label === "Filament color")
      ? `<figure class="filament-showcase"><img src="/api/images?key=images%2Ffilament-showcase.jpg" alt="Rare Candy Reserve filament color chart — all 14 filament colors with their names" loading="lazy"><figcaption>Filament colors — Rare Candy Reserve</figcaption></figure>`
      : "";
    return `<label style="margin-top:2px">${g.label}:</label><select id="opt-${item.id}-${gi}" onchange="updateOptPrice('${item.id}');syncOptSwatches('${item.id}',${gi})">${opts}</select>${swRow}${showcase}`;
  }).join("");
}
function pickOptSwatch(id, gi, oi){
  const sel = optSel(id, gi);
  if(sel) sel.value = String(oi);
  updateOptPrice(id);
  syncOptSwatches(id, gi);
}
function syncOptSwatches(id, gi){
  const sel = optSel(id, gi);
  const idx = sel ? parseInt(sel.value, 10) : 0;
  document.querySelectorAll('[data-swatch-row="' + id + '-' + gi + '"]').forEach(row => {
    row.querySelectorAll(".opt-swatch").forEach(b => b.classList.toggle("active", Number(b.dataset.oi) === idx));
  });
}
function updateOptPrice(id){
  const item = findItem(id); if(!item || !item.options) return;
  const o = optPrice(item);
  document.querySelectorAll('[data-opt-price="' + id + '"]').forEach(el => { el.textContent = money(o.total); });
}
// (2026-11-30, QA #16) variations used to show only a price RANGE and
// the select had no onchange, so the shown price never followed the
// pick (the cart already used the right price). The total now follows
// the selection, labelled "Total:".
// (2026-12-05, Dec 5 batch) Christmas 8% sale: an entry — or one of its
// variations — may carry originalPrice above its price. The card + detail
// view then show the original struck through + the sale price + a "% OFF"
// badge. The % is computed from the two prices, so a bundle that saves
// more than 8% shows its real saving. The strikethrough is the PRE-SALE
// price under the 8% Christmas sale (originalPrice = price / 0.92) —
// NEVER a market sum: e.g. the Yanma combo's $1.04 market sum is BELOW
// its $5.00 set price, so the sum stays out of the strikethrough and the
// pre-sale $5.43 is what shows struck through.
function saleOrigFor(item, variation){
  if(variation && typeof variation.originalPrice === "number") return variation.originalPrice;
  return (item && typeof item.originalPrice === "number") ? item.originalPrice : null;
}
function saleSpansHTML(item, variation){
  const orig = saleOrigFor(item, variation);
  const price = variation ? variation.price : (item ? item.price : null);
  if(orig == null || price == null || !(orig > price)) return "";
  const pct = Math.round((1 - price / orig) * 100);
  return ` <span style="text-decoration:line-through;color:var(--muted);font-size:14px" data-orig-price="${item.id}">${money(orig)}</span> <span class="hot-badge" data-sale-badge="${item.id}" style="font-size:11px;padding:3px 9px">${pct}% OFF</span>`;
}
function updateVarPrice(id){
  const item = findItem(id); if(!item || !item.variations) return;
  const sel = varSel(id);
  const v = sel ? item.variations[parseInt(sel.value, 10)] : item.variations[0];
  if(!v) return;
  document.querySelectorAll('[data-var-price="' + id + '"]').forEach(el => { el.textContent = money(v.price); });
  // Keep the struck-through original + % OFF badge in step with the pick.
  const orig = saleOrigFor(item, v);
  document.querySelectorAll('[data-orig-price="' + id + '"]').forEach(el => {
    const show = orig != null && orig > v.price;
    el.style.display = show ? "" : "none";
    if(show) el.textContent = money(orig);
  });
  document.querySelectorAll('[data-sale-badge="' + id + '"]').forEach(el => {
    const show = orig != null && orig > v.price;
    el.style.display = show ? "" : "none";
    if(show) el.textContent = Math.round((1 - v.price / orig) * 100) + "% OFF";
  });
  // (2026-12-05) Per-variation photo: swap the card + detail main photo
  // to the selected variation's image, and keep the photo count in step.
  const mainImg = varMainImg(item);
  const vImgs = varImgs(item);
  const vTotal = (vImgs && vImgs.length) || (item.imgs && item.imgs.length) || 3;
  if(mainImg){
    const cardPhoto = document.querySelector('[data-shop-card="' + id + '"] .photo img');
    if(cardPhoto){ cardPhoto.src = mainImg; cardPhoto.alt = item.name + " — " + v.label; }
    const cardCount = document.querySelector('[data-shop-card="' + id + '"] .photo .count');
    if(cardCount) cardCount.textContent = "📷 1 / " + vTotal;
    const detSel = document.querySelector('#detailView [id="var-' + id + '"]');
    if(detSel){
      const detPhoto = document.querySelector('#detailView .photo img');
      if(detPhoto){ detPhoto.src = mainImg; detPhoto.alt = item.name + " — " + v.label; }
      const detCount = document.querySelector('#detailView .photo .count');
      if(detCount) detCount.textContent = "📷 1 / " + vTotal;
    }
  }
}
function refreshOptPrices(){
  const seen = {};
  PRODUCTS.concat(CATALOG).forEach(it => {
    if(it.options && !seen[it.id]){ seen[it.id] = 1; updateOptPrice(it.id); }
  });
}

/* ---------- shared chrome: cart drawer + lightbox (injected on every page) ---------- */
function injectChrome(){
  if(!document.getElementById("cartDrawer")){
    const d = document.createElement("div");
    d.innerHTML =
      '<div class="drawer-scrim" id="drawerScrim" onclick="closeCart()"></div>' +
      '<aside class="cart-drawer" id="cartDrawer" aria-label="Shopping cart">' +
        '<header><b>🛒 Your cart</b><button class="btn ghost small" onclick="closeCart()">Close ✕</button></header>' +
        '<div class="body" id="cartBody"></div>' +
        '<div class="foot"><div id="cartFootTotal" style="font-weight:900;font-size:18px"></div>' +
        '<p style="margin:10px 0 0"><a class="btn" href="shop.html#checkout" onclick="goToCheckout(event)">Go to checkout →</a></p>' +
        '<p style="margin:8px 0 0;font-size:.8rem">&#9632; Secure checkout &middot; Square &middot; PayPal &middot; Cash App &middot; <button type="button" class="privacy-here" data-privacy-open aria-haspopup="dialog">Data collection policy</button></p></div>' +
      '</aside>' +
      '<div class="lightbox" id="lightbox" onclick="if(event.target===this)closeLightbox()">' +
        '<div class="box"><div class="photo" id="lbPhoto" style="cursor:default"></div>' +
        '<div class="lb-nav"><button class="btn ghost" onclick="lbPrev()">← Prev</button>' +
        '<span id="lbLabel" style="font-weight:700"></span>' +
        '<button class="btn ghost" onclick="lbNext()">Next →</button></div>' +
        '<p style="text-align:center;margin:12px 0 0"><button class="btn" onclick="closeLightbox()">Close</button></p></div>' +
      '</div>';
    document.body.appendChild(d);
  }
  // (2026-12-05) The header nav is hardcoded in each HTML file
  // (7 links: Home, Shop, About, Music, Create, Radio, Vicinova;
  // Merch / Podcast / Nerd Hub / Chart Prices live in the footer).
  // It is NOT rebuilt here — the per-page navs are the source of truth.
  /* ---------- 18+ sign REMOVED from the footer (Chris, 2026-12-21) ----------
     The big "18+ ZONE" neon sign used to be injected into the footer of
     every page on the site. Chris's call: the 18+ acknowledgment belongs
     at profile creation only (signup Step 1 — the TOS disclosure + the
     required agreement box, recorded server-side as terms_agreed_at) —
     then and only then. The sign no longer shows anywhere on the public
     pages. The After Dark area itself is unchanged: it still lives in
     the Community (community.html#/adult) behind the same age-verified
     gate and the same ID-check rules as before. */

  /* Mailing list (2026-11-22) — footer signup, on every page (site.js
     loads everywhere). Double opt-in: the form only asks for the
     address; the confirm link in the email does the joining. One-click
     unsubscribe in every mail. Honeypot field "website" — bots fill it,
     humans never see it. */
  if(!document.querySelector(".dwc-mail-list")){
    var dwcFoot2 = document.querySelector("footer.site .wrap");
    if(dwcFoot2){
      var ml = document.createElement("div");
      ml.className = "dwc-mail-list";
      ml.innerHTML =
        '<form class="dwc-mail-form" onsubmit="return rcrSubscribe(event, this)">' +
        '<label for="dwcMailEmail"><b>📬 Get shop drops + community news by email</b></label>' +
        '<span class="dwc-mail-row"><input id="dwcMailEmail" type="email" name="email" placeholder="you@example.com" required maxlength="200" autocomplete="email">' +
        '<input type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px;opacity:0">' +
        '<button class="btn" type="submit">Join the list →</button></span>' +
        '<span class="dwc-mail-msg" role="status"></span>' +
        '</form>';
      dwcFoot2.appendChild(ml);
    }
  }

}

/* Mailing-list signup (footer + homepage). Posts to /api/subscribe;
   the reply is shown inline — never a page jump. */
async function rcrSubscribe(ev, form){
  ev.preventDefault();
  var msg = form.querySelector(".dwc-mail-msg");
  var btn = form.querySelector("button[type=submit]");
  var email = form.querySelector('input[name=email]').value.trim();
  var honeypot = form.querySelector('input[name=website]').value.trim();
  if (msg) msg.textContent = "Sending…";
  if (btn) btn.disabled = true;
  try {
    var res = await fetch("/api/subscribe", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "subscribe", email: email, website: honeypot, source: form.dataset.source || "footer" }) });
    var data = await res.json().catch(function(){ return null; });
    if (msg) msg.textContent = (data && (data.message || data.error)) || "Check your inbox — click the confirm link within 24 hours and you're on the list.";
    if (data && data.ok) form.reset();
  } catch (e) {
    if (msg) msg.textContent = "Couldn't reach the site — check your connection and try again.";
  }
  if (btn) btn.disabled = false;
  return false;
}

/* ---------- cart (localStorage) ----------
   The cart is scoped to the signed-in account (device id) so one
   member's cart never leaks into another member's session on a shared
   browser. Guests share one "guest" cart. The key is read fresh on
   every save/load, so a sign-in switch picks up the new account's
   cart (reloadCartForAccount re-reads it after a sign-in/out). */
function cartKey(){
  try {
    var did = localStorage.getItem("dwc-device-id") || "";
    return "rcr-cart:" + (did ? did : "guest");
  } catch(e){ return "rcr-cart:guest"; }
}
let cart = [];
try { cart = JSON.parse(localStorage.getItem(cartKey()) || "[]"); } catch(e){ cart = []; }
if(!Array.isArray(cart)) cart = [];
function saveCart(){ try { localStorage.setItem(cartKey(), JSON.stringify(cart)); } catch(e){} updateCount(); }
/* Re-read the cart for the account that is signed in right now.
   Call after a sign-in / sign-out so the drawer and the count switch
   to that account's cart instead of keeping the previous one. */
function reloadCartForAccount(){
  try { cart = JSON.parse(localStorage.getItem(cartKey()) || "[]"); } catch(e){ cart = []; }
  if(!Array.isArray(cart)) cart = [];
  updateCount();
  if (typeof renderCart === "function") { try { renderCart(); } catch(e){} }
}
window.rcrReloadCart = reloadCartForAccount;
function updateCount(){
  const el = document.getElementById("cartCount");
  if(el) el.textContent = cart.reduce((n,i)=>n+(i && (i.qty||0)),0);
}
function findItem(id){ return PRODUCTS.find(x => x.id === id) || CATALOG.find(x => x.id === id); }
function entryPrice(e){ if(e && e.varPrice != null) return e.varPrice; const item = e ? findItem(e.id) : undefined; return item ? item.price : 0; }
function addToCart(id){
  const item = cart.find(i => i.id === id && i.varLabel == null);
  // (2026-12-07) maxQty: one-only items (e.g. the Dick's gift card) cap
  // at their max — re-adding just reopens the cart, never a second unit.
  const maxQty = stockCap(findItem(id));
  if(item){ if(!(maxQty && item.qty >= maxQty)) item.qty++; }
  else cart.push({id, qty:1});
  saveCart(); openCart();
}
/* The same item can have a variation <select> in both its catalog card and
   the detail view (same id). getElementById returns the first in DOM order,
   which can be the hidden one — so a catalog add could read the detail
   view's default instead of the buyer's pick. Always read the select from
   the view the buyer is actually looking at. */
function varSel(id){
  const det = document.getElementById("detailView");
  if(det && det.style.display === "block"){
    const d = det.querySelector('[id="var-'+id+'"]');
    if(d) return d;
  }
  const all = document.querySelectorAll('[id="var-'+id+'"]');
  for(const s of all){
    if(det && det.contains(s)) continue;
    return s;
  }
  return all[0] || null;
}
// (2026-12-05) Per-variation photos: a variation may carry its own imgs
// array (and a shorthand img for the main photo). When one is selected,
// the card + detail photo and the lightbox follow that variation's images
// instead of the item's shared imgs. Falls back to the item's imgs.
function varImgs(item){
  if(!item || !item.variations) return item ? item.imgs : null;
  const sel = varSel(item.id);
  const v = sel ? item.variations[parseInt(sel.value, 10)] : item.variations[0];
  if(v && v.imgs && v.imgs.length) return v.imgs;
  if(v && v.img) return [v.img];
  return item.imgs;
}
function varMainImg(item){
  const imgs = varImgs(item);
  return (imgs && imgs[0]) || (item && item.imgs && item.imgs[0]) || null;
}
function addProductVarToCart(id){
  const p = PRODUCTS.find(x => x.id === id);
  if(!p){ console.warn("[RCR cart] addProductVarToCart: no PRODUCTS item with id", id, "— nothing was added."); return; }
  let varLabel = null, varPrice = null;
  if(p.options){
    const o = optPrice(p);
    varLabel = o.labels.join(" · ") || null; varPrice = o.total;
  } else if(p.variations){
    const sel = varSel(id);
    const v = p.variations[parseInt(sel.value, 10)];
    varLabel = v.label; varPrice = v.price;
  }
  const item = cart.find(i => i.id === id && (i.varLabel || null) === (varLabel || null));
  if(item) item.qty++; else cart.push({id, qty:1, varLabel, varPrice});
  saveCart(); openCart();
}
function addCatalogToCart(catId){
  const c = CATALOG.find(x => x.id === catId);
  if(!c){ console.warn("[RCR cart] addCatalogToCart: no CATALOG item with id", catId, "— nothing was added. (PRODUCTS items must use addProductVarToCart.)"); return; }
  if(c.outOfStock || c.comingSoon || c.draft) return;
  let varLabel = null, varPrice = null;
  if(c.options){
    const o = optPrice(c);
    varLabel = o.labels.join(" · ") || null; varPrice = o.total;
  } else if(c.variations){
    const sel = varSel(catId);
    const v = c.variations[parseInt(sel.value, 10)];
    varLabel = v.label; varPrice = v.price;
  }
  const item = cart.find(i => i.id === catId && (i.varLabel || null) === (varLabel || null));
  if(item) item.qty++; else cart.push({id:catId, qty:1, varLabel, varPrice});
  saveCart(); openCart();
}
// Shared price resolution for a single item (options / variations included).
// Used by both buyWithPayPal and payWithCashApp so the two always agree.
function resolveBuy(id){
  const item = findItem(id); if(!item || item.outOfStock || item.comingSoon || item.draft) return null;
  let label = item.name, price = item.price;
  if(item.options){
    const o = optPrice(item);
    price = o.total;
    if(o.labels.length) label = item.name + " — " + o.labels.join(" · ");
  } else if(item.variations){
    const sel = varSel(id);
    if(sel){
      const v = item.variations[parseInt(sel.value, 10)];
      if(v){ label = item.name + " — " + v.label; price = v.price; }
    }
  }
  if(price == null) return null;
  return {item, label, price};
}
function buyWithPayPal(id){
  const r = resolveBuy(id); if(!r) return;
  const {item, label, price} = r;
  // Shipping goes to PayPal as its own line (the `shipping` var) so
  // the buyer sees item + shipping separately. Tax does NOT go here:
  // the site doesn't know the buyer's state until PayPal asks for
  // their address — tax on PayPal orders comes from Chris's own
  // sales-tax tables in his PayPal Business profile (see patch doc).
  const ship = (item.shipping_charge != null ? Number(item.shipping_charge) : 0) || 0;
  const f = document.createElement("form");
  f.method = "post"; f.action = "https://www.paypal.com/cgi-bin/webscr"; f.target = "_blank";
  const fields = {cmd:"_xclick", business:PAYPAL_EMAIL, item_name:label, amount:price.toFixed(2), currency_code:"USD", no_shipping:"2", item_number:item.id, quantity:"1", notify_url:"https://rarecandyreserve.org/api/paypal-ipn"};
  if(ship > 0) fields.shipping = ship.toFixed(2);
  for(const k in fields){
    const inp = document.createElement("input");
    inp.type = "hidden"; inp.name = k; inp.value = fields[k];
    f.appendChild(inp);
  }
  document.body.appendChild(f); f.submit(); f.remove();
}
// ---- Cash App QR (2026-12-04) ----
// QR codes are drawn client-side with the vendored qrcode-generator lib
// (assets/js/qrcode.js, MIT). The lib lazy-loads on first use; if it fails,
// the buyer still gets the plain cash.app link — the QR is convenience,
// never the only way to pay.
let qrLibPromise = null;
function ensureQRCodeLib(){
  if(window.qrcode) return Promise.resolve();
  if(qrLibPromise) return qrLibPromise;
  qrLibPromise = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "assets/js/qrcode.js?v=1";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("qr lib failed"));
    document.head.appendChild(s);
  });
  return qrLibPromise;
}
// Build a QR SVG for a URL (drawn cell by cell — no createSvgTag API guesswork).
function qrSvg(url, cellSize){
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  const n = qr.getModuleCount(), size = n * cellSize;
  let rects = "";
  for(let r = 0; r < n; r++) for(let c = 0; c < n; c++)
    if(qr.isDark(r, c)) rects += `<rect x="${c * cellSize}" y="${r * cellSize}" width="${cellSize}" height="${cellSize}"/>`;
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Cash App QR code"><rect width="100%" height="100%" fill="#fff"/>${rects}</svg>`;
}
function drawCashAppQR(holder, amount){
  const url = cashAppUrl(amount);
  ensureQRCodeLib().then(() => { holder.innerHTML = qrSvg(url, 5); })
    .catch(() => { holder.innerHTML = `<a href="${url}" target="_blank" rel="noopener" style="color:#00D632;font-weight:800">Open Cash App to pay ${money(amount)} →</a>`; });
}
// Pay-one-item flow: open the QR modal for that item's price.
function payWithCashApp(id){
  const r = resolveBuy(id); if(!r) return;
  const ship = (r.item.shipping_charge != null ? Number(r.item.shipping_charge) : 0) || 0;
  showCashAppQR(r.price + ship, "RCR — " + r.label, r.price, ship);
}
// QR modal: amount pre-filled in the Cash App link, note typed by the buyer.
function showCashAppQR(amount, noteLabel, itemPrice, shipPrice){
  const url = cashAppUrl(amount);
  const old = document.getElementById("cashAppModal"); if(old) old.remove();
  const m = document.createElement("div");
  m.id = "cashAppModal";
  m.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.7);display:flex;align-items:center;justify-content:center;padding:16px";
  m.innerHTML = `<div style="background:#141424;border:1px solid #00D632;border-radius:16px;max-width:380px;width:100%;padding:20px;text-align:center;color:#fff">
    <div style="font-size:20px;font-weight:900">Pay ${money(amount)} with Cash App</div>
    <div class="cashapp-qr" style="background:#fff;border-radius:12px;padding:12px;margin:14px auto 8px;width:fit-content"></div>
    <p style="margin:6px 0">Scan with your phone camera, or <a href="${url}" target="_blank" rel="noopener" style="color:#7CFC00">tap here to open Cash App →</a></p>
    <p style="margin:6px 0;font-size:14px">Send <b>${money(amount)}</b> to <b>$${CASH_APP_CASHTAG}</b>${(itemPrice != null && shipPrice) ? `<br><span style="color:#c9c2d6">Items ${money(itemPrice)} + shipping ${money(shipPrice)}</span>` : ""}<br>Put this in the note: <b>${noteLabel}</b></p>
    <p style="font-size:13px;color:#c9c2d6">Your order ships once the payment shows in our Cash App — Chris checks the balance before anything goes out. After you send it, message Chris here so he knows to check.</p>
    <button class="btn" style="margin-top:8px" onclick="document.getElementById('cashAppModal').remove()">Done</button>
  </div>`;
  m.addEventListener("click", (e) => { if(e.target === m) m.remove(); });
  document.body.appendChild(m);
  drawCashAppQR(m.querySelector(".cashapp-qr"), amount);
}
function setQty(idx, d){
  const item = cart[idx]; if(!item) return;
  item.qty += d;
  const maxQty = stockCap(findItem(item.id));
  if(maxQty && item.qty > maxQty) item.qty = maxQty;
  if(item.qty <= 0) cart.splice(idx,1);
  saveCart(); renderCart();
}
function cartTotal(){ return cart.reduce((t,i) => t + entryPrice(i)*(i && (i.qty||0)), 0); }
/* Coupon MERRYCHRISTMAS67 (Chris 2026-12-11; rule updated 2026-12-18):
   8% off the first $200 of the items subtotal — the discount is a CAP,
   not a cutoff (max discount $16.00; a $350 order still gets $16 off),
   once per account. Server check/redeem via
   /api/shop-coupon keyed to signed-in profile; guests fall back to this
   device. Redeemed only when checkout is actually started. */
const COUPON={code:"MERRYCHRISTMAS67",pct:0.08,cap:200,expires:1799211600000}; /* expires = end of Jan 5, 2027 America/New_York (Chris, Dec 29) */
let couponApplied=false, couponMsg="";
function couponKey(){ try{return "rcr-coupon-used:"+COUPON.code+":"+(localStorage.getItem("dwc-device-id")||"guest");}catch(e){return "rcr-coupon-used";} }
function couponDiscount(){ if(Date.now()>=COUPON.expires) return 0; const t=cartTotal(); return couponApplied ? +(Math.min(t,COUPON.cap)*COUPON.pct).toFixed(2) : 0; }
function payableTotal(){ return +(cartTotal()-couponDiscount()).toFixed(2); }
async function applyCoupon(){
  const inp=document.getElementById("couponCode"); const code=(inp?inp.value:"").trim().toUpperCase();
  if(code!==COUPON.code){ couponApplied=false; couponMsg="That code doesn't look right."; renderCart(); return; }
  if(Date.now()>=COUPON.expires){ couponApplied=false; couponMsg="That code ended Jan 5 🎄"; renderCart(); return; }
  try{ if(localStorage.getItem(couponKey())){ couponApplied=false; couponMsg="Already used on this account — once per account 🎄"; renderCart(); return; } }catch(e){}
  try{
    const did=localStorage.getItem("dwc-device-id")||"";
    if(did){ const r=await fetch("/api/shop-coupon",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"check",device_id:did,code:code})});
      const j=await r.json().catch(()=>({}));
      if(j && j.ok===false && j.used){ couponApplied=false; couponMsg="Already used on this account — once per account 🎄"; renderCart(); return; } }
  }catch(e){}
  couponApplied=true; couponMsg="🎄 MERRYCHRISTMAS67 applied — 8% off!";
  renderCart();
}
function redeemCoupon(){
  if(!couponDiscount()) return;
  try{ localStorage.setItem(couponKey(),"1"); }catch(e){}
  try{ const did=localStorage.getItem("dwc-device-id")||"";
    if(did && navigator.sendBeacon) navigator.sendBeacon("/api/shop-coupon", new Blob([JSON.stringify({action:"redeem",device_id:did,code:COUPON.code})],{type:"application/json"}));
  }catch(e){}
}
/* ---------- PayPal `custom` payload (E3 fix, Dec 30, 2026) ----------
   PayPal caps the classic-form `custom` field at 255 chars. The cart
   used to send {items, vars, coupon, note} JSON sliced to 255: a
   ~10-item cart, or a shorter one with a long buyer note, truncated
   mid-string, the IPN's JSON.parse failed, and the sale recorded NO
   items (no stock decrement, no sales-ledger entry) even though the
   payment itself succeeded. The IPN only ever reads the {id:qty}
   items map out of `custom` — the coupon redeems through its own
   /api/shop-coupon beacon, and the variation labels + buyer note
   were never read server-side — so `custom` now carries ONLY the
   flat items map:
   - If the flat JSON fits in 255 chars, it rides as-is.
   - If not (big carts), the map is registered with /api/shop-order
     at submit time and `custom` carries a short {"ref": token} the
     IPN resolves server-side. The payload can never truncate. */
function paypalOrderRef(){
  const alphabet = "0123456789abcdefghijklmnopqrstuvwxyz";
  let out = "";
  try {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < bytes.length; i++) out += alphabet[bytes[i] % 36];
  } catch (e) {
    for (let i = 0; i < 16; i++) out += alphabet[Math.floor(Math.random() * 36)];
  }
  return out;
}
function paypalCustomPayload(itemsMap){
  const flat = JSON.stringify(itemsMap);
  if (flat.length <= 255) return { custom: flat, ref: "" };
  const ref = paypalOrderRef();
  return { custom: JSON.stringify({ ref: ref }), ref: ref };
}
// Big-cart checkout: register the full item map with /api/shop-order
// BEFORE the form goes to PayPal, then submit with the ref payload
// that was baked into `custom` at render time. If registration fails,
// the submit is stopped with a plain message — a sale must never
// ride to PayPal carrying data the shop cannot record.
function rcrPayPalSubmit(form){
  const ref = form.getAttribute("data-order-ref");
  if (!ref) return true; // small cart: `custom` already carries the full map
  const msg = document.getElementById("paypalSmartMsg");
  let items = null;
  try { items = JSON.parse(form.getAttribute("data-items-json") || ""); } catch (e) { items = null; }
  if (!items || !Object.keys(items).length) {
    if (msg) msg.textContent = "Something went wrong starting checkout — refresh the page and try again. Nothing was charged.";
    return false;
  }
  const btn = form.querySelector("button[type=submit]");
  const label = btn ? btn.textContent : "";
  if (btn) { btn.disabled = true; btn.textContent = "Starting checkout\u2026"; }
  fetch("/api/shop-order", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ref: ref, items: items })
  }).then(function(r){ return r.json().catch(function(){ return null; }); })
    .then(function(res){
      if (res && res.ok) { form.submit(); return; }
      throw new Error("register failed");
    })
    .catch(function(){
      if (btn) { btn.disabled = false; btn.textContent = label; }
      if (msg) msg.textContent = "Couldn\u2019t reach the shop to start checkout — check your connection and try again. Nothing was charged.";
    });
  return false;
}
function customerNote(){ const n=document.getElementById("customerNote"); return n?n.value.trim().slice(0,200):""; }

function renderCart(){ try{const _n=document.getElementById('customerNote'); if(_n) window.__rcrNote=_n.value;}catch(e){}
  // Self-heal: drop lines whose item no longer exists (removed/renamed
  // product) so a stale saved cart can never brick the drawer again.
  const beforePrune = cart.length;
  cart = cart.filter(i => i && findItem(i.id));
  const removedCount = beforePrune - cart.length;
  if(removedCount > 0) saveCart();
  const removedNote = removedCount > 0
    ? '<div class="note">' + (removedCount === 1 ? "1 item was removed — it's no longer for sale." : removedCount + " items were removed — they're no longer for sale.") + '</div>'
    : "";
  const body = document.getElementById("cartBody"); if(!body) return;
  const foot = document.getElementById("cartFootTotal");
  if(!cart.length){
    body.innerHTML = removedNote + '<div class="note">Your cart is empty. <a href="shop.html">Browse the shop →</a></div>';
    if(foot) foot.textContent = "";
  } else {
    body.innerHTML = removedNote + cart.map((i,idx) => { const p = findItem(i.id); const unit = entryPrice(i); return `
      <div class="cart-line">
        <div><b>${p.name}</b>${i.varLabel ? `<br><span style="color:var(--muted);font-size:13px">${i.varLabel}</span>` : ""}<br><span style="color:var(--muted);font-size:13px">${money(unit)}${p.ship ? " · "+p.ship : ""}</span></div>
        <div class="qty"><button onclick="setQty(${idx},-1)">−</button> <b>${i.qty}</b> <button onclick="setQty(${idx},1)">+</button></div>
        <div><b>${money(unit*i.qty)}</b></div>
      </div>`; }).join("");
    if(foot) foot.textContent = "Subtotal: " + money(cartTotal());
  }
  const page = document.getElementById("cartPageBody");
  if(page){
    if(!cart.length){
      page.innerHTML = removedNote + '<div class="note">Your cart is empty. <a href="shop.html">Browse the shop →</a></div>';
      const cb0 = document.getElementById("checkoutBox"); if(cb0) cb0.style.display = "none";
    } else {
      page.innerHTML = removedNote + cart.map((i,idx) => { const p = findItem(i.id); const unit = entryPrice(i); return `
        <div class="cart-line">
          <div><b>${p.name}</b>${i.varLabel ? `<br><span style="color:var(--muted);font-size:13px">${i.varLabel}</span>` : ""}<br><span style="color:var(--muted);font-size:13px">${money(unit)}${p.ship ? " · "+p.ship : ""}</span></div>
          <div class="qty"><button onclick="setQty(${idx},-1)">−</button> <b>${i.qty}</b> <button onclick="setQty(${idx},1)">+</button></div>
          <div><b>${money(unit*i.qty)}</b></div>
        </div>`; }).join("") +
        `<div class="cart-line" style="border-bottom:0"><div><b>Subtotal</b></div><div></div><div><b>${money(cartTotal())}</b></div></div>
         ${couponDiscount()?`<div class="cart-line" style="border-bottom:0;color:#7CFC00"><div>🎄 MERRYCHRISTMAS67 (−8%)</div><div></div><div><b>−${money(couponDiscount())}</b></div></div>
         <div class="cart-line" style="border-bottom:0"><div><b>Total after coupon</b></div><div></div><div><b>${money(payableTotal())}</b></div></div>`:""}
         <div style="margin:12px 0"><label for="couponCode"><b>Coupon code</b> <span style="color:var(--muted);font-size:13px">(8% off up to $200 of your order — try MERRYCHRISTMAS67, once per account)</span></label>
         <div style="display:flex;gap:8px;margin-top:6px"><input id="couponCode" placeholder="Coupon code" value="${couponApplied?COUPON.code:""}" style="flex:1;padding:10px;border-radius:10px"><button class="btn" type="button" onclick="applyCoupon()">Apply</button></div>
         ${couponMsg?`<p style="font-size:13px;margin:6px 0">${couponMsg}</p>`:""}</div>
         <div style="margin:12px 0"><label for="customerNote"><b>Note for Chris</b> <span style="color:var(--muted);font-size:13px">(optional — anything about your order)</span></label>
         <textarea id="customerNote" rows="2" maxlength="200" placeholder="Leave a note with your order…" style="width:100%;padding:10px;border-radius:10px;margin-top:6px">${(window.__rcrNote||"").replace(/</g,"&lt;")}</textarea></div>
         <p style="color:var(--muted);font-size:13px">Shipping is by location unless the item shows a shipping charge — known shipping is added below, the rest Chris confirms with you. Tax shows as its own line when it applies. No charge is made until you pay.</p>`;
      const cb = document.getElementById("checkoutBox"); if(cb) cb.style.display = "block";
      const pp = document.getElementById("paypalCartBox");
      if(pp){
        if(PAYPAL_EMAIL){
          // Known shipping rides to PayPal in the form's `shipping`
          // field (added below when shipTotal > 0), so PayPal charges
          // amount + shipping — the same total Cash App quotes. The
          // button label states that full total too (2026-12-21,
          // cleanup batch — sweep P1-2: the label used to show the
          // items-only subtotal while PayPal charged shipping on top).
          const ppPayload = paypalCustomPayload(Object.fromEntries(cart.map(i => [i.id, i.qty])));
          const shipTotal = cart.reduce((t, i) => t + (((findItem(i.id) || {}).shipping_charge || 0) * (i.qty||0)), 0);
          pp.innerHTML = `<p style="margin:0 0 10px"><b>Checkout — pay with PayPal</b></p><div id="paypalSmartButtons"></div><div id="paypalSmartMsg" style="font-size:13px;margin:6px 0"></div><form action="https://www.paypal.com/cgi-bin/webscr" method="post" target="_blank" onsubmit="return rcrPayPalSubmit(this)"${ppPayload.ref ? ` data-order-ref="${ppPayload.ref}" data-items-json='${JSON.stringify(Object.fromEntries(cart.map(i => [i.id, i.qty]))).replace(/'/g,"")}'` : ""}>
            <input type="hidden" name="cmd" value="_xclick">
            <input type="hidden" name="business" value="${PAYPAL_EMAIL}">
            <input type="hidden" name="item_name" value="Rare Candy Reserve order">
            <input type="hidden" name="amount" value="${payableTotal().toFixed(2)}">
            <input type="hidden" name="currency_code" value="USD">
            <input type="hidden" name="no_shipping" value="2">
            <input type="hidden" name="notify_url" value="https://rarecandyreserve.org/api/paypal-ipn">
            <input type="hidden" name="custom" value='${ppPayload.custom.replace(/'/g,"")}'>
            ${shipTotal > 0 ? `<input type="hidden" name="shipping" value="${shipTotal.toFixed(2)}">` : ""}
            <button class="btn" type="submit" onclick="redeemCoupon()">Pay $${(payableTotal() + shipTotal).toFixed(2)} with PayPal →</button>
          </form><p style="font-size:13px;color:var(--muted)">PayPal checkout is automated — PayPal takes the payment and notifies the shop. No invoice needed.</p>
          <div style="margin-top:16px;border-top:1px solid var(--line);padding-top:14px">
            <p><b>${CASH_APP_ICON} Pay with Cash App — ${money(payableTotal() + shipTotal)}</b></p>
            <div class="cashapp-qr-cart" style="background:#fff;border-radius:12px;padding:10px;width:fit-content"></div>
            <p style="font-size:13px;color:var(--muted)">Scan to pay ${money(payableTotal() + shipTotal)} to <b>$${CASH_APP_CASHTAG}</b> — the amount is already filled in.${shipTotal > 0 ? ` Items ${money(payableTotal())}${couponDiscount()?' (coupon applied)':''} + shipping ${money(shipTotal)}.` : ` For anything marked "shipping by location," Chris confirms that shipping amount with you before your order ships.`} Put <b>"RCR cart order"</b> in the note.</p>
            <p style="font-size:13px;color:var(--muted)">Cash App can't tell the site you paid — message Chris after you send it. Your order ships once the payment shows in his Cash App.</p>
          </div>`;
          drawCashAppQR(pp.querySelector(".cashapp-qr-cart"), payableTotal() + shipTotal);
          initSquareCheckout(shipTotal);
          initPayPalSmartButtons(shipTotal);
        } else {
          pp.innerHTML = `<p style="font-size:13px;color:var(--muted)">Card checkout is switching to Square — PayPal and Cash App work now.</p>`;
        }
      }
    }
  }
}
/* ---------- PayPal Smart Payment Buttons (Dec 25, 2026) ----------
   On-site checkout: PayPal's JS SDK renders its buttons into the cart
   box; payment happens in PayPal's popup ON this page. After capture,
   the browser reports the order to /api/paypal-capture, which does
   the same stock + album-delivery bookkeeping as the IPN handler
   (and verifies the order with PayPal when PAYPAL_CLIENT_SECRET is
   set in the Cloudflare env). The client ID is resolved at runtime
   from /api/paypal-config (which reads that same env) — see
   resolvePayPalClientId above. The classic form remains the checkout
   fallback under the buttons. */
var _paypalConfigPromise = null;
function resolvePayPalClientId(){
  if(PAYPAL_CLIENT_ID) return Promise.resolve(PAYPAL_CLIENT_ID);
  if(_paypalConfigPromise) return _paypalConfigPromise;
  _paypalConfigPromise = fetch("/api/paypal-config")
    .then(function(r){ return r.ok ? r.json() : null; })
    .then(function(d){
      if(d && d.client_id) PAYPAL_CLIENT_ID = String(d.client_id);
      return PAYPAL_CLIENT_ID;
    })
    .catch(function(){ return ""; });
  return _paypalConfigPromise;
}
var _paypalSdkPromise = null;
function loadPayPalSdk(){
  if(window.paypal && window.paypal.Buttons) return Promise.resolve();
  if(_paypalSdkPromise) return _paypalSdkPromise;
  _paypalSdkPromise = new Promise(function(resolve, reject){
    var s = document.createElement("script");
    s.src = "https://www.paypal.com/sdk/js?client-id=" + encodeURIComponent(PAYPAL_CLIENT_ID) + "&currency=USD&intent=capture";
    s.onload = function(){ resolve(); };
    s.onerror = function(){ reject(new Error("PayPal buttons couldn't load")); };
    document.head.appendChild(s);
  });
  return _paypalSdkPromise;
}
function initPayPalSmartButtons(shipTotal){
  var host = document.getElementById("paypalSmartButtons");
  var msg = document.getElementById("paypalSmartMsg");
  if(!host) return;
  if(!PAYPAL_CLIENT_ID){
    // Resolve the ID from /api/paypal-config (Cloudflare env), then
    // render. No ID there either -> leave the host empty; the classic
    // form below remains the checkout.
    resolvePayPalClientId().then(function(id){ if(id) initPayPalSmartButtons(shipTotal); });
    return;
  }
  var total = payableTotal() + shipTotal;
  var itemsSnapshot = Object.fromEntries(cart.map(i => [i.id, i.qty]));
  loadPayPalSdk().then(function(){
    host.innerHTML = "";
    window.paypal.Buttons({
      style: { layout: "vertical", color: "gold", shape: "pill", label: "paypal" },
      createOrder: function(data, actions){
        return actions.order.create({
          purchase_units: [{
            description: "Rare Candy Reserve order",
            amount: { currency_code: "USD", value: total.toFixed(2) }
          }]
        });
      },
      onApprove: function(data, actions){
        if(msg) msg.textContent = "Finishing your payment…";
        return actions.order.capture().then(function(details){
          var payerEmail = (details && details.payer && details.payer.email_address) || "";
          return fetch("/api/paypal-capture", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ order_id: data.orderID, items: itemsSnapshot, total: total, payer_email: payerEmail })
          }).then(function(r){ return r.json().catch(function(){ return null; }); }).then(function(res){
            if(res && res.ok){
              try{ redeemCoupon(); }catch(e){}
              cart = []; saveCart(); renderCart();
              var pp = document.getElementById("paypalCartBox");
              if(pp) pp.innerHTML = '<p style="margin:0 0 8px"><b>✅ Paid with PayPal — thank you!</b></p><p style="font-size:13px;color:var(--muted)">Your order is confirmed and Chris has it from here. Album and single downloads are emailed to your PayPal email automatically. Anything marked "shipping by location" — Chris confirms that shipping with you before it ships.</p>';
            } else if(msg){
              msg.innerHTML = "PayPal took the payment but the shop couldn't record it automatically — <b>don't pay again</b>. Message Chris with your PayPal receipt and he'll sort it right away.";
            }
          });
        }).catch(function(){
          if(msg) msg.textContent = "Something went wrong finishing the payment — if PayPal shows a charge, don't pay again; message Chris and he'll check. The classic PayPal button below still works.";
        });
      },
      onCancel: function(){
        if(msg) msg.textContent = "No charge was made — the cart is still here whenever you're ready. The classic PayPal button below works too.";
      },
      onError: function(){
        if(msg) msg.textContent = "PayPal's buttons hit a snag — the classic PayPal button below still works.";
      }
    }).render(host);
    var lbl = document.createElement("p");
    lbl.style.cssText = "font-size:13px;color:var(--muted);margin:8px 0 4px";
    lbl.textContent = "— or use the classic PayPal checkout —";
    host.after(lbl);
  }).catch(function(){
    if(msg) msg.textContent = "PayPal's buttons couldn't load — the classic PayPal button below still works.";
  });
}
function openCart(){
  renderCart();
  if(!document.getElementById("cartDrawer") || !document.getElementById("drawerScrim")) injectChrome();
  const drawer = document.getElementById("cartDrawer"); if(drawer) drawer.classList.add("open");
  const scrim = document.getElementById("drawerScrim"); if(scrim) scrim.classList.add("show");
}
function closeCart(){
  if(!document.getElementById("cartDrawer") || !document.getElementById("drawerScrim")) injectChrome();
  const drawer = document.getElementById("cartDrawer"); if(drawer) drawer.classList.remove("open");
  const scrim = document.getElementById("drawerScrim"); if(scrim) scrim.classList.remove("show");
}
/* ---------- "Go to checkout" — instant jump, not smooth (2026-12-05, app scroll bug)
   The old link was a plain #checkout anchor. With html{scroll-behavior:smooth}
   the browser animated that jump across the whole ~40,000px shop page (~2s),
   and during a CSS smooth scroll a touch drag does NOT cancel the animation —
   the animation keeps driving scroll position to the anchor, so the user
   could not scroll for ~2s after tapping it ("cannot scroll after clicking
   the button that shows the [payment] links"). Jumping instantly instead:
   the drawer closes, the page lands on the checkout section at once, and
   the user's next swipe works immediately. scroll-padding-top still applies,
   so the section parks below the sticky header. On any other page (no
   #checkout here) it just navigates to shop.html#checkout, where boot()
   does the same instant jump below. */
function goToCheckout(e){
  if(e) e.preventDefault();
  closeCart();
  var el = document.getElementById("checkout");
  if(el){
    try{ history.replaceState(null, "", "shop.html#checkout"); }catch(err){}
    el.scrollIntoView({behavior:"instant", block:"start"});
  } else {
    location.href = "shop.html#checkout";
  }
}
/* ---------- rendering ---------- */
function photoHTML(p, idx){
  const total = (p.imgs && p.imgs.length) || 3;
  if(p.imgs && p.imgs[idx]){
    return `<div class="photo${idx===0 ? " tall" : ""}${p.outOfStock ? " soldout" : ""}" onclick="openLightbox('${p.id}',${idx})">
    <span class="count">📷 ${idx+1} / ${total}</span>
    <img src="${p.imgs[idx]}" alt="${p.name} — photo ${idx+1}" onerror="this.style.display='none'">${p.outOfStock ? `<span class="soldout-x" aria-hidden="true">✕</span><span class="soldout-tag">SOLD OUT</span>` : ``}
  </div>`;
  }
  return `<div class="photo" onclick="openLightbox('${p.id}',${idx})">
    <span class="count">📷 ${idx+1} / 3</span>
    <img src="${PLACEHOLDER_IMG}" alt="Photo placeholder — ${p.name}" onerror="this.style.display='none'">
    <div class="big">${p.icon}</div>
    <div class="lbl">Photo ${idx+1} — not uploaded yet</div>
    <div class="sub">${p.name}<br>Drop into Drive folder or send via chat</div>
  </div>`;
}
/* ---------- modded handheld piracy notice ---------- */
// Every electronic modded handheld (Trimui / Anbernic) carries Chris's
// piracy + no-responsibility lines in its description — render-time, so
// any future handheld with a HANDHELD tag gets them automatically.
// The "(we do not condone piracy of any kind)" line already in the
// descs stays as-is; these two lines are IN ADDITION, verbatim.
const RCR_PIRACY_NOTE_HTML = '<p class="rcr-piracy-note" style="font-size:13px;color:var(--muted);margin:8px 0 0">⚠️ RCR does NOT promote piracy, remember to only download/use games or movies you own!<br>Rare Candy Reserve and its owners do not hold any responsibility for what you do with the hardware once purchased!</p>';
function isModdedHandheld(p){ return !!(p && p.tag && /handheld/i.test(p.tag)); }
function piracyNoteHTML(p){ return isModdedHandheld(p) ? RCR_PIRACY_NOTE_HTML : ""; }
/* ---------- shop card info drawer (2026-12-05) ----------
   Front-page + shop cards are uniform squares (title, price, pictures,
   buy buttons — like the /shop "Ungraded Cards" grid). The description /
   details live in a fixed bottom-sheet drawer that slides up OVER the
   content behind it, so it never pushes the grid or reflows the page
   and is always fully in view. Closes on: the ✕ button, the trigger
   again, a tap/click outside, the Escape key, or a page scroll that
   starts after it opens (a scroll already in flight when it opens gets
   a 400ms grace). Animation is transform/opacity only, ~280ms,
   interruptible, and disabled entirely under prefers-reduced-motion.
   It never scrolls the page — no scrollIntoView, no smooth-scroll (see
   the 2026-12-05 checkout fix: smooth scrolling overrode touch swipes). */
function shopDrawerHasContent(p){
  return !!((p && p.desc) || (p && p.video) || (p && p.imgs && p.imgs.length > 1) || (p && p.ebay && !p.outOfStock));
}
function cardDrawerHTML(p){
  const total = (p.imgs && p.imgs.length) || 3;
  const galleryHint = total > 1
    ? `<p style="font-size:12px;color:var(--muted);margin:6px 0 0">📷 ${total} photos — tap the photo, then use Prev / Next to browse</p>`
    : "";
  const videoHint = p.video
    ? `<p style="font-size:12px;color:var(--muted);margin:6px 0 0">🎬 Video — tap Read more to watch</p>`
    : "";
  const ebay = (p.ebay && !p.outOfStock)
    ? `<a href="https://www.ebay.com/itm/${p.ebay}" target="_blank" rel="noopener">View on eBay ↗</a>`
    : "";
  const safeName = String(p.name || "").replace(/["<>]/g, "");
  const thumb = (p.imgs && p.imgs[0]) ? `<img class="shop-drawer-thumb" src="${p.imgs[0].split("?")[0]}" alt="" loading="lazy" onerror="this.style.display='none'">` : "";
  return `<div class="shop-drawer" id="drawer-${p.id}" role="region" aria-label="More about ${safeName}" aria-hidden="true">
    <div class="shop-drawer-head"><div><strong>About this item</strong><div class="shop-drawer-name">${p.name}</div></div><div style="display:flex;gap:10px;align-items:flex-start">${thumb}<button type="button" class="shop-drawer-close" onclick="closeShopDrawers()" aria-label="Close">✕</button></div></div>
    ${p.desc ? `<p class="shop-drawer-desc">${p.desc}</p>${piracyNoteHTML(p)}` : ""}
    ${galleryHint}${videoHint}
    <p class="shop-drawer-links"><a href="shop.html?item=${p.id}">Read more — photos &amp; video →</a>${ebay}</p>
  </div>`;
}
function closeShopDrawers(){
  document.querySelectorAll("#productGrid .card.drawer-open, #catalogGrid .card.drawer-open").forEach(function(card){
    card.classList.remove("drawer-open");
    const d = card.querySelector(".shop-drawer");
    if(d) d.setAttribute("aria-hidden", "true");
    const b = card.querySelector(".card-drawer-btn"); if(b) b.setAttribute("aria-expanded", "false");
  });
}
function toggleShopDrawer(event, id){
  if(event) event.stopPropagation();
  const card = document.querySelector('[data-shop-card="' + id + '"]');
  if(!card) return;
  const wasOpen = card.classList.contains("drawer-open");
  closeShopDrawers();
  if(wasOpen) return;
  card.classList.add("drawer-open");
  drawerOpenedAt = Date.now();
  const d = card.querySelector(".shop-drawer"); if(d) d.setAttribute("aria-hidden", "false");
  const b = card.querySelector(".card-drawer-btn"); if(b) b.setAttribute("aria-expanded", "true");
}
/* One open drawer at most. Outside tap / Escape / page scroll all close
   it. The scroll listener is passive and only closes — it never moves
   the page, and scrolling inside the drawer itself does not fire it.
   Grace window: a scroll that was already in flight when the drawer
   opened (a fling, or the browser settling after a tap) must not close
   it on arrival — only scrolls that start 400ms after opening count. */
let drawerOpenedAt = 0;
document.addEventListener("click", function(e){
  if(e.target.closest(".shop-drawer, .card-drawer-btn")) return;
  closeShopDrawers();
});
document.addEventListener("keydown", function(e){
  if(e.key === "Escape") closeShopDrawers();
});
window.addEventListener("scroll", function(){ if(Date.now() - drawerOpenedAt < 400) return; closeShopDrawers(); }, { passive: true });
/* Uniform card heights (2026-12-05): every visible shop card gets the
   measured max height of its grid, so all cards are the same length at
   any viewport. Re-run on resize, font load, and after every grid
   render (renderShopGrids calls this). Drawer is absolutely positioned
   so it never contributes to a card's measured height. */
let shopEqualizeTimer = null;
function equalizeShopCards(){
  ["productGrid", "catalogGrid"].forEach(function(gridId){
    const grid = document.getElementById(gridId);
    if(!grid || grid.offsetParent === null) return;
    const cards = grid.querySelectorAll(":scope > .card");
    if(!cards.length) return;
    cards.forEach(function(c){ c.style.height = ""; });
    let max = 0;
    cards.forEach(function(c){ if(c.offsetHeight > max) max = c.offsetHeight; });
    if(max > 0) cards.forEach(function(c){ c.style.height = max + "px"; });
    // Per-row buy-button equalization (2026-12-05): "More info" sits
    // just above .card-actions inside the pinned .card-foot, so its
    // height follows the actions block. Sold-out / draft / coming-soon
    // cards have only one short button while buyable neighbours wrap
    // 3-4 buttons + an eBay link — without this, "More info" lands up
    // to ~140px lower on the short card. Equalize the actions height
    // per visual row, then re-equalize card heights in case a card grew.
    const rows = {};
    cards.forEach(function(c){
      const top = Math.round(c.getBoundingClientRect().top);
      (rows[top] = rows[top] || []).push(c);
    });
    Object.keys(rows).forEach(function(top){
      const acts = rows[top].map(function(c){ return c.querySelector(":scope > .card-foot > .card-actions"); }).filter(Boolean);
      acts.forEach(function(a){ a.style.height = ""; });
      let aMax = 0;
      acts.forEach(function(a){ if(a.offsetHeight > aMax) aMax = a.offsetHeight; });
      if(aMax > 0) acts.forEach(function(a){ a.style.height = aMax + "px"; });
    });
    let max2 = 0;
    cards.forEach(function(c){ if(c.offsetHeight > max2) max2 = c.offsetHeight; });
    if(max2 > max) cards.forEach(function(c){ c.style.height = max2 + "px"; });
  });
}
window.addEventListener("resize", function(){
  if(shopEqualizeTimer) clearTimeout(shopEqualizeTimer);
  shopEqualizeTimer = setTimeout(equalizeShopCards, 150);
});
window.addEventListener("load", equalizeShopCards);
if(document.fonts && document.fonts.ready) document.fonts.ready.then(equalizeShopCards);
function productCard(p){
  let priceLine, buyBtn;
  if(p.options){
    const initTotal = optDefaultTotal(p);
    priceLine = `<p><span style="color:var(--muted);font-size:14px">Total: </span><span class="price" data-opt-price="${p.id}">${money(initTotal)}</span>${p.ship ? ` <span class="ship">${p.ship}</span>` : ""}</p>` + optGroupsHTML(p);
    buyBtn = `<button class="btn" onclick="addProductVarToCart('${p.id}')">Add to cart</button>`;
  } else if(p.variations){
    const opts = p.variations.map((v,i)=>`<option value="${i}" title="${v.label} — ${money(v.price)}">${v.label} — ${money(v.price)}</option>`).join("");
    const lo = Math.min(...p.variations.map(v=>v.price)), hi = Math.max(...p.variations.map(v=>v.price));
    priceLine = `<p><span style="color:var(--muted);font-size:14px">Total: </span><span class="price" data-var-price="${p.id}">${money(p.variations[0].price)}</span>${saleSpansHTML(p, p.variations[0])}${p.ship ? ` <span class="ship">${p.ship}</span>` : ""}${lo!==hi ? ` <span style="color:var(--muted);font-size:13px">(${money(lo)} – ${money(hi)} depending on choice)</span>` : ""}</p>
      <label style="margin-top:2px">Choose:</label><select id="var-${p.id}" onchange="updateVarPrice('${p.id}')">${opts}</select>`;
    buyBtn = `<button class="btn" onclick="addProductVarToCart('${p.id}')">Add to cart</button>`;
  } else {
    priceLine = `<p><span class="price">${money(p.price)}</span>${saleSpansHTML(p, null)}${p.ship ? ` <span class="ship">${p.ship}</span>` : ""}</p>`;
    buyBtn = `<button class="btn" onclick="addToCart('${p.id}')">Add to cart</button>`;
  }
  return `<div class="card" data-shop-card="${p.id}">
    ${photoHTML(p,0)}
    ${p.badge ? `<p style="margin:8px 0 0"><span class="hot-badge">${p.badge}</span></p>` : ""}
    <div class="tag" style="margin-top:8px">${p.tag}</div>
    <h3>${p.name}</h3>
    ${priceLine}
    <div class="card-foot">
    ${shopDrawerHasContent(p) ? `<button type="button" class="card-drawer-btn" onclick="toggleShopDrawer(event,'${p.id}')" aria-expanded="false" aria-controls="drawer-${p.id}">More info ▾</button>` : ""}
    <p class="card-actions">${buyBtn}<button class="btn ghost" onclick="buyWithPayPal('${p.id}')">Buy with PayPal →</button><button class="btn ghost" onclick="payWithCashApp('${p.id}')">${CASH_APP_ICON} Pay with Cash App</button></p>
    </div>
    ${shopDrawerHasContent(p) ? cardDrawerHTML(p) : ""}
  </div>`;
}
/* Dec 9, 2026 — Chris: dropdown menu on each song, platform buy
   options easier. Verified Apple release URLs (iTunes lookup);
   End of the year per-track Apple links don't exist until release
   Dec 31 (Spotify pre-save only, no preorder), so those use the
   artist page + tiny.cc pre-save. */
const MUSIC_APPLE_RELEASES = {
  "album-blooming-season": "https://music.apple.com/us/album/blooming-season-album-redux/1888096863",
  "album-self-titled": "https://music.apple.com/us/album/self-titled/1870402974",
  "ep-blooming-season": "https://music.apple.com/us/album/blooming-season-ep/1878149756",
  "single-ilybwtlwd": "https://music.apple.com/us/album/ilybwtlwd-single/6774425050",
  "single-grew-in-the-wrong-direction": "https://music.apple.com/us/album/grew-in-the-wrong-direction-single/6776191951",
  "single-made-it-out-alive": "https://music.apple.com/us/album/made-it-out-alive-single/1874646517",
  "single-gas-station-dope": "https://music.apple.com/us/album/gas-station-dope-single/6786620376",
  "single-leaving-it-all-behind": "https://music.apple.com/us/album/leaving-it-all-behind-single/6773158830"
};
/* ---------- A Steady Heart — track previews (Dec 19, 2026) ----------
   Chris's design: ONE music listing. A track dropdown with the same
   preview iTunes serves (Apple's own preview audio, fetched from the
   iTunes catalog), and one Buy Album button. Track data below was
   pulled from the live iTunes catalog for the two albums that are
   out now; "End of the year" (Dec 31) joins when Apple lists it. */
const MUSIC_TRACKS = {"blooming": {"tracks": [{"n": "Start of the show", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/b1/06/d5/b106d583-500e-f7f3-a67f-30b644106cf5/mzaf_17050270459957772172.plus.aac.p.m4a"}, {"n": "Look for the red flags", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/b8/01/c4/b801c40e-a5c8-6a35-2a9f-cdd184316197/mzaf_18351933342915432739.plus.aac.p.m4a"}, {"n": "A thing called confidence", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/9d/6a/e3/9d6ae378-c7cc-e713-dfe4-03a45ff7bae6/mzaf_11181783947519745516.plus.aac.p.m4a"}, {"n": "Our blooming season (Redux)", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/67/bf/f7/67bff718-07d0-1b16-5bc1-dacc62b92eb8/mzaf_954936374999045515.plus.aac.p.m4a"}, {"n": "Honest is the best policy", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/05/f3/78/05f378e2-5fe8-633f-297b-a85818941b22/mzaf_1161569573683933895.plus.aac.p.m4a"}, {"n": "Safe here by me", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/0b/3a/a9/0b3aa9cf-f8aa-2083-a1ba-645bb66afa93/mzaf_3470361509293262136.plus.aac.p.m4a"}, {"n": "Make that stuff happen", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/e2/cb/a0/e2cba026-dc60-b3c6-78fc-1a0f3c2009a3/mzaf_17858655330886236274.plus.aac.p.m4a"}, {"n": "You ruin everything and I let you", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/67/0f/b7/670fb70e-56da-1ef7-aeb2-10885ca4c328/mzaf_6455421243840594919.plus.aac.p.m4a"}, {"n": "So risqué", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/bb/c3/af/bbc3af50-30df-fdfe-68c5-38658be9fc13/mzaf_17288374832016229863.plus.aac.p.m4a"}, {"n": "Used to", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/a3/cd/c2/a3cdc2b3-56b3-4798-cbef-102722e1b40e/mzaf_10797119890594182767.plus.aac.p.m4a"}, {"n": "Aiming to tease me", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/db/19/46/db1946a1-2719-af1b-23d0-1c72ad31d136/mzaf_1253914552925278043.plus.aac.p.m4a"}, {"n": "I hate that I miss that city", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/11/8f/e4/118fe4b3-d9e3-f77a-2b0d-75a855c3e15b/mzaf_8709460540248510036.plus.aac.p.m4a"}, {"n": "Dreaming of seeing you again", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/01/9d/29/019d29c5-46ec-64e8-bf64-c49b27e4fa52/mzaf_2097305800803304568.plus.aac.p.m4a"}, {"n": "I still believe in you", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/38/96/6c/38966c32-fea7-b5a7-f5b4-1dc002e957cd/mzaf_13594918147073204814.plus.aac.p.m4a"}, {"n": "Betting it all on sun", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/4e/b9/2d/4eb92da9-a795-0353-c410-bb4dcede317b/mzaf_415011475345517584.plus.aac.p.m4a"}, {"n": "The first sprout", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/7a/53/69/7a536956-d27e-b756-0e72-293972aaaef6/mzaf_9119293149065247924.plus.aac.p.m4a"}, {"n": "Crossfire over my own words", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/45/fb/89/45fb8970-e0c1-bef1-859e-509d105fb431/mzaf_2388678681259293091.plus.aac.p.m4a"}, {"n": "Karma is such a killer", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/32/dc/ac/32dcac31-745c-9adb-b878-d54e7b8eb640/mzaf_13871785994523807659.plus.aac.p.m4a"}]}, "selftitled": {"tracks": [{"n": "Another night in Jacksonville", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/54/15/bd/5415bdfe-9db5-fc54-624f-bca372893e72/mzaf_7746375932681673542.plus.aac.p.m4a"}, {"n": "Our leaving song", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/2e/dd/67/2edd6722-3828-23a2-aab9-b8c97a60fe08/mzaf_9960043329344798450.plus.aac.p.m4a"}, {"n": "She's got your smile", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/aa/6d/c0/aa6dc0a5-c116-7d6c-f322-f5d2ae60793d/mzaf_10520686250124815984.plus.aac.p.m4a"}, {"n": "When two worlds collide", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/c4/fa/90/c4fa9076-9ed7-164a-ebb5-de007c620e20/mzaf_12766130620834902520.plus.aac.p.m4a"}, {"n": "Together once again", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/15/62/12/1562128d-7856-c209-f22b-ad6d82862587/mzaf_16633868877056506306.plus.aac.p.m4a"}, {"n": "Carousel Crush (Radio Edit)", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/4a/6e/ef/4a6eef88-0902-97c8-73da-b74bc1c5a775/mzaf_3326462498198228791.plus.aac.p.m4a"}, {"n": "Look towards the light", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/95/fc/a0/95fca0ac-b151-822e-46e4-d00fd989ef22/mzaf_16533535520969248184.plus.aac.p.m4a"}, {"n": "Not stalling, I'm just styling", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/4b/ee/f0/4beef051-f4cf-dd2a-9d84-efd6ce2e4086/mzaf_15618255852007183447.plus.aac.p.m4a"}, {"n": "Painted Letters", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/fe/d4/d8/fed4d8a0-fdaa-0984-9385-550f4146fc4e/mzaf_2412416967386435370.plus.aac.p.m4a"}, {"n": "Shouldn't I be happy again?", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/bc/5b/72/bc5b72e2-98a6-3732-8936-2646b903714c/mzaf_11183778456673714848.plus.aac.p.m4a"}, {"n": "They're just human", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/05/dc/20/05dc2084-3697-9ab5-efc1-5a4027df0657/mzaf_12996309357374542542.plus.aac.p.m4a"}, {"n": "Any other day", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/cf/78/01/cf780157-41b1-093d-e260-520e2b824608/mzaf_9660262492010443973.plus.aac.p.m4a"}, {"n": "Another Night in Jacksonville (Pop Punk Re-recording)", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/bc/76/47/bc76477c-449a-e09b-393e-6444c128c6a8/mzaf_5005956686237892880.plus.aac.p.m4a"}, {"n": "Bloodrush in the Ballroom", "p": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/cc/d3/26/ccd3268a-f639-6b07-7138-7652a3037104/mzaf_16604316992943468613.plus.aac.p.m4a"}]}};
let _musicAudio = null;
function musicAlbumOf(c){
  if(!c) return null;
  if(c.id === "album-blooming-season") return MUSIC_TRACKS.blooming;
  if(c.id === "album-self-titled") return MUSIC_TRACKS.selftitled;
  return null;
}
function musicTracksHTML(c){
  const alb = musicAlbumOf(c); if(!alb) return "";
  const opts = alb.tracks.map((t, i) => `<option value="${i}">${i + 1}. ${t.n}</option>`).join("");
  return `<div style="margin-top:10px;text-align:left">
    <label for="trk-${c.id}" style="font-size:13px;color:var(--muted)">🎧 Preview a track (same preview iTunes plays):</label>
    <div style="display:flex;gap:6px;margin-top:4px;align-items:center">
      <select id="trk-${c.id}" style="flex:1;min-width:0" onchange="musicTrackPick('${c.id}')">${opts}</select>
      <button type="button" class="btn ghost" id="trkbtn-${c.id}" onclick="musicTrackPlay('${c.id}')">▶ Preview</button>
    </div>
    <p style="font-size:11px;color:var(--muted);margin:4px 0 0">Short preview clip, courtesy of Apple/iTunes.</p>
  </div>`;
}
function musicTrackPick(id){
  const a = _musicAudio;
  if(a && !a.paused && a.dataset.forId === id){ a.pause(); }
  const b = document.getElementById("trkbtn-" + id);
  if(b) b.textContent = "▶ Preview";
}
function musicTrackPlay(id){
  const sel = document.getElementById("trk-" + id); if(!sel) return;
  const c = findItem(id); const alb = musicAlbumOf(c); if(!alb) return;
  const t = alb.tracks[Number(sel.value)]; if(!t) return;
  const btn = document.getElementById("trkbtn-" + id);
  if(_musicAudio && !_musicAudio.paused && _musicAudio.dataset.forId === id && _musicAudio.dataset.src === t.p){
    _musicAudio.pause(); if(btn) btn.textContent = "▶ Preview"; return;
  }
  if(_musicAudio) _musicAudio.pause();
  document.querySelectorAll("[id^='trkbtn-']").forEach(b => { b.textContent = "▶ Preview"; });
  _musicAudio = new Audio(t.p);
  _musicAudio.dataset.forId = id; _musicAudio.dataset.src = t.p;
  _musicAudio.addEventListener("ended", () => { if(btn) btn.textContent = "▶ Preview"; });
  _musicAudio.play().catch(() => {});
  if(btn) btn.textContent = "⏸ Pause";
}

function musicPlatformHTML(c){
  if(!/a steady heart/i.test((c.name || "") + " " + (c.tag || ""))) return "";
  // Dec 19, 2026 — grid cards stay clean: no platform picker on the
  // card itself. It renders on the album's own page (detail view),
  // detected by the detail view being open for this item.
  var det = document.getElementById("detailView");
  if(!(det && det.style.display !== "none" && det.innerHTML.indexOf(c.name) >= 0)) return "";
  const apple = MUSIC_APPLE_RELEASES[c.id] || MUSIC_LINKS.apple;
  const isEnd = /end of the year/i.test(c.name || "");
  return `<div style="margin-top:8px;text-align:left">
    <label for="plat-${c.id}" style="font-size:13px;color:var(--muted)">Buy on platform:</label>
    <div style="display:flex;gap:6px;margin-top:4px">
      <select id="plat-${c.id}" style="flex:1;min-width:0">
        <option value="${apple}">🍎 iTunes / Apple Music</option>
        <option value="${MUSIC_LINKS.spotify}">🟢 Spotify</option>
        ${isEnd ? `<option value="http://tiny.cc/asteadyheart">♥ Pre-save on Spotify</option>` : ""}
        <option value="https://allmylinks.com/ashmusic">🔗 All platforms (AllMyLinks)</option>
      </select>
      <button type="button" class="btn ghost" onclick="openPlatformBuy('${c.id}')">Go →</button>
    </div>
    <p style="font-size:11px;color:var(--muted);margin:4px 0 0">Checkout happens on Apple or whichever platform you pick.</p>
  </div>`;
}
function openPlatformBuy(id){
  const sel = document.getElementById("plat-" + id);
  if(sel && sel.value) window.open(sel.value, "_blank", "noopener");
}
function catalogCard(c){
  const photo = (c.imgs && c.imgs.length)
    ? photoHTML(c,0)
    : `<div class="photo" onclick="openLightbox('${c.id}',0)">
    <span class="count">📷 1 / 3</span>
    <img src="${PLACEHOLDER_IMG}" alt="Photo placeholder — ${c.name}" onerror="this.style.display='none'">
    <div class="big">${c.icon}</div>
    <div class="lbl">Photo — not uploaded yet</div>
    <div class="sub">${c.name}<br>Upload via Drive folder or chat</div>
  </div>`;
  let priceLine, buyBtn;
  if(c.outOfStock){
    priceLine = (c.price != null ? `<p><span class="price">${money(c.price)}</span></p>` : ``) +
      `<p><span class="pill" style="border-color:var(--pink);color:var(--pink)">🔴 SOLD OUT — not for sale</span></p>
      <p style="font-size:13px">Sold out — no longer available.</p>`;
    buyBtn = `<button class="btn" disabled>Sold out</button>`;
  } else if(c.draft){
    priceLine = `<p><span class="price">${money(c.price)}</span></p>
      <p><span class="pill">✏️ DRAFT — not posted yet</span></p>`;
    buyBtn = `<button class="btn" disabled>Draft — not for sale yet</button>`;
  } else if(c.comingSoon){
    priceLine = `<p><span class="pill">🕐 PRICE COMING SOON</span></p>
      <p style="font-size:13px">Photo + assessment on file — Ash prices it before it goes on sale.</p>`;
    buyBtn = `<button class="btn" disabled>Price coming soon</button>`;
  } else if(c.options){
    const initTotal = optDefaultTotal(c);
    priceLine = `<p><span style="color:var(--muted);font-size:14px">Total: </span><span class="price" data-opt-price="${c.id}">${money(initTotal)}</span></p>` + optGroupsHTML(c);
    buyBtn = `<button class="btn" onclick="addCatalogToCart('${c.id}')">Add to cart</button>`;
  } else if(c.variations){
    const opts = c.variations.map((v,i)=>`<option value="${i}" title="${v.label} — ${money(v.price)}">${v.label} — ${money(v.price)}</option>`).join("");
    const lo = Math.min(...c.variations.map(v=>v.price)), hi = Math.max(...c.variations.map(v=>v.price));
    priceLine = `<p><span style="color:var(--muted);font-size:14px">Total: </span><span class="price" data-var-price="${c.id}">${money(c.variations[0].price)}</span>${saleSpansHTML(c, c.variations[0])}${lo!==hi ? ` <span style="color:var(--muted);font-size:13px">(${money(lo)} – ${money(hi)} depending on choice)</span>` : ""}</p>
      <label style="margin-top:2px">Choose:</label><select id="var-${c.id}" onchange="updateVarPrice('${c.id}')">${opts}</select>`;
    buyBtn = `<button class="btn" onclick="addCatalogToCart('${c.id}')">Add to cart</button>`;
  } else {
    priceLine = `<p><span class="price">${money(c.price)}</span>${saleSpansHTML(c, null)}${c.ship ? ` <span class="ship">${c.ship}</span>` : ""}</p>`;
    buyBtn = `<button class="btn" onclick="addCatalogToCart('${c.id}')">Add to cart</button>`;
  }
  const ebayLink = (c.ebay && !c.outOfStock) ? ` <a href="https://www.ebay.com/itm/${c.ebay}" target="_blank" rel="noopener" style="font-size:13px">View on eBay ↗</a>` : "";
  return `<div class="card" data-shop-card="${c.id}">${photo}
    ${c.badge ? `<p style="margin:8px 0 0"><span class="hot-badge">${c.badge}</span></p>` : ""}
    <div class="tag" style="margin-top:8px">${c.tag}</div>
    <h3><a href="shop.html?item=${c.id}" style="color:var(--ink);text-decoration:none">${c.name}</a></h3>
    ${priceLine}
    ${musicPlatformHTML(c)}
    <div class="card-foot">
    ${shopDrawerHasContent(c) ? `<button type="button" class="card-drawer-btn" onclick="toggleShopDrawer(event,'${c.id}')" aria-expanded="false" aria-controls="drawer-${c.id}">More info ▾</button>` : ""}
    <p class="card-actions">${buyBtn}${!(c.outOfStock||c.draft||c.comingSoon) ? `<button class="btn ghost" onclick="buyWithPayPal('${c.id}')">Buy with PayPal →</button><button class="btn ghost" onclick="payWithCashApp('${c.id}')">${CASH_APP_ICON} Pay with Cash App</button>` : ""}${ebayLink}</p>
    </div>
    ${shopDrawerHasContent(c) ? cardDrawerHTML(c) : ""}
  </div>`;
}
function renderPageSections(){
  const set = (id, html) => { const el = document.getElementById(id); if(el) el.innerHTML = html; };
  set("servicesGrid", SERVICES.map(s => `<div class="card"><div style="font-size:28px">${s[0]}</div><h3>${s[1]}</h3><p>${s[2]}</p></div>`).join(""));
  set("pricingTableHome", PRICE_TABLE);
  set("pricingTableServices", PRICE_TABLE);
  set("pricingTablePrints", PRICE_TABLE);
  // Shop grids go through renderShopGrids() so the search / category /
  // price filter can re-render them without touching the rest of the page.
  renderShopGrids();
  set("soonGrid", SOON.map(s => `<div class="card"><div style="font-size:28px">${s.icon}</div>
    <div class="tag">${s.tag}</div><h3>${s.name}</h3>
    <p><b style="color:var(--ink)">${s.price}</b>${s.note ? " · "+s.note : ""}</p></div>`).join(""));
  // (Featured/catalog dedupe lives in shopDedupedCatalog(), used by renderShopGrids.)
  set("slabGrid", SLABS.map(s => `<div class="card"><div class="photo" style="cursor:default"><img src="${s[0]}" alt="${s[1]}"></div>
    <h3 style="margin-top:10px">${s[1]}</h3><p>${s[2]}<br>Individual market-based listing</p></div>`).join(""));
  set("vendorGrid", VENDOR.map(v => `<div class="card"><div style="font-size:28px">${v[0]}</div><h3>${v[1]}</h3><p>${v[2]}</p></div>`).join(""));
  set("followRow", followRowHTML());
  const follow2 = document.getElementById("followRowMusic");
  if(follow2) follow2.innerHTML = followRowHTML(true);
  // Verbatim line (2026-11-22) — sits right above the streaming links
  // in the footer (and the music page's copy of the row), so the line
  // and the links read as one unit.
  const streamLine = "If you like his website, listen to 'A Steady Heart' on all major streaming platforms!";
  ["followRow", "followRowMusic"].forEach(function (id) {
    const row = document.getElementById(id);
    if (row) row.insertAdjacentHTML("beforebegin", '<p class="stream-line">' + streamLine + "</p>");
  });
}

/* ---------- shop search + filters (2026-11-30) ----------
   The shop's new way of searching: a text box, category chips, and a
   price filter, all re-rendering the Featured + catalog grids in place.
   No backend or data change — PRODUCTS (8) + CATALOG (54) are already
   in memory; the grids just get filtered before they are drawn.
   Category is keyword matching, because no item has a category field —
   `tag` is a display label, not a category. Chips match name + tag
   only: descriptions mention things like a "3D printed slab bumper"
   on a card, which would misfile cards under 3D Prints. The free-text
   box matches name + tag + description. Price uses the listed base
   price; items with no numeric price (sold-out, price coming soon)
   only show under "Any price". */
const SHOP_CATEGORIES = {
  all: { label: "All", kws: null },
  cards: { label: "Cards", kws: ["graded card", "raw card", "sports card", "tcg"] },
  ungraded: { label: "Ungraded Cards", kws: ["raw card"] },
  graded: { label: "Graded Cards", kws: ["graded card"] },
  pokemon: { label: "Pokemon TCG", kws: ["pokemon tcg"] },
  yugioh: { label: "Yu-Gi-Oh!", kws: ["yu-gi-oh", "yugioh"] },
  magic: { label: "Magic: The Gathering", kws: ["magic: the gathering", "magic the gathering", "mtg"] },
  l5r: { label: "Legend of the Five Rings", kws: ["legend of the five rings", "l5r"] },
  deadlands: { label: "Deadlands", kws: ["deadlands"] },
  onepiece: { label: "One Piece", kws: ["one piece"] },
  shadowfist: { label: "Shadowfist", kws: ["shadowfist"] },
  football: { label: "Football", kws: ["football"] },
  basketball: { label: "Basketball", kws: ["basketball"] },
  baseball: { label: "Baseball", kws: ["baseball"] },
  accessories: { label: "TCG Accessories", kws: ["tcg accessories"] },
  handhelds: { label: "Handhelds", kws: ["handheld", "amby", "tsp", "trimui", "nds"] },
  comics: { label: "Comics", kws: ["comic"] },
  sealed: { label: "Sealed", kws: ["sealed pack", "booster pack", "booster"] },
  christmas: { label: "Christmas", kws: ["christmas"] },
  unopened: { label: "Unopened", kws: ["unopened"] },
  prints: { label: "3D Prints", kws: ["3d print", "miniature", "replica", "display stand"] },
  games: { label: "Games & Tech", kws: ["video game", "raspberry pi", "n64", "loose cart", "games & tech"] },
  collectibles: { label: "Collectibles", kws: ["enamel pin", "coin display", "vinyl", "alarm clock", "keychain"] },
  music: { label: "🎵 A Steady Heart Music", kws: ["digital album", "digital single", "cd album", "a steady heart"] },
};
const shopFilter = { q: "", cat: "all", price: "any" };
// Featured = PRODUCTS; the full catalog must not repeat them (2026-11-30).
// Five handhelds live in both arrays under different ids but identical
// names, so the shop page showed them twice. Dedupe by normalized name
// — findItem/?item= still resolves the catalog id, so the items stay
// buyable from their Featured card and from direct links.
function shopDedupedCatalog(){
  const featuredNames = new Set(PRODUCTS.map(p => String(p.name || "").trim().toLowerCase()));
  // (2026-12-04) Drafts never show on the public shop — approved but not
  // posted yet means hidden entirely, not a "DRAFT" pill on a live card.
  return CATALOG.filter(c => !c.draft && !c.hiddenSoldOut && !featuredNames.has(String(c.name || "").trim().toLowerCase()));
}
function shopSearchWords(){
  return shopFilter.q ? shopFilter.q.split(/\s+/).filter(Boolean) : [];
}
// Plural folding: "boxes" must find "Foldable Gift Box", and "box" must
// still find it too. Each query word tries its singular/plural forms.
function shopWordForms(w){
  const forms = [w];
  // Only fold plurals on words long enough that stripping a suffix
  // leaves a real stem — "ams" must NOT fold to "am" (matches everything).
  if(w.length > 3){
    if(w.endsWith("es")) forms.push(w.slice(0, -2));
    else if(w.endsWith("s")) forms.push(w.slice(0, -1));
  }
  forms.push(w + "s", w + "es");
  return forms;
}
function shopWordScore(it, word){
  // Best match quality for one search word: whole-word hits in the
  // name/tag outrank substring hits, so "AMS" finds the Bambu AMS
  // holder before the Amby handhelds (whose only hit is "ams" inside
  // "programs" in their descriptions).
  const name = String(it.name || "").toLowerCase();
  const tag = String(it.tag || "").toLowerCase();
  const desc = String(it.desc || "").toLowerCase();
  const words = s => s.split(/[^a-z0-9]+/).filter(Boolean);
  let best = 0;
  for(const form of shopWordForms(word)){
    if(words(name).includes(form)) best = Math.max(best, 100);
    else if(words(tag).includes(form)) best = Math.max(best, 60);
    else if(name.includes(form)) best = Math.max(best, 40);
    else if(words(desc).includes(form)) best = Math.max(best, 30);
    else if(tag.includes(form)) best = Math.max(best, 20);
    else if(desc.includes(form)) best = Math.max(best, 10);
  }
  return best;
}
function shopMatchScore(it){
  return shopSearchWords().reduce((n, w) => n + shopWordScore(it, w), 0);
}
function shopMatches(it){
  if(shopFilter.q){
    const hay = ((it.name || "") + " " + (it.tag || "") + " " + (it.desc || "")).toLowerCase();
    // Multi-word search is AND across words: every word must appear
    // somewhere in the item's text ("Spectrum drum", "gift boxes").
    if(!shopSearchWords().every(w => shopWordForms(w).some(f => hay.includes(f)))) return false;
  }
  if(shopFilter.cat !== "all"){
    const cat = SHOP_CATEGORIES[shopFilter.cat];
    const hay = ((it.name || "") + " " + (it.tag || "")).toLowerCase();
    if(!cat || !cat.kws.some(k => hay.includes(k))) return false;
  }
  if(shopFilter.price !== "any"){
    const p = (typeof it.price === "number") ? it.price : null;
    if(p == null) return false;
    if(shopFilter.price === "50plus"){ if(p < 50) return false; }
    else if(p >= Number(shopFilter.price)) return false;
  }
  return true;
}
function renderShopGrids(){
  const set = (id, html) => { const el = document.getElementById(id); if(el) el.innerHTML = html; };
  const catVis = shopDedupedCatalog();
  const total = PRODUCTS.length + catVis.length;
  // (2026-12-05) Hide category chips with zero matching items — chips
  // that returned "No items match your search" (Magic: The Gathering,
  // Legend of the Five Rings, One Piece, Shadowfist — and Yu-Gi-Oh!
  // before the Konami sealed item arrived). Counts use the same
  // name+tag keyword matching as shopMatches, over PRODUCTS + the
  // deduped catalog, so a chip reappears automatically when matching
  // inventory is added. "All" always stays.
  const chipsHost = document.getElementById("shopSearchChips");
  if(chipsHost){
    const allItems = PRODUCTS.concat(catVis);
    chipsHost.querySelectorAll(".dwc-shop-chip[data-cat]").forEach(function(chip){
      const key = chip.getAttribute("data-cat");
      if(key === "all") return;
      const cat = SHOP_CATEGORIES[key];
      if(!cat || !cat.kws) return;
      const n = allItems.filter(function(it){
        const hay = ((it.name || "") + " " + (it.tag || "")).toLowerCase();
        return cat.kws.some(function(k){ return hay.includes(k); });
      }).length;
      chip.style.display = n ? "" : "none";
    });
  }
  const feat = PRODUCTS.filter(p => !p.draft && !p.hiddenSoldOut && shopMatches(p));
  const cat = catVis.filter(shopMatches);
  // (2026-12-05) With a text search, best matches first: whole-word /
  // name hits outrank substring hits ("AMS" → Bambu AMS holder first).
  // Stable sort keeps the original order inside equal scores.
  if(shopFilter.q){
    const byScore = (a, b) => shopMatchScore(b) - shopMatchScore(a);
    feat.sort(byScore);
    cat.sort(byScore);
  } else if(shopFilter.cat === "all"){
    // (2026-12-09, Chris) Music listings display like all inventory on
    // the shopping screen and in their own Music category, but sit
    // LOWER DOWN on the All tab — collectibles first, then albums /
    // CDs / singles. Stable partition keeps album→CD→single order
    // inside the music block; Music category + search unaffected.
    const isMusic = it => /a steady heart/i.test((it.name || "") + " " + (it.tag || ""));
    const rest = cat.filter(it => !isMusic(it));
    const music = cat.filter(isMusic);
    cat.length = 0; cat.push.apply(cat, rest.concat(music));
  }
  // (2026-12-05) A filter with no featured items hides the Featured
  // heading + grid instead of showing a "no match" message — the section
  // simply has nothing featured in that category. The category banner
  // (inserted below, before productGrid) still shows.
  const featSec = document.getElementById("featuredSection");
  const featHead = featSec ? featSec.querySelector("h2") : null;
  if(featHead) featHead.style.display = feat.length ? "" : "none";
  set("productGrid", feat.length ? feat.map(productCard).join("") : "");
  set("catalogGrid", cat.length ? cat.map(catalogCard).join("") : `<p style="color:var(--muted)">No items match your search. Try a different word, category, or price.</p>`);
  // (2026-12-05) The catalog heading follows the active category filter
  // instead of always claiming "collectibles only."
  const catHead = document.getElementById("catalogHeading");
  if(catHead){
    const catLabel = (shopFilter.cat !== "all" && SHOP_CATEGORIES[shopFilter.cat]) ? SHOP_CATEGORIES[shopFilter.cat].label : null;
    catHead.innerHTML = catLabel
      ? "Full catalog — <span class=\"grad-text\">" + catLabel.replace(/&/g, "&amp;") + ".</span>"
      : "Full catalog — <span class=\"grad-text\">collectibles + music.</span>";
  }
  // (2026-12-05) Home-page "live listings" count, computed from the same
  // data as the shop total: buyable items only — priced, not draft, not
  // coming-soon, not sold-out. PRODUCTS (8) + deduped CATALOG (79) = 87
  // on Dec 5; the hard-coded 87 in index.html is the no-JS fallback.
  const isBuyable = it => !it.draft && !it.comingSoon && !it.outOfStock && typeof it.price === "number";
  const homeCount = document.getElementById("homeListingCount");
  if(homeCount) homeCount.textContent = (PRODUCTS.filter(isBuyable).length + catVis.filter(isBuyable).length) + " live listings";
  // (2026-12-13, Chris) Category banners — every category gets a
  // smaller horizontal title plate (1200x360 webp in
  // R2 IMAGES bucket, key cat-banners/<cat>.webp, served via
  // /api/images?key=) whose picture fits that category: his own
  // stock photos first (Drive/site), generated generic genre art
  // only where no real photo exists (magic, onepiece, shadowfist,
  // football). Fancy signature RCR border + title plate in style.css.
  // The static shop-entry photo hides while a banner shows.
  document.querySelectorAll(".dwc-cat-banner").forEach(function (el) { el.remove(); });
  var CAT_BANNERS = {
    all:{label:"ALL",alt:"All — framed cards and a figure on the shop display",caption:"if we don't have your card, we will soon!"},
    cards:{label:"CARDS",alt:"Cards — rows of trading cards in the shop boxes",caption:"Every card type we can get for YOU!"},
    ungraded:{label:"UNGRADED CARDS",alt:"Ungraded cards — raw cards fanned in top loaders"},
    graded:{label:"GRADED CARDS",alt:"Graded cards — slabbed cards in display stands"},
    pokemon:{label:"POKEMON TCG",alt:"Pokemon TCG — graded Gengar ex with matching printed figure"},
    yugioh:{label:"YU-GI-OH!",alt:"Yu-Gi-Oh! — sealed Konami booster pack"},
    magic:{label:"MAGIC: THE GATHERING",alt:"Magic: The Gathering — fantasy spell cards, gems and a spellbook"},
    l5r:{label:"LEGEND OF THE FIVE RINGS",alt:"Legend of the Five Rings — rows of cards and packs"},
    deadlands:{label:"DEADLANDS",alt:"Deadlands — card packs and rows from the shop stock"},
    onepiece:{label:"ONE PIECE",alt:"One Piece — pirate adventure cards, straw hat, compass and skull-and-crossbones emblem"},
    shadowfist:{label:"SHADOWFIST",alt:"Shadowfist — martial-arts action cards, red silk sash and shadow-fist emblem"},
    football:{label:"FOOTBALL",alt:"Football — Bernie Kozar Playoff card from the shop stock"},
    basketball:{label:"BASKETBALL",alt:"Basketball — classic basketball cards on display stands"},
    baseball:{label:"BASEBALL",alt:"Baseball — Babe Ruth collector tin and card set"},
    accessories:{label:"TCG ACCESSORIES",alt:"TCG accessories — rotating hexagonal card display tower"},
    handhelds:{label:"HANDHELDS",alt:"Handhelds — RG476H playing Kingdom Hearts beside a second handheld console"},
    comics:{label:"COMICS",alt:"Comics — X-Force, Storm and Earthworm Jim comic books from the shop stock"},
    sealed:{label:"SEALED",alt:"Sealed — three sealed booster packs from the shop stock"},
    christmas:{label:"CHRISTMAS",alt:"Christmas — honeycomb bauble ornaments with pine and lights"},
    unopened:{label:"UNOPENED",alt:"Unopened — sealed Zelda figure in its package beside a blue ocarina"},
    prints:{label:"3D PRINTS",alt:"3D prints — printed deck boxes in green, honeycomb and drip"},
    games:{label:"GAMES & TECH",alt:"Games and tech — Raspberry Pi in a printed retro console shell"},
    collectibles:{label:"COLLECTIBLES",alt:"Collectibles — enamel pins from the shop display"},
    music:{label:"A STEADY HEART MUSIC",alt:"A Steady Heart Music — End of the year album artwork"}
  };
  var catBanner = CAT_BANNERS[shopFilter.cat] || null;
  var gridEl = document.getElementById("productGrid");
  if(catBanner && gridEl){
    gridEl.insertAdjacentHTML("beforebegin",
      '<figure class="dwc-cat-banner"><div class="dwc-cat-banner-frame">' +
      '<img src="/api/images?key=cat-banners%2F' + shopFilter.cat + '.webp" alt="' + catBanner.alt + '" width="1200" height="360" loading="lazy" decoding="async">' +
      '<div class="dwc-cat-banner-label">' + catBanner.label + '<small>Rare Candy Reserve</small></div>' +
      '</div>' +
      (catBanner.caption ? '<figcaption>' + catBanner.caption + '</figcaption>' : "") +
      '</figure>');
  }
  var entryImg = document.querySelector('img[src="images/dec5-29-magic-johnson-pikachu-display.jpg"]');
  var entryFig = entryImg ? entryImg.closest("figure") : null;
  if(entryFig) entryFig.style.display = catBanner ? "none" : "";
  const active = shopFilter.q || shopFilter.cat !== "all" || shopFilter.price !== "any";
  const countEl = document.getElementById("shopSearchCount");
  if(countEl) countEl.textContent = active ? ("Showing " + (feat.length + cat.length) + " of " + total + " items") : "";
  const clearBtn = document.getElementById("shopSearchClear");
  if(clearBtn) clearBtn.style.display = active ? "" : "none";
  document.querySelectorAll("#shopSearchChips .dwc-shop-chip").forEach(b => b.classList.toggle("active", b.dataset.cat === shopFilter.cat));
  // Re-rendering wipes option prices back to their defaults; refresh them.
  if(typeof refreshOptPrices === "function") refreshOptPrices();
  // Uniform card heights (2026-12-05) — after every grid render.
  if(typeof equalizeShopCards === "function") equalizeShopCards();
}
function initShopSearch(){
  // (2026-12-05) The chips in shop.html are static HTML, so the two new
  // Dec 5 categories (Christmas, Unopened) get their chips injected here
  // — same markup, same delegated click handler below. No-op if shop.html
  // ever gains them natively.
  const chipsHost = document.getElementById("shopSearchChips");
  if(chipsHost){
    [["christmas","Christmas"],["unopened","Unopened"]].forEach(function (pair){
      if(!chipsHost.querySelector('[data-cat="' + pair[0] + '"]')){
        const b = document.createElement("button");
        b.type = "button"; b.className = "dwc-shop-chip"; b.dataset.cat = pair[0];
        b.textContent = pair[1]; chipsHost.appendChild(b);
      }
    });
  }
  const input = document.getElementById("shopSearchInput");
  if(input) input.addEventListener("input", () => { shopFilter.q = input.value.trim().toLowerCase(); renderShopGrids(); });
  const price = document.getElementById("shopPriceFilter");
  if(price) price.addEventListener("change", () => { shopFilter.price = price.value; renderShopGrids(); });
  const chips = document.getElementById("shopSearchChips");
  if(chips) chips.addEventListener("click", (e) => {
    const b = e.target.closest(".dwc-shop-chip"); if(!b) return;
    shopFilter.cat = b.dataset.cat; renderShopGrids();
  });
  const clear = document.getElementById("shopSearchClear");
  if(clear) clear.addEventListener("click", () => {
    shopFilter.q = ""; shopFilter.cat = "all"; shopFilter.price = "any";
    if(input) input.value = "";
    if(price) price.value = "any";
    renderShopGrids();
  });
}
function followRowHTML(withExtra){
  const links = [
    ["🎵 Spotify", MUSIC_LINKS.spotify, false],
    ["🍎 Apple Music", MUSIC_LINKS.apple, false],
    ["▶ YouTube", MUSIC_LINKS.youtube, false],
    ["📻 iHeart", MUSIC_LINKS.iheart, false],
    ["☁️ SoundCloud", MUSIC_LINKS.soundcloud, false],
    ["📝 Lyrics", MUSIC_LINKS.lyrics, false],
    ["📘 Facebook", MUSIC_LINKS.facebook, false],
    ["🗳 Vote for his song", MUSIC_LINKS.vote, true],
    ["❤️ Donate", "about.html#donate", true, true],
    ["🔗 AllMyLinks", ALLMYLINKS_URL, false],
  ];
  if(withExtra) links.push(["🔗 HyperFollow", MUSIC_LINKS.hyperfollow, true]);
  return links.map(l => `<a href="${l[1]}"${l[3] ? "" : ' target="_blank" rel="noopener"'}${l[2] ? ' class="hot"' : ""}>${l[0]}</a>`).join("");
}

/* ---------- lightbox (3 photos per item, click to view) ---------- */
let lbProduct = null, lbIndex = 0;
function openLightbox(id, idx){
  lbProduct = findItem(id); if(!lbProduct) return;
  lbIndex = idx || 0;
  const imgs = varImgs(lbProduct) || lbProduct.imgs;
  const total = (imgs && imgs.length) || 3;
  if(lbIndex >= total) lbIndex = 0;
  renderLightbox();
  document.getElementById("lightbox").classList.add("open");
}
function renderLightbox(){
  const p = lbProduct; if(!p) return;
  const imgs = varImgs(p) || p.imgs;
  const total = (imgs && imgs.length) || 3;
  const lbPhoto = document.getElementById("lbPhoto");
  if(imgs && imgs[lbIndex]){
    lbPhoto.innerHTML =
      `<span class="count">📷 ${lbIndex+1} / ${total}</span>
       <img src="${imgs[lbIndex]}" alt="${p.name} — photo ${lbIndex+1}" onerror="this.style.display='none'">`;
    lbPhoto.classList.add("tall");
  } else {
    lbPhoto.innerHTML =
      `<span class="count">📷 ${lbIndex+1} / ${total}</span>
       <img src="${PLACEHOLDER_IMG}" alt="Photo placeholder" onerror="this.style.display='none'">
       <div class="big">${p.icon}</div>
       <div class="lbl">Photo ${lbIndex+1} of ${total} — not uploaded yet</div>
       <div class="sub">${p.name}<br>Upload: Drive folder or chat, named ${(p.slug || p.id)}-${lbIndex+1}.jpg</div>`;
    lbPhoto.classList.remove("tall");
  }
  document.getElementById("lbLabel").textContent = p.name + " — photo " + (lbIndex+1) + " of " + total;
}
function lbPrev(){ if(!lbProduct) return; const imgs = varImgs(lbProduct) || lbProduct.imgs; const t = (imgs && imgs.length) || 3; lbIndex = (lbIndex+t-1)%t; renderLightbox(); }
function lbNext(){ if(!lbProduct) return; const imgs = varImgs(lbProduct) || lbProduct.imgs; const t = (imgs && imgs.length) || 3; lbIndex = (lbIndex+1)%t; renderLightbox(); }
function closeLightbox(){ const lb = document.getElementById("lightbox"); if(lb) lb.classList.remove("open"); }
document.addEventListener("keydown", e => { if(e.key === "Escape"){ closeLightbox(); closeCart(); } });

/* ---------- shop detail view (?item=) ---------- */
function showDetail(id){
  const c = findItem(id); if(!c) return false;
  // (2026-12-04) Drafts are hidden everywhere public — a direct ?item= link
  // to one falls back to the shop grid instead of showing the draft.
  if(c.draft || c.hiddenSoldOut) return false;
  const grid = document.getElementById("catalogSection"), feat = document.getElementById("featuredSection");
  const det = document.getElementById("detailView"); if(!det) return false;
  if(grid) grid.style.display = "none";
  if(feat) feat.style.display = "none";
  const sch = document.getElementById("shopSearch"); if(sch) sch.style.display = "none";
  let buyHtml = "";
  if(c.outOfStock){
    buyHtml = `<p><span class="pill" style="border-color:var(--pink);color:var(--pink)">⛔ OUT OF STOCK — not for sale</span></p>
      <p style="font-size:14px">Sold — no longer available.</p>
      <button class="btn" disabled>Out of stock</button>`;
  } else if(c.draft){
    buyHtml = `<p><span class="price">${money(c.price)}</span></p>
      <p><span class="pill">✏️ DRAFT — not posted yet</span></p>
      <button class="btn" disabled>Draft — not for sale yet</button>`;
  } else if(c.comingSoon){
    buyHtml = `<p><span class="pill">🕐 PRICE COMING SOON</span></p>
      <p style="font-size:14px">Photo + assessment on file — Ash prices it before it goes on sale.</p>
      <button class="btn" disabled>Price coming soon</button>`;
  } else if(c.options){
    const initTotal = optDefaultTotal(c);
    // (2026-12-05) The add function must match the item's home array:
    // CATALOG items go through addCatalogToCart (which early-returns
    // for non-CATALOG ids), PRODUCTS items through addProductVarToCart
    // (which reads the selected variation/option price). The old code
    // hardcoded addCatalogToCart in the variations branch below, so a
    // PRODUCTS handheld detail (TSP, Amby, ...) clicked Add to cart and
    // nothing happened at all.
    const addFn = CATALOG.includes(c) ? "addCatalogToCart" : "addProductVarToCart";
    buyHtml = `<p><span style="color:var(--muted);font-size:14px">Total: </span><span class="price" data-opt-price="${c.id}">${money(initTotal)}</span></p>
      ${optGroupsHTML(c, true)}
      <p style="margin-top:12px"><button class="btn" onclick="${addFn}('${c.id}')">Add to cart</button> <button class="btn ghost" onclick="buyWithPayPal('${c.id}')">Buy with PayPal →</button> <button class="btn ghost" onclick="payWithCashApp('${c.id}')">${CASH_APP_ICON} Pay with Cash App</button></p>`;
  } else if(c.variations){
    const opts = c.variations.map((v,i)=>`<option value="${i}" title="${v.label} — ${money(v.price)}">${v.label} — ${money(v.price)}</option>`).join("");
    const lo = Math.min(...c.variations.map(v=>v.price)), hi = Math.max(...c.variations.map(v=>v.price));
    const addFn = CATALOG.includes(c) ? "addCatalogToCart" : "addProductVarToCart";
    buyHtml = `<p><span style="color:var(--muted);font-size:14px">Total: </span><span class="price" data-var-price="${c.id}">${money(c.variations[0].price)}</span>${saleSpansHTML(c, c.variations[0])}${lo!==hi ? ` <span style="font-size:13px;color:var(--muted)">(${money(lo)} – ${money(hi)} depending on choice)</span>` : ""}</p>
      <label>Choose:</label><select id="var-${c.id}" onchange="updateVarPrice('${c.id}')">${opts}</select>
      <p style="margin-top:12px"><button class="btn" onclick="${addFn}('${c.id}')">Add to cart</button> <button class="btn ghost" onclick="buyWithPayPal('${c.id}')">Buy with PayPal →</button> <button class="btn ghost" onclick="payWithCashApp('${c.id}')">${CASH_APP_ICON} Pay with Cash App</button></p>`;
  } else if(c.price != null){
    buyHtml = `<p><span class="price">${money(c.price)}</span>${saleSpansHTML(c, null)}${c.ship ? ` <span class="ship">${c.ship}</span>` : ""}</p>
      <p><button class="btn" onclick="${CATALOG.includes(c) ? "addCatalogToCart" : "addToCart"}('${c.id}')">Add to cart</button> <button class="btn ghost" onclick="buyWithPayPal('${c.id}')">Buy with PayPal →</button> <button class="btn ghost" onclick="payWithCashApp('${c.id}')">${CASH_APP_ICON} Pay with Cash App</button></p>`;
  }
  const detTotal = (c.imgs && c.imgs.length) || 3;
  const detHint = detTotal > 1
    ? `<p style="font-size:12px;color:var(--muted);margin:6px 0 0">📷 ${detTotal} photos — tap the photo, then use Prev / Next to browse</p>`
    : "";
  const videoHtml = c.video
    ? `<div style="margin-top:14px"><video src="${c.video}" controls muted playsinline preload="metadata" style="width:100%;border-radius:10px;background:#000"></video><p style="font-size:12px;color:var(--muted);margin:6px 0 0">🎬 Video — see it in action</p></div>`
    : "";
  det.innerHTML = `
    <p><a href="shop.html" onclick="hideDetail(event)">← Back to the full catalog</a></p>
    <div class="detail">
      <div>
        ${photoHTML(c,0)}
        ${detHint}
        ${videoHtml}
      </div>
      <div>
        <div class="tag">${c.tag}</div>
        <h1 style="font-size:30px">${c.name}</h1>
        ${c.desc ? `<p style="color:var(--muted)">${c.desc}</p>${piracyNoteHTML(c)}` : ""}
      </div>
    </div>
    <div class="dwc-detail-buy">
      ${buyHtml}
      ${(() => { const alb = musicAlbumOf(c); if(!alb) return "";
        const appleUrl = MUSIC_APPLE_RELEASES[c.id] || MUSIC_LINKS.apple;
        const direct = c.id === "album-blooming-season";
        return musicTracksHTML(c) + `<p style="margin-top:12px">`
          + (direct ? `<button class="btn" onclick="addToCart('${c.id}')">Buy Album — $10.00 direct from RCR</button> ` : "")
          + `<button class="btn ghost" onclick="window.open('${appleUrl}','_blank','noopener')">Buy Album on iTunes / Apple Music ↗</button></p>`
          + `<p style="font-size:12px;color:var(--muted)">${direct ? "Direct from RCR: digital delivery by email after payment is confirmed — the money goes to Chris, not a distributor cut." : "Checkout happens on Apple."}</p>`;
      })()}
      ${(c.ebay && !c.outOfStock) ? `<p><a href="https://www.ebay.com/itm/${c.ebay}" target="_blank" rel="noopener">View this item on eBay ↗</a></p>` : ""}
    </div>`;
  det.style.display = "block";
  window.scrollTo(0,0);
  return true;
}
function hideDetail(e){
  if(e) e.preventDefault();
  const det = document.getElementById("detailView");
  const grid = document.getElementById("catalogSection"), feat = document.getElementById("featuredSection");
  if(det) det.style.display = "none";
  if(grid) grid.style.display = "";
  if(feat) feat.style.display = "";
  const sch = document.getElementById("shopSearch"); if(sch) sch.style.display = "";
  history.replaceState(null, "", "shop.html");
}

/* ---------- estimator (PLA+ flat weight tiers — Chris, Dec 29, 2026) ----------
   Filament weight in grams is the ONLY input: 50g and under $20 ·
   up to 70g $35 · up to 100g $40 · over 100g is quote-only. No size
   tier, no material select, no color or rush factors — the old BASE
   size×material matrix is removed, not just hidden. */
function estimate(){
  const gEl = document.getElementById("estGrams"); if(!gEl) return;
  const out = document.getElementById("estOut"); if(!out) return;
  const g = parseFloat(gEl.value);
  if(!(g > 0)){ out.textContent = "—"; return; }
  if(g <= 50) out.textContent = money(20);
  else if(g <= 70) out.textContent = money(35);
  else if(g <= 100) out.textContent = money(40);
  else out.textContent = "Ask for a quote";
}

/* ---------- Chart Prices (2026-12-01) ----------
   Card price lookup on the shop page: card name + number, optional set,
   game, loose/graded, grade + grader. Calls /api/chart-prices, which
   returns real market data (TCG Price Lookup, TCGdex fallback for
   Pokemon raw). A graded price only ever shows when real graded sold
   data comes back — the endpoint says so plainly when it doesn't, and
   this code never fills one in. */
function cpEsc(s){ return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
function initChartPrices(){
  const form = document.getElementById("chartPricesForm"); if(!form) return;
  const cond = document.getElementById("cpCondition");
  const toggle = function(){
    const graded = cond.value === "graded";
    document.getElementById("cpGradeWrap").hidden = !graded;
    document.getElementById("cpGraderWrap").hidden = !graded;
  };
  cond.addEventListener("change", toggle);
  toggle();
}
async function chartPricesSubmit(e){
  e.preventDefault();
  const name = document.getElementById("cpName").value.trim();
  const number = document.getElementById("cpNumber").value.trim();
  const set = document.getElementById("cpSet").value.trim();
  const game = document.getElementById("cpGame").value;
  const graded = document.getElementById("cpCondition").value === "graded";
  const grade = document.getElementById("cpGrade").value;
  const grader = document.getElementById("cpGrader").value;
  const out = document.getElementById("cpResult");
  const btn = document.getElementById("cpSubmit");
  if(name.length < 2){ out.innerHTML = '<p class="dwc-chart-error">Type at least 2 letters of the card name.</p>'; return false; }
  btn.disabled = true;
  out.innerHTML = '<p style="color:var(--muted)">Checking prices…</p>';
  const params = new URLSearchParams({ name: name, game: game });
  if(number) params.set("number", number);
  if(set) params.set("set", set);
  if(graded){ params.set("graded", "1"); params.set("grade", grade); params.set("grader", grader); }
  let data = null;
  try {
    const res = await fetch("/api/chart-prices?" + params.toString());
    data = await res.json();
  } catch(err){ data = null; }
  btn.disabled = false;
  if(!data || !data.ok){
    out.innerHTML = '<p class="dwc-chart-error">' + cpEsc(data && data.error ? data.error : "The price check didn't come back — check your connection and try again.") + '</p>' +
      (data && data.ebay_sold_url ? '<p><a href="' + cpEsc(data.ebay_sold_url) + '" target="_blank" rel="noopener">See sold listings for this card on eBay →</a></p>' : '');
    return false;
  }
  let html = '<div class="dwc-chart-result">';
  if(data.image_url) html += '<img class="dwc-chart-img" src="' + cpEsc(data.image_url) + '" alt="' + cpEsc(data.card_name) + '">';
  html += '<div class="dwc-chart-body"><h3>' + cpEsc(data.card_name) + (data.set_name ? ' — ' + cpEsc(data.set_name) : '') + (data.number ? ' #' + cpEsc(data.number) : '') + '</h3>';
  if(data.raw){
    html += '<p class="dwc-chart-price">' + money(data.raw.market_cents / 100) + ' <span class="dwc-chart-price-label">raw / near mint</span></p>';
    if(data.raw_source) html += '<p class="dwc-chart-source">' + cpEsc(data.raw_source) + '</p>';
    if(data.raw.low_cents != null || data.raw.mid_cents != null || data.raw.high_cents != null){
      html += '<p class="dwc-chart-range">' +
        (data.raw.low_cents != null ? 'Low ' + money(data.raw.low_cents / 100) : '') +
        (data.raw.mid_cents != null ? ' · Mid ' + money(data.raw.mid_cents / 100) : '') +
        (data.raw.high_cents != null ? ' · High ' + money(data.raw.high_cents / 100) : '') + '</p>';
    }
  } else {
    html += '<p>No market price came back for this one.</p>';
  }
  if(graded){
    if(data.graded){
      html += '<p class="dwc-chart-price">' + money(data.graded.price_cents / 100) + ' <span class="dwc-chart-price-label">' + cpEsc(data.graded.grader.toUpperCase()) + ' ' + cpEsc(data.graded.grade) + ' — ' + cpEsc(data.graded.window) + '</span></p>';
    } else if(data.graded_note){
      html += '<p class="dwc-chart-note">' + cpEsc(data.graded_note) + '</p>';
    }
  }
  if(data.note) html += '<p class="dwc-chart-note">' + cpEsc(data.note) + '</p>';
  if(data.ebay_sold_url) html += '<p><a href="' + cpEsc(data.ebay_sold_url) + '" target="_blank" rel="noopener">See sold listings for this card on eBay →</a></p>';
  html += '<p class="dwc-chart-source">Source: ' + cpEsc(data.source) + (data.cached ? ' · cached result' : '') + '</p>';
  html += '</div></div>';
  out.innerHTML = html;
  return false;
}

/* ---------- character forge ---------- */
function forgePreview(){
  const v = id => { const el = document.getElementById(id); return el ? el.value.trim() : ""; };
  const set = (id, t) => { const el = document.getElementById(id); if(el) el.textContent = t; };
  set("forgeOutName", v("forgeName") || "Unnamed Character");
  set("forgeOutAlign", v("forgeAlign") || "True Neutral");
  set("forgeOutRace", v("forgeRace") || "Human");
  set("forgeOutClass", v("forgeClass") || "—");
  set("forgeOutOrigin", v("forgeOrigin") || "—");
  set("forgeOutStory", v("forgeStory") || "Their backstory will appear here as you type.");
}
function forgeRequest(){
  const el = document.getElementById("forgeMsg");
  if(el) el.textContent = "✓ Noted — this sends the sheet with the custom-mini request. (Character Forge mini starts from $12.)";
}

/* ---------- forms: post to /api/contact, mailto only as fallback ----------
   (2026-12-05) The forms used to be mailto-only: on a phone or a
   machine without a mail client configured, the draft never opened
   and the message silently vanished. Now they post to /api/contact,
   which stores the message in D1 and emails it when Resend is
   configured. A stored message is never lost even if email is down —
   the visitor is told honestly which happened. The mailto draft is
   kept as a last-resort fallback when the endpoint can't be reached. */
function validEmail(s){ return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s); }
// Returns "sent" (emailed), "stored" (saved but email delivery down),
// "invalid" (the server rejected it; the error is already shown) or
// null (couldn't reach the endpoint at all — caller falls back to a
// mailto draft instead of failing silently).
async function postFormMessage(kind, name, email, subject, body){
  try{
    const r = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: kind, name: name, email: email, subject: subject, body: body }) });
    const d = await r.json().catch(function(){ return {}; });
    if(r.ok && d.ok) return d.emailed ? "sent" : "stored";
    if(d && d.error) { alert(d.error); return "invalid"; }
    return null;
  }catch(err){ return null; }
}
function fieldErr(id, msgId, bad){
  const f = document.getElementById(id), m = document.getElementById(msgId);
  if(f) f.classList.toggle("err", bad);
  if(m) m.textContent = bad ? "Required." : "";
  return !bad;
}
function openMailDraft(to, subject, body){
  const url = "mailto:" + encodeURIComponent(to)
    + "?subject=" + encodeURIComponent(subject)
    + "&body=" + encodeURIComponent(body);
  window.location.href = url;
}
function submitContact(e){
  e.preventDefault();
  const name = document.getElementById("cName").value.trim();
  const email = document.getElementById("cEmail").value.trim();
  const msg = document.getElementById("cMsg").value.trim();
  let ok = true;
  ok = fieldErr("cName","cNameMsg", !name) && ok;
  const emailBad = !email || !validEmail(email);
  const ef = document.getElementById("cEmail"), em = document.getElementById("cEmailMsg");
  if(ef) ef.classList.toggle("err", emailBad);
  if(em) em.textContent = emailBad ? (email ? "That email doesn't look right." : "Required.") : "";
  ok = !emailBad && ok;
  ok = fieldErr("cMsg","cMsgMsg", !msg) && ok;
  if(!ok) return false;
  const body = "Name: " + name + "\nEmail: " + email + "\n\n" + msg +
    "\n\n— Sent from the Rare Candy Reserve contact form";
  postFormMessage("contact", name, email, "Website contact — " + name, body).then(function(r){
    const el = document.getElementById("contactMsg");
    if(r === "sent") el.textContent = "✓ Thanks — your message was sent to the shop. Chris will get back to you at " + email + ".";
    else if(r === "stored") el.textContent = "✓ Thanks — your message was saved for the shop (email delivery is down right now, but nothing is lost). Chris will see it as soon as he checks messages.";
    else if(r === null){
      openMailDraft(SHOP_CONTACT_EMAIL, "Website contact — " + name, body);
      el.textContent = "✓ The site couldn't send your message, so your email app should have opened with a draft addressed to the shop (" + SHOP_CONTACT_EMAIL + "). Hit send there to finish. (Recipient address still needs Ash's confirmation.)";
    }
  });
  return false;
}
function submitQuote(e){
  e.preventDefault();
  const name = document.getElementById("qName").value.trim();
  const email = document.getElementById("qEmail").value.trim();
  const details = document.getElementById("qDetails").value.trim();
  const photos = document.getElementById("qPhotos").value.trim();
  const miniType = document.getElementById("qMiniType").value;
  let ok = true;
  ok = fieldErr("qName","qNameMsg", !name) && ok;
  const emailBad = !email || !validEmail(email);
  const ef = document.getElementById("qEmail"), em = document.getElementById("qEmailMsg");
  if(ef) ef.classList.toggle("err", emailBad);
  if(em) em.textContent = emailBad ? (email ? "That email doesn't look right." : "Required.") : "";
  ok = !emailBad && ok;
  ok = fieldErr("qDetails","qDetailsMsg", !details) && ok;
  if(!ok) return false;
  const body = "Name: " + name + "\nEmail: " + email + "\nMini type: " + miniType + "\nProject details: " + details +
    (photos ? "\nReference pictures: " + photos : "") +
    "\n\n— Sent from the Rare Candy Reserve custom-order form";
  postFormMessage("quote", name, email, "Custom print quote request — " + name, body).then(function(r){
    const el = document.getElementById("quoteMsg");
    if(r === "sent") el.textContent = "✓ Thanks — your quote request was sent to the shop. Chris will get back to you at " + email + ".";
    else if(r === "stored") el.textContent = "✓ Thanks — your quote request was saved for the shop (email delivery is down right now, but nothing is lost). Chris will see it as soon as he checks messages.";
    else if(r === null){
      openMailDraft(SHOP_CONTACT_EMAIL, "Custom print quote request — " + name, body);
      el.textContent = "✓ The site couldn't send your request, so your email app should have opened with a draft addressed to the shop (" + SHOP_CONTACT_EMAIL + "). Hit send there to finish. (Recipient address still needs Ash's confirmation.)";
    }
  });
  return false;
}

/* ---------- shared form handler (radio / community / nerd pages) ----------
   One generic handler for every mailto-backed form on the new pages.
   Fields marked data-req are required (checkboxes must be checked).
   Gathers every named field into the email body and opens a pre-addressed
   draft to the shop, the same way the contact + quote forms already do. */
function submitSiteForm(e, subject){
  e.preventDefault();
  const f = e.target;
  let ok = true;
  f.querySelectorAll("[data-req]").forEach(el => {
    const bad = el.type === "checkbox" ? !el.checked : !el.value.trim();
    el.classList.toggle("err", bad);
    if(bad) ok = false;
  });
  if(!ok) return false;
  const lines = [];
  f.querySelectorAll("input,select,textarea").forEach(el => {
    if(!el.name) return;
    if(el.type === "checkbox") lines.push(el.name + ": " + (el.checked ? "Yes" : "No"));
    else if(el.value.trim()) lines.push(el.name + ": " + el.value.trim());
  });
  // The endpoint wants a name + (when the form asks for one) an email.
  // Forms that don't ask for an email (music submission) still post —
  // the endpoint stores them with no reply address.
  const fieldVal = function(want){
    const el = f.querySelector("[name=\"" + want + "\"]");
    return el ? el.value.trim() : "";
  };
  const who = fieldVal("Name") || fieldVal("Name / business") || fieldVal("Band name") || "Website visitor";
  const mail = fieldVal("Email");
  const body = lines.join("\n") + "\n\n— Sent from the Rare Candy Reserve website";
  postFormMessage("site", who, mail, subject, body).then(function(r){
    const msg = f.querySelector(".form-msg");
    if(!msg) return;
    if(r === "sent") msg.textContent = "✓ Thanks — your submission was sent to the shop.";
    else if(r === "stored") msg.textContent = "✓ Thanks — your submission was saved for the shop (email delivery is down right now, but nothing is lost).";
    else if(r === null){
      openMailDraft(SHOP_CONTACT_EMAIL, subject, body);
      msg.textContent = "✓ The site couldn't send your submission, so your email app should have opened with a draft addressed to the shop (" + SHOP_CONTACT_EMAIL + "). Hit send there to finish.";
    }
  });
  return false;
}

/* ---------- boot ---------- */
/* Mobile nav (M9): on small screens the header nav collapses behind a
   hamburger so the header is one compact row instead of a tall two-row
   nav. The button is injected here (shared script, all pages) so no
   HTML file needs editing. */
function setupMobileNav(){
  var header = document.querySelector("header.site");
  var nav = document.getElementById("mainNav");
  if(!header || !nav || document.getElementById("dwc-nav-toggle")) return;
  var btn = document.createElement("button");
  btn.id = "dwc-nav-toggle";
  btn.type = "button";
  btn.className = "dwc-nav-toggle";
  btn.setAttribute("aria-label", "Menu");
  btn.setAttribute("aria-expanded", "false");
  btn.setAttribute("aria-controls", "mainNav");
  btn.textContent = "☰";
  btn.onclick = function(){
    var open = header.classList.toggle("nav-open");
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    btn.textContent = open ? "✕" : "☰";
  };
  nav.parentNode.insertBefore(btn, nav);
  nav.addEventListener("click", function(e){
    if(e.target && e.target.tagName === "A"){ header.classList.remove("nav-open"); btn.setAttribute("aria-expanded","false"); btn.textContent = "☰"; }
  });
}
async function boot(){
  injectChrome();
  setupMobileNav();
  syncProfileButton();
  // CREATURE link TAKEN DOWN Dec 17, 2026 (Chris direct request): header rune
  // tiles that spelled CREATURE and led to oracle.html are disabled until the
  // game is finished. initOracleRunes() is intentionally NOT called — the
  // function, oracle.html and all game files are kept intact for relaunch.
  // initOracleRunes();
  await loadShopOverrides();
  await loadShopStock();
  const page = document.body.dataset.page || "";
  document.querySelectorAll("#mainNav a").forEach(a => a.classList.toggle("active", a.dataset.page === page));
  renderPageSections();
  initShopSearch();
  initChartPrices();
  refreshOptPrices();
  updateCount();
  estimate();
  forgePreview();
  renderCart();
  if(page === "shop"){
    const item = new URLSearchParams(location.search).get("item");
    if(item) showDetail(item);
    if(location.hash === "#checkout"){
      const cb = document.getElementById("checkoutBox");
      // Instant, not smooth: the smooth jump across the ~40,000px shop page
      // takes ~2s and a touch drag cannot cancel it (see goToCheckout).
      if(cb) cb.scrollIntoView({behavior:"instant"});
    }
  }
}
document.addEventListener("DOMContentLoaded", boot);

// Community sign-in state for the header button (spec §15): while signed
// in to the Community, the "Make a profile!" header button becomes a
// "Sign out" button instead. Signed out (or no profile on this device),
// it stays "Make a profile!". Signing out clears the Community device
// id — the account itself is untouched, so signing back in on the
// Community page restores it on that device.
//
// (2026-11-30, issue #6) the button used to start as "Make a profile!"
// on every page and only flip to "Sign out" after the /api/profile
// fetch came back — on a slow connection that took seconds, so /shop
// and /radio looked signed-out while /music and /community (checked
// later) looked signed-in. community.js now caches the last-known
// username in localStorage ("dwc-header-user"); this applies it
// synchronously at boot, then the fetch verifies/corrects it. If the
// fetch says there's no profile after all, the cached name is cleared
// and the button goes back to "Make a profile!".
function headerSignOutHandler(ev) {
  ev.preventDefault();
  try { localStorage.removeItem("dwc-device-id"); localStorage.removeItem("dwc-header-user"); } catch (e) {}
  location.reload();
}
function setHeaderSignedIn(btn, username) {
  var logo = btn.querySelector(".aml-logo");
  var sub = btn.querySelector(".aml-sub");
  if (logo) logo.textContent = "👋 Sign out";
  if (sub) sub.textContent = "@" + username;
  if (btn.getAttribute("href") !== "#") btn.href = "#";
  if (!btn.__dwcSignOut) { btn.__dwcSignOut = true; btn.addEventListener("click", headerSignOutHandler); }
}
function setHeaderSignedOut(btn) {
  var logo = btn.querySelector(".aml-logo");
  var sub = btn.querySelector(".aml-sub");
  if (logo) logo.textContent = "🍬 Make a profile!";
  if (sub) sub.textContent = "Join Vicinova!";
  btn.href = "community.html";
  if (btn.__dwcSignOut) { btn.removeEventListener("click", headerSignOutHandler); btn.__dwcSignOut = false; }
}
function syncProfileButton() {
  // (2026-11-30, QA #13) the inline pre-paint script in each page
  // marks the button data-dwc-header-btn and may already have flipped
  // it to "Sign out" (href="#") — select by the marker, not by the
  // href, or the fetch verification below would never find it.
  var btn = document.querySelector("[data-dwc-header-btn]") || document.querySelector('a.aml-btn[href="community.html"]');
  if (!btn) return;
  var deviceId = null;
  try { deviceId = localStorage.getItem("dwc-device-id"); } catch (e) {}
  if (!deviceId) return; // never signed in on this device — leave the button
  var cached = null;
  try { cached = localStorage.getItem("dwc-header-user"); } catch (e) {}
  if (cached) setHeaderSignedIn(btn, cached);
  fetch("/api/profile?device_id=" + encodeURIComponent(deviceId))
    .then(function (r) { return r.json(); })
    .then(function (data) {
      if (!data || !data.profile) {
        // Device id exists but no profile — stale cache; go back to
        // the sign-up button instead of a wrong "Sign out".
        try { localStorage.removeItem("dwc-header-user"); } catch (e) {}
        setHeaderSignedOut(btn);
        return;
      }
      notifDeviceId = deviceId;
      initNotifBell();
      try { localStorage.setItem("dwc-header-user", data.profile.username); } catch (e) {}
      setHeaderSignedIn(btn, data.profile.username);
    })
    .catch(function () { /* offline — leave the button as-is (cached name already applied) */ });
}

/* ---------- Oracle Sanctuary runes (v7) ----------
   Eight small rune buttons spelling CREATURE, inserted just before
   the header sign-out/profile button ([data-dwc-header-btn]) inside
   .head-actions — so they sit above the sign-out button. Faint glow,
   slow pulse; clicking any rune opens the Oracle Sanctuary.
   Hovering/tapping shows the letter + "Oracle Sanctuary" label;
   screen readers get the real label. Mirrors initNotifBell() (same
   insert-before pattern, same no-op when .head-actions or the header
   button is missing — e.g. pixel-art.html has neither). */
function initOracleRunes() {
  if (document.getElementById("oracleRunes")) return;
  var headerBtn = document.querySelector(".head-actions [data-dwc-header-btn]");
  if (!headerBtn || !headerBtn.parentNode) return;
  var letters = "CREATURE".split("");
  var wrap = document.createElement("div");
  wrap.className = "oracle-runes";
  wrap.id = "oracleRunes";
  wrap.setAttribute("role", "group");
  wrap.setAttribute("aria-label", "Oracle Sanctuary");
  letters.forEach(function (ch) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "oracle-rune";
    b.textContent = ch;
    b.title = ch + " — Oracle Sanctuary";
    b.setAttribute("aria-label", "Oracle Sanctuary");
    b.addEventListener("click", function () {
      // CREATURE easter egg: runes must be pressed in order C-R-E-A-T-U-R-E
      // within 30s. A single/random letter does nothing (Chris Dec 14).
      var now = Date.now();
      if (!window.__creatureEgg || now - window.__creatureEgg.at > 30000) window.__creatureEgg = { progress: 0, at: now };
      var egg = window.__creatureEgg, word = "CREATURE";
      if (ch === word[egg.progress]) { egg.progress++; egg.at = now; }
      else { egg.progress = (ch === "C") ? 1 : 0; egg.at = now; }
      if (egg.progress >= word.length) { egg.progress = 0; location.href = "oracle.html"; }
    });
    wrap.appendChild(b);
  });
  headerBtn.parentNode.insertBefore(wrap, headerBtn);
}

/* ---------- notifications bell (v3.8) ----------
   A 🔔 in the header between the Sign out button and the Cart button,
   only when signed in to the Community. Badge = unread count; click
   opens a dropdown of the newest notifications. Polls every 60s. If the
   notifications table isn't live yet, the bell shows with no badge and
   an empty panel ("No notifications yet") — nothing breaks. */
var notifDeviceId = null;
var notifTimer = null;
var notifOpen = false;
function notifEsc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function notifKindIcon(kind) {
  switch (kind) {
    case "message": return "💬";
    case "reply": return "↩️";
    case "comment": return "💬";
    case "heart": return "❤️";
    case "like": return "👍";
    case "friend": return "🤝";
    case "favorite": return "⭐";
    case "mention": return "@";
    case "tag": return "🏷️";
    case "follow": return "➕";
    case "unfollow": return "➖";
    case "new_member": return "👋";
    case "new_content": return "🛒";
    case "new_post": return "📝";
    case "team": return "🪙";
    default: return "🔔";
  }
}
function notifTime(ms) {
  if (!ms) return "";
  var diff = Date.now() - Number(ms);
  if (diff < 60000) return "just now";
  if (diff < 3600000) return Math.floor(diff / 60000) + "m ago";
  if (diff < 86400000) return Math.floor(diff / 3600000) + "h ago";
  return new Date(ms).toLocaleDateString();
}
function notifLinkHref(link) {
  if (!link) return "community.html";
  if (location.pathname.indexOf("community.html") !== -1) return link;
  return "community.html" + link;
}
function renderNotifPanel(list) {
  var panel = document.getElementById("notifPanel");
  if (!panel) return;
  var body = panel.querySelector(".notif-list");
  if (!body) return;
  if (!list || !list.length) {
    body.innerHTML = '<p class="notif-empty">No notifications yet.</p>';
    return;
  }
  // Team pings first (the server already sorts them first — this keeps
  // the panel right even if a list arrives from an older fetch).
  var sorted = list.slice().sort(function (a, b) {
    var ta = a.kind === "team" ? 0 : 1, tb = b.kind === "team" ? 0 : 1;
    if (ta !== tb) return ta - tb;
    return (b.created_at || 0) - (a.created_at || 0);
  });
  body.innerHTML = sorted.map(function (n) {
    var isTeam = n.kind === "team";
    return '<a class="notif-item' + (n.read ? "" : " unread") + (isTeam ? " team" : "") + '" href="' + notifEsc(notifLinkHref(n.link)) + '" data-notif-id="' + n.id + '">' +
      '<span class="notif-ic">' + notifKindIcon(n.kind) + '</span>' +
      '<span class="notif-tx">' + (isTeam ? '<span class="notif-team-tag">Team</span> ' : "") + notifEsc(n.text || "") + '<em>' + notifTime(n.created_at) + '</em></span>' +
      '</a>';
  }).join("");
}
/* ---------- notification sound (v3.17) — arcade coin ding ----------
   Two-tone coin, synthesized with the Web Audio API (no audio files):
   B5 then E6, short and bright. Plays only when a NEW team/priority
   notification arrives while the page is open — never for old ones on
   page load, never for non-team notifications. Toggle persists in
   localStorage ("dwc-notif-sound" = "off" disables it), default ON.
   The bell poll (60s) owns the sound; the Alerts app shares the same
   toggle key so one switch controls both. */
var notifSeenIds = null; // null until the first fetch seeds it (no sound on load)
var notifAudioCtx = null;
function notifSoundOn() {
  try { return localStorage.getItem("dwc-notif-sound") !== "off"; } catch (e) { return true; }
}
function notifSoundSet(on) {
  try { localStorage.setItem("dwc-notif-sound", on ? "on" : "off"); } catch (e) {}
  updateNotifSoundBtn();
}
function updateNotifSoundBtn() {
  var b = document.getElementById("notifSoundToggle");
  if (b) b.textContent = notifSoundOn() ? "🔊 Sound on" : "🔇 Sound off";
}
function playCoinSound() {
  if (!notifSoundOn()) return;
  try {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!notifAudioCtx) notifAudioCtx = new AC();
    var ctx = notifAudioCtx;
    if (ctx.state === "suspended") { ctx.resume().catch(function () {}); }
    if (ctx.state !== "running") return; // no user gesture yet — browsers keep it suspended; skip quietly
    var t = ctx.currentTime;
    // B5 (987.77 Hz) short, then E6 (1318.51 Hz) longer — classic coin.
    [[987.77, 0, 0.09], [1318.51, 0.09, 0.4]].forEach(function (note) {
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.value = note[0];
      gain.gain.setValueAtTime(0.0001, t + note[1]);
      gain.gain.exponentialRampToValueAtTime(0.12, t + note[1] + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + note[1] + note[2]);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + note[1]);
      osc.stop(t + note[1] + note[2] + 0.05);
    });
  } catch (e) { /* audio unavailable — never break the bell */ }
}
function fetchNotifs() {
  if (!notifDeviceId) return Promise.resolve(null);
  return fetch("/api/notifications?device_id=" + encodeURIComponent(notifDeviceId))
    .then(function (r) { return r.json(); })
    .then(function (data) {
      var list = (data && data.notifications) || [];
      var unread = (data && typeof data.unread === "number")
        ? data.unread
        : list.filter(function (n) { return !n.read; }).length;
      var badge = document.getElementById("notifBadge");
      if (badge) {
        badge.textContent = unread > 99 ? "99+" : String(unread);
        badge.hidden = unread <= 0;
      }
      // Coin ding: only for team pings that arrived AFTER this page
      // loaded. The first fetch just seeds the seen set (no sound).
      var freshTeam = false;
      if (notifSeenIds === null) {
        notifSeenIds = {};
        list.forEach(function (n) { notifSeenIds[n.id] = true; });
      } else {
        list.forEach(function (n) {
          if (n.kind === "team" && !n.read && !notifSeenIds[n.id]) freshTeam = true;
          notifSeenIds[n.id] = true;
        });
        if (freshTeam) playCoinSound();
      }
      if (notifOpen) renderNotifPanel(list);
      return data;
    })
    .catch(function () { return null; });
}
function markAllNotifRead() {
  if (!notifDeviceId) return;
  fetch("/api/notifications", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ device_id: notifDeviceId, action: "read_all" }),
  }).then(function () { fetchNotifs(); }).catch(function () {});
}
function toggleNotifPanel() {
  var panel = document.getElementById("notifPanel");
  if (!panel) return;
  notifOpen = !notifOpen;
  panel.hidden = !notifOpen;
  if (notifOpen) fetchNotifs();
}
function initNotifBell() {
  if (document.getElementById("notifBell")) return;
  var cartBtn = document.querySelector(".head-actions .cart-btn");
  if (!cartBtn) return;
  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "notif-bell";
  btn.id = "notifBell";
  btn.setAttribute("aria-label", "Notifications");
  btn.innerHTML = '🔔<span class="notif-badge" id="notifBadge" hidden>0</span>';
  btn.addEventListener("click", function (ev) {
    ev.stopPropagation();
    toggleNotifPanel();
  });
  cartBtn.parentNode.insertBefore(btn, cartBtn);
  var panel = document.createElement("div");
  panel.className = "notif-panel";
  panel.id = "notifPanel";
  panel.hidden = true;
  panel.innerHTML =
    '<div class="notif-head"><b>🔔 Notifications</b><span><button type="button" class="btn ghost small" id="notifSoundToggle">🔊 Sound on</button> <button type="button" class="btn ghost small" id="notifMarkAll">Mark all read</button></span></div>' +
    '<div class="notif-list"><p class="notif-empty">No notifications yet.</p></div>';
  document.body.appendChild(panel);
  updateNotifSoundBtn();
  panel.querySelector("#notifSoundToggle").addEventListener("click", function () { notifSoundSet(!notifSoundOn()); });
  panel.querySelector("#notifMarkAll").addEventListener("click", function () { markAllNotifRead(); });
  // Tapping a notification marks it read (fire-and-forget) then follows the link.
  panel.addEventListener("click", function (ev) {
    var item = ev.target.closest ? ev.target.closest("[data-notif-id]") : null;
    if (!item || !notifDeviceId) return;
    fetch("/api/notifications", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ device_id: notifDeviceId, action: "read", id: Number(item.getAttribute("data-notif-id")) }),
    }).catch(function () {});
  });
  // Clicking anywhere else closes the panel.
  document.addEventListener("click", function (ev) {
    var p = document.getElementById("notifPanel");
    if (!p || p.hidden) return;
    if (ev.target.closest && (ev.target.closest("#notifPanel") || ev.target.closest("#notifBell"))) return;
    p.hidden = true;
    notifOpen = false;
  });
  fetchNotifs();
  if (!notifTimer) notifTimer = setInterval(fetchNotifs, 60000);
}

/* ============================================================
   Rare Candy loading bar (2026-11-21)
   Shared component — any loading flow can show it. A small, short
   bar: a piece of rare candy (🍬) beside a slim track that fills
   with color, with the percentage at the right.
   - RCRloader.show() — indeterminate fill (slides; no fake %).
     Use when the flow has no progress events (every fetch-based
     flow: saves, uploads, page loads). Delayed 200ms so fast
     loads never flash the bar. Safe to call repeatedly; hide()
     only clears it once every show() has been matched.
   - RCRloader.set(pct) — real percentage (0-100) for flows that
     DO have progress events. Call show({percent: n}) first, or
     set() shows the bar immediately at that %.
   - RCRloader.hide() — done.
   ============================================================ */
window.RCRloader = (function () {
  var el = null, fillEl = null, pctEl = null, timer = null, count = 0;
  function ensure() {
    if (el) return;
    el = document.createElement("div");
    el.className = "rcr-loader";
    el.id = "rcr-loader";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = '<span class="rcr-loader-candy">🍬</span><div class="rcr-loader-track"><div class="rcr-loader-fill"></div></div><span class="rcr-loader-pct"></span>';
    document.body.appendChild(el);
    fillEl = el.querySelector(".rcr-loader-fill");
    pctEl = el.querySelector(".rcr-loader-pct");
  }
  function show(opts) {
    opts = opts || {};
    ensure();
    count++;
    if (typeof opts.percent === "number") { set(opts.percent); return; }
    el.classList.add("indet");
    pctEl.textContent = "Loading…";
    clearTimeout(timer);
    timer = setTimeout(function () { el.classList.add("on"); }, 200);
  }
  function set(p) {
    ensure();
    p = Math.max(0, Math.min(100, Math.round(p)));
    el.classList.remove("indet");
    fillEl.style.width = p + "%";
    pctEl.textContent = p + "%";
    el.classList.add("on");
  }
  function hide() {
    count = Math.max(0, count - 1);
    if (count > 0) return;
    clearTimeout(timer);
    if (el) el.classList.remove("on");
  }
  return { show: show, set: set, hide: hide };
})();

/* ---------- Radio live / off-air mode (2026-11-30) ----------
   The admin flips the station LIVE or OFF AIR from the admin panel
   (#/admin → "Radio live status & player text"), stored as live_mode
   in /api/radio-settings (D1). When offline, anything marked
   data-radio-live-only is hidden site-wide — the ad booking, tune-in
   links, live players. The sample player and the off-air wording are
   NOT marked, so they stay visible. (2026-12-21, site sweep P1-6) A
   missing live_mode key now means OFF AIR — it used to default to
   "live", which announced a station that was on a break as live.
   Only an explicit live_mode:"live" from the owner-gated radio
   settings counts as live. radio.html calls applyRadioLiveMode()
   from its own 30-second settings poll too, so the radio page updates
   without a reload when the toggle flips.
   (2026-11-30, QA #14) the last-known mode is cached in localStorage
   ("dwc-radio-mode") and applied synchronously at boot, so a page
   that was off air last visit doesn't flash the live links first;
   index.html and nerd.html also apply the cached mode pre-paint from
   a tiny inline script in <head>. The old Nerd Hub stream-URL probe
   is gone — a hanging connection used to read as "live", which was
   backwards; the badge now follows live_mode. */
window.applyRadioLiveMode = function (mode) {
  /* Only an explicit "live" is live; missing/unknown = off air. */
  var off = String(mode || "").toLowerCase() !== "live";
  var root = document.documentElement;
  if (root) {
    root.classList.toggle("radio-offline", off);
    root.classList.toggle("radio-live", !off);
  }
  try { localStorage.setItem("dwc-radio-mode", off ? "offline" : "live"); } catch (e) {}
  __swAdminOff = off;
  if (typeof renderSwStatus === "function") renderSwStatus();
  return off;
};

/* ---------- Steady Wave homepage status: ONE state, probe-driven ----------
   (2026-12-19) The homepage tune-in line (#swStatusLive / #swStatusOff in
   index.html) shows exactly ONE state at a time, switched with the
   `hidden` property + aria-hidden — never both rendered side by side.
   "Live now" shows only when BOTH hold: the admin live_mode is
   explicitly "live", AND the stream itself is genuinely playable.
   (2026-12-21, site sweep P1-6) The old probe fetched the Icecast URL
   with no-cors and counted ANY response headers as live — including
   an HTTP 502 from the down stream endpoint, which is exactly what
   the endpoint returns today. The probe is now a hidden audio
   element (the same method radio.html's badge already uses): only a
   stream the browser can actually play (canplay / data arriving)
   counts as live; an error, a 502, a hang, or a timeout all read as
   OFF AIR. Off air, unreachable, or timed out -> "Currently off air",
   and the persistent player stays in playlist mode. */
var SW_STREAM_URL = "https://radio.rarecandyreserve.org/vitanova";
var __swAdminOff = false;   // from /api/radio-settings live_mode
var __swProbeLive = false;  // nothing counts as live until the stream answers
function renderSwStatus() {
  var live = !__swAdminOff && __swProbeLive;
  /* (2026-12-21, Chris) Automatic ON/OFF AIR indicator — replaces the
     static "ON AIR..." band that was baked into the old
     steady-wave-banner-bottom.jpg image. Any [data-sw-air] badge is a
     DISPLAY ONLY: it flips on its own when the stream state flips
     (admin live_mode + the stream probe above, re-checked every 60s
     by fetchRadioLiveMode), and a visitor clicking it changes nothing
     — it is a <span>, not a button. Manual override lives only in the
     owner-gated radio settings (live_mode), never on the public bar. */
  document.querySelectorAll("[data-sw-air]").forEach(function (el) {
    el.textContent = live ? "ON AIR" : "OFF AIR";
    el.classList.toggle("on", live);
    el.setAttribute("aria-label", live ? "Steady Wave is on air" : "Steady Wave is off air");
  });
  var liveEl = document.getElementById("swStatusLive");
  var offEl = document.getElementById("swStatusOff");
  if (!liveEl || !offEl) return;
  liveEl.hidden = !live;
  liveEl.setAttribute("aria-hidden", live ? "false" : "true");
  offEl.hidden = live;
  offEl.setAttribute("aria-hidden", live ? "true" : "false");
}
window.renderSwStatus = renderSwStatus;
var __swProbeAudio = null;
function probeSwStream() {
  /* Hidden audio-element probe: a 502 / error / hang can never fire
     canplay, so only a genuinely playable stream counts as live. */
  if (__swProbeAudio) {
    try { __swProbeAudio.pause(); __swProbeAudio.removeAttribute("src"); __swProbeAudio.load(); } catch (e) {}
    __swProbeAudio = null;
  }
  var settled = false;
  var a = null;
  function cleanup() {
    if (a) { try { a.pause(); a.removeAttribute("src"); a.load(); } catch (e) {} }
    if (__swProbeAudio === a) __swProbeAudio = null;
  }
  function done(live) {
    if (settled) return; settled = true;
    __swProbeLive = !!live;
    renderSwStatus();
    cleanup();
  }
  try { a = new Audio(); } catch (e) { __swProbeLive = false; renderSwStatus(); return; }
  __swProbeAudio = a;
  a.preload = "auto";
  a.addEventListener("canplay", function () { done(true); });
  a.addEventListener("progress", function () { if (a.readyState > 1) done(true); });
  a.addEventListener("error", function () { done(false); });
  a.src = SW_STREAM_URL;
  try { a.load(); } catch (e) { done(false); }
  /* If nothing settles in 8s, only data actually arriving counts. */
  setTimeout(function () { if (!settled) done(a.readyState > 0); }, 8000);
}
window.probeSwStream = probeSwStream;
renderSwStatus();
(function fetchRadioLiveMode() {
  // Cached mode first (no flash), then the live value every 60s.
  try {
    var cached = localStorage.getItem("dwc-radio-mode");
    if (cached) window.applyRadioLiveMode(cached);
  } catch (e) {}
  function poll() {
    try {
      fetch("/api/radio-settings")
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          if (d && d.settings) window.applyRadioLiveMode(d.settings.live_mode);
        })
        .catch(function () { /* keep the current mode */ });
    } catch (e) { /* fetch unavailable — keep the current mode */ }
    probeSwStream();
  }
  poll();
  setInterval(poll, 60000);
})();

/* ---------- Square card checkout (Square only) ----------
   Cleaner checkout window: server quote first (subtotal / coupon /
   shipping / tax / total — the server recomputes from the catalogue,
   the browser total is never trusted), buyer + shipping fields, then
   the Square card element. Card data goes straight to Square; only a
   token reaches /api/square-pay. If Square keys aren't set yet, the
   box says so plainly and PayPal / Cash App below still work. */
let __sqCard=null, __sqQuote=null;
function sqBuyer(){
  const g=(id)=>{ const el=document.getElementById(id); return el?el.value.trim():""; };
  return { name:g("sqName"), email:g("sqEmail"), address1:g("sqAddr1"), address2:g("sqAddr2"),
           city:g("sqCity"), state:g("sqState"), postal:g("sqPostal"), country:"US" };
}
function sqSaveBuyer(){ try{ window.__rcrBuyer=sqBuyer(); }catch(e){} }
async function initSquareCheckout(){
  const box=document.getElementById("squareCartBox");
  // SQUARE_CARD_HIDDEN gate (Chris, 2026-12-21): while Square's account
  // review is open, the card box renders nothing and takes no space —
  // PayPal is the checkout, Cash App QR is the backup. The full Square
  // checkout below is kept intact (hide-not-delete); it runs again the
  // moment SQUARE_CARD_HIDDEN is set to false at the top of this file.
  if(SQUARE_CARD_HIDDEN){ if(box){ box.innerHTML=""; box.style.display="none"; } return; }
  if(!box || !cart.length) return;
  const prev=window.__rcrBuyer||{};
  const esc=(v)=>String(v||"").replace(/"/g,"&quot;").replace(/</g,"&lt;");
  box.innerHTML=`<div style="border:1px solid var(--line);border-radius:14px;padding:16px;margin:14px 0">
    <p style="margin:0 0 4px"><b>💳 Pay by card — secure Square checkout</b></p>
    <p style="color:var(--muted);font-size:13px;margin:0 0 12px">Totals are confirmed by the shop server before you pay. PayPal and Cash App are below if you prefer them.</p>
    <div id="sqQuote" style="font-size:14px;margin-bottom:12px">Confirming your total…</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
      <label style="grid-column:1/-1">Name<input id="sqName" autocomplete="name" value="${esc(prev.name)}" style="width:100%;padding:10px;border-radius:10px;margin-top:4px"></label>
      <label style="grid-column:1/-1">Email (for your receipt / downloads)<input id="sqEmail" type="email" autocomplete="email" value="${esc(prev.email)}" style="width:100%;padding:10px;border-radius:10px;margin-top:4px"></label>
      <label style="grid-column:1/-1">Shipping address<input id="sqAddr1" autocomplete="address-line1" value="${esc(prev.address1)}" style="width:100%;padding:10px;border-radius:10px;margin-top:4px"></label>
      <label style="grid-column:1/-1">Apt / suite (optional)<input id="sqAddr2" autocomplete="address-line2" value="${esc(prev.address2)}" style="width:100%;padding:10px;border-radius:10px;margin-top:4px"></label>
      <label>City<input id="sqCity" autocomplete="address-level2" value="${esc(prev.city)}" style="width:100%;padding:10px;border-radius:10px;margin-top:4px"></label>
      <label>State<input id="sqState" autocomplete="address-level1" value="${esc(prev.state)}" style="width:100%;padding:10px;border-radius:10px;margin-top:4px"></label>
      <label>ZIP<input id="sqPostal" autocomplete="postal-code" value="${esc(prev.postal)}" style="width:100%;padding:10px;border-radius:10px;margin-top:4px"></label>
    </div>
    <div id="square-card" style="margin:14px 0"></div>
    <button class="btn" id="squarePayBtn" type="button" disabled>Pay by card →</button>
    <p id="squareMsg" style="font-size:13px;color:var(--muted)"></p></div>`;
  box.querySelectorAll("input").forEach(el=>el.addEventListener("input",sqSaveBuyer));
  const msg=document.getElementById("squareMsg");
  const items=cart.map(i=>({id:i.id,qty:i.qty,varLabel:i.varLabel||null}));
  const coupon=couponDiscount()?COUPON.code:null;
  let cfg=null, quote=null;
  try{ cfg=await (await fetch("/api/config")).json(); }catch(e){}
  try{
    const qr=await fetch("/api/square-pay",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({action:"quote",items:items,coupon:coupon,device_id:localStorage.getItem("dwc-device-id")||""})});
    const qj=await qr.json().catch(()=>({}));
    if(qj.ok) quote=qj.quote; else msg.textContent=qj.error||"";
  }catch(e){}
  __sqQuote=quote;
  const qbox=document.getElementById("sqQuote");
  if(quote){
    const row=(l,v,bold)=>`<div style="display:flex;justify-content:space-between;padding:3px 0${bold?";font-weight:800;border-top:1px solid var(--line);margin-top:6px;padding-top:8px":""}"><span>${l}</span><span>${v}</span></div>`;
    qbox.innerHTML=
      row("Subtotal",money(quote.subtotal_cents/100))+
      (quote.discount_cents?row("🎄 "+quote.coupon+" (−8%)","−"+money(quote.discount_cents/100)):"")+
      row("Shipping",quote.shipping_cents?money(quote.shipping_cents/100):(quote.shipping_tbd?"by location — Chris confirms":"Free"))+
      (quote.shipping_tbd&&quote.shipping_cents?`<div style="color:var(--muted);font-size:12px">Plus shipping by location on part of this order — Chris confirms it with you before it ships.</div>`:"")+
      (quote.tax_cents?row("Tax",money(quote.tax_cents/100)):"")+
      row("Total due today",money(quote.total_cents/100),true);
  } else if(qbox){ qbox.textContent=""; }
  if(!cfg || !cfg.square_enabled){
    msg.textContent="Card checkout (Square) isn't switched on yet — nothing will be charged here. PayPal and Cash App below work now.";
    return;
  }
  if(!quote) return;
  const sandbox=cfg.square_env!=="production";
  if(sandbox) msg.textContent="🧪 Square sandbox (test mode) — no real money moves, nothing ships, and no download is sent. Use a Square test card only; do not enter a real card.";
  const btn=document.getElementById("squarePayBtn");
  btn.textContent=sandbox?("Test-pay "+money(quote.total_cents/100)+" (sandbox, no real charge) →"):("Pay "+money(quote.total_cents/100)+" by card →");
  const sdkSrc=cfg.square_env==="production"
    ? "https://web.squarecdn.com/v1/square.js"
    : "https://sandbox.web.squarecdn.com/v1/square.js";
  try{
    if(!window.Square){
      await new Promise((res,rej)=>{ const sc=document.createElement("script"); sc.src=sdkSrc; sc.onload=res; sc.onerror=rej; document.head.appendChild(sc); });
    }
    const payments=window.Square.payments(cfg.square_application_id,cfg.square_location_id);
    __sqCard=await payments.card(); await __sqCard.attach("#square-card");
  }catch(e){ msg.textContent="The card form couldn't load — PayPal and Cash App below still work."; return; }
  btn.disabled=false;
  btn.onclick=async()=>{
    sqSaveBuyer();
    const buyer=sqBuyer();
    if(buyer.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(buyer.email)){ msg.textContent="That email doesn't look right — fix it and try again."; return; }
    btn.disabled=true; msg.textContent="Processing…";
    let tok;
    try{ tok=await __sqCard.tokenize(); }catch(e){ tok={status:"ERR"}; }
    if(tok.status!=="OK"){ msg.textContent="Card error — check the card and try again. Nothing was charged."; btn.disabled=false; return; }
    const r=await fetch("/api/square-pay",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({sourceId:tok.token,purpose:"catalogue",items:items,coupon:coupon,
        buyer:buyer,note:customerNote(),device_id:localStorage.getItem("dwc-device-id")||"",
        idempotencyKey:(crypto.randomUUID?crypto.randomUUID():String(Date.now()))})});
    const j=await r.json().catch(()=>({}));
    if(j.ok && j.sandbox){
      msg.textContent="🧪 "+(j.message||"Sandbox test payment — no real money moved and nothing will ship.");
      btn.disabled=false;
    } else if(j.ok){
      redeemCoupon();
      msg.innerHTML="✅ "+(j.message||"Paid! Thank you — Chris will ship your order.")+(j.receipt_url?` <a href="${j.receipt_url}" target="_blank" rel="noopener">Receipt</a>`:"");
      cart=[]; saveCart();
    } else { msg.textContent=j.error||"Payment failed — nothing was charged."; btn.disabled=false; }
  };
}

/* ---------- Data Collection & Checkout Privacy Notice (Chris, 2026-12-13) ----------
   Square-only checkout. Charity promise copy (0.5% of yearly profits from
   Jan 1, 2027, charity chosen by public user vote) lives in index/shop. */
(function(){
  var NOTICE =
    '<h2 id="privacyNoticeTitle">Data Collection &amp; Checkout Privacy Notice</h2>' +
    '<p><i>Effective December 13, 2026 &middot; Rare Candy Reserve &middot; rarecandyreserve.org</i></p>' +
    '<p><b>Card payments are processed by Square (Block, Inc.).</b> When you pay by card, your card number is entered into Square&rsquo;s secure payment form and sent directly to Square. <b>Your card number never touches, and is never stored on, rarecandyreserve.org or its servers.</b> Rare Candy Reserve cannot see, store, share, sell, or use your card number or payment credentials.</p>' +
    '<p><b>What we do receive:</b> only the order details needed to fulfill your purchase &mdash; your name, shipping address, email address, the items ordered, and the order total and payment status, as provided through checkout/Square.</p>' +
    '<p><b>How that information is used:</b> solely to fulfill and ship your order, provide customer support, and keep records required for legal and tax purposes. <b>We never sell your information. We never share it for advertising or marketing. We never use it for any purpose beyond fulfilling your order, support, and legal/tax records.</b></p>' +
    '<p><b>No ads, no Google checkout, no ad trackers at checkout.</b> We don&rsquo;t allow ads for a reason, and we don&rsquo;t allow Google checkout for a reason. We take measures to ensure the privacy of your data and content to the maximum extent possible.</p>' +
    '<p><b>What you post is yours.</b> Content you post on Vicinova belongs to you. As disclosed at signup in our <a href="tos.html">Terms of Service</a>, site administrators can view content and account information as described there for safety, moderation, and operation of the site.</p>' +
    '<p><b>Square&rsquo;s role:</b> information Square collects to process your payment is governed by Square&rsquo;s own privacy policy: <a href="https://squareup.com/us/en/legal/general/privacy" target="_blank" rel="noopener">squareup.com/us/en/legal/general/privacy</a>. The same applies to PayPal or Cash App if you choose those methods, under their respective privacy policies.</p>' +
    '<p><b>Questions?</b> Reach out through our <a href="contact.html">Contact Us</a> page. Thank you for shopping at Rare Candy Reserve.</p>';
  var lastFocus=null;
  function ensure(){
    if(document.getElementById("privacyNotice")) return;
    var d=document.createElement("div");
    d.innerHTML='<div class="privacy-scrim" id="privacyNotice" hidden>' +
      '<div class="privacy-box" role="dialog" aria-modal="true" aria-labelledby="privacyNoticeTitle">' +
      '<button type="button" class="btn ghost small privacy-close" data-privacy-close aria-label="Close privacy notice">Close ✕</button>' +
      NOTICE + '</div></div>';
    document.body.appendChild(d);
    d.querySelector("[data-privacy-close]").addEventListener("click",close);
    d.firstChild.addEventListener("click",function(e){ if(e.target===e.currentTarget) close(); });
  }
  function open(){ ensure(); lastFocus=document.activeElement;
    var m=document.getElementById("privacyNotice"); m.hidden=false;
    document.body.style.overflow="hidden";
    var c=m.querySelector("[data-privacy-close]"); if(c) c.focus(); }
  function close(){ var m=document.getElementById("privacyNotice"); if(!m) return;
    m.hidden=true; document.body.style.overflow="";
    if(lastFocus && lastFocus.focus) lastFocus.focus(); }
  document.addEventListener("click",function(e){
    if(e.target.closest && e.target.closest("[data-privacy-open]")){ e.preventDefault(); open(); }});
  document.addEventListener("keydown",function(e){
    var m=document.getElementById("privacyNotice");
    if(e.key==="Escape" && m && !m.hidden) close(); });
  window.openPrivacyNotice=open; window.closePrivacyNotice=close;
})();
