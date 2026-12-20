'use strict';
/*
 * Settings and small helpers. Loaded first, after items.js.
 * CFG: every number of the rules that isn't an item's own (those are in items.js). Then the helpers everything uses:
 * clamp, lerp, the seeded random numbers (mulberry32, hash2, vnoise), fmtNum, MinHeap.
 */

/*
 * Factory Conquest — playable prototype of the core loop (design v3). (It was called Map Factory.)
 *
 *   land you own near a settlement -> people capacity -> people regrow -> spend people to claim land
 *   -> deposits inside your territory produce -> resources build settlements
 *
 * Every separate piece of your territory is a country with its own people,
 * stockpile and power. Expeditions found new countries; links move people and
 * cargo between them. Names grow with each country's size.
 *
 * Everything you might want to tune is in CFG below.
 * Add ?seed=123 to the URL to replay a specific map.
 */

// An error while the page loads or the world generates would otherwise leave "Generating world…" spinning
// forever with nothing said: put the error on the loading screen instead.
window.addEventListener('error', e => {
  const ld = document.getElementById('loading');
  if (ld) ld.innerHTML = `<div style="max-width:520px;text-align:center;line-height:1.5">The game couldn't start: ${String(e.message || e.error || 'unknown error').replace(/</g, '&lt;')}<br><span style="opacity:0.7;font-size:12px">Reload to try again. If it keeps happening, the details are in the browser console.</span></div>`;
});

