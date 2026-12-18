'use strict';
// ---------- rocket flight: real thrust, mass, gravity and air ----------
// Launch from a ready pad. The rocket starts pointing straight out from the middle of the world, and lifts off
// once the engine pushes harder than gravity pulls. Coming back down inside the rim, falling, is a crash.
function launchRocket(b) {
  const x = b.i % W + 0.5, y = ((b.i / W) | 0) + 0.5;
  const f = { x, y, vx: 0, vy: 0, a: Math.atan2(y - DISK.cy, x - DISK.cx), fuel: b.rocket.fuel, throttle: 1, engine: false,
    landed: true, left: false, orbit: false, t: 0, trail: [[x, y]], n: ++rocketCount, over: FLY_HOME, h: 0, vh: 0 };
  f.pad = b.i; f.home = countryAt(b.i) ? countryAt(b.i).id : null; f.player = PID;
  b.rocket = null; b.launchAt = game.time;         // (the gantry's arms swing back)
  // aboard: settlers and a starter kit, like a truck's, to found a colony wherever it lands (or crew a station)
  const C = countryAt(b.i);
  f.crew = C ? crewFor(C) : 0; f.kit = { wood: 0, stone: 0, iron: 0 };
  if (C && f.crew >= 2) { C.people -= f.crew; f.kit = packKit(C); } else f.crew = 0;
  game.flights.push(f);
  if (PID !== ME) return;                          // (another player's rocket: they fly it from their screen)
  takeRocket(f);
  toast(`${f.crew ? `${f.crew} settlers aboard. ` : ''}${say('Space: engine · E / Q: throttle · A / D: turn · land it on free ground to found a colony',
    'Engine on starts it, ▲ ▼ throttle, ◀ ▶ turn. Land on free ground to found a colony.')}`);
}
let rocketCount = 0;
// The keys you're steering with, as bits on the vehicle (e.in for a truck or boat, f.in for a rocket). They only change
// through a 'steer' command, so every screen of a shared world steps the vehicle the same way.
const IN = { up: 1, down: 2, left: 4, right: 8, max: 16 };
function keyBits(rocket) {
  if (menuOpen) return 0;
  const k = (...ks) => ks.some(q => keys.has(q));
  return (k('arrowup', 'w') || (rocket && k('e')) ? IN.up : 0) | (k('arrowdown', 's') || (rocket && k('q')) ? IN.down : 0)
    | (k('arrowleft', 'a') ? IN.left : 0) | (k('arrowright', 'd') ? IN.right : 0) | (rocket && k('shift') ? IN.max : 0);
}
const steerRef = v => (game.flights.includes(v) ? { v: 'f', id: v.n } : { v: 'e', id: v.id });
let steered = null, steerSent = 0;
// before each sim step: send the keys for what you're driving or flying when they change (and let go of the last one)
function feedSteer() {
  const v = game.flying || game.driving || null, bits = v ? keyBits(v === game.flying) : 0;
  if (steered && steered !== v) { if (steerSent && !steered.done) act({ t: 'steer', ...steerRef(steered), k: 0 }); steered = null; steerSent = 0; }
  if (v && (v !== steered || bits !== steerSent)) { act({ t: 'steer', ...steerRef(v), k: bits }); steered = v; steerSent = bits; }
}
// Space (or the Engine button): light the engine at the throttle setting, or cut it
function toggleEngine(f) {
  f.engine = !f.engine;
  if (f.engine && f.throttle < 0.05) f.throttle = 1;   // lit with the throttle closed: open it, or nothing happens
  if (f.engine && f.fuel <= 0) toast('No fuel left: the engine has nothing to burn');
}
function takeRocket(f) {
  stopFollow(); cam.anim = null;
  game.driving = null; game.flying = f;
  setTool(null); setAiming(false); inspect(null);   // (off the pad now: its card closes)
  if (cam.zoom > 6) cam.zoom = 6;
}
function gravityAt(x, y) {
  const F = CFG.rocket.flight, R = DISK.R, dx = x - DISK.cx, dy = y - DISK.cy, r = Math.max(1e-6, Math.hypot(dx, dy));
  const g = r >= R ? F.mu / (r * r) : F.mu * r / (R * R * R);
  return [-dx / r * g, -dy / r * g, r];
}
// (just past the rim the air is as thin as it is `entryH` up over the map, where a rocket crossing the rim is)
const airAt = r => { const F = CFG.rocket.flight; return r >= DISK.R + F.atm ? 0 : Math.exp(-(Math.max(0, r - DISK.R) + F.entryH) / F.scaleH); };
// a warship flies by the rocket's rules with its own engine, tank and landing limits (CFG.warship.flight)
let shipF = null;
const flightCfg = f => !f || !f.ship ? CFG.rocket.flight
  : shipF || (shipF = { ...CFG.rocket.flight, ...CFG.warship.flight, land: { ...CFG.rocket.flight.land, ...CFG.warship.flight.land } });
