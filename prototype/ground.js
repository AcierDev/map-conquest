'use strict';
/*
 * The ground: making it, what lies in it, and what is done to it.
 * The map of a new world (generateWorld), the ground and ores of the other worlds (generateAway), painting the ground (paintTerrain,
 * paintDeposits), and what bombs leave: craters, fallout, boiled sea.
 */

const DEP_SPRITE = { forest: 'tree', stone: 'rock', iron: 'ore' };
const DEP_RES = { forest: 'wood', stone: 'stone', iron: 'iron', uranium: 'uranium', helium: 'helium' };
const DEP_TYPES = ['forest', 'stone', 'iron', 'uranium', 'helium'];
const DEP_COLOR = { forest: '#3f7a35', stone: '#a7adb3', iron: '#a8654a', uranium: '#7dff5a', helium: '#d6dcea' };

// ======================================================================
// map generation
// ======================================================================
const grainAt = (x, y) => Math.fround(fbm(x / 5, y / 5, SEED + 33, 3));   // the fine grain of the ground (`detail`)
function generateTerrain() {
  const s = SEED, { cx, cy, R } = DISK;
  const inside = new Uint8Array(ND);  // 1 = inside the ice wall (land or ocean)
  const polar = new Uint8Array(ND);   // 1 = inside a polar ice cap
  const P = CFG.poles, strait = R * P.strait;
  biome.fill(VOID);                   // (the worlds after it, and the gaps between them)
  for (let y = 0; y < DISK_H; y++) for (let x = 0; x < W; x++) {
    const i = idx(x, y);
    detail[i] = grainAt(x, y);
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
  for (let i = 0; i < ND; i++) if (inside[i] && !polar[i] && elev[i] > seaLevel) { landE.push(elev[i]); landM.push(moist[i]); }
  landE.sort((a, b) => a - b); landM.sort((a, b) => a - b);
  mtnLevel = landE[Math.floor(landE.length * (1 - CFG.mountainShare))];
  maxElev = landE[landE.length - 1];
  const dryLevel = landM[Math.floor(landM.length * CFG.desertShare)];

  for (let i = 0; i < ND; i++) {
    if (!inside[i]) continue;
    if (polar[i]) biome[i] = ICE;
    else if (elev[i] <= seaLevel) biome[i] = OCEAN;
    else if (elev[i] >= mtnLevel) biome[i] = MOUNTAIN;
    else if (moist[i] <= dryLevel) biome[i] = DESERT;
    else biome[i] = GRASS;
    if (isLand(i)) game.landTiles++;
  }
  HOME.land = game.landTiles;

  // distance from land (or the ice wall), for ocean shading
  oceanDist.fill(255);
  const q = [];
  for (let i = 0; i < ND; i++) if (biome[i] !== OCEAN && biome[i] !== VOID) { oceanDist[i] = 0; q.push(i); }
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
  for (let s0 = 0; s0 < ND; s0++) {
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
// Deposits laid while a game is played (each new game's players get a forest and a stone deposit of their own: see
// foundHome). The map's own deposits come from its seed, made the same on every screen; these are listed in
// game.extraDeps ([type, tiles]), which is saved and goes out with the world to players who join, and laid again on
// top of the seed's (layExtraDeps) after loading or joining. baseDeps: how many the seed makes (set once it's made).
let baseDeps = -1;
function addExtraDeposit(type, tiles) {
  if (!tiles || tiles.length < 4) return null;
  (game.extraDeps || (game.extraDeps = [])).push([type, tiles.slice()]);
  addDeposit(type, tiles);
  depsRepaint();
  return deposits[deposits.length - 1];
}
function layExtraDeps() {
  if (baseDeps < 0) return;
  const had = deposits.length > baseDeps;
  deposits.length = baseDeps;
  const L = Array.isArray(game.extraDeps) ? game.extraDeps : [];
  for (const [type, tiles] of L) if (typeof type === 'string' && Array.isArray(tiles)) addDeposit(type, tiles.filter(t => Number.isInteger(t) && t >= 0 && t < N));
  if (had || L.length) depsRepaint();
}
function depsRepaint() { HOME.pic = null; HOME.heldAs = null; }   // (your world's ground picture is painted again, deposits and all)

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
    { type: 'forest', ok: b => b === GRASS, count: HOME.land / 650, min: 14, max: 34, minDist: R + 4 },
    { type: 'stone', ok: b => b === GRASS || b === MOUNTAIN, count: HOME.land / 1700 * 1.2, min: 8, max: 16, minDist: R + 4 },
    { type: 'iron', ok: b => b === MOUNTAIN || b === DESERT, count: HOME.land / 1400, min: 8, max: 16, minDist: 40 },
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
  const oldSites = oldNationSites();               // (where the old AI nations' towns stood: uranium still keeps off them)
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
    const ok = b => b === MOUNTAIN || b === DESERT, count = Math.max(4, Math.round(HOME.land / 60000));
    let made = 0, tries = 0;
    while (made < count && tries++ < count * 60) {
      const i = (rng() * ND) | 0;
      if (!ok(biome[i]) || depositOf[i] >= 0 || building[i] || oldSites.has(i) || d2(i) < 70 ** 2) continue;
      const before = deposits.length;
      addDeposit('uranium', growBlob(i % W, (i / W) | 0, 5 + ((rng() * 5) | 0), j => ok(biome[j]) && depositOf[j] < 0 && !building[j] && !oldSites.has(j)));
      if (deposits.length > before) made++;
    }
    // v62: half as many again, a little closer in (50 tiles from the start, not 70). Added after the deposits above,
    // with nothing drawing on rng after it, so every map (and every save) keeps its old uranium and gains these.
    const extra = Math.ceil(count / 2);
    made = 0; tries = 0;
    while (made < extra && tries++ < extra * 60) {
      const i = (rng() * ND) | 0;
      if (!ok(biome[i]) || depositOf[i] >= 0 || building[i] || oldSites.has(i) || d2(i) < 50 ** 2) continue;
      const before = deposits.length;
      addDeposit('uranium', growBlob(i % W, (i / W) | 0, 5 + ((rng() * 5) | 0), j => ok(biome[j]) && depositOf[j] < 0 && !building[j] && !oldSites.has(j)));
      if (deposits.length > before) made++;
    }
  }
  // Then the other worlds. The share of the land you hold (game.landTiles) is of the worlds open to everyone from the start:
  // one that has to be unlocked counts once someone has land there (see landShare).
  for (const w of AWAY) { generateAway(w); if (!Object.keys(w.needs).length) game.landTiles += w.land; }
  recomputeNetwork();
  home.people = Math.min(CFG.startPeople, home.cap);
  game.started = true;
  game.population = game.peakPop = home.people;
}
// ---------- the other worlds ----------
// Each maker lays one kind of ground, for any world whose sheet names it (`make`). It fills in, for every spot of the
// world's square: w.biome (which of the sheet's ground names, or 255: nothing there), w.hgt (its height) and w.rgb (its
// colour, lit). Ground that shines by itself also gets w.light (red, green, blue and
// how much), drawn over its night side.
const GROUND_MAKERS = { moon: makeMoonGround, aries: makeAriesGround, vulcan: makeVulcanGround, athena: makeAthenaGround, hermes: makeHermesGround, hephaestus: makeHephaestusGround, triton: makeTritonGround, amphitrite: makeAmphitriteGround };
// All the ground out there plays like mountains (slow to spread over), but for lava, which is no ground at all. Every world draws its own random numbers, so one
// never changes another.
function generateAway(w) {
  const S = w.size;
  w.biome = new Uint8Array(S * S).fill(255); w.hgt = new Float32Array(S * S); w.rgb = new Uint8ClampedArray(S * S * 4);
  GROUND_MAKERS[w.sheet.ground.make](w);
  const lava = w.sheet.ground.names.indexOf(w.sheet.ground.lava);
  w.tiles = [];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (w.biome[y * S + x] === 255) continue;
    const i = idx(w.x0 + x, w.y0 + y);
    if (w.biome[y * S + x] === lava) { biome[i] = LAVA; continue; }
    biome[i] = MOUNTAIN; w.tiles.push(i);
  }
  w.land = w.tiles.length;
  layOres(w);
}
// What lies in its ground, as its sheet says: where you land decides what you mine.
function layOres(w) {
  const S = w.size, G = w.sheet.ground, r = mulberry32(SEED + 6161 + (G.seed || 0)), tiles = w.tiles;
  const lat = i => Math.abs(((i / W) | 0) + 0.5 - w.gy) / w.r;     // 0 at the equator, 1 at a pole
  const iceT = i => (lat(i) - G.poles) / (1 - G.poles);            // 0 where the poles begin, 1 at the very pole
  const groundAt = i => (lat(i) > G.poles ? 'Poles' : G.names[w.biome[(((i / W) | 0) - w.y0) * S + i % W - w.x0]]);
  const free = i => biome[i] === MOUNTAIN && depositOf[i] < 0 && worldOf(i) === w;
  w.dep0 = deposits.length;
  for (const type in w.sheet.ores) {
    const O = w.sheet.ores[type], size = O.size, from = deposits.length;
    if (!DEP_TYPES.includes(type) && type !== 'ice') throw new Error(`world-sheets.js: ${w.name} has no such ore as "${type}"`);
    for (const g in O.on) if (g !== 'Poles' && !G.names.includes(g)) throw new Error(`world-sheets.js: ${w.name} has no ground called "${g}" for its ${type}`);
    let apart = O.apart || 0;
    const farOff = i => { for (let k = from; k < deposits.length; k++) { const d = deposits[k]; if ((i % W - d.cx) ** 2 + (((i / W) | 0) - d.cy) ** 2 < apart ** 2) return false; } return true; };
    // ok: where it may lie. A chance under 1 (how readily one starts there) only counts for the first tile
    const lay = (count, ok, starts, tilesOf) => {
      let made = 0, tries = 0;
      while (made < count && tries++ < count * 400) {
        const i = tiles[(r() * tiles.length) | 0], chance = free(i) && ok(i) ? O.on[groundAt(i)] : 0;
        if (!chance || chance < 1 && r() >= chance || !starts(i)) continue;
        const before = deposits.length;
        addDeposit(type, growBlob(i % W, (i / W) | 0, tilesOf(i), j => free(j) && ok(j), r));
        if (deposits.length > before) made++;
      }
    };
    const here = i => O.on[groundAt(i)] > 0, some = () => size[0] + ((r() * (size[1] - size[0])) | 0), count = O.count || Math.round(tiles.length / O.per);
    if (O.poles) {                                 // half near each pole, thicker the nearer the pole
      const north = i => ((i / W) | 0) < w.gy;
      for (const pole of [north, i => !north(i)]) lay(Math.round(count / 2), i => here(i) && pole(i), i => r() < iceT(i) ** O.thick,
        i => Math.round(size[0] + (size[1] - size[0]) * iceT(i) * (0.6 + r() * 0.4)));
    } else lay(count, here, farOff, some);
    for (const more of O.then || []) { apart = more.apart; lay(Math.max(0, more.upTo - (deposits.length - from)), here, farOff, some); }
  }
  w.dep1 = deposits.length;
}
// The ground of a world with no air, like the Moon: plains, highlands and craters. It comes from the map's number, so a
// map always has the same one. It's built as a height map (biomes + mountains + crater bowls and rims) and then lit from
// the upper left, so ridges, crater walls and rims get real light and shadow.
function makeMoonGround(w) {
  const G = w.sheet.ground, S = w.size, c0 = S / 2, R = w.r, N2 = S * S;
  const rnd = mulberry32(SEED + 4242 + G.seed), s = SEED + 300 + G.seed;
  const kind = w.biome, hgt = w.hgt, d = w.rgb, high = new Float32Array(N2), bio = new Float32Array(N2);
  const inside = i => kind[i] !== 255;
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
    if (Math.hypot(x + 0.5 - c0, y + 0.5 - c0) > R) { kind[i] = 255; continue; }
    kind[i] = 0;
    const wx = x + (fbm(x / 40, y / 40, s + 7, 3) - 0.5) * 34;
    const wy = y + (fbm(x / 40, y / 40, s + 8, 3) - 0.5) * 34;
    let basin = 0;
    for (const bs of basins) basin = Math.max(basin, 1 - Math.hypot(wx - bs.x, wy - bs.y) / bs.r);
    bio[i] = fbm(wx / 62, wy / 62, s + 2, 4) * 0.55 - clamp(basin, 0, 1) * 0.45;
    vals.push(bio[i]);
  }
  vals.sort((a, b) => a - b);
  const level = vals[Math.floor(vals.length * G.plains)];

  // 2) height: rugged ridges + hills on the highlands, nearly flat plains with faint wrinkles
  for (let i = 0; i < N2; i++) {
    if (!inside(i)) continue;
    const x = i % S, y = (i / S) | 0;
    const h = smooth(level - 0.025, level + 0.035, bio[i]);       // crisp: for colour and biome
    const hh = smooth(level - 0.08, level + 0.16, bio[i]);        // gentle: for height, so basin edges are soft slopes
    high[i] = h;
    kind[i] = h > 0.5 ? 1 : 0;
    const ridge = 1 - Math.abs(2 * fbm(x / 15, y / 15, s + 5, 4) - 1);
    const hills = fbm(x / 7, y / 7, s + 6, 3);
    const wrinkles = 1 - Math.abs(2 * fbm(x / 22, y / 22, s + 9, 3) - 1);
    hgt[i] = hh * (0.05 + 0.1 * ridge * ridge + 0.08 * hills) + (1 - hh) * (0.035 * wrinkles * wrinkles + 0.01 * hills);
  }

  // 3) craters: dense on the old highlands, sparse on the younger plains
  const craters = [];
  for (let tries = 0; craters.length < G.craters && tries < G.craters * 20; tries++) {
    const a = rnd() * Math.PI * 2, dist = Math.sqrt(rnd()) * R * 0.97;
    const cx = c0 + Math.cos(a) * dist, cy = c0 + Math.sin(a) * dist;
    let cr = 1.2 + Math.pow(rnd(), 5) * 28;
    if (kind[(cy | 0) * S + (cx | 0)] === 0) {          // plains are young: few craters, all small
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
  // 4) colour it: flat tones like your world's, dark and dramatic. Crater
  //    floors a step darker, walls facing the light (upper left) a step lighter, the far walls a step darker.
  const [PLAINS, HIGH] = G.colours;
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
// The red planet's ground: rust plains with patches of dark basalt and cratered highlands, ice at both poles, one giant
// volcano and three smaller ones, and a long canyon. Lit from the upper left, like the Moon's.
function makeAriesGround(w) {
  const G = w.sheet.ground, S = w.size, c0 = S / 2, R = w.r, u = R / 132, rnd = mulberry32(SEED + 6161 + G.seed), s = SEED + 1600 + G.seed;   // (u: its shapes were drawn for a radius of 132)
  const hgt = w.hgt, d = w.rgb, zone = new Uint8Array(S * S), OFF = 255, CANYON = 1, VOLCANO = 2, CALDERA = 3;
  const vol = [{ x: c0 + (rnd() - 0.5) * R * 0.9, y: c0 + (rnd() - 0.5) * R * 0.5, r: R * 0.17 }];
  for (let k = 0; k < 3; k++) vol.push({ x: c0 + (rnd() - 0.5) * R * 1.1, y: c0 + (rnd() - 0.5) * R * 0.9, r: R * (0.05 + rnd() * 0.04) });
  const ca = (rnd() - 0.5) * 0.6, dir = [Math.cos(ca), Math.sin(ca)], perp = [-dir[1], dir[0]];
  const p0 = [c0 + (rnd() - 0.5) * R * 0.3, c0 + (rnd() - 0.2) * R * 0.35], half = R * 0.6, wide = R * 0.045;
  // 1) height, with the volcanoes and the canyon
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    if (Math.hypot(x + 0.5 - c0, y + 0.5 - c0) > R) { zone[i] = OFF; continue; }
    let h = fbm(x / 26 / u, y / 26 / u, s, 5) * 0.55;
    for (const v of vol) {
      const dd = Math.hypot(x - v.x, y - v.y) / v.r;
      if (dd >= 1.6) continue;
      h += 0.7 * Math.pow(1 - dd / 1.6, 1.4) * (v.r / (R * 0.17));
      if (dd < 1.05) zone[i] = VOLCANO;
      if (dd < 0.14) { zone[i] = CALDERA; h -= 0.12; }
    }
    const qx = x - p0[0], qy = y - p0[1], along = qx * dir[0] + qy * dir[1];
    if (Math.abs(along) < half) {
      const across = qx * perp[0] + qy * perp[1] + (fbm(along / 14 / u, 3.3, s + 4, 2) - 0.5) * R * 0.08, half2 = wide * (1 - Math.pow(along / half, 2) * 0.7);
      if (Math.abs(across) < half2) { h -= 0.28 * (1 - Math.abs(across) / half2); zone[i] = CANYON; }
    }
    hgt[i] = h;
  }
  // 2) craters: a bowl with a raised rim (none on the volcanoes, which are young)
  for (let k = 0; k < G.craters; k++) {
    const a = rnd() * Math.PI * 2, dist = Math.sqrt(rnd()) * R * 0.95, cx = c0 + Math.cos(a) * dist, cy = c0 + Math.sin(a) * dist;
    const size = 1.5 + Math.pow(rnd(), 4) * 14, dep = 0.03 + 0.008 * size, cr = size * u, e = cr * 1.4;
    for (let y = Math.max(0, (cy - e) | 0); y <= Math.min(S - 1, (cy + e) | 0); y++) for (let x = Math.max(0, (cx - e) | 0); x <= Math.min(S - 1, (cx + e) | 0); x++) {
      const i = y * S + x;
      if (zone[i] >= VOLCANO) continue;
      const dd = Math.hypot(x - cx, y - cy) / cr;
      if (dd < 1) hgt[i] -= dep * (1 - dd * dd);
      else if (dd < 1.35) hgt[i] += dep * 0.4 * (1 - Math.abs(dd - 1.1) / 0.25);
    }
  }
  // 3) what kind of ground it is, and its colour, lighter on the slopes that face the light
  const g = Math.max(1, Math.round(1.5 * u)), at = (x, y, h) => (x >= 0 && y >= 0 && x < S && y < S && zone[y * S + x] !== OFF ? hgt[y * S + x] : h);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, o = i * 4, z = zone[i];
    if (z === OFF) continue;
    const h = hgt[i], shade = clamp(1 + (at(x - g, y - g, h) - at(x + g, y + g, h)) * 2.8, 0.6, 1.4);
    const fine = fbm(x / 5, y / 5, s + 9, 2), dark = fbm(x / 48 / u, y / 48 / u, s + 2, 4);
    const cap = Math.abs(y + 0.5 - c0) / R > 0.83 + (fbm(x / 10 / u, y / 10 / u, s + 3, 2) - 0.5) * 0.14;
    let col, kind;
    if (cap) { col = mix([244, 240, 236], [222, 200, 186], fine * 0.6); kind = 2; }
    else if (z === CALDERA) { col = [96, 54, 42]; kind = 4; }
    else if (z === VOLCANO) { col = mix([186, 104, 70], [160, 88, 60], fine); kind = 4; }
    else if (z === CANYON) { col = mix([126, 64, 46], [96, 50, 38], fine); kind = 3; }
    else if (dark > 0.6) { col = mix([108, 62, 46], [86, 50, 40], fine); kind = 1; }
    else if (h > 0.33) { col = mix([214, 140, 94], [196, 122, 80], fine); kind = 5; }
    else { col = mix([202, 110, 66], [176, 90, 56], fine); kind = 0; }
    const k = cap ? 1 : shade, j = (hash2(x, y, s + 3) - 0.5) * 5;
    w.biome[i] = kind; d[o] = col[0] * k + j; d[o + 1] = col[1] * k + j; d[o + 2] = col[2] * k + j; d[o + 3] = 255;
  }
}
// The lava world's: black glass plains and ash wastes cut up by lakes of lava, with volcanoes, sulfur flats round them and ridges
// of metal. All of its solid ground hangs together (4 ways, as land spreads), so a colony can get anywhere on it.
function makeVulcanGround(w) {
  const G = w.sheet.ground, S = w.size, c0 = S / 2, R = w.r, N2 = S * S, u = R / 174, rnd = mulberry32(SEED + G.seed), s = SEED + 1300;   // (u: its shapes were drawn for a radius of 174)
  const kind = w.biome, hgt = w.hgt, d = w.rgb, light = w.light = new Uint8ClampedArray(N2 * 4), OFF = 255, SEA = 0, OBSIDIAN = 1, ASH = 2, SULFUR = 3, METAL = 4, VOLCANO = 5;
  const volc = [];
  for (let k = 0; k < G.volcanoes; k++) {
    const a = rnd() * Math.PI * 2, dist = Math.sqrt(rnd()) * R * 0.85;
    volc.push({ x: c0 + Math.cos(a) * dist, y: c0 + Math.sin(a) * dist, r: R * (0.06 + rnd() * 0.09) });
  }
  // 1) height, with the volcanoes, and which one is nearest (in its own sizes)
  const near = new Float32Array(N2).fill(99), nearK = new Uint8Array(N2), vals = [];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    if (Math.hypot(x + 0.5 - c0, y + 0.5 - c0) > R) continue;
    const X = x / u, Y = y / u, wx = X + (fbm(X / 30, Y / 30, s + 1, 3) - 0.5) * 24, wy = Y + (fbm(X / 30, Y / 30, s + 2, 3) - 0.5) * 24;
    let cone = 0;
    for (let k = 0; k < volc.length; k++) {
      const v = volc[k], dd = Math.hypot(x - v.x, y - v.y) / v.r;
      if (dd < near[i]) { near[i] = dd; nearK[i] = k; }
      if (dd < 2.2) cone = Math.max(cone, Math.pow(1 - dd / 2.2, 1.6));
    }
    hgt[i] = fbm(wx / 45, wy / 45, s, 5) + cone * 0.45;
    kind[i] = OBSIDIAN; vals.push(hgt[i]);
  }
  vals.sort((a, b) => a - b);
  const level = vals[Math.floor(vals.length * G.share)];
  // 2) the lava: the low ground, and a lake in each volcano's mouth. Specks of it are filled in, and islands in it drowned
  for (let i = 0; i < N2; i++) if (kind[i] !== OFF && (hgt[i] < level || near[i] < 0.2)) kind[i] = SEA;
  dropSpecks(kind, S, SEA, OBSIDIAN, 12);
  dropSpecks(kind, S, OBSIDIAN, SEA, dropSpecks(kind, S, OBSIDIAN, SEA, 0));   // (all but the biggest)
  // 3) what the rest is
  for (let i = 0; i < N2; i++) {
    if (kind[i] !== OBSIDIAN) continue;
    const X = i % S / u, Y = ((i / S) | 0) / u, nd = near[i], sulf = fbm(X / 22, Y / 22, s + 6, 3);
    if (nd < 1.1) kind[i] = VOLCANO;
    else if (sulf > 0.7 || nd < 2.4 && sulf > 0.57) kind[i] = SULFUR;
    else if (hgt[i] > level + 0.06 && 1 - Math.abs(2 * fbm(X / 12, Y / 12, s + 5, 4) - 1) > 0.86) kind[i] = METAL;
    else if (fbm(X / 40, Y / 40, s + 7, 3) > 0.5) kind[i] = ASH;
  }
  // 4) its colour, lit from the upper left, and the light of what is molten
  const at = (x, y, h) => (x >= 0 && y >= 0 && x < S && y < S && kind[y * S + x] !== OFF ? hgt[y * S + x] : h);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, o = i * 4, b = kind[i];
    if (b === OFF) continue;
    const X = x / u, Y = y / u, h = hgt[i], nd = near[i], fine = fbm(x / 3, y / 3, s + 3, 2);
    const shade = clamp(1 + (at(x - 1, y - 1, h) - at(x + 1, y + 1, h)) * 5 * u, 0.55, 1.45), lit = c => [c[0] * shade, c[1] * shade, c[2] * shade];
    let col, glow = 0;
    if (b === SEA) {
      const plate = fbm(X / 10, Y / 10, s + 8, 3), molten = nd < 0.3 ? 1 : clamp((level - h) * 12, 0, 1);   // the deeper, the more open melt
      if (Math.abs(fbm(X / 7, Y / 7, s + 9, 3) - 0.5) < 0.03) { col = [255, 196, 84]; glow = 1; }           // a crack between two plates
      else if (plate > 0.56 - molten * 0.1) { col = mix([112, 34, 18], [140, 46, 22], fine * 0.6); glow = 0.2; }   // a plate of cooler crust
      else { col = mix([248, 118, 30], [196, 50, 16], plate); glow = 0.72; }
    } else if (b === VOLCANO) {
      col = nd < 0.3 ? lit([92, 70, 60]) : lit(mix([48, 38, 36], [72, 56, 50], fine * 0.7));
      const v = volc[nearK[i]], ang = Math.atan2(y - v.y, x - v.x) + (fbm(X / 9, Y / 9, s + 21, 2) - 0.5) * 1.4 * nd;   // dark red streaks running down from its mouth
      const t = clamp((vnoise(Math.cos(ang) * 9 + nearK[i] * 17, Math.sin(ang) * 9, s + 20) - 0.72 - nd * 0.14) * 9, 0, 1);
      if (t > 0) { col = mix(col, [150, 52, 26], t); glow = t * (1 - nd * 0.7) * 0.4; }
    } else if (b === SULFUR) {
      const sv = fbm(X / 9, Y / 9, s + 15, 3);
      col = sv > 0.5 ? mix([204, 178, 66], [216, 200, 122], (sv - 0.5) * 2) : mix([172, 122, 48], [204, 178, 66], sv * 2);
      if (nd < 2.4) col = mix(col, [148, 162, 70], clamp((2.4 - nd) * 0.2, 0, 0.4));                        // greener near a volcano
      col = lit(hash2(x, y, s + 11) > 0.985 ? [236, 228, 184] : col);
    } else if (b === METAL) col = lit(hash2(x, y, s + 12) > 0.975 ? [196, 190, 192] : mix([132, 68, 44], [80, 58, 52], fine * 0.7));
    else if (b === ASH) col = lit(mix([124, 116, 110], [98, 92, 88], fine * 0.7));
    else if (Math.abs(fbm(X / 18, Y / 18, s + 13, 3) - 0.5) < 0.008) { col = [120, 48, 28]; glow = 0.35; }  // a crack in the glass, with a glow deep down
    else {
      col = lit(mix([34, 30, 36], [50, 44, 52], fine * 0.7));
      if (shade > 1.25 && hash2(x, y, s + 14) > 0.8) col = mix(col, [150, 150, 172], 0.5);
    }
    d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255;
    if (glow > 0.05) { light[o] = 255; light[o + 1] = 110 + 70 * glow; light[o + 2] = 30; light[o + 3] = glow * 200; }
  }
}
// For a small moon: ground(x, y, i) gives each spot its [kind, colour, height]. The heights are lit from the upper left; `relief`: how strongly
function layMoon(w, ground, relief) {
  const S = w.size, c0 = S / 2, hgt = w.hgt, kind = w.biome, d = w.rgb;
  for (let i = 0; i < S * S; i++) {
    const x = i % S, y = (i / S) | 0;
    if (Math.hypot(x + 0.5 - c0, y + 0.5 - c0) > w.r) continue;
    const [k, col, h] = ground(x, y, i);
    kind[i] = k; hgt[i] = h; d[i * 4] = col[0]; d[i * 4 + 1] = col[1]; d[i * 4 + 2] = col[2]; d[i * 4 + 3] = 255;
  }
  for (let i = 0; i < S * S; i++) {
    if (kind[i] === 255) continue;
    const a = i - S - 1, b = i + S + 1, slope = (kind[b] === 255 ? hgt[i] : hgt[b]) - (kind[a] === 255 ? hgt[i] : hgt[a]), k = clamp(1 + slope * relief, 0.7, 1.3);
    for (let c = i * 4; c < i * 4 + 3; c++) d[c] *= k;
  }
}
// Bright ice crossed by brown cracks with raised edges, like Europa: long wide ones, and a net of finer ones
function makeAthenaGround(w) {
  const s = SEED + w.sheet.ground.seed;
  layMoon(w, (x, y) => {
    const wide = Math.abs(fbm(x / 25, y / 25, s + 2, 3) - 0.5), thin = Math.abs(fbm(x / 12, y / 12, s + 3, 3) - 0.5), rough = fbm(x / 22, y / 22, s + 1, 3);
    let col = mix([236, 232, 222], [206, 204, 198], fbm(x / 30, y / 30, s, 4)), h = fbm(x / 9, y / 9, s + 4, 3) * 0.3;
    if (rough > 0.6) { col = mix(col, [184, 160, 136], clamp((rough - 0.6) * 8, 0, 0.5)); h += (hash2(x >> 1, y >> 1, s + 5) - 0.5) * 0.12; }   // jumbled blocks of ice
    const a = 1 - wide / 0.014, b = 1 - thin / 0.009, deep = Math.max(a, b * 0.7);
    if (deep > 0) return [1, mix(col, [140, 86, 58], 0.5 + 0.4 * deep), h + 0.16 * (1 - deep)];
    return [0, col, h + (wide < 0.03 ? 0.1 : 0)];
  }, 1.6);
}
// Dark, ancient crust full of bright craters, with one giant ringed basin, like Callisto
function makeHermesGround(w) {
  const G = w.sheet.ground, S = w.size, c0 = S / 2, R = w.r, s = SEED + G.seed, rnd = mulberry32(s), bright = new Float32Array(S * S), dent = new Float32Array(S * S);
  for (let k = 0; k < G.craters; k++) {
    const a = rnd() * Math.PI * 2, dist = Math.sqrt(rnd()) * R, cr = 1 + Math.pow(rnd(), 5) * 13, cx = c0 + Math.cos(a) * dist, cy = c0 + Math.sin(a) * dist;
    for (let y = Math.max(0, (cy - cr * 2) | 0); y <= Math.min(S - 1, (cy + cr * 2) | 0); y++) for (let x = Math.max(0, (cx - cr * 2) | 0); x <= Math.min(S - 1, (cx + cr * 2) | 0); x++) {
      const i = y * S + x, dd = Math.hypot(x - cx, y - cy) / cr;
      if (dd >= 2) continue;
      bright[i] = Math.max(bright[i], dd < 1 ? (cr > 4 ? 0.45 + 0.45 * dd : 0.9) : (2 - dd) * 0.45);      // pale ice thrown out round it
      dent[i] += (0.05 + cr * 0.012) * (dd < 1 ? dd * dd - 1 : dd < 1.4 ? 0.4 * (1 - Math.abs(dd - 1.15) / 0.25) : 0);   // a bowl with a rim
    }
  }
  const bx = c0 + (rnd() - 0.5) * R, by = c0 + (rnd() - 0.5) * R, br = R * 0.25;
  layMoon(w, (x, y, i) => {
    const bd = Math.hypot(x - bx, y - by) / br, ring = bd < 2.2 ? (0.5 + 0.5 * Math.cos(bd * Math.PI * 5)) * (1 - bd / 2.2) : 0;
    const col = mix(mix(mix([74, 68, 62], [98, 90, 82], fbm(x / 20, y / 20, s, 4)), [140, 132, 122], ring * 0.35), [204, 197, 186], bright[i] * (0.8 + hash2(x, y, s + 1) * 0.2));
    return [bright[i] > 0.42 ? 1 : 0, col, fbm(x / 9, y / 9, s + 2, 3) * 0.25 + ring * 0.12 + dent[i]];
  }, 2);
}
// Yellow sulfur plains with volcanic vents, each in a ring of fresh red sulfur, like Io. The hot ones glow in the dark
function makeHephaestusGround(w) {
  const G = w.sheet.ground, S = w.size, c0 = S / 2, s = SEED + G.seed, rnd = mulberry32(s), light = w.light = new Uint8ClampedArray(S * S * 4);
  const vents = Array.from({ length: G.vents }, (_, k) => {
    const a = rnd() * Math.PI * 2, dist = Math.sqrt(rnd()) * w.r * 0.9;
    return { x: c0 + Math.cos(a) * dist, y: c0 + Math.sin(a) * dist, r: 3 + rnd() * 7, hot: k % 5 < 2 };
  });
  layMoon(w, (x, y, i) => {
    const m = fbm(x / 18, y / 18, s, 4), f = fbm(x / 5, y / 5, s + 1, 2);
    let col = m > 0.55 ? mix([214, 194, 96], [232, 226, 190], clamp((m - 0.55) * 3, 0, 1)) : mix([190, 128, 62], [214, 194, 96], m / 0.55), kind = 0, h = m * 0.5 + f * 0.12;
    col = mix(col, [col[0] * 0.8, col[1] * 0.8, col[2] * 0.8], f * 0.5);
    const wx = x + (fbm(x / 6, y / 6, s + 2, 2) - 0.5) * 8, wy = y + (fbm(x / 6, y / 6, s + 3, 2) - 0.5) * 8;   // (no vent is quite round)
    let dd = 9, vent = null;
    for (const v of vents) { const k = Math.hypot(wx - v.x, wy - v.y) / v.r; if (k < dd) { dd = k; vent = v; } }
    if (dd < 2.4) {
      h += 0.3 * (dd < 1 ? dd : 1 - (dd - 1) / 1.4);                                    // a low cone with a pit in it
      if (dd >= 1) { kind = 1; col = mix(col, [172, 66, 42], 0.75 * (1 - (dd - 1) / 1.9)); }
      else {
        kind = 2; col = mix([40, 31, 27], [78, 44, 34], dd);
        const hot = vent.hot ? clamp((0.55 - dd) / 0.4, 0, 1) : 0;
        if (hot > 0) { col = mix(col, [255, 150, 50], 0.4 + 0.6 * hot); light.set([255, 110 + 70 * hot, 30, 200 * hot], i * 4); }
      }
    }
    return [kind, col, h];
  }, 1.8);
}
// Pinkish nitrogen ice, dimpled like a melon, with a bright cap at its south pole that dark geyser streaks blow across, like Triton
function makeTritonGround(w) {
  const s = SEED + w.sheet.ground.seed, c0 = w.size / 2;
  layMoon(w, (x, y) => {
    let col = mix([222, 196, 186], [196, 166, 156], fbm(x / 24, y / 24, s, 4)), h = fbm(x / 10, y / 10, s + 4, 3) * 0.2;
    const dimple = Math.abs(fbm(x / 7, y / 7, s + 1, 3) - 0.5);
    if (dimple < 0.04) { col = mix(col, [166, 138, 132], 0.6); h += 0.1 * (1 - dimple / 0.04); }      // the ridges between the dimples
    if ((y + 0.5 - c0) / w.r < 0.35 + (fbm(x / 14, y / 14, s + 2, 2) - 0.5) * 0.3) return [0, col, h];
    const dark = fbm(x / 3, y / 16, s + 3, 3);
    col = mix(col, [240, 230, 224], 0.7);
    return dark > 0.66 ? [2, mix(col, [96, 76, 74], 0.75), h * 0.5] : [1, col, h * 0.5];
  }, 1.6);
}
// Blue-white plates of ice over a frozen ocean, with dark cracks between them
function makeAmphitriteGround(w) {
  const s = SEED + w.sheet.ground.seed;
  layMoon(w, (x, y) => {
    let col = mix([210, 228, 242], [180, 206, 228], fbm(x / 26, y / 26, s, 4)), h = fbm(x / 9, y / 9, s + 4, 3) * 0.3;
    if (fbm(x / 40, y / 40, s + 1, 3) > 0.6) { col = mix(col, [160, 194, 226], 0.5); h *= 0.3; }     // smooth, where it froze over again
    const crack = Math.abs(fbm(x / 14, y / 14, s + 2, 3) - 0.5);
    if (crack < 0.018) return [1, mix([58, 98, 136], [92, 134, 170], crack / 0.018), h - 0.12];
    return [0, col, h + (crack < 0.03 ? 0.08 : 0)];
  }, 1.6);
}
// In a square of S x S, every patch of kind `a` (joined 4 ways) smaller than `least` tiles turns into kind `b`. Returns the size of the biggest patch
function dropSpecks(kind, S, a, b, least) {
  const seen = new Uint8Array(S * S), q = [];
  let most = 0;
  for (let k = 0; k < S * S; k++) {
    if (kind[k] !== a || seen[k]) continue;
    q.length = 0; q.push(k); seen[k] = 1;
    for (let h = 0; h < q.length; h++) {
      const x = q[h] % S, y = (q[h] / S) | 0;
      for (const [dx, dy] of DIRS4) {
        const n = (y + dy) * S + x + dx;
        if (x + dx < 0 || y + dy < 0 || x + dx >= S || y + dy >= S || kind[n] !== a || seen[n]) continue;
        seen[n] = 1; q.push(n);
      }
    }
    most = Math.max(most, q.length);
    if (q.length < least) for (const i of q) kind[i] = b;
  }
  return most;
}
const seabedCol = (x, y) => (hash2(x, y, SEED + 31) < 0.08 ? [196, 200, 188]       // salt
  : mix([92, 70, 52], [128, 104, 78], hash2(x, y, SEED + 32)));
