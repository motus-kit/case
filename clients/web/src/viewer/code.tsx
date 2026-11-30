// The JSX a person would write for these props.
import type { Json } from "@motus-kit/case";
import { useLayoutEffect, useRef, useState } from "react";
import { Check, Copy } from "./icons";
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
  const given = Object.entries(props).filter(([k]) => k !== "children");
  return [
    ...given.map(([name, v]) => {
      const text = value(v);
      return text === undefined ? { name } : { name, value: text };
    }),
    ...slots.filter((s) => s !== "children").map((name) => ({ name, value: "{…}" })),
  ];
}

/** `steady` keeps the tallest height it has had, so a reflow to more or fewer lines never moves the page. */
export function Code(p: { id: string; props: Props; slots?: string[] | undefined; steady?: boolean }) {
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const tallest = useRef({ height: 0, width: 0 });
  const { steady } = p;
  useLayoutEffect(() => {
    const el = box.current;
    if (!steady || !el) return;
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
  const inner = p.props.children ?? (p.slots?.includes("children") ? "…" : undefined);
  const child = typeof inner === "string" ? inner : inner === undefined ? "" : `{${JSON.stringify(inner)}}`;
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
  return (
    <div className="code" ref={box}>
      <pre>
        <code>
          {`<${name}`}
          {nodes}
          {tail}
        </code>
      </pre>
      <button type="button" className="text" onClick={() => void copy().catch(() => {})}>
        {copied ? <Check /> : <Copy />}
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
