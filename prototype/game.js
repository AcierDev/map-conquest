'use strict';
/*
 * Runs the game. Loaded last: init() at the bottom starts it.
 * tick(), one step of the world; applyCommand(), everything a player can order; saving and loading; start() and the loop
 * that steps and draws. Everything else is in the files named for it: see the list in CLAUDE.md.
 */

// Not all of the files above this one in index.html loaded: the loading screen says so (see there), and nothing starts.
// (No loadTrouble at all: a page from before the game was split into files, kept by the browser, got this new file.)
if (typeof loadTrouble === 'undefined') document.getElementById('loading').textContent = 'The game has just been updated. Please reload the page.';
if (loadTrouble) throw new Error(`The game doesn't start: ${loadTrouble}`);

// ======================================================================
// simulation tick
// ======================================================================
let netTimer = 0, landTimer = 0, fireTimer = 0;
function tick(dt) {
  game.time += dt;
  netTimer += dt;
  landTimer += dt;
  // (Both recounts look at the whole world, so a stream of changes is counted together, the first of them at once: a war
  // can cut a tile loose on every step. Pieces cut off in a fight, netDirty 2, wait up to a second: see playerLose.)
  if (game.netDirty && netTimer > (game.netDirty === 2 ? 1 : 0.25)) { recomputeNetwork(); netTimer = 0; landTimer = 0; }   // only when countries merge
  else if ((game.bldDirty && landTimer > 0.25) || (game.landDirty && landTimer > 0.3)) { recomputeBuildings(!game.bldDirty); landTimer = 0; }   // the border moved: settlements hold more (or less)
  regrowCities(dt);                                // damaged cities mend (if CFG.cityHp.regrow says so)
  stepRuins();                                     // ruins someone took come back as their city; plunder changes hands
  releaseCutLand(dt);                              // land cut off from all its owner's cities is let go
  checkEliminations();                             // an empire with no settlement left is out
  stepCapitals();                                  // each player's biggest city is their capital (it moves when outgrown or lost)
  if (game.started && !game.over && game.players && game.players[ME] && !myCountries().length) youDied();

  // settlements under fire don't regrow: each side only grows on the share of its capacity that isn't being shelled
  for (const c of game.countries) c.fireCap = 0;
  for (const b of game.buildings) if (underFire(b)) { const who = countryAt(b.i); if (who) who.fireCap += settlementCap(b); }
  const growing = who => who.cap > 0 ? clamp(1 - who.fireCap / who.cap, 0, 1) : 1;

  // every country produces into its own stockpile and regrows its own people
  let pop = 0;
  for (const c of game.countries) {
    if (!c.alive) continue;
    // power: solar first (free), burners fill the rest and burn wood for it. Machines get power first: mining rigs
    // before any other (short of it, the rigs slow down evenly; c.rsat), then the other machines share what the rigs
    // leave (they all slow down evenly; c.sat); whatever is left over fills the cities' powered housing: `perMW` people per spare
    // MW, up to capPow (every level past the first, summed), shared evenly between the cities.
    // The cities draw only for the people living in that powered housing, so the wood burns as they fill up.
    const P = c.pw, B = CFG.buildings, S = CFG.settlement, solar = P.solar * B.solar.gen, burnMax = P.burners * B.burner.gen;
    // with no wood in stock, the burners can only burn what the loggers bring in
    // charcoal power plants burn before the burners (a third less wood for each MW); with no wood in stock, the
    // loggers' wood goes to them first and the burners get what is left
    const charMax = (P.charcoals || 0) * B.charcoal.gen, CW = CFG.power.charcoalWood;
    const charCan = c.res.wood > 1 ? charMax : Math.min(charMax, (c.prod?.wood || 0) / CW * B.charcoal.gen);
    const burnCan = c.res.wood > 1 ? burnMax : Math.min(burnMax, Math.max(0, (c.prod?.wood || 0) - charCan / B.charcoal.gen * CW) / CFG.power.burnerWood * B.burner.gen);
    // nuclear plants come next (a little uranium goes a long way); with none in stock, only what the mines bring in
    const nukeMax = (P.nukes || 0) * B.nuclear.gen, U = CFG.power.nukeUranium;
    const nukeCan = (c.res.uranium || 0) > 0.05 ? nukeMax : Math.min(nukeMax, (c.prod?.uranium || 0) / U * B.nuclear.gen);
    // fusion plants before them: a trickle of helium-3 makes the most of all
    const fusMax = (P.fusions || 0) * B.fusion.gen, HE = CFG.power.fusionHelium;
    const fusCan = (c.res.helium || 0) > 0.01 ? fusMax : Math.min(fusMax, (c.prod?.helium || 0) / HE * B.fusion.gen);
    const need = P.need - idleDrillMW(c);          // the machines' power: every one, but ice drills with nothing to fill
    const spare = Math.max(0, solar + fusCan + nukeCan + charCan + burnCan - need);
    c.powCap = Math.min(P.capPow, spare * S.perMW);
    // power the cities use right now: the share of their powered housing that has people in it, of all it would draw full
    const cityMW = P.capReal > 0 ? clamp(c.people - c.capBase, 0, powPeople(c)) / P.capReal * P.capPow / S.perMW : 0;
    let fromFus = Math.min(Math.max(0, need + cityMW - solar), fusCan);
    let burnHe = fusMax ? fromFus / B.fusion.gen * HE : 0;   // helium-3 per second
    if (burnHe * dt > (c.res.helium || 0)) { const k = burnHe ? (c.res.helium || 0) / (burnHe * dt) : 0; burnHe *= k; fromFus *= k; }
    c.res.helium = Math.max(0, (c.res.helium || 0) - burnHe * dt);
    let fromNuke = Math.min(Math.max(0, need + cityMW - solar - fromFus), nukeCan);
    let burnU = nukeMax ? fromNuke / B.nuclear.gen * U : 0;   // uranium per second
    if (burnU * dt > (c.res.uranium || 0)) { const k = burnU ? (c.res.uranium || 0) / (burnU * dt) : 0; burnU *= k; fromNuke *= k; }
    c.res.uranium = Math.max(0, (c.res.uranium || 0) - burnU * dt);
    let fromChar = Math.min(Math.max(0, need + cityMW - solar - fromFus - fromNuke), charMax);
    let burnC = charMax ? fromChar / B.charcoal.gen * CW : 0;   // the charcoal plants' wood per second
    if (burnC * dt > c.res.wood) { const k = burnC ? c.res.wood / (burnC * dt) : 0; burnC *= k; fromChar *= k; }
    c.res.wood -= burnC * dt;
    let fromBurn = Math.min(Math.max(0, need + cityMW - solar - fromFus - fromNuke - fromChar), burnMax);
    let burn = burnMax ? fromBurn / B.burner.gen * CFG.power.burnerWood : 0;   // wood per second
    if (burn * dt > c.res.wood) { const k = burn ? c.res.wood / (burn * dt) : 0; burn *= k; fromBurn *= k; }
    c.res.wood -= burn * dt;
    const made = solar + fromFus + fromNuke + fromChar + fromBurn;
    // The grid can protect the mines or the other machines first. Cities take the remainder.
    const rigNeed = P.rigMW || 0, restNeed = Math.max(0, need - rigNeed);
    c.rsat = rigNeed > 0 ? clamp((made - (c.machinesFirst ? restNeed : 0)) / rigNeed, 0, 1) : 1;
    c.sat = restNeed > 1e-9 ? clamp((made - (c.machinesFirst ? 0 : rigNeed)) / restNeed, 0, 1) : c.rsat;
    c.mw = { gen: Math.min(need + cityMW, made), max: solar + burnMax + charMax + nukeMax + fusMax, need: need + cityMW, burn, burnC, burnU, burnHe, nuke: fromNuke, fusion: fromFus,
             machines: need, city: Math.max(0, Math.min(cityMW, made - need)),
             // (for the power bar: what it can make right now, fuel allowing, and what it needs to run every machine
             // and light all the cities' powered housing)
             can: solar + fusCan + nukeCan + charCan + burnCan, want: need + P.capPow / S.perMW };
    c.cap = c.capBase + powPeople(c);
    if (c.tier + 1 < TITLE_TIERS.length && c.cap >= TITLE_TIERS[c.tier + 1].cap) retitle(c);
    c.store = {};                                  // how much of each resource this country can hold
    for (const r in CFG.storage) c.store[r] = CFG.storage[r].base + CFG.storage[r].city * P.cityStore + (P.depot[r] || 0);
    if (isCheater(c.player)) for (const r in c.store) { c.store[r] = 99999; c.res[r] = 99999; }   // the ?cheat link: never runs out
    c.staff = P.workers > 0 ? Math.min(1, c.people / P.workers) : 1;   // too few people: collectors slow down
    runWorkshops(c, dt);
    for (const t of DEP_TYPES) {
      const r = DEP_RES[t];
      const prod = (P.colDep[t] * c.staff + P.rigDep[t] * CFG.power.rigMult * (t === 'helium' ? c.sat : c.rsat)) * CFG.prodPerTile[t] * toolYield(c, t);   // (helium: the extractors; the rest: rigs)
      c.res[r] = (c.res[r] || 0) + Math.max(0, Math.min(prod * dt, c.store[r] - (c.res[r] || 0)));   // it only piles up as far as the country can store it
      c.rates[r] = prod - (c.workCost?.[r] || 0) - (r === 'wood' ? burn + burnC : r === 'uranium' ? burnU : r === 'helium' ? burnHe : 0);
      (c.prod || (c.prod = {}))[r] = prod;
    }
    // fuel: ice drills make it as fast as their power allows and pipe it to the launch pads' tanks. No pad, nowhere to put it.
    stepRockets(c, dt);                            // builds the rockets, and the ice drills pump fuel into them
    stepDocks(c, dt);                              // builds warships a slice at a time, and refuels them
    c.settling = 0; c.growthShort = null;
    if (c.cap > 0 && c.people < c.cap) {
      c.growth = (CFG.growthRate * c.people * (1 - c.people / c.cap) + CFG.growthBase) * growing(c);
      c.growth = suppliedGrowth(c, c.growth, dt);
      c.people = Math.min(c.cap, c.people + c.growth * dt);
    } else if (c.people > Math.max(c.cap, crewOf(c)) + 0.5) {   // more people than its housing (or crew) holds
      const keep = Math.max(c.cap, crewOf(c));
      c.growth = -(c.people - keep) * CFG.settlement.shrink - 0.05;
      c.people = Math.max(keep, c.people + c.growth * dt);
    } else c.growth = 0;
    pop += c.people;
  }
  for (const c of game.countries) {                // first land on another world
    const w = c.alive ? countryWorld(c) : HOME;
    if (w === HOME || landedOn(w.key, c.player)) continue;
    (game.landed[c.player] || (game.landed[c.player] = {}))[w.key] = 1;
    if (c.player === ME) checkUnlocks();
  }
  // every player's people and peak, each on their own (AI players too: a solo world has them, and their people are
  // never yours). A world from before keeps the peak it had as yours.
  if (!game.peaks) { game.peaks = []; game.peaks[ME] = game.peakPop; }
  {
    const pp = [];
    for (const c of game.countries) if (c.alive) pp[c.player] = (pp[c.player] || 0) + c.people;
    for (let p = 0; p < pp.length; p++) if ((pp[p] || 0) > (game.peaks[p] || 0) + 0.5) game.peaks[p] = pp[p];
    game.population = pp[ME] || 0;
    if ((game.peaks[ME] || 0) > game.peakPop) { game.peakPop = game.peaks[ME]; checkUnlocks(); }
  }

  for (const p of game.pushes) stepPush(p, dt);
  gunStep(dt);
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
    if (m.ship != null) {                          // a shot at a warship: its proximity fuse, all along this step
      const a = flight(m, t0), b = flight(m, Math.min(1, m.t)), hit = shotNearShip(m, a.x, a.y, b.x, b.y, dt);
      if (hit) { shotBurstsOnShip(m, hit.f, a.x + (b.x - a.x) * hit.k, a.y + (b.y - a.y) * hit.k); continue; }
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
  stepSpaceShots(dt);
  for (const b of game.blasts) b.t += dt / b.life;
  game.blasts = game.blasts.filter(b => b.t < 1);
  for (const sc of game.scorch) sc.t += dt / 45;
  game.scorch = game.scorch.filter(sc => sc.t < 1);
  for (const f of game.fallout || []) f.t += dt / 120;   // the glow of a nuclear crater fades over two minutes
  if (game.fallout) game.fallout = game.fallout.filter(f => f.t < 1);
  if (game.flash) game.flash = Math.max(0, game.flash - dt / 1.2);
  fireTimer += dt;
  if (fireTimer > 0.5) {
    fireTimer = 0; yourMortars();
    for (const b of game.buildings) if (b.dmg) b.dmg = Math.max(0, b.dmg - 0.5 / CFG.hp.repairSec);   // damage mends slowly
  }
  if (game.bots && game.bots.length) botsStep(dt);  // AI players (aiplayer.js): they play countries like you do
  stepTruces();
  syncCityPop();                                   // every city's own people, in step with the totals
  for (const L of game.links) {
    const speed = linkSpeed(L);
    const A = countryAt(L.a), B = countryAt(L.b);
    if (L.out) {                                   // goods left waiting at a stop by the old sharing rule (older saves): hand them back
      for (const r of CARGO_RES) { if (A) A.res[r] += L.out.a[r] || 0; if (B) B.res[r] += L.out.b[r] || 0; }
      L.out = null;
    }
    if (L.cargo === undefined && !shuttleGrounded(L)) loadAt(L, L.dir > 0 ? A : B, L.dir > 0 ? B : A);   // a new link loads at its first stop
    if (L.kind === 'rocket' && L.t <= 0 && L.dir > 0) {   // a shuttle at its home pad leaves only on a full tank of that pad's fuel
      const p = buildingAt(L.a), go = p && p.type === 'pad' && ferrying(p) && !p.paused && p.rocket && p.rocket.fuel >= CFG.rocket.tank - 1e-6
        // (a pad that founded two colonies has a shuttle for each: the one that left longest ago has the tank, or the first would always be back for it)
        && !game.links.some(M => M !== L && M.a === L.a && shuttleGrounded(M) && (M.left ?? -1) < (L.left ?? -1));
      if (!go) { if (L.cargo) unloadAt(L, A); L.wait = true; continue; }   // (goods wait in the country, not aboard)
      p.rocket.fuel = 0; L.left = game.time;
      if (L.wait || !L.cargo) { if (L.cargo) unloadAt(L, A); loadAt(L, A, B); }
      L.wait = false;
      floatText(L.a % W + 0.5, ((L.a / W) | 0) - 1.5, 'Supply shuttle away', '#f2c14e', false, owner[L.a] - 1);
    }
    L.t += speed * dt * L.dir;
    const end = L.path.length - 1;
    if (L.t >= end) { L.t = end; L.dir = -1; unloadAt(L, B); loadAt(L, B, A); }
    else if (L.t <= 0) {
      L.t = 0; L.dir = 1; unloadAt(L, A); if (L.next != null) turnShuttle(L);
      // A shuttle loads at launch, after the pad has fuel. Until then the stock
      // is available at home and shouldn't appear as incoming at the colony.
      if (L.kind !== 'rocket') loadAt(L, A, countryAt(L.b));
    }
  }
  stepDemand(dt);
  for (const f of game.flights) stepFlight(f, dt);
  stepLasers(dt);                                  // warships' lasers: the Shock Furrow
  if (game.flights.some(f => f.done)) game.flights = game.flights.filter(f => !f.done);
  for (const f of game.floats) f.t += dt;
  game.floats = game.floats.filter(f => f.t < 2.4);
  stepPops(dt);
}

// one sim step as nobody in particular (commands are applied as their player, before a step)
const simTick = dt => guarded(() => asPlayer(SYS, () => game.lobby ? undefined : tick(dt)));   // (a new game waiting to start: the clock stands still)
// Caches that some sim steps read (which tiles are served, harvested, planned): in a shared world every screen drops
// and rebuilds them at the same moment (whenever someone joins), so a fresh copy of the world steps like the old one.
function resetSimCaches() {
  if (deposits.length !== baseDeps + (game.extraDeps || []).length) layExtraDeps();   // (a shared world just joined: the deposits laid in it so far, and its craters)
  scarCraters();
  findWalls();
  landFull = true;
  planCache = { key: null, val: null };
  recomputeBuildings();
  roadsDirty = true; pipesDirty = true;
}

// ---------- saving ----------
let noSave = false;
// Cheats, for playing around, from the link: ?cheat (unlimited resources, every building unlocked) and
// ?garrison=500000 (that many more people in your biggest city; with &nation=Name in that country's instead).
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
  if (n > 0 && key && key !== 'me' && !pc) done.push(`no country called "${cmd.nation}" here`);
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
// (rd: a weapon's reload length, for its reload bar; dmg: damage still mending; lvl: a turret's upgrades; hitAt: when a city was last hit)
const KEPT = ['district', 'order', 'industry', 'expanded', 'shots', 'stops', 'killed', 'rd', 'dmg', 'lvl', 'hitAt', 'rocket', 'paused', 'launch', 'up', 'pop', 'garrison', 'harm', 'ship', 'lord', 'loot', 'lootFrom', 'capital'];
function keptState(b) {
  let out = null;
  for (const k of KEPT) if (b[k]) (out || (out = {}))[k] = k === 'rocket' ? { iron: b.rocket.iron, fuel: b.rocket.fuel } : k === 'ship' ? { ...b.ship } : b[k];
  return out;
}
// territory as runs of one code per tile: 0 = nobody, +k = country k-1 (its player is saved with it).
// A tight loop over a million tiles is nearly all of the save's cost, so stretches of 16 unclaimed tiles are skipped in one
// go (read 4 at a time through a 32-bit view of the ownership map): the runs come out exactly as a tile-by-tile scan's.
function territoryRuns() {
  const runs = [], o = owner, co = countryOf;
  const o32 = o.BYTES_PER_ELEMENT === 1 && o.byteOffset % 4 === 0 ? new Uint32Array(o.buffer, o.byteOffset, N >> 2) : null;
  let prev = 0, count = 0;
  for (let i = 0; i < N;) {
    if (!prev && o32 && (i & 3) === 0 && i + 16 <= N) {
      const k = i >> 2;
      if (!(o32[k] | o32[k + 1] | o32[k + 2] | o32[k + 3])) { count += 16; i += 16; continue; }
    }
    const end = Math.min(N, i + 16);
    for (; i < end; i++) {
      const v = o[i] ? co[i] + 1 : 0;
      if (v === prev) { count++; continue; }
      if (count) runs.push(prev, count);
      prev = v; count = 1;
    }
  }
  runs.push(prev, count);
  return runs;
}
function saveGame() {
  if (noSave || !game.started) return;
  try {
    // territory as runs of one code per tile: 0 = nobody, +k = country k-1 (its player is saved with it)
    // (a tight loop over a million tiles: this is nearly all of the save's cost, so keep it lean)
    const runs = territoryRuns();
    // people and supplies still out on a push or expedition go back home in the save
    const back = game.countries.map(() => ({ people: 0, wood: 0, stone: 0, iron: 0, uranium: 0, helium: 0 }));
    for (const q of game.pushes) { const c = liveCountry(q.country); if (c) back[c.id].people += q.budget; }
    for (const e of game.expeditions) { if (e.done) continue; const c = liveCountry(e.from); if (c) { back[c.id].people += e.n; for (const r in e.kit) back[c.id][r] += e.kit[r]; } }
    const data = {
      v: SAVE_V, ladder: CFG.settlement.levels.length, seed: SEED, savedAt: Date.now(), time: game.time, active: game.active, peakPop: game.peakPop,
      sendPct: game.sendPct, unlocked: [...game.unlocked], bars: game.bars, useTick: game.useTick, seenTech: [...game.seenTech],
      countries: game.countries.map(c => ({ kits: c.kits, parts: c.parts, stockpile: c.stockpile, machinesFirst: c.machinesFirst, player: c.player, short: c.short, full: c.full, tier: c.tier, world: c.world, ask: c.ask, askCost: c.askCost, askPpl: c.askPpl || 0, used: c.used, orders: c.orders || null, supplyPlan: c.supplyPlan, alive: c.alive, mergedInto: c.mergedInto,
        people: c.people + back[c.id].people, res: { wood: c.res.wood + back[c.id].wood, stone: c.res.stone + back[c.id].stone, iron: c.res.iron + back[c.id].iron, uranium: (c.res.uranium || 0) + back[c.id].uranium, helium: (c.res.helium || 0) + back[c.id].helium } })),
      truces: game.truces, truceCool: game.truceCool, truceBroken: game.truceBroken, pwar: game.pwar,
      buildings: game.buildings.map(b => { const x = keptState(b); return x ? [b.i, b.type, b.ready || 0, x] : [b.i, b.type, b.ready || 0]; }),
      links: game.links.map(L => ({ kind: L.kind, a: L.a, b: L.b, path: L.path, t: L.t, dir: L.dir, cargo: L.cargo || null, to: L.to ?? -1, out: L.out || null, wait: L.wait, next: L.next ?? null, left: L.left })),
      routes: game.routes,
      missiles: game.missiles.filter(m => !m.done),
      spaceShots: (game.spaceShots || []).filter(m => !m.done), ssN: game.ssN || 0,
      bridges: game.bridges.map(br => [br.s, br.b, br.len, br.tiles]),
      walls: [...wallTiles].map(i => [i, wallAt[i]]),   // (its tile, and how many more missiles it takes)
      rockets: game.buildings.filter(b => b.type === 'pad' && (b.rocket || b.paused)).map(b => [b.i, b.rocket ? b.rocket.iron : -1, b.rocket ? b.rocket.fuel : 0, b.paused ? 1 : 0]),
      flights: game.flights.filter(f => !f.done).map(f => [f.x, f.y, f.vx, f.vy, f.a, f.fuel, f.landed ? 1 : 0, f.everOrbit ? 1 : 0, f.n, f.throttle, f.pad ?? null, f.home ?? null,
        f.over || 0, f.h || 0, f.vh || 0, f.gx ?? null, f.gy ?? null, f.gvx || 0, f.gvy || 0, f.left ? 1 : 0, f.crew || 0, f.kit || null,
        f.ship ? [f.sn, f.hp ?? 1, f.dock ?? null, f.heat || 0, f.hot ? 1 : 0] : null, f.player ?? 0, f.trip || null, f.hold || null, f.inf ? 1 : 0]),
      runs, cam: { x: cam.x, y: cam.y, zoom: cam.zoom, follow: cam.follow, offX: cam.offX, offY: cam.offY, a0: cam.a0 },
      players: game.players || null, bots: game.bots || null, botMood: game.botMood || null, settings: game.settings || null, peaks: game.peaks || null, rs: game.rs ?? null, cheaters: game.cheaters || null, nuked: game.nuked || null, boiled: game.boiled || null, landed: game.landed, shipN: game.shipN || 0,   // a shared world's players
      lobby: game.lobby || null, extraDeps: game.extraDeps || null,   // (a new game still waiting to start; deposits laid since the map was made)
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    game.savedAt = game.time;
    saveFailed = false;
  } catch (e) {                                    // (storage full or blocked: say so once, and the top bar shows FAILED)
    if (!saveFailed) { console.warn('Autosave failed', e); toast('Autosave failed: check this browser\'s storage before closing the game.', { alert: true }); }
    saveFailed = true;
  }
}
// Earth had 6 city levels before it had 16: an older save's cities (and ruins) become the level of the same name, once
// (a save says which list its levels are from: `ladder`). Other worlds' levels are as they were.
const OLD_LEVELS = [0, 1, 3, 5, 7, 9, 12];
// lay a save over the freshly generated (same seed, so same) world
function loadGame(sv) {
  // refuse a save that doesn't fit this version of the game (map size, building types), before touching anything
  if (!Array.isArray(sv.runs) || sv.runs.length % 2 || !Array.isArray(sv.countries)) throw new Error('save has no readable territory');
  let tiles = 0;
  for (let k = 0; k < sv.runs.length; k += 2) {
    const v = sv.runs[k], n = sv.runs[k + 1];
    if (!Number.isInteger(n) || n <= 0 || !Number.isInteger(v) || v > sv.countries.length || v < 0) throw new Error('save has a broken territory run');
    tiles += n;
  }
  if (!Number.isFinite(sv.time) || tiles > N || tiles % W || !sv.countries.length || !Array.isArray(sv.links) || !Array.isArray(sv.buildings) ||
      sv.buildings.some(b => !Array.isArray(b) || !Number.isInteger(b[0]) || b[0] < 0 || b[0] >= N || !CFG.buildings[b[1]])) throw new Error('save does not fit this version');
  game.extraDeps = Array.isArray(sv.extraDeps) ? sv.extraDeps : [];
  layExtraDeps();                                  // (before the buildings: cabins and camps stand on them)
  if (sv.lobby && typeof sv.lobby === 'object' && sv.lobby.at) game.lobby = sv.lobby; else delete game.lobby;
  owner.fill(0); countryOf.fill(-1); building.fill(0); frontier.clear(); pfront.clear();
  game.buildings = []; game.stations.length = 0; game.ports.length = 0; game.countries = []; game.ownedCount = 0;
  for (const sc of sv.countries) {
    const c = newCountry({ people: sc.people, res: sc.res, player: sc.player || 0 });
    Object.assign(c, { short: sc.short, full: sc.full, tier: sc.tier, world: sc.world, alive: sc.alive, mergedInto: sc.mergedInto });
    c.kits = sc.kits || 0; c.parts = sc.parts || 0;
    c.stockpile = !!sc.stockpile; c.machinesFirst = !!sc.machinesFirst;
    if (sc.ask) c.ask = sc.ask;                    // (supply requests and use tallies)
    if (sc.used) c.used = sc.used;
    if (sc.askCost) c.askCost = sc.askCost;
    if (sc.askPpl) c.askPpl = sc.askPpl;
    if (sc.orders) c.orders = sc.orders;
    if (sc.supplyPlan) c.supplyPlan = { targets: supplyAmounts(sc.supplyPlan.targets), reserves: supplyAmounts(sc.supplyPlan.reserves), hub: sc.supplyPlan.hub === true };
  }
  game.truces = Array.isArray(sv.truces) ? sv.truces : []; game.truceCool = sv.truceCool || {}; game.truceBroken = sv.truceBroken || {}; game.pwar = sv.pwar || {}; game.offers = [];
  let i = 0;
  for (let k = 0; k < sv.runs.length; k += 2) {
    const v = sv.runs[k], n = sv.runs[k + 1];
    for (let j = 0; j < n; j++, i++) {
      if (v > 0) { owner[i] = game.countries[v - 1].player + 1; countryOf[i] = v - 1; game.ownedCount++; }
    }
  }
  findLived();
  for (const [bi, type, ready, kept] of sv.buildings) {
    placeBuilding(bi, type);
    const nb = game.buildings[game.buildings.length - 1];
    if (ready) nb.ready = ready;
    if (kept) for (const k of KEPT) if (kept[k] !== undefined) nb[k] = kept[k];
    if (nb.up && !sv.ladder && worldOf(bi) === HOME) nb.up = OLD_LEVELS[nb.up] || nb.up;
  }
  game.flights = (sv.flights || []).map(([x, y, vx, vy, a, fuel, landed, everOrbit, n, throttle, pad, home, over, h, vh, gx, gy, gvx, gvy, left, crew, kit, sh, player, trip, hold, inf]) => {
    return { x, y, vx, vy, a, fuel, throttle: throttle ?? 1, engine: false, pad, home, over, h, vh, gx, gy, gvx, gvy, crew: crew || 0, kit: kit || { wood: 0, stone: 0, iron: 0 },
      landed: !!landed, left: !!left, orbit: false, everOrbit: !!everOrbit, t: 10, trail: [[x, y]], n: n || ++rocketCount,
      player: player ?? game.countries[home ?? -1]?.player ?? 0, ...(sh ? { ship: true, sn: sh[0], hp: sh[1], dock: sh[2], heat: sh[3] || 0, hot: !!sh[4] } : {}), ...(trip ? { trip } : {}), ...(hold ? { hold } : {}), ...(inf ? { inf: true } : {}) };
  });
  rocketCount = Math.max(rocketCount, ...game.flights.map(f => f.n), 0);
  for (const [bi, iron, fuel, paused] of sv.rockets || []) {   // rockets being built or waiting on their pads
    const b = buildingAt(bi);
    if (!b || b.type !== 'pad') continue;
    if (iron >= 0) b.rocket = { iron, fuel };
    if (paused) b.paused = true;
  }
  game.links = sv.links;
  game.missiles = Array.isArray(sv.missiles) ? sv.missiles : [];   // shots still in the air
  game.spaceShots = Array.isArray(sv.spaceShots) ? sv.spaceShots : []; game.ssN = sv.ssN || 0;
  for (const m of game.missiles) if (m.ship != null) rocketCount = Math.max(rocketCount, m.ship);   // (its target ship may be gone)
  game.routes = Array.isArray(sv.routes) ? sv.routes : [];
  clearBridges();
  for (const [s, b, len, tiles] of sv.bridges || []) addBridge({ s, b, len, tiles });
  wallAt.fill(0);
  for (const [i, left] of Array.isArray(sv.walls) ? sv.walls : []) if (Number.isInteger(i) && i >= 0 && i < N && isLand(i) && !building[i]) wallAt[i] = clamp(left | 0, 1, CFG.wall.hits);
  findWalls();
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
  Object.assign(game, { time: sv.time, active: sv.active, peakPop: sv.peakPop, unlocked: new Set(sv.unlocked) });
  // the build bars, without what is no longer in the game: an empty slot gets one of its world's starters
  game.bars = {};
  for (const w in sv.bars || {}) if (forWorld(BUILD_BAR, w)) {
    const { slots, used, fixed } = barOf(w), kept = sv.bars[w], start = forWorld(BUILD_BAR, w).start;
    if (kept.slots[2] === 'rig') slots[2] = 'rig';   // (the rig took the camp's slot: see noteBuilt)
    slots[3] = slots[4] = null;
    for (const k of [3, 4]) { const t = kept.slots[k]; if (t && fitsBar(t, w) && !slots.includes(t)) { slots[k] = t; used[k] = kept.used[k] || 0; } }
    for (const k of [3, 4]) if (!slots[k]) slots[k] = start.find(t => !slots.includes(t)) || null;
  }
  game.useTick = sv.useTick || 0;
  game.seenTech = new Set(sv.seenTech);
  if (sv.cheaters) game.cheaters = sv.cheaters;
  game.nuked = Array.isArray(sv.nuked) ? sv.nuked : [];
  game.boiled = Array.isArray(sv.boiled) ? sv.boiled : [];
  game.landed = Array.isArray(sv.landed) ? sv.landed : [];
  game.shipN = Math.max(sv.shipN || 0, ...game.buildings.map(b => (b.ship && b.ship.n) || 0));
  scarCraters();                                   // the nuked wasteland, and the deposits it took
  if (sv.players) { game.players = sv.players; game.peaks = sv.peaks || [sv.peakPop]; game.rs = sv.rs ?? 1; }
  else if (Array.isArray(sv.peaks)) game.peaks = sv.peaks;   // a solo world keeps each player's peak too
  game.botMood = ['peaceful', 'easy', 'hard'].includes(sv.botMood) ? sv.botMood : 'easy';   // how keen AI players are on war
  game.settings = worldSettingsFrom(k => sv.settings && typeof sv.settings === 'object' ? sv.settings[k] : null);   // (world-settings.js; older saves: the defaults)
  game.bots = Array.isArray(sv.bots) ? sv.bots : [];   // computer players (aiplayer.js) carry on where they were
  recomputeNetwork();
  clearLayers();
  for (const [a, b] of LIVED) for (let t = a; t < b; t++) if (owner[t]) paintTerr(t);
  // (a world whose last country has fallen still loads: you can watch it, or rejoin a shared one)
  if (sv.cam) { Object.assign(cam, sv.cam); applyFollow(); }   // (the camera lock on the Moon or a planet too)
  game.savedAt = game.time;
}
// The save is there but won't load: never write over it. Say so, with Download save (a copy to keep) and New map; and
// Retry, unless an older version of the game made it (`old`), which trying again can't change.
function showSaveRecovery(why) {
  noSave = true;
  const ld = $('loading');
  if (!ld) return;
  ld.innerHTML = why === 'old' ? `<div class="save-recovery" role="alert"><h2>Your world is from an older version</h2>
    <p>The game has changed too much since this world was made to open it. It is still saved in this browser until you start a new map. You can download a copy to keep first.</p>
    <button id="save-backup">Download save</button><button id="save-new">New map</button></div>`
    : why === 'new' ? `<div class="save-recovery" role="alert"><h2>Your world is from a newer version</h2>
    <p>This page still has an older version of the game open. Reload it to get the new one: your world is safe in this browser.</p>
    <button id="save-retry">Reload</button><button id="save-backup">Download save</button><button id="save-new">New map</button></div>`
    : `<div class="save-recovery" role="alert"><h2>Couldn't load your world</h2>
    <p>Your save is still in this browser. Retry, or download a copy to keep, before starting a new map.</p>
    <button id="save-retry">Retry</button><button id="save-backup">Download save</button><button id="save-new">New map</button></div>`;
  if (why !== 'old') $('save-retry').onclick = () => location.reload();
  $('save-backup').onclick = () => {
    let raw = null;
    try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { /* storage blocked */ }
    if (raw == null) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
    a.download = `map-conquest-save.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  $('save-new').onclick = () => { if (confirm('Start a new map? This deletes your saved world.')) newGame(); };
}
function newGame() {
  noSave = true;                                   // don't let the unload autosave bring the old game back
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* storage blocked: nothing to clear */ }
  location.search = '';
}
// ======================================================================
// commands: everything a player does to the world goes through applyCommand as a plain object, so the same
// action can come from this screen or (with multiplayer) from another player's screen over the network.
// Checks that a player's own screen can't be trusted with (is that city, pad or station theirs?) live here.
//   build {i, type} · bridge {s, i} · wall {s, i} · unwall {i, all} · push {x, y, pct} · halt {} (stop your advances) · fire {x, y} · paste {x, y, items} · upgrade {i}
//   send {i, type, to} (truck or boat) · rocket {i, to} · reroute {id, to} · shipgo {i or id, to} (a warship, by its star dock or its number) · shuttle {i, to} (pad, the pad it supplies)
//   supply {id, targets, reserves, hub, request} · clearOrders {c} · expand {n} (station number) · demolish {i}
//   truce {to} · truceAns {from, yes} · untruce {to} (to: 'p' + player id) · addbot {skill} (host)
//   lobbypick {x, y} (a new game, waiting to start: where to start) · lobbystart {who} (host: start it; who: the players still here)
// ======================================================================
// Nothing that goes wrong in one command, or in one step, may stop the world: it is reported and the world goes on. In a
// shared world every screen runs the same command on the same world, so it goes wrong at the same point on all of them.
function guarded(fn) { try { return fn(); } catch (err) { reportError(err); } }
const aTile = v => v == null || (Number.isInteger(v) && v >= 0 && v < N);
// Only copy cargo amounts. Never keep a reference to a packet in the simulation
// (a host may still have the same packet queued for delivery to other screens).
function supplyAmounts(values) {
  const result = {};
  for (const r of CARGO_RES) {
    const n = values?.[r];
    if (Number.isSafeInteger(n) && n > 0) result[r] = Math.min(n, CFG.orderMax);
  }
  return result;
}
function applySupplyPlan(cmd) {
  const C = Number.isInteger(cmd.id) && game.countries[cmd.id];
  if (!C || !C.alive || C.player !== PID) return;
  const old = C.supplyPlan;
  const targets = supplyAmounts(cmd.targets ?? old?.targets);
  const reserves = supplyAmounts(cmd.reserves ?? old?.reserves);
  const hub = (cmd.hub ?? old?.hub) === true;
  if (hub) for (const other of myCountries(PID)) {
    if (other === C || !other.supplyPlan?.hub) continue;
    other.supplyPlan.hub = false;
    if (!cargoSum(other.supplyPlan.targets) && !cargoSum(other.supplyPlan.reserves)) delete other.supplyPlan;
  }
  if (hub || Object.keys(targets).length || Object.keys(reserves).length) C.supplyPlan = { targets, reserves, hub };
  else delete C.supplyPlan;
  // A request adds units, even with a full warehouse. Cargo already en route
  // counts towards delivery. The same order queue handles failed builds.
  const request = supplyAmounts(cmd.request);
  const goods = Object.entries(request)
    .map(([r, n]) => [r, Math.min(n, CFG.orderMax - orderOf(C, r))]).filter(([, n]) => n > 0);
  if (goods.length) addOrder(C, goods, 'Manual shipment');
  if (PID !== ME) return;
  const message = goods.length ? 'Ordered ' + goods.map(([r, n]) => fmtNum(n) + ' ' + resWord(r)).join(', ')
    : cargoSum(request) ? 'Order limit reached' : C.supplyPlan ? 'Supply settings saved' : 'Automatic supply restored';
  toast(C.short + ' · ' + message, { good: true, cat: 'trade' });
}
function applyCommand(pid, cmd) {
  if (!cmd || typeof cmd !== 'object' || !aTile(cmd.i) || !aTile(cmd.s)) return;   // (from another screen it can be anything)
  if (NET.on) planCache = { key: null, val: null };   // (a hover cache: every screen plans from scratch)
  const pct0 = cmdPct;
  cmdPct = clamp(+cmd.pct || 25, 1, 100);
  try { return guarded(() => applyAs(pid, cmd)); } finally { cmdPct = pct0; }
}
function applyAs(pid, cmd) {
  return asPlayer(pid, () => {
    const b = Number.isInteger(cmd.i) ? buildingAt(cmd.i) : null, own = !!b && isMine(b.i);
    switch (cmd.t) {
      case 'build': return Object.hasOwn(CFG.buildings, cmd.type) && !CFG.buildings[cmd.type].span && !CFG.buildings[cmd.type].vehicle ? tryBuild(cmd.i, cmd.type) : undefined;
      // a truck or boat from this station or port, a rocket from this pad, or one on its way: go to that tile (travel.js)
      case 'send': return own && (cmd.type === 'truck' || cmd.type === 'boat') && okTile(cmd.to) ? tryBuild(cmd.i, cmd.type, cmd.to) : undefined;
      case 'rocket': return own && b.type === 'pad' && okTile(cmd.to) ? sendRocket(b, cmd.to) : undefined;
      case 'reroute': return okTile(cmd.to) ? rerouteCmd(cmd.id, cmd.to) : undefined;
      case 'shipgo': {                             // a warship on autopilot: from the star dock it's in, or one that's out
        if (!okTile(cmd.to)) return;
        if (cmd.id == null) return own && b.type === 'dock' ? sendShip(b, cmd.to) : undefined;
        const f = game.flights.find(q => q.n === cmd.id && q.ship && !q.done && (q.player ?? 0) === PID);
        return f ? sendShip(f, cmd.to) : toast('That warship is gone');
      }
      case 'supply': return applySupplyPlan(cmd);
      case 'clearOrders': { const C = liveCountry(cmd.c); if (C && C.player === PID) C.orders = null; return; }
      case 'bridge': return buildBridge(cmd.s, cmd.i);
      case 'wall': return buildWall(cmd.s, cmd.i);
      case 'unwall': return removeWall(cmd.i, !!cmd.all);
      case 'push': return startPush(cmd.x, cmd.y, clamp(+cmd.pct || 25, 1, 100));
      case 'halt': return haltPushes();
      case 'cheat': return cheatAs(PID, cmd);
      case 'fire': return cmd.ship != null ? fireAtShip(+cmd.ship, cmd.w === 'nuke' ? 'nuke' : 'missile')
        : cmd.sp ? (Number.isFinite(+cmd.x) && Number.isFinite(+cmd.y) ? fireIntoSpace(+cmd.x, +cmd.y, cmd.w === 'nuke' ? 'nuke' : 'missile', null) : undefined)
        : fireMissile(cmd.x, cmd.y, cmd.w === 'nuke' ? 'nuke' : 'missile');
      case 'laser': return laserCmd(cmd);
      case 'repair': return own && b.type === 'settlement' ? repairCity(b) : undefined;
      case 'paste': return pasteAt(cmd.x, cmd.y, cmd.items);
      case 'order': return own && setWorkOrder(b, cmd.order);
      case 'district': return own && b.type === 'settlement' && setDistrict(b, cmd.choice);
      case 'industry': return own && improveIndustry(b, cmd.choice);
      case 'stockpile': if (own && b.type === 'settlement') countryAt(b.i).stockpile = cmd.on === true; return;
      case 'grid': if (own && CFG.buildings[b.type].gen) countryAt(b.i).machinesFirst = cmd.on === true; return;
      case 'upgrade': return own && b.type === 'settlement' ? upgradeCity(b) : own && b.type === 'turret' ? upgradeTurret(b) : own && b.type === 'ruin' ? rebuildRuin(b) : undefined;   // (ruins: rebuilt as a Village)
      case 'padpause': return own && b.type === 'pad' ? togglePad(b) : undefined;
      case 'dock': return !own || b.type !== 'dock' ? undefined : cmd.a === 'build' ? startShip(b) : cmd.a === 'pause' ? toggleDock(b) : cmd.a === 'launch' ? launchShip(b) : undefined;
      case 'demolish': return own && b.type !== 'ruin' ? demolish(b) : undefined;   // (ruins can't be cleared: only taken)
      case 'ferry': {                              // a colony's home pad: supply it (on) or build rockets to fly (off)
        if (!own || b.type !== 'pad' || !shuttleOf(b)) return;
        b.launch = !cmd.on;
        return;
      }
      case 'shuttle': return own && b.type === 'pad' ? shuttleCmd(b, cmd.to) : undefined;   // which country this pad supplies
      case 'steer': {                              // the keys a player steers their warship with
        const v = game.flights.find(f => f.n === cmd.id && !f.done);
        if (v && v.ship && !v.trip && (v.player ?? 0) === PID) v.in = cmd.k & 31;
        return;
      }
      case 'land': case 'settlehere': case 'shipdock': {   // straight down where it is, slow enough over the ground (landNow, flight.js)
        const f = game.flights.find(q => q.n === cmd.id && !q.done);
        if (f && f.ship && !f.trip && (f.player ?? 0) === PID) landNow(f);
        return;
      }
      case 'engine': {
        const f = game.flights.find(q => q.n === cmd.id && !q.done);
        if (!f || !f.ship || f.trip || (f.player ?? 0) !== PID) return;
        if (cmd.on === false) { f.engine = false; return; }
        return toggleEngine(f, !!cmd.keep);
      }
      case 'throttle': {                           // the touch throttle lever: a throttle setting, 0..1
        const f = game.flights.find(q => q.n === cmd.id && !q.done);
        return f && f.ship && !f.trip && (f.player ?? 0) === PID ? setThrottle(f, cmd.v) : undefined;
      }
      case 'war': return declareWar(cmd.to);        // declare war on a player ('p1'): mortars open fire
      case 'truce': return offerTruce(cmd.to);   // offer a truce to a player ('p1')
      case 'truceAns': return Number.isInteger(cmd.from) ? answerTruce(cmd.from, !!cmd.yes) : undefined;
      case 'untruce': return breakTruce(cmd.to);
      case 'join': return joinPlayer(PID, cmd);   // (only the host makes these: mp.js drops one sent by a guest)
      case 'addbot': return PID === 0 ? addBot(+cmd.skill || 3) : undefined;   // a computer player (aiplayer.js): the host's to add
      case 'botmood': return PID === 0 ? setBotMood(cmd.mood) : undefined;   // how keen AI players are on war: the host's to set
      case 'rejoin': return rejoin(PID, spotOf(cmd));   // out of the game: a fresh start in the same world (where they tapped)
      case 'spawn': return spawnPlayer(PID, spotOf(cmd));   // a player who just joined: their start, where they tapped
      case 'lobbypick': return lobbyPick(PID, spotOf(cmd));   // a new game, waiting: where this player wants to start (countries.js)
      case 'lobbystart': return PID === 0 ? lobbyStart(cmd.who) : undefined;   // ... and the host starts it
      case 'name': {                               // a player's name in a shared world
        const nm = typeof cmd.name === 'string' ? cmd.name.trim().slice(0, 24) : '';
        if (nm && game.players && game.players[PID]) game.players[PID].name = nm;
        return;
      }
    }
  });
}
const okTile = i => Number.isInteger(i) && i >= 0 && i < N;
// this screen's actions (with multiplayer, a guest's go to the host instead, and come back in the world it sends)
function act(cmd) {
  if (cmd.pct == null) cmd = { ...cmd, pct: game.sendPct };   // every command carries the sender's send-%
  return NET.on ? NET.act(cmd) : applyCommand(ME, cmd);
}

// ======================================================================
// main loop
// ======================================================================
// (`lead`, how far the picture runs ahead of the last sim step, is declared with the worlds' view frame: see viewFrame)
// where an expedition is on screen: carried on from its last step by its own speed, so it glides between steps
function shownPos(e) {
  if (!lead || e.done) return [e.x, e.y];
  if (e.auto) {
    const dx = e.tx - e.x, dy = e.ty - e.y, d = Math.hypot(dx, dy), s = Math.min(d, CFG.expeditionSpeed * lead);
    return d > 0 ? [e.x + dx / d * s, e.y + dy / d * s] : [e.x, e.y];
  }
  return [e.x + (e.vx || 0) * lead, e.y + (e.vy || 0) * lead];
}

function init() {
  resize();
  window.addEventListener('resize', resize);
  // let the "Generating world" screen paint before the heavy work starts
  setTimeout(() => { try { start(); } catch (err) { startTrouble(err); } }, 40);
}
// The start stopped with an error: say what, and where (the file and line, from the error itself: a browser may give the
// page's error handler only "Script error.", but caught here the error keeps its details). On the loading screen while
// it is up; after that, in the red bar.
function startTrouble(err) {
  console.error(err);
  const at = String((err && err.stack) || '').split('\n').map(l => l.match(/([\w-]+\.js)(?:\?[^:]*)?:(\d+)(?::(\d+))?/)).find(Boolean);
  const msg = `${(err && err.message) || err}${at ? ` (${at[1]}:${at[2]}${at[3] ? ':' + at[3] : ''})` : ''}`;
  const ld = $('loading');
  if (!ld) return reportError(new Error(msg));
  ld.innerHTML = `<div style="max-width:520px;padding:0 20px;text-align:center;line-height:1.5">The game couldn't start: ${msg.replace(/</g, '&lt;')}<br><span style="opacity:0.7;font-size:12px">Reload to try again. If it keeps happening, tell us these words.</span></div>`;
}

function start() {
  if (unreadableSave && !params.has('join')) return showSaveRecovery(unreadableSave);
  const t0 = performance.now();
  generateWorld();
  baseDeps = deposits.length;                      // (the map's own deposits: any laid later are game.extraDeps)
  groundPic(HOME);
  paintSun();
  for (const b of Object.values(BODY)) b.paint(b);
  makeStars();
  iconFill();
  cam.x = spawn.x + 0.5; cam.y = spawn.y + 0.5;
  // a new world (not a saved one, not a friend's you're joining): its settings (world-settings.js: from the link, as the
  // owner's panel on the home page chose them), then its AI players
  let testShip = null;
  if (!RESUME && !params.has('join')) {
    game.settings = worldSettingsFrom(k => params.get(k)); spawnWorldBots();
    if (worldSetting('mode') === 1) testShip = startTestShip();
    else if (!ARENA && !params.has('bot') && !params.has('nolobby')) openLobby();   // a new game waits: everyone picks where to start, then the host starts it (?nolobby: it starts at once, as it used to)
  }
  if (RESUME) {
    try { loadGame(RESUME); }
    catch (e) {                                     // a save that won't load: keep it, and offer Retry / Download / New map
      console.warn('Could not load the save', e);
      return showSaveRecovery();
    }
  }
  if (['garrison', 'cheat', 'name', 'fresh'].some(k => params.has(k))) sendLinkCheat();
  buildMenu();
  bindTouchButtons(); bindTravel();
  checkUnlocks(true);
  renderNewBadges();
  // autosave every 10 s, in a moment the browser has nothing else to do (not in the middle of a frame)
  setInterval(() => (window.requestIdleCallback ? requestIdleCallback(saveGame, { timeout: 2000 }) : saveGame()), 10000);
  if (ARENA) {                                     // ?arena: the AI test world (prototype/arena.js)
    noSave = true;
    const sc = document.createElement('script');
    sc.src = 'arena.js?v=518';
    document.body.appendChild(sc);
  }
  if (params.has('bot')) {                         // ?bot: a simple AI plays your side (prototype/bot.js), for playtesting
    const sc = document.createElement('script');
    sc.src = 'bot.js?v=518';
    document.body.appendChild(sc);
  }
  if (params.has('smoke')) smokeTuner(+params.get('smoke'));   // ?smoke: a slider for the charcoal plants' smoke length
  window.addEventListener('beforeunload', saveGame);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); });
  window.__game.genMs = Math.round(performance.now() - t0);
  const ld = $('loading');
  if (ld) ld.remove();

  if (testShip && ME === 0) {                      // Test flight: you start at its controls
    takeRocket(testShip);
  }
  NET.boot();                                      // a shared world (?host= / ?join=): connect (mp.js)
  if (game.lobby) showLobby();                     // a new game, not started yet: pick where to start
  if (perfOn()) startPerfMeter();
  const step = 1 / CFG.tickHz;
  let last = performance.now(), acc = 0, hudT = 0, lastDraw = -1e9;
  function frame(now) {
    // ask for the next frame first: a bug in one frame must never stop the game for good
    requestAnimationFrame(frame);
    // phones: 30 frames a second (half the drawing on a 60 Hz screen, a quarter on 120 Hz: less heat and battery),
    // but every frame while a finger is on the screen, just after, or while the camera glides or zooms on its own.
    // The world's steps don't care: the next frame simply runs the steps it is owed.
    if (TOUCH && now - lastDraw < 1000 / (screenBusy(now) ? TOUCH_FPS : PHONE_FPS) - 4) return;   // (busy: 60, not 120 on a 120 Hz screen)
    lastDraw = now;
    drawnFrames++;
    try { frameBody(now); } catch (err) { reportError(err); }
  }
  function frameBody(now) {
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    acc += dt;
    // catch up at most 3 steps a frame: a slow phone that can't keep up runs the game a little slower,
    // instead of piling up more and more steps each frame until it freezes
    if (NET.on) acc = NET.frame(acc, step);         // a shared world: the host keeps time (mp.js)
    else if (arenaHold) acc = 0;                     // the AI test world, paused (arena.js)
    else for (let n = 0; acc >= step && n < 3; n++) { acc -= step; feedSteer(); feedLaser(); simTick(step); }
    if (acc > step) acc = step;
    // The sim steps 20 times a second, the screen 60+. Draw the world `lead` seconds past the last step
    // (game.time moved forward just for the drawing), so the sun, moon, planets, trucks and trains glide
    // instead of hopping 20 times a second. Ticks never see this: game.time goes back right after.
    const simTime = game.time;
    lead = acc; game.time = simTime + lead; drawing = true;
    try {
      panKeys(dt);
      stepCamAnim(dt);
      stepZoom(dt);
      stepBarDrag(dt);
      applyFollow();
      stepLook();
      stepHold();
      render();
      drawHold();
      drawNameHold();
      drawTipMark();
      drawDockGuide();
      tipGhost();
    } finally { game.time = simTime; drawnTime = simTime + lead; lead = 0; drawing = false; }
    hudT += dt;
    // touch buttons first: they read the layout, which is only clean before the HUD writes into the page
    if (hudT > 0.1) { updateLaunchPad(); if (TOUCH) updateTouchButtons(); else updatePcButtons(); updateHaltButtons(); updateHud(); checkAwaiting(); updateInspect(); truceAskUI(); alertsUI(); hudT = 0; }
  }
  // a frame's time is when the browser began it, and the first one may have begun before this, while the world was still
  // loading: then the clock starts there (or time would run backwards, and everything be drawn behind where it is)
  requestAnimationFrame(now => { last = Math.min(last, now); frame(now); });
}

