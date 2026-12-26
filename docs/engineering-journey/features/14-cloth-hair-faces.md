# Chapter 14: Real cloth, softer hair and ready faces

**Commits:** cloth `fdc1d28`, `dbd3a00`, `5e2c09d`, `64b3535`, `a939c92`, `bbd47d6`; faces `2e04c46`; hair `aa8e401`, `5d683ad`, `b653937` · **Date:** 26 December
**The one idea to take away:** do the expensive work once, on the maker's computer, and ship only its result.

## 1. What was asked for

**Recorded** (coordination session, summarised). People, clothes and accessories should look clearly better made, with other avatar apps as a reference and nothing copied from them. First one sherwani as a trial, then ten more garments for him and for her, then faces and bodies.

## 2. How the requirement was analysed

**Inferred** from the first commit. Until then a coat was *drawn*: the body's own surface, pushed outward and coloured. That gives the right outline and no folds. What the eye takes for "real cloth" is mostly small: folds, seams, a collar that stands, an edge with thickness.

## 3. How it was broken into parts

One garment on one body, looked at (`fdc1d28`) → the tools that make any garment from a list of numbers (`dbd3a00`) → all of them on both bodies (`5e2c09d`) → the difficult places: raised arms, sitting, armholes, long hair on a hood.

## 4. What code was studied first

**Recorded** in `frontend/tools/clothes/README.md`: the bodies are read *out of the running app*, not from the original model files. So the garment is sewn round the body people really see.

## 5. Why this technology, and 6. what else

| Way | Good | Bad |
| --- | --- | --- |
| Go on drawing clothes on the body | nothing to load | no real folds |
| Compute the cloth live in the browser | moves truly | far too much for a phone, for ten people at once |
| Buy or copy ready garments | quick | licences; and they fit other bodies |
| **Compute once in Blender, ship a light mesh** | real folds, cheap to draw | the folds do not change when one moves |

**Recorded:** the tool is a download of about 430 MB, needed only by whoever makes garments. The project's rule is to ask before downloading and to name the size first; the owner agreed.

## 7. How it was built: the mechanisms

### From a cylinder to a coat

1. `build.py` makes a loose shape round the body and cuts it open at neck, front, cuffs and hem.
2. `hang.py` lets the arms come down while Blender's cloth simulation makes the shape *hang*. That takes one to four minutes for one garment.
3. `finish.py` makes two things of the result: a **light mesh** with the big shape, and a **normal map** with the small folds.

### A picture that pretends to be a shape

A normal map says for each point of the surface which way it *faces*. Light only cares about that. So a flat piece of cloth with the right picture shines and darkens as if it had folds, although no extra triangle is there. Look along the edge of a sleeve and you see the trick: the outline is smooth.

### What it weighs

**Measured** at `f7f842c`: all garments together are 9.3 MB, and a browser fetches only those somebody wears. When a file cannot be fetched, the old drawn coat is worn instead. Nobody stands there without clothes.

### Ready faces

Twelve faces and five builds for each body are *numbers* for the sliders the project already had (chapter 2), not twelve models. So each one can be changed further, and works with every hair and every coat.

## 8. Which files, and why

`frontend/tools/clothes/` makes them and is never loaded by the app; `avatar/tailored.js` reads and wears them; `avatar/outfit.js` says which exist. Maker and wearer share only a file format.

## 9 to 11. What went wrong, why, and the fix

| Problem | Cause | Fix |
| --- | --- | --- |
| Cards in Friends showed the old drawn clothes ([B-023](../debugging.md#b-023)) | the picture was taken before the files had come | `bbd47d6` |
| A test took 15 GB of memory ([B-024](../debugging.md#b-024)) | a failed comparison tried to *print* a whole garment | `38093ea` |
| Gaps at the armholes of waistcoats | *recorded* in the commit title; how it was seen: **no record** | `64b3535` |
| Legs came through long cloth when sitting | the cloth now goes along with the legs | `a939c92` |
| Long hair ran through hoods and collars | it now lies on them | `d7361a9` |

## 12. How it was tested

`tailored.test.js` puts *every* garment on him and on her, takes it off again and checks that the body is as before. **Not** tested by numbers: whether it is beautiful. That was judged from pictures.

## 13. From the first version to today

Coats drawn on the body (chapter 4) → one sherwani of cloth → twenty-two garments. The drawn ones stay for patterns, prints and bad connections.

## 14. What to learn from it

1. **Try one before you make ten.** The sherwani answered whether the way works.
2. **Compute early, not live,** when the result is the same for everyone.
3. **Keep the old way as a net** for the day the new one does not load.
4. **Whatever loads later changes who must wait for whom** (B-023).

## Try it yourself

1. Block `*-normal.webp` in the browser's network tools. What disappears, and what stays?
2. Add a garment to `specs.py` as a longer copy of another one and make a quick draft. Which numbers mattered?
3. Read `test/tailored.test.js` and list what could still be wrong although it passes.

## Sources

The commits above; `frontend/tools/clothes/README.md`; `docs/TESTS.md`; the coordination session of 26 December, summarised.
