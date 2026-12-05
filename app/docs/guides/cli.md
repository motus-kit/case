---
folder: Guides
order: 3
---

# CLI

> All of this is in the [case skill](#/d/docs/guides/agents.md) too. `npx casekit skill` teaches it to your coding agent.

Every command is `casekit <command>`. The server starts by itself the first time one needs it. Nothing prompts, every command takes `--json`, and each result is one line, verb first.

## Set up

```sh
casekit init                 # write case.config.tsx
casekit init --provider      # with a provider that wraps every doc
casekit new Button           # a first Button.doc.tsx beside Button.tsx
casekit skill                # teach your coding agent the CLI
casekit doctor               # what's missing; --install gets the browser
```

## Look

```sh
casekit ls                   # every doc and its variants
casekit ls --grep price      # only docs whose name or props match
casekit inspect Button       # props, types, defaults, variants, files, last shots
casekit inspect Button --md  # the same as Markdown, with the guide and accessibility notes
casekit tree Button          # what rendered, as text: role, name, place, size
casekit open Button          # show it in the open viewer, else a browser
```

```text
$ casekit inspect Button
Button  web
  src/Button.tsx:16   src/Button.doc.tsx
  title: string                        = "Save"    What pressing it does, as a verb
  disabled?: boolean                   = false     Shown but not pressable
  tone?: "danger" | "normal" | "quiet" = "normal"
  onPress?: () => void                 action
  variants: disabled · quiet · danger

$ casekit tree Button
button 0,0 60x36
  text "Save" 14,9 32x17
```

## Shoot

```sh
casekit shot Button                  # every variant of one doc
casekit shot Button:danger           # one variant
casekit shot 'Form*'                 # a glob
casekit shot --all                   # everything; prints only what changed or failed
casekit shot Button --width 390      # at a phone's width
casekit shot --all --target web,ios  # only those clients
casekit shot Button --fields path    # just the PNG path, for a script
casekit shot Button --watch --json   # a line each time a save changes the shot
```

```text
$ casekit shot Button:danger
shot web Button:danger .case/shots/Button/web/danger.png 71x36 49ms r1
$ casekit shot Button:danger
cached web Button:danger .case/shots/Button/web/danger.png 71x36 0ms r2
```

The first shot of each variant is copied to `.case/baseline/`. Commit that folder.

## Change and check

```sh
casekit set Button title=Ship  # try props, in the viewer and later shots
casekit set Button --reset     # undo it
casekit check                  # every doc against its baseline
casekit accept Button          # this change is meant: new baseline
casekit accept --dry-run       # list what accept would take
```

```text
$ casekit check
diff web Button 8.9% box 62,0 90x104 .case/shots/Button/web/default.side.png
summary 37 same 1 diff 733ms r4
check failed exit 6
```

`default.side.png` is one picture: was, now, and what changed. Look at it, then fix the code or `accept`.

## Exit codes

```sh
casekit check
case $? in
  0) ;;  # every doc matches its baseline
  1) ;;  # internal error: casekit logs says why
  2) ;;  # usage: read the hint: line
  3) ;;  # no client to render it, so every shot skipped
  4) ;;  # a doc threw or timed out
  5) ;;  # not fresh: the client hasn't picked up the edit yet, shoot again
  6) ;;  # a shot differs from its baseline
esac
```

## The server

```sh
casekit start                  # run it and open the viewer
casekit start --port 8140      # where it listens; auto by default
casekit status                 # server, browser and clients
casekit logs --level warn --since 5m
casekit logs --req r4          # everything for one request, by the id each line ends with
casekit config                 # the config in effect
casekit stop
casekit build --out dist       # the viewer and every web doc as a static site
```

`casekit help <command>` lists a command's flags. `casekit --help --json` is the whole interface as data.
