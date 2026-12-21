"""Builds the face model the realistic head is shaped with (frontend/public/models/face-model/), from:

  - ICT-FaceKit (USC Institute for Creative Technologies, MIT licence): a neutral face and 100 identity shapes (principal components of
    light-stage scans; weights ~ N(0, 1)) and 57 expression shapes. https://github.com/ICT-VGL/ICT-FaceKit
  - MediaPipe's canonical face mesh (canonical_face_model.obj, Apache-2.0): the 468 points the landmark model gives, on an average face.
  - the shipped head (frontend/public/models/male08/male08.glb).

    python tools/build-face-model.py --ict <ICT-FaceKit checkout> --canonical <canonical_face_model.obj> --glb public/models/male08/male08.glb --out public/models/face-model

Numpy only. What it does:
  1. Fits the ICT model (identity + pose) to the shipped head's skin (closest points, plus eyes, nose tip, mouth corners, chin, lips as anchors).
     The weights it finds (c0) say which face the shipped head is in the model's terms.
  2. Finds, for every vertex of the shipped head and its hair, the closest point on that fitted ICT face: the identity shapes there, turned and
     scaled into the head's metres, are how the head changes with each identity weight. Vertices with no close point (inside the mouth, the
     end of the neck) take the change of their nearest matched neighbours.
  3. Fits the ICT model to MediaPipe's canonical mesh the same way and finds each of the 468 points on the ICT face: where a point of the
     landmark model sits for any identity and expression weights.
Only the first K identity shapes are written (they carry nearly all of the variance); the rest stay at the shipped head's own weights.
"""

import argparse
import json
import os
import struct

import numpy as np

K = 50  # identity shapes written
EXPRESSIONS = [
    'jawOpen', 'mouthClose', 'mouthSmile_L', 'mouthSmile_R', 'mouthStretch_L', 'mouthStretch_R', 'mouthFunnel', 'mouthPucker',
    'mouthLowerDown_L', 'mouthLowerDown_R', 'mouthUpperUp_L', 'mouthUpperUp_R', 'mouthFrown_L', 'mouthFrown_R', 'mouthPress_L', 'mouthPress_R',
    'eyeBlink_L', 'eyeBlink_R', 'eyeSquint_L', 'eyeSquint_R', 'eyeWide_L', 'eyeWide_R', 'browDown_L', 'browDown_R', 'browInnerUp_L',
    'browInnerUp_R', 'browOuterUp_L', 'browOuterUp_R', 'cheekSquint_L', 'cheekSquint_R',
]
REGION = 11248  # ICT vertices of face (0..9408) and head and neck (9409..11247)
FACE = 9409
EYEBALLS = ((21451, 23021), (23021, 24591))
IRISES = ((22221, 23021), (23791, 24591))  # the front of each eye
# Multi-PIE 68 points on the ICT mesh (from the ICT-FaceKit README)
IB = [1225, 1888, 1052, 367, 1719, 1722, 2199, 1447, 966, 3661, 4390, 3927, 3924, 2608, 3272, 4088, 3443, 268, 493, 1914, 2044, 1401, 3615, 4240,
      4114, 2734, 2509, 978, 4527, 4942, 4857, 1140, 2075, 1147, 4269, 3360, 1507, 1542, 1537, 1528, 1518, 1511, 3742, 3751, 3756, 3721, 3725,
      3732, 5708, 5695, 2081, 0, 4275, 6200, 6213, 6346, 6461, 5518, 5957, 5841, 5702, 5711, 5533, 6216, 6207, 6470, 5517, 5966]
# MediaPipe point -> Multi-PIE point, for the first rough alignment only (eye corners, mouth corners, nose, chin, lips, brows)
MP_IB = {33: 36, 133: 39, 362: 42, 263: 45, 61: 48, 291: 54, 1: 30, 2: 33, 152: 8, 0: 51, 17: 57, 168: 27, 70: 17, 300: 26, 107: 21, 336: 22}
# the shipped head (metres, y up, face towards +z): eye bones (the eyeballs turn about them)
HEAD_EYES = ((-0.0319, 1.686, 0.094), (0.0319, 1.686, 0.094))


