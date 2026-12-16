"""Deck workflow for the financial-slide-design Skill: from a research project to rendered, checked, editable slides.

The design model (the Skill) writes a storyboard and one plan per slide; this tool does everything mechanical around
those decisions, so no deck needs code of its own:

    python app/server/deck.py new      --title "…"                 a blank research project (prints its id)
    python app/server/deck.py eurostat <pid> --geos IT,FR,DE --metrics fiscal,maturity,yield_curve [--since 2015]
                                                                  Eurostat series (each value confirmed by a second request)
    python app/server/deck.py table    <pid> values.csv              figures from a user's file (a workbook exported to CSV): one
                                                                  dataset per entity and metric, every value an evidence record
                                                                  citing the file and its original source ("reported")
    python app/server/deck.py facts    <pid> facts.csv               text facts (ratings, outlooks): columns id, subject, text,
                                                                  statement, source_title, source_url, period, verification
                                                                  (verified | reported), verified_by; slides cite them as {{fact id}}
    python app/server/deck.py profile  <pid>                      what the evidence can support (datasets, periods, facts)
    python app/server/deck.py fact     <pid> --id ev.x.y --subject … --statement … --url … --title … --published 2026-05-04
                                          --excerpt "…" [--value 4.1 --unit "US$ bn" --period 2025]
                                                                  a sourced fact from a web page; the excerpt is looked
                                                                  for on the page (verified) or the fact is marked reported
    python app/server/deck.py identity <pid> --id teal-report --primary "#0F6E6E" [--type sans] [--base-language atlas] [--paper #FFFFFF]
                                                                  the deck's identity (one per project)
    python app/server/deck.py status   <pid>                      the six steps of a report and what is missing (process.py)
    python app/server/deck.py start    <pid> --part 1|2|3         the rules every deck needs (read all three before planning)
    python app/server/deck.py guide    <pid> <layout>             everything about one layout: limits, recipe, card, example
    python app/server/deck.py build    <pid> [--out DIR] [--only m01,m03]
                                                                  render every plan in plans/deck.json, contact sheet,
                                                                  report.json + report.md (slide QA, validation, missing
                                                                  assets, deck checks)
    python app/server/deck.py apply    <pid>                      apply the deck to the live project (editable slides in
                                                                  the app; saved as a new version of the project)

plans/deck.json: {"title": …, "slides": ["m01-cover", …], "storyboard": [{"slide": …, "role": …, "message": …, "cards": […],
"assets": […]}]}. Plans are frr-design JSON with figure tokens (app/web/src/core/design/plans.ts).
Rendering needs the app server (default http://127.0.0.1:8791) and Chrome.
"""

from __future__ import annotations

import argparse
import hashlib
import html
import json
import re
import subprocess
import sys
import tempfile
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

import httpx

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from projects import ProjectStore  # noqa: E402
import floor  # noqa: E402
import pick  # noqa: E402
import process  # noqa: E402
import reading  # noqa: E402
import review  # noqa: E402
import render_slides  # noqa: E402

STORE = ProjectStore(HERE / "projects")


def _load(pid: str) -> dict:
    return STORE.load(pid)


# ------------------------------------------------------------------ profile
def profile(pid: str) -> dict:
    p = _load(pid)["project"]
    rows = []
    for d in p["datasets"].values():
        obs = [o for o in d["observations"] if o.get("value") is not None]
        if not obs:
            continue
        rows.append({"id": d["id"], "entity": d.get("entity"), "geo": d.get("geo"), "metric": d.get("metric"), "unit": d.get("unit"),
                     "frequency": d.get("frequency"), "from": obs[0]["date"], "to": obs[-1]["date"], "n": len(obs), "last": obs[-1]["value"],
                     "parts_of": (d.get("measure") or {}).get("additive_parts_of")})
    metrics = Counter(r["metric"] for r in rows)
    facts = [{"id": e["id"], "statement": e.get("statement", "")[:140], "value": e.get("value"), "verification": e.get("verification")}
             for e in p["evidence"].values() if e.get("kind") in ("fact",) or e.get("retrieval", {}).get("method") == "web"]
    return {"project": pid, "title": p.get("title"), "identity": p.get("identity"), "datasets": len(rows),
            "metrics": dict(sorted(metrics.items())), "entities": sorted({r["entity"] for r in rows if r["entity"]}),
            "rows": sorted(rows, key=lambda r: (r["metric"] or "", r["geo"] or "")), "facts": facts}


def eurostat(pid: str, geos: list[str], metrics: list[str], since: str) -> dict:
    """Eurostat datasets through the app's own verified fetchers (agent.fetch_verified, agent.fetch_curve)."""
    import agent
    from evidence import CURVES, GROUPS, METRICS
    ms = [x for m in metrics for x in GROUPS.get(m, [m])]
    b = _load(pid)
    p, done, failed = b["project"], [], []
    for m in ms:
        try:
            if m in CURVES:
                parts = agent.fetch_curve(agent.http_get, m, "2023-01")
            elif m in METRICS:
                parts = [agent.fetch_verified(agent.http_get, m, g, since) for g in geos]
            else:
                raise ValueError("unknown metric")
        except Exception as e:  # noqa: BLE001
            failed.append(f"{m}: {e}")
            continue
        for x in parts:
            if x["dataset"]["observations"]:
                p["datasets"][x["dataset"]["id"]] = x["dataset"]; p["evidence"].update(x["evidence"]); done.append(x["dataset"]["id"])
    STORE.save(pid, b)
    return {"added": len(done), "failed": failed}


