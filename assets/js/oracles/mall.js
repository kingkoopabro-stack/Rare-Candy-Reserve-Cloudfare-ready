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
// The first-visit walk-in animation is built in ui.js (Dec 6, 2026 —
// native storyboard in the Mall overlay, not Hawkins's static mock);
// state.js carries a `mallFirstVisitSeen` flag as its hook, and the overlay
// has a "Replay the walk-in" button.

import { getShop, getMallItem, ACCOUNT_SLOTS, PER_ORACLE_SLOTS, TRAINER_SLOTS, DEFAULT_TRAINER_STYLES } from './data/mall.js';
import { addItem, removeItem } from './bag.js';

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

// --- The Alchemist + Trainer's Trunk: Bag items + trainer clothes ---
// Bag items (potions + held items) live in the Bag, never in
// state.mall.owned; trainer clothes live in the avatar state's `wardrobe`
// array. All are bought with Lucre and never grant stats on their own —
// a potion only restores HP/SP when used from the Bag, and a held item
// only does its thing while an Oracle holds it in battle.

// Buy one Bag item (consumable potion or held item) with Lucre. Adds 1 of
// the item to the Bag via bag.js addItem; does NOT touch state.mall.owned.
// Returns { bag, mall, lucre, ok, reason } — inputs untouched. Reasons:
// 'not-for-sale' | 'not-enough-lucre' | 'bag-full' (from addItem).
export function buyBagItem(prevBag, prevMall, lucre, itemId) {
  const item = getMallItem(itemId);
  if (!item || (item.slot !== 'consumable' && item.slot !== 'held') || isShopLocked(item.shopId)) {
    return { bag: prevBag, mall: prevMall, lucre, ok: false, reason: 'not-for-sale' };
  }
  if (lucre < item.priceLucre) {
    return { bag: prevBag, mall: prevMall, lucre, ok: false, reason: 'not-enough-lucre' };
  }
  const added = addItem(prevBag, itemId, 1);
  if (!added.ok) {
    return { bag: prevBag, mall: prevMall, lucre, ok: false, reason: added.reason };
  }
  return { bag: added.bag, mall: prevMall, lucre: lucre - item.priceLucre, ok: true, reason: null };
}

// Buy one trainer-clothing style with Lucre. Adds the style id to a copy of
// the avatar state's `wardrobe` array (a clothing item's id IS the avatar
// style id it unlocks). No duplicates. A null/undefined avatar is treated
// as { wardrobe: [] }.
// Returns { avatar, lucre, ok, reason } — inputs untouched. Reasons:
// 'not-for-sale' | 'already-owned' | 'not-enough-lucre'.
export function buyTrainerClothing(prevAvatar, lucre, itemId) {
  const base = prevAvatar && Array.isArray(prevAvatar.wardrobe)
    ? { ...prevAvatar, wardrobe: [...prevAvatar.wardrobe] }
    : { ...(prevAvatar || {}), wardrobe: [] };
  const item = getMallItem(itemId);
  if (!item || !TRAINER_SLOTS.includes(item.slot) || isShopLocked(item.shopId)) {
    return { avatar: base, lucre, ok: false, reason: 'not-for-sale' };
  }
  if (base.wardrobe.includes(itemId)) {
    return { avatar: base, lucre, ok: false, reason: 'already-owned' };
  }
  if (lucre < item.priceLucre) {
    return { avatar: base, lucre, ok: false, reason: 'not-enough-lucre' };
  }
  base.wardrobe.push(itemId);
  return { avatar: base, lucre: lucre - item.priceLucre, ok: true, reason: null };
}

// Does this avatar own (or start with) a trainer style? Defaults are free
// for every trainer, so they always count as owned.
export function ownsTrainerStyle(avatar, styleId) {
  if (DEFAULT_TRAINER_STYLES.includes(styleId)) return true;
  return (avatar?.wardrobe || []).includes(styleId);
}

// Sell a held-gear item back at Jimbobs (Dec 7, 2026): Jimbob only buys
// his own kind of goods — held items from his shop — at half price,
// rounded down. Cosmetics/potions/trainer clothes are never resold here.
// Returns { bag, lucre, ok, reason, refund } — inputs untouched.
export function sellBagItem(prevBag, lucre, itemId) {
  const item = getMallItem(itemId);
  if (!item || item.shopId !== 'jimbobs' || item.slot !== 'held') {
    return { bag: prevBag, lucre, ok: false, reason: 'not-his-kind', refund: 0 };
  }
  const removed = removeItem(prevBag, itemId, 1);
  if (!removed.ok) return { bag: prevBag, lucre, ok: false, reason: removed.reason, refund: 0 };
  const refund = Math.floor(item.priceLucre / 2);
  return { bag: removed.bag, lucre: lucre + refund, ok: true, reason: null, refund };
}
