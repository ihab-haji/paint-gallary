"""Kitty Chase: street furniture, boats, landmarks and the street itself.   blender -b --python props.py -- <out.glb> [names]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from town import *
from nature import tuft, crown, rock, trunk, potted, WOODY, N as NAT

P = {}
GREEN = Mat(METAL, 0x1f4a44)
WHITEM = Mat(METAL, 0xf6f1e6)
ROPE = Mat(WICKER, 0xe6d2a6, uvs=0.5)
GLOW = Mat(GLASS, 0xffdf9a, glow=0.9)


def reg(name, **o):
    def d(fn):
        P[name] = (fn, dict(dict(seed=len(P) + 7), **o))
        return fn
    return d


def cat(pts, n=8):
    """a smooth path through points (Catmull-Rom)"""
    p = [Vector(pts[0])] + [Vector(q) for q in pts] + [Vector(pts[-1])]
    out = []
    for i in range(1, len(p) - 2):
        for j in range(n):
            t = j / n
            a, b, c, d = p[i - 1], p[i], p[i + 1], p[i + 2]
            out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [Vector(pts[-1])]


def lamp_head(k, lod, x, y, z, s=1.0):
    k.lathe([(0.05 * s, -0.02), (0.1 * s, 0), (0.12 * s, 0.03)], x, y, z, GREEN, seg=6, cap=False)
    k.lathe([(0.115 * s, 0), (0.19 * s, 0.4 * s)], x, y + 0.03, z, GLOW, seg=6, cap=False)
    if lod == 0:
        for i in range(6):
            a = i / 6 * TAU
            k.tube([(x + math.cos(a) * 0.12 * s, y + 0.03, z + math.sin(a) * 0.12 * s), (x + math.cos(a) * 0.197 * s, y + 0.03 + 0.4 * s, z + math.sin(a) * 0.197 * s)], 0.012, GREEN, seg=4)
    k.lathe([(0.235 * s, 0), (0.24 * s, 0.03), (0.15 * s, 0.13 * s), (0.06 * s, 0.2 * s), (0.05 * s, 0.25 * s), (0.03 * s, 0.33 * s), (0.001, 0.36 * s)], x, y + 0.03 + 0.4 * s, z, GREEN, seg=6)


def lamp_post(k, lod, h):
    k.lathe([(0.2, 0), (0.2, 0.08), (0.15, 0.12), (0.13, 0.3), (0.15, 0.36), (0.1, 0.44), (0.085, 0.8), (0.1, 0.84), (0.065, 0.92), (0.05, h * 0.75), (0.075, h * 0.76), (0.045, h * 0.79), (0.04, h)], 0, 0, 0, GREEN, seg=10)


@reg('lamp', reach=1)
def _(k, lod):
    """a street lantern on a curled arm reaching toward +x"""
    lamp_post(k, lod, 3.75)
    if lod < 2:
        k.tube(cat([(0, 3.0, 0), (0.1, 3.5, 0), (0.42, 3.86, 0), (0.78, 3.72, 0), (0.8, 3.5, 0)], 5), 0.026, GREEN, seg=6)
        k.tube(cat([(0.04, 3.3, 0), (0.3, 3.3, 0), (0.4, 3.5, 0), (0.28, 3.6, 0), (0.22, 3.48, 0)], 4), 0.016, GREEN, seg=5)
    lamp_head(k, lod, 0.8, 2.86, 0, 1.0)


@reg('lamp2', reach=1)
def _(k, lod):
    lamp_post(k, lod, 3.6)
    for s in (-1, 1):
        if lod < 2:
            k.tube(cat([(0, 2.95, 0), (0.18 * s, 3.05, 0), (0.42 * s, 2.9, 0), (0.55 * s, 3.0, 0), (0.55 * s, 3.12, 0)], 5), 0.024, GREEN, seg=6)
        lamp_head(k, lod, 0.55 * s, 3.12, 0, 0.85)
    lamp_head(k, lod, 0, 3.6, 0, 1.05)
    if lod < 2:   # a hanging basket
        k.cards([(k.r(-0.3, 0.3), 2.45 + k.r(-0.18, 0.18), k.r(-0.3, 0.3), 0.5 if lod == 0 else 0.7) for _ in range(14 if lod == 0 else 6)], LEAF, (0, 2.3, 0), [2, 3, 14])


@reg('bench', reach=0.8, lods=2)
def _(k, lod):
    for s in (-1, 1):
        with k.at(s * 0.68, 0, 0, ry=PI / 2):
            k.tube(cat([(0.3, 0.02, 0), (0.26, 0.25, 0), (0.24, 0.42, 0), (0, 0.4, 0), (-0.2, 0.42, 0), (-0.27, 0.65, 0), (-0.36, 0.95, 0)], 3), 0.03, GREEN, seg=6)
            k.tube(cat([(-0.3, 0.02, 0), (-0.22, 0.25, 0), (-0.2, 0.42, 0)], 3), 0.03, GREEN, seg=6)
            k.tube(cat([(0.24, 0.42, 0), (0.32, 0.55, 0), (0.22, 0.66, 0), (-0.27, 0.66, 0)], 3), 0.022, GREEN, seg=6)
    for i in range(4):
        k.box(1.6, 0.045, 0.1, 0, 0.44, -0.19 + i * 0.125 * -1 + 0.3, OAK, r=0.016)
    for i in range(3):
        k.box(1.6, 0.1, 0.04, 0, 0.56 + i * 0.13, -0.245 - i * 0.035, OAK, r=0.014, rx=-0.24)


def chair(k, lod, x, z, ry, m):
    with k.at(x, 0, z, ry=ry):
        k.lathe([(0.2, 0), (0.21, 0.015), (0.2, 0.035)], 0, 0.44, 0, Mat(WICKER, 0xf4dfb4), seg=12)
        for a in (0.8, 2.34, 3.94, 5.48):
            k.tube([(math.cos(a) * 0.17, 0.44, math.sin(a) * 0.17), (math.cos(a) * 0.22, 0, math.sin(a) * 0.22)], 0.013, m, seg=5)
        k.tube(cat([(0.18, 0.44, -0.1), (0.19, 0.72, -0.17), (0.1, 0.92, -0.2), (-0.1, 0.92, -0.2), (-0.19, 0.72, -0.17), (-0.18, 0.44, -0.1)], 3), 0.015, m, seg=5)
        if lod == 0:
            k.tube(cat([(0.09, 0.45, -0.15), (0.08, 0.7, -0.18), (0, 0.8, -0.19), (-0.08, 0.7, -0.18), (-0.09, 0.45, -0.15)], 3), 0.01, m, seg=4)


def table(k, lod, x, z, cloth=True):
    k.lathe([(0.24, 0), (0.24, 0.03), (0.05, 0.08), (0.035, 0.4), (0.05, 0.7)], x, 0, z, GREEN, seg=10, cap=False)
    k.lathe([(0.36, 0), (0.38, 0.012), (0.36, 0.035)], x, 0.7, z, WHITEM, seg=16)
    if lod < 2:
        k.lathe([(0.055, 0), (0.05, 0.05), (0.03, 0.1), (0.04, 0.14)], x + 0.05, 0.735, z - 0.08, Mat(METAL, 0x2f7fa8), seg=8, cap=False)
        k.cards([(x + 0.05 + k.r(-0.05, 0.05), 0.95, z - 0.08 + k.r(-0.05, 0.05), 0.24) for _ in range(4 if lod == 0 else 1)], LEAF, (x, 0.7, z), [5, 14, 3])
        for s in (-1, 1):
            k.lathe([(0.055, 0), (0.06, 0.008)], x + s * 0.2, 0.736, z + 0.1, WHITEM, seg=9)
            k.lathe([(0.02, 0), (0.034, 0.05)], x + s * 0.2, 0.745, z + 0.1, WHITEM, seg=8, cap=False)
            k.lathe([(0.001, 0), (0.031, 0.001)], x + s * 0.2, 0.788, z + 0.1, Mat(CLAY, 0x5a3420), seg=8, cap=False)


@reg('cafe', reach=1.2)
def _(k, lod):
    """a cafe corner about 1.7 x 2.6 m: parasol, table, two chairs"""
    table(k, lod, 0, 0)
    if lod < 2:
        chair(k, lod, 0.05, 0.68, PI, GREEN)
        chair(k, lod, -0.05, -0.68, 0, GREEN)
    parasol(k, lod, 0.0, 0.03, 0, 0.98, CLOTH2, 1.3)
    k.lathe([(0.26, 0), (0.26, 0.07), (0.05, 0.1)], 0, 0, 0, STN.but(layer=TRIM), seg=12)


@reg('cafe2', reach=1, lods=2)
def _(k, lod):
    for z in (-1.05, 0.95):
        table(k, lod, 0.05, z)
        chair(k, lod, 0.1, z + 0.66, PI + 0.2, WHITEM)
        chair(k, lod, 0.0, z - 0.66, -0.15, WHITEM)


def crate(k, lod, x, y, z, s=1.0, ry=0.0, fill=None, col=0xffffff):
    with k.at(x, y, z, ry=ry, sc=s):
        W, H, D = 0.62, 0.34, 0.46
        for i in range(3 if lod == 0 else 1):
            h = 0.1 if lod == 0 else H
            for sz in (-1, 1):
                k.box(W, h, 0.02, 0, i * 0.117 + 0.005, sz * D / 2, OAK.but(col=col), r=0.006, skip='b')
            for sx in (-1, 1):
                k.box(0.02, h, D, sx * W / 2, i * 0.117 + 0.005, 0, OAK.but(col=col), r=0.006, skip='b')
        if lod == 0:
            for sx in (-1, 1):
                for sz in (-1, 1):
                    k.box(0.045, H, 0.045, sx * (W / 2 - 0.03), 0, sz * (D / 2 - 0.03), OAK, r=0.008, skip='b')
        k.box(W - 0.03, 0.02, D - 0.03, 0, H * (0.55 if fill else 0.05), 0, SOILC if fill else OAK, r=0, skip='b')
        if fill:
            c, rr = fill
            n = [13, 6, 2][lod]
            for i in range(n):
                a, q = i * 2.39996, math.sqrt((i + 0.5) / n)
                k.blob(rr * [1, 1.5, 2.6][lod], math.cos(a) * q * 0.24, H * 0.72 + 0.07 * (1 - q), math.sin(a) * q * 0.16, Mat(CLAY, k.pick(c), angle=80), sub=2 if lod == 0 and i > 8 else 1, sc=(1, 0.92, 1))


SOILC = Mat(SOIL, 0xffffff)
FR = dict(orange=([0xf08a24, 0xf59a32], 0.07), apple=([0xd8382f, 0xe2554a, 0xc92f35], 0.065), lemon=([0xf5cf3a, 0xf2c22c], 0.062), melon=([0x5f9a3c, 0x6fae49], 0.11), grape=([0x7a3f8f, 0x8f4fa0], 0.05))


@reg('crates', reach=0.9)
def _(k, lod):
    crate(k, lod, 0, 0, 0, 1, 0.06, FR['orange'])
    crate(k, lod, 0.02, 0, -0.62, 1, -0.05, FR['apple'])
    crate(k, lod, 0.0, 0.34, -0.3, 1, 0.12, FR['lemon'])
    if lod < 2:
        crate(k, lod, 0.05, 0, 0.62, 1, 0.3, None)


@reg('crates_b', reach=0.9)
def _(k, lod):
    crate(k, lod, 0, 0, 0, 1, 0.1, None)
    crate(k, lod, 0.03, 0.34, 0.02, 1, -0.12, None, 0xe8d8c0)
    crate(k, lod, 0.0, 0.68, 0.0, 1, 0.2, FR['grape'])
    crate(k, lod, 0.0, 0, -0.58, 1, -0.1, FR['melon'])


def barrel_(k, lod, x, y, z, top=None):
    prof = [(0.24 + 0.075 * math.sin(PI * t), t * 0.86) for t in np.linspace(0, 1, 7)]
    k.lathe(prof + [(0.215, 0.86), (0.215, 0.81)], x, y, z, OAK.but(grain='y'), seg=14)
    for h in (0.1, 0.28, 0.58, 0.76):
        r = 0.247 + 0.075 * math.sin(PI * h / 0.86)
        if lod < 2:
            k.lathe([(r - 0.01, 0), (r + 0.004, 0.004), (r + 0.006, 0.05), (r - 0.01, 0.054)], x, y + h - 0.025, z, Mat(METAL, 0x4d4a48), seg=14, cap=False)


@reg('barrels', reach=0.9)
def _(k, lod):
    barrel_(k, lod, 0, 0, 0.36)
    barrel_(k, lod, 0.06, 0, -0.36)
    if lod < 2:
        k.cards([(0.06 + k.r(-0.14, 0.14), 0.98 + k.r(-0.05, 0.12), -0.36 + k.r(-0.14, 0.14), 0.4) for _ in range(10 if lod == 0 else 4)], LEAF, (0.06, 0.7, -0.36), 3)


@reg('bollard', reach=0.7)
def _(k, lod):
    k.lathe([(0.21, 0), (0.21, 0.05), (0.15, 0.09), (0.125, 0.3), (0.13, 0.4), (0.21, 0.48), (0.23, 0.55), (0.19, 0.62), (0.08, 0.66)], 0, 0, 0, IRON, seg=14)
    if lod == 0:
        for h in (0.24, 0.29, 0.34):
            k.tube([(math.cos(a / 12 * TAU) * 0.155, h + 0.012 * math.sin(a), math.sin(a / 12 * TAU) * 0.155) for a in range(13)], 0.03, ROPE, seg=5)


@reg('nets', reach=0.8)
def _(k, lod):
    """fishing gear: a heap of net with cork floats, a wicker pot, a coil of rope"""
    k.blob(0.62, 0, 0.08, 0, Mat(CANVAS, 0x2f7f7d, uvs=0.5), sc=(0.85, 0.52, 1.25), sub=4, rough=0.35, freq=2.6, flat=0.0, seed=3)
    n = [12, 7, 3][lod]
    for i in range(n):
        a = i / n * TAU
        k.blob(0.062, math.cos(a) * 0.46, 0.24 + 0.09 * math.sin(i * 2.3), math.sin(a) * 0.64, Mat(CLAY, 0xf0763a if i % 3 else 0xfaf3e4), sub=2, sc=(1, 0.8, 1))
    if lod < 2:
        with k.at(0.08, 0.26, 1.05, rz=PI / 2, ry=0.3):
            k.lathe([(0.24, -0.34), (0.26, -0.3), (0.26, 0.3), (0.24, 0.34)], 0, 0, 0, Mat(WICKER, 0xe8d3a5), seg=12)
        k.tube([(math.cos(a * 0.6) * (0.3 - a * 0.002), 0.035 + 0.0085 * a / 1.05, -1.0 + math.sin(a * 0.6) * (0.3 - a * 0.002)) for a in range(0, 42, 1 if lod == 0 else 2)], 0.032, ROPE, seg=5)


def bunting_path(x0, x1, y, sag, n):
    return [Vector((x0 + (x1 - x0) * i / n, y - sag * (1 - (2 * i / n - 1) ** 2), 0)) for i in range(n + 1)]


FLAGC = [0xf0594a, 0xffc531, 0x1f9a93, 0xfff3dc, 0x4fa6d8, 0xf28fae]


@reg('bunting', ground=False, reach=0.5)
def _(k, lod):
    """flags across the street, 13.4 m wide, hung at y = 0 (place it high)"""
    pts = bunting_path(-6.7, 6.7, 0, 0.95, 20)
    k.tube(pts, 0.012, WHITEW, seg=3)
    n = [20, 20, 10][lod]
    for i in range(n):
        t = (i + 0.5) / n
        x = -6.7 + 13.4 * t
        y = -0.95 * (1 - (2 * t - 1) ** 2)
        m = Mat(CANVAS, FLAGC[i % 6])
        w, h = 0.46 * 20 / n * (0.7 if lod == 2 else 1), 0.52
        V = [(x - w / 2, y, 0), (x + w / 2, y, 0), (x + w * 0.27, y - h * 0.5, 0.03), (x, y - h, 0.0), (x - w * 0.27, y - h * 0.5, 0.03)]
        for f in ((0, 4, 3, 2, 1), (0, 1, 2, 3, 4)):
            k.add(V, [f], m, sway=[0, 0, 0.55, 0.95, 0.55], uv=[(p[0], p[1]) for p in V])


@reg('lights', ground=False, reach=0.5)
def _(k, lod):
    """festoon of warm bulbs, 13.4 m"""
    pts = bunting_path(-6.7, 6.7, 0, 0.8, 20)
    k.tube(pts, 0.014, IRON, seg=3)
    for i in range(1, 20, 1 if lod < 2 else 2):
        p = pts[i]
        k.lathe([(0.03, 0), (0.03, 0.06)], p.x, p.y - 0.08, 0, IRON, seg=6)
        k.blob(0.085 if lod < 2 else 0.12, p.x, p.y - 0.15, 0, Mat(GLASS, 0xffdf9a, glow=0.8), sub=2 if lod == 0 else 1)


@reg('canopy', ground=False, reach=0.8)
def _(k, lod):
    """three shade sails slung over a market street, 13 m wide, at y = 0"""
    for i, (x, w, c) in enumerate(((-4.3, 4.2, 1), (0.1, 4.2, 0), (4.4, 4.0, 2))):
        m = CLOTH if c == 0 else Mat(CANVAS, 0xffffff, c)

        def f(u, v, x=x, w=w, i=i):
            sx, sz = 2 * u - 1, 2 * v - 1
            return (x + sx * w / 2 * (1 - 0.1 * (1 - sz * sz)), 0.25 * math.sin(i * 2) - 0.6 * (1 - sx * sx) * (0.5 + 0.5 * sz * sz) + 0.25 * sz * (1 if i % 2 else -1), sz * 1.9 * (1 - 0.12 * (1 - sx * sx)))
        k.grid(f, 8, 6, m, both=True, uv=lambda u, v: (u * 5, v * 5), sway=lambda u, v: 0.4 * math.sin(u * PI) * math.sin(v * PI))
    for z in (-1.95, 1.95):
        k.tube([(-6.8, 0.25, z), (6.8, 0.25, z)], 0.02, IRON, seg=4)


def stall(k, lod, kind):
    """a market stall, 2.9 m wide, its counter facing +z"""
    for sx in (-1, 1):
        k.box(0.09, 2.75, 0.09, sx * 1.4, 0, -0.75, WHITEW, r=0.015, skip='b')
        k.box(0.09, 2.2, 0.09, sx * 1.4, 0, 0.7, WHITEW, r=0.015, skip='b')
    with k.at(0, 0, 0.0):
        goods(k, lod, kind, 2.7, 0.92, 0.42, 1.0)
    k.box(2.8, 0.62, 0.05, 0, 0.1, 0.62, SHUTF, r=0.015)
    for sx in (-1, 1):
        k.box(0.05, 0.62, 1.1, sx * 1.36, 0.1, 0.05, SHUTF, r=0.015)
    with k.at(0, 0, -0.78):
        awning(k, lod, 0, 2.78, 3.15, 1.95, 0.72)
    if lod == 0:
        with k.at(0, 0.42, 0.65):
            art(k, dict(fruit=13, flower=3, fish=2, ceramic=12)[kind], 0.5, 0.5, 0)


for nm, kd in (('stall_f', 'fruit'), ('stall_l', 'flower'), ('stall_s', 'fish'), ('stall_c', 'ceramic')):
    P[nm] = ((lambda k, lod, kd=kd: stall(k, lod, kd)), dict(seed=31 + len(kd), reach=1.4))


@reg('scooter', reach=0.8)
def _(k, lod):
    """a parked scooter, nose toward +z, 1.75 m long"""
    BODY = Mat(METAL, 0xffffff, 2, group='gloss')
    CH = Mat(METAL, 0xe8ecee, group='gloss')
    for z in (0.62, -0.55):
        with k.at(0, 0.22, z, rz=PI / 2):
            k.lathe([(0.12, -0.05), (0.19, -0.05), (0.22, -0.02), (0.22, 0.02), (0.19, 0.05), (0.12, 0.05)], 0, 0, 0, Mat(METAL, 0x33302e), seg=18, cap=False)
            k.lathe([(0.001, -0.055), (0.12, -0.045), (0.13, 0), (0.12, 0.045), (0.001, 0.055)], 0, 0, 0, CH, seg=14, cap=False)

    def section(z, w, y0, y1):
        return [(math.cos(a) * w * (1 if math.sin(a) < 0 else 0.86), (y0 + y1) / 2 + math.sin(a) * (y1 - y0) / 2, z) for a in np.linspace(0, TAU, 15)]
    rear = [section(z, w, a, b) for z, w, a, b in ((-0.86, 0.05, 0.42, 0.5), (-0.8, 0.14, 0.34, 0.6), (-0.6, 0.2, 0.26, 0.68), (-0.36, 0.2, 0.24, 0.7), (-0.16, 0.16, 0.24, 0.66), (-0.04, 0.12, 0.24, 0.5))]
    F = [(j * 15 + i, j * 15 + i + 1, j * 15 + i + 16, j * 15 + i + 15) for j in range(5) for i in range(14)]
    k.add([p for s in rear for p in s], [f[::-1] for f in F], BODY.but(angle=70))
    k.box(0.34, 0.05, 0.5, 0, 0.23, 0.12, BODY, r=0.02)
    k.grid(lambda u, v: ((u - 0.5) * (0.46 - 0.16 * v), 0.25 + 0.68 * v, 0.36 + 0.14 * v + 0.09 * (1 - (2 * u - 1) ** 2)), 6, 6, BODY, both=True)
    k.grid(lambda u, v: ((u - 0.5) * 0.17 * math.sin(PI * (0.18 + 0.64 * v)) * 1.2, 0.22 + math.sin(PI * (0.1 + 0.75 * v)) * 0.29, 0.62 - math.cos(PI * (0.1 + 0.75 * v)) * 0.29), 4, 8, BODY, both=True)
    k.tube([(0, 0.25, 0.58), (0, 1.0, 0.44)], 0.028, CH, seg=8)
    k.tube(cat([(-0.33, 1.0, 0.36), (-0.12, 1.03, 0.45), (0.12, 1.03, 0.45), (0.33, 1.0, 0.36)], 4), 0.018, CH, seg=6)
    for s in (-1, 1):
        k.tube([(s * 0.33, 1.0, 0.36), (s * 0.23, 1.02, 0.41)], 0.027, Mat(METAL, 0x4a3426), seg=6)
        k.tube([(s * 0.24, 1.02, 0.4), (s * 0.3, 1.2, 0.36)], 0.008, CH, seg=4)
        k.blob(0.06, s * 0.31, 1.24, 0.36, CH, sc=(1, 0.8, 0.3), sub=2)
    k.blob(0.12, 0, 1.0, 0.47, BODY, sc=(1, 0.85, 0.8), sub=3)
    k.lathe([(0.001, 0), (0.06, 0.002), (0.075, -0.01)], 0, 0, 0, GLOW) if False else None
    with k.at(0, 1.0, 0.56, rx=PI / 2):
        k.lathe([(0.085, -0.02), (0.085, 0.0), (0.06, 0.018), (0.001, 0.025)], 0, 0, 0, Mat(GLASS, 0xfff2cf, glow=0.25), seg=12)
    k.blob(0.2, 0, 0.73, -0.42, Mat(CANVAS, 0x7a4a32, uvs=0.4), sc=(0.85, 0.3, 1.55), sub=3)
    with k.at(0, 0.72, -0.86):
        k.box(0.4, 0.26, 0.26, 0, 0, 0, Mat(WICKER, 0xeacb96, uvs=0.6), r=0.05)
        k.cards([(k.r(-0.12, 0.12), 0.33, k.r(-0.06, 0.06), 0.3) for _ in range([7, 3, 1][lod])], LEAF, (0, 0.05, 0), [14, 5])


@reg('bike', reach=0.8, lods=2)
def _(k, lod):
    """a bicycle leaning on its stand with a flower basket, nose toward +z"""
    F = Mat(METAL, 0xffffff, 2, group='gloss')
    for z in (0.52, -0.5):
        with k.at(0, 0.34, z, rz=PI / 2):
            k.tube([(math.cos(a / 24 * TAU) * 0.32, 0, math.sin(a / 24 * TAU) * 0.32) for a in range(25)], 0.02, Mat(METAL, 0x2f2c2a), seg=6)
            for i in range(9 if lod == 0 else 0):
                a = i / 9 * PI
                k.tube([(math.cos(a) * 0.31, 0, math.sin(a) * 0.31), (-math.cos(a) * 0.31, 0, -math.sin(a) * 0.31)], 0.004, WHITEM, seg=3)
    for a, b in (((0, 0.34, -0.5), (0, 0.32, -0.06)), ((0, 0.34, -0.5), (0, 0.76, -0.2)), ((0, 0.32, -0.06), (0, 0.84, -0.23)), ((0, 0.32, -0.06), (0, 0.8, 0.36)), ((0, 0.72, -0.18), (0, 0.8, 0.36)), ((0, 0.34, 0.52), (0, 0.98, 0.33))):
        k.tube([a, b], 0.018, F, seg=6)
    k.tube(cat([(-0.26, 0.98, 0.16), (-0.18, 1.02, 0.34), (0, 1.0, 0.36), (0.18, 1.02, 0.34), (0.26, 0.98, 0.16)], 4), 0.014, WHITEM, seg=5)
    k.blob(0.12, 0, 0.88, -0.25, Mat(CLAY, 0x7a4a32), sc=(0.7, 0.35, 1.1), sub=2)
    k.lathe([(0.13, 0), (0.18, 0.2)], 0, 0.72, 0.62, Mat(WICKER, 0xeacb96, uvs=0.5), seg=12, cap=False, squash=0.8)
    k.cards([(k.r(-0.12, 0.12), 0.98 + k.r(-0.04, 0.08), 0.62 + k.r(-0.1, 0.1), 0.34) for _ in range(9 if lod == 0 else 4)], LEAF, (0, 0.75, 0.62), [14, 3, 5])


@reg('cart', reach=1.2)
def _(k, lod):
    """a flower seller's handcart, 2 m long along z"""
    k.box(1.0, 0.1, 1.9, 0, 0.72, 0, SHUTF, r=0.02)
    for s in (-1, 1):
        k.box(0.05, 0.3, 1.9, s * 0.5, 0.76, 0, SHUTF, r=0.015)
        k.box(1.0, 0.3, 0.05, 0, 0.76, s * 0.94, SHUTF, r=0.015)
        with k.at(s * 0.58, 0.46, 0.3, rz=PI / 2):
            k.tube([(math.cos(a / 20 * TAU) * 0.42, 0, math.sin(a / 20 * TAU) * 0.42) for a in range(21)], 0.035, OAK, seg=6)
            for i in range(5 if lod == 0 else 2):
                a = i / 5 * PI
                k.tube([(math.cos(a) * 0.41, 0, math.sin(a) * 0.41), (-math.cos(a) * 0.41, 0, -math.sin(a) * 0.41)], 0.02, OAK, seg=5)
        k.tube([(s * 0.42, 0.74, -0.9), (s * 0.4, 0.85, -1.45)], 0.025, OAK, seg=6)
        k.box(0.06, 0.72, 0.06, s * 0.42, 0, -0.8, OAK, r=0.01, skip='b')
        k.box(0.05, 1.5, 0.05, s * 0.47, 0.9, 0.85, WHITEW, r=0.012)
        k.box(0.05, 1.5, 0.05, s * 0.47, 0.9, -0.85, WHITEW, r=0.012)
    k.grid(lambda u, v: ((u - 0.5) * 1.35, 2.38 + 0.34 * math.sin(u * PI), (v - 0.5) * 2.2), 8, 1, CLOTH2, both=True, uv=lambda u, v: (u * 2, v * 3))
    for i in range([30, 14, 6][lod]):
        x, z = k.r(-0.38, 0.38), k.r(-0.8, 0.8)
        if lod == 0 and i % 3 == 0:
            k.lathe([(0.06, 0), (0.085, 0.16), (0.09, 0.18)], x, 0.82, z, Mat(METAL, k.pick([0x9fb6b0, 0xcfd8d4, 0x7aa09b])), seg=8)
        tuft(k, lod, x, z, [0.55, 0.7, 1.0][lod], k.pick([4, 5, 14, 3, 14]), 2, 0.86)


