#!/usr/bin/env bash
# Everything the app needs, with one command (docs/START.md):
#   ./start.sh          the app on this computer, the friends' page and its public link
#   ./start.sh local    only the app on this computer; nothing is open to the internet
#   ./start.sh status   what is running
#   ./start.sh stop     stops what this command started
#   ./start.sh demo     ten made-up people to test with, in Friends and in the World; `demo off` removes them (docs/DEMO_PEOPLE.md)
# What is running already is left alone. The programs go on when the terminal is closed; they end when the computer does.
set -u
HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
RUN=${START_RUN:-$HERE/storage/run} # what each program says, and its number; storage/ is never in git
PY=$HERE/backend/.venv/bin/python
APP=${APP_PORT:-5173} API=${API_PORT:-8000} ROOMS=${ROOMS_PORT:-8001} FRIENDS=${FRIENDS_PORT:-8020} CHAT=${CHAT_PORT:-11434}

open() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null || (exec 3<>"/dev/tcp/::1/$1") 2>/dev/null; } # does a program answer on this port?
began() { ps -o lstart= -p "$1" 2>/dev/null; } # a number is used again after a restart: with its starting time it is surely the same program
ours() { local pid when; [ -f "$RUN/$1.pid" ] && { read -r pid; read -r when; } <"$RUN/$1.pid" && [ -n "$when" ] && [ "$(began "$pid" | xargs)" = "$when" ] && echo "$pid"; }

# run <name> <folder> <command...>: in a session of its own, so it can be stopped with all it started
run() {
  local name=$1 dir=$2 pid; shift 2
  (cd "$dir" && exec setsid "$@" >"$RUN/$name.log" 2>&1 </dev/null) &
  pid=$!; sleep 0.2; printf '%s\n%s\n' "$pid" "$(began "$pid" | xargs)" >"$RUN/$name.pid"
}
# up <name> <port> <words> <folder> <command...>
up() {
  local name=$1 port=$2 words=$3; shift 3
  if open "$port"; then echo "  ok      $words (was running already)"; return 0; fi
  run "$name" "$@"
  for _ in $(seq 120); do
    if open "$port"; then echo "  ok      $words"; return 0; fi
    [ -n "$(ours "$name")" ] || break
    sleep 0.25
  done
  echo "  FAILED  $words. What it said: $RUN/$name.log"; return 1
}

demo() { # comes back with every start until it is switched off
  if [ -n "$(ours demo)" ]; then echo "  ok      demo people (were there already)"; return 0; fi
  run demo "$HERE/backend" "$PY" -m app.demo run
  sleep 1.5
  if [ -n "$(ours demo)" ]; then echo "  ok      ten demo people in Friends and in the World"; else echo "  FAILED  demo people. What it said: $RUN/demo.log"; return 1; fi
}
demo_off() {
  rm -f "$RUN/demo.on"
  local pid; pid=$(ours demo) && kill -TERM -- "-$pid" 2>/dev/null
  rm -f "$RUN/demo.pid"; sleep 0.5
  (cd "$HERE/backend" && "$PY" -m app.demo remove)
}

