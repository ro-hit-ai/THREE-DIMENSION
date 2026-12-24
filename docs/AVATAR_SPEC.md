# M2 (part 1): photo-driven stylised avatar

## Flow
1. Upload a photo (M1). It passes the checks and is stored with its face box and 5 landmarks.
2. `POST /api/avatars/{id}/spec` measures the stored photo (`backend/app/analysis.py`) and saves an `AvatarSpec`.
3. The frontend builds the stylised character from the spec (`frontend/src/avatar/styledRig.js`). `PUT` saves edits.
4. Deleting the photo deletes the spec; the UI goes back to the standard avatar.

## API (errors use `{"error": {"code", "message"}}`)
| Route | Behaviour |
| --- | --- |
| `POST /api/avatars/{id}/spec` | measure the photo, overwrite the spec, return `{avatar_id, spec, source: "photo", notes}` |
| `GET /api/avatars/{id}/spec` | the saved spec; 404 `no_spec` before one is built |
| `PUT /api/avatars/{id}/spec` | replace with edited values (validated); `source: "edited"` |

`notes` are plain-English caveats from the measurement (for example "hair colour was not guessed").

## What is measured (all in Lab colour space, results converted to sRGB hex)
- **Skin**: three patches (both cheeks, forehead) sized relative to the eye distance. In each patch the darkest 15% and
  brightest 15% (shadows, highlights) are dropped and the median taken; the final colour is the median of the three
  patch medians, so one bad patch (a fringe, glasses frame) is outvoted.
- **Hair**: a patch above the forehead. Returns `null` (spec keeps its default colour, with a note) when the patch is
  mostly outside the photo, busy (random clutter), too similar to the skin (bald or short hair), or white/grey like a wall.
- **face_ratio** = box width / box height, **eye_spacing** = eye distance / box width, **mouth_width** = mouth corner
  distance / box width. The detector box is approximate, so these are approximate; they are clamped into range.
- Not measurable from a face photo, so left at defaults: hair style, build, height, clothes.

## AvatarSpec fields and ranges (backend `spec.py` = frontend `avatar/spec.js`)
`skin_tone`, `hair_color`, `shirt_color`, `trouser_color` (`#rrggbb`), `hair_style` (short, buzz, long, bun, bald),
`face_ratio` 0.70-1.00, `eye_spacing` 0.30-0.60, `mouth_width` 0.25-0.60, `build` 0.85-1.15, `height` 0.85-1.15.
`figure` (male, female): the shape of the Male body (Shape: Woman), see [WOMAN_SHAPE.md](WOMAN_SHAPE.md). Chosen by the user, never read from the photo; the browser keeps it, so a new photo or a reset keeps it too.

## Frontend
- `buildStyledRig(spec)` has the same joints, joint positions and rest pose as the mannequin (tested), so gestures are unchanged.
  `rig.applySpec(spec)` updates colours, face layout, hair, body thickness and size live without rebuilding the skeleton.
- Character panel: Male / Female / Cartoon switch, colour pickers, hair style, sliders. With a photo avatar linked, edits are
  saved (debounced PUT) and "Reset to values from the photo" re-measures.
- Not yet: projecting the photo onto the face (next step).
