'use strict';
/*
 * The worlds you can stand on, and what is stored about them. Each world's settings are in world-sheets.js.
 * Where each world lies in the one long list of tiles (worldOf, sameWorld), the lists themselves (biome, owner,
 * building ...), `game` (everything else a save holds), and whose screen this is (ME, PID, asPlayer).
 * Every world but home as a place: where it is in the sky (placeAt), from its tiles to space and back (worldToSpace,
 * spaceToWorld), and drawing it (drawAway). Their ground and ores are in ground.js, the other planets in sky.js.
 */

// ======================================================================
// world state
// ======================================================================
const OCEAN = 0, GRASS = 1, DESERT = 2, MOUNTAIN = 3, ICE = 4, WALL = 5, VOID = 6, LAVA = 7;   // ICE: the polar ice caps (land); WALL: the rim; LAVA: on another world (land to no one)
const BIOME_NAME = ['Ocean', 'Grassland', 'Desert', 'Mountains', 'Ice', 'Ice wall', 'Space', 'Lava'];
const BIOME_KEY = [null, 'grass', 'desert', 'mountain', 'ice', null, null, null];

const params = new URLSearchParams(location.search);
// autosave lives in this browser (localStorage). Opening the game without ?seed= resumes it.
const SAVE_KEY = 'map-factory-save-v1';
const SAVE_V = 5;                               // v5: every world has its own land. (home/home.js has this number too: savedSeed)
// A save that is there but can't be read ('broken', or made by an 'old' or a 'new' version of the game: newer than this page) is never deleted or written over
// on its own: start() shows a recovery screen instead (showSaveRecovery), with Download save and New map.
let unreadableSave = null, saveFailed = false;
const SAVED = (() => {
  let raw;
  try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { return null; }   // storage blocked: no save
  if (raw === null) return null;
  unreadableSave = 'broken';
  try {
    const v = JSON.parse(raw);
    // (a world from before AI players, still holding the old AI nations, is a save of an old version too)
    const nations = v && Array.isArray(v.nations) && v.nations.length > 0;
    if (v && v.v === SAVE_V && Number.isSafeInteger(v.seed) && !nations) { unreadableSave = null; return v; }
    if (v && (v.v < SAVE_V || (v.v === SAVE_V && nations))) unreadableSave = 'old';
    if (v && v.v > SAVE_V) unreadableSave = 'new';
  } catch (e) { /* recovery screen */ }
  return null;
})();
const SEED = params.has('seed') ? (parseInt(params.get('seed'), 10) || 1) : SAVED ? SAVED.seed : ((Math.random() * 1e6) | 0);
// ?arena: the AI test world (prototype/arena.js): a fresh world of AI players only, to watch. Never saved, never shared.
const ARENA = params.has('arena');
let arenaHold = ARENA;                             // (arena.js: paused; and held still until arena.js has set the world up)
const RESUME = SAVED && SAVED.seed === SEED && !params.has('join') && !ARENA ? SAVED : null;   // (joining a friend's world: theirs, not yours)
// The map grid: every world has its own square in it (`grid` in its sheet), your world's first. A tile on another world keeps
// its plain grid (x, y) like any other; it is drawn wherever that world is in the sky (see worldToSpace).
const W = MAP.wide, H = MAP.rows, N = W * H;
const DISK_H = WORLDS.base.grid.size;      // your world's rows
const ND = W * DISK_H;                     // your world's tiles: its generation draws over these only, so maps stay the same
const DISK = { cx: W / 2, cy: DISK_H / 2, R: WORLDS.base.sky.radius };   // R: the outer edge of the ice wall
// the sun, and how far your world is from it. (The Moon's circle was the first thing measured, so it is the yardstick.)
const SUN = {
  r: DISK.R * CFG.sun.radius, dist: DISK.R * WORLDS.moon.sky.orbit * CFG.sun.distance, year: CFG.sun.year,
  phase: hash2(SEED, 9, 99) * Math.PI * 2,
};

