# The check: did a change break the game?

    node tools/check.js

Needs only Node (made with version 26); nothing to install. It takes about a minute and answers **ALL GOOD** or **NOT OK**, with what is wrong. It plays the real files in `prototype/`, in the order `prototype/index.html` lists them, so it keeps working when `game.js` is split up. Nothing goes online: no room is opened and no world is joined.

## What it does

| Part | What it proves |
|---|---|
| `long`, `longAgain` | 24 AI players for 10 minutes of game time, twice: once drawn on a computer, once in a hidden tab on a phone. No errors, no impossible numbers, and both come out the same |
| `together`, `again` | The normal new world with 100 AI players. A friend on a phone joins partway from a copy of the world, through the game's own multiplayer code, and stays in step |
| `tour` | Two players give every order there is: each building, upgrade, demolish, weapon, truck, boat, bridge, rocket, the Moon, the warship, truce and war. Each order is judged by what it did and what it cost. Its world is saved, loaded and played on. Then every card, menu and view is opened |
| `saves` | The kept saves in `saves/`, made by older versions (one, v300, from when worlds had AI nations), still load and play on |
| `names` | No script uses a name that nothing defines (a rename that missed `mp.js`), and when each building unlocks |
| `arena` | The AI test world (`?arena`) runs |
| `catalog` | `node catalog/build.js --check` |

`node tools/check.js tour saves` runs only those parts.

## When it says NOT OK

- **BROKEN**: an error, players' screens drifting apart, or a save that doesn't load. Always a real problem.
- **OLD SAVES NO LONGER LOAD**: a mistake, unless it was decided that existing games need not survive the change. Then run `node tools/check.js --replace-saves`, which drops the old ones and keeps a save from today's game.
- **THE GAME PLAYS DIFFERENTLY**: nothing crashed, but the world isn't the one in `baseline.json`.
  - The change was only meant to move or tidy code: it broke something. Find it.
  - The change was meant to alter the rules or numbers: check that the differences are the ones you meant, run `node tools/check.js --record`, and commit `baseline.json` with the change.

  Only the first difference of each part is shown. Everything after it follows from it.

If a rules change makes the tour say it found no place for something, pick another seed at the top of `tour()` in `tour.js`.

After a change to how saves are written, `node tools/check.js --add-save` keeps one made by the new version as well. After either, run `--record`.

The check sets its own number of AI players, so changing the game's default doesn't touch it.

## What it can't see

- How anything looks. Pictures are never really drawn: `browser.js` is a pretend browser that accepts drawing and complains only about broken numbers. Look at the game yourself, on a phone-sized screen too.
- Real browsers' differences, speed, sound, and the real connection between players.
- Most buttons and gestures. Orders go in where a button's click would send them.
- A few shortcuts in `tour.js`, done alike on both screens: goods and fuel are filled up, rockets are placed over the Moon rather than flown there, and shots into space are set on course for what they hit.

## The files

`browser.js` the pretend browser, `world.js` one copy of the game and the pretend network, `parts.js` the parts and the fingerprint, `tour.js` and `screens.js` the tour, `names.js` the search for missing names. To run the check on another copy of the repo, set `CHECK_ROOT` to its folder.
