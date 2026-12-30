"""Shared helpers for the Kitty Chase character pipeline (run inside Blender: blender -b --python build_faris.py, build_cat.py).
MPFB2 (the MakeHuman add-on) supplies the CC0 base human, rig and assets; see LICENSES.md."""
import bpy, os, sys, math, json, addon_utils
import numpy as np
from mathutils import Vector, Matrix, Euler, Quaternion

HERE = os.path.dirname(os.path.abspath(__file__))
KC = os.path.dirname(os.path.dirname(HERE))                      # kitty-chase/
ASSETS = None                                                    # MPFB's user data, where the CC0 system asset pack is installed
WORK = os.environ.get('KC_WORK', os.path.join(HERE, 'work'))               # scratch output (renders, .blend)
os.makedirs(WORK, exist_ok=True)


def mpfb():
    """Enable MPFB2 and hand back its services."""
    mod = [m.__name__ for m in addon_utils.modules() if m.__name__.endswith('.mpfb')][0]
    addon_utils.enable(mod)
    import importlib
    hs = importlib.import_module(mod + '.services.humanservice').HumanService
    ts = importlib.import_module(mod + '.services.targetservice').TargetService
    loc = importlib.import_module(mod + '.services.locationservice').LocationService
    global ASSETS
    ASSETS = loc.get_user_data()
    return hs, ts, loc


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mpfb()


def co(obj, key=None):
    """Vertex coordinates as an (n, 3) array (of a shape key when key is given)."""
    src = obj.data.shape_keys.key_blocks[key].data if key else obj.data.vertices
    a = np.empty(len(src) * 3, np.float64)
    src.foreach_get('co', a)
    return a.reshape(-1, 3)


def set_co(obj, a, key=None):
    dst = obj.data.shape_keys.key_blocks[key].data if key else obj.data.vertices
    dst.foreach_set('co', np.asarray(a, np.float64).reshape(-1))
    obj.data.update()


def group_idx(obj, name):
    gi = obj.vertex_groups[name].index
    return np.array([v.index for v in obj.data.vertices if any(g.group == gi for g in v.groups)], np.int64)


def activate(obj):
    bpy.ops.object.select_all(action='DESELECT')
    obj.hide_set(False)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def load_img(path):
    im = bpy.data.images.load(path, check_existing=False)
    w, h = im.size
    a = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    return a.reshape(h, w, 4)[::-1].copy()          # row 0 = top


def save_img(a, path, name=None):
    """a: (h, w, 3|4) float 0..1, row 0 = top, sRGB values. Writes PNG or JPEG by extension; returns the image datablock."""
    h, w = a.shape[:2]
    if a.shape[2] == 3:
        a = np.dstack([a, np.ones((h, w), np.float32)])
    im = bpy.data.images.new(name or os.path.basename(path), w, h, alpha=True)
    im.pixels.foreach_set(np.ascontiguousarray(a[::-1], np.float32).reshape(-1))
    im.filepath_raw = path
    im.file_format = 'JPEG' if path.lower().endswith(('.jpg', '.jpeg')) else 'PNG'
    im.save()
    return im


def blur(a, r):
    """Cheap separable box blur x3 (close to a gaussian), a: (h, w[, c])."""
    r = int(round(r))
    if r < 1:
        return a
    for _ in range(3):
        for ax in (0, 1):
            c = np.cumsum(np.concatenate([np.repeat(np.take(a, [0], ax), r + 1, ax), a, np.repeat(np.take(a, [-1], ax), r, ax)], ax), ax, dtype=np.float64)
            n = a.shape[ax]
            a = ((np.take(c, range(2 * r + 1, 2 * r + 1 + n), ax) - np.take(c, range(0, n), ax)) / (2 * r + 1)).astype(np.float32)
    return a


def look_render(path, target, dist, yaw=0.0, pitch=0.0, res=(640, 800), lens=85, world=(0.75, 0.8, 0.86), ortho=None):
    """A quick EEVEE still of whatever is in the scene: camera orbiting target (yaw 0 = straight at the face, which looks along -Y)."""
    sc = bpy.context.scene
    cam = bpy.data.objects.get('PreviewCam')
    if not cam:
        cam = bpy.data.objects.new('PreviewCam', bpy.data.cameras.new('PreviewCam'))
        sc.collection.objects.link(cam)
        for name, rot, e, col in (('Key', (62, 0, -28), 2.2, (1, 0.96, 0.9)), ('Fill', (70, 0, 50), 0.9, (0.8, 0.88, 1)), ('Rim', (-60, 0, 170), 1.2, (1, 1, 1))):
            l = bpy.data.objects.new('Preview' + name, bpy.data.lights.new('Preview' + name, 'SUN'))
            l.data.energy = e
            l.data.color = col
            l.rotation_euler = [math.radians(v) for v in rot]
            sc.collection.objects.link(l)
        w = bpy.data.worlds.new('PreviewWorld')
        w.use_nodes = True
        bg = w.node_tree.nodes['Background']
        bg.inputs[0].default_value = (*world, 1)
        bg.inputs[1].default_value = 0.6
        sc.world = w
    cam.data.lens = lens
    cam.data.type = 'ORTHO' if ortho else 'PERSP'
    if ortho:
        cam.data.ortho_scale = ortho                 # metres across the wider image side
    t = Vector(target)
    d = Vector((math.sin(yaw) * math.cos(pitch), -math.cos(yaw) * math.cos(pitch), math.sin(pitch))) * dist
    cam.location = t + d
    cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam
    for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
        try:
            sc.render.engine = eng
            break
        except TypeError:
            pass
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = False
    sc.view_settings.view_transform = 'Standard'
    sc.render.image_settings.file_format = 'PNG'
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
