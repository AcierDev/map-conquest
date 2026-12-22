"""A home city's centre from Metropolis up: today's look (settle4's towers, windows and little red-roof houses, the same
colours), grown taller and wider at each level, and the Megalopolis's landmark, a stepped spire. Their ruins too.

    python tools/city_sprites.py    # writes cityMetro, cityMega, cityMegalo (44, 56, 72 px) and ruinMetro, ruinMega, ruinMegalo

Drawn at the same pixel size as the 32x32 pictures: GROWN_CITY in prototype/pictures.js says how many tiles across each is.
"""
import pixel_sprites as ps

# settle4's colours: outline, red light, steel, pale/mid/dark tower faces, lit window, darkest face, roof, wall
C = {'a': '#2a1f1a', 'b': '#d64045', 'c': '#7d858f', 'd': '#a3b4c6', 'e': '#7c8fa4', 'f': '#5f6b7d', 'g': '#f2d98a',
     'h': '#3f4857', 'i': '#e07a54', 'j': '#c9553a', 'k': '#8f3526', 'l': '#e8d3a8', 'm': '#4e3a33', 'n': '#c9b088'}
KIND = {'D': ('f', 'h'), 'L': ('e', 'f'), 'P': ('d', 'e')}   # a tower's body and its shaded right side: dark, light, pale


