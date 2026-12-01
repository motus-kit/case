import { contract, type Dump } from "@motus-kit/case";
import { specOf } from "./args";
import { COMMANDS, EXITS } from "./commands";
import type { Run } from "./main";

const of = (m: keyof typeof contract.server): Dump => {
  const r = contract.server[m];
  return "result" in r ? r.result.dump : {};
};
type D = { type?: string; fields?: Record<string, D>; of?: D; values?: string[]; optional?: boolean };
/** A dump as a TypeScript type, which reads in a line where the dump takes a page. */
export function typeText(d: D): string {
  if (d.type === "enum") return (d.values ?? []).map((v) => JSON.stringify(v)).join(" | ");
  if (d.type === "array")
    return d.of?.type === "enum" ? `(${typeText(d.of)})[]` : `${typeText(d.of ?? {})}[]`;
  if (d.type === "record") return `Record<string, ${typeText(d.of ?? {})}>`;
  const plain: Record<string, string> = {
    int: "number",
    bool: "boolean",
    json: "unknown",
    bin: "Uint8Array",
  };
  if (d.type !== "object") return plain[d.type ?? ""] ?? d.type ?? "unknown";
  const f = Object.entries(d.fields ?? {}).map(([k, v]) => `${k}${v.optional ? "?" : ""}: ${typeText(v)}`);
  return `{ ${f.join("; ")} }`;
}
/** What `--json` prints, where it is a server reply. */
const OUTPUT: Record<string, () => D> = {
  status: () => of("server.status"),
  config: () => of("config.get"),
  ls: () => of("docs.list"),
  inspect: () => of("docs.inspect"),
  set: () => of("props.set"),
  shot: () => (of("shot.capture") as D).fields?.shots ?? {},
  check: () => (of("shot.capture") as D).fields?.shots ?? {},
  // One per line.
  logs: () => (of("logs.list") as D).of ?? {},
};

/** Every command, its arguments, flags and output, and the exit codes: what scripts and agents rely on. */
export const manifest: Run = async (a, io) => {
  const commands = Object.entries(COMMANDS).map(([name, [help, args]]) => {
    const [usage = "", about = ""] = help.split("\n");
    const out = OUTPUT[name]?.();
    const output = out && typeText(out);
    return { name, usage, about, args, flags: specOf(help), ...(output ? { output } : {}) };
  });
  if (io.data({ commands, global: { json: "bool", color: "bool" }, exits: EXITS }, a)) return 0;
  for (const [name, [help]] of Object.entries(COMMANDS)) {
    const flags = Object.entries(specOf(help)).map(([f, k]) =>
      k !== "bool" ? `--${f} ${k}` : help.includes(`--no-${f}`) ? `--no-${f}` : `--${f}`,
    );
    io.out([name, ...flags].join(" "));
  }
  io.out(
    `exit ${Object.entries(EXITS)
      .map(([n, s]) => `${n} ${s}`)
      .join(", ")}`,
  );
  return 0;
};
