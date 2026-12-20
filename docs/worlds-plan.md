# From "the Moon" to the whole solar system: the plan

Written 20 December 2026 against `main` at `a826c4f`, which was still the newest version when this was finished. Study only; no game code was changed.

**Settled with the owner:** the goal is every world in the solar system, built one at a time, Mars first. Mars is half the home world's radius.

Numbers marked *proposal* are invented here and should be tuned by playing. So are all new goods.

## Summary

**Where we are.** You can live in two places: home and the Moon. The Moon was added as a long list of exceptions, and about 750 lines of the main file mention it. Adding the other worlds that way would not work.

**What we want.** One settings sheet per world: size, ground, ores, prices, gravity, sunlight, pictures. The game reads the sheet instead of asking "is this the Moon?". Each new world is then mostly a new sheet, some art, and one new thing to play with.

**Most worlds are already in the sky.** Mars, Vulcan, five moons, two gas giants and a far planet can be seen today, but not landed on. I ran the existing Mars painter at the size you chose. It gave a good-looking map of 194,824 tiles.

**They all fit.** I worked out one fixed place in memory for every world, and checked that none overlap. A world's land is only created when somebody first flies there. With every world opened, the game would need about 220 MB for its maps, against about 126 MB today. Mars adds about 37 MB.

**Land is cheap to run; players are expensive.** In a test world with 100 AI players, going through every tile took only about 4% of the game's work. The AI players' thinking took about a third. So keeping AI players off new worlds matters more than keeping worlds small.

**Biggest unknown: phones.** Everything was measured on a desktop. You would test on your phone after a rough, hidden Mars, and again after each world. The plan says what would make us stop.

**A bug found on the way.** An explosion in your world's far south also damages the Moon. One test blast scarred 6,300 Moon tiles. Fix this first.

**What you need to decide** is in part 11. Only the first five matter before Mars.

---

## 1. The solar system

Sizes are today's, except Mars (decided) and Vulcan (proposed). The number is the radius in tiles, with the total tiles in brackets. What each world produces beyond today's goods is a *proposal*.

| World | Size | What it's like | Produces | Who needs it | How you reach it | What makes it different |
|---|---|---|---|---|---|---|
| **Home** | 498 (779,000) | Green, sea, ice wall | People, wood, stone, iron, uranium | Every colony, at first | You start here | The only world with people to spare, trees and sea |
| **The Moon** | 130 (53,000) | Grey, no air | **Helium-3**, uranium, rocket fuel | Fusion plants and warships; every dark outer world | Fly by hand | The fuel station next door |
| **Mars** | 249 (195,000) | Rust plains, canyon, ice caps | **Titanium**, lots of iron | Home (stronger turrets); ships to Vulcan (heat shields) | Cruise, after landing on the Moon | Far away, weak sun: must look after itself |
| **Vulcan** | 243 (186,000) | Lava seas, volcanoes | **Heavy metal**; power from lava | Engines for the outer planets; better reactors | Cruise, with titanium shields | Endless power, but no ice for fuel and little safe ground |
| **Zeus's moons** | | Very dark: solar is almost useless | | | Cruise, with heavy metal engines | Small bases that depend on each other |
| · Hephaestus | 140 (62,000) | Sulphur, vents | Iron, stone; power from vents | The other moons and the stations, for building | | The builder |
| · Athena | 120 (45,000) | Sheet of ice | Lots of rocket fuel | Every ship going further | | The filling station |
| · Hermes | 190 (113,000) | Dark, cratered | Uranium, room for big cities | Stations (people); nuclear plants (fuel) | | The city |
| **Zeus** | Gas giant, 2,490 | Clouds and a great storm, no ground | **Hydrogen** | Ships to Poseidon and beyond | From one of its moons | Floating stations, no land |
| **Poseidon's moons** | | Darker still | | | Cruise, with hydrogen | Remote: long trips, little help |
| · Amphitrite | 90 (25,000) | Ice plates | Rocket fuel | Poseidon's stations | | Tiny: room for a town or two |
| · Triton | 120 (45,000) | Nitrogen ice, geysers | **Nitrogen** | Bigger domes on the Moon and Mars | | Makes your oldest colonies better |
| **Poseidon** | Gas giant, 1,892 | Blue, with rings | **Deuterium** | Fusion plants: mixed with helium-3 for more power | From one of its moons | Floating stations, no land |
| **The far world** | 257 (208,000) | Different in every map; methane seas, lowlands | **Star crystals** | One last great building at home | The longest cruise, using goods from many worlds | A second home, and the end goal |

The far world also has a small moon, Seleth (66). It has a place reserved but no plans.

### Why no world becomes useless

- **Home** always sends people and wood. No early colony has either to spare.
- **The Moon** matters *more* as you go out. Sunlight falls to about 10% at Zeus and 4% at Poseidon, so bases there run on uranium or helium-3.
- **Mars** titanium shields every ship to Vulcan. **Vulcan's** metal is in every long-range engine.
- **Triton's** nitrogen goes *back* to the Moon and Mars, and **Poseidon's** deuterium works only *with* helium-3.

**A change from the design document.** `game-idea.md` puts helium-3 in the gas giants. That would make the Moon pointless, so I propose hydrogen and deuterium there. Vulcan's "heavy metals" and its geothermal plant do come from that document.

**Keep new goods few.** The game has five goods. This adds six, and never more than one per world. Show a good only once you have found it, or the bar won't fit on a phone.

### The order: one change to suggest

Mars, Vulcan, then outwards: I agree. But I would not build all five moons and then both giants. **Finish Zeus (its moons, then its stations) before starting Poseidon.** Each trip outward is then complete, and Zeus supplies the hydrogen to go further. Build one moon first, then the other two.

## 2. Travel and supply

**Flying by hand stays for home and the Moon.** Everywhere else is too far: a rocket is declared lost 19,920 tiles from home, and Mars never comes closer than about 26,900. Raising that limit would give a long, empty flight that is very hard to aim on a phone.

**Every other world uses the cruise:**

1. Launch by hand, as now.
2. In space, choose a world from a list. Worlds you can't reach say what you need.
3. The rocket flies itself. You can go back to your game.
4. It waits in orbit until you take over, then you land by hand.

