"""Icon search: find the right icon for a concept without reading a catalogue (a small local retrieval index).

    python app/server/icons.py build                     # once: index Phosphor (1,512) and Lucide (1,539) icons
    python app/server/icons.py search "rising interest costs" [-k 6] [--set ph|lucide] [--weight duotone]

The index holds each icon's name, its publisher's tags and categories (Phosphor's @phosphor-icons/core and Lucide's
tags.json, both from the pinned npm packages on jsDelivr), nothing else. Search is BM25 over three fields (name words
weigh most, then tags, then categories), after expanding the query with a finance and economics vocabulary written for
this project (debt → bank, money, coins…). It runs locally in milliseconds, costs no tokens beyond the few results, and
needs no model or paid service. Results are asset keys a plan can use as they are: "icon:ph-bank",
"icon:ph-chart-line-up--duotone", "icon:landmark".
"""
from __future__ import annotations

import argparse
import json
import math
import re
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import assets  # noqa: E402

INDEX = assets.ROOT / "icon-index.json"
PH_META = "https://cdn.jsdelivr.net/npm/@phosphor-icons/core@2.1.1/dist/index.mjs"
LUCIDE_TAGS = "https://cdn.jsdelivr.net/npm/lucide-static@0.460.0/tags.json"

# A concept vocabulary for financial and economic decks, mapped to the words icon publishers tag with. Our own list.
CONCEPTS: dict[str, list[str]] = {
    "debt": ["bank", "money", "coins", "credit", "loan", "scales"], "loan": ["bank", "money", "handshake", "coins"],
    "interest": ["percent", "coins", "money", "chart", "growth"], "rate": ["percent", "gauge", "chart"],
    "inflation": ["trend", "up", "price", "tag", "shopping", "cart", "thermometer"], "price": ["tag", "money", "currency"],
    "rating": ["star", "medal", "ranking", "seal", "award", "certificate"], "downgrade": ["trend", "down", "arrow", "warning"],
    "upgrade": ["trend", "up", "arrow", "star"], "sovereign": ["bank", "flag", "government", "building", "capitol"],
    "government": ["bank", "capitol", "building", "flag", "gavel"], "fiscal": ["wallet", "calculator", "receipt", "money"],
    "budget": ["wallet", "calculator", "receipt", "money"], "deficit": ["trend", "down", "minus", "wallet"],
    "surplus": ["trend", "up", "plus", "wallet"], "growth": ["chart", "line", "up", "trend", "plant", "sprout"],
    "gdp": ["chart", "factory", "growth", "globe"], "recession": ["trend", "down", "chart", "warning"],
    "yield": ["percent", "certificate", "chart", "line"], "bond": ["certificate", "file", "scroll", "percent"],
    "refinancing": ["arrows", "clockwise", "repeat", "cycle", "refresh"], "rollover": ["arrows", "clockwise", "repeat", "refresh"],
    "maturity": ["calendar", "hourglass", "clock", "timer"], "risk": ["warning", "shield", "alert", "lightning"],
    "liquidity": ["drop", "water", "coins"], "trade": ["boat", "ship", "package", "globe", "truck", "swap"],
    "export": ["boat", "ship", "package", "truck", "arrow"], "import": ["package", "boat", "truck", "arrow"],
    "shipping": ["boat", "ship", "anchor", "container", "truck"], "chokepoint": ["anchor", "map", "pin", "warning"],
    "route": ["path", "map", "navigation", "boat"], "energy": ["lightning", "gas", "pump", "battery", "plug", "sun"],
    "oil": ["drop", "gas", "pump", "barrel"], "gas": ["flame", "fire", "gas", "pump"], "conflict": ["sword", "shield", "warning", "fire"],
    "war": ["sword", "shield", "warning", "fire"], "sanctions": ["prohibit", "lock", "x", "warning"],
    "central": ["bank"], "policy": ["gavel", "scales", "bank", "file"], "currency": ["currency", "dollar", "euro", "money", "swap"],
    "fx": ["currency", "swap", "dollar", "euro"], "exchange": ["swap", "currency", "arrows"], "tourism": ["airplane", "suitcase", "camera"],
    "housing": ["house", "home", "building"], "property": ["house", "buildings", "key"], "employment": ["briefcase", "users", "user"],
    "jobs": ["briefcase", "users"], "labour": ["briefcase", "users", "hard", "hat"], "population": ["users", "people", "user"],
    "technology": ["cpu", "chip", "robot", "laptop"], "ai": ["robot", "brain", "cpu", "sparkle"], "climate": ["leaf", "thermometer", "cloud", "globe"],
    "health": ["heartbeat", "heart", "first", "aid"], "data": ["database", "chart", "bar", "table"], "verify": ["check", "shield", "seal"],
    "evidence": ["file", "magnifying", "glass", "check"], "date": ["calendar", "clock"], "election": ["check", "users", "flag", "box"],
    "politics": ["users", "flag", "capitol", "megaphone"], "regulation": ["gavel", "scales", "file", "shield"], "law": ["gavel", "scales"],
    "investment": ["chart", "pie", "trend", "up", "coins", "piggy"], "investor": ["user", "chart", "coins", "briefcase"],
    "bank": ["bank", "building", "money"], "insurance": ["umbrella", "shield"], "consumer": ["shopping", "cart", "bag", "user"],
    "revenue": ["coins", "money", "chart", "receipt"], "tax": ["receipt", "percent", "calculator", "file"], "spending": ["wallet", "money", "receipt"],
    "default": ["warning", "x", "circle", "broken"], "crisis": ["warning", "fire", "lightning"], "reform": ["wrench", "gear", "arrows"],
    "outlook": ["binoculars", "eye", "telescope", "compass"], "forecast": ["chart", "line", "crystal", "binoculars"],
    "scenario": ["path", "git", "branch", "signpost"], "summary": ["list", "check", "clipboard"], "watch": ["eye", "binoculars", "bell"],
    "process": ["arrows", "gear", "flow"], "peak": ["mountains", "chart", "line", "up", "flag"], "consolidation": ["arrows", "in", "funnel", "scissors", "wrench"],
    "recovery": ["trend", "up", "plant", "sprout", "arrow", "bend"], "plan": ["calendar", "clipboard", "strategy", "map"], "stage": ["steps", "stack", "path"],
    "lever": ["sliders", "faders", "gear"], "driver": ["engine", "gear", "lightning"], "austerity": ["scissors", "wallet", "minus"],
    "stimulus": ["lightning", "plus", "coins"], "boom": ["rocket", "trend", "up"], "bust": ["trend", "down", "warning"], "agriculture": ["plant", "grain", "tractor"], "food": ["fork", "knife", "grain", "basket"],
    "remittances": ["money", "paper", "plane", "hand", "coins"], "aid": ["hand", "heart", "handshake"], "copper": ["cube", "factory", "mine"],
    "commodity": ["cube", "barrel", "grain", "drop"], "manufacturing": ["factory", "gear", "wrench"], "infrastructure": ["bridge", "road", "truck", "crane"],
}
# Phrases whose meaning is not the sum of their words (applied first; their words are then not searched literally)
PHRASES: dict[str, list[str]] = {
    "maturity wall": ["calendar", "hourglass", "stack", "clock"], "debt maturity": ["hourglass", "calendar", "clock"],
    "build up": ["stack", "trend", "up", "building"], "debt build up": ["stack", "trend", "up", "coins"], "refinancing wall": ["calendar", "arrows", "clockwise", "hourglass"],
    "interest cost": ["percent", "coins", "chart", "line", "up"], "interest bill": ["percent", "receipt", "coins"],
    "credit rating": ["star", "medal", "ranking", "seal"], "central bank": ["bank", "percent", "gavel"],
    "policy rate": ["percent", "bank", "gavel"], "current account": ["swap", "globe", "scales"], "primary balance": ["scales", "wallet"],
    "supply chain": ["truck", "package", "link", "factory"], "real estate": ["house", "buildings", "key"],
    "yield curve": ["chart", "line", "percent"], "risk premium": ["percent", "warning", "shield"],
}
STOP = {"the", "a", "an", "of", "and", "or", "to", "in", "on", "for", "with", "by", "at", "is", "are", "its", "their"}


