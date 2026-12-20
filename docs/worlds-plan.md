# From "the Moon" to the whole solar system: the plan

Written 20 December 2026 against `main` at `a826c4f`. This file changes no game code.

**Done since:** steps 1 to 14 (part 9): all nine worlds can be settled. A world is now a sheet in `prototype/world-sheets.js`; `CLAUDE.md` says how to add one. Next are the phone tests, and to look: does anybody use Zeus, and Poseidon?

**Decided by the owner**

- Worlds are built one at a time, Aries first. They keep their names: **Aries**, not Mars.
- **No new resources for now.** Worlds differ by which of today's ores they have: stone, iron, uranium, ice.
- **Helium-3 is on every world except home,** as common as on the Moon. The Moon itself goes from 7 deposits to 14.
- The far world is left out for now.
- Existing games may stop working. An old save must be turned away cleanly.

**My assumption, not yet confirmed:** rockets fly themselves to far worlds, and you land by hand.

Numbers marked *proposal* are invented here and should be tuned by playing.

## Summary

- **One settings sheet per world.** The Moon was built as a long list of exceptions. Instead, each world gets a sheet: size, ground, ores, prices, gravity, sunlight, pictures. A new world is then mostly a new sheet.
- **Nine worlds to live on:** home, the Moon, Aries, Vulcan, three moons of Zeus and two moons of Poseidon. Zeus and Poseidon stay as scenery.
- **Every world is playable with today's ores.** Where one is missing, a single shuttle load covers a lot of building.
- **The weak spot is the reason to go.** Helium-3 helps Aries and Vulcan most: both have far more of it than the Moon, though with 14 deposits there it runs short less often. The Zeus moons still have a case. **Poseidon's moons don't yet**, and I would stop before them.
- **Forgetting old games makes this simpler.** Land for new worlds can exist from the start, so nothing has to grow in the middle of a game.
- **Map memory** would go from about 126 MB to 163 MB with Aries and Vulcan, and 188 MB with everything. Phones are the biggest unknown.
- **The blast bug is fixed** on its own branch, `claude/fix-moon-blast`, waiting to be merged.

---

## 1. The worlds and their ores

### What each world is for

Sizes are today's, except Aries (decided) and Vulcan (*proposal*).

| World | Radius (tiles of ground) | Sunlight | Has | Lacks | What makes it different |
|---|---|---|---|---|---|
| **Home** | 498 (412,000, plus sea) | Full | Wood, stone, iron, a little uranium, ice | Helium-3 | The only trees and sea; people to spare |
| **The Moon** | 130 (53,000) | Full | Helium-3, much uranium, iron, stone, ice | Wood | The fuel station next door |
| **Aries** | 249 (195,000) | 44% | Much iron, stone, ice, scattered uranium, helium-3 | | Lots of empty land, out of range of home's weapons |
| **Vulcan** | 243 (149,000, plus lava) | 4.9 times | Much iron and stone, some uranium, helium-3 | Ice | Nearly free power, so cheap big cities |
| **Hephaestus** (Zeus) | 140 (62,000) | 10% | Uranium, stone, helium-3 | Iron, ice | The uranium mine for its sister moons |
| **Athena** (Zeus) | 120 (45,000) | 10% | Very much ice, a little iron and stone, helium-3 | Uranium | The rocket filling station |
| **Hermes** (Zeus) | 190 (113,000) | 10% | Iron, stone, helium-3 | Uranium, ice | The building yard, with room for cities |
| **Amphitrite** (Poseidon) | 90 (25,000) | 4% | Very much ice, a little iron and stone, helium-3 | Uranium | Tiny |
| **Triton** (Poseidon) | 120 (45,000) | 4% | Very much ice, iron, some stone, helium-3 | Uranium | Remote |

No world except home has wood.

**What this leaves the Moon.** It stays the first and nearest source of helium-3: 75 seconds away, reached by hand, and the only one until you go further. Landing there still unlocks fusion, and star docks stay there. Later worlds no longer depend on it, and that is enough.

### The ore table

Zeus's moons are the average of five maps. Home and the Moon are **counted in the game** (map 7), except the Moon's new helium-3 amount, which is being changed in the game separately. Everything else is a *proposal*. Each cell is the number of ore tiles, then their share of the world's ground.

