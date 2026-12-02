// GET /api/chart-prices?name=&number=&game=&set=&graded=&grade=&grader=
// — "Chart Prices": look up what a card is actually worth, raw or graded.
//
// Primary source: TCG Price Lookup (api.tcgpricelookup.com) — 8 games,
// one call returns TCGPlayer market + eBay sold averages + graded values
// (PSA/BGS/CGC, grades 1-10). Auth is the X-API-Key header, keyed from
// the Cloudflare secret TCG_PRICE_LOOKUP_API_KEY (set by Chris on his PC
// — never in code, never in chat). Free tier: 200 requests/day, raw
// TCGPlayer prices only. Graded values + eBay averages need the Trader
// plan ($14.99/mo) — same key, same endpoint.
// Fallback: TCGdex (free, no key, Pokemon only, raw prices only) — the
// same source price-suggest.js uses. Used when the key is absent, the
// quota is spent, or the lookup API is down.
//
// HONESTY RULES (hard, same as price-suggest.js): never present a raw
// price as a graded price; never invent a graded number. When a graded
// lookup returns no graded data — free tier, or no SGC data for that
// card — the response says so plainly and links the eBay sold search
// instead. Results are cached in D1 (chart_price_cache, 6h TTL) so
// repeat lookups for the same card do not burn the 200/day free quota.
// Do NOT build on PriceCharting (internal-use-only licence — its prices
// can't be displayed publicly), the TCGplayer API (closed to new
// developers), pokemontcg.io (deprecated, dies 2027-03-01), or eBay
// scraping (fragile).
import { json, getDb } from "./_lib.js";

const TPL = "https://api.tcgpricelookup.com/v1";
const TCGDEX = "https://api.tcgdex.net/v2/en";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours — TCGPlayer refreshes every few hours

export const CHART_GAMES = {
  pokemon: "Pokémon", "pokemon-jp": "Pokémon Japan", mtg: "Magic: The Gathering",
  yugioh: "Yu-Gi-Oh!", onepiece: "One Piece", lorcana: "Disney Lorcana",
  swu: "Star Wars: Unlimited", fab: "Flesh and Blood",
};
const GRADERS = ["psa", "cgc", "bgs", "sgc"];

async function fetchJson(url, headers) {
  let res;
  try {
    res = await fetch(url, { headers: headers || { "user-agent": "RareCandyReserve/1.0 (chart prices)" }, signal: AbortSignal.timeout(10000) });
  } catch { return { ok: false, status: 0, data: null }; }
  if (!res.ok) return { ok: false, status: res.status, data: null };
  try { return { ok: true, status: res.status, data: await res.json() }; } catch { return { ok: false, status: res.status, data: null }; }
}

function num(v) { return typeof v === "number" && isFinite(v) ? v : null; }

// TCG Price Lookup prices shape (per their docs): prices.raw.near_mint
// .tcgplayer.market, prices.graded.<grader>["<grade>"].ebay.avg_7d /
// avg_30d. Read defensively — a missing branch means "no data", never
// a reason to guess.
function readTplPrices(prices) {
  const out = { raw: null, graded: {} };
  if (!prices) return out;
  const raw = prices.raw || {};
  const nm = raw.near_mint || raw.nearMint || raw["Near Mint"] || {};
  const tp = nm.tcgplayer || nm.TCGplayer || {};
  const market = num(tp.market);
  if (market != null) {
    out.raw = {
      market_cents: Math.round(market * 100),
      low_cents: num(tp.low) != null ? Math.round(tp.low * 100) : null,
      mid_cents: num(tp.mid) != null ? Math.round(tp.mid * 100) : null,
      high_cents: num(tp.high) != null ? Math.round(tp.high * 100) : null,
    };
  }
  const g = prices.graded || {};
  for (const grader of GRADERS) {
    const slot = g[grader] || g[grader.toUpperCase()] || null;
    if (!slot) continue;
    for (const grade of Object.keys(slot)) {
      const v = slot[grade] || {};
      const ebay = v.ebay || v.eBay || {};
      const avg7 = num(ebay.avg_7d) ?? num(ebay.avg7d) ?? num(ebay.avg);
      const avg30 = num(ebay.avg_30d) ?? num(ebay.avg30d);
      const sales = num(ebay.sales);
      if (avg7 != null || avg30 != null) {
        out.graded[grader + ":" + grade] = {
          avg7d_cents: avg7 != null ? Math.round(avg7 * 100) : null,
          avg30d_cents: avg30 != null ? Math.round(avg30 * 100) : null,
          sales: sales,
        };
      }
    }
  }
  return out;
}

