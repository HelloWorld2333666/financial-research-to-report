"""Reading source files into located values (M2, 2026-12-15).

Excel (.xlsx) is read with the standard library only. Every cell keeps where it came from (sheet, cell), what was
written in it (the raw text or number), the formula if any, and the formula's cached result, so a value shown on a
page can be traced back to one cell and re-checked. Cell types handled: shared strings (``t="s"``), inline strings
(``t="inlineStr"``), formula strings (``t="str"``), numbers, booleans and errors. A value the reader cannot
interpret is returned with ``problem`` set, never guessed.

Separate from reading, ``facets`` records *how* a value was checked, one fact per kind of check, so "fetched twice"
is never mistaken for "independently confirmed":

- ``source_identity``: the document is what it claims to be (publisher, URL or file hash, date)
- ``excerpt_match``: the value or wording is found in the document at the stated place
- ``recomputed``: a derived value was recomputed from its inputs
- ``cross_source``: other sources agree; counted by original publisher, so two outlets repeating one filing count once
- ``human_review``: a person reviewed it (who and when)
"""

from __future__ import annotations

import io
import re
import zipfile
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta

NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
      "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
      "rel": "http://schemas.openxmlformats.org/package/2006/relationships"}
CELL_RE = re.compile(r"([A-Z]+)(\d+)")


class SourceError(ValueError):
    pass


def _text(node: ET.Element | None) -> str:
    """The text of a string item: plain <t>, or rich-text runs <r><t>, ignoring phonetic runs <rPh>."""
    if node is None:
        return ""
    t = node.find("m:t", NS)
    if t is not None:
        return t.text or ""
    return "".join((r.findtext("m:t", default="", namespaces=NS) or "") for r in node.findall("m:r", NS))


def _sheet_parts(z: zipfile.ZipFile) -> list[tuple[str, str]]:
    """(sheet name, part path) in workbook order."""
    wb = ET.fromstring(z.read("xl/workbook.xml"))
    rels = {r.get("Id"): r.get("Target") for r in ET.fromstring(z.read("xl/_rels/workbook.xml.rels")).findall("rel:Relationship", NS)}
    out = []
    for s in wb.findall("m:sheets/m:sheet", NS):
        target = rels.get(s.get(f"{{{NS['r']}}}id"), "")
        target = target.lstrip("/") if target.startswith("/") else "xl/" + target
        out.append((s.get("name"), target))
    return out


def _date_styles(z: zipfile.ZipFile) -> set[int]:
    """Indexes of cell styles that format numbers as dates (so a serial number can be read as a date)."""
    if "xl/styles.xml" not in z.namelist():
        return set()
    st = ET.fromstring(z.read("xl/styles.xml"))
    custom = {int(n.get("numFmtId")): n.get("formatCode", "") for n in st.findall("m:numFmts/m:numFmt", NS)}
    builtin_dates = set(range(14, 23)) | {45, 46, 47}
    out = set()
    for i, xf in enumerate(st.findall("m:cellXfs/m:xf", NS)):
        f = int(xf.get("numFmtId", "0"))
        code = custom.get(f, "")
        if f in builtin_dates or (code and re.search(r"(?<![\"\\])[dy]", re.sub(r"\[[^\]]*\]", "", code), re.I) and not re.search(r"[#0]", code)):
            out.add(i)
    return out


def read_xlsx(data: bytes, source_id: str = "") -> dict:
    """Every non-empty cell of every sheet, with its location, raw content, formula and cached value."""
    try:
        z = zipfile.ZipFile(io.BytesIO(data))
    except zipfile.BadZipFile as exc:
        raise SourceError("not an .xlsx file (not a zip archive); .xls files must be saved as .xlsx first") from exc
    if "xl/workbook.xml" not in z.namelist():
        raise SourceError("not an .xlsx workbook (no xl/workbook.xml)")
    shared = []
    if "xl/sharedStrings.xml" in z.namelist():
        shared = [_text(si) for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("m:si", NS)]
    dates = _date_styles(z)
    sheets, problems = [], []
    for name, part in _sheet_parts(z):
        if part not in z.namelist():
            problems.append(f"sheet {name}: part {part} is missing")
            continue
        cells = []
        for c in ET.fromstring(z.read(part)).iter(f"{{{NS['m']}}}c"):
            ref, t, s = c.get("r"), c.get("t", "n"), int(c.get("s", "0"))
            f = c.find("m:f", NS)
            v = c.findtext("m:v", namespaces=NS)
            cell = {"sheet": name, "cell": ref, "type": t, **({"formula": f.text or "(shared)"} if f is not None else {})}
            if t == "s":
                try:
                    cell["value"] = shared[int(v)]
                except (TypeError, ValueError, IndexError):
                    cell["problem"] = f"shared string index {v!r} not found"
            elif t == "inlineStr":
                cell["value"] = _text(c.find("m:is", NS))
            elif t in ("str",):
                cell["value"] = v or ""
            elif t == "b":
                cell["value"] = v == "1"
            elif t == "e":
                cell["value"], cell["problem"] = v, f"the cell holds an error ({v})"
            elif v is None:
                if f is None:
                    continue  # an empty, formatted cell
                cell["problem"] = "a formula with no cached result (the file was saved without calculating)"
            else:
                try:
                    num = float(v)
                except ValueError:
                    cell["problem"] = f"number expected, found {v!r}"
                else:
                    cell["value"] = int(num) if num.is_integer() and "." not in v and "E" not in v.upper() else num
                    if s in dates:
                        cell["date"] = (datetime(1899, 12, 30) + timedelta(days=num)).date().isoformat()
            if f is not None:
                cell["cached"] = cell.get("value")  # what Excel last computed; not re-evaluated here
            cells.append(cell)
        sheets.append({"name": name, "cells": cells})
    return {"source_id": source_id, "kind": "xlsx", "sheets": sheets, "problems": problems}


