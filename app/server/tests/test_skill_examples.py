"""The Skill must work without the reference images: every example it names exists and is a readable plan."""
import json
import re
from pathlib import Path

SKILL = Path(__file__).resolve().parents[3] / ".claude/skills/financial-slide-design"


def test_named_examples_exist_and_are_plans():
    named = set(re.findall(r"`([a-z]\d+-[a-z-]+\.json)`", (SKILL / "cards/PG-pages.md").read_text()))
    assert named
    for name in named:
        assert (SKILL / "examples" / name).exists(), name
    for f in (SKILL / "examples").glob("*.json"):
        plan = json.loads(f.read_text())
        assert plan["id"] == f.stem and plan["composition"]["kind"] and plan["objects"], f.name


def test_planning_does_not_require_private_references():
    text = (SKILL / "SKILL.md").read_text()
    assert "no reference image is needed" in text and "open every image" not in text


def test_buckets_of_several_countries_over_two_periods_match_the_client():
    import viz

    ds = {}
    for g, e in (("FR", "France"), ("IT", "Italy")):
        for o in (0, 1):
            ds[f"ds.{g}.{o}"] = {"id": f"ds.{g}.{o}", "entity": e, "geo": g, "metric": "m", "unit": "%", "title": "t", "working": {},
                                 "measure": {"bucket": {"order": o, "label": f"b{o}"}},
                                 "observations": [{"date": t, "value": v, "evidence_id": None, "status": "t"} for t, v in (("2020", 1 + o), ("2025", 3 + o))]}
    pr = viz.project_view({"datasets": ds}, {"family": "column", "view": {"datasets": list(ds), "transform": "buckets", "between": ["2020", "2025"]}})
    assert pr["categories"] == ["France, 2020", "France, 2025", "Italy, 2020", "Italy, 2025"]
    assert pr["series"][1]["values"] == [2, 4, 2, 4]


def test_every_form_and_composition_is_documented():
    root = SKILL.parents[2]
    spec = (root / "app/web/src/core/design/spec.ts").read_text()
    docs = "".join(f.read_text() for f in [SKILL / "SKILL.md", SKILL / "PLANS.md", *(SKILL / "cards").glob("*.md")])
    forms = re.findall(r"'(\w+)'", re.search(r"form\?: ([^;]+);", spec).group(1))
    kinds = re.findall(r"'(\w+)'", re.search(r"export type CompositionKind =(.*?)export const NAVIGATION", spec, re.S).group(1))
    assert forms and kinds
    assert [x for x in forms + kinds if not re.search(rf"\b{x}\b", docs)] == []
