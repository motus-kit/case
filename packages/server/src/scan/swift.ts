// How Swift writes a doc.
import type { Token } from "./lex";
import { type Decl, type Enum, type Field, fail, type Grammar, is, skip, type Type, word } from "./parse";

const KINDS = ["struct", "enum", "class", "extension", "actor", "protocol"];
const MODIFIERS = ["public", "internal", "fileprivate", "private", "package", "open", "nonisolated"];

/** Types declared between two tokens, and those inside them. */
function declarations(tokens: Token[], from: number, to: number): Decl[] {
  const out: Decl[] = [];
  for (let i = from; i < to; i = skip(tokens, i)) {
    const t = tokens[i];
    if (t?.kind !== "name" || !KINDS.includes(t.text) || tokens[i + 1]?.kind !== "name") continue;
    if (word(tokens[i + 1], "func") || word(tokens[i + 1], "var")) continue;
    const name = tokens[i + 1]?.text ?? "";
    const inherits: string[] = [];
    let open = i + 2;
    for (; open < to && !is(tokens[open], "{"); open++)
      if (tokens[open]?.kind === "name") inherits.push(tokens[open]?.text ?? "");
    const close = skip(tokens, open) - 1;
    const kind = t.text === "struct" || t.text === "enum" ? t.text : "other";
    out.push({ kind, name, inherits, open, close, inner: declarations(tokens, open + 1, close) });
    i = open;
  }
  return out;
}

function readType(tokens: Token[], i: number): [Type, number] {
  let type: Type;
  let end: number;
  if (is(tokens[i], "[")) {
    const [a, after] = readType(tokens, i + 1);
    if (is(tokens[after], ":")) {
      const [b, last] = readType(tokens, after + 1);
      type = { name: "Dictionary", args: [a, b], optional: false };
      end = last + 1;
    } else {
      type = { name: "Array", args: [a], optional: false };
      end = after + 1;
    }
  } else {
    if (tokens[i]?.kind !== "name") fail(tokens[i], "not a type case can read");
    end = i + 1;
    while (is(tokens[end], ".") && tokens[end + 1]?.kind === "name") end += 2;
    type = { name: tokens[end - 1]?.text ?? "", args: [], optional: false };
    if (is(tokens[end], "<")) {
      do {
        const [a, after] = readType(tokens, end + 1);
        type.args.push(a);
        end = after;
      } while (is(tokens[end], ","));
      end++;
    }
    const inner = type.args[0];
    if (type.name === "Optional" && inner) type = { ...inner, optional: true };
  }
  if (is(tokens[end], "?")) return [{ ...type, optional: true }, end + 1];
  return [type, end];
}

/** Where a value ends: at the line's end, unless it goes on. */
function valueEnd(tokens: Token[], from: number, to: number): number {
  let i = from;
  while (i < to) {
    const next = skip(tokens, i);
    const t = tokens[next];
    const last = tokens[next - 1];
    if (next >= to || !t || is(t, ";")) return next;
    const goesOn = t.kind === "op" && !["@", "#"].includes(t.text) && !is(t, "}");
    const open = last?.kind === "op" && !["]", ")", "}"].includes(last.text);
    if (t.line !== (last?.line ?? t.line) && !goesOn && !open) return next;
    if (t.kind === "comment") return next;
    if (is(t, ",")) return next;
    i = next;
  }
  return to;
}

/** `@available(*, deprecated, message: "…")` */
function deprecation(tokens: Token[], i: number): string | undefined {
  const inside = tokens.slice(i, skip(tokens, i + 2));
  if (!word(tokens[i + 1], "available") || !inside.some((t) => word(t, "deprecated"))) return undefined;
  const message = inside.findIndex((t) => word(t, "message"));
  return message < 0 ? "" : (inside[message + 2]?.text ?? "");
}

/** The stored properties of a type; with names, the static ones so named. */
function fields(tokens: Token[], d: Decl, names?: string[]): Field[] {
  const out: Field[] = [];
  let comment: string[] = [];
  let deprecated: string | undefined;
  let isStatic = false;
  const mine = (t: Token | undefined, own: boolean) => (names ? own && names.includes(t?.text ?? "") : !own);
  let i = d.open + 1;
  while (i < d.close) {
    const t = tokens[i] as Token;
    if (t.kind === "comment") {
      comment.push(t.text);
      i++;
    } else if (is(t, "@")) {
      deprecated ??= deprecation(tokens, i);
      i = is(tokens[i + 2], "(") ? skip(tokens, i + 2) : i + 2;
    } else if (word(t, "static")) {
      isStatic = true;
      i++;
    } else if (MODIFIERS.includes(t.text)) {
      i = is(tokens[i + 1], "(") ? skip(tokens, i + 1) : i + 1;
    } else if ((word(t, "var") || word(t, "let")) && mine(tokens[i + 1], isStatic)) {
      const [f, end] = field(tokens, i, d.close);
      const note = comment.join("\n").trim();
      const more = {
        ...(note ? { comment: note } : {}),
        ...(deprecated === undefined ? {} : { deprecated }),
      };
      if (f) out.push({ ...f, ...more });
      [i, comment, deprecated, isStatic] = [end, [], undefined, false];
    } else {
      if (!names && word(t, "init")) fail(t, `${d.name} must not have an init; case writes it as data`);
      if (!names && word(t, "CodingKeys")) fail(t, `${d.name} must not have CodingKeys`);
      i = skip(tokens, i);
      [comment, deprecated, isStatic] = [[], undefined, false];
    }
  }
  return out;
}

