'use strict';
/*
 * Mortars, missiles, nuclear bombs, air defense and turrets.
 * Aiming and firing, also out into space, what a hit does, taking buildings down, and drawing shots, blasts and mushroom
 * clouds. Craters and fallout are in ground.js, the warship's laser in warship.js.
 */

// A fusion blast: a nuke's blast and crater but far bigger, and the sea in it boiled off down to scorched seabed.
// A fusion plant that is destroyed, however it happens (a bomb, a missile, shelling, a warship's laser, another
// fusion blast), goes up in a fusion blast of its own, after the blast that got it (see later()): so plants built
// near each other set each other off. (Demolishing your own, or losing it with your land, just shuts it down.)
// A nuclear plant or a nuclear silo does the same with a nuclear bomb's blast (see meltdown). `m`: what destroyed it (for the blame).
function plantGoesUp(i, lead, m) {
  const [fx, fy] = tileCenter(i);
  if (building[i] !== BLD_CODE.fusion) later(() => meltdown(fx, fy, lead, m));
  else later(() => fusionBlast(fx, fy, lead, worldOf(i)));
}
const isPlant = b => b.type === 'fusion' || b.type === 'nuclear' || b.type === 'nuke';   // (what goes up when it's destroyed: a nuclear silo too)
const plantWord = b => b.type === 'nuke' ? 'nuclear silo' : b.type === 'nuclear' ? 'nuclear plant' : 'fusion plant';
// A destroyed nuclear plant's or silo's blast. Whoever destroyed it gets the blame, as for a nuclear bomb they fired: a shot's
// player carries over, a warship's laser is its player's, a fusion blast (no one's) none.
function meltdown(x, y, lead, m) {
  const pid = !m || CFG.weapons[m.w]?.noBlame ? -1 : m.w === 'laser' ? m.player : shotPlayer(m);
  explode(x, y, { w: 'meltdown', x0: x, y0: y, x1: x, y1: y, player: pid, lead: lead || '' });
}
// w: the world it goes off on, with (x, y) in the grid
function fusionBlast(x, y, lead, w = HOME) {
  const R = CFG.warship.blastR;
  CFG.weapons.fusion.radius = R;
  const k = DISK.R - 2, r = Math.hypot(x - DISK.cx, y - DISK.cy);   // (from just off the rim: on the rim)
  if (w === HOME && r > k) { x = DISK.cx + (x - DISK.cx) * k / r; y = DISK.cy + (y - DISK.cy) * k / r; }
  explode(x, y, { w: 'fusion', x0: x, y0: y, x1: x, y1: y, lead: lead || '' });
  const cx = Math.floor(x), cy = Math.floor(y);
  if (w.sheet.ground.sea) {
    (game.boiled || (game.boiled = [])).push([cx, cy, R, 1]);
    boilSea(cx, cy, R, false, 1);
  }
  novas.push({ x, y, R, at: performance.now() });  // (drawing only: the supernova flash before the fireball, see drawNovas)
}
// ---------- shots out of the world, into space ----------
// A silo whose range ring crosses the rim of your world can fire out of it, but only through its launch window: the
// stretch of rim inside that ring. The shot climbs over the map in a straight line to the rim, burns out there, then
// coasts on along that same line forever (CFG.spaceShot), hitting whatever it meets: the Moon, a rocket,
// a warship, another world. Aimed at a spot on the Moon, it flies to where that spot will be when it gets there.
// All of this is the sim (every screen steps the same shots the same way); the drawing is drawSpaceShots.
const SSC = () => CFG.spaceShot;
// how far along a line from (sx, sy) inside your world, heading (dx, dy) (a unit vector), it crosses the rim
function rimExit(sx, sy, dx, dy) {
  const ox = sx - DISK.cx, oy = sy - DISK.cy, b = ox * dx + oy * dy, c = ox * ox + oy * oy - DISK.R * DISK.R;
  return -b + Math.sqrt(Math.max(0, b * b - c));
}
// a silo's launch window: the stretch of rim (angles a0..a1 round your world's middle) inside its range ring; or null
function launchWindow(b) {
  const [sx, sy] = tileCenter(b.i), Rg = weaponOf(b).range, d = Math.hypot(sx - DISK.cx, sy - DISK.cy), R = DISK.R;
  if (d < 1 || d + Rg < R) return null;
  const k = (R * R + d * d - Rg * Rg) / (2 * R * d);
  if (k >= 1) return null;
  const a = Math.atan2(sy - DISK.cy, sx - DISK.cx), h = Math.acos(Math.max(-1, k));
  return { sx, sy, a0: a - h, a1: a + h, Rg };
}
// how far a shot has flown `t` seconds after launch (d1: from its silo to the rim), how long it takes to fly L, and
// whether its engine is still burning then
const ssTop = () => SSC().burnForever ? SSC().maxSpeed : SSC().cruise;
function shotDist(m, t) {
  const S = SSC(), c = S.climb, t1 = m.d1 / c;
  if (t <= t1) return c * t;
  const u = t - t1, v = ssTop(), tb = Math.max(0, (v - c) / S.accel);
  if (u <= tb) return m.d1 + c * u + S.accel * u * u / 2;
  return m.d1 + c * tb + S.accel * tb * tb / 2 + v * (u - tb);
}
function shotTime(m, L) {
  const S = SSC(), c = S.climb;
  if (L <= m.d1) return L / c;
  const v = ssTop(), tb = Math.max(0, (v - c) / S.accel), Lb = m.d1 + c * tb + S.accel * tb * tb / 2;
  if (L <= Lb) return m.d1 / c + (-c + Math.sqrt(c * c + 2 * S.accel * (L - m.d1))) / S.accel;
  return m.d1 / c + tb + (L - Lb) / v;
}
const shotBurning = (m, t) => SSC().burnForever || t - m.d1 / SSC().climb < (ssTop() - SSC().climb) / SSC().accel;
const shotXY = (m, t) => { const d = shotDist(m, t); return [m.x0 + m.dx * d, m.y0 + m.dy * d]; };
// the straight line from a silo at (sx, sy) to (tx, ty) out in space; or, `goal` a tile [gx, gy] of another world, to where
// that tile will be when the shot gets there (worked out again a few times: that world moves on while it flies)
function planSpace(sx, sy, tx, ty, goal) {
  const w = goal && worldXY(goal[0], goal[1]);
  let px = tx, py = ty, p = null;
  for (let k = 0; k < (goal ? 8 : 1); k++) {
    if (goal) [px, py] = gridToWorldAt(w, goal[0] + 0.5, goal[1] + 0.5, placeAt(w, game.time + (p ? p.T : 0)));
    const L = Math.hypot(px - sx, py - sy);
    if (L < 1) return null;
    const dx = (px - sx) / L, dy = (py - sy) / L;
    p = { dx, dy, d1: rimExit(sx, sy, dx, dy), L, x: px, y: py };
    p.T = shotTime(p, L);
  }
  return p;
}
// which of your silos on your world could fire at (tx, ty) out in space: those whose line to it leaves through their
// launch window (crosses the rim inside their range); the ready one that's nearest the rim first
function spaceWeapon(tx, ty, kind, goal) {
  const all = silosOf(kind).filter(b => worldOf(b.i) === HOME).map(b => {
    const [sx, sy] = tileCenter(b.i), Wp = weaponOf(b), p = planSpace(sx, sy, tx, ty, goal);
    return { b, Wp, p, sx, sy, d: p ? p.L : 0 };
  }).filter(o => o.p);
  const inR = all.filter(o => o.p.d1 <= o.Wp.range).sort((p, q) => p.p.d1 - q.p.d1);
  return { all, inR, ready: preferStocked(inR.filter(o => (o.b.ready || 0) <= game.time)) };
}
const tooFar = w => `${Cap(w.the)} is too far off: no missile from Earth gets there. A silo on ${w.the} can fire at it`;
function spaceWhy(kind) {
  const name = CFG.buildings[AIMED[kind]].name.toLowerCase(), mine = silosOf(kind).filter(b => worldOf(b.i) === HOME);
  if (!mine.length) return `Build a ${name} on Earth first`;
  if (!mine.some(launchWindow)) return `No launch window: a ${name} can fire into space only if its ${CFG.weapons[kind].range}-tile range reaches the edge of the world. Build one nearer the rim`;
  return `Outside the launch window: a ${name} fires into space only through the stretch of rim inside its range ring`;
}
// fire at (tx, ty) out in space, or (goal) at a tile of another world, through a launch window
function fireIntoSpace(tx, ty, kind, goal) {
  if (!AIMED[kind]) return;
  const gw = goal && awayAt(goal[0], goal[1]);
  const miss = (msg, short) => notFired(...(goal || [tx, ty]), msg, short, !goal);
  if (gw && farWorld(gw)) return miss(tooFar(gw), 'too far');
  if (goal ? !gw : Math.hypot(tx - DISK.cx, ty - DISK.cy) <= DISK.R) return;
  const r = spaceWeapon(tx, ty, kind, goal);
  if (!r.inR.length) return miss(spaceWhy(kind), 'no launch window there');
  if (!r.ready) { const q = reloadWait(r.inR, kind); return miss(q.msg, q.short); }
  const { b, Wp, p, sx, sy } = r.ready, C = countryAt(b.i), price = shotCost(Wp, b.i);
  const lack = missingFor(price, C);
  if (lack) { miss('', `not enough ${lack}`); return askFor(C, price, Wp.name.toLowerCase(), [sx, sy]); }
  if (goal) shotAnswered(goal[0], goal[1]);
  for (const [k, n] of Object.entries(price)) C.res[k] -= n;
  b.rd = Wp.reload / (CFG.buildings[b.type].use ? Math.max(0.25, C.sat) : 1);
  b.ready = game.time + b.rd; b.shots = (b.shots || 0) + 1;
  b.aim = [sx + p.dx * 10, sy + p.dy * 10]; b.fire = game.time;
  const w = CFG.buildings[b.type].weapon, pid = owner[b.i] - 1;
  game.ssN = (game.ssN || 0) + 1;
  const m = { n: game.ssN, w, player: pid, x0: sx, y0: sy, dx: p.dx, dy: p.dy, d1: p.d1, age: 0, s: 0, goal: goal ? [goal[0], goal[1], p.L] : null };
  (game.spaceShots || (game.spaceShots = [])).push(m);
  const nuke = w === 'nuke', big = nuke ? 24 : 12, seed = (sx * 31 + sy * 17 + game.time * 7) | 0;
  for (let j = 0; j < big; j++) {                  // the launch billow, as for any silo shot
    const a = hash2(seed, j, 71) * Math.PI * 2, v = 0.9 * (0.4 + hash2(seed, j, 72));
    addSmoke(sx, sy, 0, 0, true, { vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, life: 3, size: 1.8, rise: 4 });
  }
  if (PID === ME) spaceFired(m);
}
// where a straight stretch (from ax, ay along dx, dy for len tiles) first comes within r of (cx, cy), or null
function segEnter(ax, ay, dx, dy, len, cx, cy, r) {
  const ox = ax - cx, oy = ay - cy, b = ox * dx + oy * dy, c = ox * ox + oy * oy - r * r;
  if (c <= 0) return 0;
  if (b > 0) return null;
  const disc = b * b - c;
  if (disc < 0) return null;
  const u = -b - Math.sqrt(disc);
  return u <= len ? u : null;
}
function stepSpaceShots(dt) {
  const list = game.spaceShots || (game.spaceShots = []);
  if (!list.length) return;
  for (const m of list) {
    if (m.done) continue;
    const s0 = m.s;
    m.age += dt; m.s = shotDist(m, m.age);
    if (m.age > SSC().life) { m.done = true; continue; }   // long gone into deep space
    if (m.goal && m.s >= m.goal[2]) { shotLands(m, m.goal[0], m.goal[1]); continue; }
    if (m.s <= m.d1) continue;                     // still climbing out over your world
    const a = Math.max(s0, m.d1), ax = m.x0 + m.dx * a, ay = m.y0 + m.dy * a, hit = spaceHit(m, ax, ay, m.s - a, dt);
    if (hit) hit.fn(ax + m.dx * hit.u, ay + m.dy * hit.u);
  }
  game.spaceShots = list.filter(m => !m.done);
}
// the first thing a shot meets on this step's stretch of its line. Its own player's things, and a truce partner's,
// it passes by. Aimed at a tile of another world it flies over that to the tile (it comes down there, like any silo shot).
function spaceHit(m, ax, ay, len, dt = 0) {
  let best = null;
  const shooter = m.player, reach = SSC().reach[m.w] || 4;
  const spare = pid => pid === shooter || inTruce('p' + shooter, 'p' + pid);
  const near = (cx, cy, r, fn) => {
    const u = segEnter(ax, ay, m.dx, m.dy, len, cx, cy, r);
    if (u != null && (!best || u < best.u)) best = { u, fn };
  };
  for (const f of game.flights) {
    if (f.done || f.over || f.landed || spare(f.player ?? 0)) continue;   // (over a world it's that world's business)
    if (f.ship) {                                  // a warship: its hitbox, swept against it as it moved
      const k = shipSweep(f, ax, ay, ax + m.dx * len, ay + m.dy * len, dt, m.w);
      if (k != null && (!best || k * len < best.u)) best = { u: k * len, fn: (x, y) => shotHitsFlight(m, f, x, y) };
    } else near(f.x, f.y, reach + 1, (x, y) => shotHitsFlight(m, f, x, y));
  }
  const to = m.goal && worldXY(m.goal[0], m.goal[1]);
  for (const w of AWAY) if (w !== to) { const M = placeAt(w, game.time); near(M.x, M.y, w.r, (x, y) => farWorld(w) ? shotHitsBody(m, x, y, w.the) : shotHitsWorld(m, x, y, w, M)); }
  for (const b of Object.values(BODY)) { const [bx, by] = genericPos(b); near(bx, by, b.r, (x, y) => shotHitsBody(m, x, y, b.name)); }
  { const [sx, sy] = sunPos(); near(sx, sy, SUN.r, (x, y) => shotHitsBody(m, x, y, 'the Sun', true)); }
  return best;
}
const ssWord = m => CFG.weapons[m.w].name.toLowerCase();
function spaceBurst(m, x, y, R) {
  game.blasts.push({ x, y, t: 0, R: R || (m.w === 'nuke' ? 16 : 3), life: m.w === 'nuke' ? 2 : 1.1, big: true, air: true, seed: (x * 31 + y * 17) | 0 });
}
function shotHitsFlight(m, f, x, y) {
  m.done = true;
  spaceBurst(m, x, y);
  const who = f.player ?? 0;
  if (f.ship) {
    if (m.w === 'nuke') { const n = nukeShips(m, x, y).length; tell(m.player, `Your ${ssWord(m)} went off by ${n > 1 ? n + ' warships' : 'Warship ' + f.sn} out in space: ${n > 1 ? 'all destroyed' : 'destroyed'}!`, { list: true }); return; }
    const was = boomQ; boomQ = [];
    try { shipHit(f, m.w, m.player); } finally { const q = boomQ; boomQ = was; for (const fn of q) fn(); }
    tell(m.player, `Your ${ssWord(m)} hit Warship ${f.sn} out in space!`, { list: true });
    return;
  }
  if (m.w === 'nuke') nukeShips(m, x, y);          // (a nuke's blast takes any warship close by too)
  endFlight(f);                                    // a rocket: blown apart
  floatSpace(x, y - 5, 'ROCKET DESTROYED', '#ff7a6b');
  tell(m.player, `Your ${ssWord(m)} hit ${vName(f).toLowerCase()} out in space: it's destroyed.`, { list: true });
  if (who !== m.player) tell(who, `${vName(f)} was destroyed by ${playerName(m.player)}'s ${ssWord(m)} out in space.`, { alert: true });
}
// it flew into another world (not aimed at it): it comes down on the tile where it went in, a little inside the edge
function shotHitsWorld(m, x, y, w, M) {
  const dx = x - M.x, dy = y - M.y, d = Math.hypot(dx, dy) || 1, k = Math.max(0, d - 2) / d;
  const lx = dx * k, ly = dy * k;
  shotLands(m, Math.floor(w.gx + lx * M.c + ly * M.s), Math.floor(w.gy - lx * M.s + ly * M.c));
}
// it comes down on another world's tile: the air defense there gets its chance at a missile, then it goes off like any shot there
function shotLands(m, gx, gy) {
  m.done = true;
  if (!awayAt(gx, gy)) return;
  const shot = { x0: m.x0, y0: m.y0, x1: gx + 0.5, y1: gy + 0.5, t: 1, dur: 1, w: m.w, player: m.player };
  tryIntercept(shot);
  if (shot.done) return;
  explode(gx + 0.5, gy + 0.5, shot);
}
function shotHitsBody(m, x, y, name, sun) {
  m.done = true;
  spaceBurst(m, x, y, m.w === 'nuke' ? 14 : 6);
  floatSpace(x, y - 8, sun ? 'BURNED UP' : 'IMPACT', '#ffb347');
  tell(m.player, sun ? `Your ${ssWord(m)} flew into the Sun and burned up.` : `Your ${ssWord(m)} crashed into ${name}.`, { list: true });
}

