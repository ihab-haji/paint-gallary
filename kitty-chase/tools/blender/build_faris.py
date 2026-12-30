"""Builds Faris:   KC_WORK=<scratch> blender -b --python build_faris.py [-- quick]
-> WORK/faris.glb (pack it with tools/pack/pack.mjs), WORK/faris.blend. Needs MPFB2 once (mhbase.py caches the CC0 base).

GLB: skin (morph targets; vertex colours), eyes, hair, cloth and the same as *_lod1 (hair inside cloth_lod1), one 40-bone skeleton whose
bones have no rotation at rest. cloth: COLOR_0 = baked shade, TEXCOORD_0 = weave, TEXCOORD_1 = (colour slot, wardrobe part), see body.py."""
import math, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
import sculpt as S
import body as B
import hair as H
import head as HD
from body import J, SLOT, PART, HEAD_AT
from sculpt import sstep
from common import WORK

QUICK = 'quick' in sys.argv
T0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene.collection
hd = HD.Head('faris').build()
u, L = hd.u, hd.L
M = lambda v: np.asarray(v) * u + HEAD_AT
flip = lambda v, f: (v * [-1, 1, 1], np.where((f[:, 3:4] >= 0) if f.shape[1] == 4 else True, f[:, ::-1], np.c_[f[:, 2::-1], f[:, 3:4]] if f.shape[1] == 4 else f[:, ::-1]))

BONES = [('hips', None), ('spine', 'hips'), ('chest', 'spine'), ('neck', 'chest'), ('head', 'neck'), ('locks', 'head')]
for s in 'LR':
    BONES += [('clav' + s, 'chest'), ('arm' + s, 'clav' + s), ('elbow' + s, 'arm' + s), ('twist' + s, 'elbow' + s), ('hand' + s, 'elbow' + s), ('leg' + s, 'hips'), ('knee' + s, 'leg' + s), ('foot' + s, 'knee' + s), ('toe' + s, 'foot' + s)]
    for f in ('f0', 'f1', 'f2', 'th'):
        BONES += [(f + 'a' + s, 'hand' + s)] + ([(f + 'b' + s, f + 'a' + s)] if f != 'f2' else [])
BONES += [('back0', 'chest'), ('back1', 'back0')]           # the backpack hangs on back0; the cape uses both
BI = {b: i for i, (b, _) in enumerate(BONES)}
assert len(BONES) <= 40, len(BONES)

hv, hf, hw, hj = B.hand_mesh(hd.b)
if 'f2b' in hw:
    hw['f2a'] = hw['f2a'] + hw.pop('f2b')
JT = {k: v for k, v in J.items() if k in ('hips', 'spine', 'chest', 'neck', 'head')}
JT['locks'] = M([0, 1.0, 1.5])
for s, sg in (('L', 1), ('R', -1)):
    m = np.array([sg, 1, 1])
    for k in ('clav', 'arm', 'elbow', 'hand', 'leg', 'knee', 'foot', 'toe'):
        JT[k + s] = J[k] * m
    JT['twist' + s] = (J['elbow'] + B.ARM * B.FORE * 0.55) * m
    for k, p in hj.items():
        if k != 'f2b':
            JT[k + s] = p * m
JT['back0'], JT['back1'] = np.array([0, 0.080, 0.704]), np.array([0, 0.105, 0.500])


# ---------- weights: every rule returns {bone: weight per vertex} ----------
def W(n, **kw):
    a = np.zeros((n, len(BONES)))
    for k, w in kw.items():
        a[:, BI[k]] = w
    return a


