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
  // until none are left. Shells and missiles knock down a city's hit points, which shrinks its housing (down to at
  // least `shellFloor` of it while it stands); at 0% it is destroyed, with everyone in it: see CFG.cityHp.
  // Each city also stores goods: `store` x the per-city amounts in CFG.storage.
  // People above a country's housing die off slowly (`shrink` = share of the excess per second).
  // `hp`: a city's hit points at that level when healthy (a shell knocks off 5, a missile 20: see weapons' hpHit). So a
  // Village falls to 3 missiles or 12 shells, a Town 5 / 20, a City 8 / 32, a Metropolis 12 / 48, a Megacity 17 / 68,
  // a Megalopolis 24 / 96.
  settlement: { reach: 12, perMW: 12.5, shrink: 0.01, spacing: 10, unpowered: 300, shellFloor: 0.1,
                levels: [{ name: 'Village', hp: 60, housing: 120, zone: 5, store: 1 },
                         { name: 'Town', hp: 100, housing: 300, zone: 6, store: 2, cost: { wood: 100, stone: 100 }, moonCost: { stone: 100, iron: 100 } },
                         { name: 'City', hp: 160, housing: 700, zone: 8, store: 4, cost: { stone: 300, iron: 80 } },
                         { name: 'Metropolis', hp: 240, housing: 1600, zone: 10, store: 8, cost: { stone: 900, iron: 300 } },
                         { name: 'Megacity', hp: 340, housing: 4000, zone: 12, store: 16, cost: { stone: 2500, iron: 1000 } },
                         { name: 'Megalopolis', hp: 480, housing: 10000, zone: 14, store: 32, cost: { stone: 6000, iron: 2500 } }] },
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
    // what a city shelled to 0% leaves (never built): empty, it houses and stores nothing and doesn't mend. Whoever
    // takes its land next gets it back as a living city, with the goods it holds (see takeSpoils).
    ruin: { cat: 'Ruin', name: 'Ruins', unlock: 1e15, cost: {},
               desc: 'The ruins of a city shelled to nothing. Nobody lives here and it serves no one. Whoever takes this land gets it back as a living city, with its share of its old owner\'s goods.' },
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
    fusion:  { cat: 'Energy', name: 'Fusion plant', cap: 0, unlock: 2000, moon: true, cost: { iron: 2000, helium: 100 }, gen: 24000,
               desc: 'Makes 24,000 MW from helium-3, ten nuclear plants\' worth, up to 0.04 helium-3/s, only as much as your country needs. Goes anywhere. Takes 100 helium-3 to light it: mine it first with a helium-3 extractor on a nuclear plant\'s power. Helium-3 comes from the Moon: shuttles bring it down.' },
    // collectors: a deposit only produces once something works it. Early on that's people.
    cabin:   { cat: 'Resources', name: "Logger's cabin", cap: 0, unlock: 0, cost: { wood: 50, stone: 10 }, workers: 5, on: ['forest'],
               desc: 'Build it in a forest: it cuts the trees within 4 tiles of it. Employs 5 of the country\'s people, who can\'t be sent anywhere. It can\'t go within 4 tiles of another cabin.' },
    camp:    { cat: 'Resources', name: "Miner's camp",   cap: 0, unlock: 0, cost: { wood: 10, stone: 50 }, workers: 5, on: ['stone', 'iron', 'uranium'],
               desc: 'Build it on stone, iron or uranium: it mines the rock within 4 tiles of it. Employs 5 of the country\'s people, who can\'t be sent anywhere. It can\'t go within 4 tiles of another camp.' },
    // weapons
    mortar:  { cat: 'Military', name: 'Mortar', cap: 0, unlock: 300, cost: { stone: 40, iron: 100 }, weapon: 'shell',
               desc: 'Fires by itself at the weapons and defenses of any nation you are at war with, up to 22 tiles away, and at its cities when none are in range: each shell knocks 5 hit points off a city (a Village has 60, a Metropolis 240) and kills a few of its people. Shells cost 5 iron and reload in under 3 seconds. Holds fire when the country is down to 20 iron.' },
    turret:  { cat: 'Military', name: 'Gun turret', cap: 0, unlock: 400, cost: { stone: 20, iron: 50 }, gun: true,
               desc: 'Guns down enemy soldiers pushing into your land within 10 tiles of it, by itself: 50 a second, for a little iron. Enough of them stop a wave dead.' },
    airdef:  { cat: 'Military', name: 'Air defense', cap: 0, unlock: 500, cost: { stone: 100, iron: 400 }, use: 2, defense: true,
               desc: 'Shoots down shells and missiles aimed at anything within 14 tiles of it. Each interception costs 8 iron, then it reloads for 3 seconds. Uses 2 MW; short on power, it reloads slower.' },
    silo:    { cat: 'Military', name: 'Missile silo', cap: 0, unlock: 600, cost: { stone: 100, iron: 400 }, use: 3, weapon: 'missile',
               desc: 'Press F, then click a target up to 110 tiles away. Each missile costs 10 wood and 60 iron and hits everything in a wide blast hard: a city it hits loses 20 hit points (a Village falls to 3, a City to 8, a Metropolis to 12) and stops growing for a while. Uses 3 MW; short on power, it reloads slower.' },
    nuke:    { cat: 'Military', name: 'Nuclear silo', cap: 0, unlock: 2500, cost: { iron: 500, uranium: 100 }, use: 15, weapon: 'nuke',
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
               desc: 'The late-game goal. Only on the Moon, with nothing else built close by, and only once you have a fusion plant. Press Build a warship on its card: a fusion warship takes about a minute and a vast amount of iron, stone and uranium, paid a little at a time as it goes up (it waits when you run short). The dock then fills the warship\'s tank with helium-3: the only place a warship can refuel. Uses 4,000 MW. Its depot holds 6,000 iron, 3,000 stone, 300 uranium and 300 helium-3.' },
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
  // heReserve: the helium-3 a dock leaves in its country for each fusion plant there: it refuels only from what's above that
  // intercept: a silo's shot at a warship in flight. It reaches a ship up to `reach` tiles from the silo (by weapon: far enough
  // for low orbit over a silo near the rim, which is past 120 up), flies `speed` tiles a second and takes `min` to `max` seconds:
  // time enough for its pilot, warned, to burn off course.
  warship: { dockR: 3, heReserve: 100, intercept: { reach: { missile: 200, nuke: 300 }, speed: 40, min: { missile: 5, nuke: 7 }, max: 9 }, build: 60, cost: { iron: 15000, stone: 6000, uranium: 400 }, tank: 150, refuel: 2.5, size: 8.5,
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
      missileHp: 0.34, hitR: { missile: 4, nuke: 9 },
      // ship against ship: the laser locks on to another player's warship up to `range` tiles away (not a truce
      // partner's) and burns `dps` of its hull a second: about 4 s from a whole hull, while heat builds as usual
      vsShip: { range: 180, dps: 0.25 } },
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
  weapons: {
    shell:   { name: 'Mortar shell', range: 22, reload: 2.5, radius: 1.5, damage: 1, kill: 0.02, hpHit: 5, speed: 9, minDur: 1.4, arc: 0.6, cost: { iron: 5 } },
    missile: { name: 'Missile', range: 110, reload: 10, radius: 3, damage: 5, kill: 0.05, hpHit: 20, speed: 14, minDur: 3.5, arc: 0.35, cost: { wood: 10, iron: 60 }, moonCost: { iron: 70 } },   // no wood on the Moon
    // a nuclear bomb: `wipe` destroys every building in the blast, cities included, and kills everyone living there;
    // `noIntercept`: air defense can't touch it
    nuke:    { name: 'Nuclear bomb', range: 220, reload: 90, radius: 16, shape: 1, wipe: true, noIntercept: true, speed: 16, minDur: 6, arc: 0.35, cost: { iron: 200, uranium: 50 } },
    // not a weapon you fire: what a warship's reactor or a nuked fusion plant does. `noBlame`: no one started a war by it
    fusion:  { name: 'Fusion blast', radius: 90, wipe: true, noIntercept: true, noBlame: true, shape: 1 },   // shape 1: inShrapnel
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
    // helium-3: a few small deposits, at least `apart` Moon radii from each other (room for only about 3 that far apart).
    // Moon ores v3 tops them up to `total`, the new ones at least `apart2` from every other helium-3 deposit.
    helium: { count: 4, size: [5, 9], apart: 0.7, total: 7, apart2: 0.4 },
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

// ======================================================================
// sprites (same item models as the concept art)
// ======================================================================
// little front-on buildings, reused to draw settlements at each level
const cot = (x, y, w, roof = '#c9553a', wall = '#e8d3a8') => {
  const h = w * 0.7;
  return `<rect x="${x - w / 2}" y="${y - h}" width="${w}" height="${h}" fill="${wall}" stroke="#6b4a2b" stroke-width="0.9"/>
    <path d="M${x - w / 2 - 1.5} ${y - h} L${x} ${y - h - w * 0.6} L${x + w / 2 + 1.5} ${y - h} Z" fill="${roof}" stroke="#6b2b1b" stroke-width="0.9" stroke-linejoin="round"/>`;
};
const blk = (x, w, h, fill) => {
  let win = '';
  for (let y = 9 - h + 3; y < 8; y += 3.5) win += `M${x - w / 2 + 1.5} ${y} H${x + w / 2 - 1.5} `;
  return `<rect x="${x - w / 2}" y="${10 - h}" width="${w}" height="${h}" fill="${fill}" stroke="#2b323d" stroke-width="0.9"/><path d="${win}" stroke="#f2d98a" stroke-width="1.1"/>`;
};
const SHADOW = '<ellipse cx="0" cy="10" rx="13" ry="3" fill="#000" opacity="0.2"/>';
const SETTLE_ART = [
  SHADOW + cot(0, 9, 13),
  SHADOW + cot(-7, 5, 8) + cot(7, 5, 8) + cot(0, 10, 10),
  SHADOW + cot(-9, 6, 8) + cot(9, 6, 8) + `<rect x="-4" y="-9" width="8" height="19" fill="#d9c7a0" stroke="#6b4a2b" stroke-width="0.9"/>
    <path d="M-5.5 -9 L0 -15 L5.5 -9 Z" fill="#4d6f96" stroke="#2c4260" stroke-width="0.9" stroke-linejoin="round"/>
    <path d="M-1.5 -5 H1.5 M-1.5 -1 H1.5" stroke="#6b4a2b" stroke-width="1.2"/>` + cot(-6, 11, 7) + cot(6, 11, 7),
  SHADOW + blk(-9, 6, 12, '#7c8fa4') + blk(9, 6, 15, '#8fa3b8') + blk(-3, 7, 20, '#5f6b7d') + blk(4, 6, 24, '#6f7d92') + cot(-11, 11, 5) + cot(11, 11, 5),
];
// Trees, boulders and ore, seen from above. Several variants of each, built from a few helpers,
// so a forest or a deposit can be drawn as many different pieces instead of one stamp per tile.
const ring = (n, R, r, fill, ox = 0, oy = 0, rot = 0) => Array.from({ length: n }, (_, k) => {
  const a = rot + k / n * Math.PI * 2;
  return `<circle cx="${(ox + Math.cos(a) * R).toFixed(1)}" cy="${(oy + Math.sin(a) * R).toFixed(1)}" r="${r}" fill="${fill}"/>`;
}).join('');
const star = (n, R, r, fill, rot = 0) => `<polygon fill="${fill}" points="${Array.from({ length: n * 2 }, (_, k) => {
  const a = rot + k / (n * 2) * Math.PI * 2, q = k % 2 ? r : R;
  return (Math.cos(a) * q).toFixed(1) + ',' + (Math.sin(a) * q).toFixed(1);
}).join(' ')}"/>`;
const TSHADOW = '<ellipse cx="2.5" cy="3.5" rx="10" ry="8" fill="#000" opacity="0.22"/>';
// a leafy canopy: a lobed dark base, then smaller, lighter clumps climbing towards the light (top left)
const broadleaf = (dark, mid, light, hi) => TSHADOW + ring(7, 6.2, 4.4, dark) + `<circle r="7" fill="${dark}"/>` +
  ring(6, 3.8, 3.6, mid, -0.8, -0.8, 0.4) + ring(4, 2.2, 2.6, light, -1.8, -1.8, 0.9) + ring(3, 1.2, 1.3, hi, -3, -3, 0.2);
// a faceted lump of rock: a base, a lit top, and three sides in different shades
const chunk = p => `<ellipse cx="1.5" cy="5.5" rx="10" ry="4.5" fill="#000" opacity="0.22"/>
  <path d="M-9 3 L-7 -4 L-2 -8 L5 -7 L9 -1 L8 5 L2 8 L-5 7 Z" fill="${p[0]}"/>
  <path d="M-7 -4 L-2 -8 L5 -7 L3 -2 L-3 -1 Z" fill="${p[1]}"/>
  <path d="M-9 3 L-7 -4 L-3 -1 L-4 4 Z" fill="${p[2]}"/>
  <path d="M3 -2 L5 -7 L9 -1 L8 5 L4 3 Z" fill="${p[3]}"/>
  <path d="M-3 -1 L3 -2 L4 3 L-4 4 Z" fill="${p[4]}"/>`;
const at = (x, y, s, inner) => `<g transform="translate(${x} ${y}) scale(${s})">${inner}</g>`;
const fleck = (x, y, s) => `<path d="M${x} ${y - s} L${x + s * 0.6} ${y} L${x} ${y + s} L${x - s * 0.6} ${y} Z" fill="#e3edf4"/>`;
const GREY = ['#7b8289', '#c2c8cd', '#9aa1a8', '#5f666d', '#878e95'], PALE = ['#8a8f8c', '#d2d5cf', '#a9ada8', '#6b706d', '#969a96'];
const RUST = ['#7a4a38', '#bd7b56', '#96604a', '#4f2f25', '#85523f'], DEEP = ['#6a3d33', '#a8654a', '#84503f', '#43261f', '#74463a'];
const SHAPES = {
  treeA: broadleaf('#2f5a2b', '#3f7a35', '#56963f', '#7bb85a'),
  treeB: broadleaf('#264d2f', '#33663a', '#447c44', '#5c9652'),
  treeD: broadleaf('#566f2a', '#718f33', '#90ad43', '#b6cc68'),
  treeC: TSHADOW + star(9, 11, 6, '#1c4030') + star(9, 8.2, 4.4, '#28573c', 0.35) + star(8, 5.4, 2.8, '#35704a', 0.7) + star(6, 2.8, 1.4, '#4d8f5f', 0.2),
  rockA: chunk(GREY),
  rockB: at(-4, 1, 0.62, chunk(PALE)) + at(5, -3, 0.5, chunk(GREY)) + at(4, 6, 0.4, chunk(GREY)),
  rockC: at(-5, -3, 0.36, chunk(GREY)) + at(4, -5, 0.3, chunk(PALE)) + at(0, 3, 0.46, chunk(PALE)) + at(8, 4, 0.28, chunk(GREY)) + at(-8, 5, 0.25, chunk(GREY)),
  oreA: chunk(RUST) + fleck(-2, -4.5, 1.7) + fleck(4.5, -1, 1.3) + fleck(-5.5, 2, 1.1),
  oreB: at(-4, 1, 0.62, chunk(DEEP)) + at(5, -3, 0.5, chunk(RUST)) + at(4, 6, 0.4, chunk(RUST)) + fleck(-5, -1, 1.3) + fleck(5, -4.5, 1.1) + fleck(4, 5.5, 0.9),
  oreC: at(-5, -3, 0.36, chunk(RUST)) + at(4, -5, 0.3, chunk(DEEP)) + at(0, 3, 0.46, chunk(RUST)) + at(8, 4, 0.28, chunk(DEEP)) + at(-8, 5, 0.25, chunk(RUST)) + fleck(0, 1.5, 1.1) + fleck(-5, -4, 0.8),
  ruin: SHADOW + `<path d="M-12 9 L-12 -2 L-9 -5 L-7 -1 L-7 9 Z" fill="#7d746a" stroke="#3a342e" stroke-width="0.9"/>
    <path d="M-4 9 L-4 -8 L1 -11 L3 -6 L5 -9 L6 9 Z" fill="#8a8076" stroke="#3a342e" stroke-width="0.9"/>
    <path d="M7 9 L7 0 L10 -3 L12 1 L12 9 Z" fill="#6f665d" stroke="#3a342e" stroke-width="0.9"/>
    <path d="M-1 -4 H2 V0 H-1 Z M8 3 H10 V6 H8 Z" fill="#2a2420"/>
    <path d="M-13 10 Q-6 6 0 9 Q6 6 13 10 Z" fill="#5c544c"/><circle cx="-3" cy="8" r="1.6" fill="#7d746a"/><circle cx="4" cy="8.5" r="1.3" fill="#8a8076"/>
    <path d="M-2 -12 C-5 -16 1 -18 -1 -22 M4 -10 C2 -14 7 -15 5 -19" stroke="#9a9a9a" stroke-width="1.4" fill="none" opacity="0.55"/>`,
  settle1: SETTLE_ART[0], settle2: SETTLE_ART[1], settle3: SETTLE_ART[2], settle4: SETTLE_ART[3], settlement: SETTLE_ART[1],
  person: `<circle cx="0" cy="-4.5" r="3" fill="#f2c14e" stroke="#5a4310" stroke-width="0.8"/>
    <path d="M-4.5 5 C-4.5 0 -2.5 -0.8 0 -0.8 C2.5 -0.8 4.5 0 4.5 5 Z" fill="#f2c14e" stroke="#5a4310" stroke-width="0.8"/>`,
  // houses round a settlement, front-on like the settlements; several looks per kind (HOUSE_LOOKS)
  house: SHADOW + cot(0, 9, 13),
  houseB: SHADOW + cot(0, 9, 14, '#4d6f96', '#a0683e'),
  houseC: SHADOW + cot(-2, 9, 12, '#8a5a3c', '#d9c7a0'),
  houseD: SHADOW + cot(3, 9, 11, '#c98f2a') + '<circle cx="-8" cy="4" r="4" fill="#3f7a35"/>',
  house2: SHADOW + blk(0, 13, 12, '#e8d3a8') + `<path d="M-8 -2 L0 -9 L8 -2 Z" fill="#4d6f96"/>`,
  house2B: SHADOW + blk(-5, 9, 12, '#f0d9a8') + blk(5, 10, 12, '#e8b3a3') + `<path d="M-10 -2 L-5 -7 L0 -2 L5 -7 L10 -2 Z" fill="#8a5a3c"/>`,
  house2C: SHADOW + blk(0, 15, 12, '#e8d3a8') + `<rect x="-7.5" y="4" width="15" height="2" fill="#d64045"/><path d="M-9 -2 L0 -9 L9 -2 Z" fill="#c9553a"/>`,
  house3: SHADOW + blk(0, 15, 18, '#7c8fa4'),
  house3B: SHADOW + blk(-6, 8, 13, '#5f6b7d') + blk(4, 11, 22, '#a3b4c6'),
  house3C: SHADOW + blk(0, 16, 19, '#a0543c') + `<rect x="-8" y="-10" width="16" height="2" fill="#4f7a4a"/>`,
  burner: `<rect x="-9" y="-7" width="22" height="20" fill="#000" opacity="0.22"/>
    <rect x="-11" y="-6" width="20" height="16" rx="1.5" fill="#8a5a44" stroke="#4a2a1e" stroke-width="1"/>
    <rect x="3" y="-13" width="5" height="9" fill="#6b4535" stroke="#4a2a1e" stroke-width="0.9"/>
    <path d="M-6 6 C-7 2 -4 0 -3 -2 C-2 1 0 1 0 -1 C2 2 2 5 0 6 Z" fill="#ffb238" stroke="#d9531e" stroke-width="0.9"/>
    <circle cx="5.5" cy="-14" r="2.2" fill="#c8c8c8" opacity="0.7"/>`,
  rig: `<rect x="-8" y="-8" width="22" height="22" fill="#000" opacity="0.2"/>
    <path d="M-9 11 L0 -12 L9 11" fill="none" stroke="#e0a93a" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M-5.5 2 H5.5 M-3 -5 H3" stroke="#e0a93a" stroke-width="1.6"/>
    <rect x="-11" y="9" width="22" height="4" rx="1" fill="#59616b" stroke="#2b3038" stroke-width="0.8"/>
    <path d="M0 -12 V9" stroke="#3d434a" stroke-width="1.6"/><circle cx="0" cy="-12" r="2" fill="#f2c14e" stroke="#5a4310" stroke-width="0.8"/>`,
  solar: `<rect x="-10" y="-8" width="24" height="22" fill="#000" opacity="0.18"/>
    <rect x="-12" y="-11" width="24" height="22" rx="1" fill="#1d3e78" stroke="#c9d3df" stroke-width="1.2"/>
    <path d="M-4 -11 V11 M4 -11 V11 M-12 -3.7 H12 M-12 3.7 H12" stroke="#6f93cf" stroke-width="1"/>
    <path d="M-11 -10 L-6 -10 L-10 -6 Z" fill="#9fc0f0" opacity="0.7"/>`,
  cabin: `<rect x="-9" y="-5" width="22" height="18" fill="#000" opacity="0.22"/>
    <path d="M-12 -1 L0 -11 L12 -1 Z" fill="#7a4a2a" stroke="#3e2414" stroke-width="1" stroke-linejoin="round"/>
    <rect x="-10" y="-1" width="20" height="12" fill="#a0683e" stroke="#3e2414" stroke-width="1"/>
    <path d="M-10 3 H10 M-10 7 H10" stroke="#6e4426" stroke-width="0.9"/><rect x="-3" y="3" width="6" height="8" fill="#3e2414"/>
    <path d="M7 -14 L11 -6 M11 -14 L7 -6" stroke="#cfd5db" stroke-width="1.6"/>`,
  camp: `<rect x="-9" y="-6" width="22" height="19" fill="#000" opacity="0.22"/>
    <path d="M-12 11 L-3 -9 L6 11 Z" fill="#c9a66b" stroke="#5a4310" stroke-width="1" stroke-linejoin="round"/>
    <path d="M-3 -9 V11" stroke="#5a4310" stroke-width="0.9"/><path d="M-6 11 L-3 3 L0 11 Z" fill="#4a3a28"/>
    <path d="M5 -10 L12 -3 M8 -12 L4 -6 L10 -8" stroke="#8d969e" stroke-width="2" stroke-linecap="round"/>
    <path d="M6 -8 L13 1" stroke="#7a4a2a" stroke-width="1.6" stroke-linecap="round"/>`,
  silo: `<rect x="-11" y="-10" width="26" height="25" fill="#000" opacity="0.22"/>
    <rect x="-13" y="-13" width="26" height="26" rx="2" fill="#7d858f" stroke="#2b3038" stroke-width="1"/>
    <rect x="-11.5" y="-11.5" width="23" height="23" rx="1.5" fill="none" stroke="#f2c14e" stroke-width="1.6" stroke-dasharray="3 2.5"/>
    <rect x="-13" y="-4" width="5" height="8" fill="#5a626c" stroke="#2b3038" stroke-width="0.8"/><rect x="8" y="-4" width="5" height="8" fill="#5a626c" stroke="#2b3038" stroke-width="0.8"/>
    <circle r="8" fill="#22262c" stroke="#14171b" stroke-width="1.2"/><circle r="6.2" fill="none" stroke="#454c55" stroke-width="0.9"/>
    <path d="M-5.5 -5.5 L5.5 5.5 M5.5 -5.5 L-5.5 5.5" stroke="#b9c0c6" stroke-width="1.8"/>
    <circle r="4.2" fill="#e8ecef" stroke="#8d969e" stroke-width="0.8"/><circle r="2.5" fill="#f6f8f9"/><circle r="1.5" fill="#d64045"/>`,
  nuke: `<rect x="-11" y="-10" width="26" height="25" fill="#000" opacity="0.25"/>
    <rect x="-13" y="-13" width="26" height="26" rx="2" fill="#4f5a44" stroke="#1d2318" stroke-width="1"/>
    <rect x="-11.5" y="-11.5" width="23" height="23" rx="1.5" fill="none" stroke="#f2c14e" stroke-width="2" stroke-dasharray="3 2.5"/>
    <circle r="8.6" fill="#1d2126" stroke="#0e1013" stroke-width="1.2"/>
    <circle r="6.6" fill="#f2c14e"/><circle r="1.4" fill="#1d2126"/>
    <path d="M0 -1.8 L-2.9 -6.2 A6.6 6.6 0 0 1 2.9 -6.2 Z M1.6 0.9 L6.6 0.6 A6.6 6.6 0 0 1 3.7 5.6 Z M-1.6 0.9 L-3.7 5.6 A6.6 6.6 0 0 1 -6.6 0.6 Z" fill="#1d2126"/>`,
  turret: `<ellipse cx="1.5" cy="3" rx="12" ry="10" fill="#000" opacity="0.2"/>` + ring(10, 9, 3, '#8f7a52') + ring(10, 9, 2.3, '#bfa674', -0.4, -0.5) +
    `<circle r="6.6" fill="#4a4034"/><circle r="4.6" fill="#55603a" stroke="#262b18" stroke-width="0.9"/>
    <g transform="rotate(-30)"><rect x="1" y="-2.6" width="12" height="1.8" rx="0.6" fill="#22262c"/><rect x="1" y="0.8" width="12" height="1.8" rx="0.6" fill="#22262c"/>
    <rect x="-3.4" y="-3.4" width="6.8" height="6.8" rx="1.4" fill="#6f7a4a" stroke="#262b18" stroke-width="0.8"/></g>`,
  airdef: `<rect x="-10" y="-9" width="24" height="23" fill="#000" opacity="0.22"/>
    <rect x="-12" y="-12" width="24" height="24" rx="3" fill="#5f6f78" stroke="#263238" stroke-width="1"/>
    <circle r="8.5" fill="#3d4a52" stroke="#1d262b" stroke-width="1"/>
    <g transform="rotate(-35)"><rect x="-6.5" y="-3.2" width="15" height="2.6" rx="1" fill="#dfe6ea" stroke="#59616b" stroke-width="0.6"/>
    <rect x="-6.5" y="0.6" width="15" height="2.6" rx="1" fill="#dfe6ea" stroke="#59616b" stroke-width="0.6"/>
    <path d="M8.5 -3.2 L11 -1.9 L8.5 -0.6 Z M8.5 0.6 L11 1.9 L8.5 3.2 Z" fill="#d64045"/>
    <rect x="-7.5" y="-4.2" width="5" height="8.4" rx="1" fill="#7c8a93" stroke="#263238" stroke-width="0.7"/></g>
    <path d="M-9.5 9.5 A13.5 13.5 0 0 1 -9.5 -9.5" fill="none" stroke="#7bd389" stroke-width="1.3" stroke-dasharray="2.5 2"/>`,
  mortar: `<ellipse cx="1.5" cy="3" rx="12" ry="10" fill="#000" opacity="0.2"/>` + ring(9, 8.6, 3.3, '#8f7a52') + ring(9, 8.6, 2.6, '#bfa674', -0.4, -0.5) +
    `<circle r="6.4" fill="#4a4034"/><circle r="4.2" fill="#6b6f74" stroke="#2b3038" stroke-width="0.9"/>
    <rect x="-2.2" y="-12" width="4.4" height="13" rx="1.6" fill="#3a4049" stroke="#1d2126" stroke-width="0.8" transform="rotate(38)"/>
    <circle cx="6.6" cy="-8.4" r="1.5" fill="#111417"/>`,
  // the same three defences split in two: a fixed base, and a top drawn pointing right that turns to aim (see DEFENCE_TOPS)
  turretBase: `<ellipse cx="1.5" cy="3" rx="12" ry="10" fill="#000" opacity="0.2"/>` + ring(10, 9, 3, '#8f7a52') + ring(10, 9, 2.3, '#bfa674', -0.4, -0.5) +
    `<circle r="6.6" fill="#4a4034"/>`,
  turretGun: `<rect x="1" y="-2.6" width="12" height="1.8" rx="0.6" fill="#22262c"/><rect x="1" y="0.8" width="12" height="1.8" rx="0.6" fill="#22262c"/>
    <rect x="-3.4" y="-3.4" width="6.8" height="6.8" rx="1.4" fill="#6f7a4a" stroke="#262b18" stroke-width="0.8"/>`,
  mortarBase: `<ellipse cx="1.5" cy="3" rx="12" ry="10" fill="#000" opacity="0.2"/>` + ring(9, 8.6, 3.3, '#8f7a52') + ring(9, 8.6, 2.6, '#bfa674', -0.4, -0.5) +
    `<circle r="6.4" fill="#4a4034"/><circle r="4.2" fill="#6b6f74" stroke="#2b3038" stroke-width="0.9"/>`,
  mortarTube: `<rect x="-1" y="-2.2" width="13" height="4.4" rx="1.6" fill="#3a4049" stroke="#1d2126" stroke-width="0.8"/><circle cx="10.7" r="1.5" fill="#111417"/>`,
  airdefBase: `<rect x="-10" y="-9" width="24" height="23" fill="#000" opacity="0.22"/>
    <rect x="-12" y="-12" width="24" height="24" rx="3" fill="#5f6f78" stroke="#263238" stroke-width="1"/>
    <circle r="8.5" fill="#3d4a52" stroke="#1d262b" stroke-width="1"/>`,
  airdefTop: `<rect x="-6.5" y="-3.2" width="15" height="2.6" rx="1" fill="#dfe6ea" stroke="#59616b" stroke-width="0.6"/>
    <rect x="-6.5" y="0.6" width="15" height="2.6" rx="1" fill="#dfe6ea" stroke="#59616b" stroke-width="0.6"/>
    <path d="M8.5 -3.2 L11 -1.9 L8.5 -0.6 Z M8.5 0.6 L11 1.9 L8.5 3.2 Z" fill="#d64045"/>
    <rect x="-7.5" y="-4.2" width="5" height="8.4" rx="1" fill="#7c8a93" stroke="#263238" stroke-width="0.7"/>`,
  truck:`<ellipse cx="0" cy="8" rx="12" ry="2.5" fill="#000" opacity="0.2"/>
    <rect x="-12" y="-6" width="15" height="11" rx="1" fill="#c9a66b" stroke="#5a4310" stroke-width="1"/>
    <path d="M-12 -2 H3" stroke="#a6844c" stroke-width="0.9"/>
    <path d="M3 -3 H8 L12 1 V5 H3 Z" fill="#2f7de1" stroke="#1c4f99" stroke-width="1" stroke-linejoin="round"/>
    <path d="M5 -1.5 H7.5 L9.8 1 H5 Z" fill="#cfe3ff"/>
    <circle cx="-7" cy="6" r="2.6" fill="#2b3038"/><circle cx="7" cy="6" r="2.6" fill="#2b3038"/>
    <circle cx="-7" cy="6" r="1" fill="#8d969e"/><circle cx="7" cy="6" r="1" fill="#8d969e"/>`,
  bolt: `<path d="M2 -11 L-7 2 H-1 L-3 11 L7 -3 H1 Z" fill="#f2c14e" stroke="#5a4310" stroke-width="0.9" stroke-linejoin="round"/>`,
  // the wood icon: three cut logs in a little pyramid (sprites/log.png draws it in pixels)
  log: `<ellipse cx="1" cy="11" rx="10" ry="2.2" fill="#000" opacity="0.2"/>
    <g stroke="#3e2414" stroke-width="0.9">${[[-3, -3.5], [-8, 5], [2, 5]].map(([x, y]) =>
      `<path d="M${x} ${y - 4.6} L${x + 7} ${y - 8.6} A4.6 4.6 0 0 1 ${x + 7} ${y + 0.6} L${x} ${y + 4.6} Z" fill="#8a5a32"/>`).join('')}
    ${[[-8, 5], [2, 5], [-3, -3.5]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4.6" fill="#e3c58d"/><circle cx="${x}" cy="${y}" r="2.8" fill="none" stroke="#c9a66b" stroke-width="1"/>`).join('')}</g>`,
  station: `<rect x="-10" y="-8" width="24" height="20" fill="#000" opacity="0.22"/>
    <rect x="-12" y="-10" width="24" height="20" rx="2" fill="#a3aab1" stroke="#4c535b" stroke-width="1"/>
    <path d="M-9 -2 V6 M-4 -2 V6 M1 -2 V6 M6 -2 V6" stroke="#6b5240" stroke-width="1.6"/>
    <path d="M-12 0 H12 M-12 4 H12" stroke="#3d434a" stroke-width="1.4"/>
    <rect x="-7" y="-10" width="14" height="6" fill="#c4553a" stroke="#6b2b1b" stroke-width="0.8"/>`,
  port: `<rect x="-12" y="-12" width="24" height="24" rx="2" fill="#4a86ab"/><rect x="-12" y="-12" width="24" height="7" fill="#dccf93"/>
    <rect x="-4" y="-7" width="8" height="18" fill="#a67c52" stroke="#6b4a2b" stroke-width="0.9"/>
    <path d="M-4 -2 H4 M-4 3 H4 M-4 8 H4" stroke="#6b4a2b" stroke-width="0.8"/>
    <circle cx="-5.5" cy="10" r="1.4" fill="#5a3d22"/><circle cx="5.5" cy="10" r="1.4" fill="#5a3d22"/>`,
  bridge: `<rect x="-13" y="2" width="26" height="11" rx="2" fill="#4a86ab"/>
    <path d="M-10 6 H10 M-7 10 H5" stroke="#8fc0dd" stroke-width="1" stroke-linecap="round"/>
    <path d="M-14 -4 H14 V1 H10 A5 5 0 0 0 0 1 A5 5 0 0 0 -10 1 H-14 Z" fill="#b3aa9b" stroke="#4f4a44" stroke-width="1" stroke-linejoin="round"/>
    <path d="M-14 -4 H14" stroke="#e2dccf" stroke-width="1.4"/>
    <path d="M-7 -4 V-1 M0 -4 V-1 M7 -4 V-1" stroke="#857d70" stroke-width="0.8"/>`,
  drill: `<rect x="-9" y="-8" width="22" height="22" fill="#000" opacity="0.2"/>
    <rect x="-11" y="2" width="22" height="10" rx="2" fill="#dfe8ef" stroke="#3d4a56" stroke-width="1"/>
    <circle cx="-5.5" cy="7" r="3" fill="#5fc4f0" stroke="#1d5a7a" stroke-width="0.8"/>
    <rect x="3" y="4.5" width="6" height="5" rx="1" fill="#f2c14e" stroke="#5a4310" stroke-width="0.7"/>
    <path d="M-6 2 L0 -12 L6 2" fill="none" stroke="#7a8794" stroke-width="2" stroke-linejoin="round"/>
    <path d="M-3.5 -4 H3.5" stroke="#7a8794" stroke-width="1.4"/>
    <path d="M0 -12 V11" stroke="#2b3038" stroke-width="1.8"/><circle cx="0" cy="-12" r="1.8" fill="#5fc4f0" stroke="#1d5a7a" stroke-width="0.7"/>`,
  pad: `<rect x="-11" y="-10" width="26" height="25" fill="#000" opacity="0.22"/>
    <rect x="-13" y="-13" width="26" height="26" rx="2" fill="#b3b9be" stroke="#2b3038" stroke-width="1"/>
    <path d="M-13 -3 H-8 M-13 3 H-8" stroke="#6b737b" stroke-width="1.2"/>
    <circle cx="-1" r="8.5" fill="#8a9198" stroke="#f2c14e" stroke-width="2" stroke-dasharray="3 2"/>
    <circle cx="-1" r="5" fill="#2f353b" stroke="#14171b" stroke-width="0.8"/><circle cx="-1" r="2" fill="#5fc4f0"/>
    <rect x="8" y="-12" width="4" height="15" fill="#c94b3c" stroke="#5a1f18" stroke-width="0.8"/>
    <path d="M8 -8 H12 M8 -4 H12 M8 0 H12" stroke="#5a1f18" stroke-width="0.7"/>
    <rect x="6" y="7" width="6" height="5" rx="1" fill="#dfe8ef" stroke="#3d4a56" stroke-width="0.7"/>`,
  rocket: `<ellipse cx="1.5" cy="12.5" rx="6.5" ry="2" fill="#000" opacity="0.25"/>
    <path d="M-5 3 L-9.5 11 L-5 9.5 Z M5 3 L9.5 11 L5 9.5 Z" fill="#d64045" stroke="#5a1f18" stroke-width="0.8" stroke-linejoin="round"/>
    <path d="M0 -14 C4 -10 5 -4 5 4 L5 10 L-5 10 L-5 4 C-5 -4 -4 -10 0 -14 Z" fill="#eef2f5" stroke="#2b3038" stroke-width="1"/>
    <path d="M0 -14 C2.6 -11.5 3.6 -9 4.2 -7 L-4.2 -7 C-3.6 -9 -2.6 -11.5 0 -14 Z" fill="#d64045"/>
    <path d="M2.6 -6 V9" stroke="#c4ccd3" stroke-width="1.4"/>
    <circle cx="0" cy="-2" r="2" fill="#5fc4f0" stroke="#1d5a7a" stroke-width="0.8"/>
    <path d="M-3 10 L-2.2 13 L2.2 13 L3 10 Z" fill="#59616b" stroke="#2b3038" stroke-width="0.6"/>`,
  helium: `<circle r="8" fill="#c9d0e0" stroke="#3a4250" stroke-width="1"/><circle cx="-2.5" cy="-2.5" r="3" fill="#eef2fa"/>
    <path d="M5 -9 V-3 M2 -6 H8 M-7 5 V9 M-9 7 H-5" stroke="#ffffff" stroke-width="1.4"/>`,
  fusion: `<rect x="-13" y="8" width="26" height="5" rx="1" fill="#7c838a" stroke="#2b3038" stroke-width="0.8"/>
    <circle cy="-3" r="10" fill="none" stroke="#2b3038" stroke-width="5"/><circle cy="-3" r="10" fill="none" stroke="#c9cfd5" stroke-width="3"/>
    <path d="M0 -12 V-3 M-7.8 1.5 L0 -3 M7.8 1.5 L0 -3" stroke="#ff4a3a" stroke-width="1.6"/>
    <circle cy="-3" r="4" fill="#ffd27a"/><circle cy="-3" r="2" fill="#ffffff"/>`,
  extractor: `<rect x="-11" y="-6" width="24" height="19" fill="#000" opacity="0.2"/>
    <rect x="2" y="-13" width="3" height="20" fill="#c9d0d6" stroke="#2b3038" stroke-width="0.8"/><circle cx="9" cy="-3" r="4" fill="#dfe5f0" stroke="#3a4250" stroke-width="0.9"/>
    <path d="M-10 10 V-2 L-6 -6 V-2 L-2 -6 V-2 L2 -6 V10 Z" fill="#7d8b9a" stroke="#2b3038" stroke-width="1"/><path d="M-8 3 H0" stroke="#f2d98a" stroke-width="1.6"/>`,
  uranium: `<ellipse cx="1" cy="4" rx="8" ry="3.5" fill="#000" opacity="0.2"/>
    <path d="M-8 2 L-5 -5 L1 -7 L6 -4 L8 2 L4 6 L-4 5 Z" fill="#3f4a38" stroke="#20281c" stroke-width="1"/>
    <path d="M-5 -5 L1 -7 L6 -4 L2 0 L-4 -1 Z" fill="#5b6b4c"/>
    <path d="M-4 3 L-2 -1 L0 3 Z M2 0 L4 -4 L5.5 0 Z" fill="#9dff7a"/>
    <circle cx="-3" cy="2" r="1.8" fill="#b8ff8a"/><circle cx="3" cy="-2.5" r="1.5" fill="#b8ff8a"/><circle cx="4.5" cy="2.5" r="1.1" fill="#f2ffe8"/>`,
  nuclear: `<rect x="-12" y="-4" width="26" height="17" fill="#000" opacity="0.2"/>
    <path d="M2 11 C3.5 4 3.5 -2 1.5 -9 L10.5 -9 C8.5 -2 8.5 4 10 11 Z" fill="#d9dee3" stroke="#59636d" stroke-width="1"/>
    <path d="M1.8 -6 L10.2 -6" stroke="#aab3bc" stroke-width="1"/>
    <circle cx="4" cy="-12" r="2.6" fill="#f2f4f6" opacity="0.85"/><circle cx="8" cy="-13.5" r="2.1" fill="#f2f4f6" opacity="0.7"/>
    <rect x="-12" y="3" width="14" height="8" fill="#b8c0c8" stroke="#59636d" stroke-width="1"/>
    <path d="M-11 3 A6 6 0 0 1 1 3 Z" fill="#e7ebef" stroke="#59636d" stroke-width="1"/>
    <circle cx="-5" cy="7" r="1.6" fill="#9dff7a" stroke="#2f5a22" stroke-width="0.6"/>`,
  dock: `<rect x="-13" y="-9" width="28" height="22" rx="2" fill="#000" opacity="0.22"/>
    <rect x="-14" y="-11" width="28" height="22" rx="2.5" fill="#2b2f38" stroke="#14161b" stroke-width="1"/>
    <path d="M-14 -6 H14 M-14 6 H14" stroke="#3d434f" stroke-width="1"/>
    <circle cx="-11" cy="-9" r="0.9" fill="#ff8a2a"/><circle cx="-5" cy="-9" r="0.9" fill="#ff8a2a"/><circle cx="1" cy="-9" r="0.9" fill="#ff8a2a"/><circle cx="7" cy="-9" r="0.9" fill="#ff8a2a"/>
    <circle cx="-11" cy="9" r="0.9" fill="#ff8a2a"/><circle cx="-5" cy="9" r="0.9" fill="#ff8a2a"/><circle cx="1" cy="9" r="0.9" fill="#ff8a2a"/><circle cx="7" cy="9" r="0.9" fill="#ff8a2a"/>
    <path d="M-12 -3 L-9 -5 H-3 V5 H-9 L-12 3 Z" fill="#3d434f" stroke="#14161b" stroke-width="0.8"/>
    <path d="M6 -4 H10 L12 -2 V2 L10 4 H6 Z" fill="#3d434f" stroke="#14161b" stroke-width="0.8"/>
    <path d="M10 0 L14 -2.5 M10 0 L14 2.5" stroke="#3d434f" stroke-width="1.4"/>
    <circle cx="1.5" r="5.2" fill="#14161b"/><circle cx="1.5" r="4.6" fill="none" stroke="#ff6a2a" stroke-width="1.3"/><circle cx="1.5" r="4.6" fill="none" stroke="#3d434f" stroke-width="1.3" stroke-dasharray="2.4 1.2"/>
    <circle cx="1.5" r="2" fill="#ff5a1f"/><circle cx="1.5" r="0.9" fill="#ffe0a0"/>`,
  fuel: `<path d="M0 -11 C4 -5 8 -1 8 4 A8 8 0 0 1 -8 4 C-8 -1 -4 -5 0 -11 Z" fill="#5fc4f0" stroke="#1d5a7a" stroke-width="1.2"/>
    <path d="M-4.5 3 A4.5 4.5 0 0 0 0 7.5" stroke="#d8f3ff" stroke-width="1.6" fill="none" stroke-linecap="round"/>`,
  tree: `<ellipse cx="1" cy="11.5" rx="7.5" ry="2" fill="#000" opacity="0.22"/>
    <path d="M-1.8 4 L-2.4 11.5 H2.4 L1.8 4 Z" fill="#8a5a32" stroke="#4a2e18" stroke-width="0.9" stroke-linejoin="round"/>
    <g stroke="#1f4a1c" stroke-width="1.6"><circle cx="-5.5" cy="1" r="5"/><circle cx="5.5" cy="1" r="5"/><circle cx="0" cy="-5" r="7"/><circle cx="0" cy="2.5" r="5"/></g>
    <g fill="#3f8a36"><circle cx="-5.5" cy="1" r="5"/><circle cx="5.5" cy="1" r="5"/><circle cx="0" cy="-5" r="7"/><circle cx="0" cy="2.5" r="5"/></g>
    <circle cx="3.5" cy="2.5" r="3.6" fill="#33752d"/><circle cx="-2.5" cy="-7" r="3.8" fill="#58a845"/>
    <circle cx="-6.5" cy="-0.5" r="2.4" fill="#58a845"/><circle cx="-3.5" cy="-8.3" r="1.6" fill="#8fd16a"/><circle cx="-7.3" cy="-1.5" r="0.9" fill="#8fd16a"/>`,
  rock: `<ellipse cx="1" cy="4" rx="8" ry="3.5" fill="#000" opacity="0.2"/>
    <path d="M-8 3 L-6 -4 L-1 -7 L5 -5 L8 1 L5 5 L-4 6 Z" fill="#8e959c" stroke="#5f666d" stroke-width="1"/>
    <path d="M-6 -4 L-1 -7 L5 -5 L1 -1 L-4 0 Z" fill="#bcc2c8"/>`,
  ore: `<ellipse cx="1" cy="4" rx="8" ry="3.5" fill="#000" opacity="0.2"/>
    <path d="M-8 2 L-5 -5 L1 -7 L6 -4 L8 2 L4 6 L-4 5 Z" fill="#7a5040" stroke="#45291f" stroke-width="1"/>
    <path d="M-5 -5 L1 -7 L6 -4 L2 0 L-4 -1 Z" fill="#a96d52"/>
    <circle cx="-3" cy="2" r="1.1" fill="#d6e1ea"/><circle cx="3" cy="-2.5" r="0.9" fill="#d6e1ea"/>`,
  boat: `<path d="M-12 0 H12 L8 7 H-8 Z" fill="#a67c52" stroke="#5a3d22" stroke-width="1"/>
    <path d="M0 -12 V0" stroke="#5a3d22" stroke-width="1.5"/><path d="M1 -11 L10 -3 H1 Z" fill="#f4f1e6" stroke="#8d969e" stroke-width="0.6"/>`,
  // trains, seen from above and facing right (drawn turned along the track)
  engine: `<rect x="-13" y="-5" width="26" height="10" fill="#b8432f" stroke="#5a1f18" stroke-width="1"/>
    <rect x="10" y="-2.5" width="2.5" height="5" fill="#f2c14e"/>`,
  wagon: `<rect x="-13" y="-5" width="26" height="10" fill="#2f3540" stroke="#14171b" stroke-width="1"/>`,
};
SHAPES.ship = SHAPES.boat;   // cargo boats on sea routes look like the expedition boat unless sprites/ship.png says otherwise
// SPR holds each sprite as an SVG image; RAS holds it drawn once into two small bitmaps (large and small).
// The map draws from RAS: stamping a bitmap is many times faster than drawing an SVG image, which the
// browser re-renders from its shapes on every draw, and a forest is thousands of draws a frame.
const SVG = {}, SPR = {}, RAS = {};
for (const [name, inner] of Object.entries(SHAPES)) {
  SVG[name] = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-15 -15 30 30" width="64" height="64">${inner}</svg>`;
  const img = new Image();
  img.onload = () => {
    if (PIXEL_ART.has(name)) return;   // a pixel-art PNG already took this sprite's place
    RAS[name] = [128, 40].map(px => {
      const c = document.createElement('canvas');
      c.width = c.height = px;
      c.getContext('2d').drawImage(img, 0, 0, px, px);
      return c;
    });
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(SVG[name]);
  SPR[name] = img;
}

SHAPES.portHouse = SHAPES.port;                   // the harbour house a port is drawn with on the map (see drawPort)
SHAPES.stationHouse = SHAPES.station;             // the station hall drawn beside its track on the map (see drawRailStation)
SHAPES.padDeck = SHAPES.pad;                      // the pad without its rocket (see drawRockets)
// Moon colonies have their own looks: habitats under heaps of moon dust (tools/moon_town_sprites.py). Until the PNGs
// load they fall back to the home ones.
for (const n of [1, 2, 3, 4]) SHAPES['moonSettle' + n] = SHAPES['settle' + n];
Object.assign(SHAPES, { moonHouse: SHAPES.house, moonHouseB: SHAPES.house, moonHouseC: SHAPES.house, moonHouse2: SHAPES.house2,
  moonHouse2B: SHAPES.house2, moonHouse3: SHAPES.house3, moonHouse3B: SHAPES.house3, moonRig: SHAPES.rig });
// On the Moon the station is a crawler hangar, and the build bar and menu show Moon pictures (tools/moon_town_sprites.py):
// moon<Type> for each building that can go up there. Until their PNGs load, the home pictures stand in.
const MOON_CARD = { settlement: 'moonSettlement', station: 'moonStation', truck: 'moonTruck', rig: 'moonRig', solar: 'moonSolar',
  nuclear: 'moonNuclear', fusion: 'moonFusion', mortar: 'moonMortar', turret: 'moonTurret', airdef: 'moonAirdef', silo: 'moonSilo',
  nuke: 'moonNuke', drill: 'moonDrill' };
for (const [t, m] of Object.entries(MOON_CARD)) if (!SHAPES[m]) SHAPES[m] = SHAPES[t];
SHAPES.moonStationHouse = SHAPES.station;
for (const n of ['ruin1', 'ruin2', 'ruin3', 'ruin4', 'moonRuin1', 'moonRuin2', 'moonRuin3', 'moonRuin4', 'ruinHouse', 'ruinHouse2', 'ruinHouse3', 'moonRuinHouse']) SHAPES[n] = SHAPES.ruin;
// the nuclear silo's Moon card: its plate in grey regolith instead of olive (drawn, no PNG)
SVG.moonNuke = SVG.nuke.replace('#4f5a44', '#8a857c').replace('#1d2318', '#3f3c38');
// and what can't go up there at all: the cards stay, dimmed, saying why
const NOT_ON_MOON = { cabin: 'No trees', camp: 'Build a mining rig', burner: 'No air, no wood', port: 'No sea', boat: 'No sea', bridge: 'No sea' };
const MOON_SKIN = { rig: 'moonRig' };
const skinOf = (type, i) => onMoon(i) && RAS[MOON_SKIN[type]] ? MOON_SKIN[type] : type;
// a settlement's centre at level l (0-based): a village to a capital, home or Moon look
const settleSprite = (b, l) => (onMoon(b.i) && RAS.moonSettle1 ? 'moonSettle' : 'settle') + (Math.min(l, 3) + 1);
// a city's ruins look like the city it was, broken: its roofs fallen in, its walls snapped, its colours burnt to ash, a
// heap of rubble round its feet (sprites ruin1-4 and moonRuin1-4, made from the city sprites by tools/pixel_sprites.py).
// The old drawn ruins stand in until they load. Its houses lie in ruins round it too (ruinHouse*).
const ruinSprite = (b, l = settlementLevel(b)) => { const n = (onMoon(b.i) ? 'moonRuin' : 'ruin') + (Math.min(l, 3) + 1); return RAS[n] ? n : 'ruin'; };
const RUIN_HOUSE = { house: 'ruinHouse', house2: 'ruinHouse2', house3: 'ruinHouse3' };
const ruinHouseLook = h => { const n = h.y >= MOON_Y0 ? 'moonRuinHouse' : RUIN_HOUSE[h.type]; return RAS[n] ? n : null; };
// Pixel-art skins. Put a PNG named after any SHAPES key in prototype/sprites/ (sprites/boat.png,
// sprites/settle1.png, ...) and list the name in sprites/sprites.json: it replaces the drawn shape on the map
// and in the HUD. Anything not listed keeps its drawn shape. See sprites/README.md.
// A PNG's square fills the same square as the shape's 30-unit box, and its pixels stay hard-edged:
// scaled up by a whole number with smoothing off, so a 32x32 drawing never blurs.
const PIXEL_ART = new Set();   // sprite names now drawn from a PNG
function pixelCanvas(img, k) {
  const c = document.createElement('canvas');
  c.width = img.width * k; c.height = img.height * k;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
function applyPixelSprite(name, img) {
  const big = pixelCanvas(img, Math.max(1, Math.floor(128 / img.width)));
  PIXEL_ART.add(name);
  RAS[name] = [big, pixelCanvas(img, 1)];
  const url = big.toDataURL();
  const spr = new Image(); spr.src = url; SPR[name] = spr;
  SVG[name] = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${big.width} ${big.height}" width="64" height="64">` +
    `<image href="${url}" width="${big.width}" height="${big.height}" style="image-rendering:pixelated"/></svg>`;
}
function loadPixelSprites() {
  const stamp = Date.now();   // skip the browser cache, so a re-saved PNG shows on the next reload
  fetch('sprites/sprites.json?t=' + stamp)
    .then(r => r.ok ? r.json() : []).catch(() => [])
    .then(names => Promise.all(names.map(name => new Promise(done => {
      if (!SHAPES[name]) { console.warn(`sprites.json: "${name}" is not a sprite name`); return done(); }
      const img = new Image();
      img.onload = () => { applyPixelSprite(name, img); done(); };
      img.onerror = () => { console.warn(`sprites/${name}.png did not load; keeping the drawn ${name}`); done(); };
      img.src = `sprites/${name}.png?t=${stamp}`;
    }))))
    .then(() => {
      if (!PIXEL_ART.size) return;
      iconFill();
      try { renderBuildBar(); if (menuOpen) renderBuildMenu(); } catch (e) { /* the HUD isn't built yet; it will use the PNGs when it is */ }
    });
}
loadPixelSprites();
// Effect strips (sprites/blastS.png ...): one row of square frames, left to right, played once over the effect's
// life. Each is optional: without its PNG the effect is drawn by code as before. Drawn by tools/pixel_sprites.py.
//   blastS: a mortar shell hitting the ground · blastM: a missile · blastA: a shell shot down in the air · scorch: 1 frame
const FX = {};
for (const name of ['blastS', 'blastM', 'blastA', 'scorch']) {
  const img = new Image();
  img.onload = () => { FX[name] = { img, n: img.height, frames: Math.max(1, Math.round(img.width / img.height)) }; };
  img.src = `sprites/${name}.png?t=${Date.now()}`;
}
// Angle skins (sprites/angles/<name>.png, drawn by tools/vehicle_angles.py): a strip of square frames (24: one per
// 15 degrees of heading on the screen), from facing right round through facing down. A vehicle wears the frame
// nearest the way it's heading. `scale`: how much bigger than the old one-view sprite the frame is drawn, since the
// model fills less of its square. Without the PNG the vehicle keeps its old turned sprite.
const ANG = {}, ANG_SCALE = { truck: 1.6, crawler: 1.6, boat: 1.55, ship: 1, engine: 1.55, wagon: 1.55, wagonFull: 1.55 };
for (const name of Object.keys(ANG_SCALE)) {
  const img = new Image();
  img.onload = () => { ANG[name] = { img, n: img.height, frames: Math.max(1, Math.round(img.width / img.height)) }; };
  img.src = `sprites/angles/${name}.png?t=${Date.now()}`;
}
// the heading on screen of something at world (wx, wy) heading world angle a (the view can be turned or warped)
function screenAngle(wx, wy, a) {
  const [x0, y0] = toScreen(wx, wy), [x1, y1] = toScreen(wx + Math.cos(a) * 0.25, wy + Math.sin(a) * 0.25);
  return Math.atan2(y1 - y0, x1 - x0);
}
// an angle skin at a screen point, `size` as the old sprite's square, facing screen angle `ang`; false if not loaded
function drawAngled(name, sx, sy, size, ang) {
  const A = ANG[name];
  if (!A) return false;
  const k = ((Math.round(ang / (Math.PI * 2 / A.frames)) % A.frames) + A.frames) % A.frames, s = size * ANG_SCALE[name];
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = s * dpr < A.n;       // pixel art: hard edges when enlarged
  ctx.drawImage(A.img, k * A.n, 0, A.n, A.n, sx - s / 2, sy - s / 2, s, s);
  ctx.imageSmoothingEnabled = smooth;
  return true;
}
// a wake behind something sailing screen-direction (dx, dy) from (sx, sy): two white lines spreading back from its
// stern, and foam that drifts back along them. k: 0..1, how fast it's going; len: how long the wake is
function drawWake(sx, sy, dx, dy, len, k, seed = 0) {
  if (k < 0.05) return;
  const nx = -dy, ny = dx, a = 0.45 * k;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const g = ctx.createLinearGradient(sx, sy, sx - dx * len, sy - dy * len);
    g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - dx * len + nx * side * len * 0.35, sy - dy * len + ny * side * len * 0.35);
    ctx.lineWidth = Math.max(1, len * 0.07); ctx.strokeStyle = g; ctx.stroke();
  }
  ctx.fillStyle = `rgba(255,255,255,${a * 0.9})`;
  for (let i = 0; i < 4; i++) {                    // foam: each fleck runs back along the wake and fades
    const u = (game.time * 0.9 + i / 4 + seed * 0.37) % 1, side = i % 2 ? 1 : -1, r = Math.max(1, len * 0.05 * (1 - u));
    ctx.globalAlpha = 1 - u;
    ctx.fillRect(sx - dx * len * u + nx * side * len * 0.3 * u - r / 2, sy - dy * len * u + ny * side * len * 0.3 * u - r / 2, r, r);
  }
  ctx.globalAlpha = 1; ctx.lineCap = 'butt';
}
const DUST = { grass: '#b8a27a', desert: '#e3cf9a', mountain: '#a49a8c', ice: '#eef3f6' };
// dust kicked up behind a truck going screen-direction (dx, dy) from its rear (sx, sy), in the ground's colour
function drawDust(sx, sy, dx, dy, size, k, col) {
  if (k < 0.1) return;
  for (let i = 0; i < 5; i++) {
    const u = (game.time * 1.6 + i / 5) % 1, wob = Math.sin(i * 2.3 + game.time * 3) * size * 0.12;
    const r = size * (0.1 + 0.2 * u);
    ctx.globalAlpha = 0.7 * Math.min(1, k * 1.5) * (1 - u);
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(sx - dx * size * 0.7 * u - dy * wob, sy - dy * size * 0.7 * u + dx * wob - size * 0.1 * u, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
// frame `f` of a strip, `size` px square, with its anchor (cx, cy: 0..1 across the frame) on the screen point
function drawFx(fx, f, sx, sy, size, cy = 0.5, rot = 0, alpha = 1) {
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = size * dpr < fx.n;    // hard pixels when enlarged, smooth when shrunk
  if (alpha !== 1) ctx.globalAlpha = alpha;
  if (rot) { ctx.save(); ctx.translate(sx, sy); ctx.rotate(rot); sx = 0; sy = 0; }
  ctx.drawImage(fx.img, f * fx.n, 0, fx.n, fx.n, sx - size / 2, sy - size * cy, size, size);
  if (rot) ctx.restore();
  if (alpha !== 1) ctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = smooth;
}
const AIMED_BY = { silo: 'missile', nuke: 'nuke' };   // the buildings you aim yourself, and what they fire
const DEP_SPRITE = { forest: 'tree', stone: 'rock', iron: 'ore' };
const DEP_RES = { forest: 'wood', stone: 'stone', iron: 'iron', uranium: 'uranium', helium: 'helium' };
const DEP_TYPES = ['forest', 'stone', 'iron', 'uranium', 'helium'];
const DEP_COLOR = { forest: '#3f7a35', stone: '#a7adb3', iron: '#a8654a', uranium: '#7dff5a', helium: '#d6dcea' };
const BLD_CODE = { settlement: 1, station: 3, port: 4, burner: 6, rig: 7, solar: 8, cabin: 9, camp: 10, silo: 11, mortar: 12, airdef: 13, turret: 14, drill: 15, pad: 16, nuclear: 17, nuke: 18, extractor: 19, fusion: 20, dock: 21, ruin: 22 };
const BLD_COLOR = { settlement: '#de6d4c', station: '#8f979f', port: '#a67c52',
  burner: '#8a5a44', rig: '#e0a93a', solar: '#1d3e78', cabin: '#a0683e', camp: '#c9a66b', silo: '#6c7480', mortar: '#8f7a52', airdef: '#4f7f8c', turret: '#6f7a4a', drill: '#7fb8d8', pad: '#c9ced3', nuclear: '#cfd6dc', nuke: '#4a5a3a', extractor: '#d6dcea', fusion: '#ffb347', dock: '#ff8a2a', ruin: '#6b625a' };
const buildingAt = i => (building[i] ? game.buildings.find(b => b.i === i) : null);
// the steps from `have` (or clear land) up to `type`, or null if `have` isn't below `type` on its ladder
const MOON_RIG_ON = ['stone', 'iron', 'uranium'];   // what a rig built straight on Moon rock can stand on
// what a new rig can stand on, here and on the Moon: rock (stone, iron, uranium). Rigs don't fell trees.
const rigOn = () => MOON_RIG_ON;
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

// ======================================================================
// world state
// ======================================================================
const OCEAN = 0, GRASS = 1, DESERT = 2, MOUNTAIN = 3, ICE = 4, WALL = 5, VOID = 6;   // ICE: the polar ice caps (land); WALL: the rim
const BIOME_NAME = ['Ocean', 'Grassland', 'Desert', 'Mountains', 'Ice', 'Ice wall', 'Space'];
const BIOME_KEY = [null, 'grass', 'desert', 'mountain', 'ice', null, null];

const params = new URLSearchParams(location.search);
// autosave lives in this browser (localStorage). Opening the game without ?seed= resumes it.
const SAVE_KEY = 'map-factory-save-v1';
const SAVE_V = 4;                               // v2: settlements replaced houses; v3: polar ice reshaped the map; v4: people live in cities
// A save that is there but can't be read (broken, or from an older version) is never deleted or written over on its
// own: start() shows a recovery screen instead (showSaveRecovery), with Retry, Download save and New map.
let unreadableSave = false, saveFailed = false;
const SAVED = (() => {
  let raw;
  try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { return null; }   // storage blocked: no save
  if (raw === null) return null;
  try { const v = JSON.parse(raw); if (v && v.v === SAVE_V && Number.isSafeInteger(v.seed)) return v; } catch (e) { /* recovery screen */ }
  unreadableSave = true;
  return null;
})();
const SEED = params.has('seed') ? (parseInt(params.get('seed'), 10) || 1) : SAVED ? SAVED.seed : ((Math.random() * 1e6) | 0);
// ?arena: the AI test world (prototype/arena.js): a fresh world of AI nations only, to watch. Never saved, never shared.
const ARENA = params.has('arena');
let arenaHold = ARENA;                             // (arena.js: paused; and held still until arena.js has set the world up)
const RESUME = SAVED && SAVED.seed === SEED && !params.has('join') && !ARENA ? SAVED : null;   // (joining a friend's world: theirs, not yours)
// The map grid: your world's CFG.mapH rows, then a square of rows for the Moon's own tiles. A Moon tile keeps its
// plain grid (x, y) like any other; it is drawn wherever the Moon is in its orbit (see moonToWorld).
const MOON_S = CFG.moon.radius * 2 + 6;                            // the Moon's square of tiles, edge to edge
const DISK_H = CFG.mapH, MOON_X0 = (CFG.mapW - MOON_S) >> 1, MOON_Y0 = DISK_H + 4;
const W = CFG.mapW, H = MOON_Y0 + MOON_S, N = W * H;
const ND = W * DISK_H;                     // your world's tiles: its generation draws over these only, so maps stay the same
const onMoon = i => i >= MOON_Y0 * W;
const rng = mulberry32(SEED);
const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIRS8 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [1, 1, 1], [1, -1, 1], [-1, 1, 1], [-1, -1, 1]];
const idx = (x, y) => y * W + x;
const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

const elev = new Float32Array(N), moist = new Float32Array(N), detail = new Float32Array(N);
const oceanDist = new Uint8Array(N);
const iceT = new Float32Array(N);          // 0 = inner face of the ice wall, 1 = outer edge
const biome = new Uint8Array(N);
const isLand = i => biome[i] >= GRASS && biome[i] <= ICE;
const DISK = { cx: W / 2, cy: DISK_H / 2, R: Math.min(W, DISK_H) / 2 - 2 };   // outer edge of the ice wall
const landmass = new Int32Array(N).fill(-1);
const owner = new Uint8Array(N);
const depositOf = new Int16Array(N).fill(-1);
const building = new Uint8Array(N);
const aiOf = new Uint8Array(N);              // which AI nation owns each tile (0 = none; else nation id + 1)
const bridgeAt = new Uint8Array(N);          // how many bridges run over each water tile (rail follows these)
const bridgeWide = new Uint8Array(N);        // bridge tiles and the water right beside them: where a truck can drive
const bridgeEnd = new Uint8Array(N);         // land tiles a bridge lands on (one of its two ends)
// 1 = nuked wasteland: land a nuclear bomb burned, for good. It belongs to no one after the blast, its deposits are
// gone, and it's as hard to claim (and to lay track or drive across) as mountains. Kept as game.nuked (see scarLand).
const nuked = new Uint8Array(N);
// 1 = a sea a fusion blast boiled away: scorched, cracked seabed. Kept as game.boiled (see boilSea). How it looks only:
// it is still water to boats and bridges.
const boiled = new Uint8Array(N);
const landKey = i => (nuked[i] ? 'mountain' : BIOME_KEY[biome[i]]);   // which CFG costs a land tile uses
const onBridge = i => bridgeAt[i] > 0 && biome[i] === OCEAN;
const railable = i => isLand(i) || bridgeAt[i] > 0;
const deposits = [];
let seaLevel = 0, mtnLevel = 0, maxElev = 1;
let spawn = { x: 0, y: 0 };
let capitalTile = 0;

const BAR_START = ['station', 'port'];          // what the build bar's two recent slots hold before you've built anything else
// the Moon has a bar of its own (no trees and no camps up there): Settlement, Mining rig and Solar panel fixed, then
// your 2 latest Moon builds (an ice drill and a launch pad to start). Building on one world never touches the other's bar.
const MOON_FIXED = ['settlement', 'rig', 'solar'], MOON_START = ['drill', 'pad'];
const game = {
  countries: [],          // every country you have founded (merged ones stay, marked not alive)
  active: 0,              // the country the HUD is showing
  population: 0, peakPop: 0, unlocked: new Set(),
  time: 0, landTiles: 0, ownedCount: 0,
  ownedDep: { forest: 0, stone: 0, iron: 0, uranium: 0, helium: 0 },
  buildings: [], stations: [], ports: [], links: [],
  pushes: [], expeditions: [], floats: [],
  routes: [],                      // the way each colony's truck or boat came: { kind, home, colony, path } (see routePlan)
  bridges: [],                     // { s, b, tiles, len }: from shore tile s over the water `tiles` to land tile b
  bridgeStart: null,               // with the bridge tool: the tile of your coast the first click picked
  sendPct: 25, tool: null, netDirty: true,   // sendPct: every push sends a quarter of the free people (fixed: no send % buttons)
  nations: [],                     // AI nations
  hotbar: ['settlement', 'cabin', 'camp', ...BAR_START],   // the build bar, keys 1-5: three fixed slots, then your 2 latest other builds (a station and a port to start)
  barUsed: [0, 0, 0, 0, 0], useTick: 0,           // when each recent slot was last built from: something new takes the older one
  moonBar: [...MOON_FIXED, ...MOON_START], moonUsed: [0, 0, 0, 0, 0],   // the same, for the bar shown on the Moon
  seenTech: new Set(),    // unlocked buildings you've looked at in the E menu (the rest show NEW)
  missiles: [], blasts: [], scorch: [], tracers: [], smoke: [], aiming: false,
  raids: [],                       // waves of a nation's soldiers pushing into your land
  truces: [],                      // 'a|b' for each pair of sides at truce (a side: 'p' + player id or 'n' + nation index)
  offers: [],                      // truces one player has offered another, waiting for an answer: { from, to, until }
  truceCool: {},                   // 'from>to': when `from` may offer `to` a truce again after a no
  pwar: {},                        // 'a|b' for each pair of players who've pushed into each other's land: their mortars fire at each other
  truceBroken: {},                 // 'a|b': the side that broke their truce (shown as a broken red shield until a new truce)
  driving: null,                   // the expedition you're steering right now
  selection: [],   // tiles of selected buildings (box-select with left-drag)
  flights: [],     // rockets in the air or in orbit
  orbitals: [],    // space stations: { orbital, n, x, y, vx, vy, home, pad, people, level, res, runs, a }
  supplyRuns: [],  // supply rockets on their way up: { st, t, T, fx, fy, cargo }
  flying: null,    // the rocket you're flying right now
};
const frontier = new Set();   // unowned land tiles touching our territory
const pfront = new Set();     // players' tiles touching another player's land: where one player can push into another (may hold stale tiles: check on use)

// ======================================================================
// players: every human has an empire of their own. owner[i] is the player id + 1 (0 = no player's land),
// and each country belongs to one player (c.player). PID is the player whose action (or command sent from
// another screen) is being worked out right now; ME is the player at this screen. Single-player: both are 0.
// ======================================================================
let ME = 0;                                        // (a friend's screen takes its own id when it joins: see mp.js)
const SYS = 250;                                   // "no player": the sim stepping on its own, between commands
let PID = ME;
const isMine = i => owner[i] === PID + 1;          // the acting player's land
function asPlayer(pid, fn) {                       // run fn as player pid (then back to whoever was acting)
  const was = PID;
  PID = pid;
  try { return fn(); } finally { PID = was; }
}
// a message meant for one player: it shows on that player's screen only (screen-only: the sim never reads it)
function tell(pid, msg, opt) { if (pid === ME) asPlayer(SYS, () => toast(msg, opt)); }
const myCountries = (pid = ME) => game.countries.filter(c => c.alive && c.player === pid);
// random numbers the sim draws. Single-player: as always. In a shared world every screen has to draw the very same
// numbers, so mp.js swaps both for one seeded generator whose state is kept in the shared state (game.rs).
let simRand = Math.random, pushRand = rng;

// ======================================================================
// map generation
// ======================================================================
function generateTerrain() {
  const s = SEED, { cx, cy, R } = DISK;
  const inside = new Uint8Array(N);   // 1 = inside the ice wall (land or ocean)
  const polar = new Uint8Array(N);    // 1 = inside a polar ice cap
  const P = CFG.poles, strait = R * P.strait;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = idx(x, y);
    detail[i] = fbm(x / 5, y / 5, s + 33, 3);
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, r = Math.hypot(dx, dy);
    if (r > R) { biome[i] = VOID; continue; }
    // ice wall thickness wobbles around the rim (noise sampled on a circle, so it wraps seamlessly)
    const ang = Math.atan2(dy, dx);
    const wall = CFG.iceWall.min + fbm(Math.cos(ang) * 7 + 50, Math.sin(ang) * 7 + 50, s + 61, 3) * CFG.iceWall.extra;
    if (r > R - wall) { biome[i] = WALL; iceT[i] = (r - (R - wall)) / wall; continue; }
    inside[i] = 1;
    const wx = x + (fbm(x / 45, y / 45, s + 5, 3) - 0.5) * 36;
    const wy = y + (fbm(x / 45, y / 45, s + 9, 3) - 0.5) * 36;
    // two scales: big continents + smaller blobs that break off as islands
    const cs = CFG.continentScale;
    let e = fbm(wx / cs, wy / cs, s, 5) * 0.7 + fbm(wx / 32, wy / 32, s + 51, 4) * 0.3;
    // land thins out toward the wall, so the rim is mostly a ring of sea (with some coasts reaching the ice)
    const edge = clamp((R - wall - r) / (R * 0.07), 0, 1);
    e = e * (0.7 + 0.3 * edge) - (1 - edge) * 0.09;
    // polar caps: how far this tile lies inside its cap, in tiles (the cap line wanders along x)
    const line = R * (P.start + (fbm(x / 90, dy < 0 ? 3.5 : 9.5, s + 91, 3) - 0.5) * 2 * P.wobble);
    const pd = Math.abs(dy) - line + (fbm(x / 18, y / 18, s + 93, 3) - 0.5) * R * 0.05;
    if (pd > 0) polar[i] = 1;
    else if (pd > -strait) e -= 0.22 * (1 + pd / strait);   // sink the land in front of a cap into a strait
    elev[i] = e;
    moist[i] = fbm(x / CFG.climateScale, y / CFG.climateScale, s + 77, 4);
  }
  const sample = [];
  for (let guard = 0; sample.length < 30000 && guard < 400000; guard++) {
    const i = (rng() * ND) | 0;
    if (inside[i] && !polar[i]) sample.push(elev[i]);
  }
  sample.sort((a, b) => a - b);
  seaLevel = sample[Math.floor(sample.length * CFG.waterFraction)];

  const landE = [], landM = [];
  for (let i = 0; i < N; i++) if (inside[i] && !polar[i] && elev[i] > seaLevel) { landE.push(elev[i]); landM.push(moist[i]); }
  landE.sort((a, b) => a - b); landM.sort((a, b) => a - b);
  mtnLevel = landE[Math.floor(landE.length * (1 - CFG.mountainShare))];
  maxElev = landE[landE.length - 1];
  const dryLevel = landM[Math.floor(landM.length * CFG.desertShare)];

  for (let i = 0; i < N; i++) {
    if (!inside[i]) continue;
    if (polar[i]) biome[i] = ICE;
    else if (elev[i] <= seaLevel) biome[i] = OCEAN;
    else if (elev[i] >= mtnLevel) biome[i] = MOUNTAIN;
    else if (moist[i] <= dryLevel) biome[i] = DESERT;
    else biome[i] = GRASS;
    if (isLand(i)) game.landTiles++;
  }

  // distance from land (or the ice wall), for ocean shading
  oceanDist.fill(255);
  const q = [];
  for (let i = 0; i < N; i++) if (biome[i] !== OCEAN && biome[i] !== VOID) { oceanDist[i] = 0; q.push(i); }
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % W, y = (i / W) | 0, d = oceanDist[i];
    if (d >= 20) continue;
    for (const [dx, dy] of DIRS4) {
      const nx = x + dx, ny = y + dy;
      if (!inb(nx, ny)) continue;
      const n = idx(nx, ny);
      if (oceanDist[n] > d + 1) { oceanDist[n] = d + 1; q.push(n); }
    }
  }

  // landmass ids (rail can only link stations on the same landmass)
  let lm = 0;
  for (let s0 = 0; s0 < N; s0++) {
    if (!isLand(s0) || landmass[s0] >= 0) continue;
    const stack = [s0]; landmass[s0] = lm;
    while (stack.length) {
      const i = stack.pop(), x = i % W, y = (i / W) | 0;
      for (const [dx, dy] of DIRS4) {
        const nx = x + dx, ny = y + dy;
        if (!inb(nx, ny)) continue;
        const n = idx(nx, ny);
        if (isLand(n) && landmass[n] < 0) { landmass[n] = lm; stack.push(n); }
      }
    }
    lm++;
  }
}

// Spawn on open grassland near the middle of the disk: search the central 35% of the
// radius first, and only widen the search if nothing good is found there.
function chooseSpawn() {
  let best = null, bestScore = -1;
  for (const frac of [0.35, 0.55, 0.8]) {
    for (let t = 0; t < 4000; t++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * DISK.R * frac;
      const x = Math.round(DISK.cx + Math.cos(a) * r), y = Math.round(DISK.cy + Math.sin(a) * r);
      if (x < 14 || y < 14 || x >= W - 14 || y >= H - 14 || biome[idx(x, y)] !== GRASS) continue;
      let grass = 0, tot = 0;
      for (let dy = -12; dy <= 12; dy++) for (let dx = -12; dx <= 12; dx++) {
        if (dx * dx + dy * dy > 144) continue;
        tot++; if (biome[idx(x + dx, y + dy)] === GRASS) grass++;
      }
      // mostly "how much grass around", with a small nudge toward the exact centre
      const score = grass / tot - (r / DISK.R) * 0.05;
      if (score > bestScore) { bestScore = score; best = { x, y }; }
    }
    if (bestScore > 0.85) break;
  }
  return best;
}

function growBlob(sx, sy, n, ok, rng0 = rng) {
  const rng = rng0;
  let start = -1;
  for (let r = 0; r < 6 && start < 0; r++)          // nudge to a valid start tile
    for (let dy = -r; dy <= r && start < 0; dy++) for (let dx = -r; dx <= r && start < 0; dx++) {
      if (inb(sx + dx, sy + dy) && ok(idx(sx + dx, sy + dy))) start = idx(sx + dx, sy + dy);
    }
  if (start < 0) return null;
  const tiles = [start], inSet = new Set([start]), front = [start];
  let guard = n * 60;
  while (tiles.length < n && front.length && guard-- > 0) {
    const k = (rng() * front.length) | 0, t = front[k];
    const [dx, dy] = DIRS4[(rng() * 4) | 0];
    const nx = (t % W) + dx, ny = ((t / W) | 0) + dy;
    if (inb(nx, ny)) {
      const ni = idx(nx, ny);
      if (!inSet.has(ni) && ok(ni)) { inSet.add(ni); tiles.push(ni); front.push(ni); continue; }
    }
    if (rng() < 0.2) front.splice(k, 1);
  }
  return tiles;
}

function addDeposit(type, tiles) {
  if (!tiles || tiles.length < 4) return;
  const id = deposits.length;
  let sx = 0, sy = 0;
  for (const t of tiles) { depositOf[t] = id; sx += t % W; sy += (t / W) | 0; }
  deposits.push({ type, tiles, cx: sx / tiles.length, cy: sy / tiles.length });
}

function generateWorld() {
  generateTerrain();
  spawn = chooseSpawn();
  const d2 = i => ((i % W) - spawn.x) ** 2 + (((i / W) | 0) - spawn.y) ** 2;
  const R = CFG.startRadius;

  // your first settlement: the grass tile closest to the spawn point
  let capD = Infinity;
  capitalTile = idx(spawn.x, spawn.y);
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const i = idx(spawn.x + dx, spawn.y + dy);
    if (biome[i] === GRASS && dx * dx + dy * dy < capD) { capD = dx * dx + dy * dy; capitalTile = i; }
  }
  const reserved = new Set([capitalTile]);

  // guaranteed starting forest + stone, fully inside the start circle
  const okStart = i => biome[i] === GRASS && depositOf[i] < 0 && !reserved.has(i) && d2(i) <= (R - 1) ** 2;
  const startDeps = [deposits.length];
  addDeposit('forest', growBlob(spawn.x - 5, spawn.y - 1, 18, okStart));
  startDeps.push(deposits.length);
  addDeposit('stone', growBlob(spawn.x + 5, spawn.y + 2, 12, okStart));

  // scattered deposits; iron only in mountains/desert and never near the start
  const specs = [
    { type: 'forest', ok: b => b === GRASS, count: game.landTiles / 650, min: 14, max: 34, minDist: R + 4 },
    { type: 'stone', ok: b => b === GRASS || b === MOUNTAIN, count: game.landTiles / 1700, min: 8, max: 16, minDist: R + 4 },
    { type: 'iron', ok: b => b === MOUNTAIN || b === DESERT, count: game.landTiles / 1400, min: 8, max: 16, minDist: 40 },
  ];
  for (const sp of specs) {
    let made = 0, tries = 0;
    while (made < sp.count && tries++ < sp.count * 30) {
      const i = (rng() * ND) | 0;
      if (!sp.ok(biome[i]) || depositOf[i] >= 0 || d2(i) < sp.minDist ** 2) continue;
      const size = sp.min + ((rng() * (sp.max - sp.min)) | 0);
      const ok = j => sp.ok(biome[j]) && depositOf[j] < 0 && d2(j) > (R + 3) ** 2;
      const before = deposits.length;
      addDeposit(sp.type, growBlob(i % W, (i / W) | 0, size, ok));
      if (deposits.length > before) made++;
    }
  }

  // your home country: claim the start circle, place the first settlement
  const home = newCountry({ res: { ...CFG.startResources } });
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    if (dx * dx + dy * dy > R * R) continue;
    const x = spawn.x + dx, y = spawn.y + dy;
    if (inb(x, y) && biome[idx(x, y)] !== OCEAN) claim(idx(x, y), home.id);
  }
  placeBuilding(capitalTile, 'settlement');
  spawnNations();
  for (const id of startDeps) {
    const d = deposits[id];
    if (!d) continue;
    const mid = t => (t % W - d.cx) ** 2 + (((t / W) | 0) - d.cy) ** 2;   // the middle of the deposit, so its reach covers it
    const t = d.tiles.reduce((a, b) => (mid(a) <= mid(b) ? a : b));
    if (owner[t]) placeBuilding(t, d.type === 'forest' ? 'cabin' : 'camp');
  }
  // Uranium: a few small, dark deposits in mountains and desert, far from the start. Placed after everything else,
  // so adding it changed nothing else about a map (saves from before still fit).
  {
    const ok = b => b === MOUNTAIN || b === DESERT, count = Math.max(4, Math.round(game.landTiles / 60000));
    let made = 0, tries = 0;
    while (made < count && tries++ < count * 60) {
      const i = (rng() * ND) | 0;
      if (!ok(biome[i]) || depositOf[i] >= 0 || building[i] || d2(i) < 70 ** 2) continue;
      const before = deposits.length;
      addDeposit('uranium', growBlob(i % W, (i / W) | 0, 5 + ((rng() * 5) | 0), j => ok(biome[j]) && depositOf[j] < 0 && !building[j]));
      if (deposits.length > before) made++;
    }
    // v62: half as many again, a little closer in (50 tiles from the start, not 70). Added after the deposits above,
    // with nothing drawing on rng after it, so every map (and every save) keeps its old uranium and gains these.
    const extra = Math.ceil(count / 2);
    made = 0; tries = 0;
    while (made < extra && tries++ < extra * 60) {
      const i = (rng() * ND) | 0;
      if (!ok(biome[i]) || depositOf[i] >= 0 || building[i] || d2(i) < 50 ** 2) continue;
      const before = deposits.length;
      addDeposit('uranium', growBlob(i % W, (i / W) | 0, 5 + ((rng() * 5) | 0), j => ok(biome[j]) && depositOf[j] < 0 && !building[j]));
      if (deposits.length > before) made++;
    }
  }
  generateMoon();
  recomputeNetwork();
  home.people = Math.min(CFG.startPeople, home.cap);
  game.started = true;
  game.population = game.peakPop = home.people;
}

// The Moon's tiles: all the ground there plays like mountains (slow to spread over). Its own random numbers, so
// your world comes out the same as before. Ores are scattered over it (see moonOres: uranium on the dark basalt
// plains, iron and most stone on the highlands); ice lies near its poles, in the floors of craters the sun never reaches.
const MOON_LM = 1 << 20;                                           // the Moon's landmass id (rail never links to it)
const moonGridX = (MOON_S >> 1) + MOON_X0, moonGridY = (MOON_S >> 1) + MOON_Y0;   // its middle, in grid coordinates
function generateMoon() {
  computeMoon();
  const S = MOON_S;
  const moonTiles = [];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (moonBiome[y * S + x] === 255) continue;
    const i = idx(MOON_X0 + x, MOON_Y0 + y);
    biome[i] = MOUNTAIN; landmass[i] = MOON_LM; moonTiles.push(i);
  }
  moonTileList = moonTiles;
  moonOres(MOON_ORES);
  game.landTiles += moonTiles.length;
}
// What lies in the Moon's ground. v1: iron mostly on the dark basalt plains and uranium anywhere. v2: uranium only on
// the basalt plains, iron only on the highlands, so where you land decides what you mine. A world keeps the version it
// was made with (in its save, and in what the host sends a joining player), so no old Moon colony finds its ground changed.
// v3: seven helium-3 deposits, not three or four (the old ones stay put, the new ones come after).
const MOON_ORES = 3;
let moonTileList = [], moonDep0 = 0;
function moonOres(v) {
  const S = MOON_S, R = MOON.r, r = mulberry32(SEED + 6161), M = CFG.moon, moonTiles = moonTileList;
  moonDep0 = deposits.length;
  game.moonV = v;
  const local = i => [i % W - MOON_X0, ((i / W) | 0) - MOON_Y0];
  const plains = i => { const [x, y] = local(i); return moonBiome[y * S + x] === 0; };
  const lat = i => Math.abs(((i / W) | 0) + 0.5 - moonGridY) / R;   // 0 at the equator, 1 at a pole
  const IC = M.ice, polar = i => lat(i) > IC.from, iceT = i => (lat(i) - IC.from) / (1 - IC.from);
  const free = i => onMoon(i) && biome[i] === MOUNTAIN && depositOf[i] < 0;
  const scatter = (type, count, size, start, grow) => {   // start: where a deposit may begin; grow: where it may spread
    let made = 0, tries = 0;
    while (made < count && tries++ < count * 400) {
      const i = moonTiles[(r() * moonTiles.length) | 0];
      if (!free(i) || !start(i)) continue;
      const before = deposits.length;
      const n = typeof size === 'function' ? size(i) : size[0] + ((r() * (size[1] - size[0])) | 0);
      addDeposit(type, growBlob(i % W, (i / W) | 0, n, j => free(j) && grow(j), r));
      if (deposits.length > before) made++;
    }
  };
  const n = moonTiles.length;
  const north = i => ((i / W) | 0) < moonGridY;
  for (const pole of [north, i => !north(i)])     // half near each pole, thicker the nearer the pole
    scatter('ice', Math.round(IC.count / 2), i => Math.round(IC.size[0] + (IC.size[1] - IC.size[0]) * iceT(i) * (0.6 + r() * 0.4)), i => polar(i) && pole(i) && r() < iceT(i) ** IC.power, i => polar(i) && pole(i));
  if (v >= 2) scatter('iron', Math.round(n / M.ironPer), [8, 16], i => !polar(i) && !plains(i), i => !polar(i) && !plains(i));   // highlands only
  else scatter('iron', Math.round(n / M.ironPer), [8, 16], i => !polar(i) && (plains(i) || r() < 0.25), i => !polar(i));
  scatter('stone', Math.round(n / M.stonePer), [8, 16], i => !polar(i) && (!plains(i) || r() < 0.25), i => !polar(i));
  if (v >= 2) scatter('uranium', Math.round(n / M.uraniumPer), M.uraniumSize, i => !polar(i) && plains(i), i => !polar(i) && plains(i));   // basalt plains only (it doesn't glow here)
  else scatter('uranium', Math.round(n / M.uraniumPer), M.uraniumSize, i => !polar(i), i => !polar(i));
  // helium-3: only a handful, small and far apart (made last, so every map keeps its older deposits)
  const apart = (M.helium.apart * R) ** 2;
  const farOff = i => deposits.every(d => d.type !== 'helium' || (i % W - d.cx) ** 2 + (((i / W) | 0) - d.cy) ** 2 >= apart);
  scatter('helium', M.helium.count, M.helium.size, i => !polar(i) && farOff(i), i => !polar(i));
  // v3: more of them (7 in all), laid after the ones above so those stay where they were; a little closer together
  if (v >= 3) {
    const apart2 = (M.helium.apart2 * R) ** 2, has = deposits.filter(d => d.type === 'helium').length;
    const farOff2 = i => deposits.every(d => d.type !== 'helium' || (i % W - d.cx) ** 2 + (((i / W) | 0) - d.cy) ** 2 >= apart2);
    scatter('helium', Math.max(0, M.helium.total - has), M.helium.size, i => !polar(i) && farOff2(i), i => !polar(i));
  }
}
// a save or a host's world made with other Moon ores: lay those instead (the Moon's deposits are the last ones made)
function matchMoon(v) {
  v = v || 1;
  if (game.moonV === v) return;
  for (let k = moonDep0; k < deposits.length; k++) for (const t of deposits[k].tiles) depositOf[t] = -1;
  deposits.length = moonDep0;
  moonOres(v);
  if (terrainCanvas.width) paintTerrain();          // (the ground was already painted with the other ores)
}

// A player joins a shared world: an empire of their own on a free spot, as far from everyone else as can be found,
// with forest and stone in reach if possible. Every screen works it out the same way (simRand is shared there).
const okCol = c => Array.isArray(c) && c.length === 3 && c.every(v => Number.isInteger(v) && v >= 0 && v <= 255) ? c : null;
// a new home for player pid on free land, as far as can be from everyone else: a small country with a village,
// a cabin and a camp. Returns the country (or null: no room anywhere). Joining players start here; so does ?fresh.
// Steps from every tile of the disk to the nearest tile a player owns (null if no player has land)
function playerDistance() {
  const d = new Uint16Array(W * DISK_H).fill(65535), q = new Int32Array(W * DISK_H);
  let qh = 0, qt = 0;
  for (let i = 0; i < W * DISK_H; i++) if (owner[i]) { d[i] = 0; q[qt++] = i; }
  if (!qt) return null;
  while (qh < qt) {
    const i = q[qh++], x = i % W, y = (i / W) | 0, nd = d[i] + 1;
    if (x > 0 && d[i - 1] > nd) { d[i - 1] = nd; q[qt++] = i - 1; }
    if (x < W - 1 && d[i + 1] > nd) { d[i + 1] = nd; q[qt++] = i + 1; }
    if (y > 0 && d[i - W] > nd) { d[i - W] = nd; q[qt++] = i - W; }
    if (y < DISK_H - 1 && d[i + W] > nd) { d[i + W] = nd; q[qt++] = i + W; }
  }
  return d;
}
// New players start close to the others: as near the middle as there's room, with a gap of about SPAWN_GAP tiles
// between their land and the nearest player's (never under SPAWN_MIN_GAP). Late in a game the free land near
// everyone is taken, so a newcomer ends up further out by itself. A player who tapped a spot (at) gets the free
// spot nearest to it instead (within 40 tiles; past that, the usual pick).
const SPAWN_GAP = 22, SPAWN_MIN_GAP = 10;
function spawnFree(x, y, pd) {                     // could a home be founded right here? (the same test foundHome makes)
  const R = CFG.startRadius, Rb = R + 3;
  if (x < Rb || y < Rb || x >= W - Rb || y >= DISK_H - Rb || biome[idx(x, y)] !== GRASS) return 'land';
  if ((x - DISK.cx) ** 2 + (y - DISK.cy) ** 2 > (DISK.R * 0.95) ** 2) return 'land';
  for (let dy = -Rb; dy <= Rb; dy++) for (let dx = -Rb; dx <= Rb; dx++) {
    if (dx * dx + dy * dy > Rb * Rb) continue;
    const i = idx(x + dx, y + dy);
    if (owner[i] || aiOf[i]) return 'taken';
  }
  if (pd && pd[idx(x, y)] - R < SPAWN_MIN_GAP) return 'close';
  return '';
}
function foundHome(pid, at) {
  if (game.players && game.players[pid]) game.players[pid].since = game.time;   // (AI players leave a newcomer alone for a while: aiplayer.js)
  const R = CFG.startRadius, Rb = R + 3;
  const GAP = SPAWN_GAP, MIN_GAP = SPAWN_MIN_GAP, pd = playerDistance();
  const near = at && Number.isFinite(at.x) && Number.isFinite(at.y) && at.y >= 0 && at.y < DISK_H ? at : null;
  const freeDep = (x, y, type) => deposits.find(d => d.type === type && d.tiles.length && (d.cx - x) ** 2 + (d.cy - y) ** 2 < (R - 1) ** 2 && !owner[d.tiles[0]] && !aiOf[d.tiles[0]]);
  let best = null, bs = -Infinity;
  for (let t = 0; t < 2500; t++) {
    const a = simRand() * Math.PI * 2, rr = Math.sqrt(simRand());
    const x = near ? Math.round(near.x + (t ? Math.cos(a) * rr * 40 : 0)) : Math.round(DISK.cx + Math.cos(a) * rr * DISK.R * 0.9);
    const y = near ? Math.round(near.y + (t ? Math.sin(a) * rr * 40 : 0)) : Math.round(DISK.cy + Math.sin(a) * rr * DISK.R * 0.9);
    const r = Math.hypot(x - DISK.cx, y - DISK.cy);
    if (x < Rb || y < Rb || x >= W - Rb || y >= H - Rb || biome[idx(x, y)] !== GRASS) continue;
    if (near && r > DISK.R * 0.95) continue;
    let ok = true, land = 0;
    for (let dy = -Rb; dy <= Rb && ok; dy++) for (let dx = -Rb; dx <= Rb; dx++) {
      if (dx * dx + dy * dy > Rb * Rb) continue;
      const i = idx(x + dx, y + dy);
      if (owner[i] || aiOf[i]) { ok = false; break; }
      if (isLand(i)) land++;
    }
    if (!ok) continue;
    const gap = pd ? pd[idx(x, y)] - R : -1;       // -1: no players on the map yet
    if (gap >= 0 && gap < MIN_GAP) continue;
    const score = near ? -Math.hypot(x - near.x, y - near.y)
      : (gap >= 0 ? -Math.abs(gap - GAP) * 3 : 0) - (r / DISK.R) * 60 + land * 0.2
        + (freeDep(x, y, 'forest') ? 30 : 0) + (freeDep(x, y, 'stone') ? 20 : 0);
    if (score > bs) { bs = score; best = { x, y }; }
    if (near && !t && best) break;                 // the very spot tapped is free
  }
  if (!best && near) return foundHome(pid);        // nothing free near the tap: the usual pick
  if (!best) { asPlayer(pid, () => toast('There is no free land left to start on')); return null; }
  const home = newCountry({ res: { ...CFG.startResources }, player: pid });
  let cap = -1, capD = Infinity;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const d = dx * dx + dy * dy, i = idx(best.x + dx, best.y + dy);
    if (d > R * R || biome[i] === OCEAN) continue;
    claim(i, home.id);
    if (biome[i] === GRASS && depositOf[i] < 0 && d < capD) { capD = d; cap = i; }
  }
  if (cap >= 0) placeBuilding(cap, 'settlement');
  for (const type of ['forest', 'stone']) {        // the start's cabin and camp, like the first player's
    const d = freeDep(best.x, best.y, type) || deposits.find(q => q.type === type && q.tiles.some(t => countryOf[t] === home.id));
    if (!d) continue;
    const mid = t => (t % W - d.cx) ** 2 + (((t / W) | 0) - d.cy) ** 2;
    const t = d.tiles.filter(q => countryOf[q] === home.id && !building[q]).reduce((a, b) => (a < 0 || mid(b) < mid(a) ? b : a), -1);
    if (t >= 0) placeBuilding(t, type === 'forest' ? 'cabin' : 'camp');
  }
  recomputeNetwork();
  const c = liveCountry(home.id);
  if (c) c.people = Math.min(CFG.startPeople, c.cap);
  return c;
}
// This screen's player has nothing left: the You died screen, with Leave (back to the home page) and Rejoin (a fresh
// start in the same world, as a command like any other, so every screen founds the same new home). The world goes on,
// for everyone else, and on the host's screen too when it's the host who is out.
function youDied() {
  if (game.players && game.players[ME] && game.players[ME].pick) return showPick('join');   // still choosing where to start
  game.over = true; game.driving = null; game.flying = null; game.aiming = false; game.tool = null;
  if (typeof setAiming === 'function') try { setAiming(false); } catch (e) { /* not aiming */ }
  document.body.classList.add('dead');           // (the HUD and build bar still show the country you lost: hidden)
  if (document.getElementById('died')) return;
  const d = document.createElement('div');
  d.id = 'died';
  d.innerHTML = `<div class="died-card"><h2>You died</h2><p>Your last settlement has fallen, and your land is free for the taking. The world goes on without you.</p>
    <div class="died-row"><button id="died-leave">Leave</button><button id="died-rejoin" class="go">Rejoin</button></div>
    <button id="died-watch" class="died-watch">Keep watching</button></div>`;
  document.body.appendChild(d);
  $('died-leave').onclick = () => { location.href = '../'; };
  $('died-rejoin').onclick = () => { hideDied(); showPick('rejoin'); };   // tap where to start again
  $('died-watch').onclick = () => d.classList.add('min');
  d.querySelector('.died-card').onclick = e => { if (d.classList.contains('min') && e.target.tagName !== 'BUTTON') d.classList.remove('min'); };
}
function hideDied() { const d = document.getElementById('died'); if (d) d.remove(); document.body.classList.remove('dead'); }
function rejoin(pid, at) {                         // back in, as a fresh player in the same world (same name and colour)
  if (!game.players || !game.players[pid] || myCountries(pid).length) return;
  const c = joinPlayer(pid, game.players[pid], at);
  if (pid !== ME) return;
  if (!c) { pickFailed(); return; }
  game.over = false; hideDied(); hidePick();
  if (typeof flyToCountry === 'function') flyToCountry(c);
}
// pick: a guest who just joined is listed without land, and taps where to start (a 'spawn' command: spawnPlayer)
function joinPlayer(pid, { name, col, pick, quiet } = {}, at) {
  if (!Number.isInteger(pid) || pid < 0 || pid >= SYS || myCountries(pid).length) return;   // (already has an empire)
  (game.players || (game.players = []))[pid] = { name: String(name || `Player ${pid + 1}`).slice(0, 24), col: okCol(col) || PLAYER_COL[pid % PLAYER_COL.length] };
  for (let p = 0; p < pid; p++) if (!game.players[p]) game.players[p] = null;   // (no holes: the array is copied as JSON)
  if (pick) { game.players[pid].pick = 1; return; }
  const c = foundHome(pid, at);
  if (!c) return;
  if (game.peaks) game.peaks[pid] = c ? c.people : 0;
  if (pid === ME && c) game.active = c.id;
  if (!quiet) asPlayer(SYS, () => toast(`${game.players[pid].name} joined the world`, { good: true, at: [c.lx, c.ly] }));
  return c;
}

function spawnPlayer(pid, at) {                    // a player who joined taps where to start: their home is founded there
  const p = game.players && game.players[pid];
  if (!p || !p.pick || myCountries(pid).length) return;
  const c = foundHome(pid, at);
  if (!c) { if (pid === ME) pickFailed(); return; }
  delete p.pick;
  if (game.peaks) game.peaks[pid] = c.people;
  tell(pid, `Welcome to the shared world! This is your empire: ${c.full}. Grow it your own way.`, { good: true });
  asPlayer(SYS, () => toast(`${p.name} joined the world`, { good: true, at: [c.lx, c.ly] }));
  if (pid === ME) { game.active = c.id; hidePick(); flyCam(c.lx, c.ly, CFG.startZoom); }
  return c;
}
const spotOf = cmd => Number.isFinite(cmd.x) && Number.isFinite(cmd.y) ? { x: Math.round(cmd.x), y: Math.round(cmd.y) } : null;

// ---------- choosing where to start (screen-only: only the 'spawn' / 'rejoin' command it sends touches the world) ----------
let picking = null, pickPd = null;
function showPick(mode) {
  if (picking) return;
  picking = { mode, x: null, y: null };
  game.tool = null; game.driving = null;
  if (game.aiming && typeof setAiming === 'function') try { setAiming(false); } catch (e) { /* not aiming */ }
  document.body.classList.add('picking');
  const d = document.createElement('div');
  d.id = 'pick';
  d.innerHTML = `<div class="pick-card"><b>${mode === 'rejoin' ? 'Tap a spot to start again' : 'Tap a spot to start there'}</b>
    <span id="pick-say">Drag to look around. Pick for me puts you close to the other players.</span>
    <div class="pick-row"><button id="pick-auto">Pick for me</button><button id="pick-go" class="go" disabled>Start here</button></div></div>`;
  const m = document.createElement('div');
  m.id = 'pick-mark';
  document.body.append(d, m);
  $('pick-go').onclick = () => sendPick(true);
  $('pick-auto').onclick = () => sendPick(false);
  pickPd = playerDistance();
  const live = game.countries.filter(c => c.alive && c.tiles);
  const cx = live.length ? live.reduce((s, c) => s + c.lx, 0) / live.length : DISK.cx, cy = live.length ? live.reduce((s, c) => s + c.ly, 0) / live.length : DISK.cy;
  flyCam(cx, cy, clamp(Math.min(cw, ch) / 360, 1, 4));
  (function follow() { if (!picking) return; placePickMark(); requestAnimationFrame(follow); })();
}
function placePickMark() {
  const m = $('pick-mark');
  if (!m) return;
  if (picking.x == null) { m.style.display = 'none'; return; }
  const [sx, sy] = toScreen(picking.x + 0.5, picking.y + 0.5), size = Math.max(18, (CFG.startRadius * 2 + 1) * cam.zoom);
  Object.assign(m.style, { display: 'block', left: sx + 'px', top: sy + 'px', width: size + 'px', height: size + 'px' });
}
function setPickSpot(x, y) {
  if (!picking || picking.sent) return;
  picking.x = x; picking.y = y;
  pickPd = playerDistance();
  const why = y >= 0 && y < DISK_H ? spawnFree(x, y, pickPd) : 'land';
  $('pick-mark').className = why ? 'near' : 'ok';
  $('pick-say').textContent = !why ? 'Free land: start here?'
    : why === 'close' ? "Too close to another player: you'll start at the nearest free spot."
    : why === 'taken' ? "Someone owns land here: you'll start at the nearest free spot."
    : "You can only start on grassland: you'll start at the nearest free spot.";
  $('pick-go').disabled = false;
}
function sendPick(useSpot) {
  if (!picking || picking.sent) return;
  picking.sent = true;
  const at = useSpot && picking.x != null ? { x: picking.x, y: picking.y } : {};
  for (const id of ['pick-go', 'pick-auto']) $(id).disabled = true;
  $('pick-say').textContent = 'Founding your first settlement…';
  act({ t: picking.mode === 'rejoin' ? 'rejoin' : 'spawn', ...at });
  setTimeout(() => { if (picking && picking.sent) pickFailed('That took too long. Try again.'); }, 8000);   // (lost on the way)
}
function pickFailed(msg) {
  if (!picking) return;
  picking.sent = false;
  for (const id of ['pick-go', 'pick-auto']) { const b = $(id); if (b) b.disabled = id === 'pick-go' && picking.x == null; }
  const s = $('pick-say'); if (s) s.textContent = msg || 'There is no free land there. Tap another spot.';
}
function hidePick() {
  picking = null;
  for (const id of ['pick', 'pick-mark']) { const e = $(id); if (e) e.remove(); }
  document.body.classList.remove('picking');
}

// ======================================================================
// territory layers
// ======================================================================
// Two 1-px-per-tile layers: a flat tint for every owned tile, and the border
// pixels. Far out, both are drawn (chunky pixel border, like openfront). Close
// up, only the tint is drawn and the border is stroked as thin lines instead.
// Your countries are blue (new colonies too); AI nations use their own colours.
function makeLayer() {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  // x0..y1: bounding box of pixels changed since the last upload (only that part is re-uploaded)
  return { c, g, img: g.createImageData(W, H), dirty: true, x0: 0, y0: 0, x1: W - 1, y1: H - 1 };
}
function markDirty(L, x, y) {
  if (!L.dirty) { L.dirty = true; L.x0 = L.x1 = x; L.y0 = L.y1 = y; return; }
  if (x < L.x0) L.x0 = x; if (x > L.x1) L.x1 = x;
  if (y < L.y0) L.y0 = y; if (y > L.y1) L.y1 = y;
}
function flushLayer(L) {
  if (!L.dirty) return;
  L.g.putImageData(L.img, 0, 0, L.x0, L.y0, L.x1 - L.x0 + 1, L.y1 - L.y0 + 1);
  L.dirty = false;
}
const fillLayer = makeLayer(), borderLayer = makeLayer();
const PIXEL_BORDER_BELOW = 6;   // zoom where the border switches from pixels to lines
const COL = {
  fill: [47, 125, 225, 72], border: [28, 98, 214, 230],
};
// players' colours (player 0 is the blue above); a player who joins a shared world picks one (game.players[p].col)
const PLAYER_COL = [[47, 125, 225], [226, 74, 74], [54, 186, 96], [236, 190, 48], [170, 92, 224], [240, 136, 40], [32, 196, 196], [230, 96, 180]];
const playerCol = p => (game.players && game.players[p] && game.players[p].col) || PLAYER_COL[p % PLAYER_COL.length];
const playerName = p => (game.players && game.players[p] && game.players[p].name) || `Player ${p + 1}`;

// Truce borders: where your land meets the land of a side you have a truce with (a nation or a player), the border
// on both sides is a bright mint green instead of the owners' colours, on your screen only (each player sees their own
// truces). TRUCE_SEEN holds those sides as tile owners: p, owner values (player + 1); n, nation values (aiOf).
const TRUCE_COL = [118, 255, 178];
const TRUCE_SEEN = { key: '', p: new Set(), n: new Set() };
const trucePartner = j => owner[j] ? TRUCE_SEEN.p.has(owner[j]) : !!aiOf[j] && TRUCE_SEEN.n.has(aiOf[j]);
function truceEdge(i, x, y) {                      // (a border tile) does it face the other side of one of your truces?
  if (!TRUCE_SEEN.key) return false;
  const mine = owner[i] === ME + 1;
  if (!mine && !trucePartner(i)) return false;
  for (const [dx, dy] of DIRS4) {
    const nx = x + dx, ny = y + dy;
    if (!inb(nx, ny)) continue;
    const j = idx(nx, ny);
    if (mine ? trucePartner(j) : owner[j] === ME + 1) return true;
  }
  return false;
}
// each frame: when your truces change, repaint the border pixels of your land and theirs (rare: a truce made or broken)
function syncTruceBorders() {
  const me = 'p' + ME, mine = (game.truces || []).filter(k => k.split('|').includes(me)).sort();
  const key = mine.length ? ME + ':' + mine.join(',') : '';
  if (key === TRUCE_SEEN.key) return;
  const P = new Set(), Nn = new Set();
  for (const k of mine) { const s = k.split('|').find(q => q !== me); if (s[0] === 'p') P.add(+s.slice(1) + 1); else Nn.add(+s.slice(1) + 1); }
  const touched = new Set([...TRUCE_SEEN.p, ...P]), touchedN = new Set([...TRUCE_SEEN.n, ...Nn]);
  TRUCE_SEEN.key = key; TRUCE_SEEN.p = P; TRUCE_SEEN.n = Nn;
  for (let i = 0; i < owner.length; i++) if (owner[i] ? owner[i] === ME + 1 || touched.has(owner[i]) : aiOf[i] && touchedN.has(aiOf[i])) paintTerr(i, true);
}
function paintTerr(i, quiet = false) {             // (quiet: only the colours changed, not who owns it)
  if (!quiet) landTouch(i);                        // every change of hands repaints the tile: the land recompute only redoes these
  const o = i * 4, f = fillLayer.img.data, b = borderLayer.img.data;
  const x = i % W, y = (i / W) | 0;
  markDirty(fillLayer, x, y); markDirty(borderLayer, x, y);
  if (!owner[i]) {
    const a = aiOf[i];
    if (!a) { f[o + 3] = 0; b[o + 3] = 0; return; }
    const col = game.nations[a - 1].col;
    let edge = false;
    for (const [dx, dy] of DIRS4) {
      const nx = x + dx, ny = y + dy;
      if (!inb(nx, ny) || aiOf[idx(nx, ny)] !== a) { edge = true; break; }
    }
    f[o] = col[0]; f[o + 1] = col[1]; f[o + 2] = col[2]; f[o + 3] = 78;
    if (edge && truceEdge(i, x, y)) { b[o] = TRUCE_COL[0]; b[o + 1] = TRUCE_COL[1]; b[o + 2] = TRUCE_COL[2]; b[o + 3] = 255; }
    else if (edge) { b[o] = col[0] * 0.75; b[o + 1] = col[1] * 0.75; b[o + 2] = col[2] * 0.75; b[o + 3] = 235; } else b[o + 3] = 0;
    return;
  }
  let border = false;
  const me = owner[i];
  for (const [dx, dy] of DIRS4) {
    const nx = x + dx, ny = y + dy;
    if (!inb(nx, ny) || owner[idx(nx, ny)] !== me) { border = true; break; }
  }
  let fc = COL.fill, bc = COL.border;
  if (me > 1) { const p = playerCol(me - 1); fc = [p[0], p[1], p[2], 80]; bc = [p[0] * 0.8, p[1] * 0.8, p[2] * 0.8, 235]; }
  f[o] = fc[0]; f[o + 1] = fc[1]; f[o + 2] = fc[2]; f[o + 3] = fc[3];
  if (border && truceEdge(i, x, y)) bc = [TRUCE_COL[0], TRUCE_COL[1], TRUCE_COL[2], 255];
  if (border) { b[o] = bc[0]; b[o + 1] = bc[1]; b[o + 2] = bc[2]; b[o + 3] = bc[3]; } else b[o + 3] = 0;
}

function claim(i, cid, conquer = false) {
  if (!isLand(i)) return false;
  if (owner[i]) {                                  // another player's land: only taken by force
    if (!conquer || owner[i] === game.countries[cid].player + 1) return false;
    playerLose(i);
  }
  const x = i % W, y = (i / W) | 0;
  if (aiOf[i]) {
    if (!conquer) return false;
    const n = game.nations[aiOf[i] - 1];
    n.tiles--; n.sx -= x; n.sy -= y;
    if (n.tiles) { n.lx = n.sx / n.tiles + 0.5; n.ly = n.sy / n.tiles + 0.5; }
    loseSettlement(i);                             // a city taken: its people are gone, and yours move in
    aiOf[i] = 0;                                   // their buildings on this tile are now yours
    if (!quietTake) { const pid = game.countries[cid].player; provoke(n, pid, 1); if (n.alive) warStat(n, pid).lost++; }
    game.bldDirty = true;
  }
  owner[i] = game.countries[cid].player + 1;
  countryOf[i] = cid;
  game.landDirty = true;                           // the settlement in reach of this tile now holds more
  game.ownedCount++;
  frontier.delete(i);
  paintTerr(i);
  if (game.started) noteClaim(i);
  addTileStats(game.countries[cid], i);
  if (depositOf[i] >= 0 || building[i]) game.bldDirty = true;   // a deposit's collector may now cover more tiles
  if (bridgeEnd[i]) game.netDirty = true;          // a bridge lands here: it may join this country to the one across
  const me = liveCountry(cid);
  for (const [dx, dy] of DIRS4) {
    const nx = x + dx, ny = y + dy;
    if (!inb(nx, ny)) continue;
    const n = idx(nx, ny);
    if (owner[n]) {
      paintTerr(n); if (liveCountry(countryOf[n]) !== me) game.netDirty = true;   // touching another country: merge (if it's the same player's)
      if (owner[n] !== owner[i]) { pfront.add(n); pfront.add(i); }   // another player's border: either side can push into the other
    }
    else { if (aiOf[n]) { paintTerr(n); const foe = game.nations[aiOf[n] - 1]; if (foe.warFront) foe.warFront.add(i); } if (isLand(n)) frontier.add(n); }
  }
  return true;
}

const tileCost = i => CFG.tileCost[landKey(i)];
// per-country tile stats, kept up to date one tile at a time
function resetTileStats(c) {
  c.tiles = 0; c.sx = 0; c.sy = 0; c.box = [Infinity, Infinity, -Infinity, -Infinity];
  c.geo = { coast: 0, mtn: 0, desert: 0, port: 0, ice: 0 };
}
function addTileStats(c, i) {
  const x = i % W, y = (i / W) | 0, b = c.box;
  c.tiles++; c.sx += x; c.sy += y; c.lx = c.sx / c.tiles + 0.5; c.ly = c.sy / c.tiles + 0.5;
  if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y;
  if (biome[i] === MOUNTAIN) c.geo.mtn++; else if (biome[i] === DESERT) c.geo.desert++; else if (biome[i] === ICE) c.geo.ice++;
  if (isCoastal(i)) c.geo.coast++;
}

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
// A new world has AI players (aiplayer.js: spawnWorldBots) instead of the old AI nations. generateWorld still lays the
// nations, so every map and every old save stays as it was; a new world then clears them away, land, buildings and
// all, before anyone plays. (Its save has no nations, and loadGame drops them again from the map it loads into.)
function dropNations() {
  const was = [];
  for (let i = 0; i < N; i++) if (aiOf[i]) { aiOf[i] = 0; was.push(i); }
  for (const i of was) if (building[i]) removeBuilding(i);
  game.nations.length = 0;
  scanNationTiles(); buildFronts(); recomputeBuildings();
  for (const i of was) paintTerr(i);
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
    // (a nation with no land or no city left is wiped out by checkEliminations on the next step, which clears what's
    // left of it and tells everyone: it isn't just marked dead here, or its leftovers would stay on the map)
  }
}
const nationAt = i => (aiOf[i] ? game.nations[aiOf[i] - 1] : null);

// ---------- elimination: an empire with no settlement left anywhere is out of the game ----------
// Checked every step, inside the shared sim, so every screen drops the same empire at the same moment (and a world
// saved with a dead empire's land still lying about cleans itself up on its first step). Settlements of every size
// count, on the disk, on other worlds and on the Moon; space stations, vehicles and rockets don't keep an empire alive.
// People live in settlements, so:
// - an AI nation with no city, or no people left (and no soldiers out to come home), is wiped out: land, buildings,
//   raids, name and all;
// - a player's country with no settlement of its own has nowhere for its people to live: they're gone, and so is the
//   country (its land goes back to free land). The player plays on with their other countries; if that was their
//   last settlement anywhere, they're eliminated.
function checkEliminations() {
  if (!game.started) return;
  const natCity = new Uint8Array(game.nations.length), pCity = [], cCity = new Uint8Array(game.countries.length);
  for (const b of game.buildings) {
    if (b.type !== 'settlement') continue;
    if (aiOf[b.i]) natCity[aiOf[b.i] - 1] = 1;
    else if (owner[b.i]) { pCity[owner[b.i] - 1] = 1; const c = countryAt(b.i); if (c) cCity[c.id] = 1; }
  }
  for (const n of game.nations) {
    if (!n.alive) { if (n.tiles > 0) eliminate(n, -1, true); continue; }   // (marked dead with land still lying about: clear it)
    if (!natCity[n.id] || !n.tiles || (n.people < 0.5 && !game.raids.some(r => r.n === n.id && !r.done && r.budget > 0))) eliminate(n, -1);
  }
  const out = new Set();
  for (const c of game.countries) if (c.alive && c.tiles && !pCity[c.player]) out.add(c.player);
  for (const p of [...out].sort((a, b) => a - b)) eliminate(null, p);
  // (only once the countries are counted again: while netDirty, a piece cut off may still be filed under its old country)
  if (!game.netDirty) for (const c of game.countries) if (c.alive && c.tiles && !cCity[c.id]) abandonCountry(c);
}
// A player's country with no settlement left: its people had nowhere to live and are gone, troops out on its pushes
// disband, and its land, with everything built on it, goes back to being free land. Shots in the air still land.
function abandonCountry(c) {
  const tiles = [];
  let sx = 0, sy = 0;
  for (let i = 0; i < N; i++) if (owner[i] && countryOf[i] === c.id) { tiles.push(i); sx += i % W; sy += (i / W) | 0; }
  const at = tiles.length ? [sx / tiles.length + 0.5, sy / tiles.length + 0.5] : [c.lx, c.ly];
  const lost = Math.round(c.people);
  leaveRuins(tiles);                               // its ruins stay, holding its goods, for whoever claims them
  for (const i of tiles) { owner[i] = 0; countryOf[i] = -1; game.ownedCount--; }   // (the land first: see eliminate)
  for (const i of tiles) if (building[i] && building[i] !== BLD_CODE.ruin) removeBuilding(i);
  for (const w of game.pushes) if (liveCountry(w.country) === c) { w.budget = 0; w.done = true; }
  game.routes = game.routes.filter(r => liveCountry(r.colony) !== c);
  c.alive = false; c.people = 0;
  if (game.active === c.id) { const o = myCountries(c.player)[0]; if (o) game.active = o.id; }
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
  buildFronts();
  const p = c.player;
  asPlayer(SYS, () => toast(p === ME ? `${c.full} lost its last settlement: its ${fmtNum(lost)} ${lost === 1 ? 'person' : 'people'} had nowhere to live, and its land is free again`
    : `${Cap(playerName(p))}'s ${c.full} lost its last settlement and is gone: its land is free for the taking${tiles.some(i => building[i] === BLD_CODE.ruin) ? ', and its ruins hold its goods' : ''}`, p === ME ? { alert: true, at } : { good: true, at }));
  recomputeNetwork();
  game.landDirty = game.bldDirty = true;
}
// Land no settlement holds goes back to being free land. A player's land already works this way: each piece of it is
// a country of its own, and a country with no settlement is abandoned (above). A nation's land is all one nation, so
// a piece of it cut off from every one of its cities (by a push, a raid, a blast) is let go here: no city of theirs
// can reach it, so no one holds it. What's built on it goes too; ruins stay, with what they hold.
// Part of the shared sim: it runs every CUT_EVERY seconds of game time (the same steps on every screen, and a saved
// world cleans itself up on its first check after loading). One pass over the map and a flood from each nation city:
// a few milliseconds.
const CUT_EVERY = 2;
const cutMark = new Uint8Array(N);
function releaseCutLand(dt) {
  if (!game.started || !game.nations.length) return 0;
  if (Math.floor(game.time / CUT_EVERY) === Math.floor((game.time - dt) / CUT_EVERY)) return 0;
  cutMark.fill(0);
  const stack = netStack;
  let sp = 0;
  for (const b of game.buildings) if (b.type === 'settlement' && aiOf[b.i] && !cutMark[b.i]) { cutMark[b.i] = 1; stack[sp++] = b.i; }
  while (sp) {
    const i = stack[--sp], x = i % W, a = aiOf[i];
    let n;
    if (x > 0 && aiOf[n = i - 1] === a && !cutMark[n]) { cutMark[n] = 1; stack[sp++] = n; }
    if (x < W - 1 && aiOf[n = i + 1] === a && !cutMark[n]) { cutMark[n] = 1; stack[sp++] = n; }
    if (i >= W && aiOf[n = i - W] === a && !cutMark[n]) { cutMark[n] = 1; stack[sp++] = n; }
    if (i < N - W && aiOf[n = i + W] === a && !cutMark[n]) { cutMark[n] = 1; stack[sp++] = n; }
    if (bridgeEnd[i]) for (const n of bridgeEndsOf(i)) if (aiOf[n] === a && !cutMark[n]) { cutMark[n] = 1; stack[sp++] = n; }   // over a bridge
  }
  const freed = [];
  for (let i = 0; i < N; i++) if (aiOf[i] && !cutMark[i]) freed.push(i);
  if (!freed.length) return 0;
  for (const i of freed) aiOf[i] = 0;              // (the land first: see eliminate)
  for (const i of freed) if (building[i] && building[i] !== BLD_CODE.ruin) removeBuilding(i);
  rebuildFrontiers();
  for (const i of freed) {                         // the freed land and the borders around it
    const x = i % W, y = (i / W) | 0;
    paintTerr(i);
    for (const [dx, dy] of DIRS4) {
      if (!inb(x + dx, y + dy)) continue;
      const k = idx(x + dx, y + dy);
      if (owner[k] || aiOf[k]) paintTerr(k);
    }
  }
  scanNationTiles(); buildFronts(); recomputeNations();
  game.landDirty = game.bldDirty = true;
  return freed.length;
}
// An eliminated empire's land goes back to being free land, and everything on it is gone: its buildings, its
// rail lines and sea lanes, its vehicles on the road and at sea, its soldiers on the march, its rockets and its
// space stations. (Shots already in the air still land.) Its truces end by themselves (see stepTruces).
function eliminate(n, p, quiet = false) {
  const mine = n ? i => aiOf[i] === n.id + 1 : i => owner[i] === p + 1;
  const tiles = [];
  let sx = 0, sy = 0;
  for (let i = 0; i < N; i++) if (mine(i)) { tiles.push(i); sx += i % W; sy += (i / W) | 0; }
  const at = tiles.length ? [sx / tiles.length + 0.5, sy / tiles.length + 0.5] : n ? [n.lx, n.ly] : null;
  leaveRuins(tiles);                               // its cities stay as ruins, holding its goods, for whoever claims them
  for (const i of tiles) {                         // (the land first: a station that goes after it lays no road home)
    if (owner[i]) { owner[i] = 0; countryOf[i] = -1; game.ownedCount--; }
    aiOf[i] = 0;
  }
  for (const i of tiles) if (building[i] && building[i] !== BLD_CODE.ruin) removeBuilding(i);
  if (n) {
    n.alive = false; n.people = 0; n.cap = 0; n.tiles = 0; n.iron = 0;
    for (const r of game.raids) if (r.n === n.id) r.done = true;
  } else {
    const theirs = id => { const c = game.countries[id]; return !!c && c.player === p; };
    for (const e of game.expeditions) if ((e.player ?? 0) === p) { e.done = true; if (game.driving === e) game.driving = null; }
    for (const w of game.pushes) if (theirs(w.country)) { w.budget = 0; w.done = true; }
    for (const f of game.flights) if ((f.player ?? 0) === p) { f.done = true; if (game.flying === f) game.flying = null; }
    game.orbitals = game.orbitals.filter(st => stationPlayer(st) !== p);
    game.supplyRuns = game.supplyRuns.filter(r => stationByN(r.st));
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
  if (!quiet && (n || p !== ME)) asPlayer(SYS, () => toast(`${Cap(name)} ${n ? 'has been wiped out: its people are gone, and its' : 'was eliminated: their'} land is free for the taking${tiles.some(i => building[i] === BLD_CODE.ruin) ? `. ${n ? 'Its' : 'Their'} ruins hold what ${n ? 'it' : 'they'} had stored: take one and it's your city` : ''}`, { good: true, at }));
  recomputeNetwork();                              // the player's countries have no land left: they're gone (and if it's you, you're out)
  game.landDirty = game.bldDirty = true;
}

// ---------- AI nations, v2: they claim land, found settlements, arm themselves and guard their borders ----------
const freeLand = i => isLand(i) && !owner[i] && !aiOf[i];
// each nation's front: the free land touching its border (entries are re-checked when used, so stale ones are harmless)
function buildFronts() {
  for (const n of game.nations) { n.front = new Set(); n.warFront = new Set(); n.nFront = new Set(); }   // nFront: other nations' tiles touching it   // warFront: your tiles touching its border
  for (let i = 0; i < N; i++) {
    if (!aiOf[i]) continue;
    const x = i % W, y = (i / W) | 0, f = game.nations[aiOf[i] - 1].front;
    for (const [dx, dy] of DIRS4) {
      if (!inb(x + dx, y + dy)) continue;
      const nb = idx(x + dx, y + dy);
      if (freeLand(nb)) f.add(nb); else if (owner[nb]) game.nations[aiOf[i] - 1].warFront.add(nb);
      else if (aiOf[nb] && aiOf[nb] !== aiOf[i]) game.nations[aiOf[i] - 1].nFront.add(nb);   // another nation's land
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
    if (aiOf[nb]) { paintTerr(nb); if (aiOf[nb] !== n.id + 1) { nFrontOf(n).add(nb); nFrontOf(game.nations[aiOf[nb] - 1]).add(i); } }
    else if (freeLand(nb)) n.front.add(nb); else if (owner[nb]) n.warFront.add(nb);
  }
  game.landDirty = true;
}
// a player loses a tile to another player's push: off its country's books (claim() then gives it to the winner,
// with whatever is built on it). A tile that held two parts of the country together makes it recount.
let lostAlertAt = -1e9;
let quietTake = false;                             // settlers landing on enemy land: taken without a fight (no war, no alert)
function playerLose(i, toNation = false) {
  const x = i % W, y = (i / W) | 0, c = countryAt(i), who = owner[i];
  loseSettlement(i);                               // a city taken: its people are gone, and the winner's move in
  if (building[i]) {                               // the winner keeps the building, but not the loser's supply lines from it
    game.links = game.links.filter(L => L.a !== i && L.b !== i);
    game.routes = game.routes.filter(r => r.home !== i);
    if (building[i] === BLD_CODE.pad) buildingAt(i).supply = null;
  }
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
  if (!c || !c.tiles || parts > 1 || bridgeEnd[i]) game.netDirty = true;   // (a bridge's end: what it joined may part)
  owner[i] = 0; countryOf[i] = -1; game.ownedCount--;
  if (game.started && !toNation && !quietTake && who - 1 === ME && performance.now() - lostAlertAt > 20000) {   // (this screen only, and not every tile)
    lostAlertAt = performance.now();
    asPlayer(SYS, () => toast(`Another player is pushing into ${c ? c.short : 'your land'}! Push back, or shell them.`, { alert: true, at: [x + 0.5, y + 0.5] }));
  }
  game.landDirty = game.bldDirty = true;
}
// a nation takes one of your tiles: the land, and anything built on it, is now theirs
function aiTake(n, i) {
  const x = i % W, y = (i / W) | 0;
  playerLose(i, true);                             // off your books (a captured settlement's people are theirs now)
  aiOf[i] = n.id + 1; n.tiles++; n.sx += x; n.sy += y;
  n.warFront.delete(i);
  paintTerr(i);
  for (const [dx, dy] of DIRS4) {
    if (!inb(x + dx, y + dy)) continue;
    const nb = idx(x + dx, y + dy);
    if (owner[nb]) { paintTerr(nb); n.warFront.add(nb); frontier.add(i); }   // still next to your land: you can push back in
    else if (aiOf[nb]) { paintTerr(nb); if (aiOf[nb] !== n.id + 1) { nFrontOf(n).add(nb); nFrontOf(game.nations[aiOf[nb] - 1]).add(i); } }
    else if (freeLand(nb)) n.front.add(nb);
  }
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
// ---------- a nation's wars: one per player (n.war[pid]), each with its own memory (n.ws[pid]) ----------
// n.hostile stays as "at war with anyone" (the desync check and the bots read it).
function setWar(n, pid, on) {
  const w = n.war || (n.war = {});
  if (on) w[pid] = 1; else delete w[pid];
  if (n.warn && n.warn.p === pid) n.warn = null;   // (a warning turns into war, or is called off by a truce)
  n.hostile = Object.keys(w).length > 0;
}
// (a war's key: a player's id, or 'n' + the index of another nation; sideKey makes it a side, as truces name them)
const sideKey = k => typeof k === 'string' ? k : 'p' + k;
const atWar = (n, k) => !!(n && n.war && n.war[k]) && !inTruce('n' + n.id, sideKey(k));
// what a nation remembers of its war with player pid, fading by CFG.ai.memDecay every think:
// pain = what it lost (tiles, defenders, shell hits), took = your tiles it took, lost = its tiles you took
function warStat(n, pid) {
  const W = n.ws || (n.ws = {});
  return W[pid] || (W[pid] = { pain: 0, took: 0, lost: 0 });
}
// nation n goes to war with player pid now (attacked: no warning), and says so
// (or with another nation, k = 'n' + its index: then both are at war with each other, and everyone hears of it)
function nationWar(n, k, why) {
  const nat = typeof k === 'string', m = nat ? game.nations[+k.slice(1)] : null;
  if (!n.alive || (nat ? !m || !m.alive || m === n : !(k >= 0 && k < SYS)) || n.war && n.war[k] || inTruce('n' + n.id, sideKey(k))) return;
  setWar(n, k, true);
  if (nat) {
    setWar(m, 'n' + n.id, true);
    aiNote(`⚔ ${Cap(n.full)} has gone to war with ${m.full}${why ? ': ' + why : ''}`, [n.lx, n.ly], true);
  } else {
    tell(k, `${Cap(n.full)} is at war with you${why ? ': ' + why : ''}`, { alert: true, at: [n.lx, n.ly] });
    aiNote(`⚔ ${Cap(n.full)} is at war with ${playerName(k)}${why ? ': ' + why : ''}`, [n.lx, n.ly]);
  }
}
// attacking a nation (taking its land, shelling it) puts it at war with you: from then on its weapons fire at you too.
// `pain`: how much the attack hurt it (it makes the nation keener on a truce: see nationAnswer)
function provoke(n, pid = PID, pain = 0) {
  if (!n || !n.alive || !(pid >= 0 && pid < SYS)) return;
  (n.hitBy || (n.hitBy = {}))[pid] = game.time;    // who attacked it, and when
  if (pain) warStat(n, pid).pain += pain;
  nationWar(n, pid, 'you attacked it');
}
// ---------- truces ----------
// Two sides at truce can't attack each other: no troops into the other's land, no mortars, missiles or nukes,
// and turrets hold fire. A side is a player ('p' + id) or an AI nation ('n' + index). A truce lasts until one side
// breaks it, which everybody hears about. A nation decides an offer by a fixed rule (no dice), so every screen agrees.
// A nation would rather have peace, and a hard war makes it keener (see nationAnswer). `trustSec`: it won't deal with
// a player who broke a truce with it that recently; `nukeSec`: nor just after their nuclear bomb. At war it holds out only
// while it is winning (`winRatio` times stronger and taking more of your land than it loses) or breaking into your city.
// A war is hard for it once its pain (warStat) reaches `hardShare` of its land plus people (at least `hardMin`).
CFG.truce = { fear: 1.25, crush: 3, perTile: 2, perArm: 300, answerSec: 20, coolSec: 60,
              trustSec: 300, nukeSec: 120, winRatio: 2, hardShare: 0.03, hardMin: 15, nationSec: 600 };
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
// (or to another nation's, pid = 'n' + its index: the same rule)
function nationAnswer(n, pid) {
  const T = CFG.truce, N = Cap(n.full), ago = k => game.time - ((n[k] || {})[pid] ?? -1e9);
  const nat = typeof pid === 'string', Y = nat ? sideName(pid) : 'you', Ys = nat ? sideName(pid) + "'s" : 'your';
  if (ago('brokeAt') < T.trustSec) return [false, `${N} doesn't trust you: you broke a truce with it ${secs(ago('brokeAt'))} ago`];
  if (ago('nukedAt') < T.nukeSec) return [false, `${N} won't talk peace so soon after your nuclear bomb`];
  const r = strengthOf(sideKey(pid)) / Math.max(1, strengthOf('n' + n.id));
  if (!atWar(n, pid)) {
    if (r >= T.fear) return [true, `${N} fears ${Ys} strength and accepts a truce`];
    // nations would much rather have peace: only one far stronger than you (crush times) turns you down
    if (r <= 1 / T.crush) return [false, `${N} is far stronger than ${Y}, and refuses a truce`];
    return [true, `${N} would rather keep the peace, and accepts a truce`];
  }
  // at war: it wants out of a hard war, and holds out only while it's winning
  const s = warStat(n, pid);
  if (s.pain >= Math.max(T.hardMin, T.hardShare * (n.tiles + n.people))) return [true, `${N} has lost enough in this war, and accepts a truce`];
  if (game.raids.some(w => w.n === n.id && w.p === pid && !w.done && game.time - (w.fightAt ?? -99) < 3))
    return [false, `${N} is breaking into ${Ys} city and won't stop now`];
  if (r <= 1 / T.winRatio && s.took > s.lost + 3) return [false, `${N} is winning this war, and refuses a truce${nat ? '' : '. Try again when the fight turns.'}`];
  if (r >= T.fear) return [true, `${N} fears ${Ys} strength and accepts a truce`];
  return [true, `${N} is tired of the war, and accepts a truce`];
}
function makeTruce(a, b) {
  if (inTruce(a, b)) return;
  game.truces.push(tkey(a, b));
  delete game.truceBroken[tkey(a, b)]; delete game.pwar[tkey(a, b)];
  for (const [x, y] of [[a, b], [b, a]])           // a nation's war with that player is over (it won't pick it up again by itself after)
    if (x[0] === 'n') { const n = game.nations[+x.slice(1)], k = y[0] === 'p' ? +y.slice(1) : y; if (n) { setWar(n, k, false); if (n.ws) delete n.ws[k]; if (n.want && n.want.k === k) n.want = null; } }
  if (a[0] === 'n' && b[0] === 'n') game.truceCool['end:' + tkey(a, b)] = game.time + CFG.truce.nationSec;
  aiNote(`Truce: ${sideName(a)} and ${sideName(b)}`, null);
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
  else {                                           // a nation you betray remembers it, and goes to war with you
    const n = game.nations[+to.slice(1)];
    if (n) { (n.brokeAt || (n.brokeAt = {}))[PID] = game.time; nationWar(n, PID, 'you broke your truce'); }
  }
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
  // a truce between two nations runs out after `nationSec` (one with a player holds until someone breaks it)
  for (const k of game.truces) {
    const until = game.truceCool['end:' + k];
    if (until == null || until > game.time) continue;
    game.truces = game.truces.filter(q => q !== k); delete game.truceCool['end:' + k];
    const [a, b] = k.split('|');
    aiNote(`The truce between ${sideName(a)} and ${sideName(b)} has run out`, null);
    break;                                         // (one a step: the list just changed)
  }
}
function aiThink(n) {
  if (!n.alive || !n.tiles) return;
  for (const k in n.ws || {}) { const s = n.ws[k]; s.pain *= CFG.ai.memDecay; s.took *= CFG.ai.memDecay; s.lost *= CFG.ai.memDecay; }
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
  // 4) war, with one neighbour at a time: a player, or another nation. It needs a reason: it's boxed in, it has no
  // iron and the neighbour holds some near the border, or it's much stronger. The neighbour gets a warning first, and
  // war comes `warnSec` later. (Attacking it is war at once: see provoke.)
  const borders = bordersOf(n), me = 'n' + n.id;
  if (n.warn) {
    const k = n.warn.p, s = sideKey(k);
    if (!borders.has(k) || inTruce(me, s) || atWar(n, k) || !sideAlive(s)) n.warn = null;   // gone, or a truce: called off
    else if (game.time >= n.warn.at + A.warnSec) {
      if (n.warn.why === 'iron') n.want = { k, i: n.warn.dep };   // (its waves head for that iron)
      nationWar(n, k, warWhy(n.warn.why, k));
    }
  } else {
    const boxed = (n.stuck || 0) >= A.boxedThinks, hasFe = hasIron(n), myS = strengthOf(me);
    let pick = null;
    for (const k of borders.keys()) {
      if (atWar(n, k)) continue;
      const nat = typeof k === 'string', r = myS / Math.max(1, strengthOf(sideKey(k)));
      let why = null, dep = -1;
      if (boxed && r >= (nat ? A.boxedRatio : 0)) why = 'boxed';
      else if (!hasFe && r >= 1 && simRand() < A.ironGreed && (dep = ironNear(n, k)) >= 0) why = 'iron';
      else if (r >= A.bullyRatio && simRand() < A.aggression) why = 'weak';
      if (why && (!pick || r > pick.r)) pick = { k, why, r, dep };
    }
    if (pick) {
      const { k, why } = pick;
      n.warn = { p: k, at: game.time, why, dep: pick.dep };
      if (typeof k === 'number') tell(k, `${Cap(n.full)} is massing troops on your border${why === 'boxed' ? ': it has no room left to grow' : why === 'iron' ? ': it wants your iron' : ''}. Offer it a truce, or get ready.`, { alert: true, at: [n.lx, n.ly] });
      aiNote(`${Cap(n.full)} is massing troops on the border of ${sideName(sideKey(k), playerName(k))} (${warWhy(why, 'n')})`, [n.lx, n.ly]);
    }
  }
  // at war with another nation: the side that's hurting asks for a truce now and then, and the other decides by the
  // same rule it uses for a player's offer (see nationAnswer)
  for (const k in n.war || {}) {
    if (k[0] !== 'n') continue;
    const m = game.nations[+k.slice(1)];
    if (!m || !m.alive) { setWar(n, k, false); continue; }
    if (!atWar(n, k)) continue;
    const T = CFG.truce, s = warStat(n, k), ck = me + '>' + k;
    if ((game.truceCool[ck] || 0) > game.time) continue;
    if (s.pain < Math.max(T.hardMin, T.hardShare * (n.tiles + n.people)) && s.lost <= s.took + 3) continue;
    game.truceCool[ck] = game.time + T.coolSec;
    const [yes, why] = nationAnswer(m, me);
    if (yes) makeTruce(me, k);
    else aiNote(`${Cap(n.full)} asks for a truce, but ${why.replace(Cap(m.full), m.full)}`, [m.lx, m.ly]);
  }
  // at war: send a wave of soldiers into the land of someone it's at war with (see raidTarget)
  if (n.people >= n.cap * A.attackAt && game.time - (n.lastRaid ?? -99) >= A.raidEvery && !game.raids.some(r => r.n === n.id)) {
    const foes = [...borders.keys()].filter(k => atWar(n, k));
    if (foes.length) {
      const k = foes[(simRand() * foes.length) | 0], budget = n.people * A.raidShare, t = raidTarget(n, k, budget);
      if (t) {
        n.people -= budget; n.lastRaid = game.time;
        game.raids.push({ n: n.id, p: k, budget, start: budget, work: 0, tx: t.x, ty: t.y, city: t.city, lx: null, ly: null });
        if (typeof k === 'number') tell(k, t.city >= 0 ? `${Cap(n.full)} is marching on your city with ${Math.round(budget)} soldiers! Push back, or shell them.`
          : `${Cap(n.full)} is attacking your border with ${Math.round(budget)} soldiers! Push back to retake your land.`, { alert: true, at: [t.x, t.y] });
        aiNote(`${Cap(n.full)} sends ${Math.round(budget)} soldiers ${t.city >= 0 ? 'against a city of' : t.iron ? 'for the iron of' : 'into the land of'} ${sideName(sideKey(k), playerName(k))}`, [t.x, t.y]);
      }
    }
  }
}
// the reason a nation gives for its war (k: who it's against; 'n' for a nation, a player id for you)
const warWhy = (why, k) => why === 'boxed' ? (typeof k === 'number' ? 'it needs your land' : 'it needs land')
  : why === 'iron' ? (typeof k === 'number' ? 'it wants your iron' : 'it wants iron') : (typeof k === 'number' ? 'it thinks you are weak' : 'it thinks its neighbour is weak');
// does this nation hold any iron?
const hasIron = n => deposits.some(d => d.type === 'iron' && d.tiles.some(t => aiOf[t] === n.id + 1));
// tiles of side k's land (a player id, or 'n' + a nation's index)
const foeTile = k => typeof k === 'string' ? (i => aiOf[i] === +k.slice(1) + 1) : (i => owner[i] === k + 1);
// this nation's border with other nations: their tiles touching it (stale entries are dropped as it looks)
const nFrontOf = n => n.nFront || (n.nFront = new Set());
// a tile of an iron deposit that side k holds within `ironReach` tiles of this nation's border with it (or -1)
function ironNear(n, k) {
  const A = CFG.ai, isFoe = foeTile(k), contact = contactWith(n, k);
  if (!contact.length) return -1;
  for (const d of deposits) {
    if (d.type !== 'iron') continue;
    const t = d.tiles.find(isFoe);
    if (t === undefined) continue;
    const tx = t % W, ty = (t / W) | 0;
    for (const f of contact) if ((f % W - tx) ** 2 + (((f / W) | 0) - ty) ** 2 <= A.ironReach * A.ironReach) return t;
  }
  return -1;
}
// side k's tiles touching this nation's land
function contactWith(n, k) {
  const me = n.id + 1, isFoe = foeTile(k), out = [];
  for (const f of typeof k === 'string' ? nFrontOf(n) : n.warFront) {
    if (!isFoe(f)) continue;
    const x = f % W, y = (f / W) | 0;
    for (const [dx, dy] of DIRS4) if (inb(x + dx, y + dy) && aiOf[idx(x + dx, y + dy)] === me) { out.push(f); break; }
  }
  return out;
}
// who this nation's land touches right now (not those at truce with it): player id, or 'n' + a nation's index ->
// tiles touching. (drops stale entries from its fronts as it looks)
function bordersOf(n) {
  const out = new Map(), me = n.id + 1, nf = nFrontOf(n);
  const touches = f => { const x = f % W, y = (f / W) | 0; for (const [dx, dy] of DIRS4) if (inb(x + dx, y + dy) && aiOf[idx(x + dx, y + dy)] === me) return true; return false; };
  for (const f of n.warFront) {
    if (!owner[f] || !touches(f)) { n.warFront.delete(f); continue; }
    const p = owner[f] - 1;
    if (!truceNP(n.id, p)) out.set(p, (out.get(p) || 0) + 1);
  }
  for (const f of nf) {
    if (!aiOf[f] || aiOf[f] === me || !touches(f)) { nf.delete(f); continue; }
    const k = 'n' + (aiOf[f] - 1);
    if (!inTruce('n' + n.id, k) && game.nations[aiOf[f] - 1].alive) out.set(k, (out.get(k) || 0) + 1);
  }
  return out;
}
// where a wave against side k aims, like a player picking a stretch of the front: a point a few tiles into k's land,
// straight on from a stretch of border picked at random; or the iron it went to war for. Only a city of k's close to
// the border (siegeDist tiles, or siegeFar if the nation is siegeRatio times stronger) is marched on directly.
// { x, y, city: its tile or -1, iron } or null.
function raidTarget(n, k, budget) {
  const A = CFG.ai, contact = contactWith(n, k), isFoe = foeTile(k);
  if (!contact.length) return null;
  const reach = strengthOf('n' + n.id) >= A.siegeRatio * strengthOf(sideKey(k)) ? A.siegeFar : A.siegeDist;
  let city = -1, cd = reach * reach;
  for (const b of game.buildings) {
    if (b.type !== 'settlement' || !isFoe(b.i) || (b.pop || 0) < 0.5) continue;
    const bx = b.i % W, by = (b.i / W) | 0;
    for (const f of contact) { const d = (f % W - bx) ** 2 + (((f / W) | 0) - by) ** 2; if (d < cd) { cd = d; city = b.i; } }
  }
  if (city >= 0) return { x: city % W + 0.5, y: ((city / W) | 0) + 0.5, city };
  if (n.want && n.want.k === k && isFoe(n.want.i)) return { x: n.want.i % W + 0.5, y: ((n.want.i / W) | 0) + 0.5, city: -1, iron: true };
  const f = contact[(simRand() * contact.length) | 0], fx = f % W + 0.5, fy = ((f / W) | 0) + 0.5;
  const dx = fx - n.lx, dy = fy - n.ly, d = Math.sqrt(dx * dx + dy * dy) || 1, go = 6 + Math.sqrt(budget);
  return { x: fx + dx / d * go, y: fy + dy / d * go, city: -1 };
}
// one wave of a nation's soldiers against side r.p, by the same rules as your own pushes (stepPush): the front is
// k's tiles on its border within a band of the one closest to the target, taken a few at a time, preferring tiles its
// land already hugs, so the border moves forward as a wide, ragged front. Cities' people fight it one for one.
// What's left over goes home.
function stepRaid(r, dt) {
  const n = game.nations[r.n], A = CFG.ai;
  if (!n.alive) { r.done = true; return; }
  if (r.p == null || !atWar(n, r.p)) { r.done = true; n.people += Math.max(0, r.budget); return; }   // (a truce since: they go home)
  r.work += CFG.pushWorkPerSec(r.budget) * A.raidSpeed * dt;
  if (r.work < 1) return;
  const nat = typeof r.p === 'string', foeN = nat ? game.nations[+r.p.slice(1)] : null, isFoe = foeTile(r.p);
  const me = n.id + 1, mine = [], src = nat ? nFrontOf(n) : n.warFront;
  let minD = Infinity;
  for (const f of src) {
    if (!isFoe(f)) continue;
    const x = f % W, y = (f / W) | 0;
    let on = 0;
    for (const [dx, dy] of DIRS4) if (inb(x + dx, y + dy) && aiOf[idx(x + dx, y + dy)] === me) on++;
    if (!on) continue;
    const ex = x + 0.5 - r.tx, ey = y + 0.5 - r.ty, d = Math.sqrt(ex * ex + ey * ey);
    mine.push({ f, d, on });
    if (d < minD) minD = d;
  }
  const band = 4 + Math.sqrt(r.start || r.budget) * 1.3, cands = [];
  for (const m of mine) if (m.d <= minD + band) cands.push({ f: m.f, cost: tileCost(m.f), s: (m.d - minD) / band * 1.2 - m.on * 0.45 + simRand() });
  cands.sort((a, b) => a.s - b.s);
  if (r.lx == null && cands.length) { r.lx = cands[0].f % W + 0.5; r.ly = ((cands[0].f / W) | 0) + 0.5; }
  let cheapest = Infinity, guarded = 0;
  for (const c of cands) if (c.cost < cheapest) cheapest = c.cost;
  const cities = allCities(), fought = new Set(), atk = -(n.id + 1), guns = turretsNow(), key = 'n' + n.id;
  r.hit = [];                                      // the front this step: what turrets in reach shoot at
  logFront(r, true);                               // (screen only: the glow along the land it takes)
  for (const c of cands) {
    const g = guardAt(c.f, atk, cities);           // a city's people defend the land in its zone, one for one
    if (g) {
      guarded++;
      if (fought.has(g)) continue;
      fought.add(g);
      const fell = fightCity(g, Math.min(r.budget, r.work), r.p === ME);
      r.work -= fell; r.budget -= fell; r.hit.push(c.f); r.fightAt = game.time;
      if (foeN && foeN.alive) warStat(foeN, key).pain += fell;
      r.lx = c.f % W + 0.5; r.ly = ((c.f / W) | 0) + 0.5;
      if (r.work < 1 || r.budget < 0.5) break;
      continue;
    }
    if (c.cost > r.budget) continue;
    const work = c.cost / CFG.tileCost.grass * (guns.length && underGuns(c.f, guns) ? CFG.turret.slow : 1);
    if (work > r.work) break;
    r.work -= work; r.budget -= c.cost; r.hit.push(c.f);
    if (nat) { aiCapture(n, c.f); if (foeN.alive) { const s = warStat(foeN, key); s.lost++; s.pain++; } }
    else aiTake(n, c.f);
    warStat(n, r.p).took++;
    r.lx = c.f % W + 0.5; r.ly = ((c.f / W) | 0) + 0.5;
    if (r.work < 1) break;
  }
  if (!cands.length || r.budget < 0.5 || (!guarded && r.budget < cheapest)) { r.done = true; n.people += Math.max(0, r.budget); }   // nowhere left to go, or too few to take a tile
}
// their weapons hold fire at peace, as yours do. At war they fire only at those they're at war with (players or other
// nations), and pick like a player would: the nearest in range of the most pressing kind. First weapons that can hit
// them, and the defenses in front of their own wave; then players' trucks and boats; other defenses; the city their
// wave is marching on; other cities (shells only thin a city's people down to its floor); and, missiles only, the
// rest of the buildings. They pay for every shot in iron, as you do.
function aiFire() {
  const A = CFG.ai;
  let others = null;
  for (const b of game.buildings) {
    const k = aiOf[b.i], def = CFG.buildings[b.type];
    // nations stock only iron and run only the weapons in reloadMult: a captured nuclear silo stays silent
    if (!k || !A.reloadMult[def.weapon] || (b.ready || 0) > game.time) continue;
    const n = game.nations[k - 1], Wp = CFG.weapons[def.weapon];
    if (!n.alive || !n.hostile) continue;          // at peace with everyone: it holds fire
    if ((n.iron || 0) < (shotCost(Wp, b.i).iron || 0)) continue;    // can't afford the shot: same price as yours
    const bx = b.i % W + 0.5, by = ((b.i / W) | 0) + 0.5, side = 'n' + n.id, shell = def.weapon === 'shell';
    const raid = game.raids.find(r => r.n === n.id && !r.done);
    let tgt = null, best = Infinity;
    // the best target in range whose blast reaches no one the nation has a truce with
    const consider = (x, y, tier) => {
      const d = Math.hypot(x - bx, y - by);
      if (d >= Wp.range) return;
      const s = tier * 1000 + d;
      if (s >= best || truceInBlast(x, y, def.weapon, side)) return;
      best = s; tgt = [x, y];
    };
    for (const e of game.expeditions) if (!e.done && atWar(n, e.player ?? 0)) consider(e.x, e.y, 1);
    others = others || game.buildings.filter(q => owner[q.i] || aiOf[q.i]);
    for (const q of others) {
      if (aiOf[q.i] === k) continue;
      const p = owner[q.i] ? owner[q.i] - 1 : 'n' + (aiOf[q.i] - 1), qd = CFG.buildings[q.type];
      if (!atWar(n, p)) continue;
      const [x, y] = tileCenter(q.i);
      let tier;
      if (qd.weapon) tier = 0;
      else if (qd.defense || qd.gun) tier = raid && raid.p === p && raid.lx != null && Math.hypot(x - raid.lx, y - raid.ly) < 15 ? 0 : 2;
      else if (q.type === 'settlement') { tier = raid && raid.p === p && raid.city === q.i ? 3 : 4; }
      else if (shell) continue;
      else tier = 5;
      consider(x, y, tier);
    }
    if (!tgt) continue;
    launchShot(b, tgt[0], tgt[1], def.weapon, n);
    n.iron -= shotCost(Wp, b.i).iron || 0;
    b.rd = Wp.reload * A.reloadMult[def.weapon]; b.ready = game.time + b.rd;
  }
}
// a nation takes another nation's tile (with anything built on it; a city's people there are gone)
function aiCapture(n, i) {
  const x = i % W, y = (i / W) | 0, from = game.nations[aiOf[i] - 1];
  from.tiles--; from.sx -= x; from.sy -= y;
  if (from.tiles) { from.lx = from.sx / from.tiles + 0.5; from.ly = from.sy / from.tiles + 0.5; }
  loseSettlement(i);
  aiOf[i] = n.id + 1; n.tiles++; n.sx += x; n.sy += y;
  nFrontOf(n).delete(i);
  paintTerr(i);
  for (const [dx, dy] of DIRS4) {
    if (!inb(x + dx, y + dy)) continue;
    const nb = idx(x + dx, y + dy);
    if (aiOf[nb]) { paintTerr(nb); if (aiOf[nb] !== n.id + 1) { nFrontOf(n).add(nb); nFrontOf(game.nations[aiOf[nb] - 1]).add(i); } }
    else if (owner[nb]) { paintTerr(nb); n.warFront.add(nb); }
    else if (freeLand(nb)) n.front.add(nb);
  }
  game.landDirty = game.bldDirty = true;
}
// ---------- what the nations do, for watching (the AI test world, ?arena): screen-only, never part of the world ----------
const aiFeed = [];
function aiNote(text, at, loud = false) {
  aiFeed.push({ t: game.time, text, at });
  if (aiFeed.length > 500) aiFeed.splice(0, 100);
  if (loud && !ARENA) asPlayer(SYS, () => toast(text, { at }));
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
      const x0 = Math.min(pos[k][0], pos[j][0]), x1 = Math.max(pos[k][0], pos[j][0]);   // (every bend lies in the box between the towns)
      const y0 = Math.min(pos[k][1], pos[j][1]), y1 = Math.max(pos[k][1], pos[j][1]);
      roads.push({ pts, at, x0, x1, y0, y1, len: at[at.length - 1], mine: pos[k][2] > 0, ph: hash2(b.i % 9973, S[j].i % 9973, 81), moon: onMoon(b.i) });
    }
  });
  roadsDirty = false; roadsAt = game.time;
}
// whether a tile box { x0, y0, x1, y1 } overlaps any of the tile ranges on screen (viewRanges), with `pad` tiles to spare
const inView = (box, ranges, pad = 0) => ranges.some(v => box.x1 >= v.x0 - pad && box.x0 <= v.x1 + pad && box.y1 >= v.y0 - pad && box.y0 <= v.y1 + pad);
function drawRoads(z, ranges = viewRanges()) {
  if (roadsDirty && Math.abs(game.time - roadsAt) > 1) buildRoads();   // at most once a second, however fast the border moves
  if (z < 1) return;
  const visible = roads.filter(r => inView(r, ranges, 3));   // (only the roads on screen, and the trucks on them)
  const w = Math.max(1.3, z * 0.22);
  ctx.lineCap = 'square'; ctx.lineJoin = 'miter';
  for (const pass of [0, 1]) {                    // a dark edge first, then the pale road on top
    ctx.beginPath();
    for (const r of visible) if (!r.moon) r.pts.forEach((q, k) => { const [sx, sy] = toScreen(q[0] + 0.5, q[1] + 0.5); k ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
    ctx.strokeStyle = pass ? 'rgba(216,200,160,0.92)' : 'rgba(50,42,30,0.55)'; ctx.lineWidth = pass ? w : w + 1.6; ctx.stroke();
  }
  drawMoonTracks(z, visible);
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  if (z < 1.8) return;
  const dt = clamp(game.time - MOON_DUST.t, 0, 0.1); MOON_DUST.t = game.time;
  const dusty = z >= 5;
  drawMoonDust(z, dt, dusty);
  for (const r of visible) {                        // trucks shuttling back and forth, turning at the corners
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
function drawMoonTracks(z, visible = roads) {
  const moon = visible.filter(r => r.moon);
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

// ---------- rockets: each launch pad assembles one from iron, then fuels it ----------
const rocketState = b => !b.rocket ? 'none' : b.rocket.iron < CFG.rocket.iron ? 'building' : b.rocket.fuel < CFG.rocket.tank - 0.01 ? 'fuelling' : 'ready';
function stepRockets(c, dt) {
  const R = CFG.rocket;
  let ironUse = 0;
  const ready = b => floatText(b.i % W + 0.5, ((b.i / W) | 0) - 1.5, b.supply || ferrying(b) ? 'Supply rocket ready' : 'Rocket ready', '#f2c14e');
  for (const b of c.pw.padList) {
    b.useIron = 0; b.useFuel = 0;                  // what it's taking right now, for its card
    if (b.supply && !canSupplyStation(stationByN(b.supply), c)) b.supply = null;   // a captured pad, or a station that's gone
    if (b.paused) continue;
    if (!b.rocket) {                               // no rocket: build one at once, as soon as the country can pay for it
      if (c.res.iron - R.iron < R.ironReserve) continue;
      c.res.iron -= R.iron; ironUse += R.iron;
      b.rocket = { iron: R.iron, fuel: 0 };
      floatText(b.i % W + 0.5, ((b.i / W) | 0) - 1.5, `Rocket built: -${R.iron} iron`, '#f2c14e');
    }
    if (b.rocket.iron < R.iron) b.rocket.iron = R.iron;   // a half-built rocket from an older save: finish it
  }
  // fuel: the ice drills on each pipe network pump into the rockets filling on that network's pads, as fast as their
  // power lets them: more drills, faster fuelling. Pads filling at once share it evenly (a pad that's nearly full
  // passes what it can't take on to the others). No rocket to fill on the network: its drills wait.
  if (pipesDirty) buildPipes();
  for (const net of pipeNets) {
    if (net.c !== c) continue;
    const pump = net.drills.length * CFG.buildings.drill.fuel * (c.sat ?? 1) * dt;
    let left = pump, want = net.pads.filter(b => !b.paused && b.rocket && b.rocket.fuel < R.tank);
    while (left > 1e-9 && want.length) {
      const share = left / want.length, still = [];
      for (const b of want) {
        const k = b.rocket, take = Math.min(share, R.tank - k.fuel);
        k.fuel += take; left -= take; b.useFuel += dt > 0 ? take / dt : 0;
        if (k.fuel >= R.tank - 1e-6) { k.fuel = R.tank; ready(b); } else still.push(b);
      }
      want = still;
    }
    net.flow = dt > 0 ? (pump - left) / dt : 0;     // fuel moving in this network's pipes right now (its drills pound)
  }
  for (const b of c.pw.padList) {
    if (!b.paused && b.supply && b.rocket && b.rocket.fuel >= R.tank - 1e-6) {   // supplying a station: up it goes, by itself
      launchSupply(b, c, stationByN(b.supply));
    }
  }
  c.rocketIron = ironUse;                         // (paid in one go, so it isn't a rate for the top bar)
}
// ---------- the fusion warship's look: the Armored hull with the Armoured Ring reactor (see warship-designs) ----------
// Painted each frame into a small low-res canvas (one unit = one of its pixels; the ship is about 101 units from its
// engines to the tip of its laser head) and stamped onto the map scaled up with smoothing off, so it keeps the chunky
// pixel look of the other sprites. paint(o): o.t time, o.aim the laser head's swivel (radians, from straight ahead),
// o.fire, o.heat 0..1 (the reactor's gaps glow hotter), o.thrust 0..1 (main engines), o.turn -1/0/1 (steering jets),
// o.lit (reactor running), o.built 0..1 (on its dock, still going up: the rest shows as a faint outline). Screen only.
const WARSHIP = (() => {
  const O = '#2a1f1a', NOZ = '#8b93a3', CY = '#5adcff', TAU = Math.PI * 2;
  const LW = 124, LH = 64, OX = 62, OY = 32;      // the low-res canvas, and where the ship's middle (the reactor) sits in it
  const GUN = { hull: '#2b2f38', hi: '#3d434f', seam: '#14161b' }, TRIM = '#ff8a2a', EMIT = ['#d8261e', '#ff7a60'];
  const RCS = [[-33, -13, -1], [-33, 13, 1], [28, -11, -1], [28, 11, 1]];   // the four steering jets: x, y, which way they blow
  let cv = null, g = null;
  const st = w => { g.lineWidth = w || 2; g.strokeStyle = O; g.lineJoin = 'round'; g.lineCap = 'round'; };
  const pg = (p, f, noOut) => {
    g.beginPath(); g.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
    g.closePath(); if (!noOut) { st(); g.stroke(); } g.fillStyle = f; g.fill();
  };
  const ln = (x1, y1, x2, y2, c, w) => { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.lineWidth = w || 1.4; g.strokeStyle = c; g.lineCap = 'round'; g.stroke(); };
  const circ = (x, y, r, f, out) => { g.beginPath(); g.arc(x, y, r, 0, TAU); if (out) { st(); g.stroke(); } g.fillStyle = f; g.fill(); };
  const loop = (x, y, r, c, w) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.lineWidth = w; g.strokeStyle = c; g.stroke(); };
  const box = (x, y, w, h, f) => { g.beginPath(); g.rect(x, y, w, h); st(); g.stroke(); g.fillStyle = f; g.fill(); };
  const glow = (x, y, r, c0, c1) => { const gr = g.createRadialGradient(x, y, 0.5, x, y, r); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
  const mirror = p => p.map((v, i) => (i % 2 ? -v : v));
  const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  function flame(x, y, len, t, k, thick) {
    const f = len * (0.8 + 0.25 * Math.sin(t * 28 + k * 2.3) + 0.15 * Math.random());
    g.fillStyle = 'rgba(90,220,255,.35)'; g.beginPath(); g.ellipse(x - f / 2, y, f / 2 + 1, thick + 1, 0, 0, TAU); g.fill();
    g.fillStyle = CY; g.beginPath(); g.ellipse(x - f * 0.4, y, f * 0.4, thick * 0.65, 0, 0, TAU); g.fill();
    g.fillStyle = '#e6fbff'; g.beginPath(); g.ellipse(x - f * 0.18, y, f * 0.2, thick * 0.35, 0, 0, TAU); g.fill();
  }
  function thruster(x, y, t, k, thr) {
    if (thr > 0) flame(x - 5, y, 12 * (0.45 + 0.55 * thr), t, k, 3);
    pg([x, y - 2, x - 5, y - 4, x - 5, y + 4, x, y + 2], NOZ);
  }
  function rcs(x, y, dir, on, t) {
    if (on) {
      const L = 4 + 2 * Math.sin(t * 40) + Math.random();
      g.fillStyle = 'rgba(90,220,255,.45)'; g.beginPath(); g.ellipse(x, y + dir * (2 + L / 2), 1.8, L / 2 + 1, 0, 0, TAU); g.fill();
      g.fillStyle = '#dff9ff'; g.beginPath(); g.ellipse(x, y + dir * (1.5 + L / 3), 0.9, L / 3, 0, 0, TAU); g.fill();
    }
    g.fillStyle = O; g.fillRect(x - 1.6, y - 1.6 + dir * 0.6, 3.2, 3.2); g.fillStyle = '#7f8aa0'; g.fillRect(x - 1, y - 1 + dir * 0.6, 2, 2);
  }
  // the Armoured Ring: thick gunmetal plates with molten orange showing through the gaps, three blades turning round
  // a little sun. Cold (not yet lit) it is dark.
  function reactor(cx, cy, R, t, f, h, lit) {
    circ(cx, cy, R + 0.6, O);
    loop(cx, cy, R - 1.8, lit ? `rgba(255,${(120 + 60 * h) | 0},40,${0.75 + 0.25 * h})` : '#3a2a22', 3.6);
    for (let i = 0; i < 8; i++) {
      const a0 = i * TAU / 8 + 0.09, a1 = (i + 1) * TAU / 8 - 0.09;
      g.beginPath(); g.arc(cx, cy, R, a0, a1); g.arc(cx, cy, R - 3.6, a1, a0, true); g.closePath();
      g.fillStyle = i % 2 ? '#3d434f' : '#343a45'; g.fill();
      const am = (a0 + a1) / 2; circ(cx + Math.cos(am) * (R - 1.8), cy + Math.sin(am) * (R - 1.8), 0.55, '#6b7382');
    }
    circ(cx, cy, R - 3.6, '#120c0a');
    if (lit) glow(cx, cy, R - 3.6, `rgba(255,110,40,${0.5 + 0.4 * h})`, 'rgba(255,60,20,0)');
    const sp = lit ? 0.6 * t * (1 + h * 2) : 0.4;
    for (let i = 0; i < 3; i++) {
      const a = sp + i * TAU / 3;
      pg([cx + Math.cos(a - 0.3) * 3, cy + Math.sin(a - 0.3) * 3, cx + Math.cos(a) * (R - 4.4), cy + Math.sin(a) * (R - 4.4),
        cx + Math.cos(a + 0.3) * 3, cy + Math.sin(a + 0.3) * 3], lit ? '#ff6a2a' : '#4a3a30', true);
    }
    const p = lit ? 1 + 0.15 * Math.sin(t * 9) + (f ? 0.25 : 0) : 0.8;
    circ(cx, cy, 4 * p, lit ? '#ff5a1f' : '#3a302a'); circ(cx, cy, 2 * p, lit ? '#ffe0a0' : '#4a4038');
  }
  // the laser head: a ball joint, an arm, and two prongs round the red emitter. It swivels to aim (a: radians).
  function head(px, py, a, t, fire, s) {
    g.save(); g.translate(px, py); g.rotate(a);
    circ(0, 0, 4.2 * s / 1.8, '#2f3440', true); circ(0, 0, 1.6 * s / 1.8, '#4a5672');
    box(0, -2 * s / 1.8, 7 * s, 4 * s / 1.8, '#2f3440');
    for (const k of [-1, 1]) {
      pg([1 * s, 0, 4.5 * s, 5.2 * s * k, 10.5 * s, 4 * s * k, 11 * s, 2.6 * s * k, 5.5 * s, 3.4 * s * k, 3 * s, 0.8 * s * k], '#2f3440');
      ln(5 * s, 4.4 * s * k, 10 * s, 3.4 * s * k, TRIM, 0.9);
    }
    if (fire) { g.fillStyle = rgba(EMIT[0], 0.45); g.beginPath(); g.arc(7.5 * s, 0, 4 * s, 0, TAU); g.fill(); }
    circ(7.5 * s, 0, 2.1 * s, fire ? EMIT[1] : EMIT[0], true);
    circ(7.1 * s, -0.6 * s, 0.7 * s, '#ffffff');
    if (fire) for (let i = 0; i < 6; i++) {
      const aa = (i - 2.5) * 0.5;
      if (Math.random() < 0.7) ln(7.5 * s + Math.cos(aa) * 3.6 * s, Math.sin(aa) * 3.6 * s, 7.5 * s + Math.cos(aa) * 5.2 * s, Math.sin(aa) * 5.2 * s, EMIT[0], 1.4);
    }
    g.restore();
  }
  function hull(o) {
    const t = o.t || 0, f = !!o.fire, h = o.heat || 0, lit = o.lit !== false, thr = o.thrust || 0;
    thruster(-40, -5, t, 0, thr); thruster(-40, 5, t, 1, thr);
    for (const p of [[-28, -12, -36, -24, -22, -24, -14, -12], [19, -10, 26, -18, 31, -17, 29, -10]]) { pg(p, GUN.hull); pg(mirror(p), GUN.hull); }
    ln(-35, -23, -23, -23, TRIM, 1); ln(-35, 23, -23, 23, TRIM, 1);
    ln(26, -17, 30, -16.4, TRIM, 0.9); ln(26, 17, 30, 16.4, TRIM, 0.9);
    pg([-40, -8, -36, -13, -16, -13, -13, -8, -13, 8, -16, 13, -36, 13, -40, 8], GUN.hull);
    pg([-36, -13, -16, -13, -14, -9, -38, -9], GUN.hi, true);
    ln(-30, -13, -30, 13, GUN.seam, 0.9); ln(-22, -13, -22, 13, GUN.seam, 0.9);
    ln(-36, 4, -18, 4, rgba(TRIM, lit ? 0.6 + 0.3 * Math.sin(t * 5) : 0.25), 1.2);
    ln(-13, 0, -3, 0, O, 3.5); ln(15, 0, 17, 0, O, 3.5);
    reactor(0, 0, 15, t, f, h, lit);
    pg([16, -7, 19, -11, 30, -11, 33, -6, 33, 6, 30, 11, 19, 11, 16, 7], GUN.hull);
    pg([19, -11, 30, -11, 32, -7, 17, -7], GUN.hi, true);
    ln(24, -11, 24, 11, GUN.seam, 0.9);
    circ(28.5, 0, 1.1, rgba(TRIM, lit ? 0.5 + 0.4 * h : 0.2));
    for (const [x, y, dir] of RCS) rcs(x, y, dir, !!o.turn && ((o.turn > 0) === ((x > 0) === (dir < 0))), t);
    head(35, 0, o.aim || 0, t, f, 1.9);
  }
  function paint(o) {
    if (!cv) { cv = document.createElement('canvas'); cv.width = LW; cv.height = LH; g = cv.getContext('2d'); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, LW, LH); g.translate(OX, OY);
    const built = o.built ?? 1;
    if (built >= 1) { hull(o); return cv; }
    const cut = -46 + 104 * built;               // it goes up from the engines forward
    g.save(); g.beginPath(); g.rect(-OX, -OY, cut + OX, LH); g.clip(); hull({ ...o, lit: false, thrust: 0, turn: 0 }); g.restore();
    g.save(); g.globalAlpha = 0.2; g.beginPath(); g.rect(cut, -OY, LW, LH); g.clip(); hull({ ...o, lit: false, thrust: 0, turn: 0 }); g.restore();
    if (o.working) {                               // the welding line, sparking
      g.fillStyle = 'rgba(255,230,170,0.85)'; g.fillRect(cut - 0.5, -15, 1, 30);
      for (let i = 0; i < 5; i++) {
        const y = -14 + Math.random() * 28, a = Math.random() * TAU, l = 1 + Math.random() * 3;
        ln(cut, y, cut + Math.cos(a) * l, y + Math.sin(a) * l, Math.random() < 0.5 ? '#ffd23f' : '#fff4d0', 0.8);
      }
    }
    return cv;
  }
  // put a painted ship on the screen: its middle at (sx, sy), turned to ang, `u` screen pixels a unit
  function stamp(c, sx, sy, ang, u) {
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(ang); ctx.scale(u, u);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(c, -OX, -OY); ctx.restore();
  }
  return { paint, stamp, LEN: 101, PIV: [35, 0], TIP: 35 + 7.5 * 1.9 };
})();
// screen pixels per warship unit at zoom z (the ship is CFG.warship.size tiles long). Zoomed out it never drops under
// 60px, so it stays easy to find over the whole Earth; but further out still, a warship you aren't focused on (flying
// it, or the camera riding it) stops at about the world's own size on screen and then shrinks with the world.
const shipFocused = f => !!f && (f === game.flying || (typeof camRide !== 'undefined' && camRide?.o === f));
const shipUnit = (z, f) => Math.max(z * CFG.warship.size, f && !shipFocused(f) ? Math.min(60, DISK.R * 2 * z * 0.8) : 60) / WARSHIP.LEN;

// A star dock (detail view): a long gunmetal deck with chasing orange lights down both edges, cradle clamps holding
// the warship, and a control tower; the warship lies on it, going up from its engines forward while it's built.
// Under the deck, a bar: the build, then the helium-3 going into its tank.
function drawDocks(z, x0, y0, x1, y1) {
  for (const b of game.buildings) {
    if (b.type !== 'dock') continue;
    const x = b.i % W, y = (b.i / W) | 0;
    if (x < x0 - 8 || x > x1 + 8 || y < y0 - 5 || y > y1 + 5) continue;
    drawDock(b, z);
  }
}
function drawDock(b, z) {
  const S = CFG.warship, [sx, sy] = toScreen(b.i % W + 0.5, ((b.i / W) | 0) + 0.5), t = game.time, k = b.ship, st = shipState(b);
  const u = shipUnit(z), dw = 112 * u, dh = 50 * u, lw = Math.max(1, 1.2 * u);
  const rect = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
  ctx.save(); ctx.translate(sx, sy);
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; rect(-dw / 2 + 4 * u, -dh / 2 + 5 * u, dw, dh, 5 * u); ctx.fill();   // its shadow
  ctx.fillStyle = '#767c87'; ctx.strokeStyle = '#2a2e36'; ctx.lineWidth = lw; rect(-dw / 2, -dh / 2, dw, dh, 5 * u); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#5c626d'; rect(-dw / 2 + 6 * u, -dh / 2 + 8 * u, dw - 12 * u, dh - 16 * u, 3 * u); ctx.fill();   // the bay
  ctx.strokeStyle = '#686e79'; ctx.lineWidth = Math.max(1, 0.8 * u);
  for (let x = -dw / 2 + 14 * u; x < dw / 2 - 8 * u; x += 12 * u) { ctx.beginPath(); ctx.moveTo(x, -dh / 2 + 8 * u); ctx.lineTo(x, dh / 2 - 8 * u); ctx.stroke(); }
  // hazard stripes at both ends of the bay
  ctx.save(); rect(-dw / 2 + 6 * u, -dh / 2 + 8 * u, dw - 12 * u, dh - 16 * u, 3 * u); ctx.clip();
  ctx.fillStyle = 'rgba(255,138,42,0.55)';
  for (const end of [-1, 1]) for (let j = -6; j < 6; j++) {
    const bx = end * (dw / 2 - 9 * u), by = j * 6 * u;
    ctx.beginPath(); ctx.moveTo(bx - 3 * u, by); ctx.lineTo(bx + 3 * u, by + 3 * u); ctx.lineTo(bx + 3 * u, by + 6 * u); ctx.lineTo(bx - 3 * u, by + 3 * u); ctx.fill();
  }
  ctx.restore();
  // chasing orange lights down both long edges (faster while it builds or fuels)
  const n = 14, run = st === 'building' || st === 'fuelling' ? 9 : 3;
  for (let j = 0; j < n; j++) {
    const on = ((j - t * run) % n + n) % n < 2.2, lx = -dw / 2 + (j + 0.5) * dw / n;
    for (const ly of [-dh / 2 + 4 * u, dh / 2 - 4 * u]) {
      ctx.fillStyle = on ? '#ffb347' : 'rgba(255,138,42,0.35)';
      ctx.beginPath(); ctx.arc(lx, ly, (on ? 1.6 : 1.1) * u, 0, Math.PI * 2); ctx.fill();
      if (on) { ctx.fillStyle = 'rgba(255,160,60,0.25)'; ctx.beginPath(); ctx.arc(lx, ly, 3.6 * u, 0, Math.PI * 2); ctx.fill(); }
    }
  }
  // the cradle clamps: out from both long edges to the hull
  ctx.fillStyle = '#4a505c'; ctx.strokeStyle = '#2a2e36'; ctx.lineWidth = lw;
  for (const cx of [-26, 24]) for (const side of [-1, 1]) {
    const y0 = side * (dh / 2 - 7 * u), y1 = side * (cx < 0 ? 13 : 11) * u;
    ctx.beginPath(); ctx.rect(cx * u - 2.5 * u, Math.min(y0, y1), 5 * u, Math.abs(y1 - y0)); ctx.fill(); ctx.stroke();
  }
  // the control tower, at the back corner
  ctx.fillStyle = '#3d434f'; rect(-dw / 2 - 2 * u, -dh / 2 - 9 * u, 16 * u, 14 * u, 2 * u); ctx.fill(); ctx.stroke();
  ctx.fillStyle = `rgba(90,220,255,${0.6 + 0.3 * Math.sin(t * 2)})`; ctx.fillRect(-dw / 2 + 1 * u, -dh / 2 - 6 * u, 10 * u, 3 * u);
  if (k) {                                         // the warship on its cradle
    const img = WARSHIP.paint({ t, built: k.built, working: st === 'building' && !b.paused && !b.stall, lit: k.built >= 1,
      heat: st === 'fuelling' && b.useHe > 0 ? 0.35 : 0.1, aim: k.built >= 1 ? 0.3 * Math.sin(t * 0.45) : 0 });
    ctx.fillStyle = 'rgba(10,12,18,0.4)'; ctx.beginPath(); ctx.ellipse(3 * u, 4 * u, 44 * u, 17 * u, 0, 0, Math.PI * 2); ctx.fill();   // its shadow on the bay
    WARSHIP.stamp(img, 0, 0, 0, u);
  }
  ctx.restore();
  // under the deck: what it's doing
  if (!owner[b.i]) return;
  const by = sy + dh / 2 + 4, w = dw * 0.55, h = Math.max(3, z * 0.16);
  const txt = b.paused ? 'Paused' : st === 'none' ? 'No warship' : st === 'building' ? (b.stall ? `Waiting for ${b.stall === 'power' ? 'power' : b.stall}` : `Building ${Math.floor(k.built * 100)}%`)
    : st === 'fuelling' ? (b.stall === 'helium' ? 'Waiting for helium-3' : b.stall === 'reserve' ? 'Saving helium-3 for power' : `Helium-3 ${Math.floor(k.fuel / S.tank * 100)}%`) : 'Warship ready';
  if (z < CFG.detailZoom) return;                  // (further out, the base's name sits here: the card says what it's doing)
  if (k && st !== 'ready') {
    const f = st === 'building' ? k.built : k.fuel / S.tank;
    ctx.fillStyle = 'rgba(20,26,37,0.85)'; ctx.fillRect(sx - w / 2 - 1, by - 1, w + 2, h + 2);
    ctx.fillStyle = b.paused ? '#8a9198' : st === 'building' ? '#ff8a2a' : '#c9d0e0'; ctx.fillRect(sx - w / 2, by, w * f, h);
  }
  ctx.font = `700 ${Math.round(clamp(z * 0.5, 10, 14))}px 'Segoe UI', Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  const ty = k && st !== 'ready' ? by + h + 3 : by;
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(4,6,12,0.85)'; ctx.strokeText(txt, sx, ty);
  ctx.fillStyle = b.paused || b.stall ? '#e8a77f' : st === 'ready' ? '#ffb347' : '#e8edf2'; ctx.fillText(txt, sx, ty);
}

// ---------- star docks: the warship, built a slice at a time, then fuelled with helium-3 ----------
// b.ship on a dock: { n, built 0..1, fuel (helium-3), hp 0..1 }. Building runs at the country's power (c.sat) and
// takes, each moment, that moment's share of the whole cost; short of any of it, it waits (b.stall says what for).
// Built, it takes helium-3 from the country into its tank. Every screen steps this the same way (lockstep).
const DOCK_SPAN = { w: 5, h: 2 };                 // the open ground a dock needs round it, in tiles (its deck and the ship)
// is tile (x, y) under a star dock's deck (where the warship lies)? Drawing only: rocks aren't drawn there
const underDock = (x, y) => game.buildings.some(b => b.type === 'dock' && Math.abs(b.i % W - x) <= DOCK_SPAN.w && Math.abs(((b.i / W) | 0) - y) <= DOCK_SPAN.h);
const shipState = b => !b.ship ? 'none' : b.ship.built < 1 ? 'building' : b.ship.fuel < CFG.warship.tank - 0.01 ? 'fuelling' : 'ready';
function stepDocks(c, dt) {
  const S = CFG.warship;
  for (const b of c.pw.dockList) {
    const k = b.ship;
    b.stall = null; b.useHe = 0;
    if (!k || b.paused) continue;
    if (k.built < 1) {
      const f = Math.min(1 - k.built, dt / S.build * (c.sat ?? 1));
      if (!(f > 0)) { b.stall = 'power'; continue; }
      const miss = Object.keys(S.cost).find(r => (c.res[r] || 0) < S.cost[r] * f);
      if (miss) { b.stall = miss; continue; }
      const slice = {};
      for (const r in S.cost) { slice[r] = S.cost[r] * f; c.res[r] -= slice[r]; }
      noteSpend(c, slice);
      k.built += f;
      if (k.built >= 1 - 1e-9) {
        k.built = 1;
        floatText(b.i % W + 0.5, ((b.i / W) | 0) - 3, `Warship ${k.n} built`, '#ff8a2a');
        tell(c.player, `Warship ${k.n} is built at ${c.short}'s star dock. It is filling its tank with helium-3.`);
      }
      continue;
    }
    if (k.fuel < S.tank) {                         // on its dock: the tank fills from the country's helium-3
      const keep = heKeep(c), take = Math.min(S.refuel * dt, S.tank - k.fuel, Math.max(0, (c.res.helium || 0) - keep));
      if (take > 0) { k.fuel += take; c.res.helium -= take; b.useHe = dt > 0 ? take / dt : 0; }
      else b.stall = keep > 0 && (c.res.helium || 0) > 0.5 ? 'reserve' : 'helium';
      if (k.fuel >= S.tank - 1e-6) { k.fuel = S.tank; floatText(b.i % W + 0.5, ((b.i / W) | 0) - 3, `Warship ${k.n} fuelled`, '#ff8a2a'); }
    }
  }
}
// the helium-3 a dock must leave for the country's fusion plants
const heKeep = c => CFG.warship.heReserve * ((c.pw && c.pw.fusions) || 0);
// what a dock building a warship wants shipped in: about a minute's worth of what it still needs
function dockNeed(C, r) {
  const S = CFG.warship;
  if (!S.cost[r] || !C.pw || !C.pw.dockList) return 0;
  let n = 0;
  for (const b of C.pw.dockList) if (!b.paused && b.ship && b.ship.built < 1) n += Math.min(S.cost[r] * (1 - b.ship.built), S.cost[r] * 60 / S.build);
  return n;
}
function startShip(b) {
  if (b.ship) return;
  game.shipN = (game.shipN || 0) + 1;
  b.ship = { n: game.shipN, built: 0, fuel: 0, hp: 1 };
  b.paused = false;
  tell(PID, `Warship ${b.ship.n} is going up at the star dock: about ${secs(CFG.warship.build)} on full power, paid as it's built`);
}
// Launch: the warship lifts off its dock with what's in its tank (Moon ground, so it starts in the Moon's frame)
function launchShip(b) {
  const k = b.ship;
  if (!k || k.built < 1 || k.fuel < 1) return;
  const gx = b.i % W + 0.5, gy = ((b.i / W) | 0) + 0.5, M = moonAt(game.time), [x, y] = gridToWorldAt(gx, gy, M), C = countryAt(b.i);
  const f = { x, y, vx: M.vx, vy: M.vy, a: Math.atan2(y - M.y, x - M.x), fuel: k.fuel, throttle: 1, engine: false, landed: true, left: false, orbit: false, t: 0, trail: [[x, y]],
    n: ++rocketCount, over: FLY_MOON, h: 0, vh: 0, gx, gy, gvx: 0, gvy: 0, pad: null, home: C ? C.id : null, player: PID,
    crew: 0, kit: { wood: 0, stone: 0, iron: 0 }, ship: true, sn: k.n, hp: k.hp ?? 1, dock: b.i };
  b.ship = null;
  game.flights.push(f);
  if (PID !== ME) return;
  takeRocket(f);
  toast(`Warship ${f.sn} launched. ${say('Space: engine · E / Q: throttle · A / D: turn · fly to Earth and park in low orbit · land back on your star dock to refuel',
    'Engine on starts it, ▲ ▼ throttle, ◀ ▶ turn. Fly to Earth and park in low orbit; land back on your star dock to refuel.')}`);
}
// A warship touching down: too fast and it's wrecked; gently on your own empty star dock, it docks (and refuels
// there); anywhere else, on land or water, it just sits down, ready to lift off again.
function shipTouch(f, moon, kind, at) {
  if (kind === 'fast') {                           // wrecked: its reactor goes (a fusion blast over the world)
    floatSpace(f.x, f.y, 'Warship lost', '#ff7a6b');
    return later(() => shipDies(f, `hit the ground too fast${moon ? ' on the Moon' : ''}`));
  }
  f.landed = true; f.h = 0; f.vh = 0; f.orbit = false;
  if (moon) { f.gvx = f.gvy = 0; } else { f.vx = f.vy = 0; }
  f.trail = [[f.x, f.y]];
  if (moon) {                                      // on an empty star dock of its player's: in it goes
    const p1 = (f.player ?? 0) + 1;
    const d = game.buildings.find(b => b.type === 'dock' && owner[b.i] === p1 && !b.ship && Math.hypot(b.i % W + 0.5 - f.gx, ((b.i / W) | 0) + 0.5 - f.gy) <= CFG.warship.dockR);
    if (d) {
      d.ship = { n: f.sn, built: 1, fuel: f.fuel, hp: f.hp ?? 1 };
      floatSpace(f.x, f.y - 6, 'DOCKED', '#ffb347');
      tell(f.player ?? 0, `Warship ${f.sn} is back in its star dock: it refuels there with helium-3.`);
      return endFlight(f);
    }
  }
  floatSpace(f.x, f.y - 6, moon ? 'ON THE MOON' : 'LANDED', '#ffb347');
  tell(f.player ?? 0, `Warship ${f.sn} has landed${moon ? ' on the Moon' : ''}.${moon ? ' Set it down on your empty star dock to refuel.' : ''} Light the engine to lift off again.`);
}
function toggleDock(b) {
  b.paused = !b.paused;
  tell(PID, b.paused ? 'Star dock paused: it takes no more goods or helium-3' : 'Star dock resumed');
}

// ---------- the warship's laser: the Shock Furrow ----------
// Its spot sweeps after where its pilot aims (a 'laser' command each time the aim moves), burning a trench as it goes.
// All of it is sim, through commands, so every screen burns the same tiles. The pilot's own aiming (laserMode,
// laserHeld, the pointer) stays on their screen.
let laserMode = false, laserHeld = false, laserAt = null, laserSent = null;
// With the laser on, the view holds still on Earth (laserView 'earth') so the ground stays put under the beam, instead
// of riding with the ship ('ship'). Only this screen's camera: nothing in the sim.
let laserView = 'earth';
const earthView = () => !!(laserMode && laserView === 'earth' && game.flying && game.flying.ship);
const LZ = () => CFG.warship.laser;
// why the laser can't fire at (x, y) now, or '' if it can
function laserBlock(f, x, y) {
  const L = LZ();
  if (f.over === FLY_MOON) return 'Over the Moon the laser is out of range: fly to Earth';
  if (!f.over && Math.hypot(f.x - DISK.cx, f.y - DISK.cy) - DISK.R > L.alt) return `Out of range: come down to low orbit (under ${L.alt} tiles above the rim)`;
  if (f.hot) return 'The laser is overheated: it fires again once it cools';
  if (f.fuel <= 0) return 'No helium-3 left to fire the laser';
  const tx = Math.floor(x), ty = Math.floor(y);
  if (!inb(tx, ty) || onMoon(idx(tx, ty)) || biome[idx(tx, ty)] >= WALL || Math.hypot(x - DISK.cx, y - DISK.cy) > DISK.R - 3) return 'Aim the laser at the world';
  return '';
}
// why warship f's laser can't fire on warship g now, or '' if it can
function shipLaserBlock(f, g) {
  const S = LZ().vsShip;
  if (!g || g.done || !g.ship || (g.hp ?? 1) <= 0) return 'That warship is gone';
  const a = f.player ?? 0, b = g.player ?? 0;
  if (a === b) return 'That warship is yours';
  if (inTruce('p' + a, 'p' + b)) return `A truce with ${playerName(b)}: their warships are off limits`;
  if (f.hot) return 'The laser is overheated: it fires again once it cools';
  if (f.fuel <= 0) return 'No helium-3 left to fire the laser';
  const d = Math.hypot(g.x - f.x, g.y - f.y);
  if (d > S.range) return `Out of range: ${Math.round(d)} tiles off (the laser reaches warships ${S.range} away)`;
  return '';
}
const shipByN = n => game.flights.find(q => q.n === n && q.ship && !q.done);
function laserCmd(cmd) {
  const f = game.flights.find(q => q.n === cmd.id && q.ship && !q.done);
  if (!f || (f.player ?? 0) !== PID) return;
  if (!cmd.on) { if (f.las) f.las.on = false; return; }
  if (cmd.ship != null) {                          // locked on to another warship: the beam follows it
    const g = shipByN(+cmd.ship), why = shipLaserBlock(f, g);
    if (why) {
      if (f.las) f.las.on = false;
      if (game.time - (f.lasMsg ?? -9) > 3) { f.lasMsg = game.time; tell(PID, why); }
      return;
    }
    if (f.las && f.las.on && f.las.ship === g.n) return;
    f.las = { on: true, x: g.x, y: g.y, tx: g.x, ty: g.y, lb: null, lt: -9, ship: g.n };
    return;
  }
  const x = +cmd.x, y = +cmd.y;
  if (!isFinite(x) || !isFinite(y)) return;
  const why = laserBlock(f, x, y);
  if (why) {
    if (f.las) f.las.on = false;
    if (game.time - (f.lasMsg ?? -9) > 3) { f.lasMsg = game.time; tell(PID, why); }
    return;
  }
  if (f.las && f.las.on && f.las.ship == null) { f.las.tx = x; f.las.ty = y; return; }
  f.las = { on: true, x, y, tx: x, ty: y, lb: null, lt: -9, ship: null };     // a fresh beam starts right where it's aimed
}
function stepLasers(dt) {
  const L = LZ();
  let dead = null;                                 // warships shot down this step: they go after the loop
  for (const f of game.flights) {
    if (!f.ship || f.done) continue;
    const on = !!(f.las && f.las.on);
    if (on && f.las.ship != null) {               // on another warship: its hull burns down
      const g = shipByN(f.las.ship), why = shipLaserBlock(f, g);
      if (why) { f.las.on = false; if (g && !g.done && (g.hp ?? 1) > 0) tell(f.player ?? 0, why); continue; }
      f.heat = Math.min(1, (f.heat || 0) + dt / L.heatUp);
      f.fuel = Math.max(0, f.fuel - L.fuel * dt);
      f.las.x = f.las.tx = g.x; f.las.y = f.las.ty = g.y;
      g.hp = Math.max(0, (g.hp ?? 1) - L.vsShip.dps * dt);
      g.burnAt = game.time;
      if (game.time - (g.burnMsg ?? -9) > 4 && g.hp > 0) {
        g.burnMsg = game.time;
        tell(g.player ?? 0, `Warship ${g.sn} is under laser fire from ${playerName(f.player ?? 0)}'s Warship ${f.sn}: hull at ${Math.round(g.hp * 100)}%. Fire back, or fly more than ${L.vsShip.range} tiles away.`, { alert: true });
      }
      if (g.hp <= 0) {
        f.las.on = false;
        // (everyone is told, the two owners too, by shipDies' one message)
        const by = `${playerName(f.player ?? 0)}'s Warship ${f.sn}`;
        (dead || (dead = [])).push(() => shipDies(g, `(${playerName(g.player ?? 0)}'s) was shot down by ${by}'s laser`));
      } else if (f.heat >= 1) {
        f.hot = true; f.las.on = false;
        tell(f.player ?? 0, `Warship ${f.sn}'s laser overheated: it shuts off until it cools.`, { alert: true });
      }
      continue;
    }
    if (on) {
      const why = laserBlock(f, f.las.tx, f.las.ty);
      if (why) { f.las.on = false; tell(f.player ?? 0, why); continue; }
      f.heat = Math.min(1, (f.heat || 0) + dt / L.heatUp);
      f.fuel = Math.max(0, f.fuel - L.fuel * dt);
      const B = f.las, dx = B.tx - B.x, dy = B.ty - B.y, d = Math.hypot(dx, dy), mv = L.sweep * dt;
      if (d <= mv) { B.x = B.tx; B.y = B.ty; } else { B.x += dx / d * mv; B.y += dy / d * mv; }
      if (!B.lb || Math.hypot(B.x - B.lb[0], B.y - B.lb[1]) >= L.step || game.time - B.lt >= L.every) {
        laserBurn(f, B.x, B.y); B.lb = [B.x, B.y]; B.lt = game.time;
      }
      if (f.heat >= 1) {
        f.hot = true; B.on = false;
        tell(f.player ?? 0, `Warship ${f.sn}'s laser overheated: it shuts off until it cools.`, { alert: true });
      }
    } else if (f.heat) {
      f.heat = Math.max(0, f.heat - dt / L.cool);
      if (f.hot && f.heat <= L.reset) { f.hot = false; tell(f.player ?? 0, `Warship ${f.sn}'s laser has cooled: ready to fire.`); }
    }
  }
  if (dead) for (const fn of dead) later(fn);
  const Z = game.lz;
  if (Z && (game.time - Z.at >= L.flush || !game.flights.some(f => f.ship && f.las && f.las.on))) flushLaser();
}
// One blast of the furrow at (x, y): everything in it is gone, cities and their people too, and the land is burned,
// no one's, like a nuke's (it hits anyone: no war needed, truces don't stop it). The map's borders, networks and
// nations catch up a moment later, all at once (flushLaser), so a long sweep stays quick.
function laserBurn(f, x, y) {
  const L = LZ(), R = L.R, cx = Math.floor(x), cy = Math.floor(y), pid = f.player ?? 0;
  const Z = game.lz || (game.lz = { at: game.time, before: everyone(), tiles: [], spots: [], lost: 0, cities: 0, wrecked: 0, hit: new Set(), x, y, pid });
  Z.x = x; Z.y = y;
  (game.nuked || (game.nuked = [])).push([cx, cy, R]);
  Z.spots.push([cx, cy, R]);
  const reach = blastReach(R);
  let water = 0;
  const plants = [];                               // fusion plants it cuts through: they go up once this blast is done
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
    if (!inBlast(cx, cy, R, dx, dy) || !inb(cx + dx, cy + dy)) continue;
    const i = idx(cx + dx, cy + dy);
    if (onMoon(i)) continue;
    if (building[i]) {
      const b = buildingAt(i);
      if (b.type === 'fusion') plants.push(tileCenter(i));
      if (b.type === 'settlement') { hurtCity(b, b.pop || 0); Z.cities++; } else Z.wrecked++;
      removeBuilding(i);
    }
    const who = nationAt(i) || countryAt(i);
    if (who) Z.hit.add(who);
    if (biome[i] === OCEAN) water++;
  }
  for (const i of scarLand(cx, cy, R).tiles) {
    if (owner[i]) { owner[i] = 0; countryOf[i] = -1; game.ownedCount--; }
    if (aiOf[i]) aiOf[i] = 0;
    Z.tiles.push(i);
  }
  for (const e of game.expeditions) {              // anyone in its way
    if (e.done || !inBlast(cx, cy, R, Math.floor(e.x) - cx, Math.floor(e.y) - cy)) continue;
    e.done = true; Z.lost += Math.floor(e.n);
    if (game.driving === e) game.driving = null;
    tell(e.player ?? 0, 'Your expedition was burned up by a warship\'s laser.', { alert: true, at: [e.x, e.y] });
  }
  for (const w of [...game.raids, ...game.pushes]) {
    if (w.done || w.lx == null || !inBlast(cx, cy, R, Math.floor(w.lx) - cx, Math.floor(w.ly) - cy)) continue;
    Z.lost += Math.floor(w.budget || 0); w.budget = 0; w.done = true;
  }
  // drawing: the bulldozer of explosions rolling along the trench, and steam where it cuts through water
  const sd = (cx * 31 + cy * 17 + Math.floor(game.time * 10)) | 0;
  for (let j = 0; j < 3; j++) {
    const a = hash2(sd, j, 3) * 6.283, r = hash2(sd, j, 4) * R * 0.8;
    game.blasts.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, t: 0, R: 1.6 + hash2(sd, j, 5) * 2.2, life: 0.7 + hash2(sd, j, 6) * 0.5, big: j === 0, seed: sd + j, debris: j === 0 });
  }
  game.scorch.push({ x, y, R: R * 0.9, t: 0 });
  if (game.smoke.length < 700) for (let j = 0; j < (water ? 4 : 2); j++) {
    const a = hash2(sd, j, 7) * 6.283;
    addSmoke(x + Math.cos(a) * R * 0.6, y + Math.sin(a) * R * 0.4, 0, 0, true, { life: 2.4, size: water ? 2.2 : 1.6, rise: 8, dark: water ? 0 : 1, vx: Math.cos(a) * 0.3, vy: Math.sin(a) * 0.2 });
  }
  if (plants.length) {                             // (the map catches up with the sweep first)
    flushLaser();
    for (const [px, py] of plants) fusionBlast(px, py, 'A warship\'s laser hit a fusion plant: it went up in a');
  }
}
function flushLaser() {
  const Z = game.lz;
  if (!Z) return;
  game.lz = null;
  recomputeBuildings();
  rebuildFrontiers();
  for (const i of Z.tiles) {
    const x = i % W, y = (i / W) | 0;
    paintTerr(i);
    for (const [dx, dy] of DIRS4) {
      if (!inb(x + dx, y + dy)) continue;
      const n = idx(x + dx, y + dy);
      if (owner[n] || aiOf[n]) paintTerr(n);
    }
  }
  scanNationTiles(); buildFronts(); recomputeNations();
  recomputeNetwork();
  game.landDirty = game.bldDirty = true;
  for (const [cx, cy, R] of Z.spots) paintCrater(cx, cy, R);
  for (const who of Z.hit) {
    if (who.col) provoke(who, Z.pid);              // a nation it burned turns on whoever fired
    else if (who.player != null && who.player !== Z.pid && game.time - (who.lasWarn ?? -99) > 15) {
      who.lasWarn = game.time;
      tell(who.player, `${who.short} is being burned by a warship's laser!`, { alert: true, at: [Z.x, Z.y] });
    }
  }
  const killed = Math.round(Z.before - everyone()) + Z.lost, parts = [];
  if (killed > 0) parts.push(`${fmtNum(killed)} killed`);
  if (Z.cities) parts.push(`${Z.cities} cit${Z.cities === 1 ? 'y' : 'ies'} wiped out`);
  if (Z.wrecked) parts.push(`${Z.wrecked} building${Z.wrecked === 1 ? '' : 's'} destroyed`);
  if (parts.length) floatText(Z.x, Z.y - 6, parts.join(' · '), '#ff8a7a');
}
// ---------- the warship hit, and destroyed ----------
function shipHit(f, w) {
  if (f.done) return;
  if (w === 'nuke') return later(() => shipDies(f, 'was hit by a nuclear bomb'));
  f.hp = Math.max(0, (f.hp ?? 1) - LZ().missileHp);
  floatSpace(f.x, f.y - 5, f.hp > 0 ? `HULL ${Math.round(f.hp * 100)}%` : 'HULL BREACHED', '#ff7a6b');
  if (f.hp <= 0) return later(() => shipDies(f, 'was shot down by missiles'));
  tell(f.player ?? 0, `Warship ${f.sn} was hit by a missile: hull at ${Math.round(f.hp * 100)}%. Change orbit to dodge the next one.`, { alert: true });
}
// Its reactor goes: over the world (landed or flying low) that's a fusion blast; out in space, or over the Moon, a flash.
function shipDies(f, why) {
  if (f.done) return;
  endFlight(f);
  const x = f.x, y = f.y;
  if (f.over === FLY_HOME) return fusionBlast(x, y, `Warship ${f.sn} ${why}: its reactor went up in a`);
  game.blasts.push({ x, y, t: 0, R: 16, life: 2.2, big: true, air: true, seed: (x * 31 + y * 17) | 0 });
  game.blasts.push({ x, y, t: 0, R: 7, life: 1.2, big: true, air: true, seed: (x * 13 + y * 7) | 0 });
  game.flash = Math.max(game.flash || 0, 0.55);
  floatSpace(x, y - 8, 'WARSHIP DESTROYED', '#ffd36b');
  asPlayer(SYS, () => toast(`Warship ${f.sn} ${why}: its reactor flashed out ${f.over === FLY_MOON ? 'over the Moon' : 'in space'}.`, { alert: true }));
}
// A fusion blast: a nuke's blast and crater but far bigger, and the sea in it boiled off down to scorched seabed.
// A fusion plant that is destroyed, however it happens (a bomb, a missile, shelling, a warship's laser, another
// fusion blast), goes up in a fusion blast of its own, after the blast that got it (see later()): so plants built
// near each other set each other off. (Demolishing your own, or losing it with your land, just shuts it down.)
function plantGoesUp(i, lead) {
  const [fx, fy] = tileCenter(i);
  later(() => fusionBlast(fx, fy, lead));
}
function fusionBlast(x, y, lead) {
  const R = CFG.warship.blastR;
  CFG.weapons.fusion.radius = R;
  const k = DISK.R - 2, r = Math.hypot(x - DISK.cx, y - DISK.cy);   // (from just off the rim: on the rim)
  if (r > k) { x = DISK.cx + (x - DISK.cx) * k / r; y = DISK.cy + (y - DISK.cy) * k / r; }
  explode(x, y, { w: 'fusion', x0: x, y0: y, x1: x, y1: y, ai: -1, lead: lead || '' });
  const cx = Math.floor(x), cy = Math.floor(y);
  (game.boiled || (game.boiled = [])).push([cx, cy, R, 1]);
  boilSea(cx, cy, R, false, 1);
  novas.push({ x, y, R, at: performance.now() });  // (drawing only: the supernova flash before the fireball, see drawNovas)
}
const seabedCol = (x, y) => (hash2(x, y, SEED + 31) < 0.08 ? [196, 200, 188]       // salt
  : mix([92, 70, 52], [128, 104, 78], hash2(x, y, SEED + 32)));
function boilSea(cx, cy, R, quiet, k) {
  const reach = blastReach(R, k), x0 = Math.max(0, cx - reach), y0 = Math.max(0, cy - reach), x1 = Math.min(W - 1, cx + reach), y1 = Math.min(H - 1, cy + reach);
  let n = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = idx(x, y);
    if (biome[i] !== OCEAN || onMoon(i) || !inBlast(cx, cy, R, x - cx, y - cy, k)) continue;
    boiled[i] = 1; n++;
  }
  if (!n || !terrainCanvas.width || x1 < x0 || y1 < y0) return n;
  const g = terrainCanvas.getContext('2d'), w = x1 - x0 + 1, img = g.getImageData(x0, y0, w, y1 - y0 + 1), d = img.data;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!boiled[idx(x, y)]) continue;
    const c = seabedCol(x, y), j = (hash2(x, y, SEED + 33) - 0.5) * 12, o = ((y - y0) * w + (x - x0)) * 4;
    d[o] = c[0] + j; d[o + 1] = c[1] + j; d[o + 2] = c[2] + j; d[o + 3] = 255;
  }
  g.putImageData(img, x0, y0);
  if (!quiet) for (let j = 0; j < 30 && game.smoke.length < 800; j++) {     // a wall of steam over it
    const a = hash2(cx, cy, j) * 6.283, d2 = (0.3 + hash2(cy, cx, j) * 0.8) * R;
    addSmoke(cx + Math.cos(a) * d2, cy + Math.sin(a) * d2, 0, 0, true, { life: 6, size: 3.5, rise: 10, vx: Math.cos(a) * 0.6, vy: Math.sin(a) * 0.4 });
  }
  return n;
}
// ---------- missiles and nukes at a warship ----------
// Aimed by clicking (tapping) the ship while aiming a silo. The shot leads it: it flies to where the ship will be when
// it gets there if it keeps coasting as it is. Only a silo that reaches that spot can fire. Air defense can't touch it.
function shipAhead(f, dur) {
  if (f.landed) return { x: f.x, y: f.y };
  const s = { x: f.x, y: f.y, vx: f.vx, vy: f.vy, over: f.over || 0, h: f.h || 0, vh: f.vh || 0, gx: f.gx, gy: f.gy, gvx: f.gvx, gvy: f.gvy, landed: false, m: rocketMass(f), ship: true };
  let t = 0;
  while (t < dur) {
    const h = Math.min(0.1, dur - t);
    if (flyStep(s, h, game.time + t, 0, 0, 0) === 'touch') break;
    t += h;
    if (s.over === FLY_MOON) break;
  }
  return { x: s.x, y: s.y };
}
function fireAtShip(n, kind) {
  const f = game.flights.find(q => q.n === n && q.ship && !q.done);
  if (!f) return toast('That warship is gone');
  if ((f.player ?? 0) === PID) return toast('That is your own warship');
  const side = 'p' + PID, target = 'p' + (f.player ?? 0);
  if (inTruce(side, target)) return toast(`Break your truce with ${sideName(target)} before attacking their warship`);
  if (f.over === FLY_MOON) return toast('It is over the Moon: no silo of yours can reach it there');
  // only silos on Earth: the Moon's grid sits below the disk, so its tile spots aren't where it really is
  const silos = silosOf(kind).filter(b => !onMoon(b.i)), name = CFG.buildings[AIMED[kind]].name.toLowerCase();
  if (!silos.length) return toast(`Build a ${name} on Earth first`);
  // Landed, it's an ordinary shot at a spot. Flying, the silo fires an interceptor if the ship is in its reach right now:
  // a fast one (`intercept`) at where the ship will be when it gets there, a few seconds on. Burn hard off that course and it misses.
  const Wp = CFG.weapons[kind], I = CFG.warship.intercept, range = f.landed ? Wp.range : I.reach[kind] || Wp.range;
  const byDistance = silos.map(b => { const [sx, sy] = tileCenter(b.i); return { b, sx, sy, d: Math.hypot(f.x - sx, f.y - sy) }; })
    .sort((a, b) => a.d - b.d);
  const inRange = byDistance.filter(o => o.d <= range);
  if (!inRange.length) return toast(`Out of range: Warship ${f.sn} is ${Math.round(byDistance[0].d)} tiles from your nearest ${name}, which reaches ${range} at a warship. Fire when it passes closer`);
  const best = preferStocked(inRange.filter(o => (o.b.ready || 0) <= game.time));
  if (!best) return toast(`Reloading: ${Math.ceil(Math.min(...inRange.map(o => o.b.ready)) - game.time)}s`);
  const { b, sx, sy } = best;
  let p = { x: f.x, y: f.y }, dur = 0;
  if (!f.landed) for (let k = 0; k < 3; k++) { dur = clamp(Math.hypot(p.x - sx, p.y - sy) / I.speed, I.min[kind] || 2.5, I.max); p = shipAhead(f, dur); }
  if (Math.hypot(p.x - DISK.cx, p.y - DISK.cy) < DISK.R - 1) {   // over the world: the blast lands there too
    const partner = truceInBlast(p.x, p.y, kind, side);
    if (partner) return toast(`That would hit ${sideName(partner)}: break the truce first`);
  }
  const C = countryAt(b.i), price = shotCost(Wp, b.i);
  if (missingFor(price, C)) return askFor(C, price, Wp.name.toLowerCase(), [sx, sy]);
  for (const [r, k] of Object.entries(price)) C.res[r] -= k;
  b.rd = Wp.reload / (CFG.buildings[b.type].use ? Math.max(0.25, C.sat) : 1);
  b.ready = game.time + b.rd; b.shots = (b.shots || 0) + 1;
  launchShot(b, p.x, p.y, kind);
  const m = game.missiles[game.missiles.length - 1];
  m.ship = f.n;
  if (dur) m.dur = dur;                            // (an interceptor: there in a few seconds)
  toast(`${Wp.name} fired at Warship ${f.sn}: it hits${dur ? ` in ${dur.toFixed(1)}s` : ''} if the ship keeps its course`, { at: [p.x, p.y] });
  tell(f.player ?? 0, `A ${Wp.name.toLowerCase()} is flying at Warship ${f.sn}${dur ? `, there in ${dur.toFixed(1)}s` : ''}! Burn the engine or turn to dodge it.`, { alert: true });
}
// A shot at a warship reaching its spot. Over the world, it's an ordinary blast there (and catches the ship if it's
// still there: see explode). Out in space: a hit if the ship is within reach of the burst, else a miss in empty sky.
function shotInSpace(m) {
  if (Math.hypot(m.x1 - DISK.cx, m.y1 - DISK.cy) < DISK.R - 1) return false;
  const f = game.flights.find(q => q.n === m.ship && !q.done), reach = LZ().hitR[m.w] || 4;
  const hit = f && f.over !== FLY_MOON && Math.hypot(f.x - m.x1, f.y - m.y1) <= reach;
  game.blasts.push({ x: m.x1, y: m.y1, t: 0, R: m.w === 'nuke' ? 9 : 3, life: m.w === 'nuke' ? 2 : 1.1, big: true, air: true, seed: (m.x1 * 31 + m.y1 * 17) | 0 });
  const shooter = shotPlayer(m);
  if (hit) {
    const was = boomQ; boomQ = [];
    try { shipHit(f, m.w); } finally { const q = boomQ; boomQ = was; for (const fn of q) fn(); }
  } else {
    floatSpace(m.x1, m.y1 - 4, 'MISSED', '#97a3b6');
    const wn = CFG.weapons[m.w].name.toLowerCase(), sn = f ? `Warship ${f.sn}` : 'The warship';
    if (shooter >= 0) tell(shooter, `Missed! ${sn} dodged your ${wn}.`);
    if (f && (f.player ?? 0) !== shooter) tell(f.player ?? 0, `Missed! ${sn} dodged the ${wn}.`, { alert: true });
  }
  return true;
}
// ---------- the pilot's side: aiming and holding the laser ----------
function toggleLaser() {
  const f = game.flying;
  if (!f || !f.ship) return;
  laserMode = !laserMode;
  if (!laserMode) { laserHeld = false; return; }    // (off: the camera rides with the ship again, gliding back to it)
  laserView = 'earth';
  frameLaser(f);
  toast(say('Laser: point at the ground and hold the left mouse button to fire · sweep to cut a trench · point at another warship to lock on and burn its hull · the view holds on Earth (V: ride with the ship) · L to stop',
    'Laser: touch and hold the ground to fire, drag to sweep it · hold on another warship to burn its hull · two fingers zoom · Laser again to stop'));
}
// Point the view for the laser: on Earth, the ship and the ground under it both in view, the ground nearer the middle;
// riding with the ship, just back out till the rim below it shows.
function frameLaser(f) {
  const phone = TOUCH || innerWidth < 700, half = Math.min(innerWidth, innerHeight) * (phone ? 0.22 : 0.4);
  const [sx, sy] = shownFlight(f), r = Math.hypot(sx - DISK.cx, sy - DISK.cy) || 1;
  const gap = f.over ? 0 : Math.max(0, r - DISK.R) + 40;
  if (gap * cam.zoom > half) cam.zoom = clamp(half / gap, CFG.zoomMin, cam.zoom);
  if (laserView !== 'earth') { camRide = null; return; }
  stopFollow(); camRide = null; cam.anim = null;
  const k = f.over ? 1 : (DISK.R - 30) / r;          // the ground straight under it (flying low over the map: the ship itself)
  const gx = DISK.cx + (sx - DISK.cx) * k, gy = DISK.cy + (sy - DISK.cy) * k;
  cam.x = (sx + gx) / 2; cam.y = (sy + gy) / 2;
  if (phone) cam.y += innerHeight * 0.075 / cam.zoom;
}
function toggleLaserView() {
  const f = game.flying;
  if (!f || !f.ship || !laserMode) return;
  laserView = laserView === 'earth' ? 'ship' : 'earth';
  frameLaser(f);
  toast(laserView === 'earth' ? say('View held on Earth: the ground keeps still while you aim · V to ride with the ship', 'View held on Earth: the ground keeps still while you aim')
    : say('View rides with the ship · V to hold it on Earth', 'View rides with the ship'));
}
// where the pilot is pointing, in world tiles (the mouse, or the finger holding the laser)
const laserScreen = () => (TOUCH && laserAt ? laserAt : [mouse.x, mouse.y]);
// another player's warship the pilot is pointing at (to lock the laser on to), or null
function laserTarget() {
  const f = game.flying;
  if (!f || !f.ship || !laserMode || (TOUCH && !laserAt)) return null;
  const [x, y] = laserScreen(), g = shipAt(x, y, 1.3);
  return g && g !== f ? g : null;
}
function laserAim() {
  const p = laserScreen();
  const [x, y] = toWorld(p[0], p[1]);
  return [x, y];
}
// before each sim step: send the laser's aim while it's held (each time it moves), and let go when it isn't
function feedLaser() {
  const f = game.flying;
  if (!f || !f.ship || (laserSent && laserSent.id !== f.n)) { laserMode = false; laserHeld = false; laserAt = null; }   // (switched straight to another warship: let go of the first one's trigger)
  const want = !!(laserMode && laserHeld && f && f.ship);
  if (!want) {
    if (laserSent) { const g = game.flights.find(q => q.n === laserSent.id && !q.done); if (g) act({ t: 'laser', id: laserSent.id, on: false }); laserSent = null; }
    return;
  }
  const [x, y] = laserAim(), now = performance.now(), tg = laserTarget();
  if (tg) {                                        // locked on to a warship: one command, the sim keeps the beam on it
    if (laserSent && laserSent.id === f.n && laserSent.ship === tg.n && now - laserSent.at < 1500) return;
    laserSent = { id: f.n, x, y, at: now, ship: tg.n };
    act({ t: 'laser', id: f.n, on: true, ship: tg.n });
    return;
  }
  if (laserSent && laserSent.id === f.n && laserSent.ship == null && Math.hypot(x - laserSent.x, y - laserSent.y) < 0.6) return;
  if (laserSent && laserSent.id === f.n && laserSent.ship == null && now - laserSent.at < 90) return;
  laserSent = { id: f.n, x, y, at: now, ship: null };
  act({ t: 'laser', id: f.n, on: true, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
}
// the laser head's swivel: toward its beam (or, for your own ship with the laser ready, toward your aim)
function shipAim(f, sx, sy) {
  const tg = f.las && f.las.on && f.las.ship != null ? shipByN(f.las.ship) : null;
  let p = tg ? shownFlight(tg) : f.las && f.las.on ? [f.las.x, f.las.y] : f === game.flying && laserMode ? laserAim() : null;
  if (!p) return 0;
  const [tx, ty] = toScreen(p[0], p[1]);
  let a = Math.atan2(ty - sy, tx - sx) - (f.a + (cam.rot || 0));
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return clamp(a, -1.4, 1.4);
}
// an enemy warship under a screen point (to shoot at while aiming a silo)
function shipAt(x, y, grow = 1) {
  const z = cam.zoom;
  for (const f of game.flights) {
    if (!f.ship || f.done || (f.player ?? 0) === ME || f.over === FLY_MOON) continue;
    const [sx, sy] = toScreen(...shownFlight(f));
    if (Math.hypot(sx - x, sy - y) < Math.max(shipUnit(z, f) * 50, 26) * grow) return f;
  }
  return null;
}
// the beams (everyone's), your laser's aim, and a lock ring on a warship you're pointing a silo at
function drawLasers(z) {
  const t = game.time;
  for (const f of game.flights) {
    if (!f.ship || f.done) continue;
    const [sx, sy] = toScreen(...shownFlight(f)), hgt = f.over ? clamp(f.h || 0, 0, 90) : 0;
    const u = shipUnit(z, f) * (1 + hgt / 90), ang = f.a + (cam.rot || 0), aim = shipAim(f, sx, sy);
    // the emitter: on the head, 35 units out front, swung by its aim
    const hx = sx + Math.cos(ang) * 35 * u + Math.cos(ang + aim) * 9 * u, hy = sy + Math.sin(ang) * 35 * u + Math.sin(ang + aim) * 9 * u;
    const tg = f.las && f.las.on && f.las.ship != null ? shipByN(f.las.ship) : null;
    if (f.las && f.las.on) {
      const [ex, ey] = tg ? toScreen(...shownFlight(tg)) : toScreen(f.las.x, f.las.y), fl = 0.85 + 0.15 * Math.sin(t * 47) * Math.sin(t * 31);
      const w = Math.max(9, z * 3.2) * fl;
      ctx.save(); ctx.lineCap = 'round'; ctx.globalCompositeOperation = 'lighter';
      for (const [lw, col] of [[w * 2.6, 'rgba(255,30,20,0.16)'], [w * 1.5, 'rgba(255,40,25,0.35)'], [w, 'rgba(255,50,30,0.85)'], [w * 0.42, 'rgba(255,210,200,0.95)']]) {
        ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(ex, ey); ctx.stroke();
      }
      const gr = Math.max(26, z * LZ().R * 2.2) * fl, gl = ctx.createRadialGradient(ex, ey, 0, ex, ey, gr);
      gl.addColorStop(0, 'rgba(255,255,240,0.95)'); gl.addColorStop(0.25, 'rgba(255,150,80,0.8)'); gl.addColorStop(0.6, 'rgba(255,50,20,0.35)'); gl.addColorStop(1, 'rgba(255,0,0,0)');
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(ex, ey, gr, 0, Math.PI * 2); ctx.fill();
      const hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, w * 2);
      hg.addColorStop(0, 'rgba(255,240,230,0.95)'); hg.addColorStop(1, 'rgba(255,40,20,0)');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(hx, hy, w * 2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      if (tg && f === game.flying) drawShipLock(tg, '', true, z);
    } else if (f === game.flying && laserTarget()) {   // pointing at another warship: lock on to it
      const g = laserTarget();
      drawShipLock(g, shipLaserBlock(f, g).replace(/^The laser is overheated.*/, 'Laser overheated'), false, z);
    } else if (f === game.flying && laserMode && (!TOUCH || laserAt)) {   // aiming: a thin line and a target, red if it can fire there
      const [ax, ay] = laserAim(), why = laserBlock(f, ax, ay), [ex, ey] = toScreen(ax, ay), col = why ? 'rgba(170,180,195,0.8)' : 'rgba(255,70,50,0.9)';
      ctx.save(); ctx.setLineDash([6, 6]); ctx.lineWidth = 1.5; ctx.strokeStyle = col;
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(ex, ey); ctx.stroke(); ctx.setLineDash([]);
      const r = Math.max(12, z * LZ().R);
      ctx.beginPath(); ctx.arc(ex, ey, r, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(ex - r - 6, ey); ctx.lineTo(ex - r * 0.4, ey); ctx.moveTo(ex + r * 0.4, ey); ctx.lineTo(ex + r + 6, ey);
      ctx.moveTo(ex, ey - r - 6); ctx.lineTo(ex, ey - r * 0.4); ctx.moveTo(ex, ey + r * 0.4); ctx.lineTo(ex, ey + r + 6); ctx.stroke();
      if (why) { ctx.font = '600 12px system-ui, sans-serif'; ctx.fillStyle = 'rgba(230,235,245,0.95)'; ctx.textAlign = 'center'; ctx.fillText(why, ex, ey + r + 20); }
      ctx.restore();
    }
  }
  if (earthView()) shipArrow(game.flying);
  if (game.aiming) {                               // a silo aimed at a warship: lock on to it
    const p = centreAim() ? aimScreen() : [mouse.x, mouse.y], f = shipAt(p[0], p[1], centreAim() ? 1.6 : 1);
    if (f) {
      const [sx, sy] = toScreen(...shownFlight(f)), r = Math.max(shipUnit(z, f) * 60, 30), a = t * 2;
      ctx.save(); ctx.strokeStyle = 'rgba(255,80,60,0.95)'; ctx.lineWidth = 2;
      for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(sx, sy, r, a + k * Math.PI / 2, a + k * Math.PI / 2 + 0.9); ctx.stroke(); }
      lockLabel(sx, sy, r, `WARSHIP ${f.sn} · ${say('click', 'tap')} to fire`, '#ff8a7a');
      ctx.restore();
    }
  }
}
// The view held on Earth: your ship off screen gets an arrow at the edge pointing to it.
function shipArrow(f) {
  const [sx, sy] = toScreen(...shownFlight(f)), top = 80, bot = ch - ((TOUCH || innerWidth < 700) ? 240 : 190), m = 30;   // (clear of the top bar and the cards and buttons at the bottom)
  if (sx > m && sx < cw - m && sy > top && sy < bot) return;
  const cx = cw / 2, cy = (top + bot) / 2, dx = sx - cx, dy = sy - cy;
  const k = Math.min((cw / 2 - m) / Math.abs(dx || 1e-6), ((bot - top) / 2) / Math.abs(dy || 1e-6));
  const ax = cx + dx * k, ay = cy + dy * k, a = Math.atan2(dy, dx);
  ctx.save(); ctx.translate(ax, ay); ctx.rotate(a);
  ctx.fillStyle = 'rgba(255,90,70,0.95)'; ctx.strokeStyle = 'rgba(14,18,26,0.9)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-8, -9); ctx.lineTo(-4, 0); ctx.lineTo(-8, 9); ctx.closePath(); ctx.stroke(); ctx.fill();
  ctx.restore();
  ctx.save(); ctx.font = '700 11px system-ui, sans-serif'; ctx.fillStyle = '#ffb0a5'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(`WARSHIP ${f.sn}`, clamp(ax - Math.cos(a) * 46, 40, cw - 40), clamp(ay - Math.sin(a) * 22, top + 8, bot - 8));
  ctx.restore();
}
// a label over a lock ring at (sx, sy), radius r; below it instead if it would sit under the flight panel
function lockLabel(sx, sy, r, text, col, sub) {
  ctx.font = '700 12px system-ui, sans-serif'; ctx.fillStyle = col; ctx.textAlign = 'center';
  const hud = document.getElementById('flight-hud'), hr = hud && hud.style.display !== 'none' ? hud.getBoundingClientRect() : null;
  const under = hr && sx + 90 > hr.left && sy - r - 40 < hr.bottom && sy - r > hr.top - 20;
  ctx.textBaseline = under ? 'top' : 'alphabetic';
  const y = under ? sy + r + 16 : sy - r - (sub ? 22 : 8);
  ctx.fillText(text, sx, y);
  if (sub) { ctx.font = '600 11px system-ui, sans-serif'; ctx.fillStyle = 'rgba(230,235,245,0.95)'; ctx.fillText(sub, sx, y + 15); }
}
// the laser locked on to another warship: a ring, its name and hull, and why it can't fire if it can't
function drawShipLock(g, why, firing, z) {
  const [sx, sy] = toScreen(...shownFlight(g)), r = Math.max(shipUnit(z, g) * 60, 30), a = game.time * (firing ? 4 : 2), hp = g.hp ?? 1;
  ctx.save(); ctx.strokeStyle = why ? 'rgba(170,180,195,0.9)' : 'rgba(255,80,60,0.95)'; ctx.lineWidth = 2;
  for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.arc(sx, sy, r, a + k * Math.PI / 2, a + k * Math.PI / 2 + 0.9); ctx.stroke(); }
  const bw = Math.max(44, r * 1.3), by = sy + r + 6;        // its hull, under the ring
  ctx.fillStyle = 'rgba(14,18,26,0.85)'; ctx.fillRect(sx - bw / 2 - 1, by - 1, bw + 2, 7);
  ctx.fillStyle = hp > 0.5 ? '#7be08a' : hp > 0.25 ? '#ffb347' : '#ff5a4a'; ctx.fillRect(sx - bw / 2, by, bw * hp, 5);
  const name = `${playerName(g.player ?? 0).toUpperCase()}'S WARSHIP ${g.sn} · HULL ${Math.round(hp * 100)}%`;
  lockLabel(sx, sy, r, name, why ? '#c9d1dc' : '#ff8a7a', why || (firing ? 'FIRING' : say('hold the mouse to fire', 'hold to fire')));
  ctx.restore();
}
// the warship's part of the flight panel: the laser, its heat and the hull, and the Laser button
function laserHud(f, bar, btn) {
  const L = LZ(), why = laserBlock(f, DISK.cx, DISK.cy).replace(/^Aim the laser.*/, '');
  const st = f.las && f.las.on ? ['FIRING', '#ff5a4a'] : f.hot ? ['OVERHEATED', '#ff9a3c'] : why ? ['OUT OF RANGE', '#97a3b6'] : ['READY', '#7be08a'];
  const hp = f.hp ?? 1;
  return `<div style="margin-top:4px;display:flex;justify-content:space-between"><span>LASER <b style="color:${st[1]}">${st[0]}</b></span><span style="opacity:0.75">heat ${Math.round((f.heat || 0) * 100)}%</span></div>${bar(f.heat || 0, f.hot ? '#ff9a3c' : '#ff5a4a')}
    <div style="display:flex;justify-content:space-between;opacity:0.75"><span>HULL</span><span>${Math.round(hp * 100)}%</span></div>${bar(hp, hp > 0.5 ? '#7be08a' : '#ff7a6b')}
    ${why && !f.hot ? `<div style="opacity:0.6;font-size:11px">${f.over === FLY_MOON ? 'Fly to Earth to use the laser' : `Laser reaches the ground from under ${L.alt} tiles up`}</div>` : ''}
    <div style="display:flex;gap:6px;margin-top:4px">${laserBtn(f)}</div>
    ${laserMode ? `<div style="display:flex;gap:6px;margin-top:4px">${btn('lview', `View: ${laserView === 'earth' ? 'Earth' : 'Ship'}${say(' (V)', '')}`, false)}</div>` : ''}`;
}
// The Laser button: red. Outlined while off, solid while on, pulsing bright while it fires; grey when it can't fire
// (overheated, or out of helium-3).
function laserBtn(f) {
  const small = TOUCH || innerWidth < 700, firing = !!(f.las && f.las.on), dead = f.hot || f.fuel <= 0;
  const txt = dead ? (f.hot ? 'Laser: overheated' : 'Laser: no helium-3') : firing ? 'FIRING' : laserMode ? say('Laser on (L)', 'Laser on') : say('Laser (L)', 'Laser');
  const p = firing ? 0.55 + 0.35 * Math.sin(performance.now() / 110) : 0;
  const [bd, bg, fg] = dead ? ['rgba(150,158,170,0.5)', 'rgba(120,128,140,0.18)', '#9aa3b0']
    : firing ? ['#ff8a7a', `rgba(255,${Math.round(60 + 60 * p)},${Math.round(40 + 40 * p)},${(0.7 + 0.3 * p).toFixed(2)})`, '#fff']
    : laserMode ? ['#ff6a5a', 'rgba(220,40,30,0.85)', '#fff'] : ['#ff5a4a', 'rgba(220,40,30,0.16)', '#ff8a7a'];
  return `<button data-act="laser" style="pointer-events:auto;flex:1;padding:5px 4px;border:1px solid ${bd};border-radius:7px;background:${bg};color:${fg};font:800 ${small ? 11 : 12}px 'Segoe UI',Arial,sans-serif;cursor:pointer${firing ? `;box-shadow:0 0 ${Math.round(6 + 8 * p)}px rgba(255,60,40,0.8)` : ''}">${txt}</button>`;
}
// ---------- rocket flight: real thrust, mass, gravity and air ----------
// Launch from a ready pad. The rocket starts pointing straight out from the middle of the world, and lifts off
// once the engine pushes harder than gravity pulls. Coming back down inside the rim, falling, is a crash.
function launchRocket(b) {
  const x = b.i % W + 0.5, y = ((b.i / W) | 0) + 0.5;
  const f = { x, y, vx: 0, vy: 0, a: Math.atan2(y - DISK.cy, x - DISK.cx), fuel: b.rocket.fuel, throttle: 1, engine: false,
    landed: true, left: false, orbit: false, t: 0, trail: [[x, y]], n: ++rocketCount, over: FLY_HOME, h: 0, vh: 0 };
  f.pad = b.i; f.home = countryAt(b.i) ? countryAt(b.i).id : null; f.player = PID;
  b.rocket = null; b.launchAt = game.time;         // (the gantry's arms swing back)
  // aboard: settlers and a starter kit, like a truck's, to found a colony wherever it lands (or crew a station)
  const C = countryAt(b.i);
  f.crew = C ? crewFor(C) : 0; f.kit = { wood: 0, stone: 0, iron: 0 };
  if (C && f.crew >= 2) { C.people -= f.crew; f.kit = packKit(C); } else f.crew = 0;
  game.flights.push(f);
  if (PID !== ME) return;                          // (another player's rocket: they fly it from their screen)
  takeRocket(f);
  toast(`${f.crew ? `${f.crew} settlers aboard. ` : ''}${say('Space: engine · E / Q: throttle · A / D: turn · land it on free ground to found a colony',
    'Engine on starts it, ▲ ▼ throttle, ◀ ▶ turn. Land on free ground to found a colony.')}`);
}
let rocketCount = 0;
// The keys you're steering with, as bits on the vehicle (e.in for a truck or boat, f.in for a rocket). They only change
// through a 'steer' command, so every screen of a shared world steps the vehicle the same way.
const IN = { up: 1, down: 2, left: 4, right: 8, max: 16 };
function keyBits(rocket) {
  if (menuOpen) return 0;
  const k = (...ks) => ks.some(q => keys.has(q));
  return (k('arrowup', 'w') || (rocket && k('e')) ? IN.up : 0) | (k('arrowdown', 's') || (rocket && k('q')) ? IN.down : 0)
    | (k('arrowleft', 'a') ? IN.left : 0) | (k('arrowright', 'd') ? IN.right : 0) | (rocket && k('shift') ? IN.max : 0);
}
const steerRef = v => (game.flights.includes(v) ? { v: 'f', id: v.n } : { v: 'e', id: v.id });
let steered = null, steerSent = 0;
// before each sim step: send the keys for what you're driving or flying when they change (and let go of the last one)
function feedSteer() {
  const v = game.flying || game.driving || null, bits = v ? keyBits(v === game.flying) : 0;
  if (steered && steered !== v) { if (steerSent && !steered.done) act({ t: 'steer', ...steerRef(steered), k: 0 }); steered = null; steerSent = 0; }
  if (v && (v !== steered || bits !== steerSent)) { act({ t: 'steer', ...steerRef(v), k: bits }); steered = v; steerSent = bits; }
}
// Space (or the Engine button): light the engine at the throttle setting, or cut it
function toggleEngine(f) {
  f.engine = !f.engine;
  if (f.engine && f.throttle < 0.05) f.throttle = 1;   // lit with the throttle closed: open it, or nothing happens
  if (f.engine && f.fuel <= 0) toast('No fuel left: the engine has nothing to burn');
}
function takeRocket(f) {
  stopFollow(); cam.anim = null;
  game.driving = null; game.flying = f;
  setTool(null); setAiming(false); inspect(null);   // (off the pad now: its card closes)
  if (cam.zoom > 6) cam.zoom = 6;
}
function gravityAt(x, y) {
  const F = CFG.rocket.flight, R = DISK.R, dx = x - DISK.cx, dy = y - DISK.cy, r = Math.max(1e-6, Math.hypot(dx, dy));
  const g = r >= R ? F.mu / (r * r) : F.mu * r / (R * R * R);
  return [-dx / r * g, -dy / r * g, r];
}
// (just past the rim the air is as thin as it is `entryH` up over the map, where a rocket crossing the rim is)
const airAt = r => { const F = CFG.rocket.flight; return r >= DISK.R + F.atm ? 0 : Math.exp(-(Math.max(0, r - DISK.R) + F.entryH) / F.scaleH); };
// a warship flies by the rocket's rules with its own engine, tank and landing limits (CFG.warship.flight)
let shipF = null;
const flightCfg = f => !f || !f.ship ? CFG.rocket.flight
  : shipF || (shipF = { ...CFG.rocket.flight, ...CFG.warship.flight, land: { ...CFG.rocket.flight.land, ...CFG.warship.flight.land } });
const tankOf = f => f && f.ship ? CFG.warship.tank : CFG.rocket.tank;
const vName = f => f.ship ? `Warship ${f.sn}` : `Rocket ${f.n}`;
const rocketMass = f => { const F = flightCfg(f); return F.dry + F.wet * f.fuel / tankOf(f); };
// the shape of the path you're on (gravity alone): periapsis and apoapsis as distances from the middle
function orbitOf(x, y, vx, vy) {
  const mu = CFG.rocket.flight.mu, dx = x - DISK.cx, dy = y - DISK.cy, r = Math.hypot(dx, dy), v2 = vx * vx + vy * vy;
  const eps = v2 / 2 - mu / r, h = dx * vy - dy * vx, rv = dx * vx + dy * vy;
  const ex = ((v2 - mu / r) * dx - rv * vx) / mu, ey = ((v2 - mu / r) * dy - rv * vy) / mu, e = Math.hypot(ex, ey);
  const pe = h * h / mu / (1 + e);
  if (eps >= 0) return { escape: true, pe, e, ex, ey };
  const a = -mu / (2 * eps);
  return { escape: false, pe, ap: a * (1 + e), e, ex, ey, period: 2 * Math.PI * Math.sqrt(a * a * a / mu) };
}
// ---------- flying over a world, and the Moon's pull ----------
// The space round the worlds is seen side-on, but each world's disc is its ground seen from above. So a rocket that
// crosses a rim inward hasn't hit anything: it's now over that map, high up (`h`, shown by its shadow), coming down
// under that world's gravity while it keeps moving across the ground. Where h reaches 0 it touches down: gently, it
// lands; too fast, it crashes. Over the Moon it flies in the Moon's own frame (grid tiles gx, gy), so it stays over
// the same ground as the Moon goes round. Leaving a disc's edge outward puts it back in space.
const FLY_HOME = 1, FLY_MOON = 2;
const moonMu = () => CFG.rocket.flight.moonG * MOON.r * MOON.r;
const homeG = () => CFG.rocket.flight.homeG;
// One small step (h seconds from time t) of a rocket, or of the path ahead. tx, ty: the engine's push across the
// ground or through space; tl: its lift (used only over a world). s.m is its mass. Returns 'touch' when it reaches the ground.
function flyStep(s, h, t, tx, ty, tl) {
  const F = CFG.rocket.flight;
  if (s.over === FLY_MOON) {
    const M = moonAt(t + h);
    if (s.landed) {
      if (tl > F.moonG) { s.landed = false; s.vh = 0; }
      else { [s.x, s.y] = gridToWorldAt(s.gx, s.gy, M); s.vx = M.vx; s.vy = M.vy; return null; }
    }
    // No air on the Moon to stop you sliding across it, and seen from above every push of the engine is partly sideways.
    // So a burning engine's side jets hold it steady: its speed across the ground bleeds away, the faster the harder it
    // burns, and low down (under holdH) most of its push lifts. Coasting, it keeps its speed. To leave, climb past moonTop.
    const low = s.h < F.holdH ? 0.2 + 0.8 * Math.max(0, s.h) / F.holdH : 1;
    const ax = (tx * M.c + ty * M.s) * low, ay = (-tx * M.s + ty * M.c) * low;   // the push, in the Moon's frame
    if (tl > 0) { const d = Math.exp(-F.moonHold * tl * h); s.gvx *= d; s.gvy *= d; }
    s.gvx += ax * h; s.gvy += ay * h;
    // the Moon settles you in (made easy on purpose): your slide across it fades (moonDrag), and you sink no faster
    // than moonG / moonSink (2.5), so coming in over it at a sensible speed you drift down and land by yourself
    const dg = Math.exp(-F.moonDrag * h); s.gvx *= dg; s.gvy *= dg;
    s.gx += s.gvx * h; s.gy += s.gvy * h;
    let av = tl - F.moonG;
    if (s.vh < 0) av -= s.vh * F.moonSink;
    s.vh += av * h; s.h += s.vh * h;
    const lx = s.gx - moonGridX, ly = s.gy - moonGridY;
    s.x = M.x + lx * M.c - ly * M.s; s.y = M.y + lx * M.s + ly * M.c;
    const ux = s.gvx - M.w * ly, uy = s.gvy + M.w * lx;                  // (the ground turns slowly with the Moon)
    s.vx = M.vx + ux * M.c - uy * M.s; s.vy = M.vy + ux * M.s + uy * M.c;
    if (s.h <= 0) return 'touch';
    if (lx * lx + ly * ly > (MOON.r - 0.75) ** 2 && lx * s.gvx + ly * s.gvy > 0) { s.over = 0; return null; }   // off its edge: space again
    if (s.h > F.moonTop && s.vh > 0) {                                  // climbed clear of the Moon: out into space just past its rim, flying away
      const d = Math.hypot(lx, ly), wx = d > 1 ? lx / d : M.c, wy = d > 1 ? ly / d : M.s;   // (from its middle: out along the Moon's own x)
      const ox = wx * M.c - wy * M.s, oy = wx * M.s + wy * M.c, up = Math.max(s.vh, 2);
      s.x = M.x + ox * (MOON.r + 1); s.y = M.y + oy * (MOON.r + 1); s.vx += ox * up; s.vy += oy * up; s.over = 0;
    }
    return null;
  }
  if (s.over === FLY_HOME) {
    const g = homeG();
    if (s.landed) { if (tl <= g) return null; s.landed = false; s.vh = 0; }
    const dens = Math.exp(-Math.max(0, s.h) / F.scaleH), v = Math.hypot(s.vx, s.vy), S = s.ship ? CFG.warship.flight : F;
    let ax = tx, ay = ty;
    if (s.ship && s.h < 10) { const k = 0.25 + 0.075 * Math.max(0, s.h); ax *= k; ay *= k; }   // a warship near the ground: its drive mostly lifts
    if (v > 0) { const d = F.drag * S.airBrake * dens * v / s.m; ax -= s.vx * d; ay -= s.vy * d; }
    s.vx += ax * h; s.vy += ay * h; s.x += s.vx * h; s.y += s.vy * h;
    let av = tl - g;
    if (s.vh < 0) av -= s.vh * S.sink * dens;                           // coming down, the air holds it back
    s.vh += av * h; s.h += s.vh * h;
    if (s.h <= 0) return 'touch';
    const dx = s.x - DISK.cx, dy = s.y - DISK.cy;
    if (dx * dx + dy * dy > DISK.R * DISK.R && dx * s.vx + dy * s.vy > 0) s.over = 0;   // past the rim: in space
    return null;
  }
  // out in space: both worlds pull, and there's air just over your world's rim
  const [gx, gy, r] = gravityAt(s.x, s.y), M = moonAt(t), mx = M.x - s.x, my = M.y - s.y, md = Math.max(1, Math.hypot(mx, my));
  const gm = moonMu() / (md * md);
  let ax = gx + mx / md * gm + tx, ay = gy + my / md * gm + ty;
  const v = Math.hypot(s.vx, s.vy), air = airAt(r);
  if (air > 0 && v > 0) { const d = F.drag * air * v / s.m; ax -= s.vx * d; ay -= s.vy * d; }
  s.vx += ax * h; s.vy += ay * h; s.x += s.vx * h; s.y += s.vy * h;
  const dx = s.x - DISK.cx, dy = s.y - DISK.cy, rr = Math.hypot(dx, dy);
  if (rr < DISK.R && dx * s.vx + dy * s.vy < 0) {                       // over your world's ground again, high up
    s.over = FLY_HOME; s.h = F.entryH; s.vh = (dx * s.vx + dy * s.vy) / rr * F.entrySink;
    return null;
  }
  const M2 = moonAt(t + h), ex = s.x - M2.x, ey = s.y - M2.y;
  if (ex * ex + ey * ey < (MOON.r - 0.75) ** 2) {                       // over the Moon's ground
    const rvx = s.vx - M2.vx, rvy = s.vy - M2.vy, rd = Math.max(1e-6, Math.hypot(ex, ey));
    s.over = FLY_MOON; s.h = F.entryH; s.vh = Math.min(0, (ex * rvx + ey * rvy) / rd) * F.entrySink;
    const lx = ex * M2.c + ey * M2.s, ly = -ex * M2.s + ey * M2.c, ux = rvx * M2.c + rvy * M2.s, uy = -rvx * M2.s + rvy * M2.c;
    s.gx = moonGridX + lx; s.gy = moonGridY + ly; s.gvx = ux + M2.w * ly; s.gvy = uy - M2.w * lx;
  }
  return null;
}
// how a touchdown goes: 'ok', 'fast' (too quick across the ground or down onto it) or 'water'
// the safe touchdown speeds for a vehicle, on the Moon (forgiving) or at home
function landOf(f, moon) { const L = flightCfg(f).land, k = moon ? CFG.rocket.flight.moonLand : 1; return { v: L.v * k, vh: L.vh * k, close: L.close }; }
function touchKind(s) {
  const L = flightCfg(s).land, hs = s.over === FLY_MOON ? Math.hypot(s.gvx, s.gvy) : Math.hypot(s.vx, s.vy);
  const k = s.over === FLY_MOON ? CFG.rocket.flight.moonLand : 1;   // (the Moon forgives a harder touchdown)
  if (hs > L.v * k || -s.vh > L.vh * k) return 'fast';
  if (s.over === FLY_HOME && !s.ship && biome[idx(clamp(Math.floor(s.x), 0, W - 1), clamp(Math.floor(s.y), 0, DISK_H - 1))] === OCEAN) return 'water';
  return 'ok';
}
// Over the Moon and slow enough across (any height), a rocket can just settle where it is: Space, like a truck
function canMoonSettle(f) {
  return !!f && !f.ship && !f.done && !f.landed && f.over === FLY_MOON && Math.hypot(f.gvx, f.gvy) <= CFG.rocket.flight.moonSettleV;
}
function touchDown(f) {
  const moon = f.over === FLY_MOON, kind = touchKind(f);
  const at = moon ? [f.gx, f.gy] : [f.x, f.y];                         // (a spot on the Moon is one of its tiles)
  if (f.ship) return shipTouch(f, moon, kind, at);
  if (kind !== 'ok') {
    floatSpace(f.x, f.y, 'Rocket lost', '#ff7a6b');
    tell(f.player ?? 0, kind === 'water' ? `Rocket ${f.n} came down in the ocean and sank.` : `Rocket ${f.n} hit the ground too fast${moon ? ' on the Moon' : ''} and was lost.`);
    game.blasts.push({ x: at[0], y: at[1], t: 0, R: 2.5, life: 1.1, big: false, seed: (at[0] * 31 + at[1] * 17) | 0 });
    return endFlight(f);
  }
  f.landed = true; f.h = 0; f.vh = 0; f.orbit = false;
  if (moon) { f.gvx = f.gvy = 0; } else { f.vx = f.vy = 0; }
  f.trail = [[f.x, f.y]];
  floatSpace(f.x, f.y - 6, moon ? 'ON THE MOON!' : 'LANDED', '#f2c14e');
  asPlayer(f.player ?? 0, () => settleRocket(f, moon));
}
// A rocket down on the ground: on free land its settlers found a colony, with a launch pad where it stands and a
// supply shuttle to the pad it left from; on your own land they join that country. Anywhere else they stay aboard.
function settleRocket(f, moon) {
  const x = Math.floor(moon ? f.gx : f.x), y = Math.floor(moon ? f.gy : f.y), i = idx(clamp(x, 0, W - 1), clamp(y, 0, H - 1));
  const there = countryAt(i), where = moon ? ' on the Moon' : '';
  if (there && there.player === PID) {
    if (f.crew) {
      there.people += f.crew; for (const r in f.kit) there.res[r] += f.kit[r];
      toast(`Rocket ${f.n} landed${where}: its ${f.crew} settlers joined ${there.short}.`);
      f.crew = 0; f.kit = { wood: 0, stone: 0, iron: 0 };
    } else toast(`Rocket ${f.n} landed${where}, in ${there.short}.`);
    return;
  }
  if (rivalAt(i, PID) || f.crew < 2) {
    toast(`Rocket ${f.n} landed${where}${rivalAt(i, PID) ? ', on land that isn\'t yours: its settlers stay aboard' : ''}.${f.fuel > 1 ? ' Light the engine to take off again.' : ''}`);
    return;
  }
  const home = f.pad != null && buildingAt(f.pad) && buildingAt(f.pad).type === 'pad' && isMine(f.pad) ? f.pad : null;
  arriveAs({ tx: x + 0.5, ty: y + 0.5, x: x + 0.5, y: y + 0.5, n: f.crew, kit: f.kit, player: f.player ?? 0, kind: 'rocket', home, rocket: true });
  endFlight(f);                                    // (the rocket stays as its pad's first shuttle)
  if (moon && (f.player ?? 0) === ME && countryAt(i)) viewMoonAt(x + 0.5, y + 0.5);
  // (the one who landed: the HUD, menus and build bar switch to the colony just founded, as a boat's or truck's does)
  if ((f.player ?? 0) === ME) { const c = countryAt(i); if (c && c.player === ME) game.active = c.id; }
}
// (screen only, for the one who landed) lock the view onto the Moon, centred on a spot of its ground (grid tiles)
function viewMoonAt(gx, gy) {
  stopFollow(); cam.anim = null; camRide = null;
  followBody('moon', { zoom: Math.max(cam.zoom, 8), quiet: true });
  cam.offX = gx - moonGridX; cam.offY = gy - moonGridY;
  applyFollow();
}
function stepFlight(f, dt) {
  const F = flightCfg(f), k = f.in || 0;          // its pilot's keys (see feedSteer)
  if (k & IN.max) f.throttle = 1;
  if (k & IN.up) f.throttle = Math.min(1, f.throttle + F.throttleRate * dt);
  if (k & IN.down) f.throttle = Math.max(0, f.throttle - F.throttleRate * dt);
  f.a += ((k & IN.right ? 1 : 0) - (k & IN.left ? 1 : 0)) * F.turn * dt;
  const n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n, tank = tankOf(f);
  for (let j = 0; j < n && !f.done; j++) {
    f.m = rocketMass(f);
    let thrust = f.fuel > 0 && f.engine ? F.thrust * f.throttle : 0;
    const burn = thrust / F.ve / F.wet * tank * h * (f.over === FLY_MOON ? F.moonBurn : 1);   // fuel thrown out: mass flow = thrust / exhaust speed (over the Moon the engine runs gentle)
    if (burn > f.fuel) { thrust *= f.fuel / burn; f.fuel = 0; } else f.fuel -= burn;
    f.burning = thrust > 0;
    const acc = thrust / f.m, was = f.over;
    // over the Moon the engine is throttled to its weak gravity: full throttle lifts at moonLift x its pull (a quarter
    // hovers), and pushes across the ground at only moonPush of its strength. Else even a touch of throttle shot it up.
    const moon = f.over === FLY_MOON, frac = thrust > 0 ? acc / (F.thrust / f.m) : 0;
    const push = moon ? acc * F.moonPush : acc, lift = !f.over ? 0 : moon ? frac * F.moonLift * F.moonG : acc * F.lift;
    const ev = flyStep(f, h, game.time - dt + j * h, Math.cos(f.a) * push, Math.sin(f.a) * push, lift);
    if (!f.landed) f.t += h;
    if (ev === 'touch') { touchDown(f); continue; }
    if (was && !f.over) f.left = true;
    if (f.over === FLY_MOON && was !== FLY_MOON) { f.trail = []; floatSpace(f.x, f.y - 6, 'OVER THE MOON', '#cfd6e0'); }
    if (!f.over && Math.hypot(f.x - DISK.cx, f.y - DISK.cy) > DISK.R * F.lost) { endFlight(f); tell(f.player ?? 0, 'The rocket drifted off into deep space.'); return; }
  }
  if (f.landed || f.done) return;
  if (f.over !== FLY_MOON) {                                   // (over the Moon, its trail would smear as the Moon moves)
    const last = f.trail[f.trail.length - 1];
    if (!last || Math.hypot(f.x - last[0], f.y - last[1]) > 3) { f.trail.push([f.x, f.y]); if (f.trail.length > 1500) f.trail.shift(); }
  }
  if (f.over) { f.orbit = false; return; }
  const Mn = moonAt(game.time);                 // (by the Moon its pull bends the path: not an orbit of your world)
  if (Math.hypot(f.x - Mn.x, f.y - Mn.y) < MOON.r * 4) { f.orbit = false; return; }
  const o = orbitOf(f.x, f.y, f.vx, f.vy), r = Math.hypot(f.x - DISK.cx, f.y - DISK.cy), safe = DISK.R + F.atm;
  const inOrbit = !o.escape && r > safe && o.pe > safe;
  if (inOrbit && !f.orbit) {
    f.orbit = true;
    if (!f.everOrbit) { f.everOrbit = true; floatSpace(f.x, f.y - 6, 'IN ORBIT!', '#f2c14e'); tell(f.player ?? 0, `${vName(f)} is in orbit: ${Math.round(o.pe - DISK.R)} to ${Math.round(o.ap - DISK.R)} tiles above the rim, once round every ${Math.round(o.period)} s.`); }
  } else if (!inOrbit) f.orbit = false;
}
function endFlight(f) {
  f.done = true;
  if (game.flying === f) game.flying = null;
}
// where a rocket is drawn: carried on between sim steps at its own speed, so it glides (one parked on the Moon goes round with it)
const rocketSize = z => Math.max(z * 4, 26);   // a rocket and its pad span 4 tiles (never under 26 px)
const shownFlight = f => f.done || (f.landed && f.over !== FLY_MOON) ? [f.x, f.y] : [f.x + f.vx * lead, f.y + f.vy * lead];
function flightStatus(f) {
  const F = CFG.rocket.flight, r = Math.hypot(f.x - DISK.cx, f.y - DISK.cy), o = orbitOf(f.x, f.y, f.vx, f.vy);
  if (f.landed) return f.over === FLY_MOON ? 'On the Moon' : f.left ? 'Landed' : 'On the pad';
  if (f.over === FLY_MOON) return 'Over the Moon';
  if (f.over) return f.left ? 'Coming down' : 'Climbing';
  { const M = moonAt(game.time); if (Math.hypot(f.x - M.x, f.y - M.y) < MOON.r * 4) return 'Near the Moon'; }
  if (f.orbit) return 'In orbit';
  if (o.escape) return 'Escaping the world';
  if (r < DISK.R + F.atm) return 'In the upper air';
  return o.pe < DISK.R ? 'Falling back' : 'Coasting';
}
// The path ahead with the engine off, until it touches down, leaves, or comes round once. Points over the Moon are
// placed on the Moon where it will be then (`ghost`), or, flying over it now, given as its tiles (`grid`).
function predictPath(f) {
  const s = { x: f.x, y: f.y, vx: f.vx, vy: f.vy, over: f.over || 0, h: f.h || 0, vh: f.vh || 0, gx: f.gx, gy: f.gy, gvx: f.gvx, gvy: f.gvy, landed: false, m: rocketMass(f), ship: !!f.ship };
  const pts = [], grid = s.over === FLY_MOON;
  let t = game.time, ang = 0, prev = Math.atan2(s.y - DISK.cy, s.x - DISK.cx), ghost = null, entry = null;
  const put = () => pts.push(s.over === FLY_MOON ? (grid ? [s.gx, s.gy] : gridToWorldAt(s.gx, s.gy, ghost)) : [s.x, s.y]);
  for (let k = 0; k < 4000; k++) {
    const h = s.over ? 0.1 : 0.2, was = s.over;
    const ev = flyStep(s, h, t, 0, 0, 0);
    t += h;
    if (s.over === FLY_MOON && was !== FLY_MOON && !grid) ghost = moonAt(t);
    if (grid && s.over !== FLY_MOON) return { pts, end: 'away', grid };       // flies off the Moon's edge
    // from space, where it comes down over a world's rim: re-entry at home, arrival on the Moon. The path goes on over
    // the ground from there, to where it touches down (`entry` marks the spot, and `first` the point it is at)
    if (!was && s.over) { put(); entry = { first: pts.length - 1, t: t - game.time, moon: s.over === FLY_MOON }; continue; }
    if (entry && was && !s.over) { put(); return { pts, end: 'skip', entry, grid, ghost, t: t - game.time }; }   // too fast: back out to space
    if (k % 3 === 0) put();
    if (ev === 'touch') {
      put();
      const across = s.over === FLY_MOON ? Math.hypot(s.gvx, s.gvy) : Math.hypot(s.vx, s.vy);
      return { pts, end: 'land', kind: touchKind(s), across, down: Math.max(0, -s.vh), entry, grid, ghost, t: t - game.time };
    }
    if (!s.over) {
      const a = Math.atan2(s.y - DISK.cy, s.x - DISK.cx);
      let da = a - prev; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
      ang += da; prev = a;
      if (Math.abs(ang) > 2 * Math.PI) return { pts, end: 'loop', grid, ghost };
      if (Math.hypot(s.x - DISK.cx, s.y - DISK.cy) > DISK.R * 12) return { pts, end: 'away', grid, ghost };
    }
  }
  return { pts, end: 'more', grid, ghost };
}
// the air: a thin blue halo round the rim, fading out where the air ends
function drawAtmosphere(z) {
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  const F = CFG.rocket.flight, [sx, sy] = toScreen(DISK.cx, DISK.cy), R = (DISK.R - 0.75) * z, A = (DISK.R + F.atm) * z;   // (from the ground's cut edge)
  if (A - R < 3) return;
  const g = ctx.createRadialGradient(sx, sy, R, sx, sy, A);
  g.addColorStop(0, 'rgba(150,200,255,0.30)'); g.addColorStop(0.3, 'rgba(130,180,255,0.12)'); g.addColorStop(1, 'rgba(110,160,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(sx, sy, A, 0, Math.PI * 2); ctx.arc(sx, sy, R, 0, Math.PI * 2, true); ctx.fill('evenodd');
}
// ---------- rocket effects: flames, smoke, launch billows, Moon dust, steering puffs, venting ----------
// All drawn on this screen only (they never touch the shared world): a list of soft puffs, each in world tiles,
// or in the Moon's tiles (m) so dust stays on its ground as it goes round.
const RFX = { list: [], last: 0 };
function puff(x, y, vx, vy, life, r0, r1, col, a, o = {}) {
  if (RFX.list.length > 1800) return;
  RFX.list.push({ x, y, vx, vy, t: 0, life, r0, r1, col, a, drag: o.drag ?? 1.2, rise: o.rise || 0, hot: o.hot || 0, m: !!o.m });
}
const frnd = (a, b) => a + Math.random() * (b - a);
// air round a rocket, 0..1 (smoke only shows where there's air to carry it)
function airAround(f) {
  if (f.over === FLY_MOON) return 0;
  if (f.over) return Math.exp(-Math.max(0, f.h || 0) / CFG.rocket.flight.scaleH);
  return airAt(Math.hypot(f.x - DISK.cx, f.y - DISK.cy));
}
// what a rocket throws off this frame
function rocketEmit(f, z, dt) {
  const size = rocketSize(z), sc = size / (4 * z), fx = Math.cos(f.a), fy = Math.sin(f.a), nx = -fy, ny = fx;
  const [px, py] = shownFlight(f), tail = size * 0.42 / z, bx = px - fx * tail, by = py - fy * tail;
  const air = airAround(f), thr = f.burning ? f.throttle : 0, rate = (r) => { let n = r * dt; let k = Math.floor(n); if (Math.random() < n - k) k++; return k; };
  if (thr > 0) {
    // the fire: sparks thrown out of each engine bell, in the size the rocket is drawn (bigger the higher it is over a map)
    const big = size * (1 + (f.over ? clamp(f.h || 0, 0, 90) : 0) / 90), L = rocketFire(px, py, fx, fy, big, z, thr, air, f.vx, f.vy, dt);
    // exhaust smoke: thick, white and billowing low down, thinning out with the air. Born at the end of the flame and
    // left where it was made, so the rocket draws a trail of smoke behind it through the sky until the air runs out.
    for (let k = rate(110 * thr * Math.min(1, air * 2)); k > 0; k--) {
      const d = L * frnd(0.55, 0.95), s = frnd(4, 9) * sc, j = frnd(-1, 1) * 4.5 * sc, j2 = frnd(-1, 1) * 4.5 * sc;
      puff(bx - fx * d + nx * frnd(-0.3, 0.3) * sc, by - fy * d + ny * frnd(-0.3, 0.3) * sc, -fx * s + nx * j + fx * j2 * 0.3 + f.vx * 0.06, -fy * s + ny * j + fy * j2 * 0.3 + f.vy * 0.06,
        frnd(5, 8), 0.5 * sc, frnd(2.2, 3.6) * sc, frnd(205, 242), 0.7 * Math.min(1, air * 2.5), { hot: 0.1, drag: 1.4 });
    }
    // lifting off its pad: clouds blast out sideways through the flame trench and roll across the ground, with sparks at ignition
    if (f.over === FLY_HOME && !f.left && (f.h || 0) < 14) {
      const near = 1 - (f.h || 0) / 14, gx = f.pad != null ? f.pad % W + 0.5 : px, gy = f.pad != null ? ((f.pad / W) | 0) + 0.5 + 1.2 * sc : py;
      for (let k = rate(150 * thr * near); k > 0; k--) {
        const side = Math.random() < 0.5 ? -1 : 1, s = frnd(12, 34) * sc;
        puff(gx + side * frnd(0.5, 1.5) * sc, gy + frnd(-0.4, 0.4) * sc, side * s, frnd(-4, 2) * sc, frnd(5, 9), 0.9 * sc, frnd(4, 7) * sc, frnd(215, 245), 0.8,
          { hot: 0.12, drag: 1.1, rise: -0.25 * sc });
      }
      if ((f.h || 0) < 2) for (let k = rate(120 * thr), side; k > 0; k--) {
        side = Math.random() < 0.5 ? -1 : 1;
        const v = frnd(25, 60) * sc;
        FIRE.list.push({ x: gx + side * 0.8 * sc, y: gy, vx: side * v, vy: frnd(-0.4, 0.2) * v, t: 0, life: frnd(0.25, 0.6), r: 0.12 * sc, vac: 0 });
      }
    }
    // low over the Moon: the engine blasts the dust out in a ring under it (no air: it flies and falls, no smoke)
    if (f.over === FLY_MOON && (f.h || 0) < 20) {
      const near = 1 - (f.h || 0) / 20;
      for (let k = rate(170 * Math.max(thr, 0.35) * near); k > 0; k--) {
        const ang = Math.random() * Math.PI * 2, s = frnd(8, 20) * sc;
        puff(f.gx + Math.cos(ang) * 0.6 * sc, f.gy + Math.sin(ang) * 0.6 * sc, Math.cos(ang) * s, Math.sin(ang) * s, frnd(1, 2),
          0.4 * sc, frnd(1.4, 2.4) * sc, frnd(150, 180), 0.7, { m: true, drag: 2 });
      }
    }
  }
  // steering: puffs from the jets by the nose, out the side away from the turn
  const turn = ((f.in || 0) & IN.right ? 1 : 0) - ((f.in || 0) & IN.left ? 1 : 0);
  if (turn && !f.landed) {
    const tip = size * 0.36 / z, tx = px + fx * tip, ty = py + fy * tip;
    for (let k = rate(30); k > 0; k--) {
      const s = frnd(5, 9) * sc;
      puff(tx - nx * turn * 0.25 * sc, ty - ny * turn * 0.25 * sc, -nx * turn * s + f.vx, -ny * turn * s + f.vy, frnd(0.35, 0.6), 0.12 * sc, 0.6 * sc, 240, 0.8, { drag: 3 });
    }
    const bt = size * 0.3 / z, ux = px - fx * bt, uy = py - fy * bt;   // and the jets by the tail, out the other side
    for (let k = rate(30); k > 0; k--) {
      const s = frnd(5, 9) * sc;
      puff(ux + nx * turn * 0.25 * sc, uy + ny * turn * 0.25 * sc, nx * turn * s + f.vx, ny * turn * s + f.vy, frnd(0.35, 0.6), 0.12 * sc, 0.6 * sc, 240, 0.8, { drag: 3 });
    }
  }
}
// a rocket waiting on its pad vents white vapour off its side, now and then (fuelling, more once it's full)
function padVent(b, z, dt, ready) {
  const size = rocketSize(z), sc = size / (4 * z), x = b.i % W + 0.5 + (37 - 32) / 64 * size / z, y = ((b.i / W) | 0) + 0.5 + (24 - 32) / 64 * size / z;
  if (Math.random() < dt * (ready ? 5 : 2)) puff(x, y, frnd(2, 4) * sc, frnd(-1.5, 0.5) * sc, frnd(0.8, 1.5), 0.08 * sc, 0.45 * sc, 245, 0.45, { drag: 1.5 });
}
// The fire: hot sparks thrown out of the engine bells, each in world tiles with the rocket's own speed added (so the
// flame stays on the rocket), fading white, yellow, orange, red; blue-white out of the air. Drawn into a coarse layer
// so it stays pixel art. Screen-only, like the smoke.
const FIRE = { list: [], noz: [] }, FIRE_AIR = ['#fffdf2', '#fff3b8', '#ffd86a', '#ffae3c', '#f77a2c', '#d8462a', '#8a2a1c'],
  FIRE_VAC = ['#ffffff', '#f0f8ff', '#d4e8ff', '#a9cbff', '#8aa4ff', '#6a70e0', '#3a3a8a'];
const ENGINES = [-3, 0, 3];   // the Steel Ship's engine bells: pixels across its 64-pixel box, at row 56
// throw out this frame's sparks for one rocket (centre px,py in tiles, nose along fx,fy, drawn `size` px); the flame's length in tiles
function rocketFire(px, py, fx, fy, size, z, thr, air, vx, vy, dt) {
  const s = size / 64, vac = 1 - air, nx = -fy, ny = fx, L = (16 + 30 * thr) * 1.8 * (1 + vac * 0.3) * s / z, life = 0.24, sp = L / life;
  const tail = 24 * s / z, w = 6 * s / z;
  for (const e of ENGINES) {
    const ex = px - fx * tail + nx * e * s / z, ey = py - fy * tail + ny * e * s / z;
    FIRE.noz.push({ x: ex, y: ey, fx, fy, L, w, thr, air });
    let n = 420 * thr * dt, k = Math.floor(n); if (Math.random() < n - k) k++;
    for (; k > 0 && FIRE.list.length < 2000; k--) {
      const j = frnd(-0.5, 0.5) * w, spread = frnd(-1, 1) * (0.1 + 0.25 * vac), v = sp * frnd(0.75, 1.1);
      const pvx = (-fx + nx * spread) * v + vx, pvy = (-fy + ny * spread) * v + vy, u = Math.random() * dt;   // (born somewhere in this frame: a steady stream, not clumps)
      FIRE.list.push({ x: ex + nx * j + (pvx - vx) * u, y: ey + ny * j + (pvy - vy) * u, vx: pvx, vy: pvy,
        t: u / life, life: life * frnd(0.7, 1.25), r: w * frnd(0.32, 0.55) * (1 + vac * 0.2), vac });
    }
  }
  return L;
}
const fireBuf = document.createElement('canvas'), fireG = fireBuf.getContext('2d');
function drawFire(z, dt) {
  for (const p of FIRE.list) { p.t += dt / p.life; p.x += p.vx * dt; p.y += p.vy * dt; }
  FIRE.list = FIRE.list.filter(p => p.t < 1);
  const noz = FIRE.noz; FIRE.noz = [];
  if (!FIRE.list.length && !noz.length) return;
  const toScreen = toScreenRaw;
  ctx.globalCompositeOperation = 'lighter';         // a soft glow round each engine
  for (const n of noz) {
    const [cx, cy] = toScreen(n.x - n.fx * n.L * 0.35, n.y - n.fy * n.L * 0.35), R = n.L * z * (0.7 + 0.1 * Math.random());
    if (cx < -R || cy < -R || cx > cw + R || cy > ch + R) continue;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
    g.addColorStop(0, n.air > 0.4 ? `rgba(255,170,70,${0.3 * n.thr})` : `rgba(150,185,255,${0.25 * n.thr})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  const k = Math.max(1, Math.round(rocketSize(z) / 48)), bw = Math.ceil(cw / k) + 1, bh = Math.ceil(ch / k) + 1, b = fireG;
  if (fireBuf.width !== bw || fireBuf.height !== bh) { fireBuf.width = bw; fireBuf.height = bh; } else b.clearRect(0, 0, bw, bh);
  b.globalCompositeOperation = 'lighter';
  let any = false;
  for (const p of FIRE.list) {
    const [sx, sy] = toScreen(p.x, p.y), r = Math.max(0.7, p.r * z * (1 + p.t * 1.6) / k);
    if (sx < -40 || sy < -40 || sx > cw + 40 || sy > ch + 40) continue;
    const pal = p.vac > 0.8 ? FIRE_VAC : FIRE_AIR;   // (blue only once the air is almost gone)
    b.globalAlpha = p.t < 0.6 ? 0.55 : 0.55 * (1 - p.t) / 0.4;
    b.fillStyle = pal[Math.min(pal.length - 1, Math.floor(p.t * pal.length))];
    b.beginPath(); b.arc(sx / k, sy / k, r, 0, Math.PI * 2); b.fill(); any = true;
  }
  b.globalAlpha = 1;
  for (const n of noz) {                            // a white-hot core in each bell, with shock diamonds in thick air
    const [cx, cy] = toScreen(n.x, n.y), len = n.L * z * 0.32 / k, hw = n.w * z * 0.42 / k, X = cx / k, Y = cy / k;
    const [tx, ty] = toScreen(n.x - n.fx, n.y - n.fy), dl = Math.hypot(tx - cx, ty - cy) || 1, ex = (tx - cx) / dl, ey = (ty - cy) / dl, ax = -ey, ay = ex;
    b.fillStyle = n.air > 0.4 ? '#fffbe6' : '#ffffff';
    b.beginPath(); b.moveTo(X - ax * hw, Y - ay * hw); b.lineTo(X + ex * len, Y + ey * len); b.lineTo(X + ax * hw, Y + ay * hw); b.closePath(); b.fill();
    if (n.air > 0.3 && n.thr > 0.6) for (let q = 1; q <= 3; q++) {
      const d = n.L * z * (0.3 + 0.16 * q) / k, r = Math.max(0.6, n.w * z * (0.38 - q * 0.07) / k) * (0.85 + 0.3 * Math.random()), dx = X + ex * d, dy = Y + ey * d;
      b.globalAlpha = 0.9 - q * 0.18; b.fillStyle = '#fffef0';
      b.beginPath(); b.moveTo(dx + ex * r * 1.6, dy + ey * r * 1.6); b.lineTo(dx + ax * r, dy + ay * r); b.lineTo(dx - ex * r * 1.6, dy - ey * r * 1.6); b.lineTo(dx - ax * r, dy - ay * r); b.closePath(); b.fill();
    }
    b.globalAlpha = 1; any = true;
  }
  b.globalCompositeOperation = 'source-over';
  if (!any) return;
  const sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = false;
  ctx.drawImage(fireBuf, 0, 0, bw * k, bh * k);
  ctx.imageSmoothingEnabled = sm;
}
function stepRfx() {
  const now = performance.now(), dt = RFX.last ? Math.min(0.1, (now - RFX.last) / 1000) : 0;
  RFX.last = now;
  for (const p of RFX.list) {
    p.t += dt / p.life;
    const k = Math.exp(-p.drag * dt);
    p.vx *= k; p.vy = p.vy * k + p.rise * dt * 4;
    p.x += p.vx * dt; p.y += p.vy * dt;
  }
  RFX.list = RFX.list.filter(p => p.t < 1);
  return dt;
}
function drawRfx(z) {
  for (const p of RFX.list) {
    const [sx, sy] = p.m ? toScreenRaw(...moonToWorld(p.x, p.y)) : toScreenRaw(p.x, p.y);
    const e = 1 - (1 - p.t) ** 4, r = (p.r0 + (p.r1 - p.r0) * e) * z;   // (billows out fast, then hangs)
    if (sx < -r || sy < -r || sx > cw + r || sy > ch + r) continue;
    const a = p.a * (1 - p.t) ** 1.3 * Math.min(1, p.t * 12);
    const hot = p.t < p.hot ? 1 - p.t / p.hot : 0, c = p.col;   // fresh exhaust smoke glows orange for a moment
    const R = Math.round(c + (255 - c) * hot), G = Math.round(c + (170 - c) * hot), B = Math.round(c + (90 - c) * hot);
    if (r > 5) {                                   // a shaded underside, so the clouds look round and heavy
      ctx.fillStyle = `rgba(${c - 70},${c - 66},${c - 60},${(a * 0.5).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(sx + r * 0.16, sy + r * 0.22, r * 0.92, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = `rgba(${R},${G},${B},${a.toFixed(3)})`;
    ctx.beginPath(); ctx.arc(sx, sy, Math.max(0.8, r), 0, Math.PI * 2); ctx.fill();
    if (r > 4) {                                   // a lit top on the bigger puffs, so they read as round clouds
      ctx.fillStyle = `rgba(255,255,255,${(a * 0.35).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(sx - r * 0.25, sy - r * 0.3, r * 0.55, 0, Math.PI * 2); ctx.fill();
    }
  }
}
// The flame, in the rocket's own frame (nose up, the box `size` across): a bright core, an orange body and a soft glow;
// in thick air it's tight with shock diamonds in it, in vacuum it fans out into a wide pale plume. The two
// boosters burn beside it, smaller.
function drawFlame(size, thr, air) {
  const vac = 1 - air, t = performance.now() / 1000;
  const flick = () => 0.88 + Math.random() * 0.24;
  const one = (x0, w0, L, core) => {
    const y0 = size * 0.375, spread = w0 * (1 + vac * 2.2);
    ctx.globalCompositeOperation = 'lighter';
    // glow
    const g = ctx.createRadialGradient(x0, y0 + L * 0.25, 0, x0, y0 + L * 0.25, L * 0.75);
    g.addColorStop(0, `rgba(255,170,80,${0.35 * thr})`); g.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x0, y0 + L * 0.25, L * 0.75, 0, Math.PI * 2); ctx.fill();
    // body: orange in air, pale blue-white in vacuum
    const b = ctx.createLinearGradient(0, y0, 0, y0 + L);
    b.addColorStop(0, vac > 0.5 ? 'rgba(220,235,255,0.9)' : 'rgba(255,200,90,0.95)');
    b.addColorStop(0.45, vac > 0.5 ? 'rgba(150,180,255,0.45)' : 'rgba(255,120,40,0.75)');
    b.addColorStop(1, 'rgba(255,80,30,0)');
    ctx.fillStyle = b;
    ctx.beginPath(); ctx.moveTo(x0 - w0 / 2, y0);
    ctx.quadraticCurveTo(x0 - spread, y0 + L * 0.45, x0, y0 + L);
    ctx.quadraticCurveTo(x0 + spread, y0 + L * 0.45, x0 + w0 / 2, y0); ctx.closePath(); ctx.fill();
    // core
    const cl = L * (0.35 + 0.15 * air);
    ctx.fillStyle = 'rgba(255,250,225,0.95)';
    ctx.beginPath(); ctx.moveTo(x0 - w0 * 0.32, y0); ctx.quadraticCurveTo(x0, y0 + cl * 1.1, x0 + w0 * 0.32, y0); ctx.closePath(); ctx.fill();
    // shock diamonds: bright knots down a hard-running flame in the air
    if (core && air > 0.3 && thr > 0.6) {
      for (let k = 1; k <= 3; k++) {
        const dy = y0 + L * (0.18 + 0.17 * k), d = w0 * (0.42 - k * 0.08) * (0.9 + 0.2 * Math.sin(t * 40 + k));
        ctx.fillStyle = `rgba(255,255,235,${0.75 - k * 0.15})`;
        ctx.beginPath(); ctx.moveTo(x0, dy - d * 1.5); ctx.lineTo(x0 + d, dy); ctx.lineTo(x0, dy + d * 1.5); ctx.lineTo(x0 - d, dy); ctx.closePath(); ctx.fill();
      }
    }
    ctx.globalCompositeOperation = 'source-over';
  };
  const L = size * (0.55 + 1.1 * thr) * (1 + vac * 0.5);
  one(-size * 0.047, size * 0.05, L * 0.75 * flick(), false);
  one(size * 0.047, size * 0.05, L * 0.75 * flick(), false);
  one(0, size * 0.14, L * flick(), true);
}
const drawRocketImg = size => {
  if (!RAS.rocket) return;
  const img = size * dpr > 70 ? RAS.rocket[0] : RAS.rocket[1], sm = ctx.imageSmoothingEnabled;
  if (PIXEL_ART.has('rocket')) ctx.imageSmoothingEnabled = size * dpr < img.width;
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.imageSmoothingEnabled = sm;
};
let flyPred = null;   // (the path drawn for the rocket you fly: only for the camera, never part of the game)
function drawFlights(z) {
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  const fdt = stepRfx(); RFX.dt = fdt;
  for (const f of game.flights) if (!f.done && !f.ship && (!f.landed || f.burning)) rocketEmit(f, z, fdt);
  drawRfx(z);
  drawFire(z, fdt);
  for (const f of game.flights) {
    if (f.done) continue;
    const mine = game.flying === f;
    if (f.trail.length > 1) {                       // where it has been
      ctx.beginPath();
      f.trail.forEach((q, k) => { const [sx, sy] = toScreen(q[0], q[1]); k ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
      const [ex, ey] = toScreen(...shownFlight(f)); ctx.lineTo(ex, ey);
      ctx.strokeStyle = mine ? 'rgba(242,193,78,0.55)' : 'rgba(242,193,78,0.25)'; ctx.lineWidth = 1.5; ctx.stroke();
    }
    if (!f.landed && (mine || f.orbit)) {          // where it is going: a dotted line
      const P = predictPath(f), at = P.grid ? (x, y) => toScreen(...moonToWorld(x, y)) : toScreen;
      const land = P.end === 'land', L = landOf(f, P.grid || !!(P.entry && P.entry.moon)), E = P.entry;
      // how the touchdown goes: green gently, gold a little too fast, red too fast (or the ocean)
      const worst = land ? Math.max(P.across / L.v, P.down / L.vh) : 0;
      const good = land && P.kind === 'ok', close = land && P.kind === 'fast' && worst <= L.close;
      const xCol = good ? '#7be08a' : close ? '#f2c14e' : '#ff7a6b';
      if (mine) flyPred = { P, f };
      if (P.ghost && mine) {                        // the Moon where it will be when you get there
        const [gx, gy] = toScreen(P.ghost.x, P.ghost.y);
        ctx.setLineDash([6, 6]); ctx.strokeStyle = 'rgba(207,214,224,0.55)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(gx, gy, MOON.r * z, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      }
      // the dots: pale blue through space; over the ground (after re-entry, or flying over it now) the colour of
      // how it will land, dark-rimmed to show on the map, and orange if it skips back out
      const spaceCol = mine ? 'rgba(200,230,255,0.85)' : 'rgba(200,230,255,0.35)';
      const groundCol = land ? (good ? 'rgba(123,224,138,0.9)' : close ? 'rgba(242,193,78,0.9)' : 'rgba(255,122,107,0.9)') : 'rgba(255,190,120,0.9)';
      const dot = mine ? 2 : 1.4, first = E ? E.first : f.over ? 0 : Infinity;
      for (let k = 0; k < P.pts.length; k += 2) {
        const [sx, sy] = at(P.pts[k][0], P.pts[k][1]), ground = k >= first;
        if (ground) { ctx.fillStyle = 'rgba(4,6,12,0.6)'; ctx.fillRect(sx - dot / 2 - 1, sy - dot / 2 - 1, dot + 2, dot + 2); }
        ctx.fillStyle = ground ? (mine ? groundCol : 'rgba(255,190,120,0.4)') : spaceCol;
        ctx.fillRect(sx - dot / 2, sy - dot / 2, dot, dot);
      }
      const label = (lines, x, y, align) => {       // a line or two of text by a mark, dark-edged to read over anything
        ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(4,6,12,0.85)';
        lines.forEach(([txt, col, small], k) => {
          ctx.font = `600 ${small ? 10 : 11}px 'Segoe UI', Arial, sans-serif`;
          const ly = y + (k - (lines.length - 1) / 2) * 13;
          ctx.strokeText(txt, x, ly); ctx.fillStyle = col; ctx.fillText(txt, x, ly);
        });
      };
      if (E && !f.over && P.pts[E.first]) {          // where it comes down over a world's rim: a glowing ring
        const [cx, cy] = at(...P.pts[E.first]), q = mine ? 7 : 4.5;
        ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(4,6,12,0.8)'; ctx.beginPath(); ctx.arc(cx, cy, q, 0, Math.PI * 2); ctx.stroke();
        ctx.lineWidth = 2.5; ctx.strokeStyle = E.moon ? '#cfd6e0' : '#ffa64d'; ctx.stroke();
        ctx.fillStyle = E.moon ? 'rgba(235,240,248,0.9)' : 'rgba(255,220,150,0.9)'; ctx.beginPath(); ctx.arc(cx, cy, q * 0.35, 0, Math.PI * 2); ctx.fill();
        if (mine) {
          const [ox, oy] = E.moon ? at(P.ghost.x, P.ghost.y) : toScreen(DISK.cx, DISK.cy), out = Math.atan2(cy - oy, cx - ox);
          label([[`${E.moon ? 'Arrival' : 'Re-entry'} in ${Math.ceil(E.t)} s`, E.moon ? '#e6ebf2' : '#ffc07a']],
            cx + Math.cos(out) * (q + 8), cy + Math.sin(out) * (q + 8), Math.cos(out) < -0.3 ? 'right' : Math.cos(out) > 0.3 ? 'left' : 'center');
        }
      }
      if (land && P.pts.length) {                   // an X where it will touch down, with how fast it will be going
        const [cx, cy] = at(...P.pts[P.pts.length - 1]), q = mine ? 8 : 5;
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(4,6,12,0.8)'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(cx - q, cy - q); ctx.lineTo(cx + q, cy + q); ctx.moveTo(cx + q, cy - q); ctx.lineTo(cx - q, cy + q); ctx.stroke();
        ctx.strokeStyle = xCol; ctx.lineWidth = 2.5; ctx.stroke(); ctx.lineCap = 'butt';
        if (mine) {
          const speeds = `across ${P.across.toFixed(1)} · falling ${P.down.toFixed(1)} (safe under ${L.v})`;
          const head = P.kind === 'water' ? 'Ocean: it would sink' : good ? `Lands gently in ${Math.ceil(P.t)} s`
            : `${close ? 'Still too fast' : 'Way too fast'}: ${Math.max(P.across, P.down).toFixed(1)}`;
          const hud = document.getElementById('flight-hud'), edge = hud && hud.style.display !== 'none' ? hud.getBoundingClientRect().left : cw, right = cx + q + 220 < edge;
          label([[head, P.kind === 'water' ? '#ff9a8a' : good ? '#7be08a' : close ? '#f2c14e' : '#ff9a8a'], [speeds, '#cfd6e0', true]],
            right ? cx + q + 6 : cx - q - 6, cy, right ? 'left' : 'right');
        }
      }
      if (P.end === 'skip' && mine && P.pts.length) {   // too fast and too shallow: the air can't hold it, and it leaves again
        const [cx, cy] = at(...P.pts[P.pts.length - 1]);
        ctx.fillStyle = '#ffa64d'; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
        label([['Skips back out to space', '#ffc07a'], ['come in steeper, or slow down', '#cfd6e0', true]], cx + 10, cy, 'left');
      }
      const o = orbitOf(f.x, f.y, f.vx, f.vy);
      if (mine && !f.over && o.e > 0.02 && Math.hypot(f.x - DISK.cx, f.y - DISK.cy) > DISK.R) {   // mark the high and low points
        const ux = o.ex / o.e, uy = o.ey / o.e;
        const marks = o.pe > DISK.R ? [['Pe', o.pe, 1]] : [];   // (a low point under the rim: it comes down first, shown by re-entry)
        if (!o.escape) marks.push(['Ap', o.ap, -1]);
        for (const [lbl, d, sgn] of marks) {
          const [mx, my] = toScreen(DISK.cx + ux * d * sgn, DISK.cy + uy * d * sgn);
          if (mx < -40 || my < -40 || mx > cw + 40 || my > ch + 40) continue;
          ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.arc(mx, my, 3.5, 0, Math.PI * 2); ctx.fill();
          ctx.font = "600 11px 'Segoe UI', Arial, sans-serif"; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(4,6,12,0.85)';
          const txt = `${lbl} ${Math.round(d - DISK.R)}`;
          ctx.strokeText(txt, mx + 6, my); ctx.fillStyle = '#fff'; ctx.fillText(txt, mx + 6, my);
        }
      }
    }
    const [sx, sy] = toScreen(...shownFlight(f)), hgt = f.over ? clamp(f.h || 0, 0, 90) : 0;   // (drawn no higher than 90 up)
    const size = rocketSize(z) * (1 + hgt / 90), rot = f.a + Math.PI / 2 + (cam.rot || 0);
    if (f.over && (hgt > 0.3 || f.landed)) {        // its shadow on the ground: further off the higher it is
      const off = Math.min(hgt * Math.max(z, 1.2) * 0.3, rocketSize(z) * 2.2), sh = f.ship ? shipUnit(z, f) * 14 : rocketSize(z) * 0.32;
      ctx.save(); ctx.translate(sx + off * 0.7, sy + off); ctx.rotate(rot);
      ctx.fillStyle = `rgba(0,0,0,${clamp(0.5 - hgt / 250, 0.25, 0.5)})`;
      ctx.beginPath(); ctx.ellipse(0, 0, sh * 0.45, sh * 1.35, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    const heat = f.over === FLY_HOME && !f.landed ? Math.exp(-Math.max(0, f.h) / CFG.rocket.flight.scaleH) * Math.hypot(f.vx, f.vy) ** 3 / 4000 : 0;
    if (heat > 0.05) {                               // hot re-entry: the air it pushes through glows round it
      const hr = size * (0.9 + Math.min(heat, 3) * 0.35), a = Math.min(0.85, heat * 0.5);
      const gl = ctx.createRadialGradient(sx, sy, 0, sx, sy, hr);
      gl.addColorStop(0, `rgba(255,236,190,${a})`); gl.addColorStop(0.45, `rgba(255,150,60,${a * 0.7})`); gl.addColorStop(1, 'rgba(255,90,30,0)');
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(sx, sy, hr, 0, Math.PI * 2); ctx.fill();
    }
    if (f.ship) {                                    // the warship: its engines and steering jets lit by its pilot's keys
      const k = f.in || 0, img = WARSHIP.paint({ t: game.time, thrust: f.burning ? Math.max(0.15, f.throttle) : 0, lit: true,
        turn: (k & IN.right ? 1 : 0) - (k & IN.left ? 1 : 0), heat: Math.max(f.burning ? 0.3 : 0.1, f.heat || 0),
        aim: shipAim(f, sx, sy), fire: !!(f.las && f.las.on) });
      WARSHIP.stamp(img, sx, sy, f.a + (cam.rot || 0), shipUnit(z, f) * (1 + hgt / 90));
    } else {
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(rot);
      drawRocketImg(size);                           // (its fire is drawn under it, by drawFire)
      ctx.restore();
    }
    // one of yours, parked: a pulsing ring and a label to click to fly it again. A warship's shows only while the mouse
    // points at it (on a phone, never: tapping it takes the controls), so a fleet sitting about doesn't clutter the map
    const shipR = f.ship ? Math.max(shipUnit(z, f) * 50, 24) : 0;
    if (!mine && (f.player ?? 0) === ME && (!f.ship
      || (!TOUCH && mouse.in && mouse.down < 0 && !game.tool && !game.aiming && Math.hypot(mouse.x - sx, mouse.y - sy) < shipR))) {
      const pr = f.ship ? Math.max(shipR * 0.8, 16) + Math.sin(performance.now() / 300) * 2 : Math.max(size * 0.75, 16) + Math.sin(performance.now() / 300) * 2;
      ctx.setLineDash([4, 4]); ctx.strokeStyle = 'rgba(242,193,78,0.85)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(sx, sy, pr, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.font = "600 11px 'Segoe UI', Arial, sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      const txt = `${vName(f)} · ${say('click', 'tap')} to fly`;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(4,6,12,0.85)'; ctx.strokeText(txt, sx, sy + pr + 4);
      ctx.fillStyle = '#f2c14e'; ctx.fillText(txt, sx, sy + pr + 4);
    }
  }
}
// ---------- space stations ----------
// A rocket in orbit becomes a station: it keeps that orbit, houses people and stores goods, and the pad that
// launched it keeps it supplied (see launchSupply).
let stationCount = 0;
const stationCap = st => CFG.station.cap * st.level;
const shownOrbit = st => [st.x + st.vx * lead, st.y + st.vy * lead];
// whose a space station is: the player who made it (stations from before that was kept go by their home country)
const stationPlayer = st => st.player ?? game.countries[st.home ?? -1]?.player ?? 0;
// whether country c may supply a station: its owner's, from its home country (following merges); if that fell, any of theirs
function canSupplyStation(st, c) {
  if (!st || !c || stationPlayer(st) !== c.player) return false;
  const home = liveCountry(st.home ?? -1);
  return !home || home === c;
}
function makeStation(f) {
  if (!f || !f.orbit) return toast('Get the rocket into a stable orbit first (periapsis above the air)');
  let home = liveCountry(f.home ?? -1), pad = f.pad != null ? buildingAt(f.pad) : null;
  if (!home) home = PID === ME && !NET.on ? activeCountry() : myCountries(PID)[0] || null;
  if (!pad || pad.type !== 'pad' || countryAt(pad.i) !== home) pad = game.buildings.find(b => b.type === 'pad' && countryAt(b.i) === home) || null;
  const st = { orbital: true, n: ++stationCount, player: f.player ?? 0, x: f.x, y: f.y, vx: f.vx, vy: f.vy, home: home ? home.id : null, pad: pad ? pad.i : null,
    people: f.crew || 0, level: 1, res: { wood: f.kit?.wood || 0, stone: f.kit?.stone || 0, iron: f.kit?.iron || 0 }, runs: 0, a: 0 };
  game.orbitals.push(st);
  endFlight(f);
  if (pad) pad.supply = st.n;
  floatSpace(st.x, st.y - 6, `Station ${st.n}!`, '#f2c14e');
  toast(`Rocket ${f.n} is now Space Station ${st.n}.${pad ? ` ${home.short}'s launch pad will keep it supplied: every rocket it fuels flies up with people and goods.` : ' Build a launch pad to supply it.'}`);
  if (PID !== ME) return;
  rideWith(st);
  inspect(st);
}
// a station just orbits: gravity only (it is above the air)
function stepOrbit(st, dt) {
  const n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n;
  for (let k = 0; k < n; k++) {
    const [gx, gy] = gravityAt(st.x, st.y);
    st.vx += gx * h; st.vy += gy * h; st.x += st.vx * h; st.y += st.vy * h;
  }
  st.a += dt * 0.25;
}
const stationByN = n => game.orbitals.find(st => st.n === n);
// people and goods on their way up to a station
function incomingStation(st) {
  const inc = { people: 0, wood: 0, stone: 0, iron: 0 };
  for (const r of game.supplyRuns) if (r.st === st.n) for (const k in inc) inc[k] += r.cargo[k] || 0;
  return inc;
}
// a pad supplying a station sends its fuelled rocket up by itself, loaded with what home can spare
function launchSupply(b, c, st) {
  const S = CFG.station, inc = incomingStation(st), cargo = { people: 0, wood: 0, stone: 0, iron: 0 };
  cargo.people = Math.floor(Math.max(0, Math.min(S.people, c.people - crewOf(c), stationCap(st) - st.people - inc.people)));
  for (const r of ['wood', 'stone', 'iron']) cargo[r] = Math.floor(Math.max(0, Math.min(S.each, c.res[r] - S.keep)));
  if (!(cargo.people + cargo.wood + cargo.stone + cargo.iron)) return false;   // nothing to send yet: the rocket waits
  c.people -= cargo.people;
  for (const r of ['wood', 'stone', 'iron']) c.res[r] -= cargo[r];
  const [fx, fy] = tileCenter(b.i);
  game.supplyRuns.push({ st: st.n, t: 0, T: S.trip, fx, fy, cargo });
  b.rocket = null;                                 // the next one is built (and fuelled) for the next run
  floatText(fx, fy - 1.5, `Supply rocket to Station ${st.n}`, '#f2c14e');
  return true;
}
function stepSupplyRuns(dt) {
  for (const r of game.supplyRuns) {
    r.t += dt;
    if (r.t < r.T) continue;
    r.done = true;
    const st = stationByN(r.st);
    if (!st) continue;                             // its station is gone: lost
    st.people += r.cargo.people;
    for (const k of ['wood', 'stone', 'iron']) st.res[k] += r.cargo[k];
    st.runs++;
    floatSpace(st.x, st.y - 4, `+${listRes(r.cargo) || 'supplies'}`, '#7bd389');
  }
  if (game.supplyRuns.some(r => r.done)) game.supplyRuns = game.supplyRuns.filter(r => !r.done);
}
function expandStation(st) {
  const E = CFG.station.expand, miss = Object.keys(E).find(r => st.res[r] < E[r]);
  if (miss) return toast(`Station ${st.n} needs ${E[miss]} ${miss} in its stock to expand: supply rockets bring it`);
  for (const r in E) st.res[r] -= E[r];
  st.level++;
  floatSpace(st.x, st.y - 5, `Station ${st.n}: room for ${stationCap(st)}`, '#f2c14e');
}
// where a supply rocket is: from its pad up to the station, bowing out from the world on the way
function supplyPos(r) {
  const st = stationByN(r.st), u = clamp((r.t + lead) / r.T, 0, 1), e = u * u * (3 - 2 * u);
  const [tx, ty] = st ? shownOrbit(st) : [r.fx, r.fy];
  let x = lerp(r.fx, tx, e), y = lerp(r.fy, ty, e);
  const dx = x - DISK.cx, dy = y - DISK.cy, d = Math.hypot(dx, dy) || 1, bow = Math.sin(Math.PI * u) * 60;
  x += dx / d * bow; y += dy / d * bow;
  return [x, y];
}
function drawStations(z) {
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  for (const r of game.supplyRuns) {               // supply rockets climbing to their station
    const [x, y] = supplyPos(r), r2 = { ...r, t: r.t + 0.05 }, [x2, y2] = supplyPos(r2);
    const [sx, sy] = toScreen(x, y), size = clamp(z * 1.8, 12, 40), rot = Math.atan2(y2 - y, x2 - x) + Math.PI / 2 + (cam.rot || 0);
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(rot);
    const L = size * (0.6 + 0.2 * Math.random());
    const g = ctx.createLinearGradient(0, size * 0.4, 0, size * 0.4 + L);
    g.addColorStop(0, 'rgba(255,240,180,0.95)'); g.addColorStop(0.5, 'rgba(255,150,50,0.7)'); g.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-size * 0.1, size * 0.4); ctx.lineTo(size * 0.1, size * 0.4); ctx.lineTo(0, size * 0.4 + L); ctx.closePath(); ctx.fill();
    if (RAS.rocket) ctx.drawImage(RAS.rocket[size * dpr > 44 ? 0 : 1], -size / 2, -size / 2, size, size);
    ctx.restore();
  }
  for (const st of game.orbitals) drawStation(st, z);
}
// how big a station is drawn (pixels across its ring): bigger as it grows
const stationSize = (st, z) => Math.max(z * 6, 16) * (1 + 0.1 * (st.level - 1));   // ~6 tiles across: zooms with the map
// A space station: solar wings on a long truss, and a spinning habitat ring of lit windows round a central hub.
// Its windows light up as people move in (one in so many per person), so a full station glows.
function drawStation(st, z) {
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  const [sx, sy] = toScreen(...shownOrbit(st)), s = stationSize(st, z) / 2;   // s: the ring's radius
  if (sx < -s * 3 || sy < -s * 3 || sx > cw + s * 3 || sy > ch + s * 3) return;
  const fill = clamp(st.people / stationCap(st), 0, 1), lw = Math.max(1, s * 0.03);
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(-0.35 + (cam.rot || 0));
  // the truss and its solar wings (they don't spin); each level adds a module on each side, pushing the wings out
  const out = s * 1.25 + (st.level - 1) * s * 0.34;  // where the wings start
  ctx.fillStyle = '#7d8896'; ctx.fillRect(-out - s * 1.0, -s * 0.05, (out + s * 1.0) * 2, s * 0.1);
  for (const side of [-1, 1]) for (const k of [0, 1]) {
    const x0 = side * (out + k * s * 0.5) - (side < 0 ? s * 0.46 : 0), w = s * 0.46, h = s * 0.62;
    ctx.fillStyle = '#1f4f8c'; ctx.fillRect(x0, -h, w, h * 2);
    ctx.strokeStyle = 'rgba(150,195,255,0.6)'; ctx.lineWidth = Math.max(0.6, lw * 0.5);
    ctx.beginPath();
    for (let q = 1; q < 3; q++) { ctx.moveTo(x0 + q * w / 3, -h); ctx.lineTo(x0 + q * w / 3, h); }
    for (let q = -2; q <= 2; q++) { ctx.moveTo(x0, q * h / 3); ctx.lineTo(x0 + w, q * h / 3); }
    ctx.stroke();
    ctx.strokeStyle = '#0e2442'; ctx.lineWidth = lw; ctx.strokeRect(x0, -h, w, h * 2);
  }
  // extra modules on the truss between the ring and the wings, one pair per level after the first, with windows
  for (let q = 1; q < st.level; q++) for (const side of [-1, 1]) {
    const cx = side * (s * 1.08 + q * s * 0.34), cy = 0;
    ctx.fillStyle = '#d5dbe3'; ctx.strokeStyle = '#4a5562'; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.roundRect(cx - s * 0.14, cy - s * 0.12, s * 0.28, s * 0.24, s * 0.07); ctx.fill(); ctx.stroke();
    for (const wx of [-0.07, 0, 0.07]) {
      ctx.fillStyle = fill > (q - 1) / st.level ? '#ffd27a' : '#2a3442';
      ctx.fillRect(cx + wx * s - s * 0.02, cy - s * 0.03, s * 0.04, s * 0.06);
    }
  }
  // the habitat ring, spinning
  ctx.save(); ctx.rotate(st.a);
  for (let q = 0; q < 4; q++) {                    // spokes
    const a = q * Math.PI / 2;
    ctx.strokeStyle = '#8e99a6'; ctx.lineWidth = s * 0.07;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * s * 0.22, Math.sin(a) * s * 0.22); ctx.lineTo(Math.cos(a) * s * 0.86, Math.sin(a) * s * 0.86); ctx.stroke();
  }
  ctx.lineWidth = s * 0.3; ctx.strokeStyle = '#3d4753';                 // the ring: a dark rim, then its hull
  ctx.beginPath(); ctx.arc(0, 0, s, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = s * 0.24; ctx.strokeStyle = '#dfe4ea';
  ctx.beginPath(); ctx.arc(0, 0, s, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = s * 0.05; ctx.strokeStyle = '#b9c2cc';                // a seam down the middle
  ctx.beginPath(); ctx.arc(0, 0, s, 0, Math.PI * 2); ctx.stroke();
  const N = 24;                                    // windows all the way round: lit ones glow warm
  for (let k = 0; k < N; k++) {
    const a = k / N * Math.PI * 2, lit = ((k * 0.618034) % 1) < fill;
    ctx.save(); ctx.rotate(a); ctx.translate(s, 0);
    if (lit) { ctx.shadowColor = 'rgba(255,200,90,0.9)'; ctx.shadowBlur = s * 0.12; }
    ctx.fillStyle = lit ? '#ffd27a' : '#253041';
    ctx.fillRect(-s * 0.05, -s * 0.045, s * 0.1, s * 0.09);
    ctx.restore();
  }
  ctx.restore();
  // the hub: a pressurised core with a ring of portholes and a docking port
  ctx.fillStyle = '#eef1f5'; ctx.strokeStyle = '#4a5562'; ctx.lineWidth = lw * 1.2;
  ctx.beginPath(); ctx.arc(0, 0, s * 0.26, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * Math.PI * 2, lit = fill > 0 && k < Math.ceil(fill * 6);
    ctx.fillStyle = lit ? '#ffd27a' : '#2a3442';
    ctx.beginPath(); ctx.arc(Math.cos(a) * s * 0.16, Math.sin(a) * s * 0.16, s * 0.04, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#9aa6b4'; ctx.fillRect(-s * 0.06, -s * 0.06, s * 0.12, s * 0.12);
  ctx.restore();
  if (s > 18) pill(sx, sy + s * 1.35 + 10, `Space Station ${st.n} · ${Math.floor(st.people)} / ${stationCap(st)} people`, { size: 11, dot: '#f2c14e' });
}
function cardStation(st, { row, bar, note, sep, button }) {
  const S = CFG.station, home = liveCountry(st.home ?? -1), pad = st.pad != null ? buildingAt(st.pad) : null, cap = stationCap(st);
  const o = orbitOf(st.x, st.y, st.vx, st.vy), inc = incomingStation(st);
  row('People', `${Math.floor(st.people)} / ${cap}`); bar(st.people / cap);
  if (inc.people) note(`+${inc.people} on the way up`, 'g');
  row('Stock', listRes(st.res, ['wood', 'stone', 'iron']) || 'empty');
  row('Level', `${st.level} · room for ${cap}`);
  const E = S.expand, can = Object.keys(E).every(r => st.res[r] >= E[r]);
  const mine = stationPlayer(st) === ME;            // (another player's station: its numbers, but no buttons)
  if (mine) {
    button(`Expand: +${S.cap} room for ${listRes(E, ['stone', 'iron'])}`, 'expand', can);
    if (!can) note('Paid from the station\'s own stock: supply rockets bring it up', 'd');
  }
  sep();
  const supplier = pad && pad.type === 'pad' && pad.supply === st.n ? pad : game.buildings.find(b => b.type === 'pad' && b.supply === st.n && owner[b.i]);
  if (supplier) {
    const k = supplier.rocket, stt = rocketState(supplier);
    row('Supplied by', `${countryAt(supplier.i)?.short || '?'}'s launch pad`);
    row('Next supply rocket', supplier.paused ? 'Pad paused' : stt === 'none' ? 'Pad needs iron' : stt === 'ready' ? 'Loading' : `fuelling ${Math.floor((k ? k.fuel : 0) / CFG.rocket.tank * 100)}%`, supplier.paused || stt === 'none' ? 'r' : '');
    note(`Each brings up to ${S.people} people and ${S.each} wood, stone and iron`);
  } else if (mine) note('No launch pad is supplying it: click a pad and pick "Supply" on its card', 'r');
  row('Supply runs', `${st.runs}`);
  sep();
  row('Orbit', o.escape ? 'escaping' : `${Math.round(o.pe - DISK.R)} to ${Math.round(o.ap - DISK.R)} above the rim`);
  if (!o.escape) row('Once round', secs(o.period));
  return [`Space Station ${st.n}`, 'rocket', home ? `Above ${home.full}` : 'In orbit'];
}

// near the Moon (out in space): how far off it is and how fast you're closing on it
function moonNote(f) {
  if (f.over) return '';
  const M = moonAt(game.time), d = Math.hypot(f.x - M.x, f.y - M.y) - MOON.r;
  if (d > MOON.orbitR * 0.6) return '';
  return `<div>Moon <b>${Math.max(0, Math.round(d))}</b> away · <b>${Math.hypot(f.vx - M.vx, f.vy - M.vy).toFixed(1)}</b> tiles/s to it</div>`;
}
// the flight card: shown while you fly. Small by default (status, engine, throttle, fuel, Stop flying); More opens the numbers and keys.
let hudMore = (() => { try { return localStorage.getItem('mc.flightMore') === '1'; } catch (e) { return false; } })();
// stop flying the rocket you fly: engine off, it keeps flying (or sits where it landed); click it, or press X, to fly it again
function parkRocket() {
  const f = game.flying;
  if (!f) return;
  act({ t: 'engine', id: f.n, on: false }); game.flying = null;
  const tail = `You'll get a warning ${ALARM_S} s before it gets anywhere.`;
  toast(say(`Stopped flying ${vName(f)}: it coasts on, engine off. ${tail} Click it (or press X) to fly it again.`, `Stopped flying ${vName(f)}: it coasts on, engine off. ${tail} Tap it to fly it again.`));
}
// (screen only) a rocket of yours that nobody is flying: a warning ALARM_S seconds before it gets somewhere, whether
// that's arriving over the Moon, coming back down over home, or touching down, so you can take it back in time
const ALARM_S = 20, alarmOf = new WeakMap();
function rocketAlarms() {
  const now = performance.now();
  for (const f of game.flights) {
    if (f.done || f.landed || f === game.flying || (f.player ?? 0) !== ME) continue;
    let st = alarmOf.get(f);
    if (!st) alarmOf.set(f, st = { next: 0, warned: null });
    if (now < st.next) continue;
    st.next = now + 1000;                          // (the path ahead is worked out once a second per rocket)
    const P = predictPath(f);
    let t = null, what = null;
    if (P.entry && P.entry.t > 0.5) { t = P.entry.t; what = P.entry.moon ? 'reaches the Moon' : 'comes back down over home'; }
    else if (P.end === 'land') { t = P.t; what = P.kind === 'ok' ? 'touches down' : 'is about to hit the ground too fast'; }
    if (t == null || t > ALARM_S) continue;
    const key = what + '|' + (f.over || 0);
    if (st.warned === key) continue;
    st.warned = key;
    toast(`${vName(f)} ${what} in ${Math.max(1, Math.round(t))} s! ${say('Click it (or press X) to fly it.', 'Tap it to fly it.')}`, { alert: true, at: [f.x, f.y] });
  }
}
// Over the ground: how high, and how fast it's falling and moving across, each against the safe landing speed
function landMeters(f) {
  if (!f.over || f.landed) return '';
  const L = landOf(f, f.over === FLY_MOON), across = f.over === FLY_MOON ? Math.hypot(f.gvx, f.gvy) : Math.hypot(f.vx, f.vy), down = Math.max(0, -f.vh);
  const row = (name, v, lim) => {
    const col = v <= lim ? '#7be08a' : v <= lim * L.close ? '#f2c14e' : '#ff7a6b', full = lim * 5;
    return `<div style="display:flex;justify-content:space-between"><span style="opacity:0.75">${name}</span><b style="color:${col}">${v.toFixed(1)}</b></div>
    <div style="position:relative;height:6px;background:rgba(255,255,255,0.12);border-radius:3px;margin:2px 0 5px"><div style="height:100%;width:${(clamp(v / full, 0, 1) * 100).toFixed(0)}%;background:${col};border-radius:3px"></div><div style="position:absolute;left:${(lim / full * 100).toFixed(0)}%;top:-2px;width:2px;height:10px;background:#fff;opacity:0.7"></div></div>`;
  };
  return `<div style="display:flex;justify-content:space-between;opacity:0.75;margin-top:2px"><span>HEIGHT</span><span>${Math.max(0, Math.round(f.h))}</span></div>` +
    row('FALLING', down, L.vh) + row('ACROSS', across, L.v) + `<div style="opacity:0.55;font-size:10px;margin:-2px 0 3px">white mark: safe landing speed (${L.v}): slow almost to a stop</div>`;
}
function flightHud() {
  rocketAlarms();
  let el = document.getElementById('flight-hud');
  const small = TOUCH || innerWidth < 700;
  if (!el) {
    el = document.createElement('div');
    el.id = 'flight-hud';
    // a phone: a narrower panel tucked under the top bar, clear of the steering pad at the bottom
    el.style.cssText = (small ? 'position:fixed;right:8px;top:calc(var(--top-h, 56px) + 8px);width:164px;padding:7px 9px;font:600 11px "Segoe UI",Arial,sans-serif;line-height:1.45;'
      : 'position:fixed;right:14px;top:calc(var(--top-h, 56px) + 64px);width:200px;padding:9px 11px;font:600 12px "Segoe UI",Arial,sans-serif;line-height:1.5;') +
      'background:rgba(14,18,26,0.9);border:1px solid rgba(255,255,255,0.14);border-radius:10px;color:#e8edf2;z-index:30;pointer-events:none;display:none';
    document.body.appendChild(el);
    // its buttons are rebuilt ten times a second, so catch the press itself rather than a click
    el.addEventListener('pointerdown', e => {
      const b = e.target.closest && e.target.closest('[data-act]');
      if (!b || !game.flying) return;
      e.preventDefault(); e.stopPropagation();
      if (b.dataset.act === 'park') parkRocket();
      if (b.dataset.act === 'laser') toggleLaser();
      if (b.dataset.act === 'lview') toggleLaserView();
      if (b.dataset.act === 'station') act({ t: 'station', id: game.flying.n });
      if (b.dataset.act === 'more') { hudMore = !hudMore; try { localStorage.setItem('mc.flightMore', hudMore ? '1' : '0'); } catch (err) { /* private mode */ } el.dataset.html = ''; }
    });
  }
  const f = game.flying;
  if (!f) { el.style.display = 'none'; return; }
  el.style.display = 'block';
  el.style.width = small ? '164px' : hudMore ? '232px' : '200px';
  const F = flightCfg(f), LL = landOf(f, f.over === FLY_MOON), r = Math.hypot(f.x - DISK.cx, f.y - DISK.cy), o = orbitOf(f.x, f.y, f.vx, f.vy);
  const bar = (v, col) => `<div style="height:6px;background:rgba(255,255,255,0.12);border-radius:3px;margin:2px 0 5px"><div style="height:100%;width:${(clamp(v, 0, 1) * 100).toFixed(0)}%;background:${col};border-radius:3px"></div></div>`;
  const alt = d => `${Math.round(d - DISK.R)}`;
  const st = flightStatus(f), stCol = f.orbit ? '#7be08a' : st === 'Falling back' ? '#ff7a6b' : '#f2c14e';
  const air = airAt(r);
  const btn = (a, txt, gold) => `<button data-act="${a}" style="pointer-events:auto;flex:1;padding:${small ? 5 : 5}px 4px;border:1px solid ${gold ? '#f2c14e' : 'rgba(255,255,255,0.22)'};border-radius:7px;background:${gold ? 'rgba(242,193,78,0.15)' : 'rgba(255,255,255,0.06)'};color:${gold ? '#f2c14e' : '#cfd6e0'};font:700 ${small ? 11 : 12}px 'Segoe UI',Arial,sans-serif;cursor:pointer">${txt}</button>`;
  const more = !hudMore ? '' : `<div style="border-top:1px solid rgba(255,255,255,0.1);margin-top:6px;padding-top:5px">
    ${f.over ? '' : `<div>Speed <b>${Math.hypot(f.vx, f.vy).toFixed(1)}</b> tiles/s</div>`}${moonNote(f)}
    ${f.over ? `<div>Height <b>${Math.round(f.h)}</b> over ${f.over === FLY_MOON ? 'the Moon' : 'the ground'}</div>
    <div>Falling <b style="color:${-f.vh > LL.vh ? '#ff9a8a' : '#7be08a'}">${Math.max(0, -f.vh).toFixed(1)}</b> · across <b style="color:${(f.over === FLY_MOON ? Math.hypot(f.gvx, f.gvy) : Math.hypot(f.vx, f.vy)) > LL.v ? '#ff9a8a' : '#7be08a'}">${(f.over === FLY_MOON ? Math.hypot(f.gvx, f.gvy) : Math.hypot(f.vx, f.vy)).toFixed(1)}</b></div>
    <div style="opacity:0.6;font-size:11px">Land under ${LL.vh} falling and ${LL.v} across</div>`
    : `<div>Height <b>${alt(r)} tiles</b>${air > 0.001 ? ` · air ${Math.round(air * 100)}%` : ' · no air'}</div>
    <div>Apoapsis <b>${o.escape ? 'none: escaping' : alt(o.ap)}</b></div>
    <div>Periapsis <b style="color:${o.pe > DISK.R + F.atm ? '#7be08a' : '#ff9a8a'}">${o.pe < DISK.R ? 'under the rim' : alt(o.pe)}</b></div>
    <div style="opacity:0.6;font-size:11px">Orbit = periapsis above ${F.atm} (out of the air)</div>`}
    <div style="opacity:0.6;font-size:11px;margin-top:4px">${TOUCH ? 'Engine on / off · ▲ ▼ throttle · ◀ ▶ turn · tap a rocket to fly it again' : 'Space engine on / off · E / Q throttle · A / D turn · Shift full throttle · Esc stop flying · click a rocket (or X) to fly it again'}</div></div>`;
  const html = `<div style="font-size:${small ? 12 : 13}px;letter-spacing:0.04em">${vName(f).toUpperCase()} · <span style="color:${stCol}">${st.toUpperCase()}</span></div>
    <div style="margin-top:3px;display:flex;justify-content:space-between"><span>ENGINE <b style="color:${f.engine ? (f.fuel > 0 ? '#ff9a3c' : '#ff7a6b') : '#97a3b6'}">${f.engine ? (f.fuel > 0 ? 'ON' : 'NO FUEL') : 'OFF'}</b></span><span style="opacity:0.75">${Math.round(f.throttle * 100)}%</span></div>${bar(f.throttle, f.engine ? '#ff9a3c' : 'rgba(255,154,60,0.35)')}
    <div style="display:flex;justify-content:space-between;opacity:0.75"><span>${f.ship ? 'HELIUM-3' : 'FUEL'}</span><span>${Math.round(f.fuel / tankOf(f) * 100)}%</span></div>${bar(f.fuel / tankOf(f), f.ship ? '#c9d0e0' : '#5fc4f0')}${landMeters(f)}
${f.ship ? laserHud(f, bar, btn) : ''}${settleNote(f)}
    ${f.orbit && !f.ship ? (TOUCH ? `<div style="display:flex;margin-top:6px">${btn('station', 'Make space station', true)}</div>` : '<div style="margin-top:4px;color:#7be08a">In orbit: <b>Enter</b> makes it a space station</div>') : ''}
    <div style="display:flex;gap:6px;margin-top:4px">${btn('park', say('Stop flying (Esc)', 'Stop flying'), true)}${btn('more', hudMore ? 'Less ▴' : 'More ▾')}</div>${more}`;
  setHudHTML(el, html);                            // (unchanged: leave the buttons alone, so a press lands)
}
// over the Moon: whether it's slow enough to settle right here (Space / the Settle here button), or how much slower
function settleNote(f) {
  if (f.ship || f.landed || f.over !== FLY_MOON) return '';
  const v = Math.hypot(f.gvx, f.gvy), V = CFG.rocket.flight.moonSettleV;
  return v <= V
    ? `<div style="margin-top:4px;padding:4px 6px;border-radius:6px;background:rgba(123,224,138,0.14);color:#7be08a">Slow enough! ${say('Press <b>Space</b>', `Tap <b>${f.crew >= 2 ? 'Settle here' : 'Land here'}</b>`)} to ${f.crew >= 2 ? 'start a colony' : 'set down'} right here</div>`
    : `<div style="margin-top:4px;opacity:0.75">To settle here: slow to under <b>${V}</b> across (now <b style="color:#ff9a8a">${v.toFixed(1)}</b>)</div>`;
}
// A pad that founded a colony by rocket (the home end of a shuttle link) supplies it: each time its rocket is fuelled,
// the shuttle takes that fuel and flies up with goods and people. Switched to Launch (`b.launch`), it builds rockets
// for you to fly again, and the shuttle waits at home.
// a supply shuttle sitting on its home pad, waiting for a full tank (or for the pad to be switched back to Supply)
const shuttleGrounded = L => L.kind === 'rocket' && L.t <= 0 && L.dir > 0;
const shuttleOf = b => game.links.find(L => L.kind === 'rocket' && L.a === b.i) || null;
const ferrying = b => !b.launch && !b.supply && !!shuttleOf(b);
// the colonies a pad's shuttles fly to, by name ("Plato and Tycho"), or `none` if it has none left
function shuttleNames(b, none = 'its colony') {
  const n = [...new Set(game.links.filter(L => L.kind === 'rocket' && L.a === b.i).map(L => countryAt(L.b)).filter(Boolean).map(C => C.short))];
  return !n.length ? none : n.length === 1 ? n[0] : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
}
// can this pad's rocket be flown now (ready, and not kept for a station's or a colony's supply runs)?
const canFly = b => !b.paused && rocketState(b) === 'ready' && !b.supply && !ferrying(b);
function padClick(b) {                             // the card's "Fly the rocket" (or Space with the card open)
  if (canFly(b)) launchRocket(b);
}
function togglePad(b) {
  b.paused = !b.paused;
  const st = rocketState(b);
  toast(b.paused ? 'Launch pad paused: it takes no more iron or fuel' : st === 'ready' ? 'Launch pad resumed: its rocket is ready' : 'Launch pad resumed: building and fuelling its rocket');
}
// The launch pad (detail view): its deck, gantry and fuel tanks, the rocket standing on it as big as it flies, and the
// gantry's two arms holding it (they swing back as it lifts off). A rocket fuelling or ready vents vapour off its side.
// Under the deck, a bar for the rocket's fuel going in.
function drawRockets(z, x0, y0, x1, y1) {
  const size = rocketSize(z), u = size / 64;
  for (const b of game.buildings) {
    if (b.type !== 'pad') continue;
    const x = b.i % W, y = (b.i / W) | 0;
    if (x < x0 - 4 || x > x1 + 4 || y < y0 - 4 || y > y1 + 4) continue;
    const R = CFG.rocket, st = rocketState(b), [sx, sy] = toScreen(x + 0.5, y + 0.5);
    if (RAS.padDeck) {
      drawSprite('padDeck', x + 0.5, y + 0.5, size);
      if (b.rocket) {
        ctx.save(); ctx.translate(sx, sy); drawRocketImg(size); ctx.restore();
        if (st === 'ready' || st === 'fuelling') padVent(b, z, RFX.dt || 0, st === 'ready');
      }
      // the arms: out to the rocket while one stands there, swinging up and back after a launch
      const k = b.rocket ? 0 : b.launchAt != null ? clamp((game.time - b.launchAt) / 1.2, 0, 1) : 1, ang = -1.2 * (k * k * (3 - 2 * k));
      for (const hy of [23.5, 35.5]) {
        const hx0 = sx + (20 - 32) * u, hy0 = sy + (hy - 32) * u, L = 8.5 * u;
        const ex = hx0 + Math.cos(ang) * L, ey = hy0 + Math.sin(ang) * L;
        ctx.lineCap = 'butt';
        ctx.strokeStyle = '#2a1f1a'; ctx.lineWidth = Math.max(2, 2.2 * u); ctx.beginPath(); ctx.moveTo(hx0, hy0); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.strokeStyle = '#7d858f'; ctx.lineWidth = Math.max(1, 1.1 * u); ctx.beginPath(); ctx.moveTo(hx0, hy0); ctx.lineTo(ex, ey); ctx.stroke();
      }
    } else if (b.rocket) drawSprite('rocket', x + 0.45, y + 0.2, z * 1.5);
    const by = sy + size * 0.5 + 3;                // under the deck
    if (!b.rocket) {                               // waiting for the iron to build one
      if (z >= CFG.cityZoom && owner[b.i] && !(b.launchAt != null && game.time - b.launchAt < 4)) {
        const txt = b.paused ? 'Paused' : `Needs ${R.iron + R.ironReserve} iron`;   // (a rocket costs R.iron, and R.ironReserve stays back: the card says the same)
        ctx.font = `700 ${Math.round(clamp(z * 0.42, 9, 13))}px 'Segoe UI', Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(4,6,12,0.85)'; ctx.strokeText(txt, sx, by);
        ctx.fillStyle = b.paused ? '#c4cad2' : '#e8a77f'; ctx.fillText(txt, sx, by);
      }
      continue;
    }
    if (st === 'ready' && !b.paused) continue;
    const w = size * 0.6, h = Math.max(2.5, z * 0.14);
    const f = st === 'building' ? b.rocket.iron / R.iron : b.rocket.fuel / R.tank;
    ctx.fillStyle = 'rgba(20,26,37,0.85)'; ctx.fillRect(sx - w / 2 - 1, by - 1, w + 2, h + 2);
    ctx.fillStyle = b.paused ? '#8a9198' : st === 'building' ? '#bd7b56' : '#5fc4f0'; ctx.fillRect(sx - w / 2, by, w * f, h);
    if (z >= CFG.cityZoom) {                       // say what the bar is: the rocket being built, or its fuel going in
      ctx.font = `700 ${Math.round(clamp(z * 0.42, 9, 13))}px 'Segoe UI', Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      const txt = b.paused ? 'Paused' : `${st === 'building' ? 'Building' : 'Fuel'} ${Math.floor(f * 100)}%`;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(4,6,12,0.85)'; ctx.strokeText(txt, sx, by + h + 3);
      ctx.fillStyle = b.paused ? '#c4cad2' : st === 'building' ? '#e8a77f' : '#8fd8ff'; ctx.fillText(txt, sx, by + h + 3);
    }
  }
}

// ---------- pipes: a country's ice drills join up into pipe networks that carry the fuel to its launch pads ----------
// Each network is a tree, grown the way you'd lay it: start at a launch pad, then over and over join the drill or pad
// nearest to the pipe already laid onto it (straight, or with one bend), if that's within the drill's `reach` tiles.
// So a block of drills merges into one trunk to the pad, and another pad close by gets a branch of the same network.
// What's still out of reach starts a network of its own from its own pad; drills with no pad in reach wait.
// This only reads the buildings and who owns the land, in a fixed order, so every player gets the same networks.
let pipes = [], pipeNets = [], pipesDirty = true;
let pipeInputs = [];                               // what the pipes were last laid for: reach, then each drill/pad, its country, type, tile
const pipeEdge = new Map();                       // a drill's or pad's tile -> its piece of the network
function buildPipes() {
  // Border moves and city damage recount the buildings often; the pipes only need laying again when the drills
  // and pads in order (or the countries they're in) changed. (Same objects: a reloaded world always re-lays.)
  const reach = CFG.buildings.drill.reach, inputs = [reach];
  for (const b of game.buildings) {
    if ((b.type !== 'drill' && b.type !== 'pad') || !owner[b.i]) continue;
    const C = countryAt(b.i);
    if (C) inputs.push(b, C, b.type, b.i);
  }
  if (pipeInputs.length === inputs.length && inputs.every((v, k) => pipeInputs[k] === v)) { pipesDirty = false; return; }
  pipes = []; pipeNets = []; pipeEdge.clear();
  const byC = new Map();
  for (let k = 1; k < inputs.length; k += 4) {
    const b = inputs[k], C = inputs[k + 1];
    if (!byC.has(C)) byC.set(C, []);
    byC.get(C).push({ b, x: b.i % W, y: (b.i / W) | 0, pad: b.type === 'pad', d: Infinity, px: 0, py: 0, to: null, done: false });
  }
  for (const [C, nodes] of byC) {
    // lay a straight piece of pipe, and let every node not yet joined see if it's now its nearest bit of pipe
    const lay = (x0, y0, x1, y1, e) => {
      const ax = Math.min(x0, x1), bx = Math.max(x0, x1), ay = Math.min(y0, y1), by = Math.max(y0, y1);
      for (const n of nodes) {
        if (n.done) continue;
        const qx = clamp(n.x, ax, bx), qy = clamp(n.y, ay, by), d = Math.abs(n.x - qx) + Math.abs(n.y - qy);
        if (d < n.d) { n.d = d; n.px = qx; n.py = qy; n.to = e; }
      }
    };
    for (;;) {
      let best = null;
      for (const n of nodes) if (!n.done && n.d <= reach && (!best || n.d < best.d)) best = n;
      let e;
      if (best) {                                  // join it to the network: across, then along, onto the pipe
        const up = best.to, pts = [[best.x, best.y], [best.px, best.y], [best.px, best.py]]
          .filter((q, k, a) => k === 0 || q[0] !== a[k - 1][0] || q[1] !== a[k - 1][1]);
        e = { net: up.net, b: best.b, pts, up, kids: [], n: 0, q: 0 };
        up.kids.push(e);
      } else {                                     // nothing in reach: a pad left over starts a new network
        best = nodes.find(n => !n.done && n.pad);
        if (!best) break;
        const net = { c: C, pads: [], drills: [], edges: [], flow: 0 };
        pipeNets.push(net);
        e = { net, b: best.b, pts: [[best.x, best.y]], up: null, kids: [], n: 0, q: 0 };
      }
      best.done = true;
      e.at = [0];
      for (let k = 1; k < e.pts.length; k++) e.at.push(e.at[k - 1] + Math.abs(e.pts[k][0] - e.pts[k - 1][0]) + Math.abs(e.pts[k][1] - e.pts[k - 1][1]));
      e.len = e.at[e.at.length - 1];
      e.net.edges.push(e); (best.pad ? e.net.pads : e.net.drills).push(best.b);
      pipeEdge.set(best.b.i, e);
      if (e.len) pipes.push(e);
      if (e.pts.length === 1) lay(best.x, best.y, best.x, best.y, e);
      for (let k = 1; k < e.pts.length; k++) lay(e.pts[k - 1][0], e.pts[k - 1][1], e.pts[k][0], e.pts[k][1], e);
    }
  }
  // how many drills feed through each piece (a piece is laid after the one it joins, so count back from the end)
  for (const net of pipeNets) for (let k = net.edges.length - 1; k >= 0; k--) {
    const e = net.edges[k];
    e.n += e.b.type === 'drill' ? 1 : 0;
    if (e.up) e.up.n += e.n;
  }
  // and so a field of drills looks like one even lattice, not a comb: each drill is also piped to its next neighbour
  // on its network to the right and below (within 6 tiles, at most 2 off the line). Only for the look: the fuel takes
  // the tree above.
  for (const net of pipeNets) {
    const ds = net.drills.map(b => [b.i % W, (b.i / W) | 0]);
    for (const [ax, ay] of ds) for (const across of [true, false]) {
      let bb = null, bd = Infinity;
      for (const [bx, by] of ds) {
        const along = across ? bx - ax : by - ay, off = Math.abs(across ? by - ay : bx - ax);
        if (along <= 0 || along > 6 || off > 2 || along + off >= bd) continue;
        bd = along + off; bb = [bx, by];
      }
      if (!bb) continue;
      const pts = [[ax, ay], across ? [bb[0], ay] : [ax, bb[1]], bb].filter((q, k, a) => k === 0 || q[0] !== a[k - 1][0] || q[1] !== a[k - 1][1]);
      const at = [0];
      for (let k = 1; k < pts.length; k++) at.push(at[k - 1] + Math.abs(pts[k][0] - pts[k - 1][0]) + Math.abs(pts[k][1] - pts[k - 1][1]));
      pipes.push({ net, pts, at, len: at[at.length - 1], up: null, kids: [], n: 1, q: 0, link: true });
    }
  }
  pipeInputs = inputs;
  pipesDirty = false;
}
const pipeNetOf = i => { if (pipesDirty) buildPipes(); const e = pipeEdge.get(i); return e ? e.net : null; };
// what one drill is pumping right now: its share of its network's flow
const drillRate = i => { const net = pipeNetOf(i); return net && net.drills.length ? net.flow / net.drills.length : 0; };
// Cryogenic pipes: a frosted pale-blue line in a dark casing, thicker the more drills feed through it, with frosty
// collars where pipes meet. The icy fuel rides along it as glowing blue drops, from the drills to the pads filling.
function drawPipes(z, ranges = viewRanges()) {
  if (pipesDirty) buildPipes();
  if (!pipes.length || z < 0.6) return;
  const visible = [], pad = 2 + 10 / z;
  for (const v of ranges) for (const e of pipes) {
    const a = e.pts[0], b = e.pts[e.pts.length - 1];
    if ((a[1] >= MOON_Y0) !== v.moon) continue;
    if (Math.max(a[0], b[0]) < v.x0 - pad || Math.min(a[0], b[0]) > v.x1 + pad || Math.max(a[1], b[1]) < v.y0 - pad || Math.min(a[1], b[1]) > v.y1 + pad) continue;
    visible.push(e);
  }
  if (!visible.length) return;
  // which way the fuel goes along each piece: what its drills pump, less what its pads take (>0: towards the pad end)
  for (const net of pipeNets) {
    const per = net.drills.length ? net.flow / net.drills.length : 0;
    for (let k = net.edges.length - 1; k >= 0; k--) { const e = net.edges[k]; e.q = e.b.type === 'drill' ? per : -(e.b.useFuel || 0); }
    for (let k = net.edges.length - 1; k >= 0; k--) { const e = net.edges[k]; for (const c of e.kids) e.q += c.q; }
  }
  const wOf = e => Math.max(1.4, z * (0.22 + 0.06 * Math.min(4, Math.sqrt(e.n))));
  const path = e => { ctx.beginPath(); e.pts.forEach((q, k) => { const [sx, sy] = toScreen(q[0] + 0.5, q[1] + 0.5); k ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); }); };
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const pass of [0, 1, 2]) {                 // dark casing, the frosted pipe, a cold shine down its middle
    for (const e of visible) {
      const w = wOf(e);
      path(e);
      ctx.strokeStyle = pass === 0 ? 'rgba(16,36,58,0.9)' : pass === 1 ? '#a6d6ec' : 'rgba(246,252,255,0.9)';
      ctx.lineWidth = pass === 0 ? w + 2 : pass === 1 ? w : Math.max(0.6, w * 0.3);
      ctx.stroke();
    }
  }
  ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  if (z >= 8) {                                    // frost rings around the pipe, every tile and a half
    ctx.strokeStyle = '#5f9ab8';
    for (const e of visible) {
      const h = wOf(e) * 0.5 + 0.5;
      ctx.lineWidth = Math.max(1, z * 0.07); ctx.beginPath();
      for (let k = 1; k < e.pts.length; k++) {
        const [x0, y0] = e.pts[k - 1], [x1, y1] = e.pts[k], L = Math.abs(x1 - x0) + Math.abs(y1 - y0);
        const [ax, ay] = toScreen(x0 + 0.5, y0 + 0.5), [bx, by] = toScreen(x1 + 0.5, y1 + 0.5), m = Math.hypot(bx - ax, by - ay) || 1;
        const nx = -(by - ay) / m * h, ny = (bx - ax) / m * h;     // across the pipe, on screen (the map may be turned)
        for (let d = 0.75; d < L; d += 1.5) {
          const sx = lerp(ax, bx, d / L), sy = lerp(ay, by, d / L);
          if (sx < -10 || sy < -10 || sx > cw + 10 || sy > ch + 10) continue;
          ctx.moveTo(sx - nx, sy - ny); ctx.lineTo(sx + nx, sy + ny);
        }
      }
      ctx.stroke();
    }
  }
  if (z >= 1.2) {                                  // frosty collars where a pipe joins another
    for (const e of visible) {
      if (e.link) continue;
      const [x, y] = e.pts[e.pts.length - 1], [sx, sy] = toScreen(x + 0.5, y + 0.5), r = wOf(e.up || e) * 0.5 + 1.5;
      ctx.fillStyle = 'rgba(18,34,52,0.85)'; ctx.fillRect(sx - r - 1, sy - r - 1, 2 * r + 2, 2 * r + 2);
      ctx.fillStyle = '#e9f6fc'; ctx.fillRect(sx - r, sy - r, 2 * r, 2 * r);
    }
  }
  if (z < 2) return;
  const gap = 2.5, speed = 3;
  for (const e of visible) {
    if (Math.abs(e.q) < 1e-6 || e.len < 1) continue;
    const r = Math.max(1, wOf(e) * 0.32), dir = e.q > 0 ? 1 : -1;
    for (let s = (game.time * speed) % gap; s < e.len; s += gap) {
      const d = dir > 0 ? s : e.len - s;
      let q = 1;
      while (q < e.at.length - 1 && e.at[q] < d) q++;
      const [x0, y0] = e.pts[q - 1], [x1, y1] = e.pts[q], f = (d - e.at[q - 1]) / Math.max(1e-6, e.at[q] - e.at[q - 1]);
      const [sx, sy] = toScreen(lerp(x0, x1, f) + 0.5, lerp(y0, y1, f) + 0.5);
      if (sx < -10 || sy < -10 || sx > cw + 10 || sy > ch + 10) continue;
      ctx.fillStyle = 'rgba(95,210,255,0.35)'; ctx.beginPath(); ctx.arc(sx, sy, r * 1.9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7fe6ff'; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(sx - r * 0.35, sy - r * 0.35, r * 0.7, r * 0.7);
    }
  }
}

// ---------- settlements: the land holds the capacity, a settlement unlocks what's in its reach ----------
const servStamp = new Int32Array(N), servD = new Uint16Array(N), servBy = new Int32Array(N);
let servN = 0;
const sideOf = i => (owner[i] ? countryOf[i] + 1 : -aiOf[i]);        // whose land a tile is: +country, -nation, 0 nobody
const landCapAt = i => CFG.landCap[landKey(i)] || 0;
const isServed = i => servStamp[i] === servN;
function eachInReach(i, fn, R = CFG.settlement.reach) {             // every tile within R (a settlement's reach, by default) of tile i
  const cx = i % W, cy = (i / W) | 0;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const d2 = dx * dx + dy * dy;
    if (d2 <= R * R && inb(cx + dx, cy + dy)) fn(idx(cx + dx, cy + dy), d2);
  }
}
// Each owned land tile goes to the nearest settlement of the same country (or nation) within reach;
// a settlement's `base` is the capacity of the land it ends up with.
// the tiles within reach R of a tile, as offsets (made once per R): loops over these instead of a
// callback per tile, since recomputeLand runs a few times a second while borders move
const REACH_DISK = new Map();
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
// tiles changed at once, and every 20 s as a safety net. servBy holds the serving settlement's id (b.sid).
const landStamp = new Uint32Array(N), landTouched = [];
let landGen = 1, landFull = true, landFullAt = -1e9, landPrev = new Map(), settleSid = 0;
const LCH = 32, LCW = Math.ceil(W / LCH), landChunk = new Uint32Array(LCW * Math.ceil(H / LCH));
function landTouch(i) {
  if (landFull || landStamp[i] === landGen) return;
  landStamp[i] = landGen;
  if (landTouched.length < 40000) landTouched.push(i); else landFull = true;
}
function recomputeLand() {
  const S = [], { dx, dy, d2, n } = reachDisk(CFG.settlement.reach), R = CFG.settlement.reach;
  for (const b of game.buildings) if (b.type === 'settlement') { S.push(b); if (!b.sid) b.sid = ++settleSid; }
  if (landFull || game.time - landFullAt > 20 || game.time < landFullAt) {
    servN++;
    for (const b of S) {
      const side = sideOf(b.i), cx = b.i % W, cy = (b.i / W) | 0;
      b.base = 0; b.tiles = 0; b._n = -1;
      if (!side) continue;
      for (let j = 0; j < n; j++) {
        const x = cx + dx[j], y = cy + dy[j];
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const t = y * W + x;
        if (sideOf(t) !== side || !isLand(t)) continue;
        if (servStamp[t] !== servN || d2[j] < servD[t]) { servStamp[t] = servN; servD[t] = d2[j]; servBy[t] = b.sid; }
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
          if (servStamp[t] !== servN || d2[j] < servD[t]) { servStamp[t] = servN; servD[t] = d2[j]; servBy[t] = b.sid; }
        }
      }
      for (const b of A) { b.base = 0; b.tiles = 0; b._n = -1; }
      landTotals(A, n, dx, dy);
      roadsDirty = true;
    }
  }
  landPrev = new Map();
  for (const b of S) { landPrev.set(b.sid, b.i); b._side = sideOf(b.i); }
  landGen++; landTouched.length = 0; landFull = false;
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
// level 1 = Village ... level 6 = Megalopolis (CFG.settlement.levels). The level is the name.
const CITY_MAX = () => CFG.settlement.levels.length;
const cityLevel = b => clamp(b.up || 1, 1, CITY_MAX());
const levelDef = lvl => CFG.settlement.levels[clamp(lvl, 1, CITY_MAX()) - 1];
const settlementLevel = b => cityLevel(b) - 1;     // index into CFG.settlement.levels
// on the Moon a settlement's size has its own names: Landing, Outpost, Base, Dome City, Arcology, Moon Metropolis
const MOON_LEVELS = ['Landing', 'Outpost', 'Base', 'Dome City', 'Arcology', 'Moon Metropolis'];
const levelName = (lvl, i) => (i != null && onMoon(i) && MOON_LEVELS[clamp(lvl, 1, CITY_MAX()) - 1]) || levelDef(lvl).name;
const cityName = b => levelName(cityLevel(b), b.i);
const unpoweredHousing = lvl => Math.min(levelDef(lvl).housing, CFG.settlement.unpowered);
const poweredHousing = lvl => Math.max(0, levelDef(lvl).housing - CFG.settlement.unpowered);   // only fills with power
const zoneOf = b => levelDef(cityLevel(b)).zone;
// going from `lvl` to lvl + 1: { add: housing added, pow: how much of it runs on power, cost }, or null at the top
// (on tile i: a level with a moonCost has its own recipe on the Moon, where there's no wood)
function upgradeStep(lvl, i = -1) {
  if (lvl >= CITY_MAX()) return null;
  const a = levelDef(lvl), b = levelDef(lvl + 1);
  return { add: b.housing - a.housing, pow: poweredHousing(lvl + 1) - poweredHousing(lvl), cost: i >= 0 && onMoon(i) && b.moonCost || b.cost };
}
// how much of its powered housing a country can fill right now (0..1): its cities share the spare power evenly
const poweredShare = c => c && c.pw && c.pw.capPow > 0 ? clamp((c.powCap || 0) / c.pw.capPow, 0, 1) : 0;
// how many people a city houses right now: its unpowered housing, plus the part of the rest its country can power.
// An AI nation's cities count as fully powered.
// A damaged city houses only its hit points' share of that (but never less than the shell floor); `whole`: as if healthy.
function settlementCap(b, whole) {
  const lvl = cityLevel(b), k = whole ? 1 : hpShare(b);
  const extra = b.garrison || 0;                   // a garrison (the ?garrison= cheat): that many more people it holds
  if (!owner[b.i]) return levelDef(lvl).housing * k + extra;
  return (unpoweredHousing(lvl) + poweredHousing(lvl) * poweredShare(countryAt(b.i))) * k + extra;
}
// a city's hit points, 0..1 (b.harm = the share lost; 0 or missing = healthy, so old saves load as healthy)
const cityHp = b => 1 - clamp(b.harm || 0, 0, 1);
const hpPct = b => `${Math.round(cityHp(b) * 100)}%`;
// a city's hit points when healthy: its level's (b.harm stays a share, so a city that grows keeps its % and old saves load
// with their level's hit points), and what it has left
const cityMaxHp = b => levelDef(cityLevel(b)).hp || 100;
const hpLeft = b => Math.max(0, Math.round(cityHp(b) * cityMaxHp(b)));
const hpText = b => `${fmtNum(hpLeft(b))} / ${fmtNum(cityMaxHp(b))}`;
// how many of a weapon's hits a healthy city of this level takes before it falls
const hitsToFall = (b, w) => Math.ceil(cityMaxHp(b) / CFG.weapons[w].hpHit - 1e-9);
// the share of its housing (and storage, and power) a city has right now: its hit points, down to the shell floor
const hpShare = b => Math.max(cityHp(b), CFG.settlement.shellFloor);
// How short of power one of your buildings is: null when it has all it needs (or needs none), else { have, need } in MW
// and f, the share it gets. Machines all get their country's share (c.sat); a city from City up gets the power its
// powered housing can draw (the same numbers its card shows). Drawing and cards only.
function lowPowerOf(b, c = countryAt(b.i)) {
  if (!c || !c.pw) return null;
  if (b.type === 'settlement') {
    const lvl = cityLevel(b), maxPow = poweredHousing(lvl) * hpShare(b);
    if (maxPow <= 0) return null;
    const powered = Math.max(0, settlementCap(b) - unpoweredHousing(lvl) * hpShare(b) - (b.garrison || 0));
    if (maxPow - powered <= 0.5) return null;
    const S = CFG.settlement.perMW;
    return { have: powered / S, need: maxPow / S, f: powered / maxPow };
  }
  const use = CFG.buildings[b.type]?.use, f = c.sat ?? 1;
  return use > 0 && f < 0.995 ? { have: use * f, need: use, f } : null;
}
const fmtMW = v => v < 10 ? (Math.round(v * 10) / 10).toString() : fmtNum(v);
const lowPowerText = L => `Low power: ${fmtMW(L.have)} of ${fmtMW(L.need)} MW`;
// the people a city may not be shelled below (only troops finish it): the floor of its housing when healthy
const shellFloor = b => CFG.settlement.shellFloor * settlementCap(b, true);
// a shell or missile lands on a city: `frac` of its people die, it loses `hit` of its hit points, and whoever no longer
// has a home there dies too. Returns how many died, or -1 if that hit took it to 0%: then the caller removes it
// (razeCity), with everyone still in it.
function damageCity(b, frac, hit) {
  if ((b.harm || 0) + hit >= 1 - 1e-9) return -1;
  let died = shellCity(b, frac);
  const was = hpShare(b), cap = settlementCap(b) - (b.garrison || 0);
  b.harm = (b.harm || 0) + hit;
  const now = cap * hpShare(b) / was + (b.garrison || 0);   // (the country's power share holds until the next recompute)
  if ((b.pop || 0) > now) died += hurtCity(b, b.pop - now);
  b.hitAt = game.time;                             // and it stops regrowing for a while
  b.hitFx = game.time;
  game.bldDirty = true;                            // it houses, stores and draws less now
  return died;
}
// who holds tile i: 'p<player>', 'n<nation>' or '' (free land). Ruins and loot remember this, not the country,
// whose id can change when a country splits or joins another.
const holderOf = i => owner[i] ? 'p' + (owner[i] - 1) : aiOf[i] ? 'n' + (aiOf[i] - 1) : '';
const holderName = h => h[0] === 'p' ? playerName(+h.slice(1)) : h[0] === 'n' ? (game.nations[+h.slice(1)] || {}).full || 'a nation' : 'nobody';
const RES_WORD = { wood: 'wood', stone: 'stone', iron: 'iron', uranium: 'uranium', helium: 'helium-3' };
// a city becomes ruins: everyone left in it dies, and it houses, stores and guards nothing until someone else takes it
function ruinCity(b) {
  hurtCity(b, b.pop || 0);
  b.type = 'ruin'; building[b.i] = BLD_CODE.ruin;
  b.pop = 0; b.harm = 0; b.garrison = 0; b.hitAt = undefined;
  b.lord = holderOf(b.i);                          // its own holder can't bring it back: only someone who takes the land
  game.bldDirty = true;
}
// a city shelled down to 0% hit points (m: the shell or missile): everyone in it dies and it lies in ruins. Its
// owner is told; losing a country's or a nation's last city is checkEliminations' to handle (next step).
function razeCity(b, m) {
  const i = b.i, c = countryAt(i), n = nationAt(i), died = Math.round(hurtCity(b, b.pop || 0)), name = cityName(b);
  const how = m.w === 'missile' ? 'by missiles' : 'by shelling', [x, y] = tileCenter(i), pid = shotPlayer(m);
  ruinCity(b);
  floatText(x, y - 2.5, `${name} in ruins`, '#ff7a6b');
  const dead = died ? `: ${fmtNum(died)} people died` : '';
  if (c) tell(c.player, `A ${name} in ${c.full} was destroyed ${how}${dead}. Its ruins house no one, and whoever takes that land gets it as a city, with a share of ${c.short}'s goods`, { alert: true, at: [x, y] });
  if (n && pid >= 0) tell(pid, `You destroyed a ${name} of ${n.full}${dead}. Take its land and the ruins become your city, with a share of their iron`, { at: [x, y] });
}
// A city (or ruins) changing hands carries off its share of the loser's goods: the loser's stock split evenly over
// all its cities and ruins in that country (a nation: its iron). They wait on the building as b.loot until the
// next step hands them to whoever holds it then (takeSpoils).
function plunderAt(b) {
  const c = countryAt(b.i), n = c ? null : nationAt(b.i);
  if (!c && !n) return;
  const mine = c ? q => owner[q.i] && countryOf[q.i] === c.id : q => aiOf[q.i] === n.id + 1;
  const k = game.buildings.filter(q => (q.type === 'settlement' || q.type === 'ruin') && mine(q)).length || 1;
  const L = b.loot || (b.loot = {});
  if (c) for (const r of CARGO_RES) { const v = (c.res[r] || 0) / k; if (v > 0) { c.res[r] -= v; L[r] = (L[r] || 0) + v; } }
  else { const v = (n.iron || 0) / k; n.iron -= v; L.iron = (L.iron || 0) + v; }
  b.lootFrom = holderOf(b.i);
}
// A country or nation that falls (land freed): its cities stay behind as ruins, and its whole stock is split
// between them, for whoever claims each one first.
function leaveRuins(tiles) {
  const by = new Map();
  for (const i of tiles) {
    const b = building[i] && buildingAt(i), w = b && (b.type === 'settlement' || b.type === 'ruin') && (countryAt(i) || nationAt(i));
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
      if (w.res) { for (const r of CARGO_RES) if (w.res[r] > 0) T[r] = (T[r] || 0) + w.res[r] / L.length; }
      else if (w.iron > 0) T.iron = (T.iron || 0) + w.iron / L.length;
      b.lootFrom = from; b.lord = '';
    }
    if (w.res) for (const r of CARGO_RES) w.res[r] = 0; else w.iron = 0;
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
function takeSpoils(b, h, back, L) {
  const name = cityName(b), from = b.lootFrom, [x, y] = tileCenter(b.i);
  if (back) { b.type = 'settlement'; building[b.i] = BLD_CODE.settlement; b.pop = 0; b.harm = 0; delete b.lord; b.bump = game.time; }
  const got = [], gone = [];
  if (L) {
    const c = countryAt(b.i), n = c ? null : nationAt(b.i);
    for (const r of CARGO_RES) {
      const v = L[r] || 0;
      if (v < 0.5) continue;
      gone.push(`${fmtNum(Math.floor(v))} ${RES_WORD[r]}`);
      if (c) { c.res[r] = (c.res[r] || 0) + v; got.push(`${fmtNum(Math.floor(v))} ${RES_WORD[r]}`); }
      else if (n && r === 'iron') n.iron = (n.iron || 0) + v;
    }
    delete b.loot; delete b.lootFrom;
  }
  game.bldDirty = true;
  if (back) floatText(x, y - 2.5, `${name} rebuilt`, '#f2c14e');
  if (got.length) floatText(x, y - 1.6, `+ ${got.join(', ')}`, '#f2c14e');
  if (h[0] === 'p') {
    const what = back ? `You took the ruins of a ${name}: it's your city now, and your people will move in` : `You took a ${name}`;
    if (back || got.length) tell(+h.slice(1), `${what}${got.length ? `. You carried off ${got.join(', ')}${from ? ` from ${holderName(from)}` : ''}` : ''}`, { good: true, at: [x, y] });
  }
  if (from && from[0] === 'p' && from !== h && gone.length) tell(+from.slice(1), `${Cap(holderName(h))} took a ${name} of yours, and the ${gone.join(', ')} stored there`, { alert: true, at: [x, y] });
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
    if ((b.type !== 'settlement' && b.type !== 'ruin') || b.i === i) continue;   // (ruins too: they can come back)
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
  if (!step) return toast(`A ${levelName(lvl, b.i)} is as big as a city gets`);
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
  const mw = step.pow / S.perMW;
  floatText(x, y - 2, `Now a ${cityName(b)}: +${fmtNum(step.add)} homes${mw > 0 ? `, ${fmtNum(step.pow)} of them on ${fmtNum(mw)} MW` : ''}`, '#f2c14e');
  if (mw > 0) {
    const spare = c.mw ? Math.max(0, c.mw.max - c.mw.need) : 0;
    if (spare < mw * 0.99) toast(`${c.short}'s cities need ${fmtNum(Math.ceil((c.pw.capPow - (c.powCap || 0)) / S.perMW))} MW more power to fill their new housing: build burners or solar there`);
  }
}
// ---------- people live in cities ----------
// Each settlement keeps its own people (b.pop). The country (or nation) total, who.people, is still what most of the
// game spends from and adds to; this keeps the two in step once a tick:
// - people spent or lost from the total come out of every city in proportion to its people;
// - people added to the total (growth, arrivals, troops coming home) move into the cities with room, except cities
//   under fire, which don't regrow;
// - a city holding more than it houses (its power dropped) sends the extra out: they wait in the total, move to a
//   city with room, or die off slowly like any people over the country's housing.
// Whatever hits one city on its own (shells, troops) comes off that city and the total together (hurtCity).
function syncCityPop() {
  const by = new Map();
  for (const b of game.buildings) {
    if (b.type !== 'settlement') continue;
    const w = countryAt(b.i) || nationAt(b.i);
    if (!w) continue;
    let L = by.get(w);
    if (!L) by.set(w, L = []);
    L.push(b);
  }
  for (const [w, L] of by) {
    let sum = 0;
    for (const b of L) { b.pop = Math.min(b.pop || 0, settlementCap(b)); sum += b.pop; }
    const d = w.people - sum;
    if (d < -1e-6) {
      const k = Math.max(0, w.people) / sum;
      for (const b of L) b.pop *= k;
    } else if (d > 1e-6) {
      let room = 0;
      for (const b of L) if (!underFire(b)) room += Math.max(0, settlementCap(b) - b.pop);
      if (room > 0) { const k = Math.min(1, d / room); for (const b of L) if (!underFire(b)) b.pop += Math.max(0, settlementCap(b) - b.pop) * k; }
    }
  }
}
// k people of this city die (shelled, or fighting troops): off the city and its country's total. Returns how many.
function hurtCity(b, k) {
  const w = countryAt(b.i) || nationAt(b.i);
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
// troops at a city's zone fight its people one for one: up to k on each side fall. Returns how many fell.
// `mine` = the city is yours (so its losses show in red).
function fightCity(b, k, mine) {
  const fell = hurtCity(b, k);
  if (fell <= 0) return 0;
  b.hitAt = game.time;                             // a city being fought doesn't regrow
  if (game.time - (b.hitFx || -9) > 0.35) b.hitFx = game.time;
  b.acc = (b.acc || 0) + fell;
  if (b.pop < 0.5 || (b.acc >= 5 && game.time - (b.accAt ?? -9) >= 0.8)) {   // one number every so often, not a pile
    const [x, y] = tileCenter(b.i);
    floatText(x, y - 1.6, b.pop < 0.5 ? 'Defenders gone: the city can be taken' : `-${Math.round(b.acc)} defenders`, mine ? '#ff7a6b' : '#7bd389');
    b.acc = 0; b.accAt = game.time;
  }
  return fell;
}
// hits a building can take (settlements have hit points as a share instead: see damageCity)
const hpOf = () => CFG.hp.other;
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

// ---------- collectors: each works the deposit tiles within its reach ----------
const HARVESTS = { cabin: ['forest'], camp: ['stone', 'iron', 'uranium'], rig: ['stone', 'iron', 'uranium'], extractor: ['helium'] };
const POWERED = t => t === 'rig' || t === 'extractor';   // collectors run on power, not workers
const harvStamp = new Int32Array(N), harvD = new Uint16Array(N), harvBy = new Int32Array(N);
let harvN = 0;
const isHarvested = i => harvStamp[i] === harvN;
// can a collector of this type work tile t? `side` is whose land it stands on (see sideOf): yours or a nation's
const harvestable = (t, side, kinds) => depositOf[t] >= 0 && sideOf(t) === side && kinds.includes(deposits[depositOf[t]].type);
// Every deposit tile goes to the nearest collector that can work it. For your countries the counts land in the
// country's totals (people-run and rig-run separately) and on the collector itself (b.work, for the hover text).
// Nations mine the same way; all that matters for them is how many iron tiles they work.
function recomputeHarvest() {
  harvN++;
  const list = game.buildings.filter(b => HARVESTS[b.type] && sideOf(b.i)), { dx, dy, d2, n } = reachDisk(CFG.collectorReach);
  for (const q of game.nations) q.ironTiles = 0;
  for (let k = 0; k < list.length; k++) {
    const b = list[k], side = sideOf(b.i), kinds = HARVESTS[b.type], cx = b.i % W, cy = (b.i / W) | 0;
    b.work = { forest: 0, stone: 0, iron: 0, uranium: 0, helium: 0 };
    for (let j = 0; j < n; j++) {
      const x = cx + dx[j], y = cy + dy[j];
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const t = y * W + x;
      if (!harvestable(t, side, kinds)) continue;
      if (harvStamp[t] !== harvN || d2[j] < harvD[t]) { harvStamp[t] = harvN; harvD[t] = d2[j]; harvBy[t] = k; }
    }
  }
  for (let k = 0; k < list.length; k++) {
    const b = list[k], cx = b.i % W, cy = (b.i / W) | 0;
    const mine = owner[b.i], pw = mine ? game.countries[countryOf[b.i]].pw : null, into = mine ? (POWERED(b.type) ? pw.rigDep : pw.colDep) : null;
    let d1 = 1e9, d2b = 1e9;
    b.spots = [];                                  // the two nearest tiles it works: where its workers stand (not saved)
    for (let j = 0; j < n; j++) {
      const x = cx + dx[j], y = cy + dy[j];
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const t = y * W + x;
      if (harvStamp[t] !== harvN || harvBy[t] !== k || depositOf[t] < 0) continue;
      const kind = deposits[depositOf[t]].type;
      if (building[t]) { /* a building stands there (its own, or another): nowhere for a worker to stand */ }
      else if (d2[j] < d1) { d2b = d1; b.spots[1] = b.spots[0]; d1 = d2[j]; b.spots[0] = t; }
      else if (d2[j] < d2b) { d2b = d2[j]; b.spots[1] = t; }
      b.work[kind]++;
      if (mine) into[kind]++; else if (kind === 'iron') game.nations[aiOf[b.i] - 1].ironTiles++;
    }
  }
}
// what a new collector of this type on tile i would work: tiles nobody works yet, by kind, and tiles already taken
// how many tiles a work tally covers, every kind counted (uranium included)
const tilesWorked = w => DEP_TYPES.reduce((n, k) => n + (w[k] || 0), 0);
function harvestGain(i, type) {
  const side = sideOf(i), kinds = HARVESTS[type], fresh = { forest: 0, stone: 0, iron: 0, uranium: 0, helium: 0 };
  let shared = 0;
  if (side) eachInReach(i, t => {
    if (!harvestable(t, side, kinds)) return;
    if (isHarvested(t)) shared++; else fresh[deposits[depositOf[t]].type]++;
  }, CFG.collectorReach);
  return { fresh, shared };
}

function recomputeBuildings() {
  recomputeLand();
  for (const c of game.countries) { c.capBase = 0; c.ownedDep = { forest: 0, stone: 0, iron: 0, uranium: 0, helium: 0 }; c.pw = newPower(); c.geo.port = 0; }
  for (const b of game.buildings) {
    if (!owner[b.i]) continue;                    // an AI nation's building
    const def = CFG.buildings[b.type], c = game.countries[countryOf[b.i]];
    if (b.type === 'settlement') {               // housing that needs no power, and what its levels add on power
      const lvl = cityLevel(b), k = hpShare(b);    // a damaged city houses, powers and stores only its hit points' share
      c.capBase += unpoweredHousing(lvl) * k + (b.garrison || 0); c.pw.capPow += poweredHousing(lvl) * k;   // (a garrison: the ?garrison cheat)
      c.pw.cities++; c.pw.cityStore += levelDef(lvl).store * k;
    }
    const dep = def.moonStore && onMoon(b.i) ? def.moonStore : def.store;   // (a Moon pad: a big depot for the shuttles' loads)
    if (dep) for (const r in dep) c.pw.depot[r] = (c.pw.depot[r] || 0) + dep[r];
    if (def.use) c.pw.need += def.use;
    if (b.type === 'burner') c.pw.burners++;
    if (b.type === 'solar') c.pw.solar++;
    if (b.type === 'nuclear') c.pw.nukes++;
    if (b.type === 'fusion') c.pw.fusions++;
    if (AIMED_BY[b.type]) for (const [r, n] of Object.entries(shotCost(CFG.weapons[AIMED_BY[b.type]], b.i)))   // a silo: keep a shot's worth in stock
      c.pw.ammo[r] = Math.max(c.pw.ammo[r] || 0, n);
    if (b.type === 'drill') c.pw.drills++;
    if (b.type === 'pad') { c.pw.pads++; c.pw.padList.push(b); }
    if (b.type === 'dock') c.pw.dockList.push(b);
    if (def.workers) c.pw.workers += def.workers;
    if (b.type === 'port') c.geo.port++;
  }
  recomputeHarvest();
  pipesDirty = true;
  for (const c of game.countries) { c.powCap = Math.min(c.powCap || 0, c.pw.capPow); c.cap = c.capBase + c.powCap; }
  for (const c of game.countries) if (c.alive && c.tiles) retitle(c, !game.started);
  // (c.ownedDep used to be counted here over every deposit tile on the map; nothing reads it, so ownedDepOf(c) does it on demand)
  recomputeNations();
  game.bldDirty = false;
}

// Supply lines carry smart shipments. A station or port links to just one other: the one whose truck or boat founded
// its colony (see arriveAs), along the way the vehicle came. Every country has a wish list (supplyWish): what it wants in stock. A train or
// ship leaving a stop loads what the countries down the line are short of (needBeyond), out of what this country
// has above its own wish list. So goods flow from the best-supplied countries to the neediest, hop by hop, and a
// colony two links away gets fed through the one in between. Ice colonies (rocket country) wish for a lot of stone
// and iron, so the rest of the empire keeps them supplied. People move too: toward the country with more room.
const CARGO_RES = ['wood', 'stone', 'iron', 'uranium', 'helium'];
// how fast a link's vehicle runs, in route steps a second (a shuttle's route is a single step: pad to pad)
const linkSpeed = L => L.kind === 'rail' ? CFG.trainSpeed : L.kind === 'sea' ? CFG.shipSpeed : 1 / CFG.rocket.shuttleTrip;
const cargoSum = o => CARGO_RES.reduce((a, r) => a + (o[r] || 0), 0);   // goods in a load (not people)
function unloadAt(L, C) {
  if (L.cargo && C) {
    for (const r of CARGO_RES) C.res[r] = (C.res[r] || 0) + (L.cargo[r] || 0);
    C.people += L.cargo.people;
    const from = liveCountry(L.cargo.from ?? -1);
    if (isRocketCountry(C) && from && from !== C && !C.fed && L.cargo.wood + L.cargo.stone + L.cargo.iron > 0) {
      C.fed = true;                                // say so the first time an ice colony gets supplies
    }
  }
  L.cargo = null; L.to = -1;
}
const isRocketCountry = C => C.geo.ice > 0 || C.pw.drills > 0 || C.pw.pads > 0;
// how many people a country keeps on hand: its workers plus a crew to expand with (see CFG.supply)
const crewOf = C => C.pw.workers + (isRocketCountry(C) ? CFG.supply.iceCrew : CFG.supply.crew);
// what a country wants in stock: enough to keep building, a reserve once it's established, and for an
// ice colony the stone and iron for drills, a launch pad and rockets. Never more than it can store.
// On top of that: what it asked for and couldn't build, what it has been spending on buildings lately, and the iron
// its launch pads still need for the rockets they're assembling.
function supplyWish(C) {
  const S = CFG.supply, w = { people: crewOf(C) };
  const moon = moonCountry(C);
  for (const r of CARGO_RES) {
    if (moon && r === 'wood') { w[r] = Math.min(roomFor(C, r), demandOf(C, r)); continue; }   // nothing up there needs wood: only what it asks for
    const store = storeOf(C, r);
    w[r] = Math.min(roomFor(C, r), Math.max(S.base[r], store * S.keep) + (isRocketCountry(C) ? S.ice[r] : 0) + (r === 'uranium' && C.pw.nukes ? S.nuke : 0) + (r === 'helium' && C.pw.fusions ? S.fusion : 0) + (C.pw.ammo[r] || 0) + demandOf(C, r));
  }
  return w;
}
const storeOf = (C, r) => C.store ? C.store[r] : CFG.storage[r].base;
// how much of a good a country can be supplied with: its storage, or more when it asked for more to build
// something, or a weapon of its needs more per shot (goods shipped in don't need storage room)
const roomFor = (C, r) => Math.max(storeOf(C, r), askOf(C, r), (C.pw && C.pw.ammo && C.pw.ammo[r]) || 0);
// (while a request is live, i.e. its ask hasn't faded out, it never counts for less than the build's whole cost, `cost`:
// a fading ask would leave the wish a fraction under it, and a big build would wait forever for its last unit)
const askOf = (C, r) => (C.ask ? Math.max(C.ask[r] || 0, (C.ask[r] > 0 && C.askCost ? C.askCost[r] || 0 : 0)) : 0);
const usedOf = (C, r) => (C.used ? C.used[r] || 0 : 0);
function padIronNeed(C) {
  let n = 0;
  for (const b of C.pw.padList || []) if (!b.paused) n += Math.max(0, CFG.rocket.iron - (b.rocket ? b.rocket.iron : 0));
  return n;
}
const demandOf = (C, r) => askOf(C, r) + usedOf(C, r) + (r === 'iron' ? padIronNeed(C) : 0) + dockNeed(C, r);
// is a country pressing for this resource: it asked for it, or it's busy building with it?
const pressing = (C, r) => askOf(C, r) >= 1 || usedOf(C, r) >= CFG.supply.busyMin;
// the least a country keeps when another one is pressing for something: its base stock plus its own demand
const floorOf = (C, r) => Math.min(roomFor(C, r), CFG.supply.base[r] + demandOf(C, r));
// what a country can give away: above its wish list, or (to someone pressing for it) above its floor
const spareOf = (C, r, press, wish = supplyWish(C)) => Math.max(0, C.res[r] - (press ? floorOf(C, r) : wish[r]));
// spending on buildings: it wants that much back in stock, and it no longer needs what it had asked for
function noteSpend(C, cost) {
  if (!C.used) C.used = { wood: 0, stone: 0, iron: 0, uranium: 0, helium: 0 };
  if (!C.ask) C.ask = { wood: 0, stone: 0, iron: 0, uranium: 0, helium: 0 };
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
  for (let h = 0; h < q.length; h++) {
    const C = q[h], w = supplyWish(C), inc = incomingTo(C);
    for (const r of CARGO_RES) { need[r] += w[r] - (C.res[r] || 0) - inc[r]; if (pressing(C, r)) press[r] = true; }
    need.people += w.people - C.people - inc.people;   // a country with more than its crew passes the rest on
    for (const n of adj.get(C) || []) if (!seen.has(n)) { seen.add(n); q.push(n); }
  }
  for (const r in need) need[r] = Math.max(0, need[r]);
  need.press = press;                              // goods someone down the line is pressing for
  return need;
}
function loadAt(L, src, dst) {
  L.cargo = null; L.to = -1;
  if (!src || !dst || src === dst || src.player !== dst.player) return;
  const V = CFG.vehicles[L.kind], cargo = { wood: 0, stone: 0, iron: 0, uranium: 0, helium: 0, people: 0, from: src.id };
  const wish = supplyWish(src), need = needBeyond(src, dst);
  let room = V.cargo;
  for (const press of [true, false]) {             // goods someone down the line asked for first, then the rest
    const rs = CARGO_RES.filter(r => !!need.press[r] === press), want = {};
    let total = 0;
    // (a pressed good's need is rounded up to whole units: 99.3 of 100 still needs the 100th unit brought)
    for (const r of rs) { want[r] = Math.min(press ? Math.ceil(need[r] - 1e-6) : need[r], spareOf(src, r, press, wish)); total += want[r]; }
    const k = total > room ? room / total : 1;     // a full hold is split across what's wanted
    for (const r of rs) { cargo[r] = Math.floor(want[r] * k); room -= cargo[r]; }
    // whole units the floors left over go to the largest remainders (ties in CARGO_RES order), never past what's wanted
    const left = rs.filter(r => cargo[r] + 1 <= want[r]).sort((a, b) => (want[b] * k - cargo[b]) - (want[a] * k - cargo[a]));
    for (const r of left) { if (room < 1) break; cargo[r]++; room--; }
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
  for (const r of CARGO_RES) s[r] = Math.max(0, w[r] - T.res[r] - inc[r]);
  return s;
}
// A build failed for lack of goods: the country asks for them, and its supply lines bring what's asked first.
const aAn = s => (/^[aeiou]/i.test(s) ? 'an ' : 'a ') + s.toLowerCase();
const awaiting = new Map();                      // (this screen only) country id -> the build it asked goods for
function askFor(C, cost, what, at) {
  const short = Object.entries(cost).filter(([r, n]) => C.res[r] < n);
  const goods = short.filter(([r]) => CARGO_RES.includes(r));
  if (!goods.length) return toast(`${C.short} doesn't have enough ${short.length ? short[0][0] : 'resources'}`);
  if (!C.ask) C.ask = { wood: 0, stone: 0, iron: 0, uranium: 0, helium: 0 };
  if (!C.askCost) C.askCost = { wood: 0, stone: 0, iron: 0, uranium: 0, helium: 0 };
  for (const [r, n] of goods) { C.ask[r] = Math.min(Math.max(storeOf(C, r), n), C.ask[r] + n); C.askCost[r] = Math.max(C.askCost[r] || 0, Math.ceil(n)); }
  const lack = goods.map(([r, n]) => `${Math.ceil(n - C.res[r])} ${resWord(r)}`).join(' and ');
  let soon = Infinity;
  for (const L of game.links) {
    if (!L.cargo || liveCountry(L.to) !== C || !goods.some(([r]) => L.cargo[r] >= 1)) continue;
    const end = L.dir > 0 ? L.path.length - 1 : 0;
    soon = Math.min(soon, Math.abs(end - L.t) / linkSpeed(L));
  }
  const linked = game.links.some(L => countryAt(L.a) === C || countryAt(L.b) === C);
  const forWhat = what ? ` for ${aAn(what)}` : '';
  if (!linked) return toast(`${C.short} is short ${lack}${forWhat}, and it has no supply line: build a station or harbor there`);
  // its only line is a shuttle whose home pad isn't sending it (switched to Launch, or paused): say how to start it
  const grounded = game.links.filter(L => L.kind === 'rocket' && countryAt(L.b) === C).map(L => buildingAt(L.a)).filter(p => p && p.type === 'pad' && (!ferrying(p) || p.paused));
  const other = game.links.some(L => (countryAt(L.a) === C || countryAt(L.b) === C) && !(L.kind === 'rocket' && countryAt(L.b) === C && grounded.includes(buildingAt(L.a))));
  if (grounded.length && !other) {
    const H = countryAt(grounded[0].i);
    return toast(`${C.short} is short ${lack}${forWhat}, but its supply shuttle is grounded: the launch pad in ${H ? H.short : 'its home country'} is ${grounded[0].paused ? 'paused' : 'set to launch rockets'}. Open that pad and press ${grounded[0].paused ? 'Resume' : 'its Supply button'}`);
  }
  if (PID === ME) awaiting.set(C.id, { cost: Object.fromEntries(goods), what, at, t: game.time });
  toast(`Requested ${lack}${forWhat} in ${C.short}. ${soon < Infinity ? `On its way: ${secs(soon)}` : 'Trains and ships will bring it.'}`, { good: true, at });
}
// a requested build's goods are all in: say so (gives up after 5 minutes, or if the country is lost)
function checkAwaiting() {
  for (const [id, w] of awaiting) {
    const C = liveCountry(id);
    if (!C || C.player !== ME || game.time - w.t > 300) { awaiting.delete(id); continue; }
    if (Object.entries(w.cost).some(([r, n]) => (C.res[r] || 0) < n)) continue;
    awaiting.delete(id);
    asPlayer(SYS, () => toast(`${C.short} has the goods${w.what ? ` for ${aAn(w.what)}` : ''} now: build it`, { good: true, at: w.at }));
  }
}

// which of your countries is closest to a spot (measured to its border)
// (the frontier holds every player's border; pfront the borders between players. A push starts at your nearest one
// on the same world as the spot, so a Moon colony never sends troops to Earth or back; none there: no country)
function nearestCountryTo(tx, ty) {
  const moon = onMoon(idx(tx, ty));
  let country = null, tile = -1, bd = Infinity;
  for (const edge of [frontier, pfront]) for (const i of edge) {
    if (isMine(i) || onMoon(i) !== moon) continue;
    const x = i % W, y = (i / W) | 0, d = (x - tx) ** 2 + (y - ty) ** 2;
    if (d >= bd) continue;
    for (const [dx, dy] of DIRS4) {
      const nx = x + dx, ny = y + dy;
      if (!inb(nx, ny) || !isMine(idx(nx, ny))) continue;
      const c = countryAt(idx(nx, ny));
      if (c) { country = c; tile = i; bd = d; break; }
    }
  }
  return { country, tile };
}

// ---------- unlocks: your empire's peak population opens up new buildings ----------
// (in a shared world every player's peak is kept in game.peaks; game.peakPop is this screen's player's)
const peakOf = pid => (game.peaks ? game.peaks[pid] || 0 : game.peakPop);
// moon: true = unlocked by landing on the Moon (holding land there, once), not by people. game.moonIn[pid] = 1 once a
// player has had land on the Moon; set in the step from the countries, so every screen agrees (and old saves catch up)
const landedMoon = pid => !!(game.moonIn && game.moonIn[pid]);
const isUnlocked = (type, pid = PID) => { const b = CFG.buildings[type]; return isCheater(pid) || (b.moon ? landedMoon(pid) && peakOf(pid) >= (b.peak || 0) : peakOf(pid) >= (b.unlock || 0)); };
// (the menus and the tech tree ask for this screen's player, ME: they are also redrawn from inside the step, where PID is the world)
const lockedWhy = b => b.peak ? `${b.name}: land on the Moon and grow your empire to ${fmtNum(b.peak)} people to unlock it` : b.moon ? `${b.name}: land on the Moon to unlock it` : `${b.name} unlocks when your empire reaches ${fmtNum(b.unlock)} people`;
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

// ---------- supply lines home ----------
// The shortest way from tile i to any tile of a route's path, over land (truck) or water (boat), within
// CFG.routeReach steps. A port starts from the water beside it. { path: the tiles after i, k: index reached } or null.
function legTo(i, route) {
  const boat = route.kind === 'boat', ok = t => (boat ? biome[t] === OCEAN : railable(t));
  const want = new Map();
  route.path.forEach((t, k) => want.set(t, k));    // a tile visited twice counts at its later index (shorter way home)
  const from = new Map(), dist = new Map(), q = [];
  const x0 = i % W, y0 = (i / W) | 0;
  const add = (n, p, d) => { from.set(n, p); dist.set(n, d); q.push(n); };
  if (boat) {
    for (const [dx, dy] of DIRS8) if (inb(x0 + dx, y0 + dy) && ok(idx(x0 + dx, y0 + dy))) add(idx(x0 + dx, y0 + dy), -1, 1);
  } else add(i, -1, 0);
  for (let h = 0; h < q.length; h++) {
    const cur = q[h];
    if (want.has(cur)) {
      const path = [];
      for (let p = cur; p !== -1; p = from.get(p)) path.push(p);
      path.reverse();
      if (!boat) path.shift();                     // that's i itself
      return { path, k: want.get(cur) };
    }
    if (dist.get(cur) >= CFG.routeReach) continue;
    const x = cur % W, y = (cur / W) | 0;
    for (const [dx, dy] of DIRS8) {
      if (!inb(x + dx, y + dy)) continue;
      const n = idx(x + dx, y + dy);
      if (!from.has(n) && ok(n)) add(n, cur, dist.get(cur) + 1);
    }
  }
  return null;
}
// A colony's station (port) links back along the road (sea lane) its truck (boat) took from home, if that
// station (port) still stands: from tile i to the nearest point of the route, then along it back home.
function routePlan(i, type) {
  const kind = type === 'station' ? 'truck' : 'boat', C = countryAt(i);
  for (const r of game.routes) {
    if (r.kind !== kind || r.home === i || building[r.home] !== BLD_CODE[type] || liveCountry(r.colony) !== C || !isMine(r.home)) continue;
    const leg = legTo(i, r);
    if (!leg) continue;
    const path = [i];
    for (const t of [...leg.path, ...r.path.slice(0, leg.k).reverse(), r.home]) if (path[path.length - 1] !== t) path.push(t);
    const home = countryAt(r.home);
    return { path, to: r.home, tiles: path.length, extra: null, route: r, homeName: home ? home.short : 'home' };
  }
  // no road left to follow (a colony from an old save, or a bot's): if this country has no way home at all yet
  // (no rail, sea lane or shuttle, and no truck road or boat course whose station or port still stands),
  // a new station lays fresh track to the nearest station of yours in another country, paid per tile
  if (type !== 'station' || !C || !cutOff(C)) return null;
  return railHome(i, C);
}
const cutOff = C => !game.links.some(L => countryAt(L.a) === C || countryAt(L.b) === C)
  && !game.routes.some(r => building[r.home] && liveCountry(r.colony) === C);
let railSeen = null, railStamp = 0, railFrom = null;
function railHome(i, C) {
  if (!railSeen) { railSeen = new Int32Array(W * H); railFrom = new Int32Array(W * H); }
  const stamp = ++railStamp, dist = new Map([[i, 0]]), q = [i];
  railSeen[i] = stamp; railFrom[i] = -1;
  for (let h = 0; h < q.length; h++) {
    const cur = q[h];
    if (cur !== i && building[cur] === BLD_CODE.station) {
      const D = countryAt(cur);
      if (D && D !== C && D.player === C.player) {
        const path = [];
        for (let p = cur; p !== -1; p = railFrom[p]) path.push(p);
        path.reverse();
        const extra = {};
        for (const [r, n] of Object.entries(CFG.railPerTile)) extra[r] = Math.ceil(n * (path.length - 1));
        return { path, to: cur, tiles: path.length, extra, route: null, homeName: D.short };
      }
    }
    const d = dist.get(cur);
    if (d >= CFG.railReach) continue;
    const x = cur % W, y = (cur / W) | 0;
    for (const [dx, dy] of DIRS8) {
      if (!inb(x + dx, y + dy)) continue;
      const n = idx(x + dx, y + dy);
      if (railSeen[n] === stamp || !railable(n)) continue;
      railSeen[n] = stamp; railFrom[n] = cur; dist.set(n, d + 1); q.push(n);
    }
  }
  return null;
}

// what placing a station/port at tile i would link to: only the way home of a colony whose own one is gone (cached while hovering)
let planCache = { key: null, val: null };
function linkPlan(i, type) {
  const key = `${type}:${i}:${game.stations.length}:${game.ports.length}:${game.routes.length}:${game.bridges.length}:${game.links.length}`;
  if (planCache.key === key) return planCache.val;
  planCache = { key, val: routePlan(i, type) };
  return planCache.val;
}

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
    if (near) return `Too close to ${near.type === 'ruin' ? 'the ruins of a' : aiOf[near.i] ? nationAt(near.i).short + "'s" : 'your'} ${cityName(near).toLowerCase()}: cities need ${CFG.settlement.spacing} tiles between them`;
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
    const near = game.buildings.find(b => owner[b.i] === owner[i] && HARVESTS[b.type]?.some(t => HARVESTS[type].includes(t))
      && (b.i % W - x) ** 2 + (((b.i / W) | 0) - y) ** 2 <= R * R);
    if (near) return `Too close to your ${CFG.buildings[near.type].name.toLowerCase()}: it already works the ${type === 'cabin' ? 'trees' : type === 'extractor' ? 'helium-3' : 'rock'} within ${R} tiles of it`;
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
  if (cam.follow === 'moon') return true;          // locked onto the Moon: its prices (and its build bar)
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
  noteBuilt(type, i);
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

// ======================================================================
// pushes (left-click) and expeditions (vehicles launched from a station or port)
// ======================================================================
let pushId = 0, expeditionId = 0;
// people per click come from the country that will do the work
// the send-%: the one that came with the command being worked out (every screen the same), else this screen's slider
let cmdPct = null;
const pctNow = () => cmdPct ?? game.sendPct;
const sendFrom = (C, pct = pctNow()) => Math.floor((C ? freePeople(C) : 0) * pct / 100);

function startPush(tx, ty, pct = pctNow()) {
  if (!Number.isInteger(tx) || !Number.isInteger(ty) || !inb(tx, ty)) return;
  const target = idx(tx, ty), b = biome[target];
  if (b === OCEAN) return toast(`Can't expand into water. Build a port and launch a boat from it.`);
  if (b === WALL || b === VOID) return toast('Nothing to claim there: that is the edge of the world.');
  if (truceAt(target, PID)) return toast(`You have a truce with ${sideName(rivalAt(target, PID))}: break it first to attack`);
  const { country: src, tile } = nearestCountryTo(tx, ty);
  if (!src) return toast('No border of yours to expand from on this world');
  const n = sendFrom(src, pct);
  if (n < 1) return toast(`${src.short} doesn't have enough people. Wait for them to regrow.`);
  src.people -= n;
  const [lx, ly] = tileCenter(tile);
  game.pushes.push({ id: pushId++, country: src.id, tx, ty, budget: n, start: n, work: 0, mx: null, my: null, lx, ly });
}

// stop every advance of yours: the people not used up yet walk back home and count as free again
function haltPushes() {
  let back = 0;
  for (const p of game.pushes) {
    const c = liveCountry(p.country);
    if (!c || c.player !== PID || p.done) continue;
    if (p.budget > 0) { c.people += p.budget; back += p.budget; }
    p.budget = 0; p.done = true;
  }
  game.pushes = game.pushes.filter(p => !p.done);
  if (back > 0) toast(`Advance stopped: ${fmtNum(back)} people head back home`);
}
const myPushes = () => game.pushes.some(p => !p.done && liveCountry(p.country)?.player === ME);

function stepPush(p, dt) {
  const owner0 = liveCountry(p.country);           // follow merges
  if (!owner0 || truceAt(idx(p.tx, p.ty), owner0.player)) { p.done = true; return; }   // (a truce since: the push stops)
  const cid = p.country = owner0.id;
  p.work += CFG.pushWorkPerSec(p.budget) * dt;
  const grassCost = CFG.tileCost.grass;
  if (p.work < 1) return;
  // The front: this country's frontier tiles within a band of the closest one to the target.
  // Inside the band, pick randomly (preferring tiles already hugged by territory),
  // so the border advances as a wide, slightly ragged front instead of a spike.
  let minD = Infinity;
  const band = 4 + Math.sqrt(p.start) * 1.3;
  const mine = [], me1 = owner0.player + 1;
  for (const i of pfront) if (!owner[i]) pfront.delete(i);   // (stale: no one's now. Our own border tiles stay: they're where the other player pushes into us)
  // (same order as before without copying both sets each step; a tile already further than the band in x or y
  // can never make the front, since the closest distance only shrinks)
  for (const edge of [frontier, pfront]) for (const i of edge) {
    if (owner[i] === me1) continue;
    const x = i % W, y = (i / W) | 0;
    if (Math.abs(x - p.tx) > minD + band || Math.abs(y - p.ty) > minD + band) continue;
    let on = 0, ours = false;
    for (const [dx, dy] of DIRS4) {
      const nx = x + dx, ny = y + dy;
      if (!inb(nx, ny)) continue;
      const n = idx(nx, ny);
      if (owner[n]) { on++; const c = liveCountry(countryOf[n]); if (c && c.id === cid) ours = true; }
    }
    if (!ours) continue;
    const d = Math.hypot(x - p.tx, y - p.ty);
    mine.push({ i, d, on });
    if (d < minD) minD = d;
  }
  const cands = [];
  for (const m of mine) if (m.d <= minD + band && !truceAt(m.i, owner0.player)) cands.push({ i: m.i, s: (m.d - minD) / band * 1.2 - m.on * 0.45 + pushRand() });
  cands.sort((a, b) => a.s - b.s);
  const cities = allCities(), fought = new Set(), guns = turretsNow(), slow = CFG.turret.slow;
  let guarded = 0;
  const took = [];
  p.hit = [];                                      // the front this step: what turrets in reach shoot at
  logFront(p, false);                              // (screen only: the glow along the land it takes)
  for (const c of cands) {
    if (owner[c.i] === me1) continue;             // (another player's land can be taken: that's war between you)
    // inside a city's zone: its people stand in the way, and fall one for one with your troops until none are left
    const g = guardAt(c.i, cid + 1, cities);
    if (g) {
      guarded++;
      if (fought.has(g)) continue;
      fought.add(g);
      const foe = nationAt(g.i);
      if (foe) provoke(foe, owner0.player);
      const fell = fightCity(g, Math.min(p.budget, p.work), false);
      if (foe && foe.alive) warStat(foe, owner0.player).pain += fell;   // its defenders falling: a hard war for it
      p.work -= fell; p.budget -= fell;
      p.hit.push(c.i);
      if (owner[c.i] && owner[c.i] !== me1) { p.vs = p.vs || []; if (!p.vs.includes(owner[c.i] - 1)) p.vs.push(owner[c.i] - 1); game.pwar[tkey('p' + owner0.player, 'p' + (owner[c.i] - 1))] = 1; }
      const cx = c.i % W + 0.5, cy = ((c.i / W) | 0) + 0.5;
      p.lx = cx; p.ly = cy;
      if (p.work < 1 || p.budget < 0.5) break;
      continue;
    }
    const cost = tileCost(c.i), work = cost / grassCost * (guns.length && underGuns(c.i, guns) ? slow : 1);
    if (cost > p.budget) continue;
    if (work > p.work) break;
    p.work -= work; p.budget -= cost;
    p.hit.push(c.i);
    if (owner[c.i] && owner[c.i] !== me1) { p.vs = p.vs || []; if (!p.vs.includes(owner[c.i] - 1)) p.vs.push(owner[c.i] - 1); game.pwar[tkey('p' + owner0.player, 'p' + (owner[c.i] - 1))] = 1; }
    claim(c.i, cid, true);
    took.push(c.i);
    if (p.work < 1) break;
  }
  // The marker (and its troop count) goes where the troops are taking land right now: the tile taken this step
  // nearest the middle of all of them. (It used to stay by the target, so a big push whose land near the target
  // ran out seemed stuck there while it was really advancing elsewhere.)
  if (took.length) {
    let ax = 0, ay = 0;
    for (const t of took) { ax += t % W; ay += (t / W) | 0; }
    ax /= took.length; ay /= took.length;
    let best = took[0], bd = Infinity;
    for (const t of took) { const d = (t % W - ax) ** 2 + (((t / W) | 0) - ay) ** 2; if (d < bd) { bd = d; best = t; } }
    p.lx = best % W + 0.5; p.ly = ((best / W) | 0) + 0.5;
  }
  let cheapest = Infinity;
  for (let j = 0; j < Math.min(cands.length, 40); j++) cheapest = Math.min(cheapest, tileCost(cands[j].i));
  if (!cands.length || p.budget < 0.5 || (!guarded && p.budget < Math.max(cheapest, grassCost))) p.done = true;
}

// the tile just outside a country's border that's closest to a spot (falls back to its centre)
function borderTileOf(C, tx, ty) {
  let best = -1, bd = Infinity;
  for (const i of frontier) {
    const d = (i % W - tx) ** 2 + (((i / W) | 0) - ty) ** 2;
    if (d >= bd) continue;
    const x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of DIRS4) {
      const n = idx(x + dx, y + dy);
      if (inb(x + dx, y + dy) && owner[n] && liveCountry(countryOf[n]) === C) { best = i; bd = d; break; }
    }
  }
  return best >= 0 ? best : idx(Math.floor(C.lx), Math.floor(C.ly));
}
const KIT_RES = ['wood', 'stone', 'iron'];      // what an expedition takes along (never uranium)
// Supplies to get a colony started: the send-% of each stockpile, but at least the basic kit if home has it.
// `paying` is what the launch itself costs: the kit is worked out from what's left once that's paid.
function kitFor(C, paying = {}) {
  const kit = {};
  for (const r of KIT_RES) {
    const have = Math.max(0, C.res[r] - (paying[r] || 0));
    kit[r] = Math.floor(Math.min(have, Math.max(CFG.expeditionKit[r] || 0, have * pctNow() / 100)));
  }
  return kit;
}
function packKit(C) {
  const kit = kitFor(C);
  for (const r of KIT_RES) C.res[r] -= kit[r];
  return kit;
}
// A vehicle's crew: the send-% of the country's free people, but at least CFG.drive.minCrew when it has them,
// so a small country can still send a boat. 0 when fewer than 2 are free.
function crewFor(C) {
  const free = Math.floor(freePeople(C));
  return free < 2 ? 0 : Math.min(free, Math.max(sendFrom(C), CFG.drive.minCrew));
}
// Vehicles (Launch, on a station's or port's card): a truck rolls out of one of your stations, a boat out of one of
// your ports, with the send-% of the country's free people and a starter package. You drive it (see driveStep); where
// it settles it founds a colony with its own station or port, linked home the way the vehicle came (see arriveAs).
function launchVehicle(i, type, C, cost) {
  const n = crewFor(C);
  if (n < 2) return toast(`${C.short} has no free people to crew a ${type}: its ${Math.floor(C.people)} people are working its cabins and camps or out on a push. Wait for it to grow.`);
  let sx = i % W + 0.5, sy = ((i / W) | 0) + 0.5, a = 0;
  if (type === 'boat') {                           // a boat starts on the water beside its port, facing out to sea
    let best = -1, bd = Infinity;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const x = (i % W) + dx, y = ((i / W) | 0) + dy, d = dx * dx + dy * dy;
      if (d < bd && inb(x, y) && biome[idx(x, y)] === OCEAN) { bd = d; best = idx(x, y); }
    }
    if (best < 0) return toast('This port has no open water beside it');
    const bx = best % W + 0.5, by = ((best / W) | 0) + 0.5;
    a = Math.atan2(by - sy, bx - sx); sx = bx; sy = by;
  }
  for (const [r, k] of Object.entries(cost)) C.res[r] -= k;
  C.people -= n;
  const kit = packKit(C);
  const e = { id: ++expeditionId, player: C.player, x: sx, y: sy, tx: sx, ty: sy, n, kit, from: C.id, home: i, auto: false,
    kind: type, vx: 0, vy: 0, a, trail: [[sx, sy]] };
  game.expeditions.push(e);
  if (PID !== ME) return;                          // (another player's vehicle: they drive it from their screen)
  takeWheel(e);                                    // (the steering buttons show; on a computer its card opens too)
}
// The playtest bot's expedition: an autopilot trip in a straight line from the border nearest the target.
function launchExpedition(tx, ty) {
  const t = idx(tx, ty);
  if (owner[t] || !isLand(t) || aiOf[t]) return;
  const src = activeCountry() || nearestCountryTo(tx, ty).country;
  if (!src) return;
  const tile = borderTileOf(src, tx, ty);
  const n = sendFrom(src);
  if (n < 2) return;
  src.people -= n;
  game.expeditions.push({ id: ++expeditionId, player: src.player, x: tile % W + 0.5, y: ((tile / W) | 0) + 0.5, tx: tx + 0.5, ty: ty + 0.5, n, kit: packKit(src), from: src.id, auto: true });
}
function takeWheel(e) {
  stopFollow(); cam.anim = null;
  if (e) game.flying = null;
  game.driving = e;
  // phones: the card closes so the steering buttons (with their own Settle and Park) show at once; computers open its card
  if (e) { setTool(null); setAiming(false); cam.zoom = Math.max(cam.zoom, 9); inspect(innerWidth <= 760 ? null : e); }
}
// what you can drive or fly: your own trucks, boats and rockets that are out (Drive and X offer the same ones)
const canPilot = v => !v.auto && !v.done && (v.player ?? 0) === ME;
const hasVehicle = () => game.expeditions.some(canPilot) || game.flights.some(canPilot);
// X: hop into the next expedition that's waiting for a driver
function nextVehicle() {
  const list = [...game.expeditions.filter(canPilot), ...game.flights.filter(canPilot)];
  if (!list.length) return toast(`No vehicle or rocket is out. ${say('Click', 'Tap')} a station or port to launch one.`);
  const next = list[(list.indexOf(game.flying || game.driving) + 1) % list.length];
  if (game.flights.includes(next)) takeRocket(next); else { game.flying = null; takeWheel(next); }
}
const canDriveOn = (e, x, y) => inb(Math.floor(x), Math.floor(y)) &&
  (e.kind === 'boat' ? biome[idx(Math.floor(x), Math.floor(y))] === OCEAN   // boats pass under bridges
    : isLand(idx(Math.floor(x), Math.floor(y))) || bridgeWide[idx(Math.floor(x), Math.floor(y))] > 0);

function stepExpedition(e, dt) {
  if (!e.auto) return driveStep(e, dt);
  const dx = e.tx - e.x, dy = e.ty - e.y, d = Math.hypot(dx, dy);
  const step = CFG.expeditionSpeed * dt;
  if (d <= step) { e.x = e.tx; e.y = e.ty; e.done = true; arrive(e); return; }
  e.x += dx / d * step; e.y += dy / d * step;
}
// One physics model for every vehicle: thrust along the heading, drag from what's underneath.
// A truck grips (no sideways slide) and crawls through desert and mountains; a boat drifts and turns wide.
function driveStep(e, dt) {
  const D = CFG.drive, V = D[e.kind], k = e.in || 0;   // its driver's keys (see feedSteer)
  const thr = k & IN.up ? 1 : k & IN.down ? -0.5 : 0;
  const turn = (k & IN.right ? 1 : 0) - (k & IN.left ? 1 : 0);
  e.a += turn * V.turn * dt;
  const hx = Math.cos(e.a), hy = Math.sin(e.a);
  const under = idx(Math.floor(e.x), Math.floor(e.y));
  const drag = e.kind === 'boat' ? V.drag : biome[under] === OCEAN ? V.drag.grass : V.drag[landKey(under)] || 3;   // a bridge drives like grass
  e.vx += (hx * thr * V.accel - e.vx * drag) * dt;
  e.vy += (hy * thr * V.accel - e.vy * drag) * dt;
  if (e.kind === 'truck') {                        // wheels: kill the sideways part of the motion quickly
    const f = e.vx * hx + e.vy * hy, k = Math.exp(-10 * dt);
    e.vx = f * hx + (e.vx - f * hx) * k; e.vy = f * hy + (e.vy - f * hy) * k;
  }
  const nx = e.x + e.vx * dt, ny = e.y + e.vy * dt;
  if (canDriveOn(e, nx, e.y)) e.x = nx; else e.vx = 0;      // blocked (coast, ice wall): slide along it
  if (canDriveOn(e, e.x, ny)) e.y = ny; else e.vy = 0;
  const last = e.trail[e.trail.length - 1];
  if (Math.hypot(e.x - last[0], e.y - last[1]) > 1.5) e.trail.push([e.x, e.y]);   // kept whole: it becomes the colony's route home
}
// where this expedition would settle right now: under a truck, or the nearest shore for a boat.
// { i, how: 'found' | 'take' | 'join' } or null when there's nowhere (deep water, a truce partner's land)
// 'take': enemy land (a nation's or another player's): the colony takes the land around it, but not their buildings
const enemyTile = (i, pid) => !!rivalAt(i, pid) && !truceAt(i, pid) && !building[i];
function settleSite(e) {
  const cx = Math.floor(e.x), cy = Math.floor(e.y), R = e.kind === 'boat' ? CFG.drive.landReach : 0;
  let best = null, bd = Infinity;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const x = cx + dx, y = cy + dy;
    if (!inb(x, y)) continue;
    const i = idx(x, y);
    const pid = e.player ?? 0, foe = !!rivalAt(i, pid);
    if (!isLand(i) || (foe && !enemyTile(i, pid))) continue;
    const d = dx * dx + dy * dy + (foe ? 50 : owner[i] ? 100 : 0);   // free land first, then enemy land; your own only if that's all there is
    if (d < bd) { bd = d; best = { i, how: foe ? 'take' : owner[i] ? 'join' : 'found' }; }
  }
  return best;
}
function settleExpedition(e) {
  const site = settleSite(e);
  if (!site) {
    const here = idx(Math.floor(e.x), Math.floor(e.y));
    return toast(truceAt(here, e.player ?? 0) ? `You have a truce with ${sideName(rivalAt(here, e.player ?? 0))}: break it first, or drive on` : building[here] && rivalAt(here, e.player ?? 0) ? 'Their building stands here: drive onto open ground' : 'Bring the boat alongside land first.');
  }
  e.tx = site.i % W + 0.5; e.ty = ((site.i / W) | 0) + 0.5;
  e.n = Math.floor(e.n);
  e.done = true;
  arrive(e);
  if (PID !== ME) return;
  if (game.driving === e) game.driving = null;
  const c = countryAt(site.i);
  if (c) game.active = c.id;
}

// an expedition that lands on free land founds a new country (a colony) with its own people and stockpile
// (worked out as the expedition's own player, whoever's screen or tick it lands on)
function arrive(e) { asPlayer(e.player ?? 0, () => arriveAs(e)); }
function arriveAs(e) {
  const cx = Math.floor(e.tx), cy = Math.floor(e.ty);
  const there = countryAt(idx(cx, cy));
  if (there && there.player === PID) {            // your territory got there first: they just join that country
    there.people += e.n;
    for (const r in e.kit) there.res[r] += e.kit[r];
    floatText(e.tx, e.ty, `${e.n} joined ${there.short}`, '#f2c14e');
    return;
  }
  const col = newCountry({ people: e.n, res: e.kit });
  if (e.home != null && e.trail && e.kind !== 'rocket') {   // remember the way the vehicle came, as tiles from home outwards
    const path = [];
    for (const [x, y] of [...e.trail, [e.x, e.y]]) {
      const t = idx(Math.floor(x), Math.floor(y));
      if (path[path.length - 1] !== t) path.push(t);
    }
    game.routes.push({ kind: e.kind, home: e.home, colony: col.id, path });
  }
  const r = CFG.outpostRadius;
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (dx * dx + dy * dy > r * r + 1) continue;
    const x = cx + dx, y = cy + dy;
    if (!inb(x, y)) continue;
    const t = idx(x, y);
    if (enemyTile(t, PID)) { quietTake = true; claim(t, col.id, true); quietTake = false; }
    else claim(t, col.id);
  }
  // the settlers build their own station (truck) or port (boat) where they stopped, free, and its rail or shipping
  // lane runs back along the way the vehicle came to the one it left from: the colony's supply line home
  const type = e.kind === 'boat' ? 'port' : e.kind === 'rocket' ? 'pad' : 'station';
  const wantsDepot = (e.home != null || e.kind === 'rocket') && !!e.kind;
  let site = -1, depot = -1, linked = false;
  const findDepot = () => {                        // the free tile nearest where the vehicle stopped
    let pd = Infinity, at = -1;
    for (let dy = -r - 1; dy <= r + 1; dy++) for (let dx = -r - 1; dx <= r + 1; dx++) {
      const x = cx + dx, y = cy + dy;
      if (!inb(x, y) || canBuild(idx(x, y), type) || countryAt(idx(x, y)) !== liveCountry(col.id)) continue;
      if (type === 'pad' && site >= 0 && Math.hypot(x - site % W, y - ((site / W) | 0)) < 3.5) continue;   // (a pad is 4 tiles across: clear of the town)
      const d = Math.hypot(x + 0.5 - e.x, y + 0.5 - e.y);
      if (d < pd) { pd = d; at = idx(x, y); }
    }
    return at;
  };
  // a truck or boat: the station or port goes right where it stopped, and the town a few tiles on from it, so the two
  // don't sit on top of each other (on ahead of the way it came, so the line home doesn't run through the town)
  const early = wantsDepot && type !== 'pad' ? findDepot() : -1;
  if (early >= 0) {
    const ex = early % W, ey = (early / W) | 0;
    let fx = 0, fy = 0;
    const tr = e.trail || [];
    for (let k = tr.length - 1; k >= 0; k--) {
      const ddx = e.x - tr[k][0], ddy = e.y - tr[k][1], dd = Math.hypot(ddx, ddy);
      if (dd >= 3) { fx = ddx / dd; fy = ddy / dd; break; }
    }
    let best = Infinity;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const x = cx + dx, y = cy + dy;
      if (!inb(x, y)) continue;
      const t = idx(x, y);
      if (t === early || !owner[t] || countryOf[t] !== col.id || depositOf[t] >= 0 || building[t]) continue;
      const ox = x - ex, oy = y - ey, d = Math.hypot(ox, oy);
      if (d < 2.5) continue;
      const score = Math.abs(d - CFG.settleGap) - 0.6 * (ox * fx + oy * fy) / d;
      if (score < best) { best = score; site = t; }
    }
  }
  // otherwise the settlement goes on the landing spot, or the nearest clear tile if that's a deposit
  let sd = Infinity;
  if (site < 0) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const x = cx + dx, y = cy + dy, d = dx * dx + dy * dy;
    if (d >= sd || !inb(x, y)) continue;
    const t = idx(x, y);
    if (owner[t] && countryOf[t] === col.id && depositOf[t] < 0 && !building[t]) { site = t; sd = d; }
  }
  if (site < 0) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {   // all ore: then on the ore (it isn't worked there)
    const x = cx + dx, y = cy + dy, d = dx * dx + dy * dy;
    if (d >= sd || !inb(x, y)) continue;
    const t = idx(x, y);
    if (owner[t] && countryOf[t] === col.id && !building[t]) { site = t; sd = d; }
  }
  if (site >= 0) { placeBuilding(site, 'settlement'); popIn(site); }
  recomputeNetwork();
  if (wantsDepot) {
    depot = early >= 0 && !canBuild(early, type) && countryAt(early) === liveCountry(col.id) ? early : findDepot();
    if (depot >= 0) {
      placeBuilding(depot, type); popIn(depot);
      if (type === 'pad') {                        // a rocket colony: a shuttle flies between its pad and the one it left from
        if (e.home != null) {
          game.links.push({ kind: 'rocket', a: e.home, b: depot, path: [e.home, depot], t: 0, dir: 1 });
          // the pad it flew from goes back to supplying: to fly this rocket it had been switched to Launch, and left so,
          // none of its shuttles would ever leave (a new colony sat waiting for goods that never came)
          const hp = buildingAt(e.home);
          if (hp && hp.type === 'pad') hp.launch = false;
        }
        linked = e.home != null;
      } else {
        const plan = routePlan(depot, type);
        if (plan) { layLink(depot, type, plan); linked = true; }
      }
      recomputeBuildings();
    }
  }
  const live = liveCountry(col.id);
  if (live !== col) { toast(`The settlers joined ${live.full}`); return; }
  toast(`Founded ${col.full}!${linked ? ` ${type === 'port' ? 'Ships' : type === 'pad' ? 'Shuttle rockets' : 'Trains'} now run supplies home.` : ''}`);
}


// ======================================================================
// select + copy/paste (left-drag a box over solar panels or burners, press C to paste at the cursor)
// ======================================================================
const COPYABLE = { solar: true, burner: true };   // collectors and rigs belong to one deposit   // stations/ports aren't copied (they'd all try to link)
let blueprint = null;                              // { items: [{dx, dy, type}] } relative to the selection's centre

function finishSelection(ax, ay, bx, by) {
  // (compared on screen: the Moon turns, and a corner of the box may be out in space)
  const x0 = Math.min(ax, bx), y0 = Math.min(ay, by), x1 = Math.max(ax, bx), y1 = Math.max(ay, by);
  const inBox = b => {
    if (!isMine(b.i)) return false;
    const [x, y] = toScreen(...tileCenter(b.i));
    return x >= x0 && x <= x1 && y >= y0 && y <= y1;
  };
  const sel = game.buildings.filter(b => COPYABLE[b.type] && inBox(b));
  if (!sel.length) { clearSelection(); return toast('Nothing to copy in that box (solar panels and burners can be copied)'); }
  setTool(null);
  game.selection = sel.map(b => b.i);
  let mnx = Infinity, mny = Infinity, mxx = -Infinity, mxy = -Infinity;
  for (const b of sel) {
    const x = b.i % W, y = (b.i / W) | 0;
    mnx = Math.min(mnx, x); mxx = Math.max(mxx, x); mny = Math.min(mny, y); mxy = Math.max(mxy, y);
  }
  const cx = Math.floor((mnx + mxx) / 2), cy = Math.floor((mny + mxy) / 2);
  blueprint = { items: sel.map(b => ({ dx: b.i % W - cx, dy: ((b.i / W) | 0) - cy, type: b.type })) };
  const skipped = game.buildings.filter(b => inBox(b) && !COPYABLE[b.type]).length;
  toast(`Selected ${sel.length} building${sel.length > 1 ? 's' : ''}${skipped ? ` (${skipped} skipped)` : ''}. Move the mouse and press C to paste.`);
}

function clearSelection() { game.selection = []; blueprint = null; }

function pastePlan(tx, ty, items = blueprint.items) {
  const tiles = [], taken = new Set();
  let cost = {}, fit = 0;
  for (const it of items) {
    if (!it || !Object.hasOwn(COPYABLE, it.type) || !Number.isInteger(it.dx) || !Number.isInteger(it.dy)) continue;
    const x = tx + it.dx, y = ty + it.dy, i = idx(x, y);
    const ok = inb(x, y) && !taken.has(i) && isUnlocked(it.type) && !canBuild(i, it.type);
    if (ok) taken.add(i);
    tiles.push({ x, y, type: it.type, ok });
    if (ok) { fit++; cost = addCost(cost, totalCost(it.type, null, idx(x, y))); }
  }
  return { tiles, cost, fit };
}

function pasteAt(tx, ty, items) {
  if (!Array.isArray(items) || !items.length) return toast('Select some solar panels or burners first: hold left click and drag a box over them');
  if (!Number.isInteger(tx) || !Number.isInteger(ty)) return;
  const plan = pastePlan(tx, ty, items);
  const before = empireCap();
  let placed = 0, short = null;
  for (const o of plan.tiles) {
    if (!o.ok) continue;
    const C = countryAt(idx(o.x, o.y)), c = totalCost(o.type, null, idx(o.x, o.y)), miss = missingFor(c, C);
    if (miss) { short = miss; continue; }          // (a cheaper one further on may still fit)
    for (const [r, n] of Object.entries(c)) C.res[r] -= n;
    noteSpend(C, c);
    placeBuilding(idx(o.x, o.y), o.type);
    placed++;
  }
  if (placed) recomputeBuildings();
  const blocked = plan.tiles.length - plan.fit;
  let msg = placed ? `Pasted ${placed} of ${plan.tiles.length}` : 'Nothing pasted';
  if (blocked) msg += ` · ${blocked} blocked (needs your own clear land)`;
  if (short) msg += ` · ran out of ${short}`;
  toast(msg);
  if (placed) {
    const gained = empireCap() - before;
    if (gained >= 1) floatText(tx + 0.5, ty - 1, `+${Math.round(gained)} capacity`, '#7bd389');
  }
}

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
  stepRuins();                                     // ruins someone took come back as their city; plunder changes hands
  releaseCutLand(dt);                              // a nation's land cut off from all its cities is let go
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
    for (const st of game.orbitals) { const p = stationPlayer(st); pp[p] = (pp[p] || 0) + st.people; }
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
// (rd: a weapon's reload length, for its reload bar; dmg: damage still mending; lvl: a turret's upgrades; hitAt: when a city was last hit)
const KEPT = ['shots', 'stops', 'killed', 'rd', 'dmg', 'lvl', 'hitAt', 'rocket', 'paused', 'supply', 'launch', 'up', 'pop', 'garrison', 'harm', 'ship', 'lord', 'loot', 'lootFrom'];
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
      countries: game.countries.map(c => ({ player: c.player, short: c.short, full: c.full, tier: c.tier, moon: c.moon, ask: c.ask, askCost: c.askCost, used: c.used, alive: c.alive, mergedInto: c.mergedInto,
        people: c.people + back[c.id].people, res: { wood: c.res.wood + back[c.id].wood, stone: c.res.stone + back[c.id].stone, iron: c.res.iron + back[c.id].iron, uranium: (c.res.uranium || 0) + back[c.id].uranium, helium: (c.res.helium || 0) + back[c.id].helium } })),
      nations: game.nations.map(n => ({ people: n.people, alive: n.alive, hostile: !!n.hostile, war: n.war || {}, ws: n.ws || null, warn: n.warn || null,
        brokeAt: n.brokeAt || null, nukedAt: n.nukedAt || null, want: n.want || null, iron: n.iron ?? CFG.iron.aiStart, hitBy: n.hitBy || null })),
      truces: game.truces, truceCool: game.truceCool, truceBroken: game.truceBroken, pwar: game.pwar,
      buildings: game.buildings.map(b => { const x = keptState(b); return x ? [b.i, b.type, b.ready || 0, x] : [b.i, b.type, b.ready || 0]; }),
      links: game.links.map(L => ({ kind: L.kind, a: L.a, b: L.b, path: L.path, t: L.t, dir: L.dir, cargo: L.cargo || null, to: L.to ?? -1, out: L.out || null, wait: L.wait })),
      routes: game.routes,
      missiles: game.missiles.filter(m => !m.done),
      bridges: game.bridges.map(br => [br.s, br.b, br.len, br.tiles]),
      rockets: game.buildings.filter(b => b.type === 'pad' && (b.rocket || b.paused)).map(b => [b.i, b.rocket ? b.rocket.iron : -1, b.rocket ? b.rocket.fuel : 0, b.paused ? 1 : 0]),
      flights: game.flights.filter(f => !f.done).map(f => [f.x, f.y, f.vx, f.vy, f.a, f.fuel, f.landed ? 1 : 0, f.everOrbit ? 1 : 0, f.n, f.throttle, f.pad ?? null, f.home ?? null,
        f.over || 0, f.h || 0, f.vh || 0, f.gx ?? null, f.gy ?? null, f.gvx || 0, f.gvy || 0, f.left ? 1 : 0, f.crew || 0, f.kit || null,
        f.ship ? [f.sn, f.hp ?? 1, f.dock ?? null, f.heat || 0, f.hot ? 1 : 0] : null, f.player ?? 0]),
      orbitals: game.orbitals.map(st => [st.n, st.x, st.y, st.vx, st.vy, st.home, st.pad, st.people, st.level, st.res.wood, st.res.stone, st.res.iron, st.runs, stationPlayer(st)]),
      supplyRuns: game.supplyRuns.map(r => [r.st, r.t, r.T, r.fx, r.fy, r.cargo.people, r.cargo.wood, r.cargo.stone, r.cargo.iron]),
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
  game.orbitals = (sv.orbitals || []).map(([n, x, y, vx, vy, home, pad, people, level, wood, stone, iron, runs, player]) =>   // (player: saves from before it go by home)
    ({ orbital: true, player: player ?? game.countries[home ?? -1]?.player ?? 0, n, x, y, vx, vy, home, pad, people, level, res: { wood, stone, iron }, runs, a: 0 }));
  stationCount = Math.max(0, ...game.orbitals.map(st => st.n));
  game.supplyRuns = (sv.supplyRuns || []).map(([st, t, T, fx, fy, people, wood, stone, iron]) => ({ st, t, T, fx, fy, cargo: { people, wood, stone, iron } }));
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
  game.moonBar = [...MOON_FIXED, ...MOON_START]; game.moonUsed = [0, 0, 0, 0, 0];
  if (Array.isArray(sv.moonBar) && sv.moonBar.length === 5) {
    const ok = t => (t && fitsBar(t, true) && !MOON_FIXED.includes(t) ? t : null);
    game.moonBar = [...MOON_FIXED, ok(sv.moonBar[3]), ok(sv.moonBar[4])];
    if (Array.isArray(sv.moonUsed) && sv.moonUsed.length === 5) game.moonUsed = sv.moonUsed;
    for (const k of [3, 4]) if (!game.moonBar[k]) game.moonBar[k] = MOON_START.find(t => !game.moonBar.includes(t)) || null;
  }
  // an Earth bar from before the Moon had its own: Moon-only builds leave it
  for (const k of [3, 4]) if (game.hotbar[k] && !fitsBar(game.hotbar[k], false)) game.hotbar[k] = BAR_START.find(t => !game.hotbar.includes(t)) || null;
  game.seenTech = new Set(sv.seenTech || sv.unlocked);   // from before NEW tags: nothing is new
  if (sv.cheaters) game.cheaters = sv.cheaters;
  game.nuked = Array.isArray(sv.nuked) ? sv.nuked : [];
  game.boiled = Array.isArray(sv.boiled) ? sv.boiled : [];
  game.moonIn = Array.isArray(sv.moonIn) ? sv.moonIn : [];
  game.shipN = Math.max(sv.shipN || 0, ...game.buildings.map(b => (b.ship && b.ship.n) || 0));
  scarCraters();                                   // the nuked wasteland, and the deposits it took
  if (sv.players) { game.players = sv.players; game.peaks = sv.peaks || [sv.peakPop]; game.rs = sv.rs ?? 1; }
  game.botMood = ['peaceful', 'easy', 'hard'].includes(sv.botMood) ? sv.botMood : 'easy';   // how keen AI players are on war
  game.bots = Array.isArray(sv.bots) ? sv.bots : [];   // computer players (aiplayer.js) carry on where they were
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

// ---------- weapons: mortars (short range, quick) and missile silos (long range, slow, powered) ----------
const weaponOf = b => CFG.weapons[CFG.buildings[b.type].weapon];
const weaponsOf = () => game.buildings.filter(b => owner[b.i] && CFG.buildings[b.type].weapon);
// the weapons you aim yourself: missiles (F) and nuclear bombs (K). game.aimKind says which one you're aiming.
const AIMED = { missile: 'silo', nuke: 'nuke' };
const silosOf = (kind = game.aimKind || 'missile') => game.buildings.filter(b => isMine(b.i) && b.type === AIMED[kind]);
const anySilo = () => game.buildings.some(b => isMine(b.i) && (b.type === 'silo' || b.type === 'nuke'));
const tileDist = (i, x, y) => Math.hypot(i % W - x, ((i / W) | 0) - y);
const isRocketShot = w => w === 'missile' || w === 'nuke';   // climbs out of a silo and dives (see flight)
function setAiming(on, kind = 'missile') {
  const bld = AIMED[kind], def = CFG.buildings[bld];
  // one thing at a time: while you fly a rocket or warship (or drive), Space and the clicks steer it, so a silo
  // can't be aimed as well (its Space-to-fire would start the engine). Stop flying first.
  if (on && (game.flying || game.driving)) return toast(game.flying ? say('Your silos can\'t be aimed while you fly: Esc to stop flying first', 'Your silos can\'t be aimed while you fly: press Stop flying first') : say('Your silos can\'t be aimed while you drive: Esc to park first', 'Your silos can\'t be aimed while you drive: press Park first'));
  if (on && !silosOf(kind).length) {
    if (kind === 'nuke') return toast(isUnlocked('nuke') ? 'Build a nuclear silo first (Military tab), then press K to aim a nuclear bomb' : `Nuclear silos unlock at ${fmtNum(def.unlock)} people.`);
    return toast(isUnlocked('silo') ? 'Build a missile silo first: silos are the weapon you aim (mortars and turrets fire by themselves)' : `You aim missile silos, which unlock at ${def.unlock} people. Mortars and turrets fire by themselves.`);
  }
  game.aiming = on;
  if (on) game.aimKind = kind;
  if (on) {
    setTool(null); clearSelection();
    toast(kind === 'nuke' ? say('Aiming a NUCLEAR BOMB: click a target in range · K or Esc to stop', 'Aiming a NUCLEAR BOMB: drag the map to put the target under the crosshair, then press Nuke')
      : say('Aiming: click a target in range (or point at it and press Space) · F or Esc to stop', 'Aiming: drag the map to put the target under the crosshair, then press Fire'));
  }
  updateLaunchPad();
}
// Missiles aim from the middle of the screen: the crosshair stays put, you drag the map under it and press the
// red Fire button (or Space / Enter). Each launch goes through the same shared 'fire' command as a click did.
// The marks on the spots your missiles are flying to are drawn on your screen only (see drawMyTargets).
// That's on touch screens; on a computer the target follows the mouse instead (click, or Space, to fire).
// Nuclear bombs aim the same way (their crosshair is a black and yellow hazard ring the size of the blast).
function centreAim() { return TOUCH && !!game.aiming; }
const aimKindNow = () => game.aimKind || 'missile';
// your own cities anywhere in a blast at (x, y), not just under the aim point: '' or the words for the warning
function ownCitiesInBlast(x, y, kind) {
  const R = CFG.weapons[kind].radius, ax = x + 0.5, ay = y + 0.5, hit = [];
  for (const b of game.buildings) if (b.type === 'settlement' && isMine(b.i)) { const [bx, by] = tileCenter(b.i); if ((bx - ax) ** 2 + (by - ay) ** 2 <= R * R) hit.push(b); }
  const hc = [...new Set(hit.map(b => countryAt(b.i)).filter(Boolean))];
  return !hit.length ? '' : hit.length === 1 ? `city in ${hc.length ? hc[0].short : 'your land'} is` : `${hit.length} cities${hc.length === 1 ? ' in ' + hc[0].short : ''} are`;
}
// where the crosshair sits on screen: the middle, or on phones a little above it (the bottom of a phone is full of buttons)
const aimScreen = () => [cw / 2, TOUCH ? ch * 0.4 : ch / 2];
function aimCentre() { const [wx, wy] = toWorld(...aimScreen()); return { x: Math.floor(wx), y: Math.floor(wy) }; }
function launchState() {
  const kind = aimKindNow(), nuke = kind === 'nuke', word = nuke ? 'Nuke' : 'Fire', what = nuke ? 'a nuclear bomb' : 'a missile';
  const c = aimCentre(), sh = nuke ? null : shipAt(...aimScreen(), 1.6);
  if (sh) return { c, ok: true, inR: true, msg: `Warship ${sh.sn} in the crosshair: Fire leads it`, btn: 'Fire', ship: sh };
  if (!inb(c.x, c.y)) return { c, ok: false, inR: false, msg: 'Off the map', btn: word };
  const partner = truceInBlast(c.x, c.y, kind, 'p' + ME);
  if (partner) return { c, ok: false, inR: false, msg: `Truce with ${sideName(partner)}: break it first to attack`, btn: 'Truce' };
  const { inR, ready } = pickWeapon(c.x, c.y, kind);
  if (!inR.length) return { c, ok: false, inR: false, msg: `Out of range: ${nuke ? 'nuclear silos' : 'silos'} reach ${CFG.weapons[kind].range} tiles`, btn: 'Out of range' };
  const o = ready || inR[0], C = countryAt(o.b.i), cost = Object.entries(shotCost(o.Wp, o.b.i));
  const n = C ? Math.min(...cost.map(([r, k]) => Math.floor((C.res[r] || 0) / k))) : 0;
  if (!n) { const [r] = cost.find(([r, k]) => !C || (C.res[r] || 0) < k); return { c, ok: false, inR: true, msg: `Not enough ${r}: ${what} costs ${cost.map(([r, k]) => k + ' ' + r).join(' + ')}`, btn: word }; }
  if (!ready) return { c, ok: false, inR: true, msg: `Reloading: ${Math.ceil(Math.min(...inR.map(q => q.b.ready)) - game.time)} s`, btn: 'Reloading' };
  const own = ownCitiesInBlast(c.x, c.y, kind);   // still allowed, but said loudly (red line above the button)
  if (own) return { c, ok: true, warn: true, inR: true, msg: `Your own ${own} inside the blast!`, btn: word };
  return { c, ok: true, inR: true, msg: `${Math.round(o.d)} tiles away · ${n} shot${n > 1 ? 's' : ''} left`, btn: word };
}
function launchAim() {
  if (!centreAim()) return;
  const s = launchState(), b = $('launchbtn');
  b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit');
  if (!s.inR) return toast(s.msg);
  if (s.ship) return act({ t: 'fire', ship: s.ship.n, w: 'missile' });
  act({ t: 'fire', x: s.c.x, y: s.c.y, w: aimKindNow() });   // the silo's own checks say why if it can't fire
}
function updateLaunchPad() {
  const pad = $('launchpad'), on = centreAim();
  if (!pad) return;
  if (pad.hidden === on) pad.hidden = !on;
  if (!on) return;
  const s = launchState(), b = $('launchbtn'), note = pad.querySelector('.note');
  if (note.textContent !== s.msg) note.textContent = s.msg;
  note.classList.toggle('bad', !s.ok || !!s.warn);
  if (b.textContent !== s.btn) b.textContent = s.btn;
  b.classList.toggle('off', !s.ok);
  b.classList.toggle('nuke', aimKindNow() === 'nuke');
}
$('launchbtn').addEventListener('click', launchAim);
$('launchdone').addEventListener('click', () => setAiming(false));
// Where your missiles are about to land: a plain target on each spot, low-key so a barrage stays readable, and a
// number when more than one is on its way there (missiles aimed within a blast's reach of each other count together).
// Worked out from the missiles in the air, so it's the same however fast you fire, and drawn on your screen only.
function drawMyTargets(z) {
  const R = CFG.weapons.missile.radius, spots = [];
  for (const m of game.missiles) {
    if (m.done || m.ai >= 0 || m.w !== 'missile' || shotPlayer(m) !== ME) continue;
    const sp = spots.find(q => Math.hypot(q.x - m.x1, q.y - m.y1) <= R);
    if (sp) sp.n++; else spots.push({ x: m.x1, y: m.y1, n: 1 });
  }
  const r = Math.max(9, (R + 0.5) * z * 0.8);
  for (const sp of spots) {
    const [sx, sy] = toScreen(sp.x, sp.y);
    if (sx < -r * 2 || sx > cw + r * 2 || sy < -r * 2 || sy > ch + r * 2) continue;
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,90,70,0.85)';
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx - r - 5, sy); ctx.lineTo(sx - r * 0.35, sy); ctx.moveTo(sx + r * 0.35, sy); ctx.lineTo(sx + r + 5, sy);
    ctx.moveTo(sx, sy - r - 5); ctx.lineTo(sx, sy - r * 0.35); ctx.moveTo(sx, sy + r * 0.35); ctx.lineTo(sx, sy + r + 5); ctx.stroke();
    if (sp.n < 2) continue;
    const txt = String(sp.n), bx = sx + r * 0.75, by = sy - r * 0.75;
    ctx.font = '700 12px system-ui, sans-serif'; const w = Math.max(18, ctx.measureText(txt).width + 10);
    ctx.fillStyle = '#e02424'; ctx.beginPath(); ctx.roundRect(bx - w / 2, by - 9, w, 18, 9); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, bx, by + 0.5);
    ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
  }
}
// F / K: start aiming that weapon, switch to it, or stop if you're already aiming it
const toggleAim = kind => setAiming(!(game.aiming && (game.aimKind || 'missile') === kind), kind);
const stockedSilo = b => !missingFor(shotCost(weaponOf(b), b.i), countryAt(b.i));
// of the loaded ones, the first that can pay for its shot; if none can, the first (it asks for supplies)
const preferStocked = loaded => loaded.find(o => stockedSilo(o.b)) || loaded[0];
// which of your weapons would fire at a spot: the lightest one in range that's loaded (and stocked, if one is)
function pickWeapon(tx, ty, kind) {
  const inR = silosOf(kind).map(b => ({ b, Wp: weaponOf(b), d: tileDist(b.i, tx, ty) })).filter(o => o.d <= o.Wp.range)
    .sort((p, q) => p.Wp.range - q.Wp.range || p.d - q.d);
  return { inR, ready: preferStocked(inR.filter(o => (o.b.ready || 0) <= game.time)) };
}
// Air defense: a shot in the back half of its flight is knocked down by the other side's air defense, if one covers
// its target, is loaded and can pay. It bursts in the air and does nothing.
function tryIntercept(m) {
  if (CFG.weapons[m.w].noIntercept) return;
  const A = CFG.airDefense, shooter = shotPlayer(m), tx = Math.floor(m.x1), ty = Math.floor(m.y1);
  for (const b of game.buildings) {
    if (b.type !== 'airdef' || (b.ready || 0) > game.time) continue;
    // a nation's battery stops players' shots; a player's stops nations' and other players' (never its own player's,
    // even if the launcher changed hands while the shot was in the air)
    if (aiOf[b.i] ? m.ai >= 0 : !owner[b.i] || owner[b.i] === shooter + 1) continue;
    if (tileDist(b.i, tx, ty) > A.range) continue;
    if (aiOf[b.i]) {
      const n = game.nations[aiOf[b.i] - 1];
      if ((n.iron || 0) < A.cost.iron) continue;
      n.iron -= A.cost.iron; b.rd = A.reload;
    } else {
      const C = countryAt(b.i);
      if (!C || C.res.iron < A.cost.iron) continue;
      C.res.iron -= A.cost.iron; b.rd = A.reload / Math.max(0.25, C.sat); b.stops = (b.stops || 0) + 1;
    }
    b.ready = game.time + b.rd;
    const f = flight(m, m.t), gx = f.x, gy = f.y;
    b.aim = [gx, gy]; b.fire = game.time;          // its launcher swings to face the shot
    const air = { s: f.s, H: f.H };                // how high up it was
    game.blasts.push({ x: gx, y: gy, t: 0, R: 0.4, life: 0.8, big: false, seed: (gx * 13 + gy * 7) | 0, air });
    game.tracers.push({ x0: b.i % W + 0.5, y0: ((b.i / W) | 0) + 0.5, x1: gx, y1: gy, air, t: 0 });
    const defending = owner[b.i] === ME + 1;
    floatText(gx, gy - 2.5, defending ? 'Intercepted' : 'Shot down', defending ? '#7bd389' : '#ff7a6b');
    m.done = true;
    return;
  }
}
// Your mortars pick their own targets: the nearest weapon or defense of a nation at war with you, or of a player you're
// at war with (either of you has pushed into the other's land, and no truce since), then its settlements.
// They hold fire below the iron reserve.
function yourMortars() {
  const Wp = CFG.weapons.shell;
  let theirs = null;
  for (const b of game.buildings) {
    if (b.type !== 'mortar' || !owner[b.i] || (b.ready || 0) > game.time) continue;
    const C = countryAt(b.i);
    if (!C || C.res.iron < Wp.cost.iron + CFG.mortarReserve) continue;
    theirs = theirs || game.buildings.filter(q => (isMilitary(q) || q.type === 'settlement') && (aiOf[q.i] ? game.nations[aiOf[q.i] - 1].hostile : !!owner[q.i]));   // (per player below)
    const bx = b.i % W, by = (b.i / W) | 0;
    let tgt = null, best = Wp.range, city = null, bestC = Wp.range;
    for (const q of theirs) {
      if (aiOf[q.i] ? !atWar(game.nations[aiOf[q.i] - 1], C.player) : owner[q.i] - 1 === C.player || !game.pwar[tkey('p' + C.player, 'p' + (owner[q.i] - 1))] || inTruce('p' + C.player, 'p' + (owner[q.i] - 1))) continue;   // a truce, or a player you're not at war with: hold fire
      const d = tileDist(q.i, bx, by);
      if (d <= Wp.range && truceInBlast(...tileCenter(q.i), 'shell', 'p' + C.player)) continue;
      if (q.type === 'settlement') { if (d <= bestC) { bestC = d; city = q; } }
      else if (d <= best) { best = d; tgt = q; }
    }
    tgt = tgt || city;
    if (!tgt) continue;
    C.res.iron -= Wp.cost.iron;
    b.rd = Wp.reload; b.ready = game.time + b.rd; b.shots = (b.shots || 0) + 1;
    launchShot(b, ...tileCenter(tgt.i), 'shell');
  }
}
// Gun turrets: each one guns down the soldiers of one enemy push at a time whose front (the ground it took in its last
// step) is within its range, paying a little iron per soldier. Yours shoot nations' waves, and other players' pushes
// that have been taking your land; a nation's shoot any player's push. A truce holds their fire.
const turLv = b => CFG.turret.levels[Math.min(b.lvl || 0, CFG.turret.levels.length - 1)];
const turretRange = b => turLv(b).range;
// is a push's front within R tiles of (bx, by)?
function frontNear(w, bx, by, R) {
  const R2 = R * R;
  if (w.hit) for (const i of w.hit) { const dx = i % W + 0.5 - bx, dy = ((i / W) | 0) + 0.5 - by; if (dx * dx + dy * dy <= R2) return true; }
  return w.lx != null && (w.lx - bx) ** 2 + (w.ly - by) ** 2 <= R2;
}
function gunStep(dt) {
  const T = CFG.turret;
  for (const b of game.buildings) {
    if (b.type !== 'turret') continue;
    const bx = b.i % W + 0.5, by = ((b.i / W) | 0) + 0.5, L = turLv(b);
    const P = owner[b.i] ? owner[b.i] - 1 : null, k = aiOf[b.i] ? aiOf[b.i] - 1 : null;
    if (P == null && k == null) continue;
    let tgt = null;
    for (const w of game.raids) {                  // a nation's wave against this turret's side
      if (w.done || w.budget <= 0 || w.n === k || (P != null ? w.p !== P || truceNP(w.n, P) : w.p !== 'n' + k)) continue;
      if (frontNear(w, bx, by, L.range)) { tgt = w; break; }
    }
    if (!tgt) for (const w of game.pushes) {
      if (w.done || w.budget <= 0) continue;
      const wp = liveCountry(w.country)?.player;
      if (wp == null) continue;
      if (P != null ? wp === P || !(w.vs && w.vs.includes(P)) || inTruce('p' + wp, 'p' + P) : truceNP(k, wp)) continue;
      if (frontNear(w, bx, by, L.range)) { tgt = w; break; }
    }
    if (!tgt) continue;
    const kill = Math.min(tgt.budget, L.kills * dt), cost = kill * T.iron;
    if (P != null) { const C = countryAt(b.i); if (!C || C.res.iron < cost) continue; C.res.iron -= cost; b.killed = (b.killed || 0) + kill; }
    else { const n = game.nations[k]; if (!n.alive || (n.iron || 0) < cost) continue; n.iron -= cost; }
    tgt.budget -= kill;
    // one number a second: the soldiers this turret shot in that second (-50 a gun turret, -100 heavy, -1000 fortress)
    if (b.fire == null || game.time - b.fire > 0.5) { b.acc = 0; b.accT = game.time; }   // (a new burst starts its own count)
    b.fire = game.time; b.aim = [tgt.lx ?? bx, tgt.ly ?? by];
    b.acc = (b.acc || 0) + kill;
    if (game.time - (b.accT ?? game.time) >= 1 - 1e-6 || tgt.budget <= 0) {
      if (tgt.lx != null && b.acc >= 1) floatText(tgt.lx, tgt.ly - 1.2, `-${Math.round(b.acc)}`, P != null ? '#7bd389' : '#ff7a6b');
      b.acc = 0; b.accT = game.time;
    }
  }
}
// ground within reach of a turret of the side that holds tile i: attackers take `slow` x as long to take it
// (guns = the turrets, gathered once per step)
const turretsNow = () => game.buildings.filter(b => b.type === 'turret');
function underGuns(i, guns) {
  const side = aiOf[i] ? -aiOf[i] : owner[i];
  if (!side) return false;
  const x = i % W + 0.5, y = ((i / W) | 0) + 0.5;
  for (const b of guns) {
    if ((aiOf[b.i] ? -aiOf[b.i] : owner[b.i]) !== side) continue;
    const R = turretRange(b);
    if ((b.i % W + 0.5 - x) ** 2 + (((b.i / W) | 0) + 0.5 - y) ** 2 <= R * R) return true;
  }
  return false;
}
// raise a gun turret one level, paid by its country (iron, and uranium for a fortress)
function upgradeTurret(b) {
  const c = countryAt(b.i), lv = b.lvl || 0, nx = CFG.turret.levels[lv + 1];
  if (!c || b.type !== 'turret') return;
  if (!nx) return toast(`A ${turLv(b).name.toLowerCase()} is as strong as a turret gets`);
  if (peakOf(PID) < nx.unlock) return toast(`${nx.name}s unlock at ${fmtNum(nx.unlock)} people`);
  if (missingFor(nx.cost, c)) return askFor(c, nx.cost, `${nx.name} upgrade`, tileCenter(b.i));
  for (const [r, n] of Object.entries(nx.cost)) c.res[r] -= n;
  noteSpend(c, nx.cost);
  b.lvl = lv + 1; b.bump = game.time;
  const [x, y] = tileCenter(b.i);
  ringBurst(x, y, nx.range, '#f2c14e');
  floatText(x, y - 2, `Now a ${nx.name}: ${nx.kills} soldiers a second, ${nx.range} tiles`, '#f2c14e');
}
// who fired a shot: its launcher's player when it went up (kept even if the launcher's tile is lost); -1 for a nation's.
// (Shots saved before this was kept fall back to whoever owns the launch tile.)
const shotPlayer = m => m.ai >= 0 ? -1 : m.player ?? (owner[idx(Math.floor(m.x0), Math.floor(m.y0))] - 1);
function launchShot(b, x1, y1, w, nation = null) {
  const Wp = CFG.weapons[w], [x0, y0] = tileCenter(b.i);
  b.aim = [x1, y1]; b.fire = game.time;            // a mortar's tube swings to face it (drawDefence)
  game.missiles.push({ x0, y0, x1, y1, t: 0, dur: Math.max(Wp.minDur || 0.6, Math.hypot(x1 - x0, y1 - y0) / Wp.speed), w, ai: nation ? nation.id : -1, player: owner[b.i] - 1 });
  // the launch kicks up smoke round the launcher: a big billow under a missile, a puff from a mortar's tube
  const big = isRocketShot(w), n = big ? (w === 'nuke' ? 24 : 12) : 4, seed = (x0 * 31 + y0 * 17 + game.time * 7) | 0;
  for (let j = 0; j < n; j++) {
    const a = hash2(seed, j, 71) * Math.PI * 2, v = (big ? 0.9 : 0.5) * (0.4 + hash2(seed, j, 72));
    addSmoke(x0, y0, 0, 0, big, { vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7, life: big ? 3 : 1.4, size: big ? 1.8 : 1, rise: big ? 4 : 6 });
  }
}
// Where a shot is `t` (0..1) of the way through its flight: the spot on the ground under it (x, y), how far up its arc
// it is (s: 0 on the ground, 1 at the top) and how high the top is (H, in tiles).
// A mortar shell is lobbed: steady across the ground, up and down a parabola. A missile climbs straight up out of its
// silo, slowly at first, turns over at the top, then dives onto its target, fastest at the end.
function flight(m, t) {
  const Wp = CFG.weapons[m.w], dist = Math.hypot(m.x1 - m.x0, m.y1 - m.y0);
  let p = t, s = 4 * t * (1 - t);
  if (isRocketShot(m.w)) {
    const u = Math.pow(t, 1.5), v = 1 - u;          // a cubic curve: up from the silo, over, then steeply down
    p = 3 * v * u * u * 0.75 + 3 * v * v * u * 0.02 + u * u * u;
    s = 3 * v * u * (v + u) * 1.25 / 0.9375;
  }
  return { x: lerp(m.x0, m.x1, p), y: lerp(m.y0, m.y1, p), s, H: Math.max(isRocketShot(m.w) ? 6 : 3, dist * Wp.arc) };
}
// Smoke: puffs left in the air along a shot's flight, kicked up by a launch, and hanging over a blast.
// They sit where they were left (drifting by vx, vy tiles a second and rising `rise` px a second), grow and fade.
function addSmoke(x, y, s, H, big, o = {}) {
  if (game.smoke.length > 900) return;
  game.smoke.push({ x, y, s, H, big, t: 0, life: o.life || (big ? 2.2 : 0.9), size: o.size || 1, vx: o.vx || 0, vy: o.vy || 0,
    rise: o.rise || 3, hot: o.hot || 0, dark: o.dark || 0, seed: Math.random() * 6.283 });
}
function fireMissile(tx, ty, kind = 'missile') {
  if (!AIMED[kind]) return;
  const partner = truceInBlast(tx, ty, kind, 'p' + PID);
  if (partner) return toast(`You have a truce with ${sideName(partner)}: break it first to attack`);
  const { inR, ready } = pickWeapon(tx, ty, kind);
  if (!inR.length) return toast(`Out of range: ${CFG.buildings[AIMED[kind]].name.toLowerCase()}s reach ${CFG.weapons[kind].range} tiles`);
  if (!ready) return toast(`Reloading: ${Math.ceil(Math.min(...inR.map(o => o.b.ready)) - game.time)}s`);
  const s = ready.b, Wp = ready.Wp, C = countryAt(s.i), price = shotCost(Wp, s.i), miss = missingFor(price, C);
  if (miss) return askFor(C, price, Wp.name.toLowerCase(), tileCenter(s.i));   // trains and ships bring it in, storage room or not
  for (const [r, n] of Object.entries(price)) C.res[r] -= n;
  // a powered weapon reloads slower when its country is short of power
  s.rd = Wp.reload / (CFG.buildings[s.type].use ? Math.max(0.25, C.sat) : 1);
  s.ready = game.time + s.rd; s.shots = (s.shots || 0) + 1;
  launchShot(s, tx + 0.5, ty + 0.5, CFG.buildings[s.type].weapon);
  if (kind === 'nuke') toast(`Nuclear bomb launched from ${C.short}!`, { alert: true, at: [tx + 0.5, ty + 0.5] });
}
// Demolish one of your own buildings (hold right-click on it): it just breaks, nothing comes back
function demolish(b) {
  const x = b.i % W + 0.5, y = ((b.i / W) | 0) + 0.5, name = CFG.buildings[b.type].name;
  removeBuilding(b.i);
  recomputeBuildings();                            // a city gone: less housing (its people crowd out), a cabin gone: no more wood
  game.blasts.push({ x, y, t: 0, R: 1.1, life: 0.8, big: false, seed: (x * 31 + y * 17) | 0 });
  floatText(x, y - 0.6, `${name} demolished`, '#ff9a8a');
  if (PID === ME && inspected === b) inspect(null);
}
function removeBuilding(i) {
  const b = buildingAt(i);
  if (!b) return;
  building[i] = 0;
  game.buildings.splice(game.buildings.indexOf(b), 1);
  for (const arr of [game.stations, game.ports, game.selection]) { const k = arr.indexOf(i); if (k >= 0) arr.splice(k, 1); }
  // a rail line or sea lane that loses one end goes back to being a road: a new station (port) built near
  // the lost one, in the same country, lays it again along the same way to the end that still stands
  const C = countryAt(i);
  for (const L of game.links) if ((L.a === i || L.b === i) && (L.kind === 'rail' || L.kind === 'sea') && C) {
    const keep = L.a === i ? L.b : L.a;
    if (keep !== i && building[keep]) game.routes.push({ kind: L.kind === 'rail' ? 'truck' : 'boat', home: keep, colony: C.id, path: L.a === i ? [...L.path].reverse() : [...L.path] });
  }
  game.links = game.links.filter(L => L.a !== i && L.b !== i);
}
const everyone = () => game.countries.reduce((a, c) => a + (c.alive ? c.people : 0), 0) + game.nations.reduce((a, n) => a + n.people, 0);
// A city that is captured loses whoever still lives there (taking its land meant fighting them all first): they come
// off its old owner's total, and it starts empty for its new owner, whose people move in as it has room.
function loseSettlement(i) {
  const b = buildingAt(i);
  if (!b || (b.type !== 'settlement' && b.type !== 'ruin')) return;
  plunderAt(b);                                    // its share of the loser's goods goes with it
  if (b.type === 'ruin') return;                   // (ruins: the winner brings them back, see stepRuins)
  hurtCity(b, b.pop || 0);
  b.pop = 0; b.up = cityLevel(b);                  // it keeps its level
}
// What one blast sets off (a nuked fusion plant, a warship it destroys) goes off after it, in order: see later().
let boomQ = null;
const later = fn => (boomQ ? boomQ.push(fn) : fn());
function explode(x, y, m) {
  const was = boomQ; boomQ = [];
  try { explodeOnce(x, y, m); } finally { const q = boomQ; boomQ = was; for (const fn of q) fn(); }
}
// The tiles a blast covers. The truce check at launch uses the same footprint as the impact, so aiming just
// outside a truce partner's border can't hit their land. (Shots already in the air still land.)
function* blastTiles(cx, cy, Wp) {
  const R = Wp.radius, reach = Wp.wipe ? blastReach(R, Wp.shape) : Math.ceil(R);
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
    if (!inb(cx + dx, cy + dy)) continue;
    if (Wp.wipe ? inBlast(cx, cy, R, dx, dy, Wp.shape) : dx * dx + dy * dy <= R * R + 0.5) yield idx(cx + dx, cy + dy);
  }
}
// a side (other than `side` itself) that `side` has a truce with, with land in the blast of weapon w at x, y (or null)
function truceInBlast(x, y, w, side) {
  if (!game.truces.length) return null;
  for (const i of blastTiles(Math.floor(x), Math.floor(y), CFG.weapons[w])) {
    const holder = rivalAt(i, -1);                 // every player's land, this screen's too
    if (holder && holder !== side && inTruce(side, holder)) return holder;
  }
  return null;
}
function explodeOnce(x, y, m) {
  const Wp = CFG.weapons[m.w], R = Wp.radius, cx = Math.floor(x), cy = Math.floor(y), before = everyone();
  const foe = m.ai >= 0 ? game.nations[m.ai] : null;
  const hit = new Map();                           // nation or country -> tiles hit
  let wrecked = 0, damaged = 0, citiesGone = 0;
  for (const i of blastTiles(cx, cy, Wp)) {
    if (building[i] && Wp.wipe) {                  // a nuclear bomb: everything here is gone, cities and their people too
      const b = buildingAt(i);
      if (b.type === 'settlement') { hurtCity(b, b.pop || 0); citiesGone++; } else wrecked++;
      if (b.type === 'fusion') plantGoesUp(i, m.w === 'fusion' ? 'Another fusion plant caught in it went up in a' : 'A nuked fusion plant went up in a');
      removeBuilding(i);
    } else if (building[i]) {
      const b = buildingAt(i);
      if (b.type === 'fusion' && m.w === 'missile') {   // a missile in a fusion plant's lasers: it goes up like a warship's reactor
        plantGoesUp(i, 'A missile hit a fusion plant: it went up in a');
        removeBuilding(i); wrecked++;
      } else if (b.type === 'settlement') {        // it loses hit points and people; at 0% it lies in ruins
        if (damageCity(b, Wp.kill, (Wp.hpHit || 0) / cityMaxHp(b)) < 0) { razeCity(b, m); citiesGone++; }
      } else if (b.type === 'ruin') { /* nothing left to break: only a nuclear bomb clears ruins away */ }
      else {
        b.dmg = (b.dmg || 0) + Wp.damage;
        b.hitFx = game.time;                       // it shudders where it stands
        if (b.dmg >= hpOf(b)) {
          if (b.type === 'fusion') plantGoesUp(i, 'A fusion plant was shelled to pieces: it went up in a');
          removeBuilding(i); wrecked++;
        } else damaged++;
      }
    }
    const who = nationAt(i) || countryAt(i);
    if (who) hit.set(who, (hit.get(who) || 0) + 1);
  }
  if (foe) for (const [who, k] of hit) if (who.col && who !== foe && who.alive && atWar(who, 'n' + foe.id)) warStat(who, 'n' + foe.id).pain += k;   // a nation shelling its enemy
  if (!foe && !Wp.noBlame) for (const [who, k] of hit) if (who.col) {   // you shelled a nation: that's war
    const pid = shotPlayer(m);
    if (Wp.wipe && pid >= 0) (who.nukedAt || (who.nukedAt = {}))[pid] = game.time;   // (it won't talk peace for a while)
    provoke(who, pid, k);
  }
  // a warship over the world (landed or flying low) caught in it: a nuke or fusion blast destroys it, a missile damages it
  let caught = 0;
  for (const f of game.flights) {
    if (!f.ship || f.done || f.over !== FLY_HOME || Math.hypot(f.x - x, f.y - y) > R + 1) continue;
    caught++;
    if (Wp.wipe) later(() => shipDies(f, m.w === 'fusion' ? 'was caught in a fusion blast' : 'was hit by a nuclear bomb'));
    else if (m.w === 'missile') shipHit(f, 'missile');
  }
  let lost = 0;                                    // expeditions caught in the blast are gone
  for (const e of game.expeditions) {
    if (e.done || (Wp.wipe ? !inBlast(cx, cy, R, Math.floor(e.x) - cx, Math.floor(e.y) - cy, Wp.shape) : Math.hypot(e.x - x, e.y - y) > R + 0.8)) continue;
    e.done = true; lost += Math.floor(e.n);
    if (game.driving === e) game.driving = null;
    tell(e.player ?? 0, foe ? `Your expedition was destroyed by ${foe.full}!` : 'Your expedition was caught in the blast.', { alert: true, at: [e.x, e.y] });
  }
  if (Wp.wipe) {                                   // soldiers caught in it: an attack whose front is in the blast is wiped out
    for (const w of [...game.raids, ...game.pushes]) {
      if (w.done || w.lx == null || !inBlast(cx, cy, R, Math.floor(w.lx) - cx, Math.floor(w.ly) - cy, Wp.shape)) continue;
      lost += Math.floor(w.budget || 0); w.budget = 0; w.done = true;
    }
  }
  recomputeBuildings();                            // lost settlements: nations lose the people who lived there
  const waste = Wp.wipe ? falloutLand(cx, cy, R, Wp.shape) : null;   // a nuclear bomb: the land is no one's, and scarred for good
  const killed = Math.round(before - everyone()) + lost;
  if (Wp.wipe) {
    nukeBlast(x, y, R, m.w === 'fusion');
    const parts = [`${fmtNum(killed)} killed`];
    if (citiesGone) parts.push(`${citiesGone} cit${citiesGone === 1 ? 'y' : 'ies'} wiped out`);
    if (wrecked) parts.push(`${wrecked} building${wrecked === 1 ? '' : 's'} destroyed`);
    if (waste.taken) parts.push(`${fmtNum(waste.taken)} tiles of land lost`);
    if (waste.deps) parts.push(`${waste.deps} resource tile${waste.deps === 1 ? '' : 's'} destroyed`);
    floatText(x, y - R - 2, parts.join(' · '), '#ffd36b');
    if (m.w === 'fusion') asPlayer(SYS, () => toast(`${m.lead ? m.lead + ' ' : ''}FUSION BLAST: ${parts.join(', ')}.`, { alert: true, at: [x, y] }));
    else if (!caught) toast(`Nuclear blast: ${parts.join(', ')}.`, { alert: true, at: [x, y] });   // (a warship caught in it: its fusion blast says it all)
    return;
  }
  const big = m.w === 'missile';
  game.blasts.push({ x, y, t: 0, R, life: big ? 2 : 1.2, big, seed: (x * 31 + y * 17) | 0, debris: true });
  game.scorch.push({ x, y, R, t: 0 });
  // dark smoke that hangs over the crater and climbs slowly after the fire is out
  for (let j = 0; j < (big ? 14 : 5); j++) {
    const a = Math.random() * Math.PI * 2, d = Math.random() * R * 0.7;
    addSmoke(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7, 0, 0, big,
      { life: (big ? 4.5 : 2.6) * (0.7 + Math.random() * 0.5), size: big ? 2.6 : 1.5, rise: big ? 9 : 6, dark: 1,
        vx: Math.cos(a) * 0.25, vy: Math.sin(a) * 0.15 });
  }
  const parts = [];
  if (killed) parts.push(`${killed} killed`);
  if (citiesGone) parts.push(`${citiesGone} cit${citiesGone === 1 ? 'y' : 'ies'} in ruins`);
  if (wrecked) parts.push(`${wrecked} building${wrecked === 1 ? '' : 's'} destroyed`);
  if (damaged) parts.push(`${damaged} damaged`);
  if (parts.length) floatText(x, y - R - 1.5, parts.join(' · '), '#ff7a6b');
}

function floatText(x, y, text, color, space = false) { game.floats.push({ x, y, text, color, t: 0, space }); }
const floatSpace = (x, y, text, color) => floatText(x, y, text, color, true);   // over a rocket or station
// A nuclear blast, drawing only: a huge fireball and shockwave, a white flash over the whole screen, a mushroom
// cloud of smoke climbing out of it, and a scorched, glowing crater that fades slowly (see drawFallout).
function nukeBlast(x, y, R, fusion) {
  game.blasts.push({ x, y, t: 0, R, life: 3.5, big: true, nuke: true, fusion: !!fusion, seed: (x * 31 + y * 17) | 0, debris: true });
  game.blasts.push({ x, y, t: 0, R: R * 0.55, life: 2.2, big: true, seed: (x * 13 + y * 7) | 0 });
  game.fallout = game.fallout || [];             // (the blast's ragged shape is painted on the ground: no round mark over it,
  game.fallout.push({ x, y, R, t: 0, glow: 0.5 });   //  and the green glow is kept to its solid middle; the mushroom cloud stays full size)
  if (!fusion) game.flash = Math.max(game.flash || 0, 1);   // (a fusion blast flashes blue-white instead: drawNovas)
  // (the mushroom cloud, its dust skirt and shockwave are drawn from game.fallout: see drawMushroom)
}

// ---------- nuked wasteland: what a nuclear bomb leaves behind, for good ----------
// The ground a nuclear bomb blasts: a ragged blotch about R tiles across (from 0.7 to 1.25 of R, lumpy, with a frayed
// edge), not a neat circle. dx, dy are tiles from where it hit (cx, cy). The same on every screen and after loading:
// it comes only from cx, cy and R, through hash2 and vnoise (whole numbers and plain arithmetic, no sin or sqrt).
// k = 1: a fusion blast's own shape (inShrapnel). Kept as a 4th number in game.nuked and game.boiled, so a save
// or a shared world puts each crater back with the shape it was made with.
const blastReach = (R, k) => k ? Math.ceil(R * SHRAP.far * 1.38 + 2) : Math.ceil(R * 1.25 + 1.5);   // no tile further than this is ever in it
function inBlast(cx, cy, R, dx, dy, k) {
  if (k) return inShrapnel(cx, cy, R, dx, dy);
  const s = Math.imul(cx | 0, 7919) ^ Math.imul(cy | 0, 104729), x = cx + dx, y = cy + dy;
  const n = vnoise(x / 3.2, y / 3.2, s) * 0.6 + vnoise(x / 1.6, y / 1.6, s + 1) * 0.4;   // big lobes, smaller bites
  const lump = Math.min(1, Math.max(0, (n - 0.5) * 2.2 + 0.5));
  const r = R * (0.7 + 0.55 * lump) + (hash2(x, y, s + 2) - 0.5) * 2.2;   // and a frayed, tile-by-tile edge
  return dx * dx + dy * dy <= r * r + 0.5;
}
// A fusion blast's footprint, "light shrapnel" (picked on the blast-shape generator page: arm length 0.35, arm count 90,
// thinness 8, unevenness 0.65, blast to blast 0.45, scorch streaks 0.3, edge softness 1.9). No hard edge: solid in the
// middle, then the debris thins out gradually, with thin shrapnel arms of random length poking out further, busier on
// some sides than others, and each blast throwing a different amount. Like inBlast, the same on every screen and after
// loading: it comes only from cx, cy and R (whole-number hashes and plain arithmetic: no sin, sqrt or powers).
const SHRAP = { arms: 0.35, count: 90, uneven: 0.65, vary: 0.45, streak: 0.3, q0: 0.45, q1: 1.9 };
SHRAP.far = 0.72 + 0.1 + SHRAP.streak + (1 + SHRAP.vary) * (1 + SHRAP.uneven) * SHRAP.arms * 1.45;   // the longest any arm can be, x R
// direction round a point without trig: 0..4 once round
const diamondAngle = (dx, dy) => dy >= 0 ? (dx >= 0 ? dy / (dx + dy || 1) : 1 - dx / (-dx + dy)) : (dx < 0 ? 2 - dy / (-dx - dy) : 3 + dx / (dx - dy));
// smooth noise going round once (a, 0..4), f bumps a turn
function ringNoise(a, f, s) {
  const x = a / 4 * f, i = Math.floor(x), t = x - i, u = t * t * (3 - 2 * t);
  const p = hash2(((i % f) + f) % f, 0, s), q = hash2((((i + 1) % f) + f) % f, 0, s);
  return p + (q - p) * u;
}
let shrapLast = null;                              // (the last blast's numbers: inShrapnel runs on every tile round one spot)
function shrapOf(cx, cy, R) {
  const L = shrapLast;
  if (L && L.cx === cx && L.cy === cy && L.R === R) return L;
  const S = SHRAP, s = Math.imul(cx | 0, 7919) ^ Math.imul(cy | 0, 104729), k = 1 + S.vary * (hash2(s, 9, 9) * 2 - 1);
  const far = R * S.far * 1.38, solid = R * 0.72;
  // the arms keep the same width in tiles at any size: a fusion blast (90) has 90 round it, a nuke (16) 16; the wider
  // arms and the scorch streaks scale the same way (31 and 70 at 90 across)
  const per = n => Math.max(6, Math.round(n * R / 90));
  return (shrapLast = { cx, cy, R, s, k, far2: far * far, solid2: solid * solid * S.q0, f: per(S.count), f2: per(31), f3: per(70) });
}
function inShrapnel(cx, cy, R, dx, dy) {
  const S = SHRAP, B = shrapOf(cx, cy, R), d2 = dx * dx + dy * dy;
  if (d2 <= B.solid2) return true;                 // (the solid middle, whichever way)
  if (d2 > B.far2) return false;
  const a = diamondAngle(dx, dy), s = B.s;
  const p = ringNoise(a, B.f, s + 6), p2 = p * p, p4 = p2 * p2;          // thin arms (to the 8th: thinness 8)
  const q = ringNoise(a, B.f2, s + 7), q2 = q * q, st = ringNoise(a, B.f3, s + 1);  // a few wider ones; the scorch streaks
  const side = 1 - S.uneven + 2 * S.uneven * ringNoise(a, 4, s + 8);          // busier on some sides
  const r = R * (0.72 + 0.1 * ringNoise(a, 5, s) + S.streak * st * st + B.k * side * S.arms * (p4 * p4 + 0.45 * q2 * q2 * q2));
  const qq = d2 / (r * r);
  if (qq <= S.q0) return true;
  if (qq >= S.q1) return false;
  const T = (qq - S.q0) / (S.q1 - S.q0), g = 0.4 * vnoise(dx / 2, dy / 2, s + 3) + 0.6 * hash2(dx, dy, s + 4);
  return g > T * T * 0.5 + T * 0.55;               // thinner and thinner further out
}
// Mark the land in the blast (inBlast) around (cx, cy) as nuked and take its deposits off the map. Safe to run again on the same spot
// (loading a save, joining a shared world). Returns the land tiles inside, how many were newly nuked, and how many
// deposit tiles went.
function scarLand(cx, cy, R, k) {
  const tiles = [];
  let fresh = 0, deps = 0;
  const reach = blastReach(R, k);
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
    if (!inb(cx + dx, cy + dy) || !inBlast(cx, cy, R, dx, dy, k)) continue;
    const i = idx(cx + dx, cy + dy);
    if (!isLand(i)) continue;
    tiles.push(i);
    if (!nuked[i]) { nuked[i] = 1; fresh++; }
    if (depositOf[i] >= 0) { depositOf[i] = -1; deps++; }
  }
  for (const d of deposits) {                      // what's left of a deposit the blast cut into (maybe nothing)
    if (!d.tiles.some(t => nuked[t])) continue;
    d.tiles = d.tiles.filter(t => !nuked[t]);
    if (d.tiles.length) {
      d.cx = d.tiles.reduce((a, t) => a + (t % W), 0) / d.tiles.length;
      d.cy = d.tiles.reduce((a, t) => a + ((t / W) | 0), 0) / d.tiles.length;
    }
  }
  return { tiles, fresh, deps };
}
// A nuclear bomb went off: the land it hit is no one's now (players' and nations' alike), so anyone can claim it
// again, at the price of mountains. Runs on every screen of a shared world, like the blast. Returns how many owned
// tiles were lost and how many deposit tiles went.
function falloutLand(cx, cy, R, k) {
  (game.nuked || (game.nuked = [])).push(k ? [cx, cy, R, k] : [cx, cy, R]);
  const { tiles, deps } = scarLand(cx, cy, R, k);
  let taken = 0;
  for (const i of tiles) {
    if (owner[i]) { owner[i] = 0; countryOf[i] = -1; game.ownedCount--; taken++; }
    if (aiOf[i]) { aiOf[i] = 0; taken++; }
  }
  rebuildFrontiers();
  for (const i of tiles) {                         // the blasted land and the new borders around it
    const x = i % W, y = (i / W) | 0;
    paintTerr(i);
    for (const [dx, dy] of DIRS4) {
      if (!inb(x + dx, y + dy)) continue;
      const n = idx(x + dx, y + dy);
      if (owner[n] || aiOf[n]) paintTerr(n);
    }
  }
  scanNationTiles(); buildFronts(); recomputeNations();
  recomputeNetwork();                              // a country cut in two splits; one with no land left is gone
  game.landDirty = game.bldDirty = true;
  paintCrater(cx, cy, R, k);
  return { taken, deps };
}
// unowned land touching players' land (where pushes go), and players' tiles touching another player's
function rebuildFrontiers() {
  frontier.clear(); pfront.clear();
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
}
// the colour of nuked ground: charred grey-brown, flecked here and there with sickly green
const wasteCol = (x, y) => (hash2(x, y, SEED + 21) < 0.06 ? [118, 142, 64]
  : mix([50, 46, 42], [86, 76, 64], hash2(x, y, SEED + 22)));
// repaint the nuked tiles around (cx, cy) on the terrain image (paintTerrain does the same for the whole map)
function paintCrater(cx, cy, R, k) {
  const r = blastReach(R, k), x0 = Math.max(0, cx - r), y0 = Math.max(0, cy - r), x1 = Math.min(W - 1, cx + r), y1 = Math.min(H - 1, cy + r);
  if (!terrainCanvas.width || x1 < x0 || y1 < y0) return;   // (not painted yet: paintTerrain will draw them)
  const g = terrainCanvas.getContext('2d'), w = x1 - x0 + 1, img = g.getImageData(x0, y0, w, y1 - y0 + 1), d = img.data;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (!nuked[idx(x, y)]) continue;
    const c = wasteCol(x, y), j = (hash2(x, y, SEED + 9) - 0.5) * 10, o = ((y - y0) * w + (x - x0)) * 4;
    d[o] = c[0] + j; d[o + 1] = c[1] + j; d[o + 2] = c[2] + j; d[o + 3] = 255;
  }
  g.putImageData(img, x0, y0);
}
// put back every crater in game.nuked: after loading a save, or joining a shared world (whose snapshot carries
// game.nuked and the tile owners, but not this screen's own terrain and deposit list)
function scarCraters() {
  let fresh = 0;
  for (const [x, y, R, k] of game.nuked || []) fresh += scarLand(x, y, R, k).fresh;
  if (fresh) for (const [x, y, R, k] of game.nuked) paintCrater(x, y, R, k);
  for (const [x, y, R, k] of game.boiled || []) boilSea(x, y, R, true, k);
}

// ---------- little effects: buildings popping up, rings, freshly claimed land glowing ----------
// Drawing only: none of this is saved, and none of it changes the game.
const easeOutBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; };
// how big to draw a building right now: it pops up when built, bounces when its settlement grows, shudders when hit
function popScale(b) {
  let s = 1;
  if (b.born != null) { const t = (game.time - b.born) / 0.45; if (t >= 1) b.born = null; else s *= 0.15 + 0.85 * easeOutBack(Math.max(0, t)); }
  if (b.bump != null) { const t = (game.time - b.bump) / 0.6; if (t >= 1) b.bump = null; else s *= 1 + 0.22 * Math.sin(Math.max(0, t) * Math.PI) * (1 - t); }
  if (b.hitFx != null) { const t = (game.time - b.hitFx) / 0.4; if (t >= 1) b.hitFx = null; else s *= 1 + 0.1 * Math.sin(Math.max(0, t) * 38) * (1 - t); }
  return s;
}
// a ring that grows and fades where something happened (a building put down, a settlement growing up)
const burstFx = [];
function ringBurst(x, y, R, col) { if (burstFx.length < 60) burstFx.push({ x, y, R, col, t0: game.time }); }
function drawRingFx(z) {
  for (let j = burstFx.length - 1; j >= 0; j--) {
    const r = burstFx[j], t = (game.time - r.t0) / 0.6;
    if (t >= 1) { burstFx.splice(j, 1); continue; }
    if (t < 0) continue;
    const [sx, sy] = toScreen(r.x, r.y), e = 1 - (1 - t) ** 3;
    ctx.globalAlpha = (1 - t) * 0.9;
    ctx.strokeStyle = r.col; ctx.lineWidth = 1 + 3 * (1 - t);
    ctx.beginPath(); ctx.arc(sx, sy, Math.max(6, r.R * z) * (0.35 + 0.65 * e), 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
// the name of the city whose card is open over it, and the land it protects. From City up the name is coloured
// by how much of its powered housing has power: blue all of it, gold some, grey none.
function drawCityLevels(z) {
  const b = inspected;
  if (!b || b.type !== 'settlement' || !owner[b.i] || z < CFG.cityZoom * 0.5) return;
  reachRing(b.i, 'rgba(242,193,78,0.85)', z, [6, 6], zoneOf(b));
  const [sx, sy] = toScreen(b.i % W + 0.5, ((b.i / W) | 0) + 0.5);
  const f = poweredShare(countryAt(b.i)), pow = poweredHousing(cityLevel(b)) > 0;
  const col = !pow || f >= 0.995 ? '#8fd3ff' : f > 0.02 ? '#f2c14e' : '#8a93a3';
  pill(sx, sy - Math.max(18, z * 2.6), cityName(b), { fg: col, border: col, size: 11, bold: 800 });
}
// you built something: it pops up out of a puff of dust with a gold ring
function popIn(i) {
  const b = buildingAt(i);
  if (!b) return;
  b.born = game.time;
  const [x, y] = tileCenter(i);
  ringBurst(x, y, 1.8, '#f2c14e');
  for (let j = 0; j < 6; j++) {
    const a = j / 6 * Math.PI * 2 + Math.random() * 0.6;
    addSmoke(x, y + 0.3, 0, 0, false, { vx: Math.cos(a) * 0.7, vy: Math.sin(a) * 0.45, life: 0.8, size: 0.7, rise: 1.5 });
  }
}
// land you just claimed glows for a moment and fades into your colour: a ring buffer of (tile, time)
const CLAIM_FX = 8192, claimI = new Int32Array(CLAIM_FX), claimT = new Float64Array(CLAIM_FX);
let claimHead = 0, claimLen = 0;
function noteClaim(i) {
  claimI[claimHead] = i; claimT[claimHead] = game.time;
  claimHead = (claimHead + 1) % CLAIM_FX;
  if (claimLen < CLAIM_FX) claimLen++;
}
function drawClaimFlash(z, x0, y0, x1, y1) {
  const LIFE = 1.1, s = Math.max(z, 1.5);
  ctx.fillStyle = '#d8ecff';
  let k = 0;
  for (; k < claimLen; k++) {
    const j = (claimHead - 1 - k + CLAIM_FX) % CLAIM_FX, age = game.time - claimT[j];
    if (age > LIFE) break;                         // newest first: everything after this is older still
    const i = claimI[j], x = i % W, y = (i / W) | 0;
    if (x < x0 || x > x1 || y < y0 || y > y1 || age < 0) continue;
    const [sx, sy] = toScreen(x, y);
    ctx.globalAlpha = 0.75 * (1 - age / LIFE) ** 2;
    ctx.fillRect(sx, sy, s, s);
  }
  claimLen = k;                                    // forget the faded ones
  ctx.globalAlpha = 1;
}

// ---------- what each collector is doing ----------
// A cabin, camp or rig's own share of its country's output: the tiles it works times the yield, slowed by too few
// people (cabins, camps) or too little power (rigs). An AI nation's collectors just work.
function outputOf(b) {
  if (!HARVESTS[b.type] || !b.work) return null;
  const c = owner[b.i] ? game.countries[countryOf[b.i]] : null, out = {};
  const k = !c ? 1 : POWERED(b.type) ? CFG.power.rigMult * (c.sat ?? 1) : (c.staff ?? 1);
  for (const t of DEP_TYPES) if (b.work[t]) out[DEP_RES[t]] = b.work[t] * CFG.prodPerTile[t] * k;
  return out;
}
const isFull = (c, r) => !!(c && c.store && !(c.res[r] < c.store[r] - 0.01));   // no room left for any more of it
// how hard its crew is going, 0..1: 0 when there's nobody, no power, nothing to work, or nowhere left to put it
function effortOf(b) {
  if (!b.work || !tilesWorked(b.work)) return 0;
  if (!owner[b.i]) return 1;
  const c = game.countries[countryOf[b.i]], out = outputOf(b);
  if (!Object.keys(out).some(r => !isFull(c, r))) return 0;     // storage full: they down tools
  return POWERED(b.type) ? (c.sat ?? 1) : (c.staff ?? 1);
}
// The hover card for a building: what it is and what it's doing right now. [html, bad]
function buildingCard(b) {
  const def = CFG.buildings[b.type], foe = nationAt(b.i), c = owner[b.i] ? game.countries[countryOf[b.i]] : null;
  const rows = [`<div class="t">${def.name}${foe ? ` · ${foe.full}` : ''}</div>`], line = (cls, s) => rows.push(`<div class="${cls}">${s}</div>`);
  let bad = false;
  const verb = { cabin: 'Chopping', camp: 'Mining', rig: 'Drilling' }[b.type];
  if (verb) {
    const tiles = DEP_TYPES.filter(k => b.work && b.work[k]).map(k => `${b.work[k]} ${k}`).join(', ');
    if (!tiles) { line('r', 'Nothing in reach to work'); bad = true; }
    else {
      line('d', `${verb} ${tiles} tile${tiles === '1 forest' || tiles === '1 stone' || tiles === '1 iron' ? '' : 's'}`);
      const out = outputOf(b);
      for (const r in out) {
        const full = isFull(c, r);
        line(full ? 'r' : 'g', full ? `${r}: storage full, nothing coming in` : `+${out[r].toFixed(2)} ${r} / sec`);
        if (full) bad = true;
      }
      if (c && b.type !== 'rig') {
        if (c.staff < 0.999) { line('r', `Short of people: working at ${Math.round(c.staff * 100)}%`); bad = true; }
        else line('d', `${def.workers} of ${c.short}'s people at work here`);
      }
      if (c && b.type === 'rig') {
        if (c.sat < 0.999) { line('r', `${lowPowerText(lowPowerOf(b, c) || { have: def.use * c.sat, need: def.use })}: running at ${Math.round(c.sat * 100)}%`); bad = true; }
        else line('d', `Fully powered · ${def.use} MW`);
      }
    }
  } else if (b.type === 'burner' && c && c.mw) {
    const per = c.pw.burners ? c.mw.burn / c.pw.burners : 0, load = per / CFG.power.burnerWood;
    if (per > 0.001) {
      line('g', `Burning ${per.toFixed(2)} wood / sec for ${(load * def.gen).toFixed(1)} MW`);
      line('d', `Running at ${Math.round(load * 100)}%`);
    } else if (c.res.wood < 1 && c.mw.need > c.mw.gen) { line('r', 'Out of wood: the fire is out'); bad = true; }
    else line('d', 'Idle: nothing needs its power right now');
  } else if (b.type === 'solar') line('g', `Making ${def.gen} MW from the sun, for free`);
  else if (def.desc) line('d', def.desc.split('. ')[0] + '.');
  return [rows.join(''), bad];
}
// "+2 wood" popping up over the tile a collector works, each time it has brought in a few more
const RES_COLOR = { wood: '#e0a96d', stone: '#d6dade', iron: '#ef9a6a' };
const pops = [], popAcc = new WeakMap();
function stepPops(dt) {
  for (const p of pops) p.t += dt;
  while (pops.length && pops[0].t > 1.6) pops.shift();
  for (const b of game.buildings) {
    if (!b.spots || !owner[b.i] || !HARVESTS[b.type]) continue;
    const c = game.countries[countryOf[b.i]], out = outputOf(b);
    let acc = popAcc.get(b);
    if (!acc) popAcc.set(b, acc = {});
    for (const r in out) {
      if (!c.store || isFull(c, r)) continue;         // full (or before the first tick): nothing is coming in
      const step = Math.max(1, Math.round(out[r] * 2.5));   // a pop every two or three seconds, whatever the rate
      acc[r] = (acc[r] || Math.random() * step) + out[r] * dt;   // start part-way, so neighbours don't pop together
      if (acc[r] >= step) {
        acc[r] -= step;
        const t = b.spots[0] ?? b.i;
        if (pops.length < 240) pops.push({ x: t % W + 0.5, y: ((t / W) | 0) + 0.1, text: `+${step} ${r}`, color: RES_COLOR[r], t: 0 });
      }
    }
  }
}
function drawPops(z) {
  if (z < CFG.cityZoom) return;
  ctx.font = `800 ${clamp(z * 0.2, 10, 22)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(14,18,26,0.85)';
  for (const p of pops) {
    const [sx, sy] = toScreen(p.x, p.y);
    if (sx < -40 || sy < -40 || sx > cw + 40 || sy > ch + 40) continue;
    const y = sy - p.t * z * 0.55 - 4;
    ctx.globalAlpha = clamp(Math.min(p.t * 8, (1.6 - p.t) * 2.5), 0, 1);
    ctx.strokeText(p.text, sx, y); ctx.fillStyle = p.color; ctx.fillText(p.text, sx, y);
  }
  ctx.globalAlpha = 1; ctx.textAlign = 'left';
}

// A worker out on the nearest tile a cabin or camp works: a lumberjack swinging an axe into a tree, a miner
// bringing a pickaxe down on rock. Slow wind-up, fast strike, chips flying off on the hit. Fewer people means a
// slower swing; nobody, or full storage, and the tool rests. A rig (powered) shakes its tile with dust instead.
const SWING = { cabin: 1.15, camp: 0.95 };
function drawWorkers(b, z) {
  const spots = b.spots;
  if (!spots || spots[0] === undefined) return;
  const effort = effortOf(b), bx = b.i % W, by = (b.i / W) | 0;
  if (POWERED(b.type)) {                           // no workers: dust kicked up off the worked tiles (silver off helium-3)
    const dust = b.type === 'extractor' ? '214,222,240' : '150,128,100';
    if (effort <= 0) return;
    for (const t of spots) {
      if (t === undefined) continue;
      const [sx, sy] = toScreen(t % W + 0.5, ((t / W) | 0) + 0.7), u = z / 16;
      for (let k = 0; k < 4; k++) {
        const f = (game.time * 0.9 * effort + k / 4 + hash2(t, k, 76)) % 1, s = u * (1.5 + f * 3);
        ctx.fillStyle = `rgba(${dust},${0.55 * (1 - f)})`;
        ctx.fillRect(sx + (hash2(t, k, 77) - 0.5) * z * 0.6 + f * u * 3 - s / 2, sy - f * z * 0.4 - s / 2, s, s);
      }
    }
    return;
  }
  const u = Math.max(1, z / 14), cabin = b.type === 'cabin';
  spots.forEach((t, w) => {
    if (t === undefined || (w === 1 && tilesWorked(b.work) < 4)) return;
    const tx = t % W, ty = (t / W) | 0, face = tx > bx || (tx === bx && ty > by) ? 1 : -1;   // face the tile, away from home
    const [fx, fy] = toScreen(tx + 0.5 - face * 0.1, ty + 0.8);                                    // feet: out at the tree or rock
    const iron = depositOf[t] >= 0 && deposits[depositOf[t]].type === 'iron';
    const period = SWING[b.type] / Math.max(0.35, effort), v = hash2(t, w, 78);
    const p = effort > 0 ? (game.time / period + v) % 1 : 0.9;
    // tool angle (0 = straight ahead, negative = raised back over the head)
    const a = p < 0.62 ? -0.3 - 2.0 * Math.sin(p / 0.62 * Math.PI / 2)           // wind up
      : p < 0.72 ? -2.3 + 3.2 * ((p - 0.62) / 0.1)                                // strike
      : 0.9 - 1.2 * ((p - 0.72) / 0.28);                                           // lift back off
    ctx.save();
    ctx.translate(Math.round(fx), Math.round(fy)); ctx.scale(face, 1);
    const R = (x, y, w2, h, c) => { ctx.fillStyle = c; ctx.fillRect(x * u, y * u, w2 * u, h * u); };
    R(-2.5, 0, 5, 1, 'rgba(0,0,0,0.25)');                                       // shadow
    R(-1.5, -3, 1, 3, '#3a3f4a'); R(0.5, -3, 1, 3, '#3a3f4a');                  // legs
    R(-1.5, -7, 3, 4, cabin ? '#b8433a' : '#3f6ea8');                           // shirt: lumberjack red, miner blue
    if (cabin) R(-1.5, -5, 3, 1, '#7a2a24');                                    // plaid stripe
    R(-1, -9, 2, 2, '#f0c08a');                                                 // head
    if (cabin) R(-1.2, -10, 2.4, 1, '#5a3a22'); else R(-1.5, -10, 3, 1.2, '#f2c14e');   // cap / hard hat
    // the tool, swung from the shoulder
    ctx.save(); ctx.translate(0.5 * u, -6.5 * u); ctx.rotate(a);
    R(0, -0.4, 6, 0.8, '#8a5a34');                                              // handle
    if (cabin) { R(5, -2, 1.6, 2.4, '#c9ced6'); R(5, -2, 1.6, 0.6, '#eef2f8'); }   // axe head
    else { R(5.2, -2.6, 0.9, 5.2, '#9aa3ad'); R(5.2, -2.6, 0.9, 0.8, '#d6dade'); } // pick head
    ctx.restore();
    // chips flying off the hit
    if (effort > 0 && p >= 0.72 && p < 0.95) {
      const q = (p - 0.72) / 0.23, ix = 6 * u, iy = -3 * u, cyc = Math.floor(game.time / period + v);
      for (let k = 0; k < 5; k++) {
        const h1 = hash2(cyc, k, 79 + w), h2 = hash2(k, cyc, 80 + w);
        const cx = ix + (h1 - 0.25) * 9 * u * q, cy = iy - (2 + h2 * 4) * u * q + 9 * u * q * q;
        const col = cabin ? (k % 2 ? '#d9a066' : '#8a5a3c') : iron && k < 2 ? '#ffd166' : k % 2 ? '#b8bdc2' : '#7d848c';
        ctx.globalAlpha = 1 - q * 0.6;
        R(cx / u - 0.5, cy / u - 0.5, k < 2 && !cabin && iron ? 0.8 : 1.1, k < 2 && !cabin && iron ? 0.8 : 1.1, col);
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  });
}

// ======================================================================
// terrain image
// ======================================================================
const terrainCanvas = document.createElement('canvas');
function paintTerrain() {
  terrainCanvas.width = W; terrainCanvas.height = H;
  const g = terrainCanvas.getContext('2d');
  const img = g.createImageData(W, H), d = img.data;
  const SHALLOW = [96, 152, 192], DEEP = [55, 108, 158];
  const GR_LO = [166, 199, 122], GR_HI = [182, 194, 132], HILL = [212, 192, 148];
  const DS_A = [231, 210, 152], DS_B = [212, 186, 124];
  const MT_LO = [150, 146, 136], MT_HI = [240, 240, 236];
  const FOREST_A = [78, 126, 60], FOREST_B = [98, 146, 72], STONE = [168, 172, 176], IRON = [156, 98, 74];
  for (let i = 0; i < N; i++) {
    const x = i % W, y = (i / W) | 0;
    let c;
    const b = biome[i];
    if (b === VOID) { d[i * 4 + 3] = 0; continue; }   // transparent: space shows through
    if (b === OCEAN) {
      c = mix(SHALLOW, DEEP, clamp(oceanDist[i] / 16, 0, 1));
    } else if (b === GRASS) {
      const h = clamp((elev[i] - seaLevel) / (mtnLevel - seaLevel), 0, 1);
      c = mix(GR_LO, GR_HI, h);
      if (detail[i] > 0.58 && h > 0.3) c = mix(c, HILL, clamp((detail[i] - 0.58) * 3.5, 0, 0.75));
    } else if (b === DESERT) {
      c = mix(DS_A, DS_B, clamp((detail[i] - 0.3) * 1.6, 0, 1));
    } else if (b === ICE) {
      // polar ice sheet: pale blue, a little brighter on higher ground, with darker crevasses
      c = mix([188, 212, 232], [234, 243, 250], clamp((elev[i] - seaLevel) * 2.2 + (detail[i] - 0.5) * 0.6, 0, 1));
      if (detail[i] > 0.6 && detail[i] < 0.63) c = mix(c, [140, 172, 204], 0.6);
    } else if (onMoon(i)) {
      const o = ((y - MOON_Y0) * MOON_S + x - MOON_X0) * 4;
      c = [moonRGB[o], moonRGB[o + 1], moonRGB[o + 2]];
    } else if (b === WALL) {
      // bright cliff top on the inside, colder blue toward the drop into space, with cracks
      c = mix([248, 251, 253], [150, 178, 206], clamp(iceT[i] * 0.9 + (detail[i] - 0.5) * 0.4, 0, 1));
      if (detail[i] > 0.62) c = mix(c, [190, 212, 232], 0.7);
    } else {
      const h = clamp((elev[i] - mtnLevel) / (maxElev - mtnLevel + 1e-6), 0, 1);
      c = mix(MT_LO, MT_HI, clamp(h * 1.2 + (detail[i] - 0.5) * 0.5, 0, 1));
    }
    const dep = depositOf[i];
    if (dep >= 0) {
      const t = deposits[dep].type;
      if (t === 'forest') c = hash2(x, y, SEED + 1) > 0.5 ? FOREST_A : FOREST_B;
      else if (t === 'stone') c = mix(STONE, [120, 124, 128], hash2(x, y, SEED + 2) * 0.5);
      else if (t === 'ice') {                     // polar ice, like your world's caps: drifts of white and pale blue, with crevasses
        c = mix([196, 216, 234], [242, 247, 251], clamp((detail[i] - 0.5) * 2.2 + 0.55 + (hash2(x, y, SEED + 6) - 0.5) * 0.15, 0, 1));
        if (detail[i] > 0.6 && detail[i] < 0.625) c = mix(c, [140, 172, 204], 0.65);
      }
      else if (t === 'helium') c = mix([150, 156, 172], [182, 188, 206], hash2(x, y, SEED + 7));   // pale silver dust
      else if (t === 'uranium' && onMoon(i)) c = mix([58, 74, 56], [88, 106, 72], hash2(x, y, SEED + 5));   // dull green-black ore: no glow on the Moon
      else if (t === 'uranium') c = hash2(x, y, SEED + 4) < 0.45 ? mix([150, 255, 90], [200, 255, 120], hash2(x, y, SEED + 5))   // glowing green ore
        : mix([46, 52, 50], [64, 70, 66], hash2(x, y, SEED + 5));   // in near-black rock: nothing else on the map looks like it
      else c = mix(IRON, [110, 66, 50], hash2(x, y, SEED + 3) * 0.5);
    }
    if (nuked[i]) c = wasteCol(x, y);              // nuked wasteland (see scarLand)
    if (boiled[i]) c = seabedCol(x, y);            // a sea a fusion blast boiled dry (see boilSea)
    const j = onMoon(i) && dep < 0 ? 0 : (hash2(x, y, SEED + 9) - 0.5) * (b === OCEAN ? 4 : 10);
    const o = i * 4;
    d[o] = c[0] + j; d[o + 1] = c[1] + j; d[o + 2] = c[2] + j; d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

// ======================================================================
// camera + rendering
// ======================================================================
const canvas = $('game');
const ctx = canvas.getContext('2d');
let cw = 0, ch = 0, dpr = 1;
// follow: null, or 'moon' to lock the camera onto the moon (its reference frame);
// offX/offY = where you're looking, in the moon's own coordinates; rot = camera rotation (radians)
const cam = { x: 0, y: 0, zoom: CFG.startZoom, follow: null, offX: 0, offY: 0, rot: 0, cos: 1, sin: 0, a0: 0 };
function setCamRot(r) { cam.rot = r; cam.cos = Math.cos(r); cam.sin = Math.sin(r); }
// Phones draw 30 frames a second, except while the screen is being touched (see frame()): fingers down right now,
// and when a finger last touched or moved, so a drag, a pinch, aiming or a button press stays smooth.
const PHONE_FPS = 30, TOUCH_FPS = 60, BUSY_AFTER_TOUCH = 500;   // (ms of full speed after the last touch)
const touchesDown = new Set();
let lastTouchAt = -1e9, drawnFrames = 0;
addEventListener('pointerdown', e => { touchesDown.add(e.pointerId); lastTouchAt = performance.now(); }, { capture: true, passive: true });
addEventListener('pointermove', () => { if (touchesDown.size) lastTouchAt = performance.now(); }, { capture: true, passive: true });
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { touchesDown.delete(e.pointerId); lastTouchAt = performance.now(); }, { capture: true, passive: true });
addEventListener('blur', () => touchesDown.clear());
const screenBusy = now => touchesDown.size > 0 || now - lastTouchAt < BUSY_AFTER_TOUCH || !!cam.anim || !!zoomGoal || !!barDrag;
let savedView = null;

function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);   // phones report 3: not worth 2.25x the pixels
  cw = window.innerWidth; ch = window.innerHeight;
  canvas.width = cw * dpr; canvas.height = ch * dpr;
}
// world <-> screen, including camera rotation (only non-zero while locked onto the moon). The Raw ones are for
// things out in space (rockets, stations, the planets): plain world coordinates.
const toScreenRaw = (wx, wy) => {
  const dx = (wx - cam.x) * cam.zoom, dy = (wy - cam.y) * cam.zoom;
  return [dx * cam.cos - dy * cam.sin + cw / 2, dx * cam.sin + dy * cam.cos + ch / 2];
};
const toWorldRaw = (sx, sy) => {
  const dx = sx - cw / 2, dy = sy - ch / 2;
  return [(dx * cam.cos + dy * cam.sin) / cam.zoom + cam.x, (-dx * cam.sin + dy * cam.cos) / cam.zoom + cam.y];
};
// The Moon's tiles sit in the grid below your world's, but are drawn on the Moon: grid point -> where that spot of
// the Moon is right now (it turns as it orbits, so the same face always points at your world), and back.
const MF = { t: NaN, x: 0, y: 0, c: 1, s: 0 };
function moonFrame() {
  if (MF.t !== game.time) { const [mx, my, a] = moonPos(); MF.t = game.time; MF.x = mx; MF.y = my; MF.c = Math.cos(a); MF.s = Math.sin(a); }
  return MF;
}
const inMoonGrid = (x, y) => y >= MOON_Y0 - 1 && y <= H + 1 && x >= MOON_X0 - 1 && x <= MOON_X0 + MOON_S + 1;
function moonToWorld(gx, gy) {
  const F = moonFrame(), lx = gx - moonGridX, ly = gy - moonGridY;
  return [F.x + lx * F.c - ly * F.s, F.y + lx * F.s + ly * F.c];
}
// your building on the Moon at grid point (gx, gy), the tap's tile or (a star dock) anywhere on its deck
function moonBuildingAt(gx, gy) {
  const tx = Math.floor(gx), ty = Math.floor(gy);
  return game.buildings.find(b => onMoon(b.i) && mineOf(b) && (b.type === 'dock'
    ? Math.abs(b.i % W - tx) <= 3 && Math.abs(((b.i / W) | 0) - ty) <= 1 : b.i === idx(tx, ty))) || null;
}
function worldToMoon(wx, wy) {
  const F = moonFrame(), dx = wx - F.x, dy = wy - F.y;
  return [moonGridX + dx * F.c + dy * F.s, moonGridY - dx * F.s + dy * F.c];
}
const toScreen = (wx, wy) => (wy >= MOON_Y0 - 1 && inMoonGrid(wx, wy) ? toScreenRaw(...moonToWorld(wx, wy)) : toScreenRaw(wx, wy));
// Locked onto the Moon, a point on it is its tile. Anywhere else, a point that happens to fall where the Moon's
// tiles sit in the grid is just space: pushed off the map, so no tile answers it.
const toWorld = (sx, sy) => {
  const p = toWorldRaw(sx, sy);
  if (cam.follow === 'moon') { const F = moonFrame(); if (Math.hypot(p[0] - F.x, p[1] - F.y) <= MOON.r + 1) return worldToMoon(p[0], p[1]); }
  if (inMoonGrid(p[0], p[1])) p[1] += 1e6;
  return p;
};
// draw a 1-px-per-tile world image (terrain, territory) with the camera's pan, zoom and rotation: your world's rows
// here, the Moon's on the Moon (drawMoonImage)
function drawWorldImage(img) {
  const z = cam.zoom;
  ctx.save();
  ctx.translate(cw / 2, ch / 2); ctx.rotate(cam.rot);
  ctx.drawImage(img, 0, 0, W, DISK_H, -cam.x * z, -cam.y * z, W * z, DISK_H * z);
  ctx.restore();
}
function drawMoonImage(img) {
  const z = cam.zoom, F = moonFrame(), [sx, sy] = toScreenRaw(F.x, F.y), h = MOON_S / 2 * z;
  ctx.save();
  ctx.translate(sx, sy); ctx.rotate(Math.atan2(F.s, F.c) + cam.rot);
  ctx.drawImage(img, MOON_X0, MOON_Y0, MOON_S, MOON_S, -h, -h, MOON_S * z, MOON_S * z);
  ctx.restore();
}
const tileCenter = i => [i % W + 0.5, ((i / W) | 0) + 0.5];
const fitZoom = () => Math.min(cw / W, (ch - 200) / DISK_H) * 0.96;

function pill(x, y, text, { bg = 'rgba(20,26,37,0.9)', fg = '#eef2f8', border = null, dot = null, size = 12, bold = 700 } = {}) {
  ctx.font = `${bold} ${size}px 'Segoe UI', Inter, Arial, sans-serif`;
  const tw = ctx.measureText(text).width;
  const w = tw + (dot ? 30 : 20), h = size + 10;
  const left = x - w / 2, top = y - h / 2;
  ctx.beginPath();
  ctx.roundRect(left, top, w, h, h / 2);
  ctx.fillStyle = bg; ctx.fill();
  if (border) { ctx.strokeStyle = border; ctx.lineWidth = 2; ctx.stroke(); }
  if (dot) { ctx.beginPath(); ctx.arc(left + 12, y, 4, 0, Math.PI * 2); ctx.fillStyle = dot; ctx.fill(); }
  ctx.fillStyle = fg; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';   // left: other drawing may have centred it
  ctx.fillText(text, left + (dot ? 21 : 10), y + 0.5);
  return w;
}
// The one look for "this is the thing you're pointing at / have picked": a gold dashed circle, like the ring round
// your world from far out. A faint dark line under the dashes keeps it readable on bright ground; `march` slowly
// runs the dashes round (picked things), `alpha` fades it in and out.
function dashRing(sx, sy, r, color = '#f2c14e', { alpha = 1, width = 2, march = 0 } = {}) {
  if (alpha < 0.01 || r < 1) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.lineWidth = width + 2; ctx.strokeStyle = 'rgba(10,14,22,0.35)'; ctx.stroke();
  ctx.setLineDash([5, 4]); ctx.lineDashOffset = march ? -(performance.now() / 1000) * march : 0;
  ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke();
  ctx.restore();
}

// ---------- outer space ----------
const STAR_TILE = 1024;
const starCanvas = document.createElement('canvas');
let starPattern = null;
function makeStars() {
  const S = STAR_TILE;
  starCanvas.width = starCanvas.height = S;
  const g = starCanvas.getContext('2d');
  g.fillStyle = '#04050b'; g.fillRect(0, 0, S, S);
  const r = mulberry32(SEED + 999);
  // faint nebulae (each drawn 9 times so the tile repeats seamlessly)
  const tints = ['96,64,170', '40,96,180', '150,56,128', '30,120,150'];
  for (let k = 0; k < 6; k++) {
    const x = r() * S, y = r() * S, rad = 140 + r() * 260, tint = tints[k % tints.length], a = 0.07 + r() * 0.08;
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
      gr.addColorStop(0, `rgba(${tint},${a})`); gr.addColorStop(1, `rgba(${tint},0)`);
      g.fillStyle = gr; g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2);
    }
  }
  // stars: mostly tiny and dim, a few bright ones with a halo
  for (let k = 0; k < 1300; k++) {
    const x = (r() * S) | 0, y = (r() * S) | 0, b = r();
    const warm = r() < 0.15;
    g.fillStyle = warm ? `rgba(255,226,190,${0.3 + b * 0.7})` : `rgba(215,228,255,${0.2 + b * 0.8})`;
    const sz = b > 0.96 ? 2 : 1;
    g.fillRect(x, y, sz, sz);
    if (b > 0.985) {
      const gr = g.createRadialGradient(x + 1, y + 1, 0, x + 1, y + 1, 6);
      gr.addColorStop(0, 'rgba(220,232,255,0.45)'); gr.addColorStop(1, 'rgba(220,232,255,0)');
      g.fillStyle = gr; g.fillRect(x - 6, y - 6, 14, 14);
    }
  }
  starPattern = ctx.createPattern(starCanvas, 'repeat');
}

// every corner of the screen (and a 40 px margin: a nuke shakes the picture that far) is on your world's ground,
// which is solid all the way to the ice wall: the stars and the rim glow under it would only be painted over
function groundCoversScreen() {
  const m = 40, r = DISK.R - 2;
  for (const [sx, sy] of [[-m, -m], [cw + m, -m], [-m, ch + m], [cw + m, ch + m]]) {
    const [wx, wy] = toWorldRaw(sx, sy);
    if (Math.hypot(wx - DISK.cx, wy - DISK.cy) > r) return false;
  }
  return true;
}
function drawSpace(z) {
  if (groundCoversScreen()) return;
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  // stars drift slowly as you pan (parallax), so they feel far away.
  // Locked onto the moon, they hold still: you're standing in the moon's frame,
  // so only your own panning around it moves them.
  const S = STAR_TILE;
  const px = cam.follow ? cam.offX : cam.x, py = cam.follow ? cam.offY : cam.y;
  const ox = (((-px * z * 0.1) % S) + S) % S, oy = (((-py * z * 0.1) % S) + S) % S;
  ctx.save(); ctx.translate(ox, oy);
  ctx.fillStyle = starPattern; ctx.fillRect(-ox, -oy, cw, ch);
  ctx.restore();
  // a soft atmospheric glow hugging the rim of the disk
  const [dx, dy] = toScreen(DISK.cx, DISK.cy), R = DISK.R * z;
  const gr = ctx.createRadialGradient(dx, dy, R * 0.97, dx, dy, R * 1.1);
  gr.addColorStop(0, 'rgba(170,210,255,0.42)'); gr.addColorStop(0.35, 'rgba(120,170,255,0.14)'); gr.addColorStop(1, 'rgba(120,170,255,0)');
  ctx.fillStyle = gr;
  ctx.beginPath(); ctx.arc(dx, dy, R * 1.1, 0, Math.PI * 2); ctx.fill();
}

// ---------- the moon ----------
const MOON = {
  r: CFG.moon.radius, size: CFG.moon.radius * 2 + 6,
  orbitR: DISK.R * CFG.moon.orbit, period: CFG.moon.period || 2 * Math.PI * Math.sqrt((DISK.R * CFG.moon.orbit) ** 3 / CFG.rocket.flight.mu),
  phase: hash2(SEED, 7, 77) * Math.PI * 2,
};
// per-pixel moon biome (0 = basalt plains, 1 = highlands, 255 = off the moon), for hover info
const moonBiome = new Uint8Array(MOON.size * MOON.size);
const moonHgt = new Float32Array(MOON.size * MOON.size);          // height (crater floors are below 0)
const moonRGB = new Uint8ClampedArray(MOON.size * MOON.size * 4); // its colour, lit, for the terrain image
const MOON_BIOME_NAME = ['Basalt plains', 'Highlands'];

// The moon is generated from the same seed as the disk, so a seed always gives the same pair.
// It's built as a height map (biomes + mountains + crater bowls and rims) and then lit from
// the upper left, so ridges, crater walls and rims get real light and shadow.
function computeMoon() {
  const S = MOON.size, c0 = S / 2, R = MOON.r, d = moonRGB;
  const rnd = mulberry32(SEED + 4242), s = SEED + 300;
  const N2 = S * S;
  const hgt = moonHgt, high = new Float32Array(N2), bio = new Float32Array(N2);
  const inside = i => moonBiome[i] !== 255;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // 1) biome field. Real maria are lava that filled giant round impact basins, so the plains
  //    collect in a few big basins with ragged edges, plus some looser patches.
  const basins = [];
  for (let k = 0; k < 6; k++) {
    const a = rnd() * Math.PI * 2, dist = Math.sqrt(rnd()) * R * 0.75;
    basins.push({ x: c0 + Math.cos(a) * dist, y: c0 + Math.sin(a) * dist, r: R * (0.18 + rnd() * 0.28) });
  }
  const vals = [];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    if (Math.hypot(x + 0.5 - c0, y + 0.5 - c0) > R) { moonBiome[i] = 255; continue; }
    moonBiome[i] = 0;
    const wx = x + (fbm(x / 40, y / 40, s + 7, 3) - 0.5) * 34;
    const wy = y + (fbm(x / 40, y / 40, s + 8, 3) - 0.5) * 34;
    let basin = 0;
    for (const bs of basins) basin = Math.max(basin, 1 - Math.hypot(wx - bs.x, wy - bs.y) / bs.r);
    bio[i] = fbm(wx / 62, wy / 62, s + 2, 4) * 0.55 - clamp(basin, 0, 1) * 0.45;
    vals.push(bio[i]);
  }
  vals.sort((a, b) => a - b);
  const level = vals[Math.floor(vals.length * CFG.moon.plainsShare)];

  // 2) height: rugged ridges + hills on the highlands, nearly flat plains with faint wrinkles
  for (let i = 0; i < N2; i++) {
    if (!inside(i)) continue;
    const x = i % S, y = (i / S) | 0;
    const h = smooth(level - 0.025, level + 0.035, bio[i]);       // crisp: for colour and biome
    const hh = smooth(level - 0.08, level + 0.16, bio[i]);        // gentle: for height, so basin edges are soft slopes
    high[i] = h;
    moonBiome[i] = h > 0.5 ? 1 : 0;
    const ridge = 1 - Math.abs(2 * fbm(x / 15, y / 15, s + 5, 4) - 1);
    const hills = fbm(x / 7, y / 7, s + 6, 3);
    const wrinkles = 1 - Math.abs(2 * fbm(x / 22, y / 22, s + 9, 3) - 1);
    hgt[i] = hh * (0.05 + 0.1 * ridge * ridge + 0.08 * hills) + (1 - hh) * (0.035 * wrinkles * wrinkles + 0.01 * hills);
  }

  // 3) craters: dense on the old highlands, sparse on the younger plains
  const craters = [];
  for (let tries = 0; craters.length < CFG.moon.craters && tries < CFG.moon.craters * 20; tries++) {
    const a = rnd() * Math.PI * 2, dist = Math.sqrt(rnd()) * R * 0.97;
    const cx = c0 + Math.cos(a) * dist, cy = c0 + Math.sin(a) * dist;
    let cr = 1.2 + Math.pow(rnd(), 5) * 28;
    if (moonBiome[(cy | 0) * S + (cx | 0)] === 0) {          // plains are young: few craters, all small
      if (rnd() > 0.18) continue;
      cr = Math.min(cr, 5);
    }
    craters.push({ x: cx, y: cy, r: cr });
  }
  for (const c of craters) {
    const depth = 0.035 + 0.009 * c.r, ext = Math.ceil(c.r * 1.4);
    for (let y = Math.max(0, (c.y | 0) - ext); y <= Math.min(S - 1, (c.y | 0) + ext); y++)
      for (let x = Math.max(0, (c.x | 0) - ext); x <= Math.min(S - 1, (c.x | 0) + ext); x++) {
        const i = y * S + x;
        if (!inside(i)) continue;
        const dd = Math.hypot(x - c.x, y - c.y) / c.r;
        if (dd < 1) {
          hgt[i] = hgt[i] * dd - depth * (1 - dd * dd);                                     // bowl (flattens terrain inside)
          if (c.r > 11 && dd < 0.22) hgt[i] += depth * 0.55 * (1 - dd / 0.22);            // central peak in big craters
        } else if (dd < 1.38) hgt[i] += depth * 0.4 * Math.max(0, 1 - Math.abs(dd - 1.1) / 0.28); // raised rim
      }
  }
  // 4) colour it: flat tones like your world's, dark and dramatic. Dark slate plains, grey-brown highlands; crater
  //    floors a step darker, walls facing the light (upper left) a step lighter, the far walls a step darker.
  const PLAINS = [78, 82, 96], HIGH = [128, 124, 122];
  const hAt = (x, y) => { const k = clamp(y, 0, S - 1) * S + clamp(x, 0, S - 1); return inside(k) ? hgt[k] : null; };
  for (let i = 0; i < N2; i++) {
    const o = i * 4;
    if (!inside(i)) { d[o + 3] = 0; continue; }
    const x = i % S, y = (i / S) | 0, h = hgt[i];
    let k = 1;
    if (h < -0.004) k *= 0.8;                                    // crater floor
    const a = hAt(x - 1, y - 1) ?? h, b = hAt(x + 1, y + 1) ?? h, slope = a - b;
    if (slope > 0.012) k *= 1.22; else if (slope < -0.012) k *= 0.78;
    k *= clamp(1 + slope * 8, 0.85, 1.15);                       // and a little soft relief
    const col = high[i] > 0.5 ? HIGH : PLAINS, j = (hash2(x, y, s + 3) - 0.5) * 6;
    d[o] = clamp(col[0] * k + j, 0, 255); d[o + 1] = clamp(col[1] * k + j, 0, 255); d[o + 2] = clamp(col[2] * k + j, 0, 255); d[o + 3] = 255;
  }
}

// ---------- the sun ----------
const SUN = {
  r: DISK.R * CFG.sun.radius, dist: MOON.orbitR * CFG.sun.distance, year: CFG.sun.year,
  phase: hash2(SEED, 9, 99) * Math.PI * 2,
};
const sunCanvas = document.createElement('canvas');

function paintSun() {
  const S = 256, c0 = S / 2, R = S / 2 - 2;
  sunCanvas.width = sunCanvas.height = S;
  const g = sunCanvas.getContext('2d');
  const img = g.createImageData(S, S), d = img.data;
  const rnd = mulberry32(SEED + 777), s = SEED + 900;
  const spots = [];
  for (let k = 0; k < 5; k++) {
    const a = rnd() * Math.PI * 2, dist = Math.sqrt(rnd()) * R * 0.7;
    spots.push({ x: c0 + Math.cos(a) * dist, y: c0 + Math.sin(a) * dist, r: 2 + rnd() * 5 });
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = (y * S + x) * 4, dist = Math.hypot(x + 0.5 - c0, y + 0.5 - c0);
    if (dist > R) { d[o + 3] = 0; continue; }
    const t = dist / R, limb = Math.sqrt(1 - t * t);              // bright centre, deep orange edge
    let col = mix([255, 140, 40], [255, 247, 220], Math.pow(limb, 0.55));
    const k = 0.9 + (fbm(x / 3, y / 3, s, 3) - 0.5) * 0.32;     // granulation: boiling surface cells
    col = [col[0] * k, col[1] * k, col[2] * k];
    for (const sp of spots) {                                    // sunspots
      const dd = Math.hypot(x - sp.x, y - sp.y) / sp.r;
      if (dd < 1) col = mix(col, [110, 45, 18], 0.8 * (1 - dd * dd));
      else if (dd < 1.7) col = mix(col, [205, 110, 40], 0.35 * (1 - (dd - 1) / 0.7));
    }
    d[o] = clamp(col[0], 0, 255); d[o + 1] = clamp(col[1], 0, 255); d[o + 2] = clamp(col[2], 0, 255); d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

// The world is centred on the disk, so the sun sits opposite the disk's position on its orbit.
function sunPos() {
  const a = SUN.phase + (game.time / SUN.year) * Math.PI * 2;
  return [DISK.cx - Math.cos(a) * SUN.dist, DISK.cy - Math.sin(a) * SUN.dist, a];
}
function overSun(wx, wy) {
  const [sx, sy] = sunPos();
  return Math.hypot(wx - sx, wy - sy) < Math.max(SUN.r, 24 / cam.zoom);
}

// ---------- Vulcan: a lava hellscape between the sun and your world ----------
const VULCAN = {
  r: DISK.R * CFG.vulcan.size, tex: 2,      // tex: tiles per texture pixel (keeps generation fast)
  orbit: SUN.dist * CFG.vulcan.orbit, year: CFG.vulcan.year, spinPeriod: CFG.vulcan.spin,
  phase: hash2(SEED, 11, 111) * Math.PI * 2,
};
VULCAN.texR = VULCAN.r / VULCAN.tex;
VULCAN.size = Math.ceil(VULCAN.texR * 2) + 6;
const vulcanCanvas = document.createElement('canvas');
const vulcanGlow = document.createElement('canvas');     // lava light, drawn on top so it glows on the night side
const vulcanBiome = new Uint8Array(VULCAN.size * VULCAN.size);
const VB = { LAVA: 0, OBSIDIAN: 1, ASH: 2, SULFUR: 3, METAL: 4, VOLCANO: 5 };
const VULCAN_BIOME_NAME = ['Lava sea', 'Obsidian plains', 'Ash wastes', 'Sulfur flats', 'Heavy-metal ridges', 'Volcano'];

function paintVulcan() {
  const S = VULCAN.size, c0 = S / 2, R = VULCAN.texR, N2 = S * S;
  vulcanCanvas.width = vulcanCanvas.height = S;
  vulcanGlow.width = vulcanGlow.height = S;
  const g = vulcanCanvas.getContext('2d'), gg = vulcanGlow.getContext('2d');
  const img = g.createImageData(S, S), d = img.data, gimg = gg.createImageData(S, S), gd = gimg.data;
  const rnd = mulberry32(SEED + 5151), s = SEED + 1300;

  // volcanoes: big cones scattered across the surface
  const volc = [];
  for (let k = 0; k < 9; k++) {
    const a = rnd() * Math.PI * 2, dist = Math.sqrt(rnd()) * R * 0.85;
    volc.push({ x: c0 + Math.cos(a) * dist, y: c0 + Math.sin(a) * dist, r: R * (0.06 + rnd() * 0.09) });
  }

  // 1) height (warped noise + volcano cones) and distance to the nearest volcano
  const hgt = new Float32Array(N2), near = new Float32Array(N2).fill(99), nearAng = new Float32Array(N2), nearK = new Uint8Array(N2);
  const vals = [];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    if (Math.hypot(x + 0.5 - c0, y + 0.5 - c0) > R) { vulcanBiome[i] = 255; continue; }
    vulcanBiome[i] = 0;
    const wx = x + (fbm(x / 30, y / 30, s + 1, 3) - 0.5) * 24, wy = y + (fbm(x / 30, y / 30, s + 2, 3) - 0.5) * 24;
    let h = fbm(wx / 45, wy / 45, s, 5), cone = 0;
    for (let k = 0; k < volc.length; k++) {
      const v = volc[k], dx = x - v.x, dy = y - v.y, dd = Math.hypot(dx, dy) / v.r;
      if (dd < near[i]) { near[i] = dd; nearAng[i] = Math.atan2(dy, dx); nearK[i] = k; }
      if (dd < 2.2) cone = Math.max(cone, Math.pow(1 - dd / 2.2, 1.6));
    }
    h += cone * 0.45;
    hgt[i] = h;
    vals.push(h);
  }
  vals.sort((a, b) => a - b);
  const lavaLevel = vals[Math.floor(vals.length * CFG.vulcan.lavaShare)];
  const H = i => (vulcanBiome[i] === 255 ? null : hgt[i]);

  // 2) biomes, colour, and the glow layer
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, o = i * 4;
    if (vulcanBiome[i] === 255) { d[o + 3] = 0; gd[o + 3] = 0; continue; }
    const h = hgt[i], nd = near[i];
    const ridge = 1 - Math.abs(2 * fbm(x / 12, y / 12, s + 5, 4) - 1);
    const sulf = fbm(x / 22, y / 22, s + 6, 3), ash = fbm(x / 40, y / 40, s + 7, 3);
    const fine = fbm(x / 3, y / 3, s + 3, 2);
    let b;
    if (nd < 0.2) b = VB.VOLCANO;                                   // caldera
    else if (h < lavaLevel) b = VB.LAVA;
    else if (nd < 1.1) b = VB.VOLCANO;                              // volcano slopes
    else if (sulf > 0.7 || (nd < 2.4 && sulf > 0.57)) b = VB.SULFUR;
    else if (ridge > 0.86 && h > lavaLevel + 0.06) b = VB.METAL;
    else if (ash > 0.5) b = VB.ASH;
    else b = VB.OBSIDIAN;
    vulcanBiome[i] = b;

    // baked relief, lit from the upper left
    const ha = (x > 0 && y > 0 && H(i - S - 1) !== null) ? hgt[i - S - 1] : h;
    const hb = (x < S - 1 && y < S - 1 && H(i + S + 1) !== null) ? hgt[i + S + 1] : h;
    const shade = clamp(1 + (ha - hb) * 5, 0.55, 1.45);
    const lit = c => [c[0] * shade, c[1] * shade, c[2] * shade];

    let col, glow = 0;
    if (b === VB.LAVA) {
      const plate = fbm(x / 10, y / 10, s + 8, 3);
      const crack = Math.abs(fbm(x / 7, y / 7, s + 9, 3) - 0.5) < 0.03;
      const molten = clamp((lavaLevel - h) * 12, 0, 1);              // deeper = more open melt
      if (crack) { col = [255, 196, 84]; glow = 1; }                 // glowing crack between plates
      else if (plate > 0.47 - molten * 0.3) { col = mix([46, 22, 18], [76, 34, 24], fine * 0.6); glow = 0.05; }   // cooled crust plate
      else { col = mix([248, 118, 30], [196, 50, 16], plate); glow = 0.72; }                                    // open melt
    } else if (b === VB.VOLCANO) {
      if (nd < 0.2) { col = [255, 192, 72]; glow = 1; }             // glowing caldera
      else {
        col = lit(mix([48, 38, 36], [72, 56, 50], fine * 0.7));
        if (nd < 0.3) col = lit([92, 70, 60]);                       // crater rim
        // lava flows: meander as they run downhill, and get thinner further from the crater
        const wob = (fbm(x / 9, y / 9, s + 21, 2) - 0.5) * 1.4 * nd;
        const ang = nearAng[i] + wob;
        const flow = vnoise(Math.cos(ang) * 9 + nearK[i] * 17, Math.sin(ang) * 9, s + 20);
        const thr = 0.72 + nd * 0.14;
        if (flow > thr && nd < 1.0) {
          const t = clamp((flow - thr) * 9, 0, 1);
          col = mix(col, [245, 108, 28], t); glow = t * (1 - nd * 0.7);
        }
      }
    } else if (b === VB.SULFUR) {
      const sv = fbm(x / 9, y / 9, s + 15, 3);
      col = sv > 0.5 ? mix([230, 206, 70], [242, 232, 150], (sv - 0.5) * 2) : mix([206, 150, 46], [230, 206, 70], sv * 2);
      if (nd < 2.4) col = mix(col, [172, 192, 72], clamp((2.4 - nd) * 0.2, 0, 0.4));   // greener near the vents
      if (hash2(x, y, s + 11) > 0.985) col = [252, 248, 214];                            // crystals
      col = lit(col);
    } else if (b === VB.METAL) {
      col = mix([132, 68, 44], [80, 58, 52], fine * 0.7);
      if (hash2(x, y, s + 12) > 0.93) col = [214, 216, 226];                             // heavy-metal glints
      col = lit(col);
    } else if (b === VB.ASH) {
      col = lit(mix([124, 116, 110], [98, 92, 88], fine * 0.7));
    } else {
      col = mix([34, 30, 36], [50, 44, 52], fine * 0.7);
      if (Math.abs(fbm(x / 18, y / 18, s + 13, 3) - 0.5) < 0.012) { col = [235, 90, 30]; glow = 0.8; }   // glowing fissure
      else {
        col = lit(col);
        if (shade > 1.25 && hash2(x, y, s + 14) > 0.8) col = mix(col, [150, 150, 172], 0.5);            // glassy glints
      }
    }
    const t = Math.hypot(x + 0.5 - c0, y + 0.5 - c0) / R;
    const limb = 1 - 0.25 * Math.pow(t, 4);
    d[o] = clamp(col[0] * limb, 0, 255); d[o + 1] = clamp(col[1] * limb, 0, 255); d[o + 2] = clamp(col[2] * limb, 0, 255); d[o + 3] = 255;
    if (glow > 0.05) { gd[o] = 255; gd[o + 1] = 110 + 70 * glow; gd[o + 2] = 30; gd[o + 3] = clamp(glow * 200, 0, 255); }
    else gd[o + 3] = 0;
  }
  g.putImageData(img, 0, 0);
  gg.putImageData(gimg, 0, 0);
}

// Vulcan orbits the sun; it also spins on its own axis
function vulcanPos() {
  const [sx, sy] = sunPos();
  const b = VULCAN.phase + (game.time / VULCAN.year) * Math.PI * 2;
  return [sx + Math.cos(b) * VULCAN.orbit, sy + Math.sin(b) * VULCAN.orbit, (game.time / VULCAN.spinPeriod) * Math.PI * 2];
}
function overVulcan(wx, wy) {
  const [vx, vy] = vulcanPos();
  return Math.hypot(wx - vx, wy - vy) < Math.max(VULCAN.r, 24 / cam.zoom);
}
function vulcanBiomeAt(wx, wy) {
  const [vx, vy, spin] = vulcanPos();
  const dx = wx - vx, dy = wy - vy, c = Math.cos(-spin), sn = Math.sin(-spin);
  const lx = Math.floor((dx * c - dy * sn) / VULCAN.tex + VULCAN.size / 2);
  const ly = Math.floor((dx * sn + dy * c) / VULCAN.tex + VULCAN.size / 2);
  if (lx < 0 || ly < 0 || lx >= VULCAN.size || ly >= VULCAN.size) return null;
  const b = vulcanBiome[ly * VULCAN.size + lx];
  return b === 255 ? null : VULCAN_BIOME_NAME[b];
}

function drawVulcan(z) {
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  const [vx, vy, spin] = vulcanPos();
  const [sx, sy] = toScreen(vx, vy), rr = VULCAN.r * z;
  // its orbit around the sun (faint red dashed ring) when zoomed far out
  if (z < 0.01) {
    const [cx, cy] = toScreen(...sunPos().slice(0, 2));
    ctx.setLineDash([4, 10]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,120,80,0.22)';
    ctx.beginPath(); ctx.arc(cx, cy, VULCAN.orbit * z, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
  const haloR = Math.max(rr * 1.2, 18);
  if (sx + haloR < 0 || sy + haloR < 0 || sx - haloR > cw || sy - haloR > ch) return;
  // hot, hazy atmosphere glow
  const gl = ctx.createRadialGradient(sx, sy, Math.max(rr * 0.95, 2), sx, sy, haloR);
  gl.addColorStop(0, 'rgba(255,110,50,0.38)'); gl.addColorStop(1, 'rgba(255,110,50,0)');
  ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(sx, sy, haloR, 0, Math.PI * 2); ctx.fill();
  if (rr < 5) {
    ctx.fillStyle = '#d9653a'; ctx.beginPath(); ctx.arc(sx, sy, Math.max(rr, 3.5), 0, Math.PI * 2); ctx.fill();
    pill(sx, sy + 22, 'Vulcan', { fg: '#ffb08a', size: 12 });
    return;
  }
  const scale = VULCAN.tex * z, half = VULCAN.size / 2 * scale;
  ctx.save();
  ctx.translate(sx, sy); ctx.rotate(spin + cam.rot);
  ctx.imageSmoothingEnabled = scale < 1.5;
  ctx.drawImage(vulcanCanvas, -half, -half, half * 2, half * 2);
  ctx.restore();
  // day/night from the sun's direction
  const [ssx, ssy] = toScreen(...sunPos().slice(0, 2));
  let ldx = ssx - sx, ldy = ssy - sy;
  const ll = Math.hypot(ldx, ldy) || 1; ldx /= ll; ldy /= ll;
  ctx.save();
  ctx.beginPath(); ctx.arc(sx, sy, rr, 0, Math.PI * 2); ctx.clip();
  const lg = ctx.createLinearGradient(sx + ldx * rr, sy + ldy * rr, sx - ldx * rr * 1.4, sy - ldy * rr * 1.4);
  lg.addColorStop(0, 'rgba(0,0,12,0)'); lg.addColorStop(0.45, 'rgba(0,0,12,0.15)'); lg.addColorStop(0.75, 'rgba(0,0,12,0.6)'); lg.addColorStop(1, 'rgba(0,0,12,0.88)');
  ctx.fillStyle = lg; ctx.fillRect(sx - rr, sy - rr, rr * 2, rr * 2);
  ctx.restore();
  // lava light on top, so the lava still glows on the night side
  ctx.save();
  ctx.translate(sx, sy); ctx.rotate(spin + cam.rot);
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.85;
  ctx.imageSmoothingEnabled = scale < 1.5;
  ctx.drawImage(vulcanGlow, -half, -half, half * 2, half * 2);
  ctx.restore();
  ctx.imageSmoothingEnabled = true;
  if (rr < 160) pill(sx, sy + rr + 22, 'Vulcan', { fg: '#ffb08a', size: 12 });
}

// your world can be clicked to lock on when it's small on screen, or while you're locked onto
// the moon or the sun (up close, clicks on your land still push your border)
const WORLD_LOCK_ZOOM = 0.15;
function worldLockable() { return !!cam.follow || cam.zoom < WORLD_LOCK_ZOOM; }
// a point (from toWorld) on the body the camera is locked onto: locked on the Moon, toWorld gives its tiles
function onLockedBody(wx, wy) {
  if (!cam.follow) return false;
  if (cam.follow === 'moon') return inMoonGrid(wx, wy);
  const b = bodyUnder(wx, wy);
  return !!b && b.id === cam.follow;
}
function overWorld(wx, wy) {
  return Math.hypot(wx - DISK.cx, wy - DISK.cy) < Math.max(DISK.R, 24 / cam.zoom);
}

function drawSun(z) {
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  const [wx, wy] = sunPos();
  const [sx, sy] = toScreen(wx, wy), rr = SUN.r * z;
  // your world's orbit around the sun (faint dashed ring), when zoomed far enough out to matter
  if (z < 0.03) {
    ctx.setLineDash([4, 10]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,205,130,0.22)';
    ctx.beginPath(); ctx.arc(sx, sy, SUN.dist * z, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
  const glowR = Math.max(rr * 3.2, 28);
  if (sx + glowR < 0 || sy + glowR < 0 || sx - glowR > cw || sy - glowR > ch) return;
  // corona glow (additive, so it brightens the stars behind it)
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const gl = ctx.createRadialGradient(sx, sy, Math.max(rr * 0.9, 2), sx, sy, glowR);
  gl.addColorStop(0, 'rgba(255,190,90,0.6)'); gl.addColorStop(0.3, 'rgba(255,150,60,0.2)'); gl.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(sx, sy, glowR, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (rr < 4) {
    ctx.fillStyle = '#fff3d0'; ctx.beginPath(); ctx.arc(sx, sy, 4, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(game.time / 200);   // slow spin
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(sunCanvas, -rr * 128 / 126, -rr * 128 / 126, rr * 256 / 126, rr * 256 / 126);
    ctx.restore();
  }
  if (rr < 160) pill(sx, sy + Math.max(rr, 4) + 24, 'The Sun', { fg: '#ffe2a8', size: 12 });
}

// which moon biome is under a world point (null if none)
function moonBiomeAt(wx, wy) {
  const [mx, my, a] = moonPos();
  const dx = wx - mx, dy = wy - my, c = Math.cos(-a), sn = Math.sin(-a);
  const lx = Math.floor(dx * c - dy * sn + MOON.size / 2), ly = Math.floor(dx * sn + dy * c + MOON.size / 2);
  if (lx < 0 || ly < 0 || lx >= MOON.size || ly >= MOON.size) return null;
  const b = moonBiome[ly * MOON.size + lx];
  return b === 255 ? null : MOON_BIOME_NAME[b];
}

function moonPos() { const M = moonAt(game.time); return [M.x, M.y, M.a]; }
// where the Moon is at time t, how fast it's going, and which way it faces (it keeps one face to your world)
function moonAt(t) {
  const w = 2 * Math.PI / MOON.period, a = MOON.phase + t * w, c = Math.cos(a), s = Math.sin(a), R = MOON.orbitR;
  return { x: DISK.cx + c * R, y: DISK.cy + s * R, vx: -s * R * w, vy: c * R * w, a, c, s, w };
}
const gridToWorldAt = (gx, gy, M) => { const lx = gx - moonGridX, ly = gy - moonGridY; return [M.x + lx * M.c - ly * M.s, M.y + lx * M.s + ly * M.c]; };

function drawMoon(z) {
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  if (MOON.orbitR * z < 6) return;   // from far out it would just sit on top of your world
  const [mx, my, a] = moonPos();
  const [sx, sy] = toScreen(mx, my), rr = MOON.r * z;
  // faint orbit line when zoomed out
  if (z < 1.6) {
    const [cx, cy] = toScreen(DISK.cx, DISK.cy);
    ctx.setLineDash([3, 10]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(200,215,255,0.2)';
    ctx.beginPath(); ctx.arc(cx, cy, MOON.orbitR * z, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
  if (sx + rr * 1.2 < 0 || sy + rr * 1.2 < 0 || sx - rr * 1.2 > cw || sy - rr * 1.2 > ch) return;
  if (rr < 5) {
    // so far out the moon is just a speck: draw a small glowing dot so it can still be found
    const gd = ctx.createRadialGradient(sx, sy, 0, sx, sy, 12);
    gd.addColorStop(0, 'rgba(225,230,240,0.5)'); gd.addColorStop(1, 'rgba(225,230,240,0)');
    ctx.fillStyle = gd; ctx.beginPath(); ctx.arc(sx, sy, 12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c9ccd4'; ctx.beginPath(); ctx.arc(sx, sy, Math.max(rr, 3.5), 0, Math.PI * 2); ctx.fill();
    if (z > 0.006) pill(sx, sy + 22, 'The Moon', { fg: '#dfe4ee', size: 12 });
    return;
  }
  // soft glow
  const gl = ctx.createRadialGradient(sx, sy, rr * 0.95, sx, sy, rr * 1.18);
  gl.addColorStop(0, 'rgba(225,230,240,0.28)'); gl.addColorStop(1, 'rgba(225,230,240,0)');
  ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(sx, sy, rr * 1.18, 0, Math.PI * 2); ctx.fill();
  // body: tidally locked, so it turns as it orbits and the same face always points at the disk
  ctx.imageSmoothingEnabled = z < 1.5;
  // its ground is tiles, so its rim would be a staircase: cut it to a true circle (drawn smooth), just inside the
  // outermost tiles so no gap shows
  const rc = (MOON.r - 0.75) * z;
  clipMoon();
  drawMoonImage(terrainCanvas);
  flushLayer(fillLayer); flushLayer(borderLayer);
  drawMoonImage(fillLayer.c);
  if (z < PIXEL_BORDER_BELOW) drawMoonImage(borderLayer.c);
  ctx.restore();
  // sunlight comes from the actual sun, so the day/night shadow swings round as the moon orbits (phases)
  const [ssx, ssy] = toScreen(...sunPos().slice(0, 2));
  let ldx = ssx - sx, ldy = ssy - sy;
  const ll = Math.hypot(ldx, ldy) || 1; ldx /= ll; ldy /= ll;
  ctx.save();
  ctx.beginPath(); ctx.arc(sx, sy, rc, 0, Math.PI * 2); ctx.clip();
  const lg = ctx.createLinearGradient(sx + ldx * rr, sy + ldy * rr, sx - ldx * rr * 1.4, sy - ldy * rr * 1.4);
  const nk = clamp(1.15 - z * 0.25, 0.35, 1);       // up close the night side is lighter, so the ground stays readable
  lg.addColorStop(0, 'rgba(0,0,12,0)'); lg.addColorStop(0.45, `rgba(0,0,12,${0.12 * nk})`); lg.addColorStop(0.75, `rgba(0,0,12,${0.5 * nk})`); lg.addColorStop(1, `rgba(0,0,12,${0.82 * nk})`);
  ctx.fillStyle = lg; ctx.fillRect(sx - rr, sy - rr, rr * 2, rr * 2);
  ctx.restore();
  ctx.imageSmoothingEnabled = true;
  if (z < 2.5) pill(sx, sy + Math.max(rr, 4) + 18, 'The Moon', { fg: '#dfe4ee', size: 12 });
}

// when the disk is only a few pixels wide, label it so you can find home
function drawDiskLabel(z) {
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  if (z > 0.15) return;
  const [dx, dy] = toScreen(DISK.cx, DISK.cy);
  if (DISK.R * z < 3) { ctx.fillStyle = '#6fa3d6'; ctx.beginPath(); ctx.arc(dx, dy, 3, 0, Math.PI * 2); ctx.fill(); }
  pill(dx, dy + Math.max(DISK.R * z, 4) + 28, 'Your world', { fg: '#cfe0ff', size: 12 });   // clear of the ring round it
}

// Cut what's drawn next to the Moon's round edge (the same circle its ground is cut to), so its square tiles'
// borders and glows don't stick out into space. Undo with ctx.restore().
function clipMoon() {
  const F = moonFrame(), [sx, sy] = toScreenRaw(F.x, F.y);
  ctx.save(); ctx.beginPath(); ctx.arc(sx, sy, Math.max(0, MOON.r - 0.75) * cam.zoom, 0, Math.PI * 2); ctx.clip();
}

function overMoon(wx, wy) {
  const [mx, my] = moonPos();
  // at least ~24 px to aim at, so the tiny dot is still easy to click from far out
  return Math.hypot(wx - mx, wy - my) < Math.max(MOON.r, 24 / cam.zoom);
}

// ======================================================================
// the wider solar system: Aries, Zeus, Poseidon and their moons.
// Every body here shares one recipe: an orbit around a parent, a spin, a seeded texture,
// sunlight from the real sun, an optional glow layer (lava), optional rings, hover + lock-on.
// ======================================================================
const BODY = {};
const kepler = orbit => SUN.year * Math.pow(orbit, 1.5);
function makeBody(def) {
  const b = { label: '#e8ecf4', ring: '200,215,255', dot: '#c9ccd4', halo: '220,225,235', ...def };
  b.texR = b.r / b.tex;
  b.size = Math.ceil(b.texR * 2) + 6;
  b.phase = hash2(SEED, b.seedOff, 7) * Math.PI * 2;
  if (b.rings) {                                         // fine ringlets: varying density, with clear gaps
    const rr = mulberry32(SEED + b.seedOff * 31), R = b.rings, n = 46, step = (R.outer - R.inner) / n;
    b.ringlets = [];
    for (let k = 0; k < n; k++) {
      const a1 = R.inner + k * step, a2 = a1 + step * 0.92, mid = (a1 + a2) / 2;
      if (R.gaps.some(([g1, g2]) => mid > g1 && mid < g2)) continue;
      const edge = Math.min(mid - R.inner, R.outer - mid) / (R.outer - R.inner);   // fade at the inner and outer edges
      b.ringlets.push([a1, a2, (0.12 + rr() * 0.38) * Math.min(1, edge * 6), 170 + rr() * 50]);
    }
  }
  BODY[b.id] = b;
  return b;
}
// position = parent position + orbit; spin = own rotation (tidally locked moons turn with their orbit)
function genericPos(b) {
  const [px, py] = b.parent === 'sun' ? sunPos() : genericPos(BODY[b.parent]);
  const a = b.phase + (game.time / b.period) * Math.PI * 2;
  const spin = b.spin === 'locked' ? a : (game.time / b.spin) * Math.PI * 2;
  return [px + Math.cos(a) * b.orbit, py + Math.sin(a) * b.orbit, spin];
}
function genericBiomeAt(b, wx, wy) {
  const [bx, by, spin] = genericPos(b);
  const dx = wx - bx, dy = wy - by, c = Math.cos(-spin), sn = Math.sin(-spin);
  const lx = Math.floor((dx * c - dy * sn) / b.tex + b.size / 2), ly = Math.floor((dx * sn + dy * c) / b.tex + b.size / 2);
  if (lx < 0 || ly < 0 || lx >= b.size || ly >= b.size) return null;
  const v = b.biome[ly * b.size + lx];
  return v === 255 ? null : b.biomes[v];
}

// shared texture painter: calls fn(x, y, u, v, out, i) per pixel; out = [r, g, b, biome, glow]
function paintBody(b, fn, limbK = 0.25) {
  const S = b.size, c0 = S / 2, R = b.texR;
  b.canvas = document.createElement('canvas'); b.canvas.width = b.canvas.height = S;
  const g = b.canvas.getContext('2d'), img = g.createImageData(S, S), d = img.data;
  b.biome = new Uint8Array(S * S).fill(255);
  let gimg = null;
  const out = [0, 0, 0, 0, 0];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, o = i * 4, t = Math.hypot(x + 0.5 - c0, y + 0.5 - c0) / R;
    if (t > 1) { d[o + 3] = 0; continue; }
    out[3] = 0; out[4] = 0;
    fn(x, y, (x + 0.5 - c0) / R, (y + 0.5 - c0) / R, out, i);
    const limb = 1 - limbK * Math.pow(t, 4);
    d[o] = clamp(out[0] * limb, 0, 255); d[o + 1] = clamp(out[1] * limb, 0, 255); d[o + 2] = clamp(out[2] * limb, 0, 255); d[o + 3] = 255;
    b.biome[i] = out[3];
    if (out[4] > 0.05) {
      if (!gimg) gimg = new ImageData(S, S);
      gimg.data[o] = 255; gimg.data[o + 1] = 110 + 70 * out[4]; gimg.data[o + 2] = 30; gimg.data[o + 3] = clamp(out[4] * 210, 0, 255);
    }
  }
  g.putImageData(img, 0, 0);
  if (gimg) {
    b.glow = document.createElement('canvas'); b.glow.width = b.glow.height = S;
    b.glow.getContext('2d').putImageData(gimg, 0, 0);
  }
}

// ---------- Aries: the red planet ----------
function paintAries(b) {
  const S = b.size, c0 = S / 2, R = b.texR, rnd = mulberry32(SEED + 6161), s = SEED + 1600;
  // one giant shield volcano and a few smaller ones
  const vol = [{ x: c0 + (rnd() - 0.5) * R * 0.9, y: c0 + (rnd() - 0.5) * R * 0.5, r: R * 0.17 }];
  for (let k = 0; k < 3; k++) vol.push({ x: c0 + (rnd() - 0.5) * R * 1.1, y: c0 + (rnd() - 0.5) * R * 0.9, r: R * (0.05 + rnd() * 0.04) });
  // a huge canyon rift
  const ca = (rnd() - 0.5) * 0.6, dir = [Math.cos(ca), Math.sin(ca)], perp = [-dir[1], dir[0]];
  const p0 = [c0 + (rnd() - 0.5) * R * 0.3, c0 + (rnd() - 0.2) * R * 0.35], half = R * 0.6, cw0 = R * 0.045;
  const hgt = new Float32Array(S * S), zone = new Uint8Array(S * S);   // zone: 1 canyon, 2 volcano, 3 caldera
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    if (Math.hypot(x + 0.5 - c0, y + 0.5 - c0) > R) continue;
    let h = fbm(x / 26, y / 26, s, 5) * 0.55;
    for (const v of vol) {
      const dd = Math.hypot(x - v.x, y - v.y) / v.r;
      if (dd < 1.6) {
        h += 0.7 * Math.pow(1 - dd / 1.6, 1.4) * (v.r / (R * 0.17));
        if (dd < 1.05) zone[i] = 2;
        if (dd < 0.14) { zone[i] = 3; h -= 0.12; }
      }
    }
    const qx = x - p0[0], qy = y - p0[1], along = qx * dir[0] + qy * dir[1];
    const across = qx * perp[0] + qy * perp[1] + (fbm(along / 14, 3.3, s + 4, 2) - 0.5) * R * 0.08;
    if (Math.abs(along) < half) {
      const w = cw0 * (1 - Math.pow(along / half, 2) * 0.7);
      if (Math.abs(across) < w) { h -= 0.28 * (1 - Math.abs(across) / w); zone[i] = 1; }
    }
    hgt[i] = h;
  }
  for (let k = 0; k < 70; k++) {                       // craters
    const a = rnd() * Math.PI * 2, dist = Math.sqrt(rnd()) * R * 0.95;
    const cx = c0 + Math.cos(a) * dist, cy = c0 + Math.sin(a) * dist, cr = 1.5 + Math.pow(rnd(), 4) * 14, dep = 0.03 + 0.008 * cr;
    for (let y = Math.max(0, (cy - cr * 1.4) | 0); y <= Math.min(S - 1, (cy + cr * 1.4) | 0); y++)
      for (let x = Math.max(0, (cx - cr * 1.4) | 0); x <= Math.min(S - 1, (cx + cr * 1.4) | 0); x++) {
        const i = y * S + x;
        if (zone[i] >= 2) continue;
        const dd = Math.hypot(x - cx, y - cy) / cr;
        if (dd < 1) hgt[i] -= dep * (1 - dd * dd);
        else if (dd < 1.35) hgt[i] += dep * 0.4 * (1 - Math.abs(dd - 1.1) / 0.25);
      }
  }
  paintBody(b, (x, y, u, v, out, i) => {
    const h = hgt[i], z = zone[i];
    const ha = (x > 1 && y > 1) ? hgt[i - 2 * S - 2] : h, hb = (x < S - 2 && y < S - 2) ? hgt[i + 2 * S + 2] : h;
    const shade = clamp(1 + (ha - hb) * 2.8, 0.6, 1.4);
    const fine = fbm(x / 4, y / 4, s + 9, 2), dark = fbm(x / 48, y / 48, s + 2, 4);
    const cap = Math.abs(v) > 0.83 + (fbm(x / 10, y / 10, s + 3, 2) - 0.5) * 0.14;
    let col, bio;
    if (cap) { col = mix([244, 240, 236], [222, 200, 186], fine * 0.6); bio = 2; }
    else if (z === 3) { col = [96, 54, 42]; bio = 4; }
    else if (z === 2) { col = mix([186, 104, 70], [160, 88, 60], fine); bio = 4; }
    else if (z === 1) { col = mix([126, 64, 46], [96, 50, 38], fine); bio = 3; }
    else if (dark > 0.6) { col = mix([108, 62, 46], [86, 50, 40], fine); bio = 1; }
    else if (h > 0.33) { col = mix([214, 140, 94], [196, 122, 80], fine); bio = 5; }
    else { col = mix([202, 110, 66], [176, 90, 56], fine); bio = 0; }
    if (!cap) col = [col[0] * shade, col[1] * shade, col[2] * shade];
    out[0] = col[0]; out[1] = col[1]; out[2] = col[2]; out[3] = bio;
  });
}

// ---------- gas giants: banded clouds, a great storm, white ovals ----------
const ZEUS_STYLE = {
  palette: [[238, 226, 200], [210, 176, 132], [182, 116, 74], [228, 208, 170], [166, 98, 64], [240, 232, 214], [196, 150, 106], [150, 90, 62]],
  bands: 15, turb: 1.0, storm: { u: 0.25, v: 0.32, rx: 0.22, ry: 0.11, col: [196, 84, 56] }, ovals: [240, 236, 226],
};
const POSEIDON_STYLE = {
  palette: [[44, 86, 176], [72, 132, 212], [58, 150, 172], [146, 196, 226], [32, 60, 140], [90, 160, 220]],
  bands: 11, turb: 0.7, storm: { u: -0.3, v: -0.25, rx: 0.17, ry: 0.1, col: [22, 34, 92] }, ovals: [226, 240, 250],
};
function paintGasGiant(b, st) {
  const s = SEED + 1700 + b.seedOff * 13, rnd = mulberry32(s);
  const order = Array.from({ length: st.bands }, () => st.palette[(rnd() * st.palette.length) | 0]);
  const ovals = Array.from({ length: 6 }, () => ({ u: rnd() * 1.6 - 0.8, v: rnd() * 1.6 - 0.8, r: 0.025 + rnd() * 0.03 }));
  const nb = st.bands, wrap = k => ((k % nb) + nb) % nb;
  paintBody(b, (x, y, u, v, out) => {
    const warp = (fbm(x / 40, y / 10, s, 4) - 0.5) * st.turb + (fbm(x / 90, y / 25, s + 1, 3) - 0.5) * st.turb * 0.7;
    const bt = (v * 0.5 + 0.5) * nb + warp * 0.9;
    const i0 = Math.floor(bt), f = bt - i0, sm = f * f * (3 - 2 * f);
    let col = mix(order[wrap(i0)], order[wrap(i0 + 1)], sm);
    const streak = 0.92 + fbm(x / 7, y / 1.8, s + 3, 3) * 0.16;
    col = [col[0] * streak, col[1] * streak, col[2] * streak];
    let bio = 0;
    const sd = Math.hypot((u - st.storm.u) / st.storm.rx, (v - st.storm.v) / st.storm.ry);
    if (sd < 1.15) {
      const swirl = fbm(x / 6 + sd * 3, y / 6, s + 5, 3);
      if (sd < 1) { col = mix(col, st.storm.col, (1 - sd * sd) * 0.85 * (0.8 + swirl * 0.4)); bio = 1; }
      else col = mix(col, st.ovals, Math.max(0, 1 - Math.abs(sd - 1.07) / 0.08) * 0.35);
    }
    for (const ov of ovals) {
      const od = Math.hypot((u - ov.u) / ov.r, (v - ov.v) / (ov.r * 0.6));
      if (od < 1) col = mix(col, st.ovals, (1 - od) * 0.7);
    }
    out[0] = col[0]; out[1] = col[1]; out[2] = col[2]; out[3] = bio;
  }, 0.45);
}

// ---------- moons of Zeus ----------
function paintHephaestus(b) {            // sulfur-yellow volcanic moon (like Io)
  const S = b.size, c0 = S / 2, R = b.texR, s = SEED + 1800, rnd = mulberry32(s);
  const vents = Array.from({ length: 14 }, () => {
    const a = rnd() * Math.PI * 2, dist = Math.sqrt(rnd()) * R * 0.9;
    return { x: c0 + Math.cos(a) * dist, y: c0 + Math.sin(a) * dist, r: 2 + rnd() * 6, hot: rnd() < 0.4 };
  });
  paintBody(b, (x, y, u, v, out) => {
    const m = fbm(x / 18, y / 18, s, 4), f = fbm(x / 5, y / 5, s + 1, 2);
    let col = m > 0.55 ? mix([226, 206, 96], [242, 236, 206], (m - 0.55) * 3) : mix([206, 136, 60], [226, 206, 96], m / 0.55);
    col = mix(col, [col[0] * 0.85, col[1] * 0.85, col[2] * 0.85], f * 0.4);
    let bio = 0, glow = 0;
    for (const vt of vents) {
      const dd = Math.hypot(x - vt.x, y - vt.y) / vt.r;
      if (dd < 1) { col = mix([34, 26, 22], [70, 40, 30], dd); bio = 1; if (vt.hot && dd < 0.45) { col = [255, 150, 50]; glow = 1; } }
      else if (dd < 2.4) col = mix(col, [176, 64, 40], 0.45 * (1 - (dd - 1) / 1.4));   // red ring of fresh sulfur
    }
    out[0] = col[0]; out[1] = col[1]; out[2] = col[2]; out[3] = bio; out[4] = glow;
  }, 0.3);
}
function paintAthena(b) {                // bright ice crisscrossed with brown cracks (like Europa)
  const s = SEED + 1810;
  paintBody(b, (x, y, u, v, out) => {
    let col = mix([238, 232, 220], [214, 200, 180], fbm(x / 30, y / 30, s, 4));
    if (fbm(x / 22, y / 22, s + 1, 3) > 0.64) col = mix(col, [176, 140, 110], 0.55);   // jumbled "chaos" terrain
    const c1 = Math.abs(fbm(x / 25, y / 25, s + 2, 3) - 0.5) < 0.012, c2 = Math.abs(fbm(x / 12, y / 12, s + 3, 3) - 0.5) < 0.01;
    let bio = 0;
    if (c1 || c2) { col = mix(col, [146, 92, 62], c1 ? 0.85 : 0.6); bio = 1; }
    out[0] = col[0]; out[1] = col[1]; out[2] = col[2]; out[3] = bio;
  });
}
function paintHermes(b) {                // dark ancient crust peppered with bright craters (like Callisto)
  const S = b.size, c0 = S / 2, R = b.texR, s = SEED + 1820, rnd = mulberry32(s);
  const bright = new Float32Array(S * S);
  for (let k = 0; k < 320; k++) {
    const a = rnd() * Math.PI * 2, dist = Math.sqrt(rnd()) * R, cr = 1 + Math.pow(rnd(), 3) * 7;
    const cx = c0 + Math.cos(a) * dist, cy = c0 + Math.sin(a) * dist;
    for (let y = Math.max(0, (cy - cr * 2) | 0); y <= Math.min(S - 1, (cy + cr * 2) | 0); y++)
      for (let x = Math.max(0, (cx - cr * 2) | 0); x <= Math.min(S - 1, (cx + cr * 2) | 0); x++) {
        const dd = Math.hypot(x - cx, y - cy) / cr;
        if (dd < 2) bright[y * S + x] = Math.max(bright[y * S + x], dd < 1 ? 0.9 : (2 - dd) * 0.45);
      }
  }
  const bx = c0 + (rnd() - 0.5) * R, by = c0 + (rnd() - 0.5) * R, br = R * 0.25;   // a giant ringed impact basin
  paintBody(b, (x, y, u, v, out, i) => {
    let col = mix([74, 68, 62], [98, 90, 82], fbm(x / 20, y / 20, s, 4));
    const bd = Math.hypot(x - bx, y - by) / br;
    if (bd < 2.2) col = mix(col, [140, 132, 122], (0.5 + 0.5 * Math.cos(bd * Math.PI * 5)) * 0.35 * (1 - bd / 2.2));
    col = mix(col, [212, 206, 196], bright[i]);
    out[0] = col[0]; out[1] = col[1]; out[2] = col[2]; out[3] = bright[i] > 0.3 ? 1 : 0;
  });
}

// ---------- moons of Poseidon ----------
function paintTriton(b) {                // pinkish nitrogen ice, cantaloupe terrain, dark geyser streaks
  const s = SEED + 1830;
  paintBody(b, (x, y, u, v, out) => {
    let col = mix([222, 196, 186], [196, 166, 156], fbm(x / 24, y / 24, s, 4));
    let bio = 0;
    if (Math.abs(fbm(x / 7, y / 7, s + 1, 3) - 0.5) < 0.04) col = mix(col, [166, 138, 132], 0.6);   // cantaloupe ridges
    if (v > 0.35 + (fbm(x / 14, y / 14, s + 2, 2) - 0.5) * 0.3) {                              // bright polar cap
      col = mix(col, [240, 230, 224], 0.7); bio = 2;
      if (fbm(x / 3, y / 16, s + 3, 3) > 0.66) { col = mix(col, [96, 76, 74], 0.75); bio = 1; }    // geyser streaks
    }
    out[0] = col[0]; out[1] = col[1]; out[2] = col[2]; out[3] = bio;
  });
}
function paintAmphitrite(b) {            // blue-white ice plates over a frozen ocean
  const s = SEED + 1840;
  paintBody(b, (x, y, u, v, out) => {
    let col = mix([210, 228, 242], [180, 206, 228], fbm(x / 26, y / 26, s, 4));
    if (fbm(x / 40, y / 40, s + 1, 3) > 0.6) col = mix(col, [160, 194, 226], 0.5);                 // refrozen smooth areas
    let bio = 0;
    if (Math.abs(fbm(x / 14, y / 14, s + 2, 3) - 0.5) < 0.018) { col = [70, 112, 150]; bio = 1; }   // cracks between plates
    out[0] = col[0]; out[1] = col[1]; out[2] = col[2]; out[3] = bio;
  });
}

// ---------- the bodies themselves ----------
{
  const P = CFG.planets;
  makeBody({ id: 'aries', name: 'Aries', parent: 'sun', r: DISK.R * P.aries.size, tex: 2,
    orbit: SUN.dist * P.aries.orbit, period: kepler(P.aries.orbit), spin: P.aries.spin, seedOff: 21,
    halo: '232,120,80', dot: '#d0704a', label: '#ffb595', ring: '230,130,90', key: 'r', frame: 'rotating',
    biomes: ['Rust plains', 'Dark basalt', 'Polar ice', 'Canyon', 'Volcano', 'Cratered highlands'],
    blurb: 'the red planet', paint: paintAries });
  makeBody({ id: 'zeus', name: 'Zeus', parent: 'sun', r: DISK.R * P.zeus.size, tex: 12,
    orbit: SUN.dist * P.zeus.orbit, period: kepler(P.zeus.orbit), spin: P.zeus.spin, seedOff: 31,
    halo: '235,200,150', dot: '#d9b98c', label: '#f3d9b0', ring: '235,200,150', key: 'z', frame: 'translate',
    biomes: ['Cloud bands', 'Great Red Storm'], blurb: 'gas giant', paint: b => paintGasGiant(b, ZEUS_STYLE) });
  makeBody({ id: 'poseidon', name: 'Poseidon', parent: 'sun', r: DISK.R * P.poseidon.size, tex: 9,
    orbit: SUN.dist * P.poseidon.orbit, period: kepler(P.poseidon.orbit), spin: P.poseidon.spin, seedOff: 32,
    halo: '110,160,240', dot: '#4f86d6', label: '#a9c8ff', ring: '120,170,240', key: 'p', frame: 'translate',
    rings: { inner: 1.3, outer: 2.05, gaps: [[1.55, 1.6], [1.83, 1.87]] },
    biomes: ['Cloud bands', 'Dark Storm'], blurb: 'ringed gas giant', paint: b => paintGasGiant(b, POSEIDON_STYLE) });
  const Rz = BODY.zeus.r, Rp = BODY.poseidon.r;
  makeBody({ id: 'hephaestus', name: 'Hephaestus', parent: 'zeus', r: 140, tex: 1, orbit: Rz * 2.4, period: 70, spin: 'locked', seedOff: 41,
    halo: '240,210,110', dot: '#e0c25a', label: '#f5dd8a', ring: '240,210,120', frame: 'rotating',
    biomes: ['Sulfur plains', 'Volcanic vent'], blurb: 'volcanic moon of Zeus', paint: paintHephaestus });
  makeBody({ id: 'athena', name: 'Athena', parent: 'zeus', r: 120, tex: 1, orbit: Rz * 3.4, period: 120, spin: 'locked', seedOff: 42,
    halo: '230,225,215', dot: '#e4dccd', label: '#efe8dc', ring: '230,225,215', frame: 'rotating',
    biomes: ['Ice sheet', 'Cracked ridges'], blurb: 'icy moon of Zeus', paint: paintAthena });
  makeBody({ id: 'hermes', name: 'Hermes', parent: 'zeus', r: 190, tex: 1, orbit: Rz * 5, period: 200, spin: 'locked', seedOff: 43,
    halo: '200,195,190', dot: '#8d8680', label: '#d6d0c8', ring: '200,195,190', frame: 'rotating',
    biomes: ['Dark crust', 'Bright craters'], blurb: 'ancient cratered moon of Zeus', paint: paintHermes });
  makeBody({ id: 'amphitrite', name: 'Amphitrite', parent: 'poseidon', r: 90, tex: 1, orbit: Rp * 2.6, period: 80, spin: 'locked', seedOff: 51,
    halo: '200,225,245', dot: '#c8e0f0', label: '#d8ecfa', ring: '200,225,245', frame: 'rotating',
    biomes: ['Ice plates', 'Frozen cracks'], blurb: 'frozen-ocean moon of Poseidon', paint: paintAmphitrite });
  makeBody({ id: 'triton', name: 'Triton', parent: 'poseidon', r: 120, tex: 1, orbit: Rp * 3.8, period: -150, spin: 'locked', seedOff: 52,
    halo: '230,200,195', dot: '#dcbcb4', label: '#f0d6d0', ring: '230,200,195', frame: 'rotating',
    biomes: ['Nitrogen ice', 'Geyser streaks', 'Polar cap'], blurb: 'moon of Poseidon that orbits backwards', paint: paintTriton });
  // locking onto a gas giant zooms out to show its whole family of moons
  for (const gid of ['zeus', 'poseidon']) {
    const kids = Object.values(BODY).filter(m => m.parent === gid);
    const reach = Math.max(...kids.map(m => m.orbit + m.r)) * 1.1;
    BODY[gid].followZoom = () => Math.min(cw, ch - 200) / (2 * reach);
  }
}

// ======================================================================
// the seed world: a whole planet (and its moons) generated from the map seed.
// planetRecipe(seed) turns a number into a list of traits; the painters turn traits into a surface.
// Same seed -> same recipe -> same planet, every time.
// ======================================================================
function hsl(h, sat, l) {                                // hue 0-360, sat/l 0-1 -> [r, g, b]
  h = (((h % 360) + 360) % 360) / 360;
  const f = n => { const k = (n + h * 12) % 12, a = sat * Math.min(l, 1 - l); return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
  return [f(0), f(8), f(4)];
}
const rgbStr = c => `${c[0] | 0},${c[1] | 0},${c[2] | 0}`;
function hueName(h) {
  h = ((h % 360) + 360) % 360;
  return h < 20 ? 'crimson' : h < 45 ? 'amber' : h < 70 ? 'golden' : h < 100 ? 'olive' : h < 150 ? 'jade'
    : h < 190 ? 'teal' : h < 235 ? 'azure' : h < 275 ? 'indigo' : h < 320 ? 'violet' : 'rose';
}
const SYLLABLES = ['ka', 've', 'lor', 'zan', 'tor', 'mi', 'rah', 'eth', 'os', 'qua', 'dri', 'sel', 'nor', 'vy', 'tha', 'ix', 'um', 'pe', 'gor', 'lia', 'ser', 'an', 'kel', 'oth', 'yr', 'bel'];
function makeName(r) {
  let w = '';
  const n = 2 + (r() < 0.35 ? 1 : 0);
  for (let k = 0; k < n; k++) w += SYLLABLES[(r() * SYLLABLES.length) | 0];
  w += ['', '', 'on', 'ar', 'is', 'us', 'a', 'ia'][(r() * 8) | 0];
  return w[0].toUpperCase() + w.slice(1);
}
const LIQUIDS = {
  water:   { name: 'Ocean',       plural: 'oceans',      deep: [24, 60, 128], shallow: [52, 118, 176], glow: 0 },
  lava:    { name: 'Lava sea',    plural: 'lava seas',   deep: [170, 40, 12], shallow: [250, 130, 34], glow: 0.8 },
  methane: { name: 'Methane sea', plural: 'methane seas', deep: [52, 36, 26], shallow: [104, 74, 46],  glow: 0 },
  acid:    { name: 'Acid lake',   plural: 'acid lakes',  deep: [92, 122, 22], shallow: [170, 196, 52], glow: 0 },
};
const MINOR_TYPES = {
  icy:      'icy moon',
  volcanic: 'volcanic moon',
  hazy:     'hazy moon wrapped in thick smog',
  cratered: 'ancient cratered moon',
  frost:    'frosty moon with dark streaks',
};

// THE RULES: every trait below is rolled from the seed, in a fixed order.
function planetRecipe(seed) {
  // scramble the seed thoroughly first, so neighbouring seeds (1, 2, 3...) give unrelated planets
  const r = mulberry32(Math.floor(hash2(seed, 1234, 5678) * 4294967296) ^ Math.floor(hash2(seed, 91, 3) * 4294967296));
  for (let k = 0; k < 4; k++) r();
  const pick = a => a[(r() * a.length) | 0], range = (a, b) => a + r() * (b - a), chance = q => r() < q;
  const P = { seed, name: makeName(r), kind: chance(0.5) ? 'gas' : 'rocky' };
  if (P.kind === 'gas') {
    P.size = range(3, 7);                                       // x your world's radius
    P.hue = range(0, 360); P.sat = range(0.3, 0.7);
    P.bands = 8 + ((r() * 11) | 0); P.turb = range(0.5, 1.3);
    P.palette = Array.from({ length: 6 }, () => hsl(P.hue + range(-28, 28), P.sat * range(0.6, 1.1), range(0.3, 0.85)));
    P.storm = chance(0.7) ? { u: range(-0.5, 0.5), v: range(-0.5, 0.5), rx: range(0.1, 0.25), ry: range(0.06, 0.12),
      col: hsl(P.hue + range(-40, 40), P.sat, chance(0.5) ? 0.25 : 0.72) } : null;
    P.rings = chance(0.45) ? { inner: 1.3, outer: range(1.7, 2.3), gaps: [[range(1.48, 1.6), 0]] } : null;
    if (P.rings) P.rings.gaps[0][1] = P.rings.gaps[0][0] + 0.05;
    P.moons = 1 + ((r() * 4) | 0);
    P.summary = `gas giant: ${hueName(P.hue)} bands${P.storm ? ', a great storm' : ''}${P.rings ? ', rings' : ''}`;
  } else {
    P.size = range(0.35, 1.4);
    P.atmo = pick(['none', 'thin', 'thin', 'thick']);
    P.atmoHue = range(0, 360);
    P.liquid = pick(['none', 'water', 'water', 'lava', 'methane', 'acid']);
    P.liquidLevel = range(0.2, 0.65);                           // share of the surface under liquid
    P.groundHue = range(0, 360); P.groundSat = range(0.12, 0.5);
    P.rough = range(0.2, 1);                                    // how jagged the mountains are
    P.ice = P.liquid !== 'lava' && chance(0.5) ? range(0.08, 0.3) : 0;
    P.craters = P.atmo === 'none' ? 160 : P.atmo === 'thin' ? 50 : 8;   // air burns up meteors
    P.clouds = P.atmo === 'thick' ? range(0.35, 0.7) : 0;
    P.moons = (r() * 3) | 0;
    const bits = [P.atmo === 'none' ? 'no air' : `${P.atmo} ${hueName(P.atmoHue)} atmosphere`];
    if (P.liquid !== 'none') bits.push(LIQUIDS[P.liquid].plural);
    if (P.ice) bits.push('ice caps');
    if (P.rough > 0.7) bits.push('jagged mountains');
    P.summary = `rocky world: ${bits.join(', ')}`;
  }
  P.moonDefs = Array.from({ length: P.moons }, () => ({
    name: makeName(r), type: pick(Object.keys(MINOR_TYPES)), r: range(60, 160), hue: range(0, 360), retro: chance(0.15),
  }));
  return P;
}

// ---------- painters for generated bodies ----------
function gasStyle(P) {
  return { palette: P.palette, bands: P.bands, turb: P.turb,
    storm: P.storm || { u: 9, v: 9, rx: 0.01, ry: 0.01, col: [0, 0, 0] }, ovals: hsl(P.hue, P.sat * 0.3, 0.9) };
}

function paintRocky(b, P) {
  const S = b.size, c0 = S / 2, R = b.texR, s = P.seed + 3000, rnd = mulberry32(s);
  const sc = R * 0.35, hgt = new Float32Array(S * S), vals = [];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (Math.hypot(x + 0.5 - c0, y + 0.5 - c0) > R) continue;
    const wx = x + (fbm(x / sc, y / sc, s + 1, 3) - 0.5) * R * 0.25, wy = y + (fbm(x / sc, y / sc, s + 3, 3) - 0.5) * R * 0.25;
    let e = fbm(wx / sc, wy / sc, s, 5);
    const ridge = 1 - Math.abs(2 * fbm(x / (sc * 0.45), y / (sc * 0.45), s + 2, 4) - 1);
    e += ridge * ridge * 0.35 * P.rough;
    hgt[y * S + x] = e; vals.push(e);
  }
  vals.sort((a, b2) => a - b2);
  const sea = P.liquid !== 'none' ? vals[Math.floor(vals.length * P.liquidLevel)] : -1;
  const bottom = Math.max(sea, vals[0]), top = vals[vals.length - 1];
  for (let k = 0; k < P.craters; k++) {                 // craters, on dry land only
    const a = rnd() * Math.PI * 2, dist = Math.sqrt(rnd()) * R * 0.95;
    const cx = c0 + Math.cos(a) * dist, cy = c0 + Math.sin(a) * dist, cr = 1 + Math.pow(rnd(), 4) * R * 0.08, dep = 0.03 + 0.006 * cr;
    for (let y = Math.max(0, (cy - cr * 1.4) | 0); y <= Math.min(S - 1, (cy + cr * 1.4) | 0); y++)
      for (let x = Math.max(0, (cx - cr * 1.4) | 0); x <= Math.min(S - 1, (cx + cr * 1.4) | 0); x++) {
        const i = y * S + x;
        if (hgt[i] <= sea) continue;
        const dd = Math.hypot(x - cx, y - cy) / cr;
        if (dd < 1) hgt[i] -= dep * (1 - dd * dd);
        else if (dd < 1.35) hgt[i] += dep * 0.4 * (1 - Math.abs(dd - 1.1) / 0.25);
      }
  }
  const low = hsl(P.groundHue, P.groundSat, 0.38), high = hsl(P.groundHue + 20, P.groundSat * 0.7, 0.56), peak = hsl(P.groundHue, P.groundSat * 0.3, 0.82);
  const atmoCol = hsl(P.atmoHue, 0.45, 0.65), cloudCol = mix([242, 244, 248], atmoCol, 0.2);
  const L = LIQUIDS[P.liquid];
  paintBody(b, (x, y, u, v, out, i) => {
    const e = hgt[i], fine = fbm(x / 3, y / 3, s + 9, 2);
    let col, bio, glow = 0;
    if (e < sea) {
      const dep = clamp((sea - e) * 8, 0, 1);
      col = mix(L.shallow, L.deep, dep); bio = 0; glow = L.glow * (0.5 + dep * 0.5);
    } else {
      const t = clamp((e - bottom) / (top - bottom + 1e-6), 0, 1);
      col = t < 0.6 ? mix(low, high, t / 0.6) : mix(high, peak, (t - 0.6) / 0.4);
      bio = t < 0.35 ? 1 : t < 0.7 ? 2 : 3;
      const ha = (x > 1 && y > 1) ? hgt[i - 2 * S - 2] : e, hb = (x < S - 2 && y < S - 2) ? hgt[i + 2 * S + 2] : e;
      const shade = clamp(1 + (ha - hb) * 4, 0.6, 1.4);
      col = mix(col, [col[0] * 0.85, col[1] * 0.85, col[2] * 0.85], fine * 0.4);
      col = [col[0] * shade, col[1] * shade, col[2] * shade];
    }
    if (P.ice && Math.abs(v) > 1 - P.ice + (fbm(x / 10, y / 10, s + 5, 2) - 0.5) * 0.12) { col = mix(col, [240, 244, 248], 0.85); bio = 4; glow = 0; }
    if (P.clouds) {                                      // wispy cloud streaks (stretched sideways, like weather bands)
      const c = fbm(x / (R * 0.12) + fbm(x / sc, y / sc, s + 7, 2) * 3, y / (R * 0.05), s + 6, 4);
      const th = 1 - P.clouds * 0.8;
      if (c > th) col = mix(col, cloudCol, clamp((c - th) * 4, 0, 0.85));
    }
    if (P.atmo === 'thick') col = mix(col, atmoCol, 0.18);
    out[0] = col[0]; out[1] = col[1]; out[2] = col[2]; out[3] = bio; out[4] = glow;
  }, P.atmo === 'thick' ? 0.15 : 0.3);
  b.biomes = [L ? L.name : 'Basin', 'Lowlands', 'Highlands', P.rough > 0.6 ? 'Mountains' : 'Uplands', 'Ice cap'];
}

function paintMinor(b, M) {
  const S = b.size, c0 = S / 2, R = b.texR, s = M.seed, rnd = mulberry32(s);
  const put = (out, c, bio = 0, glow = 0) => { out[0] = c[0]; out[1] = c[1]; out[2] = c[2]; out[3] = bio; out[4] = glow; };
  if (M.type === 'icy') {                                // cracked ice (Europa-like)
    const a = hsl(M.hue, 0.15, 0.88), a2 = hsl(M.hue, 0.2, 0.74), crack = hsl(M.hue + 180, 0.35, 0.4);
    b.biomes = ['Ice sheet', 'Cracks'];
    paintBody(b, (x, y, u, v, out) => {
      const col = mix(a, a2, fbm(x / 26, y / 26, s, 4));
      const cr = Math.abs(fbm(x / 20, y / 20, s + 1, 3) - 0.5) < 0.013 || Math.abs(fbm(x / 10, y / 10, s + 2, 3) - 0.5) < 0.01;
      put(out, cr ? mix(col, crack, 0.75) : col, cr ? 1 : 0);
    });
  } else if (M.type === 'volcanic') {                    // sulfur and glowing vents (Io-like)
    const b1 = hsl(45 + (M.hue % 30) - 15, 0.6, 0.62), b2 = hsl(22 + (M.hue % 20), 0.6, 0.5), frost = hsl(50, 0.4, 0.88);
    const vents = Array.from({ length: 10 }, () => { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * R * 0.9; return { x: c0 + Math.cos(a) * d, y: c0 + Math.sin(a) * d, r: 2 + rnd() * 5, hot: rnd() < 0.45 }; });
    b.biomes = ['Sulfur plains', 'Volcanic vent'];
    paintBody(b, (x, y, u, v, out) => {
      const m = fbm(x / 18, y / 18, s, 4);
      let col = m > 0.55 ? mix(b1, frost, (m - 0.55) * 3) : mix(b2, b1, m / 0.55), bio = 0, glow = 0;
      for (const vt of vents) {
        const dd = Math.hypot(x - vt.x, y - vt.y) / vt.r;
        if (dd < 1) { col = mix([34, 26, 22], [70, 40, 30], dd); bio = 1; if (vt.hot && dd < 0.45) { col = [255, 150, 50]; glow = 1; } }
        else if (dd < 2.3) col = mix(col, [176, 64, 40], 0.4 * (1 - (dd - 1) / 1.3));
      }
      put(out, col, bio, glow);
    }, 0.3);
  } else if (M.type === 'hazy') {                        // a smooth ball of thick smog (Titan-like)
    const a = hsl(M.hue, 0.55, 0.5), a2 = hsl(M.hue + 15, 0.5, 0.62);
    b.biomes = ['Thick haze'];
    b.halo = rgbStr(hsl(M.hue, 0.6, 0.6)); b.haloA = 0.55; b.haloR = 1.35;
    paintBody(b, (x, y, u, v, out) => put(out, mix(a, a2, fbm(x / 40, y / 12, s, 3))), 0.05);
  } else if (M.type === 'cratered') {                    // dark, ancient, bright craters (Callisto-like)
    const dark = hsl(M.hue, 0.12, 0.28), dark2 = hsl(M.hue, 0.1, 0.36), light = hsl(M.hue, 0.1, 0.8);
    const bright = new Float32Array(S * S);
    for (let k = 0; k < 220; k++) {
      const a = rnd() * 6.283, d = Math.sqrt(rnd()) * R, cr = 1 + Math.pow(rnd(), 3) * 6, cx = c0 + Math.cos(a) * d, cy = c0 + Math.sin(a) * d;
      for (let y = Math.max(0, (cy - cr * 2) | 0); y <= Math.min(S - 1, (cy + cr * 2) | 0); y++)
        for (let x = Math.max(0, (cx - cr * 2) | 0); x <= Math.min(S - 1, (cx + cr * 2) | 0); x++) {
          const dd = Math.hypot(x - cx, y - cy) / cr;
          if (dd < 2) bright[y * S + x] = Math.max(bright[y * S + x], dd < 1 ? 0.85 : (2 - dd) * 0.42);
        }
    }
    b.biomes = ['Dark crust', 'Bright craters'];
    paintBody(b, (x, y, u, v, out, i) => put(out, mix(mix(dark, dark2, fbm(x / 20, y / 20, s, 4)), light, bright[i]), bright[i] > 0.3 ? 1 : 0));
  } else {                                               // frost: streaks and a polar cap (Triton-like)
    const a = hsl(M.hue, 0.3, 0.8), a2 = hsl(M.hue, 0.3, 0.66), streak = hsl(M.hue, 0.2, 0.3);
    b.biomes = ['Frost plains', 'Dark streaks', 'Polar cap'];
    paintBody(b, (x, y, u, v, out) => {
      let col = mix(a, a2, fbm(x / 24, y / 24, s, 4)), bio = 0;
      if (Math.abs(fbm(x / 7, y / 7, s + 1, 3) - 0.5) < 0.04) col = mix(col, a2, 0.7);
      if (v > 0.3 + (fbm(x / 14, y / 14, s + 2, 2) - 0.5) * 0.3) {
        col = mix(col, [240, 236, 232], 0.65); bio = 2;
        if (fbm(x / 3, y / 16, s + 3, 3) > 0.66) { col = mix(col, streak, 0.75); bio = 1; }
      }
      put(out, col, bio);
    });
  }
}

// ---------- build the seed world and its moons ----------
const SEED_PLANET = planetRecipe(SEED);
const GEN_MOON_IDS = [];
{
  const P = SEED_PLANET, orbit = CFG.planets.seedWorld.orbit, R = DISK.R * P.size;
  const look = P.kind === 'gas'
    ? { halo: rgbStr(P.palette[0]), dot: `rgb(${rgbStr(P.palette[1])})`, label: `rgb(${rgbStr(hsl(P.hue, 0.5, 0.82))})` }
    : { halo: rgbStr(P.atmo === 'none' ? [200, 200, 210] : hsl(P.atmoHue, 0.5, 0.7)),
        haloA: P.atmo === 'none' ? 0.12 : P.atmo === 'thin' ? 0.3 : 0.55, haloR: P.atmo === 'thick' ? 1.3 : 1.15,
        dot: `rgb(${rgbStr(hsl(P.groundHue, P.groundSat, 0.5))})`, label: `rgb(${rgbStr(hsl(P.groundHue, 0.5, 0.82))})` };
  const world = makeBody({ id: 'seedworld', name: P.name, parent: 'sun', r: R, tex: Math.max(1, Math.ceil(R / 230)),
    orbit: SUN.dist * orbit, period: kepler(orbit), spin: P.kind === 'gas' ? 45 : 100, seedOff: 61,
    key: 'g', frame: P.kind === 'gas' ? 'translate' : 'rotating', rings: P.rings || undefined, ...look,
    ring: look.halo, recipe: P, blurb: `${P.summary} · generated from seed ${SEED}`,
    biomes: P.kind === 'gas' ? ['Cloud bands', 'Great storm'] : [],
    paint: b => (P.kind === 'gas' ? paintGasGiant(b, gasStyle(P)) : paintRocky(b, P)) });
  const first = P.kind === 'gas' ? Math.max(2.3, (P.rings ? P.rings.outer : 0) + 0.5) : 3;
  P.moonDefs.forEach((M, k) => {
    const id = 'seedmoon' + k;
    makeBody({ id, name: M.name, parent: 'seedworld', r: M.r, tex: 1,
      orbit: R * (first + k * (P.kind === 'gas' ? 1.1 : 1.8)) + M.r * 2, period: (60 + k * 55) * (M.retro ? -1 : 1), spin: 'locked',
      seedOff: 70 + k, frame: 'rotating', halo: rgbStr(hsl(M.hue, 0.25, 0.8)), dot: `rgb(${rgbStr(hsl(M.hue, 0.25, 0.7))})`,
      label: `rgb(${rgbStr(hsl(M.hue, 0.35, 0.86))})`, ring: rgbStr(hsl(M.hue, 0.25, 0.8)),
      blurb: `${MINOR_TYPES[M.type]} of ${P.name}${M.retro ? ', orbits backwards' : ''}`, biomes: [],
      paint: b => paintMinor(b, { ...M, seed: P.seed + 4000 + k * 97 }) });
    GEN_MOON_IDS.push(id);
  });
  if (GEN_MOON_IDS.length) {
    const reach = Math.max(...GEN_MOON_IDS.map(id => BODY[id].orbit + BODY[id].r)) * 1.1;
    world.followZoom = () => Math.min(cw, ch - 200) / (2 * reach);
  }
}
const DRAW_ORDER = ['aries', 'zeus', 'hephaestus', 'athena', 'hermes', 'poseidon', 'amphitrite', 'triton', 'seedworld', ...GEN_MOON_IDS];

function drawBodyGeneric(b, z) {
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  const [x, y, spin] = genericPos(b);
  const [sx, sy] = toScreen(x, y), rr = b.r * z;
  const isMoon = b.parent !== 'sun';
  const orbitPx = b.orbit * z;
  if (isMoon && orbitPx < 12) return;                   // too close to its planet to tell apart from here
  // orbit ring around the parent
  if (orbitPx > 14 && orbitPx < 60000 && (isMoon || z < 0.01)) {
    const [px, py] = isMoon ? genericPos(BODY[b.parent]) : sunPos();
    const [cx, cy] = toScreen(px, py);
    ctx.setLineDash([3, 10]); ctx.lineWidth = 1.5; ctx.strokeStyle = `rgba(${b.ring},0.2)`;
    ctx.beginPath(); ctx.arc(cx, cy, orbitPx, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  }
  const extent = Math.max(rr * (b.rings ? b.rings.outer + 0.05 : 1.2), 20);
  if (sx + extent < 0 || sy + extent < 0 || sx - extent > cw || sy - extent > ch) return;
  const showLabel = !isMoon || orbitPx > 40;
  // rings (seen from above, so they're full circles around the planet), with the planet's shadow across them
  if (b.rings && rr >= 2) {
    for (const [a1, a2, al, tint] of b.ringlets) {
      ctx.beginPath(); ctx.arc(sx, sy, rr * a2, 0, Math.PI * 2); ctx.arc(sx, sy, rr * a1, 0, Math.PI * 2, true);
      ctx.fillStyle = `rgba(${tint | 0},${(tint + 18) | 0},${(tint + 34) | 0},${al})`; ctx.fill();
    }
    const [ssx0, ssy0] = toScreen(...sunPos().slice(0, 2));
    const away = Math.atan2(sy - ssy0, sx - ssx0);
    ctx.save();
    ctx.beginPath(); ctx.arc(sx, sy, rr * b.rings.outer, 0, Math.PI * 2); ctx.arc(sx, sy, rr * 0.98, 0, Math.PI * 2, true); ctx.clip();
    ctx.translate(sx, sy); ctx.rotate(away);
    ctx.fillStyle = 'rgba(2,4,14,0.72)'; ctx.fillRect(0, -rr, rr * (b.rings.outer + 0.1), rr * 2);
    ctx.restore();
  }
  // atmosphere / glow halo
  const haloR = Math.max(rr * (b.haloR || 1.15), 16);
  const gl = ctx.createRadialGradient(sx, sy, Math.max(rr * 0.95, 1), sx, sy, haloR);
  gl.addColorStop(0, `rgba(${b.halo},${b.haloA ?? 0.32})`); gl.addColorStop(1, `rgba(${b.halo},0)`);
  ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(sx, sy, haloR, 0, Math.PI * 2); ctx.fill();
  if (rr < 4) {
    ctx.fillStyle = b.dot; ctx.beginPath(); ctx.arc(sx, sy, Math.max(rr, 3.2), 0, Math.PI * 2); ctx.fill();
    if (showLabel) pill(sx, sy + 20, b.name, { fg: b.label, size: 12 });
    return;
  }
  const scale = b.tex * z, half = b.size / 2 * scale;
  ctx.save();
  ctx.translate(sx, sy); ctx.rotate(spin + cam.rot);
  ctx.imageSmoothingEnabled = scale < 1.5;
  ctx.drawImage(b.canvas, -half, -half, half * 2, half * 2);
  ctx.restore();
  // sunlight from the real sun: day side and night side
  const [ssx, ssy] = toScreen(...sunPos().slice(0, 2));
  let ldx = ssx - sx, ldy = ssy - sy;
  const ll = Math.hypot(ldx, ldy) || 1; ldx /= ll; ldy /= ll;
  ctx.save();
  ctx.beginPath(); ctx.arc(sx, sy, rr, 0, Math.PI * 2); ctx.clip();
  const lg = ctx.createLinearGradient(sx + ldx * rr, sy + ldy * rr, sx - ldx * rr * 1.4, sy - ldy * rr * 1.4);
  lg.addColorStop(0, 'rgba(0,0,12,0)'); lg.addColorStop(0.45, 'rgba(0,0,12,0.14)'); lg.addColorStop(0.75, 'rgba(0,0,12,0.55)'); lg.addColorStop(1, 'rgba(0,0,12,0.85)');
  ctx.fillStyle = lg; ctx.fillRect(sx - rr, sy - rr, rr * 2, rr * 2);
  ctx.restore();
  if (b.glow) {                                          // hot spots keep glowing on the night side
    ctx.save();
    ctx.translate(sx, sy); ctx.rotate(spin + cam.rot);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.85;
    ctx.imageSmoothingEnabled = scale < 1.5;
    ctx.drawImage(b.glow, -half, -half, half * 2, half * 2);
    ctx.restore();
  }
  ctx.imageSmoothingEnabled = true;
  if (showLabel && rr < 160) pill(sx, sy + rr * (b.rings ? b.rings.outer : 1) + 22, b.name, { fg: b.label, size: 12 });
}
function drawOuterBodies(z) { for (const id of DRAW_ORDER) drawBodyGeneric(BODY[id], z); }

// ======================================================================
// everything you can lock onto, in hit-test order (small moons first, the sun last)
// ======================================================================
const LOCKABLE = [
  { id: 'moon', name: 'the Moon', short: 'Moon', key: 'l', frame: 'rotating', r: () => MOON.r, pos: moonPos,
    visible: z => MOON.orbitR * z >= 12,
    info: (wx, wy) => { const mb = moonBiomeAt(wx, wy); return `The Moon${mb ? ' · ' + mb : ''} · orbits your world every ${Math.round(MOON.period / 60)} min`; } },
  ...['hephaestus', 'athena', 'hermes', 'amphitrite', 'triton', ...GEN_MOON_IDS, 'aries', 'zeus', 'poseidon', 'seedworld'].map(id => {
    const b = BODY[id];
    return { id, name: b.name, short: b.name, key: b.key, frame: b.frame, r: () => b.r, pos: () => genericPos(b), zoom: b.followZoom,
      visible: z => b.parent === 'sun' || b.orbit * z >= 12,
      info: (wx, wy) => { const bio = genericBiomeAt(b, wx, wy); return `${b.name}${bio ? ' · ' + bio : ''} · ${b.blurb}`; } };
  }),
  { id: 'vulcan', name: 'Vulcan', short: 'Vulcan', key: 'v', frame: 'rotating', r: () => VULCAN.r, pos: vulcanPos,
    info: (wx, wy) => { const vb = vulcanBiomeAt(wx, wy); return `Vulcan${vb ? ' · ' + vb : ''} · lava world, circles the Sun every ${(VULCAN.year / 60).toFixed(1)} min`; } },
  { id: 'sun', name: 'the Sun', short: 'Sun', key: 'u', frame: 'translate', r: () => SUN.r, pos: sunPos,
    zoom: () => Math.min(cw, ch - 200) / (2 * (SUN.dist + DISK.R * 6)) * 0.95,
    info: () => `The Sun · your world circles it every ${Math.round(SUN.year / 60)} min` },
];
const LOCK = Object.fromEntries(LOCKABLE.map(e => [e.id, e]));

function bodyUnder(wx, wy) {
  for (const e of LOCKABLE) {
    if (e.visible && !e.visible(cam.zoom)) continue;
    const [x, y] = e.pos();
    if (Math.hypot(wx - x, wy - y) < Math.max(e.r(), 24 / cam.zoom)) return e;
  }
  return null;
}

// hovering any body (or your world from far out): gold ring + hint, so you know a click will lock on
function drawLockHover(z) {
  const toScreen = toScreenRaw;   // (out in space: plain world coordinates)
  if (!mouse.in || mouse.dragged || game.tool) return;
  const [wx, wy] = toWorld(mouse.x, mouse.y);
  const e = bodyUnder(wx, wy);
  let tx, ty, br;
  if (e) { if (cam.follow === e.id) return; [tx, ty] = e.pos(); br = e.r(); }
  else if (worldLockable() && overWorld(wx, wy)) { tx = DISK.cx; ty = DISK.cy; br = DISK.R; }
  else return;
  const [sx, sy] = toScreen(tx, ty);
  const r = Math.max(br * z, 10) + 7;
  dashRing(sx, sy, r, '#f2c14e', { march: 6 });
  pill(sx, sy - r - 20, 'Click to lock on', { fg: '#f2c14e', border: '#f2c14e', size: 12 });
  canvas.style.cursor = 'pointer';
}

// A port faces the real sea: a wooden pier from its tile out over the water, a boat moored at the end (bobbing),
// and the harbour house mirrored so its crane reaches toward the water.
const portPiers = new WeakMap();                   // per port: { vx, vy, len } in tiles (the sea never changes)
function portPier(b) {
  let P = portPiers.get(b);
  if (P) return P;
  const S = nukeSeaOf(b), x = b.i % W + 0.5, y = ((b.i / W) | 0) + 0.5;
  let len = 1.4;
  for (let d = 0.5; d <= 4; d += 0.25) {           // walk out until the pier is over water, then a little further
    const tx = Math.floor(x + S.vx * d), ty = Math.floor(y + S.vy * d);
    if (inb(tx, ty) && biome[idx(tx, ty)] === OCEAN) { len = Math.min(3, d + 0.9); break; }
  }
  P = { vx: S.vx, vy: S.vy, len };
  portPiers.set(b, P);
  return P;
}
function drawPort(b, z, k) {
  const P = portPier(b), x = b.i % W + 0.5, y = ((b.i / W) | 0) + 0.5;
  const [sx, sy] = toScreen(x, y), [ex, ey] = toScreen(x + P.vx * P.len, y + P.vy * P.len);
  const L = Math.hypot(ex - sx, ey - sy) || 1, dx = (ex - sx) / L, dy = (ey - sy) / L, u = z * k;
  // the pier: planks across a wooden deck, posts down its sides, a dark rim
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.atan2(dy, dx));
  const w = u * 0.36, R = (x0, y0, ww, hh, c) => { ctx.fillStyle = c; ctx.fillRect(x0, y0, ww, hh); };
  R(0, -w / 2 - 1, L + 1, w + 2, '#2a1f1a');
  R(0, -w / 2, L, w, '#a67c52'); R(0, -w / 2, L, w * 0.2, '#c99a6a'); R(0, w / 2 - w * 0.18, L, w * 0.18, '#6b4a2b');
  const gap = Math.max(3, u * 0.16);
  for (let t = u * 0.45; t < L - 1; t += gap) R(t, -w / 2, Math.max(1, u * 0.025), w, '#7d5a3a');
  for (let t = u * 0.6; t < L; t += u * 0.55) { R(t - u * 0.05, -w / 2 - u * 0.07, u * 0.1, u * 0.07, '#4e3a2b'); R(t - u * 0.05, w / 2, u * 0.1, u * 0.07, '#4e3a2b'); }
  ctx.restore();
  // a boat tied up beside the pier's end, rocking on the swell
  const side = dx < 0 ? -1 : 1, px = -dy * side, py = dx * side;   // the pier's side away from the viewer's left
  const bob = Math.sin(game.time * 1.8 + b.i % 7) * u * 0.04;
  const bx = ex - dx * u * 0.35 + px * u * 0.5, by = ey - dy * u * 0.35 + py * u * 0.5 + bob;
  if (!drawAngled('boat', bx, by, u * 0.95, Math.atan2(dy, dx))) drawTurnedSprite('boat', bx, by, u * 0.95, 0, dx < -0.2);
  // the harbour house, a little inland, its crane toward the sea
  drawTurnedSprite('portHouse', sx - dx * u * 0.18, sy - dy * u * 0.18 - u * 0.1, u * 1.3, 0, dx < -0.2);
}
// A station sits on its real rail line: the track runs through its tile along the way its rail leaves (ending in
// a buffer stop behind it), the hall stands beside the track, and a truck waits by the hall, ready to launch.
// A station with no rail yet gets a short stretch of track, buffers at both ends.
// where a station's track runs and its hall stands on screen (shared by drawing and clicking: the hall is what you click)
function stationGeom(b, z, k) {
  const x = b.i % W + 0.5, y = ((b.i / W) | 0) + 0.5, L = game.links.find(q => q.kind === 'rail' && (q.a === b.i || q.b === b.i));
  let vx = 1, vy = 0;
  if (L) {
    const n = L.path.length - 1, t = L.path[L.a === b.i ? Math.min(1, n) : Math.max(0, n - 1)], [tx, ty] = tileCenter(t);
    const d = Math.hypot(tx - x, ty - y);
    if (d > 0.01) { vx = (tx - x) / d; vy = (ty - y) / d; }
  }
  const [sx, sy] = toScreen(x, y), [ax, ay] = toScreen(x + vx, y + vy);
  const D = Math.hypot(ax - sx, ay - sy) || 1, dx = (ax - sx) / D, dy = (ay - sy) / D, u = z * k, nx = -dy, ny = dx;
  const side = ny < 0 || (Math.abs(ny) < 0.2 && nx < 0) ? 1 : -1, px = nx * side, py = ny * side;
  const off = u * (0.55 + 0.4 * Math.abs(px));     // the hall is wider than it is tall: further out beside an upright track
  return { L, sx, sy, dx, dy, nx, ny, u, px, hx: sx + px * off - dx * u * 0.15, hy: sy + py * off - dy * u * 0.15 };
}
// is screen point (x, y) on a station's hall as drawn?
function onStationHall(b, z, x, y) {
  const g = stationGeom(b, z, popScale(b));
  return Math.abs(x - g.hx) < g.u * 0.62 && Math.abs(y - (g.hy - g.u * 0.2)) < g.u * 0.55;
}
function drawRailStation(b, z, k) {
  const { L, sx, sy, dx, dy, nx, ny, u, px, hx, hy } = stationGeom(b, z, k), moon = onMoon(b.i);
  // the track: sleepers, then two rails, the way strokeRoute draws a rail line, so it runs on into the line
  const back = u * 0.9, front = L ? u * 0.5 : u * 0.9;
  const seg = () => { ctx.beginPath(); ctx.moveTo(sx - dx * back, sy - dy * back); ctx.lineTo(sx + dx * front, sy + dy * front); };
  ctx.lineCap = 'butt';
  seg(); ctx.setLineDash([Math.max(1.5, z * 0.13), Math.max(3, z * 0.3)]);
  ctx.lineWidth = Math.max(4, z * 0.6); ctx.strokeStyle = moon ? MOON_SLEEPER : '#6b4f3a'; ctx.stroke(); ctx.setLineDash([]);
  for (const o of [-0.13, 0.13]) {
    ctx.beginPath(); ctx.moveTo(sx - dx * back + nx * o * u, sy - dy * back + ny * o * u); ctx.lineTo(sx + dx * front + nx * o * u, sy + dy * front + ny * o * u);
    ctx.lineWidth = Math.max(1, z * 0.06); ctx.strokeStyle = '#59616a'; ctx.stroke();
  }
  const buffer = (px, py) => {                      // a buffer stop: a red beam across the end of the track
    ctx.beginPath(); ctx.moveTo(px - nx * u * 0.24, py - ny * u * 0.24); ctx.lineTo(px + nx * u * 0.24, py + ny * u * 0.24);
    ctx.lineWidth = Math.max(2, u * 0.12); ctx.strokeStyle = '#2a1f1a'; ctx.stroke();
    ctx.lineWidth = Math.max(1, u * 0.07); ctx.strokeStyle = '#c9553a'; ctx.stroke();
  };
  buffer(sx - dx * back, sy - dy * back);
  if (!L) buffer(sx + dx * front, sy + dy * front);
  // the hall beside the track, on the side away from the viewer (up the screen), and a truck parked by it
  // the truck stands beside the hall: toward the track's buffer end, or (by an upright track) on the hall's far side
  const tdir = Math.abs(dx) > 0.35 ? -Math.sign(dx) : Math.sign(px) || 1;
  const tx = hx + tdir * u * 0.95, ty = hy + u * 0.12;
  const veh = moon && ANG.crawler ? 'crawler' : 'truck';         // (on the Moon a crawler waits there)
  const truck = () => drawAngled(veh, tx, ty, u * 0.7, tdir < 0 ? Math.PI : 0) || drawTurnedSprite('truck', tx, ty, u * 0.7, 0, tdir < 0);
  if (ty < hy) truck();
  drawTurnedSprite(moon && RAS.moonStationHouse ? 'moonStationHouse' : 'stationHouse', hx, hy - u * 0.2, u * 1.3);
  if (ty >= hy) truck();
}
function drawSprite(name, wx, wy, sizePx, alpha = 1) {
  const ras = RAS[name];
  if (!ras) return;
  const img = sizePx * dpr <= 44 ? ras[1] : ras[0];
  const [sx, sy] = toScreen(wx, wy), r = sizePx / 2 + 40;
  if (sx < -r || sy < -r || sx > cw + r || sy > ch + r) return;   // (off screen)
  if (alpha !== 1) ctx.globalAlpha = alpha;
  const smooth = ctx.imageSmoothingEnabled;
  if (PIXEL_ART.has(name)) ctx.imageSmoothingEnabled = sizePx * dpr < img.width;   // pixel art: hard edges when enlarged
  ctx.drawImage(img, sx - sizePx / 2, sy - sizePx / 2, sizePx, sizePx);
  ctx.imageSmoothingEnabled = smooth;
  if (alpha !== 1) ctx.globalAlpha = 1;
}

function tracePath(path) {
  ctx.beginPath();
  path.forEach((t, k) => {
    const [sx, sy] = toScreen(...tileCenter(t));
    if (k === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
  });
}

// A rail line's path never changes in place: work out once its box and its bends (the corners; straight runs
// between them draw the same), then draw it only if the box is on screen.
const railGeometry = new WeakMap();
function drawRail(path, z, ranges) {
  let r = railGeometry.get(path);
  if (!r) {
    r = { x0: W, y0: H, x1: 0, y1: 0, bends: [] };
    for (let k = 0; k < path.length; k++) {
      const t = path[k], x = t % W, y = (t / W) | 0;
      r.x0 = Math.min(r.x0, x); r.x1 = Math.max(r.x1, x); r.y0 = Math.min(r.y0, y); r.y1 = Math.max(r.y1, y);
      if (!k || k === path.length - 1 || t - path[k - 1] !== path[k + 1] - t) r.bends.push(t);
    }
    railGeometry.set(path, r);
  }
  if (inView(r, ranges, Math.max(2, 2 / z))) strokeRoute(r.bends, 'rail', z);
}
const MOON_SLEEPER = '#77736c';                   // no wood on the Moon: sleepers of grey regolith concrete
function strokeRoute(path, kind, z, ghost = false) {
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (ghost) {
    tracePath(path);
    ctx.setLineDash([6, 6]); ctx.lineWidth = 3; ctx.strokeStyle = '#7bd389'; ctx.stroke(); ctx.setLineDash([]);
  } else if (kind === 'rail') {
    if (z >= PIXEL_BORDER_BELOW) {
      tracePath(path);   // sleepers
      ctx.lineCap = 'butt';
      ctx.setLineDash([Math.max(1.5, z * 0.13), Math.max(3, z * 0.3)]);
      ctx.lineWidth = Math.max(4, z * 0.6); ctx.strokeStyle = path.length && onMoon(path[0]) ? MOON_SLEEPER : '#6b4f3a'; ctx.stroke();
      ctx.setLineDash([]);
      tracePath(path);   // rail
      ctx.lineWidth = Math.max(1.5, z * 0.16); ctx.strokeStyle = '#59616a'; ctx.stroke();
    } else {
      tracePath(path);
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#3d2e24'; ctx.stroke();
    }
  } else {
    tracePath(path);
    ctx.setLineDash([5, 7]); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.lineJoin = 'miter'; ctx.lineCap = 'butt';
}

// a stone bridge from shore to shore: piers, a shadow on the water, the deck with its joints. Rail runs on top.
function drawBridge(s, b, z, ghost = null) {
  const [ax, ay] = toScreen(...tileCenter(s)), [bx, by] = toScreen(...tileCenter(b)), pad = z + 3;
  if (Math.max(ax, bx) < -pad || Math.min(ax, bx) > cw + pad || Math.max(ay, by) < -pad || Math.min(ay, by) > ch + pad) return;   // (off screen)
  const seg = (ox = 0, oy = 0) => { ctx.beginPath(); ctx.moveTo(ax + ox, ay + oy); ctx.lineTo(bx + ox, by + oy); };
  ctx.lineCap = 'butt';
  if (ghost) {
    seg(); ctx.setLineDash([6, 6]); ctx.lineWidth = Math.max(3, z * 0.8); ctx.strokeStyle = ghost; ctx.stroke(); ctx.setLineDash([]);
    return;
  }
  if (z < PIXEL_BORDER_BELOW) {                    // map view: a plain stone line
    seg(); ctx.lineWidth = Math.max(1.5, z * 0.9); ctx.strokeStyle = '#8b8376'; ctx.stroke();
    return;
  }
  const w = z * 0.8, len = Math.hypot(bx - ax, by - ay) / z;
  seg(z * 0.18, z * 0.3); ctx.lineWidth = w; ctx.strokeStyle = 'rgba(10,30,50,0.3)'; ctx.stroke();   // shadow
  ctx.fillStyle = '#4f4a44';
  for (let k = 1, n = Math.max(1, Math.round(len / 3)); k < n; k++) {   // piers every ~3 tiles
    const t = k / n, px = ax + (bx - ax) * t, py = ay + (by - ay) * t;
    ctx.beginPath(); ctx.arc(px, py, w * 0.62, 0, Math.PI * 2); ctx.fill();
  }
  seg(); ctx.lineWidth = w + Math.max(2, z * 0.14); ctx.strokeStyle = '#4f4a44'; ctx.stroke();      // edges
  seg(); ctx.lineWidth = w; ctx.strokeStyle = '#b3aa9b'; ctx.stroke();                                // deck
  seg(); ctx.setLineDash([Math.max(1, z * 0.06), Math.max(2, z * 0.42)]);                             // joints between the stones
  ctx.lineWidth = w * 0.9; ctx.strokeStyle = '#958c7e'; ctx.stroke(); ctx.setLineDash([]);
}
function drawBridges(z) { for (const br of game.bridges) drawBridge(br.s, br.b, z); }

// ---------- supply shuttles: rockets flying themselves between two linked pads ----------
// The route is a curve out over the worlds from one pad to the other (a pad on the Moon is where the Moon is now);
// the shuttle burns hard leaving, coasts, then turns round and burns to land.
const padWorld = i => { const [x, y] = tileCenter(i); return onMoon(i) ? moonToWorld(x, y) : [x, y]; };
function shuttleAt(L) {
  const t = clamp(L.t + linkSpeed(L) * L.dir * lead, 0, 1), p = L.dir > 0 ? t : 1 - t;   // how far along from where it left
  const [ax, ay] = padWorld(L.dir > 0 ? L.a : L.b), [bx, by] = padWorld(L.dir > 0 ? L.b : L.a);
  const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 1, mx = (ax + bx) / 2, my = (ay + by) / 2;
  let nx = -dy / d, ny = dx / d;
  if (nx * (mx - DISK.cx) + ny * (my - DISK.cy) < 0) { nx = -nx; ny = -ny; }   // bulging away from your world's middle
  const cx = mx + nx * d * 0.3, cy = my + ny * d * 0.3, e = p * p * (3 - 2 * p), u = 1 - e;
  const x = u * u * ax + 2 * u * e * cx + e * e * bx, y = u * u * ay + 2 * u * e * cy + e * e * by;
  const tx = 2 * u * (cx - ax) + 2 * e * (bx - cx), ty = 2 * u * (cy - ay) + 2 * e * (by - cy);
  return { x, y, ang: Math.atan2(ty, tx), p, ax, ay, bx, by, cx, cy, from: L.dir > 0 ? L.a : L.b };
}
function drawShuttle(L, z) {
  const q = shuttleAt(L), [sx, sy] = toScreenRaw(q.x, q.y), size = rocketSize(z) * 0.8;
  ctx.beginPath();                                 // the route: a faint dashed curve
  for (let k = 0; k <= 24; k++) {
    const e = k / 24, u = 1 - e, [px, py] = toScreenRaw(u * u * q.ax + 2 * u * e * q.cx + e * e * q.bx, u * u * q.ay + 2 * u * e * q.cy + e * e * q.by);
    k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.setLineDash([4, 7]); ctx.strokeStyle = 'rgba(200,230,255,0.22)'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.setLineDash([]);
  if (sx < -size * 3 || sy < -size * 3 || sx > cw + size * 3 || sy > ch + size * 3) return;
  const leaving = q.p < 0.18, landing = q.p > 0.82, homeAir = !onMoon(q.from);
  if (leaving && homeAir && q.p < 0.08 && RFX.dt && !shuttleGrounded(L)) {   // lifting off at home: smoke out of the pad
    const sc = size / (4 * z), [gx, gy] = tileCenter(q.from);
    for (let k = 0; k < 2; k++) if (Math.random() < RFX.dt * 30) {
      const side = Math.random() < 0.5 ? -1 : 1;
      puff(gx + side * frnd(0.4, 1.2) * sc, gy + 1.1 * sc, side * frnd(8, 18) * sc, frnd(-2, 1) * sc, frnd(3, 6), 0.6 * sc, frnd(2.5, 4) * sc, frnd(215, 245), 0.6, { hot: 0.12, drag: 1.1 });
    }
  }
  ctx.save(); ctx.translate(sx, sy); ctx.rotate((landing ? q.ang + Math.PI : q.ang) + Math.PI / 2 + (cam.rot || 0));
  if (leaving || landing) drawFlame(size, 0.85, leaving && homeAir && q.p < 0.06 ? 1 - q.p / 0.06 : 0);
  drawRocketImg(size);
  ctx.restore();
  if (L.cargo && z >= 1.5) pill(sx, sy - size * 0.65, cargoLabel(L.cargo), { size: 10, fg: '#f2c14e', dot: '#a67c52' });
}
function vehiclePos(L) {
  if (L.kind === 'rocket') { const q = shuttleAt(L); return [q.x, q.y, q.ang]; }
  // between sim steps, carry it on along the route at its own speed (lead is 0 outside drawing)
  const t = clamp(L.t + linkSpeed(L) * L.dir * lead, 0, L.path.length - 1);
  const k = Math.min(Math.floor(t), L.path.length - 2), f = t - k;
  const [ax, ay] = tileCenter(L.path[k]), [bx, by] = tileCenter(L.path[k + 1]);
  return [lerp(ax, bx, f), lerp(ay, by, f), Math.atan2(by - ay, bx - ax)];
}

// a sprite at a screen point, turned to `ang` (sprites face right) or mirrored left-right
function drawTurnedSprite(name, sx, sy, size, ang = 0, mirror = false) {
  const ras = RAS[name];
  if (!ras) return;
  const img = size * dpr <= 44 ? ras[1] : ras[0], smooth = ctx.imageSmoothingEnabled;
  if (PIXEL_ART.has(name)) ctx.imageSmoothingEnabled = size * dpr < img.width;
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(ang); if (mirror) ctx.scale(-1, 1);
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.restore();
  ctx.imageSmoothingEnabled = smooth;
}
// Defences whose top turns to face what they shoot at. The base stays put; the top (drawn pointing right) turns
// towards b.aim, which is set each time it fires, at `turn` radians a second, and kicks back `kick` of its size
// on a shot (a turret rattles for as long as it keeps firing). rest = where a new one points, as its icon shows.
const DEFENCE_TOPS = {
  turret: { base: 'turretBase', top: 'turretGun', rest: -Math.PI / 6, turn: 6, kick: 0.05, burst: true },
  mortar: { base: 'mortarBase', top: 'mortarTube', rest: -0.91, turn: 9, kick: 0.12 },
  airdef: { base: 'airdefBase', top: 'airdefTop', rest: -0.61, turn: 12, kick: 0.08 },
};
// the top's angle in the world, turned a little further towards its target since the last frame
// (picture-only state: it isn't saved, so a loaded game starts every top at rest)
function defenceAngle(b) {
  const P = DEFENCE_TOPS[b.type], t = game.time;
  if (b.topA == null) { b.topA = P.rest; b.topT = t; }
  const dt = clamp(t - b.topT, 0, 0.25);
  b.topT = t;
  if (b.aim) {
    const [cx, cy] = tileCenter(b.i), dx = b.aim[0] - cx, dy = b.aim[1] - cy;
    if (dx * dx + dy * dy > 0.01) {
      const want = Math.atan2(dy, dx), d = Math.atan2(Math.sin(want - b.topA), Math.cos(want - b.topA));
      b.topA += clamp(d, -P.turn * dt, P.turn * dt);
    }
  }
  return b.topA;
}
// a Fortress turret's look: the turret's own pictures washed in glowing green (made once from whichever
// picture is loaded, the PNG or the drawing, and made again if that picture changes)
const glowCache = {};
function glowOf(name) {
  const src = RAS[name];
  if (!src) return name;
  const key = name + '@glow', g = glowCache[name];
  if (!g || g.src !== src) {
    glowCache[name] = { src };
    RAS[key] = src.map(c => {
      const d = document.createElement('canvas'); d.width = c.width; d.height = c.height;
      const x = d.getContext('2d');
      x.drawImage(c, 0, 0);
      x.globalCompositeOperation = 'color'; x.fillStyle = '#2bff6e'; x.fillRect(0, 0, d.width, d.height);       // green, keeping its shading
      x.globalCompositeOperation = 'lighter'; x.fillStyle = 'rgba(30,110,50,0.55)'; x.fillRect(0, 0, d.width, d.height);   // and lit from within
      x.globalCompositeOperation = 'destination-in'; x.drawImage(c, 0, 0);                                        // only where the picture is
      return d;
    });
    if (PIXEL_ART.has(name)) PIXEL_ART.add(key);
  }
  return key;
}
function drawDefence(b, z) {
  const P = DEFENCE_TOPS[b.type], [x, y] = tileCenter(b.i), size = z * 1.25, a = defenceAngle(b) + cam.rot;
  const fort = b.type === 'turret' && (b.lvl || 0) >= 2;
  if (fort) {                                      // a soft green glow under it that breathes, and flares while it fires
    const [gx, gy] = toScreen(x, y), hot = b.fire != null && game.time - b.fire < 0.6;
    const pulse = 0.55 + 0.45 * Math.sin(performance.now() / 320), R = size * (hot ? 1.05 : 0.85);
    const grd = ctx.createRadialGradient(gx, gy, size * 0.1, gx, gy, R);
    grd.addColorStop(0, `rgba(90,255,150,${(hot ? 0.75 : 0.45) * pulse})`); grd.addColorStop(1, 'rgba(90,255,150,0)');
    ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(gx, gy, R, 0, Math.PI * 2); ctx.fill();
  }
  drawSprite(fort ? glowOf(P.base) : P.base, x, y, size);
  const since = game.time - (b.fire == null ? -9 : b.fire);
  let kick = 0;
  if (P.burst) { if (since < 0.15) kick = (game.time * 16) % 1 < 0.5 ? 1 : 0.35; }
  else if (since < 0.3) kick = (1 - since / 0.3) ** 2;
  const [sx, sy] = toScreen(x, y), back = kick * P.kick * size;
  drawTurnedSprite(fort ? glowOf(P.top) : P.top, sx - Math.cos(a) * back, sy - Math.sin(a) * back, size, a);
  if (b.type === 'turret' && b.lvl && z >= 6) {    // an upgraded turret: gold chevrons under it, one per level above 1
    const w = Math.max(3, size * 0.16);
    ctx.fillStyle = b.lvl >= 2 ? '#7dffa8' : '#f2c14e'; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1;
    for (let k = 0; k < b.lvl; k++) {
      const cx = sx + (k - (b.lvl - 1) / 2) * w * 1.6, cy = sy + size * 0.42;
      ctx.beginPath(); ctx.moveTo(cx - w * 0.7, cy - w * 0.3); ctx.lineTo(cx, cy + w * 0.4); ctx.lineTo(cx + w * 0.7, cy - w * 0.3); ctx.lineTo(cx + w * 0.7, cy - w * 0.9); ctx.lineTo(cx, cy - w * 0.2); ctx.lineTo(cx - w * 0.7, cy - w * 0.9); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
}
function cargoLabel(c) {
  const parts = [];
  for (const r of ['iron', 'stone', 'wood', 'people']) if (c[r] >= 1) parts.push(`${c[r]} ${r}`);
  return parts.slice(0, 2).join(' · ') + (parts.length > 2 ? ' …' : '');
}
const VEH_FAR = 2;                                // below this zoom trains and ships are a few pixels, not pictures
function drawVehicles(z) {
  if (z < VEH_FAR) return drawVehiclesFar(z);
  for (const L of game.links) {
    if (L.kind === 'rocket') { drawShuttle(L, z); continue; }
    const [wx, wy, ang] = vehiclePos(L);
    const [sx, sy] = toScreen(wx, wy);
    if (sx < -60 || sy < -60 || sx > cw + 60 || sy > ch + 60) continue;
    if (L.cargo) {                                 // loaded: a gold crate marker, and what it carries up close
      const off = Math.max(14, z * 1.2);
      if (z >= 2) pill(sx, sy - off - 6, cargoLabel(L.cargo), { size: 10, fg: '#f2c14e', dot: '#a67c52' });
      else { ctx.fillStyle = '#f2c14e'; ctx.fillRect(sx - 3, sy - off, 6, 6); }
    }
    const heading = ang + (L.dir < 0 ? Math.PI : 0), sa = screenAngle(wx, wy, heading), dx = Math.cos(sa), dy = Math.sin(sa);
    if (L.kind === 'sea') {                        // a cargo ship, facing the way it sails, with its wake behind it
      const s = Math.max(18, z * 1.6);
      drawWake(sx - dx * s * 0.3, sy - dy * s * 0.18 + s * 0.12, dx, dy, s * 0.9, 1, L.a);
      if (!drawAngled('ship', sx, sy, s, sa)) drawTurnedSprite('ship', sx, sy, s, 0, Math.cos(heading) < 0);
      continue;
    }
    const len = Math.max(9, z * 1.0), S = len * 32 / 28;   // the train sprites' bodies are 28 of their 32 pixels long
    const hx = dx * len * 0.5, hy = dy * len * 0.5, wagon = L.cargo && cargoSum(L.cargo) > 0 ? 'wagonFull' : 'wagon';
    if (ANG.engine && ANG[wagon]) {                // back to front: whichever is higher up the screen first
      const cars = [[wagon, sx - hx, sy - hy], ['engine', sx + hx, sy + hy]].sort((p, q) => p[2] - q[2]);
      for (const [n, x, y] of cars) drawAngled(n, x, y, S, sa);
      continue;
    }
    drawTurnedSprite('wagon', sx - hx, sy - hy, S, heading);
    drawTurnedSprite('engine', sx + hx, sy + hy, S, heading);
  }
}
// Zoomed out: a ship is a little white-over-red hull, a train a short red-and-grey dash along its track, a gold
// dot above anything carrying goods. All of them go into a few shapes, filled once each.
function drawVehiclesFar(z) {
  const hullE = new Path2D(), deck = new Path2D(), hull = new Path2D(), crateE = new Path2D(), crate = new Path2D();
  const rail = new Path2D(), wagon = new Path2D(), engine = new Path2D();
  for (const L of game.links) {
    if (L.kind === 'rocket') { drawShuttle(L, z); continue; }
    const [wx, wy, ang] = vehiclePos(L);
    const [sx, sy] = toScreen(wx, wy);
    if (sx < -20 || sy < -20 || sx > cw + 20 || sy > ch + 20) continue;
    if (L.cargo) { crateE.rect(sx - 2.5, sy - 8.5, 5, 5); crate.rect(sx - 1.75, sy - 7.75, 3.5, 3.5); }
    if (L.kind === 'sea') {
      hullE.rect(sx - 4, sy - 2.5, 8, 5);
      deck.rect(sx - 3, sy - 1.5, 6, 1.5); hull.rect(sx - 3, sy, 6, 1.5);
      continue;
    }
    const heading = ang + (L.dir < 0 ? Math.PI : 0), ux = Math.cos(heading) * 4.5, uy = Math.sin(heading) * 4.5;
    rail.moveTo(sx - ux, sy - uy); rail.lineTo(sx + ux, sy + uy);
    wagon.moveTo(sx - ux * 0.85, sy - uy * 0.85); wagon.lineTo(sx - ux * 0.1, sy - uy * 0.1);
    engine.moveTo(sx + ux * 0.1, sy + uy * 0.1); engine.lineTo(sx + ux * 0.85, sy + uy * 0.85);
  }
  ctx.fillStyle = 'rgba(20,26,37,0.9)'; ctx.fill(hullE);
  ctx.fillStyle = '#e8ecef'; ctx.fill(deck);
  ctx.fillStyle = '#b8432f'; ctx.fill(hull);
  ctx.lineCap = 'butt';
  ctx.lineWidth = 3.6; ctx.strokeStyle = 'rgba(20,26,37,0.9)'; ctx.stroke(rail);
  ctx.lineWidth = 2; ctx.strokeStyle = '#8d969e'; ctx.stroke(wagon);
  ctx.strokeStyle = '#d9654a'; ctx.stroke(engine);
  ctx.fillStyle = 'rgba(20,26,37,0.9)'; ctx.fill(crateE);
  ctx.fillStyle = '#f2c14e'; ctx.fill(crate);
}

// ---------- fronts: pushes (yours and other players') and raids (a nation's soldiers) ----------
// Screen-only. The land a front took in the last moment glows along its outer rim, thicker and brighter the more
// troops are still pushing there; pushes near each other on screen share one badge with their total (each click
// is its own push, so a big player clicking a few times used to get a pile of overlapping badges).
const FRONT_GLOW = 1.2;                            // seconds a tile's rim glows after it was taken
const GLOW_IN = 0.12, GLOW_COVER = 0.12;           // seconds a tile's rim takes to light up; and to fade once land beyond it is taken too
const glowTiles = new Map();                       // tile -> { t, own, raid, f }: when its glow starts, whose it is, front
// Every step's list of land a front took, for the glow (screen only: the steps never read it). A frame that ran
// two or three steps used to see only the last one's land, so parts of the rim never lit up.
const frontLog = [];
function logFront(f, raid) { frontLog.push(f, f.hit, raid); if (frontLog.length > 6000) frontLog.splice(0, 3000); }
const frontSeen = new WeakMap();                   // front -> when its last land came in (to spread the next over that time)
const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
function drawFronts() {
  const now = performance.now() / 1000, fronts = [];
  // The land a step took lights up over the time until the next step, not all at once: the tiles in the order the
  // troops took them (closest to the target first), spread over the gap since this front's last land came in
  // (a step, 1/20 s; longer in a shared world, where steps come in bunches over the network).
  if (frontLog.length) {
    const batches = new Map();
    for (let k = 0; k < frontLog.length; k += 3) {
      const f = frontLog[k], hit = frontLog[k + 1];
      if (!hit.length) continue;
      if (!batches.has(f)) batches.set(f, { raid: frontLog[k + 2], list: [] });
      batches.get(f).list.push(hit);
    }
    frontLog.length = 0;
    for (const [f, { raid, list }] of batches) {
      let me1 = 0;
      if (!raid) { const c = liveCountry(f.country); me1 = c ? c.player + 1 : -1; }
      const gap = clamp(now - (frontSeen.get(f) ?? now - 0.05), 0.05, 0.3);
      frontSeen.set(f, now);
      for (let j = 0; j < list.length; j++) {
        const hit = list[j];
        for (let k = 0; k < hit.length; k++) {
          const i = hit[k], own = raid ? aiOf[i] : owner[i];
          if ((raid ? own !== f.n + 1 : own !== me1) || glowTiles.has(i)) continue;
          glowTiles.set(i, { t: now + gap * (j + k / hit.length) / list.length, own, raid, f });
        }
      }
    }
  }
  for (const p of game.pushes) {
    if (p.lx == null) { const [a, b] = nearestFrontier(p.tx, p.ty); p.lx = a; p.ly = b; }
    if (p.mx == null) { p.mx = p.lx; p.my = p.ly; }
    p.mx += (p.lx - p.mx) * 0.15; p.my += (p.ly - p.my) * 0.15;
    const c = liveCountry(p.country), me1 = c ? c.player + 1 : -1;
    fronts.push({ x: p.mx, y: p.my, n: p.budget, key: 'p' + me1 });
  }
  for (const r of game.raids) {
    if (r.lx == null) continue;
    if (r.mx == null) { r.mx = r.lx; r.my = r.ly; }
    r.mx += (r.lx - r.mx) * 0.15; r.my += (r.ly - r.my) * 0.15;
    fronts.push({ x: r.mx, y: r.my, n: r.budget, key: 'n' + r.n, nation: game.nations[r.n] });
  }

  // The glowing rim, drawn in map units (the map can be turned); Moon land in the Moon's own units, as it turns.
  // Each side of a lit tile that faces land not (yet) its owner's glows; when the land beyond is taken too, that side
  // fades out as the new tile's rim fades in, so the rim slides outward instead of hopping a tile at a time.
  // Thousands of tiles can glow in a big push: the rectangles are sorted by colour and brightness, so the drawing
  // settings change a few dozen times a frame instead of four times per side, and tiles off screen are skipped.
  if (glowTiles.size) {
    const base = ctx.getTransform(), deg = 180 / Math.PI;
    const earthM = base.translate(cw / 2, ch / 2).rotate(Math.atan2(cam.sin, cam.cos) * deg).scale(cam.zoom).translate(-cam.x, -cam.y);
    const F = moonFrame(), moonM = earthM.translate(F.x, F.y).rotate(Math.atan2(F.s, F.c) * deg).translate(-moonGridX, -moonGridY);
    const PW = ctx.canvas.width, PH = ctx.canvas.height, pad = 3 * cam.zoom * Math.max(1, base.a) + 4;
    const per = new Map();                         // front -> { f: how strong, b: rim width, hue, core, halo/cores: [rectangles per brightness, Earth then Moon] }
    const add = (L, k, x, y, w, h) => { const R = L[k] || (L[k] = []); R.push(x, y, w, h); };
    const bMin = 1.5 / cam.zoom;
    let sides = 0;                                 // (past a few thousand sides a frame, the rest go without their soft halo)
    for (const [i, g] of glowTiles) {
      const age = now - g.t, cur = g.raid ? aiOf[i] : owner[i];
      if (age > FRONT_GLOW || cur !== g.own) { glowTiles.delete(i); continue; }
      if (age < 0) continue;                       // (its turn to light up hasn't come yet)
      const x = i % W, y = (i / W) | 0, moon = onMoon(i), M = moon ? moonM : earthM;
      const sx = M.a * (x + 0.5) + M.c * (y + 0.5) + M.e, sy = M.b * (x + 0.5) + M.d * (y + 0.5) + M.f;
      if (sx < -pad || sy < -pad || sx > PW + pad || sy > PH + pad) continue;
      let s = per.get(g.f);
      if (!s) {
        const f = Math.min(1, Math.sqrt(Math.max(0, g.f.budget)) / 35);
        s = { f, b: Math.max(0.2 + 0.35 * f, bMin), hue: g.raid ? (game.nations[g.f.n]?.hex || '#e05050') : '#f2c14e', core: g.raid ? '#ffe2dc' : '#fff0be', halo: [], cores: [] };
        per.set(g.f, s);
      }
      const { f, b } = s, a0 = ease(age / GLOW_IN) * (1 - age / FRONT_GLOW), mo = moon ? 25 : 0, O = g.raid ? aiOf : owner;
      let open = 0;
      for (let d = 0; d < 4; d++) {
        const dx = d === 0 ? 1 : d === 1 ? -1 : 0, dy = d === 2 ? 1 : d === 3 ? -1 : 0, nx = x + dx, ny = y + dy;
        let a = a0;
        if (nx >= 0 && ny >= 0 && nx < W && ny < H) {
          const n = i + dx + dy * W;
          if (O[n] === g.own) {
            const h = glowTiles.get(n);            // taken after this one, and its rim is lighting up: this side fades
            if (!h || h.t <= g.t || now - h.t >= GLOW_COVER) continue;
            a *= 1 - ease((now - h.t) / GLOW_COVER);
          }
        }
        open++;
        if (a < 0.03) continue;
        const rx = dx === 1 ? x + 1 - b : x, ry = dy === 1 ? y + 1 - b : y, rw = dx ? b : 1, rh = dy ? b : 1;
        const hb = Math.round(a * (0.3 + 0.2 * f) * 24);
        if (hb && ++sides < 3000) add(s.halo, mo + hb, rx - b, ry - b, rw + 2 * b, rh + 2 * b);
        add(s.cores, mo + Math.round(a * 24), rx, ry, rw, rh);
      }
      // land all round, and whatever lay beyond has stopped fading: nothing left to draw here (its neighbours'
      // sides facing it are done fading too by now)
      if (!open && age > GLOW_COVER) glowTiles.delete(i);
    }
    for (const moon of [false, true]) {             // your world's glow, then the Moon's, cut to its round edge
      if (moon) clipMoon(); else ctx.save();
      ctx.setTransform(moon ? moonM : earthM);    // (setting the transform is slow: once per world)
      for (const part of ['halo', 'cores']) {      // halos first, then the bright cores on top of them
        for (const s of per.values()) {
          const L = s[part];
          ctx.fillStyle = part === 'halo' ? s.hue : s.core;
          for (let k = moon ? 25 : 0; k < (moon ? L.length : Math.min(25, L.length)); k++) {
            if (!L[k]) continue;
            ctx.globalAlpha = (k % 25) / 24;
            const R = L[k];
            for (let j = 0; j < R.length; j += 4) ctx.fillRect(R[j], R[j + 1], R[j + 2], R[j + 3]);
          }
        }
      }
      ctx.restore();
    }
  }

  // one badge per front: pushes of the same player (or soldiers of the same nation) close together on screen merge
  const groups = [], GAP = 220;
  for (const f of fronts) {
    const [sx, sy] = toScreen(f.x, f.y);
    const g = groups.find(g => g.key === f.key && Math.abs(g.sx - sx) < GAP && Math.abs(g.sy - sy) < GAP * 0.6);
    const n = Math.max(0, f.n), wt = n + 1;          // (troop-weighted middle)
    if (g) { g.sx = (g.sx * g.wt + sx * wt) / (g.wt + wt); g.sy = (g.sy * g.wt + sy * wt) / (g.wt + wt); g.wt += wt; g.n += n; }
    else groups.push({ key: f.key, sx, sy, n, wt, nation: f.nation });
  }
  for (const g of groups) {
    const y = g.sy - 14, w = g.nation
      ? pill(g.sx, y, `${Math.ceil(g.n)}`, { fg: '#fff', bg: 'rgba(60,16,16,0.92)', border: g.nation.hex, size: 13, bold: 800, dot: g.nation.hex })
      : pill(g.sx, y, `${Math.ceil(g.n)}`, { fg: '#f2c14e', border: '#f2c14e', size: 13, bold: 800, dot: '#141a25' });
    if (SPR.person.complete) ctx.drawImage(SPR.person, g.sx - w / 2 + 3, y - 9, 18, 18);
  }
}

function render() {
  syncTruceBorders();                              // (before the Moon or the world draws the border layer)
  const z = cam.zoom;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // a missile landing on screen shakes the picture for a moment (a mortar shell, just a little)
  let shake = 0;
  for (const b of game.blasts) {
    if (b.air || !b.debris || b.t >= 0.3) continue;
    const [sx, sy] = toScreen(b.x, b.y);
    if (sx > -150 && sy > -150 && sx < cw + 150 && sy < ch + 150) shake = Math.max(shake, (b.fusion ? 6 : b.nuke ? 4 : b.big ? 1.15 : 0.22) * (1 - b.t / 0.3) ** 2);
  }
  if (shake > 0) {
    const k = shake * clamp(2 + z * 0.2, 3, 9);
    ctx.fillStyle = '#04060c'; ctx.fillRect(0, 0, cw, ch);   // no stale strip at the edge the picture moved away from
    ctx.setTransform(dpr, 0, 0, dpr, (Math.random() - 0.5) * 2 * k * dpr, (Math.random() - 0.5) * 2 * k * dpr);
  }
  drawSpace(z);
  canvas.style.cursor = '';
  drawSun(z);
  drawVulcan(z);
  drawOuterBodies(z);
  drawMoon(z);
  drawLockHover(z);

  // terrain + territory (1 px per tile, scaled up crisp)
  // crisp pixels up close; smooth scaling when zoomed far out (less shimmer)
  ctx.imageSmoothingEnabled = z < 1.5;
  drawAtmosphere(z);
  // the ice wall's outer edge is tiles, so it would be a staircase against space: cut it to a true circle (as the
  // Moon's is), just inside the outermost tiles so no gap shows
  { const [dx, dy] = toScreenRaw(DISK.cx, DISK.cy); ctx.save(); ctx.beginPath(); ctx.arc(dx, dy, (DISK.R - 0.75) * z, 0, Math.PI * 2); ctx.clip(); }
  drawWorldImage(terrainCanvas);
  flushLayer(fillLayer); flushLayer(borderLayer);
  drawWorldImage(fillLayer.c);
  if (z < PIXEL_BORDER_BELOW) drawWorldImage(borderLayer.c);
  ctx.restore();
  ctx.imageSmoothingEnabled = true;

  // the tiles on screen: a range on your world, and one on the Moon if it's in view
  const ranges = viewRanges();
  for (const V of ranges) {
    if (V.moon) clipMoon();          // (the Moon's border lines and flashes stop at its round edge)
    if (z >= PIXEL_BORDER_BELOW) drawBorderLines(V, z);
    drawClaimFlash(z, V.x0, V.y0, V.x1, V.y1);
    if (V.moon) ctx.restore();
  }

  drawBridges(z);
  drawRoads(z, ranges);
  drawPipes(z, ranges);
  drawUraniumGlow(z);
  // rail lines (sea routes aren't drawn: the ships sailing them are enough)
  for (const L of game.links) if (L.kind === 'rail') drawRail(L.path, z, ranges);

  if (z >= CFG.detailZoom) for (const V of ranges) drawDetail(V, z);
  else {
    // middle view: buildings as solid squares; map view: station/port icons (deposits show as their own coloured
    // ground). Either way the settlements as clusters of house pixels. All from the cached far layer; the Moon's
    // buildings are drawn fresh, on the Moon wherever it is.
    drawFar(z);
    if (ranges.some(V => V.moon)) paintFar(ctx, z, 0, farTier(z), true);
  }

  drawRingFx(z);
  drawCityLevels(z);
  drawPops(z);
  drawVehicles(z);
  drawFlights(z);
  drawLasers(z);
  drawStations(z);
  if (z < CFG.cityZoom) drawSiloIcons(z);   // over the towns: an AI's silo stands right by its city
  drawLowPower(z);                                 // your buildings and cities short of power
  drawBuildPreview(z);
  drawReachHover(z);
  drawRings(z);
  drawSettlementHover(z);
  drawMissiles(z);
  drawSelection(z);
  drawDiskLabel(z);

  drawCountryLabels(z);


  // pushes and raids: the land just taken glows along its outer rim, one badge per front (see drawFronts)
  drawFronts();

  // expeditions
  for (const e of game.expeditions) {
    if (!e.auto) { drawVehicle(e, z); continue; }
    const [sx, sy] = toScreen(...shownPos(e)), [tx, ty] = toScreen(e.tx, e.ty);
    ctx.setLineDash([2, 9]); ctx.lineCap = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = '#f2c14e';
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.setLineDash([]); ctx.lineCap = 'butt';
    ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(tx, ty, 9, 0, Math.PI * 2); ctx.stroke();
    const overWater = biome[idx(Math.floor(e.x), Math.floor(e.y))] === OCEAN;
    ctx.beginPath(); ctx.arc(sx, sy, 16, 0, Math.PI * 2);
    ctx.fillStyle = '#141a25'; ctx.fill(); ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 2.5; ctx.stroke();
    const spr = overWater ? SPR.boat : SPR.truck;
    if (spr.complete) ctx.drawImage(spr, sx - 13, sy - 13, 26, 26);
    const eta = Math.hypot(e.tx - e.x, e.ty - e.y) / CFG.expeditionSpeed;
    pill(sx, sy + 30, `${e.n} people · ${eta.toFixed(0)}s`, { dot: '#f2c14e', size: 11 });
  }

  // floating texts
  for (const f of game.floats) {
    const [sx, sy] = (f.space ? toScreenRaw : toScreen)(f.x, f.y);
    if (sy < 0 || sy > ch + 100) continue;          // (off screen)
    ctx.globalAlpha = clamp(1.7 - f.t / 1.4, 0, 1);
    const pop = f.t < 0.25 ? 0.55 + 0.45 * easeOutBack(f.t / 0.25) : 1;   // pops in with a little overshoot
    pill(sx, sy - 18 - f.t * 22, f.text, { fg: f.color, size: 12 * pop });
    ctx.globalAlpha = 1;
  }
}

// The tiles on screen, as ranges of the grid: your world's rows, and the Moon's when it's in view (its tiles turn
// with it, so the range covers the corners of the screen as they fall on the Moon).
function viewRanges() {
  const out = [], z = cam.zoom;
  const add = (cs, xlo, xhi, ylo, yhi, moon) => {
    const xs = cs.map(c => c[0]), ys = cs.map(c => c[1]);
    const x0 = Math.max(xlo, Math.floor(Math.min(...xs)) - 1), x1 = Math.min(xhi, Math.ceil(Math.max(...xs)) + 1);
    const y0 = Math.max(ylo, Math.floor(Math.min(...ys)) - 1), y1 = Math.min(yhi, Math.ceil(Math.max(...ys)) + 1);
    if (x0 <= x1 && y0 <= y1) out.push({ x0, y0, x1, y1, moon });
  };
  const raw = [toWorldRaw(0, 0), toWorldRaw(cw, 0), toWorldRaw(0, ch), toWorldRaw(cw, ch)];
  add(raw, 0, W - 1, 0, DISK_H - 1, false);
  const F = moonFrame(), [sx, sy] = toScreenRaw(F.x, F.y), rr = MOON.r * z;
  if (rr >= 3 && MOON.orbitR * z >= 6 && sx + rr > 0 && sy + rr > 0 && sx - rr < cw && sy - rr < ch)
    add(raw.map(c => worldToMoon(c[0], c[1])), MOON_X0, MOON_X0 + MOON_S - 1, MOON_Y0, H - 1, true);
  return out;
}
// close up: borders as crisp lines along tile edges that face someone else's land (u, v: one tile's step across
// and down on screen, so the Moon's tiles, turned, get their lines along their own edges)
function drawBorderLines(V, z) {
  const { x0, y0, x1, y1 } = V, [ox, oy] = toScreen(x0, y0), [ax, ay] = toScreen(x0 + 1, y0), [bx, by] = toScreen(x0, y0 + 1);
  const ux = ax - ox, uy = ay - oy, vx = bx - ox, vy = by - oy;
  const paths = { blue: new Path2D() }, truce = TRUCE_SEEN.key ? new Path2D() : null, me = ME + 1;
  const edges = (q, x, y, left, right, top, bottom) => {
    const sx = ox + (x - x0) * ux + (y - y0) * vx, sy = oy + (x - x0) * uy + (y - y0) * vy;
    if (left) { q.moveTo(sx, sy); q.lineTo(sx + vx, sy + vy); }
    if (right) { q.moveTo(sx + ux, sy + uy); q.lineTo(sx + ux + vx, sy + uy + vy); }
    if (top) { q.moveTo(sx, sy); q.lineTo(sx + ux, sy + uy); }
    if (bottom) { q.moveTo(sx + vx, sy + vy); q.lineTo(sx + ux + vx, sy + uy + vy); }
  };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = idx(x, y);
    if (!owner[i]) {
      const a = aiOf[i];
      if (!a) continue;
      const q = paths['n' + a] || (paths['n' + a] = new Path2D());
      let l = x === 0 || aiOf[i - 1] !== a, r = x === W - 1 || aiOf[i + 1] !== a, t = y === 0 || aiOf[i - W] !== a, d = y === H - 1 || aiOf[i + W] !== a;
      if (truce && TRUCE_SEEN.n.has(a)) {          // edges facing your land, in a truce: green (yours draws the same line)
        const tl = l && x > 0 && owner[i - 1] === me, tr = r && x < W - 1 && owner[i + 1] === me, tt = t && y > 0 && owner[i - W] === me, td = d && y < H - 1 && owner[i + W] === me;
        if (tl || tr || tt || td) { edges(truce, x, y, tl, tr, tt, td); l = l && !tl; r = r && !tr; t = t && !tt; d = d && !td; }
      }
      edges(q, x, y, l, r, t, d);
      continue;
    }
    const o = owner[i], p = o === 1 ? paths.blue : paths['p' + o] || (paths['p' + o] = new Path2D());   // each player's border in their colour
    let l = x === 0 || owner[i - 1] !== o, r = x === W - 1 || owner[i + 1] !== o, t = y === 0 || owner[i - W] !== o, d = y === H - 1 || owner[i + W] !== o;
    if (truce && (o === me || TRUCE_SEEN.p.has(o))) {   // your land against a truce partner's (or theirs against yours): green
      const f = o === me ? trucePartner : j => owner[j] === me;
      const tl = l && x > 0 && f(i - 1), tr = r && x < W - 1 && f(i + 1), tt = t && y > 0 && f(i - W), td = d && y < H - 1 && f(i + W);
      if (tl || tr || tt || td) { edges(truce, x, y, tl, tr, tt, td); l = l && !tl; r = r && !tr; t = t && !tt; d = d && !td; }
    }
    edges(p, x, y, l, r, t, d);
  }
  const lw = Math.min(4, 1.5 + z * 0.12);
  // On the Moon the tiles' outer edges are cut off at its round rim (see clipMoon): where land reaches the rim, its
  // border runs along the curve instead, so it still closes. Walk round the rim, a step per half tile.
  if (V.moon) {
    const F = moonFrame(), [cx, cy] = toScreenRaw(F.x, F.y), rs = (MOON.r - 0.75) * z - lw / 2, rg = MOON.r - 0.8;
    const N = Math.ceil(MOON.r * 4 * Math.PI), m = rs + 8;
    let run = null;
    for (let k = 0; k <= N; k++) {
      const t = (k / N) * Math.PI * 2, gx = moonGridX + Math.cos(t) * rg, gy = moonGridY + Math.sin(t) * rg;
      const [px, py] = toScreen(gx, gy), dx = px - cx, dy = py - cy, d = Math.hypot(dx, dy) || 1;
      const qx = cx + dx / d * rs, qy = cy + dy / d * rs;
      let key = null;
      if (qx > -m && qy > -m && qx < cw + m && qy < ch + m) {
        const i = idx(Math.floor(gx), Math.floor(gy)), o = owner[i];
        key = o ? (o === 1 ? 'blue' : 'p' + o) : aiOf[i] ? 'n' + aiOf[i] : null;
      }
      if (key !== run) {
        if (key) { const q = paths[key] || (paths[key] = new Path2D()); q.moveTo(qx, qy); }
        run = key;
      } else if (key) paths[key].lineTo(qx, qy);
    }
  }
  ctx.lineCap = 'square';
  ctx.lineWidth = lw;
  ctx.strokeStyle = '#1c62d6'; ctx.stroke(paths.blue);
  for (const key in paths) if (key[0] === 'p') { const c = playerCol(+key.slice(1) - 1); ctx.strokeStyle = `rgb(${c.map(v => Math.round(v * 0.8)).join(',')})`; ctx.stroke(paths[key]); }
  for (const key in paths) if (key[0] === 'n') { ctx.strokeStyle = game.nations[+key.slice(1) - 1].hex; ctx.stroke(paths[key]); }
  if (truce) {                                     // a truce border: a soft mint glow under a bright mint line
    ctx.lineWidth = lw * 3.2; ctx.strokeStyle = 'rgba(118,255,178,0.22)'; ctx.stroke(truce);
    ctx.lineWidth = lw * 1.3; ctx.strokeStyle = 'rgb(118,255,178)'; ctx.stroke(truce);
  }
  ctx.lineCap = 'butt';
}
// detail view: every deposit tile and building in range V as a sprite (the Moon's deposits are drawn directly:
// the chunk cache lies flat on your world's grid)
function drawDetail(V, z) {
  const { x0, y0, x1, y1 } = V;
  if (V.moon) {                                  // (cut to the Moon's rim, as its ground is)
    const F = moonFrame(), [sx, sy] = toScreenRaw(F.x, F.y);
    ctx.save(); ctx.beginPath(); ctx.arc(sx, sy, (MOON.r - 0.75) * z, 0, Math.PI * 2); ctx.clip();
    paintDeposits(ctx, x0, y0, x1, y1, z, dpr, toScreen);
    ctx.restore();
  } else drawDepositsDetail(x0, y0, x1, y1, z);
  const near = [];                                 // (the other buildings within the towns' 9-tile margin, in the same order)
  for (const b of game.buildings) {
    const x = b.i % W, y = (b.i / W) | 0;
    if (x < x0 - 9 || x > x1 + 9 || y < y0 - 9 || y > y1 + 9) continue;
    if (b.type === 'settlement') drawSettlementDetail(b, z * popScale(b));
    else if (b.type === 'ruin') drawRuinDetail(b, z);
    else near.push(b);
  }
  for (const b of near) {
    const x = b.i % W, y = (b.i / W) | 0;
    if (b.type === 'nuclear' || b.type === 'fusion' || x < x0 || x > x1 || y < y0 || y > y1) continue;
    const k = popScale(b);
    if (DEFENCE_TOPS[b.type]) { drawDefence(b, z * k); continue; }
    if (b.type === 'port' && RAS.portHouse) { drawPort(b, z, k); continue; }
    if (b.type === 'station' && RAS.stationHouse) { drawRailStation(b, z, k); continue; }
    if (b.type === 'pad' && RAS.padDeck) continue;   // (drawn with its rocket: see drawRockets)
    if (b.type === 'dock') continue;               // (drawn with its warship: see drawDocks)
    drawSprite(skinOf(b.type, b.i), x + 0.5, y + 0.5 + (DRILL_ANIM[b.type] ? drillJolt(b, z) : 0), z * k * spriteTiles(b.type));
  }
  for (const b of near) {                         // workers out on the tiles, then smoke on top of everything
    const x = b.i % W, y = (b.i / W) | 0;
    if (x < x0 - 5 || x > x1 + 5 || y < y0 - 5 || y > y1 + 5) continue;
    if (HARVESTS[b.type]) drawWorkers(b, z);
  }
  for (const b of near) {
    const x = b.i % W, y = (b.i / W) | 0;
    if (x < x0 || x > x1 || y < y0 - 2 || y > y1) continue;
    if (b.type === 'burner') drawBurnerSmoke(b, z * 1.25);
    else if (DRILL_ANIM[b.type]) drawDrill(b, z);
    else if (b.type === 'extractor') drawKiln(b, z * popScale(b));
  }
  for (const b of near) {                         // nuclear plants last: big, and their steam goes over everything
    if (b.type !== 'nuclear' && b.type !== 'fusion') continue;
    const x = b.i % W, y = (b.i / W) | 0;
    if (x < x0 - 6 || x > x1 + 6 || y < y0 - 6 || y > y1 + 8) continue;
    if (b.type === 'fusion') drawFusion(b, z, popScale(b)); else drawNuclear(b, z, popScale(b));
  }
  drawRockets(z, x0, y0, x1, y1);
  drawDocks(z, x0, y0, x1, y1);
}

// Forests and deposits up close. Each tile gets a patch of ground (forest floor, gravel, rust-stained earth)
// and one to three pieces picked by the tile's own hash: mixed trees with stands of conifers, boulders and
// rubble, ore chunks with bright flecks. Thick in the middle of a deposit, thinner and smaller at its edge.
const GROUND = { forest: 'rgba(32,62,30,0.36)', stone: 'rgba(118,122,126,0.38)', iron: 'rgba(120,66,44,0.42)', uranium: 'rgba(44,58,38,0.5)', helium: 'rgba(196,204,224,0.32)' };
const ROCKS = { stone: ['rockA', 'rockB', 'rockC'], iron: ['oreA', 'oreB', 'oreC'], uranium: ['uranium', 'uranium', 'rockC'] };   // uranium: its own green-crystal rock, with a few plain ones
// Paint the deposits of tiles x0..x1, y0..y1 into context g: `s` = g pixels per tile, `devK` = device pixels per
// g pixel, map(wx, wy) = where a world point lands in g. Used straight onto the screen, and for the chunk cache.
function paintDeposits(g, x0, y0, x1, y1, s, devK, map) {
  const hasDocks = game.buildings.some(b => b.type === 'dock');   // (most worlds have none: skip the search per tile)
  const ground = { forest: new Path2D(), stone: new Path2D(), iron: new Path2D(), uranium: new Path2D(), helium: new Path2D() };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dep = depositOf[idx(x, y)];
    if (dep < 0 || deposits[dep].type === 'ice') continue;   // (ice is just its ground: nothing drawn over it)
    const [sx, sy] = map(x + 0.5 + (hash2(x, y, 31) - 0.5) * 0.3, y + 0.5 + (hash2(x, y, 32) - 0.5) * 0.3);
    const r = s * (0.62 + hash2(x, y, 33) * 0.2), gp = ground[deposits[dep].type];
    gp.moveTo(sx + r, sy); gp.arc(sx, sy, r, 0, Math.PI * 2);
  }
  for (const t in ground) { g.fillStyle = GROUND[t]; g.fill(ground[t]); }
  const sprite = (name, wx, wy, size) => {         // as drawSprite, onto g
    const ras = RAS[name];
    if (!ras) return;
    const img = size * devK <= 44 ? ras[1] : ras[0], [sx, sy] = map(wx, wy), smooth = g.imageSmoothingEnabled;
    if (PIXEL_ART.has(name)) g.imageSmoothingEnabled = size * devK < img.width;
    g.drawImage(img, sx - size / 2, sy - size / 2, size, size);
    g.imageSmoothingEnabled = smooth;
  };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {     // row by row, so nearer rows overlap the ones behind
    const i = idx(x, y), dep = depositOf[i];
    if (dep < 0 || building[i] || (hasDocks && underDock(x, y))) continue;
    const t = deposits[dep].type;
    if (t === 'ice') continue;
    if (t === 'helium') {                          // glitter dust: no rocks, just sparkling grains (they twinkle in drawUraniumGlow)
      for (let k = 0; k < 7; k++) {
        const [gx, gy] = map(x + 0.1 + hash2(x + k, y, 61) * 0.8, y + 0.1 + hash2(x, y + k, 62) * 0.8), q = Math.max(1, s * 0.035);
        g.fillStyle = k < 2 ? '#ffffff' : '#e2e8f6'; g.fillRect(gx - q / 2, gy - q / 2, q, q);
        if (k < 2) { g.fillStyle = 'rgba(214,226,250,0.9)'; g.fillRect(gx - q * 2, gy - q / 4, q * 4, q / 2); g.fillRect(gx - q / 4, gy - q * 2, q / 2, q * 4); }
      }
      if (hash2(x, y, 63) < 0.25) sprite('rockC', x + 0.5, y + 0.55, s * 1.1);
      continue;
    }
    let same = 0;
    for (const [dx, dy] of DIRS4) if (inb(x + dx, y + dy) && depositOf[idx(x + dx, y + dy)] === dep) same++;
    const inner = same === 4, n = inner ? (t === 'forest' ? 2 : 2 + (hash2(x, y, 41) < 0.35 ? 1 : 0)) : 1;
    const pine = t === 'forest' && vnoise(x / 7, y / 7, 99) > 0.56;   // conifers come in stands
    for (let k = 0; k < n; k++) {
      const h1 = hash2(x + k * 17, y, 21), h2 = hash2(x, y + k * 17, 22), h3 = hash2(x + k * 5, y + k * 3, 23);
      const wx = x + 0.5 + (h1 - 0.5) * 0.85, wy = y + 0.5 + (h2 - 0.5) * 0.6 + (k - (n - 1) / 2) * 0.3;
      if (t === 'forest') {
        const name = pine ? (h3 < 0.78 ? 'treeC' : 'treeB') : h3 < 0.42 ? 'treeA' : h3 < 0.76 ? 'treeB' : h3 < 0.92 ? 'treeD' : 'treeC';
        sprite(name, wx, wy, s * (1.75 + h1 * 0.9) * (inner ? 1 : 0.78));
      } else {
        const big = inner && k === 0, name = ROCKS[t][big ? (h3 < 0.6 ? 0 : 1) : h3 < 0.3 ? 0 : h3 < 0.65 ? 1 : 2];
        sprite(name, wx, wy, s * (big ? 2.1 + h1 * 0.6 : 1.35 + h1 * 0.7));
        if (t === 'uranium') {                     // bright green crystals glinting in the rock
          const [fx, fy] = map(wx + (h2 - 0.5) * 0.4, wy - 0.1), r = Math.max(1.2, s * 0.11);
          const moon = onMoon(idx(x, y));              // the Moon's uranium doesn't glow: dull green crystals, no halo
          if (!moon) { g.fillStyle = 'rgba(157,255,122,0.35)'; g.beginPath(); g.arc(fx, fy, r * 2.6, 0, Math.PI * 2); g.fill(); }
          g.fillStyle = moon ? '#7f9e62' : '#b8ff8a'; g.fillRect(fx - r, fy - r, r * 2, r * 2);
          g.fillStyle = moon ? '#b4c49c' : '#f2ffe8'; g.fillRect(fx - r * 0.4, fy - r * 0.4, r * 0.8, r * 0.8);
          const [ax, ay] = map(wx - 0.25, wy + 0.12);
          g.fillStyle = moon ? '#6e8c56' : '#9dff7a'; g.fillRect(ax - r * 0.75, ay - r * 0.75, r * 1.5, r * 1.5);
        }
      }
    }
  }
}
// Up close the deposits are thousands of sprites a frame, so they're cached: each 8 x 8-tile chunk keeps an image
// of exactly its own square of the finished picture (everything within 2 tiles of it is drawn in the usual order,
// clipped to the square), so the chunks fit together into the same picture with no seams. Chunks sit on a
// device-pixel grid fixed to the world, and are redrawn when the zoom settles at a new level (stretched to fit
// while it moves), or when a building goes up or comes down on or near one. With the camera turned it draws directly.
const DEP_CH = 8, DEPV = { cz: 0, s: 0, dpr: 0, zSeen: 0, zAt: 0 };   // DEPV: the zoom and scale the cached set was drawn at
let depCache = new Map(), depPrev = null, depMem = 0, depCount = 0;   // depPrev: the set before, standing in while this one fills
function depSig(X0, Y0) {                         // what a chunk's picture depends on: deposits and buildings near it
  let h = 0; depCount = 0;
  for (let y = Math.max(0, Y0 - 3); y < Math.min(H, Y0 + DEP_CH + 3); y++) for (let x = Math.max(0, X0 - 3); x < Math.min(W, X0 + DEP_CH + 3); x++) {
    const i = y * W + x, d = depositOf[i];
    if (d >= 0) depCount++;
    h = (Math.imul(h, 31) + (d + 2) * 3 + (building[i] ? 1 : 0)) | 0;
  }
  return h;
}
// a chunk's cached picture if it's still good (null if it needs drawing)
function depCached(cx, cy, ver, now) {
  const key = cy * 4096 + cx, e = depCache.get(key);
  if (!e || e.ver !== ver) return null;
  if (now - e.at > 150) {                         // look for new or removed buildings around it a few times a second
    if (e.sig !== depSig(cx * DEP_CH, cy * DEP_CH)) return null;
    e.at = now;
  }
  depCache.delete(key); depCache.set(key, e);    // most recently used last
  return e;
}
function depChunk(cx, cy, s, ver) {
  const key = cy * 4096 + cx, X0 = cx * DEP_CH, Y0 = cy * DEP_CH, sig = depSig(X0, Y0);
  let e = depCache.get(key);
  if (e) { depMem -= e.mem; depCache.delete(key); }
  const X1 = Math.min(W, X0 + DEP_CH), Y1 = Math.min(H, Y0 + DEP_CH);
  const px0 = Math.round(X0 * s), py0 = Math.round(Y0 * s), w = Math.round(X1 * s) - px0, h = Math.round(Y1 * s) - py0;
  e = { sig, ver, px0, py0, c: null, mem: 0, at: performance.now() };
  if (depCount && w > 0 && h > 0) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    paintDeposits(c.getContext('2d'), Math.max(0, X0 - 2), Math.max(0, Y0 - 2), Math.min(W - 1, X1 + 1), Math.min(H - 1, Y1 + 1), s, 1,
      (wx, wy) => [wx * s - px0, wy * s - py0]);
    e.c = c; e.mem = w * h; depMem += e.mem;
  }
  depCache.set(key, e);
  for (const [k, old] of depCache) { if (depMem <= 12e6) break; depMem -= old.mem; depCache.delete(k); }   // keep it under ~48 MB
  return e;
}
// Uranium glows: a soft green halo that slowly pulses over every deposit (it scales with the map, so it stays
// in proportion zoomed out), and up close a sparkle that twinkles on its tiles now and then. Drawing only; there are only a few deposits.
// Helium-3 glitters: zoomed out a faint silver shimmer marks the deposit; up close its grains twinkle, a few at a time.
function heliumGlitter(d, z) {
  const [sx, sy] = toScreen(d.cx + 0.5, d.cy + 0.5), r = Math.max(2, Math.sqrt(d.tiles.length) * 1.6 * z);
  if (sx < -r || sy < -r || sx > cw + r || sy > ch + r) return;
  if (z < CFG.detailZoom) {
    const a = 0.16 + 0.1 * Math.sin(game.time * 1.7 + d.cx), g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    g.addColorStop(0, `rgba(230,236,255,${a})`); g.addColorStop(1, 'rgba(230,236,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
  }
  if (z < 3) return;
  for (const t of d.tiles) for (let k = 0; k < 2; k++) {
    const x = t % W, y = (t / W) | 0, ph = (game.time * 1.3 + hash2(x + k * 9, y, 64) * 5) % 1.6;
    if (ph > 0.35) continue;
    const e = Math.sin(ph / 0.35 * Math.PI), [px, py] = toScreen(x + 0.15 + hash2(x, y + k * 9, 65) * 0.7, y + 0.15 + hash2(x + k * 9, y + 3, 66) * 0.7), L = (0.1 + 0.12 * e) * z;
    ctx.strokeStyle = `rgba(240,246,255,${0.95 * e})`; ctx.lineWidth = Math.max(1, z * 0.04);
    ctx.beginPath(); ctx.moveTo(px - L, py); ctx.lineTo(px + L, py); ctx.moveTo(px, py - L); ctx.lineTo(px, py + L); ctx.stroke();
  }
}
function drawUraniumGlow(z) {
  ctx.globalCompositeOperation = 'lighter';
  for (const d of deposits) {
    if (d.type === 'helium' && d.tiles.length) { heliumGlitter(d, z); continue; }
    if (d.type !== 'uranium' || !d.tiles.length || onMoon(d.tiles[0])) continue;   // (a nuked deposit has no tiles left; the Moon's doesn't glow)
    const [sx, sy] = toScreen(d.cx + 0.5, d.cy + 0.5), close = z >= CFG.detailZoom, r = Math.max(2, Math.sqrt(d.tiles.length) * (close ? 1.2 : 2.4) * z);   // (no bigger minimum: zooming out, it shrinks with the map)
    if (sx < -r || sy < -r || sx > cw + r || sy > ch + r) continue;
    const pulse = (0.5 + 0.5 * Math.sin(game.time * 2.4 + d.cx * 0.37)) * (close ? 0.6 : 1);
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    const a0 = close ? 0.18 : 0.35;
    g.addColorStop(0, `rgba(150,255,100,${a0 + 0.25 * pulse})`); g.addColorStop(0.5, `rgba(110,240,80,${a0 / 2 + 0.12 * pulse})`); g.addColorStop(1, 'rgba(80,220,60,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
    if (z < 3) continue;
    for (const t of d.tiles) {                   // sparkles: each tile glints in turn
      const x = t % W, y = (t / W) | 0, ph = (game.time * 0.9 + hash2(x, y, 77) * 7) % 3.2;
      if (ph > 0.5) continue;
      const k = Math.sin(ph / 0.5 * Math.PI), [px, py] = toScreen(x + 0.25 + hash2(x, y, 78) * 0.5, y + 0.25 + hash2(x, y, 79) * 0.5), L = (0.18 + 0.12 * k) * z;
      ctx.strokeStyle = `rgba(230,255,210,${0.9 * k})`; ctx.lineWidth = Math.max(1, z * 0.05);
      ctx.beginPath(); ctx.moveTo(px - L, py); ctx.lineTo(px + L, py); ctx.moveTo(px, py - L); ctx.lineTo(px, py + L); ctx.stroke();
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}
function drawDepositsDetail(x0, y0, x1, y1, z) {
  const now = performance.now();
  if (cam.rot || z * dpr > 64) { paintDeposits(ctx, x0, y0, x1, y1, z, dpr, toScreen); return; }
  if (z !== DEPV.zSeen) { DEPV.zSeen = z; DEPV.zAt = now; }
  // A set of chunks is drawn at one zoom. While the zoom moves, that set is stretched to fit; a new set (at the
  // current zoom) starts when the zoom settles at a new level, or drifts too far to stretch. Until a new set's
  // chunk is ready, the old set's stretched picture stands in for it, so crossing into this view never stalls.
  const settled = now - DEPV.zAt > 200, r = z / DEPV.cz;
  if (dpr !== DEPV.dpr || !DEPV.cz || (r !== 1 && (settled || r < 0.6 || r > 1.6))) {
    depPrev = DEPV.cz && dpr === DEPV.dpr && depCache.size ? { map: depCache, s: DEPV.s } : null;
    depCache = new Map(); depMem = 0;
    Object.assign(DEPV, { cz: z, s: z * dpr, dpr });
  }
  const s = DEPV.s, sNow = z * dpr, ver = Object.keys(RAS).length * 1000 + PIXEL_ART.size;   // (sprites that finish loading later redraw the chunks)
  const fx = (cam.x * z - cw / 2) * dpr, fy = (cam.y * z - ch / 2) * dpr, offX = Math.round(fx), offY = Math.round(fy);   // the screen's corner, device pixels
  const blit = (e, es) => {                        // a chunk's picture (drawn at scale es) onto the screen at the current zoom
    if (!e.c) return;
    const q = sNow / es;
    if (q === 1) { ctx.drawImage(e.c, e.px0 - offX, e.py0 - offY); return; }
    const ax = Math.floor(e.px0 * q - fx), ay = Math.floor(e.py0 * q - fy);   // (whole pixels, a hair over: no seams between chunks)
    ctx.drawImage(e.c, ax, ay, Math.ceil((e.px0 + e.c.width) * q - fx) - ax, Math.ceil((e.py0 + e.c.height) * q - fy) - ay);
  };
  // Chunks that need drawing get a few milliseconds a frame. One that isn't ready yet shows the old set's picture,
  // or failing that is drawn directly, clipped to its own square (cached and direct ones fit together), as long as
  // the frame has time: past that it's left for the next frames, so arriving at this zoom never stalls a frame.
  // Time left over goes to the ring of chunks just outside the view, so panning finds them ready.
  const t0 = now, cx0 = Math.floor(x0 / DEP_CH), cx1 = Math.floor(x1 / DEP_CH), cy0 = Math.floor(y0 / DEP_CH), cy1 = Math.floor(y1 / DEP_CH);
  let usedPrev = false;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = sNow !== s;
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    let e = depCached(cx, cy, ver, t0);
    if (!e && performance.now() - t0 < 4) e = depChunk(cx, cy, s, ver);
    if (e) { blit(e, s); continue; }
    const p = depPrev && depPrev.map.get(cy * 4096 + cx);
    if (p && p.ver === ver) { ctx.imageSmoothingEnabled = true; blit(p, depPrev.s); ctx.imageSmoothingEnabled = sNow !== s; usedPrev = true; continue; }
    if (performance.now() - t0 > 6) continue;
    const X0 = cx * DEP_CH, Y0 = cy * DEP_CH, X1 = Math.min(W, X0 + DEP_CH), Y1 = Math.min(H, Y0 + DEP_CH), px0 = Math.round(X0 * sNow), py0 = Math.round(Y0 * sNow);
    ctx.save(); ctx.beginPath(); ctx.rect(px0 - offX, py0 - offY, Math.round(X1 * sNow) - px0, Math.round(Y1 * sNow) - py0); ctx.clip();
    paintDeposits(ctx, Math.max(0, X0 - 2), Math.max(0, Y0 - 2), Math.min(W - 1, X1 + 1), Math.min(H - 1, Y1 + 1), sNow, 1, (wx, wy) => [wx * sNow - offX, wy * sNow - offY]);
    ctx.restore();
  }
  ctx.restore();
  if (!usedPrev) depPrev = null;                   // the new set covers the view: let the old one go
  for (let cy = cy0 - 1; cy <= cy1 + 1; cy++) for (let cx = cx0 - 1; cx <= cx1 + 1; cx++) {
    if (cy >= cy0 && cy <= cy1 && cx >= cx0 && cx <= cx1) continue;
    if (performance.now() - t0 >= 4) return;
    if (cx >= 0 && cy >= 0 && cx * DEP_CH < W && cy * DEP_CH < H && !depCached(cx, cy, ver, t0)) depChunk(cx, cy, s, ver);
  }
}

// The houses around a settlement are drawn, not built: more of them (and bigger ones) as it grows.
// Always the same spots for the same settlement, skipping water, deposits and real buildings.
function sprawlOf(b) {
  const lvl = settlementLevel(b), n = Math.min(lvl >= 4 ? 36 : 26, Math.floor(settlementCap(b) / 8));
  if (b._n === n && b._lvl === lvl) return b.sprawl;
  const side = sideOf(b.i), cx = b.i % W, cy = (b.i / W) | 0, out = [], used = new Set([b.i]);
  for (let k = 0; k < 90 && out.length < n; k++) {
    const a = hash2(b.i % 9973, k, 71) * Math.PI * 2, rad = 1.7 + hash2(b.i % 9973, k, 72) * (1.2 + Math.sqrt(k) * 0.55);
    const x = Math.round(cx + Math.cos(a) * rad), y = Math.round(cy + Math.sin(a) * rad);
    if (!inb(x, y)) continue;
    const t = idx(x, y);
    if (used.has(t) || !isLand(t) || sideOf(t) !== side || building[t] || depositOf[t] >= 0) continue;
    used.add(t);
    out.push({ x, y, type: lvl >= 3 && rad < (lvl >= 4 ? 4.6 : 3.2) ? 'house3' : lvl >= 2 && rad < 3.8 ? 'house2' : 'house', v: hash2(x, y, 73) });
  }
  out.sort((p, q) => p.y - q.y);
  b._n = n; b._lvl = lvl; b.sprawl = out;
  return out;
}
const OWN_HEX = '#2f7de1';
// The looks each kind of house comes in (sprites/house*.png), and where a look's chimney is (sprite pixels,
// 32x32) for its smoke. A house keeps its look: it's picked from its spot.
const HOUSE_LOOKS = { house: ['house', 'houseB', 'houseC', 'houseD'], house2: ['house2', 'house2B', 'house2C'], house3: ['house3', 'house3B', 'house3C'] };
const CHIMNEY = { house: [20, 10], houseC: [11, 11], house2: [20, 7] };
// On the Moon the houses are dust-covered domes, glass domes from Metropolis up, with no chimneys (CHIMNEY has none of them)
const MOON_LOOKS = { house: ['moonHouse', 'moonHouseB', 'moonHouseC'], house2: ['moonHouse2', 'moonHouse2B'], house3: ['moonHouse3', 'moonHouse3B'] };
const lookOf = h => { const L = (h.y >= MOON_Y0 ? MOON_LOOKS : HOUSE_LOOKS)[h.type]; return L[Math.min(L.length - 1, Math.floor((h.v || 0) * L.length))]; };
function drawSettlementDetail(b, z) {
  const x = b.i % W, y = (b.i / W) | 0, lvl = settlementLevel(b), size = z * 1.3, houses = sprawlOf(b);
  // front-on, so back rows first: the houses behind the centre, the centre, then the houses in front of it
  const house = h => { const look = lookOf(h); drawSprite(RAS[look] ? look : h.type, h.x + 0.5, h.y + 0.5, size); };
  for (const h of houses) if (h.y <= y) house(h);
  drawSprite(settleSprite(b, lvl), x + 0.5, y + 0.3, z * (2.5 + lvl * 0.35));
  for (const h of houses) if (h.y > y) house(h);
  // chimney smoke: a few soft puffs rising and drifting off, each house on its own beat
  const px = Math.max(1.5, size / 32 * 1.6);
  for (const h of houses) {
    const c = CHIMNEY[lookOf(h)];
    if (!c || hash2(h.x, h.y, 74) > 0.6) continue;  // not every chimney is lit
    const [sx, sy] = toScreen(h.x + 0.5, h.y + 0.5), cx = sx + (c[0] / 32 - 0.5) * size, cy = sy + (c[1] / 32 - 0.5) * size;
    for (let k = 0; k < 3; k++) {
      const f = (game.time * 0.45 + h.v * 7 + k / 3) % 1, s = px * (1 + f * 1.6);
      ctx.fillStyle = `rgba(226,228,230,${0.75 * (1 - f)})`;
      ctx.fillRect(cx + Math.sin(f * 4 + h.v * 9) * px + f * size * 0.18 - s / 2, cy - f * size * 0.5 - s / 2, s, s);
    }
  }
}
// A city's ruins, close up: its broken centre, as big as the city was, the wrecks of its houses round it (a few are
// gone altogether) and a thin wisp of smoke still rising. Drawing only.
function drawRuinDetail(b, z) {
  const x = b.i % W, y = (b.i / W) | 0, lvl = settlementLevel(b), size = z * 1.3, S = z * (2.5 + lvl * 0.35), houses = sprawlOf(b);
  const house = h => { const look = hash2(h.x, h.y, 76) < 0.8 && ruinHouseLook(h); if (look) drawSprite(look, h.x + 0.5, h.y + 0.5, size); };
  for (const h of houses) if (h.y <= y) house(h);
  drawSprite(ruinSprite(b, lvl), x + 0.5, y + 0.3, S);
  for (const h of houses) if (h.y > y) house(h);
  const [sx, sy] = toScreen(x + 0.5, y + 0.3), px = Math.max(1.5, S / 32 * 1.3), v = hash2(x, y, 77);
  for (let k = 0; k < 4; k++) {
    const f = (game.time * 0.2 + k / 4 + v) % 1, s = px * (1 + f * 2.2);
    ctx.fillStyle = `rgba(104,98,92,${0.5 * (1 - f) * Math.min(1, f * 6)})`;
    ctx.fillRect(sx + Math.sin(f * 3 + v * 9) * px * 1.5 + f * S * 0.15 - s / 2, sy - S * 0.12 - f * S * 0.55 - s / 2, s, s);
  }
}
// A wood burner's chimney puffs smoke while it burns: thick and steady at full load, a thin wisp when it's
// barely needed, nothing when it's idle or out of wood. Puffs rise, swell, darken to grey and drift off.
// The helium-3 extractor's kiln at work: its coils and hot end pulse with light, heat shimmers up off it, and the
// radiators behind glow with the waste heat. Dark when it has no power. Drawing only.
const EXTRACTOR_SIZE = 2.4;                       // tiles across: a big plant (its sprite is 64x64)
// how many tiles across a building's sprite is drawn on the map (the placing preview uses the same, so you see its real size)
const spriteTiles = type => type === 'ruin' ? 2.6 : type === 'solar' ? 1.15 : type === 'pad' ? 1.7 : type === 'dock' ? 4 : type === 'extractor' ? EXTRACTOR_SIZE : 1.25;
function drawKiln(b, z) {
  const e = effortOf(b);
  if (e <= 0.01) return;
  const S = z * EXTRACTOR_SIZE, p = S / 64, [sx, sy] = toScreen(b.i % W + 0.5, ((b.i / W) | 0) + 0.5);
  const ox = sx - S / 2, oy = sy - S / 2, t = game.time, v = hash2(b.i % 9973, 5, 93);
  const pulse = 0.75 + 0.25 * Math.sin(t * 3.1 + v * 6);
  ctx.globalCompositeOperation = 'lighter';
  const glow = (x, y, rx, ry, col, a) => {
    const g = ctx.createRadialGradient(ox + x * p, oy + y * p, 0, ox + x * p, oy + y * p, rx * p);
    g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g; ctx.save(); ctx.translate(ox + x * p, oy + y * p); ctx.scale(1, ry / rx); ctx.translate(-(ox + x * p), -(oy + y * p));
    ctx.beginPath(); ctx.arc(ox + x * p, oy + y * p, rx * p, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  };
  glow(34, 43, 20, 8, '255,120,50', 0.35 * e * pulse);          // the kiln's coils
  glow(47, 43, 7, 6, '255,220,150', 0.55 * e * pulse);           // its white-hot end
  glow(29, 36, 16, 6, '255,90,50', 0.18 * e);                    // the radiators' feet
  ctx.globalCompositeOperation = 'source-over';
  for (let k = 0; k < 6; k++) {                                  // heat shimmering up off the drum
    const f = (t * 0.6 + k / 6 + v) % 1, x = 24 + (k * 37 % 24) + Math.sin(f * 6 + k) * 1.5, y = 38 - f * 16, s = (1 + f * 2) * p;
    ctx.fillStyle = `rgba(255,200,150,${0.3 * e * (1 - f)})`;
    ctx.fillRect(ox + x * p - s / 2, oy + y * p - s / 2, s, s);
  }
}
function drawBurnerSmoke(b, size) {
  let load = 1;                                    // an AI nation's burner just always runs
  if (owner[b.i]) {
    const c = game.countries[countryOf[b.i]], m = c && c.mw, cap = c && c.pw ? c.pw.burners * CFG.power.burnerWood : 0;
    load = m && cap ? Math.min(1, m.burn / cap) : 0;
  }
  if (load <= 0.01) return;
  const x = b.i % W, y = (b.i / W) | 0, v = hash2(x, y, 75);
  const [sx, sy] = toScreen(x + 0.5, y + 0.5);
  const cx = sx + (19.5 / 32 - 0.5) * size, cy = sy + (2 / 32 - 0.5) * size;   // the chimney's mouth on the sprite
  // Dirty wood smoke: sooty black out of the chimney, thinning to a brown-grey smear that hangs over the plant.
  // Each puff is a lump of a few squares, so it reads as billowing smoke, not a row of dots.
  const px = Math.max(2, size / 32 * 2.6), n = 5 + Math.round(load * 6), a0 = 0.7 + 0.25 * load;
  for (let k = 0; k < n; k++) {
    const f = (game.time * 0.36 + v * 5 + k / n) % 1, s = px * (1.1 + f * 3.8);
    const r = Math.round(28 + f * 92), g = Math.round(26 + f * 84), bl = Math.round(24 + f * 74);   // soot to dirty haze
    const a = a0 * Math.pow(1 - f, 0.6) * Math.min(1, f * 8);
    const wob = Math.sin(f * 5 + v * 11 + k) * px * 1.1;
    const x = cx + wob + f * f * size * 0.7, y = cy - f * size * 1.15;
    ctx.fillStyle = `rgba(${r},${g},${bl},${a})`;
    ctx.fillRect(x - s / 2, y - s / 2, s, s);
    ctx.fillStyle = `rgba(${r},${g},${bl},${a * 0.7})`;           // the lumps that make it billow
    ctx.fillRect(x - s * 0.95, y - s * 0.1, s * 0.6, s * 0.6);
    ctx.fillRect(x + s * 0.3, y - s * 0.75, s * 0.55, s * 0.55);
  }
  if (load > 0.3) {                                // a working plant leaves a dirty smudge hanging over it
    ctx.fillStyle = `rgba(60,52,44,${0.12 * load})`;
    ctx.beginPath(); ctx.ellipse(cx + size * 0.45, cy - size * 1.05, size * 0.75, size * 0.28, 0, 0, Math.PI * 2); ctx.fill();
  }
}
// ---------- the nuclear plant: a landmark, drawn by code in its own sprite pixels ----------
// Like a city, it stands on one tile but looks far bigger. On a concrete pad set back from the shore: two cooling
// towers, a turbine hall with big wall fans, the reactor dome and a striped vent stack. The plant's own tile holds
// the pump house, which pipes sea water in (blue) and warm water back out (orange). The harder it works, the more
// steam rolls off the towers, the faster the fans spin and the water runs, and the brighter the reactor's band
// glows. Idle, it stands still and quiet. Drawing only: none of this is saved, and none of it changes the game.
const NUKE = { W: 112, H: 90, ox: 56, oy: 80, px: 1.5 / 32 };   // body canvas, its ground centre in it, tiles per body pixel
let nukeBody = null;
function paintNukeBody() {
  const c = document.createElement('canvas'); c.width = NUKE.W; c.height = NUKE.H;
  const g = c.getContext('2d');
  const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(Math.round(x) + NUKE.ox, Math.round(y) + NUKE.oy, Math.round(w), Math.round(h)); };
  const span = (l, r, y, col) => { l = Math.round(l); r = Math.round(r); if (r > l) R(l, y, r - l, 1, col); };
  // one scanline across a round shape: dark edges, lit on the left, shaded on the right
  const row = (cx, y, hw, cols) => {
    const l = Math.round(cx - hw), r = Math.round(cx + hw), w = r - l;
    if (w <= 0) return;
    R(l, y, w, 1, cols[3]);
    if (w <= 2) return;
    R(l + 1, y, w - 2, 1, cols[1]);
    R(l + 1, y, Math.max(1, Math.round((w - 2) * 0.28)), 1, cols[0]);
    const b = Math.max(1, Math.round((w - 2) * 0.3)); R(r - 1 - b, y, b, 1, cols[2]);
  };
  const oval = (cx, cy, rx, ry, col) => {
    for (let dy = -ry; dy <= ry; dy++) { const hw = rx * Math.sqrt(Math.max(0, 1 - (dy / (ry + 0.5)) ** 2)); span(cx - hw, cx + hw, cy + dy, col); }
  };
  const SHADOW = 'rgba(16,20,26,0.32)';
  // the concrete pad, seen at a slant: a lit back edge, a dark front edge, painted lines
  for (let y = -16; y <= 7; y++) { const hw = 44 + (y + 16) * 0.35; span(-hw, hw, y, y >= 5 ? '#454b52' : y === -16 ? '#a3aab1' : '#7c838a'); }
  for (let x = -40; x <= 36; x += 9) R(x, 2, 4, 1, '#c9a43a');
  // a cooling tower: a waisted shell, open legs at its foot, weathered bands and a dark mouth up top
  const tower = (cx, by, h, wb, wt, ww) => {
    const hwAt = t => t < 0.72 ? ww + (wb - ww) * ((0.72 - t) / 0.72) ** 2 : ww + (wt - ww) * ((t - 0.72) / 0.28) ** 2;
    oval(cx + 7, by, wb + 3, 3, SHADOW);
    for (let r = 0; r <= h; r++) row(cx, by - r, hwAt(r / h), ['#f1f3f5', '#d5dade', '#9ba4ad', '#59626b']);
    for (const t of [0.8, 0.86]) row(cx, by - Math.round(h * t), hwAt(t), ['#d3d8dd', '#b7bec5', '#868f98', '#59626b']);
    span(cx - wb, cx + wb, by - 2, '#3a4047'); span(cx - wb, cx + wb, by - 1, '#3a4047'); span(cx - wb, cx + wb, by, '#3a4047');
    for (let x = cx - wb + 2; x < cx + wb - 2; x += 4) R(x, by - 2, 2, 3, '#8a939c');
    oval(cx, by - h, wt, 2, '#59626b'); oval(cx, by - h, wt - 1.5, 1, '#262b31');
  };
  tower(-8, -6, 50, 15, 10, 9);                    // the back tower
  // the vent stack, red and white, behind the reactor
  R(42, -3, 8, 3, '#5f666d');
  for (let y = -66; y < -2; y++) { const red = Math.floor(-y / 6) % 2 === 0; R(44, y, 4, 1, red ? '#c8453a' : '#e9ecef'); R(47, y, 1, 1, red ? '#8e2c24' : '#a9b0b7'); }
  R(43, -68, 6, 2, '#3b424a');
  tower(-32, 2, 54, 16, 11, 10);                   // the front tower
  // the turbine hall: a long shed with a row of lit windows and two big fans in its wall
  oval(4, 5, 19, 2, SHADOW);
  R(-16, -11, 30, 16, '#3a4450'); R(-15, -10, 28, 15, '#7d8b9a'); R(-15, -10, 28, 2, '#97a5b3'); R(9, -10, 4, 15, '#64717f');
  for (let x = -13; x < 8; x += 4) R(x, -7, 2, 2, '#ffd977');
  R(-17, -13, 32, 3, '#4c5664'); R(-17, -13, 32, 1, '#6a7584');
  for (const fx of [-9, 1]) { oval(fx, 0, 4, 4, '#5a6573'); oval(fx, 0, 3, 3, '#1d232a'); }
  R(13, -6, 3, 3, '#59626b');                      // the steam line from the reactor
  // the reactor: a round building under a dome, a glowing band round it (lit in the animation), a door
  oval(34, 5, 17, 3, SHADOW);
  for (let y = 0; y <= 18; y++) row(28, 5 - y, 14, ['#eef1f4', '#c9cfd5', '#929ba4', '#545d66']);
  for (let dy = 1; dy <= 12; dy++) row(28, -13 - dy, 14 * Math.sqrt(Math.max(0, 1 - (dy / 12.5) ** 2)), ['#ffffff', '#e2e7eb', '#aab3bb', '#545d66']);
  R(15, -8, 27, 2, '#2c5b63');
  R(25, 0, 6, 5, '#353c44'); R(26, 1, 4, 4, '#4a525b');
  oval(28, -4, 1, 1, '#f2c14e');
  return c;
}
// ---------- the Moon's nuclear plant ----------
// No sea to cool it, so it stands anywhere: a reactor under a heap of moon dust (the same shielding as the Moon's
// homes), a low turbine hall in front, and two wings of tall white radiator panels that shed the heat into space.
// At work the panels glow, dull red at a trickle up to hot orange at full load, with heat rippling up them; the
// reactor's band glows teal and the mast lamp blinks. Same body canvas and pixel size as the home plant.
let moonNukeBody = null;
const MOON_FINS = [-48, -41, -34, -27, 21, 28, 35, 42];        // each radiator panel's left edge, 5 pixels wide
function paintMoonNukeBody() {
  const c = document.createElement('canvas'); c.width = NUKE.W; c.height = NUKE.H;
  const g = c.getContext('2d');
  const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(Math.round(x) + NUKE.ox, Math.round(y) + NUKE.oy, Math.round(w), Math.round(h)); };
  const span = (l, r, y, col) => { l = Math.round(l); r = Math.round(r); if (r > l) R(l, y, r - l, 1, col); };
  const row = (cx, y, hw, cols) => {
    const l = Math.round(cx - hw), r = Math.round(cx + hw), w = r - l;
    if (w <= 0) return;
    R(l, y, w, 1, cols[3]);
    if (w <= 2) return;
    R(l + 1, y, w - 2, 1, cols[1]);
    R(l + 1, y, Math.max(1, Math.round((w - 2) * 0.28)), 1, cols[0]);
    const b = Math.max(1, Math.round((w - 2) * 0.3)); R(r - 1 - b, y, b, 1, cols[2]);
  };
  const oval = (cx, cy, rx, ry, col) => {
    for (let dy = -ry; dy <= ry; dy++) { const hw = rx * Math.sqrt(Math.max(0, 1 - (dy / (ry + 0.5)) ** 2)); span(cx - hw, cx + hw, cy + dy, col); }
  };
  const SHADOW = 'rgba(16,20,26,0.32)';
  // the pad: packed moon dust, a lit back edge, a dark front, a dark berm heaped along the front
  for (let y = -14; y <= 7; y++) { const hw = 52 + (y + 14) * 0.2; span(-hw, hw, y, y >= 5 ? '#55514b' : y === -14 ? '#b3ada2' : '#8a857c'); }
  for (let x = -50; x < 50; x += 7) R(x + ((x * 7) & 3), -6 + ((x * 13) & 7), 2, 1, '#77736c');
  // the radiator wings: tall white panels on dark frames, a steel header pipe along their feet
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? -49 : 20, x1 = side < 0 ? -21 : 48;
    oval((x0 + x1) / 2 + 4, 4, (x1 - x0) / 2 + 2, 2, SHADOW);
    R(x0, -2, x1 - x0, 4, '#3b424a'); R(x0, -2, x1 - x0, 1, '#6b747d');
  }
  for (const fx of MOON_FINS) {
    R(fx - 1, -45, 7, 44, '#2b3038');
    R(fx, -44, 5, 42, '#d9dde0'); R(fx, -44, 1, 42, '#f3f5f6'); R(fx + 4, -44, 1, 42, '#a9b0b7');
    for (let y = -40; y < -2; y += 6) R(fx, y, 5, 1, '#b9c0c6');
  }
  // the reactor: a round hall under a heap of moon dust, a band round it (lit in the animation), dust speckles
  oval(4, 5, 22, 3, SHADOW);
  for (let y = 0; y <= 10; y++) row(0, 4 - y, 19, ['#d8d4cb', '#b3ada2', '#86817a', '#4a4640']);
  for (let dy = 1; dy <= 22; dy++) row(0, -6 - dy, 19 * Math.sqrt(Math.max(0, 1 - (dy / 22.5) ** 2)), ['#ece9e2', '#c9c4b9', '#9a958b', '#4a4640']);
  for (let k = 0; k < 70; k++) {                        // grains of the dust heap
    const dy = 1 + ((k * 37) % 20), hw = 17 * Math.sqrt(Math.max(0, 1 - (dy / 22.5) ** 2));
    R(Math.round(-hw + ((k * 53) % 100) / 100 * 2 * hw), -6 - dy, 1, 1, '#9a958b');
  }
  R(-18, -6, 36, 2, '#2c5b63');                         // the band
  // the turbine hall in front: a low shed, lit windows, an airlock door
  oval(0, 6, 15, 2, SHADOW);
  R(-14, -4, 28, 10, '#3a4450'); R(-13, -3, 26, 9, '#8f9ca8'); R(-13, -3, 26, 2, '#a9b6c2'); R(9, -3, 4, 9, '#6b7784');
  for (let x = -11; x < 7; x += 4) R(x, -1, 2, 2, '#ffd977');
  R(-2, 1, 4, 5, '#353c44'); R(-1, 2, 2, 4, '#4a525b');
  // the mast, with its lamp (blinking in the animation)
  R(11, -46, 1, 18, '#4c535b'); R(9, -46, 5, 1, '#4c535b');
  return c;
}
function drawMoonNuclear(b, z, k) {
  if (!moonNukeBody) moonNukeBody = paintMoonNukeBody();
  const G = nukeGeom(b, z), p = G.p * k, { bx, by } = G;
  const load = nukeLoad(b), t = game.time, v = hash2(b.i % 9973, 3, 91), on = load > 0.01;
  const R = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = p < 1;
  ctx.save(); ctx.translate(bx, by); ctx.scale(p, p);
  ctx.drawImage(moonNukeBody, -NUKE.ox, -NUKE.oy);
  ctx.imageSmoothingEnabled = smooth;
  if (on) {
    // the radiators: hot from the foot up, more of each panel and brighter the harder it works, heat rippling up
    const gR = 170 + 85 * load, gG = 40 + 90 * load, gB = 20 + 20 * load;
    for (let j = 0; j < MOON_FINS.length; j++) {
      const fx = MOON_FINS[j], hot = 10 + 32 * load;
      for (let y = -2 - hot; y < -2; y += 2) {
        const f = (-2 - y) / hot, ripple = 0.75 + 0.25 * Math.sin(t * 3 + y * 0.35 + j * 1.3 + v * 6);
        R(fx, y, 5, 2, `rgba(${gR | 0},${gG | 0},${gB | 0},${(0.25 + 0.65 * load) * (1 - f * 0.8) * ripple})`);
      }
    }
    // the reactor's band
    const a = (0.35 + 0.6 * load) * (0.75 + 0.25 * Math.sin(t * 2.6 + v * 6));
    ctx.fillStyle = `rgba(111,243,255,${0.16 * a})`;
    ctx.beginPath(); ctx.ellipse(0, -5, 22, 5, 0, 0, Math.PI * 2); ctx.fill();
    R(-18, -6, 36, 2, `rgba(140,248,255,${a})`);
  }
  if ((t * 0.9 + v) % 1 < 0.5) {                         // the mast lamp
    ctx.fillStyle = 'rgba(255,74,58,0.3)'; ctx.beginPath(); ctx.arc(11.5, -47, 3, 0, Math.PI * 2); ctx.fill();
    R(10.5, -48, 2, 2, '#ff4a3a');
  } else R(10.5, -48, 2, 2, '#5a1a14');
  ctx.restore();
}
// ---------- the fusion plant ----------
// A steel ring standing upright on a cradle of two legs over a control hall, on a wide pad. Three laser units
// clamped on the ring fire red beams into the middle, where a little sun burns. At work the sun breathes (swelling
// and brightening once a second or so, harder the more it makes), flares lick off its rim, the lasers pulse each on
// its own beat, lights chase round the ring, and its light spills onto the pad. Idle, the sun shrinks to a dull
// ember and the lasers go dark. Same body canvas and pixel size as the nuclear plant. Drawing only.
const FUS = { cy: -40, rOut: 33, rIn: 25, tip: 20, emit: [-90, 30, 150] };   // tip: how near the middle the emitters' nozzles reach   // the ring's centre (body pixels), radii, laser spots (degrees)
let fusionBody = null;
function paintFusionBody() {
  const c = document.createElement('canvas'); c.width = NUKE.W; c.height = NUKE.H;
  const g = c.getContext('2d');
  const R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(Math.round(x) + NUKE.ox, Math.round(y) + NUKE.oy, Math.round(w), Math.round(h)); };
  // the platform: a broad graphite base, a white plinth stepped up on it, cyan light strips along their fronts
  g.fillStyle = 'rgba(16,20,26,0.32)'; g.beginPath(); g.ellipse(NUKE.ox + 3, NUKE.oy + 6, 52, 3, 0, 0, Math.PI * 2); g.fill();
  for (let y = -14; y < 8; y++) { const hw = 54 + (y + 14) * 0.15; R(-hw, y, hw * 2, 1, y >= 5 ? '#262c35' : y === -14 ? '#6b7684' : '#3e4652'); }
  R(-54, 4, 108, 1, '#2a6f96');
  for (let y = -12; y < 3; y++) { const hw = 40 + (y + 12) * 0.1; R(-hw, y, hw * 2, 1, y >= 0 ? '#9aa4ad' : y === -12 ? '#ffffff' : '#d9dde2'); }
  R(-40, 0, 80, 1, '#2a6f96');
  for (let x = -36; x < 38; x += 12) R(x, -11, 1, 11, '#b3bac2');                 // plinth panel seams
  // the wings: white modular halls either side, a dark glass band of windows, capacitor banks on their roofs
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? -52 : 30, x1 = x0 + 22;
    R(x0, -24, 22, 14, '#1d2228'); R(x0 + 1, -23, 20, 13, '#e2e7eb'); R(x0 + 1, -23, 20, 1, '#ffffff');
    R(side < 0 ? x0 + 1 : x1 - 4, -23, 3, 13, '#aab3bb');                           // its shaded end
    R(x0 + 2, -19, 18, 4, '#173848'); for (let x = x0 + 3; x < x1 - 2; x += 3) R(x, -19, 1, 4, '#2b4f63');
    R(x0 + 2, -19, 18, 1, '#3f7f9c');
    for (let k = 0; k < 3; k++) {                                                    // capacitor drums
      const cx = x0 + 4 + k * 6;
      R(cx - 1, -33, 5, 9, '#1d2228'); R(cx, -32, 3, 8, '#c9d0d6'); R(cx, -32, 1, 8, '#eef1f4');
      R(cx, -30, 3, 1, '#2a6f96'); R(cx, -27, 3, 1, '#2a6f96');
    }
  }
  // the cradle: two sleek graphite arms rising from the plinth to hold the ring's lower flanks, a cyan seam in each
  for (const side of [-1, 1]) for (let i = 0; i <= 26; i++) {
    const f = i / 26, x = side * (30 - f * 9 - Math.sin(f * Math.PI) * 3), y = -11 - f * 16, w = 5 - f * 1.5;
    R(x - w / 2, y, w, 2, '#1d2228'); R(x - w / 2 + 1, y, w - 2, 2, side < 0 ? '#6b7684' : '#454e5b');
    R(Math.round(x), y, 1, 2, '#2a6f96');
  }
  // the pedestal under the ring: a tapered column with the power conduit running up its face into the ring
  for (let y = -12; y < 0; y++) { const hw = 7 - (y + 12) * -0.12; R(-hw, y, hw * 2 + 1, 1, '#1d2228'); R(-hw + 1, y, hw * 2 - 1, 1, y < -10 ? '#ffffff' : '#c9cfd5'); }
  R(0, -12, 1, 12, '#2a6f96');
  // the entrance: glass doors in the plinth's face, lit
  R(-5, -6, 4, 6, '#1d2228'); R(-4, -5, 2, 5, '#7fd3ee'); R(2, -6, 4, 6, '#1d2228'); R(3, -5, 2, 5, '#7fd3ee');
  // the ring: a magnet ring. A glowing containment track round its inner face (lit live), white armour panels
  // lit from the top left with dark seams between them, twelve gold superconducting coils wrapped round it, and a
  // graphite outer rim with vents
  const { cy, rOut, rIn } = FUS;
  for (let y = -rOut; y <= rOut; y++) for (let x = -rOut; x <= rOut; x++) {
    const d = Math.hypot(x, y);
    if (d < rIn || d > rOut) continue;
    const a = Math.atan2(y, x), light = -(x + y) / (d * 1.414), k = light > 0.55 ? 0 : light > -0.1 ? 1 : light > -0.6 ? 2 : 3;
    const u = ((a + Math.PI) / (Math.PI * 2) * 12) % 1;               // where it is between two coils, 0..1
    const tu = ((a + Math.PI) / (Math.PI * 2) * 36) % 1;               // and between two armour seams
    let col;
    if (d > rOut - 1 || d < rIn + 0.6) col = '#1d2228';                                        // outline
    else if (d < rIn + 1.8) col = '#173848';                                                    // the containment track
    else if (d < rIn + 2.6 || (d > rOut - 3 && d < rOut - 2.2)) col = '#2b3038';               // trim lines
    else if (d >= rOut - 2.2) col = tu < 0.12 ? '#1d2228' : ['#6b7684', '#4c5560', '#3a4250', '#2b3038'][k];   // graphite rim, vents
    else if (u < 0.22) col = ['#f7dd8a', '#f2c14e', '#c98f2a', '#8a6420'][k];                // a coil
    else if (u < 0.26 || u > 0.97) col = '#2b3038';                                              // the coil's edges
    else if (tu < 0.08) col = ['#a9b3bf', '#8a95a3', '#6b7684', '#4c5560'][k];                // armour seams
    else col = ['#ffffff', '#e2e7eb', '#aab3bb', '#7f8892'][k];                                 // armour
    R(x, cy + y, 1, 1, col);
  }
  // the three laser emitters: sleek graphite pods set through the ring, pointing at the middle. Finned heat sinks out
  // the back, a gold clamp collar where they pass the ring, panel seams, and a dark focusing nozzle at the tip
  // (its lens, charge ring and status light are drawn live in drawFusion)
  for (const deg of FUS.emit) {
    const a = deg * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a);
    const lightSide = Math.sign(dy - dx) || 1;     // which flank faces the light (top left)
    const r0 = FUS.tip, r1 = rOut + 9;
    for (let py = -rOut - 12; py <= rOut + 12; py++) for (let px = -rOut - 12; px <= rOut + 12; px++) {
      const r = px * dx + py * dy, w = -px * dy + py * dx;   // along the pod (out from the middle) and across it
      if (r < r0 || r > r1) continue;
      const hw = r < rIn + 1 ? 1.1 + (r - r0) * 0.45 : r <= rOut + 4 ? 3.3 : 4.4;
      if (Math.abs(w) > hw) continue;
      let col;
      if (Math.abs(w) > hw - 0.9) col = '#1d2228';                                   // its outline
      else if (r < rIn - 1) col = '#2b3038';                                           // the nozzle
      else if (r > rOut + 4) col = Math.floor(r) % 2 ? '#3a4450' : '#7c8796';         // heat-sink fins
      else if (r >= rOut - 0.5 && r <= rOut + 1.5) col = w * lightSide < 0 ? '#f2c14e' : '#c98f2a';   // clamp collar
      else if (Math.abs(w) < 0.6) col = '#6a1c1c';                                     // the energy channel down its spine
      else if (Math.abs(r - (rIn + 5)) < 0.5 || Math.abs(r - (rOut - 3)) < 0.5) col = '#8a95a3';      // panel seams
      else col = w * lightSide < -1 ? '#6b7684' : w * lightSide > 1 ? '#2a3039' : '#454e5b';       // graphite armour
      R(px, cy + py, 1, 1, col);
    }
  }
  return c;
}
function fusionGeom(b, z) {
  const [tx, ty] = toScreen(b.i % W + 0.5, ((b.i / W) | 0) + 0.5), p = z * NUKE.px;
  return { tx, ty, p, bx: tx, by: ty + 6 * p };
}
function onFusion(b, z, x, y) {
  const G = fusionGeom(b, z), p = G.p;
  return Math.hypot(x - G.bx, y - (G.by + FUS.cy * p)) < (FUS.rOut + 5) * p || Math.abs(x - G.bx) < 52 * p && y > G.by - 12 * p && y < G.by + 8 * p;
}
function fusionLoad(b) {
  if (!owner[b.i]) return 1;
  const c = game.countries[countryOf[b.i]];
  return c && c.mw && c.pw && c.pw.fusions ? clamp((c.mw.fusion || 0) / (c.pw.fusions * CFG.buildings.fusion.gen), 0, 1) : 0;
}
function drawFusion(b, z, k) {
  if (!fusionBody) fusionBody = paintFusionBody();
  const G = fusionGeom(b, z), p = G.p * k, { bx, by } = G;
  const load = fusionLoad(b), t = game.time, v = hash2(b.i % 9973, 4, 94), on = load > 0.01;
  const R = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
  const disc = (cx, cy, r, col) => {               // a filled circle in whole body pixels: stays crisp and round
    ctx.fillStyle = col;
    for (let dy = -Math.round(r); dy <= Math.round(r); dy++) { const hw = Math.round(Math.sqrt(Math.max(0, r * r - dy * dy))); ctx.fillRect(cx - hw, cy + dy, hw * 2 + 1, 1); }
  };
  const glow = (cx, cy, r, col, a) => {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  };
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = p < 1;
  ctx.save(); ctx.translate(bx, by); ctx.scale(p, p);
  ctx.drawImage(fusionBody, -NUKE.ox, -NUKE.oy);
  ctx.imageSmoothingEnabled = smooth;
  const cy = FUS.cy, pulse = on ? 0.5 + 0.5 * Math.sin(t * Math.PI * 2 / (1.6 - 0.6 * load) + v * 6) : 0;
  ctx.globalCompositeOperation = 'lighter';
  if (on) {
    // the containment track glows cyan, breathing with the sun, and three bright pulses race round it
    ctx.lineWidth = 1;
    ctx.strokeStyle = `rgba(90,220,255,${0.35 + 0.35 * pulse})`;
    ctx.beginPath(); ctx.arc(0.5, cy + 0.5, FUS.rIn + 1.2, 0, Math.PI * 2); ctx.stroke();
    const spin = t * (1.5 + 3 * load);
    for (let q = 0; q < 3; q++) for (let k2 = 0; k2 < 10; k2++) {
      const a = spin + q * Math.PI * 2 / 3 - k2 * 0.05;
      ctx.fillStyle = `rgba(200,250,255,${0.9 * (1 - k2 / 10)})`;
      ctx.fillRect(Math.round(Math.cos(a) * (FUS.rIn + 1.2)), Math.round(cy + Math.sin(a) * (FUS.rIn + 1.2)), 1, 1);
    }
    // the coils hum: each glows amber in turn
    for (let q = 0; q < 12; q++) {
      const a = (q + 0.11) / 12 * Math.PI * 2 - Math.PI, hum = 0.5 + 0.5 * Math.sin(t * 4 - q * 0.9);
      const rr = (FUS.rIn + FUS.rOut) / 2;
      ctx.fillStyle = `rgba(255,190,80,${(0.08 + 0.22 * hum) * (0.3 + 0.7 * load)})`;
      ctx.beginPath(); ctx.arc(0.5 + Math.cos(a) * rr, cy + 0.5 + Math.sin(a) * rr, 2, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (on) {
    // the sun's light on the pad under the ring
    ctx.save(); ctx.translate(0, -2); ctx.scale(1, 0.25); glow(0, 0, 40, '255,170,90', (0.12 + 0.12 * pulse) * load); ctx.restore();
    glow(0, cy, FUS.rIn - 1, '255,180,90', (0.3 + 0.3 * pulse) * (0.4 + 0.6 * load));
  }
  // the lasers: a red beam with a white-hot middle, each pulsing on its own beat
  FUS.emit.forEach((deg, j) => {
    const a = deg * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a), lx = dx * (FUS.tip - 0.5), ly = cy + dy * (FUS.tip - 0.5);
    const beat = Math.sin(t * 9 + j * 2.1 + v * 4), fire = on && beat > -0.3, pw = fire ? 0.95 : on ? 0.25 : 0;
    ctx.globalCompositeOperation = 'source-over';
    // status light on the heat sink: blue while it runs, slow red blink when idle
    const sx = dx * (FUS.rOut + 6), sy = cy + dy * (FUS.rOut + 6);
    R(Math.round(sx) - 0.5, Math.round(sy) - 0.5, 1, 1, on ? ((t * 2 + j) % 1 < 0.7 ? '#7fe3ff' : '#2a6f96') : ((t * 0.8 + j) % 1 < 0.3 ? '#ff4a3a' : '#5a1a14'));
    // the energy channel down the pod's spine: pulses of red light running in toward the nozzle
    if (on) {
      ctx.globalCompositeOperation = 'lighter';
      for (let r = FUS.tip + 1; r <= FUS.rOut + 4; r++) {
        const f = ((FUS.rOut + 4 - r) / 14 - t * 2.2 - j * 0.33) % 1, a2 = (0.25 + 0.75 * Math.pow(1 - ((f + 1) % 1), 3)) * (fire ? 1 : 0.5);
        ctx.fillStyle = `rgba(255,70,50,${a2})`;
        ctx.fillRect(Math.round(dx * r) - 0.5 + 0.5, Math.round(cy + dy * r) - 0.5 + 0.5, 1, 1);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    // the lens: dull red at rest, white-hot while it fires
    R(lx - 1, ly - 1, 2, 2, fire ? '#fff0ea' : on ? '#ff5a4a' : '#4a1a1a');
    if (on) {                                      // charge ring: red sparks circling the nozzle, closing in before each shot
      ctx.globalCompositeOperation = 'lighter';
      const charge = (beat + 1) / 2;
      for (let q = 0; q < 6; q++) {
        const b2 = q / 6 * Math.PI * 2 + t * 7, rr = 3.2 - charge * 1.6;
        const across = Math.cos(b2) * rr, along = 1.5 + Math.sin(b2) * 0.9;      // a ring round the nozzle's axis
        const px = lx + dx * along - dy * across, py = ly + dy * along + dx * across;
        ctx.fillStyle = `rgba(255,90,70,${0.35 + 0.55 * charge})`; ctx.fillRect(px - 0.5, py - 0.5, 1, 1);
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    if (!pw) return;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(255,40,40,${0.35 * pw})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(0, cy); ctx.stroke();
    ctx.strokeStyle = `rgba(255,60,50,${0.8 * pw})`; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = `rgba(255,230,220,${pw})`; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.lineCap = 'butt';
  });
  // the sun: round, every layer on the centre, breathing with the pulse
  if (on) glow(0, cy, 13 + 3 * pulse + 2 * load, '255,140,50', 0.9);
  ctx.globalCompositeOperation = 'source-over';
  if (on) {
    for (let j = 0; j < 16; j++) {                 // flares, straight out from the centre
      const a = j / 16 * Math.PI * 2 + t * 0.4, L = 2 + hash2(j, Math.floor(t * 8), 95) * 4 + pulse * 3;
      for (let i = 0; i < L; i++) {
        const q = 9 + pulse + i;
        ctx.fillStyle = `rgba(255,${200 - i * 12},80,${Math.max(0, 0.9 - i * 0.13)})`;
        ctx.fillRect(Math.round(Math.cos(a) * q), Math.round(cy + Math.sin(a) * q), 1, 1);
      }
    }
    const r0 = 7 + 2 * load + 1.5 * pulse;
    disc(0, cy, r0 + 1, '#ffb347'); disc(0, cy, r0, '#ffd27a'); disc(0, cy, r0 - 2, '#fff1c2'); disc(0, cy, Math.max(2, r0 - 5), '#ffffff');
    for (let j = 0; j < 4; j++) {                  // boiling spots on its face
      const a = hash2(j, Math.floor(t * 6), 96) * 6.28, r = hash2(j, Math.floor(t * 6), 97) * (r0 - 3);
      R(Math.round(Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1, '#ffe08a');
    }
  } else {                                         // idle: a dull ember held in the ring
    disc(0, cy, 3, '#7a3a1a'); disc(0, cy, 1.5, '#b85a2a');
  }
  // the facility: light strips run along the platform, power climbs the conduit into the ring, the capacitor
  // drums charge in turn, and beacons blink on the corners
  ctx.globalCompositeOperation = 'lighter';
  if (on) {
    for (const [y, hw] of [[4, 54], [0, 40]]) for (let x = -hw; x < hw; x += 2) {
      const f = ((x + hw) / (hw * 2) - t * 0.5) % 1, a = 0.25 + 0.6 * Math.pow(1 - ((f + 1) % 1), 6);
      ctx.fillStyle = `rgba(90,220,255,${a})`; ctx.fillRect(x, y, 2, 1);
    }
    for (let y = -12; y < 0; y++) {
      const f = ((-y) / 12 + t * 1.6) % 1;
      ctx.fillStyle = `rgba(120,235,255,${0.3 + 0.7 * Math.pow(f, 4)})`; ctx.fillRect(0, y, 1, 1);
    }
    for (const x0 of [-52, 30]) for (let k = 0; k < 3; k++) {
      const lvl = (t * 0.7 + k * 0.33 + (x0 < 0 ? 0 : 0.5)) % 1;
      ctx.fillStyle = `rgba(90,220,255,${0.35 + 0.5 * lvl})`;
      ctx.fillRect(x0 + 4 + k * 6, -30, 3, 1); if (lvl > 0.5) ctx.fillRect(x0 + 4 + k * 6, -27, 3, 1);
    }
    ctx.fillStyle = 'rgba(90,200,240,0.18)'; ctx.fillRect(-50, -19, 18, 4); ctx.fillRect(32, -19, 18, 4);   // lit windows
  }
  ctx.globalCompositeOperation = 'source-over';
  for (const [lx, ph] of [[-52, 0], [53, 0.5]]) {  // beacons on the platform's corners
    const lit = (t * 0.9 + v + ph) % 1 < 0.5;
    R(lx - 1, -16, 2, 2, lit ? (on ? '#7fe3ff' : '#ff4a3a') : (on ? '#1d4f66' : '#5a1a14'));
  }
  ctx.restore();
}
const nukeSea = new WeakMap();   // per plant: which way the open sea is, and the nearest water tile
function nukeSeaOf(b) {
  let s = nukeSea.get(b);
  if (s) return s;
  const x = b.i % W, y = (b.i / W) | 0;
  let vx = 0, vy = 0, best = 1e9, wx = x + 1, wy = y;
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
    if ((!dx && !dy) || !inb(x + dx, y + dy) || biome[idx(x + dx, y + dy)] !== OCEAN) continue;
    const d = Math.hypot(dx, dy); vx += dx / (d * d); vy += dy / (d * d);
    if (d < best) { best = d; wx = x + dx; wy = y + dy; }
  }
  const L = Math.hypot(vx, vy);
  s = L ? { vx: vx / L, vy: vy / L, wx, wy } : { vx: 1, vy: 0, wx, wy };
  nukeSea.set(b, s);
  return s;
}
// how hard it's working, 0..1 (an AI nation's plant just always runs)
function nukeLoad(b) {
  if (!owner[b.i]) return 1;
  const c = game.countries[countryOf[b.i]];
  return c && c.mw && c.pw && c.pw.nukes ? clamp((c.mw.nuke || 0) / (c.pw.nukes * CFG.buildings.nuclear.gen), 0, 1) : 0;
}
// where it all goes on screen: the plant's tile (pump house), the sea's way, the mirror, body pixel size, and the
// body's ground centre, placed so the reactor's front sits a little inland of the pump house (further when the sea
// is up the screen, so the dome doesn't hide the pump house)
function nukeGeom(b, z) {
  if (onMoon(b.i)) {
    const [tx, ty] = toScreen(b.i % W + 0.5, ((b.i / W) | 0) + 0.5), p = z * NUKE.px;
    return { moon: true, tx, ty, dx: 0, dy: 1, flip: 1, p, bx: tx, by: ty + 6 * p };
  }
  const S = nukeSeaOf(b), x = b.i % W + 0.5, y = ((b.i / W) | 0) + 0.5;
  const [tx, ty] = toScreen(x, y), [ax, ay] = toScreen(x + S.vx, y + S.vy);
  const L = Math.hypot(ax - tx, ay - ty) || 1, dx = (ax - tx) / L, dy = (ay - ty) / L;
  const flip = dx < -0.2 ? -1 : 1, p = z * NUKE.px, gap = (0.7 + 0.9 * Math.max(0, -dy)) * z;
  return { S, tx, ty, dx, dy, flip, p, bx: tx - dx * gap - 38 * flip * p, by: ty - dy * gap - 4 * p };
}
// is screen point (x, y) on the plant as drawn?
function onNuke(b, z, x, y) {
  const G = nukeGeom(b, z), p = G.p;
  return Math.abs(x - G.bx) < 48 * p && y > G.by - 62 * p && y < G.by + 8 * p || Math.hypot(x - G.tx, y - G.ty) < Math.max(8, 8 * p);
}
function drawNuclear(b, z, k) {
  if (onMoon(b.i)) return drawMoonNuclear(b, z, k);
  if (!nukeBody) nukeBody = paintNukeBody();
  const G = nukeGeom(b, z), { S, tx, ty, dx, dy, flip, bx, by } = G, p = G.p * k;
  const load = nukeLoad(b), t = game.time, v = hash2(b.i % 9973, 3, 91), on = load > 0.01;
  const [mx, my] = toScreen(S.wx + 0.5, S.wy + 0.5);   // the pipe mouth, out in the water
  const R = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
  const body = () => {
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = p < 1;
    ctx.save(); ctx.translate(bx, by); ctx.scale(p * flip, p);
    ctx.drawImage(nukeBody, -NUKE.ox, -NUKE.oy);
    ctx.imageSmoothingEnabled = smooth;
    // the reactor's band: a cold teal at rest, a bright pulsing glow at work
    if (on) {
      const a = (0.35 + 0.6 * load) * (0.75 + 0.25 * Math.sin(t * 2.6 + v * 6));
      ctx.fillStyle = `rgba(111,243,255,${0.16 * a})`;
      ctx.beginPath(); ctx.ellipse(28, -7, 19, 6, 0, 0, Math.PI * 2); ctx.fill();
      R(15, -8, 27, 2, `rgba(140,248,255,${a})`);
    }
    // the wall fans, spinning with the turbines
    const spin = t * (0.6 + 9 * load) + v * 6;
    for (const [fx, ph] of [[-9, 0], [1, 1.1]]) {
      for (let j = 0; j < 3; j++) {
        const a = (on ? spin : v * 6) + ph + j * Math.PI * 2 / 3;
        for (let s = 1; s <= 3; s++) R(fx + Math.cos(a) * s - 0.6, Math.sin(a) * s - 0.6, 1.2, 1.2, '#aab3bb');
      }
      R(fx - 0.5, -0.5, 1, 1, '#e2e7eb');
    }
    // warning lamps on the dome and the stack, blinking out of step
    for (const [lx, ly, ph] of [[28, -26, 0], [45.5, -69, 0.5]]) {
      if ((t * 0.9 + v + ph) % 1 < 0.5) {
        ctx.fillStyle = 'rgba(255,74,58,0.3)'; ctx.beginPath(); ctx.arc(lx, ly, 3, 0, Math.PI * 2); ctx.fill();
        R(lx - 1, ly - 1, 2, 2, '#ff4a3a');
      } else R(lx - 1, ly - 1, 2, 2, '#5a1a14');
    }
    ctx.restore();
  };
  // two pipes from the reactor to the pump house and on into the sea: cold water in, warm water out
  const pipes = () => {
    const sx = bx + 41 * flip * p, sy = by + 3 * p, pts = [[sx, sy], [tx, ty], [mx, my]];
    for (const [off, col, dir] of [[-1.6, '#7fd6ff', 1], [1.6, '#ffb36b', -1]]) {
      const nx = -dy * off * p, ny = dx * off * p;
      ctx.beginPath();
      pts.forEach(([px, py], j) => j ? ctx.lineTo(px + nx, py + ny) : ctx.moveTo(px + nx, py + ny));
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.lineWidth = 3.2 * p; ctx.strokeStyle = '#2b3038'; ctx.stroke();
      ctx.lineWidth = 2 * p; ctx.strokeStyle = '#8d96a0'; ctx.stroke();
      if (on) {
        ctx.setLineDash([1.6 * p, 3.4 * p]); ctx.lineDashOffset = dir * t * 10 * p * (0.3 + load);
        ctx.lineWidth = 1.1 * p; ctx.strokeStyle = col; ctx.stroke();
        ctx.setLineDash([]); ctx.lineDashOffset = 0;
      }
      ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
    }
  };
  // at the mouth: an intake grate, ripples rolling out, pale streaks of warm water drifting off to sea
  const water = () => {
    ctx.save(); ctx.translate(mx, my); ctx.scale(p, p);
    if (on) {
      for (let j = 0; j < 3; j++) {
        const f = (t * 0.5 + j / 3 + v) % 1, r = 3 + f * 12;
        ctx.strokeStyle = `rgba(210,238,255,${0.5 * (1 - f) * (0.4 + 0.6 * load)})`; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.55, 0, 0, Math.PI * 2); ctx.stroke();
      }
      for (let j = 0; j < 7; j++) {
        const f = (t * 0.3 + j / 7 + v * 3) % 1, d = 4 + f * 24, side = (hash2(j, 7, 92) - 0.5) * 12 * (0.3 + f), s = 1.5 + f * 2.5;
        R(dx * d - dy * side - s / 2, dy * d + dx * side - s * 0.3, s, s * 0.6, `rgba(190,240,255,${0.55 * (1 - f) * load})`);
      }
    }
    R(-3, -2, 6, 4, '#1d232a'); R(-2, -1, 1, 2, '#6b747d'); R(0, -1, 1, 2, '#6b747d'); R(2, -1, 1, 2, '#6b747d');
    ctx.restore();
  };
  const pump = () => {
    ctx.save(); ctx.translate(tx, ty); ctx.scale(p, p);
    R(-7, -6, 14, 10, '#2b3038'); R(-6, -5, 12, 8, '#b8c0c8'); R(-6, -5, 12, 2, '#d5dade');
    R(-7, -8, 14, 3, '#2f6fa8'); R(-7, -8, 14, 1, '#5b9bd0'); R(-2, -1, 4, 4, '#353c44');
    ctx.restore();
  };
  // steam off the towers: fat white billows that swell, grey and drift off downwind. A cloud hangs over a busy plant.
  const steam = () => {
    if (!on) return;
    ctx.save(); ctx.translate(bx, by); ctx.scale(p, p);
    const n = 5 + Math.round(load * 8), a0 = 0.45 + 0.45 * load;
    if (load > 0.4) {
      ctx.fillStyle = `rgba(232,236,240,${0.16 * load})`;
      ctx.beginPath(); ctx.ellipse(-6 * flip + 22, -96, 38, 11, 0, 0, Math.PI * 2); ctx.fill();
    }
    for (const [cx0, top, w0, sd] of [[-8, -56, 9, 1], [-32, -52, 10, 2]]) {
      const cx = cx0 * flip;
      for (let j = 0; j < n; j++) {
        const f = (t * 0.16 + v * 5 + sd * 0.37 + j / n) % 1, s = w0 * (1.1 + f * 2.2) * (0.6 + 0.4 * load);
        const px = cx + Math.sin(f * 4 + j * 1.7 + sd) * 2.5 + f * f * 34, py = top - 2 - f * 46;
        const a = a0 * Math.pow(1 - f, 0.9) * Math.min(1, f * 7), sh = Math.round(246 - f * 44);
        ctx.fillStyle = `rgba(${sh},${sh + 2},${sh + 6},${a})`;
        ctx.fillRect(px - s / 2, py - s / 2, s, s * 0.8);
        ctx.fillStyle = `rgba(${sh},${sh + 2},${sh + 6},${a * 0.75})`;
        ctx.fillRect(px - s * 0.95, py - s * 0.05, s * 0.6, s * 0.55);
        ctx.fillRect(px + s * 0.25, py - s * 0.7, s * 0.6, s * 0.55);
      }
    }
    for (let j = 0; j < 3; j++) {                  // the turbine hall's roof vents breathe a little too
      const f = (t * 0.4 + v * 2 + j / 3) % 1, s = 2 + f * 4;
      ctx.fillStyle = `rgba(240,242,245,${0.5 * (1 - f) * load})`;
      ctx.fillRect(4 * flip + Math.sin(f * 5 + j) - s / 2 + f * 6, -15 - f * 14 - s / 2, s, s);
    }
    ctx.restore();
  };
  if (dy < -0.3) { water(); pipes(); pump(); body(); }   // the sea behind the plant (up the screen): pipes first
  else { body(); water(); pipes(); pump(); }
  steam();
}
// Mining rigs and ice drills at work, drawn over their sprite in its own 32x32 pixels: a steel hammer block hauled
// up the derrick and dropped onto the drill string. Each blow jolts the machine, throws sparks and a ring of dust
// off the base and kicks chunks out onto the pile, while a diesel stack on the side puffs sooty exhaust and
// coughs a fat cloud on every stroke. The lamp up top blinks while it runs, and glows red when it has no power.
const DRILL_ANIM = {
  rig:   { top: 6, bot: 18, base: 24, lamp: [14, 2, 4, 3], on: '#ffe066', off: '#9a7414', stack: [4, 15, 9], period: 0.85 },
  drill: { top: 5, bot: 15, base: 19, lamp: [14, 1, 4, 3], on: '#8fe0ff', off: '#2a6f96', stack: [25, 9, 10], period: 1.0 },
};
const CHIP = { forest: ['#a0683e', '#d9a066'], stone: ['#9aa1a8', '#d6dade'], iron: ['#b4613d', '#ef9a6a'], ice: ['#d8eef8', '#ffffff'] };
function drillEffort(b) {
  if (b.type === 'rig') return effortOf(b);
  const c = owner[b.i] ? game.countries[countryOf[b.i]] : null;   // an ice drill runs while its network fills a pad
  const net = c && pipeNetOf(b.i);
  return !c ? 1 : net && net.flow > 0 ? (c.sat ?? 1) : 0;
}
// where the hammer is in its stroke: 0..1 up the derrick, and how far past the blow we are (-1: not just after one)
function drillStroke(b) {
  const A = DRILL_ANIM[b.type], e = drillEffort(b);
  if (e <= 0) return { e, lift: 0, after: -1 };
  const q = (game.time / (A.period / Math.max(0.35, e)) + hash2(b.i % 9973, 5, 81)) % 1;
  const lift = q < 0.72 ? Math.sin(q / 0.72 * Math.PI / 2) : q < 0.8 ? 1 - (q - 0.72) / 0.08 : 0;   // haul up slow, drop fast
  return { e, lift, after: q >= 0.8 ? (q - 0.8) / 0.2 : -1 };
}
// the jolt when the hammer lands, in tiles (the sprite is drawn this far lower)
const drillJolt = b => { const s = DRILL_ANIM[b.type] && drillStroke(b); return s && s.after >= 0 && s.after < 0.12 ? 0.035 : 0; };   // about one sprite pixel
function drawDrill(b, z) {
  const A = DRILL_ANIM[b.type], x = b.i % W, y = (b.i / W) | 0, size = z * 1.25, p = size / 32, v = hash2(x, y, 82);
  const { e, lift, after } = drillStroke(b), [sx, sy] = toScreen(x + 0.5, y + 0.5);
  const kind = b.type === 'drill' ? 'ice' : b.work ? ['iron', 'stone', 'forest'].reduce((m, k) => b.work[k] > (b.work[m] || 0) ? k : m, 'iron') : 'stone';
  const [chipD, chipL] = CHIP[kind];
  ctx.save();
  ctx.translate(sx - size / 2, sy - size / 2 + drillJolt(b, z) * z); ctx.scale(p, p);   // now in sprite pixels
  const R = (x2, y2, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x2, y2, w, h); };
  // exhaust stack
  const [kx, ky, kh] = A.stack;
  R(kx - 0.5, ky - 0.5, 3, kh + 1, '#1c2028'); R(kx, ky, 2, kh, '#4a515c'); R(kx, ky, 1, kh, '#6b7480'); R(kx - 0.5, ky - 1, 3, 1.2, '#2b3038');
  // hammer block, riding the drill string
  const hy = A.bot - (A.bot - A.top) * lift;
  R(13, hy - 0.5, 6, 4, '#1c2028'); R(13.5, hy, 5, 3, '#8d96a0'); R(13.5, hy, 5, 1, '#c9ced6'); R(17.5, hy, 1, 3, '#5f6b7d');
  // lamp: blinking amber/blue while it works, red when it's stopped for want of power
  const [lx, ly, lw, lh] = A.lamp, c = owner[b.i] ? game.countries[countryOf[b.i]] : null;
  const noPower = c && (c.sat ?? 1) < 0.05, blink = Math.floor(game.time * 2.2 + v * 4) % 2 === 0;
  const lamp = noPower ? (blink ? '#ff5a4a' : '#7a1f18') : e > 0 && blink ? A.on : A.off;
  if (e > 0 && blink || noPower && blink) {
    ctx.fillStyle = noPower ? 'rgba(255,90,74,0.28)' : A.on + '44';
    ctx.beginPath(); ctx.arc(lx + lw / 2, ly + lh / 2, 4.5, 0, Math.PI * 2); ctx.fill();
  }
  R(lx, ly, lw, lh, lamp);
  if (after >= 0) {
    const cx = 16, cy = A.base, k = after;
    if (k < 0.3) {                                               // sparks off the blow
      ctx.globalAlpha = 1 - k / 0.3;
      for (let j = 0; j < 6; j++) {
        const a = -Math.PI * (0.1 + 0.8 * hash2(j, Math.floor(game.time * 3), 83)), r = 2 + k * 14;
        R(cx + Math.cos(a) * r - 0.5, cy - 1 + Math.sin(a) * r * 0.7 - 0.5, 1, 1, j % 2 ? '#ffd166' : '#fff4c2');
      }
    }
    ctx.globalAlpha = 1;
    for (let j = 0; j < 8; j++) {                                // a ring of dust rolling out along the ground
      const side = j % 2 ? 1 : -1, r = 3 + k * (10 + (j >> 1) * 2.5), s = 2 + k * 4;
      ctx.fillStyle = `rgba(150,128,100,${0.6 * (1 - k)})`;
      ctx.fillRect(cx + side * r - s / 2, cy + 1 - k * 3 - (j >> 1) * 0.8 - s / 2, s, s);
    }
    for (let j = 0; j < 3; j++) {                                // chunks hopping out onto the pile
      const tx = b.type === 'rig' ? 25.5 : j % 2 ? 29.5 : 2, ty = b.type === 'rig' ? 20.5 : A.base + 6;
      const sx2 = cx + (tx - cx) * k, sy2 = cy - 1 + (ty - cy + 1) * k - Math.sin(k * Math.PI) * (6 + j * 2);
      R(sx2 - 0.75 + j * 0.6, sy2 - 0.75, 1.5, 1.5, j === 1 ? chipL : chipD);
    }
  }
  ctx.restore();
  // exhaust: sooty diesel puffs, thicker with load, and a fat cough right after each blow
  if (e <= 0) return;
  const ox = sx - size / 2 + (kx + 1) * p, oy = sy - size / 2 + (ky - 1) * p, u = Math.max(1.5, p * 1.6), n = 4 + Math.round(e * 4);
  for (let k = 0; k < n; k++) {
    const f = (game.time * 0.5 + v * 3 + k / n) % 1, s = u * (1 + f * 3.4);
    const r = Math.round(30 + f * 85), g = Math.round(28 + f * 78), bl = Math.round(26 + f * 70);
    const a = (0.65 + 0.3 * e) * Math.pow(1 - f, 0.6) * Math.min(1, f * 8);
    const px2 = ox + Math.sin(f * 6 + v * 9 + k) * u + f * f * size * 0.5, py2 = oy - f * size * 0.9;
    ctx.fillStyle = `rgba(${r},${g},${bl},${a})`; ctx.fillRect(px2 - s / 2, py2 - s / 2, s, s);
    ctx.fillStyle = `rgba(${r},${g},${bl},${a * 0.65})`; ctx.fillRect(px2 - s * 0.9, py2 - s * 0.1, s * 0.55, s * 0.55);
  }
  if (after >= 0 && after < 0.7) {                               // the cough
    const k = after / 0.7, s = u * (2.2 + k * 4);
    ctx.fillStyle = `rgba(24,22,20,${0.75 * (1 - k)})`;
    ctx.fillRect(ox - s / 2 + k * u * 2, oy - k * size * 0.3 - s / 2, s, s);
    ctx.fillRect(ox - s * 0.9 + k * u * 2, oy - k * size * 0.3 - s * 0.1, s * 0.6, s * 0.6);
  }
}
// Zoomed out, a settlement is drawn as what it is: a cluster of little coloured blocks, one per house, in the same
// spots as its houses up close. Red roofs for houses, blue for apartments, pale grey for city blocks, and a bright
// block at the centre. A hamlet is a few specks; a city is a patch you can't miss. No icons to cover the map.
// roof and wall colour for each look, as its sprite
const PIXEL = {
  house: ['#d9694a', '#e8d3a8'], houseB: ['#6f97c4', '#a0683e'], houseC: ['#a8744e', '#d9c7a0'], houseD: ['#e0a93a', '#e8d3a8'],
  house2: ['#6f97c4', '#f0e2c0'], house2B: ['#a8744e', '#f0d9a8'], house2C: ['#d9694a', '#cfe3ff'],
  house3: ['#a3b4c6', '#5f6b7d'], house3B: ['#c2d0de', '#3f4857'], house3C: ['#679a5e', '#a0543c'],
  moonHouse: ['#d8d4cb', '#86817a'], moonHouseB: ['#d8d4cb', '#86817a'], moonHouseC: ['#d8d4cb', '#86817a'],
  moonHouse2: ['#d8d4cb', '#9a958b'], moonHouse2B: ['#d8d4cb', '#86817a'], moonHouse3: ['#7fb0cb', '#44708c'], moonHouse3B: ['#7fb0cb', '#44708c'],
};
const RUIN_PX = ['#4a433d', '#7a7068'];            // a wrecked house far out: dark rubble over a grey wall stub
// ---------- the far layer ----------
// Zoomed out, the towns are thousands of little houses, and building that picture every frame was most of a
// frame's work. So it's drawn into an off-screen picture a margin bigger than the screen, together with what else
// sits still out there (the middle view's building squares, the map's port, station and pad markers), and each
// frame only places that picture, moved and scaled to follow the camera. It's redrawn when the zoom settles at a
// new level, when the view slides past its margin, when the camera turns, or when a building comes or goes or a
// town grows. The settlements' own centre pixels (red while under fire) are drawn fresh on top every frame.
const FAR_MARK = 1.5;                             // below this zoom a port, station or pad is a few pixels, not an icon
// A city's levels of detail, by zoom (screen pixels per tile):
//   below 0.15         nothing: from orbit the disk is only a few pixels
//   0.15 to TOWN_DOT   one small dot in a dark shade of its country's colour: the territories are what stand out
//   TOWN_DOT to city   a pixel per house, and a pale centre pixel (the far layer: drawn once, then moved)
//   cityZoom and up    the houses' own sprites
const TOWN_DOT_BELOW = 2.5;
const FARL = { c: null, z: 0, rot: 0, tier: -1, sig: 0, dpr: 0, cw: 0, ch: 0, M: 0, ax: 0, ay: 0, at: 0, miss: false,
  tsig: 0, tAt: -1e9, zSeen: 0, zAt: 0 };
// house pixel size, its dark edge, and a settlement's centre pixel at zoom z
const housePx = z => Math.max(z * 0.82, 1.7);
// the far layer's contents, into g in screen coordinates: everything up to m pixels past the screen's edges.
// Returns true if an icon wasn't loaded yet (so it's redrawn shortly).
const farTier = z => (z >= CFG.cityZoom ? 2 : z >= FAR_MARK ? 1 : 0);
// a building in the middle view, into g: its real look at its real size, just smaller (the big plants their bodies,
// without the animation). True when drawn; false when its picture hasn't loaded yet; null when it has none.
function farSprite(g, b, z) {
  if (b.type === 'nuclear' || b.type === 'fusion') {
    if (onMoon(b.i)) return null;
    const nuke = b.type === 'nuclear', body = nuke ? nukeBody || (nukeBody = paintNukeBody()) : fusionBody || (fusionBody = paintFusionBody());
    const G = nuke ? nukeGeom(b, z) : fusionGeom(b, z), f = nuke ? G.flip : 1;
    g.save(); g.imageSmoothingEnabled = true; g.translate(G.bx, G.by); g.scale(G.p * f, G.p); g.drawImage(body, -NUKE.ox, -NUKE.oy); g.restore();
    return true;
  }
  const ruin = b.type === 'ruin', name = ruin ? ruinSprite(b) : b.type === 'pad' && RAS.padDeck ? 'pad' : skinOf(b.type, b.i), ras = RAS[name];
  if (!ras) return SHAPES[name] ? false : null;
  const S = b.type === 'pad' ? z * 4 : ruin ? z * (2.5 + settlementLevel(b) * 0.35) : Math.max(z * spriteTiles(b.type), 12), [sx, sy] = toScreen(...tileCenter(b.i));   // (never so small it can't be made out)
  g.save(); g.imageSmoothingEnabled = true; g.drawImage(ras[S * dpr > 44 ? 0 : 1], sx - S / 2, sy - S / 2, S, S); g.restore();
  return true;
}
function paintFar(g, z, m, tier, moon = false) {
  const zc = z * cam.cos, zs = z * cam.sin, hw = cw / 2, hh = ch / 2, ox = cam.x - 0.5, oy = cam.y - 0.5;   // toScreen, inlined
  const off = (sx, sy, r) => sx < -m - r || sy < -m - r || sx > cw + m + r || sy > ch + m + r;
  let miss = false;
  if (tier === 2) {                                // middle view: each building as its own sprite, shrunk (a square until it loads)
    const sq = {};
    for (const b of game.buildings) {
      if (b.type === 'settlement' || onMoon(b.i) !== moon) continue;
      const [sx, sy] = toScreen(b.i % W, (b.i / W) | 0);
      if (off(sx, sy, z * 4)) continue;
      const drawn = farSprite(g, b, z);
      if (drawn) continue;
      if (drawn === false) miss = true;
      if (b.type === 'nuclear' || b.type === 'fusion') { (sq[b.type] || (sq[b.type] = new Path2D())).rect(sx - z * 0.6, sy - z * 0.6, z * 2.2, z * 2.2); continue; }   // a landmark: bigger
      (sq[b.type] || (sq[b.type] = new Path2D())).rect(sx + z * 0.12, sy + z * 0.12, z * 0.76, z * 0.76);
    }
    for (const t in sq) { g.fillStyle = BLD_COLOR[t]; g.fill(sq[t]); }
  } else {                                         // map view: stations, ports and pads
    const edge = new Path2D(), core = {};
    for (const b of game.buildings) {
      if (b.type !== 'station' && b.type !== 'port' && b.type !== 'pad' || onMoon(b.i) !== moon) continue;
      const [sx, sy] = toScreen(...tileCenter(b.i));
      if (off(sx, sy, 10)) continue;
      if (tier === 0) {                            // far out: a dark square with a dot of its colour
        edge.rect(sx - 3.5, sy - 3.5, 7, 7);
        (core[b.type] || (core[b.type] = new Path2D())).rect(sx - 2, sy - 2, 4, 4);
        continue;
      }
      g.beginPath(); g.arc(sx, sy, 8, 0, Math.PI * 2); g.fillStyle = 'rgba(20,26,37,0.85)'; g.fill();
      if (SPR[b.type].complete) g.drawImage(SPR[b.type], sx - 8, sy - 8, 16, 16); else miss = true;
    }
    g.fillStyle = 'rgba(20,26,37,0.9)'; g.fill(edge);
    for (const t in core) { g.fillStyle = BLD_COLOR[t]; g.fill(core[t]); }
  }
  if (z < 0.15) return miss;                       // from orbit the whole disk is only a few pixels
  if (z < TOWN_DOT_BELOW) return miss;             // far out a town is a dot, drawn fresh each frame (drawTownCentres)
  // Every house goes into one shape per colour, filled once at the end: a handful of fills instead of
  // two rectangles and two colour changes per house.
  const px = housePx(z), edge = px >= 4 ? 1 : 0.5, edges = new Path2D(), fills = {};
  const fill = c => fills[c] || (fills[c] = new Path2D());
  for (const b of game.buildings) {
    const ruin = b.type === 'ruin';
    if (b.type !== 'settlement' && !ruin || onMoon(b.i) !== moon) continue;
    const dx = b.i % W - ox, dy = ((b.i / W) | 0) - oy;
    if (!moon && off(dx * zc - dy * zs + hw, dx * zs + dy * zc + hh, 60)) continue;
    for (const h of sprawlOf(b)) {                 // a house: its roof on top, its wall below
      if (ruin && hash2(h.x, h.y, 76) >= 0.8) continue;   // (a ruined city: some of its houses are gone altogether)
      let sx, sy;
      if (moon) { [sx, sy] = toScreen(h.x + 0.5, h.y + 0.5); sx -= px / 2; sy -= px / 2; }
      else { const ex = h.x - ox, ey = h.y - oy; sx = ex * zc - ey * zs + hw - px / 2; sy = ex * zs + ey * zc + hh - px / 2; }
      const c = ruin ? RUIN_PX : h.c || (h.c = PIXEL[lookOf(h)]), r = Math.round(px * 0.45);
      edges.rect(sx - edge, sy - edge, px + edge * 2, px + edge * 2);
      fill(c[0]).rect(sx, sy, px, r); fill(c[1]).rect(sx, sy + r, px, px - r);
    }
  }
  g.fillStyle = 'rgba(20,26,37,0.85)'; g.fill(edges);
  for (const c in fills) { g.fillStyle = c; g.fill(fills[c]); }
  return miss;
}
// what the far layer shows: which buildings stand where (checked every frame: a new building shows at once)...
function farSig() {
  let h = game.buildings.length;
  for (const b of game.buildings) h = (Math.imul(h, 31) + b.i * 13 + b.type.length * 7 + b.type.charCodeAt(0)) | 0;
  return h;
}
// ...and how big each town has grown (a few times a second)
function townSig() {
  let h = 0;
  for (const b of game.buildings) if (b.type === 'settlement') { sprawlOf(b); h = (Math.imul(h, 31) + b._n * 5 + b._lvl) | 0; }
  return h;
}
function drawFar(z) {
  const now = performance.now(), rot = cam.rot || 0, tier = farTier(z);
  if (z !== FARL.zSeen) { FARL.zSeen = z; FARL.zAt = now; }
  if (now - FARL.tAt > 300) { FARL.tsig = townSig(); FARL.tAt = now; }
  const sig = (Math.imul(farSig(), 7) + FARL.tsig) | 0;
  let r = z / FARL.z, px = 0, py = 0;
  let ok = FARL.c && FARL.dpr === dpr && FARL.cw === cw && FARL.ch === ch && FARL.rot === rot && FARL.tier === tier
    && (FARL.sig === sig || now - FARL.at < 250)   // (with a lot being built, at most four redraws a second)
    && !(FARL.miss && now - FARL.at > 250)
    && !(r !== 1 && now - FARL.zAt > 120);         // the zoom has settled at a new level: redraw it sharp
  if (ok) {                                        // (mid-zoom the picture is stretched, until the zoom stops)
    [px, py] = toScreenRaw(FARL.ax, FARL.ay);
    const w = FARL.c.width / dpr * r, h = FARL.c.height / dpr * r;
    ok = r > 0.4 && r < 2 && px <= 0.5 && py <= 0.5 && px + w >= cw - 0.5 && py + h >= ch - 0.5;
  }
  if (!ok) {
    const M = Math.round(Math.max(cw, ch) * 0.25), w = Math.ceil((cw + 2 * M) * dpr), h = Math.ceil((ch + 2 * M) * dpr);
    if (!FARL.c) FARL.c = document.createElement('canvas');
    const g = FARL.c.getContext('2d');
    if (FARL.c.width !== w || FARL.c.height !== h) { FARL.c.width = w; FARL.c.height = h; }
    else { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); }
    g.setTransform(dpr, 0, 0, dpr, M * dpr, M * dpr);
    FARL.miss = paintFar(g, z, M, tier);
    [FARL.ax, FARL.ay] = toWorldRaw(-M, -M);
    Object.assign(FARL, { z, rot, tier, sig, dpr, cw, ch, M, at: now });
    r = 1; px = -M; py = -M;
  }
  const smooth = ctx.imageSmoothingEnabled;
  if (r === 1) { px = Math.round(px * dpr) / dpr; py = Math.round(py * dpr) / dpr; ctx.imageSmoothingEnabled = false; }   // pixel for pixel
  ctx.drawImage(FARL.c, px, py, FARL.c.width / dpr * r, FARL.c.height / dpr * r);
  ctx.imageSmoothingEnabled = smooth;
  drawTownCentres(z);
}
// a town's dot far out: its country's colour, darkened, so it sits quietly on its own territory
function townDotCol(i) {
  const c = owner[i] ? playerCol(owner[i] - 1) : aiOf[i] ? game.nations[aiOf[i] - 1].col : [110, 110, 110];
  return `rgb(${(c[0] * 0.4) | 0},${(c[1] * 0.4) | 0},${(c[2] * 0.4) | 0})`;
}
// Each settlement on top of the far layer. Far out: a small dot (a little bigger for bigger cities), red and
// blinking while it's being shelled. Closer: its centre pixel on top of its houses, pale gold or red.
// Everyone's missile and nuclear silos, zoomed out: a small dark disc ringed in the owner's colour, with a rocket
// (missile silo) or the radiation sign (nuclear silo). From the zoom where the buildings stop showing their own
// pictures down to about when most of the world is on screen; then they fade, gone by SILO_ICON.gone, so the whole
// world isn't covered in them. Screen-only.
const SILO_ICON = { gone: 0.85, full: 1.35, merge: 26 };   // merge: silos closer than this many pixels share an icon
function siloSymMissile(g, r) {                    // a rocket pointing up: white body, red nose and fins, a flame
  g.save(); g.scale(r / 10, r / 10);
  g.fillStyle = '#f4f6f8'; g.strokeStyle = '#1b1f26'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(0, -8.5); g.quadraticCurveTo(3, -5, 2.6, 1); g.lineTo(2.6, 5); g.lineTo(-2.6, 5); g.lineTo(-2.6, 1); g.quadraticCurveTo(-3, -5, 0, -8.5); g.fill(); g.stroke();
  g.fillStyle = '#d64045'; g.beginPath(); g.moveTo(0, -8.5); g.quadraticCurveTo(1.9, -6.6, 2.2, -4.6); g.lineTo(-2.2, -4.6); g.quadraticCurveTo(-1.9, -6.6, 0, -8.5); g.fill();
  g.beginPath(); g.moveTo(2.6, 1.5); g.lineTo(5.5, 6.5); g.lineTo(2.6, 5); g.closePath(); g.moveTo(-2.6, 1.5); g.lineTo(-5.5, 6.5); g.lineTo(-2.6, 5); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#ffb347'; g.beginPath(); g.moveTo(-1.6, 5.4); g.lineTo(0, 8.8); g.lineTo(1.6, 5.4); g.fill();
  g.restore();
}
function siloSymNuke(g, r) {                       // the radiation sign, black on yellow
  g.fillStyle = '#f2c14e'; g.beginPath(); g.arc(0, 0, r * 0.86, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#1d2126'; const R = r * 0.78, a = R * 0.22;
  for (let k = 0; k < 3; k++) {
    const t0 = -Math.PI / 2 + k * 2 * Math.PI / 3 - Math.PI / 6, t1 = t0 + Math.PI / 3;
    g.beginPath(); g.arc(0, 0, R, t0, t1); g.arc(0, 0, a * 1.35, t1, t0, true); g.fill();
  }
  g.beginPath(); g.arc(0, 0, a, 0, Math.PI * 2); g.fill();
}
// Players build silos in clumps, so silos of one owner and one kind that sit close together on screen share one
// icon with a count in its corner. Grouped in tiles (radius SILO_ICON.merge pixels at this zoom), so turning or
// sliding the view changes nothing; the groups are worked out again only when the zoom moves by about a tenth,
// a silo comes, goes or changes hands, or every couple of seconds.
const SILO_GROUPS = { zb: NaN, sig: 0, at: -1e9, list: [] };
function siloGroups(z) {
  const G = SILO_GROUPS, zb = Math.round(Math.log(z) / Math.log(1.1)), now = performance.now();
  let sig = 0;
  const silos = [];
  for (const b of game.buildings) {
    if (b.type !== 'silo' && b.type !== 'nuke') continue;
    const who = owner[b.i] ? owner[b.i] : aiOf[b.i] ? -aiOf[b.i] : 0;
    if (!who) continue;
    silos.push({ b, who });
    sig = (Math.imul(sig, 31) + b.i * 7 + who * 13 + b.type.length) | 0;
  }
  if (zb === G.zb && sig === G.sig && now - G.at < 2000) return G.list;
  const R = SILO_ICON.merge / Math.pow(1.1, zb), R2 = R * R, list = [];
  for (const { b, who } of silos) {
    const [x, y] = tileCenter(b.i);
    let g = null;
    for (const o of list) if (o.who === who && o.type === b.type && (o.x - x) ** 2 + (o.y - y) ** 2 <= R2) { g = o; break; }
    if (g) { g.sx += x; g.sy += y; g.n++; g.x = g.sx / g.n; g.y = g.sy / g.n; }
    else list.push({ who, type: b.type, x, y, sx: x, sy: y, n: 1 });
  }
  // an owner's missile group and nuke group on the same spot: pushed apart so both icons show
  for (const m of list) if (m.type === 'silo') for (const k of list) {
    if (k.type !== 'nuke' || k.who !== m.who) continue;
    let dx = k.x - m.x, dy = k.y - m.y, d = Math.hypot(dx, dy);
    if (d >= R * 0.9) continue;
    if (d < 1e-6) { dx = 1; dy = 0; d = 1; }
    const push = (R * 0.9 - d) / 2 / d;
    k.x += dx * push; k.y += dy * push; m.x -= dx * push; m.y -= dy * push;
  }
  G.zb = zb; G.sig = sig; G.at = now; G.list = list;
  return list;
}
// Your buildings short of power: a big lightning bolt standing on top of each machine (and beside each city's tower),
// so a new player can't miss it. Amber: getting some of the power it needs. Red, softly pulsing and bobbing: next to
// none. Shown from the middle view in. Drawing only.
function drawLowPower(z) {
  if (z < CFG.cityZoom * 0.5) return;
  const t = performance.now() / 1000, beat = 0.5 + 0.5 * Math.sin(t * 5);
  for (const b of game.buildings) {
    const city = b.type === 'settlement';
    if (!city && !(CFG.buildings[b.type]?.use > 0)) continue;
    if (!owner[b.i]) continue;
    const c = countryAt(b.i);
    if (!c || c.player !== ME) continue;
    const L = lowPowerOf(b, c);
    if (!L) continue;
    const [cx, cy] = toScreen(...tileCenter(b.i));
    const red = L.f < 0.05, h = city ? clamp(z * 0.9, 20, 40) : clamp(z * 1.25, 26, 56);
    const sx = city ? cx - Math.max(12, z * (0.75 + cityLevel(b) * 0.12)) : cx;
    // a machine's bolt stands on its roof, or on its hit-point bar when that shows
    const foot = b.dmg && z >= CFG.cityZoom ? z * 0.95 + 4 : z * spriteTiles(b.type) * 0.45;
    const sy = (city ? cy - Math.max(9, z * (0.9 + cityLevel(b) * 0.12)) : cy - foot - h * 0.5)
      - (red ? beat * h * 0.08 : 0);              // red: a little bob
    if (sx < -h || sy < -h || sx > cw + h || sy > ch + h) continue;
    const k = h / 2 * (red ? 1 + beat * 0.08 : 1), col = red ? '#ff3b30' : '#ffc233';
    ctx.save(); ctx.translate(sx, sy);
    ctx.beginPath();                               // the bolt
    ctx.moveTo(0.22 * k, -1 * k); ctx.lineTo(-0.62 * k, 0.12 * k); ctx.lineTo(-0.06 * k, 0.12 * k);
    ctx.lineTo(-0.26 * k, 1 * k); ctx.lineTo(0.62 * k, -0.18 * k); ctx.lineTo(0.06 * k, -0.18 * k); ctx.closePath();
    ctx.shadowColor = red ? 'rgba(255,40,30,0.9)' : 'rgba(255,190,40,0.7)'; ctx.shadowBlur = red ? 6 + beat * 8 : 6;
    ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(14,16,22,0.95)'; ctx.lineWidth = Math.max(3, k * 0.22); ctx.stroke();
    ctx.shadowBlur = 0; ctx.fillStyle = col; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = Math.max(1, k * 0.06); ctx.stroke();
    ctx.restore();
  }
}
function drawSiloIcons(z) {
  const A = SILO_ICON, alpha = clamp((z - A.gone) / (A.full - A.gone), 0, 1);
  if (alpha <= 0) return;
  const s = 9 + clamp((z - A.full) / (CFG.cityZoom - A.full), 0, 1) * 3;   // a little bigger as you come in
  ctx.save(); ctx.globalAlpha = alpha;
  for (const g of siloGroups(z)) {
    const c = g.who > 0 ? playerCol(g.who - 1) : game.nations[-g.who - 1]?.col;
    if (!c) continue;
    const [sx, sy] = toScreen(g.x, g.y);
    if (sx < -2 * s || sy < -2 * s || sx > cw + 2 * s || sy > ch + 2 * s) continue;
    ctx.save(); ctx.translate(sx, sy);
    ctx.fillStyle = 'rgba(12,16,24,0.92)'; ctx.beginPath(); ctx.arc(0, 0, s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgb(${c[0]},${c[1]},${c[2]})`; ctx.lineWidth = s * 0.26; ctx.beginPath(); ctx.arc(0, 0, s * 0.84, 0, Math.PI * 2); ctx.stroke();
    if (g.type === 'nuke') siloSymNuke(ctx, s * 0.66); else siloSymMissile(ctx, s * 0.66);
    if (g.n > 1) {                                 // how many silos this icon stands for, in its top-right corner
      const t = String(g.n), fs = Math.round(s * 0.95), bx = s * 0.8, by = -s * 0.8;
      ctx.font = `800 ${fs}px 'Segoe UI', Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = Math.max(fs * 1.25, ctx.measureText(t).width + fs * 0.6), h = fs * 1.25;
      ctx.fillStyle = '#f4f6f8'; ctx.strokeStyle = 'rgba(12,16,24,0.95)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(bx - w / 2, by - h / 2, w, h, h / 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#141820'; ctx.fillText(t, bx, by + fs * 0.05);
    }
    ctx.restore();
  }
  ctx.restore();
}
function drawTownCentres(z) {
  if (z < 0.15) return;
  const zc = z * cam.cos, zs = z * cam.sin, hw = cw / 2, hh = ch / 2, ox = cam.x - 0.5, oy = cam.y - 0.5;
  const dots = z < TOWN_DOT_BELOW, hit = new Path2D(), byCol = {};
  const px = housePx(z), edge = px >= 4 ? 1 : 0.5, cs = px * 1.5, cEdges = new Path2D(), cCalm = new Path2D();
  const dent = new Path2D();                       // damaged cities: the hit points they've lost, dark red from the top
  const ruins = new Path2D(), cracks = new Path2D();   // ruins: a dark, broken square (from close up: their sprite)
  for (const b of game.buildings) {
    if (b.type === 'ruin') {
      if (!dots && z >= CFG.cityZoom) continue;
      const dx = b.i % W - ox, dy = ((b.i / W) | 0) - oy;
      let cx = dx * zc - dy * zs + hw, cy = dx * zs + dy * zc + hh;
      if (onMoon(b.i)) [cx, cy] = toScreen(b.i % W + 0.5, ((b.i / W) | 0) + 0.5);
      if (cx < -20 || cy < -20 || cx > cw + 20 || cy > ch + 20) continue;
      const d = dots ? clamp(2 + z * 0.8 + (cityLevel(b) - 1) * 0.4, 2.5, 5) : cs * 1.25, x = Math.round(cx - d / 2), y = Math.round(cy - d / 2);
      ruins.rect(x, y, d, d);
      if (d >= 4) { cracks.moveTo(x + d * 0.15, y + d * 0.2); cracks.lineTo(x + d * 0.5, y + d * 0.55); cracks.lineTo(x + d * 0.4, y + d * 0.9); cracks.moveTo(x + d * 0.5, y + d * 0.55); cracks.lineTo(x + d * 0.88, y + d * 0.4); }
      continue;
    }
    if (b.type !== 'settlement') continue;
    const dx = b.i % W - ox, dy = ((b.i / W) | 0) - oy;
    let cx = dx * zc - dy * zs + hw, cy = dx * zs + dy * zc + hh;
    if (onMoon(b.i)) [cx, cy] = toScreen(b.i % W + 0.5, ((b.i / W) | 0) + 0.5);
    if (cx < -20 || cy < -20 || cx > cw + 20 || cy > ch + 20) continue;
    if (dots) {
      const d = clamp(1.6 + z * 0.8 + (cityLevel(b) - 1) * 0.4, 2, 4.5), x = Math.round(cx - d / 2), y = Math.round(cy - d / 2);
      if (underFire(b)) hit.rect(x - 0.5, y - 0.5, d + 1, d + 1);
      else {
        const k = owner[b.i] * 1000 + aiOf[b.i];   // (its colour, worked out again only when the city changes hands)
        if (b._dk !== k) { b._dk = k; b._dc = townDotCol(b.i); }
        (byCol[b._dc] || (byCol[b._dc] = new Path2D())).rect(x, y, d, d);
      }
      if (b.harm > 0.02) dent.rect(x - 0.5, y - 0.5, d + 1, (d + 1) * Math.max(0.35, b.harm));
      continue;
    }
    const sx = cx - cs / 2, sy = cy - cs / 2;
    cEdges.rect(sx - edge, sy - edge, cs + edge * 2, cs + edge * 2); (underFire(b) ? hit : cCalm).rect(sx, sy, cs, cs);
    if (b.harm > 0.02) dent.rect(sx, sy, cs, cs * b.harm);
  }
  ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(20,16,14,0.95)'; ctx.stroke(ruins);
  ctx.fillStyle = '#5a524b'; ctx.fill(ruins);
  ctx.strokeStyle = '#211b18'; ctx.stroke(cracks);
  if (dots) {
    for (const c in byCol) { ctx.fillStyle = c; ctx.fill(byCol[c]); }
    ctx.fillStyle = `rgba(255,122,107,${0.6 + 0.4 * Math.sin(performance.now() / 160)})`; ctx.fill(hit);
    ctx.fillStyle = 'rgba(110,22,18,0.85)'; ctx.fill(dent);
    return;
  }
  ctx.fillStyle = 'rgba(20,26,37,0.85)'; ctx.fill(cEdges);
  ctx.fillStyle = '#f2d98a'; ctx.fill(cCalm);
  ctx.fillStyle = '#ff7a6b'; ctx.fill(hit);
  ctx.fillStyle = 'rgba(110,22,18,0.9)'; ctx.fill(dent);
}
function reachRing(i, color, z, dash = [7, 6], R = CFG.settlement.reach) {
  const [sx, sy] = toScreen(...tileCenter(i));
  ctx.beginPath(); ctx.arc(sx, sy, (R + 0.5) * z, 0, Math.PI * 2);
  ctx.setLineDash(dash); ctx.lineWidth = 1.8; ctx.strokeStyle = color; ctx.stroke(); ctx.setLineDash([]);
}
// Many overlapping range circles drawn as ONE shape: the area they cover together, filled once, and only the
// outer edge stroked (each circle's arcs that no other circle covers). circles = [[sx, sy, r], ...] on screen.
function unionRings(circles, { color, dash = [7, 6], width = 1.8, fill = null }) {
  const C = [], pad = width + 40;                  // (room for the screen shake)
  for (const c of circles) {
    const [x, y, r] = c;
    if (r <= 0 || x + r < -pad || y + r < -pad || x - r > cw + pad || y - r > ch + pad) continue;   // wholly off screen: it can only hide arcs that are off screen too
    if (Math.hypot(Math.max(x, cw - x), Math.max(y, ch - y)) + pad < r) {   // covers the whole screen: no edge on it
      if (fill) { ctx.fillStyle = fill; ctx.fillRect(-pad, -pad, cw + 2 * pad, ch + 2 * pad); }
      return;
    }
    if (!C.some(o => Math.abs(o[0] - x) < 0.5 && Math.abs(o[1] - y) < 0.5 && Math.abs(o[2] - r) < 0.5)) C.push(c);
  }
  if (!C.length) return;
  if (fill) {                                      // all arcs wound the same way: the nonzero rule fills the union once
    ctx.beginPath();
    for (const [x, y, r] of C) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); }
    ctx.fillStyle = fill; ctx.fill();
  }
  const TAU = Math.PI * 2;
  ctx.beginPath();
  C.forEach(([x, y, r], k) => {
    const cov = [];                                // the angles of this circle that lie inside another one
    for (let j = 0; j < C.length; j++) {
      if (j === k) continue;
      const [x2, y2, r2] = C[j], d2 = (x2 - x) ** 2 + (y2 - y) ** 2;
      if (d2 >= (r + r2) ** 2) continue;           // apart
      const d = Math.sqrt(d2);
      if (d + r <= r2) return;                     // swallowed whole by a bigger circle: no edge of its own
      if (d + r2 <= r) continue;                   // the other one sits inside this one
      const mid = Math.atan2(y2 - y, x2 - x), half = Math.acos(clamp((r * r + d * d - r2 * r2) / (2 * r * d), -1, 1));
      let a = ((mid - half) % TAU + TAU) % TAU, b = a + 2 * half;
      if (b > TAU) { cov.push([a, TAU], [0, b - TAU]); } else cov.push([a, b]);
    }
    cov.sort((p, q) => p[0] - q[0]);
    let at = 0;
    const open = [];
    for (const [a, b] of cov) { if (a > at) open.push([at, a]); at = Math.max(at, b); }
    if (at < TAU) open.push([at, TAU]);
    // join the piece that ends at 2pi with the one that starts at 0, so a gap-free arc isn't split at the seam
    if (open.length > 1 && open[0][0] === 0 && open[open.length - 1][1] === TAU) { const last = open.pop(); open[0] = [last[0], TAU + open[0][1]]; }
    for (const [a, b] of open) if (b - a > 1e-3) { ctx.moveTo(x + r * Math.cos(a), y + r * Math.sin(a)); ctx.arc(x, y, r, a, b); }
  });
  ctx.setLineDash(dash); ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke(); ctx.setLineDash([]);
}
const ringAt = (i, R, z) => { const [sx, sy] = toScreen(...tileCenter(i)); return [sx, sy, (R + 0.5) * z]; };
// placing a settlement: the land your cities protect, the village's own zone in green, or in red with the city it's
// too close to (and how far away from it it has to be)
function drawReachPreview(i, z) {
  unionRings(allCities().filter(b => owner[b.i]).map(b => ringAt(b.i, zoneOf(b), z)), { color: 'rgba(255,255,255,0.28)', dash: [3, 7] });
  const near = crowdingCity(i);
  if (near) reachRing(near.i, '#ff7a6b', z, [4, 5], CFG.settlement.spacing);
  reachRing(i, near ? '#ff7a6b' : '#7bd389', z, [7, 6], CFG.settlement.levels[0].zone);
}
// placing a collector: deposit tiles it would work in green, tiles another collector already works in grey
function drawHarvestPreview(i, type, z) {
  const cid = sideOf(i), kinds = HARVESTS[type], upgrade = type === 'rig' && !!building[i];
  if (owner[i] && z >= 1.5) eachInReach(i, t => {
    if (!harvestable(t, cid, kinds)) return;
    const [sx, sy] = toScreen(t % W, (t / W) | 0);
    ctx.fillStyle = isHarvested(t) && !upgrade ? 'rgba(150,158,170,0.45)' : 'rgba(123,211,137,0.45)';
    ctx.fillRect(sx, sy, z + 0.5, z + 0.5);
  }, CFG.collectorReach);
  reachRing(i, '#7bd389', z, [5, 5], CFG.collectorReach);
}
// pointing at (or near) a settlement shows what it is and how many people live there; nothing is written on it otherwise
function drawSettlementHover(z) {
  if (!mouse.in || mouse.down >= 0 || pointingAtBody()) return;
  let best = null, bd = Math.max(20, z * 1.8);
  for (const b of game.buildings) {
    if (b.type !== 'settlement') continue;
    const [sx, sy] = toScreen(...tileCenter(b.i)), d = Math.hypot(sx - mouse.x, sy - mouse.y);
    if (d < bd) { bd = d; best = { b, sx, sy }; }
  }
  if (!best) return;
  const b = best.b, foe = nationAt(b.i), who = foe || countryAt(b.i), cap = settlementCap(b), pop = b.pop || 0;
  const r = ringGeom(b, z)[2] + 2;                 // just below the ring the pointer puts round it
  const pw = !foe && owner[b.i] && poweredHousing(cityLevel(b)) > 0 ? ` (${Math.round(poweredShare(who) * 100)}% powered)` : '';
  if (z >= CFG.cityZoom * 0.5 && b !== inspected) reachRing(b.i, foe ? foe.hex : 'rgba(242,193,78,0.7)', z, [5, 6], zoneOf(b));   // the land it protects
  pill(best.sx, best.sy + r + 16, `${cityName(b)}${pw} · ${fmtNum(pop)} / ${Math.round(cap)} people${b.harm > 0.005 ? ` · ${hpText(b)} hit points` : ''}${underFire(b) ? ` · under attack, not growing (${fireLeft(b)}s)` : ''}`, { dot: foe ? foe.hex : OWN_HEX, size: 11 });
}
// ---------- pointing and picking: a ring glides to whatever you point at; clicking one of yours opens its card ----------
// Anything can be picked: a building, a truck or boat you drove out, a train or cargo ship on its route, a bridge.
const kindOf = o => !o ? null : o.rival ? 'rival' : o.orbital ? 'orbital' : o.type ? 'building' : o.throttle !== undefined ? 'flight' : o.trail && o.kit ? 'exp' : o.path && o.dir !== undefined ? 'link' : o.tiles && o.s !== undefined ? 'bridge' : null;
const expSize = () => clamp(cam.zoom * 2.6, 26, 60);
// what's at a screen point: a vehicle first (they move over everything), then the building on the tile (zoomed in,
// or a station/port/pad icon from far out), then a bridge under the pointer, else the nearest settlement within reach
function pickAt(x, y) {
  const z = cam.zoom, [wx, wy] = toWorld(x, y), tx = Math.floor(wx), ty = Math.floor(wy);
  const near = (p, r, f = toScreen) => { const [sx, sy] = f(p[0], p[1]); return Math.hypot(sx - x, sy - y) < r; };
  for (const st of game.orbitals) if (near(shownOrbit(st), stationSize(st, z) * 0.6, toScreenRaw)) return st;
  for (const f of game.flights) if (!f.done && near(shownFlight(f), Math.max(rocketSize(z) * 0.6, (f.player ?? 0) === ME ? 24 : 0), toScreenRaw)) return f;
  for (const e of game.expeditions) if (!e.auto && !e.done && near(shownPos(e), expSize() * 0.55)) return e;
  // (a supply shuttle waiting on its home pad isn't picked: the pad under it is, whose card has the shuttle's controls)
  if (z >= 1) for (const L of game.links) if (!shuttleGrounded(L) && near(vehiclePos(L), Math.max(10, z * 1.1))) return L;
  // a station: its hall as drawn (beside the track), not the track tile it stands on
  const halls = z >= CFG.detailZoom && !!RAS.stationHouse;
  if (halls) for (const b of game.buildings) if (b.type === 'station' && onStationHall(b, z, x, y)) return b;
  if (inb(tx, ty)) {
    const t = idx(tx, ty);
    if (building[t] && building[t] !== BLD_CODE.settlement && !(halls && building[t] === BLD_CODE.station)) {
      const b = buildingAt(t);
      if (b && (z >= CFG.cityZoom || b.type === 'station' || b.type === 'port' || b.type === 'pad')) return b;
    }
  }
  // on a touch screen a fingertip covers more than a tile: a station, port or pad near the tap counts
  if (TOUCH) {
    let hit = null, hd = Math.max(26, z * 0.9);
    for (const b of game.buildings) {
      if (b.type !== 'station' && b.type !== 'port' && b.type !== 'pad') continue;
      const [sx, sy] = toScreen(...tileCenter(b.i)), d = Math.hypot(sx - x, sy - y);
      if (d < hd) { hd = d; hit = b; }
    }
    if (hit) return hit;
  }
  // a nuclear plant: anywhere on it as drawn (its towers and dome stand inland of the tile it's on)
  if (z >= CFG.detailZoom) for (const b of game.buildings) if (b.type === 'nuclear' && onNuke(b, z, x, y) || b.type === 'fusion' && onFusion(b, z, x, y)) return b;
  // a bridge: anywhere on its deck as drawn (a straight span from shore to shore), not only the stair of water
  // tiles it was traced through, which a diagonal deck only half covers
  if (z >= 0.5) for (const br of game.bridges) {
    const [ax, ay] = toScreen(...tileCenter(br.s)), [bx, by] = toScreen(...tileCenter(br.b));
    const vx = bx - ax, vy = by - ay, L2 = vx * vx + vy * vy || 1, u = ((x - ax) * vx + (y - ay) * vy) / L2;
    if (u < 0.04 || u > 0.96) continue;            // the shores themselves are land, not the bridge
    if (Math.hypot(x - (ax + vx * u), y - (ay + vy * u)) < Math.max(8, z * 0.65)) return br;
  }
  let best = null, bd = Math.max(18, z * 1.6);
  for (const b of game.buildings) {
    if (b.type !== 'settlement') continue;
    const [sx, sy] = toScreen(...tileCenter(b.i)), d = Math.hypot(sx - x, sy - y);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}
const buildingNear = (x, y) => { const o = pickAt(x, y); return kindOf(o) === 'building' ? o : null; };
// what the mouse is pointing at right now (nothing while you build, aim, paste, drag or drive)
const pointedAt = () => !mouse.in || mouse.dragged || mouse.down >= 0 || game.tool || game.aiming || blueprint || game.driving
  || pointingAtBody() ? null : pickAt(mouse.x, mouse.y);
// far out (your world is one small disk) or over a moon or planet, the pointer is about that body: nothing on the
// ground lights up as well, so only one ring and one label show at a time
const pointingAtBody = () => cam.zoom < WORLD_LOCK_ZOOM || !!bodyUnder(...toWorld(mouse.x, mouse.y));
// is it still there (and still yours)?
function stillThere(o) {
  switch (kindOf(o)) {
    case 'building': return building[o.i] && buildingAt(o.i) === o && owner[o.i];
    case 'exp': return game.expeditions.includes(o) && !o.done;
    case 'flight': return game.flights.includes(o) && !o.done;
    case 'orbital': return game.orbitals.includes(o);
    case 'link': return game.links.includes(o);
    case 'bridge': return game.bridges.includes(o);
    case 'rival': return sideAlive(o.rival);
  }
  return false;
}
const mineOf = o => {                              // routes and bridges are anyone's to look at; buildings and vehicles only yours
  const k = kindOf(o);
  if (k === 'orbital') return stationPlayer(o) === ME;
  return k === 'building' ? asPlayer(ME, () => isMine(o.i)) : k === 'exp' || k === 'flight' ? (o.player ?? 0) === ME : true;
};
let inspected = null;                              // whatever's card is open
const ringFx = { hover: { x: 0, y: 0, r: 0, a: 0, b: null }, sel: { x: 0, y: 0, r: 0, a: 0, b: null }, t: performance.now() };
// where something's ring sits (world) and how big it is (pixels)
function ringGeom(o, z) {
  switch (kindOf(o)) {
    case 'rival': {                                // a rival: a ring on its biggest country's middle
      const s = o.rival, big = s[0] === 'n' ? game.nations[+s.slice(1)] : myCountries(+s.slice(1)).reduce((a, c) => (!a || c.tiles > a.tiles ? c : a), null);
      return big ? [big.lx, big.ly, clamp(Math.sqrt(big.tiles) * z * 0.5, 24, 120)] : [0, 0, 0];
    }
    case 'exp': { const [x, y] = shownPos(o); return [x, y, expSize() * 0.68]; }
    case 'flight': { const [x, y] = shownFlight(o); return [x, y, clamp(z * 2.4, 18, 64) * 0.8]; }
    case 'orbital': { const [x, y] = shownOrbit(o); return [x, y, stationSize(o, z) * 0.72]; }
    case 'link': { const [x, y] = vehiclePos(o); return [x, y, o.kind === 'sea' ? Math.max(14, z * 1.1) : Math.max(12, z * 1.3)]; }
    case 'bridge': {
      const [ax, ay] = tileCenter(o.s), [bx, by] = tileCenter(o.b);
      return [(ax + bx) / 2, (ay + by) / 2, Math.max(14, Math.hypot(bx - ax, by - ay) * z * 0.5 + z * 0.6)];
    }
  }
  const [cx, cy] = tileCenter(o.i);
  if (o.type === 'nuclear' && z >= CFG.detailZoom) { const G = nukeGeom(o, z); return [...toWorld(G.bx, G.by - 24 * G.p), 52 * G.p]; }
  if (o.type === 'fusion' && z >= CFG.detailZoom) { const G = fusionGeom(o, z); return [...toWorld(G.bx, G.by - 40 * G.p), 46 * G.p]; }
  if (o.type === 'station' && z >= CFG.detailZoom && RAS.stationHouse) { const G = stationGeom(o, z, popScale(o)); return [...toWorld(G.hx, G.hy - G.u * 0.2), Math.max(0.8 * z, 12)]; }
  if (o.type !== 'settlement') return [cx, cy, Math.max(0.8 * z, 12)];
  const lvl = settlementLevel(o);
  return [cx, cy - 0.15, z >= CFG.cityZoom ? Math.max((1.3 + lvl * 0.22) * z, 16) : 15 + lvl * 3];
}
// ease a ring toward its target: it slides from one thing to the next, follows a moving one, and fades in and out
function stepRing(R, o, dt, z) {
  const k = 1 - Math.exp(-dt * 18);
  if (o) {
    const [x, y, r] = ringGeom(o, z), [ax, ay] = toScreen(R.x, R.y), [bx, by] = toScreen(x, y);
    const fresh = !R.b || R.a < 0.05, moving = ['exp', 'link', 'flight', 'orbital'].includes(kindOf(o));
    if (fresh || Math.hypot(ax - bx, ay - by) > 260) { R.x = x; R.y = y; if (fresh) R.r = r * 0.7; }   // far away: just appear there
    else if (moving && R.b === o) { R.x = x; R.y = y; }   // stay on a moving vehicle
    else { R.x += (x - R.x) * k; R.y += (y - R.y) * k; }
    R.r += (r - R.r) * k; R.a += (1 - R.a) * k; R.b = o;
  } else { R.a -= R.a * k; R.r *= 1 + 0.4 * dt; if (R.a < 0.01) { R.a = 0; R.b = null; } }
}
// the gliding ring, drawn in the one dashed-circle look (dashRing): picked things a little bolder, with marching dashes
function drawRing(R, col, spin, sel) {
  if (R.a < 0.01) return;
  const [sx, sy] = toScreen(R.x, R.y);
  dashRing(sx, sy, R.r, `rgb(${col[0]},${col[1]},${col[2]})`, { alpha: R.a * (sel ? 1 : 0.9), width: sel ? 2.4 : 2, march: spin * 8 });
}
function drawRings(z) {
  const now = performance.now(), dt = Math.min(0.1, (now - ringFx.t) / 1000);
  ringFx.t = now;
  if (inspected && !stillThere(inspected)) inspect(null);
  const hb = pointedAt();
  stepRing(ringFx.sel, inspected && inspected !== game.driving ? inspected : null, dt, z);   // (what you drive wears no ring)
  stepRing(ringFx.hover, hb && hb !== inspected && hb !== game.flying && hb !== game.driving ? hb : null, dt, z);
  drawRing(ringFx.sel, [242, 193, 78], 0.7, true);
  const foe = ringFx.hover.b && !mineOf(ringFx.hover.b);
  drawRing(ringFx.hover, foe ? [255, 122, 107] : [242, 193, 78], 0, false);
}
// open (or close, with null) a card
function inspect(o) {
  if (o && o.rival && o !== inspected) { o.wasAt = undefined; o.sentAt = 0; o.calmUntil = 0; }   // (a rival's card starts fresh)
  inspected = kindOf(o) === 'flight' ? null : o;   // a rocket has its own readout while you fly it
  updateInspect();
  if (inspected && innerWidth <= 760) keepAboveCard(inspected);
}
// phones: the card covers the bottom of the screen; if what you tapped is under it, slide the map up so it shows above the card
function keepAboveCard(o) {
  const p = Number.isInteger(o.i) ? [o.i % W + 0.5, ((o.i / W) | 0) + 0.5] : Number.isFinite(o.x) && Number.isFinite(o.y) ? [o.x, o.y] : null;
  if (!p) return;
  const top = $('inspect').getBoundingClientRect().top, sy = toScreen(p[0], p[1])[1];
  if (sy < top - 30) return;
  const want = ($('topbar').offsetHeight + top) / 2;   // halfway between the top bar and the card
  flyCam(cam.x, cam.y + (sy - want) / cam.zoom, cam.zoom, 0.35);
}
const resWord = r => (r === 'helium' ? 'helium-3' : r);   // a resource as players read it
const secs = s => s >= 60 ? `${Math.floor(s / 60)}m ${Math.round(s % 60)}s` : `${Math.ceil(s)}s`;
const listRes = (o, keys = ['wood', 'stone', 'iron', 'people']) => keys.filter(r => (o[r] || 0) >= 1).map(r => `${Math.floor(o[r])} ${r}`).join(' · ');
// The card: everything there is to know about the thing you clicked, refreshed ten times a second.
// Each builder fills `rows` and returns [title, icon, subtitle].
function updateInspect() {
  const el = $('inspect');
  if (!el) return;
  const o = inspected;
  // (a building whose land was just lost, say to a nuke, has no country to show: close its card)
  if (!o || !stillThere(o) || (kindOf(o) === 'building' && !o.rival && !countryAt(o.i))) { inspected = null; el.classList.remove('open'); return; }
  const rows = [];
  const row = (k, v, cls = '') => rows.push(`<div class="ir"><span>${k}</span><b class="${cls}">${v}</b></div>`);
  const bar = (f, cls = '') => rows.push(`<div class="ibar ${cls}"><i style="width:${(clamp(f, 0, 1) * 100).toFixed(1)}%"></i></div>`);
  const note = (s, cls = 'd') => rows.push(`<div class="in ${cls}">${s}</div>`);
  const sep = () => rows.push('<div class="isep"></div>');
  const button = (label, act, ok = true, n = '') => rows.push(`<button class="ibtn" data-act="${act}" data-n="${n}"${ok ? '' : ' disabled'}>${label}</button>`);
  const hero = (k, v, cls = '', side = '') => rows.push(`<div class="ihero"><span>${k}</span><b class="${cls}">${v}</b>${side ? `<em>${side}</em>` : ''}</div>`);
  const warn = s => rows.push(`<div class="iwarn">${s}</div>`);
  const raw = h => rows.push(h);
  const ui = { row, bar, note, sep, button, hero, warn, raw };
  const kind = kindOf(o);
  if (el.classList.contains('rival') !== (kind === 'rival')) el.classList.toggle('rival', kind === 'rival');
  const [title, icon, sub] = kind === 'rival' ? cardRival(o, ui) : kind === 'orbital' ? cardStation(o, ui) : kind === 'exp' ? cardExpedition(o, ui) : kind === 'link' ? cardLink(o, ui) : kind === 'bridge' ? cardBridge(o, ui) : cardBuilding(o, ui);
  const key = `${kind}:${o.i ?? ''}:${icon}`;
  if (el.dataset.key !== key) {                    // something new (or a settlement that levelled up): redo the icon
    el.dataset.key = key;
    el.querySelector('.iicon').innerHTML = SVG[icon] || '';
    el.classList.remove('more');                   // (phones: a new card starts short)
  }
  el.querySelector('.it').textContent = title;
  el.querySelector('.isub').textContent = sub;
  // phones: the short card (numbers in a line, one main button); the full card below opens with (i)
  const cc = innerWidth <= 760 ? compactCard(o) : null;
  if (el.classList.contains('compact') !== !!cc) el.classList.toggle('compact', !!cc);
  if (cc) {
    const ist = el.querySelector('.istats'), iac = el.querySelector('.iact');
    if (ist.dataset.html !== cc.stats) { ist.innerHTML = cc.stats; ist.dataset.html = cc.stats; }
    if (iac.dataset.html !== cc.btn) { patchHTML(iac, cc.btn); iac.dataset.html = cc.btn; }
    const inf = el.querySelector('.iinfo'), on = el.classList.contains('more');
    if (inf.classList.contains('on') !== on) inf.classList.toggle('on', on);
  }
  const body = rows.join(''), ib = el.querySelector('.ibody');
  if (ib.dataset.html !== body) {                 // only touch the page when something changed
    patchHTML(ib, body); ib.dataset.html = body;
    const mb = el.querySelector('.imore'), extra = !!ib.querySelector('.ichips, .upg-h, .upg-gain, .in');
    if (mb.hidden !== !extra) mb.hidden = !extra;
  }
  const ml = el.classList.contains('more') ? 'Less' : 'Details';
  if (el.querySelector('.imore').textContent !== ml) el.querySelector('.imore').textContent = ml;
  el.classList.add('open');
}
// Put new HTML into a card in place: elements that are still there stay the same elements, only their changed
// text and attributes are rewritten. (Rewriting innerHTML swapped the button under your mouse or finger for a new
// one several times a second as the numbers ticked: its hover glow and pressed look restarted, so it blinked.)
function patchHTML(el, html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  patchKids(el, t.content);
}
function patchKids(a, b) {
  const an = [...a.childNodes], bn = [...b.childNodes];
  bn.forEach((y, k) => {
    const x = an[k];
    if (!x) return a.appendChild(y);
    if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName) return a.replaceChild(y, x);
    if (x.nodeType !== 1) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; return; }
    for (const at of [...x.attributes]) if (!y.hasAttribute(at.name)) x.removeAttribute(at.name);
    for (const at of y.attributes) if (x.getAttribute(at.name) !== at.value) x.setAttribute(at.name, at.value);
    patchKids(x, y);
  });
  for (let k = an.length - 1; k >= bn.length; k--) a.removeChild(an[k]);
}
// a rival's card: a nation or another player, with Offer truce or Break truce
const RIVALS = {};
const rivalObj = s => RIVALS[s] || (RIVALS[s] = { rival: s });
SVG.truce = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-15 -15 30 30" width="64" height="64"><path d="M0 -11 L9 -7.5 V0 Q8.5 7.5 0 12 Q-8.5 7.5 -9 0 V-7.5 Z" fill="#3fae5a" stroke="#1d5a2c" stroke-width="1.8" stroke-linejoin="round"/><path d="M-4 0.5 L-1 3.8 L4.5 -3" fill="none" stroke="#eafbe9" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
SVG.trucebroken = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-15 -15 30 30" width="64" height="64"><defs><clipPath id="tbL"><path d="M-14 -14 H0.5 L-1.5 -6 L1.5 -1 L-1 4 L1 14 H-14 Z"/></clipPath><clipPath id="tbR"><path d="M14 -14 H0.5 L-1.5 -6 L1.5 -1 L-1 4 L1 14 H14 Z"/></clipPath></defs><g transform="translate(-2 0.5) rotate(-8)"><path clip-path="url(#tbL)" d="M0 -11 L9 -7.5 V0 Q8.5 7.5 0 12 Q-8.5 7.5 -9 0 V-7.5 Z" fill="#d9453a" stroke="#6e1a14" stroke-width="1.8" stroke-linejoin="round"/></g><g transform="translate(2 -0.5) rotate(8)"><path clip-path="url(#tbR)" d="M0 -11 L9 -7.5 V0 Q8.5 7.5 0 12 Q-8.5 7.5 -9 0 V-7.5 Z" fill="#d9453a" stroke="#6e1a14" stroke-width="1.8" stroke-linejoin="round"/></g></svg>`;
function cardRival(o, ui) {
  const phone = innerWidth <= 760;
  // phones: one line of numbers and small buttons side by side, instead of a row each and full-width slabs
  let line = null, btns = null, after = null;
  const note = phone ? (t, cls = 'd') => after.push(`<div class="in ${cls}">${t}</div>`) : ui.note;
  const warn = phone ? t => line.push(`<span class="r">${t}</span>`) : ui.warn;
  const row = phone ? (k, v, cls = '') => line.push(`<span class="${cls}">${k === 'People' ? `${v} people` : k === 'Strength' ? v : `${k} ${v}`}</span>`) : ui.row;
  const hero = phone ? (k, v, cls = '') => line.push(`<b class="${cls}">${v}</b>`) : ui.hero;
  const button = phone ? (label, act, ok = true) => btns.push(`<button class="ibtn" data-act="${act}"${ok ? '' : ' disabled'}>${label}</button>`) : ui.button;
  if (phone) { line = []; btns = []; after = []; }
  const r = cardRivalRows(o, { row, note, button, warn, hero });
  if (phone) ui.raw(`<div class="rv-line">${line.join('<i>·</i>')}</div><div class="rv-btns">${btns.join('')}</div>${after.join('')}`);
  return r;
}
function cardRivalRows(o, { row, note, button, warn, hero }) {
  const s = o.rival, me = 'p' + ME, nat = s[0] === 'n', n = nat ? game.nations[+s.slice(1)] : null;
  const name = nat ? n.full : playerName(+s.slice(1)), at = inTruce(me, s);
  const ys = strengthOf(me), ts = strengthOf(s);
  const broke = !at && game.truceBroken[tkey(me, s)];
  const war = !nat && !at && !!game.pwar[tkey(me, s)];
  hero('Status', at ? 'Truce' : broke ? 'Truce broken' : nat ? (atWar(n, ME) ? 'At war' : n.warn && n.warn.p === ME ? 'Massing troops' : 'At peace') : war ? 'At war' : 'Rival', at ? 'g' : broke || war || (nat && (atWar(n, ME) || (n.warn && n.warn.p === ME))) ? 'r' : '');
  if (broke) row('Broken by', broke === me ? 'you' : Cap(sideName(broke)), 'r');
  if (nat) row('People', fmtNum(n.people)); else row('People', fmtNum(myCountries(+s.slice(1)).reduce((a, c) => a + c.people, 0)));
  row('Strength', `you ${fmtNum(ys)} · them ${fmtNum(ts)}`, ys >= ts ? 'g' : 'r');
  if (at) {
    note('Neither of you can attack the other while the truce holds.');
    // (just after you offered, Break truce lands where you pressed: wait a moment so a second tap can't break it)
    if (o.wasAt === false) o.calmUntil = performance.now() + 1500;
    button('Break truce', 'untruce', performance.now() >= (o.calmUntil || 0));
  } else {
    const ask = game.offers.find(q => q.from === ME && 'p' + q.to === s), wait = (game.truceCool[me + '>' + s] || 0) - game.time;
    if (ask) warn(`Waiting for ${name} to answer: ${Math.ceil(ask.until - game.time)} s`);
    const sent = !ask && wait <= 0 && performance.now() - (o.sentAt || 0) < 2000;   // pressed, the answer not back yet
    button(ask ? 'Truce offered' : wait > 0 ? `Offer truce (wait ${Math.ceil(wait)} s)` : sent ? 'Offering truce…' : 'Offer truce', 'truce', !ask && wait <= 0 && !sent);
    if (!nat && !war) button('Declare war', 'war');
    else if (war) note('At war: your mortars fire at their weapons and cities in range, and theirs at yours.');
    note(nat ? 'A nation almost always accepts. It refuses only if it is far stronger than you (3 times), or for 1 minute after you attack it.' : `${name} gets ${CFG.truce.answerSec} seconds to say yes or no.`);
  }
  o.wasAt = at;
  return [Cap(name), at ? 'truce' : broke ? 'trucebroken' : 'truce', nat ? 'Nation' : 'Player'];
}
// a truce offer from another player: Yes / No, on the screen it was made to
function truceAskUI() {
  const o = game.offers.find(q => q.to === ME);
  let el = $('truce-ask');
  if (!o) { if (el) el.remove(); return; }
  if (!el) {
    el = document.createElement('div'); el.id = 'truce-ask'; el.className = 'panel';
    el.innerHTML = '<div class="ta-t"></div><div class="ta-bar"><i></i></div><div class="ta-b"><button class="ibtn ta-yes">Yes, truce</button><button class="ibtn ta-no">No</button></div>';
    document.body.appendChild(el);
    const answer = yes => e => { e.preventDefault(); const q = game.offers.find(x => x.to === ME); if (q) act({ t: 'truceAns', from: q.from, yes }); el.remove(); };
    el.querySelector('.ta-yes').addEventListener('pointerdown', answer(true));
    el.querySelector('.ta-no').addEventListener('pointerdown', answer(false));
  }
  const left = Math.max(0, o.until - game.time), t = `${playerName(o.from)} offers you a truce. Accept? (${Math.ceil(left)} s)`;
  const tt = el.querySelector('.ta-t');
  if (tt.textContent !== t) tt.textContent = t;
  el.querySelector('.ta-bar i').style.width = (left / CFG.truce.answerSec * 100).toFixed(1) + '%';
}
// reloading weapons: ready, or how long until they are, with a bar
function reloadRows(b, { row, bar }) {
  const left = (b.ready || 0) - game.time;
  if (left > 0.05 && b.rd) { row('Status', `Reloading · ${left.toFixed(1)}s`, 'r'); bar(1 - left / b.rd, 'gold'); }
  else row('Status', 'Loaded', 'g');
}
// A city's Upgrade panel: this level → the next, what it adds, the cost as chips (green: you have it, red: short)
// and the button. Short of something, the button still works: it asks your other countries to ship it.
function upgradePanel(b, c) {
  const lvl = cityLevel(b), step = upgradeStep(lvl, b.i), S = CFG.settlement;
  const ic = l => SVG[settleSprite(b, l - 1)] || '';
  if (!step) return `<div class="upg max"><div class="upg-lv">${ic(lvl)}<span>${levelName(lvl, b.i)}</span></div><div class="upg-maxt">As big as a city gets</div></div>`;
  const A = levelDef(lvl), B = levelDef(lvl + 1), miss = missingFor(step.cost, c);
  const chips = Object.entries(step.cost).filter(([, n]) => n > 0).map(([r, n]) => {
    const have = Math.floor(c.res[r] || 0);
    return `<span class="uc ${have >= n ? 'ok' : 'no'}">${SVG[RES_ICON[r]] || ''}<b>${fmtNum(Math.min(have, n))}</b><i>/ ${fmtNum(n)}</i></span>`;
  }).join('');
  const gains = [`+${fmtNum(step.add)} homes`, `Zone ${A.zone} → ${B.zone} tiles`, `${+(B.store / A.store).toFixed(1)}× storage`, `${A.hp} → ${B.hp} hit points`];
  if (step.pow) gains.push(`Needs ${fmtNum(step.pow / S.perMW)} MW`);
  const label = miss ? `Need ${fmtNum(Math.ceil(step.cost[miss] - (c.res[miss] || 0)))} more ${miss} · ask your empire` : `Upgrade to ${levelName(lvl + 1, b.i)}`;
  return `<div class="upg${miss ? '' : ' ready'}">
    <div class="upg-h"><div class="upg-lv">${ic(lvl)}<span>${levelName(lvl, b.i)}</span></div><div class="upg-ar">➜</div><div class="upg-lv to">${ic(lvl + 1)}<span>${levelName(lvl + 1, b.i)}</span></div></div>
    <div class="upg-gain">${gains.map(g => `<span>${g}</span>`).join('')}</div>
    <div class="upg-cost">${chips}</div>
    <button class="upg-go" data-act="upgrade">${label}</button>
  </div>`;
}
// a vehicle's picture for the HUD: one frame of its angle skin (turned a little toward you), else its old sprite
const angIcons = {};
function angIcon(name) {
  const A = ANG[name];
  if (!A) return SVG[name] || '';
  if (!angIcons[name]) {
    const c = document.createElement('canvas'), k = Math.round(A.frames / 12) % A.frames;   // facing 30 degrees down-right
    c.width = c.height = A.n;
    c.getContext('2d').drawImage(A.img, k * A.n, 0, A.n, A.n, 0, 0, A.n, A.n);
    angIcons[name] = `<img src="${c.toDataURL()}" alt="">`;
  }
  return angIcons[name];
}
// Launch, on a station's or port's card, dressed like a city's Upgrade: from this depot to its vehicle, who goes and
// what they take, the cost, and the big button
function launchPanel(b, c) {
  const veh = b.type === 'station' ? 'truck' : 'boat', V = { ...CFG.buildings[veh], cost: costAt(veh, b.i) }, miss = missingFor(V.cost, c), crew = crewFor(c);
  const chips = Object.entries(V.cost).filter(([, n]) => n > 0).map(([r, n]) => {
    const have = Math.floor(c.res[r] || 0);
    return `<span class="uc ${have >= n ? 'ok' : 'no'}">${SVG[RES_ICON[r]] || ''}<b>${fmtNum(Math.min(have, n))}</b><i>/ ${fmtNum(n)}</i></span>`;
  }).join('');
  const load = listRes(kitFor(c, V.cost), ['wood', 'stone', 'iron']), gains = crew >= 2 ? [`${crew} settlers`, ...(load ? [load] : [])] : [];
  const ready = !miss && crew >= 2;
  const label = miss ? `Need ${fmtNum(Math.ceil(V.cost[miss] - (c.res[miss] || 0)))} more ${miss} · ask your empire`
    : crew < 2 ? `No free people to crew a ${veh}` : `Launch ${veh}`;
  return `<div class="upg launch${ready ? ' ready' : ''}">
    <div class="upg-h"><div class="upg-lv">${SVG[b.type] || ''}<span>${CFG.buildings[b.type].name}</span></div><div class="upg-ar">➜</div><div class="upg-lv to">${angIcon(veh)}<span>${V.name}</span></div></div>
    ${gains.length ? `<div class="upg-gain">${gains.map(g => `<span>${g}</span>`).join('')}</div>` : ''}
    <div class="upg-cost">${chips}</div>
    <button class="upg-go" data-act="launch">${label}</button>
  </div>`;
}
// The card of one of your buildings: what it is, the one number that matters, and a warning only when it's stuck.
function cardBuilding(b, ui) {
  const { row, bar, note, button, hero, warn, raw } = ui;
  const c = countryAt(b.i), def = CFG.buildings[b.type], S = CFG.settlement;
  const powerWarn = () => { const L = lowPowerOf(b, c); if (L) warn(`${lowPowerText(L)}: running at ${Math.round(c.sat * 100)}%`); };
  if (b.type === 'settlement') {
    const lvl = cityLevel(b), D = levelDef(lvl), cap = settlementCap(b), pop = b.pop || 0, ST = CFG.storage;
    const unp = unpoweredHousing(lvl) * hpShare(b), maxPow = poweredHousing(lvl) * hpShare(b), powered = Math.max(0, cap - unp - (b.garrison || 0));   // (a damaged city: its hit points' share)
    const full = pop >= cap - 0.5, growing = !full && c.growth > 0.005;
    hero('People', `${fmtNum(pop)} / ${fmtNum(Math.round(cap))}`, '',
      underFire(b) ? `<span class="r">Under attack · ${fireLeft(b)}s</span>` : full ? 'Full' : growing ? '<span class="g">Growing</span>' : 'Waiting for people');
    bar(cap > 0 ? pop / cap : 0);
    if (b.harm > 0.005) {                            // shelled: it houses, stores and draws power for its hit points' share
      const hp = cityHp(b), lost = Math.round(settlementCap(b, true) - cap), R = CFG.cityHp.regrow;
      row('Hit points', `${hpText(b)} · ${hpPct(b)}`, hp > 0.5 ? '' : 'r');
      bar(hp, hp > 0.5 ? 'gold' : 'bad');
      note(`${fmtNum(lost)} homes wrecked by shelling. At 0 it is destroyed, with everyone in it. ` +
        (R > 0 ? `Mends ${+(R * 100).toFixed(1)}% a minute${underFire(b) ? ' once the shelling stops' : ''}.` : 'It doesn\'t mend.'));
    } else row('Hit points', `${hpText(b)} · falls to ${hitsToFall(b, 'missile')} missiles`);   // healthy: how tough it is
    if (maxPow > 0) {                                // from City up, the housing past `unpowered` runs on power
      const need = maxPow / S.perMW, have = powered / S.perMW;
      row('Power', `${fmtNum(have)} / ${fmtNum(need)} MW`, powered >= maxPow - 0.5 ? 'p' : 'r');
      bar(powered / maxPow, 'power');
      if (maxPow - powered > 0.5) warn(`Low power: ${fmtMW(have)} of ${fmtMW(need)} MW, so ${fmtNum(Math.round(maxPow - powered))} homes stay empty. Build burners or solar in ${c.short}.`);
    }
    raw(`<div class="ichips"><span>Protects ${D.zone} tiles</span><span>Stores ${fmtNum(ST.wood.city * D.store * hpShare(b))} wood and stone</span></div>`);
    raw(upgradePanel(b, c));
    return [levelName(lvl, b.i), settleSprite(b, lvl - 1), c.full];
  }
  const M = c.mw || { gen: 0, max: 0, need: 0 };
  switch (b.type) {
    case 'cabin': case 'camp': case 'rig': case 'extractor': {
      const out = outputOf(b), res = Object.keys(out).filter(r => out[r] > 0);
      if (!DEP_TYPES.some(k => b.work && b.work[k])) { hero('Makes', 'Nothing', 'r'); warn('Nothing in reach to work: it needs a deposit within 4 tiles'); break; }
      hero('Makes', res.length ? res.map(r => `+${out[r].toFixed(2)} ${r} / sec`).join(' · ') : 'Nothing right now', res.length ? 'g' : 'r');
      for (const r of Object.keys(out)) if (isFull(c, r)) warn(`${c.short}'s ${r} storage is full: nothing comes in until it's used`);
      if (POWERED(b.type)) powerWarn();
      else if (c.staff < 0.999) warn(`${c.short} is short of workers: working at ${Math.round(c.staff * 100)}%`);
      break;
    }
    case 'burner': case 'nuclear': case 'fusion': {
      const nuke = b.type !== 'burner', fus = b.type === 'fusion', fuel = fus ? 'helium' : nuke ? 'uranium' : 'wood';
      const per = fus ? (c.pw.fusions ? (M.burnHe || 0) / c.pw.fusions : 0) : nuke ? (c.pw.nukes ? (M.burnU || 0) / c.pw.nukes : 0) : (c.pw.burners ? M.burn / c.pw.burners : 0);
      const load = per / (fus ? CFG.power.fusionHelium : nuke ? CFG.power.nukeUranium : CFG.power.burnerWood);
      hero('Makes', `${fmtNum(load * def.gen)} / ${fmtNum(def.gen)} MW`, 'p');
      bar(load, 'power');
      if (per <= (nuke ? 0.0001 : 0.001)) {
        if ((c.res[fuel] || 0) < (fus ? 0.01 : nuke ? 0.05 : 1)) warn(fus ? 'Out of helium-3: shuttles bring it from the Moon' : `Out of ${fuel}: ${nuke ? 'mine some, or ship it in' : 'the fire is out'}`);
        else note('Idle: nothing needs its power right now');
      }
      break;
    }
    case 'solar': hero('Makes', `${def.gen} MW`, 'p'); break;
    case 'station': case 'port': {
      const veh = b.type === 'station' ? 'truck' : 'boat', links = game.links.filter(L => L.a === b.i || L.b === b.i);
      if (isMine(b.i)) raw(launchPanel(b, c));
      for (const L of links) {
        const other = countryAt(L.a === b.i ? L.b : L.a), here = L.a === b.i ? 0 : L.path.length - 1;
        const toHere = (L.dir > 0 ? L.path.length - 1 : 0) === here, eta = Math.abs((toHere ? here : (here ? 0 : L.path.length - 1)) - L.t) / linkSpeed(L);
        row(`To ${other ? other.short : '?'}`, `${L.kind === 'rail' ? 'Train' : L.kind === 'rocket' ? 'Shuttle' : 'Ship'} ${toHere ? 'here in' : 'there in'} ${secs(eta)}`);
      }
      const asks = CARGO_RES.filter(r => pressing(c, r));
      if (asks.length) warn(`${c.short} is asking for ${asks.join(', ')}`);
      break;
    }
    case 'mortar': {
      const Wp = CFG.weapons.shell;
      reloadRows(b, ui);
      row('Range', `${Wp.range} tiles`);
      if (c.res.iron < Wp.cost.iron + CFG.mortarReserve) warn(`Holding fire: ${c.short} keeps ${CFG.mortarReserve} iron back`);
      break;
    }
    case 'silo': case 'nuke': {
      const Wp = CFG.weapons[b.type === 'nuke' ? 'nuke' : 'missile'];
      reloadRows(b, ui);
      row('Range', `${Wp.range} tiles`);
      powerWarn();
      if (TOUCH) note(b.type === 'nuke' ? 'Tap Nuke, then tap a target' : 'Tap Fire, then tap a target');
      else if (isMine(b.i)) {                      // computers: a real button, like the phone card's (the key still works)
        const k = b.type === 'nuke' ? 'nuke' : 'missile', aiming = game.aiming && (game.aimKind || 'missile') === k;
        button(aiming ? 'Stop aiming' : (k === 'nuke' ? 'Nuke' : 'Fire'), 'aim', true, k);
      }
      break;
    }
    case 'turret': {
      const firing = b.fire != null && game.time - b.fire < 0.6, L = turLv(b), nx = CFG.turret.levels[(b.lvl || 0) + 1];
      hero('Status', firing ? 'Firing' : 'Watching', firing ? 'r' : 'g');
      row('Guns down', `${L.kills} soldiers a second`);
      row('Reach', `${L.range} tiles`);
      row('Soldiers stopped', `${Math.floor(b.killed || 0)}`);
      note(`Enemy soldiers take twice as long to cross ground in its reach. ${CFG.turret.iron} iron per soldier.`);
      if (isMine(b.i) && nx) {
        if (peakOf(PID) < nx.unlock) note(`${nx.name} (${nx.kills} a second, ${nx.range} tiles) unlocks at ${fmtNum(nx.unlock)} people`);
        else {
          const miss = missingFor(nx.cost, c);
          button(miss ? `Need ${fmtNum(Math.ceil(nx.cost[miss] - (c.res[miss] || 0)))} more ${miss} for a ${nx.name}` : `Upgrade to ${nx.name}: ${nx.kills} a second, ${nx.range} tiles (${listRes(nx.cost, Object.keys(nx.cost))})`, 'upgrade');
        }
      }
      break;
    }
    case 'airdef': {
      reloadRows(b, ui);
      row('Shots stopped', `${b.stops || 0}`);
      powerWarn();
      break;
    }
    case 'drill': {
      const net = pipeNetOf(b.i), rate = drillRate(b.i);
      hero('Pumps', `+${rate.toFixed(2)} fuel / sec`, rate > 0 ? 'g' : 'r');
      if (!net) warn(`Waiting: no launch pad or pipe within ${def.reach} tiles to join`);
      else {
        row('Pipe network', `${net.drills.length} drill${net.drills.length === 1 ? '' : 's'} · ${net.pads.length} pad${net.pads.length === 1 ? '' : 's'}`);
        if (!(net.flow > 0)) note('Waiting: no rocket on its network is being fuelled');
      }
      powerWarn();
      break;
    }
    case 'dock': {
      const S = CFG.warship, k = b.ship, st = shipState(b), on = !b.paused;
      if (st === 'none') {
        hero('Warship', 'None yet', 'd');
        note(`A fusion warship takes ${fmtNum(S.cost.iron)} iron, ${fmtNum(S.cost.stone)} stone and ${fmtNum(S.cost.uranium)} uranium in all, paid a little at a time over about ${secs(S.build)} on full power. Shuttles and trains bring what ${c.short} is short of.`);
        button('Build a warship', 'dockbuild');
      } else if (st === 'building') {
        const left = (1 - k.built) * S.build / Math.max(0.05, c.sat ?? 1);
        hero(`Warship ${k.n}`, !on ? 'Paused' : b.stall ? 'Waiting' : `Building · ${Math.floor(k.built * 100)}%`, !on || b.stall ? 'r' : 'p');
        bar(k.built, 'power');
        if (on && !b.stall) row('Done in', `about ${secs(left)}`);
        const still = {};
        for (const r in S.cost) still[r] = S.cost[r] * (1 - k.built);
        row('Still to pay', listRes(still, ['iron', 'stone', 'uranium']) || 'nothing');
        if (on && b.stall) warn(b.stall === 'power' ? `No power: the dock needs ${fmtNum(def.use)} MW` : `Waiting for ${b.stall}: ${c.short} has ${fmtNum(c.res[b.stall] || 0)}. It needs about ${fmtNum(S.cost[b.stall] / S.build)} a second to keep building.`);
      } else {
        hero(`Warship ${k.n}`, st === 'ready' ? 'Ready' : !on ? 'Paused' : 'Refuelling', st === 'ready' ? 'g' : on ? 'p' : 'r');
        bar(k.fuel / S.tank, st === 'ready' ? '' : 'power');
        row('Helium-3', `${fmtNum(Math.floor(k.fuel))} / ${S.tank}${b.useHe > 0 ? ` · +${b.useHe.toFixed(2)}/s` : ''}`, b.useHe > 0 ? 'g' : '');
        if (on && st === 'fuelling' && b.stall === 'helium') warn(`No helium-3 in ${c.short}: mine it with a helium-3 extractor`);
        if (on && st === 'fuelling' && b.stall === 'reserve') warn(`Keeping ${fmtNum(heKeep(c))} helium-3 for ${c.short}'s fusion power: it refuels from what's mined above that`);
        button(st === 'ready' ? 'Launch the warship' : `Launch with ${Math.round(k.fuel / S.tank * 100)}% fuel`, 'docklaunch', k.fuel >= 1);
        note('It flies like a rocket, on helium-3. Fly it to Earth and park it in low orbit. To refuel, land it back on an empty star dock of yours.');
      }
      if (st !== 'none') button(on ? 'Pause the dock' : 'Resume the dock', 'dockpause');
      powerWarn();
      break;
    }
    case 'pad': {
      const R = CFG.rocket, st = rocketState(b), k = b.rocket, net = pipeNetOf(b.i), drills = net ? net.drills.length : 0, fuel = k ? k.fuel : 0, on = !b.paused;
      hero('Rocket', !on ? 'Paused' : { none: 'Waiting for iron', building: 'Fuelling', fuelling: `Fuelling · ${Math.floor(fuel / R.tank * 100)}%`, ready: 'Ready to launch' }[st],
        st === 'ready' ? 'g' : !on || st === 'none' ? 'r' : 'p');
      bar(fuel / R.tank, st === 'ready' ? '' : 'power');
      row('Fuel', `${fmtNum(Math.floor(fuel))} / ${R.tank}${b.useFuel > 0 ? ` · +${b.useFuel.toFixed(2)}/s` : ''}`, b.useFuel > 0 ? 'g' : '');
      row('Pipe network', `${drills} ice drill${drills === 1 ? '' : 's'}${net && net.pads.length > 1 ? ` · shared by ${net.pads.length} pads` : ''}`);
      if (on && st === 'fuelling' && !(b.useFuel > 0)) warn(drills ? 'Its ice drills have no power' : `No ice drills on its pipes: build some on polar ice within ${CFG.buildings.drill.reach} tiles`);
      else if (on && st === 'none') warn(`Needs ${R.iron + R.ironReserve} iron to build a rocket: ${c.short} has ${fmtNum(c.res.iron)}`);
      else if (st === 'ready') note(b.supply || ferrying(b) ? 'Loading the supply rocket' : say('Ready: press Fly the rocket (or Space)', 'Ready: press Fly the rocket'));
      if (canFly(b)) button('Fly the rocket', 'pad');
      button(on ? 'Pause the pad' : 'Resume the pad', 'padpause');
      const sh = shuttleOf(b);
      if (sh && !b.supply) {                       // the colony this pad founded: supply it, or launch rockets instead
        if (ferrying(b)) { row('Supplying', shuttleNames(b), 'g'); note('Each full tank of fuel sends a shuttle up with goods and people'); button('Launch rockets instead', 'ferryoff'); }
        else { warn(`Not supplying ${shuttleNames(b)}: the shuttle waits here while this pad launches rockets`); button(`Supply ${shuttleNames(b)} instead`, 'ferryon', true); }
      }
      if (b.supply && stationByN(b.supply)) { row('Supplying', `Space Station ${b.supply}`, 'g'); button('Stop supplying: fly the rockets myself', 'unsupply'); }
      else for (const q of game.orbitals.filter(q => canSupplyStation(q, c))) button(`Supply Space Station ${q.n} with it`, 'supply', true, q.n);
      for (const L of game.links.filter(L => L.kind === 'rocket' && (L.a === b.i || L.b === b.i))) {   // its shuttle to a colony
        const other = countryAt(L.a === b.i ? L.b : L.a), here = L.a === b.i ? 0 : 1, toHere = (L.dir > 0 ? 1 : 0) === here;
        row(`Shuttle to ${other ? other.short : '?'}`, L.wait && L.t <= 0 ? (here === 0 ? 'waiting here for fuel' : 'waiting for fuel at home') : `${toHere ? 'here in' : 'there in'} ${secs(Math.abs((toHere ? here : 1 - here) - L.t) / linkSpeed(L))}`);
      }
      break;
    }
    default: break;
  }
  if (b.dmg > 0.01) {
    const hp = hpOf(b);
    warn(`Damaged: ${(hp - b.dmg).toFixed(1)} of ${hp} hits left, mending one every ${CFG.hp.repairSec}s`);
    bar(1 - b.dmg / hp, 'bad');
  }
  if (b.type === 'ruin') return [`Ruins of a ${levelName(cityLevel(b), b.i)}`, ruinSprite(b), c.full];   // (it looks like the city it was)
  return [b.type === 'turret' ? turLv(b).name : def.name, b.type, c.full];
}
// a truck or boat out on an expedition: who's aboard, what they carry, and the controls in one line.
// It opens by itself when you take the wheel.
function cardExpedition(e, { row, note, hero }) {
  const home = liveCountry(e.from), mine = game.driving === e;
  hero('Settlers', `${Math.floor(e.n)}`, '', mine ? '<span class="g">Driving</span>' : 'Parked');
  const cargo = listRes(e.kit, ['wood', 'stone', 'iron']);
  if (cargo) row('Cargo', cargo);
  note(mine ? say('Arrows or WASD to steer · Space to settle · Esc to park', 'Steer with the pad · Settle to found a colony')
    : say('X to take the wheel', 'Tap Drive to take the wheel'));
  return [e.kind === 'boat' ? 'Boat' : 'Truck', e.kind === 'boat' ? 'boat' : 'truck', home ? `From ${home.short}` : 'Expedition'];
}
function cardLink(L, ui) {
  const { row, hero } = ui;
  const A = countryAt(L.a), B = countryAt(L.b), to = L.dir > 0 ? B : A, end = L.dir > 0 ? L.path.length - 1 : 0;
  const speed = linkSpeed(L);
  const all = ['wood', 'stone', 'iron', 'uranium', 'helium', 'people'];
  if (shuttleGrounded(L)) {                        // on its home pad: say what it waits for, not a trip it isn't making
    const p = buildingAt(L.a), k = p && p.rocket;
    hero('Waiting at', A ? A.short : '?', '', B ? `for ${B.short}` : '');
    const why = !p || p.type !== 'pad' ? 'Its launch pad is gone' : p.paused ? 'Its launch pad is paused: open the pad and press Resume'
      : !ferrying(p) ? 'Its launch pad is set to launch rockets: open the pad and press Supply'
      : `Leaves on a full tank: fuelling ${Math.floor((k ? k.fuel : 0) / CFG.rocket.tank * 100)}%`;
    row('Status', why, p && ferrying(p) && !p.paused ? 'g' : 'r');
  } else {
    hero('Heading to', to ? to.short : '?', '', `in ${secs(Math.abs(end - L.t) / speed)}`);
    row('Carrying', L.cargo ? listRes(L.cargo, all) || 'nothing' : 'nothing', L.cargo && listRes(L.cargo, all) ? 'g' : 'd');
  }
  return [L.kind === 'rail' ? 'Train' : L.kind === 'rocket' ? 'Supply shuttle' : 'Cargo ship', L.kind === 'rail' ? 'engine' : L.kind === 'rocket' ? 'rocket' : 'ship', `${A ? A.short : '?'} ⇄ ${B ? B.short : '?'}`];
}
function cardBridge(br, { row, hero }) {
  const A = countryAt(br.s), Z = countryAt(br.b);
  hero('Joins', A && Z && A !== Z ? `${A.short} and ${Z.short}` : A ? `${A.short}, both shores` : '-');
  row('Length', `${br.len} tiles of water`);
  return ['Bridge', 'bridge', A ? A.full : 'Bridge'];
}

// ---------- phones: the short card ----------
// One line of numbers with small icons under the name, and the main action as one button with its cost inside.
// The full card (sentences, upgrade details) opens with the (i) button. Only cities and buildings get it.
const CARD_ICO = {
  person: 'M8 7.5a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6zM2.6 14c.6-3 2.8-4.6 5.4-4.6s4.8 1.6 5.4 4.6',
  bolt: 'M9.2 1.5 3.5 9h4.3l-1 5.5L12.5 7H8.2z',
  clock: 'M8 14.2A6.2 6.2 0 1 0 8 1.8a6.2 6.2 0 0 0 0 12.4zM8 4.8v3.6l2.4 1.6',
  range: 'M8 14.2A6.2 6.2 0 1 0 8 1.8a6.2 6.2 0 0 0 0 12.4zM8 10.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z',
  warn: 'M8 1.8 1.2 13.8h13.6zM8 6.4v3.4M8 11.6v.4',
  heart: 'M8 13.6S2 9.9 2 5.8a3 3 0 0 1 6-.9 3 3 0 0 1 6 .9c0 4.1-6 7.8-6 7.8z',
  check: 'M2.8 8.6 6.4 12 13.2 4.4',
  rocket: 'M8 1.5c2.6 2 3.6 5 3.1 9H4.9C4.4 6.5 5.4 3.5 8 1.5zM4.9 10.5 3 13.5M11.1 10.5l1.9 3',
  route: 'M2 12.5h3.5a2.5 2.5 0 0 0 0-5h-1a2.5 2.5 0 0 1 0-5H14'
};
const cardIco = k => CARD_ICO[k] ? `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${CARD_ICO[k]}"/></svg>`
  : SVG[RES_ICON[k]] ? `<i class="ri">${SVG[RES_ICON[k]]}</i>` : '';
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);   // (player names are typed by people)
const kNum = n => n >= 10000 ? `${Math.floor(n / 1000)}k` : n >= 1000 ? `${+(Math.floor(n / 100) / 10).toFixed(1)}k` : fmtNum(n);
// a cost inside the button: the amount, or what you have of it out of what it takes when you're short
const costChips = (cost, c) => Object.entries(cost).filter(([, n]) => n > 0).map(([r, n]) => {
  const have = Math.floor(c.res[r] || 0), ok = have >= n;
  return `<span class="${ok ? 'ok' : 'no'}">${cardIco(r)}${ok ? kNum(n) : `${kNum(have)}/${kNum(n)}`}</span>`;
}).join('');
// phones: a truck or boat's short card: who and what it carries, how far out it is, whether it can settle right
// here (and why not), and Settle / Park (or Drive, when it's parked) under your thumb
function compactVehicle(e) {
  const S = [], stat = (icon, text, cls = '') => S.push(`<span class="${cls}">${cardIco(icon)}${text}</span>`);
  stat('person', `${Math.floor(e.n)}`);
  for (const r of KIT_RES) if ((e.kit[r] || 0) >= 1) stat(r, kNum(Math.floor(e.kit[r])));
  if (e.home != null) stat('route', `${Math.round(Math.hypot(e.x - (e.home % W + 0.5), e.y - ((e.home / W) | 0) - 0.5))} tiles out`, 'd');
  if ((e.player ?? 0) !== ME) return { stats: S.join(''), btn: '' };
  const site = settleSite(e), here = idx(Math.floor(e.x), Math.floor(e.y)), into = site && site.how === 'join' ? countryAt(site.i) : null;
  if (!site) stat('warn', truceAt(here, ME) ? `Truce with ${esc(sideName(rivalAt(here, ME)))}` : rivalAt(here, ME) ? 'Their building' : e.kind === 'boat' ? 'No land beside' : 'Drive to land', 'r');
  else if (site.how === 'take') stat('warn', `Takes ${esc(aiOf[site.i] ? nationAt(site.i).short : sideName(rivalAt(site.i, ME)))}'s land`, 'r');
  else if (into) stat('check', `Joins ${esc(into.short)}`, 'p');
  else stat('check', 'Free land', 'g');
  const btn = game.driving === e
    ? `<div class="duo"><button class="gold" data-act="settle"${site ? '' : ' disabled'}><b>${into ? 'Join' : 'Settle'}</b></button><button data-act="park"><b>Park</b></button></div>`
    : `<button class="gold" data-act="wheel"><b>Drive</b></button>`;
  return { stats: S.join(''), btn };
}
function compactCard(o) {
  if (kindOf(o) === 'exp') return compactVehicle(o);
  if (kindOf(o) !== 'building') return null;
  const b = o, c = countryAt(b.i);
  if (!c) return null;
  const S = [], stat = (icon, text, cls = '') => S.push(`<span class="${cls}">${cardIco(icon)}${text}</span>`);
  const mine = owner[b.i] === ME + 1, pct = f => `${Math.round(f * 100)}%`;
  let btn = '';
  const button = (label, act, cls, chips = '', fill = -1, n = '') =>
    btn = `<button class="${cls}" data-act="${act}" data-n="${n}">${fill >= 0 ? `<i class="fill" style="width:${(clamp(fill, 0, 1) * 100).toFixed(1)}%"></i>` : ''}<b>${label}</b>${chips ? `<span class="cost">${chips}</span>` : ''}</button>`;
  if (!mine) {                                       // someone else's: whose it is, in their colour
    const pc = c.player != null ? playerCol(c.player) : null;
    S.push(`<span class="own"${pc ? ` style="color:rgb(${pc.map(v => Math.round(v * 0.4 + 150)).join(',')})"` : ''}>${c.player != null ? `${esc(playerName(c.player))} · ` : ''}${esc(c.short)}</span>`);
  }
  const reload = (quiet = false) => {             // quiet: the button already shows the reload
    const left = (b.ready || 0) - game.time;
    if (left > 0.05 && b.rd) { if (!quiet) stat('clock', `Reloading ${left.toFixed(1)}s`, 'a'); return { left, f: 1 - left / b.rd }; }
    stat('check', 'Loaded', 'g'); return null;
  };
  const lowPower = () => { const L = lowPowerOf(b, c); if (L) stat('bolt', lowPowerText(L), 'r'); };
  if (b.type === 'settlement') {
    const lvl = cityLevel(b), cap = settlementCap(b), pop = b.pop || 0, S2 = CFG.settlement;
    const unp = unpoweredHousing(lvl) * hpShare(b), maxPow = poweredHousing(lvl) * hpShare(b), powered = Math.max(0, cap - unp - (b.garrison || 0));   // (a damaged city: its hit points' share)
    const full = pop >= cap - 0.5, growing = !full && c.growth > 0.005;
    if (underFire(b)) stat('warn', `Under attack ${fireLeft(b)}s`, 'r');
    stat('heart', `${b.harm > 0.005 ? hpText(b) : fmtNum(cityMaxHp(b))} HP`, b.harm > 0.005 && cityHp(b) <= 0.5 ? 'r' : '');
    stat('person', `${fmtNum(pop)} / ${fmtNum(Math.round(cap))}${full ? ' · full' : growing ? ' ↑' : ''}`, growing ? 'g' : '');
    if (maxPow > 0) {
      stat('bolt', `${fmtNum(powered / S2.perMW)} / ${fmtNum(maxPow / S2.perMW)} MW`, powered >= maxPow - 0.5 ? 'p' : 'r');
      if (maxPow - powered > 0.5) stat('warn', `${fmtNum(Math.round(maxPow - powered))} homes dark`, 'r');
    }
    const step = mine && upgradeStep(lvl, b.i);
    if (step) {
      const miss = missingFor(step.cost, c);
      button(miss ? `Ask for ${fmtNum(Math.ceil(step.cost[miss] - (c.res[miss] || 0)))} ${miss}` : `Upgrade to ${levelName(lvl + 1, b.i)}`, 'upgrade', miss ? 'ask' : 'gold', costChips(step.cost, c));
    }
  } else {
    const def = CFG.buildings[b.type], M = c.mw || { gen: 0, max: 0, need: 0 };
    switch (b.type) {
      case 'cabin': case 'camp': case 'rig': case 'extractor': {
        if (!DEP_TYPES.some(k => b.work && b.work[k])) { stat('warn', 'No deposit in reach', 'r'); break; }
        const out = outputOf(b), res = Object.keys(out).filter(r => out[r] > 0);
        if (!res.length) stat('warn', 'Idle', 'r');
        for (const r of res) stat(r, `+${out[r].toFixed(2)} / sec`, 'g');
        for (const r of Object.keys(out)) if (isFull(c, r)) stat('warn', `${r} storage full`, 'r');
        if (POWERED(b.type)) lowPower();
        else if (c.staff < 0.999) stat('person', `${pct(c.staff)} workers`, 'r');
        break;
      }
      case 'burner': case 'nuclear': case 'fusion': {
        const nuke = b.type !== 'burner', fus = b.type === 'fusion', fuel = fus ? 'helium' : nuke ? 'uranium' : 'wood';
        const per = fus ? (c.pw.fusions ? (M.burnHe || 0) / c.pw.fusions : 0) : nuke ? (c.pw.nukes ? (M.burnU || 0) / c.pw.nukes : 0) : (c.pw.burners ? M.burn / c.pw.burners : 0);
        const load = per / (fus ? CFG.power.fusionHelium : nuke ? CFG.power.nukeUranium : CFG.power.burnerWood);
        stat('bolt', `${fmtNum(load * def.gen)} / ${fmtNum(def.gen)} MW`, 'p');
        if (per <= (nuke ? 0.0001 : 0.001)) {
          if ((c.res[fuel] || 0) < (fus ? 0.01 : nuke ? 0.05 : 1)) stat('warn', `Out of ${fus ? 'helium-3' : fuel}`, 'r');
          else stat('clock', 'Idle', 'd');
        }
        break;
      }
      case 'solar': stat('bolt', `${def.gen} MW`, 'p'); break;
      case 'station': case 'port': {
        const veh = b.type === 'station' ? 'truck' : 'boat', L = game.links.find(L => L.a === b.i || L.b === b.i);
        if (L) {
          const other = countryAt(L.a === b.i ? L.b : L.a), here = L.a === b.i ? 0 : L.path.length - 1;
          const toHere = (L.dir > 0 ? L.path.length - 1 : 0) === here, eta = Math.abs((toHere ? here : (here ? 0 : L.path.length - 1)) - L.t) / linkSpeed(L);
          stat('route', `${other ? other.short : '?'}: ${toHere ? 'here' : 'there'} in ${secs(eta)}`, 'd');
        }
        const asks = CARGO_RES.filter(r => pressing(c, r));
        if (asks.length) stat('warn', `Needs ${asks.join(', ')}`, 'r');
        if (mine) {
          const V = { ...CFG.buildings[veh], cost: costAt(veh, b.i) }, miss = missingFor(V.cost, c), crew = crewFor(c);
          if (miss) button(`Ask for ${fmtNum(Math.ceil(V.cost[miss] - (c.res[miss] || 0)))} ${miss}`, 'launch', 'ask', costChips(V.cost, c));
          else if (crew < 2) button(`No free people for a ${veh}`, 'launch', 'wait');
          else button(`Launch ${veh}`, 'launch', 'gold', costChips(V.cost, c));
        }
        break;
      }
      case 'mortar': {
        const Wp = CFG.weapons.shell;
        reload();
        stat('range', `${Wp.range} tiles`);
        if (c.res.iron < Wp.cost.iron + CFG.mortarReserve) stat('warn', 'Low iron', 'r');
        break;
      }
      case 'silo': case 'nuke': {
        const kind = b.type === 'nuke' ? 'nuke' : 'missile', Wp = CFG.weapons[kind], rl = reload(mine);
        stat('range', `${Wp.range} tiles`);
        lowPower();
        if (mine) {
          const aiming = game.aiming && (game.aimKind || 'missile') === kind;
          if (aiming) button('Stop aiming', 'aim', 'wait', '', -1, kind);
          else if (rl) button(`Ready in ${rl.left.toFixed(1)}s`, 'aim', 'wait', '', rl.f, kind);
          else button(kind === 'nuke' ? 'Nuke' : 'Fire', 'aim', kind === 'nuke' ? 'nuke' : 'fire', '', -1, kind);
        }
        break;
      }
      case 'turret': {
        const firing = b.fire != null && game.time - b.fire < 0.6, L = turLv(b), nx = CFG.turret.levels[(b.lvl || 0) + 1];
        stat(firing ? 'warn' : 'check', firing ? 'Firing' : 'Watching', firing ? 'r' : 'g');
        stat('range', `${L.kills}/s · ${L.range} tiles`);
        stat('person', `${Math.floor(b.killed || 0)} stopped`);
        if (mine && nx) {
          if (peakOf(PID) < nx.unlock) stat('clock', `${nx.name} at ${fmtNum(nx.unlock)} people`, 'd');
          else {
            const miss = missingFor(nx.cost, c);
            button(miss ? `Ask for ${fmtNum(Math.ceil(nx.cost[miss] - (c.res[miss] || 0)))} ${miss}` : `Upgrade to ${nx.name.replace(' turret', '')}`, 'upgrade', miss ? 'ask' : 'gold', costChips(nx.cost, c));
          }
        }
        break;
      }
      case 'airdef': reload(); stat('rocket', `${b.stops || 0} stopped`); lowPower(); break;
      case 'drill': {
        const net = pipeNetOf(b.i), rate = drillRate(b.i);
        stat('fuel', `+${rate.toFixed(2)} / sec`, rate > 0 ? 'g' : 'r');
        if (!net) stat('warn', 'No pad in reach', 'r');
        else if (!(net.flow > 0)) stat('clock', 'Idle', 'd');
        lowPower();
        break;
      }
      case 'dock': {
        const S = CFG.warship, k = b.ship, st = shipState(b);
        if (b.paused) stat('warn', 'Paused', 'r');
        if (st === 'none') {
          stat('rocket', 'No warship', 'd');
          if (mine) button('Build a warship', 'dockbuild', 'gold', costChips(S.cost, c));
        } else if (st === 'building') {
          stat('clock', `Warship ${k.n} · ${pct(k.built)}`, b.stall ? 'r' : 'p');
          if (b.stall && !b.paused) stat('warn', b.stall === 'power' ? 'No power' : `Needs ${b.stall}`, 'r');
          else if (!b.paused) stat('clock', `About ${secs((1 - k.built) * S.build / Math.max(0.05, c.sat ?? 1))} left`, 'p');
          stat('iron', `To pay: ${Object.keys(S.cost).map(r => `${fmtNum(S.cost[r] * (1 - k.built))} ${r}`).join(' · ')}`, 'd');
          if (mine) button(b.paused ? 'Resume the dock' : 'Pause the dock', 'dockpause', '', '', k.built);
        } else {
          stat('rocket', st === 'ready' ? `Warship ${k.n} ready` : `Warship ${k.n} refuelling`, st === 'ready' ? 'g' : 'p');
          stat('helium', `${fmtNum(Math.floor(k.fuel))} / ${S.tank}`, st === 'ready' ? 'g' : 'p');
          if (b.stall === 'helium' && !b.paused) stat('warn', 'No helium-3', 'r');
          if (b.stall === 'reserve' && !b.paused) stat('warn', 'Saving helium-3 for power', 'r');
          if (mine && k.fuel >= 1) button(st === 'ready' ? 'Launch the warship' : `Launch · ${pct(k.fuel / S.tank)} fuel`, 'docklaunch', 'gold');
        }
        lowPower();
        break;
      }
      case 'pad': {
        const R = CFG.rocket, st = rocketState(b), k = b.rocket, fuel = k ? k.fuel : 0, on = !b.paused;
        if (!on) stat('warn', 'Paused', 'r');
        else if (st === 'none') { stat('rocket', 'Needs iron', 'r'); stat('iron', `${fmtNum(c.res.iron || 0)} / ${R.iron + R.ironReserve}`, 'r'); }
        else if (st === 'ready') stat('rocket', b.supply ? `Supplying Station ${b.supply}` : ferrying(b) ? 'Loading the shuttle' : 'Rocket ready', 'g');
        else stat('rocket', st === 'fuelling' ? `Fuelling ${Math.floor(fuel / R.tank * 100)}%` : 'Fuelling', 'p');
        if (k) stat('fuel', `${fmtNum(Math.floor(fuel))} / ${R.tank}`, st === 'ready' ? 'g' : 'p');
        if (on && st === 'fuelling' && !(b.useFuel > 0)) stat('warn', pipeNetOf(b.i) && pipeNetOf(b.i).drills.length ? 'Drills unpowered' : 'No ice drills', 'r');
        const sh = shuttleOf(b);
        if (sh && !b.supply) stat('rocket', ferrying(b) ? `Supplying ${shuttleNames(b, 'colony')}` : `Not supplying ${shuttleNames(b, 'colony')}`, ferrying(b) ? 'g' : 'r');
        if (mine && canFly(b)) button('Fly the rocket', 'pad', 'gold');
        if (mine && sh && !b.supply) button(ferrying(b) ? 'Launch rockets instead' : `Supply ${shuttleNames(b, 'colony')}`, ferrying(b) ? 'ferryoff' : 'ferryon');
        break;
      }
      default: break;
    }
    if (b.dmg > 0.01) stat('warn', `Damaged: ${(hpOf(b) - b.dmg).toFixed(1)} hits left`, 'r');
  }
  return { stats: S.join(''), btn };
}

// pointing at a settlement (with nothing else selected) shows the land it reaches
function drawReachHover(z) {
  if (game.tool || game.aiming || blueprint || !mouse.in || pointingAtBody()) return;
  const t = hoverTile();
  if (t && building[t.i] === BLD_CODE.settlement) { /* drawSettlementHover rings its zone */ }
  else if (t && building[t.i] && HARVESTS[buildingAt(t.i).type]) reachRing(t.i, '#f2c14e', z, [5, 5], CFG.collectorReach);
  else if (t && building[t.i] === BLD_CODE.mortar) reachRing(t.i, aiOf[t.i] ? 'rgba(255,122,107,0.9)' : '#f2c14e', z, [4, 5], CFG.weapons.shell.range);
  else if (t && building[t.i] === BLD_CODE.turret) reachRing(t.i, aiOf[t.i] ? 'rgba(255,122,107,0.9)' : '#f2c14e', z, [4, 5], turretRange(buildingAt(t.i)));
  else if (t && building[t.i] === BLD_CODE.airdef) reachRing(t.i, aiOf[t.i] ? 'rgba(120,200,255,0.9)' : '#f2c14e', z, [6, 5], CFG.airDefense.range);
}

// a vehicle you drive: the trail it has left and the vehicle itself (its card says the rest)
function drawVehicle(e, z) {
  const [sx, sy] = toScreen(...shownPos(e));
  if (e.trail.length > 1) {
    ctx.beginPath();
    e.trail.forEach((p, k) => { const [x, y] = toScreen(p[0], p[1]); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.lineTo(sx, sy);
    ctx.setLineDash([2, 8]); ctx.lineCap = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(242,193,78,0.75)'; ctx.stroke();
    ctx.setLineDash([]); ctx.lineCap = 'butt';
  }
  const size = clamp(z * 2.6, 26, 60), spr = e.kind === 'boat' ? SPR.boat : SPR.truck, left = Math.cos(e.a) < 0;
  ctx.save();
  ctx.translate(sx, sy);
  // the vehicle in the view nearest its heading, a wake or dust behind it as it goes
  const [ex, ey] = shownPos(e), sa = screenAngle(ex, ey, e.a), hdx = Math.cos(sa), hdy = Math.sin(sa);
  const sp = Math.hypot(e.vx || 0, e.vy || 0), top = e.kind === 'boat' ? 10 : 11;
  if (ANG[e.kind]) {
    ctx.restore();
    if (e.kind === 'boat') drawWake(sx - hdx * size * 0.25, sy - hdy * size * 0.15 + size * 0.15, hdx, hdy, size * 0.9, clamp(sp / top, 0, 1), e.id);
    else {
      const t = idx(Math.floor(ex), Math.floor(ey)), land = biome[t] === OCEAN ? 'grass' : landKey(t);
      drawDust(sx - hdx * size * 0.3, sy - hdy * size * 0.2 + size * 0.15, hdx, hdy, size, clamp(sp / top, 0, 1), DUST[land] || DUST.grass);
    }
    drawAngled(e.kind === 'truck' && ANG.crawler && onMoon(idx(Math.floor(ex), Math.floor(ey))) ? 'crawler' : e.kind, sx, sy, size, sa);   // (on the Moon a crawler)
  } else {
  ctx.save(); ctx.rotate(e.a);
  ctx.beginPath(); ctx.moveTo(size * 0.82, 0); ctx.lineTo(size * 0.62, -size * 0.13); ctx.lineTo(size * 0.62, size * 0.13); ctx.closePath();
  ctx.fillStyle = '#f2c14e'; ctx.fill();
  ctx.restore();
  if (e.kind === 'truck') { ctx.rotate(e.a); if (left) ctx.scale(1, -1); } else if (left) ctx.scale(-1, 1);
  if (spr.complete) ctx.drawImage(spr, -size / 2, -size / 2, size, size);
  ctx.restore();
  }
}

function drawSelection(z) {
  // buildings picked for copying: the same dashed ring round each
  if (game.selection.length) {
    const r = Math.max(z * 0.72, 5);
    for (const i of game.selection) { const [sx, sy] = toScreen(...tileCenter(i)); dashRing(sx, sy, r, '#f2c14e', { width: z < 8 ? 1.5 : 2, march: 6 }); }
  }
  // paste preview following the cursor
  if (blueprint && mouse.in && !mouse.dragged && !game.tool) {
    const t = hoverTile();
    if (t) {
      for (const o of pastePlan(t.x, t.y).tiles) {
        if (!inb(o.x, o.y)) continue;
        const [sx, sy] = toScreen(o.x, o.y);
        ctx.fillStyle = o.ok ? 'rgba(123,211,137,0.32)' : 'rgba(255,122,107,0.32)';
        ctx.fillRect(sx, sy, z, z);
        if (z >= CFG.cityZoom) drawSprite(o.type, o.x + 0.5, o.y + 0.5, z * 1.25, 0.55);
      }
    }
  }
  // the box being dragged
  if (mouse.selecting) {
    const x = Math.min(mouse.sx, mouse.x), y = Math.min(mouse.sy, mouse.y);
    const w = Math.abs(mouse.x - mouse.sx), h = Math.abs(mouse.y - mouse.sy);
    ctx.fillStyle = 'rgba(242,193,78,0.12)'; ctx.fillRect(x, y, w, h);
    ctx.setLineDash([6, 4]); ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.5, y + 0.5, w, h); ctx.setLineDash([]);
  }
}

// country names written across their territory when you're zoomed out (hidden up close, where you see the details)
// Outlined text, drawn once into a small image and reused while the words, size and colour stay the same.
// Outlined, letter-spaced text is one of the slowest things a canvas draws; stamping an image is cheap.
const TEXT_IMG = new Map();
function textImage(text, weight, size, spacing, lw, color) {
  size = Math.round(size * 2) / 2;                   // half-pixel steps, so zooming doesn't make a new image every frame
  const key = textKey(text, weight, size, spacing, lw, color);
  let im = TEXT_IMG.get(key);
  if (im) return im;
  if (TEXT_IMG.size > 400) TEXT_IMG.clear();        // the population numbers keep changing: forget old ones now and then
  const font = `${weight} ${size}px 'Segoe UI', Inter, Arial, sans-serif`;
  ctx.save(); ctx.font = font; ctx.letterSpacing = `${spacing}px`;
  const w = Math.ceil(ctx.measureText(text).width + spacing + lw * 2 + 4), h = Math.ceil(size * 1.5 + lw * 2);
  ctx.restore();
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr);
  const g = c.getContext('2d');
  g.scale(dpr, dpr);
  g.font = font; g.letterSpacing = `${spacing}px`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = lw; g.strokeStyle = 'rgba(10,14,24,0.75)'; g.strokeText(text, w / 2, h / 2);
  g.fillStyle = color; g.fillText(text, w / 2, h / 2);
  im = { c, w, h };
  TEXT_IMG.set(key, im);
  return im;
}
const POP_SHOWN = new WeakMap();                    // country/nation -> the population text on its label right now
const stampText = (im, x, y) => ctx.drawImage(im.c, x - im.w / 2, y - im.h / 2, im.w, im.h);

// A label's size follows the zoom, and a new image for every label at every step of a zoom was most of a zooming
// frame's work. So labels come in a ladder of sizes 10% apart, and each is drawn at the rung nearest its size,
// stretched or shrunk the last few percent: zooming reuses the same few images. (spacing: letter spacing per px of size)
// While the zoom is still moving, a label takes an image already made at a nearby rung if there is one (up to four
// rungs off): mid-zoom it makes no new images at all, only once the zoom has stopped somewhere new.
const textKey = (text, weight, size, spacing, lw, color) => `${text}|${weight}|${Math.round(size * 2) / 2}|${spacing}|${lw}|${color}|${dpr}`;
let labelZ = 0, labelZAt = 0;
function stampLabel(text, weight, size, spacing, lw, color, x, y) {
  const rung = Math.round(Math.log(size / 10) / Math.log(1.1));
  let q = 10 * 1.1 ** rung;
  if (performance.now() - labelZAt < 200) for (const d of [0, -1, 1, -2, 2, -3, 3, -4, 4]) {
    const qq = 10 * 1.1 ** (rung + d);
    if (TEXT_IMG.has(textKey(text, weight, qq, Math.round(qq * spacing), lw, color))) { q = qq; break; }
  }
  const im = textImage(text, weight, q, Math.round(q * spacing), lw, color), k = size / q;
  ctx.drawImage(im.c, x - im.w * k / 2, y - im.h * k / 2, im.w * k, im.h * k);
}
// a name that fits across the screen: the full name if there's room, else the short one, made smaller if it still won't fit
function fitName(full, short, useFull, size) {
  const room = cw - 16, wide = (t, s) => t.length * s * 0.82;
  const text = (useFull && wide(full, size) <= room ? full : short).toUpperCase();
  return [text, wide(text, size) > room ? Math.max(8, room / (text.length * 0.82)) : size];
}
// next to the name of a side you have a truce with: a green shield; once the truce is broken, a red one split in half
const truceMarkOf = side => inTruce(side, 'p' + ME) ? 'ok' : game.truceBroken && game.truceBroken[tkey(side, 'p' + ME)] ? 'broken' : null;
function shieldPath() {
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(7.5, -6); ctx.lineTo(7.5, 0); ctx.quadraticCurveTo(7, 6.5, 0, 10);
  ctx.quadraticCurveTo(-7, 6.5, -7.5, 0); ctx.lineTo(-7.5, -6); ctx.closePath();
}
function truceMark(x, y, size, kind) {
  if (!kind) return;
  const k = clamp(size / 11, 1, 2);
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.lineJoin = 'round';
  const face = (fill, edge) => { shieldPath(); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = edge; ctx.lineWidth = 1.6; ctx.stroke(); };
  if (kind === 'ok') {
    face('#3fae5a', '#1d5a2c');
    ctx.strokeStyle = '#eafbe9'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-3.2, 0.5); ctx.lineTo(-0.8, 3); ctx.lineTo(3.6, -2.6); ctx.stroke();
  } else {
    // two halves along a jagged crack, pulled apart and tipped outwards
    const crack = [[0.5, -10], [-1.5, -5], [1.5, -1], [-1, 3], [0.8, 11]];
    for (const side of [-1, 1]) {
      ctx.save(); ctx.translate(side * 1.8, side * 0.4); ctx.rotate(side * 0.14);
      ctx.beginPath(); ctx.moveTo(side * 12, -12);
      for (const [cx, cy] of crack) ctx.lineTo(cx, cy);
      ctx.lineTo(side * 12, 12); ctx.closePath(); ctx.clip();
      face('#d9453a', '#6e1a14');
      ctx.restore();
    }
  }
  ctx.restore();
}
let cardClosedAt = -1e9;                           // when a card's X was last pressed
// where each rival's name was drawn this frame: a click or tap on it opens that rival's card (truce, or break it)
let LABEL_HITS = [];
function addLabelHit(side, sx, sy, text, size, above) {
  const w = text.length * size * 0.68, pad = TOUCH ? 6 : 4;   // (the name itself, not the people count under it)
  let y0 = sy - size * (above ? 1.6 : 0.7) - pad, y1 = sy + size * 0.7 + pad;
  if (y1 - y0 < 44 && TOUCH) { const m = (y0 + y1) / 2; y0 = m - 22; y1 = m + 22; }
  LABEL_HITS.push({ side, x0: sx - w / 2 - size * 1.9 - pad, x1: sx + w / 2 + pad, y0, y1 });
}
function labelHit(x, y) {
  for (let k = LABEL_HITS.length - 1; k >= 0; k--) { const h = LABEL_HITS[k]; if (x >= h.x0 && x <= h.x1 && y >= h.y0 && y <= h.y1) return h.side; }
  return null;
}
function drawCountryLabels(z) {
  LABEL_HITS = [];
  if (z !== labelZ) { labelZ = z; labelZAt = performance.now(); }
  if (z < 0.15) return;
  const under = (who, people, sx, sy, size, color) => {   // the population, in smaller type under the name
    // the number changes nearly every tick: show a new one twice a second, so its image isn't redrawn 20 times a second
    const now = performance.now(), shown = POP_SHOWN.get(who);
    let txt = shown ? shown.txt : null;
    if (!shown || (now - shown.at > 500 && shown.n !== Math.floor(people))) {
      txt = `${fmtNum(people)} people`; POP_SHOWN.set(who, { txt, n: Math.floor(people), at: now });
    }
    const s2 = Math.max(10, size * 0.6);
    stampLabel(txt, 700, s2, 0, 3, color, sx, sy + size * 0.55 + s2 * 0.7);
  };
  for (const c of game.countries) {
    if (!c.alive || !c.tiles) continue;
    const span = Math.sqrt(c.tiles) * z;           // rough on-screen size of the country
    if (span < 18) continue;
    const [sx, sy0] = toScreen(c.lx, c.ly);
    const [text, size] = fitName(c.full, c.short, span > 140, clamp(span * 0.16, 11, 26));
    const sy = sy0 + (z < CFG.detailZoom ? 14 + size * 0.6 : z * 3.2);   // sit below the settlement at the centre
    const pc = c.player !== ME ? playerCol(c.player) : null;   // another player's country: their name over it, in their colour
    if (pc) { truceMark(sx - text.length * size * 0.4 - size * 0.9, sy - size * 0.1, size, truceMarkOf('p' + c.player)); addLabelHit('p' + c.player, sx, sy, text, size, true); }
    if (pc) stampLabel(playerName(c.player).toUpperCase(), 800, size * 0.7, 0.12, 4, `rgb(${pc.map(v => Math.round(v * 0.5 + 128)).join(',')})`, sx, sy - size * 1.05);
    stampLabel(text, 800, size, 0.12, 4, pc ? `rgb(${pc.map(v => Math.round(v * 0.4 + 150)).join(',')})` : c.id === game.active ? '#ffffff' : 'rgba(214,228,255,0.88)', sx, sy);
    under(c, c.people, sx, sy, size, '#f2c14e');
  }
  for (const n of game.nations) {
    if (!n.alive) continue;
    const span = Math.sqrt(n.tiles) * z;
    if (span < 18) {                               // too small for its name: just the shield (if any), which opens its card too
      const mk = n.tiles && truceMarkOf('n' + n.id);
      if (mk) { const [fx, fy] = toScreen(n.lx, n.ly); truceMark(fx, fy - 16, 12, mk); LABEL_HITS.push({ side: 'n' + n.id, x0: fx - 20, x1: fx + 20, y0: fy - 38, y1: fy + 4 }); }
      continue;
    }
    const [sx, sy0] = toScreen(n.lx, n.ly);
    const [text, size] = fitName(n.full, n.short, span > 160, clamp(span * 0.14, 10, 22));
    const sy = sy0 + (z < CFG.cityZoom ? 14 + size * 0.6 : 0);
    const [r, g, b] = n.col;
    stampLabel(text, 800, size, 0.12, 4, `rgb(${Math.min(255, r + 60)},${Math.min(255, g + 60)},${Math.min(255, b + 60)})`, sx, sy);
    truceMark(sx - text.length * size * 0.4 - size * 0.9, sy - size * 0.1, size, truceMarkOf('n' + n.id));
    addLabelHit('n' + n.id, sx, sy, text, size, false);
    under(n, n.people, sx, sy, size, 'rgba(255,255,255,0.85)');
  }
}

function nearestFrontier(tx, ty) {
  let best = null, bd = Infinity;
  for (const i of frontier) {
    const d = (i % W - tx) ** 2 + (((i / W) | 0) - ty) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best == null ? [tx, ty] : [best % W + 0.5, ((best / W) | 0) + 0.5];
}

// ======================================================================
// input
// ======================================================================
// left-drag = select box · right/middle-drag = pan · plain clicks = actions
const mouse = { x: 0, y: 0, down: -1, sx: 0, sy: 0, dragged: false, selecting: false, camX: 0, camY: 0, in: false };

function hoverTile() {
  const [wx, wy] = toWorld(mouse.x, mouse.y);
  const x = Math.floor(wx), y = Math.floor(wy);
  return inb(x, y) ? { x, y, i: idx(x, y) } : null;
}

canvas.addEventListener('contextmenu', e => e.preventDefault());
// Hold right-click (on a touch screen: keep holding the long press) on one of your buildings to demolish it.
// A ring fills around it while you hold; let go or move away first and nothing happens.
const HOLD_MS = 900;
const hold = { i: -1, t0: 0, fired: 0 };
function startHold(x, y) {
  const b = pickAt(x, y), [wx, wy] = toWorld(x, y);
  if (!b || kindOf(b) !== 'building' || !isMine(b.i) || game.tool || game.aiming || blueprint) return;
  if (Math.max(Math.abs(Math.floor(wx) - b.i % W), Math.abs(Math.floor(wy) - ((b.i / W) | 0))) > 1) return;   // right on it, not just near
  hold.i = b.i; hold.t0 = performance.now();
}
const cancelHold = () => { hold.i = -1; };
function stepHold() {
  if (hold.i < 0) return;
  if (!building[hold.i] || !isMine(hold.i)) return cancelHold();
  if (performance.now() - hold.t0 < HOLD_MS) return;
  const i = hold.i;
  hold.i = -1; hold.fired = performance.now();
  if (navigator.vibrate) navigator.vibrate(25);
  act({ t: 'demolish', i });
}
function drawHold() {                              // the ring that fills while you hold
  if (hold.i < 0) return;
  const f = clamp((performance.now() - hold.t0) / HOLD_MS, 0, 1), [sx, sy] = toScreen(hold.i % W + 0.5, ((hold.i / W) | 0) + 0.5);
  const r = clamp(cam.zoom * 0.9, 14, 40);
  ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#ff6b5b'; ctx.beginPath(); ctx.arc(sx, sy, r, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); ctx.stroke();
  ctx.font = "700 12px 'Segoe UI', Arial, sans-serif"; ctx.textAlign = 'center'; ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(4,6,12,0.85)'; ctx.strokeText('Demolish', sx, sy - r - 8); ctx.fillStyle = '#ffb3a8'; ctx.fillText('Demolish', sx, sy - r - 8);
  ctx.restore();
}
canvas.addEventListener('mousedown', e => {
  if (performance.now() - lastTouch < 800) return;   // the browser's copy of a tap: the touch code has it
  mouse.x = e.clientX; mouse.y = e.clientY; mouse.in = true;
  mouse.down = e.button; mouse.sx = e.clientX; mouse.sy = e.clientY; cam.anim = null;
  mouse.dragged = false; mouse.selecting = false; mouse.camX = cam.x; mouse.camY = cam.y;
  mouse.offX = cam.offX; mouse.offY = cam.offY;
  if (e.button === 1) e.preventDefault();   // no browser autoscroll on middle-drag
  if (e.button === 2) startHold(e.clientX, e.clientY);
  if (e.button === 0 && laserMode && game.flying && game.flying.ship) { laserHeld = true; mouse.down = -1; }   // firing, not dragging
});
window.addEventListener('mousemove', e => {
  mouse.x = e.clientX; mouse.y = e.clientY;
  if (mouse.down < 0) return;
  const dx = e.clientX - mouse.sx, dy = e.clientY - mouse.sy;
  if (!mouse.dragged && Math.hypot(dx, dy) > 5) {
    mouse.dragged = true; cancelHold();
    if (mouse.down === 0 && !centreAim()) mouse.selecting = true;   // (aiming a missile: a left drag moves the map)
    else canvas.classList.add('dragging');
  }
  if (mouse.dragged && !mouse.selecting) {
    if (cam.follow) { cam.offX = mouse.offX - dx / cam.zoom; cam.offY = mouse.offY - dy / cam.zoom; }
    else { if (camRide && !game.flying) camRide = null; cam.x = mouse.camX - dx / cam.zoom; cam.y = mouse.camY - dy / cam.zoom; clampCam(); }
  }
});
window.addEventListener('mouseup', e => {
  if (e.button === 0 && laserHeld && !fingers.size) { laserHeld = false; return; }
  const wasDrag = mouse.dragged, wasSel = mouse.selecting, btn = mouse.down;
  mouse.down = -1; mouse.dragged = false; mouse.selecting = false; canvas.classList.remove('dragging');
  cancelHold();
  if (btn < 0) return;
  if (btn === 2 && performance.now() - hold.fired < 400) return;   // that hold demolished something: not a right-click too
  mouse.x = e.clientX; mouse.y = e.clientY;
  if (wasSel) { finishSelection(mouse.sx, mouse.sy, e.clientX, e.clientY); return; }
  if (wasDrag || e.target !== canvas) return;
  clickAt(btn, e.clientX, e.clientY);
});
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
      case 'bridge': return buildBridge(cmd.s, cmd.i);
      case 'push': return startPush(cmd.x, cmd.y, clamp(+cmd.pct || 25, 1, 100));
      case 'halt': return haltPushes();
      case 'cheat': return cheatAs(PID, cmd);
      case 'fire': return cmd.ship != null ? fireAtShip(+cmd.ship, cmd.w === 'nuke' ? 'nuke' : 'missile') : fireMissile(cmd.x, cmd.y, cmd.w === 'nuke' ? 'nuke' : 'missile');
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
      case 'supply':
        if (!own || b.type !== 'pad') return;
        if (cmd.n != null && !canSupplyStation(game.orbitals.find(o => o.n === cmd.n), countryAt(b.i))) return;
        b.supply = cmd.n ?? null;
        return toast(b.supply != null ? `This pad now keeps Space Station ${b.supply} supplied` : 'This pad builds rockets for you to fly again');
      case 'expand': {
        const st = game.orbitals.find(o => o.n === cmd.n);
        return st && stationPlayer(st) === PID ? expandStation(st) : undefined;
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
      case 'engine': {
        const f = game.flights.find(q => q.n === cmd.id && !q.done);
        if (!f || (f.player ?? 0) !== PID) return;
        if (cmd.on === false) { f.engine = false; return; }
        return toggleEngine(f);
      }
      case 'station': {
        const f = game.flights.find(q => q.n === cmd.id && !q.done);
        return f && !f.ship && (f.player ?? 0) === PID ? makeStation(f) : undefined;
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

// a click (or a tap: btn 0; a long press: btn 2) at a screen point
function clickAt(btn, x, y) {
  mouse.x = x; mouse.y = y;
  if (picking) { if (btn === 0) { const [wx, wy] = toWorld(x, y); setPickSpot(Math.floor(wx), Math.floor(wy)); } return; }   // choosing where to start
  // a plain click on any body (or your world from far out) locks onto it
  if (btn === 0 && centreAim()) return;           // aiming a missile: drag the map, press Fire
  if (btn === 0 && game.aiming) { const sh = shipAt(x, y); if (sh) { act({ t: 'fire', ship: sh.n, w: game.aimKind || 'missile' }); return; } }
  if (btn === 0 && game.aiming) { const t = hoverTile(); if (t) act({ t: 'fire', x: t.x, y: t.y, w: game.aimKind || 'missile' }); return; }
  if (btn === 2 && game.aiming) { setAiming(false); return; }
  if (camRide && !game.flying && pickAt(x, y) !== camRide.o) camRide = null;   // a click anywhere else lets go of a station
  if (btn === 0 && !game.tool) {
    const fl = pickAt(x, y);
    if (kindOf(fl) === 'orbital') {
      if (camRide && camRide.o === fl) return;
      inspect(fl); rideWith(fl);
      toast(say(`Following Space Station ${fl.n}: click anywhere else, pan, or press Esc to let go`, `Following Space Station ${fl.n}: tap anywhere else or pan to let go`));
      return;
    }
    if (kindOf(fl) === 'flight') { if (!canPilot(fl)) return toast('That rocket belongs to another player'); if (game.flying !== fl) { takeRocket(fl); toast(`Flying ${vName(fl).toLowerCase()}. Space: engine on / off · E / Q: throttle · A / D: turn`); } return; }
    const [wx, wy] = toWorld(x, y);
    const body = bodyUnder(wx, wy);
    if (body && cam.follow !== body.id) {
      const pb = body.id === 'moon' ? moonBuildingAt(...worldToMoon(wx, wy)) : null;   // (your building there: its card too, not just the lock)
      followBody(body.id);
      if (pb) inspect(pb);
      return;
    }
    if (!body && !onLockedBody(wx, wy) && worldLockable() && overWorld(wx, wy)) { lockWorld(); return; }
  }
  // a rival's name on the map (or its shield): its card, to offer a truce or break one
  if ((btn === 0 || btn === 2) && !game.tool && !blueprint && !game.over) {
    const s = labelHit(x, y);
    if (s && performance.now() - cardClosedAt < 400) return;   // the tap that just closed its card
    if (s && sideAlive(s)) { inspect(rivalObj(s)); return; }
  }
  const t = hoverTile();
  let pb = null;
  if (!t) return;
  if (game.over) { if (ARENA) return; const d = $('died'); if (d) d.classList.remove('min'); else youDied(); return; }
  if (btn === 0) {
    if (game.tool === 'bridge') bridgeClick(t.i);
    else if (game.tool) act({ t: 'build', i: t.i, type: game.tool });
    else if (blueprint) clearSelection();          // with a selection, a click just deselects
    else if ((pb = pickAt(x, y)) && mineOf(pb)) {   // anything of yours: open its card
      inspect(pb);
      if (kindOf(pb) === 'building') {             // a building: view its country too
        const c = countryAt(pb.i);
        if (c && cam.zoom < CFG.cityZoom) flyToCountry(c);
        else if (c) game.active = c.id;
      }
    }
    else if (truceAt(t.i, ME)) toast(`You have a truce with ${sideName(rivalAt(t.i))}: ${say('click', 'tap')} its name to break it first`);   // never an attack
    else if (owner[t.i] && !isMine(t.i)) { tips.pushed = true; tips.pushes++; act({ t: 'push', x: t.x, y: t.y, pct: game.sendPct }); }   // another player's land: attack it
    else if (owner[t.i]) {                         // clicking inside one of your countries selects it
      inspect(null);
      const c = countryAt(t.i);
      if (c && cam.zoom < CFG.cityZoom) flyToCountry(c);
      else if (c && c.id !== game.active) { game.active = c.id; toast(`Viewing ${c.full}`); }
    } else { tips.pushed = true; tips.pushes++; act({ t: 'push', x: t.x, y: t.y, pct: game.sendPct }); }
  } else if (btn === 2) {
    if (game.tool === 'bridge' && game.bridgeStart != null) game.bridgeStart = null;   // pick another start
    else if (game.tool) setTool(null);
    else if (blueprint) clearSelection();
    else if (rivalAt(t.i) && !TOUCH) inspect(rivalObj(rivalAt(t.i)));   // a rival's land (right-click): its card, to offer a truce
    else if (!owner[t.i]) toast(`Expeditions leave from a station or port: ${say('click', 'tap')} one and launch.`);
  }
}
canvas.addEventListener('mouseenter', () => { mouse.in = true; });
canvas.addEventListener('mouseleave', () => { mouse.in = false; });
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  cam.anim = null;
  // the wheel sets where the zoom is going; stepZoom glides there over a few frames
  const from = zoomGoal && zoomGoal.last === cam.zoom ? zoomGoal.z : cam.zoom;
  zoomGoal = { z: clamp(from * Math.exp(-e.deltaY * 0.0022), CFG.zoomMin, CFG.zoomMax), sx: e.clientX, sy: e.clientY, last: cam.zoom };
}, { passive: false });
let zoomGoal = null;
function stepZoom(dt) {
  const g = zoomGoal;
  if (!g) return;
  if (g.last !== cam.zoom || cam.anim) { zoomGoal = null; return; }   // something else moved the zoom: it wins
  const [bx, by] = toWorldRaw(g.sx, g.sy);
  const k = 1 - Math.exp(-dt * 16);                // about 90% of the way in 0.15 s
  const near = Math.abs(Math.log(g.z / cam.zoom)) < 0.002;
  cam.zoom = near ? g.z : cam.zoom * Math.pow(g.z / cam.zoom, k);
  const [ax, ay] = toWorldRaw(g.sx, g.sy);
  nudgeCam(bx - ax, by - ay);
  if (near) zoomGoal = null; else g.last = cam.zoom;
}

// double-click a body to lock onto it; double-click empty space to let go. A double-click on the body you're locked
// onto (quick clicks pushing your border on the Moon) is just two clicks: it keeps the lock
canvas.addEventListener('dblclick', e => {
  if (performance.now() - lastTouch < 800) return;
  const [wx, wy] = toWorld(e.clientX, e.clientY);
  if (onLockedBody(wx, wy)) return;
  const body = bodyUnder(wx, wy);
  if (body) followBody(body.id);
  else if (worldLockable() && overWorld(wx, wy)) lockWorld();
  else if (cam.follow) { stopFollow(); toast('Let go'); }
});

const keys = new Set();
window.addEventListener('keydown', e => {
  // Ctrl / Alt / Cmd combinations belong to the browser (Ctrl+R reloads, Ctrl+C copies): never let them
  // paste a blueprint, aim a missile or lock onto a planet on the way
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  keys.add(e.key.toLowerCase());
  const k = e.key.toLowerCase();
  const slot = SLOT_KEYS.indexOf(k);
  if (slot >= 0 && !e.repeat) {
    const t = shownBar().slots[slot];               // the bar on show: the Moon's while it shows Moon prices
    if (t && isUnlocked(t, ME)) setTool(game.tool === t ? null : t);
    else if (!t) toggleBuildMenu(true);
  }
  if (k === 'escape') cancelAll(true);           // (Esc keeps the camera on the Moon or planet you're locked onto)
  if (k === ' ' && inspected && kindOf(inspected) === 'building' && inspected.type === 'pad' && isMine(inspected.i) && canFly(inspected) && !game.aiming && !game.driving && !game.flying) {
    e.preventDefault(); if (!e.repeat) act({ t: 'pad', i: inspected.i }); return;   // a ready pad's card open: Space flies its rocket (engine still off)
  }
  else if ((k === ' ' || k === 'enter') && centreAim() && !game.driving && !game.flying) { e.preventDefault(); if (!e.repeat) launchAim(); }
  else if ((k === ' ' || k === 'enter') && !TOUCH && game.aiming && (game.aimKind || 'missile') === 'missile' && !game.driving && !game.flying) {
    e.preventDefault();                            // computers: Space fires a missile at the spot under the mouse
    const t = mouse.in ? hoverTile() : null;
    if (!e.repeat && t) act({ t: 'fire', x: t.x, y: t.y, w: 'missile' });
  }
  if (k === ' ' && game.driving) { e.preventDefault(); if (!e.repeat) act({ t: 'settle', id: game.driving.id }); }
  if (k === 'x' && !e.repeat) nextVehicle();
  if (k === 'l' && !e.repeat && game.flying && game.flying.ship) toggleLaser();
  if (k === 'v' && !e.repeat && game.flying && game.flying.ship && laserMode) toggleLaserView();
  if (k.startsWith('arrow') && (game.driving || game.flying)) e.preventDefault();
  if (k === ' ' && game.flying) { e.preventDefault(); if (!e.repeat) act(canMoonSettle(game.flying) ? { t: 'moonsettle', id: game.flying.n } : { t: 'engine', id: game.flying.n }); }
  if (k === 'enter' && game.flying && !game.flying.ship) { e.preventDefault(); if (!e.repeat) act({ t: 'station', id: game.flying.n }); }   // in orbit: make it a space station
  if (k === 'f' && !e.repeat) toggleAim('missile');
  if (k === 'k' && !e.repeat) toggleAim('nuke');
  if (k === 'e' && !e.repeat && !game.flying) toggleBuildMenu();   // flying, E is throttle up
  if (k === 't' && !e.repeat) toggleTechTree();
  if (k === 'c' && !e.repeat) {
    const t = mouse.in ? hoverTile() : null;
    if (t) act({ t: 'paste', x: t.x, y: t.y, items: blueprint ? blueprint.items : null });
  }
  if (k === 'm') toggleMapView();
  // lock-on key: L for the Moon (press again to let go). The other worlds have no key any more (R, V, Z, P, G, U sent
  // players flying off to far planets by accident): click one in space to follow it.
  if (!e.repeat) for (const en of LOCKABLE) {
    if (en.id !== 'moon' || en.key !== k || (k === 'l' && game.flying && game.flying.ship) || (k === 'v' && game.flying && game.flying.ship && laserMode)) continue;   // (flying a warship, L is its laser)
    if (cam.follow === en.id) { stopFollow(); toast(`Let go of ${en.name}`); } else followBody(en.id);
  }
  if (k === 'h') goHome();
  if (k === 'tab') { e.preventDefault(); nextCountry(e.shiftKey ? -1 : 1); }
  if ('wasd'.includes(k) || k.startsWith('arrow')) cam.anim = null;
  if (k === 'backspace' && !e.repeat) { e.preventDefault(); goToLastAlert(); }
  if (k === 'n' && !e.repeat) {
    keys.clear();                                  // the dialog swallows the key-up
    if (confirm('Start a new map? This deletes your saved game.')) newGame();
  }
});
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
// a key held while the window loses focus never sends its key-up: forget held keys, or the camera
// (or the truck you drive) keeps going on its own when you come back
// (switching apps can swallow key-ups and pointer-ups too: never finish a hold, a drag-to-build or a laser burst
// after the window has lost focus)
function releaseInputs() {
  keys.clear(); laserHeld = false;
  cancelHold(); clearTimeout(tch.timer); fingers.clear(); tch.pending = null;
  mouse.down = -1; mouse.dragged = false; mouse.selecting = false;
  canvas.classList.remove('dragging');
  if (barDrag && barDrag.moved) { setTool(null); mouse.in = false; }
  barDrag = null;
  for (const b of document.querySelectorAll('#dpad .on')) b.classList.remove('on');
}
window.addEventListener('blur', releaseInputs);
window.addEventListener('pagehide', releaseInputs);
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseInputs(); });
// typing in the chat box swallows key releases: let go of held keys when it takes focus
document.addEventListener('focusin', e => { if (e.target.matches('input, textarea')) keys.clear(); });

// Esc: let go of whatever you're doing. keepLock (Esc on a computer): stay locked onto the Moon or planet you follow,
// so a stray Esc never throws you off it (L, or a double-click on empty space, lets go). The phone's Cancel still lets go
function cancelAll(keepLock) {
  if ((game.tool || game.aiming) && !menuOpen) { setTool(null); setAiming(false); return; }
  if (game.flying && !game.tool && !menuOpen && !game.aiming) {
    parkRocket();
  }
  if (game.driving && !game.tool && !menuOpen && !game.aiming) { game.driving = null; toast(say('Parked. Press X to take the wheel again.', 'Parked. Tap Drive to take the wheel again.')); }
  setTool(null); clearSelection(); if (!keepLock) stopFollow(); setAiming(false); if (menuOpen) toggleBuildMenu(false); if (techOpen) toggleTechTree(false); if (bookOpen) toggleTipBook(false);
  inspect(null); camRide = null;
  if (logOpen) toggleLog(false);
}
// home: fly back to where you started; from a map or orbit view, come back down to the land too
function goHome() {
  game.driving = null; stopFollow(); camRide = null;
  if (mapStage) { savedView = null; mapStage = 0; }
  // your biggest country (in a shared world your own, not the host's); where you started if you have none
  const big = myCountries().filter(c => c.tiles).sort((a, b) => b.people - a.people)[0];
  if (big) game.active = big.id;
  const [x, y] = big ? [big.lx, big.ly] : [spawn.x + 0.5, spawn.y + 0.5];
  flyCam(x, y, cam.zoom < CFG.cityZoom ? CFG.startZoom * 0.7 : cam.zoom);
}
function nextCountry(dir) {
  const alive = myCountries().filter(c => c.tiles);
  if (!alive.length) return;
  const j = alive.indexOf(activeCountry());
  flyToCountry(alive[(j + (dir < 0 ? alive.length - 1 : 1)) % alive.length]);
}

// ---------- touch: one finger pans, two pinch-zoom, a tap is a click, a long press a right-click ----------
// Building and firing take two taps: the first shows the preview (reach, cost, range), a second tap on
// the same spot builds or fires. Box select and copy-paste stay mouse-only.
let lastTouch = -1e9;
const fingers = new Map();                         // finger id -> its last position
const tch = { drag: false, long: false, sx: 0, sy: 0, timer: 0, pending: null, hints: 0 };
function fingerMid() { const [a, b] = [...fingers.values()]; return [(a.x + b.x) / 2, (a.y + b.y) / 2, Math.hypot(a.x - b.x, a.y - b.y)]; }
// A finger whose lift the page never heard about (lifted over a card, a system swipe, a notification...) stayed in
// `fingers` for good, so every later one-finger drag was taken for a pinch and zoomed. The browser's touch events
// say how many fingers are really on the glass: anything beyond that is a ghost, and the one that's gone longest goes.
let liveTouches = -1;                              // (-1: no touch events seen, e.g. a pen: nothing to check against)
for (const t of ['touchstart', 'touchmove', 'touchend', 'touchcancel'])
  window.addEventListener(t, e => { liveTouches = e.touches.length; }, { capture: true, passive: true });
function dropGhosts(keep) {
  while (liveTouches >= 0 && fingers.size > liveTouches) {
    let old = null, t = Infinity;
    for (const [id, f] of fingers) if (id !== keep && f.t < t) { old = id; t = f.t; }
    if (old === null) break;
    fingers.delete(old);
  }
}
canvas.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse') return;
  e.preventDefault(); lastTouch = performance.now();
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* (a pointer already gone) */ }
  dropGhosts();                                    // (this finger's own touchstart comes after: the count is of the others)
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: lastTouch });
  cam.anim = null;
  clearTimeout(tch.timer);
  if (fingers.size === 1 && laserMode && game.flying && game.flying.ship) {
    laserHeld = true; laserAt = [e.clientX, e.clientY]; tch.drag = true; tch.long = true; return;
  }
  laserHeld = false;
  if (fingers.size === 1) {
    tch.drag = false; tch.long = false; tch.sx = e.clientX; tch.sy = e.clientY;
    tch.timer = setTimeout(() => {               // held still: a right-click (put the tool down)
      if (fingers.size !== 1 || tch.drag) return;
      tch.long = true; tch.pending = null;
      if (navigator.vibrate) navigator.vibrate(12);
      // keep holding on one of your buildings: demolish it (not when this press just put a tool down on it)
      if (!game.tool && !game.aiming && !blueprint) startHold(tch.sx, tch.sy);
      clickAt(2, tch.sx, tch.sy);
    }, 500);
  } else { tch.drag = true; cancelHold(); }         // a second finger: a pinch, never a tap or a demolition
});
canvas.addEventListener('pointermove', e => {
  const f = e.pointerType !== 'mouse' && fingers.get(e.pointerId);
  if (!f) return;
  lastTouch = f.t = performance.now();
  dropGhosts(e.pointerId);                         // (a finger lifted unheard mid-pinch: carry on as a one-finger pan)
  if (fingers.size >= 2) {
    const [mx0, my0, d0] = fingerMid();
    f.x = e.clientX; f.y = e.clientY;
    const [mx1, my1, d1] = fingerMid();
    const [bx, by] = toWorldRaw(mx1, my1);
    if (d0 > 0) cam.zoom = clamp(cam.zoom * d1 / d0, CFG.zoomMin, CFG.zoomMax);
    const [ax, ay] = toWorldRaw(mx1, my1);
    nudgeCam(bx - ax, by - ay);
    nudgeScreen(-(mx1 - mx0) / cam.zoom, -(my1 - my0) / cam.zoom);
    return;
  }
  if (laserHeld && fingers.size === 1) { laserAt = [e.clientX, e.clientY]; f.x = e.clientX; f.y = e.clientY; return; }
  if (!tch.drag && Math.hypot(e.clientX - tch.sx, e.clientY - tch.sy) > 10) { tch.drag = true; clearTimeout(tch.timer); cancelHold(); }
  if (tch.drag && !tch.long) { if (camRide && !game.flying && fingers.size < 2) camRide = null; nudgeScreen(-(e.clientX - f.x) / cam.zoom, -(e.clientY - f.y) / cam.zoom); }
  f.x = e.clientX; f.y = e.clientY;
});
function liftFinger(e, cancelled) {
  if (e.pointerType === 'mouse' || !fingers.delete(e.pointerId)) return;
  lastTouch = performance.now();
  if (!fingers.size) laserHeld = false;
  cancelHold();
  clearTimeout(tch.timer);
  if (fingers.size || cancelled || tch.drag || tch.long) return;
  touchTap(e.clientX, e.clientY);
}
canvas.addEventListener('pointerup', e => liftFinger(e, false));
canvas.addEventListener('pointercancel', e => liftFinger(e, true));
canvas.addEventListener('lostpointercapture', e => liftFinger(e, true));   // (a finger the page lost track of)
// (and wherever else a finger is lifted: a capture that didn't take sends its lift to whatever is under it)
window.addEventListener('pointerup', e => { if (e.target !== canvas) liftFinger(e, true); }, true);
window.addEventListener('pointercancel', e => { if (e.target !== canvas) liftFinger(e, true); }, true);
function touchTap(x, y) {
  if (game.aiming && !centreAim()) { const sh = shipAt(x, y); if (sh) { tch.pending = null; act({ t: 'fire', ship: sh.n, w: game.aimKind || 'missile' }); return; } }
  const [wx, wy] = toWorld(x, y), tx = Math.floor(wx), ty = Math.floor(wy);
  if ((game.tool || (game.aiming && !centreAim())) && inb(tx, ty)) {
    const p = tch.pending;
    if (!p || p.tool !== (game.tool || 'aim') || Math.hypot(tx - p.x, ty - p.y) > Math.max(1, 28 / cam.zoom)) {
      tch.pending = { x: tx, y: ty, tool: game.tool || 'aim' };
      mouse.x = x; mouse.y = y; mouse.in = true;    // the preview sits where you tapped
      if (tch.hints++ < 3) toast(game.aiming ? 'Tap again to fire here' : 'Tap again to build here · long-press to put it down');
      return;
    }
    [x, y] = toScreen(p.x + 0.5, p.y + 0.5);       // the second tap acts on the spot you previewed
    tch.pending = null;
    clickAt(0, x, y);
    mouse.in = !!(game.tool || game.aiming);
    return;
  }
  tch.pending = null;
  if (inspected && inspected.rival && !game.tool && !game.aiming && labelHit(x, y) !== inspected.rival) { inspect(null); cardClosedAt = performance.now(); return; }
  clickAt(0, x, y);
  mouse.in = !!(game.tool || game.aiming);
}

// ---------- touch screens: drag a building out of the bar onto the map to build it ----------
// Press a building in the bar and drag: a ghost of it follows a little above your finger, with its zone, and the help
// under the top bar says what's wrong with a spot that won't do. Let go on the map to build there; let go on a bad
// spot or back on the bar and nothing is built or spent. Holding the ghost near an edge scrolls the map.
// A bridge: drag from your coast across the water and let go on the far side. A plain tap on a slot says what it is.
// (a mouse on a touch screen still clicks the old way). A click is judged by the press that started it: iPhones can
// report a finger tap's click as a mouse click, which sent menu picks down the mouse path, so a building only reached
// the bar's recent slots once you had built it, and the expensive ones like the nuclear plant or silo never did.
let pressType = TOUCH ? 'touch' : 'mouse';
addEventListener('pointerdown', e => { pressType = e.pointerType || pressType; if (e.pointerType && e.pointerType !== 'mouse') lastTouch = performance.now(); }, true);
addEventListener('pointerup', e => { if (e.pointerType && e.pointerType !== 'mouse') lastTouch = performance.now(); }, true);   // (the copy comes after the finger lifts)
const touchPick = e => TOUCH && (e.type === 'click' ? pressType : e.pointerType) !== 'mouse';
const DRAG_LIFT = 56;                              // the ghost sits this far above the finger, so the finger doesn't hide it
let barDrag = null, barHints = 0;
// a pick from the build menu: onto the first of the bar's two recent slots (unless it's on the bar already)
function toBar(type) {
  const { slots, used, moon } = shownBar();
  let k = slots.indexOf(type);
  if (k < 0 && !fitsBar(type, moon)) { renderBuildBar(); return; }   // (a dimmed card: no use on this world, so not on its bar)
  if (k < 0) {
    slots[4] = slots[3]; used[4] = used[3];
    slots[3] = type; used[3] = ++game.useTick; k = 3;
  }
  renderBuildBar();
  const el = $('build').children[k];
  if (el) { el.classList.add('just'); setTimeout(() => el.classList.remove('just'), 900); }
  if (barHints++ < 3) toast(`${CFG.buildings[type].name}: drag it from the bar onto the map to build`);
}
// the map between the bars, where a drop builds
const mapBand = () => [$('topbar').offsetHeight, $('bottom').getBoundingClientRect().top];
function bindBarDrag() {
  const bar = $('build');
  bar.addEventListener('pointerdown', e => {
    const el = e.target.closest('.bbtn[data-type]');
    if (!el || !touchPick(e) || !isUnlocked(el.dataset.type, ME) || barDrag) return;
    e.preventDefault();
    try { bar.setPointerCapture(e.pointerId); } catch (_) {}   // (the bar can be redrawn mid-drag: hold on to the finger here, not on the slot)
    barDrag = { id: e.pointerId, type: el.dataset.type, sx: e.clientX, sy: e.clientY, fx: e.clientX, fy: e.clientY, moved: false, out: false };
  });
  bar.addEventListener('pointermove', e => {
    const d = barDrag;
    if (!d || e.pointerId !== d.id) return;
    d.fx = e.clientX; d.fy = e.clientY;
    if (!d.moved && Math.hypot(d.fx - d.sx, d.fy - d.sy) > 8) {
      d.moved = true; tips.dragged = true;
      if (menuOpen) toggleBuildMenu(false);
      if (techOpen) toggleTechTree(false);
      inspect(null); setAiming(false);
      setTool(d.type);
    }
    if (d.moved) barDragAim();
  });
  const end = cancelled => e => {
    const d = barDrag;
    if (!d || e.pointerId !== d.id) return;
    // drop where the finger really let go, against where the bars are now (they can move, e.g. on rotation)
    if (!cancelled && d.moved) { d.fx = e.clientX; d.fy = e.clientY; barDragAim(); }
    barDrag = null;
    if (!d.moved) { if (!cancelled) sayBarSlot(d.type); return; }
    const t = !cancelled && mouse.in ? hoverTile() : null;
    if (t && !game.over) dropBuilding(d.type, t.i);
    setTool(null);
    mouse.in = false;
  };
  bar.addEventListener('pointerup', end(false));
  bar.addEventListener('pointercancel', end(true));
  bar.addEventListener('lostpointercapture', end(true));
}
// where the ghost is: above the finger, and only over the map (dragging back onto the bar puts it away)
function barDragAim() {
  const d = barDrag, [top, bot] = mapBand();
  mouse.x = d.fx; mouse.y = d.fy - DRAG_LIFT;
  mouse.in = d.fy < bot && mouse.y > top;
  if (d.fy < bot - 60) d.out = true;               // it has been out on the map: from now on the bottom edge scrolls too
  if (d.type === 'bridge' && mouse.in) {           // a bridge starts at the last tile of your land the ghost crossed
    const t = hoverTile();
    if (t && isMine(t.i)) game.bridgeStart = t.i;
  }
}
// every frame while dragging: near an edge of the map the view scrolls that way, faster the closer you are
function stepBarDrag(dt) {
  const d = barDrag;
  if (!d || !d.moved) return;
  const [top, bot] = mapBand(), E = 44, gy = d.fy - DRAG_LIFT;
  const push = (gap) => gap < E ? (1 - Math.max(0, gap) / E) : 0;
  const vx = push(cw - d.fx) - push(d.fx), vy = push(gy - top) * -1 + (d.out ? push(bot - d.fy) : 0);
  if ((vx || vy) && mouse.in) { const sp = 520 * dt / cam.zoom; nudgeScreen(vx * sp, vy * sp); camRide = null; }   // (a Moon lock stays: the scroll moves the view across the Moon, which keeps following it)
  barDragAim();
}
// let go on the map: build it there, or say why not
function dropBuilding(type, i) {
  if (type === 'bridge') {
    const st = game.bridgeStart;
    if (st == null || st === i) return toast('Drag the bridge from your coast across the water, and let go on the land on the far side');
    return bridgeClick(i);
  }
  const why = canBuild(i, type);
  if (why) return toast(why.replace(/^Click one of your (\w+)s: a/, 'Drop it on one of your $1s: a'));
  act({ t: 'build', i, type });
}
// a plain tap on a slot: what it is and what it costs
function sayBarSlot(type) {
  const b = CFG.buildings[type], cost = Object.entries(shownCost(type)).filter(([, n]) => n > 0).map(([r, n]) => `${n} ${r}`).join(' · ');
  toast(`${b.name}${cost ? ': ' + cost : ''}. Drag it onto the map to build.`);
}

// on-screen buttons for touch screens: the keys, and a steering pad while you drive
function bindTouchButtons() {
  const onAct = e => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const what = b.dataset.act;
    if (what === 'build') toggleBuildMenu();
    else if (what === 'fire') toggleAim('missile');
    else if (what === 'nuke') toggleAim('nuke');
    else if (what === 'next') nextCountry(1);
    else if (what === 'map') toggleMapView();
    else if (what === 'home') goHome();
    else if (what === 'drive') nextVehicle();
    else if (what === 'cancel') cancelAll();
    else if (what === 'log') toggleLog();
    else if (what === 'tech') toggleTechTree();
    else if (what === 'tips') toggleTipBook();
  };
  bindBarDrag();
  $('tbar').addEventListener('click', onAct);
  $('mt-menu').addEventListener('click', onAct);
  // phones: the menu button at the top right opens more options; picking one closes them again
  const more = on => { $('mt-morepanel').classList.toggle('show', on); $('mt-more').classList.toggle('on', on); };
  $('mt-more').addEventListener('click', () => more(!$('mt-morepanel').classList.contains('show')));
  $('mt-expand').addEventListener('click', () => $('topbar').click());
  document.querySelector('#inspect .imore').addEventListener('click', () => $('inspect').classList.toggle('more'));
  document.querySelector('#inspect .iinfo').addEventListener('click', () => { $('inspect').classList.toggle('more'); updateInspect(); });
  $('mt-morepanel').addEventListener('click', e => { if (e.target.closest('button[data-act]')) { onAct(e); more(false); } });
  // phones: the bottom sheet's tabs; tapping the open one folds the sheet down to the people meter and the tabs
  $('mtabs').addEventListener('click', e => {
    const b = e.target.closest('button[data-tab]');
    if (!b) return;
    const tab = $('bottom').dataset.tab === b.dataset.tab ? '' : b.dataset.tab;
    $('bottom').dataset.tab = tab;
    for (const t of $('mtabs').children) t.classList.toggle('on', t.dataset.tab === tab);
  });
  $('bottom').dataset.tab = 'build';
  $('mt-all').addEventListener('click', () => toggleBuildMenu());
  // phones: the top bar is one row of numbers; a tap opens the full details, another closes them
  $('topbar').addEventListener('click', e => {
    if (innerWidth > 760 || e.target.closest('.res.country')) return;   // (phones: the country's name flies there instead)
    const open = $('topbar').classList.toggle('open');
    $('mt-expand').classList.toggle('on', open);
  });
  $('logbtn')?.addEventListener('click', () => toggleLog());
  $('buildbtn').addEventListener('click', () => toggleBuildMenu());
  $('haltbtn').addEventListener('click', () => { act({ t: 'halt' }); $('haltbtn').hidden = true; });
  $('techbtn')?.addEventListener('click', () => toggleTechTree());
  document.querySelector('#techtree .tt-x').addEventListener('click', () => toggleTechTree(false));
  for (const b of document.querySelectorAll('#dpad [data-key]')) {
    const k = b.dataset.key, up = () => { keys.delete(k); b.classList.remove('on'); };
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); keys.add(k); b.classList.add('on'); });
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
  }
  $('dp-settle').addEventListener('click', () => { if (game.flying) act(canMoonSettle(game.flying) ? { t: 'moonsettle', id: game.flying.n } : { t: 'engine', id: game.flying.n }); else if (game.driving) act({ t: 'settle', id: game.driving.id }); });
  $('dp-park').addEventListener('click', () => cancelAll());
  $('tip').addEventListener('click', e => {
    if (e.target.closest('.tip-next')) closeTip(false);
    else if (e.target.closest('.tip-x')) closeTip(true);
  });
  $('bm-tips').addEventListener('click', () => toggleTipBook(true));
  $('tb-onoff').addEventListener('click', () => toggleTips());
  $('tb-again').addEventListener('click', () => restartTips());
  document.querySelector('#tipbook .tt-x').addEventListener('click', () => toggleTipBook(false));
  $('bm-x').addEventListener('click', () => toggleBuildMenu(false));
  renderTipsButton();
  $('bm-new').addEventListener('click', () => { if (confirm('Start a new map? This deletes your saved game.')) newGame(); });
}
// the Stop advance button (on the people panel) shows only while one of your advances is under way
function updateHaltButtons() {
  const on = myPushes();
  const el = $('haltbtn'); if (el.hidden !== !on) el.hidden = !on;
}
// Fire and Nuke show only when a silo of that kind could hit what you're looking at: on phones the crosshair's spot
// (40% down the screen), on computers anywhere on the visible map (aiming follows the mouse there). A silo that's
// reloading still counts: the button stays, dimmed, so it doesn't blink away after every shot. While you're aiming
// that weapon the button always stays (it stops aiming). To stop it flickering at the edge of the range, it comes
// back as soon as you're in reach but goes only once you're 3 tiles past it for half a second.
const reachUI = { missile: { on: false, out: 0 }, nuke: { on: false, out: 0 } };
function weaponReach(kind) {
  const silos = silosOf(kind);
  if (!silos.length) { reachUI[kind].on = false; return { show: false, wait: false }; }
  const st = reachUI[kind], margin = st.on ? 3 : 0, now = performance.now();
  // Everything in drawn-space (where things are on screen, before any Moon tile lookup): each silo, the ground of the
  // body it stands on (your world's disk, or the Moon) and points of the screen. A silo counts when some point on
  // screen is on its body's ground and within its range: so looking at the Moon, space or another planet shows
  // nothing unless a silo up there reaches it. Locked onto a body (the Moon, a planet, the Sun), only silos on that
  // body count, even when your world is a dot in the corner.
  const F = moonFrame();
  const sites = silos.filter(b => !cam.follow || (cam.follow === 'moon' && onMoon(b.i))).map(b => {
    const x = b.i % W + 0.5, y = ((b.i / W) | 0) + 0.5, moon = y >= MOON_Y0;
    const [wx, wy] = moon ? moonToWorld(x, y) : [x, y];
    return { b, wx, wy, R: weaponOf(b).range + margin, gx: moon ? F.x : DISK.cx, gy: moon ? F.y : DISK.cy, gr: moon ? MOON.r : DISK.R };
  });
  const pts = [];
  if (TOUCH) pts.push(toWorldRaw(...aimScreen()));
  else for (let j = 0; j <= 18; j++) for (let k = 0; k <= 14; k++) pts.push(toWorldRaw(cw * j / 18, ch * k / 14));
  let reach = false, ready = false;
  for (const o of sites) {
    let hit = false;
    for (const [px, py] of pts) {
      if ((px - o.wx) ** 2 + (py - o.wy) ** 2 <= o.R * o.R && (px - o.gx) ** 2 + (py - o.gy) ** 2 <= o.gr * o.gr) { hit = true; break; }
    }
    if (hit) { reach = true; if ((o.b.ready || 0) <= game.time) { ready = true; break; } }
  }
  if (reach) { st.on = true; st.out = 0; }
  else if (st.on) { if (!st.out) st.out = now; else if (now - st.out > 500) st.on = false; }
  return { show: st.on, wait: st.on && reach && !ready };
}
function setAimButton(id, show, wait) {
  for (const el of document.querySelectorAll(`#tbar [data-act="${id}"]`)) {
    if (el.hidden !== !show) el.hidden = !show;
    if (el.classList.contains('wait') !== wait) el.classList.toggle('wait', wait);
  }
}
// computers: Fire, Nuke and Drive in a column at the right, under Build / Chat / Leave game, each only while it makes
// sense (the keys F, K and X still work)
function updatePcButtons() {
  const bottomH = $('bottom').offsetHeight, topH = $('topbar').offsetHeight;   // (read first: the menu fits between the bars)
  if (bottomH !== barH.bottom) { barH.bottom = bottomH; document.body.style.setProperty('--bottom-h', bottomH + 'px'); }
  if (topH !== barH.top) { barH.top = topH; document.body.style.setProperty('--top-h', topH + 'px'); }
  const show = (id, on) => { const el = document.querySelector(`#tbar [data-act="${id}"]`); if (el && el.hidden !== !on) el.hidden = !on; };
  const nuking = !!game.aiming && game.aimKind === 'nuke', firing = !!game.aiming && !nuking;
  const rm = weaponReach('missile'), rn = weaponReach('nuke');
  setAimButton('fire', firing || rm.show, !firing && rm.wait);
  setAimButton('nuke', nuking || rn.show, !nuking && rn.wait);
  show('drive', !game.driving && !game.flying && hasVehicle());
  show('cancel', false);
  const f = document.querySelector('#tbar [data-act="fire"]'), n = document.querySelector('#tbar [data-act="nuke"]');
  if (f.classList.contains('on') !== firing) f.classList.toggle('on', firing);
  if (n.classList.contains('on') !== nuking) n.classList.toggle('on', nuking);
  const all = $('mt-all'); if (all.classList.contains('on') !== menuOpen) all.classList.toggle('on', menuOpen);   // the All tile beside the build bar
}
// which buttons make sense right now
let barH = { bottom: -1, top: -1 };
function updateTouchButtons() {
  // Runs 10 times a second. Read the bar heights first, while the layout is still clean, and only write
  // what changed: a write followed by a read (or any change to a style on <body>) makes the browser redo
  // the layout and styles of the whole page.
  const bottomH = $('bottom').offsetHeight, topH = $('topbar').offsetHeight;
  let msgB = -1;
  if (innerWidth <= 760) {                         // phones: messages sit just above whatever is at the bottom: the bar, the tip, a card
    let y = $('bottom').getBoundingClientRect().top;
    if (!$('tip').hidden) y = Math.min(y, $('tip').getBoundingClientRect().top);
    if (!$('haltbtn').hidden) y = Math.min(y, $('haltbtn').getBoundingClientRect().top);
    if ($('inspect').classList.contains('open')) y = Math.min(y, $('inspect').getBoundingClientRect().top);
    const padB = Math.round(innerHeight - y + 10);  // aiming a missile: the Fire button sits above all that, and messages above it
    if (padB !== barH.pad) { barH.pad = padB; document.body.style.setProperty('--pad-b', padB + 'px'); }
    if (!$('launchpad').hidden) y = Math.min(y, $('launchpad').getBoundingClientRect().top);
    const dp = $('dpad');                          // flying or driving: above the steering buttons
    if (dp && !dp.hidden && dp.offsetHeight) y = Math.min(y, dp.getBoundingClientRect().top);
    msgB = Math.round(innerHeight - y + 6);
  }
  if (bottomH !== barH.bottom) { barH.bottom = bottomH; document.body.style.setProperty('--bottom-h', bottomH + 'px'); }
  if (topH !== barH.top) { barH.top = topH; document.body.style.setProperty('--top-h', topH + 'px'); }
  if (msgB >= 0 && msgB !== barH.msg) { barH.msg = msgB; document.body.style.setProperty('--msg-b', msgB + 'px'); }
  const tbarB = Math.round($('tbar').getBoundingClientRect().bottom);   // the card sits below the buttons, however many rows they take
  if (tbarB !== barH.tbar) { barH.tbar = tbarB; document.body.style.setProperty('--tbar-b', tbarB + 'px'); }
  const show = (id, on) => { for (const el of document.querySelectorAll(`[data-act="${id}"]`)) if (el.hidden !== !on) el.hidden = !on; };
  const rm = weaponReach('missile'), rn = weaponReach('nuke'), firing = !!game.aiming && game.aimKind !== 'nuke', nuking = !!game.aiming && game.aimKind === 'nuke';
  setAimButton('fire', firing || rm.show, !firing && rm.wait);
  setAimButton('nuke', nuking || rn.show, !nuking && rn.wait);
  show('drive', !game.driving && !game.flying && hasVehicle());
  show('cancel', !!(game.tool || game.aiming || blueprint || cam.follow || menuOpen));
  show('next', myCountries().filter(c => c.tiles).length > 1);
  document.querySelector('#tbar [data-act="fire"]').classList.toggle('on', !!game.aiming && game.aimKind !== 'nuke');
  document.querySelector('#tbar [data-act="nuke"]').classList.toggle('on', !!game.aiming && game.aimKind === 'nuke');
  document.querySelector('#tbar [data-act="build"]').classList.toggle('on', menuOpen);
  $('mt-all').classList.toggle('on', menuOpen);
  $('dpad').classList.toggle('show', !!(game.driving || game.flying) && !menuOpen);
  // phones: with the truck's short card open (it has Settle and Park), the steering buttons sit just above it
  const onCard = innerWidth <= 760 && !!game.driving && inspected === game.driving && $('inspect').classList.contains('open');
  if ($('dpad').classList.contains('oncard') !== onCard) $('dpad').classList.toggle('oncard', onCard);
  if (onCard) {
    const padB = Math.round(innerHeight - $('inspect').getBoundingClientRect().top + 10);
    if (padB !== barH.pad) { barH.pad = padB; document.body.style.setProperty('--pad-b', padB + 'px'); }
  }
  const fly = !!game.flying, mid = fly ? [canMoonSettle(game.flying) ? (game.flying.crew >= 2 ? 'Settle here' : 'Land here') : game.flying.engine ? 'Engine off' : 'Engine on', 'Stop flying'] : ['Settle', 'Park'];   // same pad, rocket words
  if ($('dp-settle').textContent !== mid[0]) { $('dp-settle').textContent = mid[0]; $('dp-park').textContent = mid[1]; }
  if (!game.driving && !game.flying) for (const k of ['arrowup', 'arrowdown', 'arrowleft', 'arrowright']) keys.delete(k);
}

function clampCam() {
  // you can pan out as far as the edge of the solar system
  const reach = SUN.dist + BODY.seedworld.orbit + BODY.seedworld.r * 6;
  cam.x = clamp(cam.x, DISK.cx - reach, DISK.cx + reach);
  cam.y = clamp(cam.y, DISK.cy - reach, DISK.cy + reach);
}
// M cycles: your view -> whole disk -> moon's orbit -> whole solar system -> back to your view
let mapStage = 0;
const orbitZoom = () => clamp(Math.min(cw, ch - 200) / (2 * (MOON.orbitR + MOON.r)) * 0.96, CFG.zoomMin, CFG.zoomMax);
const systemZoom = () => clamp(Math.min(cw, ch - 200) / (2 * (BODY.seedworld.orbit + BODY.seedworld.r * 2.5)) * 0.96, CFG.zoomMin, CFG.zoomMax);
function toggleMapView() {
  if (!game.flying) camRide = null;                // zooming out to the map lets go of a station
  game.driving = null;
  stopFollow();
  if (mapStage === 0) {
    savedView = { ...cam, anim: null }; mapStage = 1;
    const z = fitZoom(); flyCam(DISK.cx, DISK.cy + 36 / z, z);
  } else if (mapStage === 1) {
    mapStage = 2;
    const z = orbitZoom(); flyCam(DISK.cx, DISK.cy + 36 / z, z);
  } else if (mapStage === 2) {
    cam.anim = null;
    followBody('sun', { zoom: systemZoom(), quiet: true, keepView: true });   // the whole system, centred on the sun
    mapStage = 3;
  } else {
    if (savedView) {                               // glide back down to where you were
      const { x, y, zoom } = savedView;
      Object.assign(cam, savedView, { x: cam.x, y: cam.y, zoom: cam.zoom });
      flyCam(x, y, zoom);
    }
    savedView = null; mapStage = 0;
  }
}
// The camera can ride along with something moving (the rocket you fly, a space station you clicked): locked onto
// where it's drawn, so it holds still in the middle of the view the way a planet does when you lock onto it.
// `ox, oy` is the gap when the ride starts; it closes smoothly instead of jumping.
let camRide = null;
const rideOn = o => o === game.flying || (kindOf(o) === 'orbital' && game.orbitals.includes(o));
function rideWith(o) {
  const [x, y] = ridePos(o);
  camRide = { o, ox: cam.x - x, oy: cam.y - y };
}
const ridePos = o => kindOf(o) === 'orbital' ? shownOrbit(o) : shownFlight(o);
// Coming down over the ground, the camera backs out (never in) until the touchdown X is on screen with the rocket.
function fitLanding(dt) {
  const fp = flyPred, f = game.flying;
  if (!fp || fp.f !== f || !f.over || f.landed || fp.P.end !== 'land' || !fp.P.pts.length || zoomGoal) return;
  if (f.vh > 0) return;                            // (still climbing: the X runs off ahead of a rocket going up, so leave the view be)
  const [px, py] = fp.P.pts[fp.P.pts.length - 1], [wx, wy] = fp.P.grid ? moonToWorld(px, py) : [px, py];
  const [sx, sy] = toScreenRaw(wx, wy), m = Math.min(80, cw * 0.12), hud = document.getElementById('flight-hud');
  const c = hud && hud.style.display !== 'none' ? hud.getBoundingClientRect() : null;   // (and not under the rocket card)
  // (the card's own width plus a margin for the X's label: on a phone the card fills most of the screen's width, so a
  // fixed 200px margin covered the whole screen and the camera backed out forever)
  const underCard = c && sx > c.left - Math.min(200, c.left * 0.25) && sy > c.top - 30 && sy < c.bottom + 30;
  // (an X right by the rocket stays by it however far you back out: zooming out can't help, so don't)
  const [rx, ry] = toScreenRaw(...ridePos(f));
  if (Math.hypot(sx - rx, sy - ry) < 60) return;
  if (sx < m || sy < m + 60 || sx > cw - m || sy > ch - m - 60 || underCard) cam.zoom = Math.max(CFG.zoomMin, cam.zoom * Math.exp(-dt * 2));
}
function panKeys(dt) {
  if (earthView()) { camRide = null; return; }      // laser on, view held on Earth: the camera stays put (wheel and pinch still zoom)
  if (game.flying && !cam.follow && (!camRide || camRide.o !== game.flying)) rideWith(game.flying);
  if (camRide && !cam.follow) {
    if (!rideOn(camRide.o)) camRide = null;
    else {
      const k = Math.exp(-dt * 5), [x, y] = ridePos(camRide.o);
      camRide.ox *= k; camRide.oy *= k;
      cam.x = x + camRide.ox; cam.y = y + camRide.oy;
      if (game.flying && (TOUCH || innerWidth < 700)) cam.y += innerHeight * 0.075 / cam.zoom;   // a phone: the ship sits a little high, below its panel and above the messages and buttons
      if (game.flying) { fitLanding(dt); return; }   // flying: the keys fly
      if (['w', 'a', 's', 'd', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].some(q => keys.has(q))) camRide = null;   // panning lets go
      else return;
    }
  }
  if (game.driving) {                              // at the wheel: the keys drive, and the camera rides along
    const e = game.driving, k = Math.min(1, dt * 7), [ex, ey] = shownPos(e);
    cam.x += (ex - cam.x) * k; cam.y += (ey - cam.y) * k;
    return;
  }
  const s = 600 / cam.zoom * dt;
  let dx = 0, dy = 0;
  if (keys.has('arrowleft') || keys.has('a')) dx -= s;
  if (keys.has('arrowright') || keys.has('d')) dx += s;
  if (keys.has('arrowup') || keys.has('w')) dy -= s;
  if (keys.has('arrowdown') || keys.has('s')) dy += s;
  if (dx || dy) nudgeScreen(dx, dy);
}

// ---------- camera follow (lock onto a body) ----------
// Locking onto a body puts the camera in that body's reference frame. For moons and rocky
// planets the camera moves AND turns with it, so the body holds perfectly still on screen (a
// tidally locked moon's planet then hangs in one spot in its sky). For the sun and the gas
// giants the camera just rides along, so you can watch things orbit around them.
function followBody(id, { zoom, quiet, keepView } = {}) {
  const e = LOCK[id];
  game.driving = null;
  cam.follow = id;
  setCamRot(0);
  cam.a0 = e.frame === 'rotating' && id !== 'moon' ? e.pos()[2] : 0;   // the body's spin angle at the moment you lock on (the Moon: square to its tiles)
  cam.zoom = clamp(zoom || (e.zoom ? e.zoom() : Math.min(cw, ch - 200) / (e.r() * 2.4)), CFG.zoomMin, CFG.zoomMax);
  cam.offX = 0; cam.offY = 30 / cam.zoom;              // nudge it up a little, clear of the bottom panels
  if (!keepView) { savedView = null; mapStage = 0; }
  applyFollow();
  if (!quiet) toast(TOUCH ? `Locked onto ${e.name}. Tap Cancel to let go.` : (id === 'moon' ? `Locked onto ${e.name}. Press L to let go.` : `Locked onto ${e.name}. Double-click empty space to let go.`));
}
const followMoon = () => followBody('moon');
const followVulcan = () => followBody('vulcan');
const followSun = () => followBody('sun');

// lock onto your world: back to the normal frame (the game is centred on your world), showing the whole disk
function lockWorld() {
  stopFollow();
  setCamRot(0);
  const z = fitZoom(); flyCam(DISK.cx, DISK.cy + 36 / z, z);
  savedView = null; mapStage = 1;
  toast('Locked onto your world.');
}
// select a country and fly the camera to fit it
function flyToCountry(c) {
  if (!c) return;
  game.active = c.id;
  game.driving = null;
  const [x0, y0, x1, y1] = c.box;
  if (y0 >= MOON_Y0) {                             // a Moon colony: lock the view onto the Moon, over the colony
    viewMoonAt((x0 + x1) / 2 + 0.5, (y0 + y1) / 2 + 0.5);
    return toast(`${c.full} · ${fmtNum(c.people)} people · ${c.tiles} tiles`);
  }
  stopFollow(); camRide = null;                   // (and let go of a station or the map view, so the camera stays on the land)
  if (mapStage) { savedView = null; mapStage = 0; }
  const z = clamp(Math.min(cw / (x1 - x0 + 16), (ch - 230) / (y1 - y0 + 16)), 1.2, 24);
  flyCam((x0 + x1) / 2 + 0.5, (y0 + y1) / 2 + 0.5, z);
  toast(`${c.full} · ${fmtNum(c.people)} people · ${c.tiles} tiles`);
}
// (screen only) the little arrow beside your country's name: a list of all your countries, on Earth and on the Moon.
// Pick one to make it the one the HUD shows and fly there (onto the Moon, or back down to Earth)
let countryListOpen = false;
function toggleCountryList(force) {
  countryListOpen = force === undefined ? !countryListOpen : force;
  const box = $('country-list');
  $('country-pick').classList.toggle('on', countryListOpen);
  box.hidden = !countryListOpen;
  if (!countryListOpen) return;
  const C = activeCountry(), mine = myCountries();
  box.innerHTML = '<div class="cl-head">Your countries</div>' + mine.map(c => {
    const moon = c.box[1] >= MOON_Y0;
    return `<button class="cl-item${c === C ? ' on' : ''}" data-id="${c.id}"><span class="cl-where" title="${moon ? 'On the Moon' : 'On Earth'}">${moon ? '🌙' : '🌍'}</span>`
      + `<span class="cl-name">${esc(c.full)}</span><span class="cl-ppl">${fmtNum(c.people)} people</span></button>`;
  }).join('');
  const r = document.querySelector('#topbar .res.country').getBoundingClientRect();
  box.style.top = Math.round(r.bottom + 6) + 'px';
  box.style.left = Math.round(Math.max(6, Math.min(r.left, innerWidth - box.offsetWidth - 6))) + 'px';
}
// glide the camera to a spot and zoom: eased in and out, longer for a bigger change of scale
function flyCam(x, y, z, dur) {
  zoomGoal = null;
  const zz = clamp(z, CFG.zoomMin, CFG.zoomMax);
  const d = Math.hypot(x - cam.x, y - cam.y), screens = d * Math.min(cam.zoom, zz) / Math.max(cw, ch);
  // far away: rise up mid-flight (zoom out until both ends fit), then come back down, instead of smearing the map past
  const hop = screens > 1.5 ? Math.log(Math.min(cam.zoom, zz) / clamp(Math.max(cw, ch) * 0.9 / d, CFG.zoomMin, CFG.zoomMax)) : 0;
  const span = Math.abs(Math.log(zz / cam.zoom)) + Math.min(screens, 3) + Math.max(0, hop);
  cam.anim = { x0: cam.x, y0: cam.y, z0: cam.zoom, x1: x, y1: y, z1: zz, t: 0, hop: Math.max(0, hop), dur: dur || clamp(0.45 + span * 0.12, 0.45, 1.3) };
}
function stepCamAnim(dt) {
  const a = cam.anim;
  if (!a) return;
  a.t = Math.min(1, a.t + dt / (a.dur || 0.7));
  const e = a.t < 0.5 ? 2 * a.t * a.t : 1 - (-2 * a.t + 2) ** 2 / 2;   // ease in-out
  cam.x = a.x0 + (a.x1 - a.x0) * e; cam.y = a.y0 + (a.y1 - a.y0) * e;
  cam.zoom = a.z0 * Math.pow(a.z1 / a.z0, e) * (a.hop ? Math.exp(-a.hop * Math.sin(Math.PI * e)) : 1);
  if (a.t >= 1) cam.anim = null;
}
function stopFollow() {
  if (!cam.follow) return;
  cam.follow = null;
  setCamRot(0);
}
// move the view by a WORLD-space delta (e.g. zoom-toward-cursor).
// While locked on, offsets live in the moon's frame, so turn the delta into that frame first.
function nudgeCam(dx, dy) {
  if (cam.follow) {
    cam.offX += dx * cam.cos - dy * cam.sin;
    cam.offY += dx * cam.sin + dy * cam.cos;
  } else { cam.x += dx; cam.y += dy; clampCam(); }
}
// move the view by a SCREEN-direction delta (keys), in tiles
function nudgeScreen(dx, dy) {
  if (cam.follow) { cam.offX += dx; cam.offY += dy; }
  else { cam.x += dx; cam.y += dy; clampCam(); }
}
function applyFollow() {
  const e = cam.follow && LOCK[cam.follow];
  if (!e) return;
  const [mx, my, a] = e.pos();
  if (e.frame !== 'rotating') { setCamRot(0); cam.x = mx + cam.offX; cam.y = my + cam.offY; return; }
  const spin = a - cam.a0;
  setCamRot(-spin);
  // the offset is fixed to the moon's surface, so it turns with the moon
  const c = Math.cos(spin), s = Math.sin(spin);
  cam.x = mx + cam.offX * c - cam.offY * s;
  cam.y = my + cam.offX * s + cam.offY * c;
}

// ======================================================================
// HUD
// ======================================================================
function iconFill() {
  document.querySelectorAll('[data-icon]').forEach(el => { el.innerHTML = SVG[el.dataset.icon]; });
}
// The build bar: 5 slots on keys 1-5, the same on a phone. The first three are always Settlement, Logger's cabin
// and Miner's camp. The last two are your 2 latest builds of anything else: something new takes the slot you
// built from less recently, so the other one keeps its key. Empty, a slot opens the build menu.
const SLOT_KEYS = ['1', '2', '3', '4', '5'];
const FIXED_SLOTS = ['settlement', 'cabin', 'camp'];
// which bar: the Moon's (MOON_FIXED) or home's, and what can go on each (nothing that can't be built on that world)
const MOON_ONLY = { extractor: 'Only on the Moon', dock: 'Only on the Moon' };
const fitsBar = (type, moon) => !!CFG.buildings[type] && !CFG.buildings[type].vehicle && !(moon ? NOT_ON_MOON[type] : MOON_ONLY[type]);
const barOf = moon => moon ? { slots: game.moonBar, used: game.moonUsed, fixed: MOON_FIXED, moon }
  : { slots: game.hotbar, used: game.barUsed, fixed: FIXED_SLOTS, moon };
const shownBar = () => barOf(pricesOnMoon());
// the E menu's tabs, each a few of the buildings' categories
const BUILD_TABS = [
  { id: 'settle', name: 'Settle', cats: ['Housing'] },
  { id: 'transport', name: 'Transport', cats: ['Transport'] },
  { id: 'mining', name: 'Mining', cats: ['Resources'] },
  { id: 'power', name: 'Power', cats: ['Energy'] },
  { id: 'weapons', name: 'Weapons', cats: ['Military'] },
];
const tabOf = type => BUILD_TABS.find(t => t.cats.includes(CFG.buildings[type].cat)) || BUILD_TABS[0];
const tabTypes = tab => Object.keys(CFG.buildings).filter(t => tab.cats.includes(CFG.buildings[t].cat))
  .sort((a, b) => (CFG.buildings[a].unlock || 0) - (CFG.buildings[b].unlock || 0) || tab.cats.indexOf(CFG.buildings[a].cat) - tab.cats.indexOf(CFG.buildings[b].cat));
// NEW: unlocked by your population, and not looked at in the E menu yet (the starting buildings never are)
const isNewTech = type => isUnlocked(type, ME) && (CFG.buildings[type].unlock || 0) > 0 && !game.seenTech.has(type);
const newCount = types => types.filter(isNewTech).length;
// something was just built from `type`: unless it has its own slot, it goes on one of the two recent slots
// (on the bar of the world it went up on: a Moon build on the Moon's bar, a home build on home's)
function noteBuilt(type, i = -1) {
  if (!CFG.buildings[type] || PID !== ME) return;   // (a friend's build in a shared world: their bar, not this screen's)
  if (isNewTech(type)) { game.seenTech.add(type); renderNewBadges(); }
  const { slots, used, fixed, moon } = barOf(i >= 0 && onMoon(i));
  if (!fixed.includes(type) && fitsBar(type, moon)) {
    let k = slots.indexOf(type);
    if (k < 3) k = !slots[3] ? 3 : !slots[4] ? 4 : used[3] <= used[4] ? 3 : 4;
    slots[k] = type;
    used[k] = ++game.useTick;
  }
  renderBuildBar();
}
// a build card's picture: the Moon one while the bar shows Moon prices (see MOON_CARD), and why a card is no use up there
// phones: the bar's slots are narrow, so each shows a short name under its icon (PC shows the full one)
const BAR_SHORT = { cabin: 'Logger', camp: 'Miner', rig: 'Mining rig', solar: 'Solar', burner: 'Burner', nuclear: 'Nuclear', fusion: 'Fusion',
  turret: 'Turret', airdef: 'Air def.', silo: 'Missile', nuke: 'Nuke silo', extractor: 'Helium-3', pad: 'Launch pad' };
const barShort = type => BAR_SHORT[type] || CFG.buildings[type].name;
const cardIcon = (type, moon) => moon && MOON_CARD[type] && SVG[MOON_CARD[type]] || SVG[type];
const offMoon = (type, moon) => moon && NOT_ON_MOON[type];
function renderBuildBar() {
  const wrap = $('build'), moon = pricesOnMoon();
  wrap.innerHTML = '';
  wrap.classList.toggle('moon', moon);
  barOf(moon).slots.forEach((type, k) => {
    const el = document.createElement('div');
    if (!type || !CFG.buildings[type]) {           // nothing built here yet: a slot that opens the build menu
      el.className = 'bbtn empty';
      el.innerHTML = `<div class="key">${SLOT_KEYS[k]}</div><div class="tile">+</div><div class="name">Build</div><div class="sname">Build</div>`;
      el.title = moon ? 'Your latest Moon builds go here' : 'Your latest builds go here';
      el.addEventListener('click', () => toggleBuildMenu(true));
      return wrap.appendChild(el);
    }
    const b = CFG.buildings[type];
    const off = offMoon(type, moon);
    el.className = 'bbtn' + (game.tool === type ? ' sel' : '') + (k >= 3 ? ' recent' : '') + (off ? ' nomoon' : ''); el.dataset.type = type;
    if (off) el.title = `Not on the Moon: ${off}`;
    const cost = Object.entries(shownCost(type)).map(([r, n]) =>
      `<span data-r="${r}" data-n="${n}">${SVG[RES_ICON[r]]}${n}</span>`).join('');
    el.innerHTML = `<div class="key">${SLOT_KEYS[k]}</div><div class="tile">${cardIcon(type, moon)}</div>
      <div class="name">${b.name}</div><div class="sname">${barShort(type)}</div>${off ? '<div class="cost off">Not on Moon</div>' : `<div class="cost">${cost}</div>`}`;
    el.addEventListener('click', e => { if (!touchPick(e) || !isUnlocked(type, ME)) setTool(game.tool === type ? null : type); });
    wrap.appendChild(el);
  });
}
function buildMenu() {
  renderBuildBar();
  document.querySelector('#topbar .res.country').addEventListener('click', () => flyToCountry(activeCountry()));
  $('country-pick').addEventListener('click', e => { e.stopPropagation(); toggleCountryList(); });
  $('country-list').addEventListener('click', e => {
    const b = e.target.closest('.cl-item'); if (!b) return;
    const c = myCountries().find(c => c.id === +b.dataset.id);
    toggleCountryList(false);
    if (c) flyToCountry(c);
  });
  // a press anywhere else, or Esc, closes it
  addEventListener('pointerdown', e => { if (countryListOpen && !e.target.closest('#country-list, #country-pick')) toggleCountryList(false); }, true);
  addEventListener('keydown', e => { if (countryListOpen && e.key === 'Escape') { toggleCountryList(false); e.stopImmediatePropagation(); } }, true);
  // close on the press itself: on phones the click after a tap can get lost, so the X seemed to do nothing
  const closeCard = () => { if (camRide && camRide.o === inspected && !game.flying) camRide = null; inspect(null); cardClosedAt = performance.now(); };
  const ix = document.querySelector('#inspect .ix');
  ix.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); closeCard(); });
  ix.addEventListener('click', closeCard);         // keyboard (Enter on the focused X)
  // buttons on a card (rebuilt as the numbers change, so catch the press itself)
  $('inspect').addEventListener('pointerdown', e => {
    const btn = e.target.closest && e.target.closest('[data-act]'), what = btn && btn.dataset.act, o = inspected;
    if (!what || btn.disabled || !o) return;
    e.preventDefault();
    if (what === 'expand') act({ t: 'expand', n: o.n });
    else if (what === 'truce' && o.rival) { o.sentAt = performance.now(); act({ t: 'truce', to: o.rival }); updateInspect(); }
    else if (what === 'untruce' && o.rival) act({ t: 'untruce', to: o.rival });
    else if (what === 'war' && o.rival) act({ t: 'war', to: o.rival });
    else if (what === 'upgrade' && (o.type === 'settlement' || o.type === 'turret')) act({ t: 'upgrade', i: o.i });
    else if (what === 'supply') act({ t: 'supply', i: o.i, n: Number(btn.dataset.n) });
    else if (what === 'unsupply') act({ t: 'supply', i: o.i, n: null });
    else if ((what === 'ferryon' || what === 'ferryoff') && o.type === 'pad') act({ t: 'ferry', i: o.i, on: what === 'ferryon' });
    else if (what === 'launch' && (o.type === 'station' || o.type === 'port')) act({ t: 'build', i: o.i, type: o.type === 'port' ? 'boat' : 'truck' });
    else if (what === 'pad' && o.type === 'pad') act({ t: 'pad', i: o.i });
    else if (what === 'padpause' && o.type === 'pad') act({ t: 'padpause', i: o.i });
    else if ((what === 'dockbuild' || what === 'dockpause' || what === 'docklaunch') && o.type === 'dock') act({ t: 'dock', i: o.i, a: what === 'dockbuild' ? 'build' : what === 'docklaunch' ? 'launch' : 'pause' });
    else if (what === 'settle' && game.driving === o) act({ t: 'settle', id: o.id });   // (phones: the truck card's Settle / Park / Drive)
    else if (what === 'park' && game.driving === o) return cancelAll();
    else if (what === 'wheel' && kindOf(o) === 'exp' && !o.done) { game.flying = null; takeWheel(o); }
    else if (what === 'aim') { toggleAim(btn.dataset.n === 'nuke' ? 'nuke' : 'missile'); if (game.aiming) return inspect(null); }   // (phones: the card's Fire / Nuke)
    updateInspect();
  });
}
function setTool(t) {
  if (t && !isUnlocked(t, ME)) return toast(lockedWhy(CFG.buildings[t]));
  game.tool = t;
  game.bridgeStart = null;
  if (t) game.aiming = false;
  tch.pending = null;
  document.querySelectorAll('.bbtn').forEach(el => el.classList.toggle('sel', el.dataset.type === t));
  canvas.classList.toggle('building', !!t);
}
// the bottom bar only shows what you've unlocked
function refreshBuildBar() { renderBuildBar(); }

// ---------- the build menu (E): tabs of buildings, with what's still locked and what's NEW ----------
let menuOpen = false, menuTab = 'settle';
function toggleBuildMenu(force) {
  const was = menuOpen;
  menuOpen = force === undefined ? !menuOpen : force;
  if (menuOpen && !was) {
    if (techOpen) toggleTechTree(false);
    if (bookOpen) toggleTipBook(false);
    const fresh = BUILD_TABS.find(t => newCount(tabTypes(t)));   // open on the tab with something new in it
    if (fresh) menuTab = fresh.id;
  }
  if (!menuOpen && was) markTabSeen();
  $('buildmenu').classList.toggle('show', menuOpen);
  if (menuOpen) renderBuildMenu();
}
// what's new on the tab you're leaving (or closing) has been seen
function markTabSeen() {
  const tab = BUILD_TABS.find(t => t.id === menuTab);
  if (!tab) return;
  for (const t of tabTypes(tab)) if (isUnlocked(t, ME)) game.seenTech.add(t);
  renderNewBadges();
}
// the count of NEW buildings on the Build buttons
function renderNewBadges() {
  const n = newCount(Object.keys(CFG.buildings).filter(t => t !== 'ruin'));
  for (const el of document.querySelectorAll('.newn')) el.textContent = !n ? '' : el.closest('#tbar, #mt-all') ? String(n) : `${n} new`;   // the phone's buttons are tight
}
const bmSub = C => `Your empire: ${fmtNum(game.population)} people (peak ${fmtNum(game.peakPop)}) · building in ${C ? C.short : '-'}`;
const bmToGo = b => b.moon ? (landedMoon(ME) ? `🔒 at ${fmtNum(b.peak || 0)} people · ${fmtNum(Math.max(1, Math.ceil((b.peak || 0) - game.peakPop)))} to go` : '🔒 Land on the Moon to unlock') : `🔒 at ${fmtNum(b.unlock)} people · ${fmtNum(Math.max(1, Math.ceil((b.unlock || 0) - game.peakPop)))} to go`;
// the open menu's live numbers, changed in place (no rebuild, so hover and clicks aren't disturbed)
function updateBuildMenu() {
  const C = activeCountry(), sub = $('bm-sub'), t = bmSub(C);
  if (sub.textContent !== t) sub.textContent = t;
  for (const el of document.querySelectorAll('#bm-grid .bm-card')) {
    const b = CFG.buildings[el.dataset.type];
    for (const c of el.querySelectorAll('.cost span[data-r]')) c.classList.toggle('no', !!C && C.res[c.dataset.r] < +c.dataset.n);
    if (el.classList.contains('locked') && !el.classList.contains('nomoon')) { const st = el.querySelector('.bm-status'), tt = bmToGo(b); if (st.textContent !== tt) st.textContent = tt; }
  }
}
function renderBuildMenu() {
  const C = activeCountry();
  $('bm-sub').textContent = bmSub(C);
  const tabs = $('bm-tabs');
  tabs.innerHTML = '';
  for (const t of BUILD_TABS) {
    const n = newCount(tabTypes(t)), el = document.createElement('button');
    el.className = 'bm-tab' + (t.id === menuTab ? ' on' : '');
    el.innerHTML = `${t.name}${n ? ` <span class="bm-tabn">${n}</span>` : ''}`;
    el.addEventListener('click', () => {
      if (t.id === menuTab) return;
      markTabSeen(); menuTab = t.id; renderBuildMenu();
      $('buildmenu').scrollTop = 0; $('bm-grid').scrollTop = 0;
    });
    tabs.appendChild(el);
  }
  const grid = $('bm-grid'), moon = pricesOnMoon();
  grid.innerHTML = '';
  grid.classList.toggle('moon', moon);
  const sub = document.createElement('div');
  sub.className = 'bm-catgrid';
  grid.appendChild(sub);
  for (const type of tabTypes(BUILD_TABS.find(t => t.id === menuTab) || BUILD_TABS[0])) {
    const b = CFG.buildings[type], open = isUnlocked(type, ME), slot = barOf(moon).slots.indexOf(type);
    const el = document.createElement('div');
    const off = offMoon(type, moon);
    el.className = 'bm-card' + (open ? '' : ' locked') + (off ? ' nomoon' : '') + (game.tool === type ? ' sel' : '') + (isNewTech(type) ? ' new' : '');
    el.dataset.type = type;
    const cost = Object.entries(shownCost(type)).map(([r, n]) =>
      `<span data-r="${r}" data-n="${n}" class="${C && C.res[r] < n ? 'no' : ''}">${SVG[RES_ICON[r]]}${n}</span>`).join('');
    el.innerHTML = `<div class="tile">${cardIcon(type, moon)}</div>
      <div class="bm-body"><div class="bm-name">${b.name}${isNewTech(type) ? ' <span class="tag-new">NEW</span>' : ''}${slot >= 0 ? ` <span class="bm-key" title="on your bar">${SLOT_KEYS[slot]}</span>` : ''}</div>
      <div class="bm-desc">${TOUCH ? (b.desc || '').replace('Press F, then click', 'Tap Fire, then tap') : b.desc || ''}</div>
      <div class="bm-foot"><div class="cost">${cost}</div>
      <div class="bm-status">${off ? `Not on the Moon · ${off}` : open ? (type === 'settlement' ? `houses ${CFG.settlement.levels[0].housing} · ${b.people} settlers` : b.gen ? `+${b.gen} MW` : b.workers ? `${b.workers} workers` : 'Unlocked') : bmToGo(b)}</div></div></div>`;
    if (open) el.addEventListener('click', e => { if (touchPick(e)) toBar(type); else setTool(type); toggleBuildMenu(false); });
    sub.appendChild(el);
  }
}

// ---------- the tech tree (T): every building, by the population that unlocks it ----------
// Nothing to click to research: each tier opens by itself when your empire's peak population reaches it,
// and stays open if the population falls back. Tap a building for what it does.
let techOpen = false, techSel = null;
function toggleTechTree(force) {
  techOpen = force === undefined ? !techOpen : force;
  if (techOpen && menuOpen) toggleBuildMenu(false);
  if (techOpen && bookOpen) toggleTipBook(false);
  $('techtree').classList.toggle('show', techOpen);
  for (const el of document.querySelectorAll('#tbar [data-act="tech"], #techbtn')) el.classList.toggle('on', techOpen);
  if (techOpen) { renderTechTree(); scrollTechToNext(); }
}
function scrollTechToNext() {
  const next = $('tt-list').querySelector('.tt-row.next'), box = $('techtree');
  if (next) box.scrollTop = Math.max(0, next.offsetTop - box.clientHeight / 2);
}
const ttSub = () => { const B = Object.keys(CFG.buildings).filter(t => t !== 'ruin'); return `Peak population ${fmtNum(game.peakPop)} · ${B.filter(t => isUnlocked(t, ME)).length} of ${B.length} buildings unlocked`; };
function renderTechTree() {
  const peak = game.peakPop, B = CFG.buildings;
  const tiers = [...new Set(Object.values(B).filter(b => b !== B.ruin).map(b => b.unlock || 0))].sort((a, b) => a - b);
  $('tt-sub').textContent = ttSub();
  const list = $('tt-list');
  list.innerHTML = '';
  tiers.forEach((u, j) => {
    const reached = peak >= u, prev = j ? tiers[j - 1] : 0, nextU = tiers[j + 1];
    const isNext = !reached && peak >= prev;
    // the rail down to the next tier fills as the population climbs toward it
    const fill = nextU === undefined ? 0 : peak >= nextU ? 100 : reached ? clamp((peak - u) / (nextU - u), 0, 1) * 100 : 0;
    const types = Object.keys(B).filter(t => t !== 'ruin' && (B[t].unlock || 0) === u);
    const row = document.createElement('div');
    row.className = 'tt-row' + (reached ? ' done' : isNext ? ' next' : '');
    row.innerHTML = `<div class="tt-rail"><div class="tt-dot"></div>${nextU === undefined ? '' : `<div class="tt-line"><i style="height:${fill}%"></i></div>`}</div>
      <div class="tt-main"><div class="tt-pop">${u ? `${fmtNum(u)} people` : 'Start'}
        <span class="tt-state">${reached ? '✓ Unlocked' : isNext ? `${fmtNum(Math.ceil(u - peak))} more people` : '🔒 Locked'}</span></div>
        ${isNext ? `<div class="tt-bar"><i style="width:${clamp((peak - prev) / (u - prev), 0, 1) * 100}%"></i></div>` : ''}
        <div class="tt-items"></div></div>`;
    const items = row.querySelector('.tt-items');
    for (const t of types) {
      const el = document.createElement('button');
      el.className = 'tt-item' + (isUnlocked(t, ME) ? '' : ' locked') + (techSel === t ? ' on' : '');
      el.innerHTML = `<span class="tile">${SVG[t]}</span>${B[t].name}${isNewTech(t) ? ' <span class="tag-new">NEW</span>' : ''}`;
      el.addEventListener('click', () => { techSel = techSel === t ? null : t; renderTechTree(); });
      items.appendChild(el);
    }
    if (types.includes(techSel)) {
      const b = B[techSel], d = document.createElement('div');
      d.className = 'tt-detail';
      const cost = Object.entries(shownCost(techSel)).map(([r, n]) => `<span>${SVG[RES_ICON[r]]}${n}</span>`).join('');
      d.innerHTML = `<div class="tt-dhead"><b>${b.name}</b><span class="tt-tab">${tabOf(techSel).name} tab</span></div>
        <div>${TOUCH ? (b.desc || '').replace('Press F, then click', 'Tap Fire, then tap') : b.desc || ''}</div>
        <div class="tt-dfoot"><div class="cost">${cost}</div>${isUnlocked(techSel, ME) ? '<button class="tt-go">Build it</button>' : ''}</div>`;
      const go = d.querySelector('.tt-go');
      if (go) go.addEventListener('click', () => { const t = techSel; toggleTechTree(false); setTool(t); });
      row.querySelector('.tt-main').appendChild(d);
    }
    list.appendChild(row);
  });
}


let toastTimer = 0;
// Messages. A plain toast is a hint: one slot, the next hint replaces it. An alert (war, raids, a fallen
// country) or a good-news event stacks under it, stays for a while, goes into the event log, and when it
// says where it happened, a click on it (or Backspace) flies the camera there.
//   toast('Not enough wood')                                   a hint
//   toast('X sends 40 soldiers!', { alert: true, at: [x, y] })  an alert with a place
//   toast('You conquered X!', { good: true, at: [x, y] })       good news
const eventLog = [];                               // newest last: { msg, kind, at, time }
let logUnseen = 0, logOpen = false;
const lastAlert = { msg: '', t: 0 };
function toast(msg, opt) {
  if (PID !== ME && PID !== SYS) return;           // another player's action: its feedback belongs on their screen
  const box = $('toast');
  if (!opt || !(opt.alert || opt.good)) {
    let el = box.querySelector('.tmsg.hint');
    if (!el) { el = document.createElement('div'); el.className = 'tmsg hint'; box.prepend(el); }
    el.textContent = msg;
    void el.offsetWidth; el.classList.add('show');   // (not on the next frame: in a paused tab that would come after the timer hid it)
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
    return;
  }
  const kind = opt.alert ? 'alert' : 'good', at = opt.at || null;
  const now = performance.now();                   // the same alert again within 8 s: once is enough
  if (lastAlert.msg === msg && now - lastAlert.t < 8000) return;
  lastAlert.msg = msg; lastAlert.t = now;
  eventLog.push({ msg, kind, at, time: game.time });
  if (eventLog.length > 60) eventLog.shift();
  if (!logOpen) logUnseen++;
  renderLog();
  const el = document.createElement('div');
  el.className = `tmsg ${kind}`;
  const tx = document.createElement('span');
  tx.className = 'tx'; tx.textContent = msg;
  el.appendChild(tx);
  if (at) {
    const go = document.createElement('span');
    go.className = 'tgo'; go.textContent = TOUCH ? 'Go ›' : 'Go › ⌫';
    el.appendChild(go);
    el.addEventListener('click', () => { flyToSpot(at); el.classList.remove('show'); });
  }
  box.appendChild(el);
  void el.offsetWidth; el.classList.add('show');
  if (opt.sticky) el.classList.add('sticky');
  const alerts = box.querySelectorAll('.tmsg.alert:not(.sticky), .tmsg.good');
  for (let j = 0; j < alerts.length - 3; j++) alerts[j].remove();   // at most 3 stacked
  if (!opt.sticky) setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 400); }, kind === 'alert' ? 9000 : 6000);
}
// ---------- tips: a box above the people meter ----------
// The first-game tips walk a new player through the opening, one step at a time: each waits until the one before it
// is done, then moves on once you've done what it says (or closed it). Each shows once per browser, so a new map
// or a friend's world doesn't repeat it. A few come up by themselves when their moment arrives (store full, the
// sea, a full city). A building's tip shows while you're placing that building, until you close it with ×.
// "Don't show tips again" turns them all off. Screen-only state: nothing here ever touches the game itself.
const TIP_KEY = 'mc-tips';
const tipStore = (() => { try { return JSON.parse(localStorage.getItem(TIP_KEY)) || {}; } catch (e) { return {}; } })();
const tipSeen = new Set(tipStore.seen || []);      // building tips closed
const tipDone = new Set(tipStore.early || []);     // first-game tips done
// someone who got through the old starting tips already knows the basics
if (!tipStore.early && tipStore.prog && tipStore.prog.step >= 4) for (const id of ['land', 'grow', 'regrow', 'goods', 'wood', 'stone', 'house', 'grew']) tipDone.add(id);
const newPlayer = !tipDone.has('land') && !tipStore.off;
function saveTips() {
  tipStore.seen = [...tipSeen]; tipStore.early = [...tipDone]; delete tipStore.prog;
  try { localStorage.setItem(TIP_KEY, JSON.stringify(tipStore)); } catch (e) { /* storage blocked: tips just come back */ }
}
const tips = { cur: null, began: 0, pushed: false, pushes: 0, had: 0, levels: null, flash: null, shown: '', on: '', full: null, dragged: false, ev: {}, spot: {} };
const myOfType = type => game.buildings.filter(b => b.type === type && owner[b.i] === ME + 1);
const myCityLevels = () => { const m = {}; for (const b of myOfType('settlement')) m[b.i] = cityLevel(b); return m; };
const tipSec = () => (performance.now() - tips.began) / 1000;
// is there a spot in your land where this collector could go right now? (checked at most once a second)
function tipSpot(type) {
  const now = performance.now(), c = tips.spot[type];
  if (c && now - c.t < 1000) return c.v;
  const on = CFG.buildings[type].on;
  let v = false;
  for (const d of deposits) {
    if (!on.includes(d.type)) continue;
    for (const t of d.tiles) if (owner[t] === ME + 1 && !canBuild(t, type)) { v = true; break; }
    if (v) break;
  }
  tips.spot[type] = { t: now, v };
  return v;
}
// does your land reach the sea anywhere? (checked at most every 2 seconds)
function tipCoast() {
  const now = performance.now(), c = tips.spot.coast;
  if (c && now - c.t < 2000) return c.v;
  let v = false;
  for (let i = 0; i < DISK_H * W && !v; i++) if (owner[i] === ME + 1 && isCoastal(i)) v = true;
  tips.spot.coast = { t: now, v };
  return v;
}
const tipFull = () => { const C = activeCountry(); return C && C.people >= C.cap - 0.5; };
const tipPhone = () => innerWidth <= 760;
const tipFits = s => !s.phone || TOUCH;            // phone-only tips (how to drag a building out) don't apply with a mouse
// the opening, in order. info: just read it (closes by itself after a while, no "done!")
const EARLY = [
  { id: 'land', icon: 'settlement', info: true, title: 'This is your land',
    text: () => `Your town sits inside your territory. It houses your people.`,
    done: () => tipSec() > 10 || tips.pushed },
  { id: 'grow', icon: 'settlement', title: 'Grow your land',
    text: () => `${say('Click', 'Tap')} just outside your border. Some of your people walk out and take the land.`,
    done: () => tips.pushed },
  { id: 'regrow', icon: 'settlement', info: true, title: 'People grow back',
    text: () => `Pushing uses people. They grow back at home: watch the People bar fill, then push again. (Stop advance calls back the ones still walking.)`,
    done: () => tips.pushes >= 3 },
  { id: 'goods', icon: 'camp', info: true, title: 'Your wood and stone',
    text: () => tipPhone() ? `Your first cabin and camp already bring them in. See them at the top: “/ 400” is the most you can hold. Tap the bar for more.`
      : `Your first cabin and camp already bring them in. See them at the top: how much you have, how fast it comes in, and “/ 400”, the most you can hold.`,
    done: () => tipSec() > 20 || $('topbar').classList.contains('open') },
  { id: 'drag', icon: 'cabin', info: true, phone: true, title: 'How to build',
    text: () => `Press a building in the bar at the bottom, drag it up onto your land, and let go. To cancel, drag it back onto the bar.`,
    done: () => tips.dragged || tipSec() > 25 },
  { id: 'wood', icon: 'cabin', book: { title: 'Get wood', text: () => `${say(`Click the Logger's cabin at the bottom, then click`, `Drag the Logger's cabin from the bar onto`)} a forest inside your land. No forest in your land yet? Push toward the dark green trees first.` }, hl: () => tipSpot('cabin') && 'cabin', title: () => tipSpot('cabin') ? 'More wood' : 'Grow toward the trees',
    text: () => tipSpot('cabin') ? say(`There's a forest in your land. Click the Logger's cabin at the bottom, then click the trees.`,
        `There's a forest in your land. Drag the Logger's cabin (lit up below) onto the trees and let go.`)
      : `You can only build on your own land. Push toward a forest (the dark green trees), then build a Logger's cabin there.`,
    start: () => { tips.had = myOfType('cabin').length; }, done: () => myOfType('cabin').length > tips.had },
  { id: 'stone', icon: 'camp', book: { title: 'Get stone', text: () => `${say(`Click the Miner's camp at the bottom, then click`, `Drag the Miner's camp from the bar onto`)} grey rocks inside your land. No rocks yet? Push toward them first.` }, hl: () => tipSpot('camp') && 'camp', title: () => tipSpot('camp') ? 'More stone' : 'Grow toward the rocks',
    text: () => tipSpot('camp') ? say(`There are rocks in your land. Click the Miner's camp at the bottom, then click the grey rocks.`,
        `There are rocks in your land. Drag the Miner's camp (lit up below) onto the grey rocks and let go.`)
      : `Push toward some grey rocks, then build a Miner's camp on them.`,
    start: () => { tips.had = myOfType('camp').length; }, done: () => myOfType('camp').length > tips.had },
  { id: 'house', icon: 'settlement', hl: () => 'settlement', title: 'Your people are full', when: tipFull,
    text: () => `They've stopped growing. ${say('Build', 'Drag')} a new Settlement ${say('', 'onto your land ')}at least ${CFG.settlement.spacing} tiles from your town to house more. Push out there first.`,
    start: () => { tips.had = myOfType('settlement').length; }, done: () => myOfType('settlement').length > tips.had },
  { id: 'grew', icon: 'settlement', info: true, title: 'Your country grew',
    text: () => `More people, more storage, and a road joins your cities.`,
    done: () => tipSec() > 15 },
];
// these come up by themselves when their moment arrives (after: which opening tip must be done first)
const EVENT_TIPS = [
  { id: 'store', icon: 'camp', info: true, title: 'Your store is full', after: 'grow',
    book: { text: () => `When wood or stone reaches its limit (the “/ 400” at the top), the rest is wasted. Spend it, or build a new Settlement: each one stores more.` },
    when: () => { const C = activeCountry(), full = C && ['wood', 'stone'].some(r => C.res[r] >= storeOf(C, r) - 0.5);
      if (!full) { tips.full = null; return false; } if (tips.full == null) tips.full = game.time; return game.time - tips.full > 10; },
    text: () => { const C = activeCountry(), r = C && C.res.wood >= storeOf(C, 'wood') - 0.5 ? 'wood' : 'stone';
      return `You can't hold more ${r}, so the rest is wasted. “/ ${C ? fmtNum(storeOf(C, r)) : ''}” is the most you can hold. Spend it, or build a new Settlement: each one stores more.`; },
    done: e => game.time - e.at > 15 },
  { id: 'sea', icon: 'port', hl: () => 'port', title: 'The sea', after: 'stone', when: tipCoast,
    text: () => `You can't push over water. ${say('Build', 'Drag')} a Port onto your coast, then ${say('click', 'tap')} it and press Launch to send a boat.`,
    start: () => { tips.ev.ports = myOfType('port').length; }, done: () => myOfType('port').length > tips.ev.ports },
  { id: 'upgrade', icon: 'settlement', title: 'Upgrade a full city', after: 'grew',
    when: () => myOfType('settlement').some(b => (b.pop || 0) >= settlementCap(b) - 0.5),
    text: () => `A city is full. ${say('Click', 'Tap')} it and press Upgrade to fit more people.`,
    start: () => { tips.levels = myCityLevels(); },
    done: () => { const now = myCityLevels(); return Object.keys(now).some(i => tips.levels[i] && now[i] > tips.levels[i]); } },
];
// one tip per thing you can place: what it's for and how to put it down
const BUILD_TIPS = {
  settlement: () => `Houses more people. Must be 10 tiles from your other cities.`,
  cabin: () => `Put it in a forest. Cuts wood within 4 tiles.`,
  camp: () => `Put it on rocks. Mines stone, iron or uranium within 4 tiles.`,
  extractor: () => `Put it on the Moon's glittering helium-3 dust. Needs 2,400 MW: a whole nuclear plant.`,
  station: () => `Launch a truck from it. Where the truck settles, rail runs back here.`,
  port: () => `Goes on the coast. Launch a boat from it. Where it lands, ships run back here.`,
  bridge: () => `${say('Click', 'Tap')} your coast, then the land across the water.`,
  burner: () => `Burns wood for power. Bigger cities need power to fill up.`,
  rig: () => `Put it on stone, iron or uranium, or ${say('click', 'tap')} a camp to upgrade it: 3x output, runs on power.`,
  solar: () => `Free power, forever.`,
  nuclear: () => `Huge power from uranium. Goes on the coast, or anywhere on the Moon.`,
  fusion: () => `Vast power from the Moon's helium-3. Goes anywhere.`,
  mortar: () => `Shells enemies at war with you, by itself.`,
  turret: () => `Guns down enemy soldiers pushing into your land, ${CFG.turret.levels[0].kills} a second. Upgrade it on its card.`,
  airdef: () => `Shoots down shells and missiles near it.`,
  silo: () => `${say('Press F, then click', 'Tap Fire, then tap')} a target to fire a missile.`,
  nuke: () => `${say('Press K, then click', 'Tap Nuke, then tap')} a target. Wipes out everything nearby, yours too.`,
  drill: () => `Goes on polar ice or Moon ice. Makes rocket fuel for a launch pad.`,
  pad: () => `Builds rockets. Ice drills fuel them.`,
  dock: () => `The late-game goal: builds fusion warships. Only on the Moon, once you have a fusion plant, on a clear patch of your land ${2 * DOCK_SPAN.w + 1} tiles across and ${2 * DOCK_SPAN.h + 1} deep.`,
};
const tipTitle = s => typeof s.title === 'function' ? s.title() : s.title;
function tipFinish(s, key) {
  if (!s.info && tips.on === key) tips.flash = { title: tips.onTitle, until: performance.now() + 1400 };   // (the title you saw, even if it would read differently now)
  tipDone.add(s.id); saveTips();
}
// which tip to show right now, or null
function currentTip() {
  if (tipStore.off || game.over || !game.started || !activeCountry()) return null;
  let s;                                           // the opening: move on past every step that's done
  while ((s = EARLY.find(x => !tipDone.has(x.id) && tipFits(x)))) {
    if (tips.cur !== s.id) { tips.cur = s.id; tips.began = performance.now(); if (s.start) s.start(); }
    if (!s.done()) break;
    tipFinish(s, 'e' + s.id);
  }
  let ev = null;                                   // the ones that come up by themselves
  for (const e of EVENT_TIPS) {
    if (tipDone.has(e.id) || !tipDone.has(e.after)) continue;
    if (!tips.ev[e.id]) { if (!e.when()) continue; tips.ev[e.id] = { at: game.time }; if (e.start) e.start(); }
    if (e.done(tips.ev[e.id])) { tipFinish(e, 'v' + e.id); continue; }
    if (!ev) ev = e;
  }
  if (tips.flash && performance.now() < tips.flash.until) return { key: 'f' + tips.flash.title, done: true, title: tips.flash.title, icon: null };
  tips.flash = null;
  const t = game.tool, fits = x => !t || t === x.icon;
  if (ev && ev.id === 'store' && fits(ev)) return { key: 'vstore', title: tipTitle(ev), icon: ev.icon, text: ev.text() };
  if (s && (!s.when || s.when()) && fits(s)) return { key: 'e' + s.id, start: true, info: s.info, n: EARLY.filter(tipFits).indexOf(s) + 1, title: tipTitle(s), icon: s.icon, text: s.text(), hl: s.hl && s.hl() };
  if (ev && fits(ev)) return { key: 'v' + ev.id, title: tipTitle(ev), icon: ev.icon, text: ev.text(), hl: ev.hl && ev.hl() };
  if (t && BUILD_TIPS[t] && !tipSeen.has(t)) return { key: 'b' + t, type: t, title: CFG.buildings[t].name, icon: t, text: BUILD_TIPS[t]() };
  return null;
}
function updateTips() {
  const tip = currentTip(), box = $('tip');
  for (const el of $('build').children) el.classList.toggle('tipme', !!(tip && tip.hl && el.dataset.type === tip.hl && !game.tool));
  const key = tip ? tip.key + '|' + tip.title + '|' + tip.text : '';   // (a tip's words can change: "grow toward the trees" becomes "more wood")
  if (key === tips.shown) return;
  tips.shown = key; tips.on = tip ? tip.key : ''; tips.onTitle = tip ? tip.title : '';
  box.hidden = !tip;
  if (!tip) return;
  box.classList.toggle('done', !!tip.done);
  box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop');
  box.innerHTML = tip.done
    ? `<div class="tip-ok">✓</div><div class="tip-main"><div class="tip-t">${tip.title}: done!</div></div>`
    : `<div class="tip-ic">${SVG[tip.icon] || ''}</div>
      <div class="tip-main">
        <div class="tip-t"><span class="tip-n">${tip.start ? `Tip ${tip.n} of ${EARLY.filter(tipFits).length}` : tip.type ? 'How to build' : 'Tip'}</span>${tip.title}</div>
        <div class="tip-d">${tip.text}</div>
        <div class="tip-btns">${tipButton(tip)}</div>
      </div>
      <button class="tip-x" title="Hide tips (bring them back under ${say('Build menu', 'Menu')} → Tips)">×</button>`;
  box.dataset.key = tip.key;
}
// the tip's own button: read it and move on ("Next tip"), or skip a step you'd rather not do now. (× hides tips altogether)
function tipButton(tip) {
  const last = tip.start && tip.n >= EARLY.filter(tipFits).length;
  return tip.start && !tip.info ? `<button class="tip-next quiet">Skip</button>`
    : `<button class="tip-next">${tip.start && !last ? 'Next tip' : 'Got it'}</button>`;
}
function closeTip(all) {
  const key = $('tip').dataset.key || '';
  if (all) {
    tipStore.off = true; saveTips();
    toast(`Tips hidden. Bring them back any time: ${say('Build menu', 'Menu')} → Tips.`, { good: true });
  } else if (key[0] === 'e' || key[0] === 'v') { tipDone.add(key.slice(1)); saveTips(); }
  else if (key[0] === 'b') { tipSeen.add(key.slice(1)); saveTips(); }
  tips.shown = null; updateTips(); renderTipsButton();
}
function renderTipsButton() { if (bookOpen) renderTipBook(); }
// tips on or off: back on carries on from where you were
function toggleTips() {
  tipStore.off = !tipStore.off;
  saveTips(); tips.shown = null; updateTips(); renderTipsButton();
}
// every tip again, from the first one
function restartTips() {
  tipStore.off = false; tipSeen.clear(); tipDone.clear(); tips.cur = null; tips.ev = {}; tips.pushed = false; tips.pushes = 0;
  saveTips(); tips.shown = null; updateTips(); renderTipsButton();
  toast('Tips start again from the first one');
}
// ---------- the tips book: every tip by topic (done, showing now, or still to come), every building you can build, and the on/off switch ----------
let bookOpen = false;
const BOOK = [['First minutes', ['land', 'grow', 'regrow', 'goods', 'drag', 'wood', 'stone']], ['People and storage', ['house', 'grew', 'store', 'upgrade']], ['The sea', ['sea']]];
function toggleTipBook(force) {
  bookOpen = force === undefined ? !bookOpen : force;
  if (bookOpen) { if (menuOpen) toggleBuildMenu(false); if (techOpen) toggleTechTree(false); $('mt-morepanel')?.classList.remove('show'); renderTipBook(); $('tipbook').scrollTop = 0; }
  $('tipbook').classList.toggle('show', bookOpen);
}
function renderTipBook() {
  const all = [...EARLY, ...EVENT_TIPS].filter(tipFits), done = all.filter(s => tipDone.has(s.id)).length;
  $('tb-sub').textContent = `${done} of ${all.length} tips done`;
  const sw = $('tb-onoff');
  sw.textContent = tipStore.off ? 'Tips are off: turn on' : 'Tips are on: turn off';
  sw.classList.toggle('on', !tipStore.off);
  const row = (state, label, title, text) => `<div class="tb-tip ${state}"><div class="tb-t">${title}${label ? `<span>${label}</span>` : ''}</div><div class="tb-d">${text}</div></div>`;
  let html = '';
  for (const [name, ids] of BOOK) {
    const list = ids.map(id => all.find(s => s.id === id)).filter(Boolean);
    if (!list.length) continue;
    html += `<div class="tb-sec">${name}</div>`;
    for (const s of list) {
      const now = !tipDone.has(s.id) && (tips.on === 'e' + s.id || tips.on === 'v' + s.id);
      const state = tipDone.has(s.id) ? 'done' : now ? 'now' : 'later';
      html += row(state, { done: '✓ done', now: 'now', later: 'later' }[state], (s.book && s.book.title) || tipTitle(s), ((s.book && s.book.text) || s.text)());
    }
  }
  const types = Object.keys(BUILD_TIPS).filter(t => CFG.buildings[t] && isUnlocked(t, ME));
  html += `<div class="tb-sec">How to build</div>` + types.map(t => row('', '', CFG.buildings[t].name, BUILD_TIPS[t]())).join('');
  html += `<div class="tt-note" style="margin:10px 0 8px">More buildings join this list as they unlock: see the Tech tree.</div>`;
  $('tb-list').innerHTML = html;
}
// fly the camera to a spot on the disk, close enough to see what's happening there
function flyToSpot([x, y]) {
  game.driving = null; stopFollow(); camRide = null;
  if (mapStage) { savedView = null; mapStage = 0; }
  flyCam(x, y, Math.max(cam.zoom, CFG.cityZoom * 1.6));
}
function goToLastAlert() {
  for (let j = eventLog.length - 1; j >= 0; j--) if (eventLog[j].at && eventLog[j].kind === 'alert') return flyToSpot(eventLog[j].at);
  for (let j = eventLog.length - 1; j >= 0; j--) if (eventLog[j].at) return flyToSpot(eventLog[j].at);
  toast('Nothing has happened yet that you could fly to.');
}
// the event log: a button in the top bar with a count of new alerts, and a list that opens under it
function renderLog() {
  const list = $('loglist');
  if (!list) return;
  const hot = logUnseen > 0 && eventLog.slice(-logUnseen).some(e => e.kind === 'alert');
  for (const btn of [$('logbtn'), document.querySelector('#tbar [data-act="log"]')]) {
    if (!btn) continue;
    btn.querySelector('.logn').textContent = logUnseen ? String(logUnseen) : '';
    btn.classList.toggle('hot', hot);
  }
  if (!logOpen) return;
  list.innerHTML = TOUCH ? '<div class="lhead"><b>Alerts</b><button class="lx" aria-label="Close">&times;</button></div>' : '';
  if (TOUCH) list.querySelector('.lx').onclick = () => toggleLog(false);
  if (!eventLog.length) { list.insertAdjacentHTML('beforeend', '<div class="lempty">Nothing yet. Wars, raids, conquests and lost countries show up here.</div>'); return; }
  for (let j = eventLog.length - 1; j >= 0; j--) {
    const e = eventLog[j], row = document.createElement('div');
    row.className = `lrow ${e.kind}${e.at ? ' go' : ''}`;
    row.innerHTML = `<span class="lt">${fmtTime(e.time)}</span><span class="lm"></span>${e.at ? '<span class="tgo">Go ›</span>' : ''}`;
    row.querySelector('.lm').textContent = e.msg;
    if (e.at) row.addEventListener('click', () => flyToSpot(e.at));
    list.appendChild(row);
  }
}
function toggleLog(on = !logOpen) {
  logOpen = on; logUnseen = 0;
  $('loglist').classList.toggle('show', on);
  renderLog();
}
// a bug shouldn't freeze the game without a word: say so once, keep running, and log the details
let errShown = false;
function reportError(err) {
  console.error(err);
  if (errShown) return;
  errShown = true;
  const el = document.createElement('div');
  el.id = 'errbar';
  el.textContent = `Something went wrong (${(err && err.message) || err}). The game keeps running; reload the page if it misbehaves. Click to hide.`;
  el.addEventListener('click', () => el.remove());
  document.body.appendChild(el);
}

// The resource numbers roll toward their new value instead of jumping, and the whole cell gives a little
// bump when a lump arrives (a shipment, a harvest) or flashes red when you spend.
const hudShown = {};
function shownRes(C, r) {
  const v = C.res[r] || 0, prev = hudShown['p' + r];
  if (hudShown['c' + r] !== C.id) { hudShown['c' + r] = C.id; hudShown[r] = v; hudShown['p' + r] = v; return v; }   // another country: no roll
  const d = v - prev, steady = Math.abs(C.rates[r] || 0) * 0.1;
  const cell = $('val-' + r) && $('val-' + r).closest('.res');
  if (cell && cell.animate) {
    if (d > Math.max(6, steady * 3 + 4)) cell.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.07)', filter: 'brightness(1.5)' }, { transform: 'scale(1)' }], { duration: 380, easing: 'ease-out' });
    else if (d < -Math.max(3, steady * 3 + 2)) $('val-' + r).animate([{ color: '#ff7a6b' }, { color: '#eef2f8' }], { duration: 600, easing: 'ease-out' });
  }
  hudShown['p' + r] = v;
  let sh = hudShown[r] + (v - hudShown[r]) * 0.45;
  if (Math.abs(v - sh) < 1) sh = v;
  hudShown[r] = sh;
  return sh;
}
// (computers only, screen only) a soft line under each resource with goods on a train, ship or shuttle heading to C:
// "🚂 +60 on the way", and on hover how much, from where, by what and about how soon. One pass over the links.
const WAY_RES = ['wood', 'stone', 'iron', 'uranium', 'helium'];
const WAY_ICON = { rail: '🚂', sea: '🚢', rocket: '🚀' }, WAY_BY = { rail: 'train', sea: 'ship', rocket: 'supply shuttle' };
const wayShown = {};                              // resource -> what the line and its tooltip last said
const wayEta = e => e < 10 ? `${Math.max(1, Math.ceil(e))} s` : (e = Math.round(e / 5) * 5) < 60 ? `${e} s` : secs(e);   // rounded to 5 s so it doesn't flicker
function showOnWay(C) {
  const by = {};
  for (const L of game.links) {
    if (!L.cargo || liveCountry(L.to) !== C) continue;
    const from = liveCountry(L.cargo.from ?? -1), eta = Math.abs((L.dir > 0 ? L.path.length - 1 : 0) - L.t) / linkSpeed(L);
    for (const r of WAY_RES) if (L.cargo[r] >= 1) (by[r] || (by[r] = [])).push({ n: L.cargo[r], from, kind: L.kind, eta });
  }
  for (const r of WAY_RES) {
    const el = $('way-' + r);
    if (!el) continue;
    const list = by[r];
    let text = '', tip = '';
    if (list) {
      list.sort((a, b) => a.eta - b.eta);
      const n = list.reduce((a, s) => a + s.n, 0), kinds = new Set(list.map(s => s.kind));
      text = `${kinds.size === 1 ? WAY_ICON[list[0].kind] : '📦'} +${fmtNum(n)} on the way`;
      tip = list.map(s => `${fmtNum(s.n)} ${r} from ${s.from ? s.from.short : 'another country'} by ${WAY_BY[s.kind] || 'ship'}, about ${wayEta(s.eta)}`).join('\n');
    }
    const key = text + '|' + tip;
    if (wayShown[r] === key) continue;
    wayShown[r] = key;
    el.textContent = text; el.title = tip;
    el.classList.toggle('on', !!text);
  }
}
// The HUD refreshes ten times a second: leave what hasn't changed alone (the storage bars, a button under a finger),
// and patch what has in place (patchHTML, as the cards do). Compares the HTML we last put there, never reads it back.
function setHudHTML(el, html, patch = true) {
  if (el.dataset.html === html) return false;
  if (patch) patchHTML(el, html); else el.innerHTML = html;
  el.dataset.html = html;
  return true;
}
const setHudText = (el, v) => { if (el.textContent !== v) el.textContent = v; };
const setHudTitle = (el, v) => { if (el.title !== v) el.title = v; };
let shownMoon = false;
function updateHud() {
  const C = activeCountry();
  if (!C) return;                                  // game over: nothing left to show
  const moonPrices = pricesOnMoon();               // Earth or Moon prices: redraw the bar (and menu) when that flips
  if (moonPrices !== shownMoon) { shownMoon = moonPrices; renderBuildBar(); if (menuOpen) renderBuildMenu(); }
  if (menuOpen) updateBuildMenu();
  if (techOpen) { const t = ttSub(); if ($('tt-sub').textContent !== t) $('tt-sub').textContent = t; }   // the open tree's peak keeps up
  updateTips();
  const mine = myCountries(), alive = mine.length;
  setHudText($('val-country'), C.full);
  setHudText($('country-count'), alive > 1 ? `${mine.indexOf(C) + 1} of ${alive}` : '');
  const inc = incomingTo(C);
  const fromTxt = [...inc.bySrc].map(([s, n]) => `${s.short} (${fmtNum(n)})`).join(', ');
  if (!TOUCH) showOnWay(C);
  for (const r of ['wood', 'stone', 'iron']) {
    const amount = fmtNum(shownRes(C, r)) + (inc[r] >= 1 && TOUCH ? `<span class="incoming" title="On its way by ship or train${fromTxt ? ' from ' + fromTxt : ''}">+${fmtNum(inc[r])}</span>`
      : askOf(C, r) >= 1 ? `<span class="incoming" style="color:var(--bad)" title="${C.short} asked your empire for ${Math.ceil(askOf(C, r))} ${r}: ships and trains bring it as soon as a country can spare it">asked</span>` : '');
    {                                               // every store has a ceiling: show it, and how full it is
      $('val-' + r).style.whiteSpace = 'nowrap';
      const cap = C.store ? C.store[r] : CFG.storage[r].base, f = clamp(C.res[r] / cap, 0, 1);
      setHudHTML($('val-' + r), amount + `<span style="font-size:12px;font-weight:600;opacity:0.65"> / ${cap >= 10000 ? (cap / 1000).toFixed(1) + 'k' : fmtNum(cap)}</span>
        <div title="Storage: grows with the people your settlements can house" style="height:4px;width:100%;min-width:70px;background:rgba(255,255,255,0.14);border-radius:2px;margin-top:3px">
        <div style="height:100%;width:${(f * 100).toFixed(0)}%;background:${f >= 0.999 ? '#f2c14e' : { wood: '#56963f', stone: '#9aa1a8', iron: '#bd7b56' }[r]};border-radius:2px"></div></div>`);
    }
    const rate = C.rates[r];
    const el = $('rate-' + r);
    setHudText(el, `${rate < 0 ? '' : '+'}${rate.toFixed(1)}/s`);
    el.classList.toggle('zero', rate === 0);
    el.classList.toggle('neg', rate < 0);
  }
  {                                                 // helium-3 shows up once this country has some or mines it
    const u = C.res.helium || 0, rate = (C.rates || {}).helium || 0, show = u >= 0.01 || (C.prod && C.prod.helium > 0) || C.pw.rigDep.helium > 0 || C.pw.fusions > 0;
    $('res-helium').style.display = show ? '' : 'none';
    if (show) {
      const cap = storeOf(C, 'helium'), f = cap ? clamp(u / cap, 0, 1) : 0;
      $('val-helium').style.whiteSpace = 'nowrap';
      setHudHTML($('val-helium'), `${u < 10 ? u.toFixed(2) : fmtNum(u)}<span style="font-size:12px;font-weight:600;opacity:0.65"> / ${fmtNum(cap)}</span>
        <div title="Helium-3: from the Moon's glittering deposits" style="height:4px;width:100%;min-width:70px;background:rgba(255,255,255,0.14);border-radius:2px;margin-top:3px">
        <div style="height:100%;width:${(f * 100).toFixed(0)}%;background:${f >= 0.999 ? '#f2c14e' : '#dfe6f5'};border-radius:2px"></div></div>`);
      const el = $('rate-helium');
      setHudText(el, `${rate < 0 ? '' : '+'}${rate.toFixed(3)}/s`);
      el.classList.toggle('zero', Math.abs(rate) < 0.0005);
      el.classList.toggle('neg', rate < -0.0005);
    }
  }
  {                                                 // uranium shows up once this country has some, mines it, or runs a plant
    const u = C.res.uranium || 0, rate = (C.rates || {}).uranium || 0, show = u >= 0.05 || (C.prod && C.prod.uranium > 0) || C.pw.nukes > 0;
    $('res-uranium').style.display = show ? '' : 'none';
    if (show) {
      const cap = storeOf(C, 'uranium'), f = cap ? clamp(u / cap, 0, 1) : 0;
      $('val-uranium').style.whiteSpace = 'nowrap';
      setHudHTML($('val-uranium'), `${u < 10 ? u.toFixed(1) : fmtNum(u)}<span style="font-size:12px;font-weight:600;opacity:0.65"> / ${fmtNum(cap)}</span>
        <div title="Uranium: mined from rare dark deposits, burned by nuclear plants" style="height:4px;width:100%;min-width:70px;background:rgba(255,255,255,0.14);border-radius:2px;margin-top:3px">
        <div style="height:100%;width:${(f * 100).toFixed(0)}%;background:${f >= 0.999 ? '#f2c14e' : '#9dff7a'};border-radius:2px"></div></div>`);
      const el = $('rate-uranium');
      setHudText(el, `${rate < 0 ? '' : '+'}${rate.toFixed(2)}/s`);
      el.classList.toggle('zero', Math.abs(rate) < 0.005);
      el.classList.toggle('neg', rate < -0.005);
    }
  }
  flightHud();
  const M = C.mw, short = M.machines > 0 && C.sat < 0.999;
  let pwState = '';                                // '' no power at all yet, 'ok' spare, 'warn' over 85% used, 'bad' short
  const cityShort = C.pw.capPow > 0.5 && poweredShare(C) < 0.995;
  // Shown as "used / can make" with a fill bar, and the spare MW beside the label, so 4 / 48 reads as plenty, not a shortage.
  if (M.need || M.max || C.pw.capPow > 0.5) {
    const f = M.max ? clamp(M.need / M.max, 0, 1) : 1, bad = short || cityShort;
    const col = bad ? '#ff6b6b' : f > 0.85 ? '#f2c14e' : '#9dff7a';
    pwState = bad ? 'bad' : f > 0.85 ? 'warn' : 'ok';   // (phones: the bolt's colour while the top bar is folded)
    $('val-power').style.whiteSpace = 'nowrap';
    setHudHTML($('val-power'), `${fmtNum(M.need)}<span style="font-size:12px;font-weight:600;opacity:0.65"> / ${fmtNum(M.max)} MW used</span>
      <div style="height:4px;width:100%;min-width:70px;background:rgba(255,255,255,0.14);border-radius:2px;margin-top:3px">
      <div style="height:100%;width:${(f * 100).toFixed(0)}%;background:${col};border-radius:2px"></div></div>`);
  } else setHudHTML($('val-power'), '-');
  if ($('res-power').dataset.pw !== pwState) $('res-power').dataset.pw = pwState;
  setHudTitle($('val-power'), `Using ${fmtNum(M.need)} of the ${fmtNum(M.max)} MW ${C.short} can make (machines ${fmtNum(M.machines || 0)}, cities ${fmtNum(M.city || 0)})`);
  $('val-power').classList.toggle('short', short || cityShort);
  setHudText($('rate-power'), short ? `${Math.round(C.sat * 100)}% POWERED` : cityShort ? `CITIES ${Math.round(poweredShare(C) * 100)}%` : M.max > M.need ? `${fmtNum(M.max - M.need)} SPARE` : M.need ? 'OK' : '');
  $('rate-power').classList.toggle('neg', short || cityShort);
  setHudText($('val-terr'), (game.ownedCount / game.landTiles * 100).toFixed(1) + '%');
  setHudText($('val-time'), fmtTime(game.time));
  setHudText($('save-note'), saveFailed ? 'FAILED' : game.savedAt != null && game.time - game.savedAt < 2.5 ? 'SAVED' : '');
  $('save-note').classList.toggle('failed', saveFailed);
  setHudText($('val-view'), cam.follow ? (mapStage === 3 ? 'Solar system' : LOCK[cam.follow].short)
    : cam.zoom < orbitZoom() * 0.6 ? 'Solar' : cam.zoom >= CFG.detailZoom ? 'Detail' : cam.zoom >= CFG.cityZoom ? 'Region'
    : cam.zoom > fitZoom() * 0.8 ? 'Map' : 'Orbit');
  setHudText($('people-lbl'), alive > 1 ? `PEOPLE · EMPIRE ${fmtNum(game.population)}` : 'PEOPLE');
  setHudText($('val-people'), `${fmtNum(C.people)} / ${fmtNum(C.cap)}`);
  setHudTitle($('val-people'), `${C.short}'s ${C.pw.cities} ${C.pw.cities === 1 ? 'city houses' : 'cities house'} ${fmtNum(C.capBase)} without power, plus ${fmtNum(C.powCap || 0)} of up to ${fmtNum(C.pw.capPow)} more on power (${CFG.settlement.perMW} people per spare MW). Keeps a crew of ${fmtNum(crewOf(C))}: trains and ships bring people when it's short.`);
  $('people-fill').style.width = (C.cap ? clamp(C.people / C.cap, 0, 1) * 100 : 0) + '%';
  setHudHTML($('people-rate'), (inc.people >= 1 ? `<span class="incoming">+${fmtNum(inc.people)} arriving</span> ` : '') + (C.growth > 0 ? `+${C.growth.toFixed(1)} / sec` : C.growth < 0 ? `<span style="color:var(--bad)"><span class="rlbl">Overcrowded: </span>${C.growth.toFixed(1)} / sec</span>` : (C.people > C.cap + 0.5 ? 'Crew on hand' : C.people >= C.cap - 0.5 ? 'Full' : '')) + (C.fireCap > 0 ? ` <span class="rfire" style="color:var(--bad)">Under fire</span>` : ''));
  setHudText($('bar-note'), C.pw.workers
    ? `${fmtNum(Math.min(C.people, C.pw.workers))} at work${C.staff < 0.999 ? ` (need ${C.pw.workers})` : ''} · regrows fastest at half full`
    : 'regrows fastest at half full');
  $('bar-note').classList.toggle('neg', C.staff < 0.999);
  document.querySelectorAll('.bbtn .cost span').forEach(el => {
    el.classList.toggle('no', C.res[el.dataset.r] < +el.dataset.n);
  });
  updateHoverTip();
}

// the tooltip while the bridge tool is out: [html, bad]
function bridgeTip(t) {
  const B = CFG.bridge, st = game.bridgeStart, back = say('Right-click', 'Tap Cancel');
  if (st == null) {
    const ok = !!owner[t.i];
    return [`<div class="t">Bridge: ${say('click', 'tap')} your coast to start</div>
      <div class="${ok ? 'g' : 'r'}">${ok ? `Start here, then ${say('click', 'tap')} the land across the water` : 'Start on your own land'}</div>
      <div class="d">Stone for every tile of water, each tile ${B.grow} more than the last: 10 tiles cost ${bridgeCost(10).stone}, 20 cost ${bridgeCost(20).stone}, 30 cost ${bridgeCost(30).stone}. At most ${B.maxLen} tiles.</div>`, !ok];
  }
  const p = bridgePlan(st, t.i), C = p.s != null && owner[p.s] ? countryAt(p.s) : null;
  const miss = !p.why && C ? missingFor(p.cost, C) : null;
  let html = `<div class="t">Bridge${p.len ? `: ${p.len} tile${p.len > 1 ? 's' : ''} of water` : ''}</div>`;
  if (!p.why) {
    const there = countryAt(p.b);
    html += !there ? `<div class="g">Lands on free land and claims it for ${C.short}</div>`
      : there !== C ? `<div class="g">Joins ${there.short} and ${C.short} into one country</div>`
      : `<div class="g">A shortcut across the water within ${C.short}</div>`;
    html += `<div class="d">Trucks drive over it and rail follows it</div>`;
  }
  if (p.cost) html += `<div class="d">Cost: ${fmtNum(p.cost.stone)} stone${C ? `, paid by ${C.short} (has ${fmtNum(C.res.stone)})` : ''}</div>`;
  if (p.why) html += `<div class="r">${p.why}</div>`;
  else if (miss) html += `<div class="r">Not enough ${miss}</div>`;
  html += `<div class="d">${back} to start somewhere else</div>`;
  return [html, !!(p.why || miss)];
}

// touch screens: the help next to what you're aiming or placing speaks of taps, and leaves out the keyboard keys
const TAP_WORDS = { click: 'tap', clicks: 'taps', clicked: 'tapped', clicking: 'tapping' };
function setTooltip(tip, html) {
  if (!setHudHTML(tip, html, false) || !TOUCH) return;
  for (const d of tip.querySelectorAll('div:not(.t)')) if (/\bEsc\b|\bpress [A-Z0-9⌫]\b|right-click/i.test(d.textContent)) d.remove();
  tip.innerHTML = tip.innerHTML.replace(/\b(c)(lick(?:s|ed|ing)?)\b/gi, (m, c) => { const w = TAP_WORDS[m.toLowerCase()]; return c === 'C' ? w[0].toUpperCase() + w.slice(1) : w; });
}
function updateHoverTip() {
  const tip = $('tooltip');
  if (mouse.in) {
    const [wx, wy] = toWorld(mouse.x, mouse.y);
    const body = bodyUnder(wx, wy);
    if (body) {
      setHudText($('hover-info'), body.info(wx, wy) + (cam.follow === body.id ? '' : ' · click to lock on'));
      tip.style.display = 'none';
      return;
    }
    if (worldLockable() && overWorld(wx, wy)) {
      setHudText($('hover-info'), 'Your world · click to lock on');
      tip.style.display = 'none';
      return;
    }
  }
  const t = mouse.in ? hoverTile() : null;
  if (!t) { setHudText($('hover-info'), '\u00a0'); tip.style.display = 'none'; return; }
  const b = biome[t.i];
  let info = nuked[t.i] ? 'Nuked wasteland' : onMoon(t.i) ? `Moon · ${MOON_BIOME_NAME[moonBiome[(((t.i / W) | 0) - MOON_Y0) * MOON_S + t.i % W - MOON_X0]] || 'Highlands'}` : BIOME_NAME[b];
  if (b === WALL) info += ' · the edge of the world';
  if (onBridge(t.i)) info += ' · bridge';
  if (isLand(t.i)) {
    const foe = nationAt(t.i);
    info += foe ? ` · ${foe.full} (AI)${truceNP(foe.id, ME) ? ' · truce' : ' · click its name: truce'} · ${fmtNum(foe.people)} people · ${Math.floor(foe.iron || 0)} / ${Math.round(foe.ironCap || 0)} iron · ${tileCost(t.i).toFixed(1)} people/tile to take${defenseAt(t.i) >= 0.5 ? ` · defended by ${fmtNum(defenseAt(t.i))} people of its city` : ''}`
      : ` · ${tileCost(t.i)} people/tile`;
    if (depositOf[t.i] >= 0) info += ` · ${deposits[depositOf[t.i]].type}`;
    if (building[t.i] === BLD_CODE.settlement) {
      const sb = buildingAt(t.i);
      info += ` · ${cityName(sb)} · ${fmtNum(sb.pop || 0)} / ${Math.round(settlementCap(sb))} people · protects land within ${zoneOf(sb)} tiles${underFire(sb) ? ` · under attack: not growing for ${fireLeft(sb)}s` : ''}`;
    } else if (building[t.i]) {
      const hb = buildingAt(t.i);
      info += ` · ${CFG.buildings[hb.type].name}`;
      if (HARVESTS[hb.type] && hb.work) info += ` · works ${DEP_TYPES.filter(k => hb.work[k]).map(k => `${hb.work[k]} ${k} tiles`).join(', ') || 'nothing in reach'}`;
      const hc = owner[t.i] ? countryAt(t.i) : null;
      if (hb.type === 'drill' && hc) {
        const net = pipeNetOf(t.i), rate = drillRate(t.i);
        info += net ? (rate > 0 ? ` · pumping ${rate.toFixed(2)} fuel/s${hc.sat < 0.999 ? ` (${Math.round(hc.sat * 100)}% powered)` : ''}` : ' · waiting for a rocket to fuel') + ` · on a pipe network of ${net.drills.length} drills and ${net.pads.length} pad${net.pads.length === 1 ? '' : 's'}`
          : ` · no launch pad or pipe within ${CFG.buildings.drill.reach} tiles: build one and the pipe lays itself`;
      }
      if (hb.type === 'pad' && hc) {
        const R = CFG.rocket, st = rocketState(hb), k = hb.rocket;
        info += st === 'none' ? ` · waiting for iron: a rocket costs ${R.iron} (it keeps ${R.ironReserve} back)`
          : st === 'fuelling' || st === 'building' ? ` · fuelling: ${Math.floor(k.fuel / R.tank * 100)}% (${Math.floor(k.fuel)} / ${R.tank}) at ${(hb.useFuel || 0).toFixed(2)} fuel/s from its pipe network`
          : st === 'ready' ? ` · rocket ready: ${say('click', 'tap')} the pad, then Fly the rocket` : '';
        if (hb.paused) info += ' · paused';
      }
    }
    else if (depositOf[t.i] >= 0 && owner[t.i] && !isHarvested(t.i))
      info += ` · nobody works this tile: put a ${deposits[depositOf[t.i]].type === 'forest' ? "logger's cabin" : "miner's camp"} on this deposit`;
    if (owner[t.i]) { const c = countryAt(t.i); if (c) info += ` · ${c.full}`; }
  }
  setHudText($('hover-info'), info);

  // `ring` [x, y, r] (screen): sit the card beside that ring, not on top of it (the other side if there's no room)
  const placeTip = (html, bad, ring) => {
    setTooltip(tip, html);
    tip.classList.toggle('bad', bad);
    tip.style.display = 'block';
    if (ring) {
      const [rx, ry, rr] = ring, w = tip.offsetWidth, h = tip.offsetHeight;
      const left = rx + rr + 12 + w <= cw - 8 ? rx + rr + 12 : rx - rr - 12 - w;
      tip.style.left = clamp(left, 8, cw - w - 8) + 'px';
      tip.style.top = clamp(ry - h / 2, 8, ch - h - 8) + 'px';
      return;
    }
    tip.style.left = Math.min(mouse.x + 18, cw - 290) + 'px';
    tip.style.top = Math.min(mouse.y + 18, ch - 120) + 'px';
  };

  if (centreAim()) { tip.style.display = 'none'; return; }
  if (game.aiming) {
    const kind = game.aimKind || 'missile', nuke = kind === 'nuke';
    const { inR, ready } = pickWeapon(t.x, t.y, kind), o = ready || inR[0], foe = nationAt(t.i), mine = countryAt(t.i);
    // your own cities anywhere in the blast, not just under the aim point (a target next to one still hits it)
    const ownBlast = ownCitiesInBlast(t.x, t.y, kind);
    const cost = o ? Object.entries(shotCost(o.Wp, o.b.i)).map(([r, n]) => `${n} ${r}`).join(' · ') : '';
    placeTip(`<div class="t">${o ? 'Fire a ' + o.Wp.name.toLowerCase() : 'Fire'}: click</div>
      <div class="${ready ? 'g' : 'r'}">${ready ? `${Math.round(o.d)} tiles from your ${CFG.buildings[o.b.type].name.toLowerCase()}` : o ? `Reloading: ${Math.ceil(o.b.ready - game.time)}s` : `Out of range (${CFG.buildings[AIMED[kind]].name.toLowerCase()}s reach ${CFG.weapons[kind].range} tiles)`}</div>
      ${nuke ? `<div class="r">Destroys everything within ${CFG.weapons.nuke.radius} tiles: cities, people, buildings. Air defense can't stop it.</div>` : ''}
      ${foe ? `<div class="d">Target: ${foe.full} · ${fmtNum(foe.people)} people${atWar(foe, ME) ? '' : ' · not at war with you yet'}</div>` : mine ? `<div class="r">That's your own land!</div>` : ''}
      ${ownBlast ? `<div class="r">Your own ${ownBlast} inside the blast!</div>` : ''}
      ${o ? `<div class="d">Cost: ${cost} · blast radius ${o.Wp.radius}</div>` : ''}
      <div class="d">${nuke ? 'K' : 'F'} or Esc to stop aiming${!nuke && silosOf('nuke').length ? ' · K for a nuclear bomb' : ''}</div>`, !ready);
    return;
  }
  if (!game.tool && blueprint) {
    const plan = pastePlan(t.x, t.y), n = blueprint.items.length;
    const costTxt = Object.entries(plan.cost).map(([r, v]) => `${v} ${resWord(r)}`).join(' · ') || 'nothing';
    const miss = missingFor(plan.cost, countryAt(t.i) || activeCountry());
    placeTip(`<div class="t">Paste ${n} building${n > 1 ? 's' : ''}: press C</div>
      <div class="${plan.fit === n ? 'g' : 'r'}">${plan.fit} of ${n} fit here</div>
      <div class="d">Cost: ${costTxt}</div>
      ${miss ? `<div class="r">Not enough ${miss} for all of them</div>` : ''}
      <div class="d">Click or Esc to clear the selection</div>`, plan.fit === 0 || !!miss);
    return;
  }

  if (!game.tool) {                                // pointing at a building: a card saying what it's up to
    const hb = building[t.i] && building[t.i] !== BLD_CODE.settlement && !mouse.dragged ? buildingAt(t.i) : null;
    if (hb && hb !== inspected && CFG.buildings[hb.type] && !pointingAtBody()) {
      const [html, bad] = buildingCard(hb), [gx, gy, gr] = ringGeom(hb, cam.zoom), [sx, sy] = toScreen(gx, gy);
      placeTip(html, bad, [sx, sy, gr + 3]);
      return;
    }
    tip.style.display = 'none'; return;
  }
  if (TOUCH && !barDrag) { tip.style.display = 'none'; return; }   // touch: the card shows only while you drag a building out of the bar
  if (game.tool === 'bridge') { const [html, bad] = bridgeTip(t); placeTip(html, bad); return; }
  const type = game.tool, bdef = CFG.buildings[type];
  const why = canBuild(t.i, type);
  const plan = planFor(t.i, type);
  const cost = totalCost(type, plan, t.i);
  const TC = countryAt(t.i);
  const miss = missingFor(cost, TC || activeCountry());
  const costTxt = Object.entries(cost).map(([r, n]) => `${n} ${resWord(r)}`).join(' · ');
  const have = !why && building[t.i] ? buildingAt(t.i).type : null;
  let html = `<div class="t">${bdef.vehicle ? `Launch a ${bdef.name.toLowerCase()}` : have ? `Upgrade ${CFG.buildings[have].name} → ${bdef.name}` : `Place ${bdef.name}`}</div>`;
  if (why) {                                       // can't go here: just say why, nothing about what it would have done
    setTooltip(tip, html + `<div class="r">${why}</div>`);
    tip.classList.add('bad'); tip.style.display = 'block';
    tip.style.left = Math.min(mouse.x + 18, cw - 290) + 'px';
    tip.style.top = Math.min(mouse.y + 18, ch - 120) + 'px';
    return;
  }
  if (bdef.vehicle) {
    const n = TC ? crewFor(TC) : 0, kit = TC ? kitFor(TC, cost) : {};
    const load = Object.entries(kit).filter(([, v]) => v > 0).map(([r, v]) => `${v} ${r}`).join(', ');
    html += `<div class="${n >= 2 ? 'g' : 'r'}">${n >= 2 ? `Carries ${n} people${load ? ', ' + load : ''}` : `No free people to crew it${TC ? ' in ' + TC.short : ''}`}</div>`;
    html += `<div class="d">Crew and cargo: a quarter of ${TC ? TC.short + "'s" : 'the'} free people and stock, at least ${CFG.drive.minCrew} people and ${CFG.expeditionKit.wood} wood and ${CFG.expeditionKit.stone} stone when it has them</div>`;
    html += `<div class="d">You drive it to free land and settle a colony there. The colony gets its own ${bdef.vehicle}, linked home along the way it came.</div>`;
  } else if (type === 'settlement') {
    const S = CFG.settlement, V = S.levels[0];
    html += `<div class="g">A village: ${bdef.people} settlers move in from your other cities, and it houses ${V.housing}${TC ? ' in ' + TC.short : ''}</div>`;
    html += `<div class="d">Stores ${fmtNum(CFG.storage.wood.city * V.store)} wood and stone, ${fmtNum(CFG.storage.iron.city * V.store)} iron. Protects the land within ${V.zone} tiles while it has people.</div>`;
    html += `<div class="d">${say('Click', 'Tap')} it later to upgrade it: Town, then City and up.</div>`;
  } else if (plan) {
    html += type === 'station'
      ? `<div class="g">Rail along the road your truck took: ${plan.tiles} tiles to ${plan.homeName}</div>`
      : `<div class="g">Shipping lane along your boat's course: ${plan.tiles} tiles to ${plan.homeName}</div>`;
  } else if (bdef.gen) {
    html += `<div class="g">+${bdef.gen} MW power${TC ? ' for ' + TC.short : ''}</div>`;
    if (type === 'burner') html += `<div class="d">Burns up to ${CFG.power.burnerWood} wood/s, only as much as is needed</div>`;
    if (type === 'fusion') html += `<div class="d">Burns up to ${CFG.power.fusionHelium} helium-3/s, only as much as is needed${TC ? ` · ${TC.short} has ${fmtNum(TC.res.helium || 0)} helium-3` : ''}</div>`;
    if (type === 'nuclear') html += `<div class="d">Burns up to ${CFG.power.nukeUranium} uranium/s, only as much as is needed${TC ? ` · ${TC.short} has ${fmtNum(TC.res.uranium || 0)} uranium` : ''}.${onMoon(t.i) ? '' : ' Must be on the coast.'}</div>`;
  } else if (type === 'rig' || bdef.on) {
    const R = CFG.collectorReach, rate = w => DEP_TYPES.filter(k => w[k]).map(k => `${(w[k] * CFG.prodPerTile[k] * (POWERED(type) ? CFG.power.rigMult : 1)).toFixed(type === 'extractor' ? 2 : 1)} ${DEP_RES[k]}/s`).join(' · ');
    if (type === 'rig' && !onMoon(t.i) && building[t.i]) {
      const old = buildingAt(t.i);
      if (old && old.work) html += `<div class="g">${rate(old.work) || 'nothing in reach'} from the ${tilesWorked(old.work)} tiles it works</div>`;
      html += `<div class="d">Uses ${bdef.use} MW and frees the workers; no power, no output</div>`;
    } else {
      const g = owner[t.i] ? harvestGain(t.i, type) : { fresh: { forest: 0, stone: 0, iron: 0, uranium: 0, helium: 0 }, shared: 0 }, n = tilesWorked(g.fresh);
      const on = bdef.on || rigOn(t.i);
      html += `<div class="${n ? 'g' : 'r'}">${n ? `+${rate(g.fresh)} from ${n} tiles in reach` : `No ${on.join(' or ')} to work within ${R} tiles`}</div>`;
      if (g.shared) html += `<div class="d">${g.shared} more tiles here are already worked by another collector</div>`;
      html += `<div class="d">Works ${on.join(' and ')} within ${R} tiles · ${bdef.workers ? `employs ${bdef.workers} people` : `uses ${bdef.use} MW; no power, no output`}</div>`;
    }
  } else if (bdef.gun) {
    const T = CFG.turret, L0 = T.levels[0];
    html += `<div class="g">Guns down enemy soldiers within ${L0.range} tiles: ${L0.kills} a second</div>`;
    html += `<div class="d">Fires by itself at an attack's front · soldiers cross its reach twice as slowly · ${T.iron} iron per soldier · upgrades to ${T.levels.slice(1).map(l => `${l.name} (${l.kills}/s)`).join(' and ')}</div>`;
  } else if (bdef.defense) {
    const A = CFG.airDefense;
    html += `<div class="g">Covers everything within ${A.range} tiles</div>`;
    html += `<div class="d">Shoots down shells and missiles aimed there: ${A.cost.iron} iron each, then ${A.reload}s to reload · uses ${bdef.use} MW</div>`;
  } else if (bdef.weapon) {
    const Wp = CFG.weapons[bdef.weapon];
    html += `<div class="g">Reaches ${Wp.range} tiles · reloads in ${Wp.reload}s · blast radius ${Wp.radius}</div>`;
    html += `<div class="d">Each shot costs ${Object.entries(shotCost(Wp, t.i)).map(([r, n]) => `${n} ${r}`).join(' and ')}${bdef.use ? ` · uses ${bdef.use} MW` : ''}. ${bdef.weapon === 'missile' ? say('Press F to aim.', 'Tap Fire to aim.') : bdef.weapon === 'nuke' ? say('Press K to aim.', 'Tap Nuke to aim.') : 'Fires by itself at nations you are at war with.'}</div>`;
  } else if (type === 'drill') {
    html += `<div class="g">+${bdef.fuel} fuel/s on full power · uses ${bdef.use} MW</div>`;
    html += `<div class="d">${TC && TC.pw.pads ? `Joins the nearest pipe or launch pad within ${bdef.reach} tiles by itself` : 'No launch pad in this country yet: the fuel needs one to go to'}</div>`;
  } else if (type === 'pad') {
    html += `<div class="g">Holds ${CFG.rocket.tank} rocket fuel and builds rockets</div>`;
    html += `<div class="d">Ice drills within ${CFG.buildings.drill.reach} tiles of its pipes join its network and pump fuel here. Each rocket takes ${CFG.rocket.iron} iron, then ${CFG.rocket.tank} fuel.</div>`;
  } else if (type === 'port') html += `<div class="d">Must be on the coast. Launch boats from it.</div>`;
  else if (type === 'dock') html += `<div class="d">Builds fusion warships and refuels them with helium-3. Needs a clear patch of your own land ${2 * DOCK_SPAN.w + 1} tiles across and ${2 * DOCK_SPAN.h + 1} deep, and a fusion plant.</div>`;
  else if (type === 'station') html += `<div class="d">Links to your nearest station by rail.</div>`;
  html += `<div class="d">Cost: ${costTxt}${bdef.people ? ` · ${bdef.people} people` : ''}${plan && plan.extra ? ' (incl. track)' : ''}${TC ? ', paid by ' + TC.short : ''}</div>`;
  if (miss) html += `<div class="r">Not enough ${resWord(miss)}</div>`;
  else if (bdef.people && TC && freePeople(TC) < bdef.people) html += `<div class="r">Needs ${bdef.people} free people</div>`;
  setTooltip(tip, html);
  tip.classList.toggle('bad', !!(why || miss));
  tip.style.display = 'block';
  tip.style.left = Math.min(mouse.x + 18, cw - 290) + 'px';
  tip.style.top = Math.min(mouse.y + 18, ch - 120) + 'px';
}

const WEAPON_RING = { shell: 'rgba(255,170,70,0.9)', missile: 'rgba(255,122,107,0.85)', nuke: 'rgba(255,211,107,0.9)' };
function drawMissiles(z) {
  // burnt ground where something landed, fading over time
  for (const sc of game.scorch) {
    const [sx, sy] = toScreen(sc.x, sc.y), r = Math.max(5, sc.R * z * 0.95);
    if (FX.scorch) {                               // a crater with soot streaks, each one turned its own way
      drawFx(FX.scorch, 0, sx, sy, r * 2.4, 0.5, hash2(Math.floor(sc.x * 7), Math.floor(sc.y * 7), 66) * 6.283, 0.9 * Math.min(1, (1 - sc.t) * 1.6));
      continue;
    }
    ctx.beginPath(); ctx.ellipse(sx, sy, r, r * 0.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(22,18,16,${0.42 * (1 - sc.t)})`; ctx.fill();
  }
  // a nuclear crater: blackened ground with a sickly green glow that pulses and fades over two minutes
  for (const f of game.fallout || []) {
    const [sx, sy] = toScreen(f.x, f.y), r = Math.max(10, f.R * (f.glow || 1) * z);
    if (sx < -r || sy < -r || sx > cw + r || sy > ch + r) continue;
    const a = (1 - f.t) * (0.75 + 0.25 * Math.sin(game.time * 2.2));
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    g.addColorStop(0, `rgba(20,16,12,${0.75 * (1 - f.t)})`); g.addColorStop(0.55, `rgba(40,50,24,${0.55 * (1 - f.t)})`);
    g.addColorStop(0.85, `rgba(140,230,80,${0.28 * a})`); g.addColorStop(1, 'rgba(140,230,80,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(sx, sy, r, r * 0.85, 0, 0, Math.PI * 2); ctx.fill();
  }
  // reload bars under every weapon that's reloading (yours and theirs)
  if (z >= CFG.cityZoom * 0.5) for (const b of game.buildings) {   // a damaged city (or one under attack): its hit points
    if (b.type !== 'settlement' || !(b.harm > 0.005 || underFire(b))) continue;
    const [sx, sy] = toScreen(...tileCenter(b.i)), w = Math.max(36, z * 2.4), f = cityHp(b), up = Math.max(18, z * 2.6) + 15;   // (just over its name tag)
    ctx.fillStyle = 'rgba(20,26,37,0.9)'; ctx.fillRect(sx - w / 2 - 1, sy - up - 1, w + 2, 7);
    ctx.fillStyle = '#5a2320'; ctx.fillRect(sx - w / 2, sy - up, w, 5);
    ctx.fillStyle = f > 0.5 ? '#7bd389' : f > 0.2 ? '#f2c14e' : '#ff7a6b'; ctx.fillRect(sx - w / 2, sy - up, w * f, 5);
    {                                              // and the number beside it
      ctx.font = '600 10px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(20,26,37,0.9)'; ctx.strokeText(hpPct(b), sx + w / 2 + 4, sy - up + 2.5);
      ctx.fillStyle = '#e8edf5'; ctx.fillText(hpPct(b), sx + w / 2 + 4, sy - up + 2.5);
    }
  }
  if (z >= CFG.cityZoom) for (const b of game.buildings) {      // how much more a damaged building can take
    if (!b.dmg || b.type === 'settlement') continue;
    const [sx, sy] = toScreen(...tileCenter(b.i)), w = Math.max(22, z * 1.6), f = clamp(1 - b.dmg / hpOf(b), 0, 1), up = b.type === 'settlement' ? z * 1.7 : z * 0.95;
    ctx.fillStyle = 'rgba(20,26,37,0.9)'; ctx.fillRect(sx - w / 2 - 1, sy - up - 1, w + 2, 6);
    ctx.fillStyle = '#7a2a25'; ctx.fillRect(sx - w / 2, sy - up, w, 4);
    ctx.fillStyle = f > 0.5 ? '#7bd389' : '#f2c14e'; ctx.fillRect(sx - w / 2, sy - up, w * f, 4);
  }
  if (z >= CFG.cityZoom) for (const b of game.buildings) {
    if (!(CFG.buildings[b.type].weapon || CFG.buildings[b.type].defense) || (b.ready || 0) <= game.time || !b.rd) continue;
    const [sx, sy] = toScreen(...tileCenter(b.i)), w = Math.max(20, z * 1.5), f = clamp(1 - (b.ready - game.time) / b.rd, 0, 1);
    ctx.fillStyle = 'rgba(20,26,37,0.9)'; ctx.fillRect(sx - w / 2 - 1, sy + z * 0.75 - 1, w + 2, 6);
    ctx.fillStyle = owner[b.i] ? '#7bd389' : '#ff7a6b'; ctx.fillRect(sx - w / 2, sy + z * 0.75, w * f, 4);
  }
  // how far up the screen something `s` of the way up an arc `H` tiles high is drawn (never flatter than 26 px)
  const liftPx = (s, H) => s * Math.max(26, H * z);
  const lifted = (x, y, air) => { const [sx, sy] = toScreen(x, y); return [sx, sy - (air ? liftPx(air.s, air.H) : 0)]; };
  for (const b of game.buildings) {                // a turret that's firing: flickering tracers and a muzzle flash
    if (b.type !== 'turret' || !b.aim || game.time - (b.fire || -9) > 0.12) continue;
    let [ax, ay] = toScreen(...tileCenter(b.i)), flash = Math.max(3, z * 0.35);
    const [bx, by] = toScreen(b.aim[0], b.aim[1]);
    if (z >= CFG.detailZoom && b.topA != null) {   // close up, the fire comes out of the barrels' ends, a smaller flash
      const a = b.topA + cam.rot;
      ax += Math.cos(a) * z * 0.52; ay += Math.sin(a) * z * 0.52; flash = Math.max(3, z * (0.12 + Math.random() * 0.1));
    }
    for (let j = 0; j < 3; j++) {
      const jx = (Math.random() - 0.5) * z * 1.6, jy = (Math.random() - 0.5) * z * 1.6, f0 = Math.random() * 0.6, f1 = f0 + 0.25;
      ctx.beginPath(); ctx.moveTo(lerp(ax, bx + jx, f0), lerp(ay, by + jy, f0)); ctx.lineTo(lerp(ax, bx + jx, f1), lerp(ay, by + jy, f1));
      ctx.strokeStyle = 'rgba(255,236,150,0.95)'; ctx.lineWidth = 1.6; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(ax, ay, flash, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,220,120,0.9)'; ctx.fill();
  }
  for (const tr of game.tracers) {                 // an interceptor's streak up to where it met the shot
    const [ax, ay] = toScreen(tr.x0, tr.y0), [bx, by] = lifted(tr.x1, tr.y1, tr.air, z);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
    ctx.strokeStyle = `rgba(190,245,255,${0.9 * (1 - tr.t)})`; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${1 - tr.t})`; ctx.lineWidth = 1; ctx.stroke();
  }
  if (game.aiming) {
    // their air defense: shots aimed inside this area get knocked down (one shape for all of them)
    const ring = (b, R) => { const [sx, sy] = toScreen(...tileCenter(b.i)); return [sx, sy, R * z]; };
    if (game.aimKind !== 'nuke') unionRings(game.buildings.filter(b => b.type === 'airdef' && aiOf[b.i]).map(b => ring(b, CFG.airDefense.range)),
      { color: 'rgba(120,200,255,0.85)', dash: [3, 5], width: 2, fill: 'rgba(120,200,255,0.07)' });
    // your reach: every silo's range merged into one outline, one per weapon kind
    const byKind = {};
    for (const b of silosOf()) { const kind = CFG.buildings[b.type].weapon; (byKind[kind] = byKind[kind] || []).push(ring(b, CFG.weapons[kind].range)); }
    for (const kind in byKind) unionRings(byKind[kind], { color: WEAPON_RING[kind], dash: kind === 'shell' ? [4, 5] : [8, 6], width: 2, fill: 'rgba(255,122,107,0.05)' });
    if (centreAim() && aimKindNow() === 'nuke') { const s = launchState(), [x, y] = aimScreen(); drawHazardTarget(x, y, z, s.ok); }
    else if (centreAim()) {                        // a crosshair fixed in the middle of the screen, turning slowly
      const s = launchState(), [x, y] = aimScreen(), r = Math.max(14, (CFG.weapons.missile.radius + 0.5) * z), col = s.ok ? '#ff4b3a' : 'rgba(210,210,210,0.8)', rot = performance.now() / 1600;
      ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 3; for (let j = 0; j < 4; j++) { const a = rot + j * Math.PI / 2; ctx.beginPath(); ctx.arc(x, y, r + 7, a, a + 0.7); ctx.stroke(); }
      ctx.lineWidth = 2; ctx.beginPath();
      ctx.moveTo(x - r - 16, y); ctx.lineTo(x - 6, y); ctx.moveTo(x + 6, y); ctx.lineTo(x + r + 16, y);
      ctx.moveTo(x, y - r - 16); ctx.lineTo(x, y - 6); ctx.moveTo(x, y + 6); ctx.lineTo(x, y + r + 16); ctx.stroke();
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.fill();
    }
    const t = mouse.in && !centreAim() ? hoverTile() : null;
    if (t) {
      const { inR, ready } = pickWeapon(t.x, t.y, game.aimKind || 'missile'), o = ready || inR[0];
      const [sx, sy] = toScreen(t.x + 0.5, t.y + 0.5), r = Math.max(8, ((o ? o.Wp.radius : 1.5) + 0.5) * z);
      if (game.aimKind === 'nuke') drawHazardTarget(sx, sy, z, !!ready);
      else {
        ctx.lineWidth = 2; ctx.strokeStyle = ready ? '#ff7a6b' : 'rgba(255,122,107,0.45)';
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(sx - r - 6, sy); ctx.lineTo(sx + r + 6, sy); ctx.moveTo(sx, sy - r - 6); ctx.lineTo(sx, sy + r + 6); ctx.stroke();
      }
    }
  }
  drawMyTargets(z);                                // the spots you fired missiles at, until they land
  // smoke: the trails shots leave in the air (they stay where they were left), launch billows, smoke over craters
  const ks = clamp(z / 9, 0.75, 2.4);
  drawRocketTrails(z, liftPx, ks);                 // missiles' and nukes' lingering smoke trails
  for (const p of game.smoke || []) {
    const age = p.t, [sx, sy0] = toScreen(p.x, p.y);
    const sy = sy0 - liftPx(p.s, p.H) - age * p.life * p.rise * ks;
    const r = (p.big ? 2.2 : 1.7) * p.size * ks * (1 + age * (p.big ? 2.6 : 2));
    if (sx < -r || sy < -r || sx > cw + r || sy > ch + r) continue;
    let c = p.dark ? [72, 67, 64] : p.big ? [230, 230, 228] : [170, 170, 168];
    const heat = p.hot && age < 0.2 ? (1 - age / 0.2) * p.hot : 0;       // fresh exhaust still glows
    if (heat) c = [lerp(c[0], 255, heat), lerp(c[1], 185, heat), lerp(c[2], 90, heat)];
    const a = (p.dark ? 0.6 : p.big ? 0.5 : 0.5) * Math.pow(1 - age, 1.3) * Math.min(1, age * 12 + 0.4);
    ctx.beginPath(); ctx.arc(sx + Math.sin(p.seed + age * 4) * ks * age * 3, sy, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`; ctx.fill();
  }
  for (const m of game.missiles) {
    const Wp = CFG.weapons[m.w], big = isRocketShot(m.w), nuke = m.w === 'nuke';
    const mt = Math.min(1, m.t + lead / m.dur);       // its flight carried on past the last sim step, so it glides
    const at = e => { const f = flight(m, e), [sx, sy] = toScreen(f.x, f.y); return [sx, sy - liftPx(f.s, f.H), sx, sy, f.s]; };
    const [hx, hy, gx, gy, s] = at(mt), [px, py] = at(Math.max(0, mt - 0.01)), [qx, qy] = at(Math.min(1, mt + 0.01));
    const ang = Math.atan2(qy - py, qx - px);
    const k = clamp(z / 9, 0.75, 2.4) * (nuke ? 1.6 : big ? 1 : 0.8) * (1 + 0.4 * s);   // it looms larger high up, nearer the eye
    // where it will land: a ring that fills in as it comes down, flashing in the last moments
    const [tx, ty] = toScreen(m.x1, m.y1), rr = Math.max(7, Wp.radius * z), foe = m.ai >= 0;
    const blink = mt > 0.8 && Math.floor(game.time * 8) % 2 === 0;
    if (nuke) drawNukeWarning(m, mt, tx, ty, z);   // a nuke: hazard ring, quickening pulse, countdown
    else if (m.w === 'missile' && !foe && shotPlayer(m) === ME) {}   // yours: drawMyTargets marks it
    else {
      ctx.lineWidth = blink ? 2.5 : 1.5; ctx.strokeStyle = foe ? 'rgba(255,90,70,0.95)' : 'rgba(255,122,107,0.7)';
      ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(tx, ty, rr, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(tx, ty, rr * mt, 0, Math.PI * 2); ctx.fillStyle = `rgba(255,90,70,${0.08 + 0.17 * mt})`; ctx.fill();
    }
    // a missile or a nuke: a glowing comet, the rocket itself only when zoomed in close (see drawRocket)
    if (big) { drawRocket(m, mt, hx, hy, gx, gy, s, ang, z); continue; }
    // its shadow on the ground under it: small and faint while it's high up
    ctx.beginPath(); ctx.ellipse(gx, gy, 5 * k * (1 - 0.5 * s), 2.5 * k * (1 - 0.5 * s), 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(0,0,0,${0.32 * (1 - 0.55 * s)})`; ctx.fill();
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(ang); ctx.scale(k, k);
    {                                                // a finned mortar bomb, nose first
      ctx.fillStyle = '#3a4048';
      ctx.beginPath(); ctx.moveTo(-3, -1); ctx.lineTo(-6.5, -2.8); ctx.lineTo(-6.5, 2.8); ctx.lineTo(-3, 1); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0.6, 0, 4, 2.6, 0, 0, Math.PI * 2); ctx.fillStyle = '#2b3038'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(1.4, -0.9, 1.8, 0.8, 0, 0, Math.PI * 2); ctx.fillStyle = '#8d969e'; ctx.fill();
    }
    ctx.restore();
  }
  // a nuclear blast: a fireball many tiles across, white hot, then orange, swelling as it cools
  for (const b of game.blasts) {
    if (!b.nuke) continue;
    const [sx, sy] = toScreen(b.x, b.y), secs = b.t * b.life, R = b.R * z;
    const fr = R * (0.35 + 0.75 * Math.min(1, secs / 1.2)), fa = Math.max(0, 1 - secs / 3.2);
    const g = ctx.createRadialGradient(sx, sy - fr * 0.2, 0, sx, sy, fr);
    g.addColorStop(0, `rgba(255,255,235,${fa})`); g.addColorStop(0.35, `rgba(255,214,110,${0.95 * fa})`);
    g.addColorStop(0.75, `rgba(255,110,40,${0.7 * fa})`); g.addColorStop(1, 'rgba(160,40,20,0)');
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(sx, sy, fr, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    const te = Math.min(1, secs / 2.4), rw = R * (0.3 + 2.4 * (1 - (1 - te) ** 3));   // the shockwave, far past the blast
    if (te < 1) { ctx.beginPath(); ctx.ellipse(sx, sy, rw, rw * 0.8, 0, 0, Math.PI * 2); ctx.strokeStyle = `rgba(255,250,235,${0.8 * (1 - te)})`; ctx.lineWidth = 8 * (1 - te) + 1; ctx.stroke(); }
  }
  // explosions: a flash, a fireball, a shockwave ring, sparks, then smoke that hangs and rises
  for (const b of game.blasts) {
    const [sx, sy] = lifted(b.x, b.y, b.air, z), r0 = Math.max(b.big ? 16 : 9, (b.R + 1) * z);
    const fx = FX[b.air ? 'blastA' : b.big ? 'blastM' : 'blastS'];
    if (fx) {                                      // the pixel strip: flash, fireball, smoke, one frame per slice of its life
      const secs = b.t * b.life;
      if (!b.air) {
        if (secs < 0.5) {                          // the ground lit up round it
          const gl = r0 * (b.big ? 3.2 : 2.2), g = ctx.createRadialGradient(sx, sy, 0, sx, sy, gl);
          g.addColorStop(0, `rgba(255,200,110,${0.55 * (1 - secs / 0.5) ** 2})`); g.addColorStop(1, 'rgba(255,140,60,0)');
          ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(sx, sy, gl, 0, Math.PI * 2); ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
        }
        const te = Math.min(1, secs / (b.big ? 0.7 : 0.45));
        if (te < 1) {                              // a shockwave racing out over the ground
          const rw = r0 * (0.4 + (b.big ? 2.8 : 1.8) * (1 - (1 - te) ** 3));
          ctx.beginPath(); ctx.ellipse(sx, sy, rw, rw * 0.8, 0, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(255,245,225,${0.75 * (1 - te)})`; ctx.lineWidth = (b.big ? 5 : 3) * (1 - te) + 0.5; ctx.stroke();
        }
      }
      drawFx(fx, Math.min(fx.frames - 1, Math.floor(b.t * fx.frames)), sx, sy, r0 * (b.air ? 1.9 : 2.5), 0.56);
      if (b.debris) {                              // dirt, stones and embers thrown up and falling back
        const px = Math.max(2, Math.round(z * 0.14)) * (b.big ? 1.4 : 1);
        for (let j = 0; j < (b.big ? 18 : 9); j++) {
          const T = 0.45 + hash2(b.seed, j, 81) * 0.5;            // how long this bit is in the air
          if (secs > T) continue;
          const e = secs / T, a = hash2(b.seed, j, 82) * Math.PI * 2, d = r0 * (b.big ? 1.6 : 1.1) * (0.4 + hash2(b.seed, j, 83)) * e;
          const up = r0 * (b.big ? 1.5 : 1) * (0.5 + hash2(b.seed, j, 84)) * 4 * e * (1 - e);
          const ember = hash2(b.seed, j, 85) < 0.35;
          ctx.fillStyle = ember ? `rgba(255,${170 + j * 5},70,${1 - e * 0.6})` : j % 2 ? '#4a3a2c' : '#6b6359';
          ctx.fillRect(sx + Math.cos(a) * d - px / 2, sy + Math.sin(a) * d * 0.7 - up - px / 2, px, px);
        }
      }
      continue;
    }
    const tf = Math.min(1, b.t * 2.2), ease = 1 - (1 - tf) * (1 - tf);     // the fire is over in under half the blast's life
    for (let j = 0; j < (b.big ? 7 : 4); j++) {                           // smoke
      const a = hash2(b.seed, j, 61) * Math.PI * 2, d = hash2(b.seed, j, 62) * r0 * 0.6;
      const qx = sx + Math.cos(a) * d * (0.5 + b.t), qy = sy + Math.sin(a) * d * 0.6 - b.t * r0 * (0.5 + hash2(b.seed, j, 63) * 0.5);
      ctx.beginPath(); ctx.arc(qx, qy, r0 * (0.22 + b.t * 0.35), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${60 + j * 9},${58 + j * 9},${58 + j * 9},${0.5 * Math.pow(1 - b.t, 1.4)})`; ctx.fill();
    }
    if (tf < 1) {
      const fr = r0 * (0.35 + 0.75 * ease), g = ctx.createRadialGradient(sx, sy, 0, sx, sy, fr);
      g.addColorStop(0, `rgba(255,250,220,${1 - tf})`);
      g.addColorStop(0.35, `rgba(255,170,50,${0.9 * (1 - tf)})`);
      g.addColorStop(0.75, `rgba(215,70,25,${0.6 * (1 - tf)})`);
      g.addColorStop(1, 'rgba(90,20,10,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, fr, 0, Math.PI * 2); ctx.fill();
      ctx.lineCap = 'round';
      for (let j = 0; j < (b.big ? 14 : 7); j++) {                         // sparks flying outward
        const a = hash2(b.seed, j, 64) * Math.PI * 2, v = 0.7 + hash2(b.seed, j, 65) * 0.9;
        const d0 = r0 * ease * v * 0.9, d1 = r0 * ease * v * 1.25;
        ctx.beginPath(); ctx.moveTo(sx + Math.cos(a) * d0, sy + Math.sin(a) * d0 * 0.8); ctx.lineTo(sx + Math.cos(a) * d1, sy + Math.sin(a) * d1 * 0.8);
        ctx.strokeStyle = `rgba(255,${200 + j * 3},120,${1 - tf})`; ctx.lineWidth = b.big ? 2.2 : 1.5; ctx.stroke();
      }
      ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.ellipse(sx, sy, r0 * (0.3 + 1.5 * ease), r0 * (0.3 + 1.5 * ease) * 0.8, 0, 0, Math.PI * 2);   // shockwave
      ctx.strokeStyle = `rgba(255,255,255,${0.75 * (1 - tf)})`; ctx.lineWidth = (b.big ? 5 : 3) * (1 - tf) + 0.5; ctx.stroke();
    }
    if (b.t < 0.07) { ctx.beginPath(); ctx.arc(sx, sy, r0 * 1.3, 0, Math.PI * 2); ctx.fillStyle = `rgba(255,255,255,${0.85 * (1 - b.t / 0.07)})`; ctx.fill(); }
  }
  for (const f of game.fallout || []) drawMushroom(f, z);   // the mushroom cloud over a fresh nuclear crater
  // while a nuclear bomb is in the air, the edges of the screen pulse red
  const up = game.missiles.find(m => m.w === 'nuke' && !m.done);
  if (up) {
    const mt = Math.min(1, up.t + lead / up.dur), pu = 0.5 + 0.5 * Math.sin(nukePhase(up, mt) * Math.PI * 2);
    const g = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.45, cw / 2, ch / 2, Math.max(cw, ch) * 0.75);
    g.addColorStop(0, 'rgba(200,20,10,0)'); g.addColorStop(1, `rgba(200,20,10,${0.08 + 0.14 * pu * mt})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
  }
  // a nuclear blast lights up the whole screen white for a moment
  if (game.flash > 0) { ctx.fillStyle = `rgba(255,252,240,${0.85 * game.flash ** 2})`; ctx.fillRect(0, 0, cw, ch); }
  drawNovas(z);
}
// A fusion blast's flash, drawing only: unlike a nuke's warm white, a blue-white star bursts out of it, long spikes
// across the screen and a sharp ring racing outward; the whole screen washes pale blue for under half a second, then it
// all fades into the fireball under it. (A device set to reduce motion gets the burst without the full-screen wash.)
const novas = [];
const calmScreen = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
function drawNovas(z) {
  const now = performance.now();
  for (let i = novas.length - 1; i >= 0; i--) if (now - novas[i].at > 1800) novas.splice(i, 1);
  for (const n of novas) {
    const a = (now - n.at) / 1000, [sx, sy] = toScreen(n.x, n.y), R = n.R * z, big = Math.max(cw, ch);
    const I = a < 0.1 ? a / 0.1 : a < 0.45 ? 1 : Math.max(0, 1 - (a - 0.45) / 1.0);   // swells, holds, fades
    // the screen washed pale blue: brief, never fully white, brightest round the star (drawn first: the star shows on it)
    const wash = calmScreen ? 0 : a < 0.06 ? 0.62 * a / 0.06 : a < 0.4 ? 0.62 : Math.max(0, 0.62 * (1 - (a - 0.4) / 0.3));
    if (wash > 0) {
      const wg = ctx.createRadialGradient(sx, sy, 0, sx, sy, big * 1.2);
      wg.addColorStop(0, `rgba(235,244,255,${Math.min(0.9, wash * 1.3)})`); wg.addColorStop(1, `rgba(150,185,255,${wash * 0.75})`);
      ctx.fillStyle = wg; ctx.fillRect(0, 0, cw, ch);
    }
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const gr = Math.max(R * 2.4, 90) * (0.8 + 0.4 * Math.min(1, a / 0.45));            // the star's glow
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, gr);
    g.addColorStop(0, `rgba(255,255,255,${I})`); g.addColorStop(0.18, `rgba(215,235,255,${0.95 * I})`);
    g.addColorStop(0.5, `rgba(120,170,255,${0.45 * I})`); g.addColorStop(1, 'rgba(60,90,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, gr, 0, Math.PI * 2); ctx.fill();
    // star spikes: four long, four short, turning a little
    const rot = 0.25 + a * 0.15;
    for (let k = 0; k < 8; k++) {
      const len = (k % 2 ? 0.35 : 0.75) * big * (0.6 + 0.4 * I) * I, w = (k % 2 ? 3 : 6) * (0.4 + I);
      if (len < 2) continue;
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(rot + k * Math.PI / 4);
      const sg = ctx.createLinearGradient(0, 0, len, 0);
      sg.addColorStop(0, `rgba(255,255,255,${0.95 * I})`); sg.addColorStop(0.3, `rgba(190,220,255,${0.6 * I})`); sg.addColorStop(1, 'rgba(120,160,255,0)');
      ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(0, -w); ctx.lineTo(len, 0); ctx.lineTo(0, w); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    const te = Math.min(1, a / 1.3);                 // the sharp ring, racing out well past the blast
    if (te < 1) {
      const rr = R * (0.3 + 3.2 * (1 - (1 - te) ** 3));
      ctx.beginPath(); ctx.arc(sx, sy, rr, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(200,230,255,${0.9 * (1 - te)})`; ctx.lineWidth = 2 + 4 * (1 - te); ctx.stroke();
    }
  }
}

// ---------- missiles and nuclear bombs: drawing only ----------
// Nothing here touches the shared world (game): trails live in ROCKET_TRAILS on this screen alone and use this
// screen's own random numbers (never simRand), so shared worlds stay in step.
const ROCKET_TRAILS = new Map();                   // missile -> { pts: [{x, y, s, H, born, life, c}], last, seen }
let trailFrame = 0;
// The smoke a missile or nuke leaves: a thick trail that drifts with the wind, curls, rises and fades over
// 8 seconds (15 for a nuke). Sampled from flight() as the shot is drawn, so it follows the shot exactly.
function drawRocketTrails(z, liftPx, ks) {
  const now = game.time, frame = ++trailFrame;
  for (const m of game.missiles) {
    if (!isRocketShot(m.w)) continue;
    const mt = Math.min(1, m.t + lead / m.dur);
    let tr = ROCKET_TRAILS.get(m);
    if (!tr) { tr = { pts: [], last: Math.max(0, mt - 0.02), nuke: m.w === 'nuke' }; ROCKET_TRAILS.set(m, tr); }
    tr.seen = frame;
    const e = 0.05 / m.dur;
    for (let n = 0; tr.last + e <= mt && n < 60; n++) {
      tr.last += e;
      const f = flight(m, tr.last);
      tr.pts.push({ x: f.x, y: f.y, s: f.s, H: f.H, born: now - (mt - tr.last) * m.dur, life: tr.nuke ? 15 : 8, c: Math.random() * 6.283 });
    }
  }
  ctx.lineCap = 'round';
  for (const [m, tr] of ROCKET_TRAILS) {
    while (tr.pts.length && now - tr.pts[0].born > tr.pts[0].life) tr.pts.shift();
    if (!tr.pts.length && tr.seen !== frame) { ROCKET_TRAILS.delete(m); continue; }
    const pts = tr.pts, n = pts.length, pos = new Array(n);
    if (n < 2) continue;
    let onScreen = false;
    for (let i = 0; i < n; i++) {
      const p = pts[i], age = Math.max(0, now - p.born);
      const x = p.x + 0.45 * age + Math.sin(p.c + age * 0.9) * 0.12 * age, y = p.y - 0.12 * age + Math.cos(p.c * 1.3 + age * 0.7) * 0.08 * age;
      const [sx, sy] = toScreen(x, y);
      pos[i] = [sx, sy - liftPx(p.s, p.H) - age * 1.6 * ks];
      if (!onScreen && pos[i][0] > -60 && pos[i][1] > -60 && pos[i][0] < cw + 60 && pos[i][1] < ch + 60) onScreen = true;
    }
    if (!onScreen) continue;
    for (const pass of [0, 1]) for (let i = 1; i < n; i++) {   // a dark underside, then the smoke itself
      const p = pts[i], age = Math.max(0, now - p.born), a = Math.pow(Math.max(0, 1 - age / p.life), 1.4) * Math.min(1, age * 4 + 0.3);
      const wd = ((tr.nuke ? 3.4 : 1.8) + age * (tr.nuke ? 2.6 : 1.5)) * ks, dy = pass ? 0 : wd * 0.28, hot = age < 0.25 ? 1 - age / 0.25 : 0;
      ctx.beginPath(); ctx.moveTo(pos[i - 1][0], pos[i - 1][1] + dy); ctx.lineTo(pos[i][0], pos[i][1] + dy);
      ctx.strokeStyle = !pass ? `rgba(60,58,56,${0.25 * a})`
        : tr.nuke ? `rgba(${lerp(200, 255, hot) | 0},${lerp(196, 190, hot) | 0},${lerp(188, 110, hot) | 0},${0.55 * a})`
        : `rgba(${lerp(236, 255, hot) | 0},${lerp(234, 200, hot) | 0},${lerp(228, 120, hot) | 0},${0.5 * a})`;
      ctx.lineWidth = pass ? wd : wd * 1.15; ctx.stroke();
    }
  }
  ctx.lineCap = 'butt';
}
// A missile or nuke in flight. Zoomed out it's a glowing comet: a bright head with a flickering tongue of fire,
// lighting the ground under it as it comes down, the same size on screen at any zoom. Zoomed in close
// (past ROCKET_SKIN_ZOOM) the glow fades into the rocket itself.
const ROCKET_SKIN_ZOOM = [8, 12];                  // the comet starts fading at the first zoom; all rocket by the second
function drawRocket(m, mt, hx, hy, gx, gy, s, ang, z) {
  const nuke = m.w === 'nuke', skinA = clamp((z - ROCKET_SKIN_ZOOM[0]) / (ROCKET_SKIN_ZOOM[1] - ROCKET_SKIN_ZOOM[0]), 0, 1);
  const blink = nuke && Math.floor(game.time * 2.5) % 2 === 0, fl = mt < 0.25 ? 1.3 : 0.9;
  if (skinA < 1) {
    const gr = (nuke ? 30 : 18) * clamp(0.7 + z * 0.06, 0.7, 1.5), ga = 0.35 * (1 - s) * (1 - skinA);
    const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr); g.addColorStop(0, `rgba(255,150,60,${ga})`); g.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(gx, gy, gr, 0, Math.PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1 - skinA; drawComet(hx, hy, ang, nuke, blink, clamp(0.75 + z * 0.08, 0.75, 1.7)); ctx.globalAlpha = 1;
  }
  if (skinA > 0) {
    ctx.beginPath(); ctx.ellipse(gx, gy, 6 * (1 - 0.5 * s) * (nuke ? 1.6 : 1), 3 * (1 - 0.5 * s) * (nuke ? 1.6 : 1), 0, 0, Math.PI * 2);   // its shadow
    ctx.fillStyle = `rgba(0,0,0,${0.3 * (1 - 0.55 * s) * skinA})`; ctx.fill();
    const k = clamp(z / 9, 0.8, 2.6) * (nuke ? 1.35 : 1) * (1 + 0.4 * s);
    ctx.save(); ctx.globalAlpha = skinA; ctx.translate(hx, hy); ctx.rotate(ang); ctx.scale(k, k);
    if (nuke) skinNuke(fl, blink); else skinMissile(m.ai >= 0 ? game.nations[m.ai].hex : '#2f7de1', fl);
    ctx.restore();
  }
}
function drawComet(x, y, ang, nuke, blink, sc) {
  const L = (nuke ? 34 : 22) * sc * (0.85 + Math.random() * 0.3), w = (nuke ? 5 : 3.2) * sc, hr = (nuke ? 16 : 10) * sc;
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.globalCompositeOperation = 'lighter';
  const h = ctx.createRadialGradient(0, 0, 0, 0, 0, hr);
  h.addColorStop(0, nuke && blink ? 'rgba(255,90,60,0.8)' : 'rgba(255,200,120,0.75)'); h.addColorStop(0.4, nuke ? 'rgba(255,90,40,0.3)' : 'rgba(255,130,50,0.3)'); h.addColorStop(1, 'rgba(255,80,20,0)');
  ctx.fillStyle = h; ctx.beginPath(); ctx.arc(0, 0, hr, 0, Math.PI * 2); ctx.fill();
  const f = ctx.createLinearGradient(0, 0, -L, 0);
  f.addColorStop(0, 'rgba(255,245,210,1)'); f.addColorStop(0.25, 'rgba(255,190,90,0.9)'); f.addColorStop(0.6, 'rgba(255,100,40,0.5)'); f.addColorStop(1, 'rgba(200,40,20,0)');
  ctx.fillStyle = f; ctx.beginPath(); ctx.moveTo(w * 0.6, 0); ctx.quadraticCurveTo(0, -w, -L * 0.35, -w * 0.7); ctx.quadraticCurveTo(-L * 0.75, -w * 0.3, -L, 0);
  ctx.quadraticCurveTo(-L * 0.75, w * 0.3, -L * 0.35, w * 0.7); ctx.quadraticCurveTo(0, w, w * 0.6, 0); ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, w * 0.55, 0, Math.PI * 2); ctx.fillStyle = '#fffdf0'; ctx.fill();
  ctx.restore();
}
function rocketFlame(x, r, len, hot) {             // a flickering flame out of the nozzle at x, pointing back
  const fl = len * (0.85 + Math.random() * 0.3);
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(x - 2, 0, 0, x - 2, 0, r * 3.2 * hot);
  g.addColorStop(0, `rgba(255,190,90,${0.55 * hot})`); g.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x - 2, 0, r * 3.2 * hot, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x, -r); ctx.quadraticCurveTo(x - fl * 0.5, -r * 1.1, x - fl, 0); ctx.quadraticCurveTo(x - fl * 0.5, r * 1.1, x, r); ctx.closePath(); ctx.fillStyle = 'rgba(255,140,50,0.9)'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(x, -r * 0.55); ctx.quadraticCurveTo(x - fl * 0.3, -r * 0.5, x - fl * 0.6, 0); ctx.quadraticCurveTo(x - fl * 0.3, r * 0.5, x, r * 0.55); ctx.closePath(); ctx.fillStyle = '#fff6cf'; ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
}
function skinMissile(col, fl) {                    // white body, fins, a band in its owner's colour, red nose; nose along +x
  rocketFlame(-10, 2.2, 14 * fl, Math.min(1.4, fl));
  ctx.fillStyle = '#353c44';
  ctx.beginPath(); ctx.moveTo(-10, -2.5); ctx.lineTo(-12.5, -6.6); ctx.lineTo(-6.5, -2.5); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-10, 2.5); ctx.lineTo(-12.5, 6.6); ctx.lineTo(-6.5, 2.5); ctx.closePath(); ctx.fill();
  const g = ctx.createLinearGradient(0, -2.6, 0, 2.6); g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, '#d4d9de'); g.addColorStop(1, '#7d868f');
  ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(-10.5, -2.6, 17, 5.2, 1.2); ctx.fill();
  ctx.fillStyle = col; ctx.fillRect(-5, -2.6, 2.6, 5.2);
  ctx.fillStyle = '#353c44';
  ctx.beginPath(); ctx.moveTo(1, -2.6); ctx.lineTo(2.6, -4.2); ctx.lineTo(4.4, -2.6); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(1, 2.6); ctx.lineTo(2.6, 4.2); ctx.lineTo(4.4, 2.6); ctx.closePath(); ctx.fill();
  const n = ctx.createLinearGradient(0, -2.6, 0, 2.6); n.addColorStop(0, '#ff7a6b'); n.addColorStop(1, '#9e2a2f');
  ctx.fillStyle = n; ctx.beginPath(); ctx.moveTo(6.5, -2.6); ctx.quadraticCurveTo(12.5, -2, 14, 0); ctx.quadraticCurveTo(12.5, 2, 6.5, 2.6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillRect(-9, -2.1, 15, 0.7);
}
function skinNuke(fl, blink) {                     // olive body, a yellow-and-black hazard band, a trefoil, big fins, a red beacon
  rocketFlame(-15, 3.4, 20 * fl, Math.min(1.5, fl));
  ctx.fillStyle = '#2b3025';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(-15, 3.6 * s); ctx.lineTo(-18.5, 9.5 * s); ctx.lineTo(-8, 3.6 * s); ctx.closePath(); ctx.fill(); }
  const g = ctx.createLinearGradient(0, -4, 0, 4); g.addColorStop(0, '#9aa384'); g.addColorStop(0.45, '#5f6a4a'); g.addColorStop(1, '#2f3626');
  ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(-15.5, -4, 25, 8, 2); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.rect(-8, -4, 6, 8); ctx.clip();
  ctx.fillStyle = '#f2c14e'; ctx.fillRect(-8, -4, 6, 8); ctx.fillStyle = '#16140f';
  for (let x = -12; x < 0; x += 2.6) { ctx.beginPath(); ctx.moveTo(x, 4); ctx.lineTo(x + 1.3, 4); ctx.lineTo(x + 5.3, -4); ctx.lineTo(x + 4, -4); ctx.closePath(); ctx.fill(); }
  ctx.restore();
  ctx.beginPath(); ctx.arc(3, 0, 2.3, 0, Math.PI * 2); ctx.fillStyle = '#f2c14e'; ctx.fill();
  ctx.fillStyle = '#16140f'; for (let j = 0; j < 3; j++) { ctx.beginPath(); ctx.moveTo(3, 0); ctx.arc(3, 0, 2, j * 2.094 - 0.5, j * 2.094 + 0.5); ctx.closePath(); ctx.fill(); }
  const n = ctx.createLinearGradient(0, -4, 0, 4); n.addColorStop(0, '#6d7377'); n.addColorStop(1, '#25292c');
  ctx.fillStyle = n; ctx.beginPath(); ctx.moveTo(9.5, -4); ctx.quadraticCurveTo(16, -3.4, 17, 0); ctx.quadraticCurveTo(16, 3.4, 9.5, 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c8322f'; ctx.beginPath(); ctx.arc(16.4, 0, 1.2, 0, Math.PI * 2); ctx.fill();
  if (blink) { ctx.globalCompositeOperation = 'lighter'; const b = ctx.createRadialGradient(2, -4.2, 0, 2, -4.2, 6); b.addColorStop(0, 'rgba(255,60,50,1)'); b.addColorStop(1, 'rgba(255,0,0,0)'); ctx.fillStyle = b; ctx.beginPath(); ctx.arc(2, -4.2, 6, 0, Math.PI * 2); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
  ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(-14, -3.3, 22, 0.9);
}
// how many beats a nuke's warning has pulsed by `mt` of its flight: slow at launch, quick at the end
const nukePhase = (m, mt) => m.dur * (0.8 * mt + 7 * mt ** 3 / 3);
// where a nuke will land: a turning hazard ring, a pulse that quickens, a ring closing in on each beat, a
// countdown, and in the last quarter of its flight the ground darkening under it
// Aiming a nuclear bomb: a black and yellow hazard ring at the blast's solid core (its radius), turning slowly, and a
// faint dashed ring out where its longest shrapnel arms can reach. Dimmed when it can't fire from here.
function drawHazardTarget(x, y, z, ok) {
  const R = CFG.weapons.nuke.radius, rr = Math.max(16, R * z), far = R * SHRAP.far * z, rot = performance.now() / 2400;
  const lw = Math.max(4, Math.min(8, rr * 0.09)), seg = 24;
  ctx.save(); ctx.globalAlpha = ok ? 1 : 0.5;
  ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.fillStyle = 'rgba(242,193,78,0.08)'; ctx.fill();
  if (far > rr + 6) { ctx.setLineDash([6, 8]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(242,193,78,0.45)'; ctx.beginPath(); ctx.arc(x, y, far, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
  ctx.lineWidth = lw + 2; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = lw;
  for (let j = 0; j < seg; j++) { ctx.beginPath(); ctx.arc(x, y, rr, rot + j / seg * Math.PI * 2, rot + (j + 1) / seg * Math.PI * 2); ctx.strokeStyle = j % 2 ? '#16140f' : '#f2c14e'; ctx.stroke(); }
  ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 2; ctx.beginPath();
  ctx.moveTo(x - 12, y); ctx.lineTo(x - 4, y); ctx.moveTo(x + 4, y); ctx.lineTo(x + 12, y);
  ctx.moveTo(x, y - 12); ctx.lineTo(x, y - 4); ctx.moveTo(x, y + 4); ctx.lineTo(x, y + 12); ctx.stroke();
  ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
function drawNukeWarning(m, mt, tx, ty, z) {
  const rr = Math.max(16, CFG.weapons.nuke.radius * z), ph = nukePhase(m, mt), pu = 0.5 + 0.5 * Math.sin(ph * Math.PI * 2);
  ctx.beginPath(); ctx.arc(tx, ty, rr, 0, Math.PI * 2); ctx.fillStyle = `rgba(255,60,40,${0.05 + 0.13 * pu * (0.4 + mt)})`; ctx.fill();
  if (mt > 0.75) {
    const d = (mt - 0.75) / 0.25, g = ctx.createRadialGradient(tx, ty, 0, tx, ty, rr);
    g.addColorStop(0, `rgba(0,0,0,${0.55 * d})`); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(tx, ty, rr, 0, Math.PI * 2); ctx.fill();
  }
  const fr = ph % 1;
  ctx.beginPath(); ctx.arc(tx, ty, rr * (1.7 - 0.7 * fr), 0, Math.PI * 2); ctx.strokeStyle = `rgba(255,80,60,${0.7 * fr})`; ctx.lineWidth = 2; ctx.stroke();
  const seg = 24, rot = game.time * 0.4, lw = Math.max(3, Math.min(7, rr * 0.08));
  for (let j = 0; j < seg; j++) { ctx.beginPath(); ctx.arc(tx, ty, rr, rot + j / seg * Math.PI * 2, rot + (j + 1) / seg * Math.PI * 2); ctx.strokeStyle = j % 2 ? '#16140f' : '#f2c14e'; ctx.lineWidth = lw; ctx.stroke(); }
  ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 2; ctx.beginPath();
  for (let j = 0; j < 4; j++) { const a = j * Math.PI / 2; ctx.moveTo(tx + Math.cos(a) * (rr + 4), ty + Math.sin(a) * (rr + 4)); ctx.lineTo(tx + Math.cos(a) * (rr + 14), ty + Math.sin(a) * (rr + 14)); }
  ctx.stroke();
  const txt = `IMPACT IN ${Math.max(0, (1 - mt) * m.dur).toFixed(1)} s`;
  ctx.font = '700 13px system-ui, sans-serif'; const tw = ctx.measureText(txt).width;
  ctx.fillStyle = 'rgba(20,10,8,0.85)'; ctx.beginPath(); ctx.roundRect(tx - tw / 2 - 8, ty - rr - 36, tw + 16, 22, 5); ctx.fill();
  ctx.fillStyle = pu > 0.5 ? '#ffd36b' : '#ff7a6b'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(txt, tx, ty - rr - 20); ctx.textAlign = 'start';
}
// The mushroom cloud over a nuclear crater, for its first ~20 seconds: a stem of smoke rising into a cap that rolls
// like a smoke ring, glowing orange-red inside at first and cooling to sooty grey-brown, a dust skirt rolling out
// along the ground, the wind slowly pushing it over, then the billows dropping out one by one, leaving a thin haze.
// Each billow is three flat circles (shadow, mid tone, lit top), drawn in passes into a small chunky-pixel layer so
// they melt into one mass of smoke; the fire is tinted onto that layer, which is laid over the map with one fade.
// Drawing only. Its age comes from the crater's (game.fallout); its shape from where it hit (hash2, not simRand).
const CLOUD_PAL = {
  soot: [[56, 48, 44], [98, 87, 79], [150, 138, 124]],
  dust: [[110, 96, 76], [150, 133, 107], [190, 175, 146]],
  hot:  [[160, 44, 22], [238, 112, 42], [255, 212, 128]],
};
const cloudLayer = document.createElement('canvas'), cloudQ = [];
const cloudRgb = (a, b, t, k) => `rgb(${(lerp(a[0], b[0], t) * k) | 0},${(lerp(a[1], b[1], t) * k) | 0},${(lerp(a[2], b[2], t) * k) | 0})`;
function billow(x, y, r, heat, k, pal) { cloudQ.push([x, y, r, Math.min(1, Math.max(0, heat)), k, pal]); }
function flushBillows(L) {
  const PASS = [[0, 0, 1, 0], [0.12, 0.16, 0.8, 0], [0.26, 0.34, 0.46, 0.07]];   // offset x, offset y, size, brighten
  for (let s = 0; s < 3; s++) {
    const [ox, oy, sz, br] = PASS[s];
    for (const [x, y, r, heat, k, pal] of cloudQ) {
      if (s === 2 && k < 0.85) continue;           // undersides get no lit top
      L.fillStyle = cloudRgb(CLOUD_PAL[pal][s], CLOUD_PAL.hot[s], heat, Math.min(1, k + br));
      L.beginPath(); L.arc(x - r * ox, y - r * oy, r * sz, 0, Math.PI * 2); L.fill();
    }
  }
  cloudQ.length = 0;
}
function drawMushroom(f, z) {
  const secs = f.t * 120 + lead;
  if (secs > 21) return;
  const [sx, sy] = toScreen(f.x, f.y), R = Math.max(14, f.R * z * 0.9);
  if (sx < -R * 5 || sx > cw + R * 5 || sy < -R || sy > ch + R * 5) return;
  const seed = (f.x * 31 + f.y * 17) | 0, fade = secs < 9 ? 1 : Math.max(0, 1 - (secs - 9) / 9), dis = 1 - fade;
  const gone = (i, j) => hash2(seed, i, j) < dis * 0.75;   // as it fades, billows drop out one by one
  const rise = 1 - Math.exp(-secs / 2.6), ht = R * (0.2 + 2.1 * rise) + secs * R * 0.03;
  const cr = R * (0.3 + 0.6 * (1 - Math.exp(-secs / 2))) + secs * R * 0.012;
  const hot = Math.max(0, 1 - secs / 8), wind = R * 0.05 * secs, dx = u => wind * u * u;   // the wind leans the top over
  const cx = sx + dx(1), cy = sy - ht, sw = R * 0.15 * (0.6 + rise);
  if (secs > 4) {                                  // the haze it leaves, behind it
    const a = Math.min(1, (secs - 4) / 6) * Math.max(0, 1 - Math.max(0, secs - 13) / 8) * 0.32, hr = cr * (1.4 + secs * 0.05);
    const g = ctx.createRadialGradient(cx, cy + cr * 0.4, 0, cx, cy + cr * 0.4, hr);
    g.addColorStop(0, `rgba(120,110,100,${a})`); g.addColorStop(1, 'rgba(120,110,100,0)');
    ctx.save(); ctx.fillStyle = g; ctx.translate(cx, cy + cr * 0.4); ctx.scale(1.5, 1); ctx.translate(-cx, -cy - cr * 0.4);
    ctx.beginPath(); ctx.arc(cx, cy + cr * 0.4, hr, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    const g2 = ctx.createLinearGradient(sx - sw * 4, 0, sx + sw * 4, 0);
    g2.addColorStop(0, 'rgba(110,100,92,0)'); g2.addColorStop(0.5, `rgba(110,100,92,${a * 0.7})`); g2.addColorStop(1, 'rgba(110,100,92,0)');
    ctx.fillStyle = g2; ctx.fillRect(sx - sw * 4 + dx(0.5), cy + cr * 0.3, sw * 8, ht - cr * 0.3);
  }
  // the layer: chunky pixels, a few screen pixels each
  const px = Math.max(2, Math.round(z * 0.3)), s = 1 / px, lw = Math.ceil(cw * s), lh = Math.ceil(ch * s);
  if (cloudLayer.width !== lw || cloudLayer.height !== lh) { cloudLayer.width = lw; cloudLayer.height = lh; }
  const L = cloudLayer.getContext('2d');
  L.setTransform(s, 0, 0, s, 0, 0); L.clearRect(0, 0, cw, ch);
  const skirt = [];                                // the dust skirt rolling out along the ground
  if (secs < 13) {
    const sr = R * (0.25 + 1.05 * (1 - Math.exp(-secs / 1.6))), n = 36, sa = Math.max(0, 1 - Math.max(0, secs - 6) / 7);
    for (let j = 0; j < n; j++) {
      const a = j / n * Math.PI * 2 + hash2(seed, j, 31) * 0.3, d = sr * (0.85 + 0.25 * hash2(seed, j, 32));
      skirt.push([sx + Math.cos(a) * d + dx(0.05), sy + Math.sin(a) * d * 0.42 - R * 0.04, R * (0.19 + 0.08 * hash2(seed, j, 33)) * (0.7 + secs * 0.07) * (0.4 + 0.6 * sa), Math.sin(a)]);
    }
    skirt.sort((p, q) => p[3] - q[3]);
    for (const k of skirt) if (k[3] < 0) billow(k[0], k[1], k[2], hot * 0.3, 0.9, 'dust');
    flushBillows(L);
  }
  const N = 18, top = ht - cr * 0.2;               // the stem: ragged puffs rising from the ground into the cap
  for (let i = 0; i < N; i++) {
    if (gone(i, 70)) continue;
    const u = ((i + secs * 1.2) % N) / N, grow = Math.min(1, u / 0.06 + 0.35);
    const wob = Math.sin(secs * 1.6 + i * 2.1 + u * 6) * sw * 0.7 + (hash2(seed, i, 41) - 0.5) * sw * 0.8;
    const x = sx + wob * (0.3 + u) + dx(u), y = sy - u * top;
    const r = sw * (1.25 - 0.45 * u + 0.6 * Math.pow(1 - u, 4)) * (0.85 + 0.45 * hash2(seed, i, 42)) * grow;
    const heat = hot * (1.3 - u * 0.8);
    billow(x, y, r, heat, (0.86 + 0.08 * u) * (0.9 + 0.16 * hash2(seed, i, 45)), 'soot');
    if (hash2(seed, i, 43) < 0.5) billow(x + (hash2(seed, i, 44) - 0.5) * sw * 2.2, y + sw * 0.3, r * 0.55, heat, 0.82, 'soot');
  }
  flushBillows(L);
  for (const k of skirt) if (k[3] >= 0) billow(k[0], k[1], k[2], hot * 0.3, 0.95, 'dust');
  flushBillows(L);
  // the cap: a fat smoke ring rolling up its outside and in over the top, boiling, with a crown of billows
  const puffs = [], A = 12, B = 4, tube = cr * 0.36, ringR = cr * 0.6;
  for (let a = 0; a < A; a++) for (let b = 0; b < B; b++) {
    if (gone(a * 7 + b, 71)) continue;
    const ang = a / A * Math.PI * 2 + secs * 0.12 + (b & 1) * 0.26, roll = b / B * Math.PI * 2 + secs * 0.85;
    const rad = (ringR + tube * Math.cos(roll)) * (1 + dis * 0.35), up = tube * Math.sin(roll) * 0.85;
    const boil = Math.sin(secs * 1.3 + a * 2.7 + b) * cr * 0.06;
    const r = (1 - dis * 0.35) * cr * (0.27 + 0.16 * hash2(seed, a * 7 + b, 51)), inner = 1 - Math.min(1, rad / (ringR + tube));
    puffs.push([cx + Math.cos(ang) * (rad + boil), cy - up + Math.sin(ang) * rad * 0.3, r, Math.sin(ang) * rad + up * 0.2,
      hot * (0.55 + inner * 1.2 - Math.sin(roll) * 0.25), (Math.sin(roll) < -0.2 ? 0.8 : 0.95) * (0.9 + 0.14 * hash2(seed, a * 7 + b, 54))]);
  }
  for (let j = 0; j < 7; j++) {
    if (gone(j, 72)) continue;
    const ang = j / 7 * Math.PI * 2 - secs * 0.08, d = cr * (0.25 + 0.1 * hash2(seed, j, 52));
    puffs.push([cx + Math.cos(ang) * d, cy - cr * 0.38 + Math.sin(ang) * d * 0.3 - Math.sin(secs + j) * cr * 0.04, cr * (0.3 + 0.08 * hash2(seed, j, 53)),
      Math.sin(ang) * d + cr * 0.05, hot * 0.5, 1]);
  }
  puffs.sort((p, q) => p[3] - q[3]);
  for (const p of puffs) billow(p[0], p[1], p[2], p[4], p[5], 'soot');
  flushBillows(L);
  // light from the fire below, and the glowing heart, painted only onto the smoke
  L.globalCompositeOperation = 'source-atop';
  if (hot > 0) {
    const g = L.createLinearGradient(0, cy + cr * 0.5, 0, cy - cr * 0.4);
    g.addColorStop(0, `rgba(255,120,40,${0.55 * hot})`); g.addColorStop(1, 'rgba(255,120,40,0)');
    L.fillStyle = g; L.fillRect(cx - cr * 2, cy - cr, cr * 4, cr * 1.6);
  }
  const k = Math.max(0, 1 - secs / 11);
  if (k > 0) {
    const g = L.createRadialGradient(cx, cy + cr * 0.05, 0, cx, cy + cr * 0.05, cr * 0.75);
    g.addColorStop(0, `rgba(255,${130 + 80 * k | 0},50,${0.85 * k})`); g.addColorStop(0.55, `rgba(200,60,25,${0.45 * k})`); g.addColorStop(1, 'rgba(120,30,20,0)');
    L.fillStyle = g; L.fillRect(cx - cr, cy - cr, cr * 2, cr * 2);
  }
  L.globalCompositeOperation = 'source-over';
  if (secs < 2.4) {                                // the shockwave: a fast pale ring along the ground
    const e = secs / 2.4, rr = f.R * z * (0.3 + 2.2 * (1 - (1 - e) * (1 - e)));
    ctx.beginPath(); ctx.ellipse(sx, sy, rr, rr * 0.55, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(235,240,245,${0.7 * (1 - e)})`; ctx.lineWidth = Math.max(2, R * 0.05) * (1 - e) + 1; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(sx, sy, rr * 0.93, rr * 0.93 * 0.55, 0, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(160,140,110,${0.35 * (1 - e)})`; ctx.lineWidth = Math.max(4, R * 0.12) * (1 - e); ctx.stroke();
  }
  ctx.save(); ctx.globalAlpha = Math.pow(fade, 0.6); ctx.imageSmoothingEnabled = false;
  ctx.drawImage(cloudLayer, 0, 0, lw, lh, 0, 0, lw * px, lh * px); ctx.restore();
}

// placing a cabin, camp or rig: every resource tile of yours on screen, grey where a collector already works it and
// glowing yellow where nothing does yet, with the reach of the ones you have. Shown without hovering (phones too).
function drawWorkedTiles(type, z) {
  const kinds = HARVESTS[type];
  if (!kinds || z < 4) return;
  for (const V of viewRanges()) drawWorkedRange(type, kinds, z, V);
}
function drawWorkedRange(type, kinds, z, { x0, y0, x1, y1 }) {
  const pulse = 0.55 + 0.35 * Math.sin(performance.now() / 260);
  ctx.lineWidth = Math.max(1.5, z / 10);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const t = y * W + x;
    if (owner[t] !== ME + 1 || depositOf[t] < 0 || !kinds.includes(deposits[depositOf[t]].type)) continue;
    const [sx, sy] = toScreen(x, y);
    if (isHarvested(t) && type !== 'rig') { ctx.fillStyle = 'rgba(40,46,56,0.35)'; ctx.fillRect(sx, sy, z, z); }
    else { ctx.strokeStyle = `rgba(255,214,90,${pulse})`; ctx.strokeRect(sx + 1, sy + 1, z - 2, z - 2); }
  }
  const mine = game.buildings.filter(b => owner[b.i] === ME + 1 && HARVESTS[b.type] && HARVESTS[b.type].some(k => kinds.includes(k)));
  if (mine.length) unionRings(mine.map(b => ringAt(b.i, CFG.collectorReach, z)), { color: 'rgba(255,255,255,0.45)', dash: [3, 6] });
}
// placing a star dock: the whole patch it needs, each tile green if it's clear ground of yours, red if not
function drawDockSpan(i, z) {
  const D = DOCK_SPAN, x = i % W, y = (i / W) | 0;
  for (let dy = -D.h; dy <= D.h; dy++) for (let dx = -D.w; dx <= D.w; dx++) {
    if (!inb(x + dx, y + dy)) continue;
    const t = idx(x + dx, y + dy), ok = owner[t] && owner[t] === owner[i] && !building[t];
    const [sx, sy] = toScreen(x + dx, y + dy);
    ctx.fillStyle = ok ? 'rgba(123,211,137,0.22)' : 'rgba(255,122,107,0.35)'; ctx.fillRect(sx, sy, z, z);
  }
  const [ax, ay] = toScreen(x - D.w, y - D.h);
  ctx.strokeStyle = 'rgba(255,179,71,0.9)'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
  ctx.strokeRect(ax, ay, (2 * D.w + 1) * z, (2 * D.h + 1) * z); ctx.setLineDash([]);
}
function drawBuildPreview(z) {
  if (game.tool) drawWorkedTiles(game.tool, z);
  if (!game.tool || !mouse.in) return;
  const t = hoverTile();
  if (!t) return;
  const type = game.tool;
  const box = (i, ok) => {
    const [sx, sy] = toScreen(i % W, (i / W) | 0);
    ctx.fillStyle = ok ? 'rgba(123,211,137,0.3)' : 'rgba(255,122,107,0.3)'; ctx.fillRect(sx, sy, z, z);
    ctx.strokeStyle = ok ? '#7bd389' : '#ff7a6b'; ctx.lineWidth = 2; ctx.strokeRect(sx, sy, z, z);
  };
  if (type === 'bridge') {                         // the start you picked, and the span to where you're aiming
    const st = game.bridgeStart;
    if (st == null) return box(t.i, !!owner[t.i]);
    const p = bridgePlan(st, t.i), C = p.s != null && owner[p.s] ? countryAt(p.s) : null;
    const ok = !p.why && C && !missingFor(p.cost, C);
    box(st, true);
    if (p.b >= 0 && p.b != null) { drawBridge(p.s, p.b, z, ok ? '#7bd389' : '#ff7a6b'); box(p.b, ok); }
    else if (p.tiles && p.tiles.length) drawBridge(p.s, p.tiles[p.tiles.length - 1], z, '#ff7a6b');
    return;
  }
  const plan = planFor(t.i, type);
  const ok = !canBuild(t.i, type) && !missingFor(totalCost(type, plan, t.i), countryAt(t.i) || activeCountry());
  if (plan && plan.path) strokeRoute(plan.path, type === 'station' ? 'rail' : 'sea', z, true);
  if (type === 'settlement') drawReachPreview(t.i, z);
  if (HARVESTS[type]) drawHarvestPreview(t.i, type, z);
  if (type === 'mortar') reachRing(t.i, '#7bd389', z, [4, 5], CFG.weapons.shell.range);
  if (type === 'turret') reachRing(t.i, '#7bd389', z, [4, 5], CFG.turret.levels[0].range);
  if (type === 'dock') drawDockSpan(t.i, z);
  if (CFG.buildings[type].defense) {              // what it would cover, and what your other air defenses already do
    unionRings(game.buildings.filter(b => b.type === 'airdef' && owner[b.i]).map(b => ringAt(b.i, CFG.airDefense.range, z)),
      { color: 'rgba(255,255,255,0.3)', dash: [3, 7] });
    reachRing(t.i, '#7bd389', z, [6, 5], CFG.airDefense.range);
  }
  const [sx, sy] = toScreen(t.x, t.y);
  ctx.fillStyle = ok ? 'rgba(123,211,137,0.3)' : 'rgba(255,122,107,0.3)';
  ctx.fillRect(sx, sy, z, z);
  ctx.strokeStyle = ok ? '#7bd389' : '#ff7a6b'; ctx.lineWidth = 2;
  ctx.strokeRect(sx, sy, z, z);
  if (z >= CFG.cityZoom) {                         // the building itself, faded, at the size it will really be
    ctx.save(); ctx.globalAlpha = 0.6;
    try {
      if (type === 'nuclear' || type === 'fusion') {   // the big plants: drawn as they will stand, towers, sea pipe and all
        if (!PREVIEW_B || PREVIEW_B.i !== t.i || PREVIEW_B.type !== type) PREVIEW_B = { i: t.i, type };
        if (type === 'fusion') drawFusion(PREVIEW_B, z, 1); else drawNuclear(PREVIEW_B, z, 1);
      } else if (type === 'pad') drawSprite(RAS.padDeck ? 'pad' : skinOf(type, t.i), t.x + 0.5, t.y + 0.5, RAS.padDeck ? rocketSize(z) : z * spriteTiles(type));
      else drawSprite(skinOf(type, t.i), t.x + 0.5, t.y + 0.5, z * spriteTiles(type));
    } finally { ctx.restore(); }
  }
}
let PREVIEW_B = null;                              // the would-be plant the placing preview draws (kept, so its sea side is worked out once)

// ======================================================================
// main loop
// ======================================================================
// How far (seconds) the picture runs ahead of the last sim step; 0 except while a frame is drawn (see frame()).
let lead = 0;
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
    sc.src = 'arena.js?v=3';
    document.body.appendChild(sc);
  }
  if (params.has('bot')) {                         // ?bot: a simple AI plays your side (prototype/bot.js), for playtesting
    const sc = document.createElement('script');
    sc.src = 'bot.js?v=3';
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
    lead = acc; game.time = simTime + lead;
    try {
      panKeys(dt);
      stepCamAnim(dt);
      stepZoom(dt);
      stepBarDrag(dt);
      applyFollow();
      stepHold();
      render();
      drawHold();
    } finally { game.time = simTime; lead = 0; }
    hudT += dt;
    // touch buttons first: they read the layout, which is only clean before the HUD writes into the page
    if (hudT > 0.1) { updateLaunchPad(); if (TOUCH) updateTouchButtons(); else updatePcButtons(); updateHaltButtons(); updateHud(); checkAwaiting(); updateInspect(); truceAskUI(); hudT = 0; }
  }
  requestAnimationFrame(frame);
}

// handy for debugging/testing in the browser console
window.__game = { RFX, shuttleAt, padWorld, launchRocket, predictPath, moonAt, flyStep, touchKind, takeRocket, gridToWorldAt, MOON, FLY_HOME, FLY_MOON, moonColony: (x = moonGridX, y = moonGridY, n = 60) => arrive({ tx: x + 0.5, ty: y + 0.5, n, kit: { wood: 150, stone: 150, iron: 150 }, player: PID }), moonGridX, moonGridY, MOON_X0, MOON_Y0, MOON_S, onMoon, simTick, resetSimCaches, joinPlayer, myCountries, applyCommand, act, ME, isMine, asPlayer, TOUCH, DISK, makeStation, orbitOf, inspect, pickAt, updateInspect, touchTap, mouse, nextVehicle, game, cam, CFG, SEED, tick, updateHud, liveCountry, countryAt, activeCountry, nearestCountryTo, countryOf, isUnlocked, toggleBuildMenu, startPush, SEED_PLANET, planetRecipe, BODY, LOCK, followBody, genericPos, genericBiomeAt, moonPos, sunPos, vulcanPos, followVulcan, vulcanBiomeAt, vulcanBiome, followSun, followMoon, lockWorld, moonBiomeAt, moonBiome, applyFollow, toWorld, toScreen, tryBuild, launchExpedition, recomputeNetwork, idx, biome, owner, landmass, isCoastal, OCEAN, depositOf, deposits, canBuild, aiOf, nationAt, defenseAt, fireMissile, setAiming, explode, saveGame, SAVE_KEY, recomputeBuildings, building, buildingAt, freePeople, params, isHarvested, harvestGain, render, recomputeNetwork2: recomputeNetwork, aiTake, stepRaid, tryIntercept, gunStep, yourMortars, underFire, isMilitary, aiThink, aiFire, provoke, pickWeapon, launchShot, keys, settleExpedition, settleSite, takeWheel, settlementGain, settlementCap, settlementLevel, isServed, sideOf, stopSaving: () => { noSave = true; }, bridgePlan, bridgeClick, bridgeAt, setTool, clickAt, supplyWish, shortOf, askFor, placeBuilding, arrive, upgradeCity, upgradeStep, cityLevel, poweredShare, poweredHousing, feedLaser, toggleLaser, fusionBlast, laserState: () => ({ laserMode, laserHeld }) };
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
    'drawDepositsDetail', 'drawVehicles', 'drawFlights', 'drawStations', 'drawPops', 'drawCityLevels', 'drawRingFx', 'drawRings',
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
