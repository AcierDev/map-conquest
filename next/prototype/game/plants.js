'use strict';
// ---------- the nuclear plant: a landmark, drawn by code in its own sprite pixels ----------
// Like a city, it stands on one tile but looks far bigger. On a concrete pad set back from the shore: two cooling
// towers, a turbine hall with big wall fans, the reactor dome and a striped vent stack. The plant's own tile holds
// the pump house, which pipes sea water in (blue) and warm water back out (orange). The harder it works, the more
// steam rolls off the towers, the faster the fans spin and the water runs, and the brighter the reactor's band
// glows. Idle, it stands still and quiet. Drawing only: none of this is saved, and none of it changes the game.
const NUKE = { W: 112, H: 90, ox: 56, oy: 80, px: 1.5 / 32 };   // body canvas, its ground centre in it, tiles per body pixel
let nukeBody = null;
function paintNukeBody() {
  const c = document.createElement('canvas'); c.width = NUKE.W; c.height = NUKE.H;
  const g = c.getContext('2d');
  const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(Math.round(x) + NUKE.ox, Math.round(y) + NUKE.oy, Math.round(w), Math.round(h)); };
  const span = (l, r, y, col) => { l = Math.round(l); r = Math.round(r); if (r > l) R(l, y, r - l, 1, col); };
  // one scanline across a round shape: dark edges, lit on the left, shaded on the right
  const row = (cx, y, hw, cols) => {
    const l = Math.round(cx - hw), r = Math.round(cx + hw), w = r - l;
    if (w <= 0) return;
    R(l, y, w, 1, cols[3]);
    if (w <= 2) return;
    R(l + 1, y, w - 2, 1, cols[1]);
    R(l + 1, y, Math.max(1, Math.round((w - 2) * 0.28)), 1, cols[0]);
    const b = Math.max(1, Math.round((w - 2) * 0.3)); R(r - 1 - b, y, b, 1, cols[2]);
  };
  const oval = (cx, cy, rx, ry, col) => {
    for (let dy = -ry; dy <= ry; dy++) { const hw = rx * Math.sqrt(Math.max(0, 1 - (dy / (ry + 0.5)) ** 2)); span(cx - hw, cx + hw, cy + dy, col); }
  };
  const SHADOW = 'rgba(16,20,26,0.32)';
  // the concrete pad, seen at a slant: a lit back edge, a dark front edge, painted lines
  for (let y = -16; y <= 7; y++) { const hw = 44 + (y + 16) * 0.35; span(-hw, hw, y, y >= 5 ? '#454b52' : y === -16 ? '#a3aab1' : '#7c838a'); }
  for (let x = -40; x <= 36; x += 9) R(x, 2, 4, 1, '#c9a43a');
  // a cooling tower: a waisted shell, open legs at its foot, weathered bands and a dark mouth up top
  const tower = (cx, by, h, wb, wt, ww) => {
    const hwAt = t => t < 0.72 ? ww + (wb - ww) * ((0.72 - t) / 0.72) ** 2 : ww + (wt - ww) * ((t - 0.72) / 0.28) ** 2;
    oval(cx + 7, by, wb + 3, 3, SHADOW);
    for (let r = 0; r <= h; r++) row(cx, by - r, hwAt(r / h), ['#f1f3f5', '#d5dade', '#9ba4ad', '#59626b']);
    for (const t of [0.8, 0.86]) row(cx, by - Math.round(h * t), hwAt(t), ['#d3d8dd', '#b7bec5', '#868f98', '#59626b']);
    span(cx - wb, cx + wb, by - 2, '#3a4047'); span(cx - wb, cx + wb, by - 1, '#3a4047'); span(cx - wb, cx + wb, by, '#3a4047');
    for (let x = cx - wb + 2; x < cx + wb - 2; x += 4) R(x, by - 2, 2, 3, '#8a939c');
    oval(cx, by - h, wt, 2, '#59626b'); oval(cx, by - h, wt - 1.5, 1, '#262b31');
  };
  tower(-8, -6, 50, 15, 10, 9);                    // the back tower
  // the vent stack, red and white, behind the reactor
  R(42, -3, 8, 3, '#5f666d');
  for (let y = -66; y < -2; y++) { const red = Math.floor(-y / 6) % 2 === 0; R(44, y, 4, 1, red ? '#c8453a' : '#e9ecef'); R(47, y, 1, 1, red ? '#8e2c24' : '#a9b0b7'); }
  R(43, -68, 6, 2, '#3b424a');
  tower(-32, 2, 54, 16, 11, 10);                   // the front tower
  // the turbine hall: a long shed with a row of lit windows and two big fans in its wall
  oval(4, 5, 19, 2, SHADOW);
  R(-16, -11, 30, 16, '#3a4450'); R(-15, -10, 28, 15, '#7d8b9a'); R(-15, -10, 28, 2, '#97a5b3'); R(9, -10, 4, 15, '#64717f');
  for (let x = -13; x < 8; x += 4) R(x, -7, 2, 2, '#ffd977');
  R(-17, -13, 32, 3, '#4c5664'); R(-17, -13, 32, 1, '#6a7584');
  for (const fx of [-9, 1]) { oval(fx, 0, 4, 4, '#5a6573'); oval(fx, 0, 3, 3, '#1d232a'); }
  R(13, -6, 3, 3, '#59626b');                      // the steam line from the reactor
  // the reactor: a round building under a dome, a glowing band round it (lit in the animation), a door
  oval(34, 5, 17, 3, SHADOW);
  for (let y = 0; y <= 18; y++) row(28, 5 - y, 14, ['#eef1f4', '#c9cfd5', '#929ba4', '#545d66']);
  for (let dy = 1; dy <= 12; dy++) row(28, -13 - dy, 14 * Math.sqrt(Math.max(0, 1 - (dy / 12.5) ** 2)), ['#ffffff', '#e2e7eb', '#aab3bb', '#545d66']);
  R(15, -8, 27, 2, '#2c5b63');
  R(25, 0, 6, 5, '#353c44'); R(26, 1, 4, 4, '#4a525b');
  oval(28, -4, 1, 1, '#f2c14e');
  return c;
}
// ---------- the Moon's nuclear plant ----------
// No sea to cool it, so it stands anywhere: a reactor under a heap of moon dust (the same shielding as the Moon's
// homes), a low turbine hall in front, and two wings of tall white radiator panels that shed the heat into space.
// At work the panels glow, dull red at a trickle up to hot orange at full load, with heat rippling up them; the
// reactor's band glows teal and the mast lamp blinks. Same body canvas and pixel size as the home plant.
let moonNukeBody = null;
const MOON_FINS = [-48, -41, -34, -27, 21, 28, 35, 42];        // each radiator panel's left edge, 5 pixels wide
function paintMoonNukeBody() {
  const c = document.createElement('canvas'); c.width = NUKE.W; c.height = NUKE.H;
  const g = c.getContext('2d');
  const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(Math.round(x) + NUKE.ox, Math.round(y) + NUKE.oy, Math.round(w), Math.round(h)); };
  const span = (l, r, y, col) => { l = Math.round(l); r = Math.round(r); if (r > l) R(l, y, r - l, 1, col); };
  const row = (cx, y, hw, cols) => {
    const l = Math.round(cx - hw), r = Math.round(cx + hw), w = r - l;
    if (w <= 0) return;
    R(l, y, w, 1, cols[3]);
    if (w <= 2) return;
    R(l + 1, y, w - 2, 1, cols[1]);
    R(l + 1, y, Math.max(1, Math.round((w - 2) * 0.28)), 1, cols[0]);
    const b = Math.max(1, Math.round((w - 2) * 0.3)); R(r - 1 - b, y, b, 1, cols[2]);
  };
  const oval = (cx, cy, rx, ry, col) => {
    for (let dy = -ry; dy <= ry; dy++) { const hw = rx * Math.sqrt(Math.max(0, 1 - (dy / (ry + 0.5)) ** 2)); span(cx - hw, cx + hw, cy + dy, col); }
  };
  const SHADOW = 'rgba(16,20,26,0.32)';
  // the pad: packed moon dust, a lit back edge, a dark front, a dark berm heaped along the front
  for (let y = -14; y <= 7; y++) { const hw = 52 + (y + 14) * 0.2; span(-hw, hw, y, y >= 5 ? '#55514b' : y === -14 ? '#b3ada2' : '#8a857c'); }
  for (let x = -50; x < 50; x += 7) R(x + ((x * 7) & 3), -6 + ((x * 13) & 7), 2, 1, '#77736c');
  // the radiator wings: tall white panels on dark frames, a steel header pipe along their feet
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? -49 : 20, x1 = side < 0 ? -21 : 48;
    oval((x0 + x1) / 2 + 4, 4, (x1 - x0) / 2 + 2, 2, SHADOW);
    R(x0, -2, x1 - x0, 4, '#3b424a'); R(x0, -2, x1 - x0, 1, '#6b747d');
  }
  for (const fx of MOON_FINS) {
    R(fx - 1, -45, 7, 44, '#2b3038');
    R(fx, -44, 5, 42, '#d9dde0'); R(fx, -44, 1, 42, '#f3f5f6'); R(fx + 4, -44, 1, 42, '#a9b0b7');
    for (let y = -40; y < -2; y += 6) R(fx, y, 5, 1, '#b9c0c6');
  }
  // the reactor: a round hall under a heap of moon dust, a band round it (lit in the animation), dust speckles
  oval(4, 5, 22, 3, SHADOW);
  for (let y = 0; y <= 10; y++) row(0, 4 - y, 19, ['#d8d4cb', '#b3ada2', '#86817a', '#4a4640']);
  for (let dy = 1; dy <= 22; dy++) row(0, -6 - dy, 19 * Math.sqrt(Math.max(0, 1 - (dy / 22.5) ** 2)), ['#ece9e2', '#c9c4b9', '#9a958b', '#4a4640']);
  for (let k = 0; k < 70; k++) {                        // grains of the dust heap
    const dy = 1 + ((k * 37) % 20), hw = 17 * Math.sqrt(Math.max(0, 1 - (dy / 22.5) ** 2));
    R(Math.round(-hw + ((k * 53) % 100) / 100 * 2 * hw), -6 - dy, 1, 1, '#9a958b');
  }
  R(-18, -6, 36, 2, '#2c5b63');                         // the band
  // the turbine hall in front: a low shed, lit windows, an airlock door
  oval(0, 6, 15, 2, SHADOW);
  R(-14, -4, 28, 10, '#3a4450'); R(-13, -3, 26, 9, '#8f9ca8'); R(-13, -3, 26, 2, '#a9b6c2'); R(9, -3, 4, 9, '#6b7784');
  for (let x = -11; x < 7; x += 4) R(x, -1, 2, 2, '#ffd977');
  R(-2, 1, 4, 5, '#353c44'); R(-1, 2, 2, 4, '#4a525b');
  // the mast, with its lamp (blinking in the animation)
  R(11, -46, 1, 18, '#4c535b'); R(9, -46, 5, 1, '#4c535b');
  return c;
}
function drawMoonNuclear(b, z, k) {
  if (!moonNukeBody) moonNukeBody = paintMoonNukeBody();
  const G = nukeGeom(b, z), p = G.p * k, { bx, by } = G;
  const load = nukeLoad(b), t = game.time, v = hash2(b.i % 9973, 3, 91), on = load > 0.01;
  const R = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = p < 1;
  ctx.save(); ctx.translate(bx, by); ctx.scale(p, p);
  ctx.drawImage(moonNukeBody, -NUKE.ox, -NUKE.oy);
  ctx.imageSmoothingEnabled = smooth;
  if (on) {
    // the radiators: hot from the foot up, more of each panel and brighter the harder it works, heat rippling up
    const gR = 170 + 85 * load, gG = 40 + 90 * load, gB = 20 + 20 * load;
    for (let j = 0; j < MOON_FINS.length; j++) {
      const fx = MOON_FINS[j], hot = 10 + 32 * load;
      for (let y = -2 - hot; y < -2; y += 2) {
        const f = (-2 - y) / hot, ripple = 0.75 + 0.25 * Math.sin(t * 3 + y * 0.35 + j * 1.3 + v * 6);
        R(fx, y, 5, 2, `rgba(${gR | 0},${gG | 0},${gB | 0},${(0.25 + 0.65 * load) * (1 - f * 0.8) * ripple})`);
      }
    }
    // the reactor's band
    const a = (0.35 + 0.6 * load) * (0.75 + 0.25 * Math.sin(t * 2.6 + v * 6));
    ctx.fillStyle = `rgba(111,243,255,${0.16 * a})`;
    ctx.beginPath(); ctx.ellipse(0, -5, 22, 5, 0, 0, Math.PI * 2); ctx.fill();
    R(-18, -6, 36, 2, `rgba(140,248,255,${a})`);
  }
  if ((t * 0.9 + v) % 1 < 0.5) {                         // the mast lamp
    ctx.fillStyle = 'rgba(255,74,58,0.3)'; ctx.beginPath(); ctx.arc(11.5, -47, 3, 0, Math.PI * 2); ctx.fill();
    R(10.5, -48, 2, 2, '#ff4a3a');
  } else R(10.5, -48, 2, 2, '#5a1a14');
  ctx.restore();
}
// ---------- the fusion plant ----------
// A steel ring standing upright on a cradle of two legs over a control hall, on a wide pad. Three laser units
// clamped on the ring fire red beams into the middle, where a little sun burns. At work the sun breathes (swelling
// and brightening once a second or so, harder the more it makes), flares lick off its rim, the lasers pulse each on
// its own beat, lights chase round the ring, and its light spills onto the pad. Idle, the sun shrinks to a dull
// ember and the lasers go dark. Same body canvas and pixel size as the nuclear plant. Drawing only.
const FUS = { cy: -40, rOut: 33, rIn: 25, tip: 20, emit: [-90, 30, 150] };   // tip: how near the middle the emitters' nozzles reach   // the ring's centre (body pixels), radii, laser spots (degrees)
let fusionBody = null;
function paintFusionBody() {
  const c = document.createElement('canvas'); c.width = NUKE.W; c.height = NUKE.H;
  const g = c.getContext('2d');
  const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(Math.round(x) + NUKE.ox, Math.round(y) + NUKE.oy, Math.round(w), Math.round(h)); };
  // the platform: a broad graphite base, a white plinth stepped up on it, cyan light strips along their fronts
  g.fillStyle = 'rgba(16,20,26,0.32)'; g.beginPath(); g.ellipse(NUKE.ox + 3, NUKE.oy + 6, 52, 3, 0, 0, Math.PI * 2); g.fill();
  for (let y = -14; y < 8; y++) { const hw = 54 + (y + 14) * 0.15; R(-hw, y, hw * 2, 1, y >= 5 ? '#262c35' : y === -14 ? '#6b7684' : '#3e4652'); }
  R(-54, 4, 108, 1, '#2a6f96');
  for (let y = -12; y < 3; y++) { const hw = 40 + (y + 12) * 0.1; R(-hw, y, hw * 2, 1, y >= 0 ? '#9aa4ad' : y === -12 ? '#ffffff' : '#d9dde2'); }
  R(-40, 0, 80, 1, '#2a6f96');
  for (let x = -36; x < 38; x += 12) R(x, -11, 1, 11, '#b3bac2');                 // plinth panel seams
  // the wings: white modular halls either side, a dark glass band of windows, capacitor banks on their roofs
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? -52 : 30, x1 = x0 + 22;
    R(x0, -24, 22, 14, '#1d2228'); R(x0 + 1, -23, 20, 13, '#e2e7eb'); R(x0 + 1, -23, 20, 1, '#ffffff');
    R(side < 0 ? x0 + 1 : x1 - 4, -23, 3, 13, '#aab3bb');                           // its shaded end
    R(x0 + 2, -19, 18, 4, '#173848'); for (let x = x0 + 3; x < x1 - 2; x += 3) R(x, -19, 1, 4, '#2b4f63');
    R(x0 + 2, -19, 18, 1, '#3f7f9c');
    for (let k = 0; k < 3; k++) {                                                    // capacitor drums
      const cx = x0 + 4 + k * 6;
      R(cx - 1, -33, 5, 9, '#1d2228'); R(cx, -32, 3, 8, '#c9d0d6'); R(cx, -32, 1, 8, '#eef1f4');
      R(cx, -30, 3, 1, '#2a6f96'); R(cx, -27, 3, 1, '#2a6f96');
    }
  }
  // the cradle: two sleek graphite arms rising from the plinth to hold the ring's lower flanks, a cyan seam in each
  for (const side of [-1, 1]) for (let i = 0; i <= 26; i++) {
    const f = i / 26, x = side * (30 - f * 9 - Math.sin(f * Math.PI) * 3), y = -11 - f * 16, w = 5 - f * 1.5;
    R(x - w / 2, y, w, 2, '#1d2228'); R(x - w / 2 + 1, y, w - 2, 2, side < 0 ? '#6b7684' : '#454e5b');
    R(Math.round(x), y, 1, 2, '#2a6f96');
  }
  // the pedestal under the ring: a tapered column with the power conduit running up its face into the ring
  for (let y = -12; y < 0; y++) { const hw = 7 - (y + 12) * -0.12; R(-hw, y, hw * 2 + 1, 1, '#1d2228'); R(-hw + 1, y, hw * 2 - 1, 1, y < -10 ? '#ffffff' : '#c9cfd5'); }
  R(0, -12, 1, 12, '#2a6f96');
  // the entrance: glass doors in the plinth's face, lit
  R(-5, -6, 4, 6, '#1d2228'); R(-4, -5, 2, 5, '#7fd3ee'); R(2, -6, 4, 6, '#1d2228'); R(3, -5, 2, 5, '#7fd3ee');
  // the ring: a magnet ring. A glowing containment track round its inner face (lit live), white armour panels
  // lit from the top left with dark seams between them, twelve gold superconducting coils wrapped round it, and a
  // graphite outer rim with vents
  const { cy, rOut, rIn } = FUS;
  for (let y = -rOut; y <= rOut; y++) for (let x = -rOut; x <= rOut; x++) {
    const d = Math.hypot(x, y);
    if (d < rIn || d > rOut) continue;
    const a = Math.atan2(y, x), light = -(x + y) / (d * 1.414), k = light > 0.55 ? 0 : light > -0.1 ? 1 : light > -0.6 ? 2 : 3;
    const u = ((a + Math.PI) / (Math.PI * 2) * 12) % 1;               // where it is between two coils, 0..1
    const tu = ((a + Math.PI) / (Math.PI * 2) * 36) % 1;               // and between two armour seams
    let col;
    if (d > rOut - 1 || d < rIn + 0.6) col = '#1d2228';                                        // outline
    else if (d < rIn + 1.8) col = '#173848';                                                    // the containment track
    else if (d < rIn + 2.6 || (d > rOut - 3 && d < rOut - 2.2)) col = '#2b3038';               // trim lines
    else if (d >= rOut - 2.2) col = tu < 0.12 ? '#1d2228' : ['#6b7684', '#4c5560', '#3a4250', '#2b3038'][k];   // graphite rim, vents
    else if (u < 0.22) col = ['#f7dd8a', '#f2c14e', '#c98f2a', '#8a6420'][k];                // a coil
    else if (u < 0.26 || u > 0.97) col = '#2b3038';                                              // the coil's edges
    else if (tu < 0.08) col = ['#a9b3bf', '#8a95a3', '#6b7684', '#4c5560'][k];                // armour seams
    else col = ['#ffffff', '#e2e7eb', '#aab3bb', '#7f8892'][k];                                 // armour
    R(x, cy + y, 1, 1, col);
  }
  // the three laser emitters: sleek graphite pods set through the ring, pointing at the middle. Finned heat sinks out
  // the back, a gold clamp collar where they pass the ring, panel seams, and a dark focusing nozzle at the tip
  // (its lens, charge ring and status light are drawn live in drawFusion)
  for (const deg of FUS.emit) {
    const a = deg * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a);
    const lightSide = Math.sign(dy - dx) || 1;     // which flank faces the light (top left)
    const r0 = FUS.tip, r1 = rOut + 9;
    for (let py = -rOut - 12; py <= rOut + 12; py++) for (let px = -rOut - 12; px <= rOut + 12; px++) {
      const r = px * dx + py * dy, w = -px * dy + py * dx;   // along the pod (out from the middle) and across it
      if (r < r0 || r > r1) continue;
      const hw = r < rIn + 1 ? 1.1 + (r - r0) * 0.45 : r <= rOut + 4 ? 3.3 : 4.4;
      if (Math.abs(w) > hw) continue;
      let col;
      if (Math.abs(w) > hw - 0.9) col = '#1d2228';                                   // its outline
      else if (r < rIn - 1) col = '#2b3038';                                           // the nozzle
      else if (r > rOut + 4) col = Math.floor(r) % 2 ? '#3a4450' : '#7c8796';         // heat-sink fins
      else if (r >= rOut - 0.5 && r <= rOut + 1.5) col = w * lightSide < 0 ? '#f2c14e' : '#c98f2a';   // clamp collar
      else if (Math.abs(w) < 0.6) col = '#6a1c1c';                                     // the energy channel down its spine
      else if (Math.abs(r - (rIn + 5)) < 0.5 || Math.abs(r - (rOut - 3)) < 0.5) col = '#8a95a3';      // panel seams
      else col = w * lightSide < -1 ? '#6b7684' : w * lightSide > 1 ? '#2a3039' : '#454e5b';       // graphite armour
      R(px, cy + py, 1, 1, col);
    }
  }
  return c;
}
function fusionGeom(b, z) {
  const [tx, ty] = toScreen(b.i % W + 0.5, ((b.i / W) | 0) + 0.5), p = z * NUKE.px;
  return { tx, ty, p, bx: tx, by: ty + 6 * p };
}
function onFusion(b, z, x, y) {
  const G = fusionGeom(b, z), p = G.p;
  return Math.hypot(x - G.bx, y - (G.by + FUS.cy * p)) < (FUS.rOut + 5) * p || Math.abs(x - G.bx) < 52 * p && y > G.by - 12 * p && y < G.by + 8 * p;
}
function fusionLoad(b) {
  if (!owner[b.i]) return 1;
  const c = game.countries[countryOf[b.i]];
  return c && c.mw && c.pw && c.pw.fusions ? clamp((c.mw.fusion || 0) / (c.pw.fusions * CFG.buildings.fusion.gen), 0, 1) : 0;
}
function drawFusion(b, z, k) {
  if (!fusionBody) fusionBody = paintFusionBody();
  const G = fusionGeom(b, z), p = G.p * k, { bx, by } = G;
  const load = fusionLoad(b), t = game.time, v = hash2(b.i % 9973, 4, 94), on = load > 0.01;
  const R = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
  const disc = (cx, cy, r, col) => {               // a filled circle in whole body pixels: stays crisp and round
    ctx.fillStyle = col;
    for (let dy = -Math.round(r); dy <= Math.round(r); dy++) { const hw = Math.round(Math.sqrt(Math.max(0, r * r - dy * dy))); ctx.fillRect(cx - hw, cy + dy, hw * 2 + 1, 1); }
  };
  const glow = (cx, cy, r, col, a) => {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  };
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = p < 1;
  ctx.save(); ctx.translate(bx, by); ctx.scale(p, p);
  ctx.drawImage(fusionBody, -NUKE.ox, -NUKE.oy);
  ctx.imageSmoothingEnabled = smooth;
  const cy = FUS.cy, pulse = on ? 0.5 + 0.5 * Math.sin(t * Math.PI * 2 / (1.6 - 0.6 * load) + v * 6) : 0;
  ctx.globalCompositeOperation = 'lighter';
  if (on) {
    // the containment track glows cyan, breathing with the sun, and three bright pulses race round it
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(90,220,255,${0.35 + 0.35 * pulse})`;
    ctx.beginPath(); ctx.arc(0.5, cy + 0.5, FUS.rIn + 1.2, 0, Math.PI * 2); ctx.stroke();
    const spin = t * (1.5 + 3 * load);
    for (let q = 0; q < 3; q++) for (let k2 = 0; k2 < 10; k2++) {
      const a = spin + q * Math.PI * 2 / 3 - k2 * 0.05;
      ctx.fillStyle = `rgba(200,250,255,${0.9 * (1 - k2 / 10)})`;
      ctx.fillRect(Math.round(Math.cos(a) * (FUS.rIn + 1.2)), Math.round(cy + Math.sin(a) * (FUS.rIn + 1.2)), 1, 1);
    }
    // the coils hum: each glows amber in turn
    for (let q = 0; q < 12; q++) {
      const a = (q + 0.11) / 12 * Math.PI * 2 - Math.PI, hum = 0.5 + 0.5 * Math.sin(t * 4 - q * 0.9);
      const rr = (FUS.rIn + FUS.rOut) / 2;
      ctx.fillStyle = `rgba(255,190,80,${(0.08 + 0.22 * hum) * (0.3 + 0.7 * load)})`;
      ctx.beginPath(); ctx.arc(0.5 + Math.cos(a) * rr, cy + 0.5 + Math.sin(a) * rr, 2, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (on) {
    // the sun's light on the pad under the ring
    ctx.save(); ctx.translate(0, -2); ctx.scale(1, 0.25); glow(0, 0, 40, '255,170,90', (0.12 + 0.12 * pulse) * load); ctx.restore();
    glow(0, cy, FUS.rIn - 1, '255,180,90', (0.3 + 0.3 * pulse) * (0.4 + 0.6 * load));
  }
  // the lasers: a red beam with a white-hot middle, each pulsing on its own beat
  FUS.emit.forEach((deg, j) => {
    const a = deg * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a), lx = dx * (FUS.tip - 0.5), ly = cy + dy * (FUS.tip - 0.5);
    const beat = Math.sin(t * 9 + j * 2.1 + v * 4), fire = on && beat > -0.3, pw = fire ? 0.95 : on ? 0.25 : 0;
    ctx.globalCompositeOperation = 'source-over';
    // status light on the heat sink: blue while it runs, slow red blink when idle
    const sx = dx * (FUS.rOut + 6), sy = cy + dy * (FUS.rOut + 6);
    R(Math.round(sx) - 0.5, Math.round(sy) - 0.5, 1, 1, on ? ((t * 2 + j) % 1 < 0.7 ? '#7fe3ff' : '#2a6f96') : ((t * 0.8 + j) % 1 < 0.3 ? '#ff4a3a' : '#5a1a14'));
    // the energy channel down the pod's spine: pulses of red light running in toward the nozzle
    if (on) {
      ctx.globalCompositeOperation = 'lighter';
      for (let r = FUS.tip + 1; r <= FUS.rOut + 4; r++) {
        const f = ((FUS.rOut + 4 - r) / 14 - t * 2.2 - j * 0.33) % 1, a2 = (0.25 + 0.75 * Math.pow(1 - ((f + 1) % 1), 3)) * (fire ? 1 : 0.5);
        ctx.fillStyle = `rgba(255,70,50,${a2})`;
        ctx.fillRect(Math.round(dx * r) - 0.5 + 0.5, Math.round(cy + dy * r) - 0.5 + 0.5, 1, 1);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    // the lens: dull red at rest, white-hot while it fires
    R(lx - 1, ly - 1, 2, 2, fire ? '#fff0ea' : on ? '#ff5a4a' : '#4a1a1a');
    if (on) {                                      // charge ring: red sparks circling the nozzle, closing in before each shot
      ctx.globalCompositeOperation = 'lighter';
      const charge = (beat + 1) / 2;
      for (let q = 0; q < 6; q++) {
        const b2 = q / 6 * Math.PI * 2 + t * 7, rr = 3.2 - charge * 1.6;
        const across = Math.cos(b2) * rr, along = 1.5 + Math.sin(b2) * 0.9;      // a ring round the nozzle's axis
        const px = lx + dx * along - dy * across, py = ly + dy * along + dx * across;
        ctx.fillStyle = `rgba(255,90,70,${0.35 + 0.55 * charge})`; ctx.fillRect(px - 0.5, py - 0.5, 1, 1);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    if (!pw) return;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(255,40,40,${0.35 * pw})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(0, cy); ctx.stroke();
    ctx.strokeStyle = `rgba(255,60,50,${0.8 * pw})`; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = `rgba(255,230,220,${pw})`; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.lineCap = 'butt';
  });
  // the sun: round, every layer on the centre, breathing with the pulse
  if (on) glow(0, cy, 13 + 3 * pulse + 2 * load, '255,140,50', 0.9);
  ctx.globalCompositeOperation = 'source-over';
  if (on) {
    for (let j = 0; j < 16; j++) {                 // flares, straight out from the centre
      const a = j / 16 * Math.PI * 2 + t * 0.4, L = 2 + hash2(j, Math.floor(t * 8), 95) * 4 + pulse * 3;
      for (let i = 0; i < L; i++) {
        const q = 9 + pulse + i;
        ctx.fillStyle = `rgba(255,${200 - i * 12},80,${Math.max(0, 0.9 - i * 0.13)})`;
        ctx.fillRect(Math.round(Math.cos(a) * q), Math.round(cy + Math.sin(a) * q), 1, 1);
      }
    }
    const r0 = 7 + 2 * load + 1.5 * pulse;
    disc(0, cy, r0 + 1, '#ffb347'); disc(0, cy, r0, '#ffd27a'); disc(0, cy, r0 - 2, '#fff1c2'); disc(0, cy, Math.max(2, r0 - 5), '#ffffff');
    for (let j = 0; j < 4; j++) {                  // boiling spots on its face
      const a = hash2(j, Math.floor(t * 6), 96) * 6.28, r = hash2(j, Math.floor(t * 6), 97) * (r0 - 3);
      R(Math.round(Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1, '#ffe08a');
    }
  } else {                                         // idle: a dull ember held in the ring
    disc(0, cy, 3, '#7a3a1a'); disc(0, cy, 1.5, '#b85a2a');
  }
  // the facility: light strips run along the platform, power climbs the conduit into the ring, the capacitor
  // drums charge in turn, and beacons blink on the corners
  ctx.globalCompositeOperation = 'lighter';
  if (on) {
    for (const [y, hw] of [[4, 54], [0, 40]]) for (let x = -hw; x < hw; x += 2) {
      const f = ((x + hw) / (hw * 2) - t * 0.5) % 1, a = 0.25 + 0.6 * Math.pow(1 - ((f + 1) % 1), 6);
      ctx.fillStyle = `rgba(90,220,255,${a})`; ctx.fillRect(x, y, 2, 1);
    }
    for (let y = -12; y < 0; y++) {
      const f = ((-y) / 12 + t * 1.6) % 1;
      ctx.fillStyle = `rgba(120,235,255,${0.3 + 0.7 * Math.pow(f, 4)})`; ctx.fillRect(0, y, 1, 1);
    }
    for (const x0 of [-52, 30]) for (let k = 0; k < 3; k++) {
      const lvl = (t * 0.7 + k * 0.33 + (x0 < 0 ? 0 : 0.5)) % 1;
      ctx.fillStyle = `rgba(90,220,255,${0.35 + 0.5 * lvl})`;
      ctx.fillRect(x0 + 4 + k * 6, -30, 3, 1); if (lvl > 0.5) ctx.fillRect(x0 + 4 + k * 6, -27, 3, 1);
    }
    ctx.fillStyle = 'rgba(90,200,240,0.18)'; ctx.fillRect(-50, -19, 18, 4); ctx.fillRect(32, -19, 18, 4);   // lit windows
  }
  ctx.globalCompositeOperation = 'source-over';
  for (const [lx, ph] of [[-52, 0], [53, 0.5]]) {  // beacons on the platform's corners
    const lit = (t * 0.9 + v + ph) % 1 < 0.5;
    R(lx - 1, -16, 2, 2, lit ? (on ? '#7fe3ff' : '#ff4a3a') : (on ? '#1d4f66' : '#5a1a14'));
  }
  ctx.restore();
}
const nukeSea = new WeakMap();   // per plant: which way the open sea is, and the nearest water tile
function nukeSeaOf(b) {
  let s = nukeSea.get(b);
  if (s) return s;
  const x = b.i % W, y = (b.i / W) | 0;
  let vx = 0, vy = 0, best = 1e9, wx = x + 1, wy = y;
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    if ((!dx && !dy) || !inb(x + dx, y + dy) || biome[idx(x + dx, y + dy)] !== OCEAN) continue;
    const d = Math.hypot(dx, dy); vx += dx / (d * d); vy += dy / (d * d);
    if (d < best) { best = d; wx = x + dx; wy = y + dy; }
  }
  const L = Math.hypot(vx, vy);
  s = L ? { vx: vx / L, vy: vy / L, wx, wy } : { vx: 1, vy: 0, wx, wy };
  nukeSea.set(b, s);
  return s;
}
// how hard it's working, 0..1 (an AI nation's plant just always runs)
function nukeLoad(b) {
  if (!owner[b.i]) return 1;
  const c = game.countries[countryOf[b.i]];
  return c && c.mw && c.pw && c.pw.nukes ? clamp((c.mw.nuke || 0) / (c.pw.nukes * CFG.buildings.nuclear.gen), 0, 1) : 0;
}
// where it all goes on screen: the plant's tile (pump house), the sea's way, the mirror, body pixel size, and the
// body's ground centre, placed so the reactor's front sits a little inland of the pump house (further when the sea
// is up the screen, so the dome doesn't hide the pump house)
function nukeGeom(b, z) {
  if (onMoon(b.i)) {
    const [tx, ty] = toScreen(b.i % W + 0.5, ((b.i / W) | 0) + 0.5), p = z * NUKE.px;
    return { moon: true, tx, ty, dx: 0, dy: 1, flip: 1, p, bx: tx, by: ty + 6 * p };
  }
  const S = nukeSeaOf(b), x = b.i % W + 0.5, y = ((b.i / W) | 0) + 0.5;
  const [tx, ty] = toScreen(x, y), [ax, ay] = toScreen(x + S.vx, y + S.vy);
  const L = Math.hypot(ax - tx, ay - ty) || 1, dx = (ax - tx) / L, dy = (ay - ty) / L;
  const flip = dx < -0.2 ? -1 : 1, p = z * NUKE.px, gap = (0.7 + 0.9 * Math.max(0, -dy)) * z;
  return { S, tx, ty, dx, dy, flip, p, bx: tx - dx * gap - 38 * flip * p, by: ty - dy * gap - 4 * p };
}
// is screen point (x, y) on the plant as drawn?
function onNuke(b, z, x, y) {
  const G = nukeGeom(b, z), p = G.p;
  return Math.abs(x - G.bx) < 48 * p && y > G.by - 62 * p && y < G.by + 8 * p || Math.hypot(x - G.tx, y - G.ty) < Math.max(8, 8 * p);
}
function drawNuclear(b, z, k) {
  if (onMoon(b.i)) return drawMoonNuclear(b, z, k);
  if (!nukeBody) nukeBody = paintNukeBody();
  const G = nukeGeom(b, z), { S, tx, ty, dx, dy, flip, bx, by } = G, p = G.p * k;
  const load = nukeLoad(b), t = game.time, v = hash2(b.i % 9973, 3, 91), on = load > 0.01;
  const [mx, my] = toScreen(S.wx + 0.5, S.wy + 0.5);   // the pipe mouth, out in the water
  const R = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
  const body = () => {
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = p < 1;
    ctx.save(); ctx.translate(bx, by); ctx.scale(p * flip, p);
    ctx.drawImage(nukeBody, -NUKE.ox, -NUKE.oy);
    ctx.imageSmoothingEnabled = smooth;
    // the reactor's band: a cold teal at rest, a bright pulsing glow at work
    if (on) {
      const a = (0.35 + 0.6 * load) * (0.75 + 0.25 * Math.sin(t * 2.6 + v * 6));
      ctx.fillStyle = `rgba(111,243,255,${0.16 * a})`;
      ctx.beginPath(); ctx.ellipse(28, -7, 19, 6, 0, 0, Math.PI * 2); ctx.fill();
      R(15, -8, 27, 2, `rgba(140,248,255,${a})`);
    }
    // the wall fans, spinning with the turbines
    const spin = t * (0.6 + 9 * load) + v * 6;
    for (const [fx, ph] of [[-9, 0], [1, 1.1]]) {
      for (let j = 0; j < 3; j++) {
        const a = (on ? spin : v * 6) + ph + j * Math.PI * 2 / 3;
        for (let s = 1; s <= 3; s++) R(fx + Math.cos(a) * s - 0.6, Math.sin(a) * s - 0.6, 1.2, 1.2, '#aab3bb');
      }
      R(fx - 0.5, -0.5, 1, 1, '#e2e7eb');
    }
    // warning lamps on the dome and the stack, blinking out of step
    for (const [lx, ly, ph] of [[28, -26, 0], [45.5, -69, 0.5]]) {
      if ((t * 0.9 + v + ph) % 1 < 0.5) {
        ctx.fillStyle = 'rgba(255,74,58,0.3)'; ctx.beginPath(); ctx.arc(lx, ly, 3, 0, Math.PI * 2); ctx.fill();
        R(lx - 1, ly - 1, 2, 2, '#ff4a3a');
      } else R(lx - 1, ly - 1, 2, 2, '#5a1a14');
    }
    ctx.restore();
  };
  // two pipes from the reactor to the pump house and on into the sea: cold water in, warm water out
  const pipes = () => {
    const sx = bx + 41 * flip * p, sy = by + 3 * p, pts = [[sx, sy], [tx, ty], [mx, my]];
    for (const [off, col, dir] of [[-1.6, '#7fd6ff', 1], [1.6, '#ffb36b', -1]]) {
      const nx = -dy * off * p, ny = dx * off * p;
      ctx.beginPath();
      pts.forEach(([px, py], j) => j ? ctx.lineTo(px + nx, py + ny) : ctx.moveTo(px + nx, py + ny));
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.lineWidth = 3.2 * p; ctx.strokeStyle = '#2b3038'; ctx.stroke();
      ctx.lineWidth = 2 * p; ctx.strokeStyle = '#8d96a0'; ctx.stroke();
      if (on) {
        ctx.setLineDash([1.6 * p, 3.4 * p]); ctx.lineDashOffset = dir * t * 10 * p * (0.3 + load);
        ctx.lineWidth = 1.1 * p; ctx.strokeStyle = col; ctx.stroke();
        ctx.setLineDash([]); ctx.lineDashOffset = 0;
      }
      ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
    }
  };
  // at the mouth: an intake grate, ripples rolling out, pale streaks of warm water drifting off to sea
  const water = () => {
    ctx.save(); ctx.translate(mx, my); ctx.scale(p, p);
    if (on) {
      for (let j = 0; j < 3; j++) {
        const f = (t * 0.5 + j / 3 + v) % 1, r = 3 + f * 12;
        ctx.strokeStyle = `rgba(210,238,255,${0.5 * (1 - f) * (0.4 + 0.6 * load)})`; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.55, 0, 0, Math.PI * 2); ctx.stroke();
      }
      for (let j = 0; j < 7; j++) {
        const f = (t * 0.3 + j / 7 + v * 3) % 1, d = 4 + f * 24, side = (hash2(j, 7, 92) - 0.5) * 12 * (0.3 + f), s = 1.5 + f * 2.5;
        R(dx * d - dy * side - s / 2, dy * d + dx * side - s * 0.3, s, s * 0.6, `rgba(190,240,255,${0.55 * (1 - f) * load})`);
      }
    }
    R(-3, -2, 6, 4, '#1d232a'); R(-2, -1, 1, 2, '#6b747d'); R(0, -1, 1, 2, '#6b747d'); R(2, -1, 1, 2, '#6b747d');
    ctx.restore();
  };
  const pump = () => {
    ctx.save(); ctx.translate(tx, ty); ctx.scale(p, p);
    R(-7, -6, 14, 10, '#2b3038'); R(-6, -5, 12, 8, '#b8c0c8'); R(-6, -5, 12, 2, '#d5dade');
    R(-7, -8, 14, 3, '#2f6fa8'); R(-7, -8, 14, 1, '#5b9bd0'); R(-2, -1, 4, 4, '#353c44');
    ctx.restore();
  };
  // steam off the towers: fat white billows that swell, grey and drift off downwind. A cloud hangs over a busy plant.
  const steam = () => {
    if (!on) return;
    ctx.save(); ctx.translate(bx, by); ctx.scale(p, p);
    const n = 5 + Math.round(load * 8), a0 = 0.45 + 0.45 * load;
    if (load > 0.4) {
      ctx.fillStyle = `rgba(232,236,240,${0.16 * load})`;
      ctx.beginPath(); ctx.ellipse(-6 * flip + 22, -96, 38, 11, 0, 0, Math.PI * 2); ctx.fill();
    }
    for (const [cx0, top, w0, sd] of [[-8, -56, 9, 1], [-32, -52, 10, 2]]) {
      const cx = cx0 * flip;
      for (let j = 0; j < n; j++) {
        const f = (t * 0.16 + v * 5 + sd * 0.37 + j / n) % 1, s = w0 * (1.1 + f * 2.2) * (0.6 + 0.4 * load);
        const px = cx + Math.sin(f * 4 + j * 1.7 + sd) * 2.5 + f * f * 34, py = top - 2 - f * 46;
        const a = a0 * Math.pow(1 - f, 0.9) * Math.min(1, f * 7), sh = Math.round(246 - f * 44);
        ctx.fillStyle = `rgba(${sh},${sh + 2},${sh + 6},${a})`;
        ctx.fillRect(px - s / 2, py - s / 2, s, s * 0.8);
        ctx.fillStyle = `rgba(${sh},${sh + 2},${sh + 6},${a * 0.75})`;
        ctx.fillRect(px - s * 0.95, py - s * 0.05, s * 0.6, s * 0.55);
        ctx.fillRect(px + s * 0.25, py - s * 0.7, s * 0.6, s * 0.55);
      }
    }
    for (let j = 0; j < 3; j++) {                  // the turbine hall's roof vents breathe a little too
      const f = (t * 0.4 + v * 2 + j / 3) % 1, s = 2 + f * 4;
      ctx.fillStyle = `rgba(240,242,245,${0.5 * (1 - f) * load})`;
      ctx.fillRect(4 * flip + Math.sin(f * 5 + j) - s / 2 + f * 6, -15 - f * 14 - s / 2, s, s);
    }
    ctx.restore();
  };
  if (dy < -0.3) { water(); pipes(); pump(); body(); }   // the sea behind the plant (up the screen): pipes first
  else { body(); water(); pipes(); pump(); }
  steam();
}
// Mining rigs and ice drills at work, drawn over their sprite in its own 32x32 pixels: a steel hammer block hauled
// up the derrick and dropped onto the drill string. Each blow jolts the machine, throws sparks and a ring of dust
// off the base and kicks chunks out onto the pile, while a diesel stack on the side puffs sooty exhaust and
// coughs a fat cloud on every stroke. The lamp up top blinks while it runs, and glows red when it has no power.
const DRILL_ANIM = {
  rig:   { top: 6, bot: 18, base: 24, lamp: [14, 2, 4, 3], on: '#ffe066', off: '#9a7414', stack: [4, 15, 9], period: 0.85 },
  drill: { top: 5, bot: 15, base: 19, lamp: [14, 1, 4, 3], on: '#8fe0ff', off: '#2a6f96', stack: [25, 9, 10], period: 1.0 },
};
const CHIP = { forest: ['#a0683e', '#d9a066'], stone: ['#9aa1a8', '#d6dade'], iron: ['#b4613d', '#ef9a6a'], ice: ['#d8eef8', '#ffffff'] };
function drillEffort(b) {
  if (b.type === 'rig') return effortOf(b);
  const c = owner[b.i] ? game.countries[countryOf[b.i]] : null;   // an ice drill runs while its network fills a pad
  const net = c && pipeNetOf(b.i);
  return !c ? 1 : net && net.flow > 0 ? (c.sat ?? 1) : 0;
}
// where the hammer is in its stroke: 0..1 up the derrick, and how far past the blow we are (-1: not just after one)
function drillStroke(b) {
  const A = DRILL_ANIM[b.type], e = drillEffort(b);
  if (e <= 0) return { e, lift: 0, after: -1 };
  const q = (game.time / (A.period / Math.max(0.35, e)) + hash2(b.i % 9973, 5, 81)) % 1;
  const lift = q < 0.72 ? Math.sin(q / 0.72 * Math.PI / 2) : q < 0.8 ? 1 - (q - 0.72) / 0.08 : 0;   // haul up slow, drop fast
  return { e, lift, after: q >= 0.8 ? (q - 0.8) / 0.2 : -1 };
}
// the jolt when the hammer lands, in tiles (the sprite is drawn this far lower)
const drillJolt = b => { const s = DRILL_ANIM[b.type] && drillStroke(b); return s && s.after >= 0 && s.after < 0.12 ? 0.035 : 0; };   // about one sprite pixel
function drawDrill(b, z) {
  const A = DRILL_ANIM[b.type], x = b.i % W, y = (b.i / W) | 0, size = z * 1.25, p = size / 32, v = hash2(x, y, 82);
  const { e, lift, after } = drillStroke(b), [sx, sy] = toScreen(x + 0.5, y + 0.5);
  const kind = b.type === 'drill' ? 'ice' : b.work ? ['iron', 'stone', 'forest'].reduce((m, k) => b.work[k] > (b.work[m] || 0) ? k : m, 'iron') : 'stone';
  const [chipD, chipL] = CHIP[kind];
  ctx.save();
  ctx.translate(sx - size / 2, sy - size / 2 + drillJolt(b, z) * z); ctx.scale(p, p);   // now in sprite pixels
  const R = (x2, y2, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x2, y2, w, h); };
  // exhaust stack
  const [kx, ky, kh] = A.stack;
  R(kx - 0.5, ky - 0.5, 3, kh + 1, '#1c2028'); R(kx, ky, 2, kh, '#4a515c'); R(kx, ky, 1, kh, '#6b7480'); R(kx - 0.5, ky - 1, 3, 1.2, '#2b3038');
  // hammer block, riding the drill string
  const hy = A.bot - (A.bot - A.top) * lift;
  R(13, hy - 0.5, 6, 4, '#1c2028'); R(13.5, hy, 5, 3, '#8d96a0'); R(13.5, hy, 5, 1, '#c9ced6'); R(17.5, hy, 1, 3, '#5f6b7d');
  // lamp: blinking amber/blue while it works, red when it's stopped for want of power
  const [lx, ly, lw, lh] = A.lamp, c = owner[b.i] ? game.countries[countryOf[b.i]] : null;
  const noPower = c && (c.sat ?? 1) < 0.05, blink = Math.floor(game.time * 2.2 + v * 4) % 2 === 0;
  const lamp = noPower ? (blink ? '#ff5a4a' : '#7a1f18') : e > 0 && blink ? A.on : A.off;
  if (e > 0 && blink || noPower && blink) {
    ctx.fillStyle = noPower ? 'rgba(255,90,74,0.28)' : A.on + '44';
    ctx.beginPath(); ctx.arc(lx + lw / 2, ly + lh / 2, 4.5, 0, Math.PI * 2); ctx.fill();
  }
  R(lx, ly, lw, lh, lamp);
  if (after >= 0) {
    const cx = 16, cy = A.base, k = after;
    if (k < 0.3) {                                               // sparks off the blow
      ctx.globalAlpha = 1 - k / 0.3;
      for (let j = 0; j < 6; j++) {
        const a = -Math.PI * (0.1 + 0.8 * hash2(j, Math.floor(game.time * 3), 83)), r = 2 + k * 14;
        R(cx + Math.cos(a) * r - 0.5, cy - 1 + Math.sin(a) * r * 0.7 - 0.5, 1, 1, j % 2 ? '#ffd166' : '#fff4c2');
      }
    }
    ctx.globalAlpha = 1;
    for (let j = 0; j < 8; j++) {                                // a ring of dust rolling out along the ground
      const side = j % 2 ? 1 : -1, r = 3 + k * (10 + (j >> 1) * 2.5), s = 2 + k * 4;
      ctx.fillStyle = `rgba(150,128,100,${0.6 * (1 - k)})`;
      ctx.fillRect(cx + side * r - s / 2, cy + 1 - k * 3 - (j >> 1) * 0.8 - s / 2, s, s);
    }
    for (let j = 0; j < 3; j++) {                                // chunks hopping out onto the pile
      const tx = b.type === 'rig' ? 25.5 : j % 2 ? 29.5 : 2, ty = b.type === 'rig' ? 20.5 : A.base + 6;
      const sx2 = cx + (tx - cx) * k, sy2 = cy - 1 + (ty - cy + 1) * k - Math.sin(k * Math.PI) * (6 + j * 2);
      R(sx2 - 0.75 + j * 0.6, sy2 - 0.75, 1.5, 1.5, j === 1 ? chipL : chipD);
    }
  }
  ctx.restore();
  // exhaust: sooty diesel puffs, thicker with load, and a fat cough right after each blow
  if (e <= 0) return;
  const ox = sx - size / 2 + (kx + 1) * p, oy = sy - size / 2 + (ky - 1) * p, u = Math.max(1.5, p * 1.6), n = 4 + Math.round(e * 4);
  for (let k = 0; k < n; k++) {
    const f = (game.time * 0.5 + v * 3 + k / n) % 1, s = u * (1 + f * 3.4);
    const r = Math.round(30 + f * 85), g = Math.round(28 + f * 78), bl = Math.round(26 + f * 70);
    const a = (0.65 + 0.3 * e) * Math.pow(1 - f, 0.6) * Math.min(1, f * 8);
    const px2 = ox + Math.sin(f * 6 + v * 9 + k) * u + f * f * size * 0.5, py2 = oy - f * size * 0.9;
    ctx.fillStyle = `rgba(${r},${g},${bl},${a})`; ctx.fillRect(px2 - s / 2, py2 - s / 2, s, s);
    ctx.fillStyle = `rgba(${r},${g},${bl},${a * 0.65})`; ctx.fillRect(px2 - s * 0.9, py2 - s * 0.1, s * 0.55, s * 0.55);
  }
  if (after >= 0 && after < 0.7) {                               // the cough
    const k = after / 0.7, s = u * (2.2 + k * 4);
    ctx.fillStyle = `rgba(24,22,20,${0.75 * (1 - k)})`;
    ctx.fillRect(ox - s / 2 + k * u * 2, oy - k * size * 0.3 - s / 2, s, s);
    ctx.fillRect(ox - s * 0.9 + k * u * 2, oy - k * size * 0.3 - s * 0.1, s * 0.6, s * 0.6);
  }
}
// Zoomed out, a settlement is drawn as what it is: a cluster of little coloured blocks, one per house, in the same
// spots as its houses up close. Red roofs for houses, blue for apartments, pale grey for city blocks, and a bright
// block at the centre. A hamlet is a few specks; a city is a patch you can't miss. No icons to cover the map.
// roof and wall colour for each look, as its sprite
const PIXEL = {
  house: ['#d9694a', '#e8d3a8'], houseB: ['#6f97c4', '#a0683e'], houseC: ['#a8744e', '#d9c7a0'], houseD: ['#e0a93a', '#e8d3a8'],
  house2: ['#6f97c4', '#f0e2c0'], house2B: ['#a8744e', '#f0d9a8'], house2C: ['#d9694a', '#cfe3ff'],
  house3: ['#a3b4c6', '#5f6b7d'], house3B: ['#c2d0de', '#3f4857'], house3C: ['#679a5e', '#a0543c'],
  moonHouse: ['#d8d4cb', '#86817a'], moonHouseB: ['#d8d4cb', '#86817a'], moonHouseC: ['#d8d4cb', '#86817a'],
  moonHouse2: ['#d8d4cb', '#9a958b'], moonHouse2B: ['#d8d4cb', '#86817a'], moonHouse3: ['#7fb0cb', '#44708c'], moonHouse3B: ['#7fb0cb', '#44708c'],
};
// ---------- the far layer ----------
// Zoomed out, the towns are thousands of little houses, and building that picture every frame was most of a
// frame's work. So it's drawn into an off-screen picture a margin bigger than the screen, together with what else
// sits still out there (the middle view's building squares, the map's port, station and pad markers), and each
// frame only places that picture, moved and scaled to follow the camera. It's redrawn when the zoom settles at a
// new level, when the view slides past its margin, when the camera turns, or when a building comes or goes or a
// town grows. The settlements' own centre pixels (red while under fire) are drawn fresh on top every frame.
const FAR_MARK = 1.5;                             // below this zoom a port, station or pad is a few pixels, not an icon
// A city's levels of detail, by zoom (screen pixels per tile):
//   below 0.15         nothing: from orbit the disk is only a few pixels
//   0.15 to TOWN_DOT   one small dot in a dark shade of its country's colour: the territories are what stand out
//   TOWN_DOT to city   a pixel per house, and a pale centre pixel (the far layer: drawn once, then moved)
//   cityZoom and up    the houses' own sprites
const TOWN_DOT_BELOW = 2.5;
const FARL = { c: null, z: 0, rot: 0, tier: -1, sig: 0, dpr: 0, cw: 0, ch: 0, M: 0, ax: 0, ay: 0, at: 0, miss: false,
  tsig: 0, tAt: -1e9, zSeen: 0, zAt: 0 };
// house pixel size, its dark edge, and a settlement's centre pixel at zoom z
const housePx = z => Math.max(z * 0.82, 1.7);
// the far layer's contents, into g in screen coordinates: everything up to m pixels past the screen's edges.
// Returns true if an icon wasn't loaded yet (so it's redrawn shortly).
const farTier = z => (z >= CFG.cityZoom ? 2 : z >= FAR_MARK ? 1 : 0);
// a building in the middle view, into g: its real look at its real size, just smaller (the big plants their bodies,
// without the animation). True when drawn; false when its picture hasn't loaded yet; null when it has none.
function farSprite(g, b, z) {
  if (b.type === 'nuclear' || b.type === 'fusion') {
    if (onMoon(b.i)) return null;
    const nuke = b.type === 'nuclear', body = nuke ? nukeBody || (nukeBody = paintNukeBody()) : fusionBody || (fusionBody = paintFusionBody());
    const G = nuke ? nukeGeom(b, z) : fusionGeom(b, z), f = nuke ? G.flip : 1;
    g.save(); g.imageSmoothingEnabled = true; g.translate(G.bx, G.by); g.scale(G.p * f, G.p); g.drawImage(body, -NUKE.ox, -NUKE.oy); g.restore();
    return true;
  }
  const name = b.type === 'pad' && RAS.padDeck ? 'pad' : skinOf(b.type, b.i), ras = RAS[name];
  if (!ras) return SHAPES[name] ? false : null;
  const S = b.type === 'pad' ? z * 4 : Math.max(z * spriteTiles(b.type), 12), [sx, sy] = toScreen(...tileCenter(b.i));   // (never so small it can't be made out)
  g.save(); g.imageSmoothingEnabled = true; g.drawImage(ras[S * dpr > 44 ? 0 : 1], sx - S / 2, sy - S / 2, S, S); g.restore();
  return true;
}
function paintFar(g, z, m, tier, moon = false) {
  const zc = z * cam.cos, zs = z * cam.sin, hw = cw / 2, hh = ch / 2, ox = cam.x - 0.5, oy = cam.y - 0.5;   // toScreen, inlined
  const off = (sx, sy, r) => sx < -m - r || sy < -m - r || sx > cw + m + r || sy > ch + m + r;
  let miss = false;
  if (tier === 2) {                                // middle view: each building as its own sprite, shrunk (a square until it loads)
    const sq = {};
    for (const b of game.buildings) {
      if (b.type === 'settlement' || onMoon(b.i) !== moon) continue;
      const [sx, sy] = toScreen(b.i % W, (b.i / W) | 0);
      if (off(sx, sy, z * 4)) continue;
      const drawn = farSprite(g, b, z);
      if (drawn) continue;
      if (drawn === false) miss = true;
      if (b.type === 'nuclear' || b.type === 'fusion') { (sq[b.type] || (sq[b.type] = new Path2D())).rect(sx - z * 0.6, sy - z * 0.6, z * 2.2, z * 2.2); continue; }   // a landmark: bigger
      (sq[b.type] || (sq[b.type] = new Path2D())).rect(sx + z * 0.12, sy + z * 0.12, z * 0.76, z * 0.76);
    }
    for (const t in sq) { g.fillStyle = BLD_COLOR[t]; g.fill(sq[t]); }
  } else {                                         // map view: stations, ports and pads
    const edge = new Path2D(), core = {};
    for (const b of game.buildings) {
      if (b.type !== 'station' && b.type !== 'port' && b.type !== 'pad' || onMoon(b.i) !== moon) continue;
      const [sx, sy] = toScreen(...tileCenter(b.i));
      if (off(sx, sy, 10)) continue;
      if (tier === 0) {                            // far out: a dark square with a dot of its colour
        edge.rect(sx - 3.5, sy - 3.5, 7, 7);
        (core[b.type] || (core[b.type] = new Path2D())).rect(sx - 2, sy - 2, 4, 4);
        continue;
      }
      g.beginPath(); g.arc(sx, sy, 8, 0, Math.PI * 2); g.fillStyle = 'rgba(20,26,37,0.85)'; g.fill();
      if (SPR[b.type].complete) g.drawImage(SPR[b.type], sx - 8, sy - 8, 16, 16); else miss = true;
    }
    g.fillStyle = 'rgba(20,26,37,0.9)'; g.fill(edge);
    for (const t in core) { g.fillStyle = BLD_COLOR[t]; g.fill(core[t]); }
  }
  if (z < 0.15) return miss;                       // from orbit the whole disk is only a few pixels
  if (z < TOWN_DOT_BELOW) return miss;             // far out a town is a dot, drawn fresh each frame (drawTownCentres)
  // Every house goes into one shape per colour, filled once at the end: a handful of fills instead of
  // two rectangles and two colour changes per house.
  const px = housePx(z), edge = px >= 4 ? 1 : 0.5, edges = new Path2D(), fills = {};
  const fill = c => fills[c] || (fills[c] = new Path2D());
  for (const b of game.buildings) {
    if (b.type !== 'settlement' || onMoon(b.i) !== moon) continue;
    const dx = b.i % W - ox, dy = ((b.i / W) | 0) - oy;
    if (!moon && off(dx * zc - dy * zs + hw, dx * zs + dy * zc + hh, 60)) continue;
    for (const h of sprawlOf(b)) {                 // a house: its roof on top, its wall below
      let sx, sy;
      if (moon) { [sx, sy] = toScreen(h.x + 0.5, h.y + 0.5); sx -= px / 2; sy -= px / 2; }
      else { const ex = h.x - ox, ey = h.y - oy; sx = ex * zc - ey * zs + hw - px / 2; sy = ex * zs + ey * zc + hh - px / 2; }
      const c = h.c || (h.c = PIXEL[lookOf(h)]), r = Math.round(px * 0.45);
      edges.rect(sx - edge, sy - edge, px + edge * 2, px + edge * 2);
      fill(c[0]).rect(sx, sy, px, r); fill(c[1]).rect(sx, sy + r, px, px - r);
    }
  }
  g.fillStyle = 'rgba(20,26,37,0.85)'; g.fill(edges);
  for (const c in fills) { g.fillStyle = c; g.fill(fills[c]); }
  return miss;
}
// what the far layer shows: which buildings stand where (checked every frame: a new building shows at once)...
function farSig() {
  let h = game.buildings.length;
  for (const b of game.buildings) h = (Math.imul(h, 31) + b.i * 13 + b.type.length * 7 + b.type.charCodeAt(0)) | 0;
  return h;
}
// ...and how big each town has grown (a few times a second)
function townSig() {
  let h = 0;
  for (const b of game.buildings) if (b.type === 'settlement') { sprawlOf(b); h = (Math.imul(h, 31) + b._n * 5 + b._lvl) | 0; }
  return h;
}
function drawFar(z) {
  const now = performance.now(), rot = cam.rot || 0, tier = farTier(z);
  if (z !== FARL.zSeen) { FARL.zSeen = z; FARL.zAt = now; }
  if (now - FARL.tAt > 300) { FARL.tsig = townSig(); FARL.tAt = now; }
  const sig = (Math.imul(farSig(), 7) + FARL.tsig) | 0;
  let r = z / FARL.z, px = 0, py = 0;
  let ok = FARL.c && FARL.dpr === dpr && FARL.cw === cw && FARL.ch === ch && FARL.rot === rot && FARL.tier === tier
    && (FARL.sig === sig || now - FARL.at < 250)   // (with a lot being built, at most four redraws a second)
    && !(FARL.miss && now - FARL.at > 250)
    && !(r !== 1 && now - FARL.zAt > 120);         // the zoom has settled at a new level: redraw it sharp
  if (ok) {                                        // (mid-zoom the picture is stretched, until the zoom stops)
    [px, py] = toScreenRaw(FARL.ax, FARL.ay);
    const w = FARL.c.width / dpr * r, h = FARL.c.height / dpr * r;
    ok = r > 0.4 && r < 2 && px <= 0.5 && py <= 0.5 && px + w >= cw - 0.5 && py + h >= ch - 0.5;
  }
  if (!ok) {
    const M = Math.round(Math.max(cw, ch) * 0.25), w = Math.ceil((cw + 2 * M) * dpr), h = Math.ceil((ch + 2 * M) * dpr);
    if (!FARL.c) FARL.c = document.createElement('canvas');
    const g = FARL.c.getContext('2d');
    if (FARL.c.width !== w || FARL.c.height !== h) { FARL.c.width = w; FARL.c.height = h; }
    else { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); }
    g.setTransform(dpr, 0, 0, dpr, M * dpr, M * dpr);
    FARL.miss = paintFar(g, z, M, tier);
    [FARL.ax, FARL.ay] = toWorldRaw(-M, -M);
    Object.assign(FARL, { z, rot, tier, sig, dpr, cw, ch, M, at: now });
    r = 1; px = -M; py = -M;
  }
  const smooth = ctx.imageSmoothingEnabled;
  if (r === 1) { px = Math.round(px * dpr) / dpr; py = Math.round(py * dpr) / dpr; ctx.imageSmoothingEnabled = false; }   // pixel for pixel
  ctx.drawImage(FARL.c, px, py, FARL.c.width / dpr * r, FARL.c.height / dpr * r);
  ctx.imageSmoothingEnabled = smooth;
  drawTownCentres(z);
}
// a town's dot far out: its country's colour, darkened, so it sits quietly on its own territory
function townDotCol(i) {
  const c = owner[i] ? playerCol(owner[i] - 1) : aiOf[i] ? game.nations[aiOf[i] - 1].col : [110, 110, 110];
  return `rgb(${(c[0] * 0.4) | 0},${(c[1] * 0.4) | 0},${(c[2] * 0.4) | 0})`;
}
// Each settlement on top of the far layer. Far out: a small dot (a little bigger for bigger cities), red and
// blinking while it's being shelled. Closer: its centre pixel on top of its houses, pale gold or red.
// Everyone's missile and nuclear silos, zoomed out: a small dark disc ringed in the owner's colour, with a rocket
// (missile silo) or the radiation sign (nuclear silo). From the zoom where the buildings stop showing their own
// pictures down to about when most of the world is on screen; then they fade, gone by SILO_ICON.gone, so the whole
// world isn't covered in them. Screen-only.
const SILO_ICON = { gone: 0.85, full: 1.35, merge: 26 };   // merge: silos closer than this many pixels share an icon
function siloSymMissile(g, r) {                    // a rocket pointing up: white body, red nose and fins, a flame
  g.save(); g.scale(r / 10, r / 10);
  g.fillStyle = '#f4f6f8'; g.strokeStyle = '#1b1f26'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(0, -8.5); g.quadraticCurveTo(3, -5, 2.6, 1); g.lineTo(2.6, 5); g.lineTo(-2.6, 5); g.lineTo(-2.6, 1); g.quadraticCurveTo(-3, -5, 0, -8.5); g.fill(); g.stroke();
  g.fillStyle = '#d64045'; g.beginPath(); g.moveTo(0, -8.5); g.quadraticCurveTo(1.9, -6.6, 2.2, -4.6); g.lineTo(-2.2, -4.6); g.quadraticCurveTo(-1.9, -6.6, 0, -8.5); g.fill();
  g.beginPath(); g.moveTo(2.6, 1.5); g.lineTo(5.5, 6.5); g.lineTo(2.6, 5); g.closePath(); g.moveTo(-2.6, 1.5); g.lineTo(-5.5, 6.5); g.lineTo(-2.6, 5); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#ffb347'; g.beginPath(); g.moveTo(-1.6, 5.4); g.lineTo(0, 8.8); g.lineTo(1.6, 5.4); g.fill();
  g.restore();
}
function siloSymNuke(g, r) {                       // the radiation sign, black on yellow
  g.fillStyle = '#f2c14e'; g.beginPath(); g.arc(0, 0, r * 0.86, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#1d2126'; const R = r * 0.78, a = R * 0.22;
  for (let k = 0; k < 3; k++) {
    const t0 = -Math.PI / 2 + k * 2 * Math.PI / 3 - Math.PI / 6, t1 = t0 + Math.PI / 3;
    g.beginPath(); g.arc(0, 0, R, t0, t1); g.arc(0, 0, a * 1.35, t1, t0, true); g.fill();
  }
  g.beginPath(); g.arc(0, 0, a, 0, Math.PI * 2); g.fill();
}
// Players build silos in clumps, so silos of one owner and one kind that sit close together on screen share one
// icon with a count in its corner. Grouped in tiles (radius SILO_ICON.merge pixels at this zoom), so turning or
// sliding the view changes nothing; the groups are worked out again only when the zoom moves by about a tenth,
// a silo comes, goes or changes hands, or every couple of seconds.
const SILO_GROUPS = { zb: NaN, sig: 0, at: -1e9, list: [] };
function siloGroups(z) {
  const G = SILO_GROUPS, zb = Math.round(Math.log(z) / Math.log(1.1)), now = performance.now();
  let sig = 0;
  const silos = [];
  for (const b of game.buildings) {
    if (b.type !== 'silo' && b.type !== 'nuke') continue;
    const who = owner[b.i] ? owner[b.i] : aiOf[b.i] ? -aiOf[b.i] : 0;
    if (!who) continue;
    silos.push({ b, who });
    sig = (Math.imul(sig, 31) + b.i * 7 + who * 13 + b.type.length) | 0;
  }
  if (zb === G.zb && sig === G.sig && now - G.at < 2000) return G.list;
  const R = SILO_ICON.merge / Math.pow(1.1, zb), R2 = R * R, list = [];
  for (const { b, who } of silos) {
    const [x, y] = tileCenter(b.i);
    let g = null;
    for (const o of list) if (o.who === who && o.type === b.type && (o.x - x) ** 2 + (o.y - y) ** 2 <= R2) { g = o; break; }
    if (g) { g.sx += x; g.sy += y; g.n++; g.x = g.sx / g.n; g.y = g.sy / g.n; }
    else list.push({ who, type: b.type, x, y, sx: x, sy: y, n: 1 });
  }
  // an owner's missile group and nuke group on the same spot: pushed apart so both icons show
  for (const m of list) if (m.type === 'silo') for (const k of list) {
    if (k.type !== 'nuke' || k.who !== m.who) continue;
    let dx = k.x - m.x, dy = k.y - m.y, d = Math.hypot(dx, dy);
    if (d >= R * 0.9) continue;
    if (d < 1e-6) { dx = 1; dy = 0; d = 1; }
    const push = (R * 0.9 - d) / 2 / d;
    k.x += dx * push; k.y += dy * push; m.x -= dx * push; m.y -= dy * push;
  }
  G.zb = zb; G.sig = sig; G.at = now; G.list = list;
  return list;
}
function drawSiloIcons(z) {
  const A = SILO_ICON, alpha = clamp((z - A.gone) / (A.full - A.gone), 0, 1);
  if (alpha <= 0) return;
  const s = 9 + clamp((z - A.full) / (CFG.cityZoom - A.full), 0, 1) * 3;   // a little bigger as you come in
  ctx.save(); ctx.globalAlpha = alpha;
  for (const g of siloGroups(z)) {
    const c = g.who > 0 ? playerCol(g.who - 1) : game.nations[-g.who - 1]?.col;
    if (!c) continue;
    const [sx, sy] = toScreen(g.x, g.y);
    if (sx < -2 * s || sy < -2 * s || sx > cw + 2 * s || sy > ch + 2 * s) continue;
    ctx.save(); ctx.translate(sx, sy);
    ctx.fillStyle = 'rgba(12,16,24,0.92)'; ctx.beginPath(); ctx.arc(0, 0, s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgb(${c[0]},${c[1]},${c[2]})`; ctx.lineWidth = s * 0.26; ctx.beginPath(); ctx.arc(0, 0, s * 0.84, 0, Math.PI * 2); ctx.stroke();
    if (g.type === 'nuke') siloSymNuke(ctx, s * 0.66); else siloSymMissile(ctx, s * 0.66);
    if (g.n > 1) {                                 // how many silos this icon stands for, in its top-right corner
      const t = String(g.n), fs = Math.round(s * 0.95), bx = s * 0.8, by = -s * 0.8;
      ctx.font = `800 ${fs}px 'Segoe UI', Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = Math.max(fs * 1.25, ctx.measureText(t).width + fs * 0.6), h = fs * 1.25;
      ctx.fillStyle = '#f4f6f8'; ctx.strokeStyle = 'rgba(12,16,24,0.95)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(bx - w / 2, by - h / 2, w, h, h / 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#141820'; ctx.fillText(t, bx, by + fs * 0.05);
    }
    ctx.restore();
  }
  ctx.restore();
}
function drawTownCentres(z) {
  if (z < 0.15) return;
  const zc = z * cam.cos, zs = z * cam.sin, hw = cw / 2, hh = ch / 2, ox = cam.x - 0.5, oy = cam.y - 0.5;
  const dots = z < TOWN_DOT_BELOW, hit = new Path2D(), byCol = {};
  const px = housePx(z), edge = px >= 4 ? 1 : 0.5, cs = px * 1.5, cEdges = new Path2D(), cCalm = new Path2D();
  const dent = new Path2D();                       // damaged cities: the hit points they've lost, dark red from the top
  for (const b of game.buildings) {
    if (b.type !== 'settlement') continue;
    const dx = b.i % W - ox, dy = ((b.i / W) | 0) - oy;
    let cx = dx * zc - dy * zs + hw, cy = dx * zs + dy * zc + hh;
    if (onMoon(b.i)) [cx, cy] = toScreen(b.i % W + 0.5, ((b.i / W) | 0) + 0.5);
    if (cx < -20 || cy < -20 || cx > cw + 20 || cy > ch + 20) continue;
    if (dots) {
      const d = clamp(1.6 + z * 0.8 + (cityLevel(b) - 1) * 0.4, 2, 4.5), x = Math.round(cx - d / 2), y = Math.round(cy - d / 2);
      if (underFire(b)) hit.rect(x - 0.5, y - 0.5, d + 1, d + 1);
      else {
        const k = owner[b.i] * 1000 + aiOf[b.i];   // (its colour, worked out again only when the city changes hands)
        if (b._dk !== k) { b._dk = k; b._dc = townDotCol(b.i); }
        (byCol[b._dc] || (byCol[b._dc] = new Path2D())).rect(x, y, d, d);
      }
      if (b.harm > 0.02) dent.rect(x - 0.5, y - 0.5, d + 1, (d + 1) * Math.max(0.35, b.harm));
      continue;
    }
    const sx = cx - cs / 2, sy = cy - cs / 2;
    cEdges.rect(sx - edge, sy - edge, cs + edge * 2, cs + edge * 2); (underFire(b) ? hit : cCalm).rect(sx, sy, cs, cs);
    if (b.harm > 0.02) dent.rect(sx, sy, cs, cs * b.harm);
  }
  if (dots) {
    for (const c in byCol) { ctx.fillStyle = c; ctx.fill(byCol[c]); }
    ctx.fillStyle = `rgba(255,122,107,${0.6 + 0.4 * Math.sin(performance.now() / 160)})`; ctx.fill(hit);
    ctx.fillStyle = 'rgba(110,22,18,0.85)'; ctx.fill(dent);
    return;
  }
  ctx.fillStyle = 'rgba(20,26,37,0.85)'; ctx.fill(cEdges);
  ctx.fillStyle = '#f2d98a'; ctx.fill(cCalm);
  ctx.fillStyle = '#ff7a6b'; ctx.fill(hit);
  ctx.fillStyle = 'rgba(110,22,18,0.9)'; ctx.fill(dent);
}
function reachRing(i, color, z, dash = [7, 6], R = CFG.settlement.reach) {
  const [sx, sy] = toScreen(...tileCenter(i));
  ctx.beginPath(); ctx.arc(sx, sy, (R + 0.5) * z, 0, Math.PI * 2);
  ctx.setLineDash(dash); ctx.lineWidth = 1.8; ctx.strokeStyle = color; ctx.stroke(); ctx.setLineDash([]);
}
// Many overlapping range circles drawn as ONE shape: the area they cover together, filled once, and only the
// outer edge stroked (each circle's arcs that no other circle covers). circles = [[sx, sy, r], ...] on screen.
function unionRings(circles, { color, dash = [7, 6], width = 1.8, fill = null }) {
  const C = [];
  for (const c of circles) if (c[2] > 0 && !C.some(o => Math.abs(o[0] - c[0]) < 0.5 && Math.abs(o[1] - c[1]) < 0.5 && Math.abs(o[2] - c[2]) < 0.5)) C.push(c);
  if (!C.length) return;
  if (fill) {                                      // all arcs wound the same way: the nonzero rule fills the union once
    ctx.beginPath();
    for (const [x, y, r] of C) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); }
    ctx.fillStyle = fill; ctx.fill();
  }
  const TAU = Math.PI * 2;
  ctx.beginPath();
  C.forEach(([x, y, r], k) => {
    const cov = [];                                // the angles of this circle that lie inside another one
    for (let j = 0; j < C.length; j++) {
      if (j === k) continue;
      const [x2, y2, r2] = C[j], d = Math.hypot(x2 - x, y2 - y);
      if (d + r <= r2) return;                     // swallowed whole by a bigger circle: no edge of its own
      if (d >= r + r2 || d + r2 <= r) continue;    // apart, or the other one sits inside this one
      const mid = Math.atan2(y2 - y, x2 - x), half = Math.acos(clamp((r * r + d * d - r2 * r2) / (2 * r * d), -1, 1));
      let a = ((mid - half) % TAU + TAU) % TAU, b = a + 2 * half;
      if (b > TAU) { cov.push([a, TAU], [0, b - TAU]); } else cov.push([a, b]);
    }
    cov.sort((p, q) => p[0] - q[0]);
    let at = 0;
    const open = [];
    for (const [a, b] of cov) { if (a > at) open.push([at, a]); at = Math.max(at, b); }
    if (at < TAU) open.push([at, TAU]);
    // join the piece that ends at 2pi with the one that starts at 0, so a gap-free arc isn't split at the seam
    if (open.length > 1 && open[0][0] === 0 && open[open.length - 1][1] === TAU) { const last = open.pop(); open[0] = [last[0], TAU + open[0][1]]; }
    for (const [a, b] of open) if (b - a > 1e-3) { ctx.moveTo(x + r * Math.cos(a), y + r * Math.sin(a)); ctx.arc(x, y, r, a, b); }
  });
  ctx.setLineDash(dash); ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke(); ctx.setLineDash([]);
}
const ringAt = (i, R, z) => { const [sx, sy] = toScreen(...tileCenter(i)); return [sx, sy, (R + 0.5) * z]; };
// placing a settlement: the land your cities protect, the village's own zone in green, or in red with the city it's
// too close to (and how far away from it it has to be)
function drawReachPreview(i, z) {
  unionRings(allCities().filter(b => owner[b.i]).map(b => ringAt(b.i, zoneOf(b), z)), { color: 'rgba(255,255,255,0.28)', dash: [3, 7] });
  const near = crowdingCity(i);
  if (near) reachRing(near.i, '#ff7a6b', z, [4, 5], CFG.settlement.spacing);
  reachRing(i, near ? '#ff7a6b' : '#7bd389', z, [7, 6], CFG.settlement.levels[0].zone);
}
// placing a collector: deposit tiles it would work in green, tiles another collector already works in grey
function drawHarvestPreview(i, type, z) {
  const cid = sideOf(i), kinds = HARVESTS[type], upgrade = type === 'rig' && !!building[i];
  if (owner[i] && z >= 1.5) eachInReach(i, t => {
    if (!harvestable(t, cid, kinds)) return;
    const [sx, sy] = toScreen(t % W, (t / W) | 0);
    ctx.fillStyle = isHarvested(t) && !upgrade ? 'rgba(150,158,170,0.45)' : 'rgba(123,211,137,0.45)';
    ctx.fillRect(sx, sy, z + 0.5, z + 0.5);
  }, CFG.collectorReach);
  reachRing(i, '#7bd389', z, [5, 5], CFG.collectorReach);
}
// pointing at (or near) a settlement shows what it is and how many people live there; nothing is written on it otherwise
function drawSettlementHover(z) {
  if (!mouse.in || mouse.down >= 0 || pointingAtBody()) return;
  let best = null, bd = Math.max(20, z * 1.8);
  for (const b of game.buildings) {
    if (b.type !== 'settlement') continue;
    const [sx, sy] = toScreen(...tileCenter(b.i)), d = Math.hypot(sx - mouse.x, sy - mouse.y);
    if (d < bd) { bd = d; best = { b, sx, sy }; }
  }
  if (!best) return;
  const b = best.b, foe = nationAt(b.i), who = foe || countryAt(b.i), cap = settlementCap(b), pop = b.pop || 0;
  const r = ringGeom(b, z)[2] + 2;                 // just below the ring the pointer puts round it
  const pw = !foe && owner[b.i] && poweredHousing(cityLevel(b)) > 0 ? ` (${Math.round(poweredShare(who) * 100)}% powered)` : '';
  if (z >= CFG.cityZoom * 0.5 && b !== inspected) reachRing(b.i, foe ? foe.hex : 'rgba(242,193,78,0.7)', z, [5, 6], zoneOf(b));   // the land it protects
  pill(best.sx, best.sy + r + 16, `${cityName(b)}${pw} · ${fmtNum(pop)} / ${Math.round(cap)} people${b.harm > 0.005 ? ` · ${hpPct(b)} hit points` : ''}${underFire(b) ? ` · under attack, not growing (${fireLeft(b)}s)` : ''}`, { dot: foe ? foe.hex : OWN_HEX, size: 11 });
}
