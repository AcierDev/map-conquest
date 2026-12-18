'use strict';
// ======================================================================
// terrain image
// ======================================================================
const terrainCanvas = document.createElement('canvas');
function paintTerrain() {
  terrainCanvas.width = W; terrainCanvas.height = H;
  const g = terrainCanvas.getContext('2d');
  const img = g.createImageData(W, H), d = img.data;
  const SHALLOW = [96, 152, 192], DEEP = [55, 108, 158];
  const GR_LO = [166, 199, 122], GR_HI = [182, 194, 132], HILL = [212, 192, 148];
  const DS_A = [231, 210, 152], DS_B = [212, 186, 124];
  const MT_LO = [150, 146, 136], MT_HI = [240, 240, 236];
  const FOREST_A = [78, 126, 60], FOREST_B = [98, 146, 72], STONE = [168, 172, 176], IRON = [156, 98, 74];
  for (let i = 0; i < N; i++) {
    const x = i % W, y = (i / W) | 0;
    let c;
    const b = biome[i];
    if (b === VOID) { d[i * 4 + 3] = 0; continue; }   // transparent: space shows through
    if (b === OCEAN) {
      c = mix(SHALLOW, DEEP, clamp(oceanDist[i] / 16, 0, 1));
    } else if (b === GRASS) {
      const h = clamp((elev[i] - seaLevel) / (mtnLevel - seaLevel), 0, 1);
      c = mix(GR_LO, GR_HI, h);
      if (detail[i] > 0.58 && h > 0.3) c = mix(c, HILL, clamp((detail[i] - 0.58) * 3.5, 0, 0.75));
    } else if (b === DESERT) {
      c = mix(DS_A, DS_B, clamp((detail[i] - 0.3) * 1.6, 0, 1));
    } else if (b === ICE) {
      // polar ice sheet: pale blue, a little brighter on higher ground, with darker crevasses
      c = mix([188, 212, 232], [234, 243, 250], clamp((elev[i] - seaLevel) * 2.2 + (detail[i] - 0.5) * 0.6, 0, 1));
      if (detail[i] > 0.6 && detail[i] < 0.63) c = mix(c, [140, 172, 204], 0.6);
    } else if (onMoon(i)) {
      const o = ((y - MOON_Y0) * MOON_S + x - MOON_X0) * 4;
      c = [moonRGB[o], moonRGB[o + 1], moonRGB[o + 2]];
    } else if (b === WALL) {
      // bright cliff top on the inside, colder blue toward the drop into space, with cracks
      c = mix([248, 251, 253], [150, 178, 206], clamp(iceT[i] * 0.9 + (detail[i] - 0.5) * 0.4, 0, 1));
      if (detail[i] > 0.62) c = mix(c, [190, 212, 232], 0.7);
    } else {
      const h = clamp((elev[i] - mtnLevel) / (maxElev - mtnLevel + 1e-6), 0, 1);
      c = mix(MT_LO, MT_HI, clamp(h * 1.2 + (detail[i] - 0.5) * 0.5, 0, 1));
    }
    const dep = depositOf[i];
    if (dep >= 0) {
      const t = deposits[dep].type;
      if (t === 'forest') c = hash2(x, y, SEED + 1) > 0.5 ? FOREST_A : FOREST_B;
      else if (t === 'stone') c = mix(STONE, [120, 124, 128], hash2(x, y, SEED + 2) * 0.5);
      else if (t === 'ice') {                     // polar ice, like your world's caps: drifts of white and pale blue, with crevasses
        c = mix([196, 216, 234], [242, 247, 251], clamp((detail[i] - 0.5) * 2.2 + 0.55 + (hash2(x, y, SEED + 6) - 0.5) * 0.15, 0, 1));
        if (detail[i] > 0.6 && detail[i] < 0.625) c = mix(c, [140, 172, 204], 0.65);
      }
      else if (t === 'helium') c = mix([150, 156, 172], [182, 188, 206], hash2(x, y, SEED + 7));   // pale silver dust
      else if (t === 'uranium' && onMoon(i)) c = mix([58, 74, 56], [88, 106, 72], hash2(x, y, SEED + 5));   // dull green-black ore: no glow on the Moon
      else if (t === 'uranium') c = hash2(x, y, SEED + 4) < 0.45 ? mix([150, 255, 90], [200, 255, 120], hash2(x, y, SEED + 5))   // glowing green ore
        : mix([46, 52, 50], [64, 70, 66], hash2(x, y, SEED + 5));   // in near-black rock: nothing else on the map looks like it
      else c = mix(IRON, [110, 66, 50], hash2(x, y, SEED + 3) * 0.5);
    }
    if (nuked[i]) c = wasteCol(x, y);              // nuked wasteland (see scarLand)
    if (boiled[i]) c = seabedCol(x, y);            // a sea a fusion blast boiled dry (see boilSea)
    const j = onMoon(i) && dep < 0 ? 0 : (hash2(x, y, SEED + 9) - 0.5) * (b === OCEAN ? 4 : 10);
    const o = i * 4;
    d[o] = c[0] + j; d[o + 1] = c[1] + j; d[o + 2] = c[2] + j; d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

// ======================================================================
// camera + rendering
// ======================================================================
const canvas = $('game');
const ctx = canvas.getContext('2d');
let cw = 0, ch = 0, dpr = 1;
// follow: null, or 'moon' to lock the camera onto the moon (its reference frame);
// offX/offY = where you're looking, in the moon's own coordinates; rot = camera rotation (radians)
const cam = { x: 0, y: 0, zoom: CFG.startZoom, follow: null, offX: 0, offY: 0, rot: 0, cos: 1, sin: 0, a0: 0 };
function setCamRot(r) { cam.rot = r; cam.cos = Math.cos(r); cam.sin = Math.sin(r); }
// Phones draw 30 frames a second, except while the screen is being touched (see frame()): fingers down right now,
// and when a finger last touched or moved, so a drag, a pinch, aiming or a button press stays smooth.
const PHONE_FPS = 30, BUSY_AFTER_TOUCH = 500;   // (ms of full speed after the last touch)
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
// world <-> screen, including camera rotation (only non-zero while locked onto the moon). The Raw ones are for
// things out in space (rockets, stations, the planets): plain world coordinates.
const toScreenRaw = (wx, wy) => {
  const dx = (wx - cam.x) * cam.zoom, dy = (wy - cam.y) * cam.zoom;
  return [dx * cam.cos - dy * cam.sin + cw / 2, dx * cam.sin + dy * cam.cos + ch / 2];
};
const toWorldRaw = (sx, sy) => {
  const dx = sx - cw / 2, dy = sy - ch / 2;
  return [(dx * cam.cos + dy * cam.sin) / cam.zoom + cam.x, (-dx * cam.sin + dy * cam.cos) / cam.zoom + cam.y];
};
// The Moon's tiles sit in the grid below your world's, but are drawn on the Moon: grid point -> where that spot of
// the Moon is right now (it turns as it orbits, so the same face always points at your world), and back.
const MF = { t: NaN, x: 0, y: 0, c: 1, s: 0 };
function moonFrame() {
  if (MF.t !== game.time) { const [mx, my, a] = moonPos(); MF.t = game.time; MF.x = mx; MF.y = my; MF.c = Math.cos(a); MF.s = Math.sin(a); }
  return MF;
}
const inMoonGrid = (x, y) => y >= MOON_Y0 - 1 && y <= H + 1 && x >= MOON_X0 - 1 && x <= MOON_X0 + MOON_S + 1;
function moonToWorld(gx, gy) {
  const F = moonFrame(), lx = gx - moonGridX, ly = gy - moonGridY;
  return [F.x + lx * F.c - ly * F.s, F.y + lx * F.s + ly * F.c];
}
// your building on the Moon at grid point (gx, gy), the tap's tile or (a star dock) anywhere on its deck
function moonBuildingAt(gx, gy) {
  const tx = Math.floor(gx), ty = Math.floor(gy);
  return game.buildings.find(b => onMoon(b.i) && mineOf(b) && (b.type === 'dock'
    ? Math.abs(b.i % W - tx) <= 3 && Math.abs(((b.i / W) | 0) - ty) <= 1 : b.i === idx(tx, ty))) || null;
}
function worldToMoon(wx, wy) {
  const F = moonFrame(), dx = wx - F.x, dy = wy - F.y;
  return [moonGridX + dx * F.c + dy * F.s, moonGridY - dx * F.s + dy * F.c];
}
const toScreen = (wx, wy) => (wy >= MOON_Y0 - 1 && inMoonGrid(wx, wy) ? toScreenRaw(...moonToWorld(wx, wy)) : toScreenRaw(wx, wy));
// Locked onto the Moon, a point on it is its tile. Anywhere else, a point that happens to fall where the Moon's
// tiles sit in the grid is just space: pushed off the map, so no tile answers it.
const toWorld = (sx, sy) => {
  const p = toWorldRaw(sx, sy);
  if (cam.follow === 'moon') { const F = moonFrame(); if (Math.hypot(p[0] - F.x, p[1] - F.y) <= MOON.r + 1) return worldToMoon(p[0], p[1]); }
  if (inMoonGrid(p[0], p[1])) p[1] += 1e6;
  return p;
};
// draw a 1-px-per-tile world image (terrain, territory) with the camera's pan, zoom and rotation: your world's rows
// here, the Moon's on the Moon (drawMoonImage)
function drawWorldImage(img) {
  const z = cam.zoom;
  ctx.save();
  ctx.translate(cw / 2, ch / 2); ctx.rotate(cam.rot);
  ctx.drawImage(img, 0, 0, W, DISK_H, -cam.x * z, -cam.y * z, W * z, DISK_H * z);
  ctx.restore();
}
function drawMoonImage(img) {
  const z = cam.zoom, F = moonFrame(), [sx, sy] = toScreenRaw(F.x, F.y), h = MOON_S / 2 * z;
  ctx.save();
  ctx.translate(sx, sy); ctx.rotate(Math.atan2(F.s, F.c) + cam.rot);
  ctx.drawImage(img, MOON_X0, MOON_Y0, MOON_S, MOON_S, -h, -h, MOON_S * z, MOON_S * z);
  ctx.restore();
}
const tileCenter = i => [i % W + 0.5, ((i / W) | 0) + 0.5];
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

// ---------- outer space ----------
const STAR_TILE = 1024;
const starCanvas = document.createElement('canvas');
let starPattern = null;
function makeStars() {
  const S = STAR_TILE;
  starCanvas.width = starCanvas.height = S;
  const g = starCanvas.getContext('2d');
  g.fillStyle = '#04050b'; g.fillRect(0, 0, S, S);
  const r = mulberry32(SEED + 999);
  // faint nebulae (each drawn 9 times so the tile repeats seamlessly)
  const tints = ['96,64,170', '40,96,180', '150,56,128', '30,120,150'];
  for (let k = 0; k < 6; k++) {
    const x = r() * S, y = r() * S, rad = 140 + r() * 260, tint = tints[k % tints.length], a = 0.07 + r() * 0.08;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      gr.addColorStop(0, `rgba(${tint},${a})`); gr.addColorStop(1, `rgba(${tint},0)`);
      g.fillStyle = gr; g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
    }
  }
  // stars: mostly tiny and dim, a few bright ones with a halo
  for (let k = 0; k < 1300; k++) {
    const x = (r() * S) | 0, y = (r() * S) | 0, b = r();
    const warm = r() < 0.15;
    g.fillStyle = warm ? `rgba(255,226,190,${0.3 + b * 0.7})` : `rgba(215,228,255,${0.2 + b * 0.8})`;
    const sz = b > 0.96 ? 2 : 1;
    g.fillRect(x, y, sz, sz);
    if (b > 0.985) {
      const gr = g.createRadialGradient(x + 1, y + 1, 0, x + 1, y + 1, 6);
      gr.addColorStop(0, 'rgba(220,232,255,0.45)'); gr.addColorStop(1, 'rgba(220,232,255,0)');
      g.fillStyle = gr; g.fillRect(x - 6, y - 6, 14, 14);
    }
  }
  starPattern = ctx.createPattern(starCanvas, 'repeat');
}

// every corner of the screen (and a 40 px margin: a nuke shakes the picture that far) is on your world's ground,
// which is solid all the way to the ice wall: the stars and the rim glow under it would only be painted over
function groundCoversScreen() {
  const m = 40, r = DISK.R - 2;
  for (const [sx, sy] of [[-m, -m], [cw + m, -m], [-m, ch + m], [cw + m, ch + m]]) {
    const [wx, wy] = toWorldRaw(sx, sy);
    if (Math.hypot(wx - DISK.cx, wy - DISK.cy) > r) return false;
  }
  return true;
}
function drawSpace(z) {
  if (groundCoversScreen()) return;
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  // stars drift slowly as you pan (parallax), so they feel far away.
  // Locked onto the moon, they hold still: you're standing in the moon's frame,
  // so only your own panning around it moves them.
  const S = STAR_TILE;
  const px = cam.follow ? cam.offX : cam.x, py = cam.follow ? cam.offY : cam.y;
  const ox = (((-px * z * 0.1) % S) + S) % S, oy = (((-py * z * 0.1) % S) + S) % S;
  ctx.save(); ctx.translate(ox, oy);
  ctx.fillStyle = starPattern; ctx.fillRect(-ox, -oy, cw, ch);
  ctx.restore();
  // a soft atmospheric glow hugging the rim of the disk
  const [dx, dy] = toScreen(DISK.cx, DISK.cy), R = DISK.R * z;
  const gr = ctx.createRadialGradient(dx, dy, R * 0.97, dx, dy, R * 1.1);
  gr.addColorStop(0, 'rgba(170,210,255,0.42)'); gr.addColorStop(0.35, 'rgba(120,170,255,0.14)'); gr.addColorStop(1, 'rgba(120,170,255,0)');
  ctx.fillStyle = gr;
  ctx.beginPath(); ctx.arc(dx, dy, R * 1.1, 0, Math.PI * 2); ctx.fill();
}

// ---------- the moon ----------
const MOON = {
  r: CFG.moon.radius, size: CFG.moon.radius * 2 + 6,
  orbitR: DISK.R * CFG.moon.orbit, period: CFG.moon.period || 2 * Math.PI * Math.sqrt((DISK.R * CFG.moon.orbit) ** 3 / CFG.rocket.flight.mu),
  phase: hash2(SEED, 7, 77) * Math.PI * 2,
};
// per-pixel moon biome (0 = basalt plains, 1 = highlands, 255 = off the moon), for hover info
const moonBiome = new Uint8Array(MOON.size * MOON.size);
const moonHgt = new Float32Array(MOON.size * MOON.size);          // height (crater floors are below 0)
const moonRGB = new Uint8ClampedArray(MOON.size * MOON.size * 4); // its colour, lit, for the terrain image
const MOON_BIOME_NAME = ['Basalt plains', 'Highlands'];

// The moon is generated from the same seed as the disk, so a seed always gives the same pair.
// It's built as a height map (biomes + mountains + crater bowls and rims) and then lit from
// the upper left, so ridges, crater walls and rims get real light and shadow.
function computeMoon() {
  const S = MOON.size, c0 = S / 2, R = MOON.r, d = moonRGB;
  const rnd = mulberry32(SEED + 4242), s = SEED + 300;
  const N2 = S * S;
  const hgt = moonHgt, high = new Float32Array(N2), bio = new Float32Array(N2);
  const inside = i => moonBiome[i] !== 255;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // 1) biome field. Real maria are lava that filled giant round impact basins, so the plains
  //    collect in a few big basins with ragged edges, plus some looser patches.
  const basins = [];
  for (let k = 0; k < 6; k++) {
    const a = rnd() * Math.PI * 2, dist = Math.sqrt(rnd()) * R * 0.75;
    basins.push({ x: c0 + Math.cos(a) * dist, y: c0 + Math.sin(a) * dist, r: R * (0.18 + rnd() * 0.28) });
  }
  const vals = [];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    if (Math.hypot(x + 0.5 - c0, y + 0.5 - c0) > R) { moonBiome[i] = 255; continue; }
    moonBiome[i] = 0;
    const wx = x + (fbm(x / 40, y / 40, s + 7, 3) - 0.5) * 34;
    const wy = y + (fbm(x / 40, y / 40, s + 8, 3) - 0.5) * 34;
    let basin = 0;
    for (const bs of basins) basin = Math.max(basin, 1 - Math.hypot(wx - bs.x, wy - bs.y) / bs.r);
    bio[i] = fbm(wx / 62, wy / 62, s + 2, 4) * 0.55 - clamp(basin, 0, 1) * 0.45;
    vals.push(bio[i]);
  }
  vals.sort((a, b) => a - b);
  const level = vals[Math.floor(vals.length * CFG.moon.plainsShare)];

  // 2) height: rugged ridges + hills on the highlands, nearly flat plains with faint wrinkles
  for (let i = 0; i < N2; i++) {
    if (!inside(i)) continue;
    const x = i % S, y = (i / S) | 0;
    const h = smooth(level - 0.025, level + 0.035, bio[i]);       // crisp: for colour and biome
    const hh = smooth(level - 0.08, level + 0.16, bio[i]);        // gentle: for height, so basin edges are soft slopes
    high[i] = h;
    moonBiome[i] = h > 0.5 ? 1 : 0;
    const ridge = 1 - Math.abs(2 * fbm(x / 15, y / 15, s + 5, 4) - 1);
    const hills = fbm(x / 7, y / 7, s + 6, 3);
    const wrinkles = 1 - Math.abs(2 * fbm(x / 22, y / 22, s + 9, 3) - 1);
    hgt[i] = hh * (0.05 + 0.1 * ridge * ridge + 0.08 * hills) + (1 - hh) * (0.035 * wrinkles * wrinkles + 0.01 * hills);
  }

  // 3) craters: dense on the old highlands, sparse on the younger plains
  const craters = [];
  for (let tries = 0; craters.length < CFG.moon.craters && tries < CFG.moon.craters * 20; tries++) {
    const a = rnd() * Math.PI * 2, dist = Math.sqrt(rnd()) * R * 0.97;
    const cx = c0 + Math.cos(a) * dist, cy = c0 + Math.sin(a) * dist;
    let cr = 1.2 + Math.pow(rnd(), 5) * 28;
    if (moonBiome[(cy | 0) * S + (cx | 0)] === 0) {          // plains are young: few craters, all small
      if (rnd() > 0.18) continue;
      cr = Math.min(cr, 5);
    }
    craters.push({ x: cx, y: cy, r: cr });
  }
  for (const c of craters) {
    const depth = 0.035 + 0.009 * c.r, ext = Math.ceil(c.r * 1.4);
    for (let y = Math.max(0, (c.y | 0) - ext); y <= Math.min(S - 1, (c.y | 0) + ext); y++)
      for (let x = Math.max(0, (c.x | 0) - ext); x <= Math.min(S - 1, (c.x | 0) + ext); x++) {
        const i = y * S + x;
        if (!inside(i)) continue;
        const dd = Math.hypot(x - c.x, y - c.y) / c.r;
        if (dd < 1) {
          hgt[i] = hgt[i] * dd - depth * (1 - dd * dd);                                     // bowl (flattens terrain inside)
          if (c.r > 11 && dd < 0.22) hgt[i] += depth * 0.55 * (1 - dd / 0.22);            // central peak in big craters
        } else if (dd < 1.38) hgt[i] += depth * 0.4 * Math.max(0, 1 - Math.abs(dd - 1.1) / 0.28); // raised rim
      }
  }
  // 4) colour it: flat tones like your world's, dark and dramatic. Dark slate plains, grey-brown highlands; crater
  //    floors a step darker, walls facing the light (upper left) a step lighter, the far walls a step darker.
  const PLAINS = [78, 82, 96], HIGH = [128, 124, 122];
  const hAt = (x, y) => { const k = clamp(y, 0, S - 1) * S + clamp(x, 0, S - 1); return inside(k) ? hgt[k] : null; };
  for (let i = 0; i < N2; i++) {
    const o = i * 4;
    if (!inside(i)) { d[o + 3] = 0; continue; }
    const x = i % S, y = (i / S) | 0, h = hgt[i];
    let k = 1;
    if (h < -0.004) k *= 0.8;                                    // crater floor
    const a = hAt(x - 1, y - 1) ?? h, b = hAt(x + 1, y + 1) ?? h, slope = a - b;
    if (slope > 0.012) k *= 1.22; else if (slope < -0.012) k *= 0.78;
    k *= clamp(1 + slope * 8, 0.85, 1.15);                       // and a little soft relief
    const col = high[i] > 0.5 ? HIGH : PLAINS, j = (hash2(x, y, s + 3) - 0.5) * 6;
    d[o] = clamp(col[0] * k + j, 0, 255); d[o + 1] = clamp(col[1] * k + j, 0, 255); d[o + 2] = clamp(col[2] * k + j, 0, 255); d[o + 3] = 255;
  }
}

