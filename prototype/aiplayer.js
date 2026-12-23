/*
 * AI players: computer players that run real countries by the same rules as you. They start as small as you do,
 * pay for everything with wood, stone and iron, and act only through the commands your taps send (applyCommand):
 * build, push, upgrade, launch a truck or boat and drive it, settle. Their goal is yours: grow fast enough to reach
 * iron, then turn iron into weapons.
 *
 * Each has a skill from 1 (a slow beginner) to 5 (quick and sharp): how often it decides, how hard it looks for the
 * best spot, how much it sends, and which tricks it knows (iron first, trucks and boats to far iron, rigs, weapons).
 *
 * How they expand, look for stone and iron, pick fights and make peace follows how the game's owner plays (from the
 * recording of a game of theirs, recorder.js): push early and often, while the cities are about half full.
 *
 * Part of the world: every screen runs them in the same order with the shared dice (simRand), so a
 * shared world stays in step. Their state lives in game.bots (saved and shared with the rest of game).
 * Added with addBot(skill) (the AI test world, arena.js, does this).
 */
const BOT = {
  // by skill 1..5
  think: [6, 4, 3, 2, 1.5],           // seconds between decisions
  look: [8, 16, 30, 50, 80],          // spots it tries when choosing where to build
  send: [25, 35, 45, 45, 45],         // send-% of free people on a push
  pushAt: [0.75, 0.6, 0.5, 0.45, 0.4],    // how full its cities must be before it pushes (people grow back fastest at half full)
  ironWant: [0.6, 1.5, 2.5, 3.5, 4],  // how much it wants iron, once wood and stone come in (another deposit: about 0.6 to 3.5)
  vehicles: [0, 1, 1, 1, 1],          // sends trucks and boats to stone, iron or wood it can't walk to
  arms: [0, 1, 1, 1, 1],              // turns iron into weapons
  upgrade: [0, 0, 1, 1, 1],           // rigs and power
  cityTop: [12, 14, 16, 16, 16],       // the highest level it raises a city to (12 Megalopolis, 14 Gigalopolis, 16 Ecumenopolis)
  burnWood: 0.6,                      // the share of its wood its charcoal plants may burn while it has a city to raise (every upgrade takes wood)
  woodGrow: 0.85,                     // ...and while its best city waits only for power
  cityLand: 2000,                     // tiles of its land per city it wants (more cities than that only when they pay)
  reach: 60,                          // how far past its border a push may aim
  names: ['Novice', 'Learner', 'Player', 'Veteran', 'Expert'],
};

// a new AI player in this world, at a free start of its own. Returns its player id, or -1. AI players don't take
// any of the 8 seats people join in (mp.js): theirs are player ids BOT_FIRST and up, BOT_MAX of them, each with a
// colour of its own (botCol).
const BOT_FIRST = 8, BOT_MAX = 100;
// Their colours, best first: picked by tools/player-colors.js to be easy to tell apart, on the map too, and unlike any of
// the 8 people's colours (PLAYER_COL), whether or not someone sits in that seat.
const BOT_COL = (
  '161616 000070 511f3c 5f5211 1f5151 c2c6f4 700000 003870 1400eb b1ff14 f4c2d3 990073 1e5f11 5a358d 8fc7ff 824417 f3b8ff ' +
  '990033 51301f 357e8d 996600 341f51 00704b d59096 464646 234cc7 00b0eb c72368 547000 ffff14 baa0ee a5341d 9100c2 14ff28 ' +
  '8fa1ff 005470 8fffec 5f1124 5f115f 8fe3ff aa6d41 5e3dff c200a1 eb4e00 178217 e38fff 8d355a ff988f 002699 eea0cd ff1476 ' +
  'e1cbeb 6f302a 6755be 4d0099 358d77 007399 72b4ca 6666ff ff8fab ff14ff ff6e3d 3c511f aa417e c25100 85358d 0091c2 c20030 ' +
  '007070 ca7288 ff668c 14ffff 111e5f 9090d5 99001a 7272ca 35528d 700041 be5578 269900 aa5b41 66a6ff 706700 3dcfff ffb8b8 ' +
  '009966 702500 cbaee0 aa4152 9d14ff eb0089 c990d5 1f5130 1f3c51 353d8d 009ceb eb1400 ff8fe3 6f4d2a ff66ff')
  .split(' ').map(h => [0, 2, 4].map(k => parseInt(h.slice(k, k + 2), 16)));
// how different two colours look, near enough to choose by (whole numbers only, so every screen of a shared world agrees)
function colApart(a, b) {
  const r = (a[0] + b[0]) >> 1, x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2];
  return (((512 + r) * x * x) >> 8) + 4 * y * y + (((767 - r) * z * z) >> 8);
}
// The colour for computer player pid, whose first country is C: one nobody has, as unlike its nearest neighbours' as can be.
// (Only the first few more than the world's number of them are in play: further down the list they look more alike.)
function botCol(pid, C) {
  const has = new Set((game.players || []).filter((p, k) => p && k !== pid).map(p => String(p.col)));
  const near = game.countries.filter(c => c.alive && c.tiles && c.player !== pid)
    .map(c => ({ c, d: (c.lx - C.lx) ** 2 + (c.ly - C.ly) ** 2 })).sort((a, b) => a.d - b.d || a.c.id - b.c.id).slice(0, 6).map(q => playerCol(q.c.player));
  const free = BOT_COL.filter(c => !has.has(String(c))), n = Math.max(1, Math.max(aiRule('count'), (game.bots || []).length + 1) + 8 - (BOT_COL.length - free.length));
  let best = free[0] || BOT_COL[pid % BOT_COL.length], bd = -1;
  for (const c of free.slice(0, n)) {
    const d = near.length ? Math.min(...near.map(q => colApart(c, q))) : 0;
    if (d > bd) { bd = d; best = c; }
  }
  return best;
}
function addBot(skill = 3, at, quiet) {
  skill = clamp(Math.round(skill), 1, 5);
  const used = new Set((game.players || []).map((p, k) => p ? k : -1));
  for (const c of game.countries) used.add(c.player);
  let pid = BOT_FIRST;
  while (used.has(pid) && pid < BOT_FIRST + BOT_MAX) pid++;
  if (pid >= BOT_FIRST + BOT_MAX) { asPlayer(SYS, () => toast(`This world has its ${BOT_MAX} AI players already`)); return -1; }
  const k = (game.bots || []).length + 1;
  const c = joinPlayer(pid, { name: `AI ${BOT.names[skill - 1]} ${k}`, col: BOT_COL[(pid - BOT_FIRST) % BOT_COL.length], quiet }, at);
  if (!c) { if (game.players && game.players[pid] && !myCountries(pid).length) game.players[pid] = null; return -1; }
  game.players[pid].col = botCol(pid, c).slice();   // (now that its place is known: unlike its neighbours')
  for (let y = c.box[1]; y <= c.box[3]; y++) for (let x = c.box[0]; x <= c.box[2]; x++) if (owner[idx(x, y)] === pid + 1) paintTerr(idx(x, y), true);
  (game.bots || (game.bots = [])).push({ pid, skill, born: game.time, next: game.time + simRand() * 2, firstIron: null, iron: 0, stats: {} });
  return pid;
}

// ---------- a new world's AI players ----------
// A new world starts with its AI players (the world's setting 'ai': 50 unless the owner's panel or the link's &ai=N says
// otherwise) scattered over the map. Their spots and skills come from the world's seed. They start on grass
// with room round them, on a big landmass (a small island only if nothing else is left), as far from each other as
// they'll fit, and further still from where people start. Their skills: the setting 'aiskill', one skill for all
// or a mix of skills by default.
// (CROWD is the number the spacing and the thinking pace are tuned for: with more AI players than that, they start
// closer together and each thinks less often. It stays 20 whatever the default is: every screen must use the same one)
const CROWD = 20;
const BOT_MIX = [1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 5, 5];   // 'Mix': the default balance of skills
// What AI players may do, as this world's settings say (world-settings.js). Every rule about them asks here.
function aiRule(what) {
  switch (what) {
    case 'count': return worldSetting('ai');                               // how many a new world gets (0 to BOT_MAX)
    case 'mix': { const k = worldSetting('aiskill'); return k ? [k] : BOT_MIX; }   // the skills a new world's are drawn from
    case 'turrets': return !!worldSetting('aiturret');                    // whether they build gun turrets (turrets are for people: no)
    case 'aggro': return AGGRO[worldSetting('aiaggro')] || AGGRO[3];       // how they treat people in war (see AGGRO)
  }
}
function spawnWorldBots(N = aiRule('count')) {
  if (N <= 0) return 0;
  const r = mulberry32(Math.floor(hash2(SEED, 20, 4242) * 4294967296));
  const Rb = CFG.startRadius + 3, size = new Map();
  for (let i = 0; i < W * DISK_H; i++) if (landmass[i] >= 0) size.set(landmass[i], (size.get(landmass[i]) || 0) + 1);
  const big = Math.max(1, ...size.values());
  const free = (x, y) => {
    if (x < Rb || y < Rb || x >= W - Rb || y >= DISK_H - Rb || biome[idx(x, y)] !== GRASS) return false;
    for (let dy = -Rb; dy <= Rb; dy++) for (let dx = -Rb; dx <= Rb; dx++)
      if (dx * dx + dy * dy <= Rb * Rb) { const i = idx(x + dx, y + dy); if (owner[i]) return false; }
    return true;
  };
  const taken = game.countries.filter(c => c.alive && c.tiles).map(c => ({ x: c.lx, y: c.ly, person: true }));
  const spots = [];
  let gap = DISK.R * 0.4 * Math.sqrt(CROWD / Math.max(CROWD, N));   // (more of them: closer together)
  for (let round = 0; spots.length < N && round < 10; round++, gap *= 0.85) {
    for (let t = 0; t < 3000 && spots.length < N; t++) {
      const a = r() * Math.PI * 2, rr = Math.sqrt(r());
      const x = Math.round(DISK.cx + Math.cos(a) * rr * DISK.R * 0.92), y = Math.round(DISK.cy + Math.sin(a) * rr * DISK.R * 0.92);
      if (!free(x, y)) continue;
      if (round < 6 && size.get(landmass[idx(x, y)]) < big * 0.15) continue;   // (no small islands while there's room)
      if (taken.some(q => Math.hypot(q.x - x, q.y - y) < (q.person ? gap * 1.3 : gap))) continue;
      spots.push({ x, y }); taken.push({ x, y });
    }
  }
  const mix = [];                                  // (the same mix again for every 20)
  const MIX = aiRule('mix');
  while (mix.length < N) mix.push(...MIX);
  for (let k = mix.length - 1; k > 0; k--) { const j = (r() * (k + 1)) | 0; [mix[k], mix[j]] = [mix[j], mix[k]]; }
  let n = 0;
  spots.forEach((s, k) => { if (addBot(mix[k % mix.length], s, true) >= 0) n++; });
  return n;
}

