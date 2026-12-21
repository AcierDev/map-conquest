'use strict';
/*
 * Countries and who owns what.
 * Starting and joining a world, claiming land, borders and their colours, pushes (left-click), names and titles, the old AI
 * nations with their wars, truces, and losing. The AI players of today are in aiplayer.js.
 */

// Spawn on open grassland near the middle of the disk: search the central 35% of the
// radius first, and only widen the search if nothing good is found there.
function chooseSpawn() {
  let best = null, bestScore = -1;
  for (const frac of [0.35, 0.55, 0.8]) {
    for (let t = 0; t < 4000; t++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * DISK.R * frac;
      const x = Math.round(DISK.cx + Math.cos(a) * r), y = Math.round(DISK.cy + Math.sin(a) * r);
      if (x < 14 || y < 14 || x >= W - 14 || y >= H - 14 || biome[idx(x, y)] !== GRASS) continue;
      let grass = 0, tot = 0;
      for (let dy = -12; dy <= 12; dy++) for (let dx = -12; dx <= 12; dx++) {
        if (dx * dx + dy * dy > 144) continue;
        tot++; if (biome[idx(x + dx, y + dy)] === GRASS) grass++;
      }
      // mostly "how much grass around", with a small nudge toward the exact centre
      const score = grass / tot - (r / DISK.R) * 0.05;
      if (score > bestScore) { bestScore = score; best = { x, y }; }
    }
    if (bestScore > 0.85) break;
  }
  return best;
}

// A player joins a shared world: an empire of their own on a free spot, as far from everyone else as can be found,
// with forest and stone in reach if possible. Every screen works it out the same way (simRand is shared there).
const okCol = c => Array.isArray(c) && c.length === 3 && c.every(v => Number.isInteger(v) && v >= 0 && v <= 255) ? c : null;
// a new home for player pid on free land, as far as can be from everyone else: a small country with a village,
// a cabin and a camp. Returns the country (or null: no room anywhere). Joining players start here; so does ?fresh.
// Steps from every tile of the disk to the nearest tile a player owns (null if no player has land)
function playerDistance() {
  const d = new Uint16Array(W * DISK_H).fill(65535), q = new Int32Array(W * DISK_H);
  let qh = 0, qt = 0;
  for (let i = 0; i < W * DISK_H; i++) if (owner[i]) { d[i] = 0; q[qt++] = i; }
  if (!qt) return null;
  while (qh < qt) {
    const i = q[qh++], x = i % W, y = (i / W) | 0, nd = d[i] + 1;
    if (x > 0 && d[i - 1] > nd) { d[i - 1] = nd; q[qt++] = i - 1; }
    if (x < W - 1 && d[i + 1] > nd) { d[i + 1] = nd; q[qt++] = i + 1; }
    if (y > 0 && d[i - W] > nd) { d[i - W] = nd; q[qt++] = i - W; }
    if (y < DISK_H - 1 && d[i + W] > nd) { d[i + W] = nd; q[qt++] = i + W; }
  }
  return d;
}
// New players start close to the others: as near the middle as there's room, with a gap of about SPAWN_GAP tiles
// between their land and the nearest player's (never under SPAWN_MIN_GAP). Late in a game the free land near
// everyone is taken, so a newcomer ends up further out by itself. A player who tapped a spot (at) gets the free
// spot nearest to it instead (within 40 tiles; past that, the usual pick).
const SPAWN_GAP = 22, SPAWN_MIN_GAP = 10;
function spawnFree(x, y, pd) {                     // could a home be founded right here? (the same test foundHome makes)
  const R = CFG.startRadius, Rb = R + 3;
  if (x < Rb || y < Rb || x >= W - Rb || y >= DISK_H - Rb || biome[idx(x, y)] !== GRASS) return 'land';
  if ((x - DISK.cx) ** 2 + (y - DISK.cy) ** 2 > (DISK.R * 0.95) ** 2) return 'land';
  for (let dy = -Rb; dy <= Rb; dy++) for (let dx = -Rb; dx <= Rb; dx++) {
    if (dx * dx + dy * dy > Rb * Rb) continue;
    const i = idx(x + dx, y + dy);
    if (owner[i] || aiOf[i]) return 'taken';
  }
  if (pd && pd[idx(x, y)] - R < SPAWN_MIN_GAP) return 'close';
  return '';
}
function foundHome(pid, at) {
  if (game.players && game.players[pid]) game.players[pid].since = game.time;   // (AI players leave a newcomer alone for a while: aiplayer.js)
  const R = CFG.startRadius, Rb = R + 3;
  const GAP = SPAWN_GAP, MIN_GAP = SPAWN_MIN_GAP, pd = playerDistance();
  const near = at && Number.isFinite(at.x) && Number.isFinite(at.y) && at.y >= 0 && at.y < DISK_H ? at : null;
  const freeDep = (x, y, type) => deposits.find(d => d.type === type && d.tiles.length && (d.cx - x) ** 2 + (d.cy - y) ** 2 < (R - 1) ** 2 && !owner[d.tiles[0]] && !aiOf[d.tiles[0]]);
  let best = null, bs = -Infinity;
  for (let t = 0; t < 2500; t++) {
    const a = simRand() * Math.PI * 2, rr = Math.sqrt(simRand());
    const x = near ? Math.round(near.x + (t ? Math.cos(a) * rr * 40 : 0)) : Math.round(DISK.cx + Math.cos(a) * rr * DISK.R * 0.9);
    const y = near ? Math.round(near.y + (t ? Math.sin(a) * rr * 40 : 0)) : Math.round(DISK.cy + Math.sin(a) * rr * DISK.R * 0.9);
    const r = Math.hypot(x - DISK.cx, y - DISK.cy);
    if (x < Rb || y < Rb || x >= W - Rb || y >= H - Rb || biome[idx(x, y)] !== GRASS) continue;
    if (near && r > DISK.R * 0.95) continue;
    let ok = true, land = 0;
    for (let dy = -Rb; dy <= Rb && ok; dy++) for (let dx = -Rb; dx <= Rb; dx++) {
      if (dx * dx + dy * dy > Rb * Rb) continue;
      const i = idx(x + dx, y + dy);
      if (owner[i] || aiOf[i]) { ok = false; break; }
      if (isLand(i)) land++;
    }
    if (!ok) continue;
    const gap = pd ? pd[idx(x, y)] - R : -1;       // -1: no players on the map yet
    if (gap >= 0 && gap < MIN_GAP) continue;
    const score = near ? -Math.hypot(x - near.x, y - near.y)
      : (gap >= 0 ? -Math.abs(gap - GAP) * 3 : 0) - (r / DISK.R) * 60 + land * 0.2
        + (freeDep(x, y, 'forest') ? 30 : 0) + (freeDep(x, y, 'stone') ? 20 : 0);
    if (score > bs) { bs = score; best = { x, y }; }
    if (near && !t && best) break;                 // the very spot tapped is free
  }
  if (!best && near) return foundHome(pid);        // nothing free near the tap: the usual pick
  if (!best) { asPlayer(pid, () => toast('There is no free land left to start on')); return null; }
  const home = newCountry({ res: { ...CFG.startResources }, player: pid });
  let cap = -1, capD = Infinity;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const d = dx * dx + dy * dy, i = idx(best.x + dx, best.y + dy);
    if (d > R * R || biome[i] === OCEAN) continue;
    claim(i, home.id);
    if (biome[i] === GRASS && depositOf[i] < 0 && d < capD) { capD = d; cap = i; }
  }
  if (cap >= 0) placeBuilding(cap, 'settlement');
  for (const type of ['forest', 'stone']) {        // the start's cabin and camp, like the first player's
    const d = freeDep(best.x, best.y, type) || deposits.find(q => q.type === type && q.tiles.some(t => countryOf[t] === home.id));
    if (!d) continue;
    const mid = t => (t % W - d.cx) ** 2 + (((t / W) | 0) - d.cy) ** 2;
    const t = d.tiles.filter(q => countryOf[q] === home.id && !building[q]).reduce((a, b) => (a < 0 || mid(b) < mid(a) ? b : a), -1);
    if (t >= 0) placeBuilding(t, type === 'forest' ? 'cabin' : 'camp');
  }
  recomputeNetwork();
  const c = liveCountry(home.id);
  if (c) c.people = Math.min(CFG.startPeople, c.cap);
  return c;
}
// This screen's player has nothing left: the You died screen, with Leave (back to the home page) and Rejoin (a fresh
// start in the same world, as a command like any other, so every screen founds the same new home). The world goes on,
// for everyone else, and on the host's screen too when it's the host who is out.
function youDied() {
  if (game.players && game.players[ME] && game.players[ME].pick) return showPick('join');   // still choosing where to start
  game.over = true; game.driving = null; game.flying = null; game.aiming = false; game.tool = null;
  if (typeof setAiming === 'function') try { setAiming(false); } catch (e) { /* not aiming */ }
  document.body.classList.add('dead');           // (the HUD and build bar still show the country you lost: hidden)
  if (document.getElementById('died')) return;
  const d = document.createElement('div');
  d.id = 'died';
  d.innerHTML = `<div class="died-card"><h2>You died</h2><p>Your last settlement has fallen, and your land is free for the taking. The world goes on without you.</p>
    <div class="died-row"><button id="died-leave">Leave</button><button id="died-rejoin" class="go">Rejoin</button></div>
    <button id="died-watch" class="died-watch">Keep watching</button></div>`;
  document.body.appendChild(d);
  $('died-leave').onclick = () => { location.href = '../'; };
  $('died-rejoin').onclick = () => { hideDied(); showPick('rejoin'); };   // tap where to start again
  $('died-watch').onclick = () => d.classList.add('min');
  d.querySelector('.died-card').onclick = e => { if (d.classList.contains('min') && e.target.tagName !== 'BUTTON') d.classList.remove('min'); };
}
function hideDied() { const d = document.getElementById('died'); if (d) d.remove(); document.body.classList.remove('dead'); }
function rejoin(pid, at) {                         // back in, as a fresh player in the same world (same name and colour)
  if (!game.players || !game.players[pid] || myCountries(pid).length) return;
  const c = joinPlayer(pid, game.players[pid], at);
  if (pid !== ME) return;
  if (!c) { pickFailed(); return; }
  game.over = false; hideDied(); hidePick();
  if (typeof flyToCountry === 'function') flyToCountry(c);
}
// pick: a guest who just joined is listed without land, and taps where to start (a 'spawn' command: spawnPlayer)
function joinPlayer(pid, { name, col, pick, quiet } = {}, at) {
  if (!Number.isInteger(pid) || pid < 0 || pid >= SYS || myCountries(pid).length) return;   // (already has an empire)
  (game.players || (game.players = []))[pid] = { name: String(name || `Player ${pid + 1}`).slice(0, 24), col: okCol(col) || PLAYER_COL[pid % PLAYER_COL.length] };
  for (let p = 0; p < pid; p++) if (!game.players[p]) game.players[p] = null;   // (no holes: the array is copied as JSON)
  if (pick) { game.players[pid].pick = 1; return; }
  const c = foundHome(pid, at);
  if (!c) return;
  if (game.peaks) game.peaks[pid] = c ? c.people : 0;
  if (pid === ME && c) game.active = c.id;
  if (!quiet) asPlayer(SYS, () => toast(`${game.players[pid].name} joined the world`, { good: true, at: [c.lx, c.ly] }));
  return c;
}

function spawnPlayer(pid, at) {                    // a player who joined taps where to start: their home is founded there
  const p = game.players && game.players[pid];
  if (!p || !p.pick || myCountries(pid).length) return;
  const c = foundHome(pid, at);
  if (!c) { if (pid === ME) pickFailed(); return; }
  delete p.pick;
  if (game.peaks) game.peaks[pid] = c.people;
  tell(pid, `Welcome to the shared world! This is your empire: ${c.full}. Grow it your own way.`, { good: true });
  asPlayer(SYS, () => toast(`${p.name} joined the world`, { good: true, at: [c.lx, c.ly] }));
  if (pid === ME) { game.active = c.id; hidePick(); flyCam(c.lx, c.ly, CFG.startZoom); }
  return c;
}
const spotOf = cmd => Number.isFinite(cmd.x) && Number.isFinite(cmd.y) ? { x: Math.round(cmd.x), y: Math.round(cmd.y) } : null;

// ---------- choosing where to start (screen-only: only the 'spawn' / 'rejoin' command it sends touches the world) ----------
let picking = null, pickPd = null;
function showPick(mode) {
  if (picking) return;
  picking = { mode, x: null, y: null };
  game.tool = null; game.driving = null;
  if (game.aiming && typeof setAiming === 'function') try { setAiming(false); } catch (e) { /* not aiming */ }
  document.body.classList.add('picking');
  const d = document.createElement('div');
  d.id = 'pick';
  d.innerHTML = `<div class="pick-card"><b>${mode === 'rejoin' ? 'Tap a spot to start again' : 'Tap a spot to start there'}</b>
    <span id="pick-say">Drag to look around. Pick for me puts you close to the other players.</span>
    <div class="pick-row"><button id="pick-auto">Pick for me</button><button id="pick-go" class="go" disabled>Start here</button></div></div>`;
  const m = document.createElement('div');
  m.id = 'pick-mark';
  document.body.append(d, m);
  $('pick-go').onclick = () => sendPick(true);
  $('pick-auto').onclick = () => sendPick(false);
  pickPd = playerDistance();
  const live = game.countries.filter(c => c.alive && c.tiles);
  const cx = live.length ? live.reduce((s, c) => s + c.lx, 0) / live.length : DISK.cx, cy = live.length ? live.reduce((s, c) => s + c.ly, 0) / live.length : DISK.cy;
  flyCam(cx, cy, clamp(Math.min(cw, ch) / 360, 1, 4));
  (function follow() { if (!picking) return; placePickMark(); requestAnimationFrame(follow); })();
}
function placePickMark() {
  const m = $('pick-mark');
  if (!m) return;
  if (picking.x == null) { m.style.display = 'none'; return; }
  const [sx, sy] = toScreen(picking.x + 0.5, picking.y + 0.5), size = Math.max(18, (CFG.startRadius * 2 + 1) * cam.zoom);
  Object.assign(m.style, { display: 'block', left: sx + 'px', top: sy + 'px', width: size + 'px', height: size + 'px' });
}
function setPickSpot(x, y) {
  if (!picking || picking.sent) return;
  picking.x = x; picking.y = y;
  pickPd = playerDistance();
  const why = y >= 0 && y < DISK_H ? spawnFree(x, y, pickPd) : 'land';
  $('pick-mark').className = why ? 'near' : 'ok';
  $('pick-say').textContent = !why ? 'Free land: start here?'
    : why === 'close' ? "Too close to another player: you'll start at the nearest free spot."
    : why === 'taken' ? "Someone owns land here: you'll start at the nearest free spot."
    : "You can only start on grassland: you'll start at the nearest free spot.";
  $('pick-go').disabled = false;
}
function sendPick(useSpot) {
  if (!picking || picking.sent) return;
  picking.sent = true;
  const at = useSpot && picking.x != null ? { x: picking.x, y: picking.y } : {};
  for (const id of ['pick-go', 'pick-auto']) $(id).disabled = true;
  $('pick-say').textContent = 'Founding your first settlement…';
  act({ t: picking.mode === 'rejoin' ? 'rejoin' : 'spawn', ...at });
  setTimeout(() => { if (picking && picking.sent) pickFailed('That took too long. Try again.'); }, 8000);   // (lost on the way)
}
function pickFailed(msg) {
  if (!picking) return;
  picking.sent = false;
  for (const id of ['pick-go', 'pick-auto']) { const b = $(id); if (b) b.disabled = id === 'pick-go' && picking.x == null; }
  const s = $('pick-say'); if (s) s.textContent = msg || 'There is no free land there. Tap another spot.';
}
function hidePick() {
  picking = null;
  for (const id of ['pick', 'pick-mark']) { const e = $(id); if (e) e.remove(); }
  document.body.classList.remove('picking');
}

