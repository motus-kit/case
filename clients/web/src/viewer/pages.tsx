import { type ReactNode, useEffect, useState } from "react";
import { Check, Refresh } from "./icons";
import { Failed, Preview } from "./preview";
import { accept, capturing, docHref, type ShotData, shoot, shotSrc, useStore } from "./state";
import { DocPage } from "./tree";
import { Waves } from "./waves";

type Phase = "idle" | "busy" | "done" | "failed";

export function Wait(p: {
  label: string;
  doing?: string;
  did?: string;
  run(): Promise<void>;
  icon?: ReactNode;
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [width, setWidth] = useState<number>();
  const go = (e: { currentTarget: HTMLButtonElement }) => {
    setWidth(e.currentTarget.offsetWidth);
    setPhase("busy");
    p.run().then(
      () => setPhase("done"),
      () => setPhase("failed"),
    );
  };
  useEffect(() => {
    if (phase !== "done" && phase !== "failed") return;
    const t = setTimeout(() => setPhase("idle"), phase === "done" ? 1400 : 2400);
    return () => clearTimeout(t);
  }, [phase]);
  const busy = phase === "busy";
  const text = { idle: p.label, busy: p.doing ?? `${p.label}…`, done: p.did ?? "Done", failed: "Failed" }[
    phase
  ];
  if (p.icon)
    return (
      <button
        type="button"
        className="again"
        data-phase={phase}
        disabled={busy}
        onClick={go}
        aria-label={p.label}
        title={phase === "idle" ? p.label : text}
        aria-busy={busy}
      >
        {phase === "done" ? <Check /> : p.icon}
      </button>
    );
  return (
    <button
      type="button"
      className="button"
      data-phase={phase}
      disabled={busy}
      aria-busy={busy}
      onClick={go}
      style={phase === "idle" ? undefined : { minWidth: width }}
    >
      {busy && <span className="spinner" aria-hidden />}
      {phase === "done" && <Check />}
      <span aria-live="polite">{text}</span>
    </button>
  );
}

// Shots are 2x, with a margin that `size` leaves out, so the picture sets its own size.
const Picture = ({ shot, path, cut }: { shot: ShotData; path: string; cut?: number }) => (
  <img
    srcSet={`${shotSrc(shot, path)} 2x`}
    alt={`${shot.target} ${shot.ref}`}
    loading="lazy"
    style={cut === undefined ? undefined : { clipPath: `inset(0 0 0 ${cut}%)` }}
  />
);

/** Was under now, now cut away to the slider: was on its left, now on its right. */
function Swipe({ shot }: { shot: ShotData }) {
  const [at, setAt] = useState(50);
  return (
    <div className="swipe">
      <Picture shot={shot} path={shot.baseline ?? ""} />
      <Picture shot={shot} path={shot.path ?? ""} cut={at} />
      <input type="range" aria-label="Was to now" value={at} onChange={(e) => setAt(+e.target.value)} />
    </div>
  );
}

const VIEWS = { Now: "path", Was: "baseline", Split: "both", Swipe: "swipe", Diff: "diff" } as const;
const percent = (r: number) => `${(r * 100).toFixed(r < 0.01 ? 2 : r < 0.1 ? 1 : 0)}%`;

export function Figure({ shot, again }: { shot: ShotData; again?: boolean }) {
  const [id = "", variant] = shot.ref.split(":");
  const [view, setView] = useState<keyof typeof VIEWS>("Now");
  const { diff } = shot;
  const busy = capturing(useStore().busy, shot);
  const path = !diff || view === "Now" ? shot.path : view === "Was" ? shot.baseline : diff.path;
  const two = diff && shot.baseline && shot.path;
  const split = two && view === "Split";
  return (
    <figure>
      <figcaption>
        <a href={docHref(id, variant)}>{shot.ref}</a>
        <span className="muted">{shot.size?.join("×")}</span>
        {again && (
          <Wait
            label={`Recapture ${shot.ref}`}
            did="Captured"
            run={() => shoot([shot.ref], [shot.target])}
            icon={<Refresh />}
          />
        )}
      </figcaption>
      {diff && (
        <div className="changed">
          <span className="badge">{percent(diff.ratio)} changed</span>
          <fieldset className="seg" aria-label="Show">
            {(Object.keys(VIEWS) as (keyof typeof VIEWS)[])
              .filter((v) => v !== "Diff" || diff.path)
              .map((v) => (
                <button key={v} type="button" aria-pressed={v === view} onClick={() => setView(v)}>
                  {v}
                </button>
              ))}
          </fieldset>
          {again && (
            <Wait
              label="Accept"
              doing="Accepting…"
              did="Accepted"
              run={() => accept([shot.ref], [shot.target], shot.device ?? "")}
            />
          )}
        </div>
      )}
      <div className="stage" aria-busy={busy}>
        {two && view === "Swipe" ? (
          <Swipe shot={shot} />
        ) : split ? (
          <div className="split">
            {(["Was", "Now"] as const).map((v) => (
              <div key={v}>
                <Picture shot={shot} path={(v === "Was" ? shot.baseline : shot.path) ?? ""} />
                <span className="muted">{v}</span>
              </div>
            ))}
          </div>
        ) : (
          path && <Picture shot={shot} path={path} />
        )}
        {busy && <span className="spinner" role="status" aria-label="Capturing" />}
      </div>
      {shot.error && <p className="failed">{shot.error.message.split("\n")[0]}</p>}
    </figure>
  );
}

const PLATFORM: Record<string, string> = { web: "Web", ios: "iOS", android: "Android" };

export function groupShots(shots: ShotData[]) {
  type Group = { key: string; label: string; target: string; device: string; shots: ShotData[] };
  const groups = new Map<string, Group>();
  for (const s of shots) {
    const key = s.device ? `${s.target}-${s.device}` : s.target;
    const label = [PLATFORM[s.target] ?? s.target, s.device].filter(Boolean).join(" · ");
    const g = groups.get(key) ?? { key, label, target: s.target, device: s.device ?? "", shots: [] };
    g.shots.push(s);
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label));
}