def w_torso(v):
    z, ax = v[:, 2], np.abs(v[:, 0])
    a = np.zeros((len(v), len(BONES)))
    sp, ch = sstep(0.420, 0.505, z), sstep(0.530, 0.620, z)
    a[:, BI['hips']], a[:, BI['spine']], a[:, BI['chest']] = 1 - sp, sp * (1 - ch), ch
    nk = 0.35 * sstep(0.712, 0.735, z) * sstep(0.075, 0.05, ax)
    a *= (1 - nk)[:, None]
    a[:, BI['neck']] += nk
    for s, sg in (('L', 1), ('R', -1)):
        x = v[:, 0] * sg
        c = 0.9 * sstep(0.030, 0.080, x) * sstep(0.628, 0.690, z)
        a *= (1 - c)[:, None]
        a[:, BI['clav' + s]] += c
        # sleeve and body part along a line from the top of the shoulder to the armpit
        x0, hw_ = 0.080 + (0.73 - z) * 0.19, 0.017 + 0.011 * sstep(0.60, 0.70, z)
        r = sstep(-hw_, hw_, x - x0)
        a *= (1 - r)[:, None]
        a[:, BI['arm' + s]] += r
        l = 0.38 * sstep(0.470, 0.390, z) * sstep(-0.03, 0.03, x)      # the hem gives way to the thighs
        a *= (1 - l)[:, None]
        a[:, BI['leg' + s]] += l
    return a


def w_arm(v, s):
    sg = 1 if s == 'L' else -1
    q = v * [sg, 1, 1]
    a = (q - J['arm']) @ B.ARM
    e = sstep(B.UP - 0.024, B.UP + 0.024, a)
    f = (a - B.UP) / B.FORE
    w = np.zeros((len(v), len(BONES)))
    tw = e * sstep(0.10, 0.85, f)
    w[:, BI['arm' + s]], w[:, BI['elbow' + s]], w[:, BI['twist' + s]] = 1 - e, e - tw, tw
    # from the wrist on: the hand's own weights
    h = sstep(0.90, 1.10, f)
    idx = hand_surf.near(q)
    hh = np.zeros((len(v), len(BONES)))
    for b, wt in hw.items():
        hh[:, BI[b + s]] = hand_surf.read(idx, wt)
    hh /= np.maximum(hh.sum(1, keepdims=True), 1e-6)
    return w * (1 - h)[:, None] + hh * h[:, None]


def w_leg(v, s):
    z = v[:, 2]
    k = sstep(0.275, 0.215, z)
    f = sstep(0.105, 0.070, z)
    return W(len(v), **{'leg' + s: 1 - k, 'knee' + s: k - k * f, 'foot' + s: k * f})


def w_shoe(v, s):
    t = sstep(-0.040, -0.072, v[:, 1])
    return W(len(v), **{'foot' + s: 1 - t, 'toe' + s: t})


def w_shorts(v):
    z, x = v[:, 2], v[:, 0]
    h = sstep(0.335, 0.430, z)
    l = sstep(-0.022, 0.022, x)
    k = 0.25 * sstep(0.29, 0.262, z)
    lg = 1 - h
    return W(len(v), hips=h, legL=lg * l * (1 - k), legR=lg * (1 - l) * (1 - k), kneeL=lg * l * k, kneeR=lg * (1 - l) * k)


def w_head(v):
    z, y = v[:, 2], v[:, 1]
    h = np.maximum(sstep(0.728, 0.768, z), sstep(0.0, -0.035, y) * sstep(0.738, 0.756, z))
    n = sstep(0.700, 0.735, z)
    return W(len(v), head=h, neck=(1 - h) * n, chest=(1 - h) * (1 - n))


def w_cape(v):
    t = np.clip((0.712 - v[:, 2]) / 0.445, 0, 1)
    b = sstep(0.22, 0.75, t)
    c = sstep(0.10, 0.0, t) * 0.8
    return W(len(v), chest=c, back0=(1 - c) * (1 - b), back1=(1 - c) * b)


