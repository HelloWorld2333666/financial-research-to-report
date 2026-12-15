# China Re blind run 1 (2026-12-15): result and comparison with the old pack

Inputs and scoring were frozen beforehand in `china-re-blind-run.md`. All figures below come from China Re's public
filings on HKEXnews and from AM Best's public release.

## How the run was done (honest scope)

- **Executor:** Claude Code in this session, using web search to find documents and the project's code to read and
  check them. It is not yet an autonomous system feature: no project command runs these steps on its own.
- **Documents found:**
  - the 2025 annual results announcement (30 March 2026, 74 pages);
  - the 2026 interim results announcement (28 August 2026, 71 pages);
  - AM Best's rating release of 3 December 2026.
- **Rejected source:** one search result labelled as China Re's interim results was another insurer's announcement
  (stock code 1339). The source-identity check on page 1 caught it.
- **Checks run** (by `sources.check_record`, now in the repository):
  - 23 of 23 excerpts appear verbatim on their stated page;
  - 4 of 4 derived figures recompute: both group solvency ratios and the two profit changes;
  - all three source files match their recorded SHA-256.
- **Not done:**
  - the full annual and interim reports were not downloaded;
  - the investment and IFRS 17 segment pages were not extracted;
  - no S&P source was fetched;
  - no second, independent source confirms the financial figures (they come from the company only).
- **Time:** about 25 minutes of tool calls. User minutes and cost were not measured; no paid services were used.

## Answers to the eight questions

| # | Question | Result |
|---|---|---|
| 1 | Entity and group | **Partly answered.** China Reinsurance (Group) Corporation, HKEX 1508, listed 26 Oct 2015. It holds 64.3% of China Continent Insurance. AM Best names China Investment Corporation as the ultimate parent. **Gap:** the controlling shareholder's percentage was not found in the documents read. |
| 2 | Ratings by entity | **Answered for AM Best.** FSR A (Excellent) and long-term ICR a+, outlook stable, affirmed 3 Dec 2026, for the group company and five named subsidiaries. **Gap:** S&P "A" is only the company's own statement; the rated entity, outlook and date are not confirmed. |
| 3 | Solvency | **Answered.** At 30 Jun 2026 the group was core 152% and aggregated 185%; by unit: China Re P&C 143/220, China Re Life 136/183, China Continent 252/287. Unaudited. **Open conflict** on 31 Dec 2025 (below). |
| 4 | Earnings | **Partly answered.** Net profit attributable to the parent: RMB 7,187m in H1 2026 (+15.1%) and RMB 9,771m in FY 2025 (−7.4%). **Gap:** the IFRS 17 insurance service result and one-off items were not extracted. |
| 5 | Business mix | **Answered (H1 2026).** Insurance revenue RMB 52,449m. By segment, before eliminations: P&C reinsurance 22,952, life and health reinsurance 6,311, primary P&C 24,568. |
| 6 | Geography | **Gap (not disclosed in the pages read).** Overseas P&C and Chaucer sit inside the P&C reinsurance segment, with no separate amount and no country split. Not inferred. |
| 7 | Investments | **Partly answered.** Total investment yield 2.29% (H1 2025: 2.51%); net yield 1.66% (1.91%). **Gap:** portfolio mix not extracted. |
| 8 | Recent events | **Partly answered.** Rating affirmation on 3 Dec 2026 and the interim results. **Gap:** no management or regulatory events searched. |

## Comparison with the old pack (35 evidence items, 7 gaps), opened only after run 1 was saved

| Type | Items |
|---|---|
| **Agrees** | FY2025 net profit attributable (9,771m); the reasoning on geography (no country split; do not allocate overseas business to countries). |
| **Open conflict (both sourced)** | Group solvency at 31 Dec 2025: the annual results give core **155%** and aggregated **189%** (core capital 113,065, minimum capital 73,126). The interim announcement restates the same date as **153%** and **188%** (core capital 112,664, minimum capital 73,591). The pages read give no reason for the revision. Both packs cite correctly; a page should show the later figure and say it was revised. Either way the conclusion holds: both ratios stay far above the 50% core and 100% aggregated thresholds. |
| **Missed by run 1** | Combined ratios by segment (domestic P&C reinsurance 95.98%, overseas P&C and Chaucer 81.19%, primary P&C 99.17%), which matter most for a reinsurer's credit. Also ROE, total income, FY2025 insurance revenue and total assets, the controlling shareholder (annual results p.59), the IFRS 17 basis statement, agricultural decline and catastrophe losses. |
| **Different period** | Segment revenue: the old pack uses FY2025, run 1 uses H1 2026. |
| **New in run 1** | H1 2026 figures; solvency by subsidiary; AM Best's own release (closes the old gap "ratings issuer-reported only" for AM Best), with ICR a+, stable outlook, the five rated subsidiaries and the ultimate parent; investment yields. |
| **Still unconfirmed in both** | S&P rating details; C-ROSS minimums cited from the rules (the old pack lists this as a gap; run 1 used the thresholds without citing the rule: **to fix**); shareholder support; risk disclosures. |
| **Old pack locators** | All 32 of its excerpts from the annual results appear verbatim on their stated page (checked with the same code). |

## What this says about the system

- Reading, locating and checking work on real filings: every excerpt was found on its page, a wrong-company document
  was caught, and recomputation works.
- The weak part is coverage, not accuracy. Run 1 has no question-to-evidence checklist driving extraction, so it
  missed the combined ratios, which a credit reader needs first. Next: turn the eight questions into required metrics
  per sector (for insurers: combined ratio by segment, solvency against the rule, ratings by agency and entity) and
  report coverage per question.
- A rule I used (solvency thresholds) has no cited source. That breaks the project's own standard, so it is listed as
  a fix.
