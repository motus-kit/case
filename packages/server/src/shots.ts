// The last shot per target and ref, on disk.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { contract, type Infer, type Json, type Shot } from "@motus-kit/case";
import { hash } from "./util";

export type ShotData = Infer<typeof Shot>;
type Entry = ShotData & { key: string };
const list = contract.server["shots.list"].result;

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
    return list.check(shots, "") ? [] : shots;
  }

  file(target: string, ref: string): string {
    const [id = "", variant = "default"] = ref.split(":");
    const safe = (s: string) => s.replace(/[^\w.-]+|^\.+/g, "_");
    const dir = join(this.out, "shots", target);
    const plain = join(dir, safe(id), safe(variant));
    // "a b" and "a_b" make the same name, and macOS ignores case: the later one gets a suffix.
    const path = relative(this.root, `${plain}.png`).toLowerCase();
    const taken = [...this.#entries.values()].some(
      (e) => `${e.target} ${e.ref}` !== `${target} ${ref}` && e.path?.toLowerCase() === path,
    );
    return taken ? `${plain}-${hash(ref).slice(0, 8)}.png` : `${plain}.png`;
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
