"""Builds the cat:   KC_WORK=<scratch> blender -b --python build_cat.py [-- quick]   -> WORK/cat.glb (pack it with tools/pack/pack.mjs), WORK/cat.blend

A cobby cream Persian with grey-brown points: one sculpted skin covered in combed fur locks that follow it. Everything here is written in
the game's model space (x = her left, y up, z forward) and turned into Blender's at the end. The rig keeps the bones and rest positions
js/cat.js poses: standing, tail straight up. GLB: fur, fur_lod1 (skinned), eyes, eyes_lod1, bow, bell (rigid)."""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
import sculpt as S
from sculpt import sstep, smin, smax, length, capsule, ellipsoid
from common import WORK

QUICK = 'quick' in sys.argv
bpy.ops.wm.read_factory_settings(use_empty=True)
B3 = lambda p: np.stack([np.asarray(p)[..., 0], -np.asarray(p)[..., 2], np.asarray(p)[..., 1]], -1)   # model -> Blender
M3 = lambda p: np.stack([np.asarray(p)[..., 0], np.asarray(p)[..., 2], -np.asarray(p)[..., 1]], -1)
rng = np.random.default_rng(7)
unit = lambda v: v / np.maximum(length(np.asarray(v, float)), 1e-9)[..., None]

HC = np.array([0, 0.360, 0.165])
EYE, ER = np.array([0.060, 0.428, 0.243]), 0.045
EAR = HC + [0.082, 0.128, -0.004]
BONES = [('hips', None), ('chest', 'hips'), ('hc', 'chest'), ('jaw', 'hc')]
JT = {'hips': (0, 0.20, -0.13), 'chest': (0, 0.21, 0.07), 'hc': HC, 'jaw': (0, 0.360, 0.268)}
for s, sg in (('L', 1), ('R', -1)):
    BONES += [('ear' + s, 'hc'), ('lidU' + s, 'hc'), ('lidD' + s, 'hc'), ('f' + s, 'chest'), ('f' + s + '1', 'f' + s), ('h' + s, 'hips'), ('h' + s + '1', 'h' + s)]
    m = np.array([sg, 1, 1])
    JT.update({'ear' + s: EAR * m, 'lidU' + s: EYE * m, 'lidD' + s: EYE * m, 'f' + s: (sg * 0.066, 0.18, 0.105), 'f' + s + '1': (sg * 0.066, 0.095, 0.105),
               'h' + s: (sg * 0.078, 0.18, -0.145), 'h' + s + '1': (sg * 0.078, 0.095, -0.145)})
for i in range(5):
    BONES.append(('t%d' % i, 't%d' % (i - 1) if i else 'hips'))
    JT['t%d' % i] = (0, 0.275 + 0.075 * i, -0.26)
BI = {b: i for i, (b, _) in enumerate(BONES)}
hexl = S.hexl
CREAM, SHADE, POINT, DARK, PINK = hexl('#fff1dc'), hexl('#e9cfae'), hexl('#94796a'), hexl('#5f4a40'), hexl('#f0a19c')


