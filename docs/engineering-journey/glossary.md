# Technical glossary

Words are added with the chapter that first needs them. The number is that chapter.

| Word | Meaning here | Ch. |
| --- | --- | ---: |
| **`lerp`** | "Linear interpolation": the value a given share of the way from one number to another. | 1 |
| **Agent** | A program with a language model that acts, looks at the result and goes on. | 13 |
| **Allow-list** | A list of what is permitted; everything else is refused. | 11 |
| **API schema number** | A number the page compares with the backend's, so an old backend is noticed instead of causing odd errors. | 2 |
| **Authoritative server** | The server's version of the truth counts; pages only ask. | 7 |
| **Autopilot** | A program that uses the car's own controls to follow a way. | 16 |
| **Backend** | The Python program that answers the page's requests and keeps data. Started as one address, `/api/health`. | 1 |
| **Blendshape score** | A number from 0 to 1 for one expression, such as `jawOpen`. MediaPipe gives 52. | 5 |
| **Branch** | A line of work of its own in Git. | 13 |
| **Calibration** | Finding out what a tool shows for a known or resting state, and correcting for it. | 5 |
| **CC0, MIT** | Licences. CC0 gives up all rights; MIT allows nearly everything as long as the licence text stays with the work. | 4 |
| **CI, workflow** | A computer at GitHub that runs checks when code arrives. | 12 |
| **Cloth simulation** | Working out how cloth falls, by treating it as many points tied together. | 14 |
| **Codec, WebCodecs** | A way to pack pictures or sound; WebCodecs is the browser's direct access to it. | 3 |
| **Confidence** | How much evidence stands behind an estimate, from 0 to 1. | 11 |
| **Cookie** | A small text the browser keeps for a site and sends along with each request. | 8 |
| **Data channel** | A WebRTC line for messages instead of sound or video. | 6 |
| **Draw call** | One order to the graphics card to draw something. Many small orders cost more than one big one. | 4 |
| **Easing** | Bending a steady 0-to-1 ramp so a movement starts and ends slowly. | 1 |
| **Envelope** | How strong a sound is over time, as a list of numbers. | 3 |
| **EXIF** | Hidden data inside a photo: camera, time, often the place. Removed on upload. | 2 |
| **Fake, stand-in** | A simple replacement for a real part, used in tests. | 12 |
| **Flaky** | A check that sometimes fails although nothing is wrong. | 12 |
| **Frame, `dt`** | One drawn picture, and the seconds since the one before. At 60 pictures a second `dt` is about 0.017. | 1 |
| **Frontend** | What runs in the browser: the page, the 3D stage and the avatar. | 1 |
| **Full mesh** | Everyone is connected to everyone else directly. | 6 |
| **Geometric mean** | The root of the product of two numbers. It is low as soon as one of them is low. | 8 |
| **Glare** | Both sides make an offer at the same moment. | 6 |
| **Graph** | Points joined by lines, such as crossings and roads. Used to find ways. | 16 |
| **Half-life** | The time after which something counts half. | 11 |
| **Hash (sha256)** | A fingerprint of a text. Easy to make, practically impossible to turn back. | 8 |
| **Headless browser** | A real browser without a window. | 12 |
| **Hysteresis** | Different limits for switching on and off, so that nothing flickers at the border. | 7 |
| **Idle layer** | The movement that is always there: breathing and a slight sway. | 1 |
| **Interface** | The small set of names one part promises to the others. Behind it anything may change. | 1 |
| **Inverse kinematics** | Working out the joint angles that bring a hand to a given place. | 10 |
| **Jitter** | Small trembling in measured values. (In networks: arrival times that vary.) | 5 |
| **Jitter buffer** | A short waiting room for sound, so that late pieces do not make gaps. | 6 |
| **Joint** | A named turning point such as `elbow_l`. Turning it moves everything below it. | 1 |
| **Landmarks** | Named points on a face, such as the eye corners or the tip of the chin. | 2 |
| **Language model** | A program that continues text, one piece at a time, from what it learned in training. | 9 |
| **Leader (games)** | The one page that keeps the time and score of a game. | 10 |
| **Lobby** | The square's rules on the server: who is there, near whom, asked by whom. | 7 |
| **Material** | How a surface answers to light: its colour, how rough, how metallic. | 1 |
| **Median** | The middle value of a sorted list. One extreme value does not move it. | 2 |
| **MediaPipe** | Google's free toolkit for reading faces, hands and bodies from pictures. | 5 |
| **Merge, pull request** | Bringing a branch into another; a pull request is the page where that is described and discussed. | 13 |
| **Merged mesh** | Many shapes joined into one, so they are drawn with one order. | 7 |
| **Mesh** | A shape made of triangles, together with its material. | 1 |
| **Milestone** | A step that is finished, committed and judged before the next begins. | 1 |
| **Morph target** | A second position for every point of a shape; the graphics card blends towards it. | 2 |
| **Moving average** | An average in which new values count more than old ones. | 11 |
| **Mutation testing** | Breaking the code on purpose to see whether a test notices. | 11 |
| **Neutral (retargeting)** | How a foreign bone is turned when the model stands in our zero pose. | 4 |
| **Normal map** | A picture that tells the light which way a surface faces, so it seems to have folds. | 14 |
| **Offer, answer** | The two messages with which two browsers agree on a direct line. | 6 |
| **Ollama** | A program that runs open language models on one's own computer. | 9 |
| **One Euro filter** | Smoothing that is strong for slow movement and weak for fast movement. | 5 |
| **Orbit controls** | The Three.js helper that turns the camera around a point when you drag. | 1 |
| **Origin check** | The server looks at which web site a page came from and refuses strangers. | 6 |
| **Oscillator** | The part of the browser's sound that makes a plain tone. | 17 |
| **Path finding** | Looking for a way round what stands in the way, often over a grid. | 15 |
| **Pinning** | Asking for exactly one version of a package. | 5 |
| **Promise** | JavaScript's "I will tell you when it is done". `play('wave')` gives one. | 1 |
| **Prompt** | The text given to a language model, with the instructions. | 9 |
| **Proxy (Vite)** | The page's server passes `/api` on to the backend, so the browser sees one address. | 1 |
| **Pure function** | Same input, same output, no memory and no side effects. | 1 |
| **Pure pursuit** | Steering toward a point a little ahead on the way. | 16 |
| **Radian** | A unit for angles: 3.14 is half a turn, 1.57 a right angle. | 1 |
| **Reduced motion** | A setting in the user's system asking for less movement. The avatar obeys it. | 1 |
| **Regression** | Something that worked before and is broken by a change. | 12 |
| **Regularised fit** | A search for the best values in which extreme values cost something. | 2 |
| **Rest pose** | The position of the joints before any gesture is added. | 1 |
| **Retargeting** | Making one skeleton follow the movements made for another. | 1 |
| **Rig** | The skeleton of joints with the shapes that hang on it. | 1 |
| **Sample rate** | How many numbers describe one second of sound, for example 22,050. | 3 |
| **SAPI** | The speech voices built into Windows. | 3 |
| **Scene** | The tree of everything Three.js draws: body, lights, ground. | 1 |
| **Session** | One running conversation with an agent. A new one knows only what is written down. | 13 |
| **SFU, MCU** | Servers in the middle of a call: one forwards every voice, the other mixes them. | 6 |
| **Shader** | A small program on the graphics card that decides the colour of each point. | 4 |
| **Shadow map** | A picture of the scene taken from the light, used to tell what lies in shadow. | 1 |
| **Shallow clone** | A copy of a repository without its older history. | 13 |
| **Signalling** | Passing on the first messages until two browsers can talk directly. | 6 |
| **Skinning** | Points of the skin follow several bones, each with a share, so elbows bend softly. | 4 |
| **Spec** | The short list of measurements that describes an avatar: colours, proportions, hair. | 2 |
| **Stand-in part** | A simple piece that takes the place of one somebody else is still making. | 17 |
| **State** | Everything one must know to go on from here. | 10 |
| **Streaming** | Passing an answer on piece by piece instead of at the end. | 9 |
| **STUN, TURN** | Helpers across the internet: one tells you your public address, the other passes everything on. | 6 |
| **Texture** | A picture laid over a shape. | 2 |
| **Token** | A piece of a word; the unit in which language models read and write. | 9 |
| **Transform (4 × 4)** | Sixteen numbers that say how something is turned, moved and scaled. | 5 |
| **Triangle count** | Shapes are made of triangles; fewer are quicker to draw. | 4 |
| **TTS** | "Text to speech": a voice made by the computer. | 3 |
| **Tunnel (ngrok)** | A service that gives a program on your computer a public address. | 8 |
| **Viseme** | The mouth shape that belongs to a speech sound. P, b and m share one: lips closed. | 3 |
| **WebGL** | The browser's way to the graphics card. Three.js speaks it for us. | 1 |
| **WebRTC** | The browser's way to talk directly to another browser. | 6 |
| **WebSocket** | A line between page and server that stays open in both directions. | 6 |
| **Wildcard** | One suggestion a day from further down the list, so not only look-alikes appear. | 8 |
| **Worker** | A second thread in the browser. It cannot touch the page, only exchange messages with it. | 5 |
| **Worktree** | A second folder of the same repository with another branch in it. | 13 |
