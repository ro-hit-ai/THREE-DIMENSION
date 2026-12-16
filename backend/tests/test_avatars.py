import io

from PIL import Image

from app.faces import Face
from conftest import good_face, make_image, to_bytes


def statuses(body):
    return {c["id"]: c["status"] for c in body["checks"]}


def stored_files(storage):
    return sorted(p for p in storage.rglob("*") if p.is_file() and p.suffix != ".db")


# ---------- happy path and storage ----------

def test_upload_ok_stores_photo_under_random_id_not_uploaded_name(upload, storage):
    r = upload(to_bytes(make_image()), name="../../evil name.jpg")
    assert r.status_code == 201, r.text
    body = r.json()
    assert len(body["id"]) == 32 and int(body["id"], 16) >= 0
    assert body["status"] == "ready"
    assert all(c["status"] in ("pass", "skip") for c in body["checks"])
    assert body["faces"][0]["box"] == [200, 150, 240, 300]
    files = stored_files(storage)
    assert [p.name for p in files] == ["photo.jpg"]
    assert files[0].parent.name == body["id"]
    assert "evil" not in str(files[0])


def test_get_metadata_and_photo(upload, client):
    avatar = upload(to_bytes(make_image())).json()
    meta = client.get(f"/api/avatars/{avatar['id']}")
    assert meta.status_code == 200
    assert meta.json()["checks"] == avatar["checks"]
    photo = client.get(f"/api/avatars/{avatar['id']}/photo")
    assert photo.status_code == 200
    assert photo.headers["content-type"] == "image/jpeg"
    assert "no-store" in photo.headers["cache-control"]
    assert Image.open(io.BytesIO(photo.content)).size == (640, 640)


def test_delete_removes_row_and_all_files(upload, client, storage):
    avatar = upload(to_bytes(make_image())).json()
    (storage / "avatars" / avatar["id"] / "extra.bin").write_bytes(b"derived file")
    assert client.delete(f"/api/avatars/{avatar['id']}").status_code == 204
    assert not (storage / "avatars" / avatar["id"]).exists()
    assert client.get(f"/api/avatars/{avatar['id']}").status_code == 404
    assert client.get(f"/api/avatars/{avatar['id']}/photo").status_code == 404
    assert client.delete(f"/api/avatars/{avatar['id']}").status_code == 404


def test_bad_ids_are_404_and_cannot_escape_storage(client):
    for bad in ["..", "abc", "g" * 32, "%2e%2e%2f"]:
        assert client.get(f"/api/avatars/{bad}").status_code == 404
        assert client.delete(f"/api/avatars/{bad}").status_code in (404, 405)


# ---------- consent and file validation ----------

def test_consent_required(upload, storage):
    for consent in (None, "false", "", "no"):
        r = upload(to_bytes(make_image()), consent=consent)
        assert r.status_code == 400
        assert r.json()["error"]["code"] == "consent_required"
    assert not storage.exists() or stored_files(storage) == []


def test_rejects_non_image_and_unallowed_formats(upload):
    r = upload(b"hello, I am not an image", name="a.jpg")
    assert r.status_code == 415 and r.json()["error"]["code"] == "not_an_image"
    gif = to_bytes(make_image(), "GIF")
    r = upload(gif, name="a.jpg", ctype="image/jpeg")  # lying about name and type
    assert r.status_code == 415 and r.json()["error"]["code"] == "unsupported_type"


def test_rejects_empty_and_too_large(upload, settings):
    assert upload(b"").status_code == 400
    settings.max_upload_mb = 0.001
    r = upload(to_bytes(make_image()))
    assert r.status_code == 413 and r.json()["error"]["code"] == "file_too_large"


def test_rejects_low_resolution(upload):
    r = upload(to_bytes(make_image(300, 300)))
    assert r.status_code == 422
    assert r.json()["error"]["code"] == "resolution_too_low"


def test_rejects_too_many_pixels(upload, settings):
    settings.max_pixels = 100_000
    r = upload(to_bytes(make_image()))
    assert r.status_code == 413


