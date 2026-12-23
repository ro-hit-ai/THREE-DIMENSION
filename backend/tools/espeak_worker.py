"""Speaks one text with the eSpeak NG library of the system (libespeak-ng, part of Ubuntu and most Linux desktops).

Run by EspeakEngine (app/tts.py) as a separate process: the library keeps global state, and a crash in it must not stop the backend.
Standard library only.

    python espeak_worker.py --check                  exit code 0 when the library can be used
    python espeak_worker.py en-us+m3 165 < text      words a minute; the text is UTF-8 on standard input

Output: one line of JSON {"rate", "sounds": [[sample, "phonetic symbol"], ...]}, then the sound as 16-bit mono samples.
"""

import ctypes as C
import ctypes.util
import json
import sys

SYNCHRONOUS, PHONEME_EVENTS, PHONEME_IPA, DONT_EXIT = 2, 1, 2, 0x8000
UTF8, RATE, PHONEME, LIST_END = 1, 1, 7, 0


class Id(C.Union):
    _fields_ = [("number", C.c_int), ("name", C.c_char_p), ("string", C.c_char * 8)]


class Event(C.Structure):
    _fields_ = [("type", C.c_int), ("uid", C.c_uint), ("text_position", C.c_int), ("length", C.c_int), ("audio_ms", C.c_int),
                ("sample", C.c_int), ("user_data", C.c_void_p), ("id", Id)]


def load():
    lib = C.CDLL(ctypes.util.find_library("espeak-ng") or "libespeak-ng.so.1")
    lib.espeak_Synth.argtypes = [C.c_char_p, C.c_size_t, C.c_uint, C.c_int, C.c_uint, C.c_uint, C.c_void_p, C.c_void_p]
    rate = lib.espeak_Initialize(SYNCHRONOUS, 0, None, PHONEME_EVENTS | PHONEME_IPA | DONT_EXIT)
    if rate <= 0:
        raise OSError("eSpeak NG could not start (is espeak-ng-data installed?)")
    return lib, rate


def main() -> int:
    try:
        lib, rate = load()
    except OSError as e:
        print(e, file=sys.stderr)
        return 2
    if sys.argv[1] == "--check":
        return 0
    voice, speed = sys.argv[1], int(sys.argv[2])
    if lib.espeak_SetVoiceByName(voice.encode()) != 0:
        print("voice not installed", file=sys.stderr)
        return 3
    lib.espeak_SetParameter(RATE, speed, 0)

    pcm, sounds = bytearray(), []

    @C.CFUNCTYPE(C.c_int, C.POINTER(C.c_short), C.c_int, C.POINTER(Event))
    def collect(samples, count, events):
        if samples and count > 0:
            pcm.extend(C.string_at(samples, count * 2))
        i = 0
        while events[i].type != LIST_END:
            if events[i].type == PHONEME:
                raw = C.string_at(C.addressof(events[i].id), 8).split(b"\0")[0]
                sounds.append([events[i].sample, raw.decode("utf-8", "ignore")])
            i += 1
        return 0

    lib.espeak_SetSynthCallback(collect)
    text = sys.stdin.buffer.read().replace(b"\0", b" ")
    if lib.espeak_Synth(text, len(text) + 1, 0, 1, 0, UTF8, None, None) != 0:
        print("the text could not be spoken", file=sys.stderr)
        return 4
    sys.stdout.buffer.write(json.dumps({"rate": rate, "sounds": sounds}).encode() + b"\n" + bytes(pcm))
    return 0


if __name__ == "__main__":
    sys.exit(main())
