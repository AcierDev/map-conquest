'use strict';
// ---------- pipes: a country's ice drills join up into pipe networks that carry the fuel to its launch pads ----------
// Each network is a tree, grown the way you'd lay it: start at a launch pad, then over and over join the drill or pad
// nearest to the pipe already laid onto it (straight, or with one bend), if that's within the drill's `reach` tiles.
// So a block of drills merges into one trunk to the pad, and another pad close by gets a branch of the same network.
// What's still out of reach starts a network of its own from its own pad; drills with no pad in reach wait.
// This only reads the buildings and who owns the land, in a fixed order, so every player gets the same networks.
let pipes = [], pipeNets = [], pipesDirty = true;
const pipeEdge = new Map();                       // a drill's or pad's tile -> its piece of the network
function buildPipes() {
  pipes = []; pipeNets = []; pipeEdge.clear();
  const reach = CFG.buildings.drill.reach, byC = new Map();
  for (const b of game.buildings) {
    if ((b.type !== 'drill' && b.type !== 'pad') || !owner[b.i]) continue;
    const C = countryAt(b.i);
    if (!C) continue;
    if (!byC.has(C)) byC.set(C, []);
    byC.get(C).push({ b, x: b.i % W, y: (b.i / W) | 0, pad: b.type === 'pad', d: Infinity, px: 0, py: 0, to: null, done: false });
  }
  for (const [C, nodes] of byC) {
    // lay a straight piece of pipe, and let every node not yet joined see if it's now its nearest bit of pipe
    const lay = (x0, y0, x1, y1, e) => {
      const ax = Math.min(x0, x1), bx = Math.max(x0, x1), ay = Math.min(y0, y1), by = Math.max(y0, y1);
      for (const n of nodes) {
        if (n.done) continue;
        const qx = clamp(n.x, ax, bx), qy = clamp(n.y, ay, by), d = Math.abs(n.x - qx) + Math.abs(n.y - qy);
        if (d < n.d) { n.d = d; n.px = qx; n.py = qy; n.to = e; }
      }
    };
    for (;;) {
      let best = null;
      for (const n of nodes) if (!n.done && n.d <= reach && (!best || n.d < best.d)) best = n;
      let e;
      if (best) {                                  // join it to the network: across, then along, onto the pipe
        const up = best.to, pts = [[best.x, best.y], [best.px, best.y], [best.px, best.py]]
          .filter((q, k, a) => k === 0 || q[0] !== a[k - 1][0] || q[1] !== a[k - 1][1]);
        e = { net: up.net, b: best.b, pts, up, kids: [], n: 0, q: 0 };
        up.kids.push(e);
      } else {                                     // nothing in reach: a pad left over starts a new network
        best = nodes.find(n => !n.done && n.pad);
        if (!best) break;
        const net = { c: C, pads: [], drills: [], edges: [], flow: 0 };
        pipeNets.push(net);
        e = { net, b: best.b, pts: [[best.x, best.y]], up: null, kids: [], n: 0, q: 0 };
      }
      best.done = true;
      e.at = [0];
      for (let k = 1; k < e.pts.length; k++) e.at.push(e.at[k - 1] + Math.abs(e.pts[k][0] - e.pts[k - 1][0]) + Math.abs(e.pts[k][1] - e.pts[k - 1][1]));
      e.len = e.at[e.at.length - 1];
      e.net.edges.push(e); (best.pad ? e.net.pads : e.net.drills).push(best.b);
      pipeEdge.set(best.b.i, e);
      if (e.len) pipes.push(e);
      if (e.pts.length === 1) lay(best.x, best.y, best.x, best.y, e);
      for (let k = 1; k < e.pts.length; k++) lay(e.pts[k - 1][0], e.pts[k - 1][1], e.pts[k][0], e.pts[k][1], e);
    }
  }
  // how many drills feed through each piece (a piece is laid after the one it joins, so count back from the end)
  for (const net of pipeNets) for (let k = net.edges.length - 1; k >= 0; k--) {
    const e = net.edges[k];
    e.n += e.b.type === 'drill' ? 1 : 0;
    if (e.up) e.up.n += e.n;
  }
  // and so a field of drills looks like one even lattice, not a comb: each drill is also piped to its next neighbour
  // on its network to the right and below (within 6 tiles, at most 2 off the line). Only for the look: the fuel takes
  // the tree above.
  for (const net of pipeNets) {
    const ds = net.drills.map(b => [b.i % W, (b.i / W) | 0]);
    for (const [ax, ay] of ds) for (const across of [true, false]) {
      let bb = null, bd = Infinity;
      for (const [bx, by] of ds) {
        const along = across ? bx - ax : by - ay, off = Math.abs(across ? by - ay : bx - ax);
        if (along <= 0 || along > 6 || off > 2 || along + off >= bd) continue;
        bd = along + off; bb = [bx, by];
      }
      if (!bb) continue;
      const pts = [[ax, ay], across ? [bb[0], ay] : [ax, bb[1]], bb].filter((q, k, a) => k === 0 || q[0] !== a[k - 1][0] || q[1] !== a[k - 1][1]);
      const at = [0];
      for (let k = 1; k < pts.length; k++) at.push(at[k - 1] + Math.abs(pts[k][0] - pts[k - 1][0]) + Math.abs(pts[k][1] - pts[k - 1][1]));
      pipes.push({ net, pts, at, len: at[at.length - 1], up: null, kids: [], n: 1, q: 0, link: true });
    }
  }
  pipesDirty = false;
}
const pipeNetOf = i => { if (pipesDirty) buildPipes(); const e = pipeEdge.get(i); return e ? e.net : null; };
// what one drill is pumping right now: its share of its network's flow
const drillRate = i => { const net = pipeNetOf(i); return net && net.drills.length ? net.flow / net.drills.length : 0; };
// Cryogenic pipes: a frosted pale-blue line in a dark casing, thicker the more drills feed through it, with frosty
// collars where pipes meet. The icy fuel rides along it as glowing blue drops, from the drills to the pads filling.
function drawPipes(z) {
  if (pipesDirty) buildPipes();
  if (!pipes.length || z < 0.6) return;
  // which way the fuel goes along each piece: what its drills pump, less what its pads take (>0: towards the pad end)
  for (const net of pipeNets) {
    const per = net.drills.length ? net.flow / net.drills.length : 0;
    for (let k = net.edges.length - 1; k >= 0; k--) { const e = net.edges[k]; e.q = e.b.type === 'drill' ? per : -(e.b.useFuel || 0); }
    for (let k = net.edges.length - 1; k >= 0; k--) { const e = net.edges[k]; for (const c of e.kids) e.q += c.q; }
  }
  const wOf = e => Math.max(1.4, z * (0.22 + 0.06 * Math.min(4, Math.sqrt(e.n))));
  const path = e => { ctx.beginPath(); e.pts.forEach((q, k) => { const [sx, sy] = toScreen(q[0] + 0.5, q[1] + 0.5); k ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); }); };
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const pass of [0, 1, 2]) {                 // dark casing, the frosted pipe, a cold shine down its middle
    for (const e of pipes) {
      const w = wOf(e);
      path(e);
      ctx.strokeStyle = pass === 0 ? 'rgba(16,36,58,0.9)' : pass === 1 ? '#a6d6ec' : 'rgba(246,252,255,0.9)';
      ctx.lineWidth = pass === 0 ? w + 2 : pass === 1 ? w : Math.max(0.6, w * 0.3);
      ctx.stroke();
    }
  }
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  if (z >= 8) {                                    // frost rings around the pipe, every tile and a half
    ctx.strokeStyle = '#5f9ab8';
    for (const e of pipes) {
      const h = wOf(e) * 0.5 + 0.5;
      ctx.lineWidth = Math.max(1, z * 0.07); ctx.beginPath();
      for (let k = 1; k < e.pts.length; k++) {
        const [x0, y0] = e.pts[k - 1], [x1, y1] = e.pts[k], L = Math.abs(x1 - x0) + Math.abs(y1 - y0);
        const [ax, ay] = toScreen(x0 + 0.5, y0 + 0.5), [bx, by] = toScreen(x1 + 0.5, y1 + 0.5), m = Math.hypot(bx - ax, by - ay) || 1;
        const nx = -(by - ay) / m * h, ny = (bx - ax) / m * h;     // across the pipe, on screen (the map may be turned)
        for (let d = 0.75; d < L; d += 1.5) {
          const sx = lerp(ax, bx, d / L), sy = lerp(ay, by, d / L);
          if (sx < -10 || sy < -10 || sx > cw + 10 || sy > ch + 10) continue;
          ctx.moveTo(sx - nx, sy - ny); ctx.lineTo(sx + nx, sy + ny);
        }
      }
      ctx.stroke();
    }
  }
  if (z >= 1.2) {                                  // frosty collars where a pipe joins another
    for (const e of pipes) {
      if (e.link) continue;
      const [x, y] = e.pts[e.pts.length - 1], [sx, sy] = toScreen(x + 0.5, y + 0.5), r = wOf(e.up || e) * 0.5 + 1.5;
      ctx.fillStyle = 'rgba(18,34,52,0.85)'; ctx.fillRect(sx - r - 1, sy - r - 1, 2 * r + 2, 2 * r + 2);
      ctx.fillStyle = '#e9f6fc'; ctx.fillRect(sx - r, sy - r, 2 * r, 2 * r);
    }
  }
  if (z < 2) return;
  const gap = 2.5, speed = 3;
  for (const e of pipes) {
    if (Math.abs(e.q) < 1e-6 || e.len < 1) continue;
    const r = Math.max(1, wOf(e) * 0.32), dir = e.q > 0 ? 1 : -1;
    for (let s = (game.time * speed) % gap; s < e.len; s += gap) {
      const d = dir > 0 ? s : e.len - s;
      let q = 1;
      while (q < e.at.length - 1 && e.at[q] < d) q++;
      const [x0, y0] = e.pts[q - 1], [x1, y1] = e.pts[q], f = (d - e.at[q - 1]) / Math.max(1e-6, e.at[q] - e.at[q - 1]);
      const [sx, sy] = toScreen(lerp(x0, x1, f) + 0.5, lerp(y0, y1, f) + 0.5);
      if (sx < -10 || sy < -10 || sx > cw + 10 || sy > ch + 10) continue;
      ctx.fillStyle = 'rgba(95,210,255,0.35)'; ctx.beginPath(); ctx.arc(sx, sy, r * 1.9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7fe6ff'; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(sx - r * 0.35, sy - r * 0.35, r * 0.7, r * 0.7);
    }
  }
}

