---
id: DV
type: devices
layer: Deck
name: Design devices (page and exhibit methods), with plan syntax
aliases: [A1-A3, B1-B6, C2-C6, D1, D4, D8, D9]
refs: ["private: frr-design-library/reports/style-study/DESIGN-DEVICES-*.md"]
---

**Purpose:** a deck that looks designed varies its *methods*, not only its colours. Each device below is drawn by the
engine in the deck identity as editable shapes. Pick devices for what the page argues. A deck of eight or more pages
should normally use:
- a designed cover;
- at least one proportion device;
- at least one panel or annotation device;
- decorative line work on covers, dividers or closings only.

## Pages

| Device | Plan | Use for |
|---|---|---|
| **White cover with line fan and corner photograph** | `composition: {kind: cover, params: {paper: true, art: corner}}` + `image` photo + `shape` `role: pattern`, `pattern: fan`, `place: right` | the opening page of a report |
| **Split closing** | `cover` `paper: true, art: right, artCols: 6` + photo (+ `hexagons` pattern) | thank-you or contact page |
| **Dark divider with a bent accent line** | plan `tone: dark` + `cover` `paper: true` + `pattern: elbow`, `place: top` | section openers |
| **Dark full-bleed cover** | `tone: dark` + `cover` `art: full` + photo with `treatment: [duotone]` | event or briefing covers |
| **Radial hub** | `composition: {kind: hub}`; centre `spoke: {k: 0, icon}`; satellites `spoke: {k, icon}` with title and text | levers, drivers, pillars around one subject |
| **Stage columns with a curve** | `composition: {kind: stages, params: {curve: rise-fall}}`; per stage `step: {k, icon}` header + `lead` rows | cycles and life cycles described in words |
| **Roadmap** | `composition: {kind: roadmap, params: {periods}}`; phases `step`; tasks `task: {row, from, to}` | reform plans, issuance calendars, programmes |
| **Driver tree** | `kind: tree`; texts or kpis with `branch: {id, parent?}` | what a figure is made of |
| **Building-block pyramid** | `composition: {kind: pyramid}`; `exhibit` texts with `step: {k}` as the row, apex first | foundations that support a goal |
| **Agenda with icons** | `kind: agenda`; a section's text takes `mark: icon:ph-…` | a contents page whose sections are concrete topics |
| **Contents page** | `kind: contents, params: {current}`; one `exhibit` per `step` | openers; repeat with the current section lit |
| **Numbered columns** | `kind: numbered`; `exhibit` + `body` per `step`; `params: {rows: true}` gives full-width rows that fill the page (prefer it for short texts) | three to five parallel points |
| **Winding path, actor network, dark numbered list** | `kind: path`, `network`, `levers` (see `PG-pages.md`) | a four-step story; who does what to whom; three to six questions or levers |
| **Caveat tag** | any composition with a title: `params: {tag: "Illustrative"}` (words only) | concepts and partial lists |
| **Petal radial** | `composition: {kind: petals}`; a centre `exhibit` text without step; per petal an `exhibit` + `body` with `step: {k, icon}` (three to six) | parts of one subject described in words |
| **Icon ring around a question** | `composition: {kind: ring}`; the question as a text without step; per item an `exhibit` + `body` with `step: {k, icon}` (three to six) | the questions or factors around one central question |
| **Infinity loop** | `composition: {kind: loop}`; a short `exhibit` line without step; exactly three pillars, each `exhibit` + `body` with `step: {k, icon}` | three things that only work together |
| **Chevron banners** | `columns` with `params: {banners: true}`: each column's first `exhibit` text sits on a deep arrow band | before and after, or two views of one question side by side |
| **Process timeline** | `composition: {kind: process}`; per step an `exhibit` text and a `body` text with `step: {k, icon}` (icon on one of them) | method, workflow, roadmap with three to six steps |

## Panels and annotation

| Device | Plan | Use for |
|---|---|---|
| **Dark gradient figures panel** | last column `tint: "dark"`, with `kpi` objects (hero + stats); text turns white, figures take the accent | two or three headline figures beside a chart |
| **Light implications panel with link disc** | last column `tint: true` | "key implications" beside an exhibit |
| **Accent rule per commentary item** | `columns` `params: {leadRules: true}`: a thin accent rule left of every `lead` | a panel of three or four separate points |
| **Trend discs on stacked parts** | stacked `column` + `draw: {trends: true}` (`good` colours them): beside each part's name, last column against the same entity's first | which parts of a whole grew or shrank |
| **Circled total** | `kpi` `variant: circle` | one total that frames the exhibit ("415 assets in total") |
| **Trend discs** | `mark: "trend:up" \| "trend:down" \| "trend:flat"` on a lead text or kpi | callouts that say which way something moved |
| **Value bubbles on a map** | `kpi` with `anchor: {map, lon, lat, bubble: true}` | a level by place; circle area from the figure itself |

## Proportion exhibits

| Device | Plan | Use for |
|---|---|---|
| **Treemap (mosaic)** | `doughnut` request + `draw: {form: treemap}` | composition of one whole with many parts |
| **Ring gauges** | `bar` request of percentages + `draw: {form: rings}` | one share per entity, two to ten entities |
| **Proportional squares** | `bar` + `draw: {form: squares}` | a few magnitudes compared by area |
| **Nested circles** | two-period `dumbbell` + `draw: {form: nested}` | growth between two dates, with the ratio |
| **Stacked area** | stacked or 100% `column` over time + `draw: {form: area}` | how the parts of a whole shift over time |
| **Then-and-now scatter** | two-period `dumbbell` + `draw: {form: quadrant}` | who rose and who fell, against the line of no change |
| **Down arrows** | one-series `bar` (often maturity buckets) + `draw: {form: downArrows}`; several on one page share a scale with `draw.max` | three to six values that clearly differ; near-equal values read better as plain bars |
| **Icons in bars** | one-series `bar` + `draw: {form: iconBars, icons: {"<category>": "ph-…"}}` | eight to twenty categories a reader finds faster by picture (spending functions, sectors) |
| **Dot timeline** | `line` over years + `draw: {form: dotRows, threshold, below?, groups?}`; the request may need `accept: [many_lines]` | how often and how widely a line was crossed, year by year |
| **Row stripes** | ranking `bar` + `draw: {groups: {"<name>": "<group>"}}`: a coloured stripe and key per group | a ranking whose rows belong to groups the claim is about |
| **Radar with icon discs** | `radar` + `draw: {icons: {"<axis>": "ph-…"}}` | profiles whose axes are concrete things; avoid when one axis dwarfs the rest |
| **Donut with centre figure** | `doughnut` + `emphasis` | one focus share of a whole |

## Maps and icons

- **Regional map:** `map.country` with ISO 3166-2 `regions` and `labels`. Small regions are named beside them on a leader.
- **Icons:** search with `deck.py icons "<concept>"`. Phosphor keys are `icon:ph-<name>[--weight]`.

## Decorative line work

`shape` `role: pattern`:
- `fan`: string-art curves;
- `hexagons`: outline cells off a corner;
- `diagonal`: one accent line;
- `elbow`: a bent accent line.

`place`: right, left, corner, corner-tl, top or full. Decoration carries no data. Keep it to covers, dividers and closings, or one quiet corner of an analytical page.

**Status:** all devices above are built and rendered on G7 and euro-area data (2 December 2026). Built does not mean finished:
`LM-learning.md` lists the faults still open on the scatter, numbered columns, contents, pyramid and tree pages.

**Not yet built:**
- mini-sketch scenario grid (needs survey shares per scenario);
- quote panel with a quote-mark disc (needs a real, sourced quote).
