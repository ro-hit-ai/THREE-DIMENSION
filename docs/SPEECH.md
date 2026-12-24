# Speech (M3)

## Engine
Windows SAPI voices that are already installed (Microsoft David and Zira Desktop, en-US). No download, no new package,
no cost. The engine sits behind `SpeechEngine` (`backend/app/tts.py`), so Piper or another local engine can be added later
without touching the rest. Compared and not chosen: Piper (about 112 MB in total; the voice licence could not be confirmed
for general use), pyttsx3 (same voices as SAPI, plus two packages).
Text reaches PowerShell through a temporary file inside `storage/speech_work/` (removed afterwards), never in the command line.

On Linux the engine is eSpeak NG (`EspeakEngine`), whose library is part of Ubuntu and most desktops (otherwise `sudo apt install espeak-ng`).
It is clear but sounds like a computer. It runs in its own process (`backend/tools/espeak_worker.py`) and gets the text on standard input.
Its phonetic symbols with their start times become the same mouth shapes as below, so the lips follow the voice there too.

### Natural voices (optional): Piper
[Piper](https://github.com/OHF-Voice/piper1-gpl) is a neural voice that runs offline on the CPU. When it is installed its voices come first in
the list. It has an environment of its own and runs as a separate process (`backend/tools/piper_worker.py`). About 200 MB on disk plus 63 MB a voice:

```bash
cd backend
python3 -m venv .venv-piper && .venv-piper/bin/python -m pip install piper-tts onnx
mkdir -p models/piper && cd models/piper
URL=https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/joe/medium/en_US-joe-medium.onnx
curl -LO "$URL" && curl -LO "$URL.json"
URL=https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/kristin/medium/en_US-kristin-medium.onnx   # for the female body
curl -LO "$URL" && curl -LO "$URL.json"
```

Without `python3-venv` (Ubuntu): `python3 -m venv --without-pip .venv-piper`, then `.venv/bin/python -m pip --python .venv-piper/bin/python install piper-tts onnx`.
Other voices work the same way (both files of each). **Check a voice's MODEL_CARD first:** Joe is CC0, Kristin and Norman are public domain, but several
others (Ryan, HFC) are for non-commercial use only. `onnx` is needed for the times of the sounds, which the lips follow.
Kristin reports her sounds about 40 ms late, which `PiperEngine` corrects; her times are less exact than Joe's.

### Voice and body
The male body speaks with a male voice and the female body with a female one: switching the body changes the voice only when the chosen one does not fit.
The last voice picked for each comes back with it. Another voice can still be picked by hand.

## API
- `GET /api/speech/voices` -> installed voices.
- `POST /api/speech` `{text (max 1000 chars), voice?, rate? (-5..5), avatar_id?}` -> `{id, audio_url, duration, frame_ms (25),
  envelope[], shapes[], shape_names, beats[], mouth_open[]?, mouth_width[]?}`. `*word*` marks a stressed word (not spoken).
- `GET /api/speech/{id}/audio` (WAV, private, no-store). `DELETE /api/speech/{id}`, `DELETE /api/speech` (cleanup all).
- With `avatar_id` the WAV lives in `storage/avatars/<id>/speech/`, so deleting the avatar deletes it. The page also deletes
  each file when playback ends or is stopped. Text and audio are never logged.

## Lip sync
The voice itself says which mouth shape starts when (SAPI visemes, 22 of them). `backend/app/visemes.py` turns that into how far
the lips are apart and how wide the mouth is, every 25 ms: they really meet for p, b and m, nearly for f and v, are round for "oo"
and wide for "ee", and a louder syllable opens wider. Windows works the times out as if every file had 16000 samples a second;
`parse_visemes` in `tts.py` corrects that. Checked against the sound on David and Zira at three speeds: no scale or offset error left.

When a voice reports no shapes, or times that do not fit its sound, the older way below is used: loudness and a guessed shape.

`backend/app/lipsync.py`: RMS per 25 ms, noise gate, normalised by the 95th percentile of voiced frames, fast-attack /
slower-release smoothing, clamped 0..1. Rough 3-shape guess (aa / oo / ee) from the spectral centroid; it only changes
the mouth width a little. The browser (`frontend/src/speech/sync.js`) looks the envelope up at `audio.currentTime` every frame.
Late start, restart, seek and stalls are handled by the clock, not by timers.

## Gestures and life
Beats (`backend/app/beats.py`) come from punctuation and emphasis (`ALL CAPS`, `*star*`). There are no word timings from SAPI,
so times are estimated from the voiced span and snapped to nearby pauses. They are approximate. The avatar plays
`beat_r` / `beat_l` / `beat_both` (never interrupting a gesture the user chose), blinks every 3-6 s, and moves its head a little
while talking. `prefers-reduced-motion` shrinks the beats and removes the head wander; blinking stays (it is tiny).

### Acting out the words
`frontend/src/speech/act.js` reads the text that is said (Speak, AI chat, presenter, and the video made frame by frame) and picks a gesture
where the words ask for one: a wave at "hello" or "goodbye", fingers at "three things" and "first, second, third", a shrug at "I don't know", a nod
at "yes", a shake of the head at "no", open hands at "welcome" or "everyone". A sad or glad sentence shows in the face for as long as it lasts,
unless a mood was chosen. Rules for English only; no model, and nothing leaves the page. "Three years", "a second" and "not happy" are left alone.
- At most one gesture in about 2 seconds (after a short one 1.6, counting on 1.1). The talking beats fill the rest and never cut one off; a gesture the person starts does.
- When a word is said is estimated in the page: full stops and commas are matched with the pauses of the sound, all together, and the words in
  between share the time by their length. Measured with the voices Joe and Kristin: mostly within 0.3 s, at worst 0.6 s, usually early rather than late.
- The gestures are in `avatar/acting.js` (not buttons in Moves), the fingers in `avatar/fingers.js`: each finger bone turns towards the palm, on
  both realistic bodies. The stylised figure has no fingers that move: it only raises its hand when it counts.
- `avatar.play('point_l')` and `avatar.play('point_r')` point at something beside the avatar (its own left or right) for about 1.6 seconds.
- Not done: the two avatars in Conversation only have the beats, and in a language other than English there are only the beats.

## Photo face
When Photo face is on, the texture is a canvas (`faceCanvas.js`) redrawn only when blink/mouth change: skin-coloured eyelids
sampled from the photo above/below each eye, and a mouth gap (dark interior, hint of teeth, tongue) with the lower face
shifted down. When it is off, the modelled eyes squash shut and the modelled mouth opens.

On the realistic body the photo's mouth opens in a shader (`MOUTH_GLSL` in `maleRig.js`): the lower lip slides down and the upper lip up a
little, by a lens that is nothing at the corners, so the lips stay joined there; for "oo" and "ee" the lips themselves get narrower or wider.

## Not verified
- How it sounds and whether the mouth looks in sync *by ear/eye* (headless Chrome, muted). The numbers agree: with playback
  slowed to 0.1x the dark mouth area in screenshots rose and fell with the envelope at the audio time.
- A real face: only a generated cartoon face was tried. Real lips, teeth, glasses and beards may look wrong when the lower face is stretched.
- Other browsers; hearing the SAPI voice quality.
