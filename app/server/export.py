"""Export policy (Phase 1's rule, now enforced by the server against the saved deck).

- A **draft** can always be exported. If anything below is unresolved, every slide gets a small
  "DRAFT" banner so the file cannot pass for a final report.
- A **final** export is refused while the saved deck disagrees with the data (integrity mismatch:
  re-project or fix the text first), and while any value it shows cannot be traced to a source (evidence
  record missing, derivation broken or circular, dataset value without evidence, figures without a binding).
  Neither can be acknowledged away (M1, 2026-12-15). Everything else that is not certain must be explicitly
  acknowledged: unverified manual edits, placeholders pending research, figures in text without a
  source, and values whose evidence is only reported (not independently verified). Acknowledgements are recorded with the export.

"A final export certifies nothing on its own" (Phase 1): it records what the analyst accepted.
"""

from __future__ import annotations

import hashlib
import io
import json
import re
import zipfile
from datetime import datetime, timezone

import integrity

BANNER = "DRAFT — contains unverified or unresolved content"


def _plural(n: int, one: str, many: str | None = None) -> str:
    return f"{n} {one if n == 1 else (many or one + 's')}"


# fields that change without the evidence changing (when it was fetched, re-checked on the same day)
VOLATILE = {"retrieval", "verified_on", "retrieved_at"}


def reported_digest(project: dict, items: list[dict]) -> str:
    """What a confirmation of reported values covers: the exact evidence records. Any change to one of them,
    or to which records are shown, makes an earlier confirmation stale."""
    ev = project.get("evidence", {})
    body = [[i["evidence"], {k: v for k, v in (ev.get(i["evidence"]) or {}).items() if k not in VOLATILE}] for i in sorted(items, key=lambda x: x["evidence"])]
    return hashlib.sha256(json.dumps(body, sort_keys=True, ensure_ascii=False, default=str).encode()).hexdigest()[:16]


def policy(bundle: dict, deck: bytes | None, plans: list[dict] | None = None) -> dict:
    res = integrity.check(deck, bundle["project"], bundle["sidecar"])
    blocking, acknowledge = [], []
    if plans:  # claims on the pages that contradict their evidence (M3): fixed, never acknowledged
        import analysis  # noqa: PLC0415
        wrong = analysis.check_plans(bundle["project"], plans)
        if wrong:
            blocking.append({"key": "reasoning", "text": f"{_plural(len(wrong), 'claim')} on the pages {'contradicts' if len(wrong) == 1 else 'contradict'} the evidence "
                             f"({', '.join(sorted({w['kind'] for w in wrong}))}). Correct the claims; this cannot be acknowledged.",
                             "items": [{**w, "slide": w["page"], "fix": "correct the claim or the assertion it makes"} for w in wrong]})
    if deck is None:
        blocking.append({"key": "empty", "text": "The project has no deck yet."})
    if res.get("broken"):
        kinds = sorted({b["kind"] for b in res["broken"]})
        blocking.append({"key": "provenance", "text": f"{_plural(len(res['broken']), 'value')} on the saved deck cannot be traced to a source ({', '.join(kinds)}). "
                         "Restore the sources or fix the pages; this cannot be acknowledged. A draft can still be exported.", "items": res["broken"]})
    if res["mismatch"]:
        blocking.append({"key": "integrity", "text": f"{_plural(len(res['mismatch']), 'value')} on the saved deck {'disagrees' if len(res['mismatch']) == 1 else 'disagree'} with the data. "
                         "Re-project from data (or correct the text), save, and export again.", "items": res["mismatch"]})
    if res["unverified"]:
        acknowledge.append({"key": "edits", "text": f"{_plural(len(res['unverified']), 'manually edited value')} not yet verified", "items": res["unverified"]})
    if res["placeholders"]:
        acknowledge.append({"key": "placeholders", "text": f"{_plural(len(res['placeholders']), 'placeholder')} pending research (no data yet)", "items": res["placeholders"]})
    if res["reported"]:  # figures and facts whose source was not independently verified (e.g. taken from a user's file)
        acknowledge.append({"key": "reported", "text": f"{_plural(len(res['reported']), 'value')} shown from sources not independently verified (reported)",
                            "items": res["reported"], "digest": reported_digest(bundle["project"], res["reported"]),
                            "needs": "a confirmation that names who confirms (by), why (reason) and this digest"})
    if res["unsourced"]:
        acknowledge.append({"key": "numbers", "text": f"{_plural(len(res['unsourced']), 'number')} in text without a source", "items": res["unsourced"]})
    return {"integrity": {k: v for k, v in res.items() if not isinstance(v, list)} | {"mismatch": len(res["mismatch"]), "broken": len(res.get("broken", []))},
            "blocking": blocking, "acknowledge": acknowledge,
            "final_allowed_with": [a["key"] for a in acknowledge] if not blocking else None}