// ======================================================================
// territory layers
// ======================================================================
// Two 1-px-per-tile layers for each world (made once someone holds land there): a flat tint for every owned tile, and the border
// pixels. Far out, both are drawn (chunky pixel border, like openfront). Close
// up, only the tint is drawn and the border is stroked as thin lines instead.
// Your countries are blue (new colonies too); AI nations use their own colours.
function makeLayer(w) {
  const c = document.createElement('canvas'), S = w.size;
  c.width = c.height = S;
  const g = c.getContext('2d');
  // x0..y1: bounding box of pixels changed since the last upload (only that part is re-uploaded)
  return { c, g, img: g.createImageData(S, S), dirty: true, x0: 0, y0: 0, x1: S - 1, y1: S - 1 };
}
function markDirty(L, x, y) {
  if (!L.dirty) { L.dirty = true; L.x0 = L.x1 = x; L.y0 = L.y1 = y; return; }
  if (x < L.x0) L.x0 = x; if (x > L.x1) L.x1 = x;
  if (y < L.y0) L.y0 = y; if (y > L.y1) L.y1 = y;
}
function flushLayer(L) {
  if (!L.dirty) return;
  L.g.putImageData(L.img, 0, 0, L.x0, L.y0, L.x1 - L.x0 + 1, L.y1 - L.y0 + 1);
  L.dirty = false;
}
const layersOf = w => w.layers || (w.layers = { fill: makeLayer(w), border: makeLayer(w) });
function clearLayers() {                           // nobody holds anything (before painting a loaded world)
  for (const k in WORLD) for (const L of Object.values(WORLD[k].layers || {})) { L.img.data.fill(0); markDirty(L, 0, 0); markDirty(L, L.c.width - 1, L.c.height - 1); }
}
const PIXEL_BORDER_BELOW = 6;   // zoom where the border switches from pixels to lines
const COL = {
  fill: [47, 125, 225, 72], border: [28, 98, 214, 230],
};
// players' colours (player 0 is the blue above); a player who joins a shared world picks one (game.players[p].col)
const PLAYER_COL = [[47, 125, 225], [226, 74, 74], [54, 186, 96], [236, 190, 48], [170, 92, 224], [240, 136, 40], [32, 196, 196], [230, 96, 180]];
const playerCol = p => (game.players && game.players[p] && game.players[p].col) || PLAYER_COL[p % PLAYER_COL.length];
const playerName = p => (game.players && game.players[p] && game.players[p].name) || `Player ${p + 1}`;

// Truce borders: where your land meets the land of a side you have a truce with (a nation or a player), the border
// on both sides is a bright mint green instead of the owners' colours, on your screen only (each player sees their own
// truces). TRUCE_SEEN holds those sides as tile owners: p, owner values (player + 1); n, nation values (aiOf).
const TRUCE_COL = [118, 255, 178];
const TRUCE_SEEN = { key: '', p: new Set(), n: new Set() };
const trucePartner = j => owner[j] ? TRUCE_SEEN.p.has(owner[j]) : !!aiOf[j] && TRUCE_SEEN.n.has(aiOf[j]);
function truceEdge(i, x, y) {                      // (a border tile) does it face the other side of one of your truces?
  if (!TRUCE_SEEN.key) return false;
  const mine = owner[i] === ME + 1;
  if (!mine && !trucePartner(i)) return false;
  for (const [dx, dy] of DIRS4) {
    const nx = x + dx, ny = y + dy;
    if (!inb(nx, ny)) continue;
    const j = idx(nx, ny);
    if (mine ? trucePartner(j) : owner[j] === ME + 1) return true;
  }
  return false;
}
// each frame: when your truces change, repaint the border pixels of your land and theirs (rare: a truce made or broken)
function syncTruceBorders() {
  const me = 'p' + ME, mine = (game.truces || []).filter(k => k.split('|').includes(me)).sort();
  const key = mine.length ? ME + ':' + mine.join(',') : '';
  if (key === TRUCE_SEEN.key) return;
  const P = new Set(), Nn = new Set();
  for (const k of mine) { const s = k.split('|').find(q => q !== me); if (s[0] === 'p') P.add(+s.slice(1) + 1); else Nn.add(+s.slice(1) + 1); }
  const touched = new Set([...TRUCE_SEEN.p, ...P]), touchedN = new Set([...TRUCE_SEEN.n, ...Nn]);
  TRUCE_SEEN.key = key; TRUCE_SEEN.p = P; TRUCE_SEEN.n = Nn;
  for (const [a, b] of LIVED) for (let i = a; i < b; i++) if (owner[i] ? owner[i] === ME + 1 || touched.has(owner[i]) : aiOf[i] && touchedN.has(aiOf[i])) paintTerr(i, true);
}
function paintTerr(i, quiet = false) {             // (quiet: only the colours changed, not who owns it)
  if (!quiet) landTouch(i);                        // every change of hands repaints the tile: the land recompute only redoes these
  const w = worldOf(i), L = layersOf(w), f = L.fill.img.data, b = L.border.img.data;
  const x = i % W, y = (i / W) | 0, lx = x - w.x0, ly = y - w.y0, o = (ly * w.size + lx) * 4;
  markDirty(L.fill, lx, ly); markDirty(L.border, lx, ly);
  if (!owner[i]) {
    const a = aiOf[i];
    if (!a) { f[o + 3] = 0; b[o + 3] = 0; return; }
    const col = game.nations[a - 1].col;
    let edge = false;
    for (const [dx, dy] of DIRS4) {
      const nx = x + dx, ny = y + dy;
      if (!inb(nx, ny) || aiOf[idx(nx, ny)] !== a) { edge = true; break; }
    }
    f[o] = col[0]; f[o + 1] = col[1]; f[o + 2] = col[2]; f[o + 3] = 78;
    if (edge && truceEdge(i, x, y)) { b[o] = TRUCE_COL[0]; b[o + 1] = TRUCE_COL[1]; b[o + 2] = TRUCE_COL[2]; b[o + 3] = 255; }
    else if (edge) { b[o] = col[0] * 0.75; b[o + 1] = col[1] * 0.75; b[o + 2] = col[2] * 0.75; b[o + 3] = 235; } else b[o + 3] = 0;
    return;
  }
  let border = false;
  const me = owner[i];
  for (const [dx, dy] of DIRS4) {
    const nx = x + dx, ny = y + dy;
    if (!inb(nx, ny) || owner[idx(nx, ny)] !== me) { border = true; break; }
  }
  let fc = COL.fill, bc = COL.border;
  if (me > 1) { const p = playerCol(me - 1); fc = [p[0], p[1], p[2], 80]; bc = [p[0] * 0.8, p[1] * 0.8, p[2] * 0.8, 235]; }
  f[o] = fc[0]; f[o + 1] = fc[1]; f[o + 2] = fc[2]; f[o + 3] = fc[3];
  if (border && truceEdge(i, x, y)) bc = [TRUCE_COL[0], TRUCE_COL[1], TRUCE_COL[2], 255];
  if (border) { b[o] = bc[0]; b[o + 1] = bc[1]; b[o + 2] = bc[2]; b[o + 3] = bc[3]; } else b[o + 3] = 0;
}

function claim(i, cid, conquer = false) {
  if (!isLand(i)) return false;
  if (owner[i]) {                                  // another player's land: only taken by force
    if (!conquer || owner[i] === game.countries[cid].player + 1) return false;
    playerLose(i);
  }
  const x = i % W, y = (i / W) | 0;
  if (aiOf[i]) {
    if (!conquer) return false;
    const n = game.nations[aiOf[i] - 1];
    n.tiles--; n.sx -= x; n.sy -= y;
    if (n.tiles) { n.lx = n.sx / n.tiles + 0.5; n.ly = n.sy / n.tiles + 0.5; }
    loseSettlement(i);                             // a city taken: its people are gone, and yours move in
    aiOf[i] = 0;                                   // their buildings on this tile are now yours
    if (!quietTake) { const pid = game.countries[cid].player; provoke(n, pid, 1); if (n.alive) warStat(n, pid).lost++; }
    game.bldDirty = true;
  }
  owner[i] = game.countries[cid].player + 1; livedOn(worldOf(i));
  countryOf[i] = cid;
  game.landDirty = true;                           // the settlement in reach of this tile now holds more
  game.ownedCount++;
  frontier.delete(i);
  paintTerr(i);
  if (game.started) noteClaim(i);
  addTileStats(game.countries[cid], i);
  if (building[i] || (depositOf[i] >= 0 && collectorNear(i))) game.bldDirty = true;   // a deposit's collector may now cover more tiles
  if (bridgeEnd[i]) game.netDirty = true;          // a bridge lands here: it may join this country to the one across
  const me = liveCountry(cid);
  for (const [dx, dy] of DIRS4) {
    const nx = x + dx, ny = y + dy;
    if (!inb(nx, ny)) continue;
    const n = idx(nx, ny);
    if (owner[n]) {
      paintTerr(n); if (owner[n] === owner[i] && liveCountry(countryOf[n]) !== me) game.netDirty = true;   // touching another country of the same player's: they merge (another player's land never does)
      if (owner[n] !== owner[i]) { pfront.add(n); pfront.add(i); }   // another player's border: either side can push into the other
    }
    else { if (aiOf[n]) { paintTerr(n); const foe = game.nations[aiOf[n] - 1]; if (foe.warFront) foe.warFront.add(i); } if (isLand(n)) frontier.add(n); }
  }
  return true;
}

const tileCost = i => CFG.tileCost[landKey(i)];
// per-country tile stats, kept up to date one tile at a time
function resetTileStats(c) {
  c.tiles = 0; c.sx = 0; c.sy = 0; c.box = [Infinity, Infinity, -Infinity, -Infinity];
  c.geo = { coast: 0, mtn: 0, desert: 0, port: 0, ice: 0 };
}
function addTileStats(c, i) {
  const x = i % W, y = (i / W) | 0, b = c.box;
  c.tiles++; c.sx += x; c.sy += y; c.lx = c.sx / c.tiles + 0.5; c.ly = c.sy / c.tiles + 0.5;
  if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y;
  if (biome[i] === MOUNTAIN) c.geo.mtn++; else if (biome[i] === DESERT) c.geo.desert++; else if (biome[i] === ICE) c.geo.ice++;
  if (isCoastal(i)) c.geo.coast++;
}

// ======================================================================
// ======================================================================
// countries: every separate piece of your territory is a country with its own
// name, people and resources. Links move people and cargo between them; when two
// of your countries' borders touch, they merge into one.
// ======================================================================
const netStack = [];                            // tiles still to look at, while recomputeNetwork and releaseCutLand flood
const countryOf = new Int16Array(N).fill(-1);   // which of your countries owns each tile
function countryName(id) {
  const r = mulberry32(Math.floor(hash2(SEED, id + 1, 4242) * 4294967296));
  const short = makeName(r);
  return { short, full: `the Colony of ${short}` };
}
// A country's title grows with its housing (people capacity) and fits its land:
// the Colony of X -> X Harbor / X Hold / X Oasis / X Town -> the Republic of X -> the Federation of X -> the United States of X
const TITLE_TIERS = [
  { cap: 0 },
  { cap: 50, coast: ['{} Harbor', 'Port {}'], mtn: ['{} Hold', '{} Peaks'], desert: ['{} Oasis', '{} Sands'], land: ['{} Town', '{} Crossing', '{} Vale'] },
  { cap: 200, forms: ['the Free State of {}', 'the Republic of {}', 'the Kingdom of {}', 'the Duchy of {}'], coast: ['the Maritime Republic of {}'] },
  { cap: 1000, forms: ['the Federation of {}', 'the {} Commonwealth', 'the Dominion of {}', 'the Union of {}'] },
  { cap: 5000, forms: ['the United States of {}', 'the {} Empire', 'the Grand Union of {}'] },
];
// A colony on another world takes one of its sheet's names, and grows by its titles: Camp Tycho -> Tycho Base -> ... Picked
// once, when it first has land (seeded: the same on every screen).
function colonyName(c) {
  const names = WORLD[c.world].cities.names, used = new Set(game.countries.filter(o => o !== c && o.world === c.world).map(o => o.short));
  const k = Math.floor(hash2(SEED, c.id + 1, 4343) * names.length);
  for (let j = 0; j < names.length; j++) { const nm = names[(k + j) % names.length]; if (!used.has(nm)) return nm; }
  return `${names[k]} ${c.id}`;
}
function titleFor(c) {
  const T = TITLE_TIERS[c.tier], n = Math.max(1, c.tiles), g = c.geo, own = c.world && WORLD[c.world].cities.titles;
  if (own) { const o = own[c.tier]; return o[Math.floor(hash2(SEED, c.id * 7 + c.tier, 5151) * o.length)].replace('{}', c.short); }
  if (c.tier === 0) return `the Colony of ${c.short}`;
  const env = g.port || g.coast / n > 0.06 ? 'coast' : g.mtn / n > 0.4 ? 'mtn' : g.desert / n > 0.4 ? 'desert' : 'land';
  const opts = T.forms ? (env === 'coast' && T.coast ? [...T.forms, ...T.coast] : T.forms) : T[env];
  return opts[Math.floor(hash2(SEED, c.id * 7 + c.tier, 5151) * opts.length)].replace('{}', c.short);
}
function retitle(c, quiet) {
  if (!c.world && c.tiles) { const w = countryWorld(c); c.world = w.key; if (w.cities.names) c.short = colonyName(c); }   // (decided once, saved)
  const full = c.cap ?? c.capBase;                     // housing right now, powered part included
  let tier = c.tier;
  while (tier + 1 < TITLE_TIERS.length && full >= TITLE_TIERS[tier + 1].cap) tier++;
  const grew = tier > c.tier;
  c.tier = tier;                                       // a title never shrinks back
  const old = c.full;
  c.full = titleFor(c);
  if (grew && !quiet && old !== c.full) {
    floatText(c.lx, c.ly - 3, `Now ${c.full}`, '#f2c14e', false, c.player);
  }
}
// ---------- AI nations (v1: static civilizations in their own colours) ----------
const NATION_COLORS = [[214, 64, 69], [156, 89, 209], [232, 140, 40], [38, 166, 154], [219, 90, 160], [150, 115, 70], [120, 170, 60], [200, 190, 60]];
const NATION_FORMS = ['the Empire of {}', 'the {} Horde', 'the Kingdom of {}', 'the {} Sultanate',
  'the Realm of {}', 'the {} Khanate', 'the Theocracy of {}', 'the {} Imperium'];
