"""Dating step 2 (app/dating_matches.py, docs/DATING_MATCHES.md): who is suggested to whom, the fit, likes and matches, messages, blocking."""

import sqlite3

import pytest

from app import dating_options as opt
from app.dating_matches import A_DAY, CROWD_FREE, distance_km, fit, in_order, score, suits
from test_dating import answers, body, years_ago


def person(**over):
    p = {"id": "a", "age": 25, "gender": "woman", "wants_genders": ["man"], "age_min": 20, "age_max": 35, "city": "Hyderabad", "lat": 17.39, "lon": 78.49,
         "travel_km": 30, "intent": "serious", "languages": ["te"], "interests": [], "answers": {}}
    return {**p, **over}


def man(**over):
    return person(**{"id": "b", "gender": "man", "wants_genders": ["woman"], **over})


def said(answer, accepted, importance="somewhat"):
    return {"answer": answer, "accepted": accepted, "importance": importance}


ORDINARY = [q for q in opt.QUESTIONS if q["id"] not in opt.PERSONAL]


# ---------- the rules ----------

def test_both_must_be_what_the_other_asked_for():
    assert suits(person(), man())
    assert not suits(person(), man(wants_genders=["man"]))
    assert not suits(person(wants_genders=["woman"]), man())
    assert not suits(person(), man(age=36)) and not suits(person(age=19), man())
    assert suits(person(wants_genders=["nonbinary"]), man(gender="nonbinary"))


def test_distance_counts_for_both_and_only_when_known():
    secunderabad, chennai = {"city": "Secunderabad", "lat": 17.44, "lon": 78.50}, {"city": "Chennai", "lat": 13.08, "lon": 80.27}
    assert 4 < distance_km(person(), man(**secunderabad)) < 8
    assert 480 < distance_km(person(), man(**chennai)) < 540
    assert suits(person(), man(**secunderabad))
    assert not suits(person(travel_km=1000), man(**chennai)), "he would not travel that far"
    assert suits(person(travel_km=1000), man(**chennai, travel_km=1000))
    assert distance_km(person(), man(city="Karimnagar", lat=None, lon=None)) is None
    assert suits(person(), man(city="Karimnagar", lat=None, lon=None)), "an unknown place leaves nobody out"
    assert distance_km(person(city="karimnagar", lat=None), man(city="Karimnagar", lat=None)) == 0


def test_a_dealbreaker_leaves_out_whichever_side_it_is_on():
    never = {"smoking": said("never", ["never"], "dealbreaker")}
    assert not suits(person(answers=never), man(answers={"smoking": said("regularly", ["never", "regularly"])}))
    assert not suits(person(answers={"smoking": said("regularly", ["never", "regularly"])}), man(answers=never))
    assert suits(person(answers=never), man(answers={"smoking": said("never", ["never"])}))
    assert suits(person(answers=never), man()), "not answered: not left out"


def test_the_fit_is_the_same_both_ways_and_weighs_what_matters():
    qs = [q["id"] for q in ORDINARY[:20]]
    all_good = {q: said("x", ["x"]) for q in qs}
    a, b = person(answers=all_good), man(answers=dict(all_good))
    assert score(a, b) == pytest.approx(0.6 * 20 / 25 + 0.1 + 0.1), "20 questions in common, no interests, the same city and wish"
    assert fit(a, b) == fit(b, a) == 70
    little = {**all_good, qs[0]: said("y", ["x"], "a_little")}
    b["answers"] = little
    assert score(a, b) == score(b, a) == pytest.approx(0.48 * (190 / 200) ** 0.5 + 0.2)
    a["answers"] = {**all_good, qs[0]: said("x", ["x"], "very")}  # the same difference, now one that matters a lot to her
    assert score(a, b) == score(b, a) == pytest.approx(0.48 * (190 / 240) ** 0.5 + 0.2) and fit(a, b) == 65
    assert fit(person(), man()) is None
    dont_care = {q: said("x", ["x"], "not_at_all") for q in qs}
    assert fit(person(answers=dont_care), man(answers={q: said("y", ["y"], "not_at_all") for q in qs})) == 70


