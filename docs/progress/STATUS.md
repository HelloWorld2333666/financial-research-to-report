# Development status (task book of 2026-12-15)

Read this first in a new session. Update it at the end of every round.

## Where things are

| | |
|---|---|
| Started from | `origin/main` at `5df8038` |
| Branch | `feature/m0-m1-delivery-gate` (local worktree `../frr-m0m1`; not pushed) |
| Not in this branch | layout batches 5–8 (`feature/layouts-batch-5-6`, `feature/layouts-batch-7-8`, PRs #13 and #14, unmerged) |
| Run records | `docs/progress/runs/*.json` (one file per run: code, data, commands, timings, results, failures) |
| Capability map | `docs/progress/CAPABILITIES.md` |

## Round 1: M0 and M1 (2026-12-15)

**Done**

- M0 baseline (see the run record): front-end 335 passed / 5 skipped; type check 0 errors in app code and 210 in
  vendored GenOffice; build ok; Python 344 passed; headless-Chrome build of 5 pages ok.
- Counterparty rev 4 replayed on a copy: same content as the old renders; export policy matches the old record
  (254 bindings, 24 chart points, 25 figures, 48 reported).
- M1 reproduced, then fixed: deleting cited evidence no longer lets a final export through.
  - `integrity.check` now traces every value a saved page shows and lists problems in `broken`:
    `evidence_missing`, `derivation_missing`, `derivation_cycle`, `input_missing`, `not_recomputable`,
    `no_evidence` (a chart value citing nothing), `value_conflict` (dataset and evidence disagree), `unbound`
    (figures on the deck with no binding, including a missing sidecar). Slide-number fields, lone page numerals,
    empty and decorative text and labels inside a bound chart are not flagged.
  - `export.policy` turns them into a `provenance` blocker. It cannot be acknowledged. Drafts still export.
  - Confirming reported values needs `{key: "reported", by, reason, digest}`. The digest covers the exact evidence
    records shown (fetch times ignored); any change to them makes the confirmation stale.
  - Each export record stores who, why, the evidence ids, the deck's SHA-256 and a data digest.
  - Mismatch messages name the point by its own entity and period, not the chart title (the old message put
    another company's period on a changed value).
  - `process.values` (page digest) now notices unit, entity, period, cited evidence id, source link, excerpt,
    statement, verification, deletion and edit status; fetch timestamps are ignored.
  - Web export dialog: "Confirmed by" and "Why" fields; each blocker shows its page and the fix.
- Tests: `app/server/tests/test_delivery_gate.py` (14 cases, synthetic data).

**Changed files**: `app/server/integrity.py`, `app/server/export.py`, `app/server/process.py`,
`app/web/src/panels.tsx`, `app/web/src/checks.ts`, tests `test_delivery_gate.py`, `test_reported_and_facts.py`,
`test_viz.py` (message wording).

**Known problems, not fixed**

1. FIXED (round 1b): the app's status bar said "Integrity MISMATCH" on the intact counterparty copy. Cause: all 70
   differences were chart marks drawn in other places by today's engine, with every value and label intact. Now a
   chart where at least half the compared marks moved reads as "drawn by an earlier layout" (Redraw); a few moved
   marks (a hand edit, which can distort what they encode) stay a mismatch. The status bar shows the first mismatch.
2. FIXED (round 1b): a copied project folder kept the original id inside; the app then read from and saved to the
   original. The store now serves a project under its folder name, says so, and the next save writes the new id.
3. The counterparty performance chart's title carries one company's period ("FY Jun-26 …") over a chart of several
   companies with different periods. Page content, not the gate.
4. The client-side integrity check (`core/integrity.ts`) was not given the new provenance rules; the server is the
   judge at export, but the editor may still say OK where export will refuse.
5. `deck.py apply --accept` still bypasses process blockers when writing to the canvas. Formal delivery is only the
   final export, which is gated; apply itself does not check provenance.
6. The page digest format changed: every page built before this round reads as "not rendered since its data
   changed" once and must be rebuilt.
7. Derivation cases are tested on synthetic data only: the real counterparty project has no derivations.
8. Not run: rebuilding the counterparty deck from the workbook, and research from a blank task (both M2).

## Round 2 (M2) so far

- `app/server/sources.py`: reads .xlsx with the standard library: shared strings, inline strings (plain and rich),
  formula strings, numbers, booleans, errors, dates; keeps sheet, cell, formula and cached value; reports what it
  cannot read. Numbers written as text are parsed only when the text is a single number. `candidates()` finds figures
  inside text cells with cell, character span, context, row label and column header (dates, links skipped).
  `facets()` records five separate kinds of check; `independent_sources()` counts by original publisher.
- Real check (read-only, local): the original counterparty workbook has 249 cells, all text (204 plain strings, 45
  inline strings), not one numeric cell; the figures sit inside bullet paragraphs. The reader finds 335 located
  candidates, each with its company (row) and topic (column header). Mapping candidates to metrics is not built yet.
- China Re blind run 1 done (2026-12-15, user allowed the downloads): `docs/progress/china-re-blind-run-1.md`.
  - 23 located evidence items, all found verbatim on their page, 4 recomputed; 6 gaps; 1 wrong-company document
    caught.
  - Compared with the old pack only afterwards. One open conflict: 31 Dec 2025 group solvency is 155/189 in the
    annual results and 153/188 when restated in the interim announcement.
  - Run 1 missed the segment combined ratios.
  - `sources.check_record` checks any run record against its saved files.
- Checklist (`app/server/checklist.py`) and China Re run 2 (not blind; `docs/progress/china-re-run-2.md`):
  - coverage went from 10 evidenced, 5 gaps and 4 missing to 16 evidenced, 3 gaps and 0 missing (of 19 items);
  - 43 of 43 excerpts were confirmed;
  - segment combined ratios added, and the solvency minimum is now cited from the 2021 regulation.
- Blind test, Hannover Re run 1 (`docs/progress/blind-hannover-re-run-1.md`):
  - accuracy: 16 of 16 items confirmed, including workbook cells;
  - coverage: 10 evidenced, 10 gaps, 1 missing (no agency-confirmed rating);
  - 7 items had no candidate page (search terms are regime-specific);
  - encrypted PDFs need `cryptography`;
  - a period trap in the workbook ("YTD" means nine months) was caught by reading exact cells.
- Next in M2:
  - split checklist items into finer parts (stake, each agency);
  - give the counterparty workbook candidates a mapping step;
  - a sovereign template for France;
  - a blind company not used before;
  - turn the research steps into a project command, so it is not only Claude Code doing them.

## Commands to reproduce

```bash
cd ../frr-m0m1
.venv/bin/python -m pytest -q
cd app/web && node_modules/.bin/vitest run && node_modules/.bin/tsc --noEmit -p . | grep -c '^src/' && node_modules/.bin/vite build
# sandbox server on copies of projects (never the originals):
.venv/bin/python app/server/service.py --port 8795 --projects <scratch>/projects
curl -s http://127.0.0.1:8795/api/projects/<copy-id>/export
```

`node_modules`, `.venv`, `vendor/genoffice/src` and `app/server/projects` are symlinks in the worktree (not tracked).

## Next

- Round 2 (M2, M3): China Re from the company name only, first run without the old evidence pack; then compare with
  its 35 evidence items and 7 gaps. France and bank counter-example tests.
- Problems 1 and 2 were fixed in round 1b (commit after aecd799).
