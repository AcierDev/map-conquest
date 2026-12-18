'use strict';
// ---------- rockets: each launch pad assembles one from iron, then fuels it ----------
const rocketState = b => !b.rocket ? 'none' : b.rocket.iron < CFG.rocket.iron ? 'building' : b.rocket.fuel < CFG.rocket.tank - 0.01 ? 'fuelling' : 'ready';
function stepRockets(c, dt) {
  const R = CFG.rocket;
  let ironUse = 0;
  const ready = b => floatText(b.i % W + 0.5, ((b.i / W) | 0) - 1.5, b.supply || ferrying(b) ? 'Supply rocket ready' : 'Rocket ready', '#f2c14e');
  for (const b of c.pw.padList) {
    b.useIron = 0; b.useFuel = 0;                  // what it's taking right now, for its card
    if (b.paused) continue;
    if (!b.rocket) {                               // no rocket: build one at once, as soon as the country can pay for it
      if (c.res.iron - R.iron < R.ironReserve) continue;
      c.res.iron -= R.iron; ironUse += R.iron;
      b.rocket = { iron: R.iron, fuel: 0 };
      floatText(b.i % W + 0.5, ((b.i / W) | 0) - 1.5, `Rocket built: -${R.iron} iron`, '#f2c14e');
    }
    if (b.rocket.iron < R.iron) b.rocket.iron = R.iron;   // a half-built rocket from an older save: finish it
  }
  // fuel: the ice drills on each pipe network pump into the rockets filling on that network's pads, as fast as their
  // power lets them: more drills, faster fuelling. Pads filling at once share it evenly (a pad that's nearly full
  // passes what it can't take on to the others). No rocket to fill on the network: its drills wait.
  if (pipesDirty) buildPipes();
  for (const net of pipeNets) {
    if (net.c !== c) continue;
    const pump = net.drills.length * CFG.buildings.drill.fuel * (c.sat ?? 1) * dt;
    let left = pump, want = net.pads.filter(b => !b.paused && b.rocket && b.rocket.fuel < R.tank);
    while (left > 1e-9 && want.length) {
      const share = left / want.length, still = [];
      for (const b of want) {
        const k = b.rocket, take = Math.min(share, R.tank - k.fuel);
        k.fuel += take; left -= take; b.useFuel += dt > 0 ? take / dt : 0;
        if (k.fuel >= R.tank - 1e-6) { k.fuel = R.tank; ready(b); } else still.push(b);
      }
      want = still;
    }
    net.flow = dt > 0 ? (pump - left) / dt : 0;     // fuel moving in this network's pipes right now (its drills pound)
  }
  for (const b of c.pw.padList) {
    if (!b.paused && b.supply && b.rocket && b.rocket.fuel >= R.tank - 1e-6) {   // supplying a station: up it goes, by itself
      const st = stationByN(b.supply);
      if (!st) b.supply = null; else launchSupply(b, c, st);
    }
  }
  c.rocketIron = ironUse;                         // (paid in one go, so it isn't a rate for the top bar)
}
// ---------- the fusion warship's look: the Armored hull with the Armoured Ring reactor (see warship-designs) ----------
// Painted each frame into a small low-res canvas (one unit = one of its pixels; the ship is about 101 units from its
// engines to the tip of its laser head) and stamped onto the map scaled up with smoothing off, so it keeps the chunky
// pixel look of the other sprites. paint(o): o.t time, o.aim the laser head's swivel (radians, from straight ahead),
// o.fire, o.heat 0..1 (the reactor's gaps glow hotter), o.thrust 0..1 (main engines), o.turn -1/0/1 (steering jets),
// o.lit (reactor running), o.built 0..1 (on its dock, still going up: the rest shows as a faint outline). Screen only.
const WARSHIP = (() => {
  const O = '#2a1f1a', NOZ = '#8b93a3', CY = '#5adcff', TAU = Math.PI * 2;
  const LW = 124, LH = 64, OX = 62, OY = 32;      // the low-res canvas, and where the ship's middle (the reactor) sits in it
  const GUN = { hull: '#2b2f38', hi: '#3d434f', seam: '#14161b' }, TRIM = '#ff8a2a', EMIT = ['#d8261e', '#ff7a60'];
  const RCS = [[-33, -13, -1], [-33, 13, 1], [28, -11, -1], [28, 11, 1]];   // the four steering jets: x, y, which way they blow
  let cv = null, g = null;
  const st = w => { g.lineWidth = w || 2; g.strokeStyle = O; g.lineJoin = 'round'; g.lineCap = 'round'; };
  const pg = (p, f, noOut) => {
    g.beginPath(); g.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
    g.closePath(); if (!noOut) { st(); g.stroke(); } g.fillStyle = f; g.fill();
  };
  const ln = (x1, y1, x2, y2, c, w) => { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineWidth = w || 1.4; g.strokeStyle = c; g.lineCap = 'round'; g.stroke(); };
  const circ = (x, y, r, f, out) => { g.beginPath(); g.arc(x, y, r, 0, TAU); if (out) { st(); g.stroke(); } g.fillStyle = f; g.fill(); };
  const loop = (x, y, r, c, w) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.lineWidth = w; g.strokeStyle = c; g.stroke(); };
  const box = (x, y, w, h, f) => { g.beginPath(); g.rect(x, y, w, h); st(); g.stroke(); g.fillStyle = f; g.fill(); };
  const glow = (x, y, r, c0, c1) => { const gr = g.createRadialGradient(x, y, 0.5, x, y, r); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  const mirror = p => p.map((v, i) => (i % 2 ? -v : v));
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  function flame(x, y, len, t, k, thick) {
    const f = len * (0.8 + 0.25 * Math.sin(t * 28 + k * 2.3) + 0.15 * Math.random());
    g.fillStyle = 'rgba(90,220,255,.35)'; g.beginPath(); g.ellipse(x - f / 2, y, f / 2 + 1, thick + 1, 0, 0, TAU); g.fill();
    g.fillStyle = CY; g.beginPath(); g.ellipse(x - f * 0.4, y, f * 0.4, thick * 0.65, 0, 0, TAU); g.fill();
    g.fillStyle = '#e6fbff'; g.beginPath(); g.ellipse(x - f * 0.18, y, f * 0.2, thick * 0.35, 0, 0, TAU); g.fill();
  }
  function thruster(x, y, t, k, thr) {
    if (thr > 0) flame(x - 5, y, 12 * (0.45 + 0.55 * thr), t, k, 3);
    pg([x, y - 2, x - 5, y - 4, x - 5, y + 4, x, y + 2], NOZ);
  }
  function rcs(x, y, dir, on, t) {
    if (on) {
      const L = 4 + 2 * Math.sin(t * 40) + Math.random();
      g.fillStyle = 'rgba(90,220,255,.45)'; g.beginPath(); g.ellipse(x, y + dir * (2 + L / 2), 1.8, L / 2 + 1, 0, 0, TAU); g.fill();
      g.fillStyle = '#dff9ff'; g.beginPath(); g.ellipse(x, y + dir * (1.5 + L / 3), 0.9, L / 3, 0, 0, TAU); g.fill();
    }
    g.fillStyle = O; g.fillRect(x - 1.6, y - 1.6 + dir * 0.6, 3.2, 3.2); g.fillStyle = '#7f8aa0'; g.fillRect(x - 1, y - 1 + dir * 0.6, 2, 2);
  }
  // the Armoured Ring: thick gunmetal plates with molten orange showing through the gaps, three blades turning round
  // a little sun. Cold (not yet lit) it is dark.
  function reactor(cx, cy, R, t, f, h, lit) {
    circ(cx, cy, R + 0.6, O);
    loop(cx, cy, R - 1.8, lit ? `rgba(255,${(120 + 60 * h) | 0},40,${0.75 + 0.25 * h})` : '#3a2a22', 3.6);
    for (let i = 0; i < 8; i++) {
      const a0 = i * TAU / 8 + 0.09, a1 = (i + 1) * TAU / 8 - 0.09;
      g.beginPath(); g.arc(cx, cy, R, a0, a1); g.arc(cx, cy, R - 3.6, a1, a0, true); g.closePath();
      g.fillStyle = i % 2 ? '#3d434f' : '#343a45'; g.fill();
      const am = (a0 + a1) / 2; circ(cx + Math.cos(am) * (R - 1.8), cy + Math.sin(am) * (R - 1.8), 0.55, '#6b7382');
    }
    circ(cx, cy, R - 3.6, '#120c0a');
    if (lit) glow(cx, cy, R - 3.6, `rgba(255,110,40,${0.5 + 0.4 * h})`, 'rgba(255,60,20,0)');
    const sp = lit ? 0.6 * t * (1 + h * 2) : 0.4;
    for (let i = 0; i < 3; i++) {
      const a = sp + i * TAU / 3;
      pg([cx + Math.cos(a - 0.3) * 3, cy + Math.sin(a - 0.3) * 3, cx + Math.cos(a) * (R - 4.4), cy + Math.sin(a) * (R - 4.4),
        cx + Math.cos(a + 0.3) * 3, cy + Math.sin(a + 0.3) * 3], lit ? '#ff6a2a' : '#4a3a30', true);
    }
    const p = lit ? 1 + 0.15 * Math.sin(t * 9) + (f ? 0.25 : 0) : 0.8;
    circ(cx, cy, 4 * p, lit ? '#ff5a1f' : '#3a302a'); circ(cx, cy, 2 * p, lit ? '#ffe0a0' : '#4a4038');
  }
  // the laser head: a ball joint, an arm, and two prongs round the red emitter. It swivels to aim (a: radians).
  function head(px, py, a, t, fire, s) {
    g.save(); g.translate(px, py); g.rotate(a);
    circ(0, 0, 4.2 * s / 1.8, '#2f3440', true); circ(0, 0, 1.6 * s / 1.8, '#4a5672');
    box(0, -2 * s / 1.8, 7 * s, 4 * s / 1.8, '#2f3440');
    for (const k of [-1, 1]) {
      pg([1 * s, 0, 4.5 * s, 5.2 * s * k, 10.5 * s, 4 * s * k, 11 * s, 2.6 * s * k, 5.5 * s, 3.4 * s * k, 3 * s, 0.8 * s * k], '#2f3440');
      ln(5 * s, 4.4 * s * k, 10 * s, 3.4 * s * k, TRIM, 0.9);
    }
    if (fire) { g.fillStyle = rgba(EMIT[0], 0.45); g.beginPath(); g.arc(7.5 * s, 0, 4 * s, 0, TAU); g.fill(); }
    circ(7.5 * s, 0, 2.1 * s, fire ? EMIT[1] : EMIT[0], true);
    circ(7.1 * s, -0.6 * s, 0.7 * s, '#ffffff');
    if (fire) for (let i = 0; i < 6; i++) {
      const aa = (i - 2.5) * 0.5;
      if (Math.random() < 0.7) ln(7.5 * s + Math.cos(aa) * 3.6 * s, Math.sin(aa) * 3.6 * s, 7.5 * s + Math.cos(aa) * 5.2 * s, Math.sin(aa) * 5.2 * s, EMIT[0], 1.4);
    }
    g.restore();
  }
  function hull(o) {
    const t = o.t || 0, f = !!o.fire, h = o.heat || 0, lit = o.lit !== false, thr = o.thrust || 0;
    thruster(-40, -5, t, 0, thr); thruster(-40, 5, t, 1, thr);
    for (const p of [[-28, -12, -36, -24, -22, -24, -14, -12], [19, -10, 26, -18, 31, -17, 29, -10]]) { pg(p, GUN.hull); pg(mirror(p), GUN.hull); }
    ln(-35, -23, -23, -23, TRIM, 1); ln(-35, 23, -23, 23, TRIM, 1);
    ln(26, -17, 30, -16.4, TRIM, 0.9); ln(26, 17, 30, 16.4, TRIM, 0.9);
    pg([-40, -8, -36, -13, -16, -13, -13, -8, -13, 8, -16, 13, -36, 13, -40, 8], GUN.hull);
    pg([-36, -13, -16, -13, -14, -9, -38, -9], GUN.hi, true);
    ln(-30, -13, -30, 13, GUN.seam, 0.9); ln(-22, -13, -22, 13, GUN.seam, 0.9);
    ln(-36, 4, -18, 4, rgba(TRIM, lit ? 0.6 + 0.3 * Math.sin(t * 5) : 0.25), 1.2);
    ln(-13, 0, -3, 0, O, 3.5); ln(15, 0, 17, 0, O, 3.5);
    reactor(0, 0, 15, t, f, h, lit);
    pg([16, -7, 19, -11, 30, -11, 33, -6, 33, 6, 30, 11, 19, 11, 16, 7], GUN.hull);
    pg([19, -11, 30, -11, 32, -7, 17, -7], GUN.hi, true);
    ln(24, -11, 24, 11, GUN.seam, 0.9);
    circ(28.5, 0, 1.1, rgba(TRIM, lit ? 0.5 + 0.4 * h : 0.2));
    for (const [x, y, dir] of RCS) rcs(x, y, dir, !!o.turn && ((o.turn > 0) === ((x > 0) === (dir < 0))), t);
    head(35, 0, o.aim || 0, t, f, 1.9);
  }
  function paint(o) {
    if (!cv) { cv = document.createElement('canvas'); cv.width = LW; cv.height = LH; g = cv.getContext('2d'); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, LW, LH); g.translate(OX, OY);
    const built = o.built ?? 1;
    if (built >= 1) { hull(o); return cv; }
    const cut = -46 + 104 * built;               // it goes up from the engines forward
    g.save(); g.beginPath(); g.rect(-OX, -OY, cut + OX, LH); g.clip(); hull({ ...o, lit: false, thrust: 0, turn: 0 }); g.restore();
    g.save(); g.globalAlpha = 0.2; g.beginPath(); g.rect(cut, -OY, LW, LH); g.clip(); hull({ ...o, lit: false, thrust: 0, turn: 0 }); g.restore();
    if (o.working) {                               // the welding line, sparking
      g.fillStyle = 'rgba(255,230,170,0.85)'; g.fillRect(cut - 0.5, -15, 1, 30);
      for (let i = 0; i < 5; i++) {
        const y = -14 + Math.random() * 28, a = Math.random() * TAU, l = 1 + Math.random() * 3;
        ln(cut, y, cut + Math.cos(a) * l, y + Math.sin(a) * l, Math.random() < 0.5 ? '#ffd23f' : '#fff4d0', 0.8);
      }
    }
    return cv;
  }
  // put a painted ship on the screen: its middle at (sx, sy), turned to ang, `u` screen pixels a unit
  function stamp(c, sx, sy, ang, u) {
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(ang); ctx.scale(u, u);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(c, -OX, -OY); ctx.restore();
  }
  return { paint, stamp, LEN: 101, PIV: [35, 0], TIP: 35 + 7.5 * 1.9 };
})();
// screen pixels per warship unit at zoom z (the ship is CFG.warship.size tiles long)
const shipUnit = z => Math.max(z * CFG.warship.size, 60) / WARSHIP.LEN;

