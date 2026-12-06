// Original trainer characters for random trainer battles — Dec 6, 2026.
// Chibi SNES-style characters, code-drawn SVG so they ship with the site.
// Each trainer stands ~64x96 (viewBox 0 0 64 96) and reads clearly at ~72px
// tall next to the player's Oracle. All characters are original creations.

export const TRAINERS = [
  {
    id: 'rook',
    name: 'Rook',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 96"><g stroke="#20203a" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M18 24 L13 6 L22 13 L26 2 L32 11 L38 2 L42 13 L51 6 L46 24 Z" fill="#d63c2f"/><rect x="20" y="38" width="24" height="22" rx="4" fill="#2e7d4f"/><rect x="13" y="40" width="7" height="18" rx="3" fill="#2e7d4f"/><rect x="44" y="40" width="7" height="18" rx="3" fill="#2e7d4f"/><circle cx="16" cy="60" r="4" fill="#f2c89b"/><circle cx="48" cy="60" r="4" fill="#f2c89b"/><rect x="20" y="58" width="24" height="4" fill="#5a3a1e" stroke="none"/><rect x="22" y="62" width="8" height="24" fill="#3a4a6b"/><rect x="34" y="62" width="8" height="24" fill="#3a4a6b"/><ellipse cx="26" cy="89" rx="7" ry="4" fill="#7a2e1d"/><ellipse cx="38" cy="89" rx="7" ry="4" fill="#7a2e1d"/><circle cx="32" cy="27" r="11" fill="#f2c89b"/><path d="M20 22 Q32 14 44 22 L44 18 Q32 10 20 18 Z" fill="#d63c2f"/><rect x="20" y="19" width="24" height="5" rx="2" fill="#e8452c"/><circle cx="27" cy="28" r="1.6" fill="#20203a" stroke="none"/><circle cx="37" cy="28" r="1.6" fill="#20203a" stroke="none"/><path d="M29 33 Q32 35 35 33" fill="none"/><line x1="32" y1="40" x2="32" y2="58" stroke="#1d5c38" stroke-width="2"/></g></svg>',
  },
  {
    id: 'mira',
    name: 'Mira',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 96"><g stroke="#20203a" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M19 18 Q16 44 18 62 L24 62 Q22 44 23 24 Z" fill="#6b3fa0"/><path d="M45 18 Q48 44 46 62 L40 62 Q42 44 41 24 Z" fill="#6b3fa0"/><rect x="21" y="42" width="22" height="22" rx="4" fill="#1f8a8a"/><path d="M21 60 L43 60 L46 70 L18 70 Z" fill="#1f8a8a"/><rect x="13" y="44" width="7" height="16" rx="3" fill="#1f8a8a"/><rect x="44" y="44" width="7" height="16" rx="3" fill="#1f8a8a"/><circle cx="16" cy="62" r="4" fill="#e8b88a"/><circle cx="48" cy="62" r="4" fill="#e8b88a"/><rect x="24" y="70" width="6" height="16" fill="#4a2a6b"/><rect x="34" y="70" width="6" height="16" fill="#4a2a6b"/><ellipse cx="27" cy="89" rx="6" ry="4" fill="#f2c230"/><ellipse cx="37" cy="89" rx="6" ry="4" fill="#f2c230"/><circle cx="32" cy="27" r="11" fill="#e8b88a"/><path d="M21 24 Q20 12 32 11 Q44 12 43 24 Q43 16 32 15 Q21 16 21 24 Z" fill="#6b3fa0"/><rect x="21" y="36" width="22" height="6" rx="3" fill="#f2c230"/><rect x="37" y="42" width="5" height="12" rx="2" fill="#f2c230"/><circle cx="27" cy="28" r="1.6" fill="#20203a" stroke="none"/><circle cx="37" cy="28" r="1.6" fill="#20203a" stroke="none"/><path d="M29 33 Q32 35 35 33" fill="none"/></g></svg>',
  },
  {
    id: 'juno',
    name: 'Juno',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 96"><g stroke="#20203a" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><circle cx="22" cy="14" r="6" fill="#e8862e"/><circle cx="32" cy="10" r="7" fill="#e8862e"/><circle cx="42" cy="14" r="6" fill="#e8862e"/><circle cx="17" cy="21" r="5" fill="#e8862e"/><circle cx="47" cy="21" r="5" fill="#e8862e"/><rect x="22" y="38" width="20" height="22" rx="3" fill="#2b6cb0"/><rect x="13" y="40" width="7" height="16" rx="3" fill="#f2c230"/><rect x="44" y="40" width="7" height="16" rx="3" fill="#f2c230"/><circle cx="16" cy="58" r="4" fill="#8d5a3b"/><circle cx="48" cy="58" r="4" fill="#8d5a3b"/><rect x="24" y="40" width="4" height="8" fill="#f2c230"/><rect x="36" y="40" width="4" height="8" fill="#f2c230"/><rect x="24" y="50" width="16" height="3" fill="#f2c230" stroke="none"/><rect x="22" y="60" width="8" height="26" fill="#2b6cb0"/><rect x="34" y="60" width="8" height="26" fill="#2b6cb0"/><ellipse cx="26" cy="89" rx="7" ry="4" fill="#e8e8e8"/><ellipse cx="38" cy="89" rx="7" ry="4" fill="#e8e8e8"/><circle cx="32" cy="27" r="11" fill="#8d5a3b"/><path d="M21 22 Q32 12 43 22 L43 16 Q32 8 21 16 Z" fill="#2b6cb0"/><rect x="42" y="16" width="10" height="4" rx="2" fill="#2b6cb0"/><circle cx="27" cy="28" r="1.6" fill="#20203a" stroke="none"/><circle cx="37" cy="28" r="1.6" fill="#20203a" stroke="none"/><path d="M28 33 Q32 36 36 33" fill="none"/></g></svg>',
  },
  {
    id: 'pip',
    name: 'Pip',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 96"><g stroke="#20203a" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M19 24 L15 8 L23 14 L27 4 L32 12 L37 4 L41 14 L49 8 L45 24 Z" fill="#f2d13c"/><rect x="20" y="38" width="24" height="24" rx="5" fill="#e86a1f"/><rect x="13" y="40" width="7" height="18" rx="3" fill="#e86a1f"/><rect x="44" y="40" width="7" height="18" rx="3" fill="#e86a1f"/><circle cx="16" cy="60" r="4" fill="#f6d3a8"/><circle cx="48" cy="60" r="4" fill="#f6d3a8"/><rect x="26" y="50" width="12" height="8" rx="2" fill="#c24e12"/><rect x="22" y="62" width="8" height="24" fill="#5a5a6b"/><rect x="34" y="62" width="8" height="24" fill="#5a5a6b"/><ellipse cx="26" cy="89" rx="7" ry="4" fill="#2e7d4f"/><ellipse cx="38" cy="89" rx="7" ry="4" fill="#2e7d4f"/><circle cx="32" cy="27" r="11" fill="#f6d3a8"/><path d="M21 22 Q32 14 43 22 L43 17 Q32 9 21 17 Z" fill="#f2d13c"/><rect x="20" y="16" width="24" height="3" fill="#20203a" stroke="none"/><circle cx="25" cy="17" r="4" fill="#7ec8e8"/><circle cx="39" cy="17" r="4" fill="#7ec8e8"/><circle cx="25" cy="17" r="1.5" fill="#e8f6ff" stroke="none"/><circle cx="39" cy="17" r="1.5" fill="#e8f6ff" stroke="none"/><circle cx="27" cy="28" r="1.6" fill="#20203a" stroke="none"/><circle cx="37" cy="28" r="1.6" fill="#20203a" stroke="none"/><path d="M29 33 Q32 35 35 33" fill="none"/></g></svg>',
  },
  {
    id: 'sable',
    name: 'Sable',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 96"><g stroke="#20203a" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M20 20 Q18 44 21 58 L25 58 Q23 40 24 24 Z" fill="#c9c9d6"/><path d="M44 20 Q46 44 43 58 L39 58 Q41 40 40 24 Z" fill="#c9c9d6"/><rect x="20" y="38" width="24" height="36" rx="4" fill="#3a3a55"/><path d="M28 38 L32 46 L36 38" fill="none"/><rect x="14" y="40" width="7" height="18" rx="3" fill="#3a3a55"/><rect x="43" y="40" width="7" height="18" rx="3" fill="#3a3a55"/><circle cx="17" cy="60" r="4" fill="#d9a06b"/><circle cx="47" cy="60" r="4" fill="#d9a06b"/><line x1="24" y1="40" x2="42" y2="66" stroke="#8a5a2b" stroke-width="4"/><rect x="36" y="60" width="10" height="9" rx="2" fill="#8a5a2b"/><rect x="23" y="74" width="7" height="12" fill="#2a2a3a"/><rect x="34" y="74" width="7" height="12" fill="#2a2a3a"/><ellipse cx="26" cy="89" rx="7" ry="4" fill="#1d1d2b"/><ellipse cx="38" cy="89" rx="7" ry="4" fill="#1d1d2b"/><circle cx="32" cy="27" r="11" fill="#d9a06b"/><path d="M21 26 Q19 12 32 11 Q45 12 43 26 Q43 17 32 16 Q21 17 21 26 Z" fill="#c9c9d6"/><path d="M25 14 Q32 11 39 14" fill="none" stroke="#8a5a2b" stroke-width="2"/><circle cx="27" cy="28" r="1.6" fill="#20203a" stroke="none"/><circle cx="37" cy="28" r="1.6" fill="#20203a" stroke="none"/><path d="M29 33 Q32 35 35 33" fill="none"/></g></svg>',
  },
];

export function randomTrainer(rng = Math.random) {
  return TRAINERS[Math.floor(rng() * TRAINERS.length)];
}

export function trainerById(id) {
  return TRAINERS.find((t) => t.id === id) || null;
}
