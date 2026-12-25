# Debugging journal

Each entry goes from symptom to cause to fix. If a step has no record, the entry says so.

<a id="b-001"></a>
### B-001: An interrupted gesture dips before the next one

- **Status:** open. Found while writing chapter 1; not reported by anybody. Present in `9886a2d` and still in `9cc4344`.
- **Symptom:** play `wave`, and after 1.2 s play `success`. The right arm should go from raised to higher. It sinks first.
- **Measured** (`shoulder_r` z in radians; more negative is higher):

| Time | Arm | |
| ---: | ---: | --- |
| 1.20 s | -1.430 | waving; `success` starts |
| 1.27 s | -1.390 | |
| 1.37 s | **-1.022** | lowest point |
| 1.50 s | -2.424 | |
| 1.67 s | -2.839 | arms up |

- **Cause:** both gestures are weighed against the *idle* pose, where the arm hangs down. The old one fades out in 0.3 s, the new one fades in over
  0.45 s. At 1.37 s the old weight is about 0.33 and the new one about 0.22. Together they do not hold the arm up, so idle pulls it down.
  Check it: -1.35 × 0.325 = -0.439; then -0.439 × 0.784 - 2.75 × 0.216 = -0.938; with the rest pose of -0.08 that is -1.018.
- **Why the test missed it:** "interrupting a gesture blends instead of snapping" compares only the *first frame* after the interruption.
- **A possible fix (not made, not tried):** remember the pose at the moment of the interruption and blend from it to the new gesture, so idle takes
  no part. The test would then follow the arm through the whole change and demand that it never goes below where it started.
- **Lesson:** "does not jump" and "goes the right way" are two different questions.

### B-002: The stand-in's hair covers its eyes

- **Status:** never fixed; the stand-in is no longer the body people see by default.
- **Symptom:** in the first version the eyes are hidden under the hair. See the picture in [chapter 1](features/01-stage-and-avatar.md).
- **Cause (inferred from `rig.js`):** the hair is a slightly larger ball around the skull, open at the bottom, with its edge about 10.4 cm above
  the head joint all the way round. The eyes sit at 13 cm, so they are inside it. The front needs a higher edge than the back, and one level cut
  cannot give both.
- **Why the tests missed it:** they check joints and numbers, never the picture.
- **Lesson:** look at it. Later work made pictures part of checking (`beb4486`, 21 December, renders screenshots on GitHub).
