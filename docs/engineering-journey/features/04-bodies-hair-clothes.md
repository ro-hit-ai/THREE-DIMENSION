# Chapter 4: Bodies, hair and clothes

**Commits:** `b0f3134` and `a1429d0` (16 December) to `dd4ebeb` and `b4d0569` (26 December)
**The one idea to take away:** a foreign body can join your app if one small translator stands between its skeleton and your names.

## 1. What was asked for

**Recorded.** First: a body that looks like a person and not like a doll. Later requests, summarised: hair like in the photo, a woman's body, clothes to change, two ways of
drawing (realistic and stylized), and on 25 December a look for adults instead of children.

## 2. How the requirement was analysed

**Recorded** in three documents written *before* building: `docs/M4_FEASIBILITY.md` (can a program make a 3D person from the photo?), `docs/BASE_MESH_OPTIONS.md` (which
ready-made body may we use?) and `docs/MESH_TEST.md` (does the best candidate really work with our gestures?).

## 3. How it was broken into parts

Body (a mesh with bones) · translator (`retarget.js`) · face (chapter 2) · hair (`hairStyles.js`, `hairFuzz.js`, `herHair.js`) · clothes (`wardrobe.js`, `cloth.js`, `outfit.js`) · way of
drawing (`drawing.js`) · how it stands (`stand.js`, `moods.js`, `fingers.js`).

## 4. What code was studied first

**Recorded.** The candidate bodies themselves, on a test page outside the app: triangles, bones, face shapes, textures, licence. That page still has its own Vite
configuration, so a trial never touched the app.

## 5. Why this technology, and 6. what else

**Recorded.**

| Candidate | For | Against |
| --- | --- | --- |
| Photo-to-3D programs | could be the real person | all studied needed an NVIDIA card; the laptop has Intel graphics |
| MakeHuman (first recommendation) | free of rights (CC0), 66 face shapes | 83,686 triangles; eyes did not close; heavy lashes and textures |
| **Rocketbox (chosen)** | MIT licence, 7,364 triangles, a small skeleton in the face | made for older games, needs better skin and hair |

The paper study recommended one body, and the test chose the other. *That is what the test was for.*

## 7. How it was built: the mechanisms

### The translator

Our gestures say: `shoulder_r` turned by so much from "arm hanging straight down". The foreign model stands with its arms out, and its bones have axes of their own.
Copying numbers would break every limb. Instead `retarget.js` works out once, for each bone, how it would be turned if the model stood in *our* zero pose. Call it *neutral*. Then, in each frame:

```
bone's rotation in the world = our joint's rotation in the world × neutral
```

If our joint is at zero, the bone gets exactly neutral: arms down. If our joint turns, the same turn is laid on top. The model's own axes no longer matter. All gestures
written for the stand-in worked, unchanged.

**A trap in the names:** our `shoulder` is the upper arm. In many skeletons `LeftShoulder` is the collar bone, and the upper arm is `LeftArm`. Matching by name would have been wrong.

### Hair from numbers

Hair went through more versions than anything else: painted ribbons → layers of fine fuzz (`26aad93`) → measured from the photo (`25c7910`) → volume (`87a2718`) → natural edges
(`0bdd6ac`) → locks with a sheen (`48f8334`). Fuzz layers are a cheap trick worth knowing: the scalp is drawn again 18 times, each a little further out, and each layer keeps
only the spots where a hair passes through.
From outside, the dots line up into strands. No strand exists.

### Her body

**Recorded.** The first woman was the man's body reshaped by code (`bb8bca1`). About half an hour later, on another branch, a real female body arrived (`f895024`), and that one is used for
her today. Everything for the face was written in the
man's measures. So her head is *translated into them* (`7572de2`), the same work is done, and the result is translated back. His pictures were compared before and after: identical to the pixel.

### One avatar, two drawings

Realistic and Stylized (`6fe81a9`) are not two models. Every material asks one shared number: 0 or 1. Clothes, hair and movements therefore exist only once.

## 8. Which files, and why

`maleRig.js` and `femaleRig.js` return the same interface as the stand-in did in chapter 1. That is why `index.js` does not know which body it moves.

## 9 to 11. What went wrong, why, and the fix

| Problem | Entry |
| --- | --- |
| The new hairline is still a straight line | [B-010](../debugging.md#b-010) |
| Several people on screen, and the picture stutters | [B-011](../debugging.md#b-011) |

Also recorded: thigh and collar bones had to be re-hung when the model was converted; long hair fell across the face (`f6f386c`, `b198cbb`); spiky hair, mohawk and top knot
never looked right and were taken out of the choice (`dd4ebeb`). Removing is a fix too.

## 12. How it was tested

Numbers for the skeleton (does the wrist reach the same place on every body?) and pictures for the look: since `beb4486` GitHub draws the avatar in headless Chrome after a change, so that somebody can
*look*. "His pictures identical to the pixel" is the strongest test here. It proves that work on her did not change him.

## 13. From the first version to today

Stand-in → styled body → realistic man, all on 16 December; a woman on the 23rd; clothes, hats and jewellery (`e424a3f`); far people drawn more simply (`2b72221`); a natural stance with the weight on
one leg (`071fe59`); relaxed hands; legs, feet and shoes under her skirts (`b4d0569`).

## 14. What to learn from it

1. **Read the licence before you fall in love with the model.** It decided more than beauty did.
2. **Test the candidate with your own data.** The recommendation on paper lost to the measurement.
3. **Translate at the border.** One file knows two skeletons; nobody else has to.
4. **Prove what did not change.** Comparing pictures pixel by pixel makes a big change safe.

## Try it yourself

1. In `retarget.js`, swap `LeftArm` for `LeftShoulder` in a copy, and play `wave`.
2. Set `neutral` to "no rotation" and look at the arms. You now see the model's own axes.
3. Halve the number of fuzz layers. From which distance can you tell?

## Sources

`b0f3134`, `1af2389`, `02d086d`, `d41dd95`, `a1429d0`, `26aad93`, `25c7910`, `87a2718`, `0bdd6ac`, `48f8334`, `bb8bca1`, `f895024`, `7572de2`, `f6f386c`, `b198cbb`, `e424a3f`, `6fe81a9`, `2b72221`, `071fe59`,
`513d191`, `dd4ebeb`, `b4d0569`; `docs/M4_FEASIBILITY.md`, `docs/BASE_MESH_OPTIONS.md`, `docs/MESH_TEST.md`, `docs/MALE_BODY.md`, `docs/CARTOON_LOOK.md`.
