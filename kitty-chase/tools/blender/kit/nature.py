"""Kitty Chase: trees, palms, flowers, rocks.   blender -b --python nature.py -- <out.glb> [names]"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from town import LEAF, POT, STN, CREAM, OAK

BARK = Mat(PALMBARK, 0xb3aa9c)
WOODY = Mat(PALMBARK, 0x8e8a80, uvs=1.7)
FROND = Mat(0, 0xffffff, group='leaf')
N = {}


def reg(name, **o):
    def d(fn):
        N[name] = (fn, dict(dict(seed=len(N) + 41, ground=True), **o))
        return fn
    return d


def frond(k, base, az, L, el, droop, w, segs, shade=1.0, sw=0.55):
    """one palm leaf: a curved spine with a leaflet sheet hanging down either side in a V; the sheet's texture is row 3 of the atlas"""
    P, T = [], []
    p, e = Vector(base), el
    d = Vector((math.cos(az), 0, math.sin(az)))
    for i in range(segs + 1):
        P.append(p.copy())
        t = d * math.cos(e) + Vector((0, 1, 0)) * math.sin(e)
        T.append(t)
        p = p + t * (L / segs)
        e -= droop / segs * (0.6 + 0.8 * i / segs)
    side = Vector((-d.z, 0, d.x))
    for s in (-1, 1):
        V, U, NN, W, C, F = [], [], [], [], [], []
        for i in range(segs + 1):
            u = i / segs
            up = side.cross(T[i])
            up = up if up.y > 0 else -up
            q = w * (0.55 + 0.45 * math.sin(PI * min(1, 0.15 + u))) * (1 - 0.25 * u)
            out = (side * s * 0.86 - up * (0.45 + 0.25 * u)).normalized()
            for j, h in enumerate((0, 1)):
                V.append(P[i] + out * q * h)
                U.append((0.004 + u * 0.985, 0.5 + 0.004 + h * 0.242))
                NN.append((up * 0.9 + side * s * 0.35 + Vector((0, 0.35, 0))).normalized())
                W.append(sw * u * u + 0.12 * h * u)
                C.append(shade * (0.82 + 0.25 * u))
            if i:
                a = (i - 1) * 2
                F.append((a, a + 1, a + 3, a + 2))
        k.add(V, F, FROND, uv=U, nor=NN, sway=W, col=np.array(C))


def palm(k, lod, h, lean, n, L, seed):
    r = np.random.default_rng(seed)
    top = Vector((lean, h, lean * 0.3))
    seg = [12, 6, 3][lod]
    path = [(top.x * (t ** 1.7), h * t, top.z * (t ** 1.7)) for t in np.linspace(0, 1, seg + 1)]
    rad = [0.235 * (1 - 0.42 * t) + 0.10 * math.exp(-t * 14) + (0.012 * (i % 2)) for i, t in enumerate(np.linspace(0, 1, seg + 1))]
    k.tube(path, rad, BARK, seg=10, sway=lambda v: 0.0)
    if lod < 2:
        k.lathe([(0.13, -0.25), (0.24, -0.05), (0.27, 0.14), (0.16, 0.4), (0.02, 0.55)], top.x, h, top.z, Mat(PALMBARK, 0xa98a5e), seg=9)
        for i in range(6 if lod == 0 else 3):   # fruit on hanging stalks
            a = i * 2.4 + seed
            q = Vector((top.x + math.cos(a) * 0.4, h - 0.32, top.z + math.sin(a) * 0.4))
            k.blob(0.15, q.x, q.y, q.z, Mat(CLAY, 0xe39a3a), sc=(0.9, 1.5, 0.9), sub=2, rough=0.35, freq=3, seed=i)
    n = [n, int(n * 0.68), int(n * 0.42)][lod]
    for i in range(n):
        ring = i / n
        az = i * 2.39996 + r.uniform(-0.15, 0.15)
        el = 1.25 - 1.55 * ring + r.uniform(-0.1, 0.1)
        frond(k, (top.x + math.cos(az) * 0.1, h + 0.28 - 0.3 * ring, top.z + math.sin(az) * 0.1), az, L * r.uniform(0.88, 1.08) * (0.85 + 0.2 * math.sin(ring * PI)), el, 1.35 + 0.5 * ring, L * (0.24 if lod < 2 else 0.3), [6, 4, 2][lod], 1.05 - 0.35 * ring)


