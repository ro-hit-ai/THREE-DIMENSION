# Backend engineering

What runs on the laptop at `9cc4344`: 43 Python files, 8,414 lines, seven packages (FastAPI, uvicorn, settings, multipart, OpenCV, NumPy, Pillow).

## The programs

| Port | Program | Who may reach it |
| ---: | --- | --- |
| 8000 | `app/main.py`: photos, voices, chat, profiles | this computer |
| 8001 | `app/rooms.py`: rooms, square, groups | this computer; the home network if allowed |
| 8020 | `app/friends.py`: the entrance | invited friends, through ngrok |
| 8030 | `app/admin.py`: who is using it | this computer, with a password |
| 11434 | Ollama | this computer |

`127.0.0.1` means "only from this computer". That one setting protects more than many lines of code. One program for each circle of people makes mistakes harder: a route forgotten in 8000 cannot be reached through 8020.

## The way of a request

```mermaid
sequenceDiagram
  participant P as Page
  participant V as Vite (5173)
  participant F as FastAPI (8000)
  participant L as Logic file
  participant S as SQLite, storage/
  P->>V: POST /api/avatars (photo)
  V->>F: passes it on
  F->>F: size, form, types
  F->>L: decode, find face, check
  L->>S: save only if it passed
  F-->>P: result, or {"error": {"code", "message"}}
```

- **Router and logic are apart.** `chat_api.py` has the addresses, `chat.py` the thinking, without FastAPI. The logic can be tested without a server.
- **One shape for errors.** A code for the program, a message for the person.
- **API schema number.** Page and backend compare it. A backend that was not restarted is noticed at once (`0daec04`).

## Slow work and quick work

Making a voice takes a second, a talking photo minutes. The room server must answer in milliseconds. So:

- the room server is *asynchronous*: one thread, many lines, nobody blocks;
- heavy work runs in a program of its own (MediaPipe's outline, SadTalker), with progress the page can ask for;
- the chat *streams* (chapter 9).

**Flood protection** in the room server is a *token bucket*: 40 tokens a second flow in, at most 120 fit, each message costs one. A short burst passes, a lasting flood does not. The WebRTC handshake needs exactly such a burst.

## Keeping data

- **SQLite:** one file, no server, enough for a laptop and a few friends. New columns are added when the program starts ("have we got this column? If not, add it"). That is a small *migration*.
- **Files** in `storage/`, never in Git: photos, textures, voices. Sounds are deleted after playing.
- **Deleting is real:** with a profile go its answers, choices, messages and photo steps. Reports stay, and the page says so.

## Protecting people

| Danger | Answer | Chapter |
| --- | --- | ---: |
| Hidden data in photos | written again as a new picture | [2](features/02-photo-to-avatar.md) |
| Text that becomes a command | through a file, never the command line | [3](features/03-voice-and-lip-sync.md) |
| Another web site talks to the room server | the Origin check | [6](features/06-live-rooms.md) |
| A changed page | rules on the server | [7](features/07-the-world.md) |
| A stolen database | only hashes of keys and invitations; *messages are plain text* | [8](features/08-friends-and-social.md) |
| A key in a log | taken out before anything is written | [9](features/09-local-ai.md) |

**Known limits**, all written in the project's own documents: no real accounts yet; whoever can open the files of the laptop can read everything in them; ngrok can see what passes through it.

## Starting it

`./start.sh` (`147d041`) starts all of it, says `ok` or `FAILED` for each part, and does no harm when run twice. That property has a name: *idempotent*.
