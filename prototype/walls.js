'use strict';
/*
 * Walls: lines of stone across a player's own land that no one else gets through on the ground. Their rules, how they are
 * drawn, and what this screen says about them (placing, card, tips). (Not the ice wall round the world: that is biome WALL.)
 *
 * A wall is one tile after another, not a building: wallAt[i] (worlds.js) holds how many more missiles that tile takes,
 * 0 = no wall. It belongs to whoever owns the tile. Prices and numbers: CFG.wall; its card and texts: ITEMS.wall.
 */

// ---------- the rules (part of the shared sim) ----------
const wallTiles = new Set();                       // the tiles with a wall, for drawing and saving (never walked by the sim)
let wallVersion = 0;                               // goes up whenever a wall goes up or down: what's drawn is worked out again
const wallRubble = new Map();                      // (looks only) tile -> when missiles broke the wall there
function wallPut(i, left = CFG.wall.hits) { wallAt[i] = left; wallTiles.add(i); wallRubble.delete(i); wallVersion++; }
function wallOff(i, broken = false) {
  if (!wallAt[i]) return;
  wallAt[i] = 0; wallTiles.delete(i); wallVersion++;
  if (broken) wallRubble.set(i, game.time);
}
// after a whole world came in (a save, or a shared world's copy): list its walls again
function findWalls() {
  wallTiles.clear(); wallVersion++;
  for (let i = 0; i < N; i++) if (wallAt[i]) wallTiles.add(i);
}
// does the wall on tile i stop player pid? Everyone but its owner, a truce or not. (On no one's land it stops nobody:
// whoever takes that land has the wall too.)
const wallStops = (i, pid) => wallAt[i] > 0 && owner[i] > 0 && owner[i] !== pid + 1;
// the same number on every screen that has the same walls (mp.js)
function wallHash() { let h = 0; for (const i of wallTiles) h = (h + Math.imul(i + 1, 2654435761) + Math.imul(wallAt[i], 40503 + i)) | 0; return h; }

// Keep the exact dragged line whenever possible. For a blocked stretch of land, search for the shortest
// detour, preferring tiles close to the drag. Eight neighbours work because troops and trucks only move
// in four directions. Keep the same water crossings, so a bend can't jump a lake to save stone.
function wallDetour(a, c, docks) {
  // Canonical direction makes a drag in reverse choose the same side of a building.
  if (a > c) return wallDetour(c, a, docks)?.reverse();
  const ax = a % W, ay = (a / W) | 0, cx = c % W, cy = (c / W) | 0;
  const n = Math.max(Math.abs(cx - ax), Math.abs(cy - ay)), margin = DOCK_SPAN.w + 2;
  const open = new MinHeap(), steps = new Map([[a, 0]]), prev = new Map(), closed = new Set();
  open.push(a, 0);
  while (open.size) {
    const i = open.pop();
    if (i === c) {
      const path = [c];
      for (let j = c; j !== a;) path.push(j = prev.get(j));
      return path.reverse();
    }
    if (closed.has(i)) continue;
    closed.add(i);
    const d = steps.get(i) + 1;
    for (const [dx, dy] of DIRS8) {
      const x = i % W + dx, y = ((i / W) | 0) + dy, j = idx(x, y);
      if (!inb(x, y) || closed.has(j) || steps.get(j) <= d) continue;
      const left = Math.max(Math.abs(cx - x), Math.abs(cy - y));
      const offset = Math.abs((x - ax) * (cy - ay) - (y - ay) * (cx - ax));
      // Bound the search on every hover, even when a whole border is impassable.
      if (d + left > n + 2 * margin || offset > n * margin) continue;
      if (!sameWorld(j, a) || (j !== c && (!isLand(j) || wallBlock(j, docks)))) { closed.add(j); continue; }
      prev.set(j, i); steps.set(j, d);
      open.push(j, (d + left) * (n * margin + 1) + offset);
    }
  }
}