// ---------- the sun ----------
const SUN = {
  r: DISK.R * CFG.sun.radius, dist: MOON.orbitR * CFG.sun.distance, year: CFG.sun.year,
  phase: hash2(SEED, 9, 99) * Math.PI * 2,
};
const sunCanvas = document.createElement('canvas');

function paintSun() {
  const S = 256, c0 = S / 2, R = S / 2 - 2;
  sunCanvas.width = sunCanvas.height = S;
  const g = sunCanvas.getContext('2d');
  const img = g.createImageData(S, S), d = img.data;
  const rnd = mulberry32(SEED + 777), s = SEED + 900;
  const spots = [];
  for (let k = 0; k < 5; k++) {
    const a = rnd() * Math.PI * 2, dist = Math.sqrt(rnd()) * R * 0.7;
    spots.push({ x: c0 + Math.cos(a) * dist, y: c0 + Math.sin(a) * dist, r: 2 + rnd() * 5 });
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = (y * S + x) * 4, dist = Math.hypot(x + 0.5 - c0, y + 0.5 - c0);
    if (dist > R) { d[o + 3] = 0; continue; }
    const t = dist / R, limb = Math.sqrt(1 - t * t);              // bright centre, deep orange edge
    let col = mix([255, 140, 40], [255, 247, 220], Math.pow(limb, 0.55));
    const k = 0.9 + (fbm(x / 3, y / 3, s, 3) - 0.5) * 0.32;     // granulation: boiling surface cells
    col = [col[0] * k, col[1] * k, col[2] * k];
    for (const sp of spots) {                                    // sunspots
      const dd = Math.hypot(x - sp.x, y - sp.y) / sp.r;
      if (dd < 1) col = mix(col, [110, 45, 18], 0.8 * (1 - dd * dd));
      else if (dd < 1.7) col = mix(col, [205, 110, 40], 0.35 * (1 - (dd - 1) / 0.7));
    }
    d[o] = clamp(col[0], 0, 255); d[o + 1] = clamp(col[1], 0, 255); d[o + 2] = clamp(col[2], 0, 255); d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

// The world is centred on the disk, so the sun sits opposite the disk's position on its orbit.
function sunPos() {
  const a = SUN.phase + (game.time / SUN.year) * Math.PI * 2;
  return [DISK.cx - Math.cos(a) * SUN.dist, DISK.cy - Math.sin(a) * SUN.dist, a];
}
function overSun(wx, wy) {
  const [sx, sy] = sunPos();
  return Math.hypot(wx - sx, wy - sy) < Math.max(SUN.r, 24 / cam.zoom);
}

// ---------- Vulcan: a lava hellscape between the sun and your world ----------
const VULCAN = {
  r: DISK.R * CFG.vulcan.size, tex: 2,      // tex: tiles per texture pixel (keeps generation fast)
  orbit: SUN.dist * CFG.vulcan.orbit, year: CFG.vulcan.year, spinPeriod: CFG.vulcan.spin,
  phase: hash2(SEED, 11, 111) * Math.PI * 2,
};
VULCAN.texR = VULCAN.r / VULCAN.tex;
VULCAN.size = Math.ceil(VULCAN.texR * 2) + 6;
const vulcanCanvas = document.createElement('canvas');
const vulcanGlow = document.createElement('canvas');     // lava light, drawn on top so it glows on the night side
const vulcanBiome = new Uint8Array(VULCAN.size * VULCAN.size);
const VB = { LAVA: 0, OBSIDIAN: 1, ASH: 2, SULFUR: 3, METAL: 4, VOLCANO: 5 };
const VULCAN_BIOME_NAME = ['Lava sea', 'Obsidian plains', 'Ash wastes', 'Sulfur flats', 'Heavy-metal ridges', 'Volcano'];

function paintVulcan() {
  const S = VULCAN.size, c0 = S / 2, R = VULCAN.texR, N2 = S * S;
  vulcanCanvas.width = vulcanCanvas.height = S;
  vulcanGlow.width = vulcanGlow.height = S;
  const g = vulcanCanvas.getContext('2d'), gg = vulcanGlow.getContext('2d');
  const img = g.createImageData(S, S), d = img.data, gimg = gg.createImageData(S, S), gd = gimg.data;
  const rnd = mulberry32(SEED + 5151), s = SEED + 1300;

  // volcanoes: big cones scattered across the surface
  const volc = [];
  for (let k = 0; k < 9; k++) {
    const a = rnd() * Math.PI * 2, dist = Math.sqrt(rnd()) * R * 0.85;
    volc.push({ x: c0 + Math.cos(a) * dist, y: c0 + Math.sin(a) * dist, r: R * (0.06 + rnd() * 0.09) });
  }

  // 1) height (warped noise + volcano cones) and distance to the nearest volcano
  const hgt = new Float32Array(N2), near = new Float32Array(N2).fill(99), nearAng = new Float32Array(N2), nearK = new Uint8Array(N2);
  const vals = [];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    if (Math.hypot(x + 0.5 - c0, y + 0.5 - c0) > R) { vulcanBiome[i] = 255; continue; }
    vulcanBiome[i] = 0;
    const wx = x + (fbm(x / 30, y / 30, s + 1, 3) - 0.5) * 24, wy = y + (fbm(x / 30, y / 30, s + 2, 3) - 0.5) * 24;
    let h = fbm(wx / 45, wy / 45, s, 5), cone = 0;
    for (let k = 0; k < volc.length; k++) {
      const v = volc[k], dx = x - v.x, dy = y - v.y, dd = Math.hypot(dx, dy) / v.r;
      if (dd < near[i]) { near[i] = dd; nearAng[i] = Math.atan2(dy, dx); nearK[i] = k; }
      if (dd < 2.2) cone = Math.max(cone, Math.pow(1 - dd / 2.2, 1.6));
    }
    h += cone * 0.45;
    hgt[i] = h;
    vals.push(h);
  }
  vals.sort((a, b) => a - b);
  const lavaLevel = vals[Math.floor(vals.length * CFG.vulcan.lavaShare)];
  const H = i => (vulcanBiome[i] === 255 ? null : hgt[i]);

  // 2) biomes, colour, and the glow layer
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, o = i * 4;
    if (vulcanBiome[i] === 255) { d[o + 3] = 0; gd[o + 3] = 0; continue; }
    const h = hgt[i], nd = near[i];
    const ridge = 1 - Math.abs(2 * fbm(x / 12, y / 12, s + 5, 4) - 1);
    const sulf = fbm(x / 22, y / 22, s + 6, 3), ash = fbm(x / 40, y / 40, s + 7, 3);
    const fine = fbm(x / 3, y / 3, s + 3, 2);
    let b;
    if (nd < 0.2) b = VB.VOLCANO;                                   // caldera
    else if (h < lavaLevel) b = VB.LAVA;
    else if (nd < 1.1) b = VB.VOLCANO;                              // volcano slopes
    else if (sulf > 0.7 || (nd < 2.4 && sulf > 0.57)) b = VB.SULFUR;
    else if (ridge > 0.86 && h > lavaLevel + 0.06) b = VB.METAL;
    else if (ash > 0.5) b = VB.ASH;
    else b = VB.OBSIDIAN;
    vulcanBiome[i] = b;

    // baked relief, lit from the upper left
    const ha = (x > 0 && y > 0 && H(i - S - 1) !== null) ? hgt[i - S - 1] : h;
    const hb = (x < S - 1 && y < S - 1 && H(i + S + 1) !== null) ? hgt[i + S + 1] : h;
    const shade = clamp(1 + (ha - hb) * 5, 0.55, 1.45);
    const lit = c => [c[0] * shade, c[1] * shade, c[2] * shade];

    let col, glow = 0;
    if (b === VB.LAVA) {
      const plate = fbm(x / 10, y / 10, s + 8, 3);
      const crack = Math.abs(fbm(x / 7, y / 7, s + 9, 3) - 0.5) < 0.03;
      const molten = clamp((lavaLevel - h) * 12, 0, 1);              // deeper = more open melt
      if (crack) { col = [255, 196, 84]; glow = 1; }                 // glowing crack between plates
      else if (plate > 0.47 - molten * 0.3) { col = mix([46, 22, 18], [76, 34, 24], fine * 0.6); glow = 0.05; }   // cooled crust plate
      else { col = mix([248, 118, 30], [196, 50, 16], plate); glow = 0.72; }                                    // open melt
    } else if (b === VB.VOLCANO) {
      if (nd < 0.2) { col = [255, 192, 72]; glow = 1; }             // glowing caldera
      else {
        col = lit(mix([48, 38, 36], [72, 56, 50], fine * 0.7));
        if (nd < 0.3) col = lit([92, 70, 60]);                       // crater rim
        // lava flows: meander as they run downhill, and get thinner further from the crater
        const wob = (fbm(x / 9, y / 9, s + 21, 2) - 0.5) * 1.4 * nd;
        const ang = nearAng[i] + wob;
        const flow = vnoise(Math.cos(ang) * 9 + nearK[i] * 17, Math.sin(ang) * 9, s + 20);
        const thr = 0.72 + nd * 0.14;
        if (flow > thr && nd < 1.0) {
          const t = clamp((flow - thr) * 9, 0, 1);
          col = mix(col, [245, 108, 28], t); glow = t * (1 - nd * 0.7);
        }
      }
    } else if (b === VB.SULFUR) {
      const sv = fbm(x / 9, y / 9, s + 15, 3);
      col = sv > 0.5 ? mix([230, 206, 70], [242, 232, 150], (sv - 0.5) * 2) : mix([206, 150, 46], [230, 206, 70], sv * 2);
      if (nd < 2.4) col = mix(col, [172, 192, 72], clamp((2.4 - nd) * 0.2, 0, 0.4));   // greener near the vents
      if (hash2(x, y, s + 11) > 0.985) col = [252, 248, 214];                            // crystals
      col = lit(col);
    } else if (b === VB.METAL) {
      col = mix([132, 68, 44], [80, 58, 52], fine * 0.7);
      if (hash2(x, y, s + 12) > 0.93) col = [214, 216, 226];                             // heavy-metal glints
      col = lit(col);
    } else if (b === VB.ASH) {
      col = lit(mix([124, 116, 110], [98, 92, 88], fine * 0.7));
    } else {
      col = mix([34, 30, 36], [50, 44, 52], fine * 0.7);
      if (Math.abs(fbm(x / 18, y / 18, s + 13, 3) - 0.5) < 0.012) { col = [235, 90, 30]; glow = 0.8; }   // glowing fissure
      else {
        col = lit(col);
        if (shade > 1.25 && hash2(x, y, s + 14) > 0.8) col = mix(col, [150, 150, 172], 0.5);            // glassy glints
      }
    }
    const t = Math.hypot(x + 0.5 - c0, y + 0.5 - c0) / R;
    const limb = 1 - 0.25 * Math.pow(t, 4);
    d[o] = clamp(col[0] * limb, 0, 255); d[o + 1] = clamp(col[1] * limb, 0, 255); d[o + 2] = clamp(col[2] * limb, 0, 255); d[o + 3] = 255;
    if (glow > 0.05) { gd[o] = 255; gd[o + 1] = 110 + 70 * glow; gd[o + 2] = 30; gd[o + 3] = clamp(glow * 200, 0, 255); }
    else gd[o + 3] = 0;
  }
  g.putImageData(img, 0, 0);
  gg.putImageData(gimg, 0, 0);
}

