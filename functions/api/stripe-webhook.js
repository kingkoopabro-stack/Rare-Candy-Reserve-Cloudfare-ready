// POST /api/stripe-webhook — RETIRED 2026-12-13 (Chris: Square only).
// Kept as a clear 410 so any stale registration gets an honest
// answer instead of a broken route. Square notices go to
// /api/square-webhook. Nothing is marked paid here, ever.
import { json } from "./_lib.js";
const gone = () => json({
  ok: false, retired: true,
  error: "This payment webhook is retired — Rare Candy Reserve uses Square only. Register /api/square-webhook instead.",
}, 410);
export async function onRequestGet() { return gone(); }
export async function onRequestPost() { return gone(); }
