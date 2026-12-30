"""Kitty Chase: the foliage atlas (leaves.png, 2048 x 2048, 4 x 4 cells, alpha = cut-out), painted leaf by leaf with depth.
  <blender's python> make_leaves.py <out dir>
cells: 0 1 tree sprays (citrus / olive), 2 bougainvillea, 3 geranium, 4 lavender, 5 daisies, 6 grass tuft, 7 fern;
8-11 (row 2, two cells high is not needed) the palm frond, stem along the top edge; 12 agave blade, 13 ivy, 14 mixed flowers, 15 cypress spray"""
import sys, os, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1]
C = 1024                      # painted at twice the size
rng = np.random.default_rng(7)


class Cell:
    def __init__(s, w=C, h=C):
        s.w, s.h = w, h
        s.c = np.zeros((h, w, 3), np.float32)
        s.a = np.zeros((h, w), np.float32)

    def leaf(s, x, y, an, L, wid, col, tip=0.8, bend=0.0, shade=0.35, vein=0.12, base=0.0):
        """a leaf from its foot (x, y), pointing along an; tip: how pointed; later leaves lie on top and shade what is below"""
        R = int(L * 1.15) + 3
        ix, iy = int(x), int(y)
        X0, X1, Y0, Y1 = max(0, ix - R), min(s.w, ix + R), max(0, iy - R), min(s.h, iy + R)
        if X1 <= X0 or Y1 <= Y0:
            return
        gx, gy = np.meshgrid(np.arange(X0, X1) - x, np.arange(Y0, Y1) - y)
        u = (gx * math.cos(an) + gy * math.sin(an)) / L
        w = (-gx * math.sin(an) + gy * math.cos(an)) / (L * wid)
        w = w - bend * u * u / wid
        ub = np.clip(u, 0, 1)
        prof = np.sin(np.pi * ub ** tip) ** 0.75 + base * (1 - ub)
        ins = (u > 0) & (u < 1) & (np.abs(w) < prof)
        sh = (u > -0.08) & (u < 1.08) & (np.abs(w - 0.35) < prof + 0.35)
        c, a = s.c[Y0:Y1, X0:X1], s.a[Y0:Y1, X0:X1]
        c[sh & ~ins] *= 1 - shade * 0.45                        # the soft shadow it throws on its neighbours
        k = (0.78 + 0.3 * ub + 0.22 * (w < 0) - vein * (np.abs(w) < 0.09))[..., None]
        c[ins] = (np.asarray(col)[None, None] * k)[ins]
        a[ins] = 1

    def dot(s, x, y, r, col):
        X0, X1, Y0, Y1 = max(0, int(x - r - 1)), min(s.w, int(x + r + 2)), max(0, int(y - r - 1)), min(s.h, int(y + r + 2))
        gx, gy = np.meshgrid(np.arange(X0, X1) - x, np.arange(Y0, Y1) - y)
        d = np.sqrt(gx * gx + gy * gy) / r
        m = d < 1
        s.c[Y0:Y1, X0:X1][m] = (np.asarray(col)[None, None] * (1.12 - 0.4 * d - 0.15 * (gy / r))[..., None])[m]
        s.a[Y0:Y1, X0:X1][m] = 1

    def stem(s, pts, w, col):
        for (x0, y0), (x1, y1) in zip(pts[:-1], pts[1:]):
            n = max(2, int(math.hypot(x1 - x0, y1 - y0) / max(1, w * 0.5)))
            for i in range(n + 1):
                s.dot(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, w, col)


def H(h, j=0.0):
    c = np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], np.float32) / 255
    return np.clip(c * (1 + rng.normal(0, j)) + rng.normal(0, j * 0.3, 3), 0, 1)


def disc(n, r0, r1, dens=0.5):
    for i in range(n):
        q = (i / n) ** dens
        yield C / 2 + math.cos(i * 2.39996) * (r1 + (r0 - r1) * q), C / 2 + math.sin(i * 2.39996) * (r1 + (r0 - r1) * q), 1 - q


def spray(greens, n, L, wid, tip, edge=430):
    """a rounded clump: leaves from the rim inward, each pointing out, brighter toward the middle top"""
    s = Cell()
    for i in range(n):
        q = 1 - i / n
        a = rng.uniform(0, math.tau)
        r = edge * math.sqrt(q) * rng.uniform(0.55, 0.86)
        x, y = C / 2 + math.cos(a) * r, C / 2 + math.sin(a) * r
        s.leaf(x, y, a + rng.normal(0, 0.55), L * rng.uniform(0.75, 1.15), wid, H(greens[int(rng.integers(0, len(greens)))], 0.06) * (0.62 + 0.45 * (1 - q)), tip)
    return s


