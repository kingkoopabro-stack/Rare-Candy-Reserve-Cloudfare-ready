// Oracles — Trade & Sell basics (pure, no DOM).
// Source: oracles-battle-system-design.md v8 §12.
// Sale listings: list one of your Oracles for Lucre OR for real money
// (PayPal / Cash App — the working checkouts). No fee on a sale unless
// it costs real money (Chris, Dec 5): a Lucre sale takes ZERO fee —
// Lucre is site-only play currency, not real money — so the seller keeps
// the full Lucre price. A real-money sale takes the existing 6% platform
// fee, shown on the price. A "sold" path marks the listing sold and
// removes the Oracle from your collection (local stand-in — no real money
// moves locally). Direct swaps: offer one of your Oracles for a named
// counterparty Oracle; accept swaps ownership, no fee on swaps.
// No accounts exist yet locally, so counterparties are clearly-marked
// SAMPLE stand-ins (same pattern as the Ranch's sample residents — built
// from species data, labelled placeholder). Real-user matching/trading lands
// with accounts (logged in the build log).
// Guards (same spirit as the challenge flow): a swap refuses Oracles at the
// Ranch or in an active battle, and never lets one Oracle be on both sides
// of a swap.

export const PLATFORM_FEE_RATE = 0.06; // the existing 6% platform fee (doc §12) — real-money sales only
export const SALE_CURRENCIES = ['PayPal', 'Cash App', 'Lucre'];
export const LISTING_STATUSES = ['active', 'sold', 'cancelled'];
export const SWAP_STATUSES = ['pending', 'accepted', 'declined', 'cancelled'];

// The fee on a sale, by currency (doc §12, Chris's Dec 5 rule): Lucre
// sales take ZERO fee — Lucre is play currency, not real money. Real-money
// sales take 6% of the price, rounded to cents. Seller receives price - fee.
export function feeFor(price, currency = 'PayPal') {
  if (currency === 'Lucre') return 0;
  return Math.round(price * PLATFORM_FEE_RATE * 100) / 100;
}
export function sellerReceives(price, currency = 'PayPal') {
  if (currency === 'Lucre') return Math.trunc(price);
  return Math.round((price - feeFor(price, currency)) * 100) / 100;
}

// Sample counterparties — placeholder stand-ins for other users, built
// from species data. Their Oracles are samples; a real trader's Oracle
// arrives with accounts. The UI labels every one of these "sample".
export const SAMPLE_TRADERS = [
  { name: 'Pip', oracle: { speciesId: 'bloopfin', name: 'Bloopfin', attitude: 'Sweet', level: 4 } },
  { name: 'Marlowe', oracle: { speciesId: 'ironkit', name: 'Ironkit', attitude: 'Grumpy', level: 6 } },
  { name: 'Sable', oracle: { speciesId: 'murmlet', name: 'Murmlet', attitude: 'Shy', level: 5 } },
  { name: 'Juno', oracle: { speciesId: 'lumenpup', name: 'Lumenpup', attitude: 'Brave', level: 3 } },
];

// Stable sample-counterparty Oracle ids (never collide with owned ids —
// owned ids are species + random suffix, these are fixed 'sample-' ids).
export function sampleCounterpartyId(traderName) {
  return `sample-trader-${traderName.toLowerCase()}`;
}

export function createTradeState() {
  return { listings: [], swaps: [] };
}

function newId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
}

// --- Sale listings ---
// createListing(listings, { oracleId, price, currency, id? })
// price is dollars for PayPal/Cash App (cents allowed) or whole Lucre
// for a Lucre listing (Lucre is integer — 1 per check-in). currency is
// 'PayPal' | 'Cash App' | 'Lucre'. Lucre listings take zero fee and the
// seller receives the full price; real-money listings take the 6% fee.
// Returns { listings, listing, ok, reason }.
// Reasons: 'bad-price' | 'bad-currency'.
export function createListing(prevListings, { oracleId, price, currency, id }) {
  const listings = [...(prevListings || [])];
  const p = Number(price);
  if (!oracleId || !Number.isFinite(p) || p <= 0) return { listings: prevListings, listing: null, ok: false, reason: 'bad-price' };
  if (!SALE_CURRENCIES.includes(currency)) return { listings: prevListings, listing: null, ok: false, reason: 'bad-currency' };
  if (currency === 'Lucre' && !Number.isInteger(p)) return { listings: prevListings, listing: null, ok: false, reason: 'bad-price' };
  const roundedPrice = currency === 'Lucre' ? p : Math.round(p * 100) / 100;
  const listing = {
    id: id || newId('listing'),
    oracleId,
    price: roundedPrice,
    currency,
    fee: feeFor(roundedPrice, currency),
    sellerReceives: sellerReceives(roundedPrice, currency),
    status: 'active',
    createdAt: Date.now(),
  };
  listings.push(listing);
  return { listings, listing, ok: true, reason: null };
}