| World | Iron | Stone | Uranium | Ice | Helium-3 (deposits · tiles) |
|---|---|---|---|---|---|
| **Home** (counted) | 3,320 · 0.8% | 2,846 · 0.7% | 71 · 0.02% | The polar ice itself | 0 |
| **Moon** (counted) | 528 · 1.0% | 416 · 0.8% | 539 · 1.0% | 3,814 · 7.2% | 14 · about 96 (7 · 48 counted today) |
| **Aries** | 2,600 · 1.3% | 1,560 · 0.8% | 300 · 0.15% | 7,800 · 4% | 51 · 350 |
| **Vulcan** | 2,470 · 1.7% | 2,230 · 1.5% | 740 · 0.5% | 0 | 39 · 270 |
| **Hephaestus** (counted) | 0 | 723 · 1.2% | 627 · 1.0% | 0 | 16 · 102 |
| **Athena** (counted) | 260 · 0.6% | 266 · 0.6% | 0 | 7,148 · 16% | 12 · 78 |
| **Hermes** (counted) | 1,378 · 1.2% | 1,084 · 1.0% | 0 | 0 | 30 · 197 |
| **Amphitrite** | 120 · 0.5% | 170 · 0.7% | 0 | 5,100 · 20% | 7 · 50 |
| **Triton** | 360 · 0.8% | 270 · 0.6% | 0 | 6,800 · 15% | 12 · 80 |

**Helium-3 follows the Moon's new rate:** one deposit for about every 3,800 tiles of ground (Vulcan's lava not counted), each about 7 tiles, rounded to whole deposits.

Home's uranium is very scarce: 11 deposits on the whole map. That matters later.

### Where the ores lie

Ground shares were measured with the game's own painters (map 7, today's sizes). Amounts are *proposals*, chosen to fit the table above.

| World | Ground (share of the world) | Iron | Stone | Uranium | Ice |
|---|---|---|---|---|---|
| **Moon** (today) | Basalt plains 45% | | A quarter of tries | 1 per 1,000 tiles | |
| | Highlands 55% | 1 per 1,200 | 1 per 1,500 | | |
| | Near the poles | | | | Thicker towards the pole |
| **Aries** | Rust plains 44% | Most | | A few | |
| | Dark basalt 23% | | Most | Most | |
| | Cratered highlands 20% | Some | Some | | |
| | Polar ice 8% | | | | About half of it |
| | Volcano 3%, canyon 3% | Some | Some | A few | |
| **Vulcan** | Lava sea 20% | Nothing can be built here | | | |
| | Obsidian plains 21%, ash wastes 20% | A little | Most | | |
| | Metal ridges 18% | Most | Some | Some | |
| | Sulfur flats 10% | | | Most | |
| | Volcano 12% | Some | Some | | |
| **Hephaestus** | Sulfur plains 83% | | All | A third, scattered | |
| | Red sulfur round the vents 14%, vents 3% | | | Two thirds | |
| **Athena** | Ice sheet 88 to 90% | | | | Wide patches |
| | Cracked ridges 10 to 12% | All | All | | |
| **Hermes** | Dark crust 83% | Most | Some | | |
| | Bright craters 17% | Some | Most | | |
| **Amphitrite** | Ice plates 91% | | | | Wide patches |
| | Frozen cracks 9% | All | All | | |
| **Triton** | Nitrogen ice 72%, polar cap 24% | Some | Some | | Most at the cap |
| | Geyser streaks 4% | Most | Most | | |

Vulcan's "Heavy-metal ridges" should become **Metal ridges**, since there is no heavy metal to find.

Per world, the settings (`per`) would be: Aries iron 900, stone 1,500, uranium 6,500. Vulcan iron 900, stone 1,000, uranium 2,500. Hephaestus stone 1,000, uranium 1,000. Athena iron and stone 2,000. Hermes iron 1,000, stone 1,300. Amphitrite iron 2,500, stone 1,800. Triton iron 1,500, stone 2,000. (*Built: Vulcan needed iron 720, stone 800, uranium 2,000 to come out at the shares above. On map 7 that is 2,334 iron, 2,083 stone, 729 uranium and 250 helium-3 tiles on 146,720 of solid ground.* Zeus's moons needed Athena iron 1,550 and stone 1,450, Hermes iron 950 and stone 1,220, Hephaestus uranium 1,150 and stone 960. Poseidon's needed Triton iron 1,350 and stone 1,830, Amphitrite iron 1,800 and stone 1,300.) Deposit sizes are as on the Moon. Helium-3 is scattered over any ground. On the Moon and Aries it avoids the poles. On the icy moons it may lie on the ice too, or there would be no room for it.

