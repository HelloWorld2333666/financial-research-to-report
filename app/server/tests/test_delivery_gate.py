"""M1 (2026-12-15): a final export is blocked when a value on the saved deck cannot be traced to a source.

Reproduced first on a copy of a real project (counterparty review): deleting one evidence record dropped the
"reported" list from 48 to 47, and deleting every record let a final export through with nothing to confirm,
because missing evidence ids were filtered out and values still resolved from dataset observations.
These tests use a small synthetic project (not real data).
"""
import copy
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import export  # noqa: E402
import integrity  # noqa: E402

DECK = {"t1": {"slide": "s_1", "kind": "sp", "text": "Profit fell 12.5% while the ratio is 3.0"},
        "c1": {"slide": "s_2", "kind": "grpSp", "names": ["frr-mark 0 0 5", "frr-mark 0 1 7"]},
        "n1": {"slide": "s_1", "kind": "sp", "text": "3", "field": True}}


def project():
    return {"datasets": {"ds.a.m": {"id": "ds.a.m", "entity": "Alpha", "unit": "%", "observations": [{"date": "2025", "value": 5.0, "evidence_id": "ev.a.25"}], "working": {}},
                         "ds.b.m": {"id": "ds.b.m", "entity": "Beta", "unit": "%", "observations": [{"date": "2025", "value": 7.0, "evidence_id": "ev.b.25"}], "working": {}},
                         "ds.z.m": {"id": "ds.z.m", "entity": "Zeta", "unit": "%", "observations": [{"date": "2025", "value": 1.0, "evidence_id": "ev.z.25"}], "working": {}}},
            "evidence": {"ev.a.25": {"id": "ev.a.25", "value": 5.0, "verification": "reported", "subject": "Alpha"},
                         "ev.b.25": {"id": "ev.b.25", "value": 7.0, "verification": "verified", "subject": "Beta"},
                         "ev.p": {"id": "ev.p", "value": 12.5, "verification": "reported", "subject": "Alpha", "statement": "profit change"},
                         "ev.z.25": {"id": "ev.z.25", "value": 1.0, "verification": "reported", "subject": "Zeta"}},
            "derivations": {"d.ratio": {"id": "d.ratio", "formula": "b / a * 3", "inputs": {"a": "ev.b.25", "b": "ev.b.25"}, "rounding": 1}}}


SIDECAR = {"bindings": {"t1": {"kind": "text", "slide": "s_1", "role": "body", "numbers": [{"text": "12.5", "evidence": "ev.p"}, {"text": "3.0", "derivation": "d.ratio"}]},
                        "c1": {"kind": "viz", "slide": "s_2", "spec": {"family": "bar", "title": "Ratio", "series": ["ds.a.m", "ds.b.m"]}}}}


def run(monkeypatch, p, sidecar=SIDECAR, deck=DECK):
    monkeypatch.setattr(integrity, "read_deck", lambda _d: copy.deepcopy(deck))
    import viz
    monkeypatch.setattr(viz, "realized", lambda _p, _s: {"shape": "cross", "series": [{"name": "m", "values": [5.0, 7.0]}], "categories": ["Alpha", "Beta"]})
    monkeypatch.setattr(viz, "draws_designed", lambda *_a: True)
    monkeypatch.setattr(viz, "project_view", lambda *_a: {"shape": "cross", "series": [{"name": "m", "values": [5.0, 7.0]}], "categories": ["Alpha", "Beta"]})
    return export.policy({"project": p, "sidecar": sidecar}, b"deck")


def keys(pol):
    return [b["key"] for b in pol["blocking"]]


def kinds(pol):
    return sorted({i["kind"] for b in pol["blocking"] if b["key"] == "provenance" for i in b["items"]})


def confirm(pol, by="analyst", reason="client workbook"):
    a = next(a for a in pol["acknowledge"] if a["key"] == "reported")
    return [{"key": "reported", "by": by, "reason": reason, "digest": a["digest"]}]


def test_complete_project_can_be_delivered_after_scoped_confirmation(monkeypatch):
    pol = run(monkeypatch, project())
    assert pol["blocking"] == [] and [a["key"] for a in pol["acknowledge"]] == ["reported"]
    assert sorted(i["evidence"] for i in pol["acknowledge"][0]["items"]) == ["ev.a.25", "ev.p"]  # the verified one is not listed
    assert export.decide(pol, "final", ["reported"])[0] is False  # bare key refused
    assert export.decide(pol, "final", [{"key": "reported", "by": " ", "reason": "x", "digest": pol["acknowledge"][0]["digest"]}])[0] is False
    assert export.decide(pol, "final", confirm(pol)) == (True, "")


def test_deleting_one_cited_evidence_record_blocks_and_cannot_be_acknowledged(monkeypatch):
    p = project(); del p["evidence"]["ev.p"]
    pol = run(monkeypatch, p)
    assert keys(pol) == ["provenance"] and kinds(pol) == ["evidence_missing"]
    item = pol["blocking"][0]["items"][0]
    assert item["element"] == "t1" and item["slide"] == "s_1" and item["evidence"] == "ev.p" and "12.5" in item["detail"] and item["fix"]
    ok, why = export.decide(pol, "final", confirm(run(monkeypatch, project())) + ["provenance"])
    assert ok is False and "cannot be traced" in why
    assert export.decide(pol, "draft", [])[0] is True  # a draft is still possible


