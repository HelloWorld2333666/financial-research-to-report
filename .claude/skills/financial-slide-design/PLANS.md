# Plan format (one JSON file per slide in `<project>/plans/`)

A plan is a frr-design/1 slide design with two differences: **text never contains a typed figure**, only tokens the
evidence writer resolves, and **a chart is a request** the recommender turns into a valid frr-viz spec. The result goes
through `validateDesign` (no unsourced figures, valid charts, words only on maps and edges). Every field below is an
option, not a default: choose what the slide needs.

```json
{ "id": "m04-…", "objective": "what the slide must achieve", "claim": "the action title",
  "density": "low|medium|high", "composition": { … }, "objects": [ … ], "rationale": ["cards used; alternatives rejected and why"],
  "layout": "pairs", "techniques": ["T13", "T41"], "choice": "why this technique over the alternatives" }
```
`layout` is an id from `layouts.json`, or `"other: <why none fits>"`.
`techniques` and `choice` may be given here or on the slide's storyboard entry in `deck.json` (with `repeat` for an
analytically parallel page that reuses a family).
`language` is omitted: the project identity (`deck.py identity`) applies to every slide. `"tone": "dark"` draws the slide in the
identity's dark tone (STYLE-SPEC §1.3):
- deep paper with a native gradient towards the focus colour, white headline and text, accent figures;
- white chart fields with the accent as the focus;
- a deeper panel with the link disc.

Use it for section-level pages, a summary or an outlook page. A deck that is mostly dark also reads well; keep it consistent within a section.

## Figure tokens (in text, items, values and context; not in a KPI's `label`)
| Token | Writes |
|---|---|
| `{{num ds.xx.metric 2026 [long] [signed] [abs]}}` | a dataset value (`long`: "162.8% of GDP") |
| `{{change ds.xx.metric 2023 2026 [abs]}}` | end − start (pp for percentages); `abs` writes its size without the sign ("cut by 26.9 pp") |
| `{{gap ds.a ds.b 2026}}` / `{{spread ds.a ds.b 2026}}` | a − b / (a − b) × 100 bp |
| `{{ev ev.some.id [long]}}` | a sourced fact's value; `long` adds its unit (12.9%, €19 billion). Use it unless the unit is written beside it (`deck.py fact`) |
| `{{fact ev.some.id}}` | a text fact written exactly as its evidence records it (a rating and outlook; `deck.py facts`); checked word for word |

Ratings and outlooks shown in a table should be text facts, so a wrong letter is caught. Other facts without a value (an event) are written as words, and the source line names the source.

## Compositions
| kind | params | Use for |
|---|---|---|
| `columns` | `columns: [{span (of 12), slots: [...], tint?}]`; `split` (first column a full-height title field); `dividers`; `matrix: {widths, header}`; `diagram: {cols, rows, edges: [{from, to, label?, back?}]}` | most analytical pages: one exhibit, two or three modules, chart + commentary, matrix pages, diagrams |
| `cover` | `art: right\|full\|corner`, `artCols`, `paper`, `matrix` | covers, section openers, closing pages. `paper: true` is a white page with a dark display title (u18, u19); `art: corner` puts the photograph in the bottom-right corner in duotone, melting into the page; combine with a `fan` pattern for the references' cover |
| `process` | (none) | a numbered process timeline: objects carry `step: {k, icon?}` (an `exhibit` title and a `body` text per step) |
| `path` | `tag?` | a winding path: exactly four `step`s |
| `network` | `links`, `tag?` | actors with `spot`; panel texts with `group: panel` |
| `agendalist` | `current` | a dark agenda |
| `figures` | (none) | a dark list of big figures with a photo |
| `questions` | `tag?` | a central point with icon discs and boxes |
| `scene` | `tag?` | texts pinned to the parts of one large illustration: `step: {k, pin: [x, y], side: l|r}`; `conclusion` large figure, `exhibit` name, `body` sentence |
| `hexes` | `tag?` | a honeycomb: an `exhibit` without `step` is the centre |
| `funnel` | `tag?` | a narrowing in three to five bands |
| `risers` | `axes`, `tag?` | rising boxes; `label` is the phrase, `lead` the points |
| `section` | `number` | a section opener: colour field with a large numeral, and a photograph |
| `wheel` | `rings`, `highlight`, `key?` (what the outline means), `tag?` | a quarter wheel of groups, categories and cells |
| `mapcover` | (none) | a map as a section opener with callout cards; `map.fit: contain` keeps the whole view in its box (also for other maps) |
| `levers` | (none) | dark numbered list with a photo; `tone: dark` |
| `tree` | `tag?` | nodes are texts or kpis with `branch: {id, parent?}`; the root has no parent |
| `pyramid` | `tag?` | `exhibit` texts; `step.k` is the row, apex first |
| `contents` | `current?` | one `exhibit` per `step`; the current one is lit |
| `numbered` | `tag?`, `rows?` | `exhibit` + `body` per `step` under serif numerals |
| `hub` | (none) | a radial hub: `spoke: {k: 0}` is the centre (an `exhibit` label, an icon); satellites `spoke: {k: 1..6, icon}` with an `exhibit` title and a `body` text |
| `stages` | `curve: rise-fall\|rise\|fall\|cycle` | stage columns: per stage (`step: {k, icon}`) an `exhibit` header and `lead` rows; a conceptual curve across them (a shape, never data); an optional `label` names the time axis |
| `roadmap` | `periods: [...]` | phase headers (`step: {k, icon}`, `exhibit` + `body`) over a period grid; task rows are `body` texts with `task: {row, from, to}` (period indexes) |
| `agenda`, `divider` | `current` | navigation |
| `rail`, `statement`, `wide`, `bands`, `lead_panel` | `side`, `chartCols`, `rail`, `emphasis` | earlier arrangements; still valid |

