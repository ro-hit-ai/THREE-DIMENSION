# How the page starts

What a first visit waits for, and what keeps that short. Measured in headless Chrome on the laptop as a phone: 390x844, 8 Mbit/s, 80 ms, processor slowed 3 times (the page only: Chrome does not slow threads such as the hair's, so a real phone gains less there).

| | before | after |
|---|---|---|
| buttons are there | 3.0 s | 3.0 s |
| the avatar's picture is there | - | 0.6 s |
| the avatar is there | 16.3 s | 9.7 s |
| downloaded | 3.8 MB | 2.9 MB |

- **Shaders are made in the background** (`stage.getReady`, used by `loadBody` in `main.js`). Drawn at once, a new body froze the page while the graphics chip made them. The body is dressed first, and what is hidden is left out: the chip makes them one after the other. The outlines of the Stylized look follow once the avatar is there (`drawing.js`, `warm`).
- **`src/early.js`** asks for the first body's files before the rest of the page is set up. Not in `index.html`: there they took the line from the script. When the first body or its files change, change the list (a test compares them).
- **`hair.webp`** in place of a PNG: 0.4 MB, not 1.4 MB, for each body.
- **Hair** is built with the same numbers in less time: the innermost steps in `hairStyles.js` are written out, without `map` and spread.
- **three.js is a file of its own** (`vite.config.js`). Its name stays when only the app changes, so friends do not download it again after an update.
- **A picture of the avatar** (`public/ui/first-avatar.webp`, 14 KB, `#still` in `index.html`) stands on the stage from the first moment, exactly where the avatar will be, and fades when that is drawn (`dropStill`). Whoever chose their own hair, clothes or the Stylized look sees its shade, not somebody else. It is the standard avatar cut out: make it again with `still-test.html` when the standard look, the stance, the lamps or the camera change, and raise its `?v=` in `index.html` (browsers keep `/ui` pictures for a week).
- **The first hair is built in a thread** (`hairAhead.js`, `hair.worker.js`) while the files come, so the page does not stand still for it. Without a thread it is built in the page, with the same numbers.
- **Somebody new starts dressed for the evening** (`START_LOOKS` in `wardrobe.js`, `startLook` in `dressUp.js`): the jacket's files are asked for with the body's (`early.js`) and it waits for them for up to 1.5 s. Whoever was here before, or has put on anything, keeps their own clothes; nothing is stored until they choose. The first pictures show these clothes.
- **The body somebody chose comes back** (`keepBody`, `keptBody` in `dressUp.js`; this browser only, never from a photo). Before, everyone started as the man again, and friends in the World saw him. A woman's files and picture (`first-avatar-woman.webp`, made with `/still-test.html?woman`) are then the first ones. A profile from before this gets its card's body once (`wearMine`, `dating/panel.js`).
- **The rooftop behind the profile's questions is built in steps** (`rooftopInSteps`, `later` in `party.js`): the first question is there at once and the rooftop follows. The longest standstill on two phones slowed 4 times went from about 3.8 s to 0.7-0.8 s.
