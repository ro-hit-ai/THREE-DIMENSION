"""Where a talking avatar should gesture: sentence ends, clause breaks and emphasised words, with times in the audio.

There are no word timings from the speech engine, so times are estimated:
  * the voiced span of the audio (first to last frame with sound) is divided in proportion to character position;
  * a sentence/clause mark is then snapped to the pause in the audio nearest to that estimate (within 0.6 s), because
    engines pause at punctuation. Without a pause nearby the proportional estimate is used.
Emphasis (ALL-CAPS words and *starred* words) uses the proportional estimate only, so it is only roughly placed.
"""

from __future__ import annotations

import re

STRENGTH = {".": 0.8, "!": 1.0, "?": 0.7, ",": 0.4, ";": 0.4, ":": 0.4}
SNAP_WINDOW = 0.6  # seconds
MIN_PAUSE_MS = 120
VOICED = 0.2  # the envelope releases slowly, so 'quiet' must be a fairly high level


def clean_text(text: str) -> str:
    """The text that is actually spoken: markers for emphasis (*word*) are removed, whitespace is tidied."""
    return re.sub(r"\s+", " ", text.replace("*", "")).strip()


def text_events(text: str) -> list[dict]:
    """Events in the *spoken* text (see clean_text) at character positions. `*word*` emphasis must be found before the
    asterisks are removed, so this takes the raw text and returns positions in clean_text(raw)."""
    # build the cleaned text while remembering which cleaned positions were starred
    cleaned: list[str] = []
    starred: set[int] = set()
    in_star = False
    prev_space = True
    for ch in text:
        if ch == "*":
            in_star = not in_star
            continue
        if ch.isspace():
            if not prev_space:
                cleaned.append(" ")
            prev_space = True
            continue
        if in_star:
            starred.add(len(cleaned))
        cleaned.append(ch)
        prev_space = False
    spoken = "".join(cleaned).rstrip()

    events: list[dict] = []
    for m in re.finditer(r"[.!?]+(?=\s|$|[\"')\]])|[,;:](?=\s|$)", spoken):
        mark = m.group(0)[0] if m.group(0)[0] in "!?" else m.group(0)[-1]
        mark = "!" if "!" in m.group(0) else "?" if "?" in m.group(0) else m.group(0)[0]
        kind = "sentence" if mark in ".!?" else "clause"
        events.append({"kind": kind, "char": m.start(), "strength": STRENGTH[mark]})
    for m in re.finditer(r"[A-Za-z']+", spoken):
        word = m.group(0)
        is_caps = len(word) >= 3 and word.isupper()
        is_star = m.start() in starred
        if is_caps or is_star:
            events.append({"kind": "emphasis", "char": m.start(), "strength": 0.9})
    return sorted(events, key=lambda e: e["char"])


def find_pauses(envelope: list[float], frame_ms: float) -> tuple[float, float, list[tuple[float, float]]]:
    """(voiced start, voiced end, pauses) in seconds; pauses are silent runs inside the voiced span."""
    voiced = [i for i, v in enumerate(envelope) if v > VOICED]
    if not voiced:
        return 0.0, 0.0, []
    dt = frame_ms / 1000
    first, last = voiced[0], voiced[-1]
    pauses, run_start = [], None
    for i in range(first, last + 1):
        quiet = envelope[i] <= VOICED
        if quiet and run_start is None:
            run_start = i
        if (not quiet or i == last) and run_start is not None:
            end = i if not quiet else i + 1
            if (end - run_start) * frame_ms >= MIN_PAUSE_MS:
                pauses.append((run_start * dt, end * dt))
            run_start = None
    return first * dt, (last + 1) * dt, pauses


def compute_beats(text: str, envelope: list[float], frame_ms: float) -> list[dict]:
    spoken = clean_text(text)
    events = text_events(text)
    t0, t1, pauses = find_pauses(envelope, frame_ms)
    if not events or t1 <= t0 or not spoken:
        return []
    n = len(spoken)
    beats = []
    used: set[int] = set()
    for e in events:
        est = t0 + (t1 - t0) * min(1.0, e["char"] / n)  # proportional estimate
        t = est
        if e["kind"] in ("sentence", "clause"):
            near = [i for i, p in enumerate(pauses) if i not in used and abs(p[0] - est) <= SNAP_WINDOW]
            if e["char"] >= n - 1:
                t = t1  # the final mark: the speech ends
            elif near:
                best = min(near, key=lambda i: abs(pauses[i][0] - est))
                used.add(best)  # one pause serves one mark
                t = pauses[best][0]  # the word before the mark just ended
        beats.append({"t": round(min(max(t, 0.0), t1), 3), "kind": e["kind"], "strength": e["strength"]})
    # two events closer than 0.3 s would make the hand twitch: keep the stronger one
    beats.sort(key=lambda b: b["t"])
    kept: list[dict] = []
    for b in beats:
        if kept and b["t"] - kept[-1]["t"] < 0.3:
            if b["strength"] > kept[-1]["strength"]:
                kept[-1] = b
            continue
        kept.append(b)
    return kept
