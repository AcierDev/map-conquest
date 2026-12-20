'use strict';
/*
 * The worlds you can stand on, and what is stored about them. Each world's settings are in world-sheets.js.
 * Where each world lies in the one long list of tiles (worldOf, sameWorld), the lists themselves (biome, owner,
 * building ...), `game` (everything else a save holds), and whose screen this is (ME, PID, asPlayer).
 * Every world but home as a place: where it is in the sky (placeAt), from its tiles to space and back (worldToSpace,
 * spaceToWorld), and drawing it (drawMoon). Their ground and ores are in ground.js, the other planets in sky.js.
 */

// ======================================================================
// world state
// ======================================================================
const OCEAN = 0, GRASS = 1, DESERT = 2, MOUNTAIN = 3, ICE = 4, WALL = 5, VOID = 6;   // ICE: the polar ice caps (land); WALL: the rim
const BIOME_NAME = ['Ocean', 'Grassland', 'Desert', 'Mountains', 'Ice', 'Ice wall', 'Space'];
const BIOME_KEY = [null, 'grass', 'desert', 'mountain', 'ice', null, null];

const params = new URLSearchParams(location.search);
// autosave lives in this browser (localStorage). Opening the game without ?seed= resumes it.
const SAVE_KEY = 'map-factory-save-v1';
const SAVE_V = 5;                               // v5: every world has its own land. (home/home.js has this number too: savedSeed)
// A save that is there but can't be read ('broken', or 'old': made by an older version) is never deleted or written over
// on its own: start() shows a recovery screen instead (showSaveRecovery), with Download save and New map.
let unreadableSave = null, saveFailed = false;
const SAVED = (() => {
  let raw;
  try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { return null; }   // storage blocked: no save
  if (raw === null) return null;
  unreadableSave = 'broken';
  try {
    const v = JSON.parse(raw);
    if (v && v.v === SAVE_V && Number.isSafeInteger(v.seed)) { unreadableSave = null; return v; }
    if (v && v.v < SAVE_V) unreadableSave = 'old';
  } catch (e) { /* recovery screen */ }
  return null;
})();
const SEED = params.has('seed') ? (parseInt(params.get('seed'), 10) || 1) : SAVED ? SAVED.seed : ((Math.random() * 1e6) | 0);
// ?arena: the AI test world (prototype/arena.js): a fresh world of AI nations only, to watch. Never saved, never shared.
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
for (const key in WORLDS) {
  const S = WORLDS[key], from = WORLD[S.copies], { x, y, size } = S.grid, sky = S.sky, round = sky.around && sky.around !== 'sun' ? WORLD[sky.around] : null;
  if (S.copies && !from || sky.around && sky.around !== 'sun' && !round) throw new Error(`world-sheets.js: ${S.name} must come after the worlds it copies and circles`);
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

// Which world is tile i on? (No tile, i = -1: home.) The squares leave gaps between them, where there is nothing: `GAP`,
// which is like home but is no world's. (The few empty rows just under your world count as its own.)
const GAP = Object.create(HOME), HOME_END = Math.min(...AWAY.map(w => w.y0)) * W;
function worldOf(i) {
  if (i < HOME_END) return HOME;
  const x = i % W;
  for (const w of AWAY) if (i >= w.first && i <= w.last && x >= w.x0 && x < w.x0 + w.size) return w;
  return GAP;
}
// the same for a spot (x, y), whole or not
const worldXY = (x, y) => worldOf(Math.floor(y) * W + clamp(Math.floor(x), 0, W - 1));
// Worlds are neighbours in the grid, but apart: whatever reaches out from a spot (a blast, a gun, air defense) must stay
// on that spot's own.
const sameWorld = (i, j) => worldOf(i) === worldOf(j);
const onMoon = i => worldOf(i) === MOON;
// tile i's world as items.js names them. What an item has there: forWorld(item.cost, worldAt(i))
const worldAt = i => worldOf(i).key;
// (the Moon's place by its old names, used where the Moon itself is meant)
const MOON_S = MOON.size, MOON_X0 = MOON.x0, MOON_Y0 = MOON.y0;
const rng = mulberry32(SEED);
const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIRS8 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [1, 1, 1], [1, -1, 1], [-1, 1, 1], [-1, -1, 1]];
const idx = (x, y) => y * W + x;
const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

