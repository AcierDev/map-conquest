'use strict';
/*
 * Sending trucks, boats and rockets: you pick where they go, and they find their own way there and settle.
 * The first half is the world's (every screen works it out alike): finding the way, moving along it, arriving. The second
 * half is this screen's only: Transport (first the flag, then a card with how to get there: truck, boat or rocket; a right-click
 * on land opens that card at once), picking where one vehicle goes, and the dotted line of the way.
 *
 * Commands: { t: 'send', i, type: 'truck' | 'boat', to } from the station or port on tile i to tile `to`,
 * { t: 'reroute', id, to } a truck or boat on its way, { t: 'rocket', i, to } from the launch pad on tile i.
 * A vehicle on its way keeps `to` (its destination), `way` ([x, y, seconds from the start] at each point), `wt` (seconds along
 * it) and `trail` (the way so far, which becomes the colony's supply line). `stuck`: it stopped, and waits for a new destination.
 */

// ---------- finding the way ----------
// One flood out from the start gives the quickest way, in milliseconds, to every tile it can reach. Whole numbers and a fixed
// order, so every screen finds the very same way. Costs go into 1024 buckets in a ring (no single step takes that long).
const WAY_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]], WAY_RING = 1024, WAY_FAR = 0xffffffff;
const boxOf = w => w === HOME ? { x0: 0, y0: 0, w: W, h: HOME_END / W } : { x0: w.x0, y0: w.y0, w: w.size, h: w.size };
// tiles a second over tile i
function wayPace(kind, i) {
  const V = CFG.drive[kind];
  return V.accel / (kind === 'boat' ? V.drag : biome[i] === OCEAN ? V.drag.grass : V.drag[landKey(i)] || V.drag.mountain);   // (a bridge drives like grass)
}
// can one of player pid's go over tile i? (a truck: land and bridges, not through someone else's wall; a boat: the sea, and under bridges)
const wayOpen = (kind, i, pid) => kind === 'boat' ? biome[i] === OCEAN : (isLand(i) || bridgeWide[i] > 0) && !wallStops(i, pid);
// the open tile nearest (x, y), within r tiles (-1: none)
function openNear(kind, x, y, pid, r) {
  const cx = Math.floor(x), cy = Math.floor(y), w = worldXY(x, y);
  let best = -1, bd = Infinity;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const d = dx * dx + dy * dy;
    if (d >= bd || !inb(cx + dx, cy + dy)) continue;
    const i = idx(cx + dx, cy + dy);
    if (worldOf(i) === w && wayOpen(kind, i, pid)) { bd = d; best = i; }
  }
  return best;
}
let simMaps = null;                                // (the world's own floods share one pair of lists: the map is big)
class WayFlood {
  // starts: tiles it sets out from. keep: this flood outlives the next one (the picker's), so it gets lists of its own
  constructor(kind, w, starts, pid, keep = false) {
    const B = this.box = boxOf(w), n = B.w * B.h;
    this.kind = kind; this.w = w; this.pid = pid;
    const M = !keep && simMaps && simMaps.cost.length >= n ? simMaps : { cost: new Uint32Array(n), from: new Int8Array(n) };
    if (!keep) simMaps = M;
    this.cost = M.cost; this.from = M.from;
    this.cost.fill(WAY_FAR, 0, n); this.from.fill(-1, 0, n);
    this.ring = Array.from({ length: WAY_RING }, () => []); this.at = 0; this.left = 0; this.done = false;
    // milliseconds to cross a tile, by its ground (the same for all of one kind, so worked out once)
    this.pace = new Map();
    for (const i of starts) { const k = this.k(i); if (k >= 0 && this.cost[k]) { this.cost[k] = 0; this.ring[0].push(k); this.left++; } }
  }
  k(i) { const x = i % W - this.box.x0, y = ((i / W) | 0) - this.box.y0; return x < 0 || y < 0 || x >= this.box.w || y >= this.box.h ? -1 : y * this.box.w + x; }
  i(k) { return (((k / this.box.w) | 0) + this.box.y0) * W + k % this.box.w + this.box.x0; }
  open(x, y) { return x >= 0 && y >= 0 && x < this.box.w && y < this.box.h && wayOpen(this.kind, (y + this.box.y0) * W + x + this.box.x0, this.pid); }
  ms(i) {
    if (this.kind === 'boat') {                    // it keeps off the shore, except where it must come in
      return oceanDist[i] <= 1 ? this.near || (this.near = Math.round(1600 / wayPace('boat', i))) : this.sea || (this.sea = Math.round(1000 / wayPace('boat', i)));
    }
    const g = biome[i] === OCEAN ? -1 : nuked[i] ? -2 : biome[i];
    let m = this.pace.get(g);
    if (m === undefined) this.pace.set(g, m = Math.round(1000 / wayPace('truck', i)));
    return m;
  }
  // go on: until the tiles in `goal` are reached (returns the first of them), `limit` milliseconds of clock are up (the
  // picker only: never the world's), or there is nowhere left to go
  run(goal = null, limit = Infinity) {
    const { box, cost, from, ring } = this, t0 = limit < Infinity ? performance.now() : 0;
    let steps = 0;
    while (this.left > 0) {
      const b = ring[this.at % WAY_RING];
      for (let q = 0; q < b.length; q++) {
        const k = b[q], c = cost[k];
        if (c !== this.at) continue;               // (reached more quickly since)
        if (goal && goal.has(this.i(k))) return this.i(k);
        const x = k % box.w, y = (k / box.w) | 0;
        for (let d = 0; d < 8; d++) {
          const [dx, dy] = WAY_DIRS[d], nx = x + dx, ny = y + dy;
          if (!this.open(nx, ny) || (d > 3 && !(this.open(nx, y) && this.open(x, ny)))) continue;   // (never cutting a corner)
          const j = ny * box.w + nx, m = this.ms(this.i(j)), n = c + (d > 3 ? Math.round(m * 1.4142) : m);
          if (n < cost[j]) { cost[j] = n; from[j] = d; ring[n % WAY_RING].push(j); this.left++; }
        }
      }
      this.left -= b.length; ring[this.at % WAY_RING] = []; this.at++;
      if (limit < Infinity && ++steps % 16 === 0 && performance.now() - t0 > limit) return -1;
    }
    this.done = true;
    return -1;
  }
  secs(i) { const k = this.k(i); return k < 0 || this.cost[k] === WAY_FAR ? Infinity : this.cost[k] / 1000; }
  // the tiles from where it set out to tile i
  tiles(i) {
    const out = [];
    for (let k = this.k(i), n = 0; k >= 0 && n < 1e5; n++) {
      out.push(this.i(k));
      const d = this.from[k];
      if (d < 0) break;
      k -= WAY_DIRS[d][1] * this.box.w + WAY_DIRS[d][0];
    }
    return out.reverse();
  }
}
// The tiles of a way as the smooth line it goes along: corners rounded wherever that stays on open ground, a point every tile
// and a half or so, with the seconds from the start at each: [[x, y, s], ...]. (x, y): where it stands now
const round2 = v => Math.round(v * 100) / 100;
function smoothWay(kind, tiles, x, y, pid) {
  let p = tiles.map(tileCenter);
  for (let r = 0; r < 3; r++) p = p.map((q, k) => {
    if (!k || k === p.length - 1) return q;
    let sx = 0, sy = 0, n = 0;
    for (let j = Math.max(0, k - 3); j <= Math.min(p.length - 1, k + 3); j++) { sx += p[j][0]; sy += p[j][1]; n++; }
    const X = sx / n, Y = sy / n;
    return wayOpen(kind, idx(Math.floor(X), Math.floor(Y)), pid) ? [X, Y] : q;
  });
  const out = [[round2(x), round2(y), 0]];
  let t = 0;
  p.forEach((q, k) => {
    const last = out[out.length - 1], d = Math.hypot(q[0] - last[0], q[1] - last[1]);
    if (d < 1.4 && k < p.length - 1) return;
    if (d < 0.01) return;
    t += d / wayPace(kind, tiles[k]);
    out.push([round2(q[0]), round2(q[1]), round2(t)]);
  });
  return out;
}
const wayLen = way => way[way.length - 1][2];
// where it is t seconds along: [x, y, which stretch, its heading]
function wayAt(way, t) {
  let a = 0, b = way.length - 1;
  if (!b) return [way[0][0], way[0][1], 0, 0];
  while (b - a > 1) { const m = (a + b) >> 1; if (way[m][2] <= t) a = m; else b = m; }
  const p = way[a], q = way[b], f = clamp((t - p[2]) / Math.max(1e-6, q[2] - p[2]), 0, 1);
  return [lerp(p[0], q[0], f), lerp(p[1], q[1], f), a, Math.atan2(q[1] - p[1], q[0] - p[0])];
}

// ---------- what a spot is, to someone landing there ----------
// { how: 'found' | 'join' | 'take' } if settlers can go ashore on tile i, or { why, note } if they can't
function landingAt(i, pid) {
  if (!inb(i % W, (i / W) | 0) || worldOf(i) === GAP || biome[i] === VOID || biome[i] === WALL) return { why: 'The edge of the world', note: 'Pick a spot further in' };
  if (biome[i] === OCEAN) return { why: 'Water', note: 'It needs dry land' };
  if (biome[i] === LAVA) return { why: 'Lava', note: 'Pick solid ground' };
  if (!isLand(i)) return { why: 'Nothing can land here', note: 'Pick another spot' };
  if (owner[i] === pid + 1) return { how: 'join' };
  if (!owner[i]) return { how: 'found' };
  if (truceAt(i, pid)) return { why: `${sideName(rivalAt(i, pid))}'s land`, note: 'You have a truce' };
  if (enemyTile(i, pid)) return { how: 'take' };
  return { why: building[i] ? 'Their building stands here' : wallAt[i] ? 'Their wall stands here' : 'A Fortress turret holds this land', note: 'Pick open ground' };
}
// The spot nearest (x, y) settlers can go ashore, within r tiles, that a truck or boat standing at `from` can get to (a rocket: any). -1: none
function landingNear(kind, x, y, pid, r, from) {
  const cx = Math.floor(x), cy = Math.floor(y), w = worldXY(x, y), spots = [];
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const d = dx * dx + dy * dy;
    if (d > r * r || !inb(cx + dx, cy + dy)) continue;
    const i = idx(cx + dx, cy + dy);
    if (worldOf(i) === w && landingAt(i, pid).how === 'found') spots.push([d, i]);
  }
  spots.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  if (kind === 'rocket') return spots.length ? spots[0][1] : -1;
  if (!spots.length) return -1;
  const s = openNear(kind, from[0], from[1], pid, 8);
  if (s < 0) return -1;
  const F = new WayFlood(kind, w, [s], pid), want = new Set();
  const stops = new Map();
  for (const [, i] of spots) for (const t of stopsFor(kind, i)) { want.add(t); if (!stops.has(t)) stops.set(t, i); }
  const at = F.run(want);
  return at < 0 ? -1 : stops.get(at);
}
// the tiles from which settlers can go ashore on tile i: the tile itself, or for a boat the water within reach of it
function stopsFor(kind, i) {
  if (kind !== 'boat') return [i];
  const R = CFG.drive.landReach, x = i % W, y = (i / W) | 0, out = [];
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (inb(x + dx, y + dy) && biome[idx(x + dx, y + dy)] === OCEAN) out.push(idx(x + dx, y + dy));
  return out;
}
// the way for a truck or boat of player pid from (x, y) to tile `to`, or null
function findWay(kind, x, y, to, pid) {
  const s = openNear(kind, x, y, pid, 8), stops = new Set(stopsFor(kind, to));
  if (s < 0 || !stops.size || worldOf(to) !== worldOf(s)) return null;
  const F = new WayFlood(kind, worldOf(s), [s], pid), at = F.run(stops);
  return at < 0 ? null : smoothWay(kind, F.tiles(at), x, y, pid);
}

