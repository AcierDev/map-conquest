'use strict';
/*
 * ITEMS: everything you can build, launch or fire, one entry each.
 *
 * To change an item, change its entry here. To add one, copy the entry most like it. Then run
 *   node catalog/build.js      (it says what is wrong or missing)
 *   node tools/check.js        (does the game still play?)
 *
 * WORLDS. Anything that can differ from world to world is written by world: `base` is your home world, `moon` the Moon.
 *   cost: { base: { wood: 50, stone: 50 }, moon: { stone: 50, iron: 50 } }
 * A world that isn't mentioned uses the one it copies (`copies` in world-sheets.js). So a thing that is the same everywhere needs only
 * `base`, and an item mentions the Moon only where the Moon is different.
 *
 * WHAT AN ENTRY CAN HAVE (leave out what doesn't apply):
 *   name          its full name                        short     its name on a phone's build bar, if the full one is too long
 *   group         which tab of the build menu it is in: see BUILD_TABS in interface.js
 *   desc          the text on its card in the build menu
 *   howTo         one line on how to put it down, for the tips. `() => ...` where the words differ on a phone: say(mouse, touch)
 *   unlock        people your whole empire must reach (at its peak) before you can build it
 *   landing       'moon': you must have landed on the Moon first, instead of reaching `unlock` (which only places it in the tech
 *                 tree then). `peak`: and reach this many people too
 *   cost          its price, by world
 *   cantBuild     by world: why it can't go there, in a few words for its card. `false`: it can
 *   refusal       by world: the same in a full sentence, for someone who tries ({world}: its name). Without it the ordinary rules answer
 *   from          what it can be built on top of, as an upgrade
 *   coast         true: must be on the coast (home only: the Moon has no sea)
 *   apart         by world: no two of them closer than this many tiles, so their pictures don't overlap
 *   people        settlers who move in                 workers   people it employs
 *   gen           MW it makes (each kind of plant also needs its rule in tick(), in game.js)
 *   use           MW it needs
 *   store         goods it makes room for in its country, by world
 *   on            it is a collector: the deposits it goes on and works. With `use` it runs on power, not workers.
 *                 `wrongSpot` (by world): what to say when it's put elsewhere; `works`: what it works, in a word; `doing`:
 *                 what its hover card calls it; `swing`: seconds between a worker's blows
 *   weapon        what it fires (see WEAPONS). `aimed`: you aim it yourself       gun, defense: it is a turret, an air defense
 *   top           the top of it turns to aim: `rest` where a new one points, `turn` how fast (radians a second), `kick` its
 *                 recoil, `burst` true: it rattles
 *   copyable      true: can be copied and pasted with a box
 *   vehicle       it isn't a building: it is launched from this kind of building
 *   pictures      by world, then by place. A name is a picture in sprites/ (listed in sprites.json) or a drawing in SHAPES:
 *                   card     the build bar, the build menu and the tech tree
 *                   map      on the map (a city: one for each level)
 *                   far      on the map from further away and while placing it, if that differs from `map`
 *                   top      the part that turns            turning  a strip in sprites/angles/, for a vehicle
 *                   ruin     what is left of it when destroyed (cities only)
 *                 A place the Moon leaves out shows the base picture there: give it its own `far` when its `card` or `map` differs.
 *                 Only base and moon: the other worlds' are the Moon's in their own dust (`dusty` in world-sheets.js)
 *                 With no `map`, code in pictures.js or warship.js paints it.
 *   size          how many tiles across it is drawn (1.25 if left out)
 *   color         its dot on the map from far away
 *   code          its number on the map's grid. Give a new building the next free one, and never change one
 *   find          where the rest of it is, for the catalog (the game doesn't read this): `draw` and `rules` are functions of
 *                 the game (the catalog finds their file), `settings` are in CFG, `levels` a list in CFG, `painted` painters in catalog/build.js, `note` anything odd
 *
 * The order here is the order in the tech tree.
 */

// What something written by world is on this world: its own, or the one's it copies (`copies` in world-sheets.js).
function forWorld(by, world) {
  if (by) for (let w = world; w; w = WORLDS[w].copies) if (w in by) return by[w];
  return undefined;
}
// {world: say} for every world beyond home that `is` true of, to write into an item
const forWorlds = (is, say) => Object.fromEntries(Object.keys(WORLDS).filter(w => w !== 'base' && is(w)).map(w => [w, say]));
const noIceOn = w => !WORLDS[w].ores.ice;

// The build bar, by world: three slots that never change, and what the two for your latest builds hold at the start.
const BUILD_BAR = {
  base: { fixed: ['settlement', 'cabin', 'camp'], start: ['burner', 'port'] },
  moon: { fixed: ['settlement', 'rig', 'solar'], start: ['drill', 'pad'] },   // (no trees and no camps up there)
  ...forWorlds(noIceOn, { fixed: ['settlement', 'rig', 'solar'], start: ['station', 'pad'] }),   // (and no ice to drill)
};

