// Reads a `.doc.swift` file: Props, their types and defaults, variants, id. No toolchain, so only literals.
import type { Json } from "@motus-kit/case";
import type { Prop } from "../props";
import { lex, type Token } from "./lex";
import {
  cases,
  type Decl,
  declarations,
  type Enum,
  type Field,
  fail,
  fields,
  named,
  show,
  skip,
  source,
  type Type,
} from "./parse";

export type Scanned = {
  id?: string;
  props: Record<string, Json>;
  variants: Record<string, Record<string, Json>>;
  types: Prop[];
  /** Names and types of the props. An app built from others can't take these. */
  schema: string;
  /** Everything else the app compiled: what only a rebuild changes. */
  code: string;
};
/** Finds an enum's cases elsewhere in the project. */
export type FindEnum = (name: string) => Token[] | undefined;

const STRING = ["String", "Substring", "Character", "URL", "UUID"];
const NUMBER = /^(U?Int(8|16|32|64)?|Double|Float|CGFloat|Decimal)$/;

class Scan {
  readonly tokens: Token[];
  readonly #top: Decl[];
  readonly #doc: Decl;
  /** Token ranges the server pushes, so a change needs no rebuild. */
  readonly #data: [number, number][] = [];

  constructor(
    source: string,
    private readonly find: FindEnum,
  ) {
    this.tokens = lex(source);
    this.#top = declarations(this.tokens, 0, this.tokens.length);
    const docs = this.#top.filter((d) => d.kind === "struct" && d.inherits.includes("CaseDoc"));
    if (docs.length > 1) fail(this.tokens[docs[1]?.open ?? 0], "one CaseDoc per file");
    if (!docs[0]) throw new Error("no struct that is a CaseDoc");
    this.#doc = docs[0];
  }

