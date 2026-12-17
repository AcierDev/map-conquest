"""The rocket (the Steel Ship) and its launch pad, drawn at 64x64 (twice the detail of the 32x32 sprites) and saved to prototype/sprites/.

    python tools/rocket_sprites.py              # rocket.png, padDeck.png and the pad.png icon
    python tools/rocket_sprites.py --preview    # also 6x previews in tools/previews/

Both share one 64-pixel box: the rocket stands in the middle of it with its engines at y=55, right where it stands on
the pad's deck, so the game draws the deck, then the rocket in the same box, and the rocket lifts straight off it.
The gantry's two arms aren't in the deck: the game draws them, so they can swing back when the rocket leaves.
"""
import sys
from pathlib import Path
from PIL import Image
import pixel_sprites as ps

ps.N = 64
S = ps.Sprite
OUT = ps.OUT
PREVIEW = ps.PREVIEW


def body(s, y0, y1, hw, pal, cx=32):
    """A round body seen from the side, rows y0..y1: half-width hw (a number, or a function of the row),
    shaded as a cylinder, lit on the left."""
    for y in range(y0, y1 + 1):
        r = hw(y) if callable(hw) else hw
        if r <= 0.3:
            continue
        xl, xr = round(cx - r), round(cx + r) - 1
        for x in range(xl, xr + 1):
            t = (x - xl + 0.5) / (xr - xl + 1)
            s.px(x, y, pal[0] if t < 0.3 else pal[2] if t > 0.7 else pal[1])


STEEL = ('#eef1f3', '#c9ced3', '#8d949c')     # stainless steel: lit, mid, shade
DARK = ('#7d858f', '#4c535b', '#1d2126')
RING = ('#d4d9dd', '#aeb5bc', '#757c84')


def steel_ship(s):
    """The Steel Ship: a tall stainless-steel two-stage stack (after a well-known steel rocket). The ship on top has a
    rounded nose, dark heat-shield tiles down its left side and two pairs of flaps; under a dark hot-staging ring
    the booster has weld rings, four grid fins near its top and a skirt over a ring of engines at y=55."""
    cx = 32
    # flaps on the ship, either side (drawn first: the body overlaps their roots)
    for top, bot, out in ((5, 10, 3), (15, 21, 4)):
        for y in range(top, bot + 1):
            k = out if y > top else out - 1
            s.rect(cx - 5 - k, y, k, 1, DARK[1]); s.rect(cx + 5, y, k, 1, DARK[2])
    body(s, 0, 7, lambda y: 5 * ((y + 1) / 8) ** 0.55, STEEL)            # the nose
    body(s, 8, 21, 5, STEEL)                                               # the ship
    for y in range(4, 22):                                                 # heat-shield tiles down its left side
        for x in range(cx - 5, cx - 2):
            if s.g[y][x]:
                s.px(x, y, '#2f333a' if (x + y) % 2 else '#3c414a')
    body(s, 22, 23, 5, DARK)                                               # hot-staging ring, glowing vents
    for k in (-4, -2, 0, 2):
        s.px(cx + k, 22, '#f2a43c')
    body(s, 24, 52, 5, STEEL)                                              # the booster
    for y in (31, 38, 45):
        body(s, y, y, 5, RING)                                             # weld rings
    for x0 in (cx - 8, cx + 5):                                            # grid fins
        s.rect(x0, 25, 3, 3, DARK[1]); s.px(x0 + 1, 26, DARK[2])
    body(s, 53, 54, 5, DARK)                                               # engine skirt
    for k in (-4, -2, 0, 2):                                               # a row of engine bells
        s.rect(cx + k, 55, 2, 1, DARK[2])


