"""Draws the charcoal power plant (the brick works) and saves it to prototype/sprites/charcoal.png.

    python tools/charcoal_sprite.py

It is 112x112 pixels, drawn at the same pixel size as the wood burner (32 pixels to 1.25 tiles), so it stands about
4.4 tiles across: five brick stacks over a sawtooth-roofed kiln hall, five glowing kiln doors, a log pile on the
left and a charcoal heap on the right. The picture's centre is the plant's tile; its ground line is 38 pixels
below (1.5 tiles: the bottom of the 3 x 3 tiles it keeps clear), so the stacks rise high above the tile.

The smoke's mouths and the doors' glow are drawn live in pictures.js (CHARCOAL), at the same pixel positions.
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'prototype' / 'sprites' / 'charcoal.png'
S, OX = 112, 1                                     # canvas size; the 110-wide drawing starts 1 pixel in
OUTLINE = '#2a1f1a'


def rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) + (255,)


def draw():
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    px = img.load()

    def R(x, y, w, h, c):
        c = rgb(c)
        for yy in range(round(y), round(y) + round(h)):
            for xx in range(round(x) + OX, round(x) + OX + round(w)):
                if 0 <= xx < S and 0 <= yy < S:
                    px[xx, yy] = c

    def P(x, y, c):
        R(x, y, 1, 1, c)

    brick, lit, dk, soot = '#8a5a44', '#a8705a', '#6b4535', '#3a2c26'
    for x, top in [(24, 14), (38, 8), (52, 3), (66, 9), (80, 15)]:   # the five stacks
        R(x, top, 6, 60, brick); R(x, top, 1, 60, lit); R(x + 5, top, 1, 60, dk)
        for y in range(top + 8, 54, 9):
            R(x, y, 6, 1, dk)
        R(x, top, 6, 5, soot); R(x - 1, top - 2, 8, 2, '#4c535b'); R(x - 1, top - 2, 8, 1, '#7d858f')
    for i in range(5):                                                # the sawtooth roof, glass to the north
        x0 = 18 + i * 15
        for c in range(15):
            if x0 + c >= 92:
                break
            top = 44 + round(c * 11 / 14)
            R(x0 + c, top, 1, 56 - top, '#7d858f'); P(x0 + c, top, '#b3b9be')
        R(x0, 44, 2, 12, '#4d6f96'); R(x0, 44, 1, 12, '#7099c4')
    R(17, 55, 76, 2, '#4c535b')
    R(18, 57, 74, 37, brick); R(18, 57, 74, 1, lit); R(89, 57, 3, 37, dk)   # the kiln hall
    for y in range(60, 94, 4):
        R(18, y, 71, 1, dk)
        for x in range(20 + ((y >> 2) % 2) * 3, 89, 6):
            P(x, y + 2, dk)
    for x in [24, 38, 52, 66, 80]:                                    # the kiln doors, fire inside
        R(x - 1, 77, 9, 1, lit); R(x, 78, 7, 16, '#1d2126')
        R(x + 1, 85, 5, 9, '#9e2a30'); R(x + 2, 87, 3, 7, '#e0a93a'); P(x + 3, 90, '#f2d98a')
    for r, n in enumerate([4, 3, 2, 1]):                              # the log pile
        for k in range(n):
            x, y = 1 + r * 2 + k * 4, 90 - r * 4
            R(x, y, 4, 4, '#a0683e'); R(x + 1, y + 1, 2, 2, '#e3c58d'); P(x + 3, y + 3, '#6b4a2b')
    for r in range(9):                                                # the charcoal heap
        R(100 - (9 - r), 93 - r, 2 * (9 - r), 1, '#1d2126')
    for x, y in [(96, 90), (101, 88), (104, 92), (99, 92)]:
        P(x, y, '#4c535b')

    solid = {(x, y) for y in range(S) for x in range(S) if px[x, y][3]}
    k = rgb(OUTLINE)
    for x, y in list(solid):
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            q = (x + dx, y + dy)
            if q not in solid and 0 <= q[0] < S and 0 <= q[1] < S:
                px[q] = k
    return img


SPRITES = {'charcoal': draw}

if __name__ == '__main__':
    draw().save(OUT)
    print('wrote', OUT.relative_to(ROOT))
