// The JSX a person would write for these props.
import { dedent, exprEnd, indent, type Json, jsxEnd } from "@motus-kit/case";
import { useLayoutEffect, useRef, useState } from "react";
import { Check, Copy, Pencil } from "./icons";
import { Editor, type Fills } from "./node";
import type { Props } from "./state";

type Attr = { name: string; value?: string };
type AllFills = Record<string, Fills>;

function value(v: Json): string | undefined {
  if (v === true) return undefined;
  if (typeof v === "string" && !/["\n\\]/.test(v)) return JSON.stringify(v);
  if (v && typeof v === "object" && !Array.isArray(v)) {
    if (typeof v.$action === "string") return `{${v.$action}}`;
    if (Object.keys(v).some((k) => k.startsWith("$"))) return "{…}";
  }
  return `{${JSON.stringify(v)}}`;
}

/** The JSX a node prop holds: typed, or a fill's as the doc writes it ("…" where it can't be read). */
export function jsxIn(name: string, v: Json | undefined, fills: AllFills): string | undefined {
  const slot = fills[name];
  if (v === undefined) return slot?.[0] ? (slot[0].code ?? "…") : undefined;
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  if (typeof v.$jsx === "string") return v.$jsx;
  if (typeof v.$slot === "string") return slot?.find((f) => f.name === v.$slot)?.code ?? "…";
  return undefined;
}

/** `{<X />}` on one line, or the JSX on lines of its own under the attribute. */
const braced = (jsx: string) => (jsx.includes("\n") ? `{\n    ${indent(jsx, "    ")}\n  }` : `{${jsx}}`);

export function attrsOf(props: Props, fills: AllFills = {}): Attr[] {
  // A node prop picked as None is left out, as a person would.
  const given = Object.entries(props).filter(([k, v]) => k !== "children" && v !== null);
  const unset = Object.keys(fills).filter((s) => s !== "children" && !(s in props));
  return [...given, ...unset.map((s) => [s, undefined] as const)].flatMap(([name, v]) => {
    const jsx = jsxIn(name, v, fills);
    if (jsx !== undefined) return [{ name, value: braced(jsx) }];
    if (v === undefined) return [];
    const text = value(v);
    return [text === undefined ? { name } : { name, value: text }];
  });
}

const BAD = (name: string) => `${name}: write a string, number, true, false, JSON or JSX`;

/** The value after `=`: a quoted string or a braced expression, and where it ends. */
function valueAt(text: string, at: number): { raw: string; end: number } | undefined {
  const open = text[at];
  if (open === '"' || open === "'") {
    const end = text.indexOf(open, at + 1);
    return end < 0 ? undefined : { raw: text.slice(at, end + 1), end: end + 1 };
  }
  if (open !== "{") return undefined;
  const end = exprEnd(text, at + 1);
  return text[end] === "}" ? { raw: text.slice(at, end + 1), end: end + 1 } : undefined;
}

/** JSX children as one expression: a lone element as it is, anything else in a fragment. */
function asJsx(inner: string): string {
  return inner.startsWith("<") && jsxEnd(inner, 0) === inner.length
    ? inner
    : `<>\n  ${indent(inner, "  ")}\n</>`;
}

/**
 * Props from JSX as the code block shows it. Strings, numbers, booleans, JSON, and JSX where a node goes;
 * a callback or `{…}` keeps what it was, and so does JSX left as `shown`. A boolean left out is false;
 * any other prop left out keeps its value.
 */
export function parseJsx(
  text: string,
  was: Props,
  shown: Record<string, string> = {},
): { props: Props } | { error: string } {
  const head = /^\s*<([\w.]+)/.exec(text);
  if (!head) return { error: "start with <Name" };
  const name = head[1] ?? "";
  const props: Props = {};
  /** JSX for a node prop; unchanged, it keeps what it was. */
  const node = (attr: string, jsx: string) => {
    if (jsx !== shown[attr]) props[attr] = { $jsx: jsx };
    else if (attr in was) props[attr] = was[attr] as Json;
  };
  let at = head[0].length;
  for (;;) {
    const ws = /^\s*/.exec(text.slice(at))?.[0].length ?? 0;
    at += ws;
    if (text.startsWith("/>", at)) break;
    if (text[at] === ">") {
      const close = text.lastIndexOf(`</${name}>`);
      if (close < at) return { error: `close it with </${name}>` };
      const inner = dedent(text.slice(at + 1, close));
      if (!inner || inner === "…") break;
      if (/^\{.*\}$/s.test(inner)) {
        try {
          props.children = JSON.parse(inner.slice(1, -1)) as Json;
          break;
        } catch {
          // JSX, below.
        }
      }
      // Left as shown, it keeps what it was, even text that would read as a fragment.
      if (/[<{]/.test(inner) || "children" in shown)
        node("children", inner === shown.children ? inner : asJsx(inner));
      else props.children = inner;
      break;
    }
    const attr = /^[A-Za-z_$][\w$-]*/.exec(text.slice(at))?.[0];
    if (!attr)
      return { error: at >= text.length ? "end it with />" : `unexpected "${text.slice(at, at + 12)}"` };
    at += attr.length;
    if (text[at] !== "=") {
      props[attr] = true;
      continue;
    }
    const v = valueAt(text, at + 1);
    if (!v) return { error: BAD(attr) };
    at = v.end;
    if (v.raw[0] !== "{") props[attr] = v.raw.slice(1, -1);
    else {
      const inner = dedent(v.raw.slice(1, -1));
      if (inner === "…" || /^[A-Za-z_$][\w$.]*$/.test(inner)) {
        if (attr in was) props[attr] = was[attr] as Json;
        else return { error: BAD(attr) };
        continue;
      }
      try {
        props[attr] = JSON.parse(inner) as Json;
      } catch {
        if (inner.startsWith("<") || attr in shown) node(attr, inner);
        else return { error: BAD(attr) };
      }
    }
  }
  for (const [k, v] of Object.entries(was)) if (!(k in props) && typeof v === "boolean") props[k] = false;
  return { props };
}

/** `steady` keeps the tallest height it has had, so a reflow to more or fewer lines never moves the page. */
export function Code(p: {
  id: string;
  props: Props;
  fills?: AllFills | undefined;
  steady?: boolean;
  /** Given, the code can be edited, and what changed comes back as props; a refusal shows as an error. */
  edit?(props: Props): Promise<void>;
}) {
  const [copied, setCopied] = useState(false);
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState<string>();
  const box = useRef<HTMLDivElement>(null);
  const tallest = useRef({ height: 0, width: 0 });
  const { steady } = p;
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    // The editor is its own height: it neither keeps nor sets the tallest.
    if (!steady || draft !== undefined) {
      el.style.minHeight = "";
      return;
    }
    // Only for the same width: a narrower box, like the first layout, wraps more and must not stick.
    const fit = () => {
      const t = tallest.current;
      el.style.minHeight = "";
      if (el.offsetWidth !== t.width) Object.assign(t, { height: 0, width: el.offsetWidth });
      t.height = Math.max(t.height, el.offsetHeight);
      el.style.minHeight = `${t.height}px`;
    };
    fit();
    const o = new ResizeObserver(fit);
    o.observe(el);
    if (el.firstElementChild) o.observe(el.firstElementChild);
    return () => o.disconnect();
  });
  const name = p.id.split("/").at(-1) ?? p.id;
  const fills = p.fills ?? {};
  const attrs = attrsOf(p.props, fills);
  const given = p.props.children;
  const kids = jsxIn("children", given, fills);
  const child =
    kids !== undefined
      ? `\n  ${indent(kids.startsWith("<") ? kids : `{${kids}}`, "  ")}\n`
      : typeof given === "string"
        ? given
        : given === undefined || given === null
          ? ""
          : (value(given) ?? "");
  const shown = Object.fromEntries(
    [...Object.keys(fills), ...Object.keys(p.props)].flatMap((k) => {
      const jsx = jsxIn(k, p.props[k], fills);
      return jsx === undefined ? [] : [[k, jsx]];
    }),
  );
  const size = attrs.reduce((n, a) => n + a.name.length + (a.value?.length ?? 0) + 2, name.length + 4);
  const tall = attrs.some((a) => a.value?.includes("\n"));
  const gap = (attrs.length > 1 && size > 64) || tall ? "\n  " : " ";
  const end = gap === " " ? (child ? "" : " ") : "\n";
  const nodes = attrs.flatMap((a) => [
    gap,
    <span key={a.name} className="attr">
      {a.name}
    </span>,
    a.value === undefined ? "" : `=${a.value}`,
  ]);
  const text = attrs.map((a) => `${gap}${a.name}${a.value === undefined ? "" : `=${a.value}`}`).join("");
  const tail = child ? `${end}>${child}</${name}>` : `${end}/>`;
  const copy = async () => {
    await navigator.clipboard.writeText(`<${name}${text}${tail}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };
  const apply = async () => {
    if (draft === undefined) return;
    const got = parseJsx(draft, p.props, shown);
    if ("error" in got) return setError(got.error);
    const changed = Object.entries(got.props).filter(
      ([k, v]) => JSON.stringify(v) !== JSON.stringify(p.props[k]),
    );
    try {
      if (changed.length) await p.edit?.(Object.fromEntries(changed));
      setDraft(undefined);
      setError(undefined);
    } catch (e) {
      setError((e as Error).message);
    }
  };
  if (draft !== undefined)
    return (
      <div className="code editing" ref={box}>
        <Editor
          label={`${name} code`}
          invalid={Boolean(error)}
          value={draft}
          set={(t) => {
            setDraft(t);
            setError(undefined);
          }}
          submit={() => void apply()}
          cancel={() => setDraft(undefined)}
        />
        <div className="code-edit">
          {error ? (
            <span className="bad" role="alert">
              {error}
            </span>
          ) : (
            <span className="muted">Values and JSX. ⌘ Enter applies, Esc cancels.</span>
          )}
          <button type="button" className="button" onClick={() => setDraft(undefined)}>
            Cancel
          </button>
          <button type="button" className="button primary" onClick={() => void apply()}>
            Apply
          </button>
        </div>
      </div>
    );
  return (
    <div className="code" ref={box}>
      <pre>
        <code>
          {`<${name}`}
          {nodes}
          {tail}
        </code>
      </pre>
      <div className="code-tools">
        {p.edit && (
          <button type="button" className="text" onClick={() => setDraft(`<${name}${text}${tail}`)}>
            <Pencil />
            Edit
          </button>
        )}
        <button
          type="button"
          className="text"
          data-phase={copied ? "done" : undefined}
          onClick={() => void copy().catch(() => {})}
        >
          {copied ? <Check /> : <Copy />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}