// Shared by every AI player's think in a step: each country's buildings by type, in the order game.buildings holds
// them (one pass over the buildings, instead of one per question per country per think). Dropped at the start of a
// step and after any command of theirs, since a command may build.
let botIdx = null;
function botBuilt(C, type) {
  if (!botIdx) {
    botIdx = new Map();
    for (const b of game.buildings) {
      const c = countryAt(b.i);
      if (!c) continue;
      let m = botIdx.get(c);
      if (!m) botIdx.set(c, m = {});
      (m[b.type] || (m[b.type] = [])).push(b);
    }
  }
  const m = botIdx.get(C);
  return (m && m[type]) || [];
}
// ...and the collectors (cabins, camps, rigs) on each deposit, kept and dropped the same way
let botDeps = null;
function botWorks(k) {
  if (!botDeps) {
    botDeps = new Map();
    for (const b of game.buildings) if (b.type === 'cabin' || b.type === 'camp' || b.type === 'rig') {
      const d = depositOf[b.i], L = botDeps.get(d);
      if (L) L.push(b); else botDeps.set(d, [b]);
    }
  }
  return botDeps.get(k) || [];
}
function botCmd(pid, c) { botIdx = botCities = botDeps = null; const r = applyCommand(pid, c); botIdx = botCities = botDeps = null; return r; }
// is a city (or ruins) too close to tile i for a new one (as canBuild says: crowdingCity)? From the cities filed by
// 32x32 block, so trying a hundred spots doesn't walk every building a hundred times
let botCities = null;
function botCrowded(i) {
  if (!botCities) {
    botCities = new Map();
    for (const b of game.buildings) if (b.type === 'settlement' || b.type === 'ruin') {
      const k = (((b.i / W) | 0) >> 5) * 4096 + ((b.i % W) >> 5);
      let L = botCities.get(k);
      if (!L) botCities.set(k, L = []);
      L.push(b.i);
    }
  }
  const x = i % W, y = (i / W) | 0, R = CFG.settlement.spacing, R2 = R * R;
  for (let by = (y - R) >> 5; by <= (y + R) >> 5; by++) for (let bx = (x - R) >> 5; bx <= (x + R) >> 5; bx++) {
    const L = botCities.get(by * 4096 + bx);
    if (L) for (const j of L) if (j !== i && onOneWorld(j, i) && (j % W - x) ** 2 + (((j / W) | 0) - y) ** 2 < R2) return true;
  }
  return false;
}

// every step: steer their trucks and boats; every `think` seconds: decide
function botsStep(dt) {
  if (!game.bots || !game.bots.length) return;
  botIdx = botCities = botDeps = null;
  if (botMood() !== 'peaceful') for (let k = 0; k < (game.players || []).length; k++) {
    const P = game.players[k];
    if (P?.conquests?.length >= 2 && game.time >= P.coalitionAt) botCoalition(k, P);
  }
  // (more than CROWD (20) alive: each thinks a little less often, up to half as often at 80 and more, so a world of a
  // hundred costs about what forty would. Their trucks and boats still steer every step)
  let live = 0;
  for (const B of game.bots) if (B.out == null) live++;
  const slow = live > CROWD ? Math.min(2, Math.sqrt(live / CROWD)) : 1;
  for (const B of game.bots) {
    if (!myCountries(B.pid).length) { B.out = B.out ?? game.time; continue; }
    botDrive(B);
    if (game.time < B.next) continue;
    B.gap = BOT.think[B.skill - 1] * slow;
    B.next = game.time + B.gap;
    botThink(B);
  }
}

