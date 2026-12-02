import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import assets  # noqa: E402
import icons  # noqa: E402

PH = '''var e = ((i) => (i.FINANCE = "finances", i.MAP = "maps & travel", i.OBJECTS = "objects", i))(e || {});
const x = [
  { name: "bank", pascal_name: "Bank", categories: [e.FINANCE, e.MAP], figma_category: a.FINANCE, tags: ["banking", "money", "savings"], codepoint: 1 },
  { name: "hourglass", pascal_name: "Hourglass", categories: [e.OBJECTS], figma_category: a.OBJECTS, tags: ["*new*", "time", "timer", "clock"], codepoint: 2 },
  { name: "lamp", pascal_name: "Lamp", categories: [e.OBJECTS], figma_category: a.OBJECTS, tags: ["light", "wall"], codepoint: 3 },
];'''


class R:
    def __init__(self, text): self.text = text
    def json(self): return json.loads(self.text)


def fake_get(url, params=None):
    return R(PH) if url == icons.PH_META else R(json.dumps({"landmark": ["bank", "building", "capitol", "finance"], "anchor": ["ship"]}))


def test_index_and_search_use_tags_concepts_and_phrases(tmp_path, monkeypatch):
    monkeypatch.setattr(icons, "INDEX", tmp_path / "icon-index.json")
    monkeypatch.setattr(assets, "phosphor_dir", lambda: tmp_path / "none")
    icons._CACHE.clear()
    r = icons.build(get=fake_get)
    assert r == {"icons": 5, "phosphor": 3, "lucide": 2, "file": str(tmp_path / "icon-index.json")}
    idx = json.loads((tmp_path / "icon-index.json").read_text())
    assert "*new*" not in next(d for d in idx["docs"] if d["name"] == "hourglass")["tags"]  # publisher markers dropped
    assert icons.search("sovereign debt", 2)[0]["key"] in ("icon:ph-bank", "icon:landmark")  # concept vocabulary
    assert icons.search("maturity wall", 1)[0]["key"] == "icon:ph-hourglass"  # a phrase, not lamps on a wall
    assert icons.search("bank", 1, weight="duotone")[0]["key"] == "icon:ph-bank--duotone"
    assert all(x["key"].startswith("icon:") and not x["key"].startswith("icon:ph") for x in icons.search("bank", 3, icon_set="lucide"))


def test_phosphor_and_regions_assets_come_from_local_copies(tmp_path, monkeypatch):
    ph = tmp_path / "ph" / "duotone"; ph.mkdir(parents=True)
    (ph / "bank-duotone.svg").write_text('<svg viewBox="0 0 256 256"></svg>')
    rg = tmp_path / "rg"; rg.mkdir()
    (rg / "IT.svg").write_text('<svg><path d="M0,0 1,0 1,1Z" iso_3166_2="IT-RM"/></svg>')
    monkeypatch.setenv("FRR_PHOSPHOR", str(tmp_path / "ph"))
    monkeypatch.setenv("FRR_SVGMAPS", str(rg))
    def no_net(url, params=None): raise AssertionError(f"no network expected: {url}")
    e = assets.fetch("icon:ph-bank--duotone", tmp_path / "cache", no_net)
    assert e["license"].startswith("MIT (Phosphor") and e["file"] == "icon/ph-bank--duotone.svg"
    e = assets.fetch("regions:IT", tmp_path / "cache", no_net)
    assert "interactive-svg-maps" in e["license"] and e["file"] == "regions/IT.svg"
    import pytest
    with pytest.raises(ValueError):
        assets.fetch("icon:ph-bank--heavy", tmp_path / "cache", no_net)
