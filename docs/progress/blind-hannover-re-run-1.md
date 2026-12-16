# Blind test, Hannover Re run 1 (2026-12-15): result

Inputs and scoring were frozen beforehand in `blind-hannover-re.md`. Template: `checklist.INSURANCE` at commit
`3aff7f1`, not edited during the run. Executor: Claude Code in this session (web search, the project's code).
No paid services.

## Sources

| Source | Type | Identity check |
|---|---|---|
| Annual Report 2025, Hannover Re Group (210 pages, AES-encrypted PDF) | issuer | page 1: "Annual Report 2025 Hannover Re Group" |
| Quarterly Statement as at 30 September 2026 (19 pages, encrypted PDF) | issuer | page 1 title |
| Financial supplement Q3 2026 (.xlsx, 7 sheets, 1,309 cells) | issuer | linked from the issuer's Q3 release; every cell read, none unreadable |
| AM Best release (Business Wire) | agency | **not accessible**: connection refused and reset; an aggregator repost was not used (run rule) |

## Scores (frozen rules)

| Measure | Result |
|---|---|
| Accuracy | 16 of 16 evidence items confirmed: text on its page, workbook values in their cells |
| Recomputed | 2 of 2: FY2025 net income change +13.4%; 9M 2026 net income change +6.91% |
| Coverage (20 items) | 10 evidenced, 10 gaps (each with a reason), 1 missing part: no rating confirmed by an agency |
| Ratings | S&P AA- and A.M. Best A+ are the issuer's statement only; both are listed as unconfirmed |
| Entity, period and inference errors | none found. One near-miss was caught (below). |

**Key figures found**

- Solvency II ratio: 256% at 31 Dec 2025 and 242% at 30 Sep 2026 (Q3 statement, p.2; 256.4% in the annual report).
- Group net income: EUR 2,641.5m in FY2025 (+13.4%); EUR 2,100.6m in 9M 2026, against EUR 1,964.8m in 9M 2025
  (+6.9%).
- P&C reinsurance combined ratio: 83.7% in 9M 2026, against 86.0% in 9M 2025 (same-period comparison).
- Return on investment: 3.7% in 9M 2026, against 2.8% in 9M 2025.
- ROE: 21.1% in 9M 2026; 21.4% in FY2025.
- Talanx AG holds 50.2%.

## Findings

1. **Encrypted PDFs.** Both reports are AES-encrypted (no password needed to open). The project's PDF setup could
   not read them, so `cryptography` is added to the `pdf` dependencies in `pyproject.toml`. This run used a scratch
   environment to leave yours unchanged.
2. **Template fit.** The search terms followed Chinese and Hong Kong filing wording. Seven items got no candidate
   page, for example "Solvency II ratio" against "solvency adequacy ratio", "Group net income" against "net profit
   attributable", "return on investment" against "investment yield", and no "Stock Code". The structure held: the
   same 8 questions and 20 items applied without change. Search terms need per-regime variants (run 2 work).
3. **A near-miss on periods, caught.** In the workbook, the column labelled "YTD" under 2025 holds nine months 2025
   (it equals Q1+Q2+Q3), not the full year. A compact printout that dropped empty cells also shifted the equity row.
   Reading by exact cell, and recomputing (Q1+Q2+Q3 = YTD; the published +6.91% from U11/K11), caught both. No
   wrong value entered the record.
4. **The capital rule is not cited.** The issuer's "> 200%" is its own target, not the Solvency II requirement. The
   directive text was not fetched, so this is a gap, not an answer.
5. **Agency confirmation is the weak point** in both cases: S&P was unconfirmed for China Re, and AM Best's release
   was not reachable here.

## Next (run 2, not blind)

- Add per-regime search terms (Solvency II, IFRS 17 wording, German issuer reports) and re-measure how many pages
  the checklist finds.
- Cite the Solvency II requirement from the directive.
- Try the agency releases again, or ask the user for access.

## Run 2 (2026-12-15, not blind: search terms changed after run 1)

- **Search terms per regime** (`checklist.py`, no issuer named; tested): Solvency II ratio and SCR coverage,
  "Group net income", "return on investment", listings by exchange and ISIN, combined-ratio table rows, regional
  breakdowns, subsidiary lists.
- **Candidate pages:**
  - Hannover Re: items with no candidate page fell from 7 to 1. The one left is the capital rule, which by design
    comes from the regulation, not the filing.
  - China Re: 3 left (stake, agency rating, rule). Its covered items are unchanged.
- **Wrong candidates show why `find` never records a value.** GDP by region and employees by region came up for
  "country split", and market-wide catastrophe losses for "one-offs".
- **Rule cited:** Solvency II Directive 2009/138/EC, Article 100: "hold eligible own funds covering the Solvency
  Capital Requirement". The recital calibrates the requirement to 99.5% over 12 months. EUR-Lex refuses scripted
  downloads, so the passages were copied verbatim from the page as read in a browser, and the record says so.
- **Agency release:** still not accessible (Business Wire 403 in the browser as well). The user could supply it.
- **Score:** 18 of 18 confirmed; coverage 12 evidenced, 8 gaps, 1 missing (agency confirmation), against
  10 / 10 / 1 in run 1.
