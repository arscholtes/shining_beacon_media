# docs

| File | Holds | Update when |
|---|---|---|
| `BUILD_BRIEF.md` | The website: look and rules, route to artboard, shared components, data to gather, build order | A route, component or design rule changes |
| `DEVELOPMENT.md` | How to run, test and debug the system in Docker and PyCharm | `compose.yaml`, an image file or a run button changes |
| `COVERAGE.md` | What data is loaded and what comes next, with source and key | A loader lands or a source changes |
| `ELECTION_NIGHT.md` | When prod may change, and what to scale up on an election night, with commands, costs and undo; linked from the top of the README | A Machine size, a plan, a price or a job changes, and after every election night (its log) |
| `writers/rules.md` | The rules every writer agent shares. Each `.claude/agents/writer-*.md` carries this text word for word, and a test holds them to it | A rule for the writers changes: edit it here, then paste it over the same section in each writer file |
| `lessons/rules.md` | The rules every lesson writer shares. Each `.claude/agents/lesson-*.md` carries this text word for word, and the voice and own-writing sections of the article writer it shares a voice with; tests hold them to both | A rule for the lesson writers changes, or an article writer's voice does: edit it, then paste it over the same section in each lesson writer file |
| `ai/main.md` | The repo-wide instructions; root `CLAUDE.md` and `AGENTS.md` link to it | A convention changes |

`SCHEMA.md` and `README.md` live at the repo root. The README's row counts and commands
are checked by hand: recount from the database when a number changes.

## Rules

- Say what is true now. No history of how it got that way.
- Mark anything not run or not checked as such. `COVERAGE.md` says which loaders are
  "written against the public docs but untested"; keep that honest.
- A claim about how a source behaves links the source's own documentation.
- The design canvas is the source of truth for every screen. Link an artboard as
  `<canvas url>#artboard-<FileName>`. Text in [brackets] on the canvas is a placeholder.
- Plans are not kept here. They are written outside the repo for the owner to approve.
