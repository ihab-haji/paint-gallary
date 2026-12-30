"""Kitty Chase: the PBR texture set, sculpted as height fields and written as PNG layers.
  <blender's python> make_textures.py <out dir> <dir with the CC0 Poly Haven scans as 1024x1024 raw rgb>
Every layer is two images: <n>_alb.png (sRGB colour, A = height) and <n>_nrm.png (R G = normal xy, B = roughness, A = ambient occlusion).
Everything tiles in both directions (noise and blurs are done in the frequency domain). See ../../assets3d/README.md for the build steps."""
import sys, os, zlib, struct
import numpy as np

OUT, SCAN = sys.argv[1], sys.argv[2]
ONLY = sys.argv[3].split(',') if len(sys.argv) > 3 else None
S = 1024
os.makedirs(OUT, exist_ok=True)
yy, xx = np.mgrid[0:S, 0:S].astype(np.float32) / S          # 0..1, v down
fx = np.fft.fftfreq(S)[None, :] * S
fy = np.fft.fftfreq(S)[:, None] * S
FR = np.sqrt(fx * fx + fy * fy)


def png(path, a):
    a = np.clip(np.asarray(a) * 255 + 0.5, 0, 255).astype(np.uint8)
    h, w, c = a.shape
    raw = np.concatenate([np.zeros((h, 1), np.uint8), a.reshape(h, w * c)], 1).tobytes()
    ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, {3: 2, 4: 6}[c], 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw, 3)) + ch(b'IEND', b''))


def blur(a, px):
    return np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * px / S) ** 2 * FR ** 2)).real.astype(np.float32)


def noise(seed, lo=2, hi=64, beta=1.0, ax=1, ay=1):
    """Tileable noise, mean 0, sd 1; features between S/hi and S/lo pixels. ax, ay > 1 stretch it along x / y."""
    r = np.sqrt((fx * ax) ** 2 + (fy * ay) ** 2)
    f = np.where((r >= lo) & (r <= hi), 1 / np.maximum(r, 1) ** beta, 0)
    n = np.fft.ifft2(np.fft.fft2(np.random.default_rng(seed).standard_normal((S, S))) * f).real
    return ((n - n.mean()) / n.std()).astype(np.float32)


def sm(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, k):
    return a + (b - a) * (k[..., None] if np.ndim(a) == 3 or np.ndim(b) == 3 or np.size(b) == 3 else k)


def hexc(h):
    return np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], np.float32) / 255


def pal(ids, cols, seed, jit=0.03):
    """a palette colour per id, with a little brightness and hue jitter"""
    rng = np.random.default_rng(seed)
    n = int(ids.max()) + 1
    t = np.array([hexc(c) for c in cols])[rng.integers(0, len(cols), n)]
    t = t * (1 + rng.normal(0, jit, (n, 1))) + rng.normal(0, jit * 0.2, (n, 3))
    return t[ids].astype(np.float32)


def per(ids, seed, lo=-1, hi=1):
    return np.random.default_rng(seed).uniform(lo, hi, int(ids.max()) + 1)[ids].astype(np.float32)


def normal(h, m):
    """h in metres, tile size m metres -> tangent-space normal xy (GL convention, v up)"""
    d = S / m / 2
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * d
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * d
    l = 1 / np.sqrt(gx * gx + gy * gy + 1)
    return -gx * l, gy * l


def occ(h, m, k=1.0):
    """cavities darker than their surroundings, at three scales"""
    o = np.zeros_like(h)
    for r in (0.008, 0.025, 0.07):
        o += np.clip((blur(h, r / m * S) - h) / r, 0, 1) * 0.6
    return np.clip(1 - o * k, 0.15, 1)