# ---------- the skin ----------
def field(P):
    Q = M3(P)
    q = np.stack([np.abs(Q[..., 0]), Q[..., 1], Q[..., 2]], -1)
    d = ellipsoid(q, (0, 0.236, -0.125), (0.124, 0.122, 0.140))
    d = smin(d, ellipsoid(q, (0, 0.226, -0.01), (0.112, 0.106, 0.130)), 0.05)
    d = smin(d, ellipsoid(q, (0, 0.246, 0.085), (0.126, 0.138, 0.108)), 0.05)
    d = smin(d, capsule(q, (0, 0.300, 0.105), (0, 0.375, 0.150), 0.090, 0.085), 0.04)
    # legs and paws
    d = smin(d, capsule(q, (0.066, 0.190, 0.105), (0.066, 0.045, 0.106), 0.047, 0.036), 0.03)
    d = smin(d, ellipsoid(q, (0.080, 0.165, -0.138), (0.056, 0.092, 0.090)), 0.03)
    d = smin(d, capsule(q, (0.080, 0.120, -0.150), (0.079, 0.045, -0.142), 0.042, 0.035), 0.03)
    for x, z in ((0.067, 0.128), (0.079, -0.118)):
        paw = ellipsoid(q, (x, 0.029, z), (0.043, 0.031, 0.055))
        for k in (-1, 0, 1):
            paw = smin(paw, ellipsoid(q, (x + 0.0235 * k, 0.020, z + 0.040 - 0.006 * abs(k)), (0.0150, 0.0185, 0.0200)), 0.006)
        d = smin(d, paw, 0.012)
    d = smax(d, -q[..., 1], 0.004)
    # the head: wide, round, flat-faced
    h = ellipsoid(q, (0, 0.425, 0.170), (0.146, 0.118, 0.112))
    h = smin(h, ellipsoid(q, (0.088, 0.388, 0.190), (0.066, 0.056, 0.058)), 0.030)
    h = smin(h, ellipsoid(q, (0, 0.474, 0.166), (0.100, 0.070, 0.090)), 0.04)
    h = smin(h, ellipsoid(q, (0.0225, 0.3795, 0.2745), (0.0300, 0.0235, 0.0270)), 0.009)
    h = smin(h, ellipsoid(q, (0, 0.3570, 0.2640), (0.0260, 0.0175, 0.0220)), 0.009)
    h = smin(h, ellipsoid(q, (0, 0.4030, 0.2800), (0.0170, 0.0170, 0.0170)), 0.018)
    h = smin(h, ellipsoid(q, (0.055, 0.474, 0.225), (0.045, 0.024, 0.040)), 0.030)       # brow
    d = smin(d, h, 0.020)
    return smax(d, -(length(q - EYE) - ER * 1.110), 0.007)


vox = 0.0055 if QUICK else 0.0036
bv, bf = S.mesh_sdf(field, B3((-0.19, -0.01, 0.32)) , B3((0.19, 0.58, -0.30)), vox)
bsurf = S.Surface(bv, S.tris(S.new_mesh('body', bv, bf)))
body = bpy.data.objects['body']
bn = S.normals(body)

def tail_r(y):
    return np.interp(y, [0.225, 0.262, 0.29, 0.38, 0.48, 0.56, 0.62, 0.655], [0.004, 0.034, 0.044, 0.062, 0.070, 0.062, 0.040, 0.010])
nt, mt = 12, 12
ty = np.linspace(0.225, 0.655, nt)
tv = np.array([[tail_r(y) * math.sin(a), y, -0.26 + tail_r(y) * math.cos(a)] for y in ty for a in np.linspace(0, 2 * math.pi, mt, endpoint=False)])
tf = np.array([(j * mt + i, j * mt + (i + 1) % mt, (j + 1) * mt + (i + 1) % mt, (j + 1) * mt + i) for j in range(nt - 1) for i in range(mt)])


# ---------- weights: model-space points -> bones ----------
def w_tail(v):
    a = np.zeros((len(v), len(BONES)))
    k = np.clip((v[:, 1] - 0.275) / 0.075, 0, 4)
    i = np.minimum(k.astype(int), 3)
    f = sstep(0.5, 1.0, k - i) * 0.5 + sstep(0.0, 0.5, k - i) * 0.5
    for j in range(4):
        m = i == j
        a[m, BI['t%d' % j]] = 1 - f[m]
        a[m, BI['t%d' % (j + 1)]] = f[m]
    h = sstep(0.285, 0.245, v[:, 1])
    a *= (1 - h)[:, None]
    a[:, BI['hips']] += h
    return a


def w_body(v):
    x, y, z = v.T
    a = np.zeros((len(v), len(BONES)))
    c = sstep(-0.085, 0.055, z)
    a[:, BI['hips']], a[:, BI['chest']] = 1 - c, c
    t = (v - [0, 0.335, 0.125]) @ np.array([0, 0.86, 0.51])
    h = sstep(-0.030, 0.030, t) * sstep(-0.02, 0.06, z)
    for b in ('hips', 'chest'):
        a[:, BI[b]] *= 1 - h
    a[:, BI['hc']] = h
    for s, sg in (('L', 1), ('R', -1)):
        for l, (px, pz, top, r) in {'f': (0.066, 0.108, 0.205, 0.062), 'h': (0.080, -0.135, 0.225, 0.085)}.items():
            d = np.sqrt((x * sg - px) ** 2 + (z - pz) ** 2)
            up = sstep(top, top - 0.085, y) * sstep(r + 0.022, r - 0.022, d) * sstep(-0.004, 0.030, x * sg)
            up = np.maximum(up, sstep(0.10, 0.06, y) * (x * sg > 0) * (np.abs(z - pz) < 0.12))
            lo = sstep(0.120, 0.072, y) * up
            a *= (1 - up)[:, None]
            a[:, BI[l + s]] += up - lo
            a[:, BI[l + s + '1']] += lo
    return a


