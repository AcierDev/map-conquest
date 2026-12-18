'use strict';
// ======================================================================
// world state
// ======================================================================
const OCEAN = 0, GRASS = 1, DESERT = 2, MOUNTAIN = 3, ICE = 4, WALL = 5, VOID = 6;   // ICE: the polar ice caps (land); WALL: the rim
const BIOME_NAME = ['Ocean', 'Grassland', 'Desert', 'Mountains', 'Ice', 'Ice wall', 'Space'];
const BIOME_KEY = [null, 'grass', 'desert', 'mountain', 'ice', null, null];

const params = new URLSearchParams(location.search);
// autosave lives in this browser (localStorage). Opening the game without ?seed= resumes it.
const SAVE_KEY = 'map-factory-save-next-v1';
const SAVE_V = 4;                               // v2: settlements replaced houses; v3: polar ice reshaped the map; v4: people live in cities
const SAVED = (() => { try { const v = JSON.parse(localStorage.getItem(SAVE_KEY)); return v && v.v === SAVE_V ? v : null; } catch (e) { return null; } })();
const SEED = params.has('seed') ? (parseInt(params.get('seed'), 10) || 1) : SAVED ? SAVED.seed : ((Math.random() * 1e6) | 0);
const RESUME = SAVED && SAVED.seed === SEED && !params.has('join') ? SAVED : null;   // (joining a friend's world: theirs, not yours)
// The map grid: your world's CFG.mapH rows, then a square of rows for the Moon's own tiles. A Moon tile keeps its
// plain grid (x, y) like any other; it is drawn wherever the Moon is in its orbit (see moonToWorld).
const MOON_S = CFG.moon.radius * 2 + 6;                            // the Moon's square of tiles, edge to edge
const DISK_H = CFG.mapH, MOON_X0 = (CFG.mapW - MOON_S) >> 1, MOON_Y0 = DISK_H + 4;
const W = CFG.mapW, H = MOON_Y0 + MOON_S, N = W * H;
const ND = W * DISK_H;                     // your world's tiles: its generation draws over these only, so maps stay the same
const onMoon = i => i >= MOON_Y0 * W;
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
const DISK = { cx: W / 2, cy: DISK_H / 2, R: Math.min(W, DISK_H) / 2 - 2 };   // outer edge of the ice wall
const landmass = new Int32Array(N).fill(-1);
const owner = new Uint8Array(N);
const depositOf = new Int16Array(N).fill(-1);
const building = new Uint8Array(N);
const aiOf = new Uint8Array(N);              // which AI nation owns each tile (0 = none; else nation id + 1)
const bridgeAt = new Uint8Array(N);          // how many bridges run over each water tile (rail follows these)
const bridgeWide = new Uint8Array(N);        // bridge tiles and the water right beside them: where a truck can drive
const bridgeEnd = new Uint8Array(N);         // land tiles a bridge lands on (one of its two ends)
// 1 = nuked wasteland: land a nuclear bomb burned, for good. It belongs to no one after the blast, its deposits are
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

const BAR_START = ['station', 'port'];          // what the build bar's two recent slots hold before you've built anything else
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
  hotbar: ['settlement', 'cabin', 'camp', ...BAR_START],   // the build bar, keys 1-5: three fixed slots, then your 2 latest other builds (a station and a port to start)
  barUsed: [0, 0, 0, 0, 0], useTick: 0,           // when each recent slot was last built from: something new takes the older one
  seenTech: new Set(),    // unlocked buildings you've looked at in the E menu (the rest show NEW)
  missiles: [], blasts: [], scorch: [], tracers: [], smoke: [], aiming: false,
  raids: [],                       // waves of a nation's soldiers pushing into your land
  truces: [],                      // 'a|b' for each pair of sides at truce (a side: 'p' + player id or 'n' + nation index)
  offers: [],                      // truces one player has offered another, waiting for an answer: { from, to, until }
  truceCool: {},                   // 'from>to': when `from` may offer `to` a truce again after a no
  pwar: {},                        // 'a|b' for each pair of players who've pushed into each other's land: their mortars fire at each other
  truceBroken: {},                 // 'a|b': the side that broke their truce (shown as a broken red shield until a new truce)
  driving: null,                   // the expedition you're steering right now
  selection: [],   // tiles of selected buildings (box-select with left-drag)
  flights: [],     // rockets in the air or in orbit
  orbitals: [],    // space stations: { orbital, n, x, y, vx, vy, home, pad, people, level, res, runs, a }
  supplyRuns: [],  // supply rockets on their way up: { st, t, T, fx, fy, cargo }
  flying: null,    // the rocket you're flying right now
};
const frontier = new Set();   // unowned land tiles touching our territory
const pfront = new Set();     // players' tiles touching another player's land: where one player can push into another (may hold stale tiles: check on use)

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