def locate(book: dict, sheet: str, cell: str) -> dict | None:
    for s in book["sheets"]:
        if s["name"] == sheet:
            return next((c for c in s["cells"] if c["cell"] == cell), None)
    return None


def table(book: dict, sheet: str) -> list[list]:
    """A sheet as rows of values (None where empty), for previewing and for matching labels to values."""
    s = next((x for x in book["sheets"] if x["name"] == sheet), None)
    if s is None:
        raise SourceError(f"no sheet {sheet!r}")
    grid: dict[tuple[int, int], object] = {}
    for c in s["cells"]:
        m = CELL_RE.fullmatch(c["cell"])
        col = 0
        for ch in m.group(1):
            col = col * 26 + ord(ch) - 64
        grid[(int(m.group(2)), col)] = c.get("value")
    if not grid:
        return []
    rows, cols = max(r for r, _ in grid), max(c for _, c in grid)
    return [[grid.get((r, c)) for c in range(1, cols + 1)] for r in range(1, rows + 1)]


NUM_RE = re.compile(r"""^\s*(?P<neg>[-−–(])?\s*(?P<cur>US\$|HK\$|RMB|CNY|EUR|USD|HKD|€|\$|£)?\s*(?P<num>\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*
    (?P<scale>bn|billion|m|mn|million|k|thousand|tn|trillion)?\s*(?P<pct>%|pp|bps|bp|x)?\s*\)?\s*$""", re.X | re.I)
SCALE = {"k": 1e3, "thousand": 1e3, "m": 1e6, "mn": 1e6, "million": 1e6, "bn": 1e9, "billion": 1e9, "tn": 1e12, "trillion": 1e12}


def parse_number(text: str) -> dict | None:
    """A number written as text ("73.6%", "US$1.5bn", "(12.4)", "1,234"): its value as written, its unit and scale words,
    kept apart. Anything else (ranges, footnote marks, two numbers, words) returns None: it is not guessed."""
    if not isinstance(text, str):
        return None
    m = NUM_RE.match(text.replace("\u00a0", " "))
    if not m:
        return None
    if text.strip().startswith("(") != text.strip().endswith(")"):
        return None
    v = float(m.group("num").replace(",", ""))
    if m.group("neg"):
        v = -v
    return {"value": v, "currency": m.group("cur"), "scale": (m.group("scale") or "").lower() or None, "unit": m.group("pct"), "text": text.strip()}


def evidence_from_cell(book: dict, sheet: str, cell: str, *, subject: str, metric: str, period: str, unit: str,
                       scale: float = 1.0, label: str = "") -> dict:
    """An evidence record for one cell: raw value, normalised value and how one became the other, kept apart."""
    c = locate(book, sheet, cell)
    if c is None:
        raise SourceError(f"{sheet}!{cell} is empty or does not exist")
    if c.get("problem"):
        raise SourceError(f"{sheet}!{cell}: {c['problem']}")
    raw = c.get("value")
    parsed = None
    if isinstance(raw, str):  # many workbooks keep figures as text ("73.6%"): read it, keep the text as the raw value
        parsed = parse_number(raw)
        if parsed is None:
            raise SourceError(f"{sheet}!{cell} holds text {raw!r} that is not a single number")
    elif not isinstance(raw, (int, float)) or isinstance(raw, bool):
        raise SourceError(f"{sheet}!{cell} holds {raw!r}, not a number")
    num = parsed["value"] if parsed else raw
    return {"subject": subject, "metric_id": metric, "period": period, "unit": unit,
            "raw": raw, "value": round(num * scale, 10),
            "normalisation": ("read from text" + (f" ({parsed['scale']} {parsed['unit'] or ''})".rstrip() if parsed and (parsed["scale"] or parsed["unit"]) else "") + "; " if parsed else "") + (f"× {scale}" if scale != 1 else "no scaling"),
            "locator": {"source": book.get("source_id"), "sheet": sheet, "cell": cell, **({"formula": c["formula"]} if "formula" in c else {})},
            "excerpt": f"{label} = {raw}" if label else str(raw),
            "verification": "reported",
            "facets": facets()}


