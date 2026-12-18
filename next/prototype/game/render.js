'use strict';
// ======================================================================
// everything you can lock onto, in hit-test order (small moons first, the sun last)
// ======================================================================
const LOCKABLE = [
  { id: 'moon', name: 'the Moon', short: 'Moon', key: 'l', frame: 'rotating', r: () => MOON.r, pos: moonPos,
    visible: z => MOON.orbitR * z >= 12,
    info: (wx, wy) => { const mb = moonBiomeAt(wx, wy); return `The Moon${mb ? ' · ' + mb : ''} · orbits your world every ${Math.round(MOON.period / 60)} min`; } },
  ...['hephaestus', 'athena', 'hermes', 'amphitrite', 'triton', ...GEN_MOON_IDS, 'aries', 'zeus', 'poseidon', 'seedworld'].map(id => {
    const b = BODY[id];
    return { id, name: b.name, short: b.name, key: b.key, frame: b.frame, r: () => b.r, pos: () => genericPos(b), zoom: b.followZoom,
      visible: z => b.parent === 'sun' || b.orbit * z >= 12,
      info: (wx, wy) => { const bio = genericBiomeAt(b, wx, wy); return `${b.name}${bio ? ' · ' + bio : ''} · ${b.blurb}`; } };
  }),
  { id: 'vulcan', name: 'Vulcan', short: 'Vulcan', key: 'v', frame: 'rotating', r: () => VULCAN.r, pos: vulcanPos,
    info: (wx, wy) => { const vb = vulcanBiomeAt(wx, wy); return `Vulcan${vb ? ' · ' + vb : ''} · lava world, circles the Sun every ${(VULCAN.year / 60).toFixed(1)} min`; } },
  { id: 'sun', name: 'the Sun', short: 'Sun', key: 'u', frame: 'translate', r: () => SUN.r, pos: sunPos,
    zoom: () => Math.min(cw, ch - 200) / (2 * (SUN.dist + DISK.R * 6)) * 0.95,
    info: () => `The Sun · your world circles it every ${Math.round(SUN.year / 60)} min` },
];
const LOCK = Object.fromEntries(LOCKABLE.map(e => [e.id, e]));

function bodyUnder(wx, wy) {
  for (const e of LOCKABLE) {
    if (e.visible && !e.visible(cam.zoom)) continue;
    const [x, y] = e.pos();
    if (Math.hypot(wx - x, wy - y) < Math.max(e.r(), 24 / cam.zoom)) return e;
  }
  return null;
}

// hovering any body (or your world from far out): gold ring + hint, so you know a click will lock on
function drawLockHover(z) {
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  if (!mouse.in || mouse.dragged || game.tool) return;
  const [wx, wy] = toWorld(mouse.x, mouse.y);
  const e = bodyUnder(wx, wy);
  let tx, ty, br;
  if (e) { if (cam.follow === e.id) return; [tx, ty] = e.pos(); br = e.r(); }
  else if (worldLockable() && overWorld(wx, wy)) { tx = DISK.cx; ty = DISK.cy; br = DISK.R; }
  else return;
  const [sx, sy] = toScreen(tx, ty);
  const r = Math.max(br * z, 10) + 7;
  dashRing(sx, sy, r, '#f2c14e', { march: 6 });
  pill(sx, sy - r - 20, 'Click to lock on', { fg: '#f2c14e', border: '#f2c14e', size: 12 });
  canvas.style.cursor = 'pointer';
}

// A port faces the real sea: a wooden pier from its tile out over the water, a boat moored at the end (bobbing),
// and the harbour house mirrored so its crane reaches toward the water.
const portPiers = new WeakMap();                   // per port: { vx, vy, len } in tiles (the sea never changes)
function portPier(b) {
  let P = portPiers.get(b);
  if (P) return P;
  const S = nukeSeaOf(b), x = b.i % W + 0.5, y = ((b.i / W) | 0) + 0.5;
  let len = 1.4;
  for (let d = 0.5; d <= 4; d += 0.25) {           // walk out until the pier is over water, then a little further
    const tx = Math.floor(x + S.vx * d), ty = Math.floor(y + S.vy * d);
    if (inb(tx, ty) && biome[idx(tx, ty)] === OCEAN) { len = Math.min(3, d + 0.9); break; }
  }
  P = { vx: S.vx, vy: S.vy, len };
  portPiers.set(b, P);
  return P;
}
function drawPort(b, z, k) {
  const P = portPier(b), x = b.i % W + 0.5, y = ((b.i / W) | 0) + 0.5;
  const [sx, sy] = toScreen(x, y), [ex, ey] = toScreen(x + P.vx * P.len, y + P.vy * P.len);
  const L = Math.hypot(ex - sx, ey - sy) || 1, dx = (ex - sx) / L, dy = (ey - sy) / L, u = z * k;
  // the pier: planks across a wooden deck, posts down its sides, a dark rim
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.atan2(dy, dx));
  const w = u * 0.36, R = (x0, y0, ww, hh, c) => { ctx.fillStyle = c; ctx.fillRect(x0, y0, ww, hh); };
  R(0, -w / 2 - 1, L + 1, w + 2, '#2a1f1a');
  R(0, -w / 2, L, w, '#a67c52'); R(0, -w / 2, L, w * 0.2, '#c99a6a'); R(0, w / 2 - w * 0.18, L, w * 0.18, '#6b4a2b');
  const gap = Math.max(3, u * 0.16);
  for (let t = u * 0.45; t < L - 1; t += gap) R(t, -w / 2, Math.max(1, u * 0.025), w, '#7d5a3a');
  for (let t = u * 0.6; t < L; t += u * 0.55) { R(t - u * 0.05, -w / 2 - u * 0.07, u * 0.1, u * 0.07, '#4e3a2b'); R(t - u * 0.05, w / 2, u * 0.1, u * 0.07, '#4e3a2b'); }
  ctx.restore();
  // a boat tied up beside the pier's end, rocking on the swell
  const side = dx < 0 ? -1 : 1, px = -dy * side, py = dx * side;   // the pier's side away from the viewer's left
  const bob = Math.sin(game.time * 1.8 + b.i % 7) * u * 0.04;
  const bx = ex - dx * u * 0.35 + px * u * 0.5, by = ey - dy * u * 0.35 + py * u * 0.5 + bob;
  if (!drawAngled('boat', bx, by, u * 0.95, Math.atan2(dy, dx))) drawTurnedSprite('boat', bx, by, u * 0.95, 0, dx < -0.2);
  // the harbour house, a little inland, its crane toward the sea
  drawTurnedSprite('portHouse', sx - dx * u * 0.18, sy - dy * u * 0.18 - u * 0.1, u * 1.3, 0, dx < -0.2);
}
// A station sits on its real rail line: the track runs through its tile along the way its rail leaves (ending in
// a buffer stop behind it), the hall stands beside the track, and a truck waits by the hall, ready to launch.
// A station with no rail yet gets a short stretch of track, buffers at both ends.
// where a station's track runs and its hall stands on screen (shared by drawing and clicking: the hall is what you click)
function stationGeom(b, z, k) {
  const x = b.i % W + 0.5, y = ((b.i / W) | 0) + 0.5, L = game.links.find(q => q.kind === 'rail' && (q.a === b.i || q.b === b.i));
  let vx = 1, vy = 0;
  if (L) {
    const n = L.path.length - 1, t = L.path[L.a === b.i ? Math.min(1, n) : Math.max(0, n - 1)], [tx, ty] = tileCenter(t);
    const d = Math.hypot(tx - x, ty - y);
    if (d > 0.01) { vx = (tx - x) / d; vy = (ty - y) / d; }
  }
  const [sx, sy] = toScreen(x, y), [ax, ay] = toScreen(x + vx, y + vy);
  const D = Math.hypot(ax - sx, ay - sy) || 1, dx = (ax - sx) / D, dy = (ay - sy) / D, u = z * k, nx = -dy, ny = dx;
  const side = ny < 0 || (Math.abs(ny) < 0.2 && nx < 0) ? 1 : -1, px = nx * side, py = ny * side;
  const off = u * (0.55 + 0.4 * Math.abs(px));     // the hall is wider than it is tall: further out beside an upright track
  return { L, sx, sy, dx, dy, nx, ny, u, px, hx: sx + px * off - dx * u * 0.15, hy: sy + py * off - dy * u * 0.15 };
}
// is screen point (x, y) on a station's hall as drawn?
function onStationHall(b, z, x, y) {
  const g = stationGeom(b, z, popScale(b));
  return Math.abs(x - g.hx) < g.u * 0.62 && Math.abs(y - (g.hy - g.u * 0.2)) < g.u * 0.55;
}
function drawRailStation(b, z, k) {
  const { L, sx, sy, dx, dy, nx, ny, u, px, hx, hy } = stationGeom(b, z, k), moon = onMoon(b.i);
  // the track: sleepers, then two rails, the way strokeRoute draws a rail line, so it runs on into the line
  const back = u * 0.9, front = L ? u * 0.5 : u * 0.9;
  const seg = () => { ctx.beginPath(); ctx.moveTo(sx - dx * back, sy - dy * back); ctx.lineTo(sx + dx * front, sy + dy * front); };
  ctx.lineCap = 'butt';
  seg(); ctx.setLineDash([Math.max(1.5, z * 0.13), Math.max(3, z * 0.3)]);
  ctx.lineWidth = Math.max(4, z * 0.6); ctx.strokeStyle = moon ? MOON_SLEEPER : '#6b4f3a'; ctx.stroke(); ctx.setLineDash([]);
  for (const o of [-0.13, 0.13]) {
    ctx.beginPath(); ctx.moveTo(sx - dx * back + nx * o * u, sy - dy * back + ny * o * u); ctx.lineTo(sx + dx * front + nx * o * u, sy + dy * front + ny * o * u);
    ctx.lineWidth = Math.max(1, z * 0.06); ctx.strokeStyle = '#59616a'; ctx.stroke();
  }
  const buffer = (px, py) => {                      // a buffer stop: a red beam across the end of the track
    ctx.beginPath(); ctx.moveTo(px - nx * u * 0.24, py - ny * u * 0.24); ctx.lineTo(px + nx * u * 0.24, py + ny * u * 0.24);
    ctx.lineWidth = Math.max(2, u * 0.12); ctx.strokeStyle = '#2a1f1a'; ctx.stroke();
    ctx.lineWidth = Math.max(1, u * 0.07); ctx.strokeStyle = '#c9553a'; ctx.stroke();
  };
  buffer(sx - dx * back, sy - dy * back);
  if (!L) buffer(sx + dx * front, sy + dy * front);
  // the hall beside the track, on the side away from the viewer (up the screen), and a truck parked by it
  // the truck stands beside the hall: toward the track's buffer end, or (by an upright track) on the hall's far side
  const tdir = Math.abs(dx) > 0.35 ? -Math.sign(dx) : Math.sign(px) || 1;
  const tx = hx + tdir * u * 0.95, ty = hy + u * 0.12;
  const veh = moon && ANG.crawler ? 'crawler' : 'truck';         // (on the Moon a crawler waits there)
  const truck = () => drawAngled(veh, tx, ty, u * 0.7, tdir < 0 ? Math.PI : 0) || drawTurnedSprite('truck', tx, ty, u * 0.7, 0, tdir < 0);
  if (ty < hy) truck();
  drawTurnedSprite(moon && RAS.moonStationHouse ? 'moonStationHouse' : 'stationHouse', hx, hy - u * 0.2, u * 1.3);
  if (ty >= hy) truck();
}
function drawSprite(name, wx, wy, sizePx, alpha = 1) {
  const ras = RAS[name];
  if (!ras) return;
  const img = sizePx * dpr <= 44 ? ras[1] : ras[0];
  const [sx, sy] = toScreen(wx, wy);
  if (alpha !== 1) ctx.globalAlpha = alpha;
  const smooth = ctx.imageSmoothingEnabled;
  if (PIXEL_ART.has(name)) ctx.imageSmoothingEnabled = sizePx * dpr < img.width;   // pixel art: hard edges when enlarged
  ctx.drawImage(img, sx - sizePx / 2, sy - sizePx / 2, sizePx, sizePx);
  ctx.imageSmoothingEnabled = smooth;
  if (alpha !== 1) ctx.globalAlpha = 1;
}

