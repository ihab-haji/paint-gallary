"""Likeness: read a boy's facial proportions from his reference photo's landmarks (identity reference only, no photo
pixels go into the model) and warp the MakeHuman child head to them with a thin-plate spline in the frontal plane."""
import json
import numpy as np


def photo_measures(path):
    """Landmarks -> symmetric measures in interpupillary distances (u right of the midline, v above the eye line)."""
    d = json.load(open(path))
    pl, pr = np.array(d['leftPupil'][0]), np.array(d['rightPupil'][0])        # image left / right
    mid, ipd = (pl + pr) / 2, np.linalg.norm(pr - pl)
    ex = (pr - pl) / ipd
    ey = np.array([ex[1], -ex[0]])                                               # image up, de-rolled

    def uv(pts):
        p = np.asarray(pts, float) - mid
        return np.stack([p @ ex, p @ ey], 1) / ipd

    m = {'ipd_px': float(ipd)}
    le, re = uv(d['leftEye']), uv(d['rightEye'])
    m['eye_outer'] = (-le[:, 0].min() + re[:, 0].max()) / 2
    m['eye_inner'] = (-le[:, 0].max() + re[:, 0].min()) / 2
    m['eye_top'] = (le[:, 1].max() + re[:, 1].max()) / 2
    m['eye_bot'] = (le[:, 1].min() + re[:, 1].min()) / 2
    # brows: mirrored onto the right side and averaged -> inner end, middle, outer end (centre line) and thickness
    lb, rb = uv(d['leftEyebrow']), uv(d['rightEyebrow'])
    lb[:, 0] *= -1
    ends = []
    for b in (lb, rb):
        o = b[np.argsort(b[:, 0])]
        ends.append([o[:2].mean(0), o[2:4].mean(0), o[4:].mean(0), [abs(o[2, 1] - o[3, 1]), abs(o[0, 1] - o[1, 1])]])
    e = np.mean(np.array(ends), 0)
    m['brow'] = e[:3].tolist()                    # inner, mid, outer (u, v)
    m['brow_thick'] = float(e[3].max())
    n = uv(d['nose'])
    nc = uv(d['noseCrest'])
    m['nose_half'] = float((n[:, 0].max() - n[:, 0].min()) / 2)
    m['nose_base'] = float(n[:, 1].min())
    m['nose_tip'] = float(np.sort(nc[:, 1])[1])
    ol, il = uv(d['outerLips']), uv(d['innerLips'])
    m['mouth_half'] = float((ol[:, 0].max() - ol[:, 0].min()) / 2)
    c = np.abs(ol[:, 0] - ol[:, 0].mean()) < 0.12
    m['lip_top'] = float(ol[c, 1].max())
    m['lip_bot'] = float(ol[c, 1].min())
    m['lip_line'] = float(il[:, 1].mean())
    m['mouth_corner_v'] = float((ol[np.argmin(ol[:, 0]), 1] + ol[np.argmax(ol[:, 0]), 1]) / 2)
    m['chin'] = float(uv(d['medianLine'])[:, 1].min())
    # face outline: half width at heights below the eye line (mirror-averaged)
    fc = uv(d['faceContour'])
    xm = fc[:, 0].mean() * 0  # the pupils' midline is the face midline
    left, right = fc[fc[:, 0] < xm], fc[fc[:, 0] >= xm]
    vs = np.linspace(0.0, m['chin'] * 0.96, 9)
    hw = []
    for v in vs:
        w = []
        for s, sg in ((left, -1), (right, 1)):
            o = s[np.argsort(s[:, 1])]
            if v < o[0, 1] or v > o[-1, 1]:
                continue
            w.append(sg * np.interp(v, o[:, 1], o[:, 0]))
        hw.append(float(np.mean(w)) if w else None)
    m['contour'] = [[float(v), w] for v, w in zip(vs, hw) if w is not None]
    return m


