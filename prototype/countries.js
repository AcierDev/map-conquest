'use strict';
/*
 * Countries and who owns what.
 * Starting and joining a world, claiming land, borders and their colours, pushes (left-click), names and titles,
 * truces and wars between players, and losing. The AI players are in aiplayer.js.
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
    if (owner[i]) return 'taken';
  }
  if (pd && pd[idx(x, y)] - R < SPAWN_MIN_GAP) return 'close';
  return '';
}
// withDeps: a stone deposit and a forest of its own are laid inside the new land (a new game's players: see lobbyStart)
function foundHome(pid, at, withDeps) {
  if (game.players && game.players[pid]) game.players[pid].since = game.time;   // (AI players leave a newcomer alone for a while: aiplayer.js)
  const R = CFG.startRadius, Rb = R + 3;
  const GAP = SPAWN_GAP, MIN_GAP = SPAWN_MIN_GAP, pd = playerDistance();
  const near = at && Number.isFinite(at.x) && Number.isFinite(at.y) && at.y >= 0 && at.y < DISK_H ? at : null;
  const freeDep = (x, y, type) => deposits.find(d => d.type === type && d.tiles.length && (d.cx - x) ** 2 + (d.cy - y) ** 2 < (R - 1) ** 2 && !owner[d.tiles[0]]);
  let best = null, bs = -Infinity;
  for (let t = 0; t < 2500; t++) {
    const a = simRand() * Math.PI * 2, rr = Math.sqrt(simRand());
    const x = near ? Math.round(near.x + (t ? Math.cos(a) * rr * 40 : 0)) : Math.round(DISK.cx + Math.cos(a) * rr * DISK.R * 0.9);
    const y = near ? Math.round(near.y + (t ? Math.sin(a) * rr * 40 : 0)) : Math.round(DISK.cy + Math.sin(a) * rr * DISK.R * 0.9);
    const r = Math.hypot(x - DISK.cx, y - DISK.cy);
    if (x < Rb || y < Rb || x >= W - Rb || y >= H - Rb || biome[idx(x, y)] !== GRASS) continue;
    if (near && r > DISK.R * 0.95) continue;
    if (nearLobbyPick(x, y, pid)) continue;        // (a new game's waiting phase: a spot someone else picked stays theirs)
    let ok = true, land = 0;
    for (let dy = -Rb; dy <= Rb && ok; dy++) for (let dx = -Rb; dx <= Rb; dx++) {
      if (dx * dx + dy * dy > Rb * Rb) continue;
      const i = idx(x + dx, y + dy);
      if (owner[i]) { ok = false; break; }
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
  if (!best && near) return foundHome(pid, null, withDeps);   // nothing free near the tap: the usual pick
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
  const fresh = {};
  if (withDeps) {                                  // a forest and a stone deposit of its own, inside the land, round the town
    const inHome = i => owner[i] && countryOf[i] === home.id && biome[i] === GRASS && depositOf[i] < 0 && !building[i]
      && ((i % W) - best.x) ** 2 + (((i / W) | 0) - best.y) ** 2 <= (R - 1) ** 2;
    for (const [type, n, tries] of [['forest', 18, [[-5, -1], [5, -1], [-1, 5], [1, -5], [-4, 4], [4, 4]]], ['stone', 12, [[5, 2], [-5, 2], [2, -5], [-2, 5], [4, -4], [-4, -4]]]])
      for (const [dx, dy] of tries) { const d = addExtraDeposit(type, growBlob(best.x + dx, best.y + dy, n, inHome, simRand)); if (d) { fresh[type] = d; break; } }
  }
  for (const type of ['forest', 'stone']) {        // the start's cabin and camp, like the first player's
    const d = fresh[type] || freeDep(best.x, best.y, type) || deposits.find(q => q.type === type && q.tiles.some(t => countryOf[t] === home.id));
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
  if (game.lobby) return showLobby();              // a new game that hasn't started: nobody has land yet
  if (game.players && game.players[ME] && game.players[ME].pick) return showPick('join');   // still choosing where to start
  game.over = true; closeDest(); toggleRides(false); game.flying = null; game.aiming = false; game.tool = null;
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
  if (game.lobby && game.lobby.at) delete game.lobby.at[pid];   // (a seat someone left: not their spot any more)
  if (pick) { game.players[pid].pick = 1; return; }
  const c = foundHome(pid, at);
  if (!c) return;
  if (game.peaks) game.peaks[pid] = c ? c.people : 0;
  if (pid === ME && c) game.active = c.id;
  if (!quiet) asPlayer(SYS, () => toast(`${game.players[pid].name} joined the world`, { list: true, at: [c.lx, c.ly] }));
  return c;
}

function spawnPlayer(pid, at) {                    // a player who joined taps where to start: their home is founded there
  const p = game.players && game.players[pid];
  if (!p || !p.pick || myCountries(pid).length || game.lobby) return;   // (while a new game waits, spots are picked with 'lobbypick')
  const c = foundHome(pid, at);
  if (!c) { if (pid === ME) pickFailed(); return; }
  delete p.pick;
  if (game.peaks) game.peaks[pid] = c.people;
  asPlayer(SYS, () => toast(`${p.name} joined the world`, { list: true, at: [c.lx, c.ly] }));
  if (pid === ME) { game.active = c.id; hidePick(); flyCam(c.lx, c.ly, CFG.startZoom); }
  return c;
}
const spotOf = cmd => Number.isFinite(cmd.x) && Number.isFinite(cmd.y) ? { x: Math.round(cmd.x), y: Math.round(cmd.y) } : null;

// ---------- choosing where to start (screen-only: only the 'spawn' / 'rejoin' command it sends touches the world) ----------
let picking = null, pickPd = null;
function showPick(mode) {
  if (picking) return;
  picking = { mode, x: null, y: null };
  game.tool = null; closeDest(); toggleRides(false);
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
  if (picking && picking.mode === 'lobby') return lobbyTap(x, y);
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
  for (const e of document.querySelectorAll('.lobby-mark')) e.remove();
  document.body.classList.remove('picking');
}

// ======================================================================
// A new game's waiting phase. The world is made and its AI players are on it, but nothing runs yet (simTick waits while
// game.lobby is set: no growth, no AI moves, no goods). Every person in the world, the host too, taps where they want to
// start (a 'lobbypick' command, checked here like any command, so every screen agrees), and everyone sees everyone's
// spot. The host presses Start game (a 'lobbystart' command): each person still here is founded where they picked, with
// a forest and a stone deposit of their own (foundHome withDeps), and whoever didn't pick gets the usual spot.
// Players who join after that choose where to start as always (showPick).   game.lobby = { at: { pid: [x, y] } }
// ======================================================================
const lobbyGap = () => 2 * CFG.startRadius + SPAWN_MIN_GAP;   // between two picks' middles: their lands SPAWN_MIN_GAP apart
const lobbyBot = k => (game.bots || []).some(B => B.pid === k);
const lobbyPeople = () => (game.players || []).map((p, k) => p && !lobbyBot(k) ? k : -1).filter(k => k >= 0);
function nearLobbyPick(x, y, pid) {                // is (x, y) too close to a spot someone else picked?
  const at = game.lobby && game.lobby.at;
  if (!at) return false;
  const g = lobbyGap();
  for (const k in at) if (+k !== pid && Math.hypot(at[k][0] - x, at[k][1] - y) < g) return true;
  return false;
}
let lobbyPdKey = null, lobbyPd = null;
function lobbyWhy(x, y, pid) {                     // why player pid can't start at (x, y) ('': they can)
  if (!Number.isInteger(x) || !Number.isInteger(y) || y < 0 || y >= DISK_H) return 'land';
  const key = `${SEED}/${game.ownedCount}/${game.countries.length}`;   // (while it waits, the land only changes when an AI player is added)
  if (lobbyPdKey !== key) { lobbyPdKey = key; lobbyPd = playerDistance(); }
  return spawnFree(x, y, lobbyPd) || (nearLobbyPick(x, y, pid) ? 'picked' : '');
}
const LOBBY_WHY = {
  land: 'You can only start on open grassland, not on water, mountains or desert, and not at the edge. Tap another spot.',
  taken: 'Someone owns land there. Tap another spot.',
  close: "Too close to an AI player's land. Tap a spot further away.",
  picked: 'Too close to where another player picked. Tap a spot further away.',
};
function lobbyPick(pid, at) {
  const L = game.lobby, p = game.players && game.players[pid];
  if (!L || !p || lobbyBot(pid) || myCountries(pid).length) return;
  if (!at) { delete L.at[pid]; return; }
  const why = lobbyWhy(at.x, at.y, pid);
  if (why) { if (pid === ME) lobbySay(LOBBY_WHY[why], true); return; }
  L.at[pid] = [at.x, at.y];
  if (pid === ME) lobbySay('This is your start. Tap somewhere else to move it, until the game starts.');
}
function lobbyStart(who) {
  const L = game.lobby;
  if (!L) return;
  const here = new Set([0, ...(Array.isArray(who) ? who.filter(Number.isInteger) : [])]);   // the host and the players still here
  const people = lobbyPeople().filter(k => here.has(k) && !myCountries(k).length);
  const order = [...people.filter(k => L.at[k]), ...people.filter(k => !L.at[k])];   // those who picked first, then the usual spot
  for (const pid of order) {
    const a = L.at[pid], c = foundHome(pid, a ? { x: a[0], y: a[1] } : null, true);
    if (!c) continue;
    delete game.players[pid].pick;
    if (game.peaks) game.peaks[pid] = c.people;
  }
  delete game.lobby;
  game.landDirty = game.bldDirty = true;
  // this screen: off you go
  hidePick();
  const c = myCountries(ME)[0];
  if (c) {
    game.active = c.id; game.over = false;
    game.peakPop = Math.max(game.peakPop || 0, c.people);
    checkUnlocks(true); renderNewBadges();
    flyCam(c.lx, c.ly, CFG.startZoom);
  } else if (game.players && game.players[ME] && game.players[ME].pick) showPick('join');
}
// the new world as it opens for its host: the start the world was made with goes (everyone picks their own)
function openLobby() {
  for (let i = 0; i < N; i++) if (owner[i] && countryOf[i] === 0) {
    if (building[i]) removeBuilding(i);
    owner[i] = 0; countryOf[i] = -1; game.ownedCount--;
  }
  const C = game.countries[0];
  if (C) { C.alive = false; C.people = 0; C.tiles = 0; }
  game.lobby = { at: {} };
  game.population = 0;
  rebuildFrontiers();
  clearLayers();
  for (const [a, b] of LIVED) for (let t = a; t < b; t++) if (owner[t]) paintTerr(t);
  recomputeNetwork();
}
// ---------- the waiting phase on this screen (screen-only: only the commands it sends touch the world) ----------
function lobbySay(t, bad) { const s = $('pick-say'); if (s) { s.textContent = t; s.classList.toggle('bad', !!bad); } }
function showLobby() {
  if (!game.lobby || (picking && picking.mode === 'lobby')) return;
  hideDied();
  if (picking) hidePick();
  picking = { mode: 'lobby', x: null, y: null };
  game.tool = null; closeDest(); toggleRides(false);
  if (game.aiming && typeof setAiming === 'function') try { setAiming(false); } catch (e) { /* not aiming */ }
  document.body.classList.add('picking');
  const d = document.createElement('div');
  d.id = 'pick'; d.className = 'lobby';
  d.innerHTML = `<div class="pick-card"><b>Choose where to start</b>
    <span id="pick-say">Tap the map where you want your first town. You get a forest and a stone deposit right next to it. You can move it until the game starts; anyone who hasn't picked by then gets a spot near the others.</span>
    <div id="lobby-who"></div><div class="pick-row" id="lobby-go"></div></div>`;
  const m = document.createElement('div');
  m.id = 'pick-mark';
  document.body.append(d, m);
  const mine = game.lobby.at[ME];
  flyCam(mine ? mine[0] + 0.5 : spawn.x + 0.5, mine ? mine[1] + 0.5 : spawn.y + 0.5, clamp(Math.min(cw, ch) / 360, 1, 4));
  (function follow() { if (!picking || picking.mode !== 'lobby') return; try { lobbyFrame(); } catch (e) { reportError(e); } requestAnimationFrame(follow); })();
}
function lobbyTap(x, y) {
  if (!game.lobby) return;
  const why = lobbyWhy(x, y, ME);
  if (why) { picking.x = x; picking.y = y; lobbySay(LOBBY_WHY[why], true); return; }   // (a dashed ring where it can't go)
  picking.x = null;
  act({ t: 'lobbypick', x, y });
}
function lobbyFrame() {
  const L = game.lobby;
  if (!L) return;
  const people = lobbyPeople(), host = NET.role !== 'guest' && ME === 0, on = NET.here && NET.here(), here = on ? new Set(on) : null;
  const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const bots = (game.bots || []).length;
  const html = people.map(k => {
    const p = game.players[k], away = here && !here.has(k) && k !== ME;
    return `<div class="lw${L.at[k] ? ' ok' : ''}${away ? ' away' : ''}" data-p="${k}"><i style="background:rgb(${p.col.join(',')})"></i><span>${esc(p.name)}${k === ME ? ' (you)' : ''}${k === 0 ? ' · host' : ''}</span><em>${away ? 'left' : L.at[k] ? 'picked ✓' : 'choosing…'}</em></div>`;
  }).join('') + (bots ? `<div class="lw ai">+ ${bots} AI player${bots === 1 ? '' : 's'}, already on the map</div>` : '');
  const w = $('lobby-who');
  if (w && w.dataset.h !== html) { w.dataset.h = html; w.innerHTML = html; }
  if (w && !w.onclick) w.onclick = e => { const r = e.target.closest('[data-p]'); if (r) flyToPlayer(+r.dataset.p); };   // (a name: fly to their spot)
  const g = $('lobby-go'), want = host ? 'host' : 'guest';
  if (g && g.dataset.m !== want) {
    g.dataset.m = want;
    g.innerHTML = host ? `${NET.invite ? '<button id="lobby-invite">Invite friends</button>' : ''}<button id="lobby-start" class="go">Start game</button>`
      : '<div class="lobby-wait">Waiting for the host to start the game…</div>';
    if (host) {
      const inv = $('lobby-invite');
      if (inv) inv.onclick = () => NET.invite();
      $('lobby-start').onclick = () => {
        const b = $('lobby-start');
        b.disabled = true; b.textContent = 'Starting…';
        act({ t: 'lobbystart', who: (NET.here && NET.here()) || [] });
      };
    }
  }
  // every spot picked, in its player's colour with their name; and a dashed ring where this screen tapped and can't start
  const size = Math.max(18, (CFG.startRadius * 2 + 1) * cam.zoom), seen = new Set();
  for (const k in L.at) {
    const p = game.players && game.players[k];
    if (!p) continue;
    seen.add('lm-' + k);
    let e = $('lm-' + k);
    if (!e) { e = document.createElement('div'); e.id = 'lm-' + k; e.className = 'lobby-mark'; e.innerHTML = '<em></em>'; document.body.appendChild(e); }
    const col = `rgb(${p.col.join(',')})`, nm = `${p.name}${+k === ME ? ' (you)' : ''}`;
    if (e.dataset.col !== col) { e.dataset.col = col; e.style.borderColor = col; e.style.background = `rgba(${p.col.join(',')},0.22)`; e.firstChild.style.background = col; }
    if (e.firstChild.textContent !== nm) e.firstChild.textContent = nm;
    const [sx, sy] = toScreen(L.at[k][0] + 0.5, L.at[k][1] + 0.5);
    Object.assign(e.style, { left: sx + 'px', top: sy + 'px', width: size + 'px', height: size + 'px' });
  }
  for (const e of document.querySelectorAll('.lobby-mark')) if (!seen.has(e.id)) e.remove();
  const m = $('pick-mark');
  if (m) {
    if (picking.x == null) m.style.display = 'none';
    else { const [sx, sy] = toScreen(picking.x + 0.5, picking.y + 0.5); m.className = 'near'; Object.assign(m.style, { display: 'block', left: sx + 'px', top: sy + 'px', width: size + 'px', height: size + 'px' }); }
  }
}

