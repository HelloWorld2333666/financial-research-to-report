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


def test_a_rating_the_issuer_mentions_needs_the_agencys_own_release():
    rec = {"sources": {"ann": {"type": "issuer"}, "agency": {"type": "agency"}},
           "evidence": [{"id": "e1", "item": "rating.by_agency", "source": "ann", "excerpt": "we maintained A (Excellent) by A.M. Best and A by S&P Global Ratings", "value": ""},
                        {"id": "e2", "item": "rating.by_agency", "source": "agency", "excerpt": "AM Best has affirmed the Financial Strength Rating of A", "value": ""}]}
    assert checklist.ratings_check(rec) == {"claimed_by_issuer": ["am best", "s&p"], "confirmed_by_agency": ["am best"], "unconfirmed": ["s&p"]}
    q2 = checklist.coverage(rec, T)["questions"][2]
    assert q2["status"] == "incomplete" and any("s&p" in m for m in q2["missing"])
    rec["evidence"].append({"id": "e3", "item": "rating.by_agency", "source": "agency", "excerpt": "S&P Global Ratings affirmed its 'A' rating", "value": ""})
    assert checklist.coverage(rec, T)["questions"][2]["missing"] == []
    rec2 = {"sources": {"ag": {"type": "agency", "publisher": "AM Best"}}, "evidence": [{"id": "x", "item": "rating.by_agency", "source": "ag", "excerpt": "affirmed the FSR of A (Excellent)", "value": ""}]}
    assert checklist.ratings_check(rec2)["confirmed_by_agency"] == ["am best"]  # the publisher names the agency


def test_controller_name_and_stake_are_separate_items():
    rec = {"evidence": [{"id": "e1", "item": "entity.controller"}]}
    q1 = checklist.coverage(rec, T)["questions"][1]
    assert "entity.controller" in q1["evidenced"] and "entity.controller_stake" in q1["missing"]


def test_terms_cover_solvency_ii_and_continental_wording():
    pages = {"r": ["Solvency ratio (Solvency II) 256 %", "Group net income 2,641.5", "Return on investment 3.7 %", "Combined ratio (property and casualty reinsurance) 86.0 %", "listed on the Frankfurt Stock Exchange"]}
    h = checklist.find(pages, T)
    assert [x["page"] for x in h["capital.solvency_group"]] == [1] and [x["page"] for x in h["earn.net_profit"]] == [2]
    assert [x["page"] for x in h["inv.yield"]] == [3] and [x["page"] for x in h["mix.combined_ratio"]] == [4] and [x["page"] for x in h["entity.listing"]] == [5]


def test_sovereign_template_and_stale_market_data():
    S = checklist.SOVEREIGN
    assert len({i["id"] for i in S}) == len(S) and any(i.get("fresh_days") for i in S)
    p = {"datasets": {"a": {"metric": "yield", "entity": "France", "frequency": "annual", "observations": [{"date": "2025", "value": 3.3}]},
                      "m": {"metric": "yield", "entity": "France", "frequency": "monthly", "observations": [{"date": "2026-11", "value": 3.4}]},
                      "q": {"metric": "debt", "frequency": "quarterly", "observations": [{"date": "2024-Q3", "value": 1}]}}}
    st = checklist.stale(p, ["yield"], "2026-12-15", 45)
    assert [x["dataset"] for x in st] == ["a"] and st[0]["age_days"] == 349  # an annual average dated 31 Dec 2025
    assert checklist.stale(p, ["debt"], "2026-12-15", 45)[0]["latest"] == "2024-Q3"


def test_audit_labels_says_what_verified_covered():
    import sources
    proj = {"evidence": {
        "e1": {"kind": "metric_value", "subject": "France", "verified_by": "frr-live-validator (independent re-fetch)", "retrieval": {"query_url": "https://ec.europa.eu/eurostat/api/x"}},
        "e2": {"kind": "metric_value", "subject": "Big Bank", "verified_by": "frr-web-check (excerpt found on the page)", "source_url": "https://www.repost-wire.example/press/q3", "statement": "Government bonds held"},
        "e3": {"kind": "metric_value", "subject": "Big Bank", "verified_by": "frr-web-check (excerpt found on the page)", "source_url": "https://blog.example/x", "statement": "bonds held, according to a broker"}}}
    a = sources.audit_labels(proj)["summary"]
    assert a["same_source_refetch"] == 1 and a["excerpt_only"] == 2 and a["estimate_not_disclosure"] == 1
    assert a["secondary_host"] == 2  # the bank's figures come from hosts that are not the bank; official statistics are not flagged