// ---------- on the way ----------
function setWay(e, to, way) {
  e.to = to; e.way = way; e.wt = 0; e.stuck = null;
  e.tx = to % W + 0.5; e.ty = ((to / W) | 0) + 0.5;
}
// one step of a truck or boat along its way
function driveStep(e, dt) {
  const pid = e.player ?? 0;
  if (!e.way) { e.vx = e.vy = 0; return; }         // (stopped: it waits for a new destination)
  const [, , k0] = wayAt(e.way, e.wt);
  // what lies just ahead may have changed: a bridge gone, somebody's wall across the road. Then it looks for another way
  for (let k = k0 + 1; k <= Math.min(k0 + 4, e.way.length - 1); k++) {
    const p = e.way[k], i = idx(Math.floor(p[0]), Math.floor(p[1]));
    if (wayOpen(e.kind, i, pid)) continue;
    const way = findWay(e.kind, e.x, e.y, e.to, pid);
    if (!way) return stopTrip(e, e.kind === 'boat' ? 'The way there is blocked' : 'The road there is cut off');
    setWay(e, e.to, way);
    break;
  }
  e.wt = Math.min(e.wt + dt, wayLen(e.way));
  const [x, y, k, a] = wayAt(e.way, e.wt);
  e.vx = (x - e.x) / dt; e.vy = (y - e.y) / dt; e.x = x; e.y = y; e.a = a;
  const last = e.trail[e.trail.length - 1];
  if (Math.hypot(x - last[0], y - last[1]) > 1.5) e.trail.push([round2(x), round2(y)]);   // kept whole: it becomes the colony's route home
  if (k >= 0 && e.wt >= wayLen(e.way)) reachEnd(e);
}
function stopTrip(e, why) {
  e.way = null; e.stuck = why; e.vx = e.vy = 0;
  tell(e.player ?? 0, `${why}: your ${e.kind} stopped. ${say('Click', 'Tap')} it to give it a new destination.`, { alert: true, at: [e.x, e.y] });
}
// It is there. Whose land that is now is what counts: free land, your own or an enemy's is as good as when it set out;
// anything else, it goes on to the nearest free spot, or stops and asks.
function reachEnd(e) {
  const pid = e.player ?? 0, L = landingAt(e.to, pid);
  if (L.how) {
    e.n = Math.floor(e.n); e.done = true;
    arrive(e);
    if (pid === ME) { const c = countryAt(e.to); if (c && c.player === ME) game.active = c.id; }
    return;
  }
  const to = landingNear(e.kind, e.tx, e.ty, pid, 15, [e.x, e.y]), way = to < 0 ? null : findWay(e.kind, e.x, e.y, to, pid);
  if (!way) return stopTrip(e, `${L.why}, and there is no free land close by`);
  setWay(e, to, way);
  tell(pid, `${L.why} now: your ${e.kind} goes on to the nearest free land.`, { list: true });
}
// a new destination for one on its way (pick your own land to call it back)
function rerouteCmd(id, to) {
  const e = game.expeditions.find(x => x.id === id && !x.done && !x.auto && (x.player ?? 0) === PID);
  if (!e) return;
  const L = landingAt(to, PID);
  if (!L.how) return toast(`${L.why}. ${L.note}`);
  const way = findWay(e.kind, e.x, e.y, to, PID);
  if (!way) return toast(e.kind === 'boat' ? 'No way there by sea' : 'No way there by land');
  setWay(e, to, way);
}
// enemy land was landed on: whoever held it hears about it (`lost`: how much each side lost, and in which country)
function invadedNote(lost, by, kind, x, y) {
  for (const [pid, [n, c]] of lost) attacked(pid, by, 'land', [x, y], c, { tiles: n, what: kind });
}

// ---------- rockets ----------
// seconds a rocket takes from world a to a spot on world b
const rocketSecs = (a, b) => a === b ? CFG.rocket.cruise.hop : cruiseTime(a, b);
// { t: 'rocket', i, to }: the ready rocket on pad b flies to tile `to` and lands there by itself
function sendRocket(b, to) {
  if (!canFly(b)) return toast(b.paused ? 'This pad is paused' : ferrying(b) ? `This pad's fuel goes to supplying ${shuttleNames(b)}. Set it to New rockets first` : 'Its rocket is still being fuelled');
  const w = worldOf(to), C = countryAt(b.i), L = landingAt(to, PID), locked = w !== HOME && worldLocked(w, PID);
  if (locked) return toast(locked);
  if (!L.how) return toast(`${L.why}. ${L.note}`);
  if (!C || crewFor(C, 'rocket') < 2) return toast(`${C ? C.short : 'This country'} has no free people to crew a rocket. Wait for it to grow.`);
  launchRocket(b, to);
}
// where a rocket on its way by itself is at time t: from its pad to its spot, both turning with their worlds, in one easy
// curve. (No real orbit.)
const goAt = (T, t) => goPoint(T, clamp((t - T.t0) / T.dur, 0, 1), t);
// ...and share p of the way, with both ends where they are at time t
function goPoint(T, p, t) {
  const [ax, ay] = goStart(T, t), wb = WORLD_N[T.to], b = T.go.b, [bx, by] = gridToWorldAt(wb, b % W + 0.5, ((b / W) | 0) + 0.5, placeAt(wb, t));
  const e = p * p * (3 - 2 * p), dx = bx - ax, dy = by - ay, k = 4 * e * (1 - e) * goBow(T, dx);
  return [ax + dx * e - dy * k, ay + dy * e + dx * k];
}
// how far to the side its way bends, as a share of its length
const goBow = (T, dx) => T.go.k ?? (T.go.wa === T.to ? 0.16 : 0.12) * (dx < 0 ? 1 : -1);
// where its way starts, at time t: its pad, going round with its world. A warship can set out from anywhere (`p`: where, and how
// fast it was going): over the ground of world `wa`, or in space beside `at` (sphereAt). It gives up that speed over a few seconds.
function goStart(T, t) {
  const G = T.go;
  if (!G.p) { const wa = WORLD_N[G.wa]; return gridToWorldAt(wa, G.a % W + 0.5, ((G.a / W) | 0) + 0.5, placeAt(wa, t)); }
  const s = 3 * (1 - Math.exp(-Math.max(0, t - T.t0) / 3)), x = G.p[0] + G.p[2] * s, y = G.p[1] + G.p[3] * s;
  if (G.wa) return gridToWorldAt(WORLD_N[G.wa], x, y, placeAt(WORLD_N[G.wa], t));
  const M = bodyAt(G.at === 'sun' ? SUN_B : G.at === HOME.key ? HOME : GIANT[G.at] || WORLD[G.at], t);
  return [M.x + x, M.y + y];
}
function startGo(f, a, b, dur) {
  f.trip = { to: worldOf(b).num, t0: game.time, dur, go: { wa: worldOf(a).num, a, b } };
  f.landed = false; f.left = true; f.over = 0; f.h = 0; f.vh = 0; f.engine = false; f.orbit = false; f.trail = [];
}
// one step of a rocket on its way: nose first, burning; before it lands it turns round and burns to slow down
function stepGo(f, dt) {
  const T = f.trip, t = game.time, p = (t - T.t0) / T.dur;
  f.t += dt;
  if (p >= 1) return f.ship ? landShip(f) : landGo(f);
  if (f.ship && !f.inf) f.fuel = Math.max(0, T.f0 - T.he * p);   // (its helium-3, evenly over the way)
  const [x, y] = goAt(T, t), [nx, ny] = goAt(T, t + dt), back = p > 0.86;
  f.x = x; f.y = y; f.vx = (nx - x) / dt; f.vy = (ny - y) / dt;   // (its speed is to where it is next, so it is drawn gliding there)
  f.burning = back ? p > 0.88 : p < 0.2;
  const [bx, by] = goAt(T, T.t0 + T.dur), nose = back ? Math.atan2(y - by, x - bx) : Math.atan2(f.vy, f.vx);
  const turn = Math.atan2(Math.sin(nose - f.a), Math.cos(nose - f.a)), most = flightCfg(f).turn * dt;
  f.a += clamp(turn, -most, most);
}
// how high it looks (as drawn): up from its pad, and down again
const goHigh = f => 90 * Math.sin(Math.PI * clamp((game.time - f.trip.t0) / f.trip.dur, 0, 1)) * (f.trip.go.wa === f.trip.to ? 1 : 0.35);
// down: it settles where it was sent. If that land is no longer anyone's to land on, it hops to the nearest free spot; with
// none in reach it flies home.
function landGo(f) {
  const b = f.trip.go.b, pid = f.player ?? 0, w = worldOf(b), L = landingAt(b, pid);
  if (!L.how) {
    const to = landingNear('rocket', b % W + 0.5, ((b / W) | 0) + 0.5, pid, 40);
    if (to >= 0) { tell(pid, `${L.why} now: ${vName(f)} lands on the nearest free land instead.`, { list: true }); return startGo(f, b, to, 4); }
    const back = f.pad != null && owner[f.pad] === pid + 1 ? f.pad : (game.buildings.find(q => q.type === 'settlement' && owner[q.i] === pid + 1) || {}).i;
    if (back == null) return endFlight(f);
    tell(pid, `${L.why}, and there is no free land close by: ${vName(f)} flies home.`, { list: true, cat: 'space' });
    return startGo(f, b, back, rocketSecs(w, worldOf(back)));
  }
  f.trip = null; f.landed = true; f.vx = f.vy = 0;
  const [x, y] = tileCenter(b);
  if (w === HOME) Object.assign(f, { x, y, over: FLY_HOME });
  else { const M = placeAt(w, game.time); Object.assign(f, { gx: x, gy: y, gvx: 0, gvy: 0, over: w.num }); [f.x, f.y] = gridToWorldAt(w, x, y, M); }
  floatText(x, y - 6, w === HOME ? 'LANDED' : `ON ${w.the.toUpperCase()}!`, '#f2c14e');
  asPlayer(pid, () => settleRocket(f, w === HOME ? null : w));
}
// a rocket from before they flew by themselves (an old save): its settlers go home
function recallRocket(f) {
  const C = liveCountry(f.home) || myCountries(f.player ?? 0)[0];
  if (C && f.crew) { C.people += f.crew; for (const r in f.kit) C.res[r] += f.kit[r]; }
  tell(f.player ?? 0, `${vName(f)} is back home. Rockets fly by themselves now: pick a destination on a launch pad's card.`, { list: true });
  endFlight(f);
}
// ---------- a warship on autopilot ----------
// Sent to a spot of any world, a warship flies there and lands by itself, as a rocket does; then it is flown by hand again
// (or sent on). Its numbers: CFG.warship.auto. `o`, here: a star dock with its warship in it, or a warship that is out.
// trip: a rocket's, and { from: the world it left (0: open space), out: how long it had been out at t0, slow, he: the
// helium-3 the way takes, f0: what it had at t0, dock }
const shipOf = o => o.type === 'dock' ? o.ship : o;
const shipReady = o => { const k = shipOf(o); return !!k && (o.type !== 'dock' || (k.built >= 1 && k.fuel >= 1)); };
// the world it sets out from (null: open space, round the Sun)
function shipFrom(o) {
  if (o.type === 'dock') return worldOf(o.i);
  if (o.trip) return WORLD_N[o.trip.from] || null;
  if (o.over) return WORLD_N[o.over];
  const b = sphereAt(o.x, o.y, game.time);
  return b === SUN_B ? null : isGiant(b) ? moonsOf(b)[0] || null : b;
}
// seconds from where it is to world w. On its way already: what is left for the world it is going to, as long as it has been
// out for the one it left, and a whole trip to any other
function shipSecs(o, w) {
  const from = shipFrom(o), T = o.trip, least = CFG.warship.auto.least;
  const leg = from ? rocketSecs(from, w) : Math.max(w.flight.cruise || 0, Math.min(...AWAY.filter(farWorld).map(q => q.flight.cruise || Infinity)));
  if (!T) return leg;
  const gone = (game.time - T.t0) / T.slow, left = T.dur / T.slow - gone;
  if (w.num === T.to) return Math.max(least, left, w === from ? gone : 0);
  return w === from ? Math.max(least, T.out + gone) : leg;
}
// its trip to world w: { secs, he (helium-3 it takes), left (in its tank after), slow, short: it has less than a trip at full speed takes }
function shipLeg(o, w) {
  const A = CFG.warship.auto, k = shipOf(o), secs = shipSecs(o, w), need = secs * A.helium, has = k.inf ? Infinity : k.fuel;
  const short = need > has + (o.trip ? A.least * A.helium : 0.01);   // (on its way: it can always change the spot it lands on)
  const slow = short ? Math.min(A.slowest, need / Math.max(has, 1e-6)) : 1, he = k.inf ? 0 : Math.min(need, has);
  return { secs: secs * slow, need, he, left: has - he, slow, short };
}
// the empty star docks of player pid it could go to, but the one it is in
const shipDocks = (o, pid) => game.buildings.filter(b => b.type === 'dock' && b !== o && !b.ship && owner[b.i] === pid + 1);
// Sending it to tile `to`: { how: 'no', why, note }, or { how: 'yes', i (the spot), dock (the empty star dock it lands in),
// warn, and shipLeg's }. It lands anywhere but on lava, as by hand; near an empty star dock of its player's, in it. Short of
// helium-3, only a star dock will do.
function shipPlan(o, to, pid) {
  const no = (why, note) => ({ how: 'no', why, note }), k = shipOf(o), A = CFG.warship.auto, S = CFG.warship, x = to % W + 0.5, y = ((to / W) | 0) + 0.5;
  if (!shipReady(o)) return no('The warship isn\'t ready', 'It needs to be built, with some helium-3 in its tank');
  if (worldOf(to) === GAP || biome[to] === VOID || biome[to] === WALL) return no('The edge of the world', 'Pick a spot further in');
  const w = worldOf(to), near = dockNear(w, x, y, pid), dock = near && near.d <= S.dockSnap ? near.b : null, L = shipLeg(o, w), i = dock ? dock.i : to;
  if (!dock && biome[i] === LAVA) return no('Lava', 'It can land anywhere else');
  if (!dock && o.type === 'dock' && worldOf(o.i) === w && tileDist(o.i, x, y) <= S.dockR) return no('It is here now', 'Pick another spot');
  if (!dock && L.short) return no('Not enough helium-3', `It takes ${Math.ceil(L.need)}, its tank has ${Math.floor(k.fuel)}. It can always go to an empty star dock of yours`);
  let warn = '';
  if (!dock && !k.inf) {                           // what it needs after, to get back to a star dock
    const back = Math.min(...[...shipDocks(o, pid), ...(o.type === 'dock' ? [o] : [])].map(b => rocketSecs(w, worldOf(b.i)) * A.helium));
    if (back === Infinity) warn = 'You have no empty star dock to refuel at';
    else if (L.left < back) warn = `The way back to a star dock takes ${Math.ceil(back)}: it would get there, but slowly`;
  }
  return { how: 'yes', i, dock, warn, ...L };
}
// where its way starts (see goStart)
function shipStart(o) {
  if (o.type === 'dock') return { wa: worldOf(o.i).num, p: [o.i % W + 0.5, ((o.i / W) | 0) + 0.5, 0, 0] };
  if (o.over) return { wa: o.over, p: [...gridAt(o), ...(o.landed ? [0, 0] : awayOver(o) ? [o.gvx || 0, o.gvy || 0] : [o.vx, o.vy])] };
  const b = sphereAt(o.x, o.y, game.time), M = bodyAt(b, game.time);
  return { wa: 0, at: b.key, p: [o.x - M.x, o.y - M.y, o.vx - M.vx, o.vy - M.vy] };
}
// its way there from now: bent to the side that keeps it clear of the Sun
function shipWay(o, P) {
  const T = { to: worldOf(P.i).num, t0: game.time, dur: P.secs, go: { ...shipStart(o), b: P.i } };
  const mid = T.t0 + T.dur / 2, k0 = goBow(T, goPoint(T, 1, mid)[0] - goStart(T, mid)[0]);
  let best = k0, far = -1;
  for (const k of [k0, -k0, 2.5 * k0, -2.5 * k0]) {
    let d = Infinity;
    T.go.k = k;
    for (let n = 1; n < 24; n++) { const t = T.t0 + T.dur * n / 24, S = sunAt(t), [x, y] = goAt(T, t); d = Math.min(d, Math.hypot(x - S.x, y - S.y)); }
    if (d > far) { far = d; best = k; }
    if (d > SUN.r * 1.4) break;
  }
  T.go.k = best;
  return T;
}
// { t: 'shipgo', i or id, to }: off it goes
function sendShip(o, to) {
  const P = shipPlan(o, to, PID);
  if (P.how === 'no') return toast(`${P.why}. ${P.note}`);
  const T0 = o.trip, from = shipFrom(o), w = worldOf(P.i), T = shipWay(o, P), f = o.type === 'dock' ? shipOut(o) : o;
  Object.assign(T, { from: from ? from.num : 0, out: 0, slow: P.slow, he: P.he, f0: f.fuel, dock: P.dock ? 1 : 0 });
  if (T0) {                                        // (sent somewhere else on its way)
    const gone = (game.time - T0.t0) / T0.slow;
    if (w === from && T0.to !== T0.from) { T.from = T0.to; T.out = T0.dur / T0.slow - gone; } else T.out = T0.out + gone;
  }
  f.trip = T;
  Object.assign(f, { landed: false, left: true, over: 0, h: 0, vh: 0, engine: false, burning: false, in: 0, orbit: false, trail: [] });
  if (f.las) f.las.on = false;
  if (game.flying === f) game.flying = null;       // (no hands on the controls until it has landed)
  toast(`${vName(f)} is on its way to ${P.dock ? 'your star dock' : theName(w)}: it lands by itself in ${mmss(P.secs)}`, { list: true });
}
// there: it lands as if set down by hand, in the star dock if that is still empty
function landShip(f) {
  const T = f.trip, b = T.go.b, w = worldOf(b), [x, y] = tileCenter(b);
  f.trip = null; f.burning = false; f.h = 0; f.vh = 0; f.vx = f.vy = 0;
  if (w === HOME) Object.assign(f, { x, y, over: FLY_HOME });
  else { Object.assign(f, { gx: x, gy: y, gvx: 0, gvy: 0, over: w.num }); [f.x, f.y] = gridToWorldAt(w, x, y, placeAt(w, game.time)); }
  watchLanding(f, x, y);
  const k = T.dock && shipDockAt(f);
  if (T.dock && !(k && k.d <= CFG.warship.dockR)) tell(f.player ?? 0, `The star dock ${vName(f)} was going to is taken or gone: it lands there anyway.`, { list: true, cat: 'space' });
  shipTouch(f, w === HOME ? null : w);
}