**Helium-3 deposits must sit closer together than now.** On the Moon the first 4 are kept 91 tiles apart and the others 52 (`apart` 0.7 and `apart2` 0.4, as shares of its radius). In 2,000 random layouts worked out outside the game, 52 tiles left room for all 14 only 7% of the time, and sometimes for just 8. At **39 tiles** (`apart2` 0.3) all 14 fitted every time. Use 39 tiles on every world, not a share of its radius, or big worlds would spread them too far and small ones too little. The same test found room for every amount above, except on Vulcan, which I didn't test because of its lava. *Built since: all 39 fitted on each of 44 maps.*

## 2. Is each world playable?

**Ore amounts are not the problem.** A mining rig makes 0.3 iron a second from each tile it reaches. One ordinary deposit of 12 tiles gives 3.6 a second: enough for a new town every half minute. Even tiny Amphitrite has enough.

**What can stop a colony is a missing ore.** The game already has the answers, built for the Moon:

- A landing rocket brings a share of your stock, and the colony gets a free launch pad.
- When you try to build something you can't afford, the colony orders what's missing and the shuttle brings it (`askFor`).
- A shuttle carries 2,500 goods. That much iron makes 25 towns or 50 rigs, or one nuclear plant (2,000) with some to spare.
- Off-world pads must keep the Moon's bigger store (2,500 iron, 500 stone, 150 uranium), or a nuclear plant could never be paid for.

| World | Must be shipped in | Fun or a chore? |
|---|---|---|
| **Aries** | Nothing | Fun. It stands on its own, with slow help from home |
| **Vulcan** | Rocket fuel: none can be made there | Fine. The pad you left from fuels the shuttle both ways |
| **Hephaestus** | **All iron**, and fuel | Fine if it stays a small mine. A chore as a place for big cities: a Megalopolis takes 2,500 iron, a whole shuttle load |
| **Athena** | **Uranium, to get started** | Good. Small deliveries, then you can run on your own helium-3 |
| **Hermes** | **Uranium, to get started,** and fuel | Good, for the same reason |
| **Amphitrite, Triton** | **Uranium, to get started,** from far away | Workable: one long delivery instead of many. But there is little to do once you are set up |

**Uranium trips are few, which is what makes this work.** A nuclear plant burns only what its colony uses. A base using 200 MW burns about 15 uranium an hour. A helium-3 extractor uses a whole plant's power: about 180 an hour.

**Then helium-3 takes over.** An extractor needs about 16 minutes to collect the 100 helium-3 that lights a fusion plant, and burns about 50 uranium doing it. After that, one deposit gives far more helium-3 than the colony burns. So a dark moon needs about 150 uranium once, and 2,000 iron for each of the two plants. It makes its own power for good.

**On Vulcan, sunlight alone can do it:** about 330 panels run an extractor, against 1,600 at home.

**Without uranium, the dark moons barely work.** At Zeus a solar panel makes 0.15 MW, so one rig needs 27 panels, and an ice drill (100 MW) would need 667. So the first shuttle to a dark moon should carry a nuclear plant: 2,000 iron and 100 uranium. The game should say so before you leave.

**The Zeus moons fit together.** Hephaestus has the uranium to start the others, Athena the rocket fuel, Hermes the iron. Helium-3 makes them depend on each other less once they run on fusion, but iron and rocket fuel still have to travel. This needs one new feature: choosing which pad a shuttle goes to (part 4).

**Tried once built.** A colony on Hermes was given nothing but what its rocket carried, and home was kept well stocked. Its orders brought a nuclear plant after 5 minutes, an extractor after 15 and a fusion plant after 25. So a dark moon starts well from home alone, and the three moons *can* feed each other but don't have to:

- **Athena** earns its place: the only fuel out there. Its shuttles reach the sisters in 75 seconds, not the 5 minutes from home, and bring their goods back.
- **Hermes** does too, if you want land and helium-3: more than twice the Moon's ground, and twice its helium-3.
- **Hephaestus is the weak one.** Once a colony runs on fusion it hardly needs uranium, and the Moon has nearly as much (538 tiles against 627) much nearer. It matters to whoever has lost the Moon, or builds many nuclear bombs. Something only it has would change that.

**Triton and Amphitrite** were tried the same way: a nuclear plant after 7 minutes, an extractor after 21, a fusion plant after 35. They start themselves, only slower, and then there is little left to do. Should the home pad be lost before the fusion plant is paid for, the colony is stuck until another of your pads supplies it.

## 3. Why go, and how you unlock it

### The honest answer

