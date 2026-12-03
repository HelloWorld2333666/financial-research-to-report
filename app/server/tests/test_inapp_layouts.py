"""The in-app AI can find, read and plan with every layout (scripted model: no network, no Ollama)."""
import json
import sys
from pathlib import Path

import pytest

pytest.importorskip("pydantic_ai")
from pydantic_ai.messages import ModelResponse, TextPart, ToolCallPart  # noqa: E402
from pydantic_ai.models.function import FunctionModel  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import agent as A  # noqa: E402
import reading  # noqa: E402
from projects import ProjectStore  # noqa: E402

HEX = {"claim": "Four things decide the price", "composition": {"kind": "hexes"}, "tone": "dark",
       "objects": [{"id": "c", "kind": "text", "role": "exhibit", "text": "Price"},
                   *[{"id": f"t{k}", "kind": "text", "role": "body", "text": "words", "step": {"k": k, "icon": "coins"}} for k in range(1, 5)]]}


def run(tmp_path, calls):
    store, seen, got = ProjectStore(tmp_path), list(calls), []
    pid = store.create("blank", "t")["project"]["id"]

    def model(messages, info):
        for p in messages[-1].parts:
            if p.part_kind == "tool-return":
                got.append(p.content)
        return ModelResponse(parts=[ToolCallPart(*seen.pop(0))] if seen else [TextPart("done")])
    A.create_agent(store, FunctionModel(model)).run_sync("x", deps=A.Deps(A.WorkspaceState(project=pid)))
    return got


def test_find_read_plan(tmp_path):
    g, guide, plan = run(tmp_path, [("design_guidance", {"objective": "the factors that decide the price", "items": 4}), ("layout_guide", {"layout": "hexes"}),
                                    ("plan_slide", {"plan": HEX, "layout": "hexes"})])
    assert g["layouts"] and "hexes" in guide["guide"] and "composition" in guide["guide"]
    assert plan["kind"] == "plan_request" and plan["plan"]["tone"] == "dark" and plan["plan"]["layout"] == "hexes" and plan["plan"]["objects"][2]["step"]["k"] == 1
    assert not any(o.get("role") == "source" for o in plan["plan"]["objects"])  # no values, so nothing is called verified


def test_unread_unnamed_wrong_and_unknown_are_refused(tmp_path):
    for calls, word in (([("plan_slide", {"plan": HEX, "layout": "hexes"})], "layout_guide"), ([("plan_slide", {"plan": HEX})], "needs its guide"),
                        ([("layout_guide", {"layout": "funnel"}), ("plan_slide", {"plan": HEX, "layout": "funnel"})], "does not draw"),
                        ([("plan_slide", {"plan": {**HEX, "composition": {"kind": "zzz"}}})], "Unknown composition"), ([("layout_guide", {"layout": "zzz"})], "no layout")):
        r = run(tmp_path, calls)[-1]
        assert r["kind"] == "error" and word in r["message"], word


def test_a_thin_page_says_so_and_basic_plans_still_work(tmp_path):
    r = run(tmp_path, [("plan_slide", {"plan": {"claim": "c", "composition": {"kind": "columns", "params": {"columns": [{"span": 12, "slots": ["a"]}]}},
                                                "objects": [{"id": "a", "kind": "text", "role": "body", "slot": "a", "text": "x"}]}})])[-1]
    assert r["kind"] == "plan_request" and r["not_finished"] and "Not finished" in r["summary"]


def test_every_layout_is_accepted_and_its_brief_is_complete():
    for r in reading.catalogue():
        b = reading.brief(r["id"])
        ex = json.loads((reading.SKILL / f"examples/{r['example']}.json").read_text())
        assert ex["composition"]["kind"] in reading.kinds(), r["id"]
        assert json.dumps(ex, ensure_ascii=False) in b and "items:" in b, r["id"]
        assert len(b) <= len(reading.guide(r["id"]))
