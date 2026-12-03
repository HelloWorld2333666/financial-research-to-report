"""Puts the Skill's knowledge in front of the planner at the moment it is needed, and records what was shown.

    deck.py start <pid> --part 1|2|3       the rules every deck needs, in three parts short enough to be shown whole
    deck.py guide <pid> <layout>           everything about one layout: limits, recipe, family card, devices, example plan

Receipts (project/reading.json) hold a hash of each text, so a changed card must be read again. A receipt proves that the
text was shown to the planner, not that it was understood: the look of the pages still has to be judged.
"""
from __future__ import annotations

import hashlib
import json
import re
from pathlib import Path

SKILL = Path(__file__).resolve().parents[2] / ".claude/skills/financial-slide-design"
PARTS = {1: ("cards/ST-style.md", "cards/GN-generalise.md", "cards/DK-deck.md"),
         2: ("PLANS.md", "cards/DV-devices.md"),
         3: ("cards/LM-learning.md", "cards/R-refinement.md", "cards/C1-conventions.md")}
SHOWN_WHOLE = 24000  # a tool result longer than this may be cut


def catalogue() -> list[dict]:
    return json.loads((SKILL / "layouts.json").read_text())


def recipe(pg: str | None) -> str:
    m = pg and re.search(rf"(?ms)^\*\*{pg}\b.*?(?=^\*\*PG|^## |\Z)", (SKILL / "cards/PG-pages.md").read_text())
    return m.group(0).strip() if m else ""


def part(n: int) -> str:
    if n not in PARTS:
        raise ValueError("part must be 1, 2 or 3")
    text = "\n\n".join(f"===== {f}\n{(SKILL / f).read_text()}" for f in PARTS[n])
    if n == 1:
        pg = (SKILL / "cards/PG-pages.md").read_text()
        text += "\n\n===== the frame every page shares\n" + pg.split("## The frame every page shares")[1].split("## Recipes")[0].strip()
    return text


def guide(name: str) -> str:
    rows = [r for r in catalogue() if r["id"] == name]
    if not rows:
        raise ValueError(f"no layout {name!r}; known: {', '.join(r['id'] for r in catalogue())}")
    r = rows[0]
    out = [f"===== layout {r['id']}: {r['name']}\nitems: {r['min']} to {r['max']}; data: {r['needs']}; put \"layout\": \"{r['id']}\" in the plan"]
    out.append("===== recipe\n" + (recipe(r["recipe"]) or "No page recipe: never compared with a reference page. Use the family card and the example, and judge the render more strictly."))
    words = {r["key"], json.loads((SKILL / f"examples/{r['example']}.json").read_text())["composition"]["kind"]} - {"columns"}
    for f in ("PLANS.md", "cards/DV-devices.md"):
        hit = [x for x in (SKILL / f).read_text().splitlines() if x.startswith("|") and any(re.search(rf"`[^`]*\b{w}\b[^`]*`", x) for w in words)]
        if hit:
            out.append(f"===== {f}\n" + "\n".join(hit[:8]))
    for c in r["cards"]:
        f = next((SKILL / "cards").glob(f"{c}-*.md"))
        out.append(f"===== {f.name}\n" + f.read_text().split("---", 2)[-1].strip())
    out.append(f"===== examples/{r['example']}.json (syntax only: never its topic, words, figures or widths)\n"
               + json.dumps(json.loads((SKILL / f"examples/{r['example']}.json").read_text()), ensure_ascii=False))
    if r.get("also"):
        out.append("More examples: " + ", ".join(f"examples/{x}.json" for x in r["also"]))
    return "\n\n".join(out)


def digest(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()[:12]


def receipts(folder: Path) -> dict:
    f = folder / "reading.json"
    return json.loads(f.read_text()) if f.exists() else {}


def record(folder: Path, name: str, text: str) -> str:
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "reading.json").write_text(json.dumps({**receipts(folder), name: digest(text)}, indent=1))
    return text


def unread(folder: Path, plans: list[dict]) -> list[str]:
    """What the planner has not been shown, or not since it changed; and plans whose layout is missing or not drawn."""
    got, out = receipts(folder), []
    for n in PARTS:
        if got.get(f"start-{n}") != digest(part(n)):
            out.append(f"rules part {n} not read: deck.py start <pid> --part {n}")
    rows = {r["id"]: r for r in catalogue()}
    for p in plans:
        lay = p.get("layout")
        if not lay:
            out.append(f"{p['id']}: no `layout` in the plan: choose with deck.py layouts, then name it (or `other: <why>`)")
        elif lay.startswith("other:") and len(lay) > 15:
            continue
        elif lay not in rows:
            out.append(f"{p['id']}: unknown layout {lay!r}")
        else:
            if got.get(lay) != digest(guide(lay)):
                out.append(f"{p['id']}: guide not read: deck.py guide <pid> {lay}")
            if f'"{rows[lay]["key"]}"' not in json.dumps({k: p.get(k) for k in ("composition", "objects")}):
                out.append(f"{p['id']}: says {lay} but does not draw it ({rows[lay]['key']})")
    return out


def brief(name: str) -> str:
    """A layout's guide for the in-app AI: limits, recipe, syntax and the example, without the family card it already has."""
    return "\n\n".join(x for x in guide(name).split("\n\n=====") if not re.match(r" (?:V|P|S|A)\w*-[\w-]+\.md\n", x)).replace("\n\n ", "\n\n===== ")


def kinds() -> set[str]:
    """Every page composition the engine draws, read from its type."""
    spec = (SKILL.parents[2] / "app/web/src/core/design/spec.ts").read_text()
    return set(re.findall(r"'(\w+)'", re.search(r"export type CompositionKind =(.*?)export interface|export type CompositionKind =(.*?)export const NAVIGATION", spec, re.S).group(0).split("export const NAVIGATION")[0]))