// Vulcan orbits the sun; it also spins on its own axis
function vulcanPos() {
  const [sx, sy] = sunPos();
  const b = VULCAN.phase + (game.time / VULCAN.year) * Math.PI * 2;
  return [sx + Math.cos(b) * VULCAN.orbit, sy + Math.sin(b) * VULCAN.orbit, (game.time / VULCAN.spinPeriod) * Math.PI * 2];
}
function overVulcan(wx, wy) {
  const [vx, vy] = vulcanPos();
  return Math.hypot(wx - vx, wy - vy) < Math.max(VULCAN.r, 24 / cam.zoom);
}
function vulcanBiomeAt(wx, wy) {
  const [vx, vy, spin] = vulcanPos();
  const dx = wx - vx, dy = wy - vy, c = Math.cos(-spin), sn = Math.sin(-spin);
  const lx = Math.floor((dx * c - dy * sn) / VULCAN.tex + VULCAN.size / 2);
  const ly = Math.floor((dx * sn + dy * c) / VULCAN.tex + VULCAN.size / 2);
  if (lx < 0 || ly < 0 || lx >= VULCAN.size || ly >= VULCAN.size) return null;
  const b = vulcanBiome[ly * VULCAN.size + lx];
  return b === 255 ? null : VULCAN_BIOME_NAME[b];
}

