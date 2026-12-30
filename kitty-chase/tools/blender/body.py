"""Faris from the neck down, in metres: remapped MakeHuman hands, sculpted limbs, clothes, shoes and everything he can wear.
Every cloth part is (name, wardrobe part, colour slot, verts, faces, weight rule). Slots and parts are listed in SLOT / PART (js/faris.js has the same)."""
import math
import numpy as np
import openvdb as vdb
import sculpt as S
from sculpt import sstep, smin, smax, length, capsule, ellipsoid, rbox, loft_z, spline, polyline

SLOT = dict(shirt=0, trim=1, shorts=2, shortsTrim=3, sock=4, shoe=5, accent=6, sole=7, lace=8, pack=9, packTrim=10, cap=11, cape=12, num=13, shades=14, hair=15, patch=16, patch2=17, lens=18)
PART = dict(base=0, cap=1, cape=2, pack=3, num=4, rocket=5, dino=6, shades=7, hairTop=8)

# joints (his left side); the arms rest 35 degrees from vertical
A0 = math.radians(35)
ARM = np.array([math.sin(A0), 0.0, -math.cos(A0)])
J = dict(hips=(0, 0, 0.415), spine=(0, 0.004, 0.475), chest=(0, 0.006, 0.585), neck=(0, 0.010, 0.728), head=(0, 0.004, 0.770), clav=(0.028, 0.006, 0.692), arm=(0.094, 0.008, 0.686),
         leg=(0.056, 0, 0.415), knee=(0.059, 0, 0.245), foot=(0.062, 0, 0.075), toe=(0.063, -0.060, 0.022))
J = {k: np.array(v, float) for k, v in J.items()}
UP, FORE, HAND = 0.138, 0.124, 0.114
J['elbow'] = J['arm'] + ARM * UP
J['hand'] = J['elbow'] + ARM * FORE
HEAD_AT = np.array([0, -0.092, 0.888])      # where the head's own origin (between the eyes) sits
MED = np.array([-math.cos(A0), 0, -math.sin(A0)])   # towards the body, square to the arm: the way the palm faces
FWD = np.array([0, -1.0, 0])

FINGERS = {'finger2': 'f0', 'finger3': 'f1', 'finger4': 'f1', 'finger5': 'f2', 'finger1': 'th'}


def hand_mesh(base):
    """His left MakeHuman hand, moved onto the rest arm: verts, tris, per-bone weights, finger joints."""
    c, W, jn = base['co'].astype(float), base['weights'], base['joints']
    names = ['wrist.L'] + [k for k in W if k.startswith(('metacarpal', 'finger')) and k.endswith('.L')]
    n = len(c)
    tot = np.zeros(n)
    bones = {}
    for k in names:
        i, w = W[k][:, 0].astype(int), W[k][:, 1]
        tot[i] += w
        b = 'hand'
        if k.startswith('finger'):
            f, seg = k[:7], int(k[8])
            b = FINGERS[f] + ('a' if (seg == 1 or f == 'finger5') else 'b')
            if f == 'finger1':
                b = 'tha' if seg <= 2 else 'thb'
            if f == 'finger5':
                b = 'f2a' if seg == 1 else 'f2b'
        bones.setdefault(b, np.zeros(n))[i] += w
    use = tot > 0.35
    F = base['faces']
    F = F[np.where(F >= 0, use[F], True).all(1)]
    ids = np.unique(F[F >= 0])
    re = -np.ones(n, int)
    re[ids] = np.arange(len(ids))
    F = np.where(F >= 0, re[F], -1)
    Wj = jn['l-hand']
    I, M_, P = jn['l-finger-2-1'], jn['l-finger-3-1'], jn['l-finger-5-1']
    along = (I + M_ + P) / 3 - Wj
    along /= np.linalg.norm(along)
    fwd = I - P
    fwd -= along * (fwd @ along)
    fwd /= np.linalg.norm(fwd)
    med = np.cross(along, fwd)
    tip = c[ids][:, :]
    if med @ (jn['l-finger-1-4'] - Wj) < -10:
        med = -med
    size = ((c[ids] - Wj) @ along).max()
    k = HAND / size
    B0, B1 = np.stack([along, fwd, med], 1), np.stack([ARM, FWD, np.cross(ARM, FWD)], 1)
    R = B1 @ B0.T
    def T(p):
        q = (np.atleast_2d(p) - Wj) @ R.T * k
        # chubbier: thicker across the palm's normal, a little wider
        nrm = np.cross(ARM, FWD)
        q = q + np.outer(q @ nrm, nrm) * 0.24 + np.outer(q @ FWD, FWD) * 0.12
        return q + J['hand']
    fj = {'f0a': '2-1', 'f0b': '2-2', 'f1a': '3-1', 'f1b': '3-2', 'f2a': '5-1', 'f2b': '5-2', 'tha': '1-2', 'thb': '1-3'}
    joints = {b: T(jn['l-finger-' + j])[0] for b, j in fj.items()}
    wt = {b: w[ids] / np.maximum(tot[ids], 1e-6) for b, w in bones.items()}
    return T(c[ids]), F, wt, joints


