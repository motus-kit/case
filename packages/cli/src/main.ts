#!/usr/bin/env bun
import { Code, RpcError } from "@motus-kit/case";
import { type Args, parseArgs, type Spec, Usage } from "./args";
import { Client, findRoot } from "./client";
import { status } from "./status";

export type Io = {
  cwd: string;
  client: Client;
  out(line: string): void;
  err(line: string): void;
  /** Print as JSON when asked. True if it did. */
  data(value: unknown, a: Args): boolean;
  /** What ctrl-c says, set by a command that knows how far it got. */
  cancelled?: () => string;
};
type Run = (a: Args, io: Io) => Promise<number>;
type Command = { flags: Spec; args: number; load(): Promise<Run> };

const docs = (k: "ls" | "show" | "set") => async () => (await import("./docs"))[k];
const server = (k: Exclude<keyof typeof import("./server"), "default">) => async () =>
  (await import("./server"))[k];
const start: Spec = {
  detach: "bool",
  quiet: "bool",
  open: "bool",
  port: "string",
  config: "string",
  out: "string",
  pages: "number",
  "idle-server": "string",
  "idle-browser": "string",
  browser: "string",
  prewarm: "bool",
  log: "string",
  "log-level": "string",
};
const shot: Spec = {
  all: "bool",
  target: "string",
  width: "number",
  "max-edge": "number",
  fresh: "bool",
  capture: "string",
  verbose: "bool",
  fields: "string",
};
const logs: Spec = {
  follow: "bool",
  since: "string",
  level: "string",
  grep: "string",
  req: "string",
  limit: "number",
};

const COMMANDS: Record<string, Command> = {
  init: { flags: { web: "bool", "react-native": "bool", provider: "bool" }, args: 0, load: server("init") },
  skill: { flags: {}, args: 9, load: async () => (await import("./skill")).skill },
  start: { flags: start, args: 0, load: server("start") },
  stop: { flags: {}, args: 0, load: server("stop") },
  status: { flags: {}, args: 0, load: async () => status },
  config: { flags: {}, args: 0, load: server("config") },
  ls: { flags: { props: "bool", target: "string", grep: "string" }, args: 0, load: docs("ls") },
  inspect: { flags: { platform: "string" }, args: 1, load: async () => (await import("./inspect")).inspect },
  read: { flags: {}, args: 1, load: async () => (await import("./read")).read },
  show: { flags: {}, args: 1, load: docs("show") },
  set: { flags: { reset: "bool" }, args: 99, load: docs("set") },
  shot: { flags: shot, args: 1e6, load: async () => (await import("./shot")).shot },
  open: { flags: { launch: "bool" }, args: 1, load: server("open") },
  build: { flags: { out: "string" }, args: 0, load: server("build") },
  doctor: { flags: { install: "bool" }, args: 0, load: server("doctor") },
  logs: { flags: logs, args: 0, load: server("logs") },
};

const EXIT: Record<number, number> = {
  [Code.noDoc]: 2,
  [Code.ambiguous]: 2,
  [Code.invalidParams]: 2,
  [Code.noClient]: 3,
  [Code.notFresh]: 5,
  [Code.staleSchema]: 5,
};

async function help(topic: string | undefined, io: Io): Promise<number> {
  const { HELP, MORE } = await import("./help");
  io.out(topic ? `casekit ${topic}\n${MORE[topic] ?? "no flags"}` : HELP);
  return 0;
}

export async function main(argv: string[], io: Io): Promise<number> {
  const [name = "help", ...rest] = argv;
  try {
    if (name === "help" || name === "--help") return await help(rest[0], io);
    if (rest.includes("--help")) return await help(name, io);
    const c = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : undefined;
    if (!c) throw new Usage(`unknown command ${name}`, "casekit help");
    const a = parseArgs(rest, { ...c.flags, json: "bool", color: "bool" });
    if (a._.length > c.args) throw new Usage(`unexpected "${a._[c.args]}"`, `casekit help ${name}`);
    return await (await c.load())(a, io);
  } catch (e) {
    const err = e as Error;
    const code = e instanceof Usage ? 2 : e instanceof RpcError ? (EXIT[e.code] ?? 1) : 1;
    const hint = e instanceof Usage && e.hint ? `  hint: ${e.hint}` : "";
    const wire = e instanceof RpcError ? ` ${e.code}` : "";
    io.err(`error${wire} ${err.message}${hint}`);
    return code;
  }
}

if (import.meta.main) {
  // Not process.stdout: it costs 6 ms to load.
  const [stdout, stderr] = [Bun.stdout.writer(), Bun.stderr.writer()];
  const print = (to: Bun.FileSink, line: string) => {
    to.write(`${line}\n`);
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