// ======================================================================
// CONFIG — all tuning numbers live here
// ======================================================================
const CFG = {
  // The world is a disk floating in space, ringed by an ice wall.
  mapW: 1000, mapH: 1000,
  continentScale: 115,         // bigger = bigger continents (noise feature size, in tiles)
  climateScale: 150,           // bigger = larger desert regions
  iceWall: { min: 2.5, extra: 4 },  // wall thickness in tiles: min + up to extra (wobbles around the rim)
  // Polar ice: an ice continent at the north and south poles (the top and bottom of the disk). Land further than
  // `start` x the radius from the middle (north or south) is ice; its edge wanders by `wobble`, and a strait about
  // `strait` x the radius wide is sunk in front of each cap so the ice reads as its own continent.
  poles: { start: 0.83, wobble: 0.05, strait: 0.04 },
  waterFraction: 0.5,          // share of the disk (inside the wall) that is ocean
  mountainShare: 0.13,         // top X% of land by height becomes mountains
  desertShare: 0.24,           // driest X% of land becomes desert

  startPeople: 100, startRadius: 8,
  // Land still counts for each settlement's `reach` (how AI nations space out their settlements), but it houses nobody.
  landCap: { grass: 0.5, desert: 0.2, mountain: 0.1, ice: 0.05 },
  // Cities. Every person lives in a city: a country's people are the sum of its cities' people (each settlement
  // keeps its own count, b.pop). A city's level sets how many it houses. Villages and Towns need no power; from City
  // up, the housing past `unpowered` only fills with power: `perMW` people per MW, shared out evenly between the
  // country's cities. Losing power never downgrades a city: it just holds no more than a Town until power comes back.
  // Press Upgrade on a city's card to raise its level.
  // A new city must be at least `spacing` tiles from every other city. Each city protects the land in its `zone`:
  // while it has people, enemies can't claim that land, and pushing into it fights the city's people one for one
  // until none are left. Shells and missiles knock down a city's hit points, which shrinks its housing (down to at
  // least `shellFloor` of it while it stands); at 0% it is destroyed, with everyone in it: see CFG.cityHp.
  // Each city also stores goods: `store` x the per-city amounts in CFG.storage. `cost`: to upgrade to it, by world (see items.js).
  // People above a country's housing die off slowly (`shrink` = share of the excess per second).
  // `hp`: a city's hit points at that level when healthy (a shell knocks off 5, a missile 20: see weapons' hpHit). So a
  // Village falls to 3 missiles or 12 shells, a Town 5 / 20, a City 8 / 32, a Metropolis 12 / 48, a Megacity 17 / 68,
  // a Megalopolis 24 / 96.
  settlement: { reach: 12, perMW: 12.5, shrink: 0.01, spacing: 10, unpowered: 300, shellFloor: 0.1,
                levels: [{ name: 'Village', hp: 60, housing: 120, zone: 5, store: 1 },
                         { name: 'Town', hp: 100, housing: 300, zone: 6, store: 2, cost: { base: { wood: 100, stone: 100 }, moon: { stone: 100, iron: 100 } } },
                         { name: 'City', hp: 160, housing: 700, zone: 8, store: 4, cost: { base: { stone: 300, iron: 80 } } },
                         { name: 'Metropolis', hp: 240, housing: 1600, zone: 10, store: 8, cost: { base: { stone: 900, iron: 300 } } },
                         { name: 'Megacity', hp: 340, housing: 4000, zone: 12, store: 16, cost: { base: { stone: 2500, iron: 1000 } } },
                         { name: 'Megalopolis', hp: 480, housing: 10000, zone: 14, store: 32, cost: { base: { stone: 6000, iron: 2500 } } },
                         // the Moonopolis: only on the Moon, the step up from a Moon Metropolis, once the empire has reached `peak`
                         // people and owns a fusion plant. Its life support runs on a whole fusion plant: its powered housing
                         // fills at its own `perMW` (39,700 people on 24,000 MW), not the 12.5 a city on Earth gets. Its cost
                         // fits what a Moon Metropolis and one launch pad can store (see storeOf).
                         { name: 'Moonopolis', moon: true, peak: 20000, hp: 800, housing: 40000, zone: 18, store: 64, perMW: 39700 / 24000, cost: { base: { stone: 9000, iron: 4000, helium: 100 } } }] },
  startResources: { wood: 100, stone: 100, iron: 0 },   // enough for one more settlement
  // An expedition takes the same share of its country's stockpile as of its people (the send %),
  // and at least this much if home has it: enough for a cabin and a camp.
  expeditionKit: { wood: 40, stone: 40 },
  // what one train / ship carries per trip. Goods and people ride the vehicle, so long routes deliver slower and later.
  vehicles: { rail: { cargo: 30, people: 20 }, sea: { cargo: 160, people: 16 }, rocket: { cargo: 2500, people: 15 } },   // a cargo ship holds more than a train: slower (9 vs 12 tiles/s), but carries over five times as much. A supply shuttle (rocket) carries far more again, a whole nuclear plant's iron and uranium in one run, but only as often as its pad fuels it
  // Smart shipments: each country wants `base` of each resource in stock (or `keep` x its storage, if that's more);
  // an ice colony (polar ice, drills or a launch pad) wants `ice` on top. Trains and ships carry goods from countries
  // with more than they want to the ones down the line that are short (see loadAt).
  supply: { base: { wood: 100, stone: 100, iron: 30, uranium: 0, helium: 0 }, keep: 0.3, ice: { wood: 0, stone: 200, iron: 250, uranium: 0, helium: 0 },
           nuke: 40,   // uranium a country with a nuclear plant keeps in stock (on top of the rest), so ships bring it in
           fusion: 10, // helium-3 a country with a fusion plant keeps in stock, so the shuttles bring it down from the Moon
  // People too: every country wants a crew of `crew` free people (on top of its workers) to claim land and build
  // with, an ice colony `iceCrew` (ice is costly to claim and holds almost nobody). Trains and ships bring people
  // from countries with more than their crew to the ones short of theirs, hop by hop like goods. A crew never
  // dies off for lack of housing: only people above both housing and crew do.
             crew: 40, iceCrew: 100,
  // Demand. A build that fails for lack of goods asks the empire for them (`ask` = one build's worth per try, fading
  // with time constant `askTau` s); what a country spends on building it wants back (`used`, fading over `usedTau` s),
  // so a colony that is building a lot keeps getting stocked. For goods someone asks for (or is busy spending),
  // the others give down to their `floor` (base + their own asks, busy spending and rockets), not just their surplus.
             askTau: 150, usedTau: 90, busyMin: 40 },   // busy = spent at least busyMin of it lately (a building spree)

  // people regrowth:  growth/sec = rate * P * (1 - P/C) + base
  growthRate: 0.06, growthBase: 0.3,

  // people spent per tile claimed, by biome
  tileCost: { grass: 0.5, desert: 1.5, mountain: 2.5, ice: 2.5 },   // ice is as hard to claim as mountains
  // how fast a push claims land: "work" per second; a tile takes (cost / grass cost) work
  pushWorkPerSec: budget => 4 + 3 * Math.sqrt(budget),

  // Collectors harvest the deposit tiles within `collectorReach` of them (their own country's land only). A tile is
  // worked by its nearest collector, so two side by side share the same tiles: more of them on one deposit gives less each.
  collectorReach: 4,
  // Roads: settlements in the same country join up by themselves, each to its nearest neighbours within `roadMax`
  // tiles, along the grid with one or two right-angle turns, when such a route stays on that country's land.
  // Trucks drive them. For show only.
  roadMax: 34, roadLinks: 2, truckSpeed: 5,
  // Every resource can only be stockpiled so far, and cities hold the stock: a country stores `base` plus `city` x each
  // of its cities' `store` (Village 1, Town 2, City 4 ...), plus what a launch pad's depot holds. Wood and stone are
  // generous (enough for a long building spree); iron is tighter, because it is what war runs on, but its base is big, so even a
  // small country can save the 2,000 iron of a nuclear plant by the time it unlocks (1,500 people: a City, two Towns
  // and a Village store 1,300 + 100 x 9 = 2,200), while big empires' stores grow little faster than they did.
  storage: { wood: { base: 100, city: 300 }, stone: { base: 100, city: 300 }, iron: { base: 1300, city: 100 }, uranium: { base: 20, city: 20 }, helium: { base: 10, city: 10 } },
  // AI nations keep iron under the same rule: they mine the iron in their land, plus a small trickle so none is ever unarmed.
  iron: { aiStart: 30, aiTrickle: 0.15 },
  prodPerTile: { forest: 0.1, stone: 0.12, iron: 0.1, uranium: 0.02, helium: 0.005 },   // stone a bit richer: it's in almost everything   // per owned, connected deposit tile, per second

  // Everything you can build: one entry each, in items.js
  buildings: ITEMS,
  weapons: WEAPONS,   // what the weapons fire. One entry each, in items.js

  // Rockets: a launch pad with no rocket builds one at once for `iron`, as soon as the country has that much on top of
  // `ironReserve` (kept back so your mortars keep firing). Then the ice drills on the pad's pipe network pump fuel into its
  // `tank`: drill.fuel a second each on full power, shared by the network's pads filling at once. Fuel is never a country
  // stock: it's only ever in a rocket. With no rocket to fill on its network, a drill waits.
  rocket: { iron: 100, ironReserve: 20, tank: 400,
    shuttleTrip: 75,   // seconds a supply shuttle takes between two linked pads (it flies itself, there and back)
    // Flight, in tiles and seconds. Gravity pulls toward the middle of the disk: mu / r^2 beyond the rim, and weaker
    // toward the middle inside it (as inside a solid ball). A circular orbit just above the air takes about 100 s.
    // The air: full thickness over the disk, thinning out over `atm` tiles past the rim (scale height `scaleH`), none beyond.
    // Drag = drag x air x speed^2 / mass. The rocket: `dry` mass empty plus `wet` mass of fuel when the tank is full;
    // the engine pushes with `thrust` and throws fuel out at `ve`: a full tank lasts ve x wet / thrust = 37 s at full
    // throttle and is worth ve x ln(4) = 415 tiles/s of speed: reaching orbit takes about a third of it, so a Moon trip is tight.
    // Space turns the engine on and off; E/Q (or W/S) set the throttle at `throttleRate` per second; A/D turn at `turn` radians a second.
    flight: { mu: 1.08e6, atm: 120, scaleH: 35, drag: 0.008, dry: 1, wet: 3, ve: 300, thrust: 24, turn: 1.8, throttleRate: 0.8, lost: 40,
      // Over a world's map a rocket has a height: it crosses the rim `entryH` up and comes down at `homeG` over your
      // world, `moonG` over the Moon (also the Moon's pull at its surface). `lift`: the share of the engine's push that holds it up.
      // `sink`, `airBrake`: how hard the air slows a fall, and a glide across the ground, at home (strong: re-entry is hot, and the
      // air takes most of the speed off a rocket coming in from space). Touching down faster than `land` is a crash: you have to
      // all but stop. Up to `close` times that shows gold (still a crash, but nearly there), beyond it red.
      homeG: 1.5, moonSettleV: 4, moonG: 0.5, moonHold: 0.9, holdH: 20, moonLift: 4, moonPush: 0.15, moonTop: 150, moonBurn: 0.35, moonDrag: 0.15, moonSink: 0.2, moonLand: 1.5, entryH: 60, entrySink: 0.15, lift: 0.85, sink: 0.6, airBrake: 14, land: { v: 3, vh: 3, close: 2 } } },
  // The fusion warship, built at a star dock (see stepDocks). `build`: seconds it takes on full power; `cost`: what it
  // takes in all, paid a slice at a time as it goes up (it waits while the dock's country is short of any of it).
  // `tank`: helium-3 it holds, filled from the country's stock at `refuel` a second, only while it sits on its dock
  // (2.5 with a 150 tank: empty to full in a minute).
  // `size`: how long it is, in tiles.
  // `flight`: how it flies, over the rocket's (CFG.rocket.flight): heavier when empty, its fuel a smaller share of it,
  // and a fusion drive that throws it out far faster, so a full tank lasts ve x wet / thrust = 270 s at full throttle
  // and is worth ve x ln(4/3) = 1870 tiles/s: the Moon to low Earth orbit takes about half of it.
  // Its hull takes a harder landing than a rocket's (`land`), and it can set down on water.
  // heReserve: seconds of a fusion plant's full burn the dock leaves in its country for each plant there (0.5 s: just enough
  // that the plants keep running while the tank fills; otherwise the ship starts fuelling as soon as it's built)
  // intercept: a silo's shot at a warship in flight. It reaches a ship up to `reach` tiles from the silo (by weapon: far enough
  // for low orbit over a silo near the rim, which is past 120 up), flies `speed` tiles a second and takes `min` to `max` seconds:
  // time enough for its pilot, warned, to burn off course.
  warship: { dockR: 3, dockSnap: 12, heReserve: 0.5, intercept: { reach: { missile: 200, nuke: 300 }, speed: 40, min: { missile: 5, nuke: 7 }, max: 9 }, build: 60, cost: { iron: 15000, stone: 6000, uranium: 400 }, tank: 150, refuel: 2.5, size: 8.5,
    // what a missile or a nuke does to it, sized to how it looks zoomed out to the orbit view (Earth filling about
    // half the screen, zoom 0.4: the ship is drawn at its 60px floor there, about 1.5 tiles a sprite unit). Fixed
    // world sizes, the same on every screen. `r`: how close the shot must come to the ship's middle to go off,
    // checked along the whole stretch it flew each step (so a fast shot can't slip through between steps). A missile
    // must hit the core (the glowing reactor, its ring about 16 units from the middle, a little generous); a nuke just has to
    // touch the ship's icon (about 40 units round its middle). A nuke's blast then takes every warship within
    // `nukeBlast` or `r.nuke` (whichever is bigger) of where it went off (its own player's and truce partners'
    // spared). `damage`: the share of the hull a hit takes (1: destroyed outright).
    hit: { r: { missile: 25, nuke: 60 }, nukeBlast: 16, damage: { missile: 1, nuke: 1 } },
    // airBrake / sink: its broad hull catches the air far more than a rocket does (over the world only), so coming in from
    // orbit the air takes the speed off and it settles slowly: you can steer it down instead of hitting the ground.
    flight: { dry: 3, wet: 1, ve: 6500, thrust: 24, turn: 1.5, airBrake: 40, sink: 1.5, land: { v: 4, vh: 4 } },
    // The laser. It fires from anywhere, but its beam spreads (see `beam`): sharp at low-orbit range, wider and weaker
    // farther off. Held on, its spot follows your aim at once, burning a trench along every tile it sweeps (the Shock
    // Furrow): a burn every `step` tiles it moves (or every `every` s standing still) that hurts what it hits, cities too,
    // and leaves scorched land no one owns. A burn along a sweep hurts as much as `step` / `sweep` seconds on the spot
    // (up to `sweepBurns` burns a step; a longer swing spaces them out). It burns `fuel` helium-3 a second, heats up over `heatUp` seconds of firing and
    // cools in `cool`; overheated, it shuts off until the heat is down to `reset`. It never draws the tank below `reserve`
    // (of a full tank): that much is kept to fly home to the dock.
    laser: { reserve: 0.05, sweep: 14, sweepBurns: 80, step: 2, every: 0.5, fuel: 1.2, heatUp: 12, cool: 7, reset: 0.35, flush: 0.5,
      // The beam, d tiles from the ship: radius sqrt(R^2 + (spread x (d - focus))^2), sharpest (R) at `focus`; its
      // strength is (R / radius)^2 of the focus's (1 at the focus, fading but never quite gone). The ground takes
      // `ground` x strength HP a second on every tile of the spot, but nothing below `min` strength; another player's
      // warship it's locked on to (not a truce partner's) loses `ship` x strength of its hull a second, at any distance.
      // These defaults: 4 tiles at 300 (a whole hull in 4 s), 9 tiles and 18% across the world (still burns),
      // 16 tiles and 6% in high orbit (ships only), 29 tiles and 2% from Earth to the Moon (about 3.5 min a hull).
      // What it does to the ground by strength: `strong` and up, a crater (everything in it gone, the land burned and
      // no one's, as a nuke leaves it); from `min` to `strong`, a burn: buildings and cities lose hit points and may
      // live, troops in it lose that share of their people, the land keeps its owner and only browns for a while;
      // under `min`, nothing (a faint red wash where the beam lands).
      // It aims anywhere: aimed out into space it runs on up to `max` tiles. On its way it hits the first craft that
      // isn't yours or a truce partner's: a rocket loses `rocket` of itself a second (x strength);
      // or the first world it meets (the Moon's ground burns like Earth's; other worlds just glow).
      beam: { focus: 300, R: 4, spread: 0.012, ground: 2000, ship: 0.25, rocket: 1, min: 0.12, strong: 0.6, max: 6000 } },
    blastR: 90 },   // a fusion blast: a warship's reactor (or a fusion plant hit by a missile or a nuke) going off. A nuke's is 16.
  power: { burnerWood: 0.25, rigMult: 3, nukeUranium: 0.05, fusionHelium: 0.04 },   // uranium a nuclear plant burns a second at full output
  // AI nations. Their land costs the same to claim as anyone's; their cities defend the land in their zones (CFG.settlement).
  // Their cities count as fully powered. A nation that is nearly full upgrades one of its cities, up to `maxLevel`
  // (paying the upgrade's iron, the only goods it keeps); its first city starts as a Town.
  ai: { count: 7, minDist: 75, radius: [8, 14], tilesPerSettlement: 300, fill: [0.6, 0.9], growth: 0.5, maxLevel: 3, upgradeAt: 0.9,
        // v2: nations play the game. Every `think` seconds each one may build a weapon, found a settlement and claim land.
        think: 2, expandAt: 0.75, expandShare: 0.05, maxTiles: 5000, settleGain: 40,
        tilesPerMortar: 500, maxMortars: 4, tilesPerSilo: 1200, maxSilos: 3, tilesPerAirDef: 900, maxAirDefs: 2, tilesPerTurret: 500, maxTurrets: 3,
        // Their weapons hold fire at peace, as yours do; at war they fire only at the player they're at war with.
        reloadMult: { shell: 1, missile: 1 },      // they pay for every shot in iron, as you do, so they reload as fast as you
        // War is with one player at a time, for a reason. Attacking a nation is war at once. Otherwise a nation whose border
        // touches yours warns you first ("massing troops on your border") and attacks `warnSec` later, if it is boxed in
        // (`boxedThinks` thinks with nowhere to grow) or at least `bullyRatio` times stronger than you (then with a chance of
        // `aggression` a think). At war it sends waves into your land: `raidShare` of its people every `raidEvery` seconds
        // while it is at least `attackAt` full. A wave follows the same rules as one of your pushes (a wide front, at
        // `raidSpeed` x the pace), aimed at your land across the border; only a city within `siegeDist` tiles of the front
        // (`siegeFar` if the nation is `siegeRatio` times stronger) is marched on directly. `memDecay`: each think, a
        // nation's memory of a war (what it lost and took, see warStat) fades by this much (about a minute's half-life).
        attackAt: 0.6, raidShare: 0.25, raidEvery: 20, raidSpeed: 0.5, aggression: 0.02, bullyRatio: 1.5, boxedThinks: 8,
        warnSec: 30, siegeDist: 10, siegeFar: 30, siegeRatio: 2, memDecay: 0.977, boxedRatio: 0.8, ironGreed: 0.1, ironReach: 12 },
  // weapons: range in tiles, reload in seconds, blast radius in tiles, flight speed (tiles a second across the ground),
  // the shortest flight in seconds, and how high the arc is (its top, as a share of the distance; see flight()).
  // A blast damages the buildings in it (`damage` hits each). It doesn't kill people on open land.
  // A hit on a settlement kills `kill` (a share) of the people living there, and knocks `hpHit` hit points off the
  // city (a city has its level's `hp` when healthy: see settlement.levels, so a big city takes more hits). A city at 60% houses 60% of its housing (and stores 60%, and draws power for 60%);
  // everyone above that dies at once. The hit that takes it to 0% destroys it, and everyone still living there dies
  // (a country or nation left with no settlement then dies too: see checkEliminations). A nuclear bomb wipes a city
  // out at once. A city hit in the last `underFire` seconds doesn't regrow its people or its hit points.
  // hp: hits any other building can take before it is destroyed. Damage repairs itself, one hit every `repairSec`.
  hp: { other: 2, repairSec: 15 },
  underFire: 25,
  // city hit points: `regrow` = share of full health a city gets back per minute once it's no longer under fire, so a
  // big city mends more hit points a minute than a small one, and any city takes the same time to mend
  // (0 = never: a damaged city stays damaged; 0.2 = 5 minutes from 0% to 100%; 0.1 = 10 minutes)
  cityHp: { regrow: 0.2 },
  // air defense: shoots down an incoming shell or missile whose target is within `range` of it, if loaded and paid for
  airDefense: { range: 14, reload: 3, cost: { iron: 8 } },
  // gun turret: fires at the front of an enemy push (any ground it took in its last step, or its marker) within `range`
  // tiles, killing `kills` soldiers a second, one push at a time, paying `iron` per soldier. Ground within reach of an
  // enemy turret takes attackers `slow` x as long to take, so they stay under fire. A turret is upgraded in place:
  // levels 2 and 3 cost `cost` and need `unlock` people in your empire. AI nations upgrade theirs up to `aiMaxLevel`.
  turret: { iron: 0.05, slow: 2, aiMaxLevel: 2, levels: [
    { name: 'Gun turret', kills: 50, range: 10 },
    { name: 'Heavy turret', kills: 100, range: 12, unlock: 800, cost: { iron: 300 } },
    { name: 'Fortress turret', kills: 1000, range: 14, unlock: 1500, cost: { iron: 400, uranium: 10 } }] },
  mortarReserve: 20,           // your mortars fire by themselves, but not below this much iron
  // Shots out of the world: a silo whose range ring crosses the rim of your world can fire through that stretch of
  // rim (its launch window) out into space. Over the map it climbs at `climb` tiles a second; past the rim its engine
  // burns at `accel` until it's going `cruise`, then it coasts in a straight line, forever (gone after `life` seconds).
  // `burnForever`: the engine never stops; it keeps speeding up, to `maxSpeed`. It hits what it meets: the Moon
  // (a Moon tile you aim at, it flies to where that spot will be), rockets, warships, other worlds.
  // `reach`: how close it has to pass to something flying to hit it.
  spaceShot: { climb: 30, accel: 30, cruise: 90, burnForever: false, maxSpeed: 300, life: 1200, reach: { missile: 4, nuke: 9 } },
  // Bridges: tile k of water a bridge crosses costs `stone` + `grow` x (k - 1) stone, so a bridge of L tiles costs
  // stone x L + grow x L(L-1)/2: 10 tiles = 125, 20 = 350, 30 = 675, 50 = 1625. At most `maxLen` tiles of water.
  bridge: { stone: 8, grow: 1, maxLen: 50 },
  trainSpeed: 12, shipSpeed: 9,

  expeditionSpeed: 18,         // tiles per second (autopilot only: the playtest bot's expeditions)
  // Expeditions are vehicles you drive: a truck over land, a boat over water. One physics model for both:
  // thrust along the heading, drag from whatever is underneath. Top speed = accel / drag (tiles per second).
  drive: {
    truck: { accel: 26, turn: 2.8, drag: { grass: 2.4, desert: 3.4, mountain: 6.5, ice: 6.5 } },   // about 11 / 7.5 / 4 tiles a second
    boat: { accel: 9, turn: 1.6, drag: 0.9 },                                            // about 10, and it drifts
    minCrew: 10,               // a truck or boat takes the send-% of free people, but at least this many if there are
    landReach: 2,              // a boat can put settlers ashore on free land this close
  },
  outpostRadius: 5,            // land claimed on arrival
  settleGap: 4,                // tiles between a new colony's station (or port), where the vehicle stopped, and its town
  joinReach: 8,               // a new station (port) this close to one of yours that's on a rail line (sea lane) joins that line
  orderMax: 5000,             // the most of one good a country can have on order at once (see addOrder)
  routeReach: 40,              // a colony's first station or port joins its vehicle's route if it is within this many tiles of it
  railReach: 150,              // a colony with no line home and no truck road left: its new station lays track to your nearest station this close
  railPerTile: { stone: 1 },   // what that new track costs, per tile

  // the moon: a smaller world orbiting the disk, with tiles of its own (see generateMoon)
  // orbit 6: a tenth of the real Earth–Moon distance (the real Moon is ~60 Earth radii away), so the pair fit one view
  moon: {
    radius: 130, orbit: 6, period: 0,     // radius in tiles; orbit = x disk radius; period in seconds (0: what gravity sets, ~16 min)
    plainsShare: 0.42,                     // share of the moon covered by dark basalt plains (the rest is highlands)
    craters: 340,                          // how many craters to scatter (most land on the highlands)
    ironPer: 1200, stonePer: 1500,         // one iron deposit per so many Moon tiles, one stone deposit per so many
    uraniumPer: 1000, uraniumSize: [7, 14], // uranium: far richer than on your world (about 50 deposits, bigger ones)
    // helium-3: a few small deposits, at least `apart` Moon radii from each other (room for only about 3 that far apart).
    // Moon ores v3 tops them up to 7, the new ones at least `apart2` from every other helium-3 deposit; v4 tops them up
    // to `total`, at least `apart3` apart.
    helium: { count: 4, size: [5, 9], apart: 0.7, apart2: 0.4, total: 14, apart3: 0.28 },
    // Ice near the poles: none nearer the equator than `from` (share of the radius); from there to the pole, the
    // chance a patch starts rises as (how far along)^`power`, and patches grow from `size[0]` tiles out there to
    // `size[1]` at the pole, so the ice thickens into a nearly solid cap. `count` patches in all, half at each pole.
    ice: { from: 0.55, power: 3, count: 100, size: [6, 70] },
  },
  // the sun: the disk circles it once a "year". The game stays centred on the disk, so normally
  // the sun appears to circle you; lock onto the sun to see your world going around it instead.
  sun: {
    radius: 12,                            // x disk radius (the real Sun is ~109x Earth; scaled down to fit)
    distance: 18,                          // x the Earth-Moon distance (real: ~390x)
    year: 720,                             // seconds per orbit
  },
  // Vulcan: a lava world orbiting the sun, inside your world's orbit
  vulcan: {
    size: 0.7,                             // x your world's radius
    orbit: 0.45,                           // x your world's distance from the sun
    year: 217,                             // seconds per orbit (closer to the sun = faster)
    spin: 90,                              // seconds per turn on its own axis
    lavaShare: 0.2,                        // share of the surface that is open lava sea
  },
  // the outer planets (size = x your world's radius, orbit = x your world's distance from the sun,
  // spin = seconds per turn). Years follow Kepler's law: farther out = slower.
  planets: {
    aries:    { size: 0.53, orbit: 1.5, spin: 120 },   // the red planet
    zeus:     { size: 5.0,  orbit: 3.2, spin: 40 },    // banded gas giant with 3 moons
    poseidon: { size: 3.8,  orbit: 5.0, spin: 50 },    // blue ringed gas giant with 2 moons
    seedWorld: { orbit: 7.5 },                          // the far planet, generated from the map seed
  },

  tickHz: 20,
  zoomMin: 0.0001, zoomMax: 160, startZoom: 14,   // all the way in: close enough to watch the workers swing
  detailZoom: 10,              // >= this: full sprites
  cityZoom: 5,                 // <  this: map view (city icons + deposit markers)
};