N['palm_a'] = (lambda k, lod: palm(k, lod, 6.4, 0.7, 22, 2.9, 1), dict(seed=1, reach=2.5))
N['palm_b'] = (lambda k, lod: palm(k, lod, 5.0, -0.5, 20, 2.6, 2), dict(seed=2, reach=2.5))
N['palm_c'] = (lambda k, lod: palm(k, lod, 8.2, 1.3, 24, 3.1, 3), dict(seed=3, reach=2.5))


def crown(k, lod, c, rad, cell, n, size, core=0x3f6b33, sc=(1, 0.8, 1), corek=0.74, wob=0.35, sway=0.25):
    """a leafy volume: a dark leafy core, so no daylight shows through it, under a shell of leaf sprays"""
    k.blob(rad * corek, c[0], c[1], c[2], Mat(HEDGE, core, sway=0.18), sc=sc, sub=3, rough=0.3, freq=1.6, seed=c[0] * 3 + 1)
    n, size = [n, int(n * 0.42), int(n * 0.16)][lod], size * [1, 1.45, 2.2][lod]
    it = []
    for i in range(n):
        y = 1 - 2 * (i + 0.5) / n
        a = i * 2.39996
        q = math.sqrt(1 - y * y)
        rr = rad * k.r(0.78, 1.0)
        it.append((c[0] + math.cos(a) * q * rr * sc[0], c[1] + y * rr * sc[1], c[2] + math.sin(a) * q * rr * sc[2], size * k.r(0.8, 1.15)))
    k.cards(it, LEAF, (c[0], c[1] - rad * 0.25, c[2]), cell, wob=wob)


def trunk(k, lod, pts, r0, r1, mat=WOODY):
    n = len(pts)
    k.tube(pts, [r0 + (r1 - r0) * (i / (n - 1)) ** 0.7 + (0.35 * r0 if i == 0 else 0) for i in range(n)], mat, seg=8)


@reg('olive', reach=2)
def _(k, lod):
    trunk(k, lod, [(0, 0, 0), (0.12, 0.6, 0.05), (-0.05, 1.2, 0), (0.1, 1.9, 0.05)], 0.2, 0.09)
    if lod < 2:
        trunk(k, lod, [(-0.02, 1.1, 0), (-0.35, 1.6, 0.1), (-0.6, 2.2, 0.1)], 0.1, 0.04)
        trunk(k, lod, [(0.05, 1.4, 0), (0.45, 1.9, -0.1), (0.7, 2.4, -0.1)], 0.08, 0.04)
    for c, r in (((-0.62, 2.45, 0.1), 0.78), ((0.68, 2.6, -0.1), 0.82), ((0.05, 3.05, 0.1), 0.86)):
        crown(k, lod, c, r, 1, 34, 0.75, core=0x66754c)


@reg('citrus', reach=2)
def _(k, lod):
    trunk(k, lod, [(0, 0, 0), (0.03, 0.7, 0), (0, 1.5, 0.03)], 0.11, 0.08)
    crown(k, lod, (0, 2.2, 0), 1.08, 0, 72, 0.74, core=0x3d6a30, sc=(1, 0.95, 1))
    n = [16, 9, 0][lod]
    for i in range(n):
        y, a = 1 - 1.7 * (i + 0.5) / n, i * 2.39996
        q = math.sqrt(max(0, 1 - y * y))
        k.blob(0.105, math.cos(a) * q * 1.06, 2.2 + y * 1.0, math.sin(a) * q * 1.06, Mat(CLAY, 0xf6922a, angle=80), sub=2 if lod == 0 else 1)


@reg('pine', reach=3)
def _(k, lod):
    trunk(k, lod, [(0, 0, 0), (0.25, 2.2, 0), (0.1, 4.4, 0.1), (0.35, 6.4, 0)], 0.3, 0.16)
    if lod < 2:
        trunk(k, lod, [(0.2, 5.0, 0), (-0.8, 6.2, 0.3), (-1.7, 6.9, 0.4)], 0.14, 0.06)
        trunk(k, lod, [(0.25, 5.3, 0), (1.2, 6.4, -0.3), (2.0, 6.9, -0.4)], 0.13, 0.06)
    for c, r in (((-1.5, 7.3, 0.4), 1.7), ((1.9, 7.35, -0.4), 1.75), ((0.2, 7.9, 0.1), 2.2), ((0.3, 7.3, 1.5), 1.4), ((0.2, 7.3, -1.6), 1.4)):
        crown(k, lod, c, r, [0, 15, 0], 60, 1.05, core=0x3a5f34, sc=(1, 0.42, 1), corek=0.85, wob=0.3)


