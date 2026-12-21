import { existsSync } from "node:fs";
import { Code, type DocInfo, type Infer, type Json, RpcError, type Target } from "@motus-kit/case";
import { displayPath } from "./bundle";
import type { Config } from "./config";
import { isDoc, listFiles, platformsOf, stem } from "./discover";
import { type Evaluated, Evaluator } from "./evaluate";
import { KeptDocs } from "./kept";
import { type Page, pageFile, readPage, remoteOf, sourceLink } from "./page";
import { Sources } from "./scan/sources";
import { stamp } from "./util";

export type DocEntry = Evaluated & {
  file: string;
  id: string;
  platforms: Infer<typeof Target>[];
  /** From the `.doc.md` beside it. */
  page?: Page;
};
export type Ref = { id: string; variant?: string };
type Info = Infer<typeof DocInfo>;
type Props = Record<string, Json>;

export const refName = (r: Ref): string => (r.variant ? `${r.id}:${r.variant}` : r.id);
const variantOf = (r: Ref) => r.variant ?? "default";

export class Docs {
  readonly entries = new Map<string, DocEntry>();
  readonly sources: Sources;
  #eval: Evaluator;
  #kept: KeptDocs;
  /** What each doc was read from. */
  #read = new Map<string, string>();
  #overrides = new Map<string, Record<string, Props>>();
  /** What each session set, kept from the viewer's and from each other. */
  #sessions = new Map<string, Map<string, Record<string, Props>>>();
  #remote: ReturnType<typeof remoteOf> | null = null;
  /** all() and of(), kept until an entry changes. */
  #sorted: { all: DocEntry[]; byId: Map<string, DocEntry[]> } | undefined;

  constructor(private readonly config: Config) {
    this.sources = new Sources(config);
    this.#eval = new Evaluator(200, this.sources);
    this.#kept = new KeptDocs(config.out);
  }

  async scan(): Promise<void> {
    const files = (await listFiles(this.config)).filter((f) => isDoc(this.config, f));
    for (const f of this.entries.keys()) if (!files.includes(f)) this.remove(f);
    await Promise.all(files.map((f) => this.refresh(f)));
  }

