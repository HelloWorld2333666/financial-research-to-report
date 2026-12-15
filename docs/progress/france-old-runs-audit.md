# France and bank: audit of the old runs (2026-12-16)

Scored against the new sovereign checklist (`checklist.SOVEREIGN`, 11 items), with the label audit
(`sources.audit_labels`) and the freshness check (`checklist.stale`). Information is fixed at the old runs' date
(3 December 2026). No new research went into the scores below.

| | First run (5bf20e) | Repeat run (50f3b5) |
|---|---|---|
| Checklist items evidenced | 8 of 11 | 9 of 11 |
| Missing | ratings, politics, bond shock against the buffer | politics, bond shock against the buffer |
| "verified" that meant the same API fetched twice | 269 | 3,181 |
| "verified" that meant the excerpt was found on a page | 9 | 18 |
| Bank figures taken from a host other than the bank | all of them | all of them |

## The three questions the task book asks about

1. **Bond holdings, €19bn against €55bn.** Not a data conflict but two different things.
   - €19bn (€16bn of it at amortised cost) is BNP Paribas's own Q3 2026 disclosure, read on reposting sites.
   - €55bn is a broker's estimate (KBC Securities), quoted in a blog. Its definition is unknown; it may include
     other exposures or other entities.
   - Both carried the label "verified". A page should show the bank's figure from the bank's own document, and the
     estimate, if shown, labelled as one, with the gap left open.
2. **Spread freshness.** The first run computed the France–Germany spread from 2025 annual-average 10-year yields:
   76 bp, as of a date 337 days before the cut-off. The repeat run quoted 151 bp for 25 November 2026 from a news
   site. For a December 2026 judgement the old average understates the spread by half. `checklist.stale` now flags
   such data automatically; the fresh figure still needs an official daily or monthly source.
3. **Capital buffer.** CET1 12.9% against a 10.45% requirement gives a 2.45-point buffer, but neither run computed it,
   and neither related it to a stated bond shock. Press reports quote a bank sensitivity (a further 0.5-point
   spread widening costs about 0.02 points of CET1); it must be confirmed in the bank's own document before use.

## Primary sources located, not yet read

BNP Paribas's results page (group.bnpparibas, published 2026-10-28) links the full press release and slides on
invest.bnpparibas and cdn-group.bnpparibas.com. Downloading them needs the user's approval.
