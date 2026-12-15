# What each entry point can do (baseline, 2026-12-15)

"Checked" means exercised in this round; "from code" means read from the source, not run.

| Task | Web app | CLI (`app/server/deck.py`) | Skill (`financial-slide-design`) | Who does the work | Written to the project? | Hand-carried? |
|---|---|---|---|---|---|---|
| Create a project | yes (from code) | `deck.py new` | tells the agent to run the CLI | person or agent | yes | no |
| Get official data | research task / chat tool `start_research` (from code) | `deck.py eurostat`, IMF fetchers | instructs which command | Python fetchers, each value fetched twice | yes, as datasets and evidence | no |
| Add facts or a workbook | upload (PDF rating actions) (from code) | `deck.py table`, `facts`, `fact` | instructs | person prepares the CSV | yes | **yes**: the CSV is made by hand |
| Plan the story | not in the web app | `deck.py start`, `guide`, `layouts`, `status`, `approve` | the reading path and six steps | the agent (Claude Code) writes JSON plans | plans and process files in the project folder | no |
| Draw pages | renders chosen plans; chat tools `plan_slide`, `design_slide` (from code) | `deck.py build` (headless Chrome) (checked) | instructs | engine | `built.json`, renders | no |
| Choose between versions | "Choose page designs" panel (from code) | `deck.py variants`, `choices`, `pick` | says the person chooses | person | `choices` | no |
| Put pages in the editor | choices panel places them (from code) | `deck.py apply` (writes to the canvas) | instructs | engine | deck and sidecar | no |
| Edit text, move, undo | yes (GenOffice editor) | no | no | person | yes, with versions | no |
| Check numbers against data | status bar (client check) and export dialog (server check) (checked) | `build` report; `/integrity` | lists the checks | engine | no | no |
| Draft export | yes, with a DRAFT banner (from code) | API only | no | person | `exports/` and log | no |
| Final export | yes, gated by the server (checked) | API only | no | person confirms reported values (who, why) | `exports/` and log with the confirmation | no |
| Chat | needs a local or OpenAI-compatible model (`FRR_MODEL_*`); not exercised this round | no | Claude Code itself | model | thread files | no |
| Research a company from its name | no | no | no | **nobody yet** (M2) | — | **yes**: done by hand today |

Observations for the next rounds:

- Research and story planning happen in Claude Code through the CLI and the Skill; the web app does not plan a
  report. M4 is about bringing these into the web app.
- The only formal delivery path is `POST /api/projects/{pid}/export` with `mode: final`; both the web dialog and the
  in-app self-check use it, so one server rule now governs delivery.
- Batch PNGs (`deck.py build`, choice pictures) are previews and are not gated.