// handy for debugging/testing in the browser console
window.__game = { RFX, shuttleAt, padWorld, launchRocket, predictPath, placeAt, flyStep, touchKind, takeRocket, gridToWorldAt, MOON, FLY_HOME, moonColony: (x = MOON.gx, y = MOON.gy, n = 60) => arrive({ tx: x + 0.5, ty: y + 0.5, n, kit: { wood: 150, stone: 150, iron: 150 }, player: PID }), onMoon, simTick, resetSimCaches, joinPlayer, myCountries, applyCommand, act, ME, isMine, asPlayer, TOUCH, DISK, orbitOf, inspect, pickAt, updateInspect, touchTap, mouse, nextVehicle, game, cam, CFG, SEED, tick, updateHud, liveCountry, countryAt, activeCountry, nearestCountryTo, countryOf, isUnlocked, toggleBuildMenu, startPush, SEED_PLANET, planetRecipe, BODY, LOCK, followBody, genericPos, genericBiomeAt, sunPos, followSun, lockWorld, groundUnder, WORLD, HOME, AWAY, worldOf, applyFollow, toWorld, toScreen, tryBuild, launchExpedition, recomputeNetwork, idx, biome, owner, landmass, isCoastal, OCEAN, depositOf, deposits, canBuild, fireMissile, setAiming, explode, saveGame, SAVE_KEY, recomputeBuildings, building, buildingAt, freePeople, params, isHarvested, harvestGain, render, recomputeNetwork2: recomputeNetwork, tryIntercept, gunStep, yourMortars, underFire, isMilitary, pickWeapon, launchShot, keys, findWay, landingAt, openDest, settlementGain, settlementCap, settlementLevel, isServed, sideOf, stopSaving: () => { noSave = true; }, bridgePlan, bridgeClick, bridgeAt, setTool, clickAt, supplyWish, shortOf, askFor, placeBuilding, arrive, upgradeCity, upgradeStep, cityLevel, poweredShare, poweredHousing, feedLaser, toggleLaser, fusionBlast, laserState: () => ({ laserMode, laserHeld }) };
init();

