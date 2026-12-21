"""Checks of head files and of head-turn videos that need no web server, video decoder or face detector (plain numbers in)."""

import json
import struct
from pathlib import Path

import pytest

from app.capture import Sample, summarize
from app.headfile import HeadFileError, header_bytes_needed, inspect_head

FIXTURE = Path(__file__).resolve().parents[2] / "frontend" / "test" / "fixtures" / "tiny.gshead"


def test_the_shared_fixture_head_file_is_accepted():
    data = FIXTURE.read_bytes()
    prefix = data[: header_bytes_needed(data[:12])]
    s = inspect_head(prefix, len(data))
    assert (s["vertices"], s["faces"], s["splats"], s["shapes"]) == (4, 2, 3, ["jawOpen"])
    assert "fixture" in s["method"]


def _rebuild(data: bytes, edit) -> bytes:
    hlen = struct.unpack_from("<I", data, 8)[0]
    header = json.loads(data[12:12 + hlen])
    edit(header)
    js = json.dumps(header).encode()
    js += b" " * ((-len(js)) % 4)
    return data[:8] + struct.pack("<I", len(js)) + js + data[12 + hlen:]


@pytest.mark.parametrize("make, message", [
    (lambda d: b"PK\x03\x04" + d[4:], "not a 3D head"),
    (lambda d: d[:4] + struct.pack("<I", 9) + d[8:], "version 9"),
    (lambda d: d[: len(d) - 8], "cut short"),
    (lambda d: _rebuild(d, lambda h: h["counts"].update(splats=0)), "counts"),
    (lambda d: _rebuild(d, lambda h: h["blocks"].pop("splat.binding")), "missing"),
    (lambda d: _rebuild(d, lambda h: h["blocks"]["faces"].update(count=5)), "damaged"),
    (lambda d: _rebuild(d, lambda h: h.update(shapes=["../x"])), "shape names"),
    (lambda d: d[:12] + b"{not json" + d[21:], "not readable"),
])
def test_wrong_or_damaged_head_files_are_refused_with_a_reason(make, message):
    data = make(FIXTURE.read_bytes())
    with pytest.raises(HeadFileError, match=message):
        inspect_head(data[: max(12, header_bytes_needed(data[:12]))], len(data))


VIDEO = {"duration_s": 30, "width": 1080, "height": 1920, "fps": 30}


def turning(n=32, faces=1, width=0.35, sharp=120.0, bright=130.0, left=-0.4, right=0.4):
    """A head that turns from one side to the other and back; the detector loses it at the far ends."""
    out = []
    for k in range(n):
        yaw = left + (right - left) * abs((2 * k / (n - 1)) - 1)
        out.append(Sample(t=k, faces=faces if abs(yaw) < 0.35 else 0, yaw=yaw if abs(yaw) < 0.35 else None,
                          width=width, sharpness=sharp, brightness=bright))
    return out


def by_id(checks):
    return {c["id"]: c for c in checks}


def test_a_good_turning_video_passes():
    c = by_id(summarize(VIDEO, turning()))
    assert c["length"]["status"] == c["resolution"]["status"] == c["face"]["status"] == c["turn"]["status"] == "pass"
    assert not any(x["status"] == "fail" for x in c.values())
    assert set(c) == {"length", "resolution", "face", "turn"}


def test_too_short_too_small_or_no_face_is_rejected():
    for video, samples, which in [
        ({**VIDEO, "duration_s": 3}, turning(), "length"),
        ({**VIDEO, "width": 320, "height": 240}, turning(), "resolution"),
        (VIDEO, [Sample(t=k, faces=0) for k in range(32)], "face"),
    ]:
        c = by_id(summarize(video, samples))
        assert c[which]["status"] == "fail" and c[which]["hard"], which


def test_a_head_that_does_not_turn_gets_advice_not_a_rejection():
    c = by_id(summarize(VIDEO, turning(left=-0.05, right=0.05)))
    assert c["turn"]["status"] == "warn" and not c["turn"]["hard"]
    assert "both" not in c["turn"]["message"] and "shoulder" in c["turn"]["message"]


def test_small_soft_dark_or_crowded_videos_get_advice():
    c = by_id(summarize({**VIDEO, "duration_s": 120, "height": 640, "width": 480},
                        turning(faces=2, width=0.1, sharp=10, bright=30)))
    for k in ("length", "resolution", "others", "size", "sharpness", "light"):
        assert c[k]["status"] == "warn", k
    assert "dark" in c["light"]["message"]