const elev = new Float32Array(N), moist = new Float32Array(N), detail = new Float32Array(N);
const oceanDist = new Uint8Array(N);
const iceT = new Float32Array(N);          // 0 = inner face of the ice wall, 1 = outer edge
const biome = new Uint8Array(N);
const isLand = i => biome[i] >= GRASS && biome[i] <= ICE;
const landmass = new Int32Array(N).fill(-1);
const owner = new Uint8Array(N);
const depositOf = new Int16Array(N).fill(-1);
const building = new Uint8Array(N);
const aiOf = new Uint8Array(N);              // which AI nation owns each tile (0 = none; else nation id + 1)
const bridgeAt = new Uint8Array(N);          // how many bridges run over each water tile (rail follows these)
const bridgeWide = new Uint8Array(N);        // bridge tiles and the water right beside them: where a truck can drive
const bridgeEnd = new Uint8Array(N);         // land tiles a bridge lands on (one of its two ends)
// 1 = nuked wasteland: land a nuclear bomb burned, for good (2: a fusion blast's, scorched clean, no green fallout). It belongs to no one after the blast, its deposits are
// gone, and it's as hard to claim (and to lay track or drive across) as mountains. Kept as game.nuked (see scarLand).
const nuked = new Uint8Array(N);
// 1 = a sea a fusion blast boiled away: scorched, cracked seabed. Kept as game.boiled (see boilSea). How it looks only:
// it is still water to boats and bridges.
const boiled = new Uint8Array(N);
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
  nations: [],                     // AI nations
  // the build bar, keys 1-5: three fixed slots, then your 2 latest other builds (a station and a port to start). What it
  // starts with is BUILD_BAR, in items.js. Every world has a bar of its own: building on one never touches another's.
  // By world: { slots, used }, `used` being when each recent slot was last built from (something new takes the older one)
  bars: {}, useTick: 0,
  landed: [],                      // the worlds each player has had land on: landed[player] = { moon: 1 }
  seenTech: new Set(),    // unlocked buildings you've looked at in the E menu (the rest show NEW)
  missiles: [], blasts: [], scorch: [], tracers: [], smoke: [], aiming: false,
  spaceShots: [], ssN: 0,          // missiles and nukes fired out of the world into space (see fireIntoSpace)
  raids: [],                       // waves of a nation's soldiers pushing into your land
  truces: [],                      // 'a|b' for each pair of sides at truce (a side: 'p' + player id or 'n' + nation index)
  offers: [],                      // truces one player has offered another, waiting for an answer: { from, to, until }
  truceCool: {},                   // 'from>to': when `from` may offer `to` a truce again after a no
  pwar: {},                        // 'a|b' for each pair of players who've pushed into each other's land: their mortars fire at each other
  truceBroken: {},                 // 'a|b': the side that broke their truce (shown as a broken red shield until a new truce)
  driving: null,                   // the expedition you're steering right now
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

