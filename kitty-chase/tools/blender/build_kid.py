"""Builds one hero (laith | faris) as a rigged, animated GLB:   blender -b --python build_kid.py -- laith [--refit]

Needs MPFB2 (Blender extension) and the unzipped MakeHuman system assets (env KC_MH_ASSETS); see LICENSES.md.
The reference photos are identity references only: their landmarks (Apple Vision, on this machine) steer the head's
proportions; no photo pixel is used in any texture."""
import sys, os, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common
from common import *
import face
from mathutils.bvhtree import BVHTree

HS, TS, LOC = mpfb()
ASSETS = common.ASSETS

KIDS = {
    # age: MakeHuman macro (0.1875 = 10 years); targets: MakeHuman detail targets applied before the landmark fit (things a
    # front photo cannot show: ear protrusion, profile); smile: how much of the smile the photo shows (fitted with it on)
    # ear: his left ear (image right) on the photo, in interpupillary distances from the pupils' midpoint: top, bottom, outermost (u, v)
    'laith': dict(age=0.14, weight=0.42, targets={'l-ear-wing-incr': 1.0, 'r-ear-wing-incr': 1.0, 'head-oval': 0.4},
                  smile=0.5, ear=[[1.17, -0.04], [1.0, -0.75], [1.285, -0.3]]),
    'faris': dict(age=0.105, weight=0.55, targets={'l-ear-wing-incr': 1.0, 'r-ear-wing-incr': 1.0, 'head-round': 0.5,
                                                    'l-cheek-volume-incr': 0.5, 'r-cheek-volume-incr': 0.5},
                  smile=0.35, ear=[[1.495, 0.01], [1.226, -0.711], [1.664, -0.2]]),
}
REGIONS = ['leftEye', 'rightEye', 'leftEyebrow', 'rightEyebrow', 'nose', 'noseCrest', 'outerLips', 'faceContour', 'medianLine', 'leftPupil', 'rightPupil']
LM_BIN = os.path.join(WORK, 'landmarks')
PHOTO = os.path.join(KC, 'img', 'ref', '%s-photo.png')


def detect(path):
    if not os.path.exists(LM_BIN):
        subprocess.run(['swiftc', '-O', os.path.join(HERE, 'landmarks.swift'), '-o', LM_BIN], check=True)
    r = subprocess.run([LM_BIN, path], capture_output=True, text=True)
    if r.returncode:
        raise RuntimeError('no face in ' + path)
    return json.loads(r.stdout)


def normed(d):
    """Landmarks (px) -> (N, 2) in interpupillary distances from the pupils' midpoint, de-rolled; plus the px frame."""
    pl, pr = np.array(d['leftPupil'][0]), np.array(d['rightPupil'][0])
    mid, ipd = (pl + pr) / 2, np.linalg.norm(pr - pl)
    ex = (pr - pl) / ipd
    ey = np.array([ex[1], -ex[0]])
    pts = np.concatenate([np.asarray(d[r], float) for r in REGIONS])
    return np.stack([(pts - mid) @ ex, (pts - mid) @ ey], 1) / ipd, dict(mid=mid, ipd=ipd, ex=ex, ey=ey, px=pts)


def new_human(cfg):
    md = TS.get_default_macro_info_dict()
    md.update(gender=1.0, age=cfg['age'], muscle=0.5, weight=cfg['weight'], height=0.5, proportions=0.5)
    md['race'] = {'asian': 0.0, 'caucasian': 1.0, 'african': 0.0}
    bm = HS.create_human(mask_helpers=True, detailed_helpers=True, extra_vertex_groups=True, feet_on_ground=True, scale=0.1, macro_detail_dict=md)
    for name, w in cfg['targets'].items():
        TS.load_target(bm, TS.target_full_path(name), weight=w, name=name)
    TS.bake_targets(bm)
    return bm


