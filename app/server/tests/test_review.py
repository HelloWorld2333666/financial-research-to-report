import pytest

import floor
import review


def test_a_page_needs_a_fresh_look_at_this_version(tmp_path):
    assert "fresh eyes" in review.missing(tmp_path, "p1", "v1")[0]
    review.add(tmp_path, "p1", "v1", "blind", 8, "the French arrow", True, ["small note"])
    assert review.missing(tmp_path, "p1", "v1") == []
    assert "fresh eyes" in review.missing(tmp_path, "p1", "v2")[0]


def test_a_weak_or_unproved_page_is_redesigned(tmp_path):
    review.add(tmp_path, "p1", "v1", "blind", 4, "grey side panel", True, ["empty middle"])
    assert "empty middle" in review.missing(tmp_path, "p1", "v1")[0]
    review.add(tmp_path, "p1", "v1", "blind", 8, "the wrong bars", False, ["wrong measure"])
    assert "does not prove" in review.missing(tmp_path, "p1", "v1")[0]


def test_an_empty_review_is_refused(tmp_path):
    for kw in (dict(by="", score=8, first="a b c", faults=["x"]), dict(by="b", score=8, first="bars", faults=["x"]), dict(by="b", score=8, first="a b c", faults=[])):
        with pytest.raises(ValueError):
            review.add(tmp_path, "p", "v", kw["by"], kw["score"], kw["first"], True, kw["faults"])


def test_icons_alone_on_concept_pages_are_stopped():
    c = lambda i, k, **s: {"id": f"p{i}", "layout": k, "composition": {"kind": k}, "objects": [{"kind": "text", "step": {"k": 1, **s}}]}  # noqa: E731
    assert any("look empty" in x for x in floor.check([c(1, "questions", icon="x"), c(2, "hexes", icon="x")]))
    assert not any("look empty" in x for x in floor.check([c(1, "questions", art="art:a"), c(2, "hexes", art="art:b")]))
