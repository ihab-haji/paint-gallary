"""Kitty Chase: the modelling kit for the town, its props and vehicles (runs inside Blender).
An asset is a function build(k, lod) that adds parts to a Kit; export() turns every asset into named meshes of one GLB.

Units are metres, axes are three.js': +Y up, fronts face +Z. Every vertex carries what the game's one shared material needs:
  uv        world-scaled texture coordinates (tile sizes in TILE), so texel density is even everywhere
  color     rgb = paint (square root of linear), a = ambient occlusion, ray-traced here against the asset and the ground
  _MAT      layer (which texture), tint (0 none, 1 the instance's main colour, 2 its accent colour), sway 0..255, glow 0..255
Parts are grouped by material: 'town' (texture arrays), 'leaf' (alpha-tested foliage atlas), 'ground', or any other name for special ones."""
import bpy, bmesh, json, math, struct
import numpy as np
from mathutils import Matrix, Vector, Euler, noise as mnoise
from mathutils.bvhtree import BVHTree

PLASTER, STONE, ROOF, WOOD, PAINTWOOD, METAL, CANVAS, TRIM, ROCK, PALMBARK, CLAY, WICKER, HEDGE, SOIL, GLASS, ART = range(16)
TILE = [2.6, 2.4, 2.0, 1.6, 1.2, 1.0, 0.8, 2.0, 3.0, 1.0, 1.0, 0.5, 1.0, 0.8, 1.5, 1.0]
SETTS, FLAGS, DECK, SAND, GRASS, OLDFLAGS, LINE = range(7)
GTILE = [2.4, 3.2, 2.4, 3.0, 2.4, 3.2, 1.0]
PI, TAU = math.pi, math.pi * 2


def lin(hexv):
    c = np.array([(hexv >> 16) & 255, (hexv >> 8) & 255, hexv & 255], float) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


class Mat:
    """layer, colour, and how the texture lies: grain = the local axis the texture's u runs along, uvs = extra scale (2 = twice as big)"""
    def __init__(s, layer, col=0xffffff, tint=0, glow=0.0, grain=None, uvs=1.0, sway=0.0, group='town', angle=42):
        s.layer, s.col, s.tint, s.glow, s.grain, s.uvs, s.sway, s.group, s.angle = layer, col, tint, glow, grain, uvs, sway, group, angle

    def but(s, **kw):
        m = Mat(s.layer, s.col, s.tint, s.glow, s.grain, s.uvs, s.sway, s.group, s.angle)
        for a, b in kw.items():
            setattr(m, a, b)
        return m


