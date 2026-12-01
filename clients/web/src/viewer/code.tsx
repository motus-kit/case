// The JSX a person would write for these props.
import type { Json } from "@motus-kit/case";
import { useLayoutEffect, useRef, useState } from "react";
import { Check, Copy, Pencil } from "./icons";
import type { Props } from "./state";

type Attr = { name: string; value?: string };

function value(v: Json): string | undefined {
  if (v === true) return undefined;
  if (typeof v === "string" && !/["\n\\]/.test(v)) return JSON.stringify(v);
  if (v && typeof v === "object" && !Array.isArray(v)) {
    if (typeof v.$action === "string") return `{${v.$action}}`;
    if (Object.keys(v).some((k) => k.startsWith("$"))) return "{…}";
  }
  return `{${JSON.stringify(v)}}`;
}

export function attrsOf(props: Props, slots: string[] = []): Attr[] {
  // A node prop picked as None is left out, as a person would.
  const given = Object.entries(props).filter(([k, v]) => k !== "children" && v !== null);
  return [
    ...given.map(([name, v]) => {
      const text = value(v);
      return text === undefined ? { name } : { name, value: text };
    }),
    ...slots.filter((s) => s !== "children" && !(s in props)).map((name) => ({ name, value: "{…}" })),
  ];
}

const BAD = (name: string) => `${name}: write a string, number, true, false, or JSON`;

/** The value after `=`: a quoted string or a braced expression, and where it ends. */
function valueAt(text: string, at: number): { raw: string; end: number } | undefined {
  const open = text[at];
  if (open === '"' || open === "'") {
    const end = text.indexOf(open, at + 1);
    return end < 0 ? undefined : { raw: text.slice(at, end + 1), end: end + 1 };
  }
  if (open !== "{") return undefined;
  let depth = 0;
  let quote = "";
  for (let i = at; i < text.length; i++) {
    const c = text[i];
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = "";
    } else if (c === '"' || c === "'" || c === "`") quote = c;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return { raw: text.slice(at, i + 1), end: i + 1 };
  }
  return undefined;
}

/**
 * Props from JSX as the code block shows it. Only plain values: a callback or a slot (`{onPress}`,
 * `{…}`) keeps what it was. A boolean left out is false; any other prop left out keeps its value.
 */
export function parseJsx(text: string, was: Props): { props: Props } | { error: string } {
  const head = /^\s*<([\w.]+)/.exec(text);
  if (!head) return { error: "start with <Name" };
  const name = head[1] ?? "";
  const props: Props = {};
  let at = head[0].length;
  for (;;) {
    const ws = /^\s*/.exec(text.slice(at))?.[0].length ?? 0;
    at += ws;
    if (text.startsWith("/>", at)) break;
    if (text[at] === ">") {
      const close = text.lastIndexOf(`</${name}>`);
      if (close < at) return { error: `close it with </${name}>` };
      const inner = text.slice(at + 1, close).trim();
      if (!inner || inner === "…") break;
      if (!inner.startsWith("{")) props.children = inner;
      else {
        try {
          props.children = JSON.parse(inner.slice(1, -1)) as Json;
        } catch {
          return { error: BAD("children") };
        }
      }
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
      const inner = v.raw.slice(1, -1).trim();
      if (inner === "…" || /^[A-Za-z_$][\w$.]*$/.test(inner)) {
        if (attr in was) props[attr] = was[attr] as Json;
        else return { error: BAD(attr) };
        continue;
      }
      try {
        props[attr] = JSON.parse(inner) as Json;
      } catch {
        return { error: BAD(attr) };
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
  slots?: string[] | undefined;
  steady?: boolean;
  /** Given, the code can be edited, and what changed comes back as props. */
  edit?(props: Props): void;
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
  const attrs = attrsOf(p.props, p.slots);
  const given = p.props.children;
  const inner = given === undefined && p.slots?.includes("children") ? "…" : given;
  const child =
    typeof inner === "string"
      ? inner
      : inner === undefined || inner === null
        ? ""
        : value(inner) === "{…}"
          ? "…"
          : `{${JSON.stringify(inner)}}`;
  const size = attrs.reduce((n, a) => n + a.name.length + (a.value?.length ?? 0) + 2, name.length + 4);
  const gap = attrs.length > 1 && size > 64 ? "\n  " : " ";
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
  const apply = () => {
    if (draft === undefined) return;
    const got = parseJsx(draft, p.props);
    if ("error" in got) return setError(got.error);
    const changed = Object.entries(got.props).filter(
      ([k, v]) => JSON.stringify(v) !== JSON.stringify(p.props[k]),
    );
    if (changed.length) p.edit?.(Object.fromEntries(changed));
    setDraft(undefined);
    setError(undefined);
  };
  if (draft !== undefined)
    return (
      <div className="code editing" ref={box}>
        <textarea
          aria-label={`${name} code`}
          aria-invalid={error ? true : undefined}
          spellCheck={false}
          // biome-ignore lint/a11y/noAutofocus: opened by the Edit button, so the reader is already here.
          autoFocus
          value={draft}
          rows={draft.split("\n").length + 1}
          onChange={(e) => {
            setDraft(e.target.value);
            setError(undefined);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) apply();
            if (e.key === "Escape") setDraft(undefined);
          }}
        />
        <div className="code-edit">
          {error ? (
            <span className="bad" role="alert">
              {error}
            </span>
          ) : (
            <span className="muted">Plain values only. ⌘ Enter applies, Esc cancels.</span>
          )}
          <button type="button" className="button" onClick={() => setDraft(undefined)}>
            Cancel
          </button>
          <button type="button" className="button primary" onClick={apply}>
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