// ======================================================================
// map generation
// ======================================================================
function generateTerrain() {
  const s = SEED, { cx, cy, R } = DISK;
  const inside = new Uint8Array(N);   // 1 = inside the ice wall (land or ocean)
  const polar = new Uint8Array(N);    // 1 = inside a polar ice cap
  const P = CFG.poles, strait = R * P.strait;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = idx(x, y);
    detail[i] = fbm(x / 5, y / 5, s + 33, 3);
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, r = Math.hypot(dx, dy);
    if (r > R) { biome[i] = VOID; continue; }
    // ice wall thickness wobbles around the rim (noise sampled on a circle, so it wraps seamlessly)
    const ang = Math.atan2(dy, dx);
    const wall = CFG.iceWall.min + fbm(Math.cos(ang) * 7 + 50, Math.sin(ang) * 7 + 50, s + 61, 3) * CFG.iceWall.extra;
    if (r > R - wall) { biome[i] = WALL; iceT[i] = (r - (R - wall)) / wall; continue; }
    inside[i] = 1;
    const wx = x + (fbm(x / 45, y / 45, s + 5, 3) - 0.5) * 36;
    const wy = y + (fbm(x / 45, y / 45, s + 9, 3) - 0.5) * 36;
    // two scales: big continents + smaller blobs that break off as islands
    const cs = CFG.continentScale;
    let e = fbm(wx / cs, wy / cs, s, 5) * 0.7 + fbm(wx / 32, wy / 32, s + 51, 4) * 0.3;
    // land thins out toward the wall, so the rim is mostly a ring of sea (with some coasts reaching the ice)
    const edge = clamp((R - wall - r) / (R * 0.07), 0, 1);
    e = e * (0.7 + 0.3 * edge) - (1 - edge) * 0.09;
    // polar caps: how far this tile lies inside its cap, in tiles (the cap line wanders along x)
    const line = R * (P.start + (fbm(x / 90, dy < 0 ? 3.5 : 9.5, s + 91, 3) - 0.5) * 2 * P.wobble);
    const pd = Math.abs(dy) - line + (fbm(x / 18, y / 18, s + 93, 3) - 0.5) * R * 0.05;
    if (pd > 0) polar[i] = 1;
    else if (pd > -strait) e -= 0.22 * (1 + pd / strait);   // sink the land in front of a cap into a strait
    elev[i] = e;
    moist[i] = fbm(x / CFG.climateScale, y / CFG.climateScale, s + 77, 4);
  }
  const sample = [];
  for (let guard = 0; sample.length < 30000 && guard < 400000; guard++) {
    const i = (rng() * ND) | 0;
    if (inside[i] && !polar[i]) sample.push(elev[i]);
  }
  sample.sort((a, b) => a - b);
  seaLevel = sample[Math.floor(sample.length * CFG.waterFraction)];

  const landE = [], landM = [];
  for (let i = 0; i < N; i++) if (inside[i] && !polar[i] && elev[i] > seaLevel) { landE.push(elev[i]); landM.push(moist[i]); }
  landE.sort((a, b) => a - b); landM.sort((a, b) => a - b);
  mtnLevel = landE[Math.floor(landE.length * (1 - CFG.mountainShare))];
  maxElev = landE[landE.length - 1];
  const dryLevel = landM[Math.floor(landM.length * CFG.desertShare)];

  for (let i = 0; i < N; i++) {
    if (!inside[i]) continue;
    if (polar[i]) biome[i] = ICE;
    else if (elev[i] <= seaLevel) biome[i] = OCEAN;
    else if (elev[i] >= mtnLevel) biome[i] = MOUNTAIN;
    else if (moist[i] <= dryLevel) biome[i] = DESERT;
    else biome[i] = GRASS;
    if (isLand(i)) game.landTiles++;
  }

  // distance from land (or the ice wall), for ocean shading
  oceanDist.fill(255);
  const q = [];
  for (let i = 0; i < N; i++) if (biome[i] !== OCEAN && biome[i] !== VOID) { oceanDist[i] = 0; q.push(i); }
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % W, y = (i / W) | 0, d = oceanDist[i];
    if (d >= 20) continue;
    for (const [dx, dy] of DIRS4) {
      const nx = x + dx, ny = y + dy;
      if (!inb(nx, ny)) continue;
      const n = idx(nx, ny);
      if (oceanDist[n] > d + 1) { oceanDist[n] = d + 1; q.push(n); }
    }
  }

  // landmass ids (rail can only link stations on the same landmass)
  let lm = 0;
  for (let s0 = 0; s0 < N; s0++) {
    if (!isLand(s0) || landmass[s0] >= 0) continue;
    const stack = [s0]; landmass[s0] = lm;
    while (stack.length) {
      const i = stack.pop(), x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of DIRS4) {
        const nx = x + dx, ny = y + dy;
        if (!inb(nx, ny)) continue;
        const n = idx(nx, ny);
        if (isLand(n) && landmass[n] < 0) { landmass[n] = lm; stack.push(n); }
      }
    }
    lm++;
  }
}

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