def level_set(o, vox, half=6):
    """A closed mesh object as a sampled distance function."""
    t = S.tris(o)
    v = S.co(o).astype(np.float32)
    lo = v.min(0) - vox * (half + 3)
    hi = v.max(0) + vox * (half + 3)
    n = np.ceil((hi - lo) / vox).astype(int)
    g = vdb.FloatGrid.createLevelSetFromPolygons(((v - lo) / vox).astype(np.float32), triangles=t.astype(np.uint32), halfWidth=half)
    a = np.empty(n, np.float32)
    g.copyToArray(a)
    a *= vox

    def f(P):
        q = np.clip((P - lo) / vox, 0, n - 1.001)
        i = q.astype(int)
        w = q - i
        r = 0
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    r = r + a[i[..., 0] + dx, i[..., 1] + dy, i[..., 2] + dz] * np.abs(1 - dx - w[..., 0]) * np.abs(1 - dy - w[..., 1]) * np.abs(1 - dz - w[..., 2])
        out = length(P - np.clip(P, lo, lo + (n - 1) * vox))
        return r + out
    return f


# ---------- the shirt's shape, shared by everything that lies on it ----------
RX = spline([(0.39, 0.112), (0.42, 0.108), (0.48, 0.103), (0.56, 0.099), (0.63, 0.098), (0.675, 0.088), (0.71, 0.062), (0.74, 0.050), (0.78, 0.046)])
RY = spline([(0.39, 0.091), (0.42, 0.090), (0.48, 0.086), (0.56, 0.078), (0.63, 0.072), (0.675, 0.063), (0.71, 0.050), (0.74, 0.046), (0.78, 0.044)])
CY = spline([(0.39, 0.002), (0.48, -0.003), (0.56, -0.001), (0.63, 0.005), (0.70, 0.009), (0.78, 0.010)])


def torso(P):
    return loft_z(P, RX, RY, 0.0, CY, 2.35)


def arm_frame(P):
    q = P - J['arm']
    a = q @ ARM
    return a, np.sqrt(np.maximum((q * q).sum(-1) - a * a, 0))


def sleeve(P, r0=0.047, r1=0.050):
    a, r = arm_frame(P)
    return r - (r0 + (r1 - r0) * np.clip(a / 0.08, -0.4, 1.2)), a


SL = 0.079           # sleeve length along the arm
HEM = 0.400


def shirt_solid(P):
    X = P * np.array([1, 1, 1], np.float32)
    X = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1)
    d = torso(X)
    sh = capsule(X, (0.030, 0.008, 0.692), J['arm'] + [0, 0, -0.004], 0.041, 0.045)
    d = smin(d, sh, 0.030)
    s, a = sleeve(X)
    s = smax(s, -a - 0.02, 0.02)
    s = smax(s, a - SL, 0.006)
    d = smin(d, s, 0.026)
    # folds: ridges with a valley either side
    def fold(pts, w, amp):
        nonlocal d
        q, t = polyline(X, pts)
        e = np.sin(np.pi * np.clip(t * 0.92 + 0.04, 0, 1))
        d = d - 1.45 * amp * e * (np.exp(-(q / w) ** 2) - 0.6 * np.exp(-((q - 1.7 * w) / w) ** 2))
    y = lambda x, z, s: float(CY(z)) + s * float(RY(z)) * max(0.0, 1 - (abs(x) / float(RX(z))) ** 2.35) ** (1 / 2.35)
    for sd in (-1, 1):
        pt = lambda x, z: (x, y(x, z, sd), z)
        fold([pt(0.093, 0.632), pt(0.070, 0.612), pt(0.038, 0.600)], 0.0075, 0.0034)
        fold([pt(0.096, 0.606), pt(0.078, 0.580), pt(0.050, 0.560)], 0.008, 0.0032)
        fold([pt(0.099, 0.500), pt(0.070, 0.484), pt(0.030, 0.482)], 0.0085, 0.0034)
        fold([pt(0.101, 0.462), pt(0.066, 0.452), pt(0.012, 0.460)], 0.0085, 0.0030)
        fold([pt(0.100, 0.538), pt(0.080, 0.522), pt(0.058, 0.522)], 0.008, 0.0028)
    n = np.cross(ARM, FWD)
    for a0, sg in ((0.022, 1), (0.046, -1)):
        ring = [J['arm'] + ARM * (a0 + 0.010 * sg * math.sin(t)) + (FWD * math.sin(t) + n * math.cos(t)) * 0.0485 for t in np.linspace(-0.4, 3.0, 7)]
        fold(ring, 0.0065, 0.0030)
    return d, a