// A new launch pad within CFG.joinReach tiles of one of the same country that is on a shuttle route, at either end, joins that
// route with a shuttle of its own. By the pad that sends the shuttles, the new one fills its own; by the one that takes them in,
// the extra shuttle fuels where the others do.
function padJoins(i) {
  const C = countryAt(i), near = [];
  for (const L of game.links) {
    if (L.kind !== 'rocket') continue;
    for (const end of [L.a, L.b]) {
      if (end === i || countryAt(end) !== C || !buildingAt(end) || buildingAt(end).type !== 'pad') continue;
      const d = tileDist(end, i % W, (i / W) | 0);
      if (d <= CFG.joinReach) near.push({ L, end, d });
    }
  }
  if (!near.length) return;
  near.sort((p, q) => p.d - q.d);                  // (a stable sort: ties keep the routes' order, the same on every screen)
  const { L, end } = near[0], a = end === L.a ? i : L.a, b = end === L.a ? L.b : i, F = countryAt(end === L.a ? L.b : L.a);
  game.links.push({ kind: 'rocket', a, b, path: [a, b], t: 0, dir: 1 });
  const n = padsShuttles(a, b).length;
  floatText(i % W + 0.5, ((i / W) | 0) - 1, 'Joined the shuttle route', '#7bd389');
}
// every shuttle between the countries of pads a and b, whichever pads they use
function padsShuttles(a, b) {
  const A = countryAt(a), B = countryAt(b);
  return game.links.filter(L => L.kind === 'rocket' && countryAt(L.a) === A && countryAt(L.b) === B);
}

