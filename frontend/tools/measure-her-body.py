"""Measures Character > Female's body for long hair (hairHang.js, figure 'her') and writes src/avatar/herBody.js.

Her body and head are moved into the man's rest pose, each vertex by the bones it is bound to (as womanFit.js does): her bone x his bone^-1.
Then, every 2 cm of height and 1 cm across, where her front and back are (arms left out, her own ponytail left out). numpy only.
Run from frontend/: python3 tools/measure-her-body.py
"""
import json, re, struct
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent.parent
MODELS = HERE / 'public' / 'models'
YS = np.round(np.arange(1.0, 1.6401, 0.02), 3)
XS = np.round(np.arange(0.0, 0.2001, 0.01), 3)


def load(path):
    b = path.read_bytes(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); binary = b[20 + n + 8:]
    size = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
    kind = {5126: np.float32, 5123: np.uint16, 5121: np.uint8, 5125: np.uint32}

    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; k = size[a['type']]; t = np.dtype(kind[a['componentType']])
        start = v.get('byteOffset', 0) + a.get('byteOffset', 0); stride = v.get('byteStride') or k * t.itemsize
        raw = np.frombuffer(binary, np.uint8, count=stride * a['count'], offset=start).reshape(a['count'], stride)[:, :k * t.itemsize]
        return np.frombuffer(raw.tobytes(), t).reshape(a['count'], k).astype(float)

    parent = {c: i for i, node in enumerate(j['nodes']) for c in node.get('children', [])}

    def local(node):
        if 'matrix' in node: return np.array(node['matrix']).reshape(4, 4).T
        x, y, z, w = node.get('rotation', [0, 0, 0, 1]); m = np.eye(4)
        m[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                              [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(node.get('scale', [1, 1, 1]))
        m[:3, 3] = node.get('translation', [0, 0, 0]); return m

    def world(i): return world(parent[i]) @ local(j['nodes'][i]) if i in parent else local(j['nodes'][i])
    names = [n.get('name') for n in j['nodes']]
    bones = {n: world(i) for i, n in enumerate(names) if n and n.startswith('Bip01')}

    def mesh(name):
        node = j['nodes'][names.index(name)]; p = j['meshes'][node['mesh']]['primitives'][0]; at = p['attributes']
        joints = [names[i] for i in j['skins'][node['skin']]['joints']]
        w = acc(at['WEIGHTS_0']); w = w / 255 if w.max() > 1.5 else w
        return {'position': acc(at['POSITION']), 'uv': acc(at['TEXCOORD_0']), 'joints': acc(at['JOINTS_0']).astype(int), 'weights': w, 'index': acc(p['indices']).reshape(-1, 3).astype(int), 'names': joints}
    return mesh, bones


def in_man(m, her, man):
    out = np.zeros_like(m['position']); p = np.c_[m['position'], np.ones(len(m['position']))]
    move = {n: man[n] @ np.linalg.inv(her[n]) for n in set(m['names'])}
    for k in range(4):
        mats = np.array([move[m['names'][b]] for b in m['joints'][:, k]])
        out += m['weights'][:, k, None] * np.einsum('nij,nj->ni', mats, p)[:, :3]
    return out


def main():
    her_mesh, her = load(MODELS / 'female01' / 'female01.glb')
    _, man = load(MODELS / 'male08' / 'male08.glb')
    body, head = her_mesh('body'), her_mesh('head')
    arm_bone = re.compile(r'^Bip01_[LR]_(UpperArm|Forearm|Hand|Finger)')
    arm = sum(body['weights'][:, k] * np.array([bool(arm_bone.match(body['names'][b])) for b in body['joints'][:, k]]) for k in range(4)) > 0.5
    tail = (head['uv'][:, 0] > 0.5) & (head['uv'][:, 1] < 0.4) & (head['position'][:, 2] < -0.14)  # her own ponytail: hidden under long hair
    P = np.concatenate([in_man(body, her, man), in_man(head, her, man)])
    tris = np.concatenate([body['index'][~arm[body['index']].any(1)], head['index'][~tail[head['index']].all(1)] + len(body['position'])])
    A = P[tris]
    front, back = [], []
    for y in YS:
        d = A[:, :, 1] - y; ends = []
        for a, b in [(0, 1), (1, 2), (2, 0)]:  # each triangle that the height cuts gives one piece of outline, from one cut edge to the other
            m = d[:, a] * d[:, b] < 0; t = np.where(m, d[:, a] / np.where(m, d[:, a] - d[:, b], 1), 0)
            ends.append((np.where(m[:, None], A[:, a] + (A[:, b] - A[:, a]) * t[:, None], np.nan))[:, [0, 2]])
        ends = np.stack(ends, 1); cut = (~np.isnan(ends[:, :, 0])).sum(1) == 2
        e = ends[cut]; e = np.array([row[~np.isnan(row[:, 0])] for row in e])  # pieces: [n, 2 ends, x z]
        fr, bk = [], []
        for x in XS:
            zs = []
            for sx in (x, -x):
                m = (e[:, 0, 0] - sx) * (e[:, 1, 0] - sx) <= 0
                q = e[m]; dx = q[:, 1, 0] - q[:, 0, 0]; t = np.where(np.abs(dx) > 1e-9, (sx - q[:, 0, 0]) / np.where(np.abs(dx) > 1e-9, dx, 1), 0.5)
                zs.extend(q[:, 0, 1] + (q[:, 1, 1] - q[:, 0, 1]) * t)
            fr.append(round(float(max(zs)), 3) if zs else None); bk.append(round(float(min(zs)), 3) if zs else None)
        front.append(fr); back.append(bk)
    out = HERE / 'src' / 'avatar' / 'herBody.js'
    out.write_text('// Made by tools/measure-her-body.py: Character > Female moved into the man\'s rest pose (womanFit.js), arms and her ponytail left out.\n'
                   f'// Where her front and back are (z, metres) at heights Y and distances X from the middle; null: beside her body. Do not edit by hand.\n'
                   f'export const HER_BODY = {json.dumps({"y": YS.tolist(), "x": XS.tolist(), "front": front, "back": back}, separators=(",", ":"))};\n')
    print(out, len(YS), 'x', len(XS))


if __name__ == '__main__':
    main()
