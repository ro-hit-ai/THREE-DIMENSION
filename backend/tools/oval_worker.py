"""Face-oval worker. Runs in its OWN virtual environment (the one with MediaPipe installed), never in the project's venv.

    <that venv>\\Scripts\\python backend\\tools\\oval_worker.py <face_landmarker.task>   (JPEG bytes on stdin, one JSON line on stdout)

Measures the outline of the face (MediaPipe Face Landmarker, 478 points) as half widths in eye distances, on the face turned level,
at fixed rows below the eye line. Also gives the 468 points of the face in 3D, in eye distances (the 3D face model is fitted to them). It reads the photo from stdin, writes nothing to disk, and refuses every network connection.
It imports nothing from the app, so the app and MediaPipe never share a Python environment (opencv-python-headless vs opencv-contrib).
"""
import json
import socket
import sys


def _no_network(*_a, **_k):
    raise OSError("the oval worker does not use the network")


socket.socket.connect = _no_network  # defence in depth: any attempt fails loudly instead of leaving the machine
socket.getaddrinfo = _no_network

OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109]
LIPS = {"upper_inner": [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308], "lower_inner": [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308]}  # from the right corner to the left
FEATURES = {"nose_right": 64, "nose_left": 294, "nose_base": 2, "lip_top": 0, "lip_bottom": 17, "chin": 152, "iris_right": 468, "iris_left": 473}  # sides of the nose, where it meets the lip, outer edges of the lips; middle of each iris
ROWS = [round(-0.2 + 0.2 * i, 1) for i in range(9)]  # -0.2 .. 1.4 eye distances below the eye line


def frame(P):
    """Eye distance, middle between the irises, direction of the eye line and up, from points in pixels (x, y)."""
    import numpy as np

    re, le = P[468, :2], P[473, :2]  # iris centres
    e = float(np.linalg.norm(le - re))
    d = (le - re) / e
    return e, (re + le) / 2, d, np.array([d[1], -d[0]])


def mesh(P3):
    """The 468 face points as [x, y, z] in eye distances from the middle between the irises: x along the eye line (to the right of the
    picture), y down, z away from the camera (MediaPipe's depth, which is on the scale of x)."""
    e, mid, d, up = frame(P3)
    return [[round(float((p[:2] - mid) @ d / e), 4), round(float(-((p[:2] - mid) @ up) / e), 4), round(float(p[2] / e), 4)] for p in P3[:468]]


def measure(P):
    import numpy as np

    P = P[:, :2]
    re, le = P[468], P[473]  # iris centres
    e = float(np.linalg.norm(le - re))
    mid = (re + le) / 2
    d = (le - re) / e
    up = np.array([d[1], -d[0]])
    Q = np.array([[(p - mid) @ d / e, -((p - mid) @ up) / e] for p in P])
    poly = Q[OVAL]
    half, centre = [], []
    for y in ROWS:
        xs = []
        for i in range(len(poly)):
            a, b = poly[i], poly[(i + 1) % len(poly)]
            if (a[1] - y) * (b[1] - y) < 0:
                xs.append(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]))
        if len(xs) >= 2:
            half.append(round((max(xs) - min(xs)) / 2, 4))
            centre.append(round((max(xs) + min(xs)) / 2, 4))
        else:
            half.append(None)
            centre.append(None)
    return {"half": half, "centre": centre, "chin": round(float(Q[152][1]), 4), "top": round(float(-Q[10][1]), 4), "eye_px": round(e, 1)}


def main():
    import cv2
    import mediapipe as mp
    import numpy as np

    model = sys.argv[1]
    img = cv2.imdecode(np.frombuffer(sys.stdin.buffer.read(), np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        print(json.dumps({"ok": False, "reason": "unreadable image"}))
        return
    V = mp.tasks.vision
    lm = V.FaceLandmarker.create_from_options(V.FaceLandmarkerOptions(
        base_options=mp.tasks.BaseOptions(model_asset_path=model), running_mode=V.RunningMode.IMAGE, num_faces=1))

    def run(bgr):
        h, w = bgr.shape[:2]
        r = lm.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB))))
        return None if not r.face_landmarks else np.array([[p.x * w, p.y * h, p.z * w] for p in r.face_landmarks[0]])  # z: on the scale of x

    P = run(img)
    if P is None:
        print(json.dumps({"ok": False, "reason": "no face found by the landmark model"}))
        return
    main_m = measure(P)
    # stability: the same face at 0.75 size must give the same outline (a landmark model that wobbles is not to be trusted)
    small = cv2.resize(img, None, fx=0.75, fy=0.75, interpolation=cv2.INTER_AREA)
    P2 = run(small)
    spread = mesh_spread = None
    points = mesh(P)
    if P2 is not None:
        m2 = measure(P2)
        diffs = [abs(a - b) for a, b in zip(main_m["half"], m2["half"]) if a is not None and b is not None]
        diffs.append(abs(main_m["chin"] - m2["chin"]))
        spread = round(max(diffs), 4) if diffs else None
        mesh_spread = round(float(np.median(np.linalg.norm(np.array(points) - np.array(mesh(P2)), axis=1))), 4)  # the same face at 0.75 size
    at = lambda i: [round(float(v), 2) for v in P[i, :2]]
    lips = {**{k: [at(i) for i in v] for k, v in LIPS.items()}, "upper_outer": at(0), "lower_outer": at(17)}
    print(json.dumps({"ok": True, **main_m, "spread": spread, "lips": lips, "features": {k: at(i) for k, i in FEATURES.items()}, "mesh": points, "mesh_spread": mesh_spread}))


if __name__ == "__main__":
    try:
        main()
    except Exception as ex:  # report, never crash the app's request
        print(json.dumps({"ok": False, "reason": f"{type(ex).__name__}: {str(ex)[:200]}"}))
