---
id: PG
type: pages
layer: Slide
name: Page recipes (proportions, positions and details), usable without any reference image
aliases: [RECIPES]
refs: []
---

**Purpose:** everything needed to rebuild the studied page types **without opening a reference**. Positions are shares of
the page width (W) and height (H), read by eye from 20 reference pages, so treat them as about 1–2% accurate. Where the
engine sets a position itself, the recipe is the target to check the render against. Working plans are in `examples/`.

## The frame every page shares

| Item | Where and how |
|---|---|
| Margins | left and right 5% W; headline starts at 4–8% H; source at 95% H |
| Headline | very bold serif, 24–25 pt on a 7.5-inch-high page, line height about 1.1; two lines is normal, three only beside a panel |
| Subtitle (optional) | sans regular, 14–16 pt, directly under the headline; hairline under it |
| Exhibit header | starts at 22–28% H; bold 14 pt, unit regular, hairline under it across the exhibit |
| Exhibit | 30–88% H; it fills its column |
| Footnotes | numbered, 8 pt, above the source |
| Source | 8 pt, bottom left |
| Right panel | 22–35% W, full page height or from the exhibit header down; light grey, text 16 pt; link disc on its left edge at the panel title's height, diameter 3–4% W with a white ring |
| Gaps | 2–3% W between columns; a thin vertical rule where two exhibits differ in subject |

## Recipes

Each has: the layout, the marks, the details that make it rich, and the plan to start from. **Not built** means the
engine cannot draw that part: use the stated fallback and say so.

**PG1 Two exhibits of different kinds** (survey shares and a trend)
- Layout: left 43% W, right 44% W, a vertical rule between. Left is cut again: two rings on top, two bars below, a rule between.
- Marks: rings with a hole of about 55% of the diameter, the serif share in the hole, grey remainder; bars 60–65% of their band.
- Details: a bold mini-title over each ring; short white statements written **inside** the big areas; a two-headed arrow marking a distance; one line icon per band at the right edge; the flag of the country shown, top right.
- Start: `z10-mixed.json` (**compared side by side**): columns 5 + 7 with `dividers`; gauges with mini titles over two bars on the left (`bar`, `percent`, `maturity`, `draw: {form: gauge, titles, keys}`), a 100% `area` with its colour key on the right; `matrices: {slot: {weight}}` shares the height; `mark: flag:xx` on the headline puts the country's flag at the right. Not built: icons in the bands and two-headed arrows.

**PG2 100% bars by country, with group cards**
- Layout: bars 5–61% W, panel 64–100% W. About ten rows, each 5.7% H, bar 70% of the row.
- Marks: dark, vivid, grey; white values in the dark part, black in the others, centred; legend above the header.
- Details: a flag before each name; the total as the last row with a globe; the panel holds three rounded cards **filled with the series colours**, so they explain the legend.
- Start: `z3-shares.json` (**compared with the reference side by side**): `bar`, `percent`, `maturity` over several countries' buckets, `flags: true`; panel `lead` texts with `card: k` take the colour of part k. Ordered parts run dark to light. Not built: a total row with a globe.

**PG3 Dark map with circles, now and before**
- Layout: the map fills 15–92% H on a very dark page, land one step lighter than the page.
- Marks: translucent vivid circles sized by the latest value, a smaller lighter one inside for the earlier value; bold white latest figure, regular earlier figure in brackets.
- Details: a small flag beside each circle; a caveat tag under the subtitle; legend circles top right.
- Start: `z11-darkmap.json` (**compared side by side**): `tone: dark`, map `theme: dark`; kpis with `anchor: {bubble, before}`, the earlier value as `context`, `mark: flag:xx`, and `map.fit: contain`. Give true coordinates: circles are moved apart and labels placed by the engine, so a circle in a crowded area is near its country, not exactly on it. Not built: figures inside the circles.