def target_delta(bm, name):
    """A MakeHuman target as per-vertex offsets on the current mesh."""
    k = TS.load_target(bm, TS.target_full_path(name), weight=0.0, name='tmp')
    d = co(bm, 'tmp') - co(bm, 'Basis')
    bm.shape_key_remove(k)
    if len(bm.data.shape_keys.key_blocks) == 1:
        bm.shape_key_remove(bm.data.shape_keys.key_blocks[0])
    return d


class Warp:
    """Frontal-plane thin-plate warp of the head, mirrored so the face stays symmetric, fading out down the neck.
    depth scales the head front-to-back about the neck axis by the same factor the face width changed."""

    def __init__(self, src, dst, ipd, eye, neck, depth=1.0, pivot_y=0.0):
        self.src, self.dst, self.ipd, self.eye, self.neck = np.asarray(src, float), np.asarray(dst, float), ipd, np.asarray(eye, float), neck
        self.depth, self.pivot_y = depth, pivot_y
        self.f = face.tps(self.n(self.src), self.n(self.dst), lam=2e-3) if len(self.src) else None

    def n(self, p):
        return (np.asarray(p, float) - [0, self.eye[2]]) / self.ipd

    def disp(self, xz):
        if self.f is None:
            return np.zeros_like(xz)
        q = self.n(xz)
        m = q * [-1, 1]
        return ((self.f(q) - q) + (self.f(m) - m) * [-1, 1]) * 0.5 * self.ipd

    def __call__(self, c):
        c = np.array(c, float)
        t = np.clip((c[:, 2] - self.neck[0]) / (self.neck[1] - self.neck[0]), 0, 1)
        w = t * t * (3 - 2 * t)
        d = self.disp(c[:, [0, 2]]) * w[:, None]
        c[:, 1] += (c[:, 1] - self.pivot_y) * (self.depth - 1) * w
        c[:, 0] += d[:, 0]
        c[:, 2] += d[:, 1]
        return c

    def save(self, path, **more):
        json.dump(dict(src=self.src.tolist(), dst=self.dst.tolist(), ipd=self.ipd, eye=self.eye.tolist(), neck=self.neck, depth=self.depth, pivot_y=self.pivot_y, **more), open(path, 'w'))

    @staticmethod
    def load(path):
        d = json.load(open(path))
        return Warp(d['src'], d['dst'], d['ipd'], d['eye'], d['neck'], d['depth'], d['pivot_y'])


CAM_D = 0.42     # the photos are close portraits: the fit looks at the head from about this far (metres at model scale), with perspective


def face_render(path, eye, yaw, pitch, res=(512, 640), lens=50, dist=CAM_D):
    look_render(path, (0, eye[1], eye[2] - 0.03), dist, yaw=yaw, pitch=pitch, res=res, lens=lens)
    M = bpy.data.objects['PreviewCam'].matrix_world
    return dict(o=np.array(M.translation), r=np.array(M.col[0].xyz), u=np.array(M.col[1].xyz), f=-np.array(M.col[2].xyz), F=lens / 36 * max(res), res=res)


def project(cam, p):
    """World points -> image px and their distance along the view axis."""
    q = np.asarray(p, float) - cam['o']
    z = q @ cam['f']
    return np.stack([cam['res'][0] / 2 + (q @ cam['r']) / z * cam['F'], cam['res'][1] / 2 - (q @ cam['u']) / z * cam['F']], 1), z


def pick(cam, bvh, px):
    """Surface points under image points; a point off the silhouette is pulled in towards the others until it lands."""
    cen = px.mean(0)
    out = []
    for p in px:
        q = p.copy()
        for _ in range(40):
            d = cam['f'] * cam['F'] + cam['r'] * (q[0] - cam['res'][0] / 2) - cam['u'] * (q[1] - cam['res'][1] / 2)
            hit = bvh.ray_cast(Vector(cam['o']), Vector(d).normalized())[0]
            if hit is not None:
                break
            q += (cen - q) * 0.03
        out.append(hit if hit is not None else Vector((0, 0, 0)))
    return np.array(out)


