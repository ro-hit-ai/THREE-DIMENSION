"""The two people for the friends test (scripts/dating_pair.py): they can be opened, suit each other, and go without a trace."""

from app.config import Settings
from scripts.dating_pair import add, remove
from test_dating_matches import Who, count


def test_the_pair_can_like_each_other_and_goes_again(client, storage):
    me, s = Who(client, display_name="Real"), Settings(storage_dir=storage)
    asha, ravi = add(s)

    def do(who, method, path, **kw):
        return client.request(method, f"/api/dating/profiles/{who['id']}/{path}", headers={"X-Profile-Key": who["key"]}, **kw)

    [card] = [p for p in do(asha, "GET", "people").json()["suggestions"] if p["id"] == ravi["id"]]
    assert card["display_name"] == "Ravi (test)" and card["fit"] >= 80 and card["avatar_look"]["kind"] == "male" and card["intro"]
    assert do(asha, "PUT", f"choices/{ravi['id']}", json={"choice": "like"}).json()["matched"] is False
    assert do(ravi, "PUT", f"choices/{asha['id']}", json={"choice": "like"}).json()["matched"] is True
    assert {p["id"] for p in add(s)}.isdisjoint({asha["id"], ravi["id"]}) and count(storage, "users") == 3, "a new pair in place of the old one"
    assert remove(s) == 2 and remove(s) == 0
    assert count(storage, "users") == 1 and count(storage, "dating_choices") == 0 and me.people()["suggestions"] == []
