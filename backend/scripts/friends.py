"""Invites for friends on other computers (docs/FRIENDS_ONLINE.md).

    cd backend
    .venv/bin/python -m scripts.friends add "Meera" https://your-name.ngrok-free.app     a link for one friend
    .venv/bin/python -m scripts.friends                                                       everyone invited
    .venv/bin/python -m scripts.friends remove 3                                              takes back number 3; with a profile, it says what goes
    .venv/bin/python -m scripts.friends remove 3 yes                                          ... and deletes that profile, its matches and messages

A link is shown once. It opens in up to three browsers within a week, makes one profile, and nothing shows without one: send it to that friend only. (Windows: .venv\\Scripts\\python -m scripts.friends)
"""

from __future__ import annotations

import sys
from pathlib import Path
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import db  # noqa: E402
from app.config import get_settings  # noqa: E402
from app.dating import erase  # noqa: E402
from app.friends import make_invite  # noqa: E402

ROWS = "SELECT i.id, i.name, i.used_at, i.user_id, u.display_name FROM dating_invites i LEFT JOIN users u ON u.id = i.user_id"


def state(r) -> str:
    return f"joined as {r['display_name']}" if r["display_name"] else "used, the profile is deleted" if r["used_at"] else "not used yet"


def main(args: list[str], storage: Path) -> str:
    with db.connect(storage) as con:
        if not args:
            return "\n".join(f"No. {r['id']}  {r['name']}: {state(r)}" for r in con.execute(ROWS + " ORDER BY i.id")) or "Nobody is invited yet."
        if args[0] == "add" and len(args) == 3 and args[1].strip():
            at = urlsplit(args[2])
            if at.scheme != "https" or not at.netloc:
                return "The address starts with https:// (docs/FRIENDS_ONLINE.md says where to find it)."
            return f"For {args[1].strip()} only:\nhttps://{at.netloc}/#invite={make_invite(con, args[1].strip()[:60])}"
        if args[0] == "remove" and args[1:2] and args[1].isdigit() and args[2:] in ([], ["yes"]):
            r = con.execute(ROWS + " WHERE i.id = ?", (int(args[1]),)).fetchone()
            if r is None:
                return f"There is no invite {args[1]}."
            if r["display_name"] and args[2:] != ["yes"]:
                return f"{r['name']} joined as {r['display_name']}. Removing deletes that profile with its connections and messages, for good. If you are sure, add: yes"
            if r["display_name"]:
                erase(con, r["user_id"])
            con.execute("DELETE FROM dating_visits WHERE invite_id = ?", (r["id"],))
            con.execute("DELETE FROM dating_invites WHERE id = ?", (r["id"],))
            return f"{r['name']} is removed. The link no longer works, and their browser is shut out within half a minute."
    return __doc__


if __name__ == "__main__":
    print(main(sys.argv[1:], get_settings().storage_dir))