function growBlob(sx, sy, n, ok, rng0 = rng) {
  const rng = rng0;
  let start = -1;
  for (let r = 0; r < 6 && start < 0; r++)          // nudge to a valid start tile
    for (let dy = -r; dy <= r && start < 0; dy++) for (let dx = -r; dx <= r && start < 0; dx++) {
      if (inb(sx + dx, sy + dy) && ok(idx(sx + dx, sy + dy))) start = idx(sx + dx, sy + dy);
    }
  if (start < 0) return null;
  const tiles = [start], inSet = new Set([start]), front = [start];
  let guard = n * 60;
  while (tiles.length < n && front.length && guard-- > 0) {
    const k = (rng() * front.length) | 0, t = front[k];
    const [dx, dy] = DIRS4[(rng() * 4) | 0];
    const nx = (t % W) + dx, ny = ((t / W) | 0) + dy;
    if (inb(nx, ny)) {
      const ni = idx(nx, ny);
      if (!inSet.has(ni) && ok(ni)) { inSet.add(ni); tiles.push(ni); front.push(ni); continue; }
    }
    if (rng() < 0.2) front.splice(k, 1);
  }
  return tiles;
}

function addDeposit(type, tiles) {
  if (!tiles || tiles.length < 4) return;
  const id = deposits.length;
  let sx = 0, sy = 0;
  for (const t of tiles) { depositOf[t] = id; sx += t % W; sy += (t / W) | 0; }
  deposits.push({ type, tiles, cx: sx / tiles.length, cy: sy / tiles.length });
}

