"""start.sh (docs/START.md) with stand-ins for the programs it starts: nothing real is started and no real port is used."""

import os
import shutil
import socket
import subprocess
import sys
import time
from pathlib import Path

import pytest

SCRIPT = Path(__file__).resolve().parents[2] / "start.sh"
pytestmark = pytest.mark.skipif(not sys.platform.startswith("linux") or not shutil.which("setsid"), reason="start.sh is for Linux")

LISTEN = f"""#!{sys.executable}
import os, socket, sys, time
name, words = os.path.basename(sys.argv[0]), " ".join(sys.argv[1:])
port = {{"npm": "APP_PORT", "ollama": "CHAT_PORT"}}.get(name) or ("FRIENDS_PORT" if "app.friends" in words else "API_PORT")
if "build:friends" in words:
    os.makedirs("dist-friends", exist_ok=True); open("dist-friends/index.html", "w").write("new"); sys.exit()
if name in os.environ.get("BROKEN", ""):
    sys.exit("it broke")
if name == "ngrok":
    print("args", words, "\\nlvl=info url=https://some-name.example", flush=True); time.sleep(60)
s = socket.create_server(("127.0.0.1", int(os.environ[port]))); time.sleep(60)
"""


def free() -> str:
    with socket.create_server(("127.0.0.1", 0)) as s:
        return str(s.getsockname()[1])


def listens(port: str) -> bool:
    with socket.socket() as s:
        return s.connect_ex(("127.0.0.1", int(port))) == 0


@pytest.fixture
def place(tmp_path):
    shutil.copy(SCRIPT, tmp_path / "start.sh")
    (tmp_path / "backend/.venv/bin").mkdir(parents=True)
    (tmp_path / "frontend/node_modules").mkdir(parents=True)
    (tmp_path / "tools").mkdir()
    for f in ("backend/.venv/bin/python", "tools/npm", "tools/ollama", "tools/ngrok"):
        (tmp_path / f).write_text(LISTEN)
        (tmp_path / f).chmod(0o755)
    env = {**os.environ, "PATH": f"{tmp_path}/tools:{os.environ['PATH']}", **{k: free() for k in ("APP_PORT", "API_PORT", "ROOMS_PORT", "FRIENDS_PORT", "CHAT_PORT")}}
    env.pop("START_RUN", None)

    def call(*words, stdin=subprocess.DEVNULL, **more):
        return subprocess.run(["bash", str(tmp_path / "start.sh"), *words], stdin=stdin, env={**env, **more}, capture_output=True, text=True, timeout=60)

    call.env, call.path = env, tmp_path
    yield call
    call("stop")


PORTS = ("APP_PORT", "API_PORT", "FRIENDS_PORT", "CHAT_PORT")


def test_starts_everything_once_and_stops_it(place):
    r = place()
    assert r.returncode == 0 and "Ready." in r.stdout, r.stdout + r.stderr
    assert "https://some-name.example" in r.stdout and all(listens(place.env[p]) for p in PORTS)
    assert f"http {place.env['FRIENDS_PORT']} --inspect=false" in (place.path / "storage/run/link.log").read_text()  # never the port of the whole app
    before = {f.name: f.read_text() for f in (place.path / "storage/run").glob("*.pid")}
    assert len(before) == 5
    again = place()
    assert again.returncode == 0 and again.stdout.count("was running already") == 5, again.stdout
    assert before == {f.name: f.read_text() for f in (place.path / "storage/run").glob("*.pid")}
    stopped = place("stop")
    assert stopped.stdout.count("stopped") == 5, stopped.stdout
    assert not any(listens(place.env[p]) for p in PORTS)
    assert "Nothing" in place("stop").stdout


def test_local_opens_nothing_to_the_internet(place):
    r = place("local")
    assert r.returncode == 0 and "not started" in r.stdout, r.stdout + r.stderr
    assert not listens(place.env["FRIENDS_PORT"]) and not (place.path / "storage/run/link.log").exists()
    assert "off     public link" in place("status").stdout


def test_what_breaks_is_said_and_no_link_without_the_entrance(place):
    r = place(BROKEN="python")
    assert r.returncode == 1 and "FAILED  backend" in r.stdout and "FAILED  the friends' entrance" in r.stdout and "Ready." not in r.stdout
    assert not (place.path / "storage/run/link.log").exists() and "it broke" in (place.path / "storage/run/backend.log").read_text()


def test_stops_only_what_it_started(place):
    other = subprocess.Popen(["sleep", "60"], start_new_session=True)
    try:
        run = place.path / "storage/run"
        run.mkdir(parents=True)
        (run / "backend.pid").write_text(f"{other.pid}\nMon Jan 1 00:00:00 2024\n")  # the number of a program from before a restart, now somebody else's
        assert "Nothing" in place("stop").stdout
        time.sleep(0.2)
        assert other.poll() is None
    finally:
        other.kill()


def test_unknown_word_explains(place):
    r = place("everything")
    assert r.returncode == 2 and "./start.sh stop" in r.stdout


@pytest.mark.parametrize("answer, page", [("y\n", "new"), ("yes\n", "new"), ("n\n", "old"), ("\n", "old"), ("", "old"), (None, "old")])
def test_a_newer_app_reaches_the_friends_only_after_a_yes(place, answer, page):
    import pty  # not on Windows, where this file is skipped

    html = place.path / "frontend/dist-friends/index.html"
    html.parent.mkdir()
    html.write_text("old")
    os.utime(html, (1000, 1000))
    git = place.path / "tools/git"
    git.write_text("#!/bin/sh\necho 2000\n")  # the app's last change is newer than the page
    git.chmod(0o755)
    mine, its = pty.openpty()  # its: a terminal. None: started without one
    try:
        if answer:
            os.write(mine, answer.encode())
        r = place(stdin=subprocess.DEVNULL if answer is None else its, ASK_SECONDS="1")
    finally:
        os.close(mine)
        os.close(its)
    assert r.returncode == 0 and "Ready." in r.stdout, r.stdout + r.stderr
    assert html.read_text() == page and ("stays as it was" in r.stdout) == (page == "old") and ("Update what your friends see?" in r.stdout) == (answer is not None)
    assert listens(place.env["FRIENDS_PORT"])  # the entrance opens either way