// ======================================================================
// this screen only: Transport, picking a destination, the dotted way
// ======================================================================
const RIDES = {
  truck: { from: 'station', where: 'a train station' },
  boat: { from: 'port', where: 'a harbor' },
  rocket: { from: 'pad', where: 'a launch pad' }
};
const FLAG_COL = { found: '#7fe0a0', take: '#ffab5c', join: '#6aa8ff', no: '#99a1af' };
let dest = null;                                   // choosing a destination: { kind, src: [tiles], id, F, w, spot, shade } (a warship: ship, took)
let watched = null;                                // the rocket whose flight the view is showing (its number)
const travelT = () => performance.now() / 1000, calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- what could go, and the list of warships ----------
let rideOpen = false;                              // the list of your warships is open (Transport, then Warship)
// the world the view is on: the one it's locked onto, else the one in the middle of it, else (out in space) your country's
function rideWorld() {
  if (WORLD[cam.follow]) return WORLD[cam.follow];
  if (!cam.follow) {
    if (Math.hypot(cam.x - DISK.cx, cam.y - DISK.cy) <= DISK.R) return HOME;
    const a = awaySpot(cam.x, cam.y);
    if (a) return a[2];
  }
  return countryWorld(activeCountry());
}
// the stations, ports or pads that could send one now, and if none, why not. Trucks and boats stay on their world, so only
// those on world w count: the one you look at (else picking a destination would take the view off to another one). None can go:
// `at` is the one nearest to it, whose price the card shows
function ridesFrom(kind, w = rideWorld()) {
  const type = RIDES[kind].from, mine = game.buildings.filter(b => b.type === type && owner[b.i] === ME + 1);
  const all = kind === 'rocket' ? mine : mine.filter(b => worldOf(b.i) === w);
  if (!isUnlocked(type, ME)) return { list: [], why: `Locked: ${RIDES[kind].where} comes first` };
  if (kind === 'boat' && !w.sheet.ground.sea) return { list: [], why: `No sea on ${theName(w)}` };
  if (!all.length) return { list: [], why: `Build ${RIDES[kind].where}${kind !== 'rocket' && (w !== HOME || mine.length) ? ` on ${theName(w)}` : ''} first` };
  if (kind === 'rocket') {
    const fuel = all.filter(b => makesFuel(worldOf(b.i))), list = fuel.filter(b => canFly(b) && crewFor(countryAt(b.i), 'rocket') >= 2);
    if (list.length) return { list };
    const free = fuel.filter(b => !ferrying(b) && !b.paused), best = free.reduce((m, b) => Math.max(m, b.rocket ? b.rocket.fuel : 0), 0);
    return { list, at: (free.find(b => b.rocket && b.rocket.fuel === best) || all[0]).i, why: !free.length ? 'Your pads are all supplying colonies. Set one to New rockets on its card' : free.some(canFly) ? 'No free people to crew it' : `Fuelling: ${Math.floor(best / CFG.rocket.tank * 100)}%` };
  }
  const crewed = all.filter(b => countryAt(b.i) && crewFor(countryAt(b.i), kind) >= 2), list = crewed.filter(b => !missingFor(costAt(kind, b.i), countryAt(b.i)));
  if (list.length) return { list };
  const C = crewed[0] && countryAt(crewed[0].i);
  return { list, at: (crewed[0] || all[0]).i, why: C ? `Not enough ${missingFor(costAt(kind, crewed[0].i), C)} yet` : 'No free people to crew it' };
}
function toggleRides(force) {
  const on = force === undefined ? !rideOpen : force;
  if (on && (game.lobby || game.over || game.flying || picking)) return;
  if (on) { closeDest(); setTool(null); if (game.aiming) setAiming(false); inspect(null); if (menuOpen) toggleBuildMenu(false); }
  rideOpen = on;
  const el = $('rides');
  el.hidden = !on;
  if (on) renderRides();
}
const ridePic = k => `<span class="rpic ${k}">${k === 'rocket' ? SVG.rocket || SVG.pad : angIcon(k)}</span>`;
function renderRides() {
  const html = '<h3>Warships</h3><button type="button" class="rx" aria-label="Close">×</button>' + myShips().map(o => {
    const k = shipOf(o), T = o.trip, on = !T && (o.type === 'dock' || o.landed) ? shipFrom(o) : null, he = k.inf ? '' : ` · ${Math.floor(k.fuel)} helium-3`;
    const sub = T ? `On its way to ${theName(WORLD_N[T.to])}: change where it goes` : o.type === 'dock' ? `In its star dock on ${theName(on)}${he}` : on ? `Landed on ${theName(on)}${he}` : `Out flying${he}`;
    const why = shipReady(o) ? '' : 'No helium-3 in its tank yet';
    return `<button type="button" class="ride" data-ride="ship" data-ship="${o.type === 'dock' ? 'd' + o.i : 'f' + o.n}"${why ? ' data-off="1"' : ''}><span class="rpic ship">${shipPic()}</span><span><b>Warship ${o.type === 'dock' ? k.n : o.sn}</b><small class="${why ? 'why' : ''}">${why || sub}</small></span></button>`;
  }).join('');
  setHudHTML($('rides'), html);
}
// your warships that are built: the star docks they are in, then those that are out
const myShips = () => [...game.buildings.filter(b => b.type === 'dock' && owner[b.i] === ME + 1 && b.ship && b.ship.built >= 1), ...game.flights.filter(f => f.ship && !f.done && (f.player ?? 0) === ME)];
let shipPicUrl = '';
const shipPic = () => `<img src="${shipPicUrl || (shipPicUrl = WARSHIP.paint({ t: 0, lit: true, heat: 0.1 }).toDataURL())}" alt="">`;
// ---------- picking ----------
// kind: truck, boat or rocket. from: the building whose card it was pressed on (else the one that gets there soonest).
// e: a truck or boat on its way, to be given another destination. A warship: `from` its star dock, or `e` if it is out (flown
// by hand, landed or on its way)
function openDest(kind, from = null, e = null) {
  if (game.over || game.lobby || (game.flying && game.flying !== e)) return;
  const ship = kind === 'ship', src = e || ship ? [] : from ? [from.i] : ridesFrom(kind).list.map(b => b.i);
  if (!e && !ship && !src.length) return toast(ridesFrom(kind).why);
  const took = game.flying;                        // (its pilot lets go while they choose, and takes it back if they call it off)
  if (took) { if (took.engine) act({ t: 'engine', id: took.n, on: false }); game.flying = null; }
  toggleRides(false); setTool(null); if (game.aiming) setAiming(false); clearSelection(); inspect(null);
  if (menuOpen) toggleBuildMenu(false);
  if (techOpen) toggleTechTree(false);
  if (logOpen) toggleLog(false);
  const was = watched;
  watched = null; camRide = null;
  dest = { was, kind, src, id: e && !ship ? e.id : null, F: null, w: null, spot: null, shade: null, key: '' };
  if (ship) Object.assign(dest, { ship: e ? { id: e.n } : { i: from.i }, took });
  if (destAir()) {
    // (screen only) the world a rocket leaves from, which the view stays on: the one you look at, if a pad there could send it
    const from = src.map(worldOf), at = rideWorld();
    dest.from = ship || from.includes(HOME) && !from.includes(at) ? HOME : from.includes(at) ? at : from[0];
    dest.back = { x: cam.x, y: cam.y, zoom: cam.zoom, follow: cam.follow, offX: cam.offX, offY: cam.offY };
  } else {
    const w = e ? worldXY(e.x, e.y) : worldOf(src[0]), here = e ? [e.x, e.y] : tileCenter(src[0]);
    dest.w = w;
    destFlood(dest, e ? [[-1, ...here]] : src.filter(i => worldOf(i) === w).map(i => [i, ...tileCenter(i)]));
    // the view stays just as it is, at the scale it has; it only goes there if it's looking at another world, or from far out in space
    if (w === HOME) {
      if (cam.follow) stopFollow();
      const far = cam.zoom < fitZoom() * 0.9;
      if (far || Math.hypot(cam.x - DISK.cx, cam.y - DISK.cy) > DISK.R) flyCam(here[0], here[1], far ? 2.5 : cam.zoom);
    } else if (cam.follow !== w.key) { followBody(w.key, { zoom: Math.max(cam.zoom, 1.5), quiet: true }); cam.offX = here[0] - w.gx; cam.offY = here[1] - w.gy; applyFollow(); }
  }
  document.body.classList.add('picking-dest');
  destUI();
  if (destAir()) destSpace();
}
// where each of them sets out, and the flood that finds their ways. from: [its building's tile (-1: already on its way), x, y]
function destFlood(d, from) {
  d.starts = new Map();                            // the tile it stands on, or the water by its port -> its building
  for (const [i, x, y] of from) {
    const s = openNear(d.kind, x, y, ME, i < 0 ? 8 : d.kind === 'boat' ? 2 : 1);
    if (s >= 0 && !d.starts.has(s)) d.starts.set(s, i);
  }
  d.F = new WayFlood(d.kind, d.w, [...d.starts.keys()], ME, true);
}
// does a green label name world w now (see drawSpots)? Then its grey one steps aside
const destNamed = w => !!dest && (dest.flow ? w.r * cam.zoom < FLAG_R : destAir() && !dest.w && (TOUCH || dest.from !== HOME)) && destOpen(w);
// a rocket or a warship: first the world, then the spot on it
const destAir = () => !!dest && (dest.kind === 'rocket' || dest.kind === 'ship');
// the warship being sent: its star dock or itself (null: gone)
function destShip() {
  const s = dest && dest.ship, b = s && s.i != null ? buildingAt(s.i) : null;
  if (!s) return null;
  if (s.i != null) return b && b.type === 'dock' && b.ship && owner[b.i] === ME + 1 ? b : null;
  return game.flights.find(f => f.n === s.id && f.ship && !f.done) || null;
}
function closeDest(back) {
  if (!dest) return;
  const b = back && dest.back, took = back && dest.took;
  if (back && watched == null) watched = dest.was;   // (called off: still watching the flight it was)
  dest = null;
  document.body.classList.remove('picking-dest');
  if (b) {                                         // (called off: the view goes back to where it was)
    if (b.follow && LOCK[b.follow]) { followBody(b.follow, { zoom: b.zoom, quiet: true }); cam.offX = b.offX; cam.offY = b.offY; applyFollow(); }
    else { stopFollow(); flyCam(b.x, b.y, b.zoom); }
  }
  if (took && canPilot(took)) { Object.assign(cam, { x: b.x, y: b.y, zoom: b.zoom }); takeRocket(took); }
  destUI();
}
// could it go to world w now? (the flag in hand: no other world is offered until you have a launch pad, see flowUI)
const destOpen = w => dest.kind === 'ship' ? !shipCant(w) : (!dest.flow || !!dest.pads) && (w === HOME || !worldLocked(w, ME, true));
const havePad = () => game.buildings.some(b => b.type === 'pad' && owner[b.i] === ME + 1);
// the middle of a world (or gas giant) in space, as it is drawn now
function spaceAt(w) {
  if (w === HOME) return [DISK.cx, DISK.cy];
  const F = viewFrame(w);
  return [F.x, F.y];
}
// a rocket, first: Earth and the Moon from far out. From another world: that world stays in the middle, with the worlds near it
// round it, or if it has none, every world it could go to
function destSpace() {
  const c = dest.from, rot = cam.rot;
  stopFollow(); setCamRot(0); savedView = null; mapStage = 0;
  dest.near = false; dest.hub = null;
  if (dest.flow) destUI();
  if (c !== HOME) {
    const open = [HOME, ...AWAY].filter(w => w !== c && destOpen(w)), by = open.filter(w => nearby(w, c));
    return destLook(c, by.length ? by : open, rot);
  }
  let z = orbitZoom() * 0.9, up = 30;
  if (TOUCH) { const [a, b] = destRoom(), far = Math.max(...NEAR.map(w => w.orbitR + w.r)); z = Math.min(cw - 40, Math.max(b - a - 115, 80)) / (2 * far); up = ch / 2 - (a + b) / 2; }
  flyCam(DISK.cx, DISK.cy + up / z, z);
}
// the view goes to c, a world or gas giant, and out until the worlds `to` fit round it (those near it: wherever they go on their
// circles, which takes a minute or two). It keeps c in its place from then on (destDrift). rot: how the view was turned, which straightens out on the way
function destLook(c, to, rot = 0) {
  const [a, b] = destRoom(), wide = Math.max(60, cw / 2 - 40), high = Math.max(60, (b - a) / 2 - 34), half = Math.min(wide, high), [x, y] = spaceAt(c);
  const z = Math.min(half / c.r, ...to.map(w => {
    const [p, q] = spaceAt(w), dx = Math.abs(p - x), dy = Math.abs(q - y);
    if (!nearby(w, c)) return Math.min(wide / (dx + w.r), high / (dy + w.r));
    return half / ((c.round && w.round === c.round ? c.orbitR + w.orbitR : Math.hypot(dx, dy)) + w.r);
  }));
  dest.hub = { c, x, y, rot: Math.atan2(Math.sin(rot), Math.cos(rot)) };
  setCamRot(dest.hub.rot);
  flyCam(x, y, z);
  cam.anim.up = ch / 2 - (a + b) / 2;              // (clear of the title and the row of worlds)
}
// every frame while a world is being picked: the view goes along with the one in its middle
function destDrift() {
  const H = dest && !dest.w && dest.hub, a = cam.anim;
  if (!H) return;
  const [x, y] = spaceAt(H.c), dx = x - H.x, dy = y - H.y;
  H.x = x; H.y = y;
  cam.x += dx; cam.y += dy; mouse.camX += dx; mouse.camY += dy;
  if (a) { a.x0 += dx; a.x1 += dx; a.y0 += dy; a.y1 += dy; }
  if (H.rot) { setCamRot(a ? H.rot * (1 - a.t) : 0); if (!a) H.rot = 0; }
}
// The worlds to click, as they are on the screen: { ws, x, y, r }. Those too close together to tell apart are one spot, and a
// click on it takes the view closer
function destSpots() {
  const z = cam.zoom, out = [], mid = (a, k) => a.reduce((s, p) => s + p[k], 0) / a.length;
  for (const w of new Set([dest.from, HOME, ...AWAY])) {
    if (!destOpen(w)) continue;
    const p = toScreenRaw(...spaceAt(w)), s = out.find(q => q.at.some(o => Math.hypot(o[0] - p[0], o[1] - p[1]) < 34));
    if (s) { s.ws.push(w); s.at.push(p); } else out.push({ ws: [w], at: [p] });
  }
  for (const s of out) {
    const g = planetOf(s.ws[0]), one = s.ws.length > 1 && s.ws.every(w => planetOf(w) === g);
    [s.x, s.y] = one ? toScreenRaw(...spaceAt(g)) : [mid(s.at, 0), mid(s.at, 1)];
    s.r = Math.max(14, ...s.ws.map(w => w.r * z));
  }
  return out.filter(s => s.x + s.r > 0 && s.x - s.r < cw && s.y + s.r > 0 && s.y - s.r < ch);
}
function spotName({ ws }) {
  const name = w => w === HOME ? 'Earth' : w.name, g = ws[0].round, ship = destShip();
  if (ws.length === 1 && !ship && !dest.src.length) return name(ws[0]);   // (no rocket is ready)
  if (ws.length === 1) return `${name(ws[0])} · ${mmss(ship ? shipLeg(ship, ws[0]).secs : Math.min(...dest.src.map(i => rocketSecs(worldOf(i), ws[0]))))}`;
  if (g && g !== HOME && ws.every(w => w.round === g)) return `${g.name}: ${ws.length} moons`;
  return ws.length === 2 ? `${name(ws[0])} and ${name(ws[1])}` : `${name(ws[0])} and ${ws.length - 1} more`;
}
// drawn: green rings that ask to be clicked, each with its label where no other label is
function drawSpots() {
  const spots = destSpots().filter(s => !dest.flow || s.r < FLAG_R), [a, b] = destRoom(), taken = [], earth = toScreenRaw(DISK.cx, DISK.cy)[1];
  for (const { x, y, r } of spots) {
    const p = calm.matches ? 0.4 : travelT() * 0.6 % 1;
    for (const u of [p, (p + 0.5) % 1]) { ctx.globalAlpha = 1 - u; ctx.beginPath(); ctx.arc(x, y, r + 5 + u * 22, 0, Math.PI * 2); ctx.lineWidth = 3; ctx.strokeStyle = '#7fe0a0'; ctx.stroke(); }
    ctx.globalAlpha = 1;
  }
  for (const s of spots) {
    const text = spotName(s), low = TOUCH && dest.from === HOME && s.ws[0] !== HOME && s.y > earth;
    ctx.font = "700 12px 'Segoe UI', Inter, Arial, sans-serif";
    const w = ctx.measureText(text).width + 24, x = clamp(s.x, w / 2, Math.max(w / 2, cw - w / 2)), free = y => taken.every(q => Math.abs(q.x - x) > (q.w + w) / 2 || Math.abs(q.y - y) > 26);
    const ys = (dest.from === HOME ? [40, 68, 96] : [28, 42, 56, 70]).flatMap(d => low ? [s.y + s.r + d, s.y - s.r - d] : [s.y - s.r - d, s.y + s.r + d]);
    const clear = y => free(y) && spots.every(q => q === s || Math.abs(q.x - x) > w / 2 + q.r || Math.abs(q.y - y) > 14 + q.r), room = y => y > a + 14 && y < b - 14;   // (nor over another world)
    const y = ys.find(y => room(y) && clear(y)) ?? ys.find(y => room(y) && free(y)) ?? ys.find(free) ?? ys[0];
    s.box = { x, y, w };
    taken.push(s.box);
    pill(x, y, text, { border: '#7fe0a0' });
  }
  dest.spots = spots;
}
// the spot at a point of the screen: its label, or it or close by
function spotUnder(sx, sy) {
  const all = dest.spots || [], on = all.find(({ box: q }) => Math.abs(sx - q.x) <= q.w / 2 + 2 && Math.abs(sy - q.y) <= (TOUCH ? 18 : 13));
  if (on) return on;
  const off = s => Math.hypot(sx - s.x, sy - s.y) - s.r, best = all.reduce((m, s) => !m || off(s) < off(m) ? s : m, null);
  return best && off(best) <= 16 ? best : null;
}
// phones: the part of the screen left free by the title above and the panel below, top and bottom
function destRoom() {
  const ban = $('destban').getBoundingClientRect(), top = ban.height ? ban : $('topbar').getBoundingClientRect(), low = ['destsend', 'destworlds', 'destpick'].map(id => $(id).getBoundingClientRect()).find(r => r.height);
  return [top.height ? top.bottom : 0, low ? low.top : ch];
}
// ...then the world picked, closer
function destWorld(w, x, y) {
  const why = dest.kind === 'ship' ? shipCant(w) : w !== HOME && worldLocked(w, ME);
  if (why) return toast(why);
  dest.w = w; dest.spot = dest.tap = null; dest.key = '';
  destUI();
  destView(w, x, y);
}
// the view goes to world w, all of it (x, y: Earth, closer on that spot)
function destView(w, x, y) {
  const [a, b] = TOUCH ? destRoom() : [0, 0], up = TOUCH ? ch / 2 - (a + b) / 2 : 0;
  if (w === HOME) {
    if (cam.follow) stopFollow();
    const z = x != null ? EARTH_NEAR : (TOUCH ? Math.min(cw / W, (b - a) / DISK_H) : fitZoom()) * 0.92;
    flyCam(x ?? DISK.cx, (y ?? DISK.cy) + up / z, z);
  } else {
    followBody(w.key, { quiet: true, zoom: Math.min(cw * 0.94, TOUCH ? b - a - 8 : ch - 300) / (w.r * 2.06) });
    if (TOUCH) { cam.offY = up / cam.zoom; applyFollow(); }
  }
}
const EARTH_NEAR = 3.4;                            // your world is big: clicked from out in space, the view closes in this far on that part
// why the warship can't be sent to world w, or ''
function shipCant(w) {
  const o = destShip(), L = o && shipLeg(o, w);
  if (!o || !L.short || shipDocks(o, ME).some(b => worldOf(b.i) === w)) return '';
  return `Not enough helium-3 for ${theName(w)}: it takes ${Math.ceil(L.need)}, the tank has ${Math.floor(shipOf(o).fuel)}. It can always go to an empty star dock of yours`;
}
function destZoom(f) {
  const z = clamp(cam.zoom * f, CFG.zoomMin, 24);
  if (cam.follow) { cam.zoom = z; applyFollow(); } else flyCam(cam.x, cam.y, z, 0.25);
}
// A boat sent to land tile i that isn't on a coast: the coast nearest to it that the boat can get to. The same side's coast first
// (yours, that player's, or free), so a click inside one country never lands in another; else a free one; never anyone else's.
// { t: the tile, L: what landing there means, secs, stop } or null. Screen only: the order that's sent names the coast itself.
const COAST_LOOK = 150;
function coastFor(i, reach) {
  const x = i % W, y = (i / W) | 0, side = owner[i];
  let same = null, sd = Infinity, free = null, fd = Infinity;
  for (let r = 1; r <= COAST_LOOK && r * r < sd; r++) {        // ring by ring outwards, until nothing further out can be nearer
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx += Math.abs(dy) === r ? 1 : 2 * r) {
      const X = x + dx, Y = y + dy, d = dx * dx + dy * dy;
      if (!inb(X, Y)) continue;
      const q = idx(X, Y), own = owner[q] === side;
      if (d >= (own ? sd : fd) || !own && owner[q] || !isLand(q)) continue;
      if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => inb(X + a, Y + b) && biome[idx(X + a, Y + b)] === OCEAN)) continue;
      const L = landingAt(q, ME);
      if (!L.how) continue;
      const [secs, stop] = reach(q);
      if (secs === Infinity) continue;
      if (own) { sd = d; same = { t: q, L, secs, stop }; } else { fd = d; free = { t: q, L, secs, stop }; }
    }
  }
  return same || free;
}
// What a click at grid point (x, y) would mean: { how, i, secs, src, title, note } (how 'no': it can't go there, title says why)
function destJudge(x, y) {
  const i = inb(Math.floor(x), Math.floor(y)) ? idx(Math.floor(x), Math.floor(y)) : -1, no = (title, note = '') => ({ how: 'no', i, x, y, title, note });
  if (i < 0) return no('The edge of the world', 'Pick a spot further in');
  const kind = dest.kind, word = { found: `Free land: a new colony${kind === 'rocket' ? ` on ${theName(dest.w)}` : ''}`, join: 'Your land: the crew joins it' };
  const good = (t, L, secs, src) => ({ how: L.how, i: t, x: t % W + 0.5, y: ((t / W) | 0) + 0.5, secs, src, title: L.how === 'take' ? `Invades ${sideName(rivalAt(t, ME))}: takes the land there` : word[L.how], note: L.how === 'take' ? 'They will be told' : '' });
  if (worldOf(i) !== dest.w) return no('The edge of the world', 'Pick a spot further in');
  if (kind === 'ship') {
    const o = destShip(), P = o && shipPlan(o, i, ME), them = rivalAt(i, ME);
    if (!P) return no('That warship is gone');
    if (P.how === 'no') return no(P.why, P.note);
    return { how: P.dock ? 'join' : P.warn ? 'take' : 'found', i: P.i, x: P.i % W + 0.5, y: ((P.i / W) | 0) + 0.5, secs: P.secs, src: -1, warn: P.warn, T: shipWay(o, P),
      title: P.dock ? 'Your star dock: it refuels there' : them ? `Lands on ${sideName(them)}'s land and takes none of it` : biome[i] === OCEAN ? 'Lands on the water' : 'Lands here',
      note: shipOf(o).inf ? '' : P.short ? 'Low on helium-3, so it flies slowly' : `Uses ${Math.ceil(P.he)} helium-3, lands with ${Math.floor(P.left)}` };
  }
  // how far from the tile someone may have meant: more under a finger, when a tap on the sea or the rim is a few pixels off the land
  const slip = TOUCH && !isLand(i) ? clamp(Math.round(18 / cam.zoom), 3, 12) : 3;
  if (kind === 'rocket') {
    let L = landingAt(i, ME);
    if (!L.how && TOUCH && !isLand(i)) {
      let bd = slip * slip + 1, to = -1;
      for (let dy = -slip; dy <= slip; dy++) for (let dx = -slip; dx <= slip; dx++) {
        const d = dx * dx + dy * dy, X = Math.floor(x) + dx, Y = Math.floor(y) + dy;
        if (d < bd && inb(X, Y) && worldOf(idx(X, Y)) === dest.w && isLand(idx(X, Y)) && landingAt(idx(X, Y), ME).how) { bd = d; to = idx(X, Y); }
      }
      if (to >= 0) return destJudge(to % W + 0.5, ((to / W) | 0) + 0.5);
    }
    if (!L.how) return no(L.why, L.note);
    let src = -1, secs = Infinity;
    for (const p of dest.src) { const s = rocketSecs(worldOf(p), dest.w); if (s < secs) { secs = s; src = p; } }
    return good(i, L, secs, src);
  }
  const F = dest.F, boat = kind === 'boat';
  // the best place to stop for tile t: [seconds, the stop]
  const reach = t => { let s = Infinity, at = -1; for (const q of stopsFor(kind, t)) { const v = F.secs(q); if (v < s) { s = v; at = q; } } return [s, at]; };
  let t = i, L = landingAt(i, ME), [secs, stop] = isLand(i) ? reach(i) : [Infinity, -1];
  if (boat && isLand(i) && (!L.how || secs === Infinity)) {   // a boat, clicked inland: the flag goes to the coast
    if (rivalAt(i, ME) && truceAt(i, ME)) return no(L.why, L.note);
    if (!F.done) return { ...no('Looking for a way…'), wait: true };
    const C = coastFor(i, reach);
    if (!C) return no('No coast near here', 'A boat can\'t get close to this spot');
    ({ t, L, secs, stop } = C);
  }
  if (L.why && isLand(i)) return no(L.why, L.note);
  if (!L.how || secs === Infinity) {               // only a finger's width of help, else the flag goes grey
    let bd = slip * slip + 0.5;
    for (let dy = -slip; dy <= slip; dy++) for (let dx = -slip; dx <= slip; dx++) {
      const d = dx * dx + dy * dy, X = Math.floor(x) + dx, Y = Math.floor(y) + dy;
      if (d >= bd || !inb(X, Y)) continue;
      const q = idx(X, Y);
      if (worldOf(q) !== dest.w || !isLand(q)) continue;
      const M = landingAt(q, ME), [s, at] = M.how ? reach(q) : [Infinity, -1];
      if (s < Infinity) { bd = d; t = q; L = M; secs = s; stop = at; }
    }
    if (secs === Infinity) {
      if (!F.done) return { ...no('Looking for a way…'), wait: true };
      if (!boat) return isLand(i) ? no('No way there by land', 'Send a boat instead') : biome[i] === OCEAN ? no('Water', 'A truck can\'t cross it. Send a boat') : no(L.why, L.note);
      return biome[i] === OCEAN ? no('Open water', 'Pick some land') : no(L.why, L.note);
    }
  }
  const tiles = F.tiles(stop), src = dest.starts.get(tiles[0]) ?? -1;
  return { ...good(t, L, secs, src), stop, tiles };
}
// the dotted way to the spot: worked out once for each spot
function destWay(S) {
  if (S.way || S.how === 'no') return S.way;
  if (destAir()) return null;
  const e = dest.id != null && game.expeditions.find(q => q.id === dest.id), [x, y] = e ? [e.x, e.y] : tileCenter(S.src >= 0 && dest.kind !== 'boat' ? S.src : S.tiles[0]);
  S.way = smoothWay(dest.kind, S.tiles, x, y, ME); S.secs = wayLen(S.way);
  return S.way;
}
// the grid point under a point of the screen, on the world being picked on (null: off it)
function destPoint(sx, sy) {
  if (!dest || !dest.w) return null;
  const [wx, wy] = toWorldRaw(sx, sy), F = dest.w === HOME ? null : viewFrame(dest.w);
  const p = F ? [dest.w.gx + (wx - F.x) * F.c + (wy - F.y) * F.s, dest.w.gy - (wx - F.x) * F.s + (wy - F.y) * F.c] : [wx, wy];
  const [mx, my, r] = dest.w === HOME ? [DISK.cx, DISK.cy, DISK.R] : [dest.w.gx, dest.w.gy, dest.w.r];
  return Math.hypot(p[0] - mx, p[1] - my) <= r + 2 ? p : null;
}
// phones: the flag at grid point p
function destPut(p) {
  const t = performance.now();
  dest.tap = p; dest.tapDone = !dest.F || dest.F.done; dest.keyT = travelT();
  dest.spot = destJudge(p[0], p[1]);
  destWay(dest.spot);
  dest.slow = performance.now() - t > 6;           // (a boat sent far inland: too much work to do again every second)
}
// ...looked at again once every way is known, and every second (the land may change hands)
function destAgain() {
  if (!dest.tap || !dest.spot) return;
  if ((!dest.F || dest.F.done) === dest.tapDone && (dest.slow || travelT() - dest.keyT < 1)) return;
  destPut(dest.tap);
}
// ...and in sight: not under the title or the Send panel, nor off the screen (a boat's flag goes to the coast)
function destInSight() {
  const S = dest.spot, [a, b] = destRoom(), [sx, sy] = toScreen(S.x, S.y);
  const x = clamp(sx, 34, cw - 40), y = clamp(sy, a + 50, Math.max(a + 50, b - 26)), dx = (sx - x) / cam.zoom, dy = (sy - y) / cam.zoom;
  if (!dx && !dy) return;
  if (cam.follow) dest.glide = [dx, dy]; else flyCam(cam.x + dx, cam.y + dy, cam.zoom, Math.hypot(sx - x, sy - y) < Math.max(cw, ch) ? 0.35 : 0);
}
// (a world the view is locked onto: the same, a bit each frame, until a finger comes down. See stepCamAnim)
function destGlide(dt) {
  const g = dest.glide, k = Math.min(1, dt * 10);
  if (fingers.size) { dest.glide = null; return; }
  nudgeScreen(g[0] * k, g[1] * k); g[0] -= g[0] * k; g[1] -= g[1] * k;
  if (Math.hypot(...g) * cam.zoom < 0.5) dest.glide = null;
}
function destSet(sx, sy) {
  const p = destPoint(sx, sy);
  if (!p) { dest.spot = null; dest.key = ''; return; }
  const key = `${Math.floor(p[0])}:${Math.floor(p[1])}:${dest.F && dest.F.done ? 1 : 0}`;
  if (key === dest.key && travelT() - dest.keyT < 1) return;   // (looked at again every second: the land may change hands)
  dest.key = key; dest.keyT = travelT();
  dest.spot = destJudge(p[0], p[1]);
  destWay(dest.spot);
}
// a click or tap on the map while picking. (Computers: one click sends it. Phones: a tap puts the flag there, Send sends it.)
function destClick(btn, sx, sy) {
  if (dest.flow || dest.place) return flagClick(sx, sy);
  if (btn === 2) { if (!TOUCH) closeDest(true); return; }
  if (btn !== 0) return;
  if (destAir() && !dest.w) {
    const s = spotUnder(sx, sy);
    if (s && s.ws.length > 1) { dest.near = true; destUI(); return destLook(planetOf(s.ws[0]), s.ws); }
    if (s && s.ws[0] !== HOME) return destWorld(s.ws[0]);
    const [wx, wy] = toWorldRaw(sx, sy), b = !s && bodyUnder(wx, wy), w = b && WORLD[b.id];
    if (w && w !== HOME) return destWorld(w);      // (one it can't go to yet: that says why)
    if (Math.hypot(wx - DISK.cx, wy - DISK.cy) <= Math.max(DISK.R, 30 / cam.zoom) && DISK.R * cam.zoom > 14) return destWorld(HOME, wx, wy);
    if (s) return destWorld(HOME);
    return toast(`${say('Click', 'Tap')} a world to land on`);
  }
  if (TOUCH) {                                     // (a tap off the world leaves the flag where it is)
    const p = destPoint(sx, sy);
    if (p) { destPut(p); destUI(); destInSight(); }
    return;
  }
  dest.key = ''; destSet(sx, sy);
  destSend();
}
function destSend() {
  const S = dest && dest.spot;
  if (!S) return;
  if (S.how === 'no') return toast(`${S.title}${S.note ? '. ' + S.note : ''}`);
  const { kind, id, w } = dest, ship = destShip(), a = ship ? shipFrom(ship) : kind === 'rocket' ? worldOf(S.src) : null;
  const [x, y] = !ship ? tileCenter(Math.max(0, S.src)) : ship.type === 'dock' ? tileCenter(ship.i) : ship.over ? gridAt(ship) : [ship.x, ship.y];
  // the view shows a rocket's or a warship's whole flight. Its number, once it has lifted off: see launchRocket (alone, that's at once)
  watched = kind !== 'rocket' && !ship ? null : ship && ship.type !== 'dock' ? ship.n : 'next';
  if (kind === 'ship') act({ t: 'shipgo', ...dest.ship, to: S.i });
  else if (id != null) act({ t: 'reroute', id, to: S.i });
  else if (kind === 'rocket') act({ t: 'rocket', i: S.src, to: S.i });
  else act({ t: 'send', i: S.src, type: kind, to: S.i });
  closeDest();
  if (kind !== 'rocket' && !ship) return;
  if (watched === 'next' && !NET.on) { watched = null; return; }   // (it couldn't leave after all: the message says why)
  // both ends on Earth, the Moon going round it, or all the planets
  if (a === w && w === HOME) {
    const L = Math.hypot(S.x - x, S.y - y);
    flyCam((x + S.x) / 2, (y + S.y) / 2, clamp(Math.min(cw, ch) * 0.55 / (L + 30), fitZoom() * 0.9, 6));
  } else if (a === w) followBody(w.key, { quiet: true, zoom: Math.min(cw * 0.94, ch - 300) / (w.r * 2.06) });
  else if (a && nearby(a, w) && planetOf(a) === HOME) { stopFollow(); const z = orbitZoom() * 0.9; flyCam(DISK.cx, DISK.cy + 30 / z, z); }
  else followBody('sun', { zoom: systemZoom(), quiet: true, keepView: true });
}
// its landing, for the screen that watches the flight: the view goes to the new colony
function watchLanding(f, x, y) {
  if ((f.player ?? 0) !== ME || watched !== f.n) return;
  watched = null;
  if (worldXY(x, y) !== HOME) viewWorldAt(x, y); else { stopFollow(); flyCam(x, y, 8); }
}
function backHome() {
  watched = null;
  const C = activeCountry();
  if (C && C.tiles && C.player === ME) flyToCountry(C); else goHome();
}