def shirt(P):
    d, a = shirt_solid(P)
    z = P[..., 2]
    X = np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1)
    core = d + 0.007
    d = smax(d, HEM - z, 0.006)
    # openings: hollow at the hem, the sleeves and the neck, so the cloth has an edge
    d = smax(d, -smax(core, z - (HEM + 0.030), 0.004), 0.004)
    s, _ = sleeve(X, 0.040, 0.043)
    d = smax(d, -smax(s, np.maximum(SL - 0.026 - a, a - SL - 0.02), 0.004), 0.004)
    nk = length((X - np.array([0, 0.008, 0]))[..., :2] / np.array([1.06, 1.0])) - 0.049
    slope = z - 0.722 - 0.12 * (P[..., 1] - 0.01)
    d = smax(d, slope, 0.004)
    d = smax(d, -np.maximum(nk, 0.700 - z), 0.004)
    # stitched hems
    for q in (np.abs(z - HEM - 0.013), np.where(arm_frame(X)[1] < 0.075, np.abs(a - SL + 0.012), 1.0)):
        d = d + 0.0011 * np.exp(-(q / 0.0013) ** 2)
    return d


def shirt_collar(P):
    t = np.linspace(0, 2 * math.pi, 25)
    ring = np.stack([0.0535 * np.sin(t), 0.008 - 0.051 * np.cos(t), 0.7215 - 0.0055 * np.cos(t)], 1)
    q, s = polyline(P, ring)
    e = P - np.array([0, 0.008, 0])
    return q - 0.0088 + 0.0006 * np.sin(s * 2 * math.pi * 46)


def leg_x(P):
    return np.stack([np.abs(P[..., 0]), P[..., 1], P[..., 2]], -1)


def shorts(P):
    X = leg_x(P)
    z = P[..., 2]
    hip = loft_z(X, spline([(0.34, 0.085), (0.385, 0.100), (0.42, 0.084), (0.46, 0.076)]), spline([(0.34, 0.070), (0.385, 0.079), (0.42, 0.060), (0.46, 0.052)]), 0.0, 0.0, 2.4)
    hip = smax(hip, z - 0.450, 0.01)
    hip = smax(hip, 0.345 - z, 0.03)
    rx = spline([(0.255, 0.0560), (0.30, 0.0530), (0.37, 0.0520), (0.42, 0.045), (0.45, 0.04)])
    ry = spline([(0.255, 0.0680), (0.30, 0.0660), (0.37, 0.0680), (0.42, 0.052), (0.45, 0.044)])
    lg = loft_z(X, rx, ry, spline([(0.255, 0.0605), (0.42, 0.052)]), -0.001, 2.15)
    lg = smax(lg, z - 0.45, 0.02)
    d = smin(hip, lg, 0.020)
    def fold(pts, w, amp):
        nonlocal d
        q, t = polyline(X, pts)
        e = np.sin(np.pi * np.clip(t * 0.92 + 0.04, 0, 1))
        d = d - amp * e * (np.exp(-(q / w) ** 2) - 0.6 * np.exp(-((q - 1.7 * w) / w) ** 2))
    for s in (-1, 1):
        fold([(0.012, s * 0.070, 0.352), (0.045, s * 0.070, 0.342), (0.090, s * 0.050, 0.352)], 0.0075, 0.0034)
        fold([(0.022, s * 0.064, 0.322), (0.060, s * 0.070, 0.308), (0.100, s * 0.040, 0.316)], 0.0075, 0.0030)
        fold([(0.100, s * 0.030, 0.290), (0.075, s * 0.062, 0.282)], 0.007, 0.0028)
    HZ = 0.262 + 0.02 * (P[..., 1])
    core = d + 0.007
    d = smax(d, HZ - z, 0.006)
    d = smax(d, -smax(core, z - 0.300, 0.004), 0.004)
    d = d + 0.0011 * np.exp(-((z - HZ - 0.013) / 0.0013) ** 2)
    # side seam and pocket
    q, _ = polyline(X, [(0.112, 0.0, 0.42), (0.116, 0.0, 0.265)])
    d = d + 0.0012 * np.exp(-(q / 0.0035) ** 2)
    q, _ = polyline(X, [(0.070, -0.072, 0.405), (0.090, -0.058, 0.385), (0.104, -0.030, 0.375)])
    return d + 0.0016 * np.exp(-(q / 0.0022) ** 2)