function boilSea(cx, cy, R, quiet, k) {
  const reach = blastReach(R, k), x0 = Math.max(0, cx - reach), y0 = Math.max(0, cy - reach), x1 = Math.min(W - 1, cx + reach), y1 = Math.min(DISK_H - 1, cy + reach);   // (the only seas are your world's)
  let n = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = idx(x, y);
    if (biome[i] !== OCEAN || !inBlast(cx, cy, R, x - cx, y - cy, k)) continue;
    boiled[i] = 1; n++;
  }
  if (!n || !HOME.pic || x1 < x0 || y1 < y0) return n;
  const g = HOME.pic.getContext('2d'), w = x1 - x0 + 1, img = g.getImageData(x0, y0, w, y1 - y0 + 1), d = img.data;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!boiled[idx(x, y)]) continue;
    const c = seabedCol(x, y), j = (hash2(x, y, SEED + 33) - 0.5) * 12, o = ((y - y0) * w + (x - x0)) * 4;
    d[o] = c[0] + j; d[o + 1] = c[1] + j; d[o + 2] = c[2] + j; d[o + 3] = 255;
  }
  g.putImageData(img, x0, y0);
  HOME.heldAs = null;                              // (from far out your world is drawn from a copy: heldPic)
  if (!quiet) for (let j = 0; j < 30 && game.smoke.length < 800; j++) {     // a wall of steam over it
    const a = hash2(cx, cy, j) * 6.283, d2 = (0.3 + hash2(cy, cx, j) * 0.8) * R;
    addSmoke(cx + Math.cos(a) * d2, cy + Math.sin(a) * d2, 0, 0, true, { life: 6, size: 3.5, rise: 10, vx: Math.cos(a) * 0.6, vy: Math.sin(a) * 0.4 });
  }
  return n;
}

