# Map Conquest

A browser strategy game: grow cities, build an economy and weapons, conquer the map, and reach the Moon.
Plain HTML, CSS and JavaScript, no build step and no dependencies to install. GitHub Pages serves `main`, so **a push to `main` is live in about a minute**.

- Home page: https://yclen.github.io/map-conquest/
- Game: https://yclen.github.io/map-conquest/prototype/

## Find what to edit

**Start with [catalog/CATALOG.md](catalog/CATALOG.md).** It lists every item in the game with its pictures, the functions that draw it, the functions that hold its rules (and the file each is in), and its settings. `catalog/index.html` is the same thing with pictures, for people.

| Path | What it is |
|---|---|
| `prototype/items.js` | **Every building, vehicle and weapon, one entry each**: name, text, price, where it can go, pictures, size. The top of the file explains the fields |
| `prototype/world-sheets.js` | **Every world you can live on, one settings sheet each**: place, sky, ground, ores, power, supplies, cities, flight, look. The top of the file explains the fields |
| `prototype/world-settings.js` | **The settings of a new world** (AI players: how many, how strong, turrets), chosen in the owner's hidden panel (the gear next to New map on the home page). One line per setting; read with `worldSetting(key)`. The home page loads it too |
| `prototype/config.js` | `CFG`: every other number of the rules. Small helpers (random numbers, `clamp`, `fmtNum`) |
| `prototype/pictures.js` | How things look: the drawn shapes (`SHAPES`), loading the PNGs, buildings painted by code |
| `prototype/worlds.js` | Which world a tile is on (`worldOf`), the tile lists themselves, `game` (all that a save holds), where worlds are in the sky and drawing them |
| `prototype/ground.js` | Making the map and the other worlds' ground (`GROUND_MAKERS`), deposits and ores, painting the ground, craters and fallout |
| `prototype/sky.js` | Stars, the Sun, the planets and moons nobody can land on yet, locking the camera onto one |
| `prototype/countries.js` | Starting, claiming land, borders, pushes, the old AI nations, wars and truces |
| `prototype/economy.js` | Cities, people, collectors, goods, unlocks, what can be built where and for how much |
| `prototype/transport.js` | Roads, rail, sea lines, pipes, bridges, supply shuttles, trucks and boats you drive |
| `prototype/weapons.js` | Mortars, missiles, nuclear bombs, air defense, turrets, and how their shots and blasts look |
| `prototype/flight.js` | Rockets: building, flying, gravity, landing, flames, the flight panel |
| `prototype/cruise.js` | Trips to other worlds: choosing one, the cruise, waiting in orbit, choosing a spot and coming down |
| `prototype/warship.js` | Star docks, the fusion warship and its laser |
| `prototype/drawing.js` | The camera, and drawing a frame: `render()`, borders, the far view, names on the map |
| `prototype/interface.js` | Cards, the build bar and menu, the tech tree, messages, tips, the top bar |
| `prototype/input.js` | Mouse, keyboard, touch, the phone's buttons, moving the camera |
| `prototype/game.js` | Runs it all, loaded last: `tick()`, `applyCommand()`, saving and loading, the start |
| `prototype/mp.js` | Multiplayer |
| `prototype/gamelog.js` | Sends the owner a short note of who plays and how far they get. It only reads the game. The log itself is on branch `claude/game-log` |
| `prototype/recorder.js` | Records every order with the situation behind it, for designing AI players. Only on a device that opened the owner's private link (`#rec=KEY` on the home page) |
| `prototype/aiplayer.js` | The computer players |
| `prototype/arena.js` | AI-only test world (`?arena`) |
| `prototype/bot.js` | A playtest bot, not part of normal play |
| `prototype/style.css`, `index.html` | The game's page |
| `prototype/sprites/` | Pictures. Its README explains how to add one |
| `index.html`, `home/` | The home page |
| `tools/` | Python scripts that draw the pictures |
| `catalog/` | The catalog and its builder |
| `game-idea.md` | The design document |

Not the live game: `next/` (a generated copy, never edit it), `conquest/` (a separate side game), `galaxy-demo/`, `biome-lab/`, `biome-builder/` (demos).

The files are plain scripts that share all their top-level names, loaded in the order of `prototype/index.html`. They are long: search for a name, don't read them whole. A name may be defined in one file only: the later one would silently win (the check looks for it). The top of each says what is in it, and sections have `// =====` or `// -----` headings. Functions may call anything in any file, but **code that runs while a file loads** (`const X = ...` at the top level) can only use what is in the same file or one loaded before it. A new file needs `'use strict';` at its top and a line in `index.html`. If a file doesn't load, the loading screen says so and the game doesn't start.

## Add an item

1. In `prototype/items.js`, copy the entry most like the new one and change it. Anything that differs by world is written by world, `cost: { base: {...}, moon: {...} }`; a world that isn't mentioned uses the one it copies. Give it the next free `code`, and never change the code of an item that exists: saved games use it.
2. Draw its picture (`prototype/sprites/README.md`) and name it under `pictures`, or name one that exists.
3. If it does something no other item does, write that in the file it belongs to and name the functions under `find`. A collector (`on`), a store (`store`) or an upgrade (`from`) needs no code. A new kind of power plant, weapon or vehicle does.
4. Run `node catalog/build.js` (it says what the entry lacks), then `node tools/check.js`. Add a building to the two lists in `tools/check/tour.js` that the test builds (home and Moon). The check then reports the new item as a difference: if that is all it reports, run it with `--record`.

The computer players don't build a new item until `aiplayer.js` is told when to.