// A star dock (detail view): a long gunmetal deck with chasing orange lights down both edges, cradle clamps holding
// the warship, and a control tower; the warship lies on it, going up from its engines forward while it's built.
// Under the deck, a bar: the build, then the helium-3 going into its tank.
function drawDocks(z, x0, y0, x1, y1) {
  for (const b of game.buildings) {
    if (b.type !== 'dock') continue;
    const x = b.i % W, y = (b.i / W) | 0;
    if (x < x0 - 8 || x > x1 + 8 || y < y0 - 5 || y > y1 + 5) continue;
    drawDock(b, z);
  }
}
function drawDock(b, z) {
  const S = CFG.warship, [sx, sy] = toScreen(b.i % W + 0.5, ((b.i / W) | 0) + 0.5), t = game.time, k = b.ship, st = shipState(b);
  const u = shipUnit(z), dw = 112 * u, dh = 50 * u, lw = Math.max(1, 1.2 * u);
  const rect = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
  ctx.save(); ctx.translate(sx, sy);
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; rect(-dw / 2 + 4 * u, -dh / 2 + 5 * u, dw, dh, 5 * u); ctx.fill();   // its shadow
  ctx.fillStyle = '#767c87'; ctx.strokeStyle = '#2a2e36'; ctx.lineWidth = lw; rect(-dw / 2, -dh / 2, dw, dh, 5 * u); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#5c626d'; rect(-dw / 2 + 6 * u, -dh / 2 + 8 * u, dw - 12 * u, dh - 16 * u, 3 * u); ctx.fill();   // the bay
  ctx.strokeStyle = '#686e79'; ctx.lineWidth = Math.max(1, 0.8 * u);
  for (let x = -dw / 2 + 14 * u; x < dw / 2 - 8 * u; x += 12 * u) { ctx.beginPath(); ctx.moveTo(x, -dh / 2 + 8 * u); ctx.lineTo(x, dh / 2 - 8 * u); ctx.stroke(); }
  // hazard stripes at both ends of the bay
  ctx.save(); rect(-dw / 2 + 6 * u, -dh / 2 + 8 * u, dw - 12 * u, dh - 16 * u, 3 * u); ctx.clip();
  ctx.fillStyle = 'rgba(255,138,42,0.55)';
  for (const end of [-1, 1]) for (let j = -6; j < 6; j++) {
    const bx = end * (dw / 2 - 9 * u), by = j * 6 * u;
    ctx.beginPath(); ctx.moveTo(bx - 3 * u, by); ctx.lineTo(bx + 3 * u, by + 3 * u); ctx.lineTo(bx + 3 * u, by + 6 * u); ctx.lineTo(bx - 3 * u, by + 3 * u); ctx.fill();
  }
  ctx.restore();
  // chasing orange lights down both long edges (faster while it builds or fuels)
  const n = 14, run = st === 'building' || st === 'fuelling' ? 9 : 3;
  for (let j = 0; j < n; j++) {
    const on = ((j - t * run) % n + n) % n < 2.2, lx = -dw / 2 + (j + 0.5) * dw / n;
    for (const ly of [-dh / 2 + 4 * u, dh / 2 - 4 * u]) {
      ctx.fillStyle = on ? '#ffb347' : 'rgba(255,138,42,0.35)';
      ctx.beginPath(); ctx.arc(lx, ly, (on ? 1.6 : 1.1) * u, 0, Math.PI * 2); ctx.fill();
      if (on) { ctx.fillStyle = 'rgba(255,160,60,0.25)'; ctx.beginPath(); ctx.arc(lx, ly, 3.6 * u, 0, Math.PI * 2); ctx.fill(); }
    }
  }
  // the cradle clamps: out from both long edges to the hull
  ctx.fillStyle = '#4a505c'; ctx.strokeStyle = '#2a2e36'; ctx.lineWidth = lw;
  for (const cx of [-26, 24]) for (const side of [-1, 1]) {
    const y0 = side * (dh / 2 - 7 * u), y1 = side * (cx < 0 ? 13 : 11) * u;
    ctx.beginPath(); ctx.rect(cx * u - 2.5 * u, Math.min(y0, y1), 5 * u, Math.abs(y1 - y0)); ctx.fill(); ctx.stroke();
  }
  // the control tower, at the back corner
  ctx.fillStyle = '#3d434f'; rect(-dw / 2 - 2 * u, -dh / 2 - 9 * u, 16 * u, 14 * u, 2 * u); ctx.fill(); ctx.stroke();
  ctx.fillStyle = `rgba(90,220,255,${0.6 + 0.3 * Math.sin(t * 2)})`; ctx.fillRect(-dw / 2 + 1 * u, -dh / 2 - 6 * u, 10 * u, 3 * u);
  if (k) {                                         // the warship on its cradle
    const img = WARSHIP.paint({ t, built: k.built, working: st === 'building' && !b.paused && !b.stall, lit: k.built >= 1,
      heat: st === 'fuelling' && b.useHe > 0 ? 0.35 : 0.1, aim: k.built >= 1 ? 0.3 * Math.sin(t * 0.45) : 0 });
    ctx.fillStyle = 'rgba(10,12,18,0.4)'; ctx.beginPath(); ctx.ellipse(3 * u, 4 * u, 44 * u, 17 * u, 0, 0, Math.PI * 2); ctx.fill();   // its shadow on the bay
    WARSHIP.stamp(img, 0, 0, 0, u);
  }
  ctx.restore();
  // under the deck: what it's doing
  if (!owner[b.i]) return;
  const by = sy + dh / 2 + 4, w = dw * 0.55, h = Math.max(3, z * 0.16);
  const txt = b.paused ? 'Paused' : st === 'none' ? 'No warship' : st === 'building' ? (b.stall ? `Waiting for ${b.stall === 'power' ? 'power' : b.stall}` : `Building ${Math.floor(k.built * 100)}%`)
    : st === 'fuelling' ? (b.stall === 'helium' ? 'Waiting for helium-3' : b.stall === 'reserve' ? 'Saving helium-3 for power' : `Helium-3 ${Math.floor(k.fuel / S.tank * 100)}%`) : 'Warship ready';
  if (z < CFG.detailZoom) return;                  // (further out, the base's name sits here: the card says what it's doing)
  if (k && st !== 'ready') {
    const f = st === 'building' ? k.built : k.fuel / S.tank;
    ctx.fillStyle = 'rgba(20,26,37,0.85)'; ctx.fillRect(sx - w / 2 - 1, by - 1, w + 2, h + 2);
    ctx.fillStyle = b.paused ? '#8a9198' : st === 'building' ? '#ff8a2a' : '#c9d0e0'; ctx.fillRect(sx - w / 2, by, w * f, h);
  }
  ctx.font = `700 ${Math.round(clamp(z * 0.5, 10, 14))}px 'Segoe UI', Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  const ty = k && st !== 'ready' ? by + h + 3 : by;
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(4,6,12,0.85)'; ctx.strokeText(txt, sx, ty);
  ctx.fillStyle = b.paused || b.stall ? '#e8a77f' : st === 'ready' ? '#ffb347' : '#e8edf2'; ctx.fillText(txt, sx, ty);
}

// ---------- star docks: the warship, built a slice at a time, then fuelled with helium-3 ----------
// b.ship on a dock: { n, built 0..1, fuel (helium-3), hp 0..1 }. Building runs at the country's power (c.sat) and
// takes, each moment, that moment's share of the whole cost; short of any of it, it waits (b.stall says what for).
// Built, it takes helium-3 from the country into its tank. Every screen steps this the same way (lockstep).
const DOCK_SPAN = { w: 5, h: 2 };                 // the open ground a dock needs round it, in tiles (its deck and the ship)
// is tile (x, y) under a star dock's deck (where the warship lies)? Drawing only: rocks aren't drawn there
const underDock = (x, y) => game.buildings.some(b => b.type === 'dock' && Math.abs(b.i % W - x) <= DOCK_SPAN.w && Math.abs(((b.i / W) | 0) - y) <= DOCK_SPAN.h);
const shipState = b => !b.ship ? 'none' : b.ship.built < 1 ? 'building' : b.ship.fuel < CFG.warship.tank - 0.01 ? 'fuelling' : 'ready';
function stepDocks(c, dt) {
  const S = CFG.warship;
  for (const b of c.pw.dockList) {
    const k = b.ship;
    b.stall = null; b.useHe = 0;
    if (!k || b.paused) continue;
    if (k.built < 1) {
      const f = Math.min(1 - k.built, dt / S.build * (c.sat ?? 1));
      if (!(f > 0)) { b.stall = 'power'; continue; }
      const miss = Object.keys(S.cost).find(r => (c.res[r] || 0) < S.cost[r] * f);
      if (miss) { b.stall = miss; continue; }
      const slice = {};
      for (const r in S.cost) { slice[r] = S.cost[r] * f; c.res[r] -= slice[r]; }
      noteSpend(c, slice);
      k.built += f;
      if (k.built >= 1 - 1e-9) {
        k.built = 1;
        floatText(b.i % W + 0.5, ((b.i / W) | 0) - 3, `Warship ${k.n} built`, '#ff8a2a');
        tell(c.player, `Warship ${k.n} is built at ${c.short}'s star dock. It is filling its tank with helium-3.`);
      }
      continue;
    }
    if (k.fuel < S.tank) {                         // on its dock: the tank fills from the country's helium-3
      const keep = heKeep(c), take = Math.min(S.refuel * dt, S.tank - k.fuel, Math.max(0, (c.res.helium || 0) - keep));
      if (take > 0) { k.fuel += take; c.res.helium -= take; b.useHe = dt > 0 ? take / dt : 0; }
      else b.stall = keep > 0 && (c.res.helium || 0) > 0.5 ? 'reserve' : 'helium';
      if (k.fuel >= S.tank - 1e-6) { k.fuel = S.tank; floatText(b.i % W + 0.5, ((b.i / W) | 0) - 3, `Warship ${k.n} fuelled`, '#ff8a2a'); }
    }
  }
}
// the helium-3 a dock must leave for the country's fusion plants
const heKeep = c => CFG.warship.heReserve * ((c.pw && c.pw.fusions) || 0);
// what a dock building a warship wants shipped in: about a minute's worth of what it still needs
function dockNeed(C, r) {
  const S = CFG.warship;
  if (!S.cost[r] || !C.pw || !C.pw.dockList) return 0;
  let n = 0;
  for (const b of C.pw.dockList) if (!b.paused && b.ship && b.ship.built < 1) n += Math.min(S.cost[r] * (1 - b.ship.built), S.cost[r] * 60 / S.build);
  return n;
}
function startShip(b) {
  if (b.ship) return;
  game.shipN = (game.shipN || 0) + 1;
  b.ship = { n: game.shipN, built: 0, fuel: 0, hp: 1 };
  b.paused = false;
  tell(PID, `Warship ${b.ship.n} is going up at the star dock: about ${secs(CFG.warship.build)} on full power, paid as it's built`);
}
// Launch: the warship lifts off its dock with what's in its tank (Moon ground, so it starts in the Moon's frame)
function launchShip(b) {
  const k = b.ship;
  if (!k || k.built < 1 || k.fuel < 1) return;
  const gx = b.i % W + 0.5, gy = ((b.i / W) | 0) + 0.5, M = moonAt(game.time), [x, y] = gridToWorldAt(gx, gy, M), C = countryAt(b.i);
  const f = { x, y, vx: M.vx, vy: M.vy, a: Math.atan2(y - M.y, x - M.x), fuel: k.fuel, throttle: 1, engine: false, landed: true, left: false, orbit: false, t: 0, trail: [[x, y]],
    n: ++rocketCount, over: FLY_MOON, h: 0, vh: 0, gx, gy, gvx: 0, gvy: 0, pad: null, home: C ? C.id : null, player: PID,
    crew: 0, kit: { wood: 0, stone: 0, iron: 0 }, ship: true, sn: k.n, hp: k.hp ?? 1, dock: b.i };
  b.ship = null;
  game.flights.push(f);
  if (PID !== ME) return;
  takeRocket(f);
  toast(`Warship ${f.sn} launched. ${say('Space: engine · E / Q: throttle · A / D: turn · fly to Earth and park in low orbit · land back on your star dock to refuel',
    'Engine on starts it, ▲ ▼ throttle, ◀ ▶ turn. Fly to Earth and park in low orbit; land back on your star dock to refuel.')}`);
}
// A warship touching down: too fast and it's wrecked; gently on your own empty star dock, it docks (and refuels
// there); anywhere else, on land or water, it just sits down, ready to lift off again.
function shipTouch(f, moon, kind, at) {
  if (kind === 'fast') {                           // wrecked: its reactor goes (a fusion blast over the world)
    floatSpace(f.x, f.y, 'Warship lost', '#ff7a6b');
    return later(() => shipDies(f, `hit the ground too fast${moon ? ' on the Moon' : ''}`));
  }
  f.landed = true; f.h = 0; f.vh = 0; f.orbit = false;
  if (moon) { f.gvx = f.gvy = 0; } else { f.vx = f.vy = 0; }
  f.trail = [[f.x, f.y]];
  if (moon) {                                      // on an empty star dock of its player's: in it goes
    const p1 = (f.player ?? 0) + 1;
    const d = game.buildings.find(b => b.type === 'dock' && owner[b.i] === p1 && !b.ship && Math.hypot(b.i % W + 0.5 - f.gx, ((b.i / W) | 0) + 0.5 - f.gy) <= CFG.warship.dockR);
    if (d) {
      d.ship = { n: f.sn, built: 1, fuel: f.fuel, hp: f.hp ?? 1 };
      floatSpace(f.x, f.y - 6, 'DOCKED', '#ffb347');
      tell(f.player ?? 0, `Warship ${f.sn} is back in its star dock: it refuels there with helium-3.`);
      return endFlight(f);
    }
  }
  floatSpace(f.x, f.y - 6, moon ? 'ON THE MOON' : 'LANDED', '#ffb347');
  tell(f.player ?? 0, `Warship ${f.sn} has landed${moon ? ' on the Moon' : ''}.${moon ? ' Set it down on your empty star dock to refuel.' : ''} Light the engine to lift off again.`);
}
function toggleDock(b) {
  b.paused = !b.paused;
  tell(PID, b.paused ? 'Star dock paused: it takes no more goods or helium-3' : 'Star dock resumed');
}

