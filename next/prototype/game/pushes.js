'use strict';
// ======================================================================
// pushes (left-click) and expeditions (vehicles launched from a station or port)
// ======================================================================
let pushId = 0, expeditionId = 0;
// people per click come from the country that will do the work
// the send-%: the one that came with the command being worked out (every screen the same), else this screen's slider
let cmdPct = null;
const pctNow = () => cmdPct ?? game.sendPct;
const sendFrom = (C, pct = pctNow()) => Math.floor((C ? freePeople(C) : 0) * pct / 100);

function startPush(tx, ty, pct = pctNow()) {
  const b = biome[idx(tx, ty)];
  if (b === OCEAN) return toast(`Can't expand into water. Build a port and launch a boat from it.`);
  if (b === WALL || b === VOID) return toast('Nothing to claim there: that is the edge of the world.');
  if (!frontier.size) return toast('Nowhere left to expand');
  const { country: src } = nearestCountryTo(tx, ty);
  if (!src) return;
  const n = sendFrom(src, pct);
  if (n < 1) return toast(`${src.short} doesn't have enough people. Wait for them to regrow.`);
  src.people -= n;
  game.pushes.push({ id: pushId++, country: src.id, tx, ty, budget: n, start: n, work: 0, mx: null, my: null, lx: null, ly: null });
}

// stop every advance of yours: the people not used up yet walk back home and count as free again
function haltPushes() {
  let back = 0;
  for (const p of game.pushes) {
    const c = liveCountry(p.country);
    if (!c || c.player !== PID || p.done) continue;
    if (p.budget > 0) { c.people += p.budget; back += p.budget; }
    p.budget = 0; p.done = true;
  }
  game.pushes = game.pushes.filter(p => !p.done);
  if (back > 0) toast(`Advance stopped: ${fmtNum(back)} people head back home`);
}
const myPushes = () => game.pushes.some(p => !p.done && liveCountry(p.country)?.player === ME);

function stepPush(p, dt) {
  const owner0 = liveCountry(p.country);           // follow merges
  if (!owner0) { p.done = true; return; }
  const cid = p.country = owner0.id;
  p.work += CFG.pushWorkPerSec(p.budget) * dt;
  const grassCost = CFG.tileCost.grass;
  if (p.work < 1) return;
  // The front: this country's frontier tiles within a band of the closest one to the target.
  // Inside the band, pick randomly (preferring tiles already hugged by territory),
  // so the border advances as a wide, slightly ragged front instead of a spike.
  let minD = Infinity;
  const mine = [], me1 = owner0.player + 1;
  for (const i of pfront) if (!owner[i]) pfront.delete(i);   // (stale: no one's now. Our own border tiles stay: they're where the other player pushes into us)
  for (const i of [...frontier, ...pfront]) {
    if (owner[i] === me1) continue;
    const x = i % W, y = (i / W) | 0;
    let on = 0, ours = false;
    for (const [dx, dy] of DIRS4) {
      const nx = x + dx, ny = y + dy;
      if (!inb(nx, ny)) continue;
      const n = idx(nx, ny);
      if (owner[n]) { on++; const c = liveCountry(countryOf[n]); if (c && c.id === cid) ours = true; }
    }
    if (!ours) continue;
    const d = Math.hypot(x - p.tx, y - p.ty);
    mine.push({ i, d, on });
    if (d < minD) minD = d;
  }
  const band = 4 + Math.sqrt(p.start) * 1.3;
  const cands = [];
  for (const m of mine) if (m.d <= minD + band) cands.push({ i: m.i, s: (m.d - minD) / band * 1.2 - m.on * 0.45 + pushRand() });
  cands.sort((a, b) => a.s - b.s);
  const cities = allCities(), fought = new Set(), guns = turretsNow(), slow = CFG.turret.slow;
  let guarded = 0;
  const took = [];
  p.hit = [];                                      // the front this step: what turrets in reach shoot at
  for (const c of cands) {
    if (owner[c.i] === me1) continue;             // (another player's land can be taken: that's war between you)
    if (truceAt(c.i, owner0.player)) continue;     // (but not the land of anyone you have a truce with)
    // inside a city's zone: its people stand in the way, and fall one for one with your troops until none are left
    const g = guardAt(c.i, cid + 1, cities);
    if (g) {
      guarded++;
      if (fought.has(g)) continue;
      fought.add(g);
      const foe = nationAt(g.i);
      if (foe) provoke(foe, owner0.player);
      const fell = fightCity(g, Math.min(p.budget, p.work), false);
      p.work -= fell; p.budget -= fell;
      p.hit.push(c.i);
      if (owner[c.i] && owner[c.i] !== me1) { p.vs = p.vs || []; if (!p.vs.includes(owner[c.i] - 1)) p.vs.push(owner[c.i] - 1); game.pwar[tkey('p' + owner0.player, 'p' + (owner[c.i] - 1))] = 1; }
      const cx = c.i % W + 0.5, cy = ((c.i / W) | 0) + 0.5;
      p.lx = cx; p.ly = cy;
      if (p.work < 1 || p.budget < 0.5) break;
      continue;
    }
    const cost = tileCost(c.i), work = cost / grassCost * (guns.length && underGuns(c.i, guns) ? slow : 1);
    if (cost > p.budget) continue;
    if (work > p.work) break;
    p.work -= work; p.budget -= cost;
    p.hit.push(c.i);
    if (owner[c.i] && owner[c.i] !== me1) { p.vs = p.vs || []; if (!p.vs.includes(owner[c.i] - 1)) p.vs.push(owner[c.i] - 1); game.pwar[tkey('p' + owner0.player, 'p' + (owner[c.i] - 1))] = 1; }
    claim(c.i, cid, true);
    took.push(c.i);
    if (p.work < 1) break;
  }
  // The marker (and its troop count) goes where the troops are taking land right now: the tile taken this step
  // nearest the middle of all of them. (It used to stay by the target, so a big push whose land near the target
  // ran out seemed stuck there while it was really advancing elsewhere.)
  if (took.length) {
    let ax = 0, ay = 0;
    for (const t of took) { ax += t % W; ay += (t / W) | 0; }
    ax /= took.length; ay /= took.length;
    let best = took[0], bd = Infinity;
    for (const t of took) { const d = (t % W - ax) ** 2 + (((t / W) | 0) - ay) ** 2; if (d < bd) { bd = d; best = t; } }
    p.lx = best % W + 0.5; p.ly = ((best / W) | 0) + 0.5;
  }
  const cheapest = cands.length ? Math.min(...cands.slice(0, 40).map(c => tileCost(c.i))) : Infinity;
  if (!cands.length || p.budget < 0.5 || (!guarded && p.budget < Math.max(cheapest, grassCost))) p.done = true;
}

