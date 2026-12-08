// Sockets and routes: RPC over WS, POST and the unix socket; the viewer, capture page and built files over GET.
import { chmodSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, normalize } from "node:path";
import { Code, contract, dispatch, markdownFiles, type RpcError } from "@motus-kit/case";
import type { Server, ServerWebSocket } from "bun";
import { App } from "./app";
import { autoPort, type Config } from "./config";
import type { Conn, Ctx } from "./ctx";
import { CASE } from "./layout";
import type { Log } from "./log";
import { hash } from "./util";
import { find, page } from "./web";

type Data = { conn?: Conn; port?: number | undefined };
type Message = { id?: number; method?: string; params?: unknown };
export type Running = {
  app: App;
  port: number;
  socket: string;
  /** The app on a device or simulator, as the case host. */
  launch(platform: string): Promise<void>;
  stop(): Promise<void>;
};

const LOCAL = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/;

/** A web page from elsewhere must not drive the server; tools send no Origin. */
function allowed(h: Headers): boolean {
  const host = h.get("host") ?? "";
  if (!LOCAL.test(host)) return false;
  const origin = h.get("origin");
  return !origin || origin === `http://${host}`;
}

/** macOS caps socket paths at 104 bytes. */
export function socketPath(root: string): string {
  const path = join(root, CASE.socket);
  return path.length < 100 ? path : join(tmpdir(), `case-${hash(root).slice(0, 12)}.sock`);
}

const json = (v: unknown, status = 200) => Response.json(v, { status });

