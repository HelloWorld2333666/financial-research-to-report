"""Nothing in the Skill may be out of reach: every card, example and layout is delivered by a command, and delivery is checked."""
import json
import re

import deck
import reading
from reading import SKILL


def test_every_example_is_reachable_and_draws_its_layout():
    rows = reading.catalogue()
    reached = {x for r in rows for x in [r["example"], *r.get("also", [])]}
    assert {f.stem for f in (SKILL / "examples").glob("*.json")} == reached
    for r in rows:
        assert f'"{r["key"]}"' in (SKILL / f"examples/{r['example']}.json").read_text(), r["id"]


def test_every_card_is_in_the_router_and_every_recipe_has_a_layout():
    router = (SKILL / "cards/ROUTER.md").read_text()
    for f in (SKILL / "cards").glob("*.md"):
        cid = f.stem.split("-")[0]
        assert cid == "ROUTER" or re.search(rf"(?m)^\| {cid} \|", router), cid
    used = {r["recipe"] for r in reading.catalogue()}
    pg = (SKILL / "cards/PG-pages.md").read_text()
    for pgid in re.findall(r"(?m)^\*\*(PG\d+)\b", pg):
        block = reading.recipe(pgid)
        named = set(re.findall(r"`([a-z]\d+-[a-z-]+)\.json`", block))
        reach = {x for r in reading.catalogue() for x in [r["example"], *r.get("also", [])]}
        assert pgid in used or (named and named <= reach), pgid


def test_file_links_exist():
    for f in [SKILL / "SKILL.md", SKILL / "PLANS.md", *(SKILL / "cards").glob("*.md")]:
        for m in re.findall(r"`((?:cards|examples|modules|references|knowledge)/[\w.-]+\.(?:md|json))`", f.read_text()):
            assert (SKILL / m).exists(), (f.name, m)
        for m in re.findall(r"`([A-Z][A-Z0-9]*-[a-z-]+\.md)`", f.read_text()):
            assert (SKILL / "cards" / m).exists() or m.startswith("DESIGN-DEVICES"), (f.name, m)


def test_texts_are_short_enough_to_be_shown_whole():
    for n in reading.PARTS:
        assert len(reading.part(n)) < reading.SHOWN_WHOLE, n
    for r in reading.catalogue():
        t = reading.guide(r["id"])
        assert len(t) < reading.SHOWN_WHOLE, (r["id"], len(t))
        assert not r["recipe"] or reading.recipe(r["recipe"]), r["id"]


def plan(**k):
    return {"id": "a", "layout": "pairs", "composition": {"kind": "columns"}, "objects": [{"kind": "viz", "draw": {"form": "pairs"}}], **k}


def read_all(folder):
    for n in reading.PARTS:
        reading.record(folder, f"start-{n}", reading.part(n))
    reading.record(folder, "pairs", reading.guide("pairs"))


def test_unread_missing_wrong_and_changed_are_reported(tmp_path):
    assert len(reading.unread(tmp_path, [plan()])) == 4
    read_all(tmp_path)
    assert reading.unread(tmp_path, [plan()]) == []
    assert "no `layout`" in reading.unread(tmp_path, [plan(layout=None)])[0]
    assert "does not draw" in reading.unread(tmp_path, [plan(objects=[])])[0]
    reading.record(tmp_path, "pairs", "an older guide")
    assert "guide not read" in reading.unread(tmp_path, [plan()])[0]


def test_apply_refuses_until_clear_or_accepted(tmp_path, monkeypatch):
    class S:
        root = tmp_path
        load = staticmethod(lambda pid: {"project": {"datasets": {}, "evidence": {}}})
    monkeypatch.setattr(deck, "STORE", S)
    monkeypatch.setattr(deck.pick, "missing", lambda *a: [])
    monkeypatch.setattr(deck.review, "missing", lambda *a: [])
    monkeypatch.setattr(deck.floor, "check", lambda *a: [])  # has its own tests
    monkeypatch.setattr(deck, "blockers", deck.page_blockers)  # the steps before the pages have their own tests
    folder, p = tmp_path / "x", plan()
    (folder / "plans").mkdir(parents=True)
    (folder / "plans/deck.json").write_text(json.dumps({"slides": ["a"]}))
    (folder / "plans/a.json").write_text(json.dumps(p))
    called = []
    monkeypatch.setattr(deck.render_slides, "chrome", lambda *a: called.append(1) or "")
    assert deck.apply("x", "b")["error"] == "not applied" and not called
    read_all(folder)
    assert any("not rendered" in x for x in deck.apply("x", "b")["fix_first"])
    ok = {"plan": deck.plan_digest(p, {}), "error": None, "qa_errors": [], "not_finished": ["thin"], "assets_missing": []}
    (folder / "built.json").write_text(json.dumps({"a": ok}))
    assert "NOT FINISHED" in deck.apply("x", "b")["fix_first"][0] and not called
    (folder / "built.json").write_text(json.dumps({"a": {**ok, "not_finished": []}}))
    deck.apply("x", "b")
    assert called
    (folder / "plans/a.json").write_text(json.dumps({**p, "claim": "new"}))
    assert deck.apply("x", "b")["error"] == "not applied"
    deck.apply("x", "b", "the user agreed")
    assert len(called) == 2 and (folder / "accepted.json").exists()