function drawVulcan(z) {
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  const [vx, vy, spin] = vulcanPos();
  const [sx, sy] = toScreen(vx, vy), rr = VULCAN.r * z;
  // its orbit around the sun (faint red dashed ring) when zoomed far out
  if (z < 0.01) {
    const [cx, cy] = toScreen(...sunPos().slice(0, 2));
    ctx.setLineDash([4, 10]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,120,80,0.22)';
    ctx.beginPath(); ctx.arc(cx, cy, VULCAN.orbit * z, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
  const haloR = Math.max(rr * 1.2, 18);
  if (sx + haloR < 0 || sy + haloR < 0 || sx - haloR > cw || sy - haloR > ch) return;
  // hot, hazy atmosphere glow
  const gl = ctx.createRadialGradient(sx, sy, Math.max(rr * 0.95, 2), sx, sy, haloR);
  gl.addColorStop(0, 'rgba(255,110,50,0.38)'); gl.addColorStop(1, 'rgba(255,110,50,0)');
  ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(sx, sy, haloR, 0, Math.PI * 2); ctx.fill();
  if (rr < 5) {
    ctx.fillStyle = '#d9653a'; ctx.beginPath(); ctx.arc(sx, sy, Math.max(rr, 3.5), 0, Math.PI * 2); ctx.fill();
    pill(sx, sy + 22, 'Vulcan', { fg: '#ffb08a', size: 12 });
    return;
  }
  const scale = VULCAN.tex * z, half = VULCAN.size / 2 * scale;
  ctx.save();
  ctx.translate(sx, sy); ctx.rotate(spin + cam.rot);
  ctx.imageSmoothingEnabled = scale < 1.5;
  ctx.drawImage(vulcanCanvas, -half, -half, half * 2, half * 2);
  ctx.restore();
  // day/night from the sun's direction
  const [ssx, ssy] = toScreen(...sunPos().slice(0, 2));
  let ldx = ssx - sx, ldy = ssy - sy;
  const ll = Math.hypot(ldx, ldy) || 1; ldx /= ll; ldy /= ll;
  ctx.save();
  ctx.beginPath(); ctx.arc(sx, sy, rr, 0, Math.PI * 2); ctx.clip();
  const lg = ctx.createLinearGradient(sx + ldx * rr, sy + ldy * rr, sx - ldx * rr * 1.4, sy - ldy * rr * 1.4);
  lg.addColorStop(0, 'rgba(0,0,12,0)'); lg.addColorStop(0.45, 'rgba(0,0,12,0.15)'); lg.addColorStop(0.75, 'rgba(0,0,12,0.6)'); lg.addColorStop(1, 'rgba(0,0,12,0.88)');
  ctx.fillStyle = lg; ctx.fillRect(sx - rr, sy - rr, rr * 2, rr * 2);
  ctx.restore();
  // lava light on top, so the lava still glows on the night side
  ctx.save();
  ctx.translate(sx, sy); ctx.rotate(spin + cam.rot);
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.85;
  ctx.imageSmoothingEnabled = scale < 1.5;
  ctx.drawImage(vulcanGlow, -half, -half, half * 2, half * 2);
  ctx.restore();
  ctx.imageSmoothingEnabled = true;
  if (rr < 160) pill(sx, sy + rr + 22, 'Vulcan', { fg: '#ffb08a', size: 12 });
}

// your world can be clicked to lock on when it's small on screen, or while you're locked onto
// the moon or the sun (up close, clicks on your land still push your border)
const WORLD_LOCK_ZOOM = 0.15;
function worldLockable() { return !!cam.follow || cam.zoom < WORLD_LOCK_ZOOM; }
function overWorld(wx, wy) {
  return Math.hypot(wx - DISK.cx, wy - DISK.cy) < Math.max(DISK.R, 24 / cam.zoom);
}

function drawSun(z) {
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  const [wx, wy] = sunPos();
  const [sx, sy] = toScreen(wx, wy), rr = SUN.r * z;
  // your world's orbit around the sun (faint dashed ring), when zoomed far enough out to matter
  if (z < 0.03) {
    ctx.setLineDash([4, 10]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,205,130,0.22)';
    ctx.beginPath(); ctx.arc(sx, sy, SUN.dist * z, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
  const glowR = Math.max(rr * 3.2, 28);
  if (sx + glowR < 0 || sy + glowR < 0 || sx - glowR > cw || sy - glowR > ch) return;
  // corona glow (additive, so it brightens the stars behind it)
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const gl = ctx.createRadialGradient(sx, sy, Math.max(rr * 0.9, 2), sx, sy, glowR);
  gl.addColorStop(0, 'rgba(255,190,90,0.6)'); gl.addColorStop(0.3, 'rgba(255,150,60,0.2)'); gl.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(sx, sy, glowR, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (rr < 4) {
    ctx.fillStyle = '#fff3d0'; ctx.beginPath(); ctx.arc(sx, sy, 4, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(game.time / 200);   // slow spin
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(sunCanvas, -rr * 128 / 126, -rr * 128 / 126, rr * 256 / 126, rr * 256 / 126);
    ctx.restore();
  }
  if (rr < 160) pill(sx, sy + Math.max(rr, 4) + 24, 'The Sun', { fg: '#ffe2a8', size: 12 });
}

// which moon biome is under a world point (null if none)
function moonBiomeAt(wx, wy) {
  const [mx, my, a] = moonPos();
  const dx = wx - mx, dy = wy - my, c = Math.cos(-a), sn = Math.sin(-a);
  const lx = Math.floor(dx * c - dy * sn + MOON.size / 2), ly = Math.floor(dx * sn + dy * c + MOON.size / 2);
  if (lx < 0 || ly < 0 || lx >= MOON.size || ly >= MOON.size) return null;
  const b = moonBiome[ly * MOON.size + lx];
  return b === 255 ? null : MOON_BIOME_NAME[b];
}

function moonPos() { const M = moonAt(game.time); return [M.x, M.y, M.a]; }
// where the Moon is at time t, how fast it's going, and which way it faces (it keeps one face to your world)
function moonAt(t) {
  const w = 2 * Math.PI / MOON.period, a = MOON.phase + t * w, c = Math.cos(a), s = Math.sin(a), R = MOON.orbitR;
  return { x: DISK.cx + c * R, y: DISK.cy + s * R, vx: -s * R * w, vy: c * R * w, a, c, s, w };
}
const gridToWorldAt = (gx, gy, M) => { const lx = gx - moonGridX, ly = gy - moonGridY; return [M.x + lx * M.c - ly * M.s, M.y + lx * M.s + ly * M.c]; };

function drawMoon(z) {
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  if (MOON.orbitR * z < 6) return;   // from far out it would just sit on top of your world
  const [mx, my, a] = moonPos();
  const [sx, sy] = toScreen(mx, my), rr = MOON.r * z;
  // faint orbit line when zoomed out
  if (z < 1.6) {
    const [cx, cy] = toScreen(DISK.cx, DISK.cy);
    ctx.setLineDash([3, 10]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(200,215,255,0.2)';
    ctx.beginPath(); ctx.arc(cx, cy, MOON.orbitR * z, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
  if (sx + rr * 1.2 < 0 || sy + rr * 1.2 < 0 || sx - rr * 1.2 > cw || sy - rr * 1.2 > ch) return;
  if (rr < 5) {
    // so far out the moon is just a speck: draw a small glowing dot so it can still be found
    const gd = ctx.createRadialGradient(sx, sy, 0, sx, sy, 12);
    gd.addColorStop(0, 'rgba(225,230,240,0.5)'); gd.addColorStop(1, 'rgba(225,230,240,0)');
    ctx.fillStyle = gd; ctx.beginPath(); ctx.arc(sx, sy, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c9ccd4'; ctx.beginPath(); ctx.arc(sx, sy, Math.max(rr, 3.5), 0, Math.PI * 2); ctx.fill();
    if (z > 0.006) pill(sx, sy + 22, 'The Moon', { fg: '#dfe4ee', size: 12 });
    return;
  }
  // soft glow
  const gl = ctx.createRadialGradient(sx, sy, rr * 0.95, sx, sy, rr * 1.18);
  gl.addColorStop(0, 'rgba(225,230,240,0.28)'); gl.addColorStop(1, 'rgba(225,230,240,0)');
  ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(sx, sy, rr * 1.18, 0, Math.PI * 2); ctx.fill();
  // body: tidally locked, so it turns as it orbits and the same face always points at the disk
  ctx.imageSmoothingEnabled = z < 1.5;
  // its ground is tiles, so its rim would be a staircase: cut it to a true circle (drawn smooth), just inside the
  // outermost tiles so no gap shows
  const rc = (MOON.r - 0.75) * z;
  ctx.save(); ctx.beginPath(); ctx.arc(sx, sy, rc, 0, Math.PI * 2); ctx.clip();
  drawMoonImage(terrainCanvas);
  flushLayer(fillLayer); flushLayer(borderLayer);
  drawMoonImage(fillLayer.c);
  if (z < PIXEL_BORDER_BELOW) drawMoonImage(borderLayer.c);
  ctx.restore();
  // sunlight comes from the actual sun, so the day/night shadow swings round as the moon orbits (phases)
  const [ssx, ssy] = toScreen(...sunPos().slice(0, 2));
  let ldx = ssx - sx, ldy = ssy - sy;
  const ll = Math.hypot(ldx, ldy) || 1; ldx /= ll; ldy /= ll;
  ctx.save();
  ctx.beginPath(); ctx.arc(sx, sy, rc, 0, Math.PI * 2); ctx.clip();
  const lg = ctx.createLinearGradient(sx + ldx * rr, sy + ldy * rr, sx - ldx * rr * 1.4, sy - ldy * rr * 1.4);
  const nk = clamp(1.15 - z * 0.25, 0.35, 1);       // up close the night side is lighter, so the ground stays readable
  lg.addColorStop(0, 'rgba(0,0,12,0)'); lg.addColorStop(0.45, `rgba(0,0,12,${0.12 * nk})`); lg.addColorStop(0.75, `rgba(0,0,12,${0.5 * nk})`); lg.addColorStop(1, `rgba(0,0,12,${0.82 * nk})`);
  ctx.fillStyle = lg; ctx.fillRect(sx - rr, sy - rr, rr * 2, rr * 2);
  ctx.restore();
  ctx.imageSmoothingEnabled = true;
  if (z < 2.5) pill(sx, sy + Math.max(rr, 4) + 18, 'The Moon', { fg: '#dfe4ee', size: 12 });
}

// when the disk is only a few pixels wide, label it so you can find home
function drawDiskLabel(z) {
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  if (z > 0.15) return;
  const [dx, dy] = toScreen(DISK.cx, DISK.cy);
  if (DISK.R * z < 3) { ctx.fillStyle = '#6fa3d6'; ctx.beginPath(); ctx.arc(dx, dy, 3, 0, Math.PI * 2); ctx.fill(); }
  pill(dx, dy + Math.max(DISK.R * z, 4) + 28, 'Your world', { fg: '#cfe0ff', size: 12 });   // clear of the ring round it
}

function overMoon(wx, wy) {
  const [mx, my] = moonPos();
  // at least ~24 px to aim at, so the tiny dot is still easy to click from far out
  return Math.hypot(wx - mx, wy - my) < Math.max(MOON.r, 24 / cam.zoom);
}

