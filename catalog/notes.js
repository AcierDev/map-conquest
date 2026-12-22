'use strict';
// Everything with a look or numbers of its own that isn't an item: houses, scenery, deposits, effects, icons ... Which looks
// belong to it, where its code is, and anything surprising about it. Buildings and vehicles are in prototype/items.js.
//
// looks:    [label, sprite name]: a key of SHAPES in prototype/pictures.js
// angles:   strips in prototype/sprites/angles/     fx: effect strips in prototype/sprites/
// live:     [label, painter]: big landmarks painted by code; the page runs the game's own painter (PAINTERS in build.js)
// draw:     functions that draw it on the map       code: functions that hold its rules
// settings: paths in CFG                            table: a CFG list to show as a table
// build.js stops if a sprite, function or setting named here no longer exists, or if a sprite is on no page.

const numbered = (names, label) => names.map((n, i) => [`${label} ${i + 1}`, n]);
// the worlds that wear the Moon's pictures in their own dust (`dusty` in world-sheets.js)
const DUSTY = ['Aries', 'Vulcan', 'Athena', 'Hermes', 'Hephaestus', 'Triton', 'Amphitrite'];

module.exports = {
  // everything else that has a look or numbers of its own
  things: {
    houses: {
      name: 'Houses', group: 'Scenery', about: 'The homes that spread around a city as it fills. The game picks one look for each spot.',
      looks: [...numbered(['house', 'houseB', 'houseC', 'houseD'], 'Cottage'), ...numbered(['house2', 'house2B', 'house2C'], 'Townhouse'), ...numbered(['house3', 'house3B', 'house3C'], 'City block'), ...numbered(['house4', 'house4B'], 'Glass tower'),
        ...numbered(['moonHouse', 'moonHouseB', 'moonHouseC'], 'Moon home'), ...numbered(['moonHouse2', 'moonHouse2B'], 'Moon townhouse'), ...numbered(['moonHouse3', 'moonHouse3B'], 'Moon city block'),
        ['Ruined cottage', 'ruinHouse'], ['Ruined townhouse', 'ruinHouse2'], ['Ruined city block', 'ruinHouse3'], ['Ruined Moon home', 'moonRuinHouse'],
        ...DUSTY.flatMap(w => { const k = w.toLowerCase() + 'House'; return [...numbered([k, k + 'B', k + 'C'], w + ' home'), ...numbered([k + '2', k + '2B'], w + ' townhouse'), [`Ruined ${w} home`, w.toLowerCase() + 'RuinHouse']]; })],
      draw: ['lookOf', 'ruinHouseLook', 'drawSettlementDetail'],
      note: 'To add another look: the PNG, a SHAPES entry, its name in sprites.json, and its name in HOUSE_SETS. Those of worlds beyond the Moon are recoloured from the Moon ones by tools/world_sprites.py.',
    },
    train: {
      name: 'Train', group: 'Vehicles', about: 'Runs along a rail supply line by itself, carrying people and goods.', looks: [['Engine', 'engine'], ['Wagon', 'wagon']], angles: ['engine', 'wagon', 'wagonFull'],
      draw: ['drawVehicles', 'drawAngled'], code: ['loadAt', 'unloadAt'], settings: ['vehicles.rail', 'trainSpeed'],
    },
    ship: {
      name: 'Cargo ship', group: 'Vehicles', about: 'Runs along a shipping lane by itself, carrying people and goods.', looks: [['Everywhere', 'ship']], angles: ['ship'],
      draw: ['drawVehicles', 'drawAngled', 'drawWake'], code: ['loadAt', 'unloadAt'], settings: ['vehicles.sea', 'shipSpeed'],
    },
    rocket: {
      name: 'Rocket', group: 'Vehicles', about: 'Built by a launch pad. You fly it, or it flies itself between two linked pads as a supply shuttle.', looks: [['Everywhere', 'rocket']],
      draw: ['drawRocketImg', 'drawFlights', 'drawShuttle', 'drawFire'], code: ['launchRocket', 'stepRockets', 'settleRocket'], settings: ['rocket', 'vehicles.rocket'],
    },
    warship: {
      name: 'Fusion warship', group: 'Vehicles', about: 'Built at a star dock, with a laser that burns whatever it sweeps over.', live: [['Ready to fly', 'warship'], ['Half built', 'warshipHalf']],
      draw: ['WARSHIP', 'drawFlights', 'drawLasers'], code: ['stepDocks', 'sendShip', 'shipPlan', 'landShip', 'stepLasers', 'laserBurn', 'shipHit', 'shipDies'], settings: ['warship'],
      note: 'Painted by code, not from a PNG: edit WARSHIP in warship.js.',
    },
    trees: {
      name: 'Trees', group: 'Deposits', about: 'Forest, worked by logger\'s cabins for wood.', looks: [['Icon', 'tree'], ...numbered(['treeA', 'treeB', 'treeC', 'treeD'], 'Tree')],
      draw: ['drawDepositsDetail'], settings: ['prodPerTile'], note: 'Drawn thousands of times on screen, so a new look here changes the whole map.',
    },
    stone: {
      name: 'Stone', group: 'Deposits', about: 'Worked by miner\'s camps and mining rigs.', looks: [['Icon', 'rock'], ...numbered(['rockA', 'rockB', 'rockC'], 'Rock')],
      draw: ['drawDepositsDetail'], settings: ['prodPerTile', 'WORLDS.moon.ores.stone'],
    },
    iron: {
      name: 'Iron ore', group: 'Deposits', about: 'Worked by miner\'s camps and mining rigs.', looks: [['Icon', 'ore'], ...numbered(['oreA', 'oreB', 'oreC'], 'Ore')],
      draw: ['drawDepositsDetail'], settings: ['prodPerTile', 'WORLDS.moon.ores.iron'],
    },
    uranium: {
      name: 'Uranium', group: 'Deposits', about: 'Green crystals in dark rock. Fuel for nuclear plants and bombs.', looks: [['Icon', 'uranium']],
      draw: ['drawDepositsDetail', 'drawUraniumGlow'], settings: ['prodPerTile', 'WORLDS.moon.ores.uranium'], note: 'The green glow on the map is drawn by code.',
    },
    helium: {
      name: 'Helium-3', group: 'Deposits', about: 'Glittering dust on the Moon and every other world but home. Fuel for fusion plants and the warship.', looks: [['Icon', 'helium']],
      draw: ['drawDepositsDetail', 'heliumGlitter'], settings: ['prodPerTile', 'WORLDS.moon.ores.helium'], note: 'The glitter on the map is drawn by code.',
    },
    icons: {
      name: 'Icons', group: 'Icons', about: 'Small pictures in the top bar, on cards and in prices.', looks: [['People', 'person'], ['Power', 'bolt'], ['Wood', 'log'], ['Rocket fuel', 'fuel']],
      draw: ['iconFill'], note: 'Stone, iron, uranium and helium-3 use the icon on their own page under Deposits.',
    },
    blasts: {
      name: 'Explosions', group: 'Effects', about: 'Shell and missile hits, shots brought down in the air, and the mark they leave.',
      fx: [['Shell hit', 'blastS'], ['Missile hit', 'blastM'], ['Shot down in the air', 'blastA'], ['Scorch mark', 'scorch']],
      draw: ['drawFx', 'drawMissiles', 'drawMushroom', 'drawNovas'], settings: ['weapons'], note: 'Mushroom clouds and fusion blasts have no picture here: code draws them (drawMushroom, drawNovas).',
    },
  },
};
