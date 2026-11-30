// One component, as a design system page: playground, variants, screenshots, and a contents list.
import { type ReactNode, useEffect, useState } from "react";
import { Code } from "./code";
import { Fields, propsOf } from "./fields";
import { CodeIcon, Fit, Laptop, Pencil, Phone, Tablet } from "./icons";
import { groupShots, ShotGroups, Wait } from "./pages";
import { type Called, Preview } from "./preview";
import { docHref, type Info, shoot, useStore } from "./state";

const WIDTHS = [
  { label: "Auto width", Icon: Fit },
  { width: 390, label: "Phone, 390 px", Icon: Phone },
  { width: 768, label: "Tablet, 768 px", Icon: Tablet },
  { width: 1024, label: "Desktop, 1024 px", Icon: Laptop },
] as const;

function Widths({ width, set }: { width: number | undefined; set(w: number | undefined): void }) {
  return (
    <fieldset className="seg icons" aria-label="Width">
      {WIDTHS.map(({ label, Icon, ...w }) => {
        const value = "width" in w ? w.width : undefined;
        return (
          <button
            key={label}
            type="button"
            aria-label={label}
            title={label}
            aria-pressed={value === width}
            onClick={() => set(value)}
          >
            <Icon />
          </button>
        );
      })}
    </fieldset>
  );
}

/** A titled part of the page, with an id the contents list can find. */
function Section(p: { id: string; title: ReactNode; tools?: ReactNode; children: ReactNode }) {
  return (
    <section id={p.id} aria-label={p.id} className="section">
      <header className="section-head">
        <h2>{p.title}</h2>
        {p.tools}
      </header>
      {p.children}
    </section>
  );
}

function Playground({ doc, variant }: { doc: Info; variant: string }) {
  const { manifest } = useStore();
  const [width, setWidth] = useState<number>();
  const [calls, setCalls] = useState<Called[]>([]);
  const ref = variant === "default" ? doc.id : `${doc.id}:${variant}`;
  return (
    <Section
      id="playground"
      title={
        <>
          Playground
          {variant !== "default" && <small>{variant}</small>}
        </>
      }
      tools={
        <>
          <Widths width={width} set={setWidth} />
          {!manifest?.static && <Wait label="Screenshot" run={() => shoot([ref])} />}
        </>
      }
    >
      <div className="play">
        <div className="card stage tall">
          <Preview
            id={doc.id}
            variant={variant}
            width={width}
            onAction={(a) => setCalls((c) => [a, ...c].slice(0, 99))}
          />
        </div>
        <Fields doc={doc} variant={variant} calls={calls} />
      </div>
      <Code id={doc.id} props={propsOf(doc, variant)} slots={doc.slots} steady />
    </Section>
  );
}

function Variant({ doc, variant }: { doc: Info; variant: string }) {
  const [code, setCode] = useState(false);
  return (
    <article id={`variant-${variant}`} className="example">
      <header>
        <h3>{variant}</h3>
        <button type="button" className="text" aria-expanded={code} onClick={() => setCode(!code)}>
          <CodeIcon />
          Code
        </button>
        <a className="text" href={docHref(doc.id, variant === "default" ? undefined : variant)}>
          <Pencil />
          Edit
        </a>
      </header>
      <div className="card stage">
        <Preview id={doc.id} variant={variant} />
      </div>
      {code && <Code id={doc.id} props={propsOf(doc, variant)} slots={doc.slots} />}
    </article>
  );
}

type Entry = { id: string; label: string; deep?: boolean };

/** The page's parts. Links would change the route, so these scroll instead. */
function Contents({ entries }: { entries: Entry[] }) {
  const [on, setOn] = useState(entries[0]?.id);
  const ids = entries.map((x) => x.id).join(" ");
  useEffect(() => {
    const seen = new Map<string, boolean>();
    const order = ids.split(" ");
    // The part nearest the top of the window, under the bar, is the one being read.
    const o = new IntersectionObserver(
      (es) => {
        for (const e of es) seen.set(e.target.id, e.isIntersecting);
        const first = order.find((id) => seen.get(id));
        if (first) setOn(first);
      },
      { rootMargin: "-60px 0px -55% 0px" },
    );
    for (const id of order) {
      const el = document.getElementById(id);
      if (el) o.observe(el);
    }
    return () => o.disconnect();
  }, [ids]);
  return (
    <aside className="toc" aria-label="On this page">
      <p>On this page</p>
      {entries.map((x) => (
        <button
          key={x.id}
          type="button"
          className={x.deep ? "deep" : undefined}
          aria-current={x.id === on || undefined}
          onClick={() =>
            document.getElementById(x.id)?.scrollIntoView({ behavior: "smooth", block: "start" })
          }
        >
          {x.label}
        </button>
      ))}
    </aside>
  );
}

export function Component({ id, variant = "default" }: { id: string; variant?: string | undefined }) {
  const { docs, manifest, shots } = useStore();
  const doc = docs?.find((d) => d.id === id);
  if (!doc?.variants.includes(variant))
    return (
      <p className="pad" role="alert">
        {doc ? `${id} has no variant ${variant}.` : `No doc named ${id}.`}{" "}
        <a href={doc ? docHref(id) : "#/"}>{doc ? `Open ${id}` : "All components"}</a>
      </p>
    );
  const error = doc.error ?? manifest?.docs[id]?.error ?? manifest?.error;
  const others = doc.variants.filter((v) => v !== variant);
  const mine = shots.filter((s) => s.ref.split(":")[0] === id);
  const entries: Entry[] = error
    ? []
    : [
        { id: "playground", label: "Playground" },
        ...(others.length ? [{ id: "variants", label: "Variants" }] : []),
        ...others.map((v) => ({ id: `variant-${v}`, label: v, deep: true })),
      ];
  if (mine.length)
    entries.push(
      { id: "screenshots", label: "Screenshots" },
      ...groupShots(mine).map((g) => ({ id: `shots-${g.key}`, label: g.label, deep: true })),
    );
  return (
    <div className="doc">
      <div className="doc-body">
        <header className="head">
          <h1 className="name">{id}</h1>
          <p>
            {doc.path} · {doc.platforms.join(", ")}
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
              <Section id="variants" title="Variants">
                <div className="examples">
                  {others.map((v) => (
                    <Variant key={v} doc={doc} variant={v} />
                  ))}
                </div>
              </Section>
            )}
          </>
        )}
        {mine.length > 0 && (
          <Section
            id="screenshots"
            title="Screenshots"
            tools={
              !manifest?.static && (
                <Wait
                  label="Recapture all"
                  run={() => shoot(doc.variants.map((v) => (v === "default" ? id : `${id}:${v}`)))}
                />
              )
            }
          >
            <ShotGroups shots={mine} live={!manifest?.static} />
          </Section>
        )}
      </div>
      {entries.length > 1 && <Contents entries={entries} />}
    </div>
  );
}