| Trip (*proposals*) | Cruise | Supply shuttle, one way |
|---|---|---|
| Home to the Moon | By hand | 75 s (today) |
| Home to Mars, or to Vulcan | 90 s | 3 min |
| Home to Zeus and its moons | 2½ min | 5 min |
| Home to Poseidon and its moons | 3½ min | 7 min |
| Home to the far world | 5 min | 10 min |
| Between moons of one planet, or to its stations | 30 s | 75 s |

Fixed times come first. Trips that change as the planets move can come later, worked out from the game clock so every screen agrees.

**Supplies.** Today a new colony gets one shuttle link, to the pad its rocket left from. Two changes make that work for many worlds:

- **Choose the other end.** A pad can be pointed at any of your pads. Goods can then go from home to Athena to Triton in shorter hops.
- **Each world lists what it wants.** Shuttles carry what the other end is short of. Today that list has a single Moon exception, in `supplyWish`.

**Fuel still comes only from the starting pad.** So Vulcan, with no ice, can be supplied from home: one tank covers both ways.

A country stays on one world, with its own stock. That rule keeps everything simpler and should not change.

**War.** In the first versions, colonies fight only on their own world. Shots into space already hit other planets with a harmless flash; keep that, and say so in the message.

### Gas giant stations

Zeus would have about 19 million tiles and Poseidon 11 million. Neither can have land. **Space stations were removed on 19 December**, so this needs the owner's yes (part 11).

In outline (*proposals*):

- You send a station from a moon base. It settles into one of 32 fixed places around the giant.
- It has a few slots for machines: gas scoops, power, homes, a landing pad. Nothing can be built outside them.
- It makes only gas. Everything else arrives by shuttle.
- It has no border, so nobody can push into it. In the first version nobody can attack it either.

**How to build it cheaply:** inside the game, make each station a tiny hidden island of 20 × 20 tiles, kept in spare space (part 3). Buildings, power, people, shuttles and saving can then mostly work as they are, because to the game it is a very small country. The player just sees a platform in the clouds. The other way, a new kind of object with no tiles, means writing all of that again.

What needs care: expeditions and weapons must refuse these tiles, and they must not count in anyone's share of the world.

## 3. Where every world is stored

The game keeps one long numbered list of tiles, 1,000 to a row. Saves and shared games refer to tiles by number, so **a world can never move once people have played on it**.

### The fixed layout

```
rows 0–999          Home                                          always
rows 1000–1269      Athena │ the Moon │ Triton                    always (the Moon's rows today)
strip A 1270–1777   Mars │ Vulcan                                 opens with Mars or Vulcan
strip B 1778–2171   Hermes │ Hephaestus │ Amphitrite │ stations   opens with the first of these
strip C 2172–2691   The far world │ Seleth │ spare                opens with the far world
```

| World | Number | Radius | First column | First row | Square |
|---|---|---|---|---|---|
| Moon | 2 | 130 | 367 | 1004 | 266 |
| Mars | 3 | 249 | 0 | 1274 | 504 |
| Vulcan | 4 | 243 | 508 | 1274 | 492 |
| Hephaestus | 5 | 140 | 390 | 1782 | 286 |
| Athena | 6 | 120 | 117 | 1004 | 246 |
| Hermes | 7 | 190 | 0 | 1782 | 386 |
| Zeus stations | 8 | – | 870 | 1782 | 32 of 24 each |
| Amphitrite | 9 | 90 | 680 | 1782 | 186 |
| Triton | 10 | 120 | 637 | 1004 | 246 |
| Poseidon stations | 11 | – | 680 | 1972 | 32 of 24 each |
| Far world | 12 | 257 | 0 | 2172 | 520 |
| Seleth | 13 | 66 | 524 | 2172 | 138 |

I checked by script that no squares overlap and none runs past column 999. The station areas have room for 80 and 56 places; 32 are needed in each. **Athena and Triton need no new rows at all.**

A place becomes permanent the day its world ships. Until then it can still change.

**Vulcan must shrink for this.** Its radius in today's sky is 349, and at that size it doesn't fit beside Mars. At 243 it shares Mars's strip. It would look about 30% narrower. At today's size it needs 708 rows of its own, roughly 45 MB.

### Shared strips or separate lists for each world?

| | Shared strips (recommended) | Separate lists per world |
|---|---|---|
| **Tiles stored, all worlds open** | 2.69 million | 2.24 million, without stations |
| **Opening Mars alone** | Also stores Vulcan's empty half: about 16 MB extra | Only Mars |
| **Changes to the code** | Make the lists longer | Every place that looks up a tile (about 750), or steps to the next row (about 440), must also know the world |
| **Saves and shared games** | One number per tile, as now | A new kind of tile number everywhere |
| **Risk of screens drifting apart** | Low | High, for a long time |

The packing is tight enough that separate lists save only about 17%. That is not worth the risk.

### Opening a world on first landing

1. An unopened world is just today's picture in the sky. It costs nothing extra.
2. When the first rocket *starts its cruise* there, every screen opens the strip at the same game moment. It can't wait for touchdown, because a landing needs ground.
3. The lists are replaced by longer ones. **All the existing numbers stay the same.** In a test outside the game, lengthening every list for strip A took 19 ms.
4. Painting Mars's ground took about 125 ms here, and will take longer on a phone. Spread it over the cruise, and let nothing depend on it until arrival.
5. The save records which worlds are open. A shared world tells newcomers the same, and their lists must be lengthened **before** the world is copied in, or joining fails.

Opening out of order is safe. It only costs the memory of the strips in between. Normal play won't do it, because each stage needs goods from the one before.

### Why not store only the tiles that change?

This was the owner's question, and it is a good one. **In saves, the game already does that.** The ground is worked out again from the map number. A save holds only who owns what, as "the next 400 tiles are yours", plus the buildings.

In memory it keeps every tile, because the game constantly asks "who owns the tile next door?" and needs an instant answer.

