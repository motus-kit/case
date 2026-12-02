// Find the project's server over its unix socket, starting one if there is none.
// Every command loads this file, so it avoids what is slow to load: node:fs, node:path, node:child_process, fetch.
import { type Params, type Result, RpcError, type ServerMethods, VERSION } from "@motus-kit/case";
import { postText } from "./http";

type State = { pid: number; port: number; socket: string; version: string; root: string; started: number };
type Reply = {
  result?: unknown;
  error?: { code: number; message: string };
  method?: string;
  params?: unknown;
};

const MARKS = ["case.config.tsx", "case.config.ts", ".case/run/server.json"];

/** The nearest folder with a config or a running server; else where we are. */
export async function findRoot(cwd: string): Promise<string> {
  for (let dir = cwd; ; dir = dir.slice(0, dir.lastIndexOf("/")) || "/") {
    for (const m of MARKS) if (await Bun.file(`${dir}/${m}`).exists()) return dir;
    if (dir === "/") return cwd;
  }
}

export async function readState(root: string): Promise<State | undefined> {
  try {
    return (await Bun.file(`${root}/.case/run/server.json`).json()) as State;
  } catch {
    return undefined;
  }
}

/** The state of a server that answers; a dead one's server.json is ignored. */
export async function running(root: string): Promise<State | undefined> {
  const s = await readState(root);
  if (!s) return undefined;
  try {
    process.kill(s.pid, 0);
    // After a crash or a reboot the pid can be another program's, so ask the socket too.
    (await Bun.connect({ unix: s.socket, socket: { data() {} } })).end();
    return s;
  } catch {
    return undefined;
  }
}

/** A reply that arrives in parts. */
const stream = (s: State, body: object): Promise<Response> =>
  fetch("http://localhost/rpc", {
    unix: s.socket,
    method: "POST",
    headers: { accept: "application/x-ndjson" },
    body: JSON.stringify(body),
  });

/** Start detached and wait until it listens. */
export async function launch(root: string, flags: string[] = []): Promise<State> {
  const { spawn } = await import("node:child_process");
  const main = `${import.meta.dir}/main.ts`;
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
    const s = await running(root);
    if (s) return s;
    if (exited) break;
  }
  throw new Error(`the server did not start; run casekit start in ${root} to see why`);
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
  await postText(s.socket, { jsonrpc: "2.0", id: 1, method: "server.stop" }).catch(() => {});
  await stopped(s);
}

export class Client {
  constructor(readonly root: string) {}

  async state(): Promise<State> {
    const s = await running(this.root);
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
    const reply = onNote
      ? await notes(await this.#send((s) => stream(s, body)), onNote)
      : (JSON.parse(await this.#send((s) => postText(s.socket, body))) as Reply);
    if (reply.error) throw new RpcError(reply.error.code, reply.error.message);
    return reply.result as Result<ServerMethods[K]>;
  }

  async #send<T>(post: (s: State) => Promise<T>): Promise<T> {
    try {
      return await post(await this.state());
    } catch (e) {
      // It stopped between the check and the call.
      if (await running(this.root)) throw e;
      return post(await launch(this.root));
    }
  }
}

/** Mid-run, the socket's own words ("closed unexpectedly…") don't say what to do. */
const GONE =
  "the server stopped before it finished, by casekit stop or a crash; what it took is kept. " +
  "casekit logs says why; run it again for the rest";

async function notes(res: Response, on: (params: unknown) => void): Promise<Reply> {
  const decoder = new TextDecoder();
  let rest = "";
  try {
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
  } catch (e) {
    if (e instanceof SyntaxError) throw e;
  }
  throw new Error(GONE);
}
