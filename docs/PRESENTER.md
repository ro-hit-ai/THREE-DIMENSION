# Presenter

**Present** in the main menu: the avatar stands beside a screen and explains your slides. Code: `frontend/src/present/`.

## Writing a talk
One text box holds the whole talk (`slides.js` reads it):

| You write | You get |
|---|---|
| an empty line (or `---`) | the next slide |
| `# Title`, or a short first line without a full stop | the title |
| `- point`, `1. point` | a point; it appears as it is talked about |
| `[picture: name.jpg]` | a picture (Add picture and dropping files write this line) |
| anything else | what the avatar says |

Without words of its own a slide's title and points are read out. A slide of plain sentences shows the first one large. The slide with the cursor in it stands on the stage. The text (localStorage) and the pictures (IndexedDB, `keep.js`) stay in this browser; a picture is made at most 1600 pixels wide or high.

## Playing and the video
- **Play the talk**: the next words are made into sound while the present ones are heard, so slides follow each other without a wait. A wide stage has the avatar at the left and the screen at the right; a tall one has the screen above the avatar (`layout`). On a phone the panel closes for the talk; **Stop** is then on the stage.
- **Save as video**: drawn picture by picture (`makeShow` in `record/panel.js`), so nothing stutters on a slow computer. There is no sound while it is made. **Cancel** is the Record button.
- The voice is the one chosen in the Speak panel. Any body can present, with a photo face too; the 3D head from a video cannot, so the body comes on for it.
- While Present is open the film camera, touching, the line "Tell me what to change" and the view buttons are away; what the avatar wears is chosen before.
- PowerPoint and PDF files cannot be opened: save the pages as pictures and drop those.