// ---------- the brain ----------
function botThink(B) {
  const pid = B.pid, S = B.skill - 1, mine = myCountries(pid);
  const cmd = c => botCmd(pid, { pct: BOT.send[S], ...c });
  const can = (i, type) => asPlayer(pid, () => !canBuild(i, type));
  const afford = (C, cost, keep = 0) => botAfford(C, cost, keep, S);
  const built = botBuilt;
  const unlocked = t => isUnlocked(t, pid);
  // what its empire has coming in (per second)
  const rate = r => mine.reduce((a, C) => a + ((C.prod || {})[r] || 0), 0);
  const ironIn = rate('iron');
  if (ironIn > 0 && B.firstIron == null) { B.firstIron = game.time; aiNote(`${playerName(pid)} has its first iron at ${secs(game.time)}`, [mine[0].lx, mine[0].ly]); }
  B.iron += ironIn * (B.gap || BOT.think[S]);

  // war and peace: truces asked and answered, a war it warned of, a push at a foe (see botWar)
  const foes = botWar(B, mine);
  // (a push into free land stops at anyone's border by itself: startPush's `calm`. One at a foe is checked in botWar)
  const rich = mine.reduce((a, C) => (!a || (C.res.stone || 0) + (C.res.wood || 0) > (a.res.stone || 0) + (a.res.wood || 0) ? C : a), null);
  // (while a colony has nothing to work with yet, home saves up: it ships only what it has above its own reserve, floorOf)
  const idleCol = mine.some(C => C !== rich && botLinked(C) && !((C.prod || {}).stone > 0 || (C.prod || {}).iron > 0)), save = idleCol ? CFG.supply.base.stone + 100 : 0;
  for (const C of mine) {
    // (a colony has its own country's supply line: it needn't save up for its first cabin, and what it's short of for a
    // camp or a cabin it orders from home, as you would by tapping the spot)
    const colony = C !== rich && botLinked(C);
    const canWork = cost => colony ? botHas(C, cost) || (!C.orders && botHas(rich, cost)) : afford(C, cost);
    // Save for housing before buying redundant mines, particularly before rigs and walls unlock.
    const homeReserve = !colony && C.cap < 1000 && (C.prod?.stone || 0) >= 1.5;
    // 1) work every deposit it owns part of: a cabin on trees, a camp on rock (iron first)
    const order = [];                              // (only those that could lie in this country)
    for (let k = 0; k < deposits.length; k++) if (deposits[k].type !== 'ice' && deposits[k].type !== 'helium' && botMeets(deposits[k], C)) order.push(k);
    if (S >= 1) order.sort((a, b) => (deposits[b].type === 'iron') - (deposits[a].type === 'iron'));
    for (const k of order) {
      const d = deposits[k];
      const type = d.type === 'forest' ? 'cabin' : 'camp';
      if (!canWork(CFG.buildings[type].cost.base)) continue;
      const r = d.type === 'forest' ? 'wood' : d.type;
      if (homeReserve && (C.prod?.[r] || 0) >= (r === 'stone' ? 3 : 1.5)
          && !botHas(C, CFG.buildings[type].cost.base, 140)) continue;
      if ((C.res[r] || 0) >= storeOf(C, r) * 0.9) continue;      // its store of that is full: more would go to waste
      if (S >= 1 && !colony && r === 'wood' && ((C.prod || {}).wood || 0) >= 3 && ((C.prod || {}).stone || 0) <= 0) continue;   // (cabins cost stone: keep it for a camp)
      // (a spot well away from every collector already on this deposit: the harvest map only catches up with a new
      // one after it's built, so without this the next thinks piled cabins up side by side on the same trees)
      const near = botWorks(k), gap = (CFG.collectorReach * 1.75) ** 2;
      const free = d.tiles.filter(t => !building[t] && !wallAt[t] && !isHarvested(t) && countryAt(t) === C
        && near.every(b => (t % W - b.i % W) ** 2 + (((t / W) | 0) - ((b.i / W) | 0)) ** 2 > gap));
      if (free.length < 3) continue;
      const mid = t => (t % W - d.cx) ** 2 + (((t / W) | 0) - d.cy) ** 2;
      const t = free.reduce((a, b) => (mid(a) <= mid(b) ? a : b));
      if (can(t, type)) { cmd({ t: 'build', i: t, type }); break; }   // (one a think: spend, then look again)
    }
    // its best city that can go up a level at a price that is `ok`: the highest level, then the most people
    // (`dark`: whether or not there is the power for it, see levelPower)
    const towns = built(C, 'settlement'), top = Math.min(BOT.cityTop[S], topLevelAt(towns.length ? towns[0].i : -1));
    const comes = cost => Object.keys(cost).every(r => (C.res[r] || 0) >= cost[r] || (C.prod || {})[r] > 0);   // (none of it coming in: it would wait for ever)
    const best = (ok, dark) => {
      let up = null;
      for (const b of towns) {
        const lvl = cityLevel(b), step = lvl < top && upgradeStep(lvl, b.i);
        if (!step || step.lock || (step.power && !dark) || !comes(step.cost) || !ok(step.cost)) continue;
        if (!up || lvl > up.lvl || (lvl === up.lvl && ((b.pop || 0) > (up.b.pop || 0) || ((b.pop || 0) === (up.b.pop || 0) && b.i < up.b.i)))) up = { b, step, lvl };
      }
      return up;
    };
    // Fortify the largest cities first. Repair damaged housing before spending on new homes.
    if (towns.length && unlocked('wall')) botFortify(B, C, towns, foes.size > 0, save);
    // Pause the growth subsidy while saving for the first ring. Keep producing and fighting,
    // but delay discretionary purchases until the city can afford its defenses.
    const targetStone = save + CFG.growthSupplies.reserve + 16 * CFG.wall.stone;
    const bank = !!(towns.length && unlocked('wall') && !foes.size && C.prod?.stone > 0
      && !towns.some(b => B.forts?.[b.i]?.radius) && C.res.stone < targetStone && targetStone <= storeOf(C, 'stone'));
    if (towns.length && !!C.stockpile !== bank) cmd({ t: 'stockpile', i: towns[0].i, on: bank });
    const hurt = towns.filter(b => b.harm > 0 && !underFire(b)).sort((a, b) => cityLevel(b) - cityLevel(a))[0];
    if (hurt && afford(C, cityRepairCost(hurt), 30 + save)) cmd({ t: 'repair', i: hurt.i });
    // 2) power. First what its best city waits for (any skill), then (skill 3+) a burner when short, solar with iron to
    // spare. (City levels: step 4)
    const goal = best(() => true, true), wait = goal && goal.step.power;
    const fund = wait ? botPower(B, C, wait, { can, cmd, afford, built, unlocked }) : 0;   // (iron it saves up for a nuclear plant)
    const spareIron = cost => !fund || !cost.iron || (C.res.iron || 0) - cost.iron >= fund;
    const mw = C.mw || { need: 0, max: 0 };
    if (BOT.upgrade[S]) {
      const dark = C.pw && C.pw.capPow > 0 && poweredShare(C) < 0.95;
      if (unlocked('burner') && ((mw.need > 0 && mw.need >= mw.max - 0.5) || dark) && built(C, 'burner').length < (dark ? 16 : 4) && afford(C, CFG.buildings.burner.cost.base, 20)) {
        const s = botSpot(C, pid, 'burner', BOT.look[S]); if (s >= 0) cmd({ t: 'build', i: s, type: 'burner' });
      }
      // past a handful of burners, still short: a charcoal power plant (300 MW), one more for every 8,000 people, as long as
      // that leaves wood to build with
      const P = CFG.power, plants = built(C, 'charcoal').length, burns = (plants + 1) * P.charcoalWood + built(C, 'burner').length * P.burnerWood;
      const wood = burns <= ((C.prod || {}).wood || 0) * BOT.burnWood || !built(C, 'settlement').some(b => cityLevel(b) < BOT.cityTop[S]);
      if (unlocked('charcoal') && countryWorld(C) === HOME && ((mw.need > 0 && mw.need >= mw.max - 0.5) || dark) && built(C, 'burner').length >= 4
          && wood && plants < 1 + Math.floor(C.people / 8000) && afford(C, CFG.buildings.charcoal.cost.base, 20)) {
        const s = botSpot(C, pid, 'charcoal', BOT.look[S]); if (s >= 0) cmd({ t: 'build', i: s, type: 'charcoal' });
      }
      if (unlocked('solar') && spareIron(CFG.buildings.solar.cost.base) && mw.need > mw.max * 0.6 && built(C, 'solar').length < 2 + Math.floor(C.tiles / 1500) && afford(C, CFG.buildings.solar.cost.base, 40)) {
        const s = botSpot(C, pid, 'solar', BOT.look[S]); if (s >= 0) cmd({ t: 'build', i: s, type: 'solar' });
      }
      if (unlocked('rig') && mw.max - mw.need >= 4 && afford(C, CFG.buildings.rig.cost.base, 30)) {
        const camps = built(C, 'camp');
        const on = t => camps.find(b => depositOf[b.i] >= 0 && deposits[depositOf[b.i]].type === t);
        const col = ((wait || C.pw.nukes) && on('uranium')) || on('iron') || camps[0];
        if (col && can(col.i, 'rig')) cmd({ t: 'build', i: col.i, type: 'rig' });
      }
    }
    if (!bank && BOT.upgrade[S] && countryWorld(C) === HOME) botIndustry(B, C, save, spareIron);
    if (!bank) botDistrict(B, C, towns, save);
    if (!bank) botWorkshop(B, C, save, foes.size > 0 || !!B.warn);
    // 3) weapons, once iron comes in: a mortar on the side facing the nearest rival, then more. No gun turret unless the
    // world's settings allow it. Spread purchases across weapon types before adding duplicates.
    // (at war: two more of each, on the side facing the foe)
    if (!bank && (BOT.arms[S] || foes.size) && ironIn > 0) {
      const extra = foes.size ? 2 : 0, face = botFoeAt(C, foes);
      const options = aiRule('turrets') ? ['turret', 'mortar'] : ['mortar'];
      options.push('airdef');
      if (S >= 1) options.push('silo');
      const want = options.sort((a, b) => built(C, a).length - built(C, b).length).find(t => unlocked(t) && built(C, t).length < Math.min(4, 1 + Math.floor(C.tiles / 600)) + extra && (foes.size || spareIron(CFG.buildings[t].cost.base)) && afford(C, CFG.buildings[t].cost.base, (foes.size ? 20 : 50) + save));
      if (want) { const s = botEdgeSpot(C, pid, want, BOT.look[S], face); if (s >= 0) cmd({ t: 'build', i: s, type: want }); }
    }
    // 4) homes, as the game's owner builds them: one great city, raised hard and early. Each level gives more homes for its
    // price than the one before and far more than a new village, so everything goes into its best city, as soon as its
    // people fill BOT.pushAt of its homes, up to its skill's top level (BOT.cityTop); then into the next best.
    // A new settlement only while it has fewer cities than its land calls for (one per BOT.cityLand tiles, on land no city
    // reaches yet) and the ones it has are big: City (level 5) on average. Or, up to twice as many, when no city can be raised (no iron comes in) and its people
    // need homes. (With none of that, it's boxed in: step 5 pushes.)
    // While its best city waits for power, it raises the next best that needn't, but never starts more towns for want of it.
    const nearFull = r => (C.res[r] || 0) >= storeOf(C, r) * 0.9;
    let up = best(spareIron);
    // (wood and stone both piling up while it waits for iron: a smaller city's upgrade that takes no iron uses them)
    const waste = up && up.step.cost.iron > (C.res.iron || 0) && nearFull('wood') && nearFull('stone');
    if (waste) up = best(cost => !cost.iron) || up;
    if (!bank && up && C.people >= C.cap * BOT.pushAt[S] && afford(C, up.step.cost, 20 + save)) cmd({ t: 'upgrade', i: up.b.i });
    if (!bank && afford(C, CFG.buildings.settlement.cost.base, save) && freePeople(C) >= CFG.buildings.settlement.people + 10) {
      const levels = towns.reduce((a, b) => a + cityLevel(b), 0), few = towns.length < 1 + Math.floor(C.tiles / BOT.cityLand);
      let s = -1;
      if (few && (levels >= 5 * towns.length || waste)) s = botSettleSite(C, pid, BOT.look[S], false);
      if (s < 0 && !goal && towns.length < 2 * (1 + Math.floor(C.tiles / BOT.cityLand)) && C.people >= C.cap * 0.85) s = botSettleSite(C, pid, Math.max(30, BOT.look[S] * 2), true);
      if (s >= 0) cmd({ t: 'build', i: s, type: 'settlement' });
    }
    // 5) grow: a push toward the best free deposit in reach (iron first), or just outward
    // (at war, its people are kept for the fight unless its cities are nearly full)
    // Let homes fill to unlock a rig or walls. Continuous expansion at half-full could leave
    // a large empire permanently below its first defensive technology.
    const peak = peakOf(pid), milestone = [CFG.buildings.rig.unlock, CFG.buildings.wall.unlock].find(n => peak < n);
    const full = foes.size || B.warn || bank ? 0.95 : milestone && C.cap >= milestone ? Math.max(BOT.pushAt[S], milestone / C.cap) : BOT.pushAt[S];
    if (freePeople(C) >= 20 && C.people >= C.cap * full && !game.pushes.some(p => liveCountry(p.country) === C)) {
      const t = botPushTarget(C, B);
      if (t) { B.stuck = 0; cmd({ t: 'push', x: t.x, y: t.y, pct: foes.size || B.warn ? 10 : BOT.send[S] }); }
      else B.stuck = (B.stuck || 0) + 1;            // (no free land on its border: boxed in, see botWar)
    }
  }
  // 6) what it has none of and can't walk to (skill 2+): a truck from a station, or a boat from a port, to the nearest
  // free deposit of it. Iron once wood and stone come in; stone, or wood, as soon as it's clear there is none near
  if (BOT.vehicles[S] && game.time - B.born > 75 && !B.trip && game.time - (B.voyageAt ?? -1e9) > 100 && !game.expeditions.some(e => e.player === pid && !e.done)) {
    const lacks = r => rate(r) <= 0 && game.time - ((B.walk || {})[r] ?? -1e9) > 30;
    const r = lacks('stone') ? 'stone' : lacks('wood') ? 'wood' : lacks('iron') && rate('wood') >= 2 && rate('stone') >= 1 ? 'iron' : game.time - (B.needU ?? -1e9) < 60 && lacks('uranium') ? 'uranium' : null;
    if (r) botVoyage(B, mine, r);
  }
}

