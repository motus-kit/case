export const HELP = `case — component docs and screenshots for agents

case init [--provider]               write case.config.tsx, .gitignore entry
case skill [claude github opencode]  teach your agent case (adds or updates SKILL.md)
case start [--detach]                start the server (other commands start it for you)
case stop | status | config | doctor [--install]
case ls [--props] [--target web] [--grep text]
case inspect <id>                    props, types, defaults, variants, files
case show <id>[:variant]             show a doc in the open viewer
case set <id>[:variant] key=value… | --reset
case shot <id>[:variant]… | --all | -   screenshots into .case/shots
case open [<id>]                     viewer in your browser
case build [--out dist]              static viewer
case logs [-f] [--since 5m] [--level warn] [--grep text] [--req r1]

Every command takes --json. case help <command> for flags.
exit: 0 ok, 1 internal, 2 usage, 3 no client, 4 render error, 5 not fresh`;

export const MORE: Record<string, string> = {
  shot: "--all --target web,… --width n --max-edge n --no-fresh --verbose --fields path,size\ncase shot Button:disabled --fields path",
  start:
    "--detach --port n|auto --config path --out dir --pages k --idle-server 30m --idle-browser 5m\n--browser pinned|system|<path> --no-prewarm --log text|json --log-level info\ncase start --detach",
  ls: "--props --target t --grep text\ncase ls --grep onPress",
  inspect: "--platform web|react-native|ios|android\ncase inspect Button",
  set: '--reset\ncase set Button title="Delete all" disabled=true',
  logs: "-f --since 5m --level warn --grep text --req r1 --limit n\ncase logs --req r42",
  open: "--no-launch prints the url only\ncase open Button",
  build: "--out dir\ncase build --out dist",
  init: "--provider also writes case.provider.tsx\ncase init --provider",
  skill:
    "no names: every tool this repo uses, else claude\nwrites <.claude|.github|.opencode>/skills/case/SKILL.md\ncase skill claude",
  doctor: "--install downloads the pinned browser\ncase doctor --install",
};
