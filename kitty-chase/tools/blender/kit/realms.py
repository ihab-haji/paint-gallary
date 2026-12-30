"""Kitty Chase: the jungle, cave and boss worlds.   blender -b --python realms.py -- <out.glb> [names]
One root node per model (nodes by child name inside it); origin on the ground at the near edge, body toward -z, front +z.
Creatures and rocks are sculpted as distance fields (smooth unions, carved mouths, moss), meshed, decimated, and cut along their paint lines,
so colours meet in crisp curves; normals come from the field. Built models are cached beside the GLB: naming some rebuilds only those."""
import sys, os, pickle
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import nature
from nature import LEAF, BARK, WOODY, crown, tuft, frond

A3 = lambda *a: np.array(a, float)
SKIN = Mat(METAL, 0xffffff, angle=80)
GLOSS = SKIN.but(group='gloss')
DARKG = Mat(GLASS, 0x101820, group='gloss', angle=80)


# ------------------------------------------------------------------ distance fields: functions of points (n, 3) -> distance (n,)
def ell(c, r):
    c, r = A3(*c), A3(*(r if hasattr(r, '__len__') else (r, r, r)))

    def f(p):
        q = (p - c) / r
        a = np.sqrt((q * q).sum(1))
        return a * (a - 1) / (np.sqrt(((q / r) ** 2).sum(1)) + 1e-9)
    return f


def turn(f, c, rx=0, ry=0, rz=0):
    """the field f turned about the point c"""
    M, c = np.array(Euler((rx, ry, rz), 'YXZ').to_matrix()), A3(*c)
    return lambda p: f((p - c) @ M + c)


def mirror(f):
    return lambda p: f(np.abs(p) * (1, 0, 0) + p * (0, 1, 1))


def cone(a, b, ra, rb):
    a, b = A3(*a), A3(*b)
    d = b - a
    L = d @ d

    def f(p):
        h = np.clip((p - a) @ d / L, 0, 1)
        return np.linalg.norm(p - a - h[:, None] * d, axis=1) - ra - (rb - ra) * h
    return f


def spline(pts, n=24):
    """a smooth curve through the points (rows may carry radii as a 4th number)"""
    P = np.array(pts, float)
    P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out = []
    m = len(P) - 3
    for i in range(n + 1):
        t = i / n * m
        j = min(int(t), m - 1)
        t -= j
        a, b, c, d = P[j:j + 4]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out)


def snake(pts, n=24):
    """a round, tapering body along a curve through (x, y, z, r)"""
    Q = spline(pts, n)
    fs = [cone(a[:3], b[:3], a[3], b[3]) for a, b in zip(Q[:-1], Q[1:])]

    def f(p):
        d = fs[0](p)
        for g in fs[1:]:
            d = np.minimum(d, g(p))
        return d
    return f


def rbox(c, h, r=0.05):
    c, h = A3(*c), A3(*h) - r

    def f(p):
        q = np.abs(p - c) - h
        return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r
    return f


def disc(c, R, h, r=0.05, ax=2):
    """a flat round cylinder with rounded rims, its axis along x, y or z"""
    c = A3(*c)
    o = [i for i in range(3) if i != ax]

    def f(p):
        q = np.stack([np.linalg.norm((p - c)[:, o], axis=1) - R + r, np.abs((p - c)[:, ax]) - h / 2 + r], 1)
        return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - r
    return f


def ring(c, R, r, ax=2):
    c = A3(*c)
    o = [i for i in range(3) if i != ax]
    return lambda p: np.hypot(np.linalg.norm((p - c)[:, o], axis=1) - R, (p - c)[:, ax]) - r


def half(n, d):
    """everything on the low side of the plane n.p = d"""
    n = A3(*n) / np.linalg.norm(n)
    return lambda p: p @ n - d


def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def un(k, *fs):
    def f(p):
        d = fs[0](p)
        for g in fs[1:]:
            d = smin(d, g(p), k)
        return d
    return f


def cut(k, f, *gs):
    def h(p):
        d = -f(p)
        for g in gs:
            d = smin(d, g(p), k)
        return -d
    return h


def both(k, f, g):
    return lambda p: -smin(-f(p), -g(p), k)


def grow(f, r):
    return lambda p: f(p) - r


def noise3(p, f=1.0, seed=0):
    """smooth value noise, -1..1"""
    q = np.asarray(p) * f + seed * 17.31
    i = np.floor(q).astype(np.int64)
    t = q - i
    t = t * t * t * (t * (t * 6 - 15) + 10)

    def h(a, b, c):
        n = (a * 374761393 + b * 668265263 + c * 2147483647 + seed * 1274126177) & 0xffffffff
        n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
        return ((n ^ (n >> 16)) & 0xffff) / 32767.5 - 1
    x, y, z = i.T
    u, v, w = t.T
    L = lambda a, b, k: a + (b - a) * k
    return L(L(L(h(x, y, z), h(x + 1, y, z), u), L(h(x, y + 1, z), h(x + 1, y + 1, z), u), v),
             L(L(h(x, y, z + 1), h(x + 1, y, z + 1), u), L(h(x, y + 1, z + 1), h(x + 1, y + 1, z + 1), u), v), w)


def rough(f, amp, freq, seed=0, stretch=(1, 1, 1)):
    s = A3(*stretch)
    return lambda p: f(p) + amp * (noise3(p * s, freq, seed) + 0.45 * noise3(p * s, freq * 2.3, seed + 5))


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


_K = np.array([[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]], float)


def gradient(f, p, e=0.01):
    return sum(k * f(p + k * e)[:, None] for k in _K) / (4 * e)


def moss(f, thick=0.05, up=0.55, seed=3, freq=1.6, wild=0.5):
    """a blanket of moss on whatever faces up -> (the thickened field, the field of the mossy region)"""
    w = lambda p: up - gradient(f, p, 0.05)[:, 1] - wild * noise3(p, freq, seed) - 0.2 * noise3(p, freq * 3.1, seed + 1)
    return (lambda p: f(p) - thick * smooth(0.12, -0.12, w(p))), w


# ------------------------------------------------------------------ field -> mesh
def evalf(f, P):
    return np.concatenate([f(P[i:i + 300000]) for i in range(0, len(P), 300000)]) if len(P) else np.zeros(0)


def mesh(f, lo, hi, h):
    """surface nets over a grid of step h; only the cells near the surface are evaluated finely"""
    lo, hi = A3(*lo), A3(*hi)
    n = (np.ceil((hi - lo) / h / 4).astype(int) + 1)
    ax = [lo[i] + (np.arange(n[i]) * 4 + 1.5) * h for i in range(3)]
    C = evalf(f, np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)).reshape(n)
    D = C.repeat(4, 0).repeat(4, 1).repeat(4, 2)
    I = np.argwhere(np.abs(D) < 7 * h)
    D[tuple(I.T)] = evalf(f, lo + I * h)
    s = D < 0
    N = D.shape
    cn = [(a, b, c) for a in (0, 1) for b in (0, 1) for c in (0, 1)]
    sl = lambda a, o: a[o[0]:N[0] - 1 + o[0], o[1]:N[1] - 1 + o[1], o[2]:N[2] - 1 + o[2]]
    cnt = sum(sl(s, o).astype(np.int8) for o in cn)
    act = (cnt > 0) & (cnt < 8)
    idx = np.full(act.shape, -1)
    idx[act] = np.arange(act.sum())
    P, W = np.zeros((act.sum(), 3)), np.zeros(act.sum())
    for a in cn:
        for i in range(3):
            if a[i]:
                continue
            b = tuple(a[j] + (j == i) for j in range(3))
            da, db = sl(D, a)[act], sl(D, b)[act]
            x = (da < 0) != (db < 0)
            t = np.where(x, da / np.where(x, da - db, 1), 0)
            q = np.tile(np.array(a, float), (len(t), 1))
            q[:, i] += t
            P += q * x[:, None]
            W += x
    V = lo + (np.argwhere(act) + P / W[:, None]) * h
    F = []
    for i in range(3):
        j, k = (i + 1) % 3, (i + 2) % 3
        a = np.moveaxis(s, (i, j, k), (0, 1, 2))
        g = np.moveaxis(idx, (i, j, k), (0, 1, 2))
        a0, a1 = a[:-1, 1:-1, 1:-1], a[1:, 1:-1, 1:-1]
        e = np.argwhere(a0 != a1)
        x, y, z = e.T
        q = np.stack([g[x, y, z], g[x, y + 1, z], g[x, y + 1, z + 1], g[x, y, z + 1]], 1)
        fl = a1[x, y, z]
        q[fl] = q[fl][:, ::-1]
        F.append(q)
    return V, np.concatenate(F)


def settle(f, V, lim, n=3, e=0.006):
    for _ in range(n):
        g = gradient(f, V, e)
        g2 = (g * g).sum(1)
        V = V - g * np.clip(f(V) / np.maximum(g2, 0.05), -lim, lim)[:, None]
    return V


def decimate(V, F, tris, sym=False):
    me = bpy.data.meshes.new('d')
    me.from_pydata(V.tolist(), [], F.tolist())
    ob = bpy.data.objects.new('d', me)
    bpy.context.scene.collection.objects.link(ob)
    m = ob.modifiers.new('d', 'DECIMATE')
    m.ratio, m.use_collapse_triangulate = min(1, tris / (len(F) * 2)), True
    if sym:
        m.use_symmetry, m.symmetry_axis = True, 'X'
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    P = np.empty(len(ev.vertices) * 3)
    ev.vertices.foreach_get('co', P)
    ev.calc_loop_triangles()
    T = np.empty(len(ev.loop_triangles) * 3, np.int32)
    ev.loop_triangles.foreach_get('vertices', T)
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    return P.reshape(-1, 3), T.reshape(-1, 3)


def slit(V, T, lab, g, new):
    """cut the triangles along g = 0; those on its low side get the label new"""
    val = g(V)
    E = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0)
    a, b = E.T
    x = val[a] * val[b] < 0
    a, b = a[x], b[x]
    t = val[a] / (val[a] - val[b])
    V, val = V.copy(), val.copy()
    done = set()
    for i in np.argsort(np.minimum(t, 1 - t)):       # crossings close to a corner: pull that corner onto the line
        if min(t[i], 1 - t[i]) > 0.2:
            break
        p, q, k = (a[i], b[i], t[i]) if t[i] < 0.5 else (b[i], a[i], 1 - t[i])
        if p not in done and q not in done:
            V[p] += (V[q] - V[p]) * k
            val[p] = 0
            done.add(p)
    pts, key, out, ol = V.tolist(), {}, [], []

    def mid(p, q):
        e = (min(p, q), max(p, q))
        if e not in key:
            A, B = V[e[0]], V[e[1]]
            l, h, vl = 0.0, 1.0, val[e[0]]
            for _ in range(7):
                m = (l + h) / 2
                if (g((A + (B - A) * m)[None])[0] < 0) == (vl < 0):
                    l = m
                else:
                    h = m
            key[e] = len(pts)
            pts.append((A + (B - A) * (l + h) / 2).tolist())
        return key[e]
    sv = np.sign(val)[T]
    mix = (sv.min(1) < 0) & (sv.max(1) > 0)
    keep = T[~mix]
    kl = np.where(sv[~mix].sum(1) < 0, new, lab[~mix])
    for tr, s, l in zip(T[mix], sv[mix], lab[mix]):
        L = lambda sg: new if sg < 0 else l
        z = np.flatnonzero(s == 0)
        if len(z):
            i = z[0]
            p, q, r = tr[i], tr[(i + 1) % 3], tr[(i + 2) % 3]
            m = mid(q, r)
            out += [(p, q, m), (p, m, r)]
            ol += [L(s[(i + 1) % 3]), L(s[(i + 2) % 3])]
        else:
            i = int(np.flatnonzero(s == -np.sign(s.sum()))[0])
            p, q, r = tr[i], tr[(i + 1) % 3], tr[(i + 2) % 3]
            m, n = mid(p, q), mid(p, r)
            out += [(p, m, n), (m, q, r), (m, r, n)]
            ol += [L(s[i]), L(-s[i]), L(-s[i])]
    if out:
        keep, kl = np.concatenate([keep, np.array(out)]), np.concatenate([kl, np.array(ol)])
    return np.array(pts), keep, kl


_BARY = np.array([(i, j, 7 - i - j) for i in range(8) for j in range(8 - i)]) / 7


def refine(V, T, lab, g, el):
    """finer triangles along g = 0, so that the paint line can curve (and small spots are not missed)"""
    for _ in range(5):
        E, inv = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0, return_inverse=True)
        inv = inv.reshape(3, -1).T
        M = V[E].mean(1)
        s = g(V) < 0
        q = np.concatenate([s[T], (evalf(g, np.einsum('bi,tij->tbj', _BARY, V[T]).reshape(-1, 3)) < 0).reshape(len(T), -1)], 1)
        hit = q.any(1) & ~q.all(1)
        lone = hit & (s[T].all(1) | ~s[T].any(1))                # the line passes inside without parting the corners
        ln = np.linalg.norm(V[E[:, 0]] - V[E[:, 1]], axis=1)
        mark = np.zeros(len(E), bool)
        mark[inv[hit].reshape(-1)] = True
        mark &= ln > el
        thin = np.zeros(len(E), bool)
        thin[inv[lone].reshape(-1)] = True
        mark |= thin & (ln > el * 0.4)
        if not mark.any():
            break
        ids = np.where(mark, len(V) + np.cumsum(mark) - 1, -1)
        V = np.concatenate([V, M[mark]])
        m = mark[inv]
        n = m.sum(1)
        r = np.where(n == 1, m.argmax(1), np.where(n == 2, (m.argmin(1) + 1) % 3, 0))     # turn: a lone split edge first, a lone whole edge last
        i = np.arange(len(T))
        a, b, c = T[i, r], T[i, (r + 1) % 3], T[i, (r + 2) % 3]
        x, y, z = ids[inv[i, r]], ids[inv[i, (r + 1) % 3]], ids[inv[i, (r + 2) % 3]]
        out, ol = [T[n == 0]], [lab[n == 0]]
        for k, tr in ((1, ((a, x, c), (x, b, c))), (2, ((a, x, c), (x, b, y), (x, y, c))), (3, ((a, x, z), (x, b, y), (z, y, c), (x, y, z)))):
            for t in tr:
                out.append(np.stack(t, 1)[n == k])
                ol.append(lab[n == k])
        T, lab = np.concatenate(out), np.concatenate(ol)
    return V, T, lab


def tame(V0, V1, T, N):
    """undo the moves that folded a triangle over"""
    V1 = V1.copy()
    for _ in range(4):
        n = np.cross(V1[T[:, 1]] - V1[T[:, 0]], V1[T[:, 2]] - V1[T[:, 0]])
        bad = (n * N[T].sum(1)).sum(1) < 0
        if not bad.any():
            break
        i = np.unique(T[bad])
        V1[i] = V0[i]
    return V1


class RK(Kit):
    """a Kit whose parts also know which node they belong to"""
    node, solid = '', False

    def add(s, V, F, mat, **kw):
        n = len(s.parts)
        super().add(V, F, mat, **kw)
        for p in s.parts[n:]:
            p['group'] = s.node + '|' + mat.group
            p['card'] = p['card'] and not s.solid

    def on(s, node):
        s.node = node
        return s

    def surf(s, V, T, mat, N=None, col=None, stretch=(1, 1, 1)):
        """triangles with box-projected textures (stretch scales them per axis) and given smooth normals"""
        P = V[T]
        n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
        ax = np.abs(n).argmax(1)
        q = P * A3(*stretch) / (TILE[mat.layer] * mat.uvs)
        U = np.where((ax == 0)[:, None, None], q[..., [2, 1]], np.where((ax == 1)[:, None, None], q[..., [0, 2]], q[..., [0, 1]]))
        if mat.grain == 'y':
            U = np.where((ax != 1)[:, None, None], U[..., ::-1], U)
        if mat.grain == 'z':
            U = np.where((ax == 1)[:, None, None], U[..., ::-1], U)
        U[..., 1] *= -1
        s.solid = True
        i = T.reshape(-1)
        s.add(V[i], np.arange(len(i)).reshape(-1, 3), mat, uv=U.reshape(-1, 2) + s.rng.uniform(0, 1, 2), nor=None if N is None else N[i], col=None if col is None else (col[i] if np.ndim(col) else None))
        s.solid = False

    def sculpt(s, f, lo, hi, tris, paint, h=0.04, nf=None, sym=False, hard=False, far=0.3, e=0.02, line=0):
        """paint: [(mat, colour(P, N) or None), (region field, mat, colour[, line]) ...]; nf: the field the normals come from; hard: flat faces with soft edges; line: how finely paint lines curve"""
        tris = tris * (1 if s.lod == 0 else far)
        V, F = mesh(f, lo, hi, h)
        V = settle(f, V, h, 2)
        V, T = decimate(V, F, tris, sym)
        V = tame(V, settle(f, V, h * 0.6, 2), T, gradient(f, V, e))
        lab = np.zeros(len(T), int)
        for i, r in enumerate(paint[1:], 1):
            el = r[3] if len(r) > 3 else line
            if el and s.lod == 0:
                V, T, lab = refine(V, T, lab, r[0], el)
            V, T, lab = slit(V, T, lab, r[0], i)
        if len(paint) > 1:
            V = tame(V, settle(f, V, h * (0.6 if line else 0.3), 1 + 2 * bool(line)), T, gradient(f, V, e))
        N = gradient(nf or f, V, e)
        N /= np.linalg.norm(N, axis=1)[:, None] + 1e-9
        for i, r in enumerate(paint):
            m, c = r[1:3] if i else r
            q = T[lab == i]
            if len(q):
                s.surf(V, q, m, None if hard else N, None if c is None else c(V, N), getattr(m, 'stretch', (1, 1, 1)))
        return V, T


def shade(a, b, fn):
    """a colour running from a to b as fn(P, N) goes 0..1"""
    a, b = lin(a), lin(b)
    return lambda P, N: a + (b - a) * np.clip(fn(P, N), 0, 1)[:, None]


def tones(base, *more):
    """layers of soft colour: (hex, weight(P, N))"""
    b = base if callable(base) else (lambda P, N: np.tile(lin(base), (len(P), 1)))

    def f(P, N):
        c = b(P, N)
        for h, w in more:
            c = c + (lin(h) - c) * np.clip(w(P, N), 0, 1)[:, None]
        return c
    return f


