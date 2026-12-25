# Frontend engineering

What runs in the browser at `9cc4344`: 241 JavaScript files, no framework, two packages (`three` and `@mediapipe/tasks-vision`).

## No React: what does its work here?

You asked to learn React's mechanisms. This project never used React (rule in the first commit, [D-002](decisions.md)). So this page explains the *problem* React solves, and how it is solved here.

**The problem:** data changes, and the page has to follow. When someone joins the square, the list, the counter and a button must all change.

| | React | Here |
| --- | --- | --- |
| You write | what the page should look like for this data | a function `draw()` that sets the elements |
| When data changes | React calls your function again and compares the new description with the last one | we call `draw()` ourselves |
| What changes in the page | only the differences it found | what `draw()` touches |
| Risk | too much is worked out again | we forget to call it, or replace something the user is typing in |
| Costs | a package, a build step, its way of thinking | discipline |

The usual pattern here is a function that builds a part and returns its handles:

```js
export function initPanel({ root, avatar }) {
  const button = el('button', { textContent: 'Wave' });
  button.addEventListener('click', () => avatar.play('wave'));
  root.append(button);
  return { refresh() { button.disabled = !avatar.gestureNames.includes('wave'); } };
}
```

Private state lives in the *closure*: the variables inside the function that only its inner functions can see. That is what a component's state is in React, without the package.

**Was it right?** *Inferred:* for the 3D part clearly; React would never touch it. For the later panels (Friends, World, games) the question is open. They are the kind of page React was made for, and bugs such as B-017 come from sharing the page's
elements by class name, which components make less likely.

## The heartbeat

Everything alive hangs on one function in `main.js`:

```js
function advance(dt, step) {
  speech.tick(dt);        // where is the sound? → the mouth
  conversation?.tick(dt); // who looks at whom
  world.tick(dt);         // how fast does it walk
  avatar.update(dt);      // now put the pose together
  pets.update(dt);
  rooms.tick(dt);         // tell the others, move the others
  party.update(dt); living.update(dt);
  stage.render(step);     // one picture
}
```

(Shortened.) **The order is a rule:** first everything that decides what the avatar does, then the avatar, then whoever needs to know what it did, then the picture. The browser calls it through `requestAnimationFrame`, once for each picture of the screen. At 60 a second there are 16.7 ms
for all of it.

## What Three.js does with that

1. **Scene graph.** Each object has a place *relative to its parent*. Before drawing, Three.js multiplies them down the tree: hand = body × shoulder × elbow × hand.
2. **Leaving out.** What lies outside the camera's view is not sent.
3. **Draw calls.** For each remaining mesh and material: one order to the graphics card. That is why places are merged into a few meshes.
4. **On the card.** The vertex shader puts each corner in its place (bones and morphs are applied there). The fragment shader gives each point its colour (light, shadow, texture).

The processor gives orders, the card fills pixels. If it is slow, ask *which of the two*. Fewer pixels help the card (`quality.js`), fewer orders help the processor.

## Loading: what a first visit waits for

**Recorded** (`docs/LOADING.md`), as a phone with a slowed processor:

| | Before | After |
| --- | ---: | ---: |
| a picture of the avatar | – | 0.6 s |
| the avatar itself | 16.3 s | 9.7 s |
| downloaded | 3.8 MB | 2.9 MB |

The steps: ask for the files earlier (`early.js`); prepare shaders in the background instead of freezing at the first picture; build hair in a worker; keep Three.js in a file of its own, so an update does not load it again; show a still picture where the avatar will stand. The last one changes nothing about
the speed and most about the feeling.

## Keeping it smooth

- `quality.js`: under 42 pictures a second the stage gets fewer pixels, step by step. If a step does not help, it is taken back: then pixels were not the problem.
- `framePace.js`: fewer pictures while the language model writes.
- Workers for hair and faces: long work leaves the page's thread.

## Screens of every size

Three layouts: computer, phone upright, phone on its side (`docs/LAYOUT.md`). One number decides between drawer and sheet, and a test checks that *every* style file uses the same one. What a finger presses is at least 44 pixels high.

**Chapters:** [1](features/01-stage-and-avatar.md) stage · [4](features/04-bodies-hair-clothes.md) bodies · [5](features/05-facial-tracking.md) face · [6](features/06-live-rooms.md) rooms · [7](features/07-the-world.md) World