// ---------- the worlds ----------
// One object for each sheet, with what a world has beyond its settings: its place in the grid (x0, y0, size; its middle
// gx, gy), its circle in the sky, and later its ground. `power`, `supplies`, `cities`, `flight` and `look` are its
// sheet's, filled in from the world it copies.
const WORLD = {};                          // by key: WORLD.moon
// The gas giants (CFG.planets): nobody can land on one, but worlds can circle it
const GIANT = {};
for (const key of ['zeus', 'poseidon']) {
  const P = CFG.planets[key];
  GIANT[key] = { key, name: P.name, the: P.name, r: DISK.R * P.size, sky: P, round: null, orbitR: SUN.dist * P.orbit,
    period: SUN.year * Math.pow(P.orbit, 1.5), phase: hash2(SEED, ...P.start) * Math.PI * 2 };
}
for (const key in WORLDS) {
  const S = WORLDS[key], from = WORLD[S.copies], { x, y, size } = S.grid, sky = S.sky, round = sky.around && sky.around !== 'sun' ? WORLD[sky.around] || GIANT[sky.around] : null;
  if (S.copies && !from || sky.around && sky.around !== 'sun' && !round) throw new Error(`world-sheets.js: ${S.name} must come after the worlds it copies and circles`);
  if (round && round === GIANT[sky.around] && !sky.period) throw new Error(`world-sheets.js: ${S.name} circles a gas giant, so it needs its own period`);
  if (x < 0 || y < 0 || x + size > W || y + size > H) throw new Error(`world-sheets.js: ${S.name}'s square sticks out of the map (MAP)`);
  for (const o of Object.values(WORLD)) {
    if (x < o.x0 + o.size && o.x0 < x + size && y < o.y0 + o.size && o.y0 < y + size) throw new Error(`world-sheets.js: ${S.name}'s square overlaps ${o.name}'s`);
    if (o.num === S.num) throw new Error(`world-sheets.js: ${S.name} and ${o.name} have the same number`);
  }
  const w = WORLD[key] = { key, num: S.num, name: S.name, the: S.the || S.name, icon: S.icon, sheet: S, needs: S.needs || {}, topCity: S.topCity || null,
    x0: x, y0: y, size, first: y * W + x, last: (y + size - 1) * W + x + size - 1, gx: (size >> 1) + x, gy: (size >> 1) + y, r: sky.radius, sky, round,
    tiles: [], land: 0, dep0: 0 };         // its tiles of ground, how many are land, and the first of its deposits
  for (const part of ['power', 'supplies', 'cities', 'flight', 'look']) w[part] = { ...(from && from[part]), ...S[part] };
  if (!sky.around) continue;               // (your world: everything is drawn round it)
  // (no period given: what gravity makes it, round your world, round another, or round the sun)
  w.orbitR = round ? round.r * sky.orbit : SUN.dist * sky.orbit;
  w.period = sky.period || (round ? 2 * Math.PI * Math.sqrt(w.orbitR ** 3 / pullOf(round)) : SUN.year * Math.pow(sky.orbit, 1.5));
  w.phase = hash2(SEED, ...sky.start) * Math.PI * 2;
}
const HOME = WORLD.base, AWAY = Object.values(WORLD).filter(w => w !== HOME), MOON = WORLD.moon;
const WORLD_N = [];                        // by number: a rocket's `over` (0: out in space)
for (const k in WORLD) WORLD_N[WORLD[k].num] = WORLD[k];
// how hard a world pulls a rocket in space: this / distance squared
function pullOf(w) { return w.sheet.sky.around ? w.flight.g * w.r * w.r : CFG.rocket.flight.mu; }