## Add a world

1. In `prototype/world-sheets.js`, write a sheet: `copies: 'moon'` (or `'aries'`), the next number, and only what is different. Its square must lie on free rows of the map (the table in [docs/worlds-plan.md](docs/worlds-plan.md), part 5). Never move a world that has gone live or reuse its number: saves use both.
2. For ground of a new kind, write a maker in `ground.js` and add it to `GROUND_MAKERS`. Without one, `make: 'moon'` lays plains and craters in the sheet's colours.
3. A world that isn't near home needs `flight.cruise`, the seconds a rocket takes to get there, and `supplies.trip`, its shuttles'. The list of destinations, the trip, the orbit and the landing need nothing more.
4. In `prototype/items.js`, an item costs, looks and works on the new world as on the one it copies. Write only differences, under the world's name. For pictures, give the sheet's `look` a `dusty` (the colours of its houses and of the plates under its buildings): the game then wears the Moon's pictures recoloured, and loads them once somebody lives there. Make them with one line in `WORLDS` of `tools/world_sprites.py`, list them in `prototype/sprites/sprites.json`, and add the world's name to `DUSTY` in `catalog/notes.js`.
5. A moon of a gas giant says `around: 'zeus'` (or `'poseidon'`: see `GIANT` in `worlds.js`) and its own `period` (below zero: it goes round backwards). `needs.landedOn` may be a list: any one of them opens the way. Small moons can share `layMoon` in `ground.js`.
6. If it is a planet in `sky.js` today, take its old picture, `BODY` entry and lock key out there.
7. Run the check. A new world draws its own random numbers, so your world and the Moon must come out unchanged. (If the map got more rows, every fingerprint of the whole map changes: compare the old rows alone.) Then give it a journey in `tools/check/tour.js`, with `farTrip()` or as one of the `sisters` of a trip there is, and record.

Ground that nobody can stand on (Vulcan's lava) needs only the sheet's `lava`: it counts as no one's land, can't be built on or crossed, and a rocket that comes down on it is lost. Keep a world's solid ground in one piece, as `makeVulcanGround` does, or a colony can be cut off. A world with no `ice` in its `ores` makes no rocket fuel: `makesFuel(w)` is what the messages, pads and shuttles ask. Ground that glows hands back `light` from its maker.

In code, ask the world, not "is it the Moon?": `worldOf(tile).power.sun`, never `onMoon`. A loop that looks for owned land goes over `LIVED`, which leaves out worlds nobody has reached.

## Rules that are easy to break

1. **Bump the version.** Before a change to any file of the game goes live, run `node tools/bump.js`, or players keep the old file. It raises the one number that all the files carry (`?v=N` in `prototype/index.html`); never raise one by hand. `node tools/check.js` says when it's due. Players on different versions can't share a world. Files in `home/` have the same in the root `index.html`. PNGs don't need it.
2. **Keep every screen in step.** In multiplayer each screen runs the whole simulation itself. Anything that changes the world goes through `act({ t: ... })` into `applyCommand`, and must come out the same on every screen: use `simRand`, not `Math.random`; game time, not the clock; and a fixed order when looping. Drawing and interface code must never change the world.
3. **Removing or renaming something?** Search all of `prototype/*.js`: every file uses names of the others, `mp.js` too, and a test in the arena won't show that multiplayer broke.
4. **Sprite scripts overwrite PNGs.** With `pixel_sprites.py`, name the ones you want (`python tools/pixel_sprites.py rig silo`). The other scripts redraw all of theirs, so check `git diff --stat` after.
5. **Update the catalog.** After changing an item, a picture or a setting, run `node catalog/build.js` and commit what it writes. If it says something is missing, fix the item's entry in `prototype/items.js`, or `catalog/notes.js` for scenery, effects and icons. Never edit `CATALOG.md` or `data.js` by hand.

## Check your work

For a small fix, run `node tools/check.js --quick` (about 30 seconds: the short parts only). Run the full `node tools/check.js` (about two minutes, offline) for bigger changes: new rules, AI players, multiplayer, saves, other worlds. It plays the real game and says whether a change broke it, put screens out of step, lost something from saves or changed how the game plays. After an intended rules change, run it with `--record` and commit the new baseline. It can't see how things look: [tools/check/README.md](tools/check/README.md).

Serve the repo root with `python -m http.server 8000` and open `http://localhost:8000/prototype/`. Opened as a plain file, the pictures don't load.

- `?seed=7` picks the map, `?cheat` gives unlimited goods and unlocks every building, `?arena` runs AI players only.
- In the console, `__game.tick(dt)` steps the world and `__game.stopSaving()` protects the save.
- `?perf` shows a speed meter (`?perf=0` turns it off). `?perf=test` times the view of the whole planet, the phone's graphics included, and says what each part costs.
- **Always check a phone-sized screen too.** Many games are played on phones.
- For anything that touches the world, join one room from two tabs and see that they stay in step.
- Game rooms are public, even from localhost. Use a lowercase test name, close the tabs when done, and never join someone's world without asking.
- `node catalog/build.js --check` says whether the catalog still matches the game.

## Working with the owner

The owner isn't a programmer: explain in plain words, and describe what changes in the game rather than in the code. Agreed changes go to `main` and are tested on the live site. Anything else goes on a branch first. For a big visual choice, a small demo page with the options side by side works well.

Already decided, don't undo:

- The controls for adding AI players stay out of the Build menu.
- The warship's laser stops at a 5% helium-3 reserve.
- Don't lower the drawing sharpness on phones to gain speed.
