# From "the Moon" to "a world": the plan

Written 20 December 2026 against `main` at `a826c4f`. Study only; no code was changed.

## Summary

**Where we are.** You can live in two places: your home world and the Moon. The Moon was added as a long list of exceptions: "if this is the Moon, charge iron instead of wood", "if this is the Moon, no ports". About 750 lines of the main file mention it. Adding Mars the same way would mean writing every exception again.

**What we want.** One settings sheet per world: size, ground, colours, ores, prices, what can't be built, gravity, sunlight, names and pictures. The game reads the sheet instead of asking "is this the Moon?". Mars is then mostly a new sheet, plus some art and the journey.

**Mars is a good next step, and part of it exists.** The red planet, "Aries", already has rust plains, dark rock, ice caps, a canyon and volcanoes. It is only a picture today: you can look at it but not land. I ran its painter at the Moon's size, and it gave a full map of 53,096 tiles, exactly as many as the Moon has.

**It fits.** The Moon's land sits in a strip under the home map that is mostly empty. Mars fits beside the Moon with almost no extra memory, and saved games keep loading.

**Drawing and pictures are manageable.** Most of the Moon's drawing can be shared. A first Mars needs about 3 newly drawn pictures. Another 20 can be made from the Moon's by a recolouring script, and 9 used as they are.

**The main obstacle is the journey.** Mars is never nearer than about 26,900 tiles, and the game declares a rocket lost at 19,920. We need a new way to travel.

**A bug found on the way.** An explosion in your world's far south also damages the Moon, because the two are stored side by side. In a throwaway test, one blast scarred 6,300 Moon tiles. Fix this early: Mars would sit beside them too.

**Your decisions** (details at the end):

1. Mars or Aries? *I suggest the name Mars.*
2. How big? *I suggest the Moon's size.*
3. How do players get there? *I suggest an automatic cruise, then landing by hand.*
4. Why would anyone go? *I suggest titanium, found only there.*
5. Do existing games get Mars? *I suggest yes.*
6. Do AI players go there? *I suggest not at first.*
7. May we fix the blast bug early? *I suggest yes.*

---

## 1. What is special about the Moon today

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

- `drawMoon`, `drawMoonImage` and `clipMoon` cut the Moon's square out of the shared terrain, border and fill pictures. `viewRanges` returns a home part and a Moon part. `drawBorders`, `paintFar` and the front glow each have a second Moon pass.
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

## 2. A world's settings, with the Moon as the example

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

## 3. How to store several worlds

**Recommendation: keep the one grid. Put small worlds in the empty space beside the Moon. Add rows at the bottom only if a world is too big for that.**

```
columns  0 ─────────── 366 │ 367 ── 632 │ 633 ─────────── 999
rows     0–999              home world
rows     1004–1269  [ free ]│   Moon    │ [ free ]
rows     1270+              later, only if needed
```

A world of radius up to 130 fits each free space without adding rows. Use `worldOf(i)` (which world a tile is on) and `sameWorld(a, b)` in place of `onMoon` and bare distances. Home is checked first, so the common case stays fast.

### What each choice costs

Adding up the per-tile lists and map pictures gives about 99 bytes a tile. These memory figures are sums, not measurements.

| Choice | Extra tiles | Extra memory | Old saves |
|---|---|---|---|
| Two Moon-sized worlds in the free space | 0 | about 0 | Load as now |
| One more full-width, Moon-height band | 270,000 | about 27 MB | Pad with empty land |
| Aries at the size it has in the sky (radius 264) | about 538,000 | about 53 MB (+42%) | Pad with empty land |
| Separate lists for each world | Only what is used | Lowest for big worlds | Need converting |

- **Phone speed.** On this desktop, the tile comparison took about 1.4 ms, the save's land list 1.4 ms, rebuilding fronts 5.4 ms, a full road and rail update 13 ms, and repainting the land 26 ms. Phones are slower and **were not tested**. The free-space choice adds no tiles to these. It does add a world to generate at the start: the Moon's ground takes 59 ms here. Drawing only matters while a world is on screen.
- **Saves.** Land is stored as runs of the same owner, so empty land costs almost nothing. Only what players build there adds to a save.
- **Multiplayer.** The comparison already covers the empty strip, so a world there is checked with no extra work. It does not cover deposits; add each world's ore version.
- **Why not separate lists?** The code looks up a tile by a single number in hundreds of places (`owner[…]` alone about 230 times). Changing them all risks players' games drifting apart, for savings we don't need with small worlds.
- **Limit.** Keep worlds small. Two at radius 130 or less is free; a planet the size of home would nearly double everything.

