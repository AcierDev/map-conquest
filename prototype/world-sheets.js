'use strict';
/*
 * WORLDS: one settings sheet for each world you can live on. Loaded first of all.
 *
 * To change a world, change its sheet. To add one, copy the Moon's sheet, give it a new name and number, and see
 * docs/worlds-plan.md. What an ITEM costs, or whether it can be built, on each world is in items.js, under the same names.
 *
 * A sheet only says what is special about a world. Under `copies` it names a world it is like: its power, supplies,
 * cities, flight and look are that world's, except for the lines it writes itself, and so are its prices and pictures in
 * items.js. A world must come after the one it copies and the one it circles.
 *
 * WHAT A SHEET HAS
 *   num       its number. Rockets and saves use it: never change one, never use one again for another world
 *   name      'Moon'. `the`: how it reads in a sentence, if that is different ('the Moon')
 *   icon      its emoji, in lists
 *   grid      where it lies on the one big map all worlds share (MAP): its first column x, first row y, and `size`, how
 *             many tiles wide and high its square is (twice its radius and a few more). Squares must not overlap
 *   sky       radius   how big it is, in tiles of ground from the middle to the edge
 *             around   the world it circles, or 'sun', or a gas giant ('zeus', 'poseidon': CFG.planets)
 *             orbit    how far out: x the radius of the world it circles, or x your world's distance from the sun
 *             period   seconds for one time round (0: what gravity gives. Round a gas giant, always say). Below 0: backwards
 *             spin     seconds for one turn on itself ('locked': it keeps one face to what it circles)
 *             start    two numbers that pick where on its circle each map starts it
 *   needs     what you must have done before you may settle there: { landedOn: 'moon', people: 5000 }. Empty: nothing. A list of
 *             worlds: any one of them (the moons of one planet)
 *   ground    make     which maker in ground.js lays its ground (GROUND_MAKERS). The other lines are that maker's settings
 *             seed     added to the map's number, so that no two worlds come out alike
 *             names    the kinds of ground it has, in the maker's order
 *             poles    from this share of the way from its middle to its top and bottom, the ground counts as 'Poles'
 *             sea      false: it has no sea
 *             lava     the kind of ground that is lava: no one's, and nothing can stand on it, cross it or come down on it
 *   ores      what lies in the ground, laid in this order (no `ice`: no rocket fuel can be made there, so a pad on it only takes
 *             in shuttles, which fuel at their other end: makesFuel in worlds.js):
 *             on       which ground it starts on and spreads over, and how readily: 1 always, 0.25 one try in four
 *             per      one deposit for so many tiles of ground, or `count`: so many in all
 *             size     how many tiles a deposit has, from and to
 *             apart    no two of them closer than this many tiles. With `then`: lay up to so many more, this close
 *             poles    true: half at each pole, more and bigger the nearer the pole (`thick`: how sharply)
 *   power     sun      how strong its sunlight is: a solar panel makes this many times what it makes at home
 *   supplies  trip     seconds a shuttle takes to or from here (between two planets, the longer of the two; between worlds of
 *                      one planet, home's)
 *             never    goods nobody needs there, so shuttles don't bring them unless something asks for them
 *   cities    levels   what its cities are called as they grow (left out: the names in CFG.settlement: `levels` on Earth, else `awayLevels`)
 *             names    the names its colonies take
 *             titles   their full names as they grow, one line for each size
 *   topCity   the name of its great city, the last level. Left out (it isn't copied): its cities stop one level below
 *   flight    how a rocket flies over its ground (home's air and its space are in CFG.rocket.flight). `cruise`: seconds it takes
 *             to fly itself there from another planet (between two, the longer of theirs; the shorter trips are in CFG.rocket.cruise)
 *   look      its colours and which pictures it uses. Nothing here changes the game, only what you see
 *             card     what is behind the pictures on its build bar
 *             text, dot, glow, orbit   from far off: its name, the dot it is, the glow round it, its circle
 *             houses   whose houses stand round its cities ('home' or 'moon': HOUSE_SETS in pictures.js)
 *             roads    false: trucks leave tracks in the dust instead
 *             sleepers what lies under its rails
 *             dust     how light the dust is that rockets and trucks throw up, from and to. dustTint: its colour, as how much
 *                      red, green and blue (1 is all of it: grey)
 *             ore      the colour an ore's ground has from far off, where the usual one would not show: { iron: [from, to] }
 *             dusty    its buildings are the Moon's in its own dust (PNGs made by tools/world_sprites.py), and these are the
 *                      colours of what is drawn instead: a house from far off (roof, wall, and the wall of a bigger one), and
 *                      the plate of a nuclear silo (and its edge)
 *             uraniumGlows   its uranium glows green, as at home
 *             topCity  how its great city is drawn: `tiles` wide, set `lift` tiles up, `lights` the picture its lit windows fit
 *   key       the key that locks the view onto it, if it has one
 */