def cypress(k, lod, h, r):
    prof = lambda t: r * (math.sin(PI * min(1, 0.12 + 0.88 * t) ** 0.85) ** 0.8 * (1 - 0.35 * t) + 0.03)
    trunk(k, lod, [(0, 0, 0), (0, 0.8, 0)], 0.13, 0.12)
    k.lathe([(prof(t) * 0.8, 0.35 + t * (h - 0.6)) for t in np.linspace(0, 1, 9)], 0, 0, 0, Mat(HEDGE, 0x355a35, sway=0.12), seg=10)
    n = [64, 26, 10][lod]
    V, F, U, NN, W, C = [], [], [], [], [], []
    for i in range(n):
        t, a = (i + 0.5) / n, i * 2.39996
        y, q, s = 0.3 + t * (h - 1.0), prof(t), [0.95, 1.4, 2.1][lod] * (1.15 - 0.45 * t)
        o = Vector((math.cos(a), 0, math.sin(a)))
        side = Vector((-o.z, 0, o.x))
        c = o * (q * 0.88) + Vector((0, y, 0))
        up = (Vector((0, 1, 0)) - o * 0.12).normalized()
        b = len(V)
        for su, sv in ((-1, 0), (1, 0), (1, 1), (-1, 1)):
            V.append(c + side * su * s * 0.42 + up * sv * s * 1.15)
            U.append((0.75 + 0.00875 + (su + 1) / 8 * 0.93, 0.75 + 0.00875 + (1 - sv) * 0.2325))
            NN.append((o + Vector((0, 0.25, 0)) + side * su * 0.5).normalized())
            W.append(0.12 + 0.3 * t)
            C.append(k.r(0.9, 1.1))
        F.append((b, b + 3, b + 2, b + 1))
    k.add(V, F, LEAF, uv=U, nor=NN, sway=W, col=np.array(C))


N['cypress'] = (lambda k, lod: cypress(k, lod, 6.6, 0.85), dict(seed=7))
N['cypress_s'] = (lambda k, lod: cypress(k, lod, 4.2, 0.62), dict(seed=8))