def leg(P):
    """His left leg from inside the shorts to inside the sock."""
    k, f = J['knee'], J['foot']
    d = capsule(P, (0.057, 0.0, 0.33), k + [0, -0.002, 0.004], 0.0435, 0.0355)
    d = smin(d, ellipsoid(P, k + [0, -0.010, 0.002], (0.030, 0.029, 0.028)), 0.018)
    d = smin(d, capsule(P, k + [0, 0.006, -0.030], (0.061, 0.007, 0.150), 0.0345, 0.0325), 0.022)
    d = smin(d, capsule(P, (0.061, 0.005, 0.150), f + [0, 0.002, 0.0], 0.0290, 0.0250), 0.022)
    return d


def sock(P):
    z = P[..., 2]
    r = spline([(0.05, 0.0270), (0.085, 0.0285), (0.110, 0.0320), (0.134, 0.0352)])(z)
    q = np.sqrt((P[..., 0] - 0.0615) ** 2 + (P[..., 1] - 0.0045) ** 2)
    ang = np.arctan2(P[..., 0] - 0.0615, P[..., 1])
    d = q - r - 0.0008 * np.cos(ang * 22) * sstep(0.09, 0.10, z)
    d = smax(d, z - 0.133, 0.006)
    d = smax(d, 0.045 - z, 0.004)
    # a second fold, like a child's sports sock
    return d - 0.0022 * np.exp(-((z - 0.092) / 0.006) ** 2)


# ---------- sneakers ----------
def _outline(P, grow=0.0):
    x, y = P[..., 0] - 0.063, P[..., 1]
    c = lambda cx, cy, r: np.sqrt((x - cx) ** 2 + (y - cy) ** 2) - r - grow
    d = smin(c(0.000, 0.026, 0.0305), c(0.003, -0.018, 0.0300), 0.03)
    d = smin(d, c(0.004, -0.058, 0.0375), 0.04)
    return smin(d, c(-0.001, -0.074, 0.0315), 0.03)


def shoe(P):
    z = P[..., 2]
    top = spline([(-0.115, 0.034), (-0.085, 0.048), (-0.055, 0.058), (-0.030, 0.074), (-0.012, 0.088), (0.02, 0.094), (0.06, 0.097)])(P[..., 1])
    d = _outline(P, 0.001) + (0.07 + 0.20 * sstep(0.0, -0.05, P[..., 1])) * np.maximum(z - 0.022, 0)
    d = smax(d, z - top, 0.022)
    d = smax(d, 0.012 - z, 0.004)
    # opening for the ankle
    hole = capsule(P, (0.0615, 0.006, 0.075), (0.0615, 0.008, 0.13), 0.0225, 0.0265)
    d = smax(d, -hole, 0.006)
    d = smin(d, _collar(P), 0.004)
    return d


def _collar(P):
    t = np.linspace(0, 2 * math.pi, 21)
    y = 0.006 - 0.034 * np.cos(t)
    ring = np.stack([0.0615 + 0.0300 * np.sin(t), y, 0.0875 + 0.16 * (y - 0.006) + 0.004 * np.cos(2 * t)], 1)
    return polyline(P, ring)[0] - 0.0062


