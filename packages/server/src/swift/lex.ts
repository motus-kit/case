// Just enough of Swift's grammar to walk a file without misreading a string or a comment.
export type Token = {
  kind: "name" | "number" | "string" | "comment" | "op";
  /** A string's value, a comment's text, otherwise the source. */
  text: string;
  line: number;
  /** A string with \(…) in it: not a literal. */
  computed?: boolean;
};

const SPACE = /\s+|\/\/(?!\/)[^\n]*/y;
const COMMENT = /\/\/\/([^\n]*)/y;
const NAME = /`?[\p{L}_$][\p{L}\p{N}_$]*`?/uy;
const NUMBER = /0[xob][0-9a-fA-F_]+|\d[\d_]*(\.\d[\d_]*)?([eE][+-]?\d+)?/y;
const QUOTE = /(#*)("""|")/y;
const ESCAPES: Record<string, string> = { n: "\n", t: "\t", r: "\r", "0": "\0" };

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

export function lex(s: string): Token[] {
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
    const space = match(SPACE);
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
    const comment = match(COMMENT);
    const quote = match(QUOTE);
    const name = match(NAME);
    const number = match(NUMBER);
    if (comment) push("comment", (comment[1] ?? "").trim(), i + comment[0].length);
    else if (quote) {
      const r = readString(s, i, quote[1] ?? "", quote[2] ?? "");
      push("string", r.value, r.end, r.computed);
    } else if (name) push("name", name[0].replaceAll("`", ""), i + name[0].length);
    else if (number) push("number", number[0].replaceAll("_", ""), i + number[0].length);
    else if (s.startsWith("->", i)) push("op", "->", i + 2);
    else push("op", s[i] ?? "", i + 1);
  }
  return out;
}
