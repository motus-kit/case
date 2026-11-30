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
import type { Config } from "./config";
import type { DocEntry, Docs, Ref } from "./docs";
import type { Prop } from "./props";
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
    const entries = this.docs.all().filter((e) => e.id === id);
    const e = entries.find((x) => !platform || x.platforms.includes(platform));
    if (!e) throw new RpcError(Code.noDoc, `no ${platform} doc for ${id}`);
    const found = await this.schema.one(e.file);
    const { ok, error } = found;
    const { root } = this.config;
    const at = ok?.file ? [`${displayPath(root, ok.file)}:${ok.line}`] : [];
    const problem = e.error ?? error;
    return {
      id,
      platforms: [...new Set(entries.flatMap((x) => x.platforms))],
      sources: [...at, ...entries.map((x) => displayPath(root, x.file))],
      props: propsOf(e, found),
      ...(ok?.inherited.length ? { inherited: ok.inherited } : {}),
      variants: e.data?.variants ?? {},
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
    const found = await this.schema.get(entries.map((e) => e.file));
    const grep = q.grep?.toLowerCase() ?? "";
    const infos = new Map(this.docs.list(q).map((d) => [d.path, d]));
    return entries.flatMap((e) => {
      const info = infos.get(displayPath(this.config.root, e.file));
      const types = propsOf(e, found[e.file] ?? {});
      const text = [e.id, ...types.flatMap((p) => [p.name, p.description ?? ""]), ...(e.data?.slots ?? [])];
      if (!info || !text.join("\n").toLowerCase().includes(grep)) return [];
      return [{ ...info, ...(q.types ? { types } : {}) }];
    });
  }

  /** Throws on a prop the component doesn't have, or a value it doesn't take. */
  async check(ref: Ref, props: Record<string, Json>): Promise<void> {
    const entry = this.docs.all().find((e) => e.id === ref.id);
    const { ok } = entry ? await this.schema.one(entry.file) : {};
    // Types we can't read stop nobody.
    if (!ok?.props.length) return;
    for (const [name, value] of Object.entries(props)) {
      const p = ok.props.find((x) => x.name === name);
      if (!p && ok.inherited.includes(name)) continue;
      const known = ok.props.map((x) => x.name).join(" ");
      const text = p ? mismatch(p, value) : `no prop "${name}" in ${ref.id}; it has ${known}`;
      if (text) throw new RpcError(Code.invalidParams, text);
    }
  }

  close(): Promise<void> {
    return this.schema.close();
  }
}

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
