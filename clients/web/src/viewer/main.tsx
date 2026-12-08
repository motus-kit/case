import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Component } from "./component";
import { Close, GitHub, Menu, Monitor, Moon, Sun } from "./icons";
import { LOGO } from "./logo";
import { MODES, setMode, useMode } from "./mode";
import { Home, Index } from "./pages";
import { Palette } from "./palette";
import { Plain } from "./raw";
import { dismiss, startStore, useStore } from "./state";
import { DocPage, Tree } from "./tree";
import "./viewer.css";
import "./controls.css";

/** A bad escape, like a pasted `100%`, reads as typed rather than blanking the page. */
const decode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};
const read = () => location.hash.replace(/^#\/?/, "").split("/").map(decode);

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

function Page({ route, query, find }: { route: string[]; query: string; find(q: string): void }) {
  const { manifest } = useStore();
  const [name = "", id, variant] = route;
  const home = manifest?.home;
  if (!name && home) return <Home home={home} />;
  if (!name || name === "components") return <Index query={query} clear={() => find("")} />;
  const path = route.slice(1).join("/");
  if (name === "c" && id) return <Component key={id} id={id} variant={variant} />;
  if (name === "d" && id) return <DocPage path={`${path}.md`} />;
  return (
    <p className="pad" role="alert">
      No such page. <a href={home ? "#/components" : "#/"}>All components</a>
    </p>
  );
}

const MODE_ICONS = { system: Monitor, light: Sun, dark: Moon };
const label = (m: string) => m[0]?.toUpperCase() + m.slice(1);

function Mode() {
  const mode = useMode();
  return (
    <fieldset className="seg icons" aria-label="Color mode">
      {MODES.map((m) => {
        const Icon = MODE_ICONS[m];
        return (
          <button
            key={m}
            type="button"
            aria-label={label(m)}
            title={label(m)}
            aria-pressed={m === mode}
            onClick={() => setMode(m)}
          >
            <Icon />
          </button>
        );
      })}
    </fieldset>
  );
}

const logo = `data:image/svg+xml,${encodeURIComponent(LOGO)}`;

function Nav({ route, query, find }: { route: string[]; query: string; find(q: string): void }) {
  const home = useStore().manifest?.home;
  const at = route[0] ?? "";
  return (
    <nav>
      <input
        className="input"
        type="search"
        placeholder="Filter"
        aria-label="Filter pages and components"
        value={query}
        onChange={(e) => find(e.target.value)}
      />
      {home && (
        <a href="#/" aria-current={at ? undefined : "page"}>
          Home
        </a>
      )}
      <a
        href={home ? "#/components" : "#/"}
        aria-current={at === "components" || (!at && !home) ? "page" : undefined}
      >
        Components
      </a>
      <Tree route={route} query={query} />
    </nav>
  );
}

function App() {
  const { docs, manifest, online, error } = useStore();
  const { version, github } = manifest ?? {};
  const route = useRoute();
  const [query, find] = useState("");
  const [menu, setMenu] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new page closes the menu
  useEffect(() => setMenu(false), [route]);
  const [kind = "", ...rest] = route;
  const path = rest.join("/");
  if ((kind === "c" || kind === "d") && path.endsWith(".md")) return <Plain kind={kind} path={path} />;
  return (
    <div className="app" data-menu={menu || undefined}>
      <header className="top">
        <a className="brand" href="#/">
          <img src={logo} alt="" width="22" height="22" />
          case
        </a>
        <button
          type="button"
          className="input icon menu"
          aria-label="Menu"
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
        >
          {menu ? <Close /> : <Menu />}
        </button>
        <Palette />
        <a className="input llms" href="llms.txt" title="Every page as plain Markdown, for agents">
          llms.txt
        </a>
        {version && (
          <a className="input ver" href={`https://github.com/motus-kit/case/releases/tag/v${version}`}>
            v{version}
          </a>
        )}
        {github && (
          <a className="input icon" href={github} target="_blank" rel="noreferrer" aria-label="GitHub">
            <GitHub />
          </a>
        )}
        <Mode />
      </header>
      <Nav route={route} query={query} find={find} />
      <main>
        {error && (
          <p className="failed notice" role="alert">
            <span>{error}</span>
            <button type="button" className="text" onClick={dismiss}>
              Dismiss
            </button>
          </p>
        )}
        {manifest?.error && (
          <pre className="failed" role="alert">
            {manifest.error}
          </pre>
        )}
        {docs && <Page route={route} query={query} find={find} />}
      </main>
      {/* Over the page, so losing the server never moves it. */}
      {!online && (
        <p className="toast" role="status">
          <span aria-hidden="true" />
          {docs ? "Server stopped. Reconnecting…" : "Connecting…"}
        </p>
      )}
    </div>
  );
}

const icon = Object.assign(document.createElement("link"), {
  rel: "icon",
  type: "image/svg+xml",
  href: logo,
});
document.head.append(icon);
const root = document.createElement("div");
document.body.append(root);
createRoot(root).render(<App />);
startStore().catch((e: Error) => {
  root.textContent = e.message;
});
