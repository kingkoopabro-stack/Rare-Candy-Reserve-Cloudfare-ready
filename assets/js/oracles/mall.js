// Oracles — Cosmetics Mall logic (pure, no DOM).
// Source: oracles-battle-system-design.md v8 §12.
// Cosmetics only, visual only, NEVER a stat/move/battle effect.
// Bought with Lucre (client-side deduction; the best-effort state sync on
// the existing Phase 2 path carries it — server-authoritative purchase is a
// later hardening item, logged in the build log). Equipped for free, swapped
// any time. Wearables equipped per Oracle (one outfit / accessory / treat at
// a time); frames and backgrounds account-wide. Bought items stay yours —
// they can be unequipped but NEVER resold for Lucre (no Lucre farming loop).
// Locked shops have no stock rows (see data/mall.js), so nothing from them
// can be bought, equipped, or previewed.
// Mall state shape: { owned: [itemId], equipped: { [oracleId]: { outfit, accessory, treat } }, frame: itemId|null, background: itemId|null }.
// The first-visit walk-in animation is Phase 4 (Hawkins). This module does
// not build it; state.js carries a `mallFirstVisitSeen` flag as the clean
// hook for it, and the "Replay the walk-in" button arrives with the animation.

import { getShop, getMallItem, ACCOUNT_SLOTS, PER_ORACLE_SLOTS } from './data/mall.js';

export function createMallState() {
  return { owned: [], equipped: {}, frame: null, background: null };
}

export function ownsItem(mall, itemId) {
  return (mall?.owned || []).includes(itemId);
}

export function isShopLocked(shopId) {
  const shop = getShop(shopId);
  return !shop || shop.locked;
}

// Buy a cosmetic with Lucre. Returns { mall, lucre, ok, reason } — new mall
// state, input untouched. Reasons: 'unknown-item' | 'locked-shop' |
// 'already-owned' | 'not-enough-lucre'. A purchase never grants stats.
export function buyCosmetic(prevMall, lucre, itemId) {
  const mall = JSON.parse(JSON.stringify(prevMall || createMallState()));
  const item = getMallItem(itemId);
  if (!item) return { mall: prevMall, lucre, ok: false, reason: 'unknown-item' };
  if (isShopLocked(item.shopId)) return { mall: prevMall, lucre, ok: false, reason: 'locked-shop' };
  if (ownsItem(mall, itemId)) return { mall: prevMall, lucre, ok: false, reason: 'already-owned' };
  if (lucre < item.priceLucre) return { mall: prevMall, lucre, ok: false, reason: 'not-enough-lucre' };
  mall.owned.push(itemId);
  return { mall, lucre: lucre - item.priceLucre, ok: true, reason: null };
}

// Equip an owned cosmetic. Per-Oracle slots need an oracleId; account-wide
// slots (frame/background) ignore it. Equipping replaces whatever was in
// that slot (one outfit at a time, etc.). Equipping is free, any time.
// Returns { mall, ok, reason }. Reasons: 'unknown-item' | 'locked-shop' |
// 'not-owned' | 'needs-oracle' | 'bad-slot'.
export function equipCosmetic(prevMall, itemId, oracleId = null) {
  const mall = JSON.parse(JSON.stringify(prevMall || createMallState()));
  const item = getMallItem(itemId);
  if (!item) return { mall: prevMall, ok: false, reason: 'unknown-item' };
  if (isShopLocked(item.shopId)) return { mall: prevMall, ok: false, reason: 'locked-shop' };
  if (!ownsItem(mall, itemId)) return { mall: prevMall, ok: false, reason: 'not-owned' };
  if (ACCOUNT_SLOTS.includes(item.slot)) {
    mall[item.slot] = itemId;
    return { mall, ok: true, reason: null };
  }
  if (!PER_ORACLE_SLOTS.includes(item.slot)) return { mall: prevMall, ok: false, reason: 'bad-slot' };
  if (!oracleId) return { mall: prevMall, ok: false, reason: 'needs-oracle' };
  if (!mall.equipped[oracleId]) mall.equipped[oracleId] = {};
  mall.equipped[oracleId][item.slot] = itemId;
  return { mall, ok: true, reason: null };
}

// Unequip a slot. Per-Oracle slots need an oracleId; account-wide slots
// ignore it. Unequipping never refunds Lucre and never removes ownership.
// Returns { mall, ok }.
export function unequipCosmetic(prevMall, slot, oracleId = null) {
  const mall = JSON.parse(JSON.stringify(prevMall || createMallState()));
  if (ACCOUNT_SLOTS.includes(slot)) {
    mall[slot] = null;
    return { mall, ok: true };
  }
  if (!PER_ORACLE_SLOTS.includes(slot) || !oracleId) return { mall: prevMall, ok: false };
  if (mall.equipped[oracleId]) delete mall.equipped[oracleId][slot];
  return { mall, ok: true };
}

// Everything one Oracle is wearing, plus the account-wide frame/background.
// Returns { outfit, accessory, treat, frame, background } — item objects or null.
export function equippedFor(mall, oracleId) {
  const per = (mall?.equipped || {})[oracleId] || {};
  return {
    outfit: getMallItem(per.outfit) || null,
    accessory: getMallItem(per.accessory) || null,
    treat: getMallItem(per.treat) || null,
    frame: getMallItem(mall?.frame) || null,
    background: getMallItem(mall?.background) || null,
  };
}

// Is this item currently equipped anywhere (on the given Oracle, or
// account-wide for frames/backgrounds)?
export function isEquipped(mall, itemId, oracleId = null) {
  const item = getMallItem(itemId);
  if (!item) return false;
  if (ACCOUNT_SLOTS.includes(item.slot)) return mall?.[item.slot] === itemId;
  if (!oracleId) return false;
  return (mall?.equipped || {})[oracleId]?.[item.slot] === itemId;
}
