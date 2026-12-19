/*
 * AI players: computer players that run real countries by the same rules as you. They start as small as you do,
 * pay for everything with wood, stone and iron, and act only through the commands your taps send (applyCommand):
 * build, push, upgrade, launch a truck or boat and drive it, settle. Their goal is yours: grow fast enough to reach
 * iron, then turn iron into weapons.
 *
 * Each has a skill from 1 (a slow beginner) to 5 (quick and sharp): how often it decides, how hard it looks for the
 * best spot, how much it sends, and which tricks it knows (iron first, trucks and boats to far iron, rigs, weapons).
 *
 * Part of the world, like the nations: every screen runs them in the same order with the shared dice (simRand), so a
 * shared world stays in step. Their state lives in game.bots (saved and shared with the rest of game).
 * Added with addBot(skill) (the AI test world, arena.js, does this).
 */
const BOT = {
  // by skill 1..5
  think: [6, 4, 3, 2, 1.5],           // seconds between decisions
  look: [8, 16, 30, 50, 80],          // spots it tries when choosing where to build
  send: [25, 35, 45, 55, 60],         // send-% of free people on a push
  pushAt: [0.95, 0.9, 0.85, 0.75, 0.7],   // how full its cities must be before it pushes
  ironFirst: [0, 1, 1, 1, 1],         // heads for iron before anything else
  vehicles: [0, 0, 1, 1, 1],          // sends trucks and boats to iron it can't walk to
  arms: [0, 1, 1, 1, 1],              // turns iron into weapons
  upgrade: [0, 0, 1, 1, 1],           // rigs, power, city levels
  reach: 60,                          // how far past its border a push may aim
  names: ['Novice', 'Learner', 'Player', 'Veteran', 'Expert'],
};

// a new AI player in this world, at a free start of its own. Returns its player id, or -1. AI players don't take
// any of the 8 seats people join in (mp.js): theirs are player ids BOT_FIRST and up, BOT_MAX of them, each with a
// colour of its own (the golden angle round the colour wheel, so neighbours in the list never look alike).
const BOT_FIRST = 8, BOT_MAX = 32;
function botCol(k) {
  const h = (k * 137.508 + 20) % 360, s = 0.55, l = k % 2 ? 0.42 : 0.56;
  const f = n => { const q = (n + h / 30) % 12; return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(q - 3, 9 - q, 1)))); };
  return [f(0), f(8), f(4)];
}
function addBot(skill = 3, at) {
  skill = clamp(Math.round(skill), 1, 5);
  const used = new Set((game.players || []).map((p, k) => p ? k : -1));
  for (const c of game.countries) used.add(c.player);
  let pid = BOT_FIRST;
  while (used.has(pid) && pid < BOT_FIRST + BOT_MAX) pid++;
  if (pid >= BOT_FIRST + BOT_MAX) { asPlayer(SYS, () => toast(`This world has its ${BOT_MAX} AI players already`)); return -1; }
  const k = (game.bots || []).length + 1;
  const c = joinPlayer(pid, { name: `AI ${BOT.names[skill - 1]} ${k}`, col: botCol(pid - BOT_FIRST) }, at);
  if (!c) { if (game.players && game.players[pid] && !myCountries(pid).length) game.players[pid] = null; return -1; }
  (game.bots || (game.bots = [])).push({ pid, skill, next: game.time + simRand() * 2, firstIron: null, iron: 0, stats: {} });
  return pid;
}

// every step: steer their trucks and boats; every `think` seconds: decide
function botsStep(dt) {
  if (!game.bots || !game.bots.length) return;
  for (const B of game.bots) {
    if (!myCountries(B.pid).length) { B.out = B.out ?? game.time; continue; }
    botDrive(B);
    if (game.time < B.next) continue;
    B.next = game.time + BOT.think[B.skill - 1];
    botThink(B);
  }
}