**PG4 Paired columns with a row of ratios under them**
- Layout: columns 5–61% W, panel 64–100% W. Columns take the upper half; two labelled ratio rows sit under them.
- Marks: dark for before, vivid for after, touching in pairs; values above, regular.
- Details: each ratio in a pale ellipse under its pair, rises and falls in muted green and red; a rule between rows; the panel opens with a bold sentence and continues in regular; logos below it.
- Start: `z8-pairs.json` (**compared side by side**): two-period `dumbbell` with `draw: {form: pairs, flags, good: rise|fall}`; the rows under the columns are the change and the relative change. `good` says which way is better, so colours do not mislead (also on waterfalls). Not built: other measures in the rows; logos in the panel.

**PG5 Winding path story**
- Layout: one thick line (about 1.7% W) enters at the left edge, loops round four circles down the centre and leaves at the right edge. The line changes colour at each loop.
- Details: an illustration in each loop; a serif number 01–04 beside it; bold title and 10–11 pt text, alternating left (right aligned) and right (left aligned).
- Start: `z5-path.json` (**compared with the reference side by side**): `kind: path`, exactly four `step`s with duotone icons. Not built: drawn illustrations; large icons stand in.

**PG6 Small columns per country, one country large**
- Layout: 3 × 2 small panels at 12–60% W, the focus country as one tall panel at 62–78% W, panel 80–100% W. Row names in bold at 5% W.
- Marks: all bars light grey, the largest electric blue, the second finding pale blue; one scale for the small panels, a larger one for the focus panel (ours says so on the panel); baseline black 1 pt.
- Details: flag and bold name over a rule above each panel; the panel's claims are about the focus country; a vertical rule before the focus panel.
- Start: `z2-panels.json` (**compared with the reference side by side**): `intent: maturity, family: column` over several countries' buckets, `draw: {form: panels, reference, flags: true}`, `emphasis` = a dataset of the focus country, columns 9 + 3 `tint`. Row names: `titles`.

**PG7 Small stacked columns with totals**
- As PG6 with stacked columns: bold-free total above, part values inside; dashed rule under each group name.
- Details: values too small for their part sit in a small chip beside it; numbered footnotes for every definition.
- Start: `z18-stacked.json` (**compared side by side**): `column`, `stacked`, `maturity` over several countries with `between`, `draw: {form: panels, titles}`; `z15-groups.json` for one period without stacking. Not built: chips for values too small for their part.

**PG8 Network of actors plus an enabler**
- Layout: a 2 × 2 network at 5–54% W, a "+" disc on the rule at 56% W, one large disc at 63–71% W, panel 76–100% W.
- Marks: discs about 6.5% W, filled dark with white line icons; outlined with dark icons for context actors; thin black arrows with a verb beside each.
- Details: names outside the discs in bold; filled and outlined means something (say what in a key line at the foot).
- Start: `z6-network.json` (**compared side by side**): `kind: network`; actors are texts with `spot: {id, x, y, outline?, big?}` and `step.icon`; `links: [{from, to, label, both?}]`; panel texts carry `group: panel` (three short claims, under about twelve words each). Links may go to the `big` actor. Not built: the key line at the foot.

**PG9 Long ranking with one focus**
- Layout: 25–35 rows at 5–70% W, each about 1.7% H; panel 72–100% W.
- Marks: deep field, the focus in the vivid accent, the benchmark in mid grey; value at the bar end; names 9 pt, tiny flags.
- Details: a topic icon disc left of the headline with its name under it, repeated across the section; the panel has three claims, each with a bold key phrase.
- Start: `z9-topic.json` (**compared side by side, with eleven rows only**): `mark: icon:…` on the headline and `params.topic` draw the topic disc. Not tested above eleven rows.