def save(n, alb, h, m, rough, ao=None, nk=1.0, cav=0.35, edge=0.12):
    """cav: how much the cavities also darken the colour; edge: worn, lighter ridges"""
    if ONLY and n not in ONLY:
        return
    ao = occ(h, m) if ao is None else ao
    nx, ny = normal(h, m)
    ridge = np.clip((h - blur(h, 0.012 / m * S)) / 0.004, 0, 1)
    c = alb * (1 - cav * (1 - ao))[..., None] * (1 + edge * ridge)[..., None]
    lo, hi = np.percentile(h, 0.5), np.percentile(h, 99.5)
    png(f'{OUT}/{n}_alb.png', np.dstack([np.clip(c, 0, 1), np.clip((h - lo) / max(1e-6, hi - lo), 0, 1)]))
    png(f'{OUT}/{n}_nrm.png', np.dstack([nx * nk * 0.5 + 0.5, ny * nk * 0.5 + 0.5, np.clip(rough, 0.03, 1) * np.ones_like(h), ao]))
    print(n, 'mean', np.round(c.reshape(-1, 3).mean(0), 2))


def scan(name, kind):
    a = np.fromfile(f'{SCAN}/{name}_{kind}.raw', np.uint8).reshape(S, S, 3).astype(np.float32) / 255
    return a if kind == 'diff' else a[..., 0]


def courses(rows, cols, seed, arc=None, jitter=0.25, wob=0.0, stagger=True):
    """A bond of stones. rows, cols: count per tile. Returns id, distance to the nearest joint (in tiles), local u and v (-1..1).
    arc: bends each course into arches this high (tiles), 'arcs' per tile across."""
    rng = np.random.default_rng(seed)
    x, y = xx.copy(), yy.copy()
    if wob:
        x = x + noise(seed + 90, 4, 40, 1) * wob
        y = y + noise(seed + 91, 4, 40, 1) * wob
    if arc:
        n, a = arc
        u = (x * n) % 1 - 0.5
        y = y + a * (1 - 4 * u * u)
    y, x = y % 1, x % 1
    r = np.minimum((y * rows).astype(int), rows - 1)
    fy_ = y * rows - r
    ids = np.zeros((S, S), int)
    d = np.zeros((S, S), np.float32)
    lu = np.zeros((S, S), np.float32)
    k = 0
    for i in range(rows):
        m = r == i
        c = cols if np.isscalar(cols) else cols[i % len(cols)]
        j = (np.arange(c) + rng.uniform(-jitter, jitter, c) * 0.7 + (0.5 * (i % 2) if stagger else 0)) / c
        j = np.sort(j % 1)
        e = np.concatenate([[j[-1] - 1], j, [j[0] + 1]])
        q = np.searchsorted(e, x[m], 'right') - 1
        a0, a1 = e[q], e[q + 1]
        ids[m] = k + (q % c)
        d[m] = np.minimum(x[m] - a0, a1 - x[m])
        lu[m] = (x[m] - a0) / (a1 - a0) * 2 - 1
        k += c
    dv = np.minimum(fy_, 1 - fy_) / rows
    return ids, d, dv, lu, fy_ * 2 - 1


def rbox(d, dv, rad):
    """rounded-corner distance to a joint"""
    a, b = np.maximum(rad - d, 0), np.maximum(rad - dv, 0)
    return np.where((d < rad) & (dv < rad), rad - np.sqrt(a * a + b * b), np.minimum(d, dv))


def stones(rows, cols, m, seed, gap=0.006, bev=0.02, rad=0.03, crown=0.004, tilt=0.003, rise=0.004, depth=0.014, rough_k=0.0012, arc=None, jitter=0.25, wob=0.0015):
    ids, d, dv, lu, lv = courses(rows, cols, seed, arc, jitter, wob)
    e = rbox(d, dv, rad / m) * m
    e = e + noise(seed + 5, 10, 90, 1) * gap * 0.35                       # chipped, uneven edges
    top = sm(gap, gap + bev, e)
    h = top * depth
    h += top * (crown * (1 - 0.5 * (lu * lu + lv * lv)) + per(ids, seed + 1) * tilt * lu + per(ids, seed + 2) * tilt * lv + per(ids, seed + 3) * rise)
    h += top * (noise(seed + 6, 6, 60, 1.2) * rough_k + noise(seed + 7, 60, 300, 0.6) * rough_k * 0.35)
    chips = sm(1.7, 2.3, noise(seed + 8, 14, 60, 0.6)) * sm(gap + bev * 3, gap, e) * top
    h -= chips * depth * 0.35
    return ids, h, top, e


