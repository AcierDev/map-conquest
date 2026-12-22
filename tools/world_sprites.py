"""The pictures of the worlds beyond the Moon: the Moon's own, with the grey Moon dust turned to each world's colour (rust, purple
basalt, blue ice, pale gold, old bronze, deep blue, coral). Nothing is drawn here, so run it again after changing a Moon picture. The game uses them on worlds whose sheet
has `dusty` in its look (prototype/world-sheets.js).

    python tools/world_sprites.py                # every one: moonRig.png -> ariesRig.png, vulcanRig.png ...
    python tools/world_sprites.py vulcan         # one world's
    python tools/world_sprites.py vulcan Rig     # only these of it

The glass domes of a capital are the Moon's unchanged; each world's great city (Settle5) has a dome of its own colour, to tell it
apart: Ariopolis's is amber, Vulcanopolis's crimson.
Dust is the only warm grey in the Moon's pictures (metal and glass are cool greys), which is how it is told apart.
"""
import sys
from pathlib import Path
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / 'prototype' / 'sprites'
NAMES = ['Settle1', 'Settle2', 'Settle3', 'Settle5', 'Settlement', 'House', 'HouseB', 'HouseC', 'House2', 'House2B',
         'Ruin1', 'Ruin2', 'Ruin3', 'Ruin4', 'Ruin5', 'RuinHouse', 'Rig', 'Station', 'StationHouse',
         'Solar', 'Nuclear', 'Fusion', 'Mortar', 'Turret', 'Airdef', 'Silo', 'Drill']


def rust(light):
    return min(255, round(light * 0.93 + 46)), round(light * 0.82 - 2), round(light * 0.70 - 16)


def basalt(light):
    return round(light * 0.70 + 22), round(light * 0.60 + 10), round(light * 0.78 + 24)


def ice(light):
    return round(light * 0.62 + 10), min(255, round(light * 0.84 + 34)), min(255, round(light * 0.84 + 46))


def gold(light):
    return min(255, round(light * 0.98 + 26)), min(255, round(light * 0.90 + 12)), round(light * 0.66 + 2)


def bronze(light):
    return round(light * 0.58 + 4), min(255, round(light * 0.80 + 10)), round(light * 0.62 + 6)


def navy(light):
    return round(light * 0.44 + 6), round(light * 0.54 + 10), min(255, round(light * 0.96 + 24))


def coral(light):
    return min(255, round(light * 0.92 + 40)), round(light * 0.60 + 6), round(light * 0.58 + 6)


def amber(r, g, b):
    return b, round(g * 0.9), r


def crimson(r, g, b):
    return b, round(r * 0.75), round(g * 0.62)


WORLDS = {  # its dust, the glass of its great city, and the Moon pictures it has no use for
    'aries': (rust, amber, []),
    'vulcan': (basalt, crimson, ['Drill']),
    'athena': (ice, None, ['Settle5', 'Ruin5']),   # (a small moon has no great city)
    'hermes': (gold, None, ['Settle5', 'Ruin5', 'Drill']),
    'hephaestus': (bronze, None, ['Settle5', 'Ruin5', 'Drill']),
    'triton': (navy, None, ['Settle5', 'Ruin5']),
    'amphitrite': (coral, None, ['Settle5', 'Ruin5']),
}


CRATE = {(0xa4, 0xad, 0x93), (0x7d, 0x87, 0x69), (0x59, 0x61, 0x4c)}   # the nuclear plant's worn paint (NUKE_CRATE in moon_town_sprites.py): half that world's dust


def recolour(c, dust, glass):
    r, g, b, a = c
    if (r, g, b) in CRATE and a > 8:
        return (*(round(p * 0.5 + q * 0.5) for p, q in zip((r, g, b), dust((r * 3 + g * 5 + b * 2) / 10))), a)
    if glass and b - r > 12:
        r, g, b = glass(r, g, b)
    light = (r * 3 + g * 5 + b * 2) / 10
    if a < 8 or not (r >= g >= b and 4 <= r - b <= 30 and light > 62):
        return r, g, b, a
    return (*dust(light), a)


for world in sys.argv[1:2] or WORLDS:
    dust, glass, no = WORLDS[world]
    for name in sys.argv[2:] or [n for n in NAMES if n not in no]:
        im = Image.open(OUT / f'moon{name}.png').convert('RGBA')
        old = list(im.getdata())
        new = [recolour(c, dust, glass if name in ('Settle5', 'Ruin5') else None) for c in old]
        im.putdata(new)
        im.save(OUT / f'{world}{name}.png', optimize=True)
        print(f'{world}{name}.png: {sum(p != q for p, q in zip(old, new))} of {sum(c[3] > 8 for c in old)} pixels are dust')
