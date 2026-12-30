"""The stylised head: the MakeHuman child head pushed to animated-film proportions, sculpted brows and lashes, eyes, and the
face's morph targets. All shape numbers are in units of the eye distance; the photos are looked at, never sampled."""
import math
import numpy as np
import sculpt as S
from sculpt import sstep, spline, length
import mhbase

# z: base height -> new height; w / dp: width and depth multipliers by (new) height; eye: size, spread, tilt; nose / mouth: size and shift
LOOK = {
    'faris': dict(H=0.291, z=[(-1.45, -1.34), (-1.07, -0.98), (-0.74, -0.64), (-0.3, -0.27), (0, 0), (0.42, 0.42), (1.1, 1.12), (1.87, 1.96)],
                  w=[(-1.7, 0.98), (-1.25, 1.13), (-0.8, 1.09), (-0.3, 1.04), (0.3, 1.02), (1.2, 1.06), (2.1, 1.06)],
                  eye=1.36, tall=1.42, spread=0.07, wide=0.65, tilt=0.03, nose=(1.0, 1.02), nose_z=0.02, mouth=(0.86, 0.72), mouth_z=0.03, pull=0.85, cheek=0.06, chin=0.03,
                  ear=(1.05, 0.10), lash=0.036,
                  brow=[(0.25, 0.50, 0.062), (0.50, 0.585, 0.082), (0.80, 0.60, 0.074), (1.08, 0.49, 0.045), (1.20, 0.41, 0.02)],
                  skin='#edb491', deep='#c97f5c', blush='#e4674f', blush_amt=0.50, lip='#cf7466', hair='#2a1a13'),
}