def want(n):
    return not ONLY or n in ONLY


# ------------------------------------------------------------------ town layers (walls, roofs, wood, metal, cloth)
if want('t00'):   # lime plaster: trowel sweeps, faint repairs; neutral, tinted by the model
    t = noise(1, 2, 14, 1.4, 1, 1.6)
    h = t * 0.0016 + noise(2, 14, 80, 1.1) * 0.0007 + noise(3, 100, 400, 0.4) * 0.00022
    h += np.maximum(0, noise(4, 3, 24, 1.6, 0.6, 2)) * 0.0011
    v = 0.93 + noise(5, 1, 6, 1.2) * 0.018 + noise(6, 6, 60, 1.2) * 0.012
    c = np.dstack([v, v * (0.992 + noise(7, 1, 5, 1) * 0.004), v * (0.975 + noise(8, 1, 5, 1) * 0.008)])
    save('t00', c, h, 2.6, 0.86 + noise(9, 4, 60, 1) * 0.03, nk=1.0, cav=0.25, edge=0.02)
if want('t01'):   # dressed limestone blocks
    ids, h, top, e = stones(6, [4, 3, 5, 4, 3, 4], 2.4, 11, gap=0.005, bev=0.016, rad=0.03, crown=0.007, tilt=0.004, rise=0.005, depth=0.018, rough_k=0.0022)
    c = pal(ids, [0xf3e7cf, 0xeadbbf, 0xf7eedb, 0xe4d2b2, 0xefe0c6, 0xf1dfc4], 12) * (1 + noise(13, 3, 40, 1.2) * 0.035)[..., None]
    c = mix(hexc(0xc9b592)[None, None] * np.ones_like(c), c, top)
    save('t01', c, h, 2.4, 0.86 - top * 0.05 + noise(14, 6, 60, 1) * 0.03)
if want('t02'):   # barrel roof tiles: eight across, six courses up; v = 0 is the ridge side
    nx_, ny_, m = 8, 6, 2.0
    c_ = xx * nx_
    r_ = (yy * ny_)
    ci, ri = c_.astype(int) % nx_, r_.astype(int) % ny_
    u, v = c_ % 1 - 0.5, r_ % 1
    ids = ri * nx_ + ci
    u = u + per(ids, 21) * 0.018 * v
    arch = np.sqrt(np.clip(1 - (u / 0.36) ** 2, 0, 1))                        # the cover tile
    pan = np.clip((np.abs(u) - 0.36) / 0.14, 0, 1)
    h = np.where(np.abs(u) < 0.36, arch * 0.062 + 0.012, 0.012 - 0.016 * np.sin(pan * np.pi / 2))
    lip = 0.020 * v + per(ids, 22) * 0.004                                     # each course rises toward its lower edge, then drops onto the next
    h = h + lip + noise(23, 20, 120, 0.8) * 0.0009
    h = blur(h, 1.6)
    c = pal(ids, [0xd2743f, 0xc7653a, 0xdc8650, 0xbb5a35, 0xd98a58, 0xcf6d41, 0xe0935f], 24, 0.05)
    c = c * (1 + noise(25, 6, 60, 1.1) * 0.05)[..., None]
    li = sm(1.3, 2.4, noise(26, 8, 40, 0.8))
    c = mix(c, hexc(0xe2c49a), li * 0.45)
    c = c * (1 - 0.35 * sm(0.93, 1.0, v) - 0.25 * sm(0.1, 0.0, v))[..., None]
    save('t02', c, h, m, 0.78 + noise(27, 10, 80, 1) * 0.05, ao=np.clip(occ(h, m, 1.1) * (1 - 0.55 * pan) * (1 - 0.35 * sm(0.16, 0.0, v)), 0.2, 1), nk=0.95, cav=0.5)