def old_rocket_body(s, nose=('#d64045', '#9e2a30')):
    """A tall two-stage rocket with two strap-on boosters: white, red nose, black roll stripes, finned boosters."""
    lit, mid, shade = '#f6f8f9', 'e', 'E'
    # the boosters, either side of the core (drawn first, the core overlaps them)
    for bx in (22, 37):
        s.rect(bx, 26, 5, 26, mid); s.rect(bx, 26, 1, 26, lit); s.rect(bx + 3, 26, 2, 26, shade)
        for row in range(4):                                             # pointed nose
            s.rect(bx + row // 2, 25 - row, 5 - (row // 2) * 2, 1, nose[0] if row < 3 else nose[1])
        s.rect(bx, 40, 5, 1, 'n')                                          # seam
        s.rect(bx, 46, 5, 2, nose[1])                                      # red band
        s.rect(bx + 1, 52, 3, 2, 'n'); s.rect(bx, 54, 5, 1, 'm')           # small bell
    # outer fins on the boosters
    for y in range(44, 54):
        k = (y - 44) // 3
        s.rect(21 - k, y, k + 1, 1, nose[0]); s.rect(42, y, k + 1, 1, nose[1])
    # the core: a tall white body, lit on the left
    s.rect(28, 10, 8, 42, mid); s.rect(28, 10, 2, 42, lit); s.rect(34, 10, 2, 42, shade)
    for row in range(9):                                                   # long red nose cone
        w = max(1, 8 - (row * 7) // 8)
        x0 = 28 + (8 - w) // 2
        for x in range(x0, x0 + w):
            s.px(x, 9 - row, nose[0] if x < 33 else nose[1])
    s.px(32, 0, 'n'); s.px(31, 0, 'n')                                     # tip
    s.rect(30, 14, 4, 3, 'B'); s.rect(30, 14, 2, 1, '#bfe9fb'); s.rect(30, 14, 4, 3, 'B'); s.px(30, 14, '#bfe9fb')   # window
    for y in (20, 21):                                                     # black-and-white roll pattern
        for x in range(28, 36):
            if ((x - 28) // 2 + (y - 20)) % 2 == 0:
                s.px(x, y, 'k')
    s.rect(28, 30, 8, 1, 'n')                                              # stage seam
    s.rect(28, 31, 8, 1, '#c2c8cd')
    s.rect(29, 36, 1, 10, '#c2c8cd')                                       # a panel line
    for y in range(32, 46, 3):                                             # small gold flag patch
        pass
    s.rect(31, 34, 3, 2, 'Y'); s.px(31, 34, '#f7dd8a')
    s.rect(28, 47, 8, 2, nose[1])                                          # red band low on the core
    # the main engine: a wide dark bell, lit on its left
    s.rect(29, 52, 6, 1, 'n'); s.rect(28, 53, 8, 2, 'n'); s.rect(28, 53, 2, 2, 'm')
    s.rect(27, 55, 10, 1, 'n'); s.rect(27, 55, 2, 1, 'm')


def rocket():
    s = S()
    steel_ship(s)
    s.outline()
    s.sh = set()
    return s.image()


def deck(s):
    """The pad without its rocket: a concrete deck over a flame trench, a lattice gantry on the left, fuel tanks on the right."""
    conc, conc_lit, conc_dk = '#a7aeb4', '#c9ced3', '#7d858f'
    # the deck: a broad slab seen from a little above, its top lit
    s.rect(4, 52, 56, 8, conc); s.rect(4, 52, 56, 2, conc_lit); s.rect(4, 59, 56, 1, conc_dk)
    for x in range(4, 60, 8):                                              # slab joints
        s.rect(x, 54, 1, 5, conc_dk)
    # the flame trench: a dark slot under the rocket, scorched round its lip
    s.rect(24, 55, 16, 5, 'k'); s.rect(23, 55, 1, 5, '#3a3a3a'); s.rect(40, 55, 1, 5, '#3a3a3a')
    s.rect(24, 54, 16, 1, '#5a4a40'); s.rect(26, 59, 12, 1, '#2a1f1a')
    # hazard stripes along the front edge
    for x in range(4, 60):
        s.px(x, 60, 'Y' if (x // 3) % 2 == 0 else 'k')
        s.px(x, 61, 'Y' if ((x + 1) // 3) % 2 == 0 else 'k')
    # the gantry: a tall lattice tower on the left, braced, with a red light on top
    s.rect(9, 8, 2, 44, 'n'); s.rect(16, 8, 2, 44, 'n')
    for y in range(10, 50, 6):
        s.line(10, y, 16, y + 5, 'm'); s.line(16, y, 10, y + 5, 'm'); s.rect(9, y, 9, 1, 'n')
    s.rect(8, 6, 11, 2, 'n'); s.rect(8, 6, 11, 1, 'm')                     # top platform
    s.rect(12, 2, 2, 4, 'n'); s.rect(12, 1, 2, 2, 'x'); s.px(12, 1, '#ff9a8a')   # mast and warning light
    s.rect(18, 22, 3, 3, 'n'); s.rect(18, 34, 3, 3, 'n')                  # the arms' hinges (the game draws the arms)
    # the fuel farm on the right: two white tanks with blue bands, piped to the deck
    for tx, top in ((46, 34), (53, 38)):
        s.rect(tx, top, 7, 52 - top, 'e'); s.rect(tx, top, 1, 52 - top, '#f6f8f9'); s.rect(tx + 5, top, 2, 52 - top, 'E')
        s.rect(tx + 1, top - 1, 5, 1, 'e'); s.rect(tx + 2, top - 2, 3, 1, 'E')   # domed top
        s.rect(tx, top + 6, 7, 2, 'B'); s.px(tx, top + 6, '#bfe9fb')
    s.rect(40, 49, 6, 2, 'm'); s.rect(40, 49, 6, 1, 'M')                  # the fuel line to the rocket
    s.rect(44, 46, 2, 3, 'm')


def padDeck():
    s = S()
    deck(s)
    s.outline()
    return s.image(shadow=(32, 60, 30))


def pad():
    """Build-menu and far-view icon: the deck with its rocket standing on it and the arms reaching it."""
    s = S()
    deck(s)
    steel_ship(s)
    s.rect(21, 23, 6, 1, 'm'); s.rect(21, 35, 6, 1, 'm')
    s.outline()
    return s.image(shadow=(32, 60, 30))


SPRITES = {'rocket': rocket, 'padDeck': padDeck, 'pad': pad}

if __name__ == '__main__':
    preview = '--preview' in sys.argv
    for name, fn in SPRITES.items():
        img = fn()
        img.save(OUT / f'{name}.png')
        if preview:
            PREVIEW.mkdir(parents=True, exist_ok=True)
            bg = Image.new('RGBA', img.size, (140, 176, 110, 255))
            bg.alpha_composite(img)
            bg.resize((img.width * 6, img.height * 6), Image.NEAREST).save(PREVIEW / f'{name}.png')
        print('wrote', name)
