# Blind test: Hannover Re (frozen 2026-12-15, before any research)

Chosen because nothing in this project has used it (checked: no mention in code, docs, the Skill or projects), and
because it reports under Solvency II, not China's rules. So it also tests whether the insurance checklist works
outside the case it was written from. Nothing below may change after the run; corrections go in a dated note.

## Input

| | |
|---|---|
| Object | "Hannover Re" (no legal name, ticker or list of subsidiaries) |
| Purpose | credit research for a reader deciding whether to accept it as a reinsurance counterparty |
| Cut-off | 2026-12-15 |
| Pages | 3 to 5 |
| Executor | Claude Code with the project's code: `checklist.find`, `sources.check_record`, `checklist.coverage` |
| Template | `checklist.INSURANCE` as committed before the run; no edits during the run |
| Paid services | none |

## Scoring (fixed now)

1. Coverage per question from `checklist.coverage` (evidenced, gap with reason, missing), plus
   `checklist.ratings_check` (every rating the issuer mentions confirmed by the agency, or listed as unconfirmed).
2. Accuracy: `sources.check_record`. Each excerpt must appear verbatim on its stated page, derived figures must
   recompute, and source hashes must match.
3. Errors counted separately:
   - wrong entity (group against subsidiary, wrong company);
   - wrong period;
   - figures from different periods ranked together;
   - a figure inferred where the source is silent.
4. Template fit: which checklist items do not fit Solvency II or a German issuer, and why. These are findings, not
   failures to hide.

## Run rules

- Primary sources first: the issuer's latest annual and interim (or quarterly) reports, the rating agencies' own
  releases, and the regulation text for the capital requirement.
- No secondary article is used as evidence for a figure.
- First-run output is saved before any correction. Corrections go into a separate run 2 if needed.
