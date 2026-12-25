# Architecture decision journal

One entry per decision that later work depended on. "Reason" says whether it was written down at the time.

### D-001: Everything runs locally and costs nothing
- **When:** 16 December, `9886a2d` (`CLAUDE.md`). Made stricter the same afternoon in `02d086d`: no GPU and no rented hardware.
- **Reason:** recorded as the owner's rule. The rule names the laptop: integrated graphics, processor only.
- **What followed:** the photo-to-3D work on GPUs was parked, a ready-made body was adapted instead, and AI chat later used Ollama.
- **Price:** quality and speed are limited by one laptop.

### D-002: Plain JavaScript, no React, no TypeScript
- **When:** 16 December, `9886a2d`.
- **Reason:** not recorded. Inferred: most of the screen is drawn by the 3D loop, and the page around it was tiny.
- **What followed:** two runtime packages in the frontend at `9cc4344`: `three` and `@mediapipe/tasks-vision`.
- **Price:** no framework decides where page code goes. `main.js` grew from 73 to 641 lines.

### D-003: Sixteen named joints are the contract
- **When:** 16 December, `9886a2d` (`docs/AVATAR.md`).
- **Reason:** recorded: "swap the procedural stand-in for a photo-based avatar later without touching gestures."
- **What followed:** the styled body and the realistic man used the same gestures the same day.
- **Price:** a body with another skeleton needs a translator (`retarget.js`), and fingers and face are not among the 16.

### D-004: Gestures are functions of time, not animation files
- **When:** 16 December, `9886a2d`.
- **Reason:** the form is recorded, the reason is not. Inferred: testable without a screen, and easy to calm down for reduced motion.
- **Price:** every movement is written by hand as numbers.

### D-005: One milestone, one commit, then stop
- **When:** 16 December, `9886a2d` (`CLAUDE.md`).
- **Reason:** recorded as a rule: "Stop after each milestone and wait for the owner."
- **What followed:** the owner could judge each step before the next one was built on it.
- **Price:** the history of M0 to M3 shows results, not the way there.