**PG10 Grouped map with totals and averages**
- Layout: map centre (28–50% W), proportional squares at 71–95% W.
- Marks: three region colours; each region has an outlined circle for the total and a small filled circle on its lower right edge for the average; squares meet at a thin cross.
- Start: `z12-cross.json` (**compared side by side**): map regions by `tone` with a `legend` (`tone`, `text`), and a `bar` of exactly four values with `draw: {form: cross}`. The map fills its box, so choose a view wide enough that no highlighted country is cut. Not built: circles with an average on the edge.

**PG11 Two before-and-after pairs with a dark figures panel**
- Layout: two exhibits at 5–32% and 39–62% W, dark gradient panel 71–100% W with three figures at about 25%, 48% and 69% H.
- Marks: wide columns (7% W); the later column is the earlier height in the deep shade plus the increase in the vivid accent.
- Details: the change in large serif between two short arrow strokes above the pair; a vivid vertical rule with flags and peer values beside the second column; panel figures about 36–40 pt serif in the light accent, captions 12 pt white, two lines.
- Start: `z1-delta.json` (**matched to the reference side by side**): `draw: {form: delta, flags: true}` with the focus and up to four peers; three `hero` kpis in a `dark` column spread down the panel by themselves. Never repeat the chart's change in the panel.

**PG12 Two pairs of nested circles**
- Layout: two halves on a dark page; circles share their **bottom** point and one scale across both pairs; legend bottom right as two vertical bars.
- Details: bold subject, then the ratio in large serif accent, then a plain caption, all centred over the circles.
- Start: `z13-nested.json` (**compared side by side**): `tone: dark`, `form: nested`; name, ratio and caption stand above the circles.

**PG13 World map as the cover of a section**
- Layout: map 25–95% W; large serif title lower left over the empty ocean; legend top left; callouts over the map.
- Marks: stepped colour scale of seven; callout boxes light grey, about 15% × 10% W×H, with a white disc holding a trend arrow half over the box edge; right-angle leaders.
- Details: each callout has a bold name and two figures, right aligned; trend colour: rise, flat, fall; numbered notes.
- Start: `z14-mapcover.json` (**compared side by side**): `kind: mapcover`, map `theme: paper`; kpis with `anchor: {lon, lat}`; the engine places the cards (add `at: [x, y]`, 0 to 1, only to overrule it) and `mark: trend:up|down|flat`. Keep the title to about three short lines. The first tone (`focus`) is the darkest, so give it to the group the headline is about. Trend arrows are neutral unless the kpi says `good: rise|fall`. France includes French Guiana. Not built: cards for groups of countries; more than three colour steps is untested.

**PG14 and PG15 Quarter wheel**
- Layout: title left (7–33% W) set as a tall serif block; quarter circle 43–93% W; outer ring names three groups with icons, inner cells grey, two pale tints for the other groups. The second page greys everything out and outlines only the chosen cells.
- Start: `z16-wheel.json`, and `z17-wheel-on.json` for the page that keeps only chosen cells (**both compared side by side**): `kind: wheel`; texts carry `wheel: {group}`, `{group, sector}` or `{group, sector, ring}` (ring one is the inner one), `on` marks the chosen cells with `params.highlight`. Three groups, seven to nine sectors, three rings; cells of two or three words. Not built: two wheels side by side, arrow-shaped headers.

**PG16 and PG17 One whole opened into tables**
- Layout: one stacked column at 6–13% W with part names right of it; a bracket from the two focus parts to two tables at 28–60% and 62–94% W.
- Marks: grey for other parts; vivid and deep for the two focus parts, and **each table's bars use its part's colour**.
- Details: a logo per row, a bar with its value inside, a year column, rules between rows; the total above the column in bold.
- Start: `z4-opened.json` (**compared with the reference side by side**): a `doughnut` of one country's buckets with `draw: {form: opened, reference}` plus `emphasis` and two `dumbbell` requests with `form: barTable`, `part: accent|dark`, columns 3 + 5 + 4. `emphasis` and `reference` name the two opened parts; each table takes its part's colour. Keep the first exhibit's title short, so its unit stays on one line. Not built: logos per row, different rows per table in one request.