class Can:
    def __init__(s, w):
        s.w, s.px = w, {}
    def put(s, x, y, ch):
        if 0 <= x < s.w and 0 <= y < s.w: s.px[(x, y)] = ch
    def rect(s, x0, y0, x1, y1, ch):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1): s.put(x, y, ch)
    def stamp(s, rows, x0, y0):
        for dy, r in enumerate(rows):
            for dx, ch in enumerate(r):
                if ch != '.': s.put(x0 + dx, y0 + dy, ch)
    def image(s):
        ps.N = s.w
        sp = ps.Sprite()
        for (x, y), ch in s.px.items(): sp.g[y][x] = C[ch]
        img = sp.image(shadow=(s.w // 2, s.w - 3, int(s.w * 0.42)))
        ps.N = 32
        return img


def tower(c, x0, w, top, base, kind='L', antenna=False):
    """one of settle4's towers: outline, a pale top row, the body with a 2-px shaded right side, windows every 3rd row"""
    body, shade = KIND[kind]
    c.rect(x0, top, x0 + w - 1, base, 'a')
    c.rect(x0 + 1, top + 1, x0 + w - 2, top + 1, 'd')
    c.rect(x0 + 1, top + 2, x0 + w - 2, base - 1, body)
    c.rect(x0 + w - 3, top + 2, x0 + w - 2, base - 1, shade)
    for y in range(top + 3, base - 1, 3):
        for x in range(x0 + 2, x0 + w - 3, 2): c.put(x, y, 'g')
    if antenna:
        m = x0 + w // 2
        c.stamp(['a', 'a', 'b', 'c'], m, top - 4)
        for y in (top - 2, top - 1): c.put(m - 1, y, 'a'); c.put(m + 1, y, 'a')


HOUSE = ['....aa....', '...aija...', '..aiijja..', '.aiiijjja.', 'akkkkkkkka', '.allmmlna.', '.allmmlna.', '.allmmlna.', '..aaaaaa..']
def little_house(c, x0, base):
    c.stamp(HOUSE, x0, base - 8)


def spire(c, m, top, base):
    """the Megalopolis's landmark: setbacks narrowing upward, gold on each ledge, then a needle with a red light"""
    H, bot = base - top - 8, base
    for w, f in ((15, 0.62), (13, 0.42), (11, 0.24), (9, 0.1), (7, 0.0)):
        t, x0 = top + 8 + int(H * f), m - w // 2
        low = bot - (1 if bot == base else 0)
        c.rect(x0, t, x0 + w - 1, bot, 'a')
        c.rect(x0 + 1, t + 1, x0 + w - 2, low, 'e')
        c.rect(x0 + w - 3, t + 1, x0 + w - 2, low, 'f')
        c.rect(x0 + 1, t + 1, x0 + w - 2, t + 1, 'g')
        for y in range(t + 3, bot - 1, 3):
            for x in range(x0 + 2, x0 + w - 3, 2): c.put(x, y, 'g')
        bot = t
    for y in range(top + 1, top + 9): c.put(m - 1, y, 'a'); c.put(m, y, 'c'); c.put(m + 1, y, 'a')
    c.put(m, top, 'a'); c.put(m, top + 1, 'b')


def metro(W=48):
    """settle4's three towers, taller: a dark one left, the tall light one with its mast, a pale one right; two low ones
    at the sides, so it stands wider than a Grand City"""
    c, base, m = Can(W), W - 4, W // 2
    H = lambda f: base - int((W - 9) * f)
    tower(c, m - 19, 8, H(0.36), base - 2, 'P'); tower(c, m + 11, 8, H(0.32), base - 2, 'D')
    tower(c, m - 13, 9, H(0.62), base, 'D')
    tower(c, m + 4, 10, H(0.52), base, 'P')
    tower(c, m - 5, 10, H(0.95), base, 'L', antenna=True)
    for x in (m - 22, m - 11, m + 1, m + 12): little_house(c, x, base + 1)
    return c.image()


def mega(W=56):
    """five towers in two rows, the middle one tallest"""
    c, base, m = Can(W), W - 4, W // 2
    H = lambda f: base - int((W - 9) * f)
    tower(c, m - 20, 9, H(0.5), base - 3, 'P'); tower(c, m + 11, 9, H(0.56), base - 3, 'P')
    tower(c, m - 14, 9, H(0.72), base, 'D'); tower(c, m + 5, 10, H(0.78), base, 'L', antenna=True)
    tower(c, m - 6, 11, H(0.97), base, 'L', antenna=True)
    for x in (m - 25, m - 12, m + 3, m + 15): little_house(c, x, base + 1)
    return c.image()


def megalo(W=76):
    """the spire in the middle, far above a skyline of the same towers, little houses along the foot"""
    c, base, m = Can(W), W - 4, W // 2
    H = lambda f: base - int((W - 9) * f)
    tower(c, m - 34, 9, H(0.3), base - 4, 'D'); tower(c, m + 25, 9, H(0.33), base - 4, 'P')
    tower(c, m - 27, 9, H(0.42), base - 3, 'P'); tower(c, m + 18, 9, H(0.46), base - 3, 'L')
    tower(c, m - 20, 9, H(0.54), base - 2, 'D'); tower(c, m + 12, 9, H(0.58), base - 2, 'P')
    tower(c, m - 13, 9, H(0.65), base, 'L', antenna=True); tower(c, m + 5, 10, H(0.62), base, 'D')
    spire(c, m, 1, base)
    for x in (m - 37, m - 25, m - 14, m - 4, m + 6, m + 16, m + 27): little_house(c, x, base + 1)
    return c.image()


CITIES = {'cityMetro': metro, 'cityMega': mega, 'cityMegalo': megalo}
RUINS = {'ruinMetro': ('cityMetro', 15), 'ruinMega': ('cityMega', 16), 'ruinMegalo': ('cityMegalo', 17)}   # (the city, a seed)


def main():
    for name, make in CITIES.items():
        make().save(ps.OUT / f'{name}.png')
        print('wrote', name)
    for name, (city, seed) in RUINS.items():   # knocked down like ruin1-3, at the city's own size
        ps.N = CITIES[city]().width
        ps.ruinify(city, seed, keep=(0.4, 0.85), heap=4 + ps.N // 24).save(ps.OUT / f'{name}.png')
        ps.N = 32
        print('wrote', name)


if __name__ == '__main__':
    main()
