# Architecture: how it grew

An overview across the chapters. Numbers are counted in the commits named.

## Today, in one picture

```mermaid
flowchart LR
  subgraph Browser["Each person's browser (plain JavaScript)"]
    Page[Page and panels] --> Main["main.js: the loop"]
    Main --> Avatar["Avatar: one interface, several bodies"]
    Main --> Stage["Stage: Three.js"]
    Main --> Rooms[Live rooms]
    Tracker[MediaPipe in a worker] --> Avatar
  end
  subgraph Laptop["The owner's laptop (Python)"]
    API["FastAPI :8000"] --> DB[("SQLite and storage/")]
    API --> Voice[Voices]
    API --> Ollama["Ollama :11434"]
    RoomServer["Room server :8001: rooms, square, groups"]
    Friends["Friends' entrance :8020"] --> API2["only profiles, voices, rooms"]
    Admin["Owner's page :8030"]
  end
  Page -->|"/api"| API
  Rooms -->|WebSocket| RoomServer
  Rooms <-->|WebRTC, directly| Other[Other browsers]
  Internet((Internet)) -->|ngrok, invited only| Friends
```

`API2` stands for the short list of things friends may use. It is not a program of its own.

## Growth

| Commit | Day | JavaScript files | Lines | Python files | Lines | Documents |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `9886a2d` | 16 Dec, noon | 6 | 491 | 3 | 35 | 2 |
| `02d086d` | 16 Dec, afternoon | 17 | 2,145 | 15 | 1,856 | 9 |
| `b43e707` | 19 Dec | 42 | 5,762 | 20 | 3,148 | 13 |
| `0a51f5e` | 21 Dec | 55 | 7,969 | 27 | 4,451 | 15 |
| `116f675` | 23 Dec | 98 | 14,246 | 30 | 5,532 | 24 |
| `a236b5e` | 24 Dec | 141 | 19,181 | 35 | 6,639 | 34 |
| `9cc4344` | 26 Dec | 241 | 26,882 | 43 | 8,414 | 46 |

Lines are long in this project, so compare the columns with each other and not with other projects.

## Five shapes, one after the other

1. **A page with a doll** (`9886a2d`). One loop, one body, a backend that only says it is alive.
2. **A photo studio** (`f853afa` to `0a51f5e`). Python measures, the browser builds. The *spec* is the border.
3. **A performer** (`827131a`, `0b88524`). Sound drives the mouth, a model writes the words. The backend becomes a set of helpers.
4. **A meeting place** (`148290b`, `68837da`). For the first time there is somebody else. A second server and a second kind of connection appear, and rules about people.
5. **A small world** (`6d3c3d0`, `22b7adc`). Rules on the server, places in code, a guarded entrance.

## Borders that held

| Border | Made in | Who has moved behind it since |
| --- | --- | --- |
| Avatar's interface (joints, `play`) | first commit | stand-in, styled body, man, woman |
| `SpeechEngine` | M3 | Windows voices, eSpeak, Piper |
| The spec | M2 | photo, manual editor, cards in Friends |
| Messages in `protocol.js` | live rooms | dates, World, rides, games, pets, live faces |
| `FaceDetector` | M1 | YuNet, the fake one, the MediaPipe outline beside it |

A border held whenever it stood *where change came* and was *small*.

## Where it hurts

- **`main.js`** knows everybody: 641 lines, touched by nearly every feature.
- **Two truths:** seats and tricks are written in Python and in JavaScript.
- **One laptop** is the server for everyone. When it sleeps, the friends' page is gone.
- **`avatars.db`** holds photos' data and friends' data in one file. Before anything public, sign-in and separation must come. The documents say so.

Next: [frontend](frontend.md) · [backend](backend.md) · [decisions](decisions.md)

## The same table a day later

| Commit | Day | JavaScript files | Lines | Python files | Lines | Documents |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `f7f842c` | 26 Dec, late evening | 281 | 30,963 | 45 | 9,198 | 49 |

A sixth shape: **reasons to stay** (chapters 14 to 18). It needed hardly any new server code. The line between two pages, `protocol.js`, carried coffees, dances and visits as it had carried games, and `readPlan` became the guard for flats that come from others.
`main.js` grew from 641 to 665 lines, because the new things hang on the World and not on the page.
