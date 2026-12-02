---
name: financial-slide-design
description: Plan, design and render financial and economic research decks or slides in this project (financial-research-to-report) to a consulting-report standard, from verified evidence, as editable native objects with sourced imagery, maps, flags, icons and logos. Use when asked to create a presentation or deck on a topic, a new slide or section, to make slides look professional, or to redesign a slide. Do not use for text edits, number or data changes, chart-type switches, small moves, or questions about the evidence.
---

# Financial slide design

You are the design model. You decide what each slide argues, which visual techniques carry it, what the deck looks like
and which pictures it needs. The application does everything mechanical: fetching and verifying data, resolving
figures from evidence, sourcing licensed assets, laying out, drawing, checking and saving. **No deck needs code of its
own.** If a design needs something the engine cannot draw, follow "Renderer limits" below; do not hand-draw a slide.

The Middle East deck (`renders/middle-east-deck-v2-…` in the private library) is a **quality benchmark, not a template**:
match its finish, not its layouts, palette, image choices or slide count.

## The loop

**1. Research and evidence** (no figure is ever typed by hand):
- datasets: `app/server/imf.py create --title … --countries … [--editions growth,debt --forecast-year 2026] [--commodities brent]`
  (any IMF WEO country; forecast revisions between editions; world prices), or the app's Eurostat research (fiscal
  metrics, maturity buckets, yield curves) through the workspace agent or `agent.fetch_verified`;
- facts from the web (rating actions, agency statements, traffic figures): `deck.py fact <pid> … --excerpt "…"`; the
  excerpt is checked on the page (`verified`) or the fact is marked `reported`, which the slide must say. A rating action
  adds `--rating AA- --agency "S&P" --action downgraded --date 2024-05[-31] [--outlook stable]` (the month only when the
  source gives no day; an outlook only when the excerpt states it) and can then be drawn by the rating timeline;
- figures or text facts from a user's file (a workbook): `deck.py table <pid> values.csv` and `deck.py facts <pid> facts.csv`.
  Values are `reported` unless someone verified them (`verified_by` says who); a final export asks to acknowledge every
  reported value shown, so say on the slide where figures come from;
- then `deck.py profile <pid>`: datasets, periods, units, parts-of-a-whole, facts. **Plan from this, not from memory.**

**2. Storyboard and identity** (load `cards/DK-deck.md`):
- write `plans/deck.json`: `{"title", "slides": [...], "storyboard": [{"slide", "role", "message", "cards", "techniques",
  "choice", "assets"}]}`. The action titles in order must read as the executive summary.
- **Variety:**
  - every evidence slide names the catalogue techniques it borrows (`techniques`: T ids);
  - `choice` says why that technique beats the alternatives, and is required for any bar/ranking or table/matrix;
  - no visual family appears on more than two slides (record `repeat` for analytically parallel pages);
  - at least three families appear per deck.
  - Plan from the claim, not from what rendered well last time. If the right technique draws only in generic form, still
    use it and say so (see "Renderer limits").
- choose the identity for **this** topic and audience: `deck.py identity <pid> --id <name> --primary "#hex" [--type serif|sans]
  [--base-language atlas|burgundy|institutional] [--paper "#hex"]`. One identity per deck; plans then omit `language`.
  Pick the primary colour for the subject and the reader (a central bank deck, an energy deck and a credit deck should
  not look alike); never reuse a previous deck's identity by default.

**3. Each slide** (load `cards/ROUTER.md` first, then only the cards in play):
analyse the claim → shortlist families from the router table → decide with the family cards → compose with a pattern
card (P1–P7) and the modifier, anchor and device cards → list the assets (S1, S2, V10) → write the plan.

**Look at the references before writing the plan.** The cards describe the techniques in words, and words lose the visual
weight. Run `.venv/bin/python app/server/deck.py refs T13 T41 …` with the slide's technique ids. It lists:
- the reference slides for each technique in the private library (open every image with Read);
- the calibration comparisons;
- the techniques that have no example (say so, and ask the user for one when it matters).

Note what to match: mark weight, label size, the colour logic, how the conclusion is written on the exhibit, and how the
exhibit fills its module.

**4. Write the plan** `plans/<slide>.json` in the format of `PLANS.md` (frr-design JSON with figure tokens). Record the
cards you used and why alternatives were rejected in `rationale`.

**5. Build and inspect** (the app server must run; `preview_start workspace-v2` serves it on port 8791):
```bash
.venv/bin/python app/server/deck.py build <pid>            # renders/<slide>.png, overview.png, report.md
```
Then **look at every rendered PNG** (Read the images, not only the report), **beside the references you opened in step 3**,
and critique against `cards/R-refinement.md`:
hard constraints first, then practice, then judgement. Typical defects: crowded columns, a title running to four lines,
a map framed so the mechanism is cut off, labels over data, a card or legend over something that matters, weak focal
point, empty fields. Revise the plan (not the engine) and rebuild with `--only <slide>`; at most two rounds per slide.
`report.md` lists QA errors, missing assets and **deck checks**:
- runs of one composition;
- too many commentary panels;
- covers without imagery;
- country tables without flags;
- identity drift;
- slides without technique ids;
- bars or tables without a `choice`;
- a visual family on more than two slides;
- fewer than three families.

Act on them or record why not.

**6. Deliver**: `deck.py apply <pid>` puts the slides into the live project as editable, evidence-bound slides (the app's
integrity checks and export apply). Show the user the overview and the individual PNGs, and list the sources.

## Visual weight (calibrated to the references)