// The Moon's tiles: all the ground there plays like mountains (slow to spread over). Its own random numbers, so
// your world comes out the same as before. Ores are scattered over it (see moonOres: uranium on the dark basalt
// plains, iron and most stone on the highlands); ice lies near its poles, in the floors of craters the sun never reaches.
const MOON_LM = 1 << 20;                                           // the Moon's landmass id (rail never links to it)
const moonGridX = MOON.gx, moonGridY = MOON.gy;   // its middle, in grid coordinates
// A world's tiles sit in the grid below your world's, but are drawn on that world: grid point -> where that spot of it is
// right now (the Moon turns as it goes round, so the same face always points at your world), and back.
function frameOf(w) {
  let F = w.frame;
  if (!F) F = w.frame = { t: NaN, x: 0, y: 0, c: 1, s: 0 };
  if (F.t !== game.time) { const P = placeAt(w, game.time); F.t = game.time; F.x = P.x; F.y = P.y; F.c = Math.cos(P.a); F.s = Math.sin(P.a); }
  return F;
}
const moonFrame = () => frameOf(MOON);
// is grid point (x, y) in world w's square (or just outside it)?
const inGrid = (w, x, y) => y >= w.y0 - 1 && y <= w.y0 + w.size + 1 && x >= w.x0 - 1 && x <= w.x0 + w.size + 1;
const inMoonGrid = (x, y) => inGrid(MOON, x, y);
function worldToSpace(w, gx, gy) {
  if (w === HOME) return [gx, gy];
  const F = frameOf(w), lx = gx - w.gx, ly = gy - w.gy;
  return [F.x + lx * F.c - ly * F.s, F.y + lx * F.s + ly * F.c];
}
const moonToWorld = (gx, gy) => worldToSpace(MOON, gx, gy);
// your building on the Moon at grid point (gx, gy), the tap's tile or (a star dock) anywhere on its deck
function moonBuildingAt(gx, gy) {
  const tx = Math.floor(gx), ty = Math.floor(gy);
  return game.buildings.find(b => onMoon(b.i) && mineOf(b) && (b.type === 'dock'
    ? Math.abs(b.i % W + 0.5 - gx) <= DOCK_SPAN.w && Math.abs(((b.i / W) | 0) + 0.5 - gy) <= DOCK_SPAN.h : b.i === idx(tx, ty))) || null;
}
function spaceToWorld(w, wx, wy) {
  if (w === HOME) return [wx, wy];
  const F = frameOf(w), dx = wx - F.x, dy = wy - F.y;
  return [w.gx + dx * F.c + dy * F.s, w.gy - dx * F.s + dy * F.c];
}
const worldToMoon = (wx, wy) => spaceToWorld(MOON, wx, wy);
function drawMoonImage(img) {
  const z = cam.zoom, F = moonFrame(), [sx, sy] = toScreenRaw(F.x, F.y), h = MOON_S / 2 * z;
  ctx.save();
  ctx.translate(sx, sy); ctx.rotate(Math.atan2(F.s, F.c) + cam.rot);
  ctx.drawImage(img, MOON_X0, MOON_Y0, MOON_S, MOON_S, -h, -h, MOON_S * z, MOON_S * z);
  ctx.restore();
}

// ---------- the moon ----------
// per-pixel moon biome (0 = basalt plains, 1 = highlands, 255 = off the moon), for hover info
const moonBiome = new Uint8Array(MOON.size * MOON.size);
const moonHgt = new Float32Array(MOON.size * MOON.size);          // height (crater floors are below 0)
const moonRGB = new Uint8ClampedArray(MOON.size * MOON.size * 4); // its colour, lit, for the terrain image
const MOON_BIOME_NAME = ['Basalt plains', 'Highlands'];