Blocks of 32 × 32 tiles, filled in on first change, are possible. After 24 minutes with 100 AI players, 501 of the 1,280 blocks had changed. But every one of those 750 look-ups would need an extra step, in code where a mistake is costly. **Not now.** Opening worlds on first landing gets most of the gain. Think again only if phones run out of memory.

To keep it possible, at no cost: blocks must change how tiles are *kept*, never how they are *numbered*. Saves hold tile numbers and never copies of the lists, so old saves would still load.

### Rules that keep old saves loading

1. Never change the row length (`W`). Never move a world that has shipped.
2. The list may only be 1000 (saves from before the Moon), 1270, 1778, 2172 or 2692 rows long. Fill a shorter save with empty land, as `loadGame` does today for saves from before the Moon.
3. Keep reading `mv`, `moonIn`, `moonBar`, `moonUsed` and `moon` forever. A missing field means "only the Moon".
4. Make each world's ground from its own random sequence, so opening one never shifts another.
5. Never reuse a world number.

## 4. Memory and speed

### Memory

The rough figure of 100 bytes a tile was right for today: **99**. New worlds need less.

| Bytes for each tile | Today | New worlds | How known |
|---|---|---|---|
| Game lists | 71 | 55 | Measured, by adding up the live lists |
| Two more lists, made at the first railway | 8 | 8 | Read in the code |
| Ground and land pictures | 20 | Only for the world last viewed | 8 measured, 12 worked out from size |

The 16 bytes saved are the height, rainfall, detail and ice-wall lists, which only home's ground uses. Today the Moon's rows carry them for nothing.

| What is open | Lists | Pictures | Total | Added |
|---|---|---|---|---|
| Home and Moon (today) | 100 MB | 25 MB | **126 MB** | |
| + Mars (strip A) | 132 | 30 | **163 MB** | 37 |
| + Vulcan (same strip) | 132 | 30 | **163 MB** | 0 |
| + the moons of Zeus and Poseidon, and stations (strip B) | 157 | 30 | **188 MB** | 25 |
| + the far world (strip C) | 190 | 31 | **221 MB** | 33 |

- Of today's 126 MB, 100 MB is measured. Everything else is worked out from sizes, **not measured in a running game**.
- This is map memory only. Sounds, sprites, cities and the browser itself come on top.
- Without the 16-byte saving, the full total would be about 243 MB.
- **If phones need more,** about 36 bytes a tile are scratch paper for route and range searches. Most searches stay on one world, so those lists could be much shorter.

How much memory a phone's browser allows varies, and I have not tested it. That is what the phone tests are for.

### Where the work really goes

I ran a throwaway test world (map 7, 100 AI players) for 24 game minutes. It then had 1,101 cities, 2,616 buildings and 165,000 owned tiles. One game step took about 2.5 ms on this desktop. There are 20 steps a second, so that is about 5% of one processor core.

| Work | Share of each step |
|---|---|
| AI players thinking (`botsStep`) | 32% |
| Recounting buildings after any change (`recomputeBuildings`) | 18% |
| Keeping city populations in step (`syncCityPop`) | 12% |
| Attacks (`stepPush`) | 5%, but about 25% in the busy first minutes |
| Going through every tile (cut-off land, screen comparison, saving) | About 4% |
| Everything else | The rest |

What this means:

- **Empty worlds are nearly free to run.** Opening all of them would add about 4% to the game's work, by estimate.
- **Cities and players cost, wherever they are.** A thousand cities on Mars cost about what a thousand at home do.
- **There are short hitches.** When countries join up, the game recounts every tile, which took 52 ms. On a phone that could be a visible stutter.
- Railways and shuttles were few in this test (23 links), so the cost of vehicles is not known. Drawing was not measured.

**AI players stay off new worlds at first.** I agree, and these measurements are the best reason.

**Should quiet colonies update less often?** Not yet. Two of the biggest costs go over *every* country, even when only one has changed. Fixing that would help every world, and should not change any results. If slower updates are still needed, "quiet" must be decided from the world itself (no attack, no shuttle landing), **never from what a player is looking at**, or screens will drift apart.

## 5. Mars in full

### What exists today

- **In the settings:** `CFG.planets.aries` is size 0.53, orbit 1.5, spin 120 seconds. Its year is 1,323 seconds (22 minutes).
- **On screen:** the red planet "Aries", which you can follow with the R key.
- **Ground, from `paintAries`:** I ran it outside the game at radius 249 for four map numbers. Each gave 194,824 tiles.
- **In the sky** its radius goes from 264 to 249: 6% smaller, hardly noticeable.
- **Missing:** tiles, ores, gravity, landing and prices.

| Ground | Share of Mars |
|---|---|
| Rust plains | 42–51% |
| Dark basalt | 20–28% |
| Cratered highlands | 14–17% |
| Polar ice | 8% |
| Volcano | 3–5% |
| Canyon | 3% |

### The sheet

The Moon's sheet, for comparison, is in part 6.

