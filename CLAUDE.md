# Map Conquest

A browser strategy game: grow cities, build an economy and weapons, conquer the map, and reach the Moon.
Plain HTML, CSS and JavaScript, no build step and no dependencies to install. GitHub Pages serves `main`, so **a push to `main` is live in about a minute**.

- Home page: https://yclen.github.io/map-conquest/
- Game: https://yclen.github.io/map-conquest/prototype/

## Find what to edit

**Start with [catalog/CATALOG.md](catalog/CATALOG.md).** It lists every item in the game with its pictures, the functions that draw it, the functions that hold its rules, and its settings. `catalog/index.html` is the same thing with pictures, for people.

| Path | What it is |
|---|---|
| `prototype/items.js` | **Every building, vehicle and weapon, one entry each**: name, text, price, where it can go, pictures, size. The top of the file explains the fields |
| `prototype/game.js` | Almost everything else: rules, drawing, interface. Very large: search for a name, don't read it whole |
| `prototype/mp.js` | Multiplayer |
| `prototype/aiplayer.js` | The computer players |
| `prototype/arena.js` | AI-only test world (`?arena`) |
| `prototype/bot.js`, `warbot.js` | Playtest bots, not part of normal play |
| `prototype/style.css`, `index.html` | The game's page |
| `prototype/sprites/` | Pictures. Its README explains how to add one |
| `index.html`, `home/` | The home page |
| `tools/` | Python scripts that draw the pictures |
| `catalog/` | The catalog and its builder |
| `game-idea.md` | The design document |

Not the live game: `next/` (a generated copy, never edit it), `conquest/` (a separate side game), `galaxy-demo/`, `biome-lab/`, `biome-builder/` (demos).

In `game.js`, the other numbers are in the `CFG` block at the top and the drawn shapes are in `SHAPES`. Sections have `// =====` or `// -----` headings.

## Add an item

1. In `prototype/items.js`, copy the entry most like the new one and change it. Anything that differs by world is written by world, `cost: { base: {...}, moon: {...} }`; a world that isn't mentioned uses the one it copies. Give it the next free `code`, and never change the code of an item that exists: saved games use it.
2. Draw its picture (`prototype/sprites/README.md`) and name it under `pictures`, or name one that exists.
3. If it does something no other item does, write that in `game.js` and name the functions under `find`. A collector (`on`), a store (`store`) or an upgrade (`from`) needs no code. A new kind of power plant, weapon or vehicle does.
4. Raise `?v=` for `items.js` in `prototype/index.html`, run `node catalog/build.js` (it says what the entry lacks), then `node tools/check.js`. Add a building to the two lists in `tools/check/tour.js` that the test builds (home and Moon). The check then reports the new item as a difference: if that is all it reports, run it with `--record`.

The computer players don't build a new item until `aiplayer.js` is told when to.

## Rules that are easy to break

1. **Bump the version.** When you change `items.js`, `game.js`, `mp.js`, `aiplayer.js` or `style.css`, raise its `?v=N` in `prototype/index.html`, or players keep the old file. Players on different versions can't share a world. Files in `home/` have the same in the root `index.html`. PNGs don't need it.
2. **Keep every screen in step.** In multiplayer each screen runs the whole simulation itself. Anything that changes the world goes through `act({ t: ... })` into `applyCommand`, and must come out the same on every screen: use `simRand`, not `Math.random`; game time, not the clock; and a fixed order when looping. Drawing and interface code must never change the world.
3. **Removing or renaming something?** Search all of `prototype/*.js`, not only `game.js`. `mp.js` uses its globals, and a test in the arena won't show that multiplayer broke.
4. **Sprite scripts overwrite PNGs.** With `pixel_sprites.py`, name the ones you want (`python tools/pixel_sprites.py rig silo`). The other scripts redraw all of theirs, so check `git diff --stat` after.
5. **Update the catalog.** After changing an item, a picture or a setting, run `node catalog/build.js` and commit what it writes. If it says something is missing, fix the item's entry in `prototype/items.js`, or `catalog/notes.js` for scenery, effects and icons. Never edit `CATALOG.md` or `data.js` by hand.

## Check your work

Run `node tools/check.js` first (about a minute, offline). It plays the real game and says whether a change broke it, put screens out of step, lost something from saves or changed how the game plays. After an intended rules change, run it with `--record` and commit the new baseline. It can't see how things look: [tools/check/README.md](tools/check/README.md).

Serve the repo root with `python -m http.server 8000` and open `http://localhost:8000/prototype/`. Opened as a plain file, the pictures don't load.

- `?seed=7` picks the map, `?cheat` gives unlimited goods and unlocks every building, `?arena` runs AI players only.
- In the console, `__game.tick(dt)` steps the world and `__game.stopSaving()` protects the save.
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