def _words(s: str) -> list[str]:
    return [w for w in re.findall(r"[a-z0-9]+", s.lower()) if w not in STOP]


def _stem(w: str) -> str:
    for suf in ("ings", "ing", "ies", "es", "s"):
        if w.endswith(suf) and len(w) - len(suf) >= 3:
            return w[: -len(suf)] + ("y" if suf == "ies" else "")
    return w


def _phosphor_records(text: str) -> list[dict]:
    """Records {name, tags, categories} from the Phosphor core module (its icon array is plain object literals)."""
    cats = dict(re.findall(r'i\.([A-Z_]+) = "([^"]+)"', text))
    out = []
    for m in re.finditer(r'\{\s*name: "([a-z0-9-]+)",\s*pascal_name: "[^"]*",\s*categories: \[([^\]]*)\],(?:.*?)tags: \[([^\]]*)\]', text, re.S):
        out.append({"name": m.group(1), "categories": [cats.get(c.split(".")[-1].strip(), "") for c in m.group(2).split(",") if c.strip()],
                    "tags": re.findall(r'"([^"]+)"', m.group(3))})
    return out


def build(get=assets.http_get) -> dict:
    """Write the index (assets_cache/icon-index.json, git-ignored): every icon with its words, for both sets."""
    ph = _phosphor_records(get(PH_META).text)
    local = assets.phosphor_dir() / "regular"
    have = {p.stem for p in local.glob("*.svg")} if local.is_dir() else None
    clean = lambda ts: [t for t in ts if not t.startswith("*")]  # noqa: E731  (publisher markers such as *new*)
    docs = [{"key": f"icon:ph-{r['name']}", "set": "ph", "name": r["name"], "tags": clean(r["tags"]), "cats": r["categories"]}
            for r in ph if have is None or r["name"] in have]
    lucide = get(LUCIDE_TAGS).json()
    docs += [{"key": f"icon:{n}", "set": "lucide", "name": n, "tags": t, "cats": []} for n, t in lucide.items()]
    idx = {"version": 1, "sources": {"ph": PH_META, "lucide": LUCIDE_TAGS}, "docs": docs}
    INDEX.parent.mkdir(parents=True, exist_ok=True)
    INDEX.write_text(json.dumps(idx, ensure_ascii=False))
    return {"icons": len(docs), "phosphor": sum(d["set"] == "ph" for d in docs), "lucide": sum(d["set"] == "lucide" for d in docs), "file": str(INDEX)}


