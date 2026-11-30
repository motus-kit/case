import type { Json } from "@motus-kit/case";
import { useState } from "react";
import { type Called, Preview } from "./preview";
import { docHref, type Info, type Props, setProps, shoot, shotSrc, useStore } from "./state";

function Field(p: { name: string; value: Json; set(v: Json): void }) {
  const [text, setText] = useState<string>();
  const { value } = p;
  if (typeof value === "boolean")
    return <input type="checkbox" checked={value} onChange={(e) => p.set(e.target.checked)} />;
  if (typeof value === "number")
    return <input type="number" value={value} onChange={(e) => p.set(Number(e.target.value))} />;
  if (typeof value === "string") return <input value={value} onChange={(e) => p.set(e.target.value)} />;
  const shown = text ?? JSON.stringify(value);
  const commit = () => {
    if (text === undefined) return;
    try {
      p.set(JSON.parse(text) as Json);
      setText(undefined);
    } catch {
      // Keep the text so it can be fixed.
    }
  };
  return (
    <textarea rows={2} cols={40} value={shown} onChange={(e) => setText(e.target.value)} onBlur={commit} />
  );
}

const special = (v: Json) =>
  v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).some((k) => k.startsWith("$"));

function Editor({ doc, variant }: { doc: Info; variant: string }) {
  const over: Props = doc.overrides?.[variant] ?? {};
  const all: Props = { ...doc.props, ...doc.variantProps?.[variant], ...over };
  const ref = { id: doc.id, variant };
  return (
    <section>
      <h2>Props</h2>
      <table>
        <tbody>
          {Object.entries(all).map(([k, v]) => (
            <tr key={k}>
              <th scope="row">
                {k}
                {k in over ? " *" : ""}
              </th>
              <td>
                {special(v) ? (
                  <code>{JSON.stringify(v)}</code>
                ) : (
                  <Field name={k} value={v} set={(x) => setProps(ref, { [k]: x })} />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!Object.keys(all).length && <p>No props in this doc.</p>}
      <button type="button" disabled={!Object.keys(over).length} onClick={() => setProps(ref)}>
        Reset
      </button>
    </section>
  );
}

export function Component({ id, variant }: { id: string; variant?: string | undefined }) {
  const { docs, manifest, shots } = useStore();
  const [width, setWidth] = useState<number>();
  const [calls, setCalls] = useState<Called[]>([]);
  const doc = docs?.find((d) => d.id === id);
  if (!doc) return <p role="alert">No doc named {id}.</p>;
  if (variant && !doc.variants.includes(variant))
    return (
      <p role="alert">
        No variant {variant} in <a href={docHref(id)}>{id}</a>.
      </p>
    );
  const shown = variant ? [variant] : doc.variants;
  const error = doc.error ?? manifest?.docs[id]?.error ?? manifest?.error;
  const mine = shots.filter((s) => s.ref.split(":")[0] === id);
  return (
    <main>
      <h1>
        <a href={docHref(id)}>{id}</a>
        {variant ? `:${variant}` : ""}
      </h1>
      <p>
        {doc.path} · {doc.platforms.join(", ")}
        {doc.slots ? ` · slots ${doc.slots.join(", ")}` : ""} · <a href={`#/compare/${id}`}>Compare</a>
      </p>
      {error && <pre role="alert">{error}</pre>}
      <label>
        Width{" "}
        <select onChange={(e) => setWidth(Number(e.target.value) || undefined)}>
          <option value="0">auto</option>
          {[320, 390, 768, 1024].map((w) => (
            <option key={w}>{w}</option>
          ))}
        </select>
      </label>{" "}
      {!manifest?.static && (
        <button type="button" onClick={() => shoot(shown.map((v) => `${id}:${v}`))}>
          Shoot
        </button>
      )}
      {!error &&
        shown.map((v) => (
          <section key={v}>
            <h2>
              <a href={docHref(id, v)}>{v}</a>
            </h2>
            <Preview
              id={id}
              variant={v}
              width={width ?? doc.width}
              onAction={(a) => setCalls((c) => [a, ...c].slice(0, 20))}
            />
          </section>
        ))}
      <Editor key={variant} doc={doc} variant={variant ?? "default"} />
      <h2>Actions</h2>
      <ol>
        {calls.map((c) => (
          <li key={c.key}>
            {c.name} <code>{c.args}</code>
          </li>
        ))}
      </ol>
      {mine.length > 0 && <h2>Shots</h2>}
      {mine.map((s) => (
        <figure key={s.target + s.ref}>
          {s.path && <img src={shotSrc(s)} alt={s.ref} width={(s.size?.[0] ?? 0) / 2} />}
          <figcaption>
            {s.target} {s.ref} {s.size?.join("x")}
          </figcaption>
        </figure>
      ))}
    </main>
  );
}