// Shared by hover, touch, AI and command execution. Never build a partial line on failure.
function wallPlan(a, c) {
  const docks = game.buildings.filter(b => b.type === 'dock'), bad = new Set();
  let tiles = [], why = null, routed = false;
  if (![a, c].every(i => Number.isInteger(i) && i >= 0 && i < N)) why = 'Choose a spot on the map';
  else if (!sameWorld(a, c)) why = "A wall can't run between two worlds";
  else if (!isMine(a)) why = 'Start the wall on your own land';
  if (!why) {
    const ax = a % W, ay = (a / W) | 0, dx = c % W - ax, dy = ((c / W) | 0) - ay, n = Math.max(Math.abs(dx), Math.abs(dy));
    let run = [], shore = null;
    const finish = water => {
      if (!run.length) return;
      const blocked = run.filter(i => wallBlock(i, docks));
      if (blocked.length) {
        // At a blocked shore the adjoining water tile anchors the bend.
        const first = shore ?? run[0], last = water ?? run[run.length - 1];
        const path = run.length <= 2 * CFG.wall.maxLen && !blocked.includes(first) && !blocked.includes(last)
          && wallDetour(first, last, docks);
        if (path) { run = path.filter(isLand); routed = true; }
        else {
          for (const i of blocked) bad.add(i);
          why = why || wallBlock(blocked[0], docks);
        }
      }
      for (const i of run) tiles.push(i);
      run = [];
    };
    for (let k = 0; k <= n; k++) {
      const i = n ? idx(ax + Math.round(dx * k / n), ay + Math.round(dy * k / n)) : a;
      if (isLand(i)) run.push(i);
      else { finish(i); shore = i; }
    }
    finish();
  }
  if (routed) tiles = [...new Set(tiles)];
  const fresh = tiles.filter(i => !bad.has(i) && !wallAt[i]);
  const P = CFG.wall, plan = { tiles, fresh, bad, routed, cost: { stone: P.stone * fresh.length } };
  plan.why = why || (!tiles.length ? 'Walls go on land' : !fresh.length ? 'There is already a wall here'
    : fresh.length > P.maxLen ? `Too long: ${fresh.length} tiles (at most ${P.maxLen} at a time)` : null);
  return plan;
}
function wallBlock(i, docks = game.buildings.filter(b => b.type === 'dock')) {
  if (!isMine(i)) return 'Walls go on your own land';
  if (building[i]) return 'A building is in the way';
  if (charcoalClear(i, 'wall')) return 'Too close to a charcoal power plant';
  return docks.some(b => Math.abs(b.i % W - i % W) <= DOCK_SPAN.w && Math.abs(((b.i / W) | 0) - ((i / W) | 0)) <= DOCK_SPAN.h) ? 'A star dock is in the way' : null;
}
function buildWall(st, i) {
  if (!Number.isInteger(st) || !Number.isInteger(i)) return;
  if (!isUnlocked('wall')) return toast(lockedWhy(CFG.buildings.wall));
  const p = wallPlan(st, i), C = countryAt(st);
  if (p.why) return toast(p.why);
  if (!C) return;
  const miss = missingFor(p.cost, C);
  if (miss) return toast(`${C.short} doesn't have enough ${miss}: this wall costs ${fmtNum(p.cost.stone)} stone`);
  for (const [r, n] of Object.entries(p.cost)) C.res[r] -= n;
  noteSpend(C, p.cost);
  for (const t of p.fresh) wallPut(t);
  noteBuilt('wall', st);
  const mid = p.fresh[p.fresh.length >> 1], [x, y] = tileCenter(mid);
  floatText(x, y - 1, `Wall: ${p.fresh.length} tile${p.fresh.length === 1 ? '' : 's'}`, '#7bd389');
}
// every tile of the wall that tile i is part of, as far as it runs on its owner's land
function wallRun(i) {
  const seen = new Set([i]), out = [i];
  for (let q = 0; q < out.length; q++) {
    const x = out[q] % W, y = (out[q] / W) | 0;
    for (const [dx, dy] of DIRS8) {
      if (!inb(x + dx, y + dy)) continue;
      const n = idx(x + dx, y + dy);
      if (wallAt[n] && owner[n] === owner[i] && !seen.has(n)) { seen.add(n); out.push(n); }
    }
  }
  return out;
}
// take your own wall down: one tile of it, or all of it. Nothing comes back
function removeWall(i, all) {
  if (!Number.isInteger(i) || !wallAt[i] || !isMine(i)) return;
  const list = all ? wallRun(i) : [i], [x, y] = tileCenter(i);
  for (const t of list) wallOff(t);
  floatText(x, y - 0.6, `Wall removed: ${list.length} tile${list.length === 1 ? '' : 's'}`, '#ff9a8a');
}
// Every way forward is walled off: the push is over (game.js sends whoever is left home). Both sides hear about it, and an AI
// player leaves that foe alone for a while.
function stoppedByWall(p, C, i) {
  const foe = owner[i] - 1, n = Math.floor(p.budget), at = tileCenter(i), B = (game.bots || []).find(q => q.pid === C.player);
  tell(C.player, `A wall stopped your advance: ${fmtNum(n)} troops go home. Go round it, or break it with ${CFG.wall.hits} missiles on one spot or a nuke.`, { list: true, at });
  tell(foe, `Your wall stopped an advance by ${playerName(C.player)}.`, { list: true, at });
  if (B) (B.walled || (B.walled = {}))[foe] = game.time;
}
// A missile that lands on a wall (or right beside one) takes one hit off that tile and the wall tiles next to it, so a gap up
// to 3 tiles wide opens when they give. { gone, left } (left: more missiles for this spot), or null when no wall was hit.
const wallNear = (x, y) => { for (const [dx, dy] of NEAR8) if (inb(x + dx, y + dy) && wallAt[idx(x + dx, y + dy)]) return idx(x + dx, y + dy); return -1; };
function missileHitsWall(x, y, m) {
  const at = wallNear(Math.floor(x), Math.floor(y));
  if (at < 0) return null;
  let gone = 0, hit = 0;
  for (const [dx, dy] of [[0, 0], ...DIRS4]) {
    const tx = at % W + dx, ty = ((at / W) | 0) + dy, t = inb(tx, ty) ? idx(tx, ty) : -1;
    if (t < 0 || !wallAt[t] || (m.player != null && truceAt(t, m.player))) continue;   // (never a truce partner's)
    hit++;
    if (--wallAt[t] <= 0) { wallAt[t] = 1; wallOff(t, true); gone++; }
  }
  return hit ? { gone, left: wallAt[at] } : null;
}
const missilesWord = n => `${n} more missile${n === 1 ? '' : 's'}`;