@reg('fountain', reach=2)
def _(k, lod):
    """the plaza fountain, 4.4 m across"""
    S = Mat(TRIM, 0xf6ecd8)
    n = 8
    ring = lambda r: [(math.cos((i + 0.5) / n * TAU) * r, 0, math.sin((i + 0.5) / n * TAU) * r) for i in range(n)][::-1]
    k.lathe([(2.45, 0), (2.45, 0.16), (2.2, 0.17)], 0, 0, 0, S, seg=8, cap=False)
    k.sweep([(-0.2, 0), (0, 0), (0.02, 0.3), (0.08, 0.36), (0.1, 0.48), (-0.24, 0.5), (-0.26, 0.2)], [(p[0], 0.15, p[2]) for p in ring(2.0)], S, closed=True)
    k.lathe([(0.001, 0), (1.78, 0.001)], 0, 0.52, 0, Mat(GLASS, 0x5fc7c9), seg=16, cap=False)
    k.lathe([(0.42, 0.2), (0.42, 0.5), (0.3, 0.62), (0.2, 0.9), (0.24, 1.15), (0.3, 1.2), (0.95, 1.42), (1.06, 1.52), (1.04, 1.58), (0.92, 1.53)], 0, 0, 0, S, seg=20, cap=False)
    k.lathe([(0.001, 1.5), (0.94, 1.5)], 0, 0, 0, Mat(GLASS, 0x7fd8d6), seg=16, cap=False)
    k.lathe([(0.2, 1.5), (0.14, 1.75), (0.13, 1.95), (0.18, 2.0), (0.5, 2.14), (0.56, 2.22), (0.5, 2.2)], 0, 0, 0, S, seg=16, cap=False)
    k.lathe([(0.12, 2.1), (0.08, 2.32), (0.13, 2.42), (0.1, 2.52), (0.001, 2.6)], 0, 0, 0, S, seg=12)
    W = Mat(GLASS, 0xdff6f6, glow=0.05)
    if lod < 2:
        for i in range(8):   # falling water
            a = (i + 0.5) / 8 * TAU
            for r0, r1, y0, y1 in ((0.55, 0.72, 2.2, 1.52), (1.04, 1.4, 1.54, 0.54)):
                k.tube([(math.cos(a) * (r0 + (r1 - r0) * t), y0 + 0.1 * math.sin(t * PI) - (y0 - y1) * t * t, math.sin(a) * (r0 + (r1 - r0) * t)) for t in np.linspace(0, 1, 6)], 0.022, W, seg=5, sway=lambda v: 0.12)


