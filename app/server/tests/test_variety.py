import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import deck  # noqa: E402

COLS = {"kind": "columns", "params": {"columns": [{"span": 12, "slots": ["m"]}]}}
MATRIX = {"kind": "columns", "params": {"columns": [{"span": 12, "slots": ["m"]}], "matrix": {"widths": [1, 1]}}}


def viz(family, form=None, **req):
    return {"kind": "viz", "id": "v", "slot": "m", "request": {"family": family, "datasets": ["ds.x"], **req}, **({"draw": {"form": form}} if form else {})}


def slide(sid, comp, *objs):
    return {"id": sid, "composition": comp, "objects": list(objs)}


def test_families_classify_exhibits_not_navigation_or_text_grids():
    assert deck.families(slide("a", COLS, viz("dumbbell", "rankTable"))) == {"V09"}
    assert deck.families(slide("a", COLS, viz("bar"))) == {"V05"}
    assert deck.families(slide("a", COLS, viz("slope"))) == {"V06"}
    assert deck.families(slide("a", COLS, viz("waterfall"))) == {"V14"}
    assert deck.families(slide("a", COLS, viz("column", intent="trend"))) == {"V07"}
    # a cover with a three-lens grid is navigation; a grid of words is not a table; a grid with figures is
    assert deck.families(slide("c", {"kind": "cover", "params": {"matrix": {}}}, {"kind": "text", "cell": {"r": 0, "c": 0, "icon": "x"}, "text": {"text": "Debt"}})) == set()
    assert deck.families(slide("s", MATRIX, {"kind": "text", "cell": {"r": 0, "c": 0, "icon": "x"}, "text": {"text": "Debt is high"}})) == set()
    assert deck.families(slide("s", MATRIX, {"kind": "text", "cell": {"r": 0, "c": 0}, "text": {"text": "{{num ds.x 2026}}"}})) == {"V09"}


def test_variety_flags_missing_ids_unjustified_tables_and_repetition():
    plans = [slide(f"s{i}", COLS, viz("dumbbell", "rankTable")) for i in range(4)]
    out = "\n".join(deck.variety_checks(plans, []))
    assert out.count("no technique ids") == 4
    assert out.count("without a `choice`") == 4
    assert "table / matrix (V09) on 4 slides" in out and "change s2, s3" in out
    assert "only 1 visual families across 4 evidence slides" in out
    assert "families: table / matrix ×4" in out


def test_variety_accepts_ids_reasons_parallel_pages_and_a_varied_deck():
    plans = [slide("a", COLS, viz("waterfall")), slide("b", COLS, viz("slope")), slide("c", COLS, viz("dumbbell", "rankTable")),
             slide("d", COLS, viz("dumbbell", "rankTable")), slide("e", COLS, viz("dumbbell", "rankTable"))]
    board = [{"slide": s["id"], "techniques": ["T27"] if s["id"] == "a" else ["T13"] if s["id"] == "b" else ["T12", "T67"],
              **({"choice": "a look-up across mixed figures"} if s["id"] in "cde" else {}), **({"repeat": "one page per scenario"} if s["id"] == "e" else {})} for s in plans]
    out = deck.variety_checks(plans, board)
    assert [x for x in out if not x.startswith("families:")] == []
    bad = deck.variety_checks([slide("a", COLS, viz("waterfall"))], [{"slide": "a", "techniques": ["V14", "T99"]}])
    assert any("V14, T99 not technique ids" in x for x in bad)
    assert deck.TECH_RE.match("T84a") and deck.TECH_RE.match("T01") and not deck.TECH_RE.match("T85")


def test_references_come_from_the_private_catalogue(tmp_path, monkeypatch):
    lib = tmp_path / "lib"
    (lib / "reports").mkdir(parents=True)
    (lib / "user-refs" / "d").mkdir(parents=True)
    (lib / "renders" / "x").mkdir(parents=True)
    (lib / "user-refs" / "d" / "u01.png").write_bytes(b"png")
    (lib / "renders" / "x" / "abcdef0123-s3.png").write_bytes(b"png")
    (lib / "reports" / "DESIGN-TECHNIQUE-CATALOG-2026-11-12.md").write_text(
        "## 1. Proportion\n\n**T01 · Donut with the central figure**\n- **When:** shares\n- **Reference:** u01 and abcdef0123:3; 9999999999:1.\n\n"
        "**T21 · Timeline of dated events**\n- **Reference:** **No example seen.**\n")
    monkeypatch.setenv("FRR_DESIGN_LIBRARY", str(lib))
    r = deck.references(["T01", "T21", "T99"])
    assert r["T01"]["name"] == "Donut with the central figure"
    assert sorted(Path(x).name for x in r["T01"]["images"]) == ["abcdef0123-s3.png", "u01.png"]
    assert r["T01"]["library_pages_not_rendered"] == ["9999999999:1"]
    assert r["T21"]["no_example"] and r["T21"]["images"] == []
    assert "error" in r["T99"]