// ---------- the brain ----------
function botThink(B) {
  const pid = B.pid, S = B.skill - 1, mine = myCountries(pid);
  const cmd = c => applyCommand(pid, { pct: BOT.send[S], ...c });
  const can = (i, type) => asPlayer(pid, () => !canBuild(i, type));
  const afford = (C, cost, keep = 0) => botAfford(C, cost, keep, S);
  const built = (C, type) => game.buildings.filter(b => b.type === type && countryAt(b.i) === C);
  const unlocked = t => isUnlocked(t, pid);
  // what its empire has coming in (per second)
  const rate = r => mine.reduce((a, C) => a + ((C.prod || {})[r] || 0), 0);
  const ironIn = rate('iron');
  if (ironIn > 0 && B.firstIron == null) { B.firstIron = game.time; aiNote(`${playerName(pid)} has its first iron at ${secs(game.time)}`, [mine[0].lx, mine[0].ly]); }
  B.iron += ironIn * BOT.think[S];

  // a push of its heading for someone else's land now (a nation grew that way since): call it back, as you would
  if (game.pushes.some(p => { const C = liveCountry(p.country); return C && C.player === pid && !p.done && foreignNear(C, p.tx, p.ty, pushBand(p.start)); }))
    applyCommand(pid, { t: 'halt' });
  // at war with a nation (skill 2+): ask it for a truce now and then, as you would. (It says yes when the war hurts
  // it, or it isn't winning: see nationAnswer.) A refusal makes it wait before asking again.
  if (S >= 1) for (const n of game.nations)
    if (n.alive && atWar(n, pid) && !((game.truceCool['p' + pid + '>n' + n.id] || 0) > game.time))
      applyCommand(pid, { t: 'truce', to: 'n' + n.id });
  for (const C of mine) {
    // 1) work every deposit it owns part of: a cabin on trees, a camp on rock (iron first)
    const order = deposits.map((d, k) => k).filter(k => deposits[k].type !== 'ice');
    if (BOT.ironFirst[S]) order.sort((a, b) => (deposits[b].type === 'iron') - (deposits[a].type === 'iron'));
    for (const k of order) {
      const d = deposits[k];
      const type = d.type === 'forest' ? 'cabin' : d.type === 'helium' ? null : 'camp';
      if (!type || !afford(C, CFG.buildings[type].cost)) continue;
      const r = d.type === 'forest' ? 'wood' : d.type;
      if ((C.res[r] || 0) >= storeOf(C, r) * 0.9) continue;      // its store of that is full: more would go to waste
      if (S >= 1 && r === 'wood' && ((C.prod || {}).wood || 0) >= 3 && ((C.prod || {}).stone || 0) <= 0) continue;   // (cabins cost stone: keep it for a camp)
      const free = d.tiles.filter(t => countryAt(t) === C && !isHarvested(t) && !building[t]);
      if (free.length < 3) continue;
      const mid = t => (t % W - d.cx) ** 2 + (((t / W) | 0) - d.cy) ** 2;
      const t = free.reduce((a, b) => (mid(a) <= mid(b) ? a : b));
      if (can(t, type)) { cmd({ t: 'build', i: t, type }); break; }   // (one a think: spend, then look again)
    }
    // 2) power and city levels (skill 3+): a burner when short, solar with iron to spare, raise the biggest city
    const mw = C.mw || { need: 0, max: 0 };
    if (BOT.upgrade[S]) {
      const dark = C.pw && C.pw.capPow > 0 && poweredShare(C) < 0.95;
      const towns = built(C, 'settlement');
      const big = towns.reduce((a, b) => (!a || settlementCap(b) > settlementCap(a) ? b : a), null);
      const step = big && upgradeStep(cityLevel(big));
      const forCity = step && C.people >= C.cap * 0.8 && mw.max - mw.need < step.add / CFG.settlement.perMW * 0.5;   // (a bigger city needs power)
      if (unlocked('burner') && ((mw.need > 0 && mw.need >= mw.max - 0.5) || dark || forCity) && built(C, 'burner').length < (dark ? 16 : 4) && afford(C, CFG.buildings.burner.cost, 20)) {
        const s = botSpot(C, pid, 'burner', BOT.look[S]); if (s >= 0) cmd({ t: 'build', i: s, type: 'burner' });
      }
      if (unlocked('solar') && mw.need > mw.max * 0.6 && built(C, 'solar').length < 2 + Math.floor(C.tiles / 1500) && afford(C, CFG.buildings.solar.cost, 40)) {
        const s = botSpot(C, pid, 'solar', BOT.look[S]); if (s >= 0) cmd({ t: 'build', i: s, type: 'solar' });
      }
      if (step && unlocked('burner') && (poweredShare(C) >= 0.95 || !C.pw.capPow) && mw.max - mw.need >= step.add / CFG.settlement.perMW * 0.5 && afford(C, step.cost, 20))
        cmd({ t: 'upgrade', i: big.i });
      if (unlocked('rig') && mw.max - mw.need >= 4 && afford(C, CFG.buildings.rig.cost, 30)) {
        const col = game.buildings.find(b => b.type === 'camp' && countryAt(b.i) === C && depositOf[b.i] >= 0 && deposits[depositOf[b.i]].type === 'iron')
          || game.buildings.find(b => b.type === 'camp' && countryAt(b.i) === C);
        if (col && can(col.i, 'rig')) cmd({ t: 'build', i: col.i, type: 'rig' });
      }
    }
    // 3) weapons, once iron comes in: a mortar and a gun turret on the side facing the nearest rival, then more
    if (BOT.arms[S] && ironIn > 0) {
      const want = ['turret', 'mortar', 'silo', 'airdef'].find(t => unlocked(t) && built(C, t).length < Math.min(4, 1 + Math.floor(C.tiles / 600)) && afford(C, CFG.buildings[t].cost, 50));
      if (want) { const s = botEdgeSpot(C, pid, want, BOT.look[S]); if (s >= 0) cmd({ t: 'build', i: s, type: want }); }
    }
    // 4) a new settlement wherever a good patch of its land has none in reach
    if (afford(C, CFG.buildings.settlement.cost) && freePeople(C) >= CFG.buildings.settlement.people + 10) {
      const s = botSettleSite(C, pid, BOT.look[S]);
      if (s >= 0) cmd({ t: 'build', i: s, type: 'settlement' });
    }
    // 5) grow: a push toward the best free deposit in reach (iron first), or just outward
    const starved = S >= 1 && (!((C.prod || {}).wood > 0) || !((C.prod || {}).stone > 0));
    if (freePeople(C) >= 30 && C.people >= Math.max(60, C.cap * (starved ? 0.5 : BOT.pushAt[S])) && !game.pushes.some(p => liveCountry(p.country) === C)) {
      const t = botPushTarget(C, B);
      if (t) cmd({ t: 'push', x: t.x, y: t.y });
    }
  }
  // 6) iron it can't walk to (skill 3+): a truck from a station, or a boat from a port, to the nearest free iron
  const basics = rate('wood') >= 2 && rate('stone') >= 1;
  if (BOT.vehicles[S] && ironIn <= 0 && basics && game.time > 120 && game.time - (B.walkIron ?? -1e9) > 60 && !B.trip && game.time - (B.voyageAt ?? -1e9) > 150 && !game.expeditions.some(e => e.player === pid && !e.done)) botVoyage(B, mine);
}