// The moon is generated from the same seed as the disk, so a seed always gives the same pair.
// It's built as a height map (biomes + mountains + crater bowls and rims) and then lit from
// the upper left, so ridges, crater walls and rims get real light and shadow.
function computeMoon() {
  const S = MOON.size, c0 = S / 2, R = MOON.r, d = moonRGB;
  const rnd = mulberry32(SEED + 4242), s = SEED + 300;
  const N2 = S * S;
  const hgt = moonHgt, high = new Float32Array(N2), bio = new Float32Array(N2);
  const inside = i => moonBiome[i] !== 255;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // 1) biome field. Real maria are lava that filled giant round impact basins, so the plains
  //    collect in a few big basins with ragged edges, plus some looser patches.
  const basins = [];
  for (let k = 0; k < 6; k++) {
    const a = rnd() * Math.PI * 2, dist = Math.sqrt(rnd()) * R * 0.75;
    basins.push({ x: c0 + Math.cos(a) * dist, y: c0 + Math.sin(a) * dist, r: R * (0.18 + rnd() * 0.28) });
  }
  const vals = [];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    if (Math.hypot(x + 0.5 - c0, y + 0.5 - c0) > R) { moonBiome[i] = 255; continue; }
    moonBiome[i] = 0;
    const wx = x + (fbm(x / 40, y / 40, s + 7, 3) - 0.5) * 34;
    const wy = y + (fbm(x / 40, y / 40, s + 8, 3) - 0.5) * 34;
    let basin = 0;
    for (const bs of basins) basin = Math.max(basin, 1 - Math.hypot(wx - bs.x, wy - bs.y) / bs.r);
    bio[i] = fbm(wx / 62, wy / 62, s + 2, 4) * 0.55 - clamp(basin, 0, 1) * 0.45;
    vals.push(bio[i]);
  }
  vals.sort((a, b) => a - b);
  const level = vals[Math.floor(vals.length * CFG.moon.plainsShare)];

  // 2) height: rugged ridges + hills on the highlands, nearly flat plains with faint wrinkles
  for (let i = 0; i < N2; i++) {
    if (!inside(i)) continue;
    const x = i % S, y = (i / S) | 0;
    const h = smooth(level - 0.025, level + 0.035, bio[i]);       // crisp: for colour and biome
    const hh = smooth(level - 0.08, level + 0.16, bio[i]);        // gentle: for height, so basin edges are soft slopes
    high[i] = h;
    moonBiome[i] = h > 0.5 ? 1 : 0;
    const ridge = 1 - Math.abs(2 * fbm(x / 15, y / 15, s + 5, 4) - 1);
    const hills = fbm(x / 7, y / 7, s + 6, 3);
    const wrinkles = 1 - Math.abs(2 * fbm(x / 22, y / 22, s + 9, 3) - 1);
    hgt[i] = hh * (0.05 + 0.1 * ridge * ridge + 0.08 * hills) + (1 - hh) * (0.035 * wrinkles * wrinkles + 0.01 * hills);
  }

  // 3) craters: dense on the old highlands, sparse on the younger plains
  const craters = [];
  for (let tries = 0; craters.length < CFG.moon.craters && tries < CFG.moon.craters * 20; tries++) {
    const a = rnd() * Math.PI * 2, dist = Math.sqrt(rnd()) * R * 0.97;
    const cx = c0 + Math.cos(a) * dist, cy = c0 + Math.sin(a) * dist;
    let cr = 1.2 + Math.pow(rnd(), 5) * 28;
    if (moonBiome[(cy | 0) * S + (cx | 0)] === 0) {          // plains are young: few craters, all small
      if (rnd() > 0.18) continue;
      cr = Math.min(cr, 5);
    }
    craters.push({ x: cx, y: cy, r: cr });
  }
  for (const c of craters) {
    const depth = 0.035 + 0.009 * c.r, ext = Math.ceil(c.r * 1.4);
    for (let y = Math.max(0, (c.y | 0) - ext); y <= Math.min(S - 1, (c.y | 0) + ext); y++)
      for (let x = Math.max(0, (c.x | 0) - ext); x <= Math.min(S - 1, (c.x | 0) + ext); x++) {
        const i = y * S + x;
        if (!inside(i)) continue;
        const dd = Math.hypot(x - c.x, y - c.y) / c.r;
        if (dd < 1) {
          hgt[i] = hgt[i] * dd - depth * (1 - dd * dd);                                     // bowl (flattens terrain inside)
          if (c.r > 11 && dd < 0.22) hgt[i] += depth * 0.55 * (1 - dd / 0.22);            // central peak in big craters
        } else if (dd < 1.38) hgt[i] += depth * 0.4 * Math.max(0, 1 - Math.abs(dd - 1.1) / 0.28); // raised rim
      }
  }
  // 4) colour it: flat tones like your world's, dark and dramatic. Dark slate plains, grey-brown highlands; crater
  //    floors a step darker, walls facing the light (upper left) a step lighter, the far walls a step darker.
  const PLAINS = [78, 82, 96], HIGH = [128, 124, 122];
  const hAt = (x, y) => { const k = clamp(y, 0, S - 1) * S + clamp(x, 0, S - 1); return inside(k) ? hgt[k] : null; };
  for (let i = 0; i < N2; i++) {
    const o = i * 4;
    if (!inside(i)) { d[o + 3] = 0; continue; }
    const x = i % S, y = (i / S) | 0, h = hgt[i];
    let k = 1;
    if (h < -0.004) k *= 0.8;                                    // crater floor
    const a = hAt(x - 1, y - 1) ?? h, b = hAt(x + 1, y + 1) ?? h, slope = a - b;
    if (slope > 0.012) k *= 1.22; else if (slope < -0.012) k *= 0.78;
    k *= clamp(1 + slope * 8, 0.85, 1.15);                       // and a little soft relief
    const col = high[i] > 0.5 ? HIGH : PLAINS, j = (hash2(x, y, s + 3) - 0.5) * 6;
    d[o] = clamp(col[0] * k + j, 0, 255); d[o + 1] = clamp(col[1] * k + j, 0, 255); d[o + 2] = clamp(col[2] * k + j, 0, 255); d[o + 3] = 255;
  }
}

