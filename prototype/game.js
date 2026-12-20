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
let netTimer = 0, landTimer = 0, aiTimer = 0, aiFireTimer = 0;
function tick(dt) {
  game.time += dt;
  netTimer += dt;
  landTimer += dt;
  if (game.netDirty && netTimer > 0.25) { recomputeNetwork(); netTimer = 0; landTimer = 0; }   // only when countries merge
  else if (game.bldDirty || (game.landDirty && landTimer > 0.3)) { recomputeBuildings(!game.bldDirty); landTimer = 0; }   // the border moved: settlements hold more (or less)
  regrowCities(dt);                                // damaged cities mend (if CFG.cityHp.regrow says so)
  stepRuins();                                     // ruins someone took come back as their city; plunder changes hands
  releaseCutLand(dt);                              // land cut off from all its owner's cities is let go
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
    // power: solar first (free), burners fill the rest and burn wood for it. Machines get power first: mining rigs
    // before any other (short of it, the rigs slow down evenly; c.rsat), then the other machines share what the rigs
    // leave (they all slow down evenly; c.sat); whatever is left over fills the cities' powered housing: `perMW` people per spare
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
    const need = P.need - idleDrillMW(c);          // the machines' power: every one, but ice drills with nothing to fill
    const spare = Math.max(0, solar + fusCan + nukeCan + burnCan - need);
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
    let fromBurn = Math.min(Math.max(0, need + cityMW - solar - fromFus - fromNuke), burnMax);
    let burn = burnMax ? fromBurn / B.burner.gen * CFG.power.burnerWood : 0;   // wood per second
    if (burn * dt > c.res.wood) { const k = burn ? c.res.wood / (burn * dt) : 0; burn *= k; fromBurn *= k; }
    c.res.wood -= burn * dt;
    const made = solar + fromFus + fromNuke + fromBurn;
    // rigs first: they take their power, and the other machines share what's left (no other machine: c.sat is the
    // rigs' share, so c.sat < 1 still means some machine is short)
    const rigNeed = (P.rigs || 0) * (B.rig.use || 0), restNeed = need - rigNeed;
    c.rsat = rigNeed > 0 ? Math.min(1, made / rigNeed) : 1;
    c.sat = restNeed > 1e-9 ? clamp((made - rigNeed) / restNeed, 0, 1) : c.rsat;
    c.mw = { gen: Math.min(need + cityMW, made), max: solar + burnMax + nukeMax + fusMax, need: need + cityMW, burn, burnU, burnHe, nuke: fromNuke, fusion: fromFus,
             machines: need, city: Math.max(0, Math.min(cityMW, made - need)),
             // (for the power bar: what it can make right now, fuel allowing, and what it needs to run every machine
             // and light all the cities' powered housing)
             can: solar + fusCan + nukeCan + burnCan, want: need + P.capPow / S.perMW };
    c.cap = c.capBase + powPeople(c);
    if (c.tier + 1 < TITLE_TIERS.length && c.cap >= TITLE_TIERS[c.tier + 1].cap) retitle(c);
    c.store = {};                                  // how much of each resource this country can hold
    for (const r in CFG.storage) c.store[r] = CFG.storage[r].base + CFG.storage[r].city * P.cityStore + (P.depot[r] || 0);
    if (isCheater(c.player)) for (const r in c.store) { c.store[r] = 99999; c.res[r] = 99999; }   // the ?cheat link: never runs out
    c.staff = P.workers > 0 ? Math.min(1, c.people / P.workers) : 1;   // too few people: collectors slow down
    for (const t of DEP_TYPES) {
      const r = DEP_RES[t];
      const prod = (P.colDep[t] * c.staff + P.rigDep[t] * CFG.power.rigMult * (t === 'helium' ? c.sat : c.rsat)) * CFG.prodPerTile[t];   // (helium: the extractors; the rest: rigs)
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
  for (const c of game.countries) if (c.alive && c.box[1] >= MOON_Y0 && !landedMoon(c.player)) {   // first land on the Moon
    (game.moonIn || (game.moonIn = []))[c.player] = 1;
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
  aiTimer += dt; aiFireTimer += dt;
  if (aiFireTimer > 0.5) {
    aiFireTimer = 0; aiFire(); yourMortars();
    for (const b of game.buildings) if (b.dmg) b.dmg = Math.max(0, b.dmg - 0.5 / CFG.hp.repairSec);   // damage mends slowly
  }
  if (aiTimer > CFG.ai.think) { aiTimer = 0; for (const n of game.nations) aiThink(n); }
  if (game.bots && game.bots.length) botsStep(dt);  // AI players (aiplayer.js): they play countries like you do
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
      floatText(L.a % W + 0.5, ((L.a / W) | 0) - 1.5, 'Supply shuttle away', '#f2c14e', false, owner[L.a] - 1);
    }
    L.t += speed * dt * L.dir;
    const end = L.path.length - 1;
    if (L.t >= end) { L.t = end; L.dir = -1; unloadAt(L, B); loadAt(L, B, A); }
    else if (L.t <= 0) { L.t = 0; L.dir = 1; unloadAt(L, A); loadAt(L, A, B); }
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
// (rd: a weapon's reload length, for its reload bar; dmg: damage still mending; lvl: a turret's upgrades; hitAt: when a city was last hit)
const KEPT = ['shots', 'stops', 'killed', 'rd', 'dmg', 'lvl', 'hitAt', 'rocket', 'paused', 'launch', 'up', 'pop', 'garrison', 'harm', 'ship', 'lord', 'loot', 'lootFrom'];
function keptState(b) {
  let out = null;
  for (const k of KEPT) if (b[k]) (out || (out = {}))[k] = k === 'rocket' ? { iron: b.rocket.iron, fuel: b.rocket.fuel } : k === 'ship' ? { ...b.ship } : b[k];
  return out;
}
// territory as runs of one code per tile: 0 = nobody, +k = country k-1 (its player is saved with it), -k = AI nation k-1.
// A tight loop over a million tiles is nearly all of the save's cost, so stretches of 16 unclaimed tiles are skipped in one
// go (read 4 at a time through 32-bit views of the two ownership maps): the runs come out exactly as a tile-by-tile scan's.
function territoryRuns() {
  const runs = [], o = owner, co = countryOf, ai = aiOf;
  const o32 = o.BYTES_PER_ELEMENT === 1 && o.byteOffset % 4 === 0 ? new Uint32Array(o.buffer, o.byteOffset, N >> 2) : null;
  const a32 = ai.BYTES_PER_ELEMENT === 1 && ai.byteOffset % 4 === 0 ? new Uint32Array(ai.buffer, ai.byteOffset, N >> 2) : null;
  let prev = 0, count = 0;
  for (let i = 0; i < N;) {
    if (!prev && o32 && a32 && (i & 3) === 0 && i + 16 <= N) {
      const k = i >> 2;
      if (!(o32[k] | o32[k + 1] | o32[k + 2] | o32[k + 3] | a32[k] | a32[k + 1] | a32[k + 2] | a32[k + 3])) { count += 16; i += 16; continue; }
    }
    const end = Math.min(N, i + 16);
    for (; i < end; i++) {
      const v = o[i] ? co[i] + 1 : 0 - ai[i];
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
    // territory as runs of one code per tile: 0 = nobody, +k = country k-1 (its player is saved with it), -k = AI nation k-1
    // (a tight loop over a million tiles: this is nearly all of the save's cost, so keep it lean)
    const runs = territoryRuns();
    // people and supplies still out on a push or expedition go back home in the save
    const back = game.countries.map(() => ({ people: 0, wood: 0, stone: 0, iron: 0, uranium: 0, helium: 0 }));
    for (const q of game.pushes) { const c = liveCountry(q.country); if (c) back[c.id].people += q.budget; }
    for (const e of game.expeditions) { if (e.done) continue; const c = liveCountry(e.from); if (c) { back[c.id].people += e.n; for (const r in e.kit) back[c.id][r] += e.kit[r]; } }
    const data = {
      v: SAVE_V, lv: 1, mv: game.moonV, seed: SEED, savedAt: Date.now(), time: game.time, active: game.active, peakPop: game.peakPop,
      sendPct: game.sendPct, unlocked: [...game.unlocked], hotbar: game.hotbar, barUsed: game.barUsed, useTick: game.useTick, moonBar: game.moonBar, moonUsed: game.moonUsed, seenTech: [...game.seenTech],
      countries: game.countries.map(c => ({ player: c.player, short: c.short, full: c.full, tier: c.tier, moon: c.moon, ask: c.ask, askCost: c.askCost, used: c.used, orders: c.orders || null, alive: c.alive, mergedInto: c.mergedInto,
        people: c.people + back[c.id].people, res: { wood: c.res.wood + back[c.id].wood, stone: c.res.stone + back[c.id].stone, iron: c.res.iron + back[c.id].iron, uranium: (c.res.uranium || 0) + back[c.id].uranium, helium: (c.res.helium || 0) + back[c.id].helium } })),
      nations: game.nations.map(n => ({ people: n.people, alive: n.alive, hostile: !!n.hostile, war: n.war || {}, ws: n.ws || null, warn: n.warn || null,
        brokeAt: n.brokeAt || null, nukedAt: n.nukedAt || null, want: n.want || null, iron: n.iron ?? CFG.iron.aiStart, hitBy: n.hitBy || null })),
      truces: game.truces, truceCool: game.truceCool, truceBroken: game.truceBroken, pwar: game.pwar,
      buildings: game.buildings.map(b => { const x = keptState(b); return x ? [b.i, b.type, b.ready || 0, x] : [b.i, b.type, b.ready || 0]; }),
      links: game.links.map(L => ({ kind: L.kind, a: L.a, b: L.b, path: L.path, t: L.t, dir: L.dir, cargo: L.cargo || null, to: L.to ?? -1, out: L.out || null, wait: L.wait })),
      routes: game.routes,
      missiles: game.missiles.filter(m => !m.done),
      spaceShots: (game.spaceShots || []).filter(m => !m.done), ssN: game.ssN || 0,
      bridges: game.bridges.map(br => [br.s, br.b, br.len, br.tiles]),
      rockets: game.buildings.filter(b => b.type === 'pad' && (b.rocket || b.paused)).map(b => [b.i, b.rocket ? b.rocket.iron : -1, b.rocket ? b.rocket.fuel : 0, b.paused ? 1 : 0]),
      flights: game.flights.filter(f => !f.done).map(f => [f.x, f.y, f.vx, f.vy, f.a, f.fuel, f.landed ? 1 : 0, f.everOrbit ? 1 : 0, f.n, f.throttle, f.pad ?? null, f.home ?? null,
        f.over || 0, f.h || 0, f.vh || 0, f.gx ?? null, f.gy ?? null, f.gvx || 0, f.gvy || 0, f.left ? 1 : 0, f.crew || 0, f.kit || null,
        f.ship ? [f.sn, f.hp ?? 1, f.dock ?? null, f.heat || 0, f.hot ? 1 : 0] : null, f.player ?? 0]),
      runs, cam: { x: cam.x, y: cam.y, zoom: cam.zoom, follow: cam.follow, offX: cam.offX, offY: cam.offY, a0: cam.a0 },
      players: game.players || null, bots: game.bots || null, botMood: game.botMood || null, peaks: game.peaks || null, rs: game.rs ?? null, cheaters: game.cheaters || null, nuked: game.nuked || null, boiled: game.boiled || null, moonIn: game.moonIn || null, shipN: game.shipN || 0,   // a shared world's players
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    game.savedAt = game.time;
    saveFailed = false;
  } catch (e) {                                    // (storage full or blocked: say so once, and the top bar shows FAILED)
    if (!saveFailed) { console.warn('Autosave failed', e); toast('Autosave failed: check this browser\'s storage before closing the game.', { alert: true }); }
    saveFailed = true;
  }
}
// lay a save over the freshly generated (same seed, so same) world
function loadGame(sv) {
  // refuse a save that doesn't fit this version of the game (map size, building types), before touching anything
  if (!Array.isArray(sv.runs) || sv.runs.length % 2 || !Array.isArray(sv.countries)) throw new Error('save has no readable territory');
  let tiles = 0;
  for (let k = 0; k < sv.runs.length; k += 2) {
    const v = sv.runs[k], n = sv.runs[k + 1];
    if (!Number.isInteger(n) || n <= 0 || !Number.isInteger(v) || v > sv.countries.length || v < -game.nations.length) throw new Error('save has a broken territory run');
    tiles += n;
  }
  if (tiles === ND) { sv.runs.push(0, N - ND); tiles = N; }   // (saved before the Moon had tiles: its rows are nobody's)
  if (!Number.isFinite(sv.time) || tiles !== N || !sv.countries.length || !Array.isArray(sv.links) || !Array.isArray(sv.buildings) ||
      sv.buildings.some(b => !Array.isArray(b) || !Number.isInteger(b[0]) || b[0] < 0 || b[0] >= N || !CFG.buildings[b[1]])) throw new Error('save does not fit this version');
  // (saved before the Moon's ores moved: its old ones. A v2 Moon becomes v3: the same deposits plus the extra
  // helium-3, laid after them, so nothing already there moves; the host then hands v3 to anyone who joins)
  matchMoon(sv.mv === 2 ? 3 : sv.mv);
  if (Array.isArray(sv.nations) && !sv.nations.length) game.nations.length = 0;   // (a world with AI players, no nations)
  owner.fill(0); countryOf.fill(-1); aiOf.fill(0); building.fill(0); frontier.clear(); pfront.clear();
  game.buildings = []; game.stations.length = 0; game.ports.length = 0; game.countries = []; game.ownedCount = 0;
  for (const sc of sv.countries) {
    const c = newCountry({ people: sc.people, res: sc.res, player: sc.player || 0 });   // (saves from before players: all yours)
    Object.assign(c, { short: sc.short, full: sc.full, tier: sc.tier, moon: sc.moon, alive: sc.alive, mergedInto: sc.mergedInto });
    if (sc.ask) c.ask = sc.ask;                    // (supply requests and use tallies: saves from before them have none)
    if (sc.used) c.used = sc.used;
    if (sc.askCost) c.askCost = sc.askCost;
    if (sc.orders) c.orders = sc.orders;
  }
  game.nations.forEach((n, k) => { const sn = sv.nations[k]; if (sn) { n.people = sn.people; n.alive = sn.alive; n.hostile = !!sn.hostile;
    // (a save from before wars were per player: a hostile nation is at war with every player, as it was then)
    n.war = sn.war || (sn.hostile ? Object.fromEntries(game.countries.filter(c => c.alive).map(c => [c.player, 1])) : {});
    n.ws = sn.ws || {}; n.warn = sn.warn || null; n.want = sn.want || null; n.brokeAt = sn.brokeAt || {}; n.nukedAt = sn.nukedAt || {};
    if (sn.iron != null) n.iron = sn.iron; if (sn.hitBy) n.hitBy = sn.hitBy; } });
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
  // (space stations are gone from the game: a save from before them drops its sv.orbitals and sv.supplyRuns, people
  // and goods aboard with them, and its pads' `supply` isn't kept, so they fly rockets again)
  game.flights = (sv.flights || []).map(([x, y, vx, vy, a, fuel, landed, everOrbit, n, throttle, pad, home, over, h, vh, gx, gy, gvx, gvy, left, crew, kit, sh, player]) => {
    const inside = Math.hypot(x - DISK.cx, y - DISK.cy) < DISK.R;
    if (over == null) { over = inside ? FLY_HOME : 0; h = landed ? 0 : inside ? 30 : 0; vh = 0; }   // (saved before rockets flew over the ground)
    return { x, y, vx, vy, a, fuel, throttle: throttle ?? 1, engine: false, pad, home, over, h, vh, gx, gy, gvx, gvy, crew: crew || 0, kit: kit || { wood: 0, stone: 0, iron: 0 },
      landed: !!landed, left: left != null ? !!left : !inside, orbit: false, everOrbit: !!everOrbit, t: 10, trail: [[x, y]], n: n || ++rocketCount,
      player: player ?? game.countries[home ?? -1]?.player ?? 0, ...(sh ? { ship: true, sn: sh[0], hp: sh[1], dock: sh[2], heat: sh[3] || 0, hot: !!sh[4] } : {}) };
  });
  rocketCount = Math.max(rocketCount, ...game.flights.map(f => f.n), 0);
  for (const [bi, iron, fuel, paused] of sv.rockets || []) {   // rockets being built or waiting on their pads
    const b = buildingAt(bi);
    if (!b || b.type !== 'pad') continue;
    if (iron >= 0) b.rocket = { iron, fuel };
    if (paused) b.paused = true;
  }
  game.links = sv.links;
  game.missiles = Array.isArray(sv.missiles) ? sv.missiles : [];   // shots still in the air (saves from before: none)
  game.spaceShots = Array.isArray(sv.spaceShots) ? sv.spaceShots : []; game.ssN = sv.ssN || 0;
  for (const m of game.missiles) if (m.ship != null) rocketCount = Math.max(rocketCount, m.ship);   // (its target ship may be gone)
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
  const HOME = BUILD_BAR.base, UP = BUILD_BAR.moon;
  if (sv.hotbar) {                                 // keep the 2 most recently used builds that aren't one of the fixed three
    const used = sv.barUsed || sv.hotbar.map((t, k) => 10 - k);
    const recent = sv.hotbar.map((t, k) => ({ t, u: used[k] || 0 })).filter(o => o.t && CFG.buildings[o.t] && !HOME.fixed.includes(o.t))
      .sort((a, b) => b.u - a.u).slice(0, 2);
    const slot = t => (t && CFG.buildings[t] && !CFG.buildings[t].vehicle ? t : null);   // trucks and boats launch from their card now
    if (sv.hotbar.length === 5) game.hotbar = [...HOME.fixed, slot(sv.hotbar[3]), slot(sv.hotbar[4])];   // already the new bar: same places
    else game.hotbar = [...HOME.fixed, recent[0] ? recent[0].t : null, recent[1] ? recent[1].t : null];
    game.barUsed = sv.hotbar.length === 5 && sv.barUsed ? sv.barUsed : [0, 0, 0, 2, 1];
    game.useTick = Math.max(2, sv.useTick || 0);
    for (const k of [3, 4]) if (!game.hotbar[k]) game.hotbar[k] = HOME.start.find(t => !game.hotbar.includes(t)) || null;   // an empty slot gets a starter
  }
  game.moonBar = [...UP.fixed, ...UP.start]; game.moonUsed = [0, 0, 0, 0, 0];
  if (Array.isArray(sv.moonBar) && sv.moonBar.length === 5) {
    const ok = t => (t && fitsBar(t, true) && !UP.fixed.includes(t) ? t : null);
    game.moonBar = [...UP.fixed, ok(sv.moonBar[3]), ok(sv.moonBar[4])];
    if (Array.isArray(sv.moonUsed) && sv.moonUsed.length === 5) game.moonUsed = sv.moonUsed;
    for (const k of [3, 4]) if (!game.moonBar[k]) game.moonBar[k] = UP.start.find(t => !game.moonBar.includes(t)) || null;
  }
  // an Earth bar from before the Moon had its own: Moon-only builds leave it
  for (const k of [3, 4]) if (game.hotbar[k] && !fitsBar(game.hotbar[k], false)) game.hotbar[k] = HOME.start.find(t => !game.hotbar.includes(t)) || null;
  game.seenTech = new Set(sv.seenTech || sv.unlocked);   // from before NEW tags: nothing is new
  if (sv.cheaters) game.cheaters = sv.cheaters;
  game.nuked = Array.isArray(sv.nuked) ? sv.nuked : [];
  game.boiled = Array.isArray(sv.boiled) ? sv.boiled : [];
  game.moonIn = Array.isArray(sv.moonIn) ? sv.moonIn : [];
  game.shipN = Math.max(sv.shipN || 0, ...game.buildings.map(b => (b.ship && b.ship.n) || 0));
  scarCraters();                                   // the nuked wasteland, and the deposits it took
  if (sv.players) { game.players = sv.players; game.peaks = sv.peaks || [sv.peakPop]; game.rs = sv.rs ?? 1; }
  else if (Array.isArray(sv.peaks)) game.peaks = sv.peaks;   // a solo world keeps each player's peak too
  game.botMood = ['peaceful', 'easy', 'hard'].includes(sv.botMood) ? sv.botMood : 'easy';   // how keen AI players are on war
  game.bots = Array.isArray(sv.bots) ? sv.bots : [];   // computer players (aiplayer.js) carry on where they were
  // A world with AI players saved without each player's peak (v301-v303's new worlds, or AI players added to a solo
  // world) counted their people as yours: your peak, and what it unlocked, were theirs. Yours again: your people now,
  // and only what that unlocks (what's left of the rest locks again).
  if (game.bots.length && !sv.peaks) {
    let mine = 0;
    for (const c of game.countries) if (c.alive && c.player === ME) mine += c.people || 0;
    game.peakPop = Math.round(mine); game.peaks = []; game.peaks[ME] = game.peakPop;
    game.unlocked = new Set([...game.unlocked].filter(t => CFG.buildings[t] && isUnlocked(t, ME)));
  }
  scanNationTiles();
  buildFronts();
  recomputeNetwork();
  fillLayer.img.data.fill(0); borderLayer.img.data.fill(0);
  for (let t = 0; t < N; t++) if (owner[t] || aiOf[t]) paintTerr(t);
  markDirty(fillLayer, 0, 0); markDirty(fillLayer, W - 1, H - 1); markDirty(borderLayer, 0, 0); markDirty(borderLayer, W - 1, H - 1);
  // (a world whose last country has fallen still loads: you can watch it, or rejoin a shared one)
  if (sv.cam) { Object.assign(cam, sv.cam); applyFollow(); }   // (the camera lock on the Moon or a planet too)
  game.savedAt = game.time;
}
// The save is there but won't load: never write over it. Say so, with Retry, Download save (a copy to keep) and New map.
function showSaveRecovery() {
  noSave = true;
  const ld = $('loading');
  if (!ld) return;
  ld.innerHTML = `<div class="save-recovery" role="alert"><h2>Couldn't load your world</h2>
    <p>Your save is still in this browser. Retry, or download a copy to keep, before starting a new map.</p>
    <button id="save-retry">Retry</button><button id="save-backup">Download save</button><button id="save-new">New map</button></div>`;
  $('save-retry').onclick = () => location.reload();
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
//   build {i, type} · bridge {s, i} · push {x, y, pct} · halt {} (stop your advances) · fire {x, y} · paste {x, y, items} · upgrade {i}
//   pad {i} · supply {i, n} (n = null: stop) · expand {n} (station number) · settle {id} (expedition) · demolish {i}
//   truce {to} · truceAns {from, yes} · untruce {to} (to: 'n' + nation index or 'p' + player id) · addbot {skill} (host)
// ======================================================================
function applyCommand(pid, cmd) {
  if (NET.on) planCache = { key: null, val: null };   // (a hover cache: every screen plans from scratch)
  const pct0 = cmdPct;
  cmdPct = clamp(+cmd.pct || 25, 1, 100);
  try { return applyAs(pid, cmd); } finally { cmdPct = pct0; }
}
function applyAs(pid, cmd) {
  return asPlayer(pid, () => {
    const b = Number.isInteger(cmd.i) ? buildingAt(cmd.i) : null, own = !!b && isMine(b.i);
    switch (cmd.t) {
      case 'build': return CFG.buildings[cmd.type] ? tryBuild(cmd.i, cmd.type) : undefined;
      case 'clearOrders': { const C = liveCountry(cmd.c); if (C && C.player === PID) C.orders = null; return; }
      case 'bridge': return buildBridge(cmd.s, cmd.i);
      case 'push': return startPush(cmd.x, cmd.y, clamp(+cmd.pct || 25, 1, 100));
      case 'halt': return haltPushes();
      case 'cheat': return cheatAs(PID, cmd);
      case 'fire': return cmd.ship != null ? fireAtShip(+cmd.ship, cmd.w === 'nuke' ? 'nuke' : 'missile')
        : cmd.sp ? (Number.isFinite(+cmd.x) && Number.isFinite(+cmd.y) ? fireIntoSpace(+cmd.x, +cmd.y, cmd.w === 'nuke' ? 'nuke' : 'missile', null) : undefined)
        : fireMissile(cmd.x, cmd.y, cmd.w === 'nuke' ? 'nuke' : 'missile');
      case 'laser': return laserCmd(cmd);
      case 'paste': return pasteAt(cmd.x, cmd.y, cmd.items);
      case 'upgrade': return own && b.type === 'settlement' ? upgradeCity(b) : own && b.type === 'turret' ? upgradeTurret(b) : undefined;
      case 'pad': return own && b.type === 'pad' ? padClick(b) : undefined;
      case 'padpause': return own && b.type === 'pad' ? togglePad(b) : undefined;
      case 'dock': return !own || b.type !== 'dock' ? undefined : cmd.a === 'build' ? startShip(b) : cmd.a === 'pause' ? toggleDock(b) : cmd.a === 'launch' ? launchShip(b) : undefined;
      case 'demolish': return own && b.type !== 'ruin' ? demolish(b) : undefined;   // (ruins can't be cleared: only taken)
      case 'ferry': {                              // a colony's home pad: supply it (on) or build rockets to fly (off)
        if (!own || b.type !== 'pad' || !shuttleOf(b)) return;
        b.launch = !cmd.on;
        return toast(cmd.on ? `This pad now supplies ${shuttleNames(b)}: each full tank sends a shuttle up` : `This pad builds rockets for you to fly again; ${shuttleNames(b)} get${/ and /.test(shuttleNames(b)) ? '' : 's'} no supplies until you switch it back`);
      }
      case 'settle': {
        const e = game.expeditions.find(x => x.id === cmd.id && !x.done && (x.player ?? 0) === PID);
        return e ? settleExpedition(e) : undefined;
      }
      case 'steer': {                              // the keys a player steers their truck, boat or rocket with
        const v = cmd.v === 'f' ? game.flights.find(f => f.n === cmd.id && !f.done) : game.expeditions.find(x => x.id === cmd.id && !x.done);
        if (v && (v.player ?? 0) === PID) v.in = cmd.k & 31;
        return;
      }
      case 'moonsettle': {                         // set down right here on the Moon and found the colony (see canMoonSettle)
        const f = game.flights.find(q => q.n === cmd.id && !q.done);
        if (!f || (f.player ?? 0) !== PID || !canMoonSettle(f)) return;
        f.engine = false; f.h = 0; f.vh = 0; f.gvx = 0; f.gvy = 0;
        return touchDown(f);
      }
      case 'shipdock': {                           // a warship near its empty star dock, slow: straight into it (see canShipDock)
        const f = game.flights.find(q => q.n === cmd.id && !q.done);
        if (!f || (f.player ?? 0) !== PID || !canShipDock(f)) return;
        const d = shipDockAt(f).b;
        f.engine = false; f.h = 0; f.vh = 0; f.gvx = 0; f.gvy = 0;
        f.gx = d.i % W + 0.5; f.gy = ((d.i / W) | 0) + 0.5;
        return touchDown(f);
      }
      case 'engine': {
        const f = game.flights.find(q => q.n === cmd.id && !q.done);
        if (!f || (f.player ?? 0) !== PID) return;
        if (cmd.on === false) { f.engine = false; return; }
        return toggleEngine(f, !!cmd.keep);
      }
      case 'throttle': {                           // the touch throttle lever: a throttle setting, 0..1
        const f = game.flights.find(q => q.n === cmd.id && !q.done);
        return f && (f.player ?? 0) === PID ? setThrottle(f, cmd.v) : undefined;
      }
      case 'war': return declareWar(cmd.to);        // declare war on a player ('p1'): mortars open fire
      case 'truce': return offerTruce(cmd.to);   // offer a truce to a nation ('n3') or a player ('p1')
      case 'truceAns': return Number.isInteger(cmd.from) ? answerTruce(cmd.from, !!cmd.yes) : undefined;
      case 'untruce': return breakTruce(cmd.to);
      case 'join': return joinPlayer(PID, cmd);   // (only the host makes these: mp.js drops one sent by a guest)
      case 'addbot': return PID === 0 ? addBot(+cmd.skill || 3) : undefined;   // a computer player (aiplayer.js): the host's to add
      case 'botmood': return PID === 0 ? setBotMood(cmd.mood) : undefined;   // how keen AI players are on war: the host's to set
      case 'rejoin': return rejoin(PID, spotOf(cmd));   // out of the game: a fresh start in the same world (where they tapped)
      case 'spawn': return spawnPlayer(PID, spotOf(cmd));   // a player who just joined: their start, where they tapped
      case 'name': {                               // a player's name in a shared world
        const nm = typeof cmd.name === 'string' ? cmd.name.trim().slice(0, 24) : '';
        if (nm && game.players && game.players[PID]) game.players[PID].name = nm;
        return;
      }
    }
  });
}
// this screen's actions (with multiplayer, a guest's go to the host instead, and come back in the world it sends)
function act(cmd) {
  if (cmd.pct == null) cmd = { ...cmd, pct: game.sendPct };   // every command carries the sender's send-%
  return NET.on ? NET.act(cmd) : applyCommand(ME, cmd);
}

// ======================================================================
// main loop
// ======================================================================
// (`lead`, how far the picture runs ahead of the last sim step, is declared with the Moon's view frame: see viewMoonFrame)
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
  setTimeout(start, 40);
}

function start() {
  if (unreadableSave && !params.has('join')) return showSaveRecovery();
  const t0 = performance.now();
  generateWorld();
  paintTerrain();
  paintSun();
  paintVulcan();
  for (const b of Object.values(BODY)) b.paint(b);
  makeStars();
  iconFill();
  cam.x = spawn.x + 0.5; cam.y = spawn.y + 0.5;
  // a new world (not a saved one, not a friend's you're joining): AI players instead of the old nations
  if (!RESUME && !params.has('join')) { dropNations(); spawnWorldBots(); }
  if (RESUME) {
    try { loadGame(RESUME); }
    catch (e) {                                     // a save that won't load: keep it, and offer Retry / Download / New map
      console.warn('Could not load the save', e);
      return showSaveRecovery();
    }
  }
  if (['garrison', 'cheat', 'name', 'fresh'].some(k => params.has(k))) sendLinkCheat();
  buildMenu();
  bindTouchButtons();
  checkUnlocks(true);
  renderNewBadges();
  // autosave every 10 s, in a moment the browser has nothing else to do (not in the middle of a frame)
  setInterval(() => (window.requestIdleCallback ? requestIdleCallback(saveGame, { timeout: 2000 }) : saveGame()), 10000);
  if (ARENA) {                                     // ?arena: the AI test world (prototype/arena.js)
    noSave = true;
    const sc = document.createElement('script');
    sc.src = 'arena.js?v=375';
    document.body.appendChild(sc);
  }
  if (params.has('bot')) {                         // ?bot: a simple AI plays your side (prototype/bot.js), for playtesting
    const sc = document.createElement('script');
    sc.src = 'bot.js?v=375';
    document.body.appendChild(sc);
  }
  window.addEventListener('beforeunload', saveGame);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); });
  window.__game.genMs = Math.round(performance.now() - t0);
  const ld = $('loading');
  if (ld) ld.remove();
  if (RESUME && !noSave) toast(`Welcome back: game loaded (seed ${SEED}, ${fmtTime(game.time)} played). It autosaves every 10 s; ${say('N starts a new map', 'New map is in the Build menu')}.`);
  else if (!newPlayer) toast(`Map seed ${SEED} · this seed's far planet: ${SEED_PLANET.name}, a ${SEED_PLANET.kind === 'gas' ? 'gas giant' : 'rocky world'}${say(' (click it in space to visit)', '')}`);

  NET.boot();                                      // a shared world (?host= / ?join=): connect (mp.js)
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
    if (hudT > 0.1) { updateLaunchPad(); if (TOUCH) updateTouchButtons(); else updatePcButtons(); updateHaltButtons(); updateHud(); checkAwaiting(); updateInspect(); truceAskUI(); hudT = 0; }
  }
  requestAnimationFrame(frame);
}

