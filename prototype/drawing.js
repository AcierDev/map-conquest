'use strict';
/*
 * The camera, and drawing a frame of the map.
 * Map to screen and back (toScreen, toWorld), render() and the order things are drawn in, borders, the far view, city
 * centres, names on the map, small effects, and the preview of what you are about to build.
 */

// ---------- little effects: buildings popping up, rings, freshly claimed land glowing ----------
// Drawing only: none of this is saved, and none of it changes the game.
const easeOutBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; };
// how big to draw a building right now: it pops up when built, bounces when its settlement grows, shudders when hit
function popScale(b) {
  let s = 1;
  if (b.born != null) { const t = (game.time - b.born) / 0.45; if (t >= 1) b.born = null; else s *= 0.15 + 0.85 * easeOutBack(Math.max(0, t)); }
  if (b.bump != null) { const t = (game.time - b.bump) / 0.6; if (t >= 1) b.bump = null; else s *= 1 + 0.22 * Math.sin(Math.max(0, t) * Math.PI) * (1 - t); }
  if (b.hitFx != null) { const t = (game.time - b.hitFx) / 0.4; if (t >= 1) b.hitFx = null; else s *= 1 + 0.1 * Math.sin(Math.max(0, t) * 38) * (1 - t); }
  return s;
}
// a ring that grows and fades where something happened (a building put down, a settlement growing up)
const burstFx = [];
function ringBurst(x, y, R, col) { if (burstFx.length < 60) burstFx.push({ x, y, R, col, t0: game.time }); }
function drawRingFx(z) {
  for (let j = burstFx.length - 1; j >= 0; j--) {
    const r = burstFx[j], t = (game.time - r.t0) / 0.6;
    if (t >= 1) { burstFx.splice(j, 1); continue; }
    if (t < 0) continue;
    const [sx, sy] = toScreen(r.x, r.y), e = 1 - (1 - t) ** 3;
    ctx.globalAlpha = (1 - t) * 0.9;
    ctx.strokeStyle = r.col; ctx.lineWidth = 1 + 3 * (1 - t);
    ctx.beginPath(); ctx.arc(sx, sy, Math.max(6, r.R * z) * (0.35 + 0.65 * e), 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
// the name of the city whose card is open over it, and the land it protects. From Town up the name is coloured
// by how much of its powered housing has power: blue all of it, gold some, grey none.
function drawCityLevels(z) {
  const b = inspected;
  if (!b || b.type !== 'settlement' || !owner[b.i] || z < LOD.near) return;
  if (cityPage === 'District' && cityRank(b) >= 3 && isMine(b.i)) {
    reachRing(b.i, '#71e8c1', z, [5, 4], DISTRICTS.industry.reach);
    for (const site of game.buildings) {
      if (!CFG.buildings[site.type].on || !districtNear(b, site) || countryAt(site.i) !== countryAt(b.i)) continue;
      const [x, y] = toScreen(...tileCenter(site.i)), r = Math.max(6, z);
      cornerBrackets(x - r, y - r, x + r, y + r, '#71e8c1', 1, 2);
    }
  } else reachRing(b.i, 'rgba(242,193,78,0.85)', z, [6, 6], zoneOf(b));
  const [sx, sy] = toScreen(b.i % W + 0.5, ((b.i / W) | 0) + 0.5);
  const f = poweredShare(countryAt(b.i)), pow = poweredHousing(cityLevel(b), b.i) > 0;
  const col = !pow || f >= 0.995 ? '#8fd3ff' : f > 0.02 ? '#f2c14e' : '#8a93a3';
  const star = b.capital === owner[b.i] ? 16 : 0;   // (a capital's star stands on its roof: the name goes above it)
  pill(sx, sy - Math.max(18, z * (2.6 + citySpriteLift(b, settlementLevel(b)) * 2.3)) - star, cityName(b) + (b.district ? ' · ' + DISTRICTS[b.district].name : ''), { fg: col, border: col, size: 11, bold: 800 });
}
// you built something: it pops up out of a puff of dust with a gold ring
function popIn(i) {
  const b = buildingAt(i);
  if (!b) return;
  b.born = game.time;
  const [x, y] = tileCenter(i);
  ringBurst(x, y, 1.8, '#f2c14e');
  for (let j = 0; j < 6; j++) {
    const a = j / 6 * Math.PI * 2 + Math.random() * 0.6;
    addSmoke(x, y + 0.3, 0, 0, false, { vx: Math.cos(a) * 0.7, vy: Math.sin(a) * 0.45, life: 0.8, size: 0.7, rise: 1.5 });
  }
}
// land you just claimed glows for a moment and fades into your colour: a ring buffer of (tile, time)
const CLAIM_FX = 8192, claimI = new Int32Array(CLAIM_FX), claimT = new Float64Array(CLAIM_FX);
let claimHead = 0, claimLen = 0;
function noteClaim(i) {
  claimI[claimHead] = i; claimT[claimHead] = game.time;
  claimHead = (claimHead + 1) % CLAIM_FX;
  if (claimLen < CLAIM_FX) claimLen++;
}
function drawClaimFlash(z, x0, y0, x1, y1) {
  const LIFE = 1.1, s = Math.max(z, 1.5);
  ctx.fillStyle = '#d8ecff';
  let k = 0;
  for (; k < claimLen; k++) {
    const j = (claimHead - 1 - k + CLAIM_FX) % CLAIM_FX, age = game.time - claimT[j];
    if (age > LIFE) break;                         // newest first: everything after this is older still
    const i = claimI[j], x = i % W, y = (i / W) | 0;
    if (x < x0 || x > x1 || y < y0 || y > y1 || age < 0) continue;
    const [sx, sy] = toScreen(x, y);
    ctx.globalAlpha = 0.75 * (1 - age / LIFE) ** 2;
    ctx.fillRect(sx, sy, s, s);
  }
  claimLen = k;                                    // forget the faded ones
  ctx.globalAlpha = 1;
}
// "+2 wood" popping up over the tile a collector works, each time it has brought in a few more
const RES_COLOR = { wood: '#e0a96d', stone: '#d6dade', iron: '#ef9a6a' };
const pops = [], popAcc = new WeakMap();
function stepPops(dt) {
  if (cam.zoom < CFG.cityZoom) { pops.length = 0; return; }   // (too far out to show any)
  for (const p of pops) p.t += dt;
  while (pops.length && pops[0].t > 1.6) pops.shift();
  for (const b of game.buildings) {
    if (!b.spots || !owner[b.i] || !CFG.buildings[b.type].on) continue;
    const c = game.countries[countryOf[b.i]], out = outputOf(b);
    let acc = popAcc.get(b);
    if (!acc) popAcc.set(b, acc = {});
    for (const r in out) {
      if (!c.store || isFull(c, r)) continue;         // full (or before the first tick): nothing is coming in
      const step = Math.max(1, Math.round(out[r] * 2.5));   // a pop every two or three seconds, whatever the rate
      acc[r] = (acc[r] || Math.random() * step) + out[r] * dt;   // start part-way, so neighbours don't pop together
      if (acc[r] >= step) {
        acc[r] -= step;
        const t = b.spots[0] ?? b.i;
        if (pops.length < 240) pops.push({ x: t % W + 0.5, y: ((t / W) | 0) + 0.1, text: `+${step} ${r}`, color: RES_COLOR[r], t: 0 });
      }
    }
  }
}
function drawPops(z) {
  if (z < CFG.cityZoom) return;
  ctx.font = `800 ${clamp(z * 0.2, 10, 22)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(14,18,26,0.85)';
  for (const p of pops) {
    const [sx, sy] = toScreen(p.x, p.y);
    if (sx < -40 || sy < -40 || sx > cw + 40 || sy > ch + 40) continue;
    const y = sy - p.t * z * 0.55 - 4;
    ctx.globalAlpha = clamp(Math.min(p.t * 8, (1.6 - p.t) * 2.5), 0, 1);
    ctx.strokeText(p.text, sx, y); ctx.fillStyle = p.color; ctx.fillText(p.text, sx, y);
  }
  ctx.globalAlpha = 1; ctx.textAlign = 'left';
}

// A worker out on the nearest tile a cabin or camp works: a lumberjack swinging an axe into a tree, a miner
// bringing a pickaxe down on rock. Slow wind-up, fast strike, chips flying off on the hit. Fewer people means a
// slower swing; nobody, or full storage, and the tool rests. A rig (powered) shakes its tile with dust instead.
function drawWorkers(b, z) {
  const spots = b.spots;
  if (!spots || spots[0] === undefined) return;
  const effort = effortOf(b), bx = b.i % W, by = (b.i / W) | 0;
  if (POWERED(b.type)) {                           // no workers: dust kicked up off the worked tiles (silver off helium-3)
    const dust = b.type === 'extractor' ? '214,222,240' : '150,128,100';
    if (effort <= 0) return;
    for (const t of spots) {
      if (t === undefined) continue;
      const [sx, sy] = toScreen(t % W + 0.5, ((t / W) | 0) + 0.7), u = z / 16;
      for (let k = 0; k < 4; k++) {
        const f = (game.time * 0.9 * effort + k / 4 + hash2(t, k, 76)) % 1, s = u * (1.5 + f * 3);
        ctx.fillStyle = `rgba(${dust},${0.55 * (1 - f)})`;
        ctx.fillRect(sx + (hash2(t, k, 77) - 0.5) * z * 0.6 + f * u * 3 - s / 2, sy - f * z * 0.4 - s / 2, s, s);
      }
    }
    return;
  }
  const u = Math.max(1, z / 14), cabin = b.type === 'cabin';
  spots.forEach((t, w) => {
    if (t === undefined || (w === 1 && tilesWorked(b.work) < 4)) return;
    const tx = t % W, ty = (t / W) | 0, face = tx > bx || (tx === bx && ty > by) ? 1 : -1;   // face the tile, away from home
    const [fx, fy] = toScreen(tx + 0.5 - face * 0.1, ty + 0.8);                                    // feet: out at the tree or rock
    const iron = depositOf[t] >= 0 && deposits[depositOf[t]].type === 'iron';
    const period = CFG.buildings[b.type].swing / Math.max(0.35, effort), v = hash2(t, w, 78);
    const p = effort > 0 ? (game.time / period + v) % 1 : 0.9;
    // tool angle (0 = straight ahead, negative = raised back over the head)
    const a = p < 0.62 ? -0.3 - 2.0 * Math.sin(p / 0.62 * Math.PI / 2)           // wind up
      : p < 0.72 ? -2.3 + 3.2 * ((p - 0.62) / 0.1)                                // strike
      : 0.9 - 1.2 * ((p - 0.72) / 0.28);                                           // lift back off
    ctx.save();
    ctx.translate(Math.round(fx), Math.round(fy)); ctx.scale(face, 1);
    const R = (x, y, w2, h, c) => { ctx.fillStyle = c; ctx.fillRect(x * u, y * u, w2 * u, h * u); };
    R(-2.5, 0, 5, 1, 'rgba(0,0,0,0.25)');                                       // shadow
    R(-1.5, -3, 1, 3, '#3a3f4a'); R(0.5, -3, 1, 3, '#3a3f4a');                  // legs
    R(-1.5, -7, 3, 4, cabin ? '#b8433a' : '#3f6ea8');                           // shirt: lumberjack red, miner blue
    if (cabin) R(-1.5, -5, 3, 1, '#7a2a24');                                    // plaid stripe
    R(-1, -9, 2, 2, '#f0c08a');                                                 // head
    if (cabin) R(-1.2, -10, 2.4, 1, '#5a3a22'); else R(-1.5, -10, 3, 1.2, '#f2c14e');   // cap / hard hat
    // the tool, swung from the shoulder
    ctx.save(); ctx.translate(0.5 * u, -6.5 * u); ctx.rotate(a);
    R(0, -0.4, 6, 0.8, '#8a5a34');                                              // handle
    if (cabin) { R(5, -2, 1.6, 2.4, '#c9ced6'); R(5, -2, 1.6, 0.6, '#eef2f8'); }   // axe head
    else { R(5.2, -2.6, 0.9, 5.2, '#9aa3ad'); R(5.2, -2.6, 0.9, 0.8, '#d6dade'); } // pick head
    ctx.restore();
    // chips flying off the hit
    if (effort > 0 && p >= 0.72 && p < 0.95) {
      const q = (p - 0.72) / 0.23, ix = 6 * u, iy = -3 * u, cyc = Math.floor(game.time / period + v);
      for (let k = 0; k < 5; k++) {
        const h1 = hash2(cyc, k, 79 + w), h2 = hash2(k, cyc, 80 + w);
        const cx = ix + (h1 - 0.25) * 9 * u * q, cy = iy - (2 + h2 * 4) * u * q + 9 * u * q * q;
        const col = cabin ? (k % 2 ? '#d9a066' : '#8a5a3c') : iron && k < 2 ? '#ffd166' : k % 2 ? '#b8bdc2' : '#7d848c';
        ctx.globalAlpha = 1 - q * 0.6;
        R(cx / u - 0.5, cy / u - 0.5, k < 2 && !cabin && iron ? 0.8 : 1.1, k < 2 && !cabin && iron ? 0.8 : 1.1, col);
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  });
}

// ======================================================================
// camera + rendering
// ======================================================================
const canvas = $('game');
let ctx = canvas.getContext('2d');                // (for a moment it may point at another picture: see withAlpha)
let cw = 0, ch = 0, dpr = 1;
// follow: null, or a world's key ('moon') to lock the camera onto that world (its reference frame);
// offX/offY = where you're looking, in that world's own coordinates; rot = camera rotation (radians)
const cam = { x: 0, y: 0, zoom: CFG.startZoom, follow: null, offX: 0, offY: 0, rot: 0, cos: 1, sin: 0, a0: 0 };
function setCamRot(r) { cam.rot = r; cam.cos = Math.cos(r); cam.sin = Math.sin(r); }
// Phones draw 30 frames a second, except while the screen is being touched (see frame()): fingers down right now,
// and when a finger last touched or moved, so a drag, a pinch, aiming or a button press stays smooth.
const PHONE_FPS = 30, TOUCH_FPS = 60, BUSY_AFTER_TOUCH = 500;   // (ms of full speed after the last touch)
const touchesDown = new Set();
let lastTouchAt = -1e9, drawnFrames = 0;
addEventListener('pointerdown', e => { touchesDown.add(e.pointerId); lastTouchAt = performance.now(); }, { capture: true, passive: true });
addEventListener('pointermove', () => { if (touchesDown.size) lastTouchAt = performance.now(); }, { capture: true, passive: true });
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { touchesDown.delete(e.pointerId); lastTouchAt = performance.now(); }, { capture: true, passive: true });
addEventListener('blur', () => touchesDown.clear());
const screenBusy = now => touchesDown.size > 0 || now - lastTouchAt < BUSY_AFTER_TOUCH || !!cam.anim || !!zoomGoal || !!barDrag;
let savedView = null;

function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);   // phones report 3: not worth 2.25x the pixels
  cw = window.innerWidth; ch = window.innerHeight;
  canvas.width = cw * dpr; canvas.height = ch * dpr;
}
// world <-> screen, including camera rotation (only non-zero while locked onto another world). The Raw ones are for
// things out in space (rockets, stations, the planets): plain world coordinates.
const toScreenRaw = (wx, wy) => {
  const dx = (wx - cam.x) * cam.zoom, dy = (wy - cam.y) * cam.zoom;
  return [dx * cam.cos - dy * cam.sin + cw / 2, dx * cam.sin + dy * cam.cos + ch / 2];
};
const toWorldRaw = (sx, sy) => {
  const dx = sx - cw / 2, dy = sy - ch / 2;
  return [(dx * cam.cos + dy * cam.sin) / cam.zoom + cam.x, (-dx * cam.sin + dy * cam.cos) / cam.zoom + cam.y];
};
// The screen is drawn a little ahead of the last step (`lead`, see frameBody), and the Moon moves about a tile a step:
// a click or tap between frames has to use the Moon where it was DRAWN, or it lands on the tile next to the one shown.
// How far (seconds) the picture runs ahead of the last sim step; 0 except while a frame is drawn (see frame()).
let lead = 0;
let drawnTime = null, drawing = false;            // the game time the last frame was drawn at; a frame being drawn now
function viewFrame(w) {
  if (drawing || drawnTime == null || Math.abs(drawnTime - game.time) > 0.5) return frameOf(w);   // (drawing now: game.time carries the lead already; or a world just loaded)
  const t = game.time;
  game.time = drawnTime;
  try { const F = frameOf(w); return { x: F.x, y: F.y, c: F.c, s: F.s }; } finally { game.time = t; }
}
const toScreen = (wx, wy) => {
  const w = gridWorld(wx, wy);
  if (!w) return toScreenRaw(wx, wy);
  const F = viewFrame(w), lx = wx - w.gx, ly = wy - w.gy;
  return toScreenRaw(F.x + lx * F.c - ly * F.s, F.y + lx * F.s + ly * F.c);
};
// Locked onto another world, a point on it is its tile. Anywhere else, a point that happens to fall where another
// world's tiles sit in the grid is just space: pushed off the map, so no tile answers it.
const toWorld = (sx, sy) => {
  const p = toWorldRaw(sx, sy);
  const w = WORLD[cam.follow];
  if (w) {
    const F = viewFrame(w), dx = p[0] - F.x, dy = p[1] - F.y;
    if (Math.hypot(dx, dy) <= w.r + 1) return [w.gx + dx * F.c + dy * F.s, w.gy - dx * F.s + dy * F.c];
  }
  if (gridWorld(p[0], p[1])) p[1] += 1e6;
  return p;
};
// the spot of another world at a point in space, as it is drawn now: [x, y (in the grid), the world], or null
function awaySpot(wx, wy) {
  for (const w of AWAY) {
    const F = viewFrame(w), dx = wx - F.x, dy = wy - F.y;
    if (Math.hypot(dx, dy) <= w.r) return [w.gx + dx * F.c + dy * F.s, w.gy - dx * F.s + dy * F.c, w];
  }
  return null;
}
// draw a 1-px-per-tile world image (terrain, territory) with the camera's pan, zoom and rotation: your world's
// here, another world's in drawAway
function drawWorldImage(img) {
  const z = cam.zoom;
  ctx.save();
  ctx.translate(cw / 2, ch / 2); ctx.rotate(cam.rot);
  ctx.drawImage(img, -cam.x * z, -cam.y * z, W * z, DISK_H * z);
  ctx.restore();
}
const tileCenter = i => [i % W + 0.5, ((i / W) | 0) + 0.5];
const HELD_BELOW = 1.5;                           // below this zoom your world, with who holds it, is one ready-made picture (heldPic)
// Zooming through a change of look (a town's dot becoming its houses, the pixel border becoming lines, the middle
// view becoming the detail view) blends the two looks over a band of zoom instead of switching at once. Zoom is a
// ratio, so a switch at zoom `at` blends from at/k to at*k. zIn: how far in that band you are, 0 to 1, eased.
// zNew / zOld: how strongly the closer and the farther look show there: the new one comes in over the first half,
// the old one goes over the second, so the picture never thins out in the middle.
const zEase = u => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
const zIn = (z, at, k = 1.25) => zEase(0.5 + Math.log(z / at) / (2 * Math.log(k)));
const zNew = u => zEase(u * 2), zOld = u => 1 - zEase(u * 2 - 1);
// how strongly what comes in with LOD.towns or LOD.marks shows at zoom z: by how many screens across the planet is (see LOD)
const lodA = (z, band) => clamp((z * DISK_H / Math.min(cw, ch) - band.gone) / (band.full - band.gone), 0, 1);
// draw something whole into a spare picture, then lay that on the screen at alpha a (drawn straight at alpha a,
// its own overlapping parts would show through each other)
let ALPHA_C = null;
function withAlpha(a, draw) {
  if (a <= 0.004) return;
  if (a >= 0.996) { draw(); return; }
  const C = ALPHA_C || (ALPHA_C = document.createElement('canvas'));
  if (C.width !== canvas.width || C.height !== canvas.height) { C.width = canvas.width; C.height = canvas.height; }
  const real = ctx, g = C.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, C.width, C.height); g.setTransform(real.getTransform());
  for (const k of ['imageSmoothingEnabled', 'lineCap', 'lineJoin', 'lineWidth', 'font', 'textAlign', 'textBaseline', 'fillStyle', 'strokeStyle']) g[k] = real[k];
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  ctx = g;
  try { draw(); } finally { ctx = real; }
  real.save(); real.setTransform(1, 0, 0, 1, 0, 0); real.globalAlpha *= a; real.drawImage(C, 0, 0); real.restore();
}
const fitZoom = () => Math.min(cw / W, (ch - 200) / DISK_H) * 0.96;

function pill(x, y, text, { bg = 'rgba(20,26,37,0.9)', fg = '#eef2f8', border = null, dot = null, size = 12, bold = 700 } = {}) {
  ctx.font = `${bold} ${size}px 'Segoe UI', Inter, Arial, sans-serif`;
  const tw = ctx.measureText(text).width;
  const w = tw + (dot ? 30 : 20), h = size + 10;
  const left = x - w / 2, top = y - h / 2;
  ctx.beginPath();
  ctx.roundRect(left, top, w, h, h / 2);
  ctx.fillStyle = bg; ctx.fill();
  if (border) { ctx.strokeStyle = border; ctx.lineWidth = 2; ctx.stroke(); }
  if (dot) { ctx.beginPath(); ctx.arc(left + 12, y, 4, 0, Math.PI * 2); ctx.fillStyle = dot; ctx.fill(); }
  ctx.fillStyle = fg; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';   // left: other drawing may have centred it
  ctx.fillText(text, left + (dot ? 21 : 10), y + 0.5);
  return w;
}
// The one look for "this is the thing you're pointing at / have picked": a gold dashed circle, like the ring round
// your world from far out. A faint dark line under the dashes keeps it readable on bright ground; `march` slowly
// runs the dashes round (picked things), `alpha` fades it in and out.
function dashRing(sx, sy, r, color = '#f2c14e', { alpha = 1, width = 2, march = 0 } = {}) {
  if (alpha < 0.01 || r < 1) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.lineWidth = width + 2; ctx.strokeStyle = 'rgba(10,14,22,0.35)'; ctx.stroke();
  ctx.setLineDash([5, 4]); ctx.lineDashOffset = march ? -(performance.now() / 1000) * march : 0;
  ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke();
  ctx.restore();
}

function render() {
  syncTruceBorders();                              // (before any world draws its border layer)
  const z = cam.zoom;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // a missile landing on screen shakes the picture for a moment (a mortar shell, just a little)
  let shake = 0;
  for (const b of game.blasts) {
    if (b.air || !b.debris || b.t >= 0.3) continue;
    const [sx, sy] = toScreen(b.x, b.y);
    if (sx > -150 && sy > -150 && sx < cw + 150 && sy < ch + 150) shake = Math.max(shake, (b.fusion ? 6 : b.nuke ? 4 : b.boom ? 1.5 : b.big ? 1.15 : 0.22) * (1 - b.t / 0.3) ** 2);
  }
  if (shake > 0) {
    const k = shake * clamp(2 + z * 0.2, 3, 9);
    ctx.fillStyle = '#04060c'; ctx.fillRect(0, 0, cw, ch);   // no stale strip at the edge the picture moved away from
    ctx.setTransform(dpr, 0, 0, dpr, (Math.random() - 0.5) * 2 * k * dpr, (Math.random() - 0.5) * 2 * k * dpr);
  }
  drawSpace(z);
  canvas.style.cursor = '';
  drawSun(z);
  drawOuterBodies(z);
  for (const w of AWAY) drawAway(w, z);
  drawLockHover(z);

  // terrain + territory (1 px per tile, scaled up crisp)
  // crisp pixels up close; smooth scaling when zoomed far out (less shimmer)
  ctx.imageSmoothingEnabled = z < 1.5;
  drawAtmosphere(z);
  // the ice wall's outer edge is tiles, so it would be a staircase against space: cut it to a true circle (as the
  // other worlds' are), just inside the outermost tiles so no gap shows
  { const [dx, dy] = toScreenRaw(DISK.cx, DISK.cy); ctx.save(); ctx.beginPath(); ctx.arc(dx, dy, (DISK.R - 0.75) * z, 0, Math.PI * 2); ctx.clip(); }
  const L = layersOf(HOME);
  const lineIn = zIn(z, LOD.lines);       // (the border: pixels far out, lines close in, both between)
  if (z < HELD_BELOW) {                            // from far out: one ready-made picture, kept up to date four times a second
    const held = heldPic(HOME, true, 250), crisp = zIn(z, HELD_BELOW / 1.15, 1.15);
    drawWorldImage(held);                          // (smoothed: less shimmer far out...)
    if (crisp > 0) {                               // (...turning crisp as you come in, so the live layers take over without a jump)
      ctx.imageSmoothingEnabled = false; ctx.globalAlpha = crisp; drawWorldImage(held);
      ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = true;
    }
  } else {
    if (L.fill.dirty || L.border.dirty) HOME.heldAs = null;   // (what changes meanwhile isn't in that picture)
    drawWorldImage(groundPic(HOME));
    flushLayer(L.fill); flushLayer(L.border);
    drawWorldImage(L.fill.c);
    if (lineIn < 1) { ctx.globalAlpha = zOld(lineIn); drawWorldImage(L.border.c); ctx.globalAlpha = 1; }
  }
  ctx.restore();
  ctx.imageSmoothingEnabled = true;

  // the tiles on screen: a range on your world, and one on every other world in view
  const ranges = viewRanges();
  for (const V of ranges) {
    if (V.w !== HOME) clipAway(V.w);   // (border lines and flashes stop at a world's round edge)
    if (lineIn > 0) { ctx.globalAlpha = zNew(lineIn); drawBorderLines(V, z); ctx.globalAlpha = 1; }
    drawClaimFlash(z, V.x0, V.y0, V.x1, V.y1);
    if (V.w !== HOME) ctx.restore();
  }

  drawUraniumGlow(z);
  withAlpha(lodA(z, LOD.marks), () => {            // everything built in lines comes and goes as one, with the stations and the icons
    drawBridges(z);
    drawRoads(z, ranges);
    drawPipes(z, ranges);
    // rail lines (sea routes aren't drawn: the ships sailing them are enough)
    for (const L of game.links) if (L.kind === 'rail') drawRail(L.path, z, ranges);
    drawWalls(z, ranges);                          // (over the roads and rail: they go through at a gate)
  });

  // Around CFG.detailZoom the two blend: the detail view's sprites come in over the houses' pixels, then those go.
  const dIn = zIn(z, CFG.detailZoom);
  if (dIn < 1) {
    // middle view: buildings as their sprites, shrunk; map view: station/port icons (deposits show as their own
    // coloured ground). Either way the settlements as clusters of house pixels. All from the cached far layer;
    // another world's buildings are drawn fresh, on it wherever it is.
    // (far out, with the planet small on the screen, these all fade away: just the planet itself shows)
    ctx.globalAlpha = zOld(dIn) * lodA(z, LOD.towns);
    if (ctx.globalAlpha > 0.004) {
      if (ranges.some(V => V.w === HOME)) drawFar(z);   // (looking at another world, there is nothing of home's to draw)
      drawTownCentres(z);
      for (const V of ranges) if (V.w !== HOME) paintFar(ctx, z, 0, V.w);
    }
    ctx.globalAlpha = 1;
  }
  if (dIn > 0) { withAlpha(zNew(dIn), () => { for (const V of ranges) drawDetail(V, z); }); }
  sprawlAhead();

  drawCharcoalSmoke(z);                            // (its smoke trails far over everything on the ground)
  drawRingFx(z);
  drawCityLevels(z);
  drawPops(z);
  drawVehicles(z);
  drawFlights(z);
  drawLasers(z);
  if (z < CFG.cityZoom * FAR_BAND) drawFarIcons(z);   // plants, weapons and silos, over the towns: an AI's silo stands right by its city
  drawCapitals(z);                                 // each nation's capital: a gold star, and close in its name
  drawLowPower(z);                                 // your buildings and cities short of power
  drawBuildPreview(z);
  drawReachHover(z);
  drawRings(z);
  drawSettlementHover(z);
  drawMissiles(z);
  drawSpaceShots(z);
  drawSelection(z);
  drawDiskLabel(z);

  labelLeft = 4;
  drawCountryLabels(z);
  labelLeft = Infinity;


  // pushes: the land just taken glows along its outer rim, one badge per front (see drawFronts)
  drawFronts();

  // expeditions
  for (const e of game.expeditions) {
    if (!e.auto) { drawVehicle(e, z); continue; }
    const [sx, sy] = toScreen(...shownPos(e)), [tx, ty] = toScreen(e.tx, e.ty);
    ctx.setLineDash([2, 9]); ctx.lineCap = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = '#f2c14e';
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.setLineDash([]); ctx.lineCap = 'butt';
    ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(tx, ty, 9, 0, Math.PI * 2); ctx.stroke();
    const overWater = biome[idx(Math.floor(e.x), Math.floor(e.y))] === OCEAN;
    ctx.beginPath(); ctx.arc(sx, sy, 16, 0, Math.PI * 2);
    ctx.fillStyle = '#141a25'; ctx.fill(); ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 2.5; ctx.stroke();
    const spr = overWater ? SPR.boat : SPR.truck;
    if (spr.complete) ctx.drawImage(spr, sx - 13, sy - 13, 26, 26);
    const eta = Math.hypot(e.tx - e.x, e.ty - e.y) / CFG.expeditionSpeed;
    pill(sx, sy + 30, `${e.n} people · ${eta.toFixed(0)}s`, { dot: '#f2c14e', size: 11 });
  }

  drawTravel(z);                                   // where your vehicles are going, and the flag while you pick a destination

  drawMyTargets(z);                                // the spots your missiles are on their way to, until they land
  drawMissedShots();

  // floating texts
  for (const f of game.floats) {
    const [sx, sy] = (f.space ? toScreenRaw : toScreen)(f.x, f.y);
    if (sy < 0 || sy > ch + 100) continue;          // (off screen)
    ctx.globalAlpha = clamp(1.7 - f.t / 1.4, 0, 1);
    const pop = f.t < 0.25 ? 0.55 + 0.45 * easeOutBack(f.t / 0.25) : 1;   // pops in with a little overshoot
    pill(sx, sy - 18 - f.t * 22, f.text, { fg: f.color, size: 12 * pop });
    ctx.globalAlpha = 1;
  }
}

// The tiles on screen, as ranges of the grid: your world's rows, and those of any other world in view (its tiles
// turn with it, so the range covers the corners of the screen as they fall on it). w: whose they are
function viewRanges() {
  const out = [], z = cam.zoom;
  const add = (cs, w) => {
    const xs = cs.map(c => c[0]), ys = cs.map(c => c[1]);
    const x0 = Math.max(w.x0, Math.floor(Math.min(...xs)) - 1), x1 = Math.min(w.x0 + w.size - 1, Math.ceil(Math.max(...xs)) + 1);
    const y0 = Math.max(w.y0, Math.floor(Math.min(...ys)) - 1), y1 = Math.min(w.y0 + w.size - 1, Math.ceil(Math.max(...ys)) + 1);
    if (x0 <= x1 && y0 <= y1) out.push({ x0, y0, x1, y1, w });
  };
  const raw = [toWorldRaw(0, 0), toWorldRaw(cw, 0), toWorldRaw(0, ch), toWorldRaw(cw, ch)];
  add(raw, HOME);
  for (const w of AWAY) {
    const rr = w.r * z;
    if (rr < 3 || w.orbitR * z < 6) continue;
    const F = frameOf(w), [sx, sy] = toScreenRaw(F.x, F.y);
    if (sx + rr > 0 && sy + rr > 0 && sx - rr < cw && sy - rr < ch) add(raw.map(c => spaceToWorld(w, c[0], c[1])), w);
  }
  return out;
}
// close up: borders as crisp lines along tile edges that face someone else's land (u, v: one tile's step across
// and down on screen, so another world's tiles, turned, get their lines along their own edges)
function drawBorderLines(V, z) {
  const { x0, y0, x1, y1 } = V, [ox, oy] = toScreen(x0, y0), [ax, ay] = toScreen(x0 + 1, y0), [bx, by] = toScreen(x0, y0 + 1);
  const ux = ax - ox, uy = ay - oy, vx = bx - ox, vy = by - oy;
  const paths = { blue: new Path2D() }, truce = TRUCE_SEEN.key ? new Path2D() : null, me = ME + 1;
  const edges = (q, x, y, left, right, top, bottom) => {
    const sx = ox + (x - x0) * ux + (y - y0) * vx, sy = oy + (x - x0) * uy + (y - y0) * vy;
    if (left) { q.moveTo(sx, sy); q.lineTo(sx + vx, sy + vy); }
    if (right) { q.moveTo(sx + ux, sy + uy); q.lineTo(sx + ux + vx, sy + uy + vy); }
    if (top) { q.moveTo(sx, sy); q.lineTo(sx + ux, sy + uy); }
    if (bottom) { q.moveTo(sx + vx, sy + vy); q.lineTo(sx + ux + vx, sy + uy + vy); }
  };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = idx(x, y);
    if (!owner[i]) continue;
    const o = owner[i], p = o === 1 ? paths.blue : paths['p' + o] || (paths['p' + o] = new Path2D());   // each player's border in their colour
    let l = x === 0 || owner[i - 1] !== o, r = x === W - 1 || owner[i + 1] !== o, t = y === 0 || owner[i - W] !== o, d = y === H - 1 || owner[i + W] !== o;
    if (truce && (o === me || TRUCE_SEEN.p.has(o))) {   // your land against a truce partner's (or theirs against yours): green
      const f = o === me ? trucePartner : j => owner[j] === me;
      const tl = l && x > 0 && f(i - 1), tr = r && x < W - 1 && f(i + 1), tt = t && y > 0 && f(i - W), td = d && y < H - 1 && f(i + W);
      if (tl || tr || tt || td) { edges(truce, x, y, tl, tr, tt, td); l = l && !tl; r = r && !tr; t = t && !tt; d = d && !td; }
    }
    edges(p, x, y, l, r, t, d);
  }
  const lw = Math.min(4, 1.5 + z * 0.12);
  // On another world the tiles' outer edges are cut off at its round rim (see clipAway): where land reaches the rim, its
  // border runs along the curve instead, so it still closes. Walk round the rim, a step per half tile.
  if (V.w !== HOME) {
    const w = V.w, F = frameOf(w), [cx, cy] = toScreenRaw(F.x, F.y), rs = (w.r - 0.75) * z - lw / 2, rg = w.r - 0.8;
    const N = Math.ceil(w.r * 4 * Math.PI), m = rs + 8;
    let run = null;
    for (let k = 0; k <= N; k++) {
      const t = (k / N) * Math.PI * 2, gx = w.gx + Math.cos(t) * rg, gy = w.gy + Math.sin(t) * rg;
      const [px, py] = toScreen(gx, gy), dx = px - cx, dy = py - cy, d = Math.hypot(dx, dy) || 1;
      const qx = cx + dx / d * rs, qy = cy + dy / d * rs;
      let key = null;
      if (qx > -m && qy > -m && qx < cw + m && qy < ch + m) {
        const i = idx(Math.floor(gx), Math.floor(gy)), o = owner[i];
        key = o ? (o === 1 ? 'blue' : 'p' + o) : null;
      }
      if (key !== run) {
        if (key) { const q = paths[key] || (paths[key] = new Path2D()); q.moveTo(qx, qy); }
        run = key;
      } else if (key) paths[key].lineTo(qx, qy);
    }
  }
  ctx.lineCap = 'square';
  ctx.lineWidth = lw;
  ctx.strokeStyle = '#1c62d6'; ctx.stroke(paths.blue);
  for (const key in paths) if (key[0] === 'p') { const c = playerCol(+key.slice(1) - 1); ctx.strokeStyle = `rgb(${c.map(v => Math.round(v * 0.8)).join(',')})`; ctx.stroke(paths[key]); }
  if (truce) {                                     // a truce border: a soft mint glow under a bright mint line
    ctx.lineWidth = lw * 3.2; ctx.strokeStyle = 'rgba(118,255,178,0.22)'; ctx.stroke(truce);
    ctx.lineWidth = lw * 1.3; ctx.strokeStyle = 'rgb(118,255,178)'; ctx.stroke(truce);
  }
  ctx.lineCap = 'butt';
}
// detail view: every deposit tile and building in range V as a sprite (another world's deposits are drawn directly:
// the chunk cache lies flat on your world's grid)
function drawDetail(V, z) {
  const { x0, y0, x1, y1 } = V;
  if (V.w !== HOME) {                            // (cut to its rim, as its ground is)
    clipAway(V.w);
    paintDeposits(ctx, x0, y0, x1, y1, z, dpr, toScreen);
    ctx.restore();
  } else drawDepositsDetail(x0, y0, x1, y1, z);
  const near = [], towns = [];                     // (the buildings within the towns' 14-tile margin)
  for (const b of game.buildings) {
    const x = b.i % W, y = (b.i / W) | 0;
    if (x < x0 - 14 || x > x1 + 14 || y < y0 - 14 || y > y1 + 14) continue;   // (an Ecumenopolis's houses reach 12 tiles out)
    (b.type === 'settlement' || b.type === 'ruin' ? towns : near).push(b);
  }
  for (const b of backToFront(towns, z)) if (b.type === 'ruin') drawRuinDetail(b, z); else drawSettlementDetail(b, z * popScale(b));
  for (const b of near) if (b.type === 'charcoal') drawCharcoalSoot(b, z);   // (soot under every building)
  // then every building with all that moves on it, the ones behind first: whatever stands nearer covers them
  for (const b of backToFront(near, z)) {
    const x = b.i % W, y = (b.i / W) | 0, [mx, up, down] = DRAW_ROOM[b.type] || [0, 0, 0];
    if (x >= x0 - mx && x <= x1 + mx && y >= y0 - up && y <= y1 + down) drawBuilding(b, z, V);
    if (CFG.buildings[b.type].on && x >= x0 - 5 && x <= x1 + 5 && y >= y0 - 5 && y <= y1 + 5) drawWorkers(b, z);   // workers out on the tiles
    if (x < x0 || x > x1 || y < y0 - 2 || y > y1) continue;
    if (b.type === 'burner') drawBurnerSmoke(b, z * 1.25);
    else if (b.type === 'charcoal') drawCharcoalGlow(b, z);
    else if (DRILL_ANIM[b.type]) drawDrill(b, z);
    else if (b.type === 'extractor') drawKiln(b, z * popScale(b));
  }
}
// how many tiles past the edge of the view a building still shows: to the sides, above, below (none: only while its tile does)
const DRAW_ROOM = { charcoal: [3, 3, 3], nuclear: [6, 6, 8], fusion: [6, 6, 8], pad: [4, 4, 4], dock: [8, 5, 5] };
// the building itself, in the detail view
function drawBuilding(b, z, V) {
  const x = b.i % W, y = (b.i / W) | 0, k = popScale(b);
  if (b.type === 'nuclear') return drawNuclear(b, z, k);
  if (b.type === 'fusion') return drawFusion(b, z, k);
  if (b.type === 'dock') return drawDock(b, z);    // (with its warship)
  if (b.type === 'pad') {                          // (with its rocket)
    if (!RAS.padDeck) drawSprite(skinOf(b.type, b.i), x + 0.5, y + 0.5, z * k * spriteTiles(b.type));
    return drawRockets(z, V.x0, V.y0, V.x1, V.y1, [b]);
  }
  if (ITEMS[b.type].top) return drawDefence(b, z * k);
  if (b.type === 'port' && RAS.portHouse) return drawPort(b, z, k);
  if (b.type === 'station' && RAS.stationHouse) return drawRailStation(b, z, k);
  drawSprite(skinOf(b.type, b.i, pictureLevel(b)), x + 0.5, y + 0.5 + (DRILL_ANIM[b.type] ? drillJolt(b, z) : 0), z * k * spriteTiles(b.type));
}
// how far down the screen a building stands: the foot of its picture (on screen, as another world's ground turns)
function standsAt(b, z) {
  if (b.type === 'nuclear' || b.type === 'fusion') { const G = b.type === 'fusion' ? fusionGeom(b, z) : nukeGeom(b, z); return G.by + 8 * G.p; }
  return toScreen(...tileCenter(b.i))[1] + z * 0.4 * (b.type === 'pad' ? 4 : b.type === 'settlement' || b.type === 'ruin' ? 1 : spriteTiles(b.type));
}
// a list of buildings, those further up the screen first: drawn in this order, a nearer one covers what is behind it
const backToFront = (list, z) => list.map(b => [standsAt(b, z), b]).sort((p, q) => p[0] - q[0] || p[1].i - q[1].i).map(p => p[1]);
// ---------- the far layer ----------
// Zoomed out, the towns are thousands of little houses, and building that picture every frame was most of a
// frame's work. So it's drawn into an off-screen picture a margin bigger than the screen, together with what else
// sits still out there (the middle view's building squares, the map's port, station and pad markers), and each
// frame only places that picture, moved and scaled to follow the camera. It's redrawn when the zoom settles at a
// new level, when the view slides past its margin, when the camera turns, or when a building comes or goes or a
// town grows. The settlements' own centre pixels (red while under fire) are drawn fresh on top every frame.
// These go the way a town does: a small dot far out, and from LOD.near their own little picture, growing with the zoom
// until the detail view's takes over. (Weapons and power plants have their icons: drawFarIcons.)
const MAP_DOTS = new Set(['station', 'port', 'pad', 'dock', 'charcoal']);
// A city's levels of detail, by zoom (screen pixels per tile):
//   below 0.15         nothing: from orbit the disk is only a few pixels
//   0.15 to LOD.near   one small dot in a dark shade of its country's colour: the territories are what stand out (the
//                      far layer too; a town under fire or damaged, and other worlds' towns, fresh on top)
//   LOD.near to city   a pixel per house, and a pale centre pixel (the far layer: drawn once, then moved)
//   cityZoom and up    the houses' own sprites
const FARL = { c: null, z: 0, rot: 0, tier: -1, sig: 0, dpr: 0, cw: 0, ch: 0, M: 0, ax: 0, ay: 0, at: 0, miss: false,
  tsig: 0, tAt: -1e9, zSeen: 0, zAt: 0, o: null, oz: 1, oax: 0, oay: 0, fadeAt: -1e9 };   // (o: the picture before, fading out)
// how big a house was drawn zoomed out (now each is its whole tile): still sizes a ruin's square at zoom z
const housePx = z => Math.max(z * 0.82, 1.7);
// the far layer's contents, into g in screen coordinates: everything up to m pixels past the screen's edges.
// Returns true if an icon wasn't loaded yet (so it's redrawn shortly).
const farTier = z => (z >= CFG.cityZoom ? 2 : z >= LOD.near ? 1 : 0);   // (which look: the far layer is painted again when it changes)
const FAR_BAND = 1.2;                              // the map view's markers and the middle view's sprites blend over cityZoom / 1.2 to cityZoom * 1.2
const FAR_FADE = 180;                              // ms: a fresh far layer fades in over the one it replaces (sharpening once the zoom stops, a new building)
// a building in the middle view, into g: its real look at its real size, just smaller (the big plants their bodies,
// without the animation). True when drawn; false when its picture hasn't loaded yet; null when it has none.
function farSprite(g, b, z) {
  if (b.type === 'nuclear' || b.type === 'fusion') {
    const w = worldOf(b.i), nuke = b.type === 'nuclear';
    if (w !== HOME && !nuke) return null;          // (a square, on another world)
    const body = nuke ? drySide(b.i) ? moonNukeOf(w) : nukeBody || (nukeBody = paintNukeBody()) : fusionBody || (fusionBody = paintFusionBody());
    const G = nuke ? nukeGeom(b, z) : fusionGeom(b, z), f = nuke ? G.flip : 1;
    g.save(); g.imageSmoothingEnabled = true; g.translate(G.bx, G.by); g.scale(G.p * f, G.p); g.drawImage(body, -NUKE.ox, -NUKE.oy); g.restore();
    return true;
  }
  const ruin = b.type === 'ruin', name = ruin ? ruinSprite(b) : skinOf(b.type, b.i, pictureLevel(b)), ras = RAS[name];
  if (!ras) return SHAPES[name] ? false : null;
  const lvl = ruin && settlementLevel(b), S = b.type === 'pad' ? z * 4 : ruin ? citySpriteSize(b, lvl, z)
    : MAP_DOTS.has(b.type) ? Math.max(z * buildingTiles(b), 5 + z * 0.8) : Math.max(z * buildingTiles(b), 12);   // (never so small it can't be made out)
  const [tx, ty] = tileCenter(b.i);
  let [sx, sy] = toScreen(tx, ty - (ruin ? citySpriteLift(b, lvl) : 0));
  if (b.type === 'station') {                      // (it slides off its track to where its hall stands in the detail view, before that comes in)
    const G = stationGeom(b, z, 1), u = zIn(z, 7, 1.15);
    sx = lerp(sx, G.hx, u); sy = lerp(sy, G.hy - z * 0.2, u);
  }
  g.save(); g.imageSmoothingEnabled = true; g.drawImage(ras[S * dpr > 44 ? 0 : 1], sx - S / 2, sy - S / 2, S, S); g.restore();
  return true;
}
function paintFar(g, z, m, on = HOME) {
  const zc = z * cam.cos, zs = z * cam.sin, hw = cw / 2, hh = ch / 2, ox = cam.x - 0.5, oy = cam.y - 0.5;   // toScreen, inlined
  const off = (sx, sy, r) => sx < -m - r || sy < -m - r || sx > cw + m + r || sy > ch + m + r;
  let miss = false;
  const a0 = g.globalAlpha, sIn = zIn(z, CFG.cityZoom, FAR_BAND), hIn = zIn(z, LOD.near);   // (hIn: far out a town, or a station, is a dot; around LOD.near it gives way to its houses, or its picture)
  if (sIn > 0 || hIn > 0) {                        // middle view: each building as its own sprite, shrunk (a square until it loads); stations, ports and pads from further out
    const sq = {}, inA = t => a0 * zNew(MAP_DOTS.has(t) ? hIn : sIn);
    const seen = game.buildings.filter(b => b.type !== 'settlement' && worldOf(b.i) === on && inA(b.type) > 0 && !off(...toScreen(b.i % W, (b.i / W) | 0), z * 4));
    for (const b of backToFront(seen, z)) {
      const [sx, sy] = toScreen(b.i % W, (b.i / W) | 0);
      g.globalAlpha = inA(b.type);
      const drawn = farSprite(g, b, z);
      if (drawn) continue;
      if (drawn === false) miss = true;
      if (b.type === 'nuclear' || b.type === 'fusion') { (sq[b.type] || (sq[b.type] = new Path2D())).rect(sx - z * 0.6, sy - z * 0.6, z * 2.2, z * 2.2); continue; }   // a landmark: bigger
      (sq[b.type] || (sq[b.type] = new Path2D())).rect(sx + z * 0.12, sy + z * 0.12, z * 0.76, z * 0.76);
    }
    for (const t in sq) { g.globalAlpha = inA(t); g.fillStyle = ITEMS[t].color; g.fill(sq[t]); }
  }
  const dotA = a0 * zOld(hIn) * lodA(z, LOD.marks);
  if (dotA > 0) {                                  // map view: far out a dot for each station, port and the like
    const d = clamp(1.6 + z * 0.8, 2, 4), e = d + 1.6;
    const edge = new Path2D(), core = {};
    for (const b of game.buildings) {
      if (!MAP_DOTS.has(b.type) || worldOf(b.i) !== on) continue;
      const [sx, sy] = toScreen(...tileCenter(b.i));
      if (off(sx, sy, 10)) continue;
      edge.rect(sx - e / 2, sy - e / 2, e, e);     // a dot of its colour, with a thin dark edge
      (core[b.type] || (core[b.type] = new Path2D())).rect(sx - d / 2, sy - d / 2, d, d);
    }
    g.globalAlpha = dotA;
    g.fillStyle = 'rgba(20,26,37,0.9)'; g.fill(edge);
    for (const t in core) { g.fillStyle = t === 'charcoal' ? '#c96a34' : ITEMS[t].color; g.fill(core[t]); }   // (a charcoal plant: a dull ember)
  }
  g.globalAlpha = a0;
  if (z < 0.15) return miss;                       // from orbit the whole disk is only a few pixels
  if (hIn < 1 && on === HOME) { g.globalAlpha = a0 * zOld(hIn); paintTownDots(g, z, off); g.globalAlpha = a0; }
  if (hIn <= 0) return miss;
  // Every house is one map pixel: its whole tile, one colour, no frame, lined up with the ground's own pixels (to the
  // screen's real pixels, so a phone stays sharp). A town is a soft blob of them: grey concrete in the middle, warm
  // brick at the edge (CITY_BLOB). Every house goes into one shape per colour, filled once at the end.
  const fills = {}, fill = c => fills[c] || (fills[c] = new Path2D()), sn = v => Math.round(v * dpr) / dpr, half = z / 2;
  for (const b of game.buildings) {
    const ruin = b.type === 'ruin';
    if (b.type !== 'settlement' && !ruin || worldOf(b.i) !== on) continue;
    const bx = b.i % W, by = (b.i / W) | 0, dx = bx - ox, dy = by - oy;
    if (on === HOME && off(dx * zc - dy * zs + hw, dx * zs + dy * zc + hh, Math.max(60, z * 14))) continue;   // (its houses reach 12 tiles out)
    const houses = sprawlOf(b), far = blobReach(b, houses);
    for (const h of houses.under?.length && !ruin ? houses.under.concat(houses) : houses) {
      if (ruin && hash2(h.x, h.y, 76) >= 0.8) continue;   // (a ruined city: some of its houses are gone altogether)
      let cx, cy;
      if (on !== HOME) [cx, cy] = toScreen(h.x + 0.5, h.y + 0.5);
      else { const ex = h.x - ox, ey = h.y - oy; cx = ex * zc - ey * zs + hw; cy = ex * zs + ey * zc + hh; }
      const x0 = sn(cx - half), y0 = sn(cy - half), x1 = Math.max(x0 + 1 / dpr, sn(cx + half)), y1 = Math.max(y0 + 1 / dpr, sn(cy + half));
      fill(ruin ? RUIN_PX[0] : blobCol(h, bx, by, far, houses.lvl)).rect(x0, y0, x1 - x0, y1 - y0);
    }
  }
  g.globalAlpha = a0 * zNew(hIn);
  for (const c in fills) { g.fillStyle = c; g.fill(fills[c]); }
  g.globalAlpha = a0;
  return miss;
}
// A town's houses zoomed out, by how far each is from its centre: the middle is built up (grey concrete), the edge is
// houses (warm brick), with a little scatter so the rings aren't sharp. On the Moon and the other worlds the houses
// are domes in their own dust: each its own colour (PIXEL), not the blob.
// From Megalopolis up the middle is dark glass with lit windows (CITY_GLASS), more of it the bigger the city, so a giant
// shows from far away.
const CITY_BLOB = ['#4a5260', '#6b7180', '#9a7c68', '#c4977a'], CITY_GLASS = ['#2f3a66', '#ffd866'];
function blobReach(b, houses) {                    // how far out its farthest house is (kept on its list of houses: a new one when it grows)
  if (houses.far) return houses.far;
  const bx = b.i % W, by = (b.i / W) | 0;
  let d = 2;
  for (const h of houses) d = Math.max(d, Math.hypot(h.x - bx, h.y - by));
  return houses.far = d;
}
function blobCol(h, bx, by, far, lvl = 0) {
  if (housesAt(h) !== 'home') return (h.c || (h.c = PIXEL[lookOf(h)] || PIXEL.house))[0];
  const d = Math.hypot(h.x - bx, h.y - by) / far + ((h.v || 0) - 0.5) * 0.25;
  if (d < towersTo(lvl)) return CITY_GLASS[(h.v * 7) % 1 < 0.22 + (lvl - TOWER_CITY) * 0.05 ? 1 : 0];
  return CITY_BLOB[clamp(Math.floor(d * 4), 0, 3)];
}
// what the far layer shows: which buildings stand where (checked every frame: a new building shows at once)...
function farSig() {
  let h = game.buildings.length;
  for (const b of game.buildings) h = (Math.imul(h, 31) + b.i * 13 + b.type.length * 7 + b.type.charCodeAt(0)) | 0;
  return h;
}
// ...and how big each town has grown (a few times a second)
let sprawlAt = 0;
function sprawlAhead() {                           // (every frame, a few towns' houses: so there are never many to work out at once)
  const B = game.buildings;
  for (let k = Math.min(40, B.length); k > 0; k--) { const b = B[sprawlAt = (sprawlAt + 1) % B.length]; if (b.type === 'settlement') sprawlOf(b); }
}
function townSig() {
  let h = 0;
  for (const b of game.buildings) if (b.type === 'settlement') { sprawlOf(b); h = (Math.imul(h, 31) + b._shown * 5 + b._lvl + owner[b.i] * 101) | 0; }   // (and whose it is: its dot's colour)
  return h;
}
function placeFar(c, cz, ax, ay, z) {             // a far-layer picture painted at zoom cz, moved and scaled to the camera
  const r = z / cz, smooth = ctx.imageSmoothingEnabled;
  let [px, py] = toScreenRaw(ax, ay);
  if (r === 1) { px = Math.round(px * dpr) / dpr; py = Math.round(py * dpr) / dpr; ctx.imageSmoothingEnabled = false; }   // pixel for pixel
  ctx.drawImage(c, px, py, c.width / dpr * r, c.height / dpr * r);
  ctx.imageSmoothingEnabled = smooth;
}
function drawFar(z) {
  const now = performance.now(), rot = cam.rot || 0, tier = farTier(z);
  if (z !== FARL.zSeen) { FARL.zSeen = z; FARL.zAt = now; }
  if (now - FARL.tAt > 300) { FARL.tsig = townSig(); FARL.tAt = now; }
  const sig = (Math.imul(farSig(), 7) + FARL.tsig) | 0;
  let r = z / FARL.z, px = 0, py = 0;
  let ok = FARL.c && FARL.dpr === dpr && FARL.cw === cw && FARL.ch === ch && FARL.rot === rot && FARL.tier === tier
    && (FARL.sig === sig || now - FARL.at < (z < 1 ? 1000 : 250))   // (with a lot being built, at most four redraws a second, and one from far out)
    && !(FARL.miss && now - FARL.at > 250)
    && !(r !== 1 && now - FARL.zAt > 120)          // the zoom has settled at a new level: redraw it sharp
    && !(Math.abs(Math.log(r)) > 0.3 && now - FARL.at > 120);   // mid-zoom, stretched by a third: redraw it (its blends move on with the zoom)
  if (ok) {                                        // (mid-zoom the picture is stretched, until the zoom stops)
    [px, py] = toScreenRaw(FARL.ax, FARL.ay);
    const w = FARL.c.width / dpr * r, h = FARL.c.height / dpr * r;
    ok = r > 0.4 && r < 2 && px <= 0.5 && py <= 0.5 && px + w >= cw - 0.5 && py + h >= ch - 0.5;
  }
  if (!ok) {
    // keep the picture on screen to fade from (not if the camera turned or the screen changed: it no longer fits)
    if (FARL.c && FARL.dpr === dpr && FARL.cw === cw && FARL.ch === ch && FARL.rot === rot) {
      [FARL.o, FARL.c] = [FARL.c, FARL.o];
      Object.assign(FARL, { oz: FARL.z, oax: FARL.ax, oay: FARL.ay, fadeAt: now });
    } else FARL.fadeAt = -1e9;
    const M = Math.round(Math.max(cw, ch) * 0.25), w = Math.ceil((cw + 2 * M) * dpr), h = Math.ceil((ch + 2 * M) * dpr);
    if (!FARL.c) FARL.c = document.createElement('canvas');
    const g = FARL.c.getContext('2d');
    if (FARL.c.width !== w || FARL.c.height !== h) { FARL.c.width = w; FARL.c.height = h; }
    else { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); }
    g.setTransform(dpr, 0, 0, dpr, M * dpr, M * dpr);
    FARL.miss = paintFar(g, z, M);
    [FARL.ax, FARL.ay] = toWorldRaw(-M, -M);
    Object.assign(FARL, { z, rot, tier, sig, dpr, cw, ch, M, at: now });
  }
  const a0 = ctx.globalAlpha, f = (now - FARL.fadeAt) / FAR_FADE;
  if (f < 1 && FARL.o) {                           // the last picture going, the new one coming in
    ctx.globalAlpha = a0 * zOld(f); placeFar(FARL.o, FARL.oz, FARL.oax, FARL.oay, z);
    ctx.globalAlpha = a0 * zNew(f);
  }
  placeFar(FARL.c, FARL.z, FARL.ax, FARL.ay, z);
  ctx.globalAlpha = a0;
}
// a town's dot far out: its country's colour, darkened, so it sits quietly on its own territory
function townDotCol(i) {
  const c = owner[i] ? playerCol(owner[i] - 1) : [110, 110, 110];
  return `rgb(${(c[0] * 0.4) | 0},${(c[1] * 0.4) | 0},${(c[2] * 0.4) | 0})`;
}
// how big a town's dot is (a little bigger for bigger cities), and its colour (worked out again only when the town changes hands)
const dotSize = (b, z) => clamp(1.6 + z * 0.8 + cityBulk(b) * 0.4, 2, 5.5);
function dotCol(b) {
  const k = owner[b.i];
  if (b._dk !== k) { b._dk = k; b._dc = townDotCol(b.i); }
  return b._dc;
}
function paintTownDots(g, z, off) {                // your world's, into the far layer: a hundred colours is too much to fill every frame
  const byCol = {};
  for (const b of game.buildings) {
    if (b.type !== 'settlement' || b.i >= HOME_END) continue;
    const [cx, cy] = toScreen(b.i % W + 0.5, ((b.i / W) | 0) + 0.5);
    if (off(cx, cy, 5)) continue;
    const d = dotSize(b, z), c = dotCol(b);
    (byCol[c] || (byCol[c] = new Path2D())).rect(Math.round(cx - d / 2), Math.round(cy - d / 2), d, d);
  }
  for (const c in byCol) { g.fillStyle = c; g.fill(byCol[c]); }
}
// Each settlement on top of the far layer. Far out: a small dot (a little bigger for bigger cities), red and
// blinking while it's being shelled. Closer: its centre pixel on top of its houses, pale gold or red.
// Everyone's important buildings, zoomed out: power plants (nuclear, fusion), weapons (mortar, gun turret, air
// defense) and silos (missile, nuclear). Each is a small dark disc ringed in the owner's colour, with the building's
// own far picture in it (its `far` in items.js, so a new picture there shows here too), or for the silos a drawn
// rocket or radiation sign. From the zoom where the buildings stop showing their own pictures out to where the whole
// planet first fits on the screen: there they fade, so the planet isn't buried under them (on a phone as on a
// computer: measured by the screen). Your own and everybody else's: you see where the enemy's guns and plants are.
// Screen-only.
const FAR_ICON = { merge: 26 };                    // merge: same-kind buildings closer than this many pixels share an icon
const FAR_ICON_RANK = { nuke: 0, silo: 1, fusion: 2, nuclear: 3, airdef: 4, turret: 5, mortar: 6 };   // which buildings get one, most important first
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
// Players build in clumps, so buildings of one owner and one kind that sit close together on screen share one
// icon with a count in its corner, and split up again as you zoom in. Grouped in tiles (radius FAR_ICON.merge pixels
// at this zoom), so turning or sliding the view changes nothing; the groups are worked out again only when the zoom
// moves by about a tenth, a building comes, goes or changes hands, or every couple of seconds.
const FAR_GROUPS = { zb: NaN, sig: 0, at: -1e9, list: [] };
function farIconGroups(z) {
  const G = FAR_GROUPS, zb = Math.round(Math.log(z) / Math.log(1.1)), now = performance.now();
  let sig = 0;
  const marks = [];
  for (const b of game.buildings) {
    if (FAR_ICON_RANK[b.type] === undefined) continue;
    const who = owner[b.i];
    if (!who) continue;
    marks.push({ b, who });
    sig = (Math.imul(sig, 31) + b.i * 7 + who * 13 + b.type.charCodeAt(0) + b.type.length) | 0;
  }
  if (zb === G.zb && sig === G.sig && now - G.at < 2000) return G.list;
  const R = FAR_ICON.merge / Math.pow(1.1, zb), R2 = R * R, list = [];
  for (const { b, who } of marks) {
    const [x, y] = tileCenter(b.i);
    let g = null;
    for (const o of list) if (o.who === who && o.type === b.type && (o.x - x) ** 2 + (o.y - y) ** 2 <= R2) { g = o; break; }
    if (g) { g.all.push(b.i); g.sx += x; g.sy += y; g.n++; g.x = g.sx / g.n; g.y = g.sy / g.n; g.l = Math.max(g.l, pictureLevel(b)); }
    else list.push({ who, type: b.type, i: b.i, all: [b.i], l: pictureLevel(b), x, y, sx: x, sy: y, n: 1 });   // (l: the strongest level in it, for its picture)
  }
  // Icons on the same spot (an owner's plant beside their turrets, two countries' guns across a border): nudged
  // apart a little, so each shows. Where there's no room even then (the whole planet from far out, crowded with
  // countries), the more important one stays and the other gives way until you come closer: yours before anyone
  // else's, then silos, plants and guns, in FAR_ICON_RANK's order, then the bigger group.
  const gap = R * 0.9, room = gap * 0.6;
  for (const g of list) { g.ox = g.x; g.oy = g.y; g.hide = false; }
  for (let pass = 0; pass < 3; pass++) for (let p = 0; p < list.length; p++) for (let q = p + 1; q < list.length; q++) {
    const m = list[p], k = list[q];
    let dx = k.x - m.x, dy = k.y - m.y;
    if (dx > gap || dx < -gap || dy > gap || dy < -gap) continue;
    let d = Math.hypot(dx, dy);
    if (d >= gap) continue;
    if (d < 1e-6) { const a = (p * 2.39996 + q) % 6.283; dx = Math.cos(a); dy = Math.sin(a); d = 1; }   // (a fixed direction: the same every time)
    const push = (gap - d) / 2 / d;
    k.x += dx * push; k.y += dy * push; m.x -= dx * push; m.y -= dy * push;
    for (const g of [k, m]) {                      // (never far from where the buildings are)
      const ex = g.x - g.ox, ey = g.y - g.oy, e = Math.hypot(ex, ey);
      if (e > room) { g.x = g.ox + ex * room / e; g.y = g.oy + ey * room / e; }
    }
  }
  const mine = g => g.who > 0 && g.who - 1 === ME ? 0 : 1;
  const order = list.slice().sort((a, b) => mine(a) - mine(b) || FAR_ICON_RANK[a.type] - FAR_ICON_RANK[b.type] || b.n - a.n);
  const shown = [], near = gap * 0.7;
  for (const g of order) {
    if (shown.some(o => Math.abs(o.x - g.x) < near && Math.abs(o.y - g.y) < near && (o.x - g.x) ** 2 + (o.y - g.y) ** 2 < near * near)) g.hide = true;
    else shown.push(g);
  }
  G.zb = zb; G.sig = sig; G.at = now; G.list = list;
  return list;
}
// Your buildings short of power: a big lightning bolt standing on top of each machine (and beside each city's tower),
// so a new player can't miss it. Amber: getting some of the power it needs. Red, softly pulsing and bobbing: next to
// none. Shown from LOD.near in. Drawing only.
function drawLowPower(z) {
  const fade = zIn(z, LOD.near, 1.1);
  if (fade <= 0) return;
  const t = performance.now() / 1000, beat = 0.5 + 0.5 * Math.sin(t * 5), a0 = ctx.globalAlpha;
  ctx.globalAlpha = a0 * fade;
  for (const b of game.buildings) {
    const city = b.type === 'settlement';
    if (!city && !(CFG.buildings[b.type]?.use > 0)) continue;
    if (!owner[b.i]) continue;
    const c = countryAt(b.i);
    if (!c || c.player !== ME) continue;
    const L = lowPowerOf(b, c);
    if (!L) continue;
    const [cx, cy] = toScreen(...tileCenter(b.i));
    const red = L.f < 0.05, h = city ? clamp(z * 0.9, 20, 40) : clamp(z * 1.25, 26, 56);
    const sx = city ? cx - Math.max(12, z * (0.87 + cityBulk(b) * 0.12)) : cx;
    // a machine's bolt stands on its roof, or on its hit-point bar when that shows
    const foot = b.dmg && z >= CFG.cityZoom ? z * 0.95 + 4 : z * buildingTiles(b) * 0.45;
    const sy = (city ? cy - Math.max(9, z * (1.02 + cityBulk(b) * 0.12)) : cy - foot - h * 0.5)
      - (red ? beat * h * 0.08 : 0);              // red: a little bob
    if (sx < -h || sy < -h || sx > cw + h || sy > ch + h) continue;
    const k = h / 2 * (red ? 1 + beat * 0.08 : 1), col = red ? '#ff3b30' : '#ffc233';
    ctx.save(); ctx.translate(sx, sy);
    ctx.beginPath();                               // the bolt
    ctx.moveTo(0.22 * k, -1 * k); ctx.lineTo(-0.62 * k, 0.12 * k); ctx.lineTo(-0.06 * k, 0.12 * k);
    ctx.lineTo(-0.26 * k, 1 * k); ctx.lineTo(0.62 * k, -0.18 * k); ctx.lineTo(0.06 * k, -0.18 * k); ctx.closePath();
    ctx.shadowColor = red ? 'rgba(255,40,30,0.9)' : 'rgba(255,190,40,0.7)'; ctx.shadowBlur = red ? 6 + beat * 8 : 6;
    ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(14,16,22,0.95)'; ctx.lineWidth = Math.max(3, k * 0.22); ctx.stroke();
    ctx.shadowBlur = 0; ctx.fillStyle = col; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = Math.max(1, k * 0.06); ctx.stroke();
    ctx.restore();
  }
  ctx.globalAlpha = a0;
}
// a building's own far picture inside its icon's ring (the picture's card, if its far one hasn't loaded yet), into g
function farIconPicture(g, type, i, s, l = 0) {
  let img = SPR[pictureFor(type, worldAt(i), 'far', SPR, l)];
  if (!img || !img.complete || !img.naturalWidth) img = SPR[ITEMS[type].pictures.base.card];
  if (!img || !img.complete || !img.naturalWidth) return;
  const r = s * 0.72, k = s * 1.5;                 // (inside the ring, on a pale ground: the dark guns stand out)
  g.save(); g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fillStyle = type === 'turret' && l >= 2 ? '#ffc9b8' : '#dfe5da'; g.fill(); g.clip();
  g.imageSmoothingEnabled = true; g.drawImage(img, -k / 2, -k / 2, k, k); g.restore();
}
// how strongly the icons show at zoom z (0: not at all), and how big they are
function farIconAlpha(z) {
  return lodA(z, LOD.marks) * zOld(zIn(z, CFG.cityZoom, FAR_BAND));
}
const farIconSize = z => 10 + clamp((z - 1.35) / (CFG.cityZoom - 1.35), 0, 1) * 3;   // a little bigger as you come in
// Your icon at a point of the screen, or null: { g: its group, d: how far from its middle, on: right on it, not just within
// a finger's reach }. (Only yours: a click on someone else's is about the land under it, as anywhere.)
function farIconAt(x, y) {
  const z = cam.zoom;
  if (farIconAlpha(z) < 0.3) return null;          // (too faint to be what you're pointing at)
  const s = farIconSize(z) + 3, reach = TOUCH ? Math.max(s, 24) : s;
  let hit = null, hd = reach;
  for (const g of farIconGroups(z)) {
    if (g.hide || g.who !== ME + 1) continue;
    const [sx, sy] = toScreen(g.x, g.y), d = Math.hypot(sx - x, sy - y);
    if (d <= hd) { hd = d; hit = g; }
  }
  return hit && { g: hit, d: hd, on: hd <= s };
}
// the icon building b is shown by right now, or null (close in, or its icon gave way to another)
function farIconOf(b) {
  const z = cam.zoom;
  if (FAR_ICON_RANK[b.type] === undefined || farIconAlpha(z) < 0.3) return null;
  return farIconGroups(z).find(g => !g.hide && g.all.includes(b.i)) || null;
}
// An icon that stands for several buildings was clicked: closer, until each has an icon of its own (or, side by side as
// they are, until the buildings themselves show)
function flyToIcons(g) {
  const at = g.all.map(tileCenter), xs = at.map(p => p[0]), ys = at.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  let gap = Infinity;
  for (let p = 0; p < at.length; p++) for (let q = p + 1; q < at.length; q++) gap = Math.min(gap, Math.hypot(at[p][0] - at[q][0], at[p][1] - at[q][1]));
  const apart = FAR_ICON.merge * 1.25 / Math.max(gap, 0.5), z = Math.max(cam.zoom * 1.4, Math.min(apart < CFG.cityZoom / FAR_BAND ? apart : CFG.detailZoom * 1.2, cw / (x1 - x0 + 8), (ch - 230) / (y1 - y0 + 8)));
  const x = (x0 + x1) / 2, y = (y0 + y1) / 2, w = worldXY(x, y);
  if (w === HOME) { stopFollow(); camRide = null; flyCam(x, y, z); return; }
  followBody(w.key, { zoom: z, quiet: true });
  cam.offX = x - w.gx; cam.offY = y - w.gy; applyFollow();
}
function drawFarIcons(z) {
  const alpha = farIconAlpha(z) * ctx.globalAlpha;
  if (alpha <= 0) return;
  const s = farIconSize(z);
  ctx.save(); ctx.globalAlpha = alpha;
  for (const g of farIconGroups(z)) {
    if (g.hide) continue;
    const c = g.who > 0 ? playerCol(g.who - 1) : null;
    if (!c) continue;
    const [sx, sy] = toScreen(g.x, g.y);
    if (sx < -2 * s || sy < -2 * s || sx > cw + 2 * s || sy > ch + 2 * s) continue;
    ctx.save(); ctx.translate(sx, sy);
    ctx.fillStyle = 'rgba(12,16,24,0.92)'; ctx.beginPath(); ctx.arc(0, 0, s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgb(${c[0]},${c[1]},${c[2]})`; ctx.lineWidth = s * 0.26; ctx.beginPath(); ctx.arc(0, 0, s * 0.84, 0, Math.PI * 2); ctx.stroke();
    if (g.type === 'nuke') siloSymNuke(ctx, s * 0.66);
    else if (g.type === 'silo') siloSymMissile(ctx, s * 0.66);
    else farIconPicture(ctx, g.type, g.i, s, g.l);
    if (g.n > 1) {                                 // how many buildings this icon stands for, in its top-right corner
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
// Every player's capital (see stepCapitals): a gold star with a dark edge, outlined in its nation's colour. From far out
// (towns are dots, the planet small) it sits on the town's dot, so you can see where each nation's heart is; up close
// it stands on top of the city's picture. Coming in, the capital's own name shows small under the star. Drawing only.
function capitalStar(g, r, col) {
  g.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + k * Math.PI / 5, q = k & 1 ? r * 0.46 : r;
    if (k) g.lineTo(Math.cos(a) * q, Math.sin(a) * q); else g.moveTo(Math.cos(a) * q, Math.sin(a) * q);
  }
  g.closePath();
  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(12,14,20,0.95)'; g.lineWidth = Math.max(2.5, r * 0.62); g.stroke();
  g.strokeStyle = `rgb(${col[0]},${col[1]},${col[2]})`; g.lineWidth = Math.max(1.2, r * 0.3); g.stroke();
  const grad = g.createLinearGradient(0, -r, 0, r);
  grad.addColorStop(0, '#fff1a8'); grad.addColorStop(0.55, '#f6c945'); grad.addColorStop(1, '#d99a1c');
  g.fillStyle = grad; g.fill();
}
const CAP_NAMES = new Map();                       // (a capital's name, worked out once per world and tile)
function drawCapitals(z) {
  const far = lodA(z, LOD.towns);                 // (they come and go with the towns' dots)
  if (far <= 0) return;
  const up = zIn(z, CFG.cityZoom, FAR_BAND), named = zIn(z, LOD.near), a0 = ctx.globalAlpha;
  const r = z < 0.3 ? 5 : clamp(5 + z * 0.45, 5.5, 10);
  for (const b of game.buildings) {
    if (!b.capital || b.type !== 'settlement' || owner[b.i] !== b.capital) continue;
    const [cx, cy] = toScreen(...tileCenter(b.i)), lvl = settlementLevel(b);
    // up close, on top of the city's picture (drawn centred 0.2 tiles up, plus its lift, citySpriteSize across)
    const top = z * (0.2 + citySpriteLift(b, lvl)) + citySpriteSize(b, lvl, z * popScale(b)) / 2 + r * 0.2;
    const sx = cx, sy = cy - up * top;
    if (sx < -60 || sy < -30 || sx > cw + 60 || sy > ch + 40) continue;
    ctx.save(); ctx.translate(sx, sy); ctx.globalAlpha = a0 * far;
    capitalStar(ctx, r, playerCol(b.capital - 1));
    ctx.restore();
    if (named > 0) {
      const fs = Math.round(clamp(9 + z * 0.2, 10, 13));
      ctx.globalAlpha = a0 * named;
      ctx.font = `700 ${fs}px 'Segoe UI', Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(12,14,20,0.9)';
      const key = SEED + ':' + b.i, name = CAP_NAMES.get(key) || CAP_NAMES.set(key, capitalName(b)).get(key), ty = sy + r + 2;
      ctx.strokeText(name, sx, ty); ctx.fillStyle = '#ffe7a0'; ctx.fillText(name, sx, ty);
      ctx.globalAlpha = a0;
    }
  }
  ctx.textBaseline = 'alphabetic';
}
function drawTownCentres(z) {
  if (z < 0.15) return;
  const zc = z * cam.cos, zs = z * cam.sin, hw = cw / 2, hh = ch / 2, ox = cam.x - 0.5, oy = cam.y - 0.5;
  // far out a dot, closer its centre pixel on its houses; around LOD.near the one fades into the other
  const hIn = zIn(z, LOD.near), dots = hIn < 1, near = hIn > 0, hit = new Path2D(), byCol = {}, a0 = ctx.globalAlpha;
  const cs = housePx(z) * 1.5, cCalm = new Path2D(), cHit = new Path2D(), cDent = new Path2D(), sn = v => Math.round(v * dpr) / dpr;   // (cs: a ruin's square is a bit bigger than this)
  const dent = new Path2D();                       // damaged cities: the hit points they've lost, dark red from the top
  // the middle view: each city's own centre picture, small, over its pixel blob (as rigs and cabins show theirs there);
  // it comes in as soon as a town shows its houses (so you can tell a Village from a Megalopolis on the map) and hands
  // over to the full city where that takes over
  const iconA = zIn(z, LOD.near) * (1 - zIn(z, CFG.detailZoom, FAR_BAND)), icons = [];
  const ruins = new Path2D(), cracks = new Path2D();   // ruins: a dark, broken square (from close up: their sprite)
  for (const b of game.buildings) {
    if (b.type === 'ruin') {
      if (!dots && z >= CFG.cityZoom * FAR_BAND) continue;
      const dx = b.i % W - ox, dy = ((b.i / W) | 0) - oy;
      let cx = dx * zc - dy * zs + hw, cy = dx * zs + dy * zc + hh;
      if (b.i >= HOME_END) [cx, cy] = toScreen(b.i % W + 0.5, ((b.i / W) | 0) + 0.5);
      if (cx < -20 || cy < -20 || cx > cw + 20 || cy > ch + 20) continue;
      const d = lerp(clamp(2 + z * 0.8 + cityBulk(b) * 0.4, 2.5, 6), cs * 1.25, hIn), x = Math.round(cx - d / 2), y = Math.round(cy - d / 2);   // (from its dot's size to its square's)
      ruins.rect(x, y, d, d);
      if (d >= 4) { cracks.moveTo(x + d * 0.15, y + d * 0.2); cracks.lineTo(x + d * 0.5, y + d * 0.55); cracks.lineTo(x + d * 0.4, y + d * 0.9); cracks.moveTo(x + d * 0.5, y + d * 0.55); cracks.lineTo(x + d * 0.88, y + d * 0.4); }
      continue;
    }
    if (b.type !== 'settlement') continue;
    const fire = underFire(b), away = b.i >= HOME_END;
    if (!near && !fire && !away && !(b.harm > 0.02)) continue;   // (its dot is in the far layer)
    const dx = b.i % W - ox, dy = ((b.i / W) | 0) - oy;
    let cx = dx * zc - dy * zs + hw, cy = dx * zs + dy * zc + hh;
    if (b.i >= HOME_END) [cx, cy] = toScreen(b.i % W + 0.5, ((b.i / W) | 0) + 0.5);
    if (cx < -20 || cy < -20 || cx > cw + 20 || cy > ch + 20) continue;
    if (dots) {
      const d = dotSize(b, z), x = Math.round(cx - d / 2), y = Math.round(cy - d / 2);
      if (fire) hit.rect(x - 0.5, y - 0.5, d + 1, d + 1);
      else if (away) { const c = dotCol(b); (byCol[c] || (byCol[c] = new Path2D())).rect(x, y, d, d); }
      if (b.harm > 0.02) dent.rect(x - 0.5, y - 0.5, d + 1, (d + 1) * Math.max(0.35, b.harm));
    }
    if (!near) continue;
    if (!fire && iconA > 0) icons.push(b);         // (one being shelled keeps its blinking red pixel instead)
    const sx = sn(cx - z / 2), sy = sn(cy - z / 2), s = Math.max(1 / dpr, sn(cx + z / 2) - sx);   // its own map pixel, no frame
    (fire ? cHit : cCalm).rect(sx, sy, s, s);
    if (b.harm > 0.02) cDent.rect(sx, sy, s, s * b.harm);
  }
  ctx.globalAlpha = a0 * zOld(zIn(z, CFG.cityZoom, FAR_BAND));   // (a ruin's square gives way to its sprite in the far layer)
  ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(20,16,14,0.95)'; ctx.stroke(ruins);
  ctx.fillStyle = '#5a524b'; ctx.fill(ruins);
  ctx.strokeStyle = '#211b18'; ctx.stroke(cracks);
  ctx.globalAlpha = a0;
  if (dots) {
    ctx.globalAlpha = a0 * zOld(hIn);
    for (const c in byCol) { ctx.fillStyle = c; ctx.fill(byCol[c]); }
    ctx.fillStyle = `rgba(255,122,107,${0.6 + 0.4 * Math.sin(performance.now() / 160)})`; ctx.fill(hit);
    ctx.fillStyle = 'rgba(110,22,18,0.85)'; ctx.fill(dent);
  }
  if (near) {
    ctx.globalAlpha = a0 * zNew(hIn);
    ctx.fillStyle = '#f2d98a'; ctx.fill(cCalm);
    ctx.fillStyle = '#ff7a6b'; ctx.fill(cHit);
    ctx.fillStyle = 'rgba(110,22,18,0.9)'; ctx.fill(cDent);
  }
  if (icons.length) {
    ctx.save(); ctx.imageSmoothingEnabled = true; ctx.globalAlpha = a0 * iconA;
    for (const b of icons) {
      const lvl = settlementLevel(b), ras = RAS[settleSprite(b, lvl)];
      if (!ras) continue;
      const S = Math.max(citySpriteSize(b, lvl, z), 12 + cityBulk(b, lvl) * 2.5), [sx, sy] = toScreen(...tileCenter(b.i));   // (zoomed out: bigger cities bigger)
      const y = sy - citySpriteLift(b, lvl) * z;
      ctx.drawImage(ras[S * dpr > 44 ? 0 : 1], sx - S / 2, y - S / 2, S, S);
    }
    ctx.restore();
  }
  ctx.globalAlpha = a0;
}
function reachRing(i, color, z, dash = [7, 6], R = CFG.settlement.reach, bags = false) {
  const [sx, sy] = toScreen(...tileCenter(i));
  ctx.beginPath(); ctx.arc(sx, sy, (R + 0.5) * z, 0, Math.PI * 2);
  if (bags) {                                      // a turret's: the ground it holds shaded, a dashed line of sandbags round it
    ctx.fillStyle = color === BAG_RING ? 'rgba(111,122,74,0.13)' : 'rgba(255,122,107,0.08)'; ctx.fill();
    ctx.setLineDash([9, 6]); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(78,62,36,0.85)'; ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = color; ctx.stroke(); ctx.setLineDash([]);
    return;
  }
  ctx.setLineDash(dash); ctx.lineWidth = 1.8; ctx.strokeStyle = color; ctx.stroke(); ctx.setLineDash([]);
}
const BAG_RING = '#e3c58d';                        // (the light top of a sandbag)
// Many overlapping range circles drawn as ONE shape: the area they cover together, filled once, and only the
// outer edge stroked (each circle's arcs that no other circle covers). circles = [[sx, sy, r], ...] on screen.
function unionRings(circles, { color, dash = [7, 6], width = 1.8, fill = null }) {
  const C = [], pad = width + 40;                  // (room for the screen shake)
  for (const c of circles) {
    const [x, y, r] = c;
    if (r <= 0 || x + r < -pad || y + r < -pad || x - r > cw + pad || y - r > ch + pad) continue;   // wholly off screen: it can only hide arcs that are off screen too
    if (Math.hypot(Math.max(x, cw - x), Math.max(y, ch - y)) + pad < r) {   // covers the whole screen: no edge on it
      if (fill) { ctx.fillStyle = fill; ctx.fillRect(-pad, -pad, cw + 2 * pad, ch + 2 * pad); }
      return;
    }
    if (!C.some(o => Math.abs(o[0] - x) < 0.5 && Math.abs(o[1] - y) < 0.5 && Math.abs(o[2] - r) < 0.5)) C.push(c);
  }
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
      const [x2, y2, r2] = C[j], d2 = (x2 - x) ** 2 + (y2 - y) ** 2;
      if (d2 >= (r + r2) ** 2) continue;           // apart
      const d = Math.sqrt(d2);
      if (d + r <= r2) return;                     // swallowed whole by a bigger circle: no edge of its own
      if (d + r2 <= r) continue;                   // the other one sits inside this one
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
  const cid = sideOf(i), kinds = CFG.buildings[type].on, upgrade = type === 'rig' && !!building[i];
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
  const b = best.b, who = countryAt(b.i), cap = settlementCap(b), pop = b.pop || 0;
  const r = ringGeom(b, z)[2] + 2;                 // just below the ring the pointer puts round it
  const pw = owner[b.i] && poweredHousing(cityLevel(b), b.i) > 0 ? ` (${pctShort(poweredShare(who))}% powered)` : '';
  if (z >= LOD.near && b !== inspected && !mineOf(b)) reachRing(b.i, 'rgba(242,193,78,0.7)', z, [5, 6], zoneOf(b));   // the land it protects (yours: once you pick it)
  const capital = b.capital && b.capital === owner[b.i] ? `★ ${capitalName(b)}, capital of ${nationOf(b.capital - 1)} · ` : '';
  pill(best.sx, best.sy + r + 16, `${capital}${cityName(b)}${pw} · ${fmtNum(pop)} / ${Math.round(cap)} people${b.harm > 0.005 ? ` · ${hpText(b)} hit points, ${hitsToFall(b, 'missile', true)} of ${cityHits(b)} missiles to destroy` : ''}${underFire(b) ? ` · under attack, not growing (${fireLeft(b)}s)` : ''}`, { dot: OWN_HEX, size: 11 });
}

// how far a building reaches, as a ring: [colour, dash, tiles, sandbags?], or null (collectors gather, weapons fire)
function reachOf(b) {
  if (CFG.buildings[b.type].on) return ['#f2c14e', [5, 5], CFG.collectorReach];
  if ((b.type === 'port' || b.type === 'station' || b.type === 'pad') && onLine(b.i, b.type)) return ['#7fc8ff', [3, 5], CFG.joinReach];   // a new one inside joins its line
  if (b.type === 'mortar') return ['#f2c14e', [4, 5], CFG.weapons.shell.range];
  if (b.type === 'turret') return turLv(b).stops ? ['#ff5a2e', [], turretRange(b)] : [BAG_RING, [4, 5], turretRange(b), true];   // (a Fortress turret's: a solid red line, nobody gets over it)
  if (b.type === 'airdef') return ['#f2c14e', [6, 5], CFG.airDefense.range];
  return null;
}
// a building's reach: yours once you pick it (its card is open); someone else's, which you can't pick, as you point at it
function drawReachHover(z) {
  if (game.tool || game.aiming || blueprint || dest) return;
  const sel = kindOf(inspected) === 'building' && inspected.type !== 'settlement' ? inspected : null, ro = sel && reachOf(sel);
  if (ro) reachRing(sel.i, ro[0], z, ro[1], ro[2], ro[3]);
  if (!mouse.in || pointingAtBody()) return;
  const t = hoverTile();
  if (!t || !building[t.i] || building[t.i] === BLD_CODE.settlement) return;   // (drawSettlementHover rings a city's zone)
  const b = buildingAt(t.i), r = b && b !== sel && !mineOf(b) && reachOf(b);
  if (r) reachRing(t.i, r[0], z, r[1], r[2], r[3]);
}

function drawSelection(z) {
  // buildings picked for copying: the same corner brackets round each
  if (game.selection.length) {
    const r = Math.max(z * 0.72, 5);
    for (const i of game.selection) { const [sx, sy] = toScreen(...tileCenter(i)); cornerBrackets(sx - r, sy - r, sx + r, sy + r, '#f2c14e', 1, z < 8 ? 1.5 : 2); }
  }
  // paste preview following the cursor
  if (blueprint && (blueprint.at || (mouse.in && !mouse.dragged)) && !game.tool) {
    const t = pasteSpot();
    if (t) {
      for (const o of pastePlan(t.x, t.y).tiles) {
        if (!inb(o.x, o.y)) continue;
        const [sx, sy] = toScreen(o.x, o.y);
        ctx.fillStyle = o.ok ? 'rgba(123,211,137,0.32)' : 'rgba(255,122,107,0.32)';
        ctx.fillRect(sx, sy, z, z);
        if (z >= CFG.cityZoom) drawSprite(skinOf(o.type, idx(o.x, o.y)), o.x + 0.5, o.y + 0.5, z * spriteTiles(o.type), 0.55);
      }
    }
  }
  // the box being dragged
  if (mouse.selecting) {
    const x = Math.min(mouse.sx, mouse.x), y = Math.min(mouse.sy, mouse.y);
    const w = Math.abs(mouse.x - mouse.sx), h = Math.abs(mouse.y - mouse.sy);
    ctx.fillStyle = 'rgba(242,193,78,0.12)'; ctx.fillRect(x, y, w, h);
    ctx.setLineDash([6, 4]); ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.5, y + 0.5, w, h); ctx.setLineDash([]);
  }
}

// country names written across their territory when you're zoomed out (hidden up close, where you see the details)
// Outlined text, drawn once into a small image and reused while the words, size and colour stay the same.
// Outlined, letter-spaced text is one of the slowest things a canvas draws; stamping an image is cheap.
const TEXT_IMG = new Map();
function textImage(text, weight, size, spacing, lw, color) {
  size = Math.round(size * 2) / 2;                   // half-pixel steps, so zooming doesn't make a new image every frame
  const key = textKey(text, weight, size, spacing, lw, color);
  let im = TEXT_IMG.get(key);
  if (im) return im;
  if (TEXT_IMG.size > 1500) { let n = 750; for (const k of TEXT_IMG.keys()) { if (!n--) break; TEXT_IMG.delete(k); } }   // the population numbers keep changing: forget the older half now and then
  const font = `${weight} ${size}px 'Segoe UI', Inter, Arial, sans-serif`;
  ctx.save(); ctx.font = font; ctx.letterSpacing = `${spacing}px`;
  const w = Math.ceil(ctx.measureText(text).width + spacing + lw * 2 + 4), h = Math.ceil(size * 1.5 + lw * 2);
  ctx.restore();
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr);
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  g.font = font; g.letterSpacing = `${spacing}px`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = lw; g.strokeStyle = 'rgba(10,14,24,0.75)'; g.strokeText(text, w / 2, h / 2);
  g.fillStyle = color; g.fillText(text, w / 2, h / 2);
  im = { c, w, h };
  TEXT_IMG.set(key, im);
  return im;
}
const POP_SHOWN = new WeakMap();                    // country -> the population text on its label right now
const stampText = (im, x, y) => ctx.drawImage(im.c, x - im.w / 2, y - im.h / 2, im.w, im.h);

// A label's size follows the zoom, and a new image for every label at every step of a zoom was most of a zooming
// frame's work. So labels come in a ladder of sizes 10% apart, and each is drawn at the rung nearest its size,
// stretched or shrunk the last few percent: zooming reuses the same few images. (spacing: letter spacing per px of size)
// While the zoom is still moving, a label takes an image already made at a nearby rung if there is one (up to four
// rungs off): mid-zoom it makes no new images at all, only once the zoom has stopped somewhere new.
const textKey = (text, weight, size, spacing, lw, color) => `${text}|${weight}|${Math.round(size * 2) / 2}|${spacing}|${lw}|${color}|${dpr}`;
let labelZ = 0, labelZAt = 0;
// Making an image is slow, and when a zoom stops every name on the map wants a new one: so only so much time a frame goes
// into them (labelLeft, ms: see drawCountryLabels). Until its turn a name keeps the nearest size it has, or, if it has none, waits.
let labelLeft = Infinity;
const RUNGS = [0]; for (let d = 1; d <= 12; d++) RUNGS.push(-d, d);
function stampLabel(text, weight, size, spacing, lw, color, x, y) {
  const rung = Math.round(Math.log(size / 10) / Math.log(1.1));
  let q = 10 * 1.1 ** rung;
  const has = qq => TEXT_IMG.has(textKey(text, weight, qq, Math.round(qq * spacing), lw, color)), late = labelLeft <= 0;
  if (!has(q) && (late || performance.now() - labelZAt < 200)) {
    const d = RUNGS.find(d => (late || Math.abs(d) <= 4) && has(10 * 1.1 ** (rung + d)));
    if (d != null) q = 10 * 1.1 ** (rung + d);
    else if (late && !text.endsWith(' people')) return;   // (a count changes while you watch, and must not blink)
  }
  const t0 = has(q) ? 0 : performance.now();
  const im = textImage(text, weight, q, Math.round(q * spacing), lw, color), k = size / q;
  ctx.drawImage(im.c, x - im.w * k / 2, y - im.h * k / 2, im.w * k, im.h * k);
  if (t0) labelLeft -= performance.now() - t0;     // (a new image's first drawing is as slow as making it)
}
// ---------- the names on the map ----------
// Each name sits at its land's visual centre (the spot deepest inside it, not the middle of its outline), sized to the
// room there: the full title only where it fits, else the short name, smaller if it must. Names never overlap: your own
// country goes first, then the bigger ones; a name with no room loses its people count, then its player's name, then
// shrinks, then moves up or down inside its land, and only then hides. Far out only the names show; closer in, the
// player and the people under them.
const LABEL_MIN = 10;                              // the smallest name drawn (px)
const LABEL_SPOT = new WeakMap();                  // country -> { x, y, hw, hh, tiles, at }: the centre, and the room there (tiles)
// the spot deepest inside a piece of land: on a grid over it, the tile with the most room around it, a name being
// about four times as wide as it is tall (screen-side only: worked out again every few seconds, a few a frame)
function labelSpot(o, inside) {
  const n = Math.max(1, o.tiles), R = Math.ceil(Math.sqrt(n) * 0.8) + 2, cx = Math.floor(o.lx), cy = Math.floor(o.ly);
  const step = Math.max(1, Math.round(R / 7)), far = Math.ceil(Math.sqrt(n) * 1.6) + 4, jump = Math.max(1, Math.round(step / 3));
  const ray = (x, y, dx, dy) => {                // (a gap of a tile or two, a lake or a hill nobody owns, doesn't end it)
    let d = jump, last = 0;
    for (; d < far && d - last <= 2 + jump; d += jump) if (inside(x + dx * d, y + dy * d)) last = d;
    return last + jump / 2;
  };
  let best = null, bs = -Infinity;
  for (let y = cy - R; y <= cy + R; y += step) for (let x = cx - R; x <= cx + R; x += step) {
    if (!inside(x, y)) continue;
    const hw = Math.min(ray(x, y, -1, 0), ray(x, y, 1, 0)), hh = Math.min(ray(x, y, 0, -1), ray(x, y, 0, 1));
    const s = Math.min(hw, hh * 4) - Math.hypot(x - o.lx, y - o.ly) * 0.05;
    if (s > bs) { bs = s; best = { x: x + 0.5, y: y + 0.5, hw, hh }; }
  }
  return best || { x: o.lx, y: o.ly, hw: Math.sqrt(n) / 2, hh: Math.sqrt(n) / 2 };
}
const LABEL_W = new Map();
function labelWidth(text, size, spacing = 0.12, lw = 4) {   // how wide a stamped label is on screen (bold)
  let w = LABEL_W.get(text);
  if (w == null) {
    ctx.save(); ctx.font = "800 20px 'Segoe UI', Inter, Arial, sans-serif"; ctx.letterSpacing = '0px';
    w = ctx.measureText(text).width / 20; ctx.restore();
    if (LABEL_W.size > 3000) LABEL_W.clear();
    LABEL_W.set(text, w);
  }
  return size * (w + spacing * text.length) + lw * 2 + 4;
}
// next to the name of a side you have a truce with: a green shield; once the truce is broken, a red one split in half
const truceMarkOf = side => inTruce(side, 'p' + ME) ? 'ok' : game.truceBroken && game.truceBroken[tkey(side, 'p' + ME)] ? 'broken' : null;
function shieldPath() {
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(7.5, -6); ctx.lineTo(7.5, 0); ctx.quadraticCurveTo(7, 6.5, 0, 10);
  ctx.quadraticCurveTo(-7, 6.5, -7.5, 0); ctx.lineTo(-7.5, -6); ctx.closePath();
}
function truceMark(x, y, size, kind) {
  if (!kind) return;
  const k = clamp(size / 14, 0.8, 1.5);
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.lineJoin = 'round';
  const face = (fill, edge) => { shieldPath(); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = edge; ctx.lineWidth = 1.6; ctx.stroke(); };
  if (kind === 'ok') {
    face('#3fae5a', '#1d5a2c');
    ctx.strokeStyle = '#eafbe9'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-3.2, 0.5); ctx.lineTo(-0.8, 3); ctx.lineTo(3.6, -2.6); ctx.stroke();
  } else {
    // two halves along a jagged crack, pulled apart and tipped outwards
    const crack = [[0.5, -10], [-1.5, -5], [1.5, -1], [-1, 3], [0.8, 11]];
    for (const side of [-1, 1]) {
      ctx.save(); ctx.translate(side * 1.8, side * 0.4); ctx.rotate(side * 0.14);
      ctx.beginPath(); ctx.moveTo(side * 12, -12);
      for (const [cx, cy] of crack) ctx.lineTo(cx, cy);
      ctx.lineTo(side * 12, 12); ctx.closePath(); ctx.clip();
      face('#d9453a', '#6e1a14');
      ctx.restore();
    }
  }
  ctx.restore();
}
let cardClosedAt = -1e9;                           // when a card's X was last pressed
// where each rival's name was drawn this frame: a click or tap on it opens that rival's card (truce, or break it)
let LABEL_HITS = [];
// (pad: a wider area round each name, for a held finger: a hold is on purpose, so it may be a little off the name)
function labelHit(x, y, pad = 0) {
  for (let k = LABEL_HITS.length - 1; k >= 0; k--) { const h = LABEL_HITS[k]; if (x >= h.x0 - pad && x <= h.x1 + pad && y >= h.y0 - pad && y <= h.y1 + pad) return h.side; }
  return null;
}
function drawCountryLabels(z) {
  LABEL_HITS = [];
  if (z !== labelZ) { labelZ = z; labelZAt = performance.now(); }
  if (z < 0.15) return;
  const now = performance.now(), items = [], todo = [];
  const popText = (who, people) => {               // the population: a new number twice a second, so its image isn't redrawn 20 times a second
    const shown = POP_SHOWN.get(who);
    if (shown && (now - shown.at <= 500 || shown.n === Math.floor(people))) return shown.txt;
    const txt = `${fmtNum(people)} people`;
    POP_SHOWN.set(who, { txt, n: Math.floor(people), at: now });
    return txt;
  };
  const turned = Math.abs(cam.sin) > 0.3;          // (a turned map: rows of tiles don't run across the screen)
  const consider = (o, inside, it) => {
    const span = Math.sqrt(o.tiles) * z;           // rough on-screen size of its land
    if (span < 18) return false;
    const sp = LABEL_SPOT.get(o), s = sp || { x: o.lx, y: o.ly, hw: Math.sqrt(o.tiles) / 2, hh: Math.sqrt(o.tiles) / 2 };
    const [sx, sy] = toScreen(s.x, s.y);
    if (sx < -400 || sy < -200 || sx > cw + 400 || sy > ch + 200) return true;   // (off the screen: nothing to draw)
    if (!sp || now - sp.at > 5000 || Math.abs(o.tiles - sp.tiles) > sp.tiles * 0.06 + 4) todo.push([o, inside, !sp]);
    const hw = turned ? Math.min(s.hw, s.hh) : s.hw, hh = turned ? hw : s.hh;
    items.push(Object.assign(it, { o, span, sx, sy, roomW: Math.min(cw - 16, Math.max(2 * hw * z, span) + 24), roomH: Math.max(2 * hh * z, span * 0.5) + 12 }));
    return true;
  };
  for (let k = 0; k < game.countries.length; k++) {
    const c = game.countries[k];
    if (!c.alive || !c.tiles) continue;
    const pc = c.player !== ME ? playerCol(c.player) : null;   // another player's country: their name on it too, in their colour
    consider(c, (x, y) => x >= 0 && y >= 0 && x < W && y < H && countryOf[y * W + x] === k && owner[y * W + x] > 0, {
      mine: !pc, side: pc ? 'p' + c.player : null, who: pc ? playerName(c.player).toUpperCase() : null,
      col: pc ? `rgb(${pc.map(v => Math.round(v * 0.4 + 150)).join(',')})` : c.id === game.active ? '#ffffff' : 'rgba(214,228,255,0.88)',
      whoCol: pc ? `rgb(${pc.map(v => Math.round(v * 0.5 + 128)).join(',')})` : null, popCol: '#f2c14e', max: 26 });
  }
  // the deepest spots, worked out a few a frame (ones with none yet first)
  todo.sort((a, b) => b[2] - a[2]);
  for (const [o, inside, none] of todo) {
    if (!none && performance.now() - now > 1.5) break;
    if (none && performance.now() - now > 4) break;
    const s = labelSpot(o, inside);
    s.tiles = o.tiles; s.at = now - Math.random() * 1500;   // (spread out, so they don't all come due on one frame)
    LABEL_SPOT.set(o, s);
  }
  // each name's lines and size, then placed biggest first so none overlaps another
  items.sort((a, b) => (b.mine - a.mine) || (b.span - a.span));
  const placed = [], far = z < 1.2;               // far out: the names alone
  const hits = (x0, y0, x1, y1) => placed.some(p => x0 < p.x1 + 3 && x1 > p.x0 - 3 && y0 < p.y1 + 2 && y1 > p.y0 - 2);
  for (const it of items) {
    const o = it.o, full = o.full.toUpperCase(), short = o.short.toUpperCase(), mark = it.side && truceMarkOf(it.side);
    // the name at a size: the full title where it fits (not far out, not small), else the short one, smaller if it must
    const fit = (size, shortOnly) => {
      if (!far && !shortOnly && size >= 15 && labelWidth(full, size) <= it.roomW) return [full, size];
      const w = labelWidth(short, size);
      if (w <= it.roomW) return [short, size];
      const s2 = size * it.roomW / w;
      return s2 >= LABEL_MIN || it.mine || it.span > 60 ? [short, Math.max(LABEL_MIN, s2)] : null;
    };
    const lines = (size, withWho, withPop, shortOnly) => {
      const f = fit(size, shortOnly);
      if (!f) return null;
      const [text, s] = f, small = Math.max(9, s * 0.55), L = [{ t: text, s, col: it.col, h: s * 1.12 }];
      if (withWho && it.who) L.push({ t: it.who, s: small, col: it.whoCol, h: small * 1.25 });
      if (withPop) { const t = popText(o, o.people); L.push({ t, s: small, col: it.popCol, h: small * 1.25 }); }
      return L;
    };
    const size = clamp(Math.min(it.span * 0.2, it.roomH * 0.42), LABEL_MIN, it.max);
    const tries = [];
    if (!far && size >= 13) tries.push(lines(size, size >= 15, true));
    if (!far && size >= 13 && it.who) tries.push(lines(size, true, false));
    tries.push(lines(size, false, false), lines(size, false, false, true), lines(size * 0.8, false, false, true));
    let done = false;
    const T = tries.filter(Boolean);
    for (const L of T) {
      const tw = Math.max(...L.map(l => labelWidth(l.t, l.s))), ms = mark ? L[0].s * 1.4 : 0, H = L.reduce((a, l) => a + l.h, 0);
      if (L.length > 1 && H > it.roomH * 1.15) continue;   // (no room for the lines under it inside its land)
      // (a name near the screen's edge slides in, as far as its land allows)
      const slack = Math.max(0, (it.roomW - tw - ms) / 2, it.span * 0.45), w2 = (tw + ms) / 2;
      const x = clamp(clamp(it.sx, 4 + w2, cw - 4 - w2), it.sx - slack, it.sx + slack);
      const room = Math.max(0, it.roomH / 2 - H / 2);
      // (under the bar along the top: down a little, as far as its land allows)
      const cy = clamp(Math.max(it.sy, (TOUCH ? 96 : 66) + H / 2), it.sy - room, it.sy + room);
      for (const dy of [0, -Math.min(room, H * 0.9), Math.min(room, H * 0.9)]) {
        const y0 = cy + dy - H / 2, x0 = x - w2, x1 = x + w2, y1 = y0 + H;
        if ((x0 < 0 || x1 > cw) && !(it.mine && L === T[T.length - 1])) break;   // (cut off by the screen's edge: shorter, or not at all)
        if (hits(x0, y0, x1, y1)) { if (!room) break; continue; }
        placed.push({ x0, y0, x1, y1 });
        let y = y0;
        for (const l of L) { stampLabel(l.t, 800, l.s, l === L[0] ? 0.12 : 0.08, l === L[0] ? 4 : 3, l.col, x + ms / 2, y + l.h / 2); y += l.h; }
        if (mark) truceMark(x0 + ms * 0.45, y0 + L[0].h / 2, L[0].s, mark);
        if (it.side) LABEL_HITS.push({ side: it.side, x0: x0 - 4, x1: x1 + 4, y0: Math.min(y0 - 4, TOUCH ? (y0 + y1) / 2 - 22 : y0 - 4), y1: Math.max(y1 + 4, TOUCH ? (y0 + y1) / 2 + 22 : y1 + 4) });
        done = true; break;
      }
      if (done) break;
    }
  }
}

function nearestFrontier(tx, ty) {
  let best = null, bd = Infinity;
  for (const i of frontier) {
    const d = (i % W - tx) ** 2 + (((i / W) | 0) - ty) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best == null ? [tx, ty] : [best % W + 0.5, ((best / W) | 0) + 0.5];
}

// placing a cabin, camp or rig: every resource tile of yours on screen, grey where a collector already works it and
// glowing yellow where nothing does yet, with the reach of the ones you have. Shown without hovering (phones too).
function drawWorkedTiles(type, z) {
  const kinds = CFG.buildings[type].on;
  if (!kinds || z < 4) return;
  for (const V of viewRanges()) drawWorkedRange(type, kinds, z, V);
}
function drawWorkedRange(type, kinds, z, { x0, y0, x1, y1 }) {
  const pulse = 0.55 + 0.35 * Math.sin(performance.now() / 260);
  ctx.lineWidth = Math.max(1.5, z / 10);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const t = y * W + x;
    if (owner[t] !== ME + 1 || depositOf[t] < 0 || !kinds.includes(deposits[depositOf[t]].type)) continue;
    const [sx, sy] = toScreen(x, y);
    if (isHarvested(t) && type !== 'rig') { ctx.fillStyle = 'rgba(40,46,56,0.35)'; ctx.fillRect(sx, sy, z, z); }
    else { ctx.strokeStyle = `rgba(255,214,90,${pulse})`; ctx.strokeRect(sx + 1, sy + 1, z - 2, z - 2); }
  }
  const mine = game.buildings.filter(b => owner[b.i] === ME + 1 && CFG.buildings[b.type].on && CFG.buildings[b.type].on.some(k => kinds.includes(k)));
  if (mine.length) unionRings(mine.map(b => ringAt(b.i, CFG.collectorReach, z)), { color: 'rgba(255,255,255,0.45)', dash: [3, 6] });
}
// placing a star dock: the whole patch it needs, each tile green if it's clear ground of yours, red if not
function drawDockSpan(i, z) {
  const D = DOCK_SPAN, x = i % W, y = (i / W) | 0;
  for (let dy = -D.h; dy <= D.h; dy++) for (let dx = -D.w; dx <= D.w; dx++) {
    if (!inb(x + dx, y + dy)) continue;
    const t = idx(x + dx, y + dy), ok = owner[t] && owner[t] === owner[i] && !building[t];
    const [sx, sy] = toScreen(x + dx, y + dy);
    ctx.fillStyle = ok ? 'rgba(123,211,137,0.22)' : 'rgba(255,122,107,0.35)'; ctx.fillRect(sx, sy, z, z);
  }
  const [ax, ay] = toScreen(x - D.w, y - D.h);
  ctx.strokeStyle = 'rgba(255,179,71,0.9)'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
  ctx.strokeRect(ax, ay, (2 * D.w + 1) * z, (2 * D.h + 1) * z); ctx.setLineDash([]);
}
// the first end of a bridge being built: a green tile with a pulsing ring, the handle the other end is dragged from
function drawBridgeStart(i, z) {
  const [sx, sy] = toScreen(i % W, (i / W) | 0), cx = sx + z / 2, cy = sy + z / 2, r = Math.max(10, z * 0.9);
  ctx.fillStyle = 'rgba(123,211,137,0.3)'; ctx.fillRect(sx, sy, z, z);
  ctx.strokeStyle = '#7bd389'; ctx.lineWidth = 2; ctx.strokeRect(sx, sy, z, z);
  const pulse = 0.55 + 0.45 * Math.sin(performance.now() / 260);
  ctx.strokeStyle = `rgba(123,211,137,${pulse})`; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, r + 4 * pulse, 0, Math.PI * 2); ctx.stroke();
}
function drawBuildPreview(z) {
  if (game.tool) drawWorkedTiles(game.tool, z);
  if (game.tool === 'bridge' && game.bridgeStart != null && !mouse.in) return drawBridgeStart(game.bridgeStart, z);   // (a phone between drags)
  if (game.tool === 'wall') return drawWallGhost(z);
  if (!game.tool || !mouse.in) return;
  const type = game.tool, t = placeSpot(type, hoverTile());
  if (!t) return;
  const box = (i, ok) => {
    const [sx, sy] = toScreen(i % W, (i / W) | 0);
    ctx.fillStyle = ok ? 'rgba(123,211,137,0.3)' : 'rgba(255,122,107,0.3)'; ctx.fillRect(sx, sy, z, z);
    ctx.strokeStyle = ok ? '#7bd389' : '#ff7a6b'; ctx.lineWidth = 2; ctx.strokeRect(sx, sy, z, z);
  };
  if (type === 'bridge') {                         // the start you picked, and the span to where you're aiming
    const st = game.bridgeStart;
    if (st == null) return box(t.i, !!owner[t.i]);
    const p = bridgePlan(st, t.i), C = p.s != null && owner[p.s] ? countryAt(p.s) : null;
    const ok = !p.why && C && !missingFor(p.cost, C);
    drawBridgeStart(st, z);
    if (p.b >= 0 && p.b != null) { drawBridge(p.s, p.b, z, ok ? '#7bd389' : '#ff7a6b'); box(p.b, ok); }
    else if (p.tiles && p.tiles.length) drawBridge(p.s, p.tiles[p.tiles.length - 1], z, '#ff7a6b');
    return;
  }
  const plan = planFor(t.i, type);
  const ok = !canBuild(t.i, type) && !missingFor(totalCost(type, plan, t.i), countryAt(t.i) || activeCountry());
  if (plan && plan.path) strokeRoute(plan.path, type === 'station' ? 'rail' : 'sea', z, true);
  if (type === 'settlement') drawReachPreview(t.i, z);
  if (CFG.buildings[type].on) drawHarvestPreview(t.i, type, z);
  if (type === 'port' || type === 'station' || type === 'pad')   // the join rings of your ports (stations, pads) on a line nearby: one built inside adds a ship (train, shuttle) to it
    for (const i of type === 'port' ? game.ports : type === 'pad' ? game.buildings.filter(b => b.type === 'pad').map(b => b.i) : game.stations)
      if (isMine(i) && Math.abs(i % W - t.x) < 40 && Math.abs(((i / W) | 0) - t.y) < 40 && onLine(i, type)) reachRing(i, '#7fc8ff', z, [3, 5], CFG.joinReach);
  if (type === 'mortar') reachRing(t.i, '#7bd389', z, [4, 5], CFG.weapons.shell.range);
  if (type === 'turret') reachRing(t.i, BAG_RING, z, [4, 5], CFG.turret.levels[0].range, true);
  if (type === 'dock') drawDockSpan(t.i, z);
  if (CFG.buildings[type].defense) {              // what it would cover, and what your other air defenses already do
    unionRings(game.buildings.filter(b => b.type === 'airdef' && owner[b.i]).map(b => ringAt(b.i, CFG.airDefense.range, z)),
      { color: 'rgba(255,255,255,0.3)', dash: [3, 7] });
    reachRing(t.i, '#7bd389', z, [6, 5], CFG.airDefense.range);
  }
  const [sx, sy] = toScreen(t.x, t.y);
  ctx.fillStyle = ok ? 'rgba(123,211,137,0.3)' : 'rgba(255,122,107,0.3)';
  ctx.fillRect(sx, sy, z, z);
  ctx.strokeStyle = ok ? '#7bd389' : '#ff7a6b'; ctx.lineWidth = 2;
  ctx.strokeRect(sx, sy, z, z);
  if (barDrag && barDrag.moved) {                  // touch: the ghost floats above the finger; a ring on the exact tile and a thin line down to the finger
    const cx = sx + z / 2, cy = sy + z / 2, r = Math.max(z * 0.75, 9);
    ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2; ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 3;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(cx, cy + r); ctx.lineTo(barDrag.fx, barDrag.fy - 14); ctx.stroke();
    ctx.restore();
  }
  if (z < CFG.cityZoom) {                          // zoomed out a tile is a speck: the building's picture in a ring, green where it can go
    const s = farIconSize(z) + 3;
    ctx.save(); ctx.translate(sx + z / 2, sy + z / 2);
    ctx.fillStyle = 'rgba(12,16,24,0.92)'; ctx.beginPath(); ctx.arc(0, 0, s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = ok ? '#7bd389' : '#ff7a6b'; ctx.lineWidth = s * 0.26; ctx.beginPath(); ctx.arc(0, 0, s * 0.84, 0, Math.PI * 2); ctx.stroke();
    farIconPicture(ctx, type, t.i, s);
    ctx.restore();
  }
  if (z >= CFG.cityZoom) {                         // the building itself, faded, at the size it will really be
    ctx.save(); ctx.globalAlpha = 0.6;
    try {
      if (type === 'nuclear' || type === 'fusion') {   // the big plants: drawn as they will stand, towers, sea pipe and all
        if (!PREVIEW_B || PREVIEW_B.i !== t.i || PREVIEW_B.type !== type) PREVIEW_B = { i: t.i, type };
        if (type === 'fusion') drawFusion(PREVIEW_B, z, 1); else drawNuclear(PREVIEW_B, z, 1);
      } else if (type === 'pad') drawSprite(skinOf(type, t.i), t.x + 0.5, t.y + 0.5, RAS.padDeck ? rocketSize(z) : z * spriteTiles(type));
      else drawSprite(skinOf(type, t.i), t.x + 0.5, t.y + 0.5, z * spriteTiles(type));
    } finally { ctx.restore(); }
  }
}
let PREVIEW_B = null;                              // the would-be plant the placing preview draws (kept, so its sea side is worked out once)
