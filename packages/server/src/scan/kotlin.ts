// How Kotlin writes a doc.
import type { Token } from "./lex";
import { type Decl, type Enum, type Field, fail, type Grammar, is, skip, type Type, word } from "./parse";

const LISTS = ["List", "Collection", "Iterable", "Set"];
const LIST = /^(list|set)Of$|^mapOf$|^empty(List|Set|Map)$/;

/** Past `@Name`, `@param:Name`, `@Name(…)`: where it ends and its name's place. */
function annotation(tokens: Token[], i: number): [number, number] {
  let name = i + 1;
  while ((is(tokens[name + 1], ":") || is(tokens[name + 1], ".")) && tokens[name + 2]?.kind === "name")
    name += 2;
  return [is(tokens[name + 1], "(") ? skip(tokens, name + 1) : name + 1, name];
}

function declarations(tokens: Token[], from: number, to: number): Decl[] {
  const out: Decl[] = [];
  let marks: string[] = [];
  let words: string[] = [];
  let i = from;
  while (i < to) {
    const t = tokens[i];
    if (is(t, "@")) {
      const [end, name] = annotation(tokens, i);
      marks.push(tokens[name]?.text ?? "");
      i = end;
      continue;
    }
    const type = t?.kind === "name" && ["class", "object", "interface"].includes(t.text);
    const name = tokens[i + 1];
    if (!type || name?.kind !== "name" || is(tokens[i - 1], ":")) {
      if (t?.kind === "name") words.push(t.text);
      else if (t?.kind !== "comment") [marks, words] = [[], []];
      i = skip(tokens, i);
      continue;
    }
    const d = declaration(tokens, i, to, words);
    out.push({ ...d.decl, inherits: marks });
    [marks, words, i] = [[], [], d.end];
  }
  return out;
}

function declaration(tokens: Token[], i: number, to: number, words: string[]) {
  const name = tokens[i + 1]?.text ?? "";
  let at = i + 2;
  if (is(tokens[at], "<")) at = pastTypes(tokens, at) ?? at;
  const params = is(tokens[at], "(") ? at : undefined;
  if (params !== undefined) at = skip(tokens, at);
  // Supertypes, up to the body if there is one.
  if (is(tokens[at], ":"))
    do {
      at = readType(tokens, at + 1)[1];
      if (is(tokens[at], "(")) at = skip(tokens, at);
    } while (is(tokens[at], ","));
  const body = at < to && is(tokens[at], "{") ? at : undefined;
  const end = body === undefined ? at : skip(tokens, body);
  const inner = body === undefined ? [] : declarations(tokens, body + 1, end - 1);
  const kind: Decl["kind"] = words.includes("enum") ? "enum" : words.includes("data") ? "struct" : "other";
  const open = kind === "struct" ? (params ?? i) : (body ?? i);
  return { decl: { kind, name, open, close: skip(tokens, open) - 1, inner }, end };
}

/** Past `<A, B<C>>`, if that is what it is. */
function pastTypes(tokens: Token[], i: number): number | undefined {
  try {
    let end = i;
    do end = readType(tokens, end + 1)[1];
    while (is(tokens[end], ","));
    return is(tokens[end], ">") ? end + 1 : undefined;
  } catch {
    return undefined;
  }
}

function readType(tokens: Token[], i: number): [Type, number] {
  if (tokens[i]?.kind !== "name") return fail(tokens[i], "not a type case can read");
  let end = i + 1;
  while (is(tokens[end], ".") && tokens[end + 1]?.kind === "name") end += 2;
  const type: Type = { name: tokens[end - 1]?.text ?? "", args: [], optional: false };
  if (is(tokens[end], "<")) {
    do {
      const [a, after] = readType(tokens, end + 1);
      type.args.push(a);
      end = after;
    } while (is(tokens[end], ","));
    end++;
  }
  return is(tokens[end], "?") ? [{ ...type, optional: true }, end + 1] : [type, end];
}