_CACHE: dict = {}


def _load() -> dict:
    if "idx" not in _CACHE:
        if not INDEX.exists():
            raise SystemExit("no icon index: run `python app/server/icons.py build` once")
        idx = json.loads(INDEX.read_text())
        fields = []
        for d in idx["docs"]:
            fields.append({"name": [_stem(w) for w in _words(d["name"].replace("-", " "))],
                           "tags": [_stem(w) for t in d["tags"] for w in _words(t)], "cats": [_stem(w) for c in d["cats"] for w in _words(c)]})
        df = Counter(w for f in fields for w in set(f["name"] + f["tags"] + f["cats"]))
        _CACHE["idx"] = (idx, fields, df, {k: sum(len(f[k]) for f in fields) / max(1, len(fields)) for k in ("name", "tags", "cats")})
    return _CACHE["idx"]


def expand(query: str) -> Counter:
    """Phrase meanings first, then query words (weight 1) plus the concept vocabulary's words for them (weight 0.6)."""
    q, text = Counter(), " " + " ".join(_stem(w) for w in _words(query)) + " "
    for ph, xs in PHRASES.items():
        key = " " + " ".join(_stem(w) for w in _words(ph)) + " "
        if key in text:
            text = text.replace(key, " ")
            for x in xs:
                q[_stem(x)] += 1.0
    for w in text.split():
        q[_stem(w)] += 1.0
        for x in CONCEPTS.get(w, CONCEPTS.get(_stem(w), [])):
            q[_stem(x)] += 0.6
    return q


def search(query: str, k: int = 6, icon_set: str | None = None, weight: str | None = None) -> list[dict]:
    """The k best icons for a concept: asset key (with the weight for Phosphor), name and up to five tags."""
    idx, fields, df, avg = _load()
    q, N = expand(query), len(fields)
    boost, k1, b = {"name": 3.0, "tags": 1.6, "cats": 0.5}, 1.2, 0.75
    scored = []
    for d, f in zip(idx["docs"], fields):
        if icon_set and d["set"] != icon_set:
            continue
        s = 0.0
        for w, qw in q.items():
            idf = math.log(1 + (N - df.get(w, 0) + 0.5) / (df.get(w, 0) + 0.5))
            for fld, bw in boost.items():
                tf = f[fld].count(w)
                if tf:
                    s += qw * bw * idf * tf * (k1 + 1) / (tf + k1 * (1 - b + b * len(f[fld]) / max(1e-9, avg[fld])))
        if s > 0:
            s *= 1.05 if d["set"] == "ph" else 1.0  # prefer the richer set when tied (six weights, duotone)
            scored.append((s, d))
    scored.sort(key=lambda x: -x[0])
    out = []
    for s, d in scored[:k]:
        key = d["key"] + (f"--{weight}" if weight and d["set"] == "ph" and weight != "regular" else "")
        out.append({"key": key, "name": d["name"], "tags": d["tags"][:5], "score": round(s, 2)})
    return out


def main(argv: list[str]) -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("build")
    s = sub.add_parser("search")
    s.add_argument("query")
    s.add_argument("-k", type=int, default=6)
    s.add_argument("--set", dest="icon_set", choices=["ph", "lucide"])
    s.add_argument("--weight", choices=list(assets.PHOSPHOR_WEIGHTS))
    a = ap.parse_args(argv)
    if a.cmd == "build":
        print(json.dumps(build(), indent=1))
    else:
        for r in search(a.query, a.k, a.icon_set, a.weight):
            print(f"{r['key']:42} {', '.join(r['tags'])}")


if __name__ == "__main__":
    main(sys.argv[1:])
