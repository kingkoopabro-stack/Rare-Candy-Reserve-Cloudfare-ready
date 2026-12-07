// Aeons — capture disc + storage pod (pure logic, no DOM). Dec 7, 2026.
// Chris's device: the "fleet sheeted disc" (NAME UNCONFIRMED — placeholder,
// Chris to confirm) is thrown; whatever it lands under is teleported to
// the player's comfortable storage pod IF there is room. Pod capacity is a
// real limit: a full pod means the capture cannot happen and the disc is
// NOT consumed. The pod holds Aeons not in the active party.
//
// Pod upgrades (Chris, Dec 7 ~04:38 EST): capacity STARTS at 3, one upgrade
// is FREE (claimed by the player), further upgrades cost 50 Lucre each.
// Increment +3 per upgrade is PROPOSED — Chris confirms. Players who
// already stored more than the new start keep every Aeon (grandfathered):
// normalizePod() never shrinks capacity below what is already stored.

export const DISC_ITEM_ID = 'fleet-sheeted-disc';
export const POD_START_CAPACITY = 3;
export const POD_UPGRADE_INCREMENT = 3; // PROPOSED — Chris confirms
export const POD_UPGRADE_COST = 50; // Lucre, after the one free upgrade
export const POD_DEFAULT_CAPACITY = POD_START_CAPACITY; // legacy alias

export function createStoragePod() {
  return { capacity: POD_START_CAPACITY, freeUpgradeUsed: false, upgrades: 0 };
}

// Aeons resting in the pod = owned Aeons not in the active party.
export function podUsed(state) {
  const party = new Set(state?.party || []);
  return (state?.oracles || []).filter((o) => !party.has(o.id)).length;
}
export function podCapacity(state) {
  return state?.storagePod?.capacity ?? POD_START_CAPACITY;
}
export function podHasRoom(state) {
  return podUsed(state) < podCapacity(state);
}

// Bring any saved pod (including pre-Dec-7 saves with capacity 12 and no
// upgrade flags) into the new shape. Grandfather rule: capacity never
// drops below the number of Aeons already stored — nobody loses an Aeon.
// A legacy save that stored <= 3 starts over at the new start capacity of
// 3 with its free upgrade still available (nothing was ever purchasable
// before, so no one paid for the old 12). Mutates + returns state.
export function normalizePod(state) {
  if (!state) return state;
  const pod = state.storagePod;
  if (!pod || typeof pod.capacity !== 'number') {
    state.storagePod = createStoragePod();
    state.storagePod.capacity = Math.max(POD_START_CAPACITY, podUsed(state));
    return state;
  }
  if (typeof pod.freeUpgradeUsed !== 'boolean') {
    // Legacy pod (old default 12, no flags): grandfather stored Aeons,
    // otherwise reset to the new starting capacity.
    pod.capacity = Math.max(POD_START_CAPACITY, Math.min(pod.capacity, podUsed(state) || POD_START_CAPACITY));
    if (podUsed(state) > pod.capacity) pod.capacity = podUsed(state);
    pod.freeUpgradeUsed = false;
    pod.upgrades = 0;
  }
  if (typeof pod.upgrades !== 'number') pod.upgrades = 0;
  // Current-shape pods: if a party change pushes stored count over
  // capacity, Aeons stay put — capture is refused until room frees up.
  return state;
}

// What the next upgrade looks like: free once, then 50 Lucre each.
export function nextPodUpgrade(state) {
  const pod = state?.storagePod || createStoragePod();
  const free = !pod.freeUpgradeUsed;
  return {
    free,
    cost: free ? 0 : POD_UPGRADE_COST,
    increment: POD_UPGRADE_INCREMENT,
    capacity: podCapacity(state),
    newCapacity: podCapacity(state) + POD_UPGRADE_INCREMENT,
  };
}

// Claim/buy the next pod upgrade. Mutates state.storagePod (+ state.lucre
// when paid). Returns { ok, reason, cost, capacity, newCapacity }.
export function upgradePod(state) {
  normalizePod(state);
  const next = nextPodUpgrade(state);
  if (!next.free && (state.lucre || 0) < next.cost) {
    return { ok: false, reason: 'not-enough-lucre', ...next };
  }
  if (!next.free) state.lucre -= next.cost;
  state.storagePod.capacity = next.newCapacity;
  state.storagePod.freeUpgradeUsed = true;
  state.storagePod.upgrades = (state.storagePod.upgrades || 0) + 1;
  return { ok: true, reason: null, ...next, capacity: next.newCapacity };
}

// Capture chance: friendlier to newcomers, harder for high-level wilds.
// PROPOSED tuning — Chris confirms. Clamped 15%..90%.
export function captureChance(wildLevel, leadLevel) {
  const base = 0.65 + (leadLevel - wildLevel) * 0.03;
  return Math.max(0.15, Math.min(0.9, base));
}

// Attempt a capture. Pure check + roll; the UI consumes the disc and adds
// the Aeon. Reasons: 'pod-full' (disc kept) | 'escaped' (disc spent) | ok.
export function attemptCapture(state, wildLevel, leadLevel, rng = Math.random) {
  if (!podHasRoom(state)) return { ok: false, reason: 'pod-full', discSpent: false, chance: 0 };
  const chance = captureChance(wildLevel, leadLevel);
  const ok = rng() < chance;
  return { ok, reason: ok ? null : 'escaped', discSpent: true, chance };
}