def test_one_tap_answers_count_too():
    ids = {q["id"]: [x["id"] for x in q["answers"]] for q in ORDINARY[:8]}
    tapped = lambda n: {q: said(a[0] if i < n else a[1], a) for i, (q, a) in enumerate(ids.items())}  # noqa: E731  every answer accepted: nothing was said about it
    me = person(answers=tapped(8))
    fits = [score(me, man(answers=tapped(n))) for n in range(9)]
    assert fits == sorted(fits) and len(set(fits)) == 9, "the more answers are the same, the better"
    assert fits[0] == pytest.approx(0.6 * 0.5 * 8 / 13 + 0.2) and fits[8] == pytest.approx(0.6 * 8 / 13 + 0.2)
    q, a = next(iter(ids.items()))
    narrowed = person(answers={q: said(a[0], [a[0], a[1]])})
    assert score(narrowed, man(answers={q: said(a[1], [a[0], a[1]])})) == pytest.approx(0.6 / 6 + 0.2), "an answer someone said is fine is as good as their own"


def test_leaving_out_a_personal_question_costs_nothing():
    ids = {q["id"]: q["answers"][0]["id"] for q in opt.QUESTIONS}
    ordinary = {q["id"]: said(ids[q["id"]], [ids[q["id"]]]) for q in ORDINARY[:8]}
    full = {**ordinary, **{q: said(ids[q], [ids[q]], "very") for q in opt.PERSONAL}}
    strict = {**ordinary, **{q: said(ids[q], [ids[q]], "dealbreaker") for q in opt.PERSONAL}}
    best = score(person(answers=full), man(answers=full))
    for one, other in ((ordinary, full), (full, ordinary), (ordinary, ordinary)):
        assert score(person(answers=one), man(answers=other)) == pytest.approx(best) and fit(person(answers=one), man(answers=other)) == fit(person(answers=full), man(answers=full))
    assert suits(person(answers=strict), man(answers=ordinary)) and suits(person(answers=ordinary), man(answers=strict)), "not answered: not left out"
    only = {q: said(ids[q], [ids[q]]) for q in opt.PERSONAL}
    assert fit(person(answers=only), man(answers=only)) is None and score(person(answers={}), man(answers=full)) == pytest.approx(0.2)


def test_nothing_is_taken_for_granted_about_private_fields():
    every = [x["id"] for x in opt.SENSITIVE_IDS["religion"]["answers"]]
    same, other = ({"religion": said(r, every)} for r in every[:2])
    assert score(person(answers=same), man(answers=other)) == score(person(answers=same), man(answers=same))


def test_a_shared_language_is_needed():
    assert suits(person(languages=["te", "en"]), man(languages=["hi", "en"]))
    assert not suits(person(languages=["te"]), man(languages=["hi"]))


def test_interests_distance_and_wishes_count_a_little():
    base = score(person(), man())
    assert base == pytest.approx(0.2), "no answers: the same city and wish"
    assert score(person(interests=["chess", "music"]), man(interests=["music", "yoga"])) == pytest.approx(base + 0.2 / 3)
    assert score(person(), man(intent="friends_first")) == pytest.approx(base - 0.05)
    assert score(person(), man(intent="casual")) == pytest.approx(base - 0.1)
    assert score(person(), man(city="Karimnagar", lat=None, lon=None)) == pytest.approx(base - 0.05), "an unknown place is neither near nor far"
    assert score(person(), man(city="Chennai", lat=13.08, lon=80.27)) == pytest.approx(base - 0.1)
    few, more = ({q["id"]: said("x", ["x"]) for q in ORDINARY[:n]} for n in (5, 20))
    assert score(person(answers=few), man(answers=few)) < score(person(answers=more), man(answers=more)), "little is known from a few questions"


