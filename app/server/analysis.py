"""Checks on the reasoning of a report, not its wording (M3, 2026-12-16).

The task book asks for checks that catch: a direction written the wrong way, profit growth credited to the business
when a one-off made it, a capital ratio presented as a breach while it is above its requirement, group figures used
for a subsidiary, a ranking across different periods, an outlook change written as a downgrade, the same conclusion
repeated in other words, and correlation written as cause. Counting words or matching keywords cannot do this, in
either language.

So each claim carries what it *asserts*, in a small structure, and every check compares that structure with the
evidence values. A claim's text can be English or Chinese: the text is never parsed here. Writing the assertions
from the text is a separate step (a model or the analyst); that step is not built yet.

Assertion kinds (all reference evidence ids):
- change     {subject, metric, from, to, direction: up|down|flat}
- driver     {subject, metric, change: [from, to], driver: underlying|one_off, one_offs: [evidence ids]}
- threshold  {subject, value, requirement, relation: above|below}
- rating     {agency, subject, action: downgrade|upgrade|affirm|outlook_negative|outlook_positive, evidence}
- rank       {metric, order: [evidence ids, highest first]}
- cause      {cause, effect, support: [evidence ids]}   (needs evidence with kind "mechanism")
Every evidence id an assertion uses must be about the assertion's subject at the same scope.
"""

from __future__ import annotations

FLAT = 0.005  # relative change below which a figure counts as unchanged


def _ev(index: dict, eid: str, problems: list, claim: dict) -> dict | None:
    e = index.get(eid)
    if e is None:
        problems.append(_p(claim, "evidence_missing", f"cites {eid}, which does not exist"))
    return e


def _p(claim: dict, kind: str, detail: str) -> dict:
    return {"claim": claim["id"], "page": claim.get("page"), "kind": kind, "detail": detail}


def _scope(claim: dict, a: dict, e: dict, problems: list) -> None:
    """The evidence must be about the claimed subject, at the claimed scope (a group figure is not a subsidiary's)."""
    want = a.get("subject")
    if want and e.get("subject") and e["subject"] != want:
        problems.append(_p(claim, "entity_scope", f"says {want}, but {e['id']} is about {e['subject']}"
                           + (f" ({e.get('scope')})" if e.get("scope") else "")))