def mesh_measures(c, G):
    """The same points on the hm08 base mesh. c: (n, 3) coords; G: dict of vertex index arrays (body, lips, ears, helper-l-eye,
    helper-l-eyelashes-1/2). The face looks along -Y, +X is the character's left (image right)."""
    eL = c[G['helper-l-eye']].mean(0)
    ipd = 2 * eL[0]
    ez, ey = eL[2], eL[1]
    body = np.zeros(len(c), bool)
    body[G['body']] = True
    P = {'ipd': ipd, 'eye': eL}
    lash = c[np.concatenate([G['helper-l-eyelashes-1'], G['helper-l-eyelashes-2']])]
    P['eye_outer'], P['eye_inner'] = lash[:, 0].max(), lash[:, 0].min()
    P['eye_top'], P['eye_bot'] = lash[:, 2].max(), lash[:, 2].min()
    midl = body & (np.abs(c[:, 0]) < 0.0035)
    front = midl & (c[:, 1] < ey + 0.03)
    i = np.where(front & (c[:, 2] < ez - 0.3 * ipd) & (c[:, 2] > ez - 1.4 * ipd))[0]
    tip = c[i[np.argmin(c[i, 1])]]
    P['nose_tip'] = tip
    lips = c[G['lips']]
    P['mouth_half'] = lips[:, 0].max()
    P['mouth_corner'] = lips[np.argmax(lips[:, 0])]
    lm = lips[np.abs(lips[:, 0]) < 0.004]
    P['lip_top'], P['lip_bot'] = lm[:, 2].max(), lm[:, 2].min()
    i = np.where(front & (c[:, 2] < tip[2]) & (c[:, 2] > P['lip_top']))[0]
    P['nose_base'] = c[i[np.argmax(c[i, 1])]]
    # nose wing: widest point of the nose bulge in the band around the nose base
    band = body & (np.abs(c[:, 2] - (P['nose_base'][2] + 0.1 * ipd)) < 0.12 * ipd) & (c[:, 0] > 0) & (c[:, 0] < 0.5 * ipd)
    i = np.where(band)[0]
    o = i[np.argsort(c[i, 0])]
    # walk outwards while the surface keeps falling back steeply; the wing ends where the slope flattens (the cheek)
    xs, ys = c[o, 0], c[o, 1]
    bins = np.linspace(0, 0.5 * ipd, 26)
    prof = np.array([ys[(xs >= a) & (xs < b)].min() if ((xs >= a) & (xs < b)).any() else np.nan for a, b in zip(bins[:-1], bins[1:])])
    bx = (bins[:-1] + bins[1:]) / 2
    ok = ~np.isnan(prof)
    slope = np.gradient(prof[ok], bx[ok])
    k = int(np.argmax(slope))
    P['nose_half'] = float(bx[ok][k] + (bins[1] - bins[0]))
    P['nose_prof'] = (bx[ok], prof[ok])
    i = np.where(front & (c[:, 2] < P['lip_bot']) & (c[:, 2] > ez - 3.2 * ipd))[0]
    P['chin'] = c[i[np.argmax(c[i] @ np.array([0, -0.6, -0.8]))]]
    ears = np.zeros(len(c), bool)
    ears[G['ears']] = True
    e = c[ears & (c[:, 0] > 0)]
    P['ear_top'], P['ear_bot'], P['ear_out'] = e[:, 2].max(), e[:, 2].min(), e[:, 0].max()
    P['ear_front_y'] = e[:, 1].min()
    face = body & ~ears & (c[:, 1] < e[:, 1].min() + 0.2 * (e[:, 1].max() - e[:, 1].min())) & (c[:, 0] > 0)
    P['face_mask'] = face
    return P


def outline_half(c, face, z, tol):
    i = face & (np.abs(c[:, 2] - z) < tol)
    return c[i, 0].max() if i.any() else None


def tps(src, dst, lam=1e-6):
    """2D thin-plate spline taking src points to dst; returns f(points (n, 2)) -> displaced points."""
    src, dst = np.asarray(src, float), np.asarray(dst, float)
    n = len(src)

    def U(r2):
        return np.where(r2 > 1e-18, r2 * np.log(np.maximum(r2, 1e-18)) * 0.5, 0.0)

    K = U(((src[:, None] - src[None]) ** 2).sum(-1)) + lam * np.eye(n)
    Pm = np.hstack([np.ones((n, 1)), src])
    A = np.zeros((n + 3, n + 3))
    A[:n, :n], A[:n, n:], A[n:, :n] = K, Pm, Pm.T
    W = np.linalg.solve(A, np.vstack([dst - src, np.zeros((3, 2))]))

    def f(p):
        p = np.asarray(p, float)
        k = U(((p[:, None] - src[None]) ** 2).sum(-1))
        return p + k @ W[:n] + np.hstack([np.ones((len(p), 1)), p]) @ W[n:]
    return f
