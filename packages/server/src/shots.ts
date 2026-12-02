// Shots on disk. Every capture lands in .case/shots; the first of each becomes its baseline in
// .case/baseline, which is committed. A later capture that differs gets a diff, until accepted.
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { contract, type Infer, type Json, type Shot } from "@motus-kit/case";
import { diff, lineChanges, THRESHOLD } from "./compare";
import { lint } from "./lint";
import { hash } from "./util";

export type ShotData = Infer<typeof Shot>;
type Entry = ShotData & { key: string };
const list = contract.server["shots.list"].result;

/** Keeps the baselines and this file, ignores the rest: shots, cache, the running server. */
const IGNORE =
  "# Made by case. Baselines are committed, the rest is made again.\n/*\n!/.gitignore\n!/baseline/\n";

/** Where a target's shots go. Two devices, or two sessions, of one target must not share files. */
export const folder = (s: { target: string; device?: string; session?: string }): string =>
  `${s.device ? `${s.target}-${s.device.slice(0, 8)}` : s.target}${s.session ? `@${s.session}` : ""}`;

export class Shots {
  #entries = new Map<string, Entry>();
  #file: string;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly root: string,
    private readonly out: string,
  ) {
    this.#file = join(out, "cache/shots.json");
    mkdirSync(out, { recursive: true });
    const ignore = join(out, ".gitignore");
    const had = existsSync(ignore) ? readFileSync(ignore, "utf8") : "# Made by case";
    if (had !== IGNORE && had.startsWith("# Made by case")) writeFileSync(ignore, IGNORE);
    try {
      const data = JSON.parse(readFileSync(this.#file, "utf8")) as Entry[];
      for (const e of data) this.#entries.set(`${folder(e)} ${e.ref}`, e);
    } catch {
      // No index yet, or one we can't read: start over.
    }
  }

  get(folder: string, ref: string): Entry | undefined {
    const e = this.#entries.get(`${folder} ${ref}`);
    return e?.path && existsSync(join(this.root, e.path)) ? e : undefined;
  }

  list(): ShotData[] {
    const keys = [...this.#entries.keys()].sort();
    const all = keys.map((k) => this.#entries.get(k)).filter((e) => e !== undefined);
    const shots = all.map(({ key: _, ...s }) => s as ShotData & Record<string, Json>);
    return list.check(shots, "") ? [] : shots;
  }

  /** Where a capture goes: `.case/shots/<id>/<target>/<variant>.png`. */
  file(folder: string, ref: string): string {
    const [id = "", variant = "default"] = ref.split(":");
    const safe = (s: string) => s.replace(/[^\w.-]+|^\.+/g, "_");
    const plain = join(this.out, "shots", safe(id), folder, safe(variant));
    // "a b" and "a_b" make the same name, and macOS ignores case: the later one gets a suffix.
    const path = relative(this.root, `${plain}.png`).toLowerCase();
    const taken = [...this.#entries].some(
      ([key, e]) => key !== `${folder} ${ref}` && e.path?.toLowerCase() === path,
    );
    return taken ? `${plain}-${hash(ref).slice(0, 8)}.png` : `${plain}.png`;
  }

  /** Writes a new capture and holds it against its baseline. What it gives back says how they compare. */
  save(shot: ShotData, key: string, png?: { file: string; data: Uint8Array }, tree?: string): ShotData {
    let out: ShotData = shot;
    if (png) {
      mkdirSync(dirname(png.file), { recursive: true });
      writeFileSync(png.file, png.data);
      out = this.#compare(shot, png);
    } else if (shot.path && existsSync(join(this.root, shot.path))) {
      // Unchanged, but its baseline may have moved: a pull, a checkout, an accept elsewhere.
      const file = join(this.root, shot.path);
      out = this.#compare(shot, { file, data: readFileSync(file) });
    }
    if (tree !== undefined && shot.path)
      out = { ...out, tree: this.#tree(shot, join(this.root, shot.path), lint(tree, shot.target)) };
    this.#entries.set(`${folder(shot)} ${shot.ref}`, { ...out, key });
    this.#timer ??= setTimeout(() => this.flush(), 50);
    return out;
  }

  /**
   * Makes the captures the new baselines. No refs means every changed one; devices narrows it to
   * those devices, with "" for a shot that has none. A capture no longer on disk is left as it was.
   */
  accept(refs: string[], targets?: string[], devices?: string[], dryRun = false): ShotData[] {
    const done: ShotData[] = [];
    for (const [k, e] of this.#entries) {
      const pick = refs.length ? refs.includes(e.ref) : Boolean(e.diff || e.tree?.changes);
      if (!pick || (targets && !targets.includes(e.target)) || !e.path || !e.baseline) continue;
      // A session tries things; only what the viewer sees becomes a baseline.
      if (e.session || (devices && !devices.includes(e.device ?? ""))) continue;
      const now = join(this.root, e.path);
      if (!existsSync(now)) continue;
      if (dryRun) {
        const { key: _k, ...shot } = e;
        done.push(shot);
        continue;
      }
      const base = join(this.root, e.baseline);
      mkdirSync(dirname(base), { recursive: true });
      copyFileSync(now, base);
      if (e.tree && existsSync(join(this.root, e.tree.path)))
        copyFileSync(join(this.root, e.tree.path), this.#base(join(this.root, e.tree.path)));
      for (const p of [e.diff?.path, e.diff?.side]) if (p) rmSync(join(this.root, p), { force: true });
      const { diff: _, ...rest } = { ...e, ...(e.tree ? { tree: { path: e.tree.path } } : {}) };
      this.#entries.set(k, rest);
      const { key: _k, ...shot } = rest;
      done.push(shot);
    }
    this.#timer ??= setTimeout(() => this.flush(), 50);
    return done;
  }

  /** Where a capture's baseline is. A session's shot is held against the one baseline, and never makes it. */
  #base(file: string): string {
    return join(
      this.out,
      "baseline",
      relative(join(this.out, "shots"), file).replace(/@[\w-]+(?=\/[^/]+$)/, ""),
    );
  }

  #tree(shot: ShotData, png: string, text: string): NonNullable<ShotData["tree"]> {
    const file = png.replace(/\.png$/, ".tree.txt");
    writeFileSync(file, `${text}\n`);
    const path = relative(this.root, file);
    const base = this.#base(file);
    if (!existsSync(base)) {
      if (!shot.session) {
        mkdirSync(dirname(base), { recursive: true });
        copyFileSync(file, base);
      }
      return { path };
    }
    const changes = lineChanges(readFileSync(base, "utf8"), text);
    return changes.length ? { path, changes } : { path };
  }

  #compare(shot: ShotData, png: { file: string; data: Uint8Array }): ShotData {
    const base = this.#base(png.file);
    const baseline = relative(this.root, base);
    const marks = png.file.replace(/\.png$/, ".diff.png");
    const side = png.file.replace(/\.png$/, ".side.png");
    for (const f of [marks, side]) rmSync(f, { force: true });
    if (!existsSync(base)) {
      if (shot.session) return shot;
      mkdirSync(dirname(base), { recursive: true });
      copyFileSync(png.file, base);
      return { ...shot, baseline };
    }
    const old = readFileSync(base);
    if (Buffer.compare(old, png.data) === 0) return { ...shot, baseline };
    try {
      const d = diff(old, png.data);
      if (d.ratio <= THRESHOLD) return { ...shot, baseline };
      writeFileSync(marks, d.png);
      writeFileSync(side, d.side);
      const paths = { path: relative(this.root, marks), side: relative(this.root, side) };
      return { ...shot, baseline, diff: { ratio: d.ratio, ...paths, ...(d.box ? { box: d.box } : {}) } };
    } catch {
      // A PNG we can't read still differs; there is just no picture of where.
      return { ...shot, baseline, diff: { ratio: 1 } };
    }
  }

  flush(): void {
    if (!this.#timer) return;
    clearTimeout(this.#timer);
    this.#timer = undefined;
    mkdirSync(dirname(this.#file), { recursive: true });
    writeFileSync(this.#file, JSON.stringify([...this.#entries.values()], null, 1));
  }
}