// ---------- the place first ----------
// Transport puts a flag on the pointer (phones: asks for a tap), to put down on any world. Then a card asks how to get there:
// truck, boat or rocket, each with its time, who goes, what they take and what it costs. A right-click on free or enemy land
// (phones: a finger held on it) opens that card at once.
// While the flag is in hand, `dest` is { flow: true, src: the pads a rocket could leave now, from: the world looked at first, back:
// the view before it was taken to another world }. Once it's down: { place: [x, y], i, w, how, opts, k }, with `flow` and what goes
// with it if it began with Transport. Each of `opts` is one way to go: { kind, why } if it can't, else { kind, d, S } with `d` a `dest` of its own (what
// openDest would make) and S the spot as destJudge gives it, once its way is known (`set`). k: the one picked out.
const FLAG_R = 70;                                 // a world this small on the screen (its radius, px) is one to go closer to, not to put a flag on
const camNow = () => ({ x: cam.x, y: cam.y, zoom: cam.zoom, follow: cam.follow, offX: cam.offX, offY: cam.offY });
function clearHands() {
  toggleRides(false); setTool(null); if (game.aiming) setAiming(false); clearSelection(); inspect(null);
  if (menuOpen) toggleBuildMenu(false);
  if (techOpen) toggleTechTree(false);
  if (logOpen) toggleLog(false);
}
// Transport pressed: the flag, or (pressed again) never mind. The view stays as it is
function toggleFlag() {
  if (dest || rideOpen) { toggleRides(false); return closeDest(true); }
  if (game.over || game.lobby || game.flying || picking) return;
  clearHands();
  dest = { flow: true, was: watched, back: null, from: rideWorld(), src: [], w: null, spot: null };
  watched = null; camRide = null;
  document.body.classList.add('picking-dest');
  destUI();
}
// what is at a point of the screen: { spot } (worlds far off: see destSpots), { w } (a world too small to put a flag on), or a tile
// of any world, { x, y, i, w }. null: only space
function flagAt(sx, sy) {
  const spot = dest.flow && spotUnder(sx, sy);
  if (spot) return { spot };
  const [wx, wy] = toWorldRaw(sx, sy), home = Math.hypot(wx - DISK.cx, wy - DISK.cy) <= DISK.R + 2, a = home ? [wx, wy, HOME] : awaySpot(wx, wy);
  if (!a) { const b = bodyUnder(wx, wy), w = b && WORLD[b.id]; return w ? { w } : null; }
  const x = Math.floor(a[0]), y = Math.floor(a[1]), w = a[2];
  return w.r * cam.zoom < FLAG_R ? { w } : inb(x, y) ? { x, y, i: idx(x, y), w } : null;
}
// a click or tap while the flag is in hand, or down (it moves there)
function flagClick(sx, sy) {
  const t = flagAt(sx, sy), ws = t && t.spot && t.spot.ws;
  if (!t) return dest.flow ? toast(`${say('Click', 'Tap')} some land, on any world`) : undefined;
  if (ws && ws.length > 1) {                       // (a few close together: closer, to tell them apart)
    const rot = cam.rot;
    flagLoose(); dest.near = true; destUI();
    stopFollow(); setCamRot(0); savedView = null; mapStage = 0;
    return destLook(planetOf(ws[0]), ws, rot);
  }
  if (ws || t.i == null) return flagWorld(ws ? ws[0] : t.w, ...(ws && ws[0] === HOME && DISK.R * cam.zoom > 14 && Math.hypot(sx - t.spot.x, sy - t.spot.y) <= t.spot.r ? toWorldRaw(sx, sy) : []));
  openPlace(t);
}
// off to another world: the flag comes back into the hand, and calling it off brings the view back here
function flagLoose() {
  const D = dest;
  dest = { flow: true, was: D.was, back: D.back || camNow(), from: D.from || rideWorld(), src: D.src, w: null, spot: null };
  document.body.classList.add('picking-dest');
}
function flagWorld(w, x, y) {
  const why = w !== HOME && worldLocked(w, ME);
  if (why) return toast(why);
  // (no pad: only a world where you have something already, for the trucks and boats there)
  if (w !== HOME && !havePad() && !game.buildings.some(b => owner[b.i] === ME + 1 && worldOf(b.i) === w)) return toast(`Build a launch pad first to go to ${theName(w)}`);
  flagLoose();
  destUI();
  destView(w, x, y);
}
// what settlers would do on tile i, in words. L: landingAt's answer for it
function placeWords(i, L) {
  const w = worldOf(i), them = rivalAt(i, ME);
  if (L.how === 'found') return `Free land: a new colony${w === HOME ? '' : ` on ${theName(w)}`}`;
  return L.how === 'take' ? `${sideName(them)}'s land: an invasion` : L.how === 'join' ? 'Your land: the crew joins it' : biome[i] === OCEAN ? 'Water' : L.why;
}
// every frame while the flag is in hand: it's at the pointer, with what is there
function drawFlag() {
  drawSpots();
  canvas.style.cursor = 'pointer';
  const t = !TOUCH && mouse.in && !mouse.dragged ? flagAt(mouse.x, mouse.y) : null, hint = $('desthint'), on = !!t && t.i != null && worldOf(t.i) !== GAP && biome[t.i] !== VOID;
  if (hint.hidden === on) hint.hidden = !on;
  if (!on) return;
  const i = landingAt(t.i, ME).how ? t.i : placeLand(t.i), L = landingAt(i < 0 ? t.i : i, ME), how = L.how || 'no';
  destFlag(mouse.x, mouse.y, how);
  hint.className = how;
  setHudHTML(hint, `<b>${esc(placeWords(i < 0 ? t.i : i, L))}</b><span class="n">${esc(L.how ? 'Click to see how to get there' : biome[t.i] === OCEAN ? 'Pick some land' : L.note || '')}</span>`);
  hintAt(mouse.x, mouse.y);
}
const withDest = (d, f) => { const was = dest; dest = d; try { return f(); } finally { dest = was; } };
// the land meant by a click on tile i: the tile itself, or the nearest one close by that settlers can go ashore on (the same side's). -1: none
function placeLand(i) {
  const ok = q => { const L = landingAt(q, ME); return L.how === 'found' || L.how === 'take'; };
  if (ok(i)) return i;
  const x = i % W, y = (i / W) | 0, r = TOUCH ? clamp(Math.round(18 / cam.zoom), 3, 12) : 3, them = rivalAt(i, ME);
  let best = -1, bd = r * r + 1;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const d = dx * dx + dy * dy;
    if (d >= bd || !inb(x + dx, y + dy)) continue;
    const q = idx(x + dx, y + dy);
    if (worldOf(q) === worldOf(i) && ok(q) && (!them || rivalAt(q, ME) === them)) { bd = d; best = q; }
  }
  return best;
}
// one way to get to world w. old: the same way as it was worked out for the last place, whose flood still counts
function placeRide(kind, w, old) {
  const { list, why, at } = ridesFrom(kind, w), rocket = kind === 'rocket', shut = rocket && w !== HOME && worldLocked(w, ME);
  if (shut) return { kind, why: shut };
  const src = list.filter(b => rocket || worldOf(b.i) === w).map(b => b.i);
  if (!src.length) return { kind, at, why: why || `You have no ${RIDES[kind].where.slice(2)} on ${theName(w)}` };
  if (old && old.d && old.d.src.join() === src.join()) return { kind, d: old.d };
  const d = { kind, src, id: null, w, F: null, spot: null };
  if (!rocket) destFlood(d, src.map(i => [i, ...tileCenter(i)]));
  return { kind, d };
}
// t: the tile clicked (see hoverTile)
function openPlace(t) {
  if (game.over || game.lobby || game.flying || picking) return;
  const L = landingAt(t.i, ME), them = rivalAt(t.i, ME), i = L.how === 'join' ? t.i : placeLand(t.i);   // (your own land: the crew joins it)
  if (i < 0) {
    if (them && sideAlive(them) && !(dest && dest.flow)) { closeDest(true); return inspect(rivalObj(them)); }   // a truce, or a place nobody can land on
    if (biome[t.i] === OCEAN) return toast(dest ? `${say('Click', 'Tap')} some land` : `${say('Right-click', 'Hold your finger on')} some land to send a truck, boat or rocket there`);
    return biome[t.i] === VOID || worldOf(t.i) === GAP ? undefined : toast(`${L.why}. ${L.note}`);
  }
  const w = worldOf(i), had = dest, was = had && had.place ? had : null;
  if (was && was.i === i) return;
  if (!had) clearHands();
  const kinds = Object.keys(RIDES).filter(k => k !== 'boat' || w.sheet.ground.sea);
  dest = { flow: !!had && !!had.flow, back: had && (had.back || (had.flow && TOUCH ? camNow() : null)), from: had && had.from, was: had ? had.was : watched, place: tileCenter(i), i, w, src: had ? had.src : [], opts: kinds.map(k => placeRide(k, w, was && was.w === w && was.opts.find(o => o.kind === k))), k: null, still: performance.now() };
  dest.spot = { x: dest.place[0], y: dest.place[1] };
  watched = null; camRide = null;
  if (TOUCH) document.body.classList.add('picking-dest');   // (the card takes the buttons' place)
  placeStep();
  destUI();
  if (TOUCH) destInSight();
}
// every frame while the card is open: the ways are looked for a slice at a time, then looked at again every second
function placeStep() {
  const now = travelT(), D = dest;
  let ms = 16;
  for (const o of D.opts) {
    if (!o.d) {                                    // it can't go yet (a rocket being fuelled, no wood...): perhaps by now
      if (now - (o.t || (o.t = now)) > 1) { const q = placeRide(o.kind, D.w); if (q.d) D.fresh = true; Object.assign(o, q, { t: q.d ? 0 : now }); }
      continue;
    }
    const F = o.d.F;
    if (!o.set && F && !F.done && ms > 0) { const t = performance.now(); F.run(null, ms); ms -= performance.now() - t; }
    if (o.set ? o.slow || now - o.t < 1 : F && !F.done && now - (o.t || 0) < 0.15) continue;
    placeJudge(o);
  }
  const ready = o => o.S && o.S.how !== 'no';
  if (!D.sorted && D.opts.every(o => !o.d || o.set)) {   // all known: the quickest first (once: rows never move under your finger again)
    const was = D.opts.map(o => o.kind).join(), secs = o => ready(o) ? o.S.secs : Infinity;
    D.sorted = true; D.fresh = true;
    D.opts.sort((a, b) => secs(a) === secs(b) ? 0 : secs(a) - secs(b));
    if (D.opts.map(o => o.kind).join() !== was) D.still = performance.now();
    if (!D.chose) D.k = null;
  }
  const o = D.opts.find(q => q.kind === D.k);
  if (!o || (o.set && !ready(o)) || !o.d) { const q = D.opts.find(ready); if ((q ? q.kind : null) !== D.k) { D.k = q ? q.kind : null; D.fresh = true; } }
  if (D.fresh) { D.fresh = false; destUI(); }
}
// what one way means for the place: settled once no quicker way can turn up
function placeJudge(o) {
  const t = performance.now(), D = dest;
  withDest(o.d, () => {
    const S = destJudge(...D.place), F = dest.F, set = !S.wait && (S.how === 'no' || !F || F.done || (S.i === D.i && F.secs(S.stop) * 1000 <= F.at));
    if (set) { destWay(S); o.S = S; o.load = destLoad(S); }
    if (set !== !!o.set) D.fresh = true;
    o.set = set;
  });
  o.t = travelT(); o.slow = performance.now() - t > 6;
}
function placeSend(k) {
  const D = dest, o = D && D.place && D.opts.find(q => q.kind === k);
  if (!o || performance.now() - D.still < 350) return;   // (the card only just opened, or its rows just changed places)
  if (!o.d) return toast(o.why);
  if (!o.set) return toast('Still looking for a way there');
  if (!o.slow) placeJudge(o);
  if (!o.set) return;
  if (o.S.how === 'no') return toast(`${o.S.title}${o.S.note ? '. ' + o.S.note : ''}`);
  dest = o.d; dest.spot = o.S; dest.was = D.was;
  destSend();
}
function placeUI() {
  const D = dest, el = $('destpick'), L = landingAt(D.i, ME), them = rivalAt(D.i, ME), how = L.how || 'no', title = placeWords(D.i, L);
  const note = how === 'take' ? 'Takes the land there. They will be told' : L.note || 'Choose how to get there';
  D.how = how;
  const rows = D.opts.map(o => {
    const S = o.S, off = !o.d || (o.set && S.how === 'no'), wait = !off && !o.set;
    const far = !off && !wait && Math.hypot(S.x - D.place[0], S.y - D.place[1]) > 6 ? 'Lands on the nearest coast. ' : '', other = !off && !wait && S.how !== how ? S.title + '. ' : '';
    const sub = !o.d ? o.why : off ? S.title : wait ? 'Looking for the way…' : far + other + o.load;
    return `<button type="button" class="ride${o.kind === D.k ? ' on' : ''}" data-go="${o.kind}"${off ? ' data-off="1"' : ''}>${ridePic(o.kind)}<span><b>${CFG.buildings[o.kind] ? CFG.buildings[o.kind].name : 'Rocket'}</b><small class="${off ? 'why' : ''}">${esc(sub)}</small>${rideCost(o)}</span><i>${off || wait ? '' : mmss(S.secs)}</i></button>`;
  }).join('');
  const go = !D.k ? '' : TOUCH ? `<button type="button" class="dgo">Send the ${D.k}</button>` : '<p>Point at one to see its way. Click to send it</p>';
  el.className = 'panel ' + how;
  setHudHTML(el, `<div class="dh"><div><b>${esc(title)}</b><small>${esc(note)}</small></div><button type="button" class="dx" aria-label="Close">×</button></div><div class="drows">${rows}</div>${go}${them ? `<button type="button" class="dcard">${esc(sideName(them))}: truce or war</button>` : ''}`);
}
// what one way to go costs, for the card: red where you're short of it. A rocket's iron and fuel went into it on its pad
function rideCost(o) {
  const i = o.set && o.S.src >= 0 ? o.S.src : o.d ? o.d.src[0] : o.at, b = i != null && buildingAt(i), C = b && countryAt(i);
  if (!C) return '';
  const pad = o.kind === 'rocket', R = CFG.rocket, has = pad ? b.rocket || {} : C.res, cost = Object.entries(pad ? { iron: R.iron, fuel: R.tank } : costAt(o.kind, i)).filter(([, n]) => n > 0);
  if (!cost.length) return '';
  const chips = cost.map(([r, n]) => `<em${(has[r] || 0) < n - 0.01 ? ' class="no"' : ''}>${SVG[RES_ICON[r]] || ''}${fmtNum(n)} ${r}</em>`).join('');
  return `<span class="rcost">Costs ${chips}${pad && canFly(b) ? '<span>already on board</span>' : ''}</span>`;
}
// the way picked out, its flag, and on a computer the card beside the place
function drawPlace() {
  placeStep();
  if (dest.flow && !TOUCH) drawSpots();
  const D = dest, o = D.opts.find(q => q.kind === D.k), S = o && o.set && o.S.how !== 'no' ? o.S : null;
  const at = (x, y) => toScreenRaw(...worldToSpace(D.w, x, y)), [px, py] = at(...D.place);
  if (S) destLine(S);
  destFlag(...(S ? at(S.x, S.y) : [px, py]), S ? S.how : D.how || 'no');
  const el = $('destpick');
  if (TOUCH || el.hidden) return;
  const w = el.offsetWidth, h = el.offsetHeight, [a, b] = D.flow ? destRoom() : [Math.max(barH.top, 0), ch - Math.max(barH.bottom, 0)], top = a + 8, low = b - 8;
  const x = px + 36 + w > cw - 10 ? px - w - 30 : px + 36, y = clamp(py - h / 2 - 14, top, Math.max(top, low - h));
  el.style.transform = `translate(${Math.round(clamp(x, 8, Math.max(8, cw - w - 8)))}px, ${Math.round(y)}px)`;
}

