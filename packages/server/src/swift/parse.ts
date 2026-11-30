import type { Token } from "./lex";

export type Decl = {
  kind: "struct" | "enum" | "other";
  name: string;
  inherits: string[];
  /** Its braces. */
  open: number;
  close: number;
  inner: Decl[];
};
/** `[Int]?` is Array of Int, optional. */
export type Type = { name: string; args: Type[]; optional: boolean };
export type Field = {
  name: string;
  at: Token;
  constant: boolean;
  type?: Type;
  /** The default's tokens; empty when there is none. */
  from: number;
  to: number;
  comment?: string;
  deprecated?: string;
};

const KINDS = ["struct", "enum", "class", "extension", "actor", "protocol"];
const CLOSE: Record<string, string> = { "(": ")", "[": "]", "{": "}" };
const MODIFIERS = ["public", "internal", "fileprivate", "private", "package", "open", "nonisolated"];

/** For the caller to put a file in front of. */
export class SwiftError extends Error {
  constructor(
    message: string,
    readonly line: number,
  ) {
    super(message);
  }
}

export function fail(at: Token | undefined, message: string): never {
  throw new SwiftError(message, at?.line ?? 1);
}

/** The token after this one, or after the brackets it opens. */
export function skip(tokens: Token[], i: number): number {
  const close = tokens[i]?.kind === "op" ? CLOSE[tokens[i]?.text ?? ""] : undefined;
  if (!close) return i + 1;
  let n = i + 1;
  while (n < tokens.length && !is(tokens[n], close)) n = skip(tokens, n);
  return n + 1;
}

const is = (t: Token | undefined, text: string) => t?.kind === "op" && t.text === text;
const word = (t: Token | undefined, text: string) => t?.kind === "name" && t.text === text;

/** Types declared between two tokens, and those inside them. */
export function declarations(tokens: Token[], from: number, to: number): Decl[] {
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

export function readType(tokens: Token[], i: number): [Type, number] {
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
export function fields(tokens: Token[], d: Decl, names?: string[]): Field[] {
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

/** The first of that name, outermost first. */
export function named(ds: Decl[], kind: Decl["kind"], name: string): Decl | undefined {
  const here = ds.find((d) => d.kind === kind && d.name === name);
  return here ?? ds.map((d) => named(d.inner, kind, name)).find(Boolean);
}

/** Case names and what they encode to. */
export type Enum = Map<string, string>;

export function cases(tokens: Token[], d: Decl): Enum {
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

/** A token as it was written, whatever its spelling. */
export const source = (t: Token): string => (t.kind === "string" ? JSON.stringify(t.text) : t.text);

export function show({ name, args, optional }: Type): string {
  const [a, b] = args.map(show);
  const text = name === "Array" ? `[${a}]` : name === "Dictionary" ? `[${a}: ${b}]` : name;
  return text + (optional ? "?" : "");
}