class Kit:
    def __init__(s, lod=0, seed=1):
        s.lod, s.parts, s.stack, s.m = lod, [], [], Matrix.Identity(4)
        s.rng = np.random.default_rng(seed)

    # ---- transforms: with k.at(x, y, z, ry=...): ...
    def at(s, x=0, y=0, z=0, ry=0, rx=0, rz=0, sc=1):
        k = s

        class Ctx:
            def __enter__(c):
                k.stack.append(k.m.copy())
                S = Matrix.Diagonal((*(sc if hasattr(sc, '__len__') else (sc, sc, sc)), 1))
                k.m = k.m @ Matrix.Translation((x, y, z)) @ Euler((rx, ry, rz), 'YXZ').to_matrix().to_4x4() @ S
                return k

            def __exit__(c, *a):
                k.m = k.stack.pop()
        return Ctx()

    def r(s, a, b):
        return float(s.rng.uniform(a, b))

    def pick(s, a):
        return a[int(s.rng.integers(0, len(a)))]

    # ---- raw geometry in, one part
    def add(s, V, F, mat, uv=None, nor=None, col=None, sway=None):
        """V (n,3), F polygons; uv: per vertex (n,2) in tiles, or None for box projection; nor: per-vertex normals to use as they are;
        col: per-vertex multiplier (n,) or (n,3); sway: per-vertex 0..1"""
        V = np.asarray(V, float).reshape(-1, 3)
        if not len(F):
            return
        me = bpy.data.meshes.new('p')
        me.from_pydata(V.tolist(), [], [list(map(int, f)) for f in F])
        me.calc_loop_triangles()
        T = np.empty(len(me.loop_triangles) * 3, np.int32)
        me.loop_triangles.foreach_get('vertices', T)
        T = T.reshape(-1, 3)
        bpy.data.meshes.remove(me)
        a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
        n = np.cross(b - a, c - a)
        area = np.linalg.norm(n, axis=1)
        ok = area > 1e-10
        T, n, area = T[ok], n[ok], area[ok]
        n = n / area[:, None]
        if uv is None:
            tile = (GTILE if mat.group == 'ground' else TILE)[mat.layer] * mat.uvs
            ax = np.abs(n).argmax(1)
            off = s.rng.uniform(0, 1, 2)
            U = np.empty((len(T), 3, 2))
            P = V[T]
            pu = np.where((ax == 0)[:, None], -P[..., 2] * np.sign(n[:, 0:1]), np.where((ax == 1)[:, None], P[..., 0], P[..., 0] * np.sign(n[:, 2:3])))
            pv = np.where((ax == 1)[:, None], P[..., 2] * np.where(n[:, 1:2] < 0, -1, 1), -P[..., 1])
            if mat.grain == 'y':        # turn the texture so its u runs up the part
                sw = ax != 1
                pu, pv = np.where(sw[:, None], -pv, pu), np.where(sw[:, None], pu, pv)
            elif mat.grain == 'z':
                sw = ax == 1
                pu, pv = np.where(sw[:, None], pv, pu), np.where(sw[:, None], -pu, pv)
            U[..., 0], U[..., 1] = pu / tile + off[0], pv / tile + off[1]
            uvc = U
        else:
            uvc = np.asarray(uv, float).reshape(-1, 2)[T]
        if len(uvc) and mat.group != 'leaf' and mat.layer != ART:   # keep coordinates small: they are stored in 16 bits
            uvc = uvc - np.round((uvc.reshape(-1, 2).min(0) + uvc.reshape(-1, 2).max(0)) / 2)
            big = np.abs(uvc).max()
            if big > 30:
                uvc = uvc * (30 / big)
        M = np.array(s.m)
        W = V @ M[:3, :3].T + M[:3, 3]
        if np.linalg.det(M[:3, :3]) < 0:
            T, uvc = T[:, ::-1], uvc[:, ::-1]
        if nor is not None:
            N = np.asarray(nor, float) @ np.linalg.inv(M[:3, :3])
            N /= np.linalg.norm(N, axis=1)[:, None] + 1e-9
            nc = N[T]
        else:
            nc = corner_normals(W, T, mat.angle)
        one = np.ones(len(V))
        cv = lin(mat.col)[None, :] * (np.ones((len(V), 3)) if col is None else (np.asarray(col, float)[:, None] if np.ndim(col) == 1 else np.asarray(col, float)))
        sv = one * mat.sway if sway is None else np.asarray(sway, float)
        s.parts.append(dict(P=W[T], N=nc, U=uvc, C=cv[T], S=sv[T], layer=mat.layer, tint=mat.tint, glow=mat.glow, group=mat.group, card=nor is not None))

    def bm(s, bm, mat, **kw):
        bm.verts.index_update()
        V = [v.co[:] for v in bm.verts]
        F = [[v.index for v in f.verts] for f in bm.faces]
        bm.free()
        s.add(V, F, mat, **kw)

    # ---- shapes (all placed by their bottom centre unless said otherwise)
    def box(s, w, h, d, x, y, z, mat, r=0.02, seg=2, rx=0, ry=0, rz=0, skip='', cut=0, taper=1.0):
        """rounded box. skip: faces never seen, of 'l r b t k f' (k = back). cut: slice into cells this big, for smooth occlusion"""
        if rx or ry or rz:
            with s.at(x, y, z, ry, rx, rz):
                return s.box(w, h, d, 0, 0, 0, mat, r, seg, skip=skip, cut=cut, taper=taper)
        b = bmesh.new()
        bmesh.ops.create_cube(b, size=1)
        for v in b.verts:
            k = taper if v.co.y > 0 else 1
            v.co = Vector((v.co.x * w * k, (v.co.y + 0.5) * h, v.co.z * d * k))
        r = min(r, min(w, h, d) * 0.45)
        kill = [f for f in b.faces if any((c == 'l' and f.normal.x < -0.7) or (c == 'r' and f.normal.x > 0.7) or (c == 'b' and f.normal.y < -0.7) or (c == 't' and f.normal.y > 0.7) or (c == 'k' and f.normal.z < -0.7) or (c == 'f' and f.normal.z > 0.7) for c in skip)] if skip else []
        b.normal_update()
        kill = [f for f in b.faces if any((c == 'l' and f.normal.x < -0.7) or (c == 'r' and f.normal.x > 0.7) or (c == 'b' and f.normal.y < -0.7) or (c == 't' and f.normal.y > 0.7) or (c == 'k' and f.normal.z < -0.7) or (c == 'f' and f.normal.z > 0.7) for c in skip)]
        if kill:
            bmesh.ops.delete(b, geom=kill, context='FACES')
        if s.lod == 0 and r > 0.004:
            es = [e for e in b.edges if len(e.link_faces) == 2]
            bmesh.ops.bevel(b, geom=es, offset=r, segments=seg if r > 0.03 else 1, profile=0.5, affect='EDGES', clamp_overlap=True)
        if cut and s.lod < 2:
            for i, L, o in ((0, w, -w / 2), (1, h, 0), (2, d, -d / 2)):
                n = int(L / (cut * (1 + s.lod)))
                for j in range(1, n):
                    p, q = Vector((0, 0, 0)), Vector((0, 0, 0))
                    p[i], q[i] = o + L * j / n, 1
                    bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], plane_co=p, plane_no=q)
        for v in b.verts:
            v.co += Vector((x, y, z))
        s.bm(b, mat)

    def shape(s, loops, depth, mat, bevel=0.0, x=0, y=0, z=0, cut=0, skip_back=True, res=6):
        """a flat outline (first loop) with holes (the others), extruded from z - depth to z, edges rounded; for walls, arches, signs"""
        cu = bpy.data.curves.new('c', 'CURVE')
        cu.dimensions, cu.fill_mode = '2D', 'BOTH'
        bevel = bevel if s.lod == 0 else 0
        cu.extrude, cu.bevel_depth, cu.bevel_resolution, cu.offset = max(1e-4, depth / 2 - bevel), bevel, 0 if bevel < 0.03 else 1, -bevel
        for lp in loops:
            sp = cu.splines.new('POLY')
            sp.points.add(len(lp) - 1)
            for i, p in enumerate(lp):
                sp.points[i].co = (p[0], p[1], 0, 1)
            sp.use_cyclic_u = True
        ob = bpy.data.objects.new('c', cu)
        me = ob.to_mesh()
        b = bmesh.new()
        b.from_mesh(me)
        ob.to_mesh_clear()
        bpy.data.objects.remove(ob)
        bpy.data.curves.remove(cu)
        bmesh.ops.remove_doubles(b, verts=b.verts[:], dist=1e-5)
        bmesh.ops.recalc_face_normals(b, faces=b.faces[:])
        if skip_back:
            bmesh.ops.delete(b, geom=[f for f in b.faces if f.normal.z < -0.9 and f.calc_center_median().z < -depth / 2 + 1e-3], context='FACES')
        bmesh.ops.dissolve_limit(b, angle_limit=0.01, verts=b.verts[:], edges=b.edges[:])
        if cut and s.lod < 2:
            c = cut * (1 + s.lod)
            xs = [p[0] for p in loops[0]]
            ys = [p[1] for p in loops[0]]
            for i, lo, hi in ((0, min(xs), max(xs)), (1, min(ys), max(ys))):
                n = int((hi - lo) / c)
                for j in range(1, n):
                    p, q = Vector((0, 0, 0)), Vector((0, 0, 0))
                    p[i], q[i] = lo + (hi - lo) * j / n, 1
                    bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], plane_co=p, plane_no=q)
        for v in b.verts:
            v.co += Vector((x, y, z - depth / 2))
        s.bm(b, mat)

    def lathe(s, prof, x, y, z, mat, seg=14, cap=True, sway=None, arc=TAU, a0=0.0, squash=1.0):
        """prof: [(radius, height)] from the bottom up; sharp corners come out sharp, curves smooth"""
        if s.lod:
            seg = max(5, int(seg * (0.6 if s.lod == 1 else 0.4)))
            if s.lod == 2 and len(prof) > 5:
                prof = [prof[0]] + prof[1:-1][::2] + [prof[-1]]
        full = abs(arc - TAU) < 1e-6
        n = seg if full else seg + 1
        V, F, U = [], [], []
        acc = 0
        m = len(prof)
        cols = seg + 1
        tile = TILE[mat.layer] * mat.uvs
        rm = max(p[0] for p in prof)
        for j, (r, h) in enumerate(prof):
            if j:
                acc += math.hypot(r - prof[j - 1][0], h - prof[j - 1][1])
            for i in range(cols):
                a = a0 + arc * i / seg
                V.append((x + math.cos(a) * r, y + h, z + math.sin(a) * r * squash))
                U.append((max(1, round(arc * rm / tile)) * i / seg if full else arc * rm / tile * i / seg, -acc / tile))
        for j in range(m - 1):
            for i in range(seg):
                a, b = j * cols + i, (j + 1) * cols + i
                F.append((a, b, b + 1, a + 1))
        k = len(V)
        if cap and prof[-1][0] > 1e-4:
            V.append((x, y + prof[-1][1], z))
            U.append((0.5, 0.5))
            F += [(k, (m - 1) * cols + i + 1, (m - 1) * cols + i) for i in range(seg)]
        s.add(V, F, mat, uv=U, sway=None if sway is None else [sway(v[1]) for v in V])

    def tube(s, path, r, mat, seg=6, sway=None, caps=False):
        """a round bar along a path; r: number or list"""
        seg = seg if s.lod == 0 else max(3, seg // 2 + (1 if s.lod == 1 else 0))
        P = [Vector(p) for p in path]
        if s.lod and len(P) > 4:
            P2 = P[::1 + s.lod]
            r = r if not hasattr(r, '__len__') else list(r)[::1 + s.lod]
            if P2[-1] != P[-1]:
                P2.append(P[-1])
                if hasattr(r, '__len__'):
                    r = list(r) + [r[-1]]
            P = P2
        n = len(P)
        R = [r] * n if not hasattr(r, '__len__') else list(r) + [r[-1]] * (n - len(r))
        t0 = (P[1] - P[0]).normalized()
        up = Vector((0, 1, 0)) if abs(t0.y) < 0.9 else Vector((1, 0, 0))
        nn = t0.cross(up).normalized()
        V, F, U, acc = [], [], [], 0
        tile = TILE[mat.layer] * mat.uvs
        for j in range(n):
            t = ((P[min(n - 1, j + 1)] - P[max(0, j - 1)])).normalized()
            nn = (nn - t * nn.dot(t)).normalized()
            bn = t.cross(nn)
            if j:
                acc += (P[j] - P[j - 1]).length
            for i in range(seg + 1):
                a = i / seg * TAU
                V.append(P[j] + (nn * math.cos(a) + bn * math.sin(a)) * R[j])
                U.append((max(1, round(TAU * R[0] / tile)) * i / seg, -acc / tile) if mat.grain != 'x' else (acc / tile, TAU * R[0] / tile * i / seg))
        for j in range(n - 1):
            for i in range(seg):
                a, b = j * (seg + 1) + i, (j + 1) * (seg + 1) + i
                F.append((a, a + 1, b + 1, b))
        if caps:
            F.append([i for i in range(seg)][::-1])
            F.append([(n - 1) * (seg + 1) + i for i in range(seg)])
        s.add(V, F, mat, uv=U, sway=None if sway is None else [sway(Vector(v)) for v in V])

    def sweep(s, prof, path, mat, closed=False, up=(0, 1, 0), flip=False):
        """a moulding: a 2D profile (outward, up) carried along a level path with mitred corners"""
        P = [Vector(p) for p in path]
        n = len(P)
        up = Vector(up)
        V, F, U = [], [], []
        L, acc = [0], 0
        for q in range(1, len(prof)):
            L.append(L[-1] + math.hypot(prof[q][0] - prof[q - 1][0], prof[q][1] - prof[q - 1][1]))
        tile = TILE[mat.layer] * mat.uvs
        cnt = n + 1 if closed else n
        for j in range(cnt):
            jj = j % n
            a = P[jj] - P[jj - 1] if (closed or jj > 0) else P[1] - P[0]
            b = P[(jj + 1) % n] - P[jj] if (closed or jj < n - 1) else a
            a, b = a.normalized(), b.normalized()
            na, nb = a.cross(up), b.cross(up)
            o = (na + nb)
            o = o / max(0.3, o.dot(na)) if o.length > 1e-6 else na
            if j:
                acc += (P[jj] - P[(j - 1) % n]).length
            for q, (ou, h) in enumerate(prof):
                V.append(P[jj] + o * (ou * (-1 if flip else 1)) + up * h)
                U.append((acc / tile, -L[q] / tile))
        m = len(prof)
        for j in range(cnt - 1):
            for q in range(m - 1):
                a, b = j * m + q, (j + 1) * m + q
                F.append((a, a + 1, b + 1, b) if flip else (a, b, b + 1, a + 1))
        s.add(V, F, mat, uv=U)

    def grid(s, fn, nu, nv, mat, both=False, uv=None, sway=None, col=None, nor=None):
        """a sheet: fn(u, v) -> (x, y, z), u and v 0..1. both: visible from both sides (a second, flipped layer)"""
        if s.lod:
            nu, nv = max(1, nu // (1 + s.lod)), max(1, nv // (1 + s.lod))
        V, U, W, C, NN, F = [], [], [], [], [], []
        for j in range(nv + 1):
            for i in range(nu + 1):
                u, v = i / nu, j / nv
                V.append(fn(u, v))
                U.append(uv(u, v) if uv else (u, v))
                if sway:
                    W.append(sway(u, v))
                if col:
                    C.append(col(u, v))
                if nor:
                    NN.append(nor(u, v))
        for j in range(nv):
            for i in range(nu):
                a = j * (nu + 1) + i
                F.append((a, a + 1, a + nu + 2, a + nu + 1))
        s.add(V, F, mat, uv=U, sway=W or None, col=np.array(C) if C else None, nor=NN or None)
        if both:
            s.add(V, [f[::-1] for f in F], mat, uv=U, sway=W or None, col=np.array(C) if C else None, nor=[(-np.array(q)) for q in NN] if NN else None)

    def blob(s, rad, x, y, z, mat, sc=(1, 1, 1), sub=2, rough=0.0, freq=1.0, flat=None, seed=0, col=None):
        """an organic lump: an icosphere pushed about by noise. flat: cut off below this height"""
        b = bmesh.new()
        bmesh.ops.create_icosphere(b, subdivisions=max(1, sub - s.lod), radius=1)
        for v in b.verts:
            d = v.co.normalized()
            k = 1 + rough * mnoise.fractal(d * freq + Vector((seed * 7.3, seed * 3.1, 0)), 1.0, 2.0, 3)
            p = Vector((d.x * rad * sc[0], d.y * rad * sc[1], d.z * rad * sc[2])) * k
            if flat is not None and p.y < flat:
                p.y = flat
            v.co = p + Vector((x, y, z))
        s.bm(b, mat)

    def cards(s, items, mat, centre, cell, wob=0.35, uvrect=None):
        """foliage: square cards [(x, y, z, size, tilt seed)]; their normals point away from centre, so a crown is lit like one soft volume.
        cell: index of the picture in the leaf atlas (4 across, 4 down)"""
        V, F, U, N, W, C = [], [], [], [], [], []
        cx = Vector(centre)
        for (x, y, z, sz) in items:
            p = Vector((x, y, z))
            d = (p - cx)
            d = d.normalized() if d.length > 1e-4 else Vector((0, 1, 0))
            f = (d + Vector(s.rng.normal(0, wob, 3))).normalized()
            t = f.cross(Vector((0, 1, 0)) if abs(f.y) < 0.95 else Vector((1, 0, 0))).normalized()
            b = f.cross(t)
            a = s.r(0, TAU)
            t, b = t * math.cos(a) + b * math.sin(a), b * math.cos(a) - t * math.sin(a)
            c = cell if np.isscalar(cell) else s.pick(cell)
            u0, v0 = (c % 4) / 4, (c // 4) / 4
            i = len(V)
            dark = s.r(0.88, 1.08)
            for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                q = p + (t * su + b * sv) * sz * 0.5 - f * (0.12 * sz if su * sv else 0)
                V.append(q)
                U.append((u0 + (su + 1) / 8 * 0.93 + 0.00875, v0 + (1 - sv) / 8 * 0.93 + 0.00875))
                nn = ((q - cx).normalized() * 0.8 + f * 0.35)
                N.append(nn)
                W.append(0.25 + 0.2 * abs(su * sv))
                C.append(dark)
            F.append((i, i + 1, i + 2, i + 3))
        s.add(V, F, mat, uv=U, nor=N, sway=W, col=np.array(C))


def corner_normals(P, T, angle):
    """area-weighted normals, smoothed across edges flatter than 'angle' degrees: big faces stay flat, bevels carry the highlight"""
    q = np.round(P / 1e-5).astype(np.int64)
    _, vid = np.unique(q, axis=0, return_inverse=True)
    vid = vid.reshape(-1)
    TT = vid[T]
    a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
    fn = np.cross(b - a, c - a)
    ar = np.linalg.norm(fn, axis=1) + 1e-12
    fu = fn / ar[:, None]
    nt = len(T)
    cv = TT.reshape(-1)
    cf = np.repeat(np.arange(nt), 3)
    order = np.argsort(cv, kind='stable')
    cvs, cfs = cv[order], cf[order]
    start = np.searchsorted(cvs, np.arange(cvs.max() + 1), 'left')
    cnt = np.searchsorted(cvs, np.arange(cvs.max() + 1), 'right') - start
    n1 = cnt[cv]
    src = np.repeat(np.arange(len(cv)), n1)
    offs = np.arange(len(src)) - np.repeat(np.cumsum(n1) - n1, n1)
    oth = cfs[start[cv][src] + offs]
    me = cf[src]
    ok = (fu[me] * fu[oth]).sum(1) > math.cos(math.radians(angle))
    out = np.zeros((len(cv), 3))
    np.add.at(out, src[ok], fn[oth[ok]])
    out /= np.linalg.norm(out, axis=1)[:, None] + 1e-12
    return out.reshape(nt, 3, 3)


_dirs = None


def bake_ao(P, N, tris, ground=True, rays=40, reach=1.6, strength=1.0):
    """cosine-weighted ambient occlusion at points P with normals N against triangles tris (m, 3, 3)"""
    global _dirs
    if _dirs is None:
        i = np.arange(rays) + 0.5
        ph, th = np.arccos(np.sqrt(1 - i / rays)), PI * (1 + 5 ** 0.5) * i
        _dirs = np.stack([np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)], 1)
    V = tris.reshape(-1, 3)
    if ground:
        lo, hi = V.min(0), V.max(0)
        g = 3.0
        k = len(V)
        V = np.concatenate([V, [[lo[0] - g, 0, lo[2] - g], [hi[0] + g, 0, lo[2] - g], [hi[0] + g, 0, hi[2] + g], [lo[0] - g, 0, hi[2] + g]]])
        extra = [(k, k + 2, k + 1), (k, k + 3, k + 2)]
    else:
        extra = []
    F = np.arange(len(tris) * 3).reshape(-1, 3).tolist() + extra
    bvh = BVHTree.FromPolygons(V.tolist(), F)
    out = np.ones(len(P))
    for i in range(len(P)):
        n = Vector(N[i])
        t = n.cross(Vector((0, 1, 0)) if abs(n.y) < 0.9 else Vector((1, 0, 0))).normalized()
        b = n.cross(t)
        o = Vector(P[i]) + n * 0.012
        s = 0.0
        for d in _dirs:
            h = bvh.ray_cast(o, t * d[0] + b * d[1] + n * d[2], reach)
            if h[0] is not None:
                s += (1 - (h[3] / reach) ** 0.7)
        out[i] = 1 - strength * s / len(_dirs)
    return np.clip(out, 0.08, 1) ** 1.15


def pack(k, ao=True, ground=True, reach=1.6):
    """the Kit's parts -> {group: arrays}, with shared vertices merged"""
    out = {}
    if not k.parts:
        return out
    solid = [p['P'] for p in k.parts if not p['card']]
    allt = np.concatenate(solid if solid else [p['P'] for p in k.parts])
    for g in sorted({p['group'] for p in k.parts}):
        ps = [p for p in k.parts if p['group'] == g]
        P = np.concatenate([p['P'].reshape(-1, 3) for p in ps])
        N = np.concatenate([p['N'].reshape(-1, 3) for p in ps])
        U = np.concatenate([p['U'].reshape(-1, 2) for p in ps])
        C = np.concatenate([p['C'].reshape(-1, 3) for p in ps])
        S = np.concatenate([p['S'].reshape(-1) for p in ps])
        X = np.concatenate([np.tile([p['layer'], p['tint'], p['glow']], (p['P'].shape[0] * 3, 1)) for p in ps]).astype(float)
        col = np.round(np.sqrt(np.clip(C, 0, 1)) * 255)
        mat = np.stack([X[:, 0], X[:, 1], np.round(np.clip(S, 0, 1) * 255), np.round(np.clip(X[:, 2], 0, 1) * 255)], 1)
        key = np.concatenate([np.round(P * 1e4), np.round(N * 100), np.round(U * 2e3), col, mat], 1).astype(np.int64)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        inv = inv.reshape(-1)
        P, N, U, col, mat = P[first], N[first], U[first], col[first], mat[first]
        if ao:
            kpn = np.concatenate([np.round(P * 200), np.round(N * 8)], 1).astype(np.int64)
            _, f2, i2 = np.unique(kpn, axis=0, return_index=True, return_inverse=True)
            a = bake_ao(P[f2], N[f2], allt, ground, reach=reach)[i2.reshape(-1)]
        else:
            a = np.ones(len(P))
        out[g] = dict(P=P.astype(np.float32), N=N.astype(np.float32), U=U.astype(np.float32), C=np.concatenate([col, np.round(a * 255)[:, None]], 1).astype(np.uint8), M=mat.astype(np.uint8), I=inv.astype(np.uint32))
    return out


def write_glb(path, assets):
    """assets: {node name: {group: arrays}} -> a plain GLB (tools/pack/pack.mjs compresses it)"""
    js = dict(asset=dict(version='2.0', generator='Kitty Chase kit'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[], buffers=[{}], materials=[])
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
    for name, groups in assets.items():
        prims = []
        for g, d in groups.items():
            if g not in mats:
                mats[g] = len(mats)
                js['materials'].append(dict(name=g, doubleSided=False))
            prims.append(dict(material=mats[g], indices=acc(d['I'], 'SCALAR', 5125, 34963), attributes=dict(
                POSITION=acc(d['P'], 'VEC3', 5126, 34962, mm=True), NORMAL=acc(d['N'], 'VEC3', 5126, 34962), TEXCOORD_0=acc(d['U'], 'VEC2', 5126, 34962),
                COLOR_0=acc(d['C'], 'VEC4', 5121, 34962, norm=True), _MAT=acc(d['M'], 'VEC4', 5121, 34962))))
        js['meshes'].append(dict(name=name, primitives=prims))
        js['nodes'].append(dict(name=name, mesh=len(js['meshes']) - 1))
        js['scenes'][0]['nodes'].append(len(js['nodes']) - 1)
    while len(blob) % 4:
        blob.append(0)
    js['buffers'][0]['byteLength'] = len(blob)
    j = json.dumps(js, separators=(',', ':')).encode()
    j += b' ' * (-len(j) % 4)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(blob)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))


def build(assets, path, only=None, lods=3):
    """assets: {name: (function(k, lod), options)}; options: lods, ground (stands on the ground), reach (occlusion distance), seed"""
    out = {}
    for name, (fn, o) in assets.items():
        if only and not any(name.startswith(p) for p in only):
            continue
        cnt = []
        for lod in range(o.get('lods', lods)):
            k = Kit(lod, o.get('seed', 1))
            fn(k, lod)
            d = pack(k, True, o.get('ground', True), o.get('reach', 1.6))
            out[name + ('@%d' % lod if lod else '')] = d
            cnt.append(sum(len(x['I']) // 3 for x in d.values()))
        print('ASSET', name, '/'.join(map(str, cnt)), flush=True)
    write_glb(path, out)
