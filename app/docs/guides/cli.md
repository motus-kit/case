---
folder: Guides
order: 3
---

# CLI

> All of this is in the [case skill](#/d/docs/guides/agents.md) too. `npx casekit skill` teaches it to your coding agent.

| Command                            | What it does                                     |
| ---------------------------------- | ------------------------------------------------ |
| `casekit init`                     | Write `case.config.tsx`                          |
| `casekit new <Component>`          | A first doc beside a component                   |
| `casekit skill`                    | Teach your coding agent the CLI                  |
| `casekit start`                    | Run the server and open the viewer               |
| `casekit ls`                       | Docs and their variants                          |
| `casekit shot <id>[:variant]`      | Screenshot one, several, or `--all`              |
| `casekit check`                    | Every doc against its baseline, one exit code    |
| `casekit accept`                   | Make the latest shots the baselines              |
| `casekit inspect <id>`             | Props, types, defaults, variants, files          |
| `casekit tree <id>`                | What rendered, as text: role, name, place, size  |
| `casekit set <id> key=value`       | Change props in an open viewer                   |
| `casekit open [<id>]`              | Show a doc in the open viewer                    |
| `casekit build`                    | A static copy of the viewer                      |
| `casekit status` / `logs` / `stop` | The server                                       |
| `casekit config`                   | The config in effect                             |
| `casekit doctor [--install]`       | What's missing; `--install` gets the browser     |

Every command takes `--json`. `casekit help <command>` lists its flags, and `casekit --help --json` is the whole interface as data.

## Exit codes

| Code | Means                         |
| ---- | ----------------------------- |
| 0    | ok                            |
| 1    | internal error                |
| 2    | usage                         |
| 3    | no client to render it        |
| 4    | render error                  |
| 5    | not fresh                     |
| 6    | differs from its baseline     |