// handy for debugging/testing in the browser console
window.__game = { RFX, shuttleAt, padWorld, launchRocket, predictPath, moonAt, flyStep, touchKind, takeRocket, gridToWorldAt, MOON, FLY_HOME, FLY_MOON, moonColony: (x = moonGridX, y = moonGridY, n = 60) => arrive({ tx: x + 0.5, ty: y + 0.5, n, kit: { wood: 150, stone: 150, iron: 150 }, player: PID }), moonGridX, moonGridY, MOON_X0, MOON_Y0, MOON_S, onMoon, simTick, resetSimCaches, joinPlayer, myCountries, applyCommand, act, ME, isMine, asPlayer, TOUCH, DISK, orbitOf, inspect, pickAt, updateInspect, touchTap, mouse, nextVehicle, game, cam, CFG, SEED, tick, updateHud, liveCountry, countryAt, activeCountry, nearestCountryTo, countryOf, isUnlocked, toggleBuildMenu, startPush, SEED_PLANET, planetRecipe, BODY, LOCK, followBody, genericPos, genericBiomeAt, moonPos, sunPos, vulcanPos, followVulcan, vulcanBiomeAt, vulcanBiome, followSun, followMoon, lockWorld, moonBiomeAt, moonBiome, applyFollow, toWorld, toScreen, tryBuild, launchExpedition, recomputeNetwork, idx, biome, owner, landmass, isCoastal, OCEAN, depositOf, deposits, canBuild, aiOf, nationAt, defenseAt, fireMissile, setAiming, explode, saveGame, SAVE_KEY, recomputeBuildings, building, buildingAt, freePeople, params, isHarvested, harvestGain, render, recomputeNetwork2: recomputeNetwork, aiTake, stepRaid, tryIntercept, gunStep, yourMortars, underFire, isMilitary, aiThink, aiFire, provoke, pickWeapon, launchShot, keys, settleExpedition, settleSite, takeWheel, settlementGain, settlementCap, settlementLevel, isServed, sideOf, stopSaving: () => { noSave = true; }, bridgePlan, bridgeClick, bridgeAt, setTool, clickAt, supplyWish, shortOf, askFor, placeBuilding, arrive, upgradeCity, upgradeStep, cityLevel, poweredShare, poweredHousing, feedLaser, toggleLaser, fusionBlast, laserState: () => ({ laserMode, laserHeld }) };
init();

