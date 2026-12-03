import json

import floor


def page(i, layout, cols=2, forms=("pairs",), geos=4, kind="columns", **k):
    return {"id": f"p{i}", "layout": layout, "composition": {"kind": kind, "params": {"columns": [{"span": 12 // cols}] * cols} if kind == "columns" else {}},
            "objects": [{"kind": "viz", "draw": {"form": f}, "request": {"datasets": [f"ds.c{g}.x" for g in range(geos)]}} for f in forms], **k}


LEFT = [page(1, "pairs"), page(2, "part-columns", forms=("",)), page(3, "line-phases", forms=("line",)), page(4, "figure-list", forms=())]
RIGHT = [page(1, "delta", 3, ("delta", "delta")), page(2, "bar-table", 3, ("opened", "barTable", "barTable")), page(3, "map-opener", kind="mapcover", forms=()), page(4, "figures", kind="figures", forms=(), tone="dark")]


def test_the_habit_report_is_stopped_and_the_designed_one_passes():
    out = " ".join(floor.check(LEFT))
    assert "side column" in out and "plain columns" in out
    assert floor.check(RIGHT) == []


def test_rows_or_a_dense_drawing_make_a_split_page_fine():
    assert floor.plain_split(page(1, "x")) and not floor.plain_split(page(1, "x", geos=9)) and not floor.plain_split(page(1, "x", forms=("panels",)))


def test_repeats_are_named():
    out = " ".join(floor.check([page(1, "delta", 3, ("delta", "delta")), page(2, "delta", 3, ("delta", "delta"))]))
    assert "used 2 times" in out and "same build" in out


def test_three_layouts_must_be_drawn_and_one_of_them_chosen(tmp_path):
    p = RIGHT[0]
    assert "0 layouts drawn" in floor.tried(p, tmp_path)[0]
    (tmp_path / "variants.json").write_text(json.dumps({"p1": [{"layout": x} for x in ("delta", "slope")] + [{"layout": "other: built for this page"}]}))
    assert floor.tried({**p, "layout": "other: built for this page"}, tmp_path) == []
    assert floor.tried(p, tmp_path) == [] and "not one of" in floor.tried({**p, "layout": "pairs"}, tmp_path)[0]


def test_catalogue_layouts_alone_are_not_enough(tmp_path):
    (tmp_path / "variants.json").write_text(json.dumps({"p1": [{"layout": x} for x in ("delta", "slope", "nested")]}))
    assert "made for this page" in floor.tried(RIGHT[0], tmp_path)[0]


def test_pages_with_one_outline_are_named_even_when_the_charts_differ():
    c = lambda i, f: {"id": f"p{i}", "layout": f, "composition": {"kind": "columns", "params": {"columns": [{"span": 8}, {"span": 4}]}}, "objects": [{"kind": "viz", "draw": {"form": f}, "request": {"datasets": [f"ds.c{g}.x" for g in range(9)]}}]}  # noqa: E731
    assert any("same outline" in x for x in floor.check([c(1, "arrows"), c(2, "pairs"), c(3, "barTable")]))