def test_five_a_day_the_last_a_wildcard():
    me, crowd = person(interests=["chess", "music", "yoga"]), [man(id=f"m{i:02}", interests=["chess", "music", "yoga", *(f"x{k}" for k in range(i))]) for i in range(12)]
    ids = lambda r: [p["id"] for p in r[0]]  # noqa: E731
    order, n, wild = first = in_order(me, crowd, {}, 0, "2026-12-24")
    assert n == A_DAY and ids(first)[:4] == ["m00", "m01", "m02", "m03"] and order[4]["id"] == wild and int(wild[1:]) >= 4
    assert sorted(ids(first)) == [p["id"] for p in crowd], "the others follow, nobody is lost"
    assert ids(in_order(me, crowd[::-1], {}, 0, "2026-12-24")) == ids(first), "the same all day"
    after = in_order(me, crowd[1:], {}, 1, "2026-12-24")
    assert after[1:] == (4, wild) and ids(after)[:4] == ids(first)[1:5], "one chosen: the other four stay"
    assert len({in_order(me, crowd, {}, 0, f"2026-12-{d:02}")[2] for d in range(1, 29)}) > 3, "another day, another wildcard"
    assert in_order(me, crowd, {}, 7, "2026-12-24")[1:] == (0, None), "enough for today"
    assert in_order(me, crowd[:3], {}, 0, "2026-12-24")[1:] == (3, None), "no wildcard when all fit in" and in_order(me, [], {}, 0, "x") == ([], 0, None)


def test_the_wildcard_is_not_someone_with_the_opposite_wish_while_there_are_others():
    crowd = [man(id=f"m{i}") for i in range(6)] + [man(id=f"c{i}", intent="casual") for i in range(20)]
    for d in range(1, 29):
        order, _, wild = in_order(person(), crowd, {}, 0, f"2026-12-{d:02}")
        assert wild[0] == "m" and all(p["id"][0] == "c" for p in order[6:])


def test_someone_with_many_likes_today_comes_later():
    a, b = man(id="a1", interests=["chess"]), man(id="b1", interests=["chess", "yoga"])
    first = lambda likes: in_order(person(interests=["chess"]), [a, b], likes, 0, "2026-12-24")[0][0]["id"]  # noqa: E731
    assert first({}) == first({"a1": CROWD_FREE}) == "a1" and first({"a1": 30}) == "b1"


# ---------- the calls ----------

class Who:
    def __init__(self, client, **over):
        r = client.post("/api/dating/profiles", json=body(**over))
        assert r.status_code == 201, r.text
        self.c, self.id, self.head = client, r.json()["profile"]["id"], {"X-Profile-Key": r.json()["key"]}

    def do(self, method, path, **kw):
        return self.c.request(method, f"/api/dating/profiles/{self.id}/{path}", headers=self.head, **kw)

    def people(self):
        return self.do("GET", "people").json()

    def like(self, other):
        return self.do("PUT", f"choices/{other.id}", json={"choice": "like"})

    def passes(self, other):
        return self.do("PUT", f"choices/{other.id}", json={"choice": "pass"})

    def say(self, other, text="Hi!"):
        return self.do("POST", f"messages/{other.id}", json={"text": text})

    def suggested(self):
        return [p["id"] for p in self.people()["suggestions"]]

    def matched(self):
        return [p["id"] for p in self.people()["matches"]]


@pytest.fixture
def asha(client):
    return Who(client)


@pytest.fixture
def ravi(client):
    return Who(client, display_name="Ravi", gender="man", wants_genders=["woman"], interests=["trekking", "chess"], languages=["te", "hi"])


def test_people_need_the_key(client, asha, ravi):
    for method, path in (("GET", "people"), ("PUT", f"choices/{ravi.id}"), ("GET", f"messages/{ravi.id}"), ("POST", f"messages/{ravi.id}"),
                         ("PUT", f"blocks/{ravi.id}"), ("DELETE", f"blocks/{ravi.id}"), ("DELETE", "passes"), ("DELETE", f"choices/{ravi.id}")):
        kw = {"json": {"choice": "like", "text": "x"}} if method in ("PUT", "POST") and "blocks" not in path else {}
        assert client.request(method, f"/api/dating/profiles/{asha.id}/{path}", **kw).status_code == 401, path
        assert client.request(method, f"/api/dating/profiles/{asha.id}/{path}", headers=ravi.head, **kw).status_code == 403, path


def test_a_suggestion_shows_the_public_part_and_what_they_share(asha, ravi):
    [card] = asha.people()["suggestions"]
    assert card["id"] == ravi.id and card["fit"] == 55 and card["distance_km"] == 0
    assert card["shared_interests"] == ["trekking"] and card["shared_languages"] == ["te"]
    assert not {"answers", "sensitive", "birth_date", "wants_genders", "age_min", "travel_km"} & card.keys()