def table(pid: str, path: str) -> dict:
    """Values from a CSV with columns key, entity, metric, label, unit, period, value, statement, source_title, source_url
    [, file] [, part_of, part, part_order]. The last three say that a row is one part of a whole (part_of: the name of the
    whole, part: the part's name, part_order: 0, 1, 2…), so parts can be stacked, shared or shown as rings; every entity
    must bring the same parts. The figures are the file author's: each becomes evidence marked `reported` (not re-fetched), so slides cite
    the file and the original source."""
    import csv
    b = _load(pid)
    p, n, now = b["project"], 0, datetime.now(timezone.utc)
    for r in csv.DictReader(open(path, newline="", encoding="utf-8")):
        key, metric = r["key"].strip().lower(), r["metric"].strip().lower()
        did, eid = f"ds.{key}.{metric}", f"ev.file.{key}.{metric}.{r['period'].strip()}"
        v = float(r["value"])
        dec = len(r["value"].strip().split(".")[1]) if "." in r["value"] else 0
        p["evidence"][eid] = {"id": eid, "source_id": "src.file." + hashlib.sha1((r.get("file") or path).encode()).hexdigest()[:10], "kind": "metric_value",
                              "subject": r["entity"], "statement": r["statement"], "metric_id": metric, "value": v, "unit": r["unit"], "period": r["period"].strip(),
                              "locator": f"{Path(r.get('file') or path).name}: {r['entity']} / {r['label']}", "verification": "reported",
                              "verified_by": "user file (analyst figures, not re-fetched)", "verified_on": now.date().isoformat(),
                              "source_title": r["source_title"], "source_url": r["source_url"] or None,
                              "retrieval": {"method": "file", "query_url": r["source_url"] or None, "retrieved_at": now.isoformat(timespec="seconds"),
                                            "content_sha256": None, "series_key": None, "note": f"from {Path(r.get('file') or path).name}"}}
        d = p["datasets"].setdefault(did, {"id": did, "title": f"{r['entity']} · {r['label'].lower()}", "entity": r["entity"], "geo": key.upper(), "metric": metric,
                                           "unit": r["unit"], "measure": {"kind": "rate" if "%" in r["unit"] else "level", "of": None, "signed": True,
                                                                          "additive_parts_of": None, "scale": "interval"},
                                           "frequency": "annual", "origin": "file", "verification": "reported", "source_url": r["source_url"] or None,
                                           "source_note": f"{Path(r.get('file') or path).name} (analyst workbook; original sources linked per value)",
                                           "observations": [], "working": {}})
        d.update({"entity": r["entity"], "title": f"{r['entity']} · {r['label'].lower()}", "unit": r["unit"]})  # a re-import refreshes labels
        if (r.get("part_of") or "").strip():  # one part of a whole: additive within its entity
            if not (r.get("part") or "").strip() or not (r.get("part_order") or "").strip().isdigit():
                raise SystemExit(f"{did}: part_of needs part and part_order (0, 1, 2…)")
            if v < 0:
                raise SystemExit(f"{did}: a part of a whole cannot be negative")
            d["measure"] = {"kind": "part", "of": None, "signed": False, "additive_parts_of": f"{key}.{r['part_of'].strip()}", "scale": "interval",
                            "bucket": {"order": int(r["part_order"]), "label": r["part"].strip()}}
        d["decimals"] = max(d.get("decimals", 0), dec)
        d["observations"] = sorted([o for o in d["observations"] if o["date"] != r["period"].strip()] + [{"date": r["period"].strip(), "value": v, "status": "reported", "evidence_id": eid}], key=lambda o: o["date"])
        n += 1
    STORE.save(pid, b)
    return {"values": n, "datasets": len({k for k in p["datasets"] if k.startswith("ds.")})}


def facts(pid: str, path: str) -> dict:
    """Text facts from a CSV. `verification` must say who checked what: `verified` needs `verified_by` (for example an
    analyst's Bloomberg check); anything else is `reported`. Export asks to acknowledge every reported value shown."""
    import csv
    b = _load(pid)
    p, n, now = b["project"], 0, datetime.now(timezone.utc)
    for r in csv.DictReader(open(path, newline="", encoding="utf-8")):
        ver = (r.get("verification") or "reported").strip().lower()
        if ver == "verified" and not (r.get("verified_by") or "").strip():
            raise SystemExit(f"{r['id']}: 'verified' needs verified_by (who checked it, where)")
        ver = "verified" if ver == "verified" else "reported"
        p["evidence"][r["id"]] = {"id": r["id"], "source_id": "src.facts." + hashlib.sha1((r.get("source_title") or path).encode()).hexdigest()[:10], "kind": "fact",
                                  "subject": r["subject"], "statement": r.get("statement") or f"{r['subject']}: {r['text']}", "text": r["text"],
                                  "period": r.get("period") or None, "locator": r.get("source_title") or Path(path).name, "verification": ver,
                                  "verified_by": (r.get("verified_by") or "").strip() or "not independently verified", "verified_on": now.date().isoformat(),
                                  "source_title": r.get("source_title") or Path(path).name, "source_url": r.get("source_url") or None,
                                  "retrieval": {"method": "file", "query_url": r.get("source_url") or None, "retrieved_at": now.isoformat(timespec="seconds"),
                                                "content_sha256": None, "series_key": None, "note": f"from {Path(path).name}"}}
        n += 1
    STORE.save(pid, b)
    return {"facts": n}


# ------------------------------------------------------------------ facts
def _page_text(url: str) -> str:
    r = httpx.get(url, timeout=40, follow_redirects=True, headers={"User-Agent": "frr-workspace/0.3 (research-to-report prototype)"})
    r.raise_for_status()
    t = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", r.text, flags=re.S | re.I)
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", t)))


def excerpt_problem(excerpt: str, value: str | None) -> str | None:
    """A quotation must be long enough to mean something, and must hold the value it proves."""
    if len(re.findall(r"\w+", excerpt)) < 4 or not re.search(r"[^\W\d_]{3,}", excerpt):
        return "the excerpt is too short to prove anything: quote at least four words around the figure"
    if value is not None:
        digits = re.sub(r"(?<=\d)[ ,\u00a0\u202f](?=\d{3}\b)", "", excerpt)
        nums = {float(x.replace(",", ".")) for x in re.findall(r"\d+(?:[.,]\d+)?", digits)}
        if not any(abs(n - abs(float(value))) < 1e-9 for n in nums):
            return f"the excerpt does not contain {value}: quote the words that state it, in the same unit (record the figure as the page writes it)"
    return None


UNITS = {"€ billion": "€ bn", "eur bn": "€ bn", "eur billion": "€ bn", "€bn": "€ bn", "€ million": "€ m", "€m": "€ m", "€ trillion": "€ tn", "us$ billion": "US$ bn", "$ billion": "US$ bn", "percent": "%", "per cent": "%", "basis points": "bp"}