The Moon already has plenty of uranium next door, and goods are the same everywhere. What is scarce is helium-3: the Moon has 14 deposits for everyone. One or two run a colony, so a player alone may never need more. In a shared world, where others may hold them, more of it is a real reason to go further. The rest:

| World | Reason to go without new goods | Strong enough? |
|---|---|---|
| **Aries** | Land: nearly half as much as home, all empty. Safe from home's missiles and nuclear bombs. Nearly four times the Moon's helium-3 | **Yes**, most of all in a crowded shared world |
| **Vulcan** | Sunlight. Filling a Megalopolis takes 106 solar panels there and 518 at home, with no fuel at all. Nearly three times the Moon's helium-3 | **Yes**, for growing people |
| **Zeus's moons** | The puzzle: three small bases that feed each other | **Maybe.** Some players will love it. Build one and watch |
| **Poseidon's moons** | To have been there. Their helium-3 is also found much closer | **No.** Wait until there is something new to find. *(Built all the same, because the owner asked for every world. This is still true)* |

**One addition I recommend: every big world gets its own top city.** Today only the Moon has one, the Moonopolis (40,000 people). An **Ariopolis** and a **Vulcanopolis** (*working names*) would use the same rule: 20,000 people in your empire, and a fusion plant in that colony. It needs no new goods, gives a clear goal, and puts the world's own helium-3 to use. Small moons don't get one.

Nice but not needed: a line in the player list saying who holds the most land on each world.

### Unlocking without new goods

The game already unlocks things in two ways: by people, and by landing on the Moon. Use both. Each landing opens the next world (*proposals*):

| To go to | You must have |
|---|---|
| The Moon | A launch pad and a rocket, as today |
| **Aries** | Landed on the Moon |
| **Vulcan** | Landed on Aries, and 5,000 people (the Star dock's number) |
| **Zeus's moons** | Landed on Vulcan, and 10,000 people |
| **Poseidon's moons** | Landed on a moon of Zeus, and 20,000 people (the Moonopolis's number) |

A trip costs what a rocket costs today: 100 iron and a full tank.

### Order

Aries, Vulcan, one moon of Zeus, its two sisters. **Then stop and look.** Poseidon only if people use Zeus. *(The owner chose to have them all, so Triton and Amphitrite followed at once.)*

**Zeus and Poseidon themselves: leave them as scenery.** They have no ground to settle.

**A later idea from the owner, not planned here:** a helium-3 extractor ship that collects it from the gas giants themselves, faster than any extractor on the ground.

## 4. Travel and supply

**By hand for home and the Moon, as now.** Everywhere else is too far: a rocket counts as lost 19,920 tiles from home, and Aries never comes closer than about 26,900.

**Everywhere else (*my assumption*):**

1. Launch by hand.
2. In space, pick a world from a list. Locked ones say what you need.
3. The rocket flies itself while you go back to your game.
4. It waits in orbit until you take over and land by hand.

| Trip (*proposals*) | Rocket | Supply shuttle, one way |
|---|---|---|
| Home to the Moon | By hand | 75 s (today) |
| Home to Aries or Vulcan | 90 s | 3 min |
| Home to the moons of Zeus | 2½ min | 5 min |
| Home to the moons of Poseidon | 3½ min | 7 min |
| Between moons of one planet | 30 s | 75 s |

**Shuttles.** Today a colony's pad is tied to the pad its rocket came from. For Zeus, let a pad be pointed at any of your pads. Fuel comes only from the starting pad, so Athena, with the ice, runs the routes to its sisters.

**A colony stays on one world,** with its own goods. Keep that rule: it makes everything else simpler.

**War.** Colonies fight only on their own world at first. Home can still hit the Moon.

**AI players stay at home** at first. They cost far more computer time than land does (part 6).

## 5. Where the worlds are stored

The game keeps one long numbered list of tiles, 1,000 to a row. Each world is a square in it.

```
rows 0–999          Home
rows 1000–1269      Athena │ the Moon │ Triton        (these rows exist today)
strip A 1270–1777   Aries │ Vulcan                    added with Aries
strip B 1778–2171   Hermes │ Hephaestus │ Amphitrite  added with Hermes
```