// Cancel (delist) a listing. The Oracle stays in your collection.
export function cancelListing(prevListings, listingId) {
  const listings = (prevListings || []).map((l) => (l.id === listingId && l.status === 'active' ? { ...l, status: 'cancelled' } : l));
  const changed = listings.some((l) => l.id === listingId && l.status === 'cancelled');
  return { listings, ok: changed };
}

// Mark a listing sold. The caller removes the Oracle from the collection
// (the UI does that with the returned listing's oracleId).
export function markListingSold(prevListings, listingId) {
  const listing = (prevListings || []).find((l) => l.id === listingId);
  if (!listing || listing.status !== 'active') return { listings: prevListings, listing: null, ok: false };
  const listings = prevListings.map((l) => (l.id === listingId ? { ...l, status: 'sold' } : l));
  return { listings, listing: { ...listing, status: 'sold' }, ok: true };
}

// --- Direct swaps ---
// validateSwap(myOracleId, counterpartyOracleId, { ranchOracleIds, battleOracleIds })
// Refuses: my Oracle at the Ranch, my Oracle in an active battle, and the
// same Oracle on both sides. Returns { ok, reason }.
export function validateSwap(myOracleId, counterpartyOracleId, { ranchOracleIds = [], battleOracleIds = [] } = {}) {
  if (!myOracleId || !counterpartyOracleId) return { ok: false, reason: 'missing-oracle' };
  if (myOracleId === counterpartyOracleId) return { ok: false, reason: 'same-oracle-both-sides' };
  if (ranchOracleIds.includes(myOracleId)) return { ok: false, reason: 'at-ranch' };
  if (battleOracleIds.includes(myOracleId)) return { ok: false, reason: 'in-battle' };
  return { ok: true, reason: null };
}

// Offer one of my Oracles for a named counterparty Oracle (a sample trader's
// Oracle locally). Returns { swaps, offer, ok, reason } — the guard reasons
// from validateSwap, plus 'unknown-counterparty'.
export function createSwapOffer(prevSwaps, { myOracleId, counterpartyName, counterpartyOracleId, counterpartySpeciesId, id }, guards = {}) {
  const swaps = [...(prevSwaps || [])];
  const valid = validateSwap(myOracleId, counterpartyOracleId, guards);
  if (!valid.ok) return { swaps: prevSwaps, offer: null, ok: false, reason: valid.reason };
  if (!counterpartyName || !counterpartySpeciesId) return { swaps: prevSwaps, offer: null, ok: false, reason: 'unknown-counterparty' };
  const offer = {
    id: id || newId('swap'),
    myOracleId,
    counterpartyName,
    counterpartyOracleId,
    counterpartySpeciesId,
    status: 'pending',
    createdAt: Date.now(),
  };
  swaps.push(offer);
  return { swaps, offer, ok: true, reason: null };
}

// Accept a pending swap: ownership swaps, no fee. The caller removes
// myOracleId from the collection and adds the counterparty Oracle (built
// from the offer's counterpartySpeciesId). Returns { swaps, offer, ok }.
export function acceptSwapOffer(prevSwaps, offerId) {
  const offer = (prevSwaps || []).find((s) => s.id === offerId);
  if (!offer || offer.status !== 'pending') return { swaps: prevSwaps, offer: null, ok: false };
  const swaps = prevSwaps.map((s) => (s.id === offerId ? { ...s, status: 'accepted' } : s));
  return { swaps, offer: { ...offer, status: 'accepted' }, ok: true };
}

// Decline a pending swap, or cancel one you offered. Either way the offer
// closes cleanly and both Oracles stay where they are.
export function declineSwapOffer(prevSwaps, offerId) {
  const offer = (prevSwaps || []).find((s) => s.id === offerId);
  if (!offer || offer.status !== 'pending') return { swaps: prevSwaps, ok: false };
  const swaps = prevSwaps.map((s) => (s.id === offerId ? { ...s, status: 'declined' } : s));
  return { swaps, ok: true };
}
export function cancelSwapOffer(prevSwaps, offerId) {
  const offer = (prevSwaps || []).find((s) => s.id === offerId);
  if (!offer || offer.status !== 'pending') return { swaps: prevSwaps, ok: false };
  const swaps = prevSwaps.map((s) => (s.id === offerId ? { ...s, status: 'cancelled' } : s));
  return { swaps, ok: true };
}