def compare(kid, render, rd, out, ppi=110, win=(2.1, 2.7, 2.5)):
    """Photo and render side by side on the same scale, both aligned on the pupils (kept in the work folder only)."""
    def crop(img, fr):
        W, H = int(2 * win[0] * ppi), int((win[1] + win[2]) * ppi)
        u, v = np.meshgrid((np.arange(W) + 0.5) / ppi - win[0], win[1] - (np.arange(H) + 0.5) / ppi)
        p = fr['mid'] + (u[..., None] * fr['ex'] + v[..., None] * fr['ey']) * fr['ipd']
        x, y = np.clip(p[..., 0], 0, img.shape[1] - 1.001), np.clip(p[..., 1], 0, img.shape[0] - 1.001)
        x0, y0 = x.astype(int), y.astype(int)
        fx, fy = (x - x0)[..., None], (y - y0)[..., None]
        return (img[y0, x0] * (1 - fx) + img[y0, x0 + 1] * fx) * (1 - fy) + (img[y0 + 1, x0] * (1 - fx) + img[y0 + 1, x0 + 1] * fx) * fy
    pd = detect(PHOTO % kid)
    a = crop(load_img(PHOTO % kid), normed(pd)[1])
    b = crop(load_img(render), normed(rd)[1])
    save_img(np.concatenate([a, b], 1), out)


