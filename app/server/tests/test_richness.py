import deck

T = lambda role, text, **k: {"kind": "text", "role": role, "text": text, **k}
VIZ = {"kind": "viz", "draw": {"flags": True}}


def page(*obs, cols=2):
    return {"id": "p", "composition": {"kind": "columns", "params": {"columns": [{}] * cols}}, "objects": list(obs)}


def test_a_chart_alone_is_not_finished():
    assert len(deck.richness(page({"kind": "viz"}, cols=1))) == 4


def test_a_chart_with_marks_figures_and_a_panel_is_finished():
    assert deck.richness(page(VIZ, T("lead", "up {{num ds.a 2025}}"), T("lead", "b"))) == []


def test_a_repeated_figure_is_flagged():
    k = {"kind": "kpi", "value": "{{num ds.a 2025}}", "label": "x"}
    assert any("twice" in x for x in deck.richness(page(VIZ, k, dict(k))))


def test_covers_are_exempt():
    assert deck.richness({"id": "c", "composition": {"kind": "cover"}, "objects": []}) == []


def test_a_chart_needs_its_own_title():
    p = {"id": "p", "composition": {"kind": "columns", "params": {"columns": [{"slots": ["e", "m"]}, {"slots": ["k"]}]}},
         "objects": [{**VIZ, "id": "m", "slot": "m"}, T("lead", "up {{num ds.a 2025}}", slot="k"), T("lead", "b", slot="k")]}
    assert any("no title" in x for x in deck.richness(p))
    p["objects"].append(T("exhibit", "Debt", slot="e"))
    assert deck.richness(p) == []


def test_a_file_can_name_the_parts_of_a_whole(tmp_path, monkeypatch):
    import pytest

    head = "key,entity,metric,label,unit,period,value,statement,source_title,source_url,part_of,part,part_order\n"
    f = tmp_path / "v.csv"
    f.write_text(head + "fr,France,wind,Wind,TWh,2025,40,s,t,,power,Wind,0\nfr,France,gas,Gas,TWh,2025,30,s,t,,power,Gas,1\n")
    b = {"project": {"evidence": {}, "datasets": {}}}
    monkeypatch.setattr(deck, "_load", lambda pid: b)
    monkeypatch.setattr(deck.STORE, "save", lambda pid, x: None)
    deck.table("p", str(f))
    m = b["project"]["datasets"]["ds.fr.gas"]["measure"]
    assert m["bucket"] == {"order": 1, "label": "Gas"} and m["additive_parts_of"] == "fr.power"
    f.write_text(head + "fr,France,wind,Wind,TWh,2025,-4,s,t,,power,Wind,0\n")
    with pytest.raises(SystemExit):
        deck.table("p", str(f))