| World | Number | Radius | First column | First row | Square |
|---|---|---|---|---|---|
| Moon | 2 | 130 | 367 | 1004 | 266 |
| Aries | 3 | 249 | 0 | 1274 | 504 |
| Vulcan | 4 | 243 | 508 | 1274 | 492 |
| Hephaestus | 5 | 140 | 390 | 1782 | 286 |
| Athena | 6 | 120 | 117 | 1004 | 246 |
| Hermes | 7 | 190 | 0 | 1782 | 386 |
| Amphitrite | 8 | 90 | 680 | 1782 | 186 |
| Triton | 9 | 120 | 637 | 1004 | 246 |

A script checked that nothing overlaps or sticks out. Athena and Triton fit beside the Moon for free.

**Vulcan has to shrink for this,** from radius 349 to 243: about 30% narrower in the sky. Then it shares Aries's strip and costs no extra memory. At today's size it would need about 45 MB of its own.

### What gets simpler without old games

| Before | Now |
|---|---|
| Land added in the middle of a game, when the first rocket leaves, on every screen at once | **The list is full length from the start** |
| Newcomers' lists lengthened before they can join | Not needed |
| Old layouts of the Moon's ores kept (`mv`, `matchMoon`, versions 1 and 2) | Deleted |
| Saves from before the Moon filled in with empty land | Deleted |
| A collection of real old saves to test with | One test: an old save is refused |

Opening land on first landing would save phones about 37 MB until someone goes. Keep it in reserve for if the phone test fails.

**One list, or a separate one per world?** One. Separate lists would hold only 10% fewer tiles, and about 750 places that look up a tile would each have to know the world.

**Store only changed tiles?** Saves already do that. In memory, not now: it complicates all those look-ups for a gain we may not need.

### Saves

- **Raise `SAVE_V` from 4 to 5** when the new list arrives. I tested today's game with a save from an older version and with a damaged one. Both gave the "Couldn't load your world" screen, and neither save was erased.
- **Two small touches.** The message should say the world was made with an older version, since Retry can't help. And the home page (`savedSeed`) should check the version too, so it doesn't offer to continue a world that can't open.
- **Shared worlds** need nothing: players on different versions are already refused, and a host's old save stops at the same screen.
- **After that, worlds can last again.** Vulcan uses land that is already there. For strip B, add empty rows to the end of an older save, the small trick used for the Moon today. So keep three rules: never change the row length, never move a world that has shipped, never reuse a world's number.

## 6. Memory and speed

**Measured in Chrome after step 7,** strip A included (map 7, 100 AI players, 6 game minutes):

| | Before step 1 | After step 7 |
|---|---|---|
| Rows of tiles | 1,270 | 1,778 |
| Tile lists, with everything else of that kind | 104 MB (114 once rails were laid) | **77 MB** (the same with rails) |
| Map pictures | 15 MB | 12 MB |
| One step of the game | 1.9 ms | 1.9 ms |
| `recomputeNetwork`, the pause when countries join | 17.5 ms | 16.5 ms |

The scratch lists are now shared or shorter, and lists that only home needs are home's size. So strip A costs less than was saved. Strip B, once built, added 11.5 MB (82.6 to 94.1 MB), for players who never leave home too. Their steps cost the same as before. The figures below are the older estimate, from before that.

| What exists | Tile lists | Pictures | Total | Added |
|---|---|---|---|---|
| Home and Moon (today) | 100 MB | 25 MB | **126 MB** | |
| + strip A: Aries, later Vulcan | 132 | 30 | **163 MB** | 37 |
| + strip B: moons of Zeus and Poseidon | 157 | 30 | **188 MB** | 25 |

- Of today's 126 MB, 100 MB was measured. The rest is worked out from sizes, **not measured in a running game**.
- This is map memory only. Sounds, pictures of buildings and the browser itself come on top.
- It assumes that new worlds skip four lists only home needs (`elev`, `moist`, `detail`, `iceT`), and that only the world last looked at keeps its ground picture.
- **If phones need more,** about 36 bytes a tile are scratch paper for searches, and could be much shorter.

**Speed.** I ran a test world with 100 AI players for 24 game minutes. One step took 2.5 ms on this desktop, 20 times a second.

| Work | Share |
|---|---|
| AI players thinking | 32% |
| Recounting buildings (`recomputeBuildings`) | 18% |
| City populations (`syncCityPop`) | 12% |
| Going through every tile | About 4% |

- **Empty land is nearly free.** Cities and players cost, wherever they are.
- **Watch one hitch.** When countries join, `recomputeNetwork` goes over every tile and took 52 ms. More rows make that longer, even if nobody has left home. So it should skip worlds where nobody owns land.
- **Painting Aries** took about 125 ms here, once, at the start. Phones will be slower.

## 7. Aries in full