// ======================================================================
// territory layers
// ======================================================================
// Two 1-px-per-tile layers for each world (made once someone holds land there): a flat tint for every owned tile, and the border
// pixels. Far out, both are drawn (chunky pixel border, like openfront). Close
// up, only the tint is drawn and the border is stroked as thin lines instead.
// Your countries are blue (new colonies too); other players use their own colours.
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
const LAND_TINT = 108;                             // how strongly a player's colour covers their land (of 255): more, and the ground is hard to read
const COL = {
  fill: [47, 125, 225, 98], border: [28, 98, 214, 230],
};
// people's colours, one a seat (player 0 is the blue above). Computer players have their own, none like these: BOT_COL
const PLAYER_COL = [[47, 125, 225], [226, 74, 74], [54, 186, 96], [236, 190, 48], [170, 92, 224], [240, 136, 40], [32, 196, 196], [230, 96, 180]];
const playerCol = p => (game.players && game.players[p] && game.players[p].col) || PLAYER_COL[p % PLAYER_COL.length];
const playerName = p => (game.players && game.players[p] && game.players[p].name) || `Player ${p + 1}`;

// Truce borders: where your land meets the land of a player you have a truce with, the border on both sides is a
// bright mint green instead of the owners' colours, on your screen only (each player sees their own truces).
// TRUCE_SEEN holds those players as tile owners (player + 1).
const TRUCE_COL = [118, 255, 178];
const TRUCE_SEEN = { key: '', p: new Set() };
const trucePartner = j => !!owner[j] && TRUCE_SEEN.p.has(owner[j]);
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
  const P = new Set();
  for (const k of mine) { const s = k.split('|').find(q => q !== me); P.add(+s.slice(1) + 1); }
  const touched = new Set([...TRUCE_SEEN.p, ...P]);
  TRUCE_SEEN.key = key; TRUCE_SEEN.p = P;
  for (const [a, b] of LIVED) for (let i = a; i < b; i++) if (owner[i] && (owner[i] === ME + 1 || touched.has(owner[i]))) paintTerr(i, true);
}
function paintTerr(i, quiet = false) {             // (quiet: only the colours changed, not who owns it)
  if (!quiet) landTouch(i);                        // every change of hands repaints the tile: the land recompute only redoes these
  const w = worldOf(i), L = layersOf(w), f = L.fill.img.data, b = L.border.img.data;
  const x = i % W, y = (i / W) | 0, lx = x - w.x0, ly = y - w.y0, o = (ly * w.size + lx) * 4;
  markDirty(L.fill, lx, ly); markDirty(L.border, lx, ly);
  if (!owner[i]) { f[o + 3] = 0; b[o + 3] = 0; return; }
  let border = false;
  const me = owner[i];
  for (const [dx, dy] of DIRS4) {
    const nx = x + dx, ny = y + dy;
    if (!inb(nx, ny) || owner[idx(nx, ny)] !== me) { border = true; break; }
  }
  let fc = COL.fill, bc = COL.border;
  if (me > 1) { const p = playerCol(me - 1); fc = [p[0], p[1], p[2], LAND_TINT]; bc = [p[0] * 0.8, p[1] * 0.8, p[2] * 0.8, 235]; }
  f[o] = fc[0]; f[o + 1] = fc[1]; f[o + 2] = fc[2]; f[o + 3] = fc[3];
  if (border && truceEdge(i, x, y)) bc = [TRUCE_COL[0], TRUCE_COL[1], TRUCE_COL[2], 255];
  if (border) { b[o] = bc[0]; b[o + 1] = bc[1]; b[o + 2] = bc[2]; b[o + 3] = bc[3]; } else b[o + 3] = 0;
}