```js
WORLDS.mars = {
  num: 3, name: 'Mars', icon: '🔴', body: 'aries',       // the inside name stays 'aries'
  grid: { x: 0, y: 1274, size: 504 },                    // fixed for good once Mars ships
  sky:  { radius: 249, parent: 'sun', orbit: 1.5, spin: 120 },   // decided: half of home's 498 (today 264)

  ground: {
    make: 'aries',                                       // today's painter, also returning height
    biomeNames: ['Rust plains', 'Dark basalt', 'Polar ice', 'Canyon', 'Volcano', 'Cratered highlands'],
    air: 0.1, sea: false, trees: false,                  // proposal: thin air
  },
  ores: {                                                // all proposals
    version: 1, seedAdd: 7171,
    ice:      { on: ['Polar ice'], share: 0.6, size: [6, 70] },
    iron:     { per: 700,  size: [10, 20], on: ['Rust plains', 'Cratered highlands'] },
    stone:    { per: 1500, size: [8, 16],  on: ['Cratered highlands', 'Dark basalt'] },
    uranium:  { per: 8000, size: [4, 8],   on: ['Dark basalt'] },
    titanium: { count: 14, size: [5, 9],   on: ['Volcano', 'Canyon'], apart: 0.3 },
  },

  build: {
    not:  { cabin: 'No trees', camp: 'Build a mining rig', burner: 'Air too thin to burn wood',
            port: 'No sea', boat: 'No sea', bridge: 'No sea',
            extractor: 'No helium-3 here', dock: 'Star docks only go on the Moon' },
    only: ['titaniumMine'],                              // proposal
    unlocksByLanding: ['titaniumMine'],
    rigOnRock: ['stone', 'iron', 'uranium'], nuclearNeedsCoast: false,
  },
  cost:   { like: 'moon' },                              // no wood there either
  store:  { like: 'moon' },
  supply: { never: ['wood'], trip: 180 },                // proposal: 3 minutes; the Moon's is 75 s today
  power:  { solar: 0.45 },                               // proposal: a panel makes about 0.7 MW, not 1.5

  city: { levels: ['Landing', 'Outpost', 'Base', 'Dome City', 'Arcology', 'Mars Metropolis'],
          top: null, names: MARS_NAMES },                // proposal: no special top city at first
  flight: { like: 'moon', g: 0.8, drag: 0.4, settleV: 5 },   // proposals: heavier than the Moon, a little air to brake in
  travel: { how: 'cruise', time: 90, needs: { landedOn: 'moon' } },   // proposals

  look: { prefix: 'mars', borrow: 'moon', glow: [232, 120, 80], dot: '#d0704a',
          oreColours: { iron: [92, 34, 38] },            // proposal: dark red, to show up on rust
          uraniumGlows: false, vehicle: 'crawler', dust: 'rust', sleeper: '#8a6a58' },
  bar:  { fixed: ['settlement', 'rig', 'solar'], start: ['drill', 'titaniumMine'] },
  ai:   { settles: false },
};
```

### How it plays

| | Moon (today) | Mars (proposal) |
|---|---|---|
| **In one line** | The fuel station next door | The colony that must look after itself |
| **Size** | 53,000 tiles | Nearly four times that: room for several players |
| **Supplies** | 75 seconds each way | 3 minutes each way, so plan ahead |
| **Sunlight** | Full power | Less than half: 6 panels run a rig, not 3 |
| **Better power** | Uranium is everywhere | Little uranium, no helium-3: ship it in, or cover land in panels |
| **Iron** | Ordinary | Rich, so it can build for itself early |
| **Where to land** | Plains for uranium, highlands for iron | Volcanoes and canyon for titanium, but ice is at the poles: you can't have both |
| **War with home** | Home can fire missiles and nuclear bombs at it | Out of range: only fights between colonies on Mars |

Later, for character: dust storms that cut solar power, worked out from the game clock and map number.

### The smallest Mars worth playing

**In:**

- Its real ground, with iron, stone, ice, a little uranium, and titanium
- Cruise, landing, colonies and shuttles
- Everything that works on the Moon, except helium-3 and star docks
- Weaker sunlight
- One reward for titanium (*proposal: a stronger turret level at home, which needs no new machine*)
- The 23 pictures in part 8

**Can wait:** a special top city, dust storms, changing trip times, choosing a shuttle's other end, war between worlds, a Mars star dock, AI players, its own menu cards, space suits.

### What it needs beyond settings

Settings alone cover prices, storage, refusals, names, ore places, colours, gravity, unlocks, the build bar and pictures. These need new code, and **later worlds use them too**:

| What | Why |
|---|---|
| Opening a world, and longer lists | Part 3 |
| Ore rules by named ground | The Moon's code knows only "plains" and "highlands" |
| Sunlight strength | Solar is a fixed 1.5 MW everywhere. It is one multiplication, plus the numbers on cards |
| A world that circles the Sun and spins | The Moon's code assumes it circles home. `genericPos` already gives the place and turn |
| Air between none and full | Today it is either home's air or nothing |
| Cruise, and a trip time per world | Part 2 |
| `like: 'moon'` | Lets a sheet copy another and change a few values |
| A new good | Needs the goods table (programme step 2) |

Only the ground painter, which exists, and dust storms are for Mars alone. That suggests the settings have the right shape.

**What later worlds add:** Vulcan needs lava that nothing can stand on, and a geothermal plant. The moons need little that is new. The giants need stations. The far world needs home's sea and shore rules to work in a second place, which probably makes it the hardest.

## 6. A world's settings, with the Moon as the example

The values below are today's. Names may change, but the groups should stay.

```js
WORLDS.moon = {
  num: 2,                       // saved in f.over: 0 space, 1 home, 2 Moon. Never reuse a number
  name: 'Moon', icon: '🌙', body: 'moon',
  grid: { x: 367, y: 1004, size: 266 },           // where its tiles are stored. Never changes
  sky:  { radius: 130, parent: 'home', orbit: 6, period: 0 },  // 0 = set by gravity (about 16 min)

  ground: {
    make: 'cratered', plainsShare: 0.42, craters: 340,
    biomeNames: MOON_BIOME_NAME, air: false, sea: false, trees: false,
  },
  ores: {
    version: 3, seedAdd: 6161,
    iron:    { per: 1200, size: [8, 16], on: 'highlands' },
    stone:   { per: 1500, size: [8, 16], plainsChance: 0.25 },
    uranium: { per: 1000, size: [7, 14], on: 'plains' },
    helium:  { count: 4, size: [5, 9], apart: 0.7, total: 7, apart2: 0.4 },
    ice:     { from: 0.55, power: 3, count: 100, size: [6, 70] },
  },

  build: {
    not:  { cabin: 'No trees', camp: 'Build a mining rig', burner: 'No air, no wood',
            port: 'No sea', boat: 'No sea', bridge: 'No sea' },
    only: ['extractor', 'dock'],
    unlocksByLanding: ['fusion', 'extractor', 'dock', 'moonopolis'],
    rigOnRock: ['stone', 'iron', 'uranium'],      // also true at home today
    nuclearNeedsCoast: false,
  },
  cost: {
    settlement: { stone: 100, iron: 100 },  town:    { stone: 100, iron: 100 },
    station:    { stone: 50,  iron: 50 },   truck:   { stone: 10,  iron: 20 },
    missile:    { iron: 70 },
  },
  store: { pad: { stone: 500, iron: 2500, uranium: 150 } },
  supply: { never: ['wood'], trip: 75 },
  power:  { solar: 1 },                           // sunlight: 1 = a panel makes its full 1.5 MW

  city: {
    levels: ['Landing', 'Outpost', 'Base', 'Dome City', 'Arcology', 'Moon Metropolis', 'Moonopolis'],
    top: { name: 'Moonopolis', peak: 20000, hp: 800, housing: 40000, zone: 18, store: 64,
           perMW: 39700 / 24000, cost: { stone: 9000, iron: 4000, helium: 100 } },
    names: MOON_NAMES, tiers: MOON_TIERS,
  },

  flight: {
    g: 0.5, settleV: 4, hold: 0.9, holdH: 20, lift: 4, push: 0.15, top: 150,
    burn: 0.35, drag: 0.15, sink: 0.2, land: 1.5,
  },

  look: { prefix: 'moon', borrow: 'home',         // whose pictures to use when it has none of its own
          glow: [225, 230, 240], dot: '#c9ccd4', uraniumGlows: false, oreColours: {},
          vehicle: 'crawler', dust: 'grey', sleeper: '#77736c' },
  bar:  { fixed: ['settlement', 'rig', 'solar'], start: ['drill', 'pad'] },
  ai:   { settles: false },
};
```