# ---------- the pieces: hi / lo triangle meshes with everything per vertex ----------
class Piece:
    def __init__(self, mesh, v, f, rule, hi, lo, slot=None, part='base', rgb=None, protect=None, morph=None, uv=None, smooth=0, pose=None):
        self.mesh, self.rule, self.slot, self.part, self.rgb, self.morph, self.uv = mesh, rule, slot, part, rgb, morph, uv
        o = S.new_mesh('src', v, f)
        if smooth:
            S.set_co(o, S.relax(o, S.co(o), smooth, 0.5))
        self.sv, self.st, self.sn = S.co(o), S.tris(o), S.normals(o)
        # pose: a morph applied while reducing and looking things up, so surfaces that touch at rest (the lips) are not mixed up
        off = morph[pose] if pose else 0 * self.sv
        S.set_co(o, self.sv + off)
        self.surf = S.Surface(self.sv + off, self.st)
        self.lod, self.near = [], []
        for t in (hi, lo):
            q = o.copy()
            q.data = o.data.copy()
            SC.objects.link(q)
            S.decimate(q, t, protect)
            q.data.validate()
            a, tr = S.co(q), S.tris(q)
            for _ in range(8 if mesh == 'skin' else 0):         # triangles the reduction folded over: relax them flat again
                c_ = np.cross(a[tr[:, 1]] - a[tr[:, 0]], a[tr[:, 2]] - a[tr[:, 0]])
                bad = (c_ * self.surf.read(self.surf.near(a[tr].mean(1)), self.sn)).sum(1) < 0.15 * S.length(c_)
                if not bad.any():
                    break
                m = np.zeros(len(a), bool)
                m[tr[bad]] = True
                a = np.where(m[:, None], S.relax(q, a, 1, 0.5), a)
            nr = self.surf.near(a)
            self.lod.append((a - self.surf.read(nr, off) if pose else a, tr))
            self.near.append(nr)
            bpy.data.objects.remove(q)
        bpy.data.objects.remove(o)

    def data(self, l):
        """v, tris, normals, weights, rgb, uv0, uv1, morphs of one LOD."""
        v, t = self.lod[l]
        near = self.near[l]
        n = self.surf.read(near, self.sn)
        n /= np.maximum(S.length(n), 1e-9)[:, None]
        w = self.rule(v)
        rgb = self.surf.read(near, self.rgb) if self.rgb is not None else np.ones((len(v), 3))
        uv0 = self.surf.read(near, self.uv) if self.uv is not None else None
        mm = {k: self.surf.read(near, d) for k, d in (self.morph or {}).items()}
        return v, t, n, w, rgb, uv0, mm


P = []
GRID = 0.0042 if QUICK else 0.0028


def sdf(fn, lo, hi, vox=None):
    return S.mesh_sdf(fn, lo, hi, vox or GRID)


def both(mk):
    for s in 'LR':
        mk(s)


# head: only what the shirt leaves in sight
v = M(hd.V)
# the scalp goes a little under the hair, so no skin peeps through between the locks
d = hd.V - H.C
r = S.length(d)
d /= r[:, None]
az, el = np.degrees(np.arctan2(d[:, 0], -d[:, 1])), np.degrees(np.arcsin(np.clip(d[:, 2], -1, 1)))
v -= d * u * (0.09 * sstep(6, 18, el - np.maximum.reduce([H.line((az + k + 180) % 360 - 180) for k in (-16, -8, 0, 8, 16)])))[:, None]
# the neck fits the collar: below the jaw no wider than the shirt's opening
q = v[:, :2] - [0, 0.008]
r = S.length(q)
lim = 0.0480 + 0.10 * sstep(0.742, 0.806, v[:, 2])
back_ = sstep(-0.070, -0.03, v[:, 1])
v[:, :2] += q * (np.minimum(1, lim / np.maximum(r, 1e-6)) - 1)[:, None] * (back_ * sstep(0.815, 0.780, v[:, 2]))[:, None]
hd.o.data.vertices.foreach_set('co', v.astype(np.float32).reshape(-1))
v += (S.relax(hd.o, S.co(hd.o), 8, 0.5) - v) * (sstep(0.80, 0.775, v[:, 2]) * sstep(-0.075, -0.045, v[:, 1]))[:, None]
S.set_co(hd.o, hd.V)
keep = v[:, 2] > 0.700
# the mouth has its own inside: whatever lies behind the lips goes
sf, deep = hd.surf(), hd.masks['inner'] > 0
zl = np.median(hd.V[hd.masks['lips'] > 0.8, 2])
for i in np.where((np.abs(hd.V[:, 0]) < 0.62) & (np.abs(hd.V[:, 2] - zl) < 0.35) & (hd.V[:, 1] < 1.6))[0]:
    h = sf.ray((hd.V[i, 0], -3, hd.V[i, 2]), (0, 1, 0))
    deep[i] |= bool(h) and hd.V[i, 1] - h[0][1] > 0.09