// ---------- drawing ----------
// The colours of the stone on each world: [outline, face, top, walkway]
const WALL_STONE = {
  home: ['#2a2e35', '#4d535c', '#aeb5bd', '#828a94'], moon: ['#24262b', '#54575e', '#cfd3d8', '#9a9ea6'], aries: ['#2b1712', '#6b4335', '#d0a58e', '#a0715c'],
  vulcan: ['#151214', '#3d3536', '#9c9292', '#6f6566'], triton: ['#4a3a3c', '#8b7274', '#f0dedb', '#c4a9a7'], hermes: ['#1c1b1a', '#45423e', '#b5afa6', '#827c74'],
};
const WALL_CLOSE = LOD.lines;                              // closer in than this many pixels a tile: battlements and towers, else a thin line
// What is drawn, worked out once and kept until a wall changes: the walls in blocks of 32 x 32 tiles, each with its lines as
// one path (in tiles, so any zoom draws the same one) and its tiles.
let wallCells = [], wallCellsFor = -1;
function wallShapes() {
  if (wallCellsFor === wallVersion) return wallCells;
  wallCellsFor = wallVersion;
  const has = (x, y) => inb(x, y) && wallAt[idx(x, y)] > 0, T = new Map();
  for (const i of wallTiles) {
    const x = i % W, y = (i / W) | 0, near = [];
    // (a slanted link only where the run has no tile beside it: at a corner the straight links say it all)
    for (const [dx, dy] of DIRS8) if (has(x + dx, y + dy) && !(dx && dy && (has(x + dx, y) || has(x, y + dy)))) near.push([dx, dy]);
    const run = near.length === 2 && near[0][0] * near[1][0] + near[0][1] * near[1][1] < 0;   // (on through it, not an end, a corner or a fork)
    T.set(i, { i, x, y, px: x + 0.5, py: y + 0.5, near, run, tower: 0, flat: !near.length || near.some(d => !d[1]) || !near.some(d => !d[0]) });
  }
  // a slanted run is steps of tiles: drawn, it is eased into a straight line
  for (let k = 0; k < 6; k++) {
    const to = [];
    for (const t of T.values()) if (t.run) {
      const a = T.get(idx(t.x + t.near[0][0], t.y + t.near[0][1])), b = T.get(idx(t.x + t.near[1][0], t.y + t.near[1][1]));
      to.push([t, (a.px + b.px + 2 * t.px) / 4, (a.py + b.py + 2 * t.py) / 4]);
    }
    for (const [t, x, y] of to) { t.px = x; t.py = y; }
  }
  // a tower at every end, corner and fork, and one every 8 tiles along a run, clear of those
  const post = (x, y) => { const t = has(x, y) && T.get(idx(x, y)); return t && !t.run; };
  for (const t of T.values()) {
    if (!t.run) { t.tower = 1; continue; }
    if ((t.near[0][0] ? t.x : t.y) % 8) continue;
    t.tower = 1;
    for (let dy = -3; dy <= 3 && t.tower; dy++) for (let dx = -3; dx <= 3; dx++) if (post(t.x + dx, t.y + dy)) { t.tower = 0; break; }
  }
  const cells = new Map();
  for (const t of T.values()) {
    const key = (t.y >> 5) * 4096 + (t.x >> 5);
    let c = cells.get(key);
    if (!c) cells.set(key, c = { w: worldOf(t.i), x0: t.x, y0: t.y, x1: t.x, y1: t.y, path: new Path2D(), tiles: [] });
    c.x0 = Math.min(c.x0, t.x); c.x1 = Math.max(c.x1, t.x); c.y0 = Math.min(c.y0, t.y); c.y1 = Math.max(c.y1, t.y);
    c.tiles.push(t);
    if (!t.near.length) { c.path.moveTo(t.px - 0.01, t.py); c.path.lineTo(t.px + 0.01, t.py); }
    for (const [dx, dy] of t.near) if (dy > 0 || (!dy && dx > 0)) { const o = T.get(idx(t.x + dx, t.y + dy)); c.path.moveTo(t.px, t.py); c.path.lineTo(o.px, o.py); }
  }
  return wallCells = [...cells.values()];
}
// the wall tiles a road or a rail line goes through: a gate is drawn there
let wallGates = new Set(), wallGatesFor = '';
function gatesNow() {
  const key = `${wallVersion}|${roadsAt}|${game.links.length}`;
  if (key === wallGatesFor) return wallGates;
  wallGatesFor = key; wallGates = new Set();
  const through = path => { for (let k = 0; k < path.length; k++) if (wallAt[path[k]] && !(k && k < path.length - 1 && wallAt[path[k - 1]] && wallAt[path[k + 1]])) wallGates.add(path[k]); };
  for (const L of game.links) if (L.kind === 'rail') through(L.path);
  for (const r of roads) {
    if (!r.on.look.roads) continue;
    const path = [];
    for (let k = 0; k + 1 < r.pts.length; k++) {
      const [x0, y0] = r.pts[k], [x1, y1] = r.pts[k + 1], n = Math.abs(x1 - x0) + Math.abs(y1 - y0);
      for (let e = k ? 1 : 0; e <= n; e++) path.push(idx(x0 + Math.sign(x1 - x0) * e, y0 + Math.sign(y1 - y0) * e));
    }
    through(path);
  }
  return wallGates;
}
function drawWalls(z, ranges) {
  if (!wallTiles.size && !wallRubble.size) return;
  const close = zIn(z, WALL_CLOSE);
  const seen = wallShapes().filter(c => inView(c, ranges, 3)), worlds = [...new Set(seen.map(c => c.w))];
  // draw in tiles: the canvas turned and scaled onto world w as it stands on the screen (fn gets which way is down there)
  const on = (w, fn) => {
    const ox = w.x0 + w.size / 2, oy = w.y0 + w.size / 2, [px, py] = toScreen(ox, oy), [ax, ay] = toScreen(ox + 1, oy), [bx, by] = toScreen(ox, oy + 1);
    const a = ax - px, b = ay - py, c = bx - px, d = by - py;
    ctx.save();
    ctx.transform(a, b, c, d, px - a * ox - c * oy, py - b * ox - d * oy);
    fn([b / z, d / z], Math.atan2(b, a));
    ctx.restore();
  };
  const stroke = (cells, width, color, down = null, by = 0, cap = 'round') => {
    ctx.save();
    if (down) ctx.translate(down[0] * by, down[1] * by);
    ctx.lineCap = cap; ctx.lineJoin = 'round'; ctx.lineWidth = width; ctx.strokeStyle = color;
    for (const c of cells) ctx.stroke(c.path);
    ctx.restore();
  };
  if (close < 1) {                                 // from further out: a thin grey line
    ctx.save(); ctx.globalAlpha = zOld(close);
    for (const w of worlds) on(w, () => {
      const cells = seen.filter(c => c.w === w), P = WALL_STONE[w.key] || WALL_STONE.home;
      stroke(cells, Math.max(2.6, z * 0.95) / z, P[0]); stroke(cells, Math.max(1.3, z * 0.5) / z, P[2]);
    });
    ctx.restore();
  }
  if (close <= 0) return;
  withAlpha(zNew(close), () => {
    drawWallRubble(z, ranges, on);
    for (const w of worlds) on(w, (down, turn) => {
      const cells = seen.filter(c => c.w === w), P = WALL_STONE[w.key] || WALL_STONE.home, wide = 0.72, high = 0.3;
      stroke(cells, wide, 'rgba(10,20,20,0.3)', down, high + 0.25);
      stroke(cells, wide + 0.14, P[0], down, high); stroke(cells, wide, P[1], down, high);
      stroke(cells, wide + 0.14, P[0]); stroke(cells, wide, P[3]);
      ctx.save(); ctx.setLineDash([0.27, 0.23]); ctx.lineDashOffset = 0.12;   // battlements: teeth on both edges, then the walkway over the middle
      stroke(cells, wide, P[2], null, 0, 'butt'); ctx.restore();
      stroke(cells, wide * 0.46, P[3], null, 0, 'butt');
      const gates = gatesNow(), up = (t, fn) => { ctx.save(); ctx.translate(t.px, t.py); if (turn) ctx.rotate(-turn); fn(); ctx.restore(); };
      for (const c of cells) for (const t of c.tiles) if (wallAt[t.i] < CFG.wall.hits) up(t, () => drawWallDamage(t, z, P));
      for (const c of cells) for (const t of c.tiles) {
        if (gates.has(t.i)) up(t, () => drawWallGate(t.flat, P));
        else if (t.tower && CFG.wall.hits - wallAt[t.i] < 3) up(t, () => drawWallTower(t, z, P));
      }
    });
  });
}
// (these three draw round 0, 0, in tiles)
function drawWallDamage(t, z, P) {                 // a crack for every hit, and pieces missing once it is going
  const hits = CFG.wall.hits - wallAt[t.i], r = (a, b, c) => hash2(a, b, 900 + c);
  ctx.strokeStyle = 'rgba(18,14,12,0.85)'; ctx.lineWidth = Math.max(1 / z, 0.075); ctx.lineCap = 'round';
  for (let k = 0; k < hits; k++) {
    const u = (r(t.x, t.y, k) - 0.5) * 0.7;
    ctx.beginPath(); ctx.moveTo(u, -0.32);
    for (let j = 1; j < 4; j++) ctx.lineTo(u + (r(t.x + k, t.y, 20 + j) - 0.5) * 0.45, -0.32 + j * 0.24);
    ctx.stroke();
  }
  if (hits < 3) return;
  ctx.fillStyle = P[0];
  for (let k = 0; k < hits - 1; k++) { ctx.beginPath(); ctx.arc((r(t.x, t.y, 40 + k) - 0.5) * 0.8, k % 2 ? 0.3 : -0.3, 0.14 + 0.1 * r(t.x, t.y, 60 + k), 0, 7); ctx.fill(); }
}
function drawWallGate(flat, P) {                   // two posts and the way between them (flat: the wall runs left to right)
  ctx.fillStyle = P[0];
  if (flat) { ctx.fillRect(-0.62, -0.5, 0.3, 1.25); ctx.fillRect(0.32, -0.5, 0.3, 1.25); } else { ctx.fillRect(-0.5, -0.72, 1, 0.42); ctx.fillRect(-0.5, 0.34, 1, 0.56); }
  ctx.fillStyle = P[2];
  if (flat) { ctx.fillRect(-0.57, -0.45, 0.2, 0.8); ctx.fillRect(0.37, -0.45, 0.2, 0.8); } else { ctx.fillRect(-0.44, -0.67, 0.88, 0.24); ctx.fillRect(-0.44, 0.39, 0.88, 0.24); }
  ctx.fillStyle = '#17120e';
  if (flat) ctx.fillRect(-0.3, -0.05, 0.6, 0.72); else ctx.fillRect(-0.44, -0.3, 0.88, 0.64);
}
function drawWallTower(t, z, P) {
  const r = 0.56;
  ctx.fillStyle = P[0]; ctx.fillRect(-r - 0.06, -r - 0.16, 2 * r + 0.12, 2 * r + 0.52);
  ctx.fillStyle = P[1]; ctx.fillRect(-r, r - 0.12, 2 * r, 0.4);
  ctx.fillStyle = P[2]; ctx.fillRect(-r, -r - 0.1, 2 * r, 2 * r);
  ctx.fillStyle = P[3]; ctx.fillRect(-r + 0.2, -r + 0.1, 2 * r - 0.4, 2 * r - 0.4);
  ctx.fillStyle = P[0]; for (const q of [-0.28, 0.2]) ctx.fillRect(q, -r - 0.12, 0.1, 0.13);
  if (!owner[t.i]) return;                         // (no one's: no flag)
  ctx.strokeStyle = '#20242b'; ctx.lineWidth = Math.max(1 / z, 0.08); ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -1.15); ctx.stroke();
  ctx.fillStyle = `rgb(${playerCol(owner[t.i] - 1).slice(0, 3).join(',')})`;
  ctx.beginPath(); ctx.moveTo(0, -1.15); ctx.lineTo(0.58, -0.94); ctx.lineTo(0, -0.7); ctx.fill();
}
// what missiles left of a wall: stones in the gap, fading over two minutes
function drawWallRubble(z, ranges, on) {
  for (const [i, at] of wallRubble) {
    const a = 1 - (game.time - at) / 120, x = i % W, y = (i / W) | 0, w = worldOf(i);
    if (!(a > 0 && a <= 1)) { wallRubble.delete(i); continue; }
    if (!inView({ x0: x, y0: y, x1: x, y1: y }, ranges, 1)) continue;
    const P = WALL_STONE[w.key] || WALL_STONE.home, r = (b, k) => hash2(x + b, y, 940 + k);
    on(w, () => {
      ctx.globalAlpha *= Math.min(1, a * 2);
      ctx.fillStyle = 'rgba(28,24,20,0.42)'; ctx.beginPath(); ctx.ellipse(x + 0.5, y + 0.5, 0.62, 0.5, 0, 0, 7); ctx.fill();
      for (let k = 0; k < 8; k++) {
        const u = x + 0.5 + (r(0, k) - 0.5) * 1.1, v = y + 0.5 + (r(7, k) - 0.5) * 0.85, s = 0.12 + 0.14 * r(13, k);
        ctx.fillStyle = P[0]; ctx.fillRect(u - s * 0.6, v - s * 0.4, s * 1.3, s * 1.25);
        ctx.fillStyle = k % 2 ? P[2] : P[3]; ctx.fillRect(u - s * 0.5, v - s * 0.4, s, s * 0.8);
      }
    });
  }
}
// the wall being placed: its tiles in white, red where it can't stand (all red when it can't be paid for)
function drawWallGhost(z) {
  const st = game.bridgeStart, t = mouse.in ? hoverTile() : null;
  const box = (i, color) => { const [sx, sy] = toScreen(i % W, (i / W) | 0), m = z * 0.14; ctx.fillStyle = color; ctx.fillRect(sx + m, sy + m, z - 2 * m, z - 2 * m); };
  if (st != null) drawBridgeStart(st, z);
  if (!t) return;
  if (st == null) return box(t.i, wallBlock(t.i) ? 'rgba(255,90,75,0.75)' : 'rgba(255,255,255,0.72)');
  const p = wallPlan(st, t.i), dear = p.fresh.length > CFG.wall.maxLen || !!missingFor(p.cost, countryAt(st));
  for (const i of p.tiles) box(i, dear || p.bad.has(i) ? 'rgba(255,90,75,0.75)' : wallAt[i] ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.72)');
}

