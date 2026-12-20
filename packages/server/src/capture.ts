import { relative, resolve } from "node:path";
import {
  type ClientMethods,
  Code,
  type contract,
  type Infer,
  type Json,
  type Params,
  type RenderError,
  type Result,
  RpcError,
  type Target,
} from "@motus-kit/case";
import { displayPath } from "./bundle";
import { type DocEntry, type Docs, type Ref, refName } from "./docs";
import { mapStack, userFrame } from "./frames";
import type { Log } from "./log";
import type { Native } from "./native";
import type { Page, Pool } from "./pool";
import { folder, type ShotData, type Shots } from "./shots";
import { hash, stamp } from "./util";
import type { Web } from "./web";

export type TargetName = Infer<typeof Target>;
type Method = (typeof contract.server)["shot.capture"];
type Deps = { root: string; docs: Docs; web: Web; pool: Pool; native: Native; shots: Shots; log: Log };
export type Job = { ref: Ref; name: string; maxEdge: number } & Pick<
  Params<Method>,
  "width" | "capture" | "session" | "newEnv"
>;
type Rendered = Result<ClientMethods["render"]>;

export const ALL: TargetName[] = ["web", "react-native", "ios", "android"];
const MAX_EDGE = 1568;
const SCALE = 2;
export const PAD = 8;
export const RENDER_MS = 5000;
const RN_WEB_RENDER_MS = 180_000;

function targetsOf(names: string[] | undefined): TargetName[] | undefined {
  if (!names?.length) return undefined;
  if (names.includes("all")) return ALL;
  const bad = names.find((n) => !ALL.includes(n as TargetName));
  if (bad) throw new RpcError(Code.invalidParams, `unknown target "${bad}": ${ALL.join(" ")} all`);
  return ALL.filter((t) => names.includes(t));
}

export class Capture {
  constructor(private readonly d: Deps) {}

  /** A signal that aborts drops what hasn't started; what has finishes and is kept. */
  async run(
    q: Params<Method>,
    req: string,
    onShot: (s: ShotData) => void,
    signal?: AbortSignal,
  ): Promise<Result<Method>> {
    const start = performance.now();
    const found = q.all ? [] : await Promise.all(q.refs.map((r) => this.d.docs.find(r)));
    const refs = q.all ? this.d.docs.everyRef() : found.flat();
    const asked = targetsOf(q.targets);
    // A bad session name fails the call, not each shot.
    if (q.session && refs[0]) this.d.docs.overrides(refs[0], q.session);
    const done = (s: ShotData): ShotData => {
      this.#log(s, req);
      onShot(s);
      return s;
    };
    const jobs = refs.flatMap((ref) =>
      this.#targets(ref, asked).map(async (target) => {
        const name = refName(ref);
        const { width, capture, session, maxEdge = MAX_EDGE } = q;
        const job = { ref, name, maxEdge, ...(width ? { width } : {}), ...(capture ? { capture } : {}) };
        const opt = { ...(session ? { session } : {}), ...(q.newEnv ? { newEnv: true } : {}) };
        if (!this.#platforms(ref).includes(target))
          return [done({ ref: name, target, status: "skip", reason: `no ${target} doc` })];
        const fresh = q.fresh !== false;
        if (target === "web") return [done(await this.#web({ ...job, ...opt }, fresh, signal))];
        const native = await this.d.native.shoot({ ...job, ...opt }, target, fresh, signal);
        return Promise.all(native.map(async (s) => done(await s)));
      }),
    );
    const shots = (await Promise.all(jobs)).flat();
    const dropped = shots.filter((s) => s.error?.code === Code.cancelled).length;
    if (dropped) this.d.log.info("cancel", `the caller went away; ${dropped} not taken`, req);
    const ms = Math.round(performance.now() - start);
    // The terminal hides unchanged shots, so a run says what it did.
    const by = [...Map.groupBy(shots, (s) => s.status)].map(([k, v]) => `${v.length} ${k}`);
    if (shots.length > 1) this.d.log.info("summary", `${by.join(" ")} ${ms}ms`, req);
    return { req, ms, shots };
  }

  /** Unasked, the first a doc has. */
  #targets(ref: Ref, asked: TargetName[] | undefined): TargetName[] {
    const has = ALL.filter((t) => this.#platforms(ref).includes(t));
    if (!asked) return has.slice(0, 1);
    return asked === ALL ? has : asked;
  }

  #platforms(ref: Ref): string[] {
    return this.d.docs
      .of(ref.id)
      .filter((e) => !ref.variant || !e.data || ref.variant in e.data.variants)
      .flatMap((e) => e.platforms);
  }