def _ack(acknowledged: list, key: str):
    for a in acknowledged or []:
        if a == key or (isinstance(a, dict) and a.get("key") == key):
            return a
    return None


def decide(pol: dict, mode: str, acknowledged: list) -> tuple[bool, str]:
    """``acknowledged``: keys, or objects {key, by, reason, digest}. Reported values need the object form:
    who confirmed, why, and the digest of the exact evidence shown (a confirmation of other evidence, or of
    evidence that has since changed, does not count)."""
    if mode not in ("draft", "final"):
        return False, "mode must be 'draft' or 'final'"
    if any(b["key"] == "empty" for b in pol["blocking"]):
        return False, "nothing to export"
    if mode == "draft":
        return True, ""
    if pol["blocking"]:
        return False, pol["blocking"][0]["text"]
    missing = []
    for a in pol["acknowledge"]:
        got = _ack(acknowledged, a["key"])
        if got is None:
            missing.append(a["text"])
        elif a["key"] == "reported":
            if not isinstance(got, dict) or not str(got.get("by") or "").strip() or not str(got.get("reason") or "").strip():
                return False, "Confirming reported values needs who confirms (by) and why (reason)"
            if got.get("digest") != a["digest"]:
                return False, f"The confirmation covers different evidence (digest {got.get('digest')}, now {a['digest']}): the reported values changed since; review and confirm again"
    if missing:
        return False, "Acknowledge before a final export: " + "; ".join(missing)
    return True, ""


def stamp_draft(deck: bytes) -> bytes:
    """Add a small red DRAFT banner to the top-right corner of every slide."""
    src = zipfile.ZipFile(io.BytesIO(deck))
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as dst:
        for info in src.infolist():
            data = src.read(info.filename)
            if re.fullmatch(r"ppt/slides/slide\d+\.xml", info.filename):
                xml = data.decode("utf-8")
                nid = 1 + max([int(x) for x in re.findall(r'<p:cNvPr\b[^>]*\bid="(\d+)"', xml)] or [1])
                cx, cy = 3_048_000, 228_600  # 320 x 24 px
                sp = (f'<p:sp><p:nvSpPr><p:cNvPr id="{nid}" name="Draft banner"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>'
                      f'<p:spPr><a:xfrm><a:off x="{12_192_000 - cx - 381_000}" y="114300"/><a:ext cx="{cx}" cy="{cy}"/></a:xfrm>'
                      '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="C8102E"/></a:solidFill></p:spPr>'
                      '<p:txBody><a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" anchor="ctr"/><a:lstStyle/><a:p><a:pPr algn="ctr"/>'
                      '<a:r><a:rPr lang="en-US" sz="800" b="1"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:latin typeface="Inter"/></a:rPr>'
                      f'<a:t>{BANNER}</a:t></a:r></a:p></p:txBody></p:sp>')
                data = xml.replace("</p:spTree>", sp + "</p:spTree>", 1).encode("utf-8")
            dst.writestr(info, data)
    return out.getvalue()


def build(bundle: dict, deck: bytes, mode: str, acknowledged: list[str], pol: dict) -> tuple[bytes, dict]:
    """The exported file and the log record that goes with it."""
    unresolved = bool(pol["acknowledge"] or pol["blocking"])
    data = stamp_draft(deck) if mode == "draft" and unresolved else deck
    proj = bundle.get("project") or {}
    record = {"at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "mode": mode, "draft_banner": mode == "draft" and unresolved,
              # the exact saved deck and data this export was judged on
              "deck_sha256": hashlib.sha256(deck).hexdigest(),
              "data_digest": hashlib.sha256(json.dumps({k: proj.get(k) for k in ("datasets", "evidence", "derivations")}, sort_keys=True, default=str).encode()).hexdigest()[:16],
              "acknowledged": [{"key": a["key"], "text": a["text"],
                                **({k: _ack(acknowledged, a["key"]).get(k) for k in ("by", "reason")} if isinstance(_ack(acknowledged, a["key"]), dict) else {}),
                                **({"digest": a["digest"], "evidence": [i["evidence"] for i in a["items"]]} if a["key"] == "reported" else {})}
                               for a in pol["acknowledge"] if mode == "final" and _ack(acknowledged, a["key"]) is not None],
              "integrity": pol["integrity"]}
    return data, record


def log_line(record: dict) -> str:
    return json.dumps(record, ensure_ascii=False) + "\n"
