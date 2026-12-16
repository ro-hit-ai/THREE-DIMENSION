"""Detection plausibility, multi-size search, merging, and the new face checks. Generated images only."""

import numpy as np
import pytest

from app.faces import Face, YuNetDetector, assess_face, landmark_problems, skin_fraction
from conftest import good_face, make_image, to_bytes

SKIN_BGR = (140, 172, 224)  # a light skin tone in BGR


def skin_image(w=640, h=640):
    img = np.zeros((h, w, 3), np.uint8)
    img[:] = SKIN_BGR
    return img


# ---------- landmark geometry ----------

def test_normal_geometry_has_no_problems():
    assert landmark_problems(good_face()) == []


def lm(**over):
    base = dict(good_face().landmarks)
    base.update(over)
    return Face(box=good_face().box, score=0.99, landmarks=base)


def test_implausible_geometry_is_named():
    assert any("nose is not below" in p for p in landmark_problems(lm(nose=(340, 200))))        # nose above the eyes
    assert any("mouth is not below the nose" in p for p in landmark_problems(lm(mouth_right=(300, 300), mouth_left=(380, 300))))
    assert any("too close to the eyes" in p for p in landmark_problems(lm(nose=(340, 275), mouth_right=(300, 285), mouth_left=(380, 285))))
    assert any("eyes are not" in p for p in landmark_problems(lm(right_eye=(390, 260), left_eye=(290, 260))))  # swapped
    far = Face(box=(0, 0, 3000, 3000), landmarks=good_face().landmarks)
    assert any("wrong distance" in p for p in landmark_problems(far))                          # eyes tiny compared with the box
    wide = Face(box=(290, 150, 105, 300), landmarks=good_face().landmarks)
    assert any("wrong distance" in p for p in landmark_problems(wide))
    assert any("outside the box" in p for p in landmark_problems(lm(nose=(900, 320))))


def test_a_tilted_face_is_still_plausible():
    # the whole landmark set rolled by 25 degrees about the face centre
    a = np.radians(25)
    c = np.array([340.0, 300.0])
    R = np.array([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]])
    rolled = {k: tuple(R @ (np.array(v) - c) + c) for k, v in good_face().landmarks.items()}
    assert landmark_problems(Face(box=good_face().box, landmarks=rolled)) == []


# ---------- skin ----------

def test_skin_fraction_high_on_skin_low_on_other_colours():
    box = (100, 100, 300, 360)
    assert skin_fraction(skin_image(), box) > 0.9
    green = np.zeros((640, 640, 3), np.uint8); green[:] = (60, 160, 60)
    blue = np.zeros((640, 640, 3), np.uint8); blue[:] = (220, 120, 60)
    assert skin_fraction(green, box) < 0.05 and skin_fraction(blue, box) < 0.05
    noise = np.random.default_rng(0).integers(0, 256, (640, 640, 3), dtype=np.uint8)
    assert skin_fraction(noise, box) < 0.12


def test_skin_fraction_handles_boxes_partly_or_fully_outside():
    assert skin_fraction(skin_image(), (-500, -500, 100, 100)) == 0.0
    assert skin_fraction(skin_image(100, 100), (60, 60, 300, 300)) >= 0.0


def test_assess_face_reports_each_reason():
    ok = Face(box=good_face().box, score=0.95, landmarks=good_face().landmarks)
    assert assess_face(skin_image(), ok, 0.75) == []
    assert any("only 60% sure" in p for p in assess_face(skin_image(), Face(box=ok.box, score=0.6, landmarks=ok.landmarks), 0.75))
    green = np.zeros((640, 640, 3), np.uint8); green[:] = (60, 160, 60)
    assert any("skin-coloured" in p for p in assess_face(green, ok, 0.75))


# ---------- multi-size search with a stub model ----------

class SizeStub:
    """Behaves like the model: finds a face (fixed in the PHOTO, as fractions) only when the image it is given is small enough."""

    def __init__(self, max_long=10**9, scores=None):
        self.size = None
        self.calls = []
        self.max_long = max_long
        self.scores = scores or {}

    def setInputSize(self, size):
        self.size = tuple(size)

    def detect(self, img):
        h, w = img.shape[:2]
        self.calls.append((w, h))
        if max(w, h) > self.max_long:
            return 1, None
        fx, fy, fw, fh = 0.35, 0.2, 0.3, 0.4
        pts = {"right_eye": (0.43, 0.35), "left_eye": (0.57, 0.35), "nose": (0.5, 0.45), "mouth_right": (0.44, 0.52), "mouth_left": (0.56, 0.52)}
        row = [fx * w, fy * h, fw * w, fh * h]
        for v in pts.values():
            row += [v[0] * w, v[1] * h]
        row.append(self.scores.get(max(w, h), 0.95))
        return 1, np.array([row], np.float32)


def det(stub, **kw):
    d = YuNetDetector("unused.onnx", **kw)
    d._load = lambda: stub
    return d