const strippedOnCapture = b => !!CFG.buildings[b.type].on || b.type === 'workshop';
function claim(i, cid, conquer = false) {
  if (!isLand(i)) return false;
  const previous = owner[i], by = game.countries[cid].player;
  if (owner[i]) {                                  // another player's land: only taken by force
    if (!conquer || previous === by + 1) return false;
    playerLose(i, by);
  }
  // A withdrawing crew strips its equipment. A cut-off site (b.lord, saved like ruins) can be
  // reconnected intact by its own side, even if the land has spent some time unclaimed.
  if (building[i]) {
    const b = buildingAt(i);
    if (b && strippedOnCapture(b)) {
      const from = previous ? 'p' + (previous - 1) : b.lord;
      if (from && from !== 'p' + by) {
        const [x, y] = tileCenter(i), name = CFG.buildings[b.type].name;
        removeBuilding(i);
        game.bldDirty = true;
        floatText(x, y - 1, name + ' stripped', '#ffbd75', false, [by, +from.slice(1)]);
        tell(by, `${name} stripped by the retreating crew. ${b.type === 'workshop' ? 'Rebuild to produce field kits.' : 'Build on this deposit to work it.'}`, { list: true, at: [x, y] });
      } else delete b.lord;
    }
  }
  const x = i % W, y = (i / W) | 0;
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
    else if (isLand(n)) frontier.add(n);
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
// ---------- where the old AI nations stood ----------
// The game used to lay a few AI nations on every new map (AI players took their place). Uranium is laid after them and
// keeps off tiles with a building, so their towns and weapons still steer it: this works out where those stood, with the
// same dice in the same order, and nothing else. Every map keeps its old ores. A set of tiles, only for generateWorld.
function oldNationSites() {
  const r = mulberry32(Math.floor(hash2(SEED, 77, 31) * 4294967296));
  const COUNT = 7, MIN_DIST = 75, RADIUS = [8, 14], PER_TOWN = 300;
  const held = new Uint8Array(ND), built = new Set(), centers = [{ x: spawn.x, y: spawn.y }];
  const used = i => building[i] || built.has(i);
  let made = 0, tries = 0;
  while (made < COUNT && tries++ < 5000) {
    const x = (r() * W) | 0, y = (r() * DISK_H) | 0, c = idx(x, y);   // (your world's rows only)
    if ((biome[c] !== GRASS && biome[c] !== DESERT) || owner[c] || held[c]) continue;
    if (centers.some(q => (q.x - x) ** 2 + (q.y - y) ** 2 < MIN_DIST ** 2)) continue;
    const rad = RADIUS[0] + r() * (RADIUS[1] - RADIUS[0]), R = Math.ceil(rad), lm = landmass[c];
    const tiles = [];
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      if (dx * dx + dy * dy > rad * rad || !inb(x + dx, y + dy)) continue;
      const i = idx(x + dx, y + dy);
      if (isLand(i) && !owner[i] && !held[i] && landmass[i] === lm) tiles.push(i);
    }
    if (tiles.length < 60) continue;
    const k = ++made;
    for (const i of tiles) held[i] = k;
    const spots = tiles.filter(i => depositOf[i] < 0 && (biome[i] === GRASS || biome[i] === DESERT));
    const d2c = (i, px, py) => (i % W - px) ** 2 + (((i / W) | 0) - py) ** 2;
    const towns = [spots.reduce((a, b) => (d2c(a, x, y) <= d2c(b, x, y) ? a : b))];
    const want = clamp(Math.round(tiles.length / PER_TOWN), 1, 3);
    while (towns.length < want) {
      const far = i => Math.min(...towns.map(t => d2c(i, t % W, (t / W) | 0)));
      towns.push(spots.reduce((a, b) => (far(a) >= far(b) ? a : b)));
    }
    for (const i of towns) if (!used(i)) built.add(i);
    // its mortar and missile silo, on a clear tile of its own within 5 of its first town
    const tx = towns[0] % W, ty = (towns[0] / W) | 0;
    for (let w = 0; w < 2; w++) for (let q = 0; q < 40; q++) {
      const sx = Math.round(tx + (r() - 0.5) * 10), sy = Math.round(ty + (r() - 0.5) * 10);
      if (!inb(sx, sy)) continue;
      const i = idx(sx, sy);
      if (held[i] === k && !used(i) && depositOf[i] < 0) { built.add(i); break; }
    }
    centers.push({ x, y });
  }
  return built;
}