- `WORLDS.home` has the same shape. Its prices are the ordinary ones, so `cost` and `store` are empty. Its terrain generator stays as it is.
- Anything a sheet leaves out uses the ordinary value.
- The physics numbers, `ground`, `ores`, `build`, `cost`, `store`, `supply` and `power` decide outcomes. `look`, `bar` and the names are only for show.

## 7. Drawing a world

### What happens today, by distance

`cam.zoom` is the number of screen pixels per tile.

| You see | Home | Moon | Aries and other planets |
|---|---|---|---|
| **A speck** | A dot and "Your world" (`drawDiskLabel`) | A glowing dot once it is under 5 pixels in radius (`drawMoon`) | The same, under 4 pixels (`drawBodyGeneric`) |
| **The whole globe** | Ground picture, cut to a circle, blue air outside it | Ground picture, cut to a circle (`clipMoon`), turned to face home, soft grey glow, night side | **One painted picture** (`b.canvas`), turned, with glow and night side |
| **Map view** (zoom under 5) | Territory colours; town dots and house pixels; station, port and pad marks. Cached (`drawFar`, `paintFar`) | The same marks, redrawn every frame | Only the picture, larger |
| **Middle view** (5 to 10) | Small building pictures | The same; big plants show as squares | Only the picture |
| **Close up** (10 and over) | Full pictures, rocks and trees, workers, smoke (`drawDetail`, `paintDeposits`). Rocks cached in squares | The same, with rocks drawn straight to the screen | Big sharp pixels, nothing on them |

Borders change from pixels to lines at zoom 6 (`PIXEL_BORDER_BELOW`).

So there are two systems. Home and the Moon use **one pixel per tile** from the shared ground picture (`terrainCanvas`), with territory laid on top. Other planets use **their own picture**, and nothing can stand on it.

### What belongs to one world only

| Only home | Only the Moon |
|---|---|
| Blue air (`drawAtmosphere`), rim glow (`drawSpace`) | `computeMoon`'s colours, through `moonRGB` |
| Sea, grass, desert and ice colours in `paintTerrain` | Dull uranium, no speckle on the ground |
| No night side at all | Night side, made lighter close up so you can still play |
| Cached map view and cached rocks: both assume a flat, unturned world | Borders that follow the round edge (`drawBorderLines`) |
| Road trucks and wooden sleepers | Crawlers, dust that arcs without air, grey sleepers |

The Moon's column is what any small round world needs. **So Mars should be drawn the way the Moon is**, not the way Aries is.

### How a new world would be drawn

One function, `drawGroundWorld(world)`, replaces `drawMoon` and runs for every world that has tiles: dot, glow, ground, territory, night side, label. `viewRanges` gives each visible piece a `world` in place of `moon: true`, and `paintFar`, `clipMoon` and the border code take that world.

| Thing | Where it comes from |
|---|---|
| **Ground and relief** | `ground.make` names a generator. Every generator returns the same three things for each tile: ground type, colour, height. `computeMoon` nearly does already. `paintAries` works out all three but keeps only the first two |
| **Ground colours** | A colour list in the sheet, one per ground type. `paintTerrain` copies the result, as it does with `moonRGB` |
| **Sky and air** | `look.glow` for colour, `ground.air` from 0 (none) to 1 (home) for strength. The same number can control rocket smoke (`airAround`) and how far dust flies |
| **Sunlight** | The shared night-side shading. It is only for show and changes no rules |
| **Deposits** | `ores` places them by ground type, by distance from the pole, or anywhere. They are ordinary deposits, so rocks, mining and borders work |
| **Ore colours** | Normal colours, unless `look.oreColours` changes one |
| **Names when you point** | `ground.biomeNames`, in place of `MOON_BIOME_NAME` |

Pictures of the ground and land (`terrainCanvas`, `fillLayer`, `borderLayer`) are kept for home and the Moon, as today, plus **one** other world: the one last looked at. Looking at another repaints them. That is safe, because drawing never changes the world.

Three things to watch:

- **Iron would be hard to see on Mars.** Iron ground is a red-brown (156, 98, 74), very close to the rust plains (about 176, 90, 56). Mars needs its own iron colour. Check red and orange players' borders too.
- **Don't keep two pictures of Mars.** Once it has ground, stop painting the old Aries picture. Until then the picture is enough, and an unvisited world needs nothing more.
- **Phones.** Only what is on screen is drawn. But the Moon's rocks and towns are not cached, so a busy Mars could cost more to draw than a busy home. This is the first thing to watch in the phone test.

## 8. Pictures for each world

### How it works today