function nationName(k) {
  const r = mulberry32(Math.floor(hash2(SEED, k + 1, 9191) * 4294967296));
  const short = makeName(r);
  return { short, full: NATION_FORMS[(r() * NATION_FORMS.length) | 0].replace('{}', short) };
}
function spawnNations() {
  const r = mulberry32(Math.floor(hash2(SEED, 77, 31) * 4294967296));
  const A = CFG.ai, centers = [{ x: spawn.x, y: spawn.y }];
  let tries = 0;
  while (game.nations.length < A.count && tries++ < 5000) {
    const x = (r() * W) | 0, y = (r() * DISK_H) | 0, c = idx(x, y);   // (your world's rows only)
    if ((biome[c] !== GRASS && biome[c] !== DESERT) || owner[c] || aiOf[c]) continue;
    if (centers.some(q => (q.x - x) ** 2 + (q.y - y) ** 2 < A.minDist ** 2)) continue;
    const rad = A.radius[0] + r() * (A.radius[1] - A.radius[0]), R = Math.ceil(rad), lm = landmass[c];
    const tiles = [];
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      if (dx * dx + dy * dy > rad * rad || !inb(x + dx, y + dy)) continue;
      const i = idx(x + dx, y + dy);
      if (isLand(i) && !owner[i] && !aiOf[i] && landmass[i] === lm) tiles.push(i);
    }
    if (tiles.length < 60) continue;
    const k = game.nations.length, col = NATION_COLORS[k % NATION_COLORS.length];
    game.nations.push({ id: k, ...nationName(k), col, hex: `rgb(${col.join(',')})`, people: 0, cap: 0, tiles: 0,
      lx: x + 0.5, ly: y + 0.5, alive: true, growth: 0 });
    for (const i of tiles) aiOf[i] = k + 1;
    // their settlements: one at the centre, more (spread as far apart as they'll go) in bigger nations
    const spots = tiles.filter(i => depositOf[i] < 0 && (biome[i] === GRASS || biome[i] === DESERT));
    const d2c = (i, px, py) => (i % W - px) ** 2 + (((i / W) | 0) - py) ** 2;
    const towns = [spots.reduce((a, b) => (d2c(a, x, y) <= d2c(b, x, y) ? a : b))];
    const want = clamp(Math.round(tiles.length / A.tilesPerSettlement), 1, 3);
    while (towns.length < want) {
      const far = i => Math.min(...towns.map(t => d2c(i, t % W, (t / W) | 0)));
      towns.push(spots.reduce((a, b) => (far(a) >= far(b) ? a : b)));
    }
    for (const i of towns) if (!building[i]) placeBuilding(i, 'settlement');
    if (buildingAt(towns[0])) buildingAt(towns[0]).up = 2;   // its capital starts as a Town
    // they start armed: a mortar and a missile silo by the first settlement
    for (const w of ['mortar', 'silo']) { const sp = aiSpot(game.nations[k], towns[0] % W, (towns[0] / W) | 0, 5, r); if (sp >= 0) placeBuilding(sp, w); }
    const seen = new Set();
    for (const i of tiles) {
      const d = depositOf[i];
      if (d < 0 || seen.has(d) || building[i]) continue;
      seen.add(d);
      placeBuilding(i, deposits[d].type === 'forest' ? 'cabin' : 'camp');
    }
    centers.push({ x, y });
  }
  scanNationTiles();
  buildFronts();
  recomputeBuildings();
  for (const n of game.nations) n.people = Math.round(n.cap * (A.fill[0] + r() * (A.fill[1] - A.fill[0])));
  for (let i = 0; i < ND; i++) if (aiOf[i]) paintTerr(i);   // (AI nations are on your world only)
}
// A new world has AI players (aiplayer.js: spawnWorldBots) instead of the old AI nations. generateWorld still lays the
// nations, so every map and every old save stays as it was; a new world then clears them away, land, buildings and
// all, before anyone plays. (Its save has no nations, and loadGame drops them again from the map it loads into.)
function dropNations() {
  const was = [];
  for (let i = 0; i < ND; i++) if (aiOf[i]) { aiOf[i] = 0; was.push(i); }
  for (const i of was) if (building[i]) removeBuilding(i);
  game.nations.length = 0;
  scanNationTiles(); buildFronts(); recomputeBuildings();
  for (const i of was) paintTerr(i);
}
function scanNationTiles() {
  for (const n of game.nations) { n.tiles = 0; n.sx = 0; n.sy = 0; }
  for (let i = 0; i < ND; i++) {
    if (!aiOf[i]) continue;
    const n = game.nations[aiOf[i] - 1];
    n.tiles++; n.sx += i % W; n.sy += (i / W) | 0;
  }
}
function recomputeNations() {
  for (const n of game.nations) { n.cap = 0; n.ironCap = CFG.storage.iron.base; }
  for (const b of game.buildings) if (b.type === 'settlement' && aiOf[b.i]) {
    const n = game.nations[aiOf[b.i] - 1];
    n.cap += settlementCap(b); n.ironCap += CFG.storage.iron.city * levelDef(cityLevel(b)).store * hpShare(b);
  }
  for (const n of game.nations) {
    if (n.tiles) { n.lx = n.sx / n.tiles + 0.5; n.ly = n.sy / n.tiles + 0.5; }
    n.people = Math.min(n.people, n.cap);          // lost land or settlements: the people who lived there are gone
    // (a nation with no land or no city left is wiped out by checkEliminations on the next step, which clears what's
    // left of it and tells everyone: it isn't just marked dead here, or its leftovers would stay on the map)
  }
}
const nationAt = i => (aiOf[i] ? game.nations[aiOf[i] - 1] : null);