def tuft(k, lod, x, z, s, cell, n=3, y=0):
    """upright crossed cards standing on the ground"""
    u0, v0 = (cell % 4) / 4 + 0.00875, (cell // 4) / 4 + 0.00875
    for i in range(n if lod == 0 else 2):
        a = k.r(0, PI)
        d = Vector((math.cos(a), 0, math.sin(a)))
        V = [Vector((x, y - 0.03, z)) + d * su * s * 0.5 + Vector((0, sv * s, 0)) for su, sv in ((-1, 0), (1, 0), (1, 1), (-1, 1))]
        k.add(V, [(0, 1, 2, 3)], LEAF, uv=[(u0, v0 + 0.2325), (u0 + 0.2325, v0 + 0.2325), (u0 + 0.2325, v0), (u0, v0)], nor=[(0, 1, 0.2)] * 4, sway=[0, 0, 0.5, 0.5], col=np.array([0.7, 0.7, 1.05, 1.05]))


@reg('grass', lods=2, reach=0.6)
def _(k, lod):
    for i in range(9 if lod == 0 else 4):
        tuft(k, lod, k.r(-0.9, 0.9), k.r(-0.9, 0.9), k.r(0.45, 0.8), k.pick([6, 6, 6, 5]), 2)


@reg('meadow', lods=2, reach=0.6)
def _(k, lod):
    for i in range(12 if lod == 0 else 5):
        tuft(k, lod, k.r(-1.2, 1.2), k.r(-1.2, 1.2), k.r(0.45, 0.85), k.pick([6, 5, 4, 14, 4]), 2)


@reg('bush_b', reach=1)
def _(k, lod):
    for c, r in (((-0.45, 0.5, 0), 0.62), ((0.42, 0.55, 0.1), 0.66), ((0, 0.9, -0.1), 0.6)):
        crown(k, lod, c, r, [2, 2, 13], 24, 0.66, core=0x4a7038)


@reg('bush_g', reach=1)
def _(k, lod):
    for c, r in (((-0.4, 0.42, 0), 0.55), ((0.42, 0.48, 0.05), 0.6)):
        crown(k, lod, c, r, [13, 0], 26, 0.55, core=0x3f6b33)


@reg('agave', lods=2, reach=0.8)
def _(k, lod):
    n = 18 if lod == 0 else 9
    for i in range(n):
        a, el = i * 2.39996, 1.35 - 1.15 * i / n
        d = Vector((math.cos(a) * math.cos(el), math.sin(el), math.sin(a) * math.cos(el)))
        sd = Vector((-math.sin(a), 0, math.cos(a)))
        L = k.r(0.62, 0.8)
        up = sd.cross(d) * -1
        up = up if up.y > 0 else -up
        V, U = [], []
        for j, t in enumerate((0, 0.35, 0.7, 1)):
            w = 0.095 * math.sin(PI * (0.25 + 0.75 * t)) + 0.004
            p = Vector((0, 0.05, 0)) + d * L * t - Vector((0, 0.16 * t * t, 0))
            V += [p - sd * w + up * w * 0.5, p - up * 0.02, p + sd * w + up * w * 0.5]
        F = [(j * 3 + q, j * 3 + q + 1, j * 3 + q + 4, j * 3 + q + 3) for j in range(3) for q in (0, 1)]
        C = [0.7 + 0.12 * (v // 3) for v in range(12)]
        k.add(V, F, Mat(CLAY, 0x7fae92), col=np.array(C))
        k.add(V, [f[::-1] for f in F], Mat(CLAY, 0x6d9a80), col=np.array(C))


def rock(k, lod, r, sc, seed, y=0.0, x=0, z=0, col=0xe9dfcf):
    b = bmesh.new()
    bmesh.ops.create_icosphere(b, subdivisions=[4, 3, 2][lod], radius=1)
    for v in b.verts:
        d = v.co.normalized()
        s = Vector((seed * 5.1, seed * 2.7, 0.3))
        h = 1 + 0.34 * mnoise.noise(d * 1.3 + s) + 0.16 * mnoise.noise(d * 3.1 + s) + 0.05 * mnoise.noise(d * 7.0 + s)
        p = Vector((d.x * sc[0], d.y * sc[1], d.z * sc[2])) * r * h
        for i in range(7):   # chiselled faces
            n = Vector((math.sin(seed + i * 1.9), 0.55 * math.sin(i * 2.3 + seed * 3), math.cos(seed + i * 1.9))).normalized()
            q = p.dot(n) - r * (0.62 + 0.13 * math.sin(i * 4.1 + seed))
            if q > 0:
                p -= n * q * 0.82
        v.co = p + Vector((x, y, z))
    bmesh.ops.delete(b, geom=[f for f in b.faces if all(v.co.y < -2.6 for v in f.verts)], context='FACES')
    k.bm(b, Mat(ROCK, col, angle=32))


N['rock_a'] = (lambda k, lod: rock(k, lod, 1.25, (1.2, 0.85, 1), 1, 0.35), dict(seed=1))
N['rock_b'] = (lambda k, lod: rock(k, lod, 0.8, (1, 0.8, 1.25), 4, 0.2), dict(seed=2))


@reg('rocks_sea', ground=False, reach=2.5)
def _(k, lod):
    for r, x, y, z, s in ((2.1, 0, 0.1, 0, 2), (1.35, 2.3, -0.2, 1.2, 5), (1.0, -2.0, -0.2, 1.1, 7), (0.75, 1.3, -0.1, 2.4, 9)):
        rock(k, lod if r > 1.2 else min(2, lod + 1), r, (1.1, 0.95, 1), s, y, x, z, 0xd9cdbb)


@reg('cliff', ground=False, reach=4)
def _(k, lod):
    """a 12 m run of sea cliff, its face toward -x, its grassy top level with y = 0"""
    n, m = [24, 12, 6][lod], [10, 5, 3][lod]
    V, F = [], []
    for j in range(m + 1):
        for i in range(n + 1):
            z, t = 6 - 12 * i / n, j / m
            zz = z % 12
            q = mnoise.noise(Vector((math.sin(zz / 12 * TAU) * 1.6, math.cos(zz / 12 * TAU) * 1.6, t * 2.2)))
            q2 = mnoise.noise(Vector((math.sin(zz / 12 * TAU) * 5, math.cos(zz / 12 * TAU) * 5, t * 6)))
            x = -1.6 * t ** 1.4 + q * 1.3 * min(1, t * 3) + q2 * 0.4 * min(1, t * 3)
            V.append((x, 0.02 - t * 3.6, z))
    for j in range(m):
        for i in range(n):
            a = j * (n + 1) + i
            F.append((a, a + 1, a + n + 2, a + n + 1))
    k.add(V, F, Mat(ROCK, 0xe9ddc9, angle=36))


def potted(k, lod, r, h, fn, col=0xc8734a, sq=False):
    if sq:
        k.box(r * 2, h, r * 2, 0, 0, 0, Mat(TRIM, 0xf3e8d4), r=0.04, taper=1.06)
        k.box(r * 2.24, 0.1, r * 2.24, 0, h - 0.08, 0, Mat(TRIM, 0xfbf1df), r=0.03)
    else:
        k.lathe([(r * 0.62, 0), (r * 0.68, 0.04), (r * 0.92, h * 0.62), (r * 0.98, h * 0.8), (r * 0.94, h * 0.84), (r * 1.1, h * 0.86), (r * 1.12, h), (r * 0.98, h), (r * 0.96, h * 0.92)], 0, 0, 0, Mat(CLAY, col), seg=18, cap=False)
    k.lathe([(0.001, 0.001), (r * 0.97, 0)], 0, h * 0.9, 0, Mat(SOIL, 0xffffff), seg=10, cap=False)
    with k.at(0, h * 0.86, 0):
        fn()


@reg('pot_g', reach=0.8)
def _(k, lod):
    potted(k, lod, 0.3, 0.48, lambda: k.cards([(k.r(-0.2, 0.2), k.r(0.05, 0.42), k.r(-0.2, 0.2), 0.46 * [1, 1.4, 1.9][lod]) for _ in range([16, 7, 3][lod])], LEAF, (0, -0.1, 0), 3))


@reg('pot_l', reach=0.8)
def _(k, lod):
    def f():
        for i in range([7, 4, 2][lod]):
            tuft(k, lod, k.r(-0.13, 0.13), k.r(-0.13, 0.13), k.r(0.62, 0.8), 4, 2)
    potted(k, lod, 0.27, 0.44, f, col=0xe5d3b0)


@reg('pot_ag', lods=2, reach=0.8)
def _(k, lod):
    potted(k, lod, 0.32, 0.5, lambda: N['agave'][0](k, lod), col=0x3f8f92)


@reg('box_olive', reach=2)
def _(k, lod):
    potted(k, lod, 0.46, 0.62, lambda: N['olive'][0](k, lod), sq=True)


@reg('box_citrus', reach=2)
def _(k, lod):
    potted(k, lod, 0.42, 0.58, lambda: N['citrus'][0](k, lod), sq=True)


@reg('box_topiary', reach=1.2)
def _(k, lod):
    def f():
        trunk(k, lod, [(0, 0, 0), (0, 0.9, 0)], 0.05, 0.045)
        crown(k, lod, (0, 1.2, 0), 0.5, [13, 0], 46, 0.36, sc=(1, 1, 1), corek=0.88)
    potted(k, lod, 0.34, 0.5, f, sq=True)


@reg('bed', reach=1)
def _(k, lod):
    """a raised flower bed, 3 m along z"""
    k.box(0.95, 0.46, 3.0, 0, 0, 0, Mat(TRIM, 0xf3e8d4), r=0.05)
    k.box(1.08, 0.1, 3.12, 0, 0.42, 0, Mat(TRIM, 0xfbf1df), r=0.035)
    k.box(0.8, 0.03, 2.85, 0, 0.52, 0, Mat(SOIL, 0xffffff), r=0)
    for i in range([20, 9, 4][lod]):
        tuft(k, lod, k.r(-0.28, 0.28), k.r(-1.3, 1.3), k.r(0.42, 0.7) * [1, 1.3, 1.8][lod], k.pick([4, 5, 14, 3, 14, 7]), 2, 0.52)


if __name__ == '__main__':
    av = sys.argv[sys.argv.index('--') + 1:]
    build(N, av[0], av[1].split(',') if len(av) > 1 else None)