// Develop a productive site in the resource the country is running short of. Leave headroom for
// new homes. When the grid browns out, send one expanded rig back to the efficient shift.
function botIndustry(B, C, save, spareIron) {
  if (peakOf(B.pid) < CFG.industry.efficient.peak) return;
  const rigs = botBuilt(C, 'rig'), sites = rigs.concat(botBuilt(C, 'cabin'));
  const extra = CFG.industry.intensive.rigMW - CFG.buildings.rig.use;
  const spare = (C.mw.can ?? C.mw.max) - (C.mw.want ?? C.mw.need);
  const change = b => botCmd(B.pid, { t: 'industry', i: b.i, choice: industryStep(b).choice });
  const over = spare < 0 && rigs.find(b => b.industry === 'intensive');
  if (over) return change(over);
  let best = null, score = 0;
  for (const b of sites) {
    if (b.industry === 'intensive' || !b.work) continue;
    const step = industryStep(b);
    if (peakOf(B.pid) < step.peak || !spareIron(step.cost) || !botHas(C, step.cost, save + CFG.growthSupplies.reserve)) continue;
    if (step.choice === 'intensive' && (b.type === 'rig' ? spare < extra + 4 : freePeople(C) < CFG.industry.intensive.crew * 2)) continue;
    for (const t of DEP_TYPES) {
      if (!b.work[t]) continue;
      const r = DEP_RES[t], room = 1 - (C.res[r] || 0) / storeOf(C, r);
      if (room < 0.15) continue;
      const value = b.work[t] * room * (C.growthShort === r ? 3 : 1) * (b.industry ? 1 : 2);
      if (value > score) { best = b; score = value; }
    }
  }
  if (best) change(best);
}

// Four corner-touching sides close a city to ground troops. Price the entire ring first so a bot
// doesn't litter its land with dead ends. Keep the radius and never patch a breach during that war.
function botFortify(B, C, towns, fighting, save) {
  if (!(C.prod?.stone > 0) || C.res.stone < save + CFG.wall.stone * 4) return;
  const forts = B.forts || (B.forts = {});
  const cities = towns.slice().sort((a, b) => cityLevel(b) - cityLevel(a) || a.i - b.i).slice(0, Math.ceil(B.skill / 2));
  for (const b of cities) {
    const last = forts[b.i];
    if (last && (game.time < last.next || (last.radius && fighting))) continue;
    const x = b.i % W, y = (b.i / W) | 0;
    forts[b.i] = { next: game.time + 12, radius: last?.radius || 0 };
    for (const radius of last?.radius ? [last.radius] : [6, 5, 4]) {
      if (!inb(x - radius, y - radius) || !inb(x + radius, y + radius)) continue;
      const corners = [b.i - radius * W, b.i + radius, b.i + radius * W, b.i - radius];
      if (corners.some(i => countryAt(i) !== C || building[i])) continue;
      const sides = asPlayer(B.pid, () => corners.map((s, k) => {
        const i = corners[(k + 1) % 4];
        return { s, i, plan: wallPlan(s, i) };
      }));
      if (sides.some(({ plan: p }) => p.why && !(p.tiles.length && p.tiles.every(i => wallAt[i])))) continue;
      const fresh = new Set(sides.flatMap(o => o.plan.fresh));
      if (fresh.size * CFG.wall.stone + save + (fighting ? 20 : CFG.growthSupplies.reserve) > C.res.stone) continue;
      for (const { s, i, plan } of sides) if (plan.fresh.length) botCmd(B.pid, { t: 'wall', s, i });
      forts[b.i] = { next: game.time + 90, radius };
      if (fresh.size) return;
      break;
    }
  }
}

// Fire real, paid missiles. Suppress nearby enemy batteries first, then breach the wall facing
// the nearest city. Avoid damaging friendly or neutral buildings. Stronger players coordinate
// a short salvo to get past air defense. No shot can be ordered during peace or a truce.
function botSiege(B, mine, foes) {
  const silos = mine.flatMap(C => botBuilt(C, 'silo')).filter(b => !(b.ready > game.time) && stockedSilo(b));
  if (!silos.length) return;
  const targets = [], Wp = CFG.weapons.missile;
  for (const b of game.buildings) {
    const k = owner[b.i] - 1;
    if (!foes.has(k) || !warWith('p' + k, B.pid) || !(isMilitary(b) || b.type === 'settlement') || isPlant(b)) continue;
    const x = b.i % W, y = (b.i / W) | 0;
    let dist = Infinity, silo = null;
    for (const s of silos) {
      const d = tileDist(s.i, x, y);
      if (d <= Wp.range && d < dist && sameWorld(b.i, s.i)) { dist = d; silo = s; }
    }
    if (!silo) continue;
    let i = b.i;
    if (b.type === 'settlement') {
      const sx = silo.i % W, sy = (silo.i / W) | 0, n = Math.ceil(dist);
      for (let j = 1; j < n; j++) {
        const t = idx(Math.round(sx + (x - sx) * j / n), Math.round(sy + (y - sy) * j / n));
        if (wallAt[t] && owner[t] === k + 1) { i = t; break; }
      }
    }
    targets.push({ i, score: dist + (b.type === 'airdef' ? -30 : b.type === 'settlement' ? 20 : 0) });
  }
  targets.sort((a, b) => a.score - b.score || a.i - b.i);
  for (const { i } of targets) {
    const x = i % W, y = (i / W) | 0;
    if (truceInBlast(x, y, 'missile', 'p' + B.pid)) continue;
    let unsafe = false;
    for (const t of blastTiles(x, y, Wp, blastR('missile', x, y))) {
      if ((wallAt[t] || building[t]) && (!foes.has(owner[t] - 1) || (building[t] && isPlant(buildingAt(t))))) { unsafe = true; break; }
    }
    if (unsafe) continue;
    for (let j = 0; j < Math.floor(B.skill / 2); j++) {
      const ready = asPlayer(B.pid, () => pickWeapon(x, y, 'missile').ready);
      if (!ready || !botHas(countryAt(ready.b.i), shotCost(Wp, ready.b.i), 20)) break;
      botCmd(B.pid, { t: 'fire', x, y, w: 'missile' });
    }
    return;
  }
}

// Country C's best city waits for `lack` (see levelPower): build the power it takes, from what it has. A nuclear plant once it
// has uranium (mined here, or in a colony that ships it in) and a coast; until then, and for the smaller cities, charcoal as far
// as its wood goes, and burners for the last few MW. Returns the iron it is saving up for a nuclear plant (0: none).
function botPower(B, C, lack, { can, cmd, afford, built, unlocked }) {
  const S = B.skill - 1, P = C.pw, Q = CFG.power, N = CFG.buildings.nuclear, flow = r => (C.prod || {})[r] || 0;
  const sent = myCountries(B.pid).filter(o => o !== C && botLinked(o)).reduce((a, o) => a + ((o.prod || {}).uranium || 0), 0), uran = flow('uranium') + (botLinked(C) ? sent : 0);
  if (uran < (P.nukes + 1) * Q.nukeUranium) B.needU = game.time;   // (pushes and trips look for uranium: botWant, step 6)
  let fund = 0;
  if (unlocked('nuclear') && lack.mw > 60 && !lack.fuel && uran > (P.nukes + 0.3) * Q.nukeUranium && flow('iron') > 0 && storeOf(C, 'iron') >= N.cost.base.iron) {
    if (!(B.coast && B.coast.c === C.id && can(B.coast.i, 'nuclear')) && !(B.coast && B.coast.c === C.id && game.time < B.coast.at)) B.coast = { c: C.id, i: botCoast(C, B.pid, 'nuclear'), at: game.time + 30 };
    if (B.coast.i >= 0) {
      if (botHas(C, N.cost.base) || (botHas(C, { iron: N.cost.base.iron }) && sent > 0 && botLinked(C) && !C.orders)) { cmd({ t: 'build', i: B.coast.i, type: 'nuclear' }); return 0; }   // (short of uranium only: it orders it from its colony)
      fund = N.cost.base.iron;
    }
  }
  // (the wood its fires burn, at most what its country calls for; the wood left for one more, and what one more would take)
  const B1 = CFG.buildings, full = P.charcoals * Q.charcoalWood + P.burners * Q.burnerWood, burns = Math.min(full, (P.need + P.cityMW) / B1.burner.gen * Q.burnerWood);
  const may = flow('wood') * BOT.woodGrow - burns, fire = Math.min(1, lack.mw / B1.burner.gen) * Q.burnerWood;
  if (lack.fuel === 'wood') return fund;            // (more fires won't help: more wood will)
  const big = unlocked('charcoal') && (lack.mw > 60 || P.burners >= 8);   // (past a handful of burners, a real plant)
  if (big && may >= Q.charcoalWood * Math.min(1, lack.mw / CFG.buildings.charcoal.gen)) {
    const cost = CFG.buildings.charcoal.cost.base;
    if (afford(C, cost, 20) && (!fund || lack.mw <= 600 || C.res.iron - cost.iron >= fund)) { const s = botSpot(C, B.pid, 'charcoal', Math.max(20, BOT.look[S])); if (s >= 0) cmd({ t: 'build', i: s, type: 'charcoal' }); }
  } else if (unlocked('burner') && !big && may >= fire && P.burners < 24 && afford(C, CFG.buildings.burner.cost.base, 20)) {
    const s = botSpot(C, B.pid, 'burner', BOT.look[S]); if (s >= 0) cmd({ t: 'build', i: s, type: 'burner' });
  } else if (unlocked('solar') && lack.mw <= 120 && (big || may < fire) && flow('iron') > 0 && afford(C, B1.solar.cost.base, 20)) {   // (no wood for it: panels, one a think)
    const s = botSpot(C, B.pid, 'solar', BOT.look[S]); if (s >= 0) cmd({ t: 'build', i: s, type: 'solar' });
  }
  return fund;
}