// what it can pay for. Until wood (or stone) comes in it keeps enough back for a woodcutter's cabin (or a miner's
// camp), or it could spend its last on everything else and never afford the one building that brings more in
function botAfford(C, cost, keep, S) {
  const flow = r => ((C.prod || {})[r] || 0) > 0;
  const hold = { wood: cost === CFG.buildings.cabin.cost || flow('wood') ? 0 : CFG.buildings.cabin.cost.wood + CFG.buildings.camp.cost.wood,
                 stone: cost === CFG.buildings.camp.cost || flow('stone') || S < 1 ? 0 : CFG.buildings.camp.cost.stone + CFG.buildings.cabin.cost.stone };
  return Object.entries(cost).every(([r, n]) => (C.res[r] || 0) - keep - (hold[r] || 0) >= n);
}

// the free iron (or other deposit) nearest this country, scored: iron counts double for a player who goes for it
function botPushTarget(C, B) {
  const S = B.skill - 1, rad = Math.sqrt(C.tiles / Math.PI);
  let best = null, bs = Infinity;
  for (const d of deposits) {
    if (d.type === 'ice' || d.type === 'helium' || !d.tiles.length) continue;
    const i = d.tiles[0];
    if (owner[i] || aiOf[i] || onMoon(i)) continue;
    const dd = Math.hypot(d.cx - C.lx, d.cy - C.ly);
    if (dd > rad + BOT.reach) continue;
    if (!landPath(C, d.cx, d.cy)) continue;
    if (d.type === 'iron') B.walkIron = game.time;   // (iron it can walk to: no need for a truck yet)
    const s = dd / botWant(B, d.type);
    if (s < bs) { bs = s; best = { x: Math.round(d.cx), y: Math.round(d.cy) }; }
  }
  if (best) return best;
  for (let k = 0; k < 16; k++) {                   // no deposit in reach: free land just past the border
    const a = simRand() * Math.PI * 2, x = Math.round(C.lx + Math.cos(a) * (rad + 12)), y = Math.round(C.ly + Math.sin(a) * (rad + 12));
    if (!inb(x, y)) continue;
    const i = idx(x, y);
    if (isLand(i) && !owner[i] && !aiOf[i] && landPath(C, x, y)) return { x, y };
  }
  return null;
}
// how much it wants more of a deposit type right now: what it has least coming in of, iron above all for a player
// who goes for it (and only once wood and stone come in at all)
function botWant(B, type) {
  const S = B.skill - 1, mine = myCountries(B.pid);
  const rate = r => mine.reduce((a, C) => a + ((C.prod || {})[r] || 0), 0);
  const r = type === 'forest' ? 'wood' : type;
  if (!['wood', 'stone', 'iron'].includes(r)) return 0.3;
  const have = rate(r), basics = rate('wood') > 0 && rate('stone') > 0;
  let w = have <= 0 ? 3 : have < 2 ? 1.5 : 0.6;
  if (r === 'iron') w = BOT.ironFirst[S] ? (basics ? 4 : 2) : w;
  else if (have <= 0 && S >= 1) w = 5;             // no stone (or wood) at all: nothing gets built without it
  return w;
}
// is the straight way from this country's centre to (x, y) over its own or free land? (a push can't cross the sea,
// and one through a neighbour's land takes it: an attack)
function landPath(C, x, y) {
  const n = Math.ceil(Math.hypot(x - C.lx, y - C.ly) / 2), rad = Math.sqrt(C.tiles / Math.PI), band = pushBand(freePeople(C) * 0.6);
  for (let k = 1; k <= n; k++) {
    const px = Math.floor(C.lx + (x - C.lx) * k / n), py = Math.floor(C.ly + (y - C.ly) * k / n);
    if (!inb(px, py) || biome[idx(px, py)] === OCEAN) return false;
    // (past its own border the front is as wide as the push's band)
    if ((k % 3 === 0 || k === n) && k * 2 >= rad - 4 && foreignNear(C, px, py, band)) return false;
  }
  return true;
}
// someone else's land within r tiles of (x, y)? A push's front is wide (its band: see stepPush), and pushing into a
// nation's land or a city's reach is an attack: war. (16 directions at four distances)
const pushBand = n => 4 + Math.sqrt(Math.max(0, n)) * 1.3 + 6;
function foreignNear(C, x, y, r) {
  for (const f of [0.25, 0.5, 0.75, 1]) for (let a = 0; a < 16; a++) {
    const px = Math.round(x + Math.cos(a * Math.PI / 8) * r * f), py = Math.round(y + Math.sin(a * Math.PI / 8) * r * f);
    if (!inb(px, py)) continue;
    const i = idx(px, py);
    if (aiOf[i] || (owner[i] && owner[i] !== C.player + 1)) return true;
  }
  return false;
}
// the best tile for a new settlement among `look` random tiles of its land that no city reaches yet
function botSettleSite(C, pid, look) {
  const [x0, y0, x1, y1] = C.box || [Math.floor(C.lx) - 10, Math.floor(C.ly) - 10, Math.floor(C.lx) + 10, Math.floor(C.ly) + 10];
  let best = -1, bg = 40;
  for (let k = 0; k < look; k++) {
    const x = x0 + ((simRand() * (x1 - x0 + 1)) | 0), y = y0 + ((simRand() * (y1 - y0 + 1)) | 0);
    if (!inb(x, y)) continue;
    const i = idx(x, y);
    if (countryAt(i) !== C || isServed(i) || building[i] || depositOf[i] >= 0) continue;
    const g = settlementGain(i).gain;
    if (g > bg && asPlayer(pid, () => !canBuild(i, 'settlement'))) { bg = g; best = i; }
  }
  return best;
}
// a free tile for a building, near the country's centre
function botSpot(C, pid, type, look) {
  const r = Math.sqrt(C.tiles / Math.PI) * 0.7;
  for (let k = 0; k < look; k++) {
    const a = simRand() * Math.PI * 2, d = simRand() * r;
    const x = Math.floor(C.lx + Math.cos(a) * d), y = Math.floor(C.ly + Math.sin(a) * d);
    if (!inb(x, y)) continue;
    const i = idx(x, y);
    if (countryAt(i) === C && !building[i] && depositOf[i] < 0 && asPlayer(pid, () => !canBuild(i, type))) return i;
  }
  return -1;
}
// a free tile for a weapon: on the side of the country that faces its nearest rival (a nation, or another player)
function botEdgeSpot(C, pid, type, look) {
  let fx = 0, fy = 0, fd = Infinity;
  for (const n of game.nations) if (n.alive && n.tiles) { const d = Math.hypot(n.lx - C.lx, n.ly - C.ly); if (d < fd) { fd = d; fx = n.lx; fy = n.ly; } }
  for (const o of game.countries) if (o.alive && o.tiles && o.player !== pid) { const d = Math.hypot(o.lx - C.lx, o.ly - C.ly); if (d < fd) { fd = d; fx = o.lx; fy = o.ly; } }
  if (fd === Infinity) return botSpot(C, pid, type, look);
  const r = Math.sqrt(C.tiles / Math.PI), ux = (fx - C.lx) / fd, uy = (fy - C.ly) / fd;
  for (let k = 0; k < look; k++) {
    const d = r * (0.3 + simRand() * 0.5), s = (simRand() - 0.5) * r * 0.8;
    const x = Math.floor(C.lx + ux * d - uy * s), y = Math.floor(C.ly + uy * d + ux * s);
    if (!inb(x, y)) continue;
    const i = idx(x, y);
    if (countryAt(i) === C && !building[i] && depositOf[i] < 0 && asPlayer(pid, () => !canBuild(i, type))) return i;
  }
  return botSpot(C, pid, type, look);
}