// The planet a world belongs to: the one it circles, or itself. Worlds of one planet are neighbours. The rest are FAR apart, too
// far to fly by hand: a rocket cruises there by itself (cruise.js), and no missile from home gets there. NEAR ones are home's
// neighbours: they pull on a rocket in space, and it can fly onto them.
const planetOf = w => w.round || w, nearby = (a, b) => planetOf(a) === planetOf(b), farWorld = w => !nearby(w, HOME);
const NEAR = AWAY.filter(w => !farWorld(w));
// Can rocket fuel be made on world w? Only from ice. Where there is none, a rocket pad has nothing to fill a rocket with: it only
// takes in shuttles, fuelled at their other end.
const makesFuel = w => w === HOME || !!w.sheet.ores.ice;

// Which world is tile i on? (No tile, i = -1: home.) The squares leave gaps between them, where there is nothing: `GAP`,
// which is like home but is no world's. (The few empty rows just under your world count as its own.)
const GAP = Object.create(HOME), HOME_END = Math.min(...AWAY.map(w => w.y0)) * W;
function worldOf(i) {
  if (i < HOME_END) return HOME;
  const x = i % W;
  for (const w of AWAY) if (i >= w.first && i <= w.last && x >= w.x0 && x < w.x0 + w.size) return w;
  return GAP;
}
// The rows people live on, as stretches of tiles [from, to): your world's, and those of every world someone has had land
// on. What looks for owned land goes over these only, so worlds nobody has reached cost nothing: `for (const [a, b] of
// LIVED) for (let i = a; i < b; i++)`. (In order, and never overlapping: worlds side by side share their rows.)
let LIVED = [[0, HOME_END]];
function livedOn(w) {                      // someone takes land on this world
  if (w === HOME || w.lived) return;
  w.lived = true;
  if (w.look.dusty) loadPixelSprites(w.key);   // (its buildings' pictures: they wear the Moon's until these are in)
  LIVED = [[0, HOME_END]];
  for (const q of AWAY.filter(q => q.lived).sort((p, q) => p.y0 - q.y0)) {
    const last = LIVED[LIVED.length - 1], a = q.y0 * W, b = (q.y0 + q.size) * W;
    if (a <= last[1]) last[1] = Math.max(last[1], b); else LIVED.push([a, b]);
  }
}
// (after the maps were filled in from a save or from another screen)
function findLived() { for (const w of AWAY) if (w.tiles.some(i => owner[i])) livedOn(w); }
// the same for a spot (x, y), whole or not
const worldXY = (x, y) => worldOf(Math.floor(y) * W + clamp(Math.floor(x), 0, W - 1));
// Worlds are neighbours in the grid, but apart: whatever reaches out from a spot (a blast, a gun, air defense) must stay
// on that spot's own.
const sameWorld = (i, j) => worldOf(i) === worldOf(j);
const onMoon = i => worldOf(i) === MOON;
// the world other than yours that spot (x, y) of the grid is on, or null
const awayAt = (x, y) => { const w = inb(Math.floor(x), Math.floor(y)) ? worldXY(x, y) : HOME; return w === HOME || w === GAP ? null : w; };
// tile i's world as items.js names them. What an item has there: forWorld(item.cost, worldAt(i))
const worldAt = i => worldOf(i).key;
// the world a country is on (all its land is on one)
const countryWorld = C => (C && C.tiles > 0 ? worldOf(C.box[1] * W + C.box[0]) : HOME);
const rng = mulberry32(SEED);
const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIRS8 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [1, 1, 1], [1, -1, 1], [-1, 1, 1], [-1, -1, 1]];
const idx = (x, y) => y * W + x;
const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

