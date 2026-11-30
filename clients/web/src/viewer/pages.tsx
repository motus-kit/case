import { useEffect, useState } from "react";
import { Preview } from "./preview";
import { docHref, refreshShots, type ShotData, shoot, shotSrc, useStore } from "./state";

const TARGETS = ["web", "react-native", "ios", "android"] as const;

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

/** Every platform of one component, variant by variant. */
export function Compare({ id }: { id?: string | undefined }) {
  const { docs = [], shots } = useStore();
  const picked = docs.filter((d) => d.id === (id ?? docs[0]?.id));
  const name = picked[0]?.id;
  const on = new Set(picked.flatMap((d) => d.platforms));
  // Only the platforms this project has docs for.
  const targets = TARGETS.filter((t) => docs.some((d) => d.platforms.includes(t)));
  return (
    <>
      <header className="head">
        <h1>Compare</h1>
        <select
          className="input"
          aria-label="Component"
          value={name ?? ""}
          onChange={(e) => {
            location.hash = `#/compare/${encodeURIComponent(e.target.value)}`;
          }}
        >
          {[...new Set(docs.map((d) => d.id))].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </header>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Variant</th>
              {targets.map((t) => (
                <th key={t} scope="col">
                  {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...new Set(picked.flatMap((d) => d.variants))].map((v) => (
              <tr key={v}>
                <th scope="row">{v}</th>
                {targets.map((t) => {
                  const ref = v === "default" ? name : `${name}:${v}`;
                  const s = shots.find((x) => x.target === t && x.ref === ref && x.path);
                  const none = on.has(t) ? "No shot yet" : "No doc";
                  return <td key={t}>{s ? <Picture shot={s} /> : <span className="muted">{none}</span>}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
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
          No shots yet. Run <code>case shot --all</code>.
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
