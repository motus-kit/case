// Just enough of TSX to find where an expression ends, past strings, comments, brackets and JSX.

const OPEN = "([{";
const CLOSE = ")]}";
const NAME = /[\w$]/;

/** Where a quoted string, template or comment that starts at `at` ends; `at` itself when none does. */
function skip(s: string, at: number): number {
  const c = s[at];
  if (c === "/" && s[at + 1] === "/") {
    const end = s.indexOf("\n", at);
    return end < 0 ? s.length : end;
  }
  if (c === "/" && s[at + 1] === "*") {
    const end = s.indexOf("*/", at + 2);
    return end < 0 ? s.length : end + 2;
  }
  if (c === '"' || c === "'") {
    for (let i = at + 1; i < s.length; i++) {
      if (s[i] === "\\") i++;
      else if (s[i] === c || s[i] === "\n") return i + 1;
    }
    return s.length;
  }
  if (c === "`") {
    for (let i = at + 1; i < s.length; i++) {
      if (s[i] === "\\") i++;
      else if (s[i] === "`") return i + 1;
      else if (s.startsWith("${", i)) i = exprEnd(s, i + 2);
    }
    return s.length;
  }
  return at;
}

/** A `<` here starts JSX, not a comparison: what comes before it can't end a value. */
function jsxAt(s: string, at: number): boolean {
  const before = s.slice(0, at).trimEnd();
  const c = before.at(-1);
  if (c === undefined || "(,=:?[{!&|>".includes(c)) return true;
  return /\b(return|default)$/.test(before);
}

/** Where the JSX element that starts at `at` (on its `<`) ends. */
export function jsxEnd(s: string, at: number): number {
  let i = at + 1;
  // The tag: its name, then attributes, until `/>` or `>`.
  for (;;) {
    if (i >= s.length) return s.length;
    if (s.startsWith("/>", i)) return i + 2;
    const c = s[i] ?? "";
    if (c === ">") break;
    if (c === "{") i = exprEnd(s, i + 1) + 1;
    else if (c === '"' || c === "'") i = s.indexOf(c, i + 1) + 1 || s.length;
    else i++;
  }
  // Its children, until its own closing tag; a fragment's `<>` has `</>`.
  for (i++; i < s.length; ) {
    if (s.startsWith("</", i)) return s.indexOf(">", i) + 1 || s.length;
    const c = s[i];
    if (c === "<") i = jsxEnd(s, i);
    else if (c === "{") i = exprEnd(s, i + 1) + 1;
    else i++;
  }
  return s.length;
}

/** Where the expression that starts at `at` ends: at a `,` `;` or closing bracket of its own level. */
export function exprEnd(s: string, at: number): number {
  let depth = 0;
  for (let i = at; i < s.length; ) {
    const c = s[i] ?? "";
    const past = skip(s, i);
    if (past !== i) {
      i = past;
      continue;
    }
    if (c === "<" && jsxAt(s, i) && (s[i + 1] === ">" || NAME.test(s[i + 1] ?? ""))) {
      i = jsxEnd(s, i);
      continue;
    }
    if (OPEN.includes(c)) depth++;
    else if (CLOSE.includes(c) && depth-- === 0) return i;
    else if ((c === "," || c === ";") && depth === 0) return i;
    i++;
  }
  return s.length;
}

/** Lines after the first lose the indent they share, so code lifted out of a file reads as written. */
export function dedent(code: string): string {
  const [first = "", ...rest] = code.trim().split("\n");
  const indents = rest.filter((l) => l.trim()).map((l) => /^ */.exec(l)?.[0].length ?? 0);
  const cut = Math.min(...indents);
  return [first, ...rest.map((l) => l.slice(Number.isFinite(cut) ? cut : 0))].join("\n");
}

/** Every line after the first moved right by `by`. */
export const indent = (code: string, by: string): string => code.replaceAll("\n", `\n${by}`);

/** The `key: value` entries of the object literal whose `{` is at `at`. */
function entries(s: string, at: number): [string, string][] {
  const out: [string, string][] = [];
  let i = at + 1;
  while (i < s.length) {
    while (/\s/.test(s[i] ?? "")) i++;
    if (s[i] === "/" && skip(s, i) !== i) {
      i = skip(s, i);
      continue;
    }
    if (s[i] === "}" || i >= s.length) break;
    const key = /^(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([\w$]+))\s*:\s*/.exec(s.slice(i));
    const end = exprEnd(s, key ? i + key[0].length : i);
    if (key) out.push([key[1] ?? key[2] ?? key[3] ?? "", s.slice(i + key[0].length, end).trim()]);
    i = s[end] === "," ? end + 1 : end;
  }
  return out;
}

/** The JSX a fill returns, from its source: `() => <X />` or `() => (…)`. Undefined for a block body. */
function body(fn: string): string | undefined {
  const arrow = /^(?:async\s*)?\(\s*\)\s*=>\s*/.exec(fn);
  if (!arrow) return undefined;
  const rest = fn.slice(arrow[0].length);
  if (rest.startsWith("{")) return undefined;
  const whole = rest.startsWith("(") && exprEnd(rest, 1) === rest.length - 1;
  return dedent(whole ? rest.slice(1, -1) : rest);
}

/** Each slot's fills as written in a doc's source, by name; a bare fill is "default". */
export function fillCode(source: string): Record<string, Record<string, string | undefined>> {
  const at = /\bslots\s*:\s*\{/.exec(source);
  if (!at) return {};
  return Object.fromEntries(
    entries(source, at.index + at[0].length - 1).map(([slot, v]) => [
      slot,
      v.startsWith("{")
        ? Object.fromEntries(entries(v, 0).map(([name, f]) => [name, body(f)]))
        : { default: body(v) },
    ]),
  );
}
