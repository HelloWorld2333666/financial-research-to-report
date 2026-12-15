"""The six steps of a report, and the check that each one is done.

    1 brief     project/brief.json      who reads it, what they decide, the questions                (a person approves)
    2 evidence  the project's datasets and facts
    3 story     plans/deck.json         storyboard: per slide a message, the questions it answers and its evidence; gaps
                                                                                                    (a person approves)
    4 pages     plans/<slide>.json      each page says its message and uses only its evidence
    5 check     deck.py build           no errors, nothing unfinished, every page looked at
    6 deliver   deck.py apply           and revise: deck.py impact says which pages a change touches (a person accepts)

    deck.py status <pid>                    the step the report is at and what is missing
    deck.py approve <pid> brief|story|pages --by "name"   recorded with a hash: a later change needs a new approval
    deck.py impact <pid> <dataset, fact, question or slide>
"""
from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime, timezone
from pathlib import Path

import illustrations

TOKEN = re.compile(r"\{\{\s*(num|change|gap|spread|ev|fact)\s+([^}]*)\}\}")
NO_EVIDENCE = {"cover", "divider", "contents", "closing", "section", "agenda"}  # storyboard roles with nothing to prove
GAP_REASONS = {"not_disclosed", "not_found", "not_comparable", "needs_verification", "out_of_scope"}


def read(f: Path) -> dict:
    return json.loads(f.read_text()) if f.exists() else {}


def refs(plan: dict) -> set[str]:
    """Every dataset and fact a page uses: in figures written in text and in charts."""
    out: set[str] = set()
    for kind, args in TOKEN.findall(json.dumps(plan, ensure_ascii=False)):
        a = args.split()
        out |= {x for x in a if x.startswith(("ds.", "ev."))}
    def walk(o):
        if isinstance(o, dict):
            for k, v in o.items():
                if k == "datasets" and isinstance(v, list):
                    out.update(x for x in v if isinstance(x, str))
                else:
                    walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    walk(plan.get("objects"))
    return out


def covered(used: str, allowed: list[str]) -> bool:
    """Evidence is named one by one, or as a family: ds.*.debt, ds.fr.*"""
    return any(re.fullmatch(re.escape(a).replace(r"\*", r"[\w-]+(?:\.[\w-]+)*"), used) for a in allowed)


def same(a: str, b: str) -> bool:
    n = lambda s: re.sub(r"\s+", " ", s).strip().rstrip(".")  # noqa: E731
    return n(a) == n(b)


def check_brief(b: dict) -> list[str]:
    if not b:
        return ["no brief: write brief.json (reader, decision, scope, questions, pages)"]
    out = [f"brief: `{k}` is empty" for k in ("reader", "decision", "scope", "pages") if not b.get(k)]
    qs = b.get("questions") or []
    if not 2 <= len(qs) <= 8:
        out.append("brief: give two to eight questions")
    ids = [q.get("id") for q in qs]
    if len(set(ids)) != len(ids) or not all(q.get("id") and q.get("question") for q in qs):
        out.append("brief: each question needs its own `id` and a `question`")
    return out


def check_story(deck: dict, b: dict, project: dict) -> list[str]:
    board, out = deck.get("storyboard") or [], []
    if not board:
        return ["no story: write plans/deck.json (slides, storyboard, gaps)"]
    qids = {q.get("id") for q in b.get("questions") or []}
    known = set(project["datasets"]) | set(project["evidence"])
    answered: set[str] = set()
    if [s.get("slide") for s in board] != deck.get("slides"):
        out.append("story: the storyboard and the list of slides differ")
    seen: dict[str, str] = {}
    for s in board:
        sid = s.get("slide")
        if s.get("role") in NO_EVIDENCE:
            continue
        if not s.get("message"):
            out.append(f"{sid}: no message")
        elif s["message"] in seen:
            out.append(f"{sid}: says the same as {seen[s['message']]}")
        seen[s.get("message", "")] = sid
        a = s.get("answers") or []
        if not a or not set(a) <= qids:
            out.append(f"{sid}: `answers` must name questions of the brief ({', '.join(sorted(qids))})")
        answered |= set(a)
        if s.get("role") == "synthesis" and len(str(s.get("against", "")).split()) < 4:
            out.append(f"{sid}: say in `against` what evidence speaks against this conclusion (search for it), or that none was found and where you looked")
        fit = s.get("fit") or {}
        short = [k for k in ("see", "data", "why") if len(str(fit.get(k, "")).split()) < 4]
        if short:
            out.append(f"{sid}: `fit` needs {', '.join(short)}: what the reader must see first (see), what the data is like: how many, how far apart, which parts (data), why the form suits both better than the other versions (why)")
        ev = s.get("evidence") or []
        if not ev and not s.get("conceptual"):
            out.append(f"{sid}: no evidence (or `conceptual`: why none is needed)")
        out += [f"{sid}: evidence {x} is not in the project" for x in ev if not any(covered(k, [x]) for k in known)]
    out += check_pictures(board, deck.get("slides") or [])
    gaps = deck.get("gaps") or []
    for g in gaps:
        if g.get("question") not in qids or g.get("reason") not in GAP_REASONS or not g.get("note"):
            out.append(f"gap {g.get('question')}: needs a question of the brief, a reason ({', '.join(sorted(GAP_REASONS))}) and a note")
    out += [f"question {q} has no page and no gap" for q in sorted(qids - answered - {g.get("question") for g in gaps})]
    return out


