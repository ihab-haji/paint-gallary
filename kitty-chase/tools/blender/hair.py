"""Faris's hair: short, thick, swept from a side parting across the forehead to his right. Sculpted clumps that follow a flow
field over the skull, on top of a close cap; everything in head units."""
import math
import numpy as np
import sculpt as S
from sculpt import sstep, length

C = np.array([0.0, 0.92, 0.62])        # the point all directions start from
DEG = math.pi / 180


def direction(az, el):
    """az: degrees, 0 = front, + = his left; el: degrees above the horizon."""
    a, e = np.radians(az), np.radians(el)
    return np.stack([np.sin(a) * np.cos(e), -np.cos(a) * np.cos(e), np.sin(e)], -1)


class Skull:
    """The cranium without the ears as a radius over directions (smooth)."""

    def __init__(self, head):
        s = head.surf()
        self.az, self.el = np.arange(-180, 181, 6.0), np.arange(-66, 91, 6.0)
        g = np.zeros((len(self.az), len(self.el)))
        for i, a in enumerate(self.az):
            for j, e in enumerate(self.el):
                d = direction(a, e)
                h = s.ray(C + d * 4, -d)
                g[i, j] = (h[0] - C) @ d if h else np.nan
        # ears and gaps: anything further out than the smooth trend is pulled in
        for j, e in enumerate(self.el):
            r = g[:, j]
            ear = (np.abs(np.abs(self.az) - 95) < 35) & (e < 15)
            good = ~np.isnan(r) & ~ear
            if good.sum() > 4:
                x = np.r_[self.az[good] - 360, self.az[good], self.az[good] + 360]
                g[:, j] = np.where(good, r, np.interp(self.az, x, np.r_[r[good], r[good], r[good]]))
        for _ in range(3):
            q = np.concatenate([g[-2:-1], g, g[1:2]])
            q = (q[:-2] + 2 * q[1:-1] + q[2:]) / 4
            q = np.concatenate([q[:, :1], q, q[:, -1:]], 1)
            g = (q[:, :-2] + 2 * q[:, 1:-1] + q[:, 2:]) / 4
        self.g = g

    def r(self, d):
        d = np.asarray(d, float)
        el = np.degrees(np.arcsin(np.clip(d[..., 2], -1, 1)))
        az = np.degrees(np.arctan2(d[..., 0], -d[..., 1]))
        u, v = (az + 180) / 6, np.clip((el + 66) / 6, 0, len(self.el) - 1.001)
        i, j = np.clip(u.astype(int), 0, len(self.az) - 2), v.astype(int)
        a, b = u - i, v - j
        g = self.g
        return (g[i, j] * (1 - a) + g[i + 1, j] * a) * (1 - b) + (g[i, j + 1] * (1 - a) + g[i + 1, j + 1] * a) * b

    def p(self, d, lift=0.0):
        d = np.asarray(d, float)
        return C + d * (self.r(d) + lift)[..., None]


# hairline: elevation (degrees from C) of the edge by azimuth; front, temples, round the ears, nape
LINE = [(-180, -46), (-150, -44), (-125, -28), (-108, -6), (-92, 2), (-78, -8), (-66, -6), (-56, 14), (-40, 27), (-20, 32), (0, 33), (20, 32), (40, 27), (56, 14), (66, -6), (78, -8), (92, 2), (108, -6), (125, -28), (150, -44), (180, -46)]
line = lambda az: np.interp(az, [a for a, _ in LINE], [e for _, e in LINE])
azel = lambda d: (math.degrees(math.atan2(d[0], -d[1])), math.degrees(math.asin(max(-1, min(1, d[2])))))
WHORL = direction(150, 58)
PART = direction(38, 62)               # the parting: high on his left


def flow(d):
    """Unit tangent the hair is combed along at direction d."""
    away = d - WHORL * (d @ WHORL)
    away = -(WHORL - d * (d @ WHORL))
    away /= np.linalg.norm(away) + 1e-9
    az, el = azel(d)
    front = float(sstep(0.35, -0.35, d[1] + 0.15) * sstep(5, 35, el))
    sweep = np.array([-1.0, -0.42, -0.10 - 0.55 * float(sstep(45, 20, el))])
    v = away * (1 - 0.86 * front) + sweep * 0.95 * front
    side = float(sstep(35, 5, el) * sstep(0.95, 0.4, abs(d[1])))
    v = v + np.array([0, -0.35, -1.0]) * 0.9 * side                                     # sides: down and a little forward
    v = v - d * (v @ d)
    return v / (np.linalg.norm(v) + 1e-9)