def test_working_sizes_cover_large_and_small_faces_and_never_blow_up_small_photos():
    d = YuNetDetector("x.onnx")
    big = d.working_sizes(4000, 3000)
    assert big[0] == (1600, 1200) and max(big[-1]) <= 300 and big == sorted(big, reverse=True)
    small = d.working_sizes(480, 360)
    assert max(small[0]) <= 960, "a small photo is enlarged at most 2x"
    assert len(set(small)) == len(small)
    assert d.working_sizes(1600, 1200)[0] == (1600, 1200)


def test_a_face_found_only_at_a_smaller_size_is_found():
    stub = SizeStub(max_long=700)  # the model "loses" the face in big images
    faces = det(stub).detect(skin_image(2400, 1800))
    assert len(faces) == 1 and faces[0].confident
    assert min(max(c) for c in stub.calls) <= 700 and len(stub.calls) > 1, "it did try smaller sizes"
    x, y, w, h = faces[0].box
    assert (x, y, w, h) == pytest.approx((0.35 * 2400, 0.2 * 1800, 0.3 * 2400, 0.4 * 1800), abs=6)


def test_search_stops_early_when_a_face_is_certain():
    stub = SizeStub()
    faces = det(stub).detect(skin_image(2400, 1800))
    assert len(faces) == 1 and len(stub.calls) == 2, stub.calls  # 1600 px: the face is too big to trust there; 1024 px: certain, so stop


def test_the_same_face_at_several_sizes_is_merged_and_the_best_score_wins():
    stub = SizeStub(scores={1600: 0.8, 1024: 0.84, 640: 0.82, 416: 0.8, 280: 0.8})  # never certain enough to stop
    faces = det(stub).detect(skin_image(2400, 1800))
    assert len(faces) == 1, "five detections of one face are one face"
    assert faces[0].score == pytest.approx(0.84, abs=1e-3)
    assert len(stub.calls) == 5


def test_no_face_anywhere_gives_an_empty_list():
    assert det(SizeStub(max_long=10)).detect(skin_image(1200, 800)) == []


def test_a_detection_with_no_skin_is_returned_but_marked_doubtful():
    nothing = np.zeros((800, 1200, 3), np.uint8)
    faces = det(SizeStub()).detect(nothing)
    assert len(faces) == 1 and not faces[0].confident
    assert any("skin" in p for p in faces[0].problems)
    assert faces[0].to_dict()["confident"] is False and faces[0].to_dict()["problems"]


def test_a_confident_face_beats_a_higher_scoring_doubtful_one():
    class Two(SizeStub):
        def detect(self, img):
            h, w = img.shape[:2]
            _, rows = super().detect(img)
            good = rows[0].copy()
            bad = good.copy()
            bad[0] = 0.05 * w; bad[2] = 0.1 * w; bad[1] = 0.6 * h; bad[3] = 0.15 * h
            bad[4:14] = [0.06 * w, 0.62 * h, 0.08 * w, 0.62 * h, 0.07 * w, 0.64 * h, 0.06 * w, 0.66 * h, 0.08 * w, 0.66 * h]
            bad[14] = 0.99
            good[14] = 0.9
            return 1, np.array([bad, good], np.float32)

    img = skin_image(1600, 1200)
    img[720:900, 80:240] = (60, 160, 60)  # the doubtful one sits on a green patch
    faces = det(Two()).detect(img)
    assert len(faces) == 1 and faces[0].confident and faces[0].box[0] > 400


# ---------- the checks, through the API ----------

def statuses(body):
    return {c["id"]: c["status"] for c in body["checks"]}


def test_a_doubtful_detection_is_not_passed(upload, detector):
    detector.faces = [Face(box=good_face().box, score=0.9, landmarks=good_face().landmarks, problems=["the box contains very little skin-coloured area"])]
    r = upload(to_bytes(make_image()))
    assert r.status_code == 422
    body = r.json()
    assert statuses(body)["one_face"] == "fail"
    assert "not confident" in body["error"]["message"] and "skin-coloured" in body["error"]["message"]
    assert body["faces"][0]["confident"] is False, "the box is still returned so the UI can show it"
    assert statuses(body)["face_size"] == "skip"


def test_small_face_is_accepted_with_a_warning(upload, detector):
    f = good_face()
    detector.faces = [Face(box=(200, 150, 180, 230), landmarks=f.landmarks)]
    r = upload(to_bytes(make_image()))
    assert r.status_code == 201, r.text
    checks = {c["id"]: c for c in r.json()["checks"]}
    assert checks["face_size"]["status"] == "warn"
    assert "small" in checks["face_size"]["message"] and "soft" in checks["face_size"]["message"]


def test_too_small_face_is_rejected_in_plain_words(upload, detector):
    detector.faces = [Face(box=(300, 300, 70, 90), landmarks=good_face().landmarks)]
    r = upload(to_bytes(make_image()))
    assert r.status_code == 422
    msg = {c["id"]: c for c in r.json()["checks"]}["face_size"]["message"]
    assert "too small" in msg and "70 px" in msg


def test_a_big_photo_with_a_big_enough_face_in_pixels_passes_even_if_small_in_proportion(upload, detector):
    f = good_face()
    detector.faces = [Face(box=(200, 150, 300, 300), landmarks=f.landmarks)]
    big = make_image(w=640, h=640)
    assert upload(to_bytes(big)).status_code == 201