class Head:
    def __init__(self, kid):
        self.kid, self.L = kid, LOOK[kid]
        b = self.b = mhbase.base(kid)
        self.G, self.U = b['groups'], b['units']
        c0 = b['co'].astype(float)
        eye = c0[self.G['helper-l-eye']]
        e = (eye.min(0) + eye.max(0)) / 2
        self.d0, self.o0 = 2 * e[0], np.array([0, e[1], e[2]])
        L = self.L
        zmap = L['z']
        self.fz, self.fw = spline(zmap), spline(L['w'])
        self.u = L['H'] / (zmap[-1][1] - zmap[0][1])            # metres per unit
        self.chin = zmap[0][1]
        self.R = 0.282 * L['eye']
        self.eye = np.array([0.5 + L['spread'], 0.0, 0.0])
        self.rest = L['pull'] * self.U['pull'] + L['wide'] * (self.U['wideL'] + self.U['wideR'])
        self.c0 = c0
        self.lidfix = None

    def warp(self, c):
        """Base space (metres) -> head units (eye line at z = 0, eyes' centre at y = 0)."""
        L = self.L
        p = (np.asarray(c, float) - self.o0) / self.d0
        s = np.sign(p[:, 0])
        # vertical remap (straight on below the chin), then width by height
        z = p[:, 2]
        lo, hi = L['z'][0], L['z'][-1]
        nz = np.where(z < lo[0], z - lo[0] + lo[1], np.where(z > hi[0], z - hi[0] + hi[1], self.fz(z)))
        p[:, 2] = nz
        p[:, 0] *= self.fw(nz)
        # eyes apart, then each eye grows about its own centre in polar terms, so the lids stay on a sphere
        ax = np.abs(p[:, 0])
        near = np.exp(-(((ax - 0.5) / 0.42) ** 2 + (nz / 0.6) ** 2)) * sstep(0.9, 0.2, p[:, 1])
        ax = ax + L['spread'] * near * sstep(0.0, 0.3, ax)
        q0 = np.stack([ax, p[:, 1], nz], 1)
        q = q0 - self.eye
        r = np.maximum(length(q), 1e-6)
        fall = 1 - sstep(0.36, 1.05, r)
        el, az = np.arcsin(np.clip(q[:, 2] / r, -1, 1)), np.arctan2(q[:, 0], -q[:, 1])
        el2 = el * (1 + (L['tall'] - 1) * (1 - sstep(0.30, 0.62, r)) * np.cos(np.clip(el, -1.5, 1.5)) ** 0.5) + L['tilt'] * np.sin(az) * fall
        r2 = r * (1 + (L['eye'] - 1) * fall)
        q = np.stack([np.sin(az) * np.cos(el2), -np.cos(az) * np.cos(el2), np.sin(el2)], 1) * r2[:, None]
        p = q + self.eye
        p[:, 0] = ax + (p[:, 0] - ax) * sstep(0.0, 0.34, ax)          # the midline stays put: no crease on the nose bridge
        # a slim child's neck
        k = sstep(self.chin + 0.25, self.chin - 0.45, p[:, 2]) * sstep(0.1, 0.9, p[:, 1])
        p[:, 0] *= 1 - 0.30 * k
        p[:, 1] = 1.12 + (p[:, 1] - 1.12) * (1 - 0.22 * k)
        # nose: smaller, softer
        nz0 = self.fz(-0.62)
        k = np.exp(-((p[:, 0] / 0.42) ** 2 + ((p[:, 2] - nz0) / 0.36) ** 2)) * sstep(0.1, -0.35, p[:, 1])
        p[:, 0] *= 1 + (L['nose'][0] - 1) * k
        p[:, 1] = p[:, 1] + (-0.5 - p[:, 1]) * (1 - L['nose'][1]) * k
        p[:, 2] += L['nose_z'] * k
        # mouth
        mz = self.fz(-1.0)
        k = np.exp(-((p[:, 0] / 0.62) ** 2 + ((p[:, 2] - mz) / 0.30) ** 2)) * sstep(0.35, -0.2, p[:, 1])
        p[:, 0] *= 1 + (L['mouth'][0] - 1) * k
        p[:, 2] = p[:, 2] + (p[:, 2] - mz) * (L['mouth'][1] - 1) * k + L['mouth_z'] * k
        # cheeks and chin: rounder
        k = np.exp(-(((p[:, 0] - 0.82) / 0.42) ** 2 + ((p[:, 2] + 0.62) / 0.4) ** 2)) * sstep(0.9, 0.0, p[:, 1])
        p[:, 0] += L['cheek'] * k
        p[:, 1] -= L['cheek'] * 1.4 * k
        k = np.exp(-((p[:, 0] / 0.35) ** 2 + ((p[:, 2] - self.chin - 0.15) / 0.22) ** 2)) * sstep(0.6, 0.0, p[:, 1])
        p[:, 1] -= L['chin'] * k
        p[:, 0] *= np.where(s < 0, -1, 1)
        return p

    def build(self):
        """Returns the head mesh (units) with morph deltas and per-vertex masks."""
        G, U, L = self.G, self.U, self.L
        n = len(self.c0)
        base = self.warp(self.c0 + self.rest)
        body = np.zeros(n, bool)
        body[G['body']] = True
        zc = self.chin - 1.6
        use = body & (base[:, 2] > zc) & (np.abs(base[:, 0]) < 2.4)
        F = self.b['faces']
        ok = np.where(F >= 0, use[F], True).all(1)
        F = F[ok]
        ids = np.unique(F[F >= 0])
        re = -np.ones(n, int)
        re[ids] = np.arange(len(ids))
        F = np.where(F >= 0, re[F], -1)
        V = base[ids]
        o = S.new_mesh('headtmp', V, F)
        # masks
        def mask(name, it=0):
            m = np.zeros(n)
            m[G[name]] = 1
            m = m[ids]
            return S.relax(o, m, it, 0.6) if it else m
        ax = np.abs(V[:, 0])
        ed = length(np.stack([ax, V[:, 1], V[:, 2]], 1) - self.eye)
        lid = 1 - sstep(self.R * 1.25, self.R * 1.75, ed)
        lips, ears = mask('lips', 2), mask('ears', 3)
        # the mouth cavity: seen from the front it lies behind the face
        bvh = S.Surface(V, S.tris(o))
        inner = np.zeros(len(V), bool)
        for i in np.where((ax < 0.9) & (V[:, 2] < self.fz(-0.55)) & (V[:, 2] > self.chin - 0.1) & (V[:, 1] < 1.8) & (V[:, 1] > -0.52))[0]:
            inner[i] = all(bvh.ray(V[i] + np.array(d) * 0.02, d) is not None for d in ((0, -1, 0), (1, 0.01, 0), (-1, 0.01, 0), (0, 0.01, 1), (0, 0.01, -1)))
        keep = np.clip(np.maximum.reduce([lid, np.clip(lips * 1.3, 0, 1), np.clip(ears, 0, 1) * 0.85, inner * 1.0]), 0, 1)
        self.smooth_keep = keep
        fix = lambda X: S.relax(o, X, 10, 0.55, keep)
        V1 = fix(V)
        # ears: bigger, standing out
        k = np.clip(ears, 0, 1)
        root = np.array([1.36, 0.95, -0.35])
        q = np.stack([ax, V1[:, 1], V1[:, 2]], 1)
        w = k * sstep(1.25, 1.55, q[:, 0])
        q2 = root + (q - root) * L['ear'][0]
        q2[:, 0] += L['ear'][1] * sstep(0.7, 1.5, q[:, 1])
        q = q + (q2 - q) * w[:, None]
        V1 = np.stack([q[:, 0] * np.where(V[:, 0] < 0, -1, 1), q[:, 1], q[:, 2]], 1)
        self.o, self.F = o, F

        def lids_out(X):
            """Nothing of the lids may cut into the eyeball."""
            X = X.copy()
            sg = np.where(V[:, 0] < 0, -1.0, 1.0)
            c = np.stack([sg * self.eye[0], np.zeros(len(X)), np.zeros(len(X))], 1)
            r = length(X - c)
            m = (r < self.R * 1.045) & (lid > 0.5) & (X[:, 1] < 0.02)
            X[m] = c[m] + (X[m] - c[m]) * (self.R * 1.045 / r[m])[:, None]
            return X
        V1 = lids_out(V1)
        self.V, self.ids = V1, ids
        self.masks = dict(lid=lid, lips=lips, ears=np.clip(ears, 0, 1), inner=inner.astype(float), eyed=ed)
        self.morph = {}

        def unit(**kw):
            d = sum(U[k] * w for k, w in kw.items())
            X = fix(self.warp(self.c0 + self.rest + d)[ids]) - fix(V)
            return X
        lidY = lambda a: unit(closeL=a, closeR=a)
        half, full = lids_out(V1 + lidY(0.52)) - V1, lids_out(V1 + lidY(1.02)) - V1
        self.morph['blinkHalf'], self.morph['blink'] = half, full
        self.morph['smile'] = unit(pull=1.0 - 0.25, elev=0.25)
        self.morph['open'] = unit(jaw=0.55, pull=-0.35)
        self.morph['round'] = unit(purse=0.9, jaw=0.18)
        self.morph['sad'] = unit(depr=0.75, pull=-0.55)
        self.morph['browUp'] = unit(browUpL=1.1, browUpR=1.1)
        self.morph['browIn'] = unit(browInL=1.1, browInR=1.1)
        self.morph['happy'] = lids_out(V1 + unit(slitL=0.45, slitR=0.45, elev=0.25)) - V1
        # cheeks lift with the smile
        k = np.exp(-(((ax - 0.85) / 0.38) ** 2 + ((V1[:, 2] + 0.62) / 0.34) ** 2)) * sstep(0.9, 0.0, V1[:, 1])
        for m, a in (('smile', 0.07), ('happy', 0.05)):
            self.morph[m][:, 2] += a * k
            self.morph[m][:, 1] -= a * 0.6 * k
        S.set_co(o, V1)
        return self

    MIX = dict(blinkHalf=dict(closeL=0.52, closeR=0.52), blink=dict(closeL=1.02, closeR=1.02), happy=dict(slitL=0.45, slitR=0.45, elev=0.25), smile=dict(pull=0.75, elev=0.25),
               open=dict(jaw=0.55, pull=-0.35), round=dict(purse=0.9, jaw=0.18), sad=dict(depr=0.75, pull=-0.55), browUp=dict(browUpL=1.1, browUpR=1.1), browIn=dict(browInL=1.1, browInR=1.1))

    def lid_rim(self, name=None):
        """The upper lash line of his left eye: points on the lid's edge, inner to outer corner (optionally under a morph)."""
        d = self.rest + (sum(self.U[k] * w for k, w in self.MIX[name].items()) if name else 0)
        if not hasattr(self, 'rim'):
            g = self.G['helper-l-eyelashes-2']
            p = self.warp(self.c0 + self.rest)[g] - self.eye
            r = length(p)
            a = np.arctan2(p[:, 0], -p[:, 1])
            self.rim = []
            for lo, hi in zip(np.linspace(a.min(), a.max(), 14)[:-1], np.linspace(a.min(), a.max(), 14)[1:]):
                i = np.where((a >= lo) & (a <= hi))[0]
                if len(i):
                    self.rim.append(g[i[np.argmin(r[i])]])
        q = self.warp(self.c0 + d)[self.rim] - self.eye
        q = q / length(q)[:, None] * self.R * 1.13
        # a smooth curve through the rim, not its every wobble
        t = np.linspace(-1, 1, len(q))
        q = np.stack([np.polyval(np.polyfit(t, q[:, k], 4), np.linspace(-1, 1, 13)) for k in range(3)], 1)
        return q / length(q)[:, None] * self.R * 1.13 + self.eye

    def lashes(self):
        """One thick, soft lash line per upper lid, with its shape under every morph: v, f, {morph: delta}."""
        L = self.L
        def one(name):
            p = self.lid_rim(name)
            up = p - self.eye
            s = np.linspace(0, 1, len(p))
            p = p + np.array([0.05, -0.012, 0.035]) * (sstep(0.75, 1.0, s) ** 1.5)[:, None]          # a small flick at the outer corner
            w = lambda t: L['lash'] * (0.35 + 0.75 * math.sin(math.pi * min(1, 0.15 + 0.7 * t)))
            return S.sweep(p, up, w, lambda t: L['lash'] * 0.75, 6)
        v, f, _ = one(None)
        return v, f, {m: one(m)[0] - v for m in self.morph}

    def mouth(self):
        """Upper teeth and tongue: [(v, f, colour, {morph: delta})]. Hidden behind the closed lips."""
        m = self.masks['lips'] > 0.8
        lp = self.V[m]
        zl = float(np.median(lp[:, 2]))                                                  # the line between the lips
        yl = float(lp[np.abs(lp[:, 0]) < 0.08, 1].min())
        a = np.linspace(-1, 1, 13)
        arch = np.stack([0.40 * np.sin(a * 1.35), yl + 0.17 + 0.36 * (1 - np.cos(a * 1.35)), np.full(13, zl + 0.055)], 1)
        v = np.concatenate([arch + [0, 0.02, 0.09], arch, arch + [0, 0.05, 0.0]]) - np.repeat([[0, 0, 0], [0, 0, 0.085], [0, 0, 0.085]], 13, 0)
        f = [(r * 13 + i, r * 13 + i + 1, r * 13 + i + 14, r * 13 + i + 13) for r in (0, 1) for i in range(12)]
        drop = self.morph['open'][m & (self.V[:, 2] < zl) & (np.abs(self.V[:, 0]) < 0.12)].mean(0)
        z0 = {k: np.zeros_like(v) for k in self.morph}
        t, tf, _ = S.sweep([[0, yl + 0.70, zl - 0.04], [0, yl + 0.54, zl - 0.02], [0, yl + 0.42, zl - 0.05], [0, yl + 0.33, zl - 0.09]], np.tile([0, 0, 1.0], (4, 1)), lambda s: 0.20 * (1 - 0.35 * s ** 3), lambda s: 0.05, 8)
        dt = {k: np.zeros_like(t) for k in self.morph}
        dt['open'] = np.tile(drop * [0, 0.9, 0.86], (len(t), 1))
        return [(v, np.array(f), '#fff8ee', z0), (t, tf, '#d4626a', dt)]     # the dark behind them: the head's own back faces (js/faris.js)

    def brows(self, surf):
        k = np.array(self.L['brow'], float)
        c = S.curve(np.c_[k[:, 0], np.zeros(len(k)), k[:, 1]], 12)
        wd = np.interp(np.linspace(0, 1, 12), np.linspace(0, 1, len(k)), k[:, 2])
        hit = [surf.ray((x, -3, z), (0, 1, 0)) for x, _, z in c]
        p, nr = np.array([h[0] for h in hit]), np.array([h[1] for h in hit])
        nr = np.where((nr[:, 1] > 0)[:, None], -nr, nr)
        w = lambda t: float(np.interp(t, np.linspace(0, 1, 12), wd)) * (0.55 + 0.45 * min(1, t / 0.12))
        return S.sweep(p + nr * 0.012, nr, w, lambda t: 0.052 * (1 - 0.45 * t), 8)[:2]

    def surf(self):
        t = S.tris(self.o)
        return S.Surface(self.V, t)

    def color(self, V=None, masks=None, nrm=None):
        L, H = self.L, S.hexl
        V = self.V if V is None else V
        M = self.masks if masks is None else masks
        ax = np.abs(V[:, 0])
        c = np.tile(H(L['skin']), (len(V), 1))
        def mix(col, a):
            nonlocal c
            c = c + (H(col) - c) * np.clip(a, 0, 1)[:, None]
        front = sstep(1.0, 0.1, V[:, 1])
        # warmer in the hollows, a broad soft blush on cheeks, nose tip, chin and ears
        mix(L['deep'], 0.30 * sstep(self.chin + 0.05, self.chin - 0.5, V[:, 2]))
        mix(L['deep'], 0.34 * np.exp(-((M['eyed'] - self.R * 1.25) / (0.2 * self.R)) ** 2) * front)
        bl = L['blush_amt']
        mix(L['blush'], bl * np.exp(-(((ax - 0.92) / 0.40) ** 2 + ((V[:, 2] + 0.62) / 0.30) ** 2)) * front)
        mix(L['blush'], 0.55 * bl * np.exp(-((ax / 0.26) ** 2 + ((V[:, 2] - self.fz(-0.60)) / 0.2) ** 2)) * front)
        mix(L['blush'], 0.35 * bl * np.exp(-((ax / 0.4) ** 2 + ((V[:, 2] - self.chin - 0.12) / 0.18) ** 2)) * front)
        mix(L['blush'], 0.42 * M['ears'] * sstep(1.45, 1.8, ax))
        mix(L['deep'], 0.45 * M['ears'] * sstep(1.75, 1.45, ax) * sstep(0.7, 0.9, V[:, 1]))
        mix(L['lip'], 0.62 * sstep(0.45, 0.95, M['lips']))
        mix('#6b2224', M['inner'])
        return c
