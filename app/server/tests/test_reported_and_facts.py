"""Reported evidence must be acknowledged at final export; text facts (ratings) are checked word for word."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import deck  # noqa: E402
import export  # noqa: E402
import integrity  # noqa: E402


def project():
    return {"datasets": {"ds.x.m": {"id": "ds.x.m", "observations": [{"date": "2026", "value": 5.0, "evidence_id": "ev.x"}], "working": {}}},
            "evidence": {"ev.x": {"id": "ev.x", "value": 5.0, "verification": "reported", "subject": "X", "statement": "from a workbook"},
                         "ev.r": {"id": "ev.r", "kind": "fact", "text": "A1 / Negative", "verification": "verified", "subject": "X"}},
            "derivations": {}}


def run(monkeypatch, text, numbers):
    monkeypatch.setattr(integrity, "read_deck", lambda _deck: {"e1": {"text": text}})
    sidecar = {"bindings": {"e1": {"kind": "text", "slide": "s1", "role": "body", "numbers": numbers}}}
    return integrity.check(b"deck", project(), sidecar)


def test_text_fact_must_match_its_evidence(monkeypatch):
    ok = run(monkeypatch, "Moody's A1 / Negative", [{"text": "A1 / Negative", "evidence": "ev.r"}])
    assert ok["ok"] and ok["facts"] == 1
    bad = run(monkeypatch, "Moody's A1 / Stable", [{"text": "A1 / Stable", "evidence": "ev.r"}])
    assert not bad["ok"] and "now says “A1 / Negative”" in bad["mismatch"][0]["detail"]


def test_reported_evidence_is_listed_and_needs_acknowledgement(monkeypatch):
    res = run(monkeypatch, "Profit rose 5.0% and Moody's has A1 / Negative", [{"text": "5.0%", "evidence": "ev.x"}, {"text": "A1 / Negative", "evidence": "ev.r"}])
    assert [r["evidence"] for r in res["reported"]] == ["ev.x"]  # the verified rating is not listed
    monkeypatch.setattr(integrity, "check", lambda *_a: res)
    pol = export.policy({"project": project(), "sidecar": {}}, b"deck")
    assert [a["key"] for a in pol["acknowledge"]] == ["reported"]
    assert export.decide(pol, "final", [])[0] is False
    assert export.decide(pol, "final", ["reported"])[0] is False  # a bare key: who confirmed, and why? (M1)
    dg = pol["acknowledge"][0]["digest"]
    assert export.decide(pol, "final", [{"key": "reported", "by": "analyst", "reason": "from the client's workbook", "digest": dg}]) == (True, "")
    import io, zipfile
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("ppt/slides/slide1.xml", '<p:sld><p:cSld><p:spTree><p:cNvPr id="1"/></p:spTree></p:cSld></p:sld>')
    data, record = export.build({}, buf.getvalue(), "draft", [], pol)
    assert record["draft_banner"] is True and export.BANNER in zipfile.ZipFile(io.BytesIO(data)).read("ppt/slides/slide1.xml").decode()


def test_sources_follow_derivations():
    p = {"derivations": {"d1": {"id": "d1", "inputs": {"a": "ev.a", "b": "d2"}}, "d2": {"id": "d2", "inputs": {"c": "ev.c"}}}}
    assert integrity._sources(p, {"derivation": "d1"}) == {"ev.a", "ev.c"}


def test_facts_import_requires_who_verified(tmp_path, monkeypatch):
    store = deck.ProjectStore(tmp_path)
    monkeypatch.setattr(deck, "STORE", store)
    pid = store.create("blank", "t")["project"]["id"]
    f = tmp_path / "f.csv"
    f.write_text("id,subject,text,statement,source_title,source_url,period,verification,verified_by\nev.r,X,A1 / Negative,,Brief,,2026,verified,\n")
    with pytest.raises(SystemExit):
        deck.facts(pid, str(f))
    f.write_text("id,subject,text,statement,source_title,source_url,period,verification,verified_by\nev.r,X,A1 / Negative,,Brief,,2026,verified,Analyst (Bloomberg)\n")
    assert deck.facts(pid, str(f)) == {"facts": 1}
    ev = store.load(pid)["project"]["evidence"]["ev.r"]
    assert ev["kind"] == "fact" and ev["text"] == "A1 / Negative" and ev["verification"] == "verified"
