import json

import pytest

import process as pr

PROJECT = {"datasets": {"ds.fr.debt": {}, "ds.de.debt": {}}, "evidence": {"ev.a": {}}}
BRIEF = {"reader": "r", "decision": "d", "scope": "s", "pages": 2, "questions": [{"id": "q1", "question": "a"}, {"id": "q2", "question": "b"}]}
DECK = {"slides": ["c", "p"], "storyboard": [{"slide": "c", "role": "cover", "picture": {"none": "title only"}}, {"slide": "p", "role": "evidence", "message": "Debt rose.", "answers": ["q1"], "evidence": ["ds.*.debt"], "picture": {"none": "the chart fills the page"}, "fit": {"see": "debt rose in both countries", "data": "two countries, two dates, close", "why": "pairs show the rise directly"}}],
        "gaps": [{"question": "q2", "reason": "not_found", "note": "no public figure"}]}
PLAN = {"id": "p", "claim": "Debt rose", "objects": [{"request": {"datasets": ["ds.fr.debt"]}}, {"text": "{{num ds.de.debt 2025}}"}]}


def test_a_complete_report_passes():
    assert pr.check_brief(BRIEF) == [] == pr.check_story(DECK, BRIEF, PROJECT) == pr.check_pages(DECK, [{"id": "c", "objects": []}, PLAN])


def test_every_question_needs_a_page_or_a_gap_and_every_page_its_evidence():
    assert any("q2" in x for x in pr.check_story({**DECK, "gaps": []}, BRIEF, PROJECT))
    bad = json.loads(json.dumps(DECK)); bad["storyboard"][1]["evidence"] = ["ds.xx.debt"]
    assert any("not in the project" in x for x in pr.check_story(bad, BRIEF, PROJECT))
    bad["storyboard"][1].update(evidence=[], answers=["q9"])
    assert len(pr.check_story(bad, BRIEF, PROJECT)) == 3


def test_a_page_says_its_message_and_stays_inside_its_evidence():
    c = {"id": "c", "objects": []}
    assert any("message" in x for x in pr.check_pages(DECK, [c, {**PLAN, "claim": "Other"}]))
    assert any("ev.a" in x for x in pr.check_pages(DECK, [c, {**PLAN, "context": "{{ev ev.a}}"}]))
    assert any("ds.fr.gdp" in x for x in pr.check_pages(DECK, [c, {**PLAN, "claim": "Debt rose", "objects": [{"draw": {"datasets": ["ds.fr.gdp"]}}]}]))
    assert any("opener" in x for x in pr.check_pages(DECK, [{"id": "c", "objects": [{"text": "{{ev ev.a}}"}]}, PLAN]))


def test_families_do_not_reach_too_far():
    assert pr.covered("ds.fr.debt", ["ds.*.debt"]) and pr.covered("ds.fr.mat.Y1", ["ds.fr.*"])
    assert not pr.covered("ds.fr.debt_f2026", ["ds.*.debt"]) and not pr.covered("ev.a", ["ds.*"])


def test_approval_ends_when_the_thing_changes(tmp_path):
    with pytest.raises(ValueError):
        pr.approve(tmp_path, "brief", "x")
    (tmp_path / "brief.json").write_text(json.dumps(BRIEF))
    assert "not approved" in pr.approval(tmp_path, "brief")
    pr.approve(tmp_path, "brief", "reader")
    assert pr.approval(tmp_path, "brief") is None
    (tmp_path / "brief.json").write_text(json.dumps({**BRIEF, "scope": "wider"}))
    assert "changed" in pr.approval(tmp_path, "brief")


def test_impact_names_only_the_pages_touched(tmp_path):
    (tmp_path / "plans").mkdir()
    (tmp_path / "plans/deck.json").write_text(json.dumps(DECK))
    r = pr.impact(tmp_path, [{"id": "c", "objects": []}, PLAN], "ds.de.debt")
    assert list(r["pages"]) == ["p"] and r["untouched"] == ["c"]
    assert list(pr.impact(tmp_path, [PLAN], "q1")["pages"]) == ["p"] and pr.impact(tmp_path, [PLAN], "ev.a")["pages"] == {}