// ?perf=test: the meter below only sees the game's own code. What a phone's graphics need comes later, out of its sight. So
// this draws your world from far out again and again, waits each time until the picture is really finished, and leaves out
// one part at a time: what gets faster without a part is what that part costs. Takes about 20 seconds. Only the drawing is
// changed, and the world goes on meanwhile.
async function perfTest() {
  const rest = ms => new Promise(r => setTimeout(r, ms));
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:6px;top:80px;z-index:99;pointer-events:none;background:rgba(0,0,0,0.85);color:#9dff7a;font:12px/1.4 monospace;padding:8px 10px;border-radius:6px;white-space:pre';
  box.textContent = 'Speed test: don\'t touch the screen…';
  document.body.appendChild(box);
  await rest(1500);
  const home = fitZoom();
  flyCam(DISK.cx, DISK.cy + 36 / home, home);
  await rest(2500);
  const off = { everything: [], 'stars, rim glow': ['drawSpace', 'drawAtmosphere'], 'orbit rings': ['orbitRing'], 'ground and land': ['drawWorldImage'], 'land changes': ['heldPic'],
    'icons and towns': ['drawFar', 'drawTownCentres'], glows: ['drawUraniumGlow'], 'ships and boats': ['drawVehicles', 'drawVehicle'], 'shots and blasts': ['drawMissiles'],
    'fights, new land': ['drawFronts', 'drawClaimFlash'], names: ['drawCountryLabels'] };
  const dot = document.createElement('canvas');
  dot.width = dot.height = 1;
  const g = dot.getContext('2d'), done = () => { g.drawImage(canvas, 0, 0, 1, 1, 0, 0, 1, 1); g.getImageData(0, 0, 1, 1); };   // (reading a pixel back waits for all the drawing before it)
  const code = [], all = {}, held = () => HOME.held;
  for (const k in off) all[k] = [];
  for (let n = 0; n < 40; n++) {
    for (const k in off) {
      await new Promise(requestAnimationFrame);    // (the game's own frames go on in between, so land changes and boats move as ever)
      const keep = off[k].map(f => [f, window[f]]);
      try {
        for (const [f] of keep) window[f] = f === 'heldPic' ? held : () => {};
        done();
        const t0 = performance.now();
        render();
        const t1 = performance.now();
        done();
        all[k].push(performance.now() - t0);
        if (!off[k].length) code.push(t1 - t0);
      } finally { for (const [f, was] of keep) window[f] = was; }
    }
    box.textContent = `Speed test: don't touch the screen… ${Math.round((n + 1) / 0.4)}%`;
  }
  const mid = a => a.sort((x, y) => x - y)[a.length >> 1], whole = mid(all.everything);
  box.textContent = `Drawing the planet view, ms a frame\n${canvas.width}x${canvas.height} · zoom ${cam.zoom.toFixed(2)}\n`
    + `whole frame ${whole.toFixed(1)} (game's code ${mid(code).toFixed(1)})\nslowest ${all.everything[all.everything.length - 1].toFixed(1)}\n\nsaved without…\n`
    + Object.keys(off).slice(1).map(k => [k, whole - mid(all[k])]).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k.padEnd(18)}${v.toFixed(1)}`).join('\n');
}

// ?perf (remembered on this device until ?perf=0): a speed meter in the corner, to find out what makes a phone lag.
// Frames a second, the slowest frame, and how many ms of each frame go to each part of the game's own work. If the
// frames are slow but the parts add up to little, the time is going to the phone's graphics, not the game's code.
function perfOn() {                               // (a function, not a const: the game boots before this line is reached)
  try { if (params.has('perf')) localStorage.setItem('mc-perf', params.get('perf') === '0' ? '' : '1'); return !!localStorage.getItem('mc-perf'); }
  catch (e) { return params.has('perf') && params.get('perf') !== '0'; }
}
function startPerfMeter() {
  const parts = ['tick', 'render', 'updateHud', 'updateInspect', 'updateTouchButtons', 'drawSpace', 'drawAtmosphere', 'drawWorldImage',
    'flushLayer', 'drawFar', 'paintFar', 'drawTownCentres', 'drawRoads', 'drawPipes', 'drawBridges', 'drawUraniumGlow', 'strokeRoute',
    'drawDepositsDetail', 'drawVehicles', 'drawFlights', 'drawPops', 'drawCityLevels', 'drawRingFx', 'drawRings',
    'drawCountryLabels', 'drawMissiles', 'drawClaimFlash', 'drawSun', 'drawAway', 'drawOuterBodies'];
  const T = {};
  const wrap = (obj, k, label) => {
    const f = obj[k];
    if (typeof f !== 'function') return;
    T[label] = 0;
    obj[k] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { T[label] += performance.now() - t; } };
  };
  if (params.get('perf') === 'test') { perfTest(); return; }
  for (const k of parts) wrap(window, k, k);
  wrap(NET, 'frame', 'net+sim');
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:6px;top:50%;z-index:99;pointer-events:none;background:rgba(0,0,0,0.78);color:#9dff7a;font:11px/1.35 monospace;padding:6px 8px;border-radius:6px;white-space:pre';
  document.body.appendChild(box);
  let frames = 0, worst = 0, slow = 0, prev = performance.now(), from = prev, seen = drawnFrames;
  (function tickMeter(now) {
    requestAnimationFrame(tickMeter);
    if (drawnFrames === seen) return;              // count the frames the game drew (a phone skips some: see frame())
    seen = drawnFrames;
    const gap = now - prev; prev = now; frames++;
    if (gap > worst) worst = gap;
    if (gap > 50) slow++;
    if (now - from < 1000) return;
    const n = frames, top = Object.entries(T).filter(([k]) => k !== 'render').sort((a, b) => b[1] - a[1]).slice(0, 8);
    box.textContent = `${Math.round(n * 1000 / (now - from))} fps · slowest ${Math.round(worst)} ms · ${slow} hitches\n`
      + `zoom ${cam.zoom.toFixed(2)} · dpr ${dpr} · ${canvas.width}x${canvas.height}\n`
      + `render ${(T.render / n).toFixed(1)} ms/frame\n`
      + top.map(([k, v]) => `${k} ${(v / n).toFixed(2)}`).join('\n');
    for (const k in T) T[k] = 0;
    frames = 0; worst = 0; slow = 0; from = now;
  })(performance.now());
}
