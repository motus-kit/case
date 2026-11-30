// Just enough of Swift's and Kotlin's grammar to walk a file without misreading a string or a comment.
export type Token = {
  kind: "name" | "number" | "string" | "comment" | "op";
  /** A string's value, a comment's text, otherwise the source. */
  text: string;
  line: number;
  /** A string with code in it: not a literal. */
  computed?: boolean;
};

const SPACE = /\s+|\/\/(?!\/)[^\n]*/y;
const KOTLIN_SPACE = /\s+|\/\/[^\n]*/y;
const COMMENT = /\/\/\/([^\n]*)/y;
const NAME = /`?[\p{L}_$][\p{L}\p{N}_$]*`?/uy;
// Kotlin's end in their type: 1.5f, 2L.
const NUMBER = /0[xob][0-9a-fA-F_]+[uUL]*|\d[\d_]*(\.\d[\d_]*)?([eE][+-]?\d+)?[fFuUL]*/y;
const QUOTE = /(#*)("""|")/y;
const KOTLIN_QUOTE = /["']/y;
const ESCAPES: Record<string, string> = { n: "\n", t: "\t", r: "\r", "0": "\0" };
const KOTLIN: Record<string, string> = { n: "\n", t: "\t", r: "\r", b: "\b" };

/** Where `\(…)` ends, past strings and parentheses inside it. */
function pastCode(s: string, from: number): number {
  let depth = 1;
  let i = from;
  while (i < s.length && depth) {
    if (s[i] === '"') {
      i = readString(s, i, "", s.startsWith('"""', i) ? '"""' : '"').end;
      continue;
    }
    if (s[i] === "(") depth++;
    if (s[i] === ")") depth--;
    i++;
  }
  return i;
}

function readString(s: string, start: number, hashes: string, quote: string) {
  const close = quote + hashes;
  const esc = `\\${hashes}`;
  let computed = false;
  const from = start + hashes.length + quote.length;
  let i = from;
  while (i < s.length && !s.startsWith(close, i)) {
    if (!s.startsWith(esc, i)) {
      i++;
      continue;
    }
    i += esc.length + 1;
    // Interpolation, or a line joined to the next: not a literal.
    if (s[i - 1] === "(" || s[i - 1] === "\n") computed = true;
    if (s[i - 1] === "(") i = pastCode(s, i);
  }
  const raw = s.slice(from, i);
  const value = (quote.length === 3 ? dedent(raw) : raw).replace(
    new RegExp(`\\\\${hashes}(?:u\\{([0-9a-fA-F]+)\\}|(.))`, "g"),
    (_, code, c) => (code ? String.fromCodePoint(Number.parseInt(code, 16)) : (ESCAPES[c] ?? c)),
  );
  return { value: computed ? raw : value, computed, end: i + close.length };
}

/** A multi-line string starts and ends at its quotes' lines, indented as its last line is. */
function dedent(text: string): string {
  const lines = text.split("\n").slice(1);
  const indent = lines.pop() ?? "";
  return lines.map((l) => (l.startsWith(indent) ? l.slice(indent.length) : l.trimStart())).join("\n");
}

/** `"`, `"""` or `'`. Raw ones know no escapes. Code is `$name` and `${…}`. */
function readKotlin(s: string, start: number) {
  const quote = s.startsWith('"""', start) ? '"""' : (s[start] ?? "");
  const raw = quote.length === 3;
  let computed = false;
  let i = start + quote.length;
  const from = i;
  while (i < s.length && !s.startsWith(quote, i)) {
    if (!raw && s[i] === "\\") i += 2;
    else if (s.startsWith("${", i)) {
      computed = true;
      i = pastBraces(s, i + 2);
    } else {
      if (s[i] === "$" && /[\p{L}_`]/u.test(s[i + 1] ?? "")) computed = true;
      i++;
    }
  }
  const text = s.slice(from, i);
  // A raw string may end in quotes of its own.
  let end = i + quote.length;
  let more = "";
  for (; raw && s[end] === '"'; end++) more += '"';
  const value = raw
    ? text + more
    : text.replace(/\\(?:u([0-9a-fA-F]{4})|(.))/g, (_, code, c) =>
        code ? String.fromCharCode(Number.parseInt(code, 16)) : (KOTLIN[c] ?? c),
      );
  return { value, computed, end };
}

function pastBraces(s: string, from: number): number {
  let depth = 1;
  let i = from;
  while (i < s.length && depth) {
    if (s[i] === '"') {
      i = readKotlin(s, i).end;
      continue;
    }
    if (s[i] === "{") depth++;
    if (s[i] === "}") depth--;
    i++;
  }
  return i;
}

/** Comments in `/* *\/` nest. */
function pastBlock(s: string, from: number): number {
  let depth = 0;
  let i = from;
  do {
    if (s.startsWith("/*", i)) depth++;
    else if (s.startsWith("*/", i)) depth--;
    else {
      i++;
      continue;
    }
    i += 2;
  } while (depth && i < s.length);
  return i;
}

export type Language = "swift" | "kotlin";

export function lex(s: string, language: Language): Token[] {
  const kotlin = language === "kotlin";
  const out: Token[] = [];
  let i = 0;
  let line = 1;
  const match = (re: RegExp) => {
    re.lastIndex = i;
    return re.exec(s);
  };
  const advance = (end: number) => {
    for (; i < end; i++) if (s[i] === "\n") line++;
  };
  const push = (kind: Token["kind"], text: string, end: number, computed = false) => {
    out.push({ kind, text, line, ...(computed ? { computed } : {}) });
    advance(end);
  };
  while (i < s.length) {
    const space = match(kotlin ? KOTLIN_SPACE : SPACE);
    if (space) {
      advance(i + space[0].length);
      continue;
    }
    if (s.startsWith("/*", i)) {
      const end = pastBlock(s, i);
      const text = s.slice(i + 3, end - 2).replace(/^\s*\* ?/gm, "");
      if (s.startsWith("/**", i)) push("comment", text.trim(), end);
      else advance(end);
      continue;
    }
    const comment = kotlin ? null : match(COMMENT);
    const quote = match(kotlin ? KOTLIN_QUOTE : QUOTE);
    const name = match(NAME);
    const number = match(NUMBER);
    if (comment) push("comment", (comment[1] ?? "").trim(), i + comment[0].length);
    else if (quote) {
      const r = kotlin ? readKotlin(s, i) : readString(s, i, quote[1] ?? "", quote[2] ?? "");
      push("string", r.value, r.end, r.computed);
    } else if (name) push("name", name[0].replaceAll("`", ""), i + name[0].length);
    else if (number) push("number", number[0].replaceAll("_", ""), i + number[0].length);
    else if (s.startsWith("->", i)) push("op", "->", i + 2);
    else push("op", s[i] ?? "", i + 1);
  }
  return out;
}