const ITEMS = {
  // ---------- cities ----------
  // The one housing building: every person lives in one. Its levels, power, zones and storage: CFG.settlement.
  settlement: {
    name: 'Settlement', group: 'Housing', code: 1, color: '#de6d4c',
    desc: 'A new village: 20 settlers move in and it houses 120. It stores goods, and while it has people, enemies cannot take the land within 5 tiles of it without fighting them. Defenders stop 50% more attackers at full health. Shelling reduces this advantage. After 25 seconds without combat, let repairs happen gradually for free or spend materials to restore the city immediately. Click a city to upgrade it: there are 16 levels on Earth, from Village and Township up to Teralopolis and Ecumenopolis. Each level holds about two thirds more people than the one before, for less a home, so one great city beats many small ones. Every upgrade needs its power first: one wood burner carries a Village up to a Borough, a Metropolis takes 93 MW, a Megalopolis 1,300 and an Ecumenopolis of 250,000 people 7,500. Bigger cities also use power better: 8 people a MW in a Township, 25 in an Ecumenopolis, so when power is short, one bigger city is the best use of it. A city that loses its power keeps its level, but its people leave over a few minutes, down to about a quarter in the biggest. Cities need 10 tiles between them. On the Moon a Moon Metropolis can become a Moonopolis (an Ariopolis on Aries, Vulcanopolis on Vulcan): 40,000 people under glass domes, once your empire has reached 20,000 people and the colony has a fusion plant. Its life support takes a whole fusion plant\'s power, 24,000 MW.',
    howTo: 'Houses more people. Must be 10 tiles from your other cities.',
    unlock: 0, people: 20,
    cost: { base: { wood: 100, stone: 100 }, moon: { stone: 100, iron: 100 } },   // no trees on the Moon, so no wood
    pictures: {
      base: { card: 'settlement', far: 'settlement',   // (Earth's 16 levels: tools/city-ladder/sprites.py, tools/city_sprites.py; sizes: GROWN_CITY in pictures.js)
              map: ['settle1', 'township', 'settle2', 'borough', 'city', 'grandCity', 'cityMetro', 'supercity', 'cityMega', 'hypercity', 'ultracity', 'cityMegalo', 'titanopolis', 'gigalopolis', 'teralopolis', 'ecumenopolis'],
              ruin: ['ruin1', 'ruinTownship', 'ruin2', 'ruinBorough', 'ruinCity', 'ruinGrand', 'ruinMetro', 'ruinSuper', 'ruinMega', 'ruinHyper', 'ruinUltra', 'ruinMegalo', 'ruinTitano', 'ruinGiga', 'ruinTera', 'ruinEcumen'] },
      moon: { card: 'moonSettlement', far: 'moonSettlement', map: ['moonSettle1', 'moonSettle2', 'moonSettle3', 'moonSettle4', 'moonSettle4', 'moonSettle4', 'moonSettle5'],
              ruin: ['moonRuin1', 'moonRuin2', 'moonRuin3', 'moonRuin4', 'moonRuin4', 'moonRuin4', 'moonRuin5'] },   // (the last is the Moonopolis, 64x64)
    },
    find: {
      draw: ['settleSprite', 'drawSettlementDetail', 'drawMoonopolisLights', 'drawCapitals'], rules: ['upgradeCity', 'upgradeStep', 'settlementCap', 'stepCapitals', 'fightCity', 'occupyCity', 'repairCity'],
      settings: ['settlement', 'cityHp', 'underFire', 'storage'], levels: 'settlement.levels',
      note: 'These are Earth\'s 16 levels, each with its own picture, taller and wider than the one before, with more houses spread further out (GROWN_CITY). The other worlds have a shorter list of their own: CFG.settlement.awayLevels. The houses around a city are separate skins: see Houses.',
    },
  },
  // What a city shelled to 0% leaves (never built): empty, it houses and stores nothing and doesn't mend. Whoever
  // takes its land next gets it back as a living city, with the goods it holds (see takeSpoils).
  ruin: {
    name: 'Ruins', group: 'Ruin', code: 22, color: '#6b625a',
    desc: 'The ruins of a city shelled to nothing. Nobody lives here and it serves no one. On your own land, press Rebuild on its card: for a new settlement\'s price it comes back as a Village, and settlers move in. Whoever takes this land from you gets it back at 35% health and salvages a quarter of its goods.',
    unlock: 1e15, cost: { base: {} },
    pictures: { base: { card: 'ruin', map: 'ruin' } }, size: 2.6,
    find: {
      draw: ['ruinSprite', 'drawRuinDetail'], rules: ['ruinCity', 'stepRuins', 'takeSpoils', 'rebuildRuin'],
      note: 'Never built: it is what a city shelled to nothing leaves. Its pictures are the settlement\'s `ruin` ones, made from the city pictures, so redo them after changing a city. This one stands in until they load.',
    },
  },

  // ---------- transport ----------
  station: {
    name: 'Station', group: 'Transport', code: 3, color: '#8f979f',
    desc: 'Send trucks from its card. Where a truck settles, the colony gets its own station and rail back here: trains carry people and cargo along it.',
    howTo: 'Send a truck from it and pick where it goes. Rail runs back here from the new colony.',
    unlock: 0, cost: { base: { wood: 50, stone: 50 }, moon: { stone: 50, iron: 50 } },
    pictures: { base: { card: 'station', map: 'stationHouse', far: 'station' }, moon: { card: 'moonStation', map: 'moonStationHouse', far: 'moonStation' } },
    find: { draw: ['drawRailStation'], rules: ['launchVehicle', 'railHome'], settings: ['joinReach', 'routeReach', 'railReach', 'railPerTile'] },
  },
  port: {
    name: 'Port', group: 'Transport', code: 4, color: '#a67c52',
    desc: 'On the coast. Send boats from its card. Where a boat lands, the colony gets its own port and a shipping lane back here: ships carry people and cargo along it.',
    howTo: 'Goes on the coast. Send a boat from it and pick a coast. Ships run back here from the new colony.',
    unlock: 0, cost: { base: { wood: 60, stone: 60 } }, cantBuild: { moon: 'No sea' },
    pictures: { base: { card: 'port', map: 'portHouse', far: 'port' } },
    find: { draw: ['drawPort', 'portPier'], rules: ['launchVehicle'], settings: ['joinReach', 'routeReach'] },
  },
  // Not a building on one tile: a span over the water, built in two clicks (see bridgePlan). The cost here is its first
  // tile of water; every tile after that costs a little more (CFG.bridge).
  bridge: {
    name: 'Bridge', group: 'Transport', span: true,
    desc: 'Click your own coast, then the land across the water. Costs stone for every tile of water it crosses, and each tile costs more than the last, so long bridges get expensive fast. Joins the land on both ends into one country; trucks drive over it and rail follows it. A bridge to free land claims the tile it lands on.',
    howTo: () => `${say('Click', 'Tap')} your coast, then the land across the water.`,
    unlock: 0, cost: { base: { stone: 8 } }, cantBuild: { moon: 'No sea' },
    pictures: { base: { card: 'bridge' } },
    find: {
      draw: ['drawBridge'], rules: ['bridgePlan', 'bridgeCost', 'buildBridge'], settings: ['bridge'],
      note: 'On the map it is drawn by code, stretched to its length, so a new picture only changes the icon.',
    },
  },
  // Vehicles: not in the build menu. Launched on a station's (truck) or port's (boat) card: it rolls out from there with
  // settlers and a starter package, finds its own way to the spot you picked and founds a colony there (see launchVehicle, travel.js).
  truck: {
    name: 'Truck', group: 'Vehicles', vehicle: 'station',
    desc: 'Press Transport, click where to go and pick the truck, or send it from a station. It finds its own way over land and bridges. It founds a colony there, takes enemy land, or joins your own. A colony gets its own station, with rail back along the road the truck took.',
    unlock: 0, cost: { base: { wood: 20, stone: 10 }, moon: { stone: 10, iron: 20 } },
    pictures: { base: { card: 'truck', far: 'truck', turning: 'truck' }, moon: { card: 'moonTruck', turning: 'crawler' } },
    find: {
      draw: ['drawVehicle', 'drawAngled'], rules: ['launchVehicle', 'findWay', 'reachEnd'], settings: ['drive.truck', 'truckSpeed', 'expeditionKit'],
      note: 'On other worlds it is the crawler. Not in the build menu: it is launched from a station\'s card.',
    },
  },
  boat: {
    name: 'Boat', group: 'Vehicles', vehicle: 'port',
    desc: 'Press Transport, click a coast and pick the boat, or send it from a port. It finds its own way there. It founds a colony, takes enemy land, or joins your own. A colony gets its own port, with a shipping lane back along the way the boat sailed.',
    unlock: 0, cost: { base: { wood: 30 } }, cantBuild: { moon: 'No sea' },
    pictures: { base: { card: 'boat', far: 'boat', turning: 'boat' } },
    find: {
      draw: ['drawVehicle', 'drawAngled', 'drawWake'], rules: ['launchVehicle', 'findWay', 'reachEnd'], settings: ['drive.boat', 'expeditionKit'],
      note: 'Not in the build menu: it is launched from a port\'s card.',
    },
  },

  // ---------- power, and the mining rig ----------
  // Every country has its own power budget: supply from plants, demand from machines.
  burner: {
    name: 'Wood burner', short: 'Burner', group: 'Energy', code: 6, color: '#8a5a44',
    desc: 'Burns wood for 8 MW of power, up to 0.25 wood/s. It only burns what your country needs.',
    howTo: 'Burns wood for power. Every city upgrade needs some.',
    unlock: 0, cost: { base: { wood: 50, stone: 50 } }, gen: 8, copyable: true,
    cantBuild: { moon: 'No air, no wood', aries: 'Air too thin to burn wood' },
    refusal: { moon: 'No wood burners on {world}: no trees, and no air to burn it in. Use solar or nuclear',
      aries: 'No wood burners on {world}: no trees, and its air is too thin to burn wood. Use solar or nuclear' },
    pictures: { base: { card: 'burner', map: 'burner' } },
    find: { draw: ['drawBurnerSmoke'], rules: ['newPower'], settings: ['power.burnerWood'] },
  },
  rig: {
    name: 'Mining rig', group: 'Resources', code: 7, color: '#e0a93a',
    desc: 'Build it straight on stone, iron or uranium, or click a miner\'s camp to upgrade it: 3x a camp\'s output with no workers, but runs on 4 MW. No power, no output. Upgrade it again for precision or deep drilling.',
    howTo: () => `Put it on stone, iron or uranium, or ${say('click', 'tap')} a camp to upgrade it: 3x output, runs on power.`,
    unlock: 500, cost: { base: { stone: 50, iron: 50 } }, use: 4, from: ['camp'],
    on: ['stone', 'iron', 'uranium'], works: 'rock', doing: 'Drilling',
    wrongSpot: { base: 'Mining rigs go on stone, iron or uranium, or on a miner\'s camp to upgrade it', moon: 'Mining rigs go on stone, iron or uranium: put it on the rock' },
    pictures: { base: { card: 'rig', map: 'rig' }, moon: { card: 'moonRig', map: 'moonRig' } },
    find: { draw: ['skinOf', 'drawDrill'], rules: ['recomputeHarvest', 'effortOf'], settings: ['power.rigMult', 'prodPerTile', 'collectorReach'] },
  },
  solar: {
    name: 'Solar panel', short: 'Solar', group: 'Energy', code: 8, color: '#1d3e78',
    desc: '1.5 MW, free, forever. Each panel takes a tile you can\'t use for anything else. Cover land with them.',
    howTo: 'Free power, forever.',
    unlock: 700, cost: { base: { stone: 10, iron: 5 } }, gen: 1.5, copyable: true,
    pictures: { base: { card: 'solar', map: 'solar' }, moon: { card: 'moonSolar' } }, size: 1.15,
    find: { draw: ['drawDetail'], rules: ['newPower'] },
  },
  // The big step up from wood burners: a brick works that bakes wood into charcoal and burns it. 300 MW (a Supercity
  // needs 176, a Megacity 310), the work of 37 burners, from up to 6 wood a second: a third less wood for each MW than a burner.
  // It stands 4 tiles across, so nothing else may be built on the 8 tiles round it (see canBuild).
  charcoal: {
    name: 'Charcoal power plant', bar: 'Charcoal plant', short: 'Charcoal', group: 'Energy', code: 23, color: '#6b4535',
    desc: 'A brick works that bakes wood into charcoal and burns it for 300 MW, enough for a Supercity (a Megacity takes 310), up to 6 wood/s, only as much as your country needs. A third less wood for its power than wood burners. It takes the tiles round it: nothing else can be built within 1 tile of it. Its smoke trails far downwind, and soot darkens the ground round it while it works.',
    howTo: 'Big power from wood. Needs the 8 tiles round it free.',
    unlock: 1000, cost: { base: { wood: 1000, iron: 300 } }, gen: 300,
    cantBuild: { moon: 'No air, no wood', aries: 'Air too thin to burn wood' },
    refusal: { moon: 'No charcoal plants on {world}: no trees, and no air to burn it in. Use solar or nuclear',
      aries: 'No charcoal plants on {world}: no trees, and its air is too thin to burn wood. Use solar or nuclear' },
    pictures: { base: { card: 'charcoal', map: 'charcoal' } }, size: 4.375,
    find: {
      draw: ['drawCharcoalSoot', 'drawCharcoalSmoke', 'drawCharcoalGlow'], rules: ['newPower', 'charcoalClear'],
      settings: ['power.charcoalWood', 'charcoalSmoke'],
      note: 'The picture is drawn by tools/charcoal_sprite.py. The smoke trail, the soot and the kiln doors\' glow are drawn live; the smoke\'s length is CFG.charcoalSmoke.length (try it live with ?smoke).',
    },
  },
  // Huge power from a little uranium, but it needs the sea to cool it. 2,400 MW: a Titanopolis needs 2,000,
  // and an Ecumenopolis 7,500, so four plants (fusion is the step up).
  nuclear: {
    name: 'Nuclear plant', short: 'Nuclear', group: 'Energy', code: 17, color: '#cfd6dc',
    desc: 'Makes 2,400 MW from uranium, enough for a Titanopolis (an Ecumenopolis takes four plants), up to 0.05 uranium/s, only as much as your country needs. Must be on the coast: sea water cools it (on other worlds it goes anywhere: radiators shed the heat). Mine uranium with a miner\'s camp or rig on its glowing green deposits, and ships and trains bring it to the plant. Danger: if it is destroyed (a missile, a nuclear bomb, shelling, a warship\'s laser) it blows up like a nuclear bomb, and sets off any nuclear or fusion plant or nuclear silo in the blast. Demolishing it yourself is safe.',
    howTo: 'Huge power from uranium. Goes on the coast. On another world it goes anywhere, a little apart from the next one.',
    unlock: 1500, cost: { base: { iron: 2000, uranium: 100 } }, gen: 2400, coast: true, apart: { moon: 2.6 },   // (the crate is 2 tiles wide and 2.6 high, and the ground turns under it)
    pictures: { base: { card: 'nuclear', far: 'nuclear' }, moon: { card: 'moonNuclear', far: 'moonNuclear' } },
    find: {
      painted: { base: 'nuclear', moon: 'moonNuclear' }, draw: ['drawNuclear', 'paintNukeBody', 'paintNukeCrate', 'crateGlow', 'drawMoonNuclear', 'paintMoonNukeBody', 'drawFarIcons'],
      rules: ['nukeLoad', 'meltdown'], settings: ['power.nukeUranium', 'weapons.meltdown', 'supply.nuke'],
      note: 'On the map it is painted by code, not from a PNG: change the paint functions. Steam, fans and glow are added live.',
    },
  },
  // The step up from nuclear. A ring of three lasers holds a little sun burning helium-3, mined on the Moon and other worlds.
  // 24,000 MW (ten nuclear plants, 3 Ecumenopolises) from 0.04 helium-3 a second, and it goes anywhere.
  // Building one takes 100 helium-3 to light it: about 18 minutes of an extractor on a full nuclear plant's power,
  // so a few solar panels can't start a fusion plant that then powers its own extractor (the Moon's ladder is nuclear first).
  fusion: {
    name: 'Fusion plant', short: 'Fusion', group: 'Energy', code: 20, color: '#ffb347',
    desc: 'Makes 24,000 MW from helium-3, ten nuclear plants\' worth, up to 0.04 helium-3/s, only as much as your country needs. Goes anywhere. Takes 100 helium-3 to light it: mine it first with a helium-3 extractor on a nuclear plant\'s power. Helium-3 comes from the Moon and other worlds: shuttles bring it home.',
    howTo: 'Vast power from helium-3, mined on the Moon and other worlds. Goes anywhere.',
    unlock: 2000, landing: 'moon', cost: { base: { iron: 2000, helium: 100 } }, gen: 24000,
    pictures: { base: { card: 'fusion', far: 'fusion' }, moon: { card: 'moonFusion', far: 'moonFusion' } },
    find: {
      painted: { base: 'fusion' }, draw: ['drawFusion', 'paintFusionBody', 'drawFarIcons'], rules: ['fusionLoad', 'fusionBlast'],
      settings: ['power.fusionHelium', 'weapons.fusion', 'supply.fusion'],
      note: 'On the map it is painted by code, not from a PNG. The little sun and the lasers are added live, so they are missing from the picture here.',
    },
  },

  // ---------- collectors: a deposit only produces once something works it. Early on that's people ----------
  cabin: {
    name: "Logger's cabin", short: 'Logger', group: 'Resources', code: 9, color: '#a0683e',
    desc: 'Build it in a forest: it cuts the trees within 4 tiles of it. Employs 5 of the country\'s people, who can\'t be sent anywhere. It can\'t go within 4 tiles of another cabin. Upgrade it into a sawmill and later an industrial mill.',
    howTo: 'Put it in a forest. Cuts wood within 4 tiles.',
    unlock: 0, cost: { base: { wood: 50, stone: 10 } }, workers: 5,
    on: ['forest'], works: 'trees', doing: 'Chopping', swing: 1.15,
    wrongSpot: { base: "Logger's cabins go in a forest: put it on the trees" },
    cantBuild: { moon: 'No trees' }, refusal: { moon: 'No camps on {world}: build a mining rig on the rock' },
    pictures: { base: { card: 'cabin', map: 'cabin' } },
    find: { draw: ['drawDetail', 'drawWorkers'], rules: ['recomputeHarvest', 'collectorNear'], settings: ['prodPerTile', 'collectorReach'] },
  },
  workshop: {
    name: 'Workshop', group: 'Resources', code: 24, color: '#cb7543',
    desc: 'Uses 6 MW to turn wood, stone and iron into parts. Pack field kits for long attacks or make cutting tools to raise wood, stone and iron output by up to 35%. Change orders on its card.',
    howTo: 'Build on your land. Starts packing field kits for attacks. Select it to change production.',
    unlock: 650, cost: { base: { wood: 120, stone: 80, iron: 50 } }, use: 6,
    cantBuild: { moon: 'No timber' }, refusal: { moon: 'Workshops need timber on Earth.' },
    pictures: { base: { card: 'workshop', map: 'workshop' } },
    find: { draw: ['skinOf'], rules: ['runWorkshops', 'setWorkOrder'], settings: ['workshop'] },
  },
  camp: {
    name: "Miner's camp", short: 'Miner', group: 'Resources', code: 10, color: '#c9a66b',
    desc: 'Build it on stone, iron or uranium: it mines the rock within 4 tiles of it. Employs 5 of the country\'s people, who can\'t be sent anywhere. It can\'t go within 4 tiles of another camp.',
    howTo: 'Put it on rocks. Mines stone, iron or uranium within 4 tiles.',
    unlock: 0, cost: { base: { wood: 10, stone: 50 } }, workers: 5,
    on: ['stone', 'iron', 'uranium'], works: 'rock', doing: 'Mining', swing: 0.95,
    wrongSpot: { base: "Miner's camps go on stone, iron or uranium: put it on the rock" },
    cantBuild: { moon: 'Build a mining rig' }, refusal: { moon: 'No camps on {world}: build a mining rig on the rock' },
    pictures: { base: { card: 'camp', map: 'camp' } },
    find: { draw: ['drawDetail', 'drawWorkers'], rules: ['recomputeHarvest', 'collectorNear'], settings: ['prodPerTile', 'collectorReach'] },
  },

  // ---------- weapons and defenses (what they fire is in WEAPONS, below) ----------
  mortar: {
    name: 'Mortar', group: 'Military', code: 12, color: '#8f7a52',
    desc: 'Fires by itself at the weapons and defenses of any player you are at war with, up to 22 tiles away, and at its cities when none are in range: each shell does the same damage as a missile, in a smaller blast. It destroys any weapon or building it hits, and a city falls to more shells the bigger it is: a Village to 1, a Metropolis to 4, an Ecumenopolis to 10. Shells cost 5 iron and reload in under 3 seconds. Holds fire when the country is down to 20 iron.',
    howTo: 'Shells enemies at war with you, by itself.',
    unlock: 300, cost: { base: { stone: 40, iron: 500 } }, weapon: 'shell', copyable: true,
    pictures: { base: { card: 'mortar', map: 'mortarBase', top: 'mortarTube', far: 'mortar' }, moon: { card: 'moonMortar' } },
    top: { rest: -0.91, turn: 9, kick: 0.12 },
    find: { draw: ['drawDefence', 'drawFarIcons'], rules: ['yourMortars', 'launchShot'], settings: ['weapons.shell', 'mortarReserve'] },
  },
  turret: {
    name: 'Gun turret', short: 'Turret', group: 'Military', code: 14, color: '#6f7a4a',
    desc: 'Guns down enemy soldiers pushing into your land near it, by itself: half of an attack every second, paying iron for every soldier, and while it fires the ground in its reach slows them to a crawl. Out of iron it falls silent and slows no one. Upgraded to a Heavy turret it reaches further and pays less iron per soldier; upgraded to a Fortress turret, no troops can take your land in its ring at all while you have iron. At every level it falls to 1 mortar shell or missile.',
    howTo: () => `Guns down ${Math.round(CFG.turret.levels[0].pct * 100)}% of an enemy push every second while it is in reach, and slows it to a crawl there. Upgrade it on its card.`,
    unlock: 400, cost: { base: { stone: 20, iron: 400 } }, gun: true, copyable: true,   // (a copy starts at level 1)
    pictures: { base: { card: 'turret', map: ['turretBase', 'turretBase2', 'turretBase3'], top: ['turretGun', 'turretGun2', 'turretGun3'],
      far: ['turret', 'turret2', 'turret3'] }, moon: { card: 'moonTurret' } },   // one for each level
    top: { rest: -Math.PI / 6, turn: 6, kick: 0.05, burst: true },
    find: {
      draw: ['drawDefence', 'drawFarIcons'], rules: ['upgradeTurret', 'turretsNow', 'turretRange', 'fortHolds', 'dropFort'], settings: ['turret'], levels: 'turret.levels',
      note: 'Each level has its own picture, dug in deeper: a sandbag pit, a steel ring with four blades (Steel Jaw), a star of blades round a furnace (Iron Maw), both by tools/turret_sprites.py. A soft glow breathes under the last two, by code. Its reach is a dashed ring of sandbags, a solid red line for the Fortress turret.',
    },
  },
  // Not a building on one tile: a line of stone, drawn like a bridge but over your own land (see walls.js). The cost here is one tile's.
  wall: {
    name: 'Wall', group: 'Military', span: true,
    desc: 'Drag across your land between two clear spots. Walls bend around buildings. No other player\'s troops, trucks or bridges get through it, however many come, and mortars don\'t scratch it: only 5 missiles on one spot, or a nuclear bomb, open a gap. Damage doesn\'t mend. Your own troops, trucks, roads and rail go through. Troops walk round an open end, so run it from shore to shore. Rockets fly over it and boats can land behind it. 10 stone for every tile, at most 60 tiles at a time.',
    howTo: () => say('Click one end, then the other, or drag. Right-click starts somewhere else.', 'Press on your land and drag. Let go to build it.'),
    unlock: 800, cost: { base: { stone: 10 } },
    pictures: { base: { card: 'wall' } },
    find: {
      draw: ['drawWalls', 'drawWallTower', 'drawWallGate', 'drawWallDamage'], rules: ['wallPlan', 'buildWall', 'wallStops', 'missileHitsWall', 'stoppedByWall'], settings: ['wall'],
      note: 'On the map it is drawn by code (walls.js), in each world\'s own stone (WALL_STONE), so a new picture only changes the icon.',
    },
  },
  airdef: {
    name: 'Air defense', short: 'Air def.', group: 'Military', code: 13, color: '#4f7f8c',
    desc: 'Shoots down shells and missiles aimed at anything within 14 tiles of it. Each interception costs 4 iron, then it reloads for 2 seconds. Falls to 1 mortar shell or missile. Uses 2 MW; short on power, it reloads slower.',
    howTo: 'Shoots down shells and missiles near it.',
    unlock: 500, cost: { base: { stone: 100, iron: 400 } }, use: 2, defense: true, copyable: true,
    pictures: { base: { card: 'airdef', map: 'airdefBase', top: 'airdefTop', far: 'airdef' }, moon: { card: 'moonAirdef' } },
    top: { rest: -0.61, turn: 12, kick: 0.08 },
    find: { draw: ['drawDefence', 'drawFarIcons'], rules: ['tryIntercept'], settings: ['airDefense'] },
  },
  silo: {
    name: 'Missile silo', short: 'Missile', group: 'Military', code: 11, color: '#6c7480',
    desc: 'Press F, then click a target up to 110 tiles away. Each missile costs 10 wood and 60 iron and destroys every weapon and building within 3.4 tiles of where it lands (the circle you aim with); a big plant, if the circle touches any part of it. Cities there are damaged: each missile takes one of a city\'s hits, so a Village falls to 1 missile, a Town to 2, a City to 3 and so on, up to 10 for an Ecumenopolis, and it stops growing for a while. Whoever captures the ruins salvages a quarter of the goods stored there. Uses 3 MW; short on power, it reloads slower.',
    howTo: () => `${say('Press F, then click', 'Tap Fire, then tap')} a target to fire a missile.`,
    unlock: 600, cost: { base: { stone: 100, iron: 400 } }, use: 3, weapon: 'missile', aimed: true, copyable: true,
    pictures: { base: { card: 'silo', map: 'silo' }, moon: { card: 'moonSilo' } },
    find: { draw: ['drawDetail', 'drawFarIcons'], rules: ['fireCmd', 'fireMissile', 'fireIntoSpace'], settings: ['weapons.missile', 'spaceShot'] },
  },
  nuke: {
    name: 'Nuclear silo', short: 'Nuke silo', group: 'Military', code: 18, color: '#4a5a3a',
    desc: 'Press K, then click a target up to 220 tiles away. Each nuclear bomb costs 200 iron and 20 uranium and wipes out everything within 16 tiles: every building, every city and everyone living there, yours too, and each city\'s share of its country\'s goods burns with it. Air defense can\'t stop it. If the silo itself is destroyed, it goes up in the same blast, so build it away from your cities. Reloads for 45 seconds. Uses 15 MW; short on power, it reloads slower.',
    howTo: () => `${say('Press K, then click', 'Tap Nuke, then tap')} a target. Wipes out everything nearby, yours too.`,
    unlock: 2500, cost: { base: { iron: 400, uranium: 60 } }, use: 15, weapon: 'nuke', aimed: true, copyable: true,
    pictures: { base: { card: 'nuke', map: 'nuke' }, moon: { card: 'moonNuke' } },
    find: {
      draw: ['drawDetail', 'drawFarIcons'], rules: ['fireCmd', 'fireMissile', 'nukeBlast'], settings: ['weapons.nuke', 'spaceShot'],
      note: 'The code uses "nuke" for both the building and its bomb: the building is ITEMS.nuke, the bomb is WEAPONS.nuke. Its Moon card is this picture recoloured in pictures.js (SVG.moonNuke).',
    },
  },

  // ---------- space ----------
  // Ice drills turn polar ice into rocket fuel and pipe it to the launch pads, whose rockets hold it.
  // `fuel`: made a second on full power; `reach`: how far its pipe goes to a pad or another pipe.
  drill: {
    name: 'Ice drill', group: 'Resources', code: 15, color: '#7fb8d8',
    desc: 'Only on polar ice, or the ice of another world (the Moon, Aries, Athena, Triton and Amphitrite have it). Drills ice into icy rocket fuel: 0.5 fuel/s on full power, and it draws a hungry 100 MW. Its pipe lays itself onto the nearest pipe or launch pad within 30 tiles, so your drills join into one network to your pads; with no pad on its network, it waits.',
    howTo: 'Goes on ice: at the poles, or on a world that has some, like the Moon. Makes rocket fuel for a launch pad.',
    unlock: 800, cost: { base: { stone: 20, iron: 25 } }, use: 100, fuel: 0.5, reach: 30, copyable: true,
    cantBuild: forWorlds(noIceOn, 'No ice'),
    refusal: forWorlds(noIceOn, 'No ice drills on {world}: it has no ice. Shuttles to it fuel at the pad they come from'),
    pictures: { base: { card: 'drill', map: 'drill' }, moon: { card: 'moonDrill' } },
    find: { draw: ['drawDrill', 'drawPipes'], rules: ['buildPipes', 'drillRate'] },
  },
  // Helium-3: a few glittering deposits on the Moon and on other worlds, worked only by this, and only with a lot of power: the dust is
  // baked at furnace heat to drive the gas out, so one extractor takes a whole nuclear plant's output.
  extractor: {
    name: 'Helium-3 extractor', bar: 'He-3 extractor', short: 'Helium-3', group: 'Resources', code: 19, color: '#d6dcea',
    desc: 'Build it on a helium-3 deposit (on the Moon and other worlds, not at home): it bakes the helium-3 out of the glittering dust within 4 tiles in a red-hot kiln. Runs on 2,400 MW, a whole nuclear plant\'s worth. No power, no output. Its tanks hold 150 helium-3.',
    howTo: 'Put it on glittering helium-3 dust, on the Moon or another world. Needs 2,400 MW: a whole nuclear plant.',
    unlock: 1500, landing: 'moon', cost: { base: { stone: 200, iron: 150 } }, use: 2400,
    on: ['helium'], works: 'helium-3',
    wrongSpot: { base: 'Helium-3 extractors go on the glittering helium-3 dust (on the Moon and other worlds)' },
    cantBuild: { base: 'Only on other worlds', moon: false },
    store: { base: { helium: 150 } },   // its tanks: room to save up the 100 helium-3 a fusion plant takes (a Moon base stores only ~20)
    pictures: { base: { card: 'extractor', map: 'extractor' } }, size: 2.4,   // a big plant: its picture is 64x64
    find: { draw: ['drawKiln'], rules: ['recomputeHarvest', 'effortOf'], settings: ['prodPerTile', ...Object.keys(WORLDS).filter(w => w !== 'base').map(w => `WORLDS.${w}.ores.helium`)] },
  },
  pad: {
    name: 'Launch pad', group: 'Transport', code: 16, color: '#c9ced3',
    desc: 'Has its own depot (100 stone, 150 iron; on another world 500 stone, 2,500 iron and 150 uranium, room for what the shuttles bring up). Builds a rocket at once, for 100 iron, whenever it has none and you have 120 iron (it keeps 20 back for you); else it waits for the iron. The pad holds the rocket\'s fuel: the ice drills on its pipe network pump it in, 0.5/s for each drill, so more drills fuel it faster (pads on one network share). Where there is no ice (Vulcan) it builds no rockets: it only takes in shuttles. Send a rocket from its card and pick a spot on Earth or another world: it flies and lands there by itself, with settlers and up to 1,000 stone and 1,000 iron for a new colony. A pad built within 8 tiles of one on a shuttle route, at either end, joins that route with one more shuttle.',
    howTo: 'Builds rockets. Ice drills fuel them. Send one and pick where it lands.',
    unlock: 800, cost: { base: { stone: 80, iron: 60 } },
    store: { base: { stone: 100, iron: 150 }, moon: { stone: 500, iron: 2500, uranium: 150 } },   // a big depot on another world, for the shuttles' loads
    pictures: { base: { card: 'pad', map: 'padDeck', far: 'pad' } }, size: 1.7,
    find: {
      draw: ['drawRockets'], rules: ['stepRockets', 'launchRocket', 'padJoins'], settings: ['joinReach', 'rocket.iron', 'rocket.ironReserve', 'rocket.tank'],
      note: 'The rocket standing on it is a separate skin (see Rocket). The two gantry arms are drawn by code.',
    },
  },
  // The late-game goal: a star dock builds fusion warships (see stepDocks). On any world, only for an empire that
  // has landed on the Moon, reached `peak` people and has a fusion plant, and it runs on a fusion plant's worth of power. Its depot holds
  // what a warship is built from, and it is the only place a warship refuels its helium-3.
  dock: {
    name: 'Star dock', group: 'Military', code: 21, color: '#ff8a2a',
    desc: 'The late-game goal. Goes on any world, Earth too, with nothing else built close by, and only once you have a fusion plant. Press Build a warship on its card: a fusion warship takes about a minute and a vast amount of iron, stone and uranium, paid a little at a time as it goes up (short of any of it, it goes on more slowly, using what comes in). As soon as it\'s built the dock fills the warship\'s tank with helium-3: the only place a warship can refuel. Send it somewhere: pick a world and a spot, and it flies there and lands by itself. Uses 4,000 MW. Its depot holds 6,000 iron, 3,000 stone, 300 uranium and 300 helium-3.',
    howTo: () => `The late-game goal: builds fusion warships. Goes on any world, once you have a fusion plant, on a clear patch of your land ${2 * DOCK_SPAN.w + 1} tiles across and ${2 * DOCK_SPAN.h + 1} deep.`,
    unlock: 5000, landing: 'moon', peak: 5000, cost: { base: { stone: 2500, iron: 2400, uranium: 100, helium: 100 } }, use: 4000,
    store: { base: { stone: 3000, iron: 6000, uranium: 300, helium: 300 } },
    pictures: { base: { card: 'dock', far: 'dock' } }, size: 4,
    find: {
      painted: { base: 'dock' }, draw: ['drawDock'], rules: ['stepDocks', 'startShip', 'launchShip', 'sendShip', 'shipPlan', 'landShip'], settings: ['warship.dockR', 'warship.build', 'warship.cost'],
      note: 'On the map it is painted by code, not from a PNG.',
    },
  },
};
// The worlds that wear the Moon's pictures in their own dust (`dusty` in a world's look): moonRig is ariesRig on Aries. (Made by
// tools/world_sprites.py. The glass city before the last is the same everywhere, and a small moon has no great city.)
for (const w in WORLDS) if (WORLDS[w].look.dusty) for (const item of Object.values(ITEMS)) {
  const P = item.pictures, own = n => (n === 'moonSettle4' || n.endsWith('5') && !WORLDS[w].topCity ? n : n.replace(/^moon/, w));
  if (!P.moon || item.vehicle || forWorld(item.cantBuild, w)) continue;
  P[w] = Object.fromEntries(Object.entries(P.moon).map(([place, n]) => [place, Array.isArray(n) ? n.map(own) : own(n)]));
}