const tankOf = f => f && f.ship ? CFG.warship.tank : CFG.rocket.tank;
const vName = f => f.ship ? `Warship ${f.sn}` : `Rocket ${f.n}`;
const rocketMass = f => { const F = flightCfg(f); return F.dry + F.wet * f.fuel / tankOf(f); };
// the shape of the path you're on (gravity alone): periapsis and apoapsis as distances from the middle
function orbitOf(x, y, vx, vy) {
  const mu = CFG.rocket.flight.mu, dx = x - DISK.cx, dy = y - DISK.cy, r = Math.hypot(dx, dy), v2 = vx * vx + vy * vy;
  const eps = v2 / 2 - mu / r, h = dx * vy - dy * vx, rv = dx * vx + dy * vy;
  const ex = ((v2 - mu / r) * dx - rv * vx) / mu, ey = ((v2 - mu / r) * dy - rv * vy) / mu, e = Math.hypot(ex, ey);
  const pe = h * h / mu / (1 + e);
  if (eps >= 0) return { escape: true, pe, e, ex, ey };
  const a = -mu / (2 * eps);
  return { escape: false, pe, ap: a * (1 + e), e, ex, ey, period: 2 * Math.PI * Math.sqrt(a * a * a / mu) };
}
// ---------- flying over a world, and the Moon's pull ----------
// The space round the worlds is seen side-on, but each world's disc is its ground seen from above. So a rocket that
// crosses a rim inward hasn't hit anything: it's now over that map, high up (`h`, shown by its shadow), coming down
// under that world's gravity while it keeps moving across the ground. Where h reaches 0 it touches down: gently, it
// lands; too fast, it crashes. Over the Moon it flies in the Moon's own frame (grid tiles gx, gy), so it stays over
// the same ground as the Moon goes round. Leaving a disc's edge outward puts it back in space.
const FLY_HOME = 1, FLY_MOON = 2;
const moonMu = () => CFG.rocket.flight.moonG * MOON.r * MOON.r;
const homeG = () => CFG.rocket.flight.homeG;
// One small step (h seconds from time t) of a rocket, or of the path ahead. tx, ty: the engine's push across the
// ground or through space; tl: its lift (used only over a world). s.m is its mass. Returns 'touch' when it reaches the ground.
function flyStep(s, h, t, tx, ty, tl) {
  const F = CFG.rocket.flight;
  if (s.over === FLY_MOON) {
    const M = moonAt(t + h);
    if (s.landed) {
      if (tl > F.moonG) { s.landed = false; s.vh = 0; }
      else { [s.x, s.y] = gridToWorldAt(s.gx, s.gy, M); s.vx = M.vx; s.vy = M.vy; return null; }
    }
    // No air on the Moon to stop you sliding across it, and seen from above every push of the engine is partly sideways.
    // So a burning engine's side jets hold it steady: its speed across the ground bleeds away, the faster the harder it
    // burns, and low down (under holdH) most of its push lifts. Coasting, it keeps its speed. To leave, climb past moonTop.
    const low = s.h < F.holdH ? 0.2 + 0.8 * Math.max(0, s.h) / F.holdH : 1;
    const ax = (tx * M.c + ty * M.s) * low, ay = (-tx * M.s + ty * M.c) * low;   // the push, in the Moon's frame
    if (tl > 0) { const d = Math.exp(-F.moonHold * tl * h); s.gvx *= d; s.gvy *= d; }
    s.gvx += ax * h; s.gvy += ay * h;
    // the Moon settles you in (made easy on purpose): your slide across it fades (moonDrag), and you sink no faster
    // than moonG / moonSink (2.5), so coming in over it at a sensible speed you drift down and land by yourself
    const dg = Math.exp(-F.moonDrag * h); s.gvx *= dg; s.gvy *= dg;
    s.gx += s.gvx * h; s.gy += s.gvy * h;
    let av = tl - F.moonG;
    if (s.vh < 0) av -= s.vh * F.moonSink;
    s.vh += av * h; s.h += s.vh * h;
    const lx = s.gx - moonGridX, ly = s.gy - moonGridY;
    s.x = M.x + lx * M.c - ly * M.s; s.y = M.y + lx * M.s + ly * M.c;
    const ux = s.gvx - M.w * ly, uy = s.gvy + M.w * lx;                  // (the ground turns slowly with the Moon)
    s.vx = M.vx + ux * M.c - uy * M.s; s.vy = M.vy + ux * M.s + uy * M.c;
    if (s.h <= 0) return 'touch';
    if (lx * lx + ly * ly > (MOON.r - 0.75) ** 2 && lx * s.gvx + ly * s.gvy > 0) { s.over = 0; return null; }   // off its edge: space again
    if (s.h > F.moonTop && s.vh > 0) {                                  // climbed clear of the Moon: out into space just past its rim, flying away
      const d = Math.hypot(lx, ly), wx = d > 1 ? lx / d : M.c, wy = d > 1 ? ly / d : M.s;   // (from its middle: out along the Moon's own x)
      const ox = wx * M.c - wy * M.s, oy = wx * M.s + wy * M.c, up = Math.max(s.vh, 2);
      s.x = M.x + ox * (MOON.r + 1); s.y = M.y + oy * (MOON.r + 1); s.vx += ox * up; s.vy += oy * up; s.over = 0;
    }
    return null;
  }
  if (s.over === FLY_HOME) {
    const g = homeG();
    if (s.landed) { if (tl <= g) return null; s.landed = false; s.vh = 0; }
    const dens = Math.exp(-Math.max(0, s.h) / F.scaleH), v = Math.hypot(s.vx, s.vy), S = s.ship ? CFG.warship.flight : F;
    let ax = tx, ay = ty;
    if (s.ship && s.h < 10) { const k = 0.25 + 0.075 * Math.max(0, s.h); ax *= k; ay *= k; }   // a warship near the ground: its drive mostly lifts
    if (v > 0) { const d = F.drag * S.airBrake * dens * v / s.m; ax -= s.vx * d; ay -= s.vy * d; }
    s.vx += ax * h; s.vy += ay * h; s.x += s.vx * h; s.y += s.vy * h;
    let av = tl - g;
    if (s.vh < 0) av -= s.vh * S.sink * dens;                           // coming down, the air holds it back
    s.vh += av * h; s.h += s.vh * h;
    if (s.h <= 0) return 'touch';
    const dx = s.x - DISK.cx, dy = s.y - DISK.cy;
    if (dx * dx + dy * dy > DISK.R * DISK.R && dx * s.vx + dy * s.vy > 0) s.over = 0;   // past the rim: in space
    return null;
  }
  // out in space: both worlds pull, and there's air just over your world's rim
  const [gx, gy, r] = gravityAt(s.x, s.y), M = moonAt(t), mx = M.x - s.x, my = M.y - s.y, md = Math.max(1, Math.hypot(mx, my));
  const gm = moonMu() / (md * md);
  let ax = gx + mx / md * gm + tx, ay = gy + my / md * gm + ty;
  const v = Math.hypot(s.vx, s.vy), air = airAt(r);
  if (air > 0 && v > 0) { const d = F.drag * air * v / s.m; ax -= s.vx * d; ay -= s.vy * d; }
  s.vx += ax * h; s.vy += ay * h; s.x += s.vx * h; s.y += s.vy * h;
  const dx = s.x - DISK.cx, dy = s.y - DISK.cy, rr = Math.hypot(dx, dy);
  if (rr < DISK.R && dx * s.vx + dy * s.vy < 0) {                       // over your world's ground again, high up
    s.over = FLY_HOME; s.h = F.entryH; s.vh = (dx * s.vx + dy * s.vy) / rr * F.entrySink;
    return null;
  }
  const M2 = moonAt(t + h), ex = s.x - M2.x, ey = s.y - M2.y;
  if (ex * ex + ey * ey < (MOON.r - 0.75) ** 2) {                       // over the Moon's ground
    const rvx = s.vx - M2.vx, rvy = s.vy - M2.vy, rd = Math.max(1e-6, Math.hypot(ex, ey));
    s.over = FLY_MOON; s.h = F.entryH; s.vh = Math.min(0, (ex * rvx + ey * rvy) / rd) * F.entrySink;
    const lx = ex * M2.c + ey * M2.s, ly = -ex * M2.s + ey * M2.c, ux = rvx * M2.c + rvy * M2.s, uy = -rvx * M2.s + rvy * M2.c;
    s.gx = moonGridX + lx; s.gy = moonGridY + ly; s.gvx = ux + M2.w * ly; s.gvy = uy - M2.w * lx;
  }
  return null;
}
// how a touchdown goes: 'ok', 'fast' (too quick across the ground or down onto it) or 'water'
// the safe touchdown speeds for a vehicle, on the Moon (forgiving) or at home
function landOf(f, moon) { const L = flightCfg(f).land, k = moon ? CFG.rocket.flight.moonLand : 1; return { v: L.v * k, vh: L.vh * k, close: L.close }; }
function touchKind(s) {
  const L = flightCfg(s).land, hs = s.over === FLY_MOON ? Math.hypot(s.gvx, s.gvy) : Math.hypot(s.vx, s.vy);
  const k = s.over === FLY_MOON ? CFG.rocket.flight.moonLand : 1;   // (the Moon forgives a harder touchdown)
  if (hs > L.v * k || -s.vh > L.vh * k) return 'fast';
  if (s.over === FLY_HOME && !s.ship && biome[idx(clamp(Math.floor(s.x), 0, W - 1), clamp(Math.floor(s.y), 0, DISK_H - 1))] === OCEAN) return 'water';
  return 'ok';
}
function touchDown(f) {
  const moon = f.over === FLY_MOON, kind = touchKind(f);
  const at = moon ? [f.gx, f.gy] : [f.x, f.y];                         // (a spot on the Moon is one of its tiles)
  if (f.ship) return shipTouch(f, moon, kind, at);
  if (kind !== 'ok') {
    floatSpace(f.x, f.y, 'Rocket lost', '#ff7a6b');
    tell(f.player ?? 0, kind === 'water' ? `Rocket ${f.n} came down in the ocean and sank.` : `Rocket ${f.n} hit the ground too fast${moon ? ' on the Moon' : ''} and was lost.`);
    game.blasts.push({ x: at[0], y: at[1], t: 0, R: 2.5, life: 1.1, big: false, seed: (at[0] * 31 + at[1] * 17) | 0 });
    return endFlight(f);
  }
  f.landed = true; f.h = 0; f.vh = 0; f.orbit = false;
  if (moon) { f.gvx = f.gvy = 0; } else { f.vx = f.vy = 0; }
  f.trail = [[f.x, f.y]];
  floatSpace(f.x, f.y - 6, moon ? 'ON THE MOON!' : 'LANDED', '#f2c14e');
  asPlayer(f.player ?? 0, () => settleRocket(f, moon));
}
// A rocket down on the ground: on free land its settlers found a colony, with a launch pad where it stands and a
// supply shuttle to the pad it left from; on your own land they join that country. Anywhere else they stay aboard.
function settleRocket(f, moon) {
  const x = Math.floor(moon ? f.gx : f.x), y = Math.floor(moon ? f.gy : f.y), i = idx(clamp(x, 0, W - 1), clamp(y, 0, H - 1));
  const there = countryAt(i), where = moon ? ' on the Moon' : '';
  if (there && there.player === PID) {
    if (f.crew) {
      there.people += f.crew; for (const r in f.kit) there.res[r] += f.kit[r];
      toast(`Rocket ${f.n} landed${where}: its ${f.crew} settlers joined ${there.short}.`);
      f.crew = 0; f.kit = { wood: 0, stone: 0, iron: 0 };
    } else toast(`Rocket ${f.n} landed${where}, in ${there.short}.`);
    return;
  }
  if (owner[i] || f.crew < 2) {
    toast(`Rocket ${f.n} landed${where}${owner[i] ? ', on land that isn\'t yours: its settlers stay aboard' : ''}.${f.fuel > 1 ? ' Light the engine to take off again.' : ''}`);
    return;
  }
  const home = f.pad != null && buildingAt(f.pad) && buildingAt(f.pad).type === 'pad' && isMine(f.pad) ? f.pad : null;
  arriveAs({ tx: x + 0.5, ty: y + 0.5, x: x + 0.5, y: y + 0.5, n: f.crew, kit: f.kit, player: f.player ?? 0, kind: 'rocket', home, rocket: true });
  endFlight(f);                                    // (the rocket stays as its pad's first shuttle)
  if (moon && (f.player ?? 0) === ME && countryAt(i)) viewMoonAt(x + 0.5, y + 0.5);
}
// (screen only, for the one who landed) lock the view onto the Moon, centred on a spot of its ground (grid tiles)
function viewMoonAt(gx, gy) {
  stopFollow(); cam.anim = null; camRide = null;
  followBody('moon', { zoom: Math.max(cam.zoom, 8), quiet: true });
  cam.offX = gx - moonGridX; cam.offY = gy - moonGridY;
  applyFollow();
}
function stepFlight(f, dt) {
  const F = flightCfg(f), k = f.in || 0;          // its pilot's keys (see feedSteer)
  if (k & IN.max) f.throttle = 1;
  if (k & IN.up) f.throttle = Math.min(1, f.throttle + F.throttleRate * dt);
  if (k & IN.down) f.throttle = Math.max(0, f.throttle - F.throttleRate * dt);
  f.a += ((k & IN.right ? 1 : 0) - (k & IN.left ? 1 : 0)) * F.turn * dt;
  const n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n, tank = tankOf(f);
  for (let j = 0; j < n && !f.done; j++) {
    f.m = rocketMass(f);
    let thrust = f.fuel > 0 && f.engine ? F.thrust * f.throttle : 0;
    const burn = thrust / F.ve / F.wet * tank * h * (f.over === FLY_MOON ? F.moonBurn : 1);   // fuel thrown out: mass flow = thrust / exhaust speed (over the Moon the engine runs gentle)
    if (burn > f.fuel) { thrust *= f.fuel / burn; f.fuel = 0; } else f.fuel -= burn;
    f.burning = thrust > 0;
    const acc = thrust / f.m, was = f.over;
    // over the Moon the engine is throttled to its weak gravity: full throttle lifts at moonLift x its pull (a quarter
    // hovers), and pushes across the ground at only moonPush of its strength. Else even a touch of throttle shot it up.
    const moon = f.over === FLY_MOON, frac = thrust > 0 ? acc / (F.thrust / f.m) : 0;
    const push = moon ? acc * F.moonPush : acc, lift = !f.over ? 0 : moon ? frac * F.moonLift * F.moonG : acc * F.lift;
    const ev = flyStep(f, h, game.time - dt + j * h, Math.cos(f.a) * push, Math.sin(f.a) * push, lift);
    if (!f.landed) f.t += h;
    if (ev === 'touch') { touchDown(f); continue; }
    if (was && !f.over) f.left = true;
    if (f.over === FLY_MOON && was !== FLY_MOON) { f.trail = []; floatSpace(f.x, f.y - 6, 'OVER THE MOON', '#cfd6e0'); }
    if (!f.over && Math.hypot(f.x - DISK.cx, f.y - DISK.cy) > DISK.R * F.lost) { endFlight(f); tell(f.player ?? 0, 'The rocket drifted off into deep space.'); return; }
  }
  if (f.landed || f.done) return;
  if (f.over !== FLY_MOON) {                                   // (over the Moon, its trail would smear as the Moon moves)
    const last = f.trail[f.trail.length - 1];
    if (!last || Math.hypot(f.x - last[0], f.y - last[1]) > 3) { f.trail.push([f.x, f.y]); if (f.trail.length > 1500) f.trail.shift(); }
  }
  if (f.over) { f.orbit = false; return; }
  const Mn = moonAt(game.time);                 // (by the Moon its pull bends the path: not an orbit of your world)
  if (Math.hypot(f.x - Mn.x, f.y - Mn.y) < MOON.r * 4) { f.orbit = false; return; }
  const o = orbitOf(f.x, f.y, f.vx, f.vy), r = Math.hypot(f.x - DISK.cx, f.y - DISK.cy), safe = DISK.R + F.atm;
  const inOrbit = !o.escape && r > safe && o.pe > safe;
  if (inOrbit && !f.orbit) {
    f.orbit = true;
    if (!f.everOrbit) { f.everOrbit = true; floatSpace(f.x, f.y - 6, 'IN ORBIT!', '#f2c14e'); tell(f.player ?? 0, `${vName(f)} is in orbit: ${Math.round(o.pe - DISK.R)} to ${Math.round(o.ap - DISK.R)} tiles above the rim, once round every ${Math.round(o.period)} s.`); }
  } else if (!inOrbit) f.orbit = false;
}
function endFlight(f) {
  f.done = true;
  if (game.flying === f) game.flying = null;
}
// where a rocket is drawn: carried on between sim steps at its own speed, so it glides (one parked on the Moon goes round with it)
const rocketSize = z => Math.max(z * 4, 26);   // a rocket and its pad span 4 tiles (never under 26 px)
const shownFlight = f => f.done || (f.landed && f.over !== FLY_MOON) ? [f.x, f.y] : [f.x + f.vx * lead, f.y + f.vy * lead];
function flightStatus(f) {
  const F = CFG.rocket.flight, r = Math.hypot(f.x - DISK.cx, f.y - DISK.cy), o = orbitOf(f.x, f.y, f.vx, f.vy);
  if (f.landed) return f.over === FLY_MOON ? 'On the Moon' : f.left ? 'Landed' : 'On the pad';
  if (f.over === FLY_MOON) return 'Over the Moon';
  if (f.over) return f.left ? 'Coming down' : 'Climbing';
  { const M = moonAt(game.time); if (Math.hypot(f.x - M.x, f.y - M.y) < MOON.r * 4) return 'Near the Moon'; }
  if (f.orbit) return 'In orbit';
  if (o.escape) return 'Escaping the world';
  if (r < DISK.R + F.atm) return 'In the upper air';
  return o.pe < DISK.R ? 'Falling back' : 'Coasting';
}
// The path ahead with the engine off, until it touches down, leaves, or comes round once. Points over the Moon are
// placed on the Moon where it will be then (`ghost`), or, flying over it now, given as its tiles (`grid`).
function predictPath(f) {
  const s = { x: f.x, y: f.y, vx: f.vx, vy: f.vy, over: f.over || 0, h: f.h || 0, vh: f.vh || 0, gx: f.gx, gy: f.gy, gvx: f.gvx, gvy: f.gvy, landed: false, m: rocketMass(f), ship: !!f.ship };
  const pts = [], grid = s.over === FLY_MOON;
  let t = game.time, ang = 0, prev = Math.atan2(s.y - DISK.cy, s.x - DISK.cx), ghost = null, entry = null;
  const put = () => pts.push(s.over === FLY_MOON ? (grid ? [s.gx, s.gy] : gridToWorldAt(s.gx, s.gy, ghost)) : [s.x, s.y]);
  for (let k = 0; k < 4000; k++) {
    const h = s.over ? 0.1 : 0.2, was = s.over;
    const ev = flyStep(s, h, t, 0, 0, 0);
    t += h;
    if (s.over === FLY_MOON && was !== FLY_MOON && !grid) ghost = moonAt(t);
    if (grid && s.over !== FLY_MOON) return { pts, end: 'away', grid };       // flies off the Moon's edge
    // from space, where it comes down over a world's rim: re-entry at home, arrival on the Moon. The path goes on over
    // the ground from there, to where it touches down (`entry` marks the spot, and `first` the point it is at)
    if (!was && s.over) { put(); entry = { first: pts.length - 1, t: t - game.time, moon: s.over === FLY_MOON }; continue; }
    if (entry && was && !s.over) { put(); return { pts, end: 'skip', entry, grid, ghost, t: t - game.time }; }   // too fast: back out to space
    if (k % 3 === 0) put();
    if (ev === 'touch') {
      put();
      const across = s.over === FLY_MOON ? Math.hypot(s.gvx, s.gvy) : Math.hypot(s.vx, s.vy);
      return { pts, end: 'land', kind: touchKind(s), across, down: Math.max(0, -s.vh), entry, grid, ghost, t: t - game.time };
    }
    if (!s.over) {
      const a = Math.atan2(s.y - DISK.cy, s.x - DISK.cx);
      let da = a - prev; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
      ang += da; prev = a;
      if (Math.abs(ang) > 2 * Math.PI) return { pts, end: 'loop', grid, ghost };
      if (Math.hypot(s.x - DISK.cx, s.y - DISK.cy) > DISK.R * 12) return { pts, end: 'away', grid, ghost };
    }
  }
  return { pts, end: 'more', grid, ghost };
}
// the air: a thin blue halo round the rim, fading out where the air ends
function drawAtmosphere(z) {
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  const F = CFG.rocket.flight, [sx, sy] = toScreen(DISK.cx, DISK.cy), R = DISK.R * z, A = (DISK.R + F.atm) * z;
  if (A - R < 3) return;
  const g = ctx.createRadialGradient(sx, sy, R, sx, sy, A);
  g.addColorStop(0, 'rgba(150,200,255,0.30)'); g.addColorStop(0.3, 'rgba(130,180,255,0.12)'); g.addColorStop(1, 'rgba(110,160,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(sx, sy, A, 0, Math.PI * 2); ctx.arc(sx, sy, R, 0, Math.PI * 2, true); ctx.fill('evenodd');
}
// ---------- rocket effects: flames, smoke, launch billows, Moon dust, steering puffs, venting ----------
// All drawn on this screen only (they never touch the shared world): a list of soft puffs, each in world tiles,
// or in the Moon's tiles (m) so dust stays on its ground as it goes round.
const RFX = { list: [], last: 0 };
function puff(x, y, vx, vy, life, r0, r1, col, a, o = {}) {
  if (RFX.list.length > 1800) return;
  RFX.list.push({ x, y, vx, vy, t: 0, life, r0, r1, col, a, drag: o.drag ?? 1.2, rise: o.rise || 0, hot: o.hot || 0, m: !!o.m });
}
const frnd = (a, b) => a + Math.random() * (b - a);
// air round a rocket, 0..1 (smoke only shows where there's air to carry it)
function airAround(f) {
  if (f.over === FLY_MOON) return 0;
  if (f.over) return Math.exp(-Math.max(0, f.h || 0) / CFG.rocket.flight.scaleH);
  return airAt(Math.hypot(f.x - DISK.cx, f.y - DISK.cy));
}
// what a rocket throws off this frame
function rocketEmit(f, z, dt) {
  const size = rocketSize(z), sc = size / (4 * z), fx = Math.cos(f.a), fy = Math.sin(f.a), nx = -fy, ny = fx;
  const [px, py] = shownFlight(f), tail = size * 0.42 / z, bx = px - fx * tail, by = py - fy * tail;
  const air = airAround(f), thr = f.burning ? f.throttle : 0, rate = (r) => { let n = r * dt; let k = Math.floor(n); if (Math.random() < n - k) k++; return k; };
  if (thr > 0) {
    // the fire: sparks thrown out of each engine bell, in the size the rocket is drawn (bigger the higher it is over a map)
    const big = size * (1 + (f.over ? clamp(f.h || 0, 0, 90) : 0) / 90), L = rocketFire(px, py, fx, fy, big, z, thr, air, f.vx, f.vy, dt);
    // exhaust smoke: thick, white and billowing low down, thinning out with the air. Born at the end of the flame and
    // left where it was made, so the rocket draws a trail of smoke behind it through the sky until the air runs out.
    for (let k = rate(110 * thr * Math.min(1, air * 2)); k > 0; k--) {
      const d = L * frnd(0.55, 0.95), s = frnd(4, 9) * sc, j = frnd(-1, 1) * 4.5 * sc, j2 = frnd(-1, 1) * 4.5 * sc;
      puff(bx - fx * d + nx * frnd(-0.3, 0.3) * sc, by - fy * d + ny * frnd(-0.3, 0.3) * sc, -fx * s + nx * j + fx * j2 * 0.3 + f.vx * 0.06, -fy * s + ny * j + fy * j2 * 0.3 + f.vy * 0.06,
        frnd(5, 8), 0.5 * sc, frnd(2.2, 3.6) * sc, frnd(205, 242), 0.7 * Math.min(1, air * 2.5), { hot: 0.1, drag: 1.4 });
    }
    // lifting off its pad: clouds blast out sideways through the flame trench and roll across the ground, with sparks at ignition
    if (f.over === FLY_HOME && !f.left && (f.h || 0) < 14) {
      const near = 1 - (f.h || 0) / 14, gx = f.pad != null ? f.pad % W + 0.5 : px, gy = f.pad != null ? ((f.pad / W) | 0) + 0.5 + 1.2 * sc : py;
      for (let k = rate(150 * thr * near); k > 0; k--) {
        const side = Math.random() < 0.5 ? -1 : 1, s = frnd(12, 34) * sc;
        puff(gx + side * frnd(0.5, 1.5) * sc, gy + frnd(-0.4, 0.4) * sc, side * s, frnd(-4, 2) * sc, frnd(5, 9), 0.9 * sc, frnd(4, 7) * sc, frnd(215, 245), 0.8,
          { hot: 0.12, drag: 1.1, rise: -0.25 * sc });
      }
      if ((f.h || 0) < 2) for (let k = rate(120 * thr), side; k > 0; k--) {
        side = Math.random() < 0.5 ? -1 : 1;
        const v = frnd(25, 60) * sc;
        FIRE.list.push({ x: gx + side * 0.8 * sc, y: gy, vx: side * v, vy: frnd(-0.4, 0.2) * v, t: 0, life: frnd(0.25, 0.6), r: 0.12 * sc, vac: 0 });
      }
    }
    // low over the Moon: the engine blasts the dust out in a ring under it (no air: it flies and falls, no smoke)
    if (f.over === FLY_MOON && (f.h || 0) < 20) {
      const near = 1 - (f.h || 0) / 20;
      for (let k = rate(170 * Math.max(thr, 0.35) * near); k > 0; k--) {
        const ang = Math.random() * Math.PI * 2, s = frnd(8, 20) * sc;
        puff(f.gx + Math.cos(ang) * 0.6 * sc, f.gy + Math.sin(ang) * 0.6 * sc, Math.cos(ang) * s, Math.sin(ang) * s, frnd(1, 2),
          0.4 * sc, frnd(1.4, 2.4) * sc, frnd(150, 180), 0.7, { m: true, drag: 2 });
      }
    }
  }
  // steering: puffs from the jets by the nose, out the side away from the turn
  const turn = ((f.in || 0) & IN.right ? 1 : 0) - ((f.in || 0) & IN.left ? 1 : 0);
  if (turn && !f.landed) {
    const tip = size * 0.36 / z, tx = px + fx * tip, ty = py + fy * tip;
    for (let k = rate(30); k > 0; k--) {
      const s = frnd(5, 9) * sc;
      puff(tx - nx * turn * 0.25 * sc, ty - ny * turn * 0.25 * sc, -nx * turn * s + f.vx, -ny * turn * s + f.vy, frnd(0.35, 0.6), 0.12 * sc, 0.6 * sc, 240, 0.8, { drag: 3 });
    }
    const bt = size * 0.3 / z, ux = px - fx * bt, uy = py - fy * bt;   // and the jets by the tail, out the other side
    for (let k = rate(30); k > 0; k--) {
      const s = frnd(5, 9) * sc;
      puff(ux + nx * turn * 0.25 * sc, uy + ny * turn * 0.25 * sc, nx * turn * s + f.vx, ny * turn * s + f.vy, frnd(0.35, 0.6), 0.12 * sc, 0.6 * sc, 240, 0.8, { drag: 3 });
    }
  }
}
// a rocket waiting on its pad vents white vapour off its side, now and then (fuelling, more once it's full)
function padVent(b, z, dt, ready) {
  const size = rocketSize(z), sc = size / (4 * z), x = b.i % W + 0.5 + (37 - 32) / 64 * size / z, y = ((b.i / W) | 0) + 0.5 + (24 - 32) / 64 * size / z;
  if (Math.random() < dt * (ready ? 5 : 2)) puff(x, y, frnd(2, 4) * sc, frnd(-1.5, 0.5) * sc, frnd(0.8, 1.5), 0.08 * sc, 0.45 * sc, 245, 0.45, { drag: 1.5 });
}
// The fire: hot sparks thrown out of the engine bells, each in world tiles with the rocket's own speed added (so the
// flame stays on the rocket), fading white, yellow, orange, red; blue-white out of the air. Drawn into a coarse layer
// so it stays pixel art. Screen-only, like the smoke.
const FIRE = { list: [], noz: [] }, FIRE_AIR = ['#fffdf2', '#fff3b8', '#ffd86a', '#ffae3c', '#f77a2c', '#d8462a', '#8a2a1c'],
  FIRE_VAC = ['#ffffff', '#f0f8ff', '#d4e8ff', '#a9cbff', '#8aa4ff', '#6a70e0', '#3a3a8a'];
const ENGINES = [-3, 0, 3];   // the Steel Ship's engine bells: pixels across its 64-pixel box, at row 56
// throw out this frame's sparks for one rocket (centre px,py in tiles, nose along fx,fy, drawn `size` px); the flame's length in tiles
function rocketFire(px, py, fx, fy, size, z, thr, air, vx, vy, dt) {
  const s = size / 64, vac = 1 - air, nx = -fy, ny = fx, L = (16 + 30 * thr) * 1.8 * (1 + vac * 0.3) * s / z, life = 0.24, sp = L / life;
  const tail = 24 * s / z, w = 6 * s / z;
  for (const e of ENGINES) {
    const ex = px - fx * tail + nx * e * s / z, ey = py - fy * tail + ny * e * s / z;
    FIRE.noz.push({ x: ex, y: ey, fx, fy, L, w, thr, air });
    let n = 420 * thr * dt, k = Math.floor(n); if (Math.random() < n - k) k++;
    for (; k > 0 && FIRE.list.length < 2000; k--) {
      const j = frnd(-0.5, 0.5) * w, spread = frnd(-1, 1) * (0.1 + 0.25 * vac), v = sp * frnd(0.75, 1.1);
      const pvx = (-fx + nx * spread) * v + vx, pvy = (-fy + ny * spread) * v + vy, u = Math.random() * dt;   // (born somewhere in this frame: a steady stream, not clumps)
      FIRE.list.push({ x: ex + nx * j + (pvx - vx) * u, y: ey + ny * j + (pvy - vy) * u, vx: pvx, vy: pvy,
        t: u / life, life: life * frnd(0.7, 1.25), r: w * frnd(0.32, 0.55) * (1 + vac * 0.2), vac });
    }
  }
  return L;
}
const fireBuf = document.createElement('canvas'), fireG = fireBuf.getContext('2d');
function drawFire(z, dt) {
  for (const p of FIRE.list) { p.t += dt / p.life; p.x += p.vx * dt; p.y += p.vy * dt; }
  FIRE.list = FIRE.list.filter(p => p.t < 1);
  const noz = FIRE.noz; FIRE.noz = [];
  if (!FIRE.list.length && !noz.length) return;
  const toScreen = toScreenRaw;
  ctx.globalCompositeOperation = 'lighter';         // a soft glow round each engine
  for (const n of noz) {
    const [cx, cy] = toScreen(n.x - n.fx * n.L * 0.35, n.y - n.fy * n.L * 0.35), R = n.L * z * (0.7 + 0.1 * Math.random());
    if (cx < -R || cy < -R || cx > cw + R || cy > ch + R) continue;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    g.addColorStop(0, n.air > 0.4 ? `rgba(255,170,70,${0.3 * n.thr})` : `rgba(150,185,255,${0.25 * n.thr})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  const k = Math.max(1, Math.round(rocketSize(z) / 48)), bw = Math.ceil(cw / k) + 1, bh = Math.ceil(ch / k) + 1, b = fireG;
  if (fireBuf.width !== bw || fireBuf.height !== bh) { fireBuf.width = bw; fireBuf.height = bh; } else b.clearRect(0, 0, bw, bh);
  b.globalCompositeOperation = 'lighter';
  let any = false;
  for (const p of FIRE.list) {
    const [sx, sy] = toScreen(p.x, p.y), r = Math.max(0.7, p.r * z * (1 + p.t * 1.6) / k);
    if (sx < -40 || sy < -40 || sx > cw + 40 || sy > ch + 40) continue;
    const pal = p.vac > 0.8 ? FIRE_VAC : FIRE_AIR;   // (blue only once the air is almost gone)
    b.globalAlpha = p.t < 0.6 ? 0.55 : 0.55 * (1 - p.t) / 0.4;
    b.fillStyle = pal[Math.min(pal.length - 1, Math.floor(p.t * pal.length))];
    b.beginPath(); b.arc(sx / k, sy / k, r, 0, Math.PI * 2); b.fill(); any = true;
  }
  b.globalAlpha = 1;
  for (const n of noz) {                            // a white-hot core in each bell, with shock diamonds in thick air
    const [cx, cy] = toScreen(n.x, n.y), len = n.L * z * 0.32 / k, hw = n.w * z * 0.42 / k, X = cx / k, Y = cy / k;
    const [tx, ty] = toScreen(n.x - n.fx, n.y - n.fy), dl = Math.hypot(tx - cx, ty - cy) || 1, ex = (tx - cx) / dl, ey = (ty - cy) / dl, ax = -ey, ay = ex;
    b.fillStyle = n.air > 0.4 ? '#fffbe6' : '#ffffff';
    b.beginPath(); b.moveTo(X - ax * hw, Y - ay * hw); b.lineTo(X + ex * len, Y + ey * len); b.lineTo(X + ax * hw, Y + ay * hw); b.closePath(); b.fill();
    if (n.air > 0.3 && n.thr > 0.6) for (let q = 1; q <= 3; q++) {
      const d = n.L * z * (0.3 + 0.16 * q) / k, r = Math.max(0.6, n.w * z * (0.38 - q * 0.07) / k) * (0.85 + 0.3 * Math.random()), dx = X + ex * d, dy = Y + ey * d;
      b.globalAlpha = 0.9 - q * 0.18; b.fillStyle = '#fffef0';
      b.beginPath(); b.moveTo(dx + ex * r * 1.6, dy + ey * r * 1.6); b.lineTo(dx + ax * r, dy + ay * r); b.lineTo(dx - ex * r * 1.6, dy - ey * r * 1.6); b.lineTo(dx - ax * r, dy - ay * r); b.closePath(); b.fill();
    }
    b.globalAlpha = 1; any = true;
  }
  b.globalCompositeOperation = 'source-over';
  if (!any) return;
  const sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
  ctx.drawImage(fireBuf, 0, 0, bw * k, bh * k);
  ctx.imageSmoothingEnabled = sm;
}
function stepRfx() {
  const now = performance.now(), dt = RFX.last ? Math.min(0.1, (now - RFX.last) / 1000) : 0;
  RFX.last = now;
  for (const p of RFX.list) {
    p.t += dt / p.life;
    const k = Math.exp(-p.drag * dt);
    p.vx *= k; p.vy = p.vy * k + p.rise * dt * 4;
    p.x += p.vx * dt; p.y += p.vy * dt;
  }
  RFX.list = RFX.list.filter(p => p.t < 1);
  return dt;
}
function drawRfx(z) {
  for (const p of RFX.list) {
    const [sx, sy] = p.m ? toScreenRaw(...moonToWorld(p.x, p.y)) : toScreenRaw(p.x, p.y);
    const e = 1 - (1 - p.t) ** 4, r = (p.r0 + (p.r1 - p.r0) * e) * z;   // (billows out fast, then hangs)
    if (sx < -r || sy < -r || sx > cw + r || sy > ch + r) continue;
    const a = p.a * (1 - p.t) ** 1.3 * Math.min(1, p.t * 12);
    const hot = p.t < p.hot ? 1 - p.t / p.hot : 0, c = p.col;   // fresh exhaust smoke glows orange for a moment
    const R = Math.round(c + (255 - c) * hot), G = Math.round(c + (170 - c) * hot), B = Math.round(c + (90 - c) * hot);
    if (r > 5) {                                   // a shaded underside, so the clouds look round and heavy
      ctx.fillStyle = `rgba(${c - 70},${c - 66},${c - 60},${(a * 0.5).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(sx + r * 0.16, sy + r * 0.22, r * 0.92, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = `rgba(${R},${G},${B},${a.toFixed(3)})`;
    ctx.beginPath(); ctx.arc(sx, sy, Math.max(0.8, r), 0, Math.PI * 2); ctx.fill();
    if (r > 4) {                                   // a lit top on the bigger puffs, so they read as round clouds
      ctx.fillStyle = `rgba(255,255,255,${(a * 0.35).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(sx - r * 0.25, sy - r * 0.3, r * 0.55, 0, Math.PI * 2); ctx.fill();
    }
  }
}
// The flame, in the rocket's own frame (nose up, the box `size` across): a bright core, an orange body and a soft glow;
// in thick air it's tight with shock diamonds in it, in vacuum it fans out into a wide pale plume. The two
// boosters burn beside it, smaller.
function drawFlame(size, thr, air) {
  const vac = 1 - air, t = performance.now() / 1000;
  const flick = () => 0.88 + Math.random() * 0.24;
  const one = (x0, w0, L, core) => {
    const y0 = size * 0.375, spread = w0 * (1 + vac * 2.2);
    ctx.globalCompositeOperation = 'lighter';
    // glow
    const g = ctx.createRadialGradient(x0, y0 + L * 0.25, 0, x0, y0 + L * 0.25, L * 0.75);
    g.addColorStop(0, `rgba(255,170,80,${0.35 * thr})`); g.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x0, y0 + L * 0.25, L * 0.75, 0, Math.PI * 2); ctx.fill();
    // body: orange in air, pale blue-white in vacuum
    const b = ctx.createLinearGradient(0, y0, 0, y0 + L);
    b.addColorStop(0, vac > 0.5 ? 'rgba(220,235,255,0.9)' : 'rgba(255,200,90,0.95)');
    b.addColorStop(0.45, vac > 0.5 ? 'rgba(150,180,255,0.45)' : 'rgba(255,120,40,0.75)');
    b.addColorStop(1, 'rgba(255,80,30,0)');
    ctx.fillStyle = b;
    ctx.beginPath(); ctx.moveTo(x0 - w0 / 2, y0);
    ctx.quadraticCurveTo(x0 - spread, y0 + L * 0.45, x0, y0 + L);
    ctx.quadraticCurveTo(x0 + spread, y0 + L * 0.45, x0 + w0 / 2, y0); ctx.closePath(); ctx.fill();
    // core
    const cl = L * (0.35 + 0.15 * air);
    ctx.fillStyle = 'rgba(255,250,225,0.95)';
    ctx.beginPath(); ctx.moveTo(x0 - w0 * 0.32, y0); ctx.quadraticCurveTo(x0, y0 + cl * 1.1, x0 + w0 * 0.32, y0); ctx.closePath(); ctx.fill();
    // shock diamonds: bright knots down a hard-running flame in the air
    if (core && air > 0.3 && thr > 0.6) {
      for (let k = 1; k <= 3; k++) {
        const dy = y0 + L * (0.18 + 0.17 * k), d = w0 * (0.42 - k * 0.08) * (0.9 + 0.2 * Math.sin(t * 40 + k));
        ctx.fillStyle = `rgba(255,255,235,${0.75 - k * 0.15})`;
        ctx.beginPath(); ctx.moveTo(x0, dy - d * 1.5); ctx.lineTo(x0 + d, dy); ctx.lineTo(x0, dy + d * 1.5); ctx.lineTo(x0 - d, dy); ctx.closePath(); ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  };
  const L = size * (0.55 + 1.1 * thr) * (1 + vac * 0.5);
  one(-size * 0.047, size * 0.05, L * 0.75 * flick(), false);
  one(size * 0.047, size * 0.05, L * 0.75 * flick(), false);
  one(0, size * 0.14, L * flick(), true);
}
const drawRocketImg = size => {
  if (!RAS.rocket) return;
  const img = size * dpr > 70 ? RAS.rocket[0] : RAS.rocket[1], sm = ctx.imageSmoothingEnabled;
  if (PIXEL_ART.has('rocket')) ctx.imageSmoothingEnabled = size * dpr < img.width;
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.imageSmoothingEnabled = sm;
};
let flyPred = null;   // (the path drawn for the rocket you fly: only for the camera, never part of the game)
function drawFlights(z) {
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  const fdt = stepRfx(); RFX.dt = fdt;
  for (const f of game.flights) if (!f.done && !f.ship && (!f.landed || f.burning)) rocketEmit(f, z, fdt);
  drawRfx(z);
  drawFire(z, fdt);
  for (const f of game.flights) {
    if (f.done) continue;
    const mine = game.flying === f;
    if (f.trail.length > 1) {                       // where it has been
      ctx.beginPath();
      f.trail.forEach((q, k) => { const [sx, sy] = toScreen(q[0], q[1]); k ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
      const [ex, ey] = toScreen(...shownFlight(f)); ctx.lineTo(ex, ey);
      ctx.strokeStyle = mine ? 'rgba(242,193,78,0.55)' : 'rgba(242,193,78,0.25)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    if (!f.landed && (mine || f.orbit)) {          // where it is going: a dotted line
      const P = predictPath(f), at = P.grid ? (x, y) => toScreen(...moonToWorld(x, y)) : toScreen;
      const land = P.end === 'land', L = landOf(f, P.grid || !!(P.entry && P.entry.moon)), E = P.entry;
      // how the touchdown goes: green gently, gold a little too fast, red too fast (or the ocean)
      const worst = land ? Math.max(P.across / L.v, P.down / L.vh) : 0;
      const good = land && P.kind === 'ok', close = land && P.kind === 'fast' && worst <= L.close;
      const xCol = good ? '#7be08a' : close ? '#f2c14e' : '#ff7a6b';
      if (mine) flyPred = { P, f };
      if (P.ghost && mine) {                        // the Moon where it will be when you get there
        const [gx, gy] = toScreen(P.ghost.x, P.ghost.y);
        ctx.setLineDash([6, 6]); ctx.strokeStyle = 'rgba(207,214,224,0.55)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(gx, gy, MOON.r * z, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      }
      // the dots: pale blue through space; over the ground (after re-entry, or flying over it now) the colour of
      // how it will land, dark-rimmed to show on the map, and orange if it skips back out
      const spaceCol = mine ? 'rgba(200,230,255,0.85)' : 'rgba(200,230,255,0.35)';
      const groundCol = land ? (good ? 'rgba(123,224,138,0.9)' : close ? 'rgba(242,193,78,0.9)' : 'rgba(255,122,107,0.9)') : 'rgba(255,190,120,0.9)';
      const dot = mine ? 2 : 1.4, first = E ? E.first : f.over ? 0 : Infinity;
      for (let k = 0; k < P.pts.length; k += 2) {
        const [sx, sy] = at(P.pts[k][0], P.pts[k][1]), ground = k >= first;
        if (ground) { ctx.fillStyle = 'rgba(4,6,12,0.6)'; ctx.fillRect(sx - dot / 2 - 1, sy - dot / 2 - 1, dot + 2, dot + 2); }
        ctx.fillStyle = ground ? (mine ? groundCol : 'rgba(255,190,120,0.4)') : spaceCol;
        ctx.fillRect(sx - dot / 2, sy - dot / 2, dot, dot);
      }
      const label = (lines, x, y, align) => {       // a line or two of text by a mark, dark-edged to read over anything
        ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(4,6,12,0.85)';
        lines.forEach(([txt, col, small], k) => {
          ctx.font = `600 ${small ? 10 : 11}px 'Segoe UI', Arial, sans-serif`;
          const ly = y + (k - (lines.length - 1) / 2) * 13;
          ctx.strokeText(txt, x, ly); ctx.fillStyle = col; ctx.fillText(txt, x, ly);
        });
      };
      if (E && !f.over && P.pts[E.first]) {          // where it comes down over a world's rim: a glowing ring
        const [cx, cy] = at(...P.pts[E.first]), q = mine ? 7 : 4.5;
        ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(4,6,12,0.8)'; ctx.beginPath(); ctx.arc(cx, cy, q, 0, Math.PI * 2); ctx.stroke();
        ctx.lineWidth = 2.5; ctx.strokeStyle = E.moon ? '#cfd6e0' : '#ffa64d'; ctx.stroke();
        ctx.fillStyle = E.moon ? 'rgba(235,240,248,0.9)' : 'rgba(255,220,150,0.9)'; ctx.beginPath(); ctx.arc(cx, cy, q * 0.35, 0, Math.PI * 2); ctx.fill();
        if (mine) {
          const [ox, oy] = E.moon ? at(P.ghost.x, P.ghost.y) : toScreen(DISK.cx, DISK.cy), out = Math.atan2(cy - oy, cx - ox);
          label([[`${E.moon ? 'Arrival' : 'Re-entry'} in ${Math.ceil(E.t)} s`, E.moon ? '#e6ebf2' : '#ffc07a']],
            cx + Math.cos(out) * (q + 8), cy + Math.sin(out) * (q + 8), Math.cos(out) < -0.3 ? 'right' : Math.cos(out) > 0.3 ? 'left' : 'center');
        }
      }
      if (land && P.pts.length) {                   // an X where it will touch down, with how fast it will be going
        const [cx, cy] = at(...P.pts[P.pts.length - 1]), q = mine ? 8 : 5;
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(4,6,12,0.8)'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(cx - q, cy - q); ctx.lineTo(cx + q, cy + q); ctx.moveTo(cx + q, cy - q); ctx.lineTo(cx - q, cy + q); ctx.stroke();
        ctx.strokeStyle = xCol; ctx.lineWidth = 2.5; ctx.stroke(); ctx.lineCap = 'butt';
        if (mine) {
          const speeds = `across ${P.across.toFixed(1)} · falling ${P.down.toFixed(1)} (safe under ${L.v})`;
          const head = P.kind === 'water' ? 'Ocean: it would sink' : good ? `Lands gently in ${Math.ceil(P.t)} s`
            : `${close ? 'Still too fast' : 'Way too fast'}: ${Math.max(P.across, P.down).toFixed(1)}`;
          const hud = document.getElementById('flight-hud'), edge = hud && hud.style.display !== 'none' ? hud.getBoundingClientRect().left : cw, right = cx + q + 220 < edge;
          label([[head, P.kind === 'water' ? '#ff9a8a' : good ? '#7be08a' : close ? '#f2c14e' : '#ff9a8a'], [speeds, '#cfd6e0', true]],
            right ? cx + q + 6 : cx - q - 6, cy, right ? 'left' : 'right');
        }
      }
      if (P.end === 'skip' && mine && P.pts.length) {   // too fast and too shallow: the air can't hold it, and it leaves again
        const [cx, cy] = at(...P.pts[P.pts.length - 1]);
        ctx.fillStyle = '#ffa64d'; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
        label([['Skips back out to space', '#ffc07a'], ['come in steeper, or slow down', '#cfd6e0', true]], cx + 10, cy, 'left');
      }
      const o = orbitOf(f.x, f.y, f.vx, f.vy);
      if (mine && !f.over && o.e > 0.02 && Math.hypot(f.x - DISK.cx, f.y - DISK.cy) > DISK.R) {   // mark the high and low points
        const ux = o.ex / o.e, uy = o.ey / o.e;
        const marks = o.pe > DISK.R ? [['Pe', o.pe, 1]] : [];   // (a low point under the rim: it comes down first, shown by re-entry)
        if (!o.escape) marks.push(['Ap', o.ap, -1]);
        for (const [lbl, d, sgn] of marks) {
          const [mx, my] = toScreen(DISK.cx + ux * d * sgn, DISK.cy + uy * d * sgn);
          if (mx < -40 || my < -40 || mx > cw + 40 || my > ch + 40) continue;
          ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.arc(mx, my, 3.5, 0, Math.PI * 2); ctx.fill();
          ctx.font = "600 11px 'Segoe UI', Arial, sans-serif"; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(4,6,12,0.85)';
          const txt = `${lbl} ${Math.round(d - DISK.R)}`;
          ctx.strokeText(txt, mx + 6, my); ctx.fillStyle = '#fff'; ctx.fillText(txt, mx + 6, my);
        }
      }
    }
    const [sx, sy] = toScreen(...shownFlight(f)), hgt = f.over ? clamp(f.h || 0, 0, 90) : 0;   // (drawn no higher than 90 up)
    const size = rocketSize(z) * (1 + hgt / 90), rot = f.a + Math.PI / 2 + (cam.rot || 0);
    if (f.over && (hgt > 0.3 || f.landed)) {        // its shadow on the ground: further off the higher it is
      const off = Math.min(hgt * Math.max(z, 1.2) * 0.3, rocketSize(z) * 2.2), sh = f.ship ? shipUnit(z) * 14 : rocketSize(z) * 0.32;
      ctx.save(); ctx.translate(sx + off * 0.7, sy + off); ctx.rotate(rot);
      ctx.fillStyle = `rgba(0,0,0,${clamp(0.5 - hgt / 250, 0.25, 0.5)})`;
      ctx.beginPath(); ctx.ellipse(0, 0, sh * 0.45, sh * 1.35, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    const heat = f.over === FLY_HOME && !f.landed ? Math.exp(-Math.max(0, f.h) / CFG.rocket.flight.scaleH) * Math.hypot(f.vx, f.vy) ** 3 / 4000 : 0;
    if (heat > 0.05) {                               // hot re-entry: the air it pushes through glows round it
      const hr = size * (0.9 + Math.min(heat, 3) * 0.35), a = Math.min(0.85, heat * 0.5);
      const gl = ctx.createRadialGradient(sx, sy, 0, sx, sy, hr);
      gl.addColorStop(0, `rgba(255,236,190,${a})`); gl.addColorStop(0.45, `rgba(255,150,60,${a * 0.7})`); gl.addColorStop(1, 'rgba(255,90,30,0)');
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(sx, sy, hr, 0, Math.PI * 2); ctx.fill();
    }
    if (f.ship) {                                    // the warship: its engines and steering jets lit by its pilot's keys
      const k = f.in || 0, img = WARSHIP.paint({ t: game.time, thrust: f.burning ? Math.max(0.15, f.throttle) : 0, lit: true,
        turn: (k & IN.right ? 1 : 0) - (k & IN.left ? 1 : 0), heat: Math.max(f.burning ? 0.3 : 0.1, f.heat || 0),
        aim: shipAim(f, sx, sy), fire: !!(f.las && f.las.on) });
      WARSHIP.stamp(img, sx, sy, f.a + (cam.rot || 0), shipUnit(z) * (1 + hgt / 90));
    } else {
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(rot);
      drawRocketImg(size);                           // (its fire is drawn under it, by drawFire)
      ctx.restore();
    }
    if (!mine && (f.player ?? 0) === ME) {           // one of yours, parked: a pulsing ring and a label to click to fly it again
      const pr = Math.max(size * 0.75, 16) + Math.sin(performance.now() / 300) * 2;
      ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(242,193,78,0.85)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(sx, sy, pr, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.font = "600 11px 'Segoe UI', Arial, sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      const txt = `${vName(f)} · ${say('click', 'tap')} to fly`;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(4,6,12,0.85)'; ctx.strokeText(txt, sx, sy + pr + 4);
      ctx.fillStyle = '#f2c14e'; ctx.fillText(txt, sx, sy + pr + 4);
    }
  }
}
// ---------- space stations ----------
// A rocket in orbit becomes a station: it keeps that orbit, houses people and stores goods, and the pad that
// launched it keeps it supplied (see launchSupply).
let stationCount = 0;
const stationCap = st => CFG.station.cap * st.level;
const shownOrbit = st => [st.x + st.vx * lead, st.y + st.vy * lead];
function makeStation(f) {
  if (!f || !f.orbit) return toast('Get the rocket into a stable orbit first (periapsis above the air)');
  let home = liveCountry(f.home ?? -1), pad = f.pad != null ? buildingAt(f.pad) : null;
  if (!home) home = PID === ME && !NET.on ? activeCountry() : myCountries(PID)[0] || null;
  if (!pad || pad.type !== 'pad' || countryAt(pad.i) !== home) pad = game.buildings.find(b => b.type === 'pad' && countryAt(b.i) === home) || null;
  const st = { orbital: true, n: ++stationCount, player: f.player ?? 0, x: f.x, y: f.y, vx: f.vx, vy: f.vy, home: home ? home.id : null, pad: pad ? pad.i : null,
    people: f.crew || 0, level: 1, res: { wood: f.kit?.wood || 0, stone: f.kit?.stone || 0, iron: f.kit?.iron || 0 }, runs: 0, a: 0 };
  game.orbitals.push(st);
  endFlight(f);
  if (pad) pad.supply = st.n;
  floatSpace(st.x, st.y - 6, `Station ${st.n}!`, '#f2c14e');
  toast(`Rocket ${f.n} is now Space Station ${st.n}.${pad ? ` ${home.short}'s launch pad will keep it supplied: every rocket it fuels flies up with people and goods.` : ' Build a launch pad to supply it.'}`);
  if (PID !== ME) return;
  rideWith(st);
  inspect(st);
}
// a station just orbits: gravity only (it is above the air)
function stepOrbit(st, dt) {
  const n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n;
  for (let k = 0; k < n; k++) {
    const [gx, gy] = gravityAt(st.x, st.y);
    st.vx += gx * h; st.vy += gy * h; st.x += st.vx * h; st.y += st.vy * h;
  }
  st.a += dt * 0.25;
}
const stationByN = n => game.orbitals.find(st => st.n === n);
// people and goods on their way up to a station
function incomingStation(st) {
  const inc = { people: 0, wood: 0, stone: 0, iron: 0 };
  for (const r of game.supplyRuns) if (r.st === st.n) for (const k in inc) inc[k] += r.cargo[k] || 0;
  return inc;
}
// a pad supplying a station sends its fuelled rocket up by itself, loaded with what home can spare
function launchSupply(b, c, st) {
  const S = CFG.station, inc = incomingStation(st), cargo = { people: 0, wood: 0, stone: 0, iron: 0 };
  cargo.people = Math.floor(Math.max(0, Math.min(S.people, c.people - crewOf(c), stationCap(st) - st.people - inc.people)));
  for (const r of ['wood', 'stone', 'iron']) cargo[r] = Math.floor(Math.max(0, Math.min(S.each, c.res[r] - S.keep)));
  if (!(cargo.people + cargo.wood + cargo.stone + cargo.iron)) return false;   // nothing to send yet: the rocket waits
  c.people -= cargo.people;
  for (const r of ['wood', 'stone', 'iron']) c.res[r] -= cargo[r];
  const [fx, fy] = tileCenter(b.i);
  game.supplyRuns.push({ st: st.n, t: 0, T: S.trip, fx, fy, cargo });
  b.rocket = null;                                 // the next one is built (and fuelled) for the next run
  floatText(fx, fy - 1.5, `Supply rocket to Station ${st.n}`, '#f2c14e');
  return true;
}
function stepSupplyRuns(dt) {
  for (const r of game.supplyRuns) {
    r.t += dt;
    if (r.t < r.T) continue;
    r.done = true;
    const st = stationByN(r.st);
    if (!st) continue;                             // its station is gone: lost
    st.people += r.cargo.people;
    for (const k of ['wood', 'stone', 'iron']) st.res[k] += r.cargo[k];
    st.runs++;
    floatSpace(st.x, st.y - 4, `+${listRes(r.cargo) || 'supplies'}`, '#7bd389');
  }
  if (game.supplyRuns.some(r => r.done)) game.supplyRuns = game.supplyRuns.filter(r => !r.done);
}
function expandStation(st) {
  const E = CFG.station.expand, miss = Object.keys(E).find(r => st.res[r] < E[r]);
  if (miss) return toast(`Station ${st.n} needs ${E[miss]} ${miss} in its stock to expand: supply rockets bring it`);
  for (const r in E) st.res[r] -= E[r];
  st.level++;
  floatSpace(st.x, st.y - 5, `Station ${st.n}: room for ${stationCap(st)}`, '#f2c14e');
}
// where a supply rocket is: from its pad up to the station, bowing out from the world on the way
function supplyPos(r) {
  const st = stationByN(r.st), u = clamp((r.t + lead) / r.T, 0, 1), e = u * u * (3 - 2 * u);
  const [tx, ty] = st ? shownOrbit(st) : [r.fx, r.fy];
  let x = lerp(r.fx, tx, e), y = lerp(r.fy, ty, e);
  const dx = x - DISK.cx, dy = y - DISK.cy, d = Math.hypot(dx, dy) || 1, bow = Math.sin(Math.PI * u) * 60;
  x += dx / d * bow; y += dy / d * bow;
  return [x, y];
}
function drawStations(z) {
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  for (const r of game.supplyRuns) {               // supply rockets climbing to their station
    const [x, y] = supplyPos(r), r2 = { ...r, t: r.t + 0.05 }, [x2, y2] = supplyPos(r2);
    const [sx, sy] = toScreen(x, y), size = clamp(z * 1.8, 12, 40), rot = Math.atan2(y2 - y, x2 - x) + Math.PI / 2 + (cam.rot || 0);
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(rot);
    const L = size * (0.6 + 0.2 * Math.random());
    const g = ctx.createLinearGradient(0, size * 0.4, 0, size * 0.4 + L);
    g.addColorStop(0, 'rgba(255,240,180,0.95)'); g.addColorStop(0.5, 'rgba(255,150,50,0.7)'); g.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-size * 0.1, size * 0.4); ctx.lineTo(size * 0.1, size * 0.4); ctx.lineTo(0, size * 0.4 + L); ctx.closePath(); ctx.fill();
    if (RAS.rocket) ctx.drawImage(RAS.rocket[size * dpr > 44 ? 0 : 1], -size / 2, -size / 2, size, size);
    ctx.restore();
  }
  for (const st of game.orbitals) drawStation(st, z);
}
// how big a station is drawn (pixels across its ring): bigger as it grows
const stationSize = (st, z) => Math.max(z * 6, 16) * (1 + 0.1 * (st.level - 1));   // ~6 tiles across: zooms with the map
// A space station: solar wings on a long truss, and a spinning habitat ring of lit windows round a central hub.
// Its windows light up as people move in (one in so many per person), so a full station glows.
function drawStation(st, z) {
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  const [sx, sy] = toScreen(...shownOrbit(st)), s = stationSize(st, z) / 2;   // s: the ring's radius
  if (sx < -s * 3 || sy < -s * 3 || sx > cw + s * 3 || sy > ch + s * 3) return;
  const fill = clamp(st.people / stationCap(st), 0, 1), lw = Math.max(1, s * 0.03);
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(-0.35 + (cam.rot || 0));
  // the truss and its solar wings (they don't spin); each level adds a module on each side, pushing the wings out
  const out = s * 1.25 + (st.level - 1) * s * 0.34;  // where the wings start
  ctx.fillStyle = '#7d8896'; ctx.fillRect(-out - s * 1.0, -s * 0.05, (out + s * 1.0) * 2, s * 0.1);
  for (const side of [-1, 1]) for (const k of [0, 1]) {
    const x0 = side * (out + k * s * 0.5) - (side < 0 ? s * 0.46 : 0), w = s * 0.46, h = s * 0.62;
    ctx.fillStyle = '#1f4f8c'; ctx.fillRect(x0, -h, w, h * 2);
    ctx.strokeStyle = 'rgba(150,195,255,0.6)'; ctx.lineWidth = Math.max(0.6, lw * 0.5);
    ctx.beginPath();
    for (let q = 1; q < 3; q++) { ctx.moveTo(x0 + q * w / 3, -h); ctx.lineTo(x0 + q * w / 3, h); }
    for (let q = -2; q <= 2; q++) { ctx.moveTo(x0, q * h / 3); ctx.lineTo(x0 + w, q * h / 3); }
    ctx.stroke();
    ctx.strokeStyle = '#0e2442'; ctx.lineWidth = lw; ctx.strokeRect(x0, -h, w, h * 2);
  }
  // extra modules on the truss between the ring and the wings, one pair per level after the first, with windows
  for (let q = 1; q < st.level; q++) for (const side of [-1, 1]) {
    const cx = side * (s * 1.08 + q * s * 0.34), cy = 0;
    ctx.fillStyle = '#d5dbe3'; ctx.strokeStyle = '#4a5562'; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.roundRect(cx - s * 0.14, cy - s * 0.12, s * 0.28, s * 0.24, s * 0.07); ctx.fill(); ctx.stroke();
    for (const wx of [-0.07, 0, 0.07]) {
      ctx.fillStyle = fill > (q - 1) / st.level ? '#ffd27a' : '#2a3442';
      ctx.fillRect(cx + wx * s - s * 0.02, cy - s * 0.03, s * 0.04, s * 0.06);
    }
  }
  // the habitat ring, spinning
  ctx.save(); ctx.rotate(st.a);
  for (let q = 0; q < 4; q++) {                    // spokes
    const a = q * Math.PI / 2;
    ctx.strokeStyle = '#8e99a6'; ctx.lineWidth = s * 0.07;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * s * 0.22, Math.sin(a) * s * 0.22); ctx.lineTo(Math.cos(a) * s * 0.86, Math.sin(a) * s * 0.86); ctx.stroke();
  }
  ctx.lineWidth = s * 0.3; ctx.strokeStyle = '#3d4753';                 // the ring: a dark rim, then its hull
  ctx.beginPath(); ctx.arc(0, 0, s, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = s * 0.24; ctx.strokeStyle = '#dfe4ea';
  ctx.beginPath(); ctx.arc(0, 0, s, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = s * 0.05; ctx.strokeStyle = '#b9c2cc';                // a seam down the middle
  ctx.beginPath(); ctx.arc(0, 0, s, 0, Math.PI * 2); ctx.stroke();
  const N = 24;                                    // windows all the way round: lit ones glow warm
  for (let k = 0; k < N; k++) {
    const a = k / N * Math.PI * 2, lit = ((k * 0.618034) % 1) < fill;
    ctx.save(); ctx.rotate(a); ctx.translate(s, 0);
    if (lit) { ctx.shadowColor = 'rgba(255,200,90,0.9)'; ctx.shadowBlur = s * 0.12; }
    ctx.fillStyle = lit ? '#ffd27a' : '#253041';
    ctx.fillRect(-s * 0.05, -s * 0.045, s * 0.1, s * 0.09);
    ctx.restore();
  }
  ctx.restore();
  // the hub: a pressurised core with a ring of portholes and a docking port
  ctx.fillStyle = '#eef1f5'; ctx.strokeStyle = '#4a5562'; ctx.lineWidth = lw * 1.2;
  ctx.beginPath(); ctx.arc(0, 0, s * 0.26, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * Math.PI * 2, lit = fill > 0 && k < Math.ceil(fill * 6);
    ctx.fillStyle = lit ? '#ffd27a' : '#2a3442';
    ctx.beginPath(); ctx.arc(Math.cos(a) * s * 0.16, Math.sin(a) * s * 0.16, s * 0.04, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#9aa6b4'; ctx.fillRect(-s * 0.06, -s * 0.06, s * 0.12, s * 0.12);
  ctx.restore();
  if (s > 18) pill(sx, sy + s * 1.35 + 10, `Space Station ${st.n} · ${Math.floor(st.people)} / ${stationCap(st)} people`, { size: 11, dot: '#f2c14e' });
}
function cardStation(st, { row, bar, note, sep, button }) {
  const S = CFG.station, home = liveCountry(st.home ?? -1), pad = st.pad != null ? buildingAt(st.pad) : null, cap = stationCap(st);
  const o = orbitOf(st.x, st.y, st.vx, st.vy), inc = incomingStation(st);
  row('People', `${Math.floor(st.people)} / ${cap}`); bar(st.people / cap);
  if (inc.people) note(`+${inc.people} on the way up`, 'g');
  row('Stock', listRes(st.res, ['wood', 'stone', 'iron']) || 'empty');
  row('Level', `${st.level} · room for ${cap}`);
  const E = S.expand, can = Object.keys(E).every(r => st.res[r] >= E[r]);
  button(`Expand: +${S.cap} room for ${listRes(E, ['stone', 'iron'])}`, 'expand', can);
  if (!can) note('Paid from the station\'s own stock: supply rockets bring it up', 'd');
  sep();
  const supplier = pad && pad.type === 'pad' && pad.supply === st.n ? pad : game.buildings.find(b => b.type === 'pad' && b.supply === st.n && owner[b.i]);
  if (supplier) {
    const k = supplier.rocket, stt = rocketState(supplier);
    row('Supplied by', `${countryAt(supplier.i)?.short || '?'}'s launch pad`);
    row('Next supply rocket', supplier.paused ? 'Pad paused' : stt === 'none' ? 'Pad needs iron' : stt === 'ready' ? 'Loading' : `fuelling ${Math.floor((k ? k.fuel : 0) / CFG.rocket.tank * 100)}%`, supplier.paused || stt === 'none' ? 'r' : '');
    note(`Each brings up to ${S.people} people and ${S.each} wood, stone and iron`);
  } else note('No launch pad is supplying it: click a pad and pick "Supply" on its card', 'r');
  row('Supply runs', `${st.runs}`);
  sep();
  row('Orbit', o.escape ? 'escaping' : `${Math.round(o.pe - DISK.R)} to ${Math.round(o.ap - DISK.R)} above the rim`);
  if (!o.escape) row('Once round', secs(o.period));
  return [`Space Station ${st.n}`, 'rocket', home ? `Above ${home.full}` : 'In orbit'];
}

// near the Moon (out in space): how far off it is and how fast you're closing on it
function moonNote(f) {
  if (f.over) return '';
  const M = moonAt(game.time), d = Math.hypot(f.x - M.x, f.y - M.y) - MOON.r;
  if (d > MOON.orbitR * 0.6) return '';
  return `<div>Moon <b>${Math.max(0, Math.round(d))}</b> away · <b>${Math.hypot(f.vx - M.vx, f.vy - M.vy).toFixed(1)}</b> tiles/s to it</div>`;
}
// the flight card: shown while you fly. Small by default (status, engine, throttle, fuel, Park); More opens the numbers and keys.
let hudMore = (() => { try { return localStorage.getItem('mc.flightMore') === '1'; } catch (e) { return false; } })();
// let go of the rocket you fly: engine off, it keeps flying (or sits where it landed); click it, or press X, to fly it again
function parkRocket() {
  const f = game.flying;
  if (!f) return;
  act({ t: 'engine', id: f.n, on: false }); game.flying = null;
  toast(say(`${vName(f)} parked: engine off, it keeps going. Click it (or press X) to fly it again.`, `${vName(f)} parked: engine off, it keeps going. Tap it to fly it again.`));
}
// Over the ground: how high, and how fast it's falling and moving across, each against the safe landing speed
function landMeters(f) {
  if (!f.over || f.landed) return '';
  const L = landOf(f, f.over === FLY_MOON), across = f.over === FLY_MOON ? Math.hypot(f.gvx, f.gvy) : Math.hypot(f.vx, f.vy), down = Math.max(0, -f.vh);
  const row = (name, v, lim) => {
    const col = v <= lim ? '#7be08a' : v <= lim * L.close ? '#f2c14e' : '#ff7a6b', full = lim * 5;
    return `<div style="display:flex;justify-content:space-between"><span style="opacity:0.75">${name}</span><b style="color:${col}">${v.toFixed(1)}</b></div>
    <div style="position:relative;height:6px;background:rgba(255,255,255,0.12);border-radius:3px;margin:2px 0 5px"><div style="height:100%;width:${(clamp(v / full, 0, 1) * 100).toFixed(0)}%;background:${col};border-radius:3px"></div><div style="position:absolute;left:${(lim / full * 100).toFixed(0)}%;top:-2px;width:2px;height:10px;background:#fff;opacity:0.7"></div></div>`;
  };
  return `<div style="display:flex;justify-content:space-between;opacity:0.75;margin-top:2px"><span>HEIGHT</span><span>${Math.max(0, Math.round(f.h))}</span></div>` +
    row('FALLING', down, L.vh) + row('ACROSS', across, L.v) + `<div style="opacity:0.55;font-size:10px;margin:-2px 0 3px">white mark: safe landing speed (${L.v}): slow almost to a stop</div>`;
}
function flightHud() {
  let el = document.getElementById('flight-hud');
  const small = TOUCH || innerWidth < 700;
  if (!el) {
    el = document.createElement('div');
    el.id = 'flight-hud';
    // a phone: a narrower panel tucked under the top bar, clear of the steering pad at the bottom
    el.style.cssText = (small ? 'position:fixed;right:8px;top:calc(var(--top-h, 56px) + 8px);width:164px;padding:7px 9px;font:600 11px "Segoe UI",Arial,sans-serif;line-height:1.45;'
      : 'position:fixed;right:14px;top:calc(var(--top-h, 56px) + 64px);width:200px;padding:9px 11px;font:600 12px "Segoe UI",Arial,sans-serif;line-height:1.5;') +
      'background:rgba(14,18,26,0.9);border:1px solid rgba(255,255,255,0.14);border-radius:10px;color:#e8edf2;z-index:30;pointer-events:none;display:none';
    document.body.appendChild(el);
    // its buttons are rebuilt ten times a second, so catch the press itself rather than a click
    el.addEventListener('pointerdown', e => {
      const b = e.target.closest && e.target.closest('[data-act]');
      if (!b || !game.flying) return;
      e.preventDefault(); e.stopPropagation();
      if (b.dataset.act === 'park') parkRocket();
      if (b.dataset.act === 'laser') toggleLaser();
      if (b.dataset.act === 'more') { hudMore = !hudMore; try { localStorage.setItem('mc.flightMore', hudMore ? '1' : '0'); } catch (err) { /* private mode */ } el.dataset.k = ''; }
    });
  }
  const f = game.flying;
  if (!f) { el.style.display = 'none'; return; }
  el.style.display = 'block';
  el.style.width = small ? '164px' : hudMore ? '232px' : '200px';
  const F = flightCfg(f), LL = landOf(f, f.over === FLY_MOON), r = Math.hypot(f.x - DISK.cx, f.y - DISK.cy), o = orbitOf(f.x, f.y, f.vx, f.vy);
  const bar = (v, col) => `<div style="height:6px;background:rgba(255,255,255,0.12);border-radius:3px;margin:2px 0 5px"><div style="height:100%;width:${(clamp(v, 0, 1) * 100).toFixed(0)}%;background:${col};border-radius:3px"></div></div>`;
  const alt = d => `${Math.round(d - DISK.R)}`;
  const st = flightStatus(f), stCol = f.orbit ? '#7be08a' : st === 'Falling back' ? '#ff7a6b' : '#f2c14e';
  const air = airAt(r);
  const btn = (a, txt, gold) => `<button data-act="${a}" style="pointer-events:auto;flex:1;padding:${small ? 5 : 5}px 4px;border:1px solid ${gold ? '#f2c14e' : 'rgba(255,255,255,0.22)'};border-radius:7px;background:${gold ? 'rgba(242,193,78,0.15)' : 'rgba(255,255,255,0.06)'};color:${gold ? '#f2c14e' : '#cfd6e0'};font:700 ${small ? 11 : 12}px 'Segoe UI',Arial,sans-serif;cursor:pointer">${txt}</button>`;
  const more = !hudMore ? '' : `<div style="border-top:1px solid rgba(255,255,255,0.1);margin-top:6px;padding-top:5px">
    ${f.over ? '' : `<div>Speed <b>${Math.hypot(f.vx, f.vy).toFixed(1)}</b> tiles/s</div>`}${moonNote(f)}
    ${f.over ? `<div>Height <b>${Math.round(f.h)}</b> over ${f.over === FLY_MOON ? 'the Moon' : 'the ground'}</div>
    <div>Falling <b style="color:${-f.vh > LL.vh ? '#ff9a8a' : '#7be08a'}">${Math.max(0, -f.vh).toFixed(1)}</b> · across <b style="color:${(f.over === FLY_MOON ? Math.hypot(f.gvx, f.gvy) : Math.hypot(f.vx, f.vy)) > LL.v ? '#ff9a8a' : '#7be08a'}">${(f.over === FLY_MOON ? Math.hypot(f.gvx, f.gvy) : Math.hypot(f.vx, f.vy)).toFixed(1)}</b></div>
    <div style="opacity:0.6;font-size:11px">Land under ${LL.vh} falling and ${LL.v} across</div>`
    : `<div>Height <b>${alt(r)} tiles</b>${air > 0.001 ? ` · air ${Math.round(air * 100)}%` : ' · no air'}</div>
    <div>Apoapsis <b>${o.escape ? 'none: escaping' : alt(o.ap)}</b></div>
    <div>Periapsis <b style="color:${o.pe > DISK.R + F.atm ? '#7be08a' : '#ff9a8a'}">${o.pe < DISK.R ? 'under the rim' : alt(o.pe)}</b></div>
    <div style="opacity:0.6;font-size:11px">Orbit = periapsis above ${F.atm} (out of the air)</div>`}
    <div style="opacity:0.6;font-size:11px;margin-top:4px">${TOUCH ? 'Engine on / off · ▲ ▼ throttle · ◀ ▶ turn · tap a parked rocket to fly it' : 'Space engine on / off · E / Q throttle · A / D turn · Shift full throttle · Esc park · click a parked rocket (or X) to fly it'}</div></div>`;
  const html = `<div style="font-size:${small ? 12 : 13}px;letter-spacing:0.04em">${vName(f).toUpperCase()} · <span style="color:${stCol}">${st.toUpperCase()}</span></div>
    <div style="margin-top:3px;display:flex;justify-content:space-between"><span>ENGINE <b style="color:${f.engine ? (f.fuel > 0 ? '#ff9a3c' : '#ff7a6b') : '#97a3b6'}">${f.engine ? (f.fuel > 0 ? 'ON' : 'NO FUEL') : 'OFF'}</b></span><span style="opacity:0.75">${Math.round(f.throttle * 100)}%</span></div>${bar(f.throttle, f.engine ? '#ff9a3c' : 'rgba(255,154,60,0.35)')}
    <div style="display:flex;justify-content:space-between;opacity:0.75"><span>${f.ship ? 'HELIUM-3' : 'FUEL'}</span><span>${Math.round(f.fuel / tankOf(f) * 100)}%</span></div>${bar(f.fuel / tankOf(f), f.ship ? '#c9d0e0' : '#5fc4f0')}${landMeters(f)}
${f.ship ? laserHud(f, bar, btn) : ''}
    <div style="display:flex;gap:6px;margin-top:4px">${btn('park', say('Park (Esc)', 'Park'), true)}${btn('more', hudMore ? 'Less ▴' : 'More ▾')}</div>${more}`;
  if (el.dataset.k !== html) { el.innerHTML = html; el.dataset.k = html; }   // (unchanged: leave the buttons alone, so a press lands)
}
// A pad that founded a colony by rocket (the home end of a shuttle link) supplies it: each time its rocket is fuelled,
// the shuttle takes that fuel and flies up with goods and people. Switched to Launch (`b.launch`), it builds rockets
// for you to fly again, and the shuttle waits at home.
const shuttleOf = b => game.links.find(L => L.kind === 'rocket' && L.a === b.i) || null;
const ferrying = b => !b.launch && !b.supply && !!shuttleOf(b);
// the colonies a pad's shuttles fly to, by name ("Plato and Tycho"), or `none` if it has none left
function shuttleNames(b, none = 'its colony') {
  const n = [...new Set(game.links.filter(L => L.kind === 'rocket' && L.a === b.i).map(L => countryAt(L.b)).filter(Boolean).map(C => C.short))];
  return !n.length ? none : n.length === 1 ? n[0] : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
}
// can this pad's rocket be flown now (ready, and not kept for a station's or a colony's supply runs)?
const canFly = b => !b.paused && rocketState(b) === 'ready' && !b.supply && !ferrying(b);
function padClick(b) {                             // the card's "Fly the rocket" (or Space with the card open)
  if (canFly(b)) launchRocket(b);
}
function togglePad(b) {
  b.paused = !b.paused;
  const st = rocketState(b);
  toast(b.paused ? 'Launch pad paused: it takes no more iron or fuel' : st === 'ready' ? 'Launch pad resumed: its rocket is ready' : 'Launch pad resumed: building and fuelling its rocket');
}
// The launch pad (detail view): its deck, gantry and fuel tanks, the rocket standing on it as big as it flies, and the
// gantry's two arms holding it (they swing back as it lifts off). A rocket fuelling or ready vents vapour off its side.
// Under the deck, a bar for the rocket's fuel going in.
function drawRockets(z, x0, y0, x1, y1) {
  const size = rocketSize(z), u = size / 64;
  for (const b of game.buildings) {
    if (b.type !== 'pad') continue;
    const x = b.i % W, y = (b.i / W) | 0;
    if (x < x0 - 4 || x > x1 + 4 || y < y0 - 4 || y > y1 + 4) continue;
    const R = CFG.rocket, st = rocketState(b), [sx, sy] = toScreen(x + 0.5, y + 0.5);
    if (RAS.padDeck) {
      drawSprite('padDeck', x + 0.5, y + 0.5, size);
      if (b.rocket) {
        ctx.save(); ctx.translate(sx, sy); drawRocketImg(size); ctx.restore();
        if (st === 'ready' || st === 'fuelling') padVent(b, z, RFX.dt || 0, st === 'ready');
      }
      // the arms: out to the rocket while one stands there, swinging up and back after a launch
      const k = b.rocket ? 0 : b.launchAt != null ? clamp((game.time - b.launchAt) / 1.2, 0, 1) : 1, ang = -1.2 * (k * k * (3 - 2 * k));
      for (const hy of [23.5, 35.5]) {
        const hx0 = sx + (20 - 32) * u, hy0 = sy + (hy - 32) * u, L = 8.5 * u;
        const ex = hx0 + Math.cos(ang) * L, ey = hy0 + Math.sin(ang) * L;
        ctx.lineCap = 'butt';
        ctx.strokeStyle = '#2a1f1a'; ctx.lineWidth = Math.max(2, 2.2 * u); ctx.beginPath(); ctx.moveTo(hx0, hy0); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.strokeStyle = '#7d858f'; ctx.lineWidth = Math.max(1, 1.1 * u); ctx.beginPath(); ctx.moveTo(hx0, hy0); ctx.lineTo(ex, ey); ctx.stroke();
      }
    } else if (b.rocket) drawSprite('rocket', x + 0.45, y + 0.2, z * 1.5);
    const by = sy + size * 0.5 + 3;                // under the deck
    if (!b.rocket) {                               // waiting for the iron to build one
      if (z >= CFG.cityZoom && owner[b.i] && !(b.launchAt != null && game.time - b.launchAt < 4)) {
        const txt = b.paused ? 'Paused' : `Needs ${R.iron} iron`;
        ctx.font = `700 ${Math.round(clamp(z * 0.42, 9, 13))}px 'Segoe UI', Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(4,6,12,0.85)'; ctx.strokeText(txt, sx, by);
        ctx.fillStyle = b.paused ? '#c4cad2' : '#e8a77f'; ctx.fillText(txt, sx, by);
      }
      continue;
    }
    if (st === 'ready' && !b.paused) continue;
    const w = size * 0.6, h = Math.max(2.5, z * 0.14);
    const f = st === 'building' ? b.rocket.iron / R.iron : b.rocket.fuel / R.tank;
    ctx.fillStyle = 'rgba(20,26,37,0.85)'; ctx.fillRect(sx - w / 2 - 1, by - 1, w + 2, h + 2);
    ctx.fillStyle = b.paused ? '#8a9198' : st === 'building' ? '#bd7b56' : '#5fc4f0'; ctx.fillRect(sx - w / 2, by, w * f, h);
    if (z >= CFG.cityZoom) {                       // say what the bar is: the rocket being built, or its fuel going in
      ctx.font = `700 ${Math.round(clamp(z * 0.42, 9, 13))}px 'Segoe UI', Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      const txt = b.paused ? 'Paused' : `${st === 'building' ? 'Building' : 'Fuel'} ${Math.floor(f * 100)}%`;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(4,6,12,0.85)'; ctx.strokeText(txt, sx, by + h + 3);
      ctx.fillStyle = b.paused ? '#c4cad2' : st === 'building' ? '#e8a77f' : '#8fd8ff'; ctx.fillText(txt, sx, by + h + 3);
    }
  }
}

