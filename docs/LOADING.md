# How the page starts

What a first visit waits for, and what keeps that short. Measured in headless Chrome on the laptop as a phone: 390x844, 8 Mbit/s, 80 ms, processor slowed 3 times.

| | before | after |
|---|---|---|
| buttons are there | 3.0 s | 3.0 s |
| the avatar is there | 16.3 s | 12.7 s |
| downloaded | 3.8 MB | 2.9 MB |

- **Shaders are made in the background** (`stage.getReady`, used by `loadBody` in `main.js`). Drawn at once, a new body froze the page while the graphics chip made them. The body is dressed first, and what is hidden is left out: the chip makes them one after the other. The outlines of the Stylized look follow once the avatar is there (`drawing.js`, `warm`).
- **`src/early.js`** asks for the first body's files before the rest of the page is set up. Not in `index.html`: there they took the line from the script. When the first body or its files change, change the list (a test compares them).
- **`hair.webp`** in place of a PNG: 0.4 MB, not 1.4 MB, for each body.
- **Hair** is built with the same numbers in less time: the innermost steps in `hairStyles.js` are written out, without `map` and spread.
- **three.js is a file of its own** (`vite.config.js`). Its name stays when only the app changes, so friends do not download it again after an update.
