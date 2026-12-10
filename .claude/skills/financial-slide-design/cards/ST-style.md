---
id: ST
type: style
layer: Deck
name: House style learned from reference reports (type, colour, marks, details)
aliases: [STYLE-SPEC]
refs: ["private: frr-design-library/reports/style-study/STYLE-SPEC-*.md (measurements of about 900 reference pages)"]
---

**Purpose:** the visual rules that make a page read like a finished consulting report, in our own words. The engine applies
most of them automatically (`CALIBRATION` in `language.ts`, `K` and `chartPalette` in `charts.ts`). The rest are choices
the plan makes. Read this card with `DV-devices.md` before writing plans.

## Type

- **Headline:** a very bold serif, one or two lines, near-black of the structure hue (never the brand colour), with a
  hairline under the title zone. Figures in the headline are bold in the same colour.
- **Exhibit header:** bold, about 14 pt, with its unit in regular weight on the **same line** after a comma when it fits.
  The engine folds a `unit` object into the `exhibit` before it, so plan both.
- **Body:** about 12–14 pt. Commentary panels run larger (14–16 pt), with the **key phrase of each sentence bold**: use
  `lead` objects.
- **Chart text:** axis and value labels at 12 pt, regular, in black (not grey). Bold only for totals and the focus.
- **Big figures:** in the bold serif, in the focus colour, with a short sans caption.
- **Footnotes and sources:** small, at the foot.
- **Bold rises with size:** small text is almost never bold; panel text and big statements often are.

## Colour

Colour comes in roles, derived from the identity's primary:
- a deep near-black shade;
- an electric focus;
- a vivid accent;
- a pale accent;
- light grey for "other";
- mid grey for a benchmark.

Text is never in the brand colour except emphasis: accent figures, or a few accent words on dark pages.

**Few categories:** the others light grey, the focus electric.

**Many rows:** a deep field, the focus in the accent.

**Stacked:** deep, accent, focus, pale.

On dark pages:
- white text and fields;
- figures and emphasis in a **light** blue (the primary's hue at luminance 0.45; `lightAccentOf`), never the mid or deep accent;
- a gradient from the deep shade to the focus colour in one corner.

Lines are hairlines; there are no gridlines on bar charts.

## Marks

- **Bars:** about two thirds of their band, flat, values just beyond the end.
- **Lines:** two to four pixels, named at their ends.
- **Rings and gauges:** heavy, with a grey remainder.
- **Icons:** one set and one weight per deck, in a disc or ring where they head a block. Find them with `deck.py icons`.
- **Flags:** small and rectangular, left of the name.

## Required on every chart

1. **A small title of its own** that says what the picture shows, bold, with the unit in regular. A chart holding several
   rings or panels has a mini title above **each** one (`draw.titles` on gauges). The slide headline does not replace it.
2. **What each colour means:** a colour key above the chart, at the right, in the order of the parts. The only exceptions
   are a chart in one colour, and a part named directly beside its mark. `gauge` takes `draw.keys`.
3. **Modules are set apart:** a thin vertical line between charts side by side, a thin horizontal line between stacked ones.
4. Rings are heavy and flat-ended (hole 55% of the diameter) with the share in large serif; plain bars are in one solid colour.
5. The foot can name the countries covered with their flags (`params.countries` and `image` flags, `group: countries`).

6. Content pages carry a slide number at the foot, right: a live field, not on covers, dividers, contents or the dark list.
7. A chart that compares countries shows their flags by itself (`flags: false` turns it off).
8. The claims of a full-height panel are set at up to 18 pt (down to 13 when they would not fit), from the top, without rules.

12. A photograph is always credited: a page without a source line gets one by itself.
13. Brown and amber identities are paired with ink blue; they turn muddy when darkened or tinted.
14. Short table cells are set up to 18 pt, with the header on a dark band. A plain column of claims becomes light cards that fill it.
10. Projections are dashed on line charts when the dataset's source note gives their first year; other charts must say it in words.
11. Trend arrows are neutral; green and red only when `good` says which way is better.
9. A dark page with evidence is one solid deep field; the gradient is for openers and lists. On it the sea is the page and
   land is one step lighter.

**These are general rules in shared engine code, not page settings.** A plan does not ask for them:
- `resolvePlan` titles any chart a plan left untitled (its measure and unit); a better title in the plan wins;
- `withKey` in `charts.ts` reads the colours of every drawing and adds the key, unless names stand directly beside the marks;
- `compose.ts` draws the line between charts side by side and the rule between stacked ones.

`designed-rules.test.ts` checks every chart type, so a new one cannot skip them. Maps, matrices and diagrams are not covered:
title and explain those in the plan. When a page teaches a detail, ask first whether it holds for every page; if so, build
it here, never into that page.

## Details that make the difference

- **Name the phases of a time series** over the chart, as serif titles with arrows (`draw.phases`), rather than shading alone.
- **Lists of figures:** a big serif figure left and one sentence right, in a two-column matrix with `figure: 'large'`.
- **Panels:**
  - a light grey implications column with a link disc;
  - a dark gradient column for two or three headline figures (`tint: "dark"`).
- **Conclusions on the exhibit:**
  - a large delta with an arrow;
  - a circled total;
  - trend discs on callouts;
  - a benchmark line.
- **Covers:**
  - a white page with a large serif title and a corner photograph;
  - line work (fan, hexagons, a bent line) only on covers, dividers and closings.
- **Every figure from evidence;** words only on maps, diagrams, conceptual curves and roadmaps.

**Not built yet (seen in references):**
- an infinity loop joining three pillars;
- icon rings around a central question.

Built in batches 5 and 6 (10 December 2026): petal radials (`petals`), icons inside bars (`iconBars`), chevron banners,
down arrows (`downArrows`), dot timelines (`dotRows`), row stripes and icon discs on radars; see `DV-devices.md`.
