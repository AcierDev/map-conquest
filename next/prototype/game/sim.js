'use strict';
// ======================================================================
// simulation tick
// ======================================================================
let netTimer = 0, landTimer = 0, aiTimer = 0, aiFireTimer = 0;
function tick(dt) {
  game.time += dt;
  netTimer += dt;
  landTimer += dt;
  if (game.netDirty && netTimer > 0.25) { recomputeNetwork(); netTimer = 0; landTimer = 0; }   // only when countries merge
  else if (game.bldDirty || (game.landDirty && landTimer > 0.3)) { recomputeBuildings(); landTimer = 0; }   // the border moved: settlements hold more (or less)
  regrowCities(dt);                                // damaged cities mend (if CFG.cityHp.regrow says so)
  checkEliminations();                             // an empire with no settlement left is out
  if (game.started && !game.over && game.players && game.players[ME] && !myCountries().length) youDied();

  // settlements under fire don't regrow: each side only grows on the share of its capacity that isn't being shelled
  for (const c of game.countries) c.fireCap = 0;
  for (const n of game.nations) n.fireCap = 0;
  for (const b of game.buildings) if (underFire(b)) { const who = countryAt(b.i) || nationAt(b.i); if (who) who.fireCap += settlementCap(b); }
  const growing = who => who.cap > 0 ? clamp(1 - who.fireCap / who.cap, 0, 1) : 1;

  // every country produces into its own stockpile and regrows its own people
  let pop = 0;
  for (const c of game.countries) {
    if (!c.alive) continue;
    // power: solar first (free), burners fill the rest and burn wood for it. Machines get power first (short of it,
    // they all slow down evenly); whatever is left over fills the cities' powered housing: `perMW` people per spare
    // MW, up to capPow (every level past the first, summed), shared evenly between the cities.
    // The cities draw only for the people living in that powered housing, so the wood burns as they fill up.
    const P = c.pw, B = CFG.buildings, S = CFG.settlement, solar = P.solar * B.solar.gen, burnMax = P.burners * B.burner.gen;
    // with no wood in stock, the burners can only burn what the loggers bring in
    const burnCan = c.res.wood > 1 ? burnMax : Math.min(burnMax, (c.prod?.wood || 0) / CFG.power.burnerWood * B.burner.gen);
    // nuclear plants come next (a little uranium goes a long way); with none in stock, only what the mines bring in
    const nukeMax = (P.nukes || 0) * B.nuclear.gen, U = CFG.power.nukeUranium;
    const nukeCan = (c.res.uranium || 0) > 0.05 ? nukeMax : Math.min(nukeMax, (c.prod?.uranium || 0) / U * B.nuclear.gen);
    // fusion plants before them: a trickle of helium-3 makes the most of all
    const fusMax = (P.fusions || 0) * B.fusion.gen, HE = CFG.power.fusionHelium;
    const fusCan = (c.res.helium || 0) > 0.01 ? fusMax : Math.min(fusMax, (c.prod?.helium || 0) / HE * B.fusion.gen);
    const spare = Math.max(0, solar + fusCan + nukeCan + burnCan - P.need);
    c.powCap = Math.min(P.capPow, spare * S.perMW);
    const cityMW = clamp(c.people - c.capBase, 0, c.powCap) / S.perMW;   // power the cities use right now
    let fromFus = Math.min(Math.max(0, P.need + cityMW - solar), fusCan);
    let burnHe = fusMax ? fromFus / B.fusion.gen * HE : 0;   // helium-3 per second
    if (burnHe * dt > (c.res.helium || 0)) { const k = burnHe ? (c.res.helium || 0) / (burnHe * dt) : 0; burnHe *= k; fromFus *= k; }
    c.res.helium = Math.max(0, (c.res.helium || 0) - burnHe * dt);
    let fromNuke = Math.min(Math.max(0, P.need + cityMW - solar - fromFus), nukeCan);
    let burnU = nukeMax ? fromNuke / B.nuclear.gen * U : 0;   // uranium per second
    if (burnU * dt > (c.res.uranium || 0)) { const k = burnU ? (c.res.uranium || 0) / (burnU * dt) : 0; burnU *= k; fromNuke *= k; }
    c.res.uranium = Math.max(0, (c.res.uranium || 0) - burnU * dt);
    let fromBurn = Math.min(Math.max(0, P.need + cityMW - solar - fromFus - fromNuke), burnMax);
    let burn = burnMax ? fromBurn / B.burner.gen * CFG.power.burnerWood : 0;   // wood per second
    if (burn * dt > c.res.wood) { const k = burn ? c.res.wood / (burn * dt) : 0; burn *= k; fromBurn *= k; }
    c.res.wood -= burn * dt;
    const made = solar + fromFus + fromNuke + fromBurn;
    c.sat = P.need > 0 ? Math.min(1, made / P.need) : 1;
    c.mw = { gen: Math.min(P.need + cityMW, made), max: solar + burnMax + nukeMax + fusMax, need: P.need + cityMW, burn, burnU, burnHe, nuke: fromNuke, fusion: fromFus,
             machines: P.need, city: Math.max(0, Math.min(cityMW, made - P.need)) };
    c.cap = c.capBase + c.powCap;
    if (c.tier + 1 < TITLE_TIERS.length && c.cap >= TITLE_TIERS[c.tier + 1].cap) retitle(c);
    c.store = {};                                  // how much of each resource this country can hold
    for (const r in CFG.storage) c.store[r] = CFG.storage[r].base + CFG.storage[r].city * P.cityStore + (P.depot[r] || 0);
    if (isCheater(c.player)) for (const r in c.store) { c.store[r] = 99999; c.res[r] = 99999; }   // the ?cheat link: never runs out
    c.staff = P.workers > 0 ? Math.min(1, c.people / P.workers) : 1;   // too few people: collectors slow down
    for (const t of DEP_TYPES) {
      const r = DEP_RES[t];
      const prod = (P.colDep[t] * c.staff + P.rigDep[t] * CFG.power.rigMult * c.sat) * CFG.prodPerTile[t];
      c.res[r] = (c.res[r] || 0) + Math.max(0, Math.min(prod * dt, c.store[r] - (c.res[r] || 0)));   // it only piles up as far as the country can store it
      c.rates[r] = prod - (r === 'wood' ? burn : r === 'uranium' ? burnU : r === 'helium' ? burnHe : 0);
      (c.prod || (c.prod = {}))[r] = prod;
    }
    // fuel: ice drills make it as fast as their power allows and pipe it to the launch pads' tanks. No pad, nowhere to put it.
    stepRockets(c, dt);                            // builds the rockets, and the ice drills pump fuel into them
    stepDocks(c, dt);                              // builds warships a slice at a time, and refuels them
    if (c.cap > 0 && c.people < c.cap) {
      c.growth = (CFG.growthRate * c.people * (1 - c.people / c.cap) + CFG.growthBase) * growing(c);
      c.people = Math.min(c.cap, c.people + c.growth * dt);
    } else if (c.people > Math.max(c.cap, crewOf(c)) + 0.5) {   // more people than its housing (or crew) holds
      const keep = Math.max(c.cap, crewOf(c));
      c.growth = -(c.people - keep) * CFG.settlement.shrink - 0.05;
      c.people = Math.max(keep, c.people + c.growth * dt);
    } else c.growth = 0;
    pop += c.people;
  }
  for (const st of game.orbitals) pop += st.people;   // people living in space count too
  for (const c of game.countries) if (c.alive && c.box[1] >= MOON_Y0 && !landedMoon(c.player)) {   // first land on the Moon
    (game.moonIn || (game.moonIn = []))[c.player] = 1;
    if (c.player === ME) checkUnlocks();
  }
  if (game.peaks) {                               // a shared world: every player's people and peak, each on their own
    const pp = [];
    for (const c of game.countries) if (c.alive) pp[c.player] = (pp[c.player] || 0) + c.people;
    for (const st of game.orbitals) { const h = liveCountry(st.home ?? -1), p = h ? h.player : st.player ?? 0; pp[p] = (pp[p] || 0) + st.people; }
    for (let p = 0; p < pp.length; p++) if ((pp[p] || 0) > (game.peaks[p] || 0) + 0.5) game.peaks[p] = pp[p];
    game.population = pp[ME] || 0;
    if ((game.peaks[ME] || 0) > game.peakPop) { game.peakPop = game.peaks[ME]; checkUnlocks(); }
  } else {
    game.population = pop;
    if (pop > game.peakPop + 0.5) { game.peakPop = pop; checkUnlocks(); }
  }

  for (const p of game.pushes) stepPush(p, dt);
  gunStep(dt);
  for (const r of game.raids) stepRaid(r, dt);
  game.raids = game.raids.filter(r => !r.done);
  for (const p of game.pushes) if (p.done && p.budget > 0) { const c = liveCountry(p.country); if (c) c.people += p.budget; }
  game.pushes = game.pushes.filter(p => !p.done);
  for (const e of game.expeditions) stepExpedition(e, dt);
  game.expeditions = game.expeditions.filter(e => !e.done);
  game.smoke = game.smoke || [];
  for (const m of game.missiles) {
    const t0 = m.t, big = isRocketShot(m.w), every = 0.05;   // a mortar shell: a puff of its trail every `every` seconds
    m.t += dt / m.dur;
    m.puff = (m.puff || 0) + dt;
    // (a missile's or a nuke's trail is drawing only, kept on this screen alone: see drawRocketTrails)
    for (let n = 0; !big && m.puff >= every && n < 30; n++) {
      m.puff -= every;
      const f = flight(m, Math.min(1, t0 + (m.t - t0) * (1 - m.puff / Math.max(dt, 1e-6))));
      addSmoke(f.x, f.y, f.s, f.H, big, { hot: big ? 1 : 0.4 });
    }
    if (m.t >= 1) { m.done = true; if (m.ship != null && shotInSpace(m)) continue; explode(m.x1, m.y1, m); continue; }
    // air defense gets its chance in the back half of the flight, once the shot is coming down near its target
    const f = flight(m, m.t);
    if (m.t > 0.45 && m.ship == null && Math.hypot(f.x - m.x1, f.y - m.y1) <= CFG.airDefense.range * 1.5) tryIntercept(m);
  }
  for (const p of game.smoke) { p.t += dt / p.life; p.x += p.vx * dt; p.y += p.vy * dt; }
  game.smoke = game.smoke.filter(p => p.t < 1);
  for (const tr of game.tracers) tr.t += dt / 0.5;
  game.tracers = game.tracers.filter(tr => tr.t < 1);
  game.missiles = game.missiles.filter(m => !m.done);
  for (const b of game.blasts) b.t += dt / b.life;
  game.blasts = game.blasts.filter(b => b.t < 1);
  for (const sc of game.scorch) sc.t += dt / 45;
  game.scorch = game.scorch.filter(sc => sc.t < 1);
  for (const f of game.fallout || []) f.t += dt / 120;   // the glow of a nuclear crater fades over two minutes
  if (game.fallout) game.fallout = game.fallout.filter(f => f.t < 1);
  if (game.flash) game.flash = Math.max(0, game.flash - dt / 1.2);
  aiTimer += dt; aiFireTimer += dt;
  if (aiFireTimer > 0.5) {
    aiFireTimer = 0; aiFire(); yourMortars();
    for (const b of game.buildings) if (b.dmg) b.dmg = Math.max(0, b.dmg - 0.5 / CFG.hp.repairSec);   // damage mends slowly
  }
  if (aiTimer > CFG.ai.think) { aiTimer = 0; for (const n of game.nations) aiThink(n); }
  stepTruces();
  // AI nations mine iron (the tiles their camps work, plus a trickle) into the same kind of capped store as yours
  for (const n of game.nations) {
    if (!n.alive) continue;
    const have = n.iron ?? CFG.iron.aiStart, cap = n.ironCap || CFG.storage.iron.base;
    n.ironRate = (n.ironTiles || 0) * CFG.prodPerTile.iron + CFG.iron.aiTrickle;
    n.iron = Math.max(have, Math.min(cap, have + n.ironRate * dt));
  }
  // AI nations regrow toward their capacity
  for (const n of game.nations) {
    if (!n.alive || n.people >= n.cap) { n.growth = 0; continue; }
    n.growth = (CFG.growthRate * n.people * (1 - n.people / n.cap) + CFG.growthBase) * CFG.ai.growth * growing(n);
    n.people = Math.min(n.cap, n.people + n.growth * dt);
  }
  syncCityPop();                                   // every city's own people, in step with the totals
  for (const L of game.links) {
    const speed = linkSpeed(L);
    const A = countryAt(L.a), B = countryAt(L.b);
    if (L.out) {                                   // goods left waiting at a stop by the old sharing rule (older saves): hand them back
      for (const r of CARGO_RES) { if (A) A.res[r] += L.out.a[r] || 0; if (B) B.res[r] += L.out.b[r] || 0; }
      L.out = null;
    }
    if (L.cargo === undefined) loadAt(L, L.dir > 0 ? A : B, L.dir > 0 ? B : A);   // a new link loads at its first stop
    if (L.kind === 'rocket' && L.t <= 0 && L.dir > 0) {   // a shuttle at its home pad leaves only on a full tank of that pad's fuel
      const p = buildingAt(L.a), go = p && p.type === 'pad' && ferrying(p) && !p.paused && p.rocket && p.rocket.fuel >= CFG.rocket.tank - 1e-6;
      if (!go) { if (L.cargo) unloadAt(L, A); L.wait = true; continue; }   // (goods wait in the country, not aboard)
      p.rocket.fuel = 0;
      if (L.wait || !L.cargo) { if (L.cargo) unloadAt(L, A); loadAt(L, A, B); }
      L.wait = false;
      floatText(L.a % W + 0.5, ((L.a / W) | 0) - 1.5, 'Supply shuttle away', '#f2c14e');
    }
    L.t += speed * dt * L.dir;
    const end = L.path.length - 1;
    if (L.t >= end) { L.t = end; L.dir = -1; unloadAt(L, B); loadAt(L, B, A); }
    else if (L.t <= 0) { L.t = 0; L.dir = 1; unloadAt(L, A); loadAt(L, A, B); }
  }
  stepDemand(dt);
  for (const f of game.flights) stepFlight(f, dt);
  stepLasers(dt);                                  // warships' lasers: the Shock Furrow
  for (const st of game.orbitals) stepOrbit(st, dt);
  stepSupplyRuns(dt);
  if (game.flights.some(f => f.done)) game.flights = game.flights.filter(f => !f.done);
  for (const f of game.floats) f.t += dt;
  game.floats = game.floats.filter(f => f.t < 2.4);
  stepPops(dt);
}