def add_fact(pid: str, a) -> dict:
    weak = excerpt_problem(a.excerpt, a.value)
    if weak:
        raise SystemExit(weak)
    b = _load(pid)
    p = b["project"]
    norm = lambda s: re.sub(r"[^a-z0-9.%$]+", " ", s.lower()).strip()  # noqa: E731
    try:
        found = norm(a.excerpt) in norm(_page_text(a.url))
        how = "frr-web-check (excerpt found on the page)" if found else "frr-web-check (excerpt NOT found: page changed or blocked)"
    except Exception as e:  # noqa: BLE001
        found, how = False, f"frr-web-check (page not readable: {type(e).__name__})"
    now = datetime.now(timezone.utc)
    e = {"id": a.id, "source_id": "src.web." + hashlib.sha1(a.url.encode()).hexdigest()[:10], "kind": "fact" if a.value is None else "metric_value",
         "subject": a.subject, "statement": a.statement, "excerpt": a.excerpt, "locator": f"{a.title} ({a.published})",
         "verification": "verified" if found else "reported", "verified_by": how, "verified_on": now.date().isoformat(),
         "source_title": a.title, "source_url": a.url,
         "retrieval": {"method": "web", "query_url": a.url, "retrieved_at": now.isoformat(timespec="seconds"), "content_sha256": None, "series_key": None,
                       "note": f"published {a.published}"}}
    if a.value is not None:
        e.update({"value": float(a.value) if "." in a.value else int(a.value), "unit": UNITS.get((a.unit or "").strip().lower(), a.unit), "period": a.period, "metric_id": a.id.split(".")[-2] if a.id.count(".") > 2 else a.id})
    if getattr(a, "rating", None):  # a rating action: drawn by the rating timeline (agency, action, symbol, outlook, date)
        if not (a.agency and a.action and a.date and re.fullmatch(r"\d{4}(-\d{2}){0,2}", a.date)):
            raise SystemExit("a rating action needs --agency, --action and --date (YYYY-MM-DD, or YYYY-MM when the day is not known)")
        e["rating"] = {"agency": a.agency, "action": a.action, "rating": a.rating, "outlook": a.outlook or None, "date": a.date}
    p["evidence"][a.id] = e
    STORE.save(pid, b)
    return {"id": a.id, "verification": e["verification"], "verified_by": how}


def vivid(hex_: str, target: float = 0.28) -> str:
    """Mirror of language.ts vividAt (charts.ts vivid at 0.28): same hue, saturation 0.85 (0.55 for red and purple hues), lightness solved for a relative
    luminance of about 0.28 (vivid, never fluorescent)."""
    r, g, b = (int(hex_[i:i + 2], 16) / 255 for i in (1, 3, 5))
    mx, mn = max(r, g, b), min(r, g, b)
    d = mx - mn
    h = 0.0
    if d:
        h = ((g - b) / d) % 6 if mx == r else (b - r) / d + 2 if mx == g else (r - g) / d + 4
    h = (h * 60 + 360) % 360
    s = 0.55 if h >= 290 or h < 40 else 0.85

    def rgb(l: float) -> list[float]:
        c = (1 - abs(2 * l - 1)) * s
        x = c * (1 - abs(((h / 60) % 2) - 1))
        m = l - c / 2
        R, G, B = (c, x, 0) if h < 60 else (x, c, 0) if h < 120 else (0, c, x) if h < 180 else (0, x, c) if h < 240 else (x, 0, c) if h < 300 else (c, 0, x)
        return [R + m, G + m, B + m]

    def lum(l: float) -> float:
        return sum(w * (v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4) for v, w in zip(rgb(l), (0.2126, 0.7152, 0.0722)))
    lo, hi = 0.12, 0.92
    for _ in range(30):
        mid = (lo + hi) / 2
        lo, hi = (mid, hi) if lum(mid) < target else (lo, mid)
    return "#" + "".join(f"{round(min(1, max(0, v)) * 255):02X}" for v in rgb((lo + hi) / 2))


def set_identity(pid: str, a) -> dict:
    b = _load(pid)
    idn = {"id": a.id, "base": a.lang_base, **({"primary": a.primary} if a.primary else {}), **({"type": a.type} if a.type else {}),
           **({"paper": a.paper} if a.paper else {}), **({"alert": a.alert} if a.alert else {}), **({"secondary": a.secondary} if a.secondary else {}), **({"name": a.name} if a.name else {})}
    b["project"]["identity"] = idn
    if a.primary:  # the chart families drawn from Design DNA (native charts, generic composites) follow the identity too
        mix = lambda c, t, k: "#" + "".join(f"{round(int(c[i:i + 2], 16) + (int(t[i:i + 2], 16) - int(c[i:i + 2], 16)) * k):02X}" for i in (1, 3, 5))  # noqa: E731
        P = a.primary.upper()
        # calibrated (STYLE-SPEC 2026-12-01): deep shade, vivid accent, electric focus, pale accent, light grey
        V = (a.secondary or vivid(P)).upper()
        D = mix(P, "#000000", 0.62)
        b["project"]["design_dna"] = {"font": "Inter", "ink": D, "accent": a.alert or V, "muted": "#5C5C5C", "rule": "#141414",
                                      "series": [D, V, vivid(P, 0.1), mix(V, "#FFFFFF", 0.6), "#E3E5E8"]}
    STORE.save(pid, b)
    return idn


# ------------------------------------------------------------------ deck checks (flagged, never enforced: DK)
def signature(plan: dict) -> str:
    c = plan.get("composition", {})
    prm = c.get("params", {})
    cols = "+".join(f"{x['span']}{'t' if x.get('tint') else ''}" for x in prm.get("columns", []))
    return f"{c.get('kind')}:{cols}{':split' if prm.get('split') else ''}{':' + prm.get('art', '') if c.get('kind') == 'cover' else ''}"


# Visual families (router ids): what a reader sees as "the same kind of exhibit" across a deck.
FAMILY_NAMES = {"V01": "ring", "V02": "area shapes", "V03": "treemap", "V04": "stacked", "V05": "bars / ranking", "V06": "two-period",
                "V07": "time series", "V08": "small multiples", "V09": "table / matrix", "V10": "map", "V11": "diagram",
                "V14": "waterfall", "V15": "scatter", "V16": "range / distribution", "A1": "figure-led"}
COMMON = ("V05", "V09")  # the defaults a plan must justify
TECH_RE = re.compile(r"^T(0[1-9]|[1-7]\d|8[0-3]|84[ab]?)$")