def planks(n, m, seed, cols, gap=0.004, butt=True, grain=1.0, depth=0.008, worn=0.0):
    """n boards across v, grain along u"""
    ids, d, dv, lu, lv = courses(n, [2, 1, 2, 2, 1, 2] if butt else 1, seed, jitter=0.4, wob=0.0004)
    e = np.minimum(d if butt else 9, dv) * m
    top = sm(gap * 0.5, gap * 0.5 + 0.009, e)
    off = per(ids, seed + 1, 0, 1)
    ring = np.sin((lv * 2.2 + off * 9 + noise(seed + 2, 1, 10, 1.4, 1, 0.35) * 0.9) * 6.5)          # broad cathedral grain
    fine = noise(seed + 3, 20, 420, 0.5, 14, 1)
    kn = sm(2.5, 3.2, noise(seed + 4, 6, 16, 0.4, 1.6, 1))
    h = top * depth + top * (ring * 0.0004 + fine * 0.00045) * grain - kn * 0.0008 + per(ids, seed + 5) * 0.0014 * top
    c = pal(ids, cols, seed + 6, 0.035)
    c = c * (1 + ring * 0.035 * grain + fine * 0.035 * grain)[..., None]
    c = mix(c, c * 0.62, kn * 0.8)
    if worn:
        c = mix(c, hexc(0xe9dcc6), sm(0.2, 1.8, noise(seed + 7, 3, 30, 1, 3, 1)) * worn)
    return ids, d * m, dv * m, h, c, top, e


if want('t03'):   # natural wood
    ids, d, dv, h, c, top, e = planks(8, 1.6, 31, [0xb98252, 0xc48f5e, 0xad774a, 0xcb9966, 0xbd8856])
    save('t03', c, h, 1.6, 0.68 + noise(35, 20, 200, 0.5, 8, 1) * 0.04)
if want('t04'):   # painted boards, neutral
    ids, d, dv, h, c, top, e = planks(6, 1.2, 41, [0xf2f0ec, 0xeeebe6, 0xf6f4f0], butt=False, grain=0.35, depth=0.006)
    ch = sm(1.9, 2.5, noise(45, 10, 70, 0.6, 2.5, 1)) * 0.5
    c = mix(c, hexc(0xcdb898), ch)
    save('t04', c, h - ch * 0.0006, 1.2, 0.5 + ch * 0.3 + noise(46, 10, 90, 1) * 0.02)
if want('t05'):   # painted / cast metal: nearly smooth
    h = noise(51, 8, 70, 1.2) * 0.00025 + noise(52, 90, 400, 0.4) * 0.00008
    v = 0.95 + noise(53, 3, 40, 1.2) * 0.015
    save('t05', np.dstack([v, v, v]), h, 1.0, 0.42 + noise(54, 4, 60, 1.1) * 0.05, ao=np.ones_like(h), cav=0, edge=0)
if want('t06'):   # canvas: plain weave with soft slubs
    n = 96
    a, b = xx * n, yy * n
    w = np.where((a.astype(int) + b.astype(int)) % 2 == 0, np.sin((a % 1) * np.pi), np.sin((b % 1) * np.pi))
    h = w * 0.0006 + noise(61, 2, 12, 1.4) * 0.0012
    v = 0.92 + w * 0.05 + noise(62, 30, 300, 0.4, 6, 1) * 0.012 + noise(63, 30, 300, 0.4, 1, 6) * 0.012
    save('t06', np.dstack([v, v * 0.995, v * 0.985]), h, 0.8, 0.9, ao=np.ones_like(h), nk=0.7, cav=0.1, edge=0)
if want('t07'):   # smooth cut stone: mouldings, sills, balusters
    pit = sm(2.0, 2.8, noise(71, 40, 160, 0.3))
    h = noise(72, 5, 50, 1.3) * 0.0006 - pit * 0.0012 + noise(73, 100, 400, 0.3) * 0.0001
    v = 0.94 + noise(74, 2, 30, 1.3) * 0.02 - pit * 0.05
    save('t07', np.dstack([v, v * 0.985, v * 0.955]), h, 2.0, 0.74 + noise(75, 6, 50, 1) * 0.04, cav=0.3, edge=0.03)