// ---------- nuked wasteland: what a nuclear bomb leaves behind, for good ----------
// The ground a nuclear bomb blasts: a ragged blotch about R tiles across (from 0.7 to 1.25 of R, lumpy, with a frayed
// edge), not a neat circle. dx, dy are tiles from where it hit (cx, cy). The same on every screen and after loading:
// it comes only from cx, cy and R, through hash2 and vnoise (whole numbers and plain arithmetic, no sin or sqrt).
// k = 1: a fusion blast's own shape (inShrapnel). Kept as a 4th number in game.nuked and game.boiled, so a save
// or a shared world puts each crater back with the shape it was made with.
const blastReach = (R, k) => k ? Math.ceil(R * SHRAP.far * 1.38 + 2) : Math.ceil(R * 1.25 + 1.5);   // no tile further than this is ever in it
function inBlast(cx, cy, R, dx, dy, k) {
  if (k) return inShrapnel(cx, cy, R, dx, dy);
  const s = Math.imul(cx | 0, 7919) ^ Math.imul(cy | 0, 104729), x = cx + dx, y = cy + dy;
  const n = vnoise(x / 3.2, y / 3.2, s) * 0.6 + vnoise(x / 1.6, y / 1.6, s + 1) * 0.4;   // big lobes, smaller bites
  const lump = Math.min(1, Math.max(0, (n - 0.5) * 2.2 + 0.5));
  const r = R * (0.7 + 0.55 * lump) + (hash2(x, y, s + 2) - 0.5) * 2.2;   // and a frayed, tile-by-tile edge
  return dx * dx + dy * dy <= r * r + 0.5;
}
// A fusion blast's footprint, "light shrapnel" (picked on the blast-shape generator page: arm length 0.35, arm count 90,
// thinness 8, unevenness 0.65, blast to blast 0.45, scorch streaks 0.3, edge softness 1.9). No hard edge: solid in the
// middle, then the debris thins out gradually, with thin shrapnel arms of random length poking out further, busier on
// some sides than others, and each blast throwing a different amount. Like inBlast, the same on every screen and after
// loading: it comes only from cx, cy and R (whole-number hashes and plain arithmetic: no sin, sqrt or powers).
const SHRAP = { arms: 0.35, count: 90, uneven: 0.65, vary: 0.45, streak: 0.3, q0: 0.45, q1: 1.9 };
SHRAP.far = 0.72 + 0.1 + SHRAP.streak + (1 + SHRAP.vary) * (1 + SHRAP.uneven) * SHRAP.arms * 1.45;   // the longest any arm can be, x R
// direction round a point without trig: 0..4 once round
const diamondAngle = (dx, dy) => dy >= 0 ? (dx >= 0 ? dy / (dx + dy || 1) : 1 - dx / (-dx + dy)) : (dx < 0 ? 2 - dy / (-dx - dy) : 3 + dx / (dx - dy));
// smooth noise going round once (a, 0..4), f bumps a turn
function ringNoise(a, f, s) {
  const x = a / 4 * f, i = Math.floor(x), t = x - i, u = t * t * (3 - 2 * t);
  const p = hash2(((i % f) + f) % f, 0, s), q = hash2((((i + 1) % f) + f) % f, 0, s);
  return p + (q - p) * u;
}
let shrapLast = null;                              // (the last blast's numbers: inShrapnel runs on every tile round one spot)
function shrapOf(cx, cy, R) {
  const L = shrapLast;
  if (L && L.cx === cx && L.cy === cy && L.R === R) return L;
  const S = SHRAP, s = Math.imul(cx | 0, 7919) ^ Math.imul(cy | 0, 104729), k = 1 + S.vary * (hash2(s, 9, 9) * 2 - 1);
  const far = R * S.far * 1.38, solid = R * 0.72;
  // the arms keep the same width in tiles at any size: a fusion blast (90) has 90 round it, a nuke (16) 16; the wider
  // arms and the scorch streaks scale the same way (31 and 70 at 90 across)
  const per = n => Math.max(6, Math.round(n * R / 90));
  return (shrapLast = { cx, cy, R, s, k, far2: far * far, solid2: solid * solid * S.q0, f: per(S.count), f2: per(31), f3: per(70) });
}
function inShrapnel(cx, cy, R, dx, dy) {
  const S = SHRAP, B = shrapOf(cx, cy, R), d2 = dx * dx + dy * dy;
  if (d2 <= B.solid2) return true;                 // (the solid middle, whichever way)
  if (d2 > B.far2) return false;
  const a = diamondAngle(dx, dy), s = B.s;
  const p = ringNoise(a, B.f, s + 6), p2 = p * p, p4 = p2 * p2;          // thin arms (to the 8th: thinness 8)
  const q = ringNoise(a, B.f2, s + 7), q2 = q * q, st = ringNoise(a, B.f3, s + 1);  // a few wider ones; the scorch streaks
  const side = 1 - S.uneven + 2 * S.uneven * ringNoise(a, 4, s + 8);          // busier on some sides
  const r = R * (0.72 + 0.1 * ringNoise(a, 5, s) + S.streak * st * st + B.k * side * S.arms * (p4 * p4 + 0.45 * q2 * q2 * q2));
  const qq = d2 / (r * r);
  if (qq <= S.q0) return true;
  if (qq >= S.q1) return false;
  const T = (qq - S.q0) / (S.q1 - S.q0), g = 0.4 * vnoise(dx / 2, dy / 2, s + 3) + 0.6 * hash2(dx, dy, s + 4);
  return g > T * T * 0.5 + T * 0.55;               // thinner and thinner further out
}
// Mark the land in the blast (inBlast) around (cx, cy) as nuked and take its deposits off the map. Safe to run again on the same spot
// (loading a save, joining a shared world). It stays on the world it hit. Returns the land tiles inside, how many were newly nuked, and how many
// deposit tiles went.
function scarLand(cx, cy, R, k) {
  const tiles = [];
  let fresh = 0, deps = 0;
  const reach = blastReach(R, k), w = worldXY(cx, cy);
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
    if (!inb(cx + dx, cy + dy) || !inBlast(cx, cy, R, dx, dy, k)) continue;
    const i = idx(cx + dx, cy + dy);
    if (!isLand(i) || worldOf(i) !== w) continue;
    tiles.push(i);
    if (!nuked[i]) fresh++;
    nuked[i] = k ? 2 : 1;                          // (the last blast over it decides how it looks: 2 = a fusion blast's, clean)
    if (depositOf[i] >= 0) { depositOf[i] = -1; deps++; }
  }
  for (const d of deposits) {                      // what's left of a deposit the blast cut into (maybe nothing)
    if (!d.tiles.some(t => nuked[t])) continue;
    d.tiles = d.tiles.filter(t => !nuked[t]);
    if (d.tiles.length) {
      d.cx = d.tiles.reduce((a, t) => a + (t % W), 0) / d.tiles.length;
      d.cy = d.tiles.reduce((a, t) => a + ((t / W) | 0), 0) / d.tiles.length;
    }
  }
  return { tiles, fresh, deps };
}
// A nuclear bomb went off: the land it hit is no one's now (whoever held it), so anyone can claim it
// again, at the price of mountains. Runs on every screen of a shared world, like the blast. Returns how many owned
// tiles were lost and how many deposit tiles went.
function falloutLand(cx, cy, R, k) {
  (game.nuked || (game.nuked = [])).push(k ? [cx, cy, R, k] : [cx, cy, R]);
  const { tiles, deps } = scarLand(cx, cy, R, k);
  let taken = 0;
  for (const i of tiles) {
    if (owner[i]) { owner[i] = 0; countryOf[i] = -1; game.ownedCount--; taken++; }
  }
  rebuildFrontiers();
  for (const i of tiles) {                         // the blasted land and the new borders around it
    const x = i % W, y = (i / W) | 0;
    paintTerr(i);
    for (const [dx, dy] of DIRS4) {
      if (!inb(x + dx, y + dy)) continue;
      const n = idx(x + dx, y + dy);
      if (owner[n]) paintTerr(n);
    }
  }
  recomputeNetwork();                              // a country cut in two splits; one with no land left is gone
  game.landDirty = game.bldDirty = true;
  paintCrater(cx, cy, R, k);
  return { taken, deps };
}
// unowned land touching players' land (where pushes go), and players' tiles touching another player's
function rebuildFrontiers() {
  frontier.clear(); pfront.clear();
  for (const [a, b] of LIVED) for (let t = a; t < b; t++) {
    if (!owner[t]) continue;
    const x = t % W, y = (t / W) | 0;
    for (const [dx, dy] of DIRS4) {
      if (!inb(x + dx, y + dy)) continue;
      const n = idx(x + dx, y + dy);
      if (!owner[n] && isLand(n)) frontier.add(n);
      else if (owner[n] && owner[n] !== owner[t]) pfront.add(t);
    }
  }
}
// the colour of nuked ground: charred grey-brown, flecked here and there with sickly green (a fusion blast's, n = 2:
// no green, the flecks are black soot instead)
const wasteCol = (x, y, n) => (hash2(x, y, SEED + 21) < 0.06 ? (n === 2 ? [30, 27, 25] : [118, 142, 64])
  : mix([50, 46, 42], [86, 76, 64], hash2(x, y, SEED + 22)));