def families(plan: dict) -> set[str]:
    """The visual families a slide shows (photographs and decoration do not count)."""
    out, comp = set(), plan.get("composition", {})
    prm = comp.get("params", {})
    if comp.get("kind") in ("cover", "agenda", "divider"):
        return out
    if prm.get("diagram"):
        out.add("V11")
    def tabular(o: dict) -> bool:  # a matrix of figures, flags or tiers reads as a table; a grid of text does not
        c = o.get("cell") or {}
        text = json.dumps([o.get("text"), o.get("items")])
        return o.get("kind") in ("kpi", "viz") or bool(c.get("flag") or c.get("chip") or c.get("logo")) or "{{" in text
    if (prm.get("matrix") or prm.get("matrices")) and any(tabular(o) for o in plan.get("objects", []) if o.get("cell")):
        out.add("V09")
    for o in plan.get("objects", []):
        k = o.get("kind")
        if k == "map":
            out.add("V10")
        if k != "viz":
            continue
        r, d = o.get("request") or {}, o.get("draw") or {}
        f, form = r.get("family"), d.get("form")
        if form in ("rankTable",):
            out.add("V09")
        elif form in ("benchList",) or f in ("bar", "dot", "lollipop"):
            out.add("V05")
        elif form == "delta" or f in ("dumbbell", "slope"):
            out.add("V06")
        elif f in ("pie", "doughnut"):
            out.add("V01")
        elif f == "area" or r.get("subtype") in ("stacked", "percent"):
            out.add("V04")
        elif f in ("line", "step", "combo", "yield_curve", "rating_timeline") or (f == "column" and r.get("intent") == "trend"):
            out.add("V07")
        elif f == "column":
            out.add("V05")
        elif f == "multiples":
            out.add("V08")
        elif f == "heatmap":
            out.add("V09")
        elif f == "waterfall":
            out.add("V14")
        elif f == "scatter":
            out.add("V15")
        elif f in ("range", "box", "histogram"):
            out.add("V16")
    if not out and any(o.get("kind") == "kpi" for o in plan.get("objects", [])) and comp.get("kind") != "cover":
        out.add("A1")
    return out


def variety_checks(plans: list[dict], storyboard: list[dict] | None = None) -> list[str]:
    """Technique ids per slide, a reason for every bar or table, and no family dominating the deck (DK)."""
    out, board = [], {s.get("slide"): s for s in (storyboard or [])}
    seen: dict[str, list[str]] = {}
    for p in plans:
        fams, sb = families(p), board.get(p["id"], {})
        if not fams:
            continue  # navigation, covers, statements
        techs = list(sb.get("techniques") or []) + list(p.get("techniques") or [])
        if not techs:
            out.append(f"{p['id']}: no technique ids (storyboard `techniques`, e.g. T14, T41): name what the slide borrows from the catalogue")
        bad = [t for t in techs if not TECH_RE.match(str(t))]
        if bad:
            out.append(f"{p['id']}: {', '.join(map(str, bad))} not technique ids (T01–T84b)")
        if fams & set(COMMON) and not (sb.get("choice") or p.get("choice")):
            out.append(f"{p['id']}: uses {' and '.join(FAMILY_NAMES[f] for f in sorted(fams & set(COMMON)))} without a `choice`: say why a more specific technique (slope, waterfall, range, ring, map, diagram…) would argue it less well")
        for f in fams:
            seen.setdefault(f, []).append(p["id"])
    for f, ids in sorted(seen.items(), key=lambda x: -len(x[1])):
        if len(ids) > 2:
            extra = [i for i in ids[2:] if not (board.get(i, {}).get("repeat") or next((p for p in plans if p["id"] == i), {}).get("repeat"))]
            if extra:
                out.append(f"{FAMILY_NAMES[f]} ({f}) on {len(ids)} slides ({', '.join(ids)}): more than twice; change {', '.join(extra)} or record `repeat` (analytically parallel pages) in the storyboard")
    evidence = [p for p in plans if families(p) - {"A1"}]
    distinct = set().union(*(families(p) for p in evidence)) - {"A1"} if evidence else set()
    if len(evidence) >= 3 and len(distinct) < 3:
        out.append(f"only {len(distinct)} visual families across {len(evidence)} evidence slides ({', '.join(FAMILY_NAMES[f] for f in sorted(distinct))}): use at least three")
    out.append("families: " + ", ".join(f"{FAMILY_NAMES[f]} ×{len(ids)}" for f, ids in sorted(seen.items(), key=lambda x: -len(x[1]))))
    return out


OPENERS = {"cover", "agenda", "agendalist", "divider", "contents", "statement", "section", "levers", "mapcover"}  # space is part of the design
NO_GATE = {"hexes", "funnel", "risers", "agendalist", "figures", "questions", "section", "wheel", "mapcover", "levers", "cover", "agenda", "divider", "contents", "statement"}
TOKENS = re.compile(r"\{\{\s*(?:num|change|gap|spread|ev|fact)\s+[^}]*\}\}")


def richness(plan: dict) -> list[str]:
    """What a page still lacks to be finished (LM-learning.md): the references never show a chart and a title alone."""
    kind = plan.get("composition", {}).get("kind")
    if kind in NO_GATE:
        return []
    obs, out = plan.get("objects", []), []
    viz = [o for o in obs if o.get("kind") in ("viz", "map")]
    cols = (plan["composition"].get("params") or {}).get("columns") or []
    texts = [o for o in obs if o.get("kind") == "text" and o.get("role") in ("lead", "body", "conclusion", "label", "standfirst")]
    kpis = [o for o in obs if o.get("kind") == "kpi"]
    def marked(o: dict) -> bool:
        d = o.get("draw") or {}
        return bool(o.get("mark") or d.get("flags") or d.get("phases") or (o.get("step") or {}).get("icon") or (o.get("spoke") or {}).get("icon")
                    or (o.get("cell") or {}).get("flag") or (o.get("cell") or {}).get("icon") or (o.get("node") or {}).get("icon") or o.get("anchor"))
    if viz and len(viz) < 2 and not kpis and len(texts) < 2:
        out.append("one exhibit and no second layer: add a panel of two to four claims, two or three figures, or a second exhibit")
    if viz and len(cols) < 2 and kind == "columns" and not kpis:
        out.append("a single column: give the exhibit a panel or a partner")
    if not any(marked(o) for o in obs):
        out.append("nothing is identified: add flags, icons or trend discs where they carry meaning")
    if viz and not any(TOKENS.search(json.dumps([o.get("text"), o.get("value"), o.get("items"), o.get("context")])) for o in texts + kpis):
        out.append("no figure is written beside the exhibit: state the two or three that prove the headline")
    # every chart says what it shows: a title of its own above it, and mini titles inside a chart of several rings
    if kind == "columns":
        for col in cols:
            seq = [o for sl in col.get("slots", []) for o in obs if o.get("slot") == sl]
            titled = False
            for o in seq:
                if o.get("kind") == "text" and o.get("role") in ("exhibit", "label"):
                    titled = True
                elif o.get("kind") in ("viz", "map"):
                    if not titled:
                        out.append(f"{o.get('id')}: no title above it saying what it shows")
                    titled = False
                    d, n = o.get("draw") or {}, len({str(x).split(".")[1] for x in (o.get("request") or {}).get("datasets", []) if str(x).count(".") > 1})
                    if d.get("form") == "gauge" and len(d.get("titles") or []) < n:
                        out.append(f"{o.get('id')}: each ring needs a mini title (`draw.titles`)")
    vals = [o.get("value") for o in kpis if o.get("value")]
    dup = {v for v in vals if vals.count(v) > 1}
    if dup:
        out.append(f"the same figure twice: {', '.join(sorted(dup))}")
    return out


