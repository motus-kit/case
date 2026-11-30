// The JSX a person would write for these props.
import type { Json } from "@motus-kit/case";
import { useState } from "react";
import type { Props } from "./state";

export type Attr = { name: string; value?: string };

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

export function Code(p: { id: string; props: Props; slots?: string[] | undefined }) {
  const [copied, setCopied] = useState(false);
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
    <div className="code">
      <pre>
        <code>
          {`<${name}`}
          {nodes}
          {tail}
        </code>
      </pre>
      <button type="button" className="text" onClick={() => void copy().catch(() => {})}>
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
