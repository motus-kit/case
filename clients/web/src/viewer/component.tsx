// One component: a playground on its own at the top, its variants under it.
import { useState } from "react";
import { Code } from "./code";
import { Fields, propsOf } from "./fields";
import { Figure, Wait } from "./pages";
import { type Called, Preview } from "./preview";
import { docHref, type Info, shoot, useStore } from "./state";

const WIDTHS = [320, 390, 768, 1024];

function Playground({ doc, variant }: { doc: Info; variant: string }) {
  const { manifest } = useStore();
  const [width, setWidth] = useState<number>();
  const [calls, setCalls] = useState<Called[]>([]);
  const ref = variant === "default" ? doc.id : `${doc.id}:${variant}`;
  return (
    <section aria-label="Playground">
      <header className="bar">
        <h2>
          Playground
          {variant !== "default" && <small>{variant}</small>}
        </h2>
        <select
          className="input"
          aria-label="Width"
          onChange={(e) => setWidth(Number(e.target.value) || undefined)}
        >
          <option value="0">Auto width</option>
          {WIDTHS.map((w) => (
            <option key={w} value={w}>
              {w} px
            </option>
          ))}
        </select>
        {!manifest?.static && <Wait label="Screenshot" run={() => shoot([ref])} />}
      </header>
      <div className="stage tall">
        <Preview
          id={doc.id}
          variant={variant}
          width={width}
          onAction={(a) => setCalls((c) => [a, ...c].slice(0, 99))}
        />
      </div>
      <Code id={doc.id} props={propsOf(doc, variant)} slots={doc.slots} />
      <Fields doc={doc} variant={variant} calls={calls} />
    </section>
  );
}

function Variant({ doc, variant }: { doc: Info; variant: string }) {
  const [code, setCode] = useState(false);
  return (
    <article>
      <header>
        <h3>{variant}</h3>
        <button type="button" className="text" aria-expanded={code} onClick={() => setCode(!code)}>
          Code
        </button>
        <a className="text" href={docHref(doc.id, variant === "default" ? undefined : variant)}>
          Edit
        </a>
      </header>
      <div className="stage">
        <Preview id={doc.id} variant={variant} />
      </div>
      {code && <Code id={doc.id} props={propsOf(doc, variant)} slots={doc.slots} />}
    </article>
  );
}

export function Component({ id, variant = "default" }: { id: string; variant?: string | undefined }) {
  const { docs, manifest, shots } = useStore();
  const doc = docs?.find((d) => d.id === id);
  if (!doc || !doc.variants.includes(variant))
    return (
      <p className="pad" role="alert">
        {doc ? `${id} has no variant ${variant}.` : `No doc named ${id}.`}{" "}
        <a href={doc ? docHref(id) : "#/"}>{doc ? `Open ${id}` : "All components"}</a>
      </p>
    );
  const error = doc.error ?? manifest?.docs[id]?.error ?? manifest?.error;
  const others = doc.variants.filter((v) => v !== variant);
  const mine = shots.filter((s) => s.ref.split(":")[0] === id);
  return (
    <>
      <header className="head">
        <h1 className="name">{id}</h1>
        <p>
          {doc.path} · {doc.platforms.join(", ")}
          {doc.platforms.length > 1 && (
            <>
              {" · "}
              <a href={`#/compare/${encodeURIComponent(id)}`}>Compare</a>
            </>
          )}
        </p>
      </header>
      {error ? (
        <pre className="failed" role="alert">
          {error}
        </pre>
      ) : (
        <>
          <Playground key={variant} doc={doc} variant={variant} />
          {others.length > 0 && (
            <section aria-label="Variants">
              <header className="bar">
                <h2>Variants</h2>
              </header>
              <div className="grid wide">
                {others.map((v) => (
                  <Variant key={v} doc={doc} variant={v} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
      {mine.length > 0 && (
        <section aria-label="Screenshots">
          <header className="bar">
            <h2>Screenshots</h2>
          </header>
          <div className="grid">
            {mine.map((s) => (
              <Figure key={s.target + s.ref} shot={s} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
