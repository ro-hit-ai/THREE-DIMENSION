# The page around the avatar

One application: a top bar (name, state, Record), and under it the menu, the open panel, the avatar and the speech box, edge to edge.
The avatar has its own area (`#stage`), and the menu, the open panel and the speech box stand beside it, never on top of it. (On a phone
the round corners of a sheet lie on the edge of the picture.)

| Screen | Menu | A panel | Speech box |
| --- | --- | --- | --- |
| Computer (over 1120 px wide) | bar on the left | beside the menu, full height | under the stage |
| Tablet, narrow window (to 1120 px) | bar on the left | beside the menu, above the speech box | under the panel and the stage |
| Phone upright (to 560 px, or to 760 px held upright) | tabs along the bottom, the rest under **More** | a sheet over the tabs, about half the screen | a sheet too: **Speak**; takes turns with the panels |
| Low screen, a phone on its side (to 520 px high) | bar of pictures only | full height | gives way while a panel is open |

- `frontend/src/style.css`: the colours and sizes (`:root`) and the four layouts. Where a panel stands is only decided there; the other style
  files say what is inside a panel. `--stage-left` and `--stage-bottom` are where the stage begins; `--dock-h` is the height of the speech
  box, kept up to date by `speech/panel.js`.
- `frontend/src/ui/panels.js`: one panel open at a time, whoever opens it. `ui/shell.js`: the menu, the close buttons, Escape, and Speak and
  More on a phone. Closing a panel only hides it: a live room or a conversation goes on. The AI chat stops listening, as before.

**A new panel**: a button with the class `nav-btn` in `#rail` (index.html), the panel's id in the shared panel rules in `style.css` (two
places: the common one and the phone's), and a line in the list in `ui/shell.js`.
