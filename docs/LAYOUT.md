# The page around the avatar

One dark application: a top bar (name, Share card, the compass for the tour, Record), a menu of six (Home, My avatar, World, Friends, Talk, Present), a drawer with the open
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
- `ui/home.js`, `home.css`: the first screen, behind **Home**, and the app opens with it (the owner's choice, 2026-12-27, over one button into the World): the avatar on the rooftop, or on the
  backdrop picked under Style, waving, and five pictures: make my avatar, walk in the World, find friends, chat with it, my place. `main.js` builds the rooftop a little in every frame once the
  avatar is drawn (`openHome`). Opening anything, or touching the avatar, ends it. Somebody new who presses **Make my avatar** finds **Enter the World** under the editor. Leaving the World or my
  place leads back here. The first screen before this one (the square, `home` in `party.js`, `public/ui/square*.webp`) is not used now.
- The line the app is about, for texts elsewhere: "Go on the date before you meet."
- `dating/tonight.js`, `tonight.css`: what **Tonight** in the head of Friends opens. One person at a time, large: portrait, name, age, city, one sentence on why you two fit (only from what the backend says),
  where to, when, **Ask them out** and **Someone else**; Block and Report always in sight. First whoever said yes to being asked, with the place and time that were picked, then friends who
  are around (known only while we are on the square), then who suits us, then the other friends. Someone else puts a person aside for this evening in this tab only; nothing is told to the
  backend. The asking itself is `askOut` (`docs/DATING_EVENING.md`). It opens and closes with the event `tonight` on the document. Without a profile it leads to the questions, and back.
- **Friends** opens on the chats for whoever has a profile, from the menu; from the picture on Home on who suits you. **Tonight** stands beside its title.
- `ui/next.js`, `next.css`: **Next** at the foot of the drawer, two features that go well after the open panel. Not in Friends, not while somebody new is shown the way
  into the World (`#drawer-on`), not beside the square, and not on a short phone or one on its side.
- `ui/hello.js`, `hello.css`: what comes when the page opens, in place of a whole screen: a small alert beside the menu (on a phone over the line to write in). It leads to Friends,
  or to the tour for somebody new. It goes by itself after 12 seconds, except for an invited friend without a profile; its cross keeps it away for good (`helloOff` in this browser).
- `ui/maker.js`, `maker.css`: "Photo to avatar", always on the stage while no panel, world or home screen is open: one press opens the Photo panel. On the first visits it is a small
  card: upload my photo, or by hand (Character). Once a way was chosen or the card closed (`makerSeen` in this browser) only the button stays. On the friends' page, which leaves photos
  out, it is "Make my avatar" and opens Character. While the card is open, the alert of `ui/hello.js` waits behind it. The changing faces are hair pictures of `public/ui`.
- **My avatar** has the tabs Character, Dress up, Moves, Pet and Photo (`#avatar-tabs`), as Talk has its own.
- `ui/pictures.js`: picture tiles and colour swatches. The list or colour box stays the real control, so the code behind it did not change.
- `ui/welcome.js`: the tour of four steps, each beside the menu button it is about: behind the compass in the top bar, and offered by the small alert until it was seen (kept in this browser as `studioWelcomed`).
- `stage.js`: the stage's backdrop and the pool of light on the floor. The avatars and their lights are not changed by the page's look.

- `ui/open.js`: `openAt('hair' | 'face' | 'top' | 'bottom' | 'shoes')` opens the drawer at the choices for a part of the avatar: Dress up where
  it fits the body, else the row in Character; false when there is nothing to choose.
- `living/light.js`: the lamps follow the mood (warm, cool and dim, slow stage lamps while dancing). The lamp on the face changes little, so skin
  keeps its colour. A Dress up backdrop keeps its own floor and brightness.

**One part at a time** (`ui/jump.js`, since 27 December 2026): Character and Style have a row of buttons that names the parts (Shirt, Over it, Bottom, Shoes), and only the chosen part is there. Before, each was one long page: on a phone 20 to 70 px of it were in sight, and pulled up it covered the avatar. The camera goes to the part one is choosing for (`living/camera.js`). On a phone the sheet has no title, no help and no Next until it is pulled up, a colour is one row, and Looks begins with *Surprise me*. Ready faces are under Face, kept avatars under Saved.

**Writing on a phone** (`ui/typing.js`, rules at the end of `ui/responsive.css`): the keyboard takes about 300 px. The page gets lower with it (`interactive-widget` in `index.html`; an iPhone lies the keyboard over the page instead), `body` has the class `typing`, and the menu, *Next* and the World's round buttons make room for the words. In a chat with a friend only the name, the messages and the line are left. *Send* keeps the keyboard: a message field says `enterkeyhint="send"`. Letters in fields are 16 px on touch screens, or an iPhone enlarges the page. In Talk the sheet has no title, as in My avatar.

**The World held upright** (the last blocks of `world/world.css`, since 27 December 2026; walked at 412x768 and 360x640, keyboard closed and open): the people stay in sight, and so does
everything one can press. Away with others the menu leads nowhere, so its room goes to the picture. On the square there is one thing at a time: a question, a list or Places waits at the bottom,
and the round buttons and the chat come back after it. In a group the name, the people and Leave share a row; in a game so do what it asks and Stop, and the extras stand beside the line to write
in. With the keyboard open only what one writes to is left: where one is, the last words or the question, and the line.

**On phones and tablets** (`ui/choices.css`): in Character, Dress up, Moves, Pet and Photo everything to press is at least 44 px. On a small screen lists of pictures and colours run
sideways, and Style shows **Suggest an outfit** only under Looks, so the choices get the height.

**A new panel**: a button with the class `nav-btn` in `#rail` (or a tab in `#avatar-tabs` or `#talk-tabs`) and the panel in `#drawer` (index.html), and a line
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
| **Walk in the World** or **World** | the square | Hang out, Drive, Places, who is here, a line to write, the signs, Friends (with a profile) | a place, going to a person, sitting, Mute, Block, Report (under a person's dots), Leave |
| **Make my avatar** or **My avatar** | the face and body | the tabs Style (clothes, jewellery, scene), Moves, Pet, Photo | one piece, a gesture, a pet, a photo to choose |
| **My place** | the room | Furnish, Sit, Day, Leave | a piece of furniture |
| **Find friends** or **Friends** | who suits you, the chats, or making a profile | one chat, my profile, **Tonight** | what one can do there |
| **Chat with your avatar** or **Talk** | the AI chat, or Speak | Speak, AI chat, Conversation, Live room | |
| **Present** | the slides | playing the talk | |
| **Share card**, the compass | the card, the tour | | |

Somebody new who begins with **Make my avatar** has a button **Enter the World** under the editor until they have been there once.

## One way for everything (27 December 2026)

- **Letters and corners** come from the variables at the top of `style.css`. Exceptions: 13 px for buttons and labels, 11 px in the phone's menu, 16 px in what one types into, and the headings of Home. `test/consistent.test.js` watches over it.
- **One sign, one meaning** (`ui/icons.js`): globe = World, two people = Friends, speech bubble = talking, house = My place, folded map = Places, smile = company, compass = on the way to somebody, question mark = help.
- **How many are new** is a gold count beside the sign, never over it, in the menu and in the World alike.
- **Something not set up yet** is a notice in gold with "How to fix it". Red is for what went wrong.
- The colours of the share card are those of the clothes and rooms: wine first, then night, forest, brass, blue, violet.
