import type { Json } from "@motus-kit/case";
import { useRef, useState } from "react";
import { LongText, long } from "./long";
import { NodeField } from "./node";
import type { Called } from "./preview";
import { type Info, type Props, setProps, trySetProps } from "./state";

type Type = NonNullable<Info["types"]>[number];
export type Kind = Json[] | "boolean" | "number" | "string" | "json";

const literal = (text: string): Json | undefined => {
  try {
    const v = JSON.parse(text) as Json;
    return v === null || typeof v !== "object" ? v : undefined;
  } catch {
    return undefined;
  }
};

export function kindOf(type: string | undefined, value: Json | undefined): Kind {
  const parts = (type ?? "").split(" | ").filter((p) => p !== "undefined");
  const values = parts.map(literal);
  if (parts.length === 2 && values.every((v) => typeof v === "boolean")) return "boolean";
  if (parts.length > 1 && values.every((v) => v !== undefined)) return values as Json[];
  const [only] = parts;
  if (parts.length === 1 && (only === "boolean" || only === "number" || only === "string")) return only;
  if (typeof value === "boolean" || typeof value === "number" || typeof value === "string")
    return typeof value as Kind;
  return "json";
}

function parse(text: string, kind: Kind): Json | undefined {
  if (kind === "string") return text;
  try {
    const v = JSON.parse(text) as Json;
    return kind === "number" && typeof v !== "number" ? undefined : v;
  } catch {
    return undefined;
  }
}

const isNode = (t: Type | undefined) =>
  t?.kind === "slot" || /\bReact(Node|Element)\b|JSX\.Element/.test(t?.type ?? "");

function Input(p: { label: string; kind: Kind; value: Json | undefined; set(v: Json): void }) {
  // While focused the field shows what was typed, not the server's echo of it.
  const [draft, setDraft] = useState<string>();
  const [open, setOpen] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const { kind, value } = p;
  if (Array.isArray(kind)) {
    const at = kind.findIndex((k) => k === value);
    return (
      <select
        className="input"
        aria-label={p.label}
        value={at}
        onChange={(e) => p.set(kind[Number(e.target.value)] ?? null)}
      >
        {at < 0 && (
          <option value={-1} disabled>
            {value === undefined ? "Not set" : JSON.stringify(value)}
          </option>
        )}
        {kind.map((k, i) => (
          <option key={String(k)} value={i}>
            {typeof k === "string" ? k : String(k)}
          </option>
        ))}
      </select>
    );
  }
  if (kind === "boolean")
    return (
      <input
        type="checkbox"
        className="switch"
        aria-label={p.label}
        checked={value === true}
        onChange={(e) => p.set(e.target.checked)}
      />
    );
  const shown =
    draft ?? (value === undefined ? "" : typeof value === "string" ? value : JSON.stringify(value));
  const bad = draft !== undefined && parse(draft, kind) === undefined;
  const type = (text: string) => {
    setDraft(text);
    const v = parse(text, kind);
    if (v !== undefined) p.set(v);
  };
  // Text that doesn't fit opens in a bigger box, on its own: when you go to it, or as you type past the edge.
  const grow = (f: HTMLInputElement, text: string) =>
    (kind === "string" || kind === "json") && !open && long(f, text) && setOpen(true);
  return (
    <>
      <input
        ref={field}
        className="input"
        aria-label={p.label}
        aria-invalid={bad || undefined}
        type={kind === "number" ? "number" : "text"}
        step="any"
        placeholder={value === undefined ? "Not set" : undefined}
        value={shown}
        onChange={(e) => {
          type(e.target.value);
          grow(e.target, e.target.value);
        }}
        // Not when coming back from the box: that is closing it.
        onFocus={(e) => !e.relatedTarget?.classList.contains("long") && grow(e.target, shown)}
        onBlur={() => !bad && !open && setDraft(undefined)}
      />
      {open && (
        <LongText
          label={p.label}
          text={shown}
          bad={bad}
          type={type}
          field={field}
          close={() => {
            setOpen(false);
            if (!bad) setDraft(undefined);
          }}
        />
      )}
    </>
  );
}

const isObject = (v: Json): v is Record<string, Json> =>
  v !== null && typeof v === "object" && !Array.isArray(v);

export const propsOf = (doc: Info, variant: string): Props => ({
  ...doc.props,
  ...doc.variantProps?.[variant],
  ...doc.overrides?.[variant],
});

/** The doc's props in the order the component declares them, then plain props it leaves unset. */
function rows(doc: Info, props: Props): { name: string; value: Json | undefined; type?: Type }[] {
  const types = doc.types ?? [];
  const byName = new Map(types.map((t) => [t.name, t]));
  const typed = types.filter((t) => t.name in props || t.kind !== "action");
  const rest = Object.keys(props).filter((n) => !byName.has(n));
  return [
    ...typed.map((t) => ({
      name: t.name,
      type: t,
      value: t.name in props ? props[t.name] : literal(t.default ?? ""),
    })),
    ...rest.map((name) => ({ name, value: props[name] })),
  ];
}

export function Fields({ doc, variant, calls }: { doc: Info; variant: string; calls: Called[] }) {
  const over = doc.overrides?.[variant] ?? {};
  const all = rows(doc, propsOf(doc, variant));
  const ref = { id: doc.id, variant };
  if (!all.length) return <p className="pad muted">This doc sets no props.</p>;
  return (
    <div className="fields">
      <header>
        <h3>Props</h3>
        {Object.keys(over).length > 0 && (
          <button type="button" className="text" onClick={() => setProps(ref)}>
            Reset
          </button>
        )}
      </header>
      {all.map(({ name, value: v, type }) => {
        const picked =
          v === undefined ||
          v === null ||
          typeof v === "string" ||
          (isObject(v) && ("$slot" in v || "$jsx" in v));
        const node = isNode(type) && picked;
        const special = v !== undefined && isObject(v) && Object.keys(v).some((k) => k.startsWith("$"));
        const mine = calls.filter((c) => c.name === name);
        return (
          <div className="field" key={name}>
            <span title={type?.type}>
              {name}
              {name in over && <em>edited</em>}
            </span>
            {node ? (
              <NodeField
                name={name}
                type={type?.type}
                fills={doc.fills?.[name] ?? []}
                value={v}
                editable={doc.platforms.includes("web")}
                apply={(x) => trySetProps(ref, { [name]: x })}
              />
            ) : !special ? (
              <Input
                label={name}
                kind={kindOf(type?.type, v)}
                value={v}
                set={(x) => setProps(ref, { [name]: x })}
              />
            ) : "$action" in v ? (
              <code>{mine[0] ? `called ${mine.length}× ${mine[0].args}` : "not called yet"}</code>
            ) : (
              <code>{JSON.stringify(v)}</code>
            )}
          </div>
        );
      })}
    </div>
  );
}
