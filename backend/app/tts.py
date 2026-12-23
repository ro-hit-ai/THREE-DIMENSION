"""Text-to-speech engines behind a small interface.

SapiEngine uses the Windows voices that are already installed (System.Speech, driven through a short PowerShell call).
No Python package and no download is needed. EspeakEngine is the same idea on Linux: the eSpeak NG library that comes with
the system. FakeSpeechEngine makes speech-like tones and is what the tests use.

Text is never interpolated into a command line: it goes to PowerShell through a temporary file, and the voice and output
path through environment variables, so nothing a user types can be executed.
"""

from __future__ import annotations

import io
import json
import math
import os
import re
import shutil
import subprocess
import sys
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


# ---------- eSpeak NG (Linux) ----------

_WORKER = Path(__file__).resolve().parents[1] / "tools" / "espeak_worker.py"

# phonetic symbols -> the mouth shape numbers of visemes.py; the longest match at the start of a sound counts
_IPA_VISEMES = {
    "aɪ": 11, "aʊ": 9, "ɔɪ": 10, "oʊ": 8, "əʊ": 8,
    **dict.fromkeys(["æ", "ə", "ʌ", "ɐ"], 1), **dict.fromkeys(["a", "ɑ"], 2), **dict.fromkeys(["ɔ", "ɒ"], 3),
    **dict.fromkeys(["e", "ɛ", "ʊ"], 4), **dict.fromkeys(["ɜ", "ɚ", "ɝ"], 5), **dict.fromkeys(["i", "ɪ", "j", "ᵻ"], 6),
    **dict.fromkeys(["w", "u"], 7), "o": 8, "h": 12, **dict.fromkeys(["ɹ", "r", "ɾ"], 13), **dict.fromkeys(["l", "ɫ"], 14),
    **dict.fromkeys(["s", "z"], 15), **dict.fromkeys(["ʃ", "ʒ", "tʃ", "dʒ"], 16), **dict.fromkeys(["θ", "ð"], 17),
    **dict.fromkeys(["f", "v"], 18), **dict.fromkeys(["t", "d", "n"], 19), **dict.fromkeys(["k", "ɡ", "g", "ŋ", "x"], 20),
    **dict.fromkeys(["p", "b", "m"], 21),
}


def ipa_viseme(sound: str) -> int | None:
    """The mouth shape of a phonetic symbol; 0 for a pause, None for one that is not known (the shape before it stays)."""
    sound = sound.strip().lstrip("ˈˌ")
    if not sound:
        return 0
    return _IPA_VISEMES.get(sound[:2], _IPA_VISEMES.get(sound[:1]))


def _run_worker(command: list[str], text: str, timeout: float, missing: str) -> bytes:
    """Runs a speech helper. The text goes through standard input, so it is never part of a command line. Exit code 2: `missing`."""
    try:
        done = subprocess.run(command, input=text.encode("utf-8", "ignore"), capture_output=True, timeout=timeout)
    except subprocess.TimeoutExpired:
        raise SpeechUnavailable("The speech engine took too long.") from None
    except OSError as e:
        raise SpeechUnavailable(f"Could not start the speech engine: {e}") from None
    if done.returncode == 2:
        raise SpeechUnavailable(missing)
    if done.returncode != 0:
        raise SpeechUnavailable("The speech engine reported an error.")
    return done.stdout


def _read_worker(output: bytes) -> tuple[bytes, list[tuple[float, int]]]:
    """A speech helper's output -> the WAV file, and when each mouth shape (numbers of visemes.py) starts in it."""
    head, _, pcm = output.partition(b"\n")
    if len(pcm) < 100:
        raise SpeechUnavailable("The speech engine produced no audio.")
    info = json.loads(head)
    marks = [(sample / info["rate"], ipa_viseme(sound)) for sample, sound in info["sounds"]]
    return pcm_wav(pcm, info["rate"]), [(t, v) for t, v in marks if v is not None]


class EspeakEngine:
    """The eSpeak NG voices of the system, through tools/espeak_worker.py. Clear, but it sounds like a computer."""

    name = "espeak-ng"
    _VOICES = {  # eSpeak's own names; the first one speaks when none is asked for (the avatar is a man)
        "en-us+m3": Voice("en-us+m3", "US English 1", "en-US", "Male"),
        "en-us+f2": Voice("en-us+f2", "US English 2", "en-US", "Female"),
        "en+m3": Voice("en+m3", "British English 1", "en-GB", "Male"),
        "en+f2": Voice("en+f2", "British English 2", "en-GB", "Female"),
    }

    def __init__(self, timeout: float = 60.0):
        self.timeout = timeout
        self._checked = False

    def _run(self, *args: str, text: str = "") -> bytes:
        return _run_worker([sys.executable, str(_WORKER), *args], text, self.timeout,
                           "The eSpeak NG voices were not found. Install them (Ubuntu: sudo apt install espeak-ng) and restart the backend.")

    def voices(self) -> list[Voice]:
        if not self._checked:
            self._run("--check")
            self._checked = True
        return list(self._VOICES.values())

    def synthesize(self, text: str, voice: str | None = None, rate: int = 0) -> bytes:
        return self.synthesize_timed(text, voice, rate)[0]

    def synthesize_timed(self, text: str, voice: str | None = None, rate: int = 0) -> tuple[bytes, list[tuple[float, int]]]:
        """The WAV file, and when each mouth shape (numbers of visemes.py) starts in it."""
        if voice is not None and voice not in self._VOICES:
            raise ValueError("unknown voice")
        words_a_minute = round(165 * 1.1 ** max(-10, min(10, rate)))
        return _read_worker(self._run(voice or next(iter(self._VOICES)), str(words_a_minute), text=text))


