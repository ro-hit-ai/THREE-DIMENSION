# The page around the avatar

One dark application: a top bar (name, Share card, the compass for the tour, Record), a menu of four (Home, World, Chats, Me), a drawer with the open
panel, and the avatar on a softly lit stage. The avatar has its own area (`#stage`): the menu and the drawer stand beside it, not on top of
it. (On a phone the round corners of the sheet lie on the edge of the picture, and the card of the tour covers part of it.)

| Screen | Menu | Drawer |
| --- | --- | --- |
| Computer, tablet | bar on the left | beside the menu, full height; narrower on a tablet |
| Phone, and a tablet held upright (to 560 px, or to 1100 px held upright) | tabs along the bottom | a sheet over the tabs |
| Low screen, a phone on its side (to 520 px high) | bar of pictures only | beside the menu |

- Letters and corners have a few sizes with names, in `:root` of `style.css`: `--t-small`, `--t-body`, `--t-strong`, `--t-title`, `--t-big` and `--r-small`, `--r-card`, `--r-sheet`, `--r-pill`. New styles use these, not numbers.
- `frontend/src/ui/theme.css`: the finish of buttons and the home screen, loaded last. Colours: `--accent` only for the one thing to press next, `--chosen` for what is selected.
- `frontend/src/style.css`: the colours and sizes (`:root`) and the layouts. The other style files say what is inside a panel.
- `ui/panels.js`: one panel open at a time, whoever opens it. `ui/shell.js`: the menu, the drawer's title, help and close buttons, Escape, and
  the tabs of **Talk** (Speak, AI chat, Conversation, Live room). Closing only hides a panel: a live room or a conversation goes on.
- **Long explanations**: give the text the class `help`. It is hidden until `?` in the drawer is pressed. Anything about privacy or
  permission stays in sight.
- `ui/home.js`, `home.css`: the first screen, behind **Home**, and the app opens with it: one's own avatar, large, on the square of the World with a street in the last light behind it, one button,
  **Enter the World**, and beside it **Clothes** and **My place**. Somebody who has never made an avatar is led to Character by the first press, and into the World by the next. The words lie over
  the stage and let touches through, so the avatar can be turned. `main.js` puts it there (`openHome`): first a picture of the same view (`public/ui/square.webp`, `square-tall.webp`), then, once the
  avatar is drawn, the square itself, built a little in every frame; so the World has it already. Opening anything else ends it, and the backdrop chosen under Style is back. After changing
  `places/plaza.js` take both pictures anew: the stage at the size of a phone and of a computer, without the avatar. Leaving the World or my place leads back here.
- The line the app is about, for texts elsewhere: "Go on the date before you meet."
- `dating/tonight.js`, `tonight.css`: what **Tonight** under Me opens. One person at a time, large: portrait, name, age, city, one sentence on why you two fit (only from what the backend says),
  where to, when, **Ask them out** and **Someone else**; Block and Report always in sight. First whoever said yes to being asked, with the place and time that were picked, then friends who
  are around (known only while we are on the square), then who suits us, then the other friends. Someone else puts a person aside for this evening in this tab only; nothing is told to the
  backend. The asking itself is `askOut` (`docs/DATING_EVENING.md`). It opens and closes with the event `tonight` on the document. Without a profile it leads to the questions, and back.
- **Chats** is the Friends panel, opening on the chats. **Me** (`#me-panel`) holds the avatar, clothes, profile, pet and my place, and under More Tonight, Talk, Present, the share card and the tour.
  The old buttons keep their ids (`nav-avatar`, `nav-place`, `nav-talk`, `nav-present`, `nav-dating`), so whatever pressed them still does.
- `ui/next.js`, `next.css`: **Next** at the foot of the drawer, two features that go well after the open panel. Not in Me (a menu itself) or Chats, not while somebody new is shown the way
  into the World (`#drawer-on`), not beside the square, and not on a short phone or one on its side.
- `ui/hello.js`, `hello.css`: what comes when the page opens, in place of a whole screen: a small alert beside the menu (on a phone over the line to write in). It leads to Friends,
  or to the tour for somebody new. It goes by itself after 12 seconds, except for an invited friend without a profile; its cross keeps it away for good (`helloOff` in this browser).
- `ui/maker.js`, `maker.css`: "Photo to avatar", always on the stage while no panel, world or home screen is open: one press opens the Photo panel. On the first visits it is a small
  card: upload my photo, or by hand (Character). Once a way was chosen or the card closed (`makerSeen` in this browser) only the button stays. On the friends' page, which leaves photos
  out, it is "Make my avatar" and opens Character. While the card is open, the alert of `ui/hello.js` waits behind it. The changing faces are hair pictures of `public/ui`.
- **My avatar** (under Me) has the tabs Character, Dress up, Moves, Pet and Photo (`#avatar-tabs`), as Talk has its own.
- `ui/pictures.js`: picture tiles and colour swatches. The list or colour box stays the real control, so the code behind it did not change.
- `ui/welcome.js`: the tour of four steps, each beside the menu button it is about: behind the compass in the top bar, and offered by the small alert until it was seen (kept in this browser as `studioWelcomed`).
- `stage.js`: the stage's backdrop and the pool of light on the floor. The avatars and their lights are not changed by the page's look.