The Moon has **31 picture files**, plus a crawler for the map and two things drawn by code (the nuclear silo card and the Moon's nuclear plant). They are chosen in eight or so places: `MOON_CARD` for the build menu, `MOON_SKIN` for the map, and separate rules in `settleSprite`, `ruinSprite`, `ruinHouseLook`, `lookOf`, `drawRailStation`, `farSprite` and the truck code.

`MOON_SKIN` holds only the rig. On the Moon's map, solar panels, turrets, mortars, air defence, silos and ice drills **already use the home pictures**; only their menu cards are different. Nobody needs a full set for a world to work.

### How it should work

One question, asked everywhere: **`pictureFor(item, world, place)`**, where place is `card`, `map` or `ruin`. It takes the first that has loaded:

1. the world's own picture (`marsRig`)
2. the picture of the world it borrows from (`look.borrow`: Mars borrows from the Moon, the Moon from home)
3. the home picture (`rig`)
4. the drawn shape in `SHAPES`, which always exists

Names stay as they are: the world's prefix plus the item. Nothing existing is renamed. A missing picture is then never a hole, and art can arrive one piece at a time. Each item should say whether its card and map pictures differ, which belongs in the item table (programme step 2). The catalog should list a world's pictures from the same table.

### What Mars needs, and the worlds after it

I placed all 31 Moon pictures on rust-coloured ground. They read clearly, but the grey dust heaped on the buildings looks like it came from somewhere else. White, blue and glass parts look right as they are.

| | Pictures | Count |
|---|---|---|
| **Recolour: grey dust to rust** | City centres 1–4, settlement card, 7 houses, rig, station card, station on the map | 15 |
| **Made automatically from those** | City ruins 1–4, house ruin (`ruinify` in `tools/pixel_sprites.py`) | 5 |
| **Use the Moon's unchanged** | Cards for solar, nuclear, fusion, mortar, turret, air defence, silo, ice drill and crawler | 9 |
| **Use the home or shared one** | Rocks and ore, launch pad, rocket, and the items above on the map | – |
| **Draw new** | Titanium ore, titanium icon, titanium mine | 3 |
| **Not in the first version** | A Mars top city and its ruin | 2 |

So **about 23 files, only 3 of them drawn from scratch**. The crawler can be reused unchanged, with rust-coloured dust. Recolouring should be one small script that swaps the grey dust colours and leaves the rest, so a later world gets its set the same way. It may need touching up by hand where greys are used for metal as well as dust.

If the titanium mine is simply a mining rig, the new drawings fall to 2.

Later worlds: run the same script with another dust colour, and draw only their own good. Vulcan also needs a geothermal plant. The gas giants need a station, drawn once and used for both.

## 9. Steps, in order

Each can ship alone. Steps 1–9 should change nothing players see, except step 3. Raise the `?v=` numbers each time. "Same world" means `tools/check.js` gets the same tiles and fingerprint as before, for several map numbers.

| # | Step | Done when |
|---|---|---|
| 1 | **Safety net.** `tools/check.js` compares fixed maps, and loads an old save with a Moon colony, one from before the Moon, and an `mv: 1` save. | It passes today, and fails if a Moon tile is moved |
| 2 | **Name the worlds.** `WORLDS` with home and the Moon, `worldOf`, `sameWorld`. `onMoon` now checks the Moon's square, not just "below row 1004". | Same world |
| 3 | **Fix the blast bug.** `sameWorld` in the functions listed under Weapons in the appendix. | A blast in the far south leaves the Moon alone, and the reverse |
| 4 | **Rules from the sheet.** Prices, storage, allowed buildings, unlocks, names. Do it with the item table. | Same world; every price and refusal matches |
| 5 | **Ground from the sheet.** Painter, ore rules and version per world. `matchMoon` touches only the Moon's ores. New land is counted separately. | Same world, including ore versions 1, 2 and 3 |
| 6 | **Flight from the sheet.** `f.over` becomes a world number; 0, 1 and 2 keep their meaning. | A recorded Moon flight lands on the same tile |
| 7 | **Drawing, pictures and camera for any world.** | The Moon looks the same at all five distances |
| 8 | **Bars, text and saves by world.** | Old saves load; a new save reloads the same |
| 9 | **Opening a world.** Longer lists, the 16-byte saving, pictures for one extra world. Tried with an empty strip A. | Same world before opening; save, reload and joining work after it |
| 10 | **Rough Mars, hidden.** Behind an address setting, in private worlds only. Real ground, Moon pictures, today's ores, weaker sun, a button to found a colony. | Two screens match for 30 minutes, then **phone test 1** |
| 11 | **The journey.** Cruise, landing, shuttles with their own trip time. | Works by touch and keyboard, and for another player watching |
| 12 | **Titanium and its reward.** | Mined, shipped home and spent |
| 13 | **Mars pictures,** then open to everyone. | **Phone test 2**, then open |
| 14 | **Only recount the country that changed,** if the phone tests show stutter. | Same world, less work |
| 15 | **Vulcan:** lava, geothermal plant, heavy metal. | Phone test, then open |
| 16 | **One moon of Zeus,** with choosing a shuttle's other end. Then the other two. | Phone test, then open |
| 17 | **Zeus stations,** if wanted. | Phone test, then open |
| 18 | **Poseidon's moons, then its stations.** | Phone test after each, then open |
| 19 | **The far world,** and the last great building. | Phone test, then open |

Steps 4, 5 and 6 can swap. Steps 1 to 3 come first. Steps 12 and 13 can happen side by side. Steps 15 to 19 each need their own short plan when their turn comes.

### The owner's phone test

About 15 minutes, on your usual phone, in a copy of a big world:

1. Play at home for two minutes. Does it feel the same as before?
2. Open the new world. Is there a pause? How long?
3. Zoom from far space down to a town, and back, five times. Is it smooth?
4. Build a town and a few machines. Switch to another app and come back.
5. Leave it running for ten minutes. Does the phone get hot, or the page reload by itself?

Step 10 should show a small line with the frame rate, step time and open worlds, so you can send a screenshot instead of judging by eye.

### What would make us stop adding worlds

- **The page reloads by itself,** or the game won't open, on the owner's phone.
- **Home gets noticeably slower** because another world is open.
- **Two screens stop matching,** and the cause isn't found.
- **Nobody goes.** If few players settle a world in the weeks after it opens, improve that world before building the next.
- **It feels like the last one in a new colour.** Each world must change how you play, or be dropped.

The first three mean: stop, fix, test again. If memory is the cause, shorten the scratch lists first (part 4), then consider blocks (part 3). Stopping after any world still leaves a complete game.

### What this means for programme steps 2 and 3

**Step 2, item details in one place:**

- Key differences by world: `cost: { base, moon }`, `store: { base, moon }`, `look: { base, moon }`, not `moonCost`, `moonStore`, `MOON_CARD`. Let one world copy another (`like: 'moon'`), because Mars shares most of the Moon's. This is the most useful thing to get right now. The same values can then live on the item or the world's sheet, but **only in one of them**. I suggest prices, storage and pictures on the item, and "can't be built here, because…" on the world. The example above shows them together only to be complete.
- Give each item its pictures by place (card, map, ruin), so `pictureFor` has one list to read.
- Put **resources** in a table too, with name, icon, ground colour and rocks. They are listed by hand in `DEP_RES`, `DEP_TYPES`, `CARGO_RES`, `WAY_RES`, `RES_WORD`, `RES_ICON`, `HARVESTS`, `CFG.storage`, `CFG.prodPerTile`, the top bars and the save. A new planet's resource would otherwise touch them all.
- Write descriptions without "Moon" where the world's name can be filled in.

**Step 3, splitting `game.js`:**

- Make a **worlds** file (grid, `worldOf`, conversions, sheets), a **ground** file (generators and ores), a **flight** file, a **sky** file (`BODY`, orbits, Vulcan) and a **pictures** file (`SHAPES`, sprite loading, `pictureFor`). Keep the drawing of ground worlds apart from the drawing of far planets.
- Split first and generalise after. Don't move and change the same code in one go.
- Best order: programme steps 1 and 2, then 3, then this plan. The leak fix can go at any time once the check exists.

## 10. Risks

| Risk | What to do |
|---|---|
| Screens in a shared world stop matching | Step 1 first. One change at a time. Open worlds at a fixed game moment, never when someone looks |
| An old save breaks | The five rules in part 3. Keep real old saves as tests |
| Home tiles get treated as a new world, or the reverse | Search for leftover `onMoon`, `MOON_Y0`, `H` and `N` after each step |
| Part of the code keeps using a short, old list after a world opens | One function replaces them all; `tools/check.js` checks every length |
| Phones run out of memory or stutter | The phone tests and the stop list |
| Names used by the catalog or `mp.js` are missed | Search every file, not just `game.js`; test with two screens |
| A new world is a lot of work, then nobody visits | Try each one rough and hidden first |
| Too many goods to follow | One per world at most; hide those not found yet |
| Things are hard to see on red or dark ground | Own ore colours; check every player colour |

**Not checked:** any new world inside the running game, real phones, two screens together, drawing speed, flying a rocket from a Moon pad, and air defence, mortars or turrets acting across worlds (read in the code, not tried).

## 11. Decisions still open

**Before Mars**

1. **Is it called Mars or Aries?** *Recommend Mars.* Everyone knows it at once. It won't match Zeus and Poseidon, but the game already says "the Moon". Only the name on screen changes.
2. **How do you travel to far worlds?** *Recommend: choose the world, the rocket flies itself for a minute or two, then you land by hand.* Every far world would work the same way, with longer trips further out.
3. **Why go to Mars?** *Recommend titanium, found only there, for a stronger turret level at home.* The plan works with another reward too.
4. **Do existing games get the new worlds?** *Recommend yes.* Nothing anyone has built is touched.
5. **Fix the blast bug first?** *Recommend yes, as soon as the automatic check is ready.* It only stops an explosion on one world from damaging another.

**Before Vulcan**

6. **May Vulcan be about 30% narrower than it looks today?** *Recommend yes.* It then shares Mars's space and needs no more memory. It would be almost as big as Mars.

**Before the outer planets**

7. **May floating stations come back, at the gas giants only?** You have just removed space stations. *Recommend yes, but decide after Vulcan.* These would have a purpose: they are the only way to use a planet without ground. If not, the giants stay as scenery, and their two gases could come from their moons.
8. **Should the gas giants give hydrogen and deuterium, not helium-3 as the design document says?** *Recommend yes,* so the Moon stays important.
9. **Finish Zeus before starting Poseidon?** *Recommend yes,* so each trip outward feels complete.
10. **Is the far world the end goal?** *Recommend yes: its crystals build one last great thing at home.* What that is can wait.

---

## Appendix: what is special about the Moon today

Everything is in `prototype/game.js` unless another file is named. "Sheet" means it can become a setting. "Code" means the logic itself must learn to handle several worlds.

### Grid and coordinates (code)

- One grid holds both worlds. Home is rows 0–999. The Moon is a 266 × 266 square below it, placed by `MOON_S`, `MOON_X0`, `MOON_Y0`, `DISK_H`, with `W` = 1000, `H` = 1270, `N` = 1,270,000.
- `onMoon(i)` means "this tile is below row 1004", so anything else put in that strip would count as the Moon. `moonCountry`, `onMoonTile`, `inMoonGrid` and `MOON_LM` (its landmass number) follow from it.
- `moonFrame`, `viewMoonFrame`, `moonToWorld` and `worldToMoon` convert between the stored square and the moving, turning Moon in the sky.
- A country is always on one world. That rule is worth keeping.

### Terrain and deposits (mostly sheet)

- Settings are in `CFG.moon`. `computeMoon` makes the relief and colours; `generateMoon` marks all Moon ground as `MOUNTAIN`; `moonOres` places deposits from its own random sequence.
- Ore layouts have versions (`MOON_ORES` = 3, `game.moonV`, `mv` in saves). `matchMoon` re-lays the old layout for older games. It does this by **deleting every deposit after `moonDep0`**, so a second world's deposits would be deleted too. Fix this before adding one.
- `paintTerrain`, `drawDepositsDetail`, `drawUraniumGlow` and `MOON_BIOME_NAME` have Moon looks.
- `game.landTiles` counts Moon land, so a new world would change everyone's territory percentage.

### Prices and storage (sheet)

- `moonCost` sits on settlement, Town level, station, truck and the missile shot. `moonStore` sits on the launch pad.
- Read through `costAt`, `shownCost`, `shotCost`, `pricesOnMoon`, `upgradeStep` and `recomputeBuildings`.
- `supplyWish` leaves wood out of Moon supplies.

### What can be built (sheet)

- `NOT_ON_MOON` (with reasons), `MOON_ONLY`, and `moon: true` on fusion plant, extractor, star dock and Moonopolis, meaning "you must have landed first".
- `landedMoon`, `game.moonIn`, `isUnlocked` and `lockedWhy` handle that unlock.
- `canBuild` has its own Moon branches: rigs go straight on rock (`MOON_RIG_ON`, `rigOn`), docks are Moon-only, nuclear plants need no coast.

### Power (sheet)

- The only rule difference is the nuclear plant's coast. Solar and fusion give the same power in both places. Nuclear plants have their own Moon drawing (`drawMoonNuclear`, `MOON_FINS`).

### Cities and Moonopolis (sheet)

- Moonopolis is an extra city level with `moon: true`, handled in `topLevelAt`, `levelLock` and `upgradeStep`.
- Names: `MOON_LEVELS`, `MOON_TIERS`, `MOON_NAMES`, `moonName`.
- Pictures: `settleSprite`, `ruinSprite`, `citySpriteSize`, `citySpriteLift`, `MOON_LOOKS`, `lookOf`, `drawMoonopolisLights`.

### Rockets, landing and supply shuttles (code and sheet)

- `f.over` says which world a rocket is above: 0 space, `FLY_HOME` = 1, `FLY_MOON` = 2. It is saved.
- `CFG.rocket.flight` has a set of `moon…` numbers for gravity, thrust, drag, height and landing speed. `flyStep`, `landOf`, `touchKind`, `canMoonSettle`, `settleRocket`, `stepFlight`, `predictPath`, `rocketAlarms` and the `moonsettle` command branch on the Moon.
- Only home and the Moon pull on a rocket.
- `launchRocket` always starts a flight as `FLY_HOME`, even from a Moon pad. Not tested, but it looks wrong. Check it before allowing launches from other worlds.
- Supply shuttles are links of kind `'rocket'`, made in `arriveAs`, with one fixed trip time (`shuttleTrip`, 75 s). `shuttleAt` and `padWorld` draw them between moving worlds.

### Weapons and launch windows (code)

- `pickWeapon` keeps ordinary weapons on one world. `fireIntoSpace`, `spaceWhy`, `spaceShot`, `shotHitsMoon`, `shotLands` and `shotHitsBody` let missiles and nuclear bombs fired from home reach the Moon through a launch window. The range rings have their own Moon case.
- `boilSea` skips the Moon.
- **These never ask which world they are on:** `blastTiles` (used by `explodeOnce` and `truceInBlast`), `scarLand`, `tryIntercept`, `yourMortars`, `gunStep` and `frontNear`, `underGuns`, `crowdingCity`. (The rail and port joining rule, `CFG.joinReach`, only looks inside one country, so it is safe.)
- Measured in seed 7: home's southernmost land is stored 15 tiles from the Moon's north. A nuclear bomb (radius 16) there covers up to 138 Moon tiles. A fusion blast (radius 90) near there scarred 6,300 and cut into ore. By the same code it works in reverse.

### Warship (code)

- `shipTouch`, `canShipDock`, `shipDockAt` and `drawDockGuide` assume docks are on the Moon.
- `laserTrace`, `laserAim` and `lasFrame` treat home, Moon and "other body" as three kinds of target. `laserBurn` does check the world.
- A dying ship's reactor only blasts the ground over home.

### AI players (sheet)

- `aiplayer.js` and `bot.js` skip Moon tiles. AI players never fly. `spawnNations` and `spawnWorldBots` use home rows only.

### Drawing and camera (code and sheet)

- `drawMoon`, `drawMoonImage` and `clipMoon` cut the Moon's square out of the shared terrain, border and fill pictures. `viewRanges` returns a home part and a Moon part. `drawBorderLines`, `paintFar` and the front glow each have a second Moon pass.
- `toScreen` and `toWorld` have Moon branches. Following uses `cam.follow === 'moon'`, `followBody`, `LOCKABLE` and the L key.
- `MOON_DUST`, `MOON_SLEEPER`, `drawMoonTracks`, `moonStationHouse` and the crawler replace roads, rails and trucks.

### Interface text (sheet)

- The build bar has a Moon version: `MOON_CARD`, `MOON_SKIN`, `skinOf`, `MOON_FIXED`, `MOON_START`, `fitsBar`, `barOf`, `shownBar`, `offMoon`, `cardIcon`, `game.moonBar`, `game.moonUsed`, and the styles `#build.moon` and `.nomoon`.
- The word "Moon" is typed into building descriptions, tips, toasts, the country list and the help in `index.html`.
- `catalog/build.js`, `catalog/notes.js` and `tools/moon_town_sprites.py` use some of these names and must change with them.

### Saves (code)

- `mv`, `moonBar`, `moonUsed`, `moonIn`, each country's `moon`, each flight's `over`, and the followed body.
- Land ownership (`runs`) and buildings are saved **by tile number**, so **home and Moon tiles must never move and `W` must never change**.
- `loadGame` rejects a save with the wrong number of tiles, except saves from before the Moon, which it fills with empty land. We can reuse that trick.

### Multiplayer (code)

- `mp.js`: `applyRoots` calls `matchMoon`. `LOCAL` lists the Moon bar as private to each screen. `worldHash` compares every tile on all screens every 100 steps.
- Everything that decides an outcome must give the same answer on every screen, so players must all have the same game version. The existing version check already covers this.

### What other planets already have

`CFG.sun`, `CFG.vulcan` and `CFG.planets` (Aries, Zeus, Poseidon, the seed world, and their moons) give size, orbit, year and spin. `makeBody` and `BODY` turn them into bodies you can see, follow and shoot, with types of ground and descriptions. Vulcan uses older code of its own (`VULCAN`, `vulcanPos`, `vulcanBiomeAt`). **None has tiles, deposits, buildings, gravity or a landing.**

`BODY` is the right base for a world's place in the sky. What is missing is the ground half.
