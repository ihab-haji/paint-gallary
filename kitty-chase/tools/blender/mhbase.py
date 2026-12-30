"""The CC0 MakeHuman base child as plain arrays (MPFB2 is only needed here): vertices, faces, groups, weights, expression units.
base(kid) caches to WORK/base_<kid>.npz, so the sculpting scripts never load the add-on."""
import json, os
import numpy as np
from common import WORK, reset, mpfb, co, group_idx

MACRO = {
    # age: MakeHuman macro (0.1875 = 10 years); targets: detail targets mixed in before the stylisation
    'faris': dict(age=0.105, weight=0.6, targets={'l-ear-wing-incr': 0.8, 'r-ear-wing-incr': 0.8, 'head-round': 0.6, 'l-cheek-volume-incr': 0.6, 'r-cheek-volume-incr': 0.6}),
}
UNITS = {
    'closeL': 'eye-left-closure', 'closeR': 'eye-right-closure', 'slitL': 'eye-left-slit', 'slitR': 'eye-right-slit', 'wideL': 'eye-left-opened-up', 'wideR': 'eye-right-opened-up',
    'jaw': 'mouth-open', 'pull': 'mouth-corner-puller', 'elev': 'mouth-elevation', 'depr': 'mouth-depression', 'purse': 'mouth-pursing', 'part': 'mouth-part-later',
    'browUpL': 'eyebrows-left-up', 'browUpR': 'eyebrows-right-up', 'browInL': 'eyebrows-left-inner-up', 'browInR': 'eyebrows-right-inner-up', 'browDnL': 'eyebrows-left-down', 'browDnR': 'eyebrows-right-down',
}


def base(kid):
    path = '%s/base_%s.npz' % (WORK, kid)
    if not os.path.exists(path):
        _make(kid, path)
    d = np.load(path, allow_pickle=True)
    r = {k: d[k] for k in d.files}
    for k in ('groups', 'units', 'joints', 'weights'):
        r[k] = r[k].item()
    return r


def _make(kid, path):
    reset()
    HS, TS, LOC = mpfb()
    cfg = MACRO[kid]
    md = TS.get_default_macro_info_dict()
    md.update(gender=1.0, age=cfg['age'], muscle=0.5, weight=cfg['weight'], height=0.5, proportions=0.5)
    md['race'] = {'asian': 0.0, 'caucasian': 1.0, 'african': 0.0}
    bm = HS.create_human(mask_helpers=True, detailed_helpers=True, extra_vertex_groups=True, feet_on_ground=True, scale=0.1, macro_detail_dict=md)
    for name, w in cfg['targets'].items():
        TS.load_target(bm, TS.target_full_path(name), weight=w, name=name)
    TS.bake_targets(bm)
    units = {}
    for k, name in UNITS.items():
        key = TS.load_target(bm, TS.target_full_path(name), weight=0.0, name='tmp')
        units[k] = (co(bm, 'tmp') - co(bm, 'Basis')).astype(np.float32)
        bm.shape_key_remove(key)
    if bm.data.shape_keys:
        bm.shape_key_remove(bm.data.shape_keys.key_blocks[0])
    c = co(bm)
    groups = {g.name: group_idx(bm, g.name) for g in bm.vertex_groups if not g.name.startswith('joint-') and g.name not in ('nipple', 'nippleTip')}
    joints = {g.name[6:]: c[group_idx(bm, g.name)].mean(0) for g in bm.vertex_groups if g.name.startswith('joint-')}
    faces = np.array([list(p.vertices) + [-1] * (4 - len(p.vertices)) for p in bm.data.polygons], np.int32)
    import addon_utils
    root = os.path.dirname([m.__file__ for m in addon_utils.modules() if m.__name__.endswith('.mpfb')][0])
    w = json.load(open(root + '/data/rigs/standard/weights.default.json'))['weights']
    np.savez(path, co=c, faces=faces, groups=groups, joints=joints, units=units, weights={k: np.array(v, float) for k, v in w.items() if v})