def spot(c, r, soft=1.0):
    c = A3(*c)
    return lambda P, N: np.exp(-((np.abs(P * (1, 0, 0)) + P * (0, 1, 1) - c) ** 2).sum(1) / (r * r) * soft)


def any_of(*fs):
    return lambda p: np.min([f(p) for f in fs], 0)


def eyeball(k, c, r, gaze, iris, dark, lod=0, back=112, pupil=25, rim=47, white=0xfffaf0, glint=0.55, side=1, seg=22):
    """an eye drawn as rings about its line of sight: pupil, bright-bottomed iris with a dark rim, white, and two glints"""
    g = A3(*gaze) / np.linalg.norm(gaze)
    t = np.cross((0, 1, 0), g)
    t /= np.linalg.norm(t)
    u = np.cross(g, t)
    c = A3(*c)
    seg = seg if lod == 0 else 12
    D = lambda th, a: g * math.cos(th) + (t * math.cos(a) + u * math.sin(a)) * math.sin(th)

    def band(a0, a1, n, mat, col, rr=r, d0=None):
        V, N, C, F = [], [], [], []
        for j in range(n + 1):
            th = math.radians(a0 + (a1 - a0) * j / n)
            for i in range(seg):
                a = i / seg * TAU
                d = D(th, a) if d0 is None else d0(th, a)
                V.append(c + d * rr), N.append(d), C.append(col(j / n, a))
        for j in range(n):
            for i in range(seg):
                p, q = j * seg + i, j * seg + (i + 1) % seg
                F.append((p, p + seg, q + seg, q))
        k.solid = True
        k.add(V, F, mat, nor=N, col=np.array(C))
        k.solid = False
    li, ld, lw = lin(iris), lin(dark), lin(white)
    band(0.01, pupil, 2, GLOSS, lambda v, a: lin(0x0b0d14))
    band(pupil, rim - 5, 3, GLOSS, lambda v, a: li * (0.62 + 0.75 * max(0, -math.sin(a)) ** 0.8 + 0.12 * v) + 0.10 * max(0, -math.sin(a)))
    band(rim - 5, rim, 1, GLOSS, lambda v, a: ld)
    band(rim, back, 5, GLOSS, lambda v, a: lw)
    for (x, y, s) in ((-0.30 * side, 0.36, 12.5), (0.27 * side, -0.27, 5.5)):
        q = g + t * x + u * y
        q /= np.linalg.norm(q)
        a_ = np.cross(q, (0, 1, 0))
        a_ /= np.linalg.norm(a_)
        b_ = np.cross(a_, q)
        band(0.01, s, 1, GLOSS.but(glow=glint), lambda v, a: A3(1, 1, 1), r * 1.012, lambda th, a: q * math.cos(th) + (a_ * math.cos(-a) + b_ * math.sin(-a)) * math.sin(th))


def eyelid(k, c, r, a0, a1, mat, col, slant=0.0, lod=0):
    """a lid over an eyeball, hinged on the x axis: from a0 degrees above the line of sight to a1 behind; turning it by +x closes it"""
    c = A3(*c)
    nu, nv = (14, 6) if lod == 0 else (8, 3)
    V, N, C = [], [], []
    for j in range(-1, nv + 1):
        for i in range(nu + 1):
            th = PI * (0.03 + 0.94 * i / nu)
            lo = math.radians(a0 + slant * math.cos(th))
            ph = lo + (math.radians(a1) - lo) * max(j, 0) / nv
            d = A3(math.cos(th), math.sin(th) * math.sin(ph), math.sin(th) * math.cos(ph))
            f = A3(0, -math.cos(ph), math.sin(ph)) if j <= 0 else 0
            V.append(c + d * (r * (1.0 if j < 0 else 1.052 if j == 0 else 1.065)))
            N.append(d * (0.1 if j < 0 else 0.8 if j == 0 else 1) + f * 0.7)
            C.append(col(max(j, 0) / nv))
    F = [(a, a + nu + 1, a + nu + 2, a + 1) for j in range(nv + 1) for i in range(nu) for a in (j * (nu + 1) + i,)]
    k.solid = True
    k.add(V, F, mat, nor=N, col=np.array(C))
    k.solid = False


def horn(k, pts, mat, seg=8, n=7, col=None):
    """a solid tapering spike or finger with a round tip, through (x, y, z, r)"""
    Q = spline(pts, n)
    d = Q[-1, :3] - Q[-2, :3]
    d /= np.linalg.norm(d)
    r = Q[-1, 3]
    tip = [np.append(Q[-1, :3] + d * r * math.sin(a), max(1e-3, r * math.cos(a))) for a in (0.6, 1.1, 1.55)]
    Q = np.vstack([Q, tip])
    k.tube([q[:3] for q in Q], [q[3] for q in Q], mat.but(angle=80), seg=seg)


# ------------------------------------------------------------------ the list of models
R = {}


def model(name, **o):
    """fit: (w, h, d) the bounds are stretched to; at: 'near' (default) or 'centre'; y0: height of the underside; tree: {node: (pivot, parent)}"""
    def d(fn):
        R[name] = (fn, dict(dict(seed=len(R) + 11, lods=2), **o))
        return fn
    return d


def place(k, o, tree):
    """bring the model to its asked size and origin; the tree's pivots move along"""
    P = np.concatenate([p['P'].reshape(-1, 3) for p in k.parts if not p['card'] or o.get('leafy')])
    lo, hi = P.min(0), P.max(0)
    sc = A3(*(o['fit'][i] / (hi[i] - lo[i]) if o.get('fit') and o['fit'][i] else 1 for i in range(3)))
    if o.get('fit') and np.abs(np.log(sc)).max() > 0.16:
        print('  STRETCH', np.round(sc, 2), 'bounds', np.round(hi - lo, 2))
    mid = (lo + hi) / 2
    org = mid if o.get('at') == 'centre' else A3(0 if o.get('freex') else mid[0], lo[1], hi[2])
    org = A3(*o['org']) if o.get('org') else org
    off = A3(0, o.get('y0', 0), 0)
    for p in k.parts:
        p['P'] = (p['P'] - org) * sc + off
        n = p['N'] / sc
        p['N'] = n / (np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12)
    return {n: ((A3(*c) - org) * sc + off, up) for n, (c, up) in tree.items()}


def make(name, lod):
    fn, o = R[name]
    k = RK(lod, o['seed'])
    fn(k, lod)
    tree = place(k, o, o.get('tree', {}))
    g = pack(k, True, o.get('ground', o.get('at') != 'centre' and not o.get('y0')), o.get('reach', 1.6))
    lift = o.get('light', 0.0)                 # moving parts: keep the hidden joints from going black
    for d in g.values():
        d['C'][:, 3] = np.round(255 * (lift + (1 - lift) * d['C'][:, 3] / 255))
    return dict(tree=tree, groups=g)


def write_tree(path, assets):
    """like kit.write_glb, for models that are small trees of nodes (translations only)"""
    js = dict(asset=dict(version='2.0', generator='Kitty Chase realms'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[], buffers=[{}], materials=[])
    blob, mats = bytearray(), {}

    def acc(a, typ, comp, target, norm=False, mm=False):
        while len(blob) % 4:
            blob.append(0)
        js['bufferViews'].append(dict(buffer=0, byteOffset=len(blob), byteLength=a.nbytes, target=target))
        blob.extend(a.tobytes())
        d = dict(bufferView=len(js['bufferViews']) - 1, componentType=comp, count=len(a), type=typ)
        if norm:
            d['normalized'] = True
        if mm:
            d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
        js['accessors'].append(d)
        return len(js['accessors']) - 1
    for name, m in assets.items():
        ids = {}
        for n in [''] + list(m['tree']):
            ids[n] = len(js['nodes'])
            js['nodes'].append(dict(name=n or name))
        js['scenes'][0]['nodes'].append(ids[''])
        for n, i in ids.items():
            piv, up = m['tree'].get(n, (np.zeros(3), None))
            if n:
                js['nodes'][ids[up]].setdefault('children', []).append(i)
                js['nodes'][i]['translation'] = [round(float(v), 5) for v in piv - m['tree'].get(up, (np.zeros(3),))[0]]
            prims = []
            for gn, d in m['groups'].items():
                nn, g = gn.split('|')
                if nn != n:
                    continue
                if g not in mats:
                    mats[g] = len(mats)
                    js['materials'].append(dict(name=g, doubleSided=False, **(dict(emissiveFactor=[0.25, 0.95, 1.0], pbrMetallicRoughness=dict(baseColorFactor=[0.1, 0.5, 0.55, 1], metallicFactor=0, roughnessFactor=0.3)) if g == 'eyes' else {})))
                prims.append(dict(material=mats[g], indices=acc(d['I'], 'SCALAR', 5125, 34963), attributes=dict(
                    POSITION=acc((d['P'] - piv).astype(np.float32), 'VEC3', 5126, 34962, mm=True), NORMAL=acc(d['N'], 'VEC3', 5126, 34962), TEXCOORD_0=acc(d['U'], 'VEC2', 5126, 34962),
                    COLOR_0=acc(d['C'], 'VEC4', 5121, 34962, norm=True), _MAT=acc(d['M'], 'VEC4', 5121, 34962))))
            if prims:
                js['nodes'][i]['mesh'] = len(js['meshes'])
                js['meshes'].append(dict(name='mesh%d' % len(js['meshes']), primitives=prims))   # never a node's name: three's loader would rename the node
    while len(blob) % 4:
        blob.append(0)
    js['buffers'][0]['byteLength'] = len(blob)
    j = json.dumps(js, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(blob)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))