// the tile just outside a country's border that's closest to a spot (falls back to its centre)
function borderTileOf(C, tx, ty) {
  let best = -1, bd = Infinity;
  for (const i of frontier) {
    const d = (i % W - tx) ** 2 + (((i / W) | 0) - ty) ** 2;
    if (d >= bd) continue;
    const x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of DIRS4) {
      const n = idx(x + dx, y + dy);
      if (inb(x + dx, y + dy) && owner[n] && liveCountry(countryOf[n]) === C) { best = i; bd = d; break; }
    }
  }
  return best >= 0 ? best : idx(Math.floor(C.lx), Math.floor(C.ly));
}
const KIT_RES = ['wood', 'stone', 'iron'];      // what an expedition takes along (never uranium)
// Supplies to get a colony started: the send-% of each stockpile, but at least the basic kit if home has it.
// `paying` is what the launch itself costs: the kit is worked out from what's left once that's paid.
function kitFor(C, paying = {}) {
  const kit = {};
  for (const r of KIT_RES) {
    const have = Math.max(0, C.res[r] - (paying[r] || 0));
    kit[r] = Math.floor(Math.min(have, Math.max(CFG.expeditionKit[r] || 0, have * pctNow() / 100)));
  }
  return kit;
}
function packKit(C) {
  const kit = kitFor(C);
  for (const r of KIT_RES) C.res[r] -= kit[r];
  return kit;
}
// A vehicle's crew: the send-% of the country's free people, but at least CFG.drive.minCrew when it has them,
// so a small country can still send a boat. 0 when fewer than 2 are free.
function crewFor(C) {
  const free = Math.floor(freePeople(C));
  return free < 2 ? 0 : Math.min(free, Math.max(sendFrom(C), CFG.drive.minCrew));
}
// Vehicles (Launch, on a station's or port's card): a truck rolls out of one of your stations, a boat out of one of
// your ports, with the send-% of the country's free people and a starter package. You drive it (see driveStep); where
// it settles it founds a colony with its own station or port, linked home the way the vehicle came (see arriveAs).
function launchVehicle(i, type, C, cost) {
  const n = crewFor(C);
  if (n < 2) return toast(`${C.short} has no free people to crew a ${type}: its ${Math.floor(C.people)} people are working its cabins and camps or out on a push. Wait for it to grow.`);
  let sx = i % W + 0.5, sy = ((i / W) | 0) + 0.5, a = 0;
  if (type === 'boat') {                           // a boat starts on the water beside its port, facing out to sea
    let best = -1, bd = Infinity;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const x = (i % W) + dx, y = ((i / W) | 0) + dy, d = dx * dx + dy * dy;
      if (d < bd && inb(x, y) && biome[idx(x, y)] === OCEAN) { bd = d; best = idx(x, y); }
    }
    if (best < 0) return toast('This port has no open water beside it');
    const bx = best % W + 0.5, by = ((best / W) | 0) + 0.5;
    a = Math.atan2(by - sy, bx - sx); sx = bx; sy = by;
  }
  for (const [r, k] of Object.entries(cost)) C.res[r] -= k;
  C.people -= n;
  const kit = packKit(C);
  const e = { id: ++expeditionId, player: C.player, x: sx, y: sy, tx: sx, ty: sy, n, kit, from: C.id, home: i, auto: false,
    kind: type, vx: 0, vy: 0, a, trail: [[sx, sy]] };
  game.expeditions.push(e);
  if (PID !== ME) return;                          // (another player's vehicle: they drive it from their screen)
  takeWheel(e);                                    // (its card opens, with the controls on it)
}
// The playtest bot's expedition: an autopilot trip in a straight line from the border nearest the target.
function launchExpedition(tx, ty) {
  const t = idx(tx, ty);
  if (owner[t] || !isLand(t) || aiOf[t]) return;
  const src = activeCountry() || nearestCountryTo(tx, ty).country;
  const tile = borderTileOf(src, tx, ty);
  const n = sendFrom(src);
  if (n < 2) return;
  src.people -= n;
  game.expeditions.push({ id: ++expeditionId, player: src.player, x: tile % W + 0.5, y: ((tile / W) | 0) + 0.5, tx: tx + 0.5, ty: ty + 0.5, n, kit: packKit(src), from: src.id, auto: true });
}
function takeWheel(e) {
  stopFollow(); cam.anim = null;
  if (e) game.flying = null;
  game.driving = e;
  if (e) { setTool(null); setAiming(false); cam.zoom = Math.max(cam.zoom, 9); inspect(e); }
}
// X: hop into the next expedition that's waiting for a driver
function nextVehicle() {
  const list = [...game.expeditions.filter(e => !e.auto && !e.done && (e.player ?? 0) === ME), ...game.flights.filter(f => !f.done && (f.player ?? 0) === ME)];
  if (!list.length) return toast(`No vehicle or rocket is out. ${say('Click', 'Tap')} a station or port to launch one.`);
  const next = list[(list.indexOf(game.flying || game.driving) + 1) % list.length];
  if (game.flights.includes(next)) takeRocket(next); else { game.flying = null; takeWheel(next); }
}
const canDriveOn = (e, x, y) => inb(Math.floor(x), Math.floor(y)) &&
  (e.kind === 'boat' ? biome[idx(Math.floor(x), Math.floor(y))] === OCEAN   // boats pass under bridges
    : isLand(idx(Math.floor(x), Math.floor(y))) || bridgeWide[idx(Math.floor(x), Math.floor(y))] > 0);