// ---------- elimination: an empire with no settlement left anywhere is out of the game ----------
// Checked every step, inside the shared sim, so every screen drops the same empire at the same moment (and a world
// saved with a dead empire's land still lying about cleans itself up on its first step). Settlements of every size
// count, on the disk, on other worlds and on the Moon; vehicles and rockets don't keep an empire alive.
// People live in settlements, so:
// - an AI nation with no city, or no people left (and no soldiers out to come home), is wiped out: land, buildings,
//   raids, name and all;
// - a player's country with no settlement of its own has nowhere for its people to live: they're gone, and so is the
//   country (its land goes back to free land). The player plays on with their other countries; if that was their
//   last settlement anywhere, they're eliminated.
function checkEliminations() {
  if (!game.started) return;
  const natCity = new Uint8Array(game.nations.length), pCity = [], cCity = new Uint8Array(game.countries.length);
  for (const b of game.buildings) {
    if (b.type !== 'settlement') continue;
    if (aiOf[b.i]) natCity[aiOf[b.i] - 1] = 1;
    else if (owner[b.i]) { pCity[owner[b.i] - 1] = 1; const c = countryAt(b.i); if (c) cCity[c.id] = 1; }
  }
  for (const n of game.nations) {
    if (!n.alive) { if (n.tiles > 0) eliminate(n, -1, true); continue; }   // (marked dead with land still lying about: clear it)
    if (!natCity[n.id] || !n.tiles || (n.people < 0.5 && !game.raids.some(r => r.n === n.id && !r.done && r.budget > 0))) eliminate(n, -1);
  }
  const out = new Set();
  for (const c of game.countries) if (c.alive && c.tiles && !pCity[c.player]) out.add(c.player);
  for (const p of [...out].sort((a, b) => a - b)) eliminate(null, p);
  // (someone whose last tile was taken together with their last city holds no country to find above: their rockets and trucks go now)
  for (const v of [...game.flights, ...game.expeditions]) if (!v.done && !myCountries(v.player ?? 0).length) eliminate(null, v.player ?? 0, true);
  // (only once the countries are counted again: while netDirty, a piece cut off may still be filed under its old country)
  if (!game.netDirty) for (const c of game.countries) if (c.alive && c.tiles && !cCity[c.id]) abandonCountry(c);
}
// A player's country with no settlement left: its people had nowhere to live and are gone, troops out on its pushes
// disband, and its land, with everything built on it, goes back to being free land. Shots in the air still land.
function abandonCountry(c) {
  const tiles = [];
  let sx = 0, sy = 0;
  for (const [a, b] of LIVED) for (let i = a; i < b; i++) if (owner[i] && countryOf[i] === c.id) { tiles.push(i); sx += i % W; sy += (i / W) | 0; }
  const at = tiles.length ? [sx / tiles.length + 0.5, sy / tiles.length + 0.5] : [c.lx, c.ly];
  const lost = Math.round(c.people);
  leaveRuins(tiles);                               // its ruins stay, holding its goods, for whoever claims them
  for (const i of tiles) { owner[i] = 0; countryOf[i] = -1; game.ownedCount--; }   // (the land first: see eliminate)
  for (const i of tiles) if (building[i] && building[i] !== BLD_CODE.ruin) removeBuilding(i);
  for (const w of game.pushes) if (liveCountry(w.country) === c) { w.budget = 0; w.done = true; }
  game.routes = game.routes.filter(r => liveCountry(r.colony) !== c);
  c.alive = false; c.people = 0;
  if (game.active === c.id) { const o = myCountries(c.player)[0]; if (o) game.active = o.id; }
  rebuildFrontiers();
  for (const i of tiles) {                         // the freed land and the borders around it
    const x = i % W, y = (i / W) | 0;
    paintTerr(i);
    for (const [dx, dy] of DIRS4) {
      if (!inb(x + dx, y + dy)) continue;
      const k = idx(x + dx, y + dy);
      if (owner[k] || aiOf[k]) paintTerr(k);
    }
  }
  buildFronts();
  const p = c.player;
  if (p === ME || p < BOT_FIRST) asPlayer(SYS, () => toast(p === ME ? `${c.full} lost its last settlement: its ${fmtNum(lost)} ${lost === 1 ? 'person' : 'people'} had nowhere to live, and its land is free again`
    : `${Cap(playerName(p))}'s ${c.full} lost its last settlement and is gone: its land is free for the taking${tiles.some(i => building[i] === BLD_CODE.ruin) ? ', and its ruins hold its goods' : ''}`, p === ME ? { alert: true, at } : { good: true, at }));
  recomputeNetwork();
  game.landDirty = game.bldDirty = true;
}
// Land no settlement holds goes back to being free land. A piece of a nation's or a player's land cut off from every
// one of its cities (by a push, a raid, a blast) is let go here: no city of theirs can reach it, so no one holds it.
// What's built on it stays standing, empty and idle (like ruins), and whoever takes that land next owns it: a power
// plant you captured that a counter-push cuts off is still there to take back. (It used to be torn down, so captured
// buildings at a see-saw front kept vanishing.) A pocket closed in by one player's land is theirs at once, with what
// stands on it (below). (A player's country cut in two stays one country on
// the books, so without this its town-less piece, down to single tiles touching only at their corners, would stay
// forever: specks along a coast. A country with no settlement at all is left to abandonCountry, which says so.)
// Part of the shared sim: it runs every CUT_EVERY seconds of game time (the same steps on every screen, and a saved
// world cleans itself up on its first check after loading). One pass over the map and a flood from each nation city:
// a few milliseconds.
const CUT_EVERY = 2;
function releaseCutLand(dt) {
  if (!game.started) return 0;
  if (Math.floor(game.time / CUT_EVERY) === Math.floor((game.time - dt) / CUT_EVERY)) return 0;
  const cutMark = marked;
  for (const [a, b] of LIVED) cutMark.fill(0, a, b);
  const stack = netStack, side = i => (aiOf[i] ? -aiOf[i] : owner[i]), held = new Set();   // (held: countries with a town)
  let sp = 0;
  for (const b of game.buildings) if (b.type === 'settlement' && (aiOf[b.i] || owner[b.i]) && !cutMark[b.i]) {
    cutMark[b.i] = 1; stack[sp++] = b.i;
    if (!aiOf[b.i] && countryOf[b.i] >= 0) held.add(countryOf[b.i]);
  }
  while (sp) {
    const i = stack[--sp], x = i % W, a = side(i);
    let n;
    if (x > 0 && side(n = i - 1) === a && !cutMark[n]) { cutMark[n] = 1; stack[sp++] = n; }
    if (x < W - 1 && side(n = i + 1) === a && !cutMark[n]) { cutMark[n] = 1; stack[sp++] = n; }
    if (i >= W && side(n = i - W) === a && !cutMark[n]) { cutMark[n] = 1; stack[sp++] = n; }
    if (i < N - W && side(n = i + W) === a && !cutMark[n]) { cutMark[n] = 1; stack[sp++] = n; }
    if (bridgeEnd[i]) for (const n of bridgeEndsOf(i)) if (side(n) === a && !cutMark[n]) { cutMark[n] = 1; stack[sp++] = n; }   // over a bridge
  }
  const freed = [];
  let nat = false;
  for (const [a, b] of LIVED) for (let i = a; i < b; i++) {
    if (cutMark[i]) continue;
    if (aiOf[i]) { freed.push(i); nat = true; }
    else if (owner[i] && held.has(countryOf[i])) freed.push(i);   // (a player's piece; a country with no town at all: abandonCountry)
  }
  if (!freed.length) return 0;
  for (const i of freed) {                         // (the land first: see eliminate)
    if (owner[i]) { owner[i] = 0; countryOf[i] = -1; game.ownedCount--; game.netDirty = true; }   // (its country is recounted)
    aiOf[i] = 0;
  }
  for (const i of freed) if (building[i]) cutLines(i);   // (its buildings stay, for whoever takes the land)
  // A freed pocket closed in by one player's land (and the sea), like a speck in a notch of your coast, is theirs:
  // a hole in their land they could only fill tile by tile otherwise. A pocket that touches anyone else, or free land,
  // stays free. (cutMark: 2 = freed, 3 = already looked at; in ascending tile order, so every screen does the same.)
  for (const i of freed) cutMark[i] = 2;
  const pocket = [];
  for (const s0 of freed) {
    if (cutMark[s0] !== 2) continue;
    pocket.length = 0; cutMark[s0] = 3; pocket.push(s0);
    let by = 0, cid = -1, open = false;
    for (let q = 0; q < pocket.length; q++) {
      const i = pocket[q], x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of DIRS4) {
        if (!inb(x + dx, y + dy)) continue;
        const n = idx(x + dx, y + dy);
        if (cutMark[n] === 2) { cutMark[n] = 3; pocket.push(n); continue; }
        if (cutMark[n] === 3) continue;
        if (owner[n]) { if (!by) { by = owner[n]; cid = countryOf[n]; } else if (owner[n] !== by) open = true; }
        else if (aiOf[n] || isLand(n)) open = true;   // a nation, or free land: not closed in
      }
    }
    const c = !open && by ? liveCountry(cid) : null;
    if (c && c.player === by - 1) for (const i of [...pocket].sort((p1, p2) => p1 - p2)) claim(i, c.id);
  }
  rebuildFrontiers();
  for (const i of freed) {                         // the freed land and the borders around it
    const x = i % W, y = (i / W) | 0;
    paintTerr(i);
    for (const [dx, dy] of DIRS4) {
      if (!inb(x + dx, y + dy)) continue;
      const k = idx(x + dx, y + dy);
      if (owner[k] || aiOf[k]) paintTerr(k);
    }
  }
  buildFronts();
  if (nat) { scanNationTiles(); recomputeNations(); }
  game.landDirty = game.bldDirty = true;
  return freed.length;
}
// An eliminated empire's land goes back to being free land, and everything on it is gone: its buildings, its
// rail lines and sea lanes, its vehicles on the road and at sea, its soldiers on the march and its rockets.
// (Shots already in the air still land.) Its truces end by themselves (see stepTruces).
function eliminate(n, p, quiet = false) {
  const mine = n ? i => aiOf[i] === n.id + 1 : i => owner[i] === p + 1;
  const tiles = [];
  let sx = 0, sy = 0;
  for (const [a, b] of LIVED) for (let i = a; i < b; i++) if (mine(i)) { tiles.push(i); sx += i % W; sy += (i / W) | 0; }
  const at = tiles.length ? [sx / tiles.length + 0.5, sy / tiles.length + 0.5] : n ? [n.lx, n.ly] : null;
  leaveRuins(tiles);                               // its cities stay as ruins, holding its goods, for whoever claims them
  for (const i of tiles) {                         // (the land first: a station that goes after it lays no road home)
    if (owner[i]) { owner[i] = 0; countryOf[i] = -1; game.ownedCount--; }
    aiOf[i] = 0;
  }
  for (const i of tiles) if (building[i] && building[i] !== BLD_CODE.ruin) removeBuilding(i);
  if (n) {
    n.alive = false; n.people = 0; n.cap = 0; n.tiles = 0; n.iron = 0;
    for (const r of game.raids) if (r.n === n.id) r.done = true;
  } else {
    const theirs = id => { const c = game.countries[id]; return !!c && c.player === p; };
    for (const e of game.expeditions) if ((e.player ?? 0) === p) { e.done = true; if (game.driving === e) game.driving = null; }
    for (const w of game.pushes) if (theirs(w.country)) { w.budget = 0; w.done = true; }
    for (const f of game.flights) if ((f.player ?? 0) === p) { f.done = true; if (game.flying === f) game.flying = null; }
    game.routes = game.routes.filter(r => !theirs(r.colony));
    game.selection = p === ME ? [] : game.selection;
  }
  rebuildFrontiers();
  for (const i of tiles) {                         // the freed land and the borders around it
    const x = i % W, y = (i / W) | 0;
    paintTerr(i);
    for (const [dx, dy] of DIRS4) {
      if (!inb(x + dx, y + dy)) continue;
      const k = idx(x + dx, y + dy);
      if (owner[k] || aiOf[k]) paintTerr(k);
    }
  }
  scanNationTiles(); buildFronts(); recomputeNations();
  const name = n ? n.full : playerName(p);
  if (!quiet && (n || p !== ME)) asPlayer(SYS, () => toast(`${Cap(name)} ${n ? 'has been wiped out: its people are gone, and its' : 'was eliminated: their'} land is free for the taking${tiles.some(i => building[i] === BLD_CODE.ruin) ? `. ${n ? 'Its' : 'Their'} ruins hold what ${n ? 'it' : 'they'} had stored: take one and it's your city` : ''}`, { good: true, at }));
  recomputeNetwork();                              // the player's countries have no land left: they're gone (and if it's you, you're out)
  game.landDirty = game.bldDirty = true;
}

// ---------- AI nations, v2: they claim land, found settlements, arm themselves and guard their borders ----------
const freeLand = i => isLand(i) && !owner[i] && !aiOf[i];
// each nation's front: the free land touching its border (entries are re-checked when used, so stale ones are harmless)
function buildFronts() {
  for (const n of game.nations) { n.front = new Set(); n.warFront = new Set(); n.nFront = new Set(); }   // nFront: other nations' tiles touching it   // warFront: your tiles touching its border
  for (let i = 0; i < ND; i++) {
    if (!aiOf[i]) continue;
    const x = i % W, y = (i / W) | 0, f = game.nations[aiOf[i] - 1].front;
    for (const [dx, dy] of DIRS4) {
      if (!inb(x + dx, y + dy)) continue;
      const nb = idx(x + dx, y + dy);
      if (freeLand(nb)) f.add(nb); else if (owner[nb]) game.nations[aiOf[i] - 1].warFront.add(nb);
      else if (aiOf[nb] && aiOf[nb] !== aiOf[i]) game.nations[aiOf[i] - 1].nFront.add(nb);   // another nation's land
    }
  }
}
function aiClaim(n, i) {
  const x = i % W, y = (i / W) | 0;
  aiOf[i] = n.id + 1; n.tiles++; n.sx += x; n.sy += y;
  n.front.delete(i);
  paintTerr(i);
  for (const [dx, dy] of DIRS4) {
    if (!inb(x + dx, y + dy)) continue;
    const nb = idx(x + dx, y + dy);
    if (aiOf[nb]) { paintTerr(nb); if (aiOf[nb] !== n.id + 1) { nFrontOf(n).add(nb); nFrontOf(game.nations[aiOf[nb] - 1]).add(i); } }
    else if (freeLand(nb)) n.front.add(nb); else if (owner[nb]) n.warFront.add(nb);
  }
  game.landDirty = true;
}
// a player loses a tile to another player's push: off its country's books (claim() then gives it to the winner,
// with whatever is built on it). A tile that held two parts of the country together makes it recount.
let lostAlertAt = -1e9;
let quietTake = false;                             // settlers landing on enemy land: taken without a fight (no war, no alert)
function playerLose(i, toNation = false) {
  const x = i % W, y = (i / W) | 0, c = countryAt(i), who = owner[i];
  loseSettlement(i);                               // a city taken: its people are gone, and the winner's move in
  if (building[i]) cutLines(i);                    // the winner keeps the building, but not the loser's supply lines from it
  const own = (dx, dy) => inb(x + dx, y + dy) && owner[idx(x + dx, y + dy)] === who ? 1 : 0;
  const N4 = own(0, -1), E4 = own(1, 0), S4 = own(0, 1), W4 = own(-1, 0);
  let parts = N4 + E4 + S4 + W4;
  if (N4 && E4 && own(1, -1)) parts--;
  if (E4 && S4 && own(1, 1)) parts--;
  if (S4 && W4 && own(-1, 1)) parts--;
  if (W4 && N4 && own(-1, -1)) parts--;
  if (c) {
    c.tiles--; c.sx -= x; c.sy -= y;
    if (c.tiles) { c.lx = c.sx / c.tiles + 0.5; c.ly = c.sy / c.tiles + 0.5; }
    if (biome[i] === MOUNTAIN) c.geo.mtn--; else if (biome[i] === DESERT) c.geo.desert--; else if (biome[i] === ICE) c.geo.ice--;
    if (isCoastal(i)) c.geo.coast--;
  }
  if (!c || !c.tiles || parts > 1 || bridgeEnd[i]) game.netDirty = game.netDirty || 2;   // (a bridge's end: what it joined may part)
  owner[i] = 0; countryOf[i] = -1; game.ownedCount--;
  if (game.started && !toNation && !quietTake && who - 1 === ME && performance.now() - lostAlertAt > 20000) {   // (this screen only, and not every tile)
    lostAlertAt = performance.now();
    asPlayer(SYS, () => toast(`Another player is pushing into ${c ? c.short : 'your land'}! Push back, or shell them.`, { alert: true, at: [x + 0.5, y + 0.5] }));
  }
  game.landDirty = true;                           // (housing catches up within 0.3 s, as for land won: see tick)
  if (building[i] || (depositOf[i] >= 0 && collectorNear(i))) game.bldDirty = true;   // what the collectors work only changes on these
}
// A building changing hands (taken in a push, or left standing on land cut loose): it keeps its type, level, hit points
// and stock, but not its old owner's rail lines, sea lanes, truck routes or a pad's supply run.
function cutLines(i) {
  game.links = game.links.filter(L => L.a !== i && L.b !== i);
  game.routes = game.routes.filter(r => r.home !== i);
}
// a nation takes one of your tiles: the land, and anything built on it, is now theirs
function aiTake(n, i) {
  const x = i % W, y = (i / W) | 0;
  playerLose(i, true);                             // off your books (a captured settlement's people are theirs now)
  aiOf[i] = n.id + 1; n.tiles++; n.sx += x; n.sy += y;
  n.warFront.delete(i);
  paintTerr(i);
  for (const [dx, dy] of DIRS4) {
    if (!inb(x + dx, y + dy)) continue;
    const nb = idx(x + dx, y + dy);
    if (owner[nb]) { paintTerr(nb); n.warFront.add(nb); frontier.add(i); }   // still next to your land: you can push back in
    else if (aiOf[nb]) { paintTerr(nb); if (aiOf[nb] !== n.id + 1) { nFrontOf(n).add(nb); nFrontOf(game.nations[aiOf[nb] - 1]).add(i); } }
    else if (freeLand(nb)) n.front.add(nb);
  }
}
// a clear tile of this nation's within `rad` of a point (or -1)
function aiSpot(n, px, py, rad, rnd = simRand) {
  for (let k = 0; k < 40; k++) {
    const x = Math.round(px + (rnd() - 0.5) * 2 * rad), y = Math.round(py + (rnd() - 0.5) * 2 * rad);
    if (!inb(x, y)) continue;
    const i = idx(x, y);
    if (aiOf[i] === n.id + 1 && !building[i] && depositOf[i] < 0) return i;
  }
  return -1;
}
// ---------- a nation's wars: one per player (n.war[pid]), each with its own memory (n.ws[pid]) ----------
// n.hostile stays as "at war with anyone" (the desync check and the bots read it).
function setWar(n, pid, on) {
  const w = n.war || (n.war = {});
  if (on) w[pid] = 1; else delete w[pid];
  if (n.warn && n.warn.p === pid) n.warn = null;   // (a warning turns into war, or is called off by a truce)
  n.hostile = Object.keys(w).length > 0;
}
// (a war's key: a player's id, or 'n' + the index of another nation; sideKey makes it a side, as truces name them)
const sideKey = k => typeof k === 'string' ? k : 'p' + k;
const atWar = (n, k) => !!(n && n.war && n.war[k]) && !inTruce('n' + n.id, sideKey(k));
// what a nation remembers of its war with player pid, fading by CFG.ai.memDecay every think:
// pain = what it lost (tiles, defenders, shell hits), took = your tiles it took, lost = its tiles you took
function warStat(n, pid) {
  const W = n.ws || (n.ws = {});
  return W[pid] || (W[pid] = { pain: 0, took: 0, lost: 0 });
}
// nation n goes to war with player pid now (attacked: no warning), and says so
// (or with another nation, k = 'n' + its index: then both are at war with each other, and everyone hears of it)
function nationWar(n, k, why) {
  const nat = typeof k === 'string', m = nat ? game.nations[+k.slice(1)] : null;
  if (!n.alive || (nat ? !m || !m.alive || m === n : !(k >= 0 && k < SYS)) || n.war && n.war[k] || inTruce('n' + n.id, sideKey(k))) return;
  setWar(n, k, true);
  if (nat) {
    setWar(m, 'n' + n.id, true);
    aiNote(`⚔ ${Cap(n.full)} has gone to war with ${m.full}${why ? ': ' + why : ''}`, [n.lx, n.ly], true);
  } else {
    tell(k, `${Cap(n.full)} is at war with you${why ? ': ' + why : ''}`, { alert: true, at: [n.lx, n.ly] });
    aiNote(`⚔ ${Cap(n.full)} is at war with ${playerName(k)}${why ? ': ' + why : ''}`, [n.lx, n.ly]);
  }
}
// attacking a nation (taking its land, shelling it) puts it at war with you: from then on its weapons fire at you too.
// `pain`: how much the attack hurt it (it makes the nation keener on a truce: see nationAnswer)
function provoke(n, pid = PID, pain = 0) {
  if (!n || !n.alive || !(pid >= 0 && pid < SYS)) return;
  (n.hitBy || (n.hitBy = {}))[pid] = game.time;    // who attacked it, and when
  if (pain) warStat(n, pid).pain += pain;
  nationWar(n, pid, 'you attacked it');
}
// ---------- truces ----------
// Two sides at truce can't attack each other: no troops into the other's land, no mortars, missiles or nukes,
// and turrets hold fire. A side is a player ('p' + id) or an AI nation ('n' + index). A truce lasts until one side
// breaks it, which everybody hears about. A nation decides an offer by a fixed rule (no dice), so every screen agrees.
// A nation would rather have peace, and a hard war makes it keener (see nationAnswer). `trustSec`: it won't deal with
// a player who broke a truce with it that recently; `nukeSec`: nor just after their nuclear bomb. At war it holds out only
// while it is winning (`winRatio` times stronger and taking more of your land than it loses) or breaking into your city.
// A war is hard for it once its pain (warStat) reaches `hardShare` of its land plus people (at least `hardMin`).
CFG.truce = { fear: 1.25, crush: 3, perTile: 2, perArm: 300, answerSec: 20, coolSec: 60,
              trustSec: 300, nukeSec: 120, winRatio: 2, hardShare: 0.03, hardMin: 15, nationSec: 600 };
const tkey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const inTruce = (a, b) => !!(game.truces && game.truces.includes(tkey(a, b)));
const truceNP = (k, pid) => inTruce('n' + k, 'p' + pid);   // nation k and player pid
// the side whose land tile i is, as seen by player pid (null: free land, or pid's own)
const rivalAt = (i, pid = ME) => aiOf[i] ? 'n' + (aiOf[i] - 1) : owner[i] && owner[i] !== pid + 1 ? 'p' + (owner[i] - 1) : null;
const truceAt = (i, pid) => { const r = rivalAt(i, pid); return !!r && inTruce(r, 'p' + pid); };
const sideName = (s, you = 'you') => s[0] === 'n' ? (game.nations[+s.slice(1)] || {}).full || 'a nation' : +s.slice(1) === ME ? you : playerName(+s.slice(1));
const Cap = t => t.charAt(0).toUpperCase() + t.slice(1);
function sideAlive(s) {
  if (s[0] === 'n') { const n = game.nations[+s.slice(1)]; return !!n && n.alive && n.tiles > 0; }
  return myCountries(+s.slice(1)).length > 0;
}
// strength: people, plus land, plus weapons (mortars, turrets, air defense, silos)
function strengthOf(s) {
  const T = CFG.truce;
  let people = 0, tiles = 0, arms = 0;
  if (s[0] === 'n') {
    const n = game.nations[+s.slice(1)];
    people = n.people; tiles = n.tiles;
    for (const b of game.buildings) if (aiOf[b.i] === n.id + 1 && isMilitary(b)) arms++;
  } else {
    const p = +s.slice(1);
    for (const c of myCountries(p)) { people += c.people; tiles += c.tiles; }
    for (const b of game.buildings) if (owner[b.i] === p + 1 && isMilitary(b)) arms++;
  }
  return people + T.perTile * tiles + T.perArm * arms;
}
// a nation's answer to player pid's offer: [yes, why]
// (or to another nation's, pid = 'n' + its index: the same rule)
function nationAnswer(n, pid) {
  const T = CFG.truce, N = Cap(n.full), ago = k => game.time - ((n[k] || {})[pid] ?? -1e9);
  const nat = typeof pid === 'string', Y = nat ? sideName(pid) : 'you', Ys = nat ? sideName(pid) + "'s" : 'your';
  if (ago('brokeAt') < T.trustSec) return [false, `${N} doesn't trust you: you broke a truce with it ${secs(ago('brokeAt'))} ago`];
  if (ago('nukedAt') < T.nukeSec) return [false, `${N} won't talk peace so soon after your nuclear bomb`];
  const r = strengthOf(sideKey(pid)) / Math.max(1, strengthOf('n' + n.id));
  if (!atWar(n, pid)) {
    if (r >= T.fear) return [true, `${N} fears ${Ys} strength and accepts a truce`];
    // nations would much rather have peace: only one far stronger than you (crush times) turns you down
    if (r <= 1 / T.crush) return [false, `${N} is far stronger than ${Y}, and refuses a truce`];
    return [true, `${N} would rather keep the peace, and accepts a truce`];
  }
  // at war: it wants out of a hard war, and holds out only while it's winning
  const s = warStat(n, pid);
  if (s.pain >= Math.max(T.hardMin, T.hardShare * (n.tiles + n.people))) return [true, `${N} has lost enough in this war, and accepts a truce`];
  if (game.raids.some(w => w.n === n.id && w.p === pid && !w.done && game.time - (w.fightAt ?? -99) < 3))
    return [false, `${N} is breaking into ${Ys} city and won't stop now`];
  if (r <= 1 / T.winRatio && s.took > s.lost + 3) return [false, `${N} is winning this war, and refuses a truce${nat ? '' : '. Try again when the fight turns.'}`];
  if (r >= T.fear) return [true, `${N} fears ${Ys} strength and accepts a truce`];
  return [true, `${N} is tired of the war, and accepts a truce`];
}
function makeTruce(a, b) {
  if (inTruce(a, b)) return;
  game.truces.push(tkey(a, b));
  delete game.truceBroken[tkey(a, b)]; delete game.pwar[tkey(a, b)];
  for (const [x, y] of [[a, b], [b, a]])           // a nation's war with that player is over (it won't pick it up again by itself after)
    if (x[0] === 'n') { const n = game.nations[+x.slice(1)], k = y[0] === 'p' ? +y.slice(1) : y; if (n) { setWar(n, k, false); if (n.ws) delete n.ws[k]; if (n.want && n.want.k === k) n.want = null; } }
  if (a[0] === 'n' && b[0] === 'n') game.truceCool['end:' + tkey(a, b)] = game.time + CFG.truce.nationSec;
  aiNote(`Truce: ${sideName(a)} and ${sideName(b)}`, null);
  game.offers = game.offers.filter(o => !(tkey('p' + o.from, 'p' + o.to) === tkey(a, b)));
  const at = s => s[0] === 'n' ? [game.nations[+s.slice(1)].lx, game.nations[+s.slice(1)].ly] : null;
  // (yours, or between people: not every truce two AI players make)
  if (heardBy(a, b)) asPlayer(SYS, () => toast(`Truce: ${sideName(a)} and ${sideName(b)} won't attack each other`, { good: true, at: at(a) || at(b) }));
}
function offerTruce(to) {                          // (as PID)
  const me = 'p' + PID, T = CFG.truce;
  if (typeof to !== 'string' || !/^[np]\d+$/.test(to) || to === me || !sideAlive(to) || inTruce(me, to)) return;
  const ck = me + '>' + to, wait = (game.truceCool[ck] || 0) - game.time;
  if (wait > 0) return toast(`Wait ${Math.ceil(wait)} s before offering ${sideName(to)} a truce again`);
  if (to[0] === 'n') {
    const n = game.nations[+to.slice(1)], [yes, why] = nationAnswer(n, PID);
    if (yes) makeTruce(me, to);
    else { game.truceCool[ck] = game.time + T.coolSec; toast(why, { alert: true, at: [n.lx, n.ly] }); }
    return why;
  }
  const p = +to.slice(1);
  if (game.offers.some(o => o.from === PID && o.to === p)) return;
  game.offers.push({ from: PID, to: p, until: game.time + T.answerSec });
  toast(`Truce offered to ${playerName(p)}: waiting for their answer`);
}
function answerTruce(from, yes) {                  // (as PID, the player the offer went to)
  const o = game.offers.find(q => q.from === from && q.to === PID);
  if (!o) return;
  game.offers.splice(game.offers.indexOf(o), 1);
  if (yes) return makeTruce('p' + from, 'p' + PID);
  game.truceCool['p' + from + '>p' + PID] = game.time + CFG.truce.coolSec;
  const who = PID;
  asPlayer(from, () => toast(`${playerName(who)} turned down your truce`, { alert: true }));
}
function breakTruce(to) {                          // (as PID)
  const me = 'p' + PID;
  if (typeof to !== 'string' || !inTruce(me, to)) return;
  game.truces = game.truces.filter(k => k !== tkey(me, to));
  game.truceBroken[tkey(me, to)] = me;
  if (heardBy(me, to)) asPlayer(SYS, () => toast(`${Cap(sideName(me))} broke the truce with ${sideName(to)}`, { alert: true }));
  if (to[0] === 'p') game.pwar[tkey(me, to)] = 1;  // breaking a truce with a player is war: mortars open fire
  else {                                           // a nation you betray remembers it, and goes to war with you
    const n = game.nations[+to.slice(1)];
    if (n) { (n.brokeAt || (n.brokeAt = {}))[PID] = game.time; nationWar(n, PID, 'you broke your truce'); }
  }
}
// declare war on another player: both sides' mortars fire at each other from now on (until a truce)
// news between two sides (wars, truces): everyone hears it when it's theirs or between people; two AI players'
// dealings with each other stay off your screen (with 20 of them it would never stop)
const heardBy = (a, b) => [a, b].includes('p' + ME) || [a, b].every(s => s[0] === 'p' && +s.slice(1) < BOT_FIRST);
function declareWar(to) {                          // (as PID)
  const me = 'p' + PID;
  if (typeof to !== 'string' || to[0] !== 'p' || to === me || inTruce(me, to) || game.pwar[tkey(me, to)] || !sideAlive(to)) return;
  game.pwar[tkey(me, to)] = 1;
  const them = +to.slice(1), who = PID;
  if (heardBy(me, to)) asPlayer(SYS, () => toast(`⚔ ${playerName(who)} has declared war on ${playerName(them)}!`, { alert: true }));   // (everyone hears it, but not AI players' wars with each other)
}
// offers nobody answered in time lapse (and truces with a side that's gone are dropped)
function stepTruces() {
  for (const o of game.offers) if (o.until <= game.time) {
    game.truceCool['p' + o.from + '>p' + o.to] = game.time + CFG.truce.coolSec;
    asPlayer(o.from, () => toast(`${playerName(o.to)} didn't answer your truce offer`));
  }
  if (game.offers.length) game.offers = game.offers.filter(o => o.until > game.time);
  if (game.truces.length) game.truces = game.truces.filter(k => k.split('|').every(sideAlive));
  // a truce between two nations runs out after `nationSec` (one with a player holds until someone breaks it)
  for (const k of game.truces) {
    const until = game.truceCool['end:' + k];
    if (until == null || until > game.time) continue;
    game.truces = game.truces.filter(q => q !== k); delete game.truceCool['end:' + k];
    const [a, b] = k.split('|');
    aiNote(`The truce between ${sideName(a)} and ${sideName(b)} has run out`, null);
    break;                                         // (one a step: the list just changed)
  }
}
function aiThink(n) {
  if (!n.alive || !n.tiles) return;
  for (const k in n.ws || {}) { const s = n.ws[k]; s.pain *= CFG.ai.memDecay; s.took *= CFG.ai.memDecay; s.lost *= CFG.ai.memDecay; }
  const A = CFG.ai, mine = game.buildings.filter(b => aiOf[b.i] === n.id + 1);
  const count = t => mine.reduce((a, b) => a + (b.type === t ? 1 : 0), 0);
  // 1) arm: more weapons as the nation grows, placed by one of its settlements
  const towns = mine.filter(b => b.type === 'settlement');
  const base = towns.length ? towns[(simRand() * towns.length) | 0].i : idx(Math.floor(n.lx), Math.floor(n.ly));
  const want = count('mortar') < Math.min(A.maxMortars, 1 + Math.floor(n.tiles / A.tilesPerMortar)) ? 'mortar'
    : count('silo') < Math.min(A.maxSilos, 1 + Math.floor(n.tiles / A.tilesPerSilo)) ? 'silo'
    : count('turret') < Math.min(A.maxTurrets, Math.floor(n.tiles / A.tilesPerTurret)) ? 'turret'
    : count('airdef') < Math.min(A.maxAirDefs, Math.floor(n.tiles / A.tilesPerAirDef)) ? 'airdef' : null;
  const price = want ? CFG.buildings[want].cost.base.iron || 0 : 0;      // nations only keep iron, so that's the part they pay (the home price, wherever it is)
  if (want && (n.iron || 0) >= price) { const sp = aiSpot(n, base % W, (base / W) | 0, 6); if (sp >= 0) { placeBuilding(sp, want); n.iron -= price; game.bldDirty = true; } }
  // fully armed: upgrade a turret (iron only, as with its cities), up to CFG.turret.aiMaxLevel, once big enough
  else if (!want) {
    const T = CFG.turret, low = mine.find(b => b.type === 'turret' && (b.lvl || 0) + 1 < T.aiMaxLevel), nx = low && T.levels[(low.lvl || 0) + 1];
    if (nx && n.people >= nx.unlock && (n.iron || 0) >= (nx.cost.iron || 0)) { n.iron -= nx.cost.iron || 0; low.lvl = (low.lvl || 0) + 1; }
  }
  // mine: a camp on any iron in its land that nobody works yet
  for (const d of deposits) {
    if (d.type !== 'iron' || !d.tiles.length || aiOf[d.tiles[0]] !== n.id + 1) continue;
    const t = d.tiles.find(q => aiOf[q] === n.id + 1 && !isHarvested(q) && !building[q]);
    if (t !== undefined) { placeBuilding(t, hasCamps(t) ? 'camp' : 'rig'); game.bldDirty = true; break; }
  }
  // grow up: a nearly full nation upgrades its smallest city (paying the iron part of the cost)
  if (n.people >= n.cap * A.upgradeAt && towns.length) {
    const low = towns.reduce((a, b) => (cityLevel(a) <= cityLevel(b) ? a : b)), step = upgradeStep(cityLevel(low), low.i);
    const iron = step ? step.cost.iron || 0 : 0;
    if (step && cityLevel(low) < A.maxLevel && (n.iron || 0) >= iron) { n.iron -= iron; low.up = cityLevel(low) + 1; low.bump = game.time; game.bldDirty = true; }
  }
  // 2) settle: a new settlement where a good patch of its land has none in reach
  const front = [...n.front];
  for (let k = 0; k < 6 && front.length; k++) {
    const f = front[(simRand() * front.length) | 0], x = f % W, y = (f / W) | 0;
    let c = -1;
    for (const [dx, dy] of DIRS4) { const nb = idx(x + dx * 3, y + dy * 3); if (inb(x + dx * 3, y + dy * 3) && aiOf[nb] === n.id + 1) c = nb; }
    if (c < 0 || isServed(c) || building[c] || depositOf[c] >= 0 || crowdingCity(c)) continue;
    if (settlementGain(c).gain >= A.settleGain) { placeBuilding(c, 'settlement'); game.bldDirty = true; break; }
  }
  // 3) expand: spend people on the free land nearest its centre, like a slow, steady push
  if (n.people >= n.cap * A.expandAt && n.tiles < A.maxTiles && front.length) {
    let budget = n.people * A.expandShare, spent = 0;
    const cands = [];
    for (let k = 0; k < 50; k++) {
      const f = front[(simRand() * front.length) | 0];
      if (!freeLand(f)) { n.front.delete(f); continue; }
      cands.push({ f, d: Math.hypot(f % W - n.lx, ((f / W) | 0) - n.ly) + simRand() * 5 });
    }
    n.stuck = cands.length ? 0 : (n.stuck || 0) + 1;
    cands.sort((a, b) => a.d - b.d);
    for (const c of cands) {
      const cost = tileCost(c.f);
      if (!freeLand(c.f) || cost > budget - spent) continue;
      spent += cost; aiClaim(n, c.f);
    }
    n.people -= spent;
  } else if (!front.length) n.stuck = (n.stuck || 0) + 1;
  // 4) war, with one neighbour at a time: a player, or another nation. It needs a reason: it's boxed in, it has no
  // iron and the neighbour holds some near the border, or it's much stronger. The neighbour gets a warning first, and
  // war comes `warnSec` later. (Attacking it is war at once: see provoke.)
  const borders = bordersOf(n), me = 'n' + n.id;
  if (n.warn) {
    const k = n.warn.p, s = sideKey(k);
    if (!borders.has(k) || inTruce(me, s) || atWar(n, k) || !sideAlive(s)) n.warn = null;   // gone, or a truce: called off
    else if (game.time >= n.warn.at + A.warnSec) {
      if (n.warn.why === 'iron') n.want = { k, i: n.warn.dep };   // (its waves head for that iron)
      nationWar(n, k, warWhy(n.warn.why, k));
    }
  } else {
    const boxed = (n.stuck || 0) >= A.boxedThinks, hasFe = hasIron(n), myS = strengthOf(me);
    let pick = null;
    for (const k of borders.keys()) {
      if (atWar(n, k)) continue;
      const nat = typeof k === 'string', r = myS / Math.max(1, strengthOf(sideKey(k)));
      let why = null, dep = -1;
      if (boxed && r >= (nat ? A.boxedRatio : 0)) why = 'boxed';
      else if (!hasFe && r >= 1 && simRand() < A.ironGreed && (dep = ironNear(n, k)) >= 0) why = 'iron';
      else if (r >= A.bullyRatio && simRand() < A.aggression) why = 'weak';
      if (why && (!pick || r > pick.r)) pick = { k, why, r, dep };
    }
    if (pick) {
      const { k, why } = pick;
      n.warn = { p: k, at: game.time, why, dep: pick.dep };
      if (typeof k === 'number') tell(k, `${Cap(n.full)} is massing troops on your border${why === 'boxed' ? ': it has no room left to grow' : why === 'iron' ? ': it wants your iron' : ''}. Offer it a truce, or get ready.`, { alert: true, at: [n.lx, n.ly] });
      aiNote(`${Cap(n.full)} is massing troops on the border of ${sideName(sideKey(k), playerName(k))} (${warWhy(why, 'n')})`, [n.lx, n.ly]);
    }
  }
  // at war with another nation: the side that's hurting asks for a truce now and then, and the other decides by the
  // same rule it uses for a player's offer (see nationAnswer)
  for (const k in n.war || {}) {
    if (k[0] !== 'n') continue;
    const m = game.nations[+k.slice(1)];
    if (!m || !m.alive) { setWar(n, k, false); continue; }
    if (!atWar(n, k)) continue;
    const T = CFG.truce, s = warStat(n, k), ck = me + '>' + k;
    if ((game.truceCool[ck] || 0) > game.time) continue;
    if (s.pain < Math.max(T.hardMin, T.hardShare * (n.tiles + n.people)) && s.lost <= s.took + 3) continue;
    game.truceCool[ck] = game.time + T.coolSec;
    const [yes, why] = nationAnswer(m, me);
    if (yes) makeTruce(me, k);
    else aiNote(`${Cap(n.full)} asks for a truce, but ${why.replace(Cap(m.full), m.full)}`, [m.lx, m.ly]);
  }
  // at war: send a wave of soldiers into the land of someone it's at war with (see raidTarget)
  if (n.people >= n.cap * A.attackAt && game.time - (n.lastRaid ?? -99) >= A.raidEvery && !game.raids.some(r => r.n === n.id)) {
    const foes = [...borders.keys()].filter(k => atWar(n, k));
    if (foes.length) {
      const k = foes[(simRand() * foes.length) | 0], budget = n.people * A.raidShare, t = raidTarget(n, k, budget);
      if (t) {
        n.people -= budget; n.lastRaid = game.time;
        game.raids.push({ n: n.id, p: k, budget, start: budget, work: 0, tx: t.x, ty: t.y, city: t.city, lx: null, ly: null });
        if (typeof k === 'number') tell(k, t.city >= 0 ? `${Cap(n.full)} is marching on your city with ${Math.round(budget)} soldiers! Push back, or shell them.`
          : `${Cap(n.full)} is attacking your border with ${Math.round(budget)} soldiers! Push back to retake your land.`, { alert: true, at: [t.x, t.y] });
        aiNote(`${Cap(n.full)} sends ${Math.round(budget)} soldiers ${t.city >= 0 ? 'against a city of' : t.iron ? 'for the iron of' : 'into the land of'} ${sideName(sideKey(k), playerName(k))}`, [t.x, t.y]);
      }
    }
  }
}
// the reason a nation gives for its war (k: who it's against; 'n' for a nation, a player id for you)
const warWhy = (why, k) => why === 'boxed' ? (typeof k === 'number' ? 'it needs your land' : 'it needs land')
  : why === 'iron' ? (typeof k === 'number' ? 'it wants your iron' : 'it wants iron') : (typeof k === 'number' ? 'it thinks you are weak' : 'it thinks its neighbour is weak');
// does this nation hold any iron?
const hasIron = n => deposits.some(d => d.type === 'iron' && d.tiles.some(t => aiOf[t] === n.id + 1));
// tiles of side k's land (a player id, or 'n' + a nation's index)
const foeTile = k => typeof k === 'string' ? (i => aiOf[i] === +k.slice(1) + 1) : (i => owner[i] === k + 1);
// this nation's border with other nations: their tiles touching it (stale entries are dropped as it looks)
const nFrontOf = n => n.nFront || (n.nFront = new Set());
// a tile of an iron deposit that side k holds within `ironReach` tiles of this nation's border with it (or -1)
function ironNear(n, k) {
  const A = CFG.ai, isFoe = foeTile(k), contact = contactWith(n, k);
  if (!contact.length) return -1;
  for (const d of deposits) {
    if (d.type !== 'iron') continue;
    const t = d.tiles.find(isFoe);
    if (t === undefined) continue;
    const tx = t % W, ty = (t / W) | 0;
    for (const f of contact) if ((f % W - tx) ** 2 + (((f / W) | 0) - ty) ** 2 <= A.ironReach * A.ironReach) return t;
  }
  return -1;
}
// side k's tiles touching this nation's land
function contactWith(n, k) {
  const me = n.id + 1, isFoe = foeTile(k), out = [];
  for (const f of typeof k === 'string' ? nFrontOf(n) : n.warFront) {
    if (!isFoe(f)) continue;
    const x = f % W, y = (f / W) | 0;
    for (const [dx, dy] of DIRS4) if (inb(x + dx, y + dy) && aiOf[idx(x + dx, y + dy)] === me) { out.push(f); break; }
  }
  return out;
}
// who this nation's land touches right now (not those at truce with it): player id, or 'n' + a nation's index ->
// tiles touching. (drops stale entries from its fronts as it looks)
function bordersOf(n) {
  const out = new Map(), me = n.id + 1, nf = nFrontOf(n);
  const touches = f => { const x = f % W, y = (f / W) | 0; for (const [dx, dy] of DIRS4) if (inb(x + dx, y + dy) && aiOf[idx(x + dx, y + dy)] === me) return true; return false; };
  for (const f of n.warFront) {
    if (!owner[f] || !touches(f)) { n.warFront.delete(f); continue; }
    const p = owner[f] - 1;
    if (!truceNP(n.id, p)) out.set(p, (out.get(p) || 0) + 1);
  }
  for (const f of nf) {
    if (!aiOf[f] || aiOf[f] === me || !touches(f)) { nf.delete(f); continue; }
    const k = 'n' + (aiOf[f] - 1);
    if (!inTruce('n' + n.id, k) && game.nations[aiOf[f] - 1].alive) out.set(k, (out.get(k) || 0) + 1);
  }
  return out;
}
// where a wave against side k aims, like a player picking a stretch of the front: a point a few tiles into k's land,
// straight on from a stretch of border picked at random; or the iron it went to war for. Only a city of k's close to
// the border (siegeDist tiles, or siegeFar if the nation is siegeRatio times stronger) is marched on directly.
// { x, y, city: its tile or -1, iron } or null.
function raidTarget(n, k, budget) {
  const A = CFG.ai, contact = contactWith(n, k), isFoe = foeTile(k);
  if (!contact.length) return null;
  const reach = strengthOf('n' + n.id) >= A.siegeRatio * strengthOf(sideKey(k)) ? A.siegeFar : A.siegeDist;
  let city = -1, cd = reach * reach;
  for (const b of game.buildings) {
    if (b.type !== 'settlement' || !isFoe(b.i) || (b.pop || 0) < 0.5) continue;
    const bx = b.i % W, by = (b.i / W) | 0;
    for (const f of contact) { const d = (f % W - bx) ** 2 + (((f / W) | 0) - by) ** 2; if (d < cd) { cd = d; city = b.i; } }
  }
  if (city >= 0) return { x: city % W + 0.5, y: ((city / W) | 0) + 0.5, city };
  if (n.want && n.want.k === k && isFoe(n.want.i)) return { x: n.want.i % W + 0.5, y: ((n.want.i / W) | 0) + 0.5, city: -1, iron: true };
  const f = contact[(simRand() * contact.length) | 0], fx = f % W + 0.5, fy = ((f / W) | 0) + 0.5;
  const dx = fx - n.lx, dy = fy - n.ly, d = Math.sqrt(dx * dx + dy * dy) || 1, go = 6 + Math.sqrt(budget);
  return { x: fx + dx / d * go, y: fy + dy / d * go, city: -1 };
}
// one wave of a nation's soldiers against side r.p, by the same rules as your own pushes (stepPush): the front is
// k's tiles on its border within a band of the one closest to the target, taken a few at a time, preferring tiles its
// land already hugs, so the border moves forward as a wide, ragged front. Cities' people fight it one for one.
// What's left over goes home.
function stepRaid(r, dt) {
  const n = game.nations[r.n], A = CFG.ai;
  if (!n.alive) { r.done = true; return; }
  if (r.p == null || !atWar(n, r.p)) { r.done = true; n.people += Math.max(0, r.budget); return; }   // (a truce since: they go home)
  r.work += CFG.pushWorkPerSec(r.budget) * A.raidSpeed * dt;
  if (r.work < 1) return;
  const nat = typeof r.p === 'string', foeN = nat ? game.nations[+r.p.slice(1)] : null, isFoe = foeTile(r.p);
  const me = n.id + 1, mine = [], src = nat ? nFrontOf(n) : n.warFront;
  let minD = Infinity;
  for (const f of src) {
    if (!isFoe(f)) continue;
    const x = f % W, y = (f / W) | 0;
    let on = 0;
    for (const [dx, dy] of DIRS4) if (inb(x + dx, y + dy) && aiOf[idx(x + dx, y + dy)] === me) on++;
    if (!on) continue;
    const ex = x + 0.5 - r.tx, ey = y + 0.5 - r.ty, d = Math.sqrt(ex * ex + ey * ey);
    mine.push({ f, d, on });
    if (d < minD) minD = d;
  }
  const band = 4 + Math.sqrt(r.start || r.budget) * 1.3, cands = [];
  for (const m of mine) if (m.d <= minD + band) cands.push({ f: m.f, cost: tileCost(m.f), s: (m.d - minD) / band * 1.2 - m.on * 0.45 + simRand() });
  cands.sort((a, b) => a.s - b.s);
  if (r.lx == null && cands.length) { r.lx = cands[0].f % W + 0.5; r.ly = ((cands[0].f / W) | 0) + 0.5; }
  let cheapest = Infinity, guarded = 0;
  for (const c of cands) if (c.cost < cheapest) cheapest = c.cost;
  const cities = allCities(), fought = new Set(), atk = -(n.id + 1), guns = turretsNow(), key = 'n' + n.id;
  r.hit = [];                                      // the front this step: what turrets in reach shoot at
  logFront(r, true);                               // (screen only: the glow along the land it takes)
  for (const c of cands) {
    const g = guardAt(c.f, atk, cities);           // a city's people defend the land in its zone, one for one
    if (g) {
      guarded++;
      if (fought.has(g)) continue;
      fought.add(g);
      const fell = fightCity(g, Math.min(r.budget, r.work), r.p === ME, r.p);
      r.work -= fell; r.budget -= fell; r.hit.push(c.f); r.fightAt = game.time;
      if (foeN && foeN.alive) warStat(foeN, key).pain += fell;
      r.lx = c.f % W + 0.5; r.ly = ((c.f / W) | 0) + 0.5;
      if (r.work < 1 || r.budget < 0.5) break;
      continue;
    }
    if (c.cost > r.budget) continue;
    const work = c.cost / CFG.tileCost.grass * ((guns.length && underGuns(c.f, guns)) || 1);
    if (work > r.work) break;
    r.work -= work; r.budget -= c.cost; r.hit.push(c.f);
    if (nat) { aiCapture(n, c.f); if (foeN.alive) { const s = warStat(foeN, key); s.lost++; s.pain++; } }
    else aiTake(n, c.f);
    warStat(n, r.p).took++;
    r.lx = c.f % W + 0.5; r.ly = ((c.f / W) | 0) + 0.5;
    if (r.work < 1) break;
  }
  if (!cands.length || r.budget < 0.5 || (!guarded && r.budget < cheapest)) { r.done = true; n.people += Math.max(0, r.budget); }   // nowhere left to go, or too few to take a tile
}
// their weapons hold fire at peace, as yours do. At war they fire only at those they're at war with (players or other
// nations), and pick like a player would: the nearest in range of the most pressing kind. First weapons that can hit
// them, and the defenses in front of their own wave; then players' trucks and boats; other defenses; the city their
// wave is marching on; other cities (shells only thin a city's people down to its floor); and, missiles only, the
// rest of the buildings. They pay for every shot in iron, as you do.
function aiFire() {
  const A = CFG.ai;
  let others = null;
  for (const b of game.buildings) {
    const k = aiOf[b.i], def = CFG.buildings[b.type];
    // nations stock only iron and run only the weapons in reloadMult: a captured nuclear silo stays silent
    if (!k || !A.reloadMult[def.weapon] || (b.ready || 0) > game.time) continue;
    const n = game.nations[k - 1], Wp = CFG.weapons[def.weapon];
    if (!n.alive || !n.hostile) continue;          // at peace with everyone: it holds fire
    if ((n.iron || 0) < (shotCost(Wp, b.i).iron || 0)) continue;    // can't afford the shot: same price as yours
    const bx = b.i % W + 0.5, by = ((b.i / W) | 0) + 0.5, side = 'n' + n.id, shell = def.weapon === 'shell';
    const raid = game.raids.find(r => r.n === n.id && !r.done);
    let tgt = null, best = Infinity;
    // the best target in range whose blast reaches no one the nation has a truce with
    const consider = (x, y, tier) => {
      if (worldXY(x, y) !== worldOf(b.i)) return;
      const d = Math.hypot(x - bx, y - by);
      if (d >= Wp.range) return;
      const s = tier * 1000 + d;
      if (s >= best || truceInBlast(x, y, def.weapon, side)) return;
      best = s; tgt = [x, y];
    };
    for (const e of game.expeditions) if (!e.done && atWar(n, e.player ?? 0)) consider(e.x, e.y, 1);
    others = others || game.buildings.filter(q => owner[q.i] || aiOf[q.i]);
    for (const q of others) {
      if (aiOf[q.i] === k) continue;
      const p = owner[q.i] ? owner[q.i] - 1 : 'n' + (aiOf[q.i] - 1), qd = CFG.buildings[q.type];
      if (!atWar(n, p)) continue;
      const [x, y] = tileCenter(q.i);
      let tier;
      if (qd.weapon) tier = 0;
      else if (qd.defense || qd.gun) tier = raid && raid.p === p && raid.lx != null && Math.hypot(x - raid.lx, y - raid.ly) < 15 ? 0 : 2;
      else if (q.type === 'settlement') { tier = raid && raid.p === p && raid.city === q.i ? 3 : 4; }
      else if (shell) continue;
      else tier = 5;
      consider(x, y, tier);
    }
    if (!tgt) continue;
    launchShot(b, tgt[0], tgt[1], def.weapon, n);
    n.iron -= shotCost(Wp, b.i).iron || 0;
    b.rd = Wp.reload * A.reloadMult[def.weapon]; b.ready = game.time + b.rd;
  }
}
// a nation takes another nation's tile (with anything built on it; a city's people there are gone)
function aiCapture(n, i) {
  const x = i % W, y = (i / W) | 0, from = game.nations[aiOf[i] - 1];
  from.tiles--; from.sx -= x; from.sy -= y;
  if (from.tiles) { from.lx = from.sx / from.tiles + 0.5; from.ly = from.sy / from.tiles + 0.5; }
  loseSettlement(i);
  aiOf[i] = n.id + 1; n.tiles++; n.sx += x; n.sy += y;
  nFrontOf(n).delete(i);
  paintTerr(i);
  for (const [dx, dy] of DIRS4) {
    if (!inb(x + dx, y + dy)) continue;
    const nb = idx(x + dx, y + dy);
    if (aiOf[nb]) { paintTerr(nb); if (aiOf[nb] !== n.id + 1) { nFrontOf(n).add(nb); nFrontOf(game.nations[aiOf[nb] - 1]).add(i); } }
    else if (owner[nb]) { paintTerr(nb); n.warFront.add(nb); }
    else if (freeLand(nb)) n.front.add(nb);
  }
  game.landDirty = game.bldDirty = true;
}
// ---------- what the nations do, for watching (the AI test world, ?arena): screen-only, never part of the world ----------
const aiFeed = [];
function aiNote(text, at, loud = false) {
  aiFeed.push({ t: game.time, text, at });
  if (aiFeed.length > 500) aiFeed.splice(0, 100);
  if (loud && !ARENA) asPlayer(SYS, () => toast(text, { at }));
}
// the people defending a nation's tile: those of the city whose zone covers it (0 if none: then it's just land)
const defenseAt = i => { const g = aiOf[i] ? guardAt(i, 1, allCities()) : null; return g ? g.pop : 0; };

const newPower = () => ({ ammo: {}, burners: 0, solar: 0, nukes: 0, fusions: 0, need: 0, rigs: 0, capPow: 0, capReal: 0, workers: 0, drills: 0, pads: 0, padList: [], dockList: [], cities: 0, cityStore: 0, depot: {},
  rigDep: { forest: 0, stone: 0, iron: 0, uranium: 0, helium: 0 }, colDep: { forest: 0, stone: 0, iron: 0, uranium: 0, helium: 0 } });
// people not working a collector: only they can be sent on pushes and expeditions
const freePeople = c => Math.max(0, c.people - c.pw.workers);
function newCountry({ people = 0, res = {}, player = PID } = {}) {
  const id = game.countries.length;
  const c = { id, player, ...countryName(id), people, cap: 0, growth: 0, tier: 0, geo: { coast: 0, mtn: 0, desert: 0, port: 0, ice: 0 }, sx: 0, sy: 0,
    box: [Infinity, Infinity, -Infinity, -Infinity],
    res: { wood: 0, stone: 0, iron: 0, uranium: 0, helium: 0, ...res }, rates: { wood: 0, stone: 0, iron: 0, uranium: 0, helium: 0 },
    ownedDep: { forest: 0, stone: 0, iron: 0, uranium: 0, helium: 0 }, tiles: 0, lx: 0, ly: 0, alive: true, mergedInto: -1,
    capBase: 0, capPow: 0, sat: 1, pw: newPower(), mw: { gen: 0, max: 0, need: 0, burn: 0 } };
  delete c.res.fuel;                               // (old saves: fuel was a country stock; it's only ever in the pads' rockets, saved with them)
  game.countries.push(c);
  return c;
}
function liveCountry(id) {                       // follows merges to the country that exists now
  let c = game.countries[id];
  while (c && !c.alive && c.mergedInto >= 0) c = game.countries[c.mergedInto];
  return c && c.alive ? c : null;
}
const countryAt = i => (owner[i] ? liveCountry(countryOf[i]) : null);
const activeCountry = () => {                     // the country the HUD shows: always one of this screen's player's
  const a = liveCountry(game.active) || liveCountry(0);
  return a && a.player === ME ? a : game.countries.find(c => c.alive && c.player === ME);
};

function mergeCountry(from, into) {
  into.people += from.people;
  for (const r in from.res) into.res[r] += from.res[r];
  from.alive = false; from.mergedInto = into.id; from.people = 0;
  if (game.active === from.id) game.active = into.id;
  asPlayer(into.player, () => toast(`${from.short} has merged into ${into.full}`));
}

function recomputeNetwork() {
  // 1) find the separate pieces of territory
  // (runs whenever countries touch or split, so it's kept tight. comp: which piece each owned tile is in)
  const comp = scratch;
  for (const [a, b] of LIVED) comp.fill(-1, a, b);
  // (a piece is one player's: land of two players that touches stays two pieces)
  let nc = 0, sp = 0;
  const stack = netStack, pieceOwner = [];
  for (const [a, b] of LIVED) for (let s0 = a; s0 < b; s0++) {
    if (!owner[s0] || comp[s0] >= 0) continue;
    const o = owner[s0];
    comp[s0] = nc; stack[sp++] = s0; pieceOwner.push(o);
    while (sp) {
      const i = stack[--sp], x = i % W;
      let n;
      if (x > 0 && owner[n = i - 1] === o && comp[n] < 0) { comp[n] = nc; stack[sp++] = n; }
      if (x < W - 1 && owner[n = i + 1] === o && comp[n] < 0) { comp[n] = nc; stack[sp++] = n; }
      if (i >= W && owner[n = i - W] === o && comp[n] < 0) { comp[n] = nc; stack[sp++] = n; }
      if (i < N - W && owner[n = i + W] === o && comp[n] < 0) { comp[n] = nc; stack[sp++] = n; }
      if (bridgeEnd[i]) for (const n of bridgeEndsOf(i)) if (owner[n] === o && comp[n] < 0) { comp[n] = nc; stack[sp++] = n; }   // over a bridge
    }
    nc++;
  }
  // 2) each piece is one country: whichever owns most of it. Countries that now share a piece merge.
  const tally = Array.from({ length: nc }, () => new Map()), live = new Map();
  // (neighbours along a row are nearly always of one piece and one country: they are counted together, a run at a time)
  let runP = -1, runId = 0, runN = 0;
  const endRun = () => {
    if (!runN) return;
    let k = live.get(runId);
    if (k === undefined) { const c = liveCountry(runId); k = c && c.player === pieceOwner[runP] - 1 ? c.id : -1; live.set(runId, k); }
    const t = tally[runP];
    t.set(k, (t.get(k) || 0) + runN);
  };
  for (const [a, b] of LIVED) for (let i = a; i < b; i++) {
    if (!owner[i]) continue;
    if (comp[i] === runP && countryOf[i] === runId) { runN++; continue; }
    endRun();
    runP = comp[i]; runId = countryOf[i]; runN = 1;
  }
  endRun();
  const pieceCountry = new Int32Array(nc);
  for (let pc = 0; pc < nc; pc++) {
    let best = -1, bestN = -1;
    for (const [k, n] of tally[pc]) if (k >= 0 && (n > bestN || (k === 0 && n === bestN))) { best = k; bestN = n; }
    if (best < 0) best = newCountry({ player: pieceOwner[pc] - 1 }).id;
    for (const [k] of tally[pc]) if (k >= 0 && k !== best && game.countries[k].alive) mergeCountry(game.countries[k], game.countries[best]);
    pieceCountry[pc] = best;
  }
  // 3) relabel tiles and recount every country
  for (const c of game.countries) resetTileStats(c);
  // (what addTileStats does, the whole country at once)
  const sums = new Map(), sumOf = id => { let t = sums.get(id); if (!t) sums.set(id, t = { n: 0, sx: 0, sy: 0, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, coast: 0, mtn: 0, desert: 0, ice: 0 }); return t; };
  let lastP = -1, id = -1, t = null;
  for (const [a, b] of LIVED) for (let i = a; i < b; i++) {
    if (!owner[i]) continue;
    if (comp[i] !== lastP) { lastP = comp[i]; id = pieceCountry[lastP]; t = sumOf(id); }
    countryOf[i] = id;
    const x = i % W, y = (i / W) | 0, g = biome[i];
    t.n++; t.sx += x; t.sy += y;
    if (x < t.x0) t.x0 = x; if (y < t.y0) t.y0 = y; if (x > t.x1) t.x1 = x; if (y > t.y1) t.y1 = y;
    if (g === MOUNTAIN) t.mtn++; else if (g === DESERT) t.desert++; else if (g === ICE) t.ice++;
    if (isCoastal(i)) t.coast++;
  }
  for (const [id, t] of sums) {
    const c = game.countries[id], g = c.geo;
    c.tiles = t.n; c.sx = t.sx; c.sy = t.sy; c.lx = t.sx / t.n + 0.5; c.ly = t.sy / t.n + 0.5;
    c.box = [t.x0, t.y0, t.x1, t.y1];
    g.coast = t.coast; g.mtn = t.mtn; g.desert = t.desert; g.ice = t.ice;
  }
  landFull = true;                                 // tiles may have changed country: the land recompute starts over
  game.netDirty = false;
  if (game.started) for (const c of game.countries) {
    if (!c.alive || c.tiles) continue;               // every tile of it was taken
    c.alive = false; c.people = 0;
    asPlayer(c.player, () => toast(`${c.full} has fallen!`, { alert: true, at: isFinite(c.box[0]) ? [(c.box[0] + c.box[2]) / 2 + 0.5, (c.box[1] + c.box[3]) / 2 + 0.5] : null }));
  }
  if (game.started && !game.over && !myCountries().length) {        // (this screen's player is out; a shared world goes on)
    youDied();
  }
  recomputeBuildings();
}

// everything that depends on buildings (housing, power, workers, collectors, titles, nation housing).
// Only loops the buildings and deposits, so it's cheap enough to run whenever something changes.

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
  if (!Number.isInteger(tx) || !Number.isInteger(ty) || !inb(tx, ty)) return;
  const target = idx(tx, ty), b = biome[target];
  if (b === OCEAN) return toast(`Can't expand into water. Build a port and launch a boat from it.`);
  if (b === LAVA) return toast('That is lava: nobody can hold it. Your land grows round it.');
  if (b === WALL || b === VOID) return toast('Nothing to claim there: that is the edge of the world.');
  if (truceAt(target, PID)) return toast(`You have a truce with ${sideName(rivalAt(target, PID))}: break it first to attack`);
  const { country: src, tile } = nearestCountryTo(tx, ty);
  if (!src) return toast('No border of yours to expand from on this world');
  const n = sendFrom(src, pct);
  if (n < 1) return toast(`${src.short} doesn't have enough people. Wait for them to regrow.`);
  src.people -= n;
  // a colony expanding asks home for people to replace them (see CFG.supply.askPeople); home itself never asks
  const S = CFG.supply;
  if (game.countries.some(c => c.alive && c !== src && c.player === src.player && c.people > src.people))
    src.askPpl = Math.min(S.askPeopleMax, (src.askPpl || 0) + S.askPeople * n);
  const [lx, ly] = tileCenter(tile);
  // `calm`: sent onto land that's no one's. It takes free land only and stops at anyone's border, even a side you're
  // already at war with: only clicking (or tapping) their land itself attacks them (see calmBlock)
  // `foe`: sent onto someone's land. It takes that side's land only: never free land, and never a third side's that
  // lies near the front (it used to take anything in its band, and so started wars with bystanders)
  const foe = rivalAt(target, PID), calm = foe ? undefined : 1;
  game.pushes.push({ id: pushId++, country: src.id, tx, ty, budget: n, start: n, work: 0, mx: null, my: null, lx, ly, calm, foe: foe || undefined });
}
// the side whose land is tile i, at war with you or not: a calm push stops there (null: no one's, go ahead). (A city's
// zone only guards its own side's land, so stopping at the land is enough.)
const calmBlock = (i, pid) => rivalAt(i, pid) || null;
const warWith = (r, pid) => r[0] === 'n' ? atWar(game.nations[+r.slice(1)], pid) : !!game.pwar[tkey('p' + pid, r)] && !inTruce('p' + pid, r);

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
  if (!owner0 || truceAt(idx(p.tx, p.ty), owner0.player)) { p.done = true; return; }   // (a truce since: the push stops)
  const cid = p.country = owner0.id;
  p.work += CFG.pushWorkPerSec(p.budget) * dt;
  const grassCost = CFG.tileCost.grass;
  if (p.work < 1) return;
  // (an AI player's push moves five times a second, by as much as it has worked: dozens go on at once, and looking for
  // the front is most of the cost. Yours moves on every step)
  if ((game.bots || []).some(B => B.pid === owner0.player) && (p.beat = ((p.beat || 0) + 1) % 4)) return;
  // The front: this country's frontier tiles within a band of the closest one to the target.
  // Inside the band, pick randomly (preferring tiles already hugged by territory),
  // so the border advances as a wide, slightly ragged front instead of a spike.
  let minD = Infinity;
  const band = 4 + Math.sqrt(p.start) * 1.3;
  const mine = [], me1 = owner0.player + 1;
  // The border tiles near the target, block by block outward from it (frontier and pfront are TileSets), until a
  // whole ring of blocks lies further than the band past the closest one found: nothing further can make the front.
  // (A tile already further than the band in x or y can't either, since the closest distance only shrinks.)
  const look = i => {
    if (owner[i] === me1) return;
    const x = i % W, y = (i / W) | 0;
    if (Math.abs(x - p.tx) > minD + band || Math.abs(y - p.ty) > minD + band) return;
    let on = 0, ours = false;
    for (let k = 0; k < 4; k++) {                  // (its four neighbours, written out: this runs for every border tile near the target)
      if (k === 0 ? x >= W - 1 : k === 1 ? x < 1 : k === 2 ? i >= N - W : i < W) continue;
      const n = k === 0 ? i + 1 : k === 1 ? i - 1 : k === 2 ? i + W : i - W;
      if (!owner[n]) continue;
      on++;
      if (!ours && owner[n] === me1) { const c = liveCountry(countryOf[n]); if (c && c.id === cid) ours = true; }
    }
    // a bridge from our land lands here: the troops cross it, onto free land or into another player's
    if (bridgeEnd[i]) for (const n of bridgeEndsOf(i)) if (owner[n]) { const c = liveCountry(countryOf[n]); if (c && c.id === cid) { ours = true; on++; } }
    if (!ours) return;
    const d = Math.hypot(x - p.tx, y - p.ty);
    mine.push({ i, d, on });
    if (d < minD) minD = d;
  };
  const bx = Math.floor(p.tx) >> 5, by = Math.floor(p.ty) >> 5, BH = Math.ceil(H / BLK);
  const rMax = Math.max(bx, BLK_W - 1 - bx, by, BH - 1 - by);
  for (let r = 0; r <= rMax; r++) {
    if ((r - 1) * BLK > minD + band) break;
    for (let cy = by - r; cy <= by + r; cy++) {
      if (cy < 0 || cy >= BH) continue;
      const edgeRow = cy === by - r || cy === by + r;
      for (let cx = bx - r; cx <= bx + r; cx += edgeRow ? 1 : 2 * r || 1) {
        if (cx < 0 || cx >= BLK_W) continue;
        const k = cy * BLK_W + cx, f = frontier.blk.get(k), q = pfront.blk.get(k);
        if (f) for (const i of f) look(i);
        if (q) for (const i of q) { if (!owner[i]) pfront.delete(i); else look(i); }   // (stale: no one's now. Our own border tiles stay: they're where the other player pushes into us)
      }
    }
  }
  // the far end of a bridge from our land is on the front too: it's in neither set unless it touches land of someone's
  for (const br of game.bridges) for (const t of [br.s, br.b]) if (isLand(t) && !frontier.has(t) && !pfront.has(t)) look(t);
  mine.sort((a, b) => a.i - b.i);                  // (a fixed order for the dice below, whatever order the sets hold them in)
  const cands = [], cities = allCities();
  for (const m of mine) {
    if (m.d > minD + band || truceAt(m.i, owner0.player)) continue;
    if (p.foe && rivalAt(m.i, owner0.player) !== p.foe) continue;   // an attack takes the land of the side it was sent at, nobody else's
    const r = p.calm ? calmBlock(m.i, owner0.player) : null;
    if (r) { if (!p.stopped) { p.stopped = 1; tell(owner0.player, `Your advance stopped at the border of ${sideName(r)}${warWith(r, owner0.player) ? '' : `: you're at peace`}. ${TOUCH ? 'Tap' : 'Click'} their land to ${warWith(r, owner0.player) ? 'push into' : 'attack'} them.`, { at: [m.i % W + 0.5, ((m.i / W) | 0) + 0.5] }); } continue; }
    cands.push({ i: m.i, s: (m.d - minD) / band * 1.2 - m.on * 0.45 + pushRand() });
  }
  cands.sort((a, b) => a.s - b.s);
  const fought = new Set(), guns = turretsNow();
  let guarded = 0;
  const took = [];
  p.hit = [];                                      // the front this step: what turrets in reach shoot at
  logFront(p, false);                              // (screen only: the glow along the land it takes)
  for (const c of cands) {
    if (owner[c.i] === me1) continue;             // (another player's land can be taken: that's war between you)
    // inside a city's zone: its people stand in the way, and fall one for one with your troops until none are left
    const g = guardAt(c.i, cid + 1, cities);
    if (g) {
      guarded++;
      if (fought.has(g)) continue;
      fought.add(g);
      const foe = nationAt(g.i);
      if (foe) provoke(foe, owner0.player);
      const fell = fightCity(g, Math.min(p.budget, p.work), false, liveCountry(p.country)?.player);
      if (foe && foe.alive) warStat(foe, owner0.player).pain += fell;   // its defenders falling: a hard war for it
      p.work -= fell; p.budget -= fell;
      p.hit.push(c.i);
      if (owner[c.i] && owner[c.i] !== me1) { p.vs = p.vs || []; if (!p.vs.includes(owner[c.i] - 1)) p.vs.push(owner[c.i] - 1); game.pwar[tkey('p' + owner0.player, 'p' + (owner[c.i] - 1))] = 1; }
      const cx = c.i % W + 0.5, cy = ((c.i / W) | 0) + 0.5;
      p.lx = cx; p.ly = cy;
      if (p.work < 1 || p.budget < 0.5) break;
      continue;
    }
    const cost = tileCost(c.i), work = cost / grassCost * ((guns.length && underGuns(c.i, guns)) || 1);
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
  let cheapest = Infinity;
  for (let j = 0; j < Math.min(cands.length, 40); j++) cheapest = Math.min(cheapest, tileCost(cands[j].i));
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

// ---------- fronts: pushes (yours and other players') and raids (a nation's soldiers) ----------
// Screen-only. The land a front took in the last moment glows along its outer rim, thicker and brighter the more
// troops are still pushing there; pushes near each other on screen share one badge with their total (each click
// is its own push, so a big player clicking a few times used to get a pile of overlapping badges).
const FRONT_GLOW = 1.2;                            // seconds a tile's rim glows after it was taken
const BADGE_ZOOM = 4.5;   // troop badges: full size from this zoom in (screen px per tile; map view about 1, region 5);
                          // further out they shrink and fade, gone by half this zoom
const GLOW_IN = 0.12, GLOW_COVER = 0.12;           // seconds a tile's rim takes to light up; and to fade once land beyond it is taken too
const glowTiles = new Map();                       // tile -> { t, own, raid, f }: when its glow starts, whose it is, front
// Every step's list of land a front took, for the glow (screen only: the steps never read it). A frame that ran
// two or three steps used to see only the last one's land, so parts of the rim never lit up.
const frontLog = [];
function logFront(f, raid) { frontLog.push(f, f.hit, raid); if (frontLog.length > 6000) frontLog.splice(0, 3000); }
const frontSeen = new WeakMap();                   // front -> when its last land came in (to spread the next over that time)
const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
function drawFronts() {
  const now = performance.now() / 1000, fronts = [];
  // The land a step took lights up over the time until the next step, not all at once: the tiles in the order the
  // troops took them (closest to the target first), spread over the gap since this front's last land came in
  // (a step, 1/20 s; longer in a shared world, where steps come in bunches over the network).
  if (frontLog.length) {
    const batches = new Map();
    for (let k = 0; k < frontLog.length; k += 3) {
      const f = frontLog[k], hit = frontLog[k + 1];
      if (!hit.length) continue;
      if (!batches.has(f)) batches.set(f, { raid: frontLog[k + 2], list: [] });
      batches.get(f).list.push(hit);
    }
    frontLog.length = 0;
    for (const [f, { raid, list }] of batches) {
      let me1 = 0;
      if (!raid) { const c = liveCountry(f.country); me1 = c ? c.player + 1 : -1; }
      const gap = clamp(now - (frontSeen.get(f) ?? now - 0.05), 0.05, 0.3);
      frontSeen.set(f, now);
      for (let j = 0; j < list.length; j++) {
        const hit = list[j];
        for (let k = 0; k < hit.length; k++) {
          const i = hit[k], own = raid ? aiOf[i] : owner[i];
          if ((raid ? own !== f.n + 1 : own !== me1) || glowTiles.has(i)) continue;
          glowTiles.set(i, { t: now + gap * (j + k / hit.length) / list.length, own, raid, f });
        }
      }
    }
  }
  for (const p of game.pushes) {
    if (p.lx == null) { const [a, b] = nearestFrontier(p.tx, p.ty); p.lx = a; p.ly = b; }
    if (p.mx == null) { p.mx = p.lx; p.my = p.ly; }
    p.mx += (p.lx - p.mx) * 0.15; p.my += (p.ly - p.my) * 0.15;
    const c = liveCountry(p.country), me1 = c ? c.player + 1 : -1;
    fronts.push({ x: p.mx, y: p.my, n: p.budget, key: 'p' + me1 });
  }
  for (const r of game.raids) {
    if (r.lx == null) continue;
    if (r.mx == null) { r.mx = r.lx; r.my = r.ly; }
    r.mx += (r.lx - r.mx) * 0.15; r.my += (r.ly - r.my) * 0.15;
    fronts.push({ x: r.mx, y: r.my, n: r.budget, key: 'n' + r.n, nation: game.nations[r.n] });
  }

  // The glowing rim, drawn in map units (the map can be turned); land on another world in its own units, as it turns.
  // Each side of a lit tile that faces land not (yet) its owner's glows; when the land beyond is taken too, that side
  // fades out as the new tile's rim fades in, so the rim slides outward instead of hopping a tile at a time.
  // Thousands of tiles can glow in a big push: the rectangles are sorted by colour and brightness, so the drawing
  // settings change a few dozen times a frame instead of four times per side, and tiles off screen are skipped.
  if (glowTiles.size) {
    const base = ctx.getTransform(), deg = 180 / Math.PI;
    const earthM = base.translate(cw / 2, ch / 2).rotate(Math.atan2(cam.sin, cam.cos) * deg).scale(cam.zoom).translate(-cam.x, -cam.y);
    const onto = [];                                // by a world's number: its ground on screen
    for (const w of Object.values(WORLD)) { const F = w !== HOME && frameOf(w); onto[w.num] = F ? earthM.translate(F.x, F.y).rotate(Math.atan2(F.s, F.c) * deg).translate(-w.gx, -w.gy) : earthM; }
    const PW = ctx.canvas.width, PH = ctx.canvas.height, pad = 3 * cam.zoom * Math.max(1, base.a) + 4;
    const per = new Map();                         // front -> { f: how strong, b: rim width, hue, core, halo/cores: [rectangles per brightness, 25 for each world, by its number] }
    const add = (L, k, x, y, w, h) => { const R = L[k] || (L[k] = []); R.push(x, y, w, h); };
    const bMin = 1.5 / cam.zoom;
    let sides = 0;                                 // (past a few thousand sides a frame, the rest go without their soft halo)
    for (const [i, g] of glowTiles) {
      const age = now - g.t, cur = g.raid ? aiOf[i] : owner[i];
      if (age > FRONT_GLOW || cur !== g.own) { glowTiles.delete(i); continue; }
      if (age < 0) continue;                       // (its turn to light up hasn't come yet)
      const x = i % W, y = (i / W) | 0, num = worldOf(i).num, M = onto[num];
      const sx = M.a * (x + 0.5) + M.c * (y + 0.5) + M.e, sy = M.b * (x + 0.5) + M.d * (y + 0.5) + M.f;
      if (sx < -pad || sy < -pad || sx > PW + pad || sy > PH + pad) continue;
      let s = per.get(g.f);
      if (!s) {
        const f = Math.min(1, Math.sqrt(Math.max(0, g.f.budget)) / 35);
        s = { f, b: Math.max(0.2 + 0.35 * f, bMin), hue: g.raid ? (game.nations[g.f.n]?.hex || '#e05050') : '#f2c14e', core: g.raid ? '#ffe2dc' : '#fff0be', halo: [], cores: [] };
        per.set(g.f, s);
      }
      const { f, b } = s, a0 = ease(age / GLOW_IN) * (1 - age / FRONT_GLOW), mo = num * 25, O = g.raid ? aiOf : owner;
      let open = 0;
      for (let d = 0; d < 4; d++) {
        const dx = d === 0 ? 1 : d === 1 ? -1 : 0, dy = d === 2 ? 1 : d === 3 ? -1 : 0, nx = x + dx, ny = y + dy;
        let a = a0;
        if (nx >= 0 && ny >= 0 && nx < W && ny < H) {
          const n = i + dx + dy * W;
          if (O[n] === g.own) {
            const h = glowTiles.get(n);            // taken after this one, and its rim is lighting up: this side fades
            if (!h || h.t <= g.t || now - h.t >= GLOW_COVER) continue;
            a *= 1 - ease((now - h.t) / GLOW_COVER);
          }
        }
        open++;
        if (a < 0.03) continue;
        const rx = dx === 1 ? x + 1 - b : x, ry = dy === 1 ? y + 1 - b : y, rw = dx ? b : 1, rh = dy ? b : 1;
        const hb = Math.round(a * (0.3 + 0.2 * f) * 24);
        if (hb && ++sides < 3000) add(s.halo, mo + hb, rx - b, ry - b, rw + 2 * b, rh + 2 * b);
        add(s.cores, mo + Math.round(a * 24), rx, ry, rw, rh);
      }
      // land all round, and whatever lay beyond has stopped fading: nothing left to draw here (its neighbours'
      // sides facing it are done fading too by now)
      if (!open && age > GLOW_COVER) glowTiles.delete(i);
    }
    for (const w of Object.values(WORLD)) {         // your world's glow, then the others', cut to their round edges
      const mo = w.num * 25, any = L => { for (let k = mo; k < mo + 25 && k < L.length; k++) if (L[k]) return true; return false; };
      if (![...per.values()].some(s => any(s.halo) || any(s.cores))) continue;
      if (w !== HOME) clipAway(w); else ctx.save();
      ctx.setTransform(onto[w.num]);               // (setting the transform is slow: once per world)
      for (const part of ['halo', 'cores']) {      // halos first, then the bright cores on top of them
        for (const s of per.values()) {
          const L = s[part];
          ctx.fillStyle = part === 'halo' ? s.hue : s.core;
          for (let k = mo; k < mo + 25 && k < L.length; k++) {
            if (!L[k]) continue;
            ctx.globalAlpha = (k % 25) / 24;
            const R = L[k];
            for (let j = 0; j < R.length; j += 4) ctx.fillRect(R[j], R[j + 1], R[j + 2], R[j + 3]);
          }
        }
      }
      ctx.restore();
    }
  }

  // one badge per front: pushes of the same player (or soldiers of the same nation) close together on screen merge.
  // Zoomed out (whole world, space) there are none: below BADGE_ZOOM they shrink and fade, gone by half of it,
  // so they never cover more of the map than the fight they label.
  const bt = (cam.zoom - BADGE_ZOOM / 2) / (BADGE_ZOOM / 2), bAlpha = ease(bt);
  if (bAlpha <= 0) return;
  const bk = 0.6 + 0.4 * clamp(bt, 0, 1);
  const groups = [], GAP = 220 * bk;
  for (const f of fronts) {
    const [sx, sy] = toScreen(f.x, f.y);
    const g = groups.find(g => g.key === f.key && Math.abs(g.sx - sx) < GAP && Math.abs(g.sy - sy) < GAP * 0.6);
    const n = Math.max(0, f.n), wt = n + 1;          // (troop-weighted middle)
    if (g) { g.sx = (g.sx * g.wt + sx * wt) / (g.wt + wt); g.sy = (g.sy * g.wt + sy * wt) / (g.wt + wt); g.wt += wt; g.n += n; }
    else groups.push({ key: f.key, sx, sy, n, wt, nation: f.nation });
  }
  for (const g of groups) {
    ctx.save();
    ctx.globalAlpha *= bAlpha;
    ctx.translate(g.sx, g.sy - 14 * bk); ctx.scale(bk, bk);
    const w = g.nation
      ? pill(0, 0, `${Math.ceil(g.n)}`, { fg: '#fff', bg: 'rgba(60,16,16,0.92)', border: g.nation.hex, size: 13, bold: 800, dot: g.nation.hex })
      : pill(0, 0, `${Math.ceil(g.n)}`, { fg: '#f2c14e', border: '#f2c14e', size: 13, bold: 800, dot: '#141a25' });
    if (SPR.person.complete) ctx.drawImage(SPR.person, -w / 2 + 3, -9, 18, 18);
    ctx.restore();
  }
}
