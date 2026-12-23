'use strict';
/*
 * Cities, people, goods and building.
 * What a settlement reaches and holds, city levels, people, collectors, what each country has and needs, what is unlocked,
 * and what can be built where for how much (canBuild, costAt, tryBuild). What an item is and costs: items.js.
 */

// each building's number on the map's grid (building[i]): { settlement: 1, station: 3, ... }
const BLD_CODE = Object.fromEntries(Object.keys(ITEMS).filter(t => ITEMS[t].code).map(t => [t, ITEMS[t].code]));
const buildingAt = i => (building[i] ? game.buildings.find(b => b.i === i) : null);
// the steps from `have` (or clear land) up to `type`, or null if `have` isn't below `type` on its ladder
function ladderSteps(type, have) {
  const steps = [];
  for (let t = type; t;) {
    if (t === have) return steps;
    steps.unshift(t);
    const f = CFG.buildings[t].from;
    if (Array.isArray(f)) return f.includes(have) ? steps : null;   // a branching ladder: only as an upgrade
    t = f;
  }
  return have ? null : steps;
}
const RES_ICON = { wood: 'log', stone: 'rock', iron: 'ore', fuel: 'fuel', uranium: 'uranium', helium: 'helium' };

// ---------- settlements: the land holds the capacity, a settlement unlocks what's in its reach ----------
// (Stamps: a tile counts when its stamp is the number of the last recount, so nothing has to be cleared between recounts.
// One byte each; after 255 recounts they are all cleared and it starts again at 1: see nextStamp.)
const servStamp = new Uint8Array(N), servBy = new Int32Array(N);   // servBy: which settlement serves the tile
const nearD = new Uint16Array(N);          // scratch paper, while finding the nearest settlement or collector: how far that is
let servN = 0;
const nextStamp = (n, ...lists) => { if (n < 255) return n + 1; for (const l of lists) l.fill(0); return 1; };
const sideOf = i => (owner[i] ? countryOf[i] + 1 : 0);              // whose land a tile is: country + 1, 0 nobody
const landCapAt = i => CFG.landCap[landKey(i)] || 0;
const isServed = i => servStamp[i] === servN;
function eachInReach(i, fn, R = CFG.settlement.reach) {             // every tile within R (a settlement's reach, by default) of tile i
  const cx = i % W, cy = (i / W) | 0;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const d2 = dx * dx + dy * dy;
    if (d2 <= R * R && inb(cx + dx, cy + dy)) fn(idx(cx + dx, cy + dy), d2);
  }
}
// Each owned land tile goes to the nearest settlement of the same country within reach;
// a settlement's `base` is the capacity of the land it ends up with.
// the tiles within reach R of a tile, as offsets (made once per R): loops over these instead of a
// callback per tile, since recomputeLand runs a few times a second while borders move
const REACH_DISK = new Map();
// is there a collector within reach of deposit tile i? (if not, the tile changing hands changes nobody's harvest:
// with a hundred AI players forest tiles change hands all the time, and each would redo every collector's reach)
const COLLECTOR_CODE = new Set(Object.values(ITEMS).filter(it => it.on).map(it => it.code));
function collectorNear(i) {
  const { dx, dy, n } = reachDisk(CFG.collectorReach), cx = i % W, cy = (i / W) | 0;
  for (let j = 0; j < n; j++) {
    const x = cx + dx[j], y = cy + dy[j];
    if (x >= 0 && y >= 0 && x < W && y < H && COLLECTOR_CODE.has(building[y * W + x])) return true;
  }
  return false;
}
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
// tiles changed at once, and every two minutes as a safety net (it's a hitch on a phone). servBy holds the serving settlement's id (b.sid).
const landStamp = new Uint8Array(N), landTouched = [];
let landGen = 1, landFull = true, landFullAt = -1e9, landPrev = new Map(), settleSid = 0;
const LCH = 32, LCW = Math.ceil(W / LCH), landChunk = new Uint8Array(LCW * Math.ceil(H / LCH));
function landTouch(i) {
  if (landFull || landStamp[i] === landGen) return;
  landStamp[i] = landGen;
  if (landTouched.length < 40000) landTouched.push(i); else landFull = true;
}
function recomputeLand() {
  const S = [], { dx, dy, d2, n } = reachDisk(CFG.settlement.reach), R = CFG.settlement.reach;
  for (const b of game.buildings) if (b.type === 'settlement') { S.push(b); if (!b.sid) b.sid = ++settleSid; }
  if (landFull || game.time - landFullAt > 120 || game.time < landFullAt) {
    servN = nextStamp(servN, servStamp);
    for (const b of S) {
      const side = sideOf(b.i), cx = b.i % W, cy = (b.i / W) | 0;
      b.base = 0; b.tiles = 0; b._n = -1;
      if (!side) continue;
      for (let j = 0; j < n; j++) {
        const x = cx + dx[j], y = cy + dy[j];
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const t = y * W + x;
        if (sideOf(t) !== side || !isLand(t)) continue;
        if (servStamp[t] !== servN || d2[j] < nearD[t]) { servStamp[t] = servN; nearD[t] = d2[j]; servBy[t] = b.sid; }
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
          if (servStamp[t] !== servN || d2[j] < nearD[t]) { servStamp[t] = servN; nearD[t] = d2[j]; servBy[t] = b.sid; }
        }
      }
      for (const b of A) { b.base = 0; b.tiles = 0; b._n = -1; }
      landTotals(A, n, dx, dy);
      roadsDirty = true;
    }
  }
  landPrev = new Map();
  for (const b of S) { landPrev.set(b.sid, b.i); b._side = sideOf(b.i); }
  landGen = nextStamp(landGen, landStamp, landChunk); landTouched.length = 0; landFull = false;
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
// level 1 = Village ... level 16 = Ecumenopolis on Earth (CFG.settlement.levels); every other world has a shorter list of its
// own (awayLevels). The level is the name. `i`, here and below: a tile of the city's world (left out: Earth)
const levelsOn = w => w === HOME ? CFG.settlement.levels : CFG.settlement.awayLevels;
const levelsAt = i => levelsOn(worldOf(i));
// the top level a city on tile i can reach: the great city (`top`) only on a world whose sheet has a name for it
const topLevelAt = i => { const L = levelsAt(i); let n = L.length; while (n > 1 && L[n - 1].top && !worldOf(i).topCity) n--; return n; };
const cityLevel = b => clamp(b.up || 1, 1, levelsAt(b.i).length);
const levelIn = (L, lvl) => L[clamp(lvl, 1, L.length) - 1];
const levelDef = (lvl, i = -1) => levelIn(levelsAt(i), lvl);
const settlementLevel = b => cityLevel(b) - 1;     // index into its world's list of levels
// how big a city is next to one on any other world (the lists of levels aren't alike): its level on Earth, or the Earth
// level it is `like`
const cityRank = b => levelDef(cityLevel(b), b.i).like ?? cityLevel(b);
// 'a City', 'an Ultracity'
const withA = name => `${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}`;
// what a level is called: each world can have names of its own (on the Moon: Landing, Outpost, Base ... Moonopolis)
const levelNameOn = (lvl, w) => { const D = levelIn(levelsOn(w), lvl); return D.top && w.topCity || w.cities.levels && levelIn(w.cities.levels, lvl) || D.name; };
const levelName = (lvl, i = -1) => levelNameOn(lvl, worldOf(i));
const cityName = b => levelName(cityLevel(b), b.i);
const unpoweredHousing = (lvl, i) => Math.min(levelDef(lvl, i).housing, levelDef(lvl, i).base);
const poweredHousing = (lvl, i) => Math.max(0, levelDef(lvl, i).housing - levelDef(lvl, i).base);   // the power boost: only fills with power
// people a MW powers at this level (a bigger city on Earth wastes less; the Moonopolis's life support takes far more), and the MW
// its powered housing needs when full
// (Earth's levels say their MW, `mw`; the other worlds' their people a MW, `perMW`)
const levelPerMW = (lvl, i) => { const D = levelDef(lvl, i); return D.mw ? poweredHousing(lvl, i) / D.mw : D.perMW || CFG.settlement.perMW; };
const levelMW = (lvl, i) => levelDef(lvl, i).mw ?? poweredHousing(lvl, i) / levelPerMW(lvl, i);
// A country's power for its cities is counted in "Earth people" (MW x settlement.perMW, see capPow), so one share of it
// lights every city alike; pw.capReal is the real people that powered housing holds. What its cities house on power:
const powPeople = c => c && c.pw && c.pw.capPow > 0 ? clamp((c.powCap || 0) / c.pw.capPow, 0, 1) * c.pw.capReal : 0;
const zoneOf = b => levelDef(cityLevel(b), b.i).zone;
// going from `lvl` to lvl + 1: { add: housing added, base: of it, the homes that need no power, pow: how much of it runs
// on power, boost: all the next level's powered homes, cost }, or null at the top
// (on tile i: some levels have their own recipe on the Moon, where there's no wood)
function upgradeStep(lvl, i = -1) {
  if (lvl >= topLevelAt(i)) return null;
  const a = levelDef(lvl, i), b = levelDef(lvl + 1, i);
  return { add: b.housing - a.housing, base: unpoweredHousing(lvl + 1, i) - unpoweredHousing(lvl, i), boost: poweredHousing(lvl + 1, i),
           pow: poweredHousing(lvl + 1, i) - poweredHousing(lvl, i), mw: levelMW(lvl + 1, i) - levelMW(lvl, i), boostMW: levelMW(lvl + 1, i),
           cost: forWorld(b.cost, worldAt(i)), lock: levelLock(lvl + 1, i), power: levelPower(lvl + 1, i) };
}
// Power before size: a city goes up to level `lvl` only when its country can already run it, on every world. (The Moonopolis
// has a rule of its own: a fusion plant, see levelLock.) null: it can (or needn't); else { mw: how much more it takes, fuel: the fuel it is short of instead }.
// Judged steadily: every machine and every city of the country is counted as if whole, full and running, whatever it draws at
// this moment, so a dip, a damaged city or two cities eyeing the same power can't slip one through; and a power plant counts
// for what its fuel can keep up for `fuelSec` seconds (what is coming in, and the stock spread over that time).
function levelPower(lvl, i) {
  if (i < 0 || !owner[i] || levelDef(lvl, i).peak) return null;
  const c = countryAt(i);
  if (!c || !c.pw) return null;
  const S = steadyPower(c), mw = S.need + levelMW(lvl, i) - levelMW(lvl - 1, i) - S.can;
  if (mw <= 0.01) return null;
  return { mw: Math.ceil(mw), fuel: S.max - S.can >= mw ? S.short : null };
}
// what a country's power plants can keep up (`can`), could with fuel enough (`max`), and what it all takes (`need`), in MW
function steadyPower(c) {
  const P = c.pw, B = CFG.buildings, Q = CFG.power, T = CFG.settlement.fuelSec, flow = r => ((c.prod || {})[r] || 0) + (c.res[r] || 0) / T;
  const run = (n, type, fuel, per) => Math.min(n * B[type].gen, fuel / per * B[type].gen);
  const fus = run(P.fusions, 'fusion', flow('helium'), Q.fusionHelium), nuke = run(P.nukes, 'nuclear', flow('uranium'), Q.nukeUranium);
  const wood = flow('wood'), char = run(P.charcoals, 'charcoal', wood, Q.charcoalWood);
  const burn = run(P.burners, 'burner', Math.max(0, wood - char / B.charcoal.gen * Q.charcoalWood), Q.burnerWood);
  const miss = { helium: P.fusions * B.fusion.gen - fus, uranium: P.nukes * B.nuclear.gen - nuke, wood: P.charcoals * B.charcoal.gen + P.burners * B.burner.gen - char - burn };
  const can = P.solar * B.solar.gen + fus + nuke + char + burn, short = Object.keys(miss).reduce((a, r) => miss[r] > miss[a] ? r : a, 'wood');
  return { can, max: can + miss.helium + miss.uranium + miss.wood, need: P.need + P.cityMW, short };
}
// 'Needs 400 MW more power' (or its plants stand idle for want of fuel)
const powerLack = p => p.fuel ? `Needs more ${resWord(p.fuel)} for its power plants` : `Needs ${fmtNum(p.mw)} MW more power`;
// what to build for more power in country C (no burner works where there is no air for a fire)
const powerIdea = C => forWorld(CFG.buildings.burner.cantBuild, countryWorld(C).key) ? 'solar panels or a nuclear plant' : 'burners or solar';
// why tile i's city can't go up to level `lvl` yet (null: it can): a level with a `peak` (the Moonopolis) waits for the
// empire to reach that many people and to own a fusion plant
function levelLock(lvl, i) {
  const D = levelDef(lvl, i);
  if (!D.peak || i < 0 || !owner[i]) return null;
  // (its fusion plant must stand in the same country: power is shared within a country, and a colony on the Moon is a country of its own)
  const pid = owner[i] - 1, fus = game.buildings.some(b => b.type === 'fusion' && countryOf[b.i] === countryOf[i]);
  if (!isCheater(pid) && peakOf(pid) < D.peak) return `A ${levelName(lvl, i)} unlocks once your empire has reached ${fmtNum(D.peak)} people`;
  if (!isCheater(pid) && !fus) return `A ${levelName(lvl, i)} runs on a fusion plant's power: build a fusion plant in this colony first`;
  return null;
}
// how much of its powered housing a country can fill right now (0..1): its cities share the spare power evenly
const poweredShare = c => c && c.pw && c.pw.capPow > 0 ? clamp((c.powCap || 0) / c.pw.capPow, 0, 1) : 0;
// how many people a city houses right now: its unpowered housing, plus the part of the rest its country can power.
// A city on land nobody holds counts as fully powered.
// A damaged city houses only its hit points' share of that (but never less than the shell floor); `whole`: as if healthy.
function settlementCap(b, whole) {
  const lvl = cityLevel(b), k = whole ? 1 : hpShare(b);
  const extra = b.garrison || 0;                   // a garrison (the ?garrison= cheat): that many more people it holds
  if (!owner[b.i]) return levelDef(lvl, b.i).housing * k + extra;
  return (unpoweredHousing(lvl, b.i) + poweredHousing(lvl, b.i) * poweredShare(countryAt(b.i))) * k + extra;
}
// a city's hit points, 0..1 (b.harm = the share lost; 0 or missing = healthy, so old saves load as healthy)
const cityHp = b => 1 - clamp(b.harm || 0, 0, 1);
const hpPct = b => `${Math.round(cityHp(b) * 100)}%`;
// a city's hit points when healthy: its level's (b.harm stays a share, so a city that grows keeps its % and old saves load
// with their level's hit points), and what it has left
const cityMaxHp = b => levelDef(cityLevel(b), b.i).hp || 100;
const hpLeft = b => Math.max(0, Math.round(cityHp(b) * cityMaxHp(b)));
const hpText = b => `${fmtNum(hpLeft(b))} / ${fmtNum(cityMaxHp(b))}`;
// the share of its full health a city loses to one hit of weapon Wp: a missile or a shell (perLevel) takes 1 / the `hits`
// of the city's level
const cityHitShare = (b, Wp) => Wp.perLevel ? 1 / cityHits(b) : 0;
const cityHits = b => levelDef(cityLevel(b), b.i).hits;
const HP_EPS = 1e-6;                               // (so three thirds of a City's health add up to all of it)
// how many of a weapon's hits a city takes before it falls: healthy, or (`now`) as damaged as it is
const hitsToFall = (b, w, now) => Math.max(1, Math.ceil((now ? cityHp(b) : 1) / cityHitShare(b, CFG.weapons[w]) - HP_EPS));
// the share of its housing (and storage, and power) a city has right now: its hit points, down to the shell floor
const hpShare = b => Math.max(cityHp(b), CFG.settlement.shellFloor);
// How short of power one of your buildings is: null when it has all it needs (or needs none), else { have, need } in MW
// and f, the share it gets. Machines get their country's share (satOf: rigs first, c.rsat; the rest c.sat); a city from Town up gets the power its
// powered housing can draw (the same numbers its card shows). Drawing and cards only.
// the power a country's ice drills would draw while they have nothing to fill (no rocket filling on their pipes, or
// no pipe to a pad at all): they stand still, so they draw none (see the power step)
function idleDrillMW(c) {
  const use = CFG.buildings.drill.use || 0, tank = CFG.rocket.tank;
  if (!c.pw || !c.pw.drills || !use) return 0;
  if (pipesDirty) buildPipes();
  let busy = 0;
  for (const net of pipeNets) if (net.c === c && net.pads.some(b => !b.paused && b.rocket && b.rocket.fuel < tank - 1e-6)) busy += net.drills.length;
  return Math.max(0, c.pw.drills - busy) * use;
}
const drillIdle = b => { const net = pipeNetOf(b.i), tank = CFG.rocket.tank; return !net || !net.pads.some(p => !p.paused && p.rocket && p.rocket.fuel < tank - 1e-6); };
// the share of the power it needs that one of a country's machines gets: rigs are served first (c.rsat), every other
// machine gets what they leave (c.sat). (c.rsat is missing until the first power step: c.sat then)
const satOf = (b, c) => b.type === 'rig' ? (c.rsat ?? c.sat ?? 1) : (c.sat ?? 1);
function lowPowerOf(b, c = countryAt(b.i)) {
  if (!c || !c.pw) return null;
  if (b.type === 'settlement') {
    const lvl = cityLevel(b), maxPow = poweredHousing(lvl, b.i) * hpShare(b);
    if (maxPow <= 0) return null;
    const powered = Math.max(0, settlementCap(b) - unpoweredHousing(lvl, b.i) * hpShare(b) - (b.garrison || 0));
    if (maxPow - powered <= 0.5) return null;
    const S = levelPerMW(lvl, b.i);
    return { have: powered / S, need: maxPow / S, f: powered / maxPow };
  }
  const use = machineMW(b), f = satOf(b, c);
  if (b.type === 'drill' && drillIdle(b)) return null;   // (standing still: it draws nothing)
  return use > 0 && f < 0.995 ? { have: use * f, need: use, f } : null;
}
const pctShort = f => f >= 0.9995 ? 100 : Math.min(99, Math.round(f * 100));   // a percentage that never shows 100 while it's short
const fmtMW = v => v < 10 ? (Math.round(v * 10) / 10).toString() : fmtNum(v);
const lowPowerText = L => `Low power: ${fmtMW(L.have)} of ${fmtMW(L.need)} MW`;
// the people a city may not be shelled below (only troops finish it): the floor of its housing when healthy
const shellFloor = b => CFG.settlement.shellFloor * settlementCap(b, true);
// a shell or missile lands on a city: `frac` of its people die, it loses `hit` of its hit points, and whoever no longer
// has a home there dies too. Returns how many died, or -1 if that hit took it to 0%: then the caller removes it
// (razeCity), with everyone still in it.
function damageCity(b, frac, hit) {
  if ((b.harm || 0) + hit >= 1 - HP_EPS) return -1;
  let died = shellCity(b, frac);
  const was = hpShare(b), cap = Math.max(settlementCap(b), b.pop || 0) - (b.garrison || 0);   // (people still leaving a city that lost its power count as housed)
  b.harm = (b.harm || 0) + hit;
  const now = cap * hpShare(b) / was + (b.garrison || 0);   // (the country's power share holds until the next recompute)
  if ((b.pop || 0) > now) died += hurtCity(b, b.pop - now);
  b.hitAt = game.time;                             // and it stops regrowing for a while
  b.hitFx = game.time;
  game.bldDirty = true;                            // it houses, stores and draws less now
  return died;
}
// who holds tile i: 'p<player>' or '' (free land). Ruins and loot remember this, not the country,
// whose id can change when a country splits or joins another.
const holderOf = i => owner[i] ? 'p' + (owner[i] - 1) : '';
const holderName = h => h[0] === 'p' ? playerName(+h.slice(1)) : 'nobody';
const RES_WORD = { wood: 'wood', stone: 'stone', iron: 'iron', uranium: 'uranium', helium: 'helium-3' };
// a city becomes ruins: everyone left in it dies, and it houses, stores and guards nothing until someone else takes it
function ruinCity(b) {
  hurtCity(b, b.pop || 0);
  delete b.district;
  b.type = 'ruin'; building[b.i] = BLD_CODE.ruin;
  b.pop = 0; b.harm = 0; b.garrison = 0; b.hitAt = undefined;
  b.lord = holderOf(b.i);                          // its own holder can't bring it back: only someone who takes the land
  game.bldDirty = true;
}
// a city shelled down to 0% hit points (m: the shell or missile): everyone in it dies and it lies in ruins. Its
// owner is told; losing a country's last city is checkEliminations' to handle (next step).
function razeCity(b, m) {
  const i = b.i, c = countryAt(i), died = Math.round(hurtCity(b, b.pop || 0)), name = cityName(b);
  const how = m.w === 'missile' ? 'by missiles' : 'by shelling', [x, y] = tileCenter(i), pid = shotPlayer(m);
  const lost = c ? razeGoods(b, c) : [];         // (before it is ruins: its share is counted among the country's cities)
  ruinCity(b);
  if (b.loot) b.lootFrom = holderOf(i);           // (its owner can't take it back: only whoever takes the land)
  floatText(x, y - 2.5, `${name} in ruins`, '#ff7a6b', false, [c && c.player, pid]);
  const dead = died ? `: ${fmtNum(died)} people died` : '';
  const gone = lost.length ? ` ${c.short} lost ${lost.join(', ')} stored there: it lies in the ruins for whoever takes that land.` : '';
  if (c) tell(c.player, `A ${name} in ${c.full} was destroyed ${how}${dead}.${gone} You can rebuild it from its card`, { alert: true, at: [x, y] });
  if (pid >= 0 && (!c || pid !== c.player)) tell(pid, `You destroyed a ${name}${c ? ` in ${c.full}` : ''} ${how}${dead}${lost.length ? `. Capture the ruins to salvage ${CFG.cityHp.salvage * 100}% of ${lost.join(', ')}` : ''}`, { list: true, at: [x, y] });
}
// A city destroyed by shells or missiles takes its share of its country's goods with it: the share of the country's
// housing it had (as if every city were healthy), moved from the country's stock onto the ruins as loot, for whoever
// takes that land. Returns what was lost, as words.
function razeGoods(b, c, burn) {
  let all = 0;
  for (const q of game.buildings) if (q.type === 'settlement' && countryAt(q.i) === c) all += settlementCap(q, true);
  const k = all > 0 ? clamp(settlementCap(b, true) / all, 0, 1) : 0, L = b.loot || {}, words = [];
  if (!(k > 0)) return words;
  for (const r of CARGO_RES) {
    const v = (c.res[r] || 0) * k;
    if (!(v > 0)) continue;
    c.res[r] -= v; if (!burn) L[r] = (L[r] || 0) + v;
    if (v >= 0.5) words.push(`${fmtNum(Math.floor(v))} ${RES_WORD[r]}`);
  }
  if (!burn) b.loot = L;
  return words;
}
// A city (or ruins) changing hands carries off its share of the loser's goods: the loser's stock split evenly over
// all its cities and ruins in that country. They wait on the building as b.loot until the
// next step hands them to whoever holds it then (takeSpoils).
function plunderAt(b) {
  const c = countryAt(b.i);
  if (!c) return;
  const mine = q => owner[q.i] && countryOf[q.i] === c.id;
  const k = game.buildings.filter(q => (q.type === 'settlement' || q.type === 'ruin') && mine(q)).length || 1;
  const L = b.loot || (b.loot = {});
  for (const r of CARGO_RES) { const v = (c.res[r] || 0) / k; if (v > 0) { c.res[r] -= v; L[r] = (L[r] || 0) + v; } }
  b.lootFrom = holderOf(b.i);
}
// A country that falls (land freed): its cities stay behind as ruins, and its whole stock is split
// between them, for whoever claims each one first.
function leaveRuins(tiles) {
  const by = new Map();
  for (const i of tiles) {
    const b = building[i] && buildingAt(i), w = b && (b.type === 'settlement' || b.type === 'ruin') && countryAt(i);
    if (!w) continue;
    let L = by.get(w);
    if (!L) by.set(w, L = []);
    L.push(b);
  }
  for (const [w, L] of by) {
    const from = holderOf(L[0].i);
    for (const b of L) {
      if (b.type === 'settlement') ruinCity(b);
      const T = b.loot || (b.loot = {});
      for (const r of CARGO_RES) if (w.res[r] > 0) T[r] = (T[r] || 0) + w.res[r] / L.length;
      b.lootFrom = from; b.lord = '';
    }
    for (const r of CARGO_RES) w.res[r] = 0;
  }
}
// Once a step: ruins whose land someone else now holds come back to life as their city, and loot lying on a city or
// ruins goes to whoever holds it (not back to whoever it was taken from).
function stepRuins() {
  if (!game.started) return;
  for (const b of game.buildings) {
    if (b.type !== 'ruin' && !b.loot) continue;
    const h = holderOf(b.i);
    if (!h) { if (b.type === 'ruin') b.lord = ''; continue; }
    const back = b.type === 'ruin' && h !== (b.lord ?? h), L = b.loot && h !== b.lootFrom ? b.loot : null;
    if (back || L) takeSpoils(b, h, back, L);
  }
}
// Occupation resets the same ceasefire timer as bombardment. No free healing for a badly damaged city.
function occupyCity(b) {
  delete b.district;   // the invader must establish a local district of their own
  b.harm = Math.max(b.harm || 0, 1 - CFG.cityHp.capture);
  b.hitAt = game.time;
  b.garrison = 0;
  game.bldDirty = true;
}
function takeSpoils(b, h, back, L) {
  const name = cityName(b), from = b.lootFrom, [x, y] = tileCenter(b.i);
  if (back) { b.type = 'settlement'; building[b.i] = BLD_CODE.settlement; b.pop = 0; occupyCity(b); delete b.lord; b.bump = game.time; }
  const got = [], gone = [];
  if (L) {
    const c = countryAt(b.i);
    for (const r of CARGO_RES) {
      const v = L[r] || 0;
      if (!(v > 0)) continue;
      // All sources (standing cities, shelled ruins and eliminated countries) store the gross loss.
      // Only this single payout applies salvage. Preserve fractions of rare resources.
      if (v >= 1) gone.push(`${fmtNum(Math.floor(v))} ${RES_WORD[r]}`);
      const kept = v * CFG.cityHp.salvage;
      if (c) {
        c.res[r] = (c.res[r] || 0) + kept;
        if (kept >= 1) got.push(`${fmtNum(Math.floor(kept))} ${RES_WORD[r]}`);
      }
    }
    delete b.loot; delete b.lootFrom;
  }
  game.bldDirty = true;
  const whose = countryAt(b.i)?.player ?? -1;     // (the one who took it)
  if (whose >= 0 && from && from[0] === 'p' && from !== h) botConquest(whose, +from.slice(1), b.i);
  floatText(x, y - 2.5, `${name} captured · ${hpPct(b)} HP`, '#f2c14e', false, whose);
  if (got.length) floatText(x, y - 1.6, `+ ${got.join(', ')}`, '#f2c14e', false, whose);
  if (h[0] === 'p') {
    const what = `Captured ${back ? 'ruined ' : ''}${name} at ${hpPct(b)} HP. Hold it for ${CFG.underFire}s to start repairs.`;
    tell(+h.slice(1), `${what}${got.length ? ` Salvaged ${CFG.cityHp.salvage * 100}% (${got.join(', ')})` : ''}`, { list: true, at: [x, y] });
  }
  if (from && from[0] === 'p' && from !== h && gone.length) tell(+from.slice(1), `${Cap(holderName(h))} took your ${name}. You lost the ${gone.join(', ')} stored there`, { list: true, at: [x, y] });
}
// Rebuild ruins on your own land (the Rebuild button on their card): for a new settlement's price it comes back as a
// Village, and settlers move in from your other cities, as when you found one. The goods it lost stay in it for whoever
// takes it from you (b.loot, lootFrom: see razeGoods), so rebuilding doesn't hand them back.
const rebuildCost = b => costAt('settlement', b.i);
function rebuildRuin(b) {
  const C = countryAt(b.i);
  if (!C || b.type !== 'ruin') return;
  const cost = rebuildCost(b), settlers = CFG.buildings.settlement.people || 0, name = cityName(b);
  if (missingFor(cost, C)) return askFor(C, cost, `${name} rebuild`, tileCenter(b.i));
  if (freePeople(C) < settlers) return toast(`${C.short} needs ${settlers} free people to rebuild it`);
  for (const [r, n] of Object.entries(cost)) C.res[r] -= n;
  noteSpend(C, cost);
  const from = allCities().filter(q => countryAt(q.i) === C), had = from.reduce((a, q) => a + (q.pop || 0), 0);
  if (had > 0) for (const q of from) q.pop -= (q.pop || 0) * Math.min(1, settlers / had);   // they leave their old homes
  b.type = 'settlement'; building[b.i] = BLD_CODE.settlement;
  b.up = 1; b.pop = settlers; b.harm = 0; b.hitAt = undefined; b.garrison = 0; delete b.lord;
  b.bump = game.time;
  const [x, y] = tileCenter(b.i);
  ringBurst(x, y, zoneOf(b), '#f2c14e');
  recomputeBuildings();
  floatText(x, y - 2, `${cityName(b)} rebuilt`, '#f2c14e');
}
// Pay the damaged share of this level's construction recipe to restore housing and defense immediately.
// Population still needs to grow. Automatic repairs remain free, so waiting saves materials.
function cityRepairCost(b) {
  const recipe = levelDef(cityLevel(b), b.i).cost;
  const cost = recipe ? forWorld(recipe, worldAt(b.i)) : rebuildCost(b);
  return Object.fromEntries(Object.entries(cost).map(([r, n]) => [r, Math.ceil(n * (b.harm || 0) - 1e-9)]));
}
function repairCity(b) {
  const c = countryAt(b.i);
  if (!c || b.type !== 'settlement' || !b.harm) return;
  if (underFire(b)) return toast(`Repairs available after ${fireLeft(b)}s without attacks`);
  const cost = cityRepairCost(b);
  if (missingFor(cost, c)) return askFor(c, cost, `${cityName(b)} repairs`, tileCenter(b.i));
  for (const [r, n] of Object.entries(cost)) c.res[r] -= n;
  noteSpend(c, cost);
  b.harm = 0;
  recomputeBuildings();
  const [x, y] = tileCenter(b.i);
  floatText(x, y - 2, `${cityName(b)} repaired`, '#7bd389');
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
    if ((b.type !== 'settlement' && b.type !== 'ruin') || b.i === i || !sameWorld(b.i, i)) continue;   // (ruins too: they can come back)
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
  if (!step) return toast(`${withA(levelName(lvl, b.i)).replace('a', 'A')} is as big as a city gets`);
  if (step.lock) return toast(step.lock);
  if (step.power) return toast(`A ${levelName(lvl + 1, b.i)} ${powerLack(step.power).replace('Needs', 'needs')} in ${c.short}`.replace(/^A (?=[AEIOU])/, 'An '));
  // (a price above what the country can store is fine: ordered goods are held for it beyond its storage, see heldOf)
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
  const mw = step.mw;
  floatText(x, y - 2, `Now ${withA(cityName(b))}: +${fmtNum(step.base)} homes${step.boost > 0 ? `, +${fmtNum(step.boost)} more with power` : ''}`, '#f2c14e');
  if (mw > 0 && levelDef(lvl + 1, b.i).peak) {     // (a great city needs only its fusion plant: say what more power would add)
    const spare = c.mw ? Math.max(0, c.mw.max - c.mw.need) : 0;
    if (spare < mw * 0.99) toast(`${c.short}'s cities can hold more people with power: ${fmtNum(Math.ceil((c.pw.capPow - (c.powCap || 0)) / S.perMW))} MW more fills their power boost. Build ${powerIdea(c)} there`, { list: true });
  }
}
// ---------- people live in cities ----------
// Each settlement keeps its own people (b.pop). The country total, who.people, is still what most of the
// game spends from and adds to; this keeps the two in step once a tick:
// - people spent or lost from the total come out of every city in proportion to its people;
// - people added to the total (growth, arrivals, troops coming home) move into the cities with room, except cities
//   under fire, which don't regrow;
// - a city holding more than it houses (its power dropped) sends the extra to a city with room; the rest stay on for now
//   and leave over a few minutes, as the country's people die back to its housing (CFG.settlement.shrink).
// Whatever hits one city on its own (shells, troops) comes off that city and the total together (hurtCity).
function syncCityPop() {
  const by = new Map();
  for (const b of game.buildings) {
    if (b.type !== 'settlement') continue;
    const w = countryAt(b.i);
    if (!w) continue;
    let L = by.get(w);
    if (!L) by.set(w, L = []);
    L.push(b);
  }
  for (const [w, L] of by) {
    let sum = 0, extra = 0;
    const cap = L.map(b => settlementCap(b)), over = [];   // (worked out once: nothing below changes it)
    for (let k = 0; k < L.length; k++) { const b = L[k], o = over[k] = Math.max(0, (b.pop || 0) - cap[k]); b.pop = (b.pop || 0) - o; sum += b.pop; extra += o; }
    let d = w.people - sum;
    if (d < -1e-6) {
      const k = Math.max(0, w.people) / sum;
      for (const b of L) b.pop *= k;
    } else if (d > 1e-6) {
      let room = 0;
      for (let j = 0; j < L.length; j++) if (!underFire(L[j])) room += Math.max(0, cap[j] - L[j].pop);
      if (room > 0) { const k = Math.min(1, d / room); for (let j = 0; j < L.length; j++) if (!underFire(L[j])) L[j].pop += Math.max(0, cap[j] - L[j].pop) * k; d -= room * k; }
      if (extra > 0 && d > 1e-6) { const k = Math.min(1, d / extra); for (let j = 0; j < L.length; j++) L[j].pop += over[j] * k; }
    }
  }
}
// k people of this city die (shelled, or fighting troops): off the city and its country's total. Returns how many.
function hurtCity(b, k) {
  const w = countryAt(b.i);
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
// ---------- capitals ----------
// Every player's capital is the city of theirs that first reached their highest level, once that's a City
// (CFG.settlement.capitalLevel; before that they have none): b.capital = player + 1 (saved).
// It moves only when another of their cities climbs to a strictly higher level, or when it's destroyed, taken or let go:
// then to their highest-level city (a tie: the most people, then the oldest). A captured capital stops being its old
// owner's; the new owner keeps their own unless the city they took is a higher level. Run every step of the sim, from
// the sim's state alone, so every screen agrees. An old save simply has one picked on its first step.
// Its own name: a sayable one, the same on every screen, from the tile it stands on.
const capitalName = b => makeName(mulberry32(Math.floor(hash2(SEED, b.i + 1, 6161) * 4294967296)));
const nationOf = p => p === ME ? 'your nation' : playerName(p);   // (whose capital it is, as the card and the map say it)
const capitalOf = p => game.buildings.find(b => b.capital === p + 1 && b.type === 'settlement' && owner[b.i] === p + 1) || null;
function stepCapitals() {
  if (!game.started) return;
  const quiet = !game.capAt;                       // (the first step of a game or a loaded save: no messages)
  const cur = [], best = [], need = CFG.settlement.capitalLevel || 1;
  for (const b of game.buildings) {
    const o = b.type === 'settlement' ? owner[b.i] : 0;
    if (b.capital && (b.capital !== o || cur[o - 1])) delete b.capital;   // destroyed, taken or let go (or a second one)
    if (!o) continue;
    const p = o - 1;
    if (b.capital) cur[p] = b;
    if (cityRank(b) < need) continue;             // only a City or bigger can be a capital
    const q = best[p];
    if (!q || cityRank(b) > cityRank(q) || (cityRank(b) === cityRank(q) && (b.pop || 0) > (q.pop || 0) + 1e-9)) best[p] = b;
  }
  const was = game.capAt || (game.capAt = {});    // each player's capital last step (its tile): only for the messages
  for (let p = 0; p < Math.max(best.length, cur.length); p++) {
    const b = best[p], c = cur[p];
    if (!b) {                                      // no City left: no capital until one grows back
      if (c) delete c.capital;
      if (was[p] !== undefined && !quiet && myCountries(p).length) tell(p, `You lost your capital, and you have no City left to take over. Upgrade a town to a City for a new one`, { alert: true });
      delete was[p];
      continue;
    }
    if (c && cityRank(b) <= cityRank(c)) { was[p] = c.i; continue; }
    if (c) delete c.capital;
    b.capital = p + 1;
    const [x, y] = tileCenter(b.i), name = capitalName(b), old = was[p];
    if (!quiet) {
      if (c) tell(p, `${name} has grown past ${capitalName(c)}: your new capital is this ${cityName(b)}`, { list: true, at: [x, y] });
      else if (old !== undefined) tell(p, `You lost your capital. ${name}, your biggest city, is your capital now`, { alert: true, at: [x, y] });
      else tell(p, `${name} is your capital now: your first City, marked with a gold star on the map. Your biggest city always is`, { list: true, at: [x, y] });
    }
    was[p] = b.i;
  }
}
// Intact streets give defenders cover. Bombardment reduces both the garrison and its advantage.
const cityDefense = b => 1 + (CFG.cityHp.defense + (b.district === 'fortress' ? DISTRICTS.fortress.defense : 0)) * cityHp(b);
// k is the attacking force. Display defenders lost, return attackers lost.
// `mine` = the city is yours (so its losses show in red).
function fightCity(b, k, mine, atk) {           // (atk: the attacking player, for whose screens the numbers show on)
  const strength = cityDefense(b), fell = hurtCity(b, k / strength);
  if (fell <= 0) return 0;
  b.hitAt = game.time;                             // a city being fought doesn't regrow
  if (game.time - (b.hitFx || -9) > 0.35) b.hitFx = game.time;
  b.acc = (b.acc || 0) + fell;
  if (b.pop < 0.5 || (b.acc >= 5 && game.time - (b.accAt ?? -9) >= 0.8)) {   // one number every so often, not a pile
    const [x, y] = tileCenter(b.i);
    floatText(x, y - 1.6, b.pop < 0.5 ? 'Defenders gone: the city can be taken' : `-${Math.round(b.acc)} defenders`, mine ? '#ff7a6b' : '#7bd389', false, [owner[b.i] - 1, atk]);
    b.acc = 0; b.accAt = game.time;
  }
  return Math.min(k, fell * strength);
}
// hits a building can take (settlements have hit points as a share instead: see damageCity)
const hpOf = b => b && b.type === 'turret' ? CFG.hp.turret[Math.min(b.lvl || 0, CFG.hp.turret.length - 1)]
  : b && b.type === 'airdef' ? CFG.hp.airdef : CFG.hp.other;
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

// A larger country can draw supplies to fill its homes faster. Never spend goods earmarked
// for an order, or block recovery after a defeat. The rate shown is what actually left stock.
const usesGrowthSupplies = c => c.cap > CFG.growthSupplies.homes && countryWorld(c) === HOME;
function suppliedGrowth(c, rate, dt) {
  if (!usesGrowthSupplies(c) || !(rate > 0 && dt > 0)) return rate;
  const G = CFG.growthSupplies, base = rate * G.free;
  if (c.stockpile) return base;
  let extra = Math.min(rate - base, (c.cap - c.people) / dt - base);
  if (extra <= 0) return base;
  for (const r in G.cost) {
    const spare = c.res[r] - Math.max(G.reserve, heldOf(c, r), askOf(c, r));
    const limit = Math.max(0, spare) / (dt * G.cost[r]);
    if (limit < extra) { extra = limit; c.growthShort = r; }
  }
  c.settling = extra;
  for (const r in G.cost) {
    const used = extra * G.cost[r];
    c.res[r] -= used * dt;
    c.rates[r] -= used;
  }
  return base + extra;
}

// The first improvement is permanent. An expanded site can drop back to a smaller shift for free.
const industryYield = b => b.industry ? CFG.industry[b.industry].yield : 1;
const collectorYield = b => industryYield(b) * (b.districtBoost ? DISTRICTS.industry.yield : 1);
const machineMW = b => b.type === 'workshop' && b.order === 'paused' ? 0 : b.type === 'rig' && b.industry === 'intensive' ? CFG.industry.intensive.rigMW : CFG.buildings[b.type]?.use || 0;
const siteWorkers = b => b.type === 'cabin' && b.industry === 'intensive' ? CFG.industry.intensive.crew : CFG.buildings[b.type].workers || 0;
function industryStep(b) {
  if (b.type !== 'rig' && b.type !== 'cabin') return null;
  const choice = b.industry === 'efficient' ? 'intensive' : 'efficient', spec = CFG.industry[choice];
  const cost = b.expanded ? {} : { ...spec.cost };
  if (!hasCamps(b.i)) delete cost.wood;    // off-world mining uses local materials
  return { choice, cost, peak: b.expanded ? 0 : spec.peak, yield: spec.yield };
}
function improveIndustry(b, choice) {
  const step = industryStep(b), c = countryAt(b.i);
  if (!c || !step || step.choice !== choice || (!isCheater(PID) && peakOf(PID) < step.peak)) return false;
  if (missingFor(step.cost, c)) {
    askFor(c, step.cost, 'Industry upgrade', tileCenter(b.i));
    return false;
  }
  if (!b.expanded) {
    for (const r in step.cost) c.res[r] -= step.cost[r];
    noteSpend(c, step.cost);
  }
  b.industry = choice;
  if (choice === 'intensive') b.expanded = true;
  recomputeBuildings(!game.bldDirty);
  return true;
}

// ---------- collectors: each works the deposit tiles within its reach ----------
// (an item that is `on` something is a collector: see items.js)
const POWERED = t => !!(ITEMS[t].on && ITEMS[t].use);   // collectors that run on power, not workers
const harvStamp = new Uint8Array(N);
let harvN = 0;
const isHarvested = i => harvStamp[i] === harvN;
// can a collector of this type work tile t? `side` is whose land it stands on (see sideOf)
const harvestable = (t, side, kinds) => depositOf[t] >= 0 && sideOf(t) === side && kinds.includes(deposits[depositOf[t]].type);
// Every deposit tile goes to the nearest collector that can work it. For your countries the counts land in the
// country's totals (people-run and rig-run separately) and on the collector itself (b.work, for the hover text).
// Which tiles every collector works. Only a deposit tile or a building changing hands (or a building coming or going)
// changes that (game.bldDirty); when only other land moved, the step re-adds what each one already works (tallyHarvest)
// instead of walking every collector's reach again: with a hundred AI players their borders move all the time.
let harvList = null;
function tallyHarvest() {
  for (const b of harvList) {
    if (building[b.i] !== BLD_CODE[b.type] || !owner[b.i]) continue;   // (gone, or its land just burned off: a laser's sweep catches up a moment later)
    const pw = game.countries[countryOf[b.i]]?.pw, into = POWERED(b.type) ? pw?.rigDep : pw?.colDep;
    if (!into) continue;
    for (const kind in b.work) {
      const k = b.work[kind];
      if (k) into[kind] += k * collectorYield(b);
    }
  }
}
function recomputeHarvest() {
  harvN = nextStamp(harvN, harvStamp);
  const harvBy = scratch;                          // which collector works the tile (its place in the list)
  const list = harvList = game.buildings.filter(b => CFG.buildings[b.type].on && sideOf(b.i)), { dx, dy, d2, n } = reachDisk(CFG.collectorReach);
  const can = [], from = [];                       // the tiles each could work, as places in the disk: the second pass only looks at those
  for (let k = 0; k < list.length; k++) {
    const b = list[k], side = sideOf(b.i), kinds = CFG.buildings[b.type].on, cx = b.i % W, cy = (b.i / W) | 0;
    b.work = { forest: 0, stone: 0, iron: 0, uranium: 0, helium: 0 };
    from.push(can.length);
    for (let j = 0; j < n; j++) {
      const x = cx + dx[j], y = cy + dy[j];
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const t = y * W + x;
      if (!harvestable(t, side, kinds)) continue;
      can.push(j);
      if (harvStamp[t] !== harvN || d2[j] < nearD[t]) { harvStamp[t] = harvN; nearD[t] = d2[j]; harvBy[t] = k; }
    }
  }
  for (let k = 0; k < list.length; k++) {
    const b = list[k], cx = b.i % W, cy = (b.i / W) | 0;
    const pw = game.countries[countryOf[b.i]].pw, into = POWERED(b.type) ? pw.rigDep : pw.colDep;
    let d1 = 1e9, d2b = 1e9;
    b.spots = [];                                  // the two nearest tiles it works: where its workers stand (not saved)
    for (let q = from[k], end = k + 1 < list.length ? from[k + 1] : can.length; q < end; q++) {
      const j = can[q], t = (cy + dy[j]) * W + cx + dx[j];
      if (harvBy[t] !== k) continue;
      const kind = deposits[depositOf[t]].type;
      if (building[t]) { /* a building stands there (its own, or another): nowhere for a worker to stand */ }
      else if (d2[j] < d1) { d2b = d1; b.spots[1] = b.spots[0]; d1 = d2[j]; b.spots[0] = t; }
      else if (d2[j] < d2b) { d2b = d2[j]; b.spots[1] = t; }
      b.work[kind]++;
      into[kind] += collectorYield(b);
    }
  }
}
// A new collector `b`, the last in game.buildings, with nothing else changed since the last recount: only the tiles within its
// reach can change hands, from the few collectors near it. The same outcome as recomputeHarvest, for a hundredth of the work
// (AI players build one every other second). The country totals are added up after (tallyHarvest).
function addCollector(b) {
  const { dx, dy, d2, n } = reachDisk(CFG.collectorReach), R = CFG.collectorReach * 2, side = sideOf(b.i), kinds = CFG.buildings[b.type].on;
  const cx = b.i % W, cy = (b.i / W) | 0, own = [];
  const near = harvList.filter(o => Math.abs(o.i % W - cx) <= R && Math.abs(((o.i / W) | 0) - cy) <= R && sideOf(o.i) === side);
  b.work = { forest: 0, stone: 0, iron: 0, uranium: 0, helium: 0 };
  for (let j = 0; j < n; j++) {
    const x = cx + dx[j], y = cy + dy[j];
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    const t = y * W + x;
    if (!harvestable(t, side, kinds)) continue;
    const kind = deposits[depositOf[t]].type;
    if (harvStamp[t] === harvN) {                  // someone works it: whoever is nearest (the first of them, if two are as near)
      let was = null, wd = CFG.collectorReach ** 2 + 1;
      for (const o of near) { const d = (o.i % W - x) ** 2 + (((o.i / W) | 0) - y) ** 2; if (d < wd && CFG.buildings[o.type].on.includes(kind)) { wd = d; was = o; } }
      if (was && wd <= d2[j]) continue;
      if (was) { was.work[kind]--; if (was.spots) was.spots = was.spots.filter(q => q !== t); }
    }
    harvStamp[t] = harvN; b.work[kind]++;
    if (!building[t]) own.push([d2[j], t]);
  }
  for (const o of near) if (o.spots) o.spots = o.spots.filter(q => q !== b.i);   // (nobody stands where it was built)
  b.spots = own.sort((p, q) => p[0] - q[0]).slice(0, 2).map(q => q[1]);
  harvList.push(b);
}
// what a new collector of this type on tile i would work: tiles nobody works yet, by kind, and tiles already taken
// how many tiles a work tally covers, every kind counted (uranium included)
const tilesWorked = w => DEP_TYPES.reduce((n, k) => n + (w[k] || 0), 0);
function harvestGain(i, type) {
  const side = sideOf(i), kinds = CFG.buildings[type].on, fresh = { forest: 0, stone: 0, iron: 0, uranium: 0, helium: 0 };
  let shared = 0;
  if (side) eachInReach(i, t => {
    if (!harvestable(t, side, kinds)) return;
    if (isHarvested(t)) shared++; else fresh[deposits[depositOf[t]].type]++;
  }, CFG.collectorReach);
  return { fresh, shared };
}

function recomputeBuildings(landOnly) {      // (landOnly: only land changed hands, no deposit tile or building: see recomputeHarvest)
  recomputeLand();
  for (const c of game.countries) { c.capBase = 0; c.ownedDep = { forest: 0, stone: 0, iron: 0, uranium: 0, helium: 0 }; c.pw = newPower(); c.geo.port = 0; }
  for (const b of game.buildings) {
    if (!owner[b.i]) continue;                    // (on no one's land: it does nothing)
    const def = CFG.buildings[b.type], c = game.countries[countryOf[b.i]];
    if (b.type === 'settlement') {               // housing that needs no power, and what its levels add on power
      const lvl = cityLevel(b), k = hpShare(b);    // a damaged city houses, powers and stores only its hit points' share
      c.capBase += unpoweredHousing(lvl, b.i) * k + (b.garrison || 0);   // (a garrison: the ?garrison cheat)
      c.pw.capPow += levelMW(lvl, b.i) * CFG.settlement.perMW * k; c.pw.capReal += poweredHousing(lvl, b.i) * k;   // (power in Earth people: see powPeople)
      c.pw.cityMW += levelMW(lvl, b.i);            // (all of it, however damaged: see steadyPower)
      c.pw.cities++; c.pw.cityStore += districtStore(b) * k;
      if (b.district === 'trade') c.pw.tradeHub = true;
      if (b.district === 'industry') (c.pw.centers ??= []).push(b);
    }
    const dep = forWorld(def.store, worldAt(b.i));   // (a Moon pad: a big depot for the shuttles' loads)
    if (dep) for (const r in dep) c.pw.depot[r] = (c.pw.depot[r] || 0) + dep[r];
    if (b.type === 'workshop') {
      (c.pw.shops ||= []).push(b);
      c.pw.loggers ||= 0;
    }
    if (b.type === 'cabin') c.pw.loggers = (c.pw.loggers || 0) + 1;
    if (def.use) c.pw.need += machineMW(b);
    if (b.type === 'burner') c.pw.burners++;
    if (b.type === 'charcoal') c.pw.charcoals++;
    if (b.type === 'solar') c.pw.solar += worldOf(b.i).power.sun;   // (counted in panels of home's sunlight)
    if (b.type === 'nuclear') c.pw.nukes++;
    if (b.type === 'fusion') c.pw.fusions++;
    if (def.aimed) for (const [r, n] of Object.entries(shotCost(CFG.weapons[def.weapon], b.i)))   // a silo: keep a shot's worth in stock
      c.pw.ammo[r] = Math.max(c.pw.ammo[r] || 0, n);
    if (b.type === 'drill') c.pw.drills++;
    if (b.type === 'rig') { c.pw.rigs++; c.pw.rigMW = (c.pw.rigMW || 0) + machineMW(b); }
    if (b.type === 'pad') { c.pw.pads++; c.pw.padList.push(b); }
    if (b.type === 'dock') c.pw.dockList.push(b);
    if (def.workers) c.pw.workers += siteWorkers(b);
    if (b.type === 'port') c.geo.port++;
  }
  for (const site of game.buildings) if (CFG.buildings[site.type].on) {
    const centers = game.countries[countryOf[site.i]]?.pw.centers;
    site.districtBoost = !!centers?.some(b => districtNear(b, site));
  }
  if (landOnly && harvList) tallyHarvest(); else recomputeHarvest();
  pipesDirty = true;
  for (const c of game.countries) { c.powCap = Math.min(c.powCap || 0, c.pw.capPow); c.cap = c.capBase + powPeople(c); }
  for (const c of game.countries) if (c.alive && c.tiles) retitle(c, !game.started);
  // (c.ownedDep used to be counted here over every deposit tile on the map; nothing reads it, so ownedDepOf(c) does it on demand)
  game.bldDirty = false;
}

// Supply lines carry smart shipments. A station or port links to just one other: the one whose truck or boat founded
// its colony (see arriveAs), along the way the vehicle came. Every country has a wish list (supplyWish): what it wants in stock. A train or
// ship leaving a stop loads what the countries down the line are short of (needBeyond), out of what this country
// has above its own wish list. So goods flow from the best-supplied countries to the neediest, hop by hop, and a
// colony two links away gets fed through the one in between. Ice colonies (rocket country) wish for a lot of stone
// and iron, so the rest of the empire keeps them supplied. People move too: toward the country with more room.
const CARGO_RES = ['wood', 'stone', 'iron', 'uranium', 'helium'];
// how fast a link's vehicle runs, in route steps a second (a shuttle's route is a single step, pad to pad: between two
// planets it takes the longer of their trips; between worlds of one planet, home's)
const shuttleTrip = (a, b) => nearby(a, b) ? HOME.supplies.trip : Math.max(a.supplies.trip, b.supplies.trip);
const linkSpeed = L => L.kind === 'rail' ? CFG.trainSpeed : L.kind === 'sea' ? CFG.shipSpeed : 1 / shuttleTrip(worldOf(L.a), worldOf(L.b));
const cargoSum = o => CARGO_RES.reduce((a, r) => a + (o[r] || 0), 0);   // goods in a load (not people)
function unloadAt(L, C) {
  if (L.cargo && C) {
    const O = C.orders, from = liveCountry(L.cargo.from ?? -1);
    for (const r of CARGO_RES) C.res[r] = (C.res[r] || 0) + (L.cargo[r] || 0);
    // what lands fills the order first; the usual resupply comes after it (orders come on top of it: see needBeyond)
    if (O && from !== C) {   // a grounded or rerouted shuttle returns its own cargo
      for (const r of CARGO_RES) if (O.left[r] > 0) {
        const d = Math.min(O.left[r], L.cargo[r] || 0);   // (only this load counts)
        O.left[r] -= d;
        if (!O.hold) O.hold = {};
        O.hold[r] = (O.hold[r] || 0) + d;              // kept for the build until it's spent (noteSpend)
        if (O.left[r] < 0.5) O.left[r] = 0;
      }
    }
    C.people += L.cargo.people || 0;
    if (isRocketCountry(C) && from && from !== C && !C.fed && L.cargo.wood + L.cargo.stone + L.cargo.iron > 0) {
      C.fed = true;                                // say so the first time an ice colony gets supplies
    }
  }
  L.cargo = null; L.to = -1;
}
const isRocketCountry = C => C.geo.ice > 0 || C.pw.drills > 0 || C.pw.pads > 0;
// how many people a country keeps on hand: its workers plus a crew to expand with (see CFG.supply)
const crewOf = C => C.pw.workers + (isRocketCountry(C) ? CFG.supply.iceCrew : CFG.supply.crew) + (C.askPpl || 0);
// A minimum is a standing request and also protects stock from exports. A reserve alone
// never asks for a delivery. A hub fills spare storage last and can still supply its colonies.
const supplyMinimum = (C, r) => C.supplyPlan?.targets?.[r] || 0;
const supplyReserve = (C, r) => C.supplyPlan?.reserves?.[r] || 0;
const supplyTarget = (C, r) => Math.max(supplyMinimum(C, r), C.supplyPlan?.hub ? storeOf(C, r) : 0);
const exportFloor = (C, r) => Math.max(supplyMinimum(C, r), supplyReserve(C, r));
// Automatic restocking fits the store unless a building or weapon needs more. Explicit
// requests can exceed it and can call for goods the world normally never imports.
function supplyWish(C, includeHub = true) {
  const S = CFG.supply, w = { people: crewOf(C) };
  const never = countryWorld(C).supplies.never;
  for (const r of CARGO_RES) {
    const base = never.includes(r) ? 0 : Math.max(S.base[r], storeOf(C, r) * S.keep)
      + (isRocketCountry(C) ? S.ice[r] : 0) + (r === 'uranium' && C.pw.nukes ? S.nuke : 0)
      + (r === 'helium' && C.pw.fusions ? S.fusion : 0) + (C.pw.ammo[r] || 0);
    w[r] = Math.max(includeHub ? supplyTarget(C, r) : supplyMinimum(C, r), Math.min(roomFor(C, r), base + demandOf(C, r)));
  }
  return w;
}
const storeOf = (C, r) => C.store ? C.store[r] : CFG.storage[r].base;
// how much of a good a country can be supplied with: its storage, or more when it asked for more to build
// something, or a weapon of its needs more per shot (goods shipped in don't need storage room)
const roomFor = (C, r) => Math.max(storeOf(C, r), askOf(C, r), (C.pw && C.pw.ammo && C.pw.ammo[r]) || 0);
// goods ordered and not yet delivered (see addOrder): wanted on top of the wish list, storage room or not (needBeyond)
const orderOf = (C, r) => (C.orders && C.orders.left[r]) || 0;
// goods delivered for an order and not yet spent: the country holds them for the build, whatever its storage, so
// they're never counted as spare and shipped back out (a small Moon or ice-colony store would otherwise send them home)
const heldOf = (C, r) => Math.min(C.res[r] || 0, (C.orders && C.orders.hold && C.orders.hold[r]) || 0);
// (while a request is live, i.e. its ask hasn't faded out, it never counts for less than the build's whole cost, `cost`:
// a fading ask would leave the wish a fraction under it, and a big build would wait forever for its last unit)
const askOf = (C, r) => (C.ask ? Math.max(C.ask[r] || 0, (C.ask[r] > 0 && C.askCost ? C.askCost[r] || 0 : 0)) : 0);
const usedOf = (C, r) => (C.used ? C.used[r] || 0 : 0);
function padIronNeed(C) {
  let n = 0;
  if (!makesFuel(countryWorld(C))) return 0;
  for (const b of C.pw.padList || []) if (!b.paused) n += Math.max(0, CFG.rocket.iron - (b.rocket ? b.rocket.iron : 0));
  return n;
}
const demandOf = (C, r) => askOf(C, r) + usedOf(C, r) + (r === 'iron' ? padIronNeed(C) : 0) + dockNeed(C, r);
// is a country pressing for this resource: it asked for it, or it's busy building with it?
const pressing = (C, r) => askOf(C, r) >= 1 || orderOf(C, r) >= 1 || usedOf(C, r) >= CFG.supply.busyMin;
// the least a country keeps when another one is pressing for something: its base stock plus its own demand
const floorOf = (C, r) => Math.min(roomFor(C, r), CFG.supply.base[r] + demandOf(C, r));
// what a country can give to another one's order: nearly all it has, less what it ordered of that good itself
const orderKeep = (C, r) => Math.max(exportFloor(C, r), heldOf(C, r) + CFG.supply.orderKeep + orderOf(C, r));
// Don't ship the very resource we're still ordering. A return trip must not be able
// to satisfy a request with the same goods sent out on the previous trip.
const orderSpare = (C, r, inc = 0) => inc < orderOf(C, r) ? 0 : Math.max(0, (C.res[r] || 0) + inc - orderKeep(C, r));
// Explicit targets describe total stock, including deliveries held for orders. Without a
// target the existing automatic supply rule restocks the usable amount on top of those orders.
function spareOf(C, r, press, wish = supplyWish(C, false), inc = 0) {
  if (orderOf(C, r) > 0) return 0;
  const keep = press ? floorOf(C, r) : wish[r], held = heldOf(C, r);
  const floor = supplyTarget(C, r) ? Math.max(keep, held) : keep + held;
  return Math.max(0, (C.res[r] || 0) + inc - Math.max(exportFloor(C, r), floor));
}
function supplyGap(C, r, wish, inc) {
  const left = Math.max(0, orderOf(C, r) - inc);
  const stock = (C.res[r] || 0) + inc;
  if (supplyTarget(C, r)) return Math.max(left, Math.ceil(wish - stock - 1e-6));
  return left + Math.max(0, wish - (stock - heldOf(C, r) - Math.min(inc, orderOf(C, r))));
}
// spending on buildings: it wants that much back in stock, and it no longer needs what it had asked for
function noteSpend(C, cost) {
  if (!C.used) C.used = { wood: 0, stone: 0, iron: 0, uranium: 0, helium: 0 };
  if (!C.ask) C.ask = { wood: 0, stone: 0, iron: 0, uranium: 0, helium: 0 };
  const O = C.orders;
  if (O && O.hold) {
    for (const r of CARGO_RES) if (cost[r] > 0 && O.hold[r]) O.hold[r] = Math.max(0, O.hold[r] - cost[r]);
    if (CARGO_RES.every(r => !O.left[r] && heldOf(C, r) < 0.5)) C.orders = null;
  }
  for (const r of CARGO_RES) if (cost[r] > 0) {
    C.used[r] = Math.min(storeOf(C, r), (C.used[r] || 0) + cost[r]); C.ask[r] = Math.max(0, (C.ask[r] || 0) - cost[r]);
    if (C.askCost && cost[r] >= (C.askCost[r] || 0)) C.askCost[r] = 0;   // the build it asked for (or a bigger one) is paid for
  }
}
// asks and busy spending fade away when nothing renews them
function stepDemand(dt) {
  const S = CFG.supply, ka = Math.exp(-dt / S.askTau), ku = Math.exp(-dt / S.usedTau);
  for (const C of game.countries) {
    if (!C.alive) continue;
    if (C.askPpl) C.askPpl = C.askPpl * ka < 0.5 ? 0 : C.askPpl * ka;   // (people a colony asked for, while expanding)
    for (const r of CARGO_RES) {
      if (C.ask) C.ask[r] = (C.ask[r] || 0) * ka < 0.5 ? 0 : C.ask[r] * ka;
      if (C.askCost && !(C.ask && C.ask[r] > 0)) C.askCost[r] = 0;   // the request has faded out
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
    if (A && B && A !== B && A.player === B.player) { link(A, B); link(B, A); }   // (a captured end carries nothing across)
  }
  const seen = new Set([src, dst]), q = [dst], need = { wood: 0, stone: 0, iron: 0, uranium: 0, helium: 0, people: 0 }, press = {};
  // `first`: what was ordered and isn't on its way yet, counting what the countries in between can pass on (`via`)
  // `inward`: the empire's biggest country, its home, lies that way
  const home = game.countries.reduce((a, c) => (c.alive && c.player === dst.player && (!a || c.people > a.people) ? c : a), null);
  const first = { wood: 0, stone: 0, iron: 0, uranium: 0, helium: 0 }, via = new Map([[dst, {}]]);
  const hub = {}, surplus = {};
  for (let h = 0; h < q.length; h++) {
    const C = q[h], w = supplyWish(C, false), inc = incomingTo(C);
    // Only exportable stock offsets downstream demand. Count the hub's extra capacity
    // separately so it cannot take priority over ordinary replenishment anywhere on the route.
    for (const r of CARGO_RES) {
      const o = orderOf(C, r), gap = supplyGap(C, r, w[r], inc[r]);
      if (o > 0) first[r] += Math.max(0, o - inc[r] - (via.get(C)[r] || 0));
      const spare = o > 0 ? 0 : spareOf(C, r, false, w, inc[r]);
      need[r] += gap - spare;
      if (C.supplyPlan?.hub) {
        const extra = supplyTarget(C, r) - (C.res[r] || 0) - inc[r] - gap;
        if (extra > 0) hub[r] = extra + spare;
      }
      if (pressing(C, r)) press[r] = true;
    }
    need.people += w.people - C.people - inc.people;   // a country with more than its crew passes the rest on
    for (const n of adj.get(C) || []) if (!seen.has(n)) {
      seen.add(n); q.push(n);
      // Only the incoming stock the relay could actually re-export can satisfy a later order.
      via.set(n, Object.fromEntries(CARGO_RES.map(r => [r, (via.get(C)[r] || 0)
        + orderSpare(C, r, inc[r])])));
    }
  }
  for (const r of CARGO_RES) {
    surplus[r] = Math.max(0, -need[r]);
    need[r] = Math.max(first[r], need[r]);
    if (hub[r]) hub[r] = Math.max(0, hub[r] - surplus[r]);
  }
  need.people = Math.max(0, need.people);
  need.hub = hub; need.surplus = surplus;
  need.first = first; need.inward = seen.has(home) && src !== home;
  need.press = press;                              // goods someone down the line is pressing for
  return need;
}
function loadAt(L, src, dst) {
  L.cargo = null; L.to = -1;
  if (!src || !dst || src === dst || src.player !== dst.player) return;
  const V = CFG.vehicles[L.kind], cargo = { wood: 0, stone: 0, iron: 0, uranium: 0, helium: 0, people: 0, from: src.id };
  const wish = supplyWish(src, false), need = needBeyond(src, dst);
  let room = districtCargo(src, V.cargo);
  // Orders, pressing needs, normal restocking, then the hub. On a return trip avoid
  // sending a relay's stock back to the hub while it is needed farther down the line.
  for (const press of ['first', true, false, 'hub']) {
    if (room < 1) break;
    const rs = CARGO_RES.filter(r => press === 'first' ? need.first[r] > 0 : press === 'hub' ? need.hub[r] > 0 : !!need.press[r] === press);
    if (!rs.length) continue;
    const want = {}, had = { ...cargo }, branch = press === 'hub' && needBeyond(dst, src).surplus;
    let total = 0;
    // (a pressed good's need is rounded up to whole units: 99.3 of 100 still needs the 100th unit brought)
    for (const r of rs) {
      if (press === 'hub') {
        want[r] = Math.max(0, Math.min(need.hub[r], branch[r] - had[r], spareOf(src, r, false, wish) - had[r]));
      } else want[r] = press === 'first' ? Math.min(Math.ceil(need.first[r] - 1e-6), need.inward ? Math.min(orderSpare(src, r), spareOf(src, r, true)) : orderSpare(src, r))   // (one colony never empties itself for another across home: the goods would go round and round)
        : Math.max(0, Math.min(press ? Math.ceil(need[r] - 1e-6) : need[r], spareOf(src, r, press, wish)) - had[r]);   // (less what's aboard for the order)
      total += want[r];
    }
    const k = total > room ? room / total : 1;     // a full hold is split across what's wanted
    const part = {};
    for (const r of rs) { part[r] = Math.floor(want[r] * k); room -= part[r]; }
    // whole units the floors left over go to the largest remainders (ties in CARGO_RES order), never past what's wanted
    const left = rs.filter(r => part[r] + 1 <= want[r]).sort((a, b) => (want[b] * k - part[b]) - (want[a] * k - part[a]));
    for (const r of left) { if (room < 1) break; part[r]++; room--; }
    for (const r of rs) cargo[r] += part[r];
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
  for (const r of CARGO_RES) s[r] = supplyGap(T, r, w[r], inc[r]);
  return s;
}
// A build failed for lack of goods: the country asks for them, and its supply lines bring what's asked first.
const aAn = s => (/^[aeiou]/i.test(s) ? 'an ' : 'a ') + s.toLowerCase();
const awaiting = new Map();                      // (this screen only) country id -> the build it asked goods for
// Orders: each time a build is refused for lack of goods, the country orders the full price of each good it's short
// of, on top of what it already has on order. Its supply lines bring orders in on top of the usual resupply (they
// count as demand), so a second click orders a second lot and more ports or stations on the line bring it faster.
// Deliveries fill the orders (see unloadAt); nothing is built by itself. Clear them with the x on the orders line.
function addOrder(C, goods, what) {
  if (!C.orders) C.orders = { list: [], left: {} };
  const O = C.orders;
  for (const [r, n] of goods) O.left[r] = Math.min(CFG.orderMax, (O.left[r] || 0) + Math.ceil(n));
  const e = O.list.find(x => x.what === what);
  if (e) e.n++; else O.list.push({ what: what || 'goods', n: 1 });
}
function askFor(C, cost, what, at) {
  const short = Object.entries(cost).filter(([r, n]) => C.res[r] < n);
  const goods = short.filter(([r]) => CARGO_RES.includes(r));
  if (!goods.length) return toast(`${C.short} doesn't have enough ${short.length ? short[0][0] : 'resources'}`);
  const lack = goods.map(([r, n]) => `${Math.ceil(n - C.res[r])} ${resWord(r)}`).join(' and ');
  const linked = game.links.some(L => countryAt(L.a) === C || countryAt(L.b) === C);
  const forWhat = what ? ` for ${aAn(what)}` : '';
  if (!linked) return toast(`${C.short} is short ${lack}${forWhat}, and it has no supply line: ${lineAdvice(C)}`);
  addOrder(C, goods, what ? what[0].toUpperCase() + what.slice(1) : 'Goods');
  // its only line is a shuttle whose home pad isn't sending it (switched to Launch, or paused): say how to start it
  const grounded = game.links.filter(L => L.kind === 'rocket' && countryAt(L.b) === C).map(L => buildingAt(L.a)).filter(p => p && p.type === 'pad' && (!ferrying(p) || p.paused));
  const other = game.links.some(L => (countryAt(L.a) === C || countryAt(L.b) === C) && !(L.kind === 'rocket' && countryAt(L.b) === C && grounded.includes(buildingAt(L.a))));
  if (grounded.length && !other) {
    const H = countryAt(grounded[0].i);
    return toast(`${C.short} is short ${lack}${forWhat}, but its supply shuttle is grounded: the launch pad in ${H ? H.short : 'its home country'} is ${grounded[0].paused ? 'paused' : 'set to launch rockets'}. Open that pad and ${grounded[0].paused ? 'press Resume' : 'set its fuel to supplying'}`);
  }
  if (PID === ME) awaiting.set(C.id, { cost: Object.fromEntries(goods), what, at, t: game.time });
}
// the orders line under People: what this country has on order, what's still to come, and what's carrying it
// what brings goods to country C (['train', 'ship']), by its supply lines
const CARRIER = { sea: 'ship', rail: 'train', rocket: 'shuttle' };
const carriers = C => Object.keys(CARRIER).filter(k => game.links.some(L => L.kind === k && (countryAt(L.a) === C || countryAt(L.b) === C))).map(k => CARRIER[k]);
// how to give country C a supply line. On another world only a shuttle can come from outside, from a pad where fuel is made to a pad there
function lineAdvice(C) {
  const w = countryWorld(C), mine = myCountries(C.player).filter(o => o !== C);
  if (w === HOME) return 'build a station or port there';
  if (!mine.length) return 'you have no other country to send it anything';
  const beside = mine.find(o => countryWorld(o) === w), hasPad = o => game.buildings.some(b => b.type === 'pad' && countryAt(b.i) === o);
  const train = beside ? `build a station there, for a train from ${beside.short}, or ` : '';
  const from = mine.find(o => makesFuel(countryWorld(o)) && hasPad(o));
  return `${train}${hasPad(C) ? '' : 'build a launch pad there, then '}${from ? `open the launch pad in ${from.short} and send a supply shuttle there`
    : `send a supply shuttle there from a launch pad on ${mine.some(o => countryWorld(o) === HOME) ? HOME.the : 'a world with ice for fuel'}`}`;
}
// why nothing is coming for an order: walk your linked countries (rail, sea, shuttle) and find who could send each good
function orderHold(C, O) {
  const seen = new Set([C]), q = [C];
  for (let h = 0; h < q.length; h++) for (const L of game.links) {
    const A = countryAt(L.a), B = countryAt(L.b), n = A === q[h] ? B : B === q[h] ? A : null;
    if (n && n.player === C.player && !seen.has(n)) { seen.add(n); q.push(n); }
  }
  const out = [];
  for (const r of CARGO_RES.filter(r => O.left[r] > 0)) {
    let best = null;
    if (q.some(X => X !== C && Math.max(spareOf(X, r, true), orderSpare(X, r)) >= 1)) continue;
    for (const X of q) if (X !== C && (!best || X.res[r] > best.res[r])) best = X;
    if (!best) { out.push(`no supply line reaches a country with ${resWord(r)}`); continue; }
    if (orderOf(best, r) > 0) { out.push(`${esc(best.short)} is also waiting for ${resWord(r)}`); continue; }
    const keep = Math.ceil(orderKeep(best, r));
    out.push(best.res[r] < 1 ? `none of your linked countries has ${resWord(r)}` : `no ${resWord(r)} to spare in ${esc(best.short)} (has ${fmtNum(Math.floor(best.res[r]))}, keeps ${fmtNum(keep)})`);
  }
  return out.length ? out.join('; ') : '';
}
// when ordered goods land in C, in words: a train or ship bringing some now, or the next one that can fetch them next door
function orderWhen(C, O) {
  const left = CARGO_RES.filter(r => O.left[r] > 0);
  let on = null, next = null;
  for (const L of game.links) {
    const A = countryAt(L.a), B = countryAt(L.b), n = A === C ? B : B === C ? A : null;
    if (!n || n === C || n.player !== C.player) continue;
    const end = L.path.length - 1, v = linkSpeed(L), toEnd = C === B, gone = toEnd ? L.t : end - L.t;   // steps from next door
    const here = (toEnd ? L.dir > 0 : L.dir < 0);  // heading here
    const rs = L.cargo && here ? left.filter(r => L.cargo[r] >= 1) : [];
    if (rs.length) { const s = (end - gone) / v; if (!on || s < on.s) on = { s, L, rs }; }
    if (L.kind === 'rocket' || !left.some(r => orderSpare(n, r) >= 1)) continue;   // (a shuttle leaves when its pad has the fuel: no telling)
    const pick = (here ? 2 * end - gone : gone) / v;
    if (!next || pick < next.pick) next = { pick, s: pick + end / v, L, n };
  }
  if (on) return `${CARRIER[on.L.kind]} brings ${on.rs.map(r => `${fmtNum(on.L.cargo[r])} ${resWord(r)}`).join(' and ')} in ${mmss(on.s)}`;
  return next ? `${CARRIER[next.L.kind]} picks it up in ${esc(next.n.short)} in ${mmss(next.pick)}, here in ${mmss(next.s)}` : '';
}
function updateOrders(C) {
  const el = $('orders'), O = C && C.player === ME && C.orders;
  if (el.hidden !== !O) el.hidden = !O;
  if (!O) return;
  const manual = O.list.some(x => x.what === 'Manual shipment');
  const pending = CARGO_RES.some(r => O.left[r] > 0);
  const enough = !manual && awaiting.has(C.id) && awaiting.get(C.id).ready;
  const way = enough ? 'enough is here: build it now' : orderWhen(C, O), wait = way ? '' : orderHold(C, O);
  setHudHTML(el, `<span class="o-what"><b>Ordered:</b> ${O.list.map(x => `${x.n > 1 ? x.n + '× ' : ''}${esc(x.what)}`).join(', ')}</span>`
    + (pending
      ? ` <span class="o-left">(still to come: ${CARGO_RES.filter(r => O.left[r] > 0).map(r => `${fmtNum(Math.ceil(O.left[r]))} ${resWord(r)}`).join(', ')})</span>`
        + ` <span class="o-way">${way || wait || `waiting for a ${carriers(C).join(' or ') || 'supply line'}`}</span>`
      : ` <span class="o-way">${manual ? 'Delivered. Use the goods here or press × to release them for export.' : "Everything has arrived. Build it when you're ready."}</span>`)
    + `<button class="o-x" title="${pending ? 'Cancel these orders and release held goods. Shipments already on the way still arrive.' : 'Release all held goods for export'}">×</button>`);
}
// a requested build's goods are all in: say so (gives up after 5 minutes, or if the country is lost)
function checkAwaiting() {
  for (const [id, w] of awaiting) {
    const C = liveCountry(id);
    if (!C || C.player !== ME || game.time - w.t > 300) { awaiting.delete(id); continue; }
    const short = Object.entries(w.cost).some(([r, n]) => (C.res[r] || 0) < n);
    if (w.ready) { if (short || !C.orders) awaiting.delete(id); continue; }   // (built, or spent on something else)
    if (short) continue;
    w.ready = true;                                // (the orders line says so too)
    asPlayer(SYS, () => toast(`${C.short} has the goods${w.what ? ` for ${aAn(w.what)}` : ''} now: build it`, { list: true, at: w.at }));
  }
}

// which of your countries is closest to a spot (measured to its border)
// (the frontier holds every player's border; pfront the borders between players. A push starts at your nearest one
// on the same world as the spot, so a Moon colony never sends troops to Earth or back; none there: no country)
function nearestCountryTo(tx, ty) {
  const w = worldOf(idx(tx, ty));
  let country = null, tile = -1, bd = Infinity;
  const look = i => {
    if (isMine(i) || worldOf(i) !== w) return;
    const x = i % W, y = (i / W) | 0, d = (x - tx) ** 2 + (y - ty) ** 2;
    if (d > bd || (d === bd && i > tile)) return;  // (the nearest; of two as near, the lower tile: whatever order the sets hold)
    for (const [dx, dy] of DIRS4) {
      const nx = x + dx, ny = y + dy;
      if (!inb(nx, ny) || !isMine(idx(nx, ny))) continue;
      const c = countryAt(idx(nx, ny));
      if (c) { country = c; tile = i; bd = d; return; }
    }
    if (bridgeEnd[i]) for (const n of bridgeEndsOf(i)) {   // across a bridge from your land: a border too
      const c = isMine(n) && countryAt(n);
      if (c) { country = c; tile = i; bd = d; return; }
    }
  };
  // block by block outward from the spot (frontier and pfront are TileSets), until a whole ring is further than the best
  const bx = Math.floor(tx) >> 5, by = Math.floor(ty) >> 5, BH = Math.ceil(H / BLK);
  const rMax = Math.max(bx, BLK_W - 1 - bx, by, BH - 1 - by);
  for (let r = 0; r <= rMax; r++) {
    if (r > 1 && ((r - 1) * BLK) ** 2 > bd) break;
    for (let cy = by - r; cy <= by + r; cy++) {
      if (cy < 0 || cy >= BH) continue;
      const edgeRow = cy === by - r || cy === by + r;
      for (let cx = bx - r; cx <= bx + r; cx += edgeRow ? 1 : 2 * r || 1) {
        if (cx < 0 || cx >= BLK_W) continue;
        const k = cy * BLK_W + cx, f = frontier.blk.get(k), q = pfront.blk.get(k);
        if (f) for (const i of f) look(i);
        if (q) for (const i of q) look(i);
      }
    }
  }
  for (const br of game.bridges) { look(br.s); look(br.b); }   // (the far ends of bridges: in neither set unless they touch land)
  return { country, tile };
}

// ---------- unlocks: your empire's peak population opens up new buildings ----------
// (in a shared world every player's peak is kept in game.peaks; game.peakPop is this screen's player's)
const peakOf = pid => (game.peaks ? game.peaks[pid] || 0 : game.peakPop);
// landing: 'moon' = unlocked by landing on that world (holding land there, once), not by people. game.landed[pid].moon = 1
// once a player has had land on the Moon; set in the step from the countries, so every screen agrees
const landedOn = (world, pid) => !!(game.landed[pid] && game.landed[pid][world]);
// why player pid can't settle world w yet (null: they can): `needs` in its sheet. `short`: in a few words
function worldLocked(w, pid, short) {
  const N = w.needs;
  if (isCheater(pid)) return null;
  const on = [].concat(N.landedOn || []);          // (a list: any one of them will do, and they are the moons of one planet)
  if (on.length && !on.some(k => landedOn(k, pid))) {
    const it = on.length > 1 ? `a moon of ${WORLD[on[0]].round.the}` : WORLD[on[0]].the;
    return short ? `settle ${it} first` : `Settle ${it} first: then you can settle ${w.the}`;
  }
  if (N.people && peakOf(pid) < N.people) return short ? `reach ${fmtNum(N.people)} people first` : `You can settle ${w.the} once your empire has reached ${fmtNum(N.people)} people`;
  return null;
}
const isUnlocked = (type, pid = PID) => { const b = CFG.buildings[type]; return isCheater(pid) || (b.landing ? landedOn(b.landing, pid) && peakOf(pid) >= (b.peak || 0) : peakOf(pid) >= (b.unlock || 0)); };
// (the menus and the tech tree ask for this screen's player, ME: they are also redrawn from inside the step, where PID is the world)
const lockedWhy = b => b.peak ? `${b.name}: land on ${WORLD[b.landing].the} and grow your empire to ${fmtNum(b.peak)} people to unlock it` : b.landing ? `${b.name}: land on ${WORLD[b.landing].the} to unlock it` : `${b.name} unlocks when your empire reaches ${fmtNum(b.unlock)} people`;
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

// ======================================================================
// buildings
// ======================================================================
function isCoastal(i) {                            // (written out: every recount of the land asks it of every tile)
  const x = i % W;
  return x < W - 1 && biome[i + 1] === OCEAN || x > 0 && biome[i - 1] === OCEAN || i < N - W && biome[i + W] === OCEAN || i >= W && biome[i - W] === OCEAN;
}
const hasCamps = i => !forWorld(CFG.buildings.camp.cantBuild, worldAt(i));   // (where there are none, a rig goes straight on the rock)
function canBuild(i, type) {
  if (!isLand(i)) return biome[i] === OCEAN ? "Can't build on water" : biome[i] === WALL ? "Can't build on the ice wall" : biome[i] === LAVA ? "Can't build on lava" : "That's outer space";
  if (!isMine(i)) return 'Must be inside your territory';
  if (wallAt[i]) return 'A wall stands here: remove it first';
  const want = CFG.buildings[type].vehicle;
  if (want) return building[i] === BLD_CODE[want] ? null
    : `Click one of your ${want}s: a ${CFG.buildings[type].name.toLowerCase()} rolls out from there`;
  if (type === 'drill' && biome[i] !== ICE && !(depositOf[i] >= 0 && deposits[depositOf[i]].type === 'ice')) return 'Ice drills only work on ice: settle a polar ice cap first';
  if (type === 'settlement') {
    if (building[i] === BLD_CODE.settlement) return `That's already a city: ${say('click', 'tap')} it to upgrade it`;
    const near = crowdingCity(i);
    if (near) return `Too close to ${near.type === 'ruin' ? 'the ruins of a' : 'your'} ${cityName(near).toLowerCase()}: cities need ${CFG.settlement.spacing} tiles between them`;
  }
  const def = CFG.buildings[type];
  const world = worldAt(i), refusal = forWorld(def.refusal, world);
  if (refusal) return refusal.replace('{world}', WORLD[world].the);
  if (type === 'rig' && hasCamps(i) && building[i]) {   // on a camp: upgrade it
    const have = buildingAt(i).type;
    if (have === 'rig') return 'Already a mining rig';
    if (have === 'cabin') return "Mining rigs mine rock, not trees: a logger's cabin can't become one";
    if (have !== 'camp') return 'Something is already built here';
  } else if (def.on) {
    // collectors go on the deposit itself: a cabin in the forest, a camp (or a Moon rig) on the rock. They still work all within reach.
    if (building[i]) return 'Something is already built here';
    if (depositOf[i] < 0 || !def.on.includes(deposits[depositOf[i]].type)) return forWorld(def.wrongSpot, world) || `${def.name}s go on ${def.on.join(' or ')}`;
    // and not inside the reach of another one of yours (or a rig, which works everything): each works its own patch
    const R = CFG.collectorReach, x = i % W, y = (i / W) | 0;
    const near = game.buildings.find(b => owner[b.i] === owner[i] && CFG.buildings[b.type].on?.some(t => def.on.includes(t))
      && (b.i % W - x) ** 2 + (((b.i / W) | 0) - y) ** 2 <= R * R);
    if (near) return `Too close to your ${CFG.buildings[near.type].name.toLowerCase()}: it already works the ${def.works} within ${R} tiles of it`;
  } else if (depositOf[i] >= 0 && !(type === 'drill' && deposits[depositOf[i]].type === 'ice')) return "Can't build on a resource deposit";
  if (building[i]) {
    const have = buildingAt(i).type, steps = ladderSteps(type, have);
    if (!steps) return 'Something is already built here';
    if (!steps.length) return `This is already a ${CFG.buildings[have].name.toLowerCase()}`;
  }
  const clear = charcoalClear(i, type);           // a charcoal power plant takes the 8 tiles round it
  if (clear) return clear;
  const gap = forWorld(def.apart, world);
  if (gap && sameNear(i, type, gap)) return `Too close to another ${def.name.toLowerCase()}: leave 2 tiles between them`;
  if (type === 'dock') {                          // on open ground (the warship lies across it), with fusion
    const x = i % W, y = (i / W) | 0, D = DOCK_SPAN;
    const near = game.buildings.find(b => Math.abs(b.i % W - x) <= D.w && Math.abs(((b.i / W) | 0) - y) <= D.h);
    if (near) return `Needs open ground: the warship lies across the dock, so nothing else can stand in the ${2 * D.w + 1} x ${2 * D.h + 1} tiles round it`;
    for (let dy = -D.h; dy <= D.h; dy++) for (let dx = -D.w; dx <= D.w; dx++)
      if (inb(x + dx, y + dy) && wallAt[idx(x + dx, y + dy)]) return 'Needs open ground: a wall is in the way';
      else if (!inb(x + dx, y + dy) || owner[idx(x + dx, y + dy)] !== owner[i]) return `Needs a clear patch of your own land ${2 * D.w + 1} tiles across and ${2 * D.h + 1} deep: grow your ${bodyName(WORLD[world])} land first`;
    if (!game.buildings.some(b => b.type === 'fusion' && owner[b.i] === owner[i])) return 'Build a fusion plant first: a star dock runs on fusion';
  }
  if (type === 'port' && !isCoastal(i)) return 'Ports must be on the coast';
  if (def.coast && !isCoastal(i) && worldOf(i).sheet.ground.sea) return `${def.name}s must be on the coast: sea water cools them`;
  const cant = forWorld(def.cantBuild, world);      // (most have said so more exactly by now)
  return cant ? `${def.name}s can't be built here: ${cant}` : null;
}
// is there a building of this type less than `gap` tiles from tile i? (anyone's)
function sameNear(i, type, gap) {
  const x = i % W, y = (i / W) | 0, R = Math.ceil(gap), code = BLD_CODE[type];
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++)
    if ((dx || dy) && dx * dx + dy * dy < gap * gap && inb(x + dx, y + dy) && building[idx(x + dx, y + dy)] === code) return true;
  return false;
}
// A charcoal power plant stands 4 tiles across: it needs the 8 tiles round it free, and nothing else may go on them later.
// (Through building[], so it costs 9 looks, not a pass over every building.)
function charcoalClear(i, type) {
  const x = i % W, y = (i / W) | 0, code = BLD_CODE.charcoal;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy || !inb(x + dx, y + dy)) continue;
    const j = idx(x + dx, y + dy);
    if (building[j] === code) return 'Too close to a charcoal power plant: nothing can be built on the tiles round it';
    if (type === 'charcoal' && (building[j] || wallAt[j])) return 'A charcoal power plant needs the 8 tiles round it free';
  }
  if (type === 'charcoal' && building[i]) return 'Something is already built here';
  return null;
}
function planFor(i, type) {
  return (type === 'station' || type === 'port') && !canBuild(i, type) ? linkPlan(i, type) : null;
}
// the price of one `type` on tile i: some have their own recipe on the Moon
const costAt = (type, i) => forWorld(CFG.buildings[type].cost, worldAt(i));
// the world whose prices the build bar and menu show (looks only, never the sim): the one you point at; with no tile under
// the pointer, the one the view is locked onto, else the one the country you're running is on
function shownWorld() {
  const t = mouse.in ? hoverTile() : null;
  if (t) return worldAt(t.i);
  return (WORLD[cam.follow] || countryWorld(activeCountry())).key;
}
// a weapon's price per shot fired from tile i (the Moon has its own for some: no wood up there)
const shotCost = (Wp, i) => forWorld(Wp.cost, worldAt(i));
// a building's description as this screen should read it: touch names for the weapon keys, and a weapon's Moon price
// on the Moon (no wood up there)
function descOf(type) {
  const b = CFG.buildings[type];
  let d = b.desc || '';
  if (TOUCH) d = d.replace('Press F, then click', 'Tap Fire, then tap').replace('Press K, then click', 'Tap Nuke, then tap');
  const Wp = b.weapon && CFG.weapons[b.weapon], list = c => Object.entries(c).map(([r, n]) => `${n} ${r}`).join(' and ');
  const price = Wp && forWorld(Wp.cost, shownWorld());
  if (price && price !== Wp.cost.base) d = d.replace(list(Wp.cost.base), `${list(price)} (its price on ${WORLD[shownWorld()].the})`);
  return d;
}
// the MW a building of this type makes on world w (a solar panel's: by its sunlight)
const genOn = (type, w) => { const mw = CFG.buildings[type].gen * (type === 'solar' ? w.power.sun : 1); return +mw.toFixed(mw < 0.5 ? 2 : 1); };
const shownCost = type => forWorld(CFG.buildings[type].cost, shownWorld());
// cost to put `type` on tile i: the ladder steps from whatever is there now, plus any track
function totalCost(type, plan, i = -1) {
  if (CFG.buildings[type].vehicle) return { ...costAt(type, i) };
  const have = i >= 0 && building[i] ? buildingAt(i).type : null;
  let cost = {};
  for (const t of ladderSteps(type, have) || [type]) cost = addCost(cost, costAt(t, i));
  return addCost(cost, plan && plan.extra);
}
function missingFor(cost, C = activeCountry()) {
  for (const [r, n] of Object.entries(cost)) if (!C || C.res[r] < n) return r;
  return null;
}
const empireCap = () => game.countries.reduce((a, c) => a + (c.alive && c.player === PID ? c.cap : 0), 0);
function placeBuilding(i, type) {
  const old = buildingAt(i);
  if (old) { old.type = type; building[i] = BLD_CODE[type]; return; }   // upgrade in place
  wallOff(i);                                      // (a new player's first city, on no one's wall)
  building[i] = BLD_CODE[type];
  game.buildings.push({ i, type });
  if (type === 'station') game.stations.push(i);
  if (type === 'port') game.ports.push(i);
}
// a new station's rail or port's sea route, as planned by linkPlan
function layLink(i, type, plan) {
  game.links.push({ kind: type === 'station' ? 'rail' : 'sea', a: i, b: plan.to, path: plan.path, t: 0, dir: 1 });
  if (plan.route) game.routes.splice(game.routes.indexOf(plan.route), 1);   // the way home is laid now
  floatText(i % W + 0.5, (i / W) | 0, plan.joined ? `Joined the ${type === 'station' ? 'rail line' : 'shipping lane'} to ${plan.homeName}${plan.spur ? ` (${plan.spur} tile${plan.spur === 1 ? '' : 's'} of ${type === 'station' ? 'new track' : 'water'} to it)` : ''}` : plan.route ? `${type === 'station' ? 'Rail along your truck\'s road' : 'Shipping lane along your boat\'s course'}: ${plan.tiles} tiles to ${plan.homeName}`
    : type === 'station' ? `Rail link: ${plan.tiles} tiles` : `Sea route: ${plan.tiles} tiles`, '#7bd389');
}
function tryBuild(i, type, to = -1) {               // (to: where a truck or boat goes)
  if (!isUnlocked(type)) return toast(lockedWhy(CFG.buildings[type]));
  const why = canBuild(i, type);
  if (why) return toast(why);
  const C = countryAt(i);                       // every building is paid for by the country it's built in
  const plan = planFor(i, type);
  const cost = totalCost(type, plan, i);
  if (missingFor(cost, C)) return askFor(C, cost, CFG.buildings[type].name, tileCenter(i));   // the rest of the empire ships it in
  if (CFG.buildings[type].vehicle) return launchVehicle(i, type, C, cost, to);
  const settlers = CFG.buildings[type].people || 0;   // a settlement is founded by people, who move in from your other cities
  if (freePeople(C) < settlers) return toast(`${C.short} needs ${settlers} free people to found a settlement`);
  for (const [r, n] of Object.entries(cost)) C.res[r] -= n;
  noteSpend(C, cost);
  const before = empireCap(), lone = !!CFG.buildings[type].on && !building[i] && !game.bldDirty && !!harvList;
  placeBuilding(i, type);
  if (type === 'dock') { depCache.clear(); depMem = 0; }   // (looks only: the rocks under its deck stop being drawn)
  if (settlers) {                                  // they leave their old homes and live here now
    const nb = buildingAt(i), from = allCities().filter(b => b !== nb && countryAt(b.i) === C);
    const had = from.reduce((a, b) => a + (b.pop || 0), 0);
    if (had > 0) for (const b of from) b.pop -= (b.pop || 0) * Math.min(1, settlers / had);
    nb.pop = settlers;
  }
  noteBuilt(type, i);
  popIn(i);
  if (plan && plan.path) layLink(i, type, plan);
  if (type === 'pad') padJoins(i);
  if (lone && !game.bldDirty) addCollector(game.buildings[game.buildings.length - 1]);
  recomputeBuildings((lone || !CFG.buildings[type].on) && !game.bldDirty);   // (a building that collects nothing leaves the collectors' tiles as they were)
  const gained = empireCap() - before;
  if (gained >= 1) floatText(i % W + 0.5, ((i / W) | 0) - 1, `+${Math.round(gained)} capacity in ${C.short}`, '#7bd389');
}