only = lambda b: (lambda v: np.eye(len(BONES))[BI[b]][None].repeat(len(v), 0))


# ---------- colour ----------
def paint(v, n=None):
    """Cream, with points: mask, paws, tail plume (the ears bring their own)."""
    x, y, z = v.T
    ax = np.abs(x)
    c = np.tile(CREAM, (len(v), 1))
    mix = lambda col, a: c.__iadd__((col - c) * np.clip(a, 0, 1)[:, None])
    head = sstep(0.31, 0.35, y) * sstep(0.10, 0.17, z)
    mask = np.exp(-((ax / 0.074) ** 2 + ((y - 0.402) / 0.052) ** 2)) * sstep(0.235, 0.270, z) * head
    mix(POINT, 0.92 * mask)
    mix(DARK, 0.55 * np.exp(-((ax / 0.030) ** 2 + ((y - 0.398) / 0.026) ** 2)) * head * sstep(0.26, 0.285, z))
    de = np.abs(length(np.stack([ax, y, z], 1) - EYE) - ER * 1.110)
    near = sstep(0.0050, 0.0010, de) * head * (z > 0.24)
    mix(POINT, 0.38 * sstep(0.022, 0.004, de) * head * sstep(0.235, 0.262, z))
    mix(hexl('#33241f'), 0.95 * near)
    body_ = z > -0.2
    mix(POINT, 0.92 * sstep(0.095, 0.022, y) * body_)
    mix(DARK, 0.30 * sstep(0.045, 0.012, y) * body_)
    t = sstep(-0.20, -0.215, z)
    mix(POINT, t * sstep(0.31, 0.57, y) * 0.92)
    mix(DARK, t * sstep(0.48, 0.64, y) * 0.45)
    mix(SHADE, 0.35 * sstep(0.24, 0.13, y) * (1 - t) * (1 - head))
    return c


# ---------- fur: locks combed along the skin ----------
LOCKS = []


def lock(p0, d, ln, w, t=None, lift=0.010, flare=0.012, surf=None, tag='body', n=4, bend=(0, 0, 0)):
    """From the skin nearest to p0 along d; the tip leaves the skin. w: half width."""
    s = surf or bsurf
    t = t or w * 0.42
    ln, w = ln * rng.uniform(0.9, 1.12), w * rng.uniform(0.9, 1.1)
    p, d = np.asarray(p0, float), unit(np.asarray(d, float) + rng.normal(0, 0.06, 3))
    path, up = [], []
    for i in range(n):
        x = i / (n - 1)
        h = s.b.find_nearest(B3(p).tolist())
        q, nr = M3(np.array(h[0])), M3(np.array(h[1]))
        path.append(q + nr * (-0.009 + lift * math.sin(math.pi * min(1, 0.15 + 0.7 * x)) + 0.009 * min(1, 4 * x) + flare * x ** 2))
        up.append(nr)
        d = unit(d + np.asarray(bend) / n)
        g = unit(d - nr * (d @ nr) + nr * 0.12)
        p = q + g * ln / (n - 1)
    prof = lambda x: w * (0.30 + 0.70 * float(sstep(0, 0.35, x))) * (1 if x < 0.35 else max(0.03, 1 - ((x - 0.35) / 0.65) ** 1.35))
    th = lambda x: t * (0.6 + 0.4 * float(sstep(0, 0.3, x))) * (1 if x < 0.5 else max(0.05, 1 - ((x - 0.5) / 0.5) ** 1.6))
    v, f, a = S.sweep(np.array(path), np.array(up), prof, th, 4, open_back=True)
    LOCKS.append((v, f, a, tag))


def both(p, d, *a, **k):
    lock(p, d, *a, **k)
    b = k.get('bend', (0, 0, 0))
    k['bend'] = (-b[0], b[1], b[2])
    lock((-p[0], p[1], p[2]), (-d[0], d[1], d[2]), *a, **k)