def facets(**known) -> dict:
    """How a value was checked. Unknown is recorded as unknown, never as passed."""
    base = {k: {"status": "unknown"} for k in ("source_identity", "excerpt_match", "recomputed", "cross_source", "human_review")}
    for k, v in known.items():
        if k not in base:
            raise SourceError(f"unknown verification facet {k}")
        base[k] = v
    return base


def independent_sources(confirmations: list[dict]) -> int:
    """Agreeing sources counted by where the information first came from: a filing repeated by two outlets is one."""
    return len({(c.get("origin") or c.get("publisher") or c.get("url") or "").strip().lower() for c in confirmations if c.get("agrees")} - {""})


FIG_RE = re.compile(r"(?<![\w.])(?P<neg>[-−–])?(?P<cur>US\$|HK\$|RMB|CNY|EUR|€|\$|£)?(?P<num>\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)"
                    r"(?P<scale>\s?(?:bn|billion|mn|million|m|k|tn|trillion)\b)?(?P<pct>%|pp|bps|bp|x\b)?")


def candidates(book: dict) -> list[dict]:
    """Figures found inside text cells, each with its exact place (sheet, cell, characters), the words around it,
    the row label (first column) and the column header (first row). These are candidates: which metric, entity and
    period a figure is still has to be decided and reviewed; years, URLs and dates are skipped."""
    out = []
    skip_re = re.compile(r"https?://\S+|\b\d{4}-\d{2}(?:-\d{2})?\b|\b\d{1,2}/\d{1,2}/\d{2,4}\b|\b\d{1,2}\s(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\b", re.I)
    for s in book["sheets"]:
        grid = {c["cell"]: c for c in s["cells"]}
        # the header row: among the first rows, the one with the most short text labels (a title row often comes first)
        rows: dict[str, list] = {}
        for c in s["cells"]:
            rows.setdefault(CELL_RE.fullmatch(c["cell"]).group(2), []).append(c)
        top = sorted(rows, key=int)[:6]
        hrow = max(top, key=lambda r: (sum(1 for c in rows[r] if isinstance(c.get("value"), str) and 0 < len(c["value"]) <= 60), -int(r)), default="1")
        for c in s["cells"]:
            text = c.get("value")
            if not isinstance(text, str) or re.match(r"\s*https?://", text):
                continue
            m0 = CELL_RE.fullmatch(c["cell"])
            row_label = (grid.get(f"A{m0.group(2)}") or {}).get("value") if m0.group(1) != "A" else None
            header = (grid.get(f"{m0.group(1)}{hrow}") or {}).get("value") if int(m0.group(2)) > int(hrow) else None
            if int(m0.group(2)) <= int(hrow):
                continue  # titles and headers are labels, not data
            blocked = [x.span() for x in skip_re.finditer(text)]
            for m in FIG_RE.finditer(text):
                if any(a <= m.start() < b or a < m.end() <= b for a, b in blocked):
                    continue  # inside a link, a date or a day-month
                raw = m.group(0)
                v = float(m.group("num").replace(",", ""))
                if not (m.group("pct") or m.group("scale") or m.group("cur") or "." in m.group("num")) and 1900 <= v <= 2100:
                    continue  # a year
                if re.match(r"[\w/.-]*$", text[m.end():m.end() + 1] or " ") and text[m.end():m.end() + 1] in ("/", "-") and not m.group("pct"):
                    continue  # part of a date or an identifier
                out.append({"sheet": s["name"], "cell": c["cell"], "span": [m.start(), m.end()], "text": raw.strip(),
                            "value": -v if m.group("neg") else v, "unit": m.group("pct"), "scale": (m.group("scale") or "").strip() or None,
                            "currency": m.group("cur"), "context": text[max(0, m.start() - 60): m.end() + 60].replace("\n", " "),
                            "row_label": row_label, "header": header})
    return out


def _norm(s: str) -> str:
    s = s.replace("“", '"').replace("”", '"').replace("’", "'").replace("‘", "'").replace(" ", " ")
    return re.sub(r"\s+", " ", s).strip()