function stepExpedition(e, dt) {
  if (!e.auto) return driveStep(e, dt);
  const dx = e.tx - e.x, dy = e.ty - e.y, d = Math.hypot(dx, dy);
  const step = CFG.expeditionSpeed * dt;
  if (d <= step) { e.x = e.tx; e.y = e.ty; e.done = true; arrive(e); return; }
  e.x += dx / d * step; e.y += dy / d * step;
}
// One physics model for every vehicle: thrust along the heading, drag from what's underneath.
// A truck grips (no sideways slide) and crawls through desert and mountains; a boat drifts and turns wide.
function driveStep(e, dt) {
  const D = CFG.drive, V = D[e.kind], k = e.in || 0;   // its driver's keys (see feedSteer)
  const thr = k & IN.up ? 1 : k & IN.down ? -0.5 : 0;
  const turn = (k & IN.right ? 1 : 0) - (k & IN.left ? 1 : 0);
  e.a += turn * V.turn * dt;
  const hx = Math.cos(e.a), hy = Math.sin(e.a);
  const under = idx(Math.floor(e.x), Math.floor(e.y));
  const drag = e.kind === 'boat' ? V.drag : biome[under] === OCEAN ? V.drag.grass : V.drag[landKey(under)] || 3;   // a bridge drives like grass
  e.vx += (hx * thr * V.accel - e.vx * drag) * dt;
  e.vy += (hy * thr * V.accel - e.vy * drag) * dt;
  if (e.kind === 'truck') {                        // wheels: kill the sideways part of the motion quickly
    const f = e.vx * hx + e.vy * hy, k = Math.exp(-10 * dt);
    e.vx = f * hx + (e.vx - f * hx) * k; e.vy = f * hy + (e.vy - f * hy) * k;
  }
  const nx = e.x + e.vx * dt, ny = e.y + e.vy * dt;
  if (canDriveOn(e, nx, e.y)) e.x = nx; else e.vx = 0;      // blocked (coast, ice wall): slide along it
  if (canDriveOn(e, e.x, ny)) e.y = ny; else e.vy = 0;
  const last = e.trail[e.trail.length - 1];
  if (Math.hypot(e.x - last[0], e.y - last[1]) > 1.5) e.trail.push([e.x, e.y]);   // kept whole: it becomes the colony's route home
}
// where this expedition would settle right now: under a truck, or the nearest shore for a boat.
// { i, how: 'found' | 'take' | 'join' } or null when there's nowhere (deep water, a truce partner's land)
// 'take': enemy land (a nation's or another player's): the colony takes the land around it, but not their buildings
const enemyTile = (i, pid) => !!rivalAt(i, pid) && !truceAt(i, pid) && !building[i];
function settleSite(e) {
  const cx = Math.floor(e.x), cy = Math.floor(e.y), R = e.kind === 'boat' ? CFG.drive.landReach : 0;
  let best = null, bd = Infinity;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const x = cx + dx, y = cy + dy;
    if (!inb(x, y)) continue;
    const i = idx(x, y);
    const pid = e.player ?? 0, foe = !!rivalAt(i, pid);
    if (!isLand(i) || (foe && !enemyTile(i, pid))) continue;
    const d = dx * dx + dy * dy + (foe ? 50 : owner[i] ? 100 : 0);   // free land first, then enemy land; your own only if that's all there is
    if (d < bd) { bd = d; best = { i, how: foe ? 'take' : owner[i] ? 'join' : 'found' }; }
  }
  return best;
}
function settleExpedition(e) {
  const site = settleSite(e);
  if (!site) {
    const here = idx(Math.floor(e.x), Math.floor(e.y));
    return toast(truceAt(here, e.player ?? 0) ? `You have a truce with ${sideName(rivalAt(here, e.player ?? 0))}: break it first, or drive on` : building[here] && rivalAt(here, e.player ?? 0) ? 'Their building stands here: drive onto open ground' : 'Bring the boat alongside land first.');
  }
  e.tx = site.i % W + 0.5; e.ty = ((site.i / W) | 0) + 0.5;
  e.n = Math.floor(e.n);
  e.done = true;
  arrive(e);
  if (PID !== ME) return;
  if (game.driving === e) game.driving = null;
  const c = countryAt(site.i);
  if (c) game.active = c.id;
}

