'use strict';
/*
 * The fusion warship: star docks, how it looks, its laser, being hit and destroyed, and flying it in a fight.
 * How it flies is the rockets' own code, in flight.js.
 */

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
// screen pixels per warship unit at zoom z (the ship is CFG.warship.size tiles long). Zoomed out it never drops under
// 60px, so it stays easy to find over the whole Earth; but further out still, a warship you aren't focused on (flying
// it, or the camera riding it) stops at about the world's own size on screen and then shrinks with the world.
const shipFocused = f => !!f && (f === game.flying || (typeof camRide !== 'undefined' && camRide?.o === f));
const shipUnit = (z, f) => Math.max(z * CFG.warship.size, f && !shipFocused(f) && !(f.trip && (f.player ?? 0) === ME) ? Math.min(60, DISK.R * 2 * z * 0.8) : 60) / WARSHIP.LEN;

// A star dock (detail view): a long gunmetal deck with chasing orange lights down both edges, cradle clamps holding
// the warship, and a control tower; the warship lies on it, going up from its engines forward while it's built.
// Under the deck, a bar: the build, then the helium-3 going into its tank.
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
      // it builds as fast as power allows, slowed to what it can pay for: short of iron, it uses the iron as it comes in
      // and goes on more slowly. It only counts as waiting (b.stall) once nothing at all has gone up for a few seconds,
      // so the label doesn't flicker as each little load arrives. b.bRate: how fast it's going, smoothed over ~3 s.
      const full = Math.min(1 - k.built, dt / S.build * (c.sat ?? 1));
      let f = full > 0 ? full : 0, short = full > 0 ? null : 'power';
      for (const r in S.cost) { const can = Math.max(0, c.res[r] || 0) / S.cost[r]; if (f > 0 && can < f) { f = can; short = r; } }
      if (f > 1e-12) {
        const slice = {};
        for (const r in S.cost) { slice[r] = S.cost[r] * f; c.res[r] = Math.max(0, c.res[r] - slice[r]); }
        noteSpend(c, slice);
        k.built += f; b.lastGo = game.time;
      } else f = 0;
      if (short) b.short = short;
      if (dt > 0) b.bRate = (b.bRate ?? f / dt) + (f / dt - (b.bRate ?? f / dt)) * Math.min(1, dt / 3);
      b.slow = (c.sat ?? 1) > 0 && b.bRate < (c.sat ?? 1) / S.build * 0.9;   // going slower than its power allows (smoothed, so no flicker)
      if (!(game.time - (b.lastGo ?? -1e9) < 3)) b.stall = short || b.short || 'power';
      if (k.built >= 1 - 1e-9) {
        k.built = 1; b.bRate = 0; b.slow = false; b.short = null;
        floatText(b.i % W + 0.5, ((b.i / W) | 0) - 3, `Warship ${k.n} built`, '#ff8a2a', false, c.player);
        tell(c.player, `Warship ${k.n} is built at ${c.short}'s star dock. It is filling its tank with helium-3.`, { list: true });
      }
      continue;
    }
    if (k.inf) k.fuel = S.tank;                    // (a test flight's: never short)
    if (k.fuel < S.tank) {                         // on its dock: the tank fills from the country's helium-3
      const keep = heKeep(c), take = Math.min(S.refuel * dt, S.tank - k.fuel, Math.max(0, (c.res.helium || 0) - keep));
      if (take > 0) { k.fuel += take; c.res.helium -= take; b.useHe = dt > 0 ? take / dt : 0; }
      else b.stall = keep > 0 && (c.res.helium || 0) > 0.5 ? 'reserve' : 'helium';
      if (k.fuel >= S.tank - 1e-6) { k.fuel = S.tank; floatText(b.i % W + 0.5, ((b.i / W) | 0) - 3, `Warship ${k.n} fuelled`, '#ff8a2a', false, c.player); }
    }
  }
}
// a dock building a warship: about how long it has left, at the pace it's really going (slower when short of goods),
// and that pace as a share of full speed. Display only.
function dockLeft(b, c) {
  const full = 1 / CFG.warship.build * Math.max(0.05, c.sat ?? 1), r = b.slow && b.bRate > 0 ? Math.min(full, b.bRate) : full;
  return (1 - b.ship.built) / r;
}
const dockSpeed = (b, c) => `${Math.max(1, Math.round(Math.min(1, (b.bRate || 0) * CFG.warship.build / Math.max(0.05, c.sat ?? 1)) * 100))}% speed`;
// the helium-3 a dock must leave for the country's fusion plants
const heKeep = c => CFG.warship.heReserve * ((c.pw && c.pw.fusions) || 0) * CFG.power.fusionHelium;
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
  tell(PID, `Warship ${b.ship.n} is going up at the star dock: about ${secs(CFG.warship.build)} on full power, paid as it's built`, { list: true });
}
// The warship leaves its dock with what's in its tank (on another world's ground, so it starts in that world's frame):
// to be flown by hand (launchShip), or on autopilot (sendShip, travel.js)
function shipOut(b) {
  const k = b.ship;
  const gx = b.i % W + 0.5, gy = ((b.i / W) | 0) + 0.5, w = worldOf(b.i), M = placeAt(w, game.time), [x, y] = gridToWorldAt(w, gx, gy, M), C = countryAt(b.i);
  const f = { x, y, vx: M.vx, vy: M.vy, a: M.a, fuel: k.fuel, throttle: 1, engine: false, landed: true, left: false, orbit: false, t: 0, trail: [[x, y]],
    n: ++rocketCount, over: w.num, h: 0, vh: 0, gx, gy, gvx: 0, gvy: 0, pad: null, home: C ? C.id : null, player: PID,
    crew: 0, kit: { wood: 0, stone: 0, iron: 0 }, ship: true, sn: k.n, hp: k.hp ?? 1, dock: b.i, ...(k.inf ? { inf: true } : {}) };
  b.ship = null;
  game.flights.push(f);
  if (PID === ME && watched === 'next') watched = f.n;   // (this screen watches it go)
  return f;
}
// Launch: out of its dock, to fly by hand
function launchShip(b) {
  if (!b.ship || b.ship.built < 1 || b.ship.fuel < 1) return;
  const w = worldOf(b.i), f = shipOut(b);
  if (PID !== ME) return;
  takeRocket(f);
  const go = w === HOME ? 'ly past the edge of the world and park in low orbit' : 'ly to Earth and park in low orbit';
  toast(`Warship ${f.sn} launched. ${say(`Space: engine · E / Q: throttle · A / D: turn · f${go} · land back on your star dock to refuel`,
    `Tap the round Engine button, slide the throttle lever, ◀ ▶ turn. F${go}; land back on your star dock to refuel.`)}`);
}
// Test flight (the world setting `mode`, world-settings.js): a new world starts with a warship of the first player's in low
// orbit over their land, going round the way the world turns, engine off, its helium-3 never running out (`inf`: it stays
// with the ship, in its dock too). Made once as the world is made, so it is part of the world: saved, and sent to whoever joins.
function startTestShip() {
  const F = CFG.rocket.flight, r = DISK.R + F.atm + CFG.rocket.cruise.above, C = game.countries.find(c => c.alive && c.player === 0);
  const ang = Math.atan2(spawn.y + 0.5 - DISK.cy, spawn.x + 0.5 - DISK.cx), v = Math.sqrt(F.mu / r);
  const x = DISK.cx + Math.cos(ang) * r, y = DISK.cy + Math.sin(ang) * r, vx = -Math.sin(ang) * v, vy = Math.cos(ang) * v;
  game.shipN = (game.shipN || 0) + 1;
  const f = { x, y, vx, vy, a: Math.atan2(vy, vx), fuel: CFG.warship.tank, throttle: 1, engine: false, landed: false, left: true, orbit: true, everOrbit: true,
    t: 0, trail: [[x, y]], n: ++rocketCount, over: 0, h: 0, vh: 0, pad: null, home: C ? C.id : null, player: 0,
    crew: 0, kit: { wood: 0, stone: 0, iron: 0 }, ship: true, sn: game.shipN, hp: 1, dock: null, inf: true };
  game.flights.push(f);
  return f;
}
// A warship touching down: on your own empty star dock, it docks (and refuels there); anywhere else, on land or water,
// it just sits down, ready to lift off again. It is never wrecked by landing.
// (w: the world it's on, if that isn't yours)
function shipTouch(f, w) {
  f.landed = true; f.h = 0; f.vh = 0; f.orbit = false;
  if (w) { f.gvx = f.gvy = 0; } else { f.vx = f.vy = 0; }
  f.trail = [[f.x, f.y]];
  const k = shipDockAt(f);                         // on an empty star dock of its player's: in it goes
  if (k && k.d <= CFG.warship.dockR) {
    k.b.ship = { n: f.sn, built: 1, fuel: f.fuel, hp: f.hp ?? 1, ...(f.inf ? { inf: true } : {}) };
    floatSpace(f.x, f.y - 6, 'DOCKED', '#ffb347');
    tell(f.player ?? 0, `Warship ${f.sn} is back in its star dock: it refuels there with helium-3.`, { list: true });
    return endFlight(f);
  }
  floatSpace(f.x, f.y - 6, w ? `ON ${w.the.toUpperCase()}` : 'LANDED', '#ffb347');
  tell(f.player ?? 0, `Warship ${f.sn} has landed${w ? ` on ${w.the}` : ''}. Set it down on your empty star dock to refuel. Light the engine to lift off again.`, { list: true });
}
function toggleDock(b) {
  b.paused = !b.paused;
}

