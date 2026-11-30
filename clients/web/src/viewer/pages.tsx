import { useEffect, useState } from "react";
import { Preview } from "./preview";
import { docHref, refreshShots, refreshStatus, shoot, shotSrc, useStore } from "./state";

const TARGETS = ["web", "react-native", "ios", "android"] as const;

export function Index() {
  const { docs = [] } = useStore();
  const [q, setQ] = useState("");
  const list = docs.filter((d) => `${d.id} ${d.path}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <main>
      <h1>Components</h1>
      <input type="search" placeholder="Filter" value={q} onChange={(e) => setQ(e.target.value)} />
      {!docs.length && <p>No docs yet. Add a Button.doc.tsx next to a component.</p>}
      {docs.length > 0 && !list.length && <p>Nothing matches “{q}”.</p>}
      {list.map((d) => (
        <article key={d.path}>
          <h2>
            <a href={docHref(d.id)}>{d.id}</a>
          </h2>
          <p>
            {d.platforms.join(", ")} · {d.variants.length} variant{d.variants.length === 1 ? "" : "s"}
          </p>
          {d.error ? (
            <p role="alert">{d.error}</p>
          ) : (
            d.platforms.includes("web") && <Preview id={d.id} variant="default" width={d.width} />
          )}
        </article>
      ))}
    </main>
  );
}

/** Every platform of one component, variant by variant. */
export function Compare({ id }: { id?: string | undefined }) {
  const { docs = [], shots } = useStore();
  const picked = docs.filter((d) => d.id === (id ?? docs[0]?.id));
  const variants = [...new Set(picked.flatMap((d) => d.variants))];
  const on = new Set(picked.flatMap((d) => d.platforms));
  return (
    <main>
      <h1>Compare</h1>
      <select
        value={picked[0]?.id ?? ""}
        onChange={(e) => {
          location.hash = `#/compare/${encodeURIComponent(e.target.value)}`;
        }}
      >
        {[...new Set(docs.map((d) => d.id))].map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
      <table border={1}>
        <thead>
          <tr>
            <th />
            {TARGETS.map((t) => (
              <th key={t}>{t}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {variants.map((v) => (
            <tr key={v}>
              <th scope="row">{v}</th>
              {TARGETS.map((t) => {
                const ref = v === "default" ? picked[0]?.id : `${picked[0]?.id}:${v}`;
                const s = shots.find((x) => x.target === t && x.ref === ref && x.path);
                const none = on.has(t) ? "no shot yet" : "no doc";
                return (
                  <td key={t}>
                    {s ? <img src={shotSrc(s)} alt={`${t} ${v}`} width={(s.size?.[0] ?? 0) / 2} /> : none}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}

export function Shots() {
  const { shots } = useStore();
  useEffect(() => void refreshShots().catch(() => {}), []);
  return (
    <main>
      <h1>Shots</h1>
      <button type="button" onClick={() => shoot([])}>
        Shoot all
      </button>
      {!shots.length && <p>No shots yet. Run case shot --all.</p>}
      {shots.map((s) => (
        <figure key={s.target + s.ref}>
          {s.path && <img src={shotSrc(s)} alt={s.ref} width={(s.size?.[0] ?? 0) / 2} loading="lazy" />}
          <figcaption>
            <a href={docHref(...(s.ref.split(":") as [string, string?]))}>{s.ref}</a> {s.target}{" "}
            {s.size?.join("x")} {s.ms}ms rev {s.rev} {s.error?.message.split("\n")[0]}
          </figcaption>
        </figure>
      ))}
    </main>
  );
}

export function Status() {
  const { status, logs } = useStore();
  const [level, setLevel] = useState("");
  useEffect(() => {
    const load = () => void refreshStatus().catch(() => {});
    load();
    const timer = setInterval(load, 2000);
    return () => clearInterval(timer);
  }, []);
  const lines = logs.filter((l) => !level || l.level === level);
  return (
    <main>
      <h1>Status</h1>
      {status && (
        <p>
          case {status.version} · {status.root} · {status.docs} docs · rev {status.rev} · browser{" "}
          {status.browser} · queue {status.queue}
        </p>
      )}
      <h2>Clients</h2>
      <ul>
        {status?.clients.map((c) => (
          <li key={c.id}>
            {c.id} {c.target} {c.device ?? c.role} rev {c.rev}
          </li>
        ))}
      </ul>
      <h2>Log</h2>
      <select value={level} onChange={(e) => setLevel(e.target.value)}>
        <option value="">all</option>
        {["error", "warn", "info"].map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
      <pre>
        {lines
          .map((l) => `${l.time.slice(11, 19)} ${l.level} ${l.verb} ${l.text}`)
          .reverse()
          .join("\n")}
      </pre>
    </main>
  );
}
