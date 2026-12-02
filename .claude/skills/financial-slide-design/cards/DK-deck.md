---
id: DK
type: deck
layer: Deck
name: Deck planning (storyboard, page roles, rhythm)
aliases: [LY10, ST4, ST5, QA4]
refs: ["lib:13510ff880 (low resolution, composition types only)"]
---

**Purpose:** a deck that reads as one argument, with one identity and varied page structures where the content calls for them.

**Storyboard first.** For each slide, record:
- **role:** navigation, statement, dense evidence, focused evidence, synthesis;
- **objective and message;**
- **candidate families;**
- **pattern;**
- **density;**
- **focal figure;**
- **visual assets:** imagery (cover, dividers, closing), map, flags, logos, icons. A deck about places, companies or products that uses none of them needs a reason;
- **techniques:** the catalogue ids the slide borrows (`"techniques": ["T13", "T41", "T67"]`). Choose them from the claim and the
  router, then from the whole catalogue, **not from what has rendered well before**;
- **choice:** one sentence on why this technique carries the claim better than the alternatives. It is required whenever
  the slide uses bars or a ranking (V05) or a table or matrix (V09): say why a slope, waterfall, ring, stacked bar, range,
  scatter, map or diagram would argue it less well. A table is right for look-up and for mixed text and figures; a bar
  is right for an order. Neither is right because it is safe.

The action titles in sequence should read as the executive summary (H1).

**Devices:** choose page and exhibit devices from `DV-devices.md` in the storyboard. A deck of eight or more pages should normally use:
- a designed cover (white, with line fan and photograph);
- at least one proportion device;
- one panel or annotation device;
- line work only on covers, dividers or closings.

**Page roles and typical patterns:**

| Role | Patterns |
|---|---|
| Image-led cover or divider | P7, P5 |
| Statement | P6, A1 |
| Multi-panel dashboard | P3 |
| Dominant chart | P1, or a chart with commentary beneath |
| Chart–table combination | P2, P4 |
| Geographical analysis | P6 with V10; P3 zoom chain |
| Relationship diagram | V11–V13, with or without a panel |
| Comparison matrix | V09 scorecard page |
| Executive conclusion | H1 numbered synthesis; P5 |

**Consistency comes from identity, not layout:**
- typography roles;
- colour roles;
- spacing;
- the header system;
- reporting conventions (C1).

**Variety** (the deck reads as one argument, told with the exhibit each step needs):
- **No visual family on more than two slides** (families: ring, stacked, bars/ranking, two-period, time series, small
  multiples, table/matrix, map, diagram, waterfall, scatter, range/distribution). Analytically parallel pages may repeat:
  record `"repeat": "why"` on those storyboard entries.
- **At least three families** across the evidence slides of a deck.
- When a family repeats, change the technique before changing the claim: a second ranking can become a slope (T13), a
  dot or range plot (T42), or a ranked table with sparklines (T19).

**Checks after planning** (flagged, not enforced):
- **Runs of the same pattern** without a reason.
- **The share of P1 pages**: watch it, don't cap it. P1 is valuable, not the default.
- **Narrative transitions:** dividers and trackers where the argument turns.
- **Recommendations:**
  - follow dense pages with lighter ones where the narrative allows;
  - avoid repeating the same focal figure on adjacent slides unless deliberate (ST4).

**Justified repetition:** analytically parallel pages (country profiles, scenarios) may share a layout on purpose. Record why in the storyboard.

**Status:**
- deck consistency checks exist (`qaDeck`);
- `deck.py build` flags template drift and missing markers. It also flags:
  - slides without technique ids;
  - bars or tables without a `choice`;
  - any family on more than two slides;
  - fewer than three families.
- Rhythm checks (dense/light alternation, repeated focal figures) are not started.
