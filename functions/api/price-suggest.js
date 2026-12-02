// GET /api/price-suggest?name=&set=&number=&graded=&grade= — suggest
// a listing price for a collectible, from a REAL free source.
// Source: TCGdex (tcgdex.dev) — free, no API key, keyless. The card
// response carries TCGplayer USD market prices (raw / near-mint) and
// Cardmarket EUR. What it does NOT give: graded prices (PSA/CGC) or
// per-condition prices — no free source does. For a graded card the
// endpoint returns the raw market price PLUS an honest note and a
// prefilled eBay sold-search link, and never presents a made-up
// graded number as a market price.
// Do NOT build on pokemontcg.io (deprecated, no new keys, dies
// 2027-03-01) or the TCGplayer API (closed to new developers).
import { json, noDb, getDb } from "./_lib.js";

const TCGDEX = "https://api.tcgdex.net/v2/en";

async function tcgdex(path) {
  let res;
  try {
    res = await fetch(TCGDEX + path, { headers: { "user-agent": "RareCandyReserve/1.0 (price suggest)" }, signal: AbortSignal.timeout(10000) });
  } catch { return null; }
  if (!res.ok) return null;
  try { return await res.json(); } catch { return null; }
}

function pickPrice(card) {
  // TCGdex card detail carries pricing in a few shapes; take the
  // TCGplayer USD market price for a normal/holofoil finish, whichever
  // is there. Returns { cents, finish, updatedAt } or null.
  const p = card && card.pricing;
  if (!p) return null;
  const tp = p.tcgplayer || p.TCGplayer;
  if (tp) {
    for (const finish of ["holofoil", "normal", "reverseHolofoil", "1stEdition", "unlimited"]) {
      const f = tp[finish];
      // (2026-12-01, opt) TCGdex v2 names the field `marketPrice`,
      // not `market` — the old read always missed, so every card
      // came back "no live price" even when TCGdex had one.
      const m = f && (typeof f.marketPrice === "number" ? f.marketPrice : f.market);
      if (f && typeof m === "number") {
        return { cents: Math.round(m * 100), finish, updatedAt: tp.updatedAt || f.updatedAt || null };
      }
    }
  }
  const cm = p.cardmarket || p.Cardmarket;
  // (2026-12-01, opt) same story: the field is `avg`, not
  // `averageSellPrice`.
  const cmAvg = cm && (typeof cm.averageSellPrice === "number" ? cm.averageSellPrice : cm.avg);
  if (cm && typeof cmAvg === "number") {
    return { cents: Math.round(cmAvg * 100), finish: "cardmarket-eur", updatedAt: cm.updatedAt || null, currency: "EUR" };
  }
  return null;
}

export async function onRequestGet({ env, request }) {
  const db = getDb(env);
  if (!db) return noDb();
  const q = new URL(request.url).searchParams;
  const name = (q.get("name") || "").trim();
  const setName = (q.get("set") || "").trim();
  const number = (q.get("number") || "").trim();
  const graded = q.get("graded") === "1" || q.get("graded") === "true";
  const grade = (q.get("grade") || "").trim().slice(0, 20);
  if (name.length < 2) return json({ ok: false, error: "Type at least 2 letters of the card name." });
  const list = await tcgdex("/cards?name=" + encodeURIComponent(name));
  if (!list || !Array.isArray(list) || !list.length) {
    return json({ ok: false, error: "No card by that name in the free price database — check the spelling, or set your own price." });
  }
  // Prefer an exact set + number match; otherwise the first name match.
  // (2026-12-01, opt) the /cards?name= list carries no set name and
  // no `number` — only `localId` — so the old set/number test could
  // never match: "Charizard / Base Set / #4" fell through to the
  // first Charizard in the list (an Arceus print with no price at
  // all). Match on localId first, then fetch the short-list's
  // details to compare real set names.
  const cardNum = (c) => String((c && (c.number || c.localId)) || "");
  const setNorm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "").replace(/set$/, "");
  let match = list[0];
  if (setName || number) {
    let cands = list;
    if (number) cands = list.filter((c) => cardNum(c).toLowerCase() === number.toLowerCase());
    if (cands.length) {
      if (setName) {
        const q = setNorm(setName);
        const checked = [];
        for (const c of cands.slice(0, 8)) {
          const d = await tcgdex("/cards/" + encodeURIComponent(c.id));
          if (d) checked.push(d);
        }
        const withSet = checked.find((d) => setNorm(d.set && d.set.name) === q) ||
          // (2026-12-01, opt) exact first: "Base Set" must beat
          // "Base Set 2" — a plain includes() let the #4 from Base
          // Set 2 win because "baseset2" contains "base".
          checked.find((d) => {
            const n = setNorm(d.set && d.set.name);
            return n && (n.includes(q) || q.includes(n));
          });
        if (withSet) match = withSet;
        else if (checked.length) match = checked[0];
        else match = cands[0];
      } else {
        match = cands[0];
      }
    }
  }
  const detail = (match && match.pricing) ? match : await tcgdex("/cards/" + encodeURIComponent(match.id));
  const card = detail || match;
  const price = pickPrice(card);
  const ebayUrl = "https://www.ebay.com/sch/i.html?_nkw=" + encodeURIComponent(name + (setName ? " " + setName : "") + (number ? " " + number : "") + (graded && grade ? " PSA " + grade : "")) + "&LH_Sold=1&LH_Complete=1";
  if (!price) {
    return json({
      ok: true, found: true, price_cents: null,
      card_name: card.name || match.name, set_name: (card.set && card.set.name) || (match.set && match.set.name) || "",
      number: card.number || card.localId || match.number || match.localId || "",
      source: "TCGdex (free, no key) — card found, but no market price in its response",
      note: "No live price for this one — set your own, or check real sold prices on eBay.",
      ebay_sold_url: ebayUrl,
    });
  }
  if (graded) {
    return json({
      ok: true, found: true, price_cents: price.cents,
      card_name: card.name || match.name, set_name: (card.set && card.set.name) || (match.set && match.set.name) || "",
      number: card.number || card.localId || match.number || match.localId || "", grade: grade || "graded",
      source: "TCGplayer market price (raw / near-mint) via TCGdex — free, no key. Updated " + (price.updatedAt ? new Date(price.updatedAt).toLocaleDateString() : "recently"),
      note: "That number is the RAW card's market price — no free source gives real graded (PSA/CGC) sold prices. A graded " + (grade || "") + " usually sells for more; check eBay sold listings for this exact grade before you price it, or list at the raw price and let offers come in.",
      graded_estimate: true,
      ebay_sold_url: ebayUrl,
    });
  }
  return json({
    ok: true, found: true, price_cents: price.cents,
    card_name: card.name || match.name, set_name: (card.set && card.set.name) || (match.set && match.set.name) || "",
    number: card.number || card.localId || match.number || match.localId || "",
    source: "TCGplayer market price (raw / near-mint" + (price.finish && price.finish !== "normal" ? ", " + price.finish : "") + ") via TCGdex — free, no key. Updated " + (price.updatedAt ? new Date(price.updatedAt).toLocaleDateString() : "recently"),
    note: "A guide, not a promise — check the card's condition against the price, and recent sold listings if it's an expensive one.",
    ebay_sold_url: ebayUrl,
  });
}
