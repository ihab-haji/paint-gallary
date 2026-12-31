"""Kitty Chase: the cast and the props of Market Madness.   blender -b --python market.py -- <out.glb> [names]
Same rules as realms.py (its sculpting tools are used here): one root node per model, front +z, origin on the ground at the near edge unless at='centre'."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from realms import *
import realms
import street as S_
from town import OAK, DARKW, IRON, BRASS, CLOTH, WHITEW, parasol

realms.R.clear()                # only this file's models go into this pack
CREAM_, RED_, TEAL_, SUN_ = 0xfff4dc, 0xf0452e, 0x1fa79a, 0xffc928
PAL = [0xf08a24, 0xe2402f, 0x7fb53c, 0xf5c83a, 0x8f3f8f]
PAINTW = Mat(PAINTWOOD, 0xffffff, uvs=2)
HIDE = Mat(PLASTER, 0xffffff, uvs=0.22, angle=80)


# ------------------------------------------------------------------ birds
@model('chicken', org=(0, 0, 0), reach=0.4, light=0.12, tree=dict(
    body=((0, 0.30, 0), ''), head=((0, 0.50, 0.12), 'body'), wingL=((0.17, 0.42, 0.04), 'body'), wingR=((-0.17, 0.42, 0.04), 'body'), legL=((0.08, 0.24, 0), ''), legR=((-0.08, 0.24, 0), '')))
def _(k, lod):
    white = tones(shade(0xf3dcc0, 0xfffaf0, lambda P, N: P[:, 1] / 0.6), (0xe9b98e, lambda P, N: 0.5 * smooth(-0.12, -0.34, P[:, 2])))
    body = un(0.09, ell((0, 0.36, -0.01), (0.205, 0.19, 0.25)), ell((0, 0.38, 0.10), (0.165, 0.18, 0.15)), snake([(0, 0.44, 0.10, 0.12), (0, 0.55, 0.13, 0.085)], 4))
    tail = un(0.02, *[snake([(x * 0.3, 0.42, -0.18, 0.075), (x, 0.56, -0.31, 0.060), (x * 1.5, 0.68, -0.33, 0.028)], 5) for x in (-0.075, 0, 0.075)])
    k.on('body').sculpt(un(0.05, body, tail), (-0.35, 0.1, -0.5), (0.35, 0.8, 0.4), 760, [(HIDE, white)], h=0.013, sym=True, e=0.006)
    eye = (0.062, 0.70, 0.20)
    head = un(0.05, ell((0, 0.67, 0.145), (0.118, 0.118, 0.118)), snake([(0, 0.50, 0.12, 0.09), (0, 0.60, 0.135, 0.095)], 3))
    comb = any_of(ell((0, 0.80, 0.19), (0.026, 0.045, 0.040)), ell((0, 0.82, 0.13), (0.028, 0.060, 0.045)), ell((0, 0.79, 0.07), (0.026, 0.045, 0.042)))
    k.on('head').sculpt(cut(0.008, head, mirror(ell(eye, 0.046))), (-0.2, 0.4, -0.05), (0.2, 0.85, 0.35), 420, [(HIDE, white)], h=0.011, sym=True, e=0.005)
    k.sculpt(comb, (-0.06, 0.7, -0.02), (0.06, 0.92, 0.28), 150, [(GLOSS.but(col=0xe8322a), None)], h=0.009)
    k.sculpt(mirror(ell((0.022, 0.57, 0.255), (0.020, 0.040, 0.018))), (-0.06, 0.5, 0.2), (0.06, 0.63, 0.3), 70, [(GLOSS.but(col=0xe8322a), None)], h=0.008)
    k.sculpt(cone((0, 0.655, 0.245), (0, 0.635, 0.335), 0.040, 0.008), (-0.06, 0.58, 0.2), (0.06, 0.71, 0.36), 90, [(GLOSS.but(col=0xffa928), None)], h=0.008)
    for s in (1, -1):
        eyeball(k, (eye[0] * s, eye[1], eye[2]), 0.046, (0.45 * s, 0.05, 1), 0x7a4a1e, 0x2a1408, lod, back=100, pupil=36, rim=52, seg=14)
    wing = un(0.02, ell((0.205, 0.38, -0.01), (0.045, 0.105, 0.155)), ell((0.215, 0.32, -0.11), (0.032, 0.055, 0.10)))
    for s, n in ((1, 'L'), (-1, 'R')):
        with k.at(sc=(s, 1, 1)):
            k.on('wing' + n).sculpt(wing, (0.1, 0.2, -0.3), (0.3, 0.55, 0.2), 170, [(HIDE, tones(white, (0xe2a878, lambda P, N: 0.8 * smooth(0.36, 0.26, P[:, 1]))))], h=0.012, e=0.006)
            k.on('leg' + n)
            horn(k, [(0.085, 0.25, 0, 0.030), (0.09, 0.14, -0.012, 0.018), (0.09, 0.03, 0, 0.017)], GLOSS.but(col=0xff9a2a), 7, 4)
            for a in (-0.5, 0, 0.5):
                horn(k, [(0.09, 0.022, 0, 0.017), (0.09 + math.sin(a) * 0.10, 0.018, math.cos(a) * 0.10, 0.011)], GLOSS.but(col=0xff9a2a), 6, 2)


def duck_(k, lod, base, low, fat=1.0, mat=HIDE, tr=1.0, blush=0.0):
    skin = tones(shade(low, base, lambda P, N: P[:, 1] / 0.55), (0xff9a5a, lambda P, N: blush * spot((0.115, 0.66, 0.24), 0.045)(P, N)))
    body = un(0.10, ell((0, 0.24, -0.02), (0.235 * fat, 0.20, 0.31)), ell((0, 0.29, 0.13), (0.18 * fat, 0.19, 0.17)), snake([(0, 0.30, -0.22, 0.12), (0, 0.42, -0.37, 0.045)], 4))
    wing = mirror(un(0.03, ell((0.215 * fat, 0.29, -0.03), (0.055, 0.10, 0.17)), ell((0.225 * fat, 0.35, -0.17), (0.034, 0.045, 0.08))))
    k.on('body').sculpt(un(0.02, body, wing), (-0.4, -0.02, -0.5), (0.4, 0.55, 0.42), 900 * tr, [(mat, skin)], h=0.013, sym=True, e=0.006)
    eye = (0.088, 0.69, 0.225)
    head = un(0.06, ell((0, 0.63, 0.13), (0.165, 0.158, 0.158)), snake([(0, 0.40, 0.10, 0.12), (0, 0.52, 0.12, 0.115)], 3))
    k.on('head').sculpt(cut(0.01, head, mirror(ell(eye, 0.050))), (-0.25, 0.3, -0.1), (0.25, 0.85, 0.4), 620 * tr, [(mat, skin)], h=0.012, sym=True, e=0.005)
    bill = both(0.015, un(0.03, ell((0, 0.605, 0.31), (0.088, 0.034, 0.105)), ell((0, 0.625, 0.27), (0.060, 0.045, 0.06))), lambda p: 0.578 + 0.03 * np.abs(p[:, 0]) * 6 - p[:, 1])
    k.sculpt(bill, (-0.13, 0.54, 0.18), (0.13, 0.70, 0.44), 260 * tr, [(GLOSS.but(col=0xff8a1f), None)], h=0.009, sym=True, e=0.004)
    k.sculpt(ell((0, 0.578, 0.285), (0.066, 0.020, 0.085)), (-0.1, 0.54, 0.18), (0.1, 0.61, 0.4), 110 * tr, [(GLOSS.but(col=0xe8701a), None)], h=0.008)
    for s in (1, -1):
        eyeball(k, (eye[0] * s, eye[1], eye[2]), 0.050, (0.35 * s, 0.05, 1), 0x3a2414, 0x140a04, lod, back=100, pupil=38, rim=54, seg=16)


DT_ = dict(body=((0, 0.10, 0), ''), head=((0, 0.42, 0.10), 'body'), legL=((0.10, 0.08, 0), ''), legR=((-0.10, 0.08, 0), ''))


def feet_(k):
    for s, n in ((1, 'L'), (-1, 'R')):
        k.on('leg' + n)
        with k.at(sc=(s, 1, 1)):
            k.sculpt(un(0.02, ell((0.10, 0.018, 0.05), (0.062, 0.020, 0.085)), snake([(0.10, 0.10, 0, 0.026), (0.10, 0.02, 0.01, 0.026)], 3)), (0, -0.02, -0.08), (0.2, 0.14, 0.17), 90, [(GLOSS.but(col=0xff8a1f), None)], h=0.01)


@model('duck', org=(0, 0, 0), reach=0.4, light=0.12, tree=DT_)
def _(k, lod):
    duck_(k, lod, 0xfffcf4, 0xe9e0d2)
    feet_(k)


@model('duckling', org=(0, 0, 0), reach=0.4, light=0.12, tree=DT_)
def _(k, lod):
    duck_(k, lod, 0xffdf5a, 0xf2ae30, 1.08, tr=0.55, blush=0.5)
    feet_(k)


@model('bigDuck', lods=1, org=(0, 0, 0), reach=0.5, light=0.18, tree=dict(body=((0, 0.02, 0), ''), head=((0, 0.42, 0.10), 'body')))
def _(k, lod):
    duck_(k, lod, 0xffd42a, 0xffb41c, 1.12, mat=GLOSS, tr=2.4, blush=0.8)
    k.on('body')                # welded seams, and the valve that gives it away
    for x in (-0.10, 0.10):
        k.tube([(x * 1.1, 0.245 + 0.198 * math.sin(a), -0.02 + 0.300 * math.cos(a)) for a in np.linspace(0.55, 2.7, 15)], 0.0035, GLOSS.but(col=0xf09a10), seg=5)
    with k.at(0.17, 0.12, 0.215, rx=PI / 2, ry=0.6):
        k.lathe([(0.030, -0.02), (0.030, 0.004), (0.017, 0.008), (0.015, 0.034), (0.020, 0.036), (0.020, 0.050), (0.0, 0.052)], 0, 0, 0, GLOSS.but(col=0xf0452e), seg=14)


# ------------------------------------------------------------------ the pizza chef
@model('chef', lods=1, org=(0, 0, 0), reach=0.8, light=0.1, tree=dict(
    body=((0, 0.42, 0), ''), head=((0, 1.10, 0.02), 'body'), armL=((0.33, 1.00, 0.02), 'body'), armR=((-0.33, 1.00, 0.02), 'body')))
def _(k, lod):
    white = tones(shade(0xe4dccf, 0xffffff, lambda P, N: P[:, 1] / 1.1))
    legs = mirror(un(0.05, snake([(0.14, 0.50, 0, 0.16), (0.15, 0.28, 0, 0.125), (0.155, 0.10, 0.01, 0.115)], 5)))
    k.on('').sculpt(legs, (-0.4, 0, -0.3), (0.4, 0.7, 0.3), 260, [(HIDE, shade(0x3b3a44, 0x5a5866, lambda P, N: P[:, 1] / 0.5))], h=0.02, sym=True)
    k.sculpt(mirror(un(0.03, ell((0.16, 0.055, 0.07), (0.115, 0.075, 0.19)))), (-0.4, -0.05, -0.2), (0.4, 0.16, 0.32), 160, [(GLOSS.but(col=0x5a3320), None)], h=0.018, sym=True)
    belly = un(0.12, ell((0, 0.68, 0.04), (0.37, 0.33, 0.35)), ell((0, 0.94, 0.0), (0.305, 0.22, 0.24)))
    k.on('body').sculpt(both(0.01, belly, lambda p: p[:, 1] - 1.12), (-0.5, 0.3, -0.45), (0.5, 1.2, 0.5), 620, [(HIDE, white), (lambda p: np.maximum(np.maximum(np.abs(p[:, 0]) - 0.24, p[:, 1] - 0.74), 0.06 - p[:, 2]), HIDE, shade(0xf0b43a, 0xffd05a, lambda P, N: P[:, 1] / 0.8))], h=0.02, sym=True, line=0.08)
    for y in (0.80, 0.90, 1.0):
        for s in (1, -1):
            k.blob(0.024, s * 0.075, y, 0.335 - (y - 0.8) * 0.42, GLOSS.but(col=0xffc531), sub=2)
    scarf = un(0.03, lambda p: np.hypot(np.hypot(p[:, 0], p[:, 2] - 0.02) - 0.165, p[:, 1] - 1.115) - 0.052, ell((0.04, 1.05, 0.21), (0.055, 0.075, 0.03)), ell((-0.04, 1.03, 0.215), (0.05, 0.085, 0.03)))
    k.sculpt(scarf, (-0.3, 0.9, -0.3), (0.3, 1.2, 0.3), 320, [(HIDE, tones(0xe8402f))], h=0.016)
    eye, er = (0.092, 1.40, 0.205), 0.062
    skull = un(0.07, ell((0, 1.36, 0.02), (0.245, 0.235, 0.225)), mirror(ell((0.12, 1.28, 0.10), (0.12, 0.10, 0.12))))
    ear = mirror(ell((0.245, 1.35, 0.0), (0.045, 0.065, 0.045)))
    skin = tones(0xf4bd92, (0xff8f72, spot((0.15, 1.30, 0.20), 0.07)))
    k.on('head').sculpt(cut(0.012, un(0.03, skull, ear), mirror(ell(eye, er))), (-0.35, 1.05, -0.3), (0.35, 1.7, 0.4), 700, [(HIDE, skin)], h=0.016, sym=True, e=0.006)
    k.sculpt(ell((0, 1.325, 0.275), (0.062, 0.055, 0.06)), (-0.1, 1.25, 0.2), (0.1, 1.4, 0.36), 120, [(HIDE, tones(0xf09a72))], h=0.012)
    tache = mirror(snake([(0.0, 1.262, 0.265, 0.036), (0.07, 1.245, 0.265, 0.044), (0.17, 1.262, 0.215, 0.030), (0.255, 1.330, 0.190, 0.022), (0.235, 1.385, 0.200, 0.010)], 8))
    k.sculpt(tache, (-0.32, 1.18, 0.1), (0.32, 1.44, 0.34), 360, [(HIDE, tones(0xb8622a))], h=0.011, sym=True)
    k.sculpt(ell((0, 1.195, 0.225), (0.050, 0.022, 0.03)), (-0.1, 1.15, 0.16), (0.1, 1.24, 0.28), 50, [(GLOSS.but(col=MOUTH), None)], h=0.009)
    brow = mirror(snake([(0.045, 1.478, 0.225, 0.014), (0.10, 1.496, 0.215, 0.018), (0.15, 1.475, 0.18, 0.010)], 5))
    k.sculpt(brow, (-0.2, 1.42, 0.12), (0.2, 1.55, 0.28), 110, [(HIDE, tones(0xb8622a))], h=0.009, sym=True)
    for s in (1, -1):
        eyeball(k, (eye[0] * s, eye[1], eye[2]), er, (0.12 * s, 0, 1), 0x4a7a3a, 0x1c3010, lod, back=98, pupil=30, rim=48, seg=16)
    puff = un(0.05, *[ell((math.cos(a) * 0.15, 1.80, math.sin(a) * 0.15 - 0.02), (0.135, 0.13, 0.135)) for a in np.linspace(0, TAU, 7)[:-1]], ell((0, 1.86, -0.02), (0.16, 0.13, 0.16)))
    k.sculpt(un(0.03, disc((0, 1.60, -0.02), 0.235, 0.20, 0.04, 1), puff), (-0.4, 1.45, -0.42), (0.4, 2.05, 0.4), 620, [(HIDE, tones(0xffffff, (0xdcd6ea, lambda P, N: 0.6 * np.clip(-N[:, 1] + 0.1, 0, 1))))], h=0.02)
    arm = un(0.03, snake([(0.31, 0.99, 0.0, 0.105), (0.45, 0.84, 0.06, 0.092), (0.47, 0.72, 0.20, 0.080)], 8))
    hand = un(0.02, ell((0.465, 0.69, 0.285), (0.068, 0.060, 0.075)), ell((0.405, 0.72, 0.29), (0.028, 0.026, 0.045)))
    for s, n in ((1, 'L'), (-1, 'R')):
        with k.at(sc=(s, 1, 1)):
            k.on('arm' + n).sculpt(arm, (0.15, 0.55, -0.15), (0.6, 1.15, 0.4), 280, [(HIDE, white)], h=0.018)
            k.sculpt(hand, (0.3, 0.55, 0.15), (0.6, 0.8, 0.42), 160, [(HIDE, skin)], h=0.013)


# ------------------------------------------------------------------ fruit that moves
@model('melon', at='centre', fit=(1.7, 1.7, 1.7), reach=0.6)
def _(k, lod):
    f = ell((0, 0, 0), (0.85, 0.85, 0.85))
    st = lambda p: np.cos(np.arctan2(p[:, 2], p[:, 1]) * 9 + 0.9 * noise3(p, 3.2, 4) + 0.5 * noise3(p, 7.0, 6)) - 0.12
    k.sculpt(f, (-1, -1, -1), (1, 1, 1), 900, [(GLOSS, shade(0x5fae3a, 0x8fd455, lambda P, N: 0.5 + 0.5 * noise3(P, 4, 2))), (lambda p: 0.05 * st(p), GLOSS, shade(0x17592b, 0x237a38, lambda P, N: 0.5 + 0.5 * noise3(P, 5, 3)))], h=0.05, line=0.11, far=0.5)
    k.sculpt(ell((0.845, 0, 0), (0.05, 0.10, 0.10)), (0.75, -0.15, -0.15), (0.95, 0.15, 0.15), 40, [(SKIN.but(col=0xd8c06a), None)], h=0.02)
    horn(k, [(-0.80, 0, 0, 0.055), (-0.92, 0.03, 0.0, 0.040), (-0.99, 0.12, 0.03, 0.030)], SKIN.but(col=0x5f7a2c), 7, 4)


@model('orange', at='centre', reach=0.5)
def _(k, lod):
    r = 0.46
    f = lambda p: ell((0, 0, 0), (r, r * 0.95, r))(p) + 0.05 * np.exp(-((p[:, 0] ** 2 + p[:, 2] ** 2) / 0.012)) * (p[:, 1] > 0) + 0.004 * noise3(p, 26, 1)
    k.sculpt(f, (-0.6, -0.6, -0.6), (0.6, 0.6, 0.6), 520, [(GLOSS, shade(0xff7a12, 0xffa62e, lambda P, N: 0.5 + 0.6 * N[:, 1]))], h=0.03, far=0.5)
    horn(k, [(0, 0.39, 0, 0.030), (0.01, 0.47, 0, 0.022)], SKIN.but(col=0x6a5a2a), 6, 2)
    for a, L_ in ((0.3, 0.34), (2.5, 0.28)):
        k.grid(lambda u, v, a=a, L_=L_: (math.cos(a) * v * L_ - math.sin(a) * (u - 0.5) * 0.20 * math.sin(PI * (0.08 + 0.9 * v)), 0.44 + 0.10 * math.sin(v * 2.4) - abs(u - 0.5) * -0.05, math.sin(a) * v * L_ + math.cos(a) * (u - 0.5) * 0.20 * math.sin(PI * (0.08 + 0.9 * v))), 4, 6, GLOSS.but(col=0x4f9a2e, angle=70), both=True)


@model('pizza', at='centre', org=(0, 0.16, 0), reach=0.5)
def _(k, lod):
    R_ = 1.26
    rd = lambda p: np.hypot(p[:, 0], p[:, 2])
    base = disc((0, 0.08, 0), R_ - 0.04, 0.12, 0.05, 1)
    rim = lambda p: np.hypot(rd(p) - R_ + 0.12 - 0.02 * noise3(p, 3, 1), (p[:, 1] - 0.12) * 1.15) - 0.115 - 0.018 * noise3(p, 5, 2)
    f = un(0.03, base, rim)
    cheese = lambda p: np.maximum(rd(p) - (R_ - 0.25 + 0.045 * noise3(p, 6, 5)), 0.10 - p[:, 1])
    sauce = lambda p: np.maximum(rd(p) - (R_ - 0.19 + 0.02 * noise3(p, 6, 8)), 0.10 - p[:, 1])
    k.sculpt(f, (-1.4, -0.1, -1.4), (1.4, 0.35, 1.4), 1000, [(HIDE, tones(shade(0xc97a2e, 0xf2bb66, lambda P, N: 0.4 + 0.5 * N[:, 1] + 0.4 * noise3(P, 5, 3)))), (sauce, GLOSS.but(col=0xd8351c), None), (cheese, GLOSS, shade(0xffb52e, 0xffe07a, lambda P, N: 0.5 + 0.7 * noise3(P, 4, 6)))], h=0.045, line=0.12, far=0.4)
    r = np.random.default_rng(4)
    for i, (a, q) in enumerate(((0.2, 0.62), (1.3, 0.72), (2.35, 0.60), (3.3, 0.74), (4.35, 0.62), (5.4, 0.72), (0.9, 0.16))):
        x, z = math.cos(a) * q, math.sin(a) * q
        k.lathe([(0.0, 0.0), (0.185, 0.0), (0.20, 0.022), (0.185, 0.040), (0.15, 0.032), (0.0, 0.028)], x, 0.142, z, GLOSS.but(col=[0xc8301f, 0xd83c26][i % 2]), seg=18, cap=False)
    for i in range(8 if lod == 0 else 0):
        a, q = i * 2.4 + 0.7, 0.30 + 0.62 * ((i * 0.37) % 1)
        with k.at(math.cos(a) * q, 0.16, math.sin(a) * q, ry=a * 2):
            if i % 2:
                k.grid(lambda u, v: ((u - 0.5) * 0.15 * math.sin(PI * (0.1 + 0.85 * v)), 0.03 * math.sin(v * 3) + abs(u - 0.5) * 0.05, v * 0.24 - 0.12), 4, 5, GLOSS.but(col=0x3f9a34, angle=80), both=True)
            else:
                k.tube([(math.cos(t) * 0.055, 0.012, math.sin(t) * 0.055) for t in np.linspace(0, TAU, 11)], 0.026, GLOSS.but(col=0x2c2a3a), seg=6)


# ------------------------------------------------------------------ carts, crates and stalls
def wheel_(k, x, y, z, r, axis, lod, col=RED_):
    with k.at(x, y, z, rz=PI / 2 if axis == 'x' else 0, rx=PI / 2 if axis == 'z' else 0):
        k.lathe([(r, -0.04), (r + 0.012, 0), (r, 0.04), (r * 0.84, 0.045), (r * 0.80, 0.0), (r * 0.84, -0.045), (r, -0.04)], 0, 0, 0, S_.gloss(col), seg=22, cap=False)
        for i in range(8 if lod == 0 else 4):
            with k.at(0, 0, 0, ry=i / (8 if lod == 0 else 4) * TAU):
                k.box(0.04, 0.035, r * 0.74, 0, -0.017, r * 0.46, PAINTW.but(col=CREAM_), r=0.008)
        k.lathe([(0, -0.07), (0.05, -0.065), (0.075, -0.04), (0.075, 0.04), (0.05, 0.065), (0, 0.07)], 0, 0, 0, BRASS, seg=12, cap=False)


def heap(k, lod, x, y, z, w, d, n, r, seed=0, cols=PAL, dome=0.3):
    q = np.random.default_rng(seed + 5)
    n = max(3, int(n * (1 if lod == 0 else 0.35)))
    for i in range(n):
        a, t = i * 2.39996, math.sqrt((i + 0.5) / n)
        s = r * q.uniform(0.85, 1.2) * (1 if lod == 0 else 1.5)
        k.blob(s, x + math.cos(a) * t * w / 2, y + dome * (1 - t * t) + s * 0.4, z + math.sin(a) * t * d / 2, GLOSS.but(col=cols[int(q.integers(0, len(cols)))], angle=80), sub=2 if lod == 0 else 1, sc=(1, 0.95, 1))


@model('fcart', fit=(2.2, 2.45, 1.5), reach=1.0)
def _(k, lod):
    """a fruit cart that rolls across the street: long along x, its wheels turning that way"""
    k.box(1.95, 0.46, 1.10, 0, 0.42, 0, PAINTW.but(col=TEAL_), r=0.05)
    for s in (1, -1):
        with k.at(0, 0, 0, ry=0 if s > 0 else PI):
            for i in range(3):
                k.shape([S_.rrect((i - 1) * 0.60, 0.65, 0.50, 0.30, 0.06, 3), S_.rrect((i - 1) * 0.60, 0.65, 0.40, 0.20, 0.04, 3)], 0.03, PAINTW.but(col=CREAM_), bevel=0.01, z=0.575)
            k.box(2.05, 0.13, 0.05, 0, 0.88, 0.58, PAINTW.but(col=SUN_), r=0.02)
        for z in (0.62, -0.62):
            wheel_(k, s * 0.62, 0.36, z, 0.35, 'z', lod)
    k.box(2.05, 0.06, 1.16, 0, 0.86, 0, OAK, r=0.02)
    for i, c in enumerate(([0xf08a24, 0xf59a32], [0xe2402f, 0xc92f35], [0xf5cf3a, 0xf2c22c])):
        heap(k, lod, (i - 1) * 0.64, 0.92, 0, 0.60, 0.98, 20, 0.105, i, c, 0.26)
    k.lathe([(0.03, 0), (0.03, 1.02)], 0, 0.92, 0, WHITEW, seg=8)
    n = 10
    for i in range(n):
        a0, a1 = i / n * TAU, (i + 1) / n * TAU
        k.grid(lambda u, v, a0=a0, a1=a1: (math.cos(a0 + (a1 - a0) * u) * v * 1.12, 2.40 - 0.44 * v ** 1.6 - 0.03 * math.sin(PI * u) * v, math.sin(a0 + (a1 - a0) * u) * v * 0.78), 4, 6, CLOTH.but(col=[RED_, CREAM_][i % 2]), both=lod == 0)
    k.blob(0.05, 0, 2.43, 0, BRASS, sub=2)


@model('tower', org=(0, 0, 0.45), reach=1.0)
def _(k, lod):
    """nine crates balanced one on the other: 5 m that want to fall. Its foot is the origin, it stands centred on x"""
    q = np.random.default_rng(9)
    cols = [0xf08a24, 0, 0xe2402f, 0, 0x7fb53c, 0, 0xf5c83a, 0, 0xf08a24]
    for i in range(9):
        S_.crate(k, float(q.uniform(-0.07, 0.07)), i * 0.555, float(q.uniform(-0.05, 0.05)), float(q.uniform(-0.28, 0.28)), fill=cols[i] if i == 8 else 0, w=0.94, h=0.55, d=0.84)
    for i in (2, 5):
        k.box(1.02, 0.06, 0.92, 0, i * 0.555 - 0.03, 0, PAINTW.but(col=[RED_, 0, 0, SUN_][i - 2]), r=0.02)


@model('deck', fit=(2.4, 3.0, 4.0), reach=1.4)
def _(k, lod):
    """4 m of covered stalls with a boardwalk on top (tiles along z): blocked below, a road above"""
    with k.at(0, 0, -2):
        for sx in (-1, 1):
            for z in (-1.7, 0, 1.7):
                k.box(0.12, 2.72, 0.12, sx * 1.06, 0, z, WHITEW, r=0.02, skip='b')
        for i in range(10):
            k.box(2.34, 0.10, 0.385, 0, 2.90, -1.8 + i * 0.4, OAK.but(col=[0xffffff, 0xf0e2cc][i % 2]), r=0.02)
        for sx in (-1, 1):
            k.box(0.10, 0.20, 4.0, sx * 1.10, 2.70, 0, PAINTW.but(col=TEAL_), r=0.02)
            n = 8                        # a scalloped, striped valance on both sides
            for i in range(n):
                z0 = -2 + i * 4 / n
                k.grid(lambda u, v, z0=z0, sx=sx: (sx * (1.16 + 0.05 * v), 2.74 - v * (0.34 + 0.12 * math.sin(PI * u)), z0 + u * 4 / n), 6, 2, CLOTH.but(col=[RED_, CREAM_][i % 2]), both=True)
        n = 5
        for zf in (2.0, -2.0):
            for i in range(n):
                x0 = -1.17 + i * 2.34 / n
                k.grid(lambda u, v, x0=x0, zf=zf: (x0 + u * 2.34 / n, 2.86 - v * (0.36 + 0.12 * math.sin(PI * u)), zf * (1 + 0.005 * v)), 6, 2, CLOTH.but(col=[RED_, CREAM_][i % 2]), both=True)
        k.box(2.0, 0.74, 3.7, 0, 0, 0, PAINTW.but(col=0x2a7fa8), r=0.04, skip='b')
        for i in range(4):
            heap(k, lod, 0, 0.76, 1.40 - i * 0.93, 1.75, 0.84, 24, 0.115, i, [[0xf08a24, 0xf59a32], [0xe2402f, 0xc92f35], [0x7fb53c, 0x9acb4a], [0xf5cf3a, 0xf2c22c]][i], 0.42)
        k.box(1.94, 0.10, 0.05, 0, 0.70, 1.86, PAINTW.but(col=SUN_), r=0.02)
        for i in (-1, 1):
            S_.crate(k, i * 0.47, 0, 1.97 - 0.36, i * 0.04, fill=0, w=0.84, h=0.5, d=0.6)


@model('awning', fit=(2.36, 1.12, 2.5), reach=0.9)
def _(k, lod):
    """a low market awning, stretched tight: it throws whoever lands on it back up"""
    with k.at(0, 0, -1.25):
        for sx in (-1, 1):
            for z, h in ((1.1, 0.74), (-1.1, 0.98)):
                k.lathe([(0.055, 0), (0.05, h)], sx * 1.06, 0, z, WHITEW, seg=10)
                k.blob(0.085, sx * 1.06, h + 0.02, z, BRASS, sub=2)
            k.tube([(sx * 1.06, 0.74, 1.1), (sx * 1.06, 0.98, -1.1)], 0.045, WHITEW, seg=8)
        n = 7
        y = lambda u, v: 0.98 - 0.24 * v - 0.13 * math.sin(PI * u) * math.sin(PI * v)
        for i in range(n):
            f = lambda u, v, i=i: (-1.09 + 2.18 * (i + u) / n, y((i + u) / n, v) + 0.045, -1.13 + 2.26 * v)
            k.grid(f, 2, 12, CLOTH.but(col=[SUN_, CREAM_][i % 2], glow=0.05), both=True)
            k.grid(lambda u, v, i=i: (-1.09 + 2.18 * (i + u) / n, 0.785 - v * (0.24 + 0.09 * math.sin(PI * u)), 1.135 + 0.03 * v), 4, 2, CLOTH.but(col=[SUN_, CREAM_][i % 2]), both=True)
        S_.crate(k, -0.42, 0, 0.1, 0.1, fill=0, w=0.8, h=0.42, d=0.7)
        S_.crate(k, 0.46, 0, -0.1, -0.1, fill=0, w=0.8, h=0.42, d=0.7)


@model('dcart', org=(0, 0, 0), reach=0.7, light=0.1)
def _(k, lod):
    """the runaway delivery cart he rides, centred on him, nose toward -z"""
    side = [(-1.05, 0.34), (0.86, 0.34), (0.98, 0.92), (-1.05, 0.92), (-1.22, 0.72)]
    for s in (1, -1):
        with k.at(s * 0.66, 0, 0, ry=PI / 2):
            k.shape([[(-x, y) for x, y in side][::-1]], 0.07, PAINTW.but(col=RED_), bevel=0.02, skip_back=False)
        k.box(0.10, 0.07, 1.95, s * 0.66, 0.92, 0.02, PAINTW.but(col=SUN_), r=0.03)
        for z in (-0.72, 0.62):
            wheel_(k, s * 0.80, 0.33, z, 0.32, 'x', lod, SUN_)
    k.box(1.30, 0.62, 0.07, 0, 0.32, 0.90, PAINTW.but(col=RED_), r=0.02)
    k.box(1.30, 0.56, 0.07, 0, 0.34, -1.06, PAINTW.but(col=RED_), r=0.02)
    k.box(1.34, 0.06, 1.95, 0, 0.30, -0.05, OAK, r=0.01)
    k.lathe([(0.0, 0.13), (0.10, 0.11), (0.14, 0.02), (0.17, 0.0)], 0, 0.93, -1.04, BRASS, seg=18)
    k.shape([[(math.cos(a) * (0.21 if i % 2 else 0.10), math.sin(a) * (0.21 if i % 2 else 0.10)) for i, a in enumerate(np.linspace(PI / 2, PI / 2 + TAU, 11)[:-1])]], 0.03, GLOSS.but(col=SUN_), bevel=0.008, x=0, y=0.62, z=0.965)
    k.tube([(0.55, 0.9, 0.86), (0.57, 2.05, 0.92)], 0.022, WHITEW, seg=7)
    k.grid(lambda u, v: (0.57 - u * 0.02, 2.02 - v * 0.34 + 0.05 * math.sin(u * 5) * u, 0.92 + u * 0.62), 8, 3, CLOTH.but(col=SUN_, sway=0.35), both=True)
    heap(k, lod, 0.0, 0.34, -0.62, 1.1, 0.6, 12, 0.11, 3, PAL, 0.12)


@model('heapBig', lods=1, fit=(7.6, 3.6, 4.4), reach=1.6)
def _(k, lod):
    """the great fruit mountain at the end of the market"""
    base = lambda p: ell((0, 0, 0), (3.7, 3.15, 2.0))(p)
    k.sculpt(both(0.05, base, lambda p: -p[:, 1]), (-4, -0.1, -2.3), (4, 3.4, 2.3), 420, [(HIDE, tones(0x9a4a1a))], h=0.12)
    q = np.random.default_rng(7)
    n = 250
    for i in range(n):
        y = 1 - (i + 0.5) / n
        a = i * 2.39996
        s = math.sqrt(1 - y * y)
        big = i % 9 == 0
        r = q.uniform(0.40, 0.52) if big else q.uniform(0.20, 0.31)
        x, z = math.cos(a) * s * 3.7, math.sin(a) * s * 2.0
        if z < -1.3:
            continue
        c = [0x3f9a3c, 0x5fae3a][i % 2] if big else PAL[int(q.integers(0, 5))]
        k.blob(r, x, max(r * 0.6, y * 3.15), z, GLOSS.but(col=c, angle=80), sub=2, sc=(1, 0.93, 1))


# ------------------------------------------------------------------ things to touch
@model('gong', fit=(2.5, 3.3, None), reach=0.8, light=0.1, tree=dict(disc=((0, 2.62, -0.2), '')))
def _(k, lod):
    for sx in (-1, 1):
        k.on('').box(0.18, 2.95, 0.20, sx * 1.12, 0, -0.2, PAINTW.but(col=RED_), r=0.04, skip='b')
        k.box(0.32, 0.16, 0.62, sx * 1.12, 0, -0.2, PAINTW.but(col=SUN_), r=0.04, skip='b')
        k.blob(0.13, sx * 1.12, 3.05, -0.2, BRASS, sub=2)
    k.box(2.56, 0.18, 0.20, 0, 2.72, -0.2, PAINTW.but(col=RED_), r=0.04)
    k.on('disc')
    for s in (-1, 1):
        k.tube([(s * 0.36, 2.74, -0.2), (s * 0.40, 2.30, -0.2)], 0.022, IRON, seg=6)
    with k.at(0, 1.66, -0.2, rx=PI / 2):
        k.lathe([(0, -0.03), (0.66, -0.03), (0.76, 0.02), (0.76, 0.07), (0.68, 0.055), (0.30, 0.06), (0.27, 0.10), (0.16, 0.14), (0, 0.15)], 0, 0, 0, GLOSS.but(col=0xffc22e, glow=0.12), seg=36, cap=False)


@model('pad', fit=(1.9, 0.30, 1.9), reach=0.4, light=0.2, tree=dict(cap=((0, 0.10, -0.95), '')))
def _(k, lod):
    with k.at(0, 0, -0.95):
        k.on('').lathe([(0.95, 0), (0.95, 0.07), (0.88, 0.12), (0.74, 0.12), (0.72, 0.06)], 0, 0, 0, PAINTW.but(col=SUN_), seg=36, cap=False)
        k.on('cap').lathe([(0.72, 0.03), (0.72, 0.18), (0.66, 0.24), (0.40, 0.29), (0, 0.30)], 0, 0, 0, GLOSS.but(col=RED_, glow=0.16), seg=36, cap=False)


@model('juicer', lods=1, freex=True, org=(0, 0, 0), reach=1.4, light=0.1, tree=dict(lever=((-1.35, 1.35, 0.55), '')))
def _(k, lod):
    """the juice machine: one peck at the lever and it spits oranges. The barrel points along +z"""
    ORG = GLOSS.but(col=0xff9a1f, glow=0.06)
    k.on('').box(3.0, 0.40, 2.7, 0, 0, 0, PAINTW.but(col=0x2a6f8f), r=0.08, skip='b')
    k.lathe([(1.22, 0.4), (1.25, 0.9), (1.12, 1.5), (1.05, 1.62)], 0, 0, 0, S_.gloss(TEAL_), seg=36, cap=False)
    k.lathe([(1.08, 1.60), (1.16, 1.66), (1.16, 1.78), (1.08, 1.84)], 0, 0, 0, BRASS, seg=36, cap=False)
    k.lathe([(1.02, 1.82), (1.16, 2.25), (1.16, 2.95), (0.95, 3.42), (0.70, 3.55)], 0, 0, 0, ORG, seg=36, cap=False)
    for y in (2.2, 2.98):
        k.lathe([(1.15, 0), (1.21, 0.03), (1.21, 0.11), (1.15, 0.14)], 0, y, 0, BRASS, seg=36, cap=False)
    k.lathe([(0.66, 3.52), (0.74, 3.60), (1.12, 4.18), (1.18, 4.18), (1.18, 4.26), (1.10, 4.26), (0.60, 3.60)], 0, 0, 0, BRASS, seg=32, cap=False)
    heap(k, lod, 0, 3.98, 0, 1.7, 1.7, 26, 0.24, 2, [0xff8a1f, 0xffa22e], 0.30)
    with k.at(0, 1.22, 1.0, rx=PI / 2 - 0.10):       # the barrel
        k.lathe([(0.42, -0.2), (0.42, 1.05), (0.60, 1.42), (0.60, 1.52), (0.46, 1.52), (0.36, 1.05), (0.36, 0.2)], 0, 0, 0, S_.gloss(RED_), seg=28, cap=False)
        for y in (0.25, 0.80):
            k.lathe([(0.42, 0), (0.47, 0.02), (0.47, 0.10), (0.42, 0.12)], 0, y, 0, BRASS, seg=28, cap=False)
        k.lathe([(0.36, 0.2), (0, 0.2)], 0, 0, 0, SKIN.but(col=0x2a1610), seg=20, cap=False)
    for s in (-1, 1):                      # friendly rivet eyes: the machine has a face
        with k.at(s * 0.48, 2.62, 1.06, rx=PI / 2 - 0.02, ry=s * 0.42):
            k.lathe([(0.27, -0.10), (0.27, 0.05), (0.22, 0.09), (0.20, 0.06)], 0, 0, 0, BRASS, seg=24, cap=False)
            k.lathe([(0.21, 0.055), (0, 0.075)], 0, 0, 0, GLOSS.but(col=0xffffff, glow=0.15), seg=24, cap=False)
            k.lathe([(0.10, 0.085), (0, 0.105)], 0, 0, 0.02, GLOSS.but(col=0x1c1420), seg=18, cap=False)
    k.tube([(1.0, 1.0, -0.5), (1.55, 1.1, -0.5), (1.62, 2.2, -0.5), (1.55, 3.1, -0.45), (1.0, 3.2, -0.4)], 0.13, BRASS, seg=12)
    k.on('lever')
    k.box(0.36, 0.36, 0.20, -1.35, 1.17, 0.55, IRON, r=0.05)
    k.tube([(-1.35, 1.35, 0.60), (-1.42, 2.25, 0.86)], 0.055, BRASS, seg=10)
    k.blob(0.19, -1.43, 2.34, 0.89, GLOSS.but(col=RED_, glow=0.12), sub=3)


@model('oven', lods=1, freex=True, org=(0, 0, 0), reach=1.2)
def _(k, lod):
    """the pizza oven: a brick dome with a glowing mouth toward +z, and a counter beside it"""
    k.box(2.7, 0.95, 2.2, 0, 0, 0, Mat(STONE, 0xf0dcc0), r=0.06, skip='b')
    k.box(2.9, 0.12, 2.4, 0, 0.92, 0, Mat(TRIM, 0xfbf1df), r=0.04)
    dome = both(0.02, ell((0, 1.0, -0.05), (1.22, 1.25, 1.02)), lambda p: 1.02 - p[:, 1])
    mouth = both(0.02, ell((0, 1.02, 0.9), (0.56, 0.62, 0.75)), lambda p: 1.0 - p[:, 1])
    k.sculpt(cut(0.04, dome, mouth), (-1.4, 0.95, -1.2), (1.4, 2.4, 1.2), 900, [(Mat(PLASTER, 0xffffff, uvs=0.6), tones(0xe9825a, (0xf6b488, lambda P, N: 0.6 * smooth(0.0, 1.0, N[:, 1])))), (grow(mouth, 0.01), SKIN.but(col=0xff9a3a, glow=0.85), None)], h=0.05, line=0.12)
    for i in range(9):
        a = (i + 0.5) / 9 * PI
        with k.at(math.cos(a) * 0.63, 1.02 + math.sin(a) * 0.68, 0.86, rz=a - PI / 2):
            k.box(0.20, 0.20, 0.30, 0, -0.10, 0, Mat(TRIM, [0xd9694a, 0xe8b088][i % 2]), r=0.03)
    k.lathe([(0.20, 2.05), (0.18, 2.9), (0.26, 2.95), (0.26, 3.05), (0.16, 3.05)], 0.35, 0, -0.35, Mat(TRIM, 0xe8b088), seg=16)


@model('gate', org=(0, 0, 0), reach=1.2, light=0.12)
def _(k, lod):
    """the checkpoint: a gate of striped cloth and lanterns over the whole road"""
    for s in (-1, 1):
        with k.at(s * 4.25, 0, 0):
            k.box(0.9, 0.5, 0.9, 0, 0, 0, PAINTW.but(col=TEAL_), r=0.06, skip='b')
            heap(k, lod, 0, 0.5, 0, 0.7, 0.7, 14, 0.13, 3 + s, PAL, 0.22)
            k.lathe([(0.13, 0.4), (0.11, 5.3)], 0, 0, 0, WHITEW, seg=14)
            for i in range(9):
                k.tube([(math.cos(a) * 0.125, 0.6 + i * 0.5 + (a / TAU) * 0.25, math.sin(a) * 0.125) for a in np.linspace(0, TAU, 9)], 0.035, PAINTW.but(col=RED_), seg=5)
            k.blob(0.24, 0, 5.45, 0, GLOSS.but(col=SUN_, glow=0.15), sub=3)
    n = 16
    arc = lambda u: (-4.25 + 8.5 * u, 4.75 + 0.75 * math.sin(PI * u))
    for f in ((0.06, 1), (-0.06, -1)):
        for i in range(n):
            k.grid(lambda u, v, i=i, f=f: (arc((i + u) / n)[0], arc((i + u) / n)[1] - v * (0.62 + 0.16 * math.sin(PI * u)), f[0] + 0.05 * f[1] * math.sin(v * 2)), 6, 3, CLOTH.but(col=[RED_, CREAM_][i % 2]), both=True)
    k.tube([(*arc(u), 0) for u in np.linspace(0, 1, 25)], 0.085, PAINTW.but(col=SUN_), seg=8)
    k.shape([[(math.cos(a) * (0.62 if i % 2 == 0 else 0.29), math.sin(a) * (0.62 if i % 2 == 0 else 0.29)) for i, a in enumerate(np.linspace(PI / 2, PI / 2 + TAU, 11)[:-1])]], 0.16, GLOSS.but(col=SUN_, glow=0.2), bevel=0.04, x=0, y=5.72, z=-0.08)
    for u in (0.16, 0.33, 0.67, 0.84):
        x, y = arc(u)
        k.blob(0.17, x, y - 0.95, 0, GLOSS.but(col=0xffe2a0, glow=0.75), sub=2, sc=(1, 1.15, 1))
        k.tube([(x, y - 0.1, 0), (x, y - 0.8, 0)], 0.012, IRON, seg=4)


@model('peel', org=(0, 0, 0), reach=0.3, light=0.12)
def _(k, lod):
    """a banana peel, big enough to be seen from afar"""
    skin = tones(0xffd52e, (0xfff2b8, lambda P, N: np.clip(-N[:, 1] * 3, 0, 1)), (0x8a5a1e, lambda P, N: smooth(0.70, 0.80, np.hypot(P[:, 0], P[:, 2]))))
    arms = [snake([(0, 0.40, 0, 0.085), (math.cos(a) * 0.22, 0.42, math.sin(a) * 0.22, 0.11), (math.cos(a) * 0.48, 0.20, math.sin(a) * 0.48, 0.12), (math.cos(a) * 0.80, 0.045, math.sin(a) * 0.80, 0.045)], 8) for a in (0.3, 1.9, 3.4, 4.9)]
    k.sculpt(un(0.05, *arms, snake([(0, 0.40, 0, 0.09), (0.03, 0.58, 0, 0.05), (0.06, 0.66, 0.02, 0.04)], 4)), (-0.95, -0.1, -0.95), (0.95, 0.75, 0.95), 620, [(GLOSS, skin)], h=0.022, e=0.008, far=0.4)


# ------------------------------------------------------------------ small treasures
@model('hat', at='centre', org=(0, 0, 0), reach=0.3, light=0.15)
def _(k, lod):
    """his straw hat: the origin sits on the crown of the head"""
    rd = lambda p: np.hypot(p[:, 0], p[:, 2])
    brim = lambda p: np.maximum(np.abs(p[:, 1] + 0.02 - 0.045 * smooth(0.16, 0.34, rd(p)) * np.cos(np.arctan2(p[:, 0], p[:, 2]) * 2)) - 0.013, rd(p) - 0.33)
    crown_ = cut(0.01, both(0.02, ell((0, 0.02, 0), (0.200, 0.165, 0.200)), lambda p: -p[:, 1] - 0.02), ell((0, -0.02, 0), (0.180, 0.17, 0.180)))
    straw = Mat(WICKER, 0xffffff, uvs=0.35, angle=80)
    k.sculpt(un(0.02, brim, crown_), (-0.4, -0.12, -0.4), (0.4, 0.25, 0.4), 760, [(straw, tones(0xffdc86, (0xe8b04c, lambda P, N: 0.6 * smooth(0.22, 0.34, rd(P))))), (lambda p: np.maximum(np.maximum(rd(p) - 0.226, 0.012 - p[:, 1]), p[:, 1] - 0.070), HIDE, tones(0xf0452e))], h=0.014, line=0.05, e=0.006)


@model('gold', at='centre', fit=(None, 1.15, None), reach=0.3, light=0.25)
def _(k, lod):
    """the golden pineapple that hides on the hard roads"""
    ph = lambda p: np.arctan2(p[:, 2], p[:, 0])
    f = lambda p: ell((0, 0, 0), (0.29, 0.37, 0.29))(p) - 0.020 * np.abs(np.sin(ph(p) * 4 + p[:, 1] * 13)) * np.abs(np.sin(ph(p) * 4 - p[:, 1] * 13))
    k.sculpt(f, (-0.4, -0.5, -0.4), (0.4, 0.5, 0.4), 760, [(GLOSS.but(glow=0.22), shade(0xffae12, 0xffe25a, lambda P, N: 0.5 + 0.6 * N[:, 1]))], h=0.02, e=0.008, far=0.4)
    for j, (n, L_, up) in enumerate(((7, 0.26, 0.45), (6, 0.32, 0.9), (4, 0.36, 1.5))):
        for i in range(n if lod == 0 else 3):
            a = i / n * TAU + j * 0.5
            d = A3(math.cos(a), up, math.sin(a))
            d /= np.linalg.norm(d)
            horn(k, [(0, 0.34, 0, 0.055), (d[0] * L_ * 0.6, 0.34 + d[1] * L_ * 0.6, d[2] * L_ * 0.6, 0.042), (d[0] * L_ * 1.15, 0.34 + d[1] * L_, d[2] * L_ * 1.15, 0.010)], GLOSS.but(col=0x3fbf5a, glow=0.10), 6, 4)


if __name__ == '__main__':
    av = sys.argv[sys.argv.index('--') + 1:]
    realms.main(av[0], av[1].split(',') if len(av) > 1 else None)