page() { # the friends' page: made when there is none; when the app is newer, only after a yes, for friends see it at once
  local built made answer=; built=$(stat -c %Y "$HERE/frontend/dist-friends/index.html" 2>/dev/null || echo 0)
  made=$(git -C "$HERE" log -1 --format=%ct -- frontend 2>/dev/null || echo 0)
  [ "$built" -gt "$made" ] && return 0
  if [ "$built" != 0 ]; then
    if [ -t 0 ]; then
      printf "  ?       The app is newer than the friends' page. Update what your friends see? [y/N] "
      read -r -t "${ASK_SECONDS:-60}" answer || echo
    fi
    case "$answer" in
      [yY] | [yY][eE][sS]) ;;
      *) echo "  -       the friends' page stays as it was. To update it, run ./start.sh in a terminal and answer y"; return 0 ;;
    esac
  fi
  if (cd "$HERE/frontend" && npm run build:friends) >"$RUN/page.log" 2>&1; then echo "  ok      the friends' page was built again"; else echo "  FAILED  building the friends' page. What it said: $RUN/page.log"; return 1; fi
}
address() { grep -oE 'url=https://[^ ]+' "$RUN/link.log" 2>/dev/null | tail -n1 | cut -d= -f2-; }
link() { # only ever the friends' port: any other would open the whole app
  if [ -n "$(ours link)" ] && [ -n "$(address)" ]; then echo "  ok      public link $(address) (was running already)"; return 0; fi
  if pgrep -f "ngrok http $FRIENDS( |\$)" >/dev/null; then echo "  ok      public link (was running already, started elsewhere)"; return 0; fi
  command -v ngrok >/dev/null || { echo "  FAILED  public link: ngrok is not installed (docs/FRIENDS_ONLINE.md)"; return 1; }
  run link "$HERE" ngrok http "$FRIENDS" --inspect=false --log=stdout --log-level=info
  for _ in $(seq 60); do
    [ -n "$(address)" ] && { echo "  ok      public link $(address)"; return 0; }
    [ -n "$(ours link)" ] || break
    sleep 0.25
  done
  echo "  FAILED  public link. Is there internet? What it said: $RUN/link.log"; return 1
}

start() {
  local bad=0
  [ -x "$PY" ] && [ -d "$HERE/frontend/node_modules" ] || { echo "Not set up yet: see Requirements in README.md"; return 1; }
  mkdir -p "$RUN" && chmod 700 "$RUN"
  up backend "$API" "backend and live rooms" "$HERE/backend" "$PY" -m uvicorn app.main:app --reload --reload-dir app --port "$API" || bad=1
  up app "$APP" "the app: http://localhost:$APP" "$HERE/frontend" npm run dev -- --port "$APP" --strictPort || bad=1
  if command -v ollama >/dev/null; then up chat "$CHAT" "the AI chat's model program" "$HERE" env OLLAMA_HOST="127.0.0.1:$CHAT" ollama serve || bad=1; fi
  if [ "$1" = all ]; then
    if page && up friends "$FRIENDS" "the friends' entrance" "$HERE/backend" "$PY" -m app.friends; then link || bad=1; else bad=1; fi
  else echo "  -       friends' page and public link: not started"; fi
  if [ -f "$RUN/demo.on" ]; then demo || bad=1; fi
  [ $bad = 0 ] && echo "Ready." || echo "Something did not start: see FAILED above."
  return $bad
}
stop() {
  local name pid any=0
  for name in demo link friends chat app backend; do
    pid=$(ours "$name") || pid=
    if [ -n "$pid" ]; then
      kill -TERM -- "-$pid" 2>/dev/null; any=1
      for _ in $(seq 40); do kill -0 -- "-$pid" 2>/dev/null || break; sleep 0.1; done
      if kill -0 -- "-$pid" 2>/dev/null; then echo "  still stopping: $name"; else echo "  stopped $name"; fi
    fi
    rm -f "$RUN/$name.pid"
  done
  [ $any = 1 ] || echo "Nothing that this command started is running."
}
status() {
  say() { if open "$1"; then echo "  on      $2"; else echo "  off     $2"; fi; }
  say "$API" "backend"; say "$ROOMS" "live rooms"; say "$APP" "the app: http://localhost:$APP"; say "$CHAT" "the AI chat's model program"; say "$FRIENDS" "the friends' entrance"
  if [ -n "$(ours link)" ]; then echo "  on      public link $(address)"; elif pgrep -f "ngrok http $FRIENDS( |\$)" >/dev/null; then echo "  on      public link (started elsewhere)"; else echo "  off     public link"; fi
}

case "${1:-all}" in
  all | local) start "${1:-all}" ;;
  stop) stop ;;
  demo) if [ "${2:-}" = off ]; then demo_off; else mkdir -p "$RUN" && chmod 700 "$RUN" && touch "$RUN/demo.on" && demo; fi ;;
  status) status ;;
  *) sed -n '2,8p' "${BASH_SOURCE[0]}" | cut -c3-; exit 2 ;;
esac
