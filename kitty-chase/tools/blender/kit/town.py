"""Kitty Chase: the town's architecture.   blender -b --python town.py -- <out.glb> [asset name prefixes]
Houses stand with their front on z = 0 facing +Z and their body behind it. Colour 1 = the wall, colour 2 = shutters / awning."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

WALL = Mat(PLASTER, 0xffffff, 1)
CREAM = Mat(TRIM, 0xfbf1df)
STN = Mat(STONE, 0xf3e8d4)
IRON = Mat(METAL, 0x2b3238)
SHUT = Mat(PAINTWOOD, 0xffffff, 2, uvs=0.32)
SHUTF = Mat(PAINTWOOD, 0xf4f4f4, 2, uvs=2)
WHITEW = Mat(PAINTWOOD, 0xfaf5ea, uvs=2)
TILES = Mat(ROOF, 0xffffff)
CLAYR = Mat(CLAY, 0xc96a40)
POT = Mat(CLAY, 0xc8734a)
OAK = Mat(WOOD, 0xffffff)
DARKW = Mat(WOOD, 0x9a7a62)
CLOTH = Mat(CANVAS, 0xfff6e4)
CLOTH2 = Mat(CANVAS, 0xffffff, 2)
LEAF = Mat(0, 0xffffff, group='leaf')
BRASS = Mat(METAL, 0xe0a848)


def outline(x, y, w, h, rise=0.0, n=8, grow=0.0):
    """an opening: straight sides, a flat (rise 0), segmental or round (rise = w / 2) head; counter-clockwise from bottom left"""
    a, b, w2 = x - w / 2 - grow, x + w / 2 + grow, w / 2 + grow
    t = y + h + grow
    if rise <= 0:
        return [(a, y), (b, y), (b, t), (a, t)]
    r2 = rise + grow * 0.4
    s = t - r2
    return [(a, y), (b, y)] + [(x + math.cos(i / n * PI) * w2, s + math.sin(i / n * PI) * r2) for i in range(n + 1)]


def window(k, o, lod):
    x, y, w, h, rise = o['x'], o['y'], o['w'], o['h'], o.get('rise', 0)
    z = -0.2
    n = 8 if lod == 0 else 5 if lod == 1 else 3
    lit = o.get('lit', 0)
    # the pane: dark glass, lighter toward the top, with drawn-back curtains as paler sides
    cur = o.get('curtain', 0)

    def tone(u, v):
        c = np.array([0.055, 0.115, 0.15]) * (1 - v) + np.array([0.20, 0.36, 0.43]) * v
        if lit:
            c = np.array([1.0, 0.72, 0.36]) * (0.55 + 0.4 * v)
        if cur and abs(u - 0.5) > 0.27 + 0.1 * v:
            c = np.array([0.82, 0.76, 0.66]) * (0.55 + 0.35 * v)
        return c
    if rise and lod < 2:
        k.shape([outline(x, y, w, h, rise, n)], 0.01, Mat(GLASS, 0x47707f if not lit else 0xffc878, glow=0.3 * lit), z=z)
        if cur:
            for s_ in (-1, 1):
                k.box(w * 0.2, h - rise, 0.02, x + s_ * w * 0.38, y, z + 0.005, Mat(CANVAS, 0xe6dccb), r=0)
    else:
        k.grid(lambda u, v: (x + (u - 0.5) * w, y + v * h, z), 8 if cur else 1, 2, Mat(GLASS, 0xffffff, glow=0.3 * lit), col=tone, uv=lambda u, v: (u * w / 1.5, v * h / 1.5))
    fr = o.get('frame', WHITEW)
    if lod < 2:
        t = 0.075
        if rise:
            k.shape([outline(x, y, w, h, rise, n), outline(x, y + t, w - 2 * t, h - 2 * t, max(0.02, rise - t), n)], 0.07, fr, bevel=0.012, z=z + 0.07)
        else:
            for s_ in (-1, 1):
                k.box(t, h, 0.07, x + s_ * (w / 2 - t / 2), y, z + 0.035, fr, r=0.01, skip='k')
            for yy in (y, y + h - t):
                k.box(w, t, 0.07, x, yy, z + 0.035, fr, r=0.01, skip='k')
        if w > 0.7:
            k.box(0.07, h - rise * 0.05, 0.085, x, y, z + 0.035, fr, r=0.012, skip='kbt')
        for j in range(1, o.get('bars', 2) + (1 if lod == 0 else 0)):
            if lod == 0:
                k.box(w - 0.1, 0.035, 0.05, x, y + (h - rise) * j / (o.get('bars', 2) + 1) * (1.0 if rise else 1.0), z + 0.03, fr, r=0, skip='klrb')
    # the moulded surround
    if o.get('surround', True):
        g = 0.15
        if lod < 2:
            ol = outline(x, y, w, h, rise, n)
            k.shape([outline(x, y, w, h, rise, n, g), ol], 0.075, CREAM, bevel=0.02, z=0.07)
            if o.get('key'):
                k.box(0.2, 0.36, 0.1, x, y + h - 0.06, 0.08, CREAM, r=0.025, taper=1.25, skip='k')
            if o.get('hood') and not rise:
                k.box(w + 0.56, 0.1, 0.24, x, y + h + g, 0.1, CREAM, r=0.03, skip='k')
        else:
            k.shape([outline(x, y, w, h, rise, n, g), outline(x, y, w, h, rise, n)], 0.05, CREAM, z=0.045)
    if o.get('sill', True):
        k.box(w + 0.46, 0.1, 0.3, x, y - 0.1, 0.1, CREAM, r=0.03, skip='k')
        if lod == 0:
            for s_ in (-1, 1):
                k.box(0.12, 0.14, 0.14, x + s_ * (w / 2 + 0.05), y - 0.235, 0.08, CREAM, r=0.025, skip='k')
    if o.get('shutters'):
        sw = w * 0.5
        for s_ in (-1, 1):
            with k.at(x + s_ * (w / 2 + 0.16), y, 0.05, ry=-s_ * o.get('open', 0.12)):
                cx = s_ * sw / 2
                if lod < 2:
                    k.box(sw, h, 0.035, cx, 0, 0.02, SHUT, r=0.008, skip='k')
                    for q in (-1, 1):
                        k.box(0.065, h, 0.03, cx + q * (sw / 2 - 0.0325), 0, 0.045, SHUTF, r=0.01, skip='k')
                    for yy in ((0, h * 0.5 - 0.04, h - 0.09) if lod == 0 else (0, h - 0.09)):
                        k.box(sw - 0.12, 0.09, 0.03, cx, yy, 0.045, SHUTF, r=0.01, skip='klr')
                    if lod == 0:
                        for yy in (0.2, h - 0.25):
                            k.box(0.1, 0.03, 0.02, cx - s_ * (sw / 2 - 0.02), yy, 0.065, IRON, r=0.005)
                else:
                    k.box(sw, h, 0.05, cx, 0, 0.02, SHUT, r=0, skip='kb')
    if o.get('box'):
        flowerbox(k, lod, x, y - 0.06, 0.3, w + 0.3, o['box'])


def flowerbox(k, lod, x, y, z, w, cell):
    k.box(w, 0.22, 0.24, x, y, z, POT, r=0.03, skip='k')
    if lod == 0:
        k.box(w + 0.05, 0.05, 0.29, x, y + 0.18, z, POT, r=0.02, skip='k')
    n = [max(5, int(w * 6)), max(3, int(w * 3)), 2][lod]
    s = [0.42, 0.56, 0.95][lod]
    k.cards([(x + (i + 0.5) / n * w - w / 2 + k.r(-0.05, 0.05), y + 0.32 + k.r(-0.06, 0.12), z + 0.08 + k.r(-0.05, 0.1), s * k.r(0.85, 1.15)) for i in range(n)], LEAF, (x, y - 0.2, z - 0.5), cell, wob=0.25)


def balcony(k, lod, x, y, w, d=0.95, plants=3, belly=0.09):
    k.box(w, 0.14, d, x, y - 0.14, d / 2, CREAM, r=0.045, skip='k')
    if lod < 2:
        k.box(w - 0.16, 0.08, d - 0.1, x, y - 0.21, d / 2 - 0.05, CREAM, r=0.03, skip='k')
        for s_ in (-1, 1):
            with k.at(x + s_ * (w / 2 - 0.35), y - 0.2, 0):
                k.shape([[(0, 0), (0, -0.5), (0.12, -0.44), (0.2, -0.26), (0.42, -0.16), (d * 0.72, -0.1), (d * 0.72, 0)]], 0.16, CREAM, bevel=0.02) if False else None
                with k.at(ry=-PI / 2):
                    k.shape([[(0, 0), (0, -0.55), (0.1, -0.5), (0.18, -0.3), (0.4, -0.18), (d * 0.75, -0.12), (d * 0.75, 0)]], 0.18, CREAM, bevel=0.025, z=0.09, skip_back=False)
    H, z = 0.98, d - 0.08
    x0, x1 = x - w / 2 + 0.07, x + w / 2 - 0.07
    path = [(x0, 0), (x0, z), (x1, z), (x1, 0)]
    for yy, r in ((H, 0.032), (0.08, 0.018)) + (((H - 0.14, 0.014),) if lod == 0 else ()):
        for (ax, az), (bx, bz) in zip(path[:-1], path[1:]):
            k.tube([(ax, y + yy, az), (bx, y + yy, bz)], r, IRON, seg=6)
    sp = [0.125, 0.3, 0.75][lod]
    for (ax, az), (bx, bz) in zip(path[:-1], path[1:]):
        L = math.hypot(bx - ax, bz - az)
        n = max(1, round(L / sp))
        ox, oz = (0, 1) if az == bz else (-1 if ax == x0 else 1, 0)
        for i in range(n + 1):
            px, pz = ax + (bx - ax) * i / n, az + (bz - az) * i / n
            if lod == 0:
                k.tube([(px, y + 0.06, pz), (px + ox * belly, y + 0.2, pz + oz * belly), (px + ox * belly * 0.75, y + 0.42, pz + oz * belly * 0.75), (px, y + 0.68, pz), (px, y + H, pz)], 0.0105, IRON, seg=4)
            else:
                k.box(0.024, H - 0.05, 0.024, px, y + 0.05, pz, IRON, r=0, skip='bt')
    for i in range(plants if lod < 2 else 1):
        px = x0 + 0.25 + (x1 - x0 - 0.5) * (i / max(1, plants - 1) if plants > 1 else 0.5)
        flowerbox(k, lod, px, y + H - 0.3, z + 0.16, 0.55, k.pick([2, 3, 14]))


def awning(k, lod, x, y, w, dep=1.5, drop=0.75, mat2=CLOTH2, stripes=None):
    """striped canvas on iron arms: it sags a little between its arms and ends in a scalloped valance"""
    n = stripes or max(5, int(round(w / 0.36)) | 1)
    if lod == 2:
        n = max(3, n // 2 | 1)
    sw = w / n

    def prof(v):
        return y - drop * (v ** 1.35), dep * (1 - (1 - v) ** 1.25)
    for i in range(n):
        m = mat2 if i % 2 == 0 else CLOTH
        a = x - w / 2 + i * sw

        def f(u, v, a=a):
            yy, zz = prof(v)
            q = (a + u * sw - x) / (w / 2)
            return (a + u * sw, yy - 0.05 * math.sin(v * PI) * (1 - q ** 4), zz)
        k.grid(f, 1, 5 if lod == 0 else 2, m, both=True, uv=lambda u, v: (u * sw / 0.8, v * 2))
        yb, zb = prof(1)
        if lod < 2:
            ns = 6 if lod == 0 else 3
            V = [(a, yb, zb), (a + sw, yb, zb)] + [(a + sw / 2 + math.cos(j / ns * PI) * sw / 2, yb - 0.14 - math.sin(j / ns * PI) * 0.12, zb + 0.015) for j in range(ns + 1)]
            sg = [0, 0] + [0.35] * (ns + 1)
            F = [list(range(len(V)))]
            for ff in (F[0], F[0][::-1]):
                k.add(V, [ff], m, sway=sg, uv=[(p[0], p[1]) for p in V])
    yb, zb = prof(1)
    k.tube([(x - w / 2, yb, zb), (x + w / 2, yb, zb)], 0.022, WHITEW.but(layer=METAL), seg=5)
    if lod < 2:
        for s_ in (-1, 1):
            k.tube([(x + s_ * (w / 2 - 0.06), y - drop - 0.35, 0.02), (x + s_ * (w / 2 - 0.06), yb - 0.02, zb)], 0.016, IRON, seg=4)
    k.box(w + 0.1, 0.12, 0.16, x, y - 0.04, 0.08, SHUTF, r=0.03, skip='k')


def loaf(k, x, y, z, s, col, ry=0.0):
    with k.at(x, y, z, ry=ry):
        k.blob(0.13 * s, 0, 0.05 * s, 0, Mat(CLAY, col), sc=(1.5, 0.75, 0.85), sub=2, rough=0.06, freq=2)


def goods(k, lod, kind, w, y, z, d):
    """what the shop sells, laid out on a stepped counter w wide whose top is at y"""
    r = k.r
    steps = 3 if lod == 0 else 2
    for s_ in range(steps):
        yy, zz = y + s_ * 0.24, z - s_ * d / steps
        k.box(w, 0.05, d / steps + 0.02, 0, yy - 0.05, zz, OAK, r=0.012, skip='kb')
        k.box(w, 0.24, 0.03, 0, yy - 0.28, zz + d / steps / 2, OAK, r=0, skip='kbt')
        n = [int(w / 0.3), int(w / 0.5), 0][lod]
        for i in range(n):
            px, pz = (i + 0.5) / n * w - w / 2 + r(-0.03, 0.03), zz + r(-0.03, 0.03)
            if kind == 'bakery':
                if s_ == 2:
                    k.lathe([(0.05, 0), (0.055, 0.02), (0.05, 0.34), (0.02, 0.4)], px, yy, pz, Mat(CLAY, k.pick([0xd99a4e, 0xe3ab62])), seg=7)
                else:
                    loaf(k, px, yy + 0.03, pz, r(0.85, 1.15), k.pick([0xc9833c, 0xdc9d53, 0xb87331, 0xe6b46e]), r(-0.6, 0.6))
            elif kind == 'fruit':
                c = [0xf08a24, 0xe2402f, 0xf5c83a, 0x7fb53c, 0x8f3f8f][int(px * 7.3 + s_ * 2 + 50) % 5]
                k.box(0.27, 0.12, 0.24, px, yy, pz, Mat(WICKER, 0xffffff), r=0.02, skip='b')
                for q in range(4 if lod == 0 else 1):
                    k.blob((0.062 if lod == 0 else 0.13), px + (math.cos(q * 1.26) * 0.065 if lod == 0 else 0), yy + 0.13 + 0.03 * (q == 4), pz + (math.sin(q * 1.26) * 0.055 if lod == 0 else 0), Mat(CLAY, c, angle=80), sub=1, sc=(1, 0.9, 1))
            elif kind == 'fish':
                if s_ == 0 and i == 0:
                    k.box(w - 0.1, 0.05, 0.3, 0, yy, zz, Mat(PLASTER, 0xf2fbff), r=0.02)
                if s_ < 2:
                    with k.at(px, yy + 0.07, pz, ry=0.3, rz=0.05):
                        c = k.pick([0x8fb3c4, 0xe88a68, 0x7f9fb8, 0xb9cbd4])
                        k.blob(0.13, 0, 0, 0, Mat(METAL, c), sc=(1.25, 0.42, 0.5), sub=2)
                        k.shape([[(0.13, 0), (0.24, 0.07), (0.21, 0), (0.24, -0.07)]], 0.015, Mat(METAL, c), skip_back=False)
                else:
                    k.box(0.24, 0.18, 0.2, px, yy, pz, Mat(PAINTWOOD, k.pick([0x2f7fa8, 0xf4efe4])), r=0.02, skip='b')
            elif kind == 'flower':
                k.lathe([(0.07, 0), (0.1, 0.16), (0.11, 0.18)], px, yy, pz, Mat(METAL, k.pick([0x9fb6b0, 0xcfd8d4, 0x7aa09b])), seg=8)
                k.cards([(px + r(-0.05, 0.05), yy + 0.3 + r(-0.05, 0.08), pz + r(-0.03, 0.05), 0.34) for _ in range(3 if lod == 0 else 1)], LEAF, (px, yy - 0.1, pz - 0.2), [2, 3, 4, 5, 14], wob=0.3)
            elif kind == 'ice':
                c = k.pick([0xf7a8c4, 0xa9dfc6, 0xfff0c2, 0x9a6b48, 0xc6a9ec, 0xffb95e])
                if s_ == 0:
                    k.box(0.27, 0.06, 0.3, px, yy, pz, Mat(METAL, 0xdfe6ea), r=0.015, skip='b')
                    k.blob(0.12, px, yy + 0.07, pz, Mat(CLAY, c), sc=(1, 0.7, 1.05), sub=2, rough=0.12, freq=2.4, seed=i)
                else:
                    k.lathe([(0.012, 0), (0.05, 0.16)], px, yy + 0.02, pz, Mat(WICKER, 0xf0c078), seg=8)
                    k.blob(0.062, px, yy + 0.2, pz, Mat(CLAY, c), sub=2, rough=0.08, freq=2)
                    if s_ == 2:
                        k.blob(0.05, px, yy + 0.28, pz, Mat(CLAY, k.pick([0xf7a8c4, 0xfff0c2, 0xa9dfc6])), sub=1)
            else:   # ceramics
                c = k.pick([0x2f7fa8, 0xf5efe2, 0x1f8f8a, 0xe0a23c, 0xc95f3f])
                k.lathe([(0.05, 0), (0.09, 0.08), (0.1, 0.16), (0.05, 0.25), (0.045, 0.28), (0.06, 0.3)], px, yy, pz, Mat(CLAY, c).but(layer=METAL), seg=9)
                if lod == 0:
                    k.lathe([(0.092, 0), (0.104, 0.05)], px, yy + 0.09, pz, Mat(METAL, 0xf5efe2 if c != 0xf5efe2 else 0x2f7fa8), seg=9, cap=False)


SIGN = dict(bakery=0, ice=1, fish=2, flower=3, cafe=4, ceramic=5, fruit=6, anchor=7)


def sign_uv(i):
    return (i % 4) / 4, (i // 4) / 4, (i % 4 + 1) / 4, (i // 4 + 1) / 4


def art(k, i, w, h, z=0.0, glow=0.0, rnd=False):
    """a picture from the art layer, centred on the current origin, facing +Z"""
    u0, v0, u1, v1 = sign_uv(i)
    m = Mat(ART, 0xffffff, glow=glow)
    if rnd:
        n = 20 if k.lod == 0 else 10
        V = [(0, 0, z)] + [(math.cos(j / n * TAU) * w / 2, math.sin(j / n * TAU) * h / 2, z) for j in range(n)]
        U = [((u0 + u1) / 2, (v0 + v1) / 2)] + [((u0 + u1) / 2 + math.cos(j / n * TAU) * (u1 - u0) * 0.49, (v0 + v1) / 2 - math.sin(j / n * TAU) * (v1 - v0) * 0.49) for j in range(n)]
        k.add(V, [(0, j + 1, (j + 1) % n + 1) for j in range(n)], m, uv=U)
    else:
        k.add([(-w / 2, -h / 2, z), (w / 2, -h / 2, z), (w / 2, h / 2, z), (-w / 2, h / 2, z)], [(0, 1, 2, 3)], m, uv=[(u0, v1), (u1, v1), (u1, v0), (u0, v0)])


def hangsign(k, lod, x, y, i, r=0.42):
    """a round picture sign on a scrolled iron bracket, readable from up and down the street"""
    if lod == 0:
        k.tube([(x, y, 0.02), (x, y + 0.02, 0.5), (x, y, 1.0)], 0.02, IRON, seg=5)
        k.tube([(x, y - 0.42, 0.02), (x, y - 0.3, 0.12), (x, y - 0.08, 0.3), (x, y, 0.55)], 0.014, IRON, seg=5)
    else:
        k.box(0.035, 0.035, 1.0, x, y, 0.5, IRON, r=0)
    with k.at(x, y - 0.12 - r, 0.6, rz=0):
        with k.at(ry=PI / 2):
            k.shape([[(math.cos(a / 24 * TAU) * r, math.sin(a / 24 * TAU) * r) for a in range(24 if lod == 0 else 12)]][0:1], 0.09, SHUTF, bevel=0.02, z=0.045, skip_back=False)
            art(k, i, r * 1.72, r * 1.72, 0.049, 0.06, True)
            with k.at(ry=PI):
                art(k, i, r * 1.72, r * 1.72, 0.049, 0.06, True)


def lantern(k, lod, x, y, z):
    if lod < 2:
        k.tube([(x, y + 0.3, 0.0), (x, y + 0.42, z * 0.5), (x, y + 0.3, z)], 0.014, IRON, seg=5)
    k.lathe([(0.05, 0), (0.085, 0.2)], x, y, z, Mat(GLASS, 0xffdf9a, glow=0.85), seg=6, cap=False)
    k.lathe([(0.115, 0), (0.07, 0.07), (0.02, 0.12)], x, y + 0.2, z, IRON, seg=6)
    k.lathe([(0.03, 0), (0.06, 0.02)], x, y - 0.02, z, IRON, seg=6)


def door(k, o, lod):
    x, w, h, rise = o['x'], o['w'], o['h'], o.get('rise', 0)
    n = 8 if lod == 0 else 5
    k.shape([outline(x, 0.12, w, h - 0.12, rise, n)], 0.05, SHUTF, z=-0.18)
    if lod < 2:
        for s_ in (-1, 1):
            for yy, hh in ((0.3, 0.62), (1.08, h - rise - 1.28)):
                if hh > 0.15:
                    k.box(w / 2 - 0.22, hh, 0.035, x + s_ * w / 4, yy, -0.165, SHUTF, r=0.015, skip='k')
        k.box(0.02, h - 0.2, 0.01, x, 0.12, -0.172, IRON, r=0, skip='kbt')
        for s_ in (-1, 1):
            k.blob(0.032, x + s_ * 0.09, 1.08, -0.12, BRASS, sub=1)
        k.shape([outline(x, 0, w, h, rise, n, 0.17), outline(x, 0, w, h, rise, n)], 0.09, CREAM, bevel=0.022, z=0.08)
        k.box(0.24, 0.42, 0.13, x, h - 0.05, 0.08, CREAM, r=0.03, taper=1.2, skip='k')
    k.box(w + 0.5, 0.13, 0.62, x, 0, 0.12, STN.but(layer=TRIM), r=0.03, skip='kb')
    lantern(k, lod, x + w / 2 + 0.36, h - 0.55, 0.26)


def shopfront(k, o, lod):
    x, w, h, kind = o['x'], o['w'], o['h'], o['shop']
    glowc = 0xffd9a0
    d = 1.3
    # the lit room behind the opening
    k.grid(lambda u, v: (x + (u - 0.5) * w, 0.1 + v * (h - 0.1), -d), 2, 2, Mat(PLASTER, 0xf1c98f, glow=0.18))
    for s_ in (-1, 1):
        k.box(0.04, h, d - 0.28, x + s_ * (w / 2 + 0.02), 0.0, -0.3 - (d - 0.28) / 2, Mat(PLASTER, 0xe0b27c, glow=0.08), r=0, skip='btk')
    k.box(w, 0.05, d - 0.28, x, h, -0.3 - (d - 0.28) / 2, Mat(PLASTER, 0xc79a68, glow=0.05), r=0, skip='tklr')
    if lod < 2:
        for yy in (1.55, 2.0):
            k.box(w - 0.1, 0.04, 0.24, x, yy, -d + 0.13, OAK, r=0.008, skip='k')
            n = int(w / (0.22 if lod == 0 else 0.5))
            for i in range(n):
                c = k.pick([0xc95f3f, 0x2f7fa8, 0xf5efe2, 0xe0a23c, 0x5e8f5a])
                k.lathe([(0.05, 0), (0.06, 0.12), (0.03, 0.2), (0.035, 0.23)], x + (i + 0.5) / n * (w - 0.2) - w / 2 + 0.1, yy + 0.04, -d + 0.13, Mat(METAL, c, glow=0.03), seg=6)
        with k.at(x, 0, 0):
            goods(k, lod, kind, w - 0.2, 0.86, 0.02, 0.62)
    # the counter front and a painted timber frame
    k.box(w - 0.02, 0.62 if lod < 2 else 0.95, 0.1, x, 0, 0.0, SHUTF, r=0.02, skip='kb')
    if lod == 0:
        n = max(2, int(w / 0.8))
        for i in range(n):
            k.box(w / n - 0.14, 0.4, 0.04, x + (i + 0.5) / n * w - w / 2, 0.12, 0.06, SHUTF, r=0.015, skip='k')
    for s_ in (-1, 1):
        k.box(0.2, h, 0.16, x + s_ * (w / 2 + 0.06), 0, 0.03, SHUTF, r=0.025, skip='kb', cut=0.8)
        if lod == 0:
            k.box(0.26, 0.16, 0.2, x + s_ * (w / 2 + 0.06), 0, 0.03, SHUTF, r=0.02, skip='kb')
            k.box(0.26, 0.12, 0.2, x + s_ * (w / 2 + 0.06), h - 0.12, 0.03, SHUTF, r=0.02, skip='k')
    k.box(w + 0.42, 0.5, 0.14, x, h, 0.05, SHUTF, r=0.025, skip='k')
    k.sweep([(0, 0), (0.05, 0.02), (0.07, 0.07), (0.12, 0.09), (0.12, 0.13), (0, 0.15)], [(x + w / 2 + 0.21, h + 0.46, 0.12), (x - w / 2 - 0.21, h + 0.46, 0.12)], CREAM, flip=True) if lod < 2 else None


def roof_plane(k, a, b, c, d, mat=TILES):
    """a tiled slope: eave a -> b (left to right seen from outside), ridge d -> c"""
    a, b, c, d = map(Vector, (a, b, c, d))
    e = (b - a).normalized()
    n = e.cross(d - a).normalized()
    dn = e.cross(n)
    dn = -dn if dn.y > 0 else dn
    V = [a, b, c, d]
    top = max(-(v - a).dot(dn) for v in V)
    U = [((v - a).dot(e) / 2.0, (top + (v - a).dot(dn)) / 2.0) for v in V]
    k.add(V, [(0, 1, 2, 3)] if (c - d).length > 1e-4 else [(0, 1, 2)], mat, uv=U)


def hip(k, lod, w, d, y, rise, ov=0.42, zc=0.0, ridge=None):
    """a hipped roof of barrel tiles over a w x d plan centred on (0, zc): soffit, rafter tails, a row of real tiles at the eaves, ridge caps"""
    W, D = w / 2 + ov, d / 2 + ov
    run = min(W, D)
    r = (W - run) if ridge is None else ridge
    y0 = y - rise * ov / run * 0.6
    T, z0, z1 = y + rise, zc - D, zc + D
    A, B, C_, E = (-W, y0, z1), (W, y0, z1), (W, y0, z0), (-W, y0, z0)
    if W >= D:
        R0, R1 = (-r, T, zc), (r, T, zc)
        roof_plane(k, A, B, R1, R0)
        roof_plane(k, C_, E, R0, R1)
        roof_plane(k, B, C_, R1, R1)
        roof_plane(k, E, A, R0, R0)
    else:
        r = D - W
        R0, R1 = (0, T, zc + r), (0, T, zc - r)
        roof_plane(k, A, B, R0, R0)
        roof_plane(k, C_, E, R1, R1)
        roof_plane(k, B, C_, R1, R0)
        roof_plane(k, E, A, R0, R1)
    k.box(2 * W - 0.1, 0.05, 2 * D - 0.1, 0, y0 - 0.07, zc, DARKW, r=0, skip='tk')
    if lod < 2:
        cap = 0.1
        for p, q in ((R0, R1), (A, R0), (B, R1 if W >= D else R0)):
            if (Vector(p) - Vector(q)).length > 0.1:
                k.tube([(p[0], p[1] + 0.03, p[2]), (q[0], q[1] + 0.03, q[2])], cap, CLAYR, seg=8 if lod == 0 else 5, caps=True)
    if lod == 0:
        n = int(2 * W / 0.25)
        for i in range(n):
            px = -W + (i + 0.5) * 2 * W / n
            arc = [(math.cos(a / 5 * PI) * 0.095, math.sin(a / 5 * PI) * 0.07) for a in range(6)]
            sl = Vector((0, T - y0, -(D if W >= D else run))).normalized()
            V, F = [], []
            for q in (0, 1):
                for ax, ay in arc:
                    p = Vector((px + ax, y0 + ay + 0.008, z1 + 0.05)) + sl * 0.32 * q
                    V.append(p)
            for j in range(5):
                F.append((j, j + 1, j + 7, j + 6))
            F.append((0, 5, 4, 3, 2, 1)[::1])
            c = k.pick([0xd2743f, 0xc7653a, 0xdc8650, 0xbb5a35, 0xd98a58])
            k.add(V, [f[::-1] for f in F[:-1]] + [(0, 1, 2, 3, 4, 5)], Mat(CLAY, c))
        for i in range(int(w / 0.62) + 1):
            k.box(0.09, 0.13, ov - 0.02, -w / 2 + i * w / int(w / 0.62), y0 - 0.2, zc + d / 2 + ov / 2 - 0.04, DARKW, r=0.015, skip='k')


def chimney(k, lod, x, y, z, s=1.0):
    k.box(0.62 * s, 1.35 * s, 0.62 * s, x, y, z, WALL.but(tint=0, col=0xfaf0de), r=0.04, skip='b')
    k.box(0.78 * s, 0.1 * s, 0.78 * s, x, y + 1.3 * s, z, CREAM, r=0.03, skip='b')
    if lod < 2:
        for sx in (-1, 1):
            for sz in (-1, 1):
                k.box(0.12 * s, 0.26 * s, 0.12 * s, x + sx * 0.24 * s, y + 1.4 * s, z + sz * 0.24 * s, WALL.but(tint=0, col=0xfaf0de), r=0.015, skip='bt')
        yy, a = y + 1.64 * s, 0.46 * s
        for sx in (1, -1):
            roof_plane(k, (x + a * sx, yy, z + a * sx), (x + a * sx, yy, z - a * sx), (x, yy + 0.24 * s, z - a * sx), (x, yy + 0.24 * s, z + a * sx))
        for q in (1, -1):
            k.add([(x - a, yy, z + q * a), (x + a, yy, z + q * a), (x, yy + 0.24 * s, z + q * a)], [(0, 1, 2) if q > 0 else (0, 2, 1)], CLAYR)
        k.box(0.8 * s, 0.03, 0.8 * s, x, yy - 0.03, z, DARKW, r=0, skip='t')


CORN = [(0, 0), (0.05, 0.02), (0.07, 0.08), (0.14, 0.13), (0.18, 0.2), (0.26, 0.23), (0.28, 0.32), (0, 0.34)]
BAND = [(0, 0), (0.05, 0.02), (0.08, 0.07), (0.08, 0.13), (0.04, 0.17), (0, 0.18)]


def around(k, prof, w, d, y, mat=CREAM, lod=0):
    """a moulding along the front and both sides"""
    if lod == 2:
        prof = [prof[0], (prof[-2][0], prof[-2][1] * 0.4), prof[-2], prof[-1]]
    k.sweep(prof, [(-w / 2, y, -d), (-w / 2, y, 0), (w / 2, y, 0), (w / 2, y, -d)], mat)


def climber(k, lod, pts, cell=(2, 2, 13), size=0.9, spread=0.4, dens=8.0):
    """a flowering climber along a path on the wall"""
    if lod < 2 and len(pts) > 1:
        k.tube([(p[0], p[1], p[2] + 0.04) for p in pts], [0.05, 0.03, 0.02], Mat(PALMBARK, 0xb39a80), seg=5)
    L = sum(math.dist(pts[i], pts[i + 1]) for i in range(len(pts) - 1))
    n = max(3, int(L * dens / [1, 2.6, 6][lod]))
    s = size * [1, 1.5, 2.3][lod]
    it = []
    for i in range(n):
        t = (i + 0.5) / n * (len(pts) - 1)
        j = min(len(pts) - 2, int(t))
        f = t - j
        a, b = pts[j], pts[j + 1]
        it.append((a[0] + (b[0] - a[0]) * f + k.r(-spread, spread), a[1] + (b[1] - a[1]) * f + k.r(-spread, spread) * 0.8, a[2] + (b[2] - a[2]) * f + k.r(0.04, 0.24), s * k.r(0.75, 1.1)))
    m = np.mean(np.array(pts), 0)
    k.cards(it, LEAF, (m[0], m[1] - 0.5, m[2] - 1.6), list(cell) if hasattr(cell, '__len__') else cell, wob=0.35)


def pergola(k, lod, w, y, z0, z1):
    H = 2.15
    for x in (-w / 2, w / 2):
        for z in (z0, z1):
            k.box(0.13, H, 0.13, x, y, z, WHITEW, r=0.02, skip='b')
    for z in (z0, z1):
        k.box(w + 0.7, 0.14, 0.1, 0, y + H, z, WHITEW, r=0.02)
    n = [int(w / 0.45), int(w / 0.8), 3][lod]
    for i in range(n + 1):
        k.box(0.06, 0.1, z1 - z0 + 0.8, -w / 2 + i * w / n, y + H + 0.14, (z0 + z1) / 2, WHITEW, r=0.012 if lod == 0 else 0)
    N = [70, 26, 9][lod]
    k.cards([(k.r(-w / 2, w / 2), y + H + 0.28 + k.r(-0.1, 0.16), k.r(z0, z1), [0.95, 1.4, 2.2][lod] * k.r(0.8, 1.1)) for _ in range(N)], LEAF, (0, y + 0.4, (z0 + z1) / 2), [2, 2, 13], wob=0.3)


def parasol(k, lod, x, y, z, s=1.0, col=CLOTH2, R=1.35):
    n = 8
    k.tube([(x, y, z), (x, y + 2.7 * s, z)], 0.028 * s, WHITEW, seg=6)
    hy = y + 2.2 * s
    for i in range(n):
        a0, a1 = i / n * TAU, (i + 1) / n * TAU

        def f(u, v, a0=a0, a1=a1):
            a = a0 + (a1 - a0) * u
            q = R * s * v * (1 - 0.07 * math.sin(u * PI) * v)
            return (x + math.cos(a) * q, hy + 0.5 * s * (1 - v ** 1.6) - 0.05 * s * math.sin(u * PI) * v, z + math.sin(a) * q)
        m = col if i % 2 == 0 else CLOTH
        k.grid(lambda u, v: f(1 - u, v), 3 if lod == 0 else 1, 4 if lod == 0 else 2, m, both=lod < 2, uv=lambda u, v: (u, v * 2))
        if lod < 2:
            def g(u, v, a0=a0, a1=a1):
                p = f(1 - u, 1)
                return (p[0], p[1] - v * 0.16 * s * (0.55 + 0.45 * math.sin(u * PI)), p[2])
            k.grid(g, 4 if lod == 0 else 2, 1, m, both=True, sway=lambda u, v: v * 0.3)
    k.blob(0.05 * s, x, hy + 0.56 * s, z, WHITEW, sub=1)


def laundry(k, lod, w, y, z):
    for s_ in (-1, 1):
        k.box(0.08, 1.8, 0.08, s_ * w / 2, y, z, OAK, r=0.015, skip='b')
    k.tube([(-w / 2, y + 1.7, z), (0, y + 1.6, z), (w / 2, y + 1.7, z)], 0.008, IRON, seg=3)
    for i in range(5):
        px, ww, hh = -w / 2 + 0.55 + i * (w - 1.1) / 4, k.r(0.5, 0.75), k.r(0.6, 1.05)
        c = Mat(CANVAS, k.pick([0xffffff, 0xf4d9a8, 0xa8d3dc, 0xf1b7a4, 0xe9e2f2]))
        k.grid(lambda u, v: (px + (u - 0.5) * ww, y + 1.63 - v * hh, z + 0.05 * math.sin(u * 9 + i) * v), 4, 3, c, both=True, sway=lambda u, v: v * 0.55)


def house(k, lod, w, floors, win='rect', shop=None, doorx=None, balc=(), roof='hip', rise=1.5, depth=7.0, shut=True, quoin=False, boug=None, extra=None, H0=3.45, HF=2.9, box=0.35, sign=None, cols=None, top=None):
    h = H0 + (floors - 1) * HF
    ops = []
    if shop:
        sw = min(3.4, w - 2.7)
        sx = -w / 2 + sw / 2 + 0.5
        if w < 5.4:
            sx, sw = 0, w - 1.4
        ops.append(dict(kind='shop', x=sx, y=0, w=sw, h=2.35, shop=shop))
        if w >= 5.4:
            ops.append(dict(kind='door', x=(sx + sw / 2 + w / 2) / 2 + 0.12, y=0, w=1.05, h=2.55, rise=0.52 if win != 'rect' else 0))
    else:
        dx = doorx or 0
        ops.append(dict(kind='door', x=dx, y=0, w=1.25, h=2.7, rise=0.62 if win != 'rect' else 0.25))
        for wx in (-(w / 2 - 1.35), w / 2 - 1.35):
            if abs(wx - dx) > 1.6:
                ops.append(dict(kind='win', x=wx, y=1.05, w=1.05, h=1.5, rise=0.52 if win == 'arch' else 0, shutters=shut and win == 'rect', box=k.pick([3, 14, 2]) if k.r(0, 1) < 0.7 else None, key=win == 'arch', curtain=1))
    n = cols or max(2, int(w / 2.35))
    for f in range(1, floors):
        y = H0 + (f - 1) * HF + 0.72
        last = f == floors - 1
        for i in range(n):
            x = (i + 0.5) / n * w - w / 2
            b = next((q for q in balc if q[0] == f and q[1] == i), None)
            ar = win == 'arch' or (win == 'mix' and last)
            if b:
                ops.append(dict(kind='win', x=x, y=y - 0.6, w=1.1, h=2.12, rise=0.55 if ar else 0, sill=False, shutters=shut and not ar, bars=3, curtain=1, balcony=b[2] if len(b) > 2 else min(2.1, w / n - 0.1), hood=not ar))
            else:
                ops.append(dict(kind='win', x=x, y=y, w=1.0, h=1.5, rise=0.5 if ar else 0, shutters=shut and not ar and w / n > 2.05, box=(k.pick([3, 3, 14, 2]) if k.r(0, 1) < box else None), lit=1 if k.r(0, 1) < 0.1 else 0, curtain=k.r(0, 1) < 0.6, hood=f == 1 and not ar, key=ar, open=k.r(0.04, 0.3)))
    nn = 8 if lod == 0 else 5 if lod == 1 else 3
    k.shape([[(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)]] + [outline(o['x'], max(0.004, o['y']), o['w'], o['h'], o.get('rise', 0), nn) for o in ops], 0.3, WALL, bevel=0.0, cut=0.95)
    # side walls (the back is never seen)
    k.box(w, h, depth - 0.3, 0, 0, -0.3 - (depth - 0.3) / 2, WALL, r=0, skip='fbkt', cut=1.3)
    for o in ops:
        dict(win=window, door=door, shop=shopfront)[o['kind']](k, o, lod)
        if o.get('balcony'):
            balcony(k, lod, o['x'], o['y'], o['balcony'])
    # plinth between the openings
    g = sorted((o['x'] - o['w'] / 2 - 0.2, o['x'] + o['w'] / 2 + 0.2) for o in ops if o['y'] == 0)
    e = -w / 2 - 0.05
    for a, b in g + [(w / 2 + 0.05, 0)]:
        if a - e > 0.2:
            k.box(a - e, 0.55, 0.12, (a + e) / 2, 0, 0.02, STN, r=0.03, skip='kb')
        e = b
    around(k, BAND, w, depth, H0 - 0.22, lod=lod)
    if floors > 3 and lod < 2:
        around(k, BAND, w, depth, H0 + (floors - 2) * HF - 0.2, lod=lod)
    if quoin and lod < 2:
        for s_ in (-1, 1):
            for j in range(int(h / 0.42)):
                q = 0.46 if j % 2 else 0.3
                k.box(q, 0.38, 0.09, s_ * (w / 2 - q / 2 + 0.03), 0.02 + j * 0.42, 0.01, CREAM, r=0.03, skip='kb' if lod == 0 else 'kbt')
    if lod < 2:   # side windows, seen coming down the street
        for s_ in (-1, 1):
            with k.at(s_ * w / 2, 0, -depth * 0.36, ry=s_ * PI / 2):
                for f in range(1, floors):
                    y = H0 + (f - 1) * HF + 0.72
                    k.grid(lambda u, v: ((u - 0.5) * 0.9, y + v * 1.35, 0.015), 1, 1, Mat(GLASS, 0x56808f))
                    k.shape([outline(0, y, 0.9, 1.35, 0, 1, 0.13), outline(0, y, 0.9, 1.35)], 0.07, CREAM, bevel=0.015, z=0.07)
                    k.box(0.06, 1.35, 0.05, 0, y, 0.03, WHITEW, r=0, skip='kbt')
                    k.box(1.3, 0.09, 0.22, 0, y - 0.1, 0.09, CREAM, r=0.025, skip='k')
                    if shut:
                        for q in (-1, 1):
                            k.box(0.46, 1.35, 0.05, q * 0.83, y, 0.045, SHUT, r=0.012, skip='k')
        k.tube([(w / 2 - 0.14, h - 0.1, 0.09), (w / 2 - 0.14, 0.4, 0.09), (w / 2 - 0.1, 0.12, 0.2)], 0.045, Mat(METAL, 0xb98563), seg=6)
    if shop:
        o = ops[0]
        awning(k, lod, o['x'], 3.08, o['w'] + 0.5)
        hangsign(k, lod, min(w / 2 - 0.25, o['x'] + o['w'] / 2 + 0.42), 3.95, SIGN[sign or shop])
    if roof == 'hip':
        around(k, CORN, w, depth, h - 0.3, lod=lod)
        with k.at(0, 0, 0):
            hip(k, lod, w, depth, h + 0.06, rise, zc=-depth / 2)
        if lod < 2:
            chimney(k, lod, w * 0.22, h + rise * 0.35, -depth * 0.42)
    else:
        around(k, CORN, w, depth, h - 0.12, lod=lod)
        k.box(w, 0.06, depth, 0, h - 0.02, -depth / 2, Mat(CLAY, 0xd9b592), r=0, skip='bk')
        for (bw, bd, bx, bz) in ((w, 0.22, 0, -0.11), (0.22, depth, -w / 2 + 0.11, -depth / 2), (0.22, depth, w / 2 - 0.11, -depth / 2)):
            k.box(bw, 0.62, bd, bx, h + 0.18, bz, WALL, r=0.03, skip='bk')
            k.box(bw + 0.1, 0.09, bd + 0.1, bx, h + 0.8, bz, CREAM, r=0.03, skip='bk')
        if roof == 'pergola':
            pergola(k, lod, w - 1.5, h, -3.6, -0.7)
        elif roof == 'terrace' and lod < 2:
            laundry(k, lod, w - 1.2, h, -1.6)
            chimney(k, lod, w * 0.28, h, -depth * 0.6)
        elif roof == 'parasol' and lod < 2:
            parasol(k, lod, -w * 0.2, h, -1.7, 1.0)
            chimney(k, lod, w * 0.28, h, -depth * 0.5)
    if boug:
        s_ = boug
        climber(k, lod, [(s_ * (w / 2 - 0.35), 0.1, 0.06), (s_ * (w / 2 - 0.4), H0 * 0.8, 0.1), (s_ * (w / 2 - 0.9), H0 + 0.6, 0.12), (s_ * (w / 2 - 0.5), H0 + 2.4, 0.1)])
    if top:
        top(k, lod, w, h, depth)


def belvedere(k, lod, w, h, depth):
    """a little arcaded roof tower"""
    y, a, zc = h + 0.9, 2.5, -depth / 2
    k.box(a, 1.0, a, 0, y - 1.0, zc, WALL, r=0.03, skip='b')
    for s_ in range(4):
        with k.at(0, y, zc, ry=s_ * PI / 2):
            k.shape([[(-a / 2, 0), (a / 2, 0), (a / 2, 1.95), (-a / 2, 1.95)], outline(-0.55, 0.25, 0.75, 1.35, 0.37, 6 if lod == 0 else 4), outline(0.55, 0.25, 0.75, 1.35, 0.37, 6 if lod == 0 else 4)], 0.24, WALL, bevel=0.02, z=a / 2)
    k.box(a - 0.5, 1.6, a - 0.5, 0, y + 0.1, zc, Mat(PLASTER, 0x6d5a4c), r=0, skip='bt')
    with k.at(0, 0, zc):
        k.sweep(CORN, [(-a / 2, y + 1.7, -a / 2), (-a / 2, y + 1.7, a / 2), (a / 2, y + 1.7, a / 2), (a / 2, y + 1.7, -a / 2)], CREAM, closed=True)
        hip(k, max(lod, 1), a, a, y + 2.0, 0.95, ov=0.3)


H = {}


def reg(name, **o):
    def d(fn):
        H[name] = (fn, dict(dict(seed=len(H) + 3), **o))
        return fn
    return d


def hs(name, seed, **a):
    H[name] = ((lambda k, lod, a=a: house(k, lod, **a)), dict(seed=seed))


hs('house_a', 11, w=6.6, floors=3, shop='bakery', balc=((2, 1),), roof='hip', boug=1)
hs('house_b', 12, w=5.0, floors=4, win='arch', doorx=0.0, balc=((1, 0), (1, 1)), roof='hip', rise=1.7, box=0.6)
hs('house_c', 13, w=7.4, floors=2, shop='fruit', roof='pergola', balc=((1, 1, 2.2),), quoin=True)
hs('house_d', 14, w=5.8, floors=3, win='mix', shop='flower', roof='terrace', box=0.7, balc=((1, 0),), boug=-1)
hs('house_e', 15, w=6.4, floors=3, doorx=-1.2, roof='hip', balc=((1, 1, 3.6),), quoin=True, top=belvedere)
hs('house_f', 16, w=4.6, floors=3, win='rect', doorx=0.2, roof='parasol', box=0.8, boug=1)
hs('house_g', 17, w=7.0, floors=4, win='mix', shop='ice', roof='hip', rise=1.6, balc=((2, 0), (2, 2)), quoin=True)
hs('house_h', 18, w=6.0, floors=2, win='arch', shop='fish', roof='hip', rise=1.4, box=0.6)
hs('house_i', 19, w=5.4, floors=3, win='rect', shop='ceramic', roof='pergola', balc=((1, 0), (1, 1)), boug=-1)
def cluster(k, lod, spec):
    """houses stacked on the hillside, only ever seen from afar: true volumes, roofs, shutters and lit windows, few triangles"""
    for (x, z, w, d, h, col, sh, roof) in spec:
        with k.at(x, -1.5, z):
            H = h + 1.5
            W = Mat(PLASTER, col)
            k.box(w, H, d, 0, 0, -d / 2, W, r=0, skip='bk')
            if roof:
                hip(k, 2, w, d, H, 1.25, ov=0.32, zc=-d / 2)
            else:
                k.box(w + 0.25, 0.3, d + 0.2, 0, H - 0.05, -d / 2, CREAM, r=0, skip='bk')
            S = Mat(PAINTWOOD, sh, uvs=0.5)
            for f in range(int(h / 2.8)):
                y = 2.4 + f * 2.75
                n = max(2, int(w / 2.1))
                for i in range(n):
                    px = (i + 0.5) / n * w - w / 2
                    quad = lambda a, b, y0, y1, m, zz: k.add([(a, y0, zz), (b, y0, zz), (b, y1, zz), (a, y1, zz)], [(0, 1, 2, 3)], m)
                    quad(px - 0.55, px + 0.55, y - 0.1, y + 1.55, CREAM, 0.02)
                    quad(px - 0.42, px + 0.42, y, y + 1.4, Mat(GLASS, 0x4f7f8f), 0.04)
                    if w / n > 1.9:
                        for s_ in (-1, 1):
                            quad(px + s_ * 0.76 - 0.2, px + s_ * 0.76 + 0.2, y, y + 1.4, S, 0.05)


HC = [0xf4c9a0, 0xf8dfa0, 0xefb8aa, 0xfbf0d8, 0xd2dabd, 0xbad3dc, 0xe39a78]
H['hill_a'] = ((lambda k, lod: cluster(k, lod, [(-5.2, 0.4, 5.6, 5, 6.2, HC[0], 0x1f7f7a, 1), (0.9, 0, 5.4, 5, 8.6, HC[3], 0x2a4b73, 1), (6.4, 0.7, 5.0, 5, 5.9, HC[2], 0x5e7f4b, 0)])), dict(seed=61, lods=1, reach=3))
H['hill_b'] = ((lambda k, lod: cluster(k, lod, [(-4.0, 0.2, 6.4, 5, 5.8, HC[1], 0xa8483a, 1), (3.0, 0.6, 5.6, 5, 8.4, HC[6], 0xf4ead4, 1)])), dict(seed=62, lods=1, reach=3))
H['hill_c'] = ((lambda k, lod: cluster(k, lod, [(-6.0, 0.5, 4.6, 5, 8.5, HC[5], 0x2a4b73, 0), (-0.6, 0.1, 5.4, 5, 5.8, HC[4], 0x1f7f7a, 1), (5.0, 0.6, 4.8, 5, 8.6, HC[0], 0xa8483a, 1)])), dict(seed=63, lods=1, reach=3))
WH = [0xfffaf0, 0xfff6e6]
H['hill_w'] = ((lambda k, lod: cluster(k, lod, [(-4.6, 0.3, 5.0, 5, 3.4, WH[0], 0x2f7fb8, 0), (0.6, 0, 4.6, 5, 5.9, WH[1], 0x2f7fb8, 0), (5.4, 0.7, 4.2, 5, 3.2, WH[0], 0x2f7fb8, 0)])), dict(seed=64, lods=1, reach=3))

if __name__ == '__main__':
    av = sys.argv[sys.argv.index('--') + 1:]
    build(H, av[0], av[1].split(',') if len(av) > 1 else None)
