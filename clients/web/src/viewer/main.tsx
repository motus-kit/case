// The human's view of the docs.
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Component } from "./component";
import { MODES, setMode, useMode } from "./mode";
import { Compare, Index, Shots } from "./pages";
import { docHref, startStore, useStore } from "./state";
import "./viewer.css";
import "./controls.css";

const read = () => location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);

function useRoute(): string[] {
  const [route, set] = useState(read);
  useEffect(() => {
    const on = () => {
      set(read());
      scrollTo(0, 0);
    };
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return route;
}

function Page({ route, query }: { route: string[]; query: string }) {
  const [name = "", id, variant] = route;
  if (!name) return <Index query={query} />;
  if (name === "c" && id) return <Component key={id} id={id} variant={variant} />;
  if (name === "compare") return <Compare id={id} />;
  if (name === "shots") return <Shots />;
  return (
    <p className="pad" role="alert">
      No such page.
    </p>
  );
}

function Mode() {
  const mode = useMode();
  return (
    <fieldset className="seg" aria-label="Color mode">
      {MODES.map((m) => (
        <button key={m} type="button" aria-pressed={m === mode} onClick={() => setMode(m)}>
          {m}
        </button>
      ))}
    </fieldset>
  );
}

function Nav({ route, query, find }: { route: string[]; query: string; find(q: string): void }) {
  const { docs = [], manifest } = useStore();
  const link = (href: string, label: string, on: boolean, bad = false) => (
    <a key={href} href={href} aria-current={on ? "page" : undefined}>
      {label}
      {bad && <i title="Has an error" />}
    </a>
  );
  const ids = [...new Set(docs.map((d) => d.id))];
  return (
    <nav>
      <input
        className="input"
        type="search"
        placeholder="Filter"
        aria-label="Filter components"
        value={query}
        onChange={(e) => find(e.target.value)}
      />
      {link("#/", "Overview", !route[0])}
      {!manifest?.static && link("#/compare", "Compare", route[0] === "compare")}
      {!manifest?.static && link("#/shots", "Screenshots", route[0] === "shots")}
      <h2>Components</h2>
      {ids
        .filter((id) => id.toLowerCase().includes(query.toLowerCase()))
        .map((id) => {
          const bad = manifest?.docs[id]?.error ?? docs.some((d) => d.id === id && d.error);
          return link(docHref(id), id, route[0] === "c" && route[1] === id, Boolean(bad));
        })}
    </nav>
  );
}

function App() {
  const { docs, manifest, online, error } = useStore();
  const route = useRoute();
  const [query, find] = useState("");
  const [menu, setMenu] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new page closes the menu
  useEffect(() => setMenu(false), [route]);
  return (
    <div className="app" data-menu={menu || undefined}>
      <header className="top">
        <a className="brand" href="#/">
          case
        </a>
        <button type="button" className="text menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
          {menu ? "Close" : "Menu"}
        </button>
        <Mode />
      </header>
      <Nav route={route} query={query} find={find} />
      <main>
        {!online && (
          <p className="note" role="status">
            {docs ? "Server stopped. Reconnecting…" : "Connecting…"}
          </p>
        )}
        {error && (
          <p className="failed" role="alert">
            {error}
          </p>
        )}
        {manifest?.error && (
          <pre className="failed" role="alert">
            {manifest.error}
          </pre>
        )}
        {docs && <Page route={route} query={query} />}
      </main>
    </div>
  );
}

const root = document.createElement("div");
document.body.append(root);
createRoot(root).render(<App />);
startStore().catch((e: Error) => {
  root.textContent = e.message;
});