// ---------- the words and buttons round the map ----------
// who would go and what they'd take to spot S, in words ('' for a warship, or one that's on its way already)
function destLoad(S) {
  const C = S.how !== 'no' && S.src >= 0 && dest.kind !== 'ship' && dest.id == null && owner[S.src] === ME + 1 ? countryAt(S.src) : null;
  if (!C) return '';
  const n = crewFor(C, dest.kind), kit = listRes(dest.kind === 'rocket' ? kitFor(C, {}, rocketLoad(S.i)) : kitFor(C, costAt(dest.kind, S.src)), KIT_RES);
  return n < 2 ? `No free people in ${C.short} to crew it` : `From ${C.short}: ${n} people${kit ? ' · ' + kit : ''}`;
}
let destShown = '';
// the row of worlds at the bottom, with how long a rocket takes there. on: the one picked
function worldRow(on) {
  const from = dest.src.map(worldOf);
  setHudHTML($('destworlds'), [HOME, ...AWAY].map(w => {
    const why = w !== HOME && worldLocked(w, ME, true);
    return `<button type="button" data-w="${w.key}" class="${why ? 'lock' : ''}${on === w ? ' on' : ''}"><i>${w.icon}</i><b>${w === HOME ? 'Earth' : w.name}</b><small>${why ? '🔒 ' + why : from.length ? mmss(Math.min(...from.map(a => rocketSecs(a, w)))) : '&nbsp;'}</small></button>`;
  }).join(''));
}
// the flag in hand (or, on a computer, down with its card): the title, the worlds, and the way to your warships
function flowUI() {
  for (const id of ['destzoom', 'destsend', 'destback', 'destredo']) $(id).hidden = true;
  document.body.classList.remove('watching');
  dest.pads = havePad();                           // (none: the worlds stay out of it, only a rocket gets there)
  $('destban').hidden = false;
  $('destworlds').hidden = !dest.pads;
  $('destban-b').hidden = !dest.near || !dest.pads;
  dest.src = ridesFrom('rocket').list.map(b => b.i);
  setHudText($('destban-t'), dest.place ? 'How do you want to get there?' : 'Where do you want to go?');
  setHudText($('destban-s'), dest.place ? 'Click another spot to move the flag' : !dest.pads ? say('Click any land to put the flag there', 'Tap any land to put the flag there') : say('Click any land to put the flag there. For another world, zoom out or pick it below', 'Tap any land. Other worlds are below'));
  if (dest.pads) worldRow(rideWorld());
  if (dest.place) { $('desthint').hidden = true; placeUI(); }
}
function destUI() {
  const ban = $('destban'), worlds = $('destworlds'), zoom = $('destzoom'), send = $('destsend'), back = $('destback'), hint = $('desthint');
  $('destpick').hidden = !(dest && dest.place);
  document.body.classList.toggle('picking-flow', !!dest && !!dest.flow);
  $('destban-w').hidden = !(dest && dest.flow && myShips().length);
  if (dest && dest.flow && !(dest.place && TOUCH)) return flowUI();
  if (dest && dest.place) {
    for (const el of [ban, worlds, zoom, send, back, hint, $('destredo')]) el.hidden = true;
    document.body.classList.remove('watching');
    return placeUI();
  }
  if (dest && dest.kind === 'ship' && !destShip()) { closeDest(); return toast('That warship is gone'); }
  if (dest && TOUCH) destAgain();
  const r = destAir(), S = dest && dest.spot, ship = destShip(), craft = ship ? `Warship ${ship.type === 'dock' ? ship.ship.n : ship.sn}` : 'the rocket';
  ban.hidden = !dest;
  $('destban-b').hidden = !(r && (dest.w ? TOUCH : dest.near));
  zoom.hidden = !(r && dest.w);
  send.hidden = !(dest && TOUCH && S);
  worlds.hidden = !r || !send.hidden;
  if (hint.hidden !== !(dest && !TOUCH && S && mouse.in && !mouse.dragged)) hint.hidden = !hint.hidden;
  const f = typeof watched === 'number' ? game.flights.find(q => q.n === watched && !q.done) : null;
  if (typeof watched === 'number' && !f) watched = null;
  back.hidden = !!dest || !f;
  document.body.classList.toggle('watching', !back.hidden);
  const redo = $('destredo');                      // (a warship on its way: somewhere else after all)
  if (redo.hidden !== !(f && f.ship && f.trip && !dest)) redo.hidden = !redo.hidden;
  if (f) { const C = activeCountry(); setHudText(back, `Back to ${C ? C.short : 'your country'}`); }
  if (!dest) { destShown = ''; return; }
  const c = say('Click', 'Tap'), k = dest.kind;
  const t = r ? (!dest.w ? `Where should ${craft} go?` : 'Where should it land?') : `Where should the ${k} go?`;
  const s = r ? (!dest.w ? `${c} ${dest.from === HOME ? 'the Moon, Earth or a world below' : 'any world'}. It flies and lands by itself` : `${c} the exact spot. ${say('Scroll', 'Pinch')} to zoom, drag to move`)
    : k === 'boat' ? `${c} any land: the boat goes to the nearest coast. The flag turns grey where it can't go` : `${c} any bright land. The flag turns grey where a truck can't go`;
  setHudText($('destban-t'), t); setHudText($('destban-s'), s);
  if (r) {
    if (ship) setHudHTML(worlds, [HOME, ...AWAY].map(w => {    // (how long, and the helium-3 it takes)
      const L = shipLeg(ship, w), no = !!shipCant(w);
      return `<button type="button" data-w="${w.key}" class="${no ? 'lock' : ''}${dest.w === w ? ' on' : ''}"><i>${w.icon}</i><b>${w === HOME ? 'Earth' : w.name}</b><small>${no ? `takes ${Math.ceil(L.need)}<br>helium-3` : `${mmss(L.secs)}<br>${L.short ? 'to a star dock' : shipOf(ship).inf ? '' : `${Math.ceil(L.need)} helium-3`}`}</small></button>`;
    }).join(''));
    else worldRow(dest.w);
  }
  if (!S) return;
  const load = destLoad(S);
  const words = `<b>${esc(S.title)}</b>${S.how === 'no' ? '' : `<span class="t">Arrives in ${mmss(S.secs)}</span>`}${load ? `<span class="n">${esc(load)}</span>` : ''}${S.note ? `<span class="n">${esc(S.note)}</span>` : ''}${S.warn ? `<span class="n warn">${esc(S.warn)}</span>` : ''}`;
  if (!TOUCH) { hint.className = S.how; setHudHTML(hint, words); }
  else { send.className = 'panel ' + S.how; setHudHTML(send, `${words}<button type="button" class="dgo"${S.how === 'no' ? ' disabled' : ''}>${S.wait ? 'One moment…' : S.how === 'no' ? 'Can\'t go here' : dest.id != null || (ship && ship.trip) ? 'Go here instead' : `Send the ${ship ? 'warship' : k}`}</button>`); }
}
// ---------- drawing ----------
// the dotted way to spot S. ship: the warship that goes
function destLine(S, ship) {
  if (S.way) wayDots(S.way.map(p => toScreenRaw(...worldToSpace(dest.w, p[0], p[1]))));
  else if (S.T) wayDots(goCurve({ ...S.T, t0: game.time, go: { ...S.T.go, ...shipStart(ship) } }, 0, 1));   // (a warship: from where it is by now)
  else if (S.src >= 0) wayDots(goCurve({ to: dest.w.num, t0: 0, dur: 1, go: { wa: worldOf(S.src).num, a: S.src, b: S.i } }, 0, 1));   // a rocket: the curve it will fly, as the worlds stand now
}
// The dotted line of a way, its dots drifting the way the vehicle goes. pts: points on the screen
function wayDots(pts, col = '#fff') {
  if (pts.length < 2) return;
  const dots = [0.1, 11], off = calm.matches ? 0 : -travelT() * 14 % 11.1;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';   // (only what is on the screen: sky.js)
  ctx.lineWidth = 7.5; ctx.strokeStyle = 'rgba(12,24,44,0.75)'; strokeDashed(pts, dots, off); ctx.lineWidth = 4.6; ctx.strokeStyle = col; strokeDashed(pts, dots, off);
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
}
// The destination: a little flag planted in soft rings, waving. Where it can't go: the same flag, grey, hanging limp, no rings.
function destFlag(sx, sy, how, big = 1) {
  const c = FLAG_COL[how], now = travelT(), p = calm.matches ? 0.5 : now * 0.55 % 1, T2 = Math.PI * 2;
  ctx.save(); ctx.translate(sx, sy); ctx.scale(big, big); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const pole = () => { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -38); ctx.stroke(); };
  if (how === 'no') {
    ctx.beginPath(); ctx.ellipse(0, 0, 7, 4, 0, 0, T2); ctx.fillStyle = 'rgba(12,24,44,0.55)'; ctx.fill();
    ctx.strokeStyle = '#1b2230'; ctx.lineWidth = 7; pole(); ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(1, -36); ctx.quadraticCurveTo(13, -35, 16, -25); ctx.quadraticCurveTo(18, -15, 14, -7); ctx.quadraticCurveTo(11, -12, 7, -9); ctx.quadraticCurveTo(8, -17, 1, -20); ctx.closePath();
    ctx.stroke(); ctx.fillStyle = '#8b93a1'; ctx.fill();
    ctx.strokeStyle = '#b9c0cc'; ctx.lineWidth = 3.2; pole(); ctx.restore();
    return;
  }
  for (const u of [p, (p + 0.5) % 1]) { ctx.globalAlpha = 1 - u; ctx.beginPath(); ctx.ellipse(0, 0, 8 + u * 22, (8 + u * 22) * 0.62, 0, 0, T2); ctx.lineWidth = 3; ctx.strokeStyle = c; ctx.stroke(); }
  ctx.globalAlpha = 1; ctx.beginPath(); ctx.ellipse(0, 0, 8, 5, 0, 0, T2); ctx.fillStyle = '#0c182c'; ctx.fill(); ctx.beginPath(); ctx.ellipse(0, 0, 5.5, 3.3, 0, 0, T2); ctx.fillStyle = c; ctx.fill();
  const w = calm.matches ? 0 : Math.sin(now * 5) * 2;
  ctx.strokeStyle = '#0c182c'; ctx.lineWidth = 7; pole(); ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(1, -36); ctx.quadraticCurveTo(9, -40 + w, 15, -36); ctx.quadraticCurveTo(21, -32 - w, 26, -35); ctx.lineTo(26, -20); ctx.quadraticCurveTo(20, -17 - w, 15, -20); ctx.quadraticCurveTo(9, -24 + w, 1, -20); ctx.closePath();
  ctx.stroke(); ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3.2; pole(); ctx.restore();
}
// a tile's middle on the screen, whichever world it is on
const tileOnScreen = i => toScreenRaw(...worldToSpace(worldOf(i), i % W + 0.5, ((i / W) | 0) + 0.5));
// the parts a truck can't get to, darker (a boat: any land will do, it goes to the coast)
function destShade() {
  const F = dest.F, B = F.box, c = document.createElement('canvas');
  c.width = B.w; c.height = B.h;
  const g = c.getContext('2d'), d = g.createImageData(B.w, B.h), px = new Uint32Array(d.data.buffer), dark = 0x7d1e0e08;   // (a dark blue, half see-through; the bytes run alpha, blue, green, red)
  for (let k = 0; k < px.length; k++) if (F.cost[k] === WAY_FAR && isLand(F.i(k))) px[k] = dark;
  g.putImageData(d, 0, 0);
  return c;
}
// under the flag, over the map: called every frame (drawing.js)
function drawTravel(z) {
  // your trucks and boats, and your rockets: how long until each is there
  for (const e of game.expeditions) {
    if (e.done || e.auto || (e.player ?? 0) !== ME || z < 1) continue;
    const [sx, sy] = toScreen(...shownPos(e));
    if (sx < -120 || sy < -60 || sx > cw + 120 || sy > ch + 60) continue;
    pill(sx, sy + clamp(z * 1.6, 20, 40), e.way ? `Reaching destination in ${mmss(wayLen(e.way) - e.wt)}` : 'Stopped: pick a new destination', { size: 11, dot: e.way ? '#7fe0a0' : '#ff8a7c' });
  }
  if (!dest) return;
  if (dest.place) return drawPlace();
  if (dest.flow) return drawFlag();
  if (dest.F && !dest.F.done) dest.F.run(null, dest.spot && dest.spot.wait ? 24 : 7);   // (a big map: a slice of the flood each frame)
  if (dest.F && dest.F.done && !dest.shade && dest.kind !== 'boat') dest.shade = destShade();
  if (dest.shade) {
    const B = dest.F.box, w = dest.w, at = (x, y) => toScreenRaw(...worldToSpace(w, x, y)), [ox, oy] = at(B.x0, B.y0), [ux, uy] = at(B.x0 + B.w, B.y0), [vx, vy] = at(B.x0, B.y0 + B.h);
    ctx.save(); ctx.imageSmoothingEnabled = false;
    ctx.transform((ux - ox) / B.w, (uy - oy) / B.w, (vx - ox) / B.h, (vy - oy) / B.h, ox, oy);
    ctx.drawImage(dest.shade, 0, 0); ctx.restore();
  }
  const ship = destShip();
  if (dest.kind === 'ship' && !ship) return;       // (gone: destUI closes this)
  if (destAir() && !dest.w) {                      // worlds asking to be clicked
    drawSpots();
    canvas.style.cursor = 'pointer';
    return;
  }
  canvas.style.cursor = 'pointer';
  if (dest.kind === 'rocket') for (const i of dest.src) if (worldOf(i) === dest.w && z < 4) { const [x, y] = tileOnScreen(i); pill(x, y - 20, dest.src.length > 1 ? 'A launch pad' : 'Your launch pad', { border: '#6aa8ff', size: 11 }); }
  if (ship) for (const b of shipDocks(ship, ME)) if (worldOf(b.i) === dest.w && z < 4) { const [x, y] = tileOnScreen(b.i); pill(x, y - 20, 'Your star dock', { border: '#6aa8ff', size: 11 }); }
  if (!TOUCH) { if (mouse.in && !mouse.dragged && !cam.anim) destSet(mouse.x, mouse.y); else if (!mouse.in) dest.spot = null; }
  const S = dest.spot;
  if (!S) return;
  const [sx, sy] = toScreenRaw(...worldToSpace(dest.w, S.x, S.y));
  if (S.how !== 'no') destLine(S, ship);
  destFlag(sx, sy, S.how);
  if (!TOUCH && !$('desthint').hidden) hintAt(sx, sy);
}
// (computers) the words beside the flag
function hintAt(sx, sy) {
  const hint = $('desthint'), w = hint.offsetWidth, h = hint.offsetHeight, x = sx + 34 + w > cw - 10 ? sx - w - 28 : sx + 34;
  hint.style.transform = `translate(${Math.round(clamp(x, 8, cw - w - 8))}px, ${Math.round(clamp(sy - h / 2 - 14, 130, ch - h - 80))}px)`;
}
// points of the curve of flight T from share p0 to p1 of the way, on the screen, with both worlds standing where they are now
function goCurve(T, p0, p1) {
  const out = [];
  for (let n = 0; n <= 48; n++) out.push(toScreenRaw(...goPoint(T, lerp(p0, p1, n / 48), game.time)));
  return out;
}
// a rocket on its way: the dots ahead of it and the flag where it lands
function drawGo(f, z) {
  const T = f.trip, mine = (f.player ?? 0) === ME, p = clamp((game.time - T.t0) / T.dur, 0, 1);
  if (!mine) return;                               // (another player's: you see the rocket, not where it is going)
  const pts = goCurve(T, p, 1);
  wayDots(pts);
  const [sx, sy] = pts[pts.length - 1], how = f.ship ? (T.dock && buildingAt(T.go.b) && !buildingAt(T.go.b).ship ? 'join' : 'found') : landingAt(T.go.b, ME).how || 'no';   // (a warship lands on anything)
  destFlag(sx, sy, how, z < 1 ? 0.7 : 0.9);
  if (!dest) pill(sx, sy + 26, `Reaching destination in ${mmss(T.t0 + T.dur - game.time)}`, { border: FLAG_COL[how], size: 11 });
}
// a truck's or boat's way ahead, and its flag
function drawWay(e, z) {
  if (!e.way || (e.player ?? 0) !== ME) return;
  const [x, y] = shownPos(e), k = wayAt(e.way, e.wt)[2];
  const pts = [toScreen(x, y)];
  for (let n = k + 1; n < e.way.length; n++) pts.push(toScreen(e.way[n][0], e.way[n][1]));
  wayDots(pts);
  const L = landingAt(e.to, ME);
  destFlag(...toScreen(e.tx, e.ty), L.how || 'no', z < 2 ? 0.7 : 0.9);
}

