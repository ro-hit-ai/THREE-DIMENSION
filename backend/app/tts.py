"""Text-to-speech engines behind a small interface.

SapiEngine uses the Windows voices that are already installed (System.Speech, driven through a short PowerShell call).
No Python package and no download is needed. FakeSpeechEngine makes speech-like tones and is what the tests use.

Text is never interpolated into a command line: it goes to PowerShell through a temporary file, and the voice and output
path through environment variables, so nothing a user types can be executed.
"""

from __future__ import annotations

import io
import math
import os
import re
import shutil
import subprocess
import tempfile
import wave
from dataclasses import dataclass
from pathlib import Path
from typing import Protocol

import numpy as np

SAMPLE_RATE = 22050


class SpeechUnavailable(RuntimeError):
    pass


@dataclass(frozen=True)
class Voice:
    id: str  # what the API accepts (the voice name)
    name: str
    culture: str
    gender: str

    def to_dict(self) -> dict:
        return {"id": self.id, "name": self.name, "culture": self.culture, "gender": self.gender}


class SpeechEngine(Protocol):
    name: str

    def voices(self) -> list[Voice]: ...

    def synthesize(self, text: str, voice: str | None = None, rate: int = 0) -> bytes:
        """Return a complete WAV file (16-bit PCM, mono). rate is -5 (slow) .. 5 (fast), 0 = normal."""
        ...


def parse_visemes(report: str) -> list[tuple[float, int]]:
    """Lines "milliseconds:viseme" -> [(seconds, viseme)].

    Windows works these times out as if every file had 16000 samples a second, whatever its real rate (measured with files
    from 8 to 44.1 kHz, both voices, several speeds), so they are brought to the rate of our files.
    """
    scale = 16000 / SAMPLE_RATE / 1000
    return [(int(a) * scale, int(b)) for a, b in re.findall(r"^(\d+):(\d+)\s*$", report, re.MULTILINE)]


# ---------- Windows SAPI ----------

_LIST_SCRIPT = r"""
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.GetInstalledVoices() | Where-Object { $_.Enabled } | ForEach-Object {
  $v = $_.VoiceInfo
  '{0}|{1}|{2}' -f $v.Name, $v.Culture, $v.Gender
}
$s.Dispose()
"""

_SPEAK_SCRIPT = r"""
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
if ($env:AVATAR_TTS_VOICE) { $s.SelectVoice($env:AVATAR_TTS_VOICE) }
$s.Rate = [int]$env:AVATAR_TTS_RATE
$fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(22050, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
$s.SetOutputToWaveFile($env:AVATAR_TTS_OUT, $fmt)
$marks = New-Object System.Collections.ArrayList
$s.add_VisemeReached({ param($o, $e) [void]$marks.Add(('{0}:{1}' -f [int]$e.AudioPosition.TotalMilliseconds, $e.Viseme)) })
$text = [System.IO.File]::ReadAllText($env:AVATAR_TTS_TEXT, [System.Text.Encoding]::UTF8)
$s.Speak($text)
$s.Dispose()
$marks -join "`n"
"""


