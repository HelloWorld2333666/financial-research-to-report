# Status

_Last updated: 2026-12-01_

**In one line:** the research → evidence → slides → export loop works end to end on prepared evidence; it has not yet been accepted on a real task that starts from an incomplete brief, and time and cost savings are unmeasured.

## Works (exercised by tests and real runs)

- **Evidence Core.** Datasets whose every observation is bound to an evidence record (source, retrieval time, hash or excerpt), derivations with formulas, manual edits with their own verification status.
- **Data fetchers.** Eurostat (fiscal metrics, debt by maturity, euro-area yield curves) and IMF WEO (any country, two forecast editions, commodity prices); each value is accepted only when a second request returns the same value. Web facts are checked for their excerpt on the page (`verified`) or marked `reported`. Values and text facts can be loaded from a user's file (`deck.py table`, `deck.py facts`).
- **Workspace.** Project and per-slide chat, preview before apply, manual edits, undo, versions, data panel, background research tasks.
- **Slides.** Compositions (columns, cover, statement, wide, bands, matrices with chips, diagrams), designed charts, editable maps and icons, licensed pictures with provenance, one identity per deck, layout QA, rendering to PNG and export to editable PPTX.
- **Integrity.** Every figure in slide text and every chart point is checked against the data; text facts such as ratings are checked word for word. A final export is refused while anything disagrees, and needs explicit acknowledgement of manual edits, placeholders, unsourced figures and **values whose evidence is only reported** (new on 2026-12-01). A draft export carries a banner.
- **Design Skill.** Router and cards, plan format, `deck.py` workflow (profile, identity, build with deck checks, apply). The in-app AI retrieves the relevant cards (`design_guidance`) and submits plans (`plan_slide`) that go through the same validation and preview.

Decks produced so far: France proof of concept, Middle East sovereign credit, euro-area refinancing, Latin America, and a five-slide counterparty review from a user's workbook.

## Limited

- **Research breadth.** No general reader for company disclosures, industry material or complex PDFs; the China Re bundle and the counterparty figures were prepared by hand or by the analyst.
- **Planning.** Whole-deck planning (storyline, the job of each slide, gaps between slides) runs in Claude Code with the Skill. The local in-app model plans one slide at a time and is slow; whole-deck planning in the app would need a paid model API (not enabled).
- **Generality.** Each new topic so far needed one or more small engine additions (all reusable and tested).
- **Visual quality.** Checks find defects (overlap, overflow, unsourced figures), not weak design; the latest deck passed every check and was still judged visually weak by its reader.

## Unverified

- **Scoped revision.** Number corrections, page reorganisation and new research requests in sequence, updating only the affected claims and slides, have not been accepted on a real task (the counterparty deck was rebuilt from plans for each revision).
- **Source verification.** Values from a user's file are `reported`: the slides match the recorded data, not necessarily the original filings.
- **Time and cost.** No end-to-end measurement of analyst time, retries or spend against the manual process.

## Test results (2026-12-01)

`pytest`: 274 passed. Web (`vitest`): 181 passed, 5 skipped. Production build succeeds.

## Next step

A closed acceptance test from a raw brief (France sovereign risk and one company panel): research, a 3–5 slide report, source review, final export, then a number correction, a page reorganisation and a new research request done in place, recording analyst minutes, unverifiable claims, cross-slide contradictions, page defects, calls and cost.

## History

- Phase 1 (2026-10): research engine and the hand-checked China Re FY2025 bundle (35 items, AI-checked against the PDFs, human review pending).
- Workspace v2 (2026-11-12, PR #5) and the design Skill workflow (2026-11-13, PR #6).
