import json

import pytest

import pick


def plan(i, form="arrows"):
    return {"id": i, "layout": form, "composition": {"kind": "columns", "params": {"columns": [{"span": 8}, {"span": 4}]}}, "objects": [{"kind": "viz", "draw": {"form": form}}]}


def test_the_chosen_version_becomes_the_page_and_small_fixes_are_allowed(tmp_path):
    (tmp_path / "plans").mkdir()
    for x, f in (("a", "arrows"), ("b", "rings")):
        (tmp_path / f"plans/p1.{x}.json").write_text(json.dumps(plan(f"p1.{x}", f)))
    assert "has not chosen" in pick.missing(tmp_path, [plan("p1")])[0]
    pick.pick(tmp_path, ["p1=B"], "the user")
    p = json.loads((tmp_path / "plans/p1.json").read_text())
    assert p["id"] == "p1" and p["layout"] == "rings" and pick.missing(tmp_path, [p]) == []
    assert pick.missing(tmp_path, [{**p, "claim": "a corrected title"}]) == []
    assert "form changed" in pick.missing(tmp_path, [plan("p1", "pairs")])[0]


def test_a_wrong_choice_changes_nothing(tmp_path):
    (tmp_path / "plans").mkdir()
    (tmp_path / "plans/p1.a.json").write_text(json.dumps(plan("p1.a")))
    for c in (["p1=a", "p2=c"], ["p1"], ["../x=a"]):
        with pytest.raises(ValueError):
            pick.pick(tmp_path, c, "the user")
    with pytest.raises(ValueError):
        pick.pick(tmp_path, ["p1=a"], " ")
    assert not (tmp_path / "plans/p1.json").exists()


def test_the_website_shows_versions_and_saves_only_what_was_shown(tmp_path):
    from starlette.testclient import TestClient

    import service

    c = TestClient(service.create_app(projects_root=tmp_path))
    pid = c.post("/api/projects", json={"title": "t"}).json()["project"]["id"]
    d, u = tmp_path / pid, f"/api/projects/{pid}/choices"
    assert c.get(u).json() == []
    (d / "plans").mkdir(); (d / "variants").mkdir()
    for x in "abc":
        (d / f"plans/p1.{x}.json").write_text(json.dumps({**plan(f"p1.{x}"), "claim": "Title"}))
        (d / f"variants/p1.{x}.png").write_bytes(b"png")
    (d / "variants.json").write_text(json.dumps({"p1": [{"plan": f"p1.{x}", "layout": "l", "error": "bad" if x == "c" else None, "qa_errors": []} for x in "abc"]}))
    o = c.get(u).json()
    assert [v["letter"] for v in o[0]["versions"]] == ["a", "b"] and o[0]["picked"] is None and o[0]["claim"] == "Title"
    assert c.get(f"{u}/p1.a.png").status_code == 200 and c.get(f"{u}/p9.a.png").status_code == 404
    assert c.put(u, json={"choices": {"p1": "c"}, "by": "me"}).status_code == 400
    assert c.put(u, json={"choices": {"p1": "b"}, "by": ""}).status_code == 400 and not (d / "plans/p1.json").exists()
    assert c.put(u, json={"choices": {"p1": "b"}, "by": "me"}).json()[0]["picked"] == "b" and (d / "plans/p1.json").exists()
