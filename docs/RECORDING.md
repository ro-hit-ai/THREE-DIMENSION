# Recording to video (M4)

Everything happens in the browser, with Chrome's or Edge's own encoders. No download, no service, and nothing is sent anywhere: the video stays in the page until you save it.
The file is an MP4 (H.264 picture, AAC sound), 30 pictures a second. Where the browser has no AAC encoder (Chrome on Linux) the sound is Opus, in the same MP4; Chrome, Edge, Firefox and VLC play it, some older players may not. Chrome and Edge on Windows have AAC, so nothing changes there.

## Using it

1. Set the view (rotate, zoom, Face view), type the text and choose a size in the Speak panel.
2. Press **Record video**. The result opens in a box with a player, **Save video** and **Discard**.

| "Speak the text" | What you get |
|---|---|
| on (default) | The text as a video. It is drawn frame by frame, silently, and ends by itself. **Cancel** stops it. |
| off | Whatever happens on the stage, live: gestures, camera moves, and speech if you press Speak. It ends with **Stop recording**, or after 10 minutes. |

Sizes: 1280x720 (default), 1920x1080, 720x1280 and 1080x1080. The panels are never in the picture, only the stage.

**The round Record button on the stage** (bottom middle, above the dock) records the stage live, whatever "Speak the text" is set to, and it is
there when the dock is hidden too. Use it for anything that is not one spoken text: a mood, the two avatars' conversation, a live room call.
Press it again (it then shows the time) to stop. The video uses the size chosen in the dock. Every sound the page reports goes in (see
"For other features" below), and a sound that is already playing when you press it goes in from that moment.

**Share...** appears beside Save video where the browser can hand a video file to another app (the Windows share box, a phone's share sheet).
Where it cannot, save the file and share it from the folder.

## How it works

- `frontend/src/record/recorder.js` encodes the pictures (WebCodecs) and mixes and encodes the sound.
- `frontend/src/record/mp4.js` writes the file, with the index first.
- `frontend/src/record/panel.js` is the controls. `stage.setOutput` gives the stage the size of the video while recording.

**Frame by frame.** Each picture is given its time (n / 30 s), the mouth and body are moved to that time, and the next picture waits for the encoder. A slow computer takes longer but drops nothing. The voice file is put in at its known place, so the "Lip timing" slider, which makes up for a late loudspeaker, plays no part.

**Live.** Pictures get the time at which they were drawn, and are skipped when the encoder is behind. The file begins with the first picture, and the sound begins there too (a slow computer draws it a moment after Record is pressed). While the voice plays, every frame notes where the voice file is; the middle of those readings is where the voice is put. If many pictures were skipped, or the tab was in the background, the result box says so.

**Why not the simpler MediaRecorder?** It was tried first: its MP4 encoder froze the picture for 2 to 5 seconds near the start.

## For other features: getting their sound into a recording

`frontend/src/record/hooks.js` is how any part of the page tells the recorder about its sound, without knowing whether a recording is running:

| Call | When |
|---|---|
| `recordAudio(audio, { delay, label })` | an audio element begins to play. A file (speech, a conversation line) is read again in full quality and put where it was heard; `delay` is how far the lips are held back (seconds, or a function). An element that plays a live stream (`srcObject`, a call's voice) is taken in as below. |
| `recordStream(stream, { label })` | a live sound with no file (the microphone, the other person in a call). Its samples are collected as they are heard (an audio worklet made in the page, `capture.js`). |
| `onRecording(fn)` | `fn(true)` when a live recording starts, `fn(false)` when it ends. |
| `startLiveRecording({ seconds })`, `stopLiveRecording()` | a feature records the stage itself, for example a few seconds of a mood. |

Each call returns `forget()`; a sound also forgets itself when it ends. Nothing happens outside a recording, so the calls can always be made.
What goes into a recording now:

- **Speak panel**: its voice, through `recordAudio` (`record/panel.js`); so do the AI chat's answers, which it speaks.
- **Conversation** (`conversation/panel.js`, `openAudio`): each line, in the voice of whoever says it.
- **Live rooms**: the other person's voice as it comes in on their line (`rooms/record.js` wraps `voice.playRemote`; it takes one stream, or someone's id and a stream), your microphone while it is on, and their speech said here when there is no direct line (`rooms/voice.js`). The other person is not told that you are recording.
- **Moods and mirror mode**: they have no sound of their own, so the button records them as they are. A "record this mood" button would call `startLiveRecording({ seconds: 4 })`.

When several sounds play at once they are added together, and anything louder than full loudness is cut off at the top. A sound that was heard
but could not be read again (for example its file was deleted meanwhile) is left out, and the result box says so; the video is still made.

## Measured

In headless Chrome on the owner's laptop. These are not promises for other computers.

| | Pictures | Longest gap |
|---|---|---|
| Frame by frame, 1280x720, 9.5 s | 286 of 286 | 33 ms |
| Frame by frame, 1920x1080, 9.5 s (about 15 s to make) | 286 of 286 | 33 ms |
| Live, 1280x720, 5.6 s | 169 | 39 ms |
| Live, 720x1280, 6.9 s | 191 of about 207 | 99 ms |
| Live, 1920x1080 | about 10 a second | stutters |

- The mouth opens about 40 ms (about one picture) after the matching sound, in both ways of recording.
- Chrome's AAC encoder adds no silence at the front (a click came back one sample late), so none is cut off.

## Limits

- Chrome or Edge only. Other browsers get a message.
- There is no sound while a frame-by-frame video is made, and the avatar may move faster or slower than normal during it.
- The finished video is held in memory until it is saved or discarded.
- A live stream is held in memory too while it is recorded (about 11 MB a minute for each).
- A live stream is put where its first sample was heard, from when its chunks came in; over a long recording it may drift from the picture by a few hundredths of a second.
- The avatar's blinking and small movements differ from one recording to the next.
