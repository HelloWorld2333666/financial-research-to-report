"""What a research run must find, question by question, and how much it found (M2, 2026-12-15).

Run 1 on China Re located every figure correctly but missed the segment combined ratios, the first thing a credit
reader of a reinsurer looks at, because nothing said they were needed. A checklist names, for each research
question, the items required (with the entity scope and periods), where to look first and the words that locate
them in a filing. ``find`` lists candidate pages for each item; ``coverage`` reports, per question, which items are
evidenced, which are recorded as gaps (with a reason) and which are simply missing. It never decides a value.

Templates are per sector, not per company: nothing here names an issuer.
"""

from __future__ import annotations

import re

# where to look first, in order
ISSUER, AGENCY, REGULATOR, STATS = "issuer filing", "rating agency release", "regulation text", "official statistics"

INSURANCE: list[dict] = [
    # 1 entity and group
    {"id": "entity.listing", "q": 1, "label": "legal name, listing venue and code", "scope": "issuer", "where": [ISSUER], "find": [r"listed on the Main Board|Stock Code|stock code", r"listed on the [A-Z][\w ]+(Stock )?Exchange|stock exchange listing|\bISIN\b"]},
    {"id": "entity.controller", "q": 1, "label": "controlling shareholder (name)", "scope": "issuer", "where": [ISSUER], "find": [r"controlling shareholder"]},
    {"id": "entity.controller_stake", "q": 1, "label": "controlling shareholder's stake in per cent", "scope": "issuer", "where": [ISSUER], "find": [r"holds? (approximately )?[\d.]+% of (the )?(total )?(issued )?shares", r"[\d.]+% of the (total )?(issued )?share capital"]},
    {"id": "entity.subsidiaries", "q": 1, "label": "main operating subsidiaries and the group's holdings", "scope": "subsidiary", "where": [ISSUER], "find": [r"a subsidiary of the Company", r"holds [\d.]+% of its shares", r"(main|major|principal) subsidiaries", r"list of shareholdings|subsidiaries and participating interests"]},
    # 2 ratings
    # a rating counts only from the agency's own release; a rating the issuer merely mentions is a claim to confirm
    {"id": "rating.by_agency", "q": 2, "label": "each rating from the agency's own release: rated entity, scale, rating, outlook, date", "scope": "agency", "where": [AGENCY], "find": [r"Financial Strength Rating|Issuer Credit Rating"], "per_agency": True},
    # 3 capital
    {"id": "capital.solvency_group", "q": 3, "label": "group core and comprehensive solvency, latest and prior", "scope": "group", "periods": ["latest", "prior"], "where": [ISSUER], "find": [r"Core solvency\s+adequacy ratio", r"solvency\s+adequacy ratio", r"Solvency II ratio|solvency ratio \(Solvency II\)|Solvency ratio", r"SCR (coverage|ratio)|coverage of the solvency capital requirement"]},
    {"id": "capital.solvency_units", "q": 3, "label": "solvency of the main operating units", "scope": "subsidiary", "where": [ISSUER], "find": [r"Core capital", r"Minimum capital", r"solvency ratio of (the )?(subsidiar|legal entit)"]},
    {"id": "capital.rule", "q": 3, "label": "the regulatory minimum, from the rule itself", "scope": "regulator", "where": [REGULATOR], "find": []},
    # 4 earnings
    {"id": "earn.net_profit", "q": 4, "label": "net profit attributable to the parent, latest full year and half year, with change", "scope": "group", "periods": ["FY", "H1"], "where": [ISSUER], "find": [r"Net profit attributable", r"Group net income|net income attributable|profit attributable to (shareholders|owners)"]},
    {"id": "earn.roe", "q": 4, "label": "return on equity and its basis", "scope": "group", "where": [ISSUER], "find": [r"return on\s+equity"]},
    {"id": "earn.insurance_service", "q": 4, "label": "insurance service result (IFRS 17) by segment", "scope": "segment", "where": [ISSUER], "find": [r"insurance service (result|performance)"]},
    {"id": "earn.one_offs", "q": 4, "label": "one-off items and catastrophe losses named by the issuer", "scope": "group", "where": [ISSUER], "find": [r"catastrophe", r"one-off|non-recurring"]},
    # 5 business mix and underwriting
    {"id": "mix.segment_revenue", "q": 5, "label": "insurance revenue by segment and for the group", "scope": "segment", "where": [ISSUER], "find": [r"Insurance revenue by business segment|Insurance revenue"]},
    {"id": "mix.combined_ratio", "q": 5, "label": "combined ratio of each P&C (re)insurance segment, latest and prior", "scope": "segment", "periods": ["latest", "prior"], "where": [ISSUER], "find": [r"[Cc]ombined ratio( was|\s*\(%\)| of \d| \d| \(property)"]},
    # 6 geography
    {"id": "geo.overseas", "q": 6, "label": "overseas business amount or share", "scope": "segment", "where": [ISSUER], "find": [r"overseas", r"Chaucer|international"]},
    {"id": "geo.by_country", "q": 6, "label": "split by country or region, only as disclosed", "scope": "group", "where": [ISSUER], "find": [r"by geographical|geographical (area|segment|information)", r"by region|regional (breakdown|distribution|origin)"]},
    # 7 investments
    {"id": "inv.yield", "q": 7, "label": "total and net investment yield", "scope": "group", "where": [ISSUER], "find": [r"investment yield", r"return on investment"]},
    {"id": "inv.mix", "q": 7, "label": "investment portfolio by asset class", "scope": "group", "where": [ISSUER], "find": [r"investment portfolio|by investment category|asset allocation"]},
    # 8 events
    {"id": "event.rating_actions", "q": 8, "label": "rating actions before the cut-off", "scope": "agency", "where": [AGENCY], "find": [r"affirm|upgrade|downgrade|outlook"]},
    {"id": "event.other", "q": 8, "label": "management, regulatory or capital events before the cut-off", "scope": "issuer", "where": [ISSUER], "find": [r"resign|appoint|capital increase|issuance of|penalt"]},
]

