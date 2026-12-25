# Technical glossary

Words are added with the chapter that first needs them. The number is that chapter.

| Word | Meaning here | Ch. |
| --- | --- | ---: |
| **Backend** | The Python program that answers the page's requests and keeps data. Started as one address, `/api/health`. | 1 |
| **Easing** | Bending a steady 0-to-1 ramp so a movement starts and ends slowly. | 1 |
| **Frame, `dt`** | One drawn picture, and the seconds since the one before. At 60 pictures a second `dt` is about 0.017. | 1 |
| **Frontend** | What runs in the browser: the page, the 3D stage and the avatar. | 1 |
| **Idle layer** | The movement that is always there: breathing and a slight sway. | 1 |
| **Interface** | The small set of names one part promises to the others. Behind it anything may change. | 1 |
| **Joint** | A named turning point such as `elbow_l`. Turning it moves everything below it. | 1 |
| **`lerp`** | "Linear interpolation": the value a given share of the way from one number to another. | 1 |
| **Material** | How a surface answers to light: its colour, how rough, how metallic. | 1 |
| **Mesh** | A shape made of triangles, together with its material. | 1 |
| **Milestone** | A step that is finished, committed and judged before the next begins. | 1 |
| **Orbit controls** | The Three.js helper that turns the camera around a point when you drag. | 1 |
| **Promise** | JavaScript's "I will tell you when it is done". `play('wave')` gives one. | 1 |
| **Proxy (Vite)** | The page's server passes `/api` on to the backend, so the browser sees one address. | 1 |
| **Pure function** | Same input, same output, no memory and no side effects. | 1 |
| **Radian** | A unit for angles: 3.14 is half a turn, 1.57 a right angle. | 1 |
| **Reduced motion** | A setting in the user's system asking for less movement. The avatar obeys it. | 1 |
| **Rest pose** | The position of the joints before any gesture is added. | 1 |
| **Retargeting** | Making one skeleton follow the movements made for another. | 1 |
| **Rig** | The skeleton of joints with the shapes that hang on it. | 1 |
| **Scene** | The tree of everything Three.js draws: body, lights, ground. | 1 |
| **Shadow map** | A picture of the scene taken from the light, used to tell what lies in shadow. | 1 |
| **WebGL** | The browser's way to the graphics card. Three.js speaks it for us. | 1 |