def html_text(raw: str) -> str:
    import html as _h
    raw = re.sub(r"(?is)<script.*?</script>|<style.*?</style>", " ", raw)
    return _norm(_h.unescape(re.sub(r"<[^>]+>", " ", raw)))


def check_record(record: dict, base) -> dict:
    """Check a research run's evidence against the saved source files: the excerpt must appear verbatim (spacing
    and quote marks aside) on the stated page; a derived value must recompute from its inputs; agreeing sources are
    counted by publisher. Fills ``facets`` per evidence item and returns a summary. Nothing is marked passed that was
    not checked here."""
    import hashlib
    import json as _json
    from pathlib import Path
    base = Path(base)
    pages: dict[str, list[str] | str] = {}
    books: dict[str, dict] = {}
    for sid, s in record["sources"].items():
        data = (base / s["file"]).read_bytes()
        s["identity_ok"] = hashlib.sha256(data).hexdigest() == s.get("sha256")
        if s.get("kind") == "xlsx":
            books[sid] = read_xlsx(data, sid)
            pages[sid] = ""
        else:
            pages[sid] = [_norm(p) for p in _json.loads((base / s["pages"]).read_text())] if s.get("pages") else html_text(data.decode("utf-8", "ignore"))
    out = {"evidence": 0, "excerpt_found": 0, "excerpt_missing": [], "recomputed": 0, "recompute_failed": [], "sources_ok": all(s["identity_ok"] for s in record["sources"].values())}
    for e in record["evidence"]:
        out["evidence"] += 1
        src, text = record["sources"][e["source"]], pages[e["source"]]
        if e["source"] in books:  # a workbook: the stated cell must hold the stated raw value
            loc = e.get("locator") or {}
            c = locate(books[e["source"]], loc.get("sheet", ""), loc.get("cell", ""))
            raw = e.get("raw")
            found = c is not None and (c.get("value") == raw or (isinstance(raw, (int, float)) and isinstance(c.get("value"), (int, float)) and abs(c["value"] - raw) <= 1e-9 * max(1, abs(raw))))
        else:
            hay = text[e["page"] - 1] if isinstance(text, list) and e.get("page") else (text if isinstance(text, str) else " ".join(text))
            found = _norm(e["excerpt"]) in hay
        f = facets(source_identity={"status": "passed" if src["identity_ok"] else "failed", "publisher": src["publisher"], "sha256": src["sha256"], "url": src["url"]},
                   excerpt_match={"status": "passed" if found else "failed", "page": e.get("page")})
        if found:
            out["excerpt_found"] += 1
        else:
            out["excerpt_missing"].append(e["id"])
        d = e.get("derived")
        if d:
            from frr.derive import evaluate  # noqa: PLC0415 (shared formula evaluator)
            got = evaluate(d["formula"], d["inputs"])
            want = d.get("reported", e["value"])
            ok = isinstance(want, (int, float)) and abs(got - want) <= 0.5 * 10 ** -max(0, len(str(want).split(".")[1]) if "." in str(want) else 0) + 1e-9
            f["recomputed"] = {"status": "passed" if ok else "failed", "formula": d["formula"], "got": round(got, 4), "stated": want}
            if ok:
                out["recomputed"] += 1
            else:
                out["recompute_failed"].append(e["id"])
        e["facets"] = f
    return out


def audit_labels(project: dict) -> dict:
    """What an existing project's "verified" labels actually covered. Older checks marked a value verified when its
    excerpt was found on a page, or when it was fetched twice from the same API; neither shows who first published it
    or that a second, independent source agrees. Returns honest facets per evidence item, and counts."""
    out = {"items": 0, "excerpt_only": [], "same_source_refetch": [], "secondary_host": [], "estimate_not_disclosure": []}
    for eid, e in project.get("evidence", {}).items():
        out["items"] += 1
        by = (e.get("verified_by") or "").lower()
        url = (e.get("source_url") or (e.get("retrieval") or {}).get("query_url") or "").lower()
        text = f"{e.get('statement') or ''} {e.get('excerpt') or ''}".lower()
        if "excerpt found" in by:
            out["excerpt_only"].append(eid)
        if "re-fetch" in by or "independent re-fetch" in by:
            out["same_source_refetch"].append(eid)
        subj = re.sub(r"[^a-z]", "", (e.get("subject") or "").lower())
        host = re.sub(r"^https?://(www\.)?", "", url).split("/")[0]
        if subj and host and subj[:6] not in host.replace(".", "") and not host.endswith((".europa.eu", ".gov", ".gouv.fr", "imf.org")):
            out["secondary_host"].append(eid)
        if re.search(r"according to a broker|estimate|analyst", text):
            out["estimate_not_disclosure"].append(eid)
    out["summary"] = {k: len(v) for k, v in out.items() if isinstance(v, list)}
    return out
