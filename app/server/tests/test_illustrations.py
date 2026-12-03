import hashlib
import json

import pytest

import assets
import deck
import illustrations as il

SVG = b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0H9" style="fill:#407BFF"/></svg>'


@pytest.fixture
def lib(tmp_path, monkeypatch):
    (tmp_path / "svg").mkdir()
    rows = []
    for slug, tags, use in (("coins", ["money", "savings"], "core"), ("house", ["mortgage", "housing"], "core"), ("cat", ["money"], "reserve")):
        (tmp_path / f"svg/{slug}.svg").write_bytes(SVG)
        rows.append({"key": f"art:{slug}", "name": slug.title(), "category": "Finance", "tags": tags, "use": use, "reason": None if use == "core" else "off topic", "baked": None,
                     "file": f"svg/{slug}.svg", "sha256": hashlib.sha256(SVG).hexdigest(), "license": "x", "source_url": "https://storyset.com"})
    (tmp_path / "index.json").write_text(json.dumps(rows))
    monkeypatch.setenv("FRR_STORYSET", str(tmp_path))
    return tmp_path


def test_search_finds_core_pictures_and_says_none(lib):
    assert [r["key"] for r in il.search("money")] == ["art:coins"]
    assert {r["key"] for r in il.search("money", everything=True)} == {"art:coins", "art:cat"}
    assert il.search("home loan mortgage")[0]["key"] == "art:house" and il.search("unicorn") == []


def test_loading_is_local_checked_and_credited(lib, tmp_path):
    def no_network(*a, **k):
        raise AssertionError("network")
    e = assets.fetch("art:coins", tmp_path / "cache", no_network)
    assert e["kind"] == "art" and e["attribution"] == "Storyset"
    with pytest.raises(ValueError):
        assets.fetch("art:../x", tmp_path / "cache", no_network)
    (lib / "svg/house.svg").write_bytes(b"changed")
    with pytest.raises(ValueError):
        il.load("house")


def test_deck_checks_flag_misuse(lib):
    pages = [{"id": f"p{i}", "tone": "dark", "composition": {"kind": "cover"}, "objects": [{"kind": "image", "asset": "art:cat"}]} for i in range(3)]
    out = " ".join(deck.deck_checks(pages, {"datasets": {}}))
    assert "not a core picture" in out and "dark page" in out and "used twice" in out and "3 of 3" in out


def test_no_illustration_is_in_the_repository():
    repo = deck.HERE.parents[1]
    skip = {"node_modules", ".venv", "dist", "projects", "assets_cache", ".git"}
    import os
    for d, ds, fs in os.walk(repo):
        ds[:] = [x for x in ds if x not in skip]
        assert not [f for f in fs if f.endswith(("-rafiki.svg", "-amico.svg", "-pana.svg", "-cuate.svg", "-bro.svg"))], d


def test_without_a_library_no_illustrated_layout_is_offered(tmp_path, monkeypatch):
    import layouts

    monkeypatch.setenv("FRR_STORYSET", str(tmp_path))
    assert il.search("money") == []
    assert not [r for r in layouts.suggest("explain an idea with an illustration picture", 3, k=60) if r["id"].startswith("illustrated-")]


def test_with_a_library_it_is_offered(lib):
    import layouts

    assert [r for r in layouts.suggest("explain an idea with an illustration picture", 3, k=60) if r["id"] == "illustrated-points"]
