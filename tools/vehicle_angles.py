"""Angle skins for vehicles: each vehicle is a small model of coloured blocks (voxels), rendered as 32x32 pixel art
from 8 headings in the game's top-down three-quarter view, lit from the top left like every other sprite.

    python tools/vehicle_angles.py            # writes prototype/sprites/angles/<name>.png, one strip of 24 frames each
    python tools/vehicle_angles.py --sheet    # also the preview sheet, tools/previews/vehicle_angles.png

A strip is 24 square frames of 64x64, left to right, heading 0, 15, ... 345 degrees on screen (0 = facing right,
90 = facing down the screen). The game draws the frame nearest a vehicle's heading (see drawAngled).

Model axes: f = forward (the way it drives), s = to its right, z = up. One voxel = one pixel.
"""
import math
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
PREVIEW = ROOT / 'tools' / 'previews'
N = 32
OUTLINE = (42, 31, 26, 255)
SQUASH = 0.62          # how flat the ground looks (1 = straight down, 0 = side on)
RISE = 0.85            # how tall one voxel stands on screen


def hexrgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def shade(rgb, k):
    if k >= 1:
        return tuple(int(c + (255 - c) * (k - 1)) for c in rgb)
    return tuple(int(c * k) for c in rgb)


class Model:
    def __init__(self, shadow=True):
        self.v = {}
        self.shadow = shadow                               # boats float: no ground shadow
        self.details = []                                  # fine detail, painted after cutting the voxels (see fine)

    def paint(self, test, col):
        """Fine detail: recolour every fine voxel (f, s, z, in half-voxels at K=2) for which test(f, s, z) holds."""
        self.details.append((test, hexrgb(col)))

    def box(self, f0, f1, s0, s1, z0, z1, col):
        for f in range(f0, f1 + 1):
            for s in range(s0, s1 + 1):
                for z in range(z0, z1 + 1):
                    self.v[(f, s, z)] = hexrgb(col) if isinstance(col, str) else col

    def hull(self, f0, f1, half, z0, z1, col, bow=4, stern=1):
        """A hull: full width amidships, narrowing to a point over `bow` voxels at the front."""
        for f in range(f0, f1 + 1):
            w = half
            if f > f1 - bow:
                w = max(0, round(half * (f1 - f) / bow))
            if f < f0 + stern:
                w = max(0, half - 1)
            for s in range(-w, w + 1):
                for z in range(z0, z1 + 1):
                    self.v[(f, s, z)] = hexrgb(col)

    def fine(self, K):
        """The same model with every voxel cut into K x K x K: rotated, its edges come out K times smoother."""
        m = Model(self.shadow)
        for (f, s, z), col in self.v.items():
            for i in range(K):
                for j in range(K):
                    for k in range(K):
                        m.v[(f * K + i, s * K + j, z * K + k)] = col
        for test, col in self.details:
            for key in m.v:
                if test(*[c * 2 // K for c in key]):
                    m.v[key] = col
        return m

    def render(self, heading, K=1):
        """heading in radians, 0 = facing right on screen, pi/2 = facing down the screen. K = pixels per voxel."""
        if K > 1:
            return self.fine(K)._render(heading, N * K, K)
        return self._render(heading, N, 1)

    def _render(self, heading, N, K):
        ca, sa = math.cos(heading), math.sin(heading)
        lx, ly = -0.7, -0.7                                  # light from the top left (screen)
        pts = []
        for (f, s, z), col in self.v.items():
            wx = f * ca - s * sa
            wy = f * sa + s * ca
            top = (f, s, z + 1) not in self.v
            # brightest exposed side, by how much its normal faces the light
            best = None
            for (df, ds) in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                if (f + df, s + ds, z) in self.v:
                    continue
                nx, ny = df * ca - ds * sa, df * sa + ds * ca
                if ny < -0.3:
                    continue                                 # faces away from the viewer
                lit = -(nx * lx + ny * ly)
                best = lit if best is None else max(best, lit)
            if top:
                c = shade(col, 1.18)
            elif best is not None:
                c = shade(col, 0.82 + 0.22 * best)
            else:
                c = shade(col, 0.7)
            pts.append((wy, z, wx, c, top))
        pts.sort(key=lambda p: (p[0], p[1]))                 # back to front, bottom to top
        img = Image.new('RGBA', (N, N), (0, 0, 0, 0))
        px = img.load()
        cx, cy = N / 2 - (K - 1) / 2, N / 2 + 4 * K
        shadow = set()
        for (f, s_, z) in self.v:                          # the footprint on the ground, a little to the lower right
            wx, wy = f * ca - s_ * sa, f * sa + s_ * ca
            X, Y = int(math.floor(cx + wx + 1)), int(math.floor(cy + wy * SQUASH + 1))
            for dx in (0, 1):
                for dy in (0, 1):
                    shadow.add((X + dx - 1, Y + dy - 1))
        for wy, z, wx, c, top in pts:
            x = cx + wx
            y = cy + wy * SQUASH - z * RISE
            for dx in (0, 1):
                for dy in (0, 1):
                    X, Y = int(math.floor(x)) + dx - 1, int(math.floor(y)) + dy - 1
                    if 0 <= X < N and 0 <= Y < N and (dx == 0 or dy == 0 or True):
                        px[X, Y] = c + (255,)
        # dark outline round the silhouette, then a soft shadow on the ground
        solid = {(x, y) for y in range(N) for x in range(N) if px[x, y][3]}
        for x, y in solid:
            for ddx, ddy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                X, Y = x + ddx, y + ddy
                if 0 <= X < N and 0 <= Y < N and (X, Y) not in solid:
                    px[X, Y] = OUTLINE
        if self.shadow:
            for X, Y in shadow:
                if 0 <= X < N and 0 <= Y < N and not px[X, Y][3]:
                    px[X, Y] = (0, 0, 0, 56)
        return img


def truck():
    m = Model()
    for f in (-5, 4):                                       # wheels, sticking out a little past the body
        for s in (-5, 5):
            m.box(f - 1, f, s, s, 0, 2, '#1d2126')
            m.box(f - 1, f, s, s, 1, 1, '#8d969e')
    m.box(-8, 7, -3, 3, 1, 1, '#4c535b')                    # chassis
    m.box(-8, 2, -4, 4, 2, 2, '#8a6440')                    # flatbed
    m.box(3, 7, -4, 4, 2, 5, '#2f7de1')                     # cab
    m.box(7, 7, -3, 3, 4, 5, '#bfe9fb')                     # windscreen
    m.box(3, 6, -4, 4, 6, 6, '#2a63b8')                     # cab roof
    m.box(-7, -4, -3, 0, 3, 5, '#a67c52')                   # crates
    m.box(-3, 0, 0, 3, 3, 4, '#8d969e')
    m.box(-7, -5, 1, 3, 3, 3, '#c9553a')
    m.paint(lambda f, s, z: f == 15 and z in (6, 7) and abs(s) in (6, 7), '#ffe58a')        # headlights
    m.paint(lambda f, s, z: f == 15 and 4 <= z <= 6 and -4 <= s <= 5, '#3b424a')          # grille
    m.paint(lambda f, s, z: s in (-8, 9) and 8 <= f <= 11 and 8 <= z <= 10, '#bfe9fb')   # side windows
    m.paint(lambda f, s, z: s in (-8, 9) and 6 <= f <= 13 and z == 4, '#1f4f99')         # a dark stripe along the cab
    return m


def boat():
    m = Model(shadow=False)
    m.hull(-7, 7, 3, 0, 1, '#6b4a2b', bow=5)
    m.hull(-7, 7, 3, 2, 2, '#a67c52', bow=5)
    m.hull(-6, 5, 2, 2, 2, '#c99a6a', bow=4)                # deck
    m.box(0, 0, 0, 0, 3, 15, '#4e3a2b')                     # mast
    for z in range(4, 14):                                  # mainsail, behind the mast
        for f in range(-1 - (14 - z) // 2, 0):
            m.v[(f, 0, z)] = hexrgb('#eef0ea')
    for z in range(5, 13):                                  # jib, in front of it
        for f in range(1, 1 + (13 - z) // 2):
            m.v[(f, 0, z)] = hexrgb('#e2e4dc')
    m.box(-1, 0, 0, 0, 15, 15, '#d64045')                   # pennant
    m.paint(lambda f, s, z: z == 2, '#5a3d22')                  # a plank line along the hull
    m.paint(lambda f, s, z: z == 4 and f % 4 == 0, '#8a6440')    # deck planks
    return m


def ship():
    m = Model(shadow=False)
    m.hull(-13, 13, 4, 0, 1, '#2f3540', bow=6)
    m.hull(-13, 13, 4, 2, 3, '#b8432f', bow=6)
    m.hull(-12, 11, 3, 4, 4, '#7d858f', bow=5)               # deck
    for k, col in enumerate(('#2f7de1', '#e07a54', '#5aa55a', '#f2c14e')):   # containers
        f0 = -6 + k * 4
        m.box(f0, f0 + 2, -3, -1, 5, 6, col)
        m.box(f0, f0 + 2, 1, 3, 5, 6, ('#e07a54', '#2f7de1', '#f2c14e', '#5aa55a')[k])
    m.box(-12, -9, -3, 3, 5, 9, '#e8ecef')                   # bridge
    m.box(-9, -9, -2, 2, 8, 8, '#5fc4f0')                    # its windows
    m.box(-11, -10, -1, 1, 10, 11, '#d64045')                # funnel
    m.paint(lambda f, s, z: z == 4, '#eef0ea')                  # a white line at the waterline
    m.paint(lambda f, s, z: -24 <= f <= -17 and z in (15, 16) and (f + s) % 2 == 0, '#5fc4f0')   # bridge windows
    m.paint(lambda f, s, z: -22 <= f <= -19 and z == 22, '#2a1f1a')                              # funnel top
    return m


def engine():
    m = Model()
    for f in (-5, -1, 3):
        for s in (-3, 3):
            m.box(f - 1, f, s, s, 0, 2, '#1d2126')
    m.box(-8, 8, -2, 2, 1, 1, '#4c535b')                     # frame
    for f in range(-2, 8):                                   # a round boiler: wide in the middle, narrower top and bottom
        for s, z0, z1 in ((-1, 2, 6), (0, 2, 6), (1, 2, 6), (-2, 3, 5), (2, 3, 5)):
            m.box(f, f, s, s, z0, z1, '#2f3540')
    m.box(1, 1, -2, 2, 3, 6, '#f2c14e'); m.box(5, 5, -2, 2, 3, 6, '#f2c14e')   # brass bands
    m.box(8, 8, -1, 1, 3, 5, '#8d969e')                      # smokebox door
    m.box(6, 7, -1, 0, 7, 9, '#2a1f1a')                      # chimney
    m.box(9, 9, -2, 2, 1, 2, '#d64045')                      # buffer beam
    m.box(-8, -3, -3, 3, 2, 7, '#c9553a')                    # cab
    m.box(-8, -3, -3, 3, 8, 8, '#2f3540')                    # cab roof
    m.box(-3, -3, -2, 2, 5, 6, '#f2d98a')                    # lit window
    return m


def wagon(load=True):
    m = Model()
    for f in (-4, 4):
        for s in (-3, 3):
            m.box(f - 1, f, s, s, 0, 1, '#1d2126')
    m.box(-7, 7, -3, 3, 2, 2, '#6b4a2b')                     # floor
    for f, s0, s1 in ((-7, -3, 3), (7, -3, 3)):
        m.box(f, f, s0, s1, 3, 5, '#8a6440')
    m.box(-7, 7, -3, -3, 3, 5, '#8a6440'); m.box(-7, 7, 3, 3, 3, 5, '#a67c52')
    m.paint(lambda f, s, z: z == 8 and (abs(s) >= 6 or abs(f) >= 14), '#5a3d22')   # plank line on the sides
    if load:
        m.box(-6, -1, -2, 2, 3, 6, '#7a4f2c')                # a load of logs, heaped above the sides
        m.box(0, 6, -2, 2, 3, 6, '#9aa3ab')                  # and stone
        m.paint(lambda f, s, z: -12 <= f <= -2 and z == 13 and f % 3 == 0, '#5a3d22')  # the logs' ends
    return m


def crawler():
    """the Moon's truck: a pressurised white cabin on two tracks, a window band and a red stripe"""
    m = Model()
    for s in (-5, 5):                                         # tracks
        m.box(-8, 8, s - 1 if s < 0 else s, s if s < 0 else s + 1, 0, 2, '#2b3038')
    m.box(-8, 8, -6, 6, 1, 1, '#4c535b')
    m.paint(lambda f, s, z: abs(s) >= 10 and z in (1, 2, 3) and f % 3 == 0, '#6b737c')   # track links
    m.box(-7, 7, -4, 4, 3, 7, '#eef0f2')                      # cabin
    m.box(-6, 6, -3, 3, 8, 8, '#dfe3e6')                      # round roof
    m.box(8, 8, -3, 3, 4, 6, '#2c4a6e')                       # front window
    m.box(-6, -4, -1, 1, 9, 9, '#8d969e')                     # airlock hatch on top
    m.paint(lambda f, s, z: abs(s) >= 8 and z in (11, 12) and -10 <= f <= 12 and f % 4 != 0, '#2c4a6e')   # window band
    m.paint(lambda f, s, z: abs(s) >= 8 and z == 7, '#d64045')                     # stripe
    m.paint(lambda f, s, z: f == 17 and z in (12, 13) and abs(s) <= 6, '#7fb3e6')   # windscreen glint
    m.paint(lambda f, s, z: f == 17 and z == 8 and abs(s) in (5, 6), '#ffe58a')     # lamps
    return m


MODELS = {'truck': truck, 'crawler': crawler,'boat': boat, 'ship': ship, 'engine': engine, 'wagon': lambda: wagon(False), 'wagonFull': wagon}
HEADS = [k * math.pi / 12 for k in range(24)]                # every 15 degrees: right, then round through down, left, up
K = 2                                                        # pixels per voxel: 64x64 frames


def write_strips():
    out = ROOT / 'prototype' / 'sprites' / 'angles'
    out.mkdir(parents=True, exist_ok=True)
    for name, make in MODELS.items():
        m = make()
        strip = Image.new('RGBA', (N * K * len(HEADS), N * K), (0, 0, 0, 0))
        for c, a in enumerate(HEADS):
            strip.alpha_composite(m.render(a, K), (c * N * K, 0))
        strip.save(out / f'{name}.png')
        print('wrote', out / f'{name}.png', m.render(0, K).getbbox())


def write_sheet():
    PREVIEW.mkdir(parents=True, exist_ok=True)
    models = [(n, MODELS[n]()) for n in ('truck', 'boat', 'ship', 'engine', 'wagonFull')]
    S, pad = 3, 8
    C = N * K * S                                            # one cell of the sheet
    sheet = Image.new('RGBA', (len(HEADS) * (C + pad) + pad, len(models) * (C + pad) + pad), (134, 178, 146, 255))
    for r, (name, m) in enumerate(models):
        for c, a in enumerate(HEADS):
            if name in ('boat', 'ship'):                     # water under the boats
                sheet.paste(Image.new('RGBA', (C, C), (90, 150, 196, 255)), (pad + c * (C + pad), pad + r * (C + pad)))
            sheet.alpha_composite(m.render(a, K).resize((C, C), Image.NEAREST), (pad + c * (C + pad), pad + r * (C + pad)))
    sheet.save(PREVIEW / 'vehicle_angles.png')
    print('wrote', PREVIEW / 'vehicle_angles.png')


if __name__ == '__main__':
    import sys
    write_strips()
    if '--sheet' in sys.argv:
        write_sheet()
