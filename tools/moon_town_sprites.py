"""Lunar settlement skins: the town centre (4 levels), the houses round it and the miner's camp, for colonies on
the Moon. The chosen style is A, regolith domes; B and C stay here for the mock-up.

    python tools/moon_town_sprites.py            # moonSettle1-4, moonHouse*, moonCamp into prototype/sprites/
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


def a_house():
    s = S(); a_hab(s, 16, 26, 9, 7, 1); return finish(s)


def a_house2():
    s = S()
    a_hab(s, 10, 26, 7, 6, 2, door=False)
    a_hab(s, 21, 26, 8, 8, 3)
    panel(s, 3, 18, 5, 2)
    return finish(s)


def a_house3():
    s = S()
    drum(s, 12, 9, 26, 9, '#dcd8cf', '#b3ada2', '#86817a', seams=(15, 21), win='y')
    dome(s, 16, 9, 5, 4, *RG)
    a_hab(s, 7, 26, 5, 4, 4, door=False)
    a_hab(s, 25, 26, 5, 5, 5, door=False)
    return finish(s)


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
    tube(s, 4, 28, 24)
    drum(s, 12, 8, 26, 9, '#dcd8cf', '#b3ada2', '#86817a', seams=(13, 19), win='y')
    dome(s, 16, 8, 5, 4, *RG)
    mast(s, 16, 1, 4)
    a_hab(s, 5, 26, 6, 6, 10, door=False)
    a_hab(s, 27, 26, 6, 6, 11, door=False)
    a_hab(s, 16, 27, 4, 3, 12)
    return finish(s)


def a_settle4():
    s = S()
    # the capital under a great glass dome: towers inside, the glass tinted blue with a long glint
    dome(s, 16, 27, 15, 22, '#6c99b4', '#557f99', '#3f647d')
    for x, top, w in ((7, 15, 5), (12, 8, 5), (17, 11, 5), (22, 16, 4)):
        drum(s, x, top, 27, w, '#b8c3cc', '#8f9ca8', '#6b7784', win='y')
    for dy in range(6, 18):                                  # the glint
        hw = 15 * max(0.0, 1 - (dy / 22.5) ** 2) ** 0.5
        s.px(round(16 - hw * 0.8), 27 - dy, '#cfeefa')
    s.px(16, 4, 'x')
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
    drum(s, 17, 14, 26, 8, '#dcd8cf', '#b3ada2', '#86817a', seams=(20,), win='y')
    dome(s, 21, 14, 4, 3, *RG)
    a_hab(s, 10, 26, 8, 7, 24)
    return finish(s)


def a_house3B():
    s = S()
    drum(s, 7, 11, 26, 8, '#dcd8cf', '#b3ada2', '#86817a', seams=(17,), win='y')
    dome(s, 11, 11, 4, 3, *RG)
    drum(s, 17, 6, 26, 8, '#dcd8cf', '#b3ada2', '#86817a', seams=(12, 19), win='y')
    dome(s, 21, 6, 4, 3, *RG)
    mast(s, 21, 1, 3)
    tube(s, 14, 18, 22)
    return finish(s)


def a_camp():
    s = S()
    # a drill tripod over a heap of ore, a small dust-covered hut beside it
    s.rect(17, 23, 12, 4, 'g'); s.rect(18, 22, 9, 1, 'G'); s.px(20, 24, 'F'); s.px(25, 25, 'F'); s.px(22, 23, 'F')
    s.line(18, 22, 23, 8, 'n'); s.line(28, 22, 23, 8, 'n'); s.line(23, 8, 23, 23, 'm')
    s.rect(21, 8, 5, 2, 'O'); s.rect(22, 16, 3, 3, 'o')
    a_hab(s, 9, 26, 7, 6, 25)
    return finish(s, shadow=(15, 29, 13))


FINAL = {
    'moonSettle1': a_settle1, 'moonSettle2': a_settle2, 'moonSettle3': a_settle3, 'moonSettle4': a_settle4,
    'moonHouse': a_house, 'moonHouseB': a_houseB, 'moonHouseC': a_houseC,
    'moonHouse2': a_house2, 'moonHouse2B': a_house2B,
    'moonHouse3': a_house3, 'moonHouse3B': a_house3B,
    'moonCamp': a_camp,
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
