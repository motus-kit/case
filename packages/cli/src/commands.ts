// Help is the spec: `--flag value  about` per line; no value is a bool, n or k a number.
import type { Run } from "./main";
import { status } from "./status";

export type Command = readonly [help: string, args: number, load: () => Promise<Run>];

const docs = (k: "ls" | "set") => async () => (await import("./docs"))[k];
const server = (k: Exclude<keyof typeof import("./server"), "default">) => async () =>
  (await import("./server"))[k];

export const EXITS: Record<number, string> = {
  0: "ok",
  1: "internal",
  2: "usage",
  3: "no client",
  4: "render error",
  5: "not fresh",
  6: "differs from its baseline",
};

export const COMMANDS: Record<string, Command> = {
  init: [
    `[--provider] [--dry-run]
write case.config.tsx, keep baselines out of .gitignore
  --provider  put a provider in case.config.tsx
  --dry-run  say what it would write, write nothing`,
    0,
    server("init"),
  ],
  new: [
    `<Component> | <path/to/Component.tsx> [--dry-run]
write a first <Component>.doc.tsx next to it
  --dry-run  say what it would write, write nothing
eg: casekit new Button`,
    1,
    async () => (await import("./new")).create,
  ],
  skill: [
    `[claude github opencode] [--dry-run]
teach your agent case (writes <tool>/skills/case/SKILL.md)
no names: each tool this repo uses, else claude
  --dry-run  say what it would write, write nothing
eg: casekit skill claude`,
    9,
    async () => (await import("./skill")).skill,
  ],
  start: [
    `[--platform ios] [--no-open] [--detach]
run the server here and open the viewer
  --platform ios                  also launch the app on a simulator as the case host
  --no-open                       leave the viewer closed
  --detach                        run in the background
  --quiet                         print nothing, open nothing
  --no-color                      no orange reloads or red errors
  --port n|auto                   listen here
  --config path                   config file
  --out dir                       where shots go
  --idle-server 30m               stop when unused this long
  --idle-browser 5m               close the browser when unused this long
  --browser pinned|system|<path>  which browser shoots
  --log text|json                 log format
  --log-level info                least level logged
eg: casekit start --platform ios`,
    0,
    server("start"),
  ],
  stop: ["\nstop the server", 0, server("stop")],
  status: ["\nserver, browser and clients", 0, async () => status],
  config: ["\nthe config in effect", 0, server("config")],
  doctor: [
    `[--install]
check the browser and setup
  --install  download the pinned browser`,
    0,
    server("doctor"),
  ],
  ls: [
    `[--props] [--grep text]
docs and their variants
  --props        props too
  --target t     only this target
  --grep text    only docs whose id or prop names match
eg: casekit ls --grep onPress`,
    0,
    docs("ls"),
  ],
  inspect: [
    `[<id>] [--md]
props, types, defaults, variants, files
  --md                                     the doc as Markdown: guide, accessibility, API; no id: one line per doc
  --platform web|react-native|ios|android  only this platform
eg: casekit inspect Button --md`,
    1,
    async () => (await import("./inspect")).inspect,
  ],
  set: [
    `<id>[:variant] key=value… | --reset [--dry-run] [--session name]
try props; they last until --reset
  --reset         undo every set value
  --dry-run       check the props and print what they would be; set nothing
  --session name  props for this session alone; the viewer and other sessions keep theirs
eg: casekit set Button title="Delete all" disabled=true`,
    99,
    docs("set"),
  ],
  tree: [
    `<id>[:variant]…
what rendered as text: role, name, place and size a line, indented by nesting
  --target web,…           only these targets
  --width n                canvas width
  --session name           with that session's props
eg: casekit tree Button:disabled`,
    1e6,
    async () => (await import("./tree")).tree,
  ],
  shot: [
    `<id>[:variant]… | --all | -
screenshots, held against .case/baseline
- reads ids from stdin, one per line
  --all                    every doc
  --target web,…           only these targets
  --width n                canvas width
  --max-edge n             scale down past this many pixels wide (default 1568)
  --capture device|client  who draws the shot
  --no-fresh               don't wait for the latest edit
  --session name           shoot with that session's props, into its own files
  --new-env                this OS (web) or device (native) becomes the baselines'; else shots from another skip
  --add-env                this OS or device gets baselines of its own, beside the others'; later shots from it use them
  --device udid|name       only the app on this device
  --appearance light|dark  shoot in light or dark, into their own files
  --timeout ms             how long a render, or the app's reload, may take; default 5000
  --verbose                print unchanged shots too
  --watch                  shoot again on each save, printing what changed; --json, a shot a line
  --fields path,size       print only these fields
eg: casekit shot Button:disabled --fields path`,
    1e6,
    async () => (await import("./shot")).shot,
  ],
  check: [
    `[--target web,…] [--session name] [--no-fresh] [--new-env] [--add-env] [--device d] [--appearance a] [--timeout ms]
shoot every doc against its baseline; one summary, one exit code
exit 0 all match, 4 a render error, 6 a change: look, then accept or fix
  --target web,…           only these targets
  --session name           with that session's props
  --no-fresh               don't wait for the latest edit
  --new-env                this OS (web) or device (native) becomes the baselines'
  --add-env                this OS or device gets baselines of its own, beside the others'
  --device udid|name       only the app on this device
  --appearance light|dark  in light or dark, against their own baselines
  --timeout ms             how long a render, or the app's reload, may take; default 5000
eg: casekit check`,
    0,
    async () => (await import("./shot")).check,
  ],
  diff: [
    `[<id>[:variant]…] [--target web,…] [--json]
how each shot differs from its baseline, in numbers; no ids: every changed one
reshoots only what changed since the last shot. exit as check: 6 a change
  --target web,…   only these targets
  --session name   with that session's props
  --no-fresh       don't wait for the latest edit
eg: casekit diff Button:disabled`,
    1e6,
    async () => (await import("./diff")).diff,
  ],
  accept: [
    `[<id>[:variant]…] [--target web,…] [--dry-run]
make the latest shots the baselines; no ids: every changed one
  --target web,…  only these targets
  --dry-run       list what it would accept, change nothing
eg: casekit accept Button`,
    1e6,
    async () => (await import("./accept")).accept,
  ],
  open: [
    `[<id>[:variant]]
show a doc in the open viewer, else open one in your browser
  --no-launch  print the url only
eg: casekit open Button`,
    1,
    server("open"),
  ],
  build: ["[--out dist]\nstatic viewer\n  --out dir  output folder", 0, server("build")],
  logs: [
    `[-f] [--level warn] [--req r1]
the server log
  -f, --follow  keep printing
  --since 5m    only lines this recent
  --level warn  least level
  --grep text   only lines with this text
  --req r1      one request
  --limit n     most lines
eg: casekit logs --req r42`,
    0,
    server("logs"),
  ],
};
