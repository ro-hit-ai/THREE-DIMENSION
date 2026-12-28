# One command to start everything

After the computer was off, nothing of the app is running, and the friends' link is dead. In a terminal (Linux):

```bash
cd /path/to/THREE-DIMENSION
./start.sh
```

| | |
|---|---|
| `./start.sh` | the app on this computer, the AI chat's model program (if Ollama is installed), the friends' entrance and its **public link** |
| `./start.sh local` | the same without the friends' entrance and link: nothing is open to the internet |
| `./start.sh status` | what is running |
| `./start.sh demo` | ten made-up people to test with; `./start.sh demo off` removes them ([DEMO_PEOPLE.md](DEMO_PEOPLE.md)) |
| `./start.sh stop` | stops what this command started; the friends' link is closed then too |

- It says `ok` or `FAILED` for each part, and for a failed one where its messages are (`storage/run/`, never in git).
- What is running already is left alone, so it does no harm to run it twice. `stop` does not touch what was started in another way.
- The programs go on when the terminal is closed. They end when the computer is switched off; they do not start by themselves.
- When the app is newer than the friends' page, it asks whether to update what your friends see. Only `y` or `yes` does; anything else, no answer for a minute, or a start without a terminal keeps the page as it was. Everything else starts either way.
- The owner's page is not part of it: it asks for its password ([ADMIN.md](ADMIN.md)).
- Setting up the first time: Requirements in the [README](../README.md); ngrok: [FRIENDS_ONLINE.md](FRIENDS_ONLINE.md).

*Not tried:* macOS. On Windows start the parts by hand, as in the README.
