# From "the Moon" to "a world": the plan

Written 20 December 2026 against `main` at `a826c4f`. Study only; no code was changed.

## Summary

**Where we are.** The game has two places you can live: your home world and the Moon. The Moon was added as a long list of exceptions: "if this is the Moon, charge iron instead of wood", "if this is the Moon, no ports". About 750 lines of the main file mention it. Adding a planet the same way would mean writing every exception again.

**What we want.** One settings sheet per world: its size, ground, ores, prices, what can't be built there, gravity, names and pictures. The game reads the sheet instead of asking "is this the Moon?". A new planet is then mostly a new sheet, plus its art.

**The good news.** The Moon's land is stored in a strip underneath the home map, and that strip is mostly empty. There is room for **two more Moon-sized worlds beside the Moon**, using no extra memory and leaving every saved game loadable.

**The main obstacle is the journey, not the land.** Today's rockets cannot reach another planet. The nearest one is always further away than the distance at which the game declares a rocket lost. A new world needs a new way to travel.

**A bug found on the way.** The game thinks the Moon is right next to your world's south coast, because that is how the two are stored. A fusion plant blowing up in the far south also scars the Moon. I tested this in a throwaway world: one blast damaged 6,300 of the Moon's 53,096 tiles. This should be fixed early, because more worlds make it worse.

**Recommendation.** Keep one big map and use the empty space. Move the Moon's exceptions into a settings sheet in small steps that players won't notice, then add one small new world with an automatic cruise to get there.

**Your decisions** (details at the end):

1. Which world comes first, and how big? *I suggest a small Aries.*
2. How do players get there? *I suggest an automatic cruise, then landing by hand.*
3. Why would anyone go? *I suggest one new resource that unlocks one new thing.*
4. Do existing games get the new world? *I suggest yes.*
5. Do AI players go there? *I suggest not at first.*
6. May we fix the blast bug early? *I suggest yes.*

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

