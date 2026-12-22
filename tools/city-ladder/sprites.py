"""Eleven of the 16 Earth cities (Village and Town: tools/pixel_sprites.py; Metropolis, Megacity and Megalopolis:
tools/city_sprites.py), each city's ruins, and two glass towers (house4, house4B) for the middle of a giant city.

    python tools/city-ladder/sprites.py [sheet.png]   # writes prototype/sprites/*.png, and a contact sheet

Same way of drawing as tools/city_sprites.py (it borrows its towers, houses and spire), 10 pixels to a tile. Every city
must stand wider and taller than the one before it, at its size in GROWN_CITY (prototype/pictures.js).
"""
import sys
from pathlib import Path
from PIL import Image
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import city_sprites as cs
import pixel_sprites as ps
from city_sprites import Can, little_house, spire

OUT = ps.OUT
cs.C.update({'t': '#4a9a9c', 'u': '#33737b', 'v': '#9adbd4',            # green glass: face, shade, top edge
             'r': '#b0604a', 's': '#86432f', 'w': '#d08a6a',            # brick
             'G': '#58a04c', 'F': '#3d7a3a',                            # roof gardens
             'Y': '#f2c14e', 'O': '#c98f2a',                            # gold: lit, shade
             'x': '#e8ecef', 'y': '#b9c2ca', 'z': '#8d9aa8',            # white stone: top, face, shade
             '1': '#39426b', '2': '#272d4d', '3': '#6a78ad',            # night glass: face, shade, top edge
             '4': '#7fe3f0', '5': '#d9c7a0', '6': '#b0996f', '7': '#4d6f96', '8': '#7099c4'})
LOOK = {'D': ('f', 'h', 'd'), 'L': ('e', 'f', 'd'), 'P': ('d', 'e', 'x'), 'G': ('t', 'u', 'v'), 'B': ('r', 's', 'w'),
        'W': ('y', 'z', 'x'), 'N': ('1', '2', '3'), 'S': ('5', '6', 'l')}   # body, shaded side, top edge


def box(c, x0, w, top, base, kind='L', win='g', step=(2, 3), edge=None, floor=True):
    """a block: outline, lit top edge, a shaded right side, rows of lit windows"""
    body, shade, lit = LOOK[kind]
    c.rect(x0, top, x0 + w - 1, base, 'a')
    c.rect(x0 + 1, top + 1, x0 + w - 2, base - (1 if floor else 0), body)
    c.rect(x0 + w - (3 if w > 6 else 2), top + 1, x0 + w - 2, base - (1 if floor else 0), shade)
    c.rect(x0 + 1, top + 1, x0 + w - 2, top + 1, edge or lit)
    if win:
        for y in range(top + 3, base - 1, step[1]):
            for x in range(x0 + 2, x0 + w - 3, step[0]): c.put(x, y, win)


def mast(c, x, top, h=4, light='b'):
    for y in range(top - h, top): c.put(x - 1, y + 1, 'a'); c.put(x + 1, y + 1, 'a'); c.put(x, y, 'c')
    c.put(x, top - h, light); c.put(x, top - h - 1, 'a')


def garden(c, x0, w, top):
    """trees on a flat roof"""
    for x in range(x0, x0 + w):
        k = (x - x0) % 4
        c.put(x, top - 1, 'F'); c.put(x, top - 2, 'G' if k != 3 else 'a')
        if k == 1: c.put(x, top - 3, 'G')
        c.put(x, top - (4 if k == 1 else 3 if k != 3 else 2), 'a')