def sole(P):
    z = P[..., 2]
    lift = 0.010 * sstep(-0.070, -0.108, P[..., 1])
    d = _outline(P, 0.0050 - 0.0016 * np.cos(np.clip((z - 0.011) / 0.011, -1, 1) * math.pi))
    d = smax(d, z - 0.0235 - lift * 0.6, 0.005)
    d = smax(d, lift - z, 0.005)
    return d + 0.0010 * np.exp(-((z - 0.0155 - lift * 0.5) / 0.0012) ** 2)


def shoe_accent(P):
    """Toe cap, heel tab and a stripe on each side: thin shells over the upper."""
    s = shoe(P) - 0.0026
    y, z = P[..., 1], P[..., 2]
    x = np.abs(P[..., 0] - 0.063)
    cap_ = np.maximum(s, y + 0.078 + 0.5 * np.maximum(0, z - 0.045))
    heel = np.maximum(s, np.maximum(0.040 - y, z - 0.076))
    a = polyline(np.stack([0 * x, y, z], -1), [(0, 0.022, 0.034), (0, -0.012, 0.040), (0, -0.034, 0.060)])[0] - 0.0062
    b = np.maximum(s, np.maximum(a, 0.018 - x))
    return smin(np.minimum(cap_, heel), b, 0.001)


def laces(P):
    d = None
    for i in range(4):
        y = -0.062 + i * 0.0125
        z = float(spline([(-0.085, 0.048), (-0.055, 0.058), (-0.030, 0.074), (-0.012, 0.088)])(y)) + 0.0002
        w = 0.0165
        pts = [(0.063 - w, y + 0.003, z - 0.0085), (0.063 - w * 0.5, y + 0.0005, z - 0.0015), (0.063, y, z + 0.0005), (0.063 + w * 0.5, y + 0.0005, z - 0.0015), (0.063 + w, y + 0.003, z - 0.0085)]
        q = polyline(P, pts)[0] - 0.0036
        d = q if d is None else np.minimum(d, q)
    for s in (-1, 1):       # the bow
        lp = [(0.063, -0.024, 0.081), (0.063 + s * 0.013, -0.030, 0.088), (0.063 + s * 0.021, -0.036, 0.079), (0.063 + s * 0.010, -0.031, 0.0755), (0.063, -0.024, 0.081)]
        d = np.minimum(d, polyline(P, lp)[0] - 0.0028)
    return smin(d, ellipsoid(P, (0.063, -0.026, 0.0815), (0.005, 0.004, 0.004)), 0.002)


# ---------- the wardrobe ----------
def back_y(x, z):
    return float(CY(z)) + float(RY(z)) * max(0.0, 1 - (abs(x) / float(RX(z))) ** 2.35) ** (1 / 2.35)


PK = np.array([0, 0.132, 0.590])


def pack(P):
    d = rbox(P, PK, (0.082, 0.045, 0.098), 0.034)
    d = smin(d, rbox(P, PK + [0, -0.006, 0.050], (0.076, 0.040, 0.058), 0.036), 0.02)
    # zip line over the top, a soft crease above the pocket
    q = np.abs(P[..., 1] - PK[1] - 0.012)
    d = d + 0.0018 * np.exp(-(q / 0.0022) ** 2) * sstep(PK[2] - 0.02, PK[2] + 0.02, P[..., 2])
    return d


def pack_pocket(P):
    d = rbox(P, PK + [0, 0.043, -0.036], (0.060, 0.020, 0.047), 0.017)
    for s in (-1, 1):
        d = np.minimum(d, rbox(P, PK + [s * 0.083, 0.0, -0.045], (0.012, 0.028, 0.038), 0.011))
    return d


def pack_trim(P):
    y = PK[1]
    d = rbox(P, PK + [0, 0.0605, 0.004], (0.050, 0.0035, 0.0042), 0.003)
    t = np.linspace(0, math.pi, 9)
    d = np.minimum(d, polyline(P, np.stack([0.022 * np.cos(t), 0 * t + y - 0.012, PK[2] + 0.106 + 0.020 * np.sin(t)], 1))[0] - 0.0048)
    return np.minimum(d, rbox(P, PK + [0.040, 0.066, -0.004], (0.0045, 0.0035, 0.011), 0.003))