class SapiEngine:
    name = "windows-sapi"

    def __init__(self, work_dir: Path, timeout: float = 60.0):
        self.work_dir = Path(work_dir)  # temporary files go here (inside storage, on D:), never into the system temp
        self.timeout = timeout
        self._voices: list[Voice] | None = None

    def _powershell(self) -> str:
        exe = shutil.which("powershell") or shutil.which("pwsh")
        if not exe:
            raise SpeechUnavailable("PowerShell was not found, so the Windows voices cannot be used.")
        return exe

    def _run(self, script: str, env_extra: dict[str, str] | None = None) -> str:
        env = {**os.environ, **(env_extra or {})}
        flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        try:
            done = subprocess.run(
                [self._powershell(), "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
                capture_output=True, text=True, encoding="utf-8", timeout=self.timeout, env=env, creationflags=flags,
            )
        except subprocess.TimeoutExpired:
            raise SpeechUnavailable("The speech engine took too long.") from None
        except OSError as e:
            raise SpeechUnavailable(f"Could not start the speech engine: {e}") from None
        if done.returncode != 0:
            # stderr may mention the voice name but never the text: the text only ever travels in a file
            raise SpeechUnavailable("The Windows speech engine reported an error: " + (done.stderr.strip().splitlines() or ["unknown"])[0][:200])
        return done.stdout

    def voices(self) -> list[Voice]:
        if self._voices is None:
            out = self._run(_LIST_SCRIPT)
            found = []
            for line in out.splitlines():
                parts = line.strip().split("|")
                if len(parts) == 3 and parts[0]:
                    found.append(Voice(id=parts[0], name=parts[0], culture=parts[1], gender=parts[2]))
            self._voices = found
        return self._voices

    def synthesize(self, text: str, voice: str | None = None, rate: int = 0) -> bytes:
        return self.synthesize_timed(text, voice, rate)[0]

    def synthesize_timed(self, text: str, voice: str | None = None, rate: int = 0) -> tuple[bytes, list[tuple[float, int]]]:
        """The WAV file, and when each mouth shape (SAPI viseme number) starts in it."""
        if voice is not None and voice not in {v.id for v in self.voices()}:
            raise ValueError("unknown voice")
        self.work_dir.mkdir(parents=True, exist_ok=True)
        fd_t, text_path = tempfile.mkstemp(suffix=".txt", dir=self.work_dir)
        fd_w, wav_path = tempfile.mkstemp(suffix=".wav", dir=self.work_dir)
        os.close(fd_w)
        try:
            with os.fdopen(fd_t, "w", encoding="utf-8") as f:
                f.write(text)
            report = self._run(_SPEAK_SCRIPT, {
                "AVATAR_TTS_TEXT": text_path, "AVATAR_TTS_OUT": wav_path,
                "AVATAR_TTS_VOICE": voice or "", "AVATAR_TTS_RATE": str(int(max(-10, min(10, rate)))),
            })
            data = Path(wav_path).read_bytes()
            if len(data) < 100:
                raise SpeechUnavailable("The speech engine produced no audio.")
            return data, parse_visemes(report)
        finally:
            for p in (text_path, wav_path):
                try:
                    os.unlink(p)
                except OSError:
                    pass


# ---------- fake engine for tests ----------

def make_wav(samples: np.ndarray, sr: int = SAMPLE_RATE) -> bytes:
    pcm = (np.clip(samples, -1, 1) * 32767).astype("<i2")
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes(pcm.tobytes())
    return buf.getvalue()


class FakeSpeechEngine:
    """Speech-like audio without speech: one tone burst per word, with pauses after punctuation."""

    name = "fake"

    def __init__(self, voices: list[Voice] | None = None):
        self._voices = voices or [Voice("Fake One", "Fake One", "en-US", "Female"), Voice("Fake Two", "Fake Two", "en-US", "Male")]
        self.calls: list[tuple[str, str | None, int]] = []

    def voices(self) -> list[Voice]:
        return list(self._voices)

    def synthesize(self, text: str, voice: str | None = None, rate: int = 0) -> bytes:
        if voice is not None and voice not in {v.id for v in self._voices}:
            raise ValueError("unknown voice")
        self.calls.append((text, voice, rate))
        chunks = [np.zeros(int(0.05 * SAMPLE_RATE), np.float32)]
        for word in re.findall(r"\S+", text):
            letters = re.sub(r"\W", "", word) or "a"
            dur = 0.06 * len(letters) + 0.08
            t = np.arange(int(dur * SAMPLE_RATE)) / SAMPLE_RATE
            freq = 300 + (ord(letters[0].lower()) % 10) * 300
            burst = 0.5 * np.sin(2 * math.pi * freq * t) * np.minimum(1, np.minimum(t, dur - t) / 0.02)
            chunks.append(burst.astype(np.float32))
            pause = 0.05 + (0.35 if word[-1] in ".!?" else 0.18 if word[-1] in ",;:" else 0)
            chunks.append(np.zeros(int(pause * SAMPLE_RATE), np.float32))
        return make_wav(np.concatenate(chunks))
