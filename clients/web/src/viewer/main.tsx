// The human's view of the docs. Unstyled on purpose until a design is picked.
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Component } from "./component";
import { Compare, Index, Shots, Status } from "./pages";
import { docHref, startStore, useStore } from "./state";

const read = () => location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);

function useRoute(): string[] {
  const [route, set] = useState(read);
  useEffect(() => {
    const on = () => set(read());
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return route;
}

function Page({ route }: { route: string[] }) {
  const [name = "", id, variant] = route;
  if (!name) return <Index />;
  if (name === "c" && id) return <Component key={`${id}:${variant}`} id={id} variant={variant} />;
  if (name === "compare") return <Compare id={id} />;
  if (name === "shots") return <Shots />;
  if (name === "status") return <Status />;
  return <p role="alert">No such page.</p>;
}

function App() {
  const { docs, manifest, online, error } = useStore();
  const route = useRoute();
  return (
    <>
      <nav>
        <a href="#/">case</a> <a href="#/compare">Compare</a>{" "}
        {!manifest?.static && (
          <>
            <a href="#/shots">Shots</a> <a href="#/status">Status</a>
          </>
        )}
        <ul>
          {[...new Set(docs?.map((d) => d.id))].map((id) => (
            <li key={id}>
              <a href={docHref(id)} aria-current={route[1] === id ? "page" : undefined}>
                {id}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {!online && <p role="status">{docs ? "Server stopped. Reconnecting…" : "Connecting…"}</p>}
      {error && <p role="alert">{error}</p>}
      {manifest?.error && <pre role="alert">{manifest.error}</pre>}
      {docs && <Page route={route} />}
    </>
  );
}

const root = document.createElement("div");
document.body.append(root);
createRoot(root).render(<App />);
startStore().catch((e: Error) => {
  root.textContent = e.message;
});
