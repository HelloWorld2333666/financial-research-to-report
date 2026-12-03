---
id: S2
type: asset
layer: L4c (production: asset pipeline)
name: Imagery and linework (photos, cutouts, duotone, illustrations, line patterns, motifs)
aliases: [T73, T74, T75, T76, T77, T78, BG2, BG3, BG4]
refs: [u19, u20, u18, u05]
---

**Purpose:** reinforce the subject and the identity: architecture for a country deck, equipment for a medical company, ports for logistics.

**Treatments (R8):**
- **recolouring or duotone** into the palette (u19, u20);
- **cropping** into a field or by the slide edge (T73, u18);
- **cutouts** (T74);
- **layered compositions** (P7);
- **contained image cards**, also acceptable when well designed.

**Content:**
- photographs;
- illustrations (T75; in rings or as column headers);
- **dense abstract line patterns (T76):** scale well to large areas;
- **figurative line-art motifs (T77):** keep small. Crude, low-detail drawings should not be enlarged excessively (R12).

**Production (T78, the asset pipeline):**
1. Decide the visual need first: what the reader should recognise (the region at night, the strait from orbit, the port).
2. Source it: `python app/server/assets.py search "<subject>"` lists Wikimedia Commons files with their licences; only public domain, CC0, CC BY and CC BY-SA are accepted (NASA and other government imagery is usually public domain). Generation needs the user's approval (no paid tool without it).
3. Plan it as an `image` object (`role: photo`, `asset: "commons:<File>"`, `focus` [x, y] for the crop, `treatment`: `edge-left` to meet a title field, `fade-left`/`fade-bottom` for text over the picture, `duotone`/`tint` to bring a colour photo into the palette). The crop and treatment are computed for the box at build time.
4. Provenance is automatic: the picture's description holds key, author, licence and URL; the source line gets a credit.

**Where imagery is expected:** covers, dividers and closing pages (P5, P7) always carry a picture or a map; a blank title field needs a recorded reason.

**Hard constraints:**
- Recorded source and licence.
- Never data-like.
- Never obscures evidence.
- Charts and data stay native and editable.

**Risks:**
- **Works when** the image is the topic and integrated with the palette.
- **Fails when:**
  - unrelated stock imagery;
  - pictograms enlarged;
  - photos behind dense marks.

**Illustrations** (`art:` keys, private local library)
- Search by idea: `deck.py art "<idea>" --used <keys already used>`. If it answers `none`, use no picture.
- **Decide for every page in the story** (`picture` in the storyboard): `{"use": "art:…", "shows": "…", "mood": "negative"}` or `{"none": "why not"}`.
- **Use one only if all three are true:** the page has free space and no chart, map or table; a reader who skips the words still sees the
  page's point; the mood fits (no smiling people beside a loss).
- Consider first: covers, section pages, closings. May use: pages of ideas, causes or advice, and a summary with space. Not on data or dark
  pages. A company page takes its logo first; a page about places takes a map first.
- **The picture must do a job.** Test: take it away. If the page still says the same, it was decoration: leave it out. Three jobs:
  1. **It is the argument:** its parts are the page's points, and texts point at them (`scene`: an iceberg's tip and body).
  2. **It stands in the structure:** a small scene inside each step of a path, showing that very step (`path` with `step.art`).
  3. **It carries an opener:** one large object, off-centre, on a cover or section page.
- Choose pictures of the **thing itself** (an iceberg, an hourglass, a ship). A person standing beside a symbol says nothing.
- Approved by the user (4 December 2026): the labelled iceberg (`scene`) and the path with a small scene in each loop.
- Rejected by the user (4 December 2026): three standing people in a row of cards. Same size, same pose, no job.
- About one or two in a five-page report. Open the file named in `look` before choosing: the search matches words, not meaning.
- Watch what is drawn in: dollars on a euro page, a phone on a page about banks.
- At most one per page, and at most a third of the pages. Light pages only: dark clothes vanish on dark ones.
- The engine removes the grey room, recolours the blue to the deck's colour and adds the credit. Do not add duotone or fades.
- One style only (Rafiki). A picture must not say something the page does not: an arrow up beside a falling series is an error.
- Never download from Storyset by program: its terms forbid it. Never put the files in the repository. New files are added by a person.

**Status**
| Dimension | State |
|---|---|
| Engine | Renders pictures |
| Builder | **Exposed:** Commons search and fetch with licence gate; `image` objects in slots and covers; crop to box (focus point), duotone, tint, fades and edge blends rendered to the picture; credits added to the source line |
| Editability | Picture (prepared per box; re-prepared on redesign) |
| Readiness | Photos designed (tested) on cover and closing pages; cutouts and line patterns not started |
| Visual gap | Medium (no cutouts, no layered compositions yet) |