// ---------- elimination: an empire with no settlement left anywhere is out of the game ----------
// Checked every step, inside the shared sim, so every screen drops the same empire at the same moment (and a world
// saved with a dead empire's land still lying about cleans itself up on its first step). Settlements of every size
// count, on the disk, on other worlds and on the Moon; vehicles and rockets don't keep an empire alive.
// People live in settlements, so a player's country with no settlement of its own has nowhere for its people to live: they're gone, and so is the
// country (its land goes back to free land). The player plays on with their other countries; if that was their
//   last settlement anywhere, they're eliminated.
function checkEliminations() {
  if (!game.started) return;
  const pCity = [], cCity = new Uint8Array(game.countries.length);
  for (const b of game.buildings) {
    if (b.type !== 'settlement' || !owner[b.i]) continue;
    pCity[owner[b.i] - 1] = 1; const c = countryAt(b.i); if (c) cCity[c.id] = 1;
  }
  const out = new Set();
  for (const c of game.countries) if (c.alive && c.tiles && !pCity[c.player]) out.add(c.player);
  for (const p of [...out].sort((a, b) => a - b)) eliminate(p);
  // (someone whose last tile was taken together with their last city holds no country to find above: their rockets and trucks go now)
  for (const v of [...game.flights, ...game.expeditions]) if (!v.done && !myCountries(v.player ?? 0).length) eliminate(v.player ?? 0, true);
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
  for (const i of tiles) wallOff(i);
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
      if (owner[k]) paintTerr(k);
    }
  }
  const p = c.player;
  if (p === ME || p < BOT_FIRST) asPlayer(SYS, () => toast(p === ME ? `${c.full} lost its last settlement: its ${fmtNum(lost)} ${lost === 1 ? 'person' : 'people'} had nowhere to live, and its land is free again`
    : `${Cap(playerName(p))}'s ${c.full} lost its last settlement and is gone: its land is free for the taking${tiles.some(i => building[i] === BLD_CODE.ruin) ? ', and its ruins hold its goods' : ''}`, p === ME ? { alert: true, at } : { good: true, at }));
  recomputeNetwork();
  game.landDirty = game.bldDirty = true;
}
// Land no settlement holds goes back to being free land. A piece of a player's land cut off from every
// one of its cities (by a push, a blast) is let go here: no city of theirs can reach it, so no one holds it.
// What's built on it stays standing, empty and idle (like ruins), and whoever takes that land next owns it: a power
// plant you captured that a counter-push cuts off is still there to take back. (It used to be torn down, so captured
// buildings at a see-saw front kept vanishing.) A pocket closed in by one player's land is theirs at once, with what
// stands on it (below). (A player's country cut in two stays one country on
// the books, so without this its town-less piece, down to single tiles touching only at their corners, would stay
// forever: specks along a coast. A country with no settlement at all is left to abandonCountry, which says so.)
// Part of the shared sim: it runs every CUT_EVERY seconds of game time (the same steps on every screen, and a saved
// world cleans itself up on its first check after loading). It works on whole runs of land, not tile by tile: with all
// of Earth held, a flood over every tile was a hitch on phones, every time (see landPieces).
const CUT_EVERY = 2;
// All owned land as runs: neighbours along a row with one owner, in the map's order. Run k is the tiles from[k] to
// to[k] - 1; runs of one owner that touch, row to row or over a bridge, are one piece: root(k) is the same for them all.
// at(i): the run owned tile i is in. town: room for a mark on each piece (all 0).
let runFrom = new Int32Array(4096), runTo = new Int32Array(4096), runUp = new Int32Array(4096), runTown = new Uint8Array(4096);
function landPieces() {
  const words = new Uint32Array(owner.buffer, owner.byteOffset, N >> 2);   // (four tiles at a time where they are all alike)
  let n = 0, p0 = 0, p1 = 0, last = -2;            // (p0 to p1 - 1: the runs of the row above; last: which row that is)
  const root = k => { while (runUp[k] !== k) k = runUp[k] = runUp[runUp[k]]; return k; };
  const join = (a, b) => { a = root(a); b = root(b); if (a < b) runUp[b] = a; else runUp[a] = b; };
  for (const [a, b] of LIVED) for (let i = a, y = a / W; i < b; y++) {
    if (last !== y - 1) p0 = p1 = n;
    const end = i + W, first = n;
    let q = p0;
    while (i < end) {
      const o = owner[i];
      if (!o) { i++; while (i < end && !(i & 3) && !words[i >> 2]) i += 4; continue; }
      if (n === runFrom.length) {
        const more = (l, T) => { const m = new T(n * 2); m.set(l); return m; };
        runFrom = more(runFrom, Int32Array); runTo = more(runTo, Int32Array); runUp = more(runUp, Int32Array); runTown = new Uint8Array(n * 2);
      }
      const from = i, four = o * 0x01010101;
      for (i++; i < end; ) { if (!(i & 3) && words[i >> 2] === four) i += 4; else if (owner[i] === o) i++; else break; }
      runFrom[n] = from; runTo[n] = i; runUp[n] = n;
      while (q < p1 && runTo[q] <= from - W) q++;  // the runs above it that it touches
      for (let k = q; k < p1 && runFrom[k] < i - W; k++) if (owner[runFrom[k]] === o) join(k, n);
      n++;
    }
    p0 = first; p1 = n; last = y;
  }
  const at = i => { let a = 0, b = n - 1; while (a < b) { const m = (a + b + 1) >> 1; if (runFrom[m] <= i) a = m; else b = m - 1; } return a; };
  for (const br of game.bridges) if (owner[br.s] && owner[br.s] === owner[br.b]) join(at(br.s), at(br.b));
  runTown.fill(0, 0, n);
  return { n, from: runFrom, to: runTo, town: runTown, root, at };
}
function releaseCutLand(dt) {
  if (!game.started) return 0;
  if (Math.floor(game.time / CUT_EVERY) === Math.floor((game.time - dt) / CUT_EVERY)) return 0;
  const P = landPieces(), held = new Set();        // (held: countries with a town)
  for (const b of game.buildings) if (b.type === 'settlement' && owner[b.i]) {
    P.town[P.root(P.at(b.i))] = 1;
    if (countryOf[b.i] >= 0) held.add(countryOf[b.i]);
  }
  const freed = [];
  let forts = null;
  for (let k = 0; k < P.n; k++) if (!P.town[P.root(k)]) for (let i = P.from[k]; i < P.to[k]; i++) {
    if (held.has(countryOf[i]) && !fortHolds(i, forts || (forts = fortsNow()))) freed.push(i);   // (a player's piece; a country with no town at all: abandonCountry)
  }
  if (!freed.length) return 0;
  const cutMark = marked;
  for (const [a, b] of LIVED) cutMark.fill(0, a, b);
  for (const i of freed) {                         // (the land first: see eliminate)
    const b = building[i] && buildingAt(i);
    if (b && strippedOnCapture(b)) b.lord = holderOf(i);
    owner[i] = 0; countryOf[i] = -1; game.ownedCount--; game.netDirty = true;   // (its country is recounted)
  }
  for (const i of freed) if (building[i]) { cutLines(i); dropFort(i); }   // (its buildings stay, for whoever takes the land)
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
        else if (isLand(n)) open = true;          // free land: not closed in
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
      if (owner[k]) paintTerr(k);
    }
  }
  game.landDirty = game.bldDirty = true;
  return freed.length;
}
// An eliminated empire's land goes back to being free land, and everything on it is gone: its buildings, its
// rail lines and sea lanes, its vehicles on the road and at sea, its soldiers on the march and its rockets.
// (Shots already in the air still land.) Its truces end by themselves (see stepTruces).
function eliminate(p, quiet = false) {
  const tiles = [];
  let sx = 0, sy = 0;
  for (const [a, b] of LIVED) for (let i = a; i < b; i++) if (owner[i] === p + 1) { tiles.push(i); sx += i % W; sy += (i / W) | 0; }
  const at = tiles.length ? [sx / tiles.length + 0.5, sy / tiles.length + 0.5] : null;
  leaveRuins(tiles);                               // its cities stay as ruins, holding its goods, for whoever claims them
  for (const i of tiles) { owner[i] = 0; countryOf[i] = -1; game.ownedCount--; }   // (the land first: a station that goes after it lays no road home)
  for (const i of tiles) if (building[i] && building[i] !== BLD_CODE.ruin) removeBuilding(i);
  for (const i of tiles) wallOff(i);
  const theirs = id => { const c = game.countries[id]; return !!c && c.player === p; };
  for (const e of game.expeditions) if ((e.player ?? 0) === p) e.done = true;
  for (const w of game.pushes) if (theirs(w.country)) { w.budget = 0; w.done = true; }
  for (const f of game.flights) if ((f.player ?? 0) === p) { f.done = true; if (game.flying === f) game.flying = null; }
  game.routes = game.routes.filter(r => !theirs(r.colony));
  game.selection = p === ME ? [] : game.selection;
  rebuildFrontiers();
  for (const i of tiles) {                         // the freed land and the borders around it
    const x = i % W, y = (i / W) | 0;
    paintTerr(i);
    for (const [dx, dy] of DIRS4) {
      if (!inb(x + dx, y + dy)) continue;
      const k = idx(x + dx, y + dy);
      if (owner[k]) paintTerr(k);
    }
  }
  if (!quiet && p !== ME) asPlayer(SYS, () => toast(`${Cap(playerName(p))} was eliminated: their land is free for the taking${tiles.some(i => building[i] === BLD_CODE.ruin) ? ". Their ruins hold what they had stored: take one and it's your city" : ''}`, { list: true, at }));
  recomputeNetwork();                              // the player's countries have no land left: they're gone (and if it's you, you're out)
  game.landDirty = game.bldDirty = true;
}