@reg('kiosk', reach=1.6)
def _(k, lod):
    """a green newspaper kiosk, eight-sided, 2.2 m across"""
    G = Mat(PAINTWOOD, 0xffffff, 2, uvs=2)
    k.lathe([(1.12, 0), (1.12, 0.14), (1.02, 0.16)], 0, 0, 0, STN, seg=8, cap=False)
    k.lathe([(1.0, 0.1), (1.0, 0.95)], 0, 0, 0, G, seg=8, cap=False)
    k.lathe([(1.06, 0.95), (1.1, 0.98), (1.1, 1.03), (0.9, 1.04)], 0, 0, 0, WHITEW, seg=8, cap=False)
    k.lathe([(0.86, 1.0), (0.86, 2.3)], 0, 0, 0, Mat(PLASTER, 0xf1c98f, glow=0.12), seg=8, cap=False)
    for i in range(8):
        a = i / 8 * TAU
        k.box(0.11, 1.4, 0.11, math.cos(a) * 0.96, 0.98, math.sin(a) * 0.96, G, r=0.02, skip='bt')
        a += PI / 8
        with k.at(math.cos(a) * 0.93, 0, math.sin(a) * 0.93, ry=PI / 2 - a):
            if lod < 2:
                for x, y, p in ((-0.17, 1.72, 9), (0.17, 1.72, 10), (-0.17, 1.28, 13), (0.17, 1.28, 11)):
                    with k.at(x, y, 0.02):
                        art(k, p, 0.29, 0.38)
                k.box(0.6, 0.55, 0.03, 0, 0.26, 0.0, G, r=0.012)
    k.lathe([(1.0, 2.34), (1.3, 2.4), (1.32, 2.5), (1.1, 2.62), (0.75, 2.86), (0.4, 3.12), (0.2, 3.3), (0.12, 3.5), (0.16, 3.58), (0.1, 3.7), (0.001, 3.86)], 0, 0, 0, Mat(METAL, 0xffffff, 2), seg=16)