// an expedition that lands on free land founds a new country (a colony) with its own people and stockpile
// (worked out as the expedition's own player, whoever's screen or tick it lands on)
function arrive(e) { asPlayer(e.player ?? 0, () => arriveAs(e)); }
function arriveAs(e) {
  const cx = Math.floor(e.tx), cy = Math.floor(e.ty);
  const there = countryAt(idx(cx, cy));
  if (there && there.player === PID) {            // your territory got there first: they just join that country
    there.people += e.n;
    for (const r in e.kit) there.res[r] += e.kit[r];
    floatText(e.tx, e.ty, `${e.n} joined ${there.short}`, '#f2c14e');
    return;
  }
  const col = newCountry({ people: e.n, res: e.kit });
  if (e.home != null && e.trail && e.kind !== 'rocket') {   // remember the way the vehicle came, as tiles from home outwards
    const path = [];
    for (const [x, y] of [...e.trail, [e.x, e.y]]) {
      const t = idx(Math.floor(x), Math.floor(y));
      if (path[path.length - 1] !== t) path.push(t);
    }
    game.routes.push({ kind: e.kind, home: e.home, colony: col.id, path });
  }
  const r = CFG.outpostRadius;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (dx * dx + dy * dy > r * r + 1) continue;
    const x = cx + dx, y = cy + dy;
    if (!inb(x, y)) continue;
    const t = idx(x, y);
    if (enemyTile(t, PID)) { quietTake = true; claim(t, col.id, true); quietTake = false; }
    else claim(t, col.id);
  }
  // the settlers build their own station (truck) or port (boat) where they stopped, free, and its rail or shipping
  // lane runs back along the way the vehicle came to the one it left from: the colony's supply line home
  const type = e.kind === 'boat' ? 'port' : e.kind === 'rocket' ? 'pad' : 'station';
  const wantsDepot = (e.home != null || e.kind === 'rocket') && !!e.kind;
  let site = -1, depot = -1, linked = false;
  const findDepot = () => {                        // the free tile nearest where the vehicle stopped
    let pd = Infinity, at = -1;
    for (let dy = -r - 1; dy <= r + 1; dy++) for (let dx = -r - 1; dx <= r + 1; dx++) {
      const x = cx + dx, y = cy + dy;
      if (!inb(x, y) || canBuild(idx(x, y), type) || countryAt(idx(x, y)) !== liveCountry(col.id)) continue;
      if (type === 'pad' && site >= 0 && Math.hypot(x - site % W, y - ((site / W) | 0)) < 3.5) continue;   // (a pad is 4 tiles across: clear of the town)
      const d = Math.hypot(x + 0.5 - e.x, y + 0.5 - e.y);
      if (d < pd) { pd = d; at = idx(x, y); }
    }
    return at;
  };
  // a truck or boat: the station or port goes right where it stopped, and the town a few tiles on from it, so the two
  // don't sit on top of each other (on ahead of the way it came, so the line home doesn't run through the town)
  const early = wantsDepot && type !== 'pad' ? findDepot() : -1;
  if (early >= 0) {
    const ex = early % W, ey = (early / W) | 0;
    let fx = 0, fy = 0;
    const tr = e.trail || [];
    for (let k = tr.length - 1; k >= 0; k--) {
      const ddx = e.x - tr[k][0], ddy = e.y - tr[k][1], dd = Math.hypot(ddx, ddy);
      if (dd >= 3) { fx = ddx / dd; fy = ddy / dd; break; }
    }
    let best = Infinity;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const x = cx + dx, y = cy + dy;
      if (!inb(x, y)) continue;
      const t = idx(x, y);
      if (t === early || !owner[t] || countryOf[t] !== col.id || depositOf[t] >= 0 || building[t]) continue;
      const ox = x - ex, oy = y - ey, d = Math.hypot(ox, oy);
      if (d < 2.5) continue;
      const score = Math.abs(d - CFG.settleGap) - 0.6 * (ox * fx + oy * fy) / d;
      if (score < best) { best = score; site = t; }
    }
  }
  // otherwise the settlement goes on the landing spot, or the nearest clear tile if that's a deposit
  let sd = Infinity;
  if (site < 0) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = cx + dx, y = cy + dy, d = dx * dx + dy * dy;
    if (d >= sd || !inb(x, y)) continue;
    const t = idx(x, y);
    if (owner[t] && countryOf[t] === col.id && depositOf[t] < 0 && !building[t]) { site = t; sd = d; }
  }
  if (site >= 0) { placeBuilding(site, 'settlement'); popIn(site); }
  recomputeNetwork();
  if (wantsDepot) {
    depot = early >= 0 && !canBuild(early, type) && countryAt(early) === liveCountry(col.id) ? early : findDepot();
    if (depot >= 0) {
      placeBuilding(depot, type); popIn(depot);
      if (type === 'pad') {                        // a rocket colony: a shuttle flies between its pad and the one it left from
        if (e.home != null) {
          game.links.push({ kind: 'rocket', a: e.home, b: depot, path: [e.home, depot], t: 0, dir: 1 });
          // the pad it flew from goes back to supplying: to fly this rocket it had been switched to Launch, and left so,
          // none of its shuttles would ever leave (a new colony sat waiting for goods that never came)
          const hp = buildingAt(e.home);
          if (hp && hp.type === 'pad') hp.launch = false;
        }
        linked = e.home != null;
      } else {
        const plan = routePlan(depot, type);
        if (plan) { layLink(depot, type, plan); linked = true; }
      }
      recomputeBuildings();
    }
  }
  const live = liveCountry(col.id);
  if (live !== col) { toast(`The settlers joined ${live.full}`); return; }
  toast(`Founded ${col.full}!${linked ? ` ${type === 'port' ? 'Ships' : type === 'pad' ? 'Shuttle rockets' : 'Trains'} now run supplies home.` : ''}`);
}


