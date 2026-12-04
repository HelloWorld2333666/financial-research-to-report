# How a report is made

**Goal:** turn a broad finance question into a few clear pages that can be trusted and changed without starting again.

One path, six steps. `deck.py status <id>` shows where a report is and what is missing. A person decides at steps 1, 3, 4 and 6.

| Step | Do | Left behind | Done when |
|---|---|---|---|
| **1 Brief** | Write who reads it, what they must decide, the scope, 2–8 questions and the page limit | `brief.json` | a person approves it |
| **2 Evidence** | Get data and facts; check sources; **look for newer figures and for evidence against the likely answer**; note what cannot be found | datasets and facts in the project | there is evidence for each question, or a gap |
| **3 Story** | One message per page, the questions it answers and the evidence it may use | `plans/deck.json` | each question has a page or a stated gap; a person approves it |
| **4 Pages** | Draw three or more versions of each page, as different as possible; show all on one sheet (`choices`); **the person picks one per page** (`pick`) | `plans/<page>.json` | each page says its message and uses only its evidence |
| **5 Check** | Draw the chosen pages; **have someone see only the picture** (`review`) to find errors; fix them inside the chosen form | `built.json`, PNG files | no errors, nothing unfinished |
| **6 Deliver** | Accept, export; for a change run `impact` and redo only those pages | editable slides, `approvals.json`, `run-log.jsonl` | a person accepts the pages |

If an approved brief, story, page or **number** changes, it must be checked and approved again.

Data online can be revised. The project folder keeps the values that were used; repeat a report from that folder, not from a new download.

## Commands

All start with `.venv/bin/python app/server/deck.py`.

| Step | Command |
|---|---|
| 1 | `new --title "…"`; write `brief.json` in the project folder; `approve <id> brief --by "name"` |
| 2 | `eurostat`, `table`, `facts`, `fact`; IMF: `app/server/imf.py create --project <id> …`; then `profile <id>` |
| 3 | write `plans/deck.json`; `approve <id> story --by "name"` |
| 4 | `start <id> --part 1` (then 2, 3); `layouts "<message>"`; `guide <id> <layout>`; write the page plans |
| 4, choosing | `variants <id> <page>` for each page; `choices <id>`; show it; `pick <id> p1=a p2=b … --by "name"` |
| 5 | `build <id>`, look at every PNG, fix |
| 6 | `approve <id> pages --by "name"`; `apply <id>`; for a change: `impact <id> <dataset, fact, question or page>` |

## The two files that join research to pages

```json
{"reader": "credit committee", "decision": "keep or cut the limit", "scope": "France, 2019–2027", "pages": 5,
 "questions": [{"id": "q1", "question": "Is the debt still rising?"}]}
```

```json
{"title": "…", "slides": ["p1"],
 "storyboard": [{"slide": "p1", "role": "evidence", "message": "the page title", "answers": ["q1"], "evidence": ["ds.*.debt"],
                 "techniques": ["T14"], "choice": "why this chart", "picture": {"none": "the chart fills the page"}}],
 "gaps": [{"question": "q2", "reason": "not_disclosed", "note": "what is missing"}]}
```

`evidence` names datasets or facts one by one, or a family with `*`. A page without evidence (a concept) says why in `conceptual`.
`picture` is required on every page: an illustration found with `deck.py art` (`use`, `shows`, and `mood` when it is not neutral) or `none` with the
reason. The rule is in `cards/S2-imagery.md`.
Openers use the role `cover`, `divider`, `contents`, `section`, `agenda` or `closing`.
Gap reasons: `not_disclosed`, `not_found`, `not_comparable`, `needs_verification`, `out_of_scope`.

One page has the role `synthesis`: it answers the decision and needs `against`, the evidence that speaks against it.

## Why pages came out careless, and what stops it

Careless pages were made in one go: a sentence, a familiar chart, a check for errors, done. The pages the user approved (4 December 2026)
went through five things, now required:

1. **The drawing proves the title.** Say what must be seen first, what the data is like, why this form (`fit`).
2. **Enough data.** Four countries made France the largest rise; eleven showed Finland was larger. Widen the data before drawing.
3. **Three versions side by side,** one made for this page (`variants`).
4. **A fresh look.** A reviewer sees only the PNG and reference pages (`review`). Use it to find errors, contradictions and unproved titles. Its score does not choose the form: polishing for a score turned five different pages into four flag tables.
   **Choose the set, not the page:** put all versions of all pages on one sheet and pick the versions that make the clearest *series*: each page recognisable by its shape alone (where: map; share: rings; who moved: arrows; how: path), light and dark in turn, one picture page. Keep that choice and fix only errors.
5. **Redesign,** with a new drawing when none fits. Changing only colours is not a redesign.

Concept pages with little data use a picture that does a job (`cards/S2-imagery.md`), not icons in an empty field.
`start` and `guide` must be read. Sending their output away makes the receipts worthless: it happened once.
The program checks that these steps happened. It cannot see beauty: **the user decides what is good.**

## Good to know

- `eurostat` takes a few minutes. Wait for it to finish; until then `status` shows no data.
- Country borrowing rates come with `--metrics fiscal` (yearly). `yield_curve` is for the euro area only.
- Day numbers in a title or text count as figures and are refused: write the month, and put the day in the source line.
- A fact's excerpt needs at least four words and must contain the value. Units: `%`, `bp`, `€ bn`, `€ m`, `US$ bn`.
- `verified` means the words were found on that page. It does not mean the page is right: compare two sources for key figures.
- A small-panels page needs every part for every country.

## What "can be repeated" means

Another person or AI, given the same brief and this page, gets the same key figures, supported messages and pages that pass
the checks. The pages need not look identical.

## Kept for old projects, not part of this path

`compose_deck`, `design_slide`, `find_layout_references`, the `modules/` and `knowledge/` recipes, and `editor/`.
The `frr` command (`src/frr/`) is a separate, company-only research record.
