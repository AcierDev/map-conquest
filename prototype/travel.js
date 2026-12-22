'use strict';
/*
 * Sending trucks, boats and rockets: you pick where they go, and they find their own way there and settle.
 * The first half is the world's (every screen works it out alike): finding the way, moving along it, arriving. The second
 * half is this screen's only: the Transport menu, the flag you pick a destination with, and the dotted line of the way.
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
  tell(pid, `${L.why} now: your ${e.kind} goes on to the nearest free land.`);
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
  toast(`New destination: your ${e.kind} is there in ${mmss(wayLen(way))}`);
}
// enemy land was landed on: whoever holds it hears about it (`had`: how much each side held before)
function invadedNote(lost, by, kind, x, y) {
  for (const [pid, n] of lost) tell(pid, `You are being invaded! ${playerName(by)} landed a ${kind} and took ${n} tile${n === 1 ? '' : 's'} of your land.`, { alert: true, urgent: true, cat: 'attack', at: [x, y] });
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
function goAt(T, t) {
  const G = T.go, wa = WORLD_N[G.wa], wb = WORLD_N[T.to], p = clamp((t - T.t0) / T.dur, 0, 1), e = p * p * (3 - 2 * p);
  const [ax, ay] = gridToWorldAt(wa, G.a % W + 0.5, ((G.a / W) | 0) + 0.5, placeAt(wa, t)), [bx, by] = gridToWorldAt(wb, G.b % W + 0.5, ((G.b / W) | 0) + 0.5, placeAt(wb, t));
  const dx = bx - ax, dy = by - ay, k = 4 * e * (1 - e) * (wa === wb ? 0.16 : 0.12) * (dx < 0 ? 1 : -1);
  return [ax + dx * e - dy * k, ay + dy * e + dx * k];
}
function startGo(f, a, b, dur) {
  f.trip = { to: worldOf(b).num, t0: game.time, dur, go: { wa: worldOf(a).num, a, b } };
  f.landed = false; f.left = true; f.over = 0; f.h = 0; f.vh = 0; f.engine = false; f.orbit = false; f.trail = [];
}
// one step of a rocket on its way: nose first, burning; before it lands it turns round and burns to slow down
function stepGo(f, dt) {
  const T = f.trip, t = game.time, p = (t - T.t0) / T.dur;
  f.t += dt;
  if (p >= 1) return landGo(f);
  const [x, y] = goAt(T, t), [nx, ny] = goAt(T, t + dt), back = p > 0.86;
  f.x = x; f.y = y; f.vx = (nx - x) / dt; f.vy = (ny - y) / dt;   // (its speed is to where it is next, so it is drawn gliding there)
  f.burning = back ? p > 0.88 : p < 0.2;
  const [bx, by] = goAt(T, T.t0 + T.dur), nose = back ? Math.atan2(y - by, x - bx) : Math.atan2(f.vy, f.vx);
  const turn = Math.atan2(Math.sin(nose - f.a), Math.cos(nose - f.a)), most = CFG.rocket.flight.turn * dt;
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
    if (to >= 0) { tell(pid, `${L.why} now: ${vName(f)} lands on the nearest free land instead.`); return startGo(f, b, to, 4); }
    const back = f.pad != null && owner[f.pad] === pid + 1 ? f.pad : (game.buildings.find(q => q.type === 'settlement' && owner[q.i] === pid + 1) || {}).i;
    if (back == null) return endFlight(f);
    tell(pid, `${L.why}, and there is no free land close by: ${vName(f)} flies home.`, { alert: true, cat: 'space' });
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
  tell(f.player ?? 0, `${vName(f)} is back home. Rockets fly by themselves now: pick a destination on a launch pad's card.`);
  endFlight(f);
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
  toast(`This pad joined the shuttle route ${end === L.a ? 'to' : 'from'} ${F ? F.short : 'your other country'}: ${n} shuttles fly it now`, { good: true, at: tileCenter(i) });
}
// every shuttle between the countries of pads a and b, whichever pads they use
function padsShuttles(a, b) {
  const A = countryAt(a), B = countryAt(b);
  return game.links.filter(L => L.kind === 'rocket' && countryAt(L.a) === A && countryAt(L.b) === B);
}

// ======================================================================
// this screen only: the Transport menu, picking a destination, the dotted way
// ======================================================================
const RIDES = {
  truck: { from: 'station', sub: 'Over land and bridges', where: 'a train station' },
  boat: { from: 'port', sub: 'To any coast', where: 'a harbor' },
  rocket: { from: 'pad', sub: 'To another world, or across Earth', where: 'a launch pad' }
};
const FLAG_COL = { found: '#7fe0a0', take: '#ffab5c', join: '#6aa8ff', no: '#99a1af' };
let dest = null;                                   // choosing a destination: { kind, src: [tiles], id, F, w, spot, shade }
let watched = null;                                // the rocket whose flight the view is showing (its number)
const travelT = () => performance.now() / 1000, calm = matchMedia('(prefers-reduced-motion: reduce)');

// ---------- the Transport menu ----------
let rideOpen = false;
// the stations, ports or pads that could send one now, and if none, why not
function ridesFrom(kind) {
  const type = RIDES[kind].from, all = game.buildings.filter(b => b.type === type && owner[b.i] === ME + 1);
  if (!isUnlocked(type, ME)) return { list: [], why: `Locked: ${RIDES[kind].where} comes first` };
  if (!all.length) return { list: [], why: `Build ${RIDES[kind].where} first` };
  if (kind === 'rocket') {
    const fuel = all.filter(b => makesFuel(worldOf(b.i))), list = fuel.filter(b => canFly(b) && crewFor(countryAt(b.i), 'rocket') >= 2);
    if (list.length) return { list };
    const free = fuel.filter(b => !ferrying(b) && !b.paused), best = free.reduce((m, b) => Math.max(m, b.rocket ? b.rocket.fuel : 0), 0);
    return { list, why: !free.length ? 'Your pads are all supplying colonies. Set one to New rockets on its card' : free.some(canFly) ? 'No free people to crew it' : `Fuelling: ${Math.floor(best / CFG.rocket.tank * 100)}%` };
  }
  const crewed = all.filter(b => countryAt(b.i) && crewFor(countryAt(b.i), kind) >= 2), list = crewed.filter(b => !missingFor(costAt(kind, b.i), countryAt(b.i)));
  if (list.length) return { list };
  const C = crewed[0] && countryAt(crewed[0].i);
  return { list, why: C ? `Not enough ${missingFor(costAt(kind, crewed[0].i), C)} yet` : 'No free people to crew it' };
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
  const w = worldAt(activeCountry() ? idx(Math.floor(activeCountry().lx), Math.floor(activeCountry().ly)) : 0);
  const html = '<h3>Send a vehicle</h3>' + Object.keys(RIDES).map(k => {
    const { why } = ridesFrom(k), cost = k === 'rocket' ? '' : Object.entries(forWorld(CFG.buildings[k].cost, w)).filter(([, n]) => n > 0).map(([r, n]) => `<em>${SVG[RES_ICON[r]] || ''}${n}</em>`).join('');
    return `<button type="button" class="ride" data-ride="${k}"${why ? ' data-off="1"' : ''}>${ridePic(k)}<span><b>${CFG.buildings[k] ? CFG.buildings[k].name : 'Rocket'}</b><small class="${why ? 'why' : ''}">${why || RIDES[k].sub}</small>${why || !cost ? '' : `<span class="rcost">${cost}</span>`}</span></button>`;
  }).join('');
  setHudHTML($('rides'), html);
}
// ---------- picking ----------
// kind: truck, boat or rocket. from: the building whose card it was pressed on (else the one that gets there soonest).
// e: a truck or boat on its way, to be given another destination
function openDest(kind, from = null, e = null) {
  if (game.over || game.lobby || game.flying) return;
  const src = e ? [] : from ? [from.i] : ridesFrom(kind).list.map(b => b.i);
  if (!e && !src.length) return toast(ridesFrom(kind).why);
  toggleRides(false); setTool(null); if (game.aiming) setAiming(false); clearSelection(); inspect(null);
  if (menuOpen) toggleBuildMenu(false);
  if (techOpen) toggleTechTree(false);
  if (logOpen) toggleLog(false);
  watched = null; camRide = null;
  dest = { kind, src, id: e ? e.id : null, F: null, w: null, spot: null, shade: null, key: '' };
  if (kind === 'rocket') {
    dest.back = { x: cam.x, y: cam.y, zoom: cam.zoom, follow: cam.follow, offX: cam.offX, offY: cam.offY };
    destSpace();
  } else {
    const w = e ? worldXY(e.x, e.y) : worldOf(src[0]), here = e ? [e.x, e.y] : tileCenter(src[0]);
    dest.w = w;
    dest.starts = new Map();                       // where each sets out: the tile it stands on, or the water by its port -> its building
    for (const i of e ? [-1] : src.filter(i => worldOf(i) === w)) {
      const [x, y] = i < 0 ? here : tileCenter(i), s = openNear(kind, x, y, ME, i < 0 ? 8 : kind === 'boat' ? 2 : 1);
      if (s >= 0 && !dest.starts.has(s)) dest.starts.set(s, i);
    }
    dest.F = new WayFlood(kind, w, [...dest.starts.keys()], ME, true);
    if (w === HOME) { if (cam.follow) stopFollow(); if (cam.zoom > 6 || cam.zoom < 1.5 || Math.hypot(cam.x - here[0], cam.y - here[1]) * cam.zoom > Math.max(cw, ch) * 0.6) flyCam(here[0], here[1], clamp(cam.zoom, 2.5, 5)); }
    else if (cam.follow !== w.key || cam.zoom > 6) { followBody(w.key, { zoom: 4, quiet: true }); cam.offX = here[0] - w.gx; cam.offY = here[1] - w.gy; applyFollow(); }
  }
  document.body.classList.add('picking-dest');
  destUI();
}
function closeDest(back) {
  if (!dest) return;
  const b = back && dest.back;
  dest = null;
  document.body.classList.remove('picking-dest');
  if (b) {                                         // (called off: the view goes back to where it was)
    if (b.follow && LOCK[b.follow]) { followBody(b.follow, { zoom: b.zoom, quiet: true }); cam.offX = b.offX; cam.offY = b.offY; applyFollow(); }
    else { stopFollow(); flyCam(b.x, b.y, b.zoom); }
  }
  destUI();
}
// a rocket, first: Earth and the Moon from far out
function destSpace() { stopFollow(); setCamRot(0); savedView = null; mapStage = 0; const z = orbitZoom() * 0.9; flyCam(DISK.cx, DISK.cy + 30 / z, z); }
// ...then the world picked, closer
function destWorld(w, x, y) {
  const why = w !== HOME && worldLocked(w, ME);
  if (why) return toast(why);
  dest.w = w; dest.spot = null; dest.key = '';
  if (w === HOME) { if (cam.follow) stopFollow(); const z = x == null ? fitZoom() * 0.92 : EARTH_NEAR; flyCam(x ?? DISK.cx, y ?? DISK.cy, z); }
  else followBody(w.key, { quiet: true, zoom: Math.min(cw * 0.94, ch - 300) / (w.r * 2.06) });
  destUI();
}
const EARTH_NEAR = 3.4, EARTH_COARSE = 1.7;        // your world is big: further out than this, a click closes in first
const destCoarse = () => !!dest && dest.kind === 'rocket' && dest.w === HOME && cam.zoom < EARTH_COARSE;
function destZoom(f) {
  const z = clamp(cam.zoom * f, CFG.zoomMin, 24);
  if (cam.follow) { cam.zoom = z; applyFollow(); } else flyCam(cam.x, cam.y, z, 0.25);
}
// What a click at grid point (x, y) would mean: { how, i, secs, src, title, note } (how 'no': it can't go there, title says why)
function destJudge(x, y) {
  const i = inb(Math.floor(x), Math.floor(y)) ? idx(Math.floor(x), Math.floor(y)) : -1, no = (title, note = '') => ({ how: 'no', i, x, y, title, note });
  if (i < 0) return no('The edge of the world', 'Pick a spot further in');
  const kind = dest.kind, word = { found: `Free land: a new colony${kind === 'rocket' ? ` on ${theName(dest.w)}` : ''}`, join: 'Your land: the crew joins it' };
  const good = (t, L, secs, src) => ({ how: L.how, i: t, x: t % W + 0.5, y: ((t / W) | 0) + 0.5, secs, src, title: L.how === 'take' ? `Invades ${sideName(rivalAt(t, ME))}: takes the land there` : word[L.how], note: L.how === 'take' ? 'They will be told' : '' });
  if (worldOf(i) !== dest.w) return no('The edge of the world', 'Pick a spot further in');
  if (kind === 'rocket') {
    const L = landingAt(i, ME);
    if (!L.how) return no(L.why, L.note);
    let src = -1, secs = Infinity;
    for (const p of dest.src) { const s = rocketSecs(worldOf(p), dest.w); if (s < secs) { secs = s; src = p; } }
    return good(i, L, secs, src);
  }
  const F = dest.F, boat = kind === 'boat';
  // the best place to stop for tile t: [seconds, the stop]
  const reach = t => { let s = Infinity, at = -1; for (const q of stopsFor(kind, t)) { const v = F.secs(q); if (v < s) { s = v; at = q; } } return [s, at]; };
  let t = i, L = landingAt(i, ME), [secs, stop] = isLand(i) ? reach(i) : [Infinity, -1];
  if (L.why && isLand(i)) return no(L.why, L.note);
  if (!L.how || secs === Infinity) {               // only a finger's width of help, else the flag goes grey
    let bd = 9.5;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const d = dx * dx + dy * dy, X = Math.floor(x) + dx, Y = Math.floor(y) + dy;
      if (d >= bd || !inb(X, Y)) continue;
      const q = idx(X, Y);
      if (worldOf(q) !== dest.w || !isLand(q)) continue;
      const M = landingAt(q, ME), [s, at] = M.how ? reach(q) : [Infinity, -1];
      if (s < Infinity) { bd = d; t = q; L = M; secs = s; stop = at; }
    }
    if (secs === Infinity) {
      if (!F.done) return no('Looking for a way…');
      if (!boat) return isLand(i) ? no('No way there by land', 'Send a boat instead') : biome[i] === OCEAN ? no('Water', 'A truck can\'t cross it. Send a boat') : no(L.why, L.note);
      if (biome[i] === OCEAN) return no('Open water', 'Pick a coast');
      return stopsFor('boat', i).length ? no('No way there by sea', 'Pick another coast') : isLand(i) ? no('Not on a coast', 'A boat can only land where land meets the sea') : no(L.why, L.note);
    }
  }
  const tiles = F.tiles(stop), src = dest.starts.get(tiles[0]) ?? -1;
  return { ...good(t, L, secs, src), stop, tiles };
}
// the dotted way to the spot: worked out once for each spot
function destWay(S) {
  if (S.way || S.how === 'no') return S.way;
  if (dest.kind === 'rocket') return null;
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
  if (btn === 2) { if (!TOUCH) closeDest(true); return; }
  if (btn !== 0) return;
  if (dest.kind === 'rocket' && !dest.w) {
    const [wx, wy] = toWorldRaw(sx, sy), b = bodyUnder(wx, wy), w = b && WORLD[b.id];
    if (w && w !== HOME) return destWorld(w);
    if (Math.hypot(wx - DISK.cx, wy - DISK.cy) <= Math.max(DISK.R, 30 / cam.zoom)) return destWorld(HOME, wx, wy);
    return toast(`${say('Click', 'Tap')} a world to land on`);
  }
  if (destCoarse()) { const p = destPoint(sx, sy); if (p) flyCam(p[0], p[1], EARTH_NEAR); dest.spot = null; return; }
  dest.key = ''; destSet(sx, sy);
  if (!TOUCH) destSend(); else destUI();
}
function destSend() {
  const S = dest && dest.spot;
  if (!S) return;
  if (S.how === 'no') return toast(`${S.title}${S.note ? '. ' + S.note : ''}`);
  const { kind, id, w } = dest;
  if (id != null) act({ t: 'reroute', id, to: S.i });
  else if (kind === 'rocket') act({ t: 'rocket', i: S.src, to: S.i });
  else act({ t: 'send', i: S.src, type: kind, to: S.i });
  const from = S.src;
  closeDest();
  if (kind !== 'rocket') return;
  // the view shows the whole flight: both ends on Earth, the Moon going round it, or all the planets
  const a = worldOf(from);
  watched = 'next';                                // (its number, once it has lifted off: see launchRocket)
  if (a === w && w === HOME) {
    const [x, y] = tileCenter(from), L = Math.hypot(S.x - x, S.y - y);
    flyCam((x + S.x) / 2, (y + S.y) / 2, clamp(Math.min(cw, ch) * 0.55 / (L + 30), fitZoom() * 0.9, 6));
  } else if (a === w) followBody(w.key, { quiet: true, zoom: Math.min(cw * 0.94, ch - 300) / (w.r * 2.06) });
  else if (nearby(a, w) && planetOf(a) === HOME) { stopFollow(); const z = orbitZoom() * 0.9; flyCam(DISK.cx, DISK.cy + 30 / z, z); }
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

// ---------- the words and buttons round the map ----------
let destShown = '';
function destUI() {
  const ban = $('destban'), worlds = $('destworlds'), zoom = $('destzoom'), send = $('destsend'), back = $('destback'), hint = $('desthint');
  const r = !!dest && dest.kind === 'rocket', S = dest && dest.spot;
  ban.hidden = !dest;
  zoom.hidden = !(r && dest.w);
  send.hidden = !(dest && TOUCH && S);
  worlds.hidden = !r || !send.hidden;
  if (hint.hidden !== !(dest && !TOUCH && S && mouse.in && !mouse.dragged)) hint.hidden = !hint.hidden;
  const f = typeof watched === 'number' ? game.flights.find(q => q.n === watched && !q.done) : null;
  if (typeof watched === 'number' && !f) watched = null;
  back.hidden = !!dest || !f;
  if (f) { const C = activeCountry(); setHudText(back, `Back to ${C ? C.short : 'your country'}`); }
  if (!dest) { destShown = ''; return; }
  const c = say('Click', 'Tap'), k = dest.kind;
  const t = r ? (!dest.w ? 'Where should the rocket go?' : destCoarse() ? `${c} the part of Earth to land in` : 'Where should it land?') : `Where should the ${k} go?`;
  const s = r ? (!dest.w ? `${c} the Moon, Earth or a world below. It flies and lands by itself` : destCoarse() ? 'The view closes in, then you pick the exact spot' : `${c} the exact spot. ${say('Scroll', 'Pinch')} to zoom, drag to move`)
    : k === 'boat' ? `${c} a coast. The flag turns grey where a boat can't land` : `${c} any bright land. The flag turns grey where a truck can't go`;
  setHudText($('destban-t'), t); setHudText($('destban-s'), s);
  if (r) {
    const from = dest.src.map(worldOf), all = [HOME, ...AWAY];
    setHudHTML(worlds, all.map(w => {
      const why = w !== HOME && worldLocked(w, ME, true), secs = Math.min(...from.map(a => rocketSecs(a, w)));
      return `<button type="button" data-w="${w.key}" class="${why ? 'lock' : ''}${dest.w === w ? ' on' : ''}"><i>${w.icon}</i><b>${w === HOME ? 'Earth' : w.name}</b><small>${why ? '🔒 ' + why : mmss(secs)}</small></button>`;
    }).join(''));
  }
  if (!S) return;
  const words = `<b>${esc(S.title)}</b>${S.how === 'no' ? '' : `<span class="t">Arrives in ${mmss(S.secs)}</span>`}${S.note ? `<span class="n">${esc(S.note)}</span>` : ''}`;
  if (!TOUCH) { hint.className = S.how; setHudHTML(hint, words); }
  else { send.className = 'panel ' + S.how; setHudHTML(send, `${words}<button type="button" class="dgo"${S.how === 'no' ? ' disabled' : ''}>${S.how === 'no' ? 'Can\'t go here' : dest.id != null ? 'Go here instead' : `Send the ${k}`}</button>`); }
}
// ---------- drawing ----------
// The dotted line of a way, its dots drifting the way the vehicle goes. pts: points on the screen
function wayDots(pts, col = '#fff') {
  if (pts.length < 2) return;
  ctx.beginPath(); pts.forEach((p, k) => k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.setLineDash([0.1, 11]); ctx.lineDashOffset = calm.matches ? 0 : -travelT() * 14 % 11.1;
  ctx.lineWidth = 7.5; ctx.strokeStyle = 'rgba(12,24,44,0.75)'; ctx.stroke(); ctx.lineWidth = 4.6; ctx.strokeStyle = col; ctx.stroke();
  ctx.setLineDash([]); ctx.lineDashOffset = 0; ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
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
// the parts a truck or boat can't get to, darker
function destShade() {
  const F = dest.F, B = F.box, c = document.createElement('canvas');
  c.width = B.w; c.height = B.h;
  const g = c.getContext('2d'), d = g.createImageData(B.w, B.h), px = new Uint32Array(d.data.buffer), R = CFG.drive.landReach, boat = dest.kind === 'boat';
  const dark = 0x7d1e0e08;                         // (a dark blue, half see-through; the bytes run alpha, blue, green, red)
  for (let k = 0; k < px.length; k++) if (isLand(F.i(k)) && (boat || F.cost[k] === WAY_FAR)) px[k] = dark;
  if (boat) for (let k = 0; k < px.length; k++) {  // (a boat: every coast it can reach stays bright)
    if (F.cost[k] === WAY_FAR) continue;
    const x = k % B.w, y = (k / B.w) | 0;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (x + dx >= 0 && y + dy >= 0 && x + dx < B.w && y + dy < B.h) px[(y + dy) * B.w + x + dx] = 0;
  }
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
  if (dest.F && !dest.F.done) dest.F.run(null, 7);   // (a big map: a slice of the flood each frame)
  if (dest.F && dest.F.done && !dest.shade) dest.shade = destShade();
  if (dest.shade) {
    const B = dest.F.box, w = dest.w, at = (x, y) => toScreenRaw(...worldToSpace(w, x, y)), [ox, oy] = at(B.x0, B.y0), [ux, uy] = at(B.x0 + B.w, B.y0), [vx, vy] = at(B.x0, B.y0 + B.h);
    ctx.save(); ctx.imageSmoothingEnabled = false;
    ctx.transform((ux - ox) / B.w, (uy - oy) / B.w, (vx - ox) / B.h, (vy - oy) / B.h, ox, oy);
    ctx.drawImage(dest.shade, 0, 0); ctx.restore();
  }
  if (dest.kind === 'rocket' && !dest.w) {         // worlds asking to be clicked
    for (const w of [HOME, ...NEAR]) {
      if (w !== HOME && worldLocked(w, ME, true)) continue;
      const [x, y] = toScreenRaw(...(w === HOME ? [DISK.cx, DISK.cy] : worldToSpace(w, w.gx, w.gy))), r = Math.max(w.r * z, 14), p = calm.matches ? 0.4 : travelT() * 0.6 % 1;
      for (const u of [p, (p + 0.5) % 1]) { ctx.globalAlpha = 1 - u; ctx.beginPath(); ctx.arc(x, y, r + 5 + u * 22, 0, Math.PI * 2); ctx.lineWidth = 3; ctx.strokeStyle = '#7fe0a0'; ctx.stroke(); }
      ctx.globalAlpha = 1;
      pill(x, y - r - 40, `${w === HOME ? 'Earth' : w.name} · ${mmss(Math.min(...dest.src.map(i => rocketSecs(worldOf(i), w))))}`, { border: '#7fe0a0' });
    }
    canvas.style.cursor = 'pointer';
    return;
  }
  canvas.style.cursor = 'pointer';
  if (dest.kind === 'rocket') for (const i of dest.src) if (worldOf(i) === dest.w && z < 4) { const [x, y] = tileOnScreen(i); pill(x, y - 20, dest.src.length > 1 ? 'A launch pad' : 'Your launch pad', { border: '#6aa8ff', size: 11 }); }
  if (destCoarse()) {
    if (!TOUCH) dest.spot = null;
    if (!TOUCH && mouse.in && !cam.anim) {         // what the view will close in on
      const w = cw * z / EARTH_NEAR, h = ch * z / EARTH_NEAR;
      ctx.beginPath(); ctx.roundRect(mouse.x - w / 2, mouse.y - h / 2, w, h, 8); ctx.fillStyle = 'rgba(127,224,160,0.16)'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#7fe0a0'; ctx.stroke();
    }
    return;
  }
  if (!TOUCH) { if (mouse.in && !mouse.dragged && !cam.anim) destSet(mouse.x, mouse.y); else if (!mouse.in) dest.spot = null; }
  const S = dest.spot;
  if (!S) return;
  const [sx, sy] = toScreenRaw(...worldToSpace(dest.w, S.x, S.y));
  if (S.how !== 'no') {
    if (S.way) wayDots(S.way.map(p => toScreenRaw(...worldToSpace(dest.w, p[0], p[1]))));
    else if (S.src >= 0) {                         // a rocket: the curve it will fly, as the worlds stand now
      const T = { to: dest.w.num, t0: 0, dur: 1, go: { wa: worldOf(S.src).num, a: S.src, b: S.i } };
      wayDots(goCurve(T, 0, 1, () => game.time));
    }
  }
  destFlag(sx, sy, S.how);
  const hint = $('desthint');
  if (!TOUCH && !hint.hidden) {
    const w = hint.offsetWidth, h = hint.offsetHeight, x = sx + 34 + w > cw - 10 ? sx - w - 28 : sx + 34;
    hint.style.transform = `translate(${Math.round(clamp(x, 8, cw - w - 8))}px, ${Math.round(clamp(sy - h / 2 - 14, 130, ch - h - 80))}px)`;
  }
}
// points of the curve of flight T from share p0 to p1 of the way, on the screen, with both worlds standing where they are at `when`
function goCurve(T, p0, p1, when) {
  const out = [], G = T.go;
  const wa = WORLD_N[G.wa], wb = WORLD_N[T.to], t = when(), A = gridToWorldAt(wa, G.a % W + 0.5, ((G.a / W) | 0) + 0.5, placeAt(wa, t)), B = gridToWorldAt(wb, G.b % W + 0.5, ((G.b / W) | 0) + 0.5, placeAt(wb, t));
  const dx = B[0] - A[0], dy = B[1] - A[1], q = (wa === wb ? 0.16 : 0.12) * (dx < 0 ? 1 : -1);
  for (let n = 0; n <= 48; n++) {
    const p = lerp(p0, p1, n / 48), e = p * p * (3 - 2 * p), k = 4 * e * (1 - e) * q;
    out.push(toScreenRaw(A[0] + dx * e - dy * k, A[1] + dy * e + dx * k));
  }
  return out;
}
// a rocket on its way: the dots ahead of it and the flag where it lands
function drawGo(f, z) {
  const T = f.trip, mine = (f.player ?? 0) === ME, p = clamp((game.time - T.t0) / T.dur, 0, 1);
  if (!mine) return;                               // (another player's: you see the rocket, not where it is going)
  const pts = goCurve(T, p, 1, () => game.time);
  wayDots(pts);
  const [sx, sy] = pts[pts.length - 1], L = landingAt(T.go.b, ME), how = L.how || 'no';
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
    const b = e.target.closest('[data-ride]');
    if (!b) return;
    if (b.dataset.off) return toast(ridesFrom(b.dataset.ride).why || 'Not yet');
    openDest(b.dataset.ride);
  });
  document.addEventListener('pointerdown', e => { if (rideOpen && !e.target.closest('#rides, #tbar')) toggleRides(false); }, true);
  $('destban-x').addEventListener('click', () => closeDest(true));
  $('destworlds').addEventListener('click', e => { const b = e.target.closest('[data-w]'); if (b && dest) destWorld(b.dataset.w === HOME.key ? HOME : WORLD[b.dataset.w]); });
  $('destsend').addEventListener('click', e => { if (e.target.closest('.dgo')) destSend(); });
  $('destzoom').addEventListener('click', e => { const b = e.target.closest('button'); if (b && dest) destZoom(b.dataset.z === 'in' ? 1.6 : 1 / 1.6); });
  $('destback').addEventListener('click', backHome);
}