// ---------- placing one, on this screen ----------
// Walls and bridges are both drawn from one end to the other, with the same clicks and drags (input.js). The first end is
// game.bridgeStart for either.
const isSpan = type => type === 'bridge' || type === 'wall';
const spanPlan = (st, i) => game.tool === 'wall' ? wallPlan(st, i) : bridgePlan(st, i);
const spanClick = i => game.tool === 'wall' ? wallClick(i) : bridgeClick(i);
const wallDrag = 'Press on your own land and drag to draw a wall. Let go to build it.';
function wallClick(i) {
  const st = game.bridgeStart;
  if (st === i) { game.bridgeStart = null; return; }
  if (st == null) {
    const no = wallBlock(i);
    if (no) return toast(no);
    game.bridgeStart = i;
    return toast(say('Now click where the wall should end. Right-click to start somewhere else.', wallDrag));
  }
  const p = wallPlan(st, i), C = countryAt(st), miss = !p.why && missingFor(p.cost, C);
  if (p.why || miss) return toast(p.why || `Not enough ${miss}: this wall costs ${fmtNum(p.cost.stone)} stone`);
  act({ t: 'wall', s: st, i });
  game.bridgeStart = TOUCH || !isMine(i) ? null : i;             // (the next click carries on from here, round a corner)
}
// the tip while the wall tool is out: [html, bad]
function wallTip(t) {
  const P = CFG.wall, st = game.bridgeStart;
  if (st == null) {
    const no = wallBlock(t.i);
    return [`<div class="t">Wall: ${say('click one end', 'press and drag')}</div>
      <div class="${no ? 'r' : 'g'}">${no || say('Start here, then click the other end (or drag to it)', 'Start here, then drag to the other end')}</div>
      <div class="d">${P.stone} stone a tile, at most ${P.maxLen} tiles at a time. Bends around buildings and skips water. Keep both ends clear.</div>`, !!no];
  }
  const p = wallPlan(st, t.i), C = countryAt(st), miss = !p.why && missingFor(p.cost, C), n = p.fresh.length;
  return [`<div class="t">Wall: ${n} tile${n === 1 ? '' : 's'}${p.routed ? ' · Detour' : ''}</div>
    <div class="d">Cost: ${fmtNum(p.cost.stone)} stone${C ? `, paid by ${C.short} (has ${fmtNum(C.res.stone)})` : ''}</div>
    ${p.why || miss ? `<div class="r">${p.why || `Not enough ${miss}`}</div>` : `<div class="g">${say('Click to build it', 'Let go to build it')}</div>`}
    <div class="d">${say('Right-click to start somewhere else', 'Slide back to the start to call it off')}</div>`, !!(p.why || miss)];
}