# tail first (its own surface): a plume, tips out
tt = np.concatenate([tf[:, :3], tf[:, [0, 2, 3]]])
tsurf = S.Surface(B3(tv), tt)
tn = B3(unit((tv - [0, 0, -0.26]) * [1, 0, 1] + [0, 0.004, 0]))
for j, y in enumerate((0.262, 0.315, 0.37, 0.425, 0.48, 0.535)):
    m = 8
    for i in range(m):
        a = 2 * math.pi * (i + 0.5 * (j % 2)) / m
        r = float(tail_r(y))
        lock((r * math.sin(a), y, -0.26 + r * math.cos(a)), (0, 1, 0), 0.135, 0.027, lift=0.006, flare=0.030 - 0.028 * float(sstep(0.36, 0.54, y)), surf=tsurf, tag='tail')
for i in range(6):
    a = 2 * math.pi * i / 6
    lock((0.044 * math.sin(a), 0.590, -0.26 + 0.044 * math.cos(a)), (0, 1, 0), 0.090, 0.024, lift=0.005, flare=-0.004, surf=tsurf, tag='tail')
# back, flanks and rump: combed back and down, each row over the next
for j, z in enumerate((-0.215, -0.165, -0.115, -0.065, -0.015, 0.035)):
    m = 9
    for i in range(m):
        a = math.radians(-118 + 236 * (i + 0.5 * (j % 2)) / (m - 0.5))
        lock((0.15 * math.sin(a), 0.235 + 0.15 * math.cos(a), z), (0.20 * math.sin(a), -0.95 * abs(math.sin(a)), -1), 0.115, 0.028, lift=0.005, flare=0.013)
for i in range(7):          # behind, under the tail
    a = -0.9 + 1.8 * i / 6
    lock((0.10 * math.sin(a), 0.235, -0.30), (0.4 * math.sin(a), -1, -0.1), 0.095, 0.026, lift=0.005, flare=0.012)
# belly fringe
for z in (0.045, 0.005, -0.035, -0.075):
    both((0.092, 0.175, z), (0.06, -1, -0.40), 0.080, 0.022, lift=0.003, flare=0.012)
# haunch "trousers" and the feathers behind the front legs
for x, y, z in ((0.12, 0.190, -0.13), (0.125, 0.160, -0.170), (0.10, 0.175, -0.215), (0.050, 0.160, -0.235), (0.105, 0.130, -0.205)):
    both((x, y, z), (0.03, -1, -0.40), 0.082, 0.024, lift=0.004, flare=0.009)
for y in (0.175, 0.135):
    both((0.100, y, 0.080), (0.06, -1, -0.45), 0.065, 0.019, lift=0.003, flare=0.009)
# the bib and the ruff: long, falling over each other
for j, (y, rx, rz, z0, ln, w, m, amax) in enumerate(((0.200, 0.115, 0.115, 0.095, 0.085, 0.025, 8, 1.15), (0.245, 0.125, 0.115, 0.090, 0.110, 0.029, 11, 1.6), (0.290, 0.118, 0.110, 0.095, 0.125, 0.031, 12, 1.9), (0.330, 0.105, 0.100, 0.105, 0.120, 0.031, 12, 2.0))):
    for i in range(m):
        a = -amax + 2 * amax * (i + 0.5 * (j % 2)) / (m - 0.5)
        lock((rx * math.sin(a), y, z0 + rz * math.cos(a)), (0.22 * math.sin(a), -1, 0.14 * math.cos(a) - 0.30 * (math.cos(a) < 0)), ln, w, lift=0.008, flare=0.020)
for j, y in enumerate((0.335, 0.385)):          # the nape
    for i in range(6):
        a = math.radians(122 + 116 * (i + 0.5 * j) / 5.5)
        lock((0.105 * math.sin(a), y, 0.130 + 0.085 * math.cos(a)), (0.3 * math.sin(a), -0.8, -0.6), 0.110, 0.031, lift=0.006, flare=0.013)
# cheeks: fans out and down
for y, z, dx, dy, dz, ln in ((0.440, 0.165, 0.40, -0.75, -0.62, 0.070), (0.425, 0.195, 0.55, -0.75, -0.40, 0.078), (0.400, 0.215, 0.62, -0.80, -0.20, 0.080), (0.375, 0.230, 0.52, -0.95, -0.05, 0.074), (0.355, 0.235, 0.30, -1.0, 0.02, 0.060)):
    both((0.128, y, z), (dx, dy, dz), ln, 0.020, lift=0.005, flare=0.024)
for i in range(9):          # under the chin, moving with the head: closes the bib when she looks up
    a = -1.25 + 2.5 * i / 8
    lock((0.095 * math.sin(a), 0.350, 0.155 + 0.085 * math.cos(a)), (0.15 * math.sin(a), -1, 0.05 * math.cos(a)), 0.085, 0.024, lift=0.003, flare=0.012, tag='chin')