if want('t08'):   # sea rock (scan, simplified and warmed)
    d, a = scan('rock_face_03', 'disp'), scan('rock_face_03', 'diff')
    h = (blur(d, 3) * 0.75 + d * 0.25 - 0.5) * 0.28
    g = a.mean(2)
    g = blur(g, 2.5)
    g = (g - g.mean()) / g.std()
    c = np.array([0.72, 0.67, 0.59])[None, None] * (1 + g * 0.13)[..., None] * (1 + noise(82, 1, 5, 1) * 0.05)[..., None]
    save('t08', c, h, 3.0, 0.88, nk=0.9, cav=0.55, edge=0.1)
if want('t09'):   # palm trunk: stepped leaf scars, five rings per tile
    n = 5
    w = noise(91, 1, 5, 1, 1, 3) * 0.006
    v = ((yy + w) * n) % 1
    fib = noise(92, 20, 260, 0.5, 1, 7)
    dia = np.abs(((xx * 7 + 0.5 * (((yy + w) * n).astype(int) % 2)) % 1) - 0.5) * 2
    h = (1 - v) * 0.03 * (0.75 + 0.25 * dia) + fib * 0.0016
    h = blur(h, 1.2)
    c = mix(np.ones((S, S, 3), np.float32) * hexc(0xb28a5f), hexc(0x7d5a3c), sm(0.55, 1.0, v) * 0.85) * (1 + fib * 0.07 + noise(93, 2, 20, 1) * 0.05)[..., None]
    c = mix(c, hexc(0xd9b98a), sm(0.18, 0.0, v) * 0.6)
    save('t09', c, h, 1.0, 0.9, nk=0.9)
if want('t10'):   # terracotta and glazed clay
    th = noise(101, 6, 120, 0.8, 9, 1)
    h = th * 0.0004 + noise(102, 4, 40, 1.2) * 0.0004
    v = 0.95 + th * 0.014 + noise(103, 1, 10, 1.2) * 0.025
    bl = sm(1.1, 2.2, noise(104, 3, 24, 1))
    c = np.dstack([v, v * 0.99, v * 0.98]) + bl[..., None] * 0.05
    save('t10', c, h, 1.0, 0.76 + bl * 0.08, cav=0.1, edge=0)
if want('t11'):   # wicker / rope weave
    n = 14
    a, b = xx * n, yy * n * 2
    k = (a.astype(int) + b.astype(int)) % 2
    ov = np.sin((a % 1) * np.pi) * np.sqrt(np.clip(np.sin((b % 1) * np.pi), 0, 1))
    h = np.where(k == 0, ov, ov * 0.5) * 0.007 + noise(111, 60, 300, 0.5, 6, 1) * 0.0003
    c = pal(b.astype(int) % (2 * n) * n + a.astype(int) % n, [0xc79a5f, 0xb98a50, 0xd3a86e], 112, 0.05)
    save('t11', c, h, 0.5, 0.8, cav=0.6)
if want('t12'):   # clipped hedge / far foliage: overlapping leaves
    rng = np.random.default_rng(121)
    h = np.zeros((S, S), np.float32)
    idm = np.zeros((S, S), int)
    N = 1500
    for i in range(N):
        cx, cy, an, L = rng.uniform(0, 1), rng.uniform(0, 1), rng.uniform(0, 6.283), rng.uniform(0.03, 0.05)
        R = int(L * S) + 2
        ix, iy = int(cx * S), int(cy * S)
        gx, gy = np.meshgrid(np.arange(-R, R), np.arange(-R, R))
        u = (gx * np.cos(an) + gy * np.sin(an)) / (L * S)
        w = (-gx * np.sin(an) + gy * np.cos(an)) / (L * S * 0.42)
        ins = (np.abs(w) < np.cos(u * np.pi / 2) ** 0.8) & (np.abs(u) < 1)
        z = i / N * 0.05 + (0.014 * (1 - w * w) + 0.006 * u) - 0.004 * (np.abs(w) < 0.07)
        Y, X = (iy + gy) % S, (ix + gx) % S
        ok = ins & (z > h[Y, X])
        h[Y[ok], X[ok]] = z[ok]
        idm[Y[ok], X[ok]] = i + 1
    c = pal(idm, [0x6f9e3f, 0x5b8a37, 0x83b04a, 0x4d7a33, 0x79a845], 122, 0.05)
    dep = (h - h.min()) / (h.max() - h.min())
    c = c * (0.45 + 0.65 * dep)[..., None]
    save('t12', c, h, 1.0, 0.62, cav=0.6, edge=0.05, nk=0.85)
