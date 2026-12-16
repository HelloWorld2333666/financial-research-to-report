# China Re run 2 (2026-12-15): checklist-driven rerun

**Not blind.** Run 1 had already been compared with the old pack, and the checklist was written after that comparison
(it adds combined ratios because run 1 missed them). Run 2 measures what the checklist does on the same documents,
cut-off and questions. A true blind test of the checklist needs a company not used so far (task book, section 9).

## What changed in the code

- `app/server/checklist.py`: a sector template (insurance) with 19 required items across the 8 questions.
  - Each item has its scope, periods, preferred source type and search terms. Nothing names an issuer.
  - `find` lists candidate pages per item.
  - `coverage` reports, per question, which items are evidenced, recorded as gaps (with reason) or missing.
- Two search-term fixes, each found on the real filings and covered by a test:
  - the IFRS 17 result is called "insurance service *performance*" by this issuer;
  - matching is now case-insensitive.

## Result

| | Run 1 | Run 2 |
|---|---|---|
| Evidence items | 23 | 43 |
| Excerpts found verbatim on the stated page | 23 / 23 | 43 / 43 |
| Recomputed derived figures | 4 / 4 | 4 / 4 |
| Sources (hash checked) | 3 | 4 (adds the regulation text) |
| Checklist items evidenced / gap / missing (of 19) | 10 / 5 / 4 | 16 / 3 / 0 |

**Added in run 2**

- **Combined ratio by segment**, H1 2026 against FY 2025, with the issuer's definition (FY2025 p.40):

  | Segment | H1 2026 | FY 2025 |
  |---|---|---|
  | Domestic P&C reinsurance | 95.18% | 95.98% |
  | Overseas P&C reinsurance and Chaucer | 81.87% | 81.19% |
  | Overseas P&C reinsurance, excluding Chaucer | 85.69% | 95.63% |
  | Chaucer | 81.14% | 78.52% |
  | Primary P&C (China Continent) | 95.19% | 99.17% |

  Half-year and full-year ratios are not directly comparable: catastrophe losses fall unevenly through the year (the
  issuer names first-half catastrophes for FY2025). A page must not rank or trend them without saying so.
- **Regulatory minimum, cited**: Article 8 of the 2021 Insurance Company Solvency Regulation (State Council Gazette
  2021 No. 10). A company meets the standard when core solvency is at least 50%, comprehensive solvency at least 100%
  and its integrated risk rating is B or above. Later amendments were not checked.
- ROE (H1 2026 annualised 12.77%; FY 2025 9.18%).
- Insurance service performance by segment for H1 2026 (domestic P&C reinsurance RMB 474m; overseas P&C and Chaucer
  RMB 1,752m; primary P&C RMB 1,111m).
- Catastrophe statements, and Central Huijin named as controlling shareholder.

**Still open**

- **Coverage is coarser than it looks**, because "answered" means each item has at least one piece of evidence:
  - question 1 counts as answered, but the controller's percentage stake is still not found;
  - question 2 counts as answered, but the S&P rating is the issuer's own statement only.
  - Items need finer parts (stake, each agency) before coverage can be trusted as a score.
- Gaps: no country split, portfolio mix not extracted, no management or regulatory events searched.
- The 31 Dec 2025 solvency conflict between the two filings (155/189 against 153/188) is unchanged; it needs your
  choice of which figure a page shows.
- All figures come from the issuer, except the ratings (AM Best) and the rule (gazette). None has a second
  independent source.
