"""The reports from Friends (called Dating in the code), for whoever runs the friends test (docs/DATING_SAFETY.md).

    cd backend
    .venv/bin/python -m scripts.dating_reports              the open ones (Windows: .venv\\Scripts\\python -m scripts.dating_reports)
    .venv/bin/python -m scripts.dating_reports all          also those looked at
    .venv/bin/python -m scripts.dating_reports done 3       number 3 has been looked at
    .venv/bin/python -m scripts.dating_reports delete 3     deletes number 3 for good
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import dating_options as opt  # noqa: E402
from app import db  # noqa: E402
from app.config import get_settings  # noqa: E402


def text_of(r) -> str:
    who = lambda x: r["from_name"] if x["mine"] else r["to_name"]  # noqa: E731
    out = [f"No. {r['id']}  {r['at']}  {'looked at' if r['done'] else 'OPEN'}", f"  {r['from_name']} reports {r['to_name']} ({r['to_id']})",
           f"  Reason: {opt.REPORT_REASONS.get(r['reason'], r['reason'])}"]
    if r["note"]:
        out.append(f"  Note: {r['note']}")
    for title, lines in (("Last messages", json.loads(r["chat"])), ("On the hangout, as the reporter's page has it", json.loads(r["said"]))):
        if lines:
            out += [f"  {title}:"] + [f"    {who(x)}: {x['text']}" for x in lines]
    return "\n".join(out)


def main(args: list[str], storage: Path) -> str:
    what = args[0] if args else "open"
    with db.connect(storage) as con:
        if what in ("open", "all") and len(args) < 2:
            rows = con.execute("SELECT * FROM dating_reports" + ("" if what == "all" else " WHERE done = 0") + " ORDER BY id").fetchall()
            return "\n\n".join(map(text_of, rows)) or "No reports."
        if what in ("done", "delete") and len(args) == 2 and args[1].isdigit():
            sql = "UPDATE dating_reports SET done = 1 WHERE id = ?" if what == "done" else "DELETE FROM dating_reports WHERE id = ?"
            n = con.execute(sql, (int(args[1]),)).rowcount
            return f"No. {args[1]}: {'looked at' if what == 'done' else 'deleted'}." if n else f"There is no report {args[1]}."
    return __doc__


if __name__ == "__main__":
    print(main(sys.argv[1:], get_settings().storage_dir))