F = hd.F[np.where(hd.F >= 0, keep[hd.F], True).all(1) & ~np.where(hd.F >= 0, deep[hd.F], False).any(1)]
ids = np.unique(F[F >= 0])
re = -np.ones(len(v), int)
re[ids] = np.arange(len(ids))
F = np.where(F >= 0, re[F], -1)
prot = np.clip(np.maximum(hd.masks['lid'], hd.masks['lips']) * 0.93 + 0.25 * hd.masks['ears'], 0, 0.95)[ids]
prot = np.maximum(prot, 0.30 * sstep(0.0, -0.4, hd.V[ids, 1]))
prot[hd.masks['inner'][ids] > 0] = 0.95
P.append(Piece('skin', v[ids], F, w_head, 3150, 1780, rgb=hd.color()[ids], protect=prot, morph={k: d[ids] * u for k, d in hd.morph.items()}, pose='open'))
head_only = lambda v: W(len(v), head=1.0)
hairc, dark = S.hexl(L['hair']), S.hexl('#170c08')
lv, lf, lm = hd.lashes()
sf = hd.surf()
bv, bf = hd.brows(sf)
bn = sf.near(bv)
bm_ = {k: sf.read(bn, d) for k, d in hd.morph.items()}
for sg in (1, -1):
    m = np.array([sg, 1, 1])
    P.append(Piece('skin', M(lv * m), lf, head_only, 150, 60, rgb=np.tile(dark, (len(lv), 1)), morph={k: d * m * u for k, d in lm.items()}))
    P.append(Piece('skin', M(bv * m), bf, head_only, 150, 60, rgb=np.tile(hairc * 1.25, (len(bv), 1)), morph={k: d * m * u for k, d in bm_.items()}))
for (mv, mf, col, mm), hi, lo in zip(hd.mouth(), (48, 60), (24, 30)):
    P.append(Piece('skin', M(mv), mf, head_only, hi, lo, rgb=np.tile(S.hexl(col), (len(mv), 1)), morph={k: d * u for k, d in mm.items()}))

# arms and hands: one smooth skin
skin_c, deep_c, blush_c = S.hexl(L['skin']), S.hexl(L['deep']), S.hexl(L['blush'])
hand_surf = S.Surface(hv, S.tris(S.new_mesh('hand', hv, hf)))
import bmesh
o = bpy.data.objects['hand']
b = bmesh.new()
b.from_mesh(o.data)
bmesh.ops.holes_fill(b, edges=[e for e in b.edges if e.is_boundary], sides=0)
b.to_mesh(o.data)
b.free()
hfield = B.level_set(o, 0.0011)
bpy.data.objects.remove(o)


def arm_sdf(P_):
    d = S.capsule(P_, J['arm'] + B.ARM * 0.072, J['elbow'], 0.0325, 0.0300)
    d = S.smin(d, S.capsule(P_, J['elbow'] + B.ARM * 0.012, J['hand'] - B.ARM * 0.012, 0.0305, 0.0232), 0.014)
    return S.smin(d, hfield(P_), 0.012)