// Lists of N have an entry for every tile of every world. Phones have little memory: what only your world needs is ND long.
const elev = new Float32Array(ND), moist = new Float32Array(ND), detail = new Float32Array(ND);   // (your world's only)
const oceanDist = new Uint8Array(ND);      // how far each sea tile is from land (its shade of blue)
const iceT = new Float32Array(ND);         // 0 = inner face of the ice wall, 1 = outer edge
const biome = new Uint8Array(N);
const isLand = i => biome[i] >= GRASS && biome[i] <= ICE;
const landmass = new Int32Array(ND).fill(-1);
const owner = new Uint8Array(N);
const depositOf = new Int16Array(N).fill(-1);
const building = new Uint8Array(N);
const wallAt = new Uint8Array(N);            // the walls players build: how many more missiles each tile of one takes (0 = no wall; walls.js)
const bridgeAt = new Uint8Array(ND);         // how many bridges run over each water tile (rail follows these)
const bridgeWide = new Uint8Array(ND);       // bridge tiles and the water right beside them: where a truck can drive
const bridgeEnd = new Uint8Array(ND);        // land tiles a bridge lands on (one of its two ends)
// 1 = nuked wasteland: land a nuclear bomb burned, for good (2: a fusion blast's, scorched clean, no green fallout). It belongs to no one after the blast, its deposits are
// gone, and it's as hard to claim (and to lay track or drive across) as mountains. Kept as game.nuked (see scarLand).
const nuked = new Uint8Array(N);
// 1 = a sea a fusion blast boiled away: scorched, cracked seabed. Kept as game.boiled (see boilSea). How it looks only:
// it is still water to boats and bridges.
const boiled = new Uint8Array(ND);
// Scratch paper, so that no search keeps a list of its own: one job at a time, which clears what it reads first.
const scratch = new Int32Array(N), marked = new Uint8Array(N);
const landKey = i => (nuked[i] ? 'mountain' : BIOME_KEY[biome[i]]);   // which CFG costs a land tile uses
const onBridge = i => bridgeAt[i] > 0 && biome[i] === OCEAN;
const railable = i => isLand(i) || bridgeAt[i] > 0;
const deposits = [];
let seaLevel = 0, mtnLevel = 0, maxElev = 1;
let spawn = { x: 0, y: 0 };
let capitalTile = 0;

const game = {
  countries: [],          // every country you have founded (merged ones stay, marked not alive)
  active: 0,              // the country the HUD is showing
  population: 0, peakPop: 0, unlocked: new Set(),
  time: 0, landTiles: 0, ownedCount: 0,
  ownedDep: { forest: 0, stone: 0, iron: 0, uranium: 0, helium: 0 },
  buildings: [], stations: [], ports: [], links: [],
  pushes: [], expeditions: [], floats: [],
  routes: [],                      // the way each colony's truck or boat came: { kind, home, colony, path } (see routePlan)
  bridges: [],                     // { s, b, tiles, len }: from shore tile s over the water `tiles` to land tile b
  bridgeStart: null,               // with the bridge tool: the tile of your coast the first click picked
  sendPct: 25, tool: null, netDirty: true,   // sendPct: every push sends a quarter of the free people (fixed: no send % buttons)
  // the build bar, keys 1-5: three fixed slots, then your 2 latest other builds (a station and a port to start). What it
  // starts with is BUILD_BAR, in items.js. Every world has a bar of its own: building on one never touches another's.
  // By world: { slots, used }, `used` being when each recent slot was last built from (something new takes the older one)
  bars: {}, useTick: 0,
  landed: [],                      // the worlds each player has had land on: landed[player] = { moon: 1 }
  seenTech: new Set(),    // unlocked buildings you've looked at in the E menu (the rest show NEW)
  missiles: [], blasts: [], scorch: [], tracers: [], smoke: [], aiming: false,
  spaceShots: [], ssN: 0,          // missiles and nukes fired out of the world into space (see fireIntoSpace)
  truces: [],                      // 'a|b' for each pair of players at truce (a side: 'p' + player id)
  offers: [],                      // truces one player has offered another, waiting for an answer: { from, to, until }
  truceCool: {},                   // 'from>to': when `from` may offer `to` a truce again after a no
  pwar: {},                        // 'a|b' for each pair of players who've pushed into each other's land: their mortars fire at each other
  truceBroken: {},                 // 'a|b': the side that broke their truce (shown as a broken red shield until a new truce)
  selection: [],   // tiles of selected buildings (box-select with left-drag)
  flights: [],     // rockets in the air or in orbit
  flying: null,    // the rocket you're flying right now
};
// A set of tiles that also files each one under its 32x32 block, so a push finds the border tiles near its target
// without walking every border on the map (with a hundred AI players that's most of the step's time)
const BLK = 32, BLK_W = Math.ceil(W / BLK);
class TileSet extends Set {
  constructor() { super(); this.blk = new Map(); }
  add(i) {
    if (super.has(i)) return this;
    super.add(i);
    const k = (((i / W) | 0) >> 5) * BLK_W + ((i % W) >> 5);
    let s = this.blk.get(k);
    if (!s) this.blk.set(k, s = new Set());
    s.add(i);
    return this;
  }
  delete(i) {
    if (!super.delete(i)) return false;
    const s = this.blk.get((((i / W) | 0) >> 5) * BLK_W + ((i % W) >> 5));
    if (s) s.delete(i);
    return true;
  }
  clear() { super.clear(); this.blk.clear(); }
}
const frontier = new TileSet();   // unowned land tiles touching our territory
const pfront = new TileSet();     // players' tiles touching another player's land: where one player can push into another (may hold stale tiles: check on use)

