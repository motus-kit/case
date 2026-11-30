// Controls for the props of one variant.
import type { Json } from "@motus-kit/case";
import { useState } from "react";
import type { Called } from "./preview";
import { type Info, type Props, setProps } from "./state";

/** What the typed text means, or undefined while it isn't a value yet. */
function parse(text: string, like: Json): Json | undefined {
  if (typeof like === "string") return text;
  try {
    const v = JSON.parse(text) as Json;
    return typeof like === "number" && typeof v !== "number" ? undefined : v;
  } catch {
    return undefined;
  }
}

function Input(p: { label: string; value: Json; set(v: Json): void }) {
  // While focused the field shows what was typed, not the server's echo of it.
  const [draft, setDraft] = useState<string>();
  const { value } = p;
  if (typeof value === "boolean")
    return (
      <input
        type="checkbox"
        className="switch"
        aria-label={p.label}
        checked={value}
        onChange={(e) => p.set(e.target.checked)}
      />
    );
  const shown = draft ?? (typeof value === "string" ? value : JSON.stringify(value));
  const bad = draft !== undefined && parse(draft, value) === undefined;
  const type = (text: string) => {
    setDraft(text);
    const v = parse(text, value);
    if (v !== undefined) p.set(v);
  };
  return (
    <input
      className="input"
      aria-label={p.label}
      aria-invalid={bad || undefined}
      type={typeof value === "number" ? "number" : "text"}
      step="any"
      value={shown}
      onChange={(e) => type(e.target.value)}
      onBlur={() => !bad && setDraft(undefined)}
    />
  );
}

const isObject = (v: Json): v is Record<string, Json> =>
  v !== null && typeof v === "object" && !Array.isArray(v);

export const propsOf = (doc: Info, variant: string): Props => ({
  ...doc.props,
  ...doc.variantProps?.[variant],
  ...doc.overrides?.[variant],
});

export function Fields({ doc, variant, calls }: { doc: Info; variant: string; calls: Called[] }) {
  const over = doc.overrides?.[variant] ?? {};
  const props = Object.entries(propsOf(doc, variant));
  const ref = { id: doc.id, variant };
  if (!props.length) return <p className="pad muted">This doc sets no props.</p>;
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
      {props.map(([name, v]) => {
        const special = isObject(v) && Object.keys(v).some((k) => k.startsWith("$"));
        const mine = calls.filter((c) => c.name === name);
        return (
          <div className="field" key={name}>
            <span>
              {name}
              {name in over && <em>edited</em>}
            </span>
            {!special ? (
              <Input label={name} value={v} set={(x) => setProps(ref, { [name]: x })} />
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