def strap(s=1):
    """One shoulder strap as a swept band."""
    def f(x, z, off=0.004):
        return (x, float(CY(z)) - float(RY(z)) * max(0.0, 1 - (abs(x) / float(RX(z))) ** 2.35) ** (1 / 2.35) - off, z)
    pts = [(0.050, 0.092, 0.664), (0.054, 0.066, 0.712), (0.058, 0.020, 0.736), (0.061, -0.026, 0.722), f(0.063, 0.672, 0.007), f(0.068, 0.620, 0.006), f(0.080, 0.560, 0.006), (0.107, -0.018, 0.512), (0.106, 0.040, 0.500), (0.074, 0.098, 0.505)]
    p = S.curve(pts, 20)
    c = np.stack([np.zeros(20), np.full(20, 0.004), np.clip(p[:, 2], 0.5, 0.66)], 1)
    up = p - c
    v, fc, _ = S.sweep(p, up, lambda t: 0.0135, lambda t: 0.0048, 8)
    return v * [s, 1, 1], fc


def rocket(P):
    """A little rocket on the back of the bag."""
    y = PK[1] + 0.046
    d = capsule(P, (0, y, 0.628), (0, y, 0.668), 0.0175, 0.0150)
    return smin(d, capsule(P, (0, y, 0.668), (0, y, 0.694), 0.0140, 0.0030), 0.010)


def rocket_fins(P):
    """Its fins and window."""
    y = PK[1] + 0.046
    X = leg_x(P)
    q = polyline(X, [(0.010, y, 0.640), (0.027, y, 0.616)])
    d = np.maximum(q[0] - 0.0095, np.abs(P[..., 1] - y) - 0.006)
    return np.minimum(d, ellipsoid(P, (0, y + 0.0155, 0.664), (0.0082, 0.0045, 0.0082)))


def dino(P):
    """A row of soft spikes down the back of the bag."""
    d = None
    for z, y, r, dz in ((0.700, 0.128, 0.017, 0.022), (0.676, 0.166, 0.019, 0.017), (0.640, 0.184, 0.020, 0.006), (0.600, 0.200, 0.020, -0.002), (0.560, 0.204, 0.018, -0.006), (0.524, 0.196, 0.015, -0.008)):
        q = capsule(P, (0, y - 0.012, z - dz * 0.2), (0, y + 0.034, z + dz * 1.3), r * 1.12, 0.005)
        q = np.maximum(q, np.abs(P[..., 0]) - 0.012)
        d = q if d is None else smin(d, q, 0.004)
    return d


def cape_sheet():
    """Verts, faces of the cape: a cloth with soft vertical folds, thickness from a second layer."""
    nx, nz = 13, 13
    V = []
    for side in (0, 1):
        for j in range(nz):
            t = j / (nz - 1)
            z = 0.712 - t * 0.445
            half = 0.074 + 0.085 * t ** 0.8
            for i in range(nx):
                u = -1 + 2 * i / (nx - 1)
                x = u * half
                wrap = back_y(min(abs(x), 0.09), max(z, 0.42)) if t < 0.75 else back_y(min(abs(x), 0.09), 0.42)
                y = max(wrap, 0.070 * (1 - t) + 0.086 * t) + 0.012 + 0.030 * t - 0.050 * abs(u) ** 2.2 * (1 - 0.55 * t)
                y += 0.0105 * t * math.cos(u * math.pi * 3.0) + (0.0045 if side else 0)
                V.append((x, y, z + 0.010 * t * math.cos(u * math.pi * 3.0)))
    F = []
    g = lambda s, j, i: s * nx * nz + j * nx + i
    for j in range(nz - 1):
        for i in range(nx - 1):
            F.append((g(0, j, i), g(0, j, i + 1), g(0, j + 1, i + 1), g(0, j + 1, i)))
            F.append((g(1, j, i), g(1, j + 1, i), g(1, j + 1, i + 1), g(1, j, i + 1)))
    for i in range(nx - 1):
        for j in (0, nz - 1):
            F.append((g(0, j, i), g(1, j, i), g(1, j, i + 1), g(0, j, i + 1)))
    for j in range(nz - 1):
        for i in (0, nx - 1):
            F.append((g(0, j, i), g(0, j + 1, i), g(1, j + 1, i), g(1, j, i)))
    return np.array(V), np.array(F)


def cape_collar(P):
    t = np.linspace(0, 2 * math.pi, 25)
    ring = np.stack([0.060 * np.sin(t), 0.010 - 0.058 * np.cos(t), 0.716 - 0.016 * np.cos(t)], 1)
    d = polyline(P, ring)[0] - 0.0105
    return smin(d, ellipsoid(P, (0, -0.056, 0.694), (0.015, 0.009, 0.013)), 0.004)


