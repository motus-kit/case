import { useEffect, useState } from "react";
import { Preview } from "./preview";
import { docHref, refreshShots, type ShotData, shoot, shotSrc, useStore } from "./state";

/** A button that is busy until its work is done. */
export function Wait({ label, run }: { label: string; run(): Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const go = () => {
    setBusy(true);
    void run().finally(() => setBusy(false));
  };
  return (
    <button type="button" className="button" disabled={busy} onClick={go}>
      {busy ? "Working…" : label}
    </button>
  );
}

// Shots are 2x, with a margin that `size` leaves out, so the picture sets its own size.
const Picture = ({ shot }: { shot: ShotData }) => (
  <img srcSet={`${shotSrc(shot)} 2x`} alt={`${shot.target} ${shot.ref}`} loading="lazy" />
);

export function Figure({ shot }: { shot: ShotData }) {
  const [id = "", variant] = shot.ref.split(":");
  return (
    <figure>
      <figcaption>
        <a href={docHref(id, variant)}>{shot.ref}</a>
        <span className="muted">
          {shot.target} {shot.size?.join("×")}
        </span>
      </figcaption>
      <div className="stage">{shot.path && <Picture shot={shot} />}</div>
      {shot.error && <p className="failed">{shot.error.message.split("\n")[0]}</p>}
    </figure>
  );
}

export function Index({ query }: { query: string }) {
  const { docs = [] } = useStore();
  const list = docs.filter((d) => `${d.id} ${d.path}`.toLowerCase().includes(query.toLowerCase()));
  if (!docs.length)
    return (
      <p className="pad">
        No docs yet. Add <code>Button.doc.tsx</code> next to a component.
      </p>
    );
  if (!list.length) return <p className="pad">Nothing matches “{query}”.</p>;
  return (
    <div className="grid">
      {list.map((d) => (
        <article key={d.path}>
          <header>
            <h3>
              <a href={docHref(d.id)}>{d.id}</a>
            </h3>
          </header>
          <div className="stage">
            {d.error ? (
              <p className="failed">{d.error.split("\n")[0]}</p>
            ) : d.platforms.includes("web") ? (
              <Preview id={d.id} variant="default" />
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
  const { shots } = useStore();
  useEffect(() => void refreshShots().catch(() => {}), []);
  return (
    <>
      <header className="head">
        <h1>Screenshots</h1>
        <Wait label="Shoot all" run={() => shoot([])} />
      </header>
      {!shots.length && (
        <p className="pad">
          No shots yet. Run <code>casekit shot --all</code>.
        </p>
      )}
      <div className="grid">
        {shots.map((s) => (
          <Figure key={s.target + s.ref} shot={s} />
        ))}
      </div>
    </>
  );
}