async function rpc(app: App, req: Request, touch: () => void): Promise<Response> {
  touch();
  let msg: Message;
  try {
    msg = (await req.json()) as Message;
  } catch {
    return json({ jsonrpc: "2.0", id: null, error: { code: Code.parse, message: "not JSON" } });
  }
  const gone = new AbortController();
  req.signal.addEventListener("abort", () => gone.abort(), { once: true });
  const ctx: Ctx = { req: app.nextReq(), signal: gone.signal };
  const t = performance.now();
  const run = async () => {
    const reply = await dispatch(contract.server, app.handlers, msg, ctx);
    const error = reply?.error as RpcError | undefined;
    const took = `${Math.round(performance.now() - t)}ms`;
    if (error) app.log.warn("rpc", `${msg.method} ${error.code} ${error.message} ${took}`, ctx.req);
    else app.log.write("debug", "rpc", `${msg.method} ${JSON.stringify(msg.params ?? {})} ${took}`, ctx.req);
    touch();
    return reply;
  };
  if (!req.headers.get("accept")?.includes("ndjson")) return json(await run());
  // One line per shot as it finishes, then the reply.
  const stream = new ReadableStream({
    async start(c) {
      // Once the caller has gone, there's no one to write to.
      const line = (v: unknown) => gone.signal.aborted || c.enqueue(`${JSON.stringify(v)}\n`);
      ctx.onShot = (shot, req) => line({ jsonrpc: "2.0", method: "shot.done", params: { shot, req } });
      line(await run());
      if (!gone.signal.aborted) c.close();
    },
    cancel: () => gone.abort(),
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson" } });
}

/** A platform's previews, served by the package that knows it, loaded when one is first asked for. */
const PREVIEWS: Record<string, string> = { "react-native": "@motus-kit/case-react-native/expo" };
type Previews = { url(): Promise<string>; launch(platform: string): Promise<void>; stop(): void };

async function get(
  app: App,
  previews: (p: string) => Promise<Previews>,
  path: string,
  search = "",
): Promise<Response> {
  const html = (text: string) => new Response(text, { headers: { "content-type": "text/html" } });
  if (path === "/") {
    const { js, css } = await app.web.viewer();
    return html(page("case", js, css, app.config.description));
  }
  if (path === "/frame.html" || path === "/manifest.json") {
    await app.built();
    const m = app.web.manifest;
    if (path === "/manifest.json") return json(m);
    return m.main
      ? html(page("case frame", m.main, m.css))
      : html(`<pre>${Bun.escapeHTML(m.error ?? "")}</pre>`);
  }
  // Plain Markdown for agents, as a static build has it: `/llms.txt`, `/d/<path>.md`, `/c/<id>.md`.
  if (path === "/llms.txt" || (/^\/[cd]\//.test(path) && path.endsWith(".md"))) {
    await app.built();
    const docs = await app.inspect.list({ target: "web", props: true, types: true });
    const text = markdownFiles(app.pages.list(), docs, app.config.description)[path.slice(1)];
    if (text !== undefined)
      return new Response(text, { headers: { "content-type": "text/plain; charset=utf-8" } });
  }
  const platform = path.startsWith("/preview/") ? path.slice(9) : "";
  if (Object.hasOwn(PREVIEWS, platform)) {
    try {
      const location = `${await (await previews(platform)).url()}/case.html${search}`;
      return new Response(null, { status: 302, headers: { location, "cache-control": "no-store" } });
    } catch (e) {
      return new Response((e as Error).message, { status: 500, headers: { "content-type": "text/plain" } });
    }
  }
  const built = app.web.file(path.slice(1));
  if (built) return new Response(built, { headers: { "cache-control": "max-age=31536000, immutable" } });
  const clean = normalize(path);
  // A shot's URL is its path from the root: `/shots/.case/shots/…`, `/shots/.case/baseline/…`.
  const shot = clean.startsWith("/shots/") && clean.endsWith(".png") ? clean.slice(7) : undefined;
  const file = Bun.file(shot ? join(app.config.root, shot) : join(app.config.root, "public", clean));
  return (await file.exists())
    ? new Response(file, { headers: { "cache-control": "no-cache" } })
    : new Response("not found", { status: 404 });
}

export async function serve(config: Config, log: Log): Promise<Running> {
  const app = new App(config, log);
  const started = new Map<string, Promise<Previews>>();
  const previews = (p: string) => {
    let s = started.get(p);
    if (!s) {
      s = import(find(PREVIEWS[p] as string, config.root)).then(
        (m) => m.previews(config.root, log) as Previews,
      );
      s.catch(() => started.delete(p));
      started.set(p, s);
    }
    return s;
  };
  let idle: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  const touch = () => {
    clearTimeout(idle);
    // Connections that end during a stop land here too; a new timer would keep the process up.
    if (closed || !Number.isFinite(config.idle.server)) return;
    idle = setTimeout(() => {
      if (app.viewed()) return touch();
      log.info("stop", "idle");
      app.onStop();
    }, config.idle.server);
  };
  const route = async (req: Request, server: Server<Data>): Promise<Response | undefined> => {
    const { pathname, search } = new URL(req.url);
    if (pathname === "/rpc" && server.upgrade(req, { data: { port: server.requestIP(req)?.port } }))
      return undefined;
    if (pathname === "/rpc" && req.method === "POST") return rpc(app, req, touch);
    if (req.method !== "GET") return new Response("not found", { status: 404 });
    try {
      return await get(app, previews, decodeURIComponent(pathname), search);
    } catch (e) {
      const status = e instanceof URIError ? 400 : 500;
      return new Response((e as Error).message, { status, headers: { "content-type": "text/plain" } });
    }
  };
  const websocket = {
    perMessageDeflate: false,
    maxPayloadLength: 64 * 1024 * 1024,
    open(ws: ServerWebSocket<Data>) {
      ws.data.conn = app.connect((d) => ws.send(d as string), ws.data.port);
      touch();
    },
    message(ws: ServerWebSocket<Data>, data: string | Buffer) {
      void ws.data.conn?.peer?.receive(typeof data === "string" ? data : new Uint8Array(data));
    },
    close(ws: ServerWebSocket<Data>) {
      if (ws.data.conn) app.disconnect(ws.data.conn);
      touch();
    },
  };
  const tcp = listen(config, (port) =>
    Bun.serve<Data>({
      port,
      hostname: "127.0.0.1",
      idleTimeout: 0,
      websocket,
      fetch: (req, s) => (allowed(req.headers) ? route(req, s) : new Response("forbidden", { status: 403 })),
    }),
  );
  const socket = socketPath(config.root);
  mkdirSync(join(config.root, CASE.run), { recursive: true });
  if (existsSync(socket)) rmSync(socket);
  // Bun's types leave idleTimeout out for unix sockets, but it applies: a long batch must not be cut off.
  const options = { unix: socket, idleTimeout: 0, websocket, fetch: route };
  const unix = Bun.serve<Data>(options as Parameters<typeof Bun.serve<Data>>[0]);
  chmodSync(socket, 0o600);
  app.url = `http://127.0.0.1:${tcp.port}`;
  touch();
  const stop = async () => {
    closed = true;
    clearTimeout(idle);
    for (const s of started.values())
      void s.then(
        (p) => p.stop(),
        () => {},
      );
    await app.close();
    await Promise.all([tcp.stop(true), unix.stop(true)]);
    rmSync(socket, { force: true });
  };
  const launch = async (platform: string) => (await previews("react-native")).launch(platform);
  app.launch = launch;
  return { app, port: tcp.port ?? 0, socket, launch, stop };
}

/** The auto port is stable per project; a clash moves to the next one. */
function listen(config: Config, open: (port: number) => Server<Data>): Server<Data> {
  if (config.port !== "auto") return open(config.port);
  const first = autoPort(config.root);
  for (let i = 0; i < 50; i++) {
    try {
      return open(first + i);
    } catch (e) {
      if ((e as { code?: string }).code !== "EADDRINUSE") throw e;
    }
  }
  throw new Error(`no free port from ${first} to ${first + 49}`);
}