// could any tile of deposit d be country C's? (the deposit's box, kept here and not on the deposit, against the
// country's box, which always holds all its land)
const depBox = new WeakMap();
function botMeets(d, C) {
  let e = depBox.get(d);
  if (!e || e.n !== d.tiles.length) {
    e = { n: d.tiles.length, b: [Infinity, Infinity, -Infinity, -Infinity] };
    for (const t of d.tiles) { const x = t % W, y = (t / W) | 0; if (x < e.b[0]) e.b[0] = x; if (y < e.b[1]) e.b[1] = y; if (x > e.b[2]) e.b[2] = x; if (y > e.b[3]) e.b[3] = y; }
    depBox.set(d, e);
  }
  const b = C.box, q = e.b;
  return !b || !(q[2] < b[0] || q[0] > b[2] || q[3] < b[1] || q[1] > b[3]);
}

// what it can pay for. Until wood (or stone) comes in it keeps enough back for a woodcutter's cabin (or a miner's
// camp), or it could spend its last on everything else and never afford the one building that brings more in
const botLinked = C => game.links.some(L => countryAt(L.a) === C || countryAt(L.b) === C);   // (has it a supply line?)
const botHas = (C, cost, keep = 0) => { for (const r in cost) if ((C.res[r] || 0) - keep < cost[r]) return false; return true; };
function botAfford(C, cost, keep, S) {
  if (!botHas(C, cost, keep)) return false;
  const flow = r => ((C.prod || {})[r] || 0) > 0;
  const hold = { wood: cost === CFG.buildings.cabin.cost.base || flow('wood') ? 0 : CFG.buildings.cabin.cost.base.wood + CFG.buildings.camp.cost.base.wood,
                 stone: cost === CFG.buildings.camp.cost.base || flow('stone') || S < 1 ? 0 : CFG.buildings.camp.cost.base.stone + CFG.buildings.cabin.cost.base.stone };
  return Object.entries(cost).every(([r, n]) => (C.res[r] || 0) - keep - (hold[r] || 0) >= n);
}