- `pickWeapon` keeps ordinary weapons on one world. `fireIntoSpace`, `spaceWhy`, `spaceShot`, `shotHitsMoon`, `shotLands` and `shotHitsBody` handle fusion shots between worlds and when the target is in view. The range rings have their own Moon case.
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

  look: { skins: MOON_SKIN, cards: MOON_CARD, cities: MOON_LOOKS,
          track: MOON_DUST, sleeper: MOON_SLEEPER, truck: 'crawler' },
  bar:  { fixed: ['settlement', 'rig', 'solar'], start: ['drill', 'pad'] },
  ai:   { settles: false },
};
```

- `WORLDS.home` has the same shape. Its prices are the ordinary ones, so `cost` and `store` are empty. Its terrain generator stays as it is.
- Anything a sheet leaves out uses the ordinary value.
- The physics numbers, `ground`, `ores`, `build`, `cost` and `store` decide outcomes. `look`, `bar` and the names are only for show.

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

## 4. Steps, in order

Each can ship alone. Steps 1–8 should be invisible except step 3. Raise the `?v=` numbers each time. "Same world" below means `tools/check.js` gets the same tiles and the same world hash as before for several fixed seeds.

| # | Step | Done when |
|---|---|---|
| 1 | **Safety net.** Teach `tools/check.js` to compare fixed seeds, load an old save with a Moon colony, a pre-Moon save, and an `mv: 1` save. | It passes on today's game and fails if a Moon tile is moved |
| 2 | **Name the worlds.** Add `WORLDS` with home and Moon, `worldOf`, `sameWorld`. Keep `onMoon` as a shortcut. | Same world |
| 3 | **Fix the leak.** Add `sameWorld` to the functions listed under Weapons. *Visible: blasts stop at their own world.* | A fusion blast in the far south leaves the Moon untouched, and the reverse |
| 4 | **Rules from the sheet.** Prices, storage, allowed buildings, unlocks, city levels, names. Do it with the item table (programme step 2). | Same world; every price and refusal matches |
| 5 | **Ground from the sheet.** Generator, ore rules and version per world. `matchMoon` becomes per-world and touches only that world's deposits. Count territory separately from new worlds. | Same world, including ore versions 1, 2 and 3 |
| 6 | **Flight from the sheet.** `f.over` becomes a world number (0, 1 and 2 unchanged). Gravity and landing come from the sheet. `moonsettle` is still understood. | A recorded Moon flight lands on the same tile |
| 7 | **Drawing and camera by loop.** One "draw this world" for any world; one conversion function taking a world. | Screenshots match; no slower on a real phone |
| 8 | **Bars, text and saves by world.** Build bar, followed world, country list, per-world save fields. | Old saves load; a new save reloads the same |
| 9 | **Hidden trial world.** A plain test world in the left space, behind an address setting, private worlds only. Found a colony with a test command, build, fight, save, reload, play with two screens. | Two screens stay identical for 30 minutes |
| 10 | **The journey.** Choose a destination, automatic cruise, landing by hand; supply shuttles with a trip time per world; the way home. | Works by touch and by keyboard, and for another player watching |
| 11 | **The first real world.** Its sheet, art, resource and reward; then open to everyone. | Owner has tried it |

Steps 4, 5 and 6 can be reordered. Steps 2 and 3 come before everything else, and 9 before 10.

### Why step 10 is needed

In disk terms: a flight ends as "lost" 19,920 tiles from home. The Moon is 2,988 away. The closest Aries ever comes is about 26,900, and Vulcan about 29,600; both also move quickly past. Raising the limit would not be enough: the trip would be long, mostly empty, and hard to aim, above all on a phone.

### What this means for programme steps 2 and 3

**Step 2, item details in one place:**

- Key differences by world: `cost: { base, moon }`, `store: { base, moon }`, `look: { base, moon }`, not `moonCost`, `moonStore`, `moonTruck`. This is the most useful thing to get right now. The same values can then live on the item or the world's sheet, but **only in one of them**. I suggest prices, storage and pictures on the item, and "can't be built here, because…" on the world. The example above shows them together only to be complete.
- Put **resources** in a table too. They are listed by hand in `DEP_RES`, `DEP_TYPES`, `CARGO_RES`, `WAY_RES`, `RES_WORD`, `RES_ICON`, `HARVESTS`, `CFG.storage`, `CFG.prodPerTile`, the top bars and the save. A new planet's resource would otherwise touch them all.
- Write descriptions without "Moon" where the world's name can be filled in.

**Step 3, splitting `game.js`:**

- Make a **worlds** file (grid, `worldOf`, conversions, sheets), a **ground** file (generators and ores), a **flight** file and a **sky** file (`BODY`, orbits, Vulcan).
- Split first and generalise after. Don't move and change the same code in one go.
- Best order: programme steps 1 and 2, then 3, then this plan. The leak fix can go at any time once the check exists.

## 5. Adding one planet afterwards

1. A sheet: free grid space, next number, ground, ores, prices, limits, gravity, names.
2. Its place in the sky, which Aries and the others already have in `CFG.planets`.
3. A ground style. Reusing "cratered" is free; a new one is a new function.
4. Art: ground colours, and city and building pictures. Reusing the Moon's is fine for a first version.
5. Its resource and reward, as table entries. **A new kind of machine or weapon is still real programming.**
6. The catalog, help text and check seeds.

With Moon art and existing ores this is a small job. Art and a new reward are most of the work for a real one. Two worlds fit free; the third needs extra rows.

## 6. Risks

| Risk | What to do |
|---|---|
| Screens in a shared world stop matching | Step 1 first. One change at a time. Everyone gets the new version together |
| An old save breaks | The five rules in part 3. Keep real old saves as tests |
| Home tiles get treated as a new world, or the reverse | Search for leftover `onMoon` and `MOON_Y0` after each step |
| A world with grass or sea confuses home-only rules (spawning, ports, coasts) | First world has neither, and no new player may start there |
| Phones slow down | Use the free space; draw only worlds on screen; measure on a real phone at steps 7 and 9 |
| Names used by the catalog or `mp.js` are missed | Search every file, not just `game.js`; test with two screens |
| Lots of work, then an empty planet nobody visits | Settle decision 3 before step 10 |
| Step 3 touches combat | It only removes effects across worlds. Test blasts, air defence, mortars and turrets on each world |

Not checked in this study: real phones, two screens together, flying a rocket from a Moon pad, and air defence, mortars or turrets acting across worlds (read in the code, not tried).

## 7. Decisions for the owner

1. **Which world first, and how big?** *Recommend Aries, at the Moon's size.* It is already in the sky and fits free. But it would look half as wide as it does now. Keeping its present size takes about 40% more memory, which phones would feel. Another choice is a second moon of your own world: easier to reach, less exciting.
2. **How do players get there?** *Recommend: pick the planet, the rocket cruises there by itself in a minute or two, then you land it by hand.* Flying the whole way would be long and very hard on a phone.
3. **Why go?** *Recommend one resource found only there, needed for one strong new item.* Helium-3 did this for the Moon. You choose the item; the plan works with any.
4. **Do existing games get the new world?** *Recommend yes.* Its place in their map is empty, so nothing anyone built is touched.
5. **Do AI players go there?** *Recommend not at first.* They don't go to the Moon either. Teaching them space is a project of its own.
6. **Fix the blast bug early?** *Recommend yes, as soon as the automatic check is ready.* The only thing players lose is an accident: an explosion on one world damaging the other.