// which moon biome is under a world point (null if none)
function moonBiomeAt(wx, wy) {
  const [mx, my, a] = moonPos();
  const dx = wx - mx, dy = wy - my, c = Math.cos(-a), sn = Math.sin(-a);
  const lx = Math.floor(dx * c - dy * sn + MOON.size / 2), ly = Math.floor(dx * sn + dy * c + MOON.size / 2);
  if (lx < 0 || ly < 0 || lx >= MOON.size || ly >= MOON.size) return null;
  const b = moonBiome[ly * MOON.size + lx];
  return b === 255 ? null : MOON_BIOME_NAME[b];
}

const moonPos = () => { const M = moonAt(game.time); return [M.x, M.y, M.a]; };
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
const moonAt = t => placeAt(MOON, t);
// a spot of world w's ground in space, with w at place M (from placeAt)
const gridToWorldAt = (w, gx, gy, M) => { const lx = gx - w.gx, ly = gy - w.gy; return [M.x + lx * M.c - ly * M.s, M.y + lx * M.s + ly * M.c]; };

function drawMoon(z) {
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  if (MOON.orbitR * z < 6) return;   // from far out it would just sit on top of your world
  const [mx, my, a] = moonPos();
  const [sx, sy] = toScreen(mx, my), rr = MOON.r * z;
  // faint orbit line when zoomed out
  if (z < 1.6) {
    const [cx, cy] = toScreen(DISK.cx, DISK.cy);
    ctx.setLineDash([3, 10]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(200,215,255,0.2)';
    ctx.beginPath(); ctx.arc(cx, cy, MOON.orbitR * z, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
  if (sx + rr * 1.2 < 0 || sy + rr * 1.2 < 0 || sx - rr * 1.2 > cw || sy - rr * 1.2 > ch) return;
  if (rr < 5) {
    // so far out the moon is just a speck: draw a small glowing dot so it can still be found
    const gd = ctx.createRadialGradient(sx, sy, 0, sx, sy, 12);
    gd.addColorStop(0, 'rgba(225,230,240,0.5)'); gd.addColorStop(1, 'rgba(225,230,240,0)');
    ctx.fillStyle = gd; ctx.beginPath(); ctx.arc(sx, sy, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c9ccd4'; ctx.beginPath(); ctx.arc(sx, sy, Math.max(rr, 3.5), 0, Math.PI * 2); ctx.fill();
    if (z > 0.006) pill(sx, sy + 22, 'The Moon', { fg: '#dfe4ee', size: 12 });
    return;
  }
  // soft glow
  const gl = ctx.createRadialGradient(sx, sy, rr * 0.95, sx, sy, rr * 1.18);
  gl.addColorStop(0, 'rgba(225,230,240,0.28)'); gl.addColorStop(1, 'rgba(225,230,240,0)');
  ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(sx, sy, rr * 1.18, 0, Math.PI * 2); ctx.fill();
  // body: tidally locked, so it turns as it orbits and the same face always points at the disk
  ctx.imageSmoothingEnabled = z < 1.5;
  // its ground is tiles, so its rim would be a staircase: cut it to a true circle (drawn smooth), just inside the
  // outermost tiles so no gap shows
  const rc = (MOON.r - 0.75) * z;
  clipMoon();
  drawMoonImage(terrainCanvas);
  flushLayer(fillLayer); flushLayer(borderLayer);
  drawMoonImage(fillLayer.c);
  if (z < PIXEL_BORDER_BELOW) drawMoonImage(borderLayer.c);
  ctx.restore();
  // sunlight comes from the actual sun, so the day/night shadow swings round as the moon orbits (phases)
  const [ssx, ssy] = toScreen(...sunPos().slice(0, 2));
  let ldx = ssx - sx, ldy = ssy - sy;
  const ll = Math.hypot(ldx, ldy) || 1; ldx /= ll; ldy /= ll;
  ctx.save();
  ctx.beginPath(); ctx.arc(sx, sy, rc, 0, Math.PI * 2); ctx.clip();
  const lg = ctx.createLinearGradient(sx + ldx * rr, sy + ldy * rr, sx - ldx * rr * 1.4, sy - ldy * rr * 1.4);
  const nk = clamp(1.15 - z * 0.25, 0.35, 1);       // up close the night side is lighter, so the ground stays readable
  lg.addColorStop(0, 'rgba(0,0,12,0)'); lg.addColorStop(0.45, `rgba(0,0,12,${0.12 * nk})`); lg.addColorStop(0.75, `rgba(0,0,12,${0.5 * nk})`); lg.addColorStop(1, `rgba(0,0,12,${0.82 * nk})`);
  ctx.fillStyle = lg; ctx.fillRect(sx - rr, sy - rr, rr * 2, rr * 2);
  ctx.restore();
  ctx.imageSmoothingEnabled = true;
  if (z < 2.5) pill(sx, sy + Math.max(rr, 4) + 18, 'The Moon', { fg: '#dfe4ee', size: 12 });
}

// when the disk is only a few pixels wide, label it so you can find home
function drawDiskLabel(z) {
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  if (z > 0.15) return;
  const [dx, dy] = toScreen(DISK.cx, DISK.cy);
  if (DISK.R * z < 3) { ctx.fillStyle = '#6fa3d6'; ctx.beginPath(); ctx.arc(dx, dy, 3, 0, Math.PI * 2); ctx.fill(); }
  pill(dx, dy + Math.max(DISK.R * z, 4) + 28, 'Your world', { fg: '#cfe0ff', size: 12 });   // clear of the ring round it
}

// Cut what's drawn next to the Moon's round edge (the same circle its ground is cut to), so its square tiles'
// borders and glows don't stick out into space. Undo with ctx.restore().
function clipMoon() {
  const F = moonFrame(), [sx, sy] = toScreenRaw(F.x, F.y);
  ctx.save(); ctx.beginPath(); ctx.arc(sx, sy, Math.max(0, MOON.r - 0.75) * cam.zoom, 0, Math.PI * 2); ctx.clip();
}

function overMoon(wx, wy) {
  const [mx, my] = moonPos();
  // at least ~24 px to aim at, so the tiny dot is still easy to click from far out
  return Math.hypot(wx - mx, wy - my) < Math.max(MOON.r, 24 / cam.zoom);
}