  run(): Scanned {
    const props = this.#doc.inner.find((d) => d.kind === "struct" && d.name === "Props");
    if (!props) return fail(this.tokens[this.#doc.open], `${this.#doc.name} has no struct Props`);
    const all = this.#fields(props);
    const defaults = this.#defaults(props);
    const statics = fields(this.tokens, this.#doc, ["id", "variants"]);
    const id = statics.find((f) => f.name === "id");
    const list = statics.find((f) => f.name === "variants");
    const schema = JSON.stringify(this.#shape(props, []));
    return {
      ...(id ? { id: this.#id(id) } : {}),
      props: defaults,
      variants: list ? this.#variants(list, props) : {},
      types: all.map((f) => this.#prop(f)),
      schema,
      code: this.tokens
        .filter((t, i) => t.kind !== "comment" && !this.#data.some(([a, b]) => i >= a && i < b))
        .map(source)
        .join(" "),
    };
  }

  #id(f: Field): string {
    const t = this.tokens[f.from];
    if (t?.kind !== "string" || t.computed || f.to !== f.from + 1)
      return fail(t, "id must be a plain string");
    return t.text;
  }

  #fields(d: Decl): Field[] {
    const out = fields(this.tokens, d);
    for (const f of out) {
      if (f.from < f.to) this.#data.push([f.from, f.to]);
      if (f.constant && f.from < f.to) fail(f.at, `let ${f.name} = … is never decoded; use var`);
    }
    return out;
  }

  #defaults(d: Decl): Record<string, Json> {
    const out: Record<string, Json> = {};
    for (const f of this.#fields(d)) {
      if (f.from < f.to) out[f.name] = this.#whole(f, this.#type(f));
      else if (f.type?.optional && !f.constant) out[f.name] = null;
      else if (d.name === "Props") fail(f.at, `${f.name} needs a default`);
    }
    return out;
  }

  #whole(f: Field, type: Type): Json {
    const [v, end] = this.#value(f.from, type);
    if (end !== f.to) fail(this.tokens[end], `${f.name} is not a literal`);
    return v;
  }

  /** Swift infers the type of `var title = "Save"`; so do we. */
  #type(f: Field): Type {
    return f.type ?? this.#infer(f.from, f);
  }

  #infer(i: number, f: Field): Type {
    const t = this.tokens[i];
    const next = this.tokens[i + 1];
    const named = (name: string): Type => ({ name, args: [], optional: false });
    if (t?.kind === "string") return named("String");
    if (t?.text === "-") return this.#infer(i + 1, f);
    if (t?.kind === "number") return named(/^\d+$|^0[xob]/.test(t.text) ? "Int" : "Double");
    if (t?.text === "true" || t?.text === "false") return named("Bool");
    if (t?.text === "[" && next?.text !== "]" && next?.text !== ":") {
      const first = this.#infer(i + 1, f);
      const after = this.tokens[skip(this.tokens, i + 1)];
      const of = after?.text === ":" ? this.#infer(skip(this.tokens, i + 1) + 1, f) : undefined;
      return of ? { ...named("Dictionary"), args: [first, of] } : { ...named("Array"), args: [first] };
    }
    if (t?.kind === "name" && (next?.text === "." || next?.text === "(")) {
      // Style.primary, Button.Style.primary, Item(…)
      let end = i;
      while (this.tokens[end + 1]?.text === "." && this.tokens[end + 3]?.text === ".") end += 2;
      return named(this.tokens[end]?.text ?? "");
    }
    return fail(f.at, `give ${f.name} a type`);
  }

  #decl(kind: Decl["kind"], name: string): Decl | undefined {
    const props = this.#doc.inner.find((d) => d.name === "Props");
    return named([...(props?.inner ?? []), ...this.#doc.inner, ...this.#top], kind, name);
  }

  /** Case names and what they encode to. */
  #enum(name: string, at: Token | undefined): Enum | undefined {
    const here = this.#decl("enum", name);
    const there = here ? undefined : this.find(name);
    const tokens = there ?? this.tokens;
    const d = here ?? (there && named(declarations(there, 0, there.length), "enum", name));
    if (d && !d.inherits.includes("String")) return fail(at, `enum ${name} must be a String enum`);
    return d && cases(tokens, d);
  }

  #value(i: number, type: Type): [Json, number] {
    const t = this.tokens[i];
    const next = this.tokens[i + 1];
    if (!t) return fail(this.tokens.at(-1), "expected a value");
    if (t.kind === "string" && !t.computed) return [t.text, i + 1];
    if (t.kind === "number") return [Number(t.text), i + 1];
    if (t.text === "-" && next?.kind === "number") return [-Number(next.text), i + 2];
    if (t.text === "true" || t.text === "false") return [t.text === "true", i + 1];
    if (t.text === "nil") return [null, i + 1];
    if (t.text === "[") return this.#collection(i, type);
    if (t.kind === "name" || t.text === ".") {
      let end = i;
      let name = type.name;
      let last = t.kind === "name" ? t.text : "";
      if (t.kind === "name") end++;
      while (this.tokens[end]?.text === "." && this.tokens[end + 1]?.kind === "name") {
        if (last) name = last;
        last = this.tokens[end + 1]?.text ?? "";
        end += 2;
      }
      if (this.tokens[end]?.text === "(") return this.#struct(end, last === "init" ? name : last || name, t);
      if (last && end > i + 1) {
        if (this.#plain(name)) return fail(t, `${name}.${last} is not a literal`);
        const known = this.#enum(name, t);
        const raw = known ? known.get(last) : last;
        if (raw === undefined) return fail(t, `${name} has no case ${last}`);
        return [raw, end];
      }
    }
    return fail(t, `${t.text || "this"} is not a literal case can read`);
  }

  #collection(open: number, type: Type): [Json, number] {
    const list: Json[] = [];
    const record: Record<string, Json> = {};
    const [a = type, b] = type.args;
    const dict = type.name === "Dictionary";
    let i = open + 1;
    if (this.tokens[i]?.text === ":") i++;
    while (this.tokens[i] && this.tokens[i]?.text !== "]") {
      const [v, end] = this.#value(i, a);
      i = end;
      if (dict && b) {
        if (typeof v !== "string") fail(this.tokens[i - 1], "a dictionary's keys must be strings");
        [record[String(v)], i] = this.#value(i + 1, b);
      } else list.push(v);
      if (this.tokens[i]?.text === ",") i++;
      else if (this.tokens[i]?.text !== "]") fail(this.tokens[i], "expected , or ]");
    }
    return [dict ? record : list, i + 1];
  }

  /** `Item(title: "x")`: its defaults, and what is given. */
  #struct(open: number, name: string, at: Token): [Json, number] {
    const d = this.#decl("struct", name);
    if (!d) return fail(at, `${name} is not a struct in this file`);
    const [given, end] = this.#given(open, d);
    const out = { ...this.#defaults(d), ...given };
    const missing = this.#fields(d).find((f) => !(f.name in out));
    if (missing) fail(at, `${name} needs ${missing.name}`);
    return [out, end];
  }

  #given(open: number, d: Decl): [Record<string, Json>, number] {
    const out: Record<string, Json> = {};
    const all = this.#fields(d);
    let i = open + 1;
    while (this.tokens[i] && this.tokens[i]?.text !== ")") {
      const label = this.tokens[i];
      const f = all.find((x) => x.name === label?.text);
      if (!f || this.tokens[i + 1]?.text !== ":") return fail(label, `${d.name} has no ${label?.text}`);
      [out[f.name], i] = this.#value(i + 2, this.#type(f));
      if (this.tokens[i]?.text === ",") i++;
      else if (this.tokens[i]?.text !== ")") fail(this.tokens[i], `${f.name} is not a literal`);
    }
    return [out, i + 1];
  }

