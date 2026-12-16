# M3: reasoning checks (2026-12-16)

`app/server/analysis.py` checks what a claim *asserts* against the evidence values, never its wording. Each claim
carries a small structure:

- **change:** direction between two figures
- **driver:** underlying business or one-off
- **threshold:** above or below a requirement
- **rating:** agency action
- **rank:** order of figures
- **cause:** cause and effect, with a cited mechanism

Every figure used must be about the claimed subject at the claimed scope.

## The eight cases in the task book (tests: `app/server/tests/test_analysis.py`)

| Case | Caught as | English and Chinese |
|---|---|---|
| Figures right, direction reversed | `direction` (correct figures do not rescue it) | both |
| Profit up because of a one-off | `one_off` (one-offs ≥ the rise), `one_off_share` (more than half) | both |
| Solvency down but above the requirement, written as a breach | `threshold`; "down and above" together passes | both |
| Group figure used for a subsidiary | `entity_scope` | both |
| Ranking figures from different periods | `period_mix` (and `rank_order`) | both |
| Negative outlook written as a downgrade | `rating_action` (compares rating and outlook before and after) | both |
| Same conclusion repeated in other words | `repeated` (same assertion, across pages and languages) | both |
| Correlation written as cause | `causation` (needs evidence of kind "mechanism") | both |

Each case also has a correct version that must pass.

## On real China Re figures (run 2 record)

| Draft claim | Result |
|---|---|
| Group core solvency fell slightly (153% restated → 152%) and stays far above the 50% minimum (written in Chinese) | passes |
| "China Re Life's core solvency is 152%" | caught: `entity_scope` (152% is the group's figure; Life's is 136%) |
| Ranking of combined ratios: primary P&C, then domestic P&C reinsurance, then Chaucer | caught: `period_mix` (FY 2025 against H1 2026) |
| Half-year profit rose about 15% | passes |

## Not built yet

- Turning a claim's text into its assertion structure (a model or the analyst); the checks need the structure.
- Spotting missing counter-evidence and omissions (a model review, with the program re-computing numbers).
## Wired in (2026-12-16)

- A page plan can carry `claims: [{id, text, asserts}]`, read against the project's evidence through
  `analysis.check_plans`.
- `deck.py status` lists reasoning faults by page. `deck.py apply` refuses while any exists, and `--accept` cannot
  override it.
- The final export (`export.policy`, which the web dialog and the API use) blocks on a `reasoning` item that cannot
  be acknowledged. The dialog shows the page, what the claim says against what the data shows, and the fix.
- Checked end to end on a sandbox copy of the counterparty project: a deliberately wrong claim on page
  c2-performance blocked the export, and `status` reported it.