// ?perf (remembered on this device until ?perf=0): a speed meter in the corner, to find out what makes a phone lag.
// Frames a second, the slowest frame, and how many ms of each frame go to each part of the game's own work. If the
// frames are slow but the parts add up to little, the time is going to the phone's graphics, not the game's code.
function perfOn() {                               // (a function, not a const: the game boots before this line is reached)
  try { if (params.has('perf')) localStorage.setItem('mc-perf', params.get('perf') === '0' ? '' : '1'); return !!localStorage.getItem('mc-perf'); }
  catch (e) { return params.has('perf') && params.get('perf') !== '0'; }
}
function startPerfMeter() {
  const parts = ['simTick', 'render', 'updateHud', 'updateInspect', 'updateTouchButtons', 'drawSpace', 'drawAtmosphere', 'drawWorldImage',
    'flushLayer', 'drawFar', 'paintFar', 'drawTownCentres', 'drawRoads', 'drawPipes', 'drawBridges', 'drawUraniumGlow', 'strokeRoute',
    'drawDepositsDetail', 'drawVehicles', 'drawFlights', 'drawPops', 'drawCityLevels', 'drawRingFx', 'drawRings',
    'drawCountryLabels', 'drawMissiles', 'drawClaimFlash', 'drawSun', 'drawMoon', 'drawOuterBodies', 'drawVulcan'];
  const T = {};
  const wrap = (obj, k, label) => {
    const f = obj[k];
    if (typeof f !== 'function') return;
    T[label] = 0;
    obj[k] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { T[label] += performance.now() - t; } };
  };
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