def main(path, only=None):
    """rebuild the named models (all without names), then write the GLB from everything built so far, in the order of the list"""
    os.makedirs(path + '.d', exist_ok=True)
    for name in R if only is None else only:
        res = [make(name, l) for l in range(R[name][1]['lods'])]
        pickle.dump(res, open(path + '.d/' + name, 'wb'))
        P = np.concatenate([d['P'] for d in res[0]['groups'].values()])
        U = max(np.abs(d['U']).max() for r in res for d in r['groups'].values())
        assert U < 32, name + ': uv out of range'
        print('MODEL', name, '/'.join(str(sum(len(d['I']) // 3 for d in r['groups'].values())) for r in res), 'min', np.round(P.min(0), 2), 'max', np.round(P.max(0), 2), {n: sum(len(d['I']) // 3 for q, d in res[0]['groups'].items() if q.split('|')[0] == n) for n in res[0]['tree']}, flush=True)
    out = {}
    for name in R:
        if os.path.exists(path + '.d/' + name):
            for l, r in enumerate(pickle.load(open(path + '.d/' + name, 'rb'))):
                out[name + ('@%d' % l if l else '')] = r
    write_tree(path, out)


# ------------------------------------------------------------------ creatures
TEAL, TEALD, CREAMY, CORAL = 0x2cb59d, 0x158084, 0xffe6ae, 0xff7f50
MOUTH, TONGUE, TOOTH, CLAW = 0x7a1f35, 0xff7d8c, 0xfff8ea, 0xfff0cf


@model('dino', lods=1, fit=(3.0, 5.0, 6.0), reach=1.3, light=0.12, tree=dict(
    body=((0, 1.75, -0.1), ''), head=((0, 2.75, 0.85), 'body'), jaw=((0, 3.36, 1.62), 'head'), armL=((0.66, 2.5, 1.05), 'body'), armR=((-0.66, 2.5, 1.05), 'body'),
    tail1=((0, 1.72, -0.85), 'body'), tail2=((0, 1.42, -1.95), 'tail1'), legL=((0.78, 1.7, -0.1), ''), legR=((-0.78, 1.7, -0.1), '')))
def _(k, lod):
    E, ER = (0.60, 4.10, 2.04), 0.44
    skull = un(0.35, ell((0, 3.98, 1.45), (1.02, 0.92, 0.98)), ell((0, 3.60, 2.36), (0.76, 0.47, 0.80)), mirror(ell((0.52, 3.50, 1.85), (0.50, 0.42, 0.55))), ell((0, 3.22, 2.05), (0.66, 0.34, 0.86)), mirror(ell((0.25, 3.90, 2.88), (0.21, 0.17, 0.2))))
    lip = lambda p: 3.36 + 0.30 * np.clip((2.95 - p[:, 2]) / 1.1, 0, 2) ** 2         # the mouth line, rising to the corners
    neck = snake([(0, 1.9, 0.35, 0.80), (0, 2.6, 0.80, 0.70), (0, 3.4, 1.15, 0.74)], 6)
    lids = mirror(cone((E[0], E[1], E[2] - 0.12), E, ER + 0.03, ER + 0.10))
    brow = mirror(cone((0.36, 4.62, 2.20), (0.90, 4.48, 1.98), 0.09, 0.08))
    below = lambda p: np.maximum(p[:, 1] - lip(p), 1.72 - p[:, 2])
    crest = lambda pts: any_of(*[ell((0, y, z), (0.11, a, b)) for y, z, a, b in pts])
    headcrest = crest([(4.88, 1.66, 0.22, 0.22), (4.84, 1.14, 0.34, 0.27), (4.44, 0.60, 0.34, 0.27), (3.86, 0.36, 0.30, 0.27), (3.30, 0.14, 0.28, 0.25)])
    bodycrest = crest([(2.82, -0.12, 0.30, 0.26), (2.60, -0.60, 0.30, 0.26)])
    t1crest = crest([(2.36, -1.06, 0.28, 0.24), (2.07, -1.50, 0.25, 0.22), (1.84, -1.92, 0.21, 0.19)])
    t2crest = crest([(1.73, -2.30, 0.18, 0.17), (1.76, -2.64, 0.14, 0.14)])
    # the opening for the eye is flat along the top: a relaxed, friendly upper lid
    hole = mirror(both(0.05, cone(E, (E[0] + 0.55, E[1] + 0.22, E[2] + 1.0), ER * 0.93, ER * 1.05), half((0.24, 1, 0), 0.24 * E[0] + E[1] + ER * 0.80)))
    head0 = un(0.16, un(0.42, skull, neck), lids, brow)
    head = cut(0.05, un(0.07, head0, headcrest), hole, below, ell((0, 3.52, 2.15), (0.50, 0.26, 0.72)))
    nost = mirror(ell((0.27, 3.97, 3.03), (0.08, 0.06, 0.09)))
    head = cut(0.04, head, nost)
    body0 = un(0.55, ell((0, 1.78, 0.22), (1.06, 1.02, 1.12)), ell((0, 2.32, 0.62), (0.84, 0.78, 0.78)), ell((0, 1.80, -0.50), (0.90, 0.82, 0.78)))
    body = un(0.07, body0, bodycrest)
    t1 = snake([(0, 1.74, -0.70, 0.80), (0, 1.60, -1.20, 0.68), (0, 1.45, -1.70, 0.53), (0, 1.42, -1.98, 0.45)], 10)
    t2 = snake([(0, 1.42, -1.92, 0.455), (0, 1.44, -2.35, 0.34), (0, 1.62, -2.80, 0.225), (0, 1.96, -3.12, 0.12)], 10)
    leg = un(0.22, ell((0.96, 1.56, 0.02), (0.50, 0.74, 0.70)), snake([(1.00, 1.15, -0.05, 0.42), (1.02, 0.70, -0.22, 0.31), (1.02, 0.34, -0.12, 0.29)], 6), ell((1.02, 0.24, 0.26), (0.44, 0.27, 0.62)))
    toes = [(0.74, 0.17, 0.74, 0.17), (1.03, 0.19, 0.86, 0.19), (1.32, 0.17, 0.72, 0.17)]
    leg = un(0.09, leg, *[ell((x, y, z), (r, r * 0.95, r * 1.35)) for x, y, z, r in toes])
    arm = un(0.10, snake([(0.62, 2.52, 1.00, 0.24), (0.92, 2.30, 1.30, 0.20), (0.90, 2.14, 1.62, 0.165), (0.80, 2.16, 1.82, 0.17)], 8), cone((0.86, 2.2, 1.86), (0.92, 2.13, 2.06), 0.09, 0.07), cone((0.72, 2.2, 1.86), (0.70, 2.12, 2.06), 0.09, 0.07))
    whole = un(0.30, body0, un(0.42, skull, neck), t1, t2, mirror(leg), mirror(arm))
    joint = lambda own: (lambda p: smin(own(p), whole(p), 0.12))

    bib = any_of(ell((0, 1.62, 1.35), (0.80, 1.42, 1.10)), ell((0, 2.95, 1.75), (0.52, 0.75, 0.8)))
    under = lambda p: p[:, 1] - (1.42 - 0.17 * np.clip((-0.7 - p[:, 2]) / 1.2, 0, 1) + 0.42 * smooth(-2.0, -3.1, p[:, 2])) + 0.18
    stripes = any_of(*[turn(ell((0, y, z), (w, h, 0.115)), (0, y, z), rx=-0.35) for y, z, w, h in ((2.62, 0.12, 0.92, 0.58), (2.50, -0.33, 0.98, 0.66), (2.36, -0.78, 0.84, 0.62), (2.12, -1.22, 0.70, 0.56), (1.92, -1.64, 0.56, 0.44), (1.74, -2.04, 0.44, 0.34), (1.70, -2.44, 0.34, 0.30), (1.86, -2.82, 0.24, 0.24))])
    skin = tones(shade(0x45c79f, 0x22a39b, lambda P, N: (P[:, 1] - 1.2) / 3.4), (0x7fe0ae, lambda P, N: 0.55 * np.clip(0.1 - N[:, 1], 0, 1)), (0x17908f, lambda P, N: 0.5 * np.clip(N[:, 1], 0, 1) ** 2))
    face = tones(skin, (0xff9a7a, spot((0.92, 3.52, 2.02), 0.24)))
    cream = tones(shade(0xffd98f, 0xfff0c8, lambda P, N: P[:, 1] / 3.0), (0xf3b878, lambda P, N: 0.6 * np.clip(np.sin(P[:, 1] * 15 + 0.8 * P[:, 0] ** 2) - 0.55, 0, 1) * (P[:, 1] < 2.7)))
    K = lambda P, N: np.tile(lin(0xffffff), (len(P), 1))
    plate = shade(0xf7633f, 0xffae5c, lambda P, N: 0.5 + 1.6 * np.abs(N[:, 1]) - 0.8)
    D, ST = SKIN, SKIN.but(col=TEALD)
    k.on('body').sculpt(body, (-1.4, 0.5, -1.6), (1.4, 3.3, 1.7), 730, [(D, skin), (stripes, ST, None), (bib, D, cream), (grow(bodycrest, 0.02), D, plate)], nf=joint(body), sym=True, line=0.22)
    k.on('head').sculpt(head, (-1.3, 1.0, -0.5), (1.3, 5.3, 3.4), 1500, [(D, face), (lambda p: np.maximum(bib(p), p[:, 1] - 3.0), D, cream), (grow(headcrest, 0.02), D, plate), (lambda p: np.maximum(np.maximum(skull(p) + 0.085, p[:, 1] - lip(p) - 0.20), 1.60 - p[:, 2]), SKIN.but(col=MOUTH), None), (grow(nost, 0.012), SKIN.but(col=0x0d5a60), None)], nf=joint(head), sym=True, h=0.035, line=0.24)
    jaw = cut(0.05, both(0.06, skull, lambda p: np.maximum(p[:, 1] - lip(p) + 0.01, 1.50 - p[:, 2])), ell((0, 3.40, 2.25), (0.46, 0.17, 0.62)))
    with k.at(0, 3.36, 1.62, rx=0.24):
        with k.at(0, -3.36, -1.62):
            k.on('jaw').sculpt(jaw, (-1.1, 2.7, 1.3), (1.1, 3.9, 3.2), 620, [(D, tones(cream, (0xffd08a, lambda P, N: 0.6 * smooth(2.0, 1.6, P[:, 2])))), (lambda p: np.maximum(skull(p) + 0.085, 3.18 - p[:, 1]), SKIN.but(col=MOUTH), None)], sym=True, h=0.035)
            tong = cut(0.05, un(0.1, ell((0, 3.30, 2.28), (0.34, 0.13, 0.52)), ell((0, 3.33, 2.5), (0.30, 0.11, 0.32))), ell((0, 3.47, 2.4), (0.035, 0.09, 0.6)))
            k.sculpt(tong, (-0.5, 3.0, 1.6), (0.5, 3.6, 3.0), 230, [(GLOSS.but(col=TONGUE), None)], sym=True)
            for x, z in ((0.40, 2.62), (-0.40, 2.62)):
                horn(k, [(x, 3.22, z, 0.075), (x, 3.42, z, 0.05), (x, 3.47, z, 0.03)], GLOSS.but(col=TOOTH), 7, 3)
    k.on('head')
    for a in (-58, -34, -11, 11, 34, 58):         # upper teeth, found along the lip
        d = A3(math.sin(math.radians(a)), 0, math.cos(math.radians(a)))
        ts = np.linspace(0.1, 1.3, 90)
        Q = A3(0, 0, 2.0) + ts[:, None] * d
        Q[:, 1] = lip(Q)
        q = Q[max(0, int(np.argmax(skull(Q) > -0.13)) - 1)]
        s = 0.095
        horn(k, [(q[0], q[1] + 0.08, q[2], s), (q[0], q[1] - 0.04, q[2], s * 0.92), (q[0], q[1] - 0.08, q[2], s * 0.66)], GLOSS.but(col=TOOTH), 7, 3)
    for s in (1, -1):
        eyeball(k, (E[0] * s, E[1], E[2]), ER, (0.10 * s, -0.10, 1), 0xffa820, 0x7a3208, lod)
    for s, n in ((1, 'L'), (-1, 'R')):
        with k.at(sc=(s, 1, 1)):
            k.on('arm' + n).sculpt(arm, (0.2, 1.8, 0.6), (1.3, 2.9, 2.3), 340, [(D, skin)], nf=joint(arm), h=0.03)
            for x, y, z in ((0.92, 2.13, 2.06), (0.70, 2.12, 2.06)):
                horn(k, [(x, y, z, 0.062), (x * 0.99, y - 0.03, z + 0.09, 0.045), (x * 0.98, y - 0.09, z + 0.15, 0.016)], GLOSS.but(col=CLAW), 6, 3)
            k.on('leg' + n).sculpt(leg, (0.3, -0.1, -0.9), (1.7, 2.5, 1.3), 600, [(D, tones(skin, (0x17908f, lambda P, N: 0.7 * smooth(0.55, 0.1, P[:, 1]))))], nf=joint(leg))
            for x, y, z, r in toes:
                horn(k, [(x, y - 0.02, z + r * 0.9, r * 0.62), (x, y - 0.03, z + r * 1.6, r * 0.48), (x, y - 0.09, z + r * 2.1, r * 0.2)], GLOSS.but(col=CLAW), 7, 3)
    k.on('tail1').sculpt(un(0.07, t1, t1crest), (-1.0, 0.6, -2.6), (1.0, 2.8, 0.2), 480, [(D, skin), (stripes, ST, None), (under, D, cream), (grow(t1crest, 0.02), D, plate)], nf=joint(t1), sym=True, line=0.30)
    k.on('tail2').sculpt(un(0.06, t2, t2crest), (-0.6, 0.8, -3.4), (0.6, 2.3, -1.3), 380, [(D, skin), (stripes, ST, None), (under, D, cream), (grow(t2crest, 0.02), D, plate)], nf=joint(t2), sym=True, h=0.03, line=0.24)


def cup(c, n, r):
    """a sucker: a fat ring on a stub, facing n"""
    c, n = A3(*c), A3(*n) / np.linalg.norm(n)

    def f(p):
        h = (p - c) @ n
        q = np.linalg.norm(p - c - h[:, None] * n, axis=1)
        return np.minimum(np.hypot(q - r * 0.68, h - r * 0.12) - r * 0.32, np.maximum(q - r * 0.8, np.abs(h + r * 0.2) - r * 0.25))
    return f


OCT_LO, OCT_HI, OCT_SPOT, OCT_PALE = 0xff86ad, 0x9b52e0, 0x6a34c9, 0xffd9dc


@model('octo', lods=1, fit=(5.0, 4.5, None), freex=True, reach=1.4, light=0.12, tree=dict(
    head=((0, 0.6, -1.8), ''), eyeL=((0.98, 2.0, -0.78), 'head'), eyeR=((-0.98, 2.0, -0.78), 'head'), lidL=((0.98, 2.0, -0.78), 'head'), lidR=((-0.98, 2.0, -0.78), 'head')))
def _(k, lod):
    E, r = (0.98, 2.0, -0.78), 0.66
    mantle = turn(ell((0, 3.10, -2.25), (1.78, 1.42, 1.72)), (0, 3.1, -2.25), rx=-0.25)
    arms = []
    for i, a in enumerate((16, 52, 92, 138)):
        a = math.radians(a)
        d = lambda q, w=0.0: (math.sin(a + w) * q, -1.75 + math.cos(a + w) * q)
        ks = [(0.7, 1.05, 0.66, 0), (1.35, 0.56, 0.52, 0.02), (1.95, 0.36, 0.40, 0.08), (2.40, 0.38, 0.29, 0.20), (2.52, 0.72, 0.20, 0.34), (2.26, 0.86, 0.13, 0.46)]
        arms.append(snake([(d(q, w)[0], y, d(q, w)[1], R_) for q, y, R_, w in ks], 14))
    arms = mirror(any_of(*arms))
    lump = un(0.55, mantle, ell((0, 1.6, -1.72), (1.42, 1.2, 1.2)))
    base = un(0.40, un(0.30, lump, mirror(ell(E, 0.89))), arms)
    socket = mirror(cone(E, (E[0] + 0.25, E[1] + 0.05, E[2] + 1.0), r * 1.075, r * 1.14))
    smile = both(0.04, ell((0, 1.30, -0.44), (0.52, 0.40, 0.42)), lambda p: p[:, 1] - 1.26 - 0.55 * p[:, 0] ** 2)
    f = cut(0.06, base, socket, smile)
    sp = [((0.42, 4.30, -1.65), 0.27), ((1.05, 3.95, -1.45), 0.20), ((0.0, 3.92, -0.98), 0.16), ((1.52, 3.5, -1.75), 0.26), ((0.62, 3.62, -0.88), 0.12), ((1.72, 3.1, -2.55), 0.30), ((0.5, 4.42, -2.5), 0.34), ((1.35, 3.9, -2.5), 0.24), ((0.7, 3.9, -3.4), 0.34), ((1.5, 3.05, -3.4), 0.24), ((0.25, 3.05, -3.95), 0.3)]
    spots = mirror(any_of(*[ell(c, q) for c, q in sp]))
    skin = tones(shade(OCT_LO, OCT_HI, lambda P, N: (P[:, 1] - 0.9) / 2.7), (0xffb27d, lambda P, N: 0.45 * smooth(0.9, 0.2, P[:, 1])), (0xff5f93, spot((0.98, 1.18, -0.62), 0.30)), (0x7c3fd6, lambda P, N: 0.35 * np.clip(N[:, 1], 0, 1) ** 2 * (P[:, 1] > 2.6)))
    k.on('head').sculpt(f, (-2.9, -0.2, -4.7), (2.9, 4.9, 1.1), 4000, [(GLOSS, skin), (spots, GLOSS.but(col=OCT_SPOT), None), (lambda p: p[:, 1] - 0.13, GLOSS.but(col=OCT_PALE), None, 0.3), (grow(smile, 0.03), GLOSS.but(col=0x6d1238), None)], sym=True, h=0.03, line=0.2)
    k.sculpt(ell((0, 0.98, -0.66), (0.30, 0.13, 0.22)), (-0.5, 0.7, -1.1), (0.5, 1.3, -0.2), 110, [(GLOSS.but(col=TONGUE), None)], h=0.03)
    for s, n in ((1, 'L'), (-1, 'R')):
        e = (E[0] * s, E[1], E[2])
        k.on('eye' + n)
        eyeball(k, e, r, (0.12 * s, 0.02, 1), 0x27cfc0, 0x0b4a63, lod, back=150, pupil=27, rim=50)
        eyelid(k.on('lid' + n), e, r, 57, 205, GLOSS, lambda v: lin(0xb060dc) * (1 - v) + lin(0x9048d0) * v, 5 * s, lod)


@model('tentacle', fit=(None, None, 7.0), freex=True, reach=0.8, light=0.1, tree={})
def _(k, lod):
    pts = [(0, 0.55, 0.15, 0.50), (0.10, 0.52, -1.4, 0.455), (-0.10, 0.46, -2.9, 0.385), (0.02, 0.42, -4.3, 0.31), (0.04, 0.50, -5.5, 0.245), (0, 0.80, -6.40, 0.20), (0, 1.36, -6.72, 0.168), (0, 1.82, -6.36, 0.142), (0, 1.76, -5.86, 0.118), (0, 1.40, -5.78, 0.094), (0, 1.26, -6.04, 0.072)]
    Q = spline(pts, 44)
    f0 = cut(0.02, snake(pts, 44), lambda p: -p[:, 2])
    cups = []
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q[:, :3], axis=0), axis=1))])
    s = 0.45
    while s < L[-1] - 0.15:
        q = np.array([np.interp(s, L, Q[:, i]) for i in range(4)])
        t = np.array([np.interp(s + 0.02, L, Q[:, i]) - np.interp(s - 0.02, L, Q[:, i]) for i in range(3)])
        t /= np.linalg.norm(t)
        down = np.cross(t, (1, 0, 0))                         # the belly side, outward on the curl
        for sd in (-1, 1):
            n = down * 0.62 + A3(1, 0, 0) * 0.785 * sd
            cups.append(cup(q[:3] + n * q[3] * 0.98, n, q[3] * 0.44))
        s += q[3] * 0.98
    cu = any_of(*cups)
    f = un(0.05, f0, cu)
    along = lambda P: np.clip(-P[:, 2] / 7, 0, 1)
    band = any_of(*[ell((0.18 * (1 if i % 2 else -1), 0.55 + q[1] - 0.05, q[2]), (q[3] * 0.62, q[3] * 0.7, q[3] * 0.5)) for i, q in enumerate(Q[3:30:4])])
    k.on('')
    k.sculpt(f, (-0.75, -0.25, -7.1), (0.75, 2.2, 0.2), 2100, [(GLOSS, tones(shade(OCT_HI, 0xc65fd0, lambda P, N: along(P) * 1.3), (OCT_LO, lambda P, N: smooth(0.55, 1.0, along(P)) * 0.8))), (band, GLOSS.but(col=OCT_SPOT), None), (grow(cu, 0.012), GLOSS, shade(0xffc4cf, 0xfff0ea, lambda P, N: 0.5 + 0 * P[:, 0]))], h=0.035, far=0.4, line=0.2)


ENAMEL, ORANGE, TEALR, INK = GLOSS.but(col=0xf7f0e2), GLOSS.but(col=0xff8a2b), GLOSS.but(col=0x18a5b4), GLOSS.but(col=0x27323d)


@model('robot', lods=1, fit=(4.0, 5.0, None), freex=True, reach=1.3, light=0.12, tree=dict(
    body=((0, 1.0, 0), ''), head=((0, 2.92, 0), 'body'), eyes=((0, 3.68, 0.9), 'head'), antenna=((0, 4.42, 0), 'head'), armL=((1.22, 2.22, 0), 'body'), armR=((-1.22, 2.22, 0), 'body')))
def _(k, lod):
    pill = lambda x, y, w, h, r: (lambda p: np.linalg.norm(np.maximum(np.abs(p[:, :2] - A3(x, y)) - A3(w - r, h - r), 0), axis=1) - r)
    front = lambda p: 0.2 - p[:, 2]
    # body: an egg with a belt groove, a round belly hatch and boots
    egg = un(0.5, ell((0, 1.62, 0), (1.26, 1.08, 1.12)), ell((0, 2.12, 0), (1.02, 0.80, 0.94)))
    hatch = lambda p: np.hypot(p[:, 0], p[:, 1] - 1.80) - 0.56
    boots = mirror(both(0.08, un(0.16, ell((0.62, 0.30, 0.20), (0.46, 0.46, 0.66)), cone((0.60, 0.4, 0), (0.55, 0.95, 0), 0.30, 0.30)), lambda p: -p[:, 1]))
    belt = lambda p: np.abs(p[:, 1] - 1.12 - 0.02 * p[:, 2]) - 0.028
    rim = lambda p: np.maximum(np.abs(hatch(p)) - 0.03, front(p))
    skinb = cut(0.03, egg, lambda p: np.maximum(np.maximum(belt(p), -egg(p) - 0.05), -1.0), lambda p: np.maximum(rim(p), -egg(p) - 0.05))
    neck = un(0.03, *[ring((0, 2.80 + 0.12 * i, 0), 0.40, 0.085, ax=1) for i in range(3)], disc((0, 2.9, 0), 0.40, 0.5, ax=1))
    body = un(0.03, skinb, neck, boots)
    heart = lambda p: np.maximum(np.hypot(np.abs(p[:, 0]) * 1.0 - 0.125, np.minimum(p[:, 1] - 1.86, 0) * 0 + (p[:, 1] - 1.86)) - 0.165, front(p))
    heart = lambda p, g=heart: np.minimum(g(p), np.maximum(np.maximum((np.abs(p[:, 0]) + (1.80 - p[:, 1]) * 1.0) * 0.7071 - 0.186, p[:, 1] - 1.80 - 0.02), front(p)))
    soles = lambda p: np.maximum(p[:, 1] - 0.13, -1)
    k.on('body').sculpt(body, (-1.5, -0.2, -1.3), (1.5, 3.3, 1.3), 2000, [
        (ENAMEL, tones(0xf7f0e2, (0xdfe9ea, lambda P, N: 0.6 * np.clip(-N[:, 1], 0, 1)))),
        (lambda p: np.minimum(belt(p), rim(p)) - 0.016, INK, None),
        (lambda p: np.maximum(p[:, 1] - 1.095 - 0.02 * p[:, 2], boots(p) * 0 - 1), TEALR, None),
        (lambda p: np.maximum(hatch(p) + 0.05, front(p)), DARKG, None),
        (heart, SKIN.but(col=0xff4a62, glow=0.6), None, 0.09),
        (grow(boots, 0.035), ORANGE, None), (soles, INK, None), (grow(neck, 0.012), INK, None)], h=0.03, sym=True, line=0.17)
    # head: a wide helmet with a glass visor
    dome = un(0.25, rbox((0, 3.64, 0), (1.22, 0.80, 0.98), 0.72), ell((0, 3.72, 0.05), (1.24, 0.80, 1.0)))
    vis = lambda p: np.maximum(pill(0, 3.62, 0.94, 0.54, 0.46)(p), front(p))
    vrim = lambda p: np.abs(vis(p)) - 0.035
    ears = mirror(un(0.03, disc((1.24, 3.62, 0), 0.40, 0.24, 0.07, 0), disc((1.38, 3.62, 0), 0.24, 0.16, 0.05, 0)))
    helm = cut(0.03, dome, lambda p: np.maximum(vrim(p), -dome(p) - 0.055))
    f = un(0.02, helm, ears)
    mouth = lambda p: np.maximum(np.maximum(np.abs(np.hypot(p[:, 0], p[:, 1] - 3.56) - 0.24) - 0.042, p[:, 1] - 3.48), front(p))
    k.on('head').sculpt(f, (-1.6, 2.6, -1.2), (1.6, 4.7, 1.3), 2300, [
        (ENAMEL, tones(0xf7f0e2, (0xdfe9ea, lambda P, N: 0.6 * np.clip(-N[:, 1], 0, 1)))),
        (lambda p: np.maximum(np.abs(p[:, 0]) - 0.24, 4.16 - p[:, 1]), ORANGE, None), (grow(vrim, 0.018), INK, None), (grow(vis, -0.05), DARKG, None),
        (grow(ears, 0.012), TEALR, None), (mirror(lambda p: np.maximum(np.hypot(p[:, 1] - 3.62, p[:, 2]) - 0.25, 1.30 - p[:, 0])), ORANGE, None)], h=0.028, sym=True, line=0.17)
    ey = both(0.03, grow(dome, 0.035), lambda p: np.maximum(np.minimum(pill(0.42, 3.72, 0.17, 0.25, 0.17)(p), pill(-0.42, 3.72, 0.17, 0.25, 0.17)(p)), front(p)))
    ey = cut(0.02, ey, grow(dome, -0.05))
    k.sculpt(cut(0.02, both(0.02, grow(dome, 0.022), mouth), grow(dome, -0.05)), (-0.5, 3.1, 0.5), (0.5, 3.6, 1.3), 170, [(SKIN.but(col=0x5ff2ff, glow=0.8), None)], h=0.015)
    k.on('eyes').sculpt(ey, (-0.7, 3.3, 0.5), (0.7, 4.1, 1.3), 320, [(SKIN.but(group='eyes', col=0x9ff6ff), None)], h=0.02)
    ant = un(0.03, *[ring((0, 4.46 + 0.075 * i, 0), 0.10 - 0.01 * i, 0.036, ax=1) for i in range(4)], cone((0, 4.38, 0), (0, 4.95, 0), 0.05, 0.035), disc((0, 4.42, 0), 0.19, 0.08, 0.03, 1))
    k.on('antenna').sculpt(ant, (-0.4, 4.2, -0.4), (0.4, 5.2, 0.4), 360, [(INK, None)], h=0.018)
    k.sculpt(ell((0, 5.02, 0), 0.155), (-0.3, 4.8, -0.3), (0.3, 5.3, 0.3), 160, [(SKIN.but(col=0xffc23d, glow=0.8), None)], h=0.03)
    # arms: a ball joint, a ribbed hose, a big mitten
    Q = spline([(1.24, 2.22, 0.0, 0.17), (1.56, 1.95, 0.04, 0.16), (1.70, 1.55, 0.14, 0.13)], 6)
    hose = un(0.03, snake(Q, 8), *[ell(q[:3], 0.215) for q in Q[1:6]])
    ball = ell((1.24, 2.22, 0), 0.31)
    cuff = turn(un(0.05, disc((1.74, 1.42, 0.2), 0.30, 0.16, 0.07, 1), ell((1.74, 1.20, 0.2), (0.35, 0.32, 0.34))), (1.74, 1.42, 0.2), rx=-0.25)
    hand = un(0.06, ell((1.75, 0.92, 0.30), (0.27, 0.23, 0.25)), snake([(1.60, 0.84, 0.34, 0.115), (1.53, 0.66, 0.44, 0.115), (1.56, 0.54, 0.56, 0.105)], 6), snake([(1.84, 0.84, 0.32, 0.115), (1.92, 0.65, 0.40, 0.115), (1.90, 0.53, 0.52, 0.105)], 6), snake([(1.66, 0.98, 0.42, 0.105), (1.58, 0.90, 0.62, 0.105), (1.62, 0.80, 0.73, 0.095)], 6))
    arm = un(0.02, hose, ball, cuff, hand)
    for s, n in ((1, 'L'), (-1, 'R')):
        with k.at(sc=(s, 1, 1)):
            k.on('arm' + n).sculpt(arm, (0.8, 0.3, -0.5), (2.3, 2.7, 1.0), 1000, [(INK, None), (grow(ball, 0.012), ORANGE, None), (grow(cuff, 0.012), ENAMEL, None), (lambda p: np.maximum(cuff(p) - 0.012, 1.34 - p[:, 1] - 0.25 * (p[:, 2] - 0.2)), TEALR, None), (grow(hand, 0.006), ORANGE, None)], h=0.026, line=0.2)


