---
folder: Guides
order: 4
---

# With an agent

A coding agent can't see what it builds. case gives it eyes: it shoots the component it changed, opens the PNG, and checks every other component before it says it's done.

## Set up

```sh
npx casekit skill                    # for the tools this project already uses
npx casekit skill claude opencode    # or name them: claude, github, opencode
```

This writes `skills/case/SKILL.md` into each tool's folder, such as `.claude/skills/case/SKILL.md`. Commit it, so every agent on the repo gets it. Run it again after an upgrade: only the part between its marks is replaced, so your own notes stay.

The skill is the whole of these docs in one page: the loop below, every command, every doc field and config key.

## The loop

```sh
casekit ls --grep Price          # 1. find the doc; none? casekit new Price
casekit inspect Price --md       # 2. what it's for, what it takes
# 3. edit src/Price.tsx
casekit shot Price               # 4. render the edit, then open the PNG and look
casekit shot --all               # 5. before finishing: every doc, only what changed prints
```

Every line it reads back starts with a verb and ends with a request id, so it knows what happened without reading further.

```text
shot web Price .case/shots/Price/web/default.png 96x24 41ms r1
```

## When it breaks

An error says where, and the next command to run.

```text
error web Price:broken -32007 RangeError: Invalid currency code at src/Price.tsx:12:8 r4
hint: fix src/Price.tsx, then casekit shot Price:broken; full stack: casekit logs --req r4
```

A change against the baseline comes as numbers first: how much, and where. The agent opens a picture only if the numbers don't say enough, and then a small one, cut to the change.

```text
$ casekit diff Button
diff web Button 6.6% 1037px
box web Button 16,16 35x72
box web Button 101,16 35x72
crop web Button .case/shots/Button/web/default.crop.png
```

Meant? `casekit accept Button`. Not meant? Fix the code and shoot again.

## Done means checked

```sh
casekit check && echo done    # exit 0: every doc matches its baseline
```

Exit codes are fixed, so a hook or CI can branch on them: 4 a doc threw, 5 shoot again, 6 a shot differs. [CLI](#/d/docs/guides/cli) lists them all.

## Several agents, one server

```sh
casekit set Price amount=0 --session ana     # Ana's props, nobody else's
casekit shot Price --session ana             # lands in .case/shots/Price/web@ana/
```

Each session keeps its own props and shots. They're held against the one baseline but never accepted, so one agent can't move it for the rest.

## Why it suits an agent

- One line a result, path first: grep it, or `--json` for the same words as data.
- Nothing prompts and nothing waits for a person.
- `casekit --help --json` is every command and flag, for an agent that wants to read the interface itself.
- Shots are cached: the same doc and code costs `0ms`, so shooting often is free.

## Plain Markdown

Every page on the site is also plain Markdown. Add `.md` to its address: [#/d/docs/guides/agents.md](#/d/docs/guides/agents.md) is this page. A static build also writes each one as a file, `d/<path>.md` for pages and `c/<id>.md` for components, with [`llms.txt`](llms.txt) listing them all, so an agent can fetch any page without a browser.
