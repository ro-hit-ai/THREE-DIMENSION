# Recording to video (M4)

Everything happens in the browser, with Chrome's or Edge's own encoders. No download, no service, and nothing is sent anywhere: the video stays in the page until you save it.
The file is an MP4 (H.264 picture, AAC sound), 30 pictures a second.

## Using it

1. Set the view (rotate, zoom, Face view), type the text and choose a size in the Speak panel.
2. Press **Record video**. The result opens in a box with a player, **Save video** and **Discard**.

| "Speak the text" | What you get |
|---|---|
| on (default) | The text as a video. It is drawn frame by frame, silently, and ends by itself. **Cancel** stops it. |
| off | Whatever happens on the stage, live: gestures, camera moves, and speech if you press Speak. It ends with **Stop recording**, or after 10 minutes. |

Sizes: 1280x720 (default), 1920x1080, 720x1280 and 1080x1080. The panels are never in the picture, only the stage.

## How it works

- `frontend/src/record/recorder.js` encodes the pictures (WebCodecs) and mixes and encodes the sound.
- `frontend/src/record/mp4.js` writes the file, with the index first.
- `frontend/src/record/panel.js` is the controls. `stage.setOutput` gives the stage the size of the video while recording.

**Frame by frame.** Each picture is given its time (n / 30 s), the mouth and body are moved to that time, and the next picture waits for the encoder. A slow computer takes longer but drops nothing. The voice file is put in at its known place, so the "Lip timing" slider, which makes up for a late loudspeaker, plays no part.

**Live.** Pictures get the time at which they were drawn, and are skipped when the encoder is behind. While the voice plays, every frame notes where the voice file is; the middle of those readings is where the voice is put. If many pictures were skipped, or the tab was in the background, the result box says so.

**Why not the simpler MediaRecorder?** It was tried first: its MP4 encoder froze the picture for 2 to 5 seconds near the start.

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
- The avatar's blinking and small movements differ from one recording to the next.
