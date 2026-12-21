# The check: did a change break the game?

    node tools/check.js

Needs only Node (made with version 26); nothing to install. It takes about a minute and a half and answers **ALL GOOD** or **NOT OK**, with what is wrong. It plays the real files in `prototype/`, in the order `prototype/index.html` lists them. Nothing goes online: no room is opened and no world is joined.

## What it does

| Part | What it proves |
|---|---|
| `long`, `longAgain` | 24 AI players for 10 minutes of game time, twice: once drawn on a computer, once in a hidden tab on a phone. No errors, no impossible numbers, and both come out the same |
| `together`, `again` | The normal new world with 100 AI players. A friend on a phone joins partway from a copy of the world, through the game's own multiplayer code, and stays in step |
| `settings` | A new world with the owner's settings (5 Expert AI players that build gun turrets): they start as asked, a friend who joins gets the settings, it stays in step, the AI players build turrets, and the settings are saved |
| `tour` | Two players give every order there is: each building, upgrade, demolish, weapon, truck, boat, bridge, rocket, the Moon, the warship, truce and war. Each order is judged by what it did and what it cost. Its world is saved, loaded and played on. Then every card, menu and view is opened |
| `aries` | Two players cruise to Aries, land, settle, build everything that goes there, grow its city to the top, send shuttles both ways and fly home. Saved and loaded halfway there and at the end |
| `vulcan` | The same journey to Vulcan, and what is new there: no one can land, push or build on lava, a rocket that comes down on it is lost, no rocket fuel is made there, its shuttles run on fuel from the other end, and a rocket that kept enough can leave |
| `zeus` | The same journey to Athena, then a short hop to each of its sisters, Hermes and Hephaestus: everything that may be built there, a city to its last level, and a shuttle from Athena that brings back what they mine. Saved and loaded with colonies on all three |
| `poseidon` | The same journey to Triton, the longest there is, then a hop to Amphitrite, with shuttles both ways between the two |
| `saves` | The kept saves in `saves/`, made by older versions, still load and play on (the map had fewer rows in `save-v375.json`; `save-v380.json` has colonies on the Moon, Aries and Vulcan, `save-v381.json` on the three moons of Zeus as well). Those in `saves/refused/` are too old to open: the game must say so, offer a copy and a new map, and never erase them, and the home page must not offer them |
| `newWorlds` | The ground of three more new worlds, a bomb's crater on each world and a boiled sea (and that they survive saving), and the planets' surfaces and orbits |
| `trouble` | What must not stop a shared world: orders no screen would send, an order or a step that breaks, and players who leave, come back, are conquered or wiped out while their rockets fly, or lose a pad with a shuttle on its way |
| `names` | No script uses a name that nothing defines (a rename that missed `mp.js`), none is given to two things, and when each building unlocks |
| `arena` | The AI test world (`?arena`) runs |
| `catalog` | `node catalog/build.js --check` |
| `version` | Every file of the game has the same version number. Says when it is due to be raised (`node tools/bump.js`) |

`node tools/check.js tour saves` runs only those parts.

What is compared, between screens, with the baseline, or both:

- **The ground**, your world's and the Moon's apart: terrain, heights, coasts, every deposit (kind, tiles, order), and what blasts have burned or boiled. It is taken when a world is made and at every stop after that, compared between host and guest, and must be the same after saving and loading. Counts are given in words, such as `Moon helium-3 deposits: was 7, now 14`.
- **Everything the game sends to a joining player** (the whole shared world), field by field between screens. At the end of the long runs, and three times in the tour, every field is held against the baseline too. A field that is new is only mentioned, because adding one changes nothing for players.

## When it says NOT OK

- **BROKEN**: an error, players' screens drifting apart, or a save that doesn't load. Always a real problem.
- **OLD SAVES NO LONGER LOAD**: a mistake, unless it was decided that existing games need not survive the change. Then run `node tools/check.js --replace-saves`, which drops the old ones and keeps a save from today's game.
- **THE GAME PLAYS DIFFERENTLY**: nothing crashed, but the world isn't the one in `baseline.json`.
  - The change was only meant to move or tidy code: it broke something. Find it.
  - The change was meant to alter the rules or numbers: check that the differences are the ones you meant, run `node tools/check.js --record`, and commit `baseline.json` with the change.

  Only the first difference of each part is shown. Everything after it follows from it.

If a rules change makes the tour say it found no place for something, pick another seed at the top of `tour()` in `tour.js`.

After a change to how saves are written, `node tools/check.js --add-save` keeps one made by the new version as well. After either, run `--record`.

When `SAVE_V` is raised so that older worlds no longer open, raise it in `home/home.js` too, and keep one of the saves that became too old in `saves/refused/`.

When a world is added, teach `ground()` in `parts.js` about it (one more line at its end, and one in `PLACE`), so that its ground and ores are watched like the others'.

The check sets its own number of AI players, so changing the game's default doesn't touch it.

## What it can't see

- How anything looks. Pictures are never really drawn: `browser.js` is a pretend browser that accepts drawing and complains only about broken numbers. Look at the game yourself, on a phone-sized screen too.
- A file that fails to load. The loading screen then says so and nothing starts (the script in `prototype/index.html`).
- Real browsers' differences, speed, sound, and the real connection between players.
- Things the game works out again from the world (the laid roads and pipes, what each building reaches, the AI players' shortlists) are only seen through what they cause.
- What belongs to one screen alone: the build bar, what is selected, what that player has unlocked, the save's date. Nothing compares these.
- Settings that no part uses (a number for something that never happens in these runs). The catalog part notices those it lists.
- Most buttons and gestures. Orders go in where a button's click would send them.
- A few shortcuts in `tour.js`, done alike on both screens: goods and fuel are filled up, rockets are placed over the Moon rather than flown there (and out in space for the cruise to Aries, which is then flown for real), and shots into space are set on course for what they hit.

## The files

`browser.js` the pretend browser, `world.js` one copy of the game and the pretend network, `parts.js` the parts and the fingerprint, `tour.js` and `screens.js` the tour, `trouble.js` the part of that name, `names.js` the search for missing names. To run the check on another copy of the repo, set `CHECK_ROOT` to its folder.
