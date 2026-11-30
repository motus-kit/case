// The contract as named types, for languages that need every object to have a name.
import * as core from "@motus-kit/case";
import { contract, type Dump, type Schema, t } from "@motus-kit/case";

export type TypeRef =
  | { kind: "plain"; name: "string" | "number" | "int" | "bool" | "json" | "bin" | "void" }
  | { kind: "array"; of: TypeRef }
  | { kind: "record"; of: TypeRef }
  | { kind: "named"; name: string };
export type Field = { name: string; type: TypeRef; optional: boolean };
export type Type =
  | { kind: "enum"; name: string; values: string[] }
  | { kind: "struct"; name: string; fields: Field[] }
  | { kind: "call"; name: string; method: string; fields: Field[]; result?: TypeRef };

export const upper = (s: string): string => s.replace(/(?:^|[.\-_])(\w)/g, (_, c: string) => c.toUpperCase());

/** An optional copy of a schema shares this with the original. */
const identity = (d: Dump): unknown => d.fields ?? d.values;

/** What an app's client speaks: what it may call, and all it answers. */
export function model(): Type[] {
  const exported = new Map<unknown, string>();
  for (const [name, s] of Object.entries(core) as [string, Partial<Schema<unknown>>][]) {
    const id = s?.dump && identity(s.dump);
    if (id) exported.set(id, name);
  }
  const out = new Map<string, Type>();

  const ref = (d: Dump, inline: string): TypeRef => {
    const type = d.type as string;
    if (type === "array" || type === "record")
      return { kind: type, of: ref(d.of as Dump, type === "array" ? inline.replace(/s$/, "") : inline) };
    if (type !== "enum" && type !== "object")
      return { kind: "plain", name: type as Extract<TypeRef, { kind: "plain" }>["name"] };
    const name = exported.get(identity(d)) ?? inline;
    if (type === "enum") out.set(name, { kind: "enum", name, values: d.values as string[] });
    else if (!out.has(name)) out.set(name, { kind: "struct", name, fields: fields(d, name) });
    return { kind: "named", name };
  };
  const fields = (d: Dump, owner: string): Field[] =>
    Object.entries(d.fields as Record<string, Dump>).map(([name, f]) => ({
      name,
      type: ref(f, owner + upper(name)),
      optional: f.optional === true,
    }));

  const own = Object.entries(contract.server).filter(([m]) => m.startsWith("client."));
  for (const [method, def] of [...own, ...Object.entries(contract.client)]) {
    const name = upper(method);
    const call: Type = { kind: "call", name, method, fields: fields(t.object(def.params).dump, name) };
    if ("result" in def) call.result = ref(def.result.dump, `${name}Result`);
    out.set(name, call);
  }
  return [...out.values()].sort((a, b) => (a.name < b.name ? -1 : 1));
}
