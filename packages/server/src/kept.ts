// What each doc evaluated to, kept on disk while the files it read are unchanged: a restart reads only stamps.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { VERSION } from "@motus-kit/case";
import type { Evaluated } from "./evaluate";
import { stamp } from "./util";

type Kept = { stamps: Record<string, string>; value: Evaluated };

export class KeptDocs {
  #file: string;
  #docs: Record<string, Kept> = {};
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(out: string) {
    this.#file = join(out, "cache/docs.json");
    try {
      const c = JSON.parse(readFileSync(this.#file, "utf8"));
      if (c.version === VERSION) this.#docs = c.docs;
    } catch {
      // None yet.
    }
  }

  get(file: string): Evaluated | undefined {
    const k = this.#docs[file];
    return k && Object.entries(k.stamps).every(([f, s]) => stamp(f) === s) ? k.value : undefined;
  }

  /** `since`: when the read began. A file saved after may be newer than what was read, so it never matches. */
  set(file: string, value: Evaluated, since: number): void {
    const stamps: Record<string, string> = {};
    for (const f of value.inputs) {
      const s = stamp(f);
      stamps[f] = Number.parseFloat(s) >= since ? "?" : s;
    }
    this.#docs[file] = { stamps, value };
    this.#timer ??= setTimeout(() => this.flush(), 500);
  }

  flush(): void {
    clearTimeout(this.#timer);
    this.#timer = undefined;
    mkdirSync(dirname(this.#file), { recursive: true });
    writeFileSync(this.#file, JSON.stringify({ version: VERSION, docs: this.#docs }));
  }
}