def read_obj(path, faces=False):
    V, F = [], []
    with open(path) as f:
        for line in f:
            if line.startswith('v '):
                V.append(line.split()[1:4])
            elif faces and line.startswith('f '):
                F.append([int(t.split('/')[0]) - 1 for t in line.split()[1:]])
    return (np.array(V, float), F) if faces else np.array(V, float)


def read_glb(path):
    b = open(path, 'rb').read()
    off, chunks = 12, []
    while off < len(b):
        n, _ = struct.unpack('<II', b[off:off + 8])
        chunks.append(b[off + 8:off + 8 + n])
        off += 8 + n
    js, binary = json.loads(chunks[0]), chunks[1]

    def acc(i):
        a = js['accessors'][i]
        bv = js['bufferViews'][a['bufferView']]
        dt = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}[a['componentType']]
        n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
        return np.frombuffer(binary, dt, count=a['count'] * n, offset=bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], n)

    meshes = {}
    for node in js['nodes']:
        if 'mesh' in node:
            p = js['meshes'][node['mesh']]['primitives'][0]
            meshes[node['name']] = (acc(p['attributes']['POSITION']).astype(float), acc(p['indices']).reshape(-1, 3).astype(int))
    return meshes


def triangles(F):
    return np.array([[f[0], f[i], f[i + 1]] for f in F for i in range(1, len(f) - 1)])


def umeyama(src, dst, w=None):
    """dst ~ s R src + t, weighted least squares."""
    w = np.ones(len(src)) if w is None else np.asarray(w, float)
    W = w / w.sum()
    ms, md = W @ src, W @ dst
    A, B = src - ms, dst - md
    U, S, Vt = np.linalg.svd((B * W[:, None]).T @ A)
    D = np.eye(3)
    D[2, 2] = np.sign(np.linalg.det(U @ Vt))
    R = U @ D @ Vt
    s = (S * np.diag(D)).sum() / (W @ (A * A).sum(1))
    return s, R, md - s * R @ ms


def nearest(P, Q, chunk=400):
    idx, dist = np.empty(len(P), int), np.empty(len(P))
    for i in range(0, len(P), chunk):
        D = ((P[i:i + chunk, None, :] - Q[None]) ** 2).sum(-1)
        j = D.argmin(1)
        idx[i:i + chunk], dist[i:i + chunk] = j, np.sqrt(D[np.arange(len(j)), j])
    return idx, dist


def closest_on_triangles(p, a, b, c):
    """Closest points on triangles (Ericson, Real-Time Collision Detection 5.1.5), vectorised; returns points and barycentric weights."""
    ab, ac = b - a, c - a
    d1, d2 = (ab * (p - a)).sum(-1), (ac * (p - a)).sum(-1)
    d3, d4 = (ab * (p - b)).sum(-1), (ac * (p - b)).sum(-1)
    d5, d6 = (ab * (p - c)).sum(-1), (ac * (p - c)).sum(-1)
    va, vb, vc = d3 * d6 - d5 * d4, d5 * d2 - d1 * d6, d1 * d4 - d3 * d2
    den = va + vb + vc
    den = np.where(np.abs(den) < 1e-20, 1e-20, den)
    v, w = vb / den, vc / den
    bary = np.stack([1 - v - w, v, w], -1)
    one, zero = np.ones_like(d1), np.zeros_like(d1)
    safe = lambda x: np.where(x == 0, 1e-20, x)
    cases = [
        ((d1 <= 0) & (d2 <= 0), np.stack([one, zero, zero], -1)),
        ((d3 >= 0) & (d4 <= d3), np.stack([zero, one, zero], -1)),
        ((d6 >= 0) & (d5 <= d6), np.stack([zero, zero, one], -1)),
    ]
    t = d1 / safe(d1 - d3)
    cases.append(((vc <= 0) & (d1 >= 0) & (d3 <= 0), np.stack([1 - t, t, zero], -1)))
    t = d2 / safe(d2 - d6)
    cases.append(((vb <= 0) & (d2 >= 0) & (d6 <= 0), np.stack([1 - t, zero, t], -1)))
    t = (d4 - d3) / safe((d4 - d3) + (d5 - d6))
    cases.append(((va <= 0) & ((d4 - d3) >= 0) & ((d5 - d6) >= 0), np.stack([zero, 1 - t, t], -1)))
    for mask, val in reversed(cases):  # the first matching case wins
        bary[mask] = val[mask]
    return bary[..., :1] * a + bary[..., 1:2] * b + bary[..., 2:] * c, bary