// ---------- the warship's laser: the Shock Furrow ----------
// Its spot sweeps after where its pilot aims (a 'laser' command each time the aim moves), burning a trench as it goes.
// All of it is sim, through commands, so every screen burns the same tiles. The pilot's own aiming (laserMode,
// laserHeld, the pointer) stays on their screen.
let laserMode = false, laserHeld = false, laserAt = null, laserSent = null;
// With the laser on, the view holds still on the world the ship is closest to (laserView 'ground', laserWorld) so the ground
// stays put under the beam, instead of riding with the ship ('ship'). Only this screen's camera: nothing in the sim.
let laserView = 'ground', laserWorld = HOME;
const groundView = () => !!(laserMode && laserView === 'ground' && game.flying && game.flying.ship);
// the body whose ground is nearest to warship f: the one it's over, or your world, another world or a gas giant
function closestBody(f) {
  if (f.over) return WORLD_N[f.over];
  let best = HOME, bd = Infinity;
  for (const b of [HOME, ...AWAY, ...Object.values(GIANT)]) {
    const P = groundOf(b), d = Math.hypot(f.x - P.x, f.y - P.y) - P.r;
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}
const groundOf = b => b === HOME ? { x: DISK.cx, y: DISK.cy, r: DISK.R } : { ...bodyAt(b, game.time), r: b.r };   // where it is now, and how big
// the point on that body straight under the ship, a little in from its edge (over its map: the ship's own spot)
function groundUnderShip(f, b) {
  const [sx, sy] = shownFlight(f), P = groundOf(b), r = Math.hypot(sx - P.x, sy - P.y) || 1;
  const k = f.over ? 1 : (P.r - Math.min(30, P.r * 0.25)) / r;
  return [P.x + (sx - P.x) * k, P.y + (sy - P.y) * k];
}
const LZ = () => CFG.warship.laser;
// the beam d tiles from the ship: its radius in tiles, and its strength (1 at the focus); see CFG.warship.laser.beam
function beamR(d) { const B = LZ().beam, s = B.spread * (d - B.focus); return Math.sqrt(B.R * B.R + s * s); }
function beamI(d) { const r = LZ().beam.R / beamR(d); return r * r; }
const beamBurns = d => beamI(d) >= LZ().beam.min;   // strong enough there to burn the ground
const flyH = f => f.over === FLY_HOME ? Math.max(0, f.h || 0) : 0;
// how far the beam goes from warship f to ground (x, y) of your world, or to warship g (sim positions: the same everywhere)
const beamDist = (f, x, y) => Math.hypot(x - f.x, y - f.y, flyH(f));
const beamToShip = (f, g) => Math.hypot(g.x - f.x, g.y - f.y, flyH(f) - flyH(g));
// why the laser can't fire now, or '' if it can (it aims anywhere)
const lasKeep = f => tankOf(f) * LZ().reserve;    // helium-3 the laser leaves in the tank, for the flight home
const LAS_RESERVE = 'Fuel reserve: return to dock';
const lasReserveMsg = f => `Warship ${f.sn}: helium-3 down to ${Math.round(LZ().reserve * 100)}%. The laser is off: the rest is kept to fly back to the dock.`;
// the reserve is reached: said once (again only after a refuel above it)
function lasReserveTell(f) { if (!f.lasRes) { f.lasRes = true; tell(f.player ?? 0, lasReserveMsg(f), { list: true }); } }
function laserBlock(f) {
  if (f.trip) return 'The laser is off while the warship is on autopilot';
  if (f.hot) return 'The laser is overheated: it fires again once it cools';
  if (f.fuel <= lasKeep(f)) return LAS_RESERVE;
  return '';
}
// what an aim point is: another world's key ('moon') for a tile of its (m: x, y in the grid), 'e' ground of your world, 's' space
const onEarthDisk = (x, y) => Math.hypot(x - DISK.cx, y - DISK.cy) <= DISK.R - 1 && inb(Math.floor(x), Math.floor(y)) && biome[idx(Math.floor(x), Math.floor(y))] < WALL;
const lasFrame = (x, y, m) => m ? worldXY(x, y).key : onEarthDisk(x, y) ? 'e' : 's';
// Where warship f's beam, aimed at (x, y) (a tile of another world if m), ends: the first craft in its way that isn't yours or a
// truce partner's; else the ground it's aimed at (hit from above); else the first world it
// runs into; else nothing, `max` tiles out. { kind: 'craft' | 'earth' | another world's key | 'body' | 'space', x, y (where,
// in space), gx, gy (the tile, for ground), d (how far the beam went), g / name }. Sim: the same on every screen.
const lasGround = kind => kind === 'earth' || kind in WORLD;   // it ends on ground, which it can burn
function laserTrace(f, x, y, m) {
  const B = LZ().beam, sx = f.x, sy = f.y;
  const on = m ? worldXY(x, y) : null;             // the world it's aimed down at, if that isn't yours
  let px = x, py = y, ground = on ? on.key : onEarthDisk(x, y) ? 'earth' : null;
  if (on) [px, py] = worldToSpace(on, x, y);
  const dist = Math.hypot(px - sx, py - sy) || 1e-6, dx = (px - sx) / dist, dy = (py - sy) / dist, len = ground ? dist : B.max;
  let best = null;
  const near = (cx, cy, r, hit) => { const u = segEnter(sx, sy, dx, dy, len, cx, cy, r); if (u != null && (!best || u < best.u)) best = { u, ...hit }; };
  const a = f.player ?? 0, spare = q => q === a || inTruce('p' + a, 'p' + q);
  for (const g of game.flights) if (g !== f && !g.done && !g.landed && !spare(g.player ?? 0)) near(g.x, g.y, g.ship ? 4 : 2, { kind: 'craft', g });
  // the worlds in the way (not the one it's aimed down at, nor the one it's flying over)
  if (ground !== 'earth' && f.over !== FLY_HOME) near(DISK.cx, DISK.cy, DISK.R - 1, { kind: 'earth' });
  for (const w of AWAY) if (w !== on && f.over !== w.num) { const M = frameOf(w); near(M.x, M.y, w.r - 1, { kind: w.key }); }
  for (const b of Object.values(BODY)) { const [bx, by] = genericPos(b); near(bx, by, b.r, { kind: 'body', name: b.name }); }
  { const [ux, uy] = sunPos(); near(ux, uy, SUN.r, { kind: 'body', name: 'the Sun' }); }
  if (best) {
    const T = { ...best, x: sx + dx * best.u, y: sy + dy * best.u, d: best.u };
    if (T.kind === 'earth') {                      // ran into your world: it burns a little inside the edge
      const k = (DISK.R - 6) / (Math.hypot(T.x - DISK.cx, T.y - DISK.cy) || 1);   // (past the rim's wall)
      T.gx = DISK.cx + (T.x - DISK.cx) * k; T.gy = DISK.cy + (T.y - DISK.cy) * k;
      if (!onEarthDisk(T.gx, T.gy)) T.kind = 'body', T.name = 'your world';
    } else if (WORLD[T.kind]) {
      const w = WORLD[T.kind], M = frameOf(w), k = Math.max(0, w.r - 3) / (Math.hypot(T.x - M.x, T.y - M.y) || 1);
      [T.gx, T.gy] = spaceToWorld(w, M.x + (T.x - M.x) * k, M.y + (T.y - M.y) * k);
      if (awayAt(T.gx, T.gy) !== w) T.kind = 'body', T.name = w.the;
    }
    return T;
  }
  if (ground) {
    const h = f.over === (on || HOME).num ? Math.max(0, f.h || 0) : 0;
    return { kind: ground, x: px, y: py, gx: x, gy: y, d: Math.hypot(dist, h) };
  }
  return { kind: 'space', x: sx + dx * len, y: sy + dy * len, d: len };
}
const lasCraftName = g => g.ship ? `${playerName(g.player ?? 0)}'s Warship ${g.sn}` : `${playerName(g.player ?? 0)}'s ${vName(g).toLowerCase()}`;
// why warship f's laser can't fire on warship g now, or '' if it can
function shipLaserBlock(f, g) {
  if (!g || g.done || !g.ship || (g.hp ?? 1) <= 0) return 'That warship is gone';
  const a = f.player ?? 0, b = g.player ?? 0;
  if (a === b) return 'That warship is yours';
  if (f.trip) return laserBlock(f);
  if (inTruce('p' + a, 'p' + b)) return `A truce with ${playerName(b)}: their warships are off limits`;
  if (f.hot) return 'The laser is overheated: it fires again once it cools';
  if (f.fuel <= lasKeep(f)) return LAS_RESERVE;
  return '';
}
const shipByN = n => game.flights.find(q => q.n === n && q.ship && !q.done);
function laserCmd(cmd) {
  const f = game.flights.find(q => q.n === cmd.id && q.ship && !q.done);
  if (!f || (f.player ?? 0) !== PID) return;
  if (!cmd.on) { if (f.las) f.las.on = false; return; }
  if (cmd.ship != null) {                          // locked on to another warship: the beam follows it
    const g = shipByN(+cmd.ship), why = shipLaserBlock(f, g);
    if (why) {
      if (f.las) f.las.on = false;
      if (why === LAS_RESERVE) lasReserveTell(f);
      else if (game.time - (f.lasMsg ?? -9) > 3) { f.lasMsg = game.time; tell(PID, why); }
      return;
    }
    if (f.las && f.las.on && f.las.ship === g.n) return;
    f.las = { on: true, x: g.x, y: g.y, tx: g.x, ty: g.y, lb: null, lt: -9, ship: g.n };
    return;
  }
  const x = +cmd.x, y = +cmd.y, m = cmd.m ? 1 : 0;
  if (!isFinite(x) || !isFinite(y) || (m && !awayAt(x, y))) return;
  const why = laserBlock(f);
  if (why) {
    if (f.las) f.las.on = false;
    if (why === LAS_RESERVE) lasReserveTell(f);
    else if (game.time - (f.lasMsg ?? -9) > 3) { f.lasMsg = game.time; tell(PID, why); }
    return;
  }
  const B = f.las;
  if (B && B.on && B.ship == null) {
    B.tx = x; B.ty = y;
    // the spot sweeps across the ground it's on; anything else (into space, onto the other world) it swings to at once
    const fr = lasFrame(x, y, m);
    if (fr === 's' || fr !== lasFrame(B.x, B.y, B.m)) { B.x = x; B.y = y; B.m = m; B.lb = null; }
    return;
  }
  f.las = { on: true, x, y, tx: x, ty: y, m, lb: null, lt: -9, ship: null };     // a fresh beam starts right where it's aimed
}
function stepLasers(dt) {
  const L = LZ();
  let dead = null;                                 // warships shot down this step: they go after the loop
  for (const f of game.flights) {
    if (!f.ship || f.done) continue;
    if (f.lasRes && f.fuel > lasKeep(f)) f.lasRes = false;
    const on = !!(f.las && f.las.on);
    if (on && f.las.ship != null) {               // on another warship: its hull burns down
      const g = shipByN(f.las.ship), why = shipLaserBlock(f, g);
      if (why) { f.las.on = false; if (why === LAS_RESERVE) lasReserveTell(f); else if (g && !g.done && (g.hp ?? 1) > 0) tell(f.player ?? 0, why); continue; }
      f.heat = Math.min(1, (f.heat || 0) + dt / L.heatUp);
      f.fuel = Math.max(Math.min(f.fuel, lasKeep(f)), f.fuel - L.fuel * dt);   // (never below the reserve)
      f.las.x = f.las.tx = g.x; f.las.y = f.las.ty = g.y;
      if (laserHurt(f, g, beamToShip(f, g), dt, fn => (dead || (dead = [])).push(fn))) {
        f.las.on = false;
      } else if (f.heat >= 1) {
        f.hot = true; f.las.on = false;
        tell(f.player ?? 0, `Warship ${f.sn}'s laser overheated: it shuts off until it cools.`, { list: true });
      }
      continue;
    }
    if (on) {
      const why = laserBlock(f);
      if (why) { f.las.on = false; if (why === LAS_RESERVE) lasReserveTell(f); else tell(f.player ?? 0, why); continue; }
      f.heat = Math.min(1, (f.heat || 0) + dt / L.heatUp);
      f.fuel = Math.max(Math.min(f.fuel, lasKeep(f)), f.fuel - L.fuel * dt);   // (never below the reserve)
      const B = f.las, px = B.x, py = B.y, sw = Math.hypot(B.tx - px, B.ty - py);
      B.x = B.tx; B.y = B.ty;                      // the spot is right where you aim, however fast you swing it
      if (sw >= L.step && B.lb) {                  // a swing across the ground: burn the tiles it swept on the way
        const n = Math.min(L.sweepBurns, Math.ceil(sw / L.step));
        for (let k = 1; k < n; k++) {
          const P = laserTrace(f, px + (B.x - px) * k / n, py + (B.y - py) * k / n, B.m);
          if (!lasGround(P.kind)) continue;
          const Ik = beamI(P.d);
          if (Ik >= L.beam.min) laserBurn(f, P.gx, P.gy, Math.round(beamR(P.d) * 10) / 10, Ik >= L.beam.strong ? Infinity : L.beam.ground * Ik * L.step / L.sweep, Ik);
          B.lb = [P.gx, P.gy];
        }
      }
      const T = laserTrace(f, B.x, B.y, B.m), I = beamI(T.d);
      if (T.kind !== B.hk) B.lb = null;
      B.hk = T.kind; B.hx = T.x; B.hy = T.y; B.hd = T.d; B.hgx = T.gx; B.hgy = T.gy; B.hn = T.g ? T.g.n : null;
      if (T.kind === 'craft') laserHurt(f, T.g, T.d, dt, fn => (dead || (dead = [])).push(fn));
      else if (lasGround(T.kind) && (!B.lb || Math.hypot(T.gx - B.lb[0], T.gy - B.lb[1]) >= L.step || game.time - B.lt >= L.every)) {
        // what this burn does: the beam's strength where it lands, over the time since the last one (half a second at most)
        if (I >= L.beam.min) laserBurn(f, T.gx, T.gy, Math.round(beamR(T.d) * 10) / 10, I >= L.beam.strong ? Infinity : L.beam.ground * I * Math.min(L.every, game.time - B.lt), I);
        B.lb = [T.gx, T.gy]; B.lt = game.time;
      }
      if (f.heat >= 1) {
        f.hot = true; B.on = false;
        tell(f.player ?? 0, `Warship ${f.sn}'s laser overheated: it shuts off until it cools.`, { list: true });
      }
    } else if (f.heat) {
      f.heat = Math.max(0, f.heat - dt / L.cool);
      if (f.hot && f.heat <= L.reset) { f.hot = false; tell(f.player ?? 0, `Warship ${f.sn}'s laser has cooled: ready to fire.`, { list: true }); }
    }
  }
  if (dead) for (const fn of dead) later(fn);
  const Z = game.lz;
  if (Z && (game.time - Z.at >= L.flush || !game.flights.some(f => f.ship && f.las && f.las.on))) flushLaser();
}
// Warship f's beam on a craft d tiles off, for dt seconds: another warship's hull or a rocket.
// Each burns down by its share a second (CFG.warship.laser.beam) times the beam's strength there; at nothing left it's
// gone (queued with `after`, past the loop over the flights). Returns true once it's done for.
function laserHurt(f, g, d, dt, after) {
  const B = LZ().beam, I = beamI(d), by = `${playerName(f.player ?? 0)}'s Warship ${f.sn}`;
  if (g.done) return true;
  if (g.ship) {
    g.hp = Math.max(0, (g.hp ?? 1) - B.ship * I * dt);
    g.burnAt = game.time;
    if (game.time - (g.burnMsg ?? -9) > 4 && g.hp > 0) {
      g.burnMsg = game.time;
      craftAttacked(g, f.player ?? 0, `laser · hull at ${Math.round(g.hp * 100)}%`);
    }
    if (g.hp > 0) return false;
    // (everyone is told, the two owners too, by shipDies' one message)
    after(() => shipDies(g, `(${playerName(g.player ?? 0)}'s) was shot down by ${by}'s laser`));
    return true;
  }
  g.lzHp = Math.max(0, (g.lzHp ?? 1) - B.rocket * I * dt);   // a rocket
  if (g.lzHp > 0) {
    if (game.time - (g.burnMsg ?? -9) > 4) { g.burnMsg = game.time; craftAttacked(g, f.player ?? 0, 'laser'); }
    return false;
  }
  after(() => {
    if (g.done) return;
    endFlight(g);
    game.blasts.push({ x: g.x, y: g.y, t: 0, R: 4, life: 1.1, big: true, air: true, seed: (g.x * 31 + g.y * 17) | 0 });
    floatSpace(g.x, g.y - 5, 'ROCKET DESTROYED', '#ff7a6b');
    tell(f.player ?? 0, `Your laser destroyed ${lasCraftName(g)}.`, { list: true });
    if ((g.player ?? 0) !== (f.player ?? 0)) tell(g.player ?? 0, `${vName(g)} was destroyed by ${by}'s laser.`, { alert: true });
  });
  return true;
}
// One burn of the furrow at (x, y), R tiles round, by a beam of strength I: `hp` hit points of damage on every tile
// of it. A building that runs out of hit points is gone, a city (and everyone in it) when its hit points do. A strong
// beam (CFG.warship.laser.beam.strong) burns a crater, the land no one's, like a nuke's; a weaker one leaves the land
// to its owner and only scorches it for a while. It hits anyone: no war needed, truces don't stop it. The map's
// borders and networks catch up a moment later, all at once (flushLaser), so a long sweep stays quick.
function laserBurn(f, x, y, R = LZ().beam.R, hp = Infinity, I = 1) {
  const cx = Math.floor(x), cy = Math.floor(y), pid = f.player ?? 0, crater = I >= LZ().beam.strong, on = worldXY(x, y);
  const Z = game.lz || (game.lz = { at: game.time, before: everyone(), tiles: [], spots: [], lost: 0, cities: 0, wrecked: 0, hit: new Set(), x, y, pid });
  Z.x = x; Z.y = y;
  if (crater) { (game.nuked || (game.nuked = [])).push([cx, cy, R]); Z.spots.push([cx, cy, R]); }
  const reach = blastReach(R);
  let water = 0;
  const plants = [];                               // fusion and nuclear plants and nuclear silos it cuts through: they go up once this blast is done
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
    if (!inBlast(cx, cy, R, dx, dy) || !inb(cx + dx, cy + dy)) continue;
    const i = idx(cx + dx, cy + dy);
    if (worldOf(i) !== on) continue;   // (only the world it burns)
    if (crater) wallOff(i);            // (a crater's land is no one's, like a nuke's: no wall is left on it)
    if (building[i]) {
      const b = buildingAt(i);
      if (b.type === 'settlement') {
        const hit = hp / cityMaxHp(b);
        if (damageCity(b, Math.min(1, hit), hit) < 0) { hurtCity(b, b.pop || 0); Z.cities++; removeBuilding(i); }
      } else if (b.type !== 'ruin' && (b.dmg || 0) + hp < hpOf(b)) { b.dmg = (b.dmg || 0) + hp; b.hitFx = game.time; }
      else {
        if (isPlant(b)) plants.push([...tileCenter(i), b.type, plantWord(b)]);
        if (b.type === 'charcoal') coalGoesUp(i);
        Z.wrecked++; removeBuilding(i);
      }
    }
    const who = countryAt(i);
    if (who) Z.hit.add(who);
    if (biome[i] === OCEAN) water++;
  }
  if (crater) for (const i of scarLand(cx, cy, R).tiles) {
    if (owner[i]) { owner[i] = 0; countryOf[i] = -1; game.ownedCount--; }
    Z.tiles.push(i);
  }
  for (const e of game.expeditions) {              // anyone in its way: all of them in a crater, a share of them in a burn
    if (e.done || worldXY(e.x, e.y) !== on || !inBlast(cx, cy, R, Math.floor(e.x) - cx, Math.floor(e.y) - cy)) continue;
    const k = crater ? e.n : Math.ceil(e.n * I);
    if (k >= e.n) {
      e.done = true; Z.lost += Math.floor(e.n);
      tell(e.player ?? 0, 'Your expedition was burned up by a warship\'s laser.', { alert: true, at: [e.x, e.y] });
    } else { e.n -= k; Z.lost += k; }
  }
  for (const w of game.pushes) {
    if (w.done || w.lx == null || worldXY(w.lx, w.ly) !== on || !inBlast(cx, cy, R, Math.floor(w.lx) - cx, Math.floor(w.ly) - cy)) continue;
    const k = crater ? w.budget || 0 : Math.ceil((w.budget || 0) * I);
    Z.lost += Math.floor(k); w.budget = (w.budget || 0) - k;
    if (w.budget <= 0) { w.budget = 0; w.done = true; }
  }
  // drawing: the bulldozer of explosions rolling along the trench, and steam where it cuts through water
  // (a weaker burn: smaller blasts, a lighter scorch, less smoke)
  const sd = (cx * 31 + cy * 17 + Math.floor(game.time * 10)) | 0, pow = crater ? 1 : 0.45 + 0.55 * I;
  for (let j = 0; j < (crater ? 3 : 2); j++) {
    const a = hash2(sd, j, 3) * 6.283, r = hash2(sd, j, 4) * R * 0.8;
    game.blasts.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, t: 0, R: (1.6 + hash2(sd, j, 5) * 2.2) * pow, life: 0.7 + hash2(sd, j, 6) * 0.5, big: crater && j === 0, seed: sd + j, debris: crater && j === 0 });
  }
  game.scorch.push(crater ? { x, y, R: R * 0.9, t: 0 } : { x, y, R: R * 0.9, t: 0, light: Math.min(1, I / LZ().beam.strong) });
  if (game.smoke.length < 700) for (let j = 0; j < (water ? 4 : crater ? 2 : 1); j++) {
    const a = hash2(sd, j, 7) * 6.283;
    addSmoke(x + Math.cos(a) * R * 0.6, y + Math.sin(a) * R * 0.4, 0, 0, true, { life: 2.4, size: water ? 2.2 : 1.6, rise: 8, dark: water ? 0 : 1, vx: Math.cos(a) * 0.3, vy: Math.sin(a) * 0.2 });
  }
  if (plants.length) {                             // (the map catches up with the sweep first)
    flushLaser();
    for (const [px, py, t, word] of plants) {
      if (t !== 'fusion') meltdown(px, py, `A warship's laser hit a ${word}: it went up in a`, { w: 'laser', player: pid });
      else fusionBlast(px, py, 'A warship\'s laser hit a fusion plant: it went up in a', on);
    }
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
      if (owner[n]) paintTerr(n);
    }
  }
  recomputeNetwork();
  game.landDirty = game.bldDirty = true;
  for (const [cx, cy, R] of Z.spots) paintCrater(cx, cy, R);
  for (const who of Z.hit) {
    if (who.player != null) attacked(who.player, Z.pid, 'laser', [Z.x, Z.y], who);
    if (who.player != null && who.player !== Z.pid && game.time - (who.lasWarn ?? -99) > 15) {
      who.lasWarn = game.time;
    }
  }
  const killed = Math.round(Z.before - everyone()) + Z.lost, parts = [];
  if (killed > 0) parts.push(`${fmtNum(killed)} killed`);
  if (Z.cities) parts.push(`${Z.cities} cit${Z.cities === 1 ? 'y' : 'ies'} wiped out`);
  if (Z.wrecked) parts.push(`${Z.wrecked} building${Z.wrecked === 1 ? '' : 's'} destroyed`);
  if (parts.length) floatText(Z.x, Z.y - 6, parts.join(' · '), '#ff8a7a', false, [Z.pid, ...new Set(Z.tiles.map(i => owner[i] - 1))]);
}
// ---------- the warship hit, and destroyed ----------
function shipHit(f, w, by = -1) {                 // (by: the player who fired, for the alert)
  if (f.done) return;
  f.hp = Math.max(0, (f.hp ?? 1) - (CFG.warship.hit.damage[w] ?? CFG.warship.hit.damage.missile));
  f.hitT = game.time;                              // (the flash on its hull: see drawFlights)
  if (f.hp <= 0.001) { f.hp = 0; return later(() => shipDies(f, w === 'nuke' ? 'was caught in a nuclear blast' : 'was hit by a missile')); }
  floatSpace(f.x, f.y - 5, `HULL ${Math.round(f.hp * 100)}%`, '#ff7a6b', f.player ?? 0);
  craftAttacked(f, by, `hit by a ${CFG.weapons[w].name.toLowerCase()} · hull at ${Math.round(f.hp * 100)}%`);
}
// a warship's hitbox (see CFG.warship.hit), and the first point where a shot's stretch this step, from (ax, ay) to
// (bx, by), comes inside it: measured against the ship as it moved over the same `dt` (the shot's path relative to the
// ship), so a quick pass by a moving ship still counts. The share (0..1) of the stretch flown by then, or null.
const shipHitR = w => CFG.warship.hit.r[w] ?? CFG.warship.hit.r.missile;
function shipSweep(f, ax, ay, bx, by, dt, w) {
  const r = shipHitR(w), px = f.x - (f.vx || 0) * dt, py = f.y - (f.vy || 0) * dt;
  const x0 = ax - px, y0 = ay - py, ex = bx - f.x - x0, ey = by - f.y - y0, L2 = ex * ex + ey * ey;
  const c = x0 * x0 + y0 * y0 - r * r;
  if (c <= 0) return 0;
  if (L2 < 1e-12) return null;
  const b = x0 * ex + y0 * ey, disc = b * b - L2 * c;
  if (b >= 0 || disc < 0) return null;
  const k = (-b - Math.sqrt(disc)) / L2;
  return k <= 1 ? k : null;
}
// the warships out in space a shot fired by player `shooter` can hit (not theirs, not a truce partner's)
const shipsInReach = shooter => game.flights.filter(f => f.ship && !f.done && !f.over && !f.landed && (f.player ?? 0) !== shooter && !(shooter >= 0 && inTruce('p' + shooter, 'p' + (f.player ?? 0))));
// a silo's shot at a warship, flying this step from (ax, ay) to (bx, by): the first enemy warship whose hitbox it enters
function shotNearShip(m, ax, ay, bx, by, dt) {
  let best = null;
  for (const f of shipsInReach(shotPlayer(m))) { const k = shipSweep(f, ax, ay, bx, by, dt, m.w); if (k != null && (!best || k < best.k)) best = { f, k }; }
  return best;
}
// a nuke going off out in space at (x, y): every warship there within its blast (CFG.warship.hit.nukeBlast) is hit,
// but not its own player's or a truce partner's. The ships it caught.
function nukeShips(m, x, y) {
  const R = Math.max(CFG.warship.hit.nukeBlast, shipHitR('nuke')) + 0.5, hit = shipsInReach(shotPlayer(m)).filter(f => Math.hypot(f.x - x, f.y - y) <= R);
  const was = boomQ; boomQ = [];
  try { for (const f of hit) shipHit(f, 'nuke', shotPlayer(m)); } finally { const q = boomQ; boomQ = was; for (const fn of q) fn(); }
  return hit;
}
// it goes off there: a burst, and the ship takes the hit (a nuke's blast: every warship near enough)
function shotBurstsOnShip(m, f, x, y) {
  m.done = true; m.t = 1;
  game.blasts.push({ x, y, t: 0, R: m.w === 'nuke' ? 16 : 3, life: m.w === 'nuke' ? 2 : 1.1, big: true, air: true, seed: (x * 31 + y * 17) | 0 });
  const shooter = shotPlayer(m), wn = CFG.weapons[m.w].name.toLowerCase();
  if (m.w === 'nuke') {
    const hit = nukeShips(m, x, y);
    if (shooter >= 0) tell(shooter, `Your ${wn} went off by ${hit.length > 1 ? hit.length + ' warships' : 'Warship ' + f.sn}: ${hit.length > 1 ? 'all destroyed' : 'destroyed'}.`, { list: true });
    return;
  }
  const was = boomQ; boomQ = [];
  try { shipHit(f, m.w, shotPlayer(m)); } finally { const q = boomQ; boomQ = was; for (const fn of q) fn(); }
  if (shooter >= 0) tell(shooter, f.hp > 0 ? `Hit! Your ${wn} struck Warship ${f.sn}: hull at ${Math.round(f.hp * 100)}%.` : `Direct hit! Your ${wn} destroyed Warship ${f.sn}.`, { list: true });
}
// Its reactor goes: over the world (landed or flying low) that's a fusion blast; out in space, or over another world, a flash.
function shipDies(f, why) {
  if (f.done) return;
  endFlight(f);
  const x = f.x, y = f.y;
  if ((f.player ?? 0) === ME) asPlayer(SYS, () => toast(`Warship ${f.sn} ${why}: it is lost${f.over === FLY_HOME ? '' : awayOver(f) ? `, over ${awayOver(f).the}` : ', out in space'}`, { alert: true, cat: 'space', at: f.over === FLY_HOME ? [x, y] : awayOver(f) ? [f.gx, f.gy] : null }));
  if (f.over === FLY_HOME) return fusionBlast(x, y, `Warship ${f.sn} ${why}: its reactor went up in a`);
  game.blasts.push({ x, y, t: 0, R: 16, life: 2.2, big: true, air: true, seed: (x * 31 + y * 17) | 0 });
  game.blasts.push({ x, y, t: 0, R: 7, life: 1.2, big: true, air: true, seed: (x * 13 + y * 7) | 0 });
  game.flash = Math.max(game.flash || 0, 0.55);
  floatSpace(x, y - 8, 'WARSHIP DESTROYED', '#ffd36b', f.player ?? 0);
}
// ---------- missiles and nukes at a warship ----------
// Aimed by clicking (tapping) the ship while aiming a silo. The shot leads it: it flies to where the ship will be when
// it gets there if it keeps coasting as it is. Only a silo that reaches that spot can fire. Air defense can't touch it.
function shipAhead(f, dur) {
  if (f.landed) return { x: f.x, y: f.y };
  if (f.trip) { const [x, y] = goAt(f.trip, game.time + dur); return { x, y }; }   // on autopilot: along the way it is flying
  const s = { x: f.x, y: f.y, vx: f.vx, vy: f.vy, over: f.over || 0, h: f.h || 0, vh: f.vh || 0, gx: f.gx, gy: f.gy, gvx: f.gvx, gvy: f.gvy, landed: false, m: rocketMass(f), ship: true };
  let t = 0;
  while (t < dur) {
    const h = Math.min(0.1, dur - t);
    if (flyStep(s, h, game.time + t, 0, 0, 0) === 'touch') break;
    t += h;
    if (awayOver(s)) break;
  }
  return { x: s.x, y: s.y };
}
function fireAtShip(n, kind) {
  const f = game.flights.find(q => q.n === n && q.ship && !q.done);
  if (!f) return toast('That warship is gone');
  if ((f.player ?? 0) === PID) return toast('That is your own warship');
  const side = 'p' + PID, target = 'p' + (f.player ?? 0);
  if (inTruce(side, target)) return toast(`Break your truce with ${sideName(target)} before attacking their warship`);
  if (awayOver(f)) return toast(`It is over ${awayOver(f).the}: no silo of yours can reach it there`);
  // only silos on Earth: another world's grid sits below the disk, so its tile spots aren't where it really is
  const silos = silosOf(kind).filter(b => worldOf(b.i) === HOME), name = CFG.buildings[AIMED[kind]].name.toLowerCase();
  if (!silos.length) return toast(`Build a ${name} on Earth first`);
  // Landed, it's an ordinary shot at a spot. Flying, the silo fires an interceptor if the ship is in its reach right now:
  // a fast one (`intercept`) at where the ship will be when it gets there, a few seconds on. Burn hard off that course and it misses.
  const Wp = CFG.weapons[kind], I = CFG.warship.intercept, range = f.landed ? Wp.range : I.reach[kind] || Wp.range;
  const byDistance = silos.map(b => { const [sx, sy] = tileCenter(b.i); return { b, sx, sy, d: Math.hypot(f.x - sx, f.y - sy) }; })
    .sort((a, b) => a.d - b.d);
  const inRange = byDistance.filter(o => o.d <= range);
  if (!inRange.length) return toast(`Out of range: Warship ${f.sn} is ${Math.round(byDistance[0].d)} tiles from your nearest ${name}, which reaches ${range} at a warship. Fire when it passes closer`);
  const best = preferStocked(inRange.filter(o => (o.b.ready || 0) <= game.time));
  if (!best) { const q = reloadWait(inRange, kind); return notFired(f.x, f.y, q.msg, q.short, true); }
  const { b, sx, sy } = best;
  let p = { x: f.x, y: f.y }, dur = 0;
  if (!f.landed) for (let k = 0; k < 3; k++) { dur = clamp(Math.hypot(p.x - sx, p.y - sy) / I.speed, I.min[kind] || 2.5, I.max); p = shipAhead(f, dur); }
  if (Math.hypot(p.x - DISK.cx, p.y - DISK.cy) < DISK.R - 1) {   // over the world: the blast lands there too
    const partner = truceInBlast(p.x, p.y, kind, side);
    if (partner) return toast(`That would hit ${sideName(partner)}: break the truce first`);
  }
  const C = countryAt(b.i), price = shotCost(Wp, b.i);
  const lack = missingFor(price, C);
  if (lack) { notFired(f.x, f.y, '', `not enough ${lack}`, true); return askFor(C, price, Wp.name.toLowerCase(), [sx, sy]); }
  for (const [r, k] of Object.entries(price)) C.res[r] -= k;
  b.rd = Wp.reload / (CFG.buildings[b.type].use ? Math.max(0.25, C.sat) : 1);
  b.ready = game.time + b.rd; b.shots = (b.shots || 0) + 1;
  launchShot(b, p.x, p.y, kind);
  const m = game.missiles[game.missiles.length - 1];
  m.ship = f.n;
  if (dur) m.dur = dur;                            // (an interceptor: there in a few seconds)
  craftAttacked(f, PID, `${Wp.name.toLowerCase()}${dur ? ` hits in ${dur.toFixed(1)} s` : ' on its way'}: ${f.trip ? 'change its destination' : 'burn the engine or turn'} to dodge`);
}
// A shot at a warship reaching its spot. Over the world, it's an ordinary blast there (and catches the ship if it's
// still there: see explode). Out in space: a hit if the ship is within reach of the burst, else a miss in empty sky.
function shotInSpace(m) {
  if (Math.hypot(m.x1 - DISK.cx, m.y1 - DISK.cy) < DISK.R - 1) return false;
  const f = game.flights.find(q => q.n === m.ship && !q.done), reach = shipHitR(m.w);
  const hit = f && !awayOver(f) && Math.hypot(f.x - m.x1, f.y - m.y1) <= reach;
  if (m.w === 'nuke') {                          // a nuke: its blast takes every warship near enough (or it misses)
    const caught = nukeShips(m, m.x1, m.y1), shooter = shotPlayer(m);
    game.blasts.push({ x: m.x1, y: m.y1, t: 0, R: 16, life: 2, big: true, air: true, seed: (m.x1 * 31 + m.y1 * 17) | 0 });
    if (caught.length) { if (shooter >= 0) tell(shooter, `Your nuclear bomb went off by ${caught.length > 1 ? caught.length + ' warships: all destroyed' : 'Warship ' + caught[0].sn + ': destroyed'}.`, { list: true }); return true; }
  }
  if (m.w !== 'nuke') game.blasts.push({ x: m.x1, y: m.y1, t: 0, R: 3, life: 1.1, big: true, air: true, seed: (m.x1 * 31 + m.y1 * 17) | 0 });
  const shooter = shotPlayer(m);
  if (hit) {
    const was = boomQ; boomQ = [];
    try { shipHit(f, m.w, shotPlayer(m)); } finally { const q = boomQ; boomQ = was; for (const fn of q) fn(); }
  } else {
    floatSpace(m.x1, m.y1 - 4, 'MISSED', '#97a3b6');
    const wn = CFG.weapons[m.w].name.toLowerCase(), sn = f ? `Warship ${f.sn}` : 'The warship';
    if (shooter >= 0) tell(shooter, `Missed! ${sn} dodged your ${wn}.`, { list: true });
    if (f && (f.player ?? 0) !== shooter) tell(f.player ?? 0, `Missed! ${sn} dodged the ${wn}.`, { list: true });
  }
  return true;
}
// ---------- the pilot's side: aiming and holding the laser ----------
function toggleLaser() {
  const f = game.flying;
  if (!f || !f.ship) return;
  laserMode = !laserMode;
  if (!laserMode) { laserHeld = false; flightView(f); return; }    // (off: the camera rides with the ship again, gliding back to it)
  laserView = 'ground';
  frameLaser(f);
  if (TOUCH) laserAt = laserHome(f);                // touch: a target to drag, starting on the ground under the ship
  toast(say('Laser: point anywhere and hold the left mouse button to fire (the ground, the Moon, rockets, out into space) · sweep to cut a trench · point at another warship to lock on and burn its hull · it\'s strongest 300 tiles off · the view holds on ' + theName(laserWorld) + ' (V: ride with the ship) · L to stop',
    'Laser: drag the map to move the target · Fire starts the beam, Stop ends it · put the target on another warship to lock on · Done to stop'));
}
// Touch aims like a silo: a target that sits on the screen. Dragging a finger anywhere on the map moves it by as
// much as the finger moves (so the finger never covers it), kept clear of the flight card and the steering pad.
function laserBox() {
  const top = (parseFloat(getComputedStyle(document.body).getPropertyValue('--top-h')) || 56) + 70;
  const pad = $('dpad'), bot = pad && pad.offsetHeight ? pad.getBoundingClientRect().top - 24 : innerHeight - 320;
  if (sideUI()) {                                   // (sideways: between the ship's card at the left and the throttle at the right)
    const h = document.getElementById('flight-hud'), x0 = (h && h.offsetWidth ? h.getBoundingClientRect().right : 0) + (innerWidth > 740 ? 75 : 28);   // (room for its label too)
    return [x0, top - 40, Math.max(x0 + 60, innerWidth - 120), Math.max(top, innerHeight - 165)];
  }
  return [24, top, innerWidth - 24, Math.max(top + 40, bot)];
}
function clampAim(x, y) {
  const [x0, y0, x1, y1] = laserBox();
  return [clamp(x, x0, x1), clamp(y, y0, y1)];
}
function laserHome(f) {
  const [x, y] = toScreen(...groundUnderShip(f, closestBody(f)));
  return clampAim(x, y);
}
function nudgeLaser(dx, dy) {
  const p = laserAt || laserHome(game.flying);
  laserAt = clampAim(p[0] + dx, p[1] + dy);
}
// the touch Fire button: the beam stays on until Stop (or until it overheats or is down to its helium-3 reserve)
function toggleFire() {
  const f = game.flying;
  if (!f || !f.ship || !laserMode) return;
  if (f.hot || f.fuel <= lasKeep(f)) { laserHeld = false; toast(f.hot ? 'The laser is overheated: let it cool' : LAS_RESERVE); return; }
  laserHeld = !laserHeld;
}
// Point the view for the laser: locked on the closest world, the ship and the ground under it both in view;
// riding with the ship, just back out till the rim below it shows.
function frameLaser(f) {
  const phone = TOUCH || innerWidth < 700, half = Math.min(innerWidth, innerHeight) * (phone ? 0.22 : 0.4);
  const b = laserWorld = closestBody(f), P = groundOf(b), [sx, sy] = shownFlight(f);
  const gap = f.over ? 0 : Math.max(0, Math.hypot(sx - P.x, sy - P.y) - P.r) + 40;
  if (gap * cam.zoom > half) cam.zoom = clamp(half / gap, CFG.zoomMin, cam.zoom);
  if (laserView !== 'ground') return flightView(f);
  stopFollow(); camRide = null; cam.anim = null;
  const [gx, gy] = groundUnderShip(f, b), cx = (sx + gx) / 2, cy = (sy + gy) / 2;
  const low = phone ? innerHeight * 0.075 / cam.zoom : 0;
  if (b === HOME) { cam.x = cx; cam.y = cy + low; return; }
  followBody(b.key, { zoom: cam.zoom, quiet: true });   // (it moves through space: the view goes with it)
  nudgeCam(cx - cam.x, cy - cam.y);
  nudgeScreen(0, low);
  applyFollow();
}
function toggleLaserView() {
  const f = game.flying;
  if (!f || !f.ship || !laserMode) return;
  laserView = laserView === 'ground' ? 'ship' : 'ground';
  frameLaser(f);
}
// where the pilot is pointing, in world tiles (the mouse, or the finger holding the laser)
const laserScreen = () => (TOUCH && laserAt ? laserAt : [mouse.x, mouse.y]);
// another player's warship the pilot is pointing at (to lock the laser on to), or null
function laserTarget() {
  const f = game.flying;
  if (!f || !f.ship || !laserMode || (TOUCH && !laserAt)) return null;
  const [x, y] = laserScreen(), g = shipAt(x, y, 1.3);
  return g && g !== f ? g : null;
}
// [x, y, m]: a tile of another world (m 1, as it's drawn now), or else the point in space or on your world
function laserAim() {
  const [sx, sy] = laserScreen(), p = toWorldRaw(sx, sy), A = awaySpot(p[0], p[1]);
  return A && awayAt(A[0], A[1]) ? [A[0], A[1], 1] : [p[0], p[1], 0];
}
// before each sim step: send the laser's aim while it's held (each time it moves), and let go when it isn't
function feedLaser() {
  const f = game.flying;
  if (!f || !f.ship || (laserSent && laserSent.id !== f.n)) { laserMode = false; laserHeld = false; laserAt = null; }   // (switched straight to another warship: let go of the first one's trigger)
  if (TOUCH && laserHeld && f && f.ship && (f.hot || f.fuel <= lasKeep(f))) laserHeld = false;   // (touch Fire stays on by itself: it lets go when the laser can't fire)
  const want = !!(laserMode && laserHeld && f && f.ship);
  if (!want) {
    if (laserSent) { const g = game.flights.find(q => q.n === laserSent.id && !q.done); if (g) act({ t: 'laser', id: laserSent.id, on: false }); laserSent = null; }
    return;
  }
  const [x, y, m] = laserAim(), now = performance.now(), tg = laserTarget();
  if (tg) {                                        // locked on to a warship: one command, the sim keeps the beam on it
    if (laserSent && laserSent.id === f.n && laserSent.ship === tg.n && now - laserSent.at < 1500) return;
    laserSent = { id: f.n, x, y, at: now, ship: tg.n };
    act({ t: 'laser', id: f.n, on: true, ship: tg.n });
    return;
  }
  if (laserSent && laserSent.id === f.n && laserSent.ship == null && laserSent.m === m && Math.hypot(x - laserSent.x, y - laserSent.y) < 0.6) return;
  if (laserSent && laserSent.id === f.n && laserSent.ship == null && now - laserSent.at < 50) return;
  laserSent = { id: f.n, x, y, m, at: now, ship: null };
  act({ t: 'laser', id: f.n, on: true, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, ...(m ? { m: 1 } : {}) });
}
// the laser head's swivel: toward its beam (or, for your own ship with the laser ready, toward your aim)
function shipAim(f, sx, sy) {
  const [tx, ty] = f.las && f.las.on ? lasEnd(f) : f === game.flying && laserMode ? laserScreen() : [NaN, NaN];
  if (!isFinite(tx)) return 0;
  let a = Math.atan2(ty - sy, tx - sx) - (f.a + (cam.rot || 0));
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return clamp(a, -1.4, 1.4);
}
// an enemy warship under a screen point (to shoot at while aiming a silo)
function shipAt(x, y, grow = 1) {
  const z = cam.zoom;
  for (const f of game.flights) {
    if (!f.ship || f.done || (f.player ?? 0) === ME || awayOver(f)) continue;
    const [sx, sy] = toScreenRaw(...shownFlight(f));
    if (Math.hypot(sx - x, sy - y) < Math.max(shipUnit(z, f) * 50, 26) * grow) return f;
  }
  return null;
}
// A beam from the emitter (hx, hy) to (ex, ey) on screen, dT tiles long: as wide as it really is along the way (never
// thinner than a few pixels), and as bright as it is strong, so far off it's a broad dim wash. Drawing only.
function drawBeam(hx, hy, ex, ey, dT, z, fl) {
  const dx = ex - hx, dy = ey - hy, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, N = 24;
  const quad = (a, b, ra, rb) => { ctx.beginPath(); ctx.moveTo(hx + dx * a + nx * ra, hy + dy * a + ny * ra); ctx.lineTo(hx + dx * b + nx * rb, hy + dy * b + ny * rb);
    ctx.lineTo(hx + dx * b - nx * rb, hy + dy * b - ny * rb); ctx.lineTo(hx + dx * a - nx * ra, hy + dy * a - ny * ra); ctx.closePath(); ctx.fill(); };
  const rad = a => Math.max(3 + 2 * (1 - a), z * beamR(a * dT)) * fl;
  for (let j = 0; j < N; j++) {
    const a = j / N, b = (j + 1) / N, ra = rad(a), rb = rad(b), k = Math.sqrt(Math.min(1, beamI((a + b) / 2 * dT)));
    ctx.fillStyle = `rgba(255,30,20,${0.05 + 0.13 * k})`; quad(a, b, ra * 2.4, rb * 2.4);
    ctx.fillStyle = `rgba(255,${Math.round(45 + 40 * k)},30,${0.12 + 0.6 * k})`; quad(a, b, ra, rb);
    ctx.fillStyle = `rgba(255,215,200,${0.1 + 0.85 * k})`; quad(a, b, ra * 0.4, rb * 0.4);
  }
}
// where warship f's beam ends on screen right now (from its last sim step: what it hit, or how far it ran)
function lasEnd(f) {
  const B = f.las, tg = B.ship != null ? shipByN(B.ship) : null;
  if (tg) return toScreenRaw(...shownFlight(tg));
  if (lasGround(B.hk)) return toScreen(B.hgx, B.hgy);
  if (B.hk === 'craft') { const g = game.flights.find(q => q.n === B.hn && !q.done); if (g) return toScreenRaw(...shownFlight(g)); }
  if (B.hk) return toScreenRaw(B.hx, B.hy);
  return B.m ? toScreen(B.x, B.y) : toScreenRaw(B.x, B.y);
}
// the beams (everyone's), your laser's aim, and a lock ring on a warship you're pointing a silo at
function drawLasers(z) {
  const t = game.time;
  for (const f of game.flights) {
    if (!f.ship || f.done) continue;
    const [sx, sy] = toScreenRaw(...shownFlight(f)), hgt = f.over ? clamp(f.h || 0, 0, 90) : 0;
    const u = shipUnit(z, f) * (1 + hgt / 90), ang = f.a + (cam.rot || 0), aim = shipAim(f, sx, sy);
    // the emitter: on the head, 35 units out front, swung by its aim
    const hx = sx + Math.cos(ang) * 35 * u + Math.cos(ang + aim) * 9 * u, hy = sy + Math.sin(ang) * 35 * u + Math.sin(ang + aim) * 9 * u;
    const tg = f.las && f.las.on && f.las.ship != null ? shipByN(f.las.ship) : null;
    if (f.las && f.las.on) {
      const [ex, ey] = lasEnd(f), fl = 0.85 + 0.15 * Math.sin(t * 47) * Math.sin(t * 31), kind = tg ? 'craft' : f.las.hk || 'earth';
      const dT = tg ? beamToShip(f, tg) : f.las.hd ?? beamDist(f, f.las.x, f.las.y), w = Math.max(9, z * 3.2) * fl;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      drawBeam(hx, hy, ex, ey, dT, z, fl);
      const Ie = beamI(dT), gr = Math.max(14 + 12 * Math.sqrt(Ie), z * beamR(dT) * 2.2) * fl, gl = ctx.createRadialGradient(ex, ey, 0, ex, ey, gr);
      const ga = 0.3 + 0.7 * Math.sqrt(Ie);         // the spot: blinding at the focus, a dim red wash far off
      if (kind === 'space') {}                     // out into empty space: it just fades away
      else if (!lasGround(kind)) {   // on a craft or another world: a hot spark where it hits
        const sr = Math.max(8, 10 * Math.sqrt(Ie) + z * 2) * fl, sg = ctx.createRadialGradient(ex, ey, 0, ex, ey, sr);
        sg.addColorStop(0, `rgba(255,250,235,${0.4 + 0.55 * Math.sqrt(Ie)})`); sg.addColorStop(0.4, `rgba(255,120,60,${0.25 + 0.5 * Math.sqrt(Ie)})`); sg.addColorStop(1, 'rgba(255,30,10,0)');
        ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(ex, ey, sr, 0, Math.PI * 2); ctx.fill();
      } else if (!beamBurns(dT)) {                 // too weak to burn: only a faint shimmering wash where it lands
        const wr = Math.max(12, z * beamR(dT)) * (0.95 + 0.05 * Math.sin(t * 9)), wg = ctx.createRadialGradient(ex, ey, 0, ex, ey, wr);
        wg.addColorStop(0, `rgba(255,90,60,${0.16 + 0.05 * Math.sin(t * 13)})`); wg.addColorStop(1, 'rgba(255,40,20,0)');
        ctx.fillStyle = wg; ctx.beginPath(); ctx.arc(ex, ey, wr, 0, Math.PI * 2); ctx.fill();
      } else {
        gl.addColorStop(0, `rgba(255,255,240,${0.95 * ga})`); gl.addColorStop(0.25, `rgba(255,150,80,${0.8 * ga})`); gl.addColorStop(0.6, `rgba(255,50,20,${0.35 * ga})`); gl.addColorStop(1, 'rgba(255,0,0,0)');
        ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(ex, ey, gr, 0, Math.PI * 2); ctx.fill();
      }
      const hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, w * 2);
      hg.addColorStop(0, 'rgba(255,240,230,0.95)'); hg.addColorStop(1, 'rgba(255,40,20,0)');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(hx, hy, w * 2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      if (tg && f === game.flying) drawShipLock(tg, '', true, z);
    } else if (f === game.flying && laserTarget()) {   // pointing at another warship: lock on to it
      const g = laserTarget();
      drawShipLock(g, shipLaserBlock(f, g).replace(/^The laser is overheated.*/, 'Laser overheated'), false, z);
    } else if (f === game.flying && laserMode && (!TOUCH || laserAt)) {   // aiming: a thin line and a target, red if it can fire there
      const [ax, ay, am] = laserAim(), T = laserTrace(f, ax, ay, am), dA = T.d, pct = Math.round(beamI(dA) * 100), gr = lasGround(T.kind);
      const burns = gr ? beamBurns(dA) : T.kind !== 'space' && T.kind !== 'body';
      const what = T.kind === 'craft' ? `${lasCraftName(T.g)} · ${pct}% strength`
        : T.kind === 'body' ? `${T.name[0].toUpperCase() + T.name.slice(1)}: out of reach (${pct}%)` : T.kind === 'space' ? 'Open space: nothing to hit'
        : burns ? '' : `${pct}% strength: too spread out to burn the ground`;
      const blocked = laserBlock(f), why = blocked || what;
      const [ex, ey] = gr ? toScreen(T.gx, T.gy) : T.kind === 'space' ? laserScreen() : toScreenRaw(T.x, T.y);
      const col = blocked ? 'rgba(170,180,195,0.8)' : burns ? 'rgba(255,70,50,0.9)' : 'rgba(255,170,90,0.85)';
      ctx.save(); ctx.setLineDash([6, 6]); ctx.lineWidth = 1.5; ctx.strokeStyle = col;
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]);
      const r = Math.max(TOUCH ? 20 : 12, Math.min(z * beamR(dA), Math.max(cw, ch)));   // (touch: big enough to see beside a thumb)
      ctx.beginPath(); ctx.arc(ex, ey, r, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ex - r - 6, ey); ctx.lineTo(ex - r * 0.4, ey); ctx.moveTo(ex + r * 0.4, ey); ctx.lineTo(ex + r + 6, ey);
      ctx.moveTo(ex, ey - r - 6); ctx.lineTo(ex, ey - r * 0.4); ctx.moveTo(ex, ey + r * 0.4); ctx.lineTo(ex, ey + r + 6); ctx.stroke();
      ctx.font = '600 12px system-ui, sans-serif'; ctx.fillStyle = 'rgba(230,235,245,0.95)'; ctx.textAlign = 'center';
      ctx.fillText(why || `${pct}% strength · ${Math.round(dA)} tiles`, ex, ey + r + 20);
      ctx.restore();
    }
  }
  if (groundView()) shipArrow(game.flying);
  if (game.aiming) {                               // a silo aimed at a warship: lock on to it
    const p = centreAim() ? aimScreen() : [mouse.x, mouse.y], f = shipAt(p[0], p[1], centreAim() ? 1.6 : 1);
    if (f) {
      const [sx, sy] = toScreenRaw(...shownFlight(f)), r = Math.max(shipUnit(z, f) * 60, 30), a = t * 2;
      ctx.save(); ctx.strokeStyle = 'rgba(255,80,60,0.95)'; ctx.lineWidth = 2;
      for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(sx, sy, r, a + k * Math.PI / 2, a + k * Math.PI / 2 + 0.9); ctx.stroke(); }
      lockLabel(sx, sy, r, `WARSHIP ${f.sn} · ${say('click', 'tap')} to fire`, '#ff8a7a');
      ctx.restore();
    }
  }
}
// The view held on a world: your ship off screen gets an arrow at the edge pointing to it.
function shipArrow(f) {
  const [sx, sy] = toScreenRaw(...shownFlight(f)), top = 80, bot = ch - ((TOUCH || innerWidth < 700) ? 240 : 190), m = 30;   // (clear of the top bar and the cards and buttons at the bottom)
  if (sx > m && sx < cw - m && sy > top && sy < bot) return;
  const cx = cw / 2, cy = (top + bot) / 2, dx = sx - cx, dy = sy - cy;
  const k = Math.min((cw / 2 - m) / Math.abs(dx || 1e-6), ((bot - top) / 2) / Math.abs(dy || 1e-6));
  const ax = cx + dx * k, ay = cy + dy * k, a = Math.atan2(dy, dx);
  ctx.save(); ctx.translate(ax, ay); ctx.rotate(a);
  ctx.fillStyle = 'rgba(255,90,70,0.95)'; ctx.strokeStyle = 'rgba(14,18,26,0.9)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-8, -9); ctx.lineTo(-4, 0); ctx.lineTo(-8, 9); ctx.closePath(); ctx.stroke(); ctx.fill();
  ctx.restore();
  ctx.save(); ctx.font = '700 11px system-ui, sans-serif'; ctx.fillStyle = '#ffb0a5'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(`WARSHIP ${f.sn}`, clamp(ax - Math.cos(a) * 46, 40, cw - 40), clamp(ay - Math.sin(a) * 22, top + 8, bot - 8));
  ctx.restore();
}
// a label over a lock ring at (sx, sy), radius r; below it instead if it would sit under the flight panel
function lockLabel(sx, sy, r, text, col, sub) {
  ctx.font = '700 12px system-ui, sans-serif'; ctx.fillStyle = col; ctx.textAlign = 'center';
  const hud = document.getElementById('flight-hud'), hr = hud && hud.style.display !== 'none' ? hud.getBoundingClientRect() : null;
  const under = hr && sx + 90 > hr.left && sy - r - 40 < hr.bottom && sy - r > hr.top - 20;
  ctx.textBaseline = under ? 'top' : 'alphabetic';
  const y = under ? sy + r + 16 : sy - r - (sub ? 22 : 8);
  ctx.fillText(text, sx, y);
  if (sub) { ctx.font = '600 11px system-ui, sans-serif'; ctx.fillStyle = 'rgba(230,235,245,0.95)'; ctx.fillText(sub, sx, y + 15); }
}
// the laser locked on to another warship: a ring, its name and hull, and why it can't fire if it can't
function drawShipLock(g, why, firing, z) {
  const [sx, sy] = toScreenRaw(...shownFlight(g)), r = Math.max(shipUnit(z, g) * 60, 30), a = game.time * (firing ? 4 : 2), hp = g.hp ?? 1;
  ctx.save(); ctx.strokeStyle = why ? 'rgba(170,180,195,0.9)' : 'rgba(255,80,60,0.95)'; ctx.lineWidth = 2;
  for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(sx, sy, r, a + k * Math.PI / 2, a + k * Math.PI / 2 + 0.9); ctx.stroke(); }
  const bw = Math.max(44, r * 1.3), by = sy + r + 6;        // its hull, under the ring
  ctx.fillStyle = 'rgba(14,18,26,0.85)'; ctx.fillRect(sx - bw / 2 - 1, by - 1, bw + 2, 7);
  ctx.fillStyle = hp > 0.5 ? '#7be08a' : hp > 0.25 ? '#ffb347' : '#ff5a4a'; ctx.fillRect(sx - bw / 2, by, bw * hp, 5);
  const name = `${playerName(g.player ?? 0).toUpperCase()}'S WARSHIP ${g.sn} · HULL ${Math.round(hp * 100)}%`;
  lockLabel(sx, sy, r, name, why ? '#c9d1dc' : '#ff8a7a', why || (firing ? 'FIRING' : say('hold the mouse to fire', 'hold to fire')));
  ctx.restore();
}
// the warship's part of the flight panel: the laser, its heat and the hull, and the Laser button
function laserHud(f, bar, btn) {
  const L = LZ(), why = laserBlock(f, DISK.cx, DISK.cy).replace(/^Aim the laser.*/, '');
  const st = f.las && f.las.on ? ['FIRING', '#ff5a4a'] : f.hot ? ['OVERHEATED', '#ff9a3c'] : why ? ['FUEL RESERVE', '#ffb347'] : ['READY', '#7be08a'];
  const hp = f.hp ?? 1;
  return `<div style="margin-top:4px;display:flex;justify-content:space-between"><span>LASER <b style="color:${st[1]}">${st[0]}</b></span><span style="opacity:0.75">heat ${Math.round((f.heat || 0) * 100)}%</span></div>${bar(f.heat || 0, f.hot ? '#ff9a3c' : '#ff5a4a')}
    <div style="display:flex;justify-content:space-between;opacity:0.75"><span>HULL</span><span>${Math.round(hp * 100)}%</span></div>${bar(hp, hp > 0.5 ? '#7be08a' : '#ff7a6b')}
    <div style="opacity:0.6;font-size:11px">Sharpest ${L.beam.focus} tiles away; it spreads and weakens farther off</div>
    <div style="display:flex;gap:6px;margin-top:4px">${laserBtn(f)}</div>
    ${laserMode ? `<div style="display:flex;gap:6px;margin-top:4px">${btn('lview', `View: ${laserView === 'ground' ? bodyName(laserWorld) : 'Ship'}${say(' (V)', '')}`, false)}</div>` : ''}`;
}
// a warship's helium-3 bar, with a line at the laser's reserve (amber once it's down to it)
function fuelBarShip(f) {
  const v = clamp(f.fuel / tankOf(f), 0, 1), r = LZ().reserve, low = f.fuel <= lasKeep(f);
  return `<div style="position:relative;height:6px;background:rgba(255,255,255,0.12);border-radius:3px;margin:2px 0 5px"><div style="height:100%;width:${(v * 100).toFixed(0)}%;background:${low ? '#ffb347' : '#c9d0e0'};border-radius:3px"></div><div title="Laser reserve: kept to fly home" style="position:absolute;left:${(r * 100).toFixed(1)}%;top:-2px;width:2px;height:10px;background:#ffb347;border-radius:1px"></div></div>`;
}
// The Laser button: red. Outlined while off, solid while on, pulsing bright while it fires; grey when it can't fire
// (overheated, or out of helium-3).
function laserBtn(f) {
  const small = TOUCH || innerWidth < 700, firing = !!(f.las && f.las.on), dead = f.hot || f.fuel <= lasKeep(f);
  const txt = dead ? (f.hot ? 'Laser: overheated' : LAS_RESERVE) : firing ? say('Firing · Stop laser (L)', 'Firing · Stop laser') : laserMode ? say('Stop laser (L)', 'Stop laser') : say('Laser (L)', 'Laser');
  const p = firing ? 0.55 + 0.35 * Math.sin(performance.now() / 110) : 0;
  const kind = dead ? ['rgba(150,158,170,0.5)', 'rgba(0,0,0,0)', '#9aa3b0', 'rgba(120,128,140,']
    : firing ? ['#ffb0a4', 'rgba(255,60,40,0.85)', '#fff', `rgba(255,${Math.round(60 + 60 * p)},40,`]
    : laserMode ? ['#ff6a5a', 'rgba(255,60,40,0.55)', '#fff', 'rgba(235,50,35,'] : ['#ff5a4a', 'rgba(255,60,40,0.3)', '#ffb0a4', 'rgba(220,40,30,'];
  const icon = '<svg width="11" height="11" viewBox="0 0 12 12" style="vertical-align:-1px;margin-right:5px" aria-hidden="true"><circle cx="6" cy="6" r="4.5" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="6" cy="6" r="1.6" fill="currentColor"/></svg>';
  return `<button data-act="laser" style="${hudBtnStyle(kind, small, firing ? Math.round(8 + 10 * p) : laserMode ? 10 : 8)}${laserMode && !dead && !firing ? ';background:linear-gradient(180deg, rgba(255,90,70,0.95), rgba(190,30,20,0.9))' : ''}">${icon}${txt}</button>`;
}