A last column with `tint` is a full-height commentary panel; `tint: "dark"` makes it a deep gradient panel for headline
figures (text white, figures in the accent). It is one option among many; the deck checks flag a deck
where it dominates.

## Objects (each has `id`, `kind`; slotted objects name their `slot`)
| kind | fields | Notes |
|---|---|---|
| `text` | `role`: `headline` (required), `standfirst`, `exhibit`, `unit`, `lead` (`{lead, text}`: bold lead-in), `conclusion`, `label`, `note`, `body`, `cell`, `source`; `items`; `accent: focus|muted|ink`; `tone: onDark` | the source line is required on evidence pages |
| `kpi` | `value` (one token), `label`, `context`, `variant: hero\|stat\|band\|circle` | one figure per KPI; `circle` sets it in an outlined ring (a circled total) |
| `viz` | `request: {intent, family, subtype?, accept?, datasets, at?, between?, from?, to?, title?}` (`subtype`: `stacked` or `percent` for columns and bars; `accept`: warning codes the design answers, e.g. `small_steps` on a waterfall); `emphasis` (focus dataset); `draw` | intents: trend, ranking, change, composition, relationship, distribution, curve, maturity, sensitivity, spotlight, ratings. families: line, column, bar, area, scatter, pie, doughnut, combo, dumbbell, slope, dot, lollipop, waterfall, step, multiples, yield_curve, histogram, box, range, heatmap |
| `image` | `role: photo|logo|flag`, `asset`, `fit`, `focus: [x, y]`, `treatment: [duotone|tint|darken|fade-left|fade-right|fade-bottom|edge-left]` | photographs fill their slot (cover crop) |
| `map` | `map: {view: [W, S, E, N], theme, regions: [{geo, tone}], routes, points, labels, legend, legendAt}` | tones: focus, strong, mid, soft, context; names only. A kpi pinned with `anchor: {map, lon, lat, bubble: true}` gets a circle sized by its own figure (u10); choose a view whose shape matches the slot, or points fall outside |
| `shape` `role: pattern` | `pattern: fan\|hexagons\|diagonal`, `place: right\|left\|corner\|corner-tl\|top\|full`, `mirror`, `density` | decorative line work in the identity, drawn as vector shapes behind everything (DESIGN-DEVICES A1–A3): a sweeping line fan on covers and closings, outline hexagons bleeding off a corner, one diagonal accent line |

`draw.phases: [{from, to, label}]` names phases over a designed line chart (serif titles with arrows; words only).
A matrix (`matrix` or `matrices`) takes `figure: 'large'` to set its KPI cells as big serif figures (a big-figure list).
An `exhibit` followed by its `unit` is set on one line when it fits.
`draw` (designed charts): `form: changeBars` (two-period `dumbbell`: the change itself as bars from zero, for levels too far apart for one scale), `form: arrows` (two-period `dumbbell`: who moved most, sorted by the change), `form: dueBars` (`bar`, `percent`, maturity parts of several countries, drawn in their own unit: the parts up to `reference` summed and sorted), `form: radar`, `form: staggered`, `form: halfgauge`, `form: heatTable` (parts of several entities), `notes` (on a waterfall: short notes over columns), `form: gauge` (share rings per country, with `titles` and `keys`), `form: pairs` (two-period `dumbbell` as paired columns over rows of changes), `good: rise|fall` (which way is better), `form: opened` (one whole as a column with a bracket to the tables beside it), `form: barTable` (two-period `dumbbell` as a table of bars with the change), `form: panels` (`column` of several countries' maturity buckets: one small chart per country), `form: rankTable|delta|benchList|grouped` (two-period and column families), `treemap` (on a
`doughnut`: a mosaic of parts sized by share), `rings` (on a `bar` of percentages: one ring gauge per entity), `squares`
(on a `bar`: proportional squares), `nested` (on a two-period `dumbbell`: the later value's circle around the earlier one,
the ratio written large), `flags`, `order: desc`, `band: {from, to}`, `callout: max|min`,
`annotate: change|gap` + `reference`, `panel`, `ranks`, `spark`.

## Placement
| field | on | meaning |
|---|---|---|
| `slot` | any | the composition slot |
| `cell: {r, c, badge?, flag?, icon?, logo?, chip?}` | text, kpi, viz | a matrix cell; `flag` ISO alpha-2, `icon` Lucide name, `logo` asset key (header row), `chip` 1 (darkest) to 4 (palest), on **text** cells only (a text cell may hold a figure token; `s6-score.json` is a full scorecard example) |
| `node: {r, c, icon?}` | kpi, text | a diagram node |
| `anchor: {map, lon, lat, w?, side?}` | kpi, text | pinned to a map point on a card |
| `mark: "flag:xx" \| "icon:name" \| "trend:up\|down\|flat"` | text, kpi | an identifier at the object's left; a trend disc shows direction |

## Asset keys
`logo:<name>` (company logo added with `deck.py logo add`), `art:<name>` (illustration, found with `deck.py art`), `flag:<iso2>` (any country), `icon:<lucide-name>` (https://lucide.dev/icons), `commons:<File name on Wikimedia Commons>`
(photographs, logos; licence-checked), maps load their geometry themselves.