The detailed style specification is `frr-design-library/reports/style-study/STYLE-SPEC-*.md` (private). It was measured from
the user's 20 reference slides, 50 library pages at full size, and the type and colour of 884 library pages read from their
XML. Read it before designing a deck. In short:
- headlines are a very bold serif in near-black (never the brand colour);
- figures in text are bold in the text's colour;
- body text 12.5–14 pt, value and axis labels 12 pt regular in black, exhibit headers bold 14 pt;
- palette roles: deep shade, electric focus, vivid accent, pale accent, light grey for "other";
- implication panels in neutral light grey;
- big figures in the bold serif, in the focus colour.
- dark pages: `"tone": "dark"` in a plan (deep paper with a gradient, white text, the accent for focus and figures).

**Design devices, not only colours** (`frr-design-library/reports/style-study/DESIGN-DEVICES-*.md`): the references vary the
*kind* of exhibit and page.
- **Covers:** white pages with a large serif title, a line fan and a corner photograph (`cover` `paper`, `art: corner`, `pattern: fan`).
- **Closings:** a split title and photograph.
- **Proportion exhibits:**
  - treemaps (`form: treemap`);
  - ring gauges (`rings`);
  - proportional squares (`squares`);
  - nested circles (`nested`).
- **Maps:** value bubbles (`anchor.bubble`).
- **Decorative line work:** hexagons, a diagonal accent line.

Plan each deck with several of these, chosen for the claim; the deck checks still count families. **Load
`cards/DV-devices.md` at the storyboard step**: it lists every device with its plan syntax:
- covers, dividers, closings and a process timeline;
- dark figure panels, circled totals and trend discs;
- treemaps, ring gauges, squares and nested circles;
- map bubbles and line work.

The designed charts draw with one shared rule set, measured against the user's references (`K` and `chartPalette` in
`app/web/src/core/design/charts.ts`). Plan with it, and change the rules there, never per slide:
- **Marks are solid.** Bars and columns about two thirds of their band; dots and lines heavy.
- **Labels are large.** Names and values at 12 pt in ink, nothing under 10.5 pt.
- **Colour:** the structure colour plus **one vivid second colour** (`deck.py identity … --secondary "#hex"`; by default the
  primary made vivid). The focus or the rise takes the accent. Grey is only for a remainder or "other".
- **Write the conclusion on the exhibit:** a large delta with an arrow (`draw.annotate: change` on stacked columns), a
  centre figure, a benchmark line.
- **The exhibit fills its module.** Choose a composition that gives the chart the space, not a small chart in a large field.

**Coverage:** every designed chart follows these rules:
- line, ranked bar, ranked table, dumbbell, delta, benchmark list;
- grouped, stacked and 100% stacked columns and bars;
- waterfall, donut, slope, dot, lollipop, range, rating timeline, small multiples, yield curve, sensitivity heatmap.

Language-wide floors (`CALIBRATION` in `language.ts`) lift axis, data-label, cell and caption sizes, and chart line weights, in
every identity. Native charts and the remaining plain composites (step, histogram, box, KPI) take the identity's Design DNA
palette (structure, accent, soft accent, grey) after `deck.py identity`. For red or purple primaries, name a `--secondary`
(the derived accent is kept calm but can still read as pink).

## Visual assets (S1, S2, V10)

- **Covers, dividers, closings:** a photograph or a map of the subject (`cover` composition, `image` object). Search
  licensed files with `python app/server/assets.py search "<subject>"`; only public domain, CC0, CC BY and CC BY-SA are
  accepted; credits are added to the source line automatically.
- **Maps** when geography is part of the mechanism (routes, chokepoints, exposure by place, contagion), not because
  countries are mentioned. Figures go on the map as anchored, bound objects.
- **Flags** beside countries in tables and rankings and on country figures; **logos** for companies and agencies (identification
  only); **icons** for findings, process steps, lead-ins and watch items. Don't decorate: one marker per row or block, and
  none where it adds nothing.
- **Finding an icon:** never guess names and never read a catalogue. Ask the local index:
  `.venv/bin/python app/server/deck.py icons "<concept>" -k 5 [--set ph] [--weight duotone|bold|fill]`.
  - It searches about 3,000 icons (Phosphor in six weights, and Lucide) by name, the publishers' tags and a finance
    vocabulary (debt, rating, refinancing, maturity wall…), and returns five keys to use as they are.
  - Prefer Phosphor (`icon:ph-…`) and keep one weight per deck: regular for line work, duotone in discs and process
    rings, fill for small markers.
  - Build the index once: `.venv/bin/python app/server/icons.py build`.
- **Regional maps:** for provinces or states, a map takes `country: "IT"`, and its `regions` and `labels` use ISO 3166-2 codes
  (`IT-RM`). The boundaries are Natural Earth via interactive-svg-maps (MIT), covering 164 countries.

## Renderer limits

When a technique a card recommends is not drawable: name the limit; solve it with asset sourcing, preparation, editable
shape composition or a small, reusable engine addition (with a test); otherwise use the card's fallback **and record what
it loses**. An empty field, an omitted map or a plain table is never a silent fallback. Engine additions belong in
`app/web/src/core/design/` (layout, drawing, assets) or `app/server/` (data, assets), never in a plan.

## Reference material

- `cards/`: the design knowledge (router, 16 families, modifiers, patterns, devices, anchors, assets, conventions,
  refinement R1–R14, deck). The full technique catalogue (T01–T84), its refinement and the reference mappings are in the
  private library (`frr-design-library/reports/`); the cards cite them by id.
- `PLANS.md`: the plan format.
- `knowledge/principles.json`, `modules/`, `design_library.retrieve`: the earlier recipe catalogue used by the in-app
  agent's `design_slide` tool (single slides from recipes); still valid for quick in-app redesigns.

## Privacy

Reference decks, images and records stay in the private library (outside the repository). Cards are written in our own
words. Fetched assets stay in `app/server/assets_cache/` (git-ignored) with their licences in the manifest. No paid image
or model service without the user's approval.
