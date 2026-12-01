import { COMMANDS, EXITS } from "./commands";

const top = Object.entries(COMMANDS).map(([name, [help]]) => {
  const [use = "", about = ""] = help.split("\n");
  return [`${name} ${use}`.trim(), about] as const;
});
const width = Math.max(...top.map(([l]) => l.length));

export const HELP = [
  "case: component docs and screenshots for agents",
  "",
  "usage: casekit <command> [flags]",
  "",
  ...top.map(([l, r]) => `  ${l.padEnd(width)}  ${r}`),
  "",
  "Every command takes --json. casekit help <command> for its flags.",
  `exit: ${Object.entries(EXITS)
    .map(([n, s]) => `${n} ${s}`)
    .join(", ")}`,
].join("\n");

export const more = (name: string, help: string) => `usage: casekit ${name} ${help}`.replace(" \n", "\n");
