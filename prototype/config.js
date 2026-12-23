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

// ======================================================================
// CONFIG — all tuning numbers live here
// ======================================================================
const CFG = {
  // The world is a disk floating in space, ringed by an ice wall.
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
  // Land a settlement serves adds to its `base` (economy.js), but it houses nobody.
  landCap: { grass: 0.5, desert: 0.2, mountain: 0.1, ice: 0.05 },
  // Cities. Every person lives in a city: a country's people are the sum of its cities' people (each settlement
  // keeps its own count, b.pop). A city's level sets how many it houses: `base` homes that need no power, and up to
  // `housing` with power. The homes past `base` fill with power: all of them on `mw` MW (on the other worlds at `perMW` people
  // per MW), the spare power shared out evenly between the country's cities. Small cities run mostly without power, the
  // biggest hold a quarter of their people without it.
  // Losing power never downgrades a city: the people past its base homes leave over a few minutes (`shrink`).
  // Every upgrade, on every world, also needs the power to run the bigger city, spare in its country (levelPower in
  // economy.js); only a new Village needs none. `fuelSec`: a plant's fuel in stock counts spread over this many seconds.
  // Bigger cities use power better: 8 people a MW in a Township, rising smoothly to 25 in an Ecumenopolis.
  // Press Upgrade on a city's card to raise its level.
  // A new city must be at least `spacing` tiles from every other city. Each city protects the land in its `zone`:
  // while it has people, enemies can't claim that land. A healthy city gives defenders the full cityHp.defense bonus
  // until none are left. Shells and missiles knock down a city's hit points, which shrinks its housing (down to at
  // least `shellFloor` of it while it stands); at 0% it is destroyed, with everyone in it: see CFG.cityHp.
  // `levels` are Earth's, `awayLevels` every other world's (levelsAt in economy.js picks). Earth's are one smooth curve: each
  // holds about 66% more people than the one before and costs about 48% more goods, so goods per new home keep falling and
  // the next upgrade is always the better deal than a second city, its power plants included. Change them together:
  // `node tools/city-ladder/curve.js` checks them.
  // Each city also stores goods: `store` x the per-city amounts in CFG.storage. `cost`: to upgrade to it, by world (see items.js).
  // People above a country's housing die off slowly (`shrink` = share of the excess per second).
  // `hp`: a city's hit points at that level when healthy. `hits`: how many missiles or mortar shells destroy it when healthy
  // (weapons' perLevel).
  // `capitalLevel`: a nation has a capital (a gold star on the map) only once one of its cities reaches this level on Earth
  // (5: City), or one `like` it on another world.
  settlement: { reach: 12, perMW: 12.5, fuelSec: 120, shrink: 0.01, spacing: 10, shellFloor: 0.1, capitalLevel: 5,
                levels: [{ name: 'Village', hp: 60, base: 120, housing: 120, zone: 5, store: 1, hits: 1 },
                         { name: 'Township', hp: 80, base: 192, housing: 200, mw: 1, zone: 5, store: 1.5, hits: 1, cost: { base: { wood: 40, stone: 40 } } },
                         { name: 'Town', hp: 100, base: 305, housing: 330, mw: 2.9, zone: 6, store: 2, hits: 2, cost: { base: { wood: 60, stone: 60 } } },
                         { name: 'Borough', hp: 130, base: 475, housing: 550, mw: 7.9, zone: 7, store: 3, hits: 2, cost: { base: { wood: 90, stone: 90 } } },
                         { name: 'City', hp: 160, base: 710, housing: 920, mw: 20, zone: 8, store: 4, hits: 3, cost: { base: { wood: 120, stone: 135, iron: 25 } } },
                         { name: 'Grand City', hp: 200, base: 1025, housing: 1530, mw: 45, zone: 9, store: 6, hits: 3, cost: { base: { wood: 165, stone: 185, iron: 60 } } },
                         { name: 'Metropolis', hp: 240, base: 1425, housing: 2550, mw: 93, zone: 10, store: 8, hits: 4, cost: { base: { wood: 240, stone: 270, iron: 120 } } },
                         { name: 'Supercity', hp: 290, base: 1960, housing: 4250, mw: 176, zone: 11, store: 11, hits: 4, cost: { base: { wood: 350, stone: 395, iron: 200 } } },
                         { name: 'Megacity', hp: 340, base: 2700, housing: 7100, mw: 310, zone: 12, store: 16, hits: 5, cost: { base: { wood: 520, stone: 590, iron: 325 } } },
                         { name: 'Hypercity', hp: 390, base: 3750, housing: 11700, mw: 520, zone: 13, store: 20, hits: 5, cost: { base: { wood: 780, stone: 880, iron: 500 } } },
                         { name: 'Ultracity', hp: 440, base: 5700, housing: 19500, mw: 825, zone: 13, store: 26, hits: 6, cost: { base: { wood: 1170, stone: 1310, iron: 780 } } },
                         { name: 'Megalopolis', hp: 510, base: 9000, housing: 32500, mw: 1300, zone: 14, store: 32, hits: 6, cost: { base: { wood: 1750, stone: 1980, iron: 1200 } } },
                         { name: 'Titanopolis', hp: 600, base: 14400, housing: 54000, mw: 2000, zone: 15, store: 40, hits: 7, cost: { base: { wood: 2600, stone: 3000, iron: 1820 } } },
                         { name: 'Gigalopolis', hp: 700, base: 23500, housing: 90000, mw: 3100, zone: 16, store: 52, hits: 8, cost: { base: { wood: 3950, stone: 4500, iron: 2800 } } },
                         { name: 'Teralopolis', hp: 850, base: 38500, housing: 150000, mw: 4800, zone: 17, store: 72, hits: 9, cost: { base: { wood: 6000, stone: 6800, iron: 4200 } } },
                         { name: 'Ecumenopolis', hp: 1000, base: 63000, housing: 250000, mw: 7500, zone: 18, store: 90, hits: 10, cost: { base: { wood: 9450, stone: 10700, iron: 5500 } } }],
                // the other worlds (their names for these are in their sheets: cities.levels)
                awayLevels: [{ name: 'Village', like: 1, hp: 60, base: 120, housing: 120, zone: 5, store: 1, hits: 1 },
                             { name: 'Town', like: 3, hp: 100, base: 240, housing: 288, zone: 6, store: 2, hits: 2, cost: { base: { wood: 100, stone: 100 }, moon: { stone: 100, iron: 100 } } },
                             { name: 'City', like: 5, hp: 160, base: 480, housing: 960, zone: 8, store: 4, hits: 3, cost: { base: { stone: 300, iron: 80 } } },
                             { name: 'Metropolis', like: 7, hp: 240, base: 960, housing: 2400, zone: 10, store: 8, hits: 4, cost: { base: { stone: 450, iron: 150 } } },
                             { name: 'Megacity', like: 9, hp: 340, base: 1920, housing: 5760, zone: 12, store: 16, hits: 5, cost: { base: { stone: 850, iron: 350 } } },
                             { name: 'Megalopolis', like: 10.5, hp: 480, base: 3840, housing: 13440, zone: 14, store: 32, hits: 6, cost: { base: { stone: 1700, iron: 700 } } },
                             // the great city: only on a world whose sheet names one (`topCity`: the Moonopolis), once the empire has reached `peak`
                             // people and owns a fusion plant. Its life support runs on a whole fusion plant: its powered housing
                             // fills at its own `perMW` (39,700 people on 24,000 MW), not the 12.5 a city on Earth gets. Its cost
                             // fits what a Moon Metropolis and one launch pad can store (see storeOf).
                             { name: 'Great city', like: 12.5, top: true, peak: 20000, hp: 800, base: 7680, housing: 40000, zone: 18, store: 64, hits: 7, perMW: 39700 / 24000, cost: { base: { stone: 9000, iron: 4000, helium: 100 } } }] },
  startResources: { wood: 150, stone: 150, iron: 0 },   // a cabin, a camp, a wood burner and the first upgrade (or one more settlement)
  // An expedition takes the same share of its country's stockpile as of its people (the send %),
  // and at least this much if home has it: enough for a cabin and a camp.
  expeditionKit: { wood: 40, stone: 40 },
  // what one train / ship carries per trip. Goods and people ride the vehicle, so long routes deliver slower and later.
  vehicles: { rail: { cargo: 30, people: 20 }, sea: { cargo: 5000, people: 500 }, rocket: { cargo: 2500, people: 15 } },   // a ship is slower than a train (9 vs 12 tiles/s) but holds far more: a whole boat's crew (500, as CFG.drive.maxCrew.boat) and goods in the same ratio, though it still brings only what the colonies down the line are short of or asked for. A supply shuttle (rocket) carries a whole nuclear plant's iron and uranium in one run, but only as often as its pad fuels it
  // Smart shipments: each country wants `base` of each resource in stock (or `keep` x its storage, if that's more);
  // an ice colony (polar ice, drills or a launch pad) wants `ice` on top. Trains and ships carry goods from countries
  // with more than they want to the ones down the line that are short (see loadAt).
  supply: { base: { wood: 100, stone: 100, iron: 30, uranium: 0, helium: 0 }, keep: 0.3, ice: { wood: 0, stone: 200, iron: 250, uranium: 0, helium: 0 },
           nuke: 40,   // uranium a country with a nuclear plant keeps in stock (on top of the rest), so ships bring it in
           fusion: 10, // helium-3 a country with a fusion plant keeps in stock, so the shuttles bring it home from the Moon and Aries
  // People too: every country wants a crew of `crew` free people (on top of its workers) to claim land and build
  // with, an ice colony `iceCrew` (ice is costly to claim and holds almost nobody). Trains and ships bring people
  // from countries with more than their crew to the ones short of theirs, hop by hop like goods. A crew never
  // dies off for lack of housing: only people above both housing and crew do.
             crew: 40, iceCrew: 100,
  // A colony that sends people out to expand asks home for more: each push adds `askPeople` times the people it sent
  // to its crew (at most `askPeopleMax`), so trains, ships and shuttles bring it reinforcements. The order fades
  // like a goods request (askTau) once it stops expanding. An empire's biggest country never asks: it is home.
             askPeople: 2, askPeopleMax: 2000,
  // Demand. A build that fails for lack of goods asks the empire for them (`ask` = one build's worth per try, fading
  // with time constant `askTau` s); what a country spends on building it wants back (`used`, fading over `usedTau` s),
  // so a colony that is building a lot keeps getting stocked. For goods someone asks for (or is busy spending),
  // the others give down to their `floor` (base + their own asks, busy spending and rockets), not just their surplus.
             askTau: 150, usedTau: 90, busyMin: 40,
  // Something a player ordered (see addOrder) goes first, and may take the sender's stock down to `orderKeep`, whatever it
  // has been spending itself. Only the goods ordered: the usual restocking still stops at the floor.
             orderKeep: 20 },   // busy = spent at least busyMin of it lately (a building spree)

  // people regrowth:  growth/sec = rate * P * (1 - P/C) + base
  growthRate: 0.06, growthBase: 0.3,
  // On Earth, new households in larger countries can draw on building supplies to settle faster.
  growthSupplies: { homes: 550, reserve: 100, free: 0.4, cost: { wood: 0.45, stone: 0.22, iron: 0.1 } },
  workshop: { troops: 100, max: 100, rate: 0.25, toolRate: 0.1, bonus: 0.35, reserve: 100, cost: { wood: 12, stone: 6, iron: 5 } },
  industry: {
    efficient: { peak: 800, yield: 1.5, cost: { wood: 120, stone: 100, iron: 80 } },
    intensive: { peak: 3000, yield: 2.5, cost: { wood: 320, stone: 300, iron: 250 }, rigMW: 16, crew: 30 },
  },

  // people spent per tile claimed, by biome
  tileCost: { grass: 0.5, desert: 1.5, mountain: 2.5, ice: 2.5 },   // ice is as hard to claim as mountains
  // how fast a push claims land: "work" per second; a tile takes (cost / grass cost) work
  pushWorkPerSec: budget => 4 + 3 * Math.sqrt(budget),
  // On Earth, beyond the nearest occupied city's supply radius, an unsupported push loses extra troops.
  fieldSupply: { radius: 12, lossPerTile: 0.03, maxLoss: 1 },

  // Collectors harvest the deposit tiles within `collectorReach` of them (their own country's land only). A tile is
  // worked by its nearest collector, so two side by side share the same tiles: more of them on one deposit gives less each.
  collectorReach: 4,
  // Roads: settlements in the same country join up by themselves, each to its nearest neighbours within `roadMax`
  // tiles, along the grid with one or two right-angle turns, when such a route stays on that country's land.
  // Trucks drive them. For show only.
  roadMax: 34, roadLinks: 2, truckSpeed: 5,
  // Every resource can only be stockpiled so far, and cities hold the stock: a country stores `base` plus `city` x each
  // of its cities' `store` (Village 1, Town 2, City 4 ... Ecumenopolis 80), plus what a launch pad's depot holds. Wood and stone are
  // generous (enough for a long building spree); iron is tighter, because it is what war runs on, but its base is big, so even a
  // small country can save the 2,000 iron of a nuclear plant by the time it unlocks (1,500 people: a City, two Towns
  // and a Village store 1,300 + 100 x 9 = 2,200), while big empires' stores grow little faster than they did.
  storage: { wood: { base: 100, city: 300 }, stone: { base: 100, city: 300 }, iron: { base: 1300, city: 100 }, uranium: { base: 20, city: 20 }, helium: { base: 10, city: 10 } },
  prodPerTile: { forest: 0.075, stone: 0.09, iron: 0.075, uranium: 0.02, helium: 0.005 },   // stone a bit richer: it's in almost everything   // per owned, connected deposit tile, per second

  // Everything you can build: one entry each, in items.js
  buildings: ITEMS,
  weapons: WEAPONS,   // what the weapons fire. One entry each, in items.js

  // Rockets: a launch pad with no rocket builds one at once for `iron`, as soon as the country has that much on top of
  // `ironReserve` (kept back so your mortars keep firing). Then the ice drills on the pad's pipe network pump fuel into its
  // `tank`: drill.fuel a second each on full power, shared by the network's pads filling at once. Fuel is never a country
  // stock: it's only ever in a rocket. With no rocket to fill on its network, a drill waits.
  rocket: { iron: 100, ironReserve: 20, tank: 400,
    // the most it takes along for a new colony, whatever home has (the owner's numbers: a rich home's colony used to start with
    // thousands). Wood only goes to Earth: nothing on another world uses it. The supply shuttles are apart from this: `vehicles`
    load: { wood: 1000, stone: 1000, iron: 1000 },
    // Flight, in tiles and seconds. Gravity pulls toward the middle of the disk: mu / r^2 beyond the rim, and weaker
    // toward the middle inside it (as inside a solid ball). A circular orbit just above the air takes about 100 s.
    // The air: full thickness over the disk, thinning out over `atm` tiles past the rim (scale height `scaleH`), none beyond.
    // Drag = drag x air x speed^2 / mass. The rocket: `dry` mass empty plus `wet` mass of fuel when the tank is full;
    // the engine pushes with `thrust` and throws fuel out at `ve`: a full tank lasts ve x wet / thrust = 37 s at full
    // throttle and is worth ve x ln(4) = 415 tiles/s of speed: reaching orbit takes about a third of it, so a Moon trip is tight.
    // `sphere`: how far your world's pull reaches (its sphere of influence), in its radii: about twice the Moon's distance. Inside it
    // your world and the Moon pull; past it only the Sun does, and a ship goes round the Sun as the worlds do (flyStep).
    // Space turns the engine on and off; E/Q (or W/S) set the throttle at `throttleRate` per second; A/D turn at `turn` radians a second.
    // Landing: over any world's ground, moving across it at `landV` tiles/s or slower, one press (Space, or the Land
    // button) sets a rocket or warship straight down where it is. Touching the ground never wrecks it.
    landV: 5,
    // Gliding: inside a world's edge, its gravity stops mattering. A rocket or warship glides over the ground at a fixed low
    // height `h` (its shadow, and the height its laser fires from), steering with its engine, its speed counted against
    // that ground, until you land it (above) or it crosses the edge back into space. `drag`: by world (its key), how fast
    // a glide slows by itself, per second (0.05: about a twentieth each second; a world not listed: none, it coasts on)
    glide: { h: 6, drag: { base: 0.05 } },
    flight: { mu: 1.08e6, atm: 120, scaleH: 35, drag: 0.008, dry: 1, wet: 3, ve: 300, thrust: 24, turn: 1.8, throttleRate: 0.8, sphere: 12,
      // Over a world's map a rocket has a height: it crosses the rim `entryH` up and comes down at that world's `g`
      // (`flight` in world-sheets.js, with the rest of how another world is to fly over). `lift`: the share of the engine's push that holds it up.
      // `sink`, `airBrake`: how hard the air slows a fall, and a glide across the ground, at home (strong: re-entry is hot, and the
      // air takes most of the speed off a rocket coming in from space). Touching down faster than `land` is a crash: you have to
      // all but stop. Up to `close` times that shows gold (still a crash, but nearly there), beyond it red.
      entryH: 60, entrySink: 0.15, lift: 0.85, sink: 0.6, airBrake: 14, land: { v: 3, vh: 3, close: 2 } },
    // A rocket flies to the spot you picked by itself (travel.js). Seconds it takes: `hop` from one place to another on the same
    // world, `near` between worlds of one planet (Earth and the Moon); farther, each world's own (`flight.cruise` in world-sheets.js).
    // An orbit close round a world is `above` tiles over the air at home, `out` x the radius of any other world.
    cruise: { hop: 30, near: 60, above: 40, out: 1.25 } },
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
    // The autopilot (travel.js): it flies as long as a rocket does and burns `helium` helium-3 a second of the way. Short of
    // that, it only goes to an empty star dock of its player's, taking longer: up to `slowest` times as long. Sent somewhere
    // else on its way, it is never there in under `least` seconds.
    auto: { helium: 1 / 3, slowest: 3, least: 8 },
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
  power: { burnerWood: 0.25, charcoalWood: 6, rigMult: 3, nukeUranium: 0.05, fusionHelium: 0.04 },   // uranium a nuclear plant burns a second at full output
  // A charcoal power plant's smoke (drawing only: change freely). `length`: how far downwind it runs, in tiles; it climbs
  // `rise` of that before it levels off, and each puff takes `life` seconds per 10 tiles of it. `soot`: seconds of work
  // until the ground round it is fully black (it clears as slowly when the plant stops). Try lengths live with ?smoke.
  charcoalSmoke: { length: 46, rise: 0.35, life: 8, soot: 120 },
  // weapons: range in tiles, reload in seconds, blast radius in tiles, flight speed (tiles a second across the ground),
  // the shortest flight in seconds, and how high the arc is (its top, as a share of the distance; see flight()).
  // A blast damages the buildings in it (`damage` hits each). It doesn't kill people on open land.
  // A hit on a settlement kills `kill` (a share) of the people living there, and takes 1 / the city's level of its
  // health (`perLevel`), so a city falls to its level's `hits` missiles or mortar shells. A city at 60% houses 60% of its housing (and stores 60%, and draws power for 60%);
  // everyone above that dies at once. The hit that takes it to 0% destroys it, and everyone still living there dies
  // (a country left with no settlement then dies too: see checkEliminations). A nuclear bomb wipes a city
  // out at once. A city hit in the last `underFire` seconds doesn't regrow its people or its hit points.
  // hp: hits any other building can take before it is destroyed. Damage repairs itself, one hit every `repairSec`.
  hp: { other: 2, turret: [8, 20, 40], airdef: 8, repairSec: 15 },   // hits a building takes before it falls (a turret by level). Shells count for more on weapons: WEAPONS.shell.weaponHits
  underFire: 25,
  // city hit points: `regrow` = share of full health a city gets back per minute once it's no longer under fire, so a
  // big city mends more hit points a minute than a small one, and any city takes the same time to mend
  // (0 = never: a damaged city stays damaged; 0.2 = 5 minutes from 0% to 100%; 0.1 = 10 minutes)
  // defense scales with remaining HP. Occupation caps HP at capture and only salvage of the stock survives.
  cityHp: { regrow: 0.2, defense: 0.5, capture: 0.35, salvage: 0.25 },
  // air defense: shoots down an incoming shell or missile whose target is within `range` of it, if loaded and paid for
  airDefense: { range: 14, reload: 2, cost: { iron: 4 } },
  // gun turret: fires at the front of an enemy push (any ground it took in its last step, or its marker) within `range`
  // tiles, one push at a time, killing `pct` of that push's soldiers a second, and at least `kills` a second (so it
  // holds off a big push as well as a small one), paying `iron` per soldier. Ground within reach of an enemy turret
  // takes attackers `slow` x as long to take (the strongest turret in reach counts), so they stay under fire. A turret is upgraded in place: levels 2 and 3
  // cost `cost` and need `unlock` people in your empire. A level's own `iron` (per soldier) goes before the one for all.
  // `stops`: while its country has iron, no one takes its owner's land in reach at all, by a push of any size, by settling
  // there or by cutting it off (see fortHolds); it pays `ironSec` a second while it fires, whatever it kills.
  // `size`: how much bigger than a Gun turret it is drawn.
  // Mortars reach a turret from `mortarPast` tiles outside its ring, however wide the ring is.
  turret: { iron: 0.15, hold: 0.5, mortarPast: 2, levels: [
    { name: 'Gun turret', pct: 0.5, kills: 500, slow: 25, range: 14 },
    { name: 'Heavy turret', pct: 0.65, kills: 1500, slow: 40, range: 20, iron: 0.05, size: 1.25, unlock: 800, cost: { iron: 750 } },
    { name: 'Fortress turret', pct: 0.8, kills: 5000, slow: 60, range: 26, stops: true, ironSec: 10, size: 1.5, unlock: 1500, cost: { iron: 1000, uranium: 10 } }] },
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
  // Walls: `stone` for every tile, at most `maxLen` new tiles at a time. `hits` missiles on one spot open a gap (damage never
  // mends); a nuclear bomb takes every wall in its blast; mortars do nothing.
  wall: { stone: 10, hits: 5, maxLen: 60 },
  trainSpeed: 12, shipSpeed: 9,

  expeditionSpeed: 18,         // tiles per second (autopilot only: the playtest bot's expeditions)
  // Expeditions: a truck over land, a boat over water. They find their own way (travel.js). Speed = accel / drag of whatever is
  // underneath (tiles per second).
  drive: {
    truck: { accel: 26, drag: { grass: 2.4, desert: 3.4, mountain: 6.5, ice: 6.5 } },   // about 11 / 7.5 / 4 tiles a second
    boat: { accel: 9, drag: 0.9 },                                                       // about 10
    minCrew: 10,               // a truck or boat takes the send-% of free people, but at least this many if there are
    maxCrew: { truck: 120, boat: 500, rocket: 1000 },   // and never more than this: a big empire can't land a whole army at once
    landReach: 2,              // a boat can put settlers ashore on free land this close
  },
  outpostRadius: 5,            // land claimed on arrival
  settleGap: 4,                // tiles between a new colony's station (or port), where the vehicle stopped, and its town
  joinReach: 8,               // a new station (port) this close to one of yours that's on a rail line (sea lane) joins that line; a launch pad, that shuttle route
  orderMax: 5000,             // the most of one good a country can have on order at once (see addOrder)
  routeReach: 40,              // a colony's first station or port joins its vehicle's route if it is within this many tiles of it
  railReach: 150,              // a colony with no line home and no truck road left: its new station lays track to your nearest station this close
  railPerTile: { stone: 1 },   // what that new track costs, per tile

  // (the Moon's settings are its sheet, in world-sheets.js)
  // the sun: the disk circles it once a "year". The game stays centred on the disk, so normally
  // the sun appears to circle you; lock onto the sun to see your world going around it instead.
  sun: {
    radius: 12,                            // x disk radius (the real Sun is ~109x Earth; scaled down to fit)
    distance: 18,                          // x the Earth-Moon distance (real: ~390x)
    year: 720,                             // seconds per orbit
  },
  // the outer planets (size = x your world's radius, orbit = x your world's distance from the sun,
  // spin = seconds per turn). Years follow Kepler's law: farther out = slower.
  planets: {
    zeus:     { name: 'Zeus', size: 5.0, orbit: 3.2, spin: 40, start: [31, 7] },        // banded gas giant with 3 moons
    poseidon: { name: 'Poseidon', size: 3.8, orbit: 5.0, spin: 50, start: [32, 7] },    // blue ringed gas giant with 2 moons
    seedWorld: { orbit: 7.5 },                          // the far planet, generated from the map seed
  },

  tickHz: 20,
  zoomMin: 0.0001, zoomMax: 160, startZoom: 14,   // all the way in: close enough to watch the workers swing
  detailZoom: 10,              // >= this: full sprites
  cityZoom: 5,                 // <  this: map view (city icons + deposit markers)
};
// What everything on the map looks like at each zoom, in one place. Anything new follows this table, so things change
// and vanish together; nothing gets a zoom of its own. From far out to close in (zoom: screen pixels a tile):
//   the whole planet small   nothing but the land, then the towns' dots and the capitals' stars (`towns`)
//   the planet fills a screen  everything else comes in together (`marks`): stations, ports, pads, docks and charcoal plants as
//                            dots; roads, rail, bridges, pipes and walls as thin lines; trains and ships as dashes; the
//                            weapon and power plant icons
//   near                     dots become little pictures, towns their houses; capitals' names, city hit points, low-power bolts
//   mid                      every building its own picture (the icons go), trains and ships theirs
//   lines                    borders, rail, bridges and walls: plain lines become drawn ones
//   full                     the detail view: everything at its best, animated
// `towns` and `marks` go by how many screens across the planet is (gone below the first, all there from the second), so a phone
// and a computer agree. The rest are zooms, each blended over a band round it (zIn, zNew, zOld in drawing.js).
const LOD = { towns: { gone: 0.3, full: 0.55 }, marks: { gone: 1.05, full: 1.5 }, badges: 2, near: 2.5, mid: CFG.cityZoom, lines: 6, full: CFG.detailZoom };

// ======================================================================
// small helpers
// ======================================================================
const $ = id => document.getElementById(id);
// a phone or tablet: fingers and on-screen buttons instead of a mouse and keys
const TOUCH = window.matchMedia('(pointer: coarse)').matches;
// the phone's layout: a narrow screen, or a phone held sideways (style.css has the same two sizes)
const SIDEWAYS = window.matchMedia('(pointer: coarse) and (max-height: 500px) and (min-width: 561px)');
const sideUI = () => SIDEWAYS.matches, phoneUI = () => innerWidth <= 760 || sideUI();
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
