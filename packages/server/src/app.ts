// Everything the server knows and does, without the sockets.
import { existsSync } from "node:fs";
import { isAbsolute } from "node:path";
import { Code, contract, type Handlers, Peer, RpcError, type ServerMethods, VERSION } from "@motus-kit/case";
import { displayPath } from "./bundle";
import { ALL, Capture } from "./capture";
import { type Config, projectOf, showConfig } from "./config";
import type { Conn, Ctx } from "./ctx";
import { type Devices, localDevices } from "./devices";
import { isDoc } from "./discover";
import { Docs, docError, propDiff, refName } from "./docs";
import { Inspect } from "./inspect";
import { compile } from "./jsx";
import type { Log } from "./log";
import { Native } from "./native";
import { Pages } from "./pages";
import { type Client, Pool } from "./pool";
import { writeRegistry } from "./registry";
import { type ShotData, Shots } from "./shots";
import { single } from "./util";
import { watchFiles } from "./watch";
import { Web } from "./web";

const ms = (since: number) => `${Math.round(performance.now() - since)}ms`;

export class App {
  readonly docs: Docs;
  readonly pages: Pages;
  readonly inspect: Inspect;
  readonly web: Web;
  readonly pool: Pool;
  readonly shots: Shots;
  readonly native: Native;
  readonly conns = new Set<Conn>();
  url = "";
  onStop: () => void = () => {};
  launch: (platform: string) => Promise<void> = async () => {};
  #capture: Capture;
  #started = Date.now();
  #req = 0;
  #clients = 0;
  #scanned: Promise<void> = Promise.resolve();
  #built: Promise<void> = Promise.resolve();
  #saved = 0;
  #unwatch: () => void = () => {};
  #poll: ReturnType<typeof setInterval> | undefined;
  /** Bring docs and bundle up to date with what is on disk. */
  #single = single(() => this.#sync());
  sync = (): Promise<void> => {
    this.#built = this.#single();
    return this.#built;
  };

  constructor(
    readonly config: Config,
    readonly log: Log,
    private readonly devices: Devices = localDevices(),
  ) {
    this.docs = new Docs(config);
    this.pages = new Pages(config);
    this.web = new Web(config);
    this.pool = new Pool(config, log);
    const outs = config.projects.map((p) => p.out);
    const outOf = (id: string) => projectOf(config, this.docs.fileOf(id))?.out ?? config.out;
    this.shots = new Shots(config.root, config.out, outOf, outs);
    this.inspect = new Inspect(config, this.docs, this.shots);
    const { docs, web, pool, shots } = this;
    this.native = new Native({ root: config.root, docs, shots, log, devices });
    this.#capture = new Capture({ root: config.root, docs, web, pool, native: this.native, shots, log });
  }