**What exists:** the red planet in the sky, with its painter (`paintAries`). At radius 249 it gave a good map of 194,824 tiles in all four maps I tried. It will look 6% smaller than today.

### The journey, as built

- **Choose.** Once a rocket is off its world, its panel lists the worlds it can go to. Aries stays locked until you have landed on the Moon.
- **Cruise.** 90 seconds, by itself, with no fuel used. It runs on game time, so it goes on while you do something else.
- **Orbit.** The rocket waits there for as long as you like. Click or tap the ground to choose where to land, or go on to another world, home included.
- **Landing.** It glides down to just above that spot, and the last stretch is flown by hand. An empty tank can't strand it: it glides in and lands.
- **Shuttles.** 3 minutes each way. A pad's card lets you choose which of your pads it supplies.

### The sheet

*The layout that was built is in `prototype/world-sheets.js`, and differs a little: `names` for `biomeNames`, `seed` for `seedAdd`, `around` for `parent`, `copies: 'moon'` once for every `like`, `on` lists how readily an ore starts on each ground, and prices and what can't be built are in `items.js`. Use this for the values.*

Home and the Moon get the same kind of sheet, filled with today's values. Anything left out uses the ordinary value.

```js
WORLDS.aries = {
  num: 3, name: 'Aries', icon: '🔴', body: 'aries',
  grid: { x: 0, y: 1274, size: 504 },
  sky:  { radius: 249, parent: 'sun', orbit: 1.5, spin: 120 },
  needs: { landedOn: 'moon' },                           // proposal

  ground: {
    make: 'aries',                                       // today's painter, also returning height
    biomeNames: ['Rust plains', 'Dark basalt', 'Polar ice', 'Canyon', 'Volcano', 'Cratered highlands'],
    air: 0.1, sea: false, trees: false,                  // proposal: thin air
  },
  ores: {                                                // all proposals
    seedAdd: 7171,                                       // its own random numbers, so no world shifts another
    ice:     { on: ['Polar ice'], share: 0.5, size: [6, 70] },
    iron:    { per: 900,  size: [8, 16], on: ['Rust plains', 'Cratered highlands', 'Volcano', 'Canyon'] },
    stone:   { per: 1500, size: [8, 16], on: ['Dark basalt', 'Cratered highlands', 'Volcano', 'Canyon'] },
    uranium: { per: 6500, size: [7, 14], on: ['Dark basalt', 'Rust plains', 'Volcano', 'Canyon'] },
    helium:  { per: 3800, size: [5, 9], notOn: ['Polar ice'], apart: 39 },   // the Moon's rate: 51 deposits, 39 tiles apart
  },

  build: {
    not: { cabin: 'No trees', camp: 'Build a mining rig', burner: 'Air too thin to burn wood',
           port: 'No sea', boat: 'No sea', bridge: 'No sea',
           dock: 'Only on the Moon' },
    nuclearNeedsCoast: false,
  },
  cost:   { like: 'moon' },                              // no wood there either
  store:  { like: 'moon' },
  supply: { never: ['wood'], trip: 180 },                // proposal
  power:  { solar: 0.45 },                               // a panel makes about 0.7 MW, not 1.5

  city: { levels: ['Landing', 'Outpost', 'Base', 'Dome City', 'Arcology', 'Aries Metropolis'],
          top: { name: 'Ariopolis', like: 'moon' },      // proposal, see part 3
          names: ARIES_NAMES },
  flight: { like: 'moon', g: 0.8, drag: 0.4, settleV: 5 },   // proposals
  travel: { how: 'cruise', time: 90 },                       // assumption

  look: { prefix: 'aries', borrow: 'moon', glow: [232, 120, 80], dot: '#d0704a',
          oreColours: { iron: [92, 34, 38] },            // dark red, to show up on rust
          uraniumGlows: false, vehicle: 'crawler', dust: 'rust', sleeper: '#8a6a58' },
  ai:   { settles: false },
};
```

`look`, `icon` and names are only for show. Everything else decides outcomes, so it must be the same on every screen.

### How it plays

| | Moon (today) | Aries |
|---|---|---|
| **In one line** | The fuel station next door | The second home |
| **Size** | 53,000 tiles | Nearly four times that |
| **Supplies** | 75 seconds | 3 minutes, so plan ahead |
| **Power** | 3 panels run a rig; uranium everywhere | 6 panels run a rig; uranium is worth looking for |
| **Where to land** | Plains for uranium, highlands for iron | Near the poles for ice, or the middle for everything else |
| **War with home** | Home can bomb it | Out of range |