// the one big map every world has its square on: how many tiles wide, and how many rows
// (Rows may be added at the end: saves still open)
const MAP = { wide: 1000, rows: 2172 };

const WORLDS = {
  // ---------- your own world ----------
  // Its ground, sea and ores are made by generateWorld in ground.js, with the settings in CFG.
  base: {
    num: 1, name: 'your world', icon: '🌍',
    grid: { x: 0, y: 0, size: 1000 },
    sky: { radius: 498 },
    needs: {},
    ground: { sea: true },
    power: { sun: 1 },
    supplies: { trip: 75, never: [] },
    cities: {},
    flight: { g: 1.5 },                                  // how hard it pulls a rocket down
    look: { houses: 'home', roads: true, sleepers: '#6b4f3a', dustTint: [1, 1, 1], uraniumGlows: true },
  },

  // ---------- the Moon ----------
  // Where you land decides what you mine: uranium on the dark basalt plains, iron and most stone on the highlands, and
  // ice near the poles, in craters the sun never reaches.
  moon: {
    num: 2, name: 'Moon', the: 'the Moon', icon: '🌙', key: 'l',
    copies: 'base',
    grid: { x: 367, y: 1004, size: 266 },
    // a tenth of the real distance (the real Moon is about 60 Earth radii away), so the pair fit one view. About 16 minutes round
    sky: { radius: 130, around: 'base', orbit: 6, period: 0, spin: 'locked', start: [7, 77] },
    needs: {},
    ground: {
      make: 'moon', seed: 0, sea: false,
      names: ['Basalt plains', 'Highlands'],
      colours: [[78, 82, 96], [128, 124, 122]],          // dark slate plains, grey-brown highlands
      plains: 0.42,                                      // the share of it that is plains
      craters: 340,                                      // how many to scatter (most fall on the highlands)
      poles: 0.55,
    },
    ores: {
      ice: { count: 100, size: [6, 70], on: { Poles: 1 }, poles: true, thick: 3 },
      iron: { per: 1200, size: [8, 16], on: { Highlands: 1 } },
      stone: { per: 1500, size: [8, 16], on: { Highlands: 1, 'Basalt plains': 0.25 } },
      uranium: { per: 1000, size: [7, 14], on: { 'Basalt plains': 1 } },   // far richer than at home: about 50 deposits, and bigger
      helium: { count: 4, size: [5, 9], on: { 'Basalt plains': 1, Highlands: 1 }, apart: 91,
                then: [{ upTo: 7, apart: 52 }, { upTo: 14, apart: 36.4 }] },
    },
    power: { sun: 1 },
    supplies: { trip: 75, never: ['wood'] },
    cities: {
      levels: ['Landing', 'Outpost', 'Base', 'Dome City', 'Arcology', 'Moon Metropolis'],
      // real craters and seas there. A colony grows Camp Tycho -> Tycho Base -> Tycho Station -> Tycho City -> the Tycho Lunar Authority
      names: ['Copernicus', 'Tycho', 'Kepler', 'Clavius', 'Plato', 'Aristarchus', 'Grimaldi', 'Archimedes', 'Shackleton',
        'Eratosthenes', 'Tranquility', 'Serenity', 'Imbrium', 'Apollo', 'Hadley', 'Langrenus', 'Ptolemaeus', 'Gassendi', 'Petavius', 'Endymion'],
      titles: [['Camp {}'], ['{} Base'], ['{} Station', '{} Outpost'], ['{} City', 'the {} Domes'], ['the {} Lunar Authority', 'Greater {}']],
    },
    topCity: 'Moonopolis',
    flight: {
      g: 0.5,                                            // how hard it pulls, at its ground
      settleV: 4,                                        // (no longer used: every world lands at CFG.rocket.landV)
      hold: 0.9, holdH: 20, lift: 4, push: 0.15,         // its engine there: how it steadies itself, and how it lifts and pushes
      top: 150,                                          // climb past this height to leave
      burn: 0.35,                                        // it burns this share of the usual fuel
      drag: 0.15, sink: 0.2,                             // how fast its slide and its fall are held back (made easy on purpose)
      land: 1.5,                                         // it forgives a touchdown this many times faster than at home
    },
    look: {
      card: '#8f8b84',                                   // behind the pictures on its build bar: grey regolith
      text: '#dfe4ee', dot: '#c9ccd4', glow: [225, 230, 240], orbit: [200, 215, 255],
      houses: 'moon', roads: false, sleepers: '#77736c', dust: [150, 180], uraniumGlows: false,   // (no wood: sleepers of grey regolith concrete)
      topCity: { tiles: 8.5, lift: 2.4, lights: 'moonSettle5' },
    },
  },

  // ---------- Aries, the red planet ----------
  // The second home: nearly four times the Moon's land, but far off. Land near the poles for ice, or nearer the middle for
  // everything else. It copies the Moon: no trees, no sea, the same prices; what is below is where it differs.
  aries: {
    num: 3, name: 'Aries', icon: '🔴',
    copies: 'moon',
    grid: { x: 0, y: 1274, size: 504 },
    sky: { radius: 249, around: 'sun', orbit: 1.5, period: 0, spin: 120, start: [21, 7] },
    needs: { landedOn: 'moon' },
    ground: {
      make: 'aries', seed: 7171, sea: false,
      names: ['Rust plains', 'Dark basalt', 'Polar ice', 'Canyon', 'Volcano', 'Cratered highlands'],
      craters: 70,
    },
    ores: {
      ice: { per: 950, size: [6, 70], on: { 'Polar ice': 1 } },                                                     // about half the ice caps
      iron: { per: 900, size: [8, 16], on: { 'Rust plains': 1, 'Cratered highlands': 1, Volcano: 1, Canyon: 1 } },
      stone: { per: 1500, size: [8, 16], on: { 'Dark basalt': 1, 'Cratered highlands': 1, Volcano: 1, Canyon: 1 } },
      uranium: { per: 6500, size: [7, 14], on: { 'Dark basalt': 1, 'Rust plains': 1, Volcano: 1, Canyon: 1 } },     // worth looking for: about 30 deposits on the whole planet
      helium: { count: 51, size: [5, 9], apart: 39,                                                                 // as many for its size as the Moon
                on: { 'Rust plains': 1, 'Dark basalt': 1, 'Cratered highlands': 1, Volcano: 1, Canyon: 1 } },
    },
    power: { sun: 0.45 },                                // half as far again from the sun
    supplies: { trip: 180 },
    cities: {
      levels: ['Landing', 'Outpost', 'Base', 'Dome City', 'Arcology', 'Aries Metropolis'],
      names: ['Olympus', 'Tharsis', 'Elysium', 'Utopia', 'Hellas', 'Argyre', 'Arcadia', 'Amazonis', 'Chryse',
        'Isidis', 'Meridiani', 'Gale', 'Jezero', 'Gusev', 'Valles', 'Syrtis', 'Noctis', 'Pavonis', 'Arsia', 'Ascraeus', 'Cydonia', 'Daedalia', 'Nereidum'],
      titles: [['Camp {}'], ['{} Base'], ['{} Station', '{} Outpost'], ['{} City', 'the {} Domes'], ['the {} Red Authority', 'Greater {}']],
    },
    topCity: 'Ariopolis',
    flight: { g: 0.8, drag: 0.4, settleV: 5, cruise: 90 },   // it pulls harder than the Moon, and its thin air slows you
    look: {
      card: '#96604a',                                   // rust
      text: '#ffb595', dot: '#d0704a', glow: [232, 120, 80], orbit: [230, 130, 90],
      sleepers: '#8a6a58', dust: [170, 205], dustTint: [1, 0.66, 0.5],
      dusty: { house: ['#e0a088', '#a86850', '#b0705a'], plate: ['#a5684a', '#4a2a1e'] },
      houses: 'aries', topCity: { tiles: 8.5, lift: 2.4, lights: 'ariesSettle5' },
      ore: { iron: [[92, 34, 38], [70, 26, 34]] },       // dark red, to show up on rust
    },
  },

  // ---------- Vulcan, the lava world ----------
  // Near the sun: five times home's sunlight, so solar panels alone can run anything there. But a fifth of it is lava, and it
  // has no ice, so no rocket fuel: the pad a shuttle comes from fuels it both ways.
  vulcan: {
    num: 4, name: 'Vulcan', icon: '🌋',
    copies: 'moon',
    grid: { x: 508, y: 1274, size: 492 },
    sky: { radius: 243, around: 'sun', orbit: 0.45, period: 0, spin: 90, start: [11, 111] },
    needs: { landedOn: 'aries', people: 5000 },
    ground: {
      make: 'vulcan', seed: 5151, sea: false, lava: 'Lava sea',
      names: ['Lava sea', 'Obsidian plains', 'Ash wastes', 'Sulfur flats', 'Metal ridges', 'Volcano'],
      share: 0.2,                                        // how much of it is lava
      volcanoes: 9,
    },
    ores: {                                              // (so many for its solid ground: the lava doesn't count)
      iron: { per: 720, size: [8, 16], on: { 'Metal ridges': 1, 'Obsidian plains': 0.08, 'Ash wastes': 0.08, Volcano: 0.3 } },
      stone: { per: 800, size: [8, 16], on: { 'Obsidian plains': 1, 'Ash wastes': 1, 'Metal ridges': 0.4, Volcano: 0.4 } },
      uranium: { per: 2000, size: [7, 14], on: { 'Sulfur flats': 1, 'Metal ridges': 0.25 } },
      helium: { count: 39, size: [5, 9], apart: 39,      // as many for its size as the Moon
                on: { 'Obsidian plains': 1, 'Ash wastes': 1, 'Sulfur flats': 1, 'Metal ridges': 1, Volcano: 1 } },
    },
    power: { sun: 4.9 },                                 // less than half as far from the sun
    supplies: { trip: 180 },
    cities: {
      levels: ['Landing', 'Outpost', 'Base', 'Dome City', 'Arcology', 'Vulcan Metropolis'],
      names: ['Etna', 'Hekla', 'Stromboli', 'Krakatoa', 'Vesuvius', 'Katla', 'Erebus', 'Pele', 'Kilauea', 'Surtsey', 'Tambora',
        'Cinder', 'Ember', 'Obsidian', 'Basalt', 'Pumice', 'Forge', 'Anvil', 'Santorini', 'Izalco', 'Colima', 'Sangay', 'Merapi'],
      titles: [['Camp {}'], ['{} Base'], ['{} Station', '{} Outpost'], ['{} City', 'the {} Domes'], ['the {} Forge Authority', 'Greater {}']],
    },
    topCity: 'Vulcanopolis',
    flight: { g: 0.8, settleV: 5, cruise: 90 },          // it pulls as hard as Aries, with no air to slow you
    look: {
      card: '#4a4058',                                   // purple basalt
      text: '#ffb08a', dot: '#d9653a', glow: [255, 110, 50], orbit: [255, 120, 80],
      sleepers: '#5a5068', dust: [70, 110], dustTint: [1, 0.9, 1.08],
      dusty: { house: ['#a893ba', '#5f5270', '#6f6080'], plate: ['#72627f', '#2e2636'] },
      houses: 'vulcan', topCity: { tiles: 8.5, lift: 2.4, lights: 'vulcanSettle5' },
      ore: { iron: [[176, 92, 62], [140, 66, 46]] },     // rusty, to show up on black glass
    },
  },

  // ---------- Athena, the ice moon of Zeus ----------
  // The filling station among Zeus's moons: ice in wide patches, so rocket fuel for all three. Iron and stone lie only along the
  // brown cracks in the ice, there is no uranium, and the sun is faint: it starts on uranium brought from elsewhere.
  athena: {
    num: 6, name: 'Athena', icon: '🦉',
    copies: 'moon',
    grid: { x: 117, y: 1004, size: 246 },
    sky: { radius: 120, around: 'zeus', orbit: 3.4, period: 120, spin: 'locked', start: [42, 7] },
    needs: { landedOn: 'vulcan', people: 10000 },
    ground: {
      make: 'athena', seed: 1810, sea: false,
      names: ['Ice sheet', 'Cracked ridges'],
    },
    ores: {
      helium: { count: 12, size: [5, 9], apart: 39, on: { 'Ice sheet': 1, 'Cracked ridges': 1 } },   // (first, or the ice leaves it no room)
      iron: { per: 1550, size: [8, 16], on: { 'Cracked ridges': 1 } },
      stone: { per: 1450, size: [8, 16], on: { 'Cracked ridges': 1 } },
      ice: { per: 610, size: [40, 160], on: { 'Ice sheet': 1 } },
    },
    power: { sun: 0.1 },
    supplies: { trip: 300 },
    cities: {
      levels: ['Landing', 'Outpost', 'Base', 'Dome City', 'Arcology', 'Athena Metropolis'],
      names: ['Pallas', 'Aegis', 'Parthenon', 'Acropolis', 'Nike', 'Attica', 'Metis', 'Promachos', 'Agora', 'Arachne', 'Ilion',
        'Minerva', 'Polias', 'Olive', 'Owl', 'Erechtheus', 'Cecrops', 'Triton Spring', 'Areopagus', 'Hymettus', 'Sounion'],
      titles: [['Camp {}'], ['{} Base'], ['{} Station', '{} Outpost'], ['{} City', 'the {} Domes'], ['the {} Ice Authority', 'Greater {}']],
    },
    flight: { cruise: 150 },                             // it pulls like the Moon
    look: {
      card: '#b9a98f',                                   // brown-stained ice
      text: '#efe8dc', dot: '#e4dccd', glow: [230, 225, 215], orbit: [230, 225, 215],
      sleepers: '#8fa3ad', dust: [200, 230], dustTint: [0.96, 1, 1.04],
      dusty: { house: ['#a9dce0', '#5c98a4', '#6fadb8'], plate: ['#5f9aa6', '#274a54'] },   // (blue ice, to show up on the white)
      houses: 'athena',
    },
  },

  // ---------- Hermes, the dark old moon of Zeus ----------
  // The building yard among Zeus's moons: the biggest of them, with the most iron and stone. But no ice, so no rocket fuel, and no
  // uranium: both come from its sisters.
  hermes: {
    num: 7, name: 'Hermes', icon: '🪽',
    copies: 'moon',
    grid: { x: 0, y: 1782, size: 386 },
    sky: { radius: 190, around: 'zeus', orbit: 5, period: 200, spin: 'locked', start: [43, 7] },
    needs: { landedOn: 'vulcan', people: 10000 },
    ground: {
      make: 'hermes', seed: 1820, sea: false,
      names: ['Dark crust', 'Bright craters'],
      craters: 320,
    },
    ores: {
      iron: { per: 950, size: [8, 16], on: { 'Dark crust': 1, 'Bright craters': 0.25 } },
      stone: { per: 1220, size: [8, 16], on: { 'Bright craters': 1, 'Dark crust': 0.08 } },
      helium: { count: 30, size: [5, 9], apart: 39, on: { 'Dark crust': 1, 'Bright craters': 1 } },
    },
    power: { sun: 0.1 },
    supplies: { trip: 300 },
    cities: {
      levels: ['Landing', 'Outpost', 'Base', 'Dome City', 'Arcology', 'Hermes Metropolis'],
      names: ['Cyllene', 'Caduceus', 'Talaria', 'Petasos', 'Maia', 'Argus', 'Herald', 'Kerykeion', 'Autolycus', 'Pharae', 'Pheneos',
        'Mercury', 'Tanagra', 'Messenger', 'Waypost', 'Crossroads', 'Valhalla', 'Asgard', 'Lofn', 'Heimdall', 'Adlinda'],
      titles: [['Camp {}'], ['{} Base'], ['{} Station', '{} Outpost'], ['{} City', 'the {} Domes'], ['the {} Trade Authority', 'Greater {}']],
    },
    flight: { cruise: 150 },                             // it pulls like the Moon
    look: {
      card: '#5d564f',                                   // dark crust
      text: '#d6d0c8', dot: '#8d8680', glow: [200, 195, 190], orbit: [200, 195, 190],
      sleepers: '#8a8070', dust: [120, 150], dustTint: [1, 0.96, 0.9],
      dusty: { house: ['#f0dfae', '#b39a62', '#c4ab74'], plate: ['#b8a06a', '#4f4226'] },   // (pale gold, to show up on the dark)
      houses: 'hermes',
    },
  },

  // ---------- Hephaestus, the volcanic moon of Zeus ----------
  // The uranium mine for its sisters, which need it for power. Nothing here to build big cities with: all iron comes by shuttle, and
  // without ice so does all rocket fuel.
  hephaestus: {
    num: 5, name: 'Hephaestus', icon: '🔨',
    copies: 'moon',
    grid: { x: 390, y: 1782, size: 286 },
    sky: { radius: 140, around: 'zeus', orbit: 2.4, period: 70, spin: 'locked', start: [41, 7] },
    needs: { landedOn: 'vulcan', people: 10000 },
    ground: {
      make: 'hephaestus', seed: 1800, sea: false,
      names: ['Sulfur plains', 'Red sulfur', 'Volcanic vents'],
      vents: 14,
    },
    ores: {
      uranium: { per: 1150, size: [8, 16], on: { 'Red sulfur': 1, 'Volcanic vents': 1, 'Sulfur plains': 0.08 } },   // thrown out by the vents
      stone: { per: 960, size: [8, 16], on: { 'Sulfur plains': 1 } },
      helium: { count: 16, size: [5, 9], apart: 39, on: { 'Sulfur plains': 1, 'Red sulfur': 1 } },
    },
    power: { sun: 0.1 },
    supplies: { trip: 300 },
    cities: {
      levels: ['Landing', 'Outpost', 'Base', 'Dome City', 'Arcology', 'Hephaestus Metropolis'],
      names: ['Lemnos', 'Talos', 'Aetna', 'Bellows', 'Hammer', 'Cyclops', 'Brontes', 'Steropes', 'Arges', 'Kabeiros', 'Pandora', 'Crucible',
        'Tongs', 'Moschylos', 'Kedalion', 'Furnace', 'Anvil Rock', 'Loki', 'Pele', 'Prometheus', 'Tvashtar'],
      titles: [['Camp {}'], ['{} Base'], ['{} Station', '{} Outpost'], ['{} City', 'the {} Domes'], ['the {} Mining Authority', 'Greater {}']],
    },
    flight: { cruise: 150 },                             // it pulls like the Moon
    look: {
      card: '#b99a48',                                   // sulfur
      text: '#f5dd8a', dot: '#e0c25a', glow: [240, 210, 110], orbit: [240, 210, 120],
      sleepers: '#8f7a3c', dust: [165, 200], dustTint: [1, 0.9, 0.5],
      dusty: { house: ['#8fc49a', '#4a7d58', '#5a9068'], plate: ['#4f8460', '#1f3d2a'] },   // (green as old bronze, to show up on the yellow)
      houses: 'hephaestus',
    },
  },

  // ---------- Triton, the moon of Poseidon that goes round backwards ----------
  // The far filling station: thick ice at its pole, some iron and stone. As dark as it gets, and no uranium.
  triton: {
    num: 9, name: 'Triton', icon: '🔱',
    copies: 'moon',
    grid: { x: 637, y: 1004, size: 246 },
    sky: { radius: 120, around: 'poseidon', orbit: 3.8, period: -150, spin: 'locked', start: [52, 7] },
    needs: { landedOn: ['athena', 'hermes', 'hephaestus'], people: 20000 },
    ground: {
      make: 'triton', seed: 1830, sea: false,
      names: ['Nitrogen ice', 'Polar cap', 'Geyser streaks'],
    },
    ores: {
      helium: { count: 12, size: [5, 9], apart: 39, on: { 'Nitrogen ice': 1, 'Polar cap': 1, 'Geyser streaks': 1 } },   // (first, or the ice leaves it no room)
      iron: { per: 1350, size: [8, 16], on: { 'Geyser streaks': 1, 'Nitrogen ice': 0.03 } },
      stone: { per: 1830, size: [8, 16], on: { 'Geyser streaks': 1, 'Nitrogen ice': 0.03 } },
      ice: { per: 625, size: [40, 160], on: { 'Polar cap': 1, 'Nitrogen ice': 0.08 } },
    },
    power: { sun: 0.04 },
    supplies: { trip: 420 },
    cities: {
      levels: ['Landing', 'Outpost', 'Base', 'Dome City', 'Arcology', 'Triton Metropolis'],
      names: ['Conch', 'Trumpet', 'Tritonis', 'Trident', 'Ruach', 'Cipango', 'Monad', 'Bubembe', 'Tuonela', 'Leviathan', 'Kraken', 'Slidr',
        'Leipter', 'Abatos', 'Vodyanoy', 'Mazomba', 'Medamothi', 'Hili', 'Mahilani', 'Geyser Flats', 'Last Light'],
      titles: [['Camp {}'], ['{} Base'], ['{} Station', '{} Outpost'], ['{} City', 'the {} Domes'], ['the {} Ice Authority', 'Greater {}']],
    },
    flight: { cruise: 210 },                             // it pulls like the Moon
    look: {
      card: '#b08f88',                                   // pink nitrogen ice
      text: '#f0d6d0', dot: '#dcbcb4', glow: [230, 200, 195], orbit: [230, 200, 195],
      sleepers: '#94807c', dust: [195, 225], dustTint: [1.04, 0.95, 0.93],
      dusty: { house: ['#7f97ea', '#3f519e', '#5166ba'], plate: ['#4a5eb0', '#1d2857'] },   // (deep blue, to show up on the pink)
      houses: 'triton',
    },
  },

  // ---------- Amphitrite, the small ice moon of Poseidon ----------
  // The smallest world: plates of ice over a frozen ocean, with a little iron and stone in the cracks.
  amphitrite: {
    num: 8, name: 'Amphitrite', icon: '🐬',
    copies: 'moon',
    grid: { x: 680, y: 1782, size: 186 },
    sky: { radius: 90, around: 'poseidon', orbit: 2.6, period: 80, spin: 'locked', start: [51, 7] },
    needs: { landedOn: ['athena', 'hermes', 'hephaestus'], people: 20000 },
    ground: {
      make: 'amphitrite', seed: 1840, sea: false,
      names: ['Ice plates', 'Frozen cracks'],
    },
    ores: {
      helium: { count: 7, size: [5, 9], apart: 39, on: { 'Ice plates': 1, 'Frozen cracks': 1 } },   // (first, or the ice leaves it no room)
      iron: { per: 1800, size: [8, 16], on: { 'Frozen cracks': 1 } },
      stone: { per: 1300, size: [8, 16], on: { 'Frozen cracks': 1 } },
      ice: { per: 475, size: [40, 160], on: { 'Ice plates': 1 } },
    },
    power: { sun: 0.04 },
    supplies: { trip: 420 },
    cities: {
      levels: ['Landing', 'Outpost', 'Base', 'Dome City', 'Arcology', 'Amphitrite Metropolis'],
      names: ['Nereid', 'Halia', 'Thetis', 'Galatea', 'Doris', 'Naxos', 'Dolphin', 'Proteus', 'Naiad', 'Thalassa', 'Despina', 'Larissa',
        'Psamathe', 'Halimede', 'Laomedeia', 'Neso', 'Coral', 'Benthos', 'Thoosa', 'Rhode', 'Floe'],
      titles: [['Camp {}'], ['{} Base'], ['{} Station', '{} Outpost'], ['{} City', 'the {} Domes'], ['the {} Ice Authority', 'Greater {}']],
    },
    flight: { cruise: 210 },                             // it pulls like the Moon
    look: {
      card: '#86a9c2',                                   // blue-white ice
      text: '#d8ecfa', dot: '#c8e0f0', glow: [200, 225, 245], orbit: [200, 225, 245],
      sleepers: '#7f95a3', dust: [195, 225], dustTint: [0.92, 0.98, 1.05],
      dusty: { house: ['#f2a7a0', '#b5605c', '#c97a74'], plate: ['#bf6f69', '#55272a'] },   // (coral, to show up on the blue)
      houses: 'amphitrite',
    },
  },
};