// repaint the nuked tiles around (cx, cy) on the terrain image (paintTerrain does the same for the whole world)
function paintCrater(cx, cy, R, k) {
  const on = worldXY(cx, cy), r = blastReach(R, k);
  const x0 = Math.max(on.x0, cx - r), y0 = Math.max(on.y0, cy - r), x1 = Math.min(on.x0 + on.size - 1, cx + r), y1 = Math.min(on.y0 + on.size - 1, cy + r);
  if (!on.pic || x1 < x0 || y1 < y0) return;       // (not painted yet: paintTerrain will draw them)
  const g = on.pic.getContext('2d'), w = x1 - x0 + 1, img = g.getImageData(x0 - on.x0, y0 - on.y0, w, y1 - y0 + 1), d = img.data;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const n = nuked[idx(x, y)];
    if (!n) continue;
    const c = wasteCol(x, y, n), j = (hash2(x, y, SEED + 9) - 0.5) * 10, o = ((y - y0) * w + (x - x0)) * 4;
    d[o] = c[0] + j; d[o + 1] = c[1] + j; d[o + 2] = c[2] + j; d[o + 3] = 255;
  }
  g.putImageData(img, x0 - on.x0, y0 - on.y0);
  on.heldAs = null;                                // (what is drawn of another world, or of yours from far out, is a copy: heldPic)
}
// put back every crater in game.nuked: after loading a save, or joining a shared world (whose snapshot carries
// game.nuked and the tile owners, but not this screen's own terrain and deposit list)
function scarCraters() {
  let fresh = 0;
  for (const [x, y, R, k] of game.nuked || []) fresh += scarLand(x, y, R, k).fresh;
  if (fresh) for (const [x, y, R, k] of game.nuked) paintCrater(x, y, R, k);
  for (const [x, y, R, k] of game.boiled || []) boilSea(x, y, R, true, k);
}