const freeLand = i => isLand(i) && !owner[i];
// a player loses a tile to another player's push: off its country's books (claim() then gives it to the winner,
// with whatever is built on it). A tile that held two parts of the country together makes it recount.
// a Fortress turret that is taken (or let go) is wrecked down to a Gun turret
function dropFort(i) { const b = building[i] && buildingAt(i); if (b && b.type === 'turret' && turLv(b).stops) b.lvl = 0; }
let quietTake = false;                             // settlers landing on enemy land: taken without a fight (no war, no alert)
function playerLose(i, by) {                        // (by: the player taking it)
  const x = i % W, y = (i / W) | 0, c = countryAt(i), who = owner[i];
  if (who - 1 === ME && game.started && !quietTake) landTaken(i, by, c);
  dropFort(i);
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
  game.landDirty = true;                           // (housing catches up within 0.3 s, as for land won: see tick)
  if (building[i] || (depositOf[i] >= 0 && collectorNear(i))) game.bldDirty = true;   // what the collectors work only changes on these
}
// A building changing hands (taken in a push, or left standing on land cut loose): it keeps its type, level, hit points
// and stock, but not its old owner's rail lines, sea lanes, truck routes or a pad's supply run.
function cutLines(i) {
  game.links = game.links.filter(L => L.a !== i && L.b !== i);
  game.routes = game.routes.filter(r => r.home !== i);
}
// ---------- truces ----------
// Two players at truce can't attack each other: no troops into the other's land, no mortars, missiles or nukes,
// and turrets hold fire. A side is a player, 'p' + id. A truce lasts until one side breaks it, which everybody hears
// about. A person answers an offer themself; an AI player decides by its own rule (aiplayer.js: botWar), whose
// numbers are these: how much stronger (`fear`) or weaker (`crush`, `winRatio`) it is, and when a war is hard (`hardMin`).
CFG.truce = { fear: 1.25, crush: 3, perTile: 2, perArm: 300, answerSec: 20, coolSec: 60, winRatio: 2, hardMin: 15 };
const tkey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const inTruce = (a, b) => !!(game.truces && game.truces.includes(tkey(a, b)));
// the player whose land tile i is, as seen by player pid (null: free land, or pid's own)
const rivalAt = (i, pid = ME) => owner[i] && owner[i] !== pid + 1 ? 'p' + (owner[i] - 1) : null;
const truceAt = (i, pid) => { const r = rivalAt(i, pid); return !!r && inTruce(r, 'p' + pid); };
const sideName = (s, you = 'you') => +s.slice(1) === ME ? you : playerName(+s.slice(1));
const Cap = t => t.charAt(0).toUpperCase() + t.slice(1);
const sideAlive = s => myCountries(+s.slice(1)).length > 0;
// strength: people, plus land, plus weapons (mortars, turrets, air defense, silos)
function strengthOf(s) {
  const T = CFG.truce, p = +s.slice(1);
  let people = 0, tiles = 0, arms = 0;
  for (const c of myCountries(p)) { people += c.people; tiles += c.tiles; }
  for (const b of game.buildings) if (owner[b.i] === p + 1 && isMilitary(b)) arms++;
  return people + T.perTile * tiles + T.perArm * arms;
}
function makeTruce(a, b) {
  if (inTruce(a, b)) return;
  game.truces.push(tkey(a, b));
  delete game.truceBroken[tkey(a, b)]; delete game.pwar[tkey(a, b)];
  aiNote(`Truce: ${sideName(a)} and ${sideName(b)}`, null);
  game.offers = game.offers.filter(o => !(tkey('p' + o.from, 'p' + o.to) === tkey(a, b)));
  // (yours, or between people: not every truce two AI players make)
  if (heardBy(a, b)) asPlayer(SYS, () => toast(`Truce: ${sideName(a)} and ${sideName(b)} won't attack each other`, { good: true, list: ![a, b].includes('p' + ME) }));
}
function offerTruce(to) {                          // (as PID)
  const me = 'p' + PID, T = CFG.truce;
  if (typeof to !== 'string' || !/^p\d+$/.test(to) || to === me || !sideAlive(to) || inTruce(me, to)) return;
  const ck = me + '>' + to, wait = (game.truceCool[ck] || 0) - game.time;
  if (wait > 0) return toast(`Wait ${Math.ceil(wait)} s before offering ${sideName(to)} a truce again`);
  const p = +to.slice(1);
  if (game.offers.some(o => o.from === PID && o.to === p)) return;
  game.offers.push({ from: PID, to: p, until: game.time + T.answerSec });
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
  if (heardBy(me, to)) asPlayer(SYS, () => toast(`${Cap(sideName(me))} broke the truce with ${sideName(to)}`, { alert: true, list: to !== 'p' + ME }));
  game.pwar[tkey(me, to)] = 1;                     // breaking a truce is war: mortars open fire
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
  if (heardBy(me, to)) asPlayer(SYS, () => toast(`⚔ ${playerName(who)} has declared war on ${them === ME ? 'you' : playerName(them)}!`, { alert: true, list: them !== ME }));   // (everyone hears it, but not AI players' wars with each other)
}
// offers nobody answered in time lapse (and truces with a side that's gone are dropped)
function stepTruces() {
  for (const o of game.offers) if (o.until <= game.time) {
    game.truceCool['p' + o.from + '>p' + o.to] = game.time + CFG.truce.coolSec;
    asPlayer(o.from, () => toast(`${playerName(o.to)} didn't answer your truce offer`, { alert: true }));
  }
  if (game.offers.length) game.offers = game.offers.filter(o => o.until > game.time);
  if (game.truces.length) game.truces = game.truces.filter(k => k.split('|').every(sideAlive));
}
// ---------- what the AI players do, for watching (the AI test world, ?arena): screen-only, never part of the world ----------
const aiFeed = [];
function aiNote(text, at, loud = false) {
  aiFeed.push({ t: game.time, text, at });
  if (aiFeed.length > 500) aiFeed.splice(0, 100);
  if (loud && !ARENA) asPlayer(SYS, () => toast(text, { at }));
}