FUR, FURD, FACE = 0xa9663a, 0x7a4326, 0xffd3a4
COAT = Mat(PLASTER, 0xffffff, uvs=0.22, angle=80)


@model('monkey', fit=(None, 1.2, None), freex=True, reach=0.5, light=0.12, tree=dict(
    body=((0, 0.10, 0), ''), head=((0, 0.60, 0.02), 'body'), armL=((0.17, 0.52, 0.02), 'body'), armR=((-0.17, 0.52, 0.02), 'body'), tail=((0, 0.13, -0.16), 'body')))
def _(k, lod):
    trunk_ = un(0.12, ell((0, 0.29, -0.01), (0.225, 0.245, 0.20)), ell((0, 0.47, 0.0), (0.165, 0.17, 0.145)))
    legs = mirror(un(0.05, snake([(0.13, 0.16, 0.02, 0.115), (0.29, 0.25, 0.17, 0.092), (0.27, 0.10, 0.30, 0.066)], 9), ell((0.27, 0.075, 0.38), (0.078, 0.062, 0.13))))
    toes = mirror(un(0.02, *[ell((0.27 + x, 0.085, 0.49), (0.030, 0.036, 0.048)) for x in (-0.052, 0, 0.052)], ell((0.185, 0.085, 0.38), (0.036, 0.03, 0.045))))
    body = un(0.03, un(0.07, trunk_, legs), toes)
    body = un(0.05, body, snake([(0, 0.52, -0.01, 0.115), (0, 0.76, -0.01, 0.105)], 4))         # the neck, up into the skull
    fur = tones(shade(FURD, FUR, lambda P, N: 0.35 + P[:, 1] / 0.9), (0xc98350, lambda P, N: 0.5 * np.clip(N[:, 1], 0, 1)))
    pale = tones(FACE, (0xf0b07c, lambda P, N: 0.5 * np.clip(-N[:, 1], 0, 1)))
    feet = mirror(lambda p: np.maximum(0.275 - p[:, 2] + 0.35 * (p[:, 1] - 0.09), np.abs(p[:, 0] - 0.26) - 0.14))
    k.on('body').sculpt(body, (-0.5, -0.05, -0.3), (0.5, 0.95, 0.62), 1250, [(COAT, fur), (ell((0, 0.31, 0.21), (0.155, 0.20, 0.13)), COAT, pale), (feet, COAT, pale)], h=0.012, sym=True, e=0.006, line=0.05)
    eye, er = (0.098, 0.915, 0.185), 0.088
    skull = un(0.08, ell((0, 0.88, 0.0), (0.262, 0.235, 0.225)), mirror(ell((0.13, 0.78, 0.09), (0.125, 0.10, 0.12))))
    muz = un(0.05, ell((0, 0.765, 0.17), (0.165, 0.112, 0.115)), ell((0, 0.815, 0.225), (0.07, 0.05, 0.055)))
    ear = mirror(turn(cut(0.02, ell((0.31, 0.885, -0.01), (0.12, 0.125, 0.045)), ell((0.315, 0.885, 0.045), (0.082, 0.088, 0.045))), (0.27, 0.885, 0), ry=-0.35))
    tuftf = un(0.03, snake([(0, 1.06, 0.03, 0.060), (0.0, 1.16, 0.045, 0.038), (0.02, 1.215, 0.10, 0.014)], 6), snake([(-0.045, 1.06, 0.03, 0.05), (-0.08, 1.13, 0.05, 0.032), (-0.10, 1.165, 0.10, 0.012)], 6), snake([(0.05, 1.06, 0.03, 0.05), (0.09, 1.13, 0.03, 0.030), (0.12, 1.15, 0.07, 0.012)], 6))
    lids = mirror(ell(eye, er * 1.20))
    grin = both(0.01, ell((0, 0.745, 0.275), (0.105, 0.062, 0.075)), lambda p: p[:, 1] - 0.728 - 2.6 * p[:, 0] ** 2)
    h0 = un(0.03, un(0.035, un(0.045, skull, muz), lids), ear)
    hole = mirror(cone(eye, (eye[0] + 0.06, eye[1] + 0.01, eye[2] + 0.2), er * 0.97, er * 1.02))
    head = cut(0.012, un(0.02, h0, tuftf), hole, grin, mirror(ell((0.024, 0.835, 0.278), (0.011, 0.008, 0.012))))
    mask = un(0.05, mirror(lambda p: np.maximum(np.hypot(p[:, 0] - 0.093, (p[:, 1] - 0.915) * 0.86) - 0.128, 0.02 - p[:, 2])), lambda p: np.maximum(np.hypot(p[:, 0] * 0.80, p[:, 1] - 0.76) - 0.142, 0.05 - p[:, 2]))
    inner = mirror(lambda p: np.maximum(np.hypot(p[:, 0] - 0.325, p[:, 1] - 0.885) - 0.088, -0.01 - p[:, 2]))
    k.on('head').sculpt(head, (-0.5, 0.55, -0.3), (0.5, 1.3, 0.42), 1700, [(COAT, fur), (mask, COAT, tones(pale, (0xff8f78, spot((0.165, 0.80, 0.15), 0.05)))), (inner, COAT, tones(0xffb99a)), (grow(grin, 0.004), SKIN.but(col=MOUTH), None), (mirror(ell((0.024, 0.835, 0.278), (0.013, 0.010, 0.02))), SKIN.but(col=0x5a2a1c), None)], h=0.009, sym=True, e=0.005, line=0.035)
    k.sculpt(ell((0, 0.700, 0.248), (0.055, 0.022, 0.03)), (-0.1, 0.65, 0.2), (0.1, 0.74, 0.32), 60, [(GLOSS.but(col=TONGUE), None)], h=0.008)
    for s in (1, -1):
        eyeball(k, (eye[0] * s, eye[1], eye[2]), er, (0.10 * s, 0, 1), 0x9a5426, 0x3a1a0c, lod, back=95, pupil=30, rim=50, seg=18)
    arm = un(0.03, snake([(0.165, 0.52, 0.0, 0.082), (0.31, 0.44, 0.06, 0.066), (0.335, 0.33, 0.19, 0.056), (0.29, 0.285, 0.27, 0.052)], 9), ell((0.283, 0.275, 0.305), (0.056, 0.05, 0.056)), *[snake([(0.283 + x, 0.27, 0.33, 0.026), (0.283 + x * 1.2, 0.235, 0.372, 0.021)], 2) for x in (-0.034, 0, 0.034)])
    for s, n in ((1, 'L'), (-1, 'R')):
        with k.at(sc=(s, 1, 1)):
            k.on('arm' + n).sculpt(arm, (0.05, 0.12, -0.12), (0.45, 0.65, 0.45), 560, [(COAT, fur), (lambda p: 0.262 - p[:, 2] + 0.3 * (p[:, 1] - 0.28), COAT, pale)], h=0.011, e=0.005)
    k.on('tail').sculpt(snake([(0, 0.13, -0.15, 0.052), (0.05, 0.075, -0.32, 0.046), (0.16, 0.14, -0.46, 0.042), (0.24, 0.34, -0.46, 0.040), (0.22, 0.54, -0.38, 0.038), (0.10, 0.62, -0.32, 0.036), (0.02, 0.53, -0.32, 0.035), (0.07, 0.44, -0.34, 0.033)], 30), (-0.15, -0.05, -0.65), (0.42, 0.8, 0.0), 520, [(COAT, fur)], h=0.013, e=0.006)


# ------------------------------------------------------------------ jungle obstacles
MOSS = Mat(HEDGE, 0xf6ffb4, uvs=0.55)
STONEJ = Mat(TRIM, 0xbdb7a2, uvs=0.9)
SLATE = Mat(TRIM, 0x9d95c2, uvs=1.0)
CUTWOOD = Mat(CLAY, 0xf0c98c)


def bark(col, stretch, uvs=1.0):
    m = Mat(ROCK, col, uvs=uvs, angle=50)
    m.stretch = stretch
    return m


def mossy(k, f, lo, hi, tris, mat, col=None, h=0.03, thick=0.05, up=0.55, seed=3, freq=1.6, wild=0.5, more=(), hard=True, line=0, far=0.35):
    """a carved thing under a blanket of moss"""
    g, w = moss(f, thick, up, seed, freq, wild)
    return k.sculpt(g, lo, hi, tris, [(mat, col), *more, (w, MOSS, lambda P, N: (0.62 + 0.45 * np.clip(N[:, 1:2], 0, 1)) * np.ones(3))], h=h, hard=hard, line=line, far=far)