def fit(kid, cfg, bm, iters=5):
    """Solve the warp that makes the head's landmarks (seen by the same detector, from the photo's viewpoint) match the photo's."""
    c0 = co(bm)
    G = {g: group_idx(bm, g) for g in ('body', 'ears', 'helper-l-eye', 'joint-neck', 'joint-head', 'joint-head-2')}
    eye = c0[G['helper-l-eye']].mean(0)
    ipd = 2 * eye[0]
    zn = c0[G['joint-neck']].mean(0)[2]
    neck = (zn - 0.012, zn + 0.022)
    pivot_y = c0[G['joint-head']].mean(0)[1]
    smile = (target_delta(bm, 'mouth-corner-puller') + 0.4 * target_delta(bm, 'mouth-elevation')) * cfg['smile']
    body = np.zeros(len(c0), bool)
    body[G['body']] = True
    polys = [tuple(p.vertices) for p in bm.data.polygons if all(body[v] for v in p.vertices)]
    HS.set_character_skin(ASSETS + '/skins/young_caucasian_male/young_caucasian_male.mhmat', bm, skin_type='MAKESKIN', material_instances=False)
    for kind, f in (('Eyes', 'eyes/high-poly/high-poly'), ('Eyebrows', 'eyebrows/eyebrow001/eyebrow001'), ('Eyelashes', 'eyelashes/eyelashes01/eyelashes01')):
        HS.add_mhclo_asset('%s/%s.mhclo' % (ASSETS, f), bm, asset_type=kind, subdiv_levels=0)
    pd = detect(PHOTO % kid)
    T, _ = normed(pd)
    nc = sum(len(pd[r]) for r in REGIONS[:7])                 # faceContour's first and last points: the face edge at eye level
    wT = (abs(T[nc, 0]) + abs(T[nc + len(pd['faceContour']) - 1, 0])) / 2
    # the left ear (+X, image right): highest, lowest and outermost point, measured by hand on the photo (same units as T)
    ear_i = G['ears'][c0[G['ears'], 0] > 0]
    ET = np.array(cfg['ear'], float)
    # cranium: the detector says nothing above the brows, so the skull outline is held, scaled like the face width
    ring = []
    head = body & (c0[:, 2] > eye[2]) & (c0[:, 0] >= -0.001)
    head[G['ears']] = False
    for a in np.radians(np.linspace(8, 90, 8)):
        dr = np.array([math.cos(a), math.sin(a)])
        q = c0[head][:, [0, 2]] - [0, eye[2]]
        i = np.argmax(np.where(np.abs(q @ [-dr[1], dr[0]]) < 0.006, q @ dr, -1))
        ring += [q[i] * 1.0, q[i] * 0.6]
    ring = np.array(ring) + [0, eye[2]]
    yaw, pitch = -pd['yaw'], 0.0
    warp = Warp([], [], ipd, eye, neck, 1.0, pivot_y)
    src = dst = None
    sw = 1.0
    for it in range(iters + 2):
        cur = warp(c0 + smile)
        set_co(bm, cur)
        HS.refit(bm)
        path = '%s/%s-fit%d.png' % (WORK, kid, it)
        cam = face_render(path, eye, yaw, pitch)
        rd = detect(path)
        if it < 2:                      # two renders to find the camera pitch at which the detector reads the photo's head pitch
            if it == 0:
                p0, pitch = rd['pitch'], -0.15
            else:
                slope = (rd['pitch'] - p0) / -0.15
                pitch = float(np.clip((pd['pitch'] - p0) / slope, -0.35, 0.35)) if abs(slope) > 0.2 else 0.0
                print('FIT pose: yaw %.3f pitch %.3f (detector: photo %.3f, level %.3f, slope %.2f)' % (yaw, pitch, pd['pitch'], p0, slope))
            continue
        M, fr = normed(rd)
        epx, _ = project(cam, cur[ear_i])
        euv = np.stack([(epx - fr['mid']) @ fr['ex'], (epx - fr['mid']) @ fr['ey']], 1) / fr['ipd']
        ek = [int(np.argmax(euv[:, 1])), int(np.argmin(euv[:, 1])), int(np.argmax(euv[:, 0]))]
        EM = euv[ek]
        eres = np.array([[0, ET[0, 1] - EM[0, 1]], [0, ET[1, 1] - EM[1, 1]], [ET[2, 0] - EM[2, 0], 0]])     # top: height, bottom: height, outer: width
        res = np.concatenate([T - M, eres])
        print('FIT %s it %d  rms %.4f  max %.4f  ears %s (interpupillary distances)' % (kid, it - 2, float(np.sqrt(((T - M) ** 2).sum(1).mean())), float(np.abs(T - M).max()), np.round(eres[[0, 1, 2], [1, 1, 0]], 3)))
        if it == iters + 1:
            break
        if src is None:                 # control points: where the landmarks sit on the unwarped head, in the frontal plane
            hit = np.concatenate([pick(cam, BVHTree.FromPolygons([Vector(v) for v in cur], polys), fr['px']), cur[ear_i][ek]])
            src = hit[:, [0, 2]]
            dst = src.copy()
            zc = (hit - cam['o']) @ cam['f']
            zc = zc / ((np.array([0, eye[1], eye[2]]) - cam['o']) @ cam['f'])
            wM = (abs(M[nc, 0]) + abs(M[nc + len(pd['faceContour']) - 1, 0])) / 2
            sw = float(wT / wM)
            print('FIT face width at eye level: photo %.3f, base head %.3f -> cranium and depth x %.3f' % (wT, wM, sw))
        dst = dst + 0.8 * res * zc[:, None] * [ipd, ipd * math.cos(yaw) / math.cos(pitch)]
        ring_dst = (ring - [0, eye[2]]) * sw + [0, eye[2]]
        warp = Warp(np.concatenate([src, ring]), np.concatenate([dst, ring_dst]), ipd, eye, neck, sw, pivot_y)
    compare(kid, path, rd, '%s/%s-fit-compare.png' % (WORK, kid))
    warp.save(os.path.join(HERE, 'fit', kid + '.json'), yaw=yaw, pitch=pitch)
    return warp


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    kid = args[0]
    cfg = KIDS[kid]
    reset()
    HS, TS, LOC = mpfb()
    bm = new_human(cfg)
    os.makedirs(os.path.join(HERE, 'fit'), exist_ok=True)
    warp = fit(kid, cfg, bm)
    bpy.ops.wm.save_as_mainfile(filepath='%s/%s-fit.blend' % (WORK, kid))
