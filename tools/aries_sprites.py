"""The Aries pictures: the Moon's own, with the grey Moon dust turned to rust. Nothing is drawn here, so run it again after
changing a Moon picture. Which ones the game uses there: the `aries` pictures in prototype/items.js.

    python tools/aries_sprites.py            # every one: moonRig.png -> ariesRig.png ...
    python tools/aries_sprites.py Rig Ruin1  # only these

The glass domes of a capital are the Moon's unchanged; Ariopolis's great dome (Settle5) is tinted amber, to tell the two cities apart.
Dust is the only warm grey in the Moon's pictures (metal and glass are cool greys), which is how it is told apart.
"""
import sys
from pathlib import Path
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / 'prototype' / 'sprites'
NAMES = ['Settle1', 'Settle2', 'Settle3', 'Settle5', 'Settlement', 'House', 'HouseB', 'HouseC', 'House2', 'House2B',
         'Ruin1', 'Ruin2', 'Ruin3', 'Ruin4', 'Ruin5', 'RuinHouse', 'Rig', 'Station', 'StationHouse',
         'Solar', 'Nuclear', 'Fusion', 'Mortar', 'Turret', 'Airdef', 'Silo', 'Drill']


def rust(c):
    r, g, b, a = c
    light = (r * 3 + g * 5 + b * 2) / 10
    if a < 8 or not (r >= g >= b and 4 <= r - b <= 30 and light > 62):
        return c
    return (min(255, round(light * 0.93 + 46)), round(light * 0.82 - 2), round(light * 0.70 - 16), a)


def amber(c):
    r, g, b, a = c
    return (b, round(g * 0.9), r, a) if b - r > 12 else c


for name in sys.argv[1:] or NAMES:
    im = Image.open(OUT / f'moon{name}.png').convert('RGBA')
    old = list(im.getdata())
    new = [rust(amber(c) if name in ('Settle5', 'Ruin5') else c) for c in old]
    im.putdata(new)
    im.save(OUT / f'aries{name}.png', optimize=True)
    print(f'aries{name}.png: {sum(p != q for p, q in zip(old, new))} of {sum(c[3] > 8 for c in old)} pixels are dust')
