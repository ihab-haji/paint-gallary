"""Kitty Chase: what stands, rolls and floats in the street.   blender -b --python street.py -- <out.glb> [asset name prefixes]
Vehicles, barriers, crates and pick-ups. Fronts face +Z, the origin is the ground centre of the thing's collider; what is picked up is centred on the origin.
Colour 1 = the paint of a vehicle (or the gem), colour 2 = its second colour. Red and white stripes = in the way; sunflower yellow with white chevrons = run here."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from town import OAK, DARKW, IRON, BRASS, LEAF, CLOTH, WHITEW, art, loaf, reg as _reg, H as _TOWN  # noqa: F401

RED, WHITE, YEL = 0xf0382c, 0xfff8ec, 0xffbe1f
FLAT = 1e6                      # as uvs: no texture at all (every corner reads one white, level spot of the art layer), for paint as smooth as a car's
PAINT1 = Mat(ART, 0xffffff, 1, group='gloss', uvs=FLAT)
PAINT2 = Mat(ART, 0xffffff, 2, group='gloss', uvs=FLAT)
CHROME = Mat(GLASS, 0xb2bcc3, group='gloss', uvs=2)
RUBBER = Mat(METAL, 0x23272c, uvs=2)
DARK = Mat(METAL, 0x15191d)
GLS = Mat(GLASS, 0xffffff, group='gloss')
CREAMP = Mat(ART, 0xfff4e0, group='gloss', uvs=FLAT)
SEAM = Mat(METAL, 0x2b2f33)


def gloss(col, tint=0, **o):
    return Mat(ART, col, tint, group='gloss', uvs=FLAT, **o)


_add = Kit.add


def add(k, V, F, mat, uv=None, **kw):
    if mat.uvs == FLAT:
        uv = np.tile([0.2564, 0.60], (len(V), 1))
    _add(k, V, F, mat, uv=uv, **kw)


Kit.add = add


def dens(ol, step, closed=True):
    """an outline with its long straight edges cut up, so it can follow a curved body"""
    out = []
    n = len(ol)
    for i in range(n if closed else n - 1):
        a, b = np.asarray(ol[i], float), np.asarray(ol[(i + 1) % n], float)
        m = max(1, math.ceil(np.linalg.norm(b - a) / step))
        out += [a + (b - a) * j / m for j in range(m)]
    return np.array(out if closed else out + [np.asarray(ol[-1], float)])


def matt(col, layer=METAL, **o):
    return Mat(layer, col, **o)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def solid(k, V, F, mat, nor=None, **kw):
    """k.add with given normals for something solid (it still shades its surroundings)"""
    n = len(k.parts)
    k.add(V, F, mat, nor=nor, **kw)
    if len(k.parts) > n:
        k.parts[-1]['card'] = False


# ---------------------------------------------------------------- bodywork
class Body:
    """a rounded box bent into shape by warp(x, y, z), with cut-out wheel arches; windows, trim and lamps are laid onto its surface.
    Places on it are given in the view of one side: 'x' / '-x' (z, y), 'z' / '-z' (x, y), 'y' (x, z)."""
    def __init__(s, k, size, base, r, warp, flat=(4, 4, 8), nc=(2, 1, 1), step=0.24, zs=(), ys=()):
        s.step = step * (1, 1.7, 4)[k.lod]
        s.k, s.h = k, [q / 2 for q in size]
        s.r = [min(a, b * 0.98) for a, b in zip(r, s.h)]
        s.cy, s.warp, s.nc = base + s.h[1], warp, nc[k.lod]
        s.flat = [max(1, int(round(f / (1, 1.8, 4)[k.lod]))) for f in flat]
        s.zs, s.ys = (zs, [y - base - s.h[1] for y in ys]) if k.lod < 2 else ((), ())
        s.V, s.F = s.mesh(s.nc, s.flat)
        V, F = s.mesh(5, (12, 12, 30))
        T = np.array([t for q in F for t in ((q[0], q[1], q[2]), (q[0], q[2], q[3]))])
        n = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
        N = np.zeros_like(V)
        for i in range(3):
            np.add.at(N, T[:, i], n)
        s.rv, s.rt, s.rn = V, T, N / (np.linalg.norm(N, axis=1)[:, None] + 1e-12)
        s.bvh = BVHTree.FromPolygons(V.tolist(), T.tolist())

    def surf(s, P):
        P = np.asarray(P, float)
        h, r = np.array(s.h), np.array(s.r)
        c = np.clip(P, -(h - r), h - r)
        d = (P - c) / r
        d /= np.linalg.norm(d, axis=1)[:, None]
        Q = c + d * r
        return np.stack(s.warp(Q[:, 0], Q[:, 1] + s.cy, Q[:, 2]), 1)

    def knots(s, ax, nc, f):
        h, r = s.h[ax], s.r[ax]
        a = [(h - r) + r * math.tan(j / nc * PI / 4) for j in range(nc + 1)]
        m = [-(h - r) + 2 * (h - r) * i / f for i in range(1, f)]
        z_ = (None, s.ys, s.zs)[ax]
        if z_:   # where the metal curves faster it needs more folds
            m = sorted([q for q in m if all(abs(q - z) > (0.12, 0.09, 0.2)[ax] for z in z_)] + list(z_))
        return [-q for q in a[::-1]] + m + a

    def mesh(s, nc, flat):
        K = [s.knots(i, nc, flat[i]) for i in range(3)]
        n = [len(q) - 1 for q in K]
        ids, P, F = {}, [], []

        def vid(q):
            if q not in ids:
                ids[q] = len(P)
                P.append([K[i][q[i]] for i in range(3)])
            return ids[q]
        for ax in range(3):
            b, c = (ax + 1) % 3, (ax + 2) % 3
            for side in (0, n[ax]):
                for i in range(n[b]):
                    for j in range(n[c]):
                        q = []
                        for u, v in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)):
                            t = [0, 0, 0]
                            t[ax], t[b], t[c] = side, u, v
                            q.append(vid(tuple(t)))
                        F.append(q if side else q[::-1])
        return s.surf(P), F

    def normal(s, p, i):
        """the smooth normal at a point on triangle i"""
        a, b, c = (s.rv[j] for j in s.rt[i])
        p = np.array(p)
        n = np.cross(b - a, c - a)
        q = n.dot(n) + 1e-15
        u, v = np.cross(c - b, p - b).dot(n) / q, np.cross(a - c, p - c).dot(n) / q
        w = np.clip([u, v, 1 - u - v], 0, 1)
        m = w[0] * s.rn[s.rt[i][0]] + w[1] * s.rn[s.rt[i][1]] + w[2] * s.rn[s.rt[i][2]]
        return m / (np.linalg.norm(m) + 1e-9)

    def near(s, p):
        h = s.bvh.find_nearest(Vector(p))
        return np.array(h[0]), s.normal(h[0], h[2]), h[3]

    def hit(s, ax, a, b):
        far = 20.0
        o, d = {'x': ((far, b, a), (-1, 0, 0)), '-x': ((-far, b, a), (1, 0, 0)), 'z': ((a, b, far), (0, 0, -1)), '-z': ((a, b, -far), (0, 0, 1)), 'y': ((a, far, b), (0, -1, 0))}[ax]
        h = s.bvh.ray_cast(Vector(o), Vector(d), far * 2)
        if h[0] is None:
            p, n, _ = s.near((o[0] * 0.05, o[1] if ax != 'y' else 2, o[2] * 0.05 if 'z' in ax else o[2]))
            return p, n
        return np.array(h[0]), s.normal(h[0], h[2])

    def paint(s, arches=(), mats=((99, PAINT1),), open_bottom=0.0):
        """the metal itself. arches: (z, y, radius) cut through both sides. mats: (up to this height, material) from the bottom up"""
        k = s.k
        b = bmesh.new()
        vs = [b.verts.new(p) for p in s.V]
        for f in s.F:
            b.faces.new([vs[i] for i in f])
        if arches:
            c = bmesh.new()
            seg = (18, 12, 8)[k.lod]
            for z, y, r in arches:
                for sx in (-1, 1):
                    x0, x1 = sx * (s.h[0] - 0.42), sx * (s.h[0] + 0.5)
                    ra = [[c.verts.new((x, y + math.sin((i + 0.5) / seg * TAU) * r, z + math.cos((i + 0.5) / seg * TAU) * r)) for i in range(seg)] for x in (x0, x1)]
                    c.faces.new(ra[0])
                    c.faces.new(ra[1][::-1])
                    for i in range(seg):
                        j = (i + 1) % seg
                        c.faces.new((ra[0][i], ra[1][i], ra[1][j], ra[0][j]))
            bmesh.ops.recalc_face_normals(c, faces=c.faces[:])
            b = boolean(b, c)
        for y, _ in mats[:-1]:
            bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], plane_co=(0, y, 0), plane_no=(0, 1, 0))
        b.verts.index_update()
        V = np.array([v.co[:] for v in b.verts])
        NN = [s.near(v) for v in V]
        nor = np.array([n[1] for n in NN])
        groups = {}
        for f in b.faces:
            m = f.calc_center_median()
            on = not any(all(math.hypot(v.co.z - z, v.co.y - y) < r + 2e-3 for v in f.verts) and (abs(f.normal.x) > 0.99 or all(math.hypot(v.co.z - z, v.co.y - y) > r * 0.97 for v in f.verts)) and max(abs(v.co.x) for v in f.verts) > s.h[0] - 0.43 for z, y, r in arches)
            if on and f.normal.y < -0.9 and m.y < s.cy - s.h[1] + 0.06:
                groups.setdefault('under', []).append([v.index for v in f.verts])
            else:
                g = 'well' if not on else next(i for i, (y, _) in enumerate(mats) if m.y < y)
                groups.setdefault(g, []).append([v.index for v in f.verts])
        b.free()
        for g, F in groups.items():
            if g in ('well', 'under'):
                k.add(V, F, DARK)
            else:
                solid(k, V, F, mats[g][1], nor=nor)

    def spots(s, ax, ol):
        q = [s.hit(ax, a, b) for a, b in ol]
        return np.array([p[0] for p in q]), np.array([p[1] for p in q])

    def panel(s, ax, ol, mat, lift=0.006, rings=None, tone=None, step=None):
        """a sheet cut to the outline ol, laid onto the body; tone(t): brightness from its bottom (0) to its top (1)"""
        k = s.k
        rings = min(rings or 1, 3 - k.lod)
        ol = dens(ol, step * (1, 1.7, 4)[k.lod] if step else s.step)
        c, n = ol.mean(0), len(ol)
        if rings == 1:
            Q, F = ol, [list(range(n))]
        else:
            Q = np.concatenate([[c]] + [c + (ol - c) * i / rings for i in range(1, rings + 1)])
            F = [[0, 1 + i, 1 + (i + 1) % n] for i in range(n)]
            for r in range(rings - 1):
                a, b = 1 + r * n, 1 + (r + 1) * n
                F += [[a + i, b + i, b + (i + 1) % n, a + (i + 1) % n] for i in range(n)]
        P, N = s.spots(ax, Q)
        f = F[0]
        if np.dot(np.cross(P[f[1]] - P[f[0]], P[f[2]] - P[f[0]]), N[f[0]]) < 0:
            F = [q[::-1] for q in F]
        lo, hi = Q[:, 1].min(), Q[:, 1].max()
        col = None if tone is None else np.array([tone((q - lo) / (hi - lo)) for q in Q[:, 1]])
        solid(k, P + N * lift * (1, 1.6, 2.5)[k.lod], F, mat, nor=N, col=col)

    def trim(s, ax, ol, w, h, mat, closed=True, seg=2, lift=0.0):
        """a raised moulding along an outline on the body"""
        if s.k.lod == 2:
            return
        P, N = s.spots(ax, dens(ol, s.step, closed))
        bead(s.k, P + N * lift, N, w, h, mat, closed, seg)

    def loop(s, y, sel=None):
        """points and normals once around the body at height y (sel(x, z): only a part of it, in order)"""
        X, Z = s.knots(0, s.nc, s.flat[0]), s.knots(2, s.nc, s.flat[2])
        x, z = s.h[0], s.h[2]
        L = [(x, q) for q in Z[:-1]] + [(q, z) for q in X[::-1][:-1]] + [(-x, q) for q in Z[::-1][:-1]] + [(q, -z) for q in X[:-1]]
        P = s.surf([(a, y - s.cy, b) for a, b in L])
        N = np.array([s.near(p)[1] for p in P])
        if sel:
            on = [bool(sel(p[0], p[2])) for p in P]
            i = next(i for i in range(len(P)) if on[i] and not on[i - 1])
            idx = []
            while on[i % len(P)]:
                idx.append(i % len(P))
                i += 1
            return P[idx], N[idx]
        return P, N

    def glass(s, ax, ol, frame=CHROME, fw=0.055, fh=0.034, lit=0.0, rings=1, step=None, seg=2):
        """a window: dark glass, brighter toward the top, in a rubber seal and a bright frame"""
        def tone(t):
            c = np.array([0.02, 0.05, 0.075]) * (1 - t) + np.array([0.10, 0.22, 0.29]) * t
            return c * (1 - lit) + np.array([1.0, 0.78, 0.45]) * lit
        s.panel(ax, ol, GLS.but(glow=0.35 * lit), 0.012, tone=tone, rings=rings, step=step)
        s.trim(ax, dens(ol, step) if step and s.k.lod == 0 else ol, fw, fh, frame, seg=seg)


def boolean(a, b):
    """a minus b, both closed bmeshes (freed)"""
    obs = []
    for q in (a, b):
        me = bpy.data.meshes.new('q')
        q.to_mesh(me)
        q.free()
        ob = bpy.data.objects.new('q', me)
        bpy.context.scene.collection.objects.link(ob)
        obs.append(ob)
    m = obs[0].modifiers.new('b', 'BOOLEAN')
    m.object, m.operation, m.solver = obs[1], 'DIFFERENCE', 'EXACT'
    r = bmesh.new()
    r.from_object(obs[0], bpy.context.evaluated_depsgraph_get())
    for ob in obs:
        me = ob.data
        bpy.data.objects.remove(ob)
        bpy.data.meshes.remove(me)
    r.normal_update()
    return r


def bead(k, P, N, w, h, mat, closed=True, seg=2):
    """a half-round moulding w wide and h high along points P on a surface with normals N"""
    seg = seg if k.lod == 0 else 1
    n, V, F = len(P), [], []
    for i in range(n):
        a, b = (P[i - 1], P[(i + 1) % n]) if closed else (P[max(0, i - 1)], P[min(n - 1, i + 1)])
        t = np.asarray(b) - a
        u = np.cross(t, N[i])
        u /= np.linalg.norm(u) + 1e-9
        for q in range(seg + 1):
            c = q / seg * PI
            V.append(P[i] - u * math.cos(c) * w / 2 + N[i] * (math.sin(c) * h - 0.002 if seg > 1 else 0.6 * h))
    m = seg + 1
    for i in range(n if closed else n - 1):
        a, b = i * m, (i + 1) % n * m
        F += [(a + q, a + q + 1, b + q + 1, b + q) for q in range(seg)]
    f = F[0]
    if np.dot(np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]]), N[0] * 0.5 - np.cross(np.asarray(P[1]) - P[0], N[0]) / (np.linalg.norm(np.asarray(P[1]) - P[0]) + 1e-9)) < 0:
        F = [q[::-1] for q in F]
    k.add(V, F, mat.but(angle=100))


def rrect(x, y, w, h, r, n=3, lean=0.0, top=1.0):
    """a rounded rectangle, counter-clockwise from its lower left corner. lean: the top leans over by this; top: the top's width factor"""
    out = []
    r = min(r, w * 0.49, h * 0.49)
    for cx, cy, a0 in ((-w / 2 + r, -h / 2 + r, PI), (w / 2 - r, -h / 2 + r, 1.5 * PI), (w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, PI / 2)):
        for i in range(n + 1):
            a = a0 + i / n * PI / 2
            px, py = cx + math.cos(a) * r, cy + math.sin(a) * r
            t = py / h + 0.5
            out.append((x + px * (1 + (top - 1) * t) + lean * t, y + py))
    return out


