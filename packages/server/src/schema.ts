// Component interfaces, from types. Nothing here runs until the first `inspect`, `ls --props` or `set`.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { VERSION } from "@motus-kit/case";
import type { Answer, Ask, Found } from "./schema.worker";
import { stamp, workerPath } from "./util";

/** Bumped when what the worker reads changes, so an older cache is read again. */
const SHAPE = `${VERSION}+3`;
/** Docs per ask: each gets the whole timeout. */
const PART = 500;
/** inputs: per doc, the files it read; a doc is read again when one of them changes. */
type Cache = { version: string; inputs: Answer["inputs"]; docs: Record<string, Found> };

export class Schema {
  #worker: Worker | undefined;
  #tail: Promise<unknown> = Promise.resolve();
  #cache: Cache = { version: SHAPE, inputs: {}, docs: {} };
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
    const { inputs, docs } = this.#cache;
    const now = new Map<string, string>();
    const same = ([f, s]: [string, string]) => (now.get(f) ?? now.set(f, stamp(f)).get(f)) === s;
    // Only the files a doc read can change its types.
    for (const f of files)
      if (docs[f] && !Object.entries(inputs[f] ?? {}).every(same)) {
        delete docs[f];
        delete inputs[f];
      }
    const missing = files.filter((f) => !docs[f]);
    if (!missing.length) return this.#cache.docs;
    const out = { ...this.#cache.docs };
    // In parts: a checker too slow for them all keeps what it read, and the next call goes on from there.
    for (let i = 0; i < missing.length; i += PART) {
      const got = await this.#ask({
        root: this.root,
        files: missing.slice(i, i + PART),
        ...(this.specs ? { specs: this.specs } : {}),
      });
      const error = got.error;
      if (error) return { ...out, ...Object.fromEntries(missing.slice(i).map((f) => [f, { error }])) };
      Object.assign(out, got.docs);
      // A failure may be about a file that isn't there yet, so it is asked again.
      for (const [f, r] of Object.entries(got.docs)) if (r.ok) this.#cache.docs[f] = r;
      Object.assign(this.#cache.inputs, got.inputs);
      this.#save();
    }
    return out;
  }

  #load(): void {
    if (this.#loaded) return;
    this.#loaded = true;
    try {
      const c = JSON.parse(readFileSync(this.#file, "utf8")) as Cache;
      if (c.version === SHAPE && c.inputs && c.docs) this.#cache = c;
    } catch {
      // None yet.
    }
  }

  #save(): void {
    mkdirSync(join(this.#file, ".."), { recursive: true });
    writeFileSync(this.#file, JSON.stringify(this.#cache));
  }

  #ask(ask: Ask): Promise<Answer> {
    this.#worker ??= new Worker(workerPath("schema"));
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
