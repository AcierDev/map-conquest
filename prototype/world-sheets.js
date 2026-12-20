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
 *             around   the world it circles, or 'sun'
 *             orbit    how far out: x the radius of the world it circles, or x your world's distance from the sun
 *             period   seconds for one time round (0: what gravity gives)
 *             spin     seconds for one turn on itself ('locked': it keeps one face to what it circles)
 *             start    two numbers that pick where on its circle each map starts it
 *   needs     what you must have done before you may settle there: { landedOn: 'moon', people: 5000 }. Empty: nothing
 *   ground    make     which maker in ground.js lays its ground (GROUND_MAKERS). The other lines are that maker's settings
 *             seed     added to the map's number, so that no two worlds come out alike
 *             names    the kinds of ground it has, in the maker's order
 *             poles    from this share of the way from its middle to its top and bottom, the ground counts as 'Poles'
 *             sea      false: it has no sea
 *   ores      what lies in the ground, laid in this order:
 *             on       which ground it starts on and spreads over, and how readily: 1 always, 0.25 one try in four
 *             per      one deposit for so many tiles of ground, or `count`: so many in all
 *             size     how many tiles a deposit has, from and to
 *             apart    no two of them closer than this many tiles. With `then`: lay up to so many more, this close
 *             poles    true: half at each pole, more and bigger the nearer the pole (`thick`: how sharply)
 *   power     sun      how strong its sunlight is: a solar panel makes this many times what it makes at home
 *   supplies  trip     seconds a shuttle takes to or from here (between two worlds, the longer of the two)
 *             never    goods nobody needs there, so shuttles don't bring them unless something asks for them
 *   cities    levels   what its cities are called as they grow (left out: the names in CFG.settlement.levels)
 *             names    the names its colonies take
 *             titles   their full names as they grow, one line for each size
 *   topCity   the name of its great city, the last level. Left out (it isn't copied): its cities stop one level below
 *   flight    how a rocket flies over its ground (home's air and its space are in CFG.rocket.flight)
 *   look      its colours and which pictures it uses. Nothing here changes the game, only what you see
 *             card     what is behind the pictures on its build bar
 *             text, dot, glow, orbit   from far off: its name, the dot it is, the glow round it, its circle
 *             houses   whose houses stand round its cities ('home' or 'moon': HOUSE_SETS in pictures.js)
 *             roads    false: trucks leave tracks in the dust instead
 *             sleepers what lies under its rails
 *             dust     how light the dust is that rockets and trucks throw up, from and to. dustTint: its colour, as how much
 *                      red, green and blue (1 is all of it: grey)
 *             uraniumGlows   its uranium glows green, as at home
 *             topCity  how its great city is drawn: `tiles` wide, set `lift` tiles up, `lights` the picture its lit windows fit
 *   key       the key that locks the view onto it, if it has one
 */

// the one big map every world has its square on: how many tiles wide, and how many rows
// (rows 1270 to 1777 are empty, kept for Aries and Vulcan. Rows may be added at the end: saves still open)
const MAP = { wide: 1000, rows: 1778 };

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
      settleV: 4,                                        // slower than this across the ground, a rocket can settle where it is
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
};