// ---------- a wall you point at or pick ----------
const WALL_PICKS = {};                             // one object a tile, so the ring and the card know it is still the same one
const wallObj = i => WALL_PICKS[i] || (WALL_PICKS[i] = { wall: true, i });
const wallHealth = i => wallAt[i] >= CFG.wall.hits ? `Undamaged: ${CFG.wall.hits} missiles break it` : `${Cap(missilesWord(wallAt[i]))} break${wallAt[i] === 1 ? 's' : ''} it`;
function cardWall(o, { row, hero, note, button }) {
  const C = countryAt(o.i), n = wallRun(o.i).length, whole = wallAt[o.i] >= CFG.wall.hits;
  hero('Length', `${n} tile${n === 1 ? '' : 's'}`);
  row('This spot', wallHealth(o.i), whole ? 'g' : 'r');
  note('Your own troops, trucks, roads and rail go through. Damage doesn\'t mend: remove a cracked piece and draw it again.');
  if (n > 1) button('Remove this tile', 'wallone');
  button(n > 1 ? `Remove the whole wall (${n} tiles)` : 'Remove this wall', 'wallall');
  return ['Wall', 'wall', C ? C.full : 'No one\'s'];
}
function wallHover(i) {
  const mine = owner[i] === ME + 1;
  return [`<div class="t">Wall</div><div class="${wallAt[i] < CFG.wall.hits ? 'r' : 'd'}">${wallHealth(i)}</div>
    <div class="d">${mine ? 'Yours pass freely. Click it for its card' : owner[i] ? 'Troops and trucks can\'t get through. Go round it, or break it' : 'No one\'s: take the land and it is yours'}</div>`, false];
}
