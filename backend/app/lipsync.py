"""Mouth movement from audio: an opening envelope (and a rough 3-shape classification) computed with numpy only.

compute_envelope: RMS per 25 ms window -> noise gate -> normalised by a robust loudness reference -> fast-attack /
slower-release smoothing -> clamped to 0..1. Silence gives all zeros. Louder or quieter recordings give the same range.
classify_shapes: spectral centroid of each voiced window -> 0 rest, 1 "aa" (open), 2 "oo" (round), 3 "ee" (wide).
This is a rough guide for the face, not phoneme recognition.
"""

from __future__ import annotations

import io
import math
import wave

import numpy as np

FRAME_MS = 25
SHAPE_NAMES = ["rest", "aa", "oo", "ee"]
ATTACK_MS = 35.0  # the mouth opens quickly...
RELEASE_MS = 70.0  # ...and closes a little slower
FLOOR = 0.004  # RMS below this (about -48 dBFS) is treated as silence
GATE = 0.08  # after normalising, values below this count as closed


class WavError(ValueError):
    pass


def read_wav(data: bytes) -> tuple[np.ndarray, int]:
    """16-bit PCM WAV bytes -> (mono float32 samples in -1..1, sample rate)."""
    try:
        with wave.open(io.BytesIO(data)) as w:
            channels, width, sr, n = w.getnchannels(), w.getsampwidth(), w.getframerate(), w.getnframes()
            raw = w.readframes(n)
    except (wave.Error, EOFError) as e:
        raise WavError(f"Not a readable WAV file: {e}") from None
    if width != 2:
        raise WavError("Only 16-bit PCM WAV is supported.")
    samples = np.frombuffer(raw, dtype="<i2").astype(np.float32) / 32768.0
    if channels > 1:
        samples = samples[: len(samples) // channels * channels].reshape(-1, channels).mean(axis=1)
    return samples, sr


def _frames(samples: np.ndarray, sr: int, frame_ms: float) -> np.ndarray:
    hop = max(1, int(round(sr * frame_ms / 1000)))
    n_frames = int(math.ceil(len(samples) / hop)) if len(samples) else 0
    padded = np.zeros(n_frames * hop, np.float32)
    padded[: len(samples)] = samples
    return padded.reshape(n_frames, hop)


def compute_envelope(samples: np.ndarray, sr: int, frame_ms: float = FRAME_MS) -> np.ndarray:
    """Mouth-opening envelope, one value per `frame_ms`, each in 0..1."""
    frames = _frames(samples, sr, frame_ms)
    if len(frames) == 0:
        return np.zeros(0, np.float32)
    rms = np.sqrt((frames.astype(np.float64) ** 2).mean(axis=1))
    voiced = rms[rms > FLOOR]
    if len(voiced) == 0:
        return np.zeros(len(frames), np.float32)
    ref = float(np.percentile(voiced, 95))  # robust loudness reference, so one loud pop does not flatten the rest
    v = np.clip(rms / ref, 0.0, 1.2)
    v[rms <= FLOOR] = 0.0
    v = np.clip((v - GATE) / (1 - GATE), 0.0, 1.0) ** 0.8  # gate, then a gentle curve so quiet speech still moves the mouth
    a_up = 1 - math.exp(-frame_ms / ATTACK_MS)
    a_down = 1 - math.exp(-frame_ms / RELEASE_MS)
    out = np.zeros(len(v), np.float32)
    y = 0.0
    for i, x in enumerate(v):
        y += (a_up if x > y else a_down) * (x - y)
        out[i] = y
    return np.clip(out, 0.0, 1.0)


def classify_shapes(samples: np.ndarray, sr: int, envelope: np.ndarray, frame_ms: float = FRAME_MS) -> np.ndarray:
    """Per-frame shape index into SHAPE_NAMES (0 rest, 1 aa, 2 oo, 3 ee) from the spectral centroid (100-4000 Hz)."""
    frames = _frames(samples, sr, frame_ms)
    n = len(frames)
    shapes = np.zeros(n, np.int8)
    if n == 0:
        return shapes
    nfft = 1024
    freqs = np.fft.rfftfreq(nfft, 1 / sr)
    band = (freqs >= 100) & (freqs <= 4000)
    window = np.hanning(frames.shape[1])
    for i in range(n):
        if i >= len(envelope) or envelope[i] < 0.08:
            continue
        spec = np.abs(np.fft.rfft(frames[i] * window, nfft))[band]
        total = spec.sum()
        if total <= 1e-9:
            continue
        centroid = float((freqs[band] * spec).sum() / total)
        shapes[i] = 2 if centroid < 900 else 1 if centroid < 1700 else 3
    # majority filter over 5 frames so the shape does not flicker
    out = shapes.copy()
    for i in range(n):
        win = shapes[max(0, i - 2): i + 3]
        if shapes[i] != 0 and (win != 0).sum() >= 2:
            out[i] = np.bincount(win[win != 0], minlength=4).argmax()
    return out


def analyse_wav(data: bytes, frame_ms: float = FRAME_MS) -> dict:
    """WAV bytes -> {duration, frame_ms, envelope, shapes} ready to send to the browser."""
    samples, sr = read_wav(data)
    env = compute_envelope(samples, sr, frame_ms)
    shapes = classify_shapes(samples, sr, env, frame_ms)
    return {
        "duration": round(len(samples) / sr, 3),
        "frame_ms": frame_ms,
        "envelope": [round(float(x), 3) for x in env],
        "shape_names": SHAPE_NAMES,
        "shapes": [int(x) for x in shapes],
    }
