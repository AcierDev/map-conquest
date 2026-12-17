"""Lunar settlement skins: the town centre (4 levels), the houses round it and the mining rig, for colonies on
the Moon. The chosen style is A, regolith domes; B and C stay here for the mock-up.

    python tools/moon_town_sprites.py            # moonSettle1-4, moonHouse*, moonRig into prototype/sprites/
    python tools/moon_town_sprites.py --preview  # also a 5x sheet and a colony on Moon ground in tools/previews/
    python tools/moon_town_sprites.py --mock     # the three style directions side by side, in tools/previews/

Same 32x32 front-on style as pixel_sprites.py (dark outline, light from the left, flat ground shadow).
"""
import sys
import random
from pathlib import Path
from PIL import Image, ImageDraw
import pixel_sprites as ps

S = ps.Sprite
PREVIEW = ps.PREVIEW

# ---------------------------------------------------------------- shared pieces

def dome(s, cx, base, rx, ry, lit, mid, shade, hi=None):
    """A front-on dome: lit on the left, shaded on the right, a glint near the top left."""
    for dy in range(ry + 1):
        hw = rx * max(0.0, 1 - (dy / (ry + 0.5)) ** 2) ** 0.5
        l, r = round(cx - hw), round(cx + hw)
        for x in range(l, r):
            t = (x - cx) / max(hw, 1)
            s.px(x, base - dy, lit if t < -0.35 else shade if t > 0.4 else mid)
    if hi:
        s.px(round(cx - rx * 0.45), base - round(ry * 0.65), hi)


def speckle(s, cx, base, rx, ry, c, seed, p=0.18):
    """Regolith piled on a dome: scattered darker grains, only on the dome itself."""
    rnd = random.Random(seed)
    for dy in range(1, ry):
        hw = rx * max(0.0, 1 - (dy / (ry + 0.5)) ** 2) ** 0.5
        for x in range(round(cx - hw) + 1, round(cx + hw) - 1):
            if rnd.random() < p:
                s.px(x, base - dy, c)


def drum(s, x, top, base, w, lit, mid, shade, seams=(), win=None, win_step=3):
    """A standing cylinder: lit left column, shaded right, ring seams, rows of windows."""
    s.rect(x, top, w, base - top + 1, mid)
    s.rect(x, top, 1, base - top + 1, lit)
    s.rect(x + w - 2, top, 2, base - top + 1, shade)
    for y in seams:
        s.rect(x, y, w, 1, shade)
    if win:
        for y in range(top + 2, base - 1, win_step):
            for xx in range(x + 2, x + w - 2, 2):
                s.px(xx, y, win)


def capsule(s, x, y, w, h, lit, mid, shade):
    """A module lying on its side: rounded ends, lit top row, shaded underside."""
    s.rect(x + 1, y, w - 2, h, mid)
    s.rect(x, y + 1, w, h - 2, mid)
    s.rect(x + 1, y, w - 2, 1, lit)
    s.rect(x + 1, y + h - 1, w - 2, 1, shade)
    s.rect(x + w - 1, y + 1, 1, h - 2, shade)


def tube(s, x0, x1, y, c='#9aa1a8', c2='#6b727a'):
    """A pressurised walkway between two buildings."""
    s.rect(x0, y, x1 - x0, 2, c); s.rect(x0, y + 1, x1 - x0, 1, c2)


def mast(s, x, top, base, light='x'):
    s.rect(x, top, 1, base - top, 'm'); s.px(x, top - 1, light)


