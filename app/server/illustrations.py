"""Illustrations for slides: a small local search over a private picture library. No network, no model.

    deck.py art "debt crisis" [-k 5] [--used art:bankruptcy-rafiki] [--all]

The pictures (Storyset, free licence with credit) stay in the private library (FRR_STORYSET, default
frr-design-library/third-party/storyset). Storyset forbids automated downloading and passing the files on, so this program never
fetches them and the repository never holds them: people add files by hand, and index.json describes each one.
Only `core` pictures are offered: one drawing style, on topic, no figures drawn into them. --all also shows the reserve.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
from pathlib import Path

import icons

# what a planner may say, in the index's words
SAME = {"downturn": "recession decline", "recession": "decline falling insolvency", "gdp": "growth economy", "inflation": "currency money", "rates": "currency", "refinancing": "debt maturity deadline", "yield": "returns investment", "bond": "investment finance",
        "bonds": "investment finance", "stock": "investment chart", "equity": "investment returns", "loan": "lending debt", "loans": "lending debt", "mortgage": "mortgage house", "sovereign": "government fiscal debt", "fiscal": "tax fiscal", "budget": "tax calculator spending",
        "chip": "computing", "chips": "computing", "semiconductor": "computing", "semiconductors": "computing", "datacentre": "data centre", "datacenter": "data centre",
        "tariff": "trade barrier border", "tariffs": "trade barrier border", "export": "exports trade", "import": "imports trade", "jobs": "employment labour", "wages": "labour employment", "unemployment": "unemployment labour", "regulator": "compliance law regulation",
        "default": "default bankruptcy", "credit": "lending credit", "downgrade": "decline falling", "merger": "merger acquisition", "takeover": "acquisition merger", "hedge": "protection risk", "insurance": "insurance protection", "outlook": "outlook future", "forecast": "outlook future",
        "conclusion": "target results", "risks": "risk hidden", "agenda": "checklist schedule", "methodology": "process steps analysis", "sources": "library documents", "ageing": "household", "households": "household", "elections": "election vote"}


def root() -> Path:
    return Path(os.environ.get("FRR_STORYSET") or Path(__file__).resolve().parents[3] / "frr-design-library" / "third-party" / "storyset")


def index() -> list[dict]:
    f = root() / "index.json"
    return json.loads(f.read_text()) if f.exists() else []


def load(name: str) -> tuple[dict, bytes]:
    row = next((r for r in index() if r["key"] == f"art:{name}"), None)
    if not row:
        raise ValueError(f"art:{name}: not in the private illustration library ({root()})")
    body = (root() / row["file"]).read_bytes()
    if hashlib.sha256(body).hexdigest() != row["sha256"]:
        raise ValueError(f"art:{name}: the file differs from the index")
    return row, body


# words that say little about a picture: alone they are no match
WEAK = set("government country bank risk rising rise high low cost check before decide deciding new big change france french market company page report show data".split())


def stems(text: str) -> list[str]:
    return [icons._stem(w) for w in icons._words(text)]


def search(query: str, k: int = 5, used: list[str] | None = None, everything: bool = False) -> list[dict]:
    weak = {icons._stem(w) for w in WEAK}
    q = {w: 0.3 if w in weak else 1.0 for w in stems(query)}
    for w in re.findall(r"[a-z]+", query.lower()):
        for x in stems(SAME.get(w, "")):
            q.setdefault(x, 0.3 if x in weak else 0.6)
    rows = []
    for r in index():
        if r["use"] != "core" and not everything:
            continue
        name, tags, cat = set(stems(r["name"])), set(stems(" ".join(r["tags"]))), set(stems(r["category"]))
        hit = {w for w in q if w in name | tags | cat}
        if not hit or hit <= weak:
            continue
        score = sum(q[w] * (3 * (w in name) + 2 * (w in tags) + 0.4 * (w in cat)) for w in hit) - 4 * (r["key"] in (used or []))
        if score < 1:  # a shared category or a loose word alone is not a match
            continue
        rows.append({"key": r["key"], "name": r["name"], "category": r["category"], "fits": sorted(hit), "score": round(score, 2), "use": r["use"], "mood": r.get("mood", "neutral"), **({"currency": r["currency"]} if r.get("currency") else {}), "look": str(root() / r["file"]),
                     **({"note": f"has {r['baked']} drawn into it"} if r["baked"] else {}), **({"reserve_because": r["reason"]} if r["reason"] else {})})
    # the planner must look: words cannot tell whether a picture says the same thing as the page
    return sorted(rows, key=lambda x: (-x["score"], x["key"]))[:k]