def number7(P):
    """His 7, on the back of the football shirt."""
    f = lambda x, z: (x, back_y(x, z), z)
    a = polyline(P, [f(0.030, 0.628), f(0.0, 0.630), f(-0.030, 0.628)])[0]
    b = polyline(P, [f(-0.030, 0.628), f(-0.012, 0.585), f(0.004, 0.535)])[0]
    return np.minimum(a, b) - 0.0085


def cap(sk, u):
    """A baseball cap round his own skull. sk: hair.Skull (head units), u: metres per unit."""
    import hair
    def rad(P, lift):
        q = (P - HEAD_AT) / u - hair.C
        r = np.maximum(length(q), 1e-6)
        return r, (sk.r(q / r[..., None]) + lift), q
    tilt = lambda P: (P - HEAD_AT)[..., 2] / u
    def crown(P):
        r, R, q = rad(P, 0.33)
        d = (r - R) * u
        z = tilt(P)
        y = (P - HEAD_AT)[..., 1] / u
        edge = 0.74 + 0.02 * y - 0.16 * sstep(0.3, 1.8, y)
        inner = (r - R + 0.07) * u
        d = smax(d, (edge - z) * u, 0.006)
        d = smax(d, -smax(inner, (z - edge - 0.30) * u, 0.004), 0.004)
        ang = np.arctan2(q[..., 0], q[..., 1])
        seam = np.abs((ang / (math.pi / 3) + 0.5) % 1 - 0.5) * (math.pi / 3) * np.sqrt(q[..., 0] ** 2 + q[..., 1] ** 2) * u
        return d + 0.0014 * np.exp(-(seam / 0.0016) ** 2)
    def peak(P):
        p = (P - HEAD_AT) / u
        x, y, z = p[..., 0], p[..., 1], p[..., 2]
        out = np.sqrt((x / 1.24) ** 2 + ((y + 0.15) / 1.42) ** 2) - 1.0
        s = 0.70 - 0.10 * np.clip(-(y + 0.3), 0, 2) - 0.16 * x * x
        d = np.maximum(out * 0.9, np.abs(z - s) - 0.032)
        d = smax(d, y - 0.25, 0.05)
        r, R, q = rad(P, 0.10)
        d = smax(d, -(r - R), 0.02) * u
        return d
    def button(P):
        top = HEAD_AT + (hair.C + np.array([0, 0.0, 1.0]) * (sk.r(np.array([0, 0.0, 1.0])) + 0.37)) * u
        return ellipsoid(P, top, (0.013, 0.013, 0.008))
    return crown, peak, button


def shades(eye, R, u):
    """Sunglasses in metres: (frame, lens) fields. eye: his left eye in head units."""
    e = HEAD_AT + np.array([eye[0], -R - 0.20, 0.02]) * u
    w, h = 0.55 * u, 0.42 * u
    def plate(P, grow, th):
        x = np.abs(P[..., 0])
        y = P[..., 1] - e[1] - 4.2 * np.maximum(x - 0.02, 0) ** 2
        q = np.abs(np.stack([x - e[0] * 1.04, P[..., 2] - e[2] + 0.12 * (x - e[0])], -1)) - np.array([w + grow - 0.016, h + grow - 0.016])
        b = length(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - 0.016
        return smax(b, np.abs(y) - th, 0.003), y
    def frame(P):
        d = smax(plate(P, 0.0035, 0.0042)[0], -plate(P, -0.0045, 0.02)[0], 0.002)
        X = leg_x(P)
        br = polyline(X, [(0.0, e[1] - 0.001, e[2] + 0.012), (e[0] - w, e[1], e[2] + 0.010)])[0] - 0.0042
        arm_ = polyline(X, [(e[0] + w - 0.002, e[1] + 0.026, e[2] + 0.014), (0.1225, HEAD_AT[1] + 0.35 * u, HEAD_AT[2] + 0.02), (0.1285, HEAD_AT[1] + 1.05 * u, HEAD_AT[2] + 0.006)])[0] - 0.0040
        return np.minimum(d, np.minimum(br, arm_))
    return frame, lambda P: plate(P, -0.002, 0.0022)[0]