def test_best_fit_first_and_opposite_wishes_last(client, asha):
    man_ = {"gender": "man", "wants_genders": ["woman"]}
    other = [{**a, "accepted": [a["answer"]]} for a in answers()]
    other[0] = {**other[0], "answer": "no", "accepted": ["no"]}
    worse = Who(client, display_name="Worse", answers=other, **man_)
    casual = Who(client, display_name="Casual", intent="casual", **man_)
    good = Who(client, display_name="Good", **man_)
    assert asha.suggested() == [good.id, worse.id, casual.id]


def test_todays_people_get_fewer_with_every_choice(client, asha):
    men = [Who(client, display_name=f"Man {i}", gender="man", wants_genders=["woman"]) for i in range(7)]
    r = asha.people()
    assert len(r["suggestions"]) == 7 and r["today"] == 5 and r["wildcard"] == r["suggestions"][4]["id"]
    by_id = {m.id: m for m in men}
    asha.passes(by_id[r["suggestions"][0]["id"]])
    now = asha.people()
    assert now["today"] == 4 and now["wildcard"] == r["wildcard"]
    for c in now["suggestions"][:4]:
        asha.like(by_id[c["id"]])
    r = asha.people()
    assert len(r["suggestions"]) == 2 and r["today"] == 0 and r["wildcard"] is None


def test_a_choice_of_another_day_does_not_count(asha, ravi, storage):
    asha.passes(ravi)
    assert asha.people()["today"] == 0
    with sqlite3.connect(storage / "avatars.db") as con:
        con.execute("UPDATE dating_choices SET at = '2020-01-01T10:00:00+00:00'")
    assert asha.people()["passed"] == 1 and ravi.people()["today"] == 1


def test_a_like_is_quiet_until_it_is_returned(asha, ravi):
    assert asha.like(ravi).json() == {"choice": "like", "matched": False}
    assert asha.people()["liked"] == 1 and asha.suggested() == []
    assert "liked" not in ravi.people()["suggestions"][0] and ravi.people()["matches"] == [], "nobody is told that they were liked"
    assert ravi.like(asha).json()["matched"] is True
    assert asha.matched() == [ravi.id] and ravi.matched() == [asha.id] and asha.people()["liked"] == 0


def test_pass_undo_and_see_again(asha, ravi):
    asha.passes(ravi)
    assert asha.suggested() == [] and asha.people()["passed"] == 1
    assert ravi.suggested() == [asha.id], "he is not told"
    assert asha.do("DELETE", f"choices/{ravi.id}").status_code == 204 and asha.suggested() == [ravi.id]
    asha.passes(ravi)
    assert asha.do("DELETE", "passes").status_code == 204 and asha.suggested() == [ravi.id]


def test_only_people_who_were_suggested_can_be_liked(client, asha):
    far = Who(client, gender="man", wants_genders=["woman"], city="Delhi")
    assert asha.like(far).status_code == 404 and asha.like(asha).status_code == 404
    assert asha.do("PUT", "choices/nobody", json={"choice": "like"}).status_code == 404
    assert asha.do("PUT", f"choices/{far.id}", json={"choice": "love"}).status_code == 422


def test_messages_only_between_matches(asha, ravi):
    asha.like(ravi)
    assert asha.say(ravi).status_code == 403 and ravi.do("GET", f"messages/{asha.id}").status_code == 403
    ravi.like(asha)
    first = asha.say(ravi, "  Hello\n Ravi ").json()
    assert first["text"] == "Hello Ravi" and first["mine"] is True
    assert asha.say(ravi, " ").status_code == 422 and asha.say(ravi, "x" * 1001).status_code == 422
    [m] = ravi.people()["matches"]
    assert m["unread"] == 1 and m["last"]["text"] == "Hello Ravi" and m["last"]["mine"] is False
    assert [x["text"] for x in ravi.do("GET", f"messages/{asha.id}").json()["messages"]] == ["Hello Ravi"]
    assert ravi.people()["matches"][0]["unread"] == 0
    ravi.say(asha, "Hi")
    assert [x["text"] for x in asha.do("GET", f"messages/{ravi.id}?after={first['id']}").json()["messages"]] == ["Hi"]