tipz = hv @ B.ARM
box = np.array([np.minimum(J['arm'] + B.ARM * 0.045, J['hand'] + B.ARM * B.HAND) - 0.055, np.maximum(J['arm'] + B.ARM * 0.045, J['hand'] + B.ARM * B.HAND) + 0.055])
av, af = sdf(arm_sdf, box[0], box[1], 0.0016 if not QUICK else 0.002)
a = (av - J['arm']) @ B.ARM
rgb = np.tile(skin_c, (len(av), 1))
k = 0.30 * np.exp(-((a - B.UP) / 0.022) ** 2) * sstep(0.0, 0.02, av[:, 1]) + 0.34 * sstep(B.UP + B.FORE + 0.055, B.UP + B.FORE + 0.095, a) + 0.16 * np.exp(-((a - B.UP - B.FORE - 0.045) / 0.012) ** 2)
rgb = rgb + (blush_c - rgb) * k[:, None]
prot = 0.75 * sstep(B.UP + B.FORE - 0.01, B.UP + B.FORE + 0.02, a)


def mk(s):
    v, f = (av, af) if s == 'L' else flip(av, af)
    P.append(Piece('skin', v, f, lambda q: w_arm(q, s), 800, 380, rgb=rgb, protect=prot, smooth=1))
both(mk)

gv, gf = sdf(B.leg, (0.0, -0.06, 0.055), (0.115, 0.06, 0.345))
keepf = np.ones(len(gf), bool)
z = gv[:, 2]
rgb = np.tile(skin_c, (len(gv), 1))
rgb = rgb + (blush_c - rgb) * (0.38 * np.exp(-(((z - 0.246) / 0.018) ** 2)) * sstep(0.0, -0.025, gv[:, 1]))[:, None]


def mk(s):
    v, f = (gv, gf) if s == 'L' else flip(gv, gf)
    P.append(Piece('skin', v, f, lambda q: w_leg(q, s), 260, 110, rgb=rgb))
both(mk)
print('skin %.0fs' % (time.time() - T0))

# hair
v, f, uv, sway, rng_ = H.build(hd)
hv_, hn0 = M(v), None
hair_uv = np.c_[uv[:, 1], uv[:, 0]]


def w_hair(sw):
    def r(v):
        return W(len(v), head=1 - sw, locks=sw)
    return r


hair_piece = dict(v=hv_, f=f, uv=hair_uv, sway=sway)

# clothes
def cloth(fn, lo, hi, slot, rule, th, tl, part='base', vox=None, mirror=False, protect=None):
    v, f = sdf(fn, lo, hi, vox)
    for s in ('LR' if mirror else 'L'):
        a, b_ = (v, f) if s == 'L' else flip(v, f)
        P.append(Piece('cloth', a, b_, (lambda q, s=s: rule(q, s)) if mirror else rule, th, tl, slot=slot, part=part, protect=protect(a) if protect else None))


cloth(B.shirt, (-0.235, -0.115, 0.385), (0.235, 0.115, 0.765), 'shirt', w_torso, 1450, 700, protect=lambda v: 0.7 * sstep(0.695, 0.712, v[:, 2]) * sstep(0.075, 0.062, np.abs(v[:, 0])))
cloth(B.shirt_collar, (-0.07, -0.06, 0.69), (0.07, 0.075, 0.745), 'trim', w_torso, 300, 100, vox=0.0022)
cloth(B.shorts, (-0.135, -0.11, 0.25), (0.135, 0.11, 0.485), 'shorts', w_shorts, 1000, 500)
cloth(B.sock, (0.02, -0.04, 0.04), (0.105, 0.05, 0.142), 'sock', lambda v, s: w_leg(v, s), 150, 70, vox=0.0022, mirror=True)
cloth(B.shoe, (0.01, -0.125, 0.0), (0.118, 0.07, 0.112), 'shoe', w_shoe, 320, 160, vox=0.0022, mirror=True)
cloth(B.sole, (0.01, -0.125, -0.006), (0.118, 0.075, 0.04), 'sole', w_shoe, 160, 80, vox=0.0020, mirror=True)
cloth(B.shoe_accent, (0.01, -0.125, 0.006), (0.118, 0.075, 0.09), 'accent', w_shoe, 150, 70, vox=0.0016, mirror=True)
cloth(B.laces, (0.03, -0.075, 0.04), (0.096, -0.01, 0.1), 'lace', w_shoe, 170, 60, vox=0.0013, mirror=True)
print('clothes %.0fs' % (time.time() - T0))

