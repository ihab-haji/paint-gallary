"""Sculpting toolkit: numpy signed distance fields -> meshes (OpenVDB), decimation that keeps attributes and shape keys,
nearest-surface transfer, ambient occlusion and quick look renders. Blender space: +X = the character's left, -Y = forward, Z up, metres."""
import bpy, bmesh, math, os
import numpy as np
import openvdb as vdb
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree


# ---------- distance fields: every function takes P (..., 3) ----------
def length(a):
    return np.sqrt((a * a).sum(-1))


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def sstep(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def capsule(P, a, b, ra, rb=None):
    rb = ra if rb is None else rb
    a, b = np.asarray(a, np.float32), np.asarray(b, np.float32)
    ab = b - a
    t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
    return length(P - a - t[..., None] * ab) - (ra + (rb - ra) * t)


def ellipsoid(P, c, r, R=None):
    q = P - np.asarray(c, np.float32)
    if R is not None:
        q = q @ np.asarray(R, np.float32)      # columns of R: the ellipsoid's axes
    r = np.asarray(r, np.float32)
    k0 = length(q / r)
    k1 = length(q / (r * r))
    return np.where(k1 > 1e-9, k0 * (k0 - 1) / np.maximum(k1, 1e-9), -r.min())


def rbox(P, c, h, r, R=None):
    q = P - np.asarray(c, np.float32)
    if R is not None:
        q = q @ np.asarray(R, np.float32)
    q = np.abs(q) - np.asarray(h, np.float32) + r
    return length(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r


def spline(keys):
    """Smooth curve through [(t, value or tuple), ...] (monotone in t; Catmull-Rom tangents)."""
    t = np.array([k[0] for k in keys], float)
    v = np.array([np.atleast_1d(k[1]) for k in keys], float)
    m = np.gradient(v, t, axis=0) if len(t) > 2 else np.repeat((v[-1:] - v[:1]) / (t[-1] - t[0]), len(t), 0)

    def f(x):
        x = np.clip(np.asarray(x, float), t[0], t[-1])
        i = np.clip(np.searchsorted(t, x, 'right') - 1, 0, len(t) - 2)
        h = t[i + 1] - t[i]
        u = ((x - t[i]) / h)[..., None]
        h = h[..., None]
        r = (2 * u**3 - 3 * u**2 + 1) * v[i] + (u**3 - 2 * u**2 + u) * h * m[i] + (3 * u**2 - 2 * u**3) * v[i + 1] + (u**3 - u**2) * h * m[i + 1]
        return r[..., 0].astype(np.float32) if v.shape[1] == 1 else r.astype(np.float32)
    return f


def loft_z(P, rx, ry, cx=0.0, cy=0.0, n=2.0):
    """Vertical superellipse column; rx, ry, cx, cy, n are functions of z or constants."""
    z = P[..., 2]
    g = lambda f: f(z) if callable(f) else f
    a, b, e = np.maximum(g(rx), 1e-3), np.maximum(g(ry), 1e-3), g(n)
    x, y = np.abs(P[..., 0] - g(cx)) / a, np.abs(P[..., 1] - g(cy)) / b
    k = np.maximum(x**e + y**e, 1e-12) ** (1 / e)
    # distance estimate: exact on the axes, close in between
    m = np.sqrt((P[..., 0] - g(cx))**2 + (P[..., 1] - g(cy))**2) / np.maximum(k, 1e-6)
    return (k - 1) * np.where(k > 1e-3, m, np.minimum(a, b))


def polyline(P, pts):
    """Distance to a polyline, and the arc parameter (0..1) of the nearest point."""
    pts = np.asarray(pts, np.float32)
    L = np.r_[0, np.cumsum(length(pts[1:] - pts[:-1]))]
    best, par = None, None
    for i in range(len(pts) - 1):
        ab = pts[i + 1] - pts[i]
        t = np.clip(((P - pts[i]) @ ab) / max(ab @ ab, 1e-12), 0, 1)
        d = length(P - pts[i] - t[..., None] * ab)
        s = (L[i] + t * (L[i + 1] - L[i])) / L[-1]
        if best is None:
            best, par = d, s
        else:
            m = d < best
            best, par = np.where(m, d, best), np.where(m, s, par)
    return best, par


def curve(pts, n=24):
    """Catmull-Rom through the points, resampled evenly."""
    p = np.asarray(pts, float)
    t = np.r_[0, np.cumsum(length(p[1:] - p[:-1]) ** 0.5 + 1e-9)]
    f = spline([(a, b) for a, b in zip(t, p)])
    q = f(np.linspace(0, t[-1], n * 6)).astype(float)
    s = np.r_[0, np.cumsum(length(q[1:] - q[:-1]))]
    return np.stack([np.interp(np.linspace(0, s[-1], n), s, q[:, k]) for k in range(3)], 1)


def mesh_sdf(fn, lo, hi, vox):
    """Evaluate fn on a grid and extract the surface: (verts, faces)."""
    lo, hi = np.asarray(lo, np.float32), np.asarray(hi, np.float32)
    n = np.ceil((hi - lo) / vox).astype(int) + 1
    ax = [lo[k] + np.arange(n[k], dtype=np.float32) * vox for k in range(3)]
    d = np.empty(n, np.float32)
    for i in range(0, n[0], 32):
        P = np.stack(np.meshgrid(ax[0][i:i + 32], ax[1], ax[2], indexing='ij'), -1)
        d[i:i + 32] = fn(P)
    g = vdb.FloatGrid(4 * vox)
    g.copyFromArray(np.clip(d, -4 * vox, 4 * vox))
    p, q = g.convertToQuads(isovalue=0.0)
    return p * vox + lo, q


# ---------- meshes ----------
def new_mesh(name, v, f, col=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(np.asarray(v, float).tolist(), [], [[i for i in q if i >= 0] for q in np.asarray(f).tolist()])
    me.validate()
    me.update()
    o = bpy.data.objects.new(name, me)
    (col or bpy.context.scene.collection).objects.link(o)
    me.shade_smooth()
    if signed_volume(o) < 0:
        me.flip_normals()
    return o


def signed_volume(o):
    c, t = co(o), tris(o)
    return float((c[t[:, 0]] * np.cross(c[t[:, 1]], c[t[:, 2]])).sum())


def co(o):
    a = np.empty(len(o.data.vertices) * 3, np.float32)
    o.data.vertices.foreach_get('co', a)
    return a.reshape(-1, 3).astype(float)


def set_co(o, a):
    o.data.vertices.foreach_set('co', np.asarray(a, np.float32).reshape(-1))
    o.data.update()


def normals(o):
    a = np.empty(len(o.data.vertices) * 3, np.float32)
    o.data.vertices.foreach_get('normal', a)
    return a.reshape(-1, 3).astype(float)


def tris(o):
    o.data.calc_loop_triangles()
    a = np.empty(len(o.data.loop_triangles) * 3, np.int32)
    o.data.loop_triangles.foreach_get('vertices', a)
    return a.reshape(-1, 3)


def edges(o):
    a = np.empty(len(o.data.edges) * 2, np.int32)
    o.data.edges.foreach_get('vertices', a)
    return a.reshape(-1, 2)


def relax(o, x, it=1, k=0.5, keep=None):
    """Laplacian smoothing of any per-vertex array x over the mesh graph; keep (0..1) pins vertices."""
    e = edges(o)
    n = len(o.data.vertices)
    deg = np.bincount(e.ravel(), minlength=n).astype(float)
    x = np.array(x, float)
    s = x.shape
    x = x.reshape(n, -1)
    w = (k if keep is None else k * (1 - np.asarray(keep)))
    w = np.broadcast_to(np.asarray(w, float).reshape(-1, 1), (n, 1))
    for _ in range(it):
        a = np.stack([np.bincount(e[:, 0], x[e[:, 1], c], n) + np.bincount(e[:, 1], x[e[:, 0], c], n) for c in range(x.shape[1])], 1) / np.maximum(deg, 1)[:, None]
        x = x + (a - x) * w
    return x.reshape(s)


def activate(o):
    bpy.ops.object.select_all(action='DESELECT')
    o.hide_set(False)
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def apply_mod(o, kind, **kw):
    m = o.modifiers.new('m', kind)
    for k, v in kw.items():
        setattr(m, k, v)
    activate(o)
    bpy.ops.object.modifier_apply(modifier='m')


def decimate(o, target, protect=None, sym=False):
    """Collapse to about target triangles; protect (0..1 per vertex): 1 = keep the detail."""
    n = len(tris(o))
    if n <= target:
        return o
    kw = dict(ratio=target / n, use_collapse_triangulate=True, use_symmetry=sym, symmetry_axis='X')
    if protect is not None:
        g = o.vertex_groups.get('protect') or o.vertex_groups.new(name='protect')
        for q in np.unique(np.round(protect, 2)):
            g.add(np.where(np.round(protect, 2) == q)[0].tolist(), float(max(0.0, 1 - q)), 'REPLACE')
        kw.update(vertex_group='protect', vertex_group_factor=1.0)
    apply_mod(o, 'DECIMATE', **kw)
    return o


class Surface:
    """A source surface to read per-vertex data from: nearest point + barycentric weights."""

    def __init__(self, v, t):
        self.v, self.t = np.asarray(v, float), np.asarray(t)
        self.b = BVHTree.FromPolygons([Vector(p) for p in self.v], self.t.tolist())

    def near(self, p):
        idx, bar, dist = np.zeros((len(p), 3), int), np.zeros((len(p), 3)), np.zeros(len(p))
        for i, q in enumerate(np.asarray(p, float)):
            h, n, f, d = self.b.find_nearest(Vector(q))
            a, b, c = self.v[self.t[f]]
            u, v, w = b - a, c - a, np.array(h) - a
            uu, uv, vv, wu, wv = u @ u, u @ v, v @ v, w @ u, w @ v
            den = max(uu * vv - uv * uv, 1e-18)
            s, t = (vv * wu - uv * wv) / den, (uu * wv - uv * wu) / den
            idx[i], bar[i], dist[i] = self.t[f], np.clip([1 - s - t, s, t], 0, 1), d
        return idx, bar / bar.sum(1, keepdims=True), dist

    def read(self, near, data):
        idx, bar = near[:2]
        d = np.asarray(data, float)
        return np.einsum('ij,ij...->i...', bar, d[idx])

    def ray(self, o, d):
        h = self.b.ray_cast(Vector(o), Vector(d).normalized())
        return None if h[0] is None else (np.array(h[0]), np.array(h[1]))


def sweep(path, up, w, t, ring=6, open_back=False, twist=None, profile=None):
    """A clump: an ellipse (half width w(s), half thickness t(s)) swept along path, flat side against up (per-point surface
    normals). open_back leaves out the hidden underside. Returns verts, faces, (s, a) per vertex."""
    p, up = np.asarray(path, float), np.asarray(up, float)
    n = len(p)
    tan = np.gradient(p, axis=0)
    tan /= np.maximum(length(tan), 1e-9)[:, None]
    nor = up - (up * tan).sum(1)[:, None] * tan
    nor /= np.maximum(length(nor), 1e-9)[:, None]
    bi = np.cross(tan, nor)
    if twist is not None:
        c, s_ = np.cos(twist)[:, None], np.sin(twist)[:, None]
        nor, bi = nor * c + bi * s_, bi * c - nor * s_
    ang = np.linspace(0, math.pi, ring) if open_back else np.linspace(0, 2 * math.pi, ring, endpoint=False)
    s = np.linspace(0, 1, n)
    V, A = [], []
    for i in range(n):
        for a in ang:
            c, q = math.cos(a), math.sin(a)
            r = profile(a) if profile else 1.0
            V.append(p[i] + bi[i] * c * w(s[i]) + nor[i] * q * t(s[i]) * r)
            A.append((s[i], a / math.pi))
    F, m = [], len(ang)
    for i in range(n - 1):
        for j in range(m - 1 if open_back else m):
            a, b = i * m + j, i * m + (j + 1) % m
            F.append((a, b, b + m, a + m))
    if not open_back:
        V += [p[0], p[-1]]
        A += [(0, 0.5), (1, 0.5)]
        k = n * m
        for j in range(m):
            F.append(((j + 1) % m, j, k, -1))
            F.append(((n - 1) * m + j, (n - 1) * m + (j + 1) % m, k + 1, -1))
    return np.array(V), np.array([list(f) + [-1] * (4 - len(f)) for f in F]), np.array(A)


def merge(parts):
    """[(v, f, ...)] -> one v, f and the vertex ranges."""
    V, F, R, k = [], [], [], 0
    for q in parts:
        v, f = q[0], np.asarray(q[1])
        if f.shape[1] == 3:
            f = np.c_[f, -np.ones(len(f), int)]
        V.append(v)
        F.append(np.where(f >= 0, f + k, -1))
        R.append((k, k + len(v)))
        k += len(v)
    return np.concatenate(V), np.concatenate(F), R


# ---------- shading data ----------
def ao(objs, targets, dist=0.12, rays=48, seed=1, floor=None):
    """Ambient occlusion per vertex of each target against all objs (cosine-weighted rays, 0 = shut in, 1 = open)."""
    V, F, k = [], [], 0
    for o in objs:
        V.append(co(o))
        F.append(tris(o) + k)
        k += len(V[-1])
    b = BVHTree.FromPolygons([Vector(p) for p in np.concatenate(V)], np.concatenate(F).tolist())
    rg = np.random.default_rng(seed)
    u, v = rg.random(rays), rg.random(rays)
    r, ph = np.sqrt(u), 2 * math.pi * v
    D = np.stack([r * np.cos(ph), r * np.sin(ph), np.sqrt(1 - u)], 1)
    out = []
    for o in targets:
        c, n = co(o), normals(o)
        a = np.ones(len(c))
        for i in range(len(c)):
            z = n[i]
            x = np.cross(z, [0, 0, 1.0] if abs(z[2]) < 0.9 else [1.0, 0, 0])
            x /= np.linalg.norm(x) + 1e-12
            y = np.cross(z, x)
            d = D @ np.stack([x, y, z])
            p0 = Vector(c[i] + z * 0.0012)
            occ = 0.0
            for q in d:
                h = b.ray_cast(p0, Vector(q), dist)
                if h[0] is not None:
                    occ += 1 - (h[3] / dist) ** 1.0
            a[i] = 1 - occ / rays
        out.append(a)
    return out


def set_color(o, rgb, name='Col'):
    """Per-vertex linear RGB (or RGBA) colour attribute."""
    rgb = np.asarray(rgb, np.float32)
    if rgb.shape[1] == 3:
        rgb = np.c_[rgb, np.ones(len(rgb), np.float32)]
    a = o.data.color_attributes.get(name) or o.data.color_attributes.new(name, 'FLOAT_COLOR', 'POINT')
    a.data.foreach_set('color', rgb.astype(np.float32).reshape(-1))
    o.data.color_attributes.active_color = a


def get_color(o, name='Col'):
    a = o.data.color_attributes[name]
    r = np.empty(len(a.data) * 4, np.float32)
    a.data.foreach_get('color', r)
    return r.reshape(-1, 4).astype(float)


def hexl(h):
    """'#rrggbb' -> linear rgb."""
    s = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(s <= 0.04045, s / 12.92, ((s + 0.055) / 1.055) ** 2.4)


# ---------- look renders ----------
def material(name, rough=0.5, spec=0.5, sss=0.0, color=None, coat=0.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    b.inputs['Specular IOR Level'].default_value = spec
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Subsurface Weight'].default_value = sss
    b.inputs['Subsurface Radius'].default_value = (0.02, 0.008, 0.004)
    b.inputs['Subsurface Scale'].default_value = 0.5
    if color is None:
        a = m.node_tree.nodes.new('ShaderNodeVertexColor')
        a.layer_name = 'Col'
        m.node_tree.links.new(a.outputs['Color'], b.inputs['Base Color'])
    else:
        b.inputs['Base Color'].default_value = (*color, 1)
    return m


def studio():
    sc = bpy.context.scene
    if bpy.data.objects.get('Key'):
        return
    for name, loc, e, size, col in (('Key', (-1.6, -2.2, 2.6), 90, 1.4, (1, 0.95, 0.88)), ('Fill', (2.4, -1.8, 1.2), 30, 2.5, (0.82, 0.9, 1)), ('Rim', (1.2, 2.4, 2.2), 90, 1.0, (1, 0.98, 0.95)), ('Rim2', (-1.8, 2.0, 1.6), 50, 1.0, (1, 0.98, 0.95))):
        l = bpy.data.lights.new(name, 'AREA')
        l.energy, l.size, l.color = e, size, col
        o = bpy.data.objects.new(name, l)
        o.location = loc
        o.rotation_euler = (Vector((0, 0, 0.8)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        sc.collection.objects.link(o)
    w = bpy.data.worlds.new('W')
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.62, 0.72, 0.82, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = 0.55
    sc.world = w
    cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.engine = 'BLENDER_EEVEE'
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'


def shots(path, views, res=(420, 520), lens=70):
    """views: [(target xyz, distance, yaw deg (0 = face), pitch deg)]; writes one strip PNG."""
    from common import load_img, save_img
    studio()
    sc = bpy.context.scene
    cam = sc.camera
    cam.data.lens = lens
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = res[0], res[1], 100
    im = []
    for i, (t, d, yaw, pit) in enumerate(views):
        y, p = math.radians(yaw), math.radians(pit)
        v = Vector((math.sin(y) * math.cos(p), -math.cos(y) * math.cos(p), math.sin(p))) * d
        cam.location = Vector(t) + v
        cam.rotation_euler = (-v).to_track_quat('-Z', 'Y').to_euler()
        f = '%s.%d.png' % (path, i)
        sc.render.filepath = f
        bpy.ops.render.render(write_still=True)
        im.append(load_img(f))
        os.remove(f)
    save_img(np.concatenate(im, 1), path)


# ---------- rig and export helpers shared by build_faris.py and build_cat.py ----------
def armature(name, bones, joints):
    """bones: [(name, parent)]; every bone points straight up, so none is rotated at rest in the GLB."""
    arm = bpy.data.armatures.new('rig')
    ao = bpy.data.objects.new(name, arm)
    bpy.context.scene.collection.objects.link(ao)
    activate(ao)
    bpy.ops.object.mode_set(mode='EDIT')
    for b, p in bones:
        e = arm.edit_bones.new(b)
        e.head = joints[b]
        e.tail = np.asarray(joints[b]) + np.array([0, 0, 0.03])
        e.roll = 0
        if p:
            e.parent = arm.edit_bones[p]
    bpy.ops.object.mode_set(mode='OBJECT')
    return ao


def skin(o, w, index, rig):
    """w: weight per vertex and bone (the four largest count); index: {bone: column}."""
    top = np.argsort(-w, 1)[:, :4]
    for b, i in index.items():
        r = np.where((top == i).any(1) & (w[:, i] > 0.004))[0]
        if len(r):
            g = o.vertex_groups.new(name=b)
            for j in r:
                g.add([int(j)], float(w[j, i]), 'REPLACE')
    o.parent = rig
    o.modifiers.new('rig', 'ARMATURE').object = rig


def eyeballs(eye, R, seg, rings, toe):
    """The front of both balls (eye: his left one), the pole at the pupil, turned toe degrees outwards; uv = angle from the pole, 112 degrees at the edge."""
    V, F, U = [], [], []
    for sg in (1, -1):
        k0 = len(V)
        c = np.asarray(eye, float) * [sg, 1, 1]
        g = math.radians(toe) * sg
        fz, fx = np.array([math.sin(g), -math.cos(g), 0]), np.array([math.cos(g), math.sin(g), 0])
        V.append(c + fz * R)
        U.append((0.5, 0.5))
        for j in range(1, rings + 1):
            a, r = math.radians(112) * j / rings, 0.5 * j / rings
            for i in range(seg):
                t = 2 * math.pi * i / seg
                V.append(c + R * (fx * math.cos(t) * math.sin(a) + np.array([0, 0, 1.0]) * math.sin(t) * math.sin(a) + fz * math.cos(a)))
                U.append((0.5 + r * math.cos(t), 0.5 + r * math.sin(t)))
        for i in range(seg):
            F.append((k0, k0 + 1 + i, k0 + 1 + (i + 1) % seg))
            for j in range(rings - 1):
                a, b = k0 + 1 + j * seg + i, k0 + 1 + j * seg + (i + 1) % seg
                F += [(a, a + seg, b + seg), (a, b + seg, b)]
    V, F = np.array(V), np.array(F)
    n = np.cross(V[F[0, 1]] - V[F[0, 0]], V[F[0, 2]] - V[F[0, 0]])
    return V, F if n[1] < 0 else F[:, ::-1], np.array(U)


def static_mesh(name, v, f, uv, parent, mat, rgb=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(np.asarray(v).tolist(), [], np.asarray(f).tolist())
    me.update()
    me.shade_smooth()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    if uv is not None:
        vi = np.empty(len(me.loops), np.int32)
        me.loops.foreach_get('vertex_index', vi)
        me.uv_layers.new(name='uv').data.foreach_set('uv', np.asarray(uv, np.float32)[vi].reshape(-1))
    if rgb is not None:
        set_color(o, rgb)
    me.materials.append(mat)
    o.parent = parent
    return o


def export(path):
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_skins=True, export_morph=True, export_morph_normal=True, export_animations=False,
                              export_apply=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='EXPORT', export_extras=False, export_def_bones=False)