  #log(s: ShotData, req: string): void {
    if (s.error?.code === Code.cancelled) return;
    if (s.status === "error")
      this.d.log.error("error", `${s.target} ${s.ref} ${s.error?.code} ${s.error?.message}`, req);
    else {
      const size = s.size ? ` ${s.size.join("x")}` : "";
      const rest = s.reason ?? `${s.path}${size} ${s.ms}ms`;
      this.d.log.info(s.status, `${s.target} ${s.ref} ${rest}`, req);
    }
    // Where a later `logs --req` finds the rest.
    const detail = [s.error?.stack, s.error?.componentStack].filter(Boolean).join("\n");
    if (detail) this.d.log.error("stack", detail, req);
  }

  async #web(job: Job, fresh: boolean, signal?: AbortSignal): Promise<ShotData> {
    const { docs, web, shots } = this.d;
    const base = { ref: job.name, target: "web" as const, ...(job.session ? { session: job.session } : {}) };
    const other = shots.env("web", { os: process.platform }, job);
    if (other) return { ...base, status: "skip", reason: other };
    const start = performance.now();
    await docs.fresh(job.ref.id);
    const doc = docs.of(job.ref.id).find((e) => e.platforms.includes("web"));
    const reactNativeWeb = Boolean(doc?.platforms.includes("react-native"));
    const entry = reactNativeWeb ? undefined : web.manifest.docs[job.ref.id];
    const broken = reactNativeWeb ? doc?.error : (web.manifest.error ?? entry?.error ?? doc?.error);
    if (broken || (!entry && !reactNativeWeb)) {
      const message = broken ?? "not in the build";
      const at = /([^\s]+:\d+)(?:\s|$)/.exec(message)?.[1];
      const error = { code: Code.capture, message: message.replace(` at ${at}`, "") };
      return { ...base, status: "error", error: { ...error, ...(at ? { at } : {}) } };
    }
    if (!doc) return { ...base, status: "error", error: { code: Code.noDoc, message: "no web doc" } };
    const overrides = docs.overrides(job.ref, job.session);
    const rev = reactNativeWeb ? this.#revision(doc) : entry?.rev;
    const inputs = [job.name, rev, overrides ?? null, job.width ?? 0, job.maxEdge];
    const key = hash(JSON.stringify([...inputs, this.d.pool.browser]));
    const last = shots.get(folder(base), job.name);
    const ms = () => Math.round(performance.now() - start);
    if (last?.key === key) return shots.save({ ...strip(last), status: "cached", ms: ms() }, last.key);
    try {
      const r = await this.#shoot(job, overrides, fresh, signal, reactNativeWeb);
      if ("error" in r) return { ...base, status: "error", ms: ms(), error: r.error };
      const sha = hash(r.png).slice(0, 16);
      const file = shots.file(folder(base), job.name);
      const path = relative(this.d.root, file);
      const shot: ShotData = {
        ...base,
        status: last?.sha === sha && last.path === path ? "same" : "shot",
        client: r.client,
        path,
        size: [Math.round(r.rect.width), Math.round(r.rect.height)],
        sha,
        ...(rev ? { rev } : {}),
        ...(overrides ? { overrides: true } : {}),
        time: new Date().toISOString(),
        ms: ms(),
        timing: r.timing,
      };
      return shots.save(shot, key, shot.status === "same" ? undefined : { file, data: r.png }, r.tree);
    } catch (e) {
      const code = e instanceof RpcError ? e.code : Code.capture;
      return { ...base, status: "error", ms: ms(), error: { code, message: (e as Error).message } };
    }
  }

  async #shoot(
    job: Job,
    overrides: Record<string, Json> | undefined,
    fresh: boolean,
    signal?: AbortSignal,
    reactNativeWeb = false,
  ) {
    const t0 = performance.now();
    let page = await this.d.pool.acquire();
    const t1 = performance.now();
    try {
      if (signal?.aborted) throw new RpcError(Code.cancelled, "cancelled: the caller went away");
      for (let attempt = 0; ; attempt++) {
        const want = reactNativeWeb
          ? await this.#reactNativeWebRevision(job.ref.id)
          : this.d.web.manifest.rev;
        const r = await this.#render(page, job, overrides, reactNativeWeb).catch((e: RpcError) => e);
        const now = reactNativeWeb ? await this.#reactNativeWebRevision(job.ref.id) : this.d.web.manifest.rev;
        if (!(r instanceof Error) && (!fresh || (reactNativeWeb ? now === want : r.rev === want))) {
          if (r.error) return { error: await this.explain(r.error) };
          const t2 = performance.now();
          const png = await this.#screenshot(page, job, r.rect);
          const timing = {
            wait: Math.round(t1 - t0),
            render: Math.round(t2 - t1 - r.settle),
            settle: r.settle,
            capture: Math.round(performance.now() - t2),
            encode: 0,
          };
          return { png, rect: r.rect, client: page.clientId, timing, tree: r.tree };
        }
        // The page reloaded under us or the browser went away: take the new one and go again.
        if (attempt === 2 || (r instanceof RpcError && r.code === Code.renderTimeout)) {
          if (r instanceof Error) throw r;
          throw new RpcError(Code.notFresh, `not fresh: page has rev ${r.rev}, build is ${want}`);
        }
        if (!(r instanceof Error)) await Bun.sleep(50 * (attempt + 1));
        else page = await this.#next(page);
      }
    } catch (e) {
      if (e instanceof RpcError && e.code === Code.renderTimeout) await this.d.pool.replace(page);
      throw e;
    } finally {
      this.d.pool.release(page);
    }
  }

  async #next(old: Page): Promise<Page> {
    const { pool } = this.d;
    const again = await pool.reconnected(old);
    if (again) return again;
    // Still listed but silent: it would hold its slot forever.
    if (pool.current(old)) await pool.replace(old);
    return pool.acquire();
  }

  async #render(
    page: Page,
    job: Job,
    overrides?: Record<string, Json>,
    reactNativeWeb = false,
  ): Promise<Rendered> {
    await this.d.pool.setWidth(page, job.width ?? 1280);
    return page.client.call(
      "render",
      {
        ref: job.ref,
        ...(overrides ? { props: overrides } : {}),
        ...(job.width ? { width: job.width } : {}),
        ...(reactNativeWeb ? { reactNativeWeb: true } : {}),
      },
      reactNativeWeb ? RN_WEB_RENDER_MS : RENDER_MS,
    );
  }

  #revision(doc: DocEntry): string {
    return hash(JSON.stringify(doc.inputs.map((file) => [relative(this.d.root, file), stamp(file)]).sort()));
  }

  async #reactNativeWebRevision(id: string): Promise<string> {
    await this.d.docs.fresh(id);
    const doc = this.d.docs
      .of(id)
      .find((entry) => entry.platforms.includes("react-native") && entry.platforms.includes("web"));
    return doc ? this.#revision(doc) : "";
  }

  #screenshot(page: Page, job: Job, r: Rendered["rect"]): Promise<Uint8Array> {
    if (!r.width || !r.height)
      throw new RpcError(Code.capture, "rendered nothing: the component has no size");
    const x = Math.max(0, r.x - PAD);
    const y = Math.max(0, r.y - PAD);
    const width = Math.ceil(r.x + r.width + PAD - x);
    const height = Math.ceil(r.y + r.height + PAD - y);
    const scale = Math.min(1, job.maxEdge / (Math.max(width, height) * SCALE));
    const beyond = x + width > page.width || y + height > 800;
    return this.d.pool.screenshot(page, { x, y, width, height, scale }, beyond);
  }

  async explain(e: Infer<typeof RenderError>) {
    const read = async (f: string) => this.d.web.file(`${f}.map`)?.text();
    // Source maps name files relative to the cwd, which may not be the root. A leading "/" may be missing.
    const show = (s: string) => {
      const i = s.indexOf(`${this.d.root.slice(1)}/`);
      return i >= 0 ? s.slice(i + this.d.root.length) : displayPath(this.d.root, resolve(process.cwd(), s));
    };
    const stack = e.stack && (await mapStack(e.stack, read, show));
    const componentStack = e.componentStack && (await mapStack(e.componentStack, read, show));
    const at = userFrame(stack ?? "") ?? userFrame(componentStack ?? "");
    return {
      code: Code.renderThrew,
      message: e.message,
      ...(at ? { at } : {}),
      ...(stack ? { stack } : {}),
      ...(componentStack ? { componentStack } : {}),
    };
  }
}

export const strip = ({ key: _, timing: _t, ...s }: ShotData & { key: string }): ShotData => s;
