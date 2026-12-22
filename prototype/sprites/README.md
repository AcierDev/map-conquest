# Pixel-art sprites

Any object in the game can wear a pixel-art skin in place of its drawn shape.

1. Draw a square PNG with a transparent background. 32×32 is a good size; 16×16 and 48×48 also work.
2. Save it here, named after the object, for example `settle1.png`.
3. Add the name to `sprites.json`, for example `["boat", "settle1"]`.
   A new name also has to be used somewhere: for a building or vehicle, under `pictures` in its entry in `../items.js`, which says
   where each picture goes (card, map, ruin), world by world.
4. Reload the game. Your art replaces the shape on the map, in the build bar and in the build menu.

To go back to the drawn shape, take the name out of `sprites.json`.

Every PNG here except `boat.png` is drawn by `tools/pixel_sprites.py`, one short function per sprite.
Run `python tools/pixel_sprites.py --preview` to redraw them all, or name some (`... rig silo`) to redraw only those.
Running it overwrites those PNGs, so if you hand-paint one, take its name out of the script's `SPRITES` list first.

The `moon...` pictures come from `tools/moon_town_sprites.py` and `tools/pixel_sprites.py`. The `aries...` and `vulcan...` ones are those with other colours: after changing one,
run `python tools/world_sprites.py`.

## Tips

- Leave a margin of about 3 pixels on each side of a 32×32 image (10%). The drawn shapes leave the same gap, so your art comes out the same size.
- Light comes from the top left. Put the bright side on the upper left and the shadow on the lower right, as the drawn shapes do.
- Stick to one palette for everything (pick one at lospec.com/palette-list) so all the objects look like one game.
- Pixels stay hard-edged when the game scales them up, so you don't need to draw large versions.
- If a name in `sprites.json` doesn't match an object, or its PNG is missing, the game keeps the drawn shape and logs a warning in the browser console (F12).

## Names

| Group | Names |
|---|---|
| Settlements (by level) | `settle1` `township` `settle2` `borough` `city` `grandCity` `cityMetro` `supercity` `cityMega` `hypercity` `ultracity` `cityMegalo` `titanopolis` `gigalopolis` `teralopolis` `ecumenopolis` (tools/city-ladder/sprites.py, tools/city_sprites.py) `settlement` (build-menu icon) |
| Houses round a settlement (the game picks a look per spot) | cottages `house` `houseB` `houseC` `houseD` · townhouses `house2` `house2B` `house2C` · city blocks `house3` `house3B` `house3C` · glass towers (36 px) `house4` `house4B` |
| Effects: frame strips, one row of square frames (not listed in `sprites.json`; loaded if present) | `blastS` shell · `blastM` missile · `blastA` air burst · `scorch` |
| Buildings (`portHouse`, `stationHouse`: what a port and a station are drawn with on the map; `port` and `station` are their icons) | `station` `stationHouse` `port` `portHouse` `burner` `rig` `solar` `cabin` `camp` `drill` `pad` `silo` |
| Defence | `turret` `airdef` `mortar` (build-menu icons) |
| Defence on the map: a fixed base and a top that turns to aim (drawn pointing right) | `turretBase` `turretGun` `mortarBase` `mortarTube` `airdefBase` `airdefTop` |
| Vehicles | `boat` `truck` `ship` `engine` `wagon` `rocket` |
| Trees | `treeA` `treeB` `treeC` `treeD` `tree` (icon) |
| Stone | `rockA` `rockB` `rockC` `rock` (icon) |
| Iron ore | `oreA` `oreB` `oreC` `ore` (icon) |
| Icons | `person` `bolt` `log` (wood) `fuel` |

Trees, stone and ore are drawn thousands of times on screen, so a skin for those changes the look of the whole map.

## Angle skins (vehicles)

`angles/truck.png`, `boat.png`, `ship.png`, `engine.png`, `wagon.png` (empty) and `wagonFull.png` (loaded) are strips of
24 square frames, one per 15° of heading on the screen, starting facing right and turning clockwise (down, left,
up). The game works out the step from the strip's width. The game shows the frame nearest the way a vehicle is heading. They're drawn by `tools/vehicle_angles.py`
from small block models (`python tools/vehicle_angles.py --sheet` also writes a preview sheet). Without a strip the
vehicle falls back to its one-view sprite above.