async function tplLookup(key, game, name, number, setName) {
  const headers = { "X-API-Key": key, "user-agent": "RareCandyReserve/1.0 (chart prices)" };
  const q = new URL(TPL + "/cards/search");
  q.searchParams.set("q", name);
  q.searchParams.set("game", game);
  q.searchParams.set("limit", "20");
  const search = await fetchJson(q.toString(), headers);
  if (!search.ok) return { ok: false, status: search.status, card: null };
  const list = (search.data && Array.isArray(search.data.data)) ? search.data.data : [];
  if (!list.length) return { ok: true, status: 200, card: null };
  // Prefer an exact number match, then a set match, else the first hit.
  const numOf = (c) => String((c && (c.number || c.localId)) || "").toLowerCase();
  const setOf = (c) => String((c && (c.set && (c.set.name || c.set))) || "").toLowerCase();
  let match = list[0];
  if (number) {
    const byNum = list.filter((c) => numOf(c) === String(number).toLowerCase());
    if (byNum.length) match = byNum[0];
  }
  if (setName && match) {
    const qn = setName.toLowerCase().replace(/[^a-z0-9]/g, "");
    const withSet = list.find((c) => setOf(c).replace(/[^a-z0-9]/g, "") === qn) ||
      list.find((c) => { const n = setOf(c).replace(/[^a-z0-9]/g, ""); return n && (n.includes(qn) || qn.includes(n)); });
    if (withSet && (!number || numOf(withSet) === numOf(match))) match = withSet;
  }
  // The search payload usually carries prices inline; if it doesn't,
  // fetch the full card detail (one extra call — cached afterwards).
  let detail = match;
  if ((!match.prices || (!match.prices.raw && !match.prices.graded)) && match.id) {
    const full = await fetchJson(TPL + "/cards/" + encodeURIComponent(match.id), headers);
    if (full.ok && full.data) detail = full.data.data || full.data;
  }
  const prices = readTplPrices(detail.prices);
  return {
    ok: true, status: 200,
    card: {
      card_name: detail.name || match.name || name,
      set_name: (detail.set && (detail.set.name || detail.set)) || (match.set && (match.set.name || match.set)) || "",
      number: detail.number || detail.localId || match.number || match.localId || number || "",
      game,
      image_url: (detail.images && (detail.images.small || detail.images.large)) || detail.image || null,
      raw: prices.raw,
      graded: prices.graded,
      graded_available: Object.keys(prices.graded).length > 0,
      source: "TCG Price Lookup",
    },
  };
}

// TCGdex fallback — Pokemon raw only. Same matching approach as
// price-suggest.js (localId carries the number in list results; set
// names need a detail fetch). Returns the same normalized card shape,
// graded always empty.
async function tcgdexFallback(name, number, setName) {
  const list = await (async () => {
    const r = await fetchJson(TCGDEX + "/cards?name=" + encodeURIComponent(name));
    return r.ok ? r.data : null;
  })();
  if (!list || !Array.isArray(list) || !list.length) return { ok: true, card: null };
  const cardNum = (c) => String((c && (c.number || c.localId)) || "");
  const setNorm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "").replace(/set$/, "");
  let match = list[0];
  let cands = list;
  if (number) {
    const byNum = list.filter((c) => cardNum(c).toLowerCase() === String(number).toLowerCase());
    if (byNum.length) { cands = byNum; match = byNum[0]; }
  }
  if (setName) {
    const q = setNorm(setName);
    const checked = [];
    // (2026-12-01) match the set among the NUMBER-filtered candidates —
    // the first 8 of the whole name list are the wrong prints (pl4-1,
    // 2024sv-1, ...), so checking them can never find "Base Set".
    for (const c of cands.slice(0, 8)) {
      const d = await fetchJson(TCGDEX + "/cards/" + encodeURIComponent(c.id));
      if (d.ok && d.data) checked.push(d.data);
    }
    const withSet = checked.find((d) => setNorm(d.set && d.set.name) === q) ||
      checked.find((d) => { const n = setNorm(d.set && d.set.name); return n && (n.includes(q) || q.includes(n)); });
    if (withSet) match = withSet;
    else if (checked.length) match = checked[0];
  }
  const detail = (match && match.pricing) ? match : (await fetchJson(TCGDEX + "/cards/" + encodeURIComponent(match.id))).data;
  const card = detail || match;
  const p = card && card.pricing;
  let raw = null;
  if (p) {
    const tp = p.tcgplayer || p.TCGplayer;
    if (tp) {
      for (const finish of ["holofoil", "normal", "reverseHolofoil", "1stEdition", "unlimited"]) {
        const f = tp[finish];
        const m = f && (typeof f.marketPrice === "number" ? f.marketPrice : f.market);
        if (f && typeof m === "number") { raw = { market_cents: Math.round(m * 100), low_cents: null, mid_cents: null, high_cents: null }; break; }
      }
    }
    if (!raw) {
      const cm = p.cardmarket || p.Cardmarket;
      const avg = cm && (typeof cm.averageSellPrice === "number" ? cm.averageSellPrice : cm.avg);
      if (cm && typeof avg === "number") raw = { market_cents: Math.round(avg * 100), low_cents: null, mid_cents: null, high_cents: null, currency: "EUR" };
    }
  }
  return {
    ok: true,
    card: {
      card_name: card.name || match.name || name,
      set_name: (card.set && card.set.name) || (match.set && match.set.name) || "",
      number: card.number || card.localId || match.number || match.localId || number || "",
      game: "pokemon",
      image_url: (card.images && (card.images.small || card.images.large)) || null,
      raw, graded: {}, graded_available: false,
      source: "TCGdex (free, no key)",
    },
  };
}