def flower(s, x, y, r, n, col, mid, wid=0.42):
    a0 = rng.uniform(0, 6.28)
    for i in range(n):
        s.leaf(x, y, a0 + i / n * math.tau, r, wid, np.clip(H(col, 0.04), 0, 1), 1.25, vein=0.05, base=0.2, shade=0.25)
    s.dot(x, y, r * 0.24, H(mid))


cells = {}
G1 = [0x4f7f36, 0x628f3c, 0x7aa648, 0x3f6d31, 0x8cb552]
G2 = [0x7f9360, 0x93a570, 0x6b8050, 0xa6b684]
cells[0] = spray(G1, 210, 150, 0.27, 0.8)
cells[1] = spray(G2, 260, 135, 0.17, 0.8)
s = spray(G1, 70, 130, 0.36, 0.7, 400)
for x, y, q in disc(85, 60, 400):
    a0, col = rng.uniform(0, 6.28), [0xd62f86, 0xe2489a, 0xc4246f, 0xee6bb0][int(rng.integers(0, 4))]
    for i in range(3):
        s.leaf(x, y, a0 + i * 2.094, 74, 0.5, H(col, 0.05) * (0.72 + 0.4 * q), 0.72, vein=0.08)
    s.dot(x, y, 8, H(0xfff3c9))
cells[2] = s
s = spray(G1, 90, 150, 0.5, 1.0, 400)
for x, y, q in disc(24, 60, 350):
    col = [0xe5402f, 0xf0584a, 0xd4322a][int(rng.integers(0, 3))]
    for j in range(7):
        flower(s, x + rng.normal(0, 30), y + rng.normal(0, 30), 32, 5, col, 0xffd9b8, 0.5)
cells[3] = s
s = Cell()
for i in range(46):
    x0, a = C / 2 + rng.normal(0, 90), -math.pi / 2 + rng.normal(0, 0.24)
    Ls = rng.uniform(620, 930)
    pts = [(x0 + math.cos(a) * Ls * t + 60 * (a + math.pi / 2) * t * t, C - 6 + math.sin(a) * Ls * t) for t in np.linspace(0, 1, 9)]
    s.stem(pts, 5, H(0x7d9462, 0.06))
    for t in np.linspace(0.62, 1, 11):
        px, py = x0 + math.cos(a) * Ls * t + 60 * (a + math.pi / 2) * t * t, C - 6 + math.sin(a) * Ls * t
        for d in (-1, 1):
            s.leaf(px, py, a + d * 0.9, 34, 0.5, H([0x8a6cc9, 0x9d82d8, 0x7657b8][int(rng.integers(0, 3))], 0.05), 0.9)
cells[4] = s
s = spray(G1, 80, 140, 0.22, 0.8, 400)
for x, y, q in disc(30, 50, 380):
    flower(s, x, y, 66, 11, [0xffffff, 0xfff4dc, 0xffe07a][int(rng.integers(0, 3))], 0xf0a52a, 0.24)
cells[5] = s
s = Cell()
for i in range(120):
    x0 = C / 2 + rng.normal(0, 130)
    s.leaf(x0, C - 4, -math.pi / 2 + (x0 - C / 2) / 420 + rng.normal(0, 0.16), rng.uniform(420, 960), 0.03, H([0x86ab4a, 0x9dbb57, 0x6f9640, 0xb5c86a][int(rng.integers(0, 4))], 0.05), 0.55, bend=rng.normal(0, 0.16), vein=0.0, base=0.6)
cells[6] = s
s = Cell()
for k in range(11):
    a = -math.pi / 2 + (k - 5) * 0.27
    Ls = 860 - abs(k - 5) * 62
    for j in range(26):
        t = j / 26
        px, py = C / 2 + math.cos(a) * Ls * t, C - 30 + math.sin(a) * Ls * t + 130 * t * t * abs(k - 5) / 5
        for d in (-1, 1):
            s.leaf(px, py, a + d * 1.05, 150 * (1 - t) ** 0.7 + 12, 0.17, H(G1[int(rng.integers(0, 5))], 0.05) * (0.75 + 0.35 * t), 0.8)