// ======================================================================
// small helpers
// ======================================================================
const $ = id => document.getElementById(id);
// a phone or tablet: fingers and on-screen buttons instead of a mouse and keys
const TOUCH = window.matchMedia('(pointer: coarse)').matches;
const say = (desk, touch) => TOUCH ? touch : desk;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (c1, c2, t) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash2(x, y, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 982451653);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, s, oct) {
  let sum = 0, amp = 0.5, f = 1, norm = 0;
  for (let i = 0; i < oct; i++) { sum += amp * vnoise(x * f, y * f, s + i * 131); norm += amp; amp *= 0.5; f *= 2; }
  return sum / norm;
}
function fmtTime(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
const NUM_FMT = new Intl.NumberFormat();             // made once: toLocaleString builds a new formatter every call
function fmtNum(n) { return n >= 1000 ? NUM_FMT.format(Math.floor(n)) : String(Math.floor(n)); }
function addCost(a, b) {
  const o = { ...a };
  if (b) for (const [k, v] of Object.entries(b)) o[k] = (o[k] || 0) + v;
  return o;
}

class MinHeap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(v, key) {
    const a = this.k, b = this.v;
    let i = a.length; a.push(key); b.push(v);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p] <= a[i]) break;
      [a[p], a[i]] = [a[i], a[p]]; [b[p], b[i]] = [b[i], b[p]]; i = p;
    }
  }
  pop() {
    const a = this.k, b = this.v, top = b[0];
    const lk = a.pop(), lv = b.pop();
    if (a.length) {
      a[0] = lk; b[0] = lv;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < a.length && a[l] < a[m]) m = l;
        if (r < a.length && a[r] < a[m]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]]; [b[m], b[i]] = [b[i], b[m]]; i = m;
      }
    }
    return top;
  }
}
