// One server per project: server.json says where it is, server.lock stops two from starting at once.
import { closeSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync, writeSync } from "node:fs";
import { join } from "node:path";
import { VERSION } from "@motus-kit/case";
import { type Flags, loadConfig } from "./config";
import { type Level, Log } from "./log";
import { serve } from "./server";

export type StartOptions = {
  cwd: string;
  config?: string;
  flags?: Flags;
  level?: Level;
  json?: boolean;
  /** Print the log. Off when detached. */
  print?: (line: string) => void;
};

const alive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

function lock(file: string): boolean {
  for (let i = 0; i < 2; i++) {
    try {
      const fd = openSync(file, "wx");
      writeSync(fd, String(process.pid));
      closeSync(fd);
      return true;
    } catch {
      let pid = 0;
      try {
        pid = Number(readFileSync(file, "utf8"));
      } catch {
        continue;
      }
      if (pid && alive(pid)) return false;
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
  if (!lock(lockFile)) return false;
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
    await done;
    await stop();
  } finally {
    rmSync(info, { force: true });
    rmSync(lockFile, { force: true });
    await log.flush();
  }
  return true;
}
