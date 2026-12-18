'use strict';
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
  // until none are left. Shelling alone never takes a city below `shellFloor` of its housing: only troops finish it.
  // (Shells and missiles knock down a city's hit points, which shrinks its housing down to that same floor: see CFG.cityHp.)
  // Each city also stores goods: `store` x the per-city amounts in CFG.storage.
  // People above a country's housing die off slowly (`shrink` = share of the excess per second).
  settlement: { reach: 12, perMW: 12.5, shrink: 0.01, spacing: 10, unpowered: 300, shellFloor: 0.1,
                levels: [{ name: 'Village', housing: 120, zone: 5, store: 1 },
                         { name: 'Town', housing: 300, zone: 6, store: 2, cost: { wood: 100, stone: 100 }, moonCost: { stone: 100, iron: 100 } },
                         { name: 'City', housing: 700, zone: 8, store: 4, cost: { stone: 300, iron: 80 } },
                         { name: 'Metropolis', housing: 1600, zone: 10, store: 8, cost: { stone: 900, iron: 300 } },
                         { name: 'Megacity', housing: 4000, zone: 12, store: 16, cost: { stone: 2500, iron: 1000 } },
                         { name: 'Megalopolis', housing: 10000, zone: 14, store: 32, cost: { stone: 6000, iron: 2500 } }] },
  startResources: { wood: 100, stone: 100, iron: 0 },   // enough for one more settlement
  // An expedition takes the same share of its country's stockpile as of its people (the send %),
  // and at least this much if home has it: enough for a cabin and a camp.
  expeditionKit: { wood: 40, stone: 40 },
  // what one train / ship carries per trip. Goods and people ride the vehicle, so long routes deliver slower and later.
  vehicles: { rail: { cargo: 30, people: 20 }, sea: { cargo: 80, people: 16 }, rocket: { cargo: 2500, people: 15 } },   // a cargo ship holds more than a train: slower (9 vs 12 tiles/s), but carries well over twice as much. A supply shuttle (rocket) carries far more again, a whole nuclear plant's iron and uranium in one run, but only as often as its pad fuels it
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
  // generous (enough for a long building spree); iron is tighter, because it is what war runs on.
  storage: { wood: { base: 100, city: 300 }, stone: { base: 100, city: 300 }, iron: { base: 30, city: 60 }, uranium: { base: 20, city: 20 }, helium: { base: 10, city: 10 } },
  // AI nations keep iron under the same rule: they mine the iron in their land, plus a small trickle so none is ever unarmed.
  iron: { aiStart: 30, aiTrickle: 0.15 },
  prodPerTile: { forest: 0.1, stone: 0.12, iron: 0.1, uranium: 0.02, helium: 0.005 },   // stone a bit richer: it's in almost everything   // per owned, connected deposit tile, per second

  // unlock = how many people your whole empire must reach (at its peak) before you can build it.
  // moonCost = its price on the Moon, where it differs (there are no trees up there, so no wood): see costAt
  buildings: {
    // the one housing building: every person lives in one. See CFG.settlement for levels, power, zones and storage.
    settlement: { cat: 'Housing', name: 'Settlement', unlock: 0, cost: { wood: 100, stone: 100 }, moonCost: { stone: 100, iron: 100 }, people: 20,
               desc: 'A new village: 20 settlers move in and it houses 120. It stores goods, and while it has people, enemies cannot take the land within 5 tiles of it without fighting them. Click a city to upgrade it: Town, City, Metropolis and beyond. From City up, the extra housing runs on power. Cities need 10 tiles between them.' },
    station: { cat: 'Transport', name: 'Station', cap: 0,  unlock: 0, cost: { wood: 50, stone: 50 }, moonCost: { stone: 50, iron: 50 },
               desc: 'Launch trucks from its card. Where a truck settles, the colony gets its own station and rail back here: trains carry people and cargo along it.' },
    port:    { cat: 'Transport', name: 'Port',    cap: 0,  unlock: 0, cost: { wood: 60, stone: 60 },
               desc: 'On the coast. Launch boats from its card. Where a boat lands, the colony gets its own port and a shipping lane back here: ships carry people and cargo along it.' },
    // not a building on one tile: a span over the water, built in two clicks (see bridgePlan). The cost shown is
    // its first tile of water; every tile after that costs a little more (CFG.bridge).
    bridge:  { cat: 'Transport', name: 'Bridge', span: true, unlock: 0, cost: { stone: 8 },
               desc: 'Click your own coast, then the land across the water. Costs stone for every tile of water it crosses, and each tile costs more than the last, so long bridges get expensive fast. Joins the land on both ends into one country; trucks drive over it and rail follows it. A bridge to free land claims the tile it lands on.' },
    // vehicles: not buildings, and not in the build menu. Launch on a station's (truck) or port's (boat) card: it rolls
    // out from there with settlers and a starter package, and you drive it to found a colony (see launchVehicle).
    truck:   { cat: 'Vehicles', name: 'Truck', vehicle: 'station', unlock: 0, cost: { wood: 20, stone: 10 }, moonCost: { stone: 10, iron: 20 },
               desc: 'Launched from a station. Drive it to free land and settle: the colony gets its own station, with rail back along the road the truck took.' },
    boat:    { cat: 'Vehicles', name: 'Boat', vehicle: 'port', unlock: 0, cost: { wood: 30 },
               desc: 'Launched from a port. Sail it to free land and settle: the colony gets its own port, with a shipping lane back along the way the boat sailed.' },
    // energy: every country has its own power budget (supply from plants, demand from machines)
    burner:  { cat: 'Energy', name: 'Wood burner', cap: 0, unlock: 200, cost: { wood: 50, stone: 50 }, gen: 8,
               desc: 'Burns wood for 8 MW of power, up to 0.25 wood/s. It only burns what your country needs.' },
    rig:     { cat: 'Resources', name: 'Mining rig',  cap: 0, unlock: 500, cost: { stone: 50, iron: 50 }, use: 4,
               from: ['camp'],
               desc: 'Build it straight on stone, iron or uranium, or click a miner\'s camp to upgrade it: 3x a camp\'s output with no workers, but runs on 4 MW. No power, no output. It mines rock, not trees.' },
    solar:   { cat: 'Energy', name: 'Solar panel', cap: 0, unlock: 700, cost: { stone: 10, iron: 5 }, gen: 1.5,
               desc: '1.5 MW, free, forever. Each panel takes a tile you can\'t use for anything else. Cover land with them.' },
    // a nuclear plant: huge power from a little uranium, but it needs the sea to cool it. 2,400 MW: a Megalopolis
    // needs (10,000 - 300) / 12.5 = 776 MW to fill, so one plant powers 3 of them with a little to spare (fusion is the step up).
    nuclear: { cat: 'Energy', name: 'Nuclear plant', cap: 0, unlock: 1500, cost: { iron: 2000, uranium: 100 }, gen: 2400, coast: true,
               desc: 'Makes 2,400 MW from uranium, enough to fill 3 Megalopolises, up to 0.05 uranium/s, only as much as your country needs. Must be on the coast: sea water cools it (on the Moon it goes anywhere: radiators shed the heat). Mine uranium with a miner\'s camp or rig on its glowing green deposits, and ships and trains bring it to the plant.' },
    // fusion: the step up from nuclear. A ring of three lasers holds a little sun burning helium-3, brought down from the
    // Moon. 24,000 MW (ten nuclear plants, about 30 Megalopolises) from 0.04 helium-3 a second, and it goes anywhere.
    // Building one takes 100 helium-3 to light it: about 18 minutes of an extractor on a full nuclear plant's power,
    // so a few solar panels can't start a fusion plant that then powers its own extractor (the Moon's ladder is nuclear first)
    fusion:  { cat: 'Energy', name: 'Fusion plant', cap: 0, unlock: 2000, moon: true, cost: { stone: 800, iron: 600, helium: 100 }, gen: 24000,
               desc: 'Makes 24,000 MW from helium-3, ten nuclear plants\' worth, up to 0.04 helium-3/s, only as much as your country needs. Goes anywhere. Takes 100 helium-3 to light it: mine it first with a helium-3 extractor on a nuclear plant\'s power. Helium-3 comes from the Moon: shuttles bring it down.' },
    // collectors: a deposit only produces once something works it. Early on that's people.
    cabin:   { cat: 'Resources', name: "Logger's cabin", cap: 0, unlock: 0, cost: { wood: 50, stone: 10 }, workers: 5, on: ['forest'],
               desc: 'Build it in a forest: it cuts the trees within 4 tiles of it. Employs 5 of the country\'s people, who can\'t be sent anywhere. It can\'t go within 4 tiles of another cabin.' },
    camp:    { cat: 'Resources', name: "Miner's camp",   cap: 0, unlock: 0, cost: { wood: 10, stone: 50 }, workers: 5, on: ['stone', 'iron', 'uranium'],
               desc: 'Build it on stone, iron or uranium: it mines the rock within 4 tiles of it. Employs 5 of the country\'s people, who can\'t be sent anywhere. It can\'t go within 4 tiles of another camp.' },
    // weapons
    mortar:  { cat: 'Military', name: 'Mortar', cap: 0, unlock: 300, cost: { iron: 100 }, weapon: 'shell',
               desc: 'Fires by itself at the weapons and defenses of any nation you are at war with, up to 22 tiles away, and at its cities when none are in range: each shell kills a few of the people defending it. Shells cost 5 iron and reload in under 3 seconds. Holds fire when the country is down to 20 iron.' },
    turret:  { cat: 'Military', name: 'Gun turret', cap: 0, unlock: 400, cost: { iron: 100 }, gun: true,
               desc: 'Guns down enemy soldiers pushing into your land within 9 tiles of it, by itself: 6 a second, for a little iron. Enough of them stop a wave dead.' },
    airdef:  { cat: 'Military', name: 'Air defense', cap: 0, unlock: 500, cost: { iron: 500 }, use: 2, defense: true,
               desc: 'Shoots down shells and missiles aimed at anything within 14 tiles of it. Each interception costs 8 iron, then it reloads for 3 seconds. Uses 2 MW; short on power, it reloads slower.' },
    silo:    { cat: 'Military', name: 'Missile silo', cap: 0, unlock: 600, cost: { iron: 500 }, use: 3, weapon: 'missile',
               desc: 'Press F, then click a target up to 110 tiles away. Each missile costs 10 wood and 60 iron and hits everything in a wide blast hard: a settlement it hits loses a fifth of its people and stops growing for a while. Uses 3 MW; short on power, it reloads slower.' },
    nuke:    { cat: 'Military', name: 'Nuclear silo', cap: 0, unlock: 2500, cost: { stone: 400, iron: 200 }, use: 15, weapon: 'nuke',
               desc: 'Press K, then click a target up to 220 tiles away. Each nuclear bomb costs 200 iron and 50 uranium and wipes out everything within 16 tiles: every building, every city and everyone living there, yours too. Air defense can\'t stop it. Reloads for 90 seconds. Uses 15 MW; short on power, it reloads slower.' },
    // space: ice drills turn polar ice into rocket fuel and pipe it to the launch pads, whose rockets hold it
    drill:   { cat: 'Resources', name: 'Ice drill', cap: 0, unlock: 800, cost: { stone: 20, iron: 25 }, use: 100, fuel: 0.5, reach: 30,
               desc: 'Only on polar ice, or the Moon\'s ice. Drills ice into icy rocket fuel: 0.5 fuel/s on full power, and it draws a hungry 100 MW. Its pipe lays itself onto the nearest pipe or launch pad within 30 tiles, so your drills join into one network to your pads; with no pad on its network, it waits.' },
    // helium-3: a few glittering deposits on the Moon, worked only by this, and only with a lot of power: the dust is
    // baked at furnace heat to drive the gas out, so one extractor takes a whole nuclear plant's output
    extractor: { cat: 'Resources', name: 'Helium-3 extractor', cap: 0, unlock: 1500, moon: true, cost: { stone: 200, iron: 150 }, use: 2400, on: ['helium'],
               store: { helium: 150 },   // its tanks: room to save up the 100 helium-3 a fusion plant takes (a Moon base stores only ~20)
               desc: 'Build it on a helium-3 deposit (only on the Moon): it bakes the helium-3 out of the glittering dust within 4 tiles in a red-hot kiln. Runs on 2,400 MW, a whole nuclear plant\'s worth. No power, no output. Its tanks hold 150 helium-3.' },
    // the late-game goal: a star dock builds fusion warships (see stepDocks). Only on the Moon, only for an empire that
    // has reached `peak` people and has a fusion plant, and it runs on a fusion plant's worth of power. Its depot holds
    // what a warship is built from, and it is the only place a warship refuels its helium-3.
    dock:    { cat: 'Military', name: 'Star dock', cap: 0, unlock: 5000, peak: 5000, moon: true, cost: { stone: 2500, iron: 2400, uranium: 100, helium: 100 }, use: 4000,
               store: { stone: 3000, iron: 6000, uranium: 300, helium: 300 },
               desc: 'The late-game goal. Only on the Moon, with nothing else built close by, and only once you have a fusion plant. Press Build a warship on its card: a fusion warship takes about 10 minutes and a vast amount of iron, stone and uranium, paid a little at a time as it goes up (it waits when you run short). The dock then fills the warship\'s tank with helium-3: the only place a warship can refuel. Uses 4,000 MW. Its depot holds 6,000 iron, 3,000 stone, 300 uranium and 300 helium-3.' },
    pad:     { cat: 'Transport', name: 'Launch pad', cap: 0, unlock: 800, cost: { stone: 80, iron: 60 }, store: { stone: 100, iron: 150 }, moonStore: { stone: 500, iron: 2500, uranium: 150 },
               desc: 'Has its own depot (100 stone, 150 iron; on the Moon 500 stone, 2,500 iron and 150 uranium, room for what the shuttles bring up). Builds a rocket at once, for 100 iron, whenever it has none and you have the iron. The pad holds the rocket\'s fuel: the ice drills on its pipe network pump it in, 0.5/s for each drill, so more drills fuel it faster (pads on one network share). Click a pad for its card: Fly the rocket, or pause the pad.' },
  },
  // Rockets: a launch pad with no rocket builds one at once for `iron`, as soon as the country has that much on top of
  // `ironReserve` (kept back so your mortars keep firing). Then the ice drills on the pad's pipe network pump fuel into its
  // `tank`: drill.fuel a second each on full power, shared by the network's pads filling at once. Fuel is never a country
  // stock: it's only ever in a rocket. With no rocket to fill on its network, a drill waits.
  // Space stations: a rocket in orbit can become one (Enter). It houses `cap` people per level and stores goods.
  // The pad that launched it then keeps it supplied: each rocket it builds and fuels flies up by itself (a `trip`
  // of so many seconds) with up to `people` settlers and `each` of wood, stone and iron, from what home can spare.
  // Expanding a station costs `expand` from its own stock and adds `cap` more room.
  station: { cap: 20, people: 10, each: 25, keep: 50, trip: 15, expand: { stone: 60, iron: 60 } },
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
      homeG: 1.5, moonG: 0.5, moonHold: 0.9, holdH: 20, moonLift: 4, moonPush: 0.15, moonTop: 150, moonBurn: 0.35, moonDrag: 0.15, moonSink: 0.2, moonLand: 1.5, entryH: 60, entrySink: 0.15, lift: 0.85, sink: 0.6, airBrake: 14, land: { v: 3, vh: 3, close: 2 } } },
  // The fusion warship, built at a star dock (see stepDocks). `build`: seconds it takes on full power; `cost`: what it
  // takes in all, paid a slice at a time as it goes up (it waits while the dock's country is short of any of it).
  // `tank`: helium-3 it holds, filled from the country's stock at `refuel` a second, only while it sits on its dock.
  // `size`: how long it is, in tiles.
  // `flight`: how it flies, over the rocket's (CFG.rocket.flight): heavier when empty, its fuel a smaller share of it,
  // and a fusion drive that throws it out far faster, so a full tank lasts ve x wet / thrust = 270 s at full throttle
  // and is worth ve x ln(4/3) = 1870 tiles/s: the Moon to low Earth orbit takes about half of it.
  // Its hull takes a harder landing than a rocket's (`land`), and it can set down on water.
  // heReserve: the helium-3 a dock leaves in its country for each fusion plant there: it refuels only from what's above that
  // intercept: a silo's shot at a warship in flight. It reaches a ship up to `reach` tiles from the silo (by weapon: far enough
  // for low orbit over a silo near the rim, which is past 120 up), flies `speed` tiles a second and takes `min` to `max` seconds:
  // time enough for its pilot, warned, to burn off course.
  warship: { dockR: 3, heReserve: 100, intercept: { reach: { missile: 200, nuke: 300 }, speed: 40, min: { missile: 5, nuke: 7 }, max: 9 }, build: 600, cost: { iron: 15000, stone: 6000, uranium: 400 }, tank: 150, refuel: 0.5, size: 8.5,
    // airBrake / sink: its broad hull catches the air far more than a rocket does (over the world only), so coming in from
    // orbit the air takes the speed off and it settles slowly: you can steer it down instead of hitting the ground.
    flight: { dry: 3, wet: 1, ve: 6500, thrust: 24, turn: 1.5, airBrake: 40, sink: 1.5, land: { v: 4, vh: 4 } },
    // The laser. It reaches the ground from low orbit (`alt` tiles above the rim at most) or flying over the world.
    // Held on, its spot sweeps after your aim at `sweep` tiles a second, burning a trench R tiles either side (the
    // Shock Furrow): a blast every `step` tiles it moves (or every `every` s standing still) that wipes out what it
    // hits, cities too, and leaves scorched land no one owns. It burns `fuel` helium-3 a second, heats up over `heatUp`
    // seconds of firing and cools in `cool`; overheated, it shuts off until the heat is down to `reset`.
    // A missile that hits the ship takes `missileHp` of its hull; a nuke destroys it. They hit within `hitR` tiles.
    laser: { alt: 320, sweep: 14, R: 4, step: 2, every: 0.5, fuel: 1.2, heatUp: 12, cool: 7, reset: 0.35, flush: 0.5,
      missileHp: 0.34, hitR: { missile: 4, nuke: 9 } },
    blastR: 40 },   // a fusion blast: a warship's reactor (or a nuked fusion plant) going off. A nuke's is 16.
  power: { burnerWood: 0.25, rigMult: 3, nukeUranium: 0.05, fusionHelium: 0.04 },   // uranium a nuclear plant burns a second at full output
  // AI nations. Their land costs the same to claim as anyone's; their cities defend the land in their zones (CFG.settlement).
  // Their cities count as fully powered. A nation that is nearly full upgrades one of its cities, up to `maxLevel`
  // (paying the upgrade's iron, the only goods it keeps); its first city starts as a Town.
  ai: { count: 7, minDist: 75, radius: [8, 14], tilesPerSettlement: 300, fill: [0.6, 0.9], growth: 0.5, maxLevel: 3, upgradeAt: 0.9,
        // v2: nations play the game. Every `think` seconds each one may build a weapon, found a settlement and claim land.
        think: 2, expandAt: 0.75, expandShare: 0.05, maxTiles: 5000, settleGain: 40,
        tilesPerMortar: 500, maxMortars: 4, tilesPerSilo: 1200, maxSilos: 3, tilesPerAirDef: 900, maxAirDefs: 2, tilesPerTurret: 500, maxTurrets: 3,
        // Their mortars fire at your buildings and expeditions in range; their silos only once they're at war with you.
        reloadMult: { shell: 1, missile: 1 },      // they pay for every shot in iron, as you do, so they reload as fast as you
        // Soldiers: a nation whose border touches yours may turn on you (`aggression` = chance per think). At war it sends
        // waves into your land, openfront-style: `raidShare` of its people every `raidEvery` seconds while it is at least
        // `attackAt` full. A wave advances like one of your own pushes (at `raidSpeed` x the pace); each of your tiles costs it
        // the land price plus more the more crowded your country is. A nation boxed in for `boxedThinks` thinks declares war too.
        attackAt: 0.6, raidShare: 0.25, raidEvery: 20, raidSpeed: 0.5, aggression: 0.04, boxedThinks: 8 },
  // weapons: range in tiles, reload in seconds, blast radius in tiles, flight speed (tiles a second across the ground),
  // the shortest flight in seconds, and how high the arc is (its top, as a share of the distance; see flight()).
  // A blast damages the buildings in it (`damage` hits each). It doesn't kill people on open land.
  // Settlements are never destroyed (only a nuclear bomb wipes them out). A hit kills `kill` (a share) of the people
  // living there, and knocks `hpHit` off the city's hit points (100% when healthy). A city at 60% houses 60% of its
  // housing (and stores 60%, and draws power for 60%); everyone above that dies at once. At 0% it still stands, at
  // `settlement.shellFloor` of its housing, and is still its owner's: only troops take it. A city hit in the last
  // `underFire` seconds doesn't regrow its people or its hit points.
  // hp: hits any other building can take before it is destroyed. Damage repairs itself, one hit every `repairSec`.
  hp: { other: 2, repairSec: 15 },
  underFire: 25,
  // city hit points: `regrow` = share of full health a city gets back per minute once it's no longer under fire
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
  weapons: {
    shell:   { name: 'Mortar shell', range: 22, reload: 2.5, radius: 1.5, damage: 1, kill: 0.02, hpHit: 0.05, speed: 9, minDur: 1.4, arc: 0.6, cost: { iron: 5 } },
    missile: { name: 'Missile', range: 110, reload: 10, radius: 3, damage: 5, kill: 0.05, hpHit: 0.2, speed: 14, minDur: 3.5, arc: 0.35, cost: { wood: 10, iron: 60 }, moonCost: { iron: 70 } },   // no wood on the Moon
    // a nuclear bomb: `wipe` destroys every building in the blast, cities included, and kills everyone living there;
    // `noIntercept`: air defense can't touch it
    nuke:    { name: 'Nuclear bomb', range: 220, reload: 90, radius: 16, wipe: true, noIntercept: true, speed: 16, minDur: 6, arc: 0.35, cost: { iron: 200, uranium: 50 } },
    // not a weapon you fire: what a warship's reactor or a nuked fusion plant does. `noBlame`: no one started a war by it
    fusion:  { name: 'Fusion blast', radius: 40, wipe: true, noIntercept: true, noBlame: true },
  },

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
    helium: { count: 4, size: [5, 9], apart: 0.7 },   // helium-3: a handful of small deposits, at least `apart` Moon radii from each other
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