if want('t13'):   # soil with pebbles
    h = noise(131, 8, 60, 1) * 0.004 + noise(132, 60, 300, 0.4) * 0.0012
    c = np.ones((S, S, 3), np.float32) * hexc(0x6e4e35) * (1 + noise(133, 10, 200, 0.7) * 0.1)[..., None]
    save('t13', c, h, 0.8, 0.95)
if want('t14'):   # window glass: smooth, cool, with the faintest waviness
    h = noise(141, 1, 5, 1.2) * 0.0009
    v = 0.92 + noise(142, 1, 6, 1.2) * 0.02
    save('t14', np.dstack([v * 0.97, v, v]), h, 1.5, 0.06, ao=np.ones_like(h), cav=0, edge=0)

# ------------------------------------------------------------------ ground layers
if want('g00'):   # the carriageway: small granite setts laid in arches, one arch per lane (tile 2.4 m)
    ids, h, top, e = stones(12, 10, 2.4, 201, gap=0.006, bev=0.022, rad=0.036, crown=0.006, tilt=0.003, rise=0.004, depth=0.013, arc=(1, 0.16), jitter=0.16)
    c = pal(ids, [0xeadcc4, 0xe0d0b4, 0xf0e4cf, 0xdac9ae, 0xe6d6ba, 0xecdfc9, 0xddcfbb], 202, 0.03) * (1 + noise(203, 3, 50, 1.2) * 0.03)[..., None]
    c = mix(np.ones_like(c) * hexc(0xc7b596), c, top)
    save('g00', c, h, 2.4, 0.78 - top * 0.1 + noise(204, 6, 60, 1) * 0.03, nk=0.6, cav=0.12, edge=0.06)
if want('g01'):   # promenade: big pale limestone flags (tile 3.2 m)
    ids, h, top, e = stones(4, [3, 4, 3, 2], 3.2, 211, gap=0.004, bev=0.012, rad=0.02, crown=0.002, tilt=0.0016, rise=0.0016, depth=0.009, rough_k=0.0011, jitter=0.4)
    c = pal(ids, [0xf1e4cb, 0xe9dabd, 0xf5ead6, 0xe5d3b4, 0xeedfc5], 212, 0.025) * (1 + noise(213, 2, 30, 1.3) * 0.03)[..., None]
    c = mix(np.ones_like(c) * hexc(0xb6a384), c, top)
    save('g01', c, h, 3.2, 0.72 + noise(214, 5, 50, 1) * 0.05)
if want('g02'):   # boardwalk: sun-bleached planks across the street (tile 2.4 m)
    ids, d, dv, h, c, top, e = planks(12, 2.4, 221, [0xc9a77c, 0xbf9b6f, 0xd4b48b, 0xb8946a, 0xcdae85], gap=0.009, depth=0.016, worn=0.35)
    for sx in (0.012, 0.024):
        pass
    nail = np.minimum((np.abs(((xx * 4) % 1) - 0.5) / 4 * 2.4) ** 2 + (dv - 0.045) ** 2, 9)
    nl = sm(0.011 ** 2, 0.008 ** 2, nail)
    c = mix(c, hexc(0x5e564d), nl)
    c = mix(np.ones_like(c) * hexc(0x4c3826), c, top)
    save('g02', c, h - nl * 0.002, 2.4, 0.72 + noise(225, 20, 200, 0.5, 8, 1) * 0.05)
if want('g03'):   # beach sand: wind ripples over a scanned grain
    a = scan('coast_sand_01', 'diff').mean(2)
    a = (a - blur(a, 30)) / a.std()
    rp = np.sin((yy * 9 + noise(231, 1, 7, 1.3) * 0.42) * 2 * np.pi)
    h = (rp * 0.5 + 0.5) ** 1.4 * 0.012 * (0.6 + 0.4 * sm(-1, 1, noise(232, 1, 4, 1))) + noise(233, 3, 20, 1.2) * 0.004 + a * 0.0009
    c = np.ones((S, S, 3), np.float32) * hexc(0xf0d9a8) * (1 + rp * 0.02 + a * 0.028 + noise(234, 1, 8, 1.2) * 0.02)[..., None]
    save('g03', c, h, 3.0, 0.93, cav=0.35, edge=0)
