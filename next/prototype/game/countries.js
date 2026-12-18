'use strict';
// ======================================================================
// ======================================================================
// countries: every separate piece of your territory is a country with its own
// name, people and resources. Links move people and cargo between them; when two
// of your countries' borders touch, they merge into one.
// ======================================================================
const comp = new Int32Array(N).fill(-1);        // territory piece id per owned tile
const netStack = new Int32Array(N), netOwned = new Int32Array(N);   // scratch space for recomputeNetwork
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
// A colony on the Moon is named after a real crater or sea there, and grows Camp Tycho -> Tycho Base -> Tycho Station
// -> Tycho City -> the Tycho Lunar Authority. Picked once, when it first has land (seeded: the same on every screen).
const MOON_NAMES = ['Copernicus', 'Tycho', 'Kepler', 'Clavius', 'Plato', 'Aristarchus', 'Grimaldi', 'Archimedes', 'Shackleton',
  'Eratosthenes', 'Tranquility', 'Serenity', 'Imbrium', 'Apollo', 'Hadley', 'Langrenus', 'Ptolemaeus', 'Gassendi', 'Petavius', 'Endymion'];
const MOON_TIERS = [['Camp {}'], ['{} Base'], ['{} Station', '{} Outpost'], ['{} City', 'the {} Domes'], ['the {} Lunar Authority', 'Greater {}']];
function moonName(c) {
  const used = new Set(game.countries.filter(o => o !== c && o.moon).map(o => o.short));
  const k = Math.floor(hash2(SEED, c.id + 1, 4343) * MOON_NAMES.length);
  for (let j = 0; j < MOON_NAMES.length; j++) { const nm = MOON_NAMES[(k + j) % MOON_NAMES.length]; if (!used.has(nm)) return nm; }
  return `${MOON_NAMES[k]} ${c.id}`;
}
function titleFor(c) {
  const T = TITLE_TIERS[c.tier], n = Math.max(1, c.tiles), g = c.geo;
  if (c.moon) { const o = MOON_TIERS[c.tier]; return o[Math.floor(hash2(SEED, c.id * 7 + c.tier, 5151) * o.length)].replace('{}', c.short); }
  if (c.tier === 0) return `the Colony of ${c.short}`;
  const env = g.port || g.coast / n > 0.06 ? 'coast' : g.mtn / n > 0.4 ? 'mtn' : g.desert / n > 0.4 ? 'desert' : 'land';
  const opts = T.forms ? (env === 'coast' && T.coast ? [...T.forms, ...T.coast] : T.forms) : T[env];
  return opts[Math.floor(hash2(SEED, c.id * 7 + c.tier, 5151) * opts.length)].replace('{}', c.short);
}
function retitle(c, quiet) {
  if (c.moon == null && c.tiles) { c.moon = c.ly >= MOON_Y0; if (c.moon) c.short = moonName(c); }   // (decided once, saved)
  const full = c.cap ?? c.capBase;                     // housing right now, powered part included
  let tier = c.tier;
  while (tier + 1 < TITLE_TIERS.length && full >= TITLE_TIERS[tier + 1].cap) tier++;
  const grew = tier > c.tier;
  c.tier = tier;                                       // a title never shrinks back
  const old = c.full;
  c.full = titleFor(c);
  if (grew && !quiet && old !== c.full) {
    floatText(c.lx, c.ly - 3, `Now ${c.full}`, '#f2c14e');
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
  for (let i = 0; i < N; i++) if (aiOf[i]) paintTerr(i);
}
function scanNationTiles() {
  for (const n of game.nations) { n.tiles = 0; n.sx = 0; n.sy = 0; }
  for (let i = 0; i < N; i++) {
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
    if (n.alive && !n.tiles) { n.alive = false; n.people = 0; }
  }
}
const nationAt = i => (aiOf[i] ? game.nations[aiOf[i] - 1] : null);

// ---------- elimination: an empire with no settlement left anywhere is out of the game ----------
// Checked every step, inside the shared sim, so every screen drops the same empire at the same moment (and a world
// saved with a dead empire's land still lying about cleans itself up on its first step). Settlements of every size
// count, on the disk, on other worlds and on the Moon; space stations, vehicles and rockets don't keep an empire alive.
function checkEliminations() {
  if (!game.started) return;
  const natCity = new Uint8Array(game.nations.length), pCity = [];
  for (const b of game.buildings) {
    if (b.type !== 'settlement') continue;
    if (aiOf[b.i]) natCity[aiOf[b.i] - 1] = 1;
    else if (owner[b.i]) pCity[owner[b.i] - 1] = 1;
  }
  for (const n of game.nations) if (n.alive && !natCity[n.id]) eliminate(n, -1);
  const out = new Set();
  for (const c of game.countries) if (c.alive && c.tiles && !pCity[c.player]) out.add(c.player);
  for (const p of [...out].sort((a, b) => a - b)) eliminate(null, p);
}
// An eliminated empire's land goes back to being free land, and everything on it is gone: its buildings, its
// rail lines and sea lanes, its vehicles on the road and at sea, its soldiers on the march, its rockets and its
// space stations. (Shots already in the air still land.) Its truces end by themselves (see stepTruces).
function eliminate(n, p) {
  const mine = n ? i => aiOf[i] === n.id + 1 : i => owner[i] === p + 1;
  const tiles = [];
  let sx = 0, sy = 0;
  for (let i = 0; i < N; i++) if (mine(i)) { tiles.push(i); sx += i % W; sy += (i / W) | 0; }
  const at = tiles.length ? [sx / tiles.length + 0.5, sy / tiles.length + 0.5] : n ? [n.lx, n.ly] : null;
  for (const i of tiles) {                         // (the land first: a station that goes after it lays no road home)
    if (owner[i]) { owner[i] = 0; countryOf[i] = -1; game.ownedCount--; }
    aiOf[i] = 0;
  }
  for (const i of tiles) if (building[i]) removeBuilding(i);
  if (n) {
    n.alive = false; n.people = 0; n.cap = 0; n.tiles = 0; n.iron = 0;
    for (const r of game.raids) if (r.n === n.id) r.done = true;
  } else {
    const theirs = id => { const c = game.countries[id]; return !!c && c.player === p; };
    for (const e of game.expeditions) if ((e.player ?? 0) === p) { e.done = true; if (game.driving === e) game.driving = null; }
    for (const w of game.pushes) if (theirs(w.country)) { w.budget = 0; w.done = true; }
    for (const f of game.flights) if ((f.player ?? 0) === p) { f.done = true; if (game.flying === f) game.flying = null; }
    game.orbitals = game.orbitals.filter(st => { const h = game.countries[st.home ?? -1]; return (h ? h.player : st.player ?? 0) !== p; });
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
  if (n || p !== ME) asPlayer(SYS, () => toast(`${Cap(name)} ${n ? 'has been wiped out' : 'was eliminated'}: ${n ? 'its' : 'their'} land is free for the taking`, { good: true, at }));
  recomputeNetwork();                              // the player's countries have no land left: they're gone (and if it's you, you're out)
  game.landDirty = game.bldDirty = true;
}

// ---------- AI nations, v2: they claim land, found settlements, arm themselves and guard their borders ----------
const freeLand = i => isLand(i) && !owner[i] && !aiOf[i];
// each nation's front: the free land touching its border (entries are re-checked when used, so stale ones are harmless)
function buildFronts() {
  for (const n of game.nations) { n.front = new Set(); n.warFront = new Set(); }   // warFront: your tiles touching its border
  for (let i = 0; i < N; i++) {
    if (!aiOf[i]) continue;
    const x = i % W, y = (i / W) | 0, f = game.nations[aiOf[i] - 1].front;
    for (const [dx, dy] of DIRS4) {
      if (!inb(x + dx, y + dy)) continue;
      const nb = idx(x + dx, y + dy);
      if (freeLand(nb)) f.add(nb); else if (owner[nb]) game.nations[aiOf[i] - 1].warFront.add(nb);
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
    if (aiOf[nb]) paintTerr(nb); else if (freeLand(nb)) n.front.add(nb); else if (owner[nb]) n.warFront.add(nb);
  }
  game.landDirty = true;
}
// a player loses a tile to another player's push: off its country's books (claim() then gives it to the winner,
// with whatever is built on it). A tile that held two parts of the country together makes it recount.
let lostAlertAt = -1e9;
let quietTake = false;                             // settlers landing on enemy land: taken without a fight (no war, no alert)
function playerLose(i) {
  const x = i % W, y = (i / W) | 0, c = countryAt(i), who = owner[i];
  loseSettlement(i);                               // a city taken: its people are gone, and the winner's move in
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
  if (!c || !c.tiles || parts > 1) game.netDirty = true;
  owner[i] = 0; countryOf[i] = -1; game.ownedCount--;
  if (game.started && !quietTake && who - 1 === ME && performance.now() - lostAlertAt > 20000) {   // (this screen only, and not every tile)
    lostAlertAt = performance.now();
    asPlayer(SYS, () => toast(`Another player is pushing into ${c ? c.short : 'your land'}! Push back, or shell them.`, { alert: true, at: [x + 0.5, y + 0.5] }));
  }
  game.landDirty = game.bldDirty = true;
}
// a nation takes one of your tiles: the land, and anything built on it, is now theirs
function aiTake(n, i) {
  const x = i % W, y = (i / W) | 0, c = countryAt(i);
  loseSettlement(i);                               // a captured settlement's people are theirs now
  // Recounting every country means scanning the whole map, so only ask for it when this tile could have
  // been holding two parts of your land together (or was the country's last). Otherwise just subtract it.
  const own = (dx, dy) => inb(x + dx, y + dy) && owner[idx(x + dx, y + dy)] ? 1 : 0;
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
  if (!c || !c.tiles || parts > 1) game.netDirty = true;
  owner[i] = 0; countryOf[i] = -1; game.ownedCount--;
  aiOf[i] = n.id + 1; n.tiles++; n.sx += x; n.sy += y;
  n.warFront.delete(i);
  paintTerr(i);
  for (const [dx, dy] of DIRS4) {
    if (!inb(x + dx, y + dy)) continue;
    const nb = idx(x + dx, y + dy);
    if (owner[nb]) { paintTerr(nb); n.warFront.add(nb); frontier.add(i); }   // still next to your land: you can push back in
    else if (aiOf[nb]) paintTerr(nb);
    else if (freeLand(nb)) n.front.add(nb);
  }
  game.landDirty = game.bldDirty = true;           // your settlements here hold less now, or are theirs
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
// attacking a nation (taking its land, shelling it) puts it at war with you: from then on its silos fire too
function provoke(n, pid = PID) {
  if (!n || !n.alive) return;
  if (pid >= 0 && pid < SYS) (n.hitBy || (n.hitBy = {}))[pid] = game.time;   // who attacked it, and when (it won't take a truce just after)
  if (n.hostile) return;
  n.hostile = true;
}
// ---------- truces ----------
// Two sides at truce can't attack each other: no troops into the other's land, no mortars, missiles or nukes,
// and turrets hold fire. A side is a player ('p' + id) or an AI nation ('n' + index). A truce lasts until one side
// breaks it, which everybody hears about. A nation decides an offer by a fixed rule (no dice), so every screen agrees.
CFG.truce = { angrySec: 60, fear: 1.25, crush: 3, perTile: 2, perArm: 300, answerSec: 20, coolSec: 60 };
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
function nationAnswer(n, pid) {
  const T = CFG.truce, ago = game.time - ((n.hitBy || {})[pid] ?? -1e9);
  if (ago < T.angrySec) return [false, `${Cap(n.full)} is still angry: you attacked it ${secs(ago)} ago`];
  const r = strengthOf('p' + pid) / Math.max(1, strengthOf('n' + n.id));
  if (r >= T.fear) return [true, `${Cap(n.full)} fears your strength and accepts a truce`];
  // nations would much rather have peace: only one far stronger than you (crush times) turns you down
  if (r <= 1 / T.crush) return [false, `${Cap(n.full)} is far stronger than you, and refuses a truce`];
  return [true, `${Cap(n.full)} would rather keep the peace, and accepts a truce`];
}
function makeTruce(a, b) {
  if (inTruce(a, b)) return;
  game.truces.push(tkey(a, b));
  delete game.truceBroken[tkey(a, b)]; delete game.pwar[tkey(a, b)];
  game.offers = game.offers.filter(o => !(tkey('p' + o.from, 'p' + o.to) === tkey(a, b)));
  const at = s => s[0] === 'n' ? [game.nations[+s.slice(1)].lx, game.nations[+s.slice(1)].ly] : null;
  asPlayer(SYS, () => toast(`Truce: ${sideName(a)} and ${sideName(b)} won't attack each other`, { good: true, at: at(a) || at(b) }));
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
  asPlayer(SYS, () => toast(`${Cap(sideName(me))} broke the truce with ${sideName(to)}`, { alert: true }));
  if (to[0] === 'p') game.pwar[tkey(me, to)] = 1;  // breaking a truce with a player is war: mortars open fire
}
// declare war on another player: both sides' mortars fire at each other from now on (until a truce)
function declareWar(to) {                          // (as PID)
  const me = 'p' + PID;
  if (typeof to !== 'string' || to[0] !== 'p' || to === me || inTruce(me, to) || game.pwar[tkey(me, to)] || !sideAlive(to)) return;
  game.pwar[tkey(me, to)] = 1;
  const them = +to.slice(1), who = PID;
  asPlayer(SYS, () => toast(`⚔ ${playerName(who)} has declared war on ${playerName(them)}!`, { alert: true }));   // (everyone hears it)
}
// offers nobody answered in time lapse (and truces with a side that's gone are dropped)
function stepTruces() {
  for (const o of game.offers) if (o.until <= game.time) {
    game.truceCool['p' + o.from + '>p' + o.to] = game.time + CFG.truce.coolSec;
    asPlayer(o.from, () => toast(`${playerName(o.to)} didn't answer your truce offer`));
  }
  if (game.offers.length) game.offers = game.offers.filter(o => o.until > game.time);
  if (game.truces.length) game.truces = game.truces.filter(k => k.split('|').every(sideAlive));
}
function aiThink(n) {
  if (!n.alive || !n.tiles) return;
  const A = CFG.ai, mine = game.buildings.filter(b => aiOf[b.i] === n.id + 1);
  const count = t => mine.reduce((a, b) => a + (b.type === t ? 1 : 0), 0);
  // 1) arm: more weapons as the nation grows, placed by one of its settlements
  const towns = mine.filter(b => b.type === 'settlement');
  const base = towns.length ? towns[(simRand() * towns.length) | 0].i : idx(Math.floor(n.lx), Math.floor(n.ly));
  const want = count('mortar') < Math.min(A.maxMortars, 1 + Math.floor(n.tiles / A.tilesPerMortar)) ? 'mortar'
    : count('silo') < Math.min(A.maxSilos, 1 + Math.floor(n.tiles / A.tilesPerSilo)) ? 'silo'
    : count('turret') < Math.min(A.maxTurrets, Math.floor(n.tiles / A.tilesPerTurret)) ? 'turret'
    : count('airdef') < Math.min(A.maxAirDefs, Math.floor(n.tiles / A.tilesPerAirDef)) ? 'airdef' : null;
  const price = want ? CFG.buildings[want].cost.iron || 0 : 0;      // nations only keep iron, so that's the part they pay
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
    if (t !== undefined) { placeBuilding(t, onMoon(t) ? 'rig' : 'camp'); game.bldDirty = true; break; }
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
  // 4) war: boxed in with you next door, it declares war; at war, it pushes into your land
  if (!n.hostile && n.warFront.size && (n.stuck || 0) >= A.boxedThinks) {
    n.hostile = true;
  }
  // a neighbour may simply turn on you once your borders touch
  if (!n.hostile && simRand() < A.aggression && touchesYou(n)) {
    n.hostile = true;
  }
  // at war: send a wave of soldiers into your land, aimed at your nearest settlement
  if (n.hostile && n.people >= n.cap * A.attackAt && game.time - (n.lastRaid ?? -99) >= A.raidEvery &&
      !game.raids.some(r => r.n === n.id) && touchesYou(n)) {
    let tgt = n.warFront.values().next().value, bd = Infinity;
    for (const b of game.buildings) {
      if (!owner[b.i] || truceNP(n.id, owner[b.i] - 1)) continue;
      const d = tileDist(b.i, n.lx, n.ly) - (b.type === 'settlement' ? 15 : 0);
      if (d < bd) { bd = d; tgt = b.i; }
    }
    const budget = n.people * A.raidShare;
    n.people -= budget; n.lastRaid = game.time;
    game.raids.push({ n: n.id, budget, work: 0, tx: tgt % W + 0.5, ty: ((tgt / W) | 0) + 0.5, lx: null, ly: null });
    tell(owner[tgt] - 1, `${n.full} is attacking you with ${Math.round(budget)} soldiers! Push back to retake your land.`, { alert: true, at: [tgt % W + 0.5, ((tgt / W) | 0) + 0.5] });
  }
}
// does this nation's border touch your land right now? (drops stale entries as it looks)
function touchesYou(n) {
  for (const f of n.warFront) {
    const x = f % W, y = (f / W) | 0;
    if (owner[f] && truceNP(n.id, owner[f] - 1)) continue;   // (a player at truce with it doesn't count, but stays on its front)
    if (owner[f]) for (const [dx, dy] of DIRS4) if (inb(x + dx, y + dy) && aiOf[idx(x + dx, y + dy)] === n.id + 1) return true;
    n.warFront.delete(f);
  }
  return false;
}
// one wave of a nation's soldiers, advancing the way your own pushes do: it takes the tiles of yours nearest
// its target while it has soldiers left; what's left over goes home
function stepRaid(r, dt) {
  const n = game.nations[r.n], A = CFG.ai;
  if (!n.alive) { r.done = true; return; }
  r.work += CFG.pushWorkPerSec(r.budget) * A.raidSpeed * dt;
  if (r.work < 1) return;
  const cands = [];
  for (const f of n.warFront) {
    const x = f % W, y = (f / W) | 0;
    let touching = false;
    if (owner[f]) for (const [dx, dy] of DIRS4) if (inb(x + dx, y + dy) && aiOf[idx(x + dx, y + dy)] === n.id + 1) touching = true;
    if (!touching) { n.warFront.delete(f); continue; }
    if (truceNP(n.id, owner[f] - 1)) continue;     // a player at truce with it: its soldiers stay out
    cands.push({ f, cost: tileCost(f), d: Math.hypot(x - r.tx, y - r.ty) + simRand() * 3 });
  }
  cands.sort((a, b) => a.d - b.d);
  if (r.lx == null && cands.length) { r.lx = cands[0].f % W + 0.5; r.ly = ((cands[0].f / W) | 0) + 0.5; }
  let cheapest = Infinity, guarded = 0;
  for (const c of cands) if (c.cost < cheapest) cheapest = c.cost;
  const cities = allCities(), fought = new Set(), atk = -(n.id + 1), guns = turretsNow();
  r.hit = [];                                      // the front this step: what your turrets in reach shoot at
  for (const c of cands) {
    const g = guardAt(c.f, atk, cities);           // your city's people defend the land in its zone, one for one
    if (g) {
      guarded++;
      if (fought.has(g)) continue;
      fought.add(g);
      const fell = fightCity(g, Math.min(r.budget, r.work), true);
      r.work -= fell; r.budget -= fell; r.hit.push(c.f);
      r.lx = c.f % W + 0.5; r.ly = ((c.f / W) | 0) + 0.5;
      if (r.work < 1 || r.budget < 0.5) break;
      continue;
    }
    if (c.cost > r.budget) continue;
    const work = c.cost / CFG.tileCost.grass * (guns.length && underGuns(c.f, guns) ? CFG.turret.slow : 1);
    if (work > r.work) break;
    r.work -= work; r.budget -= c.cost; r.hit.push(c.f);
    aiTake(n, c.f);
    r.lx = c.f % W + 0.5; r.ly = ((c.f / W) | 0) + 0.5;
    if (r.work < 1) break;
  }
  if (!cands.length || r.budget < 0.5 || (!guarded && r.budget < cheapest)) { r.done = true; n.people += Math.max(0, r.budget); }   // nowhere left to go, or too few to take a tile
}
// their weapons: mortars shoot at your expeditions and your weapons and defenses in range (never your settlements or
// economy); silos hit any of your buildings, once the nation is at war with you
function aiFire() {
  const A = CFG.ai;
  let yours = null;
  for (const b of game.buildings) {
    const k = aiOf[b.i], def = CFG.buildings[b.type];
    if (!k || !def.weapon || (b.ready || 0) > game.time) continue;
    const n = game.nations[k - 1], Wp = CFG.weapons[def.weapon];
    if (!n.alive || (def.weapon === 'missile' && !n.hostile)) continue;
    if ((n.iron || 0) < (shotCost(Wp, b.i).iron || 0)) continue;    // can't afford the shot: same price as yours
    const bx = b.i % W + 0.5, by = ((b.i / W) | 0) + 0.5;
    let tgt = null, bd = Wp.range;
    for (const e of game.expeditions) { const d = Math.hypot(e.x - bx, e.y - by); if (!e.done && d < bd && !truceNP(n.id, e.player ?? 0)) { bd = d; tgt = [e.x, e.y]; } }
    if (!tgt) {
      yours = yours || game.buildings.filter(q => owner[q.i]);
      const shell = def.weapon === 'shell';
      for (const q of yours) { const d = tileDist(q.i, bx, by); if (d < bd && (!shell || isMilitary(q)) && !truceNP(n.id, owner[q.i] - 1)) { bd = d; tgt = tileCenter(q.i); } }
      if (!tgt && shell && n.hostile) {           // at war with no weapon of yours in range: it shells your cities' people
        let bc = Wp.range;
        for (const q of yours) { const d = tileDist(q.i, bx, by); if (q.type === 'settlement' && d < bc && shellable(q) && !truceNP(n.id, owner[q.i] - 1)) { bc = d; tgt = tileCenter(q.i); } }
      }
    }
    if (!tgt) continue;
    launchShot(b, tgt[0], tgt[1], def.weapon, n);
    n.iron -= shotCost(Wp, b.i).iron || 0;
    b.rd = Wp.reload * A.reloadMult[def.weapon]; b.ready = game.time + b.rd;
    if (!n.hostile) {                              // opening fire on you is war: from now on your mortars fire back
      n.hostile = true;
    }
  }
}
// the people defending a nation's tile: those of the city whose zone covers it (0 if none: then it's just land)
const defenseAt = i => { const g = aiOf[i] ? guardAt(i, 1, allCities()) : null; return g ? g.pop : 0; };

const newPower = () => ({ ammo: {}, burners: 0, solar: 0, nukes: 0, fusions: 0, need: 0, capPow: 0, workers: 0, drills: 0, pads: 0, padList: [], dockList: [], cities: 0, cityStore: 0, depot: {},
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
  // (runs whenever countries touch or split, so it's kept tight: one pass over the map to find the pieces,
  // which also lists every owned tile; the later passes only walk that list, in map order as before)
  comp.fill(-1);
  // (a piece is one player's: land of two players that touches stays two pieces)
  let nc = 0, sp = 0, m = 0;
  const stack = netStack, owned = netOwned, pieceOwner = [];
  for (let s0 = 0; s0 < N; s0++) {
    if (!owner[s0] || comp[s0] >= 0) continue;
    const o = owner[s0];
    comp[s0] = nc; stack[sp++] = s0; pieceOwner.push(o);
    while (sp) {
      const i = stack[--sp], x = i % W;
      owned[m++] = i;
      let n;
      if (x > 0 && owner[n = i - 1] === o && comp[n] < 0) { comp[n] = nc; stack[sp++] = n; }
      if (x < W - 1 && owner[n = i + 1] === o && comp[n] < 0) { comp[n] = nc; stack[sp++] = n; }
      if (i >= W && owner[n = i - W] === o && comp[n] < 0) { comp[n] = nc; stack[sp++] = n; }
      if (i < N - W && owner[n = i + W] === o && comp[n] < 0) { comp[n] = nc; stack[sp++] = n; }
      if (bridgeEnd[i]) for (const n of bridgeEndsOf(i)) if (owner[n] === o && comp[n] < 0) { comp[n] = nc; stack[sp++] = n; }   // over a bridge
    }
    nc++;
  }
  const tiles = owned.subarray(0, m).sort();
  // 2) each piece is one country: whichever owns most of it. Countries that now share a piece merge.
  const tally = Array.from({ length: nc }, () => new Map()), live = new Map();
  for (let q = 0; q < m; q++) {
    const i = tiles[q], id = countryOf[i];
    let k = live.get(id);
    if (k === undefined) { const c = liveCountry(id); k = c && c.player === owner[i] - 1 ? c.id : -1; live.set(id, k); }
    const t = tally[comp[i]];
    t.set(k, (t.get(k) || 0) + 1);
  }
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
  for (let q = 0; q < m; q++) {
    const i = tiles[q], c = game.countries[pieceCountry[comp[i]]];
    countryOf[i] = c.id;
    addTileStats(c, i);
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
      roads.push({ pts, at, len: at[at.length - 1], mine: pos[k][2] > 0, ph: hash2(b.i % 9973, S[j].i % 9973, 81), moon: onMoon(b.i) });
    }
  });
  roadsDirty = false; roadsAt = game.time;
}
function drawRoads(z) {
  if (roadsDirty && Math.abs(game.time - roadsAt) > 1) buildRoads();   // at most once a second, however fast the border moves
  if (z < 1) return;
  const w = Math.max(1.3, z * 0.22);
  ctx.lineCap = 'square'; ctx.lineJoin = 'miter';
  for (const pass of [0, 1]) {                    // a dark edge first, then the pale road on top
    ctx.beginPath();
    for (const r of roads) if (!r.moon) r.pts.forEach((q, k) => { const [sx, sy] = toScreen(q[0] + 0.5, q[1] + 0.5); k ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
    ctx.strokeStyle = pass ? 'rgba(216,200,160,0.92)' : 'rgba(50,42,30,0.55)'; ctx.lineWidth = pass ? w : w + 1.6; ctx.stroke();
  }
  drawMoonTracks(z);
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  if (z < 1.8) return;
  const dt = clamp(game.time - MOON_DUST.t, 0, 0.1); MOON_DUST.t = game.time;
  const dusty = z >= 5;
  drawMoonDust(z, dt, dusty);
  for (const r of roads) {                        // trucks shuttling back and forth, turning at the corners
    if (r.len < 1) continue;
    const n = r.len > 22 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const u = (game.time * CFG.truckSpeed / r.len + r.ph + k / n) % 2, back = u >= 1, d = (back ? 2 - u : u) * r.len;
      let q = 1;
      while (q < r.at.length - 1 && r.at[q] < d) q++;
      const [x0, y0] = r.pts[q - 1], [x1, y1] = r.pts[q], f = (d - r.at[q - 1]) / Math.max(1e-6, r.at[q] - r.at[q - 1]);
      const [sx, sy] = toScreen(lerp(x0, x1, f) + 0.5, lerp(y0, y1, f) + 0.5);
      if (sx < -20 || sy < -20 || sx > cw + 20 || sy > ch + 20) continue;
      const kind = r.moon && ANG.crawler ? 'crawler' : 'truck';   // on the Moon: a crawler on tracks, kicking up dust
      if (r.moon && dusty) kickDust(lerp(x0, x1, f) + 0.5, lerp(y0, y1, f) + 0.5, Math.atan2(y1 - y0, x1 - x0) + (back ? Math.PI : 0), dt);
      if (z >= CFG.detailZoom && ANG[kind]) {
        const a = Math.atan2(y1 - y0, x1 - x0) + (back ? Math.PI : 0);
        drawAngled(kind, sx, sy, z * 1.15, screenAngle(lerp(x0, x1, f) + 0.5, lerp(y0, y1, f) + 0.5, a));
      } else if (z >= CFG.detailZoom && RAS.truck) {
        const a = Math.atan2(y1 - y0, x1 - x0) + (back ? Math.PI : 0), size = z * 1.15;
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(a); if (Math.cos(a) < -0.5) ctx.scale(1, -1);
        ctx.drawImage(RAS.truck[1], -size / 2, -size / 2, size, size); ctx.restore();
      } else {
        const p = Math.max(2, z * 0.42);
        ctx.fillStyle = 'rgba(20,26,37,0.9)'; ctx.fillRect(sx - p / 2 - 0.5, sy - p / 2 - 0.5, p + 1, p + 1);
        ctx.fillStyle = r.mine ? '#f2c14e' : '#ffffff'; ctx.fillRect(sx - p / 2, sy - p / 2, p, p);
      }
    }
  }
}
// The Moon has no roads: a route there is two tyre tracks pressed into the dust, with a faint scuffed band between.
// Its line pushed sideways by o tiles (square corners: both neighbours' normals added there), in Moon tiles.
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
function drawMoonTracks(z) {
  const moon = roads.filter(r => r.moon);
  if (!moon.length) return;
  const line = (lines, col, width, dash) => {
    ctx.beginPath();
    for (const pts of lines) pts.forEach((q, k) => { const [sx, sy] = toScreen(q[0], q[1]); k ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
    if (dash) ctx.setLineDash(dash);
    ctx.strokeStyle = col; ctx.lineWidth = width; ctx.stroke();
    if (dash) ctx.setLineDash([]);
  };
  const mid = moon.map(r => roadSide(r.pts, 0));
  if (z < 4) return line(mid, 'rgba(52,54,60,0.45)', Math.max(1, z * 0.3));      // far: one faint dark line
  line(mid, 'rgba(190,190,196,0.10)', z * 0.62);                                  // scuffed band
  const ruts = moon.flatMap(r => [roadSide(r.pts, -0.17), roadSide(r.pts, 0.17)]);
  line(ruts, 'rgba(48,50,56,0.55)', Math.max(1, z * 0.075));
  if (z >= 10) line(ruts, 'rgba(30,32,36,0.5)', z * 0.07, [z * 0.06, z * 0.12]);   // tread marks
}
// Moon dust behind the crawlers: grains thrown up in slow, high arcs that fall back (no air to hold them), drawn
// on this screen only, in Moon tiles so they stay on the ground as it turns. Paused game: the dust waits too.
const MOON_DUST = { list: [], t: 0 };
function kickDust(x, y, a, dt) {
  let n = 30 * dt;
  while (n > 0 && MOON_DUST.list.length < 1500) {
    if (n < 1 && Math.random() > n) break;
    n--;
    const back = a + Math.PI + (Math.random() - 0.5) * 1.1, sp = 0.4 + Math.random() * 0.9, side = (Math.random() - 0.5) * 0.5;
    MOON_DUST.list.push({ x: x - Math.cos(a) * 0.35 - Math.sin(a) * side, y: y - Math.sin(a) * 0.35 + Math.cos(a) * side,
      vx: Math.cos(back) * sp, vy: Math.sin(back) * sp, h: 0.05, vh: 0.9 + Math.random() * 1.3, down: -1, s: Math.random() });
  }
}
function drawMoonDust(z, dt, show) {
  const L = MOON_DUST.list;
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
    const c = 200 + p.s * 30 | 0, s = p.s > 0.7 ? g * 1.6 : g;
    ctx.fillStyle = `rgba(${c},${c - 2},${c - 8},${0.75 * (p.down < 0 ? 1 : 1 - p.down / 0.6)})`;
    ctx.fillRect(sx - s / 2, sy - p.h * z * 0.85 - s / 2, s, s);
  }
}