// ======================================================================
// select + copy/paste (left-drag a box over solar panels or burners, press C to paste at the cursor)
// ======================================================================
const COPYABLE = { solar: true, burner: true };   // collectors and rigs belong to one deposit   // stations/ports aren't copied (they'd all try to link)
let blueprint = null;                              // { items: [{dx, dy, type}] } relative to the selection's centre

function finishSelection(ax, ay, bx, by) {
  const [x0, y0] = toWorld(Math.min(ax, bx), Math.min(ay, by));
  const [x1, y1] = toWorld(Math.max(ax, bx), Math.max(ay, by));
  const inBox = b => {
    const x = b.i % W + 0.5, y = ((b.i / W) | 0) + 0.5;
    return x >= x0 && x <= x1 && y >= y0 && y <= y1;
  };
  const sel = game.buildings.filter(b => inBox(b) && COPYABLE[b.type] && owner[b.i]);
  if (!sel.length) { clearSelection(); return toast('Nothing to copy in that box (solar panels and burners can be copied)'); }
  setTool(null);
  game.selection = sel.map(b => b.i);
  let mnx = Infinity, mny = Infinity, mxx = -Infinity, mxy = -Infinity;
  for (const b of sel) {
    const x = b.i % W, y = (b.i / W) | 0;
    mnx = Math.min(mnx, x); mxx = Math.max(mxx, x); mny = Math.min(mny, y); mxy = Math.max(mxy, y);
  }
  const cx = Math.floor((mnx + mxx) / 2), cy = Math.floor((mny + mxy) / 2);
  blueprint = { items: sel.map(b => ({ dx: b.i % W - cx, dy: ((b.i / W) | 0) - cy, type: b.type })) };
  const skipped = game.buildings.filter(b => inBox(b) && !COPYABLE[b.type]).length;
  toast(`Selected ${sel.length} building${sel.length > 1 ? 's' : ''}${skipped ? ` (${skipped} skipped)` : ''}. Move the mouse and press C to paste.`);
}