function cacheKey(game, name, number, setName) {
  return [game, name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(), String(number || "").toLowerCase(), String(setName || "").toLowerCase().replace(/[^a-z0-9]/g, "")].join("|");
}

async function cacheGet(db, key) {
  if (!db) return null;
  try {
    await db.prepare("CREATE TABLE IF NOT EXISTS chart_price_cache (cache_key TEXT PRIMARY KEY, payload_json TEXT NOT NULL, fetched_at INTEGER NOT NULL)").run();
    const row = await db.prepare("SELECT payload_json, fetched_at FROM chart_price_cache WHERE cache_key = ? LIMIT 1").bind(key).first();
    if (!row) return null;
    if (Date.now() - Number(row.fetched_at || 0) > CACHE_TTL_MS) return null;
    try { return JSON.parse(row.payload_json); } catch { return null; }
  } catch { return null; }
}

async function cachePut(db, key, payload) {
  if (!db) return;
  try {
    await db.prepare("INSERT OR REPLACE INTO chart_price_cache (cache_key, payload_json, fetched_at) VALUES (?, ?, ?)").bind(key, JSON.stringify(payload), Date.now()).run();
  } catch { /* cache is best-effort — a miss never breaks a lookup */ }
}

export async function onRequestGet({ env, request }) {
  const db = getDb(env);
  const q = new URL(request.url).searchParams;
  const name = (q.get("name") || "").trim();
  const number = (q.get("number") || "").trim().slice(0, 20);
  const game = (q.get("game") || "pokemon").trim().toLowerCase();
  const setName = (q.get("set") || "").trim();
  const graded = q.get("graded") === "1" || q.get("graded") === "true";
  const grade = (q.get("grade") || "").trim().slice(0, 6);
  const grader = (q.get("grader") || "").trim().toLowerCase().slice(0, 10);
  if (name.length < 2) return json({ ok: false, error: "Type at least 2 letters of the card name." });
  if (!CHART_GAMES[game]) return json({ ok: false, error: "Pick a game from the list — Pokémon, Magic, Yu-Gi-Oh!, and the rest." });
  if (graded && grader && !GRADERS.includes(grader)) return json({ ok: false, error: "Pick a grader from the list — PSA, CGC, BGS, or SGC." });

  const key = cacheKey(game, name, number, setName);
  const cached = await cacheGet(db, key);
  let card = cached;
  let fromCache = !!cached;
  let keyConnected = !!env.TCG_PRICE_LOOKUP_API_KEY;
  let keyProblem = null;
  let fellBack = false;

  if (!card) {
    if (keyConnected) {
      const res = await tplLookup(env.TCG_PRICE_LOOKUP_API_KEY, game, name, number, setName);
      if (res.ok && res.card) {
        card = res.card;
        await cachePut(db, key, card);
      } else if (res.status === 401 || res.status === 403) {
        keyProblem = "invalid_key";
        keyConnected = false; // treat a rejected key as absent — fall back honestly
      } else if (res.status === 429) {
        keyProblem = "quota";
      }
    }
    if (!card && game === "pokemon") {
      // Fallback: free TCGdex, raw only. Also the path when no key is
      // set yet — the lookup still works for Pokemon raw prices.
      const fb = await tcgdexFallback(name, number, setName);
      if (fb.ok && fb.card) {
        card = fb.card;
        fellBack = true;
        await cachePut(db, key, card);
      }
    }
    if (!card) {
      if (game !== "pokemon" && !keyConnected) {
        return json({ ok: false, error: "That game needs the price lookup key connected — right now only Pokémon raw prices work without it. (The key is already set on the live site; if you still see this, the key may need a re-deploy.)" });
      }
      if (keyProblem === "quota") {
        return json({ ok: false, error: "The free price lookup ran out of lookups for today (200/day) — try again tomorrow, or check the eBay sold listings below.", ebay_sold_url: ebayUrl(name, setName, number, graded, grade, grader) });
      }
      return json({ ok: false, error: "No card by that name in the price database — check the spelling, or try just the name without the number." });
    }
  }

  const ebay = ebayUrl(card.card_name, card.set_name || setName, card.number || number, graded, grade, grader);
  const out = {
    ok: true, found: true, cached: fromCache,
    card_name: card.card_name, set_name: card.set_name, number: card.number, game: card.game,
    image_url: card.image_url || null,
    raw: card.raw || null,
    raw_source: card.raw ? (card.raw.currency === "EUR"
      ? "Cardmarket average (EUR) via TCGdex — free, no key"
      : "TCGPlayer market price (near mint) via " + card.source) : null,
    graded: null, graded_available: !!card.graded_available,
    graded_note: null,
    key_connected: keyConnected,
    source: card.source,
    note: null,
    ebay_sold_url: ebay,
  };

  if (graded) {
    const want = grader && grade ? grader + ":" + grade : null;
    const hit = want && card.graded ? card.graded[want] : null;
    if (hit) {
      const cents = hit.avg7d_cents != null ? hit.avg7d_cents : hit.avg30d_cents;
      out.graded = {
        price_cents: cents, grader, grade,
        window: hit.avg7d_cents != null ? "7-day eBay sold average" : "30-day eBay sold average",
        sales: hit.sales ?? null,
        source: "eBay sold average via TCG Price Lookup",
      };
      out.note = "Graded slabs trade mostly on eBay — this is the average of real completed sales, not a listing price.";
    } else if (!card.graded_available) {
      // Free tier (raw only) or the fallback path: no graded data at all.
      out.graded_note = keyConnected
        ? "No graded prices came back for this card — graded values need the Trader plan ($14.99/mo). The raw price above is real; check the eBay sold listings for this exact grade before you price it."
        : "Graded prices need the price lookup key connected (it's already set on the live site). The raw price above is real; check the eBay sold listings for this exact grade before you price it.";
    } else {
      out.graded_note = "No sold " + (grader ? grader.toUpperCase() + " " : "") + (grade ? grade + " " : "") + "sales came back for this card — it may just not have sold in that grade recently. Check the eBay sold listings for it.";
    }
  }
  if (!card.raw) {
    out.note = "Found the card, but no market price came back for it — set your own, or check the eBay sold listings.";
  }
  // The lookup API failed but the free fallback saved the lookup — say
  // why, so a spent quota or a rejected key doesn't look like silence.
  if (fellBack && keyProblem === "quota") {
    out.note = "The TCG Price Lookup free quota ran out for today, so this is the free Pokémon market price instead — graded prices will be back tomorrow." + (out.note ? " " + out.note : "");
  } else if (fellBack && keyProblem === "invalid_key") {
    out.note = "The saved price lookup key was rejected, so this is the free Pokémon market price instead — the key may need to be re-saved in Cloudflare." + (out.note ? " " + out.note : "");
  }
  return json(out);
}

function ebayUrl(name, setName, number, graded, grade, grader) {
  const bits = [name, setName || "", number || "", (graded && grader && grade) ? (grader.toUpperCase() + " " + grade) : ""].filter(Boolean).join(" ");
  return "https://www.ebay.com/sch/i.html?_nkw=" + encodeURIComponent(bits) + "&LH_Sold=1&LH_Complete=1";
}
