import { specOf } from "./args";
import { COMMANDS } from "./commands";
import type { Run } from "./main";

/** Every command, its arguments and flags: the interface scripts and agents rely on. */
export const manifest: Run = async (a, io) => {
  const commands = Object.entries(COMMANDS).map(([name, [help, args]]) => {
    const [usage = "", about = ""] = help.split("\n");
    return { name, usage, about, args, flags: specOf(help) };
  });
  if (io.data({ commands, global: { json: "bool", color: "bool" } }, a)) return 0;
  for (const [name, [help]] of Object.entries(COMMANDS)) {
    const flags = Object.entries(specOf(help)).map(([f, k]) =>
      k !== "bool" ? `--${f} ${k}` : help.includes(`--no-${f}`) ? `--no-${f}` : `--${f}`,
    );
    io.out([name, ...flags].join(" "));
  }
  return 0;
};
