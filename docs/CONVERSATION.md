# Conversation: two avatars talking

Speak > **💬 Conversation** opens a panel with a short script. **Play the conversation** puts the man (Character > Male) and the woman
(Character > Female) on the stage together and they say the lines in turn, each in their own voice, with lip sync.

```
Him: Hi! Welcome to the studio.
Her: Thanks! It looks amazing in here.
```

## The script
- One line per turn, starting with who says it and a colon. `Him`, `He`, `Man`, `Male`, `M` mean the man; `Her`, `She`, `Woman`, `Female`, `F`, `W` the woman.
- Two names of your own work too (`Rohith:` and `Priya:`): the first name goes to the man and the second to the woman, unless `Him:` or `Her:` is also used, which keeps that side.
- A line without a name is said by the other one than the line before. Empty lines are skipped. At most 30 lines, 1000 characters each (the speech API's limit).
- `*stars*` stress a word, as in the speech box.
- The script and the two voices are kept in the browser (localStorage) for next time.

## Voices
"His voice" and "Her voice" list the voices the backend has (`GET /api/speech/voices`): a male voice for him and a female one for her by default.
On Windows that is Microsoft David and Zira; with Piper set up, Joe and Kristin (docs/SPEECH.md). When no female voice is installed, she speaks
with another voice and the panel says so. Nothing is downloaded for this.

## What happens
- The body on the stage stays as it is (photo face, hair, clothes). The other one comes in its standard look, without the photo face.
  A stylised body, the mannequin or a 3D head on the stage is replaced by the man first.
- They stand either side of the middle (0.42 m), each turned 0.5 rad toward the other, and the camera moves to a view of both from the knees up.
- Each line is made by the backend (`POST /api/speech`) with that person's voice. The next line is made while one plays, so the pauses stay short.
  Every audio file is deleted again when its line is over (or skipped).
- The lips follow each line's own audio clock (speech/sync.js), with the same lip timing as the speech box. Talking beats move the speaker's hands.
- The listener turns the head (spine, neck and head together) 75% of the way to the speaker's head, the eyes the rest; the speaker turns 45% of
  the way to the listener. Neither turns fully, so the faces stay three-quarter to the camera. In a line longer than 2.2 s the listener nods once, softly.
- Stop, picking another body, or the end of the script puts one avatar back in the middle.

## Code
- `frontend/src/conversation/script.js` reads the script, `player.js` plays the lines (pure, tested), `pair.js` places them and works out where
  they look (pure, tested), `scene.js` applies that to the avatars, `panel.js` is the panel. `avatar.setLookAt({ yaw, pitch, eyes })` (avatar/index.js)
  turns the head to look at someone. The stage has a `pair` view (stage.js).
- Tests: `frontend/test/conversation.test.js`.
- Pictures: `.github/workflows/render-conversation.yml` renders `frontend/conversation-test.html` (silent made-up lines, the drawn test face) in
  headless Chrome and puts them on the branch `render-shots-conversation`.

## Not built / not checked
- Recording a conversation to video (Record video still records one avatar's speech).
- Real voices and lip sync were not heard here: the renders use made-up silent lines. Checked on Linux in headless Chrome only, not on Windows or the laptop's graphics.