# between the ears and down the back of the head
for i, x in enumerate((-0.034, -0.012, 0.012, 0.034)):
    lock((x, 0.530, 0.205), (x * 3, 0.15, -1), 0.100, 0.019, t=0.005, lift=0.002, flare=0.016)
for j, (y, z) in enumerate(((0.440, 0.065), (0.500, 0.095))):
    for x in (-0.108, -0.065, -0.022, 0.022, 0.065, 0.108):
        lock((x + 0.012 * j, y, z), (x * 1.2, -1, -0.35), 0.100, 0.029, lift=0.006, flare=0.012)

def tri(f):
    f = np.asarray(f)
    if f.shape[1] == 3:
        return f
    q = f[f[:, 3] >= 0]
    return np.concatenate([f[:, :3], q[:, [0, 2, 3]]])


def vnormals(v, t):
    n = np.zeros_like(v)
    c = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    for k in range(3):
        np.add.at(n, t[:, k], c)
    return unit(n)


# ---------- ears, lids, nose, mouth, whiskers ----------
PARTS = []       # (v model, f, rgb, weight rule, normals or None, [hi, lo] triangle targets or None)


def ear(sg, inner):
    """A small rounded triangle, hollow at the front, leaning out."""
    tip = np.array([0.036, 0.088, -0.004])
    ax = unit(tip)
    side = unit(np.cross(ax, [0, 0, 1.0]))
    fw = np.cross(side, ax)
    V, F = [], []
    m, k = (9, 6)
    for j in range(k):
        t = j / (k - 1)
        wd = 0.050 * (1 - t ** 1.7) * (1 - 0.05 * t) + 0.004
        for i in range(m):
            a = math.pi * i / (m - 1)
            dep = (-0.026 if not inner else -0.014) * (1 - t ** 2) - 0.002
            sc = 1.0 if not inner else 0.86
            c = tip * t * (1.0 if not inner else 0.94) + [0, -0.018 * (1 - t), 0]
            V.append(c + side * math.cos(a) * wd * sc + fw * (math.sin(a) * dep + (0.006 if not inner else 0.004)))
    V = np.array(V)
    for j in range(k - 1):
        for i in range(m - 1):
            q = (j * m + i, j * m + i + 1, (j + 1) * m + i + 1, (j + 1) * m + i)
            F.append(q if inner else q[::-1])
    F = np.array(F)
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]).sum(0)
    if (n @ fw > 0) != inner:
        F = F[:, ::-1]
    t = np.repeat(np.linspace(0, 1, k), m)
    e = np.abs(np.tile(np.linspace(-1, 1, m), k))
    if inner:
        rgb = PINK + (hexl('#b9857a') - PINK) * (0.7 * sstep(0.3, 0.0, t) + 0.5 * sstep(0.7, 1, e))[:, None]
    else:
        rgb = POINT + (DARK - POINT) * sstep(0.1, 0.9, t)[:, None]
    V = (V + EAR) * [sg, 1, 1]
    if sg < 0:
        F = F[:, ::-1]
    return V, F, rgb