// ---------- what each collector is doing ----------
// A cabin, camp or rig's own share of its country's output: the tiles it works times the yield, slowed by too few
// people (cabins, camps) or too little power (rigs).
function outputOf(b) {
  if (!CFG.buildings[b.type].on || !b.work) return null;
  const c = owner[b.i] ? game.countries[countryOf[b.i]] : null, out = {};
  const k = !c ? 1 : POWERED(b.type) ? CFG.power.rigMult * satOf(b, c) : (c.staff ?? 1);
  for (const t of DEP_TYPES) if (b.work[t]) out[DEP_RES[t]] = b.work[t] * toolYield(c, t) * CFG.prodPerTile[t] * k * collectorYield(b);
  return out;
}
const isFull = (c, r) => !!(c && c.store && !(c.res[r] < c.store[r] - 0.01));   // no room left for any more of it
// how hard its crew is going, 0..1: 0 when there's nobody, no power, nothing to work, or nowhere left to put it
function effortOf(b) {
  if (!b.work || !tilesWorked(b.work)) return 0;
  if (!owner[b.i]) return 1;
  const c = game.countries[countryOf[b.i]], out = outputOf(b);
  if (!Object.keys(out).some(r => !isFull(c, r))) return 0;     // storage full: they down tools
  return POWERED(b.type) ? satOf(b, c) : (c.staff ?? 1);
}
