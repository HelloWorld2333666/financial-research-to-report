"""The least a report may look like. A report below it is not delivered.

Why: pages drawn from habit (one chart and a side column) kept coming back, and
passed every check for errors. These rules look at how pages are designed, not at errors. Passing is the least, not proof of beauty.
"""
from __future__ import annotations

import json
from collections import Counter
from pathlib import Path

OPEN = {"cover", "divider", "contents", "section", "agenda", "agendalist", "closing"}
DENSE = {"opened", "panels", "heatTable", "staggered", "area", "radar", "gauge", "quadrant"}  # one drawing that already holds many parts
TRIES = 3
CONCEPT = {"questions", "hexes", "hub", "numbered", "process", "pyramid", "tree", "funnel", "risers", "levers"}


def is_open(p: dict) -> bool:
    return p.get("composition", {}).get("kind") in OPEN


def charts(p: dict) -> list[dict]:
    return [o for o in p.get("objects", []) if o.get("kind") in ("viz", "map")]


def plain_split(p: dict) -> bool:
    """One chart with a column of text or figures beside it: the habit page."""
    c = p.get("composition", {})
    cols = (c.get("params") or {}).get("columns") or []
    v = charts(p)
    return c.get("kind") == "columns" and len(cols) == 2 and len(v) <= 1 and not any((o.get("draw") or {}).get("form") in DENSE for o in v) and sum(rows(o) for o in v) < 8


def rows(o: dict) -> int:
    """How many places or names a chart shows."""
    if o.get("kind") == "map":
        return len((o.get("map") or {}).get("regions") or [])
    return len({x.split(".")[1] for x in (o.get("request") or {}).get("datasets", []) if x.count(".") > 1})


def skeleton(p: dict) -> str:
    """The outline a reader sees before any detail: where the columns fall."""
    cols = (p.get("composition", {}).get("params") or {}).get("columns") or []
    return "+".join("wide" if x.get("span", 0) >= 7 else "narrow" if x.get("span", 0) <= 4 else "half" for x in cols) if p.get("composition", {}).get("kind") == "columns" and len(cols) > 1 else ""


def shape(p: dict) -> str:
    c = p.get("composition", {})
    cols = (c.get("params") or {}).get("columns") or []
    return f"{c.get('kind')}:{'+'.join(str(x.get('span')) for x in cols)}:{p.get('tone', 'light')}:{'+'.join(sorted(str((o.get('draw') or {}).get('form') or (o.get('request') or {}).get('family') or o['kind']) for o in charts(p)))}"


def check(plans: list[dict], folder: Path | None = None) -> list[str]:
    body = [p for p in plans if not is_open(p)]
    if not body:
        return []
    out: list[str] = []
    few = max(1, len(body) // 5)
    plain = [p["id"] for p in body if plain_split(p)]
    if len(plain) > few:
        out.append(f"{', '.join(plain)}: one chart with a side column; at most {few} such page(s). Use two exhibits, a denser drawing, or at least eight rows")
    bare = [p["id"] for p in body if p.get("composition", {}).get("kind") in CONCEPT and not charts(p) and not any(o.get("kind") == "image" or (o.get("step") or {}).get("art") for o in p.get("objects", []))]
    if len(bare) > few:
        out.append(f"{', '.join(bare)}: concept pages with icons only look empty; at most {few}. Use a picture that does a job (`scene`, `path` with `step.art`), a photograph or data")
    for lay, n in Counter(p.get("layout") for p in body).items():
        if n > 1 and lay and not lay.startswith("other:"):
            out.append(f"layout {lay} is used {n} times")
    for s, n in Counter(shape(p) for p in body).items():
        if n > 1:
            out.append(f"{n} pages have the same build ({s})")
    bones = Counter(skeleton(p) for p in body if skeleton(p))
    for k, n in bones.items():
        if n > max(2, len(body) // 3):
            out.append(f"{n} pages have the same outline ({k}): seen small they look like one page; change where the weight sits")
    if len(body) >= 4 and len({shape(p).split(":")[0] for p in body}) < 2:
        out.append("every page is built from plain columns: use at least one other kind of page (map, figures, network, questions, path, roadmap…)")
    if folder is not None:
        for p in body:
            out += tried(p, folder)
    return out


def tried(p: dict, folder: Path) -> list[str]:
    """Three versions, at least one designed for this page rather than taken from the catalogue, seen side by side, one chosen.
    A layout compared with a reference is known to be drawable well; it is not thereby right for this message and data."""
    f = folder / "variants.json"
    v = (json.loads(f.read_text()) if f.exists() else {}).get(p["id"], [])
    names = {x["layout"] for x in v if not x.get("error")}
    if len(names) < TRIES:
        return [f"{p['id']}: {len(names)} layouts drawn; draw {TRIES} different ones first: plans/{p['id']}.a.json, .b, .c, then deck.py variants <pid> {p['id']}"]
    if not any(n.startswith("other:") for n in names):
        return [f"{p['id']}: no version was made for this page: draw one from its own message and data (`layout`: `other: <what it does>`), not from the catalogue"]
    if p.get("layout") not in names:
        return [f"{p['id']}: {p.get('layout')} is not one of the layouts compared ({', '.join(sorted(names))})"]
    return []
