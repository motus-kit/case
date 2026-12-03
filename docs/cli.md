# CLI

| Command                            | What it does                                  |
| ---------------------------------- | --------------------------------------------- |
| `casekit init`                     | Write `case.config.tsx`                       |
| `casekit skill`                    | Teach your agent case                         |
| `casekit ls`                       | List docs and variants                        |
| `casekit shot <id>[:variant]`      | Screenshot one, several, or `--all`           |
| `casekit inspect <id>`             | Props, types, defaults, variants, files       |
| `casekit inspect [<id>] --md`      | The docs as Markdown, for an agent to browse  |
| `casekit open [<id>]`              | Show a doc in the open viewer, else a browser |
| `casekit start`                    | The server in this terminal, and the viewer   |
| `casekit set <id> …`               | Change props in an open viewer                |
| `casekit build`                    | A static copy of the viewer, web docs only    |
| `casekit status` / `logs` / `stop` | The server                                    |
| `casekit doctor [--install]`       | What's missing; `--install` gets the browser  |

`casekit help <command>` lists flags; `casekit --help --json` is the whole interface as data. Every command takes `--json`.

`casekit build` writes the web viewer with web docs. React Native docs preview live through the app's Expo, so a static build leaves them out for now; the viewer and CLI are the same either way.

Exit codes: 0 ok, 1 internal, 2 usage, 3 no client, 4 render error, 5 not fresh.

## Use it with an agent

```sh
casekit skill                    # for the tools this project already uses
casekit skill claude opencode    # or name them: claude, github, opencode
```

This adds or updates `skills/case/SKILL.md` in each tool's folder.