### Rules that keep old saves loading

1. Never change `W`. Never move home or the Moon.
2. New rows go only at the bottom. Fill shorter saves with empty land, as `loadGame` already does for pre-Moon saves.
3. Keep reading `mv`, `moonIn`, `moonBar`, `moonUsed` and `moon` forever. New saves write a per-world version; a missing field means "only the Moon".
4. Generate new worlds **after** home and the Moon, each from its own random sequence, so existing ground never shifts.
5. Never reuse a world number.

## 4. Drawing a world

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

Three things to watch:

- **Iron would be hard to see on Mars.** Iron ground is a red-brown (156, 98, 74), very close to the rust plains (about 176, 90, 56). Mars needs its own iron colour. Check red and orange players' borders too.
- **Don't keep two pictures of Mars.** Once it has ground, stop painting the old Aries picture. Its look then always matches what you find when you land, and the memory is freed.
- **Phones.** Only worlds on screen are drawn. The Moon's rocks and towns are not cached, so a busy Mars costs what a busy Moon does. Measure on a phone before adding more.

## 5. Pictures for each world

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

### What Mars needs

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

## 6. Mars as the second worked example

Facts are marked **today**. Everything marked *proposal* is invented here and should be tuned by playing.

### What Aries has today

- **In the settings:** `CFG.planets.aries` is size 0.53, orbit 1.5, spin 120 seconds. That gives a radius of 264 tiles and a year of 1,323 seconds (22 minutes).
- **Ground, from `paintAries`:** rust plains, dark basalt, polar ice, canyon, volcano and cratered highlands, the same for everyone with the same map number.
- **Behaviour:** you can follow it with the R key, read its ground types, and hit it with a shot, which only makes a flash.
- **Missing:** tiles, ores, gravity, landing and prices.

I ran `paintAries` outside the game at radius 130 for four map numbers. Each gave 53,096 tiles in a 266 × 266 square, in under 50 ms on this desktop:

| Ground | Share of Mars |
|---|---|
| Rust plains | 37–48% |
| Dark basalt | 22–38% |
| Cratered highlands | 10–20% |
| Polar ice | 8–9% |
| Volcano | 3–5% |
| Canyon | 3% |

### The sheet

```js
WORLDS.mars = {
  num: 3, name: 'Mars', icon: '🔴', body: 'aries',       // the inside name stays 'aries'
  grid: { x: 50, y: 1004, size: 266 },                   // proposal: the free space left of the Moon
  sky:  { radius: 130, parent: 'sun', orbit: 1.5, spin: 120 },   // radius is a proposal (today 264)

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
    titanium: { count: 6,  size: [5, 9],   on: ['Volcano', 'Canyon'], apart: 0.3 },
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
  travel: { from: 'home', how: 'cruise', time: 90, needsLandingOn: 'moon' },   // proposals

  look: { prefix: 'mars', borrow: 'moon', glow: [232, 120, 80], dot: '#d0704a',
          oreColours: { iron: [92, 34, 38] },            // proposal: dark red, to show up on rust
          uraniumGlows: false, vehicle: 'crawler', dust: 'rust', sleeper: '#8a6a58' },
  bar:  { fixed: ['settlement', 'rig', 'solar'], start: ['drill', 'titaniumMine'] },
  ai:   { settles: false },
};
```

### How it would play

| | Moon (today) | Mars (proposal) |
|---|---|---|
| **In one line** | The fuel station next door | The colony that must look after itself |
| **Supplies** | Every 75 seconds | Every 3 minutes each way, so plan ahead |
| **Sunlight** | Full power | About half: 6 panels run a rig, not 3 |
| **Better power** | Uranium is everywhere | Little uranium, no helium-3: ship it in, or cover land in panels |
| **Iron** | Ordinary | Rich, so it can build for itself early |
| **Only there** | Helium-3, star dock | Titanium |
| **Where to land** | Dark plains for uranium, highlands for iron | Volcanoes and canyon for titanium, but ice is at the poles: you can't have both |
| **War with home** | Home can fire missiles and nuclear bombs at it | Out of range: only fights between colonies on Mars |