function tracePath(path) {
  ctx.beginPath();
  path.forEach((t, k) => {
    const [sx, sy] = toScreen(...tileCenter(t));
    if (k === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  });
}

const MOON_SLEEPER = '#77736c';                   // no wood on the Moon: sleepers of grey regolith concrete
function strokeRoute(path, kind, z, ghost = false) {
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (ghost) {
    tracePath(path);
    ctx.setLineDash([6, 6]); ctx.lineWidth = 3; ctx.strokeStyle = '#7bd389'; ctx.stroke(); ctx.setLineDash([]);
  } else if (kind === 'rail') {
    if (z >= PIXEL_BORDER_BELOW) {
      tracePath(path);   // sleepers
      ctx.lineCap = 'butt';
      ctx.setLineDash([Math.max(1.5, z * 0.13), Math.max(3, z * 0.3)]);
      ctx.lineWidth = Math.max(4, z * 0.6); ctx.strokeStyle = path.length && onMoon(path[0]) ? MOON_SLEEPER : '#6b4f3a'; ctx.stroke();
      ctx.setLineDash([]);
      tracePath(path);   // rail
      ctx.lineWidth = Math.max(1.5, z * 0.16); ctx.strokeStyle = '#59616a'; ctx.stroke();
    } else {
      tracePath(path);
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#3d2e24'; ctx.stroke();
    }
  } else {
    tracePath(path);
    ctx.setLineDash([5, 7]); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.lineJoin = 'miter'; ctx.lineCap = 'butt';
}

// a stone bridge from shore to shore: piers, a shadow on the water, the deck with its joints. Rail runs on top.
function drawBridge(s, b, z, ghost = null) {
  const [ax, ay] = toScreen(...tileCenter(s)), [bx, by] = toScreen(...tileCenter(b));
  const seg = (ox = 0, oy = 0) => { ctx.beginPath(); ctx.moveTo(ax + ox, ay + oy); ctx.lineTo(bx + ox, by + oy); };
  ctx.lineCap = 'butt';
  if (ghost) {
    seg(); ctx.setLineDash([6, 6]); ctx.lineWidth = Math.max(3, z * 0.8); ctx.strokeStyle = ghost; ctx.stroke(); ctx.setLineDash([]);
    return;
  }
  if (z < PIXEL_BORDER_BELOW) {                    // map view: a plain stone line
    seg(); ctx.lineWidth = Math.max(1.5, z * 0.9); ctx.strokeStyle = '#8b8376'; ctx.stroke();
    return;
  }
  const w = z * 0.8, len = Math.hypot(bx - ax, by - ay) / z;
  seg(z * 0.18, z * 0.3); ctx.lineWidth = w; ctx.strokeStyle = 'rgba(10,30,50,0.3)'; ctx.stroke();   // shadow
  ctx.fillStyle = '#4f4a44';
  for (let k = 1, n = Math.max(1, Math.round(len / 3)); k < n; k++) {   // piers every ~3 tiles
    const t = k / n, px = ax + (bx - ax) * t, py = ay + (by - ay) * t;
    ctx.beginPath(); ctx.arc(px, py, w * 0.62, 0, Math.PI * 2); ctx.fill();
  }
  seg(); ctx.lineWidth = w + Math.max(2, z * 0.14); ctx.strokeStyle = '#4f4a44'; ctx.stroke();      // edges
  seg(); ctx.lineWidth = w; ctx.strokeStyle = '#b3aa9b'; ctx.stroke();                                // deck
  seg(); ctx.setLineDash([Math.max(1, z * 0.06), Math.max(2, z * 0.42)]);                             // joints between the stones
  ctx.lineWidth = w * 0.9; ctx.strokeStyle = '#958c7e'; ctx.stroke(); ctx.setLineDash([]);
}
function drawBridges(z) { for (const br of game.bridges) drawBridge(br.s, br.b, z); }

// ---------- supply shuttles: rockets flying themselves between two linked pads ----------
// The route is a curve out over the worlds from one pad to the other (a pad on the Moon is where the Moon is now);
// the shuttle burns hard leaving, coasts, then turns round and burns to land.
const padWorld = i => { const [x, y] = tileCenter(i); return onMoon(i) ? moonToWorld(x, y) : [x, y]; };
function shuttleAt(L) {
  const t = clamp(L.t + linkSpeed(L) * L.dir * lead, 0, 1), p = L.dir > 0 ? t : 1 - t;   // how far along from where it left
  const [ax, ay] = padWorld(L.dir > 0 ? L.a : L.b), [bx, by] = padWorld(L.dir > 0 ? L.b : L.a);
  const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 1, mx = (ax + bx) / 2, my = (ay + by) / 2;
  let nx = -dy / d, ny = dx / d;
  if (nx * (mx - DISK.cx) + ny * (my - DISK.cy) < 0) { nx = -nx; ny = -ny; }   // bulging away from your world's middle
  const cx = mx + nx * d * 0.3, cy = my + ny * d * 0.3, e = p * p * (3 - 2 * p), u = 1 - e;
  const x = u * u * ax + 2 * u * e * cx + e * e * bx, y = u * u * ay + 2 * u * e * cy + e * e * by;
  const tx = 2 * u * (cx - ax) + 2 * e * (bx - cx), ty = 2 * u * (cy - ay) + 2 * e * (by - cy);
  return { x, y, ang: Math.atan2(ty, tx), p, ax, ay, bx, by, cx, cy, from: L.dir > 0 ? L.a : L.b };
}
function drawShuttle(L, z) {
  const q = shuttleAt(L), [sx, sy] = toScreenRaw(q.x, q.y), size = rocketSize(z) * 0.8;
  ctx.beginPath();                                 // the route: a faint dashed curve
  for (let k = 0; k <= 24; k++) {
    const e = k / 24, u = 1 - e, [px, py] = toScreenRaw(u * u * q.ax + 2 * u * e * q.cx + e * e * q.bx, u * u * q.ay + 2 * u * e * q.cy + e * e * q.by);
    k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.setLineDash([4, 7]); ctx.strokeStyle = 'rgba(200,230,255,0.22)'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.setLineDash([]);
  if (sx < -size * 3 || sy < -size * 3 || sx > cw + size * 3 || sy > ch + size * 3) return;
  const leaving = q.p < 0.18, landing = q.p > 0.82, homeAir = !onMoon(q.from);
  if (leaving && homeAir && q.p < 0.08 && RFX.dt) {   // lifting off at home: smoke out of the pad
    const sc = size / (4 * z), [gx, gy] = tileCenter(q.from);
    for (let k = 0; k < 2; k++) if (Math.random() < RFX.dt * 30) {
      const side = Math.random() < 0.5 ? -1 : 1;
      puff(gx + side * frnd(0.4, 1.2) * sc, gy + 1.1 * sc, side * frnd(8, 18) * sc, frnd(-2, 1) * sc, frnd(3, 6), 0.6 * sc, frnd(2.5, 4) * sc, frnd(215, 245), 0.6, { hot: 0.12, drag: 1.1 });
    }
  }
  ctx.save(); ctx.translate(sx, sy); ctx.rotate((landing ? q.ang + Math.PI : q.ang) + Math.PI / 2 + (cam.rot || 0));
  if (leaving || landing) drawFlame(size, 0.85, leaving && homeAir && q.p < 0.06 ? 1 - q.p / 0.06 : 0);
  drawRocketImg(size);
  ctx.restore();
  if (L.cargo && z >= 1.5) pill(sx, sy - size * 0.65, cargoLabel(L.cargo), { size: 10, fg: '#f2c14e', dot: '#a67c52' });
}
function vehiclePos(L) {
  if (L.kind === 'rocket') { const q = shuttleAt(L); return [q.x, q.y, q.ang]; }
  // between sim steps, carry it on along the route at its own speed (lead is 0 outside drawing)
  const t = clamp(L.t + linkSpeed(L) * L.dir * lead, 0, L.path.length - 1);
  const k = Math.min(Math.floor(t), L.path.length - 2), f = t - k;
  const [ax, ay] = tileCenter(L.path[k]), [bx, by] = tileCenter(L.path[k + 1]);
  return [lerp(ax, bx, f), lerp(ay, by, f), Math.atan2(by - ay, bx - ax)];
}

// a sprite at a screen point, turned to `ang` (sprites face right) or mirrored left-right
function drawTurnedSprite(name, sx, sy, size, ang = 0, mirror = false) {
  const ras = RAS[name];
  if (!ras) return;
  const img = size * dpr <= 44 ? ras[1] : ras[0], smooth = ctx.imageSmoothingEnabled;
  if (PIXEL_ART.has(name)) ctx.imageSmoothingEnabled = size * dpr < img.width;
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(ang); if (mirror) ctx.scale(-1, 1);
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.restore();
  ctx.imageSmoothingEnabled = smooth;
}
// Defences whose top turns to face what they shoot at. The base stays put; the top (drawn pointing right) turns
// towards b.aim, which is set each time it fires, at `turn` radians a second, and kicks back `kick` of its size
// on a shot (a turret rattles for as long as it keeps firing). rest = where a new one points, as its icon shows.
const DEFENCE_TOPS = {
  turret: { base: 'turretBase', top: 'turretGun', rest: -Math.PI / 6, turn: 6, kick: 0.05, burst: true },
  mortar: { base: 'mortarBase', top: 'mortarTube', rest: -0.91, turn: 9, kick: 0.12 },
  airdef: { base: 'airdefBase', top: 'airdefTop', rest: -0.61, turn: 12, kick: 0.08 },
};
// the top's angle in the world, turned a little further towards its target since the last frame
// (picture-only state: it isn't saved, so a loaded game starts every top at rest)
function defenceAngle(b) {
  const P = DEFENCE_TOPS[b.type], t = game.time;
  if (b.topA == null) { b.topA = P.rest; b.topT = t; }
  const dt = clamp(t - b.topT, 0, 0.25);
  b.topT = t;
  if (b.aim) {
    const [cx, cy] = tileCenter(b.i), dx = b.aim[0] - cx, dy = b.aim[1] - cy;
    if (dx * dx + dy * dy > 0.01) {
      const want = Math.atan2(dy, dx), d = Math.atan2(Math.sin(want - b.topA), Math.cos(want - b.topA));
      b.topA += clamp(d, -P.turn * dt, P.turn * dt);
    }
  }
  return b.topA;
}
// a Fortress turret's look: the turret's own pictures washed in glowing green (made once from whichever
// picture is loaded, the PNG or the drawing, and made again if that picture changes)
const glowCache = {};
function glowOf(name) {
  const src = RAS[name];
  if (!src) return name;
  const key = name + '@glow', g = glowCache[name];
  if (!g || g.src !== src) {
    glowCache[name] = { src };
    RAS[key] = src.map(c => {
      const d = document.createElement('canvas'); d.width = c.width; d.height = c.height;
      const x = d.getContext('2d');
      x.drawImage(c, 0, 0);
      x.globalCompositeOperation = 'color'; x.fillStyle = '#2bff6e'; x.fillRect(0, 0, d.width, d.height);       // green, keeping its shading
      x.globalCompositeOperation = 'lighter'; x.fillStyle = 'rgba(30,110,50,0.55)'; x.fillRect(0, 0, d.width, d.height);   // and lit from within
      x.globalCompositeOperation = 'destination-in'; x.drawImage(c, 0, 0);                                        // only where the picture is
      return d;
    });
    if (PIXEL_ART.has(name)) PIXEL_ART.add(key);
  }
  return key;
}
function drawDefence(b, z) {
  const P = DEFENCE_TOPS[b.type], [x, y] = tileCenter(b.i), size = z * 1.25, a = defenceAngle(b) + cam.rot;
  const fort = b.type === 'turret' && (b.lvl || 0) >= 2;
  if (fort) {                                      // a soft green glow under it that breathes, and flares while it fires
    const [gx, gy] = toScreen(x, y), hot = b.fire != null && game.time - b.fire < 0.6;
    const pulse = 0.55 + 0.45 * Math.sin(performance.now() / 320), R = size * (hot ? 1.05 : 0.85);
    const grd = ctx.createRadialGradient(gx, gy, size * 0.1, gx, gy, R);
    grd.addColorStop(0, `rgba(90,255,150,${(hot ? 0.75 : 0.45) * pulse})`); grd.addColorStop(1, 'rgba(90,255,150,0)');
    ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(gx, gy, R, 0, Math.PI * 2); ctx.fill();
  }
  drawSprite(fort ? glowOf(P.base) : P.base, x, y, size);
  const since = game.time - (b.fire == null ? -9 : b.fire);
  let kick = 0;
  if (P.burst) { if (since < 0.15) kick = (game.time * 16) % 1 < 0.5 ? 1 : 0.35; }
  else if (since < 0.3) kick = (1 - since / 0.3) ** 2;
  const [sx, sy] = toScreen(x, y), back = kick * P.kick * size;
  drawTurnedSprite(fort ? glowOf(P.top) : P.top, sx - Math.cos(a) * back, sy - Math.sin(a) * back, size, a);
  if (b.type === 'turret' && b.lvl && z >= 6) {    // an upgraded turret: gold chevrons under it, one per level above 1
    const w = Math.max(3, size * 0.16);
    ctx.fillStyle = b.lvl >= 2 ? '#7dffa8' : '#f2c14e'; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1;
    for (let k = 0; k < b.lvl; k++) {
      const cx = sx + (k - (b.lvl - 1) / 2) * w * 1.6, cy = sy + size * 0.42;
      ctx.beginPath(); ctx.moveTo(cx - w * 0.7, cy - w * 0.3); ctx.lineTo(cx, cy + w * 0.4); ctx.lineTo(cx + w * 0.7, cy - w * 0.3); ctx.lineTo(cx + w * 0.7, cy - w * 0.9); ctx.lineTo(cx, cy - w * 0.2); ctx.lineTo(cx - w * 0.7, cy - w * 0.9); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
}
function cargoLabel(c) {
  const parts = [];
  for (const r of ['iron', 'stone', 'wood', 'people']) if (c[r] >= 1) parts.push(`${c[r]} ${r}`);
  return parts.slice(0, 2).join(' · ') + (parts.length > 2 ? ' …' : '');
}
const VEH_FAR = 2;                                // below this zoom trains and ships are a few pixels, not pictures
function drawVehicles(z) {
  if (z < VEH_FAR) return drawVehiclesFar(z);
  for (const L of game.links) {
    if (L.kind === 'rocket') { drawShuttle(L, z); continue; }
    const [wx, wy, ang] = vehiclePos(L);
    const [sx, sy] = toScreen(wx, wy);
    if (sx < -60 || sy < -60 || sx > cw + 60 || sy > ch + 60) continue;
    if (L.cargo) {                                 // loaded: a gold crate marker, and what it carries up close
      const off = Math.max(14, z * 1.2);
      if (z >= 2) pill(sx, sy - off - 6, cargoLabel(L.cargo), { size: 10, fg: '#f2c14e', dot: '#a67c52' });
      else { ctx.fillStyle = '#f2c14e'; ctx.fillRect(sx - 3, sy - off, 6, 6); }
    }
    const heading = ang + (L.dir < 0 ? Math.PI : 0), sa = screenAngle(wx, wy, heading), dx = Math.cos(sa), dy = Math.sin(sa);
    if (L.kind === 'sea') {                        // a cargo ship, facing the way it sails, with its wake behind it
      const s = Math.max(18, z * 1.6);
      drawWake(sx - dx * s * 0.3, sy - dy * s * 0.18 + s * 0.12, dx, dy, s * 0.9, 1, L.a);
      if (!drawAngled('ship', sx, sy, s, sa)) drawTurnedSprite('ship', sx, sy, s, 0, Math.cos(heading) < 0);
      continue;
    }
    const len = Math.max(9, z * 1.0), S = len * 32 / 28;   // the train sprites' bodies are 28 of their 32 pixels long
    const hx = dx * len * 0.5, hy = dy * len * 0.5, wagon = L.cargo && cargoSum(L.cargo) > 0 ? 'wagonFull' : 'wagon';
    if (ANG.engine && ANG[wagon]) {                // back to front: whichever is higher up the screen first
      const cars = [[wagon, sx - hx, sy - hy], ['engine', sx + hx, sy + hy]].sort((p, q) => p[2] - q[2]);
      for (const [n, x, y] of cars) drawAngled(n, x, y, S, sa);
      continue;
    }
    drawTurnedSprite('wagon', sx - hx, sy - hy, S, heading);
    drawTurnedSprite('engine', sx + hx, sy + hy, S, heading);
  }
}
// Zoomed out: a ship is a little white-over-red hull, a train a short red-and-grey dash along its track, a gold
// dot above anything carrying goods. All of them go into a few shapes, filled once each.
function drawVehiclesFar(z) {
  const hullE = new Path2D(), deck = new Path2D(), hull = new Path2D(), crateE = new Path2D(), crate = new Path2D();
  const rail = new Path2D(), wagon = new Path2D(), engine = new Path2D();
  for (const L of game.links) {
    if (L.kind === 'rocket') { drawShuttle(L, z); continue; }
    const [wx, wy, ang] = vehiclePos(L);
    const [sx, sy] = toScreen(wx, wy);
    if (sx < -20 || sy < -20 || sx > cw + 20 || sy > ch + 20) continue;
    if (L.cargo) { crateE.rect(sx - 2.5, sy - 8.5, 5, 5); crate.rect(sx - 1.75, sy - 7.75, 3.5, 3.5); }
    if (L.kind === 'sea') {
      hullE.rect(sx - 4, sy - 2.5, 8, 5);
      deck.rect(sx - 3, sy - 1.5, 6, 1.5); hull.rect(sx - 3, sy, 6, 1.5);
      continue;
    }
    const heading = ang + (L.dir < 0 ? Math.PI : 0), ux = Math.cos(heading) * 4.5, uy = Math.sin(heading) * 4.5;
    rail.moveTo(sx - ux, sy - uy); rail.lineTo(sx + ux, sy + uy);
    wagon.moveTo(sx - ux * 0.85, sy - uy * 0.85); wagon.lineTo(sx - ux * 0.1, sy - uy * 0.1);
    engine.moveTo(sx + ux * 0.1, sy + uy * 0.1); engine.lineTo(sx + ux * 0.85, sy + uy * 0.85);
  }
  ctx.fillStyle = 'rgba(20,26,37,0.9)'; ctx.fill(hullE);
  ctx.fillStyle = '#e8ecef'; ctx.fill(deck);
  ctx.fillStyle = '#b8432f'; ctx.fill(hull);
  ctx.lineCap = 'butt';
  ctx.lineWidth = 3.6; ctx.strokeStyle = 'rgba(20,26,37,0.9)'; ctx.stroke(rail);
  ctx.lineWidth = 2; ctx.strokeStyle = '#8d969e'; ctx.stroke(wagon);
  ctx.strokeStyle = '#d9654a'; ctx.stroke(engine);
  ctx.fillStyle = 'rgba(20,26,37,0.9)'; ctx.fill(crateE);
  ctx.fillStyle = '#f2c14e'; ctx.fill(crate);
}

// ---------- fronts: pushes (yours and other players') and raids (a nation's soldiers) ----------
// Screen-only. The land a front took in the last moment glows along its outer rim, thicker and brighter the more
// troops are still pushing there; pushes near each other on screen share one badge with their total (each click
// is its own push, so a big player clicking a few times used to get a pile of overlapping badges).
const FRONT_GLOW = 1.2;                            // seconds a tile's rim glows after it was taken
const glowTiles = new Map();                       // tile -> { t, own, raid, f }: when it was taken, by whom, front
const hitSeen = new WeakMap();                     // front -> the p.hit list already read (it's replaced each step)
function drawFronts() {
  const now = performance.now() / 1000, fronts = [];
  const note = (f, ok, raid) => {
    if (!f.hit || hitSeen.get(f) === f.hit) return;
    hitSeen.set(f, f.hit);
    for (const i of f.hit) if (ok(i) && !glowTiles.has(i)) glowTiles.set(i, { t: now, own: raid ? aiOf[i] : owner[i], raid, f });
  };
  for (const p of game.pushes) {
    if (p.lx == null) { const [a, b] = nearestFrontier(p.tx, p.ty); p.lx = a; p.ly = b; }
    if (p.mx == null) { p.mx = p.lx; p.my = p.ly; }
    p.mx += (p.lx - p.mx) * 0.15; p.my += (p.ly - p.my) * 0.15;
    const c = liveCountry(p.country), me1 = c ? c.player + 1 : -1;
    note(p, i => owner[i] === me1, false);
    fronts.push({ x: p.mx, y: p.my, n: p.budget, key: 'p' + me1 });
  }
  for (const r of game.raids) {
    if (r.lx == null) continue;
    if (r.mx == null) { r.mx = r.lx; r.my = r.ly; }
    r.mx += (r.lx - r.mx) * 0.15; r.my += (r.ly - r.my) * 0.15;
    note(r, i => aiOf[i] === r.n + 1, true);
    fronts.push({ x: r.mx, y: r.my, n: r.budget, key: 'n' + r.n, nation: game.nations[r.n] });
  }

  // the glowing rim, drawn in map units (the map can be turned); Moon land in the Moon's own units, as it turns
  if (glowTiles.size) {
    ctx.save();
    const base = ctx.getTransform(), deg = 180 / Math.PI;
    const earthM = base.translate(cw / 2, ch / 2).rotate(Math.atan2(cam.sin, cam.cos) * deg).scale(cam.zoom).translate(-cam.x, -cam.y);
    const F = moonFrame(), moonM = earthM.translate(F.x, F.y).rotate(Math.atan2(F.s, F.c) * deg).translate(-moonGridX, -moonGridY);
    let on = null;
    for (const [i, g] of glowTiles) {
      const age = now - g.t, cur = g.raid ? aiOf[i] : owner[i];
      if (age > FRONT_GLOW || cur !== g.own) { glowTiles.delete(i); continue; }
      const x = i % W, y = (i / W) | 0;
      const M = onMoon(i) ? moonM : earthM;
      if (on !== M) { ctx.setTransform(M); on = M; }
      const a = 1 - age / FRONT_GLOW, f = Math.min(1, Math.sqrt(Math.max(0, g.f.budget)) / 35);
      const b = Math.max(0.2 + 0.35 * f, 1.5 / cam.zoom);
      const hue = g.raid ? (game.nations[g.f.n]?.hex || '#e05050') : '#f2c14e', core = g.raid ? '#ffe2dc' : '#fff0be';
      for (const [dx, dy] of DIRS4) {
        const nx = x + dx, ny = y + dy;
        if (inb(nx, ny) && (g.raid ? aiOf[idx(nx, ny)] : owner[idx(nx, ny)]) === g.own) continue;
        const rx = dx === 1 ? x + 1 - b : x, ry = dy === 1 ? y + 1 - b : y, rw = dx ? b : 1, rh = dy ? b : 1;
        ctx.globalAlpha = a * (0.3 + 0.2 * f); ctx.fillStyle = hue; ctx.fillRect(rx - b, ry - b, rw + 2 * b, rh + 2 * b);
        ctx.globalAlpha = a; ctx.fillStyle = core; ctx.fillRect(rx, ry, rw, rh);
      }
    }
    ctx.restore();
  }

  // one badge per front: pushes of the same player (or soldiers of the same nation) close together on screen merge
  const groups = [], GAP = 220;
  for (const f of fronts) {
    const [sx, sy] = toScreen(f.x, f.y);
    const g = groups.find(g => g.key === f.key && Math.abs(g.sx - sx) < GAP && Math.abs(g.sy - sy) < GAP * 0.6);
    const n = Math.max(0, f.n), wt = n + 1;          // (troop-weighted middle)
    if (g) { g.sx = (g.sx * g.wt + sx * wt) / (g.wt + wt); g.sy = (g.sy * g.wt + sy * wt) / (g.wt + wt); g.wt += wt; g.n += n; }
    else groups.push({ key: f.key, sx, sy, n, wt, nation: f.nation });
  }
  for (const g of groups) {
    const y = g.sy - 14, w = g.nation
      ? pill(g.sx, y, `${Math.ceil(g.n)}`, { fg: '#fff', bg: 'rgba(60,16,16,0.92)', border: g.nation.hex, size: 13, bold: 800, dot: g.nation.hex })
      : pill(g.sx, y, `${Math.ceil(g.n)}`, { fg: '#f2c14e', border: '#f2c14e', size: 13, bold: 800, dot: '#141a25' });
    if (SPR.person.complete) ctx.drawImage(SPR.person, g.sx - w / 2 + 3, y - 9, 18, 18);
  }
}

function render() {
  const z = cam.zoom;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // a missile landing on screen shakes the picture for a moment (a mortar shell, just a little)
  let shake = 0;
  for (const b of game.blasts) {
    if (b.air || !b.debris || b.t >= 0.3) continue;
    const [sx, sy] = toScreen(b.x, b.y);
    if (sx > -150 && sy > -150 && sx < cw + 150 && sy < ch + 150) shake = Math.max(shake, (b.nuke ? 4 : b.big ? 1.15 : 0.22) * (1 - b.t / 0.3) ** 2);
  }
  if (shake > 0) {
    const k = shake * clamp(2 + z * 0.2, 3, 9);
    ctx.fillStyle = '#04060c'; ctx.fillRect(0, 0, cw, ch);   // no stale strip at the edge the picture moved away from
    ctx.setTransform(dpr, 0, 0, dpr, (Math.random() - 0.5) * 2 * k * dpr, (Math.random() - 0.5) * 2 * k * dpr);
  }
  drawSpace(z);
  canvas.style.cursor = '';
  drawSun(z);
  drawVulcan(z);
  drawOuterBodies(z);
  drawMoon(z);
  drawLockHover(z);

  // terrain + territory (1 px per tile, scaled up crisp)
  // crisp pixels up close; smooth scaling when zoomed far out (less shimmer)
  ctx.imageSmoothingEnabled = z < 1.5;
  drawAtmosphere(z);
  drawWorldImage(terrainCanvas);
  flushLayer(fillLayer); flushLayer(borderLayer);
  drawWorldImage(fillLayer.c);
  if (z < PIXEL_BORDER_BELOW) drawWorldImage(borderLayer.c);
  ctx.imageSmoothingEnabled = true;

  // the tiles on screen: a range on your world, and one on the Moon if it's in view
  const ranges = viewRanges();
  if (z >= PIXEL_BORDER_BELOW) for (const V of ranges) drawBorderLines(V, z);
  for (const V of ranges) drawClaimFlash(z, V.x0, V.y0, V.x1, V.y1);

  drawBridges(z);
  drawRoads(z);
  drawPipes(z);
  drawUraniumGlow(z);
  // rail lines (sea routes aren't drawn: the ships sailing them are enough)
  for (const L of game.links) if (L.kind === 'rail') strokeRoute(L.path, 'rail', z);

  if (z >= CFG.detailZoom) for (const V of ranges) drawDetail(V, z);
  else {
    // middle view: buildings as solid squares; map view: station/port icons (deposits show as their own coloured
    // ground). Either way the settlements as clusters of house pixels. All from the cached far layer; the Moon's
    // buildings are drawn fresh, on the Moon wherever it is.
    drawFar(z);
    if (ranges.some(V => V.moon)) paintFar(ctx, z, 0, farTier(z), true);
  }

  drawRingFx(z);
  drawCityLevels(z);
  drawPops(z);
  drawVehicles(z);
  drawFlights(z);
  drawLasers(z);
  drawStations(z);
  if (z < CFG.cityZoom) drawSiloIcons(z);   // over the towns: an AI's silo stands right by its city
  drawBuildPreview(z);
  drawReachHover(z);
  drawRings(z);
  drawSettlementHover(z);
  drawMissiles(z);
  drawSelection(z);
  drawDiskLabel(z);

  drawCountryLabels(z);


  // pushes and raids: the land just taken glows along its outer rim, one badge per front (see drawFronts)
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

  // floating texts
  for (const f of game.floats) {
    const [sx, sy] = (f.space ? toScreenRaw : toScreen)(f.x, f.y);
    ctx.globalAlpha = clamp(1.7 - f.t / 1.4, 0, 1);
    const pop = f.t < 0.25 ? 0.55 + 0.45 * easeOutBack(f.t / 0.25) : 1;   // pops in with a little overshoot
    pill(sx, sy - 18 - f.t * 22, f.text, { fg: f.color, size: 12 * pop });
    ctx.globalAlpha = 1;
  }
}

// The tiles on screen, as ranges of the grid: your world's rows, and the Moon's when it's in view (its tiles turn
// with it, so the range covers the corners of the screen as they fall on the Moon).
function viewRanges() {
  const out = [], z = cam.zoom;
  const add = (cs, xlo, xhi, ylo, yhi, moon) => {
    const xs = cs.map(c => c[0]), ys = cs.map(c => c[1]);
    const x0 = Math.max(xlo, Math.floor(Math.min(...xs)) - 1), x1 = Math.min(xhi, Math.ceil(Math.max(...xs)) + 1);
    const y0 = Math.max(ylo, Math.floor(Math.min(...ys)) - 1), y1 = Math.min(yhi, Math.ceil(Math.max(...ys)) + 1);
    if (x0 <= x1 && y0 <= y1) out.push({ x0, y0, x1, y1, moon });
  };
  const raw = [toWorldRaw(0, 0), toWorldRaw(cw, 0), toWorldRaw(0, ch), toWorldRaw(cw, ch)];
  add(raw, 0, W - 1, 0, DISK_H - 1, false);
  const F = moonFrame(), [sx, sy] = toScreenRaw(F.x, F.y), rr = MOON.r * z;
  if (rr >= 3 && MOON.orbitR * z >= 6 && sx + rr > 0 && sy + rr > 0 && sx - rr < cw && sy - rr < ch)
    add(raw.map(c => worldToMoon(c[0], c[1])), MOON_X0, MOON_X0 + MOON_S - 1, MOON_Y0, H - 1, true);
  return out;
}
// close up: borders as crisp lines along tile edges that face someone else's land (u, v: one tile's step across
// and down on screen, so the Moon's tiles, turned, get their lines along their own edges)
function drawBorderLines(V, z) {
  const { x0, y0, x1, y1 } = V, [ox, oy] = toScreen(x0, y0), [ax, ay] = toScreen(x0 + 1, y0), [bx, by] = toScreen(x0, y0 + 1);
  const ux = ax - ox, uy = ay - oy, vx = bx - ox, vy = by - oy;
  const paths = { blue: new Path2D() };
  const edges = (q, x, y, left, right, top, bottom) => {
    const sx = ox + (x - x0) * ux + (y - y0) * vx, sy = oy + (x - x0) * uy + (y - y0) * vy;
    if (left) { q.moveTo(sx, sy); q.lineTo(sx + vx, sy + vy); }
    if (right) { q.moveTo(sx + ux, sy + uy); q.lineTo(sx + ux + vx, sy + uy + vy); }
    if (top) { q.moveTo(sx, sy); q.lineTo(sx + ux, sy + uy); }
    if (bottom) { q.moveTo(sx + vx, sy + vy); q.lineTo(sx + ux + vx, sy + uy + vy); }
  };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = idx(x, y);
    if (!owner[i]) {
      const a = aiOf[i];
      if (!a) continue;
      const q = paths['n' + a] || (paths['n' + a] = new Path2D());
      edges(q, x, y, x === 0 || aiOf[i - 1] !== a, x === W - 1 || aiOf[i + 1] !== a, y === 0 || aiOf[i - W] !== a, y === H - 1 || aiOf[i + W] !== a);
      continue;
    }
    const o = owner[i], p = o === 1 ? paths.blue : paths['p' + o] || (paths['p' + o] = new Path2D());   // each player's border in their colour
    edges(p, x, y, x === 0 || owner[i - 1] !== o, x === W - 1 || owner[i + 1] !== o, y === 0 || owner[i - W] !== o, y === H - 1 || owner[i + W] !== o);
  }
  ctx.lineCap = 'square';
  ctx.lineWidth = Math.min(4, 1.5 + z * 0.12);
  ctx.strokeStyle = '#1c62d6'; ctx.stroke(paths.blue);
  for (const key in paths) if (key[0] === 'p') { const c = playerCol(+key.slice(1) - 1); ctx.strokeStyle = `rgb(${c.map(v => Math.round(v * 0.8)).join(',')})`; ctx.stroke(paths[key]); }
  for (const key in paths) if (key[0] === 'n') { ctx.strokeStyle = game.nations[+key.slice(1) - 1].hex; ctx.stroke(paths[key]); }
  ctx.lineCap = 'butt';
}
// detail view: every deposit tile and building in range V as a sprite (the Moon's deposits are drawn directly:
// the chunk cache lies flat on your world's grid)
function drawDetail(V, z) {
  const { x0, y0, x1, y1 } = V;
  if (V.moon) {                                  // (cut to the Moon's rim, as its ground is)
    const F = moonFrame(), [sx, sy] = toScreenRaw(F.x, F.y);
    ctx.save(); ctx.beginPath(); ctx.arc(sx, sy, (MOON.r - 0.75) * z, 0, Math.PI * 2); ctx.clip();
    paintDeposits(ctx, x0, y0, x1, y1, z, dpr, toScreen);
    ctx.restore();
  } else drawDepositsDetail(x0, y0, x1, y1, z);
  for (const b of game.buildings) {
    const x = b.i % W, y = (b.i / W) | 0;
    if (b.type === 'settlement' && x >= x0 - 9 && x <= x1 + 9 && y >= y0 - 9 && y <= y1 + 9) drawSettlementDetail(b, z * popScale(b));
  }
  for (const b of game.buildings) {
    const x = b.i % W, y = (b.i / W) | 0;
    if (b.type === 'settlement' || b.type === 'nuclear' || b.type === 'fusion' || x < x0 || x > x1 || y < y0 || y > y1) continue;
    const k = popScale(b);
    if (DEFENCE_TOPS[b.type]) { drawDefence(b, z * k); continue; }
    if (b.type === 'port' && RAS.portHouse) { drawPort(b, z, k); continue; }
    if (b.type === 'station' && RAS.stationHouse) { drawRailStation(b, z, k); continue; }
    if (b.type === 'pad' && RAS.padDeck) continue;   // (drawn with its rocket: see drawRockets)
    if (b.type === 'dock') continue;               // (drawn with its warship: see drawDocks)
    drawSprite(skinOf(b.type, b.i), x + 0.5, y + 0.5 + (DRILL_ANIM[b.type] ? drillJolt(b, z) : 0), z * k * spriteTiles(b.type));
  }
  for (const b of game.buildings) {               // workers out on the tiles, then smoke on top of everything
    const x = b.i % W, y = (b.i / W) | 0;
    if (x < x0 - 5 || x > x1 + 5 || y < y0 - 5 || y > y1 + 5) continue;
    if (HARVESTS[b.type]) drawWorkers(b, z);
  }
  for (const b of game.buildings) {
    const x = b.i % W, y = (b.i / W) | 0;
    if (x < x0 || x > x1 || y < y0 - 2 || y > y1) continue;
    if (b.type === 'burner') drawBurnerSmoke(b, z * 1.25);
    else if (DRILL_ANIM[b.type]) drawDrill(b, z);
    else if (b.type === 'extractor') drawKiln(b, z * popScale(b));
  }
  for (const b of game.buildings) {               // nuclear plants last: big, and their steam goes over everything
    if (b.type !== 'nuclear' && b.type !== 'fusion') continue;
    const x = b.i % W, y = (b.i / W) | 0;
    if (x < x0 - 6 || x > x1 + 6 || y < y0 - 6 || y > y1 + 8) continue;
    if (b.type === 'fusion') drawFusion(b, z, popScale(b)); else drawNuclear(b, z, popScale(b));
  }
  drawRockets(z, x0, y0, x1, y1);
  drawDocks(z, x0, y0, x1, y1);
}

// Forests and deposits up close. Each tile gets a patch of ground (forest floor, gravel, rust-stained earth)
// and one to three pieces picked by the tile's own hash: mixed trees with stands of conifers, boulders and
// rubble, ore chunks with bright flecks. Thick in the middle of a deposit, thinner and smaller at its edge.
const GROUND = { forest: 'rgba(32,62,30,0.36)', stone: 'rgba(118,122,126,0.38)', iron: 'rgba(120,66,44,0.42)', uranium: 'rgba(44,58,38,0.5)', helium: 'rgba(196,204,224,0.32)' };
const ROCKS = { stone: ['rockA', 'rockB', 'rockC'], iron: ['oreA', 'oreB', 'oreC'], uranium: ['uranium', 'uranium', 'rockC'] };   // uranium: its own green-crystal rock, with a few plain ones
// Paint the deposits of tiles x0..x1, y0..y1 into context g: `s` = g pixels per tile, `devK` = device pixels per
// g pixel, map(wx, wy) = where a world point lands in g. Used straight onto the screen, and for the chunk cache.
function paintDeposits(g, x0, y0, x1, y1, s, devK, map) {
  const ground = { forest: new Path2D(), stone: new Path2D(), iron: new Path2D(), uranium: new Path2D(), helium: new Path2D() };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dep = depositOf[idx(x, y)];
    if (dep < 0 || deposits[dep].type === 'ice') continue;   // (ice is just its ground: nothing drawn over it)
    const [sx, sy] = map(x + 0.5 + (hash2(x, y, 31) - 0.5) * 0.3, y + 0.5 + (hash2(x, y, 32) - 0.5) * 0.3);
    const r = s * (0.62 + hash2(x, y, 33) * 0.2), gp = ground[deposits[dep].type];
    gp.moveTo(sx + r, sy); gp.arc(sx, sy, r, 0, Math.PI * 2);
  }
  for (const t in ground) { g.fillStyle = GROUND[t]; g.fill(ground[t]); }
  const sprite = (name, wx, wy, size) => {         // as drawSprite, onto g
    const ras = RAS[name];
    if (!ras) return;
    const img = size * devK <= 44 ? ras[1] : ras[0], [sx, sy] = map(wx, wy), smooth = g.imageSmoothingEnabled;
    if (PIXEL_ART.has(name)) g.imageSmoothingEnabled = size * devK < img.width;
    g.drawImage(img, sx - size / 2, sy - size / 2, size, size);
    g.imageSmoothingEnabled = smooth;
  };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {     // row by row, so nearer rows overlap the ones behind
    const i = idx(x, y), dep = depositOf[i];
    if (dep < 0 || building[i] || underDock(x, y)) continue;
    const t = deposits[dep].type;
    if (t === 'ice') continue;
    if (t === 'helium') {                          // glitter dust: no rocks, just sparkling grains (they twinkle in drawUraniumGlow)
      for (let k = 0; k < 7; k++) {
        const [gx, gy] = map(x + 0.1 + hash2(x + k, y, 61) * 0.8, y + 0.1 + hash2(x, y + k, 62) * 0.8), q = Math.max(1, s * 0.035);
        g.fillStyle = k < 2 ? '#ffffff' : '#e2e8f6'; g.fillRect(gx - q / 2, gy - q / 2, q, q);
        if (k < 2) { g.fillStyle = 'rgba(214,226,250,0.9)'; g.fillRect(gx - q * 2, gy - q / 4, q * 4, q / 2); g.fillRect(gx - q / 4, gy - q * 2, q / 2, q * 4); }
      }
      if (hash2(x, y, 63) < 0.25) sprite('rockC', x + 0.5, y + 0.55, s * 1.1);
      continue;
    }
    let same = 0;
    for (const [dx, dy] of DIRS4) if (inb(x + dx, y + dy) && depositOf[idx(x + dx, y + dy)] === dep) same++;
    const inner = same === 4, n = inner ? (t === 'forest' ? 2 : 2 + (hash2(x, y, 41) < 0.35 ? 1 : 0)) : 1;
    const pine = t === 'forest' && vnoise(x / 7, y / 7, 99) > 0.56;   // conifers come in stands
    for (let k = 0; k < n; k++) {
      const h1 = hash2(x + k * 17, y, 21), h2 = hash2(x, y + k * 17, 22), h3 = hash2(x + k * 5, y + k * 3, 23);
      const wx = x + 0.5 + (h1 - 0.5) * 0.85, wy = y + 0.5 + (h2 - 0.5) * 0.6 + (k - (n - 1) / 2) * 0.3;
      if (t === 'forest') {
        const name = pine ? (h3 < 0.78 ? 'treeC' : 'treeB') : h3 < 0.42 ? 'treeA' : h3 < 0.76 ? 'treeB' : h3 < 0.92 ? 'treeD' : 'treeC';
        sprite(name, wx, wy, s * (1.75 + h1 * 0.9) * (inner ? 1 : 0.78));
      } else {
        const big = inner && k === 0, name = ROCKS[t][big ? (h3 < 0.6 ? 0 : 1) : h3 < 0.3 ? 0 : h3 < 0.65 ? 1 : 2];
        sprite(name, wx, wy, s * (big ? 2.1 + h1 * 0.6 : 1.35 + h1 * 0.7));
        if (t === 'uranium') {                     // bright green crystals glinting in the rock
          const [fx, fy] = map(wx + (h2 - 0.5) * 0.4, wy - 0.1), r = Math.max(1.2, s * 0.11);
          const moon = onMoon(idx(x, y));              // the Moon's uranium doesn't glow: dull green crystals, no halo
          if (!moon) { g.fillStyle = 'rgba(157,255,122,0.35)'; g.beginPath(); g.arc(fx, fy, r * 2.6, 0, Math.PI * 2); g.fill(); }
          g.fillStyle = moon ? '#7f9e62' : '#b8ff8a'; g.fillRect(fx - r, fy - r, r * 2, r * 2);
          g.fillStyle = moon ? '#b4c49c' : '#f2ffe8'; g.fillRect(fx - r * 0.4, fy - r * 0.4, r * 0.8, r * 0.8);
          const [ax, ay] = map(wx - 0.25, wy + 0.12);
          g.fillStyle = moon ? '#6e8c56' : '#9dff7a'; g.fillRect(ax - r * 0.75, ay - r * 0.75, r * 1.5, r * 1.5);
        }
      }
    }
  }
}
// Up close the deposits are thousands of sprites a frame, so they're cached: each 8 x 8-tile chunk keeps an image
// of exactly its own square of the finished picture (everything within 2 tiles of it is drawn in the usual order,
// clipped to the square), so the chunks fit together into the same picture with no seams. Chunks sit on a
// device-pixel grid fixed to the world, and are redrawn when the zoom settles at a new level (stretched to fit
// while it moves), or when a building goes up or comes down on or near one. With the camera turned it draws directly.
const DEP_CH = 8, DEPV = { cz: 0, s: 0, dpr: 0, zSeen: 0, zAt: 0 };   // DEPV: the zoom and scale the cached set was drawn at
let depCache = new Map(), depPrev = null, depMem = 0, depCount = 0;   // depPrev: the set before, standing in while this one fills
function depSig(X0, Y0) {                         // what a chunk's picture depends on: deposits and buildings near it
  let h = 0; depCount = 0;
  for (let y = Math.max(0, Y0 - 3); y < Math.min(H, Y0 + DEP_CH + 3); y++) for (let x = Math.max(0, X0 - 3); x < Math.min(W, X0 + DEP_CH + 3); x++) {
    const i = y * W + x, d = depositOf[i];
    if (d >= 0) depCount++;
    h = (Math.imul(h, 31) + (d + 2) * 3 + (building[i] ? 1 : 0)) | 0;
  }
  return h;
}
// a chunk's cached picture if it's still good (null if it needs drawing)
function depCached(cx, cy, ver, now) {
  const key = cy * 4096 + cx, e = depCache.get(key);
  if (!e || e.ver !== ver) return null;
  if (now - e.at > 150) {                         // look for new or removed buildings around it a few times a second
    if (e.sig !== depSig(cx * DEP_CH, cy * DEP_CH)) return null;
    e.at = now;
  }
  depCache.delete(key); depCache.set(key, e);    // most recently used last
  return e;
}
function depChunk(cx, cy, s, ver) {
  const key = cy * 4096 + cx, X0 = cx * DEP_CH, Y0 = cy * DEP_CH, sig = depSig(X0, Y0);
  let e = depCache.get(key);
  if (e) { depMem -= e.mem; depCache.delete(key); }
  const X1 = Math.min(W, X0 + DEP_CH), Y1 = Math.min(H, Y0 + DEP_CH);
  const px0 = Math.round(X0 * s), py0 = Math.round(Y0 * s), w = Math.round(X1 * s) - px0, h = Math.round(Y1 * s) - py0;
  e = { sig, ver, px0, py0, c: null, mem: 0, at: performance.now() };
  if (depCount && w > 0 && h > 0) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    paintDeposits(c.getContext('2d'), Math.max(0, X0 - 2), Math.max(0, Y0 - 2), Math.min(W - 1, X1 + 1), Math.min(H - 1, Y1 + 1), s, 1,
      (wx, wy) => [wx * s - px0, wy * s - py0]);
    e.c = c; e.mem = w * h; depMem += e.mem;
  }
  depCache.set(key, e);
  for (const [k, old] of depCache) { if (depMem <= 12e6) break; depMem -= old.mem; depCache.delete(k); }   // keep it under ~48 MB
  return e;
}
// Uranium glows: a soft green halo that slowly pulses over every deposit (it scales with the map, so it stays
// in proportion zoomed out), and up close a sparkle that twinkles on its tiles now and then. Drawing only; there are only a few deposits.
// Helium-3 glitters: zoomed out a faint silver shimmer marks the deposit; up close its grains twinkle, a few at a time.
function heliumGlitter(d, z) {
  const [sx, sy] = toScreen(d.cx + 0.5, d.cy + 0.5), r = Math.max(2, Math.sqrt(d.tiles.length) * 1.6 * z);
  if (sx < -r || sy < -r || sx > cw + r || sy > ch + r) return;
  if (z < CFG.detailZoom) {
    const a = 0.16 + 0.1 * Math.sin(game.time * 1.7 + d.cx), g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    g.addColorStop(0, `rgba(230,236,255,${a})`); g.addColorStop(1, 'rgba(230,236,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
  }
  if (z < 3) return;
  for (const t of d.tiles) for (let k = 0; k < 2; k++) {
    const x = t % W, y = (t / W) | 0, ph = (game.time * 1.3 + hash2(x + k * 9, y, 64) * 5) % 1.6;
    if (ph > 0.35) continue;
    const e = Math.sin(ph / 0.35 * Math.PI), [px, py] = toScreen(x + 0.15 + hash2(x, y + k * 9, 65) * 0.7, y + 0.15 + hash2(x + k * 9, y + 3, 66) * 0.7), L = (0.1 + 0.12 * e) * z;
    ctx.strokeStyle = `rgba(240,246,255,${0.95 * e})`; ctx.lineWidth = Math.max(1, z * 0.04);
    ctx.beginPath(); ctx.moveTo(px - L, py); ctx.lineTo(px + L, py); ctx.moveTo(px, py - L); ctx.lineTo(px, py + L); ctx.stroke();
  }
}
function drawUraniumGlow(z) {
  ctx.globalCompositeOperation = 'lighter';
  for (const d of deposits) {
    if (d.type === 'helium' && d.tiles.length) { heliumGlitter(d, z); continue; }
    if (d.type !== 'uranium' || !d.tiles.length || onMoon(d.tiles[0])) continue;   // (a nuked deposit has no tiles left; the Moon's doesn't glow)
    const [sx, sy] = toScreen(d.cx + 0.5, d.cy + 0.5), close = z >= CFG.detailZoom, r = Math.max(2, Math.sqrt(d.tiles.length) * (close ? 1.2 : 2.4) * z);   // (no bigger minimum: zooming out, it shrinks with the map)
    if (sx < -r || sy < -r || sx > cw + r || sy > ch + r) continue;
    const pulse = (0.5 + 0.5 * Math.sin(game.time * 2.4 + d.cx * 0.37)) * (close ? 0.6 : 1);
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    const a0 = close ? 0.18 : 0.35;
    g.addColorStop(0, `rgba(150,255,100,${a0 + 0.25 * pulse})`); g.addColorStop(0.5, `rgba(110,240,80,${a0 / 2 + 0.12 * pulse})`); g.addColorStop(1, 'rgba(80,220,60,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
    if (z < 3) continue;
    for (const t of d.tiles) {                   // sparkles: each tile glints in turn
      const x = t % W, y = (t / W) | 0, ph = (game.time * 0.9 + hash2(x, y, 77) * 7) % 3.2;
      if (ph > 0.5) continue;
      const k = Math.sin(ph / 0.5 * Math.PI), [px, py] = toScreen(x + 0.25 + hash2(x, y, 78) * 0.5, y + 0.25 + hash2(x, y, 79) * 0.5), L = (0.18 + 0.12 * k) * z;
      ctx.strokeStyle = `rgba(230,255,210,${0.9 * k})`; ctx.lineWidth = Math.max(1, z * 0.05);
      ctx.beginPath(); ctx.moveTo(px - L, py); ctx.lineTo(px + L, py); ctx.moveTo(px, py - L); ctx.lineTo(px, py + L); ctx.stroke();
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}
function drawDepositsDetail(x0, y0, x1, y1, z) {
  const now = performance.now();
  if (cam.rot || z * dpr > 64) { paintDeposits(ctx, x0, y0, x1, y1, z, dpr, toScreen); return; }
  if (z !== DEPV.zSeen) { DEPV.zSeen = z; DEPV.zAt = now; }
  // A set of chunks is drawn at one zoom. While the zoom moves, that set is stretched to fit; a new set (at the
  // current zoom) starts when the zoom settles at a new level, or drifts too far to stretch. Until a new set's
  // chunk is ready, the old set's stretched picture stands in for it, so crossing into this view never stalls.
  const settled = now - DEPV.zAt > 200, r = z / DEPV.cz;
  if (dpr !== DEPV.dpr || !DEPV.cz || (r !== 1 && (settled || r < 0.6 || r > 1.6))) {
    depPrev = DEPV.cz && dpr === DEPV.dpr && depCache.size ? { map: depCache, s: DEPV.s } : null;
    depCache = new Map(); depMem = 0;
    Object.assign(DEPV, { cz: z, s: z * dpr, dpr });
  }
  const s = DEPV.s, sNow = z * dpr, ver = Object.keys(RAS).length * 1000 + PIXEL_ART.size;   // (sprites that finish loading later redraw the chunks)
  const fx = (cam.x * z - cw / 2) * dpr, fy = (cam.y * z - ch / 2) * dpr, offX = Math.round(fx), offY = Math.round(fy);   // the screen's corner, device pixels
  const blit = (e, es) => {                        // a chunk's picture (drawn at scale es) onto the screen at the current zoom
    if (!e.c) return;
    const q = sNow / es;
    if (q === 1) { ctx.drawImage(e.c, e.px0 - offX, e.py0 - offY); return; }
    const ax = Math.floor(e.px0 * q - fx), ay = Math.floor(e.py0 * q - fy);   // (whole pixels, a hair over: no seams between chunks)
    ctx.drawImage(e.c, ax, ay, Math.ceil((e.px0 + e.c.width) * q - fx) - ax, Math.ceil((e.py0 + e.c.height) * q - fy) - ay);
  };
  // Chunks that need drawing get a few milliseconds a frame. One that isn't ready yet shows the old set's picture,
  // or failing that is drawn directly, clipped to its own square (cached and direct ones fit together), as long as
  // the frame has time: past that it's left for the next frames, so arriving at this zoom never stalls a frame.
  // Time left over goes to the ring of chunks just outside the view, so panning finds them ready.
  const t0 = now, cx0 = Math.floor(x0 / DEP_CH), cx1 = Math.floor(x1 / DEP_CH), cy0 = Math.floor(y0 / DEP_CH), cy1 = Math.floor(y1 / DEP_CH);
  let usedPrev = false;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = sNow !== s;
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    let e = depCached(cx, cy, ver, t0);
    if (!e && performance.now() - t0 < 4) e = depChunk(cx, cy, s, ver);
    if (e) { blit(e, s); continue; }
    const p = depPrev && depPrev.map.get(cy * 4096 + cx);
    if (p && p.ver === ver) { ctx.imageSmoothingEnabled = true; blit(p, depPrev.s); ctx.imageSmoothingEnabled = sNow !== s; usedPrev = true; continue; }
    if (performance.now() - t0 > 6) continue;
    const X0 = cx * DEP_CH, Y0 = cy * DEP_CH, X1 = Math.min(W, X0 + DEP_CH), Y1 = Math.min(H, Y0 + DEP_CH), px0 = Math.round(X0 * sNow), py0 = Math.round(Y0 * sNow);
    ctx.save(); ctx.beginPath(); ctx.rect(px0 - offX, py0 - offY, Math.round(X1 * sNow) - px0, Math.round(Y1 * sNow) - py0); ctx.clip();
    paintDeposits(ctx, Math.max(0, X0 - 2), Math.max(0, Y0 - 2), Math.min(W - 1, X1 + 1), Math.min(H - 1, Y1 + 1), sNow, 1, (wx, wy) => [wx * sNow - offX, wy * sNow - offY]);
    ctx.restore();
  }
  ctx.restore();
  if (!usedPrev) depPrev = null;                   // the new set covers the view: let the old one go
  for (let cy = cy0 - 1; cy <= cy1 + 1; cy++) for (let cx = cx0 - 1; cx <= cx1 + 1; cx++) {
    if (cy >= cy0 && cy <= cy1 && cx >= cx0 && cx <= cx1) continue;
    if (performance.now() - t0 >= 4) return;
    if (cx >= 0 && cy >= 0 && cx * DEP_CH < W && cy * DEP_CH < H && !depCached(cx, cy, ver, t0)) depChunk(cx, cy, s, ver);
  }
}

// The houses around a settlement are drawn, not built: more of them (and bigger ones) as it grows.
// Always the same spots for the same settlement, skipping water, deposits and real buildings.
function sprawlOf(b) {
  const lvl = settlementLevel(b), n = Math.min(lvl >= 4 ? 36 : 26, Math.floor(settlementCap(b) / 8));
  if (b._n === n && b._lvl === lvl) return b.sprawl;
  const side = sideOf(b.i), cx = b.i % W, cy = (b.i / W) | 0, out = [], used = new Set([b.i]);
  for (let k = 0; k < 90 && out.length < n; k++) {
    const a = hash2(b.i % 9973, k, 71) * Math.PI * 2, rad = 1.7 + hash2(b.i % 9973, k, 72) * (1.2 + Math.sqrt(k) * 0.55);
    const x = Math.round(cx + Math.cos(a) * rad), y = Math.round(cy + Math.sin(a) * rad);
    if (!inb(x, y)) continue;
    const t = idx(x, y);
    if (used.has(t) || !isLand(t) || sideOf(t) !== side || building[t] || depositOf[t] >= 0) continue;
    used.add(t);
    out.push({ x, y, type: lvl >= 3 && rad < (lvl >= 4 ? 4.6 : 3.2) ? 'house3' : lvl >= 2 && rad < 3.8 ? 'house2' : 'house', v: hash2(x, y, 73) });
  }
  out.sort((p, q) => p.y - q.y);
  b._n = n; b._lvl = lvl; b.sprawl = out;
  return out;
}
const OWN_HEX = '#2f7de1';
// The looks each kind of house comes in (sprites/house*.png), and where a look's chimney is (sprite pixels,
// 32x32) for its smoke. A house keeps its look: it's picked from its spot.
const HOUSE_LOOKS = { house: ['house', 'houseB', 'houseC', 'houseD'], house2: ['house2', 'house2B', 'house2C'], house3: ['house3', 'house3B', 'house3C'] };
const CHIMNEY = { house: [20, 10], houseC: [11, 11], house2: [20, 7] };
// On the Moon the houses are dust-covered domes, glass domes from Metropolis up, with no chimneys (CHIMNEY has none of them)
const MOON_LOOKS = { house: ['moonHouse', 'moonHouseB', 'moonHouseC'], house2: ['moonHouse2', 'moonHouse2B'], house3: ['moonHouse3', 'moonHouse3B'] };
const lookOf = h => { const L = (h.y >= MOON_Y0 ? MOON_LOOKS : HOUSE_LOOKS)[h.type]; return L[Math.min(L.length - 1, Math.floor((h.v || 0) * L.length))]; };
function drawSettlementDetail(b, z) {
  const x = b.i % W, y = (b.i / W) | 0, lvl = settlementLevel(b), size = z * 1.3, houses = sprawlOf(b);
  // front-on, so back rows first: the houses behind the centre, the centre, then the houses in front of it
  const house = h => { const look = lookOf(h); drawSprite(RAS[look] ? look : h.type, h.x + 0.5, h.y + 0.5, size); };
  for (const h of houses) if (h.y <= y) house(h);
  drawSprite(settleSprite(b, lvl), x + 0.5, y + 0.3, z * (2.5 + lvl * 0.35));
  for (const h of houses) if (h.y > y) house(h);
  // chimney smoke: a few soft puffs rising and drifting off, each house on its own beat
  const px = Math.max(1.5, size / 32 * 1.6);
  for (const h of houses) {
    const c = CHIMNEY[lookOf(h)];
    if (!c || hash2(h.x, h.y, 74) > 0.6) continue;  // not every chimney is lit
    const [sx, sy] = toScreen(h.x + 0.5, h.y + 0.5), cx = sx + (c[0] / 32 - 0.5) * size, cy = sy + (c[1] / 32 - 0.5) * size;
    for (let k = 0; k < 3; k++) {
      const f = (game.time * 0.45 + h.v * 7 + k / 3) % 1, s = px * (1 + f * 1.6);
      ctx.fillStyle = `rgba(226,228,230,${0.75 * (1 - f)})`;
      ctx.fillRect(cx + Math.sin(f * 4 + h.v * 9) * px + f * size * 0.18 - s / 2, cy - f * size * 0.5 - s / 2, s, s);
    }
  }
}
// A wood burner's chimney puffs smoke while it burns: thick and steady at full load, a thin wisp when it's
// barely needed, nothing when it's idle or out of wood. Puffs rise, swell, darken to grey and drift off.
// The helium-3 extractor's kiln at work: its coils and hot end pulse with light, heat shimmers up off it, and the
// radiators behind glow with the waste heat. Dark when it has no power. Drawing only.
const EXTRACTOR_SIZE = 2.4;                       // tiles across: a big plant (its sprite is 64x64)
// how many tiles across a building's sprite is drawn on the map (the placing preview uses the same, so you see its real size)
const spriteTiles = type => type === 'solar' ? 1.15 : type === 'pad' ? 1.7 : type === 'dock' ? 4 : type === 'extractor' ? EXTRACTOR_SIZE : 1.25;
function drawKiln(b, z) {
  const e = effortOf(b);
  if (e <= 0.01) return;
  const S = z * EXTRACTOR_SIZE, p = S / 64, [sx, sy] = toScreen(b.i % W + 0.5, ((b.i / W) | 0) + 0.5);
  const ox = sx - S / 2, oy = sy - S / 2, t = game.time, v = hash2(b.i % 9973, 5, 93);
  const pulse = 0.75 + 0.25 * Math.sin(t * 3.1 + v * 6);
  ctx.globalCompositeOperation = 'lighter';
  const glow = (x, y, rx, ry, col, a) => {
    const g = ctx.createRadialGradient(ox + x * p, oy + y * p, 0, ox + x * p, oy + y * p, rx * p);
    g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g; ctx.save(); ctx.translate(ox + x * p, oy + y * p); ctx.scale(1, ry / rx); ctx.translate(-(ox + x * p), -(oy + y * p));
    ctx.beginPath(); ctx.arc(ox + x * p, oy + y * p, rx * p, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  };
  glow(34, 43, 20, 8, '255,120,50', 0.35 * e * pulse);          // the kiln's coils
  glow(47, 43, 7, 6, '255,220,150', 0.55 * e * pulse);           // its white-hot end
  glow(29, 36, 16, 6, '255,90,50', 0.18 * e);                    // the radiators' feet
  ctx.globalCompositeOperation = 'source-over';
  for (let k = 0; k < 6; k++) {                                  // heat shimmering up off the drum
    const f = (t * 0.6 + k / 6 + v) % 1, x = 24 + (k * 37 % 24) + Math.sin(f * 6 + k) * 1.5, y = 38 - f * 16, s = (1 + f * 2) * p;
    ctx.fillStyle = `rgba(255,200,150,${0.3 * e * (1 - f)})`;
    ctx.fillRect(ox + x * p - s / 2, oy + y * p - s / 2, s, s);
  }
}
function drawBurnerSmoke(b, size) {
  let load = 1;                                    // an AI nation's burner just always runs
  if (owner[b.i]) {
    const c = game.countries[countryOf[b.i]], m = c && c.mw, cap = c && c.pw ? c.pw.burners * CFG.power.burnerWood : 0;
    load = m && cap ? Math.min(1, m.burn / cap) : 0;
  }
  if (load <= 0.01) return;
  const x = b.i % W, y = (b.i / W) | 0, v = hash2(x, y, 75);
  const [sx, sy] = toScreen(x + 0.5, y + 0.5);
  const cx = sx + (19.5 / 32 - 0.5) * size, cy = sy + (2 / 32 - 0.5) * size;   // the chimney's mouth on the sprite
  // Dirty wood smoke: sooty black out of the chimney, thinning to a brown-grey smear that hangs over the plant.
  // Each puff is a lump of a few squares, so it reads as billowing smoke, not a row of dots.
  const px = Math.max(2, size / 32 * 2.6), n = 5 + Math.round(load * 6), a0 = 0.7 + 0.25 * load;
  for (let k = 0; k < n; k++) {
    const f = (game.time * 0.36 + v * 5 + k / n) % 1, s = px * (1.1 + f * 3.8);
    const r = Math.round(28 + f * 92), g = Math.round(26 + f * 84), bl = Math.round(24 + f * 74);   // soot to dirty haze
    const a = a0 * Math.pow(1 - f, 0.6) * Math.min(1, f * 8);
    const wob = Math.sin(f * 5 + v * 11 + k) * px * 1.1;
    const x = cx + wob + f * f * size * 0.7, y = cy - f * size * 1.15;
    ctx.fillStyle = `rgba(${r},${g},${bl},${a})`;
    ctx.fillRect(x - s / 2, y - s / 2, s, s);
    ctx.fillStyle = `rgba(${r},${g},${bl},${a * 0.7})`;           // the lumps that make it billow
    ctx.fillRect(x - s * 0.95, y - s * 0.1, s * 0.6, s * 0.6);
    ctx.fillRect(x + s * 0.3, y - s * 0.75, s * 0.55, s * 0.55);
  }
  if (load > 0.3) {                                // a working plant leaves a dirty smudge hanging over it
    ctx.fillStyle = `rgba(60,52,44,${0.12 * load})`;
    ctx.beginPath(); ctx.ellipse(cx + size * 0.45, cy - size * 1.05, size * 0.75, size * 0.28, 0, 0, Math.PI * 2); ctx.fill();
  }
}
