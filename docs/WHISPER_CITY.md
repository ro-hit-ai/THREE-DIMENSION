# The Whisper City

A street of 2090 that floats above the clouds at night. **Whisper a word and it leaves your lips as glowing letters and floats down the street.** Let it go, or leave it hanging there: friends who walk the same street later find it and can answer it.
Opened with *Wonders* in the World. It is loaded only then.

## What one does

| | |
|---|---|
| Walk | hold *Walk* or *Back*, the up and down keys or W and S, or pull the picture up or down. *Next word* goes to the next one by itself. No two words hang equally far along, so each can be opened, however many were left at one place |
| Whisper | *Whisper*, then say it close to the microphone; or write it in the line beside it. Up to 6 words and 40 characters, in any script |
| Decide | the word floats for you alone until you press *Leave it here* or *Let it go* |
| Find | the word a step ahead drifts to you, with who left it and when, and its answers above it |
| Answer | *Answer*, then whisper or write; it is left only after *Leave this answer* |
| Change your mind | *More* at your own word: *Take it back*. Its answers go with it |

## What goes where

- **The sound of your voice** is made into text by the browser. Some browsers do that on their maker's servers; then the first press only says so, and listens at the second (`chat/listen.js`, as in the AI chat). We never record, keep or send sound.
- **A word is sent only by *Leave it here* or *Leave this answer*.** What is sent: the text, the name you go by in the World, where on the street you stand, and the key this browser has for the World. The page says who can read it before you press.
- **It is kept** in the app's own database (`avatars.db`) on the computer the app runs on, for 60 days. Of the key only the hash is kept. Friends' words are on the computer of the friend who invited them, who can read them there.
- **Friends' page:** the entrance for invited friends (`app/friends.py`) passes the street on, behind the invite like everything else. Friends see it once their page is built again and the entrance is restarted; that is the owner's step.

## What protects people

The server decides (`backend/app/whispers.py`), not the page. Phone numbers, email addresses and links are not taken. *Report* hides a word at once for whoever reports it, and for everyone when two people did. *Block* works both ways, here and on the square: it is the World's own list, and is undone there.
At most 20 words and answers a day from one browser, 8 answers to a word, and the 48 newest words on the street. *Not covered:* there is no list of rude words, and whoever clears their browser has a new key and is not known as the one blocked before; the same is true on the square.

Without the backend, or with one from before this, words still float; the page says that none can be left or found. The API number (`API_SCHEMA`) was left as it is on purpose: the friends' page that is out now goes on working with the new backend.

## Files

| File | What | Needs |
|---|---|---|
| `src/wonders/door.js` | the list of wonders and the way into each | browser |
| `src/wonders/whisper/words.js` | what a whisper is, where words hang, walking | nothing |
| `src/wonders/whisper/street.js` | the words on the server | nothing |
| `src/wonders/whisper/floating.js` | a word that glows and sways | three.js |
| `src/wonders/whisper/place.js` | the street | three.js |
| `src/wonders/whisper/index.js`, `whisper.css` | the page | browser |
| `backend/app/whispers.py` | keeps, hands out and guards the words | FastAPI |

Tests: `frontend/test/whisper.test.js`, `backend/tests/test_whispers.py`. While developing: `document.dispatchEvent(new CustomEvent('open-wonder', { detail: 'whisper' }))`.