// ---------- the warship's laser: the Shock Furrow ----------
// Its spot sweeps after where its pilot aims (a 'laser' command each time the aim moves), burning a trench as it goes.
// All of it is sim, through commands, so every screen burns the same tiles. The pilot's own aiming (laserMode,
// laserHeld, the pointer) stays on their screen.
let laserMode = false, laserHeld = false, laserAt = null, laserSent = null;
const LZ = () => CFG.warship.laser;
// why the laser can't fire at (x, y) now, or '' if it can
function laserBlock(f, x, y) {
  const L = LZ();
  if (f.over === FLY_MOON) return 'Over the Moon the laser is out of range: fly to Earth';
  if (!f.over && Math.hypot(f.x - DISK.cx, f.y - DISK.cy) - DISK.R > L.alt) return `Out of range: come down to low orbit (under ${L.alt} tiles above the rim)`;
  if (f.hot) return 'The laser is overheated: it fires again once it cools';
  if (f.fuel <= 0) return 'No helium-3 left to fire the laser';
  const tx = Math.floor(x), ty = Math.floor(y);
  if (!inb(tx, ty) || onMoon(idx(tx, ty)) || biome[idx(tx, ty)] >= WALL || Math.hypot(x - DISK.cx, y - DISK.cy) > DISK.R - 3) return 'Aim the laser at the world';
  return '';
}
function laserCmd(cmd) {
  const f = game.flights.find(q => q.n === cmd.id && q.ship && !q.done);
  if (!f || (f.player ?? 0) !== PID) return;
  if (!cmd.on) { if (f.las) f.las.on = false; return; }
  const x = +cmd.x, y = +cmd.y;
  if (!isFinite(x) || !isFinite(y)) return;
  const why = laserBlock(f, x, y);
  if (why) {
    if (f.las) f.las.on = false;
    if (game.time - (f.lasMsg ?? -9) > 3) { f.lasMsg = game.time; tell(PID, why); }
    return;
  }
  if (f.las && f.las.on) { f.las.tx = x; f.las.ty = y; return; }
  f.las = { on: true, x, y, tx: x, ty: y, lb: null, lt: -9 };     // a fresh beam starts right where it's aimed
}
function stepLasers(dt) {
  const L = LZ();
  for (const f of game.flights) {
    if (!f.ship || f.done) continue;
    const on = !!(f.las && f.las.on);
    if (on) {
      const why = laserBlock(f, f.las.tx, f.las.ty);
      if (why) { f.las.on = false; tell(f.player ?? 0, why); continue; }
      f.heat = Math.min(1, (f.heat || 0) + dt / L.heatUp);
      f.fuel = Math.max(0, f.fuel - L.fuel * dt);
      const B = f.las, dx = B.tx - B.x, dy = B.ty - B.y, d = Math.hypot(dx, dy), mv = L.sweep * dt;
      if (d <= mv) { B.x = B.tx; B.y = B.ty; } else { B.x += dx / d * mv; B.y += dy / d * mv; }
      if (!B.lb || Math.hypot(B.x - B.lb[0], B.y - B.lb[1]) >= L.step || game.time - B.lt >= L.every) {
        laserBurn(f, B.x, B.y); B.lb = [B.x, B.y]; B.lt = game.time;
      }
      if (f.heat >= 1) {
        f.hot = true; B.on = false;
        tell(f.player ?? 0, `Warship ${f.sn}'s laser overheated: it shuts off until it cools.`, { alert: true });
      }
    } else if (f.heat) {
      f.heat = Math.max(0, f.heat - dt / L.cool);
      if (f.hot && f.heat <= L.reset) { f.hot = false; tell(f.player ?? 0, `Warship ${f.sn}'s laser has cooled: ready to fire.`); }
    }
  }
  const Z = game.lz;
  if (Z && (game.time - Z.at >= L.flush || !game.flights.some(f => f.ship && f.las && f.las.on))) flushLaser();
}
// One blast of the furrow at (x, y): everything in it is gone, cities and their people too, and the land is burned,
// no one's, like a nuke's (it hits anyone: no war needed, truces don't stop it). The map's borders, networks and
// nations catch up a moment later, all at once (flushLaser), so a long sweep stays quick.
function laserBurn(f, x, y) {
  const L = LZ(), R = L.R, cx = Math.floor(x), cy = Math.floor(y), pid = f.player ?? 0;
  const Z = game.lz || (game.lz = { at: game.time, before: everyone(), tiles: [], spots: [], lost: 0, cities: 0, wrecked: 0, hit: new Set(), x, y, pid });
  Z.x = x; Z.y = y;
  (game.nuked || (game.nuked = [])).push([cx, cy, R]);
  Z.spots.push([cx, cy, R]);
  const reach = blastReach(R);
  let water = 0;
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
    if (!inBlast(cx, cy, R, dx, dy) || !inb(cx + dx, cy + dy)) continue;
    const i = idx(cx + dx, cy + dy);
    if (onMoon(i)) continue;
    if (building[i]) {
      const b = buildingAt(i);
      if (b.type === 'settlement') { hurtCity(b, b.pop || 0); Z.cities++; } else Z.wrecked++;
      removeBuilding(i);
    }
    const who = nationAt(i) || countryAt(i);
    if (who) Z.hit.add(who);
    if (biome[i] === OCEAN) water++;
  }
  for (const i of scarLand(cx, cy, R).tiles) {
    if (owner[i]) { owner[i] = 0; countryOf[i] = -1; game.ownedCount--; }
    if (aiOf[i]) aiOf[i] = 0;
    Z.tiles.push(i);
  }
  for (const e of game.expeditions) {              // anyone in its way
    if (e.done || !inBlast(cx, cy, R, Math.floor(e.x) - cx, Math.floor(e.y) - cy)) continue;
    e.done = true; Z.lost += Math.floor(e.n);
    if (game.driving === e) game.driving = null;
    tell(e.player ?? 0, 'Your expedition was burned up by a warship\'s laser.', { alert: true, at: [e.x, e.y] });
  }
  for (const w of [...game.raids, ...game.pushes]) {
    if (w.done || w.lx == null || !inBlast(cx, cy, R, Math.floor(w.lx) - cx, Math.floor(w.ly) - cy)) continue;
    Z.lost += Math.floor(w.budget || 0); w.budget = 0; w.done = true;
  }
  // drawing: the bulldozer of explosions rolling along the trench, and steam where it cuts through water
  const sd = (cx * 31 + cy * 17 + Math.floor(game.time * 10)) | 0;
  for (let j = 0; j < 3; j++) {
    const a = hash2(sd, j, 3) * 6.283, r = hash2(sd, j, 4) * R * 0.8;
    game.blasts.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, t: 0, R: 1.6 + hash2(sd, j, 5) * 2.2, life: 0.7 + hash2(sd, j, 6) * 0.5, big: j === 0, seed: sd + j, debris: j === 0 });
  }
  game.scorch.push({ x, y, R: R * 0.9, t: 0 });
  if (game.smoke.length < 700) for (let j = 0; j < (water ? 4 : 2); j++) {
    const a = hash2(sd, j, 7) * 6.283;
    addSmoke(x + Math.cos(a) * R * 0.6, y + Math.sin(a) * R * 0.4, 0, 0, true, { life: 2.4, size: water ? 2.2 : 1.6, rise: 8, dark: water ? 0 : 1, vx: Math.cos(a) * 0.3, vy: Math.sin(a) * 0.2 });
  }
}
function flushLaser() {
  const Z = game.lz;
  if (!Z) return;
  game.lz = null;
  recomputeBuildings();
  rebuildFrontiers();
  for (const i of Z.tiles) {
    const x = i % W, y = (i / W) | 0;
    paintTerr(i);
    for (const [dx, dy] of DIRS4) {
      if (!inb(x + dx, y + dy)) continue;
      const n = idx(x + dx, y + dy);
      if (owner[n] || aiOf[n]) paintTerr(n);
    }
  }
  scanNationTiles(); buildFronts(); recomputeNations();
  recomputeNetwork();
  game.landDirty = game.bldDirty = true;
  for (const [cx, cy, R] of Z.spots) paintCrater(cx, cy, R);
  for (const who of Z.hit) {
    if (who.col) provoke(who, Z.pid);              // a nation it burned turns on whoever fired
    else if (who.player != null && who.player !== Z.pid && game.time - (who.lasWarn ?? -99) > 15) {
      who.lasWarn = game.time;
      tell(who.player, `${who.short} is being burned by a warship's laser!`, { alert: true, at: [Z.x, Z.y] });
    }
  }
  const killed = Math.round(Z.before - everyone()) + Z.lost, parts = [];
  if (killed > 0) parts.push(`${fmtNum(killed)} killed`);
  if (Z.cities) parts.push(`${Z.cities} cit${Z.cities === 1 ? 'y' : 'ies'} wiped out`);
  if (Z.wrecked) parts.push(`${Z.wrecked} building${Z.wrecked === 1 ? '' : 's'} destroyed`);
  if (parts.length) floatText(Z.x, Z.y - 6, parts.join(' · '), '#ff8a7a');
}
// ---------- the warship hit, and destroyed ----------
function shipHit(f, w) {
  if (f.done) return;
  if (w === 'nuke') return later(() => shipDies(f, 'was hit by a nuclear bomb'));
  f.hp = Math.max(0, (f.hp ?? 1) - LZ().missileHp);
  floatSpace(f.x, f.y - 5, f.hp > 0 ? `HULL ${Math.round(f.hp * 100)}%` : 'HULL BREACHED', '#ff7a6b');
  if (f.hp <= 0) return later(() => shipDies(f, 'was shot down by missiles'));
  tell(f.player ?? 0, `Warship ${f.sn} was hit by a missile: hull at ${Math.round(f.hp * 100)}%. Change orbit to dodge the next one.`, { alert: true });
}
// Its reactor goes: over the world (landed or flying low) that's a fusion blast; out in space, or over the Moon, a flash.
function shipDies(f, why) {
  if (f.done) return;
  endFlight(f);
  const x = f.x, y = f.y;
  if (f.over === FLY_HOME) return fusionBlast(x, y, `Warship ${f.sn} ${why}: its reactor went up in a`);
  game.blasts.push({ x, y, t: 0, R: 16, life: 2.2, big: true, air: true, seed: (x * 31 + y * 17) | 0 });
  game.blasts.push({ x, y, t: 0, R: 7, life: 1.2, big: true, air: true, seed: (x * 13 + y * 7) | 0 });
  game.flash = Math.max(game.flash || 0, 0.55);
  floatSpace(x, y - 8, 'WARSHIP DESTROYED', '#ffd36b');
  asPlayer(SYS, () => toast(`Warship ${f.sn} ${why}: its reactor flashed out ${f.over === FLY_MOON ? 'over the Moon' : 'in space'}.`, { alert: true }));
}
// A fusion blast: a nuke's blast and crater but far bigger, and the sea in it boiled off down to scorched seabed.
function fusionBlast(x, y, lead) {
  const R = CFG.warship.blastR;
  CFG.weapons.fusion.radius = R;
  const k = DISK.R - 2, r = Math.hypot(x - DISK.cx, y - DISK.cy);   // (from just off the rim: on the rim)
  if (r > k) { x = DISK.cx + (x - DISK.cx) * k / r; y = DISK.cy + (y - DISK.cy) * k / r; }
  explode(x, y, { w: 'fusion', x0: x, y0: y, x1: x, y1: y, ai: -1, lead: lead || '' });
  const cx = Math.floor(x), cy = Math.floor(y);
  (game.boiled || (game.boiled = [])).push([cx, cy, R]);
  boilSea(cx, cy, R);
  game.flash = Math.max(game.flash || 0, 1);
}
const seabedCol = (x, y) => (hash2(x, y, SEED + 31) < 0.08 ? [196, 200, 188]       // salt
  : mix([92, 70, 52], [128, 104, 78], hash2(x, y, SEED + 32)));