def check(claims: list[dict], evidence: list[dict]) -> list[dict]:
    index = {e["id"]: e for e in evidence}
    problems: list[dict] = []
    seen: dict[tuple, str] = {}
    for c in claims:
        for a in c.get("asserts", []):
            t = a.get("type")
            if t == "change":
                f, to = _ev(index, a["from"], problems, c), _ev(index, a["to"], problems, c)
                if not (f and to):
                    continue
                _scope(c, a, f, problems); _scope(c, a, to, problems)
                if f.get("metric") != to.get("metric"):
                    problems.append(_p(c, "metric_mismatch", f"compares {f.get('metric')} with {to.get('metric')}"))
                rel = (to["value"] - f["value"]) / abs(f["value"]) if f["value"] else to["value"]
                actual = "flat" if abs(rel) < FLAT else "up" if rel > 0 else "down"
                if actual != a["direction"]:
                    problems.append(_p(c, "direction", f"says {a['direction']}, data go {actual} ({f['value']} → {to['value']}, {f.get('period')} → {to.get('period')})"))
            elif t == "driver":
                f, to = (_ev(index, x, problems, c) for x in a["change"])
                if not (f and to):
                    continue
                delta = to["value"] - f["value"]
                one = sum((_ev(index, x, problems, c) or {}).get("value", 0) for x in a.get("one_offs", []))
                if a["driver"] == "underlying" and delta > 0 and one >= delta:
                    problems.append(_p(c, "one_off", f"credits the business, but one-off items ({one}) account for at least the whole rise ({round(delta, 6)})"))
                if a["driver"] == "underlying" and delta > 0 and 0 < one < delta and one >= 0.5 * delta:
                    problems.append(_p(c, "one_off_share", f"one-off items ({one}) are more than half the rise ({round(delta, 6)}); say so"))
            elif t == "threshold":
                v, r = _ev(index, a["value"], problems, c), _ev(index, a["requirement"], problems, c)
                if not (v and r):
                    continue
                _scope(c, a, v, problems)
                actual = "above" if v["value"] >= r["value"] else "below"
                if actual != a["relation"]:
                    problems.append(_p(c, "threshold", f"says {a['relation']} the requirement, but {v['value']} is {actual} {r['value']}"))
            elif t == "rating":
                e = _ev(index, a["evidence"], problems, c)
                if not e:
                    continue
                prev, now = e.get("previous") or {}, e
                order = ["AAA", "AA+", "AA", "AA-", "A+", "A", "A-", "BBB+", "BBB", "BBB-", "BB+", "BB", "BB-", "B+", "B", "B-"]
                pr, nr = prev.get("rating"), now.get("value")
                if pr in order and nr in order:
                    actual = "downgrade" if order.index(nr) > order.index(pr) else "upgrade" if order.index(nr) < order.index(pr) else None
                else:
                    actual = None
                if actual is None:
                    po, no = prev.get("outlook"), now.get("outlook")
                    actual = f"outlook_{no}" if po != no and no in ("negative", "positive") else "affirm"
                if actual != a["action"]:
                    problems.append(_p(c, "rating_action", f"says {a['action']}, the agency's action was {actual} ({pr or '?'}/{prev.get('outlook') or '?'} → {nr}/{now.get('outlook')})"))
            elif t == "rank":
                es = [_ev(index, x, problems, c) for x in a["order"]]
                es = [e for e in es if e]
                periods = {e.get("period") for e in es}
                if len(periods) > 1:
                    problems.append(_p(c, "period_mix", f"ranks figures from different periods: {sorted(map(str, periods))}"))
                vals = [e["value"] for e in es]
                if vals != sorted(vals, reverse=True):
                    problems.append(_p(c, "rank_order", f"the order given does not follow the values {vals}"))
            elif t == "cause":
                sup = [index.get(x) for x in a.get("support", [])]
                if not any(e and e.get("kind") == "mechanism" for e in sup):
                    problems.append(_p(c, "causation", f"says {a.get('cause')} causes {a.get('effect')}, but the support shows only that they move together; cite a source for the mechanism or write it as an association"))
            # the same assertion made twice, in whatever words (repetition across pages)
            key = (t, a.get("subject"), a.get("metric"), a.get("direction") or a.get("relation") or a.get("action") or a.get("driver"),
                   tuple(sorted(str(v) for k, v in a.items() if k in ("from", "to", "value", "requirement", "evidence", "change"))))
            if key in seen and seen[key] != c["id"]:
                problems.append(_p(c, "repeated", f"makes the same assertion as {seen[key]}"))
            seen.setdefault(key, c["id"])
    return problems


def evidence_from_project(project: dict) -> list[dict]:
    """A project's evidence records in the form the checks read: subject, metric, period, value, scope, kind and,
    for ratings, the outlook and the previous rating. A dataset value with a manual edit uses the edited value."""
    import integrity  # noqa: PLC0415
    out = []
    for eid, e in project.get("evidence", {}).items():
        r = e.get("rating") if isinstance(e.get("rating"), dict) else {}
        out.append({"id": eid, "subject": e.get("subject"), "metric": e.get("metric_id") or e.get("metric") or e.get("statement"),
                    "period": e.get("period"), "value": integrity.current_value(project, {"evidence": eid}) if not r else r.get("rating"),
                    "scope": e.get("scope"), "kind": e.get("kind"), **({"outlook": r.get("outlook"), "previous": r.get("previous")} if r else {})})
    return out


def check_plans(project: dict, plans: list[dict]) -> list[dict]:
    """Reasoning faults in the claims of every page (a plan's ``claims``: [{id, text, asserts}]), named by page."""
    ev = evidence_from_project(project)
    claims = [{**c, "id": f"{p['id']}:{c.get('id', i)}", "page": p["id"]} for p in plans for i, c in enumerate(p.get("claims") or [])]
    return check(claims, ev) if claims else []