// one sim step as nobody in particular (commands are applied as their player, before a step)
const simTick = dt => asPlayer(SYS, () => tick(dt));
// Caches that some sim steps read (which tiles are served, harvested, planned): in a shared world every screen drops
// and rebuilds them at the same moment (whenever someone joins), so a fresh copy of the world steps like the old one.
function resetSimCaches() {
  scarCraters();                                  // (a shared world just joined: its craters on this screen too)
  landFull = true;
  planCache = { key: null, val: null };
  recomputeBuildings();
  roadsDirty = true; pipesDirty = true;
}

// ---------- saving ----------
let noSave = false;
// Cheats, for playing around, from the link: ?cheat (unlimited resources, every building unlocked) and
// ?garrison=500000 (that many more people in your biggest city; with &nation=Name in that nation's instead).
// They run as a command like any other, so in a shared world every screen applies them (see cheatAs).
const isCheater = pid => !!(game.cheaters && game.cheaters.includes(pid));
function cheatAs(pid, cmd) {
  const say = t => { if (pid === ME) setTimeout(() => alert(t), 300); };   // a pop-up, on the cheater's screen only
  const n = Math.max(0, Math.min(1e7, +cmd.n || 0)), key = String(cmd.nation || '').trim().toLowerCase();
  const done = [];
  const biggest = L => L.sort((a, b) => settlementCap(b) - settlementCap(a))[0];
  // &nation= may name a player's country (yours or a friend's): then it, and its player, get the people and cheats
  const pc = key && key !== 'me' ? game.countries.find(c => c.alive && c.tiles && (c.short.toLowerCase().includes(key) || c.full.toLowerCase().includes(key))) : null;
  const tp = pc ? pc.player : pid;                 // the player the cheats are for
  if (cmd.god) {
    if (!game.cheaters) game.cheaters = [];
    if (!game.cheaters.includes(tp)) game.cheaters.push(tp);
    done.push(`unlimited resources and every building unlocked for ${pc ? pc.full : 'you'}`);
    // and a nuclear silo, ready to fire, in that country (or your biggest)
    const C = pc || myCountries(pid).sort((a, b) => b.tiles - a.tiles)[0];
    if (C && !game.buildings.some(b => b.type === 'nuke' && countryOf[b.i] === C.id)) {
      let spot = -1, bd = Infinity;
      for (let t = 0; t < N; t++) {
        if (countryOf[t] !== C.id || !owner[t] || building[t] || depositOf[t] >= 0) continue;
        const d = (t % W - C.lx) ** 2 + (((t / W) | 0) - C.ly) ** 2;
        if (d > 9 && d < bd) { bd = d; spot = t; }
      }
      if (spot >= 0) { placeBuilding(spot, 'nuke'); done.push(`a nuclear silo in ${C.short} (K to aim)`); }
    }
  }
  if (n > 0 && key && key !== 'me' && !pc) {
    const nat = game.nations.find(q => q.alive && (q.full.toLowerCase().includes(key) || q.short.toLowerCase().includes(key)));
    const city = nat && biggest(allCities().filter(b => aiOf[b.i] === nat.id + 1));
    if (!city) done.push(nat ? `${nat.full} has no city` : `no nation called "${cmd.nation}" here (nations: ${game.nations.filter(q => q.alive).map(q => q.short).join(', ')})`);
    else {
      city.garrison = (city.garrison || 0) + n; recomputeNations();
      city.pop = (city.pop || 0) + n; nat.people = Math.min(nat.cap, nat.people + n);
      done.push(`${fmtNum(n)} more people in ${nat.full}'s ${cityName(city)}`);
    }
  }
  let home = null;
  if (cmd.fresh) {                                 // &fresh: a small new country of yours on free land far from everyone
    home = foundHome(pid);
    done.push(home ? 'a small new country far from everyone' : 'no free land left for a new country');
    if (home && pid === ME) { game.active = home.id; cam.x = home.lx; cam.y = home.ly; }
  }
  const homeCity = home && allCities().find(b => countryOf[b.i] === home.id);
  if (n > 0 && (pc || !(key && key !== 'me'))) {
    let city = homeCity || biggest(allCities().filter(b => pc ? countryOf[b.i] === pc.id && owner[b.i] : owner[b.i] === pid + 1));
    if (!city) {                                   // no city left: a small one, in the middle of your biggest country
      const C = myCountries(pid).sort((a, b) => b.tiles - a.tiles)[0];
      let spot = -1, bd = Infinity;
      if (C) for (let t = 0; t < N; t++) {
        if (owner[t] !== pid + 1 || countryOf[t] !== C.id || building[t] || depositOf[t] >= 0) continue;
        const d = (t % W - C.lx) ** 2 + (((t / W) | 0) - C.ly) ** 2;
        if (d < bd) { bd = d; spot = t; }
      }
      if (spot >= 0) { placeBuilding(spot, 'settlement'); city = buildingAt(spot); done.push('a new Village'); }
    }
    if (!city) done.push("no land of yours to put a city on");
    else {
      city.garrison = (city.garrison || 0) + n;
      recomputeBuildings();
      const C = countryAt(city.i);
      city.pop = (city.pop || 0) + n; if (C) C.people = (C.people || 0) + n;
      done.push(`${fmtNum(n)} more people in ${pc ? pc.full + "'s" : 'your'} ${cityName(city)}`);
      if (pid === ME) { cam.x = city.i % W + 0.5; cam.y = ((city.i / W) | 0) + 0.5; if (C) game.active = C.id; }
    }
  }
  const nm = String(cmd.name || '').replace(/[<>&"]/g, '').trim().slice(0, 24);
  if (nm) {                                        // &name=: your country (the one holding your biggest city) is called that
    const city = homeCity || biggest(allCities().filter(b => owner[b.i] === pid + 1));
    const C = home || (city && countryAt(city.i)) || myCountries(pid)[0];
    if (C) { const old = C.short; C.short = nm; C.full = C.full.includes(old) ? C.full.replace(old, nm) : nm; game.landDirty = true; done.push(`your country is now called ${nm}`); }
  }
  if (pid === ME || tp === ME) { checkUnlocks(); refreshBuildBar(); }
  say(done.length ? `Cheat: ${done.join('; ')}.` : 'Cheat: nothing to do. Use ?cheat and/or ?garrison=500000');
}
// the link's cheat, sent once this screen has an empire (a friend's screen: once it has joined the shared world)
function sendLinkCheat() {
  const go = () => {
    if (!myCountries(ME).length) return setTimeout(go, 1000);
    act({ t: 'cheat', god: params.has('cheat'), n: +params.get('garrison') || 0, nation: params.get('nation') || '', name: params.get('name') || '', fresh: params.has('fresh') });
    const u = new URL(location.href); for (const k of ['cheat', 'garrison', 'nation', 'name', 'fresh']) u.searchParams.delete(k);
    history.replaceState(null, '', u);            // done once: reloading won't do it again
  };
  setTimeout(go, NET.on ? 3000 : 800);
}
// what a building remembers across a reload besides where it is: its tallies, and a launch pad's rocket and pause
const KEPT = ['shots', 'stops', 'killed', 'rocket', 'paused', 'supply', 'launch', 'up', 'pop', 'garrison', 'harm', 'ship'];
function keptState(b) {
  let out = null;
  for (const k of KEPT) if (b[k]) (out || (out = {}))[k] = k === 'rocket' ? { iron: b.rocket.iron, fuel: b.rocket.fuel } : k === 'ship' ? { ...b.ship } : b[k];
  return out;
}
function saveGame() {
  if (noSave || !game.started) return;
  try {
    // territory as runs of one code per tile: 0 = nobody, +k = country k-1 (its player is saved with it), -k = AI nation k-1
    // (a tight loop over a million tiles: this is nearly all of the save's cost, so keep it lean)
    const runs = [], o = owner, co = countryOf, ai = aiOf;
    let prev = 0, count = 0;
    for (let i = 0; i < N; i++) {
      const v = o[i] ? co[i] + 1 : 0 - ai[i];
      if (v === prev) { count++; continue; }
      if (count) runs.push(prev, count);
      prev = v; count = 1;
    }
    runs.push(prev, count);
    // people and supplies still out on a push or expedition go back home in the save
    const back = game.countries.map(() => ({ people: 0, wood: 0, stone: 0, iron: 0, uranium: 0, helium: 0 }));
    for (const q of game.pushes) { const c = liveCountry(q.country); if (c) back[c.id].people += q.budget; }
    for (const e of game.expeditions) { const c = liveCountry(e.from); if (c) { back[c.id].people += e.n; for (const r in e.kit) back[c.id][r] += e.kit[r]; } }
    const data = {
      v: SAVE_V, lv: 1, mv: game.moonV, seed: SEED, savedAt: Date.now(), time: game.time, active: game.active, peakPop: game.peakPop,
      sendPct: game.sendPct, unlocked: [...game.unlocked], hotbar: game.hotbar, barUsed: game.barUsed, useTick: game.useTick, seenTech: [...game.seenTech],
      countries: game.countries.map(c => ({ player: c.player, short: c.short, full: c.full, tier: c.tier, moon: c.moon, alive: c.alive, mergedInto: c.mergedInto,
        people: c.people + back[c.id].people, res: { wood: c.res.wood + back[c.id].wood, stone: c.res.stone + back[c.id].stone, iron: c.res.iron + back[c.id].iron, uranium: (c.res.uranium || 0) + back[c.id].uranium, helium: (c.res.helium || 0) + back[c.id].helium } })),
      nations: game.nations.map(n => ({ people: n.people, alive: n.alive, hostile: !!n.hostile, iron: n.iron ?? CFG.iron.aiStart, hitBy: n.hitBy || null })),
      truces: game.truces, truceCool: game.truceCool, truceBroken: game.truceBroken, pwar: game.pwar,
      buildings: game.buildings.map(b => { const x = keptState(b); return x ? [b.i, b.type, b.ready || 0, x] : [b.i, b.type, b.ready || 0]; }),
      links: game.links.map(L => ({ kind: L.kind, a: L.a, b: L.b, path: L.path, t: L.t, dir: L.dir, cargo: L.cargo || null, to: L.to ?? -1, out: L.out || null })),
      routes: game.routes,
      bridges: game.bridges.map(br => [br.s, br.b, br.len, br.tiles]),
      rockets: game.buildings.filter(b => b.type === 'pad' && (b.rocket || b.paused)).map(b => [b.i, b.rocket ? b.rocket.iron : -1, b.rocket ? b.rocket.fuel : 0, b.paused ? 1 : 0]),
      flights: game.flights.filter(f => !f.done).map(f => [f.x, f.y, f.vx, f.vy, f.a, f.fuel, f.landed ? 1 : 0, f.everOrbit ? 1 : 0, f.n, f.throttle, f.pad ?? null, f.home ?? null,
        f.over || 0, f.h || 0, f.vh || 0, f.gx ?? null, f.gy ?? null, f.gvx || 0, f.gvy || 0, f.left ? 1 : 0, f.crew || 0, f.kit || null,
        f.ship ? [f.sn, f.hp ?? 1, f.dock ?? null, +(f.heat || 0).toFixed(3)] : null]),
      orbitals: game.orbitals.map(st => [st.n, st.x, st.y, st.vx, st.vy, st.home, st.pad, st.people, st.level, st.res.wood, st.res.stone, st.res.iron, st.runs]),
      supplyRuns: game.supplyRuns.map(r => [r.st, r.t, r.T, r.fx, r.fy, r.cargo.people, r.cargo.wood, r.cargo.stone, r.cargo.iron]),
      runs, cam: { x: cam.x, y: cam.y, zoom: cam.zoom },
      players: game.players || null, peaks: game.peaks || null, rs: game.rs ?? null, cheaters: game.cheaters || null, nuked: game.nuked || null, boiled: game.boiled || null, moonIn: game.moonIn || null, shipN: game.shipN || 0,   // a shared world's players
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    game.savedAt = game.time;
  } catch (e) { console.warn('Autosave failed', e); }
}
// lay a save over the freshly generated (same seed, so same) world
function loadGame(sv) {
  // refuse a save that doesn't fit this version of the game (map size, building types), before touching anything
  let tiles = (sv.runs || []).reduce((a, v, k) => (k % 2 ? a + v : a), 0);
  if (tiles === ND) { sv.runs.push(0, N - ND); tiles = N; }   // (saved before the Moon had tiles: its rows are nobody's)
  if (tiles !== N || !Array.isArray(sv.countries) || !sv.countries.length || !Array.isArray(sv.links) ||
      !Array.isArray(sv.buildings) || sv.buildings.some(b => !CFG.buildings[b[1]])) throw new Error('save does not fit this version');
  matchMoon(sv.mv);                                // (saved before the Moon's ores moved: its old ones)
  owner.fill(0); countryOf.fill(-1); aiOf.fill(0); building.fill(0); frontier.clear(); pfront.clear();
  game.buildings = []; game.stations.length = 0; game.ports.length = 0; game.countries = []; game.ownedCount = 0;
  for (const sc of sv.countries) {
    const c = newCountry({ people: sc.people, res: sc.res, player: sc.player || 0 });   // (saves from before players: all yours)
    Object.assign(c, { short: sc.short, full: sc.full, tier: sc.tier, moon: sc.moon, alive: sc.alive, mergedInto: sc.mergedInto });
  }
  game.nations.forEach((n, k) => { const sn = sv.nations[k]; if (sn) { n.people = sn.people; n.alive = sn.alive; n.hostile = !!sn.hostile; if (sn.iron != null) n.iron = sn.iron; if (sn.hitBy) n.hitBy = sn.hitBy; } });
  game.truces = Array.isArray(sv.truces) ? sv.truces : []; game.truceCool = sv.truceCool || {}; game.truceBroken = sv.truceBroken || {}; game.pwar = sv.pwar || {}; game.offers = [];   // (saves from before truces: none)
  let i = 0;
  for (let k = 0; k < sv.runs.length; k += 2) {
    const v = sv.runs[k], n = sv.runs[k + 1];
    for (let j = 0; j < n; j++, i++) {
      if (v > 0) { owner[i] = game.countries[v - 1].player + 1; countryOf[i] = v - 1; game.ownedCount++; } else if (v < 0) aiOf[i] = -v;
    }
  }
  for (const [bi, type, ready, kept] of sv.buildings) {
    placeBuilding(bi, type);
    const nb = game.buildings[game.buildings.length - 1];
    if (ready) nb.ready = ready;
    if (kept) for (const k of KEPT) if (kept[k] !== undefined) nb[k] = kept[k];
  }
  if (!sv.lv) {
    // a save from before city levels, when spare power quietly added housing to every settlement: a settlement in a
    // country with power gets level 2, so its powered homes don't vanish
    const powered = new Set();
    for (const b of game.buildings) if ((b.type === 'burner' || b.type === 'solar') && owner[b.i]) powered.add(countryOf[b.i]);
    for (const b of game.buildings) if (b.type === 'settlement' && owner[b.i] && powered.has(countryOf[b.i])) b.up = 2;
  }
  game.orbitals = (sv.orbitals || []).map(([n, x, y, vx, vy, home, pad, people, level, wood, stone, iron, runs]) =>
    ({ orbital: true, n, x, y, vx, vy, home, pad, people, level, res: { wood, stone, iron }, runs, a: 0 }));
  stationCount = Math.max(0, ...game.orbitals.map(st => st.n));
  game.supplyRuns = (sv.supplyRuns || []).map(([st, t, T, fx, fy, people, wood, stone, iron]) => ({ st, t, T, fx, fy, cargo: { people, wood, stone, iron } }));
  game.flights = (sv.flights || []).map(([x, y, vx, vy, a, fuel, landed, everOrbit, n, throttle, pad, home, over, h, vh, gx, gy, gvx, gvy, left, crew, kit, sh]) => {
    const inside = Math.hypot(x - DISK.cx, y - DISK.cy) < DISK.R;
    if (over == null) { over = inside ? FLY_HOME : 0; h = landed ? 0 : inside ? 30 : 0; vh = 0; }   // (saved before rockets flew over the ground)
    return { x, y, vx, vy, a, fuel, throttle: throttle ?? 1, engine: false, pad, home, over, h, vh, gx, gy, gvx, gvy, crew: crew || 0, kit: kit || { wood: 0, stone: 0, iron: 0 },
      landed: !!landed, left: left != null ? !!left : !inside, orbit: false, everOrbit: !!everOrbit, t: 10, trail: [[x, y]], n: n || ++rocketCount,
      player: liveCountry(home ?? -1)?.player ?? 0, ...(sh ? { ship: true, sn: sh[0], hp: sh[1], dock: sh[2], heat: sh[3] || 0 } : {}) };
  });
  rocketCount = Math.max(rocketCount, ...game.flights.map(f => f.n), 0);
  for (const [bi, iron, fuel, paused] of sv.rockets || []) {   // rockets being built or waiting on their pads
    const b = buildingAt(bi);
    if (!b || b.type !== 'pad') continue;
    if (iron >= 0) b.rocket = { iron, fuel };
    if (paused) b.paused = true;
  }
  game.links = sv.links;
  game.routes = Array.isArray(sv.routes) ? sv.routes : [];
  clearBridges();
  for (const [s, b, len, tiles] of sv.bridges || []) addBridge({ s, b, len, tiles });
  for (let t = 0; t < N; t++) {
    if (!owner[t]) continue;
    const x = t % W, y = (t / W) | 0;
    for (const [dx, dy] of DIRS4) {
      if (!inb(x + dx, y + dy)) continue;
      const n = idx(x + dx, y + dy);
      if (!owner[n] && isLand(n)) frontier.add(n);
      else if (owner[n] && owner[n] !== owner[t]) pfront.add(t);
    }
  }
  Object.assign(game, { time: sv.time, active: sv.active, peakPop: sv.peakPop, unlocked: new Set(sv.unlocked) });
  if (sv.hotbar) {                                 // keep the 2 most recently used builds that aren't one of the fixed three
    const used = sv.barUsed || sv.hotbar.map((t, k) => 10 - k);
    const recent = sv.hotbar.map((t, k) => ({ t, u: used[k] || 0 })).filter(o => o.t && CFG.buildings[o.t] && !FIXED_SLOTS.includes(o.t))
      .sort((a, b) => b.u - a.u).slice(0, 2);
    const slot = t => (t && CFG.buildings[t] && !CFG.buildings[t].vehicle ? t : null);   // trucks and boats launch from their card now
    if (sv.hotbar.length === 5) game.hotbar = [...FIXED_SLOTS, slot(sv.hotbar[3]), slot(sv.hotbar[4])];   // already the new bar: same places
    else game.hotbar = [...FIXED_SLOTS, recent[0] ? recent[0].t : null, recent[1] ? recent[1].t : null];
    game.barUsed = sv.hotbar.length === 5 && sv.barUsed ? sv.barUsed : [0, 0, 0, 2, 1];
    game.useTick = Math.max(2, sv.useTick || 0);
    for (const k of [3, 4]) if (!game.hotbar[k]) game.hotbar[k] = BAR_START.find(t => !game.hotbar.includes(t)) || null;   // an empty slot gets a starter
  }
  game.seenTech = new Set(sv.seenTech || sv.unlocked);   // from before NEW tags: nothing is new
  if (sv.cheaters) game.cheaters = sv.cheaters;
  game.nuked = Array.isArray(sv.nuked) ? sv.nuked : [];
  game.boiled = Array.isArray(sv.boiled) ? sv.boiled : [];
  game.moonIn = Array.isArray(sv.moonIn) ? sv.moonIn : [];
  game.shipN = Math.max(sv.shipN || 0, ...game.buildings.map(b => (b.ship && b.ship.n) || 0));
  scarCraters();                                   // the nuked wasteland, and the deposits it took
  if (sv.players) { game.players = sv.players; game.peaks = sv.peaks || [sv.peakPop]; game.rs = sv.rs || 1; }
  scanNationTiles();
  buildFronts();
  recomputeNetwork();
  fillLayer.img.data.fill(0); borderLayer.img.data.fill(0);
  for (let t = 0; t < N; t++) if (owner[t] || aiOf[t]) paintTerr(t);
  markDirty(fillLayer, 0, 0); markDirty(fillLayer, W - 1, H - 1); markDirty(borderLayer, 0, 0); markDirty(borderLayer, W - 1, H - 1);
  if (!game.countries.some(c => c.alive && c.tiles)) throw new Error('save has no living country');
  if (sv.cam) Object.assign(cam, sv.cam);
  game.savedAt = game.time;
}
function newGame() {
  noSave = true;                                   // don't let the unload autosave bring the old game back
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* storage blocked: nothing to clear */ }
  location.search = '';
}

