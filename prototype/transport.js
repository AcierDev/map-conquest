'use strict';
/*
 * Everything that moves people and goods over the ground and the sea, and between pads.
 * Roads, pipes, rail and sea lines, bridges, supply shuttles, and the trucks and boats you drive out (expeditions):
 * their rules and how they are drawn. Rockets you fly are in flight.js.
 */

// ---------- roads: drawn between neighbouring settlements of the same country, with trucks on them ----------
let roads = [], roadsDirty = true, roadsAt = -9;
// A road runs along the grid: straight, a right-angle turn, straight again. Two turns (a Z) when the two
// settlements are well off each other's axes, one (an L) otherwise. It tries each shape and takes the first
// that stays on the country's own land the whole way.
function roadPath(ax, ay, bx, by, side) {
  const dx = bx - ax, dy = by - ay, mx = Math.round((ax + bx) / 2), my = Math.round((ay + by) / 2);
  const L1 = [[ax, ay], [bx, ay], [bx, by]], L2 = [[ax, ay], [ax, by], [bx, by]];
  const Z1 = [[ax, ay], [mx, ay], [mx, by], [bx, by]], Z2 = [[ax, ay], [ax, my], [bx, my], [bx, by]];
  const wide = Math.abs(dx) >= Math.abs(dy), diagonal = Math.min(Math.abs(dx), Math.abs(dy)) > 5;
  const order = diagonal ? (wide ? [Z1, Z2, L1, L2] : [Z2, Z1, L2, L1]) : (wide ? [L1, L2, Z1, Z2] : [L2, L1, Z2, Z1]);
  for (const pts of order) {
    let ok = true;
    for (let k = 0; k + 1 < pts.length && ok; k++) {
      const [x0, y0] = pts[k], [x1, y1] = pts[k + 1], n = Math.abs(x1 - x0) + Math.abs(y1 - y0);
      for (let e = 0; e <= n && ok; e++) {
        const t = idx(x0 + Math.sign(x1 - x0) * e, y0 + Math.sign(y1 - y0) * e);
        if (sideOf(t) !== side || !isLand(t)) ok = false;
      }
    }
    if (ok) return pts.filter((q, k) => k === 0 || q[0] !== pts[k - 1][0] || q[1] !== pts[k - 1][1]);
  }
  return null;
}
function buildRoads() {
  const S = game.buildings.filter(b => b.type === 'settlement' && sideOf(b.i));
  const pos = S.map(b => [b.i % W, (b.i / W) | 0, sideOf(b.i)]);
  const seen = new Set();
  roads = [];
  S.forEach((b, k) => {
    const near = [];
    for (let j = 0; j < S.length; j++) {
      if (j === k || pos[j][2] !== pos[k][2]) continue;
      const d = Math.hypot(pos[j][0] - pos[k][0], pos[j][1] - pos[k][1]);
      if (d <= CFG.roadMax) near.push({ j, d });
    }
    near.sort((p, q) => p.d - q.d);
    let made = 0;
    for (const { j } of near) {
      if (made >= CFG.roadLinks) break;
      const key = k < j ? k + ':' + j : j + ':' + k;
      if (seen.has(key)) { made++; continue; }
      const pts = roadPath(pos[k][0], pos[k][1], pos[j][0], pos[j][1], pos[k][2]);
      if (!pts) continue;
      seen.add(key); made++;
      const at = [0];                              // distance along the road at each corner
      for (let q = 1; q < pts.length; q++) at.push(at[q - 1] + Math.abs(pts[q][0] - pts[q - 1][0]) + Math.abs(pts[q][1] - pts[q - 1][1]));
      const x0 = Math.min(pos[k][0], pos[j][0]), x1 = Math.max(pos[k][0], pos[j][0]);   // (every bend lies in the box between the towns)
      const y0 = Math.min(pos[k][1], pos[j][1]), y1 = Math.max(pos[k][1], pos[j][1]);
      roads.push({ pts, at, x0, x1, y0, y1, len: at[at.length - 1], mine: pos[k][2] > 0, ph: hash2(b.i % 9973, S[j].i % 9973, 81), on: worldOf(b.i) });
    }
  });
  roadsDirty = false; roadsAt = game.time;
}
// whether a tile box { x0, y0, x1, y1 } overlaps any of the tile ranges on screen (viewRanges), with `pad` tiles to spare
const inView = (box, ranges, pad = 0) => ranges.some(v => box.x1 >= v.x0 - pad && box.x0 <= v.x1 + pad && box.y1 >= v.y0 - pad && box.y0 <= v.y1 + pad);
function drawRoads(z, ranges = viewRanges()) {
  if (roadsDirty && Math.abs(game.time - roadsAt) > 1) buildRoads();   // at most once a second, however fast the border moves
  if (z < 1) return;
  const visible = roads.filter(r => inView(r, ranges, 3));   // (only the roads on screen, and the trucks on them)
  const w = Math.max(1.3, z * 0.22);
  ctx.lineCap = 'square'; ctx.lineJoin = 'miter';
  // a dark edge first, then the pale road on top (zoomed out: flat on the map, like the houses' pixels, no edge; the
  // edge comes in gradually as the detail view does)
  const sprites = zIn(z, CFG.detailZoom), edge = zNew(sprites);
  for (const pass of edge > 0 ? [0, 1] : [1]) {
    ctx.beginPath();
    for (const r of visible) if (r.on.look.roads) r.pts.forEach((q, k) => { const [sx, sy] = toScreen(q[0] + 0.5, q[1] + 0.5); k ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
    ctx.strokeStyle = pass ? 'rgba(216,200,160,0.92)' : `rgba(50,42,30,${0.55 * edge})`; ctx.lineWidth = pass ? w : w + 1.6; ctx.stroke();
  }
  drawTracks(z, visible);
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  if (z < 1.8) return;
  const dt = clamp(game.time - TRUCK_DUST.t, 0, 0.1); TRUCK_DUST.t = game.time;
  const dusty = z >= 5;
  drawGrains(z, dt, dusty);
  for (const r of visible) {                        // trucks shuttling back and forth, turning at the corners
    if (r.len < 1) continue;
    const n = r.len > 22 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const u = (game.time * CFG.truckSpeed / r.len + r.ph + k / n) % 2, back = u >= 1, d = (back ? 2 - u : u) * r.len;
      let q = 1;
      while (q < r.at.length - 1 && r.at[q] < d) q++;
      const [x0, y0] = r.pts[q - 1], [x1, y1] = r.pts[q], f = (d - r.at[q - 1]) / Math.max(1e-6, r.at[q] - r.at[q - 1]);
      const [sx, sy] = toScreen(lerp(x0, x1, f) + 0.5, lerp(y0, y1, f) + 0.5);
      if (sx < -20 || sy < -20 || sx > cw + 20 || sy > ch + 20) continue;
      const kind = turningSkin('truck', r.on.key);   // on the Moon: a crawler on tracks, kicking up dust
      if (!r.on.look.roads && dusty) kickDust(r.on, lerp(x0, x1, f) + 0.5, lerp(y0, y1, f) + 0.5, Math.atan2(y1 - y0, x1 - x0) + (back ? Math.PI : 0), dt);
      const pic = (ANG[kind] || RAS.truck) ? sprites : 0;   // (a dot far out, its picture close up; between, the one fades into the other)
      if (pic < 1) {
        const p = Math.max(2, z * 0.42);   // (a plain dot, no frame: flat on the map like the houses)
        ctx.globalAlpha = zOld(pic); ctx.fillStyle = r.mine ? '#f2c14e' : '#ffffff'; ctx.fillRect(sx - p / 2, sy - p / 2, p, p);
      }
      ctx.globalAlpha = zNew(pic);
      if (pic > 0 && ANG[kind]) {
        const a = Math.atan2(y1 - y0, x1 - x0) + (back ? Math.PI : 0);
        drawAngled(kind, sx, sy, z * 1.15, screenAngle(lerp(x0, x1, f) + 0.5, lerp(y0, y1, f) + 0.5, a));
      } else if (pic > 0) {
        const a = Math.atan2(y1 - y0, x1 - x0) + (back ? Math.PI : 0), size = z * 1.15;
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(a); if (Math.cos(a) < -0.5) ctx.scale(1, -1);
        ctx.drawImage(RAS.truck[1], -size / 2, -size / 2, size, size); ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
  }
}
// A world without roads (the Moon; look.roads in its sheet): a route there is two tyre tracks pressed into the dust, with a faint scuffed band between.
// Its line pushed sideways by o tiles (square corners: both neighbours' normals added there), in its own tiles.
function roadSide(pts, o) {
  return pts.map((p, q) => {
    let nx = 0, ny = 0;
    for (const [a, b] of [[q - 1, q], [q, q + 1]]) {
      if (a < 0 || b >= pts.length) continue;
      nx -= Math.sign(pts[b][1] - pts[a][1]); ny += Math.sign(pts[b][0] - pts[a][0]);
    }
    return [p[0] + 0.5 + nx * o, p[1] + 0.5 + ny * o];
  });
}
function drawTracks(z, visible = roads) {
  const dirt = visible.filter(r => !r.on.look.roads);
  if (!dirt.length) return;
  const line = (lines, col, width, dash) => {
    ctx.beginPath();
    for (const pts of lines) pts.forEach((q, k) => { const [sx, sy] = toScreen(q[0], q[1]); k ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
    if (dash) ctx.setLineDash(dash);
    ctx.strokeStyle = col; ctx.lineWidth = width; ctx.stroke();
    if (dash) ctx.setLineDash([]);
  };
  const mid = dirt.map(r => roadSide(r.pts, 0));
  if (z < 4) return line(mid, 'rgba(52,54,60,0.45)', Math.max(1, z * 0.3));      // far: one faint dark line
  line(mid, 'rgba(190,190,196,0.10)', z * 0.62);                                  // scuffed band
  const ruts = dirt.flatMap(r => [roadSide(r.pts, -0.17), roadSide(r.pts, 0.17)]);
  line(ruts, 'rgba(48,50,56,0.55)', Math.max(1, z * 0.075));
  if (z >= 10) line(ruts, 'rgba(30,32,36,0.5)', z * 0.07, [z * 0.06, z * 0.12]);   // tread marks
}
// Dust behind the crawlers: grains thrown up in slow, high arcs that fall back (no air to hold them), drawn
// on this screen only, in their world's tiles so they stay on the ground as it turns. Paused game: the dust waits too.
const TRUCK_DUST = { list: [], t: 0 };
function kickDust(on, x, y, a, dt) {
  let n = 30 * dt;
  while (n > 0 && TRUCK_DUST.list.length < 1500) {
    if (n < 1 && Math.random() > n) break;
    n--;
    const back = a + Math.PI + (Math.random() - 0.5) * 1.1, sp = 0.4 + Math.random() * 0.9, side = (Math.random() - 0.5) * 0.5;
    TRUCK_DUST.list.push({ tint: on.look.dustTint, x: x - Math.cos(a) * 0.35 - Math.sin(a) * side, y: y - Math.sin(a) * 0.35 + Math.cos(a) * side,
      vx: Math.cos(back) * sp, vy: Math.sin(back) * sp, h: 0.05, vh: 0.9 + Math.random() * 1.3, down: -1, s: Math.random() });
  }
}
function drawGrains(z, dt, show) {
  const L = TRUCK_DUST.list;
  if (!L.length) return;
  let keep = 0;
  for (const p of L) {
    if (p.down < 0) { p.x += p.vx * dt; p.y += p.vy * dt; p.h += p.vh * dt; p.vh -= 1.62 * dt; if (p.h <= 0) { p.h = 0; p.down = 0; } }
    else p.down += dt;
    if (p.down < 0.6) L[keep++] = p;                // landed grains fade out
  }
  L.length = keep;
  if (!show) return;
  const g = Math.max(1, z * 0.1);
  for (const p of L) {
    const [sx, sy] = toScreen(p.x, p.y);
    if (sx < -10 || sy < -10 || sx > cw + 10 || sy > ch + 10) continue;
    const c = 200 + p.s * 30 | 0, s = p.s > 0.7 ? g * 1.6 : g, [tr, tg, tb] = p.tint;
    ctx.fillStyle = `rgba(${c * tr},${(c - 2) * tg},${(c - 8) * tb},${0.75 * (p.down < 0 ? 1 : 1 - p.down / 0.6)})`;
    ctx.fillRect(sx - s / 2, sy - p.h * z * 0.85 - s / 2, s, s);
  }
}

// ---------- pipes: a country's ice drills join up into pipe networks that carry the fuel to its launch pads ----------
// Each network is a tree, grown the way you'd lay it: start at a launch pad, then over and over join the drill or pad
// nearest to the pipe already laid onto it (straight, or with one bend), if that's within the drill's `reach` tiles.
// So a block of drills merges into one trunk to the pad, and another pad close by gets a branch of the same network.
// What's still out of reach starts a network of its own from its own pad; drills with no pad in reach wait.
// This only reads the buildings and who owns the land, in a fixed order, so every player gets the same networks.
let pipes = [], pipeNets = [], pipesDirty = true;
let pipeInputs = [];                               // what the pipes were last laid for: reach, then each drill/pad, its country, type, tile
const pipeEdge = new Map();                       // a drill's or pad's tile -> its piece of the network
function buildPipes() {
  // Border moves and city damage recount the buildings often; the pipes only need laying again when the drills
  // and pads in order (or the countries they're in) changed. (Same objects: a reloaded world always re-lays.)
  const reach = CFG.buildings.drill.reach, inputs = [reach];
  for (const b of game.buildings) {
    if ((b.type !== 'drill' && b.type !== 'pad') || !owner[b.i]) continue;
    const C = countryAt(b.i);
    if (C) inputs.push(b, C, b.type, b.i);
  }
  if (pipeInputs.length === inputs.length && inputs.every((v, k) => pipeInputs[k] === v)) { pipesDirty = false; return; }
  pipes = []; pipeNets = []; pipeEdge.clear();
  const byC = new Map();
  for (let k = 1; k < inputs.length; k += 4) {
    const b = inputs[k], C = inputs[k + 1];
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
  pipeInputs = inputs;
  pipesDirty = false;
}
const pipeNetOf = i => { if (pipesDirty) buildPipes(); const e = pipeEdge.get(i); return e ? e.net : null; };
// what one drill is pumping right now: its share of its network's flow
const drillRate = i => { const net = pipeNetOf(i); return net && net.drills.length ? net.flow / net.drills.length : 0; };
// Cryogenic pipes: a frosted pale-blue line in a dark casing, thicker the more drills feed through it, with frosty
// collars where pipes meet. The icy fuel rides along it as glowing blue drops, from the drills to the pads filling.
function drawPipes(z, ranges = viewRanges()) {
  if (pipesDirty) buildPipes();
  if (!pipes.length || z < 0.6) return;
  const visible = [], pad = 2 + 10 / z;
  for (const v of ranges) for (const e of pipes) {
    const a = e.pts[0], b = e.pts[e.pts.length - 1];
    if (worldXY(a[0], a[1]) !== v.w) continue;
    if (Math.max(a[0], b[0]) < v.x0 - pad || Math.min(a[0], b[0]) > v.x1 + pad || Math.max(a[1], b[1]) < v.y0 - pad || Math.min(a[1], b[1]) > v.y1 + pad) continue;
    visible.push(e);
  }
  if (!visible.length) return;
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
    for (const e of visible) {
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
    for (const e of visible) {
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
    for (const e of visible) {
      if (e.link) continue;
      const [x, y] = e.pts[e.pts.length - 1], [sx, sy] = toScreen(x + 0.5, y + 0.5), r = wOf(e.up || e) * 0.5 + 1.5;
      ctx.fillStyle = 'rgba(18,34,52,0.85)'; ctx.fillRect(sx - r - 1, sy - r - 1, 2 * r + 2, 2 * r + 2);
      ctx.fillStyle = '#e9f6fc'; ctx.fillRect(sx - r, sy - r, 2 * r, 2 * r);
    }
  }
  if (z < 2) return;
  const gap = 2.5, speed = 3;
  for (const e of visible) {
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
    if (r.kind !== kind || r.home === i || building[r.home] !== BLD_CODE[type] || liveCountry(r.colony) !== C || !isMine(r.home)) continue;
    const leg = legTo(i, r);
    if (!leg) continue;
    const path = [i];
    for (const t of [...leg.path, ...r.path.slice(0, leg.k).reverse(), r.home]) if (path[path.length - 1] !== t) path.push(t);
    const home = countryAt(r.home);
    return { path, to: r.home, tiles: path.length, extra: null, route: r, homeName: home ? home.short : 'home' };
  }
  const join = joinPlan(i, type, C);             // next to a station (port) of yours that's on a line: join that line
  if (join) return join;
  // no road left to follow (a colony from an old save, or a bot's): if this country has no way home at all yet
  // (no rail, sea lane or shuttle, and no truck road or boat course whose station or port still stands),
  // a new station lays fresh track to the nearest station of yours in another country, paid per tile
  if (type !== 'station' || !C || !cutOff(C)) return null;
  return railHome(i, C);
}
// More capacity on a line: a new station (port) within CFG.joinReach tiles of one of yours in the same country that's on a
// rail line (sea lane) joins that line, between the same two places: a
// short spur to its track (rail paid per tile; at sea the water is free), then along it to the line's far end, with a
// train (ship) of its own. The nearest such station (port) wins; a line whose far end is in this same country doesn't count.
function joinPlan(i, type, C) {
  if (!C) return null;
  const kind = type === 'station' ? 'rail' : 'sea', x = i % W, y = (i / W) | 0, near = [];
  for (const L of game.links) {
    if (L.kind !== kind) continue;
    for (const [n, far] of [[L.a, L.b], [L.b, L.a]]) {
      if (n === i || building[n] !== BLD_CODE[type] || !isMine(n) || countryAt(n) !== C || building[far] !== BLD_CODE[type]) continue;
      const F = countryAt(far);
      if (!F || F === C || F.player !== C.player) continue;
      const d = Math.hypot(n % W - x, ((n / W) | 0) - y);
      if (d <= CFG.joinReach) near.push({ L, far, d });
    }
  }
  near.sort((p, q) => p.d - q.d);                  // (a stable sort: ties keep the lines' order, the same on every screen)
  for (const { L, far } of near) {
    const P = L.a === far ? L.path : [...L.path].reverse();   // far end first
    const leg = legTo(i, { kind: kind === 'rail' ? 'truck' : 'boat', path: P.slice(1) });
    if (!leg) continue;
    const path = [i];
    for (const t of [...leg.path, ...P.slice(1).slice(0, leg.k).reverse(), far]) if (path[path.length - 1] !== t) path.push(t);
    let extra = null;
    if (kind === 'rail') { extra = {}; for (const [r, n] of Object.entries(CFG.railPerTile)) extra[r] = Math.ceil(n * leg.path.length); }
    const F = countryAt(far);
    return { path, to: far, tiles: path.length, extra, route: null, joined: L, spur: leg.path.length, homeName: F ? F.short : 'home' };
  }
  return null;
}
// is the station (port) on tile i one end of a rail line (sea lane)?
const onLine = (i, type) => game.links.some(L => L.kind === (type === 'station' ? 'rail' : 'sea') && (L.a === i || L.b === i));
const cutOff = C => !game.links.some(L => countryAt(L.a) === C || countryAt(L.b) === C)
  && !game.routes.some(r => building[r.home] && liveCountry(r.colony) === C);
function railHome(i, C) {
  const seen = marked.fill(0), railFrom = scratch, dist = new Map([[i, 0]]), q = [i];
  seen[i] = 1; railFrom[i] = -1;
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
      if (seen[n] || !railable(n)) continue;
      seen[n] = 1; railFrom[n] = cur; dist.set(n, d + 1); q.push(n);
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

// ---------- bridges: a stone span over the water, built with two clicks ----------
// Tile k of water costs stone + grow x (k - 1): every tile costs a little more than the last.
const bridgeCost = len => ({ stone: CFG.bridge.stone * len + CFG.bridge.grow * len * (len - 1) / 2 });
// The bridge from tile `a` aimed at tile `c`: along the straight line from a through c (and on past it), out over the
// first stretch of water to the first land beyond. Returns { s, b, tiles, len, cost, why }: s = the last land tile
// before the water, b = the land it reaches, tiles = the water it crosses (edge to edge, so nothing cuts a corner),
// len = its length in tiles of water. `why` says what's wrong when it can't be built.
function bridgePlan(a, c) {
  const B = CFG.bridge, ax = a % W, ay = (a / W) | 0, dx = c % W - ax, dy = ((c / W) | 0) - ay;
  if (!dx && !dy) return { why: 'Now click the land across the water' };
  const sx = Math.sign(dx), sy = Math.sign(dy), nx = Math.abs(dx), ny = Math.abs(dy);
  let x = ax, y = ay, ix = 0, iy = 0, s = a, b = -1;
  const tiles = [];
  for (let step = 0; step < 2 * W; step++) {
    if ((0.5 + ix) / nx < (0.5 + iy) / ny) { x += sx; ix++; } else { y += sy; iy++; }
    if (!inb(x, y)) break;
    const i = idx(x, y), bi = biome[i];
    if (bi === WALL || bi === VOID) return { s, tiles, why: 'That runs into the ice wall' };
    if (bi === OCEAN) { tiles.push(i); if (tiles.length > 2 * B.maxLen + 2) break; continue; }
    if (!tiles.length) { s = i; continue; }        // still crossing land toward the coast
    b = i; break;
  }
  if (!tiles.length) return { s, tiles, why: 'Aim across the water' };
  if (!isMine(s)) return { s, tiles, why: 'Start the bridge on your own land' };
  if (b < 0) return { s, tiles, why: `More than ${B.maxLen} tiles of water that way` };
  const len = Math.max(1, Math.round(Math.hypot(b % W - s % W, ((b / W) | 0) - ((s / W) | 0))) - 1);
  const plan = { s, b, tiles, len, cost: bridgeCost(len) };
  if (len > B.maxLen) plan.why = `Too long: ${len} tiles of water (at most ${B.maxLen})`;
  else if (tiles.every(t => bridgeAt[t])) plan.why = 'There is already a bridge here';
  else if (wallStops(b, PID)) plan.why = 'Their wall stands there: land the bridge somewhere else';
  return plan;
}
// the land tiles across the bridges that land on tile i
function bridgeEndsOf(i) {
  const out = [];
  for (const br of game.bridges) { if (br.s === i) out.push(br.b); else if (br.b === i) out.push(br.s); }
  return out;
}
// Landmasses joined by bridges count as one, so a station finds the stations across a bridge.
let landRoot = new Map();
// (Every other world is one landmass of its own.)
const landGroup = i => { let k = i < ND ? landmass[i] : -1 - worldOf(i).num; while (landRoot.has(k)) k = landRoot.get(k); return k; };
function addBridge(br) {
  game.bridges.push(br);
  bridgeEnd[br.s]++; bridgeEnd[br.b]++;
  for (const t of br.tiles) {
    bridgeAt[t]++;
    const x = t % W, y = (t / W) | 0;
    bridgeWide[t]++;
    for (const [dx, dy] of DIRS8) if (inb(x + dx, y + dy) && biome[idx(x + dx, y + dy)] === OCEAN) bridgeWide[idx(x + dx, y + dy)]++;
  }
  const A = landGroup(br.s), Bg = landGroup(br.b);
  if (A !== Bg) landRoot.set(A, Bg);
}
function clearBridges() {
  game.bridges = []; landRoot = new Map();
  bridgeAt.fill(0); bridgeWide.fill(0); bridgeEnd.fill(0);
}
// the bridge tool: the first click picks your coast, the second builds across to where you aimed
function bridgeClick(i) {
  const st = game.bridgeStart;
  if (st === i) { game.bridgeStart = null; return; }
  if (st == null) {
    if (!isMine(i)) return toast('Start the bridge on your own land, at the coast');
    game.bridgeStart = i;
    return toast(say('Now click the land across the water. Right-click to start somewhere else.', 'Now drag the other end across the water'));
  }
  if (NET.on && NET.role === 'guest') {            // a guest's bridge is built when the host's next steps come back
    if (bridgePlan(st, i).why) return toast(bridgePlan(st, i).why);
    act({ t: 'bridge', s: st, i });
    game.bridgeStart = null;
    return setTool(null);
  }
  const br = act({ t: 'bridge', s: st, i });
  if (!br) return;
  game.bridgeStart = null;
  setTool(null);                                   // one bridge per pick: the tool doesn't stay on over the new bridge
  inspect(br);                                     // and its card opens
}
// build the bridge from tile `st` (on your coast) to tile i across the water; returns it, or nothing if it can't
function buildBridge(st, i) {
  const p = bridgePlan(st, i);
  if (p.why) return toast(p.why);
  const C = countryAt(p.s), miss = missingFor(p.cost, C);
  if (miss) return toast(`${C.short} doesn't have enough ${miss}: this bridge costs ${fmtNum(p.cost.stone)} stone`);
  for (const [r, n] of Object.entries(p.cost)) C.res[r] -= n;
  const br = { s: p.s, b: p.b, tiles: p.tiles, len: p.len };
  addBridge(br);
  noteBuilt('bridge');
  // A bridge may land on another side's shore (a person's or an AI player's): building it is no attack,
  // but from then on an advance of yours crosses it into their land as over a land border (see stepPush)
  const foe = rivalAt(p.b, C.player), free = !owner[p.b] && !foe, other = countryAt(p.b);
  if (free) claim(p.b, C.id);                      // a bridge to free land claims the tile it lands on
  game.netDirty = true;                            // joins the land on both ends into one country
  const [fx, fy] = tileCenter(p.b);
  floatText(fx, fy - 1, `Bridge: ${p.len} tiles${free ? ` · new land for ${C.short}` : foe ? ` · to ${sideName(foe)}'s shore` : other && other !== C ? ` · joins ${other.short}` : ''}`, '#7bd389');
  return br;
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
// so a small country can still send a boat, and at most CFG.drive.maxCrew[kind] (truck, boat or rocket). 0 when fewer than 2 are free.
function crewFor(C, kind) {
  const free = Math.floor(freePeople(C));
  return free < 2 ? 0 : Math.min(free, CFG.drive.maxCrew[kind] ?? Infinity, Math.max(sendFrom(C), CFG.drive.minCrew));
}
// Vehicles (Launch, on a station's or port's card): a truck rolls out of one of your stations, a boat out of one of
// your ports, with the send-% of the country's free people and a starter package. You drive it (see driveStep); where
// it settles it founds a colony with its own station or port, linked home the way the vehicle came (see arriveAs).
function launchVehicle(i, type, C, cost) {
  const n = crewFor(C, type);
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
  takeWheel(e);                                    // (the steering buttons show; on a computer its card opens too)
}
// The playtest bot's expedition: an autopilot trip in a straight line from the border nearest the target.
function launchExpedition(tx, ty) {
  const t = idx(tx, ty);
  if (owner[t] || !isLand(t)) return;
  const src = activeCountry() || nearestCountryTo(tx, ty).country;
  if (!src) return;
  const tile = borderTileOf(src, tx, ty);
  const n = sendFrom(src);
  if (n < 2) return;
  src.people -= n;
  game.expeditions.push({ id: ++expeditionId, player: src.player, x: tile % W + 0.5, y: ((tile / W) | 0) + 0.5, tx: tx + 0.5, ty: ty + 0.5, n, kit: packKit(src), from: src.id, auto: true });
}
function takeWheel(e) {
  // (a truck on another world: the view locks onto that world, over the truck, so it rides along as it orbits; a
  // vehicle at home lets go of any lock as before)
  const away = e && awayAt(e.x, e.y), there = !!away && cam.follow === away.key;
  if (!there) stopFollow();
  cam.anim = null;
  if (away && !there) viewWorldAt(e.x, e.y);   // (this lets go of game.driving, so it's set again below)
  if (e) game.flying = null;
  game.driving = e;
  // phones: the card closes so the steering buttons (with their own Settle and Park) show at once; computers open its card
  if (e) { setTool(null); setAiming(false); cam.zoom = Math.max(cam.zoom, 9); inspect(innerWidth <= 760 ? null : e); }
}
// what you can drive or fly: your own trucks, boats and rockets that are out (Drive and X offer the same ones)
const canPilot = v => !v.auto && !v.done && (v.player ?? 0) === ME;
const hasVehicle = () => game.expeditions.some(canPilot) || game.flights.some(canPilot);
// X: hop into the next expedition that's waiting for a driver
function nextVehicle() {
  const A = rocketAlarm();
  if (A) return takeRocket(A.f);                   // a rocket about to reach something: that one first
  const list = [...game.expeditions.filter(canPilot), ...game.flights.filter(canPilot)];
  if (!list.length) return toast(`No vehicle or rocket is out. ${say('Click', 'Tap')} a station or port to launch one.`);
  const next = list[(list.indexOf(game.flying || game.driving) + 1) % list.length];
  if (game.flights.includes(next)) takeRocket(next); else { game.flying = null; takeWheel(next); }
}
const canDriveOn = (e, x, y) => inb(Math.floor(x), Math.floor(y)) &&
  (e.kind === 'boat' ? biome[idx(Math.floor(x), Math.floor(y))] === OCEAN   // boats pass under bridges
    : wallStops(idx(Math.floor(x), Math.floor(y)), e.player ?? 0) && !wallStops(idx(Math.floor(e.x), Math.floor(e.y)), e.player ?? 0) ? false   // (someone else's wall; one built right on top of it lets it drive off)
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
// 'take': enemy land (another player's): the colony takes the land around it, but not their buildings
const enemyTile = (i, pid) => !!rivalAt(i, pid) && !truceAt(i, pid) && !building[i] && !wallAt[i] && !fortHolds(i);   // (nor a wall, nor land a Fortress turret holds)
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
    return toast(truceAt(here, e.player ?? 0) ? `You have a truce with ${sideName(rivalAt(here, e.player ?? 0))}: break it first, or drive on` : fortHolds(here) && rivalAt(here, e.player ?? 0) ? 'A Fortress turret holds this land: nobody can settle here' : building[here] && rivalAt(here, e.player ?? 0) ? 'Their building stands here: drive onto open ground' : 'Bring the boat alongside land first.');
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
  const r = CFG.outpostRadius, within = (dx, dy) => dx * dx + dy * dy <= r * r + 1 && inb(cx + dx, cy + dy);
  // the land they take stops at another player's wall: only what they reach without crossing one
  const reached = new Set([idx(cx, cy)]);
  for (const t of reached) for (const [dx, dy] of DIRS4) {
    const x = t % W + dx, y = ((t / W) | 0) + dy;
    if (within(x - cx, y - cy) && !wallStops(idx(x, y), PID)) reached.add(idx(x, y));
  }
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (!within(dx, dy)) continue;
    const t = idx(cx + dx, cy + dy);
    if (!reached.has(t)) continue;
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
  if (site < 0) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {   // all ore: then on the ore (it isn't worked there)
    const x = cx + dx, y = cy + dy, d = dx * dx + dy * dy;
    if (d >= sd || !inb(x, y)) continue;
    const t = idx(x, y);
    if (owner[t] && countryOf[t] === col.id && !building[t]) { site = t; sd = d; }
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

function tracePath(path) {
  ctx.beginPath();
  path.forEach((t, k) => {
    const [sx, sy] = toScreen(...tileCenter(t));
    if (k === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  });
}

// A rail line's path never changes in place: work out once its box and its bends (the corners; straight runs
// between them draw the same), then draw it only if the box is on screen.
const railGeometry = new WeakMap();
function drawRail(path, z, ranges) {
  let r = railGeometry.get(path);
  if (!r) {
    r = { x0: W, y0: H, x1: 0, y1: 0, bends: [] };
    for (let k = 0; k < path.length; k++) {
      const t = path[k], x = t % W, y = (t / W) | 0;
      r.x0 = Math.min(r.x0, x); r.x1 = Math.max(r.x1, x); r.y0 = Math.min(r.y0, y); r.y1 = Math.max(r.y1, y);
      if (!k || k === path.length - 1 || t - path[k - 1] !== path[k + 1] - t) r.bends.push(t);
    }
    railGeometry.set(path, r);
  }
  if (inView(r, ranges, Math.max(2, 2 / z))) strokeRoute(r.bends, 'rail', z);
}
function strokeRoute(path, kind, z, ghost = false) {
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (ghost) {
    tracePath(path);
    ctx.setLineDash([6, 6]); ctx.lineWidth = 3; ctx.strokeStyle = '#7bd389'; ctx.stroke(); ctx.setLineDash([]);
  } else if (kind === 'rail') {
    const close = zIn(z, PIXEL_BORDER_BELOW);      // (far out a plain line, close up sleepers and rails: between, the one fades into the other)
    if (close < 1) {
      tracePath(path);
      ctx.globalAlpha = zOld(close); ctx.lineWidth = 2.5; ctx.strokeStyle = '#3d2e24'; ctx.stroke();
    }
    ctx.globalAlpha = zNew(close);
    if (close > 0) {
      tracePath(path);   // sleepers
      ctx.lineCap = 'butt';
      ctx.setLineDash([Math.max(1.5, z * 0.13), Math.max(3, z * 0.3)]);
      ctx.lineWidth = Math.max(4, z * 0.6); ctx.strokeStyle = (path.length ? worldOf(path[0]) : HOME).look.sleepers; ctx.stroke();
      ctx.setLineDash([]);
      tracePath(path);   // rail
      ctx.lineWidth = Math.max(1.5, z * 0.16); ctx.strokeStyle = '#59616a'; ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else {
    tracePath(path);
    ctx.setLineDash([5, 7]); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.lineJoin = 'miter'; ctx.lineCap = 'butt';
}

// a stone bridge from shore to shore: piers, a shadow on the water, the deck with its joints. Rail runs on top.
function drawBridge(s, b, z, ghost = null) {
  const [ax, ay] = toScreen(...tileCenter(s)), [bx, by] = toScreen(...tileCenter(b)), pad = z + 3;
  if (Math.max(ax, bx) < -pad || Math.min(ax, bx) > cw + pad || Math.max(ay, by) < -pad || Math.min(ay, by) > ch + pad) return;   // (off screen)
  const seg = (ox = 0, oy = 0) => { ctx.beginPath(); ctx.moveTo(ax + ox, ay + oy); ctx.lineTo(bx + ox, by + oy); };
  ctx.lineCap = 'butt';
  if (ghost) {
    seg(); ctx.setLineDash([6, 6]); ctx.lineWidth = Math.max(3, z * 0.8); ctx.strokeStyle = ghost; ctx.stroke(); ctx.setLineDash([]);
    return;
  }
  const close = zIn(z, PIXEL_BORDER_BELOW);        // map view: a plain stone line; close up its piers and stones (between, the one fades into the other)
  if (close < 1) {
    ctx.globalAlpha = zOld(close); seg(); ctx.lineWidth = Math.max(1.5, z * 0.9); ctx.strokeStyle = '#8b8376'; ctx.stroke(); ctx.globalAlpha = 1;
    if (close <= 0) return;
  }
  ctx.globalAlpha = zNew(close);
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
  ctx.globalAlpha = 1;
}
function drawBridges(z) { for (const br of game.bridges) drawBridge(br.s, br.b, z); }

// ---------- supply shuttles: rockets flying themselves between two linked pads ----------
// The route is a curve out over the worlds from one pad to the other (a pad on another world is where that world is now);
// the shuttle burns hard leaving, coasts, then turns round and burns to land.
const padWorld = i => { const [x, y] = tileCenter(i); return worldToSpace(worldOf(i), x, y); };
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
  const leaving = q.p < 0.18, landing = q.p > 0.82, homeAir = worldOf(q.from) === HOME;
  if (leaving && homeAir && q.p < 0.08 && RFX.dt && !shuttleGrounded(L)) {   // lifting off at home: smoke out of the pad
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
function cargoLabel(c) {
  const parts = [];
  for (const r of ['iron', 'stone', 'wood', 'people']) if (c[r] >= 1) parts.push(`${c[r]} ${r}`);
  return parts.slice(0, 2).join(' · ') + (parts.length > 2 ? ' …' : '');
}
const VEH_FAR = 2;                                // below this zoom trains and ships are a few pixels, not pictures
// Screen-only: a ship or train of yours bringing goods one of your countries ordered (see addOrder) wears a small
// badge with those goods' icons (at most two, "+" for more) and a gold rim. Sized and faded like the troop badges
// (BADGE_ZOOM): full size up close, smaller and fainter further out, none on the map and space views. Badges that
// would overlap merge into one, with "x N" for the ships and trains under it.
function orderGoods(L) {
  if (!L.cargo || L.kind === 'rocket') return null;
  const C = liveCountry(L.to);
  if (!C || C.player !== ME || !C.orders) return null;
  const rs = CARGO_RES.filter(r => (L.cargo[r] || 0) >= 1 && C.orders.left[r] > 0).sort((a, b) => L.cargo[b] - L.cargo[a]);
  return rs.length ? rs : null;
}
function drawOrderBadges(list, z) {
  // (full from zoom 3, a region view, and gone below 1.5: the map and whole-Earth views)
  const bt = clamp((z - 1.5) / 1.5, 0, 1), alpha = ease(bt);
  if (alpha <= 0 || !list.length) return;
  const k = 0.65 + 0.35 * clamp(bt, 0, 1), ic = Math.round(16 * k), pad = Math.round(4 * k), h = ic + pad * 2;
  const groups = [];
  for (const b of list) {                          // (top of the screen first, so a merged badge sits over the highest)
    const g = groups.find(g => Math.abs(g.x - b.x) < h * 3 && Math.abs(g.y - b.y) < h * 1.6);
    if (g) { g.n++; for (const r of b.rs) if (!g.rs.includes(r)) g.rs.push(r); g.y = Math.min(g.y, b.y); g.x = (g.x * (g.n - 1) + b.x) / g.n; }
    else groups.push({ x: b.x, y: b.y, rs: [...b.rs], n: 1 });
  }
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.font = `800 ${Math.round(11 * k)}px 'Segoe UI', Inter, Arial, sans-serif`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  for (const g of groups) {
    const shown = g.rs.slice(0, 2), more = g.rs.length > 2 ? '+' : '', tail = more + (g.n > 1 ? ` ×${g.n}` : '');
    const tw = tail ? ctx.measureText(tail).width + pad : 0, w = pad * 2 + shown.length * ic + (shown.length - 1) * 2 + tw;
    const left = g.x - w / 2, top = g.y - h;
    ctx.beginPath(); ctx.roundRect(left, top, w, h, h / 2.4);
    ctx.fillStyle = 'rgba(20,26,37,0.88)'; ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = '#f2c14e'; ctx.stroke();
    shown.forEach((r, j) => {
      const bmp = RAS[RES_ICON[r]], x = left + pad + j * (ic + 2);
      if (bmp) ctx.drawImage(ic > 40 ? bmp[0] : bmp[1], x, top + pad, ic, ic);
      else { ctx.fillStyle = '#f2c14e'; ctx.fillRect(x + ic * 0.25, top + pad + ic * 0.25, ic * 0.5, ic * 0.5); }
    });
    if (tail) { ctx.fillStyle = '#f2c14e'; ctx.fillText(tail, left + pad + shown.length * ic + (shown.length - 1) * 2 + pad * 0.6, top + h / 2 + 0.5); }
  }
  ctx.restore();
}
function drawVehicles(z) {
  if (z < VEH_FAR) return drawVehiclesFar(z);
  const badges = [];
  for (const L of game.links) {
    if (L.kind === 'rocket') { drawShuttle(L, z); continue; }
    const [wx, wy, ang] = vehiclePos(L);
    const [sx, sy] = toScreen(wx, wy);
    if (sx < -60 || sy < -60 || sx > cw + 60 || sy > ch + 60) continue;
    const ord = orderGoods(L);
    if (ord) badges.push({ x: sx, y: sy - (L.kind === 'sea' ? Math.max(18, z * 1.6) : Math.max(9, z * 1.0)) * 0.55 - 3, rs: ord });
    else if (L.cargo) {                            // loaded: a gold crate marker, and what it carries up close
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
  badges.sort((a, b) => a.y - b.y);
  drawOrderBadges(badges, z);                      // (after every vehicle: a badge is never under a ship)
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

// a vehicle you drive: the trail it has left and the vehicle itself (its card says the rest)
function drawVehicle(e, z) {
  const [sx, sy] = toScreen(...shownPos(e));
  if (e.trail.length > 1) {
    ctx.beginPath();
    e.trail.forEach((p, k) => { const [x, y] = toScreen(p[0], p[1]); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.lineTo(sx, sy);
    ctx.setLineDash([2, 8]); ctx.lineCap = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(242,193,78,0.75)'; ctx.stroke();
    ctx.setLineDash([]); ctx.lineCap = 'butt';
  }
  const size = clamp(z * 2.6, 26, 60), spr = e.kind === 'boat' ? SPR.boat : SPR.truck, left = Math.cos(e.a) < 0;
  ctx.save();
  ctx.translate(sx, sy);
  // the vehicle in the view nearest its heading, a wake or dust behind it as it goes
  const [ex, ey] = shownPos(e), sa = screenAngle(ex, ey, e.a), hdx = Math.cos(sa), hdy = Math.sin(sa);
  const sp = Math.hypot(e.vx || 0, e.vy || 0), top = e.kind === 'boat' ? 10 : 11;
  if (ANG[e.kind]) {
    ctx.restore();
    if (e.kind === 'boat') drawWake(sx - hdx * size * 0.25, sy - hdy * size * 0.15 + size * 0.15, hdx, hdy, size * 0.9, clamp(sp / top, 0, 1), e.id);
    else {
      const t = idx(Math.floor(ex), Math.floor(ey)), land = biome[t] === OCEAN ? 'grass' : landKey(t), on = worldOf(t);
      drawDust(sx - hdx * size * 0.3, sy - hdy * size * 0.2 + size * 0.15, hdx, hdy, size, clamp(sp / top, 0, 1), on.look.dust ? worldDust(on) : DUST[land] || DUST.grass);
    }
    drawAngled(turningSkin(e.kind, worldAt(idx(Math.floor(ex), Math.floor(ey)))), sx, sy, size, sa);   // (on the Moon a crawler)
  } else {
  ctx.save(); ctx.rotate(e.a);
  ctx.beginPath(); ctx.moveTo(size * 0.82, 0); ctx.lineTo(size * 0.62, -size * 0.13); ctx.lineTo(size * 0.62, size * 0.13); ctx.closePath();
  ctx.fillStyle = '#f2c14e'; ctx.fill();
  ctx.restore();
  if (e.kind === 'truck') { ctx.rotate(e.a); if (left) ctx.scale(1, -1); } else if (left) ctx.scale(-1, 1);
  if (spr.complete) ctx.drawImage(spr, -size / 2, -size / 2, size, size);
  ctx.restore();
  }
}