for s, sg in (('L', 1), ('R', -1)):
    for inner in (False, True):
        PARTS.append((*ear(sg, inner), only('ear' + s), None))
    # lids: half shells hinged on the eye's centre, edge forward at 0; a dark thick rim
    for up in (1, -1):
        V, F = [], []
        na, ne = 11, 6
        for j in range(ne):
            el = [0, 8, 24, 62, 100, 137][j]
            r = ER * (1.070 if j else 1.092)
            for i in range(na):
                az = math.radians(-98 + 196 * i / (na - 1))
                e = math.radians(el) * up
                V.append(EYE + r * np.array([math.sin(az) * math.cos(e), math.sin(e), math.cos(az) * math.cos(e)]))
        for j in range(ne - 1):
            for i in range(na - 1):
                q = (j * na + i, j * na + i + 1, (j + 1) * na + i + 1, (j + 1) * na + i)
                F.append(q if up > 0 else q[::-1])
        j = np.repeat(np.arange(ne), na)
        rgb = np.where((j <= (up > 0))[:, None], hexl('#2a1c18'), np.where((j == 2)[:, None], POINT * 0.8 + CREAM * 0.1 if up > 0 else POINT, (POINT * 0.55 + CREAM * 0.45 if up > 0 else POINT * 0.4 + CREAM * 0.6)))
        F = np.array(F)
        PARTS.append((np.array(V) * [sg, 1, 1], F if sg > 0 else F[:, ::-1], rgb, only('lid' + 'UD'[up < 0] + s), None))
    # whiskers
    for k in range(3):
        p = np.array([0.036, 0.384 - 0.007 * k, 0.290])
        d = unit(np.array([1, 0.26 - 0.20 * k, 0.05]))
        pa = np.array([p + d * 0.105 * x - np.array([0, 0.020 * x * x, 0.030 * x * x]) for x in np.linspace(0, 1, 4)])
        v, f, a = S.sweep(pa, np.tile([0, 1, 0.2], (4, 1)), lambda x: 0.0013 * (1 - 0.8 * x), lambda x: 0.0013 * (1 - 0.8 * x), 3)
        f = np.concatenate([f[f[:, 3] >= 0]])
        PARTS.append((v * [sg, 1, 1], f if sg > 0 else f[:, ::-1], np.tile(hexl('#ffffff'), (len(v), 1)), only('hc'), None))


def blob(c, r, col, rule, seg=8, ring=5):
    v = [[0, 1, 0]] + [[math.sin(math.pi * j / ring) * math.sin(2 * math.pi * i / seg), math.cos(math.pi * j / ring), math.sin(math.pi * j / ring) * math.cos(2 * math.pi * i / seg)] for j in range(1, ring) for i in range(seg)] + [[0, -1, 0]]
    v = np.array(v)
    f = [(0, 1 + i, 1 + (i + 1) % seg, -1) for i in range(seg)] + [(1 + (j * seg) + i, 1 + (j + 1) * seg + i, 1 + (j + 1) * seg + (i + 1) % seg, 1 + j * seg + (i + 1) % seg) for j in range(ring - 2) for i in range(seg)]
    f += [(1 + (ring - 2) * seg + i, len(v) - 1, 1 + (ring - 2) * seg + (i + 1) % seg, -1) for i in range(seg)]
    if callable(r):
        v2 = r(v)
    else:
        v2 = v * r
    PARTS.append((v2 + c, np.array(f), np.tile(hexl(col), (len(v), 1)), rule, None))


# nose: a soft pink heart-triangle; the mouth line; an open mouth on the jaw bone (js scales it)
blob(np.array([0, 0.4035, 0.2965]), lambda v: v * np.stack([0.0135 * (0.62 + 0.38 * sstep(-0.7, 0.5, v[:, 1])), np.full(len(v), 0.0088), np.full(len(v), 0.0072)], 1), '#e88d8b', only('hc'))
fr = lambda x, y: next(M3(np.array(h[0])) for h in [bsurf.b.ray_cast(B3([x, y, 0.6]).tolist(), B3([0, 0, -1.0]).tolist())])
for sg in (1, -1):
    pa = np.array([fr(sg * x, y) + [0, 0, 0.0008] for x, y in ((0.0005, 0.3935), (0.0010, 0.3800), (0.0080, 0.3672), (0.0190, 0.3640), (0.0290, 0.3700))])
    v, f, a = S.sweep(pa, np.tile([0, 0, 1.0], (5, 1)), lambda x: 0.0020 * (1 - 0.6 * x), lambda x: 0.0016, 4, open_back=True)
    PARTS.append((v, f, np.tile(hexl('#3a2620'), (len(v), 1)), only('hc'), None))
mz = float(fr(0, 0.360)[2])
blob(np.array([0, 0.360, mz - 0.0010]), (0.0165, 0.0140, 0.0050), '#3a1418', only('jaw'))
blob(np.array([0, 0.3555, mz + 0.0016]), (0.0110, 0.0085, 0.0042), '#e8757f', only('jaw'))