// ======================================================================
// players: every human has an empire of their own. owner[i] is the player id + 1 (0 = no player's land),
// and each country belongs to one player (c.player). PID is the player whose action (or command sent from
// another screen) is being worked out right now; ME is the player at this screen. Single-player: both are 0.
// ======================================================================
let ME = 0;                                        // (a friend's screen takes its own id when it joins: see mp.js)
const SYS = 250;                                   // "no player": the sim stepping on its own, between commands
let PID = ME;
const isMine = i => owner[i] === PID + 1;          // the acting player's land
function asPlayer(pid, fn) {                       // run fn as player pid (then back to whoever was acting)
  const was = PID;
  PID = pid;
  try { return fn(); } finally { PID = was; }
}
// a message meant for one player: it shows on that player's screen only (screen-only: the sim never reads it)
function tell(pid, msg, opt) { if (pid === ME) asPlayer(SYS, () => toast(msg, opt)); }
const myCountries = (pid = ME) => game.countries.filter(c => c.alive && c.player === pid);
// random numbers the sim draws. Single-player: as always. In a shared world every screen has to draw the very same
// numbers, so mp.js swaps both for one seeded generator whose state is kept in the shared state (game.rs).
let simRand = Math.random, pushRand = rng;

// A world's tiles sit in the grid below your world's, but are drawn on that world: grid point -> where that spot of it is
// right now (the Moon turns as it goes round, so the same face always points at your world), and back.
function frameOf(w) {
  let F = w.frame;
  if (!F) F = w.frame = { t: NaN, x: 0, y: 0, c: 1, s: 0 };
  if (F.t !== game.time) { const P = placeAt(w, game.time); F.t = game.time; F.x = P.x; F.y = P.y; F.c = Math.cos(P.a); F.s = Math.sin(P.a); }
  return F;
}
// is grid point (x, y) in world w's square (or just outside it)?
const inGrid = (w, x, y) => y >= w.y0 - 1 && y <= w.y0 + w.size + 1 && x >= w.x0 - 1 && x <= w.x0 + w.size + 1;
const gridWorld = (x, y) => { if (y >= HOME_END / W - 1) for (const w of AWAY) if (inGrid(w, x, y)) return w; return null; };   // whose square (or null)
function worldToSpace(w, gx, gy) {
  if (w === HOME) return [gx, gy];
  const F = frameOf(w), lx = gx - w.gx, ly = gy - w.gy;
  return [F.x + lx * F.c - ly * F.s, F.y + lx * F.s + ly * F.c];
}
// your building on another world at grid point (gx, gy), the tap's tile or (a star dock) anywhere on its deck
function awayBuildingAt(gx, gy) {
  const tx = Math.floor(gx), ty = Math.floor(gy), w = awayAt(gx, gy);
  return w && game.buildings.find(b => worldOf(b.i) === w && mineOf(b) && (b.type === 'dock'
    ? Math.abs(b.i % W + 0.5 - gx) <= DOCK_SPAN.w && Math.abs(((b.i / W) | 0) + 0.5 - gy) <= DOCK_SPAN.h : b.i === idx(tx, ty))) || null;
}
function spaceToWorld(w, wx, wy) {
  if (w === HOME) return [wx, wy];
  const F = frameOf(w), dx = wx - F.x, dy = wy - F.y;
  return [w.gx + dx * F.c + dy * F.s, w.gy - dx * F.s + dy * F.c];
}
// the land there is to hold: your world's, the Moon's, and that of any other world someone has landed on
const landShare = () => AWAY.reduce((n, w) => n + (Object.keys(w.needs).length && game.landed.some(l => l && l[w.key]) ? w.land : 0), game.landTiles);
// what tile i of another world is called: 'Highlands'
// (a tile of no other world, such as the empty space under your world's square: what your world calls it)
function groundName(i) { const w = worldOf(i); if (!w.biome) return BIOME_NAME[biome[i]]; return w.sheet.ground.names[w.biome[(((i / W) | 0) - w.y0) * w.size + i % W - w.x0]]; }
// the ground of world w under a spot in space: 'Highlands' (null: none of it is there)
function groundUnder(w, wx, wy) {
  const [gx, gy] = spaceToWorld(w, wx, wy), x = Math.floor(gx), y = Math.floor(gy);
  return x < w.x0 || y < w.y0 || x >= w.x0 + w.size || y >= w.y0 + w.size ? null : w.sheet.ground.names[w.biome[(y - w.y0) * w.size + x - w.x0]] || null;
}