  async refresh(file: string): Promise<DocEntry> {
    const read = stamp(file);
    const r = this.#kept.get(file) ?? (await this.#evaluate(file));
    this.#read.set(file, read);
    if (r.error) r.error = r.error.replaceAll(`${this.config.root}/`, "");
    const id = r.data?.id ?? stem(file);
    const platforms = r.data?.platforms ?? platformsOf(file, this.config.root);
    // The `.doc.md` is an input, so saving or adding it reads the doc again.
    const md = pageFile(file);
    const text = await Bun.file(md)
      .text()
      .catch(() => undefined);
    const page = text === undefined ? {} : { page: readPage(text) };
    const entry = { ...r, inputs: [...r.inputs, md], file, id, platforms, ...page };
    const old = this.entries.get(file);
    // Deleted while it was read: keep it gone.
    if (!existsSync(file)) {
      this.remove(file);
      return entry;
    }
    this.entries.set(file, entry);
    this.#sorted = undefined;
    // The watcher reports a save late, or twice. Only a real change drops what `casekit set` did.
    if (JSON.stringify(old?.data) !== JSON.stringify(r.data))
      for (const m of [this.#overrides, ...this.#sessions.values()]) m.delete(id);
    return entry;
  }

  async #evaluate(file: string): Promise<Evaluated> {
    const since = Date.now();
    const r = await this.#eval.evaluate(file);
    // Only what read cleanly is kept: an error may come from something outside its inputs, or a busy moment.
    if (!r.error) this.#kept.set(file, structuredClone(r), since);
    return r;
  }

  /** A file gone since is dropped, not read: a deleted doc must not come back as an error. */
  async refreshAll(files: string[]): Promise<void> {
    for (const f of files) if (!existsSync(f)) this.remove(f);
    await Promise.all([...new Set(files)].filter((f) => existsSync(f)).map((f) => this.refresh(f)));
  }

  /** Reads docs saved since, for when the watcher may be late, and docs that failed: the cause may be fixed. */
  async fresh(id?: string): Promise<void> {
    const changed = [...this.entries.values()].filter(
      (e) => (id === undefined || e.id === id) && (e.error || stamp(e.file) !== this.#read.get(e.file)),
    );
    await this.refreshAll(changed.map((e) => e.file));
  }

  remove(file: string): void {
    if (this.entries.delete(file)) this.#sorted = undefined;
  }

  /** Docs that read `file` when evaluated: the doc itself or a fixture it imports. */
  dependents(file: string): string[] {
    return [...this.entries.values()]
      .filter((e) => e.inputs.includes(file) || e.file === file)
      .map((e) => e.file);
  }

  fileOf(id: string): string {
    return this.of(id)[0]?.file ?? "";
  }

  /** Sorted entries. A second doc with the same id on the same platform carries an error. */
  all(): DocEntry[] {
    return this.#index().all;
  }

  /** The entries with this id, sorted as all() is. */
  of(id: string): DocEntry[] {
    return this.#index().byId.get(id) ?? [];
  }

  #index(): { all: DocEntry[]; byId: Map<string, DocEntry[]> } {
    if (this.#sorted) return this.#sorted;
    const all = this.#sort();
    this.#sorted = { all, byId: Map.groupBy(all, (e) => e.id) };
    return this.#sorted;
  }

  #sort(): DocEntry[] {
    const seen = new Map<string, DocEntry>();
    return [...this.entries.values()]
      .sort((a, b) => (a.id === b.id ? (a.file < b.file ? -1 : 1) : a.id < b.id ? -1 : 1))
      .map((e) => {
        const clash = e.platforms.map((p) => seen.get(`${p}:${e.id}`)).find((x) => x);
        for (const p of e.platforms) if (!clash) seen.set(`${p}:${e.id}`, e);
        if (!clash) return e;
        const other = displayPath(this.config.root, clash.file);
        return { ...e, error: `id ${e.id} is also ${other}; set id: in one of them` };
      });
  }

  /** The watcher can miss a delete: a doc whose file is gone is dropped here, once per listing. */
  prune(): DocEntry[] {
    for (const f of this.entries.keys()) if (!existsSync(f)) this.remove(f);
    return this.all();
  }

  list(q: { target?: Infer<typeof Target>; props?: boolean } = {}): Info[] {
    return this.prune()
      .filter((e) => !q.target || e.platforms.includes(q.target))
      .map((e) => this.#info(e, q.props ?? false));
  }

  #info(e: DocEntry, full: boolean): Info {
    const { data, page = {} } = e;
    const overrides = this.#overrides.get(e.id);
    if (this.#remote === null) this.#remote = remoteOf(this.config.root);
    const source = sourceLink(this.#remote, e.file);
    // The doc's own fields first, then its `.doc.md`.
    const links = { ...(source ? { Source: source } : {}), ...page.links, ...data?.links };
    const meta = { ...page.meta, ...data?.meta };
    const fields = {
      description: data?.description ?? page.description,
      status: data?.status ?? page.status,
      accessibility: data?.accessibility ?? page.accessibility,
      guide: page.guide,
      ...(Object.keys(links).length ? { links } : {}),
      ...(Object.keys(meta).length ? { meta } : {}),
    };
    return {
      id: e.id,
      path: displayPath(this.config.root, e.file),
      platforms: e.platforms,
      ...Object.fromEntries(Object.entries(fields).filter(([, v]) => v)),
      variants: ["default", ...Object.keys(data?.variants ?? {})],
      ...(data?.slots.length ? { slots: data.slots } : {}),
      ...(data?.fills && Object.keys(data.fills).length ? { fills: data.fills } : {}),
      ...(data?.width ? { width: data.width } : {}),
      ...(data?.align ? { align: data.align } : {}),
      ...(data?.folder ? { folder: data.folder } : {}),
      ...(full && data ? { props: data.props, variantProps: data.variants } : {}),
      ...(overrides ? { overrides } : {}),
      ...(e.error ? { error: e.error } : {}),
    };
  }

  /** resolve, but a doc saved a moment ago, before the watcher said so, is found too. */
  async find(text: string): Promise<Ref[]> {
    try {
      return this.resolve(text);
    } catch (e) {
      if (!(e instanceof RpcError && e.code === Code.noDoc)) throw e;
      // The watcher may be reading it already, or have missed it in a burst of saves: look again after.
      const known = (f: string) => this.entries.has(f) || !isDoc(this.config, f);
      await this.refreshAll((await listFiles(this.config)).filter((f) => !known(f)));
      await this.fresh();
      return this.resolve(text);
    }
  }

  /** Expand CLI refs: exact, `Id:variant`, unique prefix, or a glob over ids and paths. */
  resolve(text: string): Ref[] {
    const [name = "", variant] = text.split(":");
    let hits = this.of(name).length ? [name] : [];
    if (!hits.length && /[*?[{]/.test(name)) {
      const glob = new Bun.Glob(name.includes("/") ? `**/${name}` : name);
      hits = this.all()
        .filter((e) => glob.match(name.includes("/") ? displayPath(this.config.root, e.file) : e.id))
        .map((e) => e.id);
    } else if (!hits.length) {
      hits = [...this.#index().byId.keys()].filter((id) => id.startsWith(name));
      if (hits.length > 1) throw new RpcError(Code.ambiguous, `"${name}" matches ${hits.join(" ")}`);
    }
    if (!hits.length) throw new RpcError(Code.noDoc, `no doc "${name}"`);
    for (const id of hits) {
      if (variant && variant !== "default" && !this.variants(id).includes(variant))
        throw new RpcError(Code.noDoc, `no variant "${variant}" in ${id}: ${this.variants(id).join(" ")}`);
    }
    return [...new Set(hits)].map((id) => (variant && variant !== "default" ? { id, variant } : { id }));
  }

  everyRef(): Ref[] {
    const ids = [...new Set(this.prune().map((e) => e.id))];
    return ids.flatMap((id) =>
      this.variants(id).map((variant) => (variant === "default" ? { id } : { id, variant })),
    );
  }

  variants(id: string): string[] {
    const names = this.of(id).flatMap((e) => Object.keys(e.data?.variants ?? {}));
    return ["default", ...new Set(names)];
  }

  #of(session = ""): Map<string, Record<string, Props>> {
    if (!session) return this.#overrides;
    if (!/^[\w-]{1,32}$/.test(session))
      throw new RpcError(Code.invalidParams, `session "${session}": letters, digits, - and _, at most 32`);
    const m = this.#sessions.get(session) ?? new Map<string, Record<string, Props>>();
    this.#sessions.set(session, m);
    return m;
  }

  overrides(ref: Ref, session?: string): Props | undefined {
    return this.#of(session).get(ref.id)?.[variantOf(ref)];
  }

  allOverrides(): Record<string, Props> {
    const out: Record<string, Props> = {};
    for (const [id, byVariant] of this.#overrides)
      for (const [v, props] of Object.entries(byVariant)) out[`${id}:${v}`] = props;
    return out;
  }

  set(ref: Ref, props: Props, session?: string): Props {
    const store = this.#of(session);
    const byVariant = store.get(ref.id) ?? {};
    const merged = { ...byVariant[variantOf(ref)], ...props };
    store.set(ref.id, { ...byVariant, [variantOf(ref)]: merged });
    return merged;
  }

  reset(ref: Ref, session?: string): void {
    const store = this.#of(session);
    const byVariant = { ...store.get(ref.id) };
    delete byVariant[variantOf(ref)];
    if (Object.keys(byVariant).length) store.set(ref.id, byVariant);
    else store.delete(ref.id);
  }

  close(): void {
    this.#kept.flush();
    this.#eval.close();
  }
}

/** A doc's error, with where it is when the error does not say. */
export function docError(root: string, e: DocEntry): string {
  const file = displayPath(root, e.file);
  return `doc ${e.id} ${e.error}${e.error?.includes(` at ${file}:`) ? "" : ` at ${file}`}`;
}

export function propDiff(old: DocEntry, now: DocEntry): string {
  const [a, b]: Record<string, Json>[] = [old.data?.props ?? {}, now.data?.props ?? {}];
  const names = Object.keys({ ...a, ...b }).filter((k) => JSON.stringify(a?.[k]) !== JSON.stringify(b?.[k]));
  return names.length ? ` props ${names.join(" ")}` : "";
}
