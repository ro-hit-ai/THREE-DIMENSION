# The page around the avatar

One dark application: a top bar (name, state, `?`, Record), a menu of five (Character, Moves, Dress up, Photo, Talk), a drawer with the open
panel, and the avatar on a softly lit stage. The avatar has its own area (`#stage`): the menu and the drawer stand beside it, not on top of
it. (On a phone the round corners of the sheet lie on the edge of the picture, and the first-visit card covers part of it.)

| Screen | Menu | Drawer |
| --- | --- | --- |
| Computer, tablet | bar on the left | beside the menu, full height; narrower on a tablet |
| Phone upright (to 560 px, or to 760 px held upright) | tabs along the bottom | a sheet over the tabs |
| Low screen, a phone on its side (to 520 px high) | bar of pictures only | beside the menu |

- `frontend/src/style.css`: the colours and sizes (`:root`) and the layouts. The other style files say what is inside a panel.
- `ui/panels.js`: one panel open at a time, whoever opens it. `ui/shell.js`: the menu, the drawer's title, help and close buttons, Escape, and
  the tabs of **Talk** (Speak, AI chat, Conversation, Live room). Closing only hides a panel: a live room or a conversation goes on.
- **Long explanations**: give the text the class `help`. It is hidden until `?` in the drawer is pressed. Anything about privacy or
  permission stays in sight.
- `ui/pictures.js`: picture tiles and colour swatches. The list or colour box stays the real control, so the code behind it did not change.
- `ui/welcome.js`: three steps on the first visit (kept in this browser as `studioWelcomed`); `?` in the top bar shows them again.
- `stage.js`: the stage's backdrop and the pool of light on the floor. The avatars and their lights are not changed by the page's look.

**A new panel**: a button with the class `nav-btn` in `#rail` (or a tab in `#talk-tabs`) and the panel in `#drawer` (index.html), and a line
in the list in `ui/shell.js`.

**The pictures** in `frontend/public/ui` are taken from the app's own avatars, never from a photo. After changing a hair style, make them
again with the app running: `node tools/make-pictures.mjs http://localhost:5173/ google-chrome --use-angle=gl-egl`. The stylised body draws
only a few hair styles, so many of its pictures look the same.
