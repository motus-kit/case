// Component interfaces, from types. Nothing here runs until the first `inspect`, `ls --props` or `set`.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { VERSION } from "@motus-kit/case";
import type { Interface } from "./props";
import type { Answer, Ask } from "./schema.worker";
import { stamp } from "./util";

export type Found = { ok?: Interface; error?: string };
type Cache = { version: string; inputs: Record<string, string>; docs: Record<string, Found> };

export class Schema {
  #worker: Worker | undefined;
  #tail: Promise<unknown> = Promise.resolve();
  #cache: Cache = { version: VERSION, inputs: {}, docs: {} };
  #loaded = false;
  #file: string;

  constructor(
    private readonly root: string,
    out: string,
    private readonly specs?: string[],
    private readonly timeout = 20_000,
  ) {
    this.#file = join(out, "cache/schema.json");
  }

  /** The interfaces of these doc files, as they are on disk now. */
  get(files: string[]): Promise<Record<string, Found>> {
    const turn = this.#tail.then(() => this.#get(files));
    this.#tail = turn.catch(() => {});
    return turn;
  }

  async one(file: string): Promise<Found> {
    return (await this.get([file]))[file] ?? { error: "not read" };
  }

  async #get(files: string[]): Promise<Record<string, Found>> {
    this.#load();
    const { inputs } = this.#cache;
    // Any of the project's own files may hold a type a doc depends on.
    if (Object.entries(inputs).some(([f, s]) => stamp(f) !== s))
      this.#cache = { ...this.#cache, inputs: {}, docs: {} };
    const missing = files.filter((f) => !this.#cache.docs[f]);
    if (!missing.length) return this.#cache.docs;
    const got = await this.#ask({
      root: this.root,
      files: missing,
      ...(this.specs ? { specs: this.specs } : {}),
    });
    if (got.error) return Object.fromEntries(files.map((f) => [f, { error: got.error ?? "" }]));
    const out = { ...this.#cache.docs, ...got.docs };
    // A failure may be about a file that isn't there yet, so it is asked again.
    for (const [f, r] of Object.entries(got.docs)) if (r.ok) this.#cache.docs[f] = r;
    Object.assign(this.#cache.inputs, got.inputs);
    this.#save();
    return out;
  }

  #load(): void {
    if (this.#loaded) return;
    this.#loaded = true;
    try {
      const c = JSON.parse(readFileSync(this.#file, "utf8")) as Cache;
      if (c.version === VERSION && c.inputs && c.docs) this.#cache = c;
    } catch {
      // None yet.
    }
  }

  #save(): void {
    mkdirSync(join(this.#file, ".."), { recursive: true });
    writeFileSync(this.#file, JSON.stringify(this.#cache));
  }

  #ask(ask: Ask): Promise<Answer> {
    // A string path, not a URL: that is the form --compile embeds.
    this.#worker ??= new Worker(
      import.meta.url.includes("$bunfs")
        ? "./packages/server/src/schema.worker.ts"
        : `${import.meta.dir}/schema.worker.ts`,
    );
    const w = this.#worker;
    return new Promise((resolve) => {
      const fail = (error: string) => {
        this.#worker = undefined;
        w.terminate();
        done({ docs: {}, inputs: {}, error });
      };
      const done = (a: Answer) => {
        clearTimeout(timer);
        resolve(a);
      };
      const timer = setTimeout(() => fail(`reading types took over ${this.timeout / 1000}s`), this.timeout);
      w.onmessage = (e: MessageEvent<Answer>) => done(e.data);
      w.onerror = (e) => fail(e.message);
      w.postMessage(ask);
    });
  }

  /** The checker is a process of its own; let it go first. */
  async close(): Promise<void> {
    const w = this.#worker;
    if (!w) return;
    this.#worker = undefined;
    const closed = new Promise((r) => {
      w.onmessage = r;
    });
    w.postMessage("close");
    await Promise.race([closed, Bun.sleep(500)]);
    w.terminate();
  }
}