def test_png_with_alpha_and_webp_are_accepted(upload):
    assert upload(to_bytes(make_image(mode="RGBA"), "PNG"), name="a.png", ctype="image/png").status_code == 201
    assert upload(to_bytes(make_image(), "WEBP"), name="a.webp", ctype="image/webp").status_code == 201


# ---------- EXIF ----------

def test_exif_orientation_fixed_and_all_metadata_stripped(upload, client, storage):
    src = make_image(600, 800)
    exif = Image.Exif()
    exif[0x0112] = 6  # rotate 90 degrees clockwise to display
    exif[0x010F] = "SecretCameraMaker"
    exif[0x8825] = {1: "N", 2: (37.0, 25.0, 19.0), 3: "W", 4: (122.0, 5.0, 0.0)}  # GPS
    data = to_bytes(src, "JPEG", exif=exif)
    # precondition: the generated upload really contains orientation and GPS
    reread = Image.open(io.BytesIO(data)).getexif()
    assert reread[0x0112] == 6 and reread.get_ifd(0x8825)

    r = upload(data)
    assert r.status_code == 201, r.text
    saved = (storage / "avatars" / r.json()["id"] / "photo.jpg").read_bytes()
    img = Image.open(io.BytesIO(saved))
    assert img.size == (800, 600)  # orientation applied to the pixels
    assert len(img.getexif()) == 0
    assert not img.getexif().get_ifd(0x8825)
    assert b"Exif" not in saved and b"SecretCameraMaker" not in saved
    assert r.json()["image"] == {"width": 800, "height": 600}


# ---------- face checks ----------

def test_no_face_is_rejected_with_explanation_and_nothing_stored(upload, detector, storage):
    detector.faces = []
    r = upload(to_bytes(make_image()))
    assert r.status_code == 422
    body = r.json()
    assert body["error"]["code"] == "checks_failed"
    assert "No face" in body["error"]["message"]
    assert statuses(body)["one_face"] == "fail"
    assert statuses(body)["face_size"] == "skip"
    assert not (storage / "avatars").exists()


def test_two_faces_rejected(upload, detector):
    detector.faces = [good_face(), good_face()]
    r = upload(to_bytes(make_image()))
    assert r.status_code == 422
    assert statuses(r.json())["one_face"] == "fail"
    assert len(r.json()["faces"]) == 2


def test_small_face_rejected(upload, detector):
    detector.faces = [Face(box=(300, 300, 60, 70), landmarks=good_face().landmarks)]
    r = upload(to_bytes(make_image()))
    assert r.status_code == 422 and statuses(r.json())["face_size"] == "fail"


def test_blurry_photo_rejected(upload):
    r = upload(to_bytes(make_image(blur=10)))
    assert r.status_code == 422 and statuses(r.json())["sharpness"] == "fail"


def test_too_dark_and_too_bright_rejected(upload):
    dark = upload(to_bytes(make_image(brightness=0.15)))
    assert dark.status_code == 422 and statuses(dark.json())["lighting"] == "fail"
    assert "dark" in [c for c in dark.json()["checks"] if c["id"] == "lighting"][0]["message"]
    bright = upload(to_bytes(make_image(brightness=0.3, offset=200)))
    assert bright.status_code == 422 and statuses(bright.json())["lighting"] == "fail"


def test_turned_head_rejected(upload, detector):
    f = good_face()
    f.landmarks["nose"] = (395, 320)  # nose far to one side of the eye midpoint
    detector.faces = [f]
    r = upload(to_bytes(make_image()))
    assert r.status_code == 422 and statuses(r.json())["frontal"] == "fail"


def test_tilted_head_rejected(upload, detector):
    f = good_face()
    f.landmarks["right_eye"] = (290, 200)  # eye line tilted about 31 degrees
    detector.faces = [f]
    f.landmarks["nose"] = (340, 260)
    r = upload(to_bytes(make_image()))
    assert r.status_code == 422 and statuses(r.json())["frontal"] == "fail"


def test_detector_without_landmarks_skips_frontal_check(upload, detector):
    detector.faces = [Face(box=(200, 150, 240, 300))]
    r = upload(to_bytes(make_image()))
    assert r.status_code == 201
    assert statuses(r.json())["frontal"] == "skip"