def panel(s, x, y, w, h):
    """A small solar panel on a post."""
    s.rect(x, y, w, h, '#1d3e78')
    for xx in range(x + 1, x + w, 2):
        s.rect(xx, y, 1, h, '#2f5aa8')
    s.rect(x, y, w, 1, '#6f93cf')
    s.rect(x + w // 2, y + h, 1, 2, 'n')


def finish(s, shadow=(16, 29, 12)):
    s.outline()
    return s.image(shadow=shadow)


# ---------------------------------------------------------------- A: regolith domes
# Habitats buried under heaps of moon dust for shielding: low grey domes, porthole windows glowing warm,
# little airlock porches. Bigger towns add drum towers, and a capital sits under one great glass dome.
RG = ('#d8d4cb', '#b3ada2', '#86817a', '#ecebe6')        # lit, mid, shade, glint
GRAIN = '#9a958b'


def a_hab(s, cx, base, rx, ry, seed, door=True):
    s.rect(cx - rx - 1, base, 2 * rx + 2, 1, '#77736c')          # dust piled round its foot
    dome(s, cx, base, rx, ry, *RG)
    speckle(s, cx, base, rx, ry, GRAIN, seed)
    s.px(cx - rx // 3, base - ry // 2, 'y')
    if rx >= 6:
        s.px(cx + rx // 3, base - ry // 2, 'y')
    if door:                                                   # airlock porch on the front
        s.rect(cx - 1, base - 2, 3, 3, '#7d858f'); s.rect(cx, base - 1, 1, 2, 'd')


# Glass domes, from Metropolis up: blue-tinted glass on a dust berm, small lit domes and a little green inside, two
# ribs and a long glint.
GLASS = ('#7fb0cb', '#5f8fab', '#44708c')


def a_glass(s, cx, base, rx, ry, seed, inside=1):
    s.rect(cx - rx - 1, base, 2 * rx + 2, 1, '#77736c')
    dome(s, cx, base, rx, ry, *GLASS)
    rnd = random.Random(seed)
    n = inside if rx >= 8 else 1
    for k in range(n):                                          # little white domes inside, lit windows
        ix = cx if n == 1 else cx - rx // 2 + k * (rx // max(1, n - 1))
        r = max(2, rx // 3 + (1 if k == n // 2 else 0))
        dome(s, ix, base - 1, r, max(2, r - 1), '#eef0ee', '#cfd3d0', '#a3a8a6')
        s.px(ix, base - 1, 'y')
        if r >= 3:
            s.px(ix - 1, base - 2, 'y')
    s.rect(cx - rx + 1, base, 2 * rx - 2, 1, '#3f7a35')            # green along the floor
    for x in range(cx - rx + 2, cx + rx - 2, 3):
        if rnd.random() < 0.6:
            s.px(x, base - 1, '#56963f')
    for dx in (-(rx // 2), rx // 2):                            # ribs
        for dy in range(1, ry):
            hw = rx * max(0.0, 1 - (dy / (ry + 0.5)) ** 2) ** 0.5
            if abs(dx) < hw - 0.5 and s.g[base - dy][cx + dx] in GLASS:
                s.px(cx + dx, base - dy, '#a9d4ea')
    for dy in range(ry // 3, ry - 1):                           # the glint
        hw = rx * max(0.0, 1 - (dy / (ry + 0.5)) ** 2) ** 0.5
        x = round(cx - hw * 0.75)
        if s.g[base - dy][x] in GLASS:
            s.px(x, base - dy, '#d8f1fb')


def a_house():
    s = S(); a_hab(s, 16, 26, 9, 7, 1); return finish(s)


def a_house2():
    s = S()
    a_hab(s, 10, 26, 7, 6, 2, door=False)
    a_hab(s, 21, 26, 8, 8, 3)
    panel(s, 3, 18, 5, 2)
    return finish(s)


def a_house3():
    s = S(); a_glass(s, 16, 26, 10, 9, 31); return finish(s)


def a_settle1():
    s = S()
    mast(s, 22, 6, 16)
    a_hab(s, 15, 26, 11, 10, 6)
    return finish(s)


def a_settle2():
    s = S()
    tube(s, 6, 26, 23)
    a_hab(s, 6, 26, 6, 5, 7, door=False)
    a_hab(s, 26, 26, 6, 5, 8, door=False)
    mast(s, 16, 7, 14)
    a_hab(s, 16, 26, 9, 10, 9)
    return finish(s)


def a_settle3():
    s = S()
    tube(s, 4, 28, 23)
    a_hab(s, 5, 26, 6, 6, 10, door=False)
    a_hab(s, 27, 26, 6, 6, 11, door=False)
    mast(s, 20, 5, 15)
    a_hab(s, 16, 26, 11, 13, 13)
    a_hab(s, 9, 27, 4, 3, 12, door=False)
    a_hab(s, 24, 27, 4, 3, 14, door=False)
    return finish(s)


def a_settle4():
    s = S()
    # from Metropolis up: the town under one great glass dome, small lit domes inside, glass domes either side
    a_glass(s, 4, 27, 5, 5, 40)
    a_glass(s, 28, 27, 5, 5, 41)
    a_glass(s, 16, 27, 12, 18, 42, inside=3)
    s.px(16, 8, 'x')
    return finish(s, shadow=(16, 29, 15))


# ---------------------------------------------------------------- A: the extra looks, and the miner's camp

def a_houseB():
    s = S()
    panel(s, 22, 15, 6, 2)
    a_hab(s, 14, 26, 9, 7, 21)
    return finish(s)


def a_houseC():
    s = S()
    tube(s, 9, 22, 24)
    a_hab(s, 9, 26, 6, 5, 22)
    a_hab(s, 23, 26, 5, 4, 23, door=False)
    return finish(s)


def a_house2B():
    s = S()
    mast(s, 8, 9, 18)
    a_hab(s, 21, 26, 6, 5, 26, door=False)
    a_hab(s, 12, 26, 9, 9, 24)
    return finish(s)


def a_house3B():
    s = S()
    tube(s, 10, 22, 23)
    a_glass(s, 9, 26, 7, 7, 32)
    a_glass(s, 23, 26, 6, 6, 33)
    return finish(s)


def a_camp():
    s = S()
    # the Moon's mining rig, laid out like the home rig so the game's hammer, lamp and stack fit it: a steel
    # A-frame over the drill string in the middle, sitting in a dust berm, a little dome on the left with its
    # vent stack, ore piled on the right
    s.rect(3, 24, 26, 3, '#8a857c'); s.rect(3, 24, 26, 1, '#b3ada2'); s.rect(3, 26, 26, 1, '#5f5b55')
    s.line(8, 23, 15, 4, 'M', 2)
    s.line(23, 23, 16, 4, 'm', 2)
    s.line(11, 17, 20, 17, 'M')
    s.line(13, 11, 18, 11, 'M')
    s.line(10, 20, 21, 14, 'm')
    s.rect(15, 4, 2, 20, 'n')
    s.rect(14, 2, 4, 3, 'Y')
    s.rect(23, 20, 6, 4, 'f'); s.rect(24, 19, 3, 1, 'F'); s.px(23, 21, 'F'); s.px(27, 22, 'F')
    a_hab(s, 5, 25, 4, 4, 25, door=False)
    return finish(s, shadow=(16, 29, 13))



def extractor():
    """The helium-3 extractor, drawn at 64x64 (it stands bigger than a 1-tile building): a plant that bakes the gas
    out of moon dust, and looks it. A pylon and a substation feed thick cables into a long rotary kiln wrapped in
    glowing induction coils, white-hot at its far end; a hopper of silver dust feeds it, radiator panels behind it
    glow with the waste heat, and separation columns and a silver sphere tank take the helium-3 off."""
    old = ps.N
    ps.N = 64
    s = S()
    # the pad
    s.rect(1, 55, 62, 4, '#8a857c'); s.rect(1, 55, 62, 1, '#b3ada2'); s.rect(1, 58, 62, 1, '#5f5b55')
    # behind: radiator panels shedding the kiln's heat, glowing red at their feet
    for x in range(17, 42, 6):
        s.rect(x - 1, 14, 6, 27, '#2b3038')
        s.rect(x, 15, 4, 25, '#d9dde0'); s.rect(x, 15, 1, 25, '#f3f5f6'); s.rect(x + 3, 15, 1, 25, '#a9b0b7')
        for y in range(30, 40):
            f = (y - 30) / 10
            s.rect(x, y, 4, 1, '#e0603a' if f > 0.6 else '#d98a6a' if f > 0.3 else '#dcc0b4')
    # the separation columns and the sphere tank
    for x, top in ((45, 9), (50, 15)):
        s.rect(x, top, 4, 45 - top, '#c9d0d6'); s.rect(x, top, 1, 45 - top, '#eef1f4'); s.rect(x + 3, top, 1, 45 - top, '#8d96a0')
        s.rect(x - 1, top, 6, 1, '#6b747d')
        for y in range(top + 4, 44, 5):
            s.rect(x, y, 4, 1, '#8d96a0')
    s.rect(46, 6, 1, 3, 'n'); s.px(46, 5, 'x')
    for dy in range(-7, 8):
        hw = round((56 - dy * dy) ** 0.5)
        for x in range(56 - hw, 56 + hw + 1):
            tt = (x - 56) / max(hw, 1)
            s.px(x, 44 + dy, '#f4f7fb' if tt < -0.3 and dy < 1 else '#c4cbd8' if tt < 0.4 else '#8d96a8')
    s.px(52, 40, '#ffffff'); s.px(53, 40, '#ffffff')
    s.rect(52, 51, 1, 4, 'n'); s.rect(60, 51, 1, 4, 'n')
    # the power: a lattice pylon and a substation, cables sagging over to the kiln
    s.line(4, 54, 7, 12, 'n'); s.line(10, 54, 7, 12, 'n'); s.line(5, 40, 9, 40, 'n'); s.line(6, 28, 8, 28, 'n')
    s.line(5, 46, 9, 34, '#6b747d'); s.line(9, 46, 5, 34, '#6b747d')
    s.rect(2, 14, 11, 1, 'n')
    for x in (2, 7, 12):
        s.rect(x, 15, 1, 2, '#e8ecef')
    for k, x0 in enumerate((2, 12)):
        for x in range(x0, 20):
            sag = round(((x - x0) / max(1, 20 - x0)) * 18 + 3 * (1 - ((x - x0) / max(1, 20 - x0) * 2 - 1) ** 2))
            s.px(x, 17 + sag + k, 'k')
    s.rect(11, 42, 9, 12, '#5f6b7d'); s.rect(11, 42, 9, 1, '#7c8fa4'); s.rect(18, 42, 2, 12, '#3f4857')
    for x in range(12, 18, 2):
        s.rect(x, 44, 1, 8, '#7c8fa4')
    for x in (12, 15, 18):
        s.rect(x, 39, 1, 3, '#e8ecef'); s.px(x, 38, '#b9c2ca')
    s.rect(14, 47, 3, 3, 'Y'); s.px(15, 48, 'k')
    # the hopper of glittering dust over the kiln's cool end
    s.line(19, 33, 25, 33, 'n')
    for r in range(6):
        s.rect(19 + r // 2, 34 + r, 8 - r, 1, '#5f666d')
    s.rect(19, 32, 8, 2, '#c4cbd8'); s.px(20, 32, '#ffffff'); s.px(24, 33, '#ffffff')
    # the rotary kiln: a long steel drum on two stands, wrapped in glowing coils, white-hot at its far end
    for x in (26, 40):
        s.rect(x, 48, 3, 6, 'n'); s.rect(x - 1, 53, 5, 1, 'n')
    for x in range(20, 50):
        hot = (x - 20) / 30
        s.rect(x, 39, 1, 9, '#7d858f'); s.px(x, 39, '#b3b9be'); s.px(x, 47, '#4c535b')
        if hot > 0.75:
            s.rect(x, 41, 1, 5, '#ffe9a8' if hot > 0.9 else '#ffb347')
    for x in range(22, 46, 4):
        s.rect(x, 39, 2, 9, '#c8562e'); s.rect(x, 40, 2, 7, '#ff8a3d'); s.px(x, 43, '#ffd27a')
    s.rect(49, 38, 3, 11, '#4c535b'); s.rect(50, 40, 1, 7, '#ffd27a')
    s.outline()
    s.sh = set()
    img = s.image()
    ps.N = old
    return img


FINAL = {
    'moonSettle1': a_settle1, 'moonSettle2': a_settle2, 'moonSettle3': a_settle3, 'moonSettle4': a_settle4,
    'moonHouse': a_house, 'moonHouseB': a_houseB, 'moonHouseC': a_houseC,
    'moonHouse2': a_house2, 'moonHouse2B': a_house2B,
    'moonHouse3': a_house3, 'moonHouse3B': a_house3B,
    'moonRig': a_camp,
    'extractor': extractor,
}


def save(preview=False):
    imgs = {n: f() for n, f in FINAL.items()}
    for n, im in imgs.items():
        im.save(ps.OUT / f'{n}.png')
    print('saved', ', '.join(imgs))
    if preview:
        PREVIEW.mkdir(exist_ok=True)
        Z = 5
        sheet = Image.new('RGBA', (len(imgs) * (32 * Z + 6), 32 * Z), (112, 112, 117, 255))
        for k, im in enumerate(imgs.values()):
            sheet.alpha_composite(im.resize((32 * Z, 32 * Z), Image.NEAREST), (k * (32 * Z + 6), 0))
        sheet.save(PREVIEW / 'moon_towns.png')
        town_scene(a_settle3, [a_house, a_house2, a_house3], 3).save(PREVIEW / 'moon_town_scene.png')


# ---------------------------------------------------------------- B: white modules
# Prefab modules landed from home: white cans with gold foil, blue window bands, solar wings and dishes.
# Bigger towns stack them into towers.
WH = ('#f4f6f7', '#d9dee2', '#a9b2ba')
FOIL = ('#f2c14e', '#c98f2a')


def b_can(s, x, y, w, h, band=True):
    capsule(s, x, y, w, h, *WH)
    if band:
        for xx in range(x + 2, x + w - 2, 2):
            s.px(xx, y + h // 2 - 1, '#5fc4f0')
    s.rect(x + 1, y + h - 2, w - 2, 1, '#b9c2ca')


def b_legs(s, x0, x1, top, base):
    s.line(x0, top, x0 - 1, base, 'n'); s.line(x1, top, x1 + 1, base, 'n')


def b_house():
    s = S()
    b_legs(s, 8, 23, 22, 26)
    b_can(s, 6, 15, 20, 8)
    s.rect(7, 22, 18, 2, FOIL[1]); s.rect(7, 22, 18, 1, FOIL[0])
    s.rect(14, 23, 3, 3, '#7d858f'); s.rect(15, 24, 1, 2, 'd')
    return finish(s)


def b_house2():
    s = S()
    b_legs(s, 5, 26, 21, 26)
    b_can(s, 4, 16, 24, 6)
    b_can(s, 8, 10, 15, 6)
    s.rect(5, 22, 22, 1, FOIL[0])
    s.rect(23, 6, 1, 4, 'n')
    s.rect(24, 5, 6, 2, '#1d3e78'); s.rect(24, 5, 6, 1, '#6f93cf')
    return finish(s)


def b_house3():
    s = S()
    drum(s, 11, 4, 26, 10, *WH, seams=(10, 16, 22), win='#5fc4f0')
    s.rect(11, 22, 10, 5, FOIL[1]); s.rect(11, 22, 1, 5, FOIL[0])
    s.rect(4, 12, 6, 3, '#1d3e78'); s.rect(4, 12, 6, 1, '#6f93cf'); s.rect(10, 13, 1, 1, 'n')
    s.rect(22, 12, 6, 3, '#1d3e78'); s.rect(22, 12, 6, 1, '#6f93cf'); s.rect(21, 13, 1, 1, 'n')
    return finish(s)


def b_dish(s, cx, y):
    for k in range(4):
        s.rect(cx - 3 + k // 2, y + k, 7 - k, 1, '#e8ecef' if k < 2 else '#b9c2ca')
    s.rect(cx, y + 4, 1, 3, 'n'); s.px(cx + 1, y - 1, 'n')


def b_settle1():
    s = S()
    # the first lander turned hub: gold-foil body, white can on top, wide solar wings
    b_legs(s, 9, 22, 22, 27)
    s.rect(9, 18, 14, 6, FOIL[1]); s.rect(9, 18, 14, 2, FOIL[0])
    b_can(s, 8, 10, 16, 8)
    s.rect(0, 12, 7, 4, '#1d3e78'); s.rect(0, 12, 7, 1, '#6f93cf'); s.rect(7, 13, 1, 2, 'n')
    s.rect(25, 12, 7, 4, '#1d3e78'); s.rect(25, 12, 7, 1, '#6f93cf'); s.rect(24, 13, 1, 2, 'n')
    b_dish(s, 16, 4)
    return finish(s)


def b_settle2():
    s = S()
    b_can(s, 1, 20, 10, 6, band=False)
    b_can(s, 21, 20, 10, 6, band=False)
    s.rect(10, 18, 12, 9, FOIL[1]); s.rect(10, 18, 12, 2, FOIL[0])
    b_can(s, 8, 10, 16, 8)
    b_dish(s, 16, 4)
    s.rect(13, 23, 3, 4, '#7d858f'); s.rect(14, 24, 1, 3, 'd')
    return finish(s)


def b_settle3():
    s = S()
    b_can(s, 1, 20, 9, 6, band=False)
    b_can(s, 22, 20, 9, 6, band=False)
    drum(s, 11, 6, 27, 10, *WH, seams=(12, 18), win='#5fc4f0')
    s.rect(11, 22, 10, 6, FOIL[1]); s.rect(11, 22, 1, 6, FOIL[0])
    b_dish(s, 6, 11)
    s.rect(22, 10, 7, 3, '#1d3e78'); s.rect(22, 10, 7, 1, '#6f93cf'); s.rect(21, 11, 1, 1, 'n')
    mast(s, 16, 2, 6)
    return finish(s)


def b_settle4():
    s = S()
    drum(s, 3, 13, 27, 7, *WH, seams=(19,), win='#5fc4f0')
    drum(s, 22, 10, 27, 7, *WH, seams=(17,), win='#5fc4f0')
    drum(s, 9, 6, 27, 7, '#e8ecef', '#c7ced4', '#98a2ab', seams=(12, 18), win='#5fc4f0')
    drum(s, 15, 3, 27, 8, *WH, seams=(9, 15, 21), win='#5fc4f0')
    for x, w in ((3, 7), (9, 7), (15, 8), (22, 7)):
        s.rect(x, 24, w, 4, FOIL[1]); s.rect(x, 24, w, 1, FOIL[0])
    b_dish(s, 25, 3)
    mast(s, 19, 0, 3)
    return finish(s, shadow=(16, 29, 14))


# ---------------------------------------------------------------- C: greenhouse domes
# Glass domes full of green, warm-lit hab blocks beside them: a garden on a dead world. The capital is a
# tall glass dome over a little forest, with hab towers round it.
GL = ('#7fb3c9', '#5f93ab', '#44758e')
GREEN = ('#3f7a35', '#56963f', '#7bb85a')
HAB = ('#e2ddd2', '#c4bdae', '#958d7e')


def c_glass(s, cx, base, rx, ry, seed, trees=1):
    dome(s, cx, base, rx, ry, *GL)
    rnd = random.Random(seed)
    for _ in range(trees):                                     # plants inside
        tx = cx + rnd.randint(-rx // 2, rx // 2)
        r = max(2, ry // 3)
        dome(s, tx, base - 1, r, r + 1, GREEN[2], GREEN[1], GREEN[0])
    s.rect(cx - rx + 1, base, 2 * rx - 2, 1, GREEN[0])        # beds along the floor
    for dx in (-rx // 2, rx // 2):                              # the frame: two ribs and the glint
        for dy in range(ry):
            hw = rx * max(0.0, 1 - (dy / (ry + 0.5)) ** 2) ** 0.5
            if abs(dx) < hw:
                s.px(cx + dx, base - dy, '#d6eef7')
    s.px(round(cx - rx * 0.5), base - round(ry * 0.7), '#ffffff')


def c_hab(s, x, top, base, w):
    drum(s, x, top, base, w, *HAB, win='y')
    s.rect(x, top, w, 1, '#f3efe6')


def c_house():
    s = S()
    c_hab(s, 18, 17, 26, 8)
    c_glass(s, 11, 26, 7, 7, 1)
    return finish(s)


def c_house2():
    s = S()
    c_hab(s, 6, 12, 26, 9)
    c_glass(s, 21, 26, 8, 9, 2, trees=2)
    return finish(s)


def c_house3():
    s = S()
    c_hab(s, 10, 4, 26, 12)
    for y in (10, 16, 22):                                     # green terraces
        s.rect(9, y, 14, 1, GREEN[1]); s.rect(9, y - 1, 3, 1, GREEN[2]); s.rect(18, y - 1, 4, 1, GREEN[2])
    return finish(s)


def c_settle1():
    s = S()
    c_glass(s, 16, 26, 12, 12, 3, trees=3)
    s.rect(14, 24, 4, 3, '#7d858f'); s.rect(15, 25, 2, 2, 'd')
    return finish(s)


def c_settle2():
    s = S()
    c_hab(s, 2, 15, 26, 8)
    c_hab(s, 22, 13, 26, 8)
    c_glass(s, 16, 26, 10, 13, 4, trees=3)
    return finish(s)


def c_settle3():
    s = S()
    c_hab(s, 1, 12, 26, 7)
    c_hab(s, 24, 9, 26, 7)
    c_glass(s, 16, 26, 11, 18, 5, trees=4)
    mast(s, 16, 4, 8)
    return finish(s)


def c_settle4():
    s = S()
    c_hab(s, 0, 8, 27, 7)
    c_hab(s, 25, 5, 27, 7)
    c_glass(s, 16, 27, 12, 22, 6, trees=5)
    c_hab(s, 13, 18, 27, 6)
    return finish(s, shadow=(16, 29, 15))


# ---------------------------------------------------------------- the mock-up

STYLES = [
    ('A  Regolith domes', [a_settle1, a_settle2, a_settle3, a_settle4], [a_house, a_house2, a_house3]),
    ('B  White modules', [b_settle1, b_settle2, b_settle3, b_settle4], [b_house, b_house2, b_house3]),
    ('C  Greenhouse domes', [c_settle1, c_settle2, c_settle3, c_settle4], [c_house, c_house2, c_house3]),
]


def moon_ground(w, h, tile, seed=7):
    rnd = random.Random(seed)
    img = Image.new('RGBA', (w * tile, h * tile))
    d = ImageDraw.Draw(img)
    for y in range(h):
        for x in range(w):
            g = rnd.randint(104, 124)
            d.rectangle([x * tile, y * tile, x * tile + tile - 1, y * tile + tile - 1], fill=(g, g, g + 4, 255))
    for _ in range(5):                                         # a few craters
        cx, cy, r = rnd.randint(0, w * tile), rnd.randint(0, h * tile), rnd.randint(tile, tile * 2)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(92, 92, 97, 255))
        d.ellipse([cx - r + 4, cy - r + 6, cx + r - 2, cy + r], fill=(104, 104, 109, 255))
    return img


def town_scene(centre, houses, lvl, tile=28, w=11, h=8):
    """A colony as the game draws it: the centre big in the middle, houses round it, bigger ones near the middle."""
    img = moon_ground(w, h, tile, seed=lvl * 13 + 1)
    rnd = random.Random(lvl)
    cx, cy = w // 2, h // 2
    spots = []
    for k in range(60):
        a = rnd.random() * 6.283
        rad = 1.7 + rnd.random() * (1.2 + (k ** 0.5) * 0.55)
        x, y = round(cx + rad * __import__('math').cos(a)), round(cy + rad * __import__('math').sin(a))
        if 0 <= x < w and 0 <= y < h and (x, y) not in spots and (abs(x - cx) > 1 or abs(y - cy) > 1):
            spots.append((x, y, rad))
        if len(spots) >= 18:
            break
    spots.sort(key=lambda p: p[1])
    def put(sprite, x, y, size):
        px = round(size * tile)
        im = sprite.resize((px, px), Image.NEAREST)
        img.alpha_composite(im, (round((x + 0.5) * tile - px / 2), round((y + 0.5) * tile - px / 2)))
    hs = [f() for f in houses]
    centre_img = centre()
    for x, y, rad in spots:
        if y > cy:
            continue
        kind = 2 if lvl >= 3 and rad < 3.2 else 1 if lvl >= 2 and rad < 3.8 else 0
        put(hs[kind], x, y, 1.3)
    put(centre_img, cx, cy - 0.2, 2.5 + (lvl - 1) * 0.35)
    for x, y, rad in spots:
        if y <= cy:
            continue
        kind = 2 if lvl >= 3 and rad < 3.2 else 1 if lvl >= 2 and rad < 3.8 else 0
        put(hs[kind], x, y, 1.3)
    return img


def mock():
    PREVIEW.mkdir(exist_ok=True)
    Z = 4                                              # sprite sheet scale
    cell = 32 * Z + 8
    scene_w, scene_h = 11 * 28, 8 * 28
    row_h = max(cell, scene_h) + 34
    W = 7 * cell + scene_w + 40
    sheet = Image.new('RGBA', (W, row_h * len(STYLES) + 10), (34, 36, 42, 255))
    d = ImageDraw.Draw(sheet)
    for r, (name, centres, houses) in enumerate(STYLES):
        y0 = r * row_h + 10
        d.text((10, y0), name, fill=(242, 193, 78, 255))
        y = y0 + 18
        for k, f in enumerate(centres + houses):
            im = f().resize((32 * Z, 32 * Z), Image.NEAREST)
            bg = Image.new('RGBA', im.size, (112, 112, 117, 255)); bg.alpha_composite(im)
            sheet.alpha_composite(bg, (10 + k * cell, y))
            d.text((10 + k * cell, y + 32 * Z + 2), (['village', 'town', 'city', 'capital', 'house', 'house 2', 'house 3'])[k], fill=(200, 200, 205, 255))
        sheet.alpha_composite(town_scene(centres[2], houses, 3), (10 + 7 * cell + 20, y))
    out = PREVIEW / 'moon_towns_mock.png'
    sheet.save(out)
    print(out)


if __name__ == '__main__':
    if '--mock' in sys.argv:
        mock()
    else:
        save('--preview' in sys.argv)
