"""Reporting someone (app/dating_reports.py, scripts/dating_reports.py, docs/DATING_SAFETY.md)."""

import json

import pytest

from app import dating_reports as dr
from app import db
from scripts import dating_reports as script
from test_dating import body

pytestmark = pytest.mark.usefixtures("client")


@pytest.fixture
def pair(client):
    def make(name, gender, wants):
        r = client.post("/api/dating/profiles", json=body(display_name=name, gender=gender, wants_genders=[wants])).json()
        return r["profile"]["id"], {"X-Profile-Key": r["key"]}
    a, b = make("Asha", "woman", "man"), make("Ravi", "man", "woman")
    for (me, key), (other, _) in ((a, b), (b, a)):
        client.put(f"/api/dating/profiles/{me}/choices/{other}", json={"choice": "like"}, headers=key)
    return a, b


def post(client, me, other, **over):
    return client.post(f"/api/dating/profiles/{me[0]}/reports/{other[0]}", json={"reason": "rude", **over}, headers=me[1])


def stored(storage):
    with db.connect(storage) as con:
        return [dict(r) for r in con.execute("SELECT * FROM dating_reports")]


def test_a_report_keeps_the_last_lines_and_blocks(client, storage, pair):
    a, b = pair
    for i in range(25):
        client.post(f"/api/dating/profiles/{b[0]}/messages/{a[0]}", json={"text": f"line {i}"}, headers=b[1])
    r = post(client, a, b, note="  He\nshouted. ", lines=[{"mine": False, "text": "x" * 900}, {"mine": True, "text": "Stop."}, {"mine": True, "text": " "}])
    assert r.status_code == 201 and r.json() == {"reported": True, "blocked": True}
    (row,) = stored(storage)
    chat, said = json.loads(row["chat"]), json.loads(row["said"])
    assert [m["text"] for m in chat] == [f"line {i}" for i in range(5, 25)] and not chat[0]["mine"]
    assert [len(x["text"]) for x in said] == [dr.LINE_MAX, 5] and row["note"] == "He shouted."
    seen = client.get(f"/api/dating/profiles/{b[0]}/people", headers=b[1]).json()
    assert seen["matches"] == [] and "report" not in json.dumps(seen), "he is not told"
    assert client.get(f"/api/dating/profiles/{a[0]}/people", headers=a[1]).json()["blocked"][0]["display_name"] == "Ravi"


def test_a_report_without_a_block_changes_nothing_else(client, pair):
    a, b = pair
    assert post(client, a, b, block=False).json()["blocked"] is False
    assert len(client.get(f"/api/dating/profiles/{a[0]}/people", headers=a[1]).json()["matches"]) == 1


def test_being_blocked_does_not_stop_a_report(client, storage, pair):
    a, b = pair
    client.put(f"/api/dating/profiles/{b[0]}/blocks/{a[0]}", headers=b[1])
    assert post(client, a, b).status_code == 201 and post(client, a, b).status_code == 201
    client.delete(f"/api/dating/profiles/{b[0]}", headers=b[1])
    assert post(client, a, b).status_code == 404
    assert [r["to_name"] for r in stored(storage)] == ["Ravi", "Ravi"], "it stays when the profile is gone"


def test_what_is_refused(client, storage, pair):
    a, b = pair
    assert post(client, a, b, reason="boring").status_code == 422 and post(client, a, b, note="x" * 501).status_code == 422
    assert post(client, a, a).status_code == 404 and post(client, (a[0], {}), b).status_code == 401 and post(client, (a[0], b[1]), b).status_code == 403
    assert stored(storage) == []
    assert [post(client, a, b).status_code for _ in range(dr.A_DAY + 1)] == [201] * dr.A_DAY + [429]


def test_the_list_for_whoever_runs_the_test(client, storage, pair):
    a, b = pair
    assert script.main([], storage) == "No reports."
    post(client, a, b, reason="threat", note="Scary", lines=[{"mine": False, "text": "Give me your address"}])
    text = script.main([], storage)
    assert "OPEN" in text and "Asha reports Ravi" in text and "Threats" in text and "Ravi: Give me your address" in text
    assert script.main(["done", "1"], storage) == "No. 1: looked at." and script.main([], storage) == "No reports." and "looked at" in script.main(["all"], storage)
    assert script.main(["delete", "1"], storage) == "No. 1: deleted." and script.main(["all"], storage) == "No reports."
    assert script.main(["delete", "9"], storage) == "There is no report 9." and "delete 3" in script.main(["nonsense"], storage)


def test_reports_of_the_first_kind_stay_and_are_listed(client, storage, pair):
    a, b = pair
    with db.connect(storage) as con:
        con.execute("DROP TABLE dating_reports")
        con.execute("CREATE TABLE dating_reports (id INTEGER PRIMARY KEY AUTOINCREMENT, from_id TEXT NOT NULL, to_id TEXT NOT NULL, reason TEXT NOT NULL, at TEXT NOT NULL)")
        con.execute("INSERT INTO dating_reports (from_id, to_id, reason, at) VALUES (?,?,'unsafe','2026-12-24T10:00:00+00:00')", (a[0], b[0]))
    assert "I felt unsafe" in script.main([], storage)
    assert post(client, a, b).status_code == 201 and len(stored(storage)) == 2
