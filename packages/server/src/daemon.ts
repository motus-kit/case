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
import { join } from "node:path";
import { VERSION } from "@motus-kit/case";
import { type Flags, loadConfig } from "./config";
import { type Level, Log } from "./log";
import { serve, socketPath } from "./server";

export type StartOptions = {
  cwd: string;
  config?: string;
  flags?: Flags;
  level?: Level;
  json?: boolean;
  /** Print the log. Off when detached. */
  print?: (line: string) => void;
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
  const dir = join(config.root, ".case");
  mkdirSync(dir, { recursive: true });
  const [lockFile, info] = [join(dir, "server.lock"), join(dir, "server.json")];
  if (!(await lock(lockFile, socketPath(config.root)))) return false;
  const log = new Log({
    file: join(dir, "server.log"),
    ...(o.level ? { level: o.level } : {}),
    ...(o.json ? { json: true } : {}),
    ...(o.print ? { print: o.print } : {}),
  });
  let stopped = () => {};
  const done = new Promise<void>((r) => {
    stopped = r;
  });
  try {
    const { app, stop, port, socket } = await serve(config, log);
    const state = {
      pid: process.pid,
      port,
      socket,
      version: VERSION,
      root: config.root,
      started: Date.now(),
    };
    writeFileSync(info, JSON.stringify(state));
    log.info("case", `${VERSION} root ${config.root} config ${config.path ?? "none"}`);
    log.info("listen", `${app.url} sock ${socket}`);
    app.onStop = stopped;
    for (const s of ["SIGINT", "SIGTERM"] as const) process.on(s, stopped);
    app.start().catch((e: Error) => log.error("error", e.message));
    o.ready?.(app.url);
    await done;
    await stop();
  } finally {
    rmSync(info, { force: true });
    rmSync(lockFile, { force: true });
    await log.flush();
  }
  return true;
}