// ---------- buttons ----------
function bindTravel() {
  $('rides').addEventListener('click', e => {
    if (e.target.closest('.rx')) return toggleRides(false);
    const b = e.target.closest('[data-ride]');
    if (!b) return;
    rideShip(myShips().find(q => (q.type === 'dock' ? 'd' + q.i : 'f' + q.n) === b.dataset.ship));
  });
  const rideShip = o => !o || !shipReady(o) ? toast('That warship has no helium-3 in its tank yet') : o.type === 'dock' ? openDest('ship', o) : openDest('ship', null, o);
  $('destban-w').addEventListener('click', () => {   // (one warship: straight to where it goes. More: which one)
    const all = myShips();
    if (all.length === 1 && shipReady(all[0])) { closeDest(true); rideShip(all[0]); } else if (all.length) { closeDest(true); toggleRides(true); }
  });
  document.addEventListener('pointerdown', e => {
    if (!rideOpen || e.target.closest('#rides, #tbar')) return;
    toggleRides(false);
    if (TOUCH && e.target === canvas) e.stopPropagation();   // (phones: that tap only closes the menu, it sends no troops)
  }, true);
  $('destban-b').addEventListener('click', () => { if (!destAir() && !dest.flow) return; dest.w = dest.spot = dest.tap = null; dest.key = ''; dest.near = false; destUI(); destSpace(); });
  $('destban-x').addEventListener('click', () => closeDest(true));
  $('destworlds').addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (b && dest) (dest.flow ? flagWorld : destWorld)(WORLD[b.dataset.w]); });
  $('destsend').addEventListener('click', e => { if (e.target.closest('.dgo')) destSend(); });
  $('destzoom').addEventListener('click', e => { const b = e.target.closest('button'); if (b && dest) destZoom(b.dataset.z === 'in' ? 1.6 : 1 / 1.6); });
  const pick = $('destpick'), rowOf = e => e.target.closest('[data-go]');
  pick.addEventListener('click', e => {
    if (!dest || !dest.place) return;
    if (e.target.closest('.dx')) return closeDest(true);
    if (e.target.closest('.dcard')) { const s = rivalAt(dest.i, ME); closeDest(true); if (s && sideAlive(s)) inspect(rivalObj(s)); return; }
    if (e.target.closest('.dgo')) return placeSend(dest.k);
    const b = rowOf(e);
    if (!b) return;
    if (!TOUCH || b.dataset.off) return placeSend(b.dataset.go);
    dest.k = b.dataset.go; dest.chose = true; destUI();   // (phones: a tap picks it out and shows its way, Send sends it)
  });
  pick.addEventListener('pointerover', e => {      // computers: point at one to see its way
    const b = e.pointerType === 'mouse' && dest && dest.place && rowOf(e);
    if (!b || b.dataset.off || dest.k === b.dataset.go) return;
    dest.k = b.dataset.go; dest.chose = true; destUI();
  });
  $('destback').addEventListener('click', backHome);
  $('destredo').addEventListener('click', () => { const f = game.flights.find(q => q.n === watched && q.ship && q.trip && !q.done); if (f) openDest('ship', null, f); });
}