# wardrobe
back = lambda v: W(len(v), back0=1.0)
cloth(B.pack, (-0.10, 0.07, 0.475), (0.10, 0.205, 0.715), 'pack', back, 480, 240, 'pack')
cloth(B.pack_pocket, (-0.11, 0.09, 0.485), (0.11, 0.215, 0.62), 'packTrim', back, 300, 140, 'pack', vox=0.0022)
cloth(B.pack_trim, (-0.06, 0.10, 0.57), (0.06, 0.215, 0.73), 'patch', back, 260, 80, 'pack', vox=0.0014)
for s in (1, -1):
    v, f = B.strap(s)
    if s < 0:
        f = np.where(f[:, 3:4] >= 0, f[:, ::-1], np.c_[f[:, 2::-1], f[:, 3:4]])
    P.append(Piece('cloth', v, f, w_torso, 170, 100, slot='packTrim', part='pack'))
cloth(B.rocket, (-0.03, 0.14, 0.59), (0.03, 0.21, 0.71), 'shirtRocket', back, 170, 80, 'rocket', vox=0.0018)
cloth(B.rocket_fins, (-0.05, 0.15, 0.59), (0.05, 0.21, 0.69), 'patch2', back, 130, 60, 'rocket', vox=0.0014)
cloth(B.dino, (-0.02, 0.09, 0.49), (0.02, 0.245, 0.75), 'patch', back, 360, 150, 'dino', vox=0.0016)
v, f = B.cape_sheet()
P.append(Piece('cloth', v, f, w_cape, 620, 300, slot='cape', part='cape'))
cloth(B.cape_collar, (-0.085, -0.085, 0.66), (0.085, 0.09, 0.76), 'cape', w_torso, 300, 120, 'cape', vox=0.0026)
cloth(B.number7, (-0.05, 0.05, 0.50), (0.05, 0.12, 0.66), 'num', w_torso, 130, 60, 'num', vox=0.0018)
sk = H.Skull(hd)
crown, peak, button = B.cap(sk, u)
c0 = M([0, 0.9, 1.2])
cloth(crown, c0 + [-0.17, -0.18, -0.095], c0 + [0.17, 0.18, 0.125], 'cap', head_only, 620, 280, 'cap')
cloth(peak, M([-1.4, -1.8, 0.1]), M([1.4, 0.4, 1.2]), 'cap', head_only, 260, 110, 'cap', vox=0.0024)
cloth(button, c0 + [-0.03, -0.05, 0.05], c0 + [0.03, 0.05, 0.15], 'cap', head_only, 50, 24, 'cap', vox=0.002)
fr, le = B.shades(hd.eye, hd.R, u)
cloth(fr, M([-1.65, -0.95, -0.55]), M([1.65, 1.4, 0.6]), 'shades', head_only, 520, 220, 'shades', vox=0.0016)
cloth(le, M([-1.3, -0.95, -0.55]), M([1.3, 0.2, 0.6]), 'lens', head_only, 120, 60, 'shades', vox=0.0018)
print('wardrobe %.0fs' % (time.time() - T0))

bpy.data.objects.remove(hd.o)
# ---------- armature ----------
ao = S.armature('faris', BONES, JT)


# ---------- put the meshes together ----------
def seam(v, t, extra, uv, period):
    """Split the triangles that cross the wrap of u, so the weave never smears."""
    tu = uv[t][:, :, 0]
    bad = np.where(tu.max(1) - tu.min(1) > period / 2)[0]
    new = {}
    t = t.copy()
    for i in bad:
        hi = uv[t[i], 0].max()
        for k, j in enumerate(t[i].tolist()):
            if uv[j, 0] < hi - period / 2:
                if j not in new:
                    new[j] = len(v) + len(new)
                t[i, k] = new[j]
    if new:
        src = np.array(list(new))
        v = np.concatenate([v, v[src]])
        extra = [np.concatenate([e, e[src]]) for e in extra]
        u2 = uv[src].copy()
        u2[:, 0] += period
        uv = np.concatenate([uv, u2])
    return v, t, extra, uv