cells[7] = s
# the palm frond: 2048 x 1024 painted, one side of the leaf; the stem runs along the top edge from left (foot) to right (tip)
s = Cell(4 * C // 2 * 2, C)
W_ = s.w
for row in range(2):
    n = 96
    for i in range(n):
        t = (i + 0.5 * row) / n
        x = t * W_ * 0.965
        Lf = C * 0.93 * (math.sin(math.pi * min(1, 0.16 + t * 0.9)) ** 0.55) * (1 - 0.35 * t) * rng.uniform(0.9, 1.0)
        an = math.radians(74 - 48 * t) + rng.normal(0, 0.03)
        s.leaf(x, 6, an, Lf, 0.036 + 0.012 * t, H([0x5c8f3a, 0x73a546, 0x86b551, 0x4d7f34][int(rng.integers(0, 4))], 0.05) * (0.8 + 0.25 * row), 0.5, bend=0.05, vein=0.1, base=0.25)
s.stem([(0, 8), (W_ * 0.97, 6)], 13, H(0xb7c26a))
FROND = s
s = Cell()
for i in range(17):
    a = -math.pi / 2 + (i - 8) * 0.2 * (1 if i % 2 else 0.8)
    s.leaf(C / 2, C - 10, a, rng.uniform(760, 960) - abs(i - 8) * 30, 0.075, H([0x7fa58a, 0x93b59a, 0x6b947c][i % 3], 0.05), 0.42, vein=0.05, base=0.8)
cells[12] = s
s = Cell()
for x, y, q in disc(150, 40, 440):
    a = rng.uniform(0, 6.28)
    for d in (-0.75, 0.75, 0):
        s.leaf(x, y, a + d, 92 if d else 120, 0.4, H([0x3f7a3a, 0x52903f, 0x2f6a35, 0x6da54b][int(rng.integers(0, 4))], 0.06) * (0.7 + 0.42 * q), 0.75, vein=0.14)
cells[13] = s
s = spray(G1, 90, 140, 0.3, 0.8, 400)
for x, y, q in disc(38, 40, 380):
    flower(s, x, y, rng.uniform(46, 70), 6, [0xffb52e, 0xff7d5a, 0xf5f0ff, 0xe85a9c, 0xffd84a, 0xb98be0][int(rng.integers(0, 6))], 0xfff1b0, 0.46)
cells[14] = s
s = Cell()
for i in range(620):
    q = i / 620
    y = C * 0.97 - q * C * 0.93
    hw = 330 * math.sin(math.pi * min(1, 0.18 + 0.82 * q) ** 0.8) + 14
    x = C / 2 + rng.uniform(-hw, hw)
    s.leaf(x, y, -math.pi / 2 + (x - C / 2) / hw * 0.6 + rng.normal(0, 0.2), 120, 0.16, H([0x2f5c36, 0x3f7040, 0x4f8147, 0x274f31][int(rng.integers(0, 4))], 0.06) * (0.75 + 0.35 * rng.random()), 0.7)
cells[15] = s


def finish(s, w, h):
    """down to size, with the colour bled out under the transparent texels so the edges never show a dark rim"""
    ky, kx = s.h // h, s.w // w
    a = s.a.reshape(h, ky, w, kx).mean((1, 3))
    c = (s.c * s.a[..., None]).reshape(h, ky, w, kx, 3).mean((1, 3)) / np.maximum(a, 1e-3)[..., None]
    f = (a > 0.02).astype(np.float32)
    c = c * f[..., None]
    c0, f0 = c.copy(), f.copy()
    for r in (1, 2, 4, 8, 16, 32, 64):
        cc, ff = np.zeros_like(c), np.zeros_like(f)
        for dy, dx in ((0, r), (0, -r), (r, 0), (-r, 0), (r, r), (-r, -r), (r, -r), (-r, r)):
            cc += np.roll(c, (dy, dx), (0, 1))
            ff += np.roll(f, (dy, dx), (0, 1))
        m = (f0 < 0.5) & (ff > 0)
        c0[m] = (cc / np.maximum(ff, 1)[..., None])[m]
        f0[m] = 1
        c, f = c0 * f0[..., None], f0.copy()
    m = f0 < 0.5
    c0[m] = np.array([0.35, 0.5, 0.25])
    return np.dstack([c0, a])


Q = 512
A = np.zeros((Q * 4, Q * 4, 4), np.float32)
for i, s in cells.items():
    A[(i // 4) * Q:(i // 4 + 1) * Q, (i % 4) * Q:(i % 4 + 1) * Q] = finish(s, Q, Q)
A[2 * Q:3 * Q] = finish(FROND, Q * 4, Q)
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'make_textures.py')).read().split('def png')[1].split('def blur')[0].join(['def png', '']), dict(globals(), zlib=__import__('zlib'), struct=__import__('struct')), PN := {})
PN['png'](OUT + '/leaves.png', A)