// ---------- weapons: mortars (short range, quick) and missile silos (long range, slow, powered) ----------
const weaponOf = b => CFG.weapons[CFG.buildings[b.type].weapon];
const weaponsOf = () => game.buildings.filter(b => owner[b.i] && CFG.buildings[b.type].weapon);
// the weapons you aim yourself: missiles (F) and nuclear bombs (K). game.aimKind says which one you're aiming.
const AIMED = Object.fromEntries(Object.keys(ITEMS).filter(t => ITEMS[t].aimed).map(t => [ITEMS[t].weapon, t]));   // { missile: 'silo', ... }
const silosOf = (kind = game.aimKind || 'missile') => game.buildings.filter(b => isMine(b.i) && b.type === AIMED[kind]);
const anySilo = () => game.buildings.some(b => isMine(b.i) && CFG.buildings[b.type].aimed);
const tileDist = (i, x, y) => Math.hypot(i % W - x, ((i / W) | 0) - y);
const isRocketShot = w => w === 'missile' || w === 'nuke';   // climbs out of a silo and dives (see flight)
function setAiming(on, kind = 'missile') {
  const bld = AIMED[kind], def = CFG.buildings[bld];
  // one thing at a time: while you fly a warship, Space and the clicks steer it, so a silo
  // can't be aimed as well (its Space-to-fire would start the engine). Stop flying first.
  if (on && game.flying) return toast(say('Your silos can\'t be aimed while you fly: Esc to stop flying first', 'Your silos can\'t be aimed while you fly: press Stop flying first'));
  if (on && !silosOf(kind).length) {
    if (kind === 'nuke') return toast(isUnlocked('nuke') ? `Build a nuclear silo first (Military tab), then ${say('press K', 'tap Nuke')} to aim a nuclear bomb` : `Nuclear silos unlock at ${fmtNum(def.unlock)} people.`);
    return toast(isUnlocked('silo') ? 'Build a missile silo first: silos are the weapon you aim (mortars and turrets fire by themselves)' : `You aim missile silos, which unlock at ${def.unlock} people. Mortars and turrets fire by themselves.`);
  }
  game.aiming = on;
  if (on) game.aimKind = kind;
  if (on) {
    setTool(null); clearSelection(); closeDest(); toggleRides(false);
    toast(kind === 'nuke' ? say('Aiming a NUCLEAR BOMB: click a target in range · K or Esc to stop', 'Aiming a NUCLEAR BOMB: drag the map to put the target under the crosshair, then press Nuke')
      : say('Aiming: click a target in range (or point at it and press Space) · F or Esc to stop', 'Aiming: drag the map to put the target under the crosshair, then press Fire'));
  }
  updateLaunchPad();
}
// ---------- aiming out of the world (this screen only) ----------
// what a point on the screen aims at: { x, y } a tile of your world's map, { x, y, w } a tile of another world w, or
// { x, y, sp } a point out in space (world coordinates); null for nothing to aim at
function aimAt(sx, sy) {
  const p = toWorld(sx, sy);
  if (p[1] < 1e5) {
    const x = Math.floor(p[0]), y = Math.floor(p[1]);
    if (awayAt(x, y)) return { x, y, w: awayAt(x, y) };   // (locked onto that world: its tile)
    if (Math.hypot(p[0] - DISK.cx, p[1] - DISK.cy) <= DISK.R) return inb(x, y) ? { x, y } : null;
  }
  const [wx, wy] = toWorldRaw(sx, sy), A = awaySpot(wx, wy);
  if (A) return { x: Math.floor(A[0]), y: Math.floor(A[1]), w: A[2] };
  if (Math.hypot(wx - DISK.cx, wy - DISK.cy) > DISK.R) return { x: wx, y: wy, sp: true };
  return null;
}
// an aim that has to go out through a launch window: a point in space, or a tile of another world none of your silos there reaches
function spaceTarget(A, kind) {
  if (!A) return null;
  if (A.sp) return { tx: A.x, ty: A.y, goal: null, A };
  if (A.w && !pickWeapon(A.x, A.y, kind).inR.length) { const [wx, wy] = worldToSpace(A.w, A.x + 0.5, A.y + 0.5); return { tx: wx, ty: wy, goal: [A.x, A.y], A }; }
  return null;
}
const fireCmd = (A, kind) => A.sp ? { t: 'fire', x: Math.round(A.x * 10) / 10, y: Math.round(A.y * 10) / 10, w: kind, sp: 1 } : { t: 'fire', x: A.x, y: A.y, w: kind };
// can it fire there, and what to say (the Fire button's line, the mouse's card)
function spaceState(T, kind) {
  const nuke = kind === 'nuke', word = nuke ? 'Nuke' : 'Fire', what = nuke ? 'a nuclear bomb' : 'a missile';
  if (T.goal && farWorld(T.A.w)) return { c: T.A, space: T.A, T, r: { all: [], inR: [], ready: null }, ok: false, inR: false, msg: tooFar(T.A.w), btn: 'Too far' };
  const r = spaceWeapon(T.tx, T.ty, kind, T.goal), base = { c: T.A, space: T.A, T, r };
  if (!r.inR.length) return { ...base, ok: false, inR: false, msg: spaceWhy(kind), btn: 'No window' };
  if (T.goal) { const partner = truceInBlast(T.goal[0], T.goal[1], kind, 'p' + ME); if (partner) return { ...base, ok: false, inR: false, msg: `Truce with ${sideName(partner)}: break it first to attack`, btn: 'Truce' }; }
  const o = r.ready || r.inR[0], C = countryAt(o.b.i), cost = Object.entries(shotCost(o.Wp, o.b.i));
  const n = C ? Math.min(...cost.map(([k, v]) => Math.floor((C.res[k] || 0) / v))) : 0;
  if (!n) { const [k] = cost.find(([k, v]) => !C || (C.res[k] || 0) < v); return { ...base, o, ok: false, inR: true, msg: `Not enough ${k}: ${what} costs ${cost.map(([k, v]) => v + ' ' + k).join(' + ')}`, btn: word }; }
  if (!r.ready) return { ...base, o, ok: false, inR: true, msg: reloadWait(r.inR, kind).line, btn: 'Reloading' };
  return { ...base, o, ok: true, inR: true, msg: T.goal ? `Out through the launch window · hits ${T.A.w.the} in ${Math.round(o.p.T)} s` : 'Out through the launch window · flies on into space', btn: word };
}
// your launch windows while you aim: one thin, softly pulsing line along the rim where any of your silos for this
// weapon can fire out into space (all silos' stretches merged); the cursor itself says whether a shot can go
function drawLaunchWindows(z) {
  const kind = aimKindNow(), N = 1440, on = new Uint8Array(N), TAU = Math.PI * 2;
  let any = false;
  for (const b of silosOf(kind)) {
    if (worldOf(b.i) !== HOME) continue;
    const L = launchWindow(b);
    if (!L) continue;
    any = true;
    const j0 = Math.floor(L.a0 / TAU * N), j1 = Math.ceil(L.a1 / TAU * N);
    for (let j = j0; j <= j1; j++) on[((j % N) + N) % N] = 1;
  }
  if (!any) return;
  const runs = [];                                 // stretches of covered rim, joined across the wrap-around
  let start = -1;
  for (let j = 0; j < N; j++) {
    if (on[j] && start < 0) start = j;
    if (!on[j] && start >= 0) { runs.push([start, j - 1]); start = -1; }
  }
  if (start >= 0) {
    if (runs.length && runs[0][0] === 0) runs[0][0] = start - N; else runs.push([start, N - 1]);
  }
  const nuke = kind === 'nuke', pulse = 0.7 + 0.25 * Math.sin(performance.now() / 600);
  ctx.lineCap = 'round';
  for (const [r0, r1] of runs) {
    ctx.beginPath();
    for (let j = r0; j <= r1 + 1; j++) {
      const a = j / N * TAU, [x, y] = toScreenRaw(DISK.cx + Math.cos(a) * DISK.R, DISK.cy + Math.sin(a) * DISK.R);
      j === r0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.lineWidth = 5; ctx.strokeStyle = "rgba(0,0,0,0.3)"; ctx.stroke();
    ctx.lineWidth = 2.5; ctx.strokeStyle = nuke ? `rgba(242,193,78,${pulse})` : `rgba(255,150,100,${pulse})`; ctx.stroke();
  }
  ctx.lineCap = 'butt';
}
// the way a shot out of the world would go: from the silo out through its window to the aim and on; the future
// spot of a tile on another world (where that will be when it gets there); grey and crossed out where it can't go
function drawSpaceAim(st, z, mx, my) {
  const o = st.o, kind = aimKindNow(), nuke = kind === 'nuke', col = st.ok ? (nuke ? '#f2c14e' : '#ff5a44') : 'rgba(205,205,205,0.75)';
  if (o) {
    const p = o.p, [ax, ay] = toScreenRaw(o.sx, o.sy), [ex, ey] = toScreenRaw(o.sx + p.dx * p.d1, o.sy + p.dy * p.d1);
    const [tx, ty] = toScreenRaw(p.x, p.y), beyond = Math.max(p.L * 0.25, 1.5 * Math.max(cw, ch) / z);
    const [fx, fy] = toScreenRaw(p.x + p.dx * beyond, p.y + p.dy * beyond);
    ctx.lineCap = 'round';
    ctx.setLineDash([4, 6]); ctx.lineWidth = 2; ctx.strokeStyle = col;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.setLineDash([]); ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.setLineDash([2, 10]); ctx.lineWidth = 1.5; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(fx, fy); ctx.stroke();
    ctx.globalAlpha = 1; ctx.setLineDash([]); ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.arc(ex, ey, 5, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
    if (st.T.goal) {                               // that world when the shot gets there, and the spot on it
      const w = st.T.A.w, M = placeAt(w, game.time + p.T), [gx, gy] = toScreenRaw(M.x, M.y), rr = w.r * z;
      ctx.setLineDash([5, 7]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(220,228,240,0.6)';
      ctx.beginPath(); ctx.arc(gx, gy, Math.max(rr, 6), 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      if (nuke) drawHazardTarget(tx, ty, z, st.ok);
      else { const r = Math.max(9, CFG.weapons.missile.radius * z); ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(tx, ty, r, 0, Math.PI * 2); ctx.stroke(); }
      if (mx != null) { ctx.setLineDash([2, 5]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(220,228,240,0.7)'; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]); }
      pill(tx, ty - Math.max(18, (nuke ? CFG.weapons.nuke.radius : 4) * z) - 12, `${w.name} here in ${Math.round(p.T)} s`, { fg: '#dfe4ee', size: 11 });
    }
  } else if (mx != null && st.r && st.r.all.length) {   // no window that way: from the nearest silo, crossed out
    const q = st.r.all.slice().sort((a, b) => a.p.d1 - b.p.d1)[0], [ax, ay] = toScreenRaw(q.sx, q.sy);
    ctx.setLineDash([3, 7]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(205,205,205,0.55)';
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(mx, my); ctx.stroke(); ctx.setLineDash([]);
  }
  if (mx != null && !st.ok) {                      // not here: an X at the aim
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,90,70,0.9)'; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(mx - 9, my - 9); ctx.lineTo(mx + 9, my + 9); ctx.moveTo(mx + 9, my - 9); ctx.lineTo(mx - 9, my + 9); ctx.stroke();
    ctx.lineCap = 'butt';
  } else if (mx != null && !st.T.goal) {           // a point in open space: a crosshair there
    const r = 10; ctx.lineWidth = 2; ctx.strokeStyle = col;
    ctx.beginPath(); ctx.arc(mx, my, r, 0, Math.PI * 2); ctx.moveTo(mx - r - 6, my); ctx.lineTo(mx + r + 6, my); ctx.moveTo(mx, my - r - 6); ctx.lineTo(mx, my + r + 6); ctx.stroke();
  }
}
// the shots flying out of the world: a bright head (a flame while it burns) and a fading streak behind it; for
// yours, and for any nuke, the spot on another world it's coming down on
function drawSpaceShots(z) {
  const list = game.spaceShots;
  if (!list || !list.length) return;
  for (const m of list) {
    if (m.done) continue;
    const age = m.age + lead, d = shotDist(m, age), nuke = m.w === 'nuke';
    const [x, y] = toScreenRaw(m.x0 + m.dx * d, m.y0 + m.dy * d);
    const back = Math.max(0, d - Math.max(30, 220 / z)), [bx, by] = toScreenRaw(m.x0 + m.dx * back, m.y0 + m.dy * back);
    if (m.goal && (nuke || shotPlayer(m) === ME)) {
      const [gx, gy] = toScreen(m.goal[0] + 0.5, m.goal[1] + 0.5);
      if (nuke) drawHazardTarget(gx, gy, z, true);
      else drawTargetMark(gx, gy, z, { age });
    }
    if (Math.max(x, bx) < -40 || Math.min(x, bx) > cw + 40 || Math.max(y, by) < -40 || Math.min(y, by) > ch + 40) continue;
    const g = ctx.createLinearGradient(bx, by, x, y);
    g.addColorStop(0, 'rgba(255,190,130,0)'); g.addColorStop(1, nuke ? 'rgba(255,214,110,0.9)' : 'rgba(255,160,110,0.85)');
    ctx.lineCap = 'round'; ctx.strokeStyle = g; ctx.lineWidth = nuke ? 3.5 : 2.5;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(x, y); ctx.stroke(); ctx.lineCap = 'butt';
    const k = clamp(z / 4, 1, 2.5), fl = shotBurning(m, age) ? (nuke ? 16 : 12) * k : 0;
    if (fl) {
      const gl = ctx.createRadialGradient(x, y, 0, x, y, fl);
      gl.addColorStop(0, 'rgba(255,240,200,0.95)'); gl.addColorStop(0.35, 'rgba(255,170,70,0.6)'); gl.addColorStop(1, 'rgba(255,90,30,0)');
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, fl, 0, Math.PI * 2); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.beginPath(); ctx.arc(x, y, (nuke ? 3.5 : 2.6) * k, 0, Math.PI * 2); ctx.fillStyle = nuke ? '#f2c14e' : '#ffd9c2'; ctx.fill();
    ctx.lineWidth = 1.2; ctx.strokeStyle = '#2a1f1a'; ctx.stroke();
  }
}
// a shot out in space under a screen point (a click on it follows it with the camera)
function spaceShotAt(x, y) {
  for (const m of game.spaceShots || []) {
    if (m.done) continue;
    const [sx, sy] = toScreenRaw(...shotXY(m, m.age + lead));
    if (Math.hypot(sx - x, sy - y) < 22) return m;
  }
  return null;
}
function followShot(m) {
  rideWith(m);
}
// you just fired one into space: a nuclear bomb is the end of the aiming. The camera stays where you left it (click
// the shot to follow it).
function spaceFired(m) {
  if (m.w !== 'nuke') return;
  setAiming(false);
}
// Missiles aim from the middle of the screen: the crosshair stays put, you drag the map under it and press the
// red Fire button (or Space / Enter). Each launch goes through the same shared 'fire' command as a click did.
// The marks on the spots your missiles are flying to are drawn on your screen only (see drawMyTargets).
// That's on touch screens; on a computer the target follows the mouse instead (click, or Space, to fire).
// Nuclear bombs aim the same way (their crosshair is a black and yellow hazard ring the size of the blast).
function centreAim() { return TOUCH && !!game.aiming; }
const aimKindNow = () => game.aimKind || 'missile';
// your own cities anywhere in a blast at (x, y), not just under the aim point: '' or the words for the warning
function ownCitiesInBlast(x, y, kind) {
  const R = blastR(kind, x, y), ax = x + 0.5, ay = y + 0.5, hit = [], w = worldXY(x, y);
  for (const b of game.buildings) if (b.type === 'settlement' && isMine(b.i) && worldOf(b.i) === w) { const [bx, by] = tileCenter(b.i); if ((bx - ax) ** 2 + (by - ay) ** 2 <= R * R) hit.push(b); }
  const hc = [...new Set(hit.map(b => countryAt(b.i)).filter(Boolean))];
  return !hit.length ? '' : hit.length === 1 ? `city in ${hc.length ? hc[0].short : 'your land'} is` : `${hit.length} cities${hc.length === 1 ? ' in ' + hc[0].short : ''} are`;
}
// where the crosshair sits on screen: the middle, or on phones a little above it (the bottom of a phone is full of buttons)
const aimScreen = () => [cw / 2, TOUCH ? ch * 0.4 : ch / 2];
function aimCentre() { const [wx, wy] = toWorld(...aimScreen()); return { x: Math.floor(wx), y: Math.floor(wy) }; }
function launchState() {
  const kind = aimKindNow(), nuke = kind === 'nuke', word = nuke ? 'Nuke' : 'Fire', what = nuke ? 'a nuclear bomb' : 'a missile';
  const c = aimCentre(), sh = nuke ? null : shipAt(...aimScreen(), 1.6);
  if (sh) return { c, ok: true, inR: true, msg: `Warship ${sh.sn} in the crosshair: Fire leads it`, btn: 'Fire', ship: sh };
  const T = spaceTarget(aimAt(...aimScreen()), kind);
  if (T) return spaceState(T, kind);                // out of the world, through a launch window
  if (!inb(c.x, c.y)) return { c, ok: false, inR: false, msg: 'Off the map', btn: word };
  const partner = truceInBlast(c.x, c.y, kind, 'p' + ME);
  if (partner) return { c, ok: false, inR: false, msg: `Truce with ${sideName(partner)}: break it first to attack`, btn: 'Truce' };
  const { inR, ready } = pickWeapon(c.x, c.y, kind);
  if (!inR.length) return { c, ok: false, inR: false, msg: `Out of range: ${nuke ? 'nuclear silos' : 'silos'} reach ${CFG.weapons[kind].range} tiles`, btn: 'Out of range' };
  const o = ready || inR[0], C = countryAt(o.b.i), cost = Object.entries(shotCost(o.Wp, o.b.i));
  const n = C ? Math.min(...cost.map(([r, k]) => Math.floor((C.res[r] || 0) / k))) : 0;
  if (!n) { const [r] = cost.find(([r, k]) => !C || (C.res[r] || 0) < k); return { c, ok: false, inR: true, msg: `Not enough ${r}: ${what} costs ${cost.map(([r, k]) => k + ' ' + r).join(' + ')}`, btn: word }; }
  if (!ready) return { c, ok: false, inR: true, msg: reloadWait(inR, kind).line, btn: 'Reloading' };
  const own = ownCitiesInBlast(c.x, c.y, kind);   // still allowed, but said loudly (red line above the button)
  if (own) return { c, ok: true, warn: true, inR: true, msg: `Your own ${own} inside the blast!`, btn: word };
  const wall = nuke ? -1 : wallNear(c.x, c.y);
  return { c, ok: true, inR: true, msg: `${wall >= 0 ? `Wall: ${missilesWord(wallAt[wall])} to break it` : `${Math.round(o.d)} tiles away`} · ${n} shot${n > 1 ? 's' : ''} left`, btn: word };
}
function launchAim() {
  if (!centreAim()) return;
  const s = launchState(), b = $('launchbtn');
  b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit');
  if (!s.inR) return toast(s.msg);
  if (s.ship) return act({ t: 'fire', ship: s.ship.n, w: 'missile' });
  if (s.space) return sendShot(fireCmd(s.space, aimKindNow()));
  sendShot({ t: 'fire', x: s.c.x, y: s.c.y, w: aimKindNow() });   // the silo's own checks say why if it can't fire
}
function updateLaunchPad() {
  const pad = $('launchpad'), on = centreAim();
  if (!pad) return;
  if (pad.hidden === on) pad.hidden = !on;
  if (!on) return;
  const s = launchState(), b = $('launchbtn'), note = pad.querySelector('.note');
  if (note.textContent !== s.msg) note.textContent = s.msg;
  note.classList.toggle('bad', !s.ok || !!s.warn);
  if (b.textContent !== s.btn) b.textContent = s.btn;
  b.classList.toggle('off', !s.ok);
  b.classList.toggle('nuke', aimKindNow() === 'nuke');
}
$('launchbtn').addEventListener('click', launchAim);
$('launchdone').addEventListener('click', () => setAiming(false));
// ---------- what each of your clicks did (this screen only: the world never reads any of this) ----------
// Every click while aiming shows on the map at once: a target where a missile is on its way (drawMyTargets), or a grey
// cross where nothing was fired, saying why. A guest's click goes to the host and back first: until it is answered its
// target shows fainter, and only if a loaded silo is left for it.
const shotsSent = [], shotsMissed = [];
function sendShot(cmd) {
  if (NET.on && NET.role === 'guest' && cmd.ship == null && !cmd.sp) {
    const busy = new Set(shotsSent.map(q => q.i)), o = pickWeapon(cmd.x, cmd.y, cmd.w).inR.find(o => (o.b.ready || 0) <= game.time && stockedSilo(o.b) && !busy.has(o.b.i));
    if (o && !truceInBlast(cmd.x, cmd.y, cmd.w, 'p' + ME)) shotsSent.push({ x: cmd.x, y: cmd.y, w: cmd.w, i: o.b.i, at: performance.now() });
  }
  return act(cmd);
}
// the answer to a click at (x, y): its missile is off, or (notFired) nothing was fired
function shotAnswered(x, y) {
  if (PID !== ME) return;
  const k = shotsSent.findIndex(q => q.x === x && q.y === y);
  if (k >= 0) shotsSent.splice(k, 1);
}
// msg: the message at the top; short: the words by the cross; space: x, y are out in space, not a tile
function notFired(x, y, msg, short, space) {
  if (msg) toast(msg);
  if (PID !== ME) return;
  shotAnswered(x, y);
  shotsMissed.push({ x: space ? x : x + 0.5, y: space ? y : y + 0.5, space: !!space, txt: `Not fired: ${short}`, at: performance.now() });
  if (shotsMissed.length > 12) shotsMissed.shift();
}
// all the silos in range (inR, as pickWeapon gives them) are reloading: when the next is ready, in a message's words and in a
// few. A silo short of power reloads slower, so that is said too.
function reloadWait(inR, kind) {
  const n = inR.length, b = inR.reduce((a, o) => (o.b.ready < a.ready ? o.b : a), inR[0].b), s = Math.max(1, Math.ceil(b.ready - game.time));
  const slow = b.rd > CFG.weapons[kind].reload * 1.1, name = CFG.buildings[AIMED[kind]].name.toLowerCase();
  return { s, short: `next silo ready in ${s} s`, line: `${n > 1 ? `All ${n} silos` : 'Silo'} reloading${slow ? ', short of power' : ''}: ${n > 1 ? 'next in ' : ''}${s} s`,
    msg: `Nothing fired: ${n > 1 ? `all ${n} ${name}s in range are` : `your ${name} is`} reloading. ${n > 1 ? 'The next is' : 'It is'} ready in ${s} s${slow ? ' (short of power, so slower than usual)' : ''}` };
}
// One target: a red bullseye that stands out on any ground, the same size on screen at every zoom (a little smaller far out), and
// close in the circle its blast covers. age: seconds since it was placed (it drops in); n: how many are on their way to that spot.
function drawTargetMark(sx, sy, z, { R = CFG.weapons.missile.radius, n = 1, age = 9, a = 1 } = {}) {
  const r = lerp(6, 10, zIn(z, LOD.near)) * (1 + 0.8 * Math.max(0, 1 - age / 0.18)), blast = R * z, ring = zIn(z, LOD.mid), a0 = ctx.globalAlpha;
  if (sx < -blast - 20 || sx > cw + blast + 20 || sy < -blast - 20 || sy > ch + blast + 20) return;
  ctx.globalAlpha = a0 * a; ctx.lineCap = 'round';
  if (ring > 0 && blast > r) { ctx.lineWidth = 1.5; ctx.strokeStyle = `rgba(255,90,70,${0.45 * ring})`; ctx.beginPath(); ctx.arc(sx, sy, blast, 0, Math.PI * 2); ctx.stroke(); }
  ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(sx + dx * r * 0.5, sy + dy * r * 0.5); ctx.lineTo(sx + dx * r * 1.5, sy + dy * r * 1.5); }
  ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(20,10,8,0.7)'; ctx.stroke();
  ctx.lineWidth = 2.2; ctx.strokeStyle = '#ff3b2a'; ctx.stroke();
  ctx.beginPath(); ctx.arc(sx, sy, Math.max(1.6, r * 0.2), 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
  ctx.lineCap = 'butt';
  if (n > 1) {
    const txt = String(n), bx = sx + r + 5, by = sy - r - 3;
    ctx.font = '700 12px system-ui, sans-serif'; const w = Math.max(18, ctx.measureText(txt).width + 10);
    ctx.fillStyle = '#e02424'; ctx.beginPath(); ctx.roundRect(bx - w / 2, by - 9, w, 18, 9); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, bx, by + 0.5);
    ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
  }
  ctx.globalAlpha = a0;
}
// Where your missiles are about to land: a target for every one, on its own spot, from the click until it lands or is shot
// down. Only missiles to the very same tile share one, with their number on it. Drawn over smoke, blasts and the names
// of countries (see render).
function drawMyTargets(z) {
  const spots = new Map(), now = performance.now();
  for (const m of game.missiles) {
    if (m.done || m.w !== 'missile' || shotPlayer(m) !== ME) continue;
    const k = m.x1 + ',' + m.y1, sp = spots.get(k), age = m.t * m.dur + lead;
    if (sp) { sp.n++; sp.age = Math.min(sp.age, age); } else spots.set(k, { x: m.x1, y: m.y1, n: 1, age, a: 1 });
  }
  for (let k = shotsSent.length - 1; k >= 0; k--) if (now - shotsSent[k].at > 4000) shotsSent.splice(k, 1);   // (no answer came)
  for (const q of shotsSent) {
    if (q.w === 'nuke') { ctx.globalAlpha = 0.6; drawHazardTarget(...toScreen(q.x + 0.5, q.y + 0.5), z, false); ctx.globalAlpha = 1; continue; }
    const k = (q.x + 0.5) + ',' + (q.y + 0.5), sp = spots.get(k);
    if (sp) sp.n++; else spots.set(k, { x: q.x + 0.5, y: q.y + 0.5, n: 1, age: (now - q.at) / 1000, a: 0.6 });
  }
  for (const sp of spots.values()) drawTargetMark(...toScreen(sp.x, sp.y), z, { R: missileR(sp.x, sp.y), n: sp.n, age: sp.age, a: sp.a });
}
// clicks that fired nothing: a grey cross on each spot for a moment, the last one saying why
function drawMissedShots() {
  const LIFE = 1800, now = performance.now();
  while (shotsMissed.length && now - shotsMissed[0].at > LIFE) shotsMissed.shift();
  shotsMissed.forEach((q, k) => {
    const [sx, sy] = (q.space ? toScreenRaw : toScreen)(q.x, q.y), a = Math.min(1, (LIFE - (now - q.at)) / 500), r = 7;
    ctx.globalAlpha = a; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx - r, sy - r); ctx.lineTo(sx + r, sy + r); ctx.moveTo(sx + r, sy - r); ctx.lineTo(sx - r, sy + r);
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(20,16,14,0.7)'; ctx.stroke();
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#d5d9e0'; ctx.stroke(); ctx.lineCap = 'butt';
    if (k === shotsMissed.length - 1) pill(sx, sy - 27, q.txt, { fg: '#ffb3a6', size: 12 });
    ctx.globalAlpha = 1;
  });
}
// F / K: start aiming that weapon, switch to it, or stop if you're already aiming it
const toggleAim = kind => setAiming(!(game.aiming && (game.aimKind || 'missile') === kind), kind);
const stockedSilo = b => !missingFor(shotCost(weaponOf(b), b.i), countryAt(b.i));
// of the loaded ones, the first that can pay for its shot; if none can, the first (it asks for supplies)
const preferStocked = loaded => loaded.find(o => stockedSilo(o.b)) || loaded[0];
// which of your weapons would fire at a spot: the lightest one in range that's loaded (and stocked, if one is)
function pickWeapon(tx, ty, kind) {
  const w = awayAt(tx, ty) || HOME;                // (a silo only reaches spots on its own world: the others' grid sits right below yours)
  const inR = silosOf(kind).filter(b => worldOf(b.i) === w).map(b => ({ b, Wp: weaponOf(b), d: tileDist(b.i, tx, ty) })).filter(o => o.d <= o.Wp.range)
    .sort((p, q) => p.Wp.range - q.Wp.range || p.d - q.d);
  return { inR, ready: preferStocked(inR.filter(o => (o.b.ready || 0) <= game.time)) };
}
// Air defense: a shot in the back half of its flight is knocked down by the other side's air defense, if one covers
// its target, is loaded and can pay. It bursts in the air and does nothing.
function tryIntercept(m) {
  if (CFG.weapons[m.w].noIntercept) return;
  const A = CFG.airDefense, shooter = shotPlayer(m), tx = Math.floor(m.x1), ty = Math.floor(m.y1), w = worldXY(tx, ty);
  for (const b of game.buildings) {
    if (b.type !== 'airdef' || (b.ready || 0) > game.time) continue;
    // a player's battery stops other players' shots (never its own player's, even if the launcher changed hands
    // while the shot was in the air)
    if (!owner[b.i] || owner[b.i] === shooter + 1) continue;
    if (worldOf(b.i) !== w || tileDist(b.i, tx, ty) > A.range) continue;
    const C = countryAt(b.i);
    if (!C || C.res.iron < A.cost.iron) continue;
    C.res.iron -= A.cost.iron; b.rd = A.reload / Math.max(0.25, C.sat); b.stops = (b.stops || 0) + 1;
    b.ready = game.time + b.rd;
    const f = flight(m, m.t), gx = f.x, gy = f.y;
    b.aim = [gx, gy]; b.fire = game.time;          // its launcher swings to face the shot
    const air = { s: f.s, H: f.H };                // how high up it was
    game.blasts.push({ x: gx, y: gy, t: 0, R: 0.4, life: 0.8, big: false, seed: (gx * 13 + gy * 7) | 0, air });
    game.tracers.push({ x0: b.i % W + 0.5, y0: ((b.i / W) | 0) + 0.5, x1: gx, y1: gy, air, t: 0 });
    const defending = owner[b.i] === ME + 1;
    floatText(gx, gy - 2.5, defending ? 'Intercepted' : 'Shot down', defending ? '#7bd389' : '#ff7a6b', false, [owner[b.i] - 1, shooter]);
    m.done = true;
    return;
  }
}
// Your mortars pick their own targets: the nearest weapon or defense of a player you're at war with (either of you
// has pushed into the other's land, and no truce since), then its settlements. They hold fire below the iron reserve.
function yourMortars() {
  const Wp = CFG.weapons.shell;
  let theirs = null;
  // the players at war with another player right now: anyone else's mortars have nothing to aim at, so they don't
  // look through every building on the map
  const fighting = new Set();
  for (const key in game.pwar) if (game.pwar[key]) for (const s of key.split('|')) fighting.add(+s.slice(1));
  for (const b of game.buildings) {
    if (b.type !== 'mortar' || !owner[b.i] || (b.ready || 0) > game.time) continue;
    if (!fighting.has(owner[b.i] - 1)) continue;
    const C = countryAt(b.i);
    if (!C || C.res.iron < shotCost(Wp, b.i).iron + CFG.mortarReserve) continue;
    theirs = theirs || game.buildings.filter(q => (isMilitary(q) || q.type === 'settlement') && !!owner[q.i]);   // (per player below)
    const bx = b.i % W, by = (b.i / W) | 0;
    let tgt = null, best = Infinity, city = null, bestC = Wp.range;
    for (const q of theirs) {
      if (owner[q.i] - 1 === C.player || !game.pwar[tkey('p' + C.player, 'p' + (owner[q.i] - 1))] || inTruce('p' + C.player, 'p' + (owner[q.i] - 1))) continue;   // a truce, or a player you're not at war with: hold fire
      if (!sameWorld(q.i, b.i)) continue;
      const d = tileDist(q.i, bx, by);
      const far = q.type === 'turret' ? Math.max(Wp.range, turretRange(q) + CFG.turret.mortarPast) : Wp.range;   // (a wide-ringed turret: from just outside its ring)
      if (d <= far && truceInBlast(...tileCenter(q.i), 'shell', 'p' + C.player)) continue;
      if (q.type === 'settlement') { if (d <= bestC) { bestC = d; city = q; } }
      else if (d <= far && d <= best) { best = d; tgt = q; }
    }
    tgt = tgt || city;
    if (!tgt) continue;
    C.res.iron -= shotCost(Wp, b.i).iron;
    b.rd = Wp.reload; b.ready = game.time + b.rd; b.shots = (b.shots || 0) + 1;
    launchShot(b, ...tileCenter(tgt.i), 'shell');
  }
}
// Gun turrets: each one guns down the soldiers of one enemy push at a time whose front (the ground it took in its last
// step) is within its range, paying a little iron per soldier. Yours shoot other players' pushes that have been
// taking your land. A truce holds their fire.
const turLv = b => CFG.turret.levels[Math.min(b.lvl || 0, CFG.turret.levels.length - 1)];
const turretRange = b => turLv(b).range;
// soldiers a second a turret of level L kills in a push of `n` soldiers: a share of them, and at least L.kills
const turretRate = (L, n) => Math.max(L.kills, L.pct * n);
// how a level's firepower reads on cards: "25% of an attack a second (at least 500)"
const turretPower = L => `${Math.round(L.pct * 100)}% of an attack a second (at least ${fmtNum(L.kills)})`;
// what a level does, in short: a Fortress turret stops everyone
const turretDoes = L => L.stops ? 'no troops get past' : turretPower(L);
// the nearest point of a push's front within R tiles of (bx, by), or null: what a turret there shoots at (a push's
// front can be long: aiming at its middle, a turret at one end seemed to fire across the map)
function frontNear(w, bx, by, R) {
  const on = worldXY(bx, by);
  let best = null, bd = R * R;
  if (w.hit) for (const i of w.hit) {
    const x = i % W + 0.5, y = ((i / W) | 0) + 0.5, d = (x - bx) ** 2 + (y - by) ** 2;
    if (d <= bd && worldOf(i) === on) { bd = d; best = [x, y]; }
  }
  if (!best && w.lx != null && (w.lx - bx) ** 2 + (w.ly - by) ** 2 <= bd && worldXY(w.lx, w.ly) === on) best = [w.lx, w.ly];
  return best;
}
function gunStep(dt) {
  const T = CFG.turret;
  for (const b of game.buildings) {
    if (b.type !== 'turret') continue;
    const bx = b.i % W + 0.5, by = ((b.i / W) | 0) + 0.5, L = turLv(b);
    if (!owner[b.i]) continue;
    const P = owner[b.i] - 1;
    let tgt = null, at = null;
    for (const w of game.pushes) {
      if (w.done || w.budget <= 0) continue;
      const wp = liveCountry(w.country)?.player;
      if (wp == null) continue;
      if (wp === P || !(w.vs && w.vs.includes(P)) || inTruce('p' + wp, 'p' + P)) continue;
      if ((at = frontNear(w, bx, by, L.range))) { tgt = w; break; }
    }
    if (!tgt) continue;
    const C = countryAt(b.i), per = L.iron ?? T.iron;
    if (!C || C.res.iron < (L.stops ? L.ironSec * dt : 0.01)) continue;
    // (short of iron for all it could hit, it shoots as many as it can pay for)
    const kill = Math.min(tgt.budget, turretRate(L, tgt.budget) * dt, L.stops ? Infinity : C.res.iron / per);
    C.res.iron = Math.max(0, C.res.iron - (L.stops ? L.ironSec * dt : kill * per)); b.killed = (b.killed || 0) + kill;
    tgt.budget -= kill;
    // one number a second: the soldiers this turret shot in that second
    if (b.fire == null || game.time - b.fire > 0.5) { b.acc = 0; b.accT = game.time; }   // (a new burst starts its own count)
    b.fire = game.time; b.aim = at;
    b.acc = (b.acc || 0) + kill;
    if (game.time - (b.accT ?? game.time) >= 1 - 1e-6 || tgt.budget <= 0) {
      if (b.acc >= 1) floatText(at[0], at[1] - 1.2, `-${Math.round(b.acc)}`, '#7bd389', false, [P, liveCountry(tgt.country)?.player]);
      b.acc = 0; b.accT = game.time;
    }
  }
}
// ground within reach of a turret of the side that holds tile i: attackers take `slow` x as long to take it, the
// strongest turret in reach counting (0: no turret slows it). Only a turret that is shooting slows them: one that
// fired within the last CFG.turret.hold seconds. One out of iron, at peace or with no attack in reach doesn't.
// (guns = the turrets, gathered once per step)
const turretsNow = () => game.buildings.filter(b => b.type === 'turret');
function underGuns(i, guns) {
  const side = owner[i];
  if (!side) return 0;
  const x = i % W + 0.5, y = ((i / W) | 0) + 0.5;
  let slow = 0;
  for (const b of guns) {
    if (owner[b.i] !== side || b.fire == null || game.time - b.fire > CFG.turret.hold || !sameWorld(b.i, i)) continue;
    const L = turLv(b), R = L.range;
    if (L.slow > slow && (b.i % W + 0.5 - x) ** 2 + (((b.i / W) | 0) + 0.5 - y) ** 2 <= R * R) slow = L.slow;
  }
  return slow;
}
// a Fortress turret with iron: no one takes its owner's land in its reach (pushes, settlers, land cut off). The turret
// that holds tile i that way, or null. (forts = those turrets, gathered once: fortsNow)
const fortsNow = () => game.buildings.filter(b => b.type === 'turret' && turLv(b).stops && owner[b.i] && (countryAt(b.i)?.res.iron || 0) >= 1);
function fortHolds(i, forts = fortsNow()) {
  const side = owner[i];
  if (!side || !forts.length) return null;
  const x = i % W, y = (i / W) | 0;
  for (const b of forts) if (owner[b.i] === side && sameWorld(b.i, i) && (b.i % W - x) ** 2 + (((b.i / W) | 0) - y) ** 2 <= turretRange(b) ** 2) return b;
  return null;
}
// raise a gun turret one level, paid by its country (iron, and uranium for a fortress)
function upgradeTurret(b) {
  const c = countryAt(b.i), lv = b.lvl || 0, nx = CFG.turret.levels[lv + 1];
  if (!c || b.type !== 'turret') return;
  if (!nx) return toast(`A ${turLv(b).name.toLowerCase()} is as strong as a turret gets`);
  if (peakOf(PID) < nx.unlock) return toast(`${nx.name}s unlock at ${fmtNum(nx.unlock)} people`);
  if (missingFor(nx.cost, c)) return askFor(c, nx.cost, `${nx.name} upgrade`, tileCenter(b.i));
  for (const [r, n] of Object.entries(nx.cost)) c.res[r] -= n;
  noteSpend(c, nx.cost);
  b.lvl = lv + 1; b.bump = game.time;
  const [x, y] = tileCenter(b.i);
  ringBurst(x, y, nx.range, '#f2c14e');
  floatText(x, y - 2, `Now a ${nx.name}: ${turretDoes(nx)}, ${nx.range} tiles`, '#f2c14e');
}
// who fired a shot: its launcher's player when it went up (kept even if the launcher's tile is lost).
// (Shots saved before this was kept fall back to whoever owns the launch tile.)
const shotPlayer = m => m.player ?? (owner[idx(Math.floor(m.x0), Math.floor(m.y0))] - 1);
function launchShot(b, x1, y1, w) {
  const Wp = CFG.weapons[w], [x0, y0] = tileCenter(b.i);
  b.aim = [x1, y1]; b.fire = game.time;            // a mortar's tube swings to face it (drawDefence)
  game.missiles.push({ x0, y0, x1, y1, t: 0, dur: Math.max(Wp.minDur || 0.6, Math.hypot(x1 - x0, y1 - y0) / Wp.speed), w, player: owner[b.i] - 1 });
  // the launch kicks up smoke round the launcher: a big billow under a missile, a puff from a mortar's tube
  const big = isRocketShot(w), n = big ? (w === 'nuke' ? 24 : 12) : 4, seed = (x0 * 31 + y0 * 17 + game.time * 7) | 0;
  for (let j = 0; j < n; j++) {
    const a = hash2(seed, j, 71) * Math.PI * 2, v = (big ? 0.9 : 0.5) * (0.4 + hash2(seed, j, 72));
    addSmoke(x0, y0, 0, 0, big, { vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, life: big ? 3 : 1.4, size: big ? 1.8 : 1, rise: big ? 4 : 6 });
  }
}
// Where a shot is `t` (0..1) of the way through its flight: the spot on the ground under it (x, y), how far up its arc
// it is (s: 0 on the ground, 1 at the top) and how high the top is (H, in tiles).
// A mortar shell is lobbed: steady across the ground, up and down a parabola. A missile climbs straight up out of its
// silo, slowly at first, turns over at the top, then dives onto its target, fastest at the end.
function flight(m, t) {
  const Wp = CFG.weapons[m.w], dist = Math.hypot(m.x1 - m.x0, m.y1 - m.y0);
  let p = t, s = 4 * t * (1 - t);
  if (isRocketShot(m.w)) {
    const u = Math.pow(t, 1.5), v = 1 - u;          // a cubic curve: up from the silo, over, then steeply down
    p = 3 * v * u * u * 0.75 + 3 * v * v * u * 0.02 + u * u * u;
    s = 3 * v * u * (v + u) * 1.25 / 0.9375;
  }
  return { x: lerp(m.x0, m.x1, p), y: lerp(m.y0, m.y1, p), s, H: Math.max(isRocketShot(m.w) ? 6 : 3, dist * Wp.arc) };
}
// Smoke: puffs left in the air along a shot's flight, kicked up by a launch, and hanging over a blast.
// They sit where they were left (drifting by vx, vy tiles a second and rising `rise` px a second), grow and fade.
function addSmoke(x, y, s, H, big, o = {}) {
  if (game.smoke.length > 900) return;
  game.smoke.push({ x, y, s, H, big, t: 0, life: o.life || (big ? 2.2 : 0.9), size: o.size || 1, vx: o.vx || 0, vy: o.vy || 0,
    rise: o.rise || 3, hot: o.hot || 0, dark: o.dark || 0, seed: Math.random() * 6.283 });
}
function fireMissile(tx, ty, kind = 'missile') {
  if (!AIMED[kind]) return;
  tx = Math.floor(+tx); ty = Math.floor(+ty);
  if (!inb(tx, ty)) return;
  const partner = truceInBlast(tx, ty, kind, 'p' + PID);
  if (partner) return notFired(tx, ty, `You have a truce with ${sideName(partner)}: break it first to attack`, 'truce');
  const { inR, ready } = pickWeapon(tx, ty, kind);
  if (!inR.length && awayAt(tx, ty)) return fireIntoSpace(tx, ty, kind, [tx, ty]);   // (from your world: out through a launch window)
  if (!inR.length) return notFired(tx, ty, `Out of range: ${CFG.buildings[AIMED[kind]].name.toLowerCase()}s reach ${CFG.weapons[kind].range} tiles`, 'out of range');
  if (!ready) { const q = reloadWait(inR, kind); return notFired(tx, ty, q.msg, q.short); }
  const s = ready.b, Wp = ready.Wp, C = countryAt(s.i), price = shotCost(Wp, s.i), miss = missingFor(price, C);
  if (miss) { notFired(tx, ty, '', `not enough ${miss}`); return askFor(C, price, Wp.name.toLowerCase(), tileCenter(s.i)); }   // trains and ships bring it in, storage room or not
  for (const [r, n] of Object.entries(price)) C.res[r] -= n;
  // a powered weapon reloads slower when its country is short of power
  s.rd = Wp.reload / (CFG.buildings[s.type].use ? Math.max(0.25, C.sat) : 1);
  s.ready = game.time + s.rd; s.shots = (s.shots || 0) + 1;
  launchShot(s, tx + 0.5, ty + 0.5, CFG.buildings[s.type].weapon);
  shotAnswered(tx, ty);
}
// Demolish one of your own buildings (hold right-click on it): it just breaks, nothing comes back
function demolish(b) {
  const x = b.i % W + 0.5, y = ((b.i / W) | 0) + 0.5, name = CFG.buildings[b.type].name;
  removeBuilding(b.i);
  recomputeBuildings();                            // a city gone: less housing (its people crowd out), a cabin gone: no more wood
  game.blasts.push({ x, y, t: 0, R: 1.1, life: 0.8, big: false, seed: (x * 31 + y * 17) | 0 });
  floatText(x, y - 0.6, `${name} demolished`, '#ff9a8a');
  if (PID === ME && inspected === b) inspect(null);
}
function removeBuilding(i) {
  const b = buildingAt(i);
  if (!b) return;
  building[i] = 0;
  game.buildings.splice(game.buildings.indexOf(b), 1);
  for (const arr of [game.stations, game.ports, game.selection]) { const k = arr.indexOf(i); if (k >= 0) arr.splice(k, 1); }
  // a rail line or sea lane that loses one end goes back to being a road: a new station (port) built near
  // the lost one, in the same country, lays it again along the same way to the end that still stands
  const C = countryAt(i);
  for (const L of game.links) if ((L.a === i || L.b === i) && (L.kind === 'rail' || L.kind === 'sea') && C) {
    const keep = L.a === i ? L.b : L.a;
    if (keep !== i && building[keep]) game.routes.push({ kind: L.kind === 'rail' ? 'truck' : 'boat', home: keep, colony: C.id, path: L.a === i ? [...L.path].reverse() : [...L.path] });
  }
  game.links = game.links.filter(L => L.a !== i && L.b !== i);
}
const everyone = () => game.countries.reduce((a, c) => a + (c.alive ? c.people : 0), 0);
// A city that is captured loses whoever still lives there (taking its land meant fighting them all first): they come
// off its old owner's total, and it starts empty for its new owner, whose people move in as it has room.
function loseSettlement(i) {
  const b = buildingAt(i);
  if (!b || (b.type !== 'settlement' && b.type !== 'ruin')) return;
  plunderAt(b);                                    // its share of the loser's goods goes with it
  if (b.type === 'ruin') return;                   // (ruins: the winner brings them back, see stepRuins)
  hurtCity(b, b.pop || 0);
  b.pop = 0; b.up = cityLevel(b);                  // it keeps its level
}
// What one blast sets off (a nuked fusion plant, a warship it destroys) goes off after it, in order: see later().
let boomQ = null;
const later = fn => (boomQ ? boomQ.push(fn) : fn());
function explode(x, y, m) {
  const was = boomQ; boomQ = [];
  try { explodeOnce(x, y, m); } finally { const q = boomQ; boomQ = was; for (const fn of q) fn(); }
}
// A missile's blast is the same wherever it lands (WEAPONS.missile.radius, the circle you aim with): every weapon and other
// building in it is destroyed, every city damaged. Only a city whose picture is wider than that (on its tile or right next
// to it) makes it wider: the picture and a tile more. Worked out from the map as it is, so every screen agrees.
const NEAR8 = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
function missileR(x, y) {
  const cx = Math.floor(x), cy = Math.floor(y), R = CFG.weapons.missile.radius;
  for (const [dx, dy] of NEAR8) {
    if (!inb(cx + dx, cy + dy) || building[idx(cx + dx, cy + dy)] !== BLD_CODE.settlement) continue;
    const b = buildingAt(idx(cx + dx, cy + dy));
    if (b) return Math.max(R, citySpriteSize(b, settlementLevel(b), 1) / 2 + 1);
  }
  return R;
}
const blastR = (w, x, y) => w === 'missile' ? missileR(x, y) : CFG.weapons[w].radius;
// The big buildings stand on one tile but are drawn far wider: where building `type` on tile i stands as drawn, a list of boxes
// [left, top, right, bottom] in tiles (as nukeGeom, fusionGeom and drawDock place them), empty for one about as big as its tile.
// Part of the rules: worked out from the map alone, never from the screen.
function bigBoxes(type, i) {
  const [x, y] = tileCenter(i), p = NUKE.px;
  if (type === 'nuclear' && !drySide(i)) {         // set back from its shore
    const S = seaFrom(i), gap = 0.7 + 0.9 * Math.max(0, -S.vy), flip = S.vx < -0.2 ? -1 : 1, bx = x - S.vx * gap - 38 * flip * p, by = y - S.vy * gap - 4 * p;
    const crate = bx - 67 * flip * p;              // (the steel crate beside it, on the side away from the sea: lower than the rest)
    return [[bx - 48 * p, by - 62 * p, bx + 48 * p, by + 8 * p], [crate - 17 * p, by - 24 * p, crate + 17 * p, by + 8 * p]];
  }
  if (type === 'nuclear') { const q = p * NUKE.dry; return [[x - 34 * q, y - 72 * q, x + 34 * q, y + 14 * q]]; }
  if (type === 'fusion') return [[x - 56 * p, y - 75 * p, x + 56 * p, y + 13 * p]];
  if (type === 'dock') { const d = CFG.warship.size / WARSHIP.LEN; return [[x - 57 * d, y - 34 * d, x + 57 * d, y + 25 * d]]; }
  const h = (type === 'charcoal' || type === 'extractor') && ITEMS[type].size * 0.42;
  return h ? [[x - h, y - h, x + h, y + h]] : [];
}
const BIG_CODES = new Set(['nuclear', 'fusion', 'dock', 'charcoal', 'extractor'].map(t => BLD_CODE[t]));
const BIG_REACH = 8;                               // no big building is drawn further than this many tiles from its own
// The tiles a blast covers; for a missile, also the tile of every big building it touches anywhere on its picture. The truce check at launch uses the same footprint as the impact, so aiming just
// outside a truce partner's border can't hit their land. (Shots already in the air still land.) Only on the world it hit.
function* blastTiles(cx, cy, Wp, R = Wp.radius) {
  const reach = Wp.wipe ? blastReach(R, Wp.shape) : Math.ceil(R), w = worldXY(cx, cy);
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
    if (!inb(cx + dx, cy + dy) || worldOf(idx(cx + dx, cy + dy)) !== w) continue;
    if (Wp.wipe ? inBlast(cx, cy, R, dx, dy, Wp.shape) : dx * dx + dy * dy <= R * R + 0.5) yield idx(cx + dx, cy + dy);
  }
  if (Wp !== CFG.weapons.missile) return;
  const far = reach + BIG_REACH, x = cx + 0.5, y = cy + 0.5;
  for (let dy = -far; dy <= far; dy++) for (let dx = -far; dx <= far; dx++) {
    if (dx * dx + dy * dy <= R * R + 0.5 || !inb(cx + dx, cy + dy)) continue;
    const i = idx(cx + dx, cy + dy);
    if (!BIG_CODES.has(building[i]) || worldOf(i) !== w) continue;
    const touches = B => Math.hypot(Math.max(B[0] - x, 0, x - B[2]), Math.max(B[1] - y, 0, y - B[3])) <= R;
    if (bigBoxes(buildingAt(i).type, i).some(touches)) yield i;
  }
}
// a side (other than `side` itself) that `side` has a truce with, with land in the blast of weapon w at x, y (or null)
function truceInBlast(x, y, w, side) {
  if (!game.truces.length) return null;
  for (const i of blastTiles(Math.floor(x), Math.floor(y), CFG.weapons[w], blastR(w, x, y))) {
    const holder = rivalAt(i, -1);                 // every player's land, this screen's too
    if (holder && holder !== side && inTruce(side, holder)) return holder;
  }
  return null;
}
function explodeOnce(x, y, m) {
  const Wp = CFG.weapons[m.w], R = blastR(m.w, x, y), cx = Math.floor(x), cy = Math.floor(y), on = worldXY(x, y), before = everyone();
  let wrecked = 0, damaged = 0, citiesGone = 0, walls = 0;
  const yours = blastWatch(x, y, m, Wp, R);        // (for the alert on your screen only)
  const wall = m.w === 'missile' ? missileHitsWall(x, y, m) : null;
  for (const i of blastTiles(cx, cy, Wp, R)) {
    if (wallAt[i] && Wp.wipe) { wallOff(i); walls++; }   // (only missiles and nuclear blasts hurt a wall: see walls.js)
    if (building[i] && Wp.wipe) {                  // a nuclear bomb: everything here is gone, cities and their people too
      const b = buildingAt(i);
      if (b.type === 'settlement') {               // its share of its country's goods burns with it (no ruins to hold them)
        const c = countryAt(i), lost = c ? razeGoods(b, c, true) : [];
        if (c && lost.length) tell(c.player, `A nuclear bomb burned ${lost.join(', ')} with a ${cityName(b)} in ${c.full}`, { alert: true, at: tileCenter(i) });
        hurtCity(b, b.pop || 0); citiesGone++;
      } else wrecked++;
      if (isPlant(b)) plantGoesUp(i, `A ${plantWord(b)} caught in it went up in a`, m);
      if (b.type === 'charcoal') coalGoesUp(i);
      removeBuilding(i);
    } else if (building[i]) {
      const b = buildingAt(i);
      if (isPlant(b) && m.w === 'missile') {      // a missile in a fusion plant's lasers (or a nuclear plant's reactor): it goes up
        plantGoesUp(i, `A missile hit a ${plantWord(b)}: it went up in a`, m);
        removeBuilding(i); wrecked++;
      } else if (b.type === 'settlement') {        // it loses hit points and people; at 0% it lies in ruins
        if (damageCity(b, Wp.kill, cityHitShare(b, Wp)) < 0) { razeCity(b, m); citiesGone++; }
      } else if (b.type === 'ruin') { /* nothing left to break: only a nuclear bomb clears ruins away */ }
      else {
        b.dmg = (b.dmg || 0) + (Wp.weaponHits && isMilitary(b) ? Math.max(Wp.damage, Math.ceil(hpOf(b) / Wp.weaponHits)) : Wp.damage);
        b.hitFx = game.time;                       // it shudders where it stands
        if (b.dmg >= hpOf(b)) {
          if (isPlant(b)) plantGoesUp(i, `A ${plantWord(b)} was shelled to pieces: it went up in a`, m);
          if (b.type === 'charcoal') coalGoesUp(i);
          removeBuilding(i); wrecked++;
        } else damaged++;
      }
    }
  }
  // a warship over the world (landed, flying low, or passing on autopilot) caught in it: a nuke or fusion blast destroys it, a missile damages it
  let caught = 0;
  for (const f of game.flights) {
    if (on !== HOME || !f.ship || f.done || (f.over !== FLY_HOME && !(f.trip && !f.over)) || Math.hypot(f.x - x, f.y - y) > R + 1) continue;
    caught++;
    if (Wp.wipe) later(() => shipDies(f, m.w === 'fusion' ? 'was caught in a fusion blast' : m.w === 'meltdown' ? 'was caught in a nuclear blast' : 'was hit by a nuclear bomb'));
    else if (m.w === 'missile') shipHit(f, 'missile', shotPlayer(m));
  }
  let lost = 0;                                    // expeditions caught in the blast are gone
  for (const e of game.expeditions) {
    if (e.done || worldXY(e.x, e.y) !== on || (Wp.wipe ? !inBlast(cx, cy, R, Math.floor(e.x) - cx, Math.floor(e.y) - cy, Wp.shape) : Math.hypot(e.x - x, e.y - y) > R + 0.8)) continue;
    e.done = true; lost += Math.floor(e.n);
    tell(e.player ?? 0, 'Your expedition was caught in the blast.', { alert: true, at: [e.x, e.y] });
  }
  if (Wp.wipe) {                                   // soldiers caught in it: an attack whose front is in the blast is wiped out
    for (const w of game.pushes) {
      if (w.done || w.lx == null || worldXY(w.lx, w.ly) !== on || !inBlast(cx, cy, R, Math.floor(w.lx) - cx, Math.floor(w.ly) - cy, Wp.shape)) continue;
      lost += Math.floor(w.budget || 0); w.budget = 0; w.done = true;
    }
  }
  recomputeBuildings();                            // lost settlements: their people are gone
  const waste = Wp.wipe ? falloutLand(cx, cy, R, Wp.shape) : null;   // a nuclear bomb: the land is no one's, and scarred for good
  const killed = Math.round(before - everyone()) + lost;
  if (yours) yours(wall);
  if (Wp.wipe) {
    nukeBlast(x, y, R, m.w === 'fusion');
    const parts = [`${fmtNum(killed)} killed`];
    if (citiesGone) parts.push(`${citiesGone} cit${citiesGone === 1 ? 'y' : 'ies'} wiped out`);
    if (wrecked) parts.push(`${wrecked} building${wrecked === 1 ? '' : 's'} destroyed`);
    if (walls) parts.push(`${walls} tile${walls === 1 ? '' : 's'} of wall gone`);
    if (waste.taken) parts.push(`${fmtNum(waste.taken)} tiles of land lost`);
    if (waste.deps) parts.push(`${waste.deps} resource tile${waste.deps === 1 ? '' : 's'} destroyed`);
    floatText(x, y - R - 2, parts.join(' · '), '#ffd36b');
    if (m.w === 'fusion') asPlayer(SYS, () => toast(`${m.lead ? m.lead + ' ' : ''}FUSION BLAST: ${parts.join(', ')}.`, { list: true, at: [x, y] }));
    else if (m.w === 'meltdown') asPlayer(SYS, () => toast(`${m.lead ? m.lead + ' ' : ''}NUCLEAR BLAST: ${parts.join(', ')}.`, { list: true, at: [x, y] }));
    else if (!caught) toast(`Nuclear blast: ${parts.join(', ')}.`, { list: true, at: [x, y] });   // (a warship caught in it: its fusion blast says it all)
    return;
  }
  const big = m.w === 'missile';
  game.blasts.push({ x, y, t: 0, R, life: big ? 3 : 1.2, big, boom: big, seed: (x * 31 + y * 17) | 0, debris: true });
  game.scorch.push({ x, y, R, t: 0 });
  // dark smoke that hangs over the crater and climbs slowly after the fire is out
  for (let j = 0; j < (big ? 18 : 5); j++) {
    const a = Math.random() * Math.PI * 2, d = Math.random() * R * 0.7;
    addSmoke(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7, 0, 0, big,
      { life: (big ? 4.5 : 2.6) * (0.7 + Math.random() * 0.5), size: big ? 2.6 : 1.5, rise: big ? 6 + Math.random() * 11 : 6, dark: 1,
        vx: Math.cos(a) * 0.25, vy: Math.sin(a) * 0.15 });
  }
  const parts = [];
  if (killed) parts.push(`${killed} killed`);
  if (citiesGone) parts.push(`${citiesGone} cit${citiesGone === 1 ? 'y' : 'ies'} in ruins`);
  if (wrecked) parts.push(`${wrecked} building${wrecked === 1 ? '' : 's'} destroyed`);
  if (damaged) parts.push(`${damaged} damaged`);
  if (wall) parts.push(wall.left ? `Wall: ${missilesWord(wall.left)} on this spot` : `Wall broken: a gap ${wall.gone} tile${wall.gone === 1 ? '' : 's'} wide`);
  if (parts.length) floatText(x, y - R - 1.5, parts.join(' · '), '#ff7a6b');
}

// who: the player(s) it's about, for what happens in the step on its own (a city levelling up, a rocket ready):
// it shows only on their screen. A player's own action (PID) shows on that player's screen only, like a toast.
const aboutMe = who => (Array.isArray(who) ? who : [who]).includes(ME);
function floatText(x, y, text, color, space = false, who) {
  if (PID !== ME && PID !== SYS) return;           // another player's (or AI player's) action: their screen, not yours
  if (who !== undefined && !aboutMe(who)) return;
  game.floats.push({ x, y, text, color, t: 0, space });
  // the news among them (not the hit numbers) also goes in the Messages tab, quietly: it's about your own places
  if ((who !== undefined || PID === ME) && FLOAT_NEWS.test(text)) logMsg(text, 'info', { at: space ? null : [x, y] });
}
const FLOAT_NEWS = /^(Now |Rocket |Supply rocket|Supply shuttle|Warship .* (built|fuelled)$|.* in ruins$|.* rebuilt$|\+\d+ capacity|Joined the|Rail along|Shipping lane|Bridge:|.* demolished$|Defenders gone)/;
const floatSpace = (x, y, text, color, who) => floatText(x, y, text, color, true, who);   // over a rocket or station
// A nuclear blast, drawing only: a huge fireball and shockwave, a white flash over the whole screen, a mushroom
// cloud of smoke climbing out of it, and a scorched, glowing crater that fades slowly (see drawFallout).
function nukeBlast(x, y, R, fusion) {
  game.blasts.push({ x, y, t: 0, R, life: 3.5, big: true, nuke: true, fusion: !!fusion, seed: (x * 31 + y * 17) | 0, debris: true });
  game.blasts.push({ x, y, t: 0, R: R * 0.55, life: 2.2, big: true, seed: (x * 13 + y * 7) | 0 });
  game.fallout = game.fallout || [];             // (the blast's ragged shape is painted on the ground: no round mark over it,
  game.fallout.push({ x, y, R, t: 0, glow: 0.5, clean: !!fusion });   // (clean: a fusion blast's, no green glow)   //  and the green glow is kept to its solid middle; the mushroom cloud stays full size)
  if (!fusion) game.flash = Math.max(game.flash || 0, 1);   // (a fusion blast flashes blue-white instead: drawNovas)
  // (the mushroom cloud, its dust skirt and shockwave are drawn from game.fallout: see drawMushroom)
}

// A missile going off, drawing only (every bit placed by its seed: the same on every screen). Under the fireball: the crater
// glowing red hot, and a skirt of dust rolling out over the ground. `r`: the blast on the screen, `secs`: since it hit.
const easeOut3 = u => 1 - (1 - clamp(u, 0, 1)) ** 3;
function missileBlastUnder(b, sx, sy, r, secs) {
  const hot = 0.6 * Math.max(0, 1 - secs / 2.9) ** 1.5, g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
  g.addColorStop(0, `rgba(255,150,50,${hot})`); g.addColorStop(0.5, `rgba(230,70,20,${hot * 0.7})`); g.addColorStop(1, 'rgba(160,30,10,0)');
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(sx, sy, r, r * 0.75, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  const u = secs / 1.5;
  if (u < 1) for (let j = 0; j < 16; j++) {
    const a = (j + hash2(b.seed, j, 91) * 0.7) / 16 * Math.PI * 2, d = r * (0.4 + 1.7 * easeOut3(u)) * (0.85 + hash2(b.seed, j, 92) * 0.3), sh = hash2(b.seed, j, 93) * 24 | 0;
    ctx.beginPath(); ctx.arc(sx + Math.cos(a) * d, sy + Math.sin(a) * d * 0.7 - r * 0.12 * u, r * (0.16 + 0.26 * u), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${142 + sh},${122 + sh},${98 + sh},${0.4 * (1 - u)})`; ctx.fill();
  }
}
// Over it: fireballs bursting one after another and rolling upward, burning wreckage thrown out in arcs with fire and smoke
// behind it, embers drifting up, and first of all a hard white flash with a star in it.
function missileBlastOver(b, sx, sy, r, secs, z) {
  const H = (j, k) => hash2(b.seed, j, k), T2 = Math.PI * 2;
  for (let j = 0; j < 10; j++) {
    const u = (secs - (j ? H(j, 94) * 0.35 : 0)) / (0.55 + H(j, 95) * 0.4);
    if (u <= 0 || u >= 1) continue;
    const a = H(j, 96) * T2, d = j ? r * (0.25 + 0.65 * H(j, 97)) * easeOut3(u) : 0, k = r * (j ? 0.3 + 0.3 * H(j, 98) : 0.8) * (0.35 + 0.65 * easeOut3(u * 1.4));
    const x = sx + Math.cos(a) * d, y = sy + Math.sin(a) * d * 0.7 - r * (0.25 + 0.9 * H(j, 99)) * u, f = (1 - u) ** 0.8, g = ctx.createRadialGradient(x, y - k * 0.15, 0, x, y, k);
    g.addColorStop(0, `rgba(255,${250 - 90 * u | 0},${215 - 170 * u | 0},${f})`); g.addColorStop(0.4, `rgba(255,${175 - 80 * u | 0},45,${0.95 * f})`);
    g.addColorStop(0.75, `rgba(${215 - 90 * u | 0},${75 - 40 * u | 0},22,${0.75 * f})`); g.addColorStop(1, 'rgba(60,20,12,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, k, 0, T2); ctx.fill();
  }
  ctx.lineCap = 'round';
  for (let j = 0; j < 11; j++) {
    const T = 0.7 + H(j, 101) * 0.8, e = secs / T;
    if (e >= 1.25) continue;                       // (its trail hangs on a moment after it lands)
    const a = (j + H(j, 102)) / 11 * T2, far = r * (1.3 + 1.5 * H(j, 103)), up = r * (0.7 + 1.1 * H(j, 104));
    const at = q => [sx + Math.cos(a) * far * q, sy + Math.sin(a) * far * 0.7 * q - up * 4 * q * (1 - q)];
    for (let n = 5; n > 0; n--) {
      const q1 = Math.min(1, e - (n - 1) * 0.055), q0 = Math.max(0, e - n * 0.055), f = 1 - n / 6;
      if (q0 >= q1) continue;
      ctx.beginPath(); ctx.moveTo(...at(q0)); ctx.lineTo(...at(q1));
      ctx.strokeStyle = n > 3 ? `rgba(70,64,60,${0.5 * f + 0.15})` : `rgba(255,${100 + 45 * (3 - n)},40,${0.9 * f})`; ctx.lineWidth = Math.max(1.2, r * 0.07 * (0.5 + f)); ctx.stroke();
    }
    if (e < 1) { const [x, y] = at(e); ctx.beginPath(); ctx.arc(x, y, Math.max(1.3, r * 0.045), 0, T2); ctx.fillStyle = '#ffe9a8'; ctx.fill(); }
  }
  ctx.lineCap = 'butt';
  const px = Math.max(1.5, z * 0.08);
  for (let j = 0; j < 18; j++) {
    const u = (secs - 0.25 - H(j, 105) * 0.7) / (0.9 + H(j, 106) * 1.1);
    if (u <= 0 || u >= 1) continue;
    const a = H(j, 107) * T2, d = r * (0.15 + 0.9 * H(j, 108)), x = sx + Math.cos(a) * d + Math.sin(secs * 3 + j) * r * 0.1, y = sy + Math.sin(a) * d * 0.6 - r * (0.8 + 1.4 * H(j, 109)) * u;
    ctx.fillStyle = `rgba(255,${130 + 90 * H(j, 110) | 0},60,${(1 - u) * (0.65 + 0.35 * Math.sin(secs * 17 + j * 2))})`; ctx.fillRect(x - px / 2, y - px / 2, px, px);
  }
  const f = 1 - secs / 0.2;
  if (f <= 0) return;
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 1.9);
  g.addColorStop(0, `rgba(255,255,245,${f})`); g.addColorStop(0.4, `rgba(255,232,180,${0.7 * f})`); g.addColorStop(1, 'rgba(255,170,80,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, r * 1.9, 0, T2); ctx.fill();
  if (!calmScreen) {
    ctx.fillStyle = `rgba(255,250,230,${0.9 * f})`;
    for (let k = 0; k < 8; k++) {
      const a = H(0, 111) + k * Math.PI / 4, len = r * (k % 2 ? 1.6 : 3) * (0.6 + 0.4 * f), w = r * 0.07 * f, c = Math.cos(a), s = Math.sin(a);
      ctx.beginPath(); ctx.moveTo(sx - s * w, sy + c * w); ctx.lineTo(sx + c * len, sy + s * len); ctx.lineTo(sx + s * w, sy - c * w); ctx.closePath(); ctx.fill();
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}

const WEAPON_RING = { shell: 'rgba(255,170,70,0.9)', missile: 'rgba(255,122,107,0.85)', nuke: 'rgba(255,211,107,0.9)' };
function drawMissiles(z) {
  // burnt ground where something landed, fading over time
  for (const sc of game.scorch) {
    const [sx, sy] = toScreen(sc.x, sc.y), r = Math.max(5, sc.R * z * 0.95);
    if (sc.light != null) {                        // a laser's weaker burn: browned, heat-tinted ground, not a crater
      if (sx < -r || sy < -r || sx > cw + r || sy > ch + r) continue;
      const a = Math.min(1, (1 - sc.t) * 1.6), hot = Math.max(0, 1 - sc.t * 15);   // (glows red for its first few seconds)
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${Math.round(60 + 140 * hot)},${Math.round(38 + 10 * hot)},24,${(0.1 + 0.22 * sc.light) * a})`; ctx.fill();
      continue;
    }
    if (FX.scorch) {                               // a crater with soot streaks, each one turned its own way
      drawFx(FX.scorch, 0, sx, sy, r * 2.4, 0.5, hash2(Math.floor(sc.x * 7), Math.floor(sc.y * 7), 66) * 6.283, 0.9 * Math.min(1, (1 - sc.t) * 1.6));
      continue;
    }
    ctx.beginPath(); ctx.ellipse(sx, sy, r, r * 0.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(22,18,16,${0.42 * (1 - sc.t)})`; ctx.fill();
  }
  // a nuclear crater: blackened ground with a sickly green glow (a fusion blast's: blackened only) that pulses and fades over two minutes
  for (const f of game.fallout || []) {
    const [sx, sy] = toScreen(f.x, f.y), r = Math.max(10, f.R * (f.glow || 1) * z);
    if (sx < -r || sy < -r || sx > cw + r || sy > ch + r) continue;
    const a = (1 - f.t) * (0.75 + 0.25 * Math.sin(game.time * 2.2));
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    g.addColorStop(0, `rgba(20,16,12,${0.75 * (1 - f.t)})`); g.addColorStop(0.55, `rgba(40,50,24,${0.55 * (1 - f.t)})`);
    if (f.clean) g.addColorStop(1, 'rgba(40,34,28,0)');   // a fusion blast's: soot only, no green
    else { g.addColorStop(0.85, `rgba(140,230,80,${0.28 * a})`); g.addColorStop(1, 'rgba(140,230,80,0)'); }
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(sx, sy, r, r * 0.85, 0, 0, Math.PI * 2); ctx.fill();
  }
  // reload bars under every weapon that's reloading (yours and theirs)
  if (z >= LOD.near) for (const b of game.buildings) {   // a damaged city (or one under attack): its hit points
    if (b.type !== 'settlement' || !(b.harm > 0.005 || underFire(b))) continue;
    const [sx, sy] = toScreen(...tileCenter(b.i)), w = Math.max(36, z * 2.4), f = cityHp(b), up = Math.max(18, z * 2.6) + 15;   // (just over its name tag)
    ctx.fillStyle = 'rgba(20,26,37,0.9)'; ctx.fillRect(sx - w / 2 - 1, sy - up - 1, w + 2, 7);
    ctx.fillStyle = '#5a2320'; ctx.fillRect(sx - w / 2, sy - up, w, 5);
    ctx.fillStyle = f > 0.5 ? '#7bd389' : f > 0.2 ? '#f2c14e' : '#ff7a6b'; ctx.fillRect(sx - w / 2, sy - up, w * f, 5);
    const lvl = cityLevel(b);                      // cut into one piece per missile it takes (a city of level n: n)
    ctx.fillStyle = 'rgba(20,26,37,0.9)';
    for (let k = 1; k < lvl; k++) ctx.fillRect(Math.round(sx - w / 2 + w * k / lvl) - 1, sy - up, 2, 5);
    {                                              // and beside it: how many more missiles destroy it
      const txt = `${hitsToFall(b, 'missile', true)}/${lvl} missiles`;
      ctx.font = '600 10px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(20,26,37,0.9)'; ctx.strokeText(txt, sx + w / 2 + 4, sy - up + 2.5);
      ctx.fillStyle = '#e8edf5'; ctx.fillText(txt, sx + w / 2 + 4, sy - up + 2.5);
    }
  }
  if (z >= CFG.cityZoom) for (const b of game.buildings) {      // how much more a damaged building can take
    if (!b.dmg || b.type === 'settlement') continue;
    const [sx, sy] = toScreen(...tileCenter(b.i)), w = Math.max(22, z * 1.6), f = clamp(1 - b.dmg / hpOf(b), 0, 1), up = b.type === 'settlement' ? z * 1.7 : z * 0.95;
    ctx.fillStyle = 'rgba(20,26,37,0.9)'; ctx.fillRect(sx - w / 2 - 1, sy - up - 1, w + 2, 6);
    ctx.fillStyle = '#7a2a25'; ctx.fillRect(sx - w / 2, sy - up, w, 4);
    ctx.fillStyle = f > 0.5 ? '#7bd389' : '#f2c14e'; ctx.fillRect(sx - w / 2, sy - up, w * f, 4);
  }
  if (z >= CFG.cityZoom) for (const b of game.buildings) {
    if (!(CFG.buildings[b.type].weapon || CFG.buildings[b.type].defense) || (b.ready || 0) <= game.time || !b.rd) continue;
    const [sx, sy] = toScreen(...tileCenter(b.i)), w = Math.max(20, z * 1.5), f = clamp(1 - (b.ready - game.time) / b.rd, 0, 1);
    ctx.fillStyle = 'rgba(20,26,37,0.9)'; ctx.fillRect(sx - w / 2 - 1, sy + z * 0.75 - 1, w + 2, 6);
    ctx.fillStyle = owner[b.i] ? '#7bd389' : '#ff7a6b'; ctx.fillRect(sx - w / 2, sy + z * 0.75, w * f, 4);
  }
  // how far up the screen something `s` of the way up an arc `H` tiles high is drawn (never flatter than 26 px)
  const liftPx = (s, H) => s * Math.max(26, H * z);
  const lifted = (x, y, air) => { const [sx, sy] = toScreen(x, y); return [sx, sy - (air ? liftPx(air.s, air.H) : 0)]; };
  for (const b of game.buildings) {                // a turret that's firing: flickering tracers and a muzzle flash
    if (b.type !== 'turret' || !b.aim || game.time - (b.fire || -9) > 0.12) continue;
    let [ax, ay] = toScreen(...tileCenter(b.i)), flash = Math.max(3, z * 0.35);
    const G = TURRET_GUNS[pictureLevel(b)], ends = [];
    const [bx, by] = toScreen(b.aim[0], b.aim[1]);
    if (z >= CFG.detailZoom && b.topA != null) {   // close up, the fire comes out of the barrels' ends, a smaller flash
      const a = b.topA + cam.rot;
      for (const s of G.side) ends.push([ax + (Math.cos(a) * G.tip - Math.sin(a) * s) * z, ay + (Math.sin(a) * G.tip + Math.cos(a) * s) * z]);
      flash = Math.max(3, z * (0.12 + Math.random() * 0.1));
    } else ends.push([ax, ay]);
    for (let j = 0; j < Math.max(3, G.side.length * 2); j++) {
      [ax, ay] = ends[j % ends.length];
      const jx = (Math.random() - 0.5) * z * 1.6, jy = (Math.random() - 0.5) * z * 1.6, f0 = Math.random() * 0.6, f1 = f0 + 0.25;
      ctx.beginPath(); ctx.moveTo(lerp(ax, bx + jx, f0), lerp(ay, by + jy, f0)); ctx.lineTo(lerp(ax, bx + jx, f1), lerp(ay, by + jy, f1));
      ctx.strokeStyle = `rgba(${G.shot},0.95)`; ctx.lineWidth = G.side.length > 2 ? 2.4 : 1.6; ctx.stroke();
    }
    for (const [x, y] of ends) {                   // (several barrels take turns)
      if (ends.length > 1 && Math.random() < 0.5) continue;
      ctx.beginPath(); ctx.arc(x, y, flash, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,220,120,0.9)'; ctx.fill();
    }
  }
  for (const tr of game.tracers) {                 // an interceptor's streak up to where it met the shot
    const [ax, ay] = toScreen(tr.x0, tr.y0), [bx, by] = lifted(tr.x1, tr.y1, tr.air, z);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
    ctx.strokeStyle = `rgba(190,245,255,${0.9 * (1 - tr.t)})`; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${1 - tr.t})`; ctx.lineWidth = 1; ctx.stroke();
  }
  if (game.aiming) {
    const ring = (b, R) => { const [sx, sy] = toScreen(...tileCenter(b.i)); return [sx, sy, R * z]; };
    // your reach: every silo's range merged into one outline, one per weapon kind
    const byKind = {};
    for (const b of silosOf()) { const kind = CFG.buildings[b.type].weapon; (byKind[kind] = byKind[kind] || []).push(ring(b, CFG.weapons[kind].range)); }
    for (const kind in byKind) unionRings(byKind[kind], { color: WEAPON_RING[kind], dash: kind === 'shell' ? [4, 5] : [8, 6], width: 2, fill: 'rgba(255,122,107,0.05)' });
    drawLaunchWindows(z);
    const cs = centreAim() ? launchState() : null;
    if (cs && cs.space) drawSpaceAim(cs, z, null, null);
    if (centreAim() && aimKindNow() === 'nuke') { const s = cs, [x, y] = aimScreen(); drawHazardTarget(x, y, z, s.ok); }
    else if (centreAim()) {                        // a crosshair fixed in the middle of the screen, turning slowly
      const s = launchState(), [x, y] = aimScreen(), [gx, gy] = toWorld(x, y), r = Math.max(14, missileR(gx, gy) * z), col = s.ok ? '#ff4b3a' : 'rgba(210,210,210,0.8)', rot = performance.now() / 1600;
      ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 3; for (let j = 0; j < 4; j++) { const a = rot + j * Math.PI / 2; ctx.beginPath(); ctx.arc(x, y, r + 7, a, a + 0.7); ctx.stroke(); }
      ctx.lineWidth = 2; ctx.beginPath();
      ctx.moveTo(x - r - 16, y); ctx.lineTo(x - 6, y); ctx.moveTo(x + 6, y); ctx.lineTo(x + r + 16, y);
      ctx.moveTo(x, y - r - 16); ctx.lineTo(x, y - 6); ctx.moveTo(x, y + 6); ctx.lineTo(x, y + r + 16); ctx.stroke();
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.fill();
    }
    const A = mouse.in && !centreAim() ? aimAt(mouse.x, mouse.y) : null, ST = A && spaceTarget(A, aimKindNow());
    if (ST) drawSpaceAim(spaceState(ST, aimKindNow()), z, mouse.x, mouse.y);
    const t = A && !ST && inb(A.x, A.y) ? A : null;
    if (t) {
      const { inR, ready } = pickWeapon(t.x, t.y, game.aimKind || 'missile'), o = ready || inR[0];
      const [sx, sy] = toScreen(t.x + 0.5, t.y + 0.5), r = Math.max(8, blastR(game.aimKind || 'missile', t.x, t.y) * z);
      if (game.aimKind === 'nuke') drawHazardTarget(sx, sy, z, !!ready);
      else {
        ctx.lineWidth = 2; ctx.strokeStyle = ready ? '#ff7a6b' : 'rgba(255,122,107,0.45)';
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(sx - r - 6, sy); ctx.lineTo(sx + r + 6, sy); ctx.moveTo(sx, sy - r - 6); ctx.lineTo(sx, sy + r + 6); ctx.stroke();
      }
    }
  }
  // smoke: the trails shots leave in the air (they stay where they were left), launch billows, smoke over craters
  const ks = clamp(z / 9, 0.75, 2.4);
  drawRocketTrails(z, liftPx, ks);                 // missiles' and nukes' lingering smoke trails
  for (const p of game.smoke || []) {
    const age = p.t, [sx, sy0] = toScreen(p.x, p.y);
    const sy = sy0 - liftPx(p.s, p.H) - age * p.life * p.rise * ks;
    const r = (p.big ? 2.2 : 1.7) * p.size * ks * (1 + age * (p.big ? 2.6 : 2));
    if (sx < -r || sy < -r || sx > cw + r || sy > ch + r) continue;
    let c = p.dark ? [72, 67, 64] : p.big ? [230, 230, 228] : [170, 170, 168];
    const heat = p.hot && age < 0.2 ? (1 - age / 0.2) * p.hot : 0;       // fresh exhaust still glows
    if (heat) c = [lerp(c[0], 255, heat), lerp(c[1], 185, heat), lerp(c[2], 90, heat)];
    const a = (p.dark ? 0.6 : p.big ? 0.5 : 0.5) * Math.pow(1 - age, 1.3) * Math.min(1, age * 12 + 0.4);
    ctx.beginPath(); ctx.arc(sx + Math.sin(p.seed + age * 4) * ks * age * 3, sy, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`; ctx.fill();
  }
  for (const m of game.missiles) {
    const Wp = CFG.weapons[m.w], big = isRocketShot(m.w), nuke = m.w === 'nuke';
    const mt = Math.min(1, m.t + lead / m.dur);       // its flight carried on past the last sim step, so it glides
    const at = e => { const f = flight(m, e), [sx, sy] = toScreen(f.x, f.y); return [sx, sy - liftPx(f.s, f.H), sx, sy, f.s]; };
    const [hx, hy, gx, gy, s] = at(mt), [px, py] = at(Math.max(0, mt - 0.01)), [qx, qy] = at(Math.min(1, mt + 0.01));
    const ang = Math.atan2(qy - py, qx - px);
    const k = clamp(z / 9, 0.75, 2.4) * (nuke ? 1.6 : big ? 1 : 0.8) * (1 + 0.4 * s);   // it looms larger high up, nearer the eye
    // where it will land: a ring that fills in as it comes down, flashing in the last moments
    const [tx, ty] = toScreen(m.x1, m.y1), rr = Math.max(7, Wp.radius * z);
    const blink = mt > 0.8 && Math.floor(game.time * 8) % 2 === 0;
    if (nuke) drawNukeWarning(m, mt, tx, ty, z);   // a nuke: hazard ring, quickening pulse, countdown
    else if (m.w === 'missile' && shotPlayer(m) === ME) {}   // yours: drawMyTargets marks it
    else {
      ctx.lineWidth = blink ? 2.5 : 1.5; ctx.strokeStyle = 'rgba(255,122,107,0.7)';
      ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(tx, ty, rr, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(tx, ty, rr * mt, 0, Math.PI * 2); ctx.fillStyle = `rgba(255,90,70,${0.08 + 0.17 * mt})`; ctx.fill();
    }
    // a missile or a nuke: a glowing comet, the rocket itself only when zoomed in close (see drawRocket)
    if (big) { drawRocket(m, mt, hx, hy, gx, gy, s, ang, z); continue; }
    // its shadow on the ground under it: small and faint while it's high up
    ctx.beginPath(); ctx.ellipse(gx, gy, 5 * k * (1 - 0.5 * s), 2.5 * k * (1 - 0.5 * s), 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(0,0,0,${0.32 * (1 - 0.55 * s)})`; ctx.fill();
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(ang); ctx.scale(k, k);
    {                                                // a finned mortar bomb, nose first
      ctx.fillStyle = '#3a4048';
      ctx.beginPath(); ctx.moveTo(-3, -1); ctx.lineTo(-6.5, -2.8); ctx.lineTo(-6.5, 2.8); ctx.lineTo(-3, 1); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0.6, 0, 4, 2.6, 0, 0, Math.PI * 2); ctx.fillStyle = '#2b3038'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(1.4, -0.9, 1.8, 0.8, 0, 0, Math.PI * 2); ctx.fillStyle = '#8d969e'; ctx.fill();
    }
    ctx.restore();
  }
  // a nuclear blast: a fireball many tiles across, white hot, then orange, swelling as it cools
  for (const b of game.blasts) {
    if (!b.nuke) continue;
    const [sx, sy] = toScreen(b.x, b.y), secs = b.t * b.life, R = b.R * z;
    const fr = R * (0.35 + 0.75 * Math.min(1, secs / 1.2)), fa = Math.max(0, 1 - secs / 3.2);
    const g = ctx.createRadialGradient(sx, sy - fr * 0.2, 0, sx, sy, fr);
    g.addColorStop(0, `rgba(255,255,235,${fa})`); g.addColorStop(0.35, `rgba(255,214,110,${0.95 * fa})`);
    g.addColorStop(0.75, `rgba(255,110,40,${0.7 * fa})`); g.addColorStop(1, 'rgba(160,40,20,0)');
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(sx, sy, fr, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    const te = Math.min(1, secs / 2.4), rw = R * (0.3 + 2.4 * (1 - (1 - te) ** 3));   // the shockwave, far past the blast
    if (te < 1) { ctx.beginPath(); ctx.ellipse(sx, sy, rw, rw * 0.8, 0, 0, Math.PI * 2); ctx.strokeStyle = `rgba(255,250,235,${0.8 * (1 - te)})`; ctx.lineWidth = 8 * (1 - te) + 1; ctx.stroke(); }
  }
  // explosions: a flash, a fireball, a shockwave ring, sparks, then smoke that hangs and rises
  for (const b of game.blasts) {
    const [sx, sy] = lifted(b.x, b.y, b.air, z), r0 = Math.max(b.boom ? 20 : b.big ? 16 : 9, (b.R + 1) * z);
    const fx = FX[b.air ? 'blastA' : b.big ? 'blastM' : 'blastS'];
    if (fx) {                                      // the pixel strip: flash, fireball, smoke, one frame per slice of its life
      const secs = b.t * b.life, boom = b.boom && !(sx < -4 * r0 || sy < -4 * r0 || sx > cw + 4 * r0 || sy > ch + 4 * r0);
      if (boom) missileBlastUnder(b, sx, sy, r0, secs);
      if (!b.air) {
        if (secs < 0.5) {                          // the ground lit up round it
          const gl = r0 * (b.big ? 3.2 : 2.2), g = ctx.createRadialGradient(sx, sy, 0, sx, sy, gl);
          g.addColorStop(0, `rgba(255,200,110,${0.55 * (1 - secs / 0.5) ** 2})`); g.addColorStop(1, 'rgba(255,140,60,0)');
          ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(sx, sy, gl, 0, Math.PI * 2); ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
        }
        const te = Math.min(1, secs / (b.big ? 0.7 : 0.45));
        if (te < 1) {                              // a shockwave racing out over the ground
          const rw = r0 * (0.4 + (b.big ? 2.8 : 1.8) * (1 - (1 - te) ** 3));
          ctx.beginPath(); ctx.ellipse(sx, sy, rw, rw * 0.8, 0, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(255,245,225,${0.75 * (1 - te)})`; ctx.lineWidth = (b.big ? 5 : 3) * (1 - te) + 0.5; ctx.stroke();
        }
      }
      const ft = b.boom ? secs / 2 : b.t;          // (a missile's fire is over in 2 s; its embers glow on)
      if (ft < 1) drawFx(fx, Math.min(fx.frames - 1, Math.floor(ft * fx.frames)), sx, sy, r0 * (b.air ? 1.9 : 2.5), 0.56);
      if (b.debris) {                              // dirt, stones and embers thrown up and falling back
        const px = Math.max(2, Math.round(z * 0.14)) * (b.big ? 1.4 : 1);
        for (let j = 0; j < (b.big ? 18 : 9); j++) {
          const T = 0.45 + hash2(b.seed, j, 81) * 0.5;            // how long this bit is in the air
          if (secs > T) continue;
          const e = secs / T, a = hash2(b.seed, j, 82) * Math.PI * 2, d = r0 * (b.big ? 1.6 : 1.1) * (0.4 + hash2(b.seed, j, 83)) * e;
          const up = r0 * (b.big ? 1.5 : 1) * (0.5 + hash2(b.seed, j, 84)) * 4 * e * (1 - e);
          const ember = hash2(b.seed, j, 85) < 0.35;
          ctx.fillStyle = ember ? `rgba(255,${170 + j * 5},70,${1 - e * 0.6})` : j % 2 ? '#4a3a2c' : '#6b6359';
          ctx.fillRect(sx + Math.cos(a) * d - px / 2, sy + Math.sin(a) * d * 0.7 - up - px / 2, px, px);
        }
      }
      if (boom) missileBlastOver(b, sx, sy, r0, secs, z);
      continue;
    }
    const tf = Math.min(1, b.t * 2.2), ease = 1 - (1 - tf) * (1 - tf);     // the fire is over in under half the blast's life
    for (let j = 0; j < (b.big ? 7 : 4); j++) {                           // smoke
      const a = hash2(b.seed, j, 61) * Math.PI * 2, d = hash2(b.seed, j, 62) * r0 * 0.6;
      const qx = sx + Math.cos(a) * d * (0.5 + b.t), qy = sy + Math.sin(a) * d * 0.6 - b.t * r0 * (0.5 + hash2(b.seed, j, 63) * 0.5);
      ctx.beginPath(); ctx.arc(qx, qy, r0 * (0.22 + b.t * 0.35), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${60 + j * 9},${58 + j * 9},${58 + j * 9},${0.5 * Math.pow(1 - b.t, 1.4)})`; ctx.fill();
    }
    if (tf < 1) {
      const fr = r0 * (0.35 + 0.75 * ease), g = ctx.createRadialGradient(sx, sy, 0, sx, sy, fr);
      g.addColorStop(0, `rgba(255,250,220,${1 - tf})`);
      g.addColorStop(0.35, `rgba(255,170,50,${0.9 * (1 - tf)})`);
      g.addColorStop(0.75, `rgba(215,70,25,${0.6 * (1 - tf)})`);
      g.addColorStop(1, 'rgba(90,20,10,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, fr, 0, Math.PI * 2); ctx.fill();
      ctx.lineCap = 'round';
      for (let j = 0; j < (b.big ? 14 : 7); j++) {                         // sparks flying outward
        const a = hash2(b.seed, j, 64) * Math.PI * 2, v = 0.7 + hash2(b.seed, j, 65) * 0.9;
        const d0 = r0 * ease * v * 0.9, d1 = r0 * ease * v * 1.25;
        ctx.beginPath(); ctx.moveTo(sx + Math.cos(a) * d0, sy + Math.sin(a) * d0 * 0.8); ctx.lineTo(sx + Math.cos(a) * d1, sy + Math.sin(a) * d1 * 0.8);
        ctx.strokeStyle = `rgba(255,${200 + j * 3},120,${1 - tf})`; ctx.lineWidth = b.big ? 2.2 : 1.5; ctx.stroke();
      }
      ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.ellipse(sx, sy, r0 * (0.3 + 1.5 * ease), r0 * (0.3 + 1.5 * ease) * 0.8, 0, 0, Math.PI * 2);   // shockwave
      ctx.strokeStyle = `rgba(255,255,255,${0.75 * (1 - tf)})`; ctx.lineWidth = (b.big ? 5 : 3) * (1 - tf) + 0.5; ctx.stroke();
    }
    if (b.t < 0.07) { ctx.beginPath(); ctx.arc(sx, sy, r0 * 1.3, 0, Math.PI * 2); ctx.fillStyle = `rgba(255,255,255,${0.85 * (1 - b.t / 0.07)})`; ctx.fill(); }
  }
  for (const f of game.fallout || []) drawMushroom(f, z);   // the mushroom cloud over a fresh nuclear crater
  // while a nuclear bomb is in the air, the edges of the screen pulse red
  const up = game.missiles.find(m => m.w === 'nuke' && !m.done);
  if (up) {
    const mt = Math.min(1, up.t + lead / up.dur), pu = 0.5 + 0.5 * Math.sin(nukePhase(up, mt) * Math.PI * 2);
    const g = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.45, cw / 2, ch / 2, Math.max(cw, ch) * 0.75);
    g.addColorStop(0, 'rgba(200,20,10,0)'); g.addColorStop(1, `rgba(200,20,10,${0.08 + 0.14 * pu * mt})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
  }
  // a nuclear blast lights up the whole screen white for a moment
  if (game.flash > 0) { ctx.fillStyle = `rgba(255,252,240,${0.85 * game.flash ** 2})`; ctx.fillRect(0, 0, cw, ch); }
  drawNovas(z);
  drawCoalBlasts(z);
}
// A fusion blast's flash, drawing only: unlike a nuke's warm white, a blue-white star bursts out of it, long spikes
// across the screen and a sharp ring racing outward; the whole screen washes pale blue for under half a second, then it
// all fades into the fireball under it. (A device set to reduce motion gets the burst without the full-screen wash.)
const novas = [];
// A charcoal plant that is destroyed (shelled, a missile, a bomb, a warship's laser) goes up in a fireball, drawing
// only: its coal is blasted out all round, glowing lumps arcing out and lying smouldering where they land, and a big
// black cloud of soot rolls up and hangs over the place for a while before it thins away.
const coalBlasts = [];
function coalGoesUp(i) { const [x, y] = tileCenter(i); coalBlasts.push({ x, y, at: performance.now(), seed: i | 0 }); }
const COAL = { life: 14, lumps: 34, reach: 6, cloud: 9 };   // seconds it lasts; lumps of coal; how far they fly (tiles); soot puffs
function drawCoalBlasts(z) {
  const now = performance.now();
  for (let k = coalBlasts.length - 1; k >= 0; k--) if (now - coalBlasts[k].at > COAL.life * 1000) coalBlasts.splice(k, 1);
  for (const c of coalBlasts) {
    const a = (now - c.at) / 1000, [sx, sy] = toScreen(c.x, c.y), T = Math.max(z, 3), H = (j, n) => hash2(c.seed, j, n);
    if (sx < -T * 20 || sy < -T * 20 || sx > cw + T * 20 || sy > ch + T * 20) continue;
    // the soot cloud: dark puffs that roll up and out, linger, then thin away
    const cf = a < 0.3 ? a / 0.3 : Math.max(0, 1 - (a - 4) / (COAL.life - 4));
    for (let j = 0; j < COAL.cloud; j++) {
      const ang = H(j, 71) * Math.PI * 2, d = (0.4 + H(j, 72) * 1.6) * T * (1 + Math.min(a, 6) * 0.35);
      const rise = Math.min(a, 8) * T * (0.25 + H(j, 73) * 0.3);
      const px = sx + Math.cos(ang) * d + a * T * 0.15, py = sy + Math.sin(ang) * d * 0.6 - rise;
      const r = T * (1.1 + H(j, 74) * 0.9) * (0.6 + Math.min(a, 5) * 0.28), sh = 18 + (H(j, 75) * 22 | 0);
      const g = ctx.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, `rgba(${sh},${sh - 2},${sh - 4},${0.7 * cf})`); g.addColorStop(1, `rgba(${sh},${sh},${sh},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
    }
    // the fireball: white-hot, swelling orange, over in about a second
    if (a < 1.2) {
      const f = a / 1.2, fr = T * (1.2 + 2.6 * (1 - (1 - f) ** 3)), g = ctx.createRadialGradient(sx, sy, 0, sx, sy, fr);
      g.addColorStop(0, `rgba(255,248,215,${1 - f})`); g.addColorStop(0.3, `rgba(255,170,50,${0.95 * (1 - f)})`);
      g.addColorStop(0.7, `rgba(205,70,20,${0.7 * (1 - f)})`); g.addColorStop(1, 'rgba(90,20,10,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, fr, 0, Math.PI * 2); ctx.fill();
    }
    // lumps of coal: thrown out in arcs, landing and smouldering, their glow dying away
    const glow = Math.max(0, 1 - Math.max(0, a - 1.2) / 6), lump = Math.max(1.5, T * 0.22);
    for (let j = 0; j < COAL.lumps; j++) {
      const ang = H(j, 81) * Math.PI * 2, far = (0.8 + H(j, 82) * (COAL.reach - 0.8)) * T, fly = 0.5 + H(j, 83) * 0.7;
      const p = Math.min(1, a / fly), up = Math.sin(p * Math.PI) * far * 0.45;
      const px = sx + Math.cos(ang) * far * p, py = sy + Math.sin(ang) * far * 0.7 * p - up, s = lump * (0.7 + H(j, 84) * 0.8);
      if (p < 1) {                                 // a spark trail behind it while it flies
        ctx.strokeStyle = `rgba(255,150,60,${0.6 * (1 - p)})`; ctx.lineWidth = Math.max(1, s * 0.5);
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - Math.cos(ang) * s * 3, py - Math.sin(ang) * s * 2 + s * 2 * (p < 0.5 ? 1 : -1)); ctx.stroke();
      }
      const fade = a > COAL.life - 3 ? Math.max(0, (COAL.life - a) / 3) : 1;
      ctx.fillStyle = `rgba(22,18,16,${0.95 * fade})`; ctx.fillRect(px - s / 2, py - s / 2, s, s);
      const e = glow * (0.55 + 0.45 * Math.sin(a * 5 + j)) * fade;
      if (e > 0.02) { ctx.fillStyle = `rgba(255,${110 + (H(j, 85) * 70 | 0)},40,${e})`; ctx.fillRect(px - s / 4, py - s / 4, s / 2, s / 2); }
    }
  }
}
const calmScreen = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
function drawNovas(z) {
  const now = performance.now();
  for (let i = novas.length - 1; i >= 0; i--) if (now - novas[i].at > 1800) novas.splice(i, 1);
  for (const n of novas) {
    const a = (now - n.at) / 1000, [sx, sy] = toScreen(n.x, n.y), R = n.R * z, big = Math.max(cw, ch);
    const I = a < 0.1 ? a / 0.1 : a < 0.45 ? 1 : Math.max(0, 1 - (a - 0.45) / 1.0);   // swells, holds, fades
    // the screen washed pale blue: brief, never fully white, brightest round the star (drawn first: the star shows on it)
    const wash = calmScreen ? 0 : a < 0.06 ? 0.62 * a / 0.06 : a < 0.4 ? 0.62 : Math.max(0, 0.62 * (1 - (a - 0.4) / 0.3));
    if (wash > 0) {
      const wg = ctx.createRadialGradient(sx, sy, 0, sx, sy, big * 1.2);
      wg.addColorStop(0, `rgba(235,244,255,${Math.min(0.9, wash * 1.3)})`); wg.addColorStop(1, `rgba(150,185,255,${wash * 0.75})`);
      ctx.fillStyle = wg; ctx.fillRect(0, 0, cw, ch);
    }
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const gr = Math.max(R * 2.4, 90) * (0.8 + 0.4 * Math.min(1, a / 0.45));            // the star's glow
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, gr);
    g.addColorStop(0, `rgba(255,255,255,${I})`); g.addColorStop(0.18, `rgba(215,235,255,${0.95 * I})`);
    g.addColorStop(0.5, `rgba(120,170,255,${0.45 * I})`); g.addColorStop(1, 'rgba(60,90,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, gr, 0, Math.PI * 2); ctx.fill();
    // star spikes: four long, four short, turning a little
    const rot = 0.25 + a * 0.15;
    for (let k = 0; k < 8; k++) {
      const len = (k % 2 ? 0.35 : 0.75) * big * (0.6 + 0.4 * I) * I, w = (k % 2 ? 3 : 6) * (0.4 + I);
      if (len < 2) continue;
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(rot + k * Math.PI / 4);
      const sg = ctx.createLinearGradient(0, 0, len, 0);
      sg.addColorStop(0, `rgba(255,255,255,${0.95 * I})`); sg.addColorStop(0.3, `rgba(190,220,255,${0.6 * I})`); sg.addColorStop(1, 'rgba(120,160,255,0)');
      ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(0, -w); ctx.lineTo(len, 0); ctx.lineTo(0, w); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    const te = Math.min(1, a / 1.3);                 // the sharp ring, racing out well past the blast
    if (te < 1) {
      const rr = R * (0.3 + 3.2 * (1 - (1 - te) ** 3));
      ctx.beginPath(); ctx.arc(sx, sy, rr, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(200,230,255,${0.9 * (1 - te)})`; ctx.lineWidth = 2 + 4 * (1 - te); ctx.stroke();
    }
  }
}

// ---------- missiles and nuclear bombs: drawing only ----------
// Nothing here touches the shared world (game): trails live in ROCKET_TRAILS on this screen alone and use this
// screen's own random numbers (never simRand), so shared worlds stay in step.
const ROCKET_TRAILS = new Map();                   // missile -> { pts: [{x, y, s, H, born, life, c}], last, seen }
let trailFrame = 0;
// The smoke a missile or nuke leaves: a thick trail that drifts with the wind, curls, rises and fades over
// 8 seconds (15 for a nuke). Sampled from flight() as the shot is drawn, so it follows the shot exactly.
function drawRocketTrails(z, liftPx, ks) {
  const now = game.time, frame = ++trailFrame;
  for (const m of game.missiles) {
    if (!isRocketShot(m.w)) continue;
    const mt = Math.min(1, m.t + lead / m.dur);
    let tr = ROCKET_TRAILS.get(m);
    if (!tr) { tr = { pts: [], last: Math.max(0, mt - 0.02), nuke: m.w === 'nuke' }; ROCKET_TRAILS.set(m, tr); }
    tr.seen = frame;
    const e = 0.05 / m.dur;
    for (let n = 0; tr.last + e <= mt && n < 60; n++) {
      tr.last += e;
      const f = flight(m, tr.last);
      tr.pts.push({ x: f.x, y: f.y, s: f.s, H: f.H, born: now - (mt - tr.last) * m.dur, life: tr.nuke ? 15 : 8, c: Math.random() * 6.283 });
    }
  }
  ctx.lineCap = 'round';
  for (const [m, tr] of ROCKET_TRAILS) {
    while (tr.pts.length && now - tr.pts[0].born > tr.pts[0].life) tr.pts.shift();
    if (!tr.pts.length && tr.seen !== frame) { ROCKET_TRAILS.delete(m); continue; }
    const pts = tr.pts, n = pts.length, pos = new Array(n);
    if (n < 2) continue;
    let onScreen = false;
    for (let i = 0; i < n; i++) {
      const p = pts[i], age = Math.max(0, now - p.born);
      const x = p.x + 0.45 * age + Math.sin(p.c + age * 0.9) * 0.12 * age, y = p.y - 0.12 * age + Math.cos(p.c * 1.3 + age * 0.7) * 0.08 * age;
      const [sx, sy] = toScreen(x, y);
      pos[i] = [sx, sy - liftPx(p.s, p.H) - age * 1.6 * ks];
      if (!onScreen && pos[i][0] > -60 && pos[i][1] > -60 && pos[i][0] < cw + 60 && pos[i][1] < ch + 60) onScreen = true;
    }
    if (!onScreen) continue;
    for (const pass of [0, 1]) for (let i = 1; i < n; i++) {   // a dark underside, then the smoke itself
      const p = pts[i], age = Math.max(0, now - p.born), a = Math.pow(Math.max(0, 1 - age / p.life), 1.4) * Math.min(1, age * 4 + 0.3);
      const wd = ((tr.nuke ? 3.4 : 1.8) + age * (tr.nuke ? 2.6 : 1.5)) * ks, dy = pass ? 0 : wd * 0.28, hot = age < 0.25 ? 1 - age / 0.25 : 0;
      ctx.beginPath(); ctx.moveTo(pos[i - 1][0], pos[i - 1][1] + dy); ctx.lineTo(pos[i][0], pos[i][1] + dy);
      ctx.strokeStyle = !pass ? `rgba(60,58,56,${0.25 * a})`
        : tr.nuke ? `rgba(${lerp(200, 255, hot) | 0},${lerp(196, 190, hot) | 0},${lerp(188, 110, hot) | 0},${0.55 * a})`
        : `rgba(${lerp(236, 255, hot) | 0},${lerp(234, 200, hot) | 0},${lerp(228, 120, hot) | 0},${0.5 * a})`;
      ctx.lineWidth = pass ? wd : wd * 1.15; ctx.stroke();
    }
  }
  ctx.lineCap = 'butt';
}
// A missile or nuke in flight. Zoomed out it's a glowing comet: a bright head with a flickering tongue of fire,
// lighting the ground under it as it comes down, the same size on screen at any zoom. Zoomed in close
// (past ROCKET_SKIN_ZOOM) the glow fades into the rocket itself.
const ROCKET_SKIN_ZOOM = [8, 12];                  // the comet starts fading at the first zoom; all rocket by the second
function drawRocket(m, mt, hx, hy, gx, gy, s, ang, z) {
  const nuke = m.w === 'nuke', skinA = clamp((z - ROCKET_SKIN_ZOOM[0]) / (ROCKET_SKIN_ZOOM[1] - ROCKET_SKIN_ZOOM[0]), 0, 1);
  const blink = nuke && Math.floor(game.time * 2.5) % 2 === 0, fl = mt < 0.25 ? 1.3 : 0.9;
  if (skinA < 1) {
    const gr = (nuke ? 30 : 18) * clamp(0.7 + z * 0.06, 0.7, 1.5), ga = 0.35 * (1 - s) * (1 - skinA);
    const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr); g.addColorStop(0, `rgba(255,150,60,${ga})`); g.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(gx, gy, gr, 0, Math.PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1 - skinA; drawComet(hx, hy, ang, nuke, blink, clamp(0.75 + z * 0.08, 0.75, 1.7)); ctx.globalAlpha = 1;
  }
  if (skinA > 0) {
    ctx.beginPath(); ctx.ellipse(gx, gy, 6 * (1 - 0.5 * s) * (nuke ? 1.6 : 1), 3 * (1 - 0.5 * s) * (nuke ? 1.6 : 1), 0, 0, Math.PI * 2);   // its shadow
    ctx.fillStyle = `rgba(0,0,0,${0.3 * (1 - 0.55 * s) * skinA})`; ctx.fill();
    const k = clamp(z / 9, 0.8, 2.6) * (nuke ? 1.35 : 1) * (1 + 0.4 * s);
    ctx.save(); ctx.globalAlpha = skinA; ctx.translate(hx, hy); ctx.rotate(ang); ctx.scale(k, k);
    if (nuke) skinNuke(fl, blink); else skinMissile('#2f7de1', fl);
    ctx.restore();
  }
}
function drawComet(x, y, ang, nuke, blink, sc) {
  const L = (nuke ? 34 : 22) * sc * (0.85 + Math.random() * 0.3), w = (nuke ? 5 : 3.2) * sc, hr = (nuke ? 16 : 10) * sc;
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.globalCompositeOperation = 'lighter';
  const h = ctx.createRadialGradient(0, 0, 0, 0, 0, hr);
  h.addColorStop(0, nuke && blink ? 'rgba(255,90,60,0.8)' : 'rgba(255,200,120,0.75)'); h.addColorStop(0.4, nuke ? 'rgba(255,90,40,0.3)' : 'rgba(255,130,50,0.3)'); h.addColorStop(1, 'rgba(255,80,20,0)');
  ctx.fillStyle = h; ctx.beginPath(); ctx.arc(0, 0, hr, 0, Math.PI * 2); ctx.fill();
  const f = ctx.createLinearGradient(0, 0, -L, 0);
  f.addColorStop(0, 'rgba(255,245,210,1)'); f.addColorStop(0.25, 'rgba(255,190,90,0.9)'); f.addColorStop(0.6, 'rgba(255,100,40,0.5)'); f.addColorStop(1, 'rgba(200,40,20,0)');
  ctx.fillStyle = f; ctx.beginPath(); ctx.moveTo(w * 0.6, 0); ctx.quadraticCurveTo(0, -w, -L * 0.35, -w * 0.7); ctx.quadraticCurveTo(-L * 0.75, -w * 0.3, -L, 0);
  ctx.quadraticCurveTo(-L * 0.75, w * 0.3, -L * 0.35, w * 0.7); ctx.quadraticCurveTo(0, w, w * 0.6, 0); ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, w * 0.55, 0, Math.PI * 2); ctx.fillStyle = '#fffdf0'; ctx.fill();
  ctx.restore();
}
function rocketFlame(x, r, len, hot) {             // a flickering flame out of the nozzle at x, pointing back
  const fl = len * (0.85 + Math.random() * 0.3);
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x - 2, 0, 0, x - 2, 0, r * 3.2 * hot);
  g.addColorStop(0, `rgba(255,190,90,${0.55 * hot})`); g.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x - 2, 0, r * 3.2 * hot, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x, -r); ctx.quadraticCurveTo(x - fl * 0.5, -r * 1.1, x - fl, 0); ctx.quadraticCurveTo(x - fl * 0.5, r * 1.1, x, r); ctx.closePath(); ctx.fillStyle = 'rgba(255,140,50,0.9)'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(x, -r * 0.55); ctx.quadraticCurveTo(x - fl * 0.3, -r * 0.5, x - fl * 0.6, 0); ctx.quadraticCurveTo(x - fl * 0.3, r * 0.5, x, r * 0.55); ctx.closePath(); ctx.fillStyle = '#fff6cf'; ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
}
function skinMissile(col, fl) {                    // white body, fins, a band in its owner's colour, red nose; nose along +x
  rocketFlame(-10, 2.2, 14 * fl, Math.min(1.4, fl));
  ctx.fillStyle = '#353c44';
  ctx.beginPath(); ctx.moveTo(-10, -2.5); ctx.lineTo(-12.5, -6.6); ctx.lineTo(-6.5, -2.5); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-10, 2.5); ctx.lineTo(-12.5, 6.6); ctx.lineTo(-6.5, 2.5); ctx.closePath(); ctx.fill();
  const g = ctx.createLinearGradient(0, -2.6, 0, 2.6); g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#d4d9de'); g.addColorStop(1, '#7d868f');
  ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(-10.5, -2.6, 17, 5.2, 1.2); ctx.fill();
  ctx.fillStyle = col; ctx.fillRect(-5, -2.6, 2.6, 5.2);
  ctx.fillStyle = '#353c44';
  ctx.beginPath(); ctx.moveTo(1, -2.6); ctx.lineTo(2.6, -4.2); ctx.lineTo(4.4, -2.6); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(1, 2.6); ctx.lineTo(2.6, 4.2); ctx.lineTo(4.4, 2.6); ctx.closePath(); ctx.fill();
  const n = ctx.createLinearGradient(0, -2.6, 0, 2.6); n.addColorStop(0, '#ff7a6b'); n.addColorStop(1, '#9e2a2f');
  ctx.fillStyle = n; ctx.beginPath(); ctx.moveTo(6.5, -2.6); ctx.quadraticCurveTo(12.5, -2, 14, 0); ctx.quadraticCurveTo(12.5, 2, 6.5, 2.6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(-9, -2.1, 15, 0.7);
}
function skinNuke(fl, blink) {                     // olive body, a yellow-and-black hazard band, a trefoil, big fins, a red beacon
  rocketFlame(-15, 3.4, 20 * fl, Math.min(1.5, fl));
  ctx.fillStyle = '#2b3025';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(-15, 3.6 * s); ctx.lineTo(-18.5, 9.5 * s); ctx.lineTo(-8, 3.6 * s); ctx.closePath(); ctx.fill(); }
  const g = ctx.createLinearGradient(0, -4, 0, 4); g.addColorStop(0, '#9aa384'); g.addColorStop(0.45, '#5f6a4a'); g.addColorStop(1, '#2f3626');
  ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(-15.5, -4, 25, 8, 2); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.rect(-8, -4, 6, 8); ctx.clip();
  ctx.fillStyle = '#f2c14e'; ctx.fillRect(-8, -4, 6, 8); ctx.fillStyle = '#16140f';
  for (let x = -12; x < 0; x += 2.6) { ctx.beginPath(); ctx.moveTo(x, 4); ctx.lineTo(x + 1.3, 4); ctx.lineTo(x + 5.3, -4); ctx.lineTo(x + 4, -4); ctx.closePath(); ctx.fill(); }
  ctx.restore();
  ctx.beginPath(); ctx.arc(3, 0, 2.3, 0, Math.PI * 2); ctx.fillStyle = '#f2c14e'; ctx.fill();
  ctx.fillStyle = '#16140f'; for (let j = 0; j < 3; j++) { ctx.beginPath(); ctx.moveTo(3, 0); ctx.arc(3, 0, 2, j * 2.094 - 0.5, j * 2.094 + 0.5); ctx.closePath(); ctx.fill(); }
  const n = ctx.createLinearGradient(0, -4, 0, 4); n.addColorStop(0, '#6d7377'); n.addColorStop(1, '#25292c');
  ctx.fillStyle = n; ctx.beginPath(); ctx.moveTo(9.5, -4); ctx.quadraticCurveTo(16, -3.4, 17, 0); ctx.quadraticCurveTo(16, 3.4, 9.5, 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c8322f'; ctx.beginPath(); ctx.arc(16.4, 0, 1.2, 0, Math.PI * 2); ctx.fill();
  if (blink) { ctx.globalCompositeOperation = 'lighter'; const b = ctx.createRadialGradient(2, -4.2, 0, 2, -4.2, 6); b.addColorStop(0, 'rgba(255,60,50,1)'); b.addColorStop(1, 'rgba(255,0,0,0)'); ctx.fillStyle = b; ctx.beginPath(); ctx.arc(2, -4.2, 6, 0, Math.PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
  ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(-14, -3.3, 22, 0.9);
}
// how many beats a nuke's warning has pulsed by `mt` of its flight: slow at launch, quick at the end
const nukePhase = (m, mt) => m.dur * (0.8 * mt + 7 * mt ** 3 / 3);
// where a nuke will land: a turning hazard ring, a pulse that quickens, a ring closing in on each beat, a
// countdown, and in the last quarter of its flight the ground darkening under it
// Aiming a nuclear bomb: a black and yellow hazard ring at the blast's solid core (its radius), turning slowly, and a
// faint dashed ring out where its longest shrapnel arms can reach. Dimmed when it can't fire from here.
function drawHazardTarget(x, y, z, ok) {
  const R = CFG.weapons.nuke.radius, rr = Math.max(16, R * z), far = R * SHRAP.far * z, rot = performance.now() / 2400;
  const lw = Math.max(4, Math.min(8, rr * 0.09)), seg = 24;
  ctx.save(); ctx.globalAlpha = ok ? 1 : 0.5;
  ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.fillStyle = 'rgba(242,193,78,0.08)'; ctx.fill();
  if (far > rr + 6) { ctx.setLineDash([6, 8]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(242,193,78,0.45)'; ctx.beginPath(); ctx.arc(x, y, far, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
  ctx.lineWidth = lw + 2; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = lw;
  for (let j = 0; j < seg; j++) { ctx.beginPath(); ctx.arc(x, y, rr, rot + j / seg * Math.PI * 2, rot + (j + 1) / seg * Math.PI * 2); ctx.strokeStyle = j % 2 ? '#16140f' : '#f2c14e'; ctx.stroke(); }
  ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 2; ctx.beginPath();
  ctx.moveTo(x - 12, y); ctx.lineTo(x - 4, y); ctx.moveTo(x + 4, y); ctx.lineTo(x + 12, y);
  ctx.moveTo(x, y - 12); ctx.lineTo(x, y - 4); ctx.moveTo(x, y + 4); ctx.lineTo(x, y + 12); ctx.stroke();
  ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function drawNukeWarning(m, mt, tx, ty, z) {
  const rr = Math.max(16, CFG.weapons.nuke.radius * z), ph = nukePhase(m, mt), pu = 0.5 + 0.5 * Math.sin(ph * Math.PI * 2);
  ctx.beginPath(); ctx.arc(tx, ty, rr, 0, Math.PI * 2); ctx.fillStyle = `rgba(255,60,40,${0.05 + 0.13 * pu * (0.4 + mt)})`; ctx.fill();
  if (mt > 0.75) {
    const d = (mt - 0.75) / 0.25, g = ctx.createRadialGradient(tx, ty, 0, tx, ty, rr);
    g.addColorStop(0, `rgba(0,0,0,${0.55 * d})`); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(tx, ty, rr, 0, Math.PI * 2); ctx.fill();
  }
  const fr = ph % 1;
  ctx.beginPath(); ctx.arc(tx, ty, rr * (1.7 - 0.7 * fr), 0, Math.PI * 2); ctx.strokeStyle = `rgba(255,80,60,${0.7 * fr})`; ctx.lineWidth = 2; ctx.stroke();
  const seg = 24, rot = game.time * 0.4, lw = Math.max(3, Math.min(7, rr * 0.08));
  for (let j = 0; j < seg; j++) { ctx.beginPath(); ctx.arc(tx, ty, rr, rot + j / seg * Math.PI * 2, rot + (j + 1) / seg * Math.PI * 2); ctx.strokeStyle = j % 2 ? '#16140f' : '#f2c14e'; ctx.lineWidth = lw; ctx.stroke(); }
  ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 2; ctx.beginPath();
  for (let j = 0; j < 4; j++) { const a = j * Math.PI / 2; ctx.moveTo(tx + Math.cos(a) * (rr + 4), ty + Math.sin(a) * (rr + 4)); ctx.lineTo(tx + Math.cos(a) * (rr + 14), ty + Math.sin(a) * (rr + 14)); }
  ctx.stroke();
  const txt = `IMPACT IN ${Math.max(0, (1 - mt) * m.dur).toFixed(1)} s`;
  ctx.font = '700 13px system-ui, sans-serif'; const tw = ctx.measureText(txt).width;
  ctx.fillStyle = 'rgba(20,10,8,0.85)'; ctx.beginPath(); ctx.roundRect(tx - tw / 2 - 8, ty - rr - 36, tw + 16, 22, 5); ctx.fill();
  ctx.fillStyle = pu > 0.5 ? '#ffd36b' : '#ff7a6b'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(txt, tx, ty - rr - 20); ctx.textAlign = 'start';
}
// The mushroom cloud over a nuclear crater, for its first ~20 seconds: a stem of smoke rising into a cap that rolls
// like a smoke ring, glowing orange-red inside at first and cooling to sooty grey-brown, a dust skirt rolling out
// along the ground, the wind slowly pushing it over, then the billows dropping out one by one, leaving a thin haze.
// Each billow is three flat circles (shadow, mid tone, lit top), drawn in passes into a small chunky-pixel layer so
// they melt into one mass of smoke; the fire is tinted onto that layer, which is laid over the map with one fade.
// Drawing only. Its age comes from the crater's (game.fallout); its shape from where it hit (hash2, not simRand).
const CLOUD_PAL = {
  soot: [[56, 48, 44], [98, 87, 79], [150, 138, 124]],
  dust: [[110, 96, 76], [150, 133, 107], [190, 175, 146]],
  hot:  [[160, 44, 22], [238, 112, 42], [255, 212, 128]],
};
const cloudLayer = document.createElement('canvas'), cloudQ = [];
const cloudRgb = (a, b, t, k) => `rgb(${(lerp(a[0], b[0], t) * k) | 0},${(lerp(a[1], b[1], t) * k) | 0},${(lerp(a[2], b[2], t) * k) | 0})`;
function billow(x, y, r, heat, k, pal) { cloudQ.push([x, y, r, Math.min(1, Math.max(0, heat)), k, pal]); }
function flushBillows(L) {
  const PASS = [[0, 0, 1, 0], [0.12, 0.16, 0.8, 0], [0.26, 0.34, 0.46, 0.07]];   // offset x, offset y, size, brighten
  for (let s = 0; s < 3; s++) {
    const [ox, oy, sz, br] = PASS[s];
    for (const [x, y, r, heat, k, pal] of cloudQ) {
      if (s === 2 && k < 0.85) continue;           // undersides get no lit top
      L.fillStyle = cloudRgb(CLOUD_PAL[pal][s], CLOUD_PAL.hot[s], heat, Math.min(1, k + br));
      L.beginPath(); L.arc(x - r * ox, y - r * oy, r * sz, 0, Math.PI * 2); L.fill();
    }
  }
  cloudQ.length = 0;
}
function drawMushroom(f, z) {
  const secs = f.t * 120 + lead;
  if (secs > 21) return;
  const [sx, sy] = toScreen(f.x, f.y), R = Math.max(14, f.R * z * 0.9);
  if (sx < -R * 5 || sx > cw + R * 5 || sy < -R || sy > ch + R * 5) return;
  const seed = (f.x * 31 + f.y * 17) | 0, fade = secs < 9 ? 1 : Math.max(0, 1 - (secs - 9) / 9), dis = 1 - fade;
  const gone = (i, j) => hash2(seed, i, j) < dis * 0.75;   // as it fades, billows drop out one by one
  const rise = 1 - Math.exp(-secs / 2.6), ht = R * (0.2 + 2.1 * rise) + secs * R * 0.03;
  const cr = R * (0.3 + 0.6 * (1 - Math.exp(-secs / 2))) + secs * R * 0.012;
  const hot = Math.max(0, 1 - secs / 8), wind = R * 0.05 * secs, dx = u => wind * u * u;   // the wind leans the top over
  const cx = sx + dx(1), cy = sy - ht, sw = R * 0.15 * (0.6 + rise);
  if (secs > 4) {                                  // the haze it leaves, behind it
    const a = Math.min(1, (secs - 4) / 6) * Math.max(0, 1 - Math.max(0, secs - 13) / 8) * 0.32, hr = cr * (1.4 + secs * 0.05);
    const g = ctx.createRadialGradient(cx, cy + cr * 0.4, 0, cx, cy + cr * 0.4, hr);
    g.addColorStop(0, `rgba(120,110,100,${a})`); g.addColorStop(1, 'rgba(120,110,100,0)');
    ctx.save(); ctx.fillStyle = g; ctx.translate(cx, cy + cr * 0.4); ctx.scale(1.5, 1); ctx.translate(-cx, -cy - cr * 0.4);
    ctx.beginPath(); ctx.arc(cx, cy + cr * 0.4, hr, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    const g2 = ctx.createLinearGradient(sx - sw * 4, 0, sx + sw * 4, 0);
    g2.addColorStop(0, 'rgba(110,100,92,0)'); g2.addColorStop(0.5, `rgba(110,100,92,${a * 0.7})`); g2.addColorStop(1, 'rgba(110,100,92,0)');
    ctx.fillStyle = g2; ctx.fillRect(sx - sw * 4 + dx(0.5), cy + cr * 0.3, sw * 8, ht - cr * 0.3);
  }
  // the layer: chunky pixels, a few screen pixels each
  const px = Math.max(2, Math.round(z * 0.3)), s = 1 / px, lw = Math.ceil(cw * s), lh = Math.ceil(ch * s);
  if (cloudLayer.width !== lw || cloudLayer.height !== lh) { cloudLayer.width = lw; cloudLayer.height = lh; }
  const L = cloudLayer.getContext('2d');
  L.setTransform(s, 0, 0, s, 0, 0); L.clearRect(0, 0, cw, ch);
  const skirt = [];                                // the dust skirt rolling out along the ground
  if (secs < 13) {
    const sr = R * (0.25 + 1.05 * (1 - Math.exp(-secs / 1.6))), n = 36, sa = Math.max(0, 1 - Math.max(0, secs - 6) / 7);
    for (let j = 0; j < n; j++) {
      const a = j / n * Math.PI * 2 + hash2(seed, j, 31) * 0.3, d = sr * (0.85 + 0.25 * hash2(seed, j, 32));
      skirt.push([sx + Math.cos(a) * d + dx(0.05), sy + Math.sin(a) * d * 0.42 - R * 0.04, R * (0.19 + 0.08 * hash2(seed, j, 33)) * (0.7 + secs * 0.07) * (0.4 + 0.6 * sa), Math.sin(a)]);
    }
    skirt.sort((p, q) => p[3] - q[3]);
    for (const k of skirt) if (k[3] < 0) billow(k[0], k[1], k[2], hot * 0.3, 0.9, 'dust');
    flushBillows(L);
  }
  const N = 18, top = ht - cr * 0.2;               // the stem: ragged puffs rising from the ground into the cap
  for (let i = 0; i < N; i++) {
    if (gone(i, 70)) continue;
    const u = ((i + secs * 1.2) % N) / N, grow = Math.min(1, u / 0.06 + 0.35);
    const wob = Math.sin(secs * 1.6 + i * 2.1 + u * 6) * sw * 0.7 + (hash2(seed, i, 41) - 0.5) * sw * 0.8;
    const x = sx + wob * (0.3 + u) + dx(u), y = sy - u * top;
    const r = sw * (1.25 - 0.45 * u + 0.6 * Math.pow(1 - u, 4)) * (0.85 + 0.45 * hash2(seed, i, 42)) * grow;
    const heat = hot * (1.3 - u * 0.8);
    billow(x, y, r, heat, (0.86 + 0.08 * u) * (0.9 + 0.16 * hash2(seed, i, 45)), 'soot');
    if (hash2(seed, i, 43) < 0.5) billow(x + (hash2(seed, i, 44) - 0.5) * sw * 2.2, y + sw * 0.3, r * 0.55, heat, 0.82, 'soot');
  }
  flushBillows(L);
  for (const k of skirt) if (k[3] >= 0) billow(k[0], k[1], k[2], hot * 0.3, 0.95, 'dust');
  flushBillows(L);
  // the cap: a fat smoke ring rolling up its outside and in over the top, boiling, with a crown of billows
  const puffs = [], A = 12, B = 4, tube = cr * 0.36, ringR = cr * 0.6;
  for (let a = 0; a < A; a++) for (let b = 0; b < B; b++) {
    if (gone(a * 7 + b, 71)) continue;
    const ang = a / A * Math.PI * 2 + secs * 0.12 + (b & 1) * 0.26, roll = b / B * Math.PI * 2 + secs * 0.85;
    const rad = (ringR + tube * Math.cos(roll)) * (1 + dis * 0.35), up = tube * Math.sin(roll) * 0.85;
    const boil = Math.sin(secs * 1.3 + a * 2.7 + b) * cr * 0.06;
    const r = (1 - dis * 0.35) * cr * (0.27 + 0.16 * hash2(seed, a * 7 + b, 51)), inner = 1 - Math.min(1, rad / (ringR + tube));
    puffs.push([cx + Math.cos(ang) * (rad + boil), cy - up + Math.sin(ang) * rad * 0.3, r, Math.sin(ang) * rad + up * 0.2,
      hot * (0.55 + inner * 1.2 - Math.sin(roll) * 0.25), (Math.sin(roll) < -0.2 ? 0.8 : 0.95) * (0.9 + 0.14 * hash2(seed, a * 7 + b, 54))]);
  }
  for (let j = 0; j < 7; j++) {
    if (gone(j, 72)) continue;
    const ang = j / 7 * Math.PI * 2 - secs * 0.08, d = cr * (0.25 + 0.1 * hash2(seed, j, 52));
    puffs.push([cx + Math.cos(ang) * d, cy - cr * 0.38 + Math.sin(ang) * d * 0.3 - Math.sin(secs + j) * cr * 0.04, cr * (0.3 + 0.08 * hash2(seed, j, 53)),
      Math.sin(ang) * d + cr * 0.05, hot * 0.5, 1]);
  }
  puffs.sort((p, q) => p[3] - q[3]);
  for (const p of puffs) billow(p[0], p[1], p[2], p[4], p[5], 'soot');
  flushBillows(L);
  // light from the fire below, and the glowing heart, painted only onto the smoke
  L.globalCompositeOperation = 'source-atop';
  if (hot > 0) {
    const g = L.createLinearGradient(0, cy + cr * 0.5, 0, cy - cr * 0.4);
    g.addColorStop(0, `rgba(255,120,40,${0.55 * hot})`); g.addColorStop(1, 'rgba(255,120,40,0)');
    L.fillStyle = g; L.fillRect(cx - cr * 2, cy - cr, cr * 4, cr * 1.6);
  }
  const k = Math.max(0, 1 - secs / 11);
  if (k > 0) {
    const g = L.createRadialGradient(cx, cy + cr * 0.05, 0, cx, cy + cr * 0.05, cr * 0.75);
    g.addColorStop(0, `rgba(255,${130 + 80 * k | 0},50,${0.85 * k})`); g.addColorStop(0.55, `rgba(200,60,25,${0.45 * k})`); g.addColorStop(1, 'rgba(120,30,20,0)');
    L.fillStyle = g; L.fillRect(cx - cr, cy - cr, cr * 2, cr * 2);
  }
  L.globalCompositeOperation = 'source-over';
  if (secs < 2.4) {                                // the shockwave: a fast pale ring along the ground
    const e = secs / 2.4, rr = f.R * z * (0.3 + 2.2 * (1 - (1 - e) * (1 - e)));
    ctx.beginPath(); ctx.ellipse(sx, sy, rr, rr * 0.55, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(235,240,245,${0.7 * (1 - e)})`; ctx.lineWidth = Math.max(2, R * 0.05) * (1 - e) + 1; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(sx, sy, rr * 0.93, rr * 0.93 * 0.55, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(160,140,110,${0.35 * (1 - e)})`; ctx.lineWidth = Math.max(4, R * 0.12) * (1 - e); ctx.stroke();
  }
  ctx.save(); ctx.globalAlpha = Math.pow(fade, 0.6); ctx.imageSmoothingEnabled = false;
  ctx.drawImage(cloudLayer, 0, 0, lw, lh, 0, 0, lw * px, lh * px); ctx.restore();
}