const changed = (shots: ShotData[]) => shots.filter((s) => s.diff).map((s) => s.ref);

export function ShotGroups({ shots, live }: { shots: ShotData[]; live: boolean }) {
  return groupShots(shots).map((g) => (
    <section key={g.key} id={`shots-${g.key}`} aria-label={g.label} className="shot-group">
      <header>
        <h3>{g.label}</h3>
        <span className="muted">{g.shots.length}</span>
        {live && g.shots.some((s) => s.diff) && (
          <Wait
            label="Accept all"
            doing="Accepting…"
            did="Accepted"
            run={() => accept(changed(g.shots), [g.target], g.device)}
          />
        )}
        {live && (
          <Wait
            label="Recapture"
            doing="Capturing…"
            did="Captured"
            run={() =>
              shoot(
                g.shots.map((s) => s.ref),
                [g.target],
              )
            }
          />
        )}
      </header>
      <div className="grid cards">
        {g.shots.map((s) => (
          <Figure key={s.target + (s.device ?? "") + s.ref} shot={s} again={live} />
        ))}
      </div>
    </section>
  ));
}

/** Columns a tile takes: as wide as its component, two for one that fills its tile. Only grows, so a tile never flips back and forth. */
function span(id: string, width: number, fills: boolean): number {
  spanned[id] = Math.max(spanned[id] ?? 1, fills ? 2 : width > 540 ? 3 : width > 260 ? 2 : 1);
  return spanned[id];
}

/** Spans outlive the index, so coming back to it lays the tiles out as they were, without a jump. */
const spanned: Record<string, number> = {};

/** `home` in the config: the page the site opens on, a Markdown page or a component on its own. */
export function Home({ home }: { home: string }) {
  const { docs } = useStore();
  if (home.endsWith(".md")) return <DocPage path={home} />;
  if (docs && !docs.some((d) => d.id === home))
    return <Failed message={`No doc named ${home}, the config's home.`} />;
  return (
    <>
      <Waves />
      <div className="home">
        <Preview id={home} variant="default" />
      </div>
    </>
  );
}

export function Index({ query, clear }: { query: string; clear(): void }) {
  const { docs = [], manifest } = useStore();
  const [spans, setSpans] = useState<Record<string, number>>(() => ({ ...spanned }));
  const list = docs.filter(
    (d) => d.id !== manifest?.home && d.id.toLowerCase().includes(query.toLowerCase()),
  );
  if (!docs.some((d) => d.id !== manifest?.home))
    return (
      <p className="pad">
        No docs yet. Add <code>Button.doc.tsx</code> next to a component.
      </p>
    );
  if (!list.length)
    return (
      <p className="pad">
        No component matches “{query}”.{" "}
        <button type="button" className="link" onClick={clear}>
          Clear filter
        </button>
      </p>
    );
  return (
    <div className={manifest?.rows ? "grid tiles rows" : "grid tiles"}>
      {list.map((d) => (
        <article key={d.path} className={`tile w${spans[d.id] ?? 1}`}>
          <header>
            <h3>
              {/* Stretched over the whole tile, so the tile is the link. */}
              <a href={docHref(d.id)}>{d.id}</a>
            </h3>
          </header>
          {/* A look, not a control: Tab goes tile to tile. */}
          <div className="stage" inert>
            {d.error ? (
              <Failed message={d.error} />
            ) : (
              <Preview
                id={d.id}
                variant="default"
                onSize={(w, fills) => {
                  const n = span(d.id, w, fills);
                  setSpans((s) => (s[d.id] === n ? s : { ...s, [d.id]: n }));
                }}
              />
            )}
          </div>
        </article>
      ))}
    </div>
  );
}
