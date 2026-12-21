import numpy as np
import pytest

from app.lipsync import read_wav
from app.tts import SAMPLE_RATE, FakeSpeechEngine, SapiEngine, SpeechUnavailable, parse_visemes
from app.visemes import mouth_track

LOUD = [0.8] * 40  # one second at 25 ms


def test_lips_meet_for_p_b_m_even_when_the_sound_is_loud():
    track = mouth_track([(0.0, 0), (0.1, 2), (0.4, 21), (0.48, 2), (0.8, 0)], 1.0, 25, LOUD)
    o = track["mouth_open"]
    assert len(o) == len(track["mouth_width"]) == 40
    assert o[17] < 0.02  # 0.4375 s: in the middle of the p
    assert o[10] > 0.7 and o[25] > 0.7  # the vowels round it
    assert o[0] < 0.05 and o[-1] < 0.05
    assert all(0 <= x <= 1 for x in o)


def test_oo_is_round_ee_is_wide_and_aa_opens_most():
    def middle(v):
        t = mouth_track([(0.0, 0), (0.2, v), (0.8, 0)], 1.0, 25, LOUD)
        return t["mouth_open"][20], t["mouth_width"][20]

    aa, oo, ee, f = middle(2), middle(7), middle(6), middle(18)
    assert oo[1] < 0.75 and ee[1] > 1.1 and 0.95 < aa[1] < 1.05
    assert aa[0] > 2 * ee[0] and f[0] < 0.12


def test_louder_opens_wider():
    marks = [(0.0, 0), (0.2, 2), (0.8, 0)]
    assert mouth_track(marks, 1.0, 25, [0.9] * 40)["mouth_open"][20] > mouth_track(marks, 1.0, 25, [0.3] * 40)["mouth_open"][20] + 0.1


def test_nothing_usable_gives_none():
    assert mouth_track([], 1.0, 25, LOUD) is None
    assert mouth_track([(0.0, 0)], 1.0, 25, LOUD) is None
    assert mouth_track([(0.1, 99), (5.0, 2)], 1.0, 25, LOUD) is None
    assert mouth_track([(0.1, 2)], 1.0, 25, []) is None


def test_the_voice_report_is_read_in_file_time_and_odd_lines_are_skipped():
    k = 16000 / SAMPLE_RATE
    assert parse_visemes("0:0\n137:21\n\nnonsense\n1:x\n282:2\n") == [(0.0, 0), (pytest.approx(0.137 * k), 21), (pytest.approx(0.282 * k), 2)]


def test_times_past_the_end_of_the_sound_are_not_believed():
    assert mouth_track([(0.1, 2), (1.4, 0)], 1.0, 25, LOUD) is None


def test_real_windows_voices_report_times_that_fit_their_sound(tmp_path):
    engine = SapiEngine(tmp_path)
    try:
        voices = engine.voices()
    except SpeechUnavailable:
        voices = []
    if not voices:
        pytest.skip("no Windows voices here")
    wav, marks = engine.synthesize_timed("Papa, papa. My mother bought you food.", voices[0].id)
    if not marks:
        pytest.skip("this voice reports no mouth shapes")
    samples, rate = read_wav(wav)

    def loudness(shapes):
        return np.mean([np.sqrt((samples[int(a * rate): int(b * rate)] ** 2).mean()) for (a, v), (b, _) in zip(marks, marks[1:]) if v in shapes and b > a])

    assert loudness({1, 2, 3}) > 2 * loudness({0, 21})


def test_api_sends_the_mouth_track_only_when_the_voice_reports_it(client, engine):
    assert "mouth_open" not in client.post("/api/speech", json={"text": "Hello"}).json()

    def timed(text, voice=None, rate=0):
        return FakeSpeechEngine.synthesize(engine, text, voice, rate), [(0.05, 2), (0.2, 21)]

    engine.synthesize_timed = timed
    r = client.post("/api/speech", json={"text": "Hello"}).json()
    assert len(r["mouth_open"]) == len(r["mouth_width"]) == len(r["envelope"])
