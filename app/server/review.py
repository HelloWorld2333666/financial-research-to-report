"""What separated the pages the user approved from the careless ones, as required steps.

The careless pages were made in one go: a sentence, a familiar chart, a check for errors, done. The approved pages went through:
  1 a claim the drawing itself proves (`fit`: what must be seen first, the data, why this form);
  2 enough data for the claim to be true (eleven countries instead of four changed the claim);
  3 three versions, one made for the page, seen side by side (floor.py);
  4 a second look by someone who sees only the pictures, against reference pages;
  5 a redesign after that look, with a new drawing when none fitted.
Steps 4 and 5 are recorded here. A score is an opinion: the user decides what is good.

    deck.py review <pid> <page> --by "blind reviewer" --score 7.5 --first "what the eye lands on" --proves yes|no --faults "…; …"
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

PASS = 5.0  # a low floor: reviewers scored pages the user preferred at 5 to 7, so a score never decides between good pages


def add(folder: Path, page: str, of: str, by: str, score: float, first: str, proves: bool, faults: list[str]) -> dict:
    if not by.strip() or len(first.split()) < 3 or not 0 <= score <= 10:
        raise ValueError("a review needs who looked, what the eye lands on first (three words or more) and a score from 0 to 10")
    if score < 9 and not faults:
        raise ValueError("name the faults: a page scored under 9 has some")
    f = folder / "reviews.json"
    all_ = json.loads(f.read_text()) if f.exists() else {}
    row = {"of": of, "by": by.strip(), "score": score, "first": first, "proves": proves, "faults": faults, "at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    all_.setdefault(page, []).append(row)
    f.write_text(json.dumps(all_, indent=1, ensure_ascii=False))
    return row


def missing(folder: Path, page: str, of: str) -> list[str]:
    f = folder / "reviews.json"
    rows = (json.loads(f.read_text()) if f.exists() else {}).get(page, [])
    if not rows or rows[-1]["of"] != of:
        return [f"{page}: no one has looked at this version with fresh eyes: show only the PNG and reference pages to a reviewer, then deck.py review"]
    r = rows[-1]
    if not r["proves"]:
        return [f"{page}: the reviewer says the drawing does not prove the title; redesign it"]
    if r["score"] < PASS:
        return [f"{page}: scored {r['score']:g} of 10 (least {PASS:g}): {'; '.join(r['faults'])}. Redesign, then review again"]
    return []
