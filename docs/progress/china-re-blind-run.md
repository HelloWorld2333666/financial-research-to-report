# China Re blind run: frozen inputs and scoring (written before the run)

Frozen on 2026-12-15, before any research and before opening the old evidence pack (`research/china_re/`).
Nothing here may be changed after the run to fit the results; corrections go in a dated note at the end.

## Input

| | |
|---|---|
| Object | "China Re" (nothing else: no stock code, no legal name, no list of subsidiaries) |
| Purpose | credit research on the company, for a reader deciding whether to accept it as a reinsurance counterparty |
| Cut-off | 2026-12-15 (information published after this date is out of scope) |
| Pages | 3 to 5 (decided by the evidence found) |
| Not allowed in the first run | `research/china_re/*`, earlier China Re pages or notes, memory of their contents |
| Executor | Claude Code with the project's own fetching and reading code; every step logged in a run record |
| Paid services | none |

## Questions the run must answer or mark as a gap

1. Which legal entity is the counterparty, and how does it relate to the group (parent, listed company, operating
   reinsurers, ownership)?
2. Which entity does each rating cover (agency, rating, outlook, date)?
3. Capital: solvency ratios on the regulator's basis (comprehensive and core), against the requirement, group and
   subsidiary separately where disclosed.
4. Earnings: profit, insurance service result and investment result under IFRS 17, latest full year and half year,
   with the change; one-off items named.
5. Business mix: segments (property and casualty, life and health, primary insurance, other) and the share of each.
6. Geography: domestic versus overseas business, and any country split actually disclosed.
7. Investments and liquidity: portfolio mix and any material risk disclosed.
8. What changed recently (rating actions, regulatory or management events) before the cut-off.

## Scoring (fixed before the run)

For each question: **answered** (each figure or fact traceable to a document, page or cell and a verbatim excerpt),
**gap** (with the reason: not disclosed, not found, not accessible, not comparable, needs review) or **wrong**
(contradicted by a source). Separately count: figures found, figures independently confirmed (a second original
source or a recomputation), entity or period errors, conflicts left open.

Comparison with the old pack happens only after the first run is saved, item by item: agrees, missed, basis
differs, new, still unconfirmed. The old pack is itself awaiting human review and is not treated as the truth.

## Decisions needed from the user before running

- Permission to download the public filings found (stock exchange announcements and annual or interim reports, as
  PDF) into a scratch folder outside the repository.