**In the first version:** real ground and ores, rocket trip, landing, colonies, shuttles, weaker sun, Ariopolis if agreed, and its pictures. **Later:** dust storms, trip times that change, star docks, war between worlds, AI players.

### What needs new code

Only these; later worlds use all of them too:

- Ore rules by named ground. The Moon knows only plains and highlands.
- Helium-3 extractors allowed on every world that has helium-3. Today they are Moon-only (`MOON_ONLY`).
- Sunlight strength. Solar is 1.5 MW everywhere today.
- A world that circles the Sun and turns. `genericPos` already gives the place.
- Thin air, between none and full.
- The rocket trip, and shuttle times per world.
- Copying from another sheet (`like: 'moon'`).

Vulcan adds lava that nothing can stand on. The moons need nothing more, except a shuttle's choice of pad.

## 8. Drawing and pictures

**Draw new worlds the way the Moon is drawn:** one pixel of ground per tile, with land, borders and buildings on top, a soft glow and a night side. One function, `drawGroundWorld(world)`, replaces `drawMoon` and serves them all. Today's far planets are a single picture that nothing can stand on. Once a world has ground, stop making its old picture.

**Watch out for:**

- **Iron on Aries.** Its usual red-brown almost matches the rust plains, so it needs its own colour. Check red and orange players' borders too.
- **Busy worlds on phones.** The Moon's rocks and towns are redrawn every frame. Check this first in the phone test.

**One way to choose a picture,** `pictureFor(item, world, place)`: the world's own; else the one it borrows from (Aries from the Moon, the Moon from home); else home's; else the drawn shape in `SHAPES`. A missing picture is then never a hole.

| What Aries needs | Count |
|---|---|
| Moon pictures recoloured from grey dust to rust, by one small script: 4 city centres, settlement card, 7 houses, rig, station and its card | 15 |
| Ruins made automatically from those | 5 |
| **New files** | **20** |
| Moon pictures used as they are | 9 |
| Ariopolis and its ruin, if wanted (recoloured Moonopolis at first) | 2 |

**Nothing has to be drawn from scratch.** The same script with another dust colour serves every later world.

## 9. Steps, in order

Each can ship alone. Until step 8, players should notice only two things: the blast fix, and at step 7 their old worlds stop opening. That happens once, so tell them beforehand. "Same world" means `tools/check.js` gets the same tiles as before, for several map numbers.