def test_deleting_a_chart_values_evidence_blocks_although_the_dataset_still_holds_it(monkeypatch):
    p = project(); del p["evidence"]["ev.a.25"]
    pol = run(monkeypatch, p)
    assert kinds(pol) == ["evidence_missing"]
    assert any("dataset still holds 5.0" in i["detail"] for i in pol["blocking"][0]["items"])


def test_deleting_all_evidence_blocks(monkeypatch):
    p = project(); p["evidence"] = {}
    pol = run(monkeypatch, p)
    assert keys(pol) == ["provenance"] and pol["acknowledge"] == [] or keys(pol) == ["provenance"]
    assert export.decide(pol, "final", [])[0] is False


def test_broken_derivation_input_cycle_and_missing_derivation(monkeypatch):
    p = project(); p["derivations"]["d.ratio"]["inputs"]["a"] = "ev.gone"
    assert "evidence_missing" in kinds(run(monkeypatch, p))
    p = project(); p["derivations"]["d.ratio"]["inputs"]["a"] = "d.ratio"
    assert "derivation_cycle" in kinds(run(monkeypatch, p))
    p = project(); del p["derivations"]["d.ratio"]
    assert "derivation_missing" in kinds(run(monkeypatch, p))
    p = project(); p["derivations"]["d.ratio"]["inputs"]["a"] = "ds.not-evidence"
    assert "input_missing" in kinds(run(monkeypatch, p))


def test_value_without_evidence_and_value_conflict(monkeypatch):
    p = project(); p["datasets"]["ds.b.m"]["observations"][0].pop("evidence_id")
    assert kinds(run(monkeypatch, p)) == ["no_evidence"]
    p = project(); p["evidence"]["ev.b.25"]["value"] = 7.4
    assert kinds(run(monkeypatch, p)) == ["value_conflict"]


def test_missing_bindings_and_new_unbound_figures(monkeypatch):
    pol = run(monkeypatch, project(), sidecar={"bindings": {}})
    assert kinds(pol) == ["unbound"]  # the whole sidecar is gone: the figures are no longer tied to data
    deck = {**DECK, "x9": {"slide": "s_1", "kind": "sp", "text": "Losses of 41.2 bn expected"}}
    pol = run(monkeypatch, project(), deck=deck)
    assert kinds(pol) == ["unbound"] and pol["blocking"][0]["items"][0]["element"] == "x9"


def test_no_false_alarms_for_decoration_cover_and_page_numbers(monkeypatch):
    deck = {"cov": {"slide": "s_1", "kind": "sp", "text": "Counterparty review"}, "pg": {"slide": "s_1", "kind": "sp", "text": "2", "field": True},
            "nav": {"slide": "s_1", "kind": "sp", "text": "01"}, "deco": {"slide": "s_1", "kind": "sp", "text": ""},
            "lab": {"slide": "s_1", "kind": "sp", "text": "4.5%", "parent": "c1"}, "c1": DECK["c1"]}
    pol = run(monkeypatch, project(), sidecar={"bindings": {"c1": SIDECAR["bindings"]["c1"]}}, deck=deck)
    assert pol["blocking"] == []


def test_deleting_unrelated_evidence_changes_nothing(monkeypatch):
    p = project(); del p["evidence"]["ev.z.25"]  # Zeta is in the data but on no page
    before, after = run(monkeypatch, project()), run(monkeypatch, p)
    assert after["blocking"] == [] and after["acknowledge"][0]["digest"] == before["acknowledge"][0]["digest"]


def test_confirmation_goes_stale_when_reported_evidence_changes(monkeypatch):
    ok = confirm(run(monkeypatch, project()))
    p = project(); p["evidence"]["ev.p"]["statement"] = "profit change (restated)"
    pol = run(monkeypatch, p)
    good, why = export.decide(pol, "final", ok)
    assert good is False and "changed since" in why
    p = project(); p["evidence"]["ev.p"]["retrieval"] = {"retrieved_at": "2026-12-15"}  # fetched again, same content
    assert export.decide(run(monkeypatch, p), "final", ok) == (True, "")


def test_recovery_restores_delivery(monkeypatch):
    p = project(); del p["evidence"]["ev.p"]
    assert keys(run(monkeypatch, p)) == ["provenance"]
    p["evidence"]["ev.p"] = project()["evidence"]["ev.p"]
    pol = run(monkeypatch, p)
    assert pol["blocking"] == [] and export.decide(pol, "final", confirm(pol)) == (True, "")


def test_export_record_names_who_why_what_and_the_version(monkeypatch):
    pol = run(monkeypatch, project())
    _data, rec = export.build({"project": project()}, b"PK-deck", "final", confirm(pol, "A. Analyst", "values from the client file"), pol)
    a = rec["acknowledged"][0]
    assert a["by"] == "A. Analyst" and a["reason"] == "values from the client file" and a["digest"] == pol["acknowledge"][0]["digest"]
    assert sorted(a["evidence"]) == ["ev.a.25", "ev.p"] and len(rec["deck_sha256"]) == 64 and rec["data_digest"]