/** What a data class's constructor takes. */
function fields(tokens: Token[], d: Decl): Field[] {
  const out: Field[] = [];
  let comment: string[] = [];
  let deprecated: string | undefined;
  let i = d.open + 1;
  while (i < d.close) {
    const t = tokens[i] as Token;
    if (t.kind === "comment") comment.push(t.text);
    if (is(t, "@")) {
      const [end, name] = annotation(tokens, i);
      if (word(tokens[name], "Deprecated"))
        deprecated = tokens.slice(name, end).find((x) => x.kind === "string")?.text ?? "";
      i = end;
      continue;
    }
    if (!word(t, "val") && !word(t, "var")) {
      i++;
      continue;
    }
    const at = tokens[i + 1] as Token;
    if (!is(tokens[i + 2], ":")) fail(at, `give ${at.text} a type`);
    const [type, end] = readType(tokens, i + 3);
    const from = is(tokens[end], "=") ? end + 1 : end;
    let to = from;
    while (to < d.close && !is(tokens[to], ",") && tokens[to]?.kind !== "comment") to = past(tokens, to);
    const note = comment.join("\n").trim();
    out.push({
      ...{ name: at.text, at, constant: false, type, from, to },
      ...(note ? { comment: note } : {}),
      ...(deprecated === undefined ? {} : { deprecated }),
    });
    [i, comment, deprecated] = [to, [], undefined];
  }
  return out;
}

/** The token after this one, its type arguments or its brackets. */
const past = (tokens: Token[], i: number): number =>
  (is(tokens[i], "<") ? pastTypes(tokens, i) : undefined) ?? skip(tokens, i);

/** `val id = "x"` and `val variants = mapOf(…)` in the doc's object. */
function statics(tokens: Token[], d: Decl): Field[] {
  const out: Field[] = [];
  for (let i = d.open + 1; i < d.close; i = skip(tokens, i)) {
    const at = tokens[i + 1];
    if (!word(tokens[i], "val") || !at || !["id", "variants"].includes(at.text)) continue;
    let from = i + 2;
    if (is(tokens[from], ":")) from = readType(tokens, from + 1)[1];
    if (!is(tokens[from], "=")) fail(at, `write val ${at.text} = …`);
    let to = opens(tokens, ++from);
    to = to === undefined ? from + 1 : skip(tokens, to);
    const next = tokens[to];
    const goesOn = next?.kind === "op" && !["}", "@", ";"].includes(next.text);
    if (goesOn || (to < d.close && next?.line === tokens[to - 1]?.line && !is(next, ";")))
      fail(at, `${at.text} must be one literal`);
    out.push({ name: at.text, at, constant: true, from, to });
    i = to - 1;
  }
  return out;
}

/** Entries as Swift and TypeScript spell them, so one doc id can share props: `PRIMARY` and `Primary` are `primary`. */
export const entry = (name: string): string =>
  (/[a-z]/.test(name)
    ? name
    : name.toLowerCase().replace(/_(.)/g, (_, c: string) => c.toUpperCase())
  ).replace(/^./, (c) => c.toLowerCase());

function cases(tokens: Token[], d: Decl): Enum {
  const out: Enum = new Map();
  for (let i = d.open + 1; i < d.close && !is(tokens[i], ";"); ) {
    const t = tokens[i];
    if (is(t, "@")) {
      [i] = annotation(tokens, i);
      continue;
    }
    if (t?.kind === "name") out.set(t.text, entry(t.text));
    // Past its arguments and body.
    i = skip(tokens, i);
  }
  return out;
}

/** The bracket of `listOf(…)`, `mapOf<A, B>(…)`. */
function opens(tokens: Token[], i: number): number | undefined {
  if (tokens[i]?.kind !== "name" || !LIST.test(tokens[i]?.text ?? "")) return undefined;
  const open = is(tokens[i + 1], "<") ? pastTypes(tokens, i + 1) : i + 1;
  return open !== undefined && is(tokens[open], "(") ? open : undefined;
}

function show({ name, args, optional }: Type): string {
  return name + (args.length ? `<${args.map(show).join(", ")}>` : "") + (optional ? "?" : "");
}

export const kotlin: Grammar = {
  language: "kotlin",
  doc: "@CaseDoc object",
  data: "data class",
  null: "null",
  string: ["String", "Char", "CharSequence"],
  number: /^(U?(Int|Long|Short|Byte)|Float|Double)$/,
  list: LISTS,
  map: "Map",
  is: "=",
  to: "to",
  close: ")",
  declarations,
  isDoc: (d) => d.inherits.includes("CaseDoc"),
  fields,
  statics,
  cases,
  raw: entry,
  show,
  opens,
  variants: "val variants = mapOf(…)",
  badEnum: () => undefined,
  positional: true,
};