/** Undefined for a computed property. */
function field(tokens: Token[], i: number, to: number): [Field | undefined, number] {
  const at = tokens[i + 1] as Token;
  let type: Type | undefined;
  let end = i + 2;
  if (is(tokens[end], ":")) [type, end] = readType(tokens, end + 1);
  const f = { name: at.text, at, constant: word(tokens[i], "let"), ...(type ? { type } : {}) };
  if (is(tokens[end], "=")) {
    const last = valueEnd(tokens, end + 1, to);
    if (is(tokens[last], ",")) fail(at, "one property per var");
    return [{ ...f, from: end + 1, to: last }, last];
  }
  if (is(tokens[end], "{")) {
    if (f.name === "variants" || f.name === "id") fail(at, `write static let ${f.name} = …`);
    return [undefined, skip(tokens, end)];
  }
  return [{ ...f, from: end, to: end }, end];
}

function cases(tokens: Token[], d: Decl): Enum {
  const out: Enum = new Map();
  for (let i = d.open + 1; i < d.close; i = skip(tokens, i)) {
    if (tokens[i]?.text !== "case") continue;
    for (;;) {
      const name = tokens[i + 1]?.text ?? "";
      const raw = tokens[i + 2]?.text === "=" ? tokens[i + 3] : undefined;
      out.set(name, raw?.kind === "string" ? raw.text : name);
      i += raw ? 3 : 1;
      if (tokens[i + 1]?.text !== ",") break;
      i++;
    }
  }
  return out;
}

function show({ name, args, optional }: Type): string {
  const [a, b] = args.map(show);
  const text = name === "Array" ? `[${a}]` : name === "Dictionary" ? `[${a}: ${b}]` : name;
  return text + (optional ? "?" : "");
}

/** The type of `var title = "Save"`, as Swift infers it. */
function infer(tokens: Token[], i: number, f: Field): Type {
  const t = tokens[i];
  const next = tokens[i + 1];
  const named = (name: string): Type => ({ name, args: [], optional: false });
  if (t?.kind === "string") return named("String");
  if (t?.text === "-") return infer(tokens, i + 1, f);
  if (t?.kind === "number") return named(/^\d+$|^0[xob]/.test(t.text) ? "Int" : "Double");
  if (t?.text === "true" || t?.text === "false") return named("Bool");
  if (t?.text === "[" && next?.text !== "]" && next?.text !== ":") {
    const first = infer(tokens, i + 1, f);
    const after = tokens[skip(tokens, i + 1)];
    const of = after?.text === ":" ? infer(tokens, skip(tokens, i + 1) + 1, f) : undefined;
    return of ? { ...named("Dictionary"), args: [first, of] } : { ...named("Array"), args: [first] };
  }
  if (t?.kind === "name" && (next?.text === "." || next?.text === "(")) {
    // Style.primary, Button.Style.primary, Item(…)
    let end = i;
    while (tokens[end + 1]?.text === "." && tokens[end + 3]?.text === ".") end += 2;
    return named(tokens[end]?.text ?? "");
  }
  return fail(f.at, `give ${f.name} a type`);
}

export const swift: Grammar = {
  language: "swift",
  doc: "struct that is a CaseDoc",
  data: "struct",
  null: "nil",
  string: ["String", "Substring", "Character", "URL", "UUID"],
  number: /^(U?Int(8|16|32|64)?|Double|Float|CGFloat|Decimal)$/,
  list: ["Array", "Set"],
  map: "Dictionary",
  is: ":",
  to: ":",
  close: "]",
  declarations,
  isDoc: (d) => d.kind === "struct" && d.inherits.includes("CaseDoc"),
  fields,
  statics: (tokens, d) => fields(tokens, d, ["id", "variants"]),
  infer,
  cases,
  show,
  opens: (tokens, i) => (is(tokens[i], "[") ? i : undefined),
  variants: "static let variants: [String: Props] = […]",
  badEnum: (d) => (d.inherits.includes("String") ? undefined : `enum ${d.name} must be a String enum`),
  positional: false,
};