function generateWorld() {
  generateTerrain();
  spawn = chooseSpawn();
  const d2 = i => ((i % W) - spawn.x) ** 2 + (((i / W) | 0) - spawn.y) ** 2;
  const R = CFG.startRadius;

  // your first settlement: the grass tile closest to the spawn point
  let capD = Infinity;
  capitalTile = idx(spawn.x, spawn.y);
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const i = idx(spawn.x + dx, spawn.y + dy);
    if (biome[i] === GRASS && dx * dx + dy * dy < capD) { capD = dx * dx + dy * dy; capitalTile = i; }
  }
  const reserved = new Set([capitalTile]);

  // guaranteed starting forest + stone, fully inside the start circle
  const okStart = i => biome[i] === GRASS && depositOf[i] < 0 && !reserved.has(i) && d2(i) <= (R - 1) ** 2;
  const startDeps = [deposits.length];
  addDeposit('forest', growBlob(spawn.x - 5, spawn.y - 1, 18, okStart));
  startDeps.push(deposits.length);
  addDeposit('stone', growBlob(spawn.x + 5, spawn.y + 2, 12, okStart));

  // scattered deposits; iron only in mountains/desert and never near the start
  const specs = [
    { type: 'forest', ok: b => b === GRASS, count: game.landTiles / 650, min: 14, max: 34, minDist: R + 4 },
    { type: 'stone', ok: b => b === GRASS || b === MOUNTAIN, count: game.landTiles / 1700, min: 8, max: 16, minDist: R + 4 },
    { type: 'iron', ok: b => b === MOUNTAIN || b === DESERT, count: game.landTiles / 1400, min: 8, max: 16, minDist: 40 },
  ];
  for (const sp of specs) {
    let made = 0, tries = 0;
    while (made < sp.count && tries++ < sp.count * 30) {
      const i = (rng() * ND) | 0;
      if (!sp.ok(biome[i]) || depositOf[i] >= 0 || d2(i) < sp.minDist ** 2) continue;
      const size = sp.min + ((rng() * (sp.max - sp.min)) | 0);
      const ok = j => sp.ok(biome[j]) && depositOf[j] < 0 && d2(j) > (R + 3) ** 2;
      const before = deposits.length;
      addDeposit(sp.type, growBlob(i % W, (i / W) | 0, size, ok));
      if (deposits.length > before) made++;
    }
  }

  // your home country: claim the start circle, place the first settlement
  const home = newCountry({ res: { ...CFG.startResources } });
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    if (dx * dx + dy * dy > R * R) continue;
    const x = spawn.x + dx, y = spawn.y + dy;
    if (inb(x, y) && biome[idx(x, y)] !== OCEAN) claim(idx(x, y), home.id);
  }
  placeBuilding(capitalTile, 'settlement');
  spawnNations();
  for (const id of startDeps) {
    const d = deposits[id];
    if (!d) continue;
    const mid = t => (t % W - d.cx) ** 2 + (((t / W) | 0) - d.cy) ** 2;   // the middle of the deposit, so its reach covers it
    const t = d.tiles.reduce((a, b) => (mid(a) <= mid(b) ? a : b));
    if (owner[t]) placeBuilding(t, d.type === 'forest' ? 'cabin' : 'camp');
  }
  // Uranium: a few small, dark deposits in mountains and desert, far from the start. Placed after everything else,
  // so adding it changed nothing else about a map (saves from before still fit).
  {
    const ok = b => b === MOUNTAIN || b === DESERT, count = Math.max(4, Math.round(game.landTiles / 60000));
    let made = 0, tries = 0;
    while (made < count && tries++ < count * 60) {
      const i = (rng() * ND) | 0;
      if (!ok(biome[i]) || depositOf[i] >= 0 || building[i] || d2(i) < 70 ** 2) continue;
      const before = deposits.length;
      addDeposit('uranium', growBlob(i % W, (i / W) | 0, 5 + ((rng() * 5) | 0), j => ok(biome[j]) && depositOf[j] < 0 && !building[j]));
      if (deposits.length > before) made++;
    }
    // v62: half as many again, a little closer in (50 tiles from the start, not 70). Added after the deposits above,
    // with nothing drawing on rng after it, so every map (and every save) keeps its old uranium and gains these.
    const extra = Math.ceil(count / 2);
    made = 0; tries = 0;
    while (made < extra && tries++ < extra * 60) {
      const i = (rng() * ND) | 0;
      if (!ok(biome[i]) || depositOf[i] >= 0 || building[i] || d2(i) < 50 ** 2) continue;
      const before = deposits.length;
      addDeposit('uranium', growBlob(i % W, (i / W) | 0, 5 + ((rng() * 5) | 0), j => ok(biome[j]) && depositOf[j] < 0 && !building[j]));
      if (deposits.length > before) made++;
    }
  }
  generateMoon();
  recomputeNetwork();
  home.people = Math.min(CFG.startPeople, home.cap);
  game.started = true;
  game.population = game.peakPop = home.people;
}