**PG18 Closing:** title at 47% H in the left 36% W, photograph filling the rest to every edge. Start: `x4-close.json` (**compared side by side**; `artCols: 8`).

**PG19 Cover:** title at 42–55% H, about 40 pt serif, two lines, to 52% W; date under it; small note at 89% H; line fan from the top edge (48–98% W) crossing down to the bottom edge (37–60% W), meeting along a curve at about 60–70% W; duotone photograph in the corner, 64–100% W and 60–100% H. Start: `x1-cover.json` (**compared side by side**). The fan's curve and the corner photograph are drawn by the engine.

**PG20 Dark numbered list:** serif title of four short lines, upper left to 44% W; duotone object growing out of the lower left; five rows from 55% W, 15% H apart; white discs (2.7% W) with dark numerals and bold 18–20 pt titles; gradient from electric blue (lower left) to near-black (upper right). Start: `z7-levers.json` (**compared side by side**): `kind: levers`, `tone: dark`, a photo and one `exhibit` per `step` (up to six). The title takes three or four short lines. Not built: a cut-out object; ours is a photograph fading upwards in a solid field.

## More layouts, each compared side by side (beyond the twenty)

**PG21 Waterfall with notes over the columns**
- Marks: deep level bars with a break, one colour for rises and one for falls, thin links, values at each column.
- Details: above the columns, a disc with a white arrow, a bold lead and a short text over a hairline, joined to its column, or to a bracket over several.
- Start: `q1-bridge.json` (`draw.notes: [{from, to, lead, text, trend}]`, words only, up to three; `good` sets the colours). Not built: a grey band behind one column, an arrow across a group.

**PG22 Process on an arrow**
- Layout: rings about 10% W across rest on a thick arrow across the page; under each, a numbered disc, a bold title and text up to 16 pt.
- Start: `x7-process.json`. Three to six steps tested. Also on a dark page.

**PG23 Hub with cards**
- Layout: a dark centre disc with a ring; satellites around it on dotted spokes, a small dot where each spoke meets the ring; each satellite has an icon disc, an open arc and a rounded card with a coloured tab.
- Start: `x9-hub.json`. Three to six items; with five or six, keep the text under about five words. The engine reports cards that overlap.

**PG24 Roadmap**
- Layout: icon rings with titles in their own colours over a grid with a dark head; one bar per row.
- Start: `x11-roadmap.json`. Three to eight rows tested. Not built: fully round bar ends.

**PG25 Staggered 100% bars** (which side of a split is larger)
- Layout: one row per entity, shifted so the split between two parts stands on one vertical line; each side's sum in bold at the row's ends; key above.
- Start: `q2-staggered.json` (`bar`, `percent`, `maturity`, `draw: {form: staggered, reference}`: the last part on the left). Up to 10 rows, 520 px.

**PG26 Half gauges**
- Layout: one half ring per entity from all its parts, the focus part first; its share large in serif above; flag in the hole, name under it.
- Start: `q3-half.json` (`form: halfgauge`, `emphasis` = the focus part). Two to eight entities, 420 px.

**PG27 Table with the largest part filled**
- Layout: parts down, entities across; a dark head with flags and white names; thin full grid; the largest part of each entity filled and bold; a key says so.
- Start: `q4-table.json` (`form: heatTable`). Up to eight entities, 720 px. Not built: ranks, or other rules for what is filled.

**PG28 Section opener with a photograph**
- Layout: a flat colour field over 47% W; a numeral of about 130 pt in a darker tone of the same colour; the title in white below it; the photograph fills the rest to every edge, in its own colours.
- Start: `q5-section.json` (`kind: section`, `params.number`).