def slant(c, x0, w, top, base, kind, left=True, win='g'):
    """a tower with a roof cut at a slope"""
    box(c, x0, w, top + w // 2, base, kind, win)
    body, shade, lit = LOOK[kind]
    for k in range(w):
        h = (w - 1 - k if left else k) // 2
        y0 = top + w // 2 - h
        c.put(x0 + k, y0, 'a')
        for y in range(y0 + 1, top + w // 2 + 2):
            c.put(x0 + k, y, 'a' if k in (0, w - 1) else lit if y == y0 + 1 else shade if k >= w - 3 else body)


def dome(c, m, r, base, face='t', shade='u', lit='v', flat=1.0):
    """a glass dome standing on `base`"""
    for y in range(int(r * flat) + 1):
        hw = int((r * r - (y / flat) ** 2) ** 0.5 + 0.5)
        hw1 = int(max(0, r * r - ((y + 1) / flat) ** 2) ** 0.5 + 0.5) if y < int(r * flat) else -1
        for x in range(-hw, hw + 1):
            edge = abs(x) == hw or abs(x) > hw1
            rib = (x % 4 == 0) or y % 4 == 3
            c.put(m + x, base - y, 'a' if edge else lit if x < -hw * 0.45 and not rib else shade if x > hw * 0.45 or rib else face)


def bridge(c, x0, x1, y, win='g', body='e', lit='d'):
    """a glazed sky bridge between two towers"""
    c.rect(x0, y, x1, y + 4, 'a'); c.rect(x0, y + 1, x1, y + 1, lit); c.rect(x0, y + 2, x1, y + 3, body)
    for x in range(x0 + 1, x1, 2): c.put(x, y + 2, win)


def setback(c, m, base, steps, kind='L', win='g', ledge='g', step=(2, 3)):
    """a stepped tower. steps: (width, top) from the bottom up"""
    bot = base
    for i, (w, top) in enumerate(steps):
        box(c, m - w // 2, w, top, bot, kind, win, step, edge=ledge, floor=i == 0)
        bot = top


def row(c, xs, base):
    for x in xs: little_house(c, x, base)


def township():
    """a village's cottage and a neighbour, with a well between them"""
    s = ps.Sprite()
    ps.cottage(s, 9, 21, 11); ps.cottage(s, 20, 27, 13)
    s.rect(6, 24, 5, 4, 'g'); s.rect(6, 24, 5, 1, 'G'); s.rect(7, 25, 3, 1, 'u')
    s.outline()
    return s.image()


def borough():
    """a town with a little hall in its middle, under a slate roof: hardly higher than the cottages round it"""
    s = ps.Sprite()
    ps.cottage(s, 9, 19, 8); ps.cottage(s, 24, 19, 8)
    s.rect(15, 5, 3, 5, 't'); s.rect(17, 5, 1, 5, 'T'); s.rect(15, 4, 3, 1, 'u'); s.px(16, 3, 'U')
    ps.cottage(s, 16, 23, 12, 'u', 'U', '1')
    ps.cottage(s, 8, 28, 8); ps.cottage(s, 25, 28, 8)
    s.outline()
    return s.image()


def city(W=38):
    """a tall stone tower with a clock and a blue spire, between two brick town houses, cottages at its foot"""
    c, base, m = Can(W), W - 4, W // 2
    for x0, top in ((m - 13, base - 15), (m + 4, base - 13)):      # three storeys under a red roof
        c.rect(x0, top, x0 + 9, base - 1, 'a'); c.rect(x0 + 1, top + 1, x0 + 8, base - 2, 'r'); c.rect(x0 + 7, top + 1, x0 + 8, base - 2, 's')
        for k in range(4):
            c.rect(x0 + k - 1, top - k, x0 + 10 - k, top - k, 'a'); c.rect(x0 + k, top - k, x0 + 9 - k, top - k, 'i' if k else 'k'); c.rect(x0 + 5, top - k, x0 + 9 - k, top - k, 'j' if k else 'k')
        c.rect(x0 + 3, top - 4, x0 + 6, top - 4, 'a')
        for y in (top + 3, top + 7):
            for x in (x0 + 2, x0 + 4, x0 + 6): c.put(x, y, 'g'); c.put(x, y + 1, 'g')
    top = base - 24
    c.rect(m - 5, top, m + 4, base, 'a'); c.rect(m - 4, top + 1, m + 3, base - 1, '5'); c.rect(m + 2, top + 1, m + 3, base - 1, '6')
    c.rect(m - 6, top, m + 5, top, 'a')
    for k in range(7):
        w = 5 - k * 5 // 7
        c.rect(m - w - 1, top - 1 - k, m + w, top - 1 - k, 'a'); c.rect(m - w, top - 1 - k, m - 1, top - 1 - k, '8'); c.rect(m, top - 1 - k, m + w - 1, top - 1 - k, '7')
    c.put(m - 1, top - 8, 'Y'); c.put(m, top - 8, 'O'); c.put(m - 2, top - 8, 'a'); c.put(m + 1, top - 8, 'a'); c.rect(m - 1, top - 9, m, top - 9, 'a')
    c.rect(m - 2, top + 3, m + 1, top + 6, 'x'); c.put(m - 1, top + 4, 'a'); c.put(m - 1, top + 5, 'a'); c.put(m, top + 5, 'a')   # the clock
    for y in (top + 9, top + 14): c.rect(m - 1, y, m, y + 2, 'm')
    row(c, (m - 17, m + 7), base + 1); row(c, (m - 9, m), base + 2)
    return c.image()


def glass(W=36):
    """a house's place in a giant city's middle: a slim tower of green glass beside a white one"""
    c, base, m = Can(W), W - 4, W // 2
    slant(c, m - 2, 13, 4, base, 'G', left=False); box(c, m - 11, 10, 14, base, 'W')
    return c.image()


def nightglass(W=36):
    """the same, in dark glass with lit ledges"""
    c, base, m = Can(W), W - 4, W // 2
    setback(c, m, base, ((19, 13), (11, 5)), 'N', ledge='Y')
    return c.image()


def grand(W=40):
    """a city's stone tower between two brick quarters: the last level of roofs, before the skyscrapers"""
    c, base, m = Can(W), W - 4, W // 2
    box(c, m - 15, 11, base - 17, base - 2, 'B'); garden(c, m - 14, 9, base - 17)
    box(c, m + 5, 11, base - 14, base - 2, 'B'); garden(c, m + 6, 9, base - 14)
    # a cathedral: two stone towers with blue spires and a gabled front
    for x0 in (m - 7, m + 1):
        box(c, x0, 7, base - 23, base, 'S', None)
        for k in range(5): c.rect(x0 + k // 2 * 1, base - 24 - k * 2, x0 + 6 - k // 2, base - 23 - k * 2, 'a'); c.rect(x0 + 1 + k // 2, base - 24 - k * 2, x0 + 3, base - 23 - k * 2, '8'); c.rect(x0 + 3, base - 24 - k * 2, x0 + 5 - k // 2, base - 23 - k * 2, '7')
        c.rect(x0 + 3, base - 34, x0 + 3, base - 33, 'Y')
        for y in (base - 20, base - 15): c.rect(x0 + 2, y, x0 + 3, y + 2, 'm')
    c.rect(m - 2, base - 13, m + 2, base, 'a'); c.rect(m - 1, base - 12, m + 1, base - 1, '5')
    c.rect(m - 1, base - 10, m + 1, base - 8, 'Y'); c.rect(m - 1, base - 4, m + 1, base, 'm')
    row(c, (m - 20, m + 10), base + 1); row(c, (m - 12, m + 3), base + 2)
    return c.image()


def supercity(W=50):
    """four towers, one of green glass with a sloped roof, brick blocks with roof gardens at their feet"""
    c, base, m = Can(W), W - 4, W // 2
    H = lambda f: base - int((W - 9) * f)
    slant(c, m + 7, 10, H(0.78), base - 2, 'G', left=False)
    box(c, m - 17, 9, H(0.55), base - 2, 'P'); box(c, m - 10, 9, H(0.76), base, 'D')
    box(c, m - 3, 11, H(0.92), base, 'L'); mast(c, m + 2, H(0.92), 5)
    box(c, m - 21, 12, base - 14, base, 'B'); garden(c, m - 20, 10, base - 14)
    box(c, m + 10, 12, base - 11, base, 'B'); garden(c, m + 11, 10, base - 11)
    row(c, (m - 24, m - 9, m + 2, m + 14), base + 1)
    return c.image()


def hyper(W=62):
    """twin towers joined by a sky bridge"""
    c, base, m = Can(W), W - 4, W // 2
    H = lambda f: base - int((W - 9) * f)
    box(c, m - 26, 9, H(0.42), base - 3, 'P'); box(c, m + 17, 9, H(0.46), base - 3, 'P')
    slant(c, m - 21, 10, H(0.66), base - 1, 'G', left=True); slant(c, m + 11, 10, H(0.62), base - 1, 'G', left=False)
    bridge(c, m - 3, m + 3, H(0.55)); bridge(c, m - 3, m + 3, H(0.3))
    for x in (m - 8, m + 8):
        setback(c, x, base, ((13, H(0.7)), (9, H(0.84)), (5, H(0.92))), 'L')
        mast(c, x, H(0.92), 4)
    box(c, m - 17, 11, base - 11, base, 'B'); garden(c, m - 16, 9, base - 11); box(c, m + 7, 11, base - 9, base, 'B'); garden(c, m + 8, 9, base - 9)
    row(c, (m - 30, m - 21, m - 5, m + 13, m + 21), base + 1)
    return c.image()


def ultra(W=68):
    """a sky needle with its round deck, over a skyline of green glass and white stone"""
    c, base, m = Can(W), W - 4, W // 2
    H = lambda f: base - int((W - 8) * f)
    box(c, m - 29, 9, H(0.36), base - 3, 'D'); box(c, m + 20, 9, H(0.4), base - 3, 'D')
    slant(c, m - 23, 11, H(0.62), base - 1, 'G', left=True); slant(c, m + 13, 11, H(0.66), base - 1, 'G', left=False)
    # the needle: a tapering shaft, the deck near its top, a long mast
    for y in range(H(0.86), base):
        w = 2 + int(4 * ((y - H(0.86)) / (base - H(0.86))) ** 1.6)
        c.rect(m - w - 1, y, m + w + 1, y, 'a'); c.rect(m - w, y, m + w, y, 'y'); c.rect(m + max(1, w - 1), y, m + w, y, 'z'); c.put(m - w, y, 'x')
        if y % 3 == 0: c.put(m, y, 'g')
    t = H(0.8)
    for k, w in enumerate((5, 8, 10, 10, 8, 5)):
        c.rect(m - w - 1, t + k, m + w + 1, t + k, 'a'); c.rect(m - w, t + k, m + w, t + k, 'x' if k < 2 else 'Y' if k in (2, 3) else 'z')
    for x in range(m - 9, m + 10, 3): c.rect(x, t + 2, x, t + 3, 'O')
    c.rect(m - 5, t - 1, m + 5, t - 1, 'a'); mast(c, m, H(0.86), 7)
    box(c, m - 14, 9, H(0.5), base, 'W'); box(c, m + 6, 9, H(0.46), base, 'L'); mast(c, m - 10, H(0.5), 3)
    box(c, m - 24, 12, base - 12, base, 'B'); garden(c, m - 23, 10, base - 12); box(c, m + 13, 12, base - 14, base, 'B'); garden(c, m + 14, 10, base - 14)
    row(c, (m - 33, m - 14, m - 4, m + 6, m + 24), base + 1)
    return c.image()


def titano(W=80):
    """a colossus: one broad stepped block with hanging gardens on every ledge and three gold-tipped spires"""
    c, base, m = Can(W), W - 4, W // 2
    H = lambda f: base - int((W - 8) * f)
    box(c, m - 36, 9, H(0.34), base - 3, 'P'); box(c, m + 27, 9, H(0.37), base - 3, 'P')
    box(c, m - 30, 10, H(0.48), base - 2, 'D'); box(c, m + 20, 10, H(0.52), base - 2, 'D'); mast(c, m - 25, H(0.48), 3); mast(c, m + 25, H(0.52), 3)
    steps = ((43, H(0.3)), (35, H(0.46)), (27, H(0.6)))
    setback(c, m, base, steps, 'W', ledge='x')
    for w, top in steps: garden(c, m - w // 2 + 1, w - 2, top)
    for x, top in ((m - 9, 0.72), (m + 9, 0.72), (m, 0.84)):
        setback(c, x, H(0.6), ((9, H(top)), (5, H(top + 0.05))), 'W', ledge='Y')
        for k in range(5): c.put(x, H(top + 0.05) - 1 - k, 'Y'); c.put(x - 1, H(top + 0.05) - 1 - k, 'a' if k > 1 else 'Y'); c.put(x + 1, H(top + 0.05) - 1 - k, 'a' if k > 1 else 'O')
        c.put(x, H(top + 0.05) - 6, 'a')
    for x in (m - 14, m - 5, m + 4, m + 13): c.rect(x, base - 7, x + 1, base - 1, 'Y')   # tall lit doors
    row(c, (m - 39, m - 30, m + 20, m + 29), base + 1); row(c, (m - 20, m - 10, m, m + 10), base + 2)
    return c.image()


def giga(W=88):
    """skyscrapers packed shoulder to shoulder, sky bridges between them, one giant in the middle"""
    c, base, m = Can(W), W - 4, W // 2
    H = lambda f: base - int((W - 7) * f)
    for x, w, f, k in ((-40, 8, 0.3, 'D'), (-34, 9, 0.44, 'P'), (-27, 9, 0.56, 'D'), (-19, 9, 0.68, 'G'), (32, 8, 0.32, 'D'), (25, 9, 0.47, 'P'), (18, 9, 0.6, 'D'), (10, 10, 0.71, 'G')):
        (slant(c, m + x, w, H(f + 0.04), base - 3, k, left=x < 0) if k == 'G' else box(c, m + x, w, H(f), base - 3, k))
    mast(c, m - 23, H(0.56), 4); mast(c, m + 22, H(0.6), 4)
    # the giant: gold ledges, a lit crown
    setback(c, m, base, ((21, H(0.52)), (17, H(0.72)), (13, H(0.84)), (7, H(0.91))), 'L', ledge='Y')
    c.rect(m - 5, H(0.84) + 3, m + 3, H(0.84) + 5, 'Y'); mast(c, m, H(0.91), 6)
    for x, w, f, k in ((-32, 9, 0.26, 'W'), (-24, 9, 0.36, 'L'), (-16, 8, 0.43, 'W'), (24, 9, 0.27, 'W'), (16, 9, 0.38, 'L'), (9, 8, 0.45, 'W')): box(c, m + x, w, H(f), base, k)
    for x0, x1, f in ((-26, -10, 0.5), (10, 25, 0.54), (-18, -10, 0.62), (8, 17, 0.67), (-33, -24, 0.33), (24, 32, 0.35)): bridge(c, m + x0, m + x1, H(f), body='t', lit='v')
    row(c, (m - 43, m - 34, m - 24, m - 14, m - 5, m + 5, m + 14, m + 24, m + 33), base + 1)
    return c.image()


def tera(W=97):
    """two great towers holding a glass dome of a whole district between them, under a high ring bridge"""
    c, base, m = Can(W), W - 4, W // 2
    H = lambda f: base - int((W - 7) * f)
    for x, w, f, k in ((-46, 9, 0.3, 'D'), (-39, 9, 0.42, 'N'), (37, 9, 0.33, 'D'), (30, 9, 0.44, 'N')): box(c, m + x, w, H(f), base - 3, k)
    setback(c, m, base - 4, ((19, H(0.66)), (13, H(0.8)), (7, H(0.88))), 'N', win='4', ledge='4'); mast(c, m, H(0.88), 6, '4')
    for s in (-1, 1):
        x = m + s * 25
        setback(c, x, base, ((17, H(0.5)), (13, H(0.68)), (9, H(0.78))), 'L', ledge='Y')
        dome(c, x, 4, H(0.78), 'Y', 'O', 'x'); mast(c, x, H(0.78) - 4, 5)
    bridge(c, m - 19, m + 19, H(0.6), body='t', lit='v', win='4'); bridge(c, m - 17, m - 8, H(0.45), body='t', lit='v'); bridge(c, m + 8, m + 17, H(0.45), body='t', lit='v')
    # under the dome: lit houses and trees, seen through the glass
    dome(c, m, 21, base, flat=0.95)
    for x, h in ((-14, 5), (-9, 9), (-3, 12), (3, 10), (9, 7), (14, 4)):
        c.rect(m + x - 1, base - h, m + x + 1, base - 1, '7'); c.put(m + x, base - h, '8')
        for y in range(base - h + 2, base - 1, 2): c.put(m + x, y, 'g')
    for x in range(-17, 18, 4): c.put(m + x, base - 1, 'G'); c.put(m + x, base - 2, 'G')
    row(c, (m - 47, m - 38, m + 28, m + 37), base + 1); row(c, (m - 28, m + 18), base + 1)
    return c.image()


def ecumen(W=106):
    """one stepped mountain of a tower, dark glass alight from foot to tip, a ring of towers round it"""
    c, base, m = Can(W), W - 4, W // 2
    H = lambda f: base - int((W - 6) * f)
    for x, w, f, k in ((-51, 9, 0.24, 'N'), (-44, 9, 0.35, 'D'), (-37, 9, 0.45, 'N'), (42, 9, 0.26, 'N'), (35, 9, 0.37, 'D'), (28, 9, 0.48, 'N')): box(c, m + x, w, H(f), base - 3, k)
    for x, f in ((-33, 0.45), (32, 0.48)): mast(c, m + x, H(f), 4)
    steps = ((59, H(0.19)), (49, H(0.33)), (39, H(0.46)), (30, H(0.58)), (22, H(0.69)), (15, H(0.79)), (9, H(0.87)))
    setback(c, m, base, [(w + 1 - w % 2, t) for w, t in steps], 'N', win='g', ledge='Y', step=(2, 2))
    for i, (w, t) in enumerate(steps):      # shafts of light up its face, cyan terraces, corner turrets
        bot = base if i == 0 else steps[i - 1][1]
        for x in ((0,) if w < 20 else (-w // 4, 0, w // 4)):
            c.rect(m + x, t + 2, m + x, bot - 2, '4')
        if i < 5:
            for s in (-1, 1):
                x = m + s * (w // 2 - 2)
                c.rect(x - 2, t - 5, x + 2, t, 'a'); c.rect(x - 1, t - 4, x + 1, t - 1, '3'); c.put(x, t - 3, '4'); c.put(x, t - 6, 'Y')
    top = H(0.87)
    dome(c, m, 3, top, '4', '3', 'x')
    for y in range(top - 9, top - 3): c.put(m - 1, y, 'a'); c.put(m, y, 'x'); c.put(m + 1, y, 'a')
    c.put(m, top - 10, '4'); c.put(m, top - 11, 'a')
    for x, w, f, k in ((-42, 10, 0.16, 'L'), (-33, 9, 0.22, 'G'), (32, 10, 0.17, 'L'), (24, 9, 0.23, 'G')): box(c, m + x, w, H(f), base, k)
    c.rect(m - 5, base - 9, m + 5, base, 'a'); c.rect(m - 4, base - 8, m + 4, base, 'Y'); c.rect(m - 1, base - 8, m + 1, base, 'x')   # the great gate
    row(c, (m - 51, m - 41, m - 28, m + 18, m + 31, m + 41), base + 1); row(c, (m - 17, m + 7), base + 2)
    return c.image()


CITIES = {'township': township, 'borough': borough, 'city': city, 'grandCity': grand, 'supercity': supercity, 'hypercity': hyper, 'ultracity': ultra,
          'titanopolis': titano, 'gigalopolis': giga, 'teralopolis': tera, 'ecumenopolis': ecumen,
          'house4': glass, 'house4B': nightglass}
RUINS = {'ruinTownship': ('township', 21), 'ruinBorough': ('borough', 22), 'ruinCity': ('city', 23), 'ruinGrand': ('grandCity', 24), 'ruinSuper': ('supercity', 25),
         'ruinHyper': ('hypercity', 26), 'ruinUltra': ('ultracity', 27), 'ruinTitano': ('titanopolis', 28), 'ruinGiga': ('gigalopolis', 29),
         'ruinTera': ('teralopolis', 30), 'ruinEcumen': ('ecumenopolis', 31)}   # (the city, a seed)


def main():
    pics = []
    for name, make in CITIES.items():
        img = make(); img.save(OUT / f'{name}.png'); pics.append(img)
        print('wrote', name, img.width)
    for name, (city_, seed) in RUINS.items():   # knocked down like city_sprites.py's, at the city's own size
        ps.N = n = Image.open(OUT / f'{city_}.png').width
        img = ps.ruinify(city_, seed, keep=(0.4, 0.85), heap=3 + n // 24); img.save(OUT / f'{name}.png'); pics.append(img)
        ps.N = 32
        print('wrote', name)
    if len(sys.argv) > 1:
        k, wide = 4, 1600
        rows_, x = [[]], 0
        for p in pics:
            if x + p.width * k > wide: rows_.append([]); x = 0
            rows_[-1].append(p); x += p.width * k + 8
        hs = [max(p.height for p in r) * k + 8 for r in rows_]
        sheet = Image.new('RGBA', (wide, sum(hs)), (116, 150, 80, 255)); y = 0
        for r, h in zip(rows_, hs):
            x = 0
            for p in r: q = p.resize((p.width * k, p.height * k), 0); sheet.alpha_composite(q, (x, y + h - q.height - 8)); x += q.width + 8
            y += h
        sheet.save(sys.argv[1])


if __name__ == '__main__':
    main()