def nn(k, a=3):
    return (a, max(1, a - 1), 1)[k.lod]


def clip(poly, i, v, sg):
    """the part of a polygon where sg * p[i] <= sg * v"""
    out = []
    for a, b in zip(poly, poly[1:] + poly[:1]):
        da, db = sg * (v - a[i]), sg * (v - b[i])
        if da >= 0:
            out.append(a)
        if da * db < 0:
            t = da / (da - db)
            out.append(tuple(p + (q - p) * t for p, q in zip(a, b)))
    return out


def stripes(k, w, h, x=0, y=0, z=0, n=None, a=RED, b=WHITE, lean=0.7, rim=0.0, group='gloss', glow=0.05):
    """red and white slanted stripes on an upright rectangle centred at (x, y, z), facing +Z"""
    n = n or max(4, round(w / 0.26))
    s, d = w / n, h * lean
    for c, off in ((a, 0), (b, 1)):
        V, F = [], []
        for i in range(-math.ceil(d / s) - 1, n + 1):
            if (i - off) % 2:
                continue
            x0 = -w / 2 + i * s
            p = [(x0, -h / 2), (x0 + s, -h / 2), (x0 + s + d, h / 2), (x0 + d, h / 2)]
            p = clip(clip(p, 0, -w / 2, -1), 0, w / 2, 1)
            if len(p) < 3:
                continue
            F.append([len(V) + j for j in range(len(p))])
            V += [(x + q[0], y + q[1], z) for q in p]
        k.add(V, F, Mat(METAL, c, group=group, uvs=2, glow=glow))


def chevrons(k, w, z0, z1, y, period=1.1, a=YEL, b=WHITE, up=None, group='town'):
    """a running surface from z0 (near) back to z1: yellow with white arrow heads that point away; y(z) = its height"""
    y = y if callable(y) else (lambda z, y0=y: y0)
    d = w * 0.42
    for c, f0, f1 in ((b, 0.0, 0.36), (a, 0.36, 1.0)):
        V, F = [], []
        L = z0 - z1
        for i in range(-1, int(L / period) + 2):
            for sx in (-1, 1):
                # u = distance travelled; the arrow head's tip (x = 0) is ahead of its feet by d
                p = [(0, (i + f0) * period + d), (0, (i + f1) * period + d), (sx * w / 2, (i + f1) * period), (sx * w / 2, (i + f0) * period)]
                p = clip(clip(p, 1, 0, -1), 1, L, 1)
                if len(p) < 3:
                    continue
                q = [(x, y(z0 - u), z0 - u) for x, u in p]
                F.append([len(V) + j for j in range(len(q))][::-sx])
                V += q
        k.add(V, F, Mat(PAINTWOOD, c, uvs=2, glow=0.10, group=group))


def lamp(k, x, y, z, r, col=0xfff0c0, glow=0.42, axis='z', rim=CHROME, deep=0.05):
    """a round lamp: a chrome bezel and a domed lens, looking along +z, -z, x or -x"""
    rot = dict(z=dict(rx=PI / 2), x=dict(rz=-PI / 2))
    a = rot[axis[-1]]
    if axis[0] == '-':
        a = {q: -v for q, v in a.items()}
    with k.at(x, y, z, **a):
        s = 16 if r > 0.1 else 9
        if k.lod < 2 or r > 0.1:
            k.lathe([(r * 1.24, -deep), (r * 1.25, deep * 0.4), (r * 1.12, deep * 0.95), (r * 0.98, deep * 0.6)] if r > 0.1 and k.lod == 0 else [(r * 1.25, -deep), (r * 1.2, deep * 0.7), (r * 0.98, deep * 0.6)], 0, 0, 0, rim, seg=s, cap=False)
        k.lathe([(r * 1.0, deep * 0.55), (r * 0.6, deep * 1.3), (0, deep * 1.55)] if k.lod == 0 else [(r, deep * 0.6), (0, deep * 1.5)], 0, 0, 0, gloss(col, glow=glow), seg=s)


def wheel(k, x, y, z, r, w, hub=PAINT1, white=True, seg=18):
    """x: where its outer face is; the tyre reaches w inward"""
    s = 1 if x > 0 else -1
    with k.at(x, y, z, rz=-s * PI / 2):
        k.lathe(([(r * 0.93, -w), (r, -w * 0.8), (r, -w * 0.2)] if k.lod == 0 else [(r, -w * 0.9), (r, -w * 0.15)]) + [(r * 0.88, 0)] + ([] if white else [(r * 0.68, -0.004)]), 0, 0, 0, RUBBER, seg=seg, cap=False)
        if white:
            k.lathe([(r * 0.88, 0), (r * 0.68, -0.004)], 0, 0, 0, matt(0xf3efe6), seg=seg, cap=False)
        if k.lod == 2:
            k.lathe([(r * 0.68, 0), (0, 0.02)], 0, 0, 0, hub, seg=seg)
            return
        k.lathe([(r * 0.68, -0.004), (r * 0.62, 0.012), (r * 0.42, -0.022)], 0, 0, 0, hub, seg=seg, cap=False)
        k.lathe([(r * 0.44, -0.024), (r * 0.36, 0.02), (0, 0.044)], 0, 0, 0, CHROME, seg=seg - 4)


def plate(k, x, y, z, w=0.42, h=0.12, back=False):
    with k.at(x, y, z, ry=PI if back else 0):
        k.box(w, h, 0.02, 0, 0, 0, matt(0xf6f3ea), r=0.008, skip='k')
        if k.lod == 0:
            for i in range(5):
                k.box(0.035, h * 0.55, 0.006, (i - 2) * 0.062, h * 0.22, 0.011, matt(0x26456e), r=0, skip='kbt')


# ---------------------------------------------------------------- luggage
def suitcase(k, w, h, d, x, y, z, col, ry=0.0, band=0xe9c98f):
    with k.at(x, y, z, ry=ry):
        k.box(w, h, d, 0, 0, 0, matt(col, CLAY, angle=60), r=0.04, seg=1)
        if k.lod == 0:
            for q in (-0.28, 0.28):
                k.box(0.045, h + 0.016, d + 0.016, q * w, -0.008, 0, matt(band, CLAY), r=0, skip='b')
            for q in (-1, 1):
                k.box(0.12, 0.035, 0.03, 0, h * 0.45, q * (d / 2 + 0.012), matt(band, CLAY), r=0.01)


def surfboard(k, L, W, x, y, z, a, b, ry=0.0, rx=0.0, rz=0.0):
    """lies flat, nose toward +Z; a = its colour, b = the stripe down the middle and the nose"""
    def hw(v):
        return W / 2 * max(0.0, math.sin(PI * min(1, max(0, v)) ** 0.86)) ** 0.62

    def pt(u, v, top):
        q, w = 2 * u - 1, hw(v)
        return (q * w, 0.10 * (v - 0.45) ** 2 * L * 0.6 + (0.036 if top else -0.03) * (1 - abs(q) ** 2.6) * min(1, w / W * 3), (v - 0.5) * L)
    nv = 10
    with k.at(x, y, z, ry=ry, rx=rx, rz=rz):
        for lo, hi, m in ((0, 0.40, a), (0.40, 0.60, b), (0.60, 1, a)) if k.lod < 2 else ((0, 1, a),):
            k.grid(lambda u, v: pt(hi + (lo - hi) * u, v, True), 2 if hi - lo < 0.9 else 3, nv, gloss(m, angle=80, sway=0).but(group='town'), uv=lambda u, v: (u * 0.3, v))
        k.grid(lambda u, v: pt(u, v, False), 3, nv, gloss(a, angle=80), uv=lambda u, v: (u * 0.3, v))


def rack(k, x, y, z0, z1, n=4, h=0.07, mat=CHROME):
    """roof bars from side to side, and a rail along each edge"""
    n = (n, max(2, n - 1), 2)[k.lod]
    for i in range(n):
        z = z0 + (z1 - z0) * i / (n - 1)
        k.tube([(-x, y, z), (x, y, z)], 0.017, mat, seg=5)
        for sx in (-1, 1) if k.lod < 2 else ():
            k.tube([(sx * x, y - 0.12, z), (sx * x, y + (h if k.lod == 0 else 0), z)], 0.015, mat, seg=4)
    if k.lod < 2:
        for sx in (-1, 1):
            k.tube([(sx * x, y, z0), (sx * x, y, z1)], 0.017, mat, seg=5)
            k.tube([(sx * x, y + h, z0), (sx * x, y + h, z1)], 0.017, mat, seg=5)


# ---------------------------------------------------------------- vehicles
def van_warp(hx, hz, y0, y1):
    def w(x, y, z):
        t, u, e = (y - y0) / (y1 - y0), x / hx, z / hz
        f, b = np.clip(e, 0, 2), np.clip(-e, 0, 2)
        X = x * (1 - 0.13 * ss(0.42, 1.05, t)) * (1 - 0.06 * (1 - ss(0, 0.32, t))) * (1 - 0.09 * f ** 3 - 0.05 * b ** 3)
        Z = z - f ** 2 * (0.46 * ss(0.44, 1.02, t) + 0.10 * u * u + 0.05 * (1 - ss(0, 0.3, t))) + b ** 2 * (0.22 * ss(0.44, 1.02, t) + 0.09 * u * u + 0.05 * (1 - ss(0, 0.3, t)))
        Y = y + t * (0.05 * (1 - u * u) - 0.05 * e * e)
        return X, Y, Z
    return w


