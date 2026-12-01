// Reads a component's props from its doc: names, types, defaults, comments.
import type { Checker, Node, Sym } from "./checker";

export type Prop = {
  name: string;
  type: string;
  optional: boolean;
  kind: "value" | "action" | "slot";
  /** Literals and primitives it takes. Absent when any data could be right. */
  accepts?: string[];
  default?: string;
  description?: string;
  deprecated?: string;
};
export type Interface = {
  /** The component's doc comment. */
  description?: string;
  /** Where the component is. */
  file?: string;
  line?: number;
  props: Prop[];
  /** Names from React's own types, like the attributes of a <button>. */
  inherited: string[];
};

const OPTIONAL = 16777216;
const REACT = /\/node_modules\/(@types\/react|react|react-native|csstype)\//;
const NODE =
  /^(React\.)?(ReactNode|ReactElement|JSX\.Element|ReactPortal)\b|=> (React\.)?(ReactNode|ReactElement|JSX\.Element)$/;
const PRIMITIVE = ["string", "number", "boolean", "null"];

const list = (n: unknown): Node[] => (n ? [...(n as Iterable<Node>)] : []);
const node = (n: unknown) => n as Node | undefined;
const text = (n: unknown) => (n as { text?: string } | undefined)?.text;
/** The variables a statement declares. */
const declared = (s: Node) => list(node(s.declarationList)?.declarations);

/** The component in `doc(Component, …)`. */
function componentOf(source: Node): Node | undefined {
  const exprs = list(source.statements).flatMap((s) => [
    s.expression,
    ...declared(s).map((d) => d.initializer),
  ]);
  for (let e of exprs.map(node)) {
    // `doc(…) as X`, `doc(…) satisfies X`, `(doc(…))`
    while (e && !e.arguments && e.expression) e = node(e.expression);
    if (e && text(e.expression) === "doc") return list(e.arguments)[0];
  }
  return undefined;
}

/** The function behind a declaration, through `memo(…)` and `forwardRef(…)`. */
function functionOf(n: Node | undefined): Node | undefined {
  if (!n) return undefined;
  if (n.parameters) return n;
  if (n.initializer) return functionOf(node(n.initializer));
  if (n.arguments) return functionOf(list(n.arguments)[0]);
  return functionOf(node(n.expression));
}

function defaultsOf(f: Node | undefined, source: string): Map<string, string> {
  const out = new Map<string, string>();
  const param = list(f?.parameters)[0];
  const read = (pattern: unknown) => {
    for (const e of list(node(pattern)?.elements)) {
      const init = node(e.initializer);
      const name = text(e.propertyName) ?? text(e.name);
      if (name && init) out.set(name, source.slice(init.pos, init.end).trim().replace(/\s+/g, " "));
    }
  };
  read(param?.name);
  const name = text(param?.name);
  // function Card(props) { const { size = "m" } = props; …
  for (const s of list(node(f?.body)?.statements))
    for (const d of declared(s)) if (name && text(d.initializer) === name) read(d.name);
  return out;
}

async function typeOf(c: Checker, type: unknown, optional: boolean) {
  const whole = await c.text(type);
  const parts = await c.parts(type);
  const texts = parts ? await Promise.all(parts.map((p) => c.text(p))) : [whole];
  const bools: string[] = texts.filter((x) => x === "true" || x === "false");
  const named = texts.filter((x) => x !== "undefined" && !bools.includes(x));
  named.push(...(bools.length === 2 ? ["boolean"] : bools));
  const literal = (x: string) => /^(".*"|-?\d+(\.\d+)?|true|false)$/.test(x);
  const simple = named.every((x) => literal(x) || PRIMITIVE.includes(x));
  // Aliases of plain unions are expanded; the compilers order their members differently.
  const sorted = named.toSorted((a, b) => Number(literal(b)) - Number(literal(a)) || a.localeCompare(b));
  const callables = parts ? await Promise.all(parts.map((p) => c.callable(p))) : [await c.callable(type)];
  const shown = simple ? sorted.join(" | ") : optional ? whole.replace(/ \| undefined$/, "") : whole;
  const bare = named.length === 1 ? shown.replace(/^\((.*)\)$/, "$1") : shown;
  const isNode = NODE.test(bare);
  const kind: Prop["kind"] = isNode ? "slot" : callables.some(Boolean) ? "action" : "value";
  const takes = named.map((x) => (/\[\]$|^(readonly )?\[|^(Readonly)?Array</.test(x) ? "array" : x));
  const known = takes.every((x) => literal(x) || PRIMITIVE.includes(x) || x === "array");
  return { type: bare, kind, ...(known && kind === "value" ? { accepts: simple ? sorted : takes } : {}) };
}

async function readProp(c: Checker, s: Sym, defaults: Map<string, string>): Promise<Prop> {
  const optional = (s.flags & OPTIONAL) !== 0;
  const [type, comment, tags] = await Promise.all([c.typeOf(s), c.comment(s), c.tags(s)]);
  const tag = (name: string) => tags?.find((t) => t.name === name)?.text.trim();
  const value = defaults.get(s.name) ?? tag("default") ?? tag("defaultValue");
  const deprecated = tag("deprecated");
  return {
    name: s.name,
    optional,
    ...(await typeOf(c, type, optional)),
    ...(value ? { default: value } : {}),
    ...(comment.trim() ? { description: comment.trim() } : {}),
    ...(deprecated === undefined ? {} : { deprecated }),
  };
}

export async function readInterface(c: Checker, file: string): Promise<Interface> {
  const source = await c.source(file);
  const arg = source && componentOf(source);
  if (!arg) throw new Error("no doc(Component) call to read");
  const at = (arg.name as Node | undefined) ?? arg;
  const symbol = await c.symbolAt(at);
  const real = symbol && (await c.aliased(symbol));
  const decl = real && (await c.declaration(real));
  const f = functionOf(decl?.node ?? arg);
  const defaults = defaultsOf(f, decl?.text ?? source.text);
  const type = await c.typeAt(arg);
  const props = type && (await c.props(type));
  if (type && !f && !props) throw new Error("the component's type could not be read");
  const out: Interface = { props: [], inherited: [] };
  const about = real && (await c.comment(real)).trim();
  if (about) out.description = about;
  if (decl && !decl.file.includes("/node_modules/")) {
    const end = (node(decl.node.name) ?? decl.node).end;
    out.file = decl.file;
    out.line = decl.text.slice(0, end).split("\n").length;
  }
  const own: Sym[] = [];
  const all = props ? ((await c.properties(props)) ?? []) : [];
  for (const s of all) {
    const from = (await c.declaration(s))?.file;
    // Whatever the component itself names is its own, wherever the type came from.
    if (!from || !REACT.test(from) || defaults.has(s.name)) own.push(s);
    else if (s.name !== "key" && s.name !== "ref") out.inherited.push(s.name);
  }
  out.props = await Promise.all(own.map((s) => readProp(c, s, defaults)));
  return out;
}