function boilSea(cx, cy, R, quiet) {
  const reach = blastReach(R), x0 = Math.max(0, cx - reach), y0 = Math.max(0, cy - reach), x1 = Math.min(W - 1, cx + reach), y1 = Math.min(H - 1, cy + reach);
  let n = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = idx(x, y);
    if (biome[i] !== OCEAN || onMoon(i) || !inBlast(cx, cy, R, x - cx, y - cy)) continue;
    boiled[i] = 1; n++;
  }
  if (!n || !terrainCanvas.width || x1 < x0 || y1 < y0) return n;
  const g = terrainCanvas.getContext('2d'), w = x1 - x0 + 1, img = g.getImageData(x0, y0, w, y1 - y0 + 1), d = img.data;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!boiled[idx(x, y)]) continue;
    const c = seabedCol(x, y), j = (hash2(x, y, SEED + 33) - 0.5) * 12, o = ((y - y0) * w + (x - x0)) * 4;
    d[o] = c[0] + j; d[o + 1] = c[1] + j; d[o + 2] = c[2] + j; d[o + 3] = 255;
  }
  g.putImageData(img, x0, y0);
  if (!quiet) for (let j = 0; j < 30 && game.smoke.length < 800; j++) {     // a wall of steam over it
    const a = hash2(cx, cy, j) * 6.283, d2 = (0.3 + hash2(cy, cx, j) * 0.8) * R;
    addSmoke(cx + Math.cos(a) * d2, cy + Math.sin(a) * d2, 0, 0, true, { life: 6, size: 3.5, rise: 10, vx: Math.cos(a) * 0.6, vy: Math.sin(a) * 0.4 });
  }
  return n;
}
// ---------- missiles and nukes at a warship ----------
// Aimed by clicking (tapping) the ship while aiming a silo. The shot leads it: it flies to where the ship will be when
// it gets there if it keeps coasting as it is. Only a silo that reaches that spot can fire. Air defense can't touch it.
function shipAhead(f, dur) {
  if (f.landed) return { x: f.x, y: f.y };
  const s = { x: f.x, y: f.y, vx: f.vx, vy: f.vy, over: f.over || 0, h: f.h || 0, vh: f.vh || 0, gx: f.gx, gy: f.gy, gvx: f.gvx, gvy: f.gvy, landed: false, m: rocketMass(f), ship: true };
  let t = 0;
  while (t < dur) {
    const h = Math.min(0.1, dur - t);
    if (flyStep(s, h, game.time + t, 0, 0, 0) === 'touch') break;
    t += h;
    if (s.over === FLY_MOON) break;
  }
  return { x: s.x, y: s.y };
}
const AIMED_KIND = b => CFG.buildings[b.type].weapon;
function fireAtShip(n, kind) {
  const f = game.flights.find(q => q.n === n && q.ship && !q.done);
  if (!f) return toast('That warship is gone');
  if ((f.player ?? 0) === PID) return toast('That is your own warship');
  if (f.over === FLY_MOON) return toast('It is over the Moon: no silo of yours can reach it there');
  const silos = silosOf(kind);
  if (!silos.length) return toast(`Build a ${CFG.buildings[AIMED[kind]].name.toLowerCase()} first`);
  const Wp0 = CFG.weapons[kind];
  // Landed, it's an ordinary shot at a spot. Flying, the silo fires an interceptor if the ship is in its reach right now:
  // a fast one (`intercept`) at where the ship will be when it gets there, a few seconds on. Burn hard off that course and it misses.
  let best = null;
  const I = CFG.warship.intercept;
  for (const b of silos) {
    if ((b.ready || 0) > game.time) continue;
    const Wp = weaponOf(b), [sx, sy] = tileCenter(b.i), d0 = Math.hypot(f.x - sx, f.y - sy);
    let p = { x: f.x, y: f.y }, dur = 0;
    if (f.landed) {
      for (let k = 0; k < 3; k++) p = shipAhead(f, Math.max(Wp.minDur || 0.6, Math.hypot(p.x - sx, p.y - sy) / Wp.speed));
      if (Math.hypot(p.x - sx, p.y - sy) > Wp.range) continue;
    } else {
      if (d0 > (I.reach[AIMED_KIND(b)] || Wp.range)) continue;
      for (let k = 0; k < 3; k++) { dur = clamp(Math.hypot(p.x - sx, p.y - sy) / I.speed, I.min[AIMED_KIND(b)] || 2.5, I.max); p = shipAhead(f, dur); }
    }
    if (!best || d0 < best.d) best = { b, Wp, p, d: d0, dur };
  }
  if (!best) {
    const wait = silos.filter(b => (b.ready || 0) > game.time);
    if (wait.length === silos.length) return toast(`Reloading: ${Math.ceil(Math.min(...wait.map(b => b.ready)) - game.time)}s`);
    const near = Math.min(...silos.map(b => Math.hypot(f.x - tileCenter(b.i)[0], f.y - tileCenter(b.i)[1])));
    return toast(`Out of range: Warship ${f.sn} is ${Math.round(near)} tiles from your nearest ${CFG.buildings[AIMED[kind]].name.toLowerCase()}, which reaches ${f.landed ? Wp0.range : I.reach[kind] || Wp0.range} at a warship. Fire when it passes closer`);
  }
  const s = best.b, C = countryAt(s.i), price = shotCost(best.Wp, s.i), miss = missingFor(price, C);
  if (miss) return askFor(C, price, best.Wp.name.toLowerCase(), tileCenter(s.i));
  for (const [r, k] of Object.entries(price)) C.res[r] -= k;
  s.rd = best.Wp.reload / (CFG.buildings[s.type].use ? Math.max(0.25, C.sat) : 1);
  s.ready = game.time + s.rd; s.shots = (s.shots || 0) + 1;
  launchShot(s, best.p.x, best.p.y, CFG.buildings[s.type].weapon);
  const m = game.missiles[game.missiles.length - 1];
  m.ship = f.n;
  if (best.dur) m.dur = best.dur;                  // (an interceptor: there in a few seconds)
  toast(`${best.Wp.name} fired at Warship ${f.sn}: it hits${best.dur ? ` in ${best.dur.toFixed(1)}s` : ''} if the ship keeps its course`, { at: [best.p.x, best.p.y] });
  tell(f.player ?? 0, `A ${best.Wp.name.toLowerCase()} is flying at Warship ${f.sn}${best.dur ? `, there in ${best.dur.toFixed(1)}s` : ''}! Burn the engine or turn to dodge it.`, { alert: true });
}
// A shot at a warship reaching its spot. Over the world, it's an ordinary blast there (and catches the ship if it's
// still there: see explode). Out in space: a hit if the ship is within reach of the burst, else a miss in empty sky.
function shotInSpace(m) {
  if (Math.hypot(m.x1 - DISK.cx, m.y1 - DISK.cy) < DISK.R - 1) return false;
  const f = game.flights.find(q => q.n === m.ship && !q.done), reach = LZ().hitR[m.w] || 4;
  const hit = f && f.over !== FLY_MOON && Math.hypot(f.x - m.x1, f.y - m.y1) <= reach;
  game.blasts.push({ x: m.x1, y: m.y1, t: 0, R: m.w === 'nuke' ? 9 : 3, life: m.w === 'nuke' ? 2 : 1.1, big: true, air: true, seed: (m.x1 * 31 + m.y1 * 17) | 0 });
  const shooter = owner[idx(Math.floor(m.x0), Math.floor(m.y0))] - 1;
  if (hit) {
    const was = boomQ; boomQ = [];
    try { shipHit(f, m.w); } finally { const q = boomQ; boomQ = was; for (const fn of q) fn(); }
  } else {
    floatSpace(m.x1, m.y1 - 4, 'MISSED', '#97a3b6');
    const wn = CFG.weapons[m.w].name.toLowerCase(), sn = f ? `Warship ${f.sn}` : 'The warship';
    if (shooter >= 0) tell(shooter, `Missed! ${sn} dodged your ${wn}.`);
    if (f && (f.player ?? 0) !== shooter) tell(f.player ?? 0, `Missed! ${sn} dodged the ${wn}.`, { alert: true });
  }
  return true;
}
// ---------- the pilot's side: aiming and holding the laser ----------
function toggleLaser() {
  const f = game.flying;
  if (!f || !f.ship) return;
  laserMode = !laserMode;
  if (!laserMode) { laserHeld = false; return; }
  if (f.over !== FLY_HOME) {                       // the ground under it on screen too: back out till the rim below it shows
    const r = Math.hypot(f.x - DISK.cx, f.y - DISK.cy), gap = Math.max(0, r - DISK.R) + 40;
    const half = Math.min(innerWidth, innerHeight) * (TOUCH || innerWidth < 700 ? 0.22 : 0.4);   // (a phone: its buttons cover the bottom)
    if (gap * cam.zoom > half) cam.zoom = clamp(half / gap, CFG.zoomMin, cam.zoom);
  }
  toast(say('Laser: point at the ground and hold the left mouse button to fire · sweep to cut a trench · L to stop',
    'Laser: touch and hold the ground to fire, drag to sweep it · two fingers zoom · Laser again to stop'));
}
// where the pilot is pointing, in world tiles (the mouse, or the finger holding the laser)
function laserAim() {
  const p = TOUCH && laserAt ? laserAt : [mouse.x, mouse.y];
  const [x, y] = toWorld(p[0], p[1]);
  return [x, y];
}
// before each sim step: send the laser's aim while it's held (each time it moves), and let go when it isn't
function feedLaser() {
  const f = game.flying;
  if (!f || !f.ship) { laserMode = false; laserHeld = false; }
  const want = !!(laserMode && laserHeld && f && f.ship);
  if (!want) {
    if (laserSent) { const g = game.flights.find(q => q.n === laserSent.id && !q.done); if (g) act({ t: 'laser', id: laserSent.id, on: false }); laserSent = null; }
    return;
  }
  const [x, y] = laserAim(), now = performance.now();
  if (laserSent && laserSent.id === f.n && Math.hypot(x - laserSent.x, y - laserSent.y) < 0.6) return;
  if (laserSent && laserSent.id === f.n && now - laserSent.at < 90) return;
  laserSent = { id: f.n, x, y, at: now };
  act({ t: 'laser', id: f.n, on: true, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
}
// the laser head's swivel: toward its beam (or, for your own ship with the laser ready, toward your aim)
function shipAim(f, sx, sy) {
  let p = f.las && f.las.on ? [f.las.x, f.las.y] : f === game.flying && laserMode ? laserAim() : null;
  if (!p) return 0;
  const [tx, ty] = toScreen(p[0], p[1]);
  let a = Math.atan2(ty - sy, tx - sx) - (f.a + (cam.rot || 0));
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return clamp(a, -1.4, 1.4);
}
// an enemy warship under a screen point (to shoot at while aiming a silo)
function shipAt(x, y, grow = 1) {
  const z = cam.zoom;
  for (const f of game.flights) {
    if (!f.ship || f.done || (f.player ?? 0) === ME || f.over === FLY_MOON) continue;
    const [sx, sy] = toScreen(...shownFlight(f));
    if (Math.hypot(sx - x, sy - y) < Math.max(shipUnit(z) * 50, 26) * grow) return f;
  }
  return null;
}
// the beams (everyone's), your laser's aim, and a lock ring on a warship you're pointing a silo at
function drawLasers(z) {
  const t = game.time;
  for (const f of game.flights) {
    if (!f.ship || f.done) continue;
    const [sx, sy] = toScreen(...shownFlight(f)), hgt = f.over ? clamp(f.h || 0, 0, 90) : 0;
    const u = shipUnit(z) * (1 + hgt / 90), ang = f.a + (cam.rot || 0), aim = shipAim(f, sx, sy);
    // the emitter: on the head, 35 units out front, swung by its aim
    const hx = sx + Math.cos(ang) * 35 * u + Math.cos(ang + aim) * 9 * u, hy = sy + Math.sin(ang) * 35 * u + Math.sin(ang + aim) * 9 * u;
    if (f.las && f.las.on) {
      const [ex, ey] = toScreen(f.las.x, f.las.y), fl = 0.85 + 0.15 * Math.sin(t * 47) * Math.sin(t * 31);
      const w = Math.max(9, z * 3.2) * fl;
      ctx.save(); ctx.lineCap = 'round'; ctx.globalCompositeOperation = 'lighter';
      for (const [lw, col] of [[w * 2.6, 'rgba(255,30,20,0.16)'], [w * 1.5, 'rgba(255,40,25,0.35)'], [w, 'rgba(255,50,30,0.85)'], [w * 0.42, 'rgba(255,210,200,0.95)']]) {
        ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(ex, ey); ctx.stroke();
      }
      const gr = Math.max(26, z * LZ().R * 2.2) * fl, gl = ctx.createRadialGradient(ex, ey, 0, ex, ey, gr);
      gl.addColorStop(0, 'rgba(255,255,240,0.95)'); gl.addColorStop(0.25, 'rgba(255,150,80,0.8)'); gl.addColorStop(0.6, 'rgba(255,50,20,0.35)'); gl.addColorStop(1, 'rgba(255,0,0,0)');
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(ex, ey, gr, 0, Math.PI * 2); ctx.fill();
      const hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, w * 2);
      hg.addColorStop(0, 'rgba(255,240,230,0.95)'); hg.addColorStop(1, 'rgba(255,40,20,0)');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(hx, hy, w * 2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else if (f === game.flying && laserMode && (!TOUCH || laserAt)) {   // aiming: a thin line and a target, red if it can fire there
      const [ax, ay] = laserAim(), why = laserBlock(f, ax, ay), [ex, ey] = toScreen(ax, ay), col = why ? 'rgba(170,180,195,0.8)' : 'rgba(255,70,50,0.9)';
      ctx.save(); ctx.setLineDash([6, 6]); ctx.lineWidth = 1.5; ctx.strokeStyle = col;
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]);
      const r = Math.max(12, z * LZ().R);
      ctx.beginPath(); ctx.arc(ex, ey, r, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ex - r - 6, ey); ctx.lineTo(ex - r * 0.4, ey); ctx.moveTo(ex + r * 0.4, ey); ctx.lineTo(ex + r + 6, ey);
      ctx.moveTo(ex, ey - r - 6); ctx.lineTo(ex, ey - r * 0.4); ctx.moveTo(ex, ey + r * 0.4); ctx.lineTo(ex, ey + r + 6); ctx.stroke();
      if (why) { ctx.font = '600 12px system-ui, sans-serif'; ctx.fillStyle = 'rgba(230,235,245,0.95)'; ctx.textAlign = 'center'; ctx.fillText(why, ex, ey + r + 20); }
      ctx.restore();
    }
  }
  if (game.aiming) {                               // a silo aimed at a warship: lock on to it
    const p = centreAim() ? aimScreen() : [mouse.x, mouse.y], f = shipAt(p[0], p[1], centreAim() ? 1.6 : 1);
    if (f) {
      const [sx, sy] = toScreen(...shownFlight(f)), r = Math.max(shipUnit(z) * 60, 30), a = t * 2;
      ctx.save(); ctx.strokeStyle = 'rgba(255,80,60,0.95)'; ctx.lineWidth = 2;
      for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(sx, sy, r, a + k * Math.PI / 2, a + k * Math.PI / 2 + 0.9); ctx.stroke(); }
      ctx.font = '700 12px system-ui, sans-serif'; ctx.fillStyle = '#ff8a7a'; ctx.textAlign = 'center';
      const hud = document.getElementById('flight-hud'), hr = hud && hud.style.display !== 'none' ? hud.getBoundingClientRect() : null;
      const under = hr && sx + 90 > hr.left && sy - r - 22 < hr.bottom && sy - r > hr.top - 20;
      ctx.textBaseline = under ? 'top' : 'alphabetic';
      ctx.fillText(`WARSHIP ${f.sn} · ${say('click', 'tap')} to fire`, sx, under ? sy + r + 8 : sy - r - 8);
      ctx.restore();
    }
  }
}
// the warship's part of the flight panel: the laser, its heat and the hull, and the Laser button
function laserHud(f, bar, btn) {
  const L = LZ(), why = laserBlock(f, DISK.cx, DISK.cy).replace(/^Aim the laser.*/, '');
  const st = f.las && f.las.on ? ['FIRING', '#ff5a4a'] : f.hot ? ['OVERHEATED', '#ff9a3c'] : why ? ['OUT OF RANGE', '#97a3b6'] : ['READY', '#7be08a'];
  const hp = f.hp ?? 1;
  return `<div style="margin-top:4px;display:flex;justify-content:space-between"><span>LASER <b style="color:${st[1]}">${st[0]}</b></span><span style="opacity:0.75">heat ${Math.round((f.heat || 0) * 100)}%</span></div>${bar(f.heat || 0, f.hot ? '#ff9a3c' : '#ff5a4a')}
    <div style="display:flex;justify-content:space-between;opacity:0.75"><span>HULL</span><span>${Math.round(hp * 100)}%</span></div>${bar(hp, hp > 0.5 ? '#7be08a' : '#ff7a6b')}
    ${why && !f.hot ? `<div style="opacity:0.6;font-size:11px">${f.over === FLY_MOON ? 'Fly to Earth to use the laser' : `Laser reaches the ground from under ${L.alt} tiles up`}</div>` : ''}
    <div style="display:flex;gap:6px;margin-top:4px">${btn('laser', laserMode ? say('Laser on (L)', 'Laser on') : say('Laser (L)', 'Laser'), laserMode)}</div>`;
}
