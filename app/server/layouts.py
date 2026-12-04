"""Which layouts fit a claim: a small, local search over the Skill's catalogue (layouts.json). No network, no model.

    deck.py layouts "what decides the cost of energy" --items 5 --data none [--used hub,hexes] [-k 4]

A layout is ranked by the words its claims share with the request, its item range, the data it needs, what the deck has
already used, and how sober it is. It returns several choices with a reason: the planner still decides.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

import illustrations

CATALOGUE = Path(__file__).resolve().parents[2] / ".claude/skills/financial-slide-design/layouts.json"
STOP = set("a an the of in on to and or for is are was were be by with as at from that this it its our we they how what which do does has have will can than more most".split())
# what a planner may say, in the catalogue's words
SAME = {"decide": "factors drivers", "decides": "factors drivers", "cause": "drivers", "causes": "drivers", "why": "why drivers", "grew": "rose change", "grown": "rose change", "fell": "fell change", "dropped": "fell change",
        "biggest": "highest top", "largest": "highest top largest", "smallest": "lowest", "best": "highest top", "worst": "lowest", "leads": "highest leader", "percent": "share", "proportion": "share", "made": "makeup composition",
        "timeline": "schedule timeline when", "schedule": "schedule plan when", "launch": "launch plan", "people": "actors roles", "teams": "actors roles", "works": "how works process", "step": "steps", "choose": "options choice", "options": "options choice",
        "risk": "factors", "risks": "factors points", "lessons": "lessons points", "recommend": "recommendations actions", "should": "recommendations actions", "map": "where geography", "countries": "countries", "regions": "regions where", "forecast": "trend forecast", "history": "history trend"}
HAVE = {"none": {"none", "any"}, "values": {"values", "any", "none"}, "two dates": {"two dates", "values", "any", "none"}, "parts": {"parts", "values", "any", "none"},
        "parts over time": {"parts over time", "parts", "values", "any", "none"}, "time series": {"time series", "one series", "two dates", "values", "any", "none"}, "one series": {"one series", "any", "none"},
        "values and places": {"values and places", "values", "any", "none"}, "photo": {"photo", "none", "any"}}


def words(t: str) -> set[str]:
    raw = [w for w in re.findall(r"[a-z]+", t.lower()) if w not in STOP]
    out = set(raw)
    for w in raw:
        out |= set(SAME.get(w, "").split())
        out.add(w[:-1] if w.endswith("s") and len(w) > 4 else w)
    return out


def suggest(claim: str, items: int | None = None, data: str = "none", used: list[str] | None = None, k: int = 4, photo: bool = False) -> list[dict]:
    if data not in HAVE:
        raise ValueError(f"data must be one of {', '.join(HAVE)}")
    q, used, rows = words(claim), used or [], []
    have = HAVE[data] | ({"photo"} if photo else set())
    for r in json.loads(CATALOGUE.read_text()):
        if r["needs"] not in have:
            continue
        if r["id"].startswith("illustrated-") and not illustrations.index():
            continue  # no illustration library on this computer
        hit = q & words(r["claims"])
        score, why = 2.0 * len(hit), [f"fits: {', '.join(sorted(hit))}"] if hit else []
        if items:
            if not r["min"] <= items <= r["max"]:
                continue
            why.append(f"holds {items} items")
        if data != "none" and r["needs"] == data:
            score += 1.5
            why.append(f"uses your data ({data})")
        elif data != "none" and r["needs"] == "none":
            score -= 1.5  # a page with figures should show them
        score += 0.25 * r["sober"] + (0.5 if r["recipe"] else 0)  # a tie-break only: the fit to the message and data decides
        n = used.count(r["id"])
        if n:
            score -= 3 * n
            why.append("already used in this deck")
        if r["id"] in ("cover", "closing", "section", "agenda", "contents", "divider") and not hit:
            continue
        rows.append({"id": r["id"], "name": r["name"], "draws": r["draws"], "example": f"examples/{r['example']}.json", "next": f"deck.py guide <pid> {r['id']}", "compared_with_reference": bool(r["recipe"]), "score": round(score, 2), "why": "; ".join(why) or "a plain choice"})
    rows.sort(key=lambda x: -x["score"])
    if not any("fits:" in r["why"] for r in rows[:k]):
        for r in rows:  # no shared words: these are not recommendations
            r["why"] = "NO MATCH: " + r["why"] + ". Say the relation in the claim (ranking, change, parts, steps, plan, who does what, factors, options, questions) and ask again, or choose by judgement"
    return rows[:k]