function clearSelection() { game.selection = []; blueprint = null; }

function pastePlan(tx, ty, items = blueprint.items) {
  const tiles = [];
  let cost = {}, fit = 0;
  for (const it of items) {
    const x = tx + it.dx, y = ty + it.dy;
    const ok = inb(x, y) && !canBuild(idx(x, y), it.type);
    tiles.push({ x, y, type: it.type, ok });
    if (ok) { fit++; cost = addCost(cost, totalCost(it.type, null, idx(x, y))); }
  }
  return { tiles, cost, fit };
}

function pasteAt(tx, ty, items) {
  if (!items || !items.length) return toast('Select some solar panels or burners first: hold left click and drag a box over them');
  const plan = pastePlan(tx, ty, items.filter(it => CFG.buildings[it.type]));
  const before = empireCap();
  let placed = 0, short = null;
  for (const o of plan.tiles) {
    if (!o.ok) continue;
    const C = countryAt(idx(o.x, o.y)), c = totalCost(o.type, null, idx(o.x, o.y)), miss = missingFor(c, C);
    if (miss) { short = miss; break; }
    for (const [r, n] of Object.entries(c)) C.res[r] -= n;
    placeBuilding(idx(o.x, o.y), o.type);
    placed++;
  }
  if (placed) recomputeBuildings();
  const blocked = plan.tiles.length - plan.fit;
  let msg = placed ? `Pasted ${placed} of ${plan.tiles.length}` : 'Nothing pasted';
  if (blocked) msg += ` · ${blocked} blocked (needs your own clear land)`;
  if (short) msg += ` · ran out of ${short}`;
  toast(msg);
  if (placed) {
    const gained = empireCap() - before;
    if (gained >= 1) floatText(tx + 0.5, ty - 1, `+${Math.round(gained)} capacity`, '#7bd389');
  }
}