def sprig(k, x, y, z, s, cell, a, lean=0.0, dark=0.72):
    """one upright leaf picture, facing the angle a, leaning back; lit from above"""
    u0, v0 = (cell % 4) / 4 + 0.00875, (cell // 4) / 4 + 0.00875
    d, b = Vector((math.cos(a), 0, -math.sin(a))), Vector((-math.sin(a) * lean, math.cos(lean), -math.cos(a) * lean))
    V = [Vector((x, y, z)) + d * su * s * 0.5 + b * sv * s for su, sv in ((-1, 0), (1, 0), (1, 1), (-1, 1))]
    k.add(V, [(0, 1, 2, 3)], LEAF, uv=[(u0, v0 + 0.2325), (u0 + 0.2325, v0 + 0.2325), (u0 + 0.2325, v0), (u0, v0)], nor=[(0.2 * math.sin(a), 0.9, 0.4)] * 4, sway=[0, 0, 0.35, 0.35], col=np.array([dark, dark, 1.05, 1.05]))


def leaves(k, items, cell, centre, wob=0.3):
    k.cards(items, LEAF, centre, cell, wob=wob)


def stud(k, c, r, h, mat, lod=0, seg=14):
    """a low dome on a wall facing +z"""
    seg = seg if lod == 0 else min(seg, 7)
    P = [(1.0, 0), (0.93, 0.62), (0.66, 0.92), (0, 1.0)] if seg > 8 else [(1.0, 0), (0.74, 0.8), (0, 1.0)]
    V = [(c[0] + r * q * math.cos(i / seg * TAU), c[1] + r * q * math.sin(i / seg * TAU), c[2] + h * t) for q, t in P[:-1] for i in range(seg)] + [(c[0], c[1], c[2] + h)]
    F = [(j * seg + i, j * seg + (i + 1) % seg, (j + 1) * seg + (i + 1) % seg, (j + 1) * seg + i) for j in range(len(P) - 2) for i in range(seg)]
    F += [((len(P) - 2) * seg + i, (len(P) - 2) * seg + (i + 1) % seg, len(V) - 1) for i in range(seg)]
    k.add(V, F, mat.but(angle=70))


def toadstool(k, x, y, z, s, col, tilt=(0, 0), lod=0, glow=0.0):
    with k.at(x, y, z, rx=tilt[0], rz=tilt[1], sc=s):
        k.lathe([(0.17, -0.1), (0.13, 0.25), (0.12, 0.55), (0.16, 0.62)], 0, 0, 0, Mat(PLASTER, 0xfff0d8, uvs=0.5, angle=80), seg=7, cap=False)
        k.lathe([(0.10, 0.56), (0.44, 0.52), (0.50, 0.58), (0.45, 0.74), (0.28, 0.90), (0.02, 0.96)], 0, 0, 0, SKIN.but(col=col, glow=glow), seg=9, cap=False)


@model('log', fit=(2.2, 0.6, 0.6), reach=0.7)
def _(k, lod):
    cy = lambda p: 0.275 - 0.035 * np.cos(p[:, 0] * 2.6)
    ax = lambda p: np.arctan2(p[:, 1] - cy(p), p[:, 2])
    rad = lambda p: np.hypot(p[:, 1] - cy(p), p[:, 2])
    R0 = lambda p: 0.232 + 0.05 * smooth(0.55, 1.1, -p[:, 0]) + 0.02 * smooth(0.8, 1.1, p[:, 0]) + (0.014 + 0.02 * smooth(0.6, 1.1, np.abs(p[:, 0]))) * np.sin(ax(p) * 7 + 1.8 * noise3(p, 1.1, 4)) + 0.016 * noise3(p, 2.6, 2)
    trunk_ = lambda p: rad(p) - R0(p)
    ends = lambda p: np.abs(p[:, 0]) - 1.08 - 0.03 * np.sin(ax(p) * 3 + 1)
    stub = snake([(0.42, 0.32, 0.12, 0.125), (0.50, 0.40, 0.24, 0.092), (0.53, 0.44, 0.32, 0.085)], 4)
    knot = ell((-0.25, 0.27, 0.235), (0.11, 0.09, 0.05))
    hollow = lambda p: np.maximum(rad(p) - 0.165 - 0.02 * np.sin(ax(p) * 4), 0.72 - np.abs(p[:, 0]))
    f = cut(0.02, both(0.03, un(0.05, trunk_, stub, ring((-0.25, 0.27, 0.225), 0.10, 0.035)), ends), hollow)
    face = lambda p: np.maximum(1.055 + 0.03 * np.sin(ax(p) * 3 + 1) - np.abs(p[:, 0]), rad(p) - R0(p) + 0.03)
    tip = lambda p: np.maximum(stub(p) - 0.05, 0.305 - p[:, 2] - 0.3 * (p[:, 1] - 0.44))
    mossy(k, f, (-1.25, -0.1, -0.5), (1.25, 0.75, 0.5), 900, bark(0xd09a6a, (0.4, 1.3, 1.3)), tones(0xffffff, (0x7a4f34, lambda P, N: 0.7 * smooth(0.25, 0.0, P[:, 1]))), h=0.022, thick=0.03, up=0.80, wild=0.55, freq=1.7, seed=9, more=[
        (face, CUTWOOD, lambda P, N: (0.80 + 0.2 * np.cos(rad(P) * 95))[:, None] * np.ones(3)), (grow(hollow, 0.015), Mat(SOIL, 0x9a7a60), None), (tip, CUTWOOD, None, 0.07), (knot, bark(0x8a5a3c, (1, 1, 1)), None, 0.07)], hard=False, far=0.35)
    if lod == 0:
        toadstool(k, -0.62, 0.42, 0.18, 0.24, 0xff6a3a, (0.7, 0.15))
        toadstool(k, -0.80, 0.33, 0.24, 0.17, 0xff8f55, (1.0, 0.3))
        toadstool(k, -0.47, 0.36, 0.215, 0.13, 0xffa060, (0.9, -0.3))
        for x, z, s, a in ((0.15, 0.0, 0.30, 0.3), (0.86, 0.05, 0.34, -0.4)):
            for q in (0, 1.1):
                sprig(k, x, 0.47, z, s, 7, a + q, 0.2)


@model('vine', fit=(2.4, 2.4, None), y0=1.0, leafy=1, reach=1.0)
def _(k, lod):
    W_ = bark(0x9a6f48, (0.5, 1.4, 1.4), 0.7)
    r = np.random.default_rng(4)
    A = [(-1.2, 3.18, 0.0, 0.10), (-0.6, 3.27, 0.06, 0.085), (0, 3.22, -0.04, 0.08), (0.6, 3.28, 0.05, 0.085), (1.2, 3.20, 0.0, 0.10)]
    Q = spline(A, 14)
    k.tube([q[:3] for q in Q], [q[3] for q in Q], W_, seg=7, caps=True)
    B = [(q[0], q[1] + 0.085 * math.cos(i * 1.25), q[2] + 0.085 * math.sin(i * 1.25), 0.045) for i, q in enumerate(Q)]
    k.tube([b[:3] for b in B], 0.042, W_.but(col=0x7f8a4a), seg=5)
    n = 11
    it, fl = [], []
    for i in range(n):
        x = -1.08 + 2.16 * i / (n - 1) + r.uniform(-0.05, 0.05)
        z = 0.10 * (1 if i % 2 else -1)
        bot = 1.10 + (0.0 if i % 3 == 1 else r.uniform(0.0, 0.28))
        ph = r.uniform(0, 6)
        P = [(x + 0.05 * math.sin(ph + t * 5), 3.2 + (bot + 0.1 - 3.2) * t, z + 0.03 * math.cos(ph + t * 4)) for t in np.linspace(0, 1, 6)]
        if lod == 0:
            k.tube(P, [0.032, 0.03, 0.028, 0.024, 0.02, 0.012], W_.but(col=0x6f8a42, sway=0.0), seg=4)
        m = 9 if lod == 0 else 4
        for j in range(m):
            t = (j + 0.5) / m
            q = np.array(P[0]) * (1 - t) + np.array(P[-1]) * t
            s = (0.52 - 0.16 * t) * (1 if lod == 0 else 1.5)
            it.append((q[0] + r.uniform(-0.05, 0.05), max(q[1], 1.02 + s * 0.42), z + r.uniform(-0.06, 0.10), s))
        fl.append((P[-1][0], bot + 0.13, z + 0.12, 0.27))
        if i % 2:
            fl.append((x + 0.06, r.uniform(1.8, 2.9), z + 0.18, 0.3))
    k.cards(it, LEAF, (0, 2.0, -5), 13, wob=0.22)
    k.cards([(x + 0.09, y - 0.12, z + 0.05, s * 0.9) for x, y, z, s in it[1::3]], LEAF, (0, 2.0, -4), 0, wob=0.3)
    k.cards(fl if lod == 0 else fl[::2], LEAF, (0, 2.0, -4), 2, wob=0.25)
    k.cards([(x, 3.32 + 0.04 * (j % 2), 0.1, 0.5) for j, x in enumerate(np.linspace(-1.0, 1.0, 9 if lod == 0 else 5))], LEAF, (0, 2.4, -1.6), 13, wob=0.3)


@model('rock', fit=(1.9, 2.1, 1.7), reach=1.2)
def _(k, lod):
    f = un(0.14, ell((0.05, 0.85, 0), (0.92, 1.05, 0.82)), ell((-0.42, 0.45, 0.32), (0.55, 0.52, 0.48)), ell((0.45, 1.45, -0.15), (0.48, 0.55, 0.5)))
    pl = [((-0.75, 0.35, 0.65), 0.88), ((0.65, 0.30, 0.72), 0.94), ((0.15, 0.9, 0.55), 1.42), ((1, 0.15, -0.1), 0.86), ((-0.9, 0.6, -0.3), 1.05), ((-0.35, 1, 0.1), 1.60), ((0.05, -0.15, 1), 0.66), ((0.4, 1.0, -0.6), 1.86), ((0.0, 0.2, -1), 0.85)]
    f = both(0.10, f, lambda p: np.max([p @ (A3(*n) / np.linalg.norm(n)) - d for n, d in pl], 0))
    f = rough(f, 0.035, 2.0, 3)
    f = both(0.02, f, lambda p: -p[:, 1])
    mossy(k, f, (-1.3, -0.1, -1.2), (1.3, 2.4, 1.2), 1050, STONEJ, tones(0xffffff, (0x8f9a78, lambda P, N: 0.6 * smooth(0.7, 0.0, P[:, 1]))), h=0.04, thick=0.07, up=0.50, wild=0.42, freq=1.5, line=0.16, far=0.3)
    if lod == 0:
        for x, y, z, s, c, a in ((-0.78, 0.0, 0.62, 0.62, 7, 0.5), (-0.6, 0.0, 0.74, 0.55, 7, -0.6), (0.72, 0.0, 0.62, 0.5, 7, -0.4), (-0.35, 1.70, 0.1, 0.42, 7, 0.4), (-0.2, 1.72, 0.05, 0.38, 7, -0.8)):
            sprig(k, x, y - 0.02, z, s, c, a, 0.25)


@model('egg', at='centre', fit=(1.9, 1.7, 1.7), reach=1.0)
def _(k, lod):
    w = lambda p: 1 + 0.15 * p[:, 0]
    f = lambda p: (np.sqrt((p[:, 0] / 0.98) ** 2 + (p[:, 1] * w(p) / 0.85) ** 2 + (p[:, 2] * w(p) / 0.85) ** 2) - 1) * 0.85
    r = np.random.default_rng(12)
    big, small = [], []
    for i in range(17):
        y = 1 - 2 * (i + 0.5) / 17
        a = i * 2.39996
        d = A3(y, math.sqrt(1 - y * y) * math.cos(a), math.sqrt(1 - y * y) * math.sin(a))
        c = d * (0.98, 0.85, 0.85)
        (big if i % 2 else small).append(ell(c, r.uniform(0.21, 0.29) if i % 2 else r.uniform(0.12, 0.17)))
    big, small = any_of(*big), any_of(*small)
    g = lambda p: f(p) - 0.016 * smooth(0.02, -0.03, np.minimum(big(p), small(p)))
    k.sculpt(g, (-1.15, -1, -1), (1.15, 1, 1), 420, [(GLOSS, tones(0xfff0cc, (0xffd59a, lambda P, N: 0.8 * smooth(0.0, 0.95, np.abs(P[:, 0]))))), (big, GLOSS, shade(0x1fa79a, 0x3fd0a8, lambda P, N: 0.5 + 0.5 * N[:, 1])), (small, GLOSS.but(col=0xff8450), None)], h=0.035, line=0.2, far=0.6)


@model('banana', fit=(0.9, 0.4, 0.9), reach=0.4)
def _(k, lod):
    for i, (a, L_, up) in enumerate(((0.55, 1.0, 0.10), (2.15, 0.94, 0.03), (3.65, 1.02, 0.07), (5.25, 0.95, 0.02))):
        ca, sa = math.cos(a), math.sin(a)

        def pt(u, v, h):
            s = v
            q = 0.035 + 0.43 * L_ * s ** 0.92
            y = 0.045 + 0.225 * (1 - s) ** 2.2 + 0.03 * math.sin(s * PI) + up * max(0, s - 0.72) ** 2 * 12
            w = 0.135 * (0.36 + 0.64 * math.sin(PI * min(1, 0.10 + 0.80 * s)) ** 0.8) * (1 - max(0, s - 0.72) * 2.6)
            c = u * 2 - 1
            y += h * (1 - c * c) * 0.03 - 0.05 * c * c * (1 - 0.55 * s) * (0.35 + s)
            t = c * w + 0.05 * math.sin(s * 3 + i) * s
            return (ca * q - sa * t, max(0.004, y), sa * q + ca * t)
        k.grid(lambda u, v: pt(u, v, 1), 4, 8, GLOSS.but(col=0xffffff, angle=70), col=lambda u, v: lin(0xffd21f) * (1 - 0.22 * (abs(u - 0.5) < 0.01)) * (1 - 0.7 * max(0, v - 0.93) / 0.07) * (0.86 + 0.14 * v))
        k.grid(lambda u, v: pt(1 - u, v, -1), 4, 8, SKIN.but(col=0xfff3c4, angle=70))
    horn(k, [(0, 0.16, 0, 0.085), (0.0, 0.27, 0.0, 0.062), (0.012, 0.35, 0.01, 0.04), (0.02, 0.385, 0.015, 0.038)], GLOSS.but(col=0xffcb1c), 8, 5)
    horn(k, [(0.02, 0.375, 0.015, 0.041), (0.028, 0.405, 0.02, 0.036)], SKIN.but(col=0x5d3f1c), 8, 1)


@model('raft', fit=(2.2, 0.25, 4.0), reach=0.5)
def _(k, lod):
    r = np.random.default_rng(3)
    n = 8
    for i in range(n):
        x, y = (i - (n - 1) / 2) * 0.274, 0.0
        z0, z1 = r.uniform(-0.04, 0.10), -4 + r.uniform(-0.10, 0.06)
        if i == 2:
            z0 = 0.10
        if i == 5:
            z1 = -4.10
        R_ = r.uniform(0.122, 0.132)
        j0 = r.uniform(0.3, 0.7)
        P, Q = [(x, y, z0)], [R_ * 1.03]
        z = z0 - j0
        while z > z1 + 0.15:
            P += [(x, y, z + 0.03), (x, y, z - 0.03)]
            Q += [R_ * 0.96, R_ * 1.10]
            z -= r.uniform(0.85, 1.05)
        P.append((x, y, z1)), Q.append(R_ * 1.02)
        c = [0xdcb548, 0xc4ac3c, 0xe6c45c, 0xaeb244][i % 4]
        k.tube(P, Q, Mat(CLAY, c, grain='x', angle=70), seg=7)
        for z, s in ((z0, 1), (z1, -1)):
            k.tube([(x, y, z - 0.002 * s), (x, y, z + 0.004 * s)], [R_ * 1.03, R_ * 0.70], CUTWOOD.but(angle=20), seg=7)
            if s > 0 and lod == 0:
                k.tube([(x, y, z + 0.003), (x, y, z + 0.005)], [R_ * 0.71, 0.002], Mat(SOIL, 0x8a6a4a, angle=30), seg=7)
    for z in (-0.62, -3.35):                                     # lashings, riding over each pole
        for d in (-0.055, 0.055):
            P = [((i - (n - 1) / 2) * 0.274 + 0.155 * math.sin(a), 0.155 * math.cos(a), z + d + 0.01 * (-1) ** i) for i in range(n) for a in (-0.8, 0, 0.8)]
            P = [(-1.10, -0.05, z + d)] + P + [(1.10, -0.05, z + d)]
            k.tube(P, 0.027, Mat(CLAY, 0xd8b078, uvs=0.3, angle=70), seg=3)


@model('totem', fit=(2.2, 4.6, 1.0), reach=1.0)
def _(k, lod):
    W0 = Mat(WOOD, 0xd9a877, grain='y', uvs=1.6, angle=45)
    P_ = lambda c: Mat(PLASTER, c, uvs=0.5, angle=50)
    z = -0.5
    circ = lambda x, y, r, sy=1.0: (lambda p: np.hypot(np.abs(p[:, 0]) - x, (p[:, 1] - y) / sy) - r)
    ext = lambda g, zc, d, r=0.05: both(r, g, lambda p: np.abs(p[:, 2] - zc) - d)
    base = rbox((0, 0.14, z), (1.08, 0.16, 0.50), 0.05)
    # the frog below, the monkey in the middle, the toucan with spread wings above
    b1 = rbox((0, 0.98, z), (0.98, 0.74, 0.42), 0.20)
    eye1 = ext(circ(0.46, 1.62, 0.27), z + 0.12, 0.36, 0.08)
    b2 = rbox((0, 2.30, z), (0.80, 0.62, 0.40), 0.20)
    ear2 = ext(circ(0.90, 2.42, 0.25), z + 0.02, 0.14, 0.06)
    muz2 = ell((0, 2.08, z + 0.36), (0.50, 0.30, 0.17))
    b3 = rbox((0, 3.45, z), (0.62, 0.62, 0.38), 0.22)
    wing = mirror(un(0.05, turn(rbox((0.86, 3.62, z), (0.34, 0.15, 0.13), 0.09), (0.6, 3.6, z), rz=0.42), turn(rbox((0.82, 3.38, z), (0.30, 0.14, 0.13), 0.09), (0.6, 3.4, z), rz=0.26), turn(rbox((0.76, 3.15, z), (0.24, 0.13, 0.13), 0.09), (0.6, 3.15, z), rz=0.12)))
    beak = un(0.06, snake([(0, 3.50, z + 0.30, 0.20), (0, 3.46, z + 0.46, 0.17), (0, 3.34, z + 0.54, 0.11), (0, 3.22, z + 0.53, 0.05)], 6))
    crest = un(0.03, *[turn(rbox((0, 4.28, z), (0.12, 0.34, 0.12), 0.10), (0, 3.9, z), rz=a) for a in (-0.38, 0, 0.38)])
    grin1 = lambda p: np.maximum(np.maximum(np.abs(p[:, 0]) - 0.70, np.abs(p[:, 1] - 0.70 - 0.34 * p[:, 0] ** 2) - 0.13), 0.30 - (p[:, 2] - z))
    grin2 = lambda p: np.maximum(np.maximum(np.abs(p[:, 0]) - 0.30, np.abs(p[:, 1] - 1.96 - 1.1 * p[:, 0] ** 2) - 0.07), 0.40 - (p[:, 2] - z))
    f = un(0.03, base, un(0.06, b1, eye1), un(0.05, b2, ear2, muz2), un(0.05, b3, wing, crest), beak)
    f = cut(0.03, f, grin1, grin2)
    F = lambda g, d: (lambda p: np.maximum(g(p), d - (p[:, 2] - z)))
    paint = [(W0, tones(0xffffff, (0x8a6a4a, lambda P, N: 0.5 * smooth(0.5, 0.0, P[:, 1])))),
             (lambda p: np.maximum(np.minimum(b1(p), eye1(p)) - 0.02, 0.32 - p[:, 1]), P_(0x3fae6a), None),
             (lambda p: np.maximum(F(circ(0, 0.55, 0.66, 0.9), 0.3)(p), b1(p) - 0.03), P_(0xb9dc6a), None, 0.22), (grow(grin1, 0.02), P_(0x7a2433), None),
             (lambda p: np.maximum(np.minimum(b2(p), ear2(p)) - 0.02, 1.74 - p[:, 1]), P_(0xe2553d), None), (F(circ(0.90, 2.42, 0.15), 0.1), P_(0xffc27a), None),
             (F(lambda p: np.minimum(circ(0.27, 2.42, 0.20)(p), muz2(p) - 0.02), 0.2), P_(0xffd79a), None, 0.2), (grow(grin2, 0.015), P_(0x7a2433), None),
             (lambda p: np.maximum(b3(p) - 0.02, 2.96 - p[:, 1]), P_(0x2a5f9e), None), (F(circ(0, 3.12, 0.34, 0.9), 0.2), P_(0xfff0d0), None),
             (grow(wing, 0.012), P_(0x28a9a4), None), (grow(crest, 0.015), P_(0xffb52e), None), (grow(beak, 0.012), P_(0xff8a2b), None)]
    k.sculpt(f, (-1.3, -0.1, -1.1), (1.3, 4.8, 0.35), 800, paint, h=0.035, sym=True, hard=True, line=0.45, far=0.55, e=0.012)
    for x, y, zz, q in ((0.46, 1.62, 0.475, 0.205), (0.27, 2.42, 0.395, 0.165), (0.32, 3.68, 0.375, 0.185)):
        for s in (-1, 1):
            stud(k, (x * s, y, z + zz), q, 0.07, P_(0xfff6e2), lod)
            stud(k, (x * s * 0.92, y - 0.01, z + zz + 0.052), q * 0.58, 0.05, GLOSS.but(col=0x1b2230), lod)
            if lod == 0:
                stud(k, (x * s * 0.92 - q * 0.16, y + q * 0.18, z + zz + 0.092), q * 0.17, 0.02, SKIN.but(glow=0.3), 1)
    if lod == 0:
        for x, zz, s, a in ((-1.0, 0.02, 0.55, 0.4), (1.02, 0.02, 0.5, -0.5), (-0.7, 0.05, 0.42, -0.3)):
            sprig(k, x, 0, zz, s, 7, a, 0.2)


# ------------------------------------------------------------------ cave obstacles
def gem(k, base, lean, L_, r, c0, c1, seed, glow=0.16, bevel=True, sides=6):
    """a crystal: an uneven prism with a slanted point; its edges are cut and catch the light. c0 -> c1 along its length"""
    q = np.random.default_rng(seed)
    d = Vector(lean).normalized()
    t = d.cross(Vector((0.3, 0.1, 1))).normalized()
    b = d.cross(t)
    B = Vector(base)
    bm = bmesh.new()
    a0 = q.uniform(0, TAU)
    an = [a0 + (i + q.uniform(-0.24, 0.24)) / sides * TAU for i in range(sides)]
    rr = [r * q.uniform(0.80, 1.10) for _ in range(sides)]
    cap = [L_ * q.uniform(0.60, 0.82) for _ in range(sides)]
    ringv = lambda h, s: [bm.verts.new(B + d * (h if np.isscalar(h) else h[i]) + (t * math.cos(an[i]) + b * math.sin(an[i])) * rr[i] * s) for i in range(sides)]
    lo, hi = ringv(-0.12 * L_, 0.74), ringv(cap, 1.0)
    tip = bm.verts.new(B + d * L_ + (t * q.uniform(-0.3, 0.3) + b * q.uniform(-0.3, 0.3)) * r)
    for i in range(sides):
        j = (i + 1) % sides
        bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
        bm.faces.new((hi[i], hi[j], tip))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if sum((f.normal.dot(f.calc_center_median() - (B + d * L_ * 0.4)) > 0) for f in bm.faces) < len(bm.faces) / 2:
        bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    bm.faces.ensure_lookup_table()
    old = set()
    edge = []
    if bevel and k.lod == 0:
        es = [e for e in bm.edges if len(e.link_faces) == 2]
        edge = bmesh.ops.bevel(bm, geom=es, offset=0.018 + r * 0.035, segments=1, affect='EDGES', clamp_overlap=True)['faces']
    bm.verts.index_update()
    edge = set(edge)
    V = np.array([v.co[:] for v in bm.verts])
    h = np.clip((V - np.array(B)) @ np.array(d) / L_, 0, 1)
    col = lin(c0) + (lin(c1) - lin(c0)) * (h ** 1.2)[:, None]
    M = Mat(GLASS, 0xffffff, glow=glow, group='gloss', angle=6)
    k.add(V, [[v.index for v in f.verts] for f in bm.faces if f not in edge], M, col=col)
    if edge:
        k.add(V, [[v.index for v in f.verts] for f in bm.faces if f in edge], M.but(glow=glow * 1.6), col=col * 0.62 + 0.38)
    bm.free()


CYAN, VIOLET, PINK, AMBER = (0x1f48d0, 0x45d8ff), (0x4c22c0, 0xb878ff), (0xb01c8c, 0xff7ad0), (0xd8441c, 0xffc050)


def bed(k, lo, hi, fs, tris, seed=1, amp=0.05, freq=2.2, col=SLATE, more=(), line=0, h=0.04, far=0.35):
    f = both(0.03, rough(un(0.12, *fs), amp, freq, seed), lambda p: -p[:, 1])
    k.sculpt(f, lo, hi, tris, [(col, tones(0xffffff, (0x6f68a8, lambda P, N: 0.7 * np.clip(0.4 - N[:, 1], 0, 1)))), *more], h=h, hard=True, far=far, line=line)


@model('crystal', fit=(1.9, 2.2, 1.5), reach=0.9)
def _(k, lod):
    bed(k, (-1.2, -0.1, -1.0), (1.2, 0.8, 1.0), [ell((0, 0.05, 0), (0.92, 0.36, 0.72)), ell((-0.5, 0.12, 0.25), (0.38, 0.32, 0.35)), ell((0.5, 0.10, 0.2), (0.36, 0.28, 0.38))], 230)
    for i, (x, z, l, L_, r, c) in enumerate((((0.02), -0.05, (0.04, 1, 0.02), 2.2, 0.36, CYAN), (-0.38, 0.02, (-0.34, 1, 0.12), 1.62, 0.27, VIOLET), (0.40, 0.0, (0.36, 1, 0.08), 1.45, 0.26, CYAN), (0.16, 0.34, (0.18, 1, 0.42), 1.05, 0.21, VIOLET),
                                             (-0.20, 0.38, (-0.22, 1, 0.50), 0.86, 0.19, CYAN), (0.62, 0.22, (0.75, 1, 0.35), 0.80, 0.16, VIOLET), (-0.64, 0.24, (-0.80, 1, 0.38), 0.78, 0.16, CYAN), (-0.12, -0.38, (-0.15, 1, -0.4), 1.3, 0.24, VIOLET), (0.42, 0.52, (0.4, 1, 0.8), 0.45, 0.11, CYAN), (-0.45, 0.55, (-0.3, 1, 0.9), 0.42, 0.10, VIOLET))):
        if lod == 0 or L_ > 0.8:
            gem(k, (x, 0.12, z), l, L_, r, *c, i + 1)


@model('crystalLow', fit=(2.2, 0.6, 0.6), reach=0.5)
def _(k, lod):
    bed(k, (-1.3, -0.1, -0.5), (1.3, 0.4, 0.5), [cone((-0.95, 0.02, 0), (0.95, 0.02, 0), 0.17, 0.17), ell((-0.4, 0.05, 0.05), (0.35, 0.16, 0.25)), ell((0.5, 0.05, 0), (0.4, 0.17, 0.25))], 260, amp=0.035, freq=3)
    r = np.random.default_rng(8)
    for i in range(12 if lod == 0 else 6):
        t = (i + 0.5) / (12 if lod == 0 else 6)
        x = -0.98 + 1.96 * t
        big = i % 3 == 1
        gem(k, (x, 0.07, r.uniform(-0.07, 0.10) if big else 0.12 * (-1) ** i), (x * 0.22 + r.uniform(-0.25, 0.25), 1, r.uniform(0.0, 0.35) if i % 2 else -0.15), 0.52 if big else r.uniform(0.28, 0.42), 0.115 if big else 0.08, *(PINK if i % 2 else AMBER), i + 20, bevel=True, sides=6 if big else 5)


@model('stalac', fit=(2.2, 3.0, None), y0=1.0, reach=1.2)
def _(k, lod):
    cs = [(0.0, 0.10, 1.00, 0.36), (-0.62, 0.02, 1.30, 0.30), (0.64, -0.02, 1.18, 0.31), (-0.33, 0.30, 1.95, 0.20), (0.34, 0.30, 1.78, 0.21), (-0.98, 0.10, 2.25, 0.18), (1.00, 0.10, 2.10, 0.18), (0.1, -0.34, 1.9, 0.24)]
    # each one: a flared root, then a taper with drip rings, ending in a crystal
    fs = [snake([(x, 4.0, z, r * 1.5), (x, 3.55, z, r * 1.05), (x, 3.5 - (3.5 - y) * 0.35, z, r * 0.72), (x, y + 0.42, z, r * 0.36)], 8) for x, z, y, r in cs]
    f = un(0.16, *fs, ell((0, 4.05, 0), (1.15, 0.52, 0.60)))
    f = rough(f, 0.045, 1.7, 2)
    g = lambda p: np.maximum(f(p) + 0.022 * np.sin(p[:, 1] * 11 + 1.5 * noise3(p, 1.0, 7)) * smooth(3.7, 3.1, p[:, 1]), p[:, 1] - 4.0)
    k.sculpt(g, (-1.6, 0.8, -1.1), (1.6, 4.2, 1.1), 760, [(SLATE.but(col=0xffffff), shade(0xd6cdf6, 0x8379b8, lambda P, N: (P[:, 1] - 1.6) / 2.4))], h=0.035, far=0.3)
    for i, (x, z, y, r) in enumerate(cs[:7]):
        gem(k, (x, y + 0.56, z), (0.04 * (-1) ** i, -1, 0.05), 0.56, max(0.075, r * 0.40), *CYAN, 60 + i, glow=0.26, sides=5)
    for i, (x, y, z, l, L_, r) in enumerate(((-0.45, 3.45, 0.40, (-0.35, -0.8, 0.9), 0.55, 0.12), (-0.26, 3.55, 0.44, (0.15, -0.6, 1), 0.42, 0.09), (0.62, 3.5, 0.34, (0.4, -0.7, 0.9), 0.50, 0.11))):
        if lod == 0:
            gem(k, (x, y, z), l, L_, r, *PINK, 40 + i)


RUNE = SKIN.but(col=0x62f0ff, glow=0.7)


@model('beam', at='centre', fit=(2.3, 1.4, 0.8), reach=0.8)
def _(k, lod):
    slab = rbox((0, 0.06, 0), (1.12, 0.40, 0.36), 0.09)
    f = un(0.03, slab, mirror(rbox((0.98, 0.06, 0), (0.17, 0.47, 0.40), 0.07)), rbox((0, 0.06, 0), (0.40, 0.46, 0.39), 0.09))
    f = un(0.10, f, ell((0.0, -0.42, 0), (0.62, 0.24, 0.24)), mirror(ell((0.62, -0.36, 0), (0.30, 0.18, 0.20))))
    f = rough(f, 0.016, 3.0, 6)
    k.sculpt(f, (-1.4, -0.9, -0.6), (1.4, 0.8, 0.6), 640, [(Mat(TRIM, 0xb9add8, uvs=0.8), tones(0xffffff, (0x7a70b8, lambda P, N: 0.8 * smooth(-0.2, -0.6, P[:, 1]))))], h=0.022, hard=True, far=0.4)
    for s in (-1, 1) if lod == 0 else (1,):
        with k.at(ry=0 if s > 0 else PI):
            glyph(k, 0, 0.06, 0.42, 0.30, 'dia', RUNE)
            for x in (-0.64, 0.64):
                glyph(k, x, 0.06, 0.385, 0.17, 'ring', RUNE)
                for y in (-0.26, 0.38):
                    k.box(0.26, 0.04, 0.02, x, y - 0.02, 0.375, RUNE, r=0, skip='k')
    for i, (x, y_, l, L_, r) in enumerate(((0.02, -0.46, (0.05, -1, 0.1), 0.36, 0.12), (-0.30, -0.42, (-0.4, -1, 0.15), 0.27, 0.085), (0.30, -0.42, (0.4, -1, -0.1), 0.28, 0.09), (0.66, -0.36, (0.3, -1, 0.2), 0.22, 0.07), (-0.66, -0.36, (-0.3, -1, 0), 0.24, 0.07), (-0.75, 0.42, (-0.3, 1, 0.1), 0.30, 0.08), (-0.62, 0.42, (0.25, 1, 0.2), 0.20, 0.06))):
        gem(k, (x, y_, 0.03), l, L_, r, *(CYAN if i % 2 else VIOLET), 60 + i, bevel=i < 3)


@model('barrierBot', fit=(2.1, 0.6, None), reach=0.5)
def _(k, lod):
    pod = un(0.05, ell((0, 0.30, 0), (0.36, 0.27, 0.27)), rbox((0, 0.30, -0.02), (0.30, 0.20, 0.22), 0.14))
    bar = both(0.02, rbox((0, 0.30, 0), (0.90, 0.115, 0.085), 0.05), lambda p: 0.25 - np.abs(p[:, 0]))
    pods = mirror(un(0.02, disc((0.93, 0.30, 0), 0.155, 0.40, 0.06, 1), disc((0.93, 0.30, 0), 0.185, 0.13, 0.05, 1)))
    vis = lambda p: np.maximum(np.linalg.norm(np.maximum(np.abs(p[:, :2] - A3(0, 0.32)) - A3(0.12, 0.02), 0), axis=1) - 0.11, 0.05 - p[:, 2])
    rim = lambda p: np.abs(vis(p)) - 0.012
    podc = cut(0.01, pod, lambda p: np.maximum(rim(p), -pod(p) - 0.02))
    f = un(0.015, podc, bar, pods)
    stripe = lambda p: np.maximum(np.maximum(np.abs(((np.abs(p[:, 0]) + (p[:, 1] - 0.3) * 0.9 - 0.30) / 0.26) % 1 - 0.5) * 0.26 - 0.065, np.abs(np.abs(p[:, 0]) - 0.55) - 0.22), pod(p) * -1 + 0.01)
    eye = lambda p: np.maximum(np.maximum(np.hypot(np.abs(p[:, 0]) - 0.085, p[:, 1] - 0.325) - 0.042, 0.05 - p[:, 2]), -1)
    k.sculpt(f, (-1.3, -0.1, -0.5), (1.3, 0.7, 0.5), 700, [(ENAMEL, None), (lambda p: np.maximum(np.abs(p[:, 0]) - 0.74, 0.27 - np.abs(p[:, 0])), GLOSS.but(col=0xffc21f), None), (stripe, INK, None, 0.2),
        (grow(rim, 0.01), INK, None, 0.12), (grow(vis, -0.02), DARKG, None), (lambda p: np.maximum(p[:, 1] - 0.13, np.abs(p[:, 0]) - 0.4), ORANGE, None), (lambda p: np.maximum(np.abs(p[:, 1] - 0.30) - 0.068, 0.72 - np.abs(p[:, 0])), ORANGE, None),
        (lambda p: np.maximum(0.45 - p[:, 1], 0.7 - np.abs(p[:, 0])), INK, None), (lambda p: np.maximum(p[:, 1] - 0.13, 0.7 - np.abs(p[:, 0])), SKIN.but(col=0x6af0ff, glow=0.8), None)], h=0.018, sym=True, far=0.35, e=0.006)
    for s in (-1, 1):
        stud(k, (0.085 * s, 0.325, 0.245), 0.045, 0.02, SKIN.but(col=0x7af4ff, glow=0.8), lod, 10)
    k.sculpt(lambda p: np.maximum(np.abs(np.hypot(p[:, 0], (p[:, 2]) * 1.0) - 0.0) - 0.035, np.abs(p[:, 1] - 0.585) - 0.03), (-0.1, 0.5, -0.1), (0.1, 0.65, 0.1), 40, [(SKIN.but(col=0xff5a4a, glow=0.7), None)], h=0.01)


# ------------------------------------------------------------------ shared
@model('spring', fit=(1.6, 0.35, 1.6), reach=0.6)
def _(k, lod):
    rd = lambda p: np.hypot(p[:, 0], p[:, 2])
    cap = lambda p: smin(ell((0, 0.17, 0), (0.80, 0.17, 0.80))(p), np.hypot(rd(p) - 0.66, (p[:, 1] - 0.18) * 1.1) - 0.125, 0.1)
    under = lambda p: np.maximum(np.maximum(p[:, 1] - 0.115 - 0.012 * np.cos(np.arctan2(p[:, 2], p[:, 0]) * 16), rd(p) - 0.70), -1)
    f = un(0.03, cut(0.03, cap, under), disc((0, 0.06, 0), 0.40, 0.16, 0.05, 1))
    sp = any_of(*[lambda p, a=a, q=q, s=s: np.hypot(p[:, 0] - math.cos(a) * q, p[:, 2] - math.sin(a) * q) - s for a, q, s in ((0.3, 0.52, 0.10), (1.25, 0.56, 0.075), (2.1, 0.50, 0.11), (3.1, 0.55, 0.08), (3.95, 0.50, 0.105), (4.85, 0.56, 0.08), (5.6, 0.52, 0.095))])
    spots = lambda p: np.maximum(np.minimum(sp(p), rd(p) - 0.20), 0.2 - p[:, 1])
    g = lambda p: f(p) - 0.014 * smooth(0.02, -0.03, spots(p))
    k.sculpt(g, (-1, -0.1, -1), (1, 0.5, 1), 440, [(GLOSS, shade(0xd6203c, 0xff5a4a, lambda P, N: P[:, 1] / 0.3)), (spots, GLOSS.but(col=0xfff3dc), None), (lambda p: np.maximum(p[:, 1] - 0.118, -1), Mat(PLASTER, 0xffe7c2, uvs=0.3, angle=70), None)], h=0.022, line=0.15, far=0.55)
    k.sculpt(disc((0, 0.352, 0), 0.10, 0.02, 0.008, 1), (-0.2, 0.3, -0.2), (0.2, 0.4, 0.2), 40, [(SKIN.but(col=0xffd14a, glow=0.4), None)], h=0.01)


SAND_ = (0xe6d6b4, 0xdac79f, 0xefe2c6, 0xd2bf9a, 0xe2cfa8)


def masonry(k, items, tris, seed=1, inside=None, tone=SAND_, h=0.045, amp=0.018, up=0.72, thick=0.05, far=0.35, layer=TRIM):
    """dressed stones, each its own worn block and shade: (x, y, w, h, d, turn about z[, mossy[, z[, turn about y]]])"""
    for i, it in enumerate(items):
        x, y, w, hh, d, a, m, z, ry = (tuple(it) + (0, 0, 0)[len(it) - 6:])
        r = np.random.default_rng(seed * 100 + i)
        f = turn(rbox((x, y, z), (w / 2, hh / 2, d / 2), min(0.07, 0.2 * min(w, hh, d))), (x, y, z), rz=a, ry=ry)
        chip = A3(x + (w / 2 + 0.05) * r.choice([-1, 1]), y + (hh / 2 + 0.05) * r.choice([-1, 1]), z + (d / 2 + 0.05))
        f = rough(cut(0.03, f, ell(chip, r.uniform(0.12, 0.2) * min(1, 1.6 * hh))), amp, 2.0, seed + i)
        if inside:
            f = both(0.04, f, inside)
        f = both(0.02, f, lambda p: -p[:, 1])
        q = np.hypot(w, hh) / 2 + 0.16
        dz = np.hypot(d, w * abs(math.sin(ry))) / 2 + 0.16
        lo, hi = (x - q, y - q, z - dz), (x + q, y + q, z + dz)
        mat = Mat(layer, tone[int(r.integers(0, len(tone)))], uvs=0.8 if layer == TRIM else 1.5)
        col = tones(0xffffff, (0x9a8b70, lambda P, N, y=y, hh=hh: 0.45 * smooth(y, y - hh * 0.55, P[:, 1])), (0x8d8a62, lambda P, N: 0.4 * smooth(0.5, 0.0, P[:, 1])))
        if m:
            mossy(k, f, lo, hi, tris, mat, col, h=h, thick=thick, up=up, wild=0.5, seed=seed + i, far=far)
        else:
            k.sculpt(f, lo, hi, tris, [(mat, col)], h=h, hard=True, far=far)


def glyph(k, x, y, z, r, kind, mat, rz=0.0):
    """a carved, glowing sign lying on a flat face"""
    pol = lambda n, q, a0=0.0: [(q * math.cos(a0 + i / n * TAU), q * math.sin(a0 + i / n * TAU)) for i in range(n)]
    with k.at(x, y, z, rz=rz):
        if kind == 'star':
            k.shape([[(r * (1 if i % 2 == 0 else 0.48) * math.sin(i / 10 * TAU), r * (1 if i % 2 == 0 else 0.48) * math.cos(i / 10 * TAU)) for i in range(10)][::-1]], 0.02 * r / 0.1, mat)
        else:
            n = 4 if kind == 'dia' else 12
            k.shape([pol(n, r), pol(n, r * 0.70)], 0.07, mat)
            k.shape([pol(n, r * 0.34)], 0.07, mat)


def arch(rx, ry, y0, t, n, d, key=0.12):
    """voussoirs along a half ellipse (inner radii rx, ry springing from y0), t thick"""
    out = []
    for i in range(n):
        a = PI * (i + 0.5) / n
        da = PI / n
        mx, my = rx + t / 2, ry + t / 2
        x, y = math.cos(a) * mx, math.sin(a) * my
        tx, ty = -math.sin(a) * mx, math.cos(a) * my
        w = math.hypot(tx, ty) * da
        kk = i == n // 2
        out.append((x, y0 + y + (key / 2 if kk else 0), w * 0.97, t + (key if kk else 0.05 * (i % 2)), d + (0.12 if kk else 0.04 * (i % 2)), math.atan2(ty, tx) + PI, math.sin(a) > 0.62))
    return out


@model('portal', fit=(None, None, None), freex=True, reach=1.0)
def _(k, lod):
    it = arch(1.05, 1.05, 1.95, 0.52, 9, 0.70)
    for s in (-1, 1):
        for y, h, w, d in ((0.17, 0.34, 0.74, 0.80), (0.68, 0.66, 0.56, 0.68), (1.22, 0.42, 0.60, 0.72), (1.69, 0.50, 0.55, 0.68)):
            it.append((s * (1.05 + w / 2), y, w, h, d, 0.0, y < 0.3 or w == 0.60))
    inside = lambda p: np.where(p[:, 1] > 1.95, 1.05 - np.hypot(p[:, 0], p[:, 1] - 1.95), 1.05 - np.abs(p[:, 0]))
    masonry(k, it, 76, 5, inside)
    dark = Mat(TRIM, 0x6d5f4c)
    k.shape([[(1.10, 0), (1.52, 0), (1.52, 1.95)] + [(1.52 * math.cos(i / 12 * PI), 1.95 + 1.52 * math.sin(i / 12 * PI)) for i in range(1, 12)] + [(-1.52, 1.95), (-1.52, 0), (-1.10, 0), (-1.10, 1.95)] + [(1.10 * math.cos(i / 12 * PI), 1.95 + 1.10 * math.sin(i / 12 * PI)) for i in range(11, 0, -1)] + [(1.10, 1.95)]], 0.5, dark, z=0.25, skip_back=False)
    if lod == 0:
        for i in (1, 2, 6, 7):
            a = PI * (i + 0.5) / 9
            glyph(k, math.cos(a) * 1.33, 1.95 + math.sin(a) * 1.33, 0.435, 0.115, 'ring', RUNE)
        for s in (-1, 1):
            for y in (0.70, 1.69):
                glyph(k, s * 1.33, y, 0.40, 0.16, 'dia', RUNE)
    gem(k, (0, 3.30, 0.34), (0, 0.15, 1), 0.24, 0.17, *CYAN, 5, 0.3)
    if lod == 0:
        for x, y, z, s, a in ((-1.55, 0, 0.42, 0.6, 0.3), (1.6, 0, 0.42, 0.55, -0.4), (1.35, 0, 0.5, 0.42, 0.5)):
            sprig(k, x, y, z, s, 7, a, 0.2)
        k.cards([(-1.62 + 0.1 * math.sin(i * 2.1), 0.45 + 0.26 * i, 0.40 + 0.03 * (i % 2), 0.56) for i in range(11)] + [(-1.52 + 0.20 * i, 3.0 + 0.15 * i, 0.42, 0.52) for i in range(6)], LEAF, (-1.2, 1.6, -3), 13, wob=0.25)


@model('gate', fit=(None, None, None), freex=True, reach=1.4)
def _(k, lod):
    it = arch(3.7, 2.0, 2.5, 0.78, 15, 0.90, 0.30)[2:-2]
    for s in (-1, 1):
        for y, h, w, d in ((0.22, 0.44, 1.42, 1.30), (0.86, 0.84, 1.08, 1.02), (1.52, 0.48, 1.16, 1.08), (2.12, 0.72, 1.06, 1.0)):
            it.append((s * (3.7 + w / 2), y, w, h, d, 0.0, y < 0.3 or w == 1.16))
        it += [(s * 4.18, 2.94, 1.30, 0.88, 0.96, 0.0), (s * 4.36, 3.72, 0.86, 0.66, 0.88, 0.0), (s * 4.34, 4.18, 1.22, 0.30, 1.18, 0.0, 1)]
    inside = lambda p: np.where(p[:, 1] > 2.5, (1 - np.hypot(p[:, 0] / 3.7, (p[:, 1] - 2.5) / 2.0)) * 2.0, 3.7 - np.abs(p[:, 0]))
    masonry(k, it, 84, 7, inside, h=0.07, amp=0.026, thick=0.08)
    P = lambda a, rx, ry: (rx * math.cos(a), 2.5 + ry * math.sin(a))
    k.shape([[(3.78, 0), (4.5, 0), (4.5, 2.5)] + [P(i / 16 * PI, 4.3, 2.58) for i in range(1, 16)] + [(-4.5, 2.5), (-4.5, 0), (-3.78, 0), (-3.78, 2.5)] + [P(i / 16 * PI, 3.78, 2.07) for i in range(15, 0, -1)] + [(3.78, 2.5)]], 0.66, Mat(TRIM, 0x6d5f4c), z=0.33, skip_back=False)
    if lod == 0:
        for s in (-1, 1):
            for y, q, z in ((0.88, 0.30, 0.565), (2.12, 0.26, 0.55)):
                glyph(k, s * 4.24, y, z, q, 'dia', RUNE)
            for i in (3, 5):
                a = PI * (i + 0.5) / 15
                glyph(k, s * math.cos(a) * 4.09, 2.5 + math.sin(a) * 2.39, 0.525, 0.17, 'ring', RUNE)
    gem(k, (0, 5.02, 0.42), (0, 0.15, 1), 0.36, 0.27, *CYAN, 5, 0.3)
    for s in (-1, 1):
        for i, (x, l, L_, r) in enumerate(((0, (0.05, 1, 0), 1.15, 0.22), (0.2, (0.45, 1, 0.2), 0.7, 0.14), (-0.2, (-0.5, 1, 0.1), 0.62, 0.13))):
            gem(k, (s * (4.32 + x), 4.28, 0), (l[0] * s, 1, l[2]), L_, r, *(CYAN if i else VIOLET), 30 + i, 0.22)
    if lod == 0:
        for x, y, z, sz, a in ((-4.9, 0, 0.7, 0.9, 0.3), (4.95, 0, 0.7, 0.85, -0.4), (4.4, 0, 0.78, 0.6, 0.5), (-4.3, 0, 0.78, 0.55, -0.2)):
            sprig(k, x, y, z, sz, 7, a, 0.2)
        k.cards([(x, 2.5 + 2.75 * math.sqrt(max(0, 1 - (x / 4.5) ** 2)) - 0.30 * (i % 2), 0.55, 0.85) for i, x in enumerate(np.linspace(-3.4, -0.9, 11))] + [(4.72 + 0.12 * math.sin(i * 2.1), 0.7 + 0.30 * i, 0.60, 0.72) for i in range(11)], LEAF, (0, 2.0, -6), 13, wob=0.22)


@model('button', fit=(1.8, 0.2, 1.8), reach=0.4, tree=dict(base=((0, 0, -0.9), ''), cap=((0, 0.08, -0.9), '')), org=(0, 0, 0.9))
def _(k, lod):
    rd = lambda p: np.hypot(p[:, 0], p[:, 2])
    b = cut(0.015, disc((0, 0.055, 0), 0.90, 0.11, 0.045, 1), disc((0, 0.12, 0), 0.72, 0.08, 0.01, 1))
    notch = lambda p: np.maximum(np.abs(((np.arctan2(p[:, 2], p[:, 0]) / TAU * 12) % 1) - 0.5) / 12 * TAU * rd(p) - 0.022, 0.72 - rd(p))
    b = cut(0.01, b, lambda p: np.maximum(notch(p), 0.06 - p[:, 1]))
    k.on('base').sculpt(b, (-1, -0.05, -1), (1, 0.2, 1), 620, [(Mat(TRIM, 0xe9e2d2, angle=40), None), (lambda p: rd(p) - 0.735, INK, None)], h=0.018, hard=True, far=0.35)
    c = lambda p: smin(-smin(-disc((0, 0.13, 0), 0.67, 0.12, 0.045, 1)(p), -(ell((0, -0.25, 0), (1.35, 0.45, 1.35))(p)), 0.03), 9, 0.01)
    k.on('cap').sculpt(c, (-0.8, 0, -0.8), (0.8, 0.3, 0.8), 260, [(GLOSS.but(glow=0.10), shade(0xe0301e, 0xff5a34, lambda P, N: P[:, 1] / 0.2))], h=0.018, far=0.4)
    GOLD = GLOSS.but(col=0xffdf9a, glow=0.3)
    k.lathe([(0.49, 0.186), (0.505, 0.199), (0.56, 0.197), (0.575, 0.180)], 0, 0, 0, GOLD, seg=24, cap=False)
    with k.at(0, 0.2035, 0, rx=-PI / 2):
        glyph(k, 0, 0, 0, 0.36, 'star', GOLD)


@model('jetpack', fit=(0.52, 0.5, None), reach=0.25)
def _(k, lod):
    RED = GLOSS.but(col=0xf0423a)
    tank = mirror(un(0.02, snake([(0.135, 0.13, 0, 0.088), (0.135, 0.36, 0, 0.088), (0.135, 0.405, 0, 0.068), (0.135, 0.455, 0, 0.022)], 9)))
    noz = mirror(cut(0.006, un(0.01, cone((0.135, 0.075, 0), (0.135, 0.015, 0), 0.040, 0.075), ring((0.135, 0.085, 0), 0.062, 0.018, 1)), cone((0.135, 0.03, 0), (0.135, -0.03, 0), 0.035, 0.062), lambda p: p[:, 1] - 0.004))
    fin = mirror(turn(rbox((0.235, 0.14, 0.0), (0.035, 0.075, 0.013), 0.012), (0.22, 0.14, 0), rz=0.35))
    pack_ = un(0.02, rbox((0, 0.25, -0.02), (0.085, 0.13, 0.065), 0.04), ell((0, 0.27, 0.045), (0.062, 0.062, 0.03)))
    f = un(0.008, tank, noz, fin, pack_)
    k.sculpt(f, (-0.35, -0.05, -0.15), (0.35, 0.55, 0.15), 700, [(RED, None), (lambda p: np.maximum(0.365 - p[:, 1], 0.03 - np.abs(p[:, 0])), GLOSS.but(col=0xffc531), None), (grow(pack_, 0.004), INK, None), (grow(fin, 0.003), GLOSS.but(col=0xffc531), None), (lambda p: np.maximum(p[:, 1] - 0.092, grow(noz, 0.03)(p)), Mat(METAL, 0x8d99a6), None), (mirror(cone((0.135, 0.04, 0), (0.135, -0.03, 0), 0.034, 0.06)), SKIN.but(col=0xffa63a, glow=0.8), None)], h=0.0085, sym=True, line=0.09, far=0.35, e=0.004)
    for s in (-1, 1):
        for y in (0.165, 0.325):
            k.lathe([(0.086, y - 0.016), (0.093, y - 0.011), (0.093, y + 0.011), (0.086, y + 0.016)], 0.135 * s, 0, 0, ENAMEL, seg=14, cap=False)
    stud(k, (0, 0.27, 0.070), 0.044, 0.014, SKIN.but(col=0x5ff2ff, glow=0.7), lod, 12)


@model('potion', fit=(None, 0.5, None), reach=0.25)
def _(k, lod):
    rd = lambda p: np.hypot(p[:, 0], p[:, 2])
    fl = un(0.05, both(0.02, ell((0, 0.165, 0), 0.172), lambda p: -p[:, 1]), cone((0, 0.28, 0), (0, 0.40, 0), 0.055, 0.052))
    f = un(0.01, fl, ring((0, 0.405, 0), 0.052, 0.020, 1))
    lab = lambda p: np.maximum(np.hypot(p[:, 0], (p[:, 1] - 0.165)) - 0.085, -p[:, 2])
    k.sculpt(f, (-0.22, -0.03, -0.22), (0.22, 0.47, 0.22), 620, [(GLOSS.but(col=0xd6f4ff, glow=0.10), None), (lambda p: p[:, 1] - 0.255 - 0.006 * np.sin(p[:, 0] * 40), GLOSS.but(glow=0.30), shade(0xc01fae, 0xff6ad0, lambda P, N: P[:, 1] / 0.25)), (lab, Mat(PLASTER, 0xfff2d2, uvs=0.2, angle=70), None)], h=0.009, line=0.045, far=0.4, e=0.004)
    glyph(k, 0, 0.165, 0.178, 0.055, 'star', GLOSS.but(col=0xff9d1c, glow=0.15))
    k.sculpt(rough(cone((0, 0.40, 0), (0, 0.475, 0), 0.036, 0.042), 0.003, 30), (-0.1, 0.35, -0.1), (0.1, 0.55, 0.1), 90, [(Mat(CLAY, 0xc99257, uvs=0.3, angle=60), None)], h=0.008)
    k.tube([(0.066 * math.cos(i / 10 * TAU), 0.372 + 0.004 * math.sin(i * 2.5), 0.066 * math.sin(i / 10 * TAU)) for i in range(11)], 0.010, Mat(CLAY, 0xf0d6a0, angle=80), seg=4)


# ------------------------------------------------------------------ scenery
@model('palmBig', freex=True, reach=2.5)
def _(k, lod):
    nature.palm(k, lod, 9.4, 1.2, 24, 3.9, 7)
    if lod == 0:
        for x, z, s, a in ((0.42, 0.3, 0.8, 0.3), (-0.45, 0.25, 0.7, -0.5), (0.05, -0.5, 0.75, 0.9)):
            sprig(k, x, 0, z, s, 7, a, 0.25)


@model('fern', leafy=1, reach=0.8)
def _(k, lod):
    n = 15 if lod == 0 else 8
    for i in range(n):
        q = i / n
        frond(k, (0.05 * math.cos(i * 2.4), 0.06, 0.05 * math.sin(i * 2.4)), i * 2.39996, 1.55 - 0.35 * q, 1.32 - 0.95 * (1 - q), 1.75 - 0.4 * q, 0.40, 6 if lod == 0 else 3, 1.05 - 0.2 * (1 - q), 0.4)
    if lod == 0:
        for a, h in ((0.5, 0.95), (2.6, 0.75), (4.4, 0.85)):          # young shoots, still rolled up
            c, s = math.cos(a), math.sin(a)
            P = [(0.05, 0, 0.034), (0.12, h * 0.6, 0.03), (0.16, h, 0.026), (0.24, h + 0.09, 0.024), (0.32, h + 0.02, 0.022), (0.28, h - 0.06, 0.02), (0.22, h - 0.01, 0.016)]
            horn(k, [(c * q, y, s * q, r) for q, y, r in P], SKIN.but(col=0x9cc256), 5, 11)


def canopy(k, lod, c, rad, n, size, sc=(1, 0.62, 1), core=0x477a35):
    k.blob(rad * 0.80, c[0], c[1], c[2], Mat(HEDGE, core, sway=0.15, uvs=1.6), sc=sc, sub=3 if lod == 0 else 2, rough=0.28, freq=1.5, seed=c[0] * 3 + 1)
    n, size = (n, size) if lod == 0 else (int(n * 0.4), size * 1.5)
    it = []
    for i in range(n):
        y = 1 - 1.55 * (i + 0.5) / n
        a, q = i * 2.39996, math.sqrt(max(0, 1 - y * y))
        rr = rad * k.r(0.80, 1.0)
        it.append((c[0] + math.cos(a) * q * rr * sc[0], c[1] + y * rr * sc[1], c[2] + math.sin(a) * q * rr * sc[2], size * k.r(0.8, 1.15)))
    k.cards(it, LEAF, (c[0], c[1] - rad * 0.4, c[2]), 0, wob=0.35)


@model('tree', freex=True, reach=2.5)
def _(k, lod):
    fs = [snake([(0, -0.2, 0, 0.85), (0.05, 1.4, 0, 0.60), (-0.10, 3.4, 0.05, 0.47), (0.15, 5.6, 0, 0.40), (0.05, 7.0, 0, 0.30)], 10)]
    for i, (a, R_, w) in enumerate(((0.35, 2.0, 0.26), (1.45, 1.75, 0.22), (2.5, 2.05, 0.27), (3.6, 1.7, 0.22), (4.6, 1.95, 0.26), (5.6, 1.6, 0.21))):
        c, s, t = math.cos(a), math.sin(a), 0.35 * (-1) ** i
        fs.append(snake([(0.35 * c, 2.1, 0.35 * s, 0.20), (0.75 * c, 0.95, 0.75 * s, w), (1.30 * c - t * s * 0.5, 0.30, 1.30 * s + t * c * 0.5, w * 0.95), (R_ * c - t * s, 0.02, R_ * s + t * c, w * 0.5)], 6))
    for a, y, e, L_ in ((0.5, 4.6, 0.9, 2.3), (2.7, 4.9, 0.8, 2.4), (4.4, 5.3, 0.9, 2.0)):
        c, s = math.cos(a), math.sin(a)
        fs.append(snake([(0, y, 0, 0.30), (L_ * 0.45 * c, y + L_ * 0.35, L_ * 0.45 * s, 0.22), (L_ * c, y + L_ * e, L_ * s, 0.13)], 5))
    f = rough(un(0.30, *fs), 0.045, 1.6, 3, (1, 0.35, 1))
    f = both(0.03, f, lambda p: -p[:, 1])
    m = bark(0xb98a62, (1.5, 0.45, 1.5))
    mossy(k, f, (-2.6, -0.1, -2.6), (2.6, 8.0, 2.6), 760, m, tones(0xffffff, (0x8a9a5a, lambda P, N: 0.55 * smooth(1.6, 0.0, P[:, 1]))), h=0.09, thick=0.05, up=0.50, wild=0.45, hard=False, far=0.28)
    for c, r, n in (((0.1, 8.0, 0), 2.7, 34), ((2.0, 6.9, 1.1), 1.8, 20), ((-2.1, 7.3, 1.0), 1.9, 20), ((-0.6, 7.2, -2.0), 1.8, 16)):
        canopy(k, lod, c, r, n, 1.9)
    r = np.random.default_rng(3)
    for i in range(9 if lod == 0 else 3):                          # lianas
        a = i * 2.39996
        q = r.uniform(1.0, 2.6)
        x, z, y0, y1 = math.cos(a) * q, math.sin(a) * q, 6.7, r.uniform(2.4, 4.4)
        if lod == 0:
            k.tube([(x + 0.12 * math.sin(t * 6 + i), y0 + (y1 - y0) * t, z) for t in np.linspace(0, 1, 5)], [0.035, 0.03, 0.03, 0.025, 0.01], Mat(CLAY, 0x6f8a42), seg=3)
        k.cards([(x + 0.12 * math.sin(t * 6 + i), y0 + (y1 - y0) * t, z, 0.85 if lod == 0 else 1.1) for t in ((0.30, 0.44, 0.58, 0.72, 0.86, 1.0) if lod == 0 else (0.5, 0.85))], LEAF, (x * 0.3, 3.5, z * 0.3 - 1), 13, wob=0.3)
    if lod == 0:
        for x, z, s, a in ((1.0, 1.35, 0.9, 0.3), (-1.1, 1.3, 0.85, -0.4), (-0.2, 1.6, 0.7, 0.1), (1.9, 0.2, 0.7, 0.8)):
            sprig(k, x, 0, z, s, 7, a, 0.25)


@model('templeRuin', freex=True, reach=1.6)
def _(k, lod):
    r = np.random.default_rng(6)
    it = []
    for lv, (w, d, y) in enumerate(((4.8, 3.4, 0.25), (4.0, 2.7, 0.74))):
        n = 4 - lv
        for i in range(n):
            it.append((-w / 2 + w * (i + 0.5) / n, y, w / n * 0.985, 0.5, d, r.uniform(-0.012, 0.012), 1, r.uniform(-0.06, 0.06)))
    for x, hs in ((-1.45, (0.62, 0.56, 0.60, 0.5)), (1.42, (0.62, 0.55))):         # a standing column, a broken one
        y = 0.98
        for j, h in enumerate(hs):
            q = 0.80 if j == 0 else 0.66 - 0.02 * j
            it.append((x + r.uniform(-0.03, 0.03), y + h / 2, q, h * 0.98, q, r.uniform(-0.03, 0.03), x > 0 and j == 1, 0.55, r.uniform(-0.12, 0.12)))
            y += h
    it.append((-0.95, 3.52, 2.1, 0.46, 0.86, 0.05, 1, 0.55))
    it.append((1.95, 0.42, 0.95, 0.62, 0.72, 0.42, 1, 1.75, 0.5))                 # what fell down
    it.append((-1.5, 3.98, 0.9, 0.42, 0.7, -0.04, 1, 0.5))
    masonry(k, it, 66, 9, None, h=0.07, amp=0.03, thick=0.07, far=0.3)
    # the old face: a round-eyed, smiling guardian
    z0 = -0.25
    face = un(0.05, rbox((0.05, 1.95, z0 - 0.35), (0.82, 0.98, 0.50), 0.16), mirror(ell((0.0, 1.9, z0), 0.001)))
    mv = lambda p: p - A3(0.05, 0, 0)
    ex = lambda p: np.abs(mv(p)[:, 0])
    ring_ = lambda p: np.maximum(np.abs(np.hypot(ex(p) - 0.36, p[:, 1] - 2.28) - 0.21) - 0.055, np.abs(p[:, 2] - z0 - 0.15) - 0.10)
    nose = lambda p: ell((0, 1.92, z0 + 0.17), (0.15, 0.27, 0.16))(mv(p))
    lips = lambda p: np.maximum(np.maximum(np.abs(p[:, 1] - 1.42 - 0.35 * ex(p) ** 2) - 0.09, ex(p) - 0.52), z0 + 0.03 - p[:, 2])
    brow = lambda p: np.maximum(np.maximum(np.abs(p[:, 1] - 2.66 + 0.9 * (ex(p) - 0.34) ** 2) - 0.07, ex(p) - 0.68), np.abs(p[:, 2] - z0 - 0.15) - 0.13)
    f = cut(0.03, un(0.06, face, ring_, nose, brow), lips)
    mossy(k, rough(f, 0.018, 2.4, 4), (-1.0, 0.8, z0 - 1.0), (1.1, 3.1, z0 + 0.5), 620, Mat(TRIM, 0xe2cfa8, uvs=0.8), tones(0xffffff, (0x9a8b70, lambda P, N: 0.5 * smooth(1.6, 0.9, P[:, 1]))), h=0.04, thick=0.06, up=0.62, wild=0.5, more=[(grow(lips, 0.02), Mat(TRIM, 0x6b5a48), None)], far=0.25, hard=False)
    if lod == 0:
        for s in (-1, 1):
            stud(k, (0.05 + 0.36 * s, 2.28, z0 + 0.145), 0.13, 0.07, RUNE.but(glow=0.45), lod, 10)
        for x, z, s, a, y in ((-2.2, 1.75, 1.0, 0.3, 0), (2.35, 1.85, 0.8, -0.4, 0), (0.9, 1.80, 0.7, 0.2, 0), (-0.9, 1.4, 0.6, -0.3, 0.48), (1.42, 0.6, 0.7, 0.2, 2.1)):
            sprig(k, x, y, z, s, 7, a, 0.25)
    k.cards([(-1.95 + 0.12 * math.sin(i * 2.2), 3.75 - 0.42 * i, 1.02, 0.66 if lod == 0 else 0.9) for i in range(7 if lod == 0 else 4)] + [(-1.5 + 0.34 * i, 3.62 - 0.16 * (i % 2), 1.04, 0.58) for i in range(4)], LEAF, (-1.0, 2.2, -5), 13, wob=0.25)


@model('flower', reach=0.9)
def _(k, lod):
    top = Vector((0.12, 1.70, 0.16))
    tilt = Matrix.Translation(top) @ Matrix.Rotation(0.62, 4, 'X') @ Matrix.Translation(-top)
    horn(k, [(0, 0, 0, 0.085), (-0.10, 0.6, 0, 0.066), (0.02, 1.25, 0.05, 0.058), (top.x, top.y - 0.05, top.z, 0.10)], SKIN.but(col=0x5f9a3c), 7, 8)

    def leaf(base, az, el, L_, w, droop, cols, cup_, vein=0.25, both_=True, nv=6, ruffle=0.0):
        d, s = Vector((math.cos(az), 0, math.sin(az))), Vector((-math.sin(az), 0, math.cos(az)))
        pts, e = [Vector(base)], el
        for i in range(nv):
            pts.append(pts[-1] + (d * math.cos(e) + Vector((0, 1, 0)) * math.sin(e)) * (L_ / nv))
            e -= droop / nv
        Q = np.array([p[:] for p in pts])

        def fn(u, v):
            i = min(int(v * nv), nv - 1)
            p = Q[i] + (Q[i + 1] - Q[i]) * (v * nv - i)
            c = u * 2 - 1
            q = w * math.sin(PI * min(1, 0.06 + 0.90 * v ** 0.85)) ** 0.7
            return p + np.array(s[:]) * c * q + A3(0, 1, 0) * (cup_ * c * c * q + ruffle * math.sin(v * 9 + c * 4) * abs(c))
        a, b, m = lin(cols[0]), lin(cols[1]), lin(cols[2])
        cf = lambda u, v: (a + (b - a) * min(1, v * 1.5)) * (1 - vein * (abs(u - 0.5) < 0.01)) + (m - b) * max(0, v - 0.72) * 1.6
        k.grid(lambda u, v: fn(1 - u, v), 4, nv, SKIN.but(angle=75, sway=0.1), col=cf)
        k.grid(fn, 4, nv, SKIN.but(angle=75, sway=0.1), col=lambda u, v: cf(u, v) * 0.72)
    for i in range(5 if lod == 0 else 4):
        leaf((0, 0.06, 0), i * 2.39996 + 0.7, 0.95 - 0.08 * i, 1.25 - 0.08 * i, 0.25, 1.5, (0x3f7f35, 0x5fa845, 0x86c456), 0.55, 0.3, nv=5)
    k.m = tilt.copy()
    for i in range(6):
        leaf(top, i / 6 * TAU + 0.2, 0.62, 0.86, 0.33, 1.25, (0xffd23a, 0xff4f9a, 0xff9ac8), 0.35, 0.15, ruffle=0.03, nv=5)
    if lod == 0:
        for i in range(5):
            leaf(top + Vector((0, 0.03, 0)), i / 5 * TAU + 0.55, 1.05, 0.52, 0.19, 0.9, (0xffe06a, 0xff7fb4, 0xffc4dc), 0.4, 0.12, nv=4)
    k.blob(0.13, top.x, top.y + 0.10, top.z, SKIN.but(col=0xffc52e, glow=0.12), sc=(1, 1.1, 1), sub=2, rough=0.12, freq=4)
    if lod == 0:
        for i in range(6):
            a = i / 6 * TAU
            horn(k, [(top.x + 0.05 * math.cos(a), top.y + 0.12, top.z + 0.05 * math.sin(a), 0.014), (top.x + 0.16 * math.cos(a), top.y + 0.36, top.z + 0.16 * math.sin(a), 0.012), (top.x + 0.20 * math.cos(a), top.y + 0.40, top.z + 0.20 * math.sin(a), 0.03)], SKIN.but(col=0xffe27a, glow=0.15), 4, 3)


@model('crystalBig', freex=True, reach=1.8)
def _(k, lod):
    bed(k, (-2.4, -0.1, -2.0), (2.4, 1.6, 2.0), [ell((0, 0.1, 0), (1.9, 0.75, 1.45)), ell((-1.0, 0.25, 0.5), (0.8, 0.7, 0.7)), ell((1.1, 0.2, 0.4), (0.75, 0.6, 0.75))], 320, amp=0.10, freq=1.1, h=0.09)
    for i, (x, z, l, L_, r, c) in enumerate(((0.0, -0.2, (0.08, 1, 0.0), 5.4, 0.72, VIOLET), (-0.85, 0.0, (-0.36, 1, 0.10), 3.9, 0.54, CYAN), (0.90, -0.05, (0.40, 1, 0.05), 3.4, 0.50, VIOLET), (0.35, 0.75, (0.20, 1, 0.42), 2.3, 0.38, CYAN), (-0.45, 0.85, (-0.25, 1, 0.55), 1.8, 0.32, PINK),
                                             (1.45, 0.45, (0.80, 1, 0.35), 1.7, 0.28, CYAN), (-1.45, 0.5, (-0.85, 1, 0.35), 1.6, 0.28, VIOLET), (0.95, 1.05, (0.5, 1, 0.9), 0.95, 0.18, PINK), (-1.0, 1.15, (-0.4, 1, 0.9), 0.85, 0.17, CYAN))):
        if lod == 0 or L_ > 1.65:
            gem(k, (x, 0.35, z), l, L_, r, *c, i + 1, 0.15)


@model('rockWall', org=(0, 0, 0), reach=2.5, light=0.05)
def _(k, lod):
    """12 m of cave wall along z (0 to -12, tiling), its face toward +x"""
    per_ = lambda z, y, q, f, s: noise3(np.stack([np.cos(z / 12 * TAU) * q, y * f, np.sin(z / 12 * TAU) * q], 1), 1.0, s)

    def X(y, z):
        t = y / 7
        led = (t * 4.2 + 0.7 * per_(z, y, 1.6, 0.0, 3)) % 1.0                            # strata: each layer juts out over a shaded cut
        x = -0.55 - 0.9 * t + 1.1 * np.sin(np.clip(t, 0, 1) * PI * 0.95) * 0.35 + 0.62 * per_(z, y, 2.6, 0.42, 1) + 0.26 * per_(z, y, 6.0, 1.1, 2)
        return x + 0.55 * smooth(0.0, 0.14, led) * smooth(1.0, 0.62, led) + 0.45 * smooth(0.12, 0.0, t)
    n, m = (28, 15) if lod == 0 else (12, 6)
    ys, zs = np.meshgrid(np.linspace(0, 7, m + 1), np.linspace(0, -12, n + 1), indexing='ij')
    y, z = ys.reshape(-1), zs.reshape(-1)
    V = np.stack([X(y, z), y, z], 1)
    e = 0.12
    N = np.stack([np.ones(len(y)), -(X(y + e, z) - X(y - e, z)) / (2 * e), -(X(y, z + e) - X(y, z - e)) / (2 * e)], 1)
    N /= np.linalg.norm(N, axis=1)[:, None]
    T = np.array([t for j in range(m) for i in range(n) for a in (j * (n + 1) + i,) for t in ((a, a + 1, a + n + 2), (a, a + n + 2, a + n + 1))])
    c = shade(0x675f96, 0xb9b0dc, lambda P, N: 0.5 + 0.55 * N[:, 1] + 0.25 * noise3(P * (0, 1, 0) + 5, 0.9, 4))
    k.surf(V, T, SLATE.but(col=0xffffff, uvs=1.2, angle=30), None, c(V, N))
    r = np.random.default_rng(5)
    for i, (z0, y0, c, L_) in enumerate(((-2.2, 2.3, CYAN, 1.0), (-5.6, 4.4, VIOLET, 1.25), (-9.3, 1.7, PINK, 0.95), (-8.2, 5.4, CYAN, 0.9))):
        x0 = float(X(np.array([y0]), np.array([z0]))[0]) - 0.12
        for j in range(3 if lod == 0 else 1):
            gem(k, (x0, y0 + (j - 0.5) * 0.12, z0 + (j - 1) * 0.24), (1, 0.75 - 0.25 * j, (j - 1) * 0.6), L_ * (1 - 0.28 * j), 0.18 - 0.035 * j, *c, 50 + i * 4 + j, 0.2)


@model('mushroomGlow', freex=True, reach=1.2)
def _(k, lod):
    for i, (x, z, H, R_, lx, c0, c1, tr) in enumerate(((0.0, 0.0, 2.7, 0.98, 0.22, 0x2f3fd6, 0x36c8ff, 330), (-0.85, 0.42, 1.65, 0.62, -0.22, 0x8a2fd6, 0xff7ae0, 210), (0.78, 0.55, 1.05, 0.46, 0.18, 0x1f8fc0, 0x5cf0d0, 160))):
        cx, cz = x + lx, z + 0.05
        ph = lambda p: np.arctan2(p[:, 2] - cz, p[:, 0] - cx)
        rd = lambda p: np.hypot(p[:, 0] - cx, p[:, 2] - cz)
        dome = lambda p: ell((cx, H - R_ * 0.62, cz), (R_, R_ * 0.62, R_))(p)
        hol = ell((cx, H - R_ * 0.86, cz), (R_ * 0.90, R_ * 0.42, R_ * 0.90))
        cap = cut(0.05 * R_, both(0.10 * R_, dome, lambda p: H - R_ * (0.74 + 0.05 * np.sin(ph(p) * 5 + i)) - p[:, 1]), hol)
        stem = snake([(x, 0, z, 0.20 * R_ + 0.05), (x - lx * 0.4, H * 0.32, z, 0.13 * R_ + 0.03), (x + lx * 0.5, H * 0.62, z, 0.12 * R_ + 0.02), (cx, H - R_ * 0.5, cz, 0.20 * R_)], 7)
        f = both(0.02, un(0.05, cap, stem), lambda p: -p[:, 1])
        for t, a, q in ((0.22, 0.6, 0.20), (0.72, 1.45, 0.17), (0.80, 2.9, 0.14), (0.75, 4.2, 0.18), (0.85, 5.5, 0.15), (1.12, 2.25, 0.12), (1.10, 0.75, 0.13)):
            nv = Vector((math.sin(t) * math.cos(a) / R_, math.cos(t) / (R_ * 0.62), math.sin(t) * math.sin(a) / R_)).normalized()
            p_ = Vector((cx + R_ * math.sin(t) * math.cos(a), H - R_ * 0.62 + R_ * 0.62 * math.cos(t), cz + R_ * math.sin(t) * math.sin(a))) - nv * 0.012 * R_
            if lod == 0:
                with k.at(*p_, ry=math.atan2(nv.x, nv.z)), k.at(rx=-math.asin(nv.y)):
                    stud(k, (0, 0, 0), R_ * q, R_ * 0.055, GLOSS.but(col=0xc8fbff, glow=0.42), 0, 8 if i else 10)
        inner = lambda p: np.maximum(np.maximum(grow(hol, 0.02)(p), -stem(p) + 0.02), p[:, 1] - H + R_ * 0.42)
        q = R_ + 0.12
        k.sculpt(f, (min(x, cx) - q, -0.05, min(z, cz) - q), (max(x, cx) + q, H + 0.1, max(z, cz) + q), tr, [
            (GLOSS.but(glow=0.07), lambda P, N, H=H, R_=R_, c0=c0, c1=c1: np.where((P[:, 1] > H - R_ * 0.86)[:, None], shade(c0, c1, lambda P, N: (H - P[:, 1]) / (R_ * 0.8))(P, N), shade(0xb8a8e8, 0xf0e8ff, lambda P, N: P[:, 1] / H)(P, N))),
            (inner, SKIN.but(glow=0.40), shade(c1, 0xffffff, lambda P, N, R_=R_: 0.25 * np.ones(len(P))))], h=0.045 * R_ + 0.008, line=0.36 * R_, far=0.35)
    if lod == 0:
        for x, z, s in ((-0.35, 0.75, 0.42), (0.25, 0.85, 0.32), (1.15, 0.15, 0.36), (-1.25, 0.0, 0.34)):
            toadstool(k, x, 0, z, s, 0x58e0ff, (0.1, -x * 0.2), glow=0.30)


@model('stalagmite', freex=True, reach=1.2)
def _(k, lod):
    cs = [(0.0, 0.0, 3.3, 0.52), (-0.72, 0.25, 1.9, 0.36), (0.70, 0.18, 2.3, 0.38), (0.22, 0.72, 1.15, 0.27), (-0.35, -0.55, 1.6, 0.34), (-1.15, 0.55, 0.85, 0.22), (1.18, 0.62, 0.9, 0.23)]
    fs = [snake([(x, -0.05, z, r * 1.7), (x, y * 0.22, z, r * 1.05), (x + 0.03, y * 0.55, z, r * 0.66), (x + 0.02, y * 0.85, z, r * 0.32), (x, y, z, 0.07)], 8) for x, z, y, r in cs]
    g = rough(un(0.20, *fs), 0.03, 1.3, 2)
    f = both(0.03, lambda p: g(p) + 0.028 * np.sin(p[:, 1] * 8 + 1.2 * noise3(p, 0.8, 7)) * smooth(0.1, 0.6, p[:, 1]), lambda p: -p[:, 1])
    k.sculpt(f, (-2.0, -0.1, -1.6), (2.0, 3.6, 1.8), 880, [(SLATE, shade(0xa79ee0, 0xffffff, lambda P, N: P[:, 1] / 2.6))], h=0.055, hard=False, far=0.3)
    for i, (x, y, z, l, L_, r, c) in enumerate(((0.45, 0.35, 0.55, (0.5, 0.9, 0.9), 0.7, 0.13, CYAN), (0.62, 0.3, 0.62, (0.9, 0.6, 0.9), 0.45, 0.09, VIOLET), (-0.60, 0.3, 0.62, (-0.5, 0.8, 0.9), 0.55, 0.11, PINK), (-0.42, 0.28, 0.7, (0.1, 0.7, 1), 0.36, 0.08, CYAN))):
        if lod == 0:
            gem(k, (x, y, z), l, L_, r, *c, 70 + i)


if __name__ == '__main__':
    av = sys.argv[sys.argv.index('--') + 1:]
    main(av[0], av[1].split(',') if len(av) > 1 else None)
