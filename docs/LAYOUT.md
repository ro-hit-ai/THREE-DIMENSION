# The page around the avatar

One dark application: a top bar (name, state, Share card, First steps, Record), a menu with every feature by name, a drawer with the open
panel, and the avatar on a softly lit stage. The avatar has its own area (`#stage`): the menu and the drawer stand beside it, not on top of
it. (On a phone the round corners of the sheet lie on the edge of the picture.)

| Screen | Menu | Drawer |
| --- | --- | --- |
| Computer | bar on the left, names beside the pictures, in the groups Create, Perform and Meet | beside the menu, full height; wider for Home |
| Tablet, or a window to 700 px high | narrow bar, names under the pictures | the same, narrower |
| Phone upright (to 560 px, or to 760 px held upright) | six tabs along the bottom; the others (class `extra`) are on Home | a sheet over the tabs |
| Low screen, a phone on its side (to 520 px high) | bar of pictures only | beside the menu |

- `ui/home.js`: **Home**, what everyone sees first. On the first visit three steps done right there (a body, a look, a first sentence) and then
  where to go; later a row of quick moves. That the steps are over is kept in this browser as `studioWelcomed`; **First steps** in the top bar
  shows them again. Under them a picture for every feature, one press away. Friends on other computers (`npm run build:friends`) begin at Friends.
- `ui/features.js`: the list of features Home is made from, with what pressing each does, and `NEXT`: the two features offered at the foot of a panel.
- `frontend/src/style.css`: the colours and sizes (`:root`) and the layouts. Each group of features has a colour. The other style files say what is inside a panel.
- `ui/panels.js`: one panel open at a time, whoever opens it. `ui/shell.js`: the menu, the drawer's title, back to Home, help, close, Escape, and
  Home again after the avatar world. Closing only hides a panel: a live room or a conversation goes on.
- `ui/notice.js`: a line on the stage that says why a button did nothing.
- **Long explanations**: give the text the class `help`. It is hidden until `?` in the drawer is pressed. Anything about privacy or
  permission stays in sight.
- `ui/pictures.js`: picture tiles and colour swatches. The list or colour box stays the real control, so the code behind it did not change.
- `stage.js`: the stage's backdrop and the pool of light on the floor. The avatars and their lights are not changed by the page's look.

- `ui/open.js`: `openAt('hair' | 'face' | 'top' | 'bottom' | 'shoes')` opens the drawer at the choices for a part of the avatar: Dress up where
  it fits the body, else the row in Character; false when there is nothing to choose.
- `living/light.js`: the lamps follow the mood (warm, cool and dim, slow stage lamps while dancing). The lamp on the face changes little, so skin
  keeps its colour. A Dress up backdrop keeps its own floor and brightness.

**A new panel**: a button with the class `nav-btn` in a group of `#rail` and the panel in `#drawer` (index.html), a line in the list and a title in
`ui/shell.js`, and a line in `ui/features.js` with a picture (a test checks that no button of the menu is missing there).

**The pictures** in `frontend/public/ui` are taken from the app's own avatars, never from a photo. After changing a hair style, make them
again with the app running: `node tools/make-pictures.mjs http://localhost:5173/ google-chrome --use-angle=gl-egl`. The stylised body draws
only a few hair styles, so many of its pictures look the same.
The scenes on Home (`home-*.webp`) are made with `PICTURES=home` in front of the same command (in PowerShell: `$env:PICTURES='home'` first).