def test_a_match_stays_when_someone_changes_what_they_look_for_and_ends_with_a_pass(client, asha, ravi, storage):
    asha.like(ravi), ravi.like(asha), asha.say(ravi)
    client.put(f"/api/dating/profiles/{asha.id}", headers=asha.head, json=body(age_min=40, age_max=50))
    assert asha.matched() == [ravi.id]
    ravi.passes(asha)
    assert asha.matched() == [] and ravi.matched() == [] and count(storage, "dating_messages") == 0
    assert asha.say(ravi).status_code == 403


def count(storage, table):
    con = sqlite3.connect(storage / "avatars.db")
    try:
        return con.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
    finally:
        con.close()


def test_a_block_hides_both_from_each_other(asha, ravi, storage):
    asha.like(ravi), ravi.like(asha), asha.say(ravi)
    assert asha.do("PUT", f"blocks/{ravi.id}").status_code == 204
    for w in (asha, ravi):
        assert w.suggested() == [] and w.matched() == []
    assert count(storage, "dating_messages") == 0
    assert ravi.like(asha).status_code == 404 and ravi.people()["blocked"] == [], "he is not told"
    assert asha.people()["blocked"] == [{"id": ravi.id, "display_name": "Ravi"}]
    assert asha.do("DELETE", f"blocks/{ravi.id}").status_code == 204 and asha.suggested() == [ravi.id]


def test_meeting_again_is_told_only_when_both_say_yes(asha, ravi, storage):
    say = lambda a, b, yes: a.do("PUT", f"again/{b.id}", json={"again": yes})  # noqa: E731
    assert say(asha, ravi, True).status_code == 403, "only for a match"
    asha.like(ravi), ravi.like(asha)
    assert say(asha, ravi, True).json() == {"again": True, "both": False}
    [seen] = ravi.people()["matches"]
    assert seen["again"] is False and "True" not in str({k: v for k, v in seen.items() if k != "again"}), "he is not told"
    assert say(ravi, asha, False).json()["both"] is False and asha.people()["matches"][0]["again"] is False
    assert say(ravi, asha, True).json()["both"] is True and asha.people()["matches"][0]["again"] is True
    ravi.passes(asha)
    assert count(storage, "dating_again") == 0


def test_deleting_the_profile_deletes_choices_and_messages(client, asha, ravi, storage):
    asha.like(ravi), ravi.like(asha), asha.say(ravi), ravi.say(asha)
    assert client.delete(f"/api/dating/profiles/{asha.id}", headers=asha.head).status_code == 204
    assert count(storage, "dating_messages") == 0 and count(storage, "dating_choices") == 0
    assert ravi.people()["matches"] == [] and ravi.like(asha).status_code == 404


def test_the_sample_people_can_be_added_and_removed(asha, storage):
    from scripts.dating_samples import add, remove
    assert add(storage) >= 8
    seen = asha.people()["suggestions"]
    assert seen and all(p["display_name"].endswith("(sample)") for p in seen)
    n = add(storage)
    assert len(asha.people()["suggestions"]) == len(seen), "adding twice does not double them"
    got = [asha.do("PUT", f"choices/{p['id']}", json={"choice": "like"}).json()["matched"] for p in asha.people()["suggestions"]]
    assert True in got and False in got, "some like her already"
    assert remove(storage) == n and asha.people()["suggestions"] == [] and asha.people()["matches"] == []
    assert count(storage, "users") == 1, "only the samples go"


def test_invited_friends_are_suggested_from_any_distance_the_nearest_first():
    chennai, delhi = {"city": "Chennai", "lat": 13.08, "lon": 80.27}, {"city": "Delhi", "lat": 28.61, "lon": 77.21}
    assert not suits(person(), man(**delhi))
    assert suits(person(), man(**delhi, invited=True)) and suits(person(invited=True), man(**delhi)), "one of the two is enough, both ways the same"
    assert not suits(person(invited=True), man(**delhi, age=36)), "ages still count"
    never = {"smoking": said("never", ["never"], "dealbreaker")}
    assert not suits(person(invited=True, answers=never), man(**delhi, answers={"smoking": said("regularly", ["regularly"])}))
    here, far, farther = man(id="z"), man(id="y", **chennai, invited=True), man(id="x", **delhi, invited=True, intent="friends_first")
    assert [p["id"] for p in in_order(person(), [farther, far, here], {}, 0, "2026-01-01")[0]] == ["z", "y", "x"]