  #variants(f: Field, props: Decl): Record<string, Record<string, Json>> {
    const out: Record<string, Record<string, Json>> = {};
    if (this.tokens[f.from]?.text !== "[") fail(f.at, `write static let variants: [String: Props] = […]`);
    this.#data.push([f.from, f.to]);
    let i = f.from + 1;
    if (this.tokens[i]?.text === ":") i++;
    while (this.tokens[i] && this.tokens[i]?.text !== "]") {
      const name = this.tokens[i];
      if (name?.kind !== "string" || name.computed) return fail(name, "a variant's name must be a string");
      i += 2;
      // .init( or Props( or Props.init(
      while (this.tokens[i]?.text === "." || this.tokens[i]?.kind === "name") i++;
      if (this.tokens[i]?.text !== "(") return fail(this.tokens[i], `write "${name.text}": .init(…)`);
      [out[name.text], i] = this.#given(i, props);
      if (this.tokens[i]?.text === ",") i++;
      else if (this.tokens[i]?.text !== "]") fail(this.tokens[i], "expected , or ]");
    }
    return i + 1 === f.to ? out : fail(this.tokens[i + 1], "variants must be one literal");
  }

  #prop(f: Field): Prop {
    const type = this.#type(f);
    const accepts = this.#accepts(type, f.at);
    const text = f.from < f.to ? this.tokens.slice(f.from, f.to).map(source).join("") : undefined;
    return {
      name: f.name,
      // An enum by its values: they are what `casekit set` takes.
      type: accepts?.[0]?.startsWith('"') ? accepts.join(" | ") : show({ ...type, optional: false }),
      optional: type.optional,
      kind: "value",
      ...(accepts ? { accepts: type.optional ? [...accepts, "null"] : accepts } : {}),
      ...(text ? { default: text } : {}),
      ...(f.comment ? { description: f.comment } : {}),
      ...(f.deprecated === undefined ? {} : { deprecated: f.deprecated }),
    };
  }

  #plain(name: string): string | undefined {
    if (STRING.includes(name)) return "string";
    if (NUMBER.test(name)) return "number";
    return name === "Bool" ? "boolean" : undefined;
  }

  #accepts({ name }: Type, at: Token): string[] | undefined {
    const plain = this.#plain(name);
    if (plain) return [plain];
    if (name === "Array" || name === "Set") return ["array"];
    if (name === "Dictionary" || this.#decl("struct", name)) return ["object"];
    const known = this.#enum(name, at);
    return known && [...known.values()].map((v) => JSON.stringify(v)).sort();
  }

  /** Nested structs by their fields. */
  #shape(d: Decl, seen: string[]): Json {
    const type = (t: Type): Json => {
      const inner = this.#decl("struct", t.name);
      const named: Json = inner && !seen.includes(t.name) ? this.#shape(inner, [...seen, t.name]) : t.name;
      return [named, t.optional, ...t.args.map(type)];
    };
    return Object.fromEntries(
      this.#fields(d)
        .map((f) => [f.name, type(this.#type(f))] as const)
        .sort(([a], [b]) => (a < b ? -1 : 1)),
    );
  }
}

export function scan(text: string, find: FindEnum = () => undefined): Scanned {
  return new Scan(text, find).run();
}