- `ui/open.js`: `openAt('hair' | 'face' | 'top' | 'bottom' | 'shoes')` opens the drawer at the choices for a part of the avatar: Dress up where
  it fits the body, else the row in Character; false when there is nothing to choose.
- `living/light.js`: the lamps follow the mood (warm, cool and dim, slow stage lamps while dancing). The lamp on the face changes little, so skin
  keeps its colour. A Dress up backdrop keeps its own floor and brightness.

**Sections** (`ui/jump.js`): Character and Dress up are long pages, so a row of buttons at the top names every heading and scrolls to it. Nothing is folded away or a level
deeper. A new heading (`h3` in Dress up, `titles` in `specEditor.js`) gets its button by itself.

**On phones and tablets** (`ui/choices.css`): in Character, Dress up, Moves, Pet and Photo everything to press is at least 44 px. On a small screen lists of pictures and colours run
sideways, and Style shows **Suggest an outfit** only under Looks, so the choices get the height.

**A new panel**: a row with the class `me-row` in `#me-panel` (or a tab in `#avatar-tabs` or `#talk-tabs`) and the panel in `#drawer` (index.html), and a line
in the list in `ui/shell.js`, and what comes after it in `ui/next.js`.

The four pictures of the home screen come from `tools/make-home-pictures.mjs`.

**The pictures** in `frontend/public/ui` are taken from the app's own avatars, never from a photo. After changing a hair style, make them
again with the app running: `node tools/make-pictures.mjs http://localhost:5173/ google-chrome --use-angle=gl-egl`.

## Fitting every screen (`ui/responsive.css`, `ui/sheet.js`)

| Screen | Menu | Panel |
| --- | --- | --- |
| Computer, tablet on its side | bar at the left | drawer beside it |
| Phone on its side (lower than 520 px) | bar at the left, only pictures | drawer, at most 46 % of the width |
| Phone, tablet held upright (up to 1100 px wide) | along the bottom | a sheet over it, pulled by its top edge |

- `responsive.css` is loaded last and holds what is special to these screens. The border between drawer and sheet is one media query, `SHEET` in `sheet.js`; `test/sheet.test.js`
  checks that every file uses the same one.
- The sheet rests at three heights, is closed when let go near the bottom, and also takes a tap or the arrow keys on its grip. The stage changes size only when the finger lets go.
- What a finger presses is at least 44 px high.
- `src/quality.js`: when the stage falls below 42 pictures a second it is drawn with fewer pixels, in steps, never fewer than 0.75 for one of the page; with time to spare it gets
  them back. A step that does not help is taken back. Recordings, share cards and the words on the page keep their sharpness.

## One way for everything

- **Shapes**: the one thing to do next is a pill (`button.primary`), every other action has small corners (`--r-small`), a choice in a row is a chip, a button with only a picture is round.
- **Headings** inside My avatar all come from one rule in `style.css` (`.spec-title, .dress-page h3, #panel h3, .mine-head h3`).
- **`?` means one thing**: it explains the open panel. The tour is behind the compass.
- **Something does not work**: `ui/trouble.js` says it in plain words; the command or address is folded behind "How to fix it", and left out for invited friends. When the server does not answer,
  one banner says so. The server's version and the pictures a second are shown only with `?debug` in the address.
- **On the stage**: "Tell me what to change" stands there with no panel open, in Character and in Style. On a phone the buttons for the view come when no panel is open.
- **Male and Female** choose the avatar. "My photo on: a man's body, a woman's body" (`figure` in the spec) is shown with a photo, and to whoever had chosen the woman's body before.

## Icons and emoji

Buttons and lists use the line icons of `src/ui/icons.js`: `iconWords(button, '[mic] Talk')` puts the icon before the words. Emoji are for what people send: the signs over the heads in the World, stickers, chat. `test/icons.test.js` checks both.

## Everything within three presses

Counted from the first screen (**Home**). The numbers are presses.

| Where | 1 | 2 | 3 |
|---|---|---|---|
| **Enter the World** or **World** | the square | Hang out, Drive, Places, who is here, a line to write, the signs, Friends (with a profile) | a place, going to a person, sitting, Mute, Block, Report (under a person's dots), Leave |
| **Clothes** | looks | hair, clothes, extras, jewellery, scene; the tabs Character, Moves, Pet, Photo | one piece, a gesture, a pet, a photo to choose |
| **My place** | the room | Furnish, Sit, Day, Leave | a piece of furniture |
| **Chats** | the chats, or making a profile | one chat, new people | what one can do there |
| **Me** | the list | My avatar, Clothes, My profile, My pet, My place, Tonight, Talk, Present, Share card, Show me around | Speak, AI chat, Conversation, Live room (tabs of Talk) |

Somebody new has no avatar yet: **Enter the World** opens the editor first, with a button **Enter the World** under it until they have been there once.
