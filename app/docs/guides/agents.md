---
folder: Guides
order: 4
---

# With an agent

```sh
casekit skill                    # for the tools this project already uses
casekit skill claude opencode    # or name them: claude, github, opencode
```

This writes `skills/case/SKILL.md` into each tool's folder. From then on the agent knows to shoot what it changes, look at the PNG, and run `casekit check` before it says it's done.

What makes the CLI easy for an agent:

- One line a result, the path to the PNG first.
- `--json` on every command, with the same words.
- Fixed exit codes, so a script can branch without reading.
- A hint on each error: the file to fix, and the command that shows the full stack.
- `casekit set --session name` gives each agent its own props, apart from the viewer's.

```
error web Price:broken -32007 RangeError: Invalid currency code at src/Price.tsx:12:8 r4
hint: fix src/Price.tsx, then casekit shot Price:broken; full stack: casekit logs --req r4
```