def test_mismatch_names_the_point_by_its_own_entity_after_sorting():
    res = {"points": 0, "mismatch": []}
    want = {"shape": "cross", "series": [{"name": "FY Jun-26 YoY · profit change", "values": [12.0, 83.6, 5.0]}], "categories": ["Alpha · FY Jun-26", "Gamma · 9M YoY", "Beta · FY Dec-25"]}
    el = {"kind": "grpSp", "names": ["frr-mark 0 0 12", "frr-mark 0 1 73.6", "frr-mark 0 2 5"]}
    integrity._composite(res, "e1", el, want, {"family": "bar", "title": "FY Jun-26 YoY · profit change"})
    d = res["mismatch"][0]["detail"]
    assert "Gamma · 9M YoY: data 83.6, chart shows 73.6" in d and "FY Jun-26 YoY · profit change:" not in d.split("”, ", 1)[1]


def test_page_digest_notices_every_change_that_matters_and_ignores_fetch_times():
    import process
    plan = {"id": "p1", "objects": [{"kind": "text", "text": "Alpha {{num ds.a.m 2025}}"}, {"kind": "viz", "request": {"datasets": ["ds.a.m"]}}]}
    base = process.digest(process.values(project(), plan))

    def changed(f):
        p = project(); f(p); return process.digest(process.values(p, plan)) != base
    assert changed(lambda p: p["datasets"]["ds.a.m"]["observations"][0].update(value=5.1))
    assert changed(lambda p: p["datasets"]["ds.a.m"].update(unit="pp"))
    assert changed(lambda p: p["datasets"]["ds.a.m"].update(entity="Gamma"))
    assert changed(lambda p: p["datasets"]["ds.a.m"]["observations"][0].update(date="2024"))
    assert changed(lambda p: p["evidence"]["ev.a.25"].update(source_url="https://example.org/other"))
    assert changed(lambda p: p["evidence"]["ev.a.25"].update(excerpt="restated"))
    assert changed(lambda p: p["evidence"]["ev.a.25"].update(verification="verified"))
    assert changed(lambda p: p["evidence"].pop("ev.a.25"))
    assert changed(lambda p: p["datasets"]["ds.a.m"]["working"].update({"2025": {"deleted": True, "status": "edited", "by": "x", "at": "t"}}))
    assert not changed(lambda p: p["evidence"]["ev.a.25"].update(retrieval={"retrieved_at": "2026-12-15T10:00:00Z"}, verified_on="2026-12-15"))
    assert not changed(lambda p: p["evidence"]["ev.z.25"].update(value=99))  # data no page uses


def test_a_copied_project_folder_is_opened_under_its_own_name(tmp_path):
    """2026-12-15: a copied folder kept the original's id inside, so the app read from and saved to the original."""
    import shutil
    import projects
    store = projects.ProjectStore(tmp_path)
    pid = store.create("blank", "orig")["project"]["id"]
    shutil.copytree(tmp_path / pid, tmp_path / "copy-of-it")
    b = store.load("copy-of-it")
    assert b["project"]["id"] == "copy-of-it" and b["meta"]["copied_from"] == pid and b["warnings"]
    assert {m["id"] for m in store.list()} == {pid, "copy-of-it"}
    store.save("copy-of-it", b)  # saving writes the corrected id; the original is untouched
    assert store.load("copy-of-it").get("warnings") is None and store.load(pid)["project"]["id"] == pid


def test_a_claim_that_contradicts_its_evidence_blocks_the_final_export(monkeypatch):
    p = project()
    plans = [{"id": "s2", "claims": [{"id": "c", "text": "Alpha 下降", "asserts": [{"type": "change", "subject": "Alpha", "metric": None, "from": "ev.a.25", "to": "ev.a.25", "direction": "down"}]}]}]
    monkeypatch.setattr(integrity, "read_deck", lambda _d: copy.deepcopy(DECK))
    import viz
    monkeypatch.setattr(viz, "realized", lambda _p, _s: {"shape": "cross", "series": [{"name": "m", "values": [5.0, 7.0]}], "categories": ["Alpha", "Beta"]})
    monkeypatch.setattr(viz, "draws_designed", lambda *_a: True)
    monkeypatch.setattr(viz, "project_view", lambda *_a: {"shape": "cross", "series": [{"name": "m", "values": [5.0, 7.0]}], "categories": ["Alpha", "Beta"]})
    pol = export.policy({"project": p, "sidecar": SIDECAR}, b"deck", plans)
    assert [b["key"] for b in pol["blocking"]] == ["reasoning"] and pol["blocking"][0]["items"][0]["slide"] == "s2"
    assert export.decide(pol, "final", [{"key": "reported", "by": "a", "reason": "b", "digest": "x"}, "reasoning"])[0] is False
    plans[0]["claims"][0]["asserts"][0]["direction"] = "flat"
    assert export.policy({"project": p, "sidecar": SIDECAR}, b"deck", plans)["blocking"] == []
