<div align="center">

# Research to Report

**Turn checked financial data into clear, editable slides.**

[See examples](#examples) · [How it works](#how-it-works) · [Get started](#get-started) · [Make a deck](#make-a-deck) · [Limits](#limits)

<img src="docs/images/maturity.png" alt="Slide comparing government debt by years to maturity in eight countries" width="900">

</div>

## What it does

| | |
|---|---|
| **Numbers you can trace** | Each data value links to its source, and the app checks slide figures against the data |
| **Slides you can edit** | Text, charts, maps and icons stay editable; photos and illustrations are inserted as pictures |
| **Layouts that fit the message** | Type what a slide should say and get matching layouts from a set of 56 |
| **Checks before delivery** | Pages with errors, missing parts or too little content are stopped |

It is made for country credit risk, company credit and industry research. It is a working prototype; see [its status](docs/status.md).

## Examples

Every slide below was drawn by this project. Data slides use Eurostat or IMF figures; concept slides are marked as illustrations where needed.

| | |
|:---:|:---:|
| <img src="docs/images/change.png" alt="Paired columns of government debt in 2019 and 2025" width="440"><br>**What changed** | <img src="docs/images/waterfall.png" alt="Waterfall of the French debt ratio by year" width="440"><br>**Why it changed** |
| <img src="docs/images/map.png" alt="Dark world map of interest costs" width="440"><br>**Where it matters** | <img src="docs/images/table.png" alt="Table of debt by time left in eight countries" width="440"><br>**How countries compare** |
| <img src="docs/images/delta.png" alt="French debt and interest bill in 2019 and 2025" width="440"><br>**The key figures** | <img src="docs/images/factors.png" alt="Six factors around the cost of debt" width="440"><br>**What drives it** |
| <img src="docs/images/stages.png" alt="Four stages of a debt cycle" width="440"><br>**How a cycle moves** | <img src="docs/images/roadmap.png" alt="Five-year roadmap with six tasks" width="440"><br>**What happens next** |

## How it works

A report takes six steps: brief, evidence, story, pages, check, deliver. [The process on one page](docs/PROCESS.md).

```mermaid
flowchart LR
  A["Get data<br/>and facts"] --> B["Check<br/>sources"] --> C["Plan<br/>the story"] --> D["Pick layouts<br/>and draw"] --> E["Check<br/>every page"] --> F["Edit and<br/>export"]
  E -. "fix" .-> C
```

Data comes from Eurostat, the IMF, web sources or your own file. The app marks each item as checked (`verified`) or only `reported`.

## Get started

You need **Python 3.11+**, **Node 22**, **uv** and **Chrome**. Run these from the repository folder.

Get the slide engine:

```bash
python3 -I vendor/genoffice/tools/sync.py
```

Install Python packages:

```bash
uv venv --python 3.12 .venv && uv pip install --python .venv/bin/python -e ".[dev,pdf,app]"
```

Build the web app:

```bash
cd app/web && npm install && npm run build && cd ../..
```

Start it, then open <http://127.0.0.1:8791>:

```bash
.venv/bin/python app/server/service.py
```

The chat also needs a local model through Ollama. More detail: [app guide](app/README.md).

## Make a deck

Keep the app running. Replace `<id>` with the project id that the first command prints.

```bash
.venv/bin/python app/server/deck.py new --title "Euro-area debt"
.venv/bin/python app/server/deck.py eurostat <id> --geos FR,IT,DE --metrics fiscal,maturity
.venv/bin/python app/server/deck.py layouts "Debt rose since 2019" --items 5 --data "two dates"
.venv/bin/python app/server/deck.py guide <id> pairs
.venv/bin/python app/server/deck.py build <id>
.venv/bin/python app/server/deck.py apply <id>
```

Before `build`, write the slide plans and read the design rules (`deck.py start <id> --part 1`, then 2 and 3). The [design Skill](.claude/skills/financial-slide-design/SKILL.md) explains every step, and its [examples folder](.claude/skills/financial-slide-design/examples) has ready plans to learn from.

## What is inside

| Folder | What it holds |
|---|---|
| [`app/`](app/README.md) | The web app and its server |
| [`app/web/src/core/design/`](app/web/src/core/design) | Page layouts, charts, maps and colours |
| [`.claude/skills/financial-slide-design/`](.claude/skills/financial-slide-design/SKILL.md) | Design rules, layout list and example plans |
| [`src/frr/`](docs/research-engine.md) | The research record engine and its `frr` command |
| [`research/`](research/china_re/README.md) | A real evidence set for China Re |
| [`editor/`](editor/README.md) | An earlier editor, kept for reference |
| [`docs/`](docs) | Status, design notes and the [research engine guide](docs/research-engine.md) |

## Limits

- It runs on your own computer. It is not ready to be a public website.
- Automatic checks find errors, not weak design. A person should look at every page.
- Planning a whole deck uses Claude Code; the local model plans one page at a time and is slow.
- It cannot read every kind of company report or PDF.

## Data and pictures

- Never commit keys, private company files or confidential data.
- Copy `.env.example` to `.env` for settings. Paid calls are off by default.
- Illustrations from Storyset are **not** in this repository. Use your own copy, follow [its terms](https://storyset.com/terms) and keep the credit.
- Photos must have an open licence, and the source line names them.
