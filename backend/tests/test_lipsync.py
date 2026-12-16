import numpy as np

from app.beats import clean_text, compute_beats, text_events
from app.lipsync import WavError, analyse_wav, classify_shapes, compute_envelope, read_wav
from app.tts import make_wav
import pytest

SR = 22050


def tone(freq, dur, amp=0.5):
    t = np.arange(int(dur * SR)) / SR
    return (amp * np.sin(2 * np.pi * freq * t)).astype(np.float32)


def test_silence_gives_zeros():
    env = compute_envelope(np.zeros(SR, np.float32), SR)
    assert len(env) == 41  # 1 s / 25 ms windows, the last one partial
    assert env.max() == 0


def test_very_quiet_noise_is_silence():
    rng = np.random.default_rng(0)
    env = compute_envelope((rng.standard_normal(SR) * 0.0005).astype(np.float32), SR)
    assert env.max() == 0


def test_steady_tone_opens_and_stays_open():
    env = compute_envelope(tone(300, 1.0), SR)
    assert env[10:-1].min() > 0.85 and env.max() <= 1.0
    assert env[0] < env[5]  # opens over a few frames (attack smoothing), not instantly


def test_burst_rises_then_falls_back_to_zero():
    sig = np.concatenate([np.zeros(SR // 2), tone(300, 0.3), np.zeros(SR // 2)]).astype(np.float32)
    env = compute_envelope(sig, SR)
    peak = int(env.argmax())
    assert 0.5 <= peak * 0.025 <= 0.85
    assert env.max() > 0.9
    assert env[:18].max() < 0.05  # closed before the burst
    assert env[-5:].max() < 0.05  # closed again after it
    assert (env >= 0).all() and (env <= 1).all()


def test_loudness_is_normalised():
    loud = compute_envelope(tone(300, 0.5, 0.8), SR)
    quiet = compute_envelope(tone(300, 0.5, 0.08), SR)
    assert abs(loud.max() - quiet.max()) < 0.1


def test_empty_audio():
    assert len(compute_envelope(np.zeros(0, np.float32), SR)) == 0


def test_shapes_by_pitch():
    for f, shape in ((400, 2), (1200, 1), (2600, 3)):
        sig = tone(f, 0.5)
        env = compute_envelope(sig, SR)
        shapes = classify_shapes(sig, SR, env)
        assert np.bincount(shapes[8:-1]).argmax() == shape
    silent = np.zeros(SR, np.float32)
    assert classify_shapes(silent, SR, compute_envelope(silent, SR)).max() == 0


def test_wav_roundtrip_and_errors():
    data = make_wav(tone(300, 0.2))
    s, sr = read_wav(data)
    assert sr == SR and abs(len(s) - int(0.2 * SR)) <= 1
    info = analyse_wav(data)
    assert info["duration"] == pytest.approx(0.2, abs=0.01)
    assert len(info["envelope"]) == len(info["shapes"]) == 9
    with pytest.raises(WavError):
        read_wav(b"not a wav")


# ---------- beats ----------

def test_clean_text():
    assert clean_text("Hello   *big*\nworld") == "Hello big world"


def test_text_events():
    ev = text_events("Hello, this is GREAT. Really *good* stuff!")
    kinds = [(e["kind"], e["strength"]) for e in ev]
    assert ("sentence", 0.8) in kinds and ("sentence", 1.0) in kinds and ("clause", 0.4) in kinds
    assert sum(1 for e in ev if e["kind"] == "emphasis") == 2  # GREAT and *good*
    assert [e["char"] for e in ev] == sorted(e["char"] for e in ev)
    assert text_events("Version 3.5 is fine") == []  # a decimal point is not a sentence end


def test_beats_snap_to_pauses():
    # word, pause, word, pause: the sentence mark after "one." should land at the first pause
    sig = np.concatenate([tone(300, 0.4), np.zeros(int(0.4 * SR)), tone(300, 0.4)]).astype(np.float32)
    info = analyse_wav(make_wav(sig))
    beats = compute_beats("one. two.", info["envelope"], info["frame_ms"])
    assert len(beats) == 2
    assert beats[0]["t"] == pytest.approx(0.4, abs=0.15)
    assert beats[1]["t"] == pytest.approx(1.2, abs=0.15)


def test_no_beats_for_plain_text_or_silence():
    info = analyse_wav(make_wav(tone(300, 0.5)))
    assert compute_beats("hello there", info["envelope"], info["frame_ms"]) == []
    assert compute_beats("Hello.", [0.0] * 20, 25) == []