// What the weapons fire. `cost`: each shot, by world. `range` and `radius` (of the blast) in tiles, `reload` in seconds.
const WEAPONS = {
  // a mortar shell does a missile's damage (the owner's choice), in a smaller blast: one wrecks any building but a city
  // (`weaponHits`: how many shells a weapon falls to), and a city falls to its level's `hits` of them
  shell:   { name: 'Mortar shell', range: 22, reload: 2.5, radius: 1.5, damage: 999, weaponHits: 1, kill: 0.05, perLevel: true, speed: 9, minDur: 1.4, arc: 0.6, cost: { base: { iron: 5 } } },
  // a missile: `perLevel` = a city it lands on loses 1 / its level's `hits` of its health (CFG.settlement), so a Village falls
  // to 1 missile, a Town to 2, a City to 3, a Metropolis to 4 ... an Ecumenopolis to 10
  missile: { name: 'Missile', range: 110, reload: 10, radius: 3.4, damage: 999, kill: 0.05, perLevel: true, speed: 14, minDur: 3.5, arc: 0.35,
             cost: { base: { wood: 10, iron: 60 }, moon: { iron: 70 } } },   // no wood on the Moon; damage 999: one missile wrecks any building but a city (turrets and air defense too)
  // a nuclear bomb: `wipe` destroys every building in the blast, cities included, and kills everyone living there;
  // `noIntercept`: air defense can't touch it
  nuke:    { name: 'Nuclear bomb', range: 220, reload: 45, radius: 16, shape: 1, wipe: true, noIntercept: true, speed: 16, minDur: 6, arc: 0.35, cost: { base: { iron: 200, uranium: 20 } } },
  // not a weapon you fire: what a warship's reactor or a nuked fusion plant does. `noBlame`: no one started a war by it
  fusion:  { name: 'Fusion blast', radius: 90, wipe: true, noIntercept: true, noBlame: true, shape: 1 },   // shape 1: inShrapnel
  // nor this: a nuclear plant or silo that is destroyed goes up like a nuclear bomb (same size and shape). Its blame goes to
  // whoever destroyed it (m.player, carried over from the shot), as if they had nuked it
  meltdown: { name: 'Nuclear plant or silo blast', radius: 16, wipe: true, noIntercept: true, shape: 1 },
};