**Getting there.** Launch from home as now. Once in space, a "Fly to Mars" button starts the cruise. The rocket flies itself for about 90 seconds and you can go back to your game. It arrives above Mars and you land by hand, as on the Moon. With nobody at the controls it should wait in orbit. *Proposal: you must have landed on the Moon first.*

**Supplying it.** The colony gets a pad and a shuttle link, exactly as on the Moon, with a longer trip. Shuttles already carry 2,500 goods and 15 people.

**Later, to add character:** dust storms that cut solar power, and trips that take longer when Mars is on the far side of the Sun. The real distance swings between about 27,000 and 134,000 tiles roughly every 26 minutes. Both can be worked out from the game clock and map number, so every screen agrees.

### Where Mars tests the settings

**Settings alone are enough for:** prices, storage, refusals, names, ore places, colours, gravity, unlocks, build bar and pictures.

**New shared code, useful to every later world:**

| What | Why |
|---|---|
| Ore rules by named ground | The Moon's code knows only "plains" or "highlands" |
| Sunlight strength | Solar is a fixed 1.5 MW everywhere. A country is on one world, so it is one multiplication, plus the numbers shown on cards |
| A world that orbits the Sun and spins | The Moon's frame is built around circling home. `genericPos` already gives the place and turn |
| Air between none and full | Today it is either home's air or nothing |
| Trip time per world | One fixed number today |
| Cruise | New flight stage with its own saved state |
| `like: 'moon'` | Lets a sheet start from another and change a few values |
| A new resource | Needs the resource table from programme step 2 |

**Code only for Mars:** the ground generator (it exists) and dust storms, if wanted. Nothing else so far, which suggests the settings have the right shape.

**One gap to decide on:** a shot into space can already hit Aries, with only a flash. Once people live there, either the shot must land or it must be refused. Keep it harmless in the first version and say so in the message.

## 7. The smallest Mars worth playing

**In the first version:**

- Mars at the Moon's size, with the ground it has today
- Iron, stone, ice, a little uranium, and titanium
- Fly, cruise, land, found a colony; supply shuttles both ways
- Everything that works on the Moon, except helium-3 and star docks
- Weaker sunlight
- One reward for titanium. *Proposal: a stronger turret level at home, because turrets already have levels and need no new machine.*
- The 23 picture files in part 5
- Works on phones, in shared worlds, and after saving

**Can wait:**

- A special top city for Mars
- Dust storms and changing trip times
- Flying the rocket home by hand (shuttles bring goods back)
- Weapons and warships between Mars and anywhere else
- A Mars star dock
- AI players
- Its own menu cards for the 9 borrowed pictures
- Workers in space suits, and other small touches

**Before any of the art or titanium,** a rough Mars can be tried behind a hidden setting: real ground, Moon pictures, existing ores. That shows whether it is fun while changes are still cheap.

## 8. Steps, in order

Each can ship alone. Steps 1–8 should be invisible except step 3. Raise the `?v=` numbers each time. "Same world" below means `tools/check.js` gets the same tiles and the same world hash as before for several fixed seeds.

| # | Step | Done when |
|---|---|---|
| 1 | **Safety net.** Teach `tools/check.js` to compare fixed seeds, load an old save with a Moon colony, a pre-Moon save, and an `mv: 1` save. | It passes on today's game and fails if a Moon tile is moved |
| 2 | **Name the worlds.** Add `WORLDS` with home and Moon, `worldOf`, `sameWorld`. Keep `onMoon` as a shortcut. | Same world |
| 3 | **Fix the leak.** Add `sameWorld` to the functions listed under Weapons. *Visible: blasts stop at their own world.* | A fusion blast in the far south leaves the Moon untouched, and the reverse |
| 4 | **Rules from the sheet.** Prices, storage, allowed buildings, unlocks, city levels, names. Do it with the item table (programme step 2). | Same world; every price and refusal matches |
| 5 | **Ground from the sheet.** Generator, ore rules and version per world. `matchMoon` becomes per-world and touches only that world's deposits. Count territory separately from new worlds. | Same world, including ore versions 1, 2 and 3 |
| 6 | **Flight from the sheet.** `f.over` becomes a world number (0, 1 and 2 unchanged). Gravity and landing come from the sheet. `moonsettle` is still understood. | A recorded Moon flight lands on the same tile |
| 7 | **Drawing, pictures and camera for any world** (parts 4 and 5). One `drawGroundWorld`, one conversion function taking a world, one `pictureFor`. | Screenshots of the Moon match at all five distances; no slower on a real phone |
| 8 | **Bars, text and saves by world.** Build bar, followed world, country list, per-world save fields. | Old saves load; a new save reloads the same |
| 9 | **Rough Mars, hidden.** Its real ground and existing ores, with Moon pictures, behind an address setting in private worlds only. Found a colony with a test command, build, fight, save, reload. Add weaker sunlight. | Two screens stay identical for 30 minutes |
| 10 | **The journey.** Automatic cruise, landing by hand; shuttles with a trip time per world. | Works by touch and by keyboard, and for another player watching |
| 11 | **Titanium and its reward,** through the resource and item tables. | Mined, shipped home and spent |
| 12 | **Mars pictures,** then open it to everyone. | Owner has played it |

