---
id: GN
type: method
layer: Deck
name: Reproduce the quality without copying the examples
aliases: [OVERFIT]
refs: []
---

**Purpose:** use what was learned on any topic, data and colour. The recipes are tools, not templates. Load this card at the
storyboard step.

## Three layers: keep them apart

| Layer | What it is | When it changes |
|---|---|---|
| **Principles** | true on every page: the list below | almost never |
| **Methods** | page and chart types (`PG-pages.md`, `DV-devices.md`) | pick by the claim |
| **Examples** | plans in `examples/` | syntax only: never reuse their topic, headline, countries, icons, column widths or figures by habit |

## Principles

1. One claim per page, and the page proves it.
2. One thing stands out. The rest is quiet.
3. Every chart says what it shows; every colour says what it means.
4. The numbers a reader looks for are written, near the mark.
5. A second layer adds something the chart does not say.
6. Like things line up; different things are set apart by space or a thin line.
7. Space is used on purpose: no empty middle, no small chart in a large field.
8. Marks and icons identify. They do not decorate.
9. Say what is projected, partial, illustrative or on another scale.
10. Use the plainest form that proves the claim.

## Choose the method from the claim

Use `deck.py layouts "<claim>" ...` (catalogue: `layouts.json`, 57 layouts with the claims they suit, item ranges, the data
they need, and how sober they are). If two fit, take the one the deck has not used. If none fits, use a plain chart well; do
not force a showy one. The search matches words, so reword the claim when the answers look wrong: it does not understand
meaning. `NO MATCH` means its answers are not recommendations: decide the relation yourself first.

## Limits (tested: few and many entities, long names, small and large numbers, narrow and wide, light, dark and red)

| Form | Entities | Narrowest module |
|---|---|---|
| `pairs` | up to 7 | 560 px |
| `panels` | 4 to 7 | 760 px |
| `gauge` | 2 to 3 | 400 px |
| `delta` | the focus and up to 4 peers | 330 px |
| `slope` | up to 8 | 480 px |
| `nested` | up to 5 | 600 px |
| `barTable`, ranked bars, `dot` | up to 10 tested | 330 px |
| `path` | exactly 4 steps | full page |
| `cross` | exactly 4 values | half page |

Forms that need a whole in parts (`panels`, `gauge`, 100% bars, `opened`) take any parts, from a file with `part_of`, `part`
and `part_order`, as well as debt by maturity.

## Signs that a deck is copying the examples

- the same form as the example on the same topic;
- more than two pages with the same columns (for example 8 + 4 with a panel);
- every page has a panel, or every page has flags;
- an icon or photo chosen because it was in an example;
- a headline with an example's shape ("X still pays the most; Y has moved above Z") on several pages.

Change one of: the method, the proportions, where the conclusion sits, or whether there is a panel.

## Before calling something general

Draw it with another topic, another colour, twice as many items and half as many, long names, and a narrow module
(`designed-stress.test.ts` does this for charts). Say what was not tested. `designed-layouts.test.ts` does this for twenty page layouts: counts, 3 to 15 words, short and long titles, light, dark
and red identities; and it checks that no fixed blue is left in a warm identity. A whole deck on a topic outside economics
(a school library, brick red, layouts chosen only by the recommender) was built on 3 December 2026 and showed faults that
no debt deck had shown. Still untested: other languages, very long decks, and photographs other than a few.
