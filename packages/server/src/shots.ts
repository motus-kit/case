// The last shot per target and ref, on disk.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { contract, type Infer, type Json, type Shot } from "@motus-kit/case";

export type ShotData = Infer<typeof Shot>;
type Entry = ShotData & { key: string };
const methods = contract.server["shots.list"].result;

export class Shots {
  #entries = new Map<string, Entry>();
  #file: string;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly root: string,
    private readonly out: string,
  ) {
    this.#file = join(out, "shots/index.json");
    try {
      const data = JSON.parse(readFileSync(this.#file, "utf8")) as Entry[];
      for (const e of data) this.#entries.set(`${e.target} ${e.ref}`, e);
    } catch {
      // No index yet, or one we can't read: start over.
    }
  }

  get(target: string, ref: string): Entry | undefined {
    const e = this.#entries.get(`${target} ${ref}`);
    return e?.path && existsSync(join(this.root, e.path)) ? e : undefined;
  }

  list(): ShotData[] {
    const keys = [...this.#entries.keys()].sort();
    const all = keys.map((k) => this.#entries.get(k)).filter((e) => e !== undefined);
    const shots = all.map(({ key: _, ...s }) => s as ShotData & Record<string, Json>);
    return methods.check(shots, "") ? [] : shots;
  }

  file(target: string, ref: string): string {
    const [id = "", variant = "default"] = ref.split(":");
    const safe = (s: string) => s.replace(/[^\w.-]+/g, "_");
    return join(this.out, "shots", target, safe(id), `${safe(variant)}.png`);
  }

  save(shot: ShotData, key: string, png?: { file: string; data: Uint8Array }): void {
    if (png) {
      mkdirSync(dirname(png.file), { recursive: true });
      writeFileSync(png.file, png.data);
    }
    this.#entries.set(`${shot.target} ${shot.ref}`, { ...shot, key });
    this.#timer ??= setTimeout(() => this.flush(), 50);
  }

  flush(): void {
    if (!this.#timer) return;
    clearTimeout(this.#timer);
    this.#timer = undefined;
    mkdirSync(dirname(this.#file), { recursive: true });
    writeFileSync(this.#file, JSON.stringify([...this.#entries.values()], null, 1));
  }
}
