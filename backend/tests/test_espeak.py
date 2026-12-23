import sys

import numpy as np
import pytest

from app import tts
from app.lipsync import analyse_wav, read_wav
from app.speech import _system_engine
from app.tts import EspeakEngine, SapiEngine, SpeechUnavailable, ipa_viseme
from app.visemes import mouth_track


def real():
    engine = EspeakEngine()
    try:
        engine.voices()
    except SpeechUnavailable:
        pytest.skip("eSpeak NG is not on this computer")
    return engine


def test_sounds_become_mouth_shapes():
    assert [ipa_viseme(s) for s in ["p", "ˈɑː", "ˈaɪ", "tʃ", "t", "ˌoʊ", "", "ˈɛɹ"]] == [21, 2, 11, 16, 19, 8, 0, 4]
    assert ipa_viseme("ʔ") is None


def test_the_engine_fits_the_system(tmp_path, monkeypatch):
    for platform, engine in (("win32", SapiEngine), ("linux", EspeakEngine)):
        monkeypatch.setattr(sys, "platform", platform)
        _system_engine.cache_clear()
        assert isinstance(_system_engine(tmp_path, tmp_path, tmp_path).system, engine)
    _system_engine.cache_clear()


def test_a_missing_library_is_explained(tmp_path, monkeypatch):
    worker = tmp_path / "worker.py"
    worker.write_text("import sys; sys.exit(2)")
    monkeypatch.setattr(tts, "_WORKER", worker)
    with pytest.raises(SpeechUnavailable, match="apt install espeak-ng"):
        EspeakEngine().voices()


def test_unknown_voice():
    with pytest.raises(ValueError):
        EspeakEngine().synthesize("Hello", "No Such Voice")


def test_every_voice_speaks():
    engine = real()
    sounds = {v.id: engine.synthesize("Hello there.", v.id) for v in engine.voices()}
    assert len(set(sounds.values())) == len(sounds), "the voices differ"
    assert all(analyse_wav(w)["duration"] > 0.3 and max(analyse_wav(w)["envelope"]) > 0.5 for w in sounds.values())


def test_rate_changes_the_length():
    engine = real()
    slow, normal, fast = (analyse_wav(engine.synthesize("This is a sentence of some length.", rate=r))["duration"] for r in (-5, 0, 5))
    assert slow > normal > fast


def test_text_is_only_ever_text():
    engine = real()
    wav, _ = engine.synthesize_timed("--check <b>5 < 6</b> $(id) నమస్తే 🙂 \0 end")
    assert analyse_wav(wav)["duration"] > 0.5


def test_mouth_times_fit_the_sound():
    wav, marks = real().synthesize_timed("Papa, papa. My mother bought you food.")
    samples, rate = read_wav(wav)

    def loudness(shapes):
        return np.mean([np.sqrt((samples[int(a * rate): int(b * rate)] ** 2).mean()) for (a, v), (b, _) in zip(marks, marks[1:]) if v in shapes and b - a > 0.005])

    assert loudness({1, 2, 3}) > 2 * loudness({0, 21})
    info = analyse_wav(wav)
    mouth = mouth_track(marks, info["duration"], info["frame_ms"], info["envelope"])
    assert mouth and max(mouth["mouth_open"]) > 0.5 and min(mouth["mouth_width"]) < 0.85
