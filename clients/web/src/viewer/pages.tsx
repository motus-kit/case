import { type ReactNode, useEffect, useState } from "react";
import { Refresh } from "./icons";
import { Preview } from "./preview";
import { docHref, refreshShots, type ShotData, shoot, shotSrc, useStore } from "./state";

/** A button that is busy until its work is done. With an icon, the label is its name and the icon spins. */
export function Wait({ label, run, icon }: { label: string; run(): Promise<void>; icon?: ReactNode }) {
  const [busy, setBusy] = useState(false);
  const go = () => {
    setBusy(true);
    void run().finally(() => setBusy(false));
  };
  const named = icon ? { "aria-label": label, title: label, "aria-busy": busy } : {};
  return (
    <button type="button" className={icon ? "again" : "button"} disabled={busy} onClick={go} {...named}>
      {icon ?? (busy ? "Working…" : label)}
    </button>
  );
}

// Shots are 2x, with a margin that `size` leaves out, so the picture sets its own size.
const Picture = ({ shot }: { shot: ShotData }) => (
  <img srcSet={`${shotSrc(shot)} 2x`} alt={`${shot.target} ${shot.ref}`} loading="lazy" />
);

export function Figure({ shot, again }: { shot: ShotData; again?: boolean }) {
  const [id = "", variant] = shot.ref.split(":");
  return (
    <figure>
      <figcaption>
        <a href={docHref(id, variant)}>{shot.ref}</a>
        <span className="muted">{shot.size?.join("×")}</span>
        {again && (
          <Wait
            label={`Recapture ${shot.ref}`}
            run={() => shoot([shot.ref], [shot.target])}
            icon={<Refresh />}
          />
        )}
      </figcaption>
      <div className="stage">{shot.path && <Picture shot={shot} />}</div>
      {shot.error && <p className="failed">{shot.error.message.split("\n")[0]}</p>}
    </figure>
  );
}

const PLATFORM: Record<string, string> = { web: "Web", ios: "iOS", android: "Android" };

/** Shots by platform, then device, so one phone's run reads as one set. */
export function groupShots(shots: ShotData[]) {
  const groups = new Map<string, { key: string; label: string; target: string; shots: ShotData[] }>();
  for (const s of shots) {
    const key = s.device ? `${s.target}-${s.device}` : s.target;
    const label = [PLATFORM[s.target] ?? s.target, s.device].filter(Boolean).join(" · ");
    const g = groups.get(key) ?? { key, label, target: s.target, shots: [] };
    g.shots.push(s);
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label));
}

/** Each platform under its own heading, with a button to take its set again. */
export function ShotGroups({ shots, live }: { shots: ShotData[]; live: boolean }) {
  return groupShots(shots).map((g) => (
    <section key={g.key} id={`shots-${g.key}`} aria-label={g.label} className="shot-group">
      <header>
        <h3>{g.label}</h3>
        <span className="muted">{g.shots.length}</span>
        {live && (
          <Wait
            label="Recapture"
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

type Span = { n: number; frame: number };

/**
 * Columns a tile takes. A component that fills its tile may only be capped by it, so it gets
 * two: if it still fills once the tile has grown, it takes any width and goes back to one.
 */
function span(was: Span | undefined, width: number, frame: number, fills: boolean): Span {
  if (!fills) return { n: width > 540 ? 3 : width > 260 ? 2 : 1, frame };
  if (!was) return { n: 2, frame };
  return was.n === 2 && frame > was.frame + 40 ? { n: 1, frame } : was;
}

export function Index({ query }: { query: string }) {
  const { docs = [] } = useStore();
  const [spans, setSpans] = useState<Record<string, Span>>({});
  const list = docs.filter((d) => `${d.id} ${d.path}`.toLowerCase().includes(query.toLowerCase()));
  if (!docs.length)
    return (
      <p className="pad">
        No docs yet. Add <code>Button.doc.tsx</code> next to a component.
      </p>
    );
  if (!list.length) return <p className="pad">Nothing matches “{query}”.</p>;
  return (
    <div className="grid tiles">
      {list.map((d) => (
        <article key={d.path} className={`w${spans[d.id]?.n ?? 1}`}>
          <header>
            <h3>
              <a href={docHref(d.id)}>{d.id}</a>
            </h3>
          </header>
          <div className="stage">
            {d.error ? (
              <p className="failed">{d.error.split("\n")[0]}</p>
            ) : d.platforms.includes("web") ? (
              <Preview
                id={d.id}
                variant="default"
                onSize={(w, frame, fills) => {
                  setSpans((s) => {
                    const next = span(s[d.id], w, frame, fills);
                    return s[d.id]?.n === next.n ? s : { ...s, [d.id]: next };
                  });
                }}
              />
            ) : (
              <span className="muted">{d.platforms.join(", ")}</span>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}

export function Shots() {
  const { shots, manifest } = useStore();
  useEffect(() => void refreshShots().catch(() => {}), []);
  return (
    <>
      <header className="head">
        <h1>Screenshots</h1>
        {!manifest?.static && <Wait label="Shoot all" run={() => shoot([])} />}
      </header>
      {!shots.length && (
        <p className="pad">
          No shots yet. Run <code>casekit shot --all</code>.
        </p>
      )}
      <ShotGroups shots={shots} live={!manifest?.static} />
    </>
  );
}