// ---------- settlements: the land holds the capacity, a settlement unlocks what's in its reach ----------
const servStamp = new Int32Array(N), servD = new Uint16Array(N), servBy = new Int32Array(N);
let servN = 0;
const sideOf = i => (owner[i] ? countryOf[i] + 1 : -aiOf[i]);        // whose land a tile is: +country, -nation, 0 nobody
const landCapAt = i => CFG.landCap[landKey(i)] || 0;
const isServed = i => servStamp[i] === servN;
function eachInReach(i, fn, R = CFG.settlement.reach) {             // every tile within R (a settlement's reach, by default) of tile i
  const cx = i % W, cy = (i / W) | 0;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const d2 = dx * dx + dy * dy;
    if (d2 <= R * R && inb(cx + dx, cy + dy)) fn(idx(cx + dx, cy + dy), d2);
  }
}
// Each owned land tile goes to the nearest settlement of the same country (or nation) within reach;
// a settlement's `base` is the capacity of the land it ends up with.
// the tiles within reach R of a tile, as offsets (made once per R): loops over these instead of a
// callback per tile, since recomputeLand runs a few times a second while borders move
const REACH_DISK = new Map();
function reachDisk(R) {
  let D = REACH_DISK.get(R);
  if (D) return D;
  const dx = [], dy = [], d2 = [];
  for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) if (x * x + y * y <= R * R) { dx.push(x); dy.push(y); d2.push(x * x + y * y); }
  D = { dx: Int16Array.from(dx), dy: Int16Array.from(dy), d2: Int32Array.from(d2), n: dx.length };
  REACH_DISK.set(R, D);
  return D;
}
// Incremental: paintTerr notes every tile that changed hands (landTouch). recomputeLand then re-assigns only those
// tiles, plus the reach of any settlement that appeared, vanished or changed hands, and re-totals only the
// settlements within reach of that area (found through 32 x 32-tile chunks). The result is the same as a full
// pass, which still runs when countries merge or split (every tile's country can change then), when very many
// tiles changed at once, and every 20 s as a safety net. servBy holds the serving settlement's id (b.sid).
const landStamp = new Uint32Array(N), landTouched = [];
let landGen = 1, landFull = true, landFullAt = -1e9, landPrev = new Map(), settleSid = 0;
const LCH = 32, LCW = Math.ceil(W / LCH), landChunk = new Uint32Array(LCW * Math.ceil(H / LCH));
function landTouch(i) {
  if (landFull || landStamp[i] === landGen) return;
  landStamp[i] = landGen;
  if (landTouched.length < 40000) landTouched.push(i); else landFull = true;
}
function recomputeLand() {
  const S = [], { dx, dy, d2, n } = reachDisk(CFG.settlement.reach), R = CFG.settlement.reach;
  for (const b of game.buildings) if (b.type === 'settlement') { S.push(b); if (!b.sid) b.sid = ++settleSid; }
  if (landFull || game.time - landFullAt > 20 || game.time < landFullAt) {
    servN++;
    for (const b of S) {
      const side = sideOf(b.i), cx = b.i % W, cy = (b.i / W) | 0;
      b.base = 0; b.tiles = 0; b._n = -1;
      if (!side) continue;
      for (let j = 0; j < n; j++) {
        const x = cx + dx[j], y = cy + dy[j];
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const t = y * W + x;
        if (sideOf(t) !== side || !isLand(t)) continue;
        if (servStamp[t] !== servN || d2[j] < servD[t]) { servStamp[t] = servN; servD[t] = d2[j]; servBy[t] = b.sid; }
      }
    }
    landTotals(S, n, dx, dy);
    landFullAt = game.time;
    roadsDirty = true;
  } else {
    const region = landTouched;                    // the touched tiles are already stamped with landGen
    const addDisk = i => {
      const cx = i % W, cy = (i / W) | 0;
      for (let j = 0; j < n; j++) {
        const x = cx + dx[j], y = cy + dy[j];
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const t = y * W + x;
        if (landStamp[t] !== landGen) { landStamp[t] = landGen; region.push(t); }
      }
    };
    const now = new Set();
    for (const b of S) { now.add(b.sid); if (!landPrev.has(b.sid) || b._side !== sideOf(b.i)) addDisk(b.i); }
    for (const [sid, i] of landPrev) if (!now.has(sid)) addDisk(i);
    if (region.length) {
      for (const t of region) { servStamp[t] = 0; landChunk[(((t / W) | 0) / LCH | 0) * LCW + ((t % W) / LCH | 0)] = landGen; }
      const A = [];                                // settlements whose reach overlaps a changed chunk, in the usual order
      for (const b of S) {
        const cx = b.i % W, cy = (b.i / W) | 0;
        const c0 = Math.max(0, cx - R) / LCH | 0, c1 = Math.min(W - 1, cx + R) / LCH | 0, r0 = Math.max(0, cy - R) / LCH | 0, r1 = Math.min(H - 1, cy + R) / LCH | 0;
        let hit = false;
        for (let r = r0; r <= r1 && !hit; r++) for (let c = c0; c <= c1; c++) if (landChunk[r * LCW + c] === landGen) { hit = true; break; }
        if (hit) A.push(b);
      }
      for (const b of A) {
        const side = sideOf(b.i), cx = b.i % W, cy = (b.i / W) | 0;
        if (!side) continue;
        for (let j = 0; j < n; j++) {
          const x = cx + dx[j], y = cy + dy[j];
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          const t = y * W + x;
          if (landStamp[t] !== landGen || sideOf(t) !== side || !isLand(t)) continue;
          if (servStamp[t] !== servN || d2[j] < servD[t]) { servStamp[t] = servN; servD[t] = d2[j]; servBy[t] = b.sid; }
        }
      }
      for (const b of A) { b.base = 0; b.tiles = 0; b._n = -1; }
      landTotals(A, n, dx, dy);
      roadsDirty = true;
    }
  }
  landPrev = new Map();
  for (const b of S) { landPrev.set(b.sid, b.i); b._side = sideOf(b.i); }
  landGen++; landTouched.length = 0; landFull = false;
  game.landDirty = false;
}
// the deposit tiles a country owns, by kind (counted when asked: a walk over every deposit tile on the map)
function ownedDepOf(c) {
  const out = { forest: 0, stone: 0, iron: 0, uranium: 0, helium: 0, ice: 0 };
  for (const d of deposits) for (const t of d.tiles) if (owner[t] && countryOf[t] === c.id) out[d.type]++;
  return out;
}
// add up the land each of these settlements serves
function landTotals(list, n, dx, dy) {
  for (const b of list) {
    const cx = b.i % W, cy = (b.i / W) | 0;
    if (!sideOf(b.i)) continue;
    for (let j = 0; j < n; j++) {
      const x = cx + dx[j], y = cy + dy[j];
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const t = y * W + x;
      if (servStamp[t] === servN && servBy[t] === b.sid) { b.base += landCapAt(t); b.tiles++; }
    }
  }
}
// ---------- city levels ----------
// level 1 = Village ... level 6 = Megalopolis (CFG.settlement.levels). The level is the name.
const CITY_MAX = () => CFG.settlement.levels.length;
const cityLevel = b => clamp(b.up || 1, 1, CITY_MAX());
const levelDef = lvl => CFG.settlement.levels[clamp(lvl, 1, CITY_MAX()) - 1];
const settlementLevel = b => cityLevel(b) - 1;     // index into CFG.settlement.levels
// on the Moon a settlement's size has its own names: Landing, Outpost, Base, Dome City, Arcology, Moon Metropolis
const MOON_LEVELS = ['Landing', 'Outpost', 'Base', 'Dome City', 'Arcology', 'Moon Metropolis'];
const levelName = (lvl, i) => (i != null && onMoon(i) && MOON_LEVELS[clamp(lvl, 1, CITY_MAX()) - 1]) || levelDef(lvl).name;
const cityName = b => levelName(cityLevel(b), b.i);
const unpoweredHousing = lvl => Math.min(levelDef(lvl).housing, CFG.settlement.unpowered);
const poweredHousing = lvl => Math.max(0, levelDef(lvl).housing - CFG.settlement.unpowered);   // only fills with power
const zoneOf = b => levelDef(cityLevel(b)).zone;
// going from `lvl` to lvl + 1: { add: housing added, pow: how much of it runs on power, cost }, or null at the top
// (on tile i: a level with a moonCost has its own recipe on the Moon, where there's no wood)
function upgradeStep(lvl, i = -1) {
  if (lvl >= CITY_MAX()) return null;
  const a = levelDef(lvl), b = levelDef(lvl + 1);
  return { add: b.housing - a.housing, pow: poweredHousing(lvl + 1) - poweredHousing(lvl), cost: i >= 0 && onMoon(i) && b.moonCost || b.cost };
}
// how much of its powered housing a country can fill right now (0..1): its cities share the spare power evenly
const poweredShare = c => c && c.pw && c.pw.capPow > 0 ? clamp((c.powCap || 0) / c.pw.capPow, 0, 1) : 0;
// how many people a city houses right now: its unpowered housing, plus the part of the rest its country can power.
// An AI nation's cities count as fully powered.
// A damaged city houses only its hit points' share of that (but never less than the shell floor); `whole`: as if healthy.
function settlementCap(b, whole) {
  const lvl = cityLevel(b), k = whole ? 1 : hpShare(b);
  const extra = b.garrison || 0;                   // a garrison (the ?garrison= cheat): that many more people it holds
  if (!owner[b.i]) return levelDef(lvl).housing * k + extra;
  return (unpoweredHousing(lvl) + poweredHousing(lvl) * poweredShare(countryAt(b.i))) * k + extra;
}
// a city's hit points, 0..1 (b.harm = the share lost; 0 or missing = healthy, so old saves load as healthy)
const cityHp = b => 1 - clamp(b.harm || 0, 0, 1);
const hpPct = b => `${Math.round(cityHp(b) * 100)}%`;
// the share of its housing (and storage, and power) a city has right now: its hit points, down to the shell floor
const hpShare = b => Math.max(cityHp(b), CFG.settlement.shellFloor);
// the people a city may not be shelled below (only troops finish it): the floor of its housing when healthy
const shellFloor = b => CFG.settlement.shellFloor * settlementCap(b, true);
// worth shelling: it still has hit points to lose, or people above its floor
const shellable = b => (b.harm || 0) < 1 || (b.pop || 0) > shellFloor(b) + 1;
// a shell or missile lands on a city: `frac` of its people die, it loses `hit` of its hit points, and whoever no longer
// has a home there dies too. Returns how many died.
function damageCity(b, frac, hit) {
  let died = shellCity(b, frac);
  const was = hpShare(b), cap = settlementCap(b) - (b.garrison || 0);
  b.harm = Math.min(1, (b.harm || 0) + hit);
  const now = cap * hpShare(b) / was + (b.garrison || 0);   // (the country's power share holds until the next recompute)
  if ((b.pop || 0) > now) died += hurtCity(b, b.pop - now);
  b.hitAt = game.time;                             // and it stops regrowing for a while
  b.hitFx = game.time;
  game.bldDirty = true;                            // it houses, stores and draws less now
  return died;
}
// once a second of game time: cities no longer under fire get back CFG.cityHp.regrow of their hit points a minute
function regrowCities(dt) {
  const R = CFG.cityHp.regrow;
  if (!(R > 0) || Math.floor(game.time) === Math.floor(game.time - dt)) return;
  for (const b of game.buildings) {
    if (b.type !== 'settlement' || !b.harm || underFire(b)) continue;
    b.harm = Math.max(0, b.harm - R / 60);
    if (b.harm < 1e-9) b.harm = 0;
    game.bldDirty = true;
  }
}
// the nearest city (anyone's) closer to tile i than CFG.settlement.spacing, or null: no new city may go there
function crowdingCity(i) {
  const x = i % W, y = (i / W) | 0, R = CFG.settlement.spacing;
  let best = null, bd = R * R;
  for (const b of game.buildings) {
    if (b.type !== 'settlement' || b.i === i) continue;
    const d = (b.i % W - x) ** 2 + (((b.i / W) | 0) - y) ** 2;
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}
// raise a city one level: paid by its country (no settlers: its own people fill it)
function upgradeCity(b) {
  const c = countryAt(b.i);
  if (!c || b.type !== 'settlement') return;
  const lvl = cityLevel(b), step = upgradeStep(lvl, b.i), S = CFG.settlement;
  if (!step) return toast(`A ${levelName(lvl, b.i)} is as big as a city gets`);
  if (missingFor(step.cost, c)) return askFor(c, step.cost, `${levelName(lvl + 1, b.i)} upgrade`, tileCenter(b.i));   // the rest of the empire ships it in
  for (const [r, n] of Object.entries(step.cost)) c.res[r] -= n;
  noteSpend(c, step.cost);
  b.up = lvl + 1;
  b.bump = game.time;
  const [x, y] = tileCenter(b.i);
  ringBurst(x, y, zoneOf(b), '#f2c14e');
  for (let j = 0; j < 8; j++) {
    const a = j / 8 * Math.PI * 2;
    addSmoke(x, y + 0.3, 0, 0, false, { vx: Math.cos(a) * 0.9, vy: Math.sin(a) * 0.55, life: 0.9, size: 0.8, rise: 1.5 });
  }
  recomputeBuildings();
  const mw = step.pow / S.perMW;
  floatText(x, y - 2, `Now a ${cityName(b)}: +${fmtNum(step.add)} homes${mw > 0 ? `, ${fmtNum(step.pow)} of them on ${fmtNum(mw)} MW` : ''}`, '#f2c14e');
  if (mw > 0) {
    const spare = c.mw ? Math.max(0, c.mw.max - c.mw.need) : 0;
    if (spare < mw * 0.99) toast(`${c.short}'s cities need ${fmtNum(Math.ceil((c.pw.capPow - (c.powCap || 0)) / S.perMW))} MW more power to fill their new housing: build burners or solar there`);
  }
}
// ---------- people live in cities ----------
// Each settlement keeps its own people (b.pop). The country (or nation) total, who.people, is still what most of the
// game spends from and adds to; this keeps the two in step once a tick:
// - people spent or lost from the total come out of every city in proportion to its people;
// - people added to the total (growth, arrivals, troops coming home) move into the cities with room, except cities
//   under fire, which don't regrow;
// - a city holding more than it houses (its power dropped) sends the extra out: they wait in the total, move to a
//   city with room, or die off slowly like any people over the country's housing.
// Whatever hits one city on its own (shells, troops) comes off that city and the total together (hurtCity).
function syncCityPop() {
  const by = new Map();
  for (const b of game.buildings) {
    if (b.type !== 'settlement') continue;
    const w = countryAt(b.i) || nationAt(b.i);
    if (!w) continue;
    let L = by.get(w);
    if (!L) by.set(w, L = []);
    L.push(b);
  }
  for (const [w, L] of by) {
    let sum = 0;
    for (const b of L) { b.pop = Math.min(b.pop || 0, settlementCap(b)); sum += b.pop; }
    const d = w.people - sum;
    if (d < -1e-6) {
      const k = Math.max(0, w.people) / sum;
      for (const b of L) b.pop *= k;
    } else if (d > 1e-6) {
      let room = 0;
      for (const b of L) if (!underFire(b)) room += Math.max(0, settlementCap(b) - b.pop);
      if (room > 0) { const k = Math.min(1, d / room); for (const b of L) if (!underFire(b)) b.pop += Math.max(0, settlementCap(b) - b.pop) * k; }
    }
  }
}
// k people of this city die (shelled, or fighting troops): off the city and its country's total. Returns how many.
function hurtCity(b, k) {
  const w = countryAt(b.i) || nationAt(b.i);
  k = Math.min(k, b.pop || 0);
  if (k <= 0) return 0;
  b.pop -= k;
  if (w) w.people = Math.max(0, w.people - k);
  return k;
}
// a shell or missile hit kills `frac` of the people living there, but never takes the city below its shell floor
const shellCity = (b, frac) => hurtCity(b, Math.min((b.pop || 0) * frac, Math.max(0, (b.pop || 0) - shellFloor(b))));
// the city defending tile i against side `atk` (see sideOf): the nearest city of the tile's owner whose zone covers
// it and that still has people. Its land can't be claimed until they're gone.
function guardAt(i, atk, cities) {
  const side = sideOf(i);
  if (!side || side === atk) return null;
  const x = i % W, y = (i / W) | 0;
  let best = null, bd = Infinity;
  for (const b of cities) {
    if ((b.pop || 0) < 0.5 || sideOf(b.i) !== side) continue;
    const R = zoneOf(b) + 0.5, d = (b.i % W - x) ** 2 + (((b.i / W) | 0) - y) ** 2;
    if (d <= R * R && d < bd) { bd = d; best = b; }
  }
  return best;
}
const allCities = () => game.buildings.filter(b => b.type === 'settlement');
// troops at a city's zone fight its people one for one: up to k on each side fall. Returns how many fell.
// `mine` = the city is yours (so its losses show in red).
function fightCity(b, k, mine) {
  const fell = hurtCity(b, k);
  if (fell <= 0) return 0;
  b.hitAt = game.time;                             // a city being fought doesn't regrow
  if (game.time - (b.hitFx || -9) > 0.35) b.hitFx = game.time;
  b.acc = (b.acc || 0) + fell;
  if (b.pop < 0.5 || (b.acc >= 5 && game.time - (b.accAt ?? -9) >= 0.8)) {   // one number every so often, not a pile
    const [x, y] = tileCenter(b.i);
    floatText(x, y - 1.6, b.pop < 0.5 ? 'Defenders gone: the city can be taken' : `-${Math.round(b.acc)} defenders`, mine ? '#ff7a6b' : '#7bd389');
    b.acc = 0; b.accAt = game.time;
  }
  return fell;
}
// hits a building can take (settlements have hit points as a share instead: see damageCity)
const hpOf = () => CFG.hp.other;
// a settlement hit in the last `underFire` seconds: it isn't regrowing
const underFire = b => b.type === 'settlement' && (b.hitAt ?? -Infinity) > game.time - CFG.underFire;
const fireLeft = b => Math.ceil(b.hitAt + CFG.underFire - game.time);
// buildings that fight: what mortars aim at
const isMilitary = b => { const d = CFG.buildings[b.type]; return !!(d.weapon || d.defense || d.gun); };
// what a new settlement on tile i would add: the land in reach that nothing serves yet (and how much is already taken)
function settlementGain(i) {
  const side = sideOf(i);
  let gain = 0, fresh = 0, shared = 0;
  if (side) eachInReach(i, t => {
    if (sideOf(t) !== side || !isLand(t)) return;
    if (isServed(t)) shared++; else { fresh++; gain += landCapAt(t); }
  });
  return { gain, fresh, shared };
}

// ---------- collectors: each works the deposit tiles within its reach ----------
const HARVESTS = { cabin: ['forest'], camp: ['stone', 'iron', 'uranium'], rig: ['stone', 'iron', 'uranium'], extractor: ['helium'] };
const POWERED = t => t === 'rig' || t === 'extractor';   // collectors run on power, not workers
const harvStamp = new Int32Array(N), harvD = new Uint16Array(N), harvBy = new Int32Array(N);
let harvN = 0;
const isHarvested = i => harvStamp[i] === harvN;
// can a collector of this type work tile t? `side` is whose land it stands on (see sideOf): yours or a nation's
const harvestable = (t, side, kinds) => depositOf[t] >= 0 && sideOf(t) === side && kinds.includes(deposits[depositOf[t]].type);
// Every deposit tile goes to the nearest collector that can work it. For your countries the counts land in the
// country's totals (people-run and rig-run separately) and on the collector itself (b.work, for the hover text).
// Nations mine the same way; all that matters for them is how many iron tiles they work.
function recomputeHarvest() {
  harvN++;
  const list = game.buildings.filter(b => HARVESTS[b.type] && sideOf(b.i)), { dx, dy, d2, n } = reachDisk(CFG.collectorReach);
  for (const q of game.nations) q.ironTiles = 0;
  for (let k = 0; k < list.length; k++) {
    const b = list[k], side = sideOf(b.i), kinds = HARVESTS[b.type], cx = b.i % W, cy = (b.i / W) | 0;
    b.work = { forest: 0, stone: 0, iron: 0, uranium: 0, helium: 0 };
    for (let j = 0; j < n; j++) {
      const x = cx + dx[j], y = cy + dy[j];
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const t = y * W + x;
      if (!harvestable(t, side, kinds)) continue;
      if (harvStamp[t] !== harvN || d2[j] < harvD[t]) { harvStamp[t] = harvN; harvD[t] = d2[j]; harvBy[t] = k; }
    }
  }
  for (let k = 0; k < list.length; k++) {
    const b = list[k], cx = b.i % W, cy = (b.i / W) | 0;
    const mine = owner[b.i], pw = mine ? game.countries[countryOf[b.i]].pw : null, into = mine ? (POWERED(b.type) ? pw.rigDep : pw.colDep) : null;
    let d1 = 1e9, d2b = 1e9;
    b.spots = [];                                  // the two nearest tiles it works: where its workers stand (not saved)
    for (let j = 0; j < n; j++) {
      const x = cx + dx[j], y = cy + dy[j];
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const t = y * W + x;
      if (harvStamp[t] !== harvN || harvBy[t] !== k || depositOf[t] < 0) continue;
      const kind = deposits[depositOf[t]].type;
      if (building[t]) { /* a building stands there (its own, or another): nowhere for a worker to stand */ }
      else if (d2[j] < d1) { d2b = d1; b.spots[1] = b.spots[0]; d1 = d2[j]; b.spots[0] = t; }
      else if (d2[j] < d2b) { d2b = d2[j]; b.spots[1] = t; }
      b.work[kind]++;
      if (mine) into[kind]++; else if (kind === 'iron') game.nations[aiOf[b.i] - 1].ironTiles++;
    }
  }
}
// what a new collector of this type on tile i would work: tiles nobody works yet, by kind, and tiles already taken
// how many tiles a work tally covers, every kind counted (uranium included)
const tilesWorked = w => DEP_TYPES.reduce((n, k) => n + (w[k] || 0), 0);
function harvestGain(i, type) {
  const side = sideOf(i), kinds = HARVESTS[type], fresh = { forest: 0, stone: 0, iron: 0, uranium: 0, helium: 0 };
  let shared = 0;
  if (side) eachInReach(i, t => {
    if (!harvestable(t, side, kinds)) return;
    if (isHarvested(t)) shared++; else fresh[deposits[depositOf[t]].type]++;
  }, CFG.collectorReach);
  return { fresh, shared };
}

function recomputeBuildings() {
  recomputeLand();
  for (const c of game.countries) { c.capBase = 0; c.ownedDep = { forest: 0, stone: 0, iron: 0, uranium: 0, helium: 0 }; c.pw = newPower(); c.geo.port = 0; }
  for (const b of game.buildings) {
    if (!owner[b.i]) continue;                    // an AI nation's building
    const def = CFG.buildings[b.type], c = game.countries[countryOf[b.i]];
    if (b.type === 'settlement') {               // housing that needs no power, and what its levels add on power
      const lvl = cityLevel(b), k = hpShare(b);    // a damaged city houses, powers and stores only its hit points' share
      c.capBase += unpoweredHousing(lvl) * k + (b.garrison || 0); c.pw.capPow += poweredHousing(lvl) * k;   // (a garrison: the ?garrison cheat)
      c.pw.cities++; c.pw.cityStore += levelDef(lvl).store * k;
    }
    const dep = def.moonStore && onMoon(b.i) ? def.moonStore : def.store;   // (a Moon pad: a big depot for the shuttles' loads)
    if (dep) for (const r in dep) c.pw.depot[r] = (c.pw.depot[r] || 0) + dep[r];
    if (def.use) c.pw.need += def.use;
    if (b.type === 'burner') c.pw.burners++;
    if (b.type === 'solar') c.pw.solar++;
    if (b.type === 'nuclear') c.pw.nukes++;
    if (b.type === 'fusion') c.pw.fusions++;
    if (AIMED_BY[b.type]) for (const [r, n] of Object.entries(shotCost(CFG.weapons[AIMED_BY[b.type]], b.i)))   // a silo: keep a shot's worth in stock
      c.pw.ammo[r] = Math.max(c.pw.ammo[r] || 0, n);
    if (b.type === 'drill') c.pw.drills++;
    if (b.type === 'pad') { c.pw.pads++; c.pw.padList.push(b); }
    if (b.type === 'dock') c.pw.dockList.push(b);
    if (def.workers) c.pw.workers += def.workers;
    if (b.type === 'port') c.geo.port++;
  }
  recomputeHarvest();
  pipesDirty = true;
  for (const c of game.countries) { c.powCap = Math.min(c.powCap || 0, c.pw.capPow); c.cap = c.capBase + c.powCap; }
  for (const c of game.countries) if (c.alive && c.tiles) retitle(c, !game.started);
  // (c.ownedDep used to be counted here over every deposit tile on the map; nothing reads it, so ownedDepOf(c) does it on demand)
  recomputeNations();
  game.bldDirty = false;
}

// Supply lines carry smart shipments. A station or port links to just one other: the one whose truck or boat founded
// its colony (see arriveAs), along the way the vehicle came. Every country has a wish list (supplyWish): what it wants in stock. A train or
// ship leaving a stop loads what the countries down the line are short of (needBeyond), out of what this country
// has above its own wish list. So goods flow from the best-supplied countries to the neediest, hop by hop, and a
// colony two links away gets fed through the one in between. Ice colonies (rocket country) wish for a lot of stone
// and iron, so the rest of the empire keeps them supplied. People move too: toward the country with more room.
const CARGO_RES = ['wood', 'stone', 'iron', 'uranium', 'helium'];
// how fast a link's vehicle runs, in route steps a second (a shuttle's route is a single step: pad to pad)
const linkSpeed = L => L.kind === 'rail' ? CFG.trainSpeed : L.kind === 'sea' ? CFG.shipSpeed : 1 / CFG.rocket.shuttleTrip;
const cargoSum = o => CARGO_RES.reduce((a, r) => a + (o[r] || 0), 0);   // goods in a load (not people)
function unloadAt(L, C) {
  if (L.cargo && C) {
    for (const r of CARGO_RES) C.res[r] = (C.res[r] || 0) + (L.cargo[r] || 0);
    C.people += L.cargo.people;
    const from = liveCountry(L.cargo.from ?? -1);
    if (isRocketCountry(C) && from && from !== C && !C.fed && L.cargo.wood + L.cargo.stone + L.cargo.iron > 0) {
      C.fed = true;                                // say so the first time an ice colony gets supplies
    }
  }
  L.cargo = null; L.to = -1;
}
const isRocketCountry = C => C.geo.ice > 0 || C.pw.drills > 0 || C.pw.pads > 0;
// how many people a country keeps on hand: its workers plus a crew to expand with (see CFG.supply)
const crewOf = C => C.pw.workers + (isRocketCountry(C) ? CFG.supply.iceCrew : CFG.supply.crew);
// what a country wants in stock: enough to keep building, a reserve once it's established, and for an
// ice colony the stone and iron for drills, a launch pad and rockets. Never more than it can store.
// On top of that: what it asked for and couldn't build, what it has been spending on buildings lately, and the iron
// its launch pads still need for the rockets they're assembling.
function supplyWish(C) {
  const S = CFG.supply, w = { people: crewOf(C) };
  const moon = moonCountry(C);
  for (const r of CARGO_RES) {
    if (moon && r === 'wood') { w[r] = Math.min(roomFor(C, r), demandOf(C, r)); continue; }   // nothing up there needs wood: only what it asks for
    const store = storeOf(C, r);
    w[r] = Math.min(roomFor(C, r), Math.max(S.base[r], store * S.keep) + (isRocketCountry(C) ? S.ice[r] : 0) + (r === 'uranium' && C.pw.nukes ? S.nuke : 0) + (r === 'helium' && C.pw.fusions ? S.fusion : 0) + (C.pw.ammo[r] || 0) + demandOf(C, r));
  }
  return w;
}
const storeOf = (C, r) => C.store ? C.store[r] : CFG.storage[r].base;
// how much of a good a country can be supplied with: its storage, or more when it asked for more to build
// something, or a weapon of its needs more per shot (goods shipped in don't need storage room)
const roomFor = (C, r) => Math.max(storeOf(C, r), askOf(C, r), (C.pw && C.pw.ammo && C.pw.ammo[r]) || 0);
const askOf = (C, r) => (C.ask ? C.ask[r] || 0 : 0);
const usedOf = (C, r) => (C.used ? C.used[r] || 0 : 0);
function padIronNeed(C) {
  let n = 0;
  for (const b of C.pw.padList || []) if (!b.paused) n += Math.max(0, CFG.rocket.iron - (b.rocket ? b.rocket.iron : 0));
  return n;
}
const demandOf = (C, r) => askOf(C, r) + usedOf(C, r) + (r === 'iron' ? padIronNeed(C) : 0) + dockNeed(C, r);
// is a country pressing for this resource: it asked for it, or it's busy building with it?
const pressing = (C, r) => askOf(C, r) >= 1 || usedOf(C, r) >= CFG.supply.busyMin;
// the least a country keeps when another one is pressing for something: its base stock plus its own demand
const floorOf = (C, r) => Math.min(roomFor(C, r), CFG.supply.base[r] + demandOf(C, r));
// what a country can give away: above its wish list, or (to someone pressing for it) above its floor
const spareOf = (C, r, press) => Math.max(0, C.res[r] - (press ? floorOf(C, r) : supplyWish(C)[r]));
// spending on buildings: it wants that much back in stock, and it no longer needs what it had asked for
function noteSpend(C, cost) {
  if (!C.used) C.used = { wood: 0, stone: 0, iron: 0, uranium: 0, helium: 0 };
  if (!C.ask) C.ask = { wood: 0, stone: 0, iron: 0, uranium: 0, helium: 0 };
  for (const r of CARGO_RES) if (cost[r] > 0) { C.used[r] = Math.min(storeOf(C, r), (C.used[r] || 0) + cost[r]); C.ask[r] = Math.max(0, (C.ask[r] || 0) - cost[r]); }
}
// asks and busy spending fade away when nothing renews them
function stepDemand(dt) {
  const S = CFG.supply, ka = Math.exp(-dt / S.askTau), ku = Math.exp(-dt / S.usedTau);
  for (const C of game.countries) {
    if (!C.alive) continue;
    for (const r of CARGO_RES) {
      if (C.ask) C.ask[r] = (C.ask[r] || 0) * ka < 0.5 ? 0 : C.ask[r] * ka;
      if (C.used) C.used[r] = (C.used[r] || 0) * ku < 0.5 ? 0 : C.used[r] * ku;
    }
  }
}
// what the countries reached through `dst` (never back through `src`) still want, after counting what they
// hold above their own wish lists and what's already on its way to them
function needBeyond(src, dst) {
  const adj = new Map(), link = (a, b) => { if (!adj.has(a)) adj.set(a, new Set()); adj.get(a).add(b); };
  for (const L of game.links) {
    const A = countryAt(L.a), B = countryAt(L.b);
    if (A && B && A !== B) { link(A, B); link(B, A); }
  }
  const seen = new Set([src, dst]), q = [dst], need = { wood: 0, stone: 0, iron: 0, uranium: 0, helium: 0, people: 0 }, press = {};
  for (let h = 0; h < q.length; h++) {
    const C = q[h], w = supplyWish(C), inc = incomingTo(C);
    for (const r of CARGO_RES) { need[r] += w[r] - (C.res[r] || 0) - inc[r]; if (pressing(C, r)) press[r] = true; }
    need.people += w.people - C.people - inc.people;   // a country with more than its crew passes the rest on
    for (const n of adj.get(C) || []) if (!seen.has(n)) { seen.add(n); q.push(n); }
  }
  for (const r in need) need[r] = Math.max(0, need[r]);
  need.press = press;                              // goods someone down the line is pressing for
  return need;
}
function loadAt(L, src, dst) {
  L.cargo = null; L.to = -1;
  if (!src || !dst || src === dst) return;
  const V = CFG.vehicles[L.kind], cargo = { wood: 0, stone: 0, iron: 0, uranium: 0, helium: 0, people: 0, from: src.id };
  const wish = supplyWish(src), need = needBeyond(src, dst);
  let room = V.cargo;
  for (const press of [true, false]) {             // goods someone down the line asked for first, then the rest
    const rs = CARGO_RES.filter(r => !!need.press[r] === press), want = {};
    let total = 0;
    for (const r of rs) { want[r] = Math.min(need[r], spareOf(src, r, press)); total += want[r]; }
    const k = total > room ? room / total : 1;     // a full hold is split across what's wanted
    for (const r of rs) { cargo[r] = Math.floor(want[r] * k); room -= cargo[r]; }
  }
  for (const r of CARGO_RES) src.res[r] -= cargo[r];
  // people: first to the countries down the line short of their crew, out of what this one has above its own crew
  const spare = Math.max(0, src.people - wish.people);
  let ppl = Math.min(V.people, need.people, spare);
  // then, if there's room left on board, toward empty housing: from a fuller country to an emptier one next door
  const full = c => (c.cap > 0 ? c.people / c.cap : 0);   // people in a country with no settlement stay put
  if (full(src) > full(dst) + 0.05) ppl = Math.max(ppl, Math.min(V.people, Math.max(0, dst.cap - dst.people), spare * 0.5));
  cargo.people = Math.floor(ppl);
  src.people -= cargo.people;
  if (cargoSum(cargo) + cargo.people > 0) { L.cargo = cargo; L.to = dst.id; }
}
// goods (and people) on their way to a country right now, and from where (bySrc: country -> amount of goods)
function incomingTo(C) {
  const inc = { wood: 0, stone: 0, iron: 0, uranium: 0, helium: 0, people: 0, bySrc: new Map() };
  for (const L of game.links) {
    if (!L.cargo || liveCountry(L.to) !== C) continue;
    for (const r of ['wood', 'stone', 'iron', 'uranium', 'helium', 'people']) inc[r] += L.cargo[r] || 0;
    const from = liveCountry(L.cargo.from ?? -1), goods = cargoSum(L.cargo);
    if (from && goods) inc.bySrc.set(from, (inc.bySrc.get(from) || 0) + goods);
  }
  return inc;
}

// what T is short of right now: its wish list less what it holds and what's on its way
function shortOf(T) {
  const w = supplyWish(T), inc = incomingTo(T), s = {};
  for (const r of CARGO_RES) s[r] = Math.max(0, w[r] - T.res[r] - inc[r]);
  return s;
}
// A build failed for lack of goods: the country asks for them, and its supply lines bring what's asked first.
const aAn = s => (/^[aeiou]/i.test(s) ? 'an ' : 'a ') + s.toLowerCase();
const awaiting = new Map();                      // (this screen only) country id -> the build it asked goods for
function askFor(C, cost, what, at) {
  const short = Object.entries(cost).filter(([r, n]) => C.res[r] < n);
  const goods = short.filter(([r]) => CARGO_RES.includes(r));
  if (!goods.length) return toast(`${C.short} doesn't have enough ${short.length ? short[0][0] : 'resources'}`);
  if (!C.ask) C.ask = { wood: 0, stone: 0, iron: 0, uranium: 0, helium: 0 };
  for (const [r, n] of goods) C.ask[r] = Math.min(Math.max(storeOf(C, r), n), C.ask[r] + n);
  const lack = goods.map(([r, n]) => `${Math.ceil(n - C.res[r])} ${resWord(r)}`).join(' and ');
  let soon = Infinity;
  for (const L of game.links) {
    if (!L.cargo || liveCountry(L.to) !== C || !goods.some(([r]) => L.cargo[r] >= 1)) continue;
    const end = L.dir > 0 ? L.path.length - 1 : 0;
    soon = Math.min(soon, Math.abs(end - L.t) / linkSpeed(L));
  }
  const linked = game.links.some(L => countryAt(L.a) === C || countryAt(L.b) === C);
  const forWhat = what ? ` for ${aAn(what)}` : '';
  if (!linked) return toast(`${C.short} is short ${lack}${forWhat}, and it has no supply line: build a station or harbor there`);
  // its only line is a shuttle whose home pad isn't sending it (switched to Launch, or paused): say how to start it
  const grounded = game.links.filter(L => L.kind === 'rocket' && countryAt(L.b) === C).map(L => buildingAt(L.a)).filter(p => p && p.type === 'pad' && (!ferrying(p) || p.paused));
  const other = game.links.some(L => (countryAt(L.a) === C || countryAt(L.b) === C) && !(L.kind === 'rocket' && countryAt(L.b) === C && grounded.includes(buildingAt(L.a))));
  if (grounded.length && !other) {
    const H = countryAt(grounded[0].i);
    return toast(`${C.short} is short ${lack}${forWhat}, but its supply shuttle is grounded: the launch pad in ${H ? H.short : 'its home country'} is ${grounded[0].paused ? 'paused' : 'set to launch rockets'}. Open that pad and press ${grounded[0].paused ? 'Resume' : 'its Supply button'}`);
  }
  if (PID === ME) awaiting.set(C.id, { cost: Object.fromEntries(goods), what, at, t: game.time });
  toast(`Requested ${lack}${forWhat} in ${C.short}. ${soon < Infinity ? `On its way: ${secs(soon)}` : 'Trains and ships will bring it.'}`, { good: true, at });
}
// a requested build's goods are all in: say so (gives up after 5 minutes, or if the country is lost)
function checkAwaiting() {
  for (const [id, w] of awaiting) {
    const C = liveCountry(id);
    if (!C || C.player !== ME || game.time - w.t > 300) { awaiting.delete(id); continue; }
    if (Object.entries(w.cost).some(([r, n]) => (C.res[r] || 0) < n)) continue;
    awaiting.delete(id);
    asPlayer(SYS, () => toast(`${C.short} has the goods${w.what ? ` for ${aAn(w.what)}` : ''} now: build it`, { good: true, at: w.at }));
  }
}

// which of your countries is closest to a spot (measured to its border)
function nearestCountryTo(tx, ty) {
  let best = -1, bd = Infinity;
  for (const i of frontier) {
    const d = (i % W - tx) ** 2 + (((i / W) | 0) - ty) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  if (best >= 0) {
    const x = best % W, y = (best / W) | 0;
    for (const [dx, dy] of DIRS4) {
      const nx = x + dx, ny = y + dy;
      if (inb(nx, ny) && isMine(idx(nx, ny))) { const c = countryAt(idx(nx, ny)); if (c) return { country: c, tile: best }; }
    }
  }
  const own = PID === ME && !NET.on ? activeCountry() : game.countries.find(c => c.alive && c.player === PID);
  return { country: own, tile: best >= 0 ? best : idx(spawn.x, spawn.y) };
}

// ---------- unlocks: your empire's peak population opens up new buildings ----------
// (in a shared world every player's peak is kept in game.peaks; game.peakPop is this screen's player's)
const peakOf = pid => (game.peaks ? game.peaks[pid] || 0 : game.peakPop);
// moon: true = unlocked by landing on the Moon (holding land there, once), not by people. game.moonIn[pid] = 1 once a
// player has had land on the Moon; set in the step from the countries, so every screen agrees (and old saves catch up)
const landedMoon = pid => !!(game.moonIn && game.moonIn[pid]);
const isUnlocked = (type, pid = PID) => { const b = CFG.buildings[type]; return isCheater(pid) || (b.moon ? landedMoon(pid) && peakOf(pid) >= (b.peak || 0) : peakOf(pid) >= (b.unlock || 0)); };
const lockedWhy = b => b.peak ? `${b.name}: land on the Moon and grow your empire to ${fmtNum(b.peak)} people to unlock it` : b.moon ? `${b.name}: land on the Moon to unlock it` : `${b.name} unlocks when your empire reaches ${fmtNum(b.unlock)} people`;
// No pop-up: what's new shows in the build menu (a NEW tag on the card, a count on its tab and on Build / All)
function checkUnlocks(quiet = false) {
  let changed = quiet;                             // quiet = the first check at start: always draw the bar
  for (const [type, b] of Object.entries(CFG.buildings)) {
    if (game.unlocked.has(type) || !isUnlocked(type, ME)) continue;
    game.unlocked.add(type);
    changed = true;
  }
  // this runs every time the population sets a new record (most ticks while it grows), so only
  // rebuild the bar when something was actually unlocked
  if (changed) { refreshBuildBar(); renderNewBadges(); if (techOpen) renderTechTree(); }
  // rebuild the open menu only when something unlocked: rebuilding it every new population record (most ticks)
  // swapped the cards out from under the pointer, so hover blinked and clicks were lost. The numbers on it
  // update in place (updateBuildMenu, with the HUD).
  if (menuOpen && changed) renderBuildMenu();
}

// ---------- supply lines home ----------
// The shortest way from tile i to any tile of a route's path, over land (truck) or water (boat), within
// CFG.routeReach steps. A port starts from the water beside it. { path: the tiles after i, k: index reached } or null.
function legTo(i, route) {
  const boat = route.kind === 'boat', ok = t => (boat ? biome[t] === OCEAN : railable(t));
  const want = new Map();
  route.path.forEach((t, k) => want.set(t, k));    // a tile visited twice counts at its later index (shorter way home)
  const from = new Map(), dist = new Map(), q = [];
  const x0 = i % W, y0 = (i / W) | 0;
  const add = (n, p, d) => { from.set(n, p); dist.set(n, d); q.push(n); };
  if (boat) {
    for (const [dx, dy] of DIRS8) if (inb(x0 + dx, y0 + dy) && ok(idx(x0 + dx, y0 + dy))) add(idx(x0 + dx, y0 + dy), -1, 1);
  } else add(i, -1, 0);
  for (let h = 0; h < q.length; h++) {
    const cur = q[h];
    if (want.has(cur)) {
      const path = [];
      for (let p = cur; p !== -1; p = from.get(p)) path.push(p);
      path.reverse();
      if (!boat) path.shift();                     // that's i itself
      return { path, k: want.get(cur) };
    }
    if (dist.get(cur) >= CFG.routeReach) continue;
    const x = cur % W, y = (cur / W) | 0;
    for (const [dx, dy] of DIRS8) {
      if (!inb(x + dx, y + dy)) continue;
      const n = idx(x + dx, y + dy);
      if (!from.has(n) && ok(n)) add(n, cur, dist.get(cur) + 1);
    }
  }
  return null;
}
// A colony's station (port) links back along the road (sea lane) its truck (boat) took from home, if that
// station (port) still stands: from tile i to the nearest point of the route, then along it back home.
function routePlan(i, type) {
  const kind = type === 'station' ? 'truck' : 'boat', C = countryAt(i);
  for (const r of game.routes) {
    if (r.kind !== kind || r.home === i || building[r.home] !== BLD_CODE[type] || liveCountry(r.colony) !== C) continue;
    const leg = legTo(i, r);
    if (!leg) continue;
    const path = [i];
    for (const t of [...leg.path, ...r.path.slice(0, leg.k).reverse(), r.home]) if (path[path.length - 1] !== t) path.push(t);
    const home = countryAt(r.home);
    return { path, to: r.home, tiles: path.length, extra: null, route: r, homeName: home ? home.short : 'home' };
  }
  // no road left to follow (a colony from an old save, or a bot's): if this country has no line at all yet,
  // a new station lays fresh track to the nearest station of yours in another country, paid per tile
  if (type !== 'station' || !C || game.links.some(L => L.kind === 'rail' && (countryAt(L.a) === C || countryAt(L.b) === C))) return null;
  return railHome(i, C);
}
let railSeen = null, railStamp = 0, railFrom = null;
function railHome(i, C) {
  if (!railSeen) { railSeen = new Int32Array(W * H); railFrom = new Int32Array(W * H); }
  const stamp = ++railStamp, dist = new Map([[i, 0]]), q = [i];
  railSeen[i] = stamp; railFrom[i] = -1;
  for (let h = 0; h < q.length; h++) {
    const cur = q[h];
    if (cur !== i && building[cur] === BLD_CODE.station) {
      const D = countryAt(cur);
      if (D && D !== C && D.player === C.player) {
        const path = [];
        for (let p = cur; p !== -1; p = railFrom[p]) path.push(p);
        path.reverse();
        const extra = {};
        for (const [r, n] of Object.entries(CFG.railPerTile)) extra[r] = Math.ceil(n * (path.length - 1));
        return { path, to: cur, tiles: path.length, extra, route: null, homeName: D.short };
      }
    }
    const d = dist.get(cur);
    if (d >= CFG.railReach) continue;
    const x = cur % W, y = (cur / W) | 0;
    for (const [dx, dy] of DIRS8) {
      if (!inb(x + dx, y + dy)) continue;
      const n = idx(x + dx, y + dy);
      if (railSeen[n] === stamp || !railable(n)) continue;
      railSeen[n] = stamp; railFrom[n] = cur; dist.set(n, d + 1); q.push(n);
    }
  }
  return null;
}

// what placing a station/port at tile i would link to: only the way home of a colony whose own one is gone (cached while hovering)
let planCache = { key: null, val: null };
function linkPlan(i, type) {
  const key = `${type}:${i}:${game.stations.length}:${game.ports.length}:${game.routes.length}:${game.bridges.length}:${game.links.length}`;
  if (planCache.key === key) return planCache.val;
  planCache = { key, val: routePlan(i, type) };
  return planCache.val;
}