**PG29 Dark agenda**
- Layout: title top left in the display serif; a toothed ring bleeding off the left edge; rows from 34% W of an outlined number, a line icon and a bold title; the current row white, the others dimmed.
- Start: `q6-agenda.json` (`kind: agendalist`, `tone: dark`, `params.current`). Three to six rows. Not built: a photographed object on the left.

**PG30 Big figures beside a photograph**
- Layout: one solid deep page; a bent accent line at the left; title and a question; rows of a large white serif figure and, right of it, a bold phrase with a sentence; a photograph fills the right and melts into the page.
- Start: `q7-figures.json` (`kind: figures`, `tone: dark`; kpis with `label` and `context`). Three to six figures, one size for all. Say the unit in each label.

**PG31 Question ring**
- Layout: a ringed circle with the point of the page; icon discs along its lower half, a dot where each meets the ring; a light box per disc with a coloured title, a short question and a coloured foot rule; the middle box below.
- Start: `q8-questions.json` (`kind: questions`). Three to five items tested; with six the engine may report overlaps.

**PG32 Stage columns**
- Layout: a header per stage with an icon in a white disc and a notch; rows with a small label at the left and a word in the stage's colour at the right; one curve across all stages with a dot and a white drop line in each. The curve is a shape, not data.
- Start: `x10-stages.json`.

**PG33 Honeycomb**
- Layout: a coloured centre cell with the subject, up to six cells around it with an icon in a white disc; each text stands at the side under a thin rule, joined to its cell by a bent leader. Unused cells are pale grey.
- Start: `q9-hexes.json` (`kind: hexes`). Two to six items. Texts of a dozen words may not fit; the engine reports it.

**PG34 Inverted funnel**
- Layout: bands that narrow downwards, the last in the focus colour; icon and name inside; a sentence at the right on a thin leader with a dot.
- Use it only for a real narrowing. Band widths are not data: tag it `Illustrative`.
- Start: `q10-funnel.json` (`kind: funnel`). Three to five bands.

**PG35 Rising boxes**
- Layout: rounded outlined boxes that overlap like steps between two named axes; a coloured name and a phrase above each; two or three points inside with bold leads.
- Start: `q11-risers.json` (`kind: risers`, `params.axes`: horizontal, vertical). Two to four boxes. Positions are not data.

**PG36 Radar**
- Layout: grey rings with a round scale, a spoke per part, one line shape with dots per entity; every value written at the spoke's end in the order of the key.
- Start: `q12-radar.json` (`form: radar`). Two or three entities, three or more parts, 520 px; otherwise it draws 100% bars. Prefer bars when exact comparison matters. Not built: icons on the spokes.

**PG37 Cover with an illustration** (our own, not from a reference)
- Layout: white page, serif title left, one illustration on the right half, clear of every edge.
- Start: `a1-illustrated-cover.json`. Find the picture with `deck.py art "<idea>"`.

**PG38 Illustration beside points** (our own, not from a reference)
- Layout: illustration 5 columns, title and two to four claims with icons in 7 columns. For a page with an idea and no data; a page with figures shows the figures instead.
- Start: `a2-illustrated-points.json`.

## How the references use richness (counts)

- About 12 of the 20 pages carry **two or more exhibits or an exhibit and a panel**.
- Panels hold **one title and two to four claims**, each with a bold key phrase of three to eight words.
- Country pages almost always carry **flags**; concept pages carry **line icons in discs**.
- **One large figure or change per exhibit**, never one per bar.
- **Definitions are footnoted.** Two to five numbered notes are normal.
- **White space is at the edges, not in the middle.**

## Colour when no reference is open

Take everything from the identity's primary: deep = primary mixed 62% to black; focus = the hue at luminance 0.10; vivid accent = 0.28; pale = vivid tinted 60% to white; figures on dark = 0.45; greys `#E3E5E8`, `#CDD1D6`, `#A6A9AE`; panel `#E8E8E8`. The engine computes these (`language.ts`, `charts.ts`).