const newPower = () => ({ ammo: {}, burners: 0, charcoals: 0, solar: 0, nukes: 0, fusions: 0, need: 0, rigs: 0, capPow: 0, capReal: 0, cityMW: 0, workers: 0, drills: 0, pads: 0, padList: [], dockList: [], cities: 0, cityStore: 0, depot: {},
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
  for (const r of ['kits', 'parts']) into[r] = Math.min(CFG.workshop.max, (into[r] || 0) + (from[r] || 0));
  for (const r in from.res) into.res[r] += from.res[r];
  // Joining two stockpiles keeps the stricter minimum and any outstanding deliveries.
  if (from.supplyPlan) {
    const plan = into.supplyPlan ||= { targets: {}, reserves: {}, hub: false };
    for (const k of ['targets', 'reserves']) for (const r of CARGO_RES) {
      if (from.supplyPlan[k][r] > (plan[k][r] || 0)) plan[k][r] = from.supplyPlan[k][r];
    }
    if (from.supplyPlan.hub) plan.hub = true;
    delete from.supplyPlan;
  }
  if (from.orders) {
    if (!into.orders) into.orders = from.orders;
    else {
      const O = into.orders;
      O.hold ||= {};
      for (const r of CARGO_RES) {
        O.left[r] = Math.min(CFG.orderMax, orderOf(into, r) + orderOf(from, r));
        O.hold[r] = (O.hold[r] || 0) + heldOf(from, r);
      }
      for (const entry of from.orders.list) {
        const prev = O.list.find(e => e.what === entry.what);
        if (prev) prev.n += entry.n; else O.list.push(entry);
      }
    }
    from.orders = null;
  }
  from.alive = false; from.mergedInto = into.id; from.people = 0;
  if (game.active === from.id) game.active = into.id;
  asPlayer(into.player, () => toast(`${from.short} has merged into ${into.full}`, { list: true }));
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

// everything that depends on buildings (housing, power, workers, collectors, titles).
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

// A push packs its own kits when it leaves. Fractions keep many small attacks as expensive as one big one.
function fieldLoad(c, troops) {
  const need = troops / CFG.workshop.troops, kits = Math.min(c.kits || 0, need);
  return { need, kits, supplied: need ? kits / need : 1 };
}
const supplyTown = (b, c) => b.type === 'settlement' && b.pop >= 0.5 && countryAt(b.i) === c;
// Extra people spent per soldier that fights or claims this tile. Measure to a living settlement,
// never to the moving border, so relaunching the same push cannot reset its supply distance.
function fieldLoss(i, towns, supplied) {
  if (supplied >= 1) return 0;
  const S = CFG.fieldSupply, x = i % W, y = (i / W) | 0;
  let d2 = Infinity;
  for (const b of towns) {
    d2 = Math.min(d2, (b.i % W - x) ** 2 + (((b.i / W) | 0) - y) ** 2);
    if (d2 <= S.radius ** 2) return 0;
  }
  return Math.min(S.maxLoss, (Math.sqrt(d2) - S.radius) * S.lossPerTile) * (1 - supplied);
}

function startPush(tx, ty, pct = pctNow()) {
  if (!Number.isInteger(tx) || !Number.isInteger(ty) || !inb(tx, ty)) return;
  const target = idx(tx, ty), b = biome[target];
  if (b === OCEAN) return toast(`Can't expand into water. Build a port and send a boat from it.`);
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
  const p = { id: pushId++, country: src.id, tx, ty, budget: n, start: n, work: 0, mx: null, my: null, lx, ly, calm, foe: foe || undefined };
  if (foe && worldOf(target) === HOME) {
    const load = fieldLoad(src, n);
    src.kits = (src.kits || 0) - load.kits;
    p.supplied = load.supplied;
    if (p.supplied < 1) toast(`${pctShort(p.supplied)}% supplied. Attacks cost extra troops beyond ${CFG.fieldSupply.radius} tiles from a populated city. Workshops make field kits.`);
    else if (TOUCH) toast(`${fmtNum(n)} troops fully supplied · ${load.kits.toFixed(2)} field kits used`);
  }
  game.pushes.push(p);
}
// the side whose land is tile i, at war with you or not: a calm push stops there (null: no one's, go ahead). (A city's
// zone only guards its own side's land, so stopping at the land is enough.)
const calmBlock = (i, pid) => rivalAt(i, pid) || null;
const warWith = (r, pid) => !!game.pwar[tkey('p' + pid, r)] && !inTruce('p' + pid, r);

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
}
const myPushes = () => game.pushes.some(p => !p.done && liveCountry(p.country)?.player === ME);

// Hands out a list's items ({ s, n }) from the lowest s up (equal ones: the lower n first), one a call, then undefined. The list
// itself keeps its length and loses its order.
function leastFirst(L) {
  const H = L.slice(), under = (a, b) => a.s < b.s || (a.s === b.s && a.n < b.n);
  const sink = k => {
    for (const v = H[k]; ;) {
      let c = 2 * k + 1;
      if (c >= H.length) { H[k] = v; return; }
      if (c + 1 < H.length && under(H[c + 1], H[c])) c++;
      if (!under(H[c], v)) { H[k] = v; return; }
      H[k] = H[c]; k = c;
    }
  };
  for (let k = (H.length >> 1) - 1; k >= 0; k--) sink(k);
  return () => {
    if (!H.length) return undefined;
    const top = H[0], last = H.pop();
    if (H.length) { H[0] = last; sink(0); }
    return top;
  };
}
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
  let walled = -1;                                 // a wall of theirs the front runs up against
  // The border tiles near the target, block by block outward from it (frontier and pfront are TileSets), until a
  // whole ring of blocks lies further than the band past the closest one found: nothing further can make the front.
  // (A tile already further than the band in x or y can't either, since the closest distance only shrinks.)
  const look = i => {
    if (owner[i] === me1) return;
    const x = i % W, y = (i / W) | 0;
    if (Math.abs(x - p.tx) > minD + band || Math.abs(y - p.ty) > minD + band) return;
    if ((x - p.tx) ** 2 + (y - p.ty) ** 2 > (minD + band) ** 2 + 0.01 && !wallAt[i]) return;   // (past the band as the crow flies: dropped below anyway)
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
    if (wallAt[i] && !p.calm && wallStops(i, owner0.player)) {   // their wall: nobody gets over it, so it is no part of the front
      if (!p.foe || rivalAt(i, owner0.player) === p.foe) walled = i;
      return;
    }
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
        // (a block wholly past the band, sideways or up and down: every tile of it would be turned away by `look`)
        if (Math.max(cx * BLK - p.tx, p.tx - (cx * BLK + BLK - 1), cy * BLK - p.ty, p.ty - (cy * BLK + BLK - 1)) > minD + band) {
          if (q) for (const i of q) if (!owner[i]) pfront.delete(i);
          continue;
        }
        if (f) for (const i of f) look(i);
        if (q) for (const i of q) { if (!owner[i]) pfront.delete(i); else look(i); }   // (stale: no one's now. Our own border tiles stay: they're where the other player pushes into us)
      }
    }
  }
  // the far end of a bridge from our land is on the front too: it's in neither set unless it touches land of someone's
  for (const br of game.bridges) for (const t of [br.s, br.b]) if (isLand(t) && !frontier.has(t) && !pfront.has(t)) look(t);
  // (a fixed order for the dice below, whatever order the sets hold them in: by tile. Sorted as plain numbers, tile and place
  // in the list in one, which is many times quicker than sorting the list itself)
  const front = mine.filter(m => m.d <= minD + band), order = new Float64Array(front.length);
  for (let k = 0; k < front.length; k++) order[k] = front[k].i * 1048576 + k;
  order.sort();
  const cands = [];
  for (const key of order) {
    const m = front[key % 1048576];
    if (truceAt(m.i, owner0.player)) continue;
    if (p.foe && rivalAt(m.i, owner0.player) !== p.foe) continue;   // an attack takes the land of the side it was sent at, nobody else's
    const r = p.calm ? calmBlock(m.i, owner0.player) : null;
    if (r) { if (!p.stopped) { p.stopped = 1; tell(owner0.player, `Your advance stopped at the border of ${sideName(r)}${warWith(r, owner0.player) ? '' : `: you're at peace`}. ${TOUCH ? 'Tap' : 'Click'} their land to ${warWith(r, owner0.player) ? 'push into' : 'attack'} them.`, { list: true, at: [m.i % W + 0.5, ((m.i / W) | 0) + 0.5] }); } continue; }
    cands.push({ i: m.i, s: (m.d - minD) / band * 1.2 - m.on * 0.45 + pushRand(), n: cands.length });
  }
  const next = leastFirst(cands), tried = [];      // the best of them first, worked out one at a time: a step takes only a few of hundreds
  // the cities whose zone could reach any of them (guardAt looks through these for every tile)
  const cities = [], towns = [], supplied = p.supplied ?? 1;
  if (cands.length) {
    let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
    for (const c of cands) { const x = c.i % W, y = (c.i / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const Z = Math.max(...[...CFG.settlement.levels, ...CFG.settlement.awayLevels].map(l => l.zone)) + 1;
    for (const b of game.buildings) {
      if (b.type !== 'settlement') continue;
      if (supplied < 1 && supplyTown(b, owner0)) towns.push(b);
      const x = b.i % W, y = (b.i / W) | 0;
      if (x >= x0 - Z && x <= x1 + Z && y >= y0 - Z && y <= y1 + Z) cities.push(b);
    }
  }
  const fought = new Set(), guns = turretsNow(), forts = fortsNow(), held = new Set();
  let guarded = 0, stuck = -1;
  const took = [];
  p.hit = [];                                      // the front this step: what turrets in reach shoot at
  logFront(p);                              // (screen only: the glow along the land it takes)
  for (let c; (c = next());) {
    tried.push(c);
    if (owner[c.i] === me1) continue;             // (another player's land can be taken: that's war between you)
    // in reach of a Fortress turret: no one gets in. They stand at its ring and are shot (one tile each turret is enough)
    const fort = forts.length && fortHolds(c.i, forts);
    if (fort) {
      if (stuck < 0) stuck = c.i;
      if (held.has(fort)) continue;
      held.add(fort); p.hit.push(c.i);
      const foe = owner[c.i] - 1;
      p.vs = p.vs || []; if (!p.vs.includes(foe)) p.vs.push(foe);
      game.pwar[tkey('p' + owner0.player, 'p' + foe)] = 1;
      continue;
    }
    // Inside a city's zone, progress and troop losses are charged in attackers, including the city's defense bonus.
    const g = guardAt(c.i, cid + 1, cities);
    if (g) {
      guarded++;
      if (fought.has(g)) continue;
      fought.add(g);
      const factor = 1 + fieldLoss(c.i, towns, supplied);
      const fell = fightCity(g, Math.min(p.budget / factor, p.work), false, owner0.player);
      p.work -= fell; p.budget = Math.max(0, p.budget - fell * factor);
      p.hit.push(c.i);
      if (owner[c.i] && owner[c.i] !== me1) { p.vs = p.vs || []; if (!p.vs.includes(owner[c.i] - 1)) p.vs.push(owner[c.i] - 1); game.pwar[tkey('p' + owner0.player, 'p' + (owner[c.i] - 1))] = 1; }
      const cx = c.i % W + 0.5, cy = ((c.i / W) | 0) + 0.5;
      p.lx = cx; p.ly = cy;
      if (p.work < 1 || p.budget < 0.5) break;
      continue;
    }
    const base = tileCost(c.i), work = base / grassCost * ((guns.length && underGuns(c.i, guns)) || 1);
    const cost = base * (1 + fieldLoss(c.i, towns, supplied));
    if (cost > p.budget) continue;
    if (work > p.work) break;
    p.work -= work; p.budget -= cost;
    p.hit.push(c.i);
    if (owner[c.i] && owner[c.i] !== me1) { p.vs = p.vs || []; if (!p.vs.includes(owner[c.i] - 1)) p.vs.push(owner[c.i] - 1); game.pwar[tkey('p' + owner0.player, 'p' + (owner[c.i] - 1))] = 1; }
    claim(c.i, cid, true);
    took.push(c.i);
    if (p.work < 1) break;
  }
  if (stuck >= 0) {                                // held at the ring: what they'd have marched isn't saved up for later
    p.work = Math.min(p.work, CFG.pushWorkPerSec(p.budget) * 0.25);
    if (!took.length && !fought.size) { p.lx = stuck % W + 0.5; p.ly = ((stuck / W) | 0) + 0.5; }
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
  for (let c; tried.length < 40 && (c = next());) tried.push(c);
  for (let j = 0; j < Math.min(tried.length, 40) && cheapest > p.budget; j++) {
    const i = tried[j].i;
    cheapest = Math.min(cheapest, tileCost(i) * (1 + fieldLoss(i, towns, supplied)));
  }
  if (!cands.length || p.budget < 0.5 || (!guarded && p.budget < Math.max(cheapest, grassCost))) p.done = true;
  if (!cands.length && walled >= 0) stoppedByWall(p, owner0, walled);   // (nowhere else to go: they turn back, and go home)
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

// ---------- fronts: pushes (yours and other players') ----------
// Screen-only. The land a front took in the last moment glows along its outer rim, thicker and brighter the more
// troops are still pushing there; pushes near each other on screen share one badge with their total (each click
// is its own push, so a big player clicking a few times used to get a pile of overlapping badges).
const FRONT_GLOW = 1.2;                            // seconds a tile's rim glows after it was taken
const BADGE_ZOOM = 4.5;   // troop badges: full size from this zoom in (screen px per tile; map view about 1, region 5);
                          // further out they shrink and fade, gone by half this zoom
const GLOW_IN = 0.12, GLOW_COVER = 0.12;           // seconds a tile's rim takes to light up; and to fade once land beyond it is taken too
const glowTiles = new Map();                       // tile -> { t, own, f }: when its glow starts, whose it is, front
// Every step's list of land a front took, for the glow (screen only: the steps never read it). A frame that ran
// two or three steps used to see only the last one's land, so parts of the rim never lit up.
const frontLog = [];
function logFront(f) { frontLog.push(f, f.hit); if (frontLog.length > 6000) frontLog.splice(0, 3000); }
const frontSeen = new WeakMap();                   // front -> when its last land came in (to spread the next over that time)
const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
function drawFronts() {
  const now = performance.now() / 1000, fronts = [];
  // The land a step took lights up over the time until the next step, not all at once: the tiles in the order the
  // troops took them (closest to the target first), spread over the gap since this front's last land came in
  // (a step, 1/20 s; longer in a shared world, where steps come in bunches over the network).
  if (frontLog.length) {
    const batches = new Map();
    for (let k = 0; k < frontLog.length; k += 2) {
      const f = frontLog[k], hit = frontLog[k + 1];
      if (!hit.length) continue;
      if (!batches.has(f)) batches.set(f, []);
      batches.get(f).push(hit);
    }
    frontLog.length = 0;
    for (const [f, list] of batches) {
      const c = liveCountry(f.country), me1 = c ? c.player + 1 : -1;
      const gap = clamp(now - (frontSeen.get(f) ?? now - 0.05), 0.05, 0.3);
      frontSeen.set(f, now);
      for (let j = 0; j < list.length; j++) {
        const hit = list[j];
        for (let k = 0; k < hit.length; k++) {
          const i = hit[k], own = owner[i];
          if (own !== me1 || glowTiles.has(i)) continue;
          glowTiles.set(i, { t: now + gap * (j + k / hit.length) / list.length, own, f });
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
      const age = now - g.t, cur = owner[i];
      if (age > FRONT_GLOW || cur !== g.own) { glowTiles.delete(i); continue; }
      if (age < 0) continue;                       // (its turn to light up hasn't come yet)
      const x = i % W, y = (i / W) | 0, num = worldOf(i).num, M = onto[num];
      const sx = M.a * (x + 0.5) + M.c * (y + 0.5) + M.e, sy = M.b * (x + 0.5) + M.d * (y + 0.5) + M.f;
      if (sx < -pad || sy < -pad || sx > PW + pad || sy > PH + pad) continue;
      let s = per.get(g.f);
      if (!s) {
        const f = Math.min(1, Math.sqrt(Math.max(0, g.f.budget)) / 35);
        s = { f, b: Math.max(0.2 + 0.35 * f, bMin), hue: '#f2c14e', core: '#fff0be', halo: [], cores: [] };
        per.set(g.f, s);
      }
      const { f, b } = s, a0 = ease(age / GLOW_IN) * (1 - age / FRONT_GLOW), mo = num * 25, O = owner;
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

  // one badge per front: pushes of the same player close together on screen merge.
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
    else groups.push({ key: f.key, sx, sy, n, wt });
  }
  for (const g of groups) {
    ctx.save();
    ctx.globalAlpha *= bAlpha;
    ctx.translate(g.sx, g.sy - 14 * bk); ctx.scale(bk, bk);
    const w = pill(0, 0, `${Math.ceil(g.n)}`, { fg: '#f2c14e', border: '#f2c14e', size: 13, bold: 800, dot: '#141a25' });
    if (SPR.person.complete) ctx.drawImage(SPR.person, -w / 2 + 3, -9, 18, 18);
    ctx.restore();
  }
}
