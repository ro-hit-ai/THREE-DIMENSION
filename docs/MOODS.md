# Moods and reactions

The row under the gestures has the moods (Neutral, Happy, Surprised, Angry, Thinking) and two reactions (Wave, Laugh).

- **At rest** (no mood) the face has a trace of a smile (`REST_FACE` in `gestures.js`) and the head leans about 2 degrees to one side. A mood takes its place, talking halves it, mirror mode switches it off; with reduced motion the head stays upright.
- **A mood stays** until you pick another. It changes the face, adds a small change of posture to the idle and talking movement, and plays a short
  gesture once when you pick it (happy: a bounce with open hands; surprised: a jolt back with the hands up; angry: fists that shake, a shake of the head
  and a stamp; thinking: the hand to the chin). Going from one mood to the next takes about 0.6 s, eased in and out; the two faces blend on the way.
- **A reaction plays once**: Wave (with a friendly face) and Laugh (the head goes back, the shoulders shake and the mouth opens with each "ha").
  While it plays its face takes over from the mood, then the mood comes back.
- **While talking** the mood's brows, eyes and smile stay. Speech decides the mouth: the open mouth of a surprise or a laugh gives way to the words.
- The faces work on the **Male** and **Character > Female** bodies, with or without a photo face. The stylised character and the mannequin take the posture
  and the open mouth only.

## How the faces are made

Both Rocketbox heads come with a small facial rig: a bone for each brow (inner, outer and middle), each lid, each cheek, the mouth corners, the lips and
the nose. A face is a set of channels (smile, frown, brows up or down, eyes wide, squint, cheeks, mouth to one side, lips pressed, sneer, mouth open);
`frontend/src/avatar/faceBones.js` turns them into small moves of those bones (a few millimetres), measured in eye distances so both heads get the same
face. The lip sync keeps its morph targets; a smile also adds a little of the head's own smile morph. A blink still closes wide-open eyes.

- `frontend/src/avatar/moods.js`: the moods (face, posture, gaze, gesture), the reactions and the blending.
- `frontend/src/avatar/faceBones.js`: the face channels to bone moves.
- In code: `avatar.setMood('happy')` (or `null`), `avatar.mood`, `avatar.moodNames`, `avatar.reactionNames`; `avatar.play('laugh')`.
  `avatar.setMood(name, { gesture: false })` changes the mood without the gesture.

## Checked and not checked

- Tests: `frontend/test/moods.test.js` (the blend, the bone moves, both bodies' skin moving the right way, moods while talking, the gestures ending where
  they began).
- Pictures: `.github/workflows/render-moods.yml` renders every mood on both bodies, with and without the drawn test face, to the branch `render-shots-moods`.
- Not checked: a real photo, how it looks moving on a laptop screen (only still pictures in software drawing), the frame rate.
