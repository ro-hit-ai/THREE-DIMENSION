import importlib.util

import numpy as np
import pytest

from app.config import get_settings
from app.lipsync import analyse_wav, read_wav
from app.tts import _PIPER_WORKER, FakeSpeechEngine, PiperEngine, SpeechUnavailable, Voices, earlier
from app.visemes import mouth_track


def real():
    s = get_settings()
    engine = PiperEngine(s.piper_python, s.piper_voices)
    if not engine.voices():
        pytest.skip("Piper is not installed (optional)")
    return engine


@pytest.fixture
def pretend(tmp_path):
    """An engine with a voice file but no Piper behind it."""
    python = tmp_path / "python"
    python.write_text("#!/bin/sh\nexit 2\n")
    python.chmod(0o755)
    for name in ("en_US-joe-medium.onnx", "en_US-joe-medium.onnx.json", "en_GB-half-low.onnx"):
        (tmp_path / name).write_text("{}")
    return PiperEngine(python, tmp_path)


def test_voices_need_piper_and_both_files(pretend, tmp_path):
    assert [(v.id, v.name, v.culture, v.gender) for v in pretend.voices()] == [("piper:en_US-joe-medium", "Joe, natural", "en-US", "Male")]
    assert PiperEngine(tmp_path / "none", tmp_path).voices() == []


def test_kristin_is_a_female_voice(pretend, tmp_path):
    for name in ("en_US-kristin-medium.onnx", "en_US-kristin-medium.onnx.json"):
        (tmp_path / name).write_text("{}")
    assert [(v.name, v.gender) for v in pretend.voices()] == [("Joe, natural", "Male"), ("Kristin, natural", "Female")]


def test_a_broken_piper_is_explained(pretend):
    with pytest.raises(SpeechUnavailable):
        pretend.synthesize("Hello")


def test_the_voice_chooses_the_engine(pretend, tmp_path):
    class System(FakeSpeechEngine):
        def synthesize_timed(self, *a):
            return self.synthesize(*a), []

    system = System()
    both = Voices(pretend, system)
    assert [v.id for v in both.voices()] == ["piper:en_US-joe-medium", "Fake One", "Fake Two"]
    both.synthesize("Hello", "Fake Two")
    assert system.calls == [("Hello", "Fake Two", 0)]
    for unknown in ("piper:nobody", "nobody"):
        with pytest.raises(ValueError):
            both.synthesize("Hello", unknown)
    with pytest.raises(SpeechUnavailable):
        both.synthesize("Hello")  # none asked for: Piper's, which is broken here
    Voices(PiperEngine(tmp_path / "none", tmp_path), system).synthesize("Hello")
    assert len(system.calls) == 2, "without Piper the system speaks"


def test_times_of_marks_go_to_their_sound():
    spec = importlib.util.spec_from_file_location("piper_worker", _PIPER_WORKER)
    worker = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(worker)
    said = [("^", 10), ("p", 5), ("ˈ", 3), ("ɑ", 4), ("ː", 2), (" ", 1), ("m", 5), (",", 6), (" ", 7), ("aɪ", 8), ("$", 9)]
    assert worker.sounds_of(said, 100) == [[100, ""], [110, "p"], [115, "ɑ"], [125, "m"], [130, ""], [143, "aɪ"], [151, ""]]


def test_marks_that_come_late_are_moved():
    marks = [(0.0, 0), (0.03, 21), (0.1, 1), (0.5, 0)]
    assert earlier(marks, 0) == marks
    assert earlier(marks, 0.04) == [(0.0, 21), (pytest.approx(0.06), 1), (pytest.approx(0.46), 0)]
    assert earlier([], 0.04) == []


@pytest.mark.parametrize("person", ["joe", "kristin"])
def test_real_voice_times_fit_the_sound(person):
    engine = real()
    voice = f"piper:en_US-{person}-medium"
    if voice not in [v.id for v in engine.voices()]:
        pytest.skip(f"the voice {person} is not installed (optional)")
    wav, marks = engine.synthesize_timed("Papa, papa. My mother bought you food.", voice)
    samples, rate = read_wav(wav)

    def loudness(shapes):
        return np.mean([np.sqrt((samples[int(a * rate): int(b * rate)] ** 2).mean()) for (a, v), (b, _) in zip(marks, marks[1:]) if v in shapes and b - a > 0.005])

    assert loudness({1, 2, 3}) > 2 * loudness({0, 21})
    info = analyse_wav(wav)
    mouth = mouth_track(marks, info["duration"], info["frame_ms"], info["envelope"])
    assert mouth and max(mouth["mouth_open"]) > 0.5 and min(mouth["mouth_open"]) == 0
    assert analyse_wav(engine.synthesize("Papa, papa. My mother bought you food.", voice, rate=5))["duration"] < info["duration"]
