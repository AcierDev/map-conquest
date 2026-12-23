# Catalog: what can be edited, and where

Made by `node catalog/build.js` from the game. Don't edit this file: change the game or `catalog/notes.js`, then run it again.

Buildings, vehicles and weapons are in `prototype/items.js`, one entry each: names, prices, pictures, where they can go. Functions are listed under the file of `prototype/` they are in: search it for the name (`function drawPort`, or `drawPort =`). `CFG` is in `prototype/config.js`. A picture named `x` is `prototype/sprites/x.png`.
A drawn look has no PNG: it is the `SHAPES` entry of that name. Running a sprite script overwrites the PNGs it makes.

| Item | Key | Group |
|---|---|---|
| [Settlement](#settlement) | `settlement` | Cities |
| [Ruins](#ruin) | `ruin` | Cities |
| [Mining rig](#rig) | `rig` | Mining |
| [Logger's cabin](#cabin) | `cabin` | Mining |
| [Workshop](#workshop) | `workshop` | Mining |
| [Miner's camp](#camp) | `camp` | Mining |
| [Ice drill](#drill) | `drill` | Mining |
| [Helium-3 extractor](#extractor) | `extractor` | Mining |
| [Wood burner](#burner) | `burner` | Power |
| [Solar panel](#solar) | `solar` | Power |
| [Charcoal power plant](#charcoal) | `charcoal` | Power |
| [Nuclear plant](#nuclear) | `nuclear` | Power |
| [Fusion plant](#fusion) | `fusion` | Power |
| [Station](#station) | `station` | Transport |
| [Port](#port) | `port` | Transport |
| [Bridge](#bridge) | `bridge` | Transport |
| [Launch pad](#pad) | `pad` | Transport |
| [Mortar](#mortar) | `mortar` | Weapons |
| [Gun turret](#turret) | `turret` | Weapons |
| [Wall](#wall) | `wall` | Weapons |
| [Air defense](#airdef) | `airdef` | Weapons |
| [Missile silo](#silo) | `silo` | Weapons |
| [Nuclear silo](#nuke) | `nuke` | Weapons |
| [Star dock](#dock) | `dock` | Weapons |
| [Truck](#truck) | `truck` | Vehicles |
| [Boat](#boat) | `boat` | Vehicles |
| [Train](#train) | `train` | Vehicles |
| [Cargo ship](#ship) | `ship` | Vehicles |
| [Rocket](#rocket) | `rocket` | Vehicles |
| [Fusion warship](#warship) | `warship` | Vehicles |
| [Houses](#houses) | `houses` | Scenery |
| [Trees](#trees) | `trees` | Deposits |
| [Stone](#stone) | `stone` | Deposits |
| [Iron ore](#iron) | `iron` | Deposits |
| [Uranium](#uranium) | `uranium` | Deposits |
| [Helium-3](#helium) | `helium` | Deposits |
| [Explosions](#blasts) | `blasts` | Effects |
| [Icons](#icons) | `icons` | Icons |

<a id="settlement"></a>
## Settlement

A new village: 20 settlers move in and it houses 120. It stores goods, and while it has people, enemies cannot take the land within 5 tiles of it without fighting them. Defenders stop 50% more attackers at full health. Shelling reduces this advantage. After 25 seconds without combat, let repairs happen gradually for free or spend materials to restore the city immediately. Click a city to upgrade it: there are 16 levels on Earth, from Village and Township up to Teralopolis and Ecumenopolis. Each level holds about two thirds more people than the one before, for less a home, so one great city beats many small ones. Every upgrade needs its power first: one wood burner carries a Village up to a Borough, a Metropolis takes 93 MW, a Megalopolis 1,300 and an Ecumenopolis of 250,000 people 7,500. Bigger cities also use power better: 8 people a MW in a Township, 25 in an Ecumenopolis, so when power is short, one bigger city is the best use of it. A city that loses its power keeps its level, but its people leave over a few minutes, down to about a quarter in the biggest. Cities need 10 tiles between them. On the Moon a Moon Metropolis can become a Moonopolis (an Ariopolis on Aries, Vulcanopolis on Vulcan): 40,000 people under glass domes, once your empire has reached 20,000 people and the colony has a fusion plant. Its life support takes a whole fusion plant's power, 24,000 MW.

- **Defined in:** `ITEMS.settlement` in `prototype/items.js`
- **Unlocks at:** the start
- **Cost:** 100 wood, 100 stone
- **Cost on the Moon:** 100 stone, 100 iron
- **Pictures (tools/pixel_sprites.py):** Build menu `settlement` · Village `settle1` · Town `settle2`
- **Pictures (tools/city-ladder/sprites.py):** Township `township` · Borough `borough` · City `city` · Grand City `grandCity` · Supercity `supercity` · Hypercity `hypercity` · Ultracity `ultracity` · Titanopolis `titanopolis` · Gigalopolis `gigalopolis` · Teralopolis `teralopolis` · Ecumenopolis `ecumenopolis`
- **Pictures (tools/city_sprites.py):** Metropolis `cityMetro` · Megacity `cityMega` · Megalopolis `cityMegalo`
- **Pictures (tools/moon_town_sprites.py):** Moon: build menu `moonSettlement` · Moon Village `moonSettle1` · Moon Town `moonSettle2` · Moon City `moonSettle3` · Moon Metropolis and up `moonSettle4` · Aries Metropolis and up `moonSettle4` · Vulcan Metropolis and up `moonSettle4` · Athena Metropolis and up `moonSettle4` · Hermes Metropolis and up `moonSettle4` · Hephaestus Metropolis and up `moonSettle4` · Triton Metropolis and up `moonSettle4` · Amphitrite Metropolis and up `moonSettle4`
- **Pictures (no script makes them):** Moonopolis `moonSettle5`
- **Pictures (tools/world_sprites.py):** Aries: build menu `ariesSettlement` · Aries Village `ariesSettle1` · Aries Town `ariesSettle2` · Aries City `ariesSettle3` · Ariopolis `ariesSettle5` · Vulcan: build menu `vulcanSettlement` · Vulcan Village `vulcanSettle1` · Vulcan Town `vulcanSettle2` · Vulcan City `vulcanSettle3` · Vulcanopolis `vulcanSettle5` · Athena: build menu `athenaSettlement` · Athena Village `athenaSettle1` · Athena Town `athenaSettle2` · Athena City `athenaSettle3` · Hermes: build menu `hermesSettlement` · Hermes Village `hermesSettle1` · Hermes Town `hermesSettle2` · Hermes City `hermesSettle3` · Hephaestus: build menu `hephaestusSettlement` · Hephaestus Village `hephaestusSettle1` · Hephaestus Town `hephaestusSettle2` · Hephaestus City `hephaestusSettle3` · Triton: build menu `tritonSettlement` · Triton Village `tritonSettle1` · Triton Town `tritonSettle2` · Triton City `tritonSettle3` · Amphitrite: build menu `amphitriteSettlement` · Amphitrite Village `amphitriteSettle1` · Amphitrite Town `amphitriteSettle2` · Amphitrite City `amphitriteSettle3`
- **Drawing:** pictures.js: `settleSprite`, `drawSettlementDetail`, `drawMoonopolisLights` · drawing.js: `drawCapitals`
- **Rules:** economy.js: `upgradeCity`, `upgradeStep`, `settlementCap`, `stepCapitals`, `fightCity`, `occupyCity`, `repairCity`
- **Settings:** `CFG.settlement`, `CFG.cityHp`, `CFG.underFire`, `CFG.storage`
- **Levels (`CFG.settlement.levels`):** Village → Township → Town → Borough → City → Grand City → Metropolis → Supercity → Megacity → Hypercity → Ultracity → Megalopolis → Titanopolis → Gigalopolis → Teralopolis → Ecumenopolis
- **Note:** These are Earth's 16 levels, each with its own picture, taller and wider than the one before, with more houses spread further out (GROWN_CITY). The other worlds have a shorter list of their own: CFG.settlement.awayLevels. The houses around a city are separate skins: see Houses.

<a id="ruin"></a>
## Ruins

The ruins of a city shelled to nothing. Nobody lives here and it serves no one. On your own land, press Rebuild on its card: for a new settlement's price it comes back as a Village, and settlers move in. Whoever takes this land from you gets it back at 35% health and salvages a quarter of its goods.

- **Defined in:** `ITEMS.ruin` in `prototype/items.js`
- **Drawn looks:** Everywhere `ruin`
- **Pictures (tools/pixel_sprites.py):** Village `ruin1` · Town `ruin2` · Moon Village `moonRuin1` · Moon Town `moonRuin2` · Moon City `moonRuin3` · Moon Metropolis and up `moonRuin4`
- **Pictures (tools/city-ladder/sprites.py):** Township `ruinTownship` · Borough `ruinBorough` · City `ruinCity` · Grand City `ruinGrand` · Supercity `ruinSuper` · Hypercity `ruinHyper` · Ultracity `ruinUltra` · Titanopolis `ruinTitano` · Gigalopolis `ruinGiga` · Teralopolis `ruinTera` · Ecumenopolis `ruinEcumen`
- **Pictures (tools/city_sprites.py):** Metropolis `ruinMetro` · Megacity `ruinMega` · Megalopolis `ruinMegalo`
- **Pictures (no script makes them):** Moonopolis `moonRuin5`
- **Pictures (tools/world_sprites.py):** Aries Village `ariesRuin1` · Aries Town `ariesRuin2` · Aries City `ariesRuin3` · Aries Metropolis and up `ariesRuin4` · Ariopolis `ariesRuin5` · Vulcan Village `vulcanRuin1` · Vulcan Town `vulcanRuin2` · Vulcan City `vulcanRuin3` · Vulcan Metropolis and up `vulcanRuin4` · Vulcanopolis `vulcanRuin5` · Athena Village `athenaRuin1` · Athena Town `athenaRuin2` · Athena City `athenaRuin3` · Athena Metropolis and up `athenaRuin4` · Hermes Village `hermesRuin1` · Hermes Town `hermesRuin2` · Hermes City `hermesRuin3` · Hermes Metropolis and up `hermesRuin4` · Hephaestus Village `hephaestusRuin1` · Hephaestus Town `hephaestusRuin2` · Hephaestus City `hephaestusRuin3` · Hephaestus Metropolis and up `hephaestusRuin4` · Triton Village `tritonRuin1` · Triton Town `tritonRuin2` · Triton City `tritonRuin3` · Triton Metropolis and up `tritonRuin4` · Amphitrite Village `amphitriteRuin1` · Amphitrite Town `amphitriteRuin2` · Amphitrite City `amphitriteRuin3` · Amphitrite Metropolis and up `amphitriteRuin4`
- **Drawing:** pictures.js: `ruinSprite`, `drawRuinDetail`
- **Rules:** economy.js: `ruinCity`, `stepRuins`, `takeSpoils`, `rebuildRuin`
- **Note:** Never built: it is what a city shelled to nothing leaves. Its pictures are the settlement's `ruin` ones, made from the city pictures, so redo them after changing a city. This one stands in until they load.

<a id="rig"></a>
## Mining rig

Build it straight on stone, iron or uranium, or click a miner's camp to upgrade it: 3x a camp's output with no workers, but runs on 4 MW. No power, no output. Upgrade it again for precision or deep drilling.

- **Defined in:** `ITEMS.rig` in `prototype/items.js`
- **Unlocks at:** 500 people
- **Cost:** 50 stone, 50 iron
- **Uses:** 4 MW
- **Works on:** stone, iron, uranium
- **Upgrades from:** Miner's camp
- **Pictures (tools/pixel_sprites.py):** Everywhere `rig`
- **Pictures (tools/moon_town_sprites.py):** Moon: everywhere `moonRig`
- **Pictures (tools/world_sprites.py):** Aries: everywhere `ariesRig` · Vulcan: everywhere `vulcanRig` · Athena: everywhere `athenaRig` · Hermes: everywhere `hermesRig` · Hephaestus: everywhere `hephaestusRig` · Triton: everywhere `tritonRig` · Amphitrite: everywhere `amphitriteRig`
- **Drawing:** pictures.js: `skinOf`, `drawDrill`
- **Rules:** economy.js: `recomputeHarvest`, `effortOf`
- **Settings:** `CFG.power.rigMult`, `CFG.prodPerTile`, `CFG.collectorReach`

<a id="cabin"></a>
## Logger's cabin

Build it in a forest: it cuts the trees within 4 tiles of it. Employs 5 of the country's people, who can't be sent anywhere. It can't go within 4 tiles of another cabin. Upgrade it into a sawmill and later an industrial mill.

- **Defined in:** `ITEMS.cabin` in `prototype/items.js`
- **Unlocks at:** the start
- **Cost:** 50 wood, 10 stone
- **On the Moon:** can't be built: no trees
- **Workers:** 5
- **Works on:** forest
- **Pictures (tools/pixel_sprites.py):** Everywhere `cabin`
- **Drawing:** drawing.js: `drawDetail`, `drawWorkers`
- **Rules:** economy.js: `recomputeHarvest`, `collectorNear`
- **Settings:** `CFG.prodPerTile`, `CFG.collectorReach`

<a id="workshop"></a>
## Workshop

Uses 6 MW to turn wood, stone and iron into parts. Pack field kits for long attacks or make cutting tools to raise wood, stone and iron output by up to 35%. Change orders on its card.

- **Defined in:** `ITEMS.workshop` in `prototype/items.js`
- **Unlocks at:** 650 people
- **Cost:** 120 wood, 80 stone, 50 iron
- **On the Moon:** can't be built: no timber
- **Uses:** 6 MW
- **Drawn looks:** Everywhere `workshop`
- **Drawing:** pictures.js: `skinOf`
- **Rules:** workshop.js: `runWorkshops`, `setWorkOrder`
- **Settings:** `CFG.workshop`

<a id="camp"></a>
## Miner's camp

Build it on stone, iron or uranium: it mines the rock within 4 tiles of it. Employs 5 of the country's people, who can't be sent anywhere. It can't go within 4 tiles of another camp.

- **Defined in:** `ITEMS.camp` in `prototype/items.js`
- **Unlocks at:** the start
- **Cost:** 10 wood, 50 stone
- **On the Moon:** can't be built: build a mining rig
- **Workers:** 5
- **Works on:** stone, iron, uranium
- **Pictures (tools/pixel_sprites.py):** Everywhere `camp`
- **Drawing:** drawing.js: `drawDetail`, `drawWorkers`
- **Rules:** economy.js: `recomputeHarvest`, `collectorNear`
- **Settings:** `CFG.prodPerTile`, `CFG.collectorReach`

<a id="drill"></a>
## Ice drill

Only on polar ice, or the ice of another world (the Moon, Aries, Athena, Triton and Amphitrite have it). Drills ice into icy rocket fuel: 0.5 fuel/s on full power, and it draws a hungry 100 MW. Its pipe lays itself onto the nearest pipe or launch pad within 30 tiles, so your drills join into one network to your pads; with no pad on its network, it waits.

- **Defined in:** `ITEMS.drill` in `prototype/items.js`
- **Unlocks at:** 800 people
- **Cost:** 20 stone, 25 iron
- **On Vulcan:** can't be built: no ice
- **On Hermes:** can't be built: no ice
- **On Hephaestus:** can't be built: no ice
- **Uses:** 100 MW
- **Fuel made:** 0.5 a second
- **Pictures (tools/pixel_sprites.py):** Everywhere `drill`
- **Pictures (tools/moon_town_sprites.py):** Moon: build menu `moonDrill`
- **Pictures (tools/world_sprites.py):** Aries: build menu `ariesDrill` · Athena: build menu `athenaDrill` · Triton: build menu `tritonDrill` · Amphitrite: build menu `amphitriteDrill`
- **Drawing:** pictures.js: `drawDrill` · transport.js: `drawPipes`
- **Rules:** transport.js: `buildPipes`, `drillRate`

<a id="extractor"></a>
## Helium-3 extractor

Build it on a helium-3 deposit (on the Moon and other worlds, not at home): it bakes the helium-3 out of the glittering dust within 4 tiles in a red-hot kiln. Runs on 2,400 MW, a whole nuclear plant's worth. No power, no output. Its tanks hold 150 helium-3.

- **Defined in:** `ITEMS.extractor` in `prototype/items.js`
- **Unlocks at:** a landing on the Moon
- **Cost:** 200 stone, 150 iron
- **At home:** can't be built: only on other worlds
- **Uses:** 2,400 MW
- **Works on:** helium
- **Stores:** 150 helium
- **Pictures (tools/moon_town_sprites.py):** Everywhere `extractor`
- **Drawing:** pictures.js: `drawKiln`
- **Rules:** economy.js: `recomputeHarvest`, `effortOf`
- **Settings:** `CFG.prodPerTile`, `WORLDS.moon.ores.helium`, `WORLDS.aries.ores.helium`, `WORLDS.vulcan.ores.helium`, `WORLDS.athena.ores.helium`, `WORLDS.hermes.ores.helium`, `WORLDS.hephaestus.ores.helium`, `WORLDS.triton.ores.helium`, `WORLDS.amphitrite.ores.helium`

<a id="burner"></a>
## Wood burner

Burns wood for 8 MW of power, up to 0.25 wood/s. It only burns what your country needs.

- **Defined in:** `ITEMS.burner` in `prototype/items.js`
- **Unlocks at:** the start
- **Cost:** 50 wood, 50 stone
- **On the Moon:** can't be built: no air, no wood
- **On Aries:** can't be built: air too thin to burn wood
- **Makes:** 8 MW
- **Pictures (tools/pixel_sprites.py):** Everywhere `burner`
- **Drawing:** pictures.js: `drawBurnerSmoke`
- **Rules:** countries.js: `newPower`
- **Settings:** `CFG.power.burnerWood`

<a id="solar"></a>
## Solar panel

1.5 MW, free, forever. Each panel takes a tile you can't use for anything else. Cover land with them.

- **Defined in:** `ITEMS.solar` in `prototype/items.js`
- **Unlocks at:** 700 people
- **Cost:** 10 stone, 5 iron
- **Makes:** 1.5 MW
- **Pictures (tools/pixel_sprites.py):** Everywhere `solar`
- **Pictures (tools/moon_town_sprites.py):** Moon: build menu `moonSolar`
- **Pictures (tools/world_sprites.py):** Aries: build menu `ariesSolar` · Vulcan: build menu `vulcanSolar` · Athena: build menu `athenaSolar` · Hermes: build menu `hermesSolar` · Hephaestus: build menu `hephaestusSolar` · Triton: build menu `tritonSolar` · Amphitrite: build menu `amphitriteSolar`
- **Drawing:** drawing.js: `drawDetail`
- **Rules:** countries.js: `newPower`

<a id="charcoal"></a>
## Charcoal power plant

A brick works that bakes wood into charcoal and burns it for 300 MW, enough for a Supercity (a Megacity takes 310), up to 6 wood/s, only as much as your country needs. A third less wood for its power than wood burners. It takes the tiles round it: nothing else can be built within 1 tile of it. Its smoke trails far downwind, and soot darkens the ground round it while it works.

- **Defined in:** `ITEMS.charcoal` in `prototype/items.js`
- **Unlocks at:** 1,000 people
- **Cost:** 1000 wood, 300 iron
- **On the Moon:** can't be built: no air, no wood
- **On Aries:** can't be built: air too thin to burn wood
- **Makes:** 300 MW
- **Pictures (tools/charcoal_sprite.py):** Everywhere `charcoal`
- **Drawing:** pictures.js: `drawCharcoalSoot`, `drawCharcoalSmoke`, `drawCharcoalGlow`
- **Rules:** countries.js: `newPower` · economy.js: `charcoalClear`
- **Settings:** `CFG.power.charcoalWood`, `CFG.charcoalSmoke`
- **Note:** The picture is drawn by tools/charcoal_sprite.py. The smoke trail, the soot and the kiln doors' glow are drawn live; the smoke's length is CFG.charcoalSmoke.length (try it live with ?smoke).

<a id="nuclear"></a>
## Nuclear plant

Makes 2,400 MW from uranium, enough for a Titanopolis (an Ecumenopolis takes four plants), up to 0.05 uranium/s, only as much as your country needs. Must be on the coast: sea water cools it (on other worlds it goes anywhere: radiators shed the heat). Mine uranium with a miner's camp or rig on its glowing green deposits, and ships and trains bring it to the plant. Danger: if it is destroyed (a missile, a nuclear bomb, shelling, a warship's laser) it blows up like a nuclear bomb, and sets off any nuclear or fusion plant or nuclear silo in the blast. Demolishing it yourself is safe.

- **Defined in:** `ITEMS.nuclear` in `prototype/items.js`
- **Unlocks at:** 1,500 people
- **Cost:** 2000 iron, 100 uranium
- **Makes:** 2,400 MW
- **Drawn looks:** Build menu `nuclear`
- **Pictures (tools/moon_town_sprites.py):** Moon: build menu `moonNuclear`
- **Pictures (tools/world_sprites.py):** Aries: build menu `ariesNuclear` · Vulcan: build menu `vulcanNuclear` · Athena: build menu `athenaNuclear` · Hermes: build menu `hermesNuclear` · Hephaestus: build menu `hephaestusNuclear` · Triton: build menu `tritonNuclear` · Amphitrite: build menu `amphitriteNuclear`
- **Painted by code:** On the map · Moon: on the map
- **Drawing:** pictures.js: `drawNuclear`, `paintNukeBody`, `paintNukeCrate`, `crateGlow`, `drawMoonNuclear`, `paintMoonNukeBody` · drawing.js: `drawFarIcons`
- **Rules:** pictures.js: `nukeLoad` · weapons.js: `meltdown`
- **Settings:** `CFG.power.nukeUranium`, `WEAPONS.meltdown`, `CFG.supply.nuke`
- **Note:** On the map it is painted by code, not from a PNG: change the paint functions. Steam, fans and glow are added live.

<a id="fusion"></a>
## Fusion plant

Makes 24,000 MW from helium-3, ten nuclear plants' worth, up to 0.04 helium-3/s, only as much as your country needs. Goes anywhere. Takes 100 helium-3 to light it: mine it first with a helium-3 extractor on a nuclear plant's power. Helium-3 comes from the Moon and other worlds: shuttles bring it home.

- **Defined in:** `ITEMS.fusion` in `prototype/items.js`
- **Unlocks at:** a landing on the Moon
- **Cost:** 2000 iron, 100 helium
- **Makes:** 24,000 MW
- **Drawn looks:** Build menu `fusion`
- **Pictures (tools/moon_town_sprites.py):** Moon: build menu `moonFusion`
- **Pictures (tools/world_sprites.py):** Aries: build menu `ariesFusion` · Vulcan: build menu `vulcanFusion` · Athena: build menu `athenaFusion` · Hermes: build menu `hermesFusion` · Hephaestus: build menu `hephaestusFusion` · Triton: build menu `tritonFusion` · Amphitrite: build menu `amphitriteFusion`
- **Painted by code:** On the map
- **Drawing:** pictures.js: `drawFusion`, `paintFusionBody` · drawing.js: `drawFarIcons`
- **Rules:** pictures.js: `fusionLoad` · weapons.js: `fusionBlast`
- **Settings:** `CFG.power.fusionHelium`, `WEAPONS.fusion`, `CFG.supply.fusion`
- **Note:** On the map it is painted by code, not from a PNG. The little sun and the lasers are added live, so they are missing from the picture here.

<a id="station"></a>
## Station

Send trucks from its card. Where a truck settles, the colony gets its own station and rail back here: trains carry people and cargo along it.

- **Defined in:** `ITEMS.station` in `prototype/items.js`
- **Unlocks at:** the start
- **Cost:** 50 wood, 50 stone
- **Cost on the Moon:** 50 stone, 50 iron
- **Pictures (tools/pixel_sprites.py):** Build menu `station` · On the map `stationHouse`
- **Pictures (tools/moon_town_sprites.py):** Moon: build menu `moonStation` · Moon: on the map `moonStationHouse`
- **Pictures (tools/world_sprites.py):** Aries: build menu `ariesStation` · Aries: on the map `ariesStationHouse` · Vulcan: build menu `vulcanStation` · Vulcan: on the map `vulcanStationHouse` · Athena: build menu `athenaStation` · Athena: on the map `athenaStationHouse` · Hermes: build menu `hermesStation` · Hermes: on the map `hermesStationHouse` · Hephaestus: build menu `hephaestusStation` · Hephaestus: on the map `hephaestusStationHouse` · Triton: build menu `tritonStation` · Triton: on the map `tritonStationHouse` · Amphitrite: build menu `amphitriteStation` · Amphitrite: on the map `amphitriteStationHouse`
- **Drawing:** pictures.js: `drawRailStation`
- **Rules:** transport.js: `launchVehicle`, `railHome`
- **Settings:** `CFG.joinReach`, `CFG.routeReach`, `CFG.railReach`, `CFG.railPerTile`

<a id="port"></a>
## Port

On the coast. Send boats from its card. Where a boat lands, the colony gets its own port and a shipping lane back here: ships carry people and cargo along it.

- **Defined in:** `ITEMS.port` in `prototype/items.js`
- **Unlocks at:** the start
- **Cost:** 60 wood, 60 stone
- **On the Moon:** can't be built: no sea
- **Pictures (tools/pixel_sprites.py):** Build menu `port` · On the map `portHouse`
- **Drawing:** pictures.js: `drawPort`, `portPier`
- **Rules:** transport.js: `launchVehicle`
- **Settings:** `CFG.joinReach`, `CFG.routeReach`

<a id="bridge"></a>
## Bridge

Click your own coast, then the land across the water. Costs stone for every tile of water it crosses, and each tile costs more than the last, so long bridges get expensive fast. Joins the land on both ends into one country; trucks drive over it and rail follows it. A bridge to free land claims the tile it lands on.

- **Defined in:** `ITEMS.bridge` in `prototype/items.js`
- **Unlocks at:** the start
- **Cost:** 8 stone
- **On the Moon:** can't be built: no sea
- **Drawn looks:** Build menu `bridge`
- **Drawing:** transport.js: `drawBridge`
- **Rules:** transport.js: `bridgePlan`, `bridgeCost`, `buildBridge`
- **Settings:** `CFG.bridge`
- **Note:** On the map it is drawn by code, stretched to its length, so a new picture only changes the icon.

<a id="pad"></a>
## Launch pad

Has its own depot (100 stone, 150 iron; on another world 500 stone, 2,500 iron and 150 uranium, room for what the shuttles bring up). Builds a rocket at once, for 100 iron, whenever it has none and you have 120 iron (it keeps 20 back for you); else it waits for the iron. The pad holds the rocket's fuel: the ice drills on its pipe network pump it in, 0.5/s for each drill, so more drills fuel it faster (pads on one network share). Where there is no ice (Vulcan) it builds no rockets: it only takes in shuttles. Send a rocket from its card and pick a spot on Earth or another world: it flies and lands there by itself, with settlers and up to 1,000 stone and 1,000 iron for a new colony. A pad built within 8 tiles of one on a shuttle route, at either end, joins that route with one more shuttle.

- **Defined in:** `ITEMS.pad` in `prototype/items.js`
- **Unlocks at:** 800 people
- **Cost:** 80 stone, 60 iron
- **Stores:** 100 stone, 150 iron
- **Stores on the Moon:** 500 stone, 2500 iron, 150 uranium
- **Pictures (tools/rocket_sprites.py):** Build menu `pad` · On the map `padDeck`
- **Drawing:** flight.js: `drawRockets`
- **Rules:** flight.js: `stepRockets`, `launchRocket` · travel.js: `padJoins`
- **Settings:** `CFG.joinReach`, `CFG.rocket.iron`, `CFG.rocket.ironReserve`, `CFG.rocket.tank`
- **Note:** The rocket standing on it is a separate skin (see Rocket). The two gantry arms are drawn by code.

<a id="mortar"></a>
## Mortar

Fires by itself at the weapons and defenses of any player you are at war with, up to 22 tiles away, and at its cities when none are in range: each shell does the same damage as a missile, in a smaller blast. It destroys any weapon or building it hits, and a city falls to more shells the bigger it is: a Village to 1, a Metropolis to 4, an Ecumenopolis to 10. Shells cost 5 iron and reload in under 3 seconds. Holds fire when the country is down to 20 iron.

- **Defined in:** `ITEMS.mortar` in `prototype/items.js`
- **Unlocks at:** 300 people
- **Cost:** 40 stone, 500 iron
- **Range:** 22 tiles
- **Reload:** 2.5 seconds
- **Blast:** 1.5 tiles
- **Each shot:** 5 iron
- **Pictures (tools/moon_town_sprites.py):** Build menu `mortar` · Moon: build menu `moonMortar`
- **Pictures (tools/pixel_sprites.py):** On the map `mortarBase` · On the map: turning top `mortarTube`
- **Pictures (tools/world_sprites.py):** Aries: build menu `ariesMortar` · Vulcan: build menu `vulcanMortar` · Athena: build menu `athenaMortar` · Hermes: build menu `hermesMortar` · Hephaestus: build menu `hephaestusMortar` · Triton: build menu `tritonMortar` · Amphitrite: build menu `amphitriteMortar`
- **Drawing:** pictures.js: `drawDefence` · drawing.js: `drawFarIcons`
- **Rules:** weapons.js: `yourMortars`, `launchShot`
- **Settings:** `WEAPONS.shell`, `CFG.mortarReserve`

<a id="turret"></a>
## Gun turret

Guns down enemy soldiers pushing into your land near it, by itself: half of an attack every second, paying iron for every soldier, and while it fires the ground in its reach slows them to a crawl. Out of iron it falls silent and slows no one. Upgraded to a Heavy turret it reaches further and pays less iron per soldier; upgraded to a Fortress turret, no troops can take your land in its ring at all while you have iron. At every level it falls to 1 mortar shell or missile.

- **Defined in:** `ITEMS.turret` in `prototype/items.js`
- **Unlocks at:** 400 people
- **Cost:** 20 stone, 400 iron
- **Pictures (tools/moon_town_sprites.py):** Build menu `turret` · Village `turret` · Moon: build menu `moonTurret`
- **Pictures (tools/pixel_sprites.py):** Village `turretBase` · Village `turretGun`
- **Pictures (no script makes them):** Township `turretBase2` · Town and up `turretBase3` · Township `turretGun2` · Town and up `turretGun3` · Township `turret2` · Town and up `turret3`
- **Pictures (tools/world_sprites.py):** Aries: build menu `ariesTurret` · Vulcan: build menu `vulcanTurret` · Athena: build menu `athenaTurret` · Hermes: build menu `hermesTurret` · Hephaestus: build menu `hephaestusTurret` · Triton: build menu `tritonTurret` · Amphitrite: build menu `amphitriteTurret`
- **Drawing:** pictures.js: `drawDefence` · drawing.js: `drawFarIcons`
- **Rules:** weapons.js: `upgradeTurret`, `turretsNow`, `turretRange`, `fortHolds` · countries.js: `dropFort`
- **Settings:** `CFG.turret`
- **Levels (`CFG.turret.levels`):** Gun turret → Heavy turret → Fortress turret
- **Note:** Each level has its own picture, dug in deeper: a sandbag pit, a steel ring with four blades (Steel Jaw), a star of blades round a furnace (Iron Maw), both by tools/turret_sprites.py. A soft glow breathes under the last two, by code. Its reach is a dashed ring of sandbags, a solid red line for the Fortress turret.

<a id="wall"></a>
## Wall

Drag across your land between two clear spots. Walls bend around buildings. No other player's troops, trucks or bridges get through it, however many come, and mortars don't scratch it: only 5 missiles on one spot, or a nuclear bomb, open a gap. Damage doesn't mend. Your own troops, trucks, roads and rail go through. Troops walk round an open end, so run it from shore to shore. Rockets fly over it and boats can land behind it. 10 stone for every tile, at most 60 tiles at a time.

- **Defined in:** `ITEMS.wall` in `prototype/items.js`
- **Unlocks at:** 800 people
- **Cost:** 10 stone
- **Drawn looks:** Build menu `wall`
- **Drawing:** walls.js: `drawWalls`, `drawWallTower`, `drawWallGate`, `drawWallDamage`
- **Rules:** walls.js: `wallPlan`, `buildWall`, `wallStops`, `missileHitsWall`, `stoppedByWall`
- **Settings:** `CFG.wall`
- **Note:** On the map it is drawn by code (walls.js), in each world's own stone (WALL_STONE), so a new picture only changes the icon.

<a id="airdef"></a>
## Air defense

Shoots down shells and missiles aimed at anything within 14 tiles of it. Each interception costs 4 iron, then it reloads for 2 seconds. Falls to 1 mortar shell or missile. Uses 2 MW; short on power, it reloads slower.

- **Defined in:** `ITEMS.airdef` in `prototype/items.js`
- **Unlocks at:** 500 people
- **Cost:** 100 stone, 400 iron
- **Uses:** 2 MW
- **Pictures (tools/pixel_sprites.py):** Build menu `airdef` · On the map `airdefBase` · On the map: turning top `airdefTop`
- **Pictures (tools/moon_town_sprites.py):** Moon: build menu `moonAirdef`
- **Pictures (tools/world_sprites.py):** Aries: build menu `ariesAirdef` · Vulcan: build menu `vulcanAirdef` · Athena: build menu `athenaAirdef` · Hermes: build menu `hermesAirdef` · Hephaestus: build menu `hephaestusAirdef` · Triton: build menu `tritonAirdef` · Amphitrite: build menu `amphitriteAirdef`
- **Drawing:** pictures.js: `drawDefence` · drawing.js: `drawFarIcons`
- **Rules:** weapons.js: `tryIntercept`
- **Settings:** `CFG.airDefense`

<a id="silo"></a>
## Missile silo

Press F, then click a target up to 110 tiles away. Each missile costs 10 wood and 60 iron and destroys every weapon and building within 3.4 tiles of where it lands (the circle you aim with); a big plant, if the circle touches any part of it. Cities there are damaged: each missile takes one of a city's hits, so a Village falls to 1 missile, a Town to 2, a City to 3 and so on, up to 10 for an Ecumenopolis, and it stops growing for a while. Whoever captures the ruins salvages a quarter of the goods stored there. Uses 3 MW; short on power, it reloads slower.

- **Defined in:** `ITEMS.silo` in `prototype/items.js`
- **Unlocks at:** 600 people
- **Cost:** 100 stone, 400 iron
- **Uses:** 3 MW
- **Range:** 110 tiles
- **Reload:** 10 seconds
- **Blast:** 3.4 tiles
- **Each shot:** 10 wood, 60 iron
- **Each shot on the Moon:** 70 iron
- **Pictures (tools/pixel_sprites.py):** Everywhere `silo`
- **Pictures (tools/moon_town_sprites.py):** Moon: build menu `moonSilo`
- **Pictures (tools/world_sprites.py):** Aries: build menu `ariesSilo` · Vulcan: build menu `vulcanSilo` · Athena: build menu `athenaSilo` · Hermes: build menu `hermesSilo` · Hephaestus: build menu `hephaestusSilo` · Triton: build menu `tritonSilo` · Amphitrite: build menu `amphitriteSilo`
- **Drawing:** drawing.js: `drawDetail`, `drawFarIcons`
- **Rules:** weapons.js: `fireCmd`, `fireMissile`, `fireIntoSpace`
- **Settings:** `WEAPONS.missile`, `CFG.spaceShot`

<a id="nuke"></a>
## Nuclear silo

Press K, then click a target up to 220 tiles away. Each nuclear bomb costs 200 iron and 20 uranium and wipes out everything within 16 tiles: every building, every city and everyone living there, yours too, and each city's share of its country's goods burns with it. Air defense can't stop it. If the silo itself is destroyed, it goes up in the same blast, so build it away from your cities. Reloads for 45 seconds. Uses 15 MW; short on power, it reloads slower.

- **Defined in:** `ITEMS.nuke` in `prototype/items.js`
- **Unlocks at:** 2,500 people
- **Cost:** 400 iron, 60 uranium
- **Uses:** 15 MW
- **Range:** 220 tiles
- **Reload:** 45 seconds
- **Blast:** 16 tiles
- **Each shot:** 200 iron, 20 uranium
- **Drawn looks:** Everywhere `nuke` · Moon: build menu `moonNuke` · Aries: build menu `ariesNuke` · Vulcan: build menu `vulcanNuke` · Athena: build menu `athenaNuke` · Hermes: build menu `hermesNuke` · Hephaestus: build menu `hephaestusNuke` · Triton: build menu `tritonNuke` · Amphitrite: build menu `amphitriteNuke`
- **Drawing:** drawing.js: `drawDetail`, `drawFarIcons`
- **Rules:** weapons.js: `fireCmd`, `fireMissile`, `nukeBlast`
- **Settings:** `WEAPONS.nuke`, `CFG.spaceShot`
- **Note:** The code uses "nuke" for both the building and its bomb: the building is ITEMS.nuke, the bomb is WEAPONS.nuke. Its Moon card is this picture recoloured in pictures.js (SVG.moonNuke).

<a id="dock"></a>
## Star dock

The late-game goal. Goes on any world, Earth too, with nothing else built close by, and only once you have a fusion plant. Press Build a warship on its card: a fusion warship takes about a minute and a vast amount of iron, stone and uranium, paid a little at a time as it goes up (short of any of it, it goes on more slowly, using what comes in). As soon as it's built the dock fills the warship's tank with helium-3: the only place a warship can refuel. Send it somewhere: pick a world and a spot, and it flies there and lands by itself. Uses 4,000 MW. Its depot holds 6,000 iron, 3,000 stone, 300 uranium and 300 helium-3.

- **Defined in:** `ITEMS.dock` in `prototype/items.js`
- **Unlocks at:** a landing on the Moon, and 5,000 people
- **Cost:** 2500 stone, 2400 iron, 100 uranium, 100 helium
- **Uses:** 4,000 MW
- **Stores:** 3000 stone, 6000 iron, 300 uranium, 300 helium
- **Drawn looks:** Build menu `dock`
- **Painted by code:** On the map
- **Drawing:** warship.js: `drawDock`
- **Rules:** warship.js: `stepDocks`, `startShip`, `launchShip` · travel.js: `sendShip`, `shipPlan`, `landShip`
- **Settings:** `CFG.warship.dockR`, `CFG.warship.build`, `CFG.warship.cost`
- **Note:** On the map it is painted by code, not from a PNG.

<a id="truck"></a>
## Truck

Press Transport, click where to go and pick the truck, or send it from a station. It finds its own way over land and bridges. It founds a colony there, takes enemy land, or joins your own. A colony gets its own station, with rail back along the road the truck took.

- **Defined in:** `ITEMS.truck` in `prototype/items.js`
- **Unlocks at:** the start
- **Cost:** 20 wood, 10 stone
- **Cost on the Moon:** 10 stone, 20 iron
- **Pictures (tools/pixel_sprites.py):** Build menu `truck`
- **Pictures (tools/moon_town_sprites.py):** Moon: build menu `moonTruck`
- **Turning strips (tools/vehicle_angles.py):** `angles/truck`, `angles/crawler`
- **Drawing:** transport.js: `drawVehicle` · pictures.js: `drawAngled`
- **Rules:** transport.js: `launchVehicle` · travel.js: `findWay`, `reachEnd`
- **Settings:** `CFG.drive.truck`, `CFG.truckSpeed`, `CFG.expeditionKit`
- **Note:** On other worlds it is the crawler. Not in the build menu: it is launched from a station's card.

<a id="boat"></a>
## Boat

Press Transport, click a coast and pick the boat, or send it from a port. It finds its own way there. It founds a colony, takes enemy land, or joins your own. A colony gets its own port, with a shipping lane back along the way the boat sailed.

- **Defined in:** `ITEMS.boat` in `prototype/items.js`
- **Unlocks at:** the start
- **Cost:** 30 wood
- **On the Moon:** can't be built: no sea
- **Pictures (no script makes them):** Build menu `boat`
- **Turning strips (tools/vehicle_angles.py):** `angles/boat`
- **Drawing:** transport.js: `drawVehicle` · pictures.js: `drawAngled`, `drawWake`
- **Rules:** transport.js: `launchVehicle` · travel.js: `findWay`, `reachEnd`
- **Settings:** `CFG.drive.boat`, `CFG.expeditionKit`
- **Note:** Not in the build menu: it is launched from a port's card.

<a id="train"></a>
## Train

Runs along a rail supply line by itself, carrying people and goods.

- **Pictures (tools/pixel_sprites.py):** Engine `engine` · Wagon `wagon`
- **Turning strips (tools/vehicle_angles.py):** `angles/engine`, `angles/wagon`, `angles/wagonFull`
- **Drawing:** transport.js: `drawVehicles` · pictures.js: `drawAngled`
- **Rules:** economy.js: `loadAt`, `unloadAt`
- **Settings:** `CFG.vehicles.rail`, `CFG.trainSpeed`

<a id="ship"></a>
## Cargo ship

Runs along a shipping lane by itself, carrying people and goods.

- **Pictures (tools/pixel_sprites.py):** Everywhere `ship`
- **Turning strips (tools/vehicle_angles.py):** `angles/ship`
- **Drawing:** transport.js: `drawVehicles` · pictures.js: `drawAngled`, `drawWake`
- **Rules:** economy.js: `loadAt`, `unloadAt`
- **Settings:** `CFG.vehicles.sea`, `CFG.shipSpeed`

<a id="rocket"></a>
## Rocket

Built by a launch pad. You fly it, or it flies itself between two linked pads as a supply shuttle.

- **Pictures (tools/rocket_sprites.py):** Everywhere `rocket`
- **Drawing:** flight.js: `drawRocketImg`, `drawFlights`, `drawFire` · transport.js: `drawShuttle`
- **Rules:** flight.js: `launchRocket`, `stepRockets`, `settleRocket`
- **Settings:** `CFG.rocket`, `CFG.vehicles.rocket`

<a id="warship"></a>
## Fusion warship

Built at a star dock, with a laser that burns whatever it sweeps over.

- **Painted by code:** Ready to fly · Half built
- **Drawing:** warship.js: `WARSHIP`, `drawLasers` · flight.js: `drawFlights`
- **Rules:** warship.js: `stepDocks`, `stepLasers`, `laserBurn`, `shipHit`, `shipDies` · travel.js: `sendShip`, `shipPlan`, `landShip`
- **Settings:** `CFG.warship`
- **Note:** Painted by code, not from a PNG: edit WARSHIP in warship.js.

<a id="houses"></a>
## Houses

The homes that spread around a city as it fills. The game picks one look for each spot.

- **Pictures (tools/pixel_sprites.py):** Cottage 1 `house` · Cottage 2 `houseB` · Cottage 3 `houseC` · Cottage 4 `houseD` · Townhouse 1 `house2` · Townhouse 2 `house2B` · Townhouse 3 `house2C` · City block 1 `house3` · City block 2 `house3B` · City block 3 `house3C` · Ruined cottage `ruinHouse` · Ruined townhouse `ruinHouse2` · Ruined city block `ruinHouse3` · Ruined Moon home `moonRuinHouse`
- **Pictures (tools/city-ladder/sprites.py):** Glass tower 1 `house4` · Glass tower 2 `house4B`
- **Pictures (tools/moon_town_sprites.py):** Moon home 1 `moonHouse` · Moon home 2 `moonHouseB` · Moon home 3 `moonHouseC` · Moon townhouse 1 `moonHouse2` · Moon townhouse 2 `moonHouse2B` · Moon city block 1 `moonHouse3` · Moon city block 2 `moonHouse3B`
- **Pictures (tools/world_sprites.py):** Aries home 1 `ariesHouse` · Aries home 2 `ariesHouseB` · Aries home 3 `ariesHouseC` · Aries townhouse 1 `ariesHouse2` · Aries townhouse 2 `ariesHouse2B` · Ruined Aries home `ariesRuinHouse` · Vulcan home 1 `vulcanHouse` · Vulcan home 2 `vulcanHouseB` · Vulcan home 3 `vulcanHouseC` · Vulcan townhouse 1 `vulcanHouse2` · Vulcan townhouse 2 `vulcanHouse2B` · Ruined Vulcan home `vulcanRuinHouse` · Athena home 1 `athenaHouse` · Athena home 2 `athenaHouseB` · Athena home 3 `athenaHouseC` · Athena townhouse 1 `athenaHouse2` · Athena townhouse 2 `athenaHouse2B` · Ruined Athena home `athenaRuinHouse` · Hermes home 1 `hermesHouse` · Hermes home 2 `hermesHouseB` · Hermes home 3 `hermesHouseC` · Hermes townhouse 1 `hermesHouse2` · Hermes townhouse 2 `hermesHouse2B` · Ruined Hermes home `hermesRuinHouse` · Hephaestus home 1 `hephaestusHouse` · Hephaestus home 2 `hephaestusHouseB` · Hephaestus home 3 `hephaestusHouseC` · Hephaestus townhouse 1 `hephaestusHouse2` · Hephaestus townhouse 2 `hephaestusHouse2B` · Ruined Hephaestus home `hephaestusRuinHouse` · Triton home 1 `tritonHouse` · Triton home 2 `tritonHouseB` · Triton home 3 `tritonHouseC` · Triton townhouse 1 `tritonHouse2` · Triton townhouse 2 `tritonHouse2B` · Ruined Triton home `tritonRuinHouse` · Amphitrite home 1 `amphitriteHouse` · Amphitrite home 2 `amphitriteHouseB` · Amphitrite home 3 `amphitriteHouseC` · Amphitrite townhouse 1 `amphitriteHouse2` · Amphitrite townhouse 2 `amphitriteHouse2B` · Ruined Amphitrite home `amphitriteRuinHouse`
- **Drawing:** pictures.js: `lookOf`, `ruinHouseLook`, `drawSettlementDetail`
- **Note:** To add another look: the PNG, a SHAPES entry, its name in sprites.json, and its name in HOUSE_SETS. Those of worlds beyond the Moon are recoloured from the Moon ones by tools/world_sprites.py.

<a id="trees"></a>
## Trees

Forest, worked by logger's cabins for wood.

- **Pictures (tools/pixel_sprites.py):** Icon `tree` · Tree 1 `treeA` · Tree 2 `treeB` · Tree 3 `treeC` · Tree 4 `treeD`
- **Drawing:** ground.js: `drawDepositsDetail`
- **Settings:** `CFG.prodPerTile`
- **Note:** Drawn thousands of times on screen, so a new look here changes the whole map.

<a id="stone"></a>
## Stone

Worked by miner's camps and mining rigs.

- **Pictures (tools/pixel_sprites.py):** Icon `rock` · Rock 1 `rockA` · Rock 2 `rockB` · Rock 3 `rockC`
- **Drawing:** ground.js: `drawDepositsDetail`
- **Settings:** `CFG.prodPerTile`, `WORLDS.moon.ores.stone`

<a id="iron"></a>
## Iron ore

Worked by miner's camps and mining rigs.

- **Pictures (tools/pixel_sprites.py):** Icon `ore` · Ore 1 `oreA` · Ore 2 `oreB` · Ore 3 `oreC`
- **Drawing:** ground.js: `drawDepositsDetail`
- **Settings:** `CFG.prodPerTile`, `WORLDS.moon.ores.iron`

<a id="uranium"></a>
## Uranium

Green crystals in dark rock. Fuel for nuclear plants and bombs.

- **Drawn looks:** Icon `uranium`
- **Drawing:** ground.js: `drawDepositsDetail`, `drawUraniumGlow`
- **Settings:** `CFG.prodPerTile`, `WORLDS.moon.ores.uranium`
- **Note:** The green glow on the map is drawn by code.

<a id="helium"></a>
## Helium-3

Glittering dust on the Moon and every other world but home. Fuel for fusion plants and the warship.

- **Drawn looks:** Icon `helium`
- **Drawing:** ground.js: `drawDepositsDetail`, `heliumGlitter`
- **Settings:** `CFG.prodPerTile`, `WORLDS.moon.ores.helium`
- **Note:** The glitter on the map is drawn by code.

<a id="blasts"></a>
## Explosions

Shell and missile hits, shots brought down in the air, and the mark they leave.

- **Pictures (tools/pixel_sprites.py):** Shell hit `blastS` · Missile hit `blastM` · Shot down in the air `blastA` · Scorch mark `scorch`
- **Drawing:** pictures.js: `drawFx` · weapons.js: `drawMissiles`, `drawMushroom`, `drawNovas`
- **Settings:** `CFG.weapons`
- **Note:** Mushroom clouds and fusion blasts have no picture here: code draws them (drawMushroom, drawNovas).

<a id="icons"></a>
## Icons

Small pictures in the top bar, on cards and in prices.

- **Pictures (tools/pixel_sprites.py):** People `person` · Power `bolt` · Wood `log` · Rocket fuel `fuel`
- **Drawing:** interface.js: `iconFill`
- **Note:** Stone, iron, uranium and helium-3 use the icon on their own page under Deposits.

## All settings

The top-level keys of `CFG`, besides `buildings` (that is `ITEMS`; `weapons` is `WEAPONS`). The comment above each in `config.js` explains it.

`continentScale`, `climateScale`, `iceWall`, `poles`, `waterFraction`, `mountainShare`, `desertShare`, `startPeople`, `startRadius`, `landCap`, `settlement`, `startResources`, `expeditionKit`, `vehicles`, `supply`, `growthRate`, `growthBase`, `growthSupplies`, `workshop`, `industry`, `tileCost`, `pushWorkPerSec`, `fieldSupply`, `collectorReach`, `roadMax`, `roadLinks`, `truckSpeed`, `storage`, `prodPerTile`, `weapons`, `rocket`, `warship`, `power`, `charcoalSmoke`, `hp`, `underFire`, `cityHp`, `airDefense`, `turret`, `mortarReserve`, `spaceShot`, `bridge`, `wall`, `trainSpeed`, `shipSpeed`, `expeditionSpeed`, `drive`, `outpostRadius`, `settleGap`, `joinReach`, `orderMax`, `routeReach`, `railReach`, `railPerTile`, `sun`, `planets`, `tickHz`, `zoomMin`, `zoomMax`, `startZoom`, `detailZoom`, `cityZoom`