# a sovereign and the banks exposed to it; items are matched against a project's datasets (by metric) and evidence
SOVEREIGN: list[dict] = [
    {"id": "sov.debt", "q": 1, "label": "general government debt, % of GDP, latest and 5 years earlier", "scope": "sovereign", "where": [STATS], "metrics": ["debt"], "find": [r"government (gross )?debt"]},
    {"id": "sov.deficit", "q": 1, "label": "deficit, % of GDP, latest and trend", "scope": "sovereign", "where": [STATS], "metrics": ["deficit"], "find": [r"deficit"]},
    {"id": "sov.interest", "q": 2, "label": "interest payable, % of GDP or of revenue", "scope": "sovereign", "where": [STATS], "metrics": ["interest", "interest_rev"], "find": [r"interest (payable|expenditure|burden)"]},
    {"id": "sov.maturity", "q": 2, "label": "debt by remaining maturity (refinancing need)", "scope": "sovereign", "where": [STATS], "metrics": ["rmd_le1", "rmd_1_5"], "find": [r"remaining maturity"]},
    {"id": "sov.growth", "q": 3, "label": "real growth, latest and forecast", "scope": "sovereign", "where": [STATS], "metrics": ["growth"], "find": [r"GDP growth"]},
    {"id": "sov.market", "q": 4, "label": "market pricing: yield or spread over a benchmark, with its date window and instrument (fresh)", "scope": "market", "where": [STATS], "metrics": ["yield"], "fresh_days": 45, "find": [r"spread|yield"]},
    {"id": "sov.ratings", "q": 5, "label": "each agency's rating and outlook from its own release, with the date", "scope": "agency", "where": [AGENCY], "per_agency": True, "find": [r"rating|outlook"]},
    {"id": "sov.politics", "q": 6, "label": "budget, political or institutional events before the cut-off", "scope": "sovereign", "where": [ISSUER, AGENCY], "find": [r"budget|government|parliament"]},
    {"id": "bank.exposure", "q": 7, "label": "each bank's holdings of the sovereign's bonds, from the bank's own disclosure, with the accounting basis", "scope": "bank", "where": [ISSUER], "find": [r"sovereign|government bonds"]},
    {"id": "bank.capital", "q": 7, "label": "bank CET1 ratio and its requirement, and the buffer between them", "scope": "bank", "where": [ISSUER], "find": [r"CET1"]},
    {"id": "bank.buffer_vs_shock", "q": 8, "label": "what a stated shock to the bonds would do to the buffer (a computation, with its assumptions)", "scope": "bank", "where": [], "find": []},
]

TEMPLATES = {"insurance": INSURANCE, "sovereign": SOVEREIGN}


