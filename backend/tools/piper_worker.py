"""Speaks one text with a Piper voice (https://github.com/OHF-Voice/piper1-gpl), a neural voice that runs on the CPU, offline.

Run by PiperEngine (app/tts.py) with the Python of Piper's own environment, so its packages stay out of the project's. See docs/SPEECH.md.

    python piper_worker.py voice.onnx 1.0 < text      1.0: length of the speech (2 = half as fast); the text is UTF-8 on standard input

Output: as espeak_worker.py: one line of JSON {"rate", "sounds": [[sample, "phonetic symbol"], ...]}, then 16-bit mono samples.
"""

import json
import sys

STRESS, LONG = "ˈˌ", "ː"


def sounds_of(alignments, at: int) -> list:
    """[(symbol, samples)] -> [[start, symbol]]; "" is a pause. A stress mark's time belongs to the sound after it, that of a length mark
    and of the gap between two words to the sound before it: the mouth does not close there."""
    out, start = [], None
    for symbol, samples in alignments:
        here, at = at, at + int(samples)
        if symbol in STRESS:
            start = here if start is None else start
            continue
        if symbol == LONG or (symbol == " " and out):
            continue
        out.append([here if start is None else start, symbol if symbol[0].isalpha() else ""])
        start = None
    return out


def main() -> int:
    try:
        from piper_tts import PiperVoice, SynthesisConfig
        voice = PiperVoice.load(sys.argv[1], include_alignments=True)
    except (ImportError, OSError) as e:
        print(e, file=sys.stderr)
        return 2
    text = sys.stdin.buffer.read().decode("utf-8", "ignore").replace("\0", " ")
    pcm, sounds, rate = bytearray(), [], 22050
    for chunk in voice.synthesize(text, SynthesisConfig(length_scale=float(sys.argv[2])), include_alignments=True):
        rate = chunk.sample_rate
        if chunk.phoneme_alignments:
            sounds += sounds_of([(a.phoneme, a.num_samples) for a in chunk.phoneme_alignments], len(pcm) // 2)
        pcm += chunk.audio_int16_bytes
    sys.stdout.buffer.write(json.dumps({"rate": rate, "sounds": sounds}).encode() + b"\n" + bytes(pcm))
    return 0


if __name__ == "__main__":
    sys.exit(main())
