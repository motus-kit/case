// Shots on devices: one queue per device, and nothing is shot until the app runs the saved code.
import { relative } from "node:path";
import {
  type ClientMethods,
  Code,
  type Infer,
  type Json,
  type Result,
  RpcError,
  type Status,
} from "@motus-kit/case";
import { displayPath } from "./bundle";
import { type Job, RENDER_MS, strip, type TargetName } from "./capture";
import { type Devices, named, Relaunch } from "./devices";
import { Disk } from "./disk";
import type { DocEntry, Docs, Ref } from "./docs";
import { explainNative } from "./frames";
import type { Log } from "./log";
import { type Picture, picture } from "./pixels";
import type { Client } from "./pool";
import { folder, type ShotData, type Shots } from "./shots";
import { hash, stamp } from "./util";

type Deps = { root: string; docs: Docs; shots: Shots; log: Log; devices: Devices };
type Files = Record<string, string>;
export type ClientInfo = Infer<typeof Status>["clients"][number];
type App = {
  info: ClientInfo;
  client: Client;
  found: Promise<void>;
  files: Map<string, string>;
  since: number;
  /** Docs as a native app compiled them. */
  docs?: Files;
  /** Moves when a file the app already ran runs again with other text. New files can't change old shots. */
  epoch: number;
  session: string;
};
type Rendered = Result<ClientMethods["render"]>;
type Taken = { png?: Picture; r: Rendered; app: App; key: string };

const FRESH_MS = 5000;
/** Saved before the app started, yet it ran older text: no reload fixes that. */
const CACHED = "the app ran an older copy from Metro's cache; restart Metro with --clear";
const NO_SIZE =
  "rendered nothing: the component has no size. One that fills its parent needs `canvas: { width }`; a provider rooted in `flex: 1` (GestureHandlerRootView, SafeAreaProvider) needs `style={{ flex: 0 }}`";
/** An app that lost its server tries again within 2 s. */
const JOIN_MS = 3000;

export class Native {
  #apps = new Map<Client, App>();
  #tails = new Map<string, Promise<unknown>>();
  #disk = new Disk();
  #started = Date.now();
  #back: Relaunch;

  constructor(
    private readonly d: Deps,
    private readonly freshMs = FRESH_MS,
    private readonly joinMs = JOIN_MS,
  ) {
    this.#back = new Relaunch(d.devices, d.log);
  }

  /** The app may know its device; else it is found from the port it connected from. */
  hello(client: Client, info: ClientInfo, files: Files = {}, port?: number, docs?: Files): void {
    const find = info.device || !port ? undefined : this.d.devices.find(port);
    const found = Promise.resolve(find).then((device) => {
      if (device) info.device = device;
      if (find) this.d.log.info("device", `${info.id} ${device ?? "not found"}`);
    });
    const session = crypto.randomUUID();
    const app = { info, client, found, files: new Map(), epoch: 0, session, since: Date.now() };
    this.#apps.set(client, docs ? { ...app, docs } : app);
    info.rev = this.ran(client, files) ?? info.rev;
  }

  gone(client: Client): void {
    this.#apps.delete(client);
  }

  /** What the app ran since the last call. Returns its rev: the same for the same code. */
  ran(client: Client, files: Files = {}): string | undefined {
    const app = this.#apps.get(client);
    if (!app) return undefined;
    for (const [f, h] of Object.entries(files)) {
      if (app.files.has(f) && app.files.get(f) !== h) app.epoch++;
      app.files.set(f, h);
    }
    return hash(JSON.stringify([...app.files].sort())).slice(0, 8);
  }

