// Breachlings — art enhancement layer (Dec 14, 2026, staged).
// Presentation only: no game state, no rules. It decorates what ui.js
// already renders, defensively, so the logic modules can change without
// this file breaking them:
//   1. Per-area scene art (original inline SVG) in the area overlay header
//      + a data-area hook so oracle.html CSS can give each place its own
//      atmosphere (Ranch warm field, Mutation Lab glass tanks, Mall neon…).
//   2. Original SVG sprites for the species that have no pixel-art sprite
//      yet (they rendered as a bare letter/emoji glyph), plus smaller
//      384px copies of the 10 real sprites (1600px originals are heavy on
//      phones) swapped in only before the original has loaded.
//   3. Battle weakness/effectiveness labels on move buttons + a "Weak to"
//      line on the foe plate. Reads window.BREACHLINGS_EFFECTIVENESS (fn)
//      or window.BREACHLINGS_TYPE_CHART if the logic side exposes them;
//      otherwise falls back to a copy of data/types.js (keep in sync).
//   4. The CREATURE rune easter egg lives in oracle.html markup (lab only,
//      pointer-events:none — letters are never clickable).
// Everything is idempotent and re-runs on DOM changes (ui.js re-renders).

(function () {
  'use strict';

  // ------------------------------------------------------------ type chart
  // Fallback copy of assets/js/oracles/data/types.js (v8 §3). If logic
  // exposes a live chart/function on window, that wins.
  var FALLBACK_CHART = {
    strong: {
      Terra: ['Jupitar', 'Vulcan'], Neptune: ['Terra', 'Vulcan'],
      Jupitar: ['Neptune', 'Bellona'], Trivia: ['Apollo', 'Minerva'],
      Vulcan: ['Terra', 'Bellona'], Aether: ['Nox'],
      Apollo: ['Trivia', 'Nox'], Minerva: ['Neptune', 'Aether'],
      Bellona: ['Jupitar'], Nox: ['Aether', 'Minerva'],
    },
    weak: {
      Terra: ['Neptune'], Neptune: ['Jupitar'], Jupitar: ['Terra'],
      Trivia: [], Vulcan: ['Neptune'], Aether: [], Apollo: [],
      Minerva: [], Bellona: ['Vulcan'], Nox: [],
    },
    perfect: {
      Terra: 'Vulcan', Neptune: 'Vulcan', Jupitar: 'Neptune',
      Trivia: 'Apollo', Vulcan: 'Bellona', Aether: 'Nox',
      Apollo: 'Trivia', Minerva: 'Aether', Bellona: 'Jupitar',
      Nox: 'Minerva',
    },
    // Species-trait weaknesses (engine damageCalc raises these to x1.5).
    traitWeakTo: { malawar: ['Jupitar', 'Neptune'], dreadwindow: ['Jupitar', 'Neptune'] },
  };
  if (!window.BREACHLINGS_TYPE_CHART) window.BREACHLINGS_TYPE_CHART = FALLBACK_CHART;

  function chart() {
    var c = window.BREACHLINGS_TYPE_CHART;
    return (c && c.strong && c.weak) ? c : FALLBACK_CHART;
  }
  function effectiveness(moveType, foeType, foeSpeciesId) {
    if (!moveType || moveType === 'Neutral' || !foeType) return 1;
    if (typeof window.BREACHLINGS_EFFECTIVENESS === 'function') {
      try {
        var v = Number(window.BREACHLINGS_EFFECTIVENESS(moveType, foeType, foeSpeciesId));
        if (isFinite(v) && v > 0) return v;
      } catch (e) { /* fall through to chart */ }
    }
    var c = chart();
    var mult = 1;
    if ((c.strong[moveType] || []).indexOf(foeType) >= 0) mult = 1.5;
    else if ((c.weak[moveType] || []).indexOf(foeType) >= 0) mult = 0.5;
    var trait = (c.traitWeakTo || FALLBACK_CHART.traitWeakTo)[foeSpeciesId] || [];
    if (trait.indexOf(moveType) >= 0) mult = Math.max(mult, 1.5);
    return mult;
  }
  function weaknessesOf(foeType, foeSpeciesId) {
    var c = chart();
    var out = Object.keys(c.strong).filter(function (t) {
      return (c.strong[t] || []).indexOf(foeType) >= 0;
    });
    var trait = (c.traitWeakTo || FALLBACK_CHART.traitWeakTo)[foeSpeciesId] || [];
    trait.forEach(function (t) { if (out.indexOf(t) < 0) out.push(t); });
    return out;
  }

  // ------------------------------------------------------- species sprites
  // Original SVG stand-ins, drawn to sit beside the 10 pixel-art sprites:
  // same round chibi proportions, chunky outline, ground shadow, big eyes.
  // Replace with real pixel art species-by-species as it is made — ui.js
  // SPECIES_SPRITES wins automatically because those render as <img>.
  function eyes(x1, x2, y, r, fill) {
    return '<circle cx="' + x1 + '" cy="' + y + '" r="' + r + '" fill="' + (fill || '#1d2430') + '"/>' +
      '<circle cx="' + x2 + '" cy="' + y + '" r="' + r + '" fill="' + (fill || '#1d2430') + '"/>' +
      '<circle cx="' + (x1 + r * 0.35) + '" cy="' + (y - r * 0.35) + '" r="' + (r * 0.38) + '" fill="#fff"/>' +
      '<circle cx="' + (x2 + r * 0.35) + '" cy="' + (y - r * 0.35) + '" r="' + (r * 0.38) + '" fill="#fff"/>';
  }
  function blush(x1, x2, y) {
    return '<ellipse cx="' + x1 + '" cy="' + y + '" rx="6" ry="3.6" fill="#ff9db1" opacity=".75"/>' +
      '<ellipse cx="' + x2 + '" cy="' + y + '" rx="6" ry="3.6" fill="#ff9db1" opacity=".75"/>';
  }
  var SHADOW = '<ellipse cx="60" cy="108" rx="34" ry="7" fill="rgba(10,10,25,.28)"/>';
  var SVG_SPRITES = {
    // Seedling turtle, two leaf ears.
    sproutle: SHADOW +
      '<path d="M28 96 q-4-34 32-36 q36 2 32 36 z" fill="#5da244" stroke="#2c5a2a" stroke-width="4"/>' +
      '<path d="M40 84 q20-14 40 0 M60 62 v22" fill="none" stroke="#2c5a2a" stroke-width="3" opacity=".55"/>' +
      '<circle cx="60" cy="52" r="19" fill="#a8d97a" stroke="#2c5a2a" stroke-width="4"/>' +
      '<path d="M46 38 q-14-16-24-12 q2 14 18 18z M74 38 q14-16 24-12 q-2 14-18 18z" fill="#7ec850" stroke="#2c5a2a" stroke-width="3.5" stroke-linejoin="round"/>' +
      '<path d="M60 34 q0-12 8-16" fill="none" stroke="#2c5a2a" stroke-width="3.5" stroke-linecap="round"/>' +
      '<ellipse cx="60" cy="15" rx="8" ry="5" fill="#7ec850" stroke="#2c5a2a" stroke-width="3" transform="rotate(-24 60 15)"/>' +
      eyes(53, 67, 52, 3.4) + blush(45, 75, 59) +
      '<path d="M55 60 q5 4 10 0" fill="none" stroke="#2c5a2a" stroke-width="2.6" stroke-linecap="round"/>' +
      '<ellipse cx="38" cy="100" rx="9" ry="5" fill="#a8d97a" stroke="#2c5a2a" stroke-width="3"/>' +
      '<ellipse cx="82" cy="100" rx="9" ry="5" fill="#a8d97a" stroke="#2c5a2a" stroke-width="3"/>',
    // One brave raindrop, tiny feet.
    driplet: SHADOW +
      '<path d="M60 10 C74 34 90 50 90 70 a30 30 0 1 1-60 0 C30 50 46 34 60 10z" fill="#4db8e8" stroke="#17618c" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M44 58 q-6 12 2 22" fill="none" stroke="#bfe9ff" stroke-width="6" stroke-linecap="round" opacity=".8"/>' +
      '<circle cx="76" cy="80" r="4" fill="#bfe9ff" opacity=".85"/><circle cx="82" cy="66" r="2.8" fill="#bfe9ff" opacity=".85"/>' +
      eyes(50, 70, 68, 4) + blush(40, 80, 76) +
      '<path d="M54 78 q6 5 12 0" fill="none" stroke="#17618c" stroke-width="2.8" stroke-linecap="round"/>' +
      '<ellipse cx="46" cy="104" rx="9" ry="4.6" fill="#2e8fc4" stroke="#17618c" stroke-width="3"/>' +
      '<ellipse cx="74" cy="104" rx="9" ry="4.6" fill="#2e8fc4" stroke="#17618c" stroke-width="3"/>',
    // Grinning popup window.
    malawar: SHADOW +
      '<rect x="22" y="26" width="76" height="66" rx="9" fill="#3b2a6b" stroke="#170f33" stroke-width="4"/>' +
      '<path d="M22 35 a9 9 0 0 1 9-9 h58 a9 9 0 0 1 9 9 v9 H22z" fill="#7c4dff"/>' +
      '<circle cx="32" cy="35" r="3.4" fill="#ffd97a"/><circle cx="43" cy="35" r="3.4" fill="#ff7ac0"/>' +
      '<path d="M86 30 l8 8 M94 30 l-8 8" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/>' +
      '<path d="M36 58 l14 6 M84 58 l-14 6" stroke="#ff5d7a" stroke-width="4.5" stroke-linecap="round"/>' +
      '<circle cx="45" cy="68" r="4.6" fill="#ff5d7a"/><circle cx="75" cy="68" r="4.6" fill="#ff5d7a"/>' +
      '<path d="M44 82 q16 10 32 0 l-5 7 h-6 l-4-5-4 5 h-6z" fill="#fff" stroke="#170f33" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="M88 84 l16 18-9 1-4 8z" fill="#fff" stroke="#170f33" stroke-width="3" stroke-linejoin="round"/>' +
      '<rect x="34" y="48" width="22" height="5" rx="2.5" fill="#c9a6ff" opacity=".8"/>',
    // Puppy made of midnight, star-speckled ears.
    voidpup: SHADOW +
      '<path d="M34 44 q-16-6-14-28 q16 2 22 20z M86 44 q16-6 14-28 q-16 2-22 20z" fill="#241a4d" stroke="#0e0a26" stroke-width="4" stroke-linejoin="round"/>' +
      '<circle cx="30" cy="28" r="2.4" fill="#ffe9a8"/><circle cx="90" cy="28" r="2.4" fill="#ffe9a8"/><circle cx="38" cy="38" r="1.8" fill="#c9a6ff"/><circle cx="82" cy="38" r="1.8" fill="#c9a6ff"/>' +
      '<ellipse cx="60" cy="72" rx="34" ry="32" fill="#32235e" stroke="#0e0a26" stroke-width="4"/>' +
      '<path d="M82 30 a13 13 0 1 0 4 22 a10.5 10.5 0 1 1-4-22z" fill="#ffe9a8"/>' +
      '<circle cx="42" cy="58" r="2" fill="#c9a6ff"/><circle cx="76" cy="84" r="2.2" fill="#ffe9a8"/><circle cx="38" cy="86" r="1.7" fill="#fff"/>' +
      eyes(48, 72, 66, 4.4, '#0e0a26') +
      '<ellipse cx="60" cy="78" rx="6" ry="4.4" fill="#0e0a26"/>' +
      '<path d="M60 82 q0 6-7 6 M60 82 q0 6 7 6" fill="none" stroke="#0e0a26" stroke-width="2.8" stroke-linecap="round"/>' +
      '<ellipse cx="40" cy="102" rx="10" ry="5" fill="#241a4d" stroke="#0e0a26" stroke-width="3"/>' +
      '<ellipse cx="80" cy="102" rx="10" ry="5" fill="#241a4d" stroke="#0e0a26" stroke-width="3"/>',
    // Fox of folded steel plates, knife-fan tail.
    shardfox: SHADOW +
      '<path d="M84 92 l26-34-8 2 6-14-14 8 2-12-16 20z" fill="#cbd5e1" stroke="#475569" stroke-width="3.5" stroke-linejoin="round"/>' +
      '<path d="M36 46 L28 14 l26 18z M84 46 L92 14 L66 32z" fill="#94a3b8" stroke="#475569" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M38 40 L34 24 l14 10z M82 40 L86 24 L72 34z" fill="#f2c9a0"/>' +
      '<path d="M28 56 q0-26 32-26 q32 0 32 26 q0 26-32 44 q-32-18-32-44z" fill="#dbe4ef" stroke="#475569" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M28 56 q16 8 32 8 q16 0 32-8 M60 32 v32" fill="none" stroke="#94a3b8" stroke-width="3"/>' +
      '<path d="M44 88 q16 10 32 0 q-6 12-16 12 q-10 0-16-12z" fill="#fff"/>' +
      eyes(47, 73, 58, 4) + blush(38, 82, 68) +
      '<path d="M54 80 h12 l-6 7z" fill="#334155"/>' +
      '<circle cx="60" cy="42" r="4" fill="#f2c230" stroke="#475569" stroke-width="2.4"/>',
    // Mossy tortoise, briar hedge + lanterns.
    briarback: SHADOW +
      '<path d="M18 96 q-2-46 42-48 q44 2 42 48z" fill="#3f7a3a" stroke="#1d3d27" stroke-width="4"/>' +
      '<path d="M30 66 q6-14 16-6 M52 54 q8-14 18-6 M76 62 q10-10 16 0" fill="none" stroke="#2c5a2a" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M36 58 l-6-10 M62 50 l2-12 M86 60 l8-8" stroke="#5b4636" stroke-width="3.4" stroke-linecap="round"/>' +
      '<circle cx="34" cy="72" r="6" fill="#ffd97a" stroke="#8a6d3b" stroke-width="2.6"/><circle cx="88" cy="74" r="6" fill="#ffd97a" stroke="#8a6d3b" stroke-width="2.6"/><circle cx="62" cy="60" r="5" fill="#ffb347" stroke="#8a6d3b" stroke-width="2.4"/>' +
      '<circle cx="34" cy="72" r="2.2" fill="#fff3b0"/><circle cx="88" cy="74" r="2.2" fill="#fff3b0"/>' +
      '<circle cx="104" cy="84" r="13" fill="#8a9a6b" stroke="#1d3d27" stroke-width="3.6"/>' +
      eyes(100, 110, 82, 2.6) +
      '<path d="M100 90 q4 3 8 0" fill="none" stroke="#1d3d27" stroke-width="2.2" stroke-linecap="round"/>' +
      '<ellipse cx="36" cy="102" rx="11" ry="5.4" fill="#8a9a6b" stroke="#1d3d27" stroke-width="3"/>' +
      '<ellipse cx="78" cy="102" rx="11" ry="5.4" fill="#8a9a6b" stroke="#1d3d27" stroke-width="3"/>',
    // Towering haunted window, curtain claws, many eyes.
    dreadwindow: SHADOW +
      '<rect x="30" y="8" width="60" height="96" rx="7" fill="#241239" stroke="#0e0a26" stroke-width="4.5"/>' +
      '<path d="M30 15 a7 7 0 0 1 7-7 h46 a7 7 0 0 1 7 7 v9 H30z" fill="#5b1a2e"/>' +
      '<path d="M60 24 v80 M30 64 h60" stroke="#0e0a26" stroke-width="4"/>' +
      '<path d="M30 24 q14 20 4 40 q12-4 10-22 M90 24 q-14 20-4 40 q-12-4-10-22" fill="#7c2d4e" opacity=".9"/>' +
      '<circle cx="45" cy="44" r="5" fill="#ff5d7a"/><circle cx="75" cy="44" r="5" fill="#ff5d7a"/>' +
      '<circle cx="45" cy="44" r="2" fill="#170f33"/><circle cx="75" cy="44" r="2" fill="#170f33"/>' +
      '<circle cx="45" cy="84" r="3.6" fill="#c9a6ff"/><circle cx="75" cy="84" r="3.6" fill="#c9a6ff"/>' +
      '<path d="M38 96 q22-12 44 0 l-7 8 h-8 l-5-6-5 6 h-8z" fill="#fff" stroke="#0e0a26" stroke-width="2.4" stroke-linejoin="round"/>',
  };

  // ---------------------------------------------------------- area scenes
  // Wide original SVG set-dressing per place, anchored to the bottom of
  // the overlay header. Text stays readable: art is behind, low, and the
  // header keeps its dark gradient (oracle.html CSS).
  function svgScene(inner) {
    return '<svg viewBox="0 0 800 280" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">' + inner + '</svg>';
  }
  var FENCE = (function () {
    var s = '<g fill="#6b4423"><rect x="0" y="216" width="800" height="9"/><rect x="0" y="240" width="800" height="9"/>';
    for (var x = 18; x < 800; x += 72) s += '<rect x="' + x + '" y="202" width="13" height="66" rx="3"/>';
    return s + '</g>';
  })();
  var SCENES = {
    ranch: svgScene(
      '<circle cx="672" cy="58" r="34" fill="#ffd97a" opacity=".95"/>' +
      '<g stroke="#ffd97a" stroke-width="5" stroke-linecap="round" opacity=".7"><path d="M672 6v14M620 58h-14M724 58h14M636 22l-10-10M708 22l10-10"/></g>' +
      '<path d="M0 226 Q180 176 380 214 T800 204 V280 H0z" fill="rgba(46,90,40,.55)"/>' +
      '<path d="M0 252 Q260 216 520 244 T800 240 V280 H0z" fill="rgba(38,74,32,.75)"/>' + FENCE +
      '<g><ellipse cx="120" cy="262" rx="42" ry="17" fill="#e8c96a"/><path d="M88 262 q32-12 64 0 M96 254 q24-9 48 0" stroke="#b8933d" stroke-width="3" fill="none"/></g>' +
      '<g fill="#fff"><circle cx="250" cy="258" r="4"/><circle cx="420" cy="266" r="4"/><circle cx="600" cy="256" r="4"/></g>' +
      '<g fill="#ff9db1"><circle cx="290" cy="268" r="4"/><circle cx="520" cy="260" r="4"/><circle cx="700" cy="268" r="4"/></g>'),
    mutation: svgScene(
      '<g stroke="rgba(125,255,176,.28)" stroke-width="2"><path d="M0 252 h800 M0 268 h800"/>' +
      '<path d="M80 280 l60-28 M240 280 l60-28 M400 280 l60-28 M560 280 l60-28 M720 280 l60-28"/></g>' +
      // three glass tanks with bubbling liquid
      [90, 330, 570].map(function (x, i) {
        var liquid = ['#2fbf71', '#38bdf8', '#a855f7'][i];
        return '<g><rect x="' + x + '" y="86" width="118" height="168" rx="34" fill="rgba(190,242,255,.16)" stroke="rgba(190,242,255,.75)" stroke-width="4"/>' +
          '<path d="M' + (x + 8) + ' ' + (168 - i * 14) + ' q28-12 52 0 q26 12 50 0 v52 a26 26 0 0 1-26 26 h-50 a26 26 0 0 1-26-26z" fill="' + liquid + '" opacity=".55"/>' +
          '<ellipse cx="' + (x + 59) + '" cy="196" rx="17" ry="21" fill="rgba(255,255,255,.35)"/>' +
          '<circle cx="' + (x + 38) + '" cy="226" r="5" fill="#e0f7ff" class="lab-bubble"/><circle cx="' + (x + 76) + '" cy="238" r="4" fill="#e0f7ff" class="lab-bubble lab-bubble--2"/><circle cx="' + (x + 58) + '" cy="212" r="3.4" fill="#e0f7ff" class="lab-bubble lab-bubble--3"/>' +
          '<rect x="' + (x + 34) + '" y="70" width="50" height="18" rx="6" fill="#334155" stroke="rgba(190,242,255,.6)" stroke-width="2.5"/></g>';
      }).join('') +
      // DNA helix between tanks
      '<g fill="none" stroke-width="4" stroke-linecap="round"><path d="M262 92 q26 26 0 52 q-26 26 0 52 q26 26 0 44" stroke="#7dffb0"/><path d="M288 92 q-26 26 0 52 q26 26 0 52 q-26 26 0 44" stroke="#c9a6ff"/>' +
      '<path d="M264 106 h22 M264 132 h22 M264 158 h22 M264 184 h22 M264 210 h22" stroke="rgba(255,255,255,.65)" stroke-width="3"/></g>' +
      // flask + monitor
      '<g><path d="M486 196 h14 v22 l20 34 a8 8 0 0 1-7 12 h-40 a8 8 0 0 1-7-12 l20-34z" fill="rgba(190,242,255,.2)" stroke="rgba(190,242,255,.8)" stroke-width="3.5"/><path d="M474 244 h38 l8 14 h-54z" fill="#ff7ac0" opacity=".65"/></g>' +
      '<g><rect x="716" y="120" width="72" height="52" rx="7" fill="#0b1a20" stroke="#7dffb0" stroke-width="3"/><path d="M722 146 h14 l7-14 10 26 8-12 h20" fill="none" stroke="#7dffb0" stroke-width="3.4" stroke-linejoin="round"/><path d="M752 172 v14 M734 190 h36" stroke="#7dffb0" stroke-width="4" stroke-linecap="round"/></g>'),
    mall: svgScene(
      '<g><rect x="26" y="92" width="150" height="168" fill="rgba(13,33,55,.85)"/><rect x="624" y="78" width="150" height="182" fill="rgba(18,14,38,.88)"/><rect x="318" y="118" width="164" height="142" fill="rgba(10,20,36,.8)"/></g>' +
      '<g><path d="M26 150 h150 l-14 26 H40z" fill="#ff2d95" opacity=".85"/><path d="M624 140 h150 l-14 26 H638z" fill="#00e5ff" opacity=".8"/><path d="M318 168 h164 l-14 24 H332z" fill="#ffb347" opacity=".85"/></g>' +
      '<g font-family="system-ui,sans-serif" font-weight="900"><text x="52" y="132" font-size="30" fill="#ff7ac0">OPEN</text><text x="646" y="122" font-size="30" fill="#8ef4ff">SALE</text><text x="352" y="152" font-size="26" fill="#ffd28a">★ MALL ★</text></g>' +
      '<g fill="#ffe9a8" opacity=".9"><rect x="52" y="196" width="40" height="52"/><rect x="112" y="196" width="40" height="52"/><rect x="650" y="188" width="40" height="56"/><rect x="710" y="188" width="40" height="56"/><rect x="356" y="206" width="38" height="48"/><rect x="408" y="206" width="38" height="48"/></g>' +
      '<ellipse cx="400" cy="268" rx="330" ry="12" fill="rgba(0,229,255,.18)"/><ellipse cx="120" cy="262" rx="90" ry="8" fill="rgba(255,45,149,.22)"/><ellipse cx="690" cy="262" rx="90" ry="8" fill="rgba(255,215,122,.2)"/>'),
    hatchery: svgScene(
      '<circle cx="680" cy="66" r="40" fill="#fff3b0" opacity=".8"/>' +
      '<path d="M0 240 Q400 204 800 240 V280 H0z" fill="rgba(122,82,32,.55)"/>' +
      [110, 330, 550].map(function (x, i) {
        return '<g><ellipse cx="' + x + '" cy="248" rx="78" ry="24" fill="#a06a1d"/><path d="M' + (x - 70) + ' 244 q70 22 140 0 M' + (x - 56) + ' 234 q56 18 112 0" stroke="#e8c96a" stroke-width="5" fill="none" stroke-linecap="round"/>' +
          '<ellipse cx="' + x + '" cy="206" rx="34" ry="44" fill="' + ['#fff6e0', '#ffe3ec', '#e0f2ff'][i] + '" stroke="#8a6d3b" stroke-width="3.5"/>' +
          '<circle cx="' + (x - 12) + '" cy="192" r="5" fill="#f2c230" opacity=".8"/><circle cx="' + (x + 14) + '" cy="216" r="4" fill="#ff9db1" opacity=".8"/></g>';
      }).join('')),
    oracles: svgScene(
      '<g fill="#ffe9a8"><circle cx="90" cy="60" r="3.4"/><circle cx="220" cy="110" r="2.6"/><circle cx="420" cy="52" r="3.4"/><circle cx="600" cy="96" r="2.6"/><circle cx="730" cy="48" r="3.4"/><circle cx="330" cy="150" r="2.2"/><circle cx="680" cy="160" r="2.2"/></g>' +
      '<path d="M120 250 a56 56 0 0 1 112 0z M568 250 a56 56 0 0 1 112 0z" fill="none" stroke="#c9a6ff" stroke-width="6" opacity=".8"/>' +
      '<path d="M344 262 a56 56 0 0 1 112 0z" fill="none" stroke="#8ef4ff" stroke-width="6" opacity=".8"/>' +
      '<path d="M0 262 h800" stroke="rgba(201,166,255,.5)" stroke-width="4"/>'),
    bag: svgScene(
      '<g><rect x="60" y="120" width="680" height="14" rx="5" fill="#3d2410"/><rect x="60" y="206" width="680" height="14" rx="5" fill="#3d2410"/></g>' +
      [110, 230, 350, 470, 590].map(function (x, i) {
        var c = ['#ff5d7a', '#38bdf8', '#7dffb0', '#ffd97a', '#c9a6ff'][i];
        return '<g><rect x="' + x + '" y="' + (i % 2 ? 158 : 70) + '" width="42" height="50" rx="9" fill="' + c + '" opacity=".85"/><rect x="' + (x + 12) + '" y="' + (i % 2 ? 146 : 58) + '" width="18" height="14" rx="4" fill="#8a6d3b"/></g>';
      }).join('') +
      '<path d="M676 226 q34-8 40 26 l4 28 h-88 l4-28 q6-34 40-26z" fill="#8a5a2b" stroke="#3d2410" stroke-width="4"/><path d="M652 228 q24-30 48 0" fill="none" stroke="#3d2410" stroke-width="5"/>'),
    pvp: svgScene(
      '<g stroke="rgba(0,229,255,.35)" stroke-width="2">' +
      [0, 1, 2, 3, 4, 5, 6, 7, 8].map(function (i) { return '<path d="M' + (i * 100) + ' 40 v220"/>'; }).join('') +
      '<path d="M0 90 h800 M0 150 h800 M0 210 h800"/></g>' +
      '<ellipse cx="400" cy="252" rx="250" ry="26" fill="rgba(255,93,122,.22)" stroke="#ff5d7a" stroke-width="3.5"/>' +
      '<path d="M150 252 l60-90 M650 252 l-60-90" stroke="#ffd97a" stroke-width="7" stroke-linecap="round"/>' +
      '<circle cx="222" cy="150" r="10" fill="#ffd97a"/><circle cx="578" cy="150" r="10" fill="#ffd97a"/>'),
    dex: svgScene(
      [70, 300, 530].map(function (x) {
        var books = '';
        var cols = ['#7c2d4e', '#2e5d3a', '#3b2a6b', '#8a6d3b', '#0f766e'];
        for (var i = 0; i < 5; i++) books += '<rect x="' + (x + i * 34) + '" y="' + (128 + (i % 2) * 10) + '" width="28" height="' + (104 - (i % 2) * 10) + '" rx="4" fill="' + cols[i] + '"/>';
        return '<g>' + books + '<rect x="' + (x - 14) + '" y="232" width="198" height="13" rx="5" fill="#3d2410"/></g>';
      }).join('') +
      '<g fill="#ffe9a8" font-size="30" font-family="serif"><text x="240" y="90">ᚱ</text><text x="470" y="76">ᛖ</text><text x="700" y="96">ᚨ</text></g>'),
    trade: svgScene(
      [80, 330, 580].map(function (x, i) {
        var c = ['#0f766e', '#ffb347', '#ff7ac0'][i];
        return '<g><path d="M' + x + ' 150 h170 l-16-44 H' + (x + 16) + 'z" fill="' + c + '" opacity=".9"/>' +
          '<path d="M' + (x + 12) + ' 150 v104 M' + (x + 158) + ' 150 v104" stroke="#3d2410" stroke-width="8"/>' +
          '<rect x="' + (x + 18) + '" y="206" width="134" height="48" rx="7" fill="#6b4423"/>' +
          '<circle cx="' + (x + 52) + '" cy="196" r="13" fill="#ffd97a"/><circle cx="' + (x + 86) + '" cy="190" r="15" fill="#ff9db1"/><circle cx="' + (x + 120) + '" cy="196" r="13" fill="#8ef4ff"/></g>';
      }).join('')),
    explore: svgScene(
      '<circle cx="110" cy="56" r="30" fill="#fff3b0"/>' +
      '<path d="M0 210 Q220 168 440 202 T800 196 V280 H0z" fill="rgba(61,122,52,.65)"/>' +
      '<path d="M360 280 q26-52 8-86 h64 q-18 34 8 86z" fill="#e8d9ae" opacity=".9"/>' +
      '<g><rect x="596" y="128" width="110" height="80" fill="#fff6e0"/><path d="M586 132 l65-46 65 46z" fill="#b8543f"/><rect x="638" y="162" width="28" height="46" fill="#6b4423"/></g>' +
      '<g stroke="#3d7a34" stroke-width="4" stroke-linecap="round"><path d="M120 258 q-4-22-14-30 M132 258 q0-24 8-34 M660 262 q-4-22-14-30 M676 262 q2-24 12-32"/></g>'),
    options: svgScene(
      '<g fill="none" stroke="rgba(190,242,255,.75)" stroke-width="6">' +
      '<circle cx="150" cy="190" r="44"/><circle cx="400" cy="210" r="34"/><circle cx="640" cy="184" r="50"/></g>' +
      '<g stroke="#ffd97a" stroke-width="7" stroke-linecap="round"><path d="M150 190 l24-28 M400 210 l-20-20 M640 184 l34 10"/></g>' +
      '<g fill="#ffd97a"><circle cx="150" cy="190" r="8"/><circle cx="400" cy="210" r="7"/><circle cx="640" cy="184" r="9"/></g>'),
  };

  // ------------------------------------------------------------- enhancers
  function enhanceScenery() {
    var scenery = document.getElementById('areaOverlayScenery');
    var overlay = document.getElementById('areaOverlay');
    if (!scenery || !overlay) return;
    var m = /scenery--([a-z]+)/.exec(scenery.className || '');
    var area = m ? m[1] : '';
    if (area) overlay.setAttribute('data-area', area);
    var art = scenery.querySelector('.area-scene-art');
    if (!art) {
      art = document.createElement('div');
      art.className = 'area-scene-art';
      art.setAttribute('aria-hidden', 'true');
      scenery.insertBefore(art, scenery.firstChild);
    }
    if (art.getAttribute('data-area') !== area) {
      art.setAttribute('data-area', area);
      art.innerHTML = SCENES[area] || '';
      scenery.classList.toggle('has-scene-art', !!SCENES[area]);
    }
  }

  function enhanceSprites(root) {
    root.querySelectorAll('[data-sprite]').forEach(function (el) {
      var id = el.getAttribute('data-sprite');
      var typeEl = el.querySelector('.oracle-sprite__type');
      if (typeEl && !el.getAttribute('data-type')) el.setAttribute('data-type', typeEl.textContent.trim());
      var img = el.querySelector('img.oracle-sprite__img');
      if (img) {
        img.setAttribute('decoding', 'async');
        if (!img.getAttribute('loading')) img.setAttribute('loading', 'lazy');
        // 384px copy (images/sprites-sm/) — only swap before the 1600px
        // original has actually loaded, so we never download both.
        var src = img.getAttribute('src') || '';
        if (!img.complete && /^images\/oracle-[a-z-]+\.webp$/.test(src)) {
          img.setAttribute('src', src.replace('images/', 'images/sprites-sm/'));
          img.addEventListener('error', function () { img.setAttribute('src', src); }, { once: true });
        }
        return;
      }
      if (SVG_SPRITES[id] && !el.querySelector('.oracle-sprite__svg')) {
        var glyph = el.querySelector('.oracle-sprite__glyph');
        var span = document.createElement('span');
        span.className = 'oracle-sprite__svg';
        span.setAttribute('aria-hidden', 'true');
        span.innerHTML = '<svg viewBox="0 0 120 120" focusable="false">' + SVG_SPRITES[id] + '</svg>';
        if (glyph) glyph.replaceWith(span); else el.insertBefore(span, el.firstChild);
        el.classList.add('oracle-sprite--svg-art');
      }
    });
  }

  function enhanceBattle(root) {
    var foePlateCell = root.querySelector('.battle-field__foe-plate');
    if (!foePlateCell) return;
    var typeEl = foePlateCell.querySelector('.battle-plate__type');
    if (!typeEl) return;
    var foeType = (typeEl.textContent || '').trim().split(/\s|·/)[0];
    var foeSprite = root.querySelector('.battle-field__foe-sprites [data-sprite]');
    var foeSpecies = foeSprite ? foeSprite.getAttribute('data-sprite') : '';
    // "Weak to" line on the foe plate (once per plate render).
    var plate = foePlateCell.querySelector('.battle-plate');
    if (plate && !plate.querySelector('.battle-weakness')) {
      var weak = weaknessesOf(foeType, foeSpecies);
      var p = document.createElement('p');
      p.className = 'battle-weakness';
      p.textContent = weak.length
        ? 'Weak to: ' + weak.join(', ') + ' (×1.5)'
        : 'Weak to: nothing — no type weakness';
      typeEl.insertAdjacentElement('afterend', p);
    }
    // Effectiveness pill on every move button.
    var perfect = (chart().perfect || FALLBACK_CHART.perfect);
    root.querySelectorAll('.move-btn[data-battle-move]').forEach(function (btn) {
      if (btn.classList.contains('move-btn--nudge')) return;
      if (btn.querySelector('.move-eff')) return;
      var m = /·\s*([A-Za-z]+)\s*·/.exec(btn.textContent || '');
      if (!m) return;
      var moveType = m[1];
      var mult = effectiveness(moveType, foeType, foeSpecies);
      var span = document.createElement('span');
      var isPerfect = perfect[moveType] === foeType;
      span.className = 'move-eff ' + (mult > 1 ? 'move-eff--strong' : mult < 1 ? 'move-eff--weak' : 'move-eff--neutral');
      span.textContent = mult > 1
        ? '▲ ×' + mult + ' super effective' + (isPerfect ? ' ★ perfect pairing' : '')
        : mult < 1 ? '▼ ×' + mult + ' not very effective' : '×1 neutral';
      span.title = moveType + ' vs ' + foeType + (isPerfect ? ' — perfect opposite: +crit' : '');
      btn.appendChild(document.createTextNode(' '));
      btn.appendChild(span);
    });
  }

  var scheduled = false;
  function enhance() {
    scheduled = false;
    try {
      enhanceScenery();
      enhanceSprites(document);
      enhanceBattle(document);
    } catch (e) { /* art must never break the game */ }
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    // Microtask, not rAF: sprite <img> swaps must land before the browser
    // finishes fetching the 1600px originals.
    if (window.queueMicrotask) queueMicrotask(enhance);
    else if (window.requestAnimationFrame) requestAnimationFrame(enhance);
    else setTimeout(enhance, 30);
  }

  enhance();
  if (window.MutationObserver && document.body) {
    new MutationObserver(schedule).observe(document.body, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'],
    });
  }
  // Exposed for QA / future logic hookup.
  window.BREACHLINGS_ART = {
    effectiveness: effectiveness, weaknessesOf: weaknessesOf,
    svgSpriteIds: Object.keys(SVG_SPRITES), sceneAreas: Object.keys(SCENES),
  };
})();