// ---------- trucks and boats ----------
// send a truck (over land) or a boat (over the sea) to the nearest free iron; build the station or port first
function botVoyage(B, mine) {
  const pid = B.pid, S = B.skill - 1;
  const C = mine.reduce((a, c) => (!a || c.people > a.people ? c : a), null);
  if (!C || freePeople(C) < 20) return;
  let best = null, bd = Infinity;
  for (const d of deposits) {
    if (d.type !== 'iron' || !d.tiles.length) continue;
    const i = d.tiles[0];
    if (owner[i] || aiOf[i] || onMoon(i)) continue;
    const dd = Math.hypot(d.cx - C.lx, d.cy - C.ly);
    if (dd < bd && dd < 160) { bd = dd; best = d; }
  }
  if (!best) return;
  const byLand = landPath(C, best.cx, best.cy), kind = byLand ? 'truck' : 'boat', depot = byLand ? 'station' : 'port';
  const afford = (cost, keep = 0) => botAfford(C, cost, keep, S);
  let home = game.buildings.find(b => b.type === depot && countryAt(b.i) === C);
  if (!home) {
    if (!afford(CFG.buildings[depot].cost, 20)) return;
    const s = depot === 'port' ? botCoast(C, pid) : botSpot(C, pid, depot, BOT.look[S]);
    if (s >= 0) applyCommand(pid, { t: 'build', i: s, type: depot });
    return;                                        // (launch next time)
  }
  if (!afford(CFG.buildings[kind].cost, 30)) return;
  const before = game.expeditions.length;
  applyCommand(pid, { t: 'build', i: home.i, type: kind, pct: 40 });
  const e = game.expeditions[game.expeditions.length - 1];
  if (game.expeditions.length > before && e.player === pid) {
    B.trip = { id: e.id, tx: best.cx, ty: best.cy, since: game.time, still: 0 }; B.voyageAt = game.time;
    aiNote(`${playerName(pid)} sends a ${kind} to iron ${Math.round(bd)} tiles away`, [best.cx, best.cy]);
  }
}
// a free coastal tile of its land for a port
function botCoast(C, pid) {
  const r = Math.ceil(Math.sqrt(C.tiles / Math.PI)) + 3, x0 = Math.floor(C.lx), y0 = Math.floor(C.ly);
  let best = -1, bd = Infinity;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = x0 + dx, y = y0 + dy;
    if (!inb(x, y)) continue;
    const i = idx(x, y), d = dx * dx + dy * dy;
    if (d < bd && countryAt(i) === C && !building[i] && depositOf[i] < 0 && isCoastal(i) && asPlayer(pid, () => !canBuild(i, 'port'))) { bd = d; best = i; }
  }
  return best;
}
// drive its vehicle: turn toward the target and go; settle on arrival, or wherever it gets stuck
function botDrive(B) {
  const T = B.trip;
  if (!T) return;
  const e = game.expeditions.find(x => x.id === T.id && !x.done);
  if (!e) { B.trip = null; return; }
  const dx = T.tx - e.x, dy = T.ty - e.y, d = Math.hypot(dx, dy);
  const reach = e.kind === 'boat' ? CFG.drive.landReach : 1.5;
  const sp = Math.hypot(e.vx || 0, e.vy || 0);
  T.still = sp < 0.2 ? T.still + 1 / CFG.tickHz : 0;
  const nearLand = e.kind === 'boat' && d < 25 && settleSite(e);
  // stuck on a coast or a mountain far from the iron: back off and go round it, a few times, before giving up there
  if (T.still > 3 && d > 30 && (T.tries || 0) < 5) { T.tries = (T.tries || 0) + 1; T.round = { until: game.time + 5, side: T.tries % 2 ? 1 : -1 }; T.still = 0; }
  if (d <= reach || nearLand || T.still > 3 || game.time - T.since > 300) {
    applyCommand(B.pid, { t: 'settle', id: e.id });
    if (!e.done) { T.still = 0; T.since = game.time - 200; }   // (nowhere to settle here: drive on a little)
    else B.trip = null;
    return;
  }
  let turn = Math.atan2(dy, dx) + (T.round && game.time < T.round.until ? T.round.side * 1.4 : 0) - e.a;
  turn = ((turn + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  let k = Math.abs(turn) < 1.2 ? IN.up : 0;
  if (turn > 0.08) k |= IN.right; else if (turn < -0.08) k |= IN.left;
  applyCommand(B.pid, { t: 'steer', v: 'e', id: e.id, k });
}

// ---------- how well it's doing (screen-only: for the AI test world's meters) ----------
function botStats(B) {
  const mine = myCountries(B.pid), sum = f => mine.reduce((a, C) => a + f(C), 0);
  let arms = 0, cities = 0;
  for (const b of game.buildings) {
    const C = countryAt(b.i);
    if (!C || C.player !== B.pid) continue;
    if (b.type === 'settlement') cities++; else if (isMilitary(b)) arms++;
  }
  return { pid: B.pid, name: playerName(B.pid), skill: B.skill, alive: mine.length > 0, people: Math.round(sum(C => C.people)),
    tiles: sum(C => C.tiles), countries: mine.length, cities, arms, iron: Math.round(sum(C => C.res.iron || 0)),
    ironRate: +sum(C => (C.prod || {}).iron || 0).toFixed(1), ironMined: Math.round(B.iron), firstIron: B.firstIron,
    wood: Math.round(sum(C => C.res.wood || 0)), stone: Math.round(sum(C => C.res.stone || 0)) };
}