ROWS = [{"key": "art:up", "use": "core", "mood": "positive"}, {"key": "art:calm", "use": "core"}, {"key": "art:cash", "use": "core", "currency": "dollar"}, {"key": "art:cat", "use": "reserve"}]


def pics(monkeypatch, *picture):
    monkeypatch.setattr(pr.illustrations, "index", lambda: ROWS)
    board = [{"slide": f"s{i}", "picture": p} for i, p in enumerate(picture)]
    return pr.check_pictures(board, [b["slide"] for b in board])


def test_every_page_decides_on_a_picture(monkeypatch):
    assert "decide on a picture" in pics(monkeypatch, {})[0]
    assert pics(monkeypatch, {"none": "a chart"}) == [] == pics(monkeypatch, {"use": "art:calm", "shows": "waiting"})
    assert "what the picture shows" in pics(monkeypatch, {"use": "art:calm"})[0]
    assert "core" in pics(monkeypatch, {"use": "art:cat", "shows": "x"})[0]
    assert "mood" in pics(monkeypatch, {"use": "art:up", "shows": "x"})[0]
    assert "looks positive" in pics(monkeypatch, {"use": "art:up", "shows": "x", "mood": "negative"})[0]
    assert "dollars" in pics(monkeypatch, {"use": "art:cash", "shows": "x"})[0]
    a = {"use": "art:calm", "shows": "x"}
    assert any("twice" in x for x in pics(monkeypatch, a, a)) and any("at most 2" in x for x in pics(monkeypatch, a, a, a))


def test_a_picture_never_sits_beside_data_and_matches_the_story():
    d = {"storyboard": [{"slide": "p", "role": "evidence", "message": "m", "evidence": [], "picture": {"use": "art:calm", "shows": "x"}}]}
    art = {"kind": "image", "asset": "art:calm"}
    ok = {"id": "p", "claim": "m", "objects": [art]}
    assert pr.check_pages(d, [ok]) == []
    assert any("takes space" in x for x in pr.check_pages(d, [{**ok, "objects": [art, {"kind": "viz"}]}]))
    assert any("dark" in x for x in pr.check_pages(d, [{**ok, "tone": "dark"}]))
    assert any("the story says" in x for x in pr.check_pages(d, [{**ok, "objects": []}]))


def test_a_changed_number_needs_a_new_drawing():
    import deck

    p = {"id": "p", "objects": [{"text": "{{ev ev.a}} {{num ds.x 2025}}"}]}
    a = {"datasets": {"ds.x": {"observations": [{"date": "2025", "value": 1}], "working": {}}}, "evidence": {"ev.a": {"value": 139}}}
    b, c = json.loads(json.dumps(a)), json.loads(json.dumps(a))
    b["evidence"]["ev.a"]["value"] = 138
    c["datasets"]["ds.x"]["working"] = {"2025": {"value": 2}}
    assert len({deck.plan_digest(p, x) for x in (a, b, c)}) == 3


def test_a_conclusion_names_what_speaks_against_it():
    d = json.loads(json.dumps(DECK))
    d["storyboard"][1]["role"] = "synthesis"
    assert any("against" in x for x in pr.check_story(d, BRIEF, PROJECT))
    d["storyboard"][1]["against"] = "a broker reports a higher figure"
    assert pr.check_story(d, BRIEF, PROJECT) == []


def test_an_excerpt_must_prove_its_value():
    import deck

    assert "too short" in deck.excerpt_problem("63", "63") and "too short" in deck.excerpt_problem("negative", None)
    assert "does not contain" in deck.excerpt_problem("the ratio stood at 12.9% in September", "13.9")
    assert deck.excerpt_problem("the ratio stood at 12.9% in September", "12.9") is None
    assert deck.excerpt_problem("total assets were 3,136,867 million euros", "3136867") is None
    assert deck.excerpt_problem("der Abstand betrug 85,8 Punkte im Mittel", "85.8") is None


def test_a_page_explains_why_its_form_fits_this_message_and_data():
    d = json.loads(json.dumps(DECK))
    d["storyboard"][1]["fit"] = {"see": "debt rose in both countries"}
    assert any("`fit` needs data, why" in x for x in pr.check_story(d, BRIEF, PROJECT))