def closest_on_mesh(P, V, T, rings=2):
    """For each point: the triangle (index into T) and barycentric weights of the closest point of the mesh V, T."""
    inc = [[] for _ in range(len(V))]
    for ti, t in enumerate(T):
        for v in t:
            inc[v].append(ti)
    near, _ = nearest(P, V)
    tri, bary, dist = np.zeros(len(P), int), np.zeros((len(P), 3)), np.zeros(len(P))
    for i, (p, n) in enumerate(zip(P, near)):
        cand = set(inc[n])
        for _ in range(rings - 1):
            cand |= {t for c in list(cand) for v in T[c] for t in inc[v]}
        cand = np.array(sorted(cand))
        q, b = closest_on_triangles(np.repeat(p[None], len(cand), 0), V[T[cand, 0]], V[T[cand, 1]], V[T[cand, 2]])
        j = ((q - p) ** 2).sum(1).argmin()
        tri[i], bary[i], dist[i] = cand[j], b[j], np.linalg.norm(q[j] - p)
    return tri, bary, dist


def fit_ict(target, anchors_dst, anchor_fn, V, ID, lam=0.05, iters=15, maxd=0.02, sub=3, w_anc=10.0):
    """Fits identity weights and a pose (target ~ s R X + t) of the ICT model to a point set, by closest points both ways and anchors."""
    n_id = len(ID)
    s, R, t = umeyama(anchor_fn(V), anchors_dst)
    X, c = V.copy(), np.zeros(n_id)
    sub_i = np.arange(0, FACE, sub)
    base = anchor_fn(V)
    Ja = np.stack([anchor_fn(V + ID[k]) - base for k in range(n_id)], -1).reshape(-1, n_id)
    for _ in range(iters):
        Xw = s * X[:REGION] @ R.T + t
        j, d = nearest(target, Xw)
        k, d2 = nearest(Xw[sub_i], target)
        src = np.concatenate([j[d < maxd], sub_i[d2 < maxd]])
        dst = np.concatenate([target[d < maxd], target[k[d2 < maxd]]])
        wa = w_anc * len(src) / 200
        s, R, t = umeyama(np.concatenate([X[src], anchor_fn(X)]), np.concatenate([dst, anchors_dst]),
                          np.concatenate([np.ones(len(src)), np.full(len(anchors_dst), wa)]))
        to_model = R.T / s
        M = ID[:, src].transpose(1, 2, 0).reshape(-1, n_id)
        rhs = ((dst - t) @ to_model.T - V[src]).reshape(-1)
        ra = ((anchors_dst - t) @ to_model.T - base).reshape(-1)
        A = np.concatenate([M, np.sqrt(wa) * Ja, np.sqrt(lam * len(src) / 100) * np.eye(n_id)])
        c = np.linalg.lstsq(A, np.concatenate([rhs, np.sqrt(wa) * ra, np.zeros(n_id)]), rcond=None)[0]
        X = V + np.tensordot(c, ID, 1)
    return c, s, R, t, X


def surface_z(P, T, x, y):
    a, b, c = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]
    den = (b[:, 1] - c[:, 1]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 1] - c[:, 1])
    den = np.where(np.abs(den) < 1e-14, 1e-14, den)
    l1 = ((b[:, 1] - c[:, 1]) * (x - c[:, 0]) + (c[:, 0] - b[:, 0]) * (y - c[:, 1])) / den
    l2 = ((c[:, 1] - a[:, 1]) * (x - c[:, 0]) + (a[:, 0] - c[:, 0]) * (y - c[:, 1])) / den
    l3 = 1 - l1 - l2
    z = l1 * a[:, 2] + l2 * b[:, 2] + l3 * c[:, 2]
    return z[(l1 >= 0) & (l2 >= 0) & (l3 >= 0)].max()


