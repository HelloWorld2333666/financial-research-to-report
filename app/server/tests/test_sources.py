"""The .xlsx reader keeps each value's cell, raw content, formula and cached result (synthetic workbook, not real data)."""
import io
import sys
import zipfile
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import sources  # noqa: E402

M = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'
R = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'


def book(sheet_xml: str, shared: list[str] | None = None, styles: str | None = None) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("xl/workbook.xml", f'<workbook {M} {R}><sheets><sheet name="Ratios" sheetId="1" r:id="rId1"/></sheets></workbook>')
        z.writestr("xl/_rels/workbook.xml.rels", '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                   '<Relationship Id="rId1" Type="worksheet" Target="worksheets/sheet1.xml"/></Relationships>')
        z.writestr("xl/worksheets/sheet1.xml", f"<worksheet {M}><sheetData>{sheet_xml}</sheetData></worksheet>")
        if shared is not None:
            z.writestr("xl/sharedStrings.xml", f"<sst {M}>" + "".join(f"<si><t>{s}</t></si>" for s in shared) + "</sst>")
        if styles:
            z.writestr("xl/styles.xml", styles)
    return buf.getvalue()


SHEET = ('<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="inlineStr"><is><t>FY2025</t></is></c>'
         '<c r="C1" t="inlineStr"><is><r><t>Net </t></r><r><t>profit</t></r></is></c></row>'
         '<row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2"><v>1234.5</v></c><c r="C2"><f>B2*2</f><v>2469</v></c>'
         '<c r="D2" t="str"><f>A2&amp;"!"</f><v>Solvency!</v></c><c r="E2" t="e"><f>1/0</f><v>#DIV/0!</v></c>'
         '<c r="F2"><f>B2+1</f></c><c r="G2" t="b"><v>1</v></c><c r="H2" s="1"><v>46023</v></c></row>')
STYLES = (f'<styleSheet {M}><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>')


def test_every_cell_type_keeps_its_place_raw_formula_and_cache():
    b = sources.read_xlsx(book(SHEET, ["Metric", "Solvency"], STYLES), "wb1")
    get = lambda c: sources.locate(b, "Ratios", c)
    assert get("A1")["value"] == "Metric" and get("A1")["type"] == "s"
    assert get("B1")["value"] == "FY2025" and get("C1")["value"] == "Net profit"  # inline and rich inline strings
    assert get("B2")["value"] == 1234.5
    assert get("C2") == {"sheet": "Ratios", "cell": "C2", "type": "n", "formula": "B2*2", "value": 2469, "cached": 2469}
    assert get("D2")["value"] == "Solvency!" and get("D2")["formula"]
    assert get("E2")["problem"].startswith("the cell holds an error")
    assert "no cached result" in get("F2")["problem"]
    assert get("G2")["value"] is True and get("H2")["date"] == "2026-01-01"
    assert sources.table(b, "Ratios")[1][:3] == ["Solvency", 1234.5, 2469]


def test_evidence_keeps_raw_and_normalised_values_and_refuses_what_it_cannot_read():
    b = sources.read_xlsx(book(SHEET, ["Metric", "Solvency"]), "wb1")
    ev = sources.evidence_from_cell(b, "Ratios", "B2", subject="X Re", metric="net_profit", period="FY2025", unit="CNY bn", scale=0.001, label="Net profit (CNY m)")
    assert ev["raw"] == 1234.5 and ev["value"] == 1.2345 and ev["normalisation"] == "× 0.001"
    assert ev["locator"] == {"source": "wb1", "sheet": "Ratios", "cell": "B2"} and ev["verification"] == "reported"
    assert all(f["status"] == "unknown" for f in ev["facets"].values())  # nothing claimed as checked
    for cell in ("E2", "F2", "A2", "Z9"):
        with pytest.raises(sources.SourceError):
            sources.evidence_from_cell(b, "Ratios", cell, subject="X", metric="m", period="p", unit="u")


def test_bad_files_get_a_clear_message():
    with pytest.raises(sources.SourceError, match="not an .xlsx"):
        sources.read_xlsx(b"\xd0\xcf\x11\xe0 old xls")
    b = sources.read_xlsx(book('<row r="1"><c r="A1" t="s"><v>7</v></c></row>', ["only"]))
    assert "not found" in b["sheets"][0]["cells"][0]["problem"]


def test_independence_is_counted_by_original_source():
    same = [{"origin": "HKEX filing 2026-03-28", "publisher": "Outlet A", "agrees": True},
            {"origin": "HKEX filing 2026-03-28", "publisher": "Outlet B", "agrees": True},
            {"origin": "AM Best release", "agrees": True}, {"origin": "Rating note", "agrees": False}]
    assert sources.independent_sources(same) == 2
    assert sources.facets(recomputed={"status": "passed", "by": "derive"})["recomputed"]["status"] == "passed"
    with pytest.raises(sources.SourceError):
        sources.facets(twice_fetched={"status": "passed"})


def test_numbers_written_as_text_are_read_carefully():
    p = sources.parse_number
    assert p("73.6%")["value"] == 73.6 and p("73.6%")["unit"] == "%"
    assert p("US$1.5bn") == {"value": 1.5, "currency": "US$", "scale": "bn", "unit": None, "text": "US$1.5bn"}
    assert p("(12.4)")["value"] == -12.4 and p("−13.5%")["value"] == -13.5 and p("1,234.5")["value"] == 1234.5
    for bad in ("A+ / Stable", "10-20%", "73.6%¹", "2 of 11", "approx. 5", "(12.4", ""):
        assert p(bad) is None, bad
    b = sources.read_xlsx(book('<row r="1"><c r="A1" t="str"><v>US$1.5bn</v></c><c r="B1" t="inlineStr"><is><t>A+ / Stable</t></is></c></row>'))
    ev = sources.evidence_from_cell(b, "Ratios", "A1", subject="X", metric="m", period="p", unit="US$ bn")
    assert ev["raw"] == "US$1.5bn" and ev["value"] == 1.5 and ev["normalisation"].startswith("read from text")
    with pytest.raises(sources.SourceError, match="not a single number"):
        sources.evidence_from_cell(b, "Ratios", "B1", subject="X", metric="m", period="p", unit="u")


def test_figures_inside_text_cells_become_located_candidates():
    xml = ('<row r="1"><c r="A1" t="inlineStr"><is><t>Name</t></is></c><c r="B1" t="inlineStr"><is><t>Performance</t></is></c></row>'
           '<row r="2"><c r="A2" t="inlineStr"><is><t>X Re</t></is></c><c r="B2" t="str"><v>Net profit fell 13.5% in 2025 to US$1.2bn; '
           'filed 2026-03-28, see https://example.org/a/123</v></c></row>')
    c = sources.candidates(sources.read_xlsx(book(xml)))
    assert [(x["text"], x["value"], x["row_label"], x["header"]) for x in c] == [("13.5%", 13.5, "X Re", "Performance"), ("US$1.2bn", 1.2, "X Re", "Performance")]
    assert c[0]["span"] == [16, 21] and "Net profit fell" in c[0]["context"]


def test_check_record_confirms_excerpts_on_their_page_and_recomputes(tmp_path):
    import hashlib, json
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    import integrity  # noqa: F401 (puts the shared formula code on the path)
    (tmp_path / "doc.pdf").write_bytes(b"%PDF fake")
    (tmp_path / "doc.pages.json").write_text(json.dumps(["Title page", "Core capital 120 Minimum capital 80 Core ratio (%) 150 160"]))
    rec = {"sources": {"s1": {"file": "doc.pdf", "pages": "doc.pages.json", "publisher": "X Re", "url": "https://example.org/x.pdf",
                              "sha256": hashlib.sha256(b"%PDF fake").hexdigest()}},
           "evidence": [{"id": "a", "source": "s1", "page": 2, "excerpt": "Core ratio (%)  150 160", "value": 150,
                         "derived": {"formula": "c / m * 100", "inputs": {"c": 120, "m": 80}}},
                        {"id": "b", "source": "s1", "page": 1, "excerpt": "Core ratio (%) 150", "value": 150},
                        {"id": "c", "source": "s1", "page": 2, "excerpt": "Core ratio (%) 150", "value": 151, "derived": {"formula": "c / m * 100", "inputs": {"c": 120, "m": 80}}}]}
    s = sources.check_record(rec, tmp_path)
    assert s["excerpt_found"] == 2 and s["excerpt_missing"] == ["b"]  # right words, wrong page
    assert s["recomputed"] == 1 and s["recompute_failed"] == ["c"] and s["sources_ok"]
    assert rec["evidence"][0]["facets"]["cross_source"]["status"] == "unknown"  # not claimed
    rec["sources"]["s1"]["sha256"] = "0" * 64
    assert sources.check_record(rec, tmp_path)["sources_ok"] is False


def test_check_record_confirms_a_workbook_cell(tmp_path):
    import hashlib
    data = book('<row r="1"><c r="A1" t="inlineStr"><is><t>Group net income</t></is></c><c r="B1"><v>2100585460.91</v></c></row>')
    (tmp_path / "fs.xlsx").write_bytes(data)
    rec = {"sources": {"fs": {"file": "fs.xlsx", "kind": "xlsx", "publisher": "X", "url": "u", "sha256": hashlib.sha256(data).hexdigest()}},
           "evidence": [{"id": "a", "source": "fs", "locator": {"sheet": "Ratios", "cell": "B1"}, "raw": 2100585460.91, "excerpt": "Group net income", "value": 2100.6},
                        {"id": "b", "source": "fs", "locator": {"sheet": "Ratios", "cell": "B1"}, "raw": 2100.0, "excerpt": "x", "value": 2100.0}]}
    s = sources.check_record(rec, tmp_path)
    assert s["excerpt_found"] == 1 and s["excerpt_missing"] == ["b"]
