// Shots in .case/shots; the first of each becomes the committed baseline, later ones get a diff.
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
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

/** Where a target's shots go. Two devices, sessions or appearances of one target must not share files. */
export const folder = (s: {
  target: string;
  device?: string | undefined;
  appearance?: string | undefined;
  env?: string | undefined;
  session?: string | undefined;
}): string =>
  [
    s.device ? `${s.target}-${s.device.slice(0, 8)}` : s.target,
    s.appearance ? `-${s.appearance}` : "",
    s.env ? `~${s.env}` : "",
    s.session ? `@${s.session}` : "",
  ].join("");

/** What a picture depends on besides the code: the OS, and a native shot's device. */
export type Env = Record<string, string>;

export class Shots {
  #entries = new Map<string, Entry>();
  #file: string;
  #envs = new Map<string, Record<string, Env>>();
  #timer: ReturnType<typeof setTimeout> | undefined;
  private readonly outs: string[];

  /** `outOf` puts a doc's shots in its own project's out folder, so its baselines are the same run from either. */
  constructor(
    private readonly root: string,
    private readonly out: string,
    private readonly outOf: (id: string) => string = () => out,
    projects: string[] = [],
  ) {
    this.outs = [out, ...projects];
    this.#file = join(out, "cache/shots.json");
    for (const o of this.outs) {
      mkdirSync(o, { recursive: true });
      const ignore = join(o, ".gitignore");
      const had = existsSync(ignore) ? readFileSync(ignore, "utf8") : "# Made by case";
      if (had !== IGNORE && had.startsWith("# Made by case")) writeFileSync(ignore, IGNORE);
    }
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

  /** One doc's shots, in list() order, without reading the rest. */
  of(id: string): Entry[] {
    return [...this.#entries]
      .filter(([, e]) => e.ref.split(":")[0] === id)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([, e]) => e);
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
    const plain = join(this.outOf(id), "shots", safe(id), folder, safe(variant));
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
      out = this.#compare(shot, { file, data: readFileSync(file) }, false);
    }
    if (tree !== undefined && shot.path)
      out = { ...out, tree: this.#tree(shot, join(this.root, shot.path), lint(tree, shot.target)) };
    this.#entries.set(`${folder(shot)} ${shot.ref}`, { ...out, key });
    this.#timer ??= setTimeout(() => this.flush(), 50);
    return out;
  }

  /**
   * Which baselines shots taken in `env` are held against: the folder's, or those `addEnv` gave this env (`env`, a
   * folder suffix); `skip` says why there are none. The first env, or `newEnv`, becomes the folder's. A session only reads.
   */
  env(
    folder: string,
    env: Env,
    job: { newEnv?: boolean; addEnv?: boolean; session?: string; ref?: { id: string } } = {},
  ): { skip?: string; env?: string } {
    if (!Object.keys(env).length) return {};
    const { session } = job;
    const file = join(job.ref ? this.outOf(job.ref.id) : this.out, "baseline/env.json");
    let envs = this.#envs.get(file);
    if (!envs) {
      try {
        envs = JSON.parse(readFileSync(file, "utf8")) as Record<string, Env>;
      } catch {
        envs = {};
      }
      this.#envs.set(file, envs);
    }
    const differ = (was: Env) =>
      [...new Set([...Object.keys(was), ...Object.keys(env)])].filter((k) => was[k] !== env[k]);
    const was = envs[folder];
    const slug = Object.values(env)
      .join("-")
      .toLowerCase()
      .replace(/[^\w.]+/g, "-");
    const own = envs[`${folder}~${slug}`];
    if (own && !differ(own).length) return { env: slug };
    const changed = was ? differ(was) : [];
    if (was && !changed.length) return {};
    const save = (key: string) => {
      if (session) return;
      envs[key] = env;
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, `${JSON.stringify(envs, null, 2)}\n`);
    };
    if (was && job.addEnv && !session) {
      save(`${folder}~${slug}`);
      return { env: slug };
    }
    if (was && (!job.newEnv || session)) {
      const what = changed.map((k) => `${k} ${was[k] ?? "none"} → ${env[k] ?? "none"}`).join(", ");
      return {
        skip: `baselines are from another environment: ${what}. --new-env makes this one theirs; --add-env gives it baselines of its own`,
      };
    }
    save(folder);
    return {};
  }

  /** Makes captures the baselines: no refs means every changed one; a missing capture is skipped. */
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
      for (const p of [e.diff?.path, e.diff?.side, e.diff?.crop])
        if (p) rmSync(join(this.root, p), { force: true });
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
    const out = this.outs.find((o) => file.startsWith(join(o, "shots/"))) ?? this.out;
    return join(out, "baseline", relative(join(out, "shots"), file).replace(/@[\w-]+(?=\/[^/]+$)/, ""));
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

  #compare(shot: ShotData, png: { file: string; data: Uint8Array }, fresh = true): ShotData {
    const base = this.#base(png.file);
    const baseline = relative(this.root, base);
    const [marks, side, cut] = ["diff", "side", "crop"].map((k) => png.file.replace(/\.png$/, `.${k}.png`));
    // The same capture against the same baseline: what we found last time still holds.
    const since = existsSync(base) ? statSync(base).mtime.toISOString() : "";
    const was = shot.diff;
    if (!fresh && was?.since === since && (!was.side || existsSync(join(this.root, was.side)))) return shot;
    for (const f of [marks, side, cut] as string[]) rmSync(f, { force: true });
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
      const files = { path: [marks, d.png], side: [side, d.side], crop: [cut, d.crop] } as const;
      const paths: Record<string, string> = {};
      for (const [k, [f, data]] of Object.entries(files)) {
        if (!f || !data) continue;
        writeFileSync(f, data);
        paths[k] = relative(this.root, f);
      }
      const [w, h, nw, nh] = d.sizes;
      const { box, boxes } = d;
      const more = {
        ...(box ? { box, boxes } : {}),
        ...(w !== nw || h !== nh ? { was: [w, h], now: [nw, nh] } : {}),
      };
      return { ...shot, baseline, diff: { ratio: d.ratio, pixels: d.pixels, since, ...paths, ...more } };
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
