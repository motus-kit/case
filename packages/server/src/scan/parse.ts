// What both grammars share.
import type { Json } from "@motus-kit/case";
import type { Prop } from "../props";
import type { Language, Token } from "./lex";

export type Decl = {
  /** A Kotlin data class is a struct. */
  kind: "struct" | "enum" | "other";
  name: string;
  /** What it inherits; in Kotlin, its annotations. */
  inherits: string[];
  /** The brackets its fields or cases are in. */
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

export type Grammar = {
  language: Language;
  /** What the doc is and what its data types are, as errors name them. */
  doc: string;
  data: string;
  null: string;
  string: string[];
  number: RegExp;
  list: string[];
  map: string;
  /** Between a name and its value in a call, and between a key and its value. */
  is: string;
  to: string;
  /** Ends a list. */
  close: string;
  declarations(tokens: Token[], from: number, to: number): Decl[];
  /** The doc, by what it inherits or is marked with. */
  isDoc(d: Decl): boolean;
  /** The stored properties of a data type. */
  fields(tokens: Token[], d: Decl): Field[];
  /** The doc's `id` and `variants`. */
  statics(tokens: Token[], d: Decl): Field[];
  /** The type a default has where none is written. */
  infer?(tokens: Token[], i: number, f: Field): Type;
  cases(tokens: Token[], d: Decl): Enum;
  /** What a case of an enum that can't be found encodes to. */
  raw?(name: string): string;
  show(t: Type): string;
  /** The bracket a list or map opens, if one starts here. */
  opens(tokens: Token[], i: number): number | undefined;
  variants: string;
  /** Why an enum can't be a prop. */
  badEnum(d: Decl): string | undefined;
  /** Call arguments may have no names, an imported case no type. Nullable props need a default. */
  positional: boolean;
};

const CLOSE: Record<string, string> = { "(": ")", "[": "]", "{": "}" };

/** For the caller to put a file in front of. */
export class ScanError extends Error {
  constructor(
    message: string,
    readonly line: number,
  ) {
    super(message);
  }
}

export function fail(at: Token | undefined, message: string): never {
  throw new ScanError(message, at?.line ?? 1);
}

/** The token after this one, or after the brackets it opens. */
export function skip(tokens: Token[], i: number): number {
  const close = tokens[i]?.kind === "op" ? CLOSE[tokens[i]?.text ?? ""] : undefined;
  if (!close) return i + 1;
  let n = i + 1;
  while (n < tokens.length && !is(tokens[n], close)) n = skip(tokens, n);
  return n + 1;
}

export const is = (t: Token | undefined, text: string) => t?.kind === "op" && t.text === text;
export const word = (t: Token | undefined, text: string) => t?.kind === "name" && t.text === text;

/** The first of that name, outermost first. */
export function named(ds: Decl[], kind: Decl["kind"], name: string): Decl | undefined {
  const here = ds.find((d) => d.kind === kind && d.name === name);
  return here ?? ds.map((d) => named(d.inner, kind, name)).find(Boolean);
}

/** Case names and what they encode to. */
export type Enum = Map<string, string>;

/** A token as it was written, whatever its spelling. */
export const source = (t: Token): string => (t.kind === "string" ? JSON.stringify(t.text) : t.text);
