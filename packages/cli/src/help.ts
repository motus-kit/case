export const HELP = `case — component docs and screenshots for agents

casekit init [--provider]               write case.config.tsx, keep baselines out of .gitignore
casekit skill [claude github opencode]  teach your agent case (adds or updates SKILL.md)
casekit start [--detach]                start the server (other commands start it for you)
casekit stop | status | config | doctor [--install]
casekit ls [--props] [--target web] [--grep text]
casekit inspect <id>                    props, types, defaults, variants, files
casekit read [<id>]                     the docs as Markdown: guide, accessibility, API
casekit show <id>[:variant]             show a doc in the open viewer
casekit set <id>[:variant] key=value… | --reset
casekit shot <id>[:variant]… | --all | -   screenshots into .case/compare, held against .case/baseline
casekit open [<id>]                     viewer in your browser
casekit build [--out dist]              static viewer
casekit logs [-f] [--since 5m] [--level warn] [--grep text] [--req r1]

Every command takes --json. casekit help <command> for flags.
exit: 0 ok, 1 internal, 2 usage, 3 no client, 4 render error, 5 not fresh`;

export const MORE: Record<string, string> = {
  shot: "--all --target web,… --width n --max-edge n --capture device|client --no-fresh --verbose --fields path,size\ncasekit shot Button:disabled --fields path",
  start:
    "--detach --port n|auto --config path --out dir --pages k --idle-server 30m --idle-browser 5m\n--browser pinned|system|<path> --no-prewarm --log text|json --log-level info\ncasekit start --detach",
  ls: "--props --target t --grep text\ncasekit ls --grep onPress",
  inspect: "--platform web|react-native|ios|android\ncasekit inspect Button",
  read: "no id: one line per doc\ncasekit read Button",
  set: '--reset\ncasekit set Button title="Delete all" disabled=true',
  logs: "-f --since 5m --level warn --grep text --req r1 --limit n\ncasekit logs --req r42",
  open: "--no-launch prints the url only\ncasekit open Button",
  build: "--out dir\ncasekit build --out dist",
  init: "--provider puts a provider in case.config.tsx\ncasekit init --provider",
  skill:
    "no names: every tool this repo uses, else claude\nwrites <.claude|.github|.opencode>/skills/case/SKILL.md\ncasekit skill claude",
  doctor: "--install downloads the pinned browser\ncasekit doctor --install",
};