def stale(project: dict, metrics: list[str], cutoff: str, max_days: int) -> list[dict]:
    """Market data too old for its use: for each dataset of the given metrics, how old its latest observation is at
    the cut-off. An annual average counts as dated at the year's end. Old data is flagged, never silently used."""
    from datetime import date
    def end_of(p: str) -> date:
        """The last day a period covers: a year, a quarter ("2026-Q3"), a month ("2026-09") or a day."""
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", p):
            return date.fromisoformat(p)
        y, _, rest = p.partition("-")
        m = 12 if not rest else 3 * int(rest[1]) if rest.startswith("Q") else int(rest)
        nxt = date(int(y) + 1, 1, 1) if m == 12 else date(int(y), m + 1, 1)
        return date.fromordinal(nxt.toordinal() - 1)
    out, cut = [], date.fromisoformat(cutoff)
    for did, ds in project.get("datasets", {}).items():
        if ds.get("metric") not in metrics or not ds.get("observations"):
            continue
        last = max(o["date"] for o in ds["observations"])
        age = (cut - end_of(last)).days
        if age > max_days:
            out.append({"dataset": did, "latest": last, "frequency": ds.get("frequency"), "age_days": age, "detail": f"{ds.get('entity', did)} {ds.get('metric')}: latest {last} ({ds.get('frequency') or 'unknown frequency'}), {age} days before the cut-off"})
    return out


def find(pages: dict[str, list[str]], template: list[dict], limit: int = 6) -> dict[str, list[dict]]:
    """Candidate pages for each item: {item id: [{source, page, snippet}]}. A place to read, not a value."""
    out: dict[str, list[dict]] = {}
    for item in template:
        hits = []
        for src, pp in pages.items():
            for i, text in enumerate(pp):
                flat = re.sub(r"\s+", " ", text)
                for pat in item["find"]:
                    m = re.search(pat, flat, re.I)
                    if m:
                        hits.append({"source": src, "page": i + 1, "snippet": flat[max(0, m.start() - 80): m.end() + 160]})
                        break
        out[item["id"]] = hits[:limit]
    return out


AGENCIES = {"am best": r"A\.?\s?M\.? Best", "s&p": r"S&P|Standard & Poor", "fitch": r"Fitch", "moody's": r"Moody"}


def agency_of(text: str) -> str | None:
    for name, pat in AGENCIES.items():
        if re.search(pat, text or "", re.I):
            return name
    return None


def ratings_check(record: dict) -> dict:
    """Every agency the issuer says rates it must be confirmed by that agency's own release (evidence whose source is
    the agency: ``source_type: agency``); otherwise it is an unconfirmed claim."""
    claimed, confirmed = set(), set()
    for e in record.get("evidence", []):
        items = [e["item"]] if isinstance(e.get("item"), str) else e.get("item") or []
        if "rating.by_agency" not in items:
            continue
        src = record.get("sources", {}).get(e.get("source"), {}) or {}
        stype = src.get("type") or e.get("source_type")
        # an agency's own release often does not repeat its name in the sentence: its publisher says who rated
        names = {n for n, pat in AGENCIES.items() if re.search(pat, f"{src.get('publisher', '') if stype == 'agency' else ''} {e.get('value')} {e.get('excerpt')}", re.I)}
        (confirmed if stype == "agency" else claimed).update(names)
    return {"claimed_by_issuer": sorted(claimed), "confirmed_by_agency": sorted(confirmed), "unconfirmed": sorted(claimed - confirmed)}


def coverage(record: dict, template: list[dict]) -> dict:
    """Per question: items evidenced (evidence with ``item``), recorded as gaps (``gaps`` with ``item``) or missing.
    A question is covered only when none of its items is missing; a gap counts as reported, not as answered."""
    have = {}
    for e in record.get("evidence", []):
        for it in ([e["item"]] if isinstance(e.get("item"), str) else e.get("item") or []):
            have.setdefault(it, []).append(e["id"])
    gaps = {g["item"]: g for g in record.get("gaps", []) if g.get("item")}
    qs: dict[int, dict] = {}
    for item in template:
        q = qs.setdefault(item["q"], {"evidenced": [], "gap": [], "missing": []})
        if item["id"] in have and item.get("per_agency") and ratings_check(record)["unconfirmed"]:
            q["evidenced"].append(item["id"])
            q["missing"].append(f"{item['id']}: not confirmed by the agency: {', '.join(ratings_check(record)['unconfirmed'])}")
        elif item["id"] in have:
            q["evidenced"].append(item["id"])
        elif item["id"] in gaps:
            q["gap"].append(f"{item['id']} ({gaps[item['id']].get('reason')})")
        else:
            q["missing"].append(item["id"])
    for q in qs.values():
        q["status"] = "answered" if not q["missing"] and not q["gap"] else "answered with gaps" if not q["missing"] and q["evidenced"] else "gaps only" if not q["missing"] else "incomplete"
    n = len(template)
    return {"questions": qs, "items": n, "evidenced": sum(len(q["evidenced"]) for q in qs.values()),
            "gaps": sum(len(q["gap"]) for q in qs.values()), "missing": sum(len(q["missing"]) for q in qs.values())}