def skin_of(P, T):
    """The head mesh also holds the two visible eyes; the skin is its largest connected part (vertices at the same place count as joined)."""
    parent = list(range(len(P)))

    def root(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    def join(a, b):
        ra, rb = root(a), root(b)
        if ra != rb:
            parent[ra] = rb

    for f in T:
        join(f[0], f[1]), join(f[1], f[2])
    seen = {}
    for i, p in enumerate(np.round(P, 5)):
        k = tuple(p)
        if k in seen:
            join(i, seen[k])
        else:
            seen[k] = i
    roots = [root(i) for i in range(len(P))]
    big = max(set(roots), key=roots.count)
    return np.array([r == big for r in roots])


def eye_fronts(X):
    """The front of each eye (the middle of the 40 most forward iris points). The shipped head's eye bones sit deeper in the head than the
    ICT eyeballs' centres, so the eyes are matched at their fronts, which both have where the lids are."""
    a, b = (X[i:j][np.argsort(-X[i:j, 2])[:40]].mean(0) for i, j in IRISES)
    return (a, b) if a[0] < b[0] else (b, a)


def head_eye_fronts(P, skin):
    """The front of each visible eye of the shipped head (its most forward points, the two small parts beside the skin)."""
    out = []
    for side in (-1, 1):
        part = np.nonzero(~skin & (np.sign(P[:, 0]) == side))[0]
        out.append(P[part][np.argsort(-P[part, 2])[:3]].mean(0))
    return np.array(out)


def mirror_map(P, tol=0.0015):
    j, d = nearest(P * [-1, 1, 1], P)
    return np.where(d < tol, j, np.arange(len(P)))


def quantise(a):
    scale = float(np.abs(a).max()) / 32767 or 1.0
    return np.round(a / scale).astype('<i2'), scale


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--ict', required=True)
    ap.add_argument('--canonical', required=True)
    ap.add_argument('--glb', required=True)
    ap.add_argument('--out', required=True)
    args = ap.parse_args()

    V, F = read_obj(os.path.join(args.ict, 'FaceXModel', 'generic_neutral_mesh.obj'), True)
    ID = np.stack([read_obj(os.path.join(args.ict, 'FaceXModel', f'identity{k:03d}.obj')) - V for k in range(100)])
    EX = np.stack([read_obj(os.path.join(args.ict, 'FaceXModel', f'{n}.obj')) - V for n in EXPRESSIONS])
    T = triangles([f for f in F if max(f) < REGION])
    face_T = T[(T < FACE).all(1)]
    meshes = read_glb(args.glb)
    P, PT = meshes['head']
    H = meshes['hair'][0]

    # 1. the ICT face that matches the shipped head
    skin = skin_of(P, PT)
    ST = PT[skin[PT].all(1)]
    pt = lambda x, y: [x, y, surface_z(P, ST, x, y)]
    fronts = head_eye_fronts(P, skin)
    head_anchors = np.array([*fronts, [0, 1.6517, P[:, 2].max()], pt(-0.0246, 1.6173), pt(0.0246, 1.6173), [0, 1.5706, 0.1177],
                             pt(0, 1.6387), pt(0, 1.6239), pt(0, 1.6079)])
    ict_anchors = lambda X: np.array([*eye_fronts(X), X[IB[30]], X[IB[48]], X[IB[54]], X[IB[8]], X[IB[33]], X[IB[51]], X[IB[57]]])
    c0, s, R, t, X = fit_ict(P[skin & (P[:, 1] > 1.52)], head_anchors, ict_anchors, V, ID)
    Xw = s * X[:REGION] @ R.T + t
    print(f'shipped head in the model: |c0| = {np.linalg.norm(c0):.2f}, largest {np.abs(c0).max():.2f}')

    # 2. identity shapes on the shipped head (metres), skin by closest point, the rest from matched neighbours
    def transfer(points, tri_set, max_d):
        tri, bary, dist = closest_on_mesh(points, Xw, tri_set)
        corner = tri_set[tri]
        D = np.einsum('kpcj,pc->kpj', ID[:K][:, corner], bary) * s @ R.T  # K x points x 3, metres
        ok = dist < max_d
        if (~ok).any():  # the change of the four nearest matched vertices, by inverse distance
            good, lost = points[ok], points[~ok]
            nn = np.argsort(((lost[:, None] - good[None]) ** 2).sum(-1), 1)[:, :4]
            w = 1 / (np.sqrt(((lost[:, None] - good[nn]) ** 2).sum(-1)) + 1e-3)
            w /= w.sum(1, keepdims=True)
            D[:, ~ok] = np.einsum('kpnj,pn->kpj', D[:, np.nonzero(ok)[0][nn]], w)
        return D, dist, ok

    head_D = np.zeros((K, len(P), 3))
    Dskin, dist, ok = transfer(P[skin], T, 0.008)
    head_D[:, skin] = Dskin
    print(f'head skin: {ok.mean() * 100:.0f} % matched within 8 mm (median {np.median(dist) * 1000:.1f} mm)')
    hair_D, hdist, hok = transfer(H, T, 0.03)
    print(f'hair: {hok.mean() * 100:.0f} % within 3 cm')
    eyes_D = np.stack([np.stack(eye_fronts(V + ID[k])) - np.stack(eye_fronts(V)) for k in range(K)]) * s @ R.T  # K x 2 x 3

    # 3. the 468 points of the landmark model on the ICT face
    C = read_obj(args.canonical)
    mp_i = list(MP_IB)
    cc, cs, cR, ct, CX = fit_ict(C, C[mp_i], lambda X: X[[IB[MP_IB[k]] for k in mp_i]], V, ID, maxd=1.5, sub=2)
    ltri, lbary, ldist = closest_on_mesh(C, cs * CX[:FACE] @ cR.T + ct, face_T)
    print(f'landmark points on the ICT face: median {np.median(ldist) * 10:.1f} mm, most {ldist.max() * 10:.1f} mm from the canonical mesh')
    corner = face_T[ltri]
    at = lambda arr: np.einsum('...pcj,pc->...pj', arr[..., corner, :], lbary)
    # the identity shapes past K stay at the shipped head's own weights, so they are part of the mean
    lm_mean = at(V + np.tensordot(c0[K:], ID[K:], 1))
    lm_id, lm_ex = at(ID[:K]), at(EX)

    # write
    os.makedirs(args.out, exist_ok=True)
    blocks, header = [], {
        'version': 1, 'identities': K, 'expressions': EXPRESSIONS, 'landmarks': len(C), 'head': len(P), 'hair': len(H),
        'c0': [round(float(v), 5) for v in c0[:K]], 'units': {'landmarks': 'cm (ICT model space, y up, +z forward, +x subject left)', 'head': 'metres (head model space)'},
        'headEyes': HEAD_EYES, 'eyeFronts': [[round(float(v), 5) for v in f] for f in fronts], 'blocks': [],
        'source': {'ict': 'ICT-FaceKit (MIT), github.com/ICT-VGL/ICT-FaceKit', 'canonical': 'MediaPipe canonical_face_model.obj (Apache-2.0)'},
    }

    def add(name, arr, kind):
        if kind == 'i16':
            q, scale = quantise(np.asarray(arr, float))
            data = q.tobytes()
        elif kind == 'f32':
            data, scale = np.asarray(arr, '<f4').tobytes(), 1
        else:
            data, scale = np.asarray(arr, '<u2').tobytes(), 1
        off = sum(len(b) for b in blocks)
        pad = (-off) % 4
        if pad:
            blocks.append(b'\0' * pad)
            off += pad
        blocks.append(data)
        header['blocks'].append({'name': name, 'type': kind, 'offset': off, 'length': len(data), 'scale': scale, 'shape': list(np.shape(arr))})

    add('lmMean', lm_mean, 'f32')
    add('lmId', lm_id, 'i16')
    add('lmEx', lm_ex, 'i16')
    add('eyes', eyes_D, 'f32')
    add('headId', head_D, 'i16')
    add('hairId', hair_D, 'i16')
    add('headMirror', mirror_map(P), 'u16')
    add('hairMirror', mirror_map(H), 'u16')
    with open(os.path.join(args.out, 'face-model.bin'), 'wb') as f:
        f.write(b''.join(blocks))
    with open(os.path.join(args.out, 'face-model.json'), 'w') as f:
        json.dump(header, f, indent=1)
    print('written', sum(len(b) for b in blocks), 'bytes')


if __name__ == '__main__':
    main()