// ======================================================================
// terrain image
// ======================================================================
// Each world's ground is a picture of its own square, a pixel per tile, made when it is first drawn.
function groundPic(w) { return w.pic || (w.pic = paintTerrain(w)); }
function paintTerrain(w) {
  const pic = document.createElement('canvas'), S = w.size, away = w === HOME ? null : w;
  pic.width = pic.height = S;
  const g = pic.getContext('2d');
  const img = g.createImageData(S, S), d = img.data;
  const SHALLOW = [96, 152, 192], DEEP = [55, 108, 158];
  const GR_LO = [166, 199, 122], GR_HI = [182, 194, 132], HILL = [212, 192, 148];
  const DS_A = [231, 210, 152], DS_B = [212, 186, 124];
  const MT_LO = [150, 146, 136], MT_HI = [240, 240, 236];
  const oreCol = w.look.ore;
  const FOREST_A = [78, 126, 60], FOREST_B = [98, 146, 72], STONE = [168, 172, 176], IRON = [156, 98, 74];
  for (let k = 0; k < S * S; k++) {
    const x = w.x0 + k % S, y = w.y0 + ((k / S) | 0), i = idx(x, y), o = k * 4;
    let c;
    const b = biome[i];
    if (b === VOID) continue;                      // transparent: space shows through
    if (b === OCEAN) {
      c = mix(SHALLOW, DEEP, clamp(oceanDist[i] / 16, 0, 1));
    } else if (b === GRASS) {
      const h = clamp((elev[i] - seaLevel) / (mtnLevel - seaLevel), 0, 1);
      c = mix(GR_LO, GR_HI, h);
      if (detail[i] > 0.58 && h > 0.3) c = mix(c, HILL, clamp((detail[i] - 0.58) * 3.5, 0, 0.75));
    } else if (b === DESERT) {
      c = mix(DS_A, DS_B, clamp((detail[i] - 0.3) * 1.6, 0, 1));
    } else if (b === ICE) {
      // polar ice sheet: pale blue, a little brighter on higher ground, with darker crevasses
      c = mix([188, 212, 232], [234, 243, 250], clamp((elev[i] - seaLevel) * 2.2 + (detail[i] - 0.5) * 0.6, 0, 1));
      if (detail[i] > 0.6 && detail[i] < 0.63) c = mix(c, [140, 172, 204], 0.6);
    } else if (away) {
      c = [away.rgb[o], away.rgb[o + 1], away.rgb[o + 2]];
    } else if (b === WALL) {
      // bright cliff top on the inside, colder blue toward the drop into space, with cracks
      c = mix([248, 251, 253], [150, 178, 206], clamp(iceT[i] * 0.9 + (detail[i] - 0.5) * 0.4, 0, 1));
      if (detail[i] > 0.62) c = mix(c, [190, 212, 232], 0.7);
    } else {
      const h = clamp((elev[i] - mtnLevel) / (maxElev - mtnLevel + 1e-6), 0, 1);
      c = mix(MT_LO, MT_HI, clamp(h * 1.2 + (detail[i] - 0.5) * 0.5, 0, 1));
    }
    const dep = depositOf[i];
    if (dep >= 0) {
      const t = deposits[dep].type;
      if (t === 'forest') c = hash2(x, y, SEED + 1) > 0.5 ? FOREST_A : FOREST_B;
      else if (t === 'stone') c = mix(STONE, [120, 124, 128], hash2(x, y, SEED + 2) * 0.5);
      else if (t === 'ice') {                     // polar ice, like your world's caps: drifts of white and pale blue, with crevasses
        const dt = grainAt(x, y);
        c = mix([196, 216, 234], [242, 247, 251], clamp((dt - 0.5) * 2.2 + 0.55 + (hash2(x, y, SEED + 6) - 0.5) * 0.15, 0, 1));
        if (dt > 0.6 && dt < 0.625) c = mix(c, [140, 172, 204], 0.65);
      }
      else if (t === 'helium') c = mix([150, 156, 172], [182, 188, 206], hash2(x, y, SEED + 7));   // pale silver dust
      else if (t === 'uranium' && away && !away.look.uraniumGlows) c = mix([58, 74, 56], [88, 106, 72], hash2(x, y, SEED + 5));   // dull green-black ore: no glow there
      else if (t === 'uranium') c = hash2(x, y, SEED + 4) < 0.45 ? mix([150, 255, 90], [200, 255, 120], hash2(x, y, SEED + 5))   // glowing green ore
        : mix([46, 52, 50], [64, 70, 66], hash2(x, y, SEED + 5));   // in near-black rock: nothing else on the map looks like it
      else c = mix(...(oreCol && oreCol.iron || [IRON, [110, 66, 50]]), hash2(x, y, SEED + 3) * 0.5);
    }
    if (nuked[i]) c = wasteCol(x, y, nuked[i]);              // nuked wasteland (see scarLand)
    if (boiled[i]) c = seabedCol(x, y);            // a sea a fusion blast boiled dry (see boilSea)
    const j = away && dep < 0 && !nuked[i] ? 0 : (hash2(x, y, SEED + 9) - 0.5) * (b === OCEAN ? 4 : 10);
    d[o] = c[0] + j; d[o + 1] = c[1] + j; d[o + 2] = c[2] + j; d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return pic;
}

// Forests and deposits up close. Each tile gets a patch of ground (forest floor, gravel, rust-stained earth)
// and one to three pieces picked by the tile's own hash: mixed trees with stands of conifers, boulders and
// rubble, ore chunks with bright flecks. Thick in the middle of a deposit, thinner and smaller at its edge.
const GROUND = { forest: 'rgba(32,62,30,0.36)', stone: 'rgba(118,122,126,0.38)', iron: 'rgba(120,66,44,0.42)', uranium: 'rgba(44,58,38,0.5)', helium: 'rgba(196,204,224,0.32)' };
const ROCKS = { stone: ['rockA', 'rockB', 'rockC'], iron: ['oreA', 'oreB', 'oreC'], uranium: ['uranium', 'uranium', 'rockC'] };   // uranium: its own green-crystal rock, with a few plain ones
// Paint the deposits of tiles x0..x1, y0..y1 into context g: `s` = g pixels per tile, `devK` = device pixels per
// g pixel, map(wx, wy) = where a world point lands in g. Used straight onto the screen, and for the chunk cache.
function paintDeposits(g, x0, y0, x1, y1, s, devK, map) {
  const hasDocks = game.buildings.some(b => b.type === 'dock');   // (most worlds have none: skip the search per tile)
  const ground = { forest: new Path2D(), stone: new Path2D(), iron: new Path2D(), uranium: new Path2D(), helium: new Path2D() };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dep = depositOf[idx(x, y)];
    if (dep < 0 || deposits[dep].type === 'ice') continue;   // (ice is just its ground: nothing drawn over it)
    const [sx, sy] = map(x + 0.5 + (hash2(x, y, 31) - 0.5) * 0.3, y + 0.5 + (hash2(x, y, 32) - 0.5) * 0.3);
    const r = s * (0.62 + hash2(x, y, 33) * 0.2), gp = ground[deposits[dep].type];
    gp.moveTo(sx + r, sy); gp.arc(sx, sy, r, 0, Math.PI * 2);
  }
  for (const t in ground) { g.fillStyle = GROUND[t]; g.fill(ground[t]); }
  const sprite = (name, wx, wy, size) => {         // as drawSprite, onto g
    const ras = RAS[name];
    if (!ras) return;
    const img = size * devK <= 44 ? ras[1] : ras[0], [sx, sy] = map(wx, wy), smooth = g.imageSmoothingEnabled;
    if (PIXEL_ART.has(name)) g.imageSmoothingEnabled = size * devK < img.width;
    g.drawImage(img, sx - size / 2, sy - size / 2, size, size);
    g.imageSmoothingEnabled = smooth;
  };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {     // row by row, so nearer rows overlap the ones behind
    const i = idx(x, y), dep = depositOf[i];
    if (dep < 0 || building[i] || (hasDocks && underDock(x, y))) continue;
    const t = deposits[dep].type;
    if (t === 'ice') continue;
    if (t === 'helium') {                          // glitter dust: no rocks, just sparkling grains (they twinkle in drawUraniumGlow)
      for (let k = 0; k < 7; k++) {
        const [gx, gy] = map(x + 0.1 + hash2(x + k, y, 61) * 0.8, y + 0.1 + hash2(x, y + k, 62) * 0.8), q = Math.max(1, s * 0.035);
        g.fillStyle = k < 2 ? '#ffffff' : '#e2e8f6'; g.fillRect(gx - q / 2, gy - q / 2, q, q);
        if (k < 2) { g.fillStyle = 'rgba(214,226,250,0.9)'; g.fillRect(gx - q * 2, gy - q / 4, q * 4, q / 2); g.fillRect(gx - q / 4, gy - q * 2, q / 2, q * 4); }
      }
      if (hash2(x, y, 63) < 0.25) sprite('rockC', x + 0.5, y + 0.55, s * 1.1);
      continue;
    }
    let same = 0;
    for (const [dx, dy] of DIRS4) if (inb(x + dx, y + dy) && depositOf[idx(x + dx, y + dy)] === dep) same++;
    const inner = same === 4, n = inner ? (t === 'forest' ? 2 : 2 + (hash2(x, y, 41) < 0.35 ? 1 : 0)) : 1;
    const pine = t === 'forest' && vnoise(x / 7, y / 7, 99) > 0.56;   // conifers come in stands
    for (let k = 0; k < n; k++) {
      const h1 = hash2(x + k * 17, y, 21), h2 = hash2(x, y + k * 17, 22), h3 = hash2(x + k * 5, y + k * 3, 23);
      const wx = x + 0.5 + (h1 - 0.5) * 0.85, wy = y + 0.5 + (h2 - 0.5) * 0.6 + (k - (n - 1) / 2) * 0.3;
      if (t === 'forest') {
        const name = pine ? (h3 < 0.78 ? 'treeC' : 'treeB') : h3 < 0.42 ? 'treeA' : h3 < 0.76 ? 'treeB' : h3 < 0.92 ? 'treeD' : 'treeC';
        sprite(name, wx, wy, s * (1.75 + h1 * 0.9) * (inner ? 1 : 0.78));
      } else {
        const big = inner && k === 0, name = ROCKS[t][big ? (h3 < 0.6 ? 0 : 1) : h3 < 0.3 ? 0 : h3 < 0.65 ? 1 : 2];
        sprite(name, wx, wy, s * (big ? 2.1 + h1 * 0.6 : 1.35 + h1 * 0.7));
        if (t === 'uranium') {                     // bright green crystals glinting in the rock
          const [fx, fy] = map(wx + (h2 - 0.5) * 0.4, wy - 0.1), r = Math.max(1.2, s * 0.11);
          const glows = worldOf(idx(x, y)).look.uraniumGlows;   // (where it doesn't: dull green crystals, no halo)
          if (glows) { g.fillStyle = 'rgba(157,255,122,0.35)'; g.beginPath(); g.arc(fx, fy, r * 2.6, 0, Math.PI * 2); g.fill(); }
          g.fillStyle = glows ? '#b8ff8a' : '#7f9e62'; g.fillRect(fx - r, fy - r, r * 2, r * 2);
          g.fillStyle = glows ? '#f2ffe8' : '#b4c49c'; g.fillRect(fx - r * 0.4, fy - r * 0.4, r * 0.8, r * 0.8);
          const [ax, ay] = map(wx - 0.25, wy + 0.12);
          g.fillStyle = glows ? '#9dff7a' : '#6e8c56'; g.fillRect(ax - r * 0.75, ay - r * 0.75, r * 1.5, r * 1.5);
        }
      }
    }
  }
}
// Up close the deposits are thousands of sprites a frame, so they're cached: each 8 x 8-tile chunk keeps an image
// of exactly its own square of the finished picture (everything within 2 tiles of it is drawn in the usual order,
// clipped to the square), so the chunks fit together into the same picture with no seams. Chunks sit on a
// device-pixel grid fixed to the world, and are redrawn when the zoom settles at a new level (stretched to fit
// while it moves), or when a building goes up or comes down on or near one. With the camera turned it draws directly.
const DEP_CH = 8, DEPV = { cz: 0, s: 0, dpr: 0, zSeen: 0, zAt: 0 };   // DEPV: the zoom and scale the cached set was drawn at
let depCache = new Map(), depPrev = null, depMem = 0, depCount = 0;   // depPrev: the set before, standing in while this one fills
function depSig(X0, Y0) {                         // what a chunk's picture depends on: deposits and buildings near it
  let h = 0; depCount = 0;
  for (let y = Math.max(0, Y0 - 3); y < Math.min(H, Y0 + DEP_CH + 3); y++) for (let x = Math.max(0, X0 - 3); x < Math.min(W, X0 + DEP_CH + 3); x++) {
    const i = y * W + x, d = depositOf[i];
    if (d >= 0) depCount++;
    h = (Math.imul(h, 31) + (d + 2) * 3 + (building[i] ? 1 : 0)) | 0;
  }
  return h;
}
// a chunk's cached picture if it's still good (null if it needs drawing)
function depCached(cx, cy, ver, now) {
  const key = cy * 4096 + cx, e = depCache.get(key);
  if (!e || e.ver !== ver) return null;
  if (now - e.at > 150) {                         // look for new or removed buildings around it a few times a second
    if (e.sig !== depSig(cx * DEP_CH, cy * DEP_CH)) return null;
    e.at = now;
  }
  depCache.delete(key); depCache.set(key, e);    // most recently used last
  return e;
}
function depChunk(cx, cy, s, ver) {
  const key = cy * 4096 + cx, X0 = cx * DEP_CH, Y0 = cy * DEP_CH, sig = depSig(X0, Y0);
  let e = depCache.get(key);
  if (e) { depMem -= e.mem; depCache.delete(key); }
  const X1 = Math.min(W, X0 + DEP_CH), Y1 = Math.min(H, Y0 + DEP_CH);
  const px0 = Math.round(X0 * s), py0 = Math.round(Y0 * s), w = Math.round(X1 * s) - px0, h = Math.round(Y1 * s) - py0;
  e = { sig, ver, px0, py0, c: null, mem: 0, at: performance.now() };
  if (depCount && w > 0 && h > 0) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    paintDeposits(c.getContext('2d'), Math.max(0, X0 - 2), Math.max(0, Y0 - 2), Math.min(W - 1, X1 + 1), Math.min(H - 1, Y1 + 1), s, 1,
      (wx, wy) => [wx * s - px0, wy * s - py0]);
    e.c = c; e.mem = w * h; depMem += e.mem;
  }
  depCache.set(key, e);
  for (const [k, old] of depCache) { if (depMem <= 12e6) break; depMem -= old.mem; depCache.delete(k); }   // keep it under ~48 MB
  return e;
}
// Uranium glows: a soft green halo that slowly pulses over every deposit (it scales with the map, so it stays
// in proportion zoomed out), and up close a sparkle that twinkles on its tiles now and then. Drawing only; there are only a few deposits.
// Helium-3 glitters: zoomed out a faint silver shimmer marks the deposit; up close its grains twinkle, a few at a time.
function heliumGlitter(d, z) {
  const [sx, sy] = toScreen(d.cx + 0.5, d.cy + 0.5), r = Math.max(2, Math.sqrt(d.tiles.length) * 1.6 * z);
  if (sx < -r || sy < -r || sx > cw + r || sy > ch + r) return;
  const far = zOld(zIn(z, CFG.detailZoom));       // (the shimmer fades as the detail view comes in)
  if (far > 0) {
    const a = (0.16 + 0.1 * Math.sin(game.time * 1.7 + d.cx)) * far, g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    g.addColorStop(0, `rgba(230,236,255,${a})`); g.addColorStop(1, 'rgba(230,236,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
  }
  if (z < 3) return;
  for (const t of d.tiles) for (let k = 0; k < 2; k++) {
    const x = t % W, y = (t / W) | 0, ph = (game.time * 1.3 + hash2(x + k * 9, y, 64) * 5) % 1.6;
    if (ph > 0.35) continue;
    const e = Math.sin(ph / 0.35 * Math.PI), [px, py] = toScreen(x + 0.15 + hash2(x, y + k * 9, 65) * 0.7, y + 0.15 + hash2(x + k * 9, y + 3, 66) * 0.7), L = (0.1 + 0.12 * e) * z;
    ctx.strokeStyle = `rgba(240,246,255,${0.95 * e})`; ctx.lineWidth = Math.max(1, z * 0.04);
    ctx.beginPath(); ctx.moveTo(px - L, py); ctx.lineTo(px + L, py); ctx.moveTo(px, py - L); ctx.lineTo(px, py + L); ctx.stroke();
  }
}
function drawUraniumGlow(z) {
  ctx.globalCompositeOperation = 'lighter';
  for (const d of deposits) {
    if (d.type === 'helium' && d.tiles.length) { heliumGlitter(d, z); continue; }
    if (d.type !== 'uranium' || !d.tiles.length || !worldOf(d.tiles[0]).look.uraniumGlows) continue;   // (a nuked deposit has no tiles left)
    const close = zIn(z, CFG.detailZoom);         // (smaller and fainter close up, easing over as the detail view comes in)
    const [sx, sy] = toScreen(d.cx + 0.5, d.cy + 0.5), r = Math.max(2, Math.sqrt(d.tiles.length) * lerp(2.4, 1.2, close) * z);   // (no bigger minimum: zooming out, it shrinks with the map)
    if (sx < -r || sy < -r || sx > cw + r || sy > ch + r) continue;
    const pulse = (0.5 + 0.5 * Math.sin(game.time * 2.4 + d.cx * 0.37)) * lerp(1, 0.6, close);
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    const a0 = lerp(0.35, 0.18, close);
    g.addColorStop(0, `rgba(150,255,100,${a0 + 0.25 * pulse})`); g.addColorStop(0.5, `rgba(110,240,80,${a0 / 2 + 0.12 * pulse})`); g.addColorStop(1, 'rgba(80,220,60,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
    if (z < 3) continue;
    for (const t of d.tiles) {                   // sparkles: each tile glints in turn
      const x = t % W, y = (t / W) | 0, ph = (game.time * 0.9 + hash2(x, y, 77) * 7) % 3.2;
      if (ph > 0.5) continue;
      const k = Math.sin(ph / 0.5 * Math.PI), [px, py] = toScreen(x + 0.25 + hash2(x, y, 78) * 0.5, y + 0.25 + hash2(x, y, 79) * 0.5), L = (0.18 + 0.12 * k) * z;
      ctx.strokeStyle = `rgba(230,255,210,${0.9 * k})`; ctx.lineWidth = Math.max(1, z * 0.05);
      ctx.beginPath(); ctx.moveTo(px - L, py); ctx.lineTo(px + L, py); ctx.moveTo(px, py - L); ctx.lineTo(px, py + L); ctx.stroke();
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}
function drawDepositsDetail(x0, y0, x1, y1, z) {
  const now = performance.now();
  if (cam.rot || z * dpr > 64) { paintDeposits(ctx, x0, y0, x1, y1, z, dpr, toScreen); return; }
  if (z !== DEPV.zSeen) { DEPV.zSeen = z; DEPV.zAt = now; }
  // A set of chunks is drawn at one zoom. While the zoom moves, that set is stretched to fit; a new set (at the
  // current zoom) starts when the zoom settles at a new level, or drifts too far to stretch. Until a new set's
  // chunk is ready, the old set's stretched picture stands in for it, so crossing into this view never stalls.
  const settled = now - DEPV.zAt > 200, r = z / DEPV.cz;
  if (dpr !== DEPV.dpr || !DEPV.cz || (r !== 1 && (settled || r < 0.6 || r > 1.6))) {
    depPrev = DEPV.cz && dpr === DEPV.dpr && depCache.size ? { map: depCache, s: DEPV.s } : null;
    depCache = new Map(); depMem = 0;
    Object.assign(DEPV, { cz: z, s: z * dpr, dpr });
  }
  const s = DEPV.s, sNow = z * dpr, ver = Object.keys(RAS).length * 1000 + PIXEL_ART.size;   // (sprites that finish loading later redraw the chunks)
  const fx = (cam.x * z - cw / 2) * dpr, fy = (cam.y * z - ch / 2) * dpr, offX = Math.round(fx), offY = Math.round(fy);   // the screen's corner, device pixels
  const blit = (e, es) => {                        // a chunk's picture (drawn at scale es) onto the screen at the current zoom
    if (!e.c) return;
    const q = sNow / es;
    if (q === 1) { ctx.drawImage(e.c, e.px0 - offX, e.py0 - offY); return; }
    const ax = Math.floor(e.px0 * q - fx), ay = Math.floor(e.py0 * q - fy);   // (whole pixels, a hair over: no seams between chunks)
    ctx.drawImage(e.c, ax, ay, Math.ceil((e.px0 + e.c.width) * q - fx) - ax, Math.ceil((e.py0 + e.c.height) * q - fy) - ay);
  };
  // Chunks that need drawing get a few milliseconds a frame. One that isn't ready yet shows the old set's picture,
  // or failing that is drawn directly, clipped to its own square (cached and direct ones fit together), as long as
  // the frame has time: past that it's left for the next frames, so arriving at this zoom never stalls a frame.
  // Time left over goes to the ring of chunks just outside the view, so panning finds them ready.
  const t0 = now, cx0 = Math.floor(x0 / DEP_CH), cx1 = Math.floor(x1 / DEP_CH), cy0 = Math.floor(y0 / DEP_CH), cy1 = Math.floor(y1 / DEP_CH);
  let usedPrev = false;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = sNow !== s;
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    let e = depCached(cx, cy, ver, t0);
    if (!e && performance.now() - t0 < 4) e = depChunk(cx, cy, s, ver);
    if (e) { blit(e, s); continue; }
    const p = depPrev && depPrev.map.get(cy * 4096 + cx);
    if (p && p.ver === ver) { ctx.imageSmoothingEnabled = true; blit(p, depPrev.s); ctx.imageSmoothingEnabled = sNow !== s; usedPrev = true; continue; }
    if (performance.now() - t0 > 6) continue;
    const X0 = cx * DEP_CH, Y0 = cy * DEP_CH, X1 = Math.min(W, X0 + DEP_CH), Y1 = Math.min(H, Y0 + DEP_CH), px0 = Math.round(X0 * sNow), py0 = Math.round(Y0 * sNow);
    ctx.save(); ctx.beginPath(); ctx.rect(px0 - offX, py0 - offY, Math.round(X1 * sNow) - px0, Math.round(Y1 * sNow) - py0); ctx.clip();
    paintDeposits(ctx, Math.max(0, X0 - 2), Math.max(0, Y0 - 2), Math.min(W - 1, X1 + 1), Math.min(H - 1, Y1 + 1), sNow, 1, (wx, wy) => [wx * sNow - offX, wy * sNow - offY]);
    ctx.restore();
  }
  ctx.restore();
  if (!usedPrev) depPrev = null;                   // the new set covers the view: let the old one go
  for (let cy = cy0 - 1; cy <= cy1 + 1; cy++) for (let cx = cx0 - 1; cx <= cx1 + 1; cx++) {
    if (cy >= cy0 && cy <= cy1 && cx >= cx0 && cx <= cx1) continue;
    if (performance.now() - t0 >= 4) return;
    if (cx >= 0 && cy >= 0 && cx * DEP_CH < W && cy * DEP_CH < H && !depCached(cx, cy, ver, t0)) depChunk(cx, cy, s, ver);
  }
}
