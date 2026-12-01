// One JSON-RPC 2.0 peer, for both ends of a socket and for single POST bodies.
import type { Fn, Methods, Note, Params, Result } from "./contract";
import { Code, RpcError } from "./errors";
import { type Shape, t } from "./t";

export type Wire = string | Uint8Array;
export type Handlers<M, C> = {
  [K in keyof M]?: (params: Params<M[K]>, ctx: C) => Result<M[K]> | Promise<Result<M[K]>>;
};
type Message = {
  id?: number;
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: { code: number; message: string; data?: never };
};
type Pending = { resolve(v: unknown): void; reject(e: Error): void; timer: ReturnType<typeof setTimeout> };

function validate(method: string, def: Fn<Shape, unknown> | Note<Shape>, params: unknown): unknown {
  const value = params ?? {};
  const problem = t.object(def.params).check(value, "");
  if (problem) throw new RpcError(Code.invalidParams, `${method} ${problem}`);
  return value;
}

/** Run one message against a method table. Returns the reply, or null for a notification. */
export async function dispatch<M, C>(
  methods: M,
  handlers: Handlers<M, C>,
  msg: Message,
  ctx: C,
): Promise<{ jsonrpc: "2.0"; id: number | null; result?: unknown; error?: object } | null> {
  const id = msg.id ?? null;
  try {
    const name = String(msg.method);
    const def = Object.hasOwn(methods as object, name) ? (methods as Methods)[name] : undefined;
    const run = (handlers as Record<string, ((p: unknown, c: C) => unknown) | undefined>)[name];
    if (!def || !run) throw new RpcError(Code.unknownMethod, `unknown method ${name}`);
    const result = await run(validate(name, def, msg.params), ctx);
    return id === null ? null : { jsonrpc: "2.0", id, result: result ?? null };
  } catch (e) {
    if (id === null) return null;
    const err = e instanceof RpcError ? e : new RpcError(Code.internal, (e as Error).message);
    return { jsonrpc: "2.0", id, error: { code: err.code, message: err.message, data: err.data } };
  }
}

export class Peer<Remote, Local, C = undefined> {
  #next = 1;
  #closed = false;
  #pending = new Map<number, Pending>();
  #bins = new Map<number, Uint8Array>();

  constructor(
    private readonly local: Local,
    private readonly handlers: Handlers<Local, C>,
    private readonly ctx: C,
    private readonly send: (data: Wire) => void,
  ) {}

  call<K extends keyof Remote & string>(
    method: K,
    params: Params<Remote[K]>,
    timeout = 10_000,
  ): Promise<Result<Remote[K]>> {
    if (this.#closed) return Promise.reject(new RpcError(Code.noClient, "connection closed"));
    const id = this.#next++;
    const reply = new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#pending.delete(id);
        reject(new RpcError(Code.renderTimeout, `${method} timed out after ${timeout} ms`));
      }, timeout);
      this.#pending.set(id, { resolve, reject, timer });
    });
    this.send(JSON.stringify({ jsonrpc: "2.0", id, method, params }));
    return reply as Promise<Result<Remote[K]>>;
  }

  notify<K extends keyof Remote & string>(method: K, params: Params<Remote[K]>): void {
    this.send(JSON.stringify({ jsonrpc: "2.0", method, params }));
  }

  async receive(data: Wire): Promise<void> {
    if (typeof data !== "string") {
      // Binary frame: 4-byte request id, then the payload. It precedes its { $bin } reply.
      const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
      this.#bins.set(view.getUint32(0), data.subarray(4));
      return;
    }
    let msg: Message;
    try {
      msg = JSON.parse(data) as Message;
    } catch {
      const error = { code: Code.parse, message: "not JSON" };
      this.send(JSON.stringify({ jsonrpc: "2.0", id: null, error }));
      return;
    }
    if (msg.method === undefined) {
      this.#settle(msg);
      return;
    }
    const reply = await dispatch(this.local, this.handlers, msg, this.ctx);
    if (!reply) return;
    if (reply.result instanceof Uint8Array) {
      const frame = new Uint8Array(4 + reply.result.length);
      new DataView(frame.buffer).setUint32(0, reply.id ?? 0);
      frame.set(reply.result, 4);
      this.send(frame);
      reply.result = { $bin: reply.id };
    }
    this.send(JSON.stringify(reply));
  }

  #settle(msg: Message): void {
    const bin = (msg.result as { $bin?: number } | null)?.$bin;
    const data = bin === undefined ? undefined : this.#bins.get(bin);
    // Dropped even when nobody waits: a reply after its timeout still sent its bytes.
    if (bin !== undefined) this.#bins.delete(bin);
    const p = this.#pending.get(msg.id ?? 0);
    if (!p) return;
    clearTimeout(p.timer);
    this.#pending.delete(msg.id ?? 0);
    if (msg.error) p.reject(new RpcError(msg.error.code, msg.error.message, msg.error.data));
    else if (bin === undefined) p.resolve(msg.result ?? undefined);
    else p.resolve(data);
  }

  close(reason = "connection closed"): void {
    this.#closed = true;
    for (const p of this.#pending.values()) {
      clearTimeout(p.timer);
      p.reject(new RpcError(Code.noClient, reason));
    }
    this.#pending.clear();
    this.#bins.clear();
  }
}
