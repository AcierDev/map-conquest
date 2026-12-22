"""The Heavy and Fortress turrets: bigger pictures than the other defences (tools/pixel_sprites.py draws the Gun turret).

Each is a fixed base and a gun that turns (drawn pointing right), plus the whole thing for cards and the zoomed-out icon. The Heavy
is 40x40 pixels and the Fortress 48x48, at the same pixel size on the map as the 32x32 ones (`size` in CFG.turret.levels).

    python tools/turret_sprites.py
"""
import math
import pixel_sprites as ps
from PIL import Image

rbox, TAU = ps.rbox, math.tau


class Px(ps.Sprite):
    """A sprite whose shapes are measured in its own pixels, from its centre."""
    def _cells(self, inside, tx=0.0, ty=0.0, s=1.0):
        return super()._cells(inside, tx, ty, 30 / ps.N)


def P(r, a):
    return (math.cos(a) * r, math.sin(a) * r)


def octagon(r, d=0.0):
    return [(P(r, TAU / 16 + k * TAU / 8)[0] + d, P(r, TAU / 16 + k * TAU / 8)[1] + d) for k in range(8)]


def blades(s, n, r0, r1, w, off, lit, dark):
    """A ring of steel blades, each with a lit and a shaded side."""
    for k in range(n):
        a = off + k * TAU / n
        left, right, tip, mid = P(r0, a - w), P(r0, a + w), P(r1, a), P(r0 - 1, a)
        up = math.cos(a - w + 2.36) > math.cos(a + w + 2.36)
        s.poly([left, tip, mid], lit if up else dark); s.poly([mid, tip, right], dark if up else lit)


def barrel(s, y, w, x0, x1, glow):
    s.poly(rbox(x0, y - w / 2 - 1, x1 - x0, w + 2, 0), '#0d0f12'); s.poly(rbox(x0, y - w / 2, x1 - x0 - 1, w, 0), '#5d656f')
    s.poly(rbox(x0, y - w / 2, x1 - x0 - 1, max(1, w * .34), 0), '#a7b0ba')
    s.poly(rbox(x1 - 4, y - w / 2 - 1, 3, w + 2, 0), '#22262c'); s.poly(rbox(x1 - 4, y - w / 2 - 1, 3, 1, 0), '#5a626c')   # muzzle brake
    s.poly(rbox(x1 - 1, y - w / 2 + .5, 1, w - 1, 0), glow)


# The Heavy turret: four blades round a steel ring, two cannons, one amber visor.
def heavy_base(s):
    s.blob_shadow(2, 3, 17, 16)
    blades(s, 4, 12, 19.3, .3, TAU / 8, '#9aa3ae', '#4a515b')
    s.poly(octagon(15.4), '#14161a'); s.poly(octagon(14.5, -.4), '#565d67'); s.poly(octagon(13), '#343942')
    for k in range(8):
        s.disc(*P(13.6, TAU / 16 + k * TAU / 8), .9, '#c2cad3')
    s.disc(0, 0, 11.4, '#14110d'); s.disc(0, 0, 10.6, '#a8650f'); s.disc(0, 0, 9.8, '#1c1712')


def heavy_gun(s):
    for y in (-3.6, 3.6):
        barrel(s, y, 3.4, 2, 18.6, '#f2a53a')
    s.poly([(-9, -4), (-5, -8.6), (5, -8.6), (8, -5), (8, 5), (5, 8.6), (-5, 8.6), (-9, 4)], '#0f1114')
    s.poly([(-8, -3.6), (-4.6, -7.6), (4.6, -7.6), (7, -4.6), (7, 4.6), (4.6, 7.6), (-4.6, 7.6), (-8, 3.6)], '#4b533a')
    s.poly([(-8, -3.6), (-4.6, -7.6), (4.6, -7.6), (7, -4.6), (4, -4), (-4.6, -4)], '#7d8a58')
    s.poly(rbox(1.4, -5, 2.8, 10, 0), '#14161a'); s.poly(rbox(2.2, -4, 1.4, 8, 0), '#f2a53a')                               # visor
    for x in (-5.5, -3):
        s.poly(rbox(x, -2.4, 1.2, 4.8, 0), '#23281a')


# The Fortress turret: a black steel star of blades round a furnace, four heavy cannons, two red eyes.
def fortress_base(s):
    s.blob_shadow(2, 4, 21, 19)
    blades(s, 8, 15, 23.5, .27, TAU / 16, '#9aa3ae', '#4a515b'); blades(s, 8, 15, 20, .2, 0, '#7b848f', '#3a4049')
    s.poly(octagon(19), '#14161a'); s.poly(octagon(18, -.4), '#4a515b'); s.poly(octagon(16.6), '#2a2e35')
    for k in range(8):
        s.disc(*P(17, TAU / 16 + k * TAU / 8), 1.1, '#c2cad3')
    s.disc(0, 0, 15, '#0f0b0b'); s.disc(0, 0, 14.2, '#b3200f'); s.disc(0, 0, 13.2, '#ff5a2e'); s.disc(0, 0, 11.6, '#190c0b')


def fortress_gun(s):
    for y in (-7.5, -2.5, 2.5, 7.5):
        barrel(s, y, 3, 2, 22, '#ff5a2e')
    s.poly([(-11, -5), (-6, -11), (6, -11), (10, -6), (10, 6), (6, 11), (-6, 11), (-11, 5)], '#0f1114')
    s.poly([(-10, -4.6), (-5.6, -10), (5.6, -10), (9, -5.6), (9, 5.6), (5.6, 10), (-5.6, 10), (-10, 4.6)], '#31363e')
    s.poly([(-10, -4.6), (-5.6, -10), (5.6, -10), (9, -5.6), (6, -5), (-6, -5)], '#59616c')
    s.poly([(4, -9), (6, -9), (6, 9), (4, 9)], '#14161a')
    s.poly([(0, -6), (6, -2.4), (0, -1.6)], '#ff3b24'); s.poly([(0, 6), (6, 2.4), (0, 1.6)], '#ff3b24')                     # eyes
    s.px(26, 20, '#ffd27a'); s.px(26, 27, '#ffd27a')
    for x in (-8, -5.5, -3):
        s.poly(rbox(x, -3, 1.2, 6, 0), '#14161a')


def draw(part, gun=False):
    s = Px()
    part(s)
    if gun:
        s.sh = set()                                                       # the base casts the shadow
    s.outline('#0b0c0f')
    return s.image()


if __name__ == '__main__':
    for level, size, base, gun in ((2, 40, heavy_base, heavy_gun), (3, 48, fortress_base, fortress_gun)):
        ps.N = size
        b, g = draw(base), draw(gun, True)
        whole = b.copy(); whole.alpha_composite(g.rotate(30, resample=Image.NEAREST))
        for name, img in ((f'turretBase{level}', b), (f'turretGun{level}', g), (f'turret{level}', whole)):
            img.save(ps.OUT / f'{name}.png'); print('wrote', name)
        ps.N = 32
