"""The research checklist names what each question needs and reports coverage (synthetic data)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import checklist  # noqa: E402

T = checklist.INSURANCE


def test_template_is_complete_and_names_no_issuer():
    assert {i["q"] for i in T} == set(range(1, 9))
    assert len({i["id"] for i in T}) == len(T)
    assert "mix.combined_ratio" in {i["id"] for i in T} and "capital.rule" in {i["id"] for i in T}
    import json
    assert not any(n in json.dumps(T).lower() for n in ("china re", "ping an", "swiss re", "munich re"))


def test_find_points_at_pages_not_values():
    pages = {"doc": ["Cover page", "Domestic P&C reinsurance combined ratio was 95.98%, up from 92.77%", "Core solvency adequacy ratio (%) 152"]}
    hits = checklist.find(pages, T)
    assert [h["page"] for h in hits["mix.combined_ratio"]] == [2] and [h["page"] for h in hits["capital.solvency_group"]] == [3]
    assert checklist.find({"doc": ["the combined ratio is a key measure"]}, T)["mix.combined_ratio"] == []  # the term alone, no figure
    assert [h["page"] for h in checklist.find({"doc": ["Insurance service performance amounted to RMB474 million"]}, T)["earn.insurance_service"]] == [1]
    assert hits["inv.mix"] == []


def test_coverage_separates_evidenced_gap_and_missing():
    rec = {"evidence": [{"id": "e1", "item": "capital.solvency_group"}, {"id": "e2", "item": ["capital.solvency_units", "capital.rule"]}],
           "gaps": [{"item": "geo.by_country", "reason": "not_disclosed"}]}
    c = checklist.coverage(rec, T)
    assert c["questions"][3]["status"] == "answered" and c["questions"][3]["evidenced"] == ["capital.solvency_group", "capital.solvency_units", "capital.rule"]
    assert c["questions"][6]["status"] == "incomplete" and c["questions"][6]["gap"] == ["geo.by_country (not_disclosed)"] and c["questions"][6]["missing"] == ["geo.overseas"]
    assert c["evidenced"] == 3 and c["gaps"] == 1 and c["missing"] == len(T) - 4
