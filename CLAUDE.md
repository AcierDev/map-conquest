# Map Conquest

A browser strategy game: grow cities, build an economy and weapons, conquer the map, reach the Moon and far worlds. Multiplayer.
Plain HTML/CSS/JS, no build, nothing to install. GitHub Pages serves `main`: **a push to `main` is live in about a minute.**

## Find what to edit

Start with [catalog/CATALOG.md](catalog/CATALOG.md): every item, the functions that draw it and hold its rules, and their files. The game is in `prototype/`; the files are long, so search for a name, don't read them whole.

| File | What |
|---|---|
| `items.js` | Every building, vehicle and weapon: name, text, price, pictures |
| `config.js` | `CFG`: every other number of the rules; `LOD`: what everything on the map looks like at each zoom (use it for anything drawn, never a zoom of its own) |
| `world-sheets.js` / `world-settings.js` | Each world's settings / a new game's settings (owner's gear on the home page) |
| `economy.js` | Cities, people, goods, building |
| `countries.js` | Land, borders, pushes, wars |
| `weapons.js` | Mortars, missiles, nukes, air defense, turrets |
| `walls.js` | Walls: rules, drawing, placing |
| `transport.js` | Roads, rail, boats, pipes, shuttles |
| `travel.js` | Pick a destination: the Transport menu, the flag, how trucks, boats and rockets find their way |
| `flight.js`, `cruise.js`, `warship.js` | Rockets in flight, times between worlds, the warship |
| `aiplayer.js` | Computer players |
| `drawing.js`, `pictures.js` | Drawing the map and things |
| `interface.js`, `input.js` | Cards, menus, messages; mouse, keys, touch |
| `game.js` | Main loop, `applyCommand()`, saving |
| `mp.js` | Multiplayer |

The home page is `index.html` and `home/`. Ignore `next/`, `conquest/` and the demo folders.

## Rules

1. **Bump the version on every change:** `node tools/bump.js`. Otherwise players keep the old files.
2. **Multiplayer stays in step:** anything that changes the world goes through `act()` into `applyCommand`. Use `simRand` and game time, never `Math.random` or the clock.
3. **All files share one global scope**, loaded in the order of `prototype/index.html`. Before renaming or removing a name, search every `prototype/*.js` file (`mp.js` included).
4. **After changing an item or setting**, run `node catalog/build.js` and commit what it writes.
5. **Don't test unless the owner asks.** For an agreed change: edit, bump, commit, push to `main`. The owner tests on the live site. (`node tools/check.js` exists if asked.)
6. **Notes and memory are only for the owner's decisions and reasons.** Never save version numbers, what's live or what's fixed: check the code and `git log` instead.

## The owner

Isn't a programmer: explain what changes in the game, in plain words. Already decided, don't undo: AI controls stay out of the Build menu; the warship's laser stops at a 5% helium-3 reserve; don't lower drawing sharpness on phones.