SLOT['shirtRocket'] = SLOT['sole']


def under_cap(v):
    """Hair a cap covers: it goes away while one is worn."""
    p = (v - HEAD_AT) / u
    return p[:, 2] > 0.93 + 0.02 * p[:, 1] - 0.16 * sstep(0.3, 1.8, p[:, 1])


out = {}
occ = None
for l in (0, 1):
    groups = {'skin': [], 'cloth': [], 'hair': []}
    for p in P:
        v, t, n, w, rgb, uv0, mm = p.data(l)
        if p.mesh == 'cloth':
            ang = np.arctan2(v[:, 0], -v[:, 1])
            woven = p.slot in ('shirt', 'trim', 'shorts', 'sock', 'pack', 'packTrim', 'cape', 'cap')
            uv = np.c_[ang * 0.36 / (2 * math.pi), v[:, 2]] if woven else np.zeros((len(v), 2))
            if woven:
                v, t, (n, w, rgb), uv = seam(v, t, [n, w, rgb], uv, 0.36)
            uv0 = uv
            uv1 = np.tile([(SLOT[p.slot] + 0.5) / 32, (PART[p.part] + 0.5) / 16], (len(v), 1))
        else:
            uv0, uv1 = np.zeros((len(v), 2)), None
        groups[p.mesh].append(dict(v=v, t=t, n=n, w=w, rgb=rgb, uv0=uv0, uv1=uv1, mm=mm, part=p.part))
    # hair: normals leaning towards the skull's own, so the locks read as one mass
    h = hair_piece
    ho = S.new_mesh('h', h['v'], h['f'])
    C = M(H.C)
    if l:
        g = S.decimate(ho, 1500)
        src = S.Surface(h['v'], S.tris(S.new_mesh('h2', h['v'], h['f'])))
        nr = src.near(S.co(ho))
        uvh, sw = src.read(nr, h['uv']), src.read(nr, h['sway'])
        bpy.data.objects.remove(bpy.data.objects['h2'])
    else:
        src0 = S.Surface(h['v'], S.tris(ho))
        S.decimate(ho, 2700)
        nr = src0.near(S.co(ho))
        uvh, sw = src0.read(nr, h['uv']), src0.read(nr, h['sway'])
    v, t, n0 = S.co(ho), S.tris(ho), S.normals(ho)
    q = v - C
    q /= S.length(q)[:, None]
    n = n0 * 0.6 + q * 0.4
    n /= S.length(n)[:, None]
    lit = np.sin(np.pi * np.clip(uvh[:, 1] * 1.05, 0, 1)) ** 1.5 * np.clip(np.sin(np.pi * uvh[:, 0]), 0, 1)
    rgb = np.ones((len(v), 3)) * (0.62 + 0.38 * lit)[:, None]
    bpy.data.objects.remove(ho)
    hg = dict(v=v, t=t, n=n, w=w_hair(sw)(v), rgb=rgb, uv0=uvh, uv1=np.c_[np.full(len(v), (SLOT['hair'] + 0.5) / 32), (np.where(under_cap(v), PART['hairTop'], 0) + 0.5) / 16], mm={}, part='base')
    groups['cloth' if l else 'hair'].append(hg)
    # ambient occlusion: the plain outfit shades everything, a worn thing also shades itself
    allp = [g for k in groups for g in groups[k]]
    base = [g for g in allp if g['part'] == 'base']
    def obj(gs):
        r, k = [], 0
        V_, T_ = [], []
        for g in gs:
            V_.append(g['v'])
            T_.append(g['t'] + k)
            k += len(g['v'])
        return S.new_mesh('ao', np.concatenate(V_), np.concatenate(T_))
    for part in ['base'] + [p for p in PART if p != 'base']:
        gs = [g for g in allp if g['part'] == part]
        if not gs:
            continue
        o = obj(gs + ([] if part == 'base' else base))
        far = S.ao([o], [o], 0.11, 16 if QUICK else 64)[0]
        far = S.relax(o, far, 1, 0.5)
        k = 0
        for g in gs:
            g['ao'] = far[k:k + len(g['v'])]
            k += len(g['v'])
        bpy.data.objects.remove(o)
    print('ao %d %.0fs' % (l, time.time() - T0))
    for name, gs in groups.items():
        if not gs:
            continue
        k, V_, T_ = 0, [], []
        for g in gs:
            V_.append(g['v'])
            T_.append(g['t'] + k)
            k += len(g['v'])
        V_, T_ = np.concatenate(V_), np.concatenate(T_)
        cat = lambda key: np.concatenate([g[key] for g in gs])
        nm = name + ('_lod1' if l else '')
        me = bpy.data.meshes.new(nm)
        me.from_pydata(V_.tolist(), [], T_.tolist())
        me.update()
        me.shade_smooth()
        o = bpy.data.objects.new(nm, me)
        SC.objects.link(o)
        A = np.clip(cat('ao'), 0, 1)
        rgb = cat('rgb')
        if name == 'skin':
            k_ = (np.clip((1 - A) * 1.15, 0, 1) ** 1.2)[:, None]
            rgb = rgb * (1 - k_ + k_ * np.array([0.52, 0.27, 0.22]))
        else:
            rgb = rgb * (1 - 0.72 * np.clip((1 - A) * 1.05, 0, 1) ** 1.1)[:, None]
        S.set_color(o, rgb)
        vi = np.empty(len(me.loops), np.int32)
        me.loops.foreach_get('vertex_index', vi)
        for un, key in (('uv', 'uv0'), ('slot', 'uv1')):
            if name == 'skin':
                continue
            ul = me.uv_layers.new(name=un)
            ul.data.foreach_set('uv', cat(key)[vi].astype(np.float32).reshape(-1))
        if name != 'skin':
            me.normals_split_custom_set_from_vertices(cat('n').tolist())
        S.skin(o, cat('w'), BI, ao)
        if name == 'skin':
            o.shape_key_add(name='Basis')
            for m in hd.morph:
                d = np.concatenate([g['mm'].get(m, np.zeros_like(g['v'])) for g in gs])
                kb = o.shape_key_add(name=m)
                kb.value = 0
                kb.data.foreach_set('co', (V_ + d).astype(np.float32).reshape(-1))
        mat = S.material(name, dict(skin=0.55, cloth=0.8, hair=0.36)[name], 0.4)
        me.materials.append(mat)
        out[nm] = len(T_)
        for p in PART:
            c = sum(len(g['t']) for g in gs if g['part'] == p)
            if c:
                out['%s:%s' % (nm, p)] = c

for nm, seg, rings in (('eyes', 18, 7), ('eyes_lod1', 12, 5)):
    v, f, uv = S.eyeballs(hd.eye, hd.R, seg, rings, 6)
    out[nm] = len(S.tris(S.static_mesh(nm, M(v), f, uv, ao, S.material('eye', 0.1, color=(0.8, 0.8, 0.8)))))

# points the game needs, as empties: the eye line, ear line
for n_, p in (('eyeL', M(hd.eye)), ('headC', M([0, 0.9, 0.6])), ('crown', M([0, 0.9, 2.0]))):
    e = bpy.data.objects.new(n_, None)
    e.location = p
    SC.objects.link(e)
    e.parent = ao
print('TRIS', out)
print('eyeR', hd.R * u, 'eye', M(hd.eye), 'top', max(P[0].sv[:, 2].max(), hair_piece['v'][:, 2].max()))
bpy.ops.wm.save_as_mainfile(filepath=WORK + '/faris.blend')
S.export(WORK + '/faris.glb')
print('done %.0fs' % (time.time() - T0))
