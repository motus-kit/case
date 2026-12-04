#!/usr/bin/env bun
import { isatty } from "node:tty";
import { Code, RpcError, VERSION } from "@motus-kit/case";
import { type Args, parseArgs, specOf, Usage } from "./args";
import { Client, findRoot } from "./client";
import { COMMANDS } from "./commands";

export type Io = {
  cwd: string;
  client: Client;
  out(line: string): void;
  err(line: string): void;
  data(value: unknown, a: Args): boolean;
  /** What ctrl-c says, set by a command that knows how far it got. */
  cancelled?: () => string;
};
export type Run = (a: Args, io: Io) => Promise<number>;

const EXIT: Record<number, number> = {
  [Code.noDoc]: 2,
  [Code.ambiguous]: 2,
  [Code.invalidParams]: 2,
  [Code.noClient]: 3,
  [Code.notFresh]: 5,
  [Code.staleSchema]: 5,
};

/** What to run next, by wire code. Every error names one. */
const NEXT: Record<number, string> = {
  [Code.noDoc]: "casekit ls",
  [Code.ambiguous]: "casekit ls --grep <name>, then use the full id",
  [Code.noClient]: "casekit status",
  [Code.notFresh]: "run it again; if it keeps failing, casekit logs --level warn",
  [Code.staleSchema]: "run it again",
  [Code.renderTimeout]: "casekit logs --level warn",
};

function find(name: string) {
  const c = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined;
  if (!c) throw new Usage(`unknown command ${name}`, "casekit help");
  return c;
}

async function help(topic: string | undefined, io: Io, json: boolean): Promise<number> {
  if (json && !topic) return (await import("./manifest")).manifest(io);
  const { HELP, more } = await import("./help");
  io.out(topic ? more(topic, find(topic)[0]) : HELP);
  return 0;
}

export async function main(argv: string[], io: Io): Promise<number> {
  const [name = "help", ...rest] = argv;
  try {
    const json = rest.includes("--json");
    if (name === "--version" || name === "-v") {
      io.out(VERSION);
      return 0;
    }
    if (name === "help" || name === "--help")
      return await help(
        rest.find((r) => r !== "--json"),
        io,
        json,
      );
    if (rest.includes("--help")) return await help(name, io, json);
    const [spec, max, load] = find(name);
    const a = parseArgs(rest, { ...specOf(spec), json: "bool", color: "bool" });
    if (a._.length > max) throw new Usage(`unexpected "${a._[max]}"`, `casekit help ${name}`);
    return await (await load())(a, io);
  } catch (e) {
    const err = e as Error;
    const exit = e instanceof Usage ? 2 : e instanceof RpcError ? (EXIT[e.code] ?? 1) : 1;
    const wire = e instanceof RpcError ? e.code : undefined;
    const help = Object.hasOwn(COMMANDS, name) ? `casekit help ${name}` : "casekit help";
    const hint =
      e instanceof Usage
        ? (e.hint ?? help)
        : wire === Code.invalidParams
          ? help
          : (NEXT[wire ?? 0] ?? "casekit logs --level warn");
    if (rest.includes("--json"))
      io.err(
        JSON.stringify({ error: { ...(wire ? { code: wire } : {}), message: err.message, hint, exit } }),
      );
    else io.err(`error${wire ? ` ${wire}` : ""} ${err.message}  hint: ${hint}`);
    return exit;
  }
}

if (import.meta.main) {
  // Not process.stdout: it costs 6 ms to load.
  const [stdout, stderr] = [Bun.stdout.writer(), Bun.stderr.writer()];
  // Errors red, in a terminal only: pipes and agents get plain text.
  const tty = [isatty(1), isatty(2)];
  const print = (to: Bun.FileSink, line: string) => {
    const red =
      tty[to === stdout ? 0 : 1] && !process.argv.includes("--no-color") && line.startsWith("error");
    to.write(red ? `\x1b[31m${line}\x1b[39m\n` : `${line}\n`);
    to.flush();
  };
  const io: Io = {
    cwd: process.cwd(),
    client: new Client(await findRoot(process.cwd())),
    out: (l) => print(stdout, l),
    err: (l) => print(stderr, l),
    data: (v, a) => {
      if (a.json) print(stdout, JSON.stringify(v));
      return Boolean(a.json);
    },
  };
  process.on("SIGINT", () => {
    print(stderr, io.cancelled?.() ?? "cancelled");
    process.exit(130);
  });
  const code = await main(process.argv.slice(2), io);
  await Promise.all([stdout.end(), stderr.end()]);
  // A stopped server must not wait for timers that are still pending, like a page that never connected.
  process.exit(code);
}