# ---------- assemble ----------
rig = S.armature('cat', BONES, {k: B3(v) for k, v in JT.items()})
mat = S.material('fur', 0.9, 0.2)
counts = {}
for l, (nb, nl) in enumerate(((2150, 0), (1010, 1370))):
    gs = []
    q = body.copy()
    q.data = body.data.copy()
    bpy.context.scene.collection.objects.link(q)
    v0 = M3(bv)
    ax = np.stack([np.abs(v0[:, 0]), v0[:, 1], v0[:, 2]], 1)
    prot = np.maximum.reduce([0.85 * sstep(0.020, 0.004, np.abs(length(ax - EYE) - ER * 1.110)) * sstep(0.24, 0.26, v0[:, 2]), 0.55 * sstep(0.26, 0.28, v0[:, 2]), 0.5 * sstep(0.055, 0.035, v0[:, 1])])
    S.decimate(q, nb, prot)
    v, t = S.co(q), S.tris(q)
    nr = bsurf.near(v)
    n = bsurf.read(nr, bn)
    bpy.data.objects.remove(q)
    m = M3(v)
    gs.append(dict(v=m, t=t, n=M3(n), w=w_body(m), c=paint(m), uv=np.zeros((len(m), 2)), s=np.ones(len(m))))
    ft = tri(tf)
    gs.append(dict(v=tv, t=ft if l == 0 else ft, n=unit((tv - [0, 0, -0.26]) * [1, 0.0, 1] + [0, 0.02, 0]), w=w_tail(tv), c=paint(tv), uv=np.zeros((len(tv), 2)), s=np.ones(len(tv))))
    # the locks take the skin's weights where they lie and lean their normals towards it: soft fur, not scales
    for tag, sf, sn, rule in (('body', bsurf, bn, w_body), ('chin', bsurf, bn, only('hc')), ('tail', tsurf, tn, w_tail)):
        parts = [x for x in LOCKS if x[3] == tag]
        if l:
            parts = [x for i, x in enumerate(parts)]
        v, f, _ = S.merge([x[:2] for x in parts])
        a = np.concatenate([x[2] for x in parts])
        tone = np.concatenate([np.full(len(x[0]), rng.uniform(0.965, 1.025)) for x in parts])
        own = np.concatenate([np.full(len(x[0]), i) for i, x in enumerate(parts)])
        # facing out
        ln_ = vnormals(B3(v), tri(f))
        near = sf.near(B3(v))
        base = sf.read(near, sn)
        k = 0
        F = []
        for x in parts:
            nn = len(x[0])
            fl = (ln_[k:k + nn] * base[k:k + nn]).sum() < 0
            g = tri(x[1]) + k
            F.append(g[:, ::-1] if fl else g)
            k += nn
        t = np.concatenate(F)
        if l:
            o2 = S.new_mesh('lk2', B3(v), t)
            full = S.Surface(B3(v), t)
            S.decimate(o2, nl * len(parts) // len(LOCKS))
            p2, t = S.co(o2), S.tris(o2)
            nr = full.near(p2)
            a, tone, v, own = full.read(nr, a), full.read(nr, tone), M3(p2), own[nr[0][:, 0]]
            near = sf.near(p2)
            base = sf.read(near, sn)
        n = unit(vnormals(B3(v), t) * 0.32 + unit(base) * 0.68)
        root = M3(sf.read(near, sf.v))
        ww = rule(root if tag != 'tail' else v * [0, 1, 0] + [0, 0, -0.26])
        if tag == 'body':          # the ruff: one weight per lock, or it tears between head and chest
            for i in np.unique(own):
                m_ = own == i
                if root[m_, 1].max() > 0.29:
                    ww[m_] = ww[m_].mean(0)
        c = paint(root if tag != 'tail' else v) * ((0.90 + 0.12 * sstep(0.0, 0.8, a[:, 0])) * tone)[:, None]
        # the mask, eyes and paws are painted on the skin: a lock never carries the eyeliner
        gs.append(dict(v=v, t=t, n=M3(n), w=ww, c=c, uv=np.c_[a[:, 1], a[:, 0]], s=np.ones(len(v))))
    for v, f, rgb, rule, _ in PARTS:
        t = tri(f)
        gs.append(dict(v=v, t=t, n=vnormals(v, t), w=rule(v), c=rgb, uv=np.zeros((len(v), 2)), s=np.zeros(len(v))))
    for o in list(bpy.data.objects):
        if o.name.split('.')[0] in ('lk', 'lk2', 'lk3', 'tl', 'pt'):
            bpy.data.objects.remove(o)
    cat = lambda key: np.concatenate([g[key] for g in gs])
    k, T = 0, []
    for g in gs:
        T.append(g['t'] + k)
        k += len(g['v'])
    V, T = B3(cat('v')), np.concatenate(T)
    o = S.static_mesh('fur' + ('_lod1' if l else ''), V, T, cat('uv'), None, mat)
    A = np.clip(S.ao([o], [o], 0.07, 16 if QUICK else 72)[0], 0, 1)
    A = S.relax(o, A, 1, 0.5)
    k = (0.60 * np.clip((1 - A) * 1.1, 0, 1) ** 1.3 * np.where(cat('s') > 0, 1, 0.35))[:, None]
    S.set_color(o, cat('c') * (1 - k + k * np.array([0.50, 0.36, 0.27])))
    o.data.normals_split_custom_set_from_vertices(B3(unit(cat('n'))).tolist())
    S.skin(o, cat('w'), BI, rig)
    counts[o.name] = len(T)
    v, f, uv = S.eyeballs(B3(EYE), ER, 16 if not l else 12, 6 if not l else 4, 4)
    e = S.static_mesh('eyes' + ('_lod1' if l else ''), v, f, uv, rig, S.material('eye', 0.1, color=(0.7, 0.8, 0.9)))
    counts[e.name] = len(S.tris(e))

# ---------- wardrobe: a bow and a bell on the bib ----------
PARTS.clear()
at = fr(0, 0.330) + [0, -0.004, 0.030]
red = [hexl('#ff8fb1'), hexl('#d9567f')]


def bow(P):
    q = M3(P) - at
    x = np.abs(q[..., 0])
    loop = ellipsoid(np.stack([x, q[..., 1], q[..., 2]], -1), (0.034, 0.004, 0.002), (0.034, 0.024 * 1, 0.0125))
    loop = loop - 0.004 * np.clip((x - 0.02) / 0.04, 0, 1)
    d = smin(loop, ellipsoid(np.stack([x, q[..., 1], q[..., 2]], -1), (0, 0, 0.005), (0.0125, 0.0135, 0.0125)), 0.003)
    tl = capsule(np.stack([x, q[..., 1], q[..., 2]], -1), (0.006, -0.010, 0.002), (0.022, -0.042, 0.004), 0.007, 0.011)
    tl = np.maximum(tl, np.abs(q[..., 2] - 0.003) - 0.004)
    return smin(d, tl, 0.003)


v, f = S.mesh_sdf(bow, B3(at + [-0.085, -0.075, 0.03]), B3(at + [0.085, 0.045, -0.03]), 0.0024)
o = S.new_mesh('b', v, f)
S.decimate(o, 420)
v, t = S.co(o), S.tris(o)
q = M3(v) - at
k = sstep(0.030, 0.010, np.abs(q[:, 0])) * sstep(0.0125, 0.0145, np.abs(q[:, 0]) + np.abs(q[:, 1]) * 0.3)
S.static_mesh('bow', v, t, None, rig, S.material('bow', 0.6), red[0] + (red[1] - red[0]) * k[:, None])
bpy.data.objects.remove(o)
at2 = fr(0, 0.330) + [0, -0.034, 0.030]


def bell(P):
    q = M3(P) - at2
    d = length(q) - 0.0215
    d = np.minimum(d, length(np.stack([np.sqrt(q[..., 0] ** 2 + q[..., 2] ** 2) - 0.0215, q[..., 1]], -1)) - 0.0027)
    d = np.minimum(d, length(np.stack([np.sqrt(q[..., 0] ** 2 + (q[..., 1] - 0.0245) ** 2) - 0.0060, q[..., 2]], -1)) - 0.0022)
    slot = np.maximum(np.abs(q[..., 0]) - 0.0020, np.maximum(q[..., 1] + 0.004, -q[..., 1] - 0.024))
    return smax(d, -slot, 0.001)


v, f = S.mesh_sdf(bell, B3(at2 + [-0.03, -0.03, 0.03]), B3(at2 + [0.03, 0.04, -0.03]), 0.0013)
o = S.new_mesh('b', v, f)
S.decimate(o, 420)
v, t = S.co(o), S.tris(o)
q = M3(v) - at2
S.static_mesh('bell', v, t, None, rig, S.material('bell', 0.25), np.where(((np.abs(q[:, 0]) < 0.0028) & (q[:, 1] < -0.003))[:, None], hexl('#6b4a12'), hexl('#ffc93a')))
bpy.data.objects.remove(o)
bpy.data.objects.remove(body)
print('TRIS', counts, 'locks', len(LOCKS), 'bones', len(BONES))
bpy.ops.wm.save_as_mainfile(filepath=WORK + '/cat.blend')
S.export(WORK + '/cat.glb')
print('done')
