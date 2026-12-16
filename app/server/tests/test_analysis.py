"""Reasoning checks (M3): the eight cases from the task book, each in English and in Chinese, plus the correct form.
Synthetic evidence; the claim text is never read, so both languages must give the same result."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import analysis  # noqa: E402

EV = [
    {"id": "np24", "subject": "X Re Group", "metric": "net profit", "period": "FY2024", "value": 10.0},
    {"id": "np25", "subject": "X Re Group", "metric": "net profit", "period": "FY2025", "value": 11.0},
    {"id": "gain25", "subject": "X Re Group", "metric": "one-off gain", "period": "FY2025", "value": 1.2},
    {"id": "sol24", "subject": "X Re Group", "metric": "solvency", "period": "2024", "value": 194},
    {"id": "sol25", "subject": "X Re Group", "metric": "solvency", "period": "2025", "value": 188},
    {"id": "req", "subject": "rule", "metric": "solvency requirement", "value": 100},
    {"id": "solgrp", "subject": "X Re Group", "scope": "group", "metric": "solvency", "period": "2025", "value": 188},
    {"id": "solsub", "subject": "X Re Life", "scope": "subsidiary", "metric": "solvency", "period": "2025", "value": 136},
    {"id": "cr_a", "subject": "A", "metric": "combined ratio", "period": "H1 2026", "value": 95.2},
    {"id": "cr_b", "subject": "B", "metric": "combined ratio", "period": "FY 2025", "value": 99.2},
    {"id": "cr_c", "subject": "C", "metric": "combined ratio", "period": "H1 2026", "value": 81.9},
    {"id": "sp", "subject": "France", "metric": "rating", "value": "A+", "outlook": "negative", "previous": {"rating": "A+", "outlook": "stable"}},
    {"id": "co", "subject": "France", "metric": "spread and bank shares", "kind": "series"},
    {"id": "mech", "subject": "France", "metric": "bank funding cost", "kind": "mechanism"},
]

BAD = {
    "direction": ({"type": "change", "subject": "X Re Group", "metric": "net profit", "from": "np24", "to": "np25", "direction": "down"},
                  "Net profit fell in 2025.", "2025年净利润下降。"),
    "one_off": ({"type": "driver", "subject": "X Re Group", "metric": "net profit", "change": ["np24", "np25"], "driver": "underlying", "one_offs": ["gain25"]},
                "Profit rose on stronger underwriting.", "利润增长来自承保改善。"),
    "threshold": ({"type": "threshold", "subject": "X Re Group", "value": "sol25", "requirement": "req", "relation": "below"},
                  "Solvency fell below the requirement.", "偿付能力跌破监管要求。"),
    "entity_scope": ({"type": "threshold", "subject": "X Re Life", "value": "solgrp", "requirement": "req", "relation": "above"},
                     "X Re Life has 188% solvency.", "中再寿险偿付能力充足率为188%。"),
    "period_mix": ({"type": "rank", "metric": "combined ratio", "order": ["cr_b", "cr_a", "cr_c"]},
                   "B has the worst combined ratio, then A, then C.", "综合成本率B最差，其次A、C。"),
    "rating_action": ({"type": "rating", "agency": "S&P", "subject": "France", "action": "downgrade", "evidence": "sp"},
                      "S&P downgraded France.", "标普下调了法国评级。"),
    "causation": ({"type": "cause", "cause": "French spread", "effect": "bank share prices", "support": ["co"]},
                  "The wider spread caused bank shares to fall.", "利差扩大导致银行股价下跌。"),
}
GOOD = {
    "direction": {"type": "change", "subject": "X Re Group", "metric": "net profit", "from": "np24", "to": "np25", "direction": "up"},
    "one_off": {"type": "driver", "subject": "X Re Group", "metric": "net profit", "change": ["np24", "np25"], "driver": "one_off", "one_offs": ["gain25"]},
    "threshold": {"type": "threshold", "subject": "X Re Group", "value": "sol25", "requirement": "req", "relation": "above"},
    "entity_scope": {"type": "threshold", "subject": "X Re Life", "value": "solsub", "requirement": "req", "relation": "above"},
    "period_mix": {"type": "rank", "metric": "combined ratio", "order": ["cr_a", "cr_c"]},
    "rating_action": {"type": "rating", "agency": "S&P", "subject": "France", "action": "outlook_negative", "evidence": "sp"},
    "causation": {"type": "cause", "cause": "French spread", "effect": "bank funding cost", "support": ["co", "mech"]},
}


@pytest.mark.parametrize("case", sorted(BAD))
def test_each_fault_is_caught_in_both_languages_and_the_correct_form_passes(case):
    a, en, zh = BAD[case]
    for text in (en, zh):
        got = analysis.check([{"id": "c1", "page": 2, "text": text, "asserts": [a]}], EV)
        assert case in {p["kind"] for p in got}, (case, text, got)
        assert all(p["page"] == 2 for p in got)
    assert analysis.check([{"id": "c1", "text": en, "asserts": [GOOD[case]]}], EV) == []


def test_a_conclusion_repeated_in_other_words_or_another_language():
    a = GOOD["threshold"]
    claims = [{"id": "p1", "page": 1, "text": "Capital stays comfortably above the minimum.", "asserts": [a]},
              {"id": "p3", "page": 3, "text": "资本仍远高于监管最低要求。", "asserts": [dict(a)]}]
    got = analysis.check(claims, EV)
    assert [(p["claim"], p["kind"]) for p in got] == [("p3", "repeated")]
    # same subject and metric but a different comparison is not a repeat
    claims[1]["asserts"] = [{"type": "change", "subject": "X Re Group", "metric": "solvency", "from": "sol24", "to": "sol25", "direction": "down"}]
    assert analysis.check(claims, EV) == []


def test_solvency_falling_but_above_requirement_is_two_true_statements():
    claims = [{"id": "c", "asserts": [{"type": "change", "subject": "X Re Group", "metric": "solvency", "from": "sol24", "to": "sol25", "direction": "down"},
                                       {"type": "threshold", "subject": "X Re Group", "value": "sol25", "requirement": "req", "relation": "above"}]}]
    assert analysis.check(claims, EV) == []


def test_numbers_right_but_direction_reversed_is_not_rescued_by_correct_figures():
    # the figures cited are exactly right; only the direction is wrong
    a = {"type": "change", "subject": "X Re Group", "metric": "solvency", "from": "sol24", "to": "sol25", "direction": "up"}
    got = analysis.check([{"id": "c", "text": "Solvency rose from 194% to 188%.", "asserts": [a]}], EV)
    assert [p["kind"] for p in got] == ["direction"] and "194 → 188" in got[0]["detail"]


def test_claims_in_page_plans_are_checked_against_project_evidence():
    project = {"datasets": {}, "derivations": {}, "evidence": {
        "ev.a": {"id": "ev.a", "subject": "X Re Group", "metric_id": "m.np", "period": "FY2024", "value": 10.0, "kind": "metric_value"},
        "ev.b": {"id": "ev.b", "subject": "X Re Group", "metric_id": "m.np", "period": "FY2025", "value": 11.0, "kind": "metric_value"}}}
    plans = [{"id": "p2", "claims": [{"id": "c1", "text": "利润下降", "asserts": [{"type": "change", "subject": "X Re Group", "metric": "m.np", "from": "ev.a", "to": "ev.b", "direction": "down"}]}]},
             {"id": "p3"}]
    got = analysis.check_plans(project, plans)
    assert [(p["page"], p["claim"], p["kind"]) for p in got] == [("p2", "p2:c1", "direction")]
    plans[0]["claims"][0]["asserts"][0]["direction"] = "up"
    assert analysis.check_plans(project, plans) == []