| # | Step | Done when |
|---|---|---|
| 0 | **Merge the blast fix.** Done on `claude/fix-moon-blast`, not merged | It is live |
| 1 ✓ | **Safety net:** `tools/check.js` compares fixed maps, saves and reloads, and checks that an old save is refused | It fails if a Moon tile moves |
| 2 ✓ | **Name the worlds:** `WORLDS`, `worldOf`, and `sameWorld` using them. `onMoon` checks the Moon's square, not just its rows | Same world |
| 3 ✓ | **Rules from the sheet:** prices, storage, what can be built, unlocks, names | Same world; every price matches |
| 4 ✓ | **Ground and ores from the sheet** | Same world |
| 5 ✓ | **Flight from the sheet** | A recorded Moon flight lands on the same tile |
| 6 ✓ | **Drawing, pictures, bars and text for any world** | The Moon looks the same at every distance |
| 7 ✓ | **Longer lists,** with strip A empty and skipped when nobody lives there. Raise `SAVE_V`, drop the old Moon layouts | Same world in a new game; save, reload and joining work; old saves refused |
| 8 ✓ | **Rough Aries, hidden:** real ground and ores, Moon pictures, a button to found a colony | Two screens match for 30 minutes, then **phone test 1** |
| 9 ✓ | **The journey:** trip, landing, shuttles, unlock | Works by touch and keyboard |
| 10 ✓ | **Aries pictures, and Ariopolis,** then open to everyone. *Built, with step 9's shuttle choice; the owner's phone tests are still to do* | **Phone test 2**, then open |
| 11 ✓ | **Vulcan:** lava, strong sun. *Built; the owner's phone test is still to do* | Phone test, then open |
| 12 ✓ | **One moon of Zeus,** Athena. *Built; the owner's phone test is still to do* | Phone test, then open |
| 13 ✓ | **Hephaestus and Hermes,** with strip B (choosing a shuttle's other end came with step 9). *Built; the owner's phone test is still to do* | Phone test, then open |
| 14 ✓ | **Poseidon's moons,** Triton and Amphitrite. *Built because the owner asked for all the worlds; the owner's phone test is still to do* | Phone test, then open |

Steps 3 to 6 can swap. The old-save steps and the two resource steps are gone from the earlier version.

### The phone test

About 15 minutes, on the owner's usual phone, in a big world:

1. Play at home for two minutes. Does it feel the same as before?
2. Open the new world. Is there a pause?
3. Zoom from space down to a town and back, five times. Is it smooth?
4. Build a town and some machines. Switch to another app and come back.
5. Leave it for ten minutes. Does the phone get hot, or the page reload by itself?

### When to stop

- The page reloads by itself on the owner's phone, home gets clearly slower, or two screens stop matching. Fix that before going on. For memory, shorten the scratch lists, then open land only on first landing.
- Nobody goes, or it feels like the last world in a new colour. Improve it before building the next.

### For the other two programme steps

- **Item details in one place:** write differences by world as `cost: { base, moon }`, not `moonCost`, and let one world copy another. Give each item its pictures by place: card, map, ruin. A table for resources is no longer urgent, but would make new goods easy later.
- **Splitting `game.js`:** (done: see the file table in `CLAUDE.md`) good pieces are worlds, ground, flight, sky and pictures. Split first, change after. Do both before step 2 here if possible.

## 10. Risks

| Risk | What to do |
|---|---|
| People don't go | Beyond helium-3 and land, the reasons are thin. Open one world, watch, then decide on the next |
| Screens in a shared world stop matching | Step 1 first, one change at a time |
| Phones run out of memory or stutter | The phone tests, then the stop list |
| Leftover code still thinks "below row 1004 means Moon" | Search for `onMoon`, `moonRow`, `MOON_Y0`, `H` and `N` after each step |
| A player is stuck on a dark moon without power | Warn before launch; let a stuck colony order a nuclear plant's goods, and enough uranium to start an extractor |
| Names used in `mp.js` or the catalog are missed | Search every file; test with two screens |

**Not checked:** any new world inside the running game, the ore amounts in play, real phones, or two screens together.

## 11. Decisions still open

**Before Aries opens**

1. **Does the rocket fly itself, then you land by hand?** *Recommend yes.* The plan assumes it.
2. **Does each big world get its own top city, like the Moonopolis?** *Recommend yes.* With helium-3 and land, it is the clearest reason to settle there.

**Before Vulcan**

3. **May Vulcan look about 30% narrower?** *Recommend yes.* It then costs no extra memory.

**Later**

4. **Wait with Poseidon's moons?** *Recommend yes,* until there is something new to find there. *Decided otherwise: both are built.*

---

## Appendix: what still treats the Moon as special

Everything else asks the world's sheet. These were left as they are, because changing them would change play or because only one world needs them yet:

| What | Where | For the next world |
|---|---|---|
| **Star docks** | `cantBuild` of `dock` in `items.js` | A world that copies the Moon may build them too, unless its name is added there with a reason |
| **Hand-written texts** | Helium-3 "comes from the Moon" in `items.js` and `interface.js` | Reword when a second world has it |
| **Unlocking** | Extractor, fusion plant and dock need a landing on the Moon (`items.js`) | Decide whether Aries counts |
| **Rockets get lost** | `CFG.rocket.flight.lost` is 40 times home's radius: 19,920 tiles. The Sun is 53,784 away | Raise it, with `predictPath`'s reach and number of steps, for any world round the Sun |
| **Air** | Full at home, none anywhere else (`airAround`) | Thin air is new code |
| **Planets that are scenery** | `BODY`, `LOCKABLE` and the drawing order in `sky.js` | Take one out there when it becomes a world |
| **A launch from a Moon pad** starts at home | `launchRocket` | It looks wrong. It was so before |
| **AI players** | `aiplayer.js`, `bot.js` | They stay at home, and pay home prices if they hold Moon land |

### The blast bug

Home's southern edge is stored 15 rows above the Moon's northern edge, and blasts didn't ask which world they were on. Before the fix, in map 7:

- A nuclear bomb at home's south edge scarred 39 Moon tiles and destroyed 24 ore tiles there.
- **A second bug:** a fusion plant destroyed *on the Moon* also blew up home's south edge, scarring 12,520 tiles and boiling 602 tiles of sea.
- A home mortar fired at a Moon building, and Moon air defence shot at something over home.

After the fix, each blast stayed on its own world. A real missile and a real nuclear bomb fired from home still hit the Moon.