// Where a world is at time t, how fast it's going (vx, vy), which way its ground is turned (a, with its cos and sin) and how
// fast that turns (w). Your world stays put, with the sun going round it; the rest circle one or the other.
const HOME_PLACE = { x: DISK.cx, y: DISK.cy, vx: 0, vy: 0, a: 0, c: 1, s: 0, w: 0 };
function sunAt(t) {
  const w = 2 * Math.PI / SUN.year, a = SUN.phase + (t / SUN.year) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), R = SUN.dist;
  return { x: DISK.cx - c * R, y: DISK.cy - s * R, vx: s * R * w, vy: -c * R * w, a };
}
function placeAt(o, t) {
  if (o === HOME) return HOME_PLACE;
  const P = o.round === HOME ? HOME_PLACE : o.round ? placeAt(o.round, t) : sunAt(t);
  const w = 2 * Math.PI / o.period, a = o.phase + t * w, c = Math.cos(a), s = Math.sin(a), R = o.orbitR;
  const at = { x: P.x + c * R, y: P.y + s * R, vx: P.vx - s * R * w, vy: P.vy + c * R * w, a, c, s, w };
  // (one that turns on itself, rather than keeping one face to what it circles)
  if (o.sky.spin !== 'locked') { at.w = 2 * Math.PI / o.sky.spin; at.a = o.phase + t * at.w; at.c = Math.cos(at.a); at.s = Math.sin(at.a); }
  return at;
}
// a spot of world w's ground in space, with w at place M (from placeAt)
const gridToWorldAt = (w, gx, gy, M) => { const lx = gx - w.gx, ly = gy - w.gy; return [M.x + lx * M.c - ly * M.s, M.y + lx * M.s + ly * M.c]; };

