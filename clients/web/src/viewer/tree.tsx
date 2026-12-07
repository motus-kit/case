// The sidebar: Markdown pages and components, in the folders they name.
import { Contents, type Entry } from "./component";
import { blocks, Markdown, plain } from "./markdown";
import { MdLink } from "./raw";
import { docHref, type Info, type Page, pageHref, useStore } from "./state";

type Item = { href: string; label: string; on: boolean; bad: boolean; order?: number | undefined };
type Folder = { name: string; items: Item[]; folders: Folder[] };

const sort = (items: Item[]) =>
  items.sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9) || a.label.localeCompare(b.label));

/** Folder "A/B" is B inside A. Components with none go in Components, pages with none at the top. */
function tree(pages: Page[], docs: Info[], route: string[], query: string, bad: (id: string) => boolean) {
  const root: Folder = { name: "", items: [], folders: [] };
  const at = (path: string | undefined): Folder => {
    let f = root;
    for (const name of (path ?? "").split("/").filter(Boolean)) {
      let next = f.folders.find((x) => x.name === name);
      if (!next) {
        next = { name, items: [], folders: [] };
        f.folders.push(next);
      }
      f = next;
    }
    return f;
  };
  const hit = (label: string) => label.toLowerCase().includes(query.toLowerCase());
  // A page and its `.md` are the same page here.
  const here = route
    .slice(1)
    .join("/")
    .replace(/(\.md)?$/, ".md");
  for (const p of pages)
    if (hit(p.title))
      at(p.folder).items.push({
        href: pageHref(p.path),
        label: p.title,
        on: route[0] === "d" && here === p.path,
        bad: false,
        order: p.order,
      });
  const seen = new Set<string>();
  for (const d of docs) {
    if (seen.has(d.id) || !hit(d.id)) continue;
    seen.add(d.id);
    const on = route[0] === "c" && route[1] === d.id;
    at(d.folder ?? "Components").items.push({ href: docHref(d.id), label: d.id, on, bad: bad(d.id) });
  }
  const tidy = (f: Folder): Folder => {
    const folders = f.folders.map(tidy).filter((x) => x.items.length || x.folders.length);
    // Components first, as before; the rest A–Z.
    folders.sort(
      (a, b) => +(b.name === "Components") - +(a.name === "Components") || a.name.localeCompare(b.name),
    );
    return { ...f, items: sort(f.items), folders };
  };
  return tidy(root);
}

const link = (i: Item) => (
  <a key={i.href} href={i.href} aria-current={i.on ? "page" : undefined}>
    {i.label}
    {i.bad && <i title="Has an error" />}
  </a>
);

function Branch({ f }: { f: Folder }) {
  return (
    <details className="folder" open>
      <summary>{f.name}</summary>
      <div>
        {f.items.map(link)}
        {f.folders.map((s) => (
          <Branch key={s.name} f={s} />
        ))}
      </div>
    </details>
  );
}

export function Tree({ route, query }: { route: string[]; query: string }) {
  const { docs = [], pages = [], manifest } = useStore();
  const bad = (id: string) => Boolean(manifest?.docs[id]?.error ?? docs.some((d) => d.id === id && d.error));
  // The home component is the home page, not one of the components.
  const listed = docs.filter((d) => d.id !== manifest?.home);
  const root = tree(pages, listed, route, query, bad);
  if (!root.items.length && !root.folders.length) return <p className="muted none">No matches</p>;
  // A filter opens every folder again, so nothing it finds is hidden.
  return (
    <div key={query ? "q" : ""}>
      {root.items.map(link)}
      {root.folders.map((f) => (
        <Branch key={f.name} f={f} />
      ))}
    </div>
  );
}

/** A Markdown page from the `docs` globs. */
export function DocPage({ path }: { path: string }) {
  const { pages, manifest } = useStore();
  const page = pages?.find((p) => p.path === path);
  if (!pages) return null;
  if (!page)
    return (
      <p className="pad" role="alert">
        No page {path}. <a href="#/components">All components</a>
      </p>
    );
  // Its ## and ### headings, for the column on the right.
  const entries: Entry[] = blocks(page.body).flatMap((b) =>
    b.kind === "h" && (b.level === 2 || b.level === 3)
      ? [{ id: b.id, label: plain(b.text), deep: b.level === 3 }]
      : [],
  );
  return (
    <div className="doc doc-page">
      <article className="doc-body">
        <header className="hero">
          <div className="crumbs">
            {page.folder
              ?.split("/")
              .filter(Boolean)
              .map((f) => (
                <span key={f}>
                  {f}
                  <span aria-hidden="true"> /</span>
                </span>
              ))}
            <code>{page.path}</code>
            <MdLink href={`${pageHref(page.path)}.md`} />
          </div>
          <h1>{page.title}</h1>
        </header>
        <div className="pad">
          <Markdown text={page.body} shift={0} ids />
        </div>
      </article>
      {entries.length > 1 && <Contents key={path} entries={entries} />}
    </div>
  );
}