@reg('davit', reach=1.4)
def _(k, lod):
    """a small dockside crane lifting a crate over the water (toward -x)"""
    G = Mat(METAL, 0x1f8a86)
    k.box(0.9, 0.35, 0.9, 0, 0, 0, STN.but(layer=TRIM), r=0.05)
    k.lathe([(0.24, 0.35), (0.24, 0.45), (0.15, 0.5), (0.13, 2.6), (0.18, 2.66), (0.12, 2.8)], 0, 0, 0, G, seg=12)
    p = cat([(0, 2.5, 0), (-0.25, 3.5, 0), (-1.1, 4.2, 0), (-2.3, 4.25, 0)], 6)
    k.tube(p, 0.085, G, seg=8, caps=True)
    k.tube([(0, 2.0, 0), (-0.7, 3.75, 0)], 0.04, G, seg=6)
    with k.at(-2.3, 4.15, 0, rx=PI / 2):
        k.lathe([(0.08, -0.05), (0.15, -0.05), (0.12, 0), (0.15, 0.05), (0.08, 0.05)], 0, 0, 0, IRON, seg=12)
    k.tube([(-2.42, 4.15, 0), (-2.42, 2.3, 0)], 0.012, ROPE, seg=4)
    if lod < 2:
        for sx in (-1, 1):
            for sz in (-1, 1):
                k.tube([(-2.42, 2.3, 0), (-2.42 + sx * 0.3, 1.86, sz * 0.22)], 0.009, ROPE, seg=3)
    crate(k, lod, -2.42, 1.52, 0, 1, 0.2, FR['orange'])
    with k.at(0.0, 1.35, 0.17, rx=PI / 2):
        k.lathe([(0.16, -0.03), (0.2, 0), (0.16, 0.03)], 0, 0, 0, IRON, seg=14)


@reg('waysign', reach=0.8, lods=2)
def _(k, lod):
    k.lathe([(0.12, 0), (0.12, 0.1), (0.05, 0.16), (0.045, 2.6), (0.07, 2.64), (0.001, 2.75)], 0, 0, 0, WHITEW, seg=10)
    for y, a, c in ((2.3, 0.35, 0x1f8a86), (1.98, -2.7, 0xe0654a), (1.66, 0.1, 0x2a4b73)):
        with k.at(0, y, 0, ry=a):
            k.shape([[(0.0, -0.12), (0.75, -0.12), (0.93, 0), (0.75, 0.12), (0.0, 0.12)]], 0.05, Mat(PAINTWOOD, c, uvs=2), bevel=0.012, x=0.02, z=0.075, skip_back=False)
            k.shape([[(0.12, -0.03), (0.6, -0.03), (0.6, -0.07), (0.72, 0), (0.6, 0.07), (0.6, 0.03), (0.12, 0.03)]], 0.02, WHITEW, x=0.02, z=0.09)