def deck_checks(plans: list[dict], project: dict, storyboard: list[dict] | None = None) -> list[str]:
    out, sigs = [], [signature(p) for p in plans]
    for i in range(2, len(sigs)):
        if sigs[i] == sigs[i - 1] == sigs[i - 2]:
            out.append(f"{plans[i]['id']}: third slide in a row with the composition {sigs[i]} (vary it unless the pages are analytically parallel; say so in the storyboard)")
    panels = sum(1 for p in plans if p.get("composition", {}).get("kind") == "columns" and (p["composition"]["params"].get("columns") or [{}])[-1].get("tint"))
    if plans and panels / len(plans) > 0.45:
        out.append(f"{panels} of {len(plans)} slides end in a tinted commentary panel: the deck reads as one template; use other patterns where the content allows")
    def has_art(p):
        return any(o.get("kind") in ("image", "map") for o in p.get("objects", []))
    for p in (plans[:1] + plans[-1:]):
        if not has_art(p):
            out.append(f"{p['id']}: an opening or closing page without a photograph or map (S2, P5): add one or record why not")
    geos = {d["id"]: d.get("geo") for d in project["datasets"].values()}
    for p in plans:
        for o in p.get("objects", []):
            req = o.get("request") or {}
            ds = req.get("datasets", [])
            if o.get("kind") == "viz" and len(ds) >= 3 and all((geos.get(d) or "W") not in ("W", "EA") for d in ds) and (o.get("draw") or {}).get("form") in ("rankTable", "benchList") and not (o.get("draw") or {}).get("flags"):
                out.append(f"{p['id']}/{o['id']}: a ranked table of countries without flags (S1)")
    art = [(p["id"], o["asset"]) for p in plans for o in p.get("objects", []) if o.get("kind") == "image" and str(o.get("asset", "")).startswith("art:")]
    if art:
        import illustrations  # noqa: PLC0415
        rows = {r["key"]: r for r in illustrations.index()}
        for pid_, key in art:
            if rows.get(key, {}).get("use") != "core":
                out.append(f"{pid_}: {key} is not a core picture ({rows.get(key, {}).get('reason') or 'not in the library'})")
            if next(p for p in plans if p["id"] == pid_).get("tone") == "dark":
                out.append(f"{pid_}: an illustration on a dark page loses its dark clothes; use a light page or an icon")
        if any(n > 1 for n in Counter(k for _, k in art).values()):
            out.append("the same illustration is used twice")
        if len({p for p, _ in art}) > max(2, len(plans) // 3):
            out.append(f"illustrations on {len({p for p, _ in art})} of {len(plans)} slides: keep them to covers, dividers, closings and concept pages")
    langs = {p.get("language") for p in plans}
    if len(langs) > 1:
        out.append(f"plans name {len(langs)} languages ({', '.join(map(str, langs))}): one identity per deck (set it with `deck.py identity`, omit `language` in plans)")
    kinds = Counter(o.get("request", {}).get("family") or o.get("kind") for p in plans for o in p.get("objects", []) if o.get("kind") in ("viz", "map", "image"))
    out.append("visual mix: " + ", ".join(f"{k} {n}" for k, n in kinds.most_common()))
    out.append("compositions: " + ", ".join(f"{k} ×{n}" for k, n in Counter(sigs).most_common()))
    return out + variety_checks(plans, storyboard)


# ------------------------------------------------------------------ reference retrieval (private library)
def library_root() -> Path:
    """The private design library (reference slides, the technique catalogue); never part of this repository."""
    import os  # noqa: PLC0415
    return Path(os.environ.get("FRR_DESIGN_LIBRARY") or HERE.parents[2] / "frr-design-library")


def _viewable(f: Path, lib: Path) -> Path:
    """A PNG copy of a .webp reference in the library's cache (macOS sips), so an image viewer can open it."""
    import shutil  # noqa: PLC0415
    if f.suffix.lower() != ".webp" or not shutil.which("sips"):
        return f
    png = lib / "cache" / "refs-png" / f"{f.stem}.png"
    if not png.exists():
        png.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(["sips", "-s", "format", "png", str(f), "--out", str(png)], capture_output=True, timeout=60)
    return png if png.exists() else f


def references(ids: list[str]) -> dict:
    """For each technique id: its name, the catalogue's reference note, and the reference images on disk to LOOK AT
    before planning and to compare the render against afterwards (user-refs uNN, library pages <doc>:<slide>, and the
    calibration comparisons). Missing images are reported, never invented."""
    lib = library_root()
    cats = sorted((lib / "reports").glob("DESIGN-TECHNIQUE-CATALOG-*.md"))
    if not cats:
        raise SystemExit(f"no technique catalogue in {lib / 'reports'} (set FRR_DESIGN_LIBRARY)")
    body = cats[-1].read_text()
    blocks = {m.group(1): m for m in re.finditer(r"\*\*(T\d+[ab]?) · (.*?)\*\*(.*?)(?=\n\*\*T\d+[ab]? · |\n## |\Z)", body, re.S)}
    user = sorted((lib / "user-refs").glob("*/u*.*"))
    pages = {p.stem: p for p in (lib / "renders").glob("**/*-s*.png")}
    calib = sorted((lib / "renders").glob("calibration-*/compare-*.png"))
    out = {}
    for t in ids:
        m = blocks.get(t)
        if not m:
            out[t] = {"error": "not a technique id in the catalogue"}
            continue
        ref = re.search(r"\*\*Reference:\*\*(.*?)(?=\n- \*\*|\n\*\*|\Z)", m.group(3), re.S)
        note = " ".join((ref.group(1) if ref else "").split())
        us = sorted(set(re.findall(r"\bu(\d{2})\b", note)))
        libs = sorted(set(re.findall(r"\b([0-9a-f]{10}):(\d+)", note)))
        files = [str(_viewable(f, lib)) for u in us for f in user if f.stem == f"u{u}"]
        missing = [f"{h}:{n}" for h, n in libs if f"{h}-s{n}" not in pages]
        files += [str(pages[f"{h}-s{n}"]) for h, n in libs if f"{h}-s{n}" in pages]
        out[t] = {"name": m.group(2).rstrip(":").strip(), "note": note[:400], "images": files, "library_pages_not_rendered": missing,
                  "no_example": "no example seen" in note.lower() or "no exact example" in note.lower()}
    out["calibration"] = [str(c) for c in calib]
    return out


# ------------------------------------------------------------------ build and apply
def _deck(pid: str) -> tuple[dict, list[dict]]:
    folder = STORE.root / pid / "plans"
    deck = json.loads((folder / "deck.json").read_text())
    return deck, [json.loads((folder / f"{n}.json").read_text()) for n in deck["slides"]]


def sheet(out: Path, names: list[str], cols: int = 3, w: int = 620) -> Path:
    cells = "".join(f'<div style="display:inline-block;margin:6px;vertical-align:top"><img src="{n}.png" width="{w}"><div style="color:#ddd;font:13px Inter,sans-serif;padding:2px 0">{n}</div></div>' for n in names)
    (out / "sheet.html").write_text(f'<html><body style="margin:0;background:#2b2b2b;width:{cols * (w + 12) + 12}px">{cells}</body></html>')
    h = -(-len(names) // cols) * (round(w * 9 / 16) + 30) + 20
    with tempfile.TemporaryDirectory() as prof:
        subprocess.run([render_slides.CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", f"--user-data-dir={prof}",
                        f"--window-size={cols * (w + 12) + 12},{h}", f"--screenshot={out / 'overview.png'}", f"file://{out / 'sheet.html'}"], capture_output=True, timeout=120)
    return out / "overview.png"


def build(pid: str, out: Path, base: str, only: list[str] | None = None) -> dict:
    deck, plans = _deck(pid)
    project = _load(pid)["project"]
    out.mkdir(parents=True, exist_ok=True)
    slides = []
    for p in plans:
        if only and p["id"] not in only:
            continue
        r = render_slides.render(base, pid, f"plan:{p['id']}:{[q['id'] for q in plans].index(p['id']) + 1}", out)
        errs = [q for q in r.get("qa", []) if q.startswith("error")]
        slides.append({"slide": p["id"], "error": r.get("error"), "qa_errors": errs, "qa_warnings": [q for q in r.get("qa", []) if not q.startswith("error")],
                       "assets_missing": r.get("assetsMissing", []), "not_finished": richness(p) + [f"empty space: {q.split(':', 2)[-1].strip()}" for q in r.get("qa", [])
                       if "unused_space" in q and p.get("composition", {}).get("kind") not in OPENERS]})
    names = [s["slide"] for s in slides if not s["error"]]
    if names:
        sheet(out, names)
    unread = reading.unread(STORE.root / pid, plans)
    report = {"project": pid, "unread": unread, "title": deck.get("title"), "identity": project.get("identity"), "slides": slides, "deck": deck_checks(plans, project, deck.get("storyboard"))}
    (out / "report.json").write_text(json.dumps(report, indent=1, ensure_ascii=False))
    md = [f"# {deck.get('title', pid)}: build report", "", "| Slide | Result | QA warnings |", "|---|---|---|"]
    for s in slides:
        res = s["error"] or ("; ".join(s["qa_errors"]) if s["qa_errors"] else "ok") + (f"; assets missing: {s['assets_missing']}" if s["assets_missing"] else "") + (f"; NOT FINISHED: {'; '.join(s['not_finished'])}" if s["not_finished"] and not s["error"] else "")
        md.append(f"| {s['slide']} | {res} | {len(s['qa_warnings'])} |")
    if unread:
        md += ["", "## Not read yet (apply refuses)", *[f"- {x}" for x in unread]]
    md += ["", "## Deck checks (flagged, not enforced)", *[f"- {x}" for x in report["deck"]]]
    (out / "report.md").write_text("\n".join(md) + "\n")
    f = STORE.root / pid / "built.json"  # what each plan looked like when it was last rendered, for `apply`
    built = json.loads(f.read_text()) if f.exists() else {}
    by = {p["id"]: p for p in plans}
    built.update({s["slide"]: {"plan": plan_digest(by[s["slide"]], project), "error": s["error"], "qa_errors": s["qa_errors"], "not_finished": s["not_finished"], "assets_missing": s["assets_missing"]} for s in slides})
    f.write_text(json.dumps(built, indent=1, ensure_ascii=False))
    return report


def choices(pid: str) -> dict:
    """All drawn versions on one sheet, a row per page, so the person can choose the set."""
    folder, out = STORE.root / pid, STORE.root / pid / "variants"
    rows = []
    for page, vs in sorted(process.read(folder / "variants.json").items()):
        ok = [v["plan"] for v in vs if not v["error"] and not v["qa_errors"] and (out / f"{v['plan']}.png").exists()]
        if ok:
            rows.append((page, ok))
    if not rows:
        raise SystemExit("nothing drawn yet: deck.py variants <pid> <page>")
    w, most = 560, max(len(v) for _, v in rows)
    cell = lambda v: f'<div style="display:inline-block;margin:6px;vertical-align:top"><div style="color:#fff;font:bold 26px sans-serif;padding:4px 0">{html.escape(v.split(".")[0])} {v.split(".")[-1].upper()}</div><img src="{v}.png" width="{w}"></div>'  # noqa: E731
    (out / "choices.html").write_text(f'<html><body style="margin:0;background:#2b2b2b;width:{most * (w + 12) + 12}px">' + "".join(f'<div style="white-space:nowrap">{"".join(map(cell, v))}</div>' for _, v in rows) + "</body></html>")
    with tempfile.TemporaryDirectory() as prof:
        subprocess.run([render_slides.CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", f"--user-data-dir={prof}",
                        f"--window-size={most * (w + 12) + 12},{len(rows) * (round(w * 9 / 16) + 56) + 20}", f"--screenshot={out / 'choices.png'}", f"file://{out / 'choices.html'}"], capture_output=True, timeout=120)
    return {"show_the_user": str(out / "choices.png"), "pages": {p: [x.split(".")[-1].upper() for x in v] for p, v in rows}, "then": "deck.py pick <pid> p1=a p2=b --by \"name\" (their answer, never yours)"}


def variants(pid: str, page: str, base: str) -> dict:
    """Draw every plans/<page>.<letter>.json and put them side by side: look, then copy the best to plans/<page>.json."""
    folder, out = STORE.root / pid, STORE.root / pid / "variants"
    out.mkdir(exist_ok=True)
    rows = []
    for f in sorted((folder / "plans").glob(f"{page}.?.json")):
        p = json.loads(f.read_text())
        r = render_slides.render(base, pid, f"plan:{f.stem}:1", out)
        rows.append({"plan": f.stem, "layout": p.get("layout"), "error": r.get("error"), "qa_errors": [q for q in r.get("qa", []) if q.startswith("error")]})
    ok = [x["plan"] for x in rows if not x["error"]]
    if ok:
        sheet(out, ok, 2, 760)
        (out / "overview.png").replace(out / f"compare-{page}.png")
    f = folder / "variants.json"
    f.write_text(json.dumps({**process.read(f), page: rows}, indent=1))
    return {"look_at": str(out / f"compare-{page}.png"), "versions": rows}


def plan_digest(plan: dict, project: dict) -> str:
    """A page and the data behind it: either one changing means it must be drawn again."""
    return reading.digest(json.dumps([plan, process.values(project, plan)], sort_keys=True))


def blockers(pid: str, plans: list[dict], whole: bool = True) -> list[str]:
    """Why a deck may not be delivered: a step not done, unread guidance, pages not rendered since they changed, errors, unfinished pages."""
    if not whole:
        return page_blockers(pid, plans)
    return [f"{s['step']}: {m}" for s in process.steps(STORE.root / pid, _load(pid)["project"], plans, page_blockers(pid, plans)) for m in s["missing"]]


def page_blockers(pid: str, plans: list[dict]) -> list[str]:
    f = STORE.root / pid / "built.json"
    built, out = (json.loads(f.read_text()) if f.exists() else {}), reading.unread(STORE.root / pid, plans) + [f"design floor: {x}" for x in floor.check(plans, STORE.root / pid) + pick.missing(STORE.root / pid, plans)]
    project = _load(pid)["project"]
    out += reasoning(pid, plans)
    for p in plans:
        b = built.get(p["id"])
        if not b or b["plan"] != plan_digest(p, project):
            out.append(f"{p['id']}: not rendered since the plan or its data changed: deck.py build")
            continue
        if not floor.is_open(p):
            out += review.missing(STORE.root / pid, p["id"], b["plan"])
        out += [f"{p['id']}: {x}" for x in [b["error"], *b["qa_errors"], *[f"NOT FINISHED: {x}" for x in b["not_finished"]], *[f"asset missing: {x}" for x in b["assets_missing"]]] if x]
    return out


def reasoning(pid: str, plans: list[dict]) -> list[str]:
    """Faults in what the pages' claims assert (analysis.py): never accepted away, only fixed."""
    import analysis  # noqa: PLC0415
    return [f"{p['page']}: reasoning ({p['kind']}): {p['detail']}" for p in analysis.check_plans(_load(pid)["project"], plans)]


def apply(pid: str, base: str, accept: str = "") -> dict:
    deck, plans = _deck(pid)
    wrong = reasoning(pid, plans)
    if wrong:
        return {"error": "not applied: a claim on a page contradicts its evidence (this cannot be accepted)", "fix_first": wrong}
    stop = blockers(pid, plans)
    if stop and not accept.strip():
        return {"error": "not applied", "fix_first": stop, "or": "deck.py apply <pid> --accept \"why\" (only when the user agreed)"}
    if stop:
        (STORE.root / pid / "accepted.json").write_text(json.dumps({"reason": accept, "open": stop}, indent=1, ensure_ascii=False))
    url = f"{base}/?render=1&project={pid}&plans={','.join(deck['slides'])}&apply=1"
    with tempfile.TemporaryDirectory() as prof:
        dom = render_slides.chrome(["--dump-dom"], url, prof)
    m = re.search(r'<pre id="render"[^>]*>(.*?)</pre>', dom, re.S)
    return json.loads(html.unescape(m.group(1))) if m else {"error": "the page did not finish"}


def main(argv: list[str]):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--base", default="http://127.0.0.1:8791")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("new").add_argument("--title", required=True)
    e = sub.add_parser("eurostat")
    e.add_argument("pid"); e.add_argument("--geos", required=True); e.add_argument("--metrics", default="fiscal"); e.add_argument("--since", default="2015")
    t = sub.add_parser("table"); t.add_argument("pid"); t.add_argument("csv")
    fx = sub.add_parser("facts"); fx.add_argument("pid"); fx.add_argument("csv")
    sub.add_parser("profile").add_argument("pid")
    f = sub.add_parser("fact")
    f.add_argument("pid")
    for k in ("id", "subject", "statement", "url", "title", "published", "excerpt"):
        f.add_argument(f"--{k}", required=True)
    for k in ("value", "unit", "period", "rating", "agency", "action", "outlook", "date"):
        f.add_argument(f"--{k}")
    i = sub.add_parser("identity")
    i.add_argument("pid")
    i.add_argument("--id", required=True)
    for k in ("primary", "secondary", "type", "paper", "alert", "name"):
        i.add_argument(f"--{k}")
    i.add_argument("--base-language", dest="lang_base", default="atlas", help="frame and type sizes to start from: atlas, burgundy, institutional")
    ly = sub.add_parser("layouts", help="layouts that fit a claim (local catalogue; see layouts.py)")
    ly.add_argument("claim")
    ly.add_argument("--items", type=int)
    ly.add_argument("--data", default="none", help="none, values, two dates, parts, parts over time, time series, one series, values and places")
    ly.add_argument("--used", default="", help="layout ids already used in this deck, comma separated")
    ly.add_argument("--photo", action="store_true")
    ly.add_argument("-k", type=int, default=4)
    ar = sub.add_parser("art", help="find an illustration (private local library; see illustrations.py)")
    ar.add_argument("query"); ar.add_argument("-k", type=int, default=5); ar.add_argument("--used", default=""); ar.add_argument("--all", action="store_true")
    lg = sub.add_parser("logo", help="company logos (see logos.py)").add_subparsers(dest="what", required=True)
    lf = lg.add_parser("find"); lf.add_argument("company"); lf.add_argument("-k", type=int, default=3)
    la = lg.add_parser("add"); la.add_argument("company"); la.add_argument("file"); la.add_argument("--source", required=True); la.add_argument("--holes", action="store_true")
    ic = sub.add_parser("icons", help="find icons for a concept (local index; see icons.py)")
    ic.add_argument("query")
    ic.add_argument("-k", type=int, default=6)
    ic.add_argument("--set", dest="icon_set", choices=["ph", "lucide"])
    ic.add_argument("--weight")
    r_ = sub.add_parser("refs", help="reference images for technique ids (private library): look at them before planning")
    r_.add_argument("ids", nargs="+")
    b = sub.add_parser("build")
    b.add_argument("pid")
    b.add_argument("--out", default="")
    b.add_argument("--only", default="")
    sub.add_parser("status", help="the step a report is at and what is missing").add_argument("pid")
    av = sub.add_parser("approve"); av.add_argument("pid"); av.add_argument("what", choices=["brief", "story", "pages"]); av.add_argument("--by", required=True)
    im = sub.add_parser("impact", help="which pages a change touches"); im.add_argument("pid"); im.add_argument("what")
    sub.add_parser("choices", help="every version of every page on one sheet, for the person to choose").add_argument("pid")
    pk = sub.add_parser("pick", help="record the person's choice"); pk.add_argument("pid"); pk.add_argument("choice", nargs="+"); pk.add_argument("--by", required=True)
    rv = sub.add_parser("review", help="record a fresh look at a drawn page"); rv.add_argument("pid"); rv.add_argument("page"); rv.add_argument("--by", required=True); rv.add_argument("--score", type=float, required=True); rv.add_argument("--first", required=True); rv.add_argument("--proves", choices=["yes", "no"], required=True); rv.add_argument("--faults", default="")
    va = sub.add_parser("variants", help="draw the versions of a page side by side"); va.add_argument("pid"); va.add_argument("page")
    ap_ = sub.add_parser("apply"); ap_.add_argument("pid"); ap_.add_argument("--accept", default="", help="why open findings are acceptable (the user agreed)")
    st = sub.add_parser("start", help="the rules every deck needs, in three parts"); st.add_argument("pid"); st.add_argument("--part", type=int, choices=[1, 2, 3], required=True)
    gu = sub.add_parser("guide", help="everything about one layout"); gu.add_argument("pid"); gu.add_argument("layout")
    a = ap.parse_args(argv)
    if a.cmd in ("start", "guide"):
        _load(a.pid)
        name, text = (f"start-{a.part}", reading.part(a.part)) if a.cmd == "start" else (a.layout, reading.guide(a.layout))
        print(text)
        reading.record(STORE.root / a.pid, name, text)
        return
    if getattr(a, "pid", None) and (STORE.root / a.pid).is_dir():  # when each step ran: the record of how a report was made
        with (STORE.root / a.pid / "run-log.jsonl").open("a") as log:
            log.write(json.dumps({"at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "cmd": a.cmd}) + "\n")
    if a.cmd in ("status", "impact", "approve"):
        folder, has = STORE.root / a.pid, (STORE.root / a.pid / "plans/deck.json").exists()
        d = process.read(folder / "plans/deck.json")
        plans = [p for p in (process.read(folder / f"plans/{n}.json") for n in d.get("slides") or []) if p]
        if a.cmd == "status":
            rows = process.steps(folder, _load(a.pid)["project"], plans, page_blockers(a.pid, plans) if has else ["nothing built yet"])
            r = {"now": next((s["step"] for s in rows if s["missing"]), "done"), "steps": rows}
        else:
            r = process.impact(folder, plans, a.what) if a.cmd == "impact" else process.approve(folder, a.what, a.by)
    elif a.cmd == "new":
        r = {"project": STORE.create("blank", a.title)["project"]["id"]}
    elif a.cmd == "eurostat":
        r = eurostat(a.pid, [g.strip().upper() for g in a.geos.split(",")], [m.strip() for m in a.metrics.split(",")], a.since)
    elif a.cmd == "table":
        r = table(a.pid, a.csv)
    elif a.cmd == "facts":
        r = facts(a.pid, a.csv)
    elif a.cmd == "profile":
        r = profile(a.pid)
    elif a.cmd == "fact":
        r = add_fact(a.pid, a)
    elif a.cmd == "identity":
        r = set_identity(a.pid, a)
    elif a.cmd == "layouts":
        import layouts  # noqa: PLC0415
        r = layouts.suggest(a.claim, a.items, a.data, [x for x in a.used.split(",") if x], a.k, a.photo)
    elif a.cmd == "art":
        import illustrations  # noqa: PLC0415
        r = illustrations.search(a.query, a.k, [x for x in a.used.split(",") if x], a.all) or {"none": "no picture fits: use no picture rather than a wrong one"}
    elif a.cmd == "choices":
        r = choices(a.pid)
    elif a.cmd == "pick":
        r = pick.pick(STORE.root / a.pid, a.choice, a.by)
    elif a.cmd == "review":
        b = process.read(STORE.root / a.pid / "built.json").get(a.page)
        if not b:
            raise SystemExit(f"{a.page} has not been built: deck.py build first")
        r = review.add(STORE.root / a.pid, a.page, b["plan"], a.by, a.score, a.first, a.proves == "yes", [x.strip() for x in a.faults.split(";") if x.strip()])
    elif a.cmd == "variants":
        r = variants(a.pid, a.page, a.base)
    elif a.cmd == "logo":
        import logos  # noqa: PLC0415
        r = (logos.find(a.company, a.k) or {"none": "no recorded logo: use the company's press kit with `deck.py logo add`"}) if a.what == "find" else logos.add(a.company, a.file, a.source, a.holes)
    elif a.cmd == "icons":
        import icons  # noqa: PLC0415
        r = icons.search(a.query, a.k, a.icon_set, a.weight)
    elif a.cmd == "refs":
        r = references(a.ids)
    elif a.cmd == "build":
        out = Path(a.out) if a.out else STORE.root / a.pid / "renders"
        r = build(a.pid, out, a.base, [x for x in a.only.split(",") if x] or None)
        r = {"out": str(out), "slides": [{k: s[k] for k in ("slide", "error", "qa_errors", "not_finished", "assets_missing")} for s in r["slides"]], "not_read": r["unread"],
             "look_at_every_page": [str(out / f"{s['slide']}.png") for s in r["slides"] if not s["error"]], "deck": r["deck"]}
    else:
        r = apply(a.pid, a.base, a.accept)
    print(json.dumps(r, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main(sys.argv[1:])