def check_pictures(board: list[dict], slides: list[str]) -> list[str]:
    """Each page decides: an illustration that says the same thing as the page, or a reason for none."""
    out, used = [], []
    rows = {r["key"]: r for r in illustrations.index()}
    for s in board:
        sid, p = s.get("slide"), s.get("picture") or {}
        keys = p.get("use") if isinstance(p.get("use"), list) else [p.get("use")] if p.get("use") else []
        if len(keys) > 4:
            out.append(f"{sid}: at most four small illustrations on a page")
        key = keys[0] if keys else None
        if not key and not str(p.get("none", "")).strip():
            out.append(f"{sid}: decide on a picture: {{\"use\": \"art:…\", \"shows\": \"…\"}} or {{\"none\": \"why not\"}} (cards/S2-imagery.md)")
        if not key:
            continue
        used.append(keys)
        if not str(p.get("shows", "")).strip():
            out.append(f"{sid}: say what the picture shows and how that is the page's point (`shows`)")
        for key in keys:
            out += check_art(sid, key, p, rows)
    art = [k for ks in used for k in ks if k.startswith("art:")]
    pages = sum(any(k.startswith("art:") for k in ks) for ks in used)
    if len(set(art)) < len(art):
        out.append("the same illustration is used twice")
    if pages > max(2, len(slides) // 3):
        out.append(f"illustrations on {pages} of {len(slides)} pages: at most {max(2, len(slides) // 3)}")
    return out


def check_art(sid: str, key: str, p: dict, rows: dict) -> list[str]:
    out, r = [], rows.get(key)
    if key.startswith("art:"):  # a photograph, map or logo has its own rules
        if not rows:
            out.append(f"{sid}: {key}: no illustration library on this computer")
        elif not r or r["use"] != "core":
            out.append(f"{sid}: {key} is not a core picture")
        elif r.get("mood") and p.get("mood") and r["mood"] != "neutral" and r["mood"] != p["mood"]:
            out.append(f"{sid}: {key} looks {r['mood']}, the page is {p['mood']}")
        elif r.get("mood", "neutral") != "neutral" and not p.get("mood"):
            out.append(f"{sid}: {key} looks {r['mood']}: say the page's `mood` (positive, neutral, negative)")
        elif r.get("currency") and not p.get("currency_ok"):
            out.append(f"{sid}: {key} shows dollars: choose another, or set `currency_ok` when the page is about dollars")
    return out


def check_pages(deck: dict, plans: list[dict]) -> list[str]:
    out, by = [], {p["id"]: p for p in plans}
    for s in deck.get("storyboard") or []:
        p = by.get(s.get("slide"))
        if not p:
            out.append(f"{s.get('slide')}: no page plan")
            continue
        art = [o.get("asset") for o in p.get("objects", []) if o.get("kind") == "image" and str(o.get("asset", "")).startswith("art:")] + [o["step"]["art"] for o in p.get("objects", []) if (o.get("step") or {}).get("art")]
        u = (s.get("picture") or {}).get("use")
        want = [k for k in (u if isinstance(u, list) else [u]) if str(k).startswith("art:")]
        if sorted(art) != sorted(want):
            out.append(f"{p['id']}: the story says {want or 'no illustration'}, the page has {art or 'none'}")
        if art and any(o.get("kind") in ("viz", "map") or (o.get("kind") == "kpi" and o.get("cell")) for o in p["objects"]):
            out.append(f"{p['id']}: an illustration beside a chart, map or table takes space from the data")
        if art and p.get("tone") == "dark":
            out.append(f"{p['id']}: an illustration on a dark page")
        if s.get("role") in NO_EVIDENCE:
            if refs(p):
                out.append(f"{p['id']}: an opener shows figures; give it a role, a message and evidence")
            continue
        if s.get("message") and not same(s["message"], p.get("claim", "")):
            out.append(f"{p['id']}: the page does not say its message")
        out += [f"{p['id']}: uses {x}, which the story does not list as its evidence" for x in sorted(refs(p)) if not covered(x, s.get("evidence") or [])]
    return out


def digest(x) -> str:
    return hashlib.sha256(json.dumps(x, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:12]


# fields that change when nothing about the value did (fetched again, re-checked the same day): ignored, so a
# re-fetch does not make every page stale (M1.4)
VOLATILE = {"retrieval", "verified_on", "retrieved_at", "at"}


def _ev(e: dict | None):
    return {k: v for k, v in e.items() if k not in VOLATILE} if e else None


def values(project: dict, plan: dict) -> dict:
    """The data behind a page as it stands, so any change that matters is noticed: value, unit, subject (entity),
    period, the evidence each value cites and that evidence's source link, excerpt, statement and verification,
    manual edits (value, deletion, status). Timestamps of fetching are left out."""
    out, evidence = {}, project.get("evidence", {})
    for r in sorted(refs(plan)):
        d, e = project.get("datasets", {}).get(r), evidence.get(r)
        if d:
            obs = [[o.get("date"), o.get("value"), o.get("evidence_id"), o.get("status")] for o in d.get("observations", [])]
            out[r] = {"observations": obs, "unit": d.get("unit"), "entity": d.get("entity"), "title": d.get("title"),
                      "working": {k: {"value": w.get("value"), "deleted": bool(w.get("deleted")), "status": w.get("status")} for k, w in (d.get("working") or {}).items()},
                      "evidence": {o[2]: _ev(evidence.get(o[2])) for o in obs if o[2]}}
        else:
            out[r] = _ev(e)
    return out


def subject(what: str, folder: Path) -> dict:
    deck = read(folder / "plans/deck.json")
    if what == "brief":
        return read(folder / "brief.json")
    if what == "story":
        return {"storyboard": [{k: s.get(k) for k in ("slide", "role", "message", "answers", "evidence", "picture", "against")} for s in deck.get("storyboard") or []], "gaps": deck.get("gaps")}
    plans = [read(folder / f"plans/{n}.json") for n in deck.get("slides") or []]
    if not any(plans):
        return {}
    project = read(folder / "current/project.json")
    return {"plans": plans, "built": read(folder / "built.json"), "values": [values(project, p) for p in plans]}


def approve(folder: Path, what: str, by: str) -> dict:
    if not by.strip():
        raise ValueError("say who approves: --by")
    if not subject(what, folder):
        raise ValueError(f"there is no {what} yet")
    f = folder / "approvals.json"
    row = {"by": by.strip(), "at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "of": digest(subject(what, folder))}
    f.write_text(json.dumps({**read(f), what: row}, indent=1, ensure_ascii=False))
    return row


def approval(folder: Path, what: str) -> str | None:
    a = read(folder / "approvals.json").get(what)
    if not a:
        return f"{what} not approved: deck.py approve <pid> {what} --by \"name\" (a person decides)"
    if a["of"] != digest(subject(what, folder)):
        return f"{what} changed after {a['by']} approved it: ask again"
    return None


def steps(folder: Path, project: dict, plans: list[dict], build: list[str]) -> list[dict]:
    b, deck = read(folder / "brief.json"), read(folder / "plans/deck.json")
    miss = lambda what: [x for x in [approval(folder, what)] if x]  # noqa: E731
    brief = check_brief(b)
    evid = [] if project["datasets"] or project["evidence"] else ["no data or facts yet"]
    board = deck.get("storyboard") or []
    if b and board and not any(s.get("role") == "synthesis" for s in board):
        board_missing = ["no page answers the decision: give one page the role `synthesis`"]
    else:
        board_missing = []
    story = check_story(deck, b, project) + board_missing
    pages = check_pages(deck, plans) if deck else ["no page plans"]
    return [{"step": "1 brief", "missing": brief or miss("brief")}, {"step": "2 evidence", "missing": evid}, {"step": "3 story", "missing": story or miss("story")},
            {"step": "4 pages", "missing": pages}, {"step": "5 check", "missing": build}, {"step": "6 deliver", "missing": miss("pages")}]


def impact(folder: Path, plans: list[dict], what: str) -> dict:
    """The pages a changed dataset, fact, question or slide touches; the others need no work."""
    deck, hit = read(folder / "plans/deck.json"), {}
    by = {p["id"]: p for p in plans}
    for s in deck.get("storyboard") or []:
        p = by.get(s.get("slide"), {})
        why = ([f"uses {x}" for x in sorted(refs(p)) if covered(x, [what])] + (["answers it"] if what in (s.get("answers") or []) else [])
               + (["is it"] if what == s.get("slide") else []) + (["lists it as evidence"] if any(covered(what, [e]) for e in s.get("evidence") or []) and not any(covered(x, [what]) for x in refs(p)) else []))
        if why:
            hit[s["slide"]] = why
    return {"change": what, "pages": hit, "untouched": [x for x in deck.get("slides") or [] if x not in hit]}