# ---------- boats (float with y = 0 at the water, bow toward +z) ----------
def hull(k, L, W, H, keel, mat, inner, n=14, stern=0.72, sheer=0.35, trim=None, deck=None):
    """a carvel hull lofted from sections; returns gunwale points"""
    if k.lod:
        n = max(5, n // (1 + k.lod))
    m = 7 if k.lod == 0 else 5
    secs, rail = [], []
    for i in range(n + 1):
        t = i / n
        z = -L / 2 + L * t
        b = W / 2 * (stern + (1 - stern) * min(1, t / 0.4)) if t < 0.4 else W / 2 * max(0.0, 1 - ((t - 0.4) / 0.6) ** 2.3)
        b = max(b, 0.015)
        top = H + sheer * (abs(t - 0.38) / 0.62) ** 2.2
        zf = 0.32 * L * 0.16 * max(0, (t - 0.75) / 0.25)
        s = []
        for j in range(m + 1):
            q = j / m
            a = q * PI / 2
            s.append((math.sin(a) ** 0.62 * b, -keel + (top + keel) * (1 - math.cos(a)) ** 0.8, z + zf * q))
        secs.append(s)
        rail.append((b, top, z + zf))
    for sgn in (1, -1):
        V = [(p[0] * sgn, p[1], p[2]) for s in secs for p in s]
        F = [(i * (m + 1) + j, i * (m + 1) + j + 1, (i + 1) * (m + 1) + j + 1, (i + 1) * (m + 1) + j) for i in range(n) for j in range(m)]
        k.add(V, F if sgn < 0 else [f[::-1] for f in F], mat.but(angle=60))
        W2 = [(p[0] * sgn * 0.9, p[1] + 0.03 if j < m else p[1], p[2]) for s in secs for j, p in enumerate(s)]
        if inner:
            k.add(W2, F[::1] if sgn > 0 else [f[::-1] for f in F], inner.but(angle=60))
    V = [(s_ * p[0], p[1], p[2]) for p in secs[0] for s_ in (1, -1)]
    k.add(V, [(j * 2, j * 2 + 2, j * 2 + 3, j * 2 + 1)[::1] for j in range(m)], mat)
    k.add(V, [(j * 2, j * 2 + 1, j * 2 + 3, j * 2 + 2) for j in range(m)], inner or mat)
    tm = trim or OAK
    path = [(-r[0], r[1], r[2]) for r in rail] + [(r[0], r[1], r[2]) for r in rail[::-1][1:]]
    k.tube(path, 0.045 if L > 4 else 0.035, tm, seg=6)
    if deck is not None:
        V, F = [], []
        for i, r in enumerate(rail):
            V += [(-r[0] * 0.96, r[1] - deck, r[2]), (r[0] * 0.96, r[1] - deck, r[2])]
            if i:
                F.append((i * 2 - 2, i * 2, i * 2 + 1, i * 2 - 1))
        k.add(V, F, OAK.but(grain='z'))
    return rail


def oars(k, w, y, z):
    for s in (-1, 1):
        k.tube([(s * w * 0.35, y + 0.04, z - 0.9), (s * w * 0.5, y + 0.1, z + 0.9)], 0.022, OAK, seg=6)
        k.box(0.1, 0.02, 0.4, s * w * 0.51, y + 0.09, z + 1.05, OAK, r=0.008)


@reg('boat_row', ground=False, reach=1)
def _(k, lod):
    hull(k, 3.4, 1.35, 0.42, 0.22, Mat(PAINTWOOD, 0xffffff, 1, uvs=1.6, grain='z'), OAK.but(col=0xe8d8c2), sheer=0.22)
    for z in (-0.95, 0.0, 0.8):
        k.box(1.12 if z < 0.5 else 0.9, 0.045, 0.24, 0, 0.27, z, OAK, r=0.012)
    if lod < 2:
        oars(k, 1.1, 0.34, 0.0)
        k.tube([(math.cos(a * 0.7) * 0.17, 0.06 + a * 0.004, 1.15 + math.sin(a * 0.7) * 0.15) for a in range(24)], 0.022, ROPE, seg=4)


@reg('boat_fish', ground=False, reach=1.4)
def _(k, lod):
    """a gozzo: the painted wooden fishing boat of every Mediterranean harbour"""
    A, T2 = Mat(PAINTWOOD, 0xffffff, 1, uvs=1.6, grain='z'), Mat(PAINTWOOD, 0xffffff, 2, uvs=2)
    r = hull(k, 6.2, 2.2, 0.75, 0.35, A, OAK.but(col=0xe8d8c2), n=18, sheer=0.55, trim=T2, deck=0.42)
    for f in (0.72, 0.9):
        k.tube([(-p[0] * (1.0 if f > 0.8 else 0.985), -0.35 + (p[1] + 0.35) * f, p[2]) for p in r] + [(p[0] * (1.0 if f > 0.8 else 0.985), -0.35 + (p[1] + 0.35) * f, p[2]) for p in r[::-1][1:]], 0.03, WHITEW, seg=5)
    k.box(1.25, 1.15, 1.25, 0, 0.38, -0.9, WHITEW, r=0.06)
    k.box(1.5, 0.09, 1.55, 0, 1.5, -0.86, T2, r=0.035)
    for x, z, ry in ((0, -0.25, 0), (0.63, -0.9, PI / 2), (-0.63, -0.9, -PI / 2)):
        with k.at(x, 0.98, z + (0.0 if x else -0.02), ry=ry):
            k.box(0.8, 0.36, 0.03, 0, 0, 0.0, Mat(GLASS, 0x3f6a7a), r=0.01)
            if lod < 2:
                k.shape([[(-0.44, -0.04), (0.44, -0.04), (0.44, 0.4), (-0.44, 0.4)], [(-0.38, 0.02), (0.38, 0.02), (0.38, 0.34), (-0.38, 0.34)]], 0.03, T2, z=0.03)
    k.lathe([(0.05, 0), (0.035, 2.9)], 0, 1.55, -0.5, OAK, seg=8)
    if lod < 2:
        k.tube([(0, 3.4, -0.5), (0, 2.2, 1.1), (0, 1.3, 2.6)], 0.012, ROPE, seg=3)
        k.tube([(0, 4.35, -0.5), (0, 1.4, 3.0)], 0.009, ROPE, seg=3)
        k.tube([(0, 4.35, -0.5), (0, 1.1, -2.9)], 0.009, ROPE, seg=3)
        for z, y in ((0.35, 0.72), (1.1, 0.78)):
            crate(k, max(1, lod), 0.35, 0.42 + 0.02, z, 0.8, 0.2, FR['lemon'])
        k.blob(0.4, -0.3, 0.52, 1.3, Mat(CANVAS, 0x2f7f7d, uvs=0.5), sc=(0.9, 0.5, 1.3), sub=3, rough=0.3, freq=2.5)
        for s in (-1, 1):
            for i in range(3):
                with k.at(s * 1.1, 0.42, -1.4 + i * 1.1, rx=PI / 2, ry=0):
                    pass
                k.blob(0.13, s * 1.13, 0.42, -1.6 + i * 1.2, Mat(CLAY, 0xf7f0e2 if i % 2 else 0xf0763a), sc=(0.9, 1.5, 0.9), sub=2)
        with k.at(-0.66, 1.15, -1.3, ry=-PI / 2):
            k.tube([(math.cos(a / 14 * TAU) * 0.18, math.sin(a / 14 * TAU) * 0.18, 0.02) for a in range(15)], 0.05, Mat(CANVAS, 0xf0594a), seg=7)
    V = [(0, 4.4, -0.52), (0, 4.0, -0.52), (0, 3.98, -1.0), (0, 4.38, -1.05)]
    for f in ((0, 1, 2, 3), (3, 2, 1, 0)):
        k.add(V, [f], CLOTH2, sway=[0, 0, 0.8, 0.8], uv=[(p[2], p[1]) for p in V])


@reg('boat_sail', ground=False, reach=1.4)
def _(k, lod):
    A = Mat(METAL, 0xfbf6ea, group='gloss')
    hull(k, 7.4, 2.3, 0.72, 0.42, A, None, n=18, stern=0.62, sheer=0.35, trim=OAK, deck=0.05)
    k.box(1.2, 0.42, 2.5, 0, 0.64, 0.35, Mat(METAL, 0xfbf6ea, group='gloss'), r=0.14, seg=3, taper=0.82)
    if lod < 2:
        for s in (-1, 1):
            for i in range(3):
                with k.at(s * 0.565, 0.86, -0.35 + i * 0.72, ry=s * PI / 2, rx=-0.12):
                    k.lathe([(0.1, 0), (0.1, 0.012)], 0, 0, 0, IRON, seg=10) if False else k.box(0.4, 0.13, 0.02, 0, -0.05, 0, Mat(GLASS, 0x2f5566), r=0.008)
        k.box(1.15, 0.05, 1.5, 0, 0.7, -2.0, OAK, r=0.02)
    k.lathe([(0.07, 0), (0.05, 8.6), (0.02, 8.7)], 0, 0.7, 0.75, WHITEM, seg=8)
    k.tube([(0, 1.75, 0.7), (0, 1.62, -2.9)], 0.045, WHITEM, seg=7)
    st = Mat(CANVAS, 0xffffff, 1)

    def main(u, v):   # u along the boom, v up the mast
        z = 0.66 - 3.45 * u * (1 - v) ** 0.9
        return (0.42 * math.sin(PI * u) * (1 - v * 0.7) * math.sin(PI * min(1, v + 0.25)), 1.85 + 7.0 * v, z)

    def jib(u, v):
        return (0.4 * math.sin(PI * u) * math.sin(PI * min(1, v * 0.9 + 0.2)), 1.05 + 6.9 * v, 0.85 + (2.75 * u) * (1 - v))
    for i in range(6):
        a, b = i / 6, (i + 1) / 6
        k.grid(lambda u, v: main(u, a + (b - a) * v), 6, 2, CLOTH if i not in (4,) else st, both=True, uv=lambda u, v: (u * 4 * (1 - a), v * 1.5), sway=lambda u, v: 0.12 * u)
    k.grid(jib, 6, 9, st, both=True, uv=lambda u, v: (u * 3 * (1 - v), v * 8), sway=lambda u, v: 0.1 * u * (1 - v))
    if lod < 2:
        for x, z in ((1.05, 0.5), (-1.05, 0.5), (0, 3.9), (0, -3.6)):
            k.tube([(0, 9.2, 0.75), (x, 0.85, z)], 0.008, IRON, seg=3)


# ---------- landmarks ----------
@reg('lighthouse', reach=3)
def _(k, lod):
    """16 m tall on its own rock; y = 0 at the water"""
    rock(k, min(lod, 1), 5.2, (1.25, 0.62, 1.1), 3, 0.2, col=0xdccfba)
    S = Mat(PLASTER, 0xfdf6e8)
    y0 = 2.6
    k.lathe([(2.9, 0), (2.9, 0.4), (2.5, 0.5)], 0, y0 - 0.3, 0, STN, seg=20)
    R = lambda t: 1.9 - 0.75 * t ** 0.8
    for i in range(6):
        a, b = i / 6, (i + 1) / 6
        k.lathe([(R(a + (b - a) * q), (a + (b - a) * q) * 9.6) for q in (0, 0.5, 1)], 0, y0 + 0.2, 0, S if i % 2 == 0 else Mat(PLASTER, 0xd84a3c), seg=24, cap=False)
    k.lathe([(1.15, 0), (1.5, 0.35), (1.62, 0.4), (1.62, 0.55), (0.9, 0.56)], 0, y0 + 9.7, 0, CREAM, seg=24, cap=False)
    k.lathe([(0.86, 0), (0.86, 1.5)], 0, y0 + 10.2, 0, Mat(GLASS, 0xffe9ae, glow=0.95), seg=12, cap=False)
    k.lathe([(1.12, 0), (1.14, 0.08), (0.95, 0.5), (0.5, 0.92), (0.14, 1.1), (0.12, 1.3), (0.2, 1.4), (0.001, 1.6)], 0, y0 + 11.7, 0, Mat(METAL, 0xd84a3c), seg=20)
    if lod < 2:
        for i in range(12):
            a = i / 12 * TAU
            k.tube([(math.cos(a) * 0.88, y0 + 10.2, math.sin(a) * 0.88), (math.cos(a) * 0.88, y0 + 11.7, math.sin(a) * 0.88)], 0.03, IRON, seg=4)
            k.tube([(math.cos(a) * 1.55, y0 + 10.25, math.sin(a) * 1.55), (math.cos(a) * 1.55, y0 + 11.05, math.sin(a) * 1.55)], 0.02, WHITEM, seg=4)
        for h in (10.65, 11.05):
            k.tube([(math.cos(a / 24 * TAU) * 1.55, y0 + h, math.sin(a / 24 * TAU) * 1.55) for a in range(25)], 0.025, WHITEM, seg=5)
        for i, h in enumerate((2.2, 5.0, 7.6)):
            with k.at(0, y0 + h, 0, ry=0.9):
                with k.at(0, 0, R(h / 9.6) + 0.13):
                    window(k, dict(x=0, y=0, w=0.6, h=1.0, rise=0.3, bars=1), max(1, lod))
        with k.at(0, y0 + 0.1, 0, ry=0.9):
            with k.at(0, 0, 1.98):
                door(k, dict(x=0, w=1.0, h=2.0, rise=0.5), 1)
    # the keeper's cottage
    with k.at(-3.6, y0 - 0.5, 0.6, ry=0.7):
        k.box(3.2, 2.2, 2.6, 0, 0, 0, S, r=0.06, cut=1)
        hip(k, max(1, lod), 3.2, 2.6, 2.2, 0.9, ov=0.25)
        with k.at(0, 0, 1.36):
            window(k, dict(x=-0.8, y=0.9, w=0.7, h=0.8, shutters=lod < 2), max(1, lod))
            window(k, dict(x=0.85, y=0.9, w=0.7, h=0.8, shutters=lod < 2), max(1, lod))


def arch_ring(k, r, w, d, n, x, y, z, mat, a0=0.0, a1=PI):
    """voussoirs"""
    for i in range(n):
        b0, b1 = a0 + (a1 - a0) * i / n + 0.012, a0 + (a1 - a0) * (i + 1) / n - 0.012
        k.shape([[(math.cos(b0) * r, math.sin(b0) * r), (math.cos(b0) * (r + w), math.sin(b0) * (r + w)), (math.cos(b1) * (r + w), math.sin(b1) * (r + w)), (math.cos(b1) * r, math.sin(b1) * r)]], d, mat, bevel=0.03, x=x, y=y, z=z)


def tower(k, lod, x, z, r, h):
    S = Mat(STONE, 0xf0e4cd)
    k.lathe([(r * 1.12, 0), (r * 1.12, 0.5), (r * 1.04, 0.7), (r, h)], x, 0, z, S, seg=22, cap=False)
    k.lathe([(r, 0), (r * 1.14, 0.3), (r * 1.16, 0.36), (r * 1.16, 0.6)], x, h, z, CREAM, seg=22, cap=False)
    n = 11
    for i in range(n):
        a = i / n * TAU
        with k.at(x, h + 0.6, z, ry=a):
            k.box(0.75, 0.85, 0.4, 0, 0, r * 1.0, S, r=0.05, skip='b')
    k.lathe([(r * 1.02, 0), (r * 0.6, 1.5), (0.12, 2.9), (0.05, 3.3), (0.001, 3.4)], x, h + 0.75, z, Mat(ROOF, 0xffffff), seg=18, cap=False)
    k.tube([(x, h + 4.0, z), (x, h + 5.9, z)], 0.035, IRON, seg=5)
    for f in (0, 1):
        k.grid(lambda u, v: (x + (0.02 + 1.7 * u) , h + 5.8 - v * 0.95 * (1 - 0.6 * u), z + 0.05 * math.sin(u * 7)), 5, 2, Mat(CANVAS, 0xffffff, 2), both=True, sway=lambda u, v: u * 0.9) if f == 0 else None


@reg('gate', reach=3)
def _(k, lod):
    """the old town gate: a round arch over the whole street between two towers. Opening 9.4 m wide, 7.3 m high; 8 m deep (z +4 .. -4)"""
    S = Mat(STONE, 0xf3e7d0)
    n = [18, 10, 6][lod]
    R, ys, top = 4.7, 2.6, 9.4
    hole = [(-R, 0), (R, 0)] + [(math.cos(i / n * PI) * R, ys + math.sin(i / n * PI) * R) for i in range(n + 1)]
    k.shape([[(-7.4, 0), (-R, 0)] + hole[2:][::-1] + [(R, 0), (7.4, 0), (7.4, top), (-7.4, top)]], 8, S, z=4, cut=1.6, skip_back=False)
    if lod < 2:
        for z in (4.12,):
            arch_ring(k, R - 0.02, 0.72, 0.3, 17, 0, ys, z, CREAM)
            for s in (-1, 1):
                for j in range(5):
                    k.box(0.8 if j % 2 else 0.62, 0.5, 0.3, s * (R + (0.4 if j % 2 else 0.31)), 0.03 + j * 0.52, z - 0.15, CREAM, r=0.04, skip='k')
        k.box(1.0, 1.25, 0.5, 0, ys + R - 0.12, 4.05, CREAM, r=0.06, taper=1.2)
        with k.at(0, 8.75, 4.16):   # the town's round plaque
            k.lathe([(0.001, 0), (0.001, 0)], 0, 0, 0, CREAM) if False else None
            with k.at(rx=PI / 2):
                k.lathe([(0.78, -0.1), (0.8, 0.02), (0.68, 0.07), (0.66, 0.03)], 0, 0, 0, CREAM, seg=22, cap=False)
            art(k, 7, 1.34, 1.34, 0.04, 0, True)
        climber(k, lod, [(-5.6, 0.2, 4.1), (-5.9, 2.6, 4.15), (-5.4, 5.0, 4.15), (-3.6, 7.4, 4.2)], size=1.1, spread=0.5)
        climber(k, lod, [(5.8, 0.2, 4.1), (5.6, 2.4, 4.15), (6.2, 4.6, 4.15)], cell=13, size=1.0, spread=0.5)
    for zz, f in ((4, 1), (-4, -1)):
        k.sweep(CORN, [(-7.4, top - 0.1, zz), (7.4, top - 0.1, zz)] if f > 0 else [(7.4, top - 0.1, zz), (-7.4, top - 0.1, zz)], CREAM, flip=False)
        for i in range(-5, 6):
            k.box(0.85, 0.95, 0.7, i * 1.32, top + 0.2, zz - 0.35 * f, S, r=0.06, skip='b')
    for s in (-1, 1):
        tower(k, lod, s * 9.2, 1.4, 2.35, 11.6)
        for y in (3.4, 7.2):
            with k.at(s * 9.2, y, 1.4, ry=-s * 0.35):
                with k.at(0, 0, 2.5):
                    window(k, dict(x=0, y=0, w=0.7, h=1.3, rise=0.35, bars=2, box=2 if y > 5 else None), max(1, lod))
        if lod < 2:
            with k.at(s * 3.95, 3.7, 4.35):
                lamp_head(k, lod, 0, 0, 0.3, 1.2)
                k.tube(cat([(s * 0.7, 0.2, -0.3), (s * 0.4, 0.95, 0.0), (0, 0.95, 0.3), (0, 0.78, 0.3)], 4), 0.03, GREEN, seg=5)


@reg('belltower', reach=3)
def _(k, lod):
    """the campanile, 4.4 m square and 21 m tall, clock toward +z"""
    S, W, n = Mat(STONE, 0xf3e7d0), 4.4, 6 if lod == 0 else 4
    k.box(W + 0.4, 1.0, W + 0.4, 0, 0, 0, STN, r=0.08)
    k.box(W, 12.4, W, 0, 1.0, 0, WALL, r=0.05, cut=1.8, skip='bt')
    if lod < 2:
        for sx in (-1, 1):
            for sz in (-1, 1):
                for j in range(24):
                    q = 0.62 if j % 2 else 0.42
                    k.box(q, 0.46, q, sx * (W / 2 - q / 2 + 0.04), 1.05 + j * 0.51, sz * (W / 2 - q / 2 + 0.04), CREAM, r=0.03 if lod == 0 else 0, skip='bt')
    sq = lambda a, y: [(-a, y, -a), (-a, y, a), (a, y, a), (a, y, -a)]
    k.sweep(CORN, sq(W / 2, 13.2), CREAM, closed=True)
    for i in range(4):
        with k.at(0, 13.5, 0, ry=i * PI / 2):
            k.shape([[(-1.95, 0), (1.95, 0), (1.95, 3.6), (-1.95, 3.6)], outline(0, 0.5, 1.7, 2.6, 0.85, 10 if lod == 0 else 5)], 0.5, WALL, bevel=0.03, z=1.95)
            if lod < 2:
                k.box(1.9, 0.12, 0.3, 0, 0.42, 1.95, CREAM, r=0.03)
                for x in (-0.6, -0.2, 0.2, 0.6):
                    k.lathe([(0.06, 0), (0.09, 0.15), (0.05, 0.4), (0.07, 0.5)], x, 0.5, 1.9, CREAM, seg=7)
        with k.at(0, 0, 0, ry=i * PI / 2):
            with k.at(0, 10.9, W / 2):
                if i in (0, 1, 3):
                    with k.at(rx=PI / 2):
                        k.lathe([(1.2, -0.05), (1.24, 0.08), (1.06, 0.13), (1.02, 0.06)], 0, 0, 0, CREAM, seg=26, cap=False)
                    art(k, 15, 2.06, 2.06, 0.07, 0, True)
            if i in (0, 1, 3) and lod < 2:
                with k.at(0, 0, W / 2 + 0.19):
                    for y in (3.4, 6.6):
                        window(k, dict(x=0, y=y, w=0.9, h=1.7, rise=0.45, bars=2, key=True), max(1, lod))
    k.lathe([(0.62, 0), (0.6, 0.1), (0.42, 0.5), (0.36, 0.95), (0.1, 1.15), (0.06, 1.4)], 0, 14.7, 0, BRASS, seg=16)
    k.sweep(CORN, sq(1.95, 16.95), CREAM, closed=True)
    hip(k, max(1, lod), 3.9, 3.9, 17.3, 3.2, ov=0.35)
    k.tube([(0, 20.4, 0), (0, 22.0, 0)], 0.04, IRON, seg=5)
    k.blob(0.18, 0, 20.9, 0, BRASS, sub=2)


@reg('chapel', reach=2.5)
def _(k, lod):
    """whitewashed chapel with a blue dome, front toward +z"""
    S, B = Mat(PLASTER, 0xfffaf0), Mat(PLASTER, 0x2f7fb8)
    k.box(5.4, 3.6, 7, 0, 0, -3.5, S, r=0.12, cut=1.4, skip='b')
    k.shape([[(-2.7, 0), (2.7, 0), (2.7, 3.6), (1.9, 4.3), (1.2, 4.6), (1.2, 6.4), (0.6, 7.0), (0, 7.2), (-0.6, 7.0), (-1.2, 6.4), (-1.2, 4.6), (-1.9, 4.3), (-2.7, 3.6)], outline(0, 5.0, 1.1, 1.5, 0.55, 8), outline(0, 0.02, 1.5, 2.6, 0.75, 8)], 0.4, S, bevel=0.05, z=0.15, cut=1.2, skip_back=False)
    door(k, dict(x=0, w=1.5, h=2.6, rise=0.75), min(lod, 1)) if lod < 2 else k.box(1.5, 2.6, 0.05, 0, 0, 0, SHUTF, r=0)
    k.lathe([(0.3, 0), (0.28, 0.08), (0.2, 0.3), (0.16, 0.5), (0.05, 0.6)], 0, 5.55, 0, BRASS, seg=12)
    k.lathe([(1.95, 0), (1.95, 1.0), (2.05, 1.05), (2.05, 1.2)], 0, 3.6, -4.2, S, seg=24, cap=False)
    k.lathe([(math.cos(a) * 1.95, math.sin(a) * 1.9) for a in np.linspace(0, PI / 2 - 0.06, 9)] + [(0.1, 2.2), (0.12, 2.35), (0.001, 2.45)], 0, 4.8, -4.2, B, seg=26, cap=False)
    if lod < 2:
        for i in range(8):
            a = i / 8 * TAU
            with k.at(0, 3.7, -4.2, ry=a):
                with k.at(0, 0, 2.12):
                    window(k, dict(x=0, y=0.12, w=0.4, h=0.7, rise=0.2, bars=1, sill=False, surround=False), 1)
        k.sweep([(0, 0), (0.1, 0), (0.1, 0.14), (0, 0.16)], [(-2.7, 3.5, -7), (-2.7, 3.5, 0), (2.7, 3.5, 0), (2.7, 3.5, -7)], B)


@reg('windmill', reach=2.5)
def _(k, lod):
    """whitewashed island windmill; its sails face +z (they are part of the model, turned a little)"""
    S = Mat(PLASTER, 0xfffaf0)
    k.lathe([(2.35, 0), (2.3, 0.4), (2.05, 3.0), (1.85, 5.6), (1.95, 5.7), (1.95, 5.85)], 0, 0, 0, S, seg=26, cap=False)
    k.lathe([(2.35, 0), (2.4, 0.08), (1.3, 1.3), (0.3, 2.3), (0.001, 2.45)], 0, 5.8, 0, Mat(WICKER, 0xc9a871, uvs=2), seg=22)
    if lod < 2:
        with k.at(0, 0, 2.3, ry=0):
            door(k, dict(x=0, w=1.0, h=2.0, rise=0.5), 1)
        for a, y in ((0, 3.6), (0.9, 4.0), (-0.9, 4.0)):
            with k.at(0, y, 0, ry=a):
                with k.at(0, 0, 2.08):
                    window(k, dict(x=0, y=0, w=0.6, h=0.9, rise=0.3, bars=1), 1)
    k.tube([(0, 6.3, 1.0), (0, 6.3, 3.0)], 0.12, OAK, seg=8, caps=True)
    for i in range(8):
        with k.at(0, 6.3, 2.9, rz=i * PI / 4 + 0.2):
            k.tube([(0, 0, 0), (0, 3.4, 0)], [0.05, 0.03], OAK, seg=5)
            k.add([(0.05, 0.7, 0.0), (0.06, 3.3, 0.0), (1.05, 3.2, 0.18), (0.45, 0.8, 0.12)], [(0, 3, 2, 1), (0, 1, 2, 3)], CLOTH if i % 2 else CLOTH2, sway=[0, 0, 0.2, 0.1], uv=[(0, 0), (0, 3), (1.2, 3), (0.5, 0)])
    k.tube([(math.sin(a / 8 * TAU + 0.2 * -1) * 3.35, 6.3 + math.cos(a / 8 * TAU - 0.2) * 3.35, 2.9) for a in range(9)], 0.012, ROPE, seg=3)


@reg('hut', reach=1.4)
def _(k, lod):
    """a striped beach hut, 2.4 m wide, door toward +z"""
    A, B = Mat(PAINTWOOD, 0xffffff, 1, uvs=1.3, grain='y'), Mat(PAINTWOOD, 0xfffaf0, uvs=1.3, grain='y')
    for sx in (-1, 1):
        for sz in (-0.9, 0.9):
            k.box(0.14, 0.35, 0.14, sx * 0.95, 0, sz - 1.1, OAK, r=0.02)
    k.box(2.3, 0.1, 3.2, 0, 0.32, -0.75, OAK, r=0.02)
    n = 9 if lod < 2 else 5
    for i in range(n):
        x = -1.08 + (i + 0.5) * 2.16 / n
        h = 2.05 + (1 - abs(x) / 1.08) * 0.85
        k.box(2.16 / n, h, 0.08, x, 0.42, -0.05, A if i % 2 == 0 else B, r=0.012 if lod == 0 else 0, skip='bt')
    for s in (-1, 1):
        k.box(0.08, 2.05, 2.1, s * 1.06, 0.42, -1.1, A, r=0.01, skip='bt')
        L = math.hypot(1.35, 1.05)
        with k.at(s * 0.63, 2.93, -0.95, rz=-s * math.atan2(1.05, 1.35)):
            k.box(L + 0.05, 0.07, 2.75, 0, 0, 0, Mat(PAINTWOOD, 0xffffff, 2, uvs=1.4, grain='z'), r=0.02)
            k.box(L + 0.05, 0.2, 0.06, 0, -0.1, 1.4, WHITEW, r=0.02)
    if lod < 2:
        k.box(0.95, 1.85, 0.06, 0, 0.42, 0.02, SHUTF, r=0.02)
        for sx in (-1, 1):
            k.box(0.09, 1.95, 0.1, sx * 0.52, 0.42, 0.02, WHITEW, r=0.02)
        k.box(1.13, 0.1, 0.1, 0, 2.32, 0.02, WHITEW, r=0.02)
        k.blob(0.04, 0.33, 1.35, 0.08, BRASS, sub=2)
        with k.at(0, 2.62, 0.02):
            with k.at(rx=PI / 2):
                k.lathe([(0.2, -0.02), (0.2, 0.05), (0.15, 0.05)], 0, 0, 0, WHITEW, seg=14, cap=False)
            art(k, 7, 0.32, 0.32, 0.03, 0, True)
        k.box(1.3, 0.09, 0.4, 0, 0.18, 0.95, OAK, r=0.02)


@reg('lifeguard', reach=1.2)
def _(k, lod):
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.tube([(sx * 0.8, 0, sz * 0.8), (sx * 0.55, 2.2, sz * 0.55)], 0.055, WHITEW, seg=6)
        for y in (0.6, 1.2, 1.8):
            k.tube([(-0.62, y, 0.72 - 0.1 * y), (0.62, y, 0.72 - 0.1 * y)], 0.03, WHITEW, seg=5) if sx > 0 else None
    k.box(1.5, 0.09, 1.5, 0, 2.2, 0, OAK, r=0.02)
    k.box(1.1, 0.42, 0.5, 0, 2.28, -0.2, WHITEW, r=0.03)
    k.box(1.25, 0.08, 0.58, 0, 2.7, -0.2, Mat(PAINTWOOD, 0xe0503f, uvs=2), r=0.02)
    k.box(1.2, 0.8, 0.07, 0, 2.72, -0.48, Mat(PAINTWOOD, 0xe0503f, uvs=2), r=0.02, rx=-0.12)
    parasol(k, lod, 0, 2.2, 0, 0.92, Mat(CANVAS, 0xe0503f), 1.3)
    with k.at(0.83, 1.5, 0, ry=PI / 2):
        k.tube([(math.cos(a / 16 * TAU) * 0.28, math.sin(a / 16 * TAU) * 0.28, 0) for a in range(17)], 0.075, Mat(CANVAS, 0xf0594a), seg=8)


@reg('sunbeds', reach=1)
def _(k, lod):
    parasol(k, lod, 0, 0, 0, 0.95, CLOTH2, 1.35)
    for s in (-1, 1):
        with k.at(s * 0.95, 0, 0.1):
            for z in (-0.7, 0.7):
                for x in (-0.28, 0.28):
                    k.box(0.05, 0.28, 0.05, x, 0, z, OAK, r=0.01, skip='bt')
            k.box(0.66, 0.05, 1.9, 0, 0.27, 0.05, OAK, r=0.015)
            c = CLOTH2 if s > 0 else CLOTH
            k.box(0.6, 0.09, 1.25, 0, 0.32, 0.35, c, r=0.04)
            k.box(0.6, 0.09, 0.75, 0, 0.35, -0.25, c, r=0.04, rx=0.0) if lod == 2 else None
            with k.at(0, 0.36, -0.28, rx=0.75):
                k.box(0.6, 0.09, 0.78, 0, 0, -0.36, c, r=0.04)
            if lod < 2:
                k.box(0.4, 0.09, 0.2, 0, 0.72, -0.72, CLOTH, r=0.04, rx=0.75)
    if lod < 2:   # a bucket, a sand castle and a ball
        k.lathe([(0.34, 0), (0.28, 0.24), (0.22, 0.25), (0.2, 0.42), (0.14, 0.43), (0.001, 0.6)], 0.2, 0, 1.6, Mat(PLASTER, 0xe9cf9a), seg=12)
        for i in range(6):
            k.add(*ball_gore(-0.55, 0.24, 1.5, 0.24, i), Mat(CLAY, [0xf0594a, 0xfffaf0, 0x2f8fb8][i % 3], angle=80))


def ball_gore(x, y, z, r, i):
    V, F = [], []
    for j in range(7):
        a = j / 6 * PI
        for q in range(3):
            b = (i + q / 2) / 6 * TAU
            V.append((x + math.sin(a) * math.cos(b) * r, y + math.cos(a) * r, z + math.sin(a) * math.sin(b) * r))
    for j in range(6):
        for q in range(2):
            c = j * 3 + q
            F.append((c, c + 1, c + 4, c + 3))
    return V, F


@reg('podium', reach=1)
def _(k, lod):
    """the showroom's round stage, 5.6 m across, top at y = 0.4"""
    k.lathe([(2.85, 0), (2.85, 0.08), (2.7, 0.12), (2.68, 0.28), (2.8, 0.32), (2.8, 0.38), (2.7, 0.4)], 0, 0, 0, CREAM, seg=40, cap=False)
    k.lathe([(2.7, 0.4), (0.001, 0.4)], 0, 0, 0, Mat(FLAGS, 0xffffff, group='ground'), seg=40, cap=False)
    for i in range(20):
        a = i / 20 * TAU
        k.blob(0.075, math.cos(a) * 2.74, 0.2, math.sin(a) * 2.74, Mat(GLASS, 0xffdf9a, glow=0.8), sub=2)


# ---------- the street itself: modules 8 m long (z +4 .. -4), cut every 2 m so they follow the bend ----------
def gmat(layer, col=0xffffff, tint=0):
    return Mat(layer, col, tint, group='ground')


def strip(k, x0, x1, y0, y1, mat, L=8.0, u0=None, cut=2.0, y=None, nx=1, uvx=False):
    """a flat run of paving from x0 to x1 (heights y0 -> y1), its texture locked to the street so modules join without a seam"""
    nz = max(1, int(L / (cut * [1, 2, 4][k.lod])))
    t = GTILE[mat.layer] if mat.group == 'ground' else TILE[mat.layer]
    rep = max(1, round(L / t))
    V, U, F = [], [], []
    for j in range(nz + 1):
        for i in range(nx + 1):
            q = i / nx
            x = x0 + (x1 - x0) * q
            V.append((x, y(q) if y else y0 + (y1 - y0) * q, L / 2 - L * j / nz))
            U.append(((x - (u0 if u0 is not None else x0)) / t, -rep * j / nz) if not uvx else (rep * j / nz, (x - x0) / t))
    for j in range(nz):
        for i in range(nx):
            a = j * (nx + 1) + i
            F.append((a, a + 1, a + nx + 2, a + nx + 1))
    k.add(V, F, mat, uv=U)


def vstrip(k, x, y0, y1, face, mat, L=8.0, cut=2.0):
    """an upright run along the street; face +1 looks toward +x"""
    nz = max(1, int(L / (cut * [1, 2, 4][k.lod])))
    t = GTILE[mat.layer] if mat.group == 'ground' else TILE[mat.layer]
    rep = max(1, round(L / t))
    V, U, F = [], [], []
    for j in range(nz + 1):
        for y in (y0, y1):
            V.append((x, y, L / 2 - L * j / nz))
            U.append((rep * j / nz, -y / t))
    for j in range(nz):
        a = j * 2
        F.append((a, a + 2, a + 3, a + 1) if face > 0 else (a, a + 1, a + 3, a + 2))
    k.add(V, F, mat, uv=U)


def lanes(k, layer=SETTS, line=True):
    m = gmat(layer)
    if layer == DECK:
        strip(k, -3.75, 3.75, 0, 0, m, uvx=False, u0=0)
    else:
        strip(k, -3.75, 3.75, 0, 0, m, u0=0)
    if line:
        for x in (-1.2, 1.2):
            V, U, F = [], [], []
            nz = (4, 2, 1)[k.lod]
            for j in range(nz + 1):
                for i, q in enumerate((-0.17, 0.17)):
                    V.append((x + q, 0.006 + 0.006 * (k.lod > 1), 4 - 8 * j / nz))
                    U.append((i, 6 * j / nz))
                if j:
                    F.append((j * 2 - 2, j * 2 - 1, j * 2 + 1, j * 2))
            k.add(V, F, gmat(LINE), uv=U)


def kerb(k, side, top=0.14, width=0.3):
    x0, x1 = side * 3.75, side * (3.75 + width)
    M = Mat(TRIM, 0xefe3cd)
    vstrip(k, x0, 0, top - 0.03, -side, M)
    if side > 0:
        strip(k, x0, x0 + 0.03, top - 0.03, top, M)
        strip(k, x0 + 0.03, x1, top, top, M)
    else:
        strip(k, x0 - 0.03, x0, top, top - 0.03, M)
        strip(k, x1, x0 - 0.03, top, top, M)


W_ = dict(reach=0.8)


@reg('st_quay', **W_)
def _(k, lod):
    lanes(k)
    kerb(k, 1)
    kerb(k, -1)
    strip(k, 4.05, 7.6, 0.14, 0.14, gmat(FLAGS), u0=4.05)
    strip(k, 7.6, 46, 0.12, 0.12, gmat(FLAGS, 0xeadfcc), u0=4.05, nx=2)
    strip(k, -5.75, -4.05, 0.14, 0.14, gmat(FLAGS), u0=-5.75)
    CO = Mat(TRIM, 0xf3e8d2)
    strip(k, -6.42, -5.75, 0.2, 0.2, CO)
    vstrip(k, -5.75, 0.14, 0.2, 1, CO)
    vstrip(k, -6.42, -0.05, 0.2, -1, CO)
    strip(k, -6.42, -6.3, -0.05, -0.05, CO) if lod == 0 else None
    vstrip(k, -6.3, -3.2, -0.05, -1, Mat(STONE, 0xd9cdb6))
    vstrip(k, -6.32, -1.75, -1.02, -1, Mat(STONE, 0x7f8f74))   # weed at the waterline


@reg('st_town', **W_)
def _(k, lod):
    lanes(k)
    for s in (-1, 1):
        kerb(k, s)
    strip(k, 4.05, 7.8, 0.14, 0.14, gmat(FLAGS), u0=4.05)
    strip(k, 7.8, 46, 0.12, 0.12, gmat(FLAGS, 0xeadfcc), u0=4.05, nx=2)
    strip(k, -11.8, -4.05, 0.14, 0.14, gmat(FLAGS), u0=-4.05 - 6.4)
    strip(k, -46, -11.8, 0.12, 0.12, gmat(FLAGS, 0xeadfcc), u0=-4.05 - 6.4, nx=2)


@reg('st_old', **W_)
def _(k, lod):
    lanes(k, OLDFLAGS)
    for s in (-1, 1):
        kerb(k, s)
    strip(k, 4.05, 7.8, 0.14, 0.14, gmat(SETTS, 0xf0e6d6), u0=4.05)
    strip(k, 7.8, 46, 0.12, 0.12, gmat(OLDFLAGS), u0=4.05, nx=2)
    strip(k, -8.4, -4.05, 0.14, 0.14, gmat(SETTS, 0xf0e6d6), u0=-4.05 - 4.8)
    strip(k, -46, -8.4, 0.12, 0.12, gmat(OLDFLAGS), u0=-4.05 - 4.8, nx=2)


def dune(x, z, a):
    return a * (0.5 + 0.5 * math.sin(x * 0.55 + math.sin(z * TAU / 8) * 0.8))


@reg('st_beach', reach=0.8)
def _(k, lod):
    lanes(k, DECK)
    CO = OAK.but(grain='z')
    for s in (-1, 1):
        k.box(0.32, 0.2, 8.0, s * 3.92, -0.06, 0, CO, r=0.03, skip='bfk')
    n = [8, 4, 2][lod]
    k.grid(lambda u, v: (-4.05 - 34 * u, -0.05 - 2.35 * u ** 0.85 + (dune(u * 9, (v - 0.5) * 8, 0.12) if 0.02 < u < 0.4 else 0), 8 * v - 4), 12 * (1 + k.lod), n * (1 + k.lod), gmat(SAND), uv=lambda u, v: (-34 * u / 3.0, v * 3))
    k.grid(lambda u, v: (30 - 25.95 * u, (dune((1 - u) * 30, (v - 0.5) * 8, 0.9 * min(1, max(0, (0.86 - u) * 3))) - 0.05), 8 * v - 4), 14 * (1 + k.lod), n * (1 + k.lod), gmat(SAND), uv=lambda u, v: (-26 * u / 3.0, v * 3))
    strip(k, 30, 60, 0.3, 1.2, gmat(GRASS), nx=2)


@reg('st_point', reach=0.8)
def _(k, lod):
    lanes(k, OLDFLAGS)
    for s in (-1, 1):
        kerb(k, s)
    n = [6, 3, 2][lod]
    bank = lambda x: 0.14 + 13 * (1 - math.cos(min(1, max(0, (x - 5.4) / 34)) * PI)) / 2
    k.grid(lambda u, v: (4.05 + 44 * u, bank(4.05 + 44 * u) + (0.5 * math.sin(u * 21) * math.sin(v * TAU) + 0.35 * math.sin(u * 33 + 1) if u > 0.08 else 0), 4 - 8 * v), 14 * (1 + k.lod), n * (1 + k.lod), gmat(GRASS), uv=lambda u, v: (44 * u / 2.4, -v * 3))
    strip(k, -5.9, -4.05, 0.14, 0.14, gmat(OLDFLAGS), u0=-5.9)
    # a low dry-stone parapet along the cliff
    k.box(0.5, 0.62, 8.0, -6.1, 0.1, 0, Mat(STONE, 0xf0e5d0), r=0.05, skip='bfk')
    k.box(0.62, 0.12, 8.0, -6.1, 0.7, 0, Mat(TRIM, 0xf3e8d2), r=0.04, skip='fk')


@reg('st_bridge', reach=1)
def _(k, lod):
    """the deck of the canal bridge, 16 m long (z +8 .. -8), balustrades either side, arches beneath"""
    S = Mat(STONE, 0xf3e7d0)
    with k.at(0, 0, 4):
        lanes(k, OLDFLAGS)
    with k.at(0, 0, -4):
        lanes(k, OLDFLAGS)
    for zc in (4, -4):
        with k.at(0, 0, zc):
            for s in (-1, 1):
                kerb(k, s)
                strip(k, min(s * 4.05, s * 5.8), max(s * 4.05, s * 5.8), 0.14, 0.14, gmat(FLAGS), u0=4.05)
    n = 14 if lod == 0 else 7
    for s in (-1, 1):
        x = s * 6.0
        k.box(0.5, 0.22, 16, x, 0.1, 0, CREAM, r=0.04, skip='bfk')
        k.box(0.46, 0.16, 16, x, 0.98, 0, CREAM, r=0.045, skip='fk')
        for z in (-7.7, -2.6, 2.6, 7.7):
            k.box(0.62, 1.2, 0.62, x, 0.1, z, CREAM, r=0.04, skip='b')
            k.lathe([(0.2, 0), (0.12, 0.08), (0.26, 0.26), (0.24, 0.42), (0.08, 0.56), (0.001, 0.62)], x, 1.3, z, CREAM, seg=12)
        for a, b in ((-7.4, -2.9), (-2.3, 2.3), (2.9, 7.4)):
            m = int((b - a) / (0.42 if lod == 0 else 0.6 if lod == 1 else 1.1))
            for i in range(m):
                z = a + (i + 0.5) * (b - a) / m
                k.lathe([(0.1, 0), (0.06, 0.09), (0.13, 0.27), (0.055, 0.52), (0.1, 0.66)] if lod == 0 else [(0.08, 0), (0.12, 0.27), (0.07, 0.66)], x, 0.32, z, CREAM, seg=7, cap=False)
        with k.at(s * 6.05, 0, 0, ry=s * PI / 2):   # the side wall with two arches over the canal
            holes = [outline(c, -3.0, 6.2, 2.75, 2.3, n) for c in (-3.7, 3.7)]
            k.shape([[(-8, -3.2), (8, -3.2), (8, 0.12), (-8, 0.12)]] + holes, 0.6, S, bevel=0.03, z=0.2, cut=1.4)
            if lod < 2:
                for c in (-3.7, 3.7):
                    pass
            k.box(16.0, 0.14, 0.2, 0, -0.02, 0.2, CREAM, r=0.04, skip='k')


@reg('canal_wall', ground=False, reach=1)
def _(k, lod):
    """the quayside of the canal, 16 m along x, its face toward +z"""
    k.box(16, 3.1, 0.6, 0, -3.2, -0.3, Mat(STONE, 0xe4d8c0), r=0, skip='bklr', cut=2)
    k.box(16, 0.3, 0.75, 0, -0.1, -0.33, Mat(TRIM, 0xf3e8d2), r=0.05, skip='klr')
    k.box(16, 0.8, 0.02, 0, -1.8, 0.0, Mat(STONE, 0x7f8f74), r=0, skip='kblr')


def ridge(k, L, x0, x1, H, seed, col, n):
    pass


@reg('hill', ground=False, reach=6, lods=1)
def _(k, lod):
    """the hillside behind the town: 48 m along z (z 0 .. -48), rising from x = 0 to x = 78 in terraces; the scene plants houses and trees on it"""
    n, m = 18, 12
    per = lambda z: (math.sin(z / 48 * TAU), math.cos(z / 48 * TAU))
    V, U, F, C = [], [], [], []
    for j in range(m + 1):
        for i in range(n + 1):
            u, z = i / n, -48 * j / m
            a, b = per(z)
            x = 80 * u
            h = hill_y(x) + (2.2 * mnoise.noise(Vector((x * 0.06, a * 0.8, b * 0.8))) + 0.7 * mnoise.noise(Vector((x * 0.2, a * 2, b * 2)))) * min(1, x / 12)
            V.append((x, h, z))
            U.append((x / 2.4 / 2, -j / m * 10))
            C.append(0.85 + 0.25 * mnoise.noise(Vector((x * 0.11, a * 1.5, b * 1.5))))
    for j in range(m):
        for i in range(n):
            q = j * (n + 1) + i
            F.append((q, q + 1, q + n + 2, q + n + 1))
    k.add(V, F, gmat(GRASS, 0xcfc8a0), uv=U, col=np.array(C))


def hill_y(x):
    """height of the hillside at x: flat-ish terraces joined by slopes (the runtime uses the same numbers)"""
    s = x / 13.0
    f = s - math.floor(s)
    return 5.4 * (math.floor(s) + (0 if f < 0.55 else (1 - math.cos((f - 0.55) / 0.45 * PI)) / 2)) * (1 + x / 220)


@reg('isle', ground=False, reach=6, lods=1)
def _(k, lod):
    """a headland across the bay with a white village and a tower: 90 m long, 26 m tall, seen from afar"""
    n, m = 26, 10
    V, F, C = [], [], []
    f = lambda u, v: (26 * math.sin(PI * u) ** 0.8 * math.sin(PI * min(1, v * 1.02)) ** 0.7 * (0.7 + 0.5 * mnoise.noise(Vector((u * 4, v * 2, 2.2))) + 0.25 * mnoise.noise(Vector((u * 11, v * 6, 1.2)))))
    for j in range(m + 1):
        for i in range(n + 1):
            u, v = i / n, j / m
            h = f(u, v)
            V.append(((v - 0.5) * 46, h - 2.2, 45 - 90 * u))
    for j in range(m):
        for i in range(n):
            q = j * (n + 1) + i
            F.append((q, q + 1, q + n + 2, q + n + 1))
    k.add(V, F, Mat(HEDGE, 0x9fae6e, uvs=6, angle=60))
    k.add([(p[0] * 1.03, min(p[1], 2.4 + 1.5 * mnoise.noise(Vector(p) * 0.2)), p[2] * 1.02) for p in V], F, Mat(ROCK, 0xf0e2cc, uvs=3, angle=50))
    r = np.random.default_rng(4)
    for i in range(34):
        u, v = r.uniform(0.2, 0.8), r.uniform(0.55, 0.86)
        h = f(u, v) - 1.5
        w, d, t = r.uniform(3, 5), r.uniform(3, 4.5), r.uniform(3, 5.5)
        with k.at((v - 0.5) * 46, h, 45 - 90 * u, ry=PI / 2 + r.uniform(-0.2, 0.2)):
            k.box(w, t, d, 0, 0, 0, Mat(PLASTER, [0xfff6e6, 0xf6dcae, 0xf0c0a8, 0xfffaf0][i % 4]), r=0, skip='b')
            hip(k, 2, w, d, t, 1.1, ov=0.25)
            for x in (-0.25, 0.25):
                k.box(0.55, 0.8, 0.05, x * w, t * 0.55, d / 2, Mat(GLASS, 0x4f7f8f), r=0, skip='kbt')
    with k.at(-2, f(0.45, 0.45) - 2.6, 45 - 90 * 0.45):
        k.lathe([(2.0, 0), (1.7, 7), (2.0, 7.4), (2.0, 8.2)], 0, 0, 0, Mat(STONE, 0xf3e7d0), seg=14)


GULL = Mat(PLASTER, 0xfbfbf8)


@reg('gull_body', ground=False, reach=0.4, lods=1)
def _(k, lod):
    """a gull gliding toward +z, 1.5 m wingspan; the wings' sway weight grows toward the tips (the game flaps them)"""
    k.blob(0.13, 0, 0, 0, GULL, sc=(0.8, 0.75, 2.1), sub=3)
    k.blob(0.085, 0, 0.07, 0.28, GULL, sub=3)
    k.lathe([(0.022, 0), (0.001, 0.09)], 0, 0, 0, Mat(CLAY, 0xf0a030), seg=6) if False else None
    with k.at(0, 0.06, 0.35, rx=PI / 2):
        k.lathe([(0.024, 0), (0.016, 0.06), (0.001, 0.1)], 0, 0, 0, Mat(CLAY, 0xf0a030), seg=6)
    for s in (-1, 1):
        k.blob(0.014, s * 0.06, 0.1, 0.33, IRON, sub=1)
        W = lambda u, v, s=s: (s * (0.07 + 0.7 * u), 0.05 + 0.13 * math.sin(u * 2.2), (0.13 - 0.3 * v * (1 - u * 0.55)) - 0.16 * u * u + 0.05 * math.sin(u * PI))
        k.grid(W, 6, 2, GULL if True else None, both=True, sway=lambda u, v: u, col=lambda u, v: np.array([1, 1, 1]) * (0.14 if u > 0.8 else 0.72 if v < 0.4 else 0.95))
    k.grid(lambda u, v: ((u - 0.5) * (0.1 + 0.16 * v), 0.01, -0.2 - 0.2 * v), 2, 1, GULL, both=True)


if __name__ == '__main__':
    av = sys.argv[sys.argv.index('--') + 1:]
    BAY = ('boat_', 'gull', 'isle', 'lighthouse', 'rocks_sea', 'cliff')   # what the water mirrors goes in a pack of its own
    P.update({q: NAT[q] for q in ('rocks_sea', 'cliff')})
    bay = os.path.basename(av[0]).startswith('bay')
    build({q: v for q, v in P.items() if q.startswith(BAY) == bay}, av[0], av[1].split(',') if len(av) > 1 else None)