if want('g04'):   # meadow grass
    d, a = scan('leafy_grass', 'disp'), scan('leafy_grass', 'diff')
    g = blur(a.mean(2), 0.8)
    g = (g - blur(g, 60)) / g.std()
    c = mix(np.ones((S, S, 3), np.float32) * hexc(0x74934a), hexc(0xb3b26a), sm(-0.6, 1.8, noise(241, 1, 9, 1.2))) * (1 + g * 0.17)[..., None]
    save('g04', c, blur(d, 1) * 0.05, 2.4, 0.9, nk=0.8, cav=0.5)
if want('g05'):   # old town: broad worn flags with grass in the joints (tile 3.2 m)
    ids, h, top, e = stones(5, [4, 3, 4, 3, 5], 3.2, 251, gap=0.011, bev=0.028, rad=0.05, crown=0.007, tilt=0.004, rise=0.005, depth=0.018, rough_k=0.0018, jitter=0.4, wob=0.004)
    c = pal(ids, [0xe8dcc6, 0xddd0b8, 0xf0e6d4, 0xd6c7ae, 0xe4d5bb, 0xe0d6c6], 252, 0.03) * (1 + noise(253, 3, 40, 1.2) * 0.035)[..., None]
    moss = sm(-0.4, 0.8, noise(254, 2, 14, 1.1))
    c = mix(mix(np.ones_like(c) * hexc(0xbba888), hexc(0x9aa566), moss), c, sm(0.15, 0.75, top))
    save('g05', c, h, 3.2, 0.82 - top * 0.12 + noise(255, 5, 60, 1) * 0.04, nk=0.7, cav=0.15, edge=0.06)
if want('g06'):   # the lane line: a band of cream marble with an inlaid diamond chain (u across 0.34 m, v along 1.36 m)
    m = 1.36
    X, Y = (xx - 0.5) * 0.34, ((yy * 4) % 1 - 0.5) * 0.34
    i4 = (yy * 4).astype(int) % 4
    dm = 0.105 - (np.abs(X) + np.abs(Y))                       # inside the big diamond > 0
    di = 0.05 - (np.abs(X) + np.abs(Y))
    dt = 0.036 - (np.abs(X) + np.abs(np.abs(Y) - 0.17))
    ed = 0.17 - np.abs(X)                                      # to the band's long edges
    bd = np.abs(ed - 0.03) - 0.0065                            # a thin line inlaid along both edges
    jt = np.minimum(np.abs(((yy * 4) % 1)), 1 - ((yy * 4) % 1)) * 0.34
    cream, blue, teal, sun = hexc(0xf7ecd7), hexc(0x2f6f9f), hexc(0x1f8f8a), hexc(0xe9a93a)
    c = np.ones((S, S, 3), np.float32) * cream * (1 + noise(261, 2, 30, 1.2) * 0.02)[..., None]
    c = mix(c, np.where((i4 % 2 == 0)[..., None], blue, teal), sm(0, 0.002, dm))
    c = mix(c, sun, sm(0, 0.002, di))
    c = mix(c, blue, sm(0.002, 0, bd))
    c = mix(c, sun, sm(0, 0.002, dt))
    g = np.minimum.reduce([np.abs(dm), np.abs(di), np.abs(dt), np.abs(bd), jt, ed])
    top = sm(0.0006, 0.004, g + noise(262, 20, 120, 0.8) * 0.0006)
    h = top * 0.0035 + noise(263, 6, 60, 1.2) * 0.0004
    c = mix(np.ones_like(c) * hexc(0x9d8b6e), c, 0.35 + 0.65 * top)
    save('g06', c, h, 0.34, 0.42 + (1 - top) * 0.4, nk=0.55, cav=0.2, edge=0.03)