def clump(sk, d0, reach, w, t, lift, rng, over=0.0, n=8, ring=5, curl=0.0, tip_lift=0.0):
    """Follow the flow from d0 for reach (radians); over: how many degrees it may hang past the hairline."""
    d, dirs = d0 / np.linalg.norm(d0), []
    step = reach / 24
    for i in range(25):
        dirs.append(d)
        az, el = azel(d)
        if el < line(az) - over and i > 5:
            break
        v = flow(d)
        if curl:
            v = v + np.cross(d, v) * curl * math.sin(i / 24 * math.pi * 1.5)
        d = d + v * step
        d /= np.linalg.norm(d)
    dirs = np.array(dirs)
    k = np.linspace(0, len(dirs) - 1, n)
    D = np.stack([np.interp(k, range(len(dirs)), dirs[:, c]) for c in range(3)], 1)
    D /= length(D)[:, None]
    s = np.linspace(0, 1, n)
    L = lift * np.sin(np.pi * np.clip(0.30 + 0.62 * s, 0, 1)) + 0.02 + tip_lift * s ** 2
    P = sk.p(D, L)
    prof = lambda x: w * float(sstep(-0.3, 0.2, x)) * (1 if x < 0.62 else max(0.05, 1 - ((x - 0.62) / 0.38) ** 1.5))
    th = lambda x: t * float(sstep(-0.35, 0.3, x)) * (1 if x < 0.7 else max(0.2, 1 - ((x - 0.7) / 0.3) ** 2 * 0.8))
    ridge = lambda b: 1 - 0.20 * math.cos(4 * b) if 0.3 < b < 2.85 else 1.0
    v, f, a = S.sweep(P, D, prof, th, ring, open_back=True, twist=np.full(n, rng.uniform(-0.12, 0.12)), profile=ridge)
    return v, f, a


def cap(sk, na=36, ne=11, lift=0.075):
    """The close layer under the clumps; its edge dives into the skin."""
    V, F, A = [], [], []
    for i in range(na):
        az = -180 + 360 * i / na
        e0 = line(az)
        for j in range(ne):
            s = j / (ne - 1)
            el = e0 - 4 + (86 - e0 + 4) * s
            d = direction(az, el)
            V.append(sk.p(d, -0.05 + (lift + 0.05) * float(sstep(0, 0.13, s)) + 0.12 * float(sstep(25, 65, el))))
            A.append((1 - s, 0.5))
    top = len(V)
    V.append(sk.p(direction(0, 90), lift + 0.12))
    A.append((0, 0.5))
    for i in range(na):
        k = (i + 1) % na
        for j in range(ne - 1):
            F.append((i * ne + j, k * ne + j, k * ne + j + 1, i * ne + j + 1))
        F.append((i * ne + ne - 1, k * ne + ne - 1, top, -1))
    return np.array(V), np.array(F), np.array(A)


def build(head, seed=4):
    """Returns v, f, a = (s along the clump, across), and per-vertex movement weight (tips sway)."""
    rng = np.random.default_rng(seed)
    sk = Skull(head)
    parts, sway = [cap(sk)], [np.zeros(36 * 11 + 1)]

    def add(c, sw=0.0):
        parts.append(c)
        sway.append(sw * np.clip(c[2][:, 0], 0, 1) ** 1.5)
    # back and sides: long locks combed from the crown, neat at the nape and round the ears
    for el, reach, n, lift, w, t in ((8, 0.95, 17, 0.045, 0.175, 0.060), (30, 1.20, 17, 0.085, 0.185, 0.070), (50, 1.35, 13, 0.125, 0.20, 0.08)):
        for i in range(n):
            az = 58 + (302 - 58) * (i + 0.5 * (el == 30)) / (n - 0.5)
            az = (az + 180) % 360 - 180
            e = max(el + rng.uniform(-6, 6), line(az) + 13)
            add(clump(sk, direction(az, e), reach * rng.uniform(0.88, 1.1), w * rng.uniform(0.88, 1.12), t, lift, rng, over=4), 0.15)
    # round the whorl
    for i in range(9):
        a = 2 * math.pi * i / 9
        side = np.cross(WHORL, [0, 0, 1.0])
        side /= np.linalg.norm(side)
        d = WHORL + 0.035 * (math.cos(a) * side + math.sin(a) * np.cross(WHORL, side))
        add(clump(sk, d, 0.95, 0.19, 0.075, 0.17, rng, over=3, curl=0.5), 0.2)
    # top: long locks swept forward and across to his right
    for y, n, lift, reach in ((0.75, 6, 0.22, 1.25), (0.42, 7, 0.28, 1.30), (0.08, 7, 0.33, 1.25)):
        for i in range(n):
            d = np.array([0.66 - 1.05 * i / (n - 1), y, 0.95])
            add(clump(sk, d / np.linalg.norm(d), reach * rng.uniform(0.9, 1.08), 0.20 * rng.uniform(0.9, 1.12), 0.09, lift * rng.uniform(0.88, 1.1), rng, over=8), 0.4)
    # the fringe: long locks from the parting across the forehead, lowest over his right temple
    for i in range(10):
        u = i / 9
        d0 = direction(52 - 78 * u, 50 + 6 * math.sin(math.pi * u))
        add(clump(sk, d0, 1.46 - 0.42 * u, 0.205, 0.105, 0.29 - 0.05 * u, rng, over=11 + 21 * math.sin(math.pi * min(1, 0.12 + 0.6 * u)), n=9, tip_lift=0.04), 0.8)
    # short pieces in front of the ears
    for sx in (-1, 1):
        for az, e in ((60, 16), (70, 13), (79, 14)):
            add(clump(sk, direction(sx * az, e), 0.46, 0.12, 0.05, 0.03, rng, over=5), 0.1)
    # every lock faces outwards (the hair is drawn one-sided)
    for i, (v, f, a) in enumerate(parts):
        n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
        if (n * (v[f[:, 0]] - C)).sum() < 0:
            parts[i] = (v, np.where(f[:, 3:4] >= 0, f[:, ::-1], np.c_[f[:, 2::-1], f[:, 3:4]]), a)
    v, f, r = S.merge(parts)
    return v, f, np.concatenate([p[2] for p in parts]), np.concatenate(sway), r
