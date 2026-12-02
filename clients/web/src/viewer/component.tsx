// One component, as a design system page: playground, variants, screenshots, and a contents list.
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Api, Head } from "./about";
import { Code } from "./code";
import { Fields, propsOf } from "./fields";
import { CodeIcon, Fit, Laptop, Pencil, Phone, Tablet } from "./icons";
import { Inline, Markdown } from "./markdown";
import { groupShots, ShotGroups, Wait } from "./pages";
import { type Called, Preview } from "./preview";
import { layout, type Part } from "./sections";
import { docHref, type Info, shoot, trySetProps, useStore } from "./state";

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
function Section(p: {
  id: string;
  title: ReactNode;
  tools?: ReactNode;
  lead?: string;
  children?: ReactNode;
}) {
  return (
    <section id={p.id} aria-label={p.id} className="section">
      <header className="section-head">
        <h2>{p.title}</h2>
        {p.tools}
      </header>
      {p.lead && <Markdown text={p.lead} shift={0} />}
      {p.children}
    </section>
  );
}

function Playground({ doc, variant, lead }: { doc: Info; variant: string; lead: string }) {
  const { manifest } = useStore();
  const [width, setWidth] = useState<number>();
  const [calls, setCalls] = useState<Called[]>([]);
  const ref = variant === "default" ? doc.id : `${doc.id}:${variant}`;
  return (
    <Section
      id="playground"
      lead={lead}
      title={
        <>
          Playground
          {variant !== "default" && <small>{variant}</small>}
        </>
      }
      tools={
        <div className="tools">
          <Widths width={width} set={setWidth} />
          {!manifest?.static && (
            <Wait label="Screenshot" doing="Capturing…" did="Captured" run={() => shoot([ref])} />
          )}
        </div>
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
      <Code
        id={doc.id}
        props={propsOf(doc, variant)}
        fills={doc.fills}
        steady
        edit={(props) => trySetProps({ id: doc.id, variant }, props)}
      />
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
      {code && <Code id={doc.id} props={propsOf(doc, variant)} fills={doc.fills} />}
    </article>
  );
}

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

type Entry = { id: string; label: string; deep?: boolean };

const LABEL = { playground: "Playground", variants: "Variants", api: "API", screenshots: "Screenshots" };
const name = (p: Part) => p.title || (p.part ? LABEL[p.part] : "");

/** The page's parts. Links would change the route, so these scroll instead. */
function Contents({ entries }: { entries: Entry[] }) {
  const [on, setOn] = useState(entries[0]?.id);
  const picked = useRef<string>(undefined);
  // One string for the effect to depend on; JSON, since a variant's name may have spaces.
  const ids = JSON.stringify(entries.map((x) => x.id));
  useEffect(() => {
    const order = JSON.parse(ids) as string[];
    // The last part whose top has passed under the bar. At the bottom, parts too short to
    // get there are read too, so the last one on screen wins.
    const pick = () => {
      if (picked.current) return setOn(picked.current);
      const tops = order.map((id) => [id, document.getElementById(id)?.getBoundingClientRect().top] as const);
      const end = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
      const line = end ? innerHeight - 40 : 80;
      const passed = tops.filter(([, top]) => top !== undefined && top <= line);
      setOn(passed.at(-1)?.[0] ?? order[0]);
    };
    // A click holds its part until the reader scrolls themselves.
    const free = () => {
      picked.current = undefined;
    };
    pick();
    addEventListener("scroll", pick, { capture: true, passive: true });
    addEventListener("resize", pick);
    for (const e of ["wheel", "touchstart", "keydown"]) addEventListener(e, free, { passive: true });
    return () => {
      removeEventListener("scroll", pick, { capture: true });
      removeEventListener("resize", pick);
      for (const e of ["wheel", "touchstart", "keydown"]) removeEventListener(e, free);
    };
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
          onClick={() => {
            picked.current = x.id;
            setOn(x.id);
            document
              .getElementById(x.id)
              ?.scrollIntoView({ behavior: calm() ? "auto" : "smooth", block: "start" });
          }}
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
  const types = doc.types ?? [];
  const mine = shots.filter((s) => s.ref.split(":")[0] === id);
  const { intro, parts } = layout(doc.guide, doc.accessibility);
  // A part with nothing to show is left out, unless the doc wrote under it. A doc that failed keeps
  // its text and screenshots, not the parts that render it.
  const has = {
    playground: true,
    variants: others.length > 0,
    api: types.length > 0,
    screenshots: mine.length > 0,
  };
  const live = (p: Part) => !!p.part && (p.part === "screenshots" || !error);
  const shown = parts.filter((p) => !!p.text || (live(p) && has[p.part ?? "api"]));
  const entries: Entry[] = shown.flatMap((p) => [
    { id: p.id, label: name(p) },
    ...(p.part === "variants" && live(p)
      ? others.map((v) => ({ id: `variant-${v}`, label: v, deep: true }))
      : []),
    ...(p.part === "screenshots"
      ? groupShots(mine).map((g) => ({ id: `shots-${g.key}`, label: g.label, deep: true }))
      : []),
  ]);
  const render = (p: Part): ReactNode => {
    const title = name(p);
    if (!live(p)) return <Section key={p.id} id={p.id} title={<Inline text={title} />} lead={p.text} />;
    if (p.part === "playground")
      return <Playground key={`p${variant}`} doc={doc} variant={variant} lead={p.text} />;
    if (p.part === "variants")
      return (
        <Section key={p.id} id={p.id} title={title} lead={p.text}>
          {others.length > 0 && (
            <div className="examples">
              {others.map((v) => (
                <Variant key={v} doc={doc} variant={v} />
              ))}
            </div>
          )}
        </Section>
      );
    if (p.part === "api")
      return (
        <Section key={p.id} id={p.id} title={title} lead={p.text}>
          {types.length > 0 && <Api types={types} />}
        </Section>
      );
    if (p.part === "screenshots")
      return (
        <Section
          key={p.id}
          id={p.id}
          title={title}
          lead={p.text}
          tools={
            !manifest?.static && (
              <Wait
                label="Recapture all"
                doing="Capturing…"
                did="Captured"
                run={() => shoot(doc.variants.map((v) => (v === "default" ? id : `${id}:${v}`)))}
              />
            )
          }
        >
          <ShotGroups shots={mine} live={!manifest?.static} />
        </Section>
      );
    return null;
  };
  return (
    <div className="doc">
      <div className="doc-body">
        <Head doc={doc}>{intro && <Markdown text={intro} shift={1} />}</Head>
        {error && (
          <pre className="failed" role="alert">
            {error}
          </pre>
        )}
        {shown.map(render)}
      </div>
      {entries.length > 1 && <Contents entries={entries} />}
    </div>
  );
}