def bumper(k, B, y, sel, out=0.07, h=0.15, mat=CHROME, at=0.62):
    """a chrome blade bent round one end of the body"""
    P, N = B.loop(at, sel)
    N = N * np.array([1, 0, 1])
    N /= np.linalg.norm(N, axis=1)[:, None]
    Q = P + N * out
    Q[:, 1] = y
    if k.lod == 2:
        Q = Q[[0, len(Q) // 4, len(Q) // 2, 3 * len(Q) // 4, -1]]
    pr = [(-0.05, -h * 0.5), (0.0, -h * 0.5), (0.03, -h * 0.3), (0.018, 0), (0.03, h * 0.3), (0.0, h * 0.5), (-0.05, h * 0.5)] if k.lod == 0 else [(-0.05, -h * 0.5), (0.025, -h * 0.4), (0.025, h * 0.4), (-0.05, h * 0.5)]
    k.sweep(pr, [tuple(p) for p in Q][::-1], mat.but(angle=60), flip=False)


def van(k, lod, load):
    W, y0, y1, L = 1.9, 0.27, 1.84, 4.46
    B = Body(k, (W, y1 - y0, L), y0, (0.26, 0.34, 0.36), van_warp(W / 2, L / 2, y0, y1), flat=(4, 4, 9))
    belt = 1.1
    R, wz = 0.36, (1.42, -1.38)
    B.paint([(z, 0.36, 0.46) for z in wz], ((belt, PAINT1), (99, PAINT2)))
    n = nn(k)
    # chrome belt line all round, arch lips
    P, N = B.loop(belt)
    if lod < 2:
        bead(k, P, N, 0.05, 0.022, CHROME)
    for z in wz:
        for sx in (-1, 1):
            ar = [(z + math.cos(a / 14 * PI) * 0.475, max(0.33, 0.36 + math.sin(a / 14 * PI) * 0.475)) for a in range(0, 15, 1 if lod == 0 else 2)]
            B.trim('x' if sx > 0 else '-x', ar, 0.075, 0.035, PAINT1, closed=False)
            wheel(k, sx * (W / 2 - 0.045), R, z, R, 0.24)
    # glass
    for sx in ('x', '-x'):
        B.glass(sx, rrect(1.0, 1.385, 0.62, 0.42, 0.09, n, lean=-0.10, top=0.84))
        for z in (0.22, -0.52, -1.26):
            B.glass(sx, rrect(z, 1.385, 0.60, 0.42, 0.09, n))
        if lod == 0:   # doors: their gaps, handles and hinges
            B.trim(sx, [(1.41, 0.86), (1.42, 1.48), (1.30, 1.65), (0.70, 1.65), (0.62, 1.58), (0.62, 0.46), (0.68, 0.38), (0.93, 0.36)], 0.016, 0, SEAM, closed=False, seg=1, lift=0.009)
            B.trim(sx, rrect(-0.16, 1.03, 1.42, 1.24, 0.10, 2), 0.016, 0, SEAM, seg=1, lift=0.009)
            for z in (0.68, -0.72):
                B.trim(sx, [(z - 0.07, 0.99), (z, 0.995), (z + 0.07, 0.99)], 0.035, 0.035, CHROME, closed=False)
            B.trim(sx, [(-0.88, 0.52), (0.92, 0.52)], 0.035, 0.016, CHROME, closed=False)
    for sx in (-1, 1):
        B.glass('z', rrect(sx * 0.375, 1.40, 0.66, 0.42, 0.10, n, lean=-sx * 0.04, top=0.9), rings=2)
        # face: headlights under little brows, indicators
        p, nr = B.hit('z', sx * 0.60, 0.80)
        lamp(k, p[0], p[1], p[2] + 0.02, 0.15, deep=0.07)
        p, _ = B.hit('z', sx * 0.66, 1.02)
        if lod < 2:
            lamp(k, p[0], p[1] - 0.005, p[2] + 0.004, 0.045, 0xffa028, 0.6, deep=0.03)
        p, _ = B.hit('-z', sx * 0.66, 0.86)
        lamp(k, p[0], p[1], p[2] - 0.004, 0.085, 0xff2418, 0.55, axis='-z', deep=0.04)
        if lod == 0:
            p, _ = B.hit('-z', sx * 0.66, 0.66)
            lamp(k, p[0], p[1], p[2] - 0.004, 0.05, 0xffa028, 0.4, axis='-z', deep=0.03)
    # the smiling front: a second-colour shield with chrome whiskers and a round badge
    sh = [(-0.62, 1.10), (-0.40, 0.93), (-0.24, 0.72), (-0.13, 0.56), (0, 0.50), (0.13, 0.56), (0.24, 0.72), (0.40, 0.93), (0.62, 1.10), (0.31, 1.10), (0, 1.10), (-0.31, 1.10)]
    B.panel('z', sh, PAINT2, 0.02, rings=2)
    B.trim('z', sh[:9], 0.04, 0.03, CHROME, closed=False)
    p, _ = B.hit('z', 0, 0.86)
    if lod < 2:
        lamp(k, 0, 0.86, p[2] + 0.005, 0.115, 0x2f7fb5, 0.0, deep=0.045)
        with k.at(0, 0.86, p[2] + 0.079):
            art(k, 7, 0.17, 0.17, rnd=True)
        for i in range(3 if lod == 0 else 0):
            for sx in (-1, 1):
                B.trim('z', [(sx * 0.135, 0.90 - i * 0.045), (sx * 0.21, 0.905 - i * 0.045), (sx * (0.36 - i * 0.055), 0.93 - i * 0.05)], 0.018, 0.012, CHROME, closed=False, seg=2)
    B.glass('-z', rrect(0, 1.40, 1.12, 0.38, 0.11, n, top=0.94), rings=2)
    if lod == 0:
        B.trim('-z', rrect(0, 0.84, 0.94, 0.42, 0.08, 2), 0.016, 0, SEAM, seg=1, lift=0.009)
        for i in range(4):
            B.trim('-z', [(-0.3, 0.97 - i * 0.05), (0, 0.97 - i * 0.05), (0.3, 0.97 - i * 0.05)], 0.028, 0.012, PAINT1, closed=False, seg=2)
        for sx in (-1, 1):   # wipers and mirrors
            p, _ = B.hit('z', sx * 0.10, 1.215)
            q, _ = B.hit('z', sx * 0.36, 1.37)
            k.tube([p + (0, 0, 0.02), q + (0, 0, 0.022)], 0.008, RUBBER, seg=4)
    bumper(k, B, 0.42, lambda x, z: z > 1.86)
    p, _ = B.hit('z', 0, 0.62)
    plate(k, 0, 0.36, p[2] + 0.115)
    # the back bumper is a striped board: seen from behind, this van is in the way
    zb = B.hit('-z', 0, 0.62)[0][2]
    k.box(1.72, 0.22, 0.07, 0, 0.33, zb - 0.035, CREAMP, r=0.03)
    with k.at(0, 0.44, zb - 0.073, ry=PI):
        stripes(k, 1.66, 0.165, n=(12, 8, 6)[lod])
    if lod < 2:
        plate(k, 0, 0.62, zb - 0.002, back=True)
        for sx in (-1, 1):
            p, _ = B.hit('x' if sx > 0 else '-x', 1.36, 1.2)
            k.tube([p, p + (sx * 0.09, 0.05, 0.05), p + (sx * 0.11, 0.12, 0.05)], 0.01, CHROME, seg=4)
            lamp(k, p[0] + sx * 0.115, p[1] + 0.16, p[2] + 0.045, 0.055, 0xbfd8e2, 0.0, axis='-z', deep=0.03)
            k.tube([(sx * 0.3, 0.30, zb + 0.1), (sx * 0.3, 0.28, zb - 0.06)], 0.03, CHROME, seg=6) if sx < 0 else None
    rack(k, 0.66, 1.945, 0.95, -1.62)
    if load == 'surf':
        surfboard(k, 3.0, 0.56, -0.30, 2.0, -0.32, 0xfffaf0, 0xf0503c, ry=0.02)
        surfboard(k, 2.7, 0.54, 0.31, 2.0, -0.36, 0x35b3c4, 0xffd34d, ry=-0.03)
        if lod < 2:
            for z in (0.35, -1.05):
                k.tube([(-0.64, 1.95, z), (-0.5, 2.05, z), (0, 2.062, z), (0.5, 2.05, z), (0.64, 1.95, z)], 0.013, matt(0x3a4148, CANVAS), seg=4)
    else:
        suitcase(k, 0.62, 0.17, 0.44, -0.29, 1.955, 0.55, 0xb5653a)
        suitcase(k, 0.52, 0.17, 0.40, 0.33, 1.955, 0.52, 0x2f7f86, 0.08)
        suitcase(k, 0.50, 0.16, 0.62, -0.32, 1.955, -0.12, 0xe0b04a, -0.05, 0x8a5a3a)
        k.box(0.66, 0.15, 0.56, 0.27, 1.955, -0.13, Mat(WICKER, 0xffffff), r=0.03)
        if lod < 2:
            for i in range(12 if lod == 0 else 5):
                k.blob(0.075, 0.27 + k.r(-0.22, 0.22), 2.10, -0.13 + k.r(-0.17, 0.17), matt(k.pick([0xf08a24, 0xf5a02c]), CLAY), sub=1)
        for i, c in enumerate((0xf4d9a8, 0xd9534a)):
            with k.at(-0.55, 2.03, -0.68 - i * 0.2, rz=-PI / 2):
                k.lathe([(0.02, 0), (0.08, 0.005), (0.09, 0.03), (0.09, 1.07), (0.08, 1.095), (0.02, 1.10)], 0, 0, 0, matt(c, CANVAS), seg=10)
        suitcase(k, 0.95, 0.16, 0.42, 0.0, 1.955, -1.28, 0x8a4a3c, 0.03)


A = {}


def reg(name, **o):
    def d(fn):
        A[name] = (fn, dict(dict(seed=len(A) + 3), **o))
        return fn
    return d


reg('van')(lambda k, lod: van(k, lod, 'surf'))
reg('van_lug')(lambda k, lod: van(k, lod, 'lug'))


def mirror(k, B, y, z, reach=0.12, up=0.22, r=0.085):
    """a pair of round mirrors on curved stalks"""
    for sx in (-1, 1):
        p, _ = B.hit('x' if sx > 0 else '-x', z, y)
        q = p + (sx * reach, up, 0.10)
        k.tube([p, p + (sx * reach * 0.8, up * 0.25, 0.08), q], 0.012, CHROME, seg=4)
        lamp(k, q[0], q[1], q[2], r, 0xbfd8e2, 0.0, axis='-z', deep=0.03)


def tail(k, B, x, ys, r=0.08):
    """a stack of lamps down each back corner: stop, turn, reverse"""
    for sx in (-1, 1):
        for y, c in zip(ys, (0xff2418, 0xffa028, 0xfff4e0)):
            if c != 0xff2418 and k.lod:
                continue
            p, _ = B.hit('-z', sx * x, y)
            lamp(k, p[0], p[1], p[2] - 0.004, r, c, 0.5, axis='-z', deep=0.04)


def hazard_board(k, w, h, y, z, back=False, wood=CREAMP):
    """a striped bumper board"""
    with k.at(0, y, z, ry=PI if back else 0):
        k.box(w, h, 0.07, 0, -h / 2, -0.035, wood, r=0.03)
        stripes(k, w - 0.06, h - 0.055, z=0.002, n=(None, 8, 6)[k.lod])


@reg('bus', reach=2.0)
def bus(k, lod):
    W, y0, y1, L = 2.0, 0.36, 2.93, 10.84
    hx, hz = W / 2, L / 2

    def warp(x, y, z):
        t, u, e = (y - y0) / (y1 - y0), x / hx, np.abs(z) / hz
        end = ss(0.80, 1.0, e)
        X = x * (1 - 0.10 * ss(0.5, 1.05, t)) * (1 - 0.05 * (1 - ss(0, 0.2, t))) * (1 - 0.06 * end)
        rake = np.where(z > 0, 0.42 * ss(0.42, 1.0, t) + 0.20 * u * u, 0.18 * ss(0.5, 1.0, t) + 0.14 * u * u) + 0.06 * (1 - ss(0, 0.2, t))
        return X, y + t * (0.03 * (1 - u * u) - 0.04 * end), z - np.sign(z) * end * rake
    B = Body(k, (W, y1 - y0, L), y0, (0.34, 0.42, 0.55), warp, flat=(4, 5, 11), step=0.34, zs=(-4.86, -4.62, -4.36, 4.36, 4.62, 4.86) if lod == 0 else (-4.6, 4.6))
    R, wz, belt = 0.46, (3.30, -3.05), 1.52
    B.paint([(z, R, 0.57) for z in wz], ((belt, PAINT1), (2.52, PAINT2), (99, PAINT1)))
    n = nn(k, 2)
    for y, w in ((belt, 0.075), (2.52, 0.045)):
        if lod < 2:
            P, N = B.loop(y)
            bead(k, P, N, w, 0.03, CHROME)
    for z in wz:
        for sx in (-1, 1):
            ar = [(z + math.cos(a / 14 * PI) * 0.585, max(0.42, R + math.sin(a / 14 * PI) * 0.585)) for a in range(0, 15, 1 if lod == 0 else 2)]
            B.trim('x' if sx > 0 else '-x', ar, 0.085, 0.04, PAINT1, closed=False)
            wheel(k, sx * (hx - 0.045), R, z, R, 0.28)
    # the sides: a row of big windows, little sky windows in the curve of the roof, a sweep of the second colour, luggage doors
    door = '-x'
    for sx in ('x', '-x'):
        m = 7 if sx == door else 8
        for i in range(m):
            z = -4.42 + i * 1.19
            B.glass(sx, rrect(z, 1.99, 1.0, 0.70, 0.13, n), rings=3 if abs(z) > 3.8 else 1, step=0.24 if abs(z) > 3.8 else None, seg=1)
        for i in range(8 if lod < 2 else 0):
            z = -4.42 + i * 1.19
            n = 2 if lod == 0 else 1
            B.panel(sx, rrect(z, 2.70, 0.84, 0.15, 0.07, n), GLS, 0.014, tone=lambda t: np.array([0.10, 0.22, 0.29]), rings=2 if abs(z) > 3.8 and lod == 0 else 1, step=0.2 if abs(z) > 3.8 and lod == 0 else 0.9)
            if lod == 0:
                B.trim(sx, dens(rrect(z, 2.70, 0.84, 0.15, 0.07, n), 0.2) if abs(z) > 3.8 else rrect(z, 2.70, 0.84, 0.15, 0.07, n), 0.045, 0.03, CREAMP, seg=1)
        n = nn(k)
        sw = [(-4.85, 1.24), (-3.6, 1.22), (-1.5, 1.16), (0.4, 1.06), (2.0, 0.92), (2.70, 0.82)]
        if lod < 2:
            B.trim(sx, sw, 0.13, 0.016, PAINT2, closed=False, lift=0.012)
        if lod == 0:
            for z, w in ((1.75, 0.95), (0.6, 1.1), (-0.7, 1.1), (-1.75, 0.8)):
                B.trim(sx, rrect(z, 0.77, w, 0.36, 0.05, 1), 0.016, 0, SEAM, seg=1, lift=0.009)
                B.trim(sx, [(z - 0.07, 0.86), (z + 0.07, 0.86)], 0.035, 0.03, CHROME, closed=False)
    # the folding door
    for q in (4.02, 4.46):
        B.glass(door, rrect(q, 1.86, 0.36, 1.10, 0.09, n), frame=CREAMP, rings=3, step=0.2)
    if lod == 0:
        B.trim(door, rrect(4.24, 1.45, 0.94, 2.06, 0.10, 2), 0.02, 0, SEAM, seg=1, lift=0.010)
        B.trim(door, [(4.24, 0.46), (4.24, 2.44)], 0.02, 0, SEAM, closed=False, seg=1, lift=0.010)
    # the face
    for sx in (-1, 1):
        B.glass('z', rrect(sx * 0.42, 1.99, 0.76, 0.74, 0.14, n, lean=-sx * 0.03, top=0.93), rings=3, step=0.15)
        p, _ = B.hit('z', sx * 0.68, 1.02)
        lamp(k, p[0], p[1], p[2] + 0.03, 0.165, deep=0.08)
        p, _ = B.hit('z', sx * 0.74, 1.33)
        if lod < 2:
            lamp(k, p[0], p[1], p[2] + 0.006, 0.055, 0xffa028, 0.6, deep=0.035)
        p, _ = B.hit('z', sx * 0.40, 0.68)
        if lod == 0:
            lamp(k, p[0], p[1], p[2] + 0.02, 0.08, 0xffe08a, 0.4, deep=0.05)
    gr = [(-0.40, 1.24), (-0.46, 1.12), (-0.40, 0.98), (-0.2, 0.89), (0, 0.87), (0.2, 0.89), (0.40, 0.98), (0.46, 1.12), (0.40, 1.24), (0, 1.27)]
    B.panel('z', gr, DARK, 0.012, rings=2)
    B.trim('z', gr, 0.06, 0.045, CHROME)
    for i in range(4 if lod == 0 else 2 if lod == 1 else 0):
        y = 0.96 + i * (0.075 if lod == 0 else 0.14)
        w = 0.36 if y < 1.0 else 0.41
        B.trim('z', [(-w, y), (w, y)], 0.035, 0.034, CHROME, closed=False)
    p, _ = B.hit('z', 0, belt)
    if lod < 2:
        lamp(k, 0, belt - 0.02, p[2] + 0.01, 0.13, 0x2f7fb5, 0.0, deep=0.05)
        with k.at(0, belt - 0.02, p[2] + 0.094):
            art(k, 7, 0.19, 0.19, rnd=True)
        # wings from the badge along the belt
        for sx in (-1, 1):
            B.trim('z', [(sx * 0.15, belt - 0.07), (sx * 0.35, belt - 0.09), (sx * 0.62, belt - 0.10)], 0.035, 0.022, CHROME, closed=False)
    # the lit sign over the windscreen
    ds = rrect(0, 2.60, 1.05, 0.19, 0.08, n)
    B.panel('z', ds, gloss(0xffe3a0, glow=0.45), 0.014, rings=2)
    B.trim('z', ds, 0.045, 0.034, CHROME)
    if lod == 0:
        for y in (2.575, 2.625):   # two waves: the sea line
            B.trim('z', [(-0.36 + i * 0.045, y + 0.014 * math.sin(i * PI / 2)) for i in range(17)], 0.026, 0.004, matt(0x2f7fb5), closed=False, seg=1, lift=0.02)
        for sx in (-1, 1):
            p, q = B.hit('z', sx * 0.12, 1.66)[0], B.hit('z', sx * 0.44, 1.98)[0]
            k.tube([p + (0, 0, 0.03), q + (0, 0, 0.032)], 0.01, RUBBER, seg=4)
    bumper(k, B, 0.46, lambda x, z: z > 4.85, out=0.075, h=0.19, at=0.80)
    plate(k, 0, 0.40, B.hit('z', 0, 0.8)[0][2] + 0.115)
    if lod < 2:
        mirror(k, B, 2.0, 4.72, reach=0.10)
    # the back
    for sx in (-1, 1):
        B.glass('-z', rrect(sx * 0.43, 2.02, 0.76, 0.62, 0.13, n), rings=3, step=0.22)
    tail(k, B, 0.78, (1.22, 1.02, 0.85), 0.085)
    zb = B.hit('-z', 0, 0.8)[0][2]
    if lod < 2:
        B.trim('-z', rrect(0, 1.05, 1.24, 0.56, 0.10, 2), 0.02, 0, SEAM, seg=1, lift=0.010)
        for i in range(5 if lod == 0 else 3):
            B.trim('-z', [(-0.44, 1.23 - i * 0.065 * (lod + 1)), (0.44, 1.23 - i * 0.065 * (lod + 1))], 0.036, 0.02, PAINT1, closed=False)
        plate(k, 0, 0.78, zb - 0.004, back=True)
    hazard_board(k, 1.9, 0.27, 0.53, zb - 0.07, back=True)
    # the roof is a road: a raised yellow walkway with arrows, a cream kerb on each side
    zr = 4.75
    k.box(1.30, 0.075, 2 * zr + 0.1, 0, 2.918, -0.1, CREAMP, r=0.03, skip='b')
    chevrons(k, 1.14, zr - 0.1, -zr - 0.1, 2.996, period=(1.05, 1.05, 2.2)[lod])
    for sx in (-1, 1):
        if lod < 2:
            k.tube([(sx * 0.61, 2.998, zr - 0.14), (sx * 0.61, 2.998, -zr - 0.06)], 0.03, gloss(0xffa91c), seg=6)


@reg('truck', reach=1.6)
def truck(k, lod):
    W, y0, y1, L = 2.0, 0.40, 2.13, 2.2
    hx, hz = W / 2, L / 2
    n = nn(k)

    def warp(x, y, z):
        t, u, e = (y - y0) / (y1 - y0), x / hx, z / hz
        f, b = np.clip(e, 0, 2) ** 2, np.clip(-e, 0, 2) ** 2
        X = x * (1 - 0.13 * ss(0.45, 1.05, t)) * (1 - 0.10 * f * (1 - 0.5 * t)) * (1 - 0.05 * (1 - ss(0, 0.25, t)))
        Z = z - f * (0.34 * ss(0.42, 0.62, t) + 0.16 * ss(0.6, 1.05, t) + 0.14 * u * u) + b * (0.04 * u * u + 0.05 * ss(0.6, 1, t))
        return X, y + t * (0.05 * (1 - u * u) - 0.04 * e * e), Z
    with k.at(0, 0, 2.6):
        B = Body(k, (W, y1 - y0, L), y0, (0.30, 0.32, 0.30), warp, flat=(4, 5, 5), ys=(1.10, 1.18, 1.27, 1.36, 1.46) if lod == 0 else (1.15, 1.42))
        B.paint([(0.16, 0.42, 0.52)], ((1.24, PAINT1), (99, PAINT2)))
        P, N = B.loop(1.24)
        if lod < 2:
            bead(k, P, N, 0.05, 0.026, CHROME)
        for sx in (-1, 1):
            s = 'x' if sx > 0 else '-x'
            ar = [(0.16 + math.cos(a / 14 * PI) * 0.535, max(0.46, 0.42 + math.sin(a / 14 * PI) * 0.535)) for a in range(0, 15, 1 if lod == 0 else 2)]
            B.trim(s, ar, 0.085, 0.045, PAINT1, closed=False)
            wheel(k, sx * (hx - 0.045), 0.42, 0.16, 0.42, 0.28)
            B.glass(s, rrect(-0.10, 1.56, 0.82, 0.46, 0.10, n, lean=-0.10, top=0.84))
            if lod == 0:
                B.trim(s, [(0.52, 0.86), (0.50, 1.28), (0.36, 1.80), (0.28, 1.86), (-0.52, 1.86), (-0.60, 1.78), (-0.60, 0.60), (-0.52, 0.52), (-0.38, 0.52)], 0.018, 0, SEAM, closed=False, seg=1, lift=0.009)
                B.trim(s, [(-0.50, 1.12), (-0.36, 1.12)], 0.035, 0.035, CHROME, closed=False)
            B.glass('z', rrect(sx * 0.385, 1.58, 0.70, 0.46, 0.11, n, lean=-sx * 0.05, top=0.88), rings=3, step=0.15)
            p, _ = B.hit('z', sx * 0.66, 0.92)
            lamp(k, p[0], p[1], p[2] + 0.03, 0.155, deep=0.08)
            p, _ = B.hit('z', sx * 0.74, 1.14)
            if lod < 2:
                lamp(k, p[0], p[1], p[2] + 0.006, 0.05, 0xffa028, 0.6, deep=0.035)
        gr = [(-0.30, 1.12), (-0.36, 0.9), (-0.30, 0.66), (0, 0.60), (0.30, 0.66), (0.36, 0.9), (0.30, 1.12), (0, 1.17)]
        B.panel('z', gr, DARK, 0.014, rings=2)
        B.trim('z', gr, 0.06, 0.045, CHROME)
        for i in range(5 if lod == 0 else 2 if lod == 1 else 0):
            y = 0.70 + i * (0.09 if lod == 0 else 0.2)
            B.trim('z', [(-0.31, y), (0.31, y)], 0.04, 0.036, CHROME, closed=False)
        if lod < 2:
            p, _ = B.hit('z', 0, 1.24)
            lamp(k, 0, 1.23, p[2] + 0.01, 0.10, 0xd9534a, 0.0, deep=0.05)
            mirror(k, B, 1.45, 0.56, reach=0.10, up=0.24)
        if lod == 0:
            for sx in (-1, 1):
                p, q = B.hit('z', sx * 0.10, 1.37)[0], B.hit('z', sx * 0.38, 1.56)[0]
                k.tube([p + (0, 0, 0.03), q + (0, 0, 0.032)], 0.009, RUBBER, seg=4)
        bumper(k, B, 0.47, lambda x, z: z > 0.78, out=0.07, h=0.17, at=0.74)
        plate(k, 0, 0.41, B.hit('z', 0, 0.74)[0][2] + 0.11)
        # the back of the cab rises out of the bed like a wall: jump it
        B.glass('-z', rrect(0, 1.78, 1.05, 0.28, 0.10, n), rings=2)
        zb = B.hit('-z', 0, 1.36)[0][2]
    hazard_board(k, 1.80, 0.27, 1.42, 2.6 + zb - 0.05, back=True)
    # the bed: planks on a steel frame, yellow side rails and arrows
    z0, z1 = 1.42, -3.7
    zc, bl = (z0 + z1) / 2, z0 - z1
    k.box(1.98, 0.13, bl, 0, 1.015, zc, OAK.but(grain='z'), r=0.025, cut=1.2)
    chevrons(k, 1.05, z0 - 0.12, z1 + 0.06, 1.152, period=(1.0, 1.0, 1.9)[lod])
    for sx in (-1, 1):
        k.box(0.10, 0.20, bl + 0.02, sx * 0.95, 1.055, zc, gloss(YEL), r=0.035, seg=2)
        k.box(0.05, 0.17, bl - 0.1, sx * 0.93, 0.85, zc, PAINT1, r=0.02)
        k.box(0.12, 0.20, 5.3, sx * 0.42, 0.80, -0.9, RUBBER, r=0.02, skip='t')
        for i in range(6 if lod == 0 else 0):
            k.box(0.035, 0.20, 0.09, sx * 0.965, 0.84, z0 - 0.35 - i * 0.88, CHROME, r=0.01)
        for z in (-1.55, -2.62):
            wheel(k, sx * 0.94, 0.42, z, 0.42, 0.28)
        # one long mudguard over both back wheels
        m = [(z, y) for z, y in [(-3.16, 0.52), (-3.12, 0.74), (-2.9, 0.92), (-2.6, 0.955), (-1.55, 0.955), (-1.25, 0.92), (-1.03, 0.74), (-0.99, 0.52)]]
        if lod < 2:
            for i in range(len(m) - 1):
                (za, ya), (zb, yb) = m[i], m[i + 1]
                k.add([(sx * 0.98, ya, za), (sx * 0.62, ya, za), (sx * 0.62, yb, zb), (sx * 0.98, yb, zb)], [(0, 1, 2, 3)[::sx], (0, 1, 2, 3)[::-sx]], PAINT1)
            k.tube([(sx * 0.98, y, z) for z, y in m], 0.026, PAINT1, seg=5)
    if lod < 2:   # tool box on one side, tank on the other
        k.box(0.34, 0.40, 0.85, 0.76, 0.42, 0.42, PAINT2, r=0.045)
        with k.at(-0.72, 0.62, -0.02, rx=PI / 2):
            k.lathe([(0.02, 0), (0.17, 0.02), (0.205, 0.07), (0.205, 0.83), (0.17, 0.88), (0.02, 0.9)], 0, 0, 0, CHROME, seg=14)
        for z in (0.12, 0.60) if lod == 0 else ():
            with k.at(-0.72, 0.62, z, rx=PI / 2):
                k.lathe([(0.212, 0), (0.212, 0.05)], 0, 0, 0, RUBBER, seg=14, cap=False)
        if lod == 0:
            k.box(0.12, 0.03, 0.03, 0.935, 0.66, 0.42, CHROME, r=0.01)
    hazard_board(k, 1.94, 0.19, 0.95, z1 - 0.0, back=True)
    for sx in (-1, 1):
        lamp(k, sx * 0.76, 0.72, z1 + 0.02, 0.075, 0xff2418, 0.55, axis='-z', deep=0.04)
        if lod < 2:
            lamp(k, sx * 0.55, 0.72, z1 + 0.02, 0.055, 0xffa028, 0.45, axis='-z', deep=0.04)
    k.box(1.72, 0.20, 0.08, 0, 0.62, z1 + 0.06, RUBBER, r=0.03)
    if lod < 2:
        plate(k, 0, 0.66, z1 + 0.018, back=True)


def ramp(k, lod, L, H, bays):
    """a timber ramp: yellow with arrows on top, open trestles below"""
    th, SL = math.atan2(H, L), math.hypot(H, L)
    TIM = Mat(PAINTWOOD, 0xfff4e0, uvs=2)
    with k.at(0, H / 2, 0, rx=th):
        k.box(1.94, 0.09, SL, 0, -0.098, 0, OAK.but(grain='z'), r=0.02, cut=1.4)
        chevrons(k, 1.72, SL / 2 - 0.24, -SL / 2, 0.0, period=(1.05, 1.05, 2.0)[lod])
        # a steel lip to roll up on
        k.box(1.94, 0.03, 0.30, 0, -0.018, SL / 2 - 0.15, CHROME, r=0.01, skip='b')
        for sx in (-1, 1):
            k.box(0.11, 0.24, SL - 0.18, sx * 0.945, -0.15, -0.09, TIM.but(grain='z'), r=0.04, seg=2, cut=1.6)
            if lod == 0:
                for i in range(int(SL / 0.9)):
                    k.blob(0.024, sx * 1.0, -0.03, SL / 2 - 0.6 - i * 0.9, CHROME, sub=1, sc=(0.6, 1, 1))
    y = lambda z: H * (L / 2 - z) / L
    zs = [L / 2 - L * (i + 1) / (bays + 0.0) + 0.09 for i in range(bays)]
    zs = [z for z in zs if y(z) > 0.55]
    for i, z in enumerate(zs):
        h = y(z) - 0.17
        for sx in (-1, 1):
            k.box(0.13, h, 0.13, sx * 0.84, 0, z, OAK.but(grain='y'), r=0.022, skip='t')
            if lod == 0:
                k.box(0.22, 0.07, 0.24, sx * 0.84, 0, z, matt(0x8d8a84, TRIM), r=0.02, skip='b')
        k.box(1.72, 0.13, 0.10, 0, h - 0.18, z, OAK, r=0.02)
        if h > 1.0 and lod < 2:   # St Andrew's cross
            a = math.atan2(h - 0.45, 1.5)
            for q in (-1, 1):
                with k.at(0, (h - 0.2) / 2 + 0.02, z + q * 0.035, rz=q * a):
                    k.box(math.hypot(h - 0.45, 1.5), 0.09, 0.04, 0, -0.045, 0, OAK, r=0.012)
        if i and lod < 2:
            for sx in (-1, 1):   # slanting brace to the bay before
                k.tube([(sx * 0.84, 0.18, zs[i - 1] - 0.04), (sx * 0.84, h - 0.25, z + 0.05)], 0.038, OAK, seg=5)
    # stripes on the high edge, seen when coming the other way
    with k.at(0, H - 0.14, -L / 2 - 0.0, ry=PI):
        stripes(k, 1.8, 0.16, z=0.012, n=(None, 8, 6)[lod])


reg('ramp_bus', reach=2.0)(lambda k, lod: ramp(k, lod, 5.5, 3.0, 4))
reg('ramp_truck')(lambda k, lod: ramp(k, lod, 3.0, 1.15, 2))


# ---------------------------------------------------------------- things in the way
TIMW = Mat(PAINTWOOD, 0xfff4e0, uvs=2)


def fruit(k, x, y, z, w, d, col, n=9, r=0.085, seed=0):
    """a heap of round fruit filling w x d"""
    if k.lod == 2:
        k.blob(0.5, x, y - 0.02, z, matt(col, CLAY, angle=180), sc=(w, 0.3, d), sub=1)
        return
    n = n if k.lod == 0 else max(4, n // 2)
    r = r if k.lod == 0 else r * 1.35
    c = lin(col)
    for i in range(n):
        a = i * 2.4
        q = math.sqrt((i + 0.5) / n) * 0.42
        px, pz = math.cos(a) * q * w, math.sin(a) * q * d
        py = y + (0.42 - q) * r * 2.6
        if k.lod:
            k.blob(r, x + px, py, z + pz, matt(col, CLAY, angle=180), sub=1)
        else:   # only the upper part shows
            k.lathe([(r * 0.86, -r * 0.5), (r, 0.0), (r * 0.78, r * 0.62), (r * 0.36, r * 0.92), (0, r * 0.90)], x + px, py, z + pz, matt(col, CLAY, angle=180), seg=9)


def crate(k, x, y, z, ry=0.0, fill=0, w=0.90, h=0.55, d=0.72):
    """a slatted market crate; fill: the colour of the fruit in it, 0 = nailed shut"""
    with k.at(x, y, z, ry=ry):
        if k.lod == 2:
            k.box(w, h, d, 0, 0, 0, OAK, r=0, skip='b')
        else:
            k.box(w - 0.07, h - 0.05, d - 0.07, 0, 0.02, 0, Mat(WOOD, 0x4a3527), r=0, skip='bt')
            m = 3 if k.lod == 0 else 2
            sh = (h - 0.02) / m
            for i in range(m):
                sk = 'b' if i else ''
                for s in (-1, 1):
                    c = OAK.but(col=k.pick([0xffffff, 0xf2e2cc, 0xffeed8]))
                    k.box(w - 0.02, sh - 0.035, 0.028, 0, 0.018 + i * sh, s * (d / 2 - 0.014), c, r=0, skip='lr' + ('k' if s > 0 else 'f'))
                    k.box(0.028, sh - 0.035, d - 0.02, s * (w / 2 - 0.014), 0.018 + i * sh, 0, c.but(grain='z'), r=0, skip='fk' + ('l' if s > 0 else 'r'))
            for sx in (-1, 1):
                for sz in (-1, 1):
                    k.box(0.075, h, 0.075, sx * (w / 2 - 0.028), 0, sz * (d / 2 - 0.028), OAK.but(grain='y', col=0xe9cfae), r=0.014 if k.lod == 0 and sz > 0 else 0, skip='b' + ('l' if sx > 0 else 'r') + ('k' if sz > 0 else 'f'))
        if fill:
            k.grid(lambda u, v: ((u - 0.5) * (w - 0.06), h - 0.08, (0.5 - v) * (d - 0.06)), 1, 1, Mat(WICKER, 0xb99a70)) if k.lod < 2 else None
            fruit(k, 0, h - 0.05, 0, w - 0.1, d - 0.1, fill, n=11, r=0.095)
        elif k.lod < 2:
            for i in range(4 if k.lod == 0 else 2):
                q = 4 if k.lod == 0 else 2
                k.box(w - 0.10, 0.03, (d - 0.05) / q - 0.02, 0, h - 0.012, (i - (q - 1) / 2) * (d - 0.05) / q, OAK, r=0.008 if k.lod == 0 else 0, skip='b')


def cask(k, L, r, mat, hoops, seg=16, belly=0.12, band=None):
    """a barrel along +y from 0 to L; band: two colours to paint alternate staves with, round the middle"""
    seg = (seg, 12, 8)[k.lod]
    rad = lambda v: r * (1 - belly) + r * belly * (1 - (2 * v - 1) ** 2)
    nv = (6, 4, 2)[k.lod]
    k.grid(lambda u, v: (math.cos(u * TAU) * rad(v), v * L, -math.sin(u * TAU) * rad(v)), seg * (1 + k.lod), nv * (1 + k.lod), mat, uv=lambda u, v: (v * L / 1.6, round(u * seg) * 0.1328))
    if band:
        for i in range(seg):
            c = band[i % 2]
            a0, a1 = i / seg * TAU, (i + 1) / seg * TAU
            V = [(math.cos(a) * (rad(v) + 0.006), v * L, -math.sin(a) * (rad(v) + 0.006)) for v in (0.30, 0.5, 0.70) for a in (a0, a1)]
            k.add(V, [(0, 1, 3, 2), (2, 3, 5, 4)], matt(c, PAINTWOOD, uvs=2, angle=80))
    for v, w, c in hoops:
        a, b = v - w / L / 2, v + w / L / 2
        t = 0.018
        pr = [(rad(a) - 0.005, a * L), (rad(a) + t, a * L + 0.008), (rad(b) + t, b * L - 0.008), (rad(b) - 0.005, b * L)] if k.lod < 2 else [(rad(a) + t, a * L), (rad(b) + t, b * L)]
        k.lathe(pr, 0, 0, 0, c, seg=int(seg / (1, 0.6, 0.4)[k.lod]) + (1 if k.lod else 0), cap=False)
    for e in (0, 1):   # the heads, set in a little
        with k.at(0, e * L, 0, rx=0 if e else PI):
            r0 = rad(0)
            k.lathe([(r0, 0), (r0 - 0.03, 0.0), (r0 - 0.035, -0.035), (0, -0.035)] if k.lod < 2 else [(r0, 0), (0, 0)], 0, 0, 0, OAK, seg=int(seg / (1, 0.6, 0.4)[k.lod]))


def sack(k, x, y, z, w, h, d, col=0xd8c49a, ry=0.0, seed=1):
    """a tied sack"""
    with k.at(x, y, z, ry=ry, sc=(w, h, d)):
        k.lathe([(0.40, 0), (0.49, 0.10), (0.50, 0.34), (0.40, 0.56), (0.17, 0.70), (0.10, 0.75), (0.15, 0.86), (0.21, 1.0), (0.06, 0.92)] if k.lod == 0 else [(0.48, 0), (0.47, 0.4), (0.10, 0.75), (0.2, 1.0)], 0, 0, 0, Mat(CANVAS, col, angle=100, uvs=2), seg=11)
        if k.lod == 0:
            k.lathe([(0.12, 0.72), (0.145, 0.745), (0.12, 0.77)], 0, 0, 0, matt(0xb5562a, CANVAS), seg=8, cap=False)


@reg('barrier')
def barrier(k, lod):
    for s in (-1, 1):
        for q in (-1, 1):   # an A-frame at each end
            with k.at(s * 0.86, 0, q * 0.21, rx=-q * 0.24):
                k.box(0.085, 0.80, 0.055, 0, 0, 0, TIMW.but(grain='y'), r=0.014, skip='b')
                k.box(0.10, 0.12, 0.07, 0, 0, 0, gloss(RED), r=0.014, skip='b')
        k.box(0.07, 0.06, 0.40, s * 0.86, 0.22, 0, TIMW, r=0.012)
        lamp_top(k, s * 0.86, 0.76, 0, 0.085)
        if lod < 2:
            k.box(0.44, 0.13, 0.26, s * 0.56, 0, 0.0, Mat(CANVAS, 0xd8c49a, angle=80, uvs=2), r=0.055, seg=2, ry=0.12 * s, skip='b')
    for z in (1, -1):
        with k.at(0, 0, 0, ry=0 if z > 0 else PI):
            k.shape([rrect(0, 0.545, 2.1, 0.34, 0.06, nn(k))], 0.045, TIMW, bevel=0.014, z=0.142)
            stripes(k, 2.02, 0.27, y=0.545, z=0.146, n=(9, 9, 7)[lod], lean=0.8)
            if lod == 0:
                for sx in (-1, 1):
                        k.blob(0.024, sx * 0.86, 0.545, 0.15, CHROME, sub=1)
    k.box(1.98, 0.13, 0.05, 0, 0.16, 0.18, gloss(RED), r=0.016)


def lamp_top(k, x, y, z, r, col=0xffa51e):
    """a road-works lamp: a chrome foot and a glowing dome"""
    k.lathe([(r * 0.95, 0), (r * 1.1, r * 0.25), (r * 0.9, r * 0.55)], x, y, z, CHROME, seg=10, cap=False)
    k.lathe([(r * 0.88, r * 0.5), (r * 0.92, r * 1.0), (r * 0.66, r * 1.65), (0, r * 1.95)], x, y, z, gloss(col, glow=0.55), seg=10)


def arrow(k, x, y, w, h, z, mat):
    """a fat arrow head pointing down, with rounded shoulders"""
    t = h * 0.52
    p = [(0, -h / 2), (w / 2, h / 2 - t), (w / 2, h / 2), (0, h / 2 - (h - t)), (-w / 2, h / 2), (-w / 2, h / 2 - t)]
    k.shape([[(x + a, y + b) for a, b in p]], 0.02, mat, bevel=0.006, z=z)


def under_sign(k, lod, w, y0, y1, frame, rad):
    """the "duck under" board: stripes along the edge that hits you, yellow with white arrows pointing down above it. Same on both sides"""
    h, yc = y1 - y0, (y0 + y1) / 2
    for b in (0, 1):
        with k.at(ry=PI * b):
            n = nn(k, 4)
            k.shape([rrect(0, yc, w, h, rad, n), rrect(0, yc, w - 0.12, h - 0.12, rad * 0.7, n)], 0.075, frame, bevel=0.02, z=0.075)
            hb = 0.24
            k.box(w - 0.10, h - 0.10 - 2 * hb, 0.01, 0, y0 + 0.05 + hb, 0.047, matt(YEL, PAINTWOOD, uvs=2, glow=0.34), r=0, skip='klrtb', cut=0.3)
            for yy in (y0 + 0.05 + hb / 2, y1 - 0.05 - hb / 2):
                stripes(k, w - 0.11, hb, y=yy, z=0.054, n=(9, 9, 7)[lod], lean=0.8)
                if lod < 2:
                    e = yy + (hb / 2 if yy < yc else -hb / 2)
                    k.box(w - 0.13, 0.04, 0.03, 0, e - 0.02, 0.055, frame, r=0.01, skip='klr')
            if not b or lod < 2:
                for x in (-0.62, 0, 0.62):
                    arrow(k, x * w / 2.1, yc, 0.50, 0.50, 0.070, matt(WHITE, PAINTWOOD, uvs=2, glow=0.16))


@reg('bar')
def bar(k, lod):
    under_sign(k, lod, 2.14, 1.02, 2.38, TIMW, 0.12)
    for s in (-1, 1):
        x = s * 1.13
        # a cast foot, a striped post, a lamp on top
        k.lathe([(0.24, 0), (0.25, 0.05), (0.21, 0.10), (0.13, 0.14), (0.10, 0.22), (0.075, 0.27)], x, 0, 0, IRON.but(group='gloss'), seg=14, cap=False)
        for i in range(6):
            k.lathe([(0.062, 0), (0.062, 0.385)], x, 0.22 + i * 0.385, 0, gloss(RED if i % 2 == 0 else WHITE, glow=0.04), seg=10, cap=False)
        if lod < 2:
            for y in (1.20, 2.20):
                k.lathe([(0.066, 0), (0.09, 0.012), (0.09, 0.075), (0.066, 0.09)], x, y - 0.045, 0, CHROME, seg=10, cap=False)
        lamp_top(k, x, 2.51, 0, 0.095)


@reg('swing', ground=False)
def swing(k, lod):
    """hangs from a harbour crane: rope sling, hook block, wire"""
    under_sign(k, lod, 2.2, 1.03, 2.33, Mat(PAINTWOOD, 0x2f7fb5, uvs=2), 0.16)
    HEMP = Mat(CANVAS, 0xd9b985, uvs=0.5)
    for s in (-1, 1):
        k.tube([(s * 0.86, 2.30, 0), (s * 0.84, 2.46, 0), (s * 0.05, 3.62, 0)], 0.026, HEMP, seg=6)
        if lod < 2:
            k.lathe([(0.05, -0.02), (0.075, 0.03), (0.05, 0.09)], s * 0.86, 2.31, 0, CHROME, seg=8, cap=False)
    k.tube([(math.sin(a) * 0.085, 3.70 - math.cos(a) * 0.085, 0) for a in np.linspace(-2.6, 2.6, 9)], 0.022, CHROME, seg=5)
    with k.at(0, 3.90, -0.075, rx=PI / 2):   # the block: a red cheek with a brass wheel
        k.lathe([(0.02, -0.0), (0.15, 0.0), (0.17, 0.03), (0.17, 0.12), (0.15, 0.15), (0.02, 0.15)], 0, 0, 0, gloss(RED), seg=14)
        k.lathe([(0.06, 0.15), (0.05, 0.175), (0, 0.18)], 0, 0, 0, BRASS, seg=10)
    k.tube([(0, 4.04, 0), (0, 7.2, 0)], 0.014, IRON, seg=4)


@reg('drawlip', lods=3)
def drawlip(k, lod):
    """one lane of a drawbridge's lip; three stand side by side, so it runs through at both ends"""
    k.box(2.4, 0.56, 0.62, 0, 0, -0.02, OAK, r=0, skip='blr')
    for i in range(5 if lod == 0 else 0):   # planks on top, a hair apart
        k.box(2.396, 0.045, 0.112, 0, 0.56, -0.27 + i * 0.122, OAK.but(col=[0xffffff, 0xeedcc4, 0xfff2de][i % 3]), r=0.012, skip='blr')
    if lod:
        k.box(2.4, 0.045, 0.62, 0, 0.56, -0.02, OAK, r=0, skip='blr')
    # a rounded red nosing with rivets, a striped face, an iron foot
    k.sweep([(-0.10, 0.075), (0.0, 0.082), (0.045, 0.055), (0.052, 0.0), (0.03, -0.055), (0.0, -0.065)] if lod == 0 else [(-0.10, 0.075), (0.045, 0.06), (0.03, -0.06)], [(-1.2, 0.54, 0.30), (1.2, 0.54, 0.30)], gloss(RED), flip=True)
    stripes(k, 2.4, 0.33, y=0.31, z=0.302, n=8, lean=0.8)
    k.box(2.4, 0.13, 0.05, 0, 0, 0.30, IRON, r=0.015, skip='blr')
    if lod == 0:
        for i in range(8):
            for y, z, m in ((0.575, 0.345, BRASS), (0.07, 0.326, CHROME)):
                k.blob(0.02, -1.05 + i * 0.3, y, z, m, sub=1)
        for s in (-1, 1):   # lifting rings
            k.tube([(s * 0.72 + math.cos(a) * 0.075, 0.33 + math.sin(a) * 0.075, 0.325) for a in np.linspace(0, TAU, 11)], 0.014, IRON, seg=5)


def crates(k, lod, L):
    for c in L:
        crate(k, *c)
    hazard = 1.84
    for b in (0, 1):
        with k.at(0, 0.30, 0, ry=PI * b):
            k.box(hazard, 0.17, 0.035, 0, -0.085, 0.812, TIMW, r=0.012, skip='k')
            stripes(k, hazard - 0.03, 0.14, z=0.8315, n=8, lean=0.8)


@reg('pile_a')
def crates_a(k, lod):
    crates(k, lod, [(-0.46, 0, 0.38, 0.05), (0.46, 0, 0.37, -0.04), (-0.46, 0, -0.38, -0.03), (0.46, 0, -0.37, 0.05), (-0.36, 0.565, 0.16, 0.18, 0xf08a24), (0.44, 0.565, -0.22, -0.22, 0), (0.33, 1.13, -0.20, 0.30, 0xe2402f)])
    sack(k, 0.52, 0.56, 0.42, 0.50, 0.56, 0.46, ry=0.3)
    if lod < 2:   # a lifebuoy leans on the stack
        with k.at(-0.44, 1.38, -0.30, rx=-0.32, ry=0.25):
            n = 16 if lod == 0 else 8
            for i in range(4):
                k.tube([(math.cos(a) * 0.255, math.sin(a) * 0.255, 0) for a in np.linspace(i * PI / 2 - PI / 4, i * PI / 2 + PI / 4, n // 4 + 1)], 0.085, gloss(WHITE if i % 2 else 0xf0503c), seg=7)


@reg('pile_b')
def crates_b(k, lod):
    crates(k, lod, [(-0.46, 0, 0.38, -0.05), (-0.46, 0, -0.38, 0.05), (0.47, 0, -0.38, -0.06), (0.34, 0.565, -0.30, 0.20, 0x7fb53c), (-0.42, 0.565, 0.22, -0.12, 0xf5c83a), (-0.38, 1.13, 0.10, 0.3, 0x8f3f8f)])
    with k.at(0.46, 0, 0.36):
        cask(k, 0.92, 0.40, OAK, ((0.10, 0.06, IRON), (0.30, 0.05, IRON), (0.70, 0.05, IRON), (0.90, 0.06, IRON)))
    if lod < 2:
        fruit(k, 0.46, 0.90, 0.36, 0.62, 0.62, 0xf08a24, n=8, r=0.10)
    sack(k, -0.44, 0.56, -0.50, 0.56, 0.62, 0.44, ry=-0.2)


@reg('stall')
def stall(k, lod):
    """a fruit seller's barrow under a striped canopy"""
    BLUE = Mat(PAINTWOOD, 0x1f8a93, uvs=2)
    k.box(1.72, 0.56, 1.50, 0, 0.34, 0, BLUE, r=0.05, skip='b')
    if lod < 2:
        for b in (0, 1):
            with k.at(ry=PI * b):
                for i in range(3):   # panels
                    k.shape([rrect((i - 1) * 0.55, 0.62, 0.48, 0.36, 0.06, 2), rrect((i - 1) * 0.55, 0.62, 0.38, 0.26, 0.04, 2)], 0.03, CREAMP, bevel=0.01, z=0.775)
    for s in (-1, 1):   # spoked wheels
        with k.at(s * 0.87, 0.40, 0, rz=-s * PI / 2):
            sg = 18
            k.lathe([(0.40, -0.035), (0.40, 0.035), (0.335, 0.04), (0.325, 0.0)], 0, 0, 0, gloss(0xd9534a), seg=sg, cap=False)
            if lod < 2:
                for i in range(8 if lod == 0 else 5):
                    with k.at(0, 0, 0, ry=i / (8 if lod == 0 else 5) * TAU):
                        k.box(0.035, 0.028, 0.29, 0, -0.014, 0.19, CREAMP, r=0)
            k.lathe([(0.085, -0.03), (0.08, 0.05), (0.045, 0.075), (0, 0.08)], 0, 0, 0, BRASS, seg=10)
    k.box(1.88, 0.07, 1.68, 0, 0.90, 0, OAK, r=0.025)
    if lod < 2:
        for b in (0, 1):
            with k.at(0, 0.80, 0, ry=PI * b):
                k.box(1.80, 0.14, 0.03, 0, -0.03, 0.842, TIMW, r=0.01, skip='k')
                stripes(k, 1.76, 0.11, y=0.04, z=0.859, n=8, lean=0.8)
    # fruit on both long sides, stepped up to the middle
    cols = [0xf08a24, 0xe2402f, 0x7fb53c, 0xf5c83a, 0x8f3f8f, 0xf08a24]
    for b in (0, 1):
        for i in range(3):
            x = (i - 1) * 0.60
            with k.at(x if not b else -x, 0.95, 0.50 if not b else -0.50, ry=PI * b, rx=0.0):
                with k.at(0, 0.10, 0, rx=0.30):
                    k.box(0.56, 0.16, 0.56, 0, -0.06, 0, Mat(WICKER, 0xffffff), r=0.02, skip='b')
                    fruit(k, 0, 0.11, 0, 0.52, 0.52, cols[(i + b * 4) % 6], n=9 if not b else 6, r=0.10)
    # posts and canopy: canvas over a bowed frame, scalloped front and back
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.lathe([(0.028, 0), (0.040, 0.10), (0.026, 0.16), (0.026, 0.94)] if lod < 2 else [(0.03, 0), (0.03, 0.94)], sx * 0.86, 0.94, sz * 0.76, TIMW, seg=7, cap=False)
    n = (9, 9, 5)[lod]
    w, D, y0, y1 = 2.14, 0.98, 1.86, 2.24
    sw = w / n
    for i in range(n):
        a = -w / 2 + i * sw
        m = Mat(CANVAS, 0xe8402f if i % 2 == 0 else 0xfff6e4)

        def f(u, v, a=a):
            q = 2 * v - 1
            return (a + u * sw, y0 + (y1 - y0) * (1 - abs(q) ** 2.1) - 0.02 * math.cos((a + u * sw) / w * 4 * PI) * 0, (1 - 2 * v) * D)
        k.grid(f, 1, 8, m, uv=lambda u, v: (u * sw / 0.8, v * 2.6), both=lod < 2)
        for s in (-1, 1):
            ns = (6, 3, 2)[lod]
            V = [(a, y0, s * D), (a + sw, y0, s * D)] + [(a + sw / 2 + math.cos(j / ns * PI) * sw / 2, y0 - 0.12 - math.sin(j / ns * PI) * 0.09, s * (D + 0.015)) for j in range(ns + 1)]
            F = list(range(len(V)))
            for ff in (F[::s], F[::-s]) if lod < 2 else (F[::-s],):
                k.add(V, [ff], m, sway=[0, 0] + [0.3] * (ns + 1), uv=[(p[0], p[1]) for p in V])
    for s in (-1, 1):
        k.tube([(-w / 2, y0, s * D), (w / 2, y0, s * D)], 0.02, WHITEW, seg=5)


@reg('barrel', ground=False)
def barrel(k, lod):
    """rolls down the lane: lies along x, turns about the origin; red and white staves show it turning"""
    with k.at(-0.78, 0, 0, rz=-PI / 2):
        H_ = gloss(RED)
        cask(k, 1.56, 0.385, OAK, ((0.06, 0.09, H_), (0.27, 0.07, H_), (0.73, 0.07, H_), (0.94, 0.09, H_)), seg=18, belly=0.16, band=(RED, WHITE))
        for e in (-1, 1):   # a painted star on each head
            with k.at(0, 0.78 + e * 0.75, 0, rx=-e * PI / 2):
                k.shape([[(math.cos(i / 10 * TAU) * (0.21 if i % 2 == 0 else 0.095), math.sin(i / 10 * TAU) * (0.21 if i % 2 == 0 else 0.095)) for i in range(10)]], 0.012, matt(WHITE, PAINTWOOD), z=0.008)


# ---------------------------------------------------------------- free forms
def spline(t, ts, vs):
    """a smooth curve through (ts, vs), at t"""
    ts, vs = np.asarray(ts, float), np.asarray(vs, float)
    m = np.gradient(vs, ts)
    i = int(np.clip(np.searchsorted(ts, t) - 1, 0, len(ts) - 2))
    h = ts[i + 1] - ts[i]
    s = min(1, max(0, (t - ts[i]) / h))
    return (2 * s ** 3 - 3 * s ** 2 + 1) * vs[i] + (s ** 3 - 2 * s * s + s) * h * m[i] + (3 * s * s - 2 * s ** 3) * vs[i + 1] + (s ** 3 - s * s) * h * m[i + 1]


def loft(k, st, mat, nu=12, nv=14, e=1.0, lo=0.0, hi=1.0, a0=0.0, a1=TAU, fat=1.0, off=0.0, col=None):
    """a skin over rings strung along z. st: [(z, y, half width, half height)] from back to front; e < 1: squarer rings; lo, hi, a0, a1: only a part of it"""
    A = np.array(st, float)
    T = np.concatenate([[0], np.cumsum(np.maximum(1e-3, np.linalg.norm(np.diff(A[:, [0, 2, 3]], axis=0), axis=1)))])
    T /= T[-1]

    def f(u, v):
        t = lo + (hi - lo) * v
        z, y, w, h = (spline(t, T, A[:, i]) for i in range(4))
        a = a0 + (a1 - a0) * u
        c, s = math.cos(a), math.sin(a)
        g = lambda q: math.copysign(abs(q) ** e, q)
        return (g(c) * (max(0, w) * fat + off), y + g(s) * (max(0, h) * fat + off), z)
    k.grid(f, nu, nv, mat.but(angle=180), uv=lambda u, v: (u, v), col=col)
    return f


def star(k, r, z, mat, d=0.03, r2=0.45, n=5, back=False):
    with k.at(ry=PI if back else 0):
        V = [(0, 0, z + d)] + [(math.cos(i / n * PI + PI / 2) * (r if i % 2 == 0 else r * r2), math.sin(i / n * PI + PI / 2) * (r if i % 2 == 0 else r * r2), z) for i in range(2 * n)]
        k.add(V, [(0, 1 + i, 1 + (i + 1) % (2 * n)) for i in range(2 * n)], mat.but(angle=5))


@reg('gull', ground=False)
def gull(k, lod):
    """swoops at the runner, beak first (+Z)"""
    B_ = [(-0.56, 1.60, 0.02, 0.012), (-0.42, 1.60, 0.10, 0.05), (-0.20, 1.575, 0.205, 0.155), (0.06, 1.565, 0.265, 0.225), (0.30, 1.60, 0.235, 0.215), (0.45, 1.68, 0.18, 0.18), (0.58, 1.745, 0.182, 0.182), (0.70, 1.76, 0.155, 0.155), (0.785, 1.755, 0.085, 0.085), (0.805, 1.75, 0.0, 0.0)]
    W_, G_, INK = gloss(0xffffff), matt(0x8fa3b4), matt(0x2b323a)
    loft(k, B_, W_.but(group='town'), 14, 18)
    # beak: yellow, hooked, a little open smile line; eyes
    loft(k, [(0.75, 1.735, 0.07, 0.062), (0.86, 1.73, 0.052, 0.05), (0.95, 1.715, 0.032, 0.04), (1.0, 1.685, 0.008, 0.012)], gloss(0xffa51e), 8, 6)
    for s in (-1, 1):
        k.blob(0.047, s * 0.128, 1.80, 0.685, gloss(0x15191d, angle=180), sub=2, sc=(0.6, 1.1, 0.9))
        if lod == 0:
            k.blob(0.015, s * 0.150, 1.822, 0.705, gloss(0xffffff, glow=0.3), sub=1)
            k.tube([(s * 0.10, 1.880, 0.735), (s * 0.145, 1.868, 0.68), (s * 0.155, 1.845, 0.635)], 0.011, INK, seg=4)   # a stern brow
        # wings: thick at the shoulder, bent at the wrist, three dark fingers at the tip
        def wing(u, v, top, s=s):
            x = 0.12 + 1.0 * u
            y = 1.66 + 0.34 * math.sin(min(1, u / 0.62) * PI / 2) * (1 - 0.0) - 0.30 * max(0, u - 0.5) ** 1.5
            c0 = 0.24 + 0.10 * math.sin(u * PI) - 0.34 * max(0, u - 0.45) ** 1.2          # leading edge
            ch = 0.54 * (1 - 0.25 * u) * (1 - max(0, u - 0.84) / 0.16 * 0.55)
            sc_ = 0.045 * abs(math.sin(u * 9 * PI)) * v ** 3 * (0.4 + u)
            z = c0 - ch * v - sc_
            th = 0.095 * (1 - u) ** 0.7 + 0.022
            return (s * x, y + (th if top else -th * 0.5) * max(0.0, math.sin(PI * v ** 0.6)) ** 0.7 - 0.05 * v * v, z)
        nu, nv = (18, 6) if lod == 0 else (18, 6)
        ink = lambda u, v: np.array([0.05, 0.06, 0.08]) if u > 0.80 else np.array([0.28, 0.37, 0.46]) if v > 0.12 and u > 0.08 else np.array([1.0, 1.0, 1.0])
        up = (lambda u, v: wing(u, v, True)) if s > 0 else (lambda u, v: wing(1 - u, v, True))
        dn = (lambda u, v: wing(1 - u, v, False)) if s > 0 else (lambda u, v: wing(u, v, False))
        k.grid(up, nu, nv, matt(0xffffff, angle=180), col=ink if s > 0 else (lambda u, v: ink(1 - u, v)))
        k.grid(dn, nu, nv, matt(0xf4f7f9, angle=180), col=(lambda u, v: ink(1 - u, 0)) if s > 0 else (lambda u, v: ink(u, 0)))
        # feet tucked under the tail
        if lod == 0:
            k.tube([(s * 0.08, 1.44, -0.12), (s * 0.075, 1.43, -0.30), (s * 0.07, 1.45, -0.40)], [0.016, 0.014, 0.03], matt(0xffa51e), seg=5)
    # tail fan
    k.grid(lambda u, v: ((1 - 2 * u) * (0.05 + 0.17 * v), 1.615 - 0.02 * v + 0.012 * math.cos(u * 6 * PI), -0.40 - 0.34 * v + 0.05 * (1 - 2 * u) ** 2 * v), 6, 2, matt(0xffffff), both=True)
    # the red neckerchief: in the way
    loft(k, B_, gloss(RED).but(group='town'), 14, 3, lo=0.655, hi=0.735, fat=1.03, off=0.016)
    for s in (-1, 1):
        k.grid(lambda u, v: (s * (0.03 + 0.10 * v) + (u - 0.5) * 0.12 * (0.3 + v), 1.475 - 0.10 * v, 0.44 - 0.12 * v), 1, 2, matt(RED), both=True, sway=lambda u, v: v * 0.35)


@reg('fish', ground=False, reach=0.4)
def fish(k, lod):
    """a treat for the cat: swims toward +X"""
    with k.at(ry=PI / 2):
        S = [(-0.47, 0.0, 0.02, 0.05), (-0.36, 0.0, 0.05, 0.10), (-0.14, 0.0, 0.125, 0.235), (0.10, 0.0, 0.155, 0.285), (0.30, -0.005, 0.135, 0.235), (0.42, -0.015, 0.085, 0.13), (0.47, -0.02, 0.0, 0.0)]
        fc = lambda u, v: (np.array([1.0, 0.97, 0.88]) if math.sin(u * TAU) < -0.45 else np.array([0.10, 0.46, 0.80]) if math.sin(u * TAU) > 0.55 else np.array([0.13, 0.52, 0.86])) if v < 0.72 else np.array([1.0, 0.62, 0.16]) if math.sin(u * TAU) > -0.3 else np.array([1.0, 0.92, 0.72])
        loft(k, S, gloss(0xffffff, glow=0.05), 16, 16, col=fc)
        # scales: rows of little raised arcs
        fin = gloss(0xff9a2e, glow=0.12, angle=70)
        tail_ = [(-0.40, 0.0), (-0.56, 0.15), (-0.74, 0.27), (-0.76, 0.17), (-0.68, 0.0), (-0.76, -0.17), (-0.74, -0.27), (-0.56, -0.15)]
        with k.at(ry=-PI / 2):
            k.shape([tail_], 0.05, fin, bevel=0.018, z=0.025, skip_back=False)
            k.shape([[(-0.20, 0.17), (0.16, 0.25), (0.10, 0.37), (-0.04, 0.43), (-0.20, 0.37), (-0.26, 0.25)]], 0.045, fin, bevel=0.016, z=0.0225, skip_back=False)
            k.shape([[(-0.16, -0.19), (-0.22, -0.34), (-0.08, -0.33), (0.04, -0.24)]], 0.04, fin, bevel=0.014, z=0.02, skip_back=False)
        for s in (-1, 1):
            with k.at(s * 0.14, -0.05, 0.0, ry=s * 0.5, rz=s * 0.5):
                with k.at(ry=-PI / 2):
                    k.shape([[(0.06, 0.05), (-0.10, 0.07), (-0.17, 0.0), (-0.10, -0.07), (0.05, -0.05)]], 0.03, fin, bevel=0.01, z=0.015, skip_back=False)
            k.blob(0.062, s * 0.092, 0.055, 0.29, matt(0xffffff, angle=180), sub=2, sc=(0.55, 1, 1))
            k.blob(0.036, s * 0.116, 0.058, 0.305, gloss(0x15191d, angle=180), sub=2, sc=(0.55, 1, 1))
            if lod == 0:
                k.blob(0.012, s * 0.134, 0.074, 0.318, matt(0xffffff, glow=0.4), sub=1)
                k.tube([(s * 0.04, -0.075, 0.445), (s * 0.085, -0.085, 0.395), (s * 0.115, -0.06, 0.345)], 0.01, matt(0xb5562a), seg=4)


def shoe(k, lod, body, sole, toe, high):
    """a trainer, heel at -Z, toe at +Z, standing on y = 0"""
    S = [(-0.40, 0.10, 0.02, 0.03), (-0.385, 0.13, 0.115, 0.10), (-0.26, 0.155, 0.150, 0.15), (-0.06, 0.15, 0.140, 0.15), (0.12, 0.125, 0.155, 0.125), (0.28, 0.10, 0.165, 0.105), (0.39, 0.085, 0.12, 0.08), (0.435, 0.075, 0.0, 0.0)]
    loft(k, S, body, 12, 12, e=0.85)
    # a thick soft sole with a coloured line, and a toe cap
    M_ = [(-0.425, 0.0, 0.0, 0.05), (-0.40, 0.0, 0.125, 0.06), (-0.22, 0.0, 0.158, 0.062), (-0.05, 0.0, 0.150, 0.062), (0.14, 0.0, 0.172, 0.062), (0.30, 0.004, 0.180, 0.064), (0.42, 0.012, 0.125, 0.062), (0.465, 0.016, 0.0, 0.05)]
    loft(k, M_, sole, 12, 11, e=0.45)
    loft(k, M_, body, 3, 11, e=0.45, off=0.005, a0=-0.16, a1=0.16)
    loft(k, M_, body, 3, 11, e=0.45, off=0.005, a0=PI - 0.16, a1=PI + 0.16)
    loft(k, S, toe, 10, 4, e=0.85, lo=0.80, hi=1.0, a0=-0.1, a1=PI + 0.1, off=0.012)
    # ankle with a padded collar, tongue, laces
    k.lathe([(0.135, 0.18), (0.128, 0.24), (0.122, high - 0.02), (0.128, high)], 0, 0, -0.215, body.but(angle=60), seg=14, cap=False, squash=1.25)
    k.lathe([(0.125, high - 0.03), (0.152, high), (0.150, high + 0.035), (0.115, high + 0.05), (0.095, high + 0.02), (0.0, high - 0.02)], 0, 0, -0.215, sole.but(angle=70), seg=14, cap=False, squash=1.25)
    k.box(0.15, 0.03, 0.25, 0, high * 0.60 + 0.05, -0.02, sole, r=0.013, rx=0.95)
    for i in range(4 if lod == 0 else 2):
        z = 0.0 + i * (0.058 if lod == 0 else 0.12)
        t = float(np.interp(z, [-0.06, 0.12, 0.28], [0.305, 0.252, 0.207]))
        k.tube([(-0.098, t - 0.045, z - 0.012), (-0.05, t - 0.002, z), (0.05, t - 0.002, z), (0.098, t - 0.045, z - 0.012)], 0.014, sole, seg=5)


def helix(k, r, y0, y1, turns, t, mat, x=0, z=0, n=12):
    k.tube([(x + math.cos(i / n * TAU) * r, y0 + (y1 - y0) * i / (n * turns), z + math.sin(i / n * TAU) * r) for i in range(int(n * turns) + 1)], t, mat, seg=6)


@reg('superjump', ground=False, reach=0.4, lods=2)
def superjump(k, lod):
    G, C = gloss(0x35c456, glow=0.05), matt(0xfff8ec, PLASTER, uvs=4)
    with k.at(0, -0.06, 0):
        shoe(k, lod, G, C, C, 0.42)
        for z in (-0.23, 0.22):
            helix(k, 0.105, -0.36, -0.06, 2.5, 0.022, gloss(0xffc531, glow=0.10), z=z, n=10)
            k.lathe([(0.10, -0.40), (0.135, -0.39), (0.135, -0.37), (0.10, -0.355)], 0, 0, z, G, seg=14)
        for s in (-1, 1):   # little wings on the heel
            for i, (L, a) in enumerate(((0.34, 0.95), (0.27, 0.55), (0.19, 0.15))):
                with k.at(s * 0.155, 0.20 + 0.055 * (2 - i), -0.24, ry=s * -0.35, rx=a - 0.2):
                    k.blob(0.5, s * 0.012, 0.0, -L * 0.42, matt(0xffffff, PLASTER, angle=180, glow=0.08), sc=(0.05, 0.115, L), sub=2)


@reg('boost', ground=False, reach=0.4, lods=2)
def boost(k, lod):
    R_, C = gloss(0xf4502e, glow=0.05), matt(0xfff8ec, PLASTER, uvs=4)
    with k.at(0, -0.10, 0):
        shoe(k, lod, R_, C, C, 0.44)
        k.box(0.17, 0.09, 0.66, 0, -0.13, 0.0, CHROME, r=0.03)
        for z in (-0.24, 0.24):
            for s in (-1, 1):
                with k.at(s * 0.075, -0.20, z, rz=-s * PI / 2):
                    k.lathe([(0.085, -0.03), (0.115, 0.0), (0.115, 0.055), (0.085, 0.085), (0.045, 0.08), (0, 0.09)], 0, 0, 0, gloss(0xffc531, angle=50), seg=12)
        # a rocket strapped to the outside
        with k.at(0.265, 0.10, -0.06):
            with k.at(rx=PI / 2):
                k.lathe([(0.055, -0.27), (0.085, -0.20), (0.098, 0.0), (0.090, 0.16)], 0, 0, 0, gloss(0xf3f6f8, angle=60), seg=12, cap=False)
                k.lathe([(0.092, 0.15), (0.075, 0.25), (0.040, 0.33), (0, 0.37)], 0, 0, 0, R_.but(angle=60), seg=12)
                k.lathe([(0.10, 0.12), (0.104, 0.135), (0.104, 0.155), (0.09, 0.17)], 0, 0, 0, gloss(0xffc531), seg=12, cap=False)
                k.lathe([(0.0, -0.58), (0.045, -0.46), (0.07, -0.34), (0.045, -0.26)], 0, 0, 0, matt(0xff9a1e, glow=0.9, angle=180), seg=9, cap=False)
                k.lathe([(0.0, -0.46), (0.024, -0.40), (0.05, -0.30), (0.03, -0.26)], 0, 0, 0, matt(0xfff3a0, glow=1.0, angle=180), seg=7, cap=False) if False else None
            for a in range(3):
                with k.at(rz=a * TAU / 3 + PI / 2):
                    with k.at(ry=PI / 2):
                        k.shape([[(0.06, 0.07), (0.26, 0.07), (0.32, 0.17), (0.24, 0.17)]], 0.02, R_, bevel=0.006, z=0.01, skip_back=False)


@reg('magnet', ground=False, reach=0.4, lods=2)
def magnet(k, lod):
    n = 14 if lod == 0 else 8
    U = [(0.27, -0.22, 0)] + [(math.cos(a) * 0.27, 0.06 + math.sin(a) * 0.27, 0) for a in np.linspace(0, PI, n)] + [(-0.27, -0.22, 0)]
    # a squarish horseshoe with soft edges
    V, F, sg = [], [], 12
    P = [np.array(p) for p in U]
    for i, p in enumerate(P):
        t = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]
        t /= np.linalg.norm(t)
        o = np.array([-t[1], t[0], 0])
        for j in range(sg):
            c, s = math.cos(j / sg * TAU), math.sin(j / sg * TAU)
            g = lambda q: math.copysign(abs(q) ** 0.62, q)
            V.append(p + o * g(c) * 0.118 + np.array([0, 0, 1]) * g(s) * 0.118)
    for i in range(len(P) - 1):
        for j in range(sg):
            a, b = i * sg + j, i * sg + (j + 1) % sg
            F.append((a, b, b + sg, a + sg))
    k.add(V, F, gloss(0xf0342c, glow=0.05, angle=60))
    for s in (-1, 1):
        k.box(0.25, 0.20, 0.25, s * 0.27, -0.415, 0, Mat(GLASS, 0xdfe7ec, group='gloss', glow=0.06, angle=60), r=0.05, seg=2)
        k.box(0.268, 0.045, 0.268, s * 0.27, -0.235, 0, gloss(0xffb014, angle=60), r=0.02)
        if lod == 0:   # it pulls: two small arcs of force at each pole
            pass


@reg('shield', ground=False, reach=0.4, lods=2)
def shield(k, lod):
    half = [(0.0, 0.40), (0.11, 0.355), (0.25, 0.345), (0.365, 0.385), (0.40, 0.30), (0.405, 0.12), (0.375, -0.06), (0.31, -0.22), (0.20, -0.36), (0.08, -0.465), (0.0, -0.51)]
    c_ = [spline(i / 40, np.linspace(0, 1, len(half) * 2 - 1), [p[0] for p in half + [(-x, y) for x, y in half[-2::-1]]]) for i in range(40)]
    d_ = [spline(i / 40, np.linspace(0, 1, len(half) * 2 - 1), [p[1] for p in half + [(-x, y) for x, y in half[-2::-1]]]) for i in range(40)]
    ol = lambda g: [(x * g, (y + 0.05) * g - 0.05) for x, y in zip(c_[::-1], d_[::-1])][::1 if lod == 0 else 2]
    for b in (0, 1):
        with k.at(ry=PI * b):
            k.shape([ol(1.0), ol(0.82)], 0.07, gloss(0xfff6e2), bevel=0.024, z=0.07)
            o = ol(0.86)
            rg = 4 if lod == 0 else 2
            V, F, n = [(0, 0, 0.115)], [], len(o)
            for q in range(1, rg + 1):
                t = q / rg
                V += [(x * t, y * t, 0.115 - 0.08 * t ** 2.2) for x, y in o]
            F += [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
            for q in range(rg - 1):
                a, c = 1 + q * n, 1 + (q + 1) * n
                F += [(a + i, c + i, c + (i + 1) % n, a + (i + 1) % n) for i in range(n)]
            k.add(V, F, gloss(0x1a86e6, glow=0.05, angle=180))
            star(k, 0.235, 0.092, matt(0xffb81c, glow=0.18), d=0.062, r2=0.5)


@reg('flight', ground=False, reach=0.4, lods=2)
def flight(k, lod):
    for x, y, z, c, s in ((-0.23, 0.17, 0.02, 0xff4b45, 1.0), (0.23, 0.22, 0.05, 0xffc531, 1.0), (0.0, 0.46, -0.07, 0x3fa9ee, 1.06)):
        lean = -x * 0.7
        with k.at(x, y, z, rz=lean, sc=s):
            k.lathe([(0.022, -0.318), (0.052, -0.335), (0.03, -0.30), (0.10, -0.215), (0.185, -0.10), (0.228, 0.03), (0.215, 0.14), (0.145, 0.232), (0.06, 0.272), (0, 0.28)] if lod == 0 else [(0.03, -0.32), (0.14, -0.17), (0.228, 0.03), (0.17, 0.2), (0, 0.28)], 0, 0, 0, gloss(c, glow=0.07, angle=100), seg=16)
        kx, ky = x + math.sin(lean) * 0.33 * s, y - math.cos(lean) * 0.33 * s
        k.tube([(kx, ky, z), (kx * 0.55, ky - 0.18, z * 0.6), (0, -0.42, 0)], 0.009, matt(0xfff8ec), seg=4)
    k.tube([(0, -0.42, 0), (0.015, -0.52, 0.01), (-0.01, -0.62, 0)], 0.011, matt(0xfff8ec), seg=4)
    bow(k, 0, -0.42, 0, 0.13, matt(0xff5a8a, CANVAS))


def bow(k, x, y, z, s, mat, loops=2):
    """a ribbon bow: fat loops of ribbon, two tails and a knot"""
    for b in range(loops):
        a0 = b * TAU / loops
        with k.at(x, y, z, ry=a0):
            def f(u, v):
                a = u * TAU
                q = 0.5 - 0.5 * math.cos(a)
                return (s * 1.35 * q, s * (0.55 * math.sin(a) * (0.35 + 0.65 * q) + 0.35 * q), s * (0.75 * (v - 0.5)) * (0.35 + 0.85 * q))
            k.grid(f, 12, 2, mat.but(angle=180), both=True)
    k.blob(s * 0.30, x, y + s * 0.04, z, mat.but(angle=180), sub=2, sc=(1, 0.85, 1.1))


@reg('gift', ground=False, reach=0.5, lods=2)
def gift(k, lod):
    P_, R_ = gloss(0xff4f86, angle=60), Mat(CANVAS, 0xffc531, glow=0.20, angle=60)
    k.box(0.62, 0.46, 0.62, 0, -0.32, 0, P_, r=0.05, seg=2)
    k.box(0.70, 0.17, 0.70, 0, 0.12, 0, gloss(0xff78a4, angle=60), r=0.045, seg=2)
    if lod == 0:
        k.box(0.66, 0.02, 0.66, 0, 0.105, 0, gloss(0xd93a6e), r=0.008)
    for ry in (0, PI / 2):
        with k.at(ry=ry):
            for m, w in ((R_, 0.15),):
                P = [(0, -0.322, 0.0), (0, -0.322, 0.26), (0, -0.28, 0.316), (0, 0.11, 0.316), (0, 0.12, 0.35), (0, 0.16, 0.358), (0, 0.26, 0.356), (0, 0.296, 0.31), (0, 0.297, 0.0)]
                for s in (1, -1):
                    V = [(sx * w / 2 * 1, y, z * s) for (_, y, z) in P for sx in (-1, 1)]
                    F = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2)[::s] for i in range(len(P) - 1)]
                    k.add(V, F, m)
    with k.at(0, 0.32, 0, ry=PI / 4):
        bow(k, 0, 0, 0, 0.20, R_, loops=4)
    if lod == 0:   # dots on the paper
        for b in range(4):
            with k.at(ry=b * PI / 2):
                for x, y in ((-0.2, -0.05), (0.2, -0.05), (-0.2, -0.22), (0.2, -0.22)):
                    k.add([(x + math.cos(i / 8 * TAU) * 0.036, y + math.sin(i / 8 * TAU) * 0.036, 0.314) for i in range(8)], [tuple(range(8))], gloss(0xffe3ee))


@reg('sticker', ground=False, reach=0.4, lods=2)
def sticker(k, lod):
    """a collector's card: the kitty on one side, the harbour regatta on the other, a gold rim and a star in the corner"""
    n = nn(k, 4)
    for b, pic in ((0, 11), (1, 9)):
        with k.at(ry=PI * b):
            k.shape([rrect(0, 0, 0.72, 0.88, 0.10, n), rrect(0, 0.05, 0.56, 0.62, 0.05, n)], 0.035, gloss(0xffb014, glow=0.10), bevel=0.012, z=0.035)
            k.shape([rrect(0, 0.05, 0.60, 0.66, 0.06, n)], 0.004, matt(0xfff8ea), z=0.012)
            with k.at(0, 0.05, 0):
                art(k, pic, 0.55, 0.61, 0.016, glow=0.12)
            k.shape([rrect(0, -0.345, 0.46, 0.085, 0.04, n)], 0.014, gloss(0x1aa39a), bevel=0.005, z=0.046)
            for x in (-0.12, 0, 0.12):
                with k.at(x, -0.345, 0):
                    star(k, 0.036, 0.047, matt(0xffffff, glow=0.35), d=0.012)


def text(s, size, res):
    """the outlines of a word in the round font, centred: a list of loops"""
    global _font
    if '_font' not in globals():
        _font = bpy.data.fonts.load('/System/Library/Fonts/Supplemental/Arial Rounded Bold.ttf')
    cu = bpy.data.curves.new('t', 'FONT')
    cu.body, cu.font, cu.size, cu.align_x, cu.align_y, cu.resolution_u = s, _font, size, 'CENTER', 'CENTER', res
    return cu


def letters(k, s, size, depth, mat, x=0, y=0, z=0, bevel=0.012, fat=0.012):
    """raised rounded letters, standing on z, facing +Z"""
    cu = text(s, size, (2, 1, 1)[k.lod])
    bevel = bevel if k.lod == 0 else 0
    cu.extrude, cu.bevel_depth, cu.bevel_resolution, cu.offset = max(1e-4, depth / 2 - bevel), bevel, 0, fat - bevel
    ob = bpy.data.objects.new('t', cu)
    b = bmesh.new()
    b.from_mesh(ob.to_mesh())
    ob.to_mesh_clear()
    bpy.data.objects.remove(ob)
    bpy.data.curves.remove(cu)
    bmesh.ops.remove_doubles(b, verts=b.verts[:], dist=1e-5)
    b.normal_update()
    bmesh.ops.delete(b, geom=[f for f in b.faces if f.normal.z < -0.9], context='FACES')
    bmesh.ops.dissolve_limit(b, angle_limit=0.02, verts=b.verts[:], edges=b.edges[:])
    xs, ys = [v.co.x for v in b.verts], [v.co.y for v in b.verts]
    o = Vector((x - (min(xs) + max(xs)) / 2, y - (min(ys) + max(ys)) / 2, z + depth / 2))
    for v in b.verts:
        v.co += o
    k.bm(b, mat)


@reg('x2', ground=False, reach=0.4, lods=2)
def x2(k, lod):
    """a medal: a gold rosette round purple enamel, x2 in raised cream on both sides"""
    n = 12
    GOLD = gloss(0xffb014, glow=0.12)
    m = 4 if lod == 0 else 2
    ol = [(math.cos(a) * r, math.sin(a) * r) for i in range(n * m) for a in (i / (n * m) * TAU,) for r in (0.435 + 0.028 * abs(math.cos(i / m * PI)),)]
    for b in (0, 1):
        with k.at(ry=PI * b):
            k.shape([ol, [(math.cos(i / 24 * TAU) * 0.355, math.sin(i / 24 * TAU) * 0.355) for i in range(24)]], 0.06, GOLD, bevel=0.022, z=0.06)
            with k.at(rx=PI / 2):
                k.lathe([(0.358, 0.022), (0.33, 0.036), (0.20, 0.050), (0, 0.055)], 0, 0, 0, gloss(0x8a4fd0, glow=0.10, angle=80), seg=24)
            letters(k, 'x2', 0.50, 0.05, matt(0xfff6da, glow=0.30), z=0.040, y=0.0)


@reg('letter', ground=False, reach=0.4, lods=2)
def letter_tile(k, lod):
    """the tile a letter of the hero's name stands on: teal enamel in a fat gold frame"""
    n = nn(k, 4)
    for b in (0, 1):
        with k.at(ry=PI * b):
            k.shape([rrect(0, 0, 0.88, 0.88, 0.17, n), rrect(0, 0, 0.70, 0.70, 0.10, n)], 0.085, gloss(0xffb014, glow=0.12), bevel=0.028, z=0.085)
            k.shape([rrect(0, 0, 0.74, 0.74, 0.12, n)], 0.01, gloss(0x0c958d, glow=0.05), z=0.066)
            if lod == 0:
                for sx in (-1, 1):
                    for sy in (-1, 1):
                        k.blob(0.024, sx * 0.375, sy * 0.375, 0.083, CHROME, sub=1)


def glyph(c):
    def f(k, lod):
        for b in (0, 1):
            with k.at(ry=PI * b):
                letters(k, c, 0.66, 0.06, matt(0xfff6da, glow=0.34), z=0.064)
    return f


for c_ in 'ABCDEFGHIJKLMNOPQRSTUVWXYZ':
    reg('glyph_' + c_.lower(), ground=False, reach=0.1, lods=2)(glyph(c_))


@reg('gem', ground=False, reach=0.05, lods=2)
def gem(k, lod):
    """a cut stone, point down: table, crown, girdle, pavilion, every facet flat"""
    n = 8
    ring = lambda r, y, o: [(math.cos((i + o) / n * TAU) * r, y, math.sin((i + o) / n * TAU) * r) for i in range(n)]
    R_ = [ring(0.17, 0.27, 0.5), ring(0.26, 0.19, 0.0), ring(0.325, 0.08, 0.5), ring(0.325, 0.045, 0.5), ring(0.19, -0.17, 0.0)]
    V = [p for r in R_ for p in r] + [(0, -0.42, 0)]
    q = lambda r, i: r * n + i % n
    tab, crown, pav = [tuple(q(0, i) for i in range(n))[::-1]], [], []
    for i in range(n):
        crown += [(q(0, i - 1), q(0, i), q(1, i)), (q(1, i), q(0, i), q(1, i + 1)), (q(1, i), q(1, i + 1), q(2, i)), (q(1, i), q(2, i), q(2, i - 1))]
        pav += [(q(2, i), q(2, i + 1), q(3, i + 1), q(3, i)), (q(3, i - 1), q(3, i), q(4, i)), (q(3, i), q(4, i + 1), q(4, i)), (q(4, i), q(4, i + 1), 5 * n)]
    b = bmesh.new()
    vs = [b.verts.new(p) for p in V]
    cs = {}
    for g, fs in ((0, tab), (1, crown), (2, pav)):
        for f in fs:
            cs[b.faces.new([vs[i] for i in f])] = g
    bmesh.ops.recalc_face_normals(b, faces=b.faces[:])
    b.verts.index_update()
    for g, gl in ((0, 0.62), (1, 0.40), (2, 0.26)):
        fs = [f for f in b.faces if cs[f] == g]
        for j in range(2 if g else 1):   # alternate facets catch the light differently
            k.add(V, [[v.index for v in f.verts] for f in fs[j::2 if g else 1]], Mat(GLASS, (0xffffff, 0xe2e2e2)[j], 1, group='town', angle=1, glow=gl * (1, 0.6)[j]))
    b.free()


@reg('coin', ground=False, reach=0.12)
def coin(k, lod):
    """stands upright, faces +Z and -Z; pickups.js draws it with its own gold"""
    r = 0.293
    with k.at(rx=PI / 2):
        pr = [(0.205, -0.024), (0.236, -0.050), (r, -0.026), (r, 0.026), (0.236, 0.050), (0.205, 0.024)] if lod == 0 else [(0.2, -0.026), (0.25, -0.05), (r, 0), (0.25, 0.05), (0.2, 0.026)] if lod == 1 else [(r, -0.04), (r, 0.04)]
        sg = (20, 18, 24)[lod]
        k.lathe([(0, pr[0][1])] + pr + [(0, pr[-1][1])], 0, 0, 0, Mat(METAL, 0xffffff, angle=50), seg=sg, cap=False)
    if lod < 2:
        for b in (0, 1):
            with k.at(ry=PI * b):   # a paw: one big pad, three toes
                for x, y, a, h in ((0, -0.055, 0.092, 0.078), (-0.095, 0.045, 0.040, 0.050), (0, 0.092, 0.042, 0.054), (0.095, 0.045, 0.040, 0.050)):
                    s = 8 if a > 0.05 else 6
                    if lod:
                        s = 5
                    V = [(x + math.cos(i / s * TAU) * a, y + math.sin(i / s * TAU) * h, 0.022) for i in range(s)] + [(x + math.cos(i / s * TAU) * a * 0.62, y + math.sin(i / s * TAU) * h * 0.62, 0.044) for i in range(s)] + [(x, y, 0.046)]
                    F = [(i, (i + 1) % s, s + (i + 1) % s, s + i) for i in range(s)] + [(s + i, s + (i + 1) % s, 2 * s) for i in range(s)]
                    k.add(V, F if lod == 0 else [(i, (i + 1) % s, 2 * s) for i in range(s)], Mat(METAL, 0xffffff, angle=80))


if __name__ == '__main__':
    av = sys.argv[sys.argv.index('--') + 1:]
    build(A, av[0], av[1].split(',') if len(av) > 1 else None)