Steps 4, 5 and 6 can be reordered. Steps 1, 2 and 3 come before everything else, and 9 before 10. Steps 11 and 12 can happen side by side.

### Why step 10 is needed

In disk terms: a flight ends as "lost" 19,920 tiles from home. The Moon is 2,988 away. The closest Mars (Aries) ever comes is about 26,900, and it moves quickly past. Raising the limit would not be enough: the trip would be long, mostly empty, and hard to aim, above all on a phone.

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

## 9. Adding one planet afterwards

After Mars, the next one needs:

1. A sheet: free grid space, next number, ground, ores, prices, limits, gravity, sunlight, names. Start from `like: 'moon'` or `like: 'mars'`.
2. Its place in the sky, which most already have in `CFG.planets`.
3. A ground generator. Planets with a solid surface already have a painter that can be adapted, as Aries' can. Gas giants have no ground.
4. Pictures: run the recolouring script, and borrow the rest.
5. Its resource and reward, as table entries. **A new kind of machine or weapon is still real programming.**
6. The catalog, help text and check seeds.

The reward and its balance are most of the work. After Mars, one more Moon-sized world fits free; later ones need extra rows.

## 10. Risks

| Risk | What to do |
|---|---|
| Screens in a shared world stop matching | Step 1 first. One change at a time. Everyone gets the new version together |
| An old save breaks | The five rules in part 3. Keep real old saves as tests |
| Home tiles get treated as a new world, or the reverse | Search for leftover `onMoon` and `MOON_Y0` after each step |
| A world with grass or sea confuses home-only rules (spawning, ports, coasts) | Mars has neither, and no new player may start there |
| Phones slow down | Use the free space; draw only worlds on screen; measure on a real phone at steps 7 and 9 |
| Names used by the catalog or `mp.js` are missed | Search every file, not just `game.js`; test with two screens |
| Lots of work, then an empty planet nobody visits | Try the rough Mars at step 9. Settle decision 4 before step 11 |
| Mars feels like a red Moon | Keep its three differences: far away, weak sunlight, titanium away from ice |
| Things are hard to see on red ground | Own iron colour; check every player colour and the fronts at step 9 |
| Step 3 touches combat | It only removes effects across worlds. Test blasts, air defence, mortars and turrets on each world |

Not checked in this study: Mars inside the running game (only its painter, on its own), real phones, two screens together, flying a rocket from a Moon pad, and air defence, mortars or turrets acting across worlds (read in the code, not tried).

## 11. Decisions for the owner

The owner has chosen Mars as the next world.

1. **Mars or Aries?** *Recommend Mars.* Everyone knows at once what it is, and the game already says "Earth" and "the Moon". The cost is that it won't match Zeus and Poseidon. Only the name on screen changes; inside the game it stays `aries`.
2. **How big?** *Recommend the Moon's size.* It fits free, and there is plenty of room: about 53,000 tiles. But Mars would look half as wide in the sky as it does now, and the same size as the Moon. Keeping today's size takes about 40% more memory, which phones would feel.
3. **How do players get there?** *Recommend: press "Fly to Mars", the rocket cruises by itself for a minute or two, then you land it by hand.* Flying the whole way would be long and very hard on a phone.
4. **Why go?** *Recommend titanium, found only there, for a stronger turret level at home.* Helium-3 did this for the Moon. You choose the reward; the plan works with any.
5. **Do existing games get Mars?** *Recommend yes.* Its place in their map is empty, so nothing anyone built is touched.
6. **Do AI players go there?** *Recommend not at first.* They don't go to the Moon either. Teaching them space is a project of its own.
7. **Fix the blast bug early?** *Recommend yes, as soon as the automatic check is ready.* The only thing players lose is an accident: an explosion on one world damaging the other.
