import json

import layouts
from test_skill_examples import SKILL


def test_every_layout_has_an_example_and_a_sane_range():
    rows = json.loads(layouts.CATALOGUE.read_text())
    assert len({r["id"] for r in rows}) == len(rows) >= 40
    for r in rows:
        assert (SKILL / "examples" / f"{r['example']}.json").exists(), r["id"]
        assert 1 <= r["min"] <= r["max"] and r["needs"] in {x for v in layouts.HAVE.values() for x in v} and r["sober"] in (1, 2, 3)


def test_claims_from_other_fields_find_a_fitting_layout():
    for claim, n, data, want in (
        ("How a patient moves from the door to the ward: the steps", 4, "none", {"process", "path"}),
        ("Who does what in a football club", 4, "none", {"network"}),
        ("The plan for launch, month by month", 6, "none", {"roadmap"}),
        ("Which city has the highest rent", 9, "values", {"ranked-bars"}),
        ("What our electricity is made of", 4, "parts", {"shares", "treemap"}),
        ("Sales rose since 2019", 5, "two dates", {"pairs", "slope"}),
        ("Where the stores are", 5, "values and places", {"dark-map", "map-opener"}),
        ("Why profit changed, year by year", 6, "one series", {"waterfall"}),
    ):
        assert layouts.suggest(claim, n, data)[0]["id"] in want, claim


def test_a_used_layout_falls_and_data_is_respected():
    first = layouts.suggest("Questions to ask", 4)[0]["id"]
    assert layouts.suggest("Questions to ask", 4, used=[first])[0]["id"] != first
    none = {r["id"] for r in layouts.suggest("share of parts", 4, "none", k=40)}
    assert not none & {"shares", "gauges", "treemap", "ranked-bars"}


def test_it_says_when_nothing_matches():
    assert all(r["why"].startswith("NO MATCH") for r in layouts.suggest("Riders tell us what puts them off", 6))
    assert not layouts.suggest("Steps from idea to open lane", 4)[0]["why"].startswith("NO MATCH")
