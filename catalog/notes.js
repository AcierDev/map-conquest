'use strict';
// The only handwritten part of the catalog: which looks belong to which item, where its code is, and anything
// surprising about it. Names, prices, unlocks, descriptions, settings and pictures come from the game (see build.js).
//
// looks:    [label, sprite name]: a key of SHAPES in prototype/game.js
// angles:   strips in prototype/sprites/angles/     fx: effect strips in prototype/sprites/
// live:     [label, painter]: big landmarks painted by code; the page runs the game's own painter (PAINTERS in build.js)
// draw:     functions that draw it on the map       code: functions that hold its rules
// settings: paths in CFG                            table: a CFG list to show as a table
// build.js stops if a sprite, function or setting named here no longer exists, or if a building or sprite is missing here.

const numbered = (names, label) => names.map((n, i) => [`${label} ${i + 1}`, n]);

module.exports = {
  // one entry for every key of CFG.buildings
  items: {
    settlement: {
      looks: [['Build menu', 'settlement'], ['Village', 'settle1'], ['Town', 'settle2'], ['City', 'settle3'], ['Metropolis and up', 'settle4'],
        ['Moon: build menu', 'moonSettlement'], ['Moon Village', 'moonSettle1'], ['Moon Town', 'moonSettle2'], ['Moon City', 'moonSettle3'],
        ['Moon Metropolis and up', 'moonSettle4'], ['Moonopolis', 'moonSettle5']],
      draw: ['settleSprite', 'drawSettlementDetail', 'drawMoonopolisLights'], code: ['upgradeCity', 'upgradeStep', 'settlementCap'],
      settings: ['settlement', 'cityHp', 'underFire', 'storage'], table: 'settlement.levels',
      note: 'Metropolis, Megacity and Megalopolis share one picture, drawn bigger at each level. The houses around a city are separate skins: see Houses.',
    },
    ruin: {
      looks: [['Stand-in', 'ruin'], ['Village', 'ruin1'], ['Town', 'ruin2'], ['City', 'ruin3'], ['Metropolis and up', 'ruin4'],
        ['Moon Village', 'moonRuin1'], ['Moon Town', 'moonRuin2'], ['Moon City', 'moonRuin3'], ['Moon Metropolis and up', 'moonRuin4'], ['Moonopolis', 'moonRuin5']],
      draw: ['ruinSprite', 'drawRuinDetail'], code: ['ruinCity', 'stepRuins', 'takeSpoils'],
      note: 'Never built: it is what a city shelled to nothing leaves. The pictures are made from the city pictures, so redo them after changing a city.',
    },
    station: {
      looks: [['Build menu', 'station'], ['On the map', 'stationHouse'], ['Moon: build menu', 'moonStation'], ['Moon: on the map', 'moonStationHouse']],
      draw: ['drawRailStation'], code: ['launchVehicle', 'railHome'], settings: ['joinReach', 'routeReach', 'railReach', 'railPerTile'],
    },
    port: { looks: [['Build menu', 'port'], ['On the map', 'portHouse']], draw: ['drawPort', 'portPier'], code: ['launchVehicle'], settings: ['joinReach', 'routeReach'] },
    bridge: {
      looks: [['Build menu', 'bridge']], draw: ['drawBridge'], code: ['bridgePlan', 'bridgeCost', 'buildBridge'], settings: ['bridge'],
      note: 'On the map it is drawn by code, stretched to its length, so a new picture only changes the icon.',
    },
    truck: {
      looks: [['Build menu', 'truck'], ['Moon: build menu', 'moonTruck']], angles: ['truck', 'crawler'],
      draw: ['drawVehicle', 'drawAngled'], code: ['launchVehicle', 'settleExpedition'], settings: ['drive.truck', 'truckSpeed', 'expeditionKit'],
      note: 'On the Moon it is the crawler. Not in the build menu: it is launched from a station\'s card.',
    },
    boat: {
      looks: [['Build menu', 'boat']], angles: ['boat'], draw: ['drawVehicle', 'drawAngled', 'drawWake'], code: ['launchVehicle', 'settleExpedition'],
      settings: ['drive.boat', 'expeditionKit'], note: 'Not in the build menu: it is launched from a port\'s card.',
    },
    burner: { looks: [['Everywhere', 'burner']], draw: ['drawBurnerSmoke'], code: ['newPower'], settings: ['power.burnerWood'] },
    rig: { looks: [['Everywhere', 'rig'], ['Moon', 'moonRig']], draw: ['skinOf', 'drawDrill'], code: ['recomputeHarvest', 'effortOf'], settings: ['power.rigMult', 'prodPerTile', 'collectorReach'] },
    solar: { looks: [['Everywhere', 'solar'], ['Moon: build menu', 'moonSolar']], draw: ['drawDetail'], code: ['newPower'] },
    nuclear: {
      looks: [['Build menu', 'nuclear'], ['Moon: build menu', 'moonNuclear']], live: [['On the map', 'nuclear'], ['Moon: on the map', 'moonNuclear']],
      draw: ['drawNuclear', 'paintNukeBody', 'drawMoonNuclear', 'paintMoonNukeBody'], code: ['nukeLoad', 'meltdown'], settings: ['power.nukeUranium', 'weapons.meltdown', 'supply.nuke'],
      note: 'On the map it is painted by code, not from a PNG: change the paint functions. Steam, fans and glow are added live.',
    },
    fusion: {
      looks: [['Build menu', 'fusion'], ['Moon: build menu', 'moonFusion']], live: [['On the map', 'fusion']],
      draw: ['drawFusion', 'paintFusionBody'], code: ['fusionLoad', 'fusionBlast'], settings: ['power.fusionHelium', 'weapons.fusion', 'supply.fusion'],
      note: 'On the map it is painted by code, not from a PNG. The little sun and the lasers are added live, so they are missing from the picture here.',
    },
    cabin: { looks: [['Everywhere', 'cabin']], draw: ['drawDetail', 'drawWorkers'], code: ['recomputeHarvest', 'collectorNear'], settings: ['prodPerTile', 'collectorReach'] },
    camp: { looks: [['Everywhere', 'camp']], draw: ['drawDetail', 'drawWorkers'], code: ['recomputeHarvest', 'collectorNear'], settings: ['prodPerTile', 'collectorReach'] },
    mortar: {
      looks: [['Build menu', 'mortar'], ['Map: base', 'mortarBase'], ['Map: turning top', 'mortarTube'], ['Moon: build menu', 'moonMortar']],
      draw: ['drawDefence'], code: ['yourMortars', 'launchShot'], settings: ['weapons.shell', 'mortarReserve'],
    },
    turret: {
      looks: [['Build menu', 'turret'], ['Map: base', 'turretBase'], ['Map: turning gun', 'turretGun'], ['Moon: build menu', 'moonTurret']],
      draw: ['drawDefence'], code: ['upgradeTurret', 'turretsNow', 'turretRange'], settings: ['turret'], table: 'turret.levels',
      note: 'All three levels use the same picture. Upgrades add gold chevrons, and the Fortress turret a green glow, by code.',
    },
    airdef: {
      looks: [['Build menu', 'airdef'], ['Map: base', 'airdefBase'], ['Map: turning top', 'airdefTop'], ['Moon: build menu', 'moonAirdef']],
      draw: ['drawDefence'], code: ['tryIntercept'], settings: ['airDefense'],
    },
    silo: { looks: [['Everywhere', 'silo'], ['Moon: build menu', 'moonSilo']], draw: ['drawDetail', 'drawSiloIcons'], code: ['fireCmd', 'fireMissile', 'fireIntoSpace'], settings: ['weapons.missile', 'spaceShot'] },
    nuke: {
      looks: [['Everywhere', 'nuke'], ['Moon: build menu', 'moonNuke']], draw: ['drawDetail', 'drawSiloIcons'], code: ['fireCmd', 'fireMissile', 'nukeBlast'],
      settings: ['weapons.nuke', 'spaceShot'], note: 'The code uses "nuke" for both the building and its bomb: the building is CFG.buildings.nuke, the bomb is CFG.weapons.nuke.',
    },
    drill: { looks: [['Everywhere', 'drill'], ['Moon: build menu', 'moonDrill']], draw: ['drawDrill', 'drawPipes'], code: ['buildPipes', 'drillRate'] },
    extractor: { looks: [['Everywhere', 'extractor']], draw: ['drawKiln'], code: ['recomputeHarvest', 'effortOf'], settings: ['prodPerTile', 'moon.helium'] },
    dock: {
      looks: [['Build menu', 'dock']], live: [['On the map, with a warship', 'dock']], draw: ['drawDock'], code: ['stepDocks', 'startShip', 'launchShip'], settings: ['warship.dockR', 'warship.build', 'warship.cost'],
      note: 'On the map it is painted by code, not from a PNG.',
    },
    pad: {
      looks: [['Build menu', 'pad'], ['On the map', 'padDeck']], draw: ['drawRockets'], code: ['stepRockets', 'launchRocket'], settings: ['rocket.iron', 'rocket.ironReserve', 'rocket.tank'],
      note: 'The rocket standing on it is a separate skin (see Rocket). The two gantry arms are drawn by code.',
    },
  },

  // everything else that has a look or numbers of its own
  things: {
    houses: {
      name: 'Houses', group: 'Scenery', about: 'The homes that spread around a city as it fills. The game picks one look for each spot.',
      looks: [...numbered(['house', 'houseB', 'houseC', 'houseD'], 'Cottage'), ...numbered(['house2', 'house2B', 'house2C'], 'Townhouse'), ...numbered(['house3', 'house3B', 'house3C'], 'City block'),
        ...numbered(['moonHouse', 'moonHouseB', 'moonHouseC'], 'Moon home'), ...numbered(['moonHouse2', 'moonHouse2B'], 'Moon townhouse'), ...numbered(['moonHouse3', 'moonHouse3B'], 'Moon city block'),
        ['Ruined cottage', 'ruinHouse'], ['Ruined townhouse', 'ruinHouse2'], ['Ruined city block', 'ruinHouse3'], ['Ruined Moon home', 'moonRuinHouse']],
      draw: ['lookOf', 'ruinHouseLook', 'drawSettlementDetail'],
      note: 'To add another look: the PNG, a SHAPES entry, its name in sprites.json, and its name in HOUSE_LOOKS or MOON_LOOKS.',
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
      name: 'Fusion warship', group: 'Vehicles', about: 'Built at a star dock on the Moon, with a laser that burns whatever it sweeps over.', live: [['Ready to fly', 'warship'], ['Half built', 'warshipHalf']],
      draw: ['WARSHIP', 'drawFlights', 'drawLasers'], code: ['stepDocks', 'stepLasers', 'laserBurn', 'shipHit', 'shipDies'], settings: ['warship'],
      note: 'Painted by code, not from a PNG: edit WARSHIP in game.js.',
    },
    trees: {
      name: 'Trees', group: 'Deposits', about: 'Forest, worked by logger\'s cabins for wood.', looks: [['Icon', 'tree'], ...numbered(['treeA', 'treeB', 'treeC', 'treeD'], 'Tree')],
      draw: ['drawDepositsDetail'], settings: ['prodPerTile'], note: 'Drawn thousands of times on screen, so a new look here changes the whole map.',
    },
    stone: {
      name: 'Stone', group: 'Deposits', about: 'Worked by miner\'s camps and mining rigs.', looks: [['Icon', 'rock'], ...numbered(['rockA', 'rockB', 'rockC'], 'Rock')],
      draw: ['drawDepositsDetail'], settings: ['prodPerTile', 'moon.stonePer'],
    },
    iron: {
      name: 'Iron ore', group: 'Deposits', about: 'Worked by miner\'s camps and mining rigs.', looks: [['Icon', 'ore'], ...numbered(['oreA', 'oreB', 'oreC'], 'Ore')],
      draw: ['drawDepositsDetail'], settings: ['prodPerTile', 'moon.ironPer'],
    },
    uranium: {
      name: 'Uranium', group: 'Deposits', about: 'Green crystals in dark rock. Fuel for nuclear plants and bombs.', looks: [['Icon', 'uranium']],
      draw: ['drawDepositsDetail', 'drawUraniumGlow'], settings: ['prodPerTile', 'moon.uraniumPer', 'moon.uraniumSize'], note: 'The green glow on the map is drawn by code.',
    },
    helium: {
      name: 'Helium-3', group: 'Deposits', about: 'Glittering dust on the Moon. Fuel for fusion plants and the warship.', looks: [['Icon', 'helium']],
      draw: ['drawDepositsDetail', 'heliumGlitter'], settings: ['prodPerTile', 'moon.helium'], note: 'The glitter on the map is drawn by code.',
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
