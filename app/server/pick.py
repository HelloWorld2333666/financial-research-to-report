"""The person chooses the look: every version of every page on one sheet, then one version per page.

    deck.py choices <pid>                       one sheet: a row per page, its versions labelled A, B, C…
    deck.py pick <pid> p1=a p2=b … --by "name"  the person's choice; it becomes the page's plan

After a pick, errors may be corrected inside the chosen form (words, order, numbers). Changing the form needs a new pick.
"""
from __future__ import annotations

import json
import re
from datetime import datetime, timezone
from pathlib import Path

import floor


def read(folder: Path) -> dict:
    f = folder / "picks.json"
    return json.loads(f.read_text()) if f.exists() else {}


def pick(folder: Path, choices: list[str], by: str) -> dict:
    if not by.strip():
        raise ValueError("say who chose: --by")
    rows, plans = {}, folder / "plans"
    for c in choices:
        m = re.fullmatch(r"([A-Za-z0-9-]+)=([a-z])", c.strip().lower())
        src = m and plans / f"{m[1]}.{m[2]}.json"
        if not m or not src.exists():
            raise ValueError(f"{c}: write page=letter for a version that was drawn")
        rows[m[1]] = (m[2], json.loads(src.read_text()))
    out = read(folder)
    for page, (letter, p) in rows.items():  # nothing is written unless every choice is valid
        p["id"] = page
        (plans / f"{page}.json").write_text(json.dumps(p, indent=1, ensure_ascii=False))
        out[page] = {"choice": letter, "by": by.strip(), "at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "shape": floor.shape(p), "layout": p.get("layout")}
    (folder / "picks.json").write_text(json.dumps(out, indent=1, ensure_ascii=False))
    return out


def options(folder: Path) -> list[dict]:
    """The drawn, error-free versions of each page whose plan and picture both exist."""
    f, got, out = folder / "variants.json", read(folder), []
    for page, vs in sorted((json.loads(f.read_text()) if f.exists() else {}).items()):
        ok = [v for v in vs if not v["error"] and not v["qa_errors"] and (folder / f"variants/{v['plan']}.png").exists() and (folder / f"plans/{v['plan']}.json").exists()]
        if ok:
            out.append({"page": page, "claim": json.loads((folder / f"plans/{ok[0]['plan']}.json").read_text()).get("claim", ""), "picked": (got.get(page) or {}).get("choice"),
                        "versions": [{"letter": v["plan"].split(".")[-1], "name": v["plan"], "layout": v.get("layout")} for v in ok]})
    return out


def missing(folder: Path, plans: list[dict]) -> list[str]:
    got, out = read(folder), []
    none = [p["id"] for p in plans if not floor.is_open(p) and p["id"] not in got]
    if none:
        out.append(f"{', '.join(none)}: the person has not chosen a version: show deck.py choices and wait for the answer")
    out += [f"{p['id']}: its form changed after {got[p['id']]['by']} chose it: ask again" for p in plans if p["id"] in got and floor.shape(p) != got[p["id"]]["shape"]]
    return out
