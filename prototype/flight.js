'use strict';
/*
 * Rockets: building and fuelling them on a pad, flying them by hand, gravity and air, landing and settling,
 * their flames and smoke, and the panel you fly with. Supply shuttles fly themselves: transport.js.
 */

// ---------- rockets: each launch pad assembles one from iron, then fuels it ----------
const rocketState = b => !b.rocket ? 'none' : b.rocket.iron < CFG.rocket.iron ? 'building' : b.rocket.fuel < CFG.rocket.tank - 0.01 ? 'fuelling' : 'ready';
function stepRockets(c, dt) {
  const R = CFG.rocket;
  let ironUse = 0;
  const ready = b => floatText(b.i % W + 0.5, ((b.i / W) | 0) - 1.5, ferrying(b) ? 'Supply rocket ready' : 'Rocket ready', '#f2c14e', false, c.player);
  const fuel = makesFuel(countryWorld(c));
  for (const b of c.pw.padList) {
    b.useIron = 0; b.useFuel = 0;                  // what it's taking right now, for its card
    if (b.paused || !fuel) continue;               // (where no fuel can be made, a rocket would stand there empty for ever)
    if (!b.rocket) {                               // no rocket: build one at once, as soon as the country can pay for it
      if (c.res.iron - R.iron < R.ironReserve) continue;
      c.res.iron -= R.iron; ironUse += R.iron;
      b.rocket = { iron: R.iron, fuel: 0 };
      floatText(b.i % W + 0.5, ((b.i / W) | 0) - 1.5, `Rocket built: -${R.iron} iron`, '#f2c14e', false, c.player);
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
  c.rocketIron = ironUse;                         // (paid in one go, so it isn't a rate for the top bar)
}
// ---------- rocket flight: real thrust, mass, gravity and air ----------
// Launch from a ready pad, on any world. The rocket starts pointing straight out from the middle of that world, and lifts off
// once the engine pushes harder than gravity pulls. Coming back down inside the rim, falling, is a crash.
function launchRocket(b) {
  const gx = b.i % W + 0.5, gy = ((b.i / W) | 0) + 0.5, w = worldOf(b.i), M = placeAt(w, game.time), [x, y] = gridToWorldAt(w, gx, gy, M);
  const f = { x, y, vx: M.vx, vy: M.vy, a: Math.atan2(y - M.y, x - M.x), fuel: b.rocket.fuel, throttle: 1, engine: false,
    landed: true, left: false, orbit: false, t: 0, trail: [[x, y]], n: ++rocketCount, over: w.num, h: 0, vh: 0 };
  if (w !== HOME) Object.assign(f, { gx, gy, gvx: 0, gvy: 0 });   // (there it flies in that world's frame)
  f.pad = b.i; f.home = countryAt(b.i) ? countryAt(b.i).id : null; f.player = PID;
  b.rocket = null; b.launchAt = game.time;         // (the gantry's arms swing back)
  // aboard: settlers and a starter kit, like a truck's, to found a colony wherever it lands (or crew a station)
  const C = countryAt(b.i);
  f.crew = C ? crewFor(C, 'rocket') : 0; f.kit = { wood: 0, stone: 0, iron: 0 };
  if (C && f.crew >= 2) { C.people -= f.crew; f.kit = packKit(C); } else f.crew = 0;
  game.flights.push(f);
  if (PID !== ME) return;                          // (another player's rocket: they fly it from their screen)
  takeRocket(f);
  toast(`${f.crew ? `${f.crew} settlers aboard. ` : ''}${say('Space: engine · E / Q: throttle · A / D: turn · land it on free ground to found a colony',
    'Tap the round Engine button, slide the throttle lever, ◀ ▶ turn. Land on free ground to found a colony.')}`);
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
// Space (or the Engine button): light the engine at the throttle setting, or cut it.
// keep: the touch pad's round button, beside its own throttle lever: it never moves the lever
function toggleEngine(f, keep) {
  f.engine = !f.engine;
  if (f.engine && f.throttle < 0.05 && !keep) f.throttle = 1;   // lit with the throttle closed: open it, or nothing happens
  if (f.engine && f.fuel <= 0) toast('No fuel left: the engine has nothing to burn');
}
// the touch throttle lever: set the throttle straight to a value (0..1, in whole percent), as every screen does alike
function setThrottle(f, v) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return;
  f.throttle = Math.round(Math.min(1, Math.max(0, v)) * 100) / 100;
}
function takeRocket(f) {
  stopFollow(); cam.anim = null;
  game.driving = null; game.flying = f;
  setTool(null); setAiming(false); inspect(null);   // (off the pad now: its card closes)
  if (cam.zoom > 6) cam.zoom = 6;
  flightView(f);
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
// ---------- spheres of influence: whose pull a ship in space feels ----------
// Your world's reaches CFG.rocket.flight.sphere of its radii out (about twice the Moon's distance): inside it your world and the
// Moon pull, as they always have. Past it only the Sun does, as hard as your world's year makes it, so a ship goes round the
// Sun as the worlds do. (The game is drawn round your world, which stays put while the Sun goes round it: a ship out there
// feels the Sun's pull, less the pull that keeps your world on its circle. See flyStep.)
const SUN_MU = 4 * Math.PI * Math.PI * SUN.dist ** 3 / SUN.year ** 2;
const SUN_B = { sun: true, key: 'sun', name: 'Sun', the: 'the Sun', r: SUN.r };   // (the Sun, as a body a path can go round)
const earthSphere = () => DISK.R * CFG.rocket.flight.sphere;
const inEarthSphere = (x, y) => (x - DISK.cx) ** 2 + (y - DISK.cy) ** 2 < earthSphere() ** 2;
const bodyAt = (b, t) => b === SUN_B ? sunAt(t) : placeAt(b, t);
const bodyName = b => b === HOME ? 'Earth' : b.name;
const pullOfBody = b => sphereOfB(b).mu;
const parentOf = b => b === HOME || !b.round ? SUN_B : b.round;   // what it goes round (the Moon: your world; a planet: the Sun)
// The planets out round the Sun (Aries, Vulcan, the gas giants), each with a sphere of influence of its own (speedBodies). Inside
// one, it and the moons round it pull, as your world and the Moon do at home; arriving over the ground of one you can land on is
// as arriving over the Moon's. A gas giant has no ground: flying into one is the end of a ship.
const FAR_PLANETS = [...AWAY.filter(w => !w.round), ...Object.values(GIANT)];
const moonsOf = b => AWAY.filter(w => w.round === b);
const isGiant = b => !!b && GIANT[b.key] === b;
// the planet whose sphere of influence (x, y) is in at time t (out of your world's), or null
function planetAt(x, y, t) {
  const S = sunAt(t), d = Math.hypot(x - S.x, y - S.y);
  for (const b of FAR_PLANETS) {
    const R = sphereOfB(b).reach;
    if (Math.abs(d - b.orbitR) > R) continue;       // (nowhere near its circle round the Sun)
    const M = placeAt(b, t);
    if ((x - M.x) ** 2 + (y - M.y) ** 2 < R * R) return b;
  }
  return null;
}
// whose pull (x, y) is in at time t, by planet: your world (with the Moon), another planet (with its moons), or the Sun
const pullZone = (x, y, t) => inEarthSphere(x, y) ? HOME : planetAt(x, y, t) || SUN_B;
// Your world's sphere is big beside its distance from the Sun (a tenth of it), so where a ship leaves it would matter more than
// how fast: leaving on the far side would fling it far out for nothing, on the Sun's side drop it in. So crossing the edge, its
// speed round the Sun is evened out to what it would be at your world's own distance from the Sun (dir 1 going out, -1 coming
// back in: the same crossing both ways undoes itself). Then how hard you burned is what decides where it goes, as in KSP.
// (R: the distance from the Sun of the world whose sphere it crosses: the same goes for every planet's)
function evenOut(s, t, dir, R = SUN.dist) {
  const S = sunAt(t), ux = s.vx - S.vx, uy = s.vy - S.vy, u2 = ux * ux + uy * uy, r = Math.hypot(s.x - S.x, s.y - S.y);
  const n2 = u2 + dir * 2 * SUN_MU * (1 / r - 1 / R);
  if (n2 <= 0 || u2 <= 0) return;
  const k = Math.sqrt(n2 / u2);
  s.vx = S.vx + ux * k; s.vy = S.vy + uy * k;
}
// ---------- flying over a world, and the worlds' pull ----------
// The space round the worlds is seen side-on, but each world's disc is its ground seen from above. So a rocket that
// crosses a rim inward hasn't hit anything: it's now over that map, gliding a little above it (`h`, shown by its shadow:
// CFG.rocket.glide), and that world's gravity no longer matters. It lands only when you choose (landNow), never by
// itself. Over any world but yours it flies in that world's own frame (grid tiles gx, gy), so it
// stays over the same ground as the world goes round. Leaving a disc's edge outward puts it back in space.
// `over` is the number of the world it's over (WORLD_N), 0 in space. How each world is to fly over: `flight` in its sheet.
const FLY_HOME = HOME.num;
const awayOver = f => f.over && f.over !== FLY_HOME ? WORLD_N[f.over] : null;   // the world it's over, if that isn't yours
const acrossOf = f => awayOver(f) ? Math.hypot(f.gvx, f.gvy) : Math.hypot(f.vx, f.vy);   // how fast it moves over the ground
// One small step (h seconds from time t) of a rocket, or of the path ahead. tx, ty: the engine's push across the
// ground or through space; tl: its lift (used only over a world). s.m is its mass. Returns 'touch' when it reaches the ground.
function flyStep(s, h, t, tx, ty, tl) {
  const F = CFG.rocket.flight, w = awayOver(s), G = CFG.rocket.glide;
  if (w) {                                          // over another world: in its own frame, gliding (CFG.rocket.glide)
    const M = placeAt(w, t + h);
    if (s.landed) {
      if (tl > 0) { s.landed = false; s.h = G.h; s.vh = 0; }   // the engine lit: off it goes at once
      else { [s.x, s.y] = gridToWorldAt(w, s.gx, s.gy, M); s.vx = M.vx; s.vy = M.vy; return null; }
    }
    const ax = tx * M.c + ty * M.s, ay = -tx * M.s + ty * M.c;            // the push, in the world's frame
    s.gvx += ax * h; s.gvy += ay * h;
    const dr = G.drag[w.key] || 0;
    if (dr) { const d = Math.exp(-dr * h); s.gvx *= d; s.gvy *= d; }
    s.gx += s.gvx * h; s.gy += s.gvy * h; s.h = G.h; s.vh = 0;
    const lx = s.gx - w.gx, ly = s.gy - w.gy;
    s.x = M.x + lx * M.c - ly * M.s; s.y = M.y + lx * M.s + ly * M.c;
    const ux = s.gvx - M.w * ly, uy = s.gvy + M.w * lx;                  // (the ground turns slowly with it)
    s.vx = M.vx + ux * M.c - uy * M.s; s.vy = M.vy + ux * M.s + uy * M.c;   // (so leaving, it keeps the world's own speed too)
    if (lx * lx + ly * ly > (w.r - 0.75) ** 2 && lx * s.gvx + ly * s.gvy > 0) s.over = 0;   // off its edge: space again
    return null;
  }
  if (s.over === FLY_HOME) {                        // over your own world: the same glide, on its map
    if (s.landed) { if (tl <= 0) return null; s.landed = false; }
    s.vx += tx * h; s.vy += ty * h;
    const dr = G.drag[HOME.key] || 0;
    if (dr) { const d = Math.exp(-dr * h); s.vx *= d; s.vy *= d; }
    s.x += s.vx * h; s.y += s.vy * h; s.h = G.h; s.vh = 0;
    const dx = s.x - DISK.cx, dy = s.y - DISK.cy;
    if (dx * dx + dy * dy > DISK.R * DISK.R && dx * s.vx + dy * s.vy > 0) s.over = 0;   // past the rim: in space
    return null;
  }
  if (!inEarthSphere(s.x, s.y)) {                  // past your world's sphere of influence: only the Sun pulls
    const b = planetAt(s.x, s.y, t);
    if (b) return flyNearPlanet(s, b, h, t, tx, ty);   // (unless it's in another planet's)
    // (worked out from the Sun, then put back in the picture, which is drawn round your world: the Sun moves in it.
    // Half the pull before the move and half after: with the long steps the path ahead takes round the Sun, all at once ran off)
    const S = sunAt(t), S1 = sunAt(t + h), dx = s.x - S.x, dy = s.y - S.y, r = Math.max(1, Math.hypot(dx, dy)), g = SUN_MU / (r * r * r);
    let ux = s.vx - S.vx + (tx - dx * g) * h / 2, uy = s.vy - S.vy + (ty - dy * g) * h / 2;
    const ex = dx + ux * h, ey = dy + uy * h, r1 = Math.max(1, Math.hypot(ex, ey)), g1 = SUN_MU / (r1 * r1 * r1);
    ux += (tx - ex * g1) * h / 2; uy += (ty - ey * g1) * h / 2;
    s.x = S1.x + ex; s.y = S1.y + ey; s.vx = S1.vx + ux; s.vy = S1.vy + uy;
    if (inEarthSphere(s.x, s.y)) evenOut(s, t + h, -1);   // (back into your world's pull)
    else { const nb = planetAt(s.x, s.y, t + h); if (nb) evenOut(s, t + h, -1, nb.orbitR); }   // (into another planet's)
    return r < SUN.r ? 'sun' : null;
  }
  // out in space: every world near yours pulls (NEAR), and there's air just over your world's rim
  const [gx, gy, r] = gravityAt(s.x, s.y);
  let ax = gx, ay = gy;
  for (const o of NEAR) {
    const M = placeAt(o, t), mx = M.x - s.x, my = M.y - s.y, md = Math.max(1, Math.hypot(mx, my)), gm = pullOf(o) / (md * md);
    ax += mx / md * gm; ay += my / md * gm;
  }
  ax += tx; ay += ty;
  const v = Math.hypot(s.vx, s.vy), air = airAt(r);
  if (air > 0 && v > 0) { const d = F.drag * air * v / s.m; ax -= s.vx * d; ay -= s.vy * d; }
  s.vx += ax * h; s.vy += ay * h; s.x += s.vx * h; s.y += s.vy * h;
  if (!inEarthSphere(s.x, s.y)) { evenOut(s, t + h, 1); return null; }   // out of your world's pull: round the Sun from here
  const dx = s.x - DISK.cx, dy = s.y - DISK.cy, rr = Math.hypot(dx, dy);
  if (rr < DISK.R && dx * s.vx + dy * s.vy < 0) {                       // over your world's ground again, high up
    s.over = FLY_HOME; s.h = CFG.rocket.glide.h; s.vh = 0;
    return null;
  }
  for (const o of NEAR) {
    const M2 = placeAt(o, t + h), ex = s.x - M2.x, ey = s.y - M2.y;
    if (ex * ex + ey * ey >= (o.r - 0.75) ** 2) continue;               // else: over its ground
    comeOver(s, o, M2);
    return null;
  }
  return null;
}
// from space, over world o's ground (o at M2, from placeAt): gliding in its own frame from here
function comeOver(s, o, M2) {
  const ex = s.x - M2.x, ey = s.y - M2.y, rvx = s.vx - M2.vx, rvy = s.vy - M2.vy;
  s.over = o.num; s.h = CFG.rocket.glide.h; s.vh = 0;
  const lx = ex * M2.c + ey * M2.s, ly = -ex * M2.s + ey * M2.c, ux = rvx * M2.c + rvy * M2.s, uy = -rvx * M2.s + rvy * M2.c;
  s.gx = o.gx + lx; s.gy = o.gy + ly; s.gvx = ux + M2.w * ly; s.gvy = uy - M2.w * lx;
}
// a step in far planet b's sphere of influence: it and its moons pull. Returns 'giant' (with s.into) when it flies into a gas giant.
function flyNearPlanet(s, b, h, t, tx, ty) {
  const bodies = [b, ...moonsOf(b)], M0 = placeAt(b, t), M = placeAt(b, t + h), R = sphereOfB(b).reach;
  // (worked out from the planet, which carries it along, then put back in the picture: the planet moves in it)
  // (half the pull before the move and half after, as round the Sun)
  const pull = (x, y, tt, C) => {                   // its pull and its moons' on (x, y) from the planet's middle (at C) at time tt
    let ax = tx, ay = ty;
    for (const o of bodies) {
      const P = o === b ? C : placeAt(o, tt), mx = P.x - C.x - x, my = P.y - C.y - y, md = Math.max(1, Math.hypot(mx, my)), gm = pullOfBody(o) / (md * md);
      ax += mx / md * gm; ay += my / md * gm;
    }
    return [ax, ay];
  };
  const dx = s.x - M0.x, dy = s.y - M0.y, [ax, ay] = pull(dx, dy, t, M0);
  let ux = s.vx - M0.vx + ax * h / 2, uy = s.vy - M0.vy + ay * h / 2;
  const ex = dx + ux * h, ey = dy + uy * h, [bx, by] = pull(ex, ey, t + h, M);
  ux += bx * h / 2; uy += by * h / 2;
  s.x = M.x + ex; s.y = M.y + ey; s.vx = M.vx + ux; s.vy = M.vy + uy;
  if ((s.x - M.x) ** 2 + (s.y - M.y) ** 2 >= R * R) { evenOut(s, t + h, 1, b.orbitR); return null; }   // out of its pull: round the Sun again
  for (const o of bodies) {
    const M2 = o === b ? M : placeAt(o, t + h), ex = s.x - M2.x, ey = s.y - M2.y;
    if (ex * ex + ey * ey >= (o.r - 0.75) ** 2) continue;
    if (isGiant(o)) { s.into = o; return 'giant'; }
    comeOver(s, o, M2);                             // over its ground
    return null;
  }
  return null;
}
// how a touchdown goes: 'ok', 'water' or 'lava' (a rocket at home in the ocean sinks; lava takes anything). Speed never wrecks it
// the safe touchdown speeds for a vehicle on world w (the Moon is forgiving; none: at home)
function landOf(f, w) { const L = flightCfg(f).land, k = w && w.flight.land || 1; return { v: L.v * k, vh: L.vh * k, close: L.close }; }
const overLava = f => !!awayOver(f) && biome[idx(Math.floor(f.gx), Math.floor(f.gy))] === LAVA;
function touchKind(s) {
  if (overLava(s)) return 'lava';
  if (s.over === FLY_HOME && !s.ship && biome[idx(clamp(Math.floor(s.x), 0, W - 1), clamp(Math.floor(s.y), 0, DISK_H - 1))] === OCEAN) return 'water';
  return 'ok';
}
// Landing: over any world's ground (home too), moving across it at CFG.rocket.landV or slower (any height), one press
// sets it straight down where it is: Space, the Land button on the flight card, or the round button on a phone.
// why it can't set down where it is ('lava', 'water' for a rocket over the ocean at home), or ''
const landBlock = f => overLava(f) ? 'lava' : !f.ship && !awayOver(f) && biome[idx(clamp(Math.floor(f.x), 0, W - 1), clamp(Math.floor(f.y), 0, DISK_H - 1))] === OCEAN ? 'water' : '';
const overGround = f => !!f && !f.done && !f.landed && !f.trip && !f.hold && !!f.over;
function canLandHere(f) { return overGround(f) && acrossOf(f) <= CFG.rocket.landV && !landBlock(f); }
const canSettleHere = f => !!f && !f.ship && canLandHere(f);
// A warship over another world: the nearest empty star dock of its player's ({ b, d: tiles away }), or null
function shipDockAt(f) {
  const p1 = (f.player ?? 0) + 1, w = awayOver(f);
  let best = null, bd = Infinity;
  for (const b of game.buildings) {
    if (b.type !== 'dock' || owner[b.i] !== p1 || b.ship || worldOf(b.i) !== w) continue;
    const d = Math.hypot(b.i % W + 0.5 - f.gx, ((b.i / W) | 0) + 0.5 - f.gy);
    if (d < bd) { bd = d; best = b; }
  }
  return best ? { b: best, d: bd } : null;
}
// ...and close enough to it (CFG.warship.dockSnap tiles) and slow enough to land: the press that lands it puts it in that dock
function canShipDock(f) {
  if (!f || !f.ship || !awayOver(f) || !canLandHere(f)) return false;
  const k = shipDockAt(f);
  return !!k && k.d <= CFG.warship.dockSnap;
}
// what Space / the round button does instead of the engine: land (settle a rocket, land or dock a warship), or null
// (waiting in orbit round a world: go down to the spot picked, see cruise.js)
const landCmd = f => f.hold ? downCmd(f) : canLandHere(f) ? { t: 'land', id: f.n } : null;
// the 'land' command (game.js): straight down where it is, or a warship into the star dock it's over
function landNow(f) {
  if (!canLandHere(f)) return;
  if (canShipDock(f)) { const d = shipDockAt(f).b; f.gx = d.i % W + 0.5; f.gy = ((d.i / W) | 0) + 0.5; }
  f.engine = false; f.h = 0; f.vh = 0;
  if (awayOver(f)) { f.gvx = 0; f.gvy = 0; } else { f.vx = 0; f.vy = 0; }
  touchDown(f);
}
// words over a rocket: in space, or (over another world) on its ground, so they stay with it
const floatAt = (f, up, text, color) => awayOver(f) ? floatText(f.gx, f.gy - up, text, color) : floatSpace(f.x, f.y - up, text, color);
function touchDown(f) {
  const w = awayOver(f), kind = touchKind(f);
  const at = w ? [f.gx, f.gy] : [f.x, f.y];                            // (a spot on another world is one of its tiles)
  if (f.ship) return shipTouch(f, w);
  if (kind !== 'ok') {
    floatAt(f, 0, 'Rocket lost', '#ff7a6b');
    tell(f.player ?? 0, kind === 'water' ? `Rocket ${f.n} came down in the ocean and sank.` : kind === 'lava' ? `Rocket ${f.n} came down in the lava on ${w.the} and was lost.` : `Rocket ${f.n} hit the ground too fast${w ? ` on ${w.the}` : ''} and was lost.`);
    game.blasts.push({ x: at[0], y: at[1], t: 0, R: 2.5, life: 1.1, big: false, seed: (at[0] * 31 + at[1] * 17) | 0 });
    return endFlight(f);
  }
  f.landed = true; f.h = 0; f.vh = 0; f.orbit = false;
  if (w) { f.gvx = f.gvy = 0; } else { f.vx = f.vy = 0; }
  f.trail = [[f.x, f.y]];
  floatAt(f, 6, w ? `ON ${w.the.toUpperCase()}!` : 'LANDED', '#f2c14e');
  asPlayer(f.player ?? 0, () => settleRocket(f, w));
}
// A rocket down on the ground: on free land its settlers found a colony, with a launch pad where it stands and a
// supply shuttle to the pad it left from; on your own land they join that country. Anywhere else they stay aboard.
// (w: the world it's on, if that isn't yours)
function settleRocket(f, w) {
  const x = Math.floor(w ? f.gx : f.x), y = Math.floor(w ? f.gy : f.y), i = idx(clamp(x, 0, W - 1), clamp(y, 0, H - 1));
  const there = countryAt(i), where = w ? ` on ${w.the}` : '', locked = w && worldLocked(w, PID);
  if (there && there.player === PID) {
    if (f.crew) {
      there.people += f.crew; for (const r in f.kit) there.res[r] += f.kit[r];
      toast(`Rocket ${f.n} landed${where}: its ${f.crew} settlers joined ${there.short}.`);
      f.crew = 0; f.kit = { wood: 0, stone: 0, iron: 0 };
    } else toast(`Rocket ${f.n} landed${where}, in ${there.short}.`);
    return;
  }
  if (locked && f.crew >= 2) { toast(`Rocket ${f.n} landed${where}. ${locked}: its settlers stay aboard.`); return; }
  if (rivalAt(i, PID) || f.crew < 2) {
    toast(`Rocket ${f.n} landed${where}${rivalAt(i, PID) ? ', on land that isn\'t yours: its settlers stay aboard' : ''}.${f.fuel > 1 ? ' Light the engine to take off again.' : ''}`);
    return;
  }
  const home = f.pad != null && buildingAt(f.pad) && buildingAt(f.pad).type === 'pad' && isMine(f.pad) ? f.pad : null;
  arriveAs({ tx: x + 0.5, ty: y + 0.5, x: x + 0.5, y: y + 0.5, n: f.crew, kit: f.kit, player: f.player ?? 0, kind: 'rocket', home, rocket: true });
  endFlight(f);                                    // (the rocket stays as its pad's first shuttle)
  if (w && (f.player ?? 0) === ME && countryAt(i)) viewWorldAt(x + 0.5, y + 0.5);
  // (the one who landed: the HUD, menus and build bar switch to the colony just founded, as a boat's or truck's does)
  if ((f.player ?? 0) === ME) { const c = countryAt(i); if (c && c.player === ME) game.active = c.id; }
}
// (screen only, for the one who landed) lock the view onto another world, centred on a spot of its ground (grid tiles)
function viewWorldAt(gx, gy) {
  const w = worldXY(gx, gy);
  stopFollow(); cam.anim = null; camRide = null;
  followBody(w.key, { zoom: Math.max(cam.zoom, 8), quiet: true });
  cam.offX = gx - w.gx; cam.offY = gy - w.gy;
  applyFollow();
}
function stepFlight(f, dt) {
  if (f.inf) f.fuel = tankOf(f);                  // a test flight's warship: its tank never runs down (startTestShip)
  if (f.trip || f.hold) return stepTrip(f, dt);   // flying itself, or waiting in orbit (cruise.js)
  const F = flightCfg(f), k = f.in || 0;          // its pilot's keys (see feedSteer)
  if (k & IN.max) f.throttle = 1;
  if (k & IN.up) f.throttle = Math.min(1, f.throttle + F.throttleRate * dt);
  if (k & IN.down) f.throttle = Math.max(0, f.throttle - F.throttleRate * dt);
  f.a += ((k & IN.right ? 1 : 0) - (k & IN.left ? 1 : 0)) * F.turn * dt;
  const n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n, tank = tankOf(f), zone0 = f.over ? null : pullZone(f.x, f.y, game.time - dt);
  for (let j = 0; j < n && !f.done; j++) {
    f.m = rocketMass(f);
    const w = awayOver(f);
    let thrust = f.fuel > 0 && f.engine ? F.thrust * f.throttle : 0;
    const burn = thrust / F.ve / F.wet * tank * h * (w ? w.flight.burn : 1);   // fuel thrown out: mass flow = thrust / exhaust speed (over another world the engine runs gentle)
    if (burn > f.fuel) { thrust *= f.fuel / burn; f.fuel = 0; } else f.fuel -= burn;
    f.burning = thrust > 0;
    const acc = thrust / f.m, was = f.over;
    // over another world the engine is throttled to its weak gravity: full throttle lifts at `lift` x its pull (a quarter
    // hovers on the Moon), and pushes across the ground at only `push` of its strength. Else even a touch of throttle shot it up.
    // (gliding over a world, its whole push steers it across the ground; lit on the ground, it lifts off: `lift` > 0)
    const ev = flyStep(f, h, game.time - dt + j * h, Math.cos(f.a) * acc, Math.sin(f.a) * acc, f.over ? acc : 0);
    if (!f.landed) f.t += h;
    if (ev === 'touch') { touchDown(f); continue; }
    if (ev === 'sun') {                            // into the Sun: nothing comes out
      tell(f.player ?? 0, `${vName(f)} flew into the Sun and burned up.`);
      return f.ship ? shipDies(f, 'flew into the Sun') : endFlight(f);
    }
    if (ev === 'giant') {                          // into a gas giant: crushed in its clouds
      const g = f.into; f.into = null;
      tell(f.player ?? 0, `${vName(f)} fell into ${g.the}'s clouds and was crushed.`);
      return f.ship ? shipDies(f, `fell into ${g.the}`) : endFlight(f);
    }
    if (was && !f.over) {
      f.left = true;
      if (farWorld(WORLD_N[was])) {                // clear of a far world: a rocket climbs up into orbit round it by itself;
        if (f.ship) { flightView(f); continue; }   // a warship flies on by hand
        startTrip(f, WORLD_N[was], CFG.rocket.cruise.up);
        return flightView(f);
      }
    }
    if (awayOver(f) && was !== f.over) {
      f.trail = []; floatAt(f, 6, `OVER ${awayOver(f).the.toUpperCase()}`, '#cfd6e0');
      if (farWorld(awayOver(f))) flightView(f);    // (the view locks onto that world, as a cruise's does)
    }
    // (no ship is lost for flying far from home any more: it keeps going until you turn it round)
  }
  if (f.landed || f.done) return;
  if (awayOver(f) && awayOver(f).sky.spin !== 'locked') f.a += 2 * Math.PI / awayOver(f).sky.spin * dt;   // (it turns with the ground under it)
  if (!awayOver(f)) {                                          // (over another world, its trail would smear as that moves)
    const last = f.trail[f.trail.length - 1];
    if (!last || Math.hypot(f.x - last[0], f.y - last[1]) > 3) { f.trail.push([f.x, f.y]); if (f.trail.length > 1500) f.trail.shift(); }
  }
  if (f.over) { f.orbit = false; return; }
  const zone = pullZone(f.x, f.y, game.time);
  if (zone0 && zone !== zone0) {                   // out of one planet's pull, or into one
    if (zone === SUN_B) { floatSpace(f.x, f.y - 6, 'ROUND THE SUN', '#ffd38a'); tell(f.player ?? 0, `${vName(f)} is out of ${theName(zone0)}'s pull: it now goes round the Sun.`); }
    else { floatSpace(f.x, f.y - 6, `INTO ${bodyName(zone).toUpperCase()}'S PULL`, '#9fe3ff'); if (zone !== HOME) tell(f.player ?? 0, `${vName(f)} is in ${theName(zone)}'s pull.`); }
  }
  if (zone !== HOME) { f.orbit = false; return; }  // (round the Sun or another planet: not an orbit of your world)
  if (nearWorld(f)) { f.orbit = false; return; }   // (by the Moon its pull bends the path: not an orbit of your world)
  const o = orbitOf(f.x, f.y, f.vx, f.vy), r = Math.hypot(f.x - DISK.cx, f.y - DISK.cy), safe = DISK.R + F.atm;
  const inOrbit = !o.escape && r > safe && o.pe > safe;
  if (inOrbit && !f.orbit) {
    f.orbit = true;
    if (!f.everOrbit) { f.everOrbit = true; floatSpace(f.x, f.y - 6, 'IN ORBIT!', '#f2c14e'); tell(f.player ?? 0, `${vName(f)} is in orbit: ${Math.round(o.pe - DISK.R)} to ${Math.round(o.ap - DISK.R)} tiles above the rim, once round every ${Math.round(o.period)} s.`); }
  } else if (!inOrbit) f.orbit = false;
}
// the world a rocket out in space is close to, close enough that its pull bends the path
const nearWorld = f => NEAR.find(w => { const M = placeAt(w, game.time); return Math.hypot(f.x - M.x, f.y - M.y) < w.r * 4; });
// ---------- the body a ship's speed is measured against (the flight card's SPEED) ----------
// Each body holds sway out to its sphere of influence: its orbit's size x (its pull / its parent's pull)^0.4. Of those a ship
// is inside, the smallest is the one it's flying round; inside none, it's the Sun's. Your world's is set by hand
// (CFG.rocket.flight.sphere: by the formula it wouldn't hold the Moon). The Sun's and a
// gas giant's pull are what their worlds' years make them; every far world holds sway at least twice as far out as the
// orbit a rocket waits in round it, and 4 times its radius. Inside one, only it and its moons pull a ship (flyNearPlanet).
let frameBodies = null, sphereInfo = null;          // sphereInfo: by body (and the Sun): { reach, mu }
function speedBodies() {
  if (frameBodies) return frameBodies;
  const TAU2 = 4 * Math.PI * Math.PI, sunMu = SUN_MU;
  const giantMu = G => { const m = AWAY.find(w => w.round === G); return m ? TAU2 * m.orbitR ** 3 / m.period ** 2 : sunMu * 1e-3; };
  const muOf = b => GIANT[b.key] === b ? giantMu(b) : pullOf(b);
  const soi = (b, parentMu) => b.orbitR * Math.pow(muOf(b) / parentMu, 0.4);
  sphereInfo = new Map([[SUN_B, { reach: Infinity, mu: sunMu }], [HOME, { reach: earthSphere(), mu: pullOf(HOME) }]]);
  frameBodies = [{ name: 'Earth', at: () => HOME_PLACE, reach: earthSphere(), w: HOME }];
  // A gas giant's by the formula is huge (a third of the way to the Sun): it reaches twice as far as its farthest moon.
  for (const G of Object.values(GIANT)) {
    const reach = Math.max(Math.min(soi(G, sunMu), 2 * Math.max(G.r, ...moonsOf(G).map(m => m.orbitR))), 4 * G.r);
    frameBodies.push({ name: G.name, at: t => placeAt(G, t), reach, w: G });
    sphereInfo.set(G, { reach, mu: muOf(G) });
  }
  // A small world's by the formula can be smaller than the world itself: every far one's reaches at least 4 times its radius.
  for (const w of AWAY) {
    const parentMu = w.round ? muOf(w.round) : sunMu, near = NEAR.includes(w);
    const reach = Math.max(soi(w, parentMu), 2 * holdR(w), near ? 0 : 4 * w.r);
    frameBodies.push({ name: w.name, at: t => placeAt(w, t), reach, w, near });
    sphereInfo.set(w, { reach, mu: pullOf(w) });
  }
  return frameBodies;
}
const sphereOfB = b => { if (!sphereInfo) speedBodies(); return sphereInfo.get(b); };
// the neighbour of yours (the Moon) whose sphere of influence (x, y) is in at time t, or null: the path ahead is drawn round it there
function nearSphere(x, y, t) {
  let best = null, bestR = Infinity;
  for (const b of speedBodies()) {
    if (!b.near || b.reach >= bestR) continue;
    const M = placeAt(b.w, t);
    if (Math.hypot(x - M.x, y - M.y) < b.reach) { best = b.w; bestR = b.reach; }
  }
  return best;
}
// the shape of the path round world w (gravity alone), as orbitOf does round yours: periapsis, apoapsis, from its middle
function orbitRound(w, x, y, vx, vy, t) {
  const M = bodyAt(w, t), mu = pullOfBody(w), dx = x - M.x, dy = y - M.y, ux = vx - M.vx, uy = vy - M.vy;
  const r = Math.hypot(dx, dy), v2 = ux * ux + uy * uy, eps = v2 / 2 - mu / r, h = dx * uy - dy * ux, rv = dx * ux + dy * uy;
  const ex = ((v2 - mu / r) * dx - rv * ux) / mu, ey = ((v2 - mu / r) * dy - rv * uy) / mu, e = Math.hypot(ex, ey), pe = h * h / mu / (1 + e);
  return eps >= 0 ? { escape: true, pe, e, ex, ey } : { escape: false, pe, ap: -mu / (2 * eps) * (1 + e), e, ex, ey };
}
// m:ss, for how long until something on the path ahead
const mmss = s => { const n = Math.max(0, Math.ceil(s)); return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; };
// { name, vx, vy } of the body ship f is measured against now
function speedFrame(f) {
  const t = game.time;
  if (f.over) { const w = WORLD_N[f.over]; return { name: w === HOME ? 'Earth' : w.name, vx: 0, vy: 0 }; }   // (over its ground: acrossOf)
  let best = null, bestR = Infinity, M = null;
  for (const b of speedBodies()) {
    if (b.reach >= bestR) continue;
    const P = b.at(t);
    if (Math.hypot(f.x - P.x, f.y - P.y) < b.reach) { best = b; bestR = b.reach; M = P; }
  }
  if (!best) { const S = sunAt(t); return { name: 'Sun', vx: S.vx, vy: S.vy }; }
  return { name: best.name, vx: M.vx, vy: M.vy };
}
// how fast ship f goes, against that body (over a world's ground: across it)
function relSpeed(f) {
  const B = speedFrame(f);
  return { name: B.name, v: f.landed ? 0 : f.over ? acrossOf(f) : Math.hypot(f.vx - B.vx, f.vy - B.vy) };
}
function endFlight(f) {
  f.done = true;
  if (game.flying === f) game.flying = null;
}
// where a rocket is drawn: carried on between sim steps at its own speed, so it glides (one parked on another world goes round with it)
const rocketSize = z => Math.max(z * 4, 26);   // a rocket and its pad span 4 tiles (never under 26 px)
const shownFlight = f => f.done || (f.landed && !awayOver(f)) ? [f.x, f.y] : [f.x + f.vx * lead, f.y + f.vy * lead];
function flightStatus(f) {
  const F = CFG.rocket.flight, r = Math.hypot(f.x - DISK.cx, f.y - DISK.cy), o = orbitOf(f.x, f.y, f.vx, f.vy), w = awayOver(f), near = !f.over && nearWorld(f);
  if (f.landed) return w ? `On ${w.the}` : f.left ? 'Landed' : 'On the pad';
  if (f.hold) return `In orbit round ${theName(holdWorld(f))}`;
  if (f.trip) return f.trip.spot ? 'Going down' : f.trip.dur <= CFG.rocket.cruise.up ? 'Climbing to orbit' : `On its way to ${theName(tripWorld(f))}`;
  if (w) return `Over ${w.the}`;
  if (f.over) return 'Over your land';
  if (!inEarthSphere(f.x, f.y)) {                  // round the Sun, or another planet
    const b = sphereAt(f.x, f.y, game.time), o = orbitRound(b, f.x, f.y, f.vx, f.vy, game.time);
    if (b === SUN_B) return o.escape ? 'Leaving the Sun behind' : 'Going round the Sun';
    return !o.escape && o.pe > b.r ? `In orbit round ${b.the}` : `Near ${b.the}`;
  }
  const sph = !f.over && nearSphere(f.x, f.y, game.time), so = sph && orbitRound(sph, f.x, f.y, f.vx, f.vy, game.time);
  if (so && !so.escape && so.pe > sph.r) return `In orbit round ${sph.the}`;   // (going round the Moon, clear of its ground)
  if (near) return `Near ${near.the}`;
  if (f.orbit) return 'In orbit';
  if (o.escape) return 'Escaping the world';
  if (r < DISK.R + F.atm) return 'In the upper air';
  return o.pe < DISK.R ? 'Falling back' : 'Coasting';
}
// The path ahead with the engine off, until it touches down, comes round once, or runs past how far ahead it's worked out.
// Each stretch of it is drawn round the body whose sphere of influence it's in (sphereAt): your world, the Moon or the Sun.
// The first stretch is round that body as it is now (`anchor`); each later one round the body as it will be when the ship
// gets there (a ghost, drawn dashed). Once the path has gone out round the Sun, all of it from there on is drawn as though
// the Sun stood where it is now (your world moves on round it meanwhile), so an orbit round the Sun is a closed loop round it.
// Points over another world are placed on it where it will be then (`ghost`, with the world itself as `of`), or, flying over
// it now, given as its tiles (`grid`: that world).
// Its stretches: your world's sphere, the Moon's, the Sun's, another planet's (Aries, a gas giant), a giant's moon's.
// `encs`: every sphere it comes into, and when (`soi`: the first), `exits`: where it leaves one (`exit`: the first),
// `close`: its closest pass over the world of `soi`, `ghosts`: bodies where they will be ({ x, y, of, t, leave }: the world
// it leaves for the Sun, or one it comes to), `sunOrbit`: the shape of its orbit round the Sun (orbitRound).
function sphereAt(x, y, t) {
  if (inEarthSphere(x, y)) return nearSphere(x, y, t) || HOME;
  const b = planetAt(x, y, t);
  if (!b) return SUN_B;
  for (const m of moonsOf(b)) { const M = placeAt(m, t); if (Math.hypot(x - M.x, y - M.y) < sphereOfB(m).reach) return m; }
  return b;
}
function predictPath(f) {
  const s = { x: f.x, y: f.y, vx: f.vx, vy: f.vy, over: f.over || 0, h: f.h || 0, vh: f.vh || 0, gx: f.gx, gy: f.gy, gvx: f.gvx, gvy: f.gvy, landed: false, m: rocketMass(f), ship: !!f.ship };
  const pts = [], grid = awayOver(s), now = game.time, S0 = sunAt(now), encs = [], exits = [], ghosts = [];
  let t = now, ang = 0, ghost = null, entry = null, close = null, closing = true, sunOrbit = null, sunRoot = false;
  let ref = grid ? null : sphereAt(s.x, s.y, t);
  if (ref === SUN_B) { sunRoot = true; sunOrbit = orbitRound(SUN_B, s.x, s.y, s.vx, s.vy, t); }
  // where body b is drawn at time tt: where it is then, shifted along with the Sun to where the Sun is now once the path is round the Sun
  const drawnAt = (b, tt) => {
    const M = bodyAt(b, tt);
    if (!sunRoot) return { ...M, of: b };
    const S = sunAt(tt);
    return { ...M, x: M.x - S.x + S0.x, y: M.y - S.y + S0.y, of: b };
  };
  let anchor = ref ? { ...drawnAt(ref, t), now: true } : null;
  const centre = () => ref ? bodyAt(ref, t) : HOME_PLACE, angle = () => { const C = centre(); return Math.atan2(s.y - C.y, s.x - C.x); };
  let prev = angle();
  const spot = () => {                             // where to draw the rocket at time t
    const w = awayOver(s);
    if (grid) return [s.gx, s.gy];
    if (w) return gridToWorldAt(w, s.gx, s.gy, anchor && anchor.of === w ? anchor : ghost || drawnAt(w, t));
    if (!ref) return [s.x, s.y];
    const M = bodyAt(ref, t);
    return [s.x - M.x + anchor.x, s.y - M.y + anchor.y];
  };
  const put = () => pts.push(spot());
  const done = (end, more) => ({ pts, end, entry, grid, ghost, soi: encs[0] || null, encs, exit: exits[0] || null, exits, ghosts, close, sunOrbit, t: t - now, ...more });
  for (let k = 0; k < 6000; k++) {
    const h = s.over ? 0.1 : ref === SUN_B ? 1.5 : ref && ref !== HOME && !NEAR.includes(ref) ? 0.1 : 0.2, was = s.over;   // (round the Sun everything is slow and far: bigger steps; by a small far world, smaller)
    const ev = flyStep(s, h, t, 0, 0, 0);
    t += h;
    if (awayOver(s) && was !== s.over && !grid) ghost = anchor && anchor.of === awayOver(s) ? anchor : drawnAt(awayOver(s), t);
    if (grid && awayOver(s) !== grid) return done('away');      // flies off that world's edge
    // from space, where it comes down over a world's rim: re-entry at home, arrival anywhere else (`to`). The path goes on over
    // the ground from there (`entry` marks the spot, and `first` the point it is at)
    if (!was && s.over) { put(); entry = { first: pts.length - 1, t: t - now, to: awayOver(s) }; continue; }
    if (entry && was && !s.over) { put(); return done('skip'); }   // too fast: back out to space
    if (ev === 'sun') { put(); return done('sun'); }
    if (ev === 'giant') { put(); return done('giant', { into: s.into }); }
    if (!s.over && !grid) {                        // into a sphere of influence, or out of one
      const sw = sphereAt(s.x, s.y, t);
      if (sw !== ref) {
        put();                                     // (its last point round the body it leaves)
        const out = sw === parentOf(ref);          // out to what it goes round (the Moon to Earth, Earth or Aries to the Sun)
        // (a path that runs along the edge of a pull slips in and out of it again and again: each world gets one mark for
        // coming into its pull and one for leaving it, and slipping back in soon after leaving isn't an encounter)
        const slip = !out && exits.some(e => e.from === sw && t - now - e.t < 60);
        if (out && !exits.some(e => e.from === ref)) { exits.push({ first: pts.length - 1, t: t - now, from: ref }); if (encs[0] && encs[0].to === ref) closing = false; }
        if (sw === SUN_B && !sunRoot) {            // from here on, drawn round the Sun as it is now
          sunRoot = true;
          ghosts.push({ ...drawnAt(ref, t), t: t - now, leave: true });   // (the world it leaves, where that will be then)
          sunOrbit = orbitRound(SUN_B, s.x, s.y, s.vx, s.vy, t);
        }
        ref = sw; anchor = drawnAt(sw, t);
        put();                                     // (its first point round the body it comes to)
        if (!out && !slip && !encs.some(e => e.to === sw)) {
          encs.push({ first: pts.length - 1, t: t - now, to: sw });
          ghosts.push({ ...anchor, t: t - now });
          if (encs.length === 1) ghost = anchor;
        }
        ang = 0; prev = angle();
        continue;
      }
      if (closing && encs[0] && ref === encs[0].to) {   // its closest pass over the world it's come to
        const M = bodyAt(ref, t), d = Math.hypot(s.x - M.x, s.y - M.y) - ref.r;
        if (!close || d < close.d) close = { d, t: t - now, at: spot(), of: ref };
      }
    }
    if (k % (ref === SUN_B ? 2 : 3) === 0) put();
    if (s.over && acrossOf(s) < 0.05) { put(); return done('stop'); }   // (hovering)
    if (ev === 'touch') { put(); return done('land', { kind: touchKind(s), across: acrossOf(s), down: Math.max(0, -s.vh) }); }
    if (!s.over) {
      const a = angle();
      let da = a - prev; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
      ang += da; prev = a;
      if (Math.abs(ang) > 2 * Math.PI) return done('loop');   // once round what it's in the sphere of
    }
  }
  return done('more');
}
// the air: a thin blue halo round the rim, fading out where the air ends
function drawAtmosphere(z) {
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  const F = CFG.rocket.flight, [sx, sy] = toScreen(DISK.cx, DISK.cy), R = (DISK.R - 0.75) * z, A = (DISK.R + F.atm) * z;   // (from the ground's cut edge)
  if (A - R < 3) return;
  const g = ctx.createRadialGradient(sx, sy, R, sx, sy, A);
  g.addColorStop(0, 'rgba(150,200,255,0.30)'); g.addColorStop(0.3, 'rgba(130,180,255,0.12)'); g.addColorStop(1, 'rgba(110,160,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(sx, sy, A, 0, Math.PI * 2); ctx.arc(sx, sy, R, 0, Math.PI * 2, true); ctx.fill('evenodd');
}
// ---------- rocket effects: flames, smoke, launch billows, dust, steering puffs, venting ----------
// All drawn on this screen only (they never touch the shared world): a list of soft puffs, each in world tiles,
// or in another world's tiles (`on`: that world) so dust stays on its ground as it goes round.
const RFX = { list: [], last: 0 };
function puff(x, y, vx, vy, life, r0, r1, col, a, o = {}) {
  if (RFX.list.length > 1800) return;
  RFX.list.push({ x, y, vx, vy, t: 0, life, r0, r1, col, a, drag: o.drag ?? 1.2, rise: o.rise || 0, hot: o.hot || 0, on: o.on || null, tint: o.tint || null });
}
const frnd = (a, b) => a + Math.random() * (b - a);
// air round a rocket, 0..1 (smoke only shows where there's air to carry it)
function airAround(f) {
  if (awayOver(f)) return 0;
  if (f.over) return Math.exp(-Math.max(0, f.h || 0) / CFG.rocket.flight.scaleH);
  return airAt(Math.hypot(f.x - DISK.cx, f.y - DISK.cy));
}
// what a rocket throws off this frame
function rocketEmit(f, z, dt) {
  const size = rocketSize(z), sc = size / (4 * z), fx = Math.cos(f.a), fy = Math.sin(f.a), nx = -fy, ny = fx;
  const [px, py] = shownFlight(f), tail = size * 0.42 / z, bx = px - fx * tail, by = py - fy * tail;
  const air = airAround(f), thr = f.burning ? (f.trip ? 1 : f.throttle) : 0, rate = (r) => { let n = r * dt; let k = Math.floor(n); if (Math.random() < n - k) k++; return k; };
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
    // low over another world: the engine blasts the dust out in a ring under it (no air: it flies and falls, no smoke)
    const away = awayOver(f);
    if (away && (f.h || 0) < 20) {
      const near = 1 - (f.h || 0) / 20;
      for (let k = rate(170 * Math.max(thr, 0.35) * near); k > 0; k--) {
        const ang = Math.random() * Math.PI * 2, s = frnd(8, 20) * sc;
        puff(f.gx + Math.cos(ang) * 0.6 * sc, f.gy + Math.sin(ang) * 0.6 * sc, Math.cos(ang) * s, Math.sin(ang) * s, frnd(1, 2),
          0.4 * sc, frnd(1.4, 2.4) * sc, frnd(...away.look.dust), 0.7, { on: away, drag: 2, tint: away.look.dustTint });
      }
    }
  }
  // steering: puffs from the jets by the nose, out the side away from the turn
  const turn = ((f.in || 0) & IN.right ? 1 : 0) - ((f.in || 0) & IN.left ? 1 : 0);
  if (turn && !f.landed && !f.trip && !f.hold) {
    const drag = awayOver(f) && farWorld(awayOver(f)) ? 0 : 3;   // (a far world rushes through space, and its air with it)
    const tip = size * 0.36 / z, tx = px + fx * tip, ty = py + fy * tip;
    for (let k = rate(30); k > 0; k--) {
      const s = frnd(5, 9) * sc;
      puff(tx - nx * turn * 0.25 * sc, ty - ny * turn * 0.25 * sc, -nx * turn * s + f.vx, -ny * turn * s + f.vy, frnd(0.35, 0.6), 0.12 * sc, 0.6 * sc, 240, 0.8, { drag });
    }
    const bt = size * 0.3 / z, ux = px - fx * bt, uy = py - fy * bt;   // and the jets by the tail, out the other side
    for (let k = rate(30); k > 0; k--) {
      const s = frnd(5, 9) * sc;
      puff(ux + nx * turn * 0.25 * sc, uy + ny * turn * 0.25 * sc, nx * turn * s + f.vx, ny * turn * s + f.vy, frnd(0.35, 0.6), 0.12 * sc, 0.6 * sc, 240, 0.8, { drag });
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
const WHITE = [1, 1, 1];
function drawRfx(z) {
  for (const p of RFX.list) {
    const [sx, sy] = p.on ? toScreenRaw(...worldToSpace(p.on, p.x, p.y)) : toScreenRaw(p.x, p.y);
    const e = 1 - (1 - p.t) ** 4, r = (p.r0 + (p.r1 - p.r0) * e) * z;   // (billows out fast, then hangs)
    if (sx < -r || sy < -r || sx > cw + r || sy > ch + r) continue;
    const a = p.a * (1 - p.t) ** 1.3 * Math.min(1, p.t * 12);
    const hot = p.t < p.hot ? 1 - p.t / p.hot : 0, c = p.col;   // fresh exhaust smoke glows orange for a moment
    const [tr, tg, tb] = p.tint || WHITE;          // (dust has the colour of its world)
    const R = Math.round((c + (255 - c) * hot) * tr), G = Math.round((c + (170 - c) * hot) * tg), B = Math.round((c + (90 - c) * hot) * tb);
    if (r > 5) {                                   // a shaded underside, so the clouds look round and heavy
      ctx.fillStyle = `rgba(${(c - 70) * tr},${(c - 66) * tg},${(c - 60) * tb},${(a * 0.5).toFixed(3)})`;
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
// The spheres of influence, for a ship you fly: faint dashed rings round every world (outside all of them only the Sun
// pulls), each named at its top. Not your own world's: the owner found it clutter (leaving it, the path's X says when)
function drawSpheres(z) {
  for (const b of speedBodies()) {
    if (b.w === HOME) continue;
    const P = b.w === HOME ? HOME_PLACE : frameOf(b.w), [cx, cy] = toScreenRaw(P.x, P.y), r = b.reach * z;
    if (r < 25) continue;
    orbitRing(cx, cy, r, 'rgba(159,227,255,0.28)', 6);
    if (cy - r > 30 && cy - r < ch - 30 && cx > 0 && cx < cw) {
      ctx.font = "600 10px 'Segoe UI', Arial, sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.lineWidth = 3;
      const txt = `edge of ${theName(b.w)}'s pull`;
      ctx.strokeStyle = 'rgba(4,6,12,0.85)'; ctx.strokeText(txt, cx, cy - r - 4);
      ctx.fillStyle = 'rgba(159,227,255,0.75)'; ctx.fillText(txt, cx, cy - r - 4);
    }
  }
}
function drawFlights(z) {
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  const fdt = stepRfx(); RFX.dt = fdt;
  for (const f of game.flights) if (!f.done && !f.ship && (!f.landed || f.burning)) rocketEmit(f, z, fdt);
  drawRfx(z);
  drawFire(z, fdt);
  for (const f of game.flights) {
    if (f.done) continue;
    const mine = game.flying === f;
    if (false && f.trail.length > 1) {              // where it has been (off for now: the owner found it confusing beside the path ahead)
      ctx.beginPath();
      f.trail.forEach((q, k) => { const [sx, sy] = toScreen(q[0], q[1]); k ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
      const [ex, ey] = toScreen(...shownFlight(f)); ctx.lineTo(ex, ey);
      ctx.strokeStyle = mine ? 'rgba(242,193,78,0.55)' : 'rgba(242,193,78,0.25)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    if (f.trip || f.hold) { drawTrip(f, z); if (mine) flyPred = null; } else if (!f.landed && (mine || f.orbit)) {          // where it is going: a dotted line
      const P = predictPath(f), at = P.grid ? (x, y) => toScreen(...worldToSpace(P.grid, x, y)) : toScreen;
      const land = P.end === 'land', L = landOf(f, P.grid || P.entry && P.entry.to), E = P.entry;
      // how the touchdown goes: green gently, gold a little too fast, red too fast (or the ocean)
      const worst = land ? Math.max(P.across / L.v, P.down / L.vh) : 0;
      const good = land && P.kind === 'ok', close = land && P.kind === 'fast' && worst <= L.close;
      const xCol = good ? '#7be08a' : close ? '#f2c14e' : '#ff7a6b';
      if (mine) flyPred = { P, f };
      if (mine && !f.over) drawSpheres(z);          // how far each pull reaches
      // the worlds it comes to (and the one it leaves for the Sun), where they will be when it gets there: dashed
      const ghostsOf = mine ? [...P.ghosts, ...(P.ghost && !P.ghost.now && !P.ghosts.some(g => g.of === P.ghost.of) ? [P.ghost] : [])] : [];
      for (const G of ghostsOf) {
        const [gx, gy] = toScreen(G.x, G.y), gr = Math.max(G.of.r * z, 3);
        ctx.setLineDash([6, 6]); ctx.strokeStyle = 'rgba(207,214,224,0.55)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(gx, gy, gr, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        const sr = !G.leave && G.of !== HOME && sphereOfB(G.of) ? sphereOfB(G.of).reach * z : 0;   // (and how far its pull reaches, then: not your world's)
        if (sr >= 25) orbitRing(gx, gy, sr, 'rgba(159,227,255,0.18)', 6);
        if (G.leave && gr < 60) {                   // (so the jump to where the path goes on round the Sun makes sense)
          ctx.font = "600 10px 'Segoe UI', Arial, sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.lineWidth = 3;
          ctx.strokeStyle = 'rgba(4,6,12,0.85)'; ctx.strokeText(`${bodyName(G.of)} as you leave it`, gx, gy + gr + 4);
          ctx.fillStyle = '#cfd6e0'; ctx.fillText(`${bodyName(G.of)} as you leave it`, gx, gy + gr + 4);
        }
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
        ctx.lineWidth = 2.5; ctx.strokeStyle = E.to ? '#cfd6e0' : '#ffa64d'; ctx.stroke();
        ctx.fillStyle = E.to ? 'rgba(235,240,248,0.9)' : 'rgba(255,220,150,0.9)'; ctx.beginPath(); ctx.arc(cx, cy, q * 0.35, 0, Math.PI * 2); ctx.fill();
        if (mine) {
          const [ox, oy] = E.to ? at(P.ghost.x, P.ghost.y) : toScreen(DISK.cx, DISK.cy), out = Math.atan2(cy - oy, cx - ox);
          label([[`${E.to ? `Over ${E.to.the}` : 'Re-entry'} in ${mmss(E.t)}`, E.to ? '#e6ebf2' : '#ffc07a']],
            cx + Math.cos(out) * (q + 8), cy + Math.sin(out) * (q + 8), Math.cos(out) < -0.3 ? 'right' : Math.cos(out) > 0.3 ? 'left' : 'center');
        }
      }
      // the encounter: where it comes into the Moon's sphere of influence (from there on the path is drawn round the Moon as it
      // will be then, dashed), its closest pass, and where it leaves that sphere again; each with how long until it gets there
      const ring = (x, y, col, q) => {
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(4,6,12,0.8)'; ctx.beginPath(); ctx.arc(x, y, q, 0, Math.PI * 2); ctx.stroke();
        ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.stroke();
      };
      if (mine) for (const N of P.encs.slice(0, 3)) {
        if (N.t <= 0.3 || !P.pts[N.first]) continue;
        const [cx, cy] = at(...P.pts[N.first]);
        ring(cx, cy, '#9fe3ff', 6);
        label([[`${bodyName(N.to)} in ${mmss(N.t)}`, '#9fe3ff'], ['into its pull', '#cfd6e0', true]], cx + 12, cy, 'left');
      }
      if (mine && P.close && !(E && E.to === P.close.of)) {
        const [cx, cy] = at(...P.close.at);
        ctx.fillStyle = '#9fe3ff'; ctx.beginPath(); ctx.arc(cx, cy, 3.5, 0, Math.PI * 2); ctx.fill();
        label([[`Closest: ${Math.max(0, Math.round(P.close.d)).toLocaleString('en')} over ${theName(P.close.of)}`, '#e6ebf2'], [`in ${mmss(P.close.t)}`, '#cfd6e0', true]], cx + 8, cy, 'left');
      }
      if (mine) for (const X of P.exits.slice(0, 3)) {
        if (!P.pts[X.first]) continue;
        const [cx, cy] = at(...P.pts[X.first]);
        ring(cx, cy, '#cfd6e0', 4.5);
        label([[`Out of ${theName(X.from)}'s pull in ${mmss(X.t)}`, '#cfd6e0', true]], cx + 10, cy, 'left');
      }
      // where the path runs out (heading far from your world, or past how far ahead it's worked out): an X, and how long until then
      // (or into the Sun: a red X)
      if (mine && !f.over && (P.end === 'more' || P.end === 'sun' || P.end === 'giant') && P.pts.length > 1) {
        const [cx, cy] = at(...P.pts[P.pts.length - 1]), q = 6, sun = P.end !== 'more';
        for (const [w, col] of [[5, 'rgba(4,6,12,0.85)'], [2.5, sun ? '#ff7a6b' : '#ffc07a']]) {
          ctx.lineWidth = w; ctx.strokeStyle = col; ctx.beginPath();
          ctx.moveTo(cx - q, cy - q); ctx.lineTo(cx + q, cy + q); ctx.moveTo(cx + q, cy - q); ctx.lineTo(cx - q, cy + q); ctx.stroke();
        }
        label(sun ? [[`Into ${P.end === 'giant' ? P.into.the : 'the Sun'} in ${mmss(P.t)}`, '#ff7a6b'], ['nothing comes back from there', '#cfd6e0', true]]
          : [[`Path ahead: ${mmss(P.t)}`, '#ffc07a'], ['it goes on past here', '#cfd6e0', true]], cx + q + 8, cy, 'left');
      }
      if (land && P.pts.length) {                   // an X where it will touch down
        const [cx, cy] = at(...P.pts[P.pts.length - 1]), q = mine ? 8 : 5;
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(4,6,12,0.8)'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(cx - q, cy - q); ctx.lineTo(cx + q, cy + q); ctx.moveTo(cx + q, cy - q); ctx.lineTo(cx - q, cy + q); ctx.stroke();
        ctx.strokeStyle = xCol; ctx.lineWidth = 2.5; ctx.stroke(); ctx.lineCap = 'butt';
      }
      if (P.end === 'skip' && mine && P.pts.length) {   // it crosses the world and out the other side
        const [cx, cy] = at(...P.pts[P.pts.length - 1]);
        ctx.fillStyle = '#ffa64d'; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
        label([['Flies past, back out to space', '#ffc07a'], ['slow down to stay over it', '#cfd6e0', true]], cx + 10, cy, 'left');
      }
      // mark the high and low points: round the far planet (or its moon) it's in the pull of; else of its orbit round the Sun
      // (the one it is on, or will be on once out of your world's pull: drawn round the Sun as it is now, as the path is);
      // else round the Moon inside its sphere of influence; else round your world
      const cur = !f.over && !P.grid ? sphereAt(f.x, f.y, game.time) : null, own = cur && cur !== HOME && cur !== SUN_B ? cur : null;
      const sph = own && !NEAR.includes(own) ? own : !f.over && !P.grid && P.sunOrbit ? SUN_B : own;
      const C = sph ? bodyAt(sph, game.time) : { x: DISK.cx, y: DISK.cy }, cR = sph ? sph.r : DISK.R;
      const o = sph === SUN_B ? P.sunOrbit : sph ? orbitRound(sph, f.x, f.y, f.vx, f.vy, game.time) : orbitOf(f.x, f.y, f.vx, f.vy);
      if (mine && !f.over && o.e > 0.02 && (sph === SUN_B || Math.hypot(f.x - C.x, f.y - C.y) > cR)) {
        const ux = o.ex / o.e, uy = o.ey / o.e;
        const marks = o.pe > cR ? [['Pe', o.pe, 1]] : [];   // (a low point under the rim: it comes down first, shown by re-entry)
        if (!o.escape) marks.push(['Ap', o.ap, -1]);
        for (const [lbl, d, sgn] of marks) {
          const [mx, my] = toScreen(C.x + ux * d * sgn, C.y + uy * d * sgn);
          if (mx < -40 || my < -40 || mx > cw + 40 || my > ch + 40) continue;
          ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.arc(mx, my, 3.5, 0, Math.PI * 2); ctx.fill();
          ctx.font = "600 11px 'Segoe UI', Arial, sans-serif"; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(4,6,12,0.85)';
          const txt = `${lbl} ${Math.round(d - cR).toLocaleString('en')}`;
          ctx.strokeText(txt, mx + 6, my); ctx.fillStyle = '#fff'; ctx.fillText(txt, mx + 6, my);
        }
      }
    }
    const [sx, sy] = toScreen(...shownFlight(f)), hgt = f.over ? clamp(f.h || 0, 0, 90) : 0;   // (drawn no higher than 90 up)
    const size = rocketSize(z) * (1 + hgt / 90), rot = f.a + Math.PI / 2 + (cam.rot || 0);
    if (f.over && (hgt > 0.3 || f.landed)) {        // its shadow on the ground: further off the higher it is
      const off = Math.min(hgt * Math.max(z, 1.2) * 0.3, rocketSize(z) * 2.2), sh = f.ship ? shipUnit(z, f) * 14 : rocketSize(z) * 0.32;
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
      WARSHIP.stamp(img, sx, sy, f.a + (cam.rot || 0), shipUnit(z, f) * (1 + hgt / 90));
      drawShipDamage(f, sx, sy, shipUnit(z, f) * WARSHIP.LEN * (1 + hgt / 90));
    } else {
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(rot);
      drawRocketImg(size);                           // (its fire is drawn under it, by drawFire)
      ctx.restore();
    }
    // one of yours, parked: a pulsing ring and a label to click to fly it again. A warship's shows only while the mouse
    // points at it (on a phone, never: tapping it takes the controls), so a fleet sitting about doesn't clutter the map
    const shipR = f.ship ? Math.max(shipUnit(z, f) * 50, 24) : 0;
    if (!mine && (f.player ?? 0) === ME && (!f.ship
      || (!TOUCH && mouse.in && mouse.down < 0 && !game.tool && !game.aiming && !laserMode && Math.hypot(mouse.x - sx, mouse.y - sy) < shipR))) {
      const pr = f.ship ? Math.max(shipR * 0.8, 16) + Math.sin(performance.now() / 300) * 2 : Math.max(size * 0.75, 16) + Math.sin(performance.now() / 300) * 2;
      ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(242,193,78,0.85)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(sx, sy, pr, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.font = "600 11px 'Segoe UI', Arial, sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      const txt = `${vName(f)} · ${say('click', 'tap')} to fly`;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(4,6,12,0.85)'; ctx.strokeText(txt, sx, sy + pr + 4);
      ctx.fillStyle = '#f2c14e'; ctx.fillText(txt, sx, sy + pr + 4);
    }
  }
}
// a warship's hurt: a flash over its hull for a moment after a hit (one that leaves it flying: see CFG.warship.hit)
function drawShipDamage(f, sx, sy, len) {
  const since = game.time + lead - (f.hitT ?? -99);
  if (since >= 0 && since < 0.6) {
    const k = 1 - since / 0.6, r = len * (0.35 + 0.4 * (1 - k));
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    g.addColorStop(0, `rgba(255,245,215,${0.9 * k})`); g.addColorStop(0.4, `rgba(255,150,60,${0.6 * k})`); g.addColorStop(1, 'rgba(255,80,30,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
  }
}
// near another world (out in space): how far off it is and how fast you're closing on it
function nearNote(f) {
  if (f.over) return '';
  let w = null, M = null, d = DISK.R * 3.6;
  const pl = inEarthSphere(f.x, f.y) ? null : planetAt(f.x, f.y, game.time), near = pl ? [pl, ...moonsOf(pl)] : NEAR;   // (or by a far planet)
  if (pl) d = Infinity;
  for (const o of near) { const P = placeAt(o, game.time), e = Math.hypot(f.x - P.x, f.y - P.y) - o.r; if (e <= d) { w = o; M = P; d = e; } }
  if (!w) return '';
  return `<div>${w.name} <b>${Math.max(0, Math.round(d))}</b> away · <b>${Math.hypot(f.vx - M.vx, f.vy - M.vy).toFixed(1)}</b> tiles/s to it</div>`;
}
// the flight card: shown while you fly. Small by default (status, engine, throttle, fuel, Stop flying); More opens the numbers and keys.
let hudFold = (() => { try { return localStorage.getItem('mc.flightFold') === '1'; } catch (e) { return false; } })();   // touch: the flight card folded to its name
let hudMore = false;   // (the More button is gone: the card shows only what you need)
// stop flying the rocket you fly: engine off, it keeps flying (or sits where it landed); click it, or press X, to fly it again
function parkRocket() {
  const f = game.flying;
  if (!f) return;
  if (f.trip || f.hold) {                          // it flies itself, or waits: nothing to warn about
    game.flying = null;
    return toast(`${vName(f)} ${f.hold ? `waits in orbit round ${theName(holdWorld(f))}` : 'flies on by itself'}. ${say('Press X', 'Tap Drive')} to go back to it.`);
  }
  act({ t: 'engine', id: f.n, on: false }); game.flying = null;
  const tail = `You'll get a warning ${ALARM_S} s before it gets anywhere.`;
  toast(say(`Stopped flying ${vName(f)}: it coasts on, engine off. ${tail} Click it (or press X) to fly it again.`, `Stopped flying ${vName(f)}: it coasts on, engine off. ${tail} Tap it to fly it again.`));
}
// (screen only) a rocket of yours that nobody is flying: a warning ALARM_S seconds before it gets somewhere, whether
// that's arriving over another world, coming back down over home, or touching down, so you can take it back in time
const ALARM_S = 20, alarmOf = new WeakMap();
function rocketAlarms() {
  const now = performance.now();
  for (const f of game.flights) {
    if (f.done || f.landed || f === game.flying || (f.player ?? 0) !== ME) { const s0 = alarmOf.get(f); if (s0) { s0.eta = null; s0.next = 0; } continue; }
    let st = alarmOf.get(f);
    if (!st) alarmOf.set(f, st = { next: 0, warned: null });
    if (now < st.next) continue;
    st.next = now + 1000;                          // (the path ahead is worked out once a second per rocket)
    const T = f.trip, P = T || f.hold ? {} : predictPath(f);
    let t = null, what = null;
    st.eta = null;
    let short = null;                              // (what the Drive button says)
    if (T) { t = T.t0 + T.dur - game.time; what = T.spot ? 'is over the ground' : `reaches ${theName(tripWorld(f))}`; short = T.spot ? 'Landing' : tripWorld(f) === HOME ? 'Earth' : tripWorld(f).name; if (T.dur <= CFG.rocket.cruise.up) t = null; }
    else {                                         // the first of: into the Moon's pull, over a world's rim, touching down
      if (P.soi && P.soi.t > 0.5) { t = P.soi.t; what = `comes into ${theName(P.soi.to)}'s pull`; short = bodyName(P.soi.to); }
      if (P.entry && P.entry.t > 0.5 && (t == null || P.entry.t < t)) { t = P.entry.t; what = P.entry.to ? `reaches ${P.entry.to.the}` : 'comes back down over home'; short = P.entry.to ? P.entry.to.name : 'Re-entry'; }
      if ((P.end === 'sun' || P.end === 'giant') && (t == null || P.t < t)) { const g = P.end === 'giant' ? P.into : SUN_B; t = P.t; what = `is about to fly into ${g.the}`; short = g.name; }
      if (P.end === 'land' && (t == null || P.t < t)) { t = P.t; what = P.kind === 'ok' ? 'touches down' : 'is about to hit the ground too fast'; short = P.kind === 'ok' ? 'Landing' : 'Crash'; }
    }
    if (t == null || t > ALARM_S) continue;
    const key = what + '|' + (f.over || 0);
    st.eta = game.time + t; st.what = short;
    if (st.warned === key) continue;
    st.warned = key;
    toast(`${vName(f)} ${what} in ${Math.max(1, Math.round(t))} s! ${say('Click Drive (or press X) to fly it.', 'Tap Drive to fly it.')}`, { alert: true, urgent: true, cat: 'space', at: [f.x, f.y], go: () => canPilot(f) && takeRocket(f), goText: 'Drive ›' });
  }
}
// the rocket of yours that's next to reach something (the Moon, home's air, the ground) within ALARM_S seconds, and
// how long it has: the Drive button shows it, counting down, and takes you to it. Screen-only: it reads the path ahead.
function rocketAlarm() {
  let best = null;
  for (const f of game.flights) {
    if (f === game.flying || !canPilot(f) || f.landed) continue;
    const st = alarmOf.get(f);
    if (!st || st.eta == null) continue;
    const left = st.eta - game.time;
    if (left <= 0 || left > ALARM_S + 1) { if (left <= 0) st.eta = null; continue; }
    if (!best || left < best.left) best = { f, left, what: st.what };
  }
  return best;
}
// the Drive buttons: with a rocket about to arrive, they say where and count down, and glow
let driveAlarm = '';
function updateDriveAlarm() {
  const A = rocketAlarm(), txt = A ? `${A.what} in ${Math.max(1, Math.ceil(A.left))}s` : '';
  if (txt === driveAlarm) return;
  driveAlarm = txt;
  for (const el of document.querySelectorAll('[data-act="drive"]')) {
    el.classList.toggle('alarm', !!A);
    let e = el.querySelector('.eta');
    if (A && !e) { e = document.createElement('span'); e.className = 'eta'; el.appendChild(e); }
    if (e) { if (A) e.textContent = txt; else e.remove(); }
  }
}
// the Back to ship button: shown while you fly and have dragged the view away from your ship
function shipBackBtn() {
  let b = document.getElementById('ship-back');
  const on = false;   // (Back to ship lives at the bottom of the flight card now)
  if (!b) {
    if (!on) return;
    b = document.createElement('button'); b.id = 'ship-back';
    b.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); backToShip(); });
    document.body.appendChild(b);
  }
  if (!on) { b.style.display = 'none'; return; }
  const small = TOUCH || innerWidth < 700, html = `<svg width="13" height="13" viewBox="0 0 14 14" style="vertical-align:-2px;margin-right:6px" aria-hidden="true"><circle cx="7" cy="7" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="7" cy="7" r="2" fill="currentColor"/><path d="M7 0v3M7 11v3M0 7h3M11 7h3" stroke="currentColor" stroke-width="1.5"/></svg>Back to ship${say(' (C)', '')}`;
  if (b.dataset.html !== html) { b.dataset.html = html; b.innerHTML = html; }
  b.style.cssText = hudBtnStyle('gold', small, 12) + `;position:fixed;left:50%;transform:translateX(-50%);top:calc(var(--top-h, 56px) + ${small ? 10 : 14}px);flex:none;z-index:31;padding:${small ? '9px 16px' : '8px 18px'};font-size:${small ? 12 : 13}px;display:block`;
}
function flightHud() {
  rocketAlarms(); updateDriveAlarm(); shipBackBtn();
  let el = document.getElementById('flight-hud');
  const small = TOUCH || innerWidth < 700;
  if (!el) {
    el = document.createElement('div');
    el.id = 'flight-hud';
    // a phone: a narrower panel tucked under the top bar, clear of the steering pad at the bottom
    el.style.cssText = (small ? 'position:fixed;right:8px;top:calc(var(--top-h, 56px) + 8px);width:164px;padding:7px 9px;font:600 11px "Segoe UI",Arial,sans-serif;line-height:1.45;'
      : 'position:fixed;right:14px;top:calc(var(--top-h, 56px) + 64px);width:244px;padding:9px 11px;font:600 12px "Segoe UI",Arial,sans-serif;line-height:1.5;') +
      'background:rgba(14,18,26,0.9);border:1px solid rgba(255,255,255,0.14);border-radius:10px;color:#e8edf2;z-index:30;display:none;' +
      (TOUCH ? 'pointer-events:auto' : 'pointer-events:none');   // (touch: it takes the presses on it, so holding its text never moves the laser target or pans the map)
    document.body.appendChild(el);
    // its buttons are rebuilt ten times a second, so catch the press itself rather than a click
    el.addEventListener('pointerdown', e => {
      e.stopPropagation();
      const b = e.target.closest && e.target.closest('[data-act]');
      if (!b || !game.flying) return;
      e.preventDefault();
      if (b.dataset.act === 'park') parkRocket();
      if (b.dataset.act === 'back') backToShip();
      if (b.dataset.act.startsWith('go:')) act({ t: 'cruise', id: game.flying.n, to: +b.dataset.act.slice(3) });
      if (b.dataset.act === 'down' && game.flying.hold) act(downCmd(game.flying));
      if (b.dataset.act === 'land' && landCmd(game.flying)) act(landCmd(game.flying));
      if (b.dataset.act === 'fold') { hudFold = !hudFold; try { localStorage.setItem('mc.flightFold', hudFold ? '1' : '0'); } catch (err) { /* private mode */ } el.dataset.html = ''; }
      if (b.dataset.act === 'laser') toggleLaser();
      if (b.dataset.act === 'lview') toggleLaserView();
      if (b.dataset.act === 'more') { hudMore = !hudMore; try { localStorage.setItem('mc.flightMore', hudMore ? '1' : '0'); } catch (err) { /* private mode */ } el.dataset.html = ''; }
    });
  }
  const f = game.flying;
  if (!f) { el.style.display = 'none'; return; }
  el.style.display = 'block';
  el.style.width = TOUCH ? (hudFold ? 'auto' : 'min(420px, calc(100vw - 66px))') : small ? '180px' : hudMore ? '260px' : '244px';   // touch: a slim strip (the pad has the engine, throttle and fuel)
  const F = flightCfg(f), r = Math.hypot(f.x - DISK.cx, f.y - DISK.cy), o = orbitOf(f.x, f.y, f.vx, f.vy), rel = relSpeed(f);
  const bar = (v, col) => `<div style="height:6px;background:rgba(255,255,255,0.12);border-radius:3px;margin:2px 0 5px"><div style="height:100%;width:${(clamp(v, 0, 1) * 100).toFixed(0)}%;background:${col};border-radius:3px"></div></div>`;
  const alt = d => `${Math.round(d - DISK.R)}`;
  const st = flightStatus(f), stCol = f.orbit || f.hold || st.startsWith('In orbit') ? '#7be08a' : st === 'Falling back' ? '#ff7a6b' : '#f2c14e';
  const air = airAt(r);
  const btn = (a, txt, gold) => `<button data-act="${a}" style="${hudBtnStyle(gold ? 'gold' : 'steel', small)}${a === 'more' ? ';flex:none' : ''}">${gold && a === 'park' ? '<span style="font-size:0.8em;margin-right:5px">&#9632;</span>' : ''}${txt}</button>`;
  const more = !hudMore || f.trip || f.hold ? '' : `<div style="border-top:1px solid rgba(255,255,255,0.1);margin-top:6px;padding-top:5px">
    ${f.over || rel.name === 'Earth' ? '' : `<div>Speed vs Earth <b>${Math.hypot(f.vx, f.vy).toFixed(1)}</b> tiles/s</div>`}${nearNote(f)}
    ${f.over ? `<div>Height <b>${Math.round(f.h)}</b> over ${awayOver(f) ? awayOver(f).the : 'the ground'}</div>
`
    : `<div>Height <b>${alt(r)} tiles</b>${air > 0.001 ? ` · air ${Math.round(air * 100)}%` : ' · no air'}</div>
    <div>Apoapsis <b>${o.escape ? 'none: escaping' : alt(o.ap)}</b></div>
    <div>Periapsis <b style="color:${o.pe > DISK.R + F.atm ? '#7be08a' : '#ff9a8a'}">${o.pe < DISK.R ? 'under the rim' : alt(o.pe)}</b></div>
    <div style="opacity:0.6;font-size:11px">Orbit = periapsis above ${F.atm} (out of the air)</div>`}
    <div style="opacity:0.6;font-size:11px;margin-top:4px">${TOUCH ? `Round button: engine on / off · lever: throttle · ◀ ▶ turn${f.ship ? ' · LASER: aim, then Fire / Stop' : ''} · tap the name to fold this card · tap a rocket to fly it again` : 'Space engine on / off · E / Q throttle · A / D turn · Shift full throttle · Esc stop flying · click a rocket (or X) to fly it again'}</div></div>`;
  const spd = rel.v;   // (against the body whose sway it's in: see speedFrame)
  const head = `<div style="font-size:${small ? 12 : 13}px;letter-spacing:0.04em">${vName(f).toUpperCase()} · <span style="color:${stCol}">${st.toUpperCase()}</span></div>
    <div style="display:flex;align-items:baseline;gap:5px;margin-top:1px"><span style="font-size:10px;letter-spacing:0.12em;opacity:0.6;white-space:nowrap">SPEED vs ${rel.name.toUpperCase()}</span><b style="font:800 ${small ? 15 : 17}px 'Consolas','Courier New',monospace;color:#9fe3ff;text-shadow:0 0 6px rgba(95,196,240,0.5)">${spd.toFixed(1)}</b><span style="font-size:10px;opacity:0.6">tiles/s</span></div>`;
  const shipMore = TOUCH && f.ship ? `<div style="opacity:0.6;font-size:11px;margin-top:4px">Laser: sharpest ${LZ().beam.focus} tiles away; it spreads and weakens farther off · keeps ${Math.round(LZ().reserve * 100)}% helium-3 to fly home</div>` : '';
  // touch: the engine, throttle, fuel and laser are on the steering pad, so the card is one line with its buttons, plus
  // whatever the moment needs; tapping the name folds it to just the name (and the hull), tapping again opens it
  const fold = `<div data-act="fold" style="flex:1;min-width:0;cursor:pointer;display:flex;align-items:center;gap:6px"><span style="flex:none;font-size:12px;opacity:0.7">${hudFold ? '▾' : '▴'}</span><div style="min-width:0">${head}</div></div>`;
  const html = TOUCH ? (hudFold ? `<div style="display:flex;align-items:center;gap:8px">${fold}${f.ship ? hullChip(f) : ''}</div>`
    : `<div style="display:flex;align-items:center;gap:6px">${fold}${f.ship ? hullChip(f) : ''}<div style="display:flex;gap:6px;flex:none">${btn('park', 'Stop flying', true)}</div></div>
${landBtn(f, small)}${f.ship ? laserTip(f) : ''}${dockNote(f)}${tripNote(f, btn)}
    ${more ? more.replace('<div style="border-top', shipMore + '<div style="border-top') : ''}`) : `${head}
    <div style="margin-top:3px;display:flex;justify-content:space-between"><span>ENGINE <b style="color:${f.engine ? (f.fuel > 0 ? '#ff9a3c' : '#ff7a6b') : '#97a3b6'}">${f.engine ? (f.fuel > 0 ? 'ON' : 'NO FUEL') : 'OFF'}</b></span><span style="opacity:0.75">${Math.round(f.throttle * 100)}%</span></div>${bar(f.throttle, f.engine ? '#ff9a3c' : 'rgba(255,154,60,0.35)')}
    <div style="display:flex;justify-content:space-between;opacity:0.75"><span>${f.ship ? 'HELIUM-3' : 'FUEL'}</span><span>${Math.round(f.fuel / tankOf(f) * 100)}%</span></div>${f.ship ? fuelBarShip(f) : bar(f.fuel / tankOf(f), '#5fc4f0')}
${landBtn(f, small)}${f.ship ? laserHud(f, bar, btn) : ''}${dockNote(f)}${tripNote(f, btn)}
    <div style="display:flex;gap:6px;margin-top:4px">${btn('park', say('Stop flying (Esc)', 'Stop flying'), true)}</div>${more}`;
  const back = flyFree === f ? `<div style="display:flex;gap:6px;margin-top:6px">${btn('back', `<svg width="12" height="12" viewBox="0 0 14 14" style="vertical-align:-2px;margin-right:5px" aria-hidden="true"><circle cx="7" cy="7" r="5.5" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="7" cy="7" r="2" fill="currentColor"/><path d="M7 0v3M7 11v3M0 7h3M11 7h3" stroke="currentColor" stroke-width="1.5"/></svg>${say('Back to ship (C)', 'Back to ship')}`, true)}</div>` : '';
  setHudHTML(el, TOUCH && hudFold ? html : html + back);   // (unchanged: leave the buttons alone, so a press lands)
  // a phone: the card sits beside the messages bubble, so the messages themselves go under the card (style.css: --fly-b)
  if (TOUCH) document.body.style.setProperty('--fly-b', Math.round(el.getBoundingClientRect().bottom) + 'px');
}
// the flight card's buttons: bevelled, lit from above, capitals; kind 'gold' (Stop flying), 'steel', or [border, glow, text, fill] for the laser
function hudBtnStyle(kind, small, glow) {
  const [bd, gl, fg, fill] = kind === 'gold' ? ['#f2c14e', 'rgba(242,193,78,0.3)', '#ffd97a', 'rgba(242,193,78,'] : kind === 'steel' ? ['rgba(160,190,230,0.45)', 'rgba(95,196,240,0.18)', '#d8e4f2', 'rgba(150,180,220,'] : kind;
  return `pointer-events:auto;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;padding:${TOUCH ? '8px 11px' : '6px 6px'};white-space:nowrap;border:1px solid ${bd};border-radius:6px;` +
    `background:linear-gradient(180deg, ${fill}0.32) 0%, ${fill}0.10) 55%, ${fill}0.05) 100%);color:${fg};` +
    `box-shadow:inset 0 1px 0 rgba(255,255,255,0.22), inset 0 -2px 0 rgba(0,0,0,0.35), 0 0 ${glow || 8}px ${gl};` +
    `text-shadow:0 0 5px ${gl};font:800 ${small ? 10 : 11}px 'Segoe UI',Arial,sans-serif;letter-spacing:0.06em;text-transform:uppercase;cursor:pointer`;
}
// touch, a warship: its hull strength as a small chip beside the name (red and pulsing under half)
function hullChip(f) {
  const hp = f.hp ?? 1, low = hp < 0.5;
  return `<div title="Hull" style="flex:none;display:flex;align-items:center;gap:4px;height:28px;padding:0 8px;border-radius:14px;font-weight:800;font-size:12px;background:${low ? 'rgba(255,90,74,0.25)' : 'rgba(123,224,138,0.15)'};color:${low ? '#ff9a8a' : '#7be08a'}${low ? `;opacity:${(0.75 + 0.25 * Math.sin(performance.now() / 160)).toFixed(2)}` : ''}"><svg width="11" height="13" viewBox="0 0 12 14" aria-hidden="true"><path d="M6 1 L11 3 L11 7 C11 10 8.5 12.3 6 13 C3.5 12.3 1 10 1 7 L1 3Z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>${Math.round(hp * 100)}%</div>`;
}
// touch, the laser on: one line on what to do now (the controls themselves are on the pad)
function laserTip(f) {
  if (!laserMode) return '';
  const tg = laserTarget(), txt = f.hot ? 'Overheated: let the laser cool' : f.fuel <= lasKeep(f) ? LAS_RESERVE
    : laserHeld ? (tg ? `Burning warship ${tg.sn} · drag to follow it` : 'Firing · drag the map to sweep the beam')
    : tg ? `Locked on warship ${tg.sn} · tap Fire` : 'Drag the map to move the target · tap Fire';
  return `<div style="margin-top:5px;padding:4px 8px;border-radius:7px;background:rgba(60,12,10,0.7);color:#ffb4a8;font-size:12px">${txt}</div>`;
}
// Over the ground: the big Land button (Settle here / Dock here), green when slow enough; grey, saying why, when not
function landBtn(f, small) {
  if (!overGround(f)) return '';
  const V = CFG.rocket.landV, v = acrossOf(f), why = landBlock(f), ok = canLandHere(f);
  const txt = why === 'lava' ? 'Over lava: can\'t land here' : why === 'water' ? 'Over the ocean: can\'t land here'
    : !ok ? `Slow down to land (speed ${v.toFixed(1)} / ${V})`
    : (canShipDock(f) ? 'Dock here' : !f.ship && f.crew >= 2 && awayOver(f) ? 'Settle here' : 'Land') + say(' (Space)', '');
  const look = ok ? ['#7be08a', 'rgba(123,224,138,0.35)', '#c4f7cc', 'rgba(123,224,138,'] : ['rgba(150,160,175,0.3)', 'rgba(0,0,0,0)', '#8d97a8', 'rgba(110,120,135,'];
  return `<div style="display:flex;margin-top:6px"><button ${ok ? 'data-act="land"' : 'disabled'} style="${hudBtnStyle(look, small, ok ? 12 : 1)};padding:${ok ? '10px 8px' : '7px 8px'};font-size:${ok ? (small ? 13 : 14) : (small ? 10 : 11)}px;white-space:normal${ok ? '' : ';cursor:default;letter-spacing:0.04em;text-transform:none'}">${txt}</button></div>`;
}
// a warship over another world: how to get back into its star dock (the arrow on the screen points the way, drawDockGuide)
function dockNote(f) {
  if (!f.ship) return '';
  const w = awayOver(f);
  if (f.landed || f.done || !w) return '';
  const k = shipDockAt(f);
  if (!k) return `<div style="margin-top:4px;opacity:0.75">No empty star dock of yours on ${w.the}</div>`;
  const R = CFG.warship.dockSnap;
  if (k.d <= R) return '';                         // (the Land button says Dock here)
  return `<div style="margin-top:4px;opacity:0.85">Star dock <b>${Math.round(k.d)}</b> tiles away (follow the gold arrow) · get within <b>${R}</b> to land in it</div>`;
}
// A pad that founded a colony by rocket (the home end of a shuttle link) supplies it: each time its rocket is fuelled,
// the shuttle takes that fuel and flies up with goods and people. Switched to Launch (`b.launch`), it builds rockets
// for you to fly again, and the shuttle waits at home.
// a supply shuttle sitting on its home pad, waiting for a full tank (or for the pad to be switched back to Supply)
const shuttleGrounded = L => L.kind === 'rocket' && L.t <= 0 && L.dir > 0;
const shuttleOf = b => game.links.find(L => L.kind === 'rocket' && L.a === b.i) || null;
const ferrying = b => !b.launch && !!shuttleOf(b);
// the colonies a pad's shuttles fly to, by name ("Plato and Tycho"), or `none` if it has none left
function shuttleNames(b, none = 'its colony') {
  const n = [...new Set(game.links.filter(L => L.kind === 'rocket' && L.a === b.i).map(L => countryAt(L.b)).filter(Boolean).map(C => C.short))];
  return !n.length ? none : n.length === 1 ? n[0] : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
}
// the pads of yours a pad's shuttle could supply: one for each of your other countries that has any (the countries of other
// worlds first), and the one it flies to now
function shuttleStops(b) {
  const own = countryAt(b.i), by = new Map(), L = shuttleOf(b);
  for (const p of game.buildings) {
    const C = p.type === 'pad' && owner[p.i] === owner[b.i] ? countryAt(p.i) : null;
    if (C && C !== own && (!by.has(C) || L && L.b === p.i)) by.set(C, p.i);
  }
  const away = i => worldOf(i) !== worldOf(b.i);
  return [...by].map(([C, i]) => ({ C, i })).sort((p, q) => away(q.i) - away(p.i) || p.i - q.i);
}
// does one of pad b's shuttles fly to pad `to` already (or turn to it once it is back)? A pad that founded two colonies has two
const suppliesPad = (b, to) => game.links.some(L => L.kind === 'rocket' && L.a === b.i && (L.next ?? L.b) === to);
// what to say at a pad where no fuel can be made
const NO_FUEL = w => `No ice on ${w.the}, so no rocket fuel: shuttles to it fuel at the pad they come from`;
// point pad b's shuttle at pad `to` (a new shuttle, if it has none). One that is out flying turns to it once it is back.
function shuttleCmd(b, to) {
  if (!makesFuel(worldOf(b.i))) return toast(NO_FUEL(worldOf(b.i)));
  const s = shuttleStops(b).find(s => s.i === to) || null, L = shuttleOf(b);
  if (!s) return;
  b.launch = false;
  if (suppliesPad(b, to)) return toast(`This pad already supplies ${s.C.short}`);
  if (!L) game.links.push({ kind: 'rocket', a: b.i, b: to, path: [b.i, to], t: 0, dir: 1 });
  else { L.next = to === L.b ? null : to; if (shuttleGrounded(L)) turnShuttle(L); }
  toast(L && L.next != null ? `Its shuttle goes to ${s.C.short} once it is back` : `This pad now supplies ${s.C.short}: each full tank sends a shuttle up`);
}
function turnShuttle(L) {                          // (on its home pad)
  const to = L.next;
  L.next = null;
  if (to == null || !buildingAt(to) || buildingAt(to).type !== 'pad' || owner[to] !== owner[L.a]) return;   // (that pad is gone: it keeps its old one)
  if (L.cargo) { unloadAt(L, countryAt(L.a)); L.cargo = null; }
  L.b = to; L.path = [L.a, to]; L.wait = true;
}
// (screen only) the card's list of where its shuttle could go, opened by a button
let stopsOf = null;
function shuttleButtons(b, button) {
  if (!makesFuel(worldOf(b.i))) return;
  const list = shuttleStops(b), L = shuttleOf(b), open = stopsOf === b;
  if (list.every(s => suppliesPad(b, s.i))) return;
  button(open ? 'Close the list' : L ? 'Supply another country…' : 'Send a supply shuttle to…', 'stops');
  if (open) for (const s of list) if (!suppliesPad(b, s.i)) button(`${worldOf(s.i).icon} ${s.C.short}`, 'stop:' + s.i);
}
// can this pad's rocket be flown now (ready, and not kept for a colony's supply runs)?
const canFly = b => !b.paused && rocketState(b) === 'ready' && !ferrying(b);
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
    if (!b.rocket) {                               // waiting for the iron to build one (where no fuel can be made it has none)
      if (z >= CFG.cityZoom && owner[b.i] && makesFuel(worldOf(b.i)) && !(b.launchAt != null && game.time - b.launchAt < 4)) {
        const txt = b.paused ? 'Paused' : `Needs ${R.iron + R.ironReserve} iron`;   // (a rocket costs R.iron, and R.ironReserve stays back: the card says the same)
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