  /** A file the app ran that has other text on disk now. */
  #stale(app: App): string | undefined {
    return this.#disk.changed(this.d.root, app.files);
  }

  /** Docs an app must be rebuilt for. */
  async outdated(): Promise<Ref[]> {
    const ids = new Set<string>();
    for (const { docs } of this.#apps.values())
      for (const e of this.d.docs.all())
        if (docs && e.native && (await this.d.docs.sources.outdated(e, docs, false))) ids.add(e.id);
    return [...ids].map((id) => ({ id }));
  }

  /** One shot per connected app of the target. */
  async shoot(
    job: Job,
    target: TargetName,
    fresh: boolean,
    signal?: AbortSignal,
  ): Promise<Promise<ShotData>[]> {
    const of = () => [...this.#apps.values()].filter((a) => a.info.target === target);
    const join = Math.max(this.#started + this.joinMs, this.#back.until());
    while (!of().length && Date.now() < join) await Bun.sleep(20);
    const all = of();
    await Promise.all(all.map((a) => a.found));
    const names = job.device ? await Promise.all(all.map((a) => named(this.d.devices, a.info))) : [];
    const want = job.device?.toLowerCase();
    const apps = all.filter(
      (a, i) => !want || [a.info.device, names[i]].some((n) => n?.toLowerCase() === want),
    );
    if (!apps.length) {
      const reason = all.length ? `no client on ${job.device}; apps are on ${names.join(", ")}` : "no client";
      return [Promise.resolve({ ref: job.name, target, status: "skip", reason })];
    }
    // The newest app wins when two run on one device: it is the one in front.
    const byDevice = new Map(apps.map((a) => [a.info.device ?? a.info.id, a]));
    // Shooting one of many devices keeps that device's own folder.
    const many = new Set(all.map((a) => a.info.device ?? a.info.id)).size > 1;
    return [...byDevice.values()].map((app) => this.#one(job, app, many, fresh, signal));
  }

  async #one(job: Job, app: App, many: boolean, fresh: boolean, signal?: AbortSignal): Promise<ShotData> {
    const { docs, shots, root } = this.d;
    const start = performance.now();
    const ms = () => Math.round(performance.now() - start);
    const base = {
      ref: job.name,
      target: app.info.target,
      client: app.info.id,
      ...(many && app.info.device ? { device: app.info.device } : {}),
      ...(job.appearance ? { appearance: job.appearance } : {}),
      ...(job.session ? { session: job.session } : {}),
    };
    try {
      const { device } = app.info;
      if (!device) throw new RpcError(Code.capture, `${app.info.id} is on no device this machine can shoot`);
      const env = await (this.d.devices.describe?.(device).catch(() => ({})) ?? {});
      const at = shots.env(folder({ ...base, session: undefined }), env, job);
      if (at.skip) return { ...base, status: "skip", reason: at.skip };
      if (at.env) Object.assign(base, { env: at.env });
      await docs.fresh(job.ref.id);
      const { target } = app.info;
      const doc = docs.of(job.ref.id).find((e) => e.platforms.includes(target));
      if (!doc) throw new RpcError(Code.noDoc, `no ${target} doc`);
      if (doc.error) throw new RpcError(Code.capture, doc.error);
      const overrides = docs.overrides(job.ref, job.session);
      const props = app.docs
        ? { ...doc.data?.props, ...doc.data?.variants[job.ref.variant ?? ""], ...overrides }
        : overrides;
      const last = shots.get(folder(base), job.name);
      const t = { wait: 0, capture: 0 };
      const got = await this.#turn(device, async () => {
        t.wait = ms();
        // Waited its turn on the device; the caller may have gone meanwhile.
        if (signal?.aborted) throw new RpcError(Code.cancelled, "cancelled: the caller went away");
        const now = await this.#ready(app, doc, fresh, job.timeout);
        const key = this.#key(now, job, props);
        if (last?.key === key) return undefined;
        return this.#take(now, doc, job, props, fresh, (n) => {
          t.capture = n;
        });
      });
      if (!got) {
        const was = last as ShotData & { key: string };
        return shots.save({ ...strip(was), client: app.info.id, status: "cached", ms: ms() }, was.key);
      }
      if (!got.png)
        return {
          ...base,
          status: "error",
          ms: ms(),
          error: explainNative(this.d.root, got.r.error ?? { message: "no image" }),
        };
      const encode = performance.now();
      const png = got.png();
      const sha = hash(png).slice(0, 16);
      const file = shots.file(folder(base), job.name);
      const path = relative(root, file);
      const { rect, settle } = got.r;
      const encoded = Math.round(performance.now() - encode);
      const shot: ShotData = {
        ...base,
        status: last?.sha === sha && last.path === path ? "same" : "shot",
        path,
        size: [Math.round(rect.width), Math.round(rect.height)],
        sha,
        rev: this.ran(got.app.client) ?? "",
        ...(overrides ? { overrides: true } : {}),
        time: new Date().toISOString(),
        ms: ms(),
        timing: {
          ...{ wait: t.wait, settle, capture: t.capture, encode: encoded },
          render: Math.max(0, ms() - t.wait - settle - t.capture - encoded),
        },
      };
      return shots.save(shot, got.key, shot.status === "same" ? undefined : { file, data: png }, got.r.tree);
    } catch (e) {
      const code = e instanceof RpcError ? e.code : Code.capture;
      return { ...base, status: "error", ms: ms(), error: { code, message: (e as Error).message } };
    }
  }

  #key(app: App, job: Job, props: Record<string, Json> | undefined): string {
    const { name, width = 0, maxEdge, capture = "", appearance = "" } = job;
    const inputs = [name, app.session, app.epoch, props ?? null, width, maxEdge, capture, appearance];
    return hash(JSON.stringify(inputs));
  }

  /** Render and shoot, again if the code changed meanwhile or the app reloaded. */
  async #take(
    first: App,
    doc: DocEntry,
    job: Job,
    props: Record<string, Json> | undefined,
    fresh: boolean,
    took: (ms: number) => void,
  ): Promise<Taken> {
    let app = first;
    for (let attempt = 0; ; attempt++) {
      const params = {
        ref: job.ref,
        ...(props ? { props } : {}),
        ...(job.width ? { width: job.width } : {}),
        ...(job.appearance ? { appearance: job.appearance } : {}),
        ...(job.capture === "device" ? { screen: true } : {}),
      };
      const r = await app.client.call("render", params, job.timeout ?? RENDER_MS).catch((e: RpcError) => e);
      if (r instanceof Error && (r.code !== Code.noClient || attempt === 2)) throw r;
      const key = this.#key(app, job, props);
      if (!(r instanceof Error) && (!fresh || !this.#stale(app))) {
        if (r.error) return { r, app, key };
        if (!r.rect.width || !r.rect.height) throw new RpcError(Code.capture, NO_SIZE);
        const t = performance.now();
        const png = await picture(this.d.devices, app, job, r);
        took(Math.round(performance.now() - t));
        const same = key === this.#key(app, job, props) && this.#apps.has(app.client);
        if (same || attempt === 2) return { png, r, app, key };
      }
      app = await this.#ready(app, doc, fresh, job.timeout, false).catch(async (e: RpcError) => {
        if (!(r instanceof Error) || e.code !== Code.noClient) throw e;
        // It went away rendering this doc, and didn't come back: this doc crashed it.
        const back = await this.#back.once(app.info.device ?? "");
        const then = back ? "; launched it again for the next shots" : "";
        throw new RpcError(Code.capture, `${app.info.id} crashed rendering ${job.name}${then}`);
      });
    }
  }

  /** The app on this device, connected and running the saved code. */
  async #ready(app: App, doc: DocEntry, fresh: boolean, timeout = this.freshMs, revive = true): Promise<App> {
    const start = Date.now();
    const device = app.info.device ?? "";
    for (;;) {
      const end = Math.max(start + timeout, this.#back.until(device));
      const here = [...this.#apps.values()].filter(
        (a) => a.info.device === app.info.device && a.info.target === app.info.target,
      );
      const now = here.at(-1);
      const stale = now && fresh ? this.#stale(now) : undefined;
      const old = now?.docs && (await this.d.docs.sources.outdated(doc, now.docs, fresh));
      if (old) throw old;
      if (now && !stale) return this.#back.seen(device, now);
      const saved = stale ? Number(stamp(stale).split(" ")[0]) : 0;
      const cached = stale && now && saved + 2000 < now.since;
      if (Date.now() >= end || (stale && (now?.docs || cached))) {
        if (!stale && revive && (await this.#back.once(device))) continue;
        if (!stale) throw new RpcError(Code.noClient, `${app.info.id} disconnected; it may have crashed`);
        const ago = ((Date.now() - saved) / 1000).toFixed(1);
        const file = displayPath(this.d.root, stale);
        const why = now?.docs ? "rebuild the app" : cached ? CACHED : `no reload from ${now?.info.id}`;
        throw new RpcError(Code.notFresh, `not fresh: ${file} saved ${ago}s ago, ${why}`);
      }
      await Bun.sleep(10);
    }
  }

  #turn<T>(device: string, f: () => Promise<T>): Promise<T> {
    const turn = (this.#tails.get(device) ?? Promise.resolve()).then(f, f);
    this.#tails.set(
      device,
      turn.catch(() => {}),
    );
    return turn;
  }
}
