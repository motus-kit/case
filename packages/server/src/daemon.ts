// One server per project: server.json says where it is, server.lock stops two from starting at once.
import {
  closeSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { homedir } from "node:os";
import { join, relative } from "node:path";
import { VERSION } from "@motus-kit/case";
import { ALL } from "./capture";
import { type Flags, loadConfig } from "./config";
import { CASE, tidy } from "./layout";
import { type Level, Log } from "./log";
import { serve, socketPath } from "./server";

export type StartOptions = {
  cwd: string;
  config?: string;
  flags?: Flags;
  level?: Level;
  json?: boolean;
  /** Print a summary, then the log. Off when detached. */
  print?: (line: string) => void;
  /** Paint hot reloads orange and errors red. */
  color?: boolean;
  /** Launch the app on this platform as the case host: ios. */
  platform?: string;
  /** Called once the server listens, with its URL. */
  ready?: (url: string) => void;
};

/** Long enough for any server to start listening. */
const STARTING = 15_000;

/** After a crash or a reboot the pid can be another program's, so an old lock also needs an open socket. */
async function held(file: string, socket: string): Promise<boolean> {
  try {
    const pid = Number(readFileSync(file, "utf8"));
    if (!pid) return false;
    process.kill(pid, 0);
    if (Date.now() - statSync(file).mtimeMs < STARTING) return true;
    (await Bun.connect({ unix: socket, socket: { data() {} } })).end();
    return true;
  } catch {
    return false;
  }
}

async function lock(file: string, socket: string): Promise<boolean> {
  for (let i = 0; i < 2; i++) {
    try {
      const fd = openSync(file, "wx");
      writeSync(fd, String(process.pid));
      closeSync(fd);
      return true;
    } catch {
      if (await held(file, socket)) return false;
      rmSync(file, { force: true });
    }
  }
  return false;
}

/** Runs until stopped. False when another server already has the project. */
export async function start(o: StartOptions): Promise<boolean> {
  const config = await loadConfig(o.cwd, o.config, o.flags);
  const at = (p: string) => join(config.root, p);
  mkdirSync(at(CASE.run), { recursive: true });
  const [lockFile, info] = [at(CASE.lock), at(CASE.server)];
  if (!(await lock(lockFile, socketPath(config.root)))) return false;
  const log = new Log({
    file: at(CASE.log),
    ...(o.level ? { level: o.level } : {}),
    ...(o.json ? { json: true } : {}),
    // JSON streams from the first line. Text waits for the summary, then tails.
    ...(o.print && o.json ? { print: o.print } : {}),
  });
  let stopped = () => {};
  const done = new Promise<void>((r) => {
    stopped = r;
  });
  try {
    const { app, stop, port, socket, launch } = await serve(config, log);
    const state = {
      pid: process.pid,
      port,
      socket,
      version: VERSION,
      root: config.root,
      started: Date.now(),
    };
    writeFileSync(info, JSON.stringify(state));
    tidy(config.root);
    log.info("case", `${VERSION} root ${config.root} config ${config.path ?? "none"}`);
    log.info("listen", `${app.url} sock ${socket}`);
    app.onStop = stopped;
    for (const s of ["SIGINT", "SIGTERM"] as const) process.on(s, stopped);
    await app.start().catch((e: Error) => log.error("error", e.message));
    if (o.print && !o.json) {
      const home = (p: string) => p.replace(homedir(), "~");
      const counts = ALL.map(
        (t) => [t, app.docs.all().filter((e) => e.platforms.includes(t)).length] as const,
      );
      const rows: [string, string][] = [
        ["case", VERSION],
        ["viewer", `${app.url}/`],
        ["project", home(config.root)],
        ["config", config.path ? relative(config.root, config.path) : "none"],
        [
          "docs",
          `${app.docs.entries.size} (${
            counts
              .filter(([, n]) => n)
              .map(([t, n]) => `${t} ${n}`)
              .join(", ") || "none"
          })`,
        ],
        ["log", CASE.log],
        ["pid", String(process.pid)],
        ["stop", "Ctrl-C"],
      ];
      const w = Math.max(...rows.map(([, v]) => v.length));
      const rule = `+${"-".repeat(9)}+${"-".repeat(w + 2)}+`;
      for (const l of [rule, ...rows.map(([k, v]) => `| ${k.padEnd(7)} | ${v.padEnd(w)} |`), rule, "---"])
        o.print(l);
      const print = o.print;
      // Stacks lose library frames here; casekit logs --req has them whole.
      const tidy = (s: string) =>
        s
          .split("\n")
          .filter((l) => l.trim() && !l.includes("/node_modules/"))
          .join("\n")
          .replaceAll(`${config.root}/`, "");
      // Hot reloads orange; errors and their stacks red.
      const paint = (s: string) =>
        / \[reload\] /.test(s)
          ? `\x1b[38;5;208m${s}\x1b[39m`
          : /^\S+ {2}error /.test(s)
            ? `\x1b[31m${s}\x1b[39m`
            : s;
      // Unchanged shots stay in the log file: the terminal shows what changed.
      const skip = ["case", "listen", "docs", "same", "cached"];
      log.tail(o.color ? (s) => print(paint(tidy(s))) : (s) => print(tidy(s)), skip);
    }
    o.ready?.(app.url);
    if (o.platform && o.platform !== "web")
      void launch(o.platform).catch((e: Error) => log.error("launch", e.message));
    await done;
    await stop();
  } finally {
    rmSync(info, { force: true });
    rmSync(lockFile, { force: true });
    await log.flush();
  }
  return true;
}