  start(): Promise<void> {
    this.pool.url = this.url;
    const t = performance.now();
    this.#scanned = Promise.all([this.docs.scan(), this.pages.scan()]).then(() => {
      const count = (p: (typeof ALL)[number]) =>
        this.docs.all().filter((e) => e.platforms.includes(p)).length;
      this.log.info("docs", [this.docs.entries.size, ...ALL.map((p) => `${p} ${count(p)}`)].join(" "));
      this.#reach();
      for (const e of this.docs.all()) if (e.error) this.log.error("error", docError(this.config.root, e));
      writeRegistry(this.config, this.docs, this.url);
    });
    this.#unwatch = watchFiles(this.config, this.#changed);
    this.#poll = setInterval(() => this.#missed(), 500);
    this.#built = this.#scanned.then(() => this.sync());
    return this.#built.then(() => this.log.info("ready", ms(t)));
  }

  #reach(): void {
    if (this.docs.all().some((e) => e.platforms.includes("android")))
      this.devices.reach?.(Number(new URL(this.url).port));
  }

  #webDocs(): { id: string; file: string }[] {
    const web = this.docs.all().filter((e) => e.platforms.includes("web"));
    return [...new Map(web.map(({ id, file }) => [id, { id, file }])).values()];
  }

  #changed = (files: string[]): void => {
    this.#apply(files).catch((e: Error) => this.log.error("error", e.message));
  };

  async #apply(files: string[]): Promise<void> {
    await this.#scanned;
    const { root, path } = this.config;
    if (path && files.includes(path)) this.log.warn("warn", "config changed; run casekit stop to apply it");
    const docs = new Set(files.flatMap((f) => this.docs.dependents(f)));
    for (const f of files) if (isDoc(this.config, f)) docs.add(f);
    const paths = await this.pages.changed(files);
    if (paths.length) this.broadcast("viewer", (p) => p.notify("pages.changed", { paths }));
    const matters = files.filter((f) => docs.has(f) || this.web.uses(f) || this.docs.dependents(f).length);
    if (!matters.length && !docs.size) return;
    this.#saved = Date.now();
    this.log.info("change", matters.map((f) => displayPath(root, f)).join(" "));
    await this.#refresh([...docs]);
    await this.sync();
  }

  /** Saves can go unreported (seen on Linux). Shots look at the disk themselves; an open viewer needs this. */
  #missed(): void {
    if (!this.viewed()) return;
    const files = this.web.dirty().filter(isAbsolute);
    if (files.length) this.#changed(files);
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
      if (now.error) this.log.error("error", docError(this.config.root, now));
      else this.log.info("doc", old ? `changed ${now.id}${propDiff(old, now)}` : `added ${now.id}`);
    }
    if (ids.length) this.broadcast("viewer", (p) => p.notify("docs.changed", { ids }));
    writeRegistry(this.config, this.docs, this.url);
  }

  /** The build the watcher last started; page loads wait for it and never start one. */
  built(): Promise<void> {
    return this.#built.catch(() => {});
  }

  async #sync(): Promise<void> {
    const docs = this.#webDocs();
    const dirty = this.web.dirty();
    const key = (ids: string[]) => ids.sort().join();
    if (!dirty.length && key(Object.keys(this.web.manifest.docs)) === key(docs.map((d) => d.id))) return;
    // The watcher may not have fired yet: re-read the docs these files feed.
    const stale = dirty.flatMap((f) => this.docs.dependents(f));
    if (stale.length) await this.docs.refreshAll(stale);
    const t = performance.now();
    // With no web docs, build only to clear what the last build listed.
    const due = docs.length > 0 || Object.keys(this.web.manifest.docs).length > 0;
    const changed = due && (await this.web.build(this.#webDocs()));
    if (!changed) return;
    const { rev, error, docs: built } = this.web.manifest;
    if (error) this.log.error("error", `build ${error}`);
    const broken = Map.groupBy(Object.keys(built), (id) => built[id]?.error);
    for (const [e, ids] of broken) if (e) this.log.error("error", `build ${ids.join(", ")} ${e}`);
    this.log.info("build", `rev ${rev} ${ms(t)}`);
    for (const c of this.conns) c.saved = this.#saved || Date.now();
    for (const c of this.conns) if (c.info?.target === "web") c.peer?.notify("reload", { rev });
  }

  viewed = () => [...this.conns].some((c) => c.info?.role === "viewer");
  broadcast(role: "viewer" | "capture" | undefined, f: (p: Client) => void): void {
    for (const c of this.conns) if (c.peer && c.info && (!role || c.info.role === role)) f(c.peer);
  }

  nextReq = () => `r${++this.#req}`;

  connect(send: (data: string | Uint8Array) => void, port?: number): Conn {
    const conn: Conn = port ? { port } : {};
    const ctx: Ctx = { conn, req: "", quiet: true };
    conn.peer = new Peer(contract.server, this.handlers, ctx, send);
    this.conns.add(conn);
    return conn;
  }

  disconnect(conn: Conn): void {
    this.conns.delete(conn);
    conn.peer?.close();
    if (conn.peer) this.native.gone(conn.peer);
    if (conn.info) this.log.client(conn.info, "disconnect", conn.info.id);
  }

  readonly handlers: Handlers<ServerMethods, Ctx> = {
    // Waits for the first scan: a status taken while starting would say "docs 0".
    "server.status": async () => ({
      version: await this.#scanned.then(() => VERSION),
      pid: process.pid,
      url: this.url,
      root: this.config.root,
      uptime: Date.now() - this.#started,
      docs: this.docs.prune().length,
      rev: this.web.manifest.rev,
      browser: this.pool.state,
      queue: this.pool.queue,
      clients: [...this.conns].flatMap((c) => c.info ?? []),
      stale: await this.native.outdated(),
    }),
    "server.stop": () => {
      this.log.info("stop", "requested");
      setTimeout(() => this.onStop(), 10);
    },
    "config.get": () => showConfig(this.config),
    "app.launch": ({ platform }) => this.launch(platform),
    "docs.list": async (q) => {
      await this.#scanned;
      return this.inspect.list(q);
    },
    "pages.list": () => this.#scanned.then(() => this.pages.list()),
    "docs.inspect": async ({ id, platform }) => this.inspect.get((await this.#ref(id)).id, platform),
    "docs.show": async ({ ref }) => {
      const found = await this.#ref(refName(ref));
      this.broadcast("viewer", (p) => p.notify("show", { ref: found }));
      if (!this.viewed()) throw new RpcError(Code.noClient, "no viewer is open; run casekit open");
      this.log.info("show", refName(found));
    },
    "props.set": async ({ ref, props, reset, dryRun, session }) => {
      const found = await this.#ref(refName(ref));
      // Read after the set, an earlier save would drop it.
      await this.docs.fresh(found.id);
      if (reset && !dryRun) this.docs.reset(found, session);
      if (props && !reset) await this.inspect.check(found, props);
      const compiled = Object.fromEntries(Object.entries(props ?? {}).map(([k, v]) => [k, compile(k, v)]));
      if (dryRun) return reset ? {} : { ...this.docs.overrides(found, session), ...compiled };
      const now = reset ? {} : this.docs.set(found, compiled, session);
      this.log.info(reset ? "reset" : "set", `${refName(found)}${reset ? "" : ` ${JSON.stringify(props)}`}`);
      if (!session) this.broadcast("viewer", (p) => p.notify("props.changed", { ref: found, props: now }));
      return now;
    },
    "shot.capture": async (q, ctx) => {
      await this.#scanned;
      await Promise.all(q.refs.map((r) => this.docs.find(r)));
      await this.sync(); // after find: a doc saved a moment ago is in the build
      this.#reach();
      const req = ctx.req || this.nextReq();
      const onShot = (shot: ShotData) => {
        ctx.onShot?.(shot, req);
        this.broadcast("viewer", (p) => p.notify("shot.done", { shot, req }));
      };
      return this.#capture.run(q, req, onShot, ctx.signal);
    },
    "shots.list": () => this.shots.list(),
    "shots.accept": (q) => this.shots.accept(q.refs, q.targets, q.devices, q.dryRun),
    "error.explain": ({ error }) => this.#capture.explain(error),
    "logs.list": (q) => this.log.list(q),
    "client.hello": (q, { conn }) => {
      if (!conn?.peer) throw new RpcError(Code.invalidRequest, "client.hello needs a WebSocket");
      if (q.protocol !== contract.protocol)
        throw new RpcError(Code.protocol, `protocol ${q.protocol}, server has ${contract.protocol}`);
      const name = q.target === "react-native" ? "rn" : q.target;
      const id = `${q.role === "viewer" ? "viewer" : name}-${++this.#clients}`;
      const { target, rev, role, device } = q;
      conn.info = { id, target, rev, role, ...(device ? { device } : {}) };
      this.log.client(q, "connect", [id, target, device, "protocol", q.protocol].filter(Boolean).join(" "));
      const now = this.web.manifest.rev;
      const overrides = this.docs.allOverrides();
      if (target !== "web") this.native.hello(conn.peer, conn.info, q.files, conn.port, q.docs);
      else if (role === "capture" && device) this.pool.hello(device, conn.peer, id);
      // It loaded an older build than the one out now.
      if (target === "web" && rev !== now) conn.peer.notify("reload", { rev: now });
      return { id, rev: now, overrides };
    },
    "client.action": ({ ref, name, args }, { conn }) =>
      this.log.info("action", `${conn?.info?.id} ${refName(ref)} ${name} ${JSON.stringify(args)}`),
    "client.log": ({ level, msg }, { conn }) => this.log.write(level, "client", `${conn?.info?.id} ${msg}`),
    "client.reloaded": ({ rev, files }, { conn }) => {
      if (!conn?.info || !conn.peer) return;
      conn.info.rev = this.native.ran(conn.peer, files) ?? rev;
      const took = conn.saved ? ` ${Date.now() - conn.saved}ms after save` : "";
      this.log.client(conn.info, "reload", `${conn.info.id} rev ${conn.info.rev}${took}`);
    },
  };

  async #ref(text: string): Promise<{ id: string; variant?: string }> {
    const [ref, more] = await this.#scanned.then(() => this.docs.find(text));
    if (!ref || more) throw new RpcError(Code.ambiguous, `"${text}" matches more than one doc`);
    return ref;
  }

  async close(): Promise<void> {
    this.#unwatch();
    clearInterval(this.#poll);
    this.docs.close();
    this.devices.close?.();
    this.shots.flush();
    await Promise.all([this.inspect.close(), this.pool.close()]);
    await this.log.flush();
  }
}