# ---------- Piper (optional) ----------

_PIPER_WORKER = _WORKER.with_name("piper_worker.py")


def earlier(marks: list[tuple[float, int]], seconds: float) -> list[tuple[float, int]]:
    """The marks moved forward in time; of those that would start before the sound does, only the last is kept, at 0."""
    moved = [(t - seconds, v) for t, v in marks]
    before = [v for t, v in moved if t <= 0]
    return [(0.0, v) for v in before[-1:]] + [(t, v) for t, v in moved if t > 0]


class PiperEngine:
    """Natural-sounding neural voices, offline on the CPU. Piper lives in an environment of its own; see docs/SPEECH.md."""

    name = "piper"
    _GENDER = {"joe": "Male", "norman": "Male", "kristin": "Female"}
    _LATE = {"kristin": 0.04}  # seconds her sounds are reported after they are heard: measured on 18 clips (30 to 50 ms); Joe's fit

    def __init__(self, python: Path, folder: Path, timeout: float = 120.0):
        self.python, self.folder, self.timeout = Path(python), Path(folder), timeout

    def _files(self) -> dict[str, Path]:
        """Voice id -> model file, for every voice whose two files are there. None when Piper itself is not installed."""
        if not self.python.is_file():
            return {}
        return {f"piper:{p.stem}": p for p in sorted(self.folder.glob("*.onnx")) if p.with_name(p.name + ".json").is_file()}

    @staticmethod
    def _person(model: Path) -> str:
        """en_US-joe-medium -> joe"""
        culture, _, rest = model.stem.partition("-")
        return rest.rpartition("-")[0] or rest or culture

    def voices(self) -> list[Voice]:
        found = []
        for id_, p in self._files().items():  # en_US-joe-medium
            culture = p.stem.partition("-")[0]
            person = self._person(p)
            found.append(Voice(id_, f"{person.replace('_', ' ').title()}, natural", culture.replace("_", "-"), self._GENDER.get(person, "Unknown")))
        return found

    def synthesize(self, text: str, voice: str | None = None, rate: int = 0) -> bytes:
        return self.synthesize_timed(text, voice, rate)[0]

    def synthesize_timed(self, text: str, voice: str | None = None, rate: int = 0) -> tuple[bytes, list[tuple[float, int]]]:
        files = self._files()
        if not files or (voice is not None and voice not in files):
            raise ValueError("unknown voice")
        model = files[voice or next(iter(files))]
        slower = 1.1 ** -max(-10, min(10, rate))
        wav, marks = _read_worker(_run_worker([str(self.python), str(_PIPER_WORKER), str(model), f"{slower:.3f}"], text, self.timeout,
                                              "The Piper voice could not be loaded. See docs/SPEECH.md."))
        return wav, earlier(marks, self._LATE.get(self._person(model), 0.0))


class Voices:
    """Piper's voices, when there are any, before those of the system. The first one speaks when none is asked for."""

    def __init__(self, piper: PiperEngine, system: SpeechEngine):
        self.piper, self.system = piper, system
        self.name = system.name

    def voices(self) -> list[Voice]:
        natural = self.piper.voices()
        try:
            return natural + self.system.voices()
        except SpeechUnavailable:
            if natural:
                return natural
            raise

    def synthesize(self, text: str, voice: str | None = None, rate: int = 0) -> bytes:
        return self.synthesize_timed(text, voice, rate)[0]

    def synthesize_timed(self, text: str, voice: str | None = None, rate: int = 0) -> tuple[bytes, list[tuple[float, int]]]:
        natural = self.piper.voices()
        use_piper = natural if voice is None else voice.startswith("piper:")
        return (self.piper if use_piper else self.system).synthesize_timed(text, voice, rate)


# ---------- fake engine for tests ----------

def make_wav(samples: np.ndarray, sr: int = SAMPLE_RATE) -> bytes:
    return pcm_wav((np.clip(samples, -1, 1) * 32767).astype("<i2").tobytes(), sr)


def pcm_wav(pcm: bytes, sr: int) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
        w.writeframes(pcm)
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
