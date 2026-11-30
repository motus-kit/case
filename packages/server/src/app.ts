// Everything the server knows and does, without the sockets.
import { existsSync } from "node:fs";
import { isAbsolute } from "node:path";
import {
  Code,
  contract,
  type Handlers,
  type Infer,
  type Json,
  Peer,
  RpcError,
  type ServerMethods,
  type Status,
  VERSION,
} from "@motus-kit/case";
import { displayPath } from "./bundle";
import { Capture, type Request } from "./capture";
import type { Config } from "./config";
import { isDoc } from "./discover";
import { type DocEntry, Docs, refName } from "./docs";
import { Inspect } from "./inspect";
import type { Log } from "./log";
import { type Client, Pool } from "./pool";
import { type ShotData, Shots } from "./shots";
import { single } from "./util";
import { watchFiles } from "./watch";
import { FAILED, Web } from "./web";

type ClientInfo = Infer<typeof Status>["clients"][number];
export type Conn = { peer?: Client; info?: ClientInfo; saved?: number };
export type Ctx = { conn?: Conn; req: string; onShot?: (s: ShotData, req: string) => void; quiet?: boolean };

const ms = (since: number) => `${Math.round(performance.now() - since)}ms`;

export class App {
  readonly docs: Docs;
  readonly inspect: Inspect;
  readonly web: Web;
  readonly pool: Pool;
  readonly shots: Shots;
  readonly conns = new Set<Conn>();
  url = "";
  onStop: () => void = () => {};
  #capture: Capture;
  #started = Date.now();
  #req = 0;
  #clients = 0;
  #scanned: Promise<void> = Promise.resolve();
  #synced = 0;
  #saved = 0;
  #unwatch: () => void = () => {};
  #poll: ReturnType<typeof setInterval> | undefined;
  /** Bring docs and bundle up to date with what is on disk. */
  sync = single(() => this.#sync());

  constructor(
    readonly config: Config,
    readonly log: Log,
  ) {
    this.docs = new Docs(config);
    this.web = new Web(config);
    this.pool = new Pool(config, log);
    this.shots = new Shots(config.root, config.out);
    this.inspect = new Inspect(config, this.docs, this.shots);
    const { docs, web, pool, shots } = this;
    this.#capture = new Capture({ root: config.root, docs, web, pool, shots, log });
  }

  /** Called once the sockets listen. */
  start(): Promise<void> {
    this.pool.url = this.url;
    const t = performance.now();
    this.#scanned = this.docs.scan().then(() => {
      const count = (p: string) => this.docs.all().filter((e) => e.platforms.includes(p as "web")).length;
      this.log.info(
        "docs",
        `${this.docs.entries.size} web ${count("web")} react-native ${count("react-native")}`,
      );
      for (const e of this.docs.all()) if (e.error) this.#docError(e);
    });
    this.#unwatch = watchFiles(this.config, (files) => {
      this.#changed(files).catch((e: Error) => this.log.error("error", e.message));
    });
    this.#poll = setInterval(() => this.#missed(), 500);
    return this.#scanned
      .then(() => this.sync())
      .then(() => {
        this.log.info("ready", ms(t));
        if (this.config.prewarm && this.#webDocs().length)
          this.pool.launch().catch((e: Error) => this.log.error("browser", e.message));
      });
  }

  #docError(e: DocEntry): void {
    this.log.error("error", `doc ${e.id} ${e.error} at ${displayPath(this.config.root, e.file)}`);
  }

  #webDocs(): { id: string; file: string }[] {
    const seen = new Set<string>();
    return this.docs
      .all()
      .filter((e) => e.platforms.includes("web") && !seen.has(e.id) && seen.add(e.id))
      .map(({ id, file }) => ({ id, file }));
  }

  async #changed(files: string[]): Promise<void> {
    await this.#scanned;
    const { root, path, config } = { ...this.config, config: this.config };
    if (path && files.includes(path)) this.log.warn("warn", "config changed; run casekit stop to apply it");
    const docs = new Set(files.flatMap((f) => this.docs.dependents(f)));
    for (const f of files) if (isDoc(config, f)) docs.add(f);
    const matters = files.filter((f) => docs.has(f) || this.web.uses(f) || this.docs.dependents(f).length);
    if (!matters.length && !docs.size) return;
    this.#saved = Date.now();
    this.log.info("change", matters.map((f) => displayPath(root, f)).join(" "));
    await this.#refresh([...docs]);
    await this.sync();
  }

  /** Saves can go unreported (seen on Linux). Shots look at the disk themselves; an open viewer needs this. */
  #missed(): void {
    if (![...this.conns].some((c) => c.info?.role === "viewer")) return;
    const files = this.web.dirty().filter(isAbsolute);
    if (files.length) this.#changed(files).catch((e: Error) => this.log.error("error", e.message));
  }

  async #refresh(files: string[]): Promise<void> {
    const ids: string[] = [];
    for (const f of files) {
      const old = this.docs.entries.get(f);
      if (!existsSync(f)) {
        this.docs.remove(f);
        if (old) this.log.info("doc", `removed ${old.id}`);
        if (old) ids.push(old.id);
        continue;
      }
      const now = await this.docs.refresh(f);
      ids.push(now.id);
      if (now.error) this.#docError(now);
      else this.log.info("doc", old ? `changed ${now.id}${propDiff(old, now)}` : `added ${now.id}`);
    }
    if (ids.length) this.broadcast("viewer", (p) => p.notify("docs.changed", { ids }));
  }

  /** For page loads. A viewer opens many frames at once, so a failed build isn't retried for each; shots always retry. */
  async syncPage(): Promise<void> {
    const recent = Date.now() - this.#synced < 1000;
    if (!recent || this.web.dirty().some((f) => f !== FAILED)) await this.sync();
  }

  async #sync(): Promise<void> {
    const docs = this.#webDocs();
    const known = Object.keys(this.web.manifest.docs).sort().join();
    const dirty = this.web.dirty();
    const ids = docs
      .map((d) => d.id)
      .sort()
      .join();
    if (!dirty.length && known === ids) return;
    // The watcher may not have fired yet: re-read the docs these files feed.
    const stale = dirty.flatMap((f) => this.docs.dependents(f));
    if (stale.length) await this.docs.refreshAll(stale);
    const t = performance.now();
    const changed = docs.length > 0 && (await this.web.build(this.#webDocs()));
    this.#synced = Date.now();
    if (!changed) return;
    const { rev, error, docs: built } = this.web.manifest;
    if (error) this.log.error("error", `build ${error}`);
    for (const [id, d] of Object.entries(built))
      if (d.error) this.log.error("error", `build ${id} ${d.error}`);
    this.log.info("build", `rev ${rev} ${ms(t)}`);
    for (const c of this.conns) c.saved = this.#saved || Date.now();
    this.broadcast(undefined, (p) => p.notify("reload", { rev }));
  }

  broadcast(role: "viewer" | "capture" | undefined, f: (p: Client) => void): void {
    for (const c of this.conns) if (c.peer && c.info && (!role || c.info.role === role)) f(c.peer);
  }

  nextReq = () => `r${++this.#req}`;

  connect(send: (data: string | Uint8Array) => void): Conn {
    const conn: Conn = {};
    const ctx: Ctx = { conn, req: "", quiet: true };
    conn.peer = new Peer(contract.server, this.handlers, ctx, send);
    this.conns.add(conn);
    return conn;
  }

  disconnect(conn: Conn): void {
    this.conns.delete(conn);
    conn.peer?.close();
    if (conn.info) this.log.info("disconnect", conn.info.id);
  }

  readonly handlers: Handlers<ServerMethods, Ctx> = {
    // Waits for the first scan: a status taken while starting would say "docs 0".
    "server.status": async () => ({
      version: await this.#scanned.then(() => VERSION),
      pid: process.pid,
      url: this.url,
      root: this.config.root,
      uptime: Date.now() - this.#started,
      docs: this.docs.entries.size,
      rev: this.web.manifest.rev,
      browser: this.pool.state,
      queue: this.pool.queue,
      clients: [...this.conns].flatMap((c) => c.info ?? []),
    }),
    "server.stop": () => {
      this.log.info("stop", "requested");
      setTimeout(() => this.onStop(), 10);
    },
    "config.get": () => {
      const { match, idle, ...c } = this.config;
      const span = (n: number) => (Number.isFinite(n) ? `${n / 1000}s` : "off");
      const times = { server: span(idle.server), browser: span(idle.browser) };
      return { ...c, match: match.source, idle: times };
    },
    "docs.list": async (q) => {
      await this.#scanned;
      return this.inspect.list(q);
    },
    "docs.inspect": async ({ id, platform }) => this.inspect.get((await this.#ref(id)).id, platform),
    "docs.show": async ({ ref }) => {
      const found = await this.#ref(refName(ref));
      this.broadcast("viewer", (p) => p.notify("show", { ref: found }));
      if (![...this.conns].some((c) => c.info?.role === "viewer"))
        throw new RpcError(Code.noClient, "no viewer is open; run casekit open");
      this.log.info("show", refName(found));
    },
    "props.set": async ({ ref, props, reset }) => {
      const found = await this.#ref(refName(ref));
      if (reset) this.docs.reset(found);
      if (props && !reset) await this.inspect.check(found, props);
      const now = reset ? {} : this.docs.set(found, props ?? {});
      this.log.info(reset ? "reset" : "set", `${refName(found)}${reset ? "" : ` ${JSON.stringify(props)}`}`);
      this.broadcast("viewer", (p) => p.notify("props.changed", { ref: found, props: now }));
      return now;
    },
    "shot.capture": async (q, ctx) => {
      await this.#scanned;
      await this.sync();
      const req = ctx.req || this.nextReq();
      const onShot = (shot: ShotData) => {
        ctx.onShot?.(shot, req);
        this.broadcast("viewer", (p) => p.notify("shot.done", { shot, req }));
      };
      return this.#capture.run(q as Request, req, onShot);
    },
    "shots.list": () => this.shots.list(),
    "error.explain": ({ error }) => this.#capture.explain(error),
    "logs.list": (q) => this.log.list(q),
    "client.hello": (q, { conn }) => {
      if (!conn?.peer) throw new RpcError(Code.invalidRequest, "client.hello needs a WebSocket");
      if (q.protocol !== contract.protocol)
        throw new RpcError(Code.protocol, `protocol ${q.protocol}, server has ${contract.protocol}`);
      const id = `${q.role === "viewer" ? "viewer" : q.target}-${++this.#clients}`;
      const { target, rev, role, device } = q;
      conn.info = { id, target, rev, role, ...(device ? { device } : {}) };
      this.log.info("connect", `${id} ${target}${device ? ` ${device}` : ""} protocol ${q.protocol}`);
      if (role === "capture" && device) this.pool.hello(device, conn.peer, id);
      // It loaded an older build than the one out now.
      if (rev !== this.web.manifest.rev) conn.peer.notify("reload", { rev: this.web.manifest.rev });
      return { id, rev: this.web.manifest.rev, overrides: this.docs.allOverrides() };
    },
    "client.action": ({ ref, name, args }, { conn }) =>
      this.log.info("action", `${conn?.info?.id} ${refName(ref)} ${name} ${JSON.stringify(args)}`),
    "client.log": ({ level, msg }, { conn }) => this.log.write(level, "client", `${conn?.info?.id} ${msg}`),
    "client.reloaded": ({ rev }, { conn }) => {
      if (!conn?.info) return;
      conn.info.rev = rev;
      const took = conn.saved ? ` ${Date.now() - conn.saved}ms after save` : "";
      this.log.info("reload", `${conn.info.id} rev ${rev}${took}`);
    },
  };

  async #ref(text: string): Promise<{ id: string; variant?: string }> {
    await this.#scanned;
    const [ref, more] = this.docs.resolve(text);
    if (!ref || more) throw new RpcError(Code.ambiguous, `"${text}" matches more than one doc`);
    return ref;
  }

  async close(): Promise<void> {
    this.#unwatch();
    clearInterval(this.#poll);
    this.docs.close();
    this.shots.flush();
    await Promise.all([this.inspect.close(), this.pool.close()]);
    await this.log.flush();
  }
}

function propDiff(old: DocEntry, now: DocEntry): string {
  const [a, b]: Record<string, Json>[] = [old.data?.props ?? {}, now.data?.props ?? {}];
  const names = Object.keys({ ...a, ...b }).filter((k) => JSON.stringify(a?.[k]) !== JSON.stringify(b?.[k]));
  return names.length ? ` props ${names.join(" ")}` : "";
}
