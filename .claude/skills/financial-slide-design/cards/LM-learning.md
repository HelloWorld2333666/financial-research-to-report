---
id: LM
type: method
layer: Deck
name: How to learn from references, and when a page is finished
aliases: [LEARNING]
refs: ["private: frr-design-library/reports/style-study/"]
---

**Purpose:** the working method behind `ST-style.md` and `DV-devices.md`. Follow it when the user supplies a new reference, a
new device is added, or a page is called plain, ugly or unfinished.

## Learn in this order

1. **Look at all of it, at full size.** Take about ten references at a time. A thumbnail shows layout only; never claim
   type or line detail from one. Keep a count of pages seen at full size.
2. **Take each page apart.** Write down the argument, the reading order, the share of the page given to the exhibit, every
   text size, every mark, what is bold, what is coloured, and every small item that carries information.
3. **Name the method, not the colour.** Ask what would survive a change of palette: the layout, the exhibit, the way the
   conclusion is written on it, the panel beside it. A dark background or a new blue is not a method.
4. **Redraw it with our own evidence** and the deck's own identity. Never copy wording, logos or figures.
5. **Compare side by side** at the same size. List every difference, starting with the largest.
6. **Ask whether the detail is general.** If it would help every page, it goes into shared code with a test over all chart
   types; only what is special to one layout goes into that layout. **Put the fix in the engine or a card**, never in one slide, so the next deck gets it too. Add a test.
7. **Render again and repeat** until the remaining differences are choices that can be defended.
8. **Record it so the image is never needed again:** proportions, positions, sizes, marks, details and a working plan, in
   `PG-pages.md` and `examples/`. Assume no later session will open the reference.
9. **Do not fit one example** (`GN-generalise.md`): try another topic, colour, count and width, and write down the limits.
10. **Depth before breadth.** Finish one device to reference level before starting another.

## Richness test for a page

A page is not finished because its shape has been drawn. Pass every line that applies:

- **Every chart has its own small title, and every colour is explained** (`ST-style.md`, Required on every chart).
- **A second layer of information:** beside the main exhibit there is a panel, side notes or a conclusion band that adds
  something, not a repeat of the chart.
- **The numbers people look for are written:** totals, first and last values, the change that proves the headline.
- **One thing stands out:** one focus colour, one large figure; the rest is quiet.
- **Every block is identified:** a flag for a country, an icon for a concept, a trend disc for a direction.
- **The headline is proved on the page,** and everything it names appears in the exhibit and the panel.
- **The space is used:** no large empty field in the middle, and no small chart in a large module.
- **Nothing touches:** look at every label, flag and leader at full size, even when the QA report has no errors.
- **Details add meaning.** If removing an item loses no information or orientation, leave it out.

## What turned plain pages into better ones (2 December 2026)

| Page | Plain version | What was added |
|---|---|---|
| Stacked area | bands and a legend | totals on top, first values in the bands, the change in the focus band, names and last values at the end, a panel with one big figure and three bold-led points |
| Then-and-now scatter | dots and names | flags as marks, changes on the biggest movers, named halves, a flagged panel |
| Driver tree | boxes of words | an icon in each box and evidence figures as the leaves |
| Contents | a list | numbers, icons, one line per section, a photograph, the current section lit |
| Pyramid | blocks | icons and a side note per row on a leader |
| Numbered points | four columns | icon discs, rules and a conclusion band |

**Still open on these pages:**
- scatter: names and flags collide where points crowd, and its panel leaves out Finland, which the headline names;
- numbered points: in columns the middle is empty (use `rows: true`);
- contents and pyramid: plain, with no figures;
- tree: text sits slightly high in its boxes;
- panel pages: the headline runs to three lines.

## Words are not enough (3 December 2026)

Pages planned from prose alone came out plain. What worked was matching one reference side by side and putting every
difference **into engine code**: spread, arrows, peer flags, caption size, gradient direction. A page type counts as
learned only when its engine drawing has been matched this way and a plan in `examples/` reproduces it. Matched so far:
PG1 to PG36.
Two fresh agents built decks with only the Skill (3 December 2026). Pages of matched types came out well; the rest, and any
page that needs placing by hand (maps, networks), came out weaker.

## Why a correct deck still looked ugly (third blind test, 3 December 2026)

The eight-page deck had no errors and correct totals, but the user rejected its look. The content stayed the same and the
drawing rules changed. The user then accepted it ("acceptable", a pass). It is not a blind pass: the fixes were made after
seeing these pages, so only a new deck on another topic can show that they carry over.

| Fault | Rule now in the engine |
|---|---|
| Amber and brown went muddy when darkened or tinted | `language.ts` (`hueOf`, `isAmber`): clear amber with ink-blue structure |
| Table text small (12 pt), header weak | `compose.ts`: short cells up to 18 pt, dark header band, aligned bordered flags |
| Claims scattered, columns empty | `compose.ts`: panel text up to 18 pt and spread; plain claim columns become light cards |
| Small drawings on conceptual pages | `compose.ts`: path text larger; roadmap, questions, hexes and numbered pages scale to fill |
| Thin lines, raw dates | `charts.ts`: thicker lines; `sayPeriod` writes "Oct 2025" |
| White flag lost on white | `charts.ts`: border on the Japan flag |
| Projections looked like facts | `charts.ts`: dashed on line charts, also for derived series |
| A relative change under a percentage confused readers | `charts.ts`: that row is hidden for rates |
| Empty conceptual pages passed the check | `deck.py`: the unused-space check covers them (openers exempt) |

**Still weak on this deck:** pale cover map; 13 pt narrow column (page 6); sparse page 7; empty panel bottoms; no photographs;
page 5 compares 2022 with 2027 only, which hides Italy's low in 2024-25; page 2 weights five measures equally and its
budget figures are unchecked.

## Approved by the user (4 December 2026): what good looks like now

Three pages were approved. Each is a drawing made for its sentence:
- **Arrows sorted by change** (`arrows`) beside the focus country's path (waterfall): "who grew most".
- **What falls due first, summed and sorted** (`dueBars`) with three large figures on a dark panel: "more due soon than all but one".
- **A disputed figure by area** (`squares`), three settled figures and a duotone photograph on a dark page.
Rejected beside them: a question ring with icons in an empty field; four-country columns with a side panel; a crowded bubble map.
How they were made is in `docs/PROCESS.md`. Copy the method, not the pages.

## The user's choice against mine (4 December 2026, emerging-market deck)

The user picked, from fifteen first versions: two exhibits with arrows; a dark full-page map with circles; arrows with a dark figures panel;
a grid of rings with short cards; a path with pictures. I had redrawn toward exact proof and ended with four pages of the same outline.
- **They chose for the whole deck:** five different shapes, light and dark in turn.
- **They chose forms understood at a glance:** a map says where, rings say how much of a whole, a path says what comes next.
- **I chose for precision on each page:** bars beat rings and maps for comparing, but a deck of them is one page repeated.
Rule: a form that is slightly less exact but says its point at once, with the figures written, beats the exact one that looks like its neighbour.
Accuracy stays fixed: wrong order, contradictions and missing countries are corrected inside the chosen form.

## Honesty

- Say which pages were seen only as thumbnails, what was not tested and which page is weakest, before the user finds it.
- Check every headline on a validation page against its data. A gallery page can still be wrong.
- "No QA errors" means no rule was broken. It does not mean the page looks good.