// The Moon's tiles: all the ground there plays like mountains (slow to spread over). Its own random numbers, so
// your world comes out the same as before. Ores are scattered over it (see moonOres: uranium on the dark basalt
// plains, iron and most stone on the highlands); ice lies near its poles, in the floors of craters the sun never reaches.
const MOON_LM = 1 << 20;                                           // the Moon's landmass id (rail never links to it)
const moonGridX = (MOON_S >> 1) + MOON_X0, moonGridY = (MOON_S >> 1) + MOON_Y0;   // its middle, in grid coordinates
function generateMoon() {
  computeMoon();
  const S = MOON_S;
  const moonTiles = [];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (moonBiome[y * S + x] === 255) continue;
    const i = idx(MOON_X0 + x, MOON_Y0 + y);
    biome[i] = MOUNTAIN; landmass[i] = MOON_LM; moonTiles.push(i);
  }
  moonTileList = moonTiles;
  moonOres(MOON_ORES);
  game.landTiles += moonTiles.length;
}
// What lies in the Moon's ground. v1: iron mostly on the dark basalt plains and uranium anywhere. v2: uranium only on
// the basalt plains, iron only on the highlands, so where you land decides what you mine. A world keeps the version it
// was made with (in its save, and in what the host sends a joining player), so no old Moon colony finds its ground changed.
const MOON_ORES = 2;
let moonTileList = [], moonDep0 = 0;
function moonOres(v) {
  const S = MOON_S, R = MOON.r, r = mulberry32(SEED + 6161), M = CFG.moon, moonTiles = moonTileList;
  moonDep0 = deposits.length;
  game.moonV = v;
  const local = i => [i % W - MOON_X0, ((i / W) | 0) - MOON_Y0];
  const plains = i => { const [x, y] = local(i); return moonBiome[y * S + x] === 0; };
  const lat = i => Math.abs(((i / W) | 0) + 0.5 - moonGridY) / R;   // 0 at the equator, 1 at a pole
  const IC = M.ice, polar = i => lat(i) > IC.from, iceT = i => (lat(i) - IC.from) / (1 - IC.from);
  const free = i => onMoon(i) && biome[i] === MOUNTAIN && depositOf[i] < 0;
  const scatter = (type, count, size, start, grow) => {   // start: where a deposit may begin; grow: where it may spread
    let made = 0, tries = 0;
    while (made < count && tries++ < count * 400) {
      const i = moonTiles[(r() * moonTiles.length) | 0];
      if (!free(i) || !start(i)) continue;
      const before = deposits.length;
      const n = typeof size === 'function' ? size(i) : size[0] + ((r() * (size[1] - size[0])) | 0);
      addDeposit(type, growBlob(i % W, (i / W) | 0, n, j => free(j) && grow(j), r));
      if (deposits.length > before) made++;
    }
  };
  const n = moonTiles.length;
  const north = i => ((i / W) | 0) < moonGridY;
  for (const pole of [north, i => !north(i)])     // half near each pole, thicker the nearer the pole
    scatter('ice', Math.round(IC.count / 2), i => Math.round(IC.size[0] + (IC.size[1] - IC.size[0]) * iceT(i) * (0.6 + r() * 0.4)), i => polar(i) && pole(i) && r() < iceT(i) ** IC.power, i => polar(i) && pole(i));
  if (v >= 2) scatter('iron', Math.round(n / M.ironPer), [8, 16], i => !polar(i) && !plains(i), i => !polar(i) && !plains(i));   // highlands only
  else scatter('iron', Math.round(n / M.ironPer), [8, 16], i => !polar(i) && (plains(i) || r() < 0.25), i => !polar(i));
  scatter('stone', Math.round(n / M.stonePer), [8, 16], i => !polar(i) && (!plains(i) || r() < 0.25), i => !polar(i));
  if (v >= 2) scatter('uranium', Math.round(n / M.uraniumPer), M.uraniumSize, i => !polar(i) && plains(i), i => !polar(i) && plains(i));   // basalt plains only (it doesn't glow here)
  else scatter('uranium', Math.round(n / M.uraniumPer), M.uraniumSize, i => !polar(i), i => !polar(i));
  // helium-3: only a handful, small and far apart (made last, so every map keeps its older deposits)
  const apart = (M.helium.apart * R) ** 2;
  const farOff = i => deposits.every(d => d.type !== 'helium' || (i % W - d.cx) ** 2 + (((i / W) | 0) - d.cy) ** 2 >= apart);
  scatter('helium', M.helium.count, M.helium.size, i => !polar(i) && farOff(i), i => !polar(i));
}
// a save or a host's world made with other Moon ores: lay those instead (the Moon's deposits are the last ones made)
function matchMoon(v) {
  v = v || 1;
  if (game.moonV === v) return;
  for (let k = moonDep0; k < deposits.length; k++) for (const t of deposits[k].tiles) depositOf[t] = -1;
  deposits.length = moonDep0;
  moonOres(v);
  if (terrainCanvas.width) paintTerrain();          // (the ground was already painted with the other ores)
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
function joinPlayer(pid, { name, col, pick } = {}, at) {
  if (!Number.isInteger(pid) || pid < 0 || pid >= SYS || myCountries(pid).length) return;   // (already has an empire)
  (game.players || (game.players = []))[pid] = { name: String(name || `Player ${pid + 1}`).slice(0, 24), col: okCol(col) || PLAYER_COL[pid % PLAYER_COL.length] };
  for (let p = 0; p < pid; p++) if (!game.players[p]) game.players[p] = null;   // (no holes: the array is copied as JSON)
  if (pick) { game.players[pid].pick = 1; return; }
  const c = foundHome(pid, at);
  if (!c) return;
  if (game.peaks) game.peaks[pid] = c ? c.people : 0;
  if (pid === ME && c) game.active = c.id;
  asPlayer(SYS, () => toast(`${game.players[pid].name} joined the world`, { good: true, at: [c.lx, c.ly] }));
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
// Two 1-px-per-tile layers: a flat tint for every owned tile, and the border
// pixels. Far out, both are drawn (chunky pixel border, like openfront). Close
// up, only the tint is drawn and the border is stroked as thin lines instead.
// Your countries are blue (new colonies too); AI nations use their own colours.
function makeLayer() {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  // x0..y1: bounding box of pixels changed since the last upload (only that part is re-uploaded)
  return { c, g, img: g.createImageData(W, H), dirty: true, x0: 0, y0: 0, x1: W - 1, y1: H - 1 };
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
const fillLayer = makeLayer(), borderLayer = makeLayer();
const PIXEL_BORDER_BELOW = 6;   // zoom where the border switches from pixels to lines
const COL = {
  fill: [47, 125, 225, 72], border: [28, 98, 214, 230],
};
// players' colours (player 0 is the blue above); a player who joins a shared world picks one (game.players[p].col)
const PLAYER_COL = [[47, 125, 225], [226, 74, 74], [54, 186, 96], [236, 190, 48], [170, 92, 224], [240, 136, 40], [32, 196, 196], [230, 96, 180]];
const playerCol = p => (game.players && game.players[p] && game.players[p].col) || PLAYER_COL[p % PLAYER_COL.length];
const playerName = p => (game.players && game.players[p] && game.players[p].name) || `Player ${p + 1}`;

function paintTerr(i) {
  landTouch(i);                                    // every change of hands repaints the tile: the land recompute only redoes these
  const o = i * 4, f = fillLayer.img.data, b = borderLayer.img.data;
  const x = i % W, y = (i / W) | 0;
  markDirty(fillLayer, x, y); markDirty(borderLayer, x, y);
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
    if (edge) { b[o] = col[0] * 0.75; b[o + 1] = col[1] * 0.75; b[o + 2] = col[2] * 0.75; b[o + 3] = 235; } else b[o + 3] = 0;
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
    if (!quietTake) provoke(n, game.countries[cid].player);
    game.bldDirty = true;
  }
  owner[i] = game.countries[cid].player + 1;
  countryOf[i] = cid;
  game.landDirty = true;                           // the settlement in reach of this tile now holds more
  game.ownedCount++;
  frontier.delete(i);
  paintTerr(i);
  if (game.started) noteClaim(i);
  addTileStats(game.countries[cid], i);
  if (depositOf[i] >= 0 || building[i]) game.bldDirty = true;   // a deposit's collector may now cover more tiles
  if (bridgeEnd[i]) game.netDirty = true;          // a bridge lands here: it may join this country to the one across
  const me = liveCountry(cid);
  for (const [dx, dy] of DIRS4) {
    const nx = x + dx, ny = y + dy;
    if (!inb(nx, ny)) continue;
    const n = idx(nx, ny);
    if (owner[n]) {
      paintTerr(n); if (liveCountry(countryOf[n]) !== me) game.netDirty = true;   // touching another country: merge (if it's the same player's)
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

