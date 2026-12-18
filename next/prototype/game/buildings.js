'use strict';
// ======================================================================
// buildings
// ======================================================================
function isCoastal(i) {
  const x = i % W, y = (i / W) | 0;
  for (const [dx, dy] of DIRS4) {
    const nx = x + dx, ny = y + dy;
    if (inb(nx, ny) && biome[idx(nx, ny)] === OCEAN) return true;
  }
  return false;
}
function canBuild(i, type) {
  if (!isLand(i)) return biome[i] === OCEAN ? "Can't build on water" : biome[i] === WALL ? "Can't build on the ice wall" : "That's outer space";
  if (!isMine(i)) return 'Must be inside your territory';
  const want = CFG.buildings[type].vehicle;
  if (want) return building[i] === BLD_CODE[want] ? null
    : `Click one of your ${want}s: a ${CFG.buildings[type].name.toLowerCase()} rolls out from there`;
  if (type === 'drill' && biome[i] !== ICE && !(depositOf[i] >= 0 && deposits[depositOf[i]].type === 'ice')) return 'Ice drills only work on ice: settle a polar ice cap first';
  if (type === 'settlement') {
    if (building[i] === BLD_CODE.settlement) return `That's already a city: ${say('click', 'tap')} it to upgrade it`;
    const near = crowdingCity(i);
    if (near) return `Too close to ${aiOf[near.i] ? nationAt(near.i).short + "'s" : 'your'} ${cityName(near).toLowerCase()}: cities need ${CFG.settlement.spacing} tiles between them`;
  }
  const def = CFG.buildings[type];
  // The Moon has no camps or cabins: mining there starts with rigs, built straight on the rock
  if (onMoon(i) && (type === 'cabin' || type === 'camp')) return 'No camps on the Moon: build a mining rig on the rock';
  if (onMoon(i) && type === 'burner') return 'No wood burners on the Moon: no trees, and no air to burn it in. Use solar or nuclear';
  if (type === 'rig' && !onMoon(i) && building[i]) {   // on a camp: upgrade it
    const have = buildingAt(i).type;
    if (have === 'rig') return 'Already a mining rig';
    if (have === 'cabin') return "Mining rigs mine rock, not trees: a logger's cabin can't become one";
    if (have !== 'camp') return 'Something is already built here';
  } else if (def.on || type === 'rig') {
    // collectors go on the deposit itself: a cabin in the forest, a camp (or a Moon rig) on the rock. They still work all within reach.
    if (building[i]) return 'Something is already built here';
    if (depositOf[i] < 0 || !(def.on || rigOn(i)).includes(deposits[depositOf[i]].type))
      return type === 'cabin' ? "Logger's cabins go in a forest: put it on the trees" : type === 'extractor' ? 'Helium-3 extractors go on the glittering helium-3 dust (on the Moon)'
        : type === 'rig' && !onMoon(i) ? "Mining rigs go on stone, iron or uranium, or on a miner's camp to upgrade it" : `${def.name}s go on stone, iron or uranium: put it on the rock`;
    // and not inside the reach of another one of yours (or a rig, which works everything): each works its own patch
    const R = CFG.collectorReach, x = i % W, y = (i / W) | 0;
    const near = game.buildings.find(b => (b.type === type || b.type === 'rig') && owner[b.i] === owner[i]
      && (b.i % W - x) ** 2 + (((b.i / W) | 0) - y) ** 2 <= R * R);
    if (near) return `Too close to your ${CFG.buildings[near.type].name.toLowerCase()}: it already works the ${type === 'cabin' ? 'trees' : 'rock'} within ${R} tiles of it`;
  } else if (depositOf[i] >= 0 && !(type === 'drill' && deposits[depositOf[i]].type === 'ice')) return "Can't build on a resource deposit";
  if (building[i]) {
    const have = buildingAt(i).type, steps = ladderSteps(type, have);
    if (!steps) return 'Something is already built here';
    if (!steps.length) return `This is already a ${CFG.buildings[have].name.toLowerCase()}`;
  }
  if (type === 'dock') {                          // the Moon only, on open ground (the warship lies across it), with fusion
    if (!onMoon(i)) return 'Star docks only go on the Moon';
    const x = i % W, y = (i / W) | 0, D = DOCK_SPAN;
    const near = game.buildings.find(b => Math.abs(b.i % W - x) <= D.w && Math.abs(((b.i / W) | 0) - y) <= D.h);
    if (near) return `Needs open ground: the warship lies across the dock, so nothing else can stand in the ${2 * D.w + 1} x ${2 * D.h + 1} tiles round it`;
    for (let dy = -D.h; dy <= D.h; dy++) for (let dx = -D.w; dx <= D.w; dx++)
      if (!inb(x + dx, y + dy) || owner[idx(x + dx, y + dy)] !== owner[i]) return `Needs a clear patch of your own land ${2 * D.w + 1} tiles across and ${2 * D.h + 1} deep: grow your Moon land first`;
    if (!game.buildings.some(b => b.type === 'fusion' && owner[b.i] === owner[i])) return 'Build a fusion plant first: a star dock runs on fusion';
  }
  if (type === 'port' && !isCoastal(i)) return 'Ports must be on the coast';
  if (def.coast && !isCoastal(i) && !onMoon(i)) return `${def.name}s must be on the coast: sea water cools them`;
  return null;
}
function planFor(i, type) {
  return (type === 'station' || type === 'port') && !canBuild(i, type) ? linkPlan(i, type) : null;
}
// the price of one `type` on tile i: on the Moon a building with a moonCost has its own recipe
const costAt = (type, i) => { const d = CFG.buildings[type]; return i >= 0 && onMoon(i) && d.moonCost || d.cost; };
// the prices the build bar and menu show (looks only, never the sim): the Moon's while you point at the Moon; with no
// tile under the pointer, the Moon's when the country you're running is up there
function pricesOnMoon() {
  const t = mouse.in ? hoverTile() : null;
  if (t) return onMoon(t.i);
  return moonCountry(activeCountry());
}
// a weapon's price per shot fired from tile i (the Moon has its own for some: no wood up there)
const shotCost = (Wp, i) => i >= 0 && onMoon(i) && Wp.moonCost || Wp.cost;
// is this country on the Moon? (a country is all on one world)
const moonCountry = C => !!C && C.tiles > 0 && C.box[1] >= MOON_Y0;
const shownCost = type => { const d = CFG.buildings[type]; return pricesOnMoon() && d.moonCost || d.cost; };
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
  building[i] = BLD_CODE[type];
  game.buildings.push({ i, type });
  if (type === 'station') game.stations.push(i);
  if (type === 'port') game.ports.push(i);
}
// a new station's rail or port's sea route, as planned by linkPlan
function layLink(i, type, plan) {
  game.links.push({ kind: type === 'station' ? 'rail' : 'sea', a: i, b: plan.to, path: plan.path, t: 0, dir: 1 });
  if (plan.route) game.routes.splice(game.routes.indexOf(plan.route), 1);   // the way home is laid now
  floatText(i % W + 0.5, (i / W) | 0, plan.route ? `${type === 'station' ? 'Rail along your truck\'s road' : 'Shipping lane along your boat\'s course'}: ${plan.tiles} tiles to ${plan.homeName}`
    : type === 'station' ? `Rail link: ${plan.tiles} tiles` : `Sea route: ${plan.tiles} tiles`, '#7bd389');
}
function tryBuild(i, type) {
  if (!isUnlocked(type)) return toast(lockedWhy(CFG.buildings[type]));
  const why = canBuild(i, type);
  if (why) return toast(why);
  const C = countryAt(i);                       // every building is paid for by the country it's built in
  const plan = planFor(i, type);
  const cost = totalCost(type, plan, i);
  if (missingFor(cost, C)) return askFor(C, cost, CFG.buildings[type].name, tileCenter(i));   // the rest of the empire ships it in
  if (CFG.buildings[type].vehicle) return launchVehicle(i, type, C, cost);
  const settlers = CFG.buildings[type].people || 0;   // a settlement is founded by people, who move in from your other cities
  if (freePeople(C) < settlers) return toast(`${C.short} needs ${settlers} free people to found a settlement`);
  for (const [r, n] of Object.entries(cost)) C.res[r] -= n;
  noteSpend(C, cost);
  const before = empireCap();
  placeBuilding(i, type);
  if (type === 'dock') { depCache.clear(); depMem = 0; }   // (looks only: the rocks under its deck stop being drawn)
  if (settlers) {                                  // they leave their old homes and live here now
    const nb = buildingAt(i), from = allCities().filter(b => b !== nb && countryAt(b.i) === C);
    const had = from.reduce((a, b) => a + (b.pop || 0), 0);
    if (had > 0) for (const b of from) b.pop -= (b.pop || 0) * Math.min(1, settlers / had);
    nb.pop = settlers;
  }
  noteBuilt(type);
  popIn(i);
  if (plan && plan.path) layLink(i, type, plan);
  recomputeBuildings();
  const gained = empireCap() - before;
  if (gained >= 1) floatText(i % W + 0.5, ((i / W) | 0) - 1, `+${Math.round(gained)} capacity in ${C.short}`, '#7bd389');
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
  else if (aiOf[b]) plan.why = `That shore belongs to ${nationAt(b).full}`;
  else if (tiles.every(t => bridgeAt[t])) plan.why = 'There is already a bridge here';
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
const landGroup = i => { let k = landmass[i]; while (landRoot.has(k)) k = landRoot.get(k); return k; };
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
    return toast(say('Now click the land across the water. Right-click to start somewhere else.', 'Now tap the land across the water'));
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
  const free = !owner[p.b], other = countryAt(p.b);
  if (free) claim(p.b, C.id);                      // a bridge to free land claims the tile it lands on
  game.netDirty = true;                            // joins the land on both ends into one country
  const [fx, fy] = tileCenter(p.b);
  floatText(fx, fy - 1, `Bridge: ${p.len} tiles${free ? ` · new land for ${C.short}` : other && other !== C ? ` · joins ${other.short}` : ''}`, '#7bd389');
  return br;
}

