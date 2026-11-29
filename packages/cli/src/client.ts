// Find the project's server over its unix socket, starting one if there is none.
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { type Params, type Result, RpcError, type ServerMethods, VERSION } from "@motus-kit/case";

type State = { pid: number; port: number; socket: string; version: string; root: string; started: number };
type Reply = {
  result?: unknown;
  error?: { code: number; message: string };
  method?: string;
  params?: unknown;
};

const MARKS = ["case.config.tsx", "case.config.ts", ".case/server.json"];

/** The nearest folder with a config or a running server; else where we are. */
export function findRoot(cwd: string): string {
  for (let dir = resolve(cwd); ; dir = dirname(dir)) {
    if (MARKS.some((m) => existsSync(join(dir, m)))) return dir;
    if (dir === dirname(dir)) return resolve(cwd);
  }
}

export function readState(root: string): State | undefined {
  try {
    return JSON.parse(readFileSync(join(root, ".case/server.json"), "utf8")) as State;
  } catch {
    return undefined;
  }
}

/** The state of a server that answers; a dead one's server.json is ignored. */
export function running(root: string): State | undefined {
  const s = readState(root);
  if (!s) return undefined;
  try {
    process.kill(s.pid, 0);
    return s;
  } catch {
    return undefined;
  }
}

export async function post(s: State, body: object, accept = "application/json"): Promise<Response> {
  return fetch("http://localhost/rpc", {
    unix: s.socket,
    method: "POST",
    headers: { accept },
    body: JSON.stringify(body),
  });
}

/** Start detached and wait until it listens. */
export async function launch(root: string, flags: string[] = []): Promise<State> {
  const main = join(import.meta.dir, "main.ts");
  // A compiled binary is its own entry point.
  const argv = import.meta.path.includes("$bunfs") ? [] : [main];
  const child = spawn(process.execPath, [...argv, "start", "--quiet", ...flags], {
    cwd: root,
    detached: true,
    stdio: "ignore",
  });
  child.unref();
  let exited = false;
  child.on("exit", () => {
    exited = true;
  });
  for (const end = Date.now() + 10_000; Date.now() < end; await Bun.sleep(5)) {
    const s = running(root);
    if (s) return s;
    if (exited) break;
  }
  throw new Error(`the server did not start; run case start in ${root} to see why`);
}

async function stopped(s: State): Promise<void> {
  for (const end = Date.now() + 5000; Date.now() < end; await Bun.sleep(10)) {
    try {
      process.kill(s.pid, 0);
    } catch {
      return;
    }
  }
}

export async function stop(s: State): Promise<void> {
  await post(s, { jsonrpc: "2.0", id: 1, method: "server.stop" }).catch(() => {});
  await stopped(s);
}

export class Client {
  constructor(readonly root: string) {}

  async state(): Promise<State> {
    const s = running(this.root);
    if (s && s.version === VERSION) return s;
    if (s) await stop(s);
    return launch(this.root);
  }

  async call<K extends keyof ServerMethods & string>(
    method: K,
    params: Params<ServerMethods[K]>,
    onNote?: (params: unknown) => void,
  ): Promise<Result<ServerMethods[K]>> {
    const body = { jsonrpc: "2.0", id: 1, method, params };
    const res = await this.#send(body, onNote ? "application/x-ndjson" : undefined);
    const reply = onNote ? await notes(res, onNote) : ((await res.json()) as Reply);
    if (reply.error) throw new RpcError(reply.error.code, reply.error.message);
    return reply.result as Result<ServerMethods[K]>;
  }

  async #send(body: object, accept?: string): Promise<Response> {
    try {
      return await post(await this.state(), body, accept);
    } catch (e) {
      // It stopped between the check and the call.
      if (running(this.root)) throw e;
      return post(await launch(this.root), body, accept);
    }
  }
}

async function notes(res: Response, on: (params: unknown) => void): Promise<Reply> {
  const decoder = new TextDecoder();
  let rest = "";
  for await (const chunk of res.body ?? []) {
    rest += decoder.decode(chunk, { stream: true });
    const lines = rest.split("\n");
    rest = lines.pop() ?? "";
    for (const l of lines) {
      const m = JSON.parse(l) as Reply;
      if (!m.method) return m;
      on(m.params);
    }
  }
  throw new Error("the server closed the connection; see case logs");
}
