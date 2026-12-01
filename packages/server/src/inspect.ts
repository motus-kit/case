// What a component takes: for `casekit inspect`, `ls --props`, `ls --grep` and checking `casekit set`.
import {
  Code,
  type DocInfo,
  type DocInterface,
  type Infer,
  type Json,
  RpcError,
  type Target,
} from "@motus-kit/case";
import { displayPath } from "./bundle";
import { ALL } from "./capture";
import type { Config } from "./config";
import type { DocEntry, Docs, Ref } from "./docs";
import { parity } from "./parity";
import type { Prop } from "./props";
import { isNative } from "./scan/sources";
import { Schema } from "./schema";
import type { Found } from "./schema.worker";
import type { Shots } from "./shots";

type Info = Infer<typeof DocInfo>;
type Interface = Infer<typeof DocInterface>;
type PropInfo = Interface["props"][number];
type Platform = Infer<typeof Target>;
type Query = { target?: Platform; props?: boolean; types?: boolean; grep?: string };

export class Inspect {
  constructor(
    private readonly config: Config,
    private readonly docs: Docs,
    private readonly shots: Shots,
    private readonly schema = new Schema(config.root, config.out),
  ) {}

  async get(id: string, platform?: Platform): Promise<Interface> {
    const entries = this.#entries(id);
    const e = entries.find((x) => !platform || x.platforms.includes(platform));
    if (!e) throw new RpcError(Code.noDoc, `no ${platform} doc for ${id}`);
    const found = await this.#found(e);
    const parity = await this.#parity(entries);
    const { ok, error } = found;
    const { root } = this.config;
    const at = ok?.file ? [`${displayPath(root, ok.file)}:${ok.line}`] : [];
    const problem = e.error ?? error;
    return {
      id,
      platforms: [...new Set(entries.flatMap((x) => x.platforms))],
      sources: [...at, ...entries.map((x) => displayPath(root, x.file))],
      ...about(e.data?.description ?? e.page?.description ?? ok?.description),
      props: propsOf(e, found),
      ...(ok?.inherited.length ? { inherited: ok.inherited } : {}),
      variants: e.data?.variants ?? {},
      ...(parity.length ? { parity } : {}),
      ...(e.data?.width ? { width: e.data.width } : {}),
      shots: this.shots
        .list()
        .filter((s) => s.ref.split(":")[0] === id && (!platform || s.target === platform))
        .flatMap(({ ref, target, path, time }) =>
          path ? { ref, target, path, ...(time ? { time } : {}) } : [],
        ),
      ...(problem ? { error: problem } : {}),
    };
  }

  async list(q: Query): Promise<Info[]> {
    if (!q.types && !q.grep) return this.docs.list(q);
    const entries = this.docs.all().filter((e) => !q.target || e.platforms.includes(q.target));
    const found = await this.schema.get(entries.filter((e) => !isNative(e.file)).map((e) => e.file));
    const grep = q.grep?.toLowerCase() ?? "";
    const infos = new Map(this.docs.list(q).map((d) => [d.path, d]));
    return entries.flatMap((e) => {
      const info = infos.get(displayPath(this.config.root, e.file));
      const got = known(e) ?? found[e.file] ?? {};
      const types = propsOf(e, got);
      const text = [e.id, ...types.flatMap((p) => [p.name, p.description ?? ""]), ...(e.data?.slots ?? [])];
      if (!info || !text.join("\n").toLowerCase().includes(grep)) return [];
      const typed = q.types ? { types, ...about(info.description ?? got.ok?.description) } : {};
      return [{ ...info, ...typed }];
    });
  }

  /** Throws on a prop the component doesn't have, or a value it doesn't take. */
  async check(ref: Ref, props: Record<string, Json>): Promise<void> {
    const entries = this.#entries(ref.id);
    const found = await Promise.all(entries.map((e) => this.#found(e)));
    for (const [name, value] of Object.entries(props)) {
      const problems = found.map(({ ok }) => {
        // Types we can't read stop nobody.
        if (!ok?.props.length) return undefined;
        const p = ok.props.find((x) => x.name === name);
        if (!p && ok.inherited.includes(name)) return undefined;
        const known = ok.props.map((x) => x.name).join(" ");
        return p ? mismatch(p, value) : `no prop "${name}" in ${ref.id}; it has ${known}`;
      });
      // One platform may have a prop another lacks.
      const text = problems.every(Boolean) && problems[0];
      if (text) throw new RpcError(Code.invalidParams, text);
    }
  }

  /** The web one first. */
  #entries(id: string): DocEntry[] {
    const rank = (e: DocEntry) => ALL.indexOf(e.platforms[0] ?? "web");
    return this.docs
      .all()
      .filter((e) => e.id === id)
      .sort((a, b) => rank(a) - rank(b));
  }

  async #found(e: DocEntry): Promise<Found> {
    return known(e) ?? this.schema.one(e.file);
  }

  async #parity(entries: DocEntry[]): Promise<string[]> {
    if (entries.length < 2) return [];
    const sides = await Promise.all(
      entries.map(async (e) => {
        const found = await this.#found(e);
        const variants = Object.keys(e.data?.variants ?? {});
        // Without types, every prop would look missing.
        return found.ok ? [{ name: e.platforms.join(" "), props: propsOf(e, found), variants }] : [];
      }),
    );
    const [first, ...rest] = sides.flat();
    return first ? rest.flatMap((s) => parity(first, s)) : [];
  }

  close(): Promise<void> {
    return this.schema.close();
  }
}

const about = (description?: string) => (description ? { description } : {});

/** Native docs carry their types. */
const known = (e: DocEntry): Found | undefined =>
  e.types ? { ok: { props: e.types, inherited: [] } } : isNative(e.file) ? {} : undefined;

function mismatch(p: Prop, v: Json): string | undefined {
  const marker =
    v !== null && typeof v === "object" && !Array.isArray(v) && Object.keys(v)[0]?.startsWith("$");
  const got = JSON.stringify(v).slice(0, 60);
  if (p.kind === "action" && !marker)
    return `${p.name}: expected {"$action":"name"} for ${p.type}, got ${got}`;
  if (!p.accepts || marker) return undefined;
  const kind = v === null ? "null" : Array.isArray(v) ? "array" : typeof v;
  const ok = p.accepts.includes(kind) || p.accepts.includes(JSON.stringify(v));
  return ok ? undefined : `${p.name}: expected ${p.type}, got ${got}`;
}

/** Types, with the doc's own values. Without types, what the doc says is all there is. */
function propsOf(e: DocEntry, { ok }: Found): PropInfo[] {
  const values = e.data?.props ?? {};
  const slots = e.data?.slots ?? [];
  const guess = (name: string): Prop => {
    const v = values[name];
    const action = v !== null && typeof v === "object" && "$action" in v;
    const kind = slots.includes(name) ? "slot" : action ? "action" : "value";
    return {
      name,
      type: Array.isArray(v) ? "array" : v === undefined ? "unknown" : typeof v,
      optional: true,
      kind,
    };
  };
  const props = ok?.props ?? [];
  // A doc can also fill a prop the component inherits, like a button's `type`.
  const more = [...new Set([...Object.keys(values), ...slots])].filter(
    (n) => !props.some((p) => p.name === n),
  );
  return [...props, ...more.map(guess)].map((p) => ({
    ...p,
    ...(slots.includes(p.name) ? { kind: "slot" as const } : {}),
    ...(p.name in values ? { value: values[p.name] } : {}),
  })) as PropInfo[];
}
