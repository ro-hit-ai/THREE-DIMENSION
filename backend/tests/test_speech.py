import io
import wave

from app.tts import FakeSpeechEngine


def say(client, text="Hello there. How are you?", **kw):
    return client.post("/api/speech", json={"text": text, **kw})


def test_voices(client):
    r = client.get("/api/speech/voices")
    assert r.status_code == 200
    assert [v["id"] for v in r.json()["voices"]] == ["Fake One", "Fake Two"]


def test_speech_returns_envelope_and_audio(client):
    r = say(client)
    assert r.status_code == 200
    j = r.json()
    assert r.headers["cache-control"] == "private, no-store"
    assert j["duration"] > 0.5 and j["frame_ms"] == 25
    assert len(j["envelope"]) == len(j["shapes"]) >= j["duration"] / 0.025 - 1
    assert max(j["envelope"]) > 0.8 and all(0 <= v <= 1 for v in j["envelope"])
    assert j["shape_names"] == ["rest", "aa", "oo", "ee"]
    assert any(b["kind"] == "sentence" for b in j["beats"])
    a = client.get(j["audio_url"])
    assert a.status_code == 200 and a.headers["content-type"] == "audio/wav"
    assert a.headers["cache-control"] == "private, no-store"
    with wave.open(io.BytesIO(a.content)) as w:
        assert w.getnchannels() == 1 and w.getsampwidth() == 2


def test_voice_rate_and_emphasis_markers(client, engine):
    r = say(client, "This is *so* good", voice="Fake Two", rate=2)
    assert r.status_code == 200
    assert engine.calls[-1] == ("This is so good", "Fake Two", 2)  # markers are not spoken
    assert any(b["kind"] == "emphasis" for b in r.json()["beats"])


def test_validation(client):
    assert say(client, "").status_code == 422
    assert say(client, "x" * 1001).status_code == 422
    assert say(client, "...").status_code == 422
    assert say(client, "hi", voice="Nobody").json()["error"]["code"] == "unknown_voice"
    assert say(client, "hi", rate=9).status_code == 422
    assert say(client, "hi", avatar_id="../x").status_code == 404
    assert say(client, "hi", avatar_id="0" * 32).status_code == 404


def test_audio_id_must_be_hex(client):
    assert client.get("/api/speech/..%2Fx/audio").status_code in (404, 422)
    assert client.get("/api/speech/" + "a" * 32 + "/audio").status_code == 404


def test_delete_one_and_cleanup_all(client, storage):
    a, b = say(client).json(), say(client).json()
    assert client.delete(f"/api/speech/{a['id']}").status_code == 204
    assert client.get(a["audio_url"]).status_code == 404
    assert client.get(b["audio_url"]).status_code == 200
    assert client.delete(f"/api/speech/{a['id']}").status_code == 404
    assert client.delete("/api/speech").json() == {"deleted": 1}
    assert client.get(b["audio_url"]).status_code == 404
    assert not list(storage.rglob("*.wav"))


def test_audio_is_deleted_with_the_avatar(client, upload, storage):
    from conftest import make_image, to_bytes

    avatar = upload(to_bytes(make_image())).json()
    r = say(client, avatar_id=avatar["id"]).json()
    assert client.get(r["audio_url"]).status_code == 200
    assert list((storage / "avatars" / avatar["id"] / "speech").glob("*.wav"))
    assert client.delete(f"/api/avatars/{avatar['id']}").status_code in (200, 204)
    assert client.get(r["audio_url"]).status_code == 404
    assert not list(storage.rglob("*.wav"))


def test_engine_unavailable(client):
    from app.main import app
    from app.speech import get_engine
    from app.tts import SpeechUnavailable

    class Broken(FakeSpeechEngine):
        def synthesize(self, *a, **k):
            raise SpeechUnavailable("no engine")

    app.dependency_overrides[get_engine] = lambda: Broken()
    r = say(client)
    assert r.status_code == 503 and r.json()["error"]["code"] == "speech_unavailable"


import sys

import pytest


@pytest.mark.skipif(sys.platform != "win32", reason="Windows SAPI voices only exist on Windows")
def test_real_windows_voices_smoke(tmp_path):
    """The real engine, once: lists the installed voices and speaks a short sentence (no one hears it: it goes to a file)."""
    from app.lipsync import analyse_wav
    from app.tts import SapiEngine, SpeechUnavailable

    engine = SapiEngine(tmp_path / "work")
    try:
        voices = engine.voices()
    except SpeechUnavailable:
        pytest.skip("no usable Windows speech engine")
    if not voices:
        pytest.skip("no Windows voices installed")
    info = analyse_wav(engine.synthesize("Hello there.", voices[0].id))
    assert info["duration"] > 0.3 and max(info["envelope"]) > 0.5
    assert not list((tmp_path / "work").glob("*")), "temporary text and audio files are removed"
    with pytest.raises(ValueError):
        engine.synthesize("Hello", "No Such Voice")