// ---------- drawing another world ----------
// All of it: its glow, its ground and who holds it (as your world's: see render), its night side, its name.
function drawAway(w, z) {
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  if (w.orbitR * z < 6) return;   // from far out it would just sit on top of what it circles
  const F = frameOf(w), [sx, sy] = toScreen(F.x, F.y), rr = w.r * z, glow = w.look.glow.join(',');
  // faint orbit line when zoomed out
  if (z < 1.6 && w.orbitR * z < 60000) {   // (closer in than that, a far world's circle is a straight line)
    const P = w.round && w.round !== HOME ? frameOf(w.round) : null, [cx, cy] = toScreen(...(P ? [P.x, P.y] : w.round ? [DISK.cx, DISK.cy] : sunPos()));
    orbitRing(cx, cy, w.orbitR * z, `rgba(${w.look.orbit.join(',')},0.2)`);
  }
  if (sx + rr * 1.2 < 0 || sy + rr * 1.2 < 0 || sx - rr * 1.2 > cw || sy - rr * 1.2 > ch) return;
  if (rr < 5) {
    // so far out it is just a speck: draw a small glowing dot so it can still be found
    const gd = ctx.createRadialGradient(sx, sy, 0, sx, sy, 12);
    gd.addColorStop(0, `rgba(${glow},0.5)`); gd.addColorStop(1, `rgba(${glow},0)`);
    ctx.fillStyle = gd; ctx.beginPath(); ctx.arc(sx, sy, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = w.look.dot; ctx.beginPath(); ctx.arc(sx, sy, Math.max(rr, 3.5), 0, Math.PI * 2); ctx.fill();
    if (z > 0.006 && !(w.round && w.orbitR * z < 40) && !(destNames() && NEAR.includes(w))) pill(sx, sy + 22, Cap(w.the), { fg: w.look.text, size: 12 });   // (a moon right by its world: its name would sit on that one's)
    return;
  }
  // soft glow
  const gl = ctx.createRadialGradient(sx, sy, rr * 0.95, sx, sy, rr * 1.18);
  gl.addColorStop(0, `rgba(${glow},0.28)`); gl.addColorStop(1, `rgba(${glow},0)`);
  ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(sx, sy, rr * 1.18, 0, Math.PI * 2); ctx.fill();
  ctx.imageSmoothingEnabled = z < 1.5;
  // its ground is tiles, so its rim would be a staircase: cut it to a true circle (drawn smooth), just inside the
  // outermost tiles so no gap shows
  const rc = (w.r - 0.75) * z;
  clipAway(w);
  ctx.translate(sx, sy); ctx.rotate(Math.atan2(F.s, F.c) + cam.rot);   // (it turns as it goes round, and its tiles with it)
  const h = w.size / 2 * z, image = c => ctx.drawImage(c, -h, -h, h * 2, h * 2);
  image(w.layers ? heldPic(w, false) : groundPic(w));
  const lineIn = zIn(z, PIXEL_BORDER_BELOW);       // its border in pixels far out (the lines come in closer: drawBorderLines)
  if (w.layers && lineIn < 1) { ctx.globalAlpha *= zOld(lineIn); image(w.layers.border.c); }
  ctx.restore();
  // sunlight comes from the actual sun, so the day/night shadow swings round as it goes round (phases)
  const [ssx, ssy] = toScreen(...sunPos().slice(0, 2));
  let ldx = ssx - sx, ldy = ssy - sy;
  const ll = Math.hypot(ldx, ldy) || 1; ldx /= ll; ldy /= ll;
  ctx.save();
  ctx.beginPath(); ctx.arc(sx, sy, rc, 0, Math.PI * 2); ctx.clip();
  const lg = ctx.createLinearGradient(sx + ldx * rr, sy + ldy * rr, sx - ldx * rr * 1.4, sy - ldy * rr * 1.4);
  const nk = clamp(1.15 - z * 0.25, 0.35, 1);       // up close the night side is lighter, so the ground stays readable
  lg.addColorStop(0, 'rgba(0,0,12,0)'); lg.addColorStop(0.45, `rgba(0,0,12,${0.12 * nk})`); lg.addColorStop(0.75, `rgba(0,0,12,${0.5 * nk})`); lg.addColorStop(1, `rgba(0,0,12,${0.82 * nk})`);
  ctx.fillStyle = lg; ctx.fillRect(sx - rr, sy - rr, rr * 2, rr * 2);
  if (w.light) {                                   // molten ground shines by itself, so it lies over the night (the dark half is enough)
    const nx = -ldx * rc, ny = -ldy * rc;
    ctx.beginPath(); ctx.moveTo(sx - ny, sy + nx); ctx.lineTo(sx - ny + nx, sy + nx + ny); ctx.lineTo(sx + ny + nx, sy - nx + ny); ctx.lineTo(sx + ny, sy - nx); ctx.clip();
    ctx.translate(sx, sy); ctx.rotate(Math.atan2(F.s, F.c) + cam.rot);
    ctx.globalAlpha = 0.5;
    image(lightPic(w));
  }
  ctx.restore();
  ctx.imageSmoothingEnabled = true;
  if (z < 2.5 && !(destNames() && NEAR.includes(w))) pill(sx, sy + Math.max(rr, 4) + 18, Cap(w.the), { fg: w.look.text, size: 12 });
}
// Another world's ground with who holds it already on it: one picture to scale and turn each frame instead of three, which is
// most of what a big world costs to draw. Only what changed is painted again. `borders`: with their pixels (not up close).
// `every`: land that changes hands shows at most this often (ms). With a hundred players some does on every step, and each
// change makes the phone send pictures of a whole world to its graphics chip again.
function heldPic(w, borders, every = 0) {
  const { fill, border } = w.layers, ground = groundPic(w), P = w.held || (w.held = Object.assign(document.createElement('canvas'), { width: w.size, height: w.size })), g = P.getContext('2d');
  let a = w.size, b = a, c = -1, d = -1;
  const now = performance.now(), same = w.heldAs === borders && w.heldOn === ground;
  if (same && now - w.heldAt < every) return P;
  if (!same) { a = b = 0; c = d = w.size - 1; w.heldAs = borders; w.heldOn = ground; }
  for (const L of [fill, border]) if (L.dirty) { a = Math.min(a, L.x0); b = Math.min(b, L.y0); c = Math.max(c, L.x1); d = Math.max(d, L.y1); flushLayer(L); }
  if (c < a) return P;
  w.heldAt = now;
  g.clearRect(a, b, c - a + 1, d - b + 1);
  for (const q of borders ? [ground, fill.c, border.c] : [ground, fill.c]) g.drawImage(q, a, b, c - a + 1, d - b + 1, a, b, c - a + 1, d - b + 1);
  return P;
}
// the light of its own that some ground has (w.light, from its maker), as a picture
function lightPic(w) {
  if (!w.lit) {
    w.lit = Object.assign(document.createElement('canvas'), { width: w.size, height: w.size });
    const g = w.lit.getContext('2d'), img = g.createImageData(w.size, w.size);
    img.data.set(w.light); g.putImageData(img, 0, 0);
  }
  return w.lit;
}
// Cut what's drawn next to a world's round edge (the same circle its ground is cut to), so its square tiles'
// borders and glows don't stick out into space. Undo with ctx.restore().
function clipAway(w) {
  const F = frameOf(w), [sx, sy] = toScreenRaw(F.x, F.y);
  ctx.save(); ctx.beginPath(); ctx.arc(sx, sy, Math.max(0, w.r - 0.75) * cam.zoom, 0, Math.PI * 2); ctx.clip();
}

// when the disk is only a few pixels wide, label it so you can find home
function drawDiskLabel(z) {
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  if (z > 0.15 || destNames()) return;
  const [dx, dy] = toScreen(DISK.cx, DISK.cy);
  if (DISK.R * z < 3) { ctx.fillStyle = '#6fa3d6'; ctx.beginPath(); ctx.arc(dx, dy, 3, 0, Math.PI * 2); ctx.fill(); }
  pill(dx, dy + Math.max(DISK.R * z, 4) + 28, 'Your world', { fg: '#cfe0ff', size: 12 });   // clear of the ring round it
}