// where to push next: the free deposit in reach it wants most for how far it is, else the most open free land on its border
function botPushTarget(C, B) {
  const rad = Math.sqrt(C.tiles / Math.PI), walk = B.walk || (B.walk = {}), want = {};
  let best = null, bs = Infinity;
  for (const d of deposits) {
    if (d.type === 'ice' || d.type === 'helium' || !d.tiles.length) continue;
    const dd = Math.hypot(d.cx - C.lx, d.cy - C.ly);
    if (dd > rad + BOT.reach || worldOf(d.tiles[0]) !== HOME) continue;
    const i = d.tiles.find(freeLand);              // (some of it may be someone's, or its own already)
    if (i === undefined) continue;
    const x = i % W, y = (i / W) | 0;
    if (!landPath(C, x, y)) continue;
    walk[d.type === 'forest' ? 'wood' : d.type] = game.time;   // (some it can walk to: no need for a truck yet)
    const s = Math.max(4, dd - rad * 0.7) / (want[d.type] ?? (want[d.type] = botWant(B, d.type)));
    if (s < bs) { bs = s; best = { x, y }; }
  }
  return best || botOpenLand(C, B);
}
// free land on this country's border, the side with the most room (a few of its border tiles tried, by skill)
function botOpenLand(C, B) {
  const b = C.box || [C.lx - 10, C.ly - 10, C.lx + 10, C.ly + 10], L = [];
  for (let by = (b[1] - 1) >> 5; by <= (b[3] + 1) >> 5; by++) for (let bx = (b[0] - 1) >> 5; bx <= (b[2] + 1) >> 5; bx++) {
    const f = frontier.blk.get(by * BLK_W + bx);
    if (f) for (const i of f) if (freeLand(i) && DIRS4.some(([dx, dy]) => { const x = i % W + dx, y = ((i / W) | 0) + dy; return inb(x, y) && countryAt(idx(x, y)) === C; })) L.push(i);
  }
  if (!L.length) return null;
  L.sort((p, q) => p - q);                         // (a fixed order for the dice: the sets hold them in any order)
  let best = null, bs = -1;
  for (let k = Math.min(L.length, 4 + B.skill * 3); k > 0; k--) {
    const i = L[(simRand() * L.length) | 0], x = i % W, y = (i / W) | 0;
    let room = 0, to = i, far = 0;
    for (let a = 0; a < 8; a++) for (const r of [4, 9, 15]) {
      const px = Math.round(x + Math.cos(a * Math.PI / 4) * r), py = Math.round(y + Math.sin(a * Math.PI / 4) * r);
      if (!inb(px, py) || !freeLand(idx(px, py))) break;
      room++;
      const d = Math.hypot(px - C.lx, py - C.ly);
      if (r < 15 && d > far) { far = d; to = idx(px, py); }
    }
    if (room > bs) { bs = room; best = { x: to % W, y: (to / W) | 0 }; }
  }
  return best;
}
// how much it wants more of a deposit type right now: what it has least coming in of, and iron above all for a
// skilled player (once wood and stone come in at all)
function botWant(B, type) {
  const S = B.skill - 1, mine = myCountries(B.pid);
  const rate = r => mine.reduce((a, C) => a + ((C.prod || {})[r] || 0), 0);
  const r = type === 'forest' ? 'wood' : type;
  if (r === 'uranium' && game.time - (B.needU ?? -1e9) < 60) return rate(r) < 0.1 ? 4 : 1.5;   // (its best city waits for power: a nuclear plant's fuel)
  if (!['wood', 'stone', 'iron'].includes(r)) return 0.3;
  const have = rate(r), basics = rate('wood') > 0 && rate('stone') > 0;
  let w = have <= 0 ? 3 : have < 2 ? 1.5 : 0.6;
  if (r === 'iron') w = basics ? BOT.ironWant[S] : Math.min(2, BOT.ironWant[S]);
  else if (have <= 0) w = S >= 1 ? 5 : 3.5;       // no stone (or wood) at all: nothing gets built without it
  else if (r === 'wood' && have < rate('stone') * 0.8) w = Math.max(w, 3.5);
  else if (r === 'stone' && have < rate('wood') * 0.6) w = Math.max(w, 3.5);   // short of stone while wood piles up: homes cost both
  return w;
}
// is the straight way from this country's centre to (x, y) over its own or free land? (a push can't cross the sea, and
// one into free land stops at anyone's border)
function landPath(C, x, y) {
  const n = Math.ceil(Math.hypot(x - C.lx, y - C.ly) / 2);
  for (let k = 1; k <= n; k++) {
    const px = Math.floor(C.lx + (x - C.lx) * k / n), py = Math.floor(C.ly + (y - C.ly) * k / n);
    if (!inb(px, py)) return false;
    const i = idx(px, py);
    if (!isLand(i) || (owner[i] && owner[i] !== C.player + 1)) return false;
  }
  return true;
}
// the best tile for a new settlement among `look` random tiles of its land that no city reaches yet
// (any: it needs homes, so any tile a city may go on will do, land no city reaches and the frontier first)
function botSettleSite(C, pid, look, any) {
  const [x0, y0, x1, y1] = C.box || [Math.floor(C.lx) - 10, Math.floor(C.ly) - 10, Math.floor(C.lx) + 10, Math.floor(C.ly) + 10];
  let best = -1, bg = any ? -1 : 40;
  for (let k = 0; k < look; k++) {
    const x = x0 + ((simRand() * (x1 - x0 + 1)) | 0), y = y0 + ((simRand() * (y1 - y0 + 1)) | 0);
    if (!inb(x, y)) continue;
    const i = idx(x, y);
    if (countryAt(i) !== C || (!any && isServed(i)) || building[i] || depositOf[i] >= 0 || botCrowded(i)) continue;   // (crowded: canBuild says no)
    const g = settlementGain(i).gain + (any ? Math.hypot(x - C.lx, y - C.ly) * 0.5 : 0);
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
// a free tile for a weapon: on the side of the country that faces its foe (face: [x, y]), or else its nearest rival
// (another player)
function botEdgeSpot(C, pid, type, look, face) {
  let fx = 0, fy = 0, fd = Infinity;
  if (face) { fx = face[0]; fy = face[1]; fd = Math.max(1, Math.hypot(fx - C.lx, fy - C.ly)); }
  else {
    for (const o of game.countries) if (o.alive && o.tiles && o.player !== pid && onOneWorld(o, C)) { const d = Math.hypot(o.lx - C.lx, o.ly - C.ly); if (d < fd) { fd = d; fx = o.lx; fy = o.ly; } }
  }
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

// ---------- war and peace ----------
// How keen AI players are on war is the world's setting (game.botMood, the host's to change in the AI players card):
//  peaceful: they never start a war, take any truce offered and ask for one when attacked; only their weapons fire back
//  easy: they fight back when attacked, and start a war when it looks worth it: boxed in, or a neighbour well weaker
//    than them holds something they lack, or is so weak that its land is there for the taking
//  hard: the same against neighbours closer to their own strength, and they push harder and make peace later
// They ask for a truce when a war isn't worth it: they're losing, the foe is far stronger, they have two wars at once,
// or they got nothing out of it for two minutes. While they're winning they mostly turn truces down.
// Skill decides too: a Novice or Learner only fights back by default, a Player and up may start a war,
// and the more skilled look for one more often.
// Before a war it warns its target (WAR.warnSec ahead), so you can offer a truce or get ready, and it leaves alone a
// player who started less than WAR.newSec ago (a person: WAR.personSec, ten minutes), or one it made peace with less than WAR.peaceSec ago.
// Its truce answers weigh its own losses in the war against how strong each side is (botWar, step 1).
// Toward people, the world's 'AI aggression' setting changes all of this (AGGRO below); between AI players it doesn't.
const MOODS = { peaceful: 'Peaceful', easy: 'Easy', hard: 'Hard' };
const MOOD_TXT = { peaceful: 'they never start a war, and only their weapons fire back',
  easy: 'they fight back, and attack weaker neighbours when it looks worth it', hard: 'they attack sooner, push harder and make peace later' };
const WAR = { warnSec: 60, newSec: 240, personSec: 600, peaceSec: 300, settleSec: 300, boxedThinks: 6, near: 12, reach: 70,
  send: [30, 40, 50, 60, 70],                        // send-% on a push at a foe, by skill (hard: 10 more)
  weakRatio: { easy: 4, hard: 2.5 },                // how much stronger than a neighbour it must be to take its land for its own sake
  gainRatio: { easy: 2, hard: 1.4 },                // and to take a deposit it lacks from it
  keen: [0, 0, 0.5, 1, 1.5],                        // how often it looks for a war, by skill (a share of the chance a think below)
  chance: { easy: 0.06, hard: 0.15 }, boxedRatio: { easy: 1, hard: 0.6 },
  wallWait: 45,                                     // after a foe's wall turned its troops back, it leaves that foe alone this long
  idle: 120 };                                      // a war that took nothing new for this long isn't worth going on with
// How they treat people (players below BOT_FIRST) in war: the world's setting 'aiaggro' (world-settings.js), 3 = Normal,
// today's game (every number 1, 0 or as WAR has it, so it changes nothing). Fights between AI players stay as they are.
//  never: they start no war with a person (they still fight back when attacked)
//  chance: times the chance a think that it looks for a war;  ratio: times how much stronger than a person it must be
//  grace: seconds from a person's start before they may be attacked (WAR.personSec);  peace: after a truce (WAR.peaceSec)
//  skill: the lowest skill (0 Novice) that may start a war with a person and push at one, with at least `keen` of the chance
//  send: more send-% on a push at a person;  truce: their answer to a person's truce offer: 'any' (always yes), 'normal',
//  'hard' (as the Hard mood answers), 'losing' (only when the war goes badly for them)
const AGGRO = {
  1: { never: 1, chance: 0, ratio: 1, grace: 600, peace: 300, skill: 2, keen: 0, send: 0, truce: 'any' },
  2: { chance: 0.35, ratio: 1.6, grace: 1200, peace: 600, skill: 2, keen: 0, send: -10, truce: 'any' },
  3: { chance: 1, ratio: 1, grace: 600, peace: 300, skill: 2, keen: 0, send: 0, truce: 'normal' },
  4: { chance: 2.5, ratio: 0.7, grace: 360, peace: 180, skill: 0, keen: 0.5, send: 10, truce: 'hard' },
  5: { chance: 5, ratio: 0.5, grace: 180, peace: 90, skill: 0, keen: 1, send: 20, truce: 'losing' },
};
const botMood = () => MOODS[game.botMood] ? game.botMood : 'easy';
function setBotMood(m) {
  if (!MOODS[m] || botMood() === m) return;
  game.botMood = m;
  if (m === 'peaceful') for (const B of game.bots || []) B.warn = null;
}
const behindWall = (B, k) => !!(B.walled && game.time - (B.walled[k] ?? -1e9) < WAR.wallWait);
const botLandOf = k => myCountries(k).reduce((a, C) => a + C.tiles, 0);

// Two distinct cities taken in ten minutes can unite smaller neighbours. Keep the history on
// the player so save/load and a joining screen agree. Retaking a city doesn't count twice.
const PACT = { window: 600, review: 15, cooldown: 300, max: 3, lead: 1.15 };
function botConquest(k, from, i) {
  const P = game.players?.[k];
  if (!P || k === from || !game.bots?.length) return;
  P.conquests = (P.conquests || []).filter(q => q.i !== i && game.time - q.at < PACT.window);
  P.conquests.push({ i, at: game.time });
  P.coalitionAt ??= game.time;
}
function botCoalition(k, P) {
  P.coalitionAt = game.time + PACT.review;
  P.conquests = P.conquests.filter(q => game.time - q.at < PACT.window && owner[q.i] === k + 1 && building[q.i] === BLD_CODE.settlement);
  const human = k < BOT_FIRST, A = aiRule('aggro'), target = 'p' + k;
  if (P.conquests.length < 2 || (human && A.never) || botMood() === 'peaceful'
      || game.time - (P.since || 0) < (human ? A.grace : WAR.newSec)) return;
  const leader = strengthOf(target), candidates = [];
  for (const B of game.bots) {
    if (B.out != null || B.pid === k || B.warn || B.skill - 1 < (human ? A.skill : 2)
        || game.time - B.born < WAR.settleSec || game.time - (B.peace?.[k] ?? -1e9) < (human ? A.peace : WAR.peaceSec)
        || behindWall(B, k) || inTruce('p' + B.pid, target) || warWith(target, B.pid)) continue;
    const mine = myCountries(B.pid);
    if (!mine.length || !botStrike(mine, k, 0)) continue;
    const power = strengthOf('p' + B.pid);
    if (power * PACT.lead <= leader) candidates.push({ B, power });
  }
  const team = candidates.sort((a, b) => b.power - a.power || a.B.pid - b.B.pid).slice(0, PACT.max);
  if (team.length < 2 || team.reduce((n, q) => n + q.power, 0) < leader * 0.35 * (human ? A.ratio : 1)) return;
  // Use real truce commands, including when the two prospective allies were fighting each other.
  for (let a = 0; a < team.length; a++) for (let b = a + 1; b < team.length; b++) {
    const x = team[a].B.pid, y = team[b].B.pid;
    if (inTruce('p' + x, 'p' + y)) continue;
    botCmd(x, { t: 'truce', to: 'p' + y });
    botCmd(y, { t: 'truceAns', from: x, yes: true });
    if (!inTruce('p' + x, 'p' + y)) return;
  }
  P.coalitionAt = game.time + PACT.cooldown;
  for (const { B } of team) B.warn = { k, at: game.time, why: 'coalition' };
  const names = team.map(q => playerName(q.B.pid)).join(', '), C = myCountries(team[0].B.pid)[0], at = [C.lx, C.ly];
  tell(k, `Your recent conquests united ${names}. They attack together in ${WAR.warnSec} s. Offer a truce to split the coalition.`, { alert: true, at });
  aiNote(`${names} formed a coalition against ${playerName(k)}`, at);
}

// once a think: returns the set of players it's at war with
function botWar(B, mine) {
  const pid = B.pid, S = B.skill - 1, me = 'p' + pid, mood = botMood(), T = CFG.truce, A = aiRule('aggro');
  const person = k => k < BOT_FIRST;
  const myLand = mine.reduce((a, C) => a + C.tiles, 0);
  const wars = B.wars || (B.wars = {}), peace = B.peace || (B.peace = {});
  // the wars it's in: whoever started them (an attack on it is war at once: see stepPush)
  for (const key in game.pwar) {
    if (!game.pwar[key]) continue;
    const [a, b] = key.split('|');
    if (a !== me && b !== me) continue;
    const k = +(a === me ? b : a).slice(1);
    if (!wars[k]) wars[k] = { since: game.time, t0: myLand, e0: botLandOf(k) };
  }
  for (const k in wars) if (!game.pwar[tkey(me, 'p' + k)] || !sideAlive('p' + k)) { delete wars[k]; peace[k] = game.time; if (B.fight === +k) B.fight = null; }
  const foes = new Set(Object.keys(wars).map(Number));
  const score = k => { const w = wars[k]; return { lost: Math.max(0, w.t0 - myLand), took: Math.max(0, w.e0 - botLandOf(k)) }; };
  for (const k of foes) { const w = wars[k], took = score(k).took; if (took > (w.best || 0) + 5) { w.best = took; w.bestAt = game.time; } }
  const idle = k => game.time - Math.max(wars[k].since, wars[k].bestAt || 0) > WAR.idle;
  const hard = k => score(k).lost >= Math.max(T.hardMin, 0.05 * wars[k].t0);
  const ratio = k => strengthOf('p' + k) / Math.max(1, strengthOf(me));   // (theirs over its own)

  const send = Math.min(85, WAR.send[S] + (mood === 'hard' ? 10 : 0));
  // (at a person: as aggressive as the world's setting says; a Novice that may attack sends 40% at least)
  const sendAt = k => person(k) ? Math.max(5, Math.min(85, Math.max(send, S < 2 && S >= A.skill ? 40 : 0) + A.send)) : send;
  // 1) truce offers to it: its answer
  for (const o of game.offers.filter(q => q.to === pid)) {
    const k = o.from, r = ratio(k);
    let yes = true;
    const ans = person(k) ? A.truce : 'normal';
    if (ans === 'losing') yes = mood === 'peaceful' || (wars[k] ? hard(k) || r >= T.fear || idle(k) : r >= T.fear);
    else if (ans !== 'any' && mood !== 'peaceful') {
      const mood = ans === 'hard' ? 'hard' : botMood();
      if (!wars[k]) yes = !(B.warn && B.warn.k === k && mood === 'hard' && r < T.fear) && !(mood === 'hard' && r <= 1 / T.crush);
      else {
        const s = score(k), age = game.time - wars[k].since;
        if (hard(k) || r >= T.fear || idle(k)) yes = true;
        // it's winning: easy, it settles once it has taken a good bite (or after 5 minutes); hard, after 10 minutes
        else if (r <= 1 / T.winRatio && s.took > s.lost + 3) yes = mood === 'easy' ? s.took >= 0.4 * wars[k].e0 || age > 300 : age > 600;
        else if (mood === 'hard' && wars[k].ours && game.time - wars[k].since < 90) yes = false;   // it only just started this
      }
    }
    // A solidarity pact makes buying off every neighbour less certain. Losing bots still take peace.
    if (B.warn?.why === 'coalition' && B.warn.k === k && ans !== 'any' && mood !== 'peaceful')
      yes = r >= (ans === 'losing' ? T.crush : ans === 'hard' || mood === 'hard' ? T.winRatio : 1.6);
    if (yes) foes.delete(k);
    if (yes && B.warn && B.warn.k === k) B.warn = null;
    botCmd(pid, { t: 'truceAns', from: k, yes });
  }
  // 2) at war: it asks for a truce once the war hurts, or the foe is much stronger (peaceful: at once). A war it
  // started it gives a minute at least, and only losing land ends it early (land it loses counts whoever takes it)
  for (const k of foes) {
    if (k < BOT_FIRST) continue;                   // (never a person: the owner found it pestering. A person offers, and it answers)
    if ((game.truceCool[me + '>p' + k] || 0) > game.time || game.offers.some(o => o.from === pid && o.to === k)) continue;
    const w = wars[k], ours = w.ours && mood !== 'peaceful';
    if (ours && game.time - w.since < 60) continue;
    if (mood === 'peaceful' || (ours ? score(k).lost >= Math.max(30, 0.1 * w.t0) : hard(k) || ratio(k) >= T.winRatio) || idle(k) || (foes.size > 1 && k !== B.fight && ratio(k) >= 0.5)) botCmd(pid, { t: 'truce', to: 'p' + k });
  }
  // 3) a war it warned of: it starts now (or is called off: a truce, the foe gone, peaceful now)
  if (B.warn) {
    const k = B.warn.k, s = 'p' + k;
    if (mood === 'peaceful' || (person(k) && A.never) || inTruce(me, s) || !sideAlive(s) || wars[k]) B.warn = null;
    else if (game.time >= B.warn.at + WAR.warnSec) {
      B.warn = null;
      botCmd(pid, { t: 'war', to: s });
      if (game.pwar[tkey(me, s)]) { wars[k] = { since: game.time, t0: myLand, e0: botLandOf(k), ours: 1 }; foes.add(k); B.fight = k; }
    }
  } else if (!foes.size && S >= Math.min(2, A.skill) && mood !== 'peaceful' && game.time - (B.born ?? -1e9) > WAR.settleSec) {
    // 4) pick a war that looks worth it: boxed in (no free land left on its border), a weaker neighbour with a deposit of
    // something it has none of, or one so weak that its land is easy to take
    const none = ['stone', 'iron', 'wood'].filter(r => !mine.some(C => ((C.prod || {})[r] || 0) > 0));
    const has = k => none.length && deposits.some(d => none.includes(d.type === 'forest' ? 'wood' : d.type) && d.tiles.some(t => owner[t] === k + 1));
    const dice = simRand(), roll = dice < WAR.chance[mood] * WAR.keen[S];
    const rollP = dice < WAR.chance[mood] * Math.max(WAR.keen[S], A.keen) * A.chance;   // (at a person: the world's aggression)
    const boxed = (B.stuck || 0) >= WAR.boxedThinks, myS = strengthOf(me);
    let pick = null;
    for (const [k, C] of botNeighbours(mine, pid)) {
      const P = game.players && game.players[k];
      // (a person gets longer: the world's aggression says how long from when they started, the world's first one from the world's start)
      const p = person(k);
      if (p ? A.never : S < 2) continue;            // (people: as the world's aggression allows; each other: a Player and up)
      const since = P && P.since != null ? P.since : 0, grace = p ? A.grace : WAR.newSec;
      if (behindWall(B, k) || inTruce(me, 'p' + k) || game.time - since < grace || game.time - (peace[k] ?? -1e9) < (p ? A.peace : WAR.peaceSec)) continue;
      const r = myS / Math.max(1, strengthOf('p' + k)), go = p ? rollP : roll, x = p ? A.ratio : 1;
      let why = null;
      // A campaigning neighbour has troops committed elsewhere. Even a smaller power can open a
      // second front. Respect the same warning, grace, truce and aggression rules as any other war.
      const exposed = go && r >= 0.35 * x && game.pushes.some(t => !t.done && t.foe && t.foe !== me
        && liveCountry(t.country)?.player === k && t.budget >= Math.max(80, liveCountry(t.country).people * 0.4));
      if (exposed) why = 'exposed';
      else if (boxed && r >= WAR.boxedRatio[mood] * x) why = 'boxed';
      else if (go && r >= WAR.weakRatio[mood] * x) why = 'weak';
      else if (go && r >= WAR.gainRatio[mood] * x && has(k)) why = 'gain';
      if (why && (!pick || r > pick.r) && botStrike(mine, k, sendAt(k))) pick = { k, r, why, C };
    }
    if (pick) {
      const k = pick.k, at = [mine[0].lx, mine[0].ly];
      B.warn = { k, at: game.time, why: pick.why };
      const why = pick.why === 'exposed' ? 'your army is fighting elsewhere' : pick.why === 'boxed' ? 'it has no room left to grow' : pick.why === 'gain' ? 'it wants your deposits' : 'it thinks you are weak';
      tell(k, `${playerName(pid)} is massing troops on your border: ${why}. Offer it a truce, or get ready (war in ${WAR.warnSec} s).`, { alert: true, at });
      aiNote(`${playerName(pid)} is massing troops on the border of ${playerName(k)} (${pick.why === 'exposed' ? 'opening a second front' : pick.why === 'boxed' ? 'boxed in' : pick.why === 'gain' ? 'after its deposits' : 'a weaker neighbour'})`, at);
    }
  }
  // Keep the garrison home under attack. Recall peacetime settlers and counterattack with a smaller force.
  const incoming = game.pushes.some(p => !p.done && p.foe === me);
  if (incoming && game.pushes.some(p => !p.done && p.calm && liveCountry(p.country)?.player === pid)
      && !game.pushes.some(p => !p.done && p.foe && liveCountry(p.country)?.player === pid)) botCmd(pid, { t: 'halt' });
  if (foes.size && mood !== 'peaceful') {
    if (S >= 1) botSiege(B, mine, foes);
    if (!game.pushes.some(p => !p.done && liveCountry(p.country)?.player === pid)) {
      for (const k of [...foes].sort((a, b) => (b === B.fight) - (a === B.fight))) {
        if (behindWall(B, k)) continue;
        const t = botStrike(mine, k, incoming ? Math.min(30, sendAt(k)) : sendAt(k));
        if (!t || freePeople(t.C) < 40 || t.C.people < t.C.cap * (incoming ? 0.7 : 0.45)) continue;
        // A distant expedition takes only as many equipped soldiers as its workshops can
        // support, with a small vanguard if supplies are thin. Local defense never waits.
        const towns = botBuilt(t.C, 'settlement').filter(b => supplyTown(b, t.C));
        const distant = countryWorld(t.C) === HOME && fieldLoss(t.i, towns, 0) > 0;
        const equipped = 100 * (t.C.kits || 0) * CFG.workshop.troops / freePeople(t.C);
        const pct = distant && !incoming && t.C.pw.shops?.length ? Math.min(t.pct, Math.max(20, equipped)) : t.pct;
        botCmd(pid, { t: 'push', x: t.x, y: t.y, pct });
        break;
      }
    }
  }
  return foes;
}
// (the worlds lie side by side in one grid, so spots on two of them can be a few tiles apart there: only countries on the
// same world are near each other at all)
const onOneWorld = (a, b) => countryWorld(a) === countryWorld(b);
// the players whose land is next to its own: Map of player -> their nearest country
function botNeighbours(mine, pid) {
  const out = new Map();
  for (const o of game.countries) {
    if (!o.alive || !o.tiles || o.player === pid || o.player >= SYS) continue;
    for (const C of mine) {
      if (!onOneWorld(o, C)) continue;
      const gap = Math.hypot(o.lx - C.lx, o.ly - C.ly) - Math.sqrt(C.tiles / Math.PI) - Math.sqrt(o.tiles / Math.PI);
      if (gap <= WAR.near) { out.set(o.player, o); break; }
    }
  }
  return out;
}
// where a foe is, for the weapons it builds: the centre of the foe's country nearest to C
function botFoeAt(C, foes) {
  let best = null, bd = Infinity;
  for (const k of foes) for (const o of myCountries(k)) if (onOneWorld(o, C)) { const d = Math.hypot(o.lx - C.lx, o.ly - C.ly); if (d < bd) { bd = d; best = [o.lx, o.ly]; } }
  return best;
}
// Ground attacks take only the chosen foe's tiles. Aim for a real shared edge, even in a crowd of
// neutral neighbours. Prefer a foothold close to a damaged city. Never attack across a neutral gap.
function botStrike(mine, k, pct) {
  let best = null, score = Infinity;
  for (const C of mine) {
    if (!C.box) continue;
    const [x0, y0, x1, y1] = C.box;
    const towns = myCountries(k).filter(o => onOneWorld(o, C)).flatMap(o => botBuilt(o, 'settlement'));
    for (let by = y0 >> 5; by <= y1 >> 5; by++) for (let bx = x0 >> 5; bx <= x1 >> 5; bx++) {
      const border = pfront.blk.get(by * BLK_W + bx);
      if (!border) continue;
      for (const i of border) {
        if (countryAt(i) !== C) continue;
        for (const [dx, dy] of DIRS4) {
          const x = i % W + dx, y = ((i / W) | 0) + dy;
          if (!inb(x, y)) continue;
          const j = idx(x, y);
          if (owner[j] !== k + 1 || wallAt[j]) continue;
          let d = WAR.reach;
          for (const b of towns) d = Math.min(d, tileDist(b.i, x, y) + 12 * hpShare(b));
          if (d < score || (d === score && j < best.i)) { best = { C, i: j, x, y, pct }; score = d; }
        }
      }
    }
  }
  return best;
}

// ---------- trucks and boats ----------
// send a truck (over land) or a boat (over the sea) to the nearest free deposit of r (iron, stone or wood); build the
// station or port first
function botVoyage(B, mine, r) {
  const type = r === 'wood' ? 'forest' : r;
  const pid = B.pid, S = B.skill - 1;
  const C = mine.reduce((a, c) => (!a || c.people > a.people ? c : a), null);
  if (!C || freePeople(C) < 20) return;
  let best = null, bd = Infinity;
  for (const d of deposits) {                      // by land: the nearest it can drive straight to
    if (d.type !== type || !d.tiles.length || worldOf(d.tiles[0]) !== HOME) continue;
    const dd = Math.hypot(d.cx - C.lx, d.cy - C.ly), i = dd < bd && dd < 160 ? d.tiles.find(freeLand) : undefined;
    if (i !== undefined && landPath(C, i % W, (i / W) | 0)) { bd = dd; best = i; }
  }
  const byLand = best != null, kind = byLand ? 'truck' : 'boat', depot = byLand ? 'station' : 'port';
  let sea = null;
  if (!byLand) {                                   // by sea: from its port, or from where it would build one
    const port = botBuilt(C, 'port')[0], from = port ? port.i : botCoast(C, pid);
    sea = from >= 0 ? botSeaRoute(from, type) : null;
    if (!sea) { B.voyageAt = game.time; return; }  // (none in reach: look again in a while)
  }
  const afford = (cost, keep = 0) => botAfford(C, cost, keep, S);
  let home = botBuilt(C, depot)[0];
  if (!home) {
    if (!afford(CFG.buildings[depot].cost.base, 20)) return;
    const s = depot === 'port' ? botCoast(C, pid) : botSpot(C, pid, depot, BOT.look[S]);
    if (s >= 0) botCmd(pid, { t: 'build', i: s, type: depot });
    return;                                        // (launch next time)
  }
  if (!afford(CFG.buildings[kind].cost.base, 30)) return;
  const before = game.expeditions.length;
  // (a boat: ashore on the free land by the end of its route)
  const goal = byLand ? best : stopLand(sea[sea.length - 1]);
  if (goal < 0) { B.voyageAt = game.time; return; }
  botCmd(pid, { t: 'send', i: home.i, type: kind, to: goal, pct: 40 });
  const e = game.expeditions[game.expeditions.length - 1];
  if (game.expeditions.length > before && e.player === pid) {
    const tx = goal % W + 0.5, ty = ((goal / W) | 0) + 0.5;
    B.trip = { id: e.id }; B.voyageAt = game.time;
    aiNote(`${playerName(pid)} sends a ${kind} to ${r} ${Math.round(Math.hypot(tx - C.lx, ty - C.ly))} tiles away`, [tx, ty]);
  }
}
// the shortest way by water from the port at tile `from` to a shore with free land within 9 tiles of a free deposit of this
// type: the tiles to steer by, every few tiles, or null. It keeps a tile off the coast except at either end.
function botSeaRoute(from, type) {
  const goal = new Set(), sea = i => biome[i] === OCEAN;
  for (const d of deposits) if (d.type === type && d.tiles.length && worldOf(d.tiles[0]) === HOME) {
    const i = d.tiles.find(freeLand);
    if (i === undefined) continue;
    const x = i % W, y = (i / W) | 0;
    for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) if (dx * dx + dy * dy <= 81 && inb(x + dx, y + dy) && sea(idx(x + dx, y + dy))) goal.add(idx(x + dx, y + dy));
  }
  if (!goal.size) return null;
  const R = CFG.drive.landReach, back = new Map();
  const shore = i => { for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const x = i % W + dx, y = ((i / W) | 0) + dy; if (inb(x, y) && freeLand(idx(x, y))) return true; } return false; };
  const open = i => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = i % W + dx, y = ((i / W) | 0) + dy; if (!inb(x, y) || !sea(idx(x, y))) return false; } return true; };
  let edge = [];
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const x = from % W + dx, y = ((from / W) | 0) + dy; if (inb(x, y) && sea(idx(x, y))) { back.set(idx(x, y), -1); edge.push(idx(x, y)); } }
  for (let n = 0; n < 300 && edge.length; n++) {
    const next = [];
    for (const i of edge) {
      if (n > 12 && goal.has(i) && shore(i)) {
        const way = [];
        for (let k = i; k !== -1; k = back.get(k)) way.push(k);
        way.reverse();
        return way.filter((t, k) => k === way.length - 1 || (k % 5 === 4 && k < way.length - 3));
      }
      for (const [dx, dy] of DIRS4) {
        const x = i % W + dx, y = ((i / W) | 0) + dy;
        if (!inb(x, y)) continue;
        const j = idx(x, y);
        if (back.has(j) || !sea(j) || !(n < 6 || goal.has(j) || open(j))) continue;
        back.set(j, i); next.push(j);
      }
    }
    edge = next;
  }
  return null;
}
// a free coastal tile of its land for a port (or a nuclear plant)
function botCoast(C, pid, type = 'port') {
  const r = Math.ceil(Math.sqrt(C.tiles / Math.PI)) + 3, x0 = Math.floor(C.lx), y0 = Math.floor(C.ly);
  let best = -1, bd = Infinity;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = x0 + dx, y = y0 + dy;
    if (!inb(x, y)) continue;
    const i = idx(x, y), d = dx * dx + dy * dy;
    if (d < bd && countryAt(i) === C && !building[i] && depositOf[i] < 0 && isCoastal(i) && asPlayer(pid, () => !canBuild(i, type))) { bd = d; best = i; }
  }
  return best;
}
// the free land a boat can put settlers ashore on from water tile i, nearest first (-1: none)
function stopLand(i) {
  const R = CFG.drive.landReach, x = i % W, y = (i / W) | 0;
  let best = -1, bd = Infinity;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const d = dx * dx + dy * dy;
    if (d < bd && inb(x + dx, y + dy) && freeLand(idx(x + dx, y + dy))) { bd = d; best = idx(x + dx, y + dy); }
  }
  return best;
}
// its vehicle finds its own way. One that has stopped (its road cut, no free land left there) is called home, or settles where it
// can; with no way anywhere, its people walk home
function botDrive(B) {
  const T = B.trip;
  if (!T) return;
  const e = game.expeditions.find(x => x.id === T.id && !x.done);
  if (!e) { B.trip = null; return; }
  if (!e.stuck) return;
  const home = e.home != null && owner[e.home] === B.pid + 1 ? e.home : -1;
  if (home >= 0 && !T.back) { T.back = true; botCmd(B.pid, { t: 'reroute', id: e.id, to: home }); if (!e.stuck) return; }
  const C = liveCountry(e.from);
  if (C) { C.people += e.n; for (const r in e.kit) C.res[r] += e.kit[r]; }
  e.done = true; B.trip = null;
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
