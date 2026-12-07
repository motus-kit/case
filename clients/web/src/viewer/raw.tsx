// A page as plain Markdown, at its address with `.md` on the end, for agents reading the site.
import { docMarkdown, faceOf, pageMarkdown } from "@motus-kit/case";
import { useStore } from "./state";

/** In a page's header: the way to its Markdown. */
export const MdLink = ({ href }: { href: string }) => (
  <a className="chip" href={href} title="This page as plain Markdown, for agents">
    .md
  </a>
);

/** `kind` is "c" for a component, "d" for a Markdown page; `path` ends in `.md`. */
export function Raw({ kind, path }: { kind: string; path: string }) {
  const { docs, pages, manifest } = useStore();
  const id = path.replace(/\.md$/, "");
  const doc = kind === "c" ? docs?.find((d) => d.id === id) : undefined;
  const page = kind === "d" ? pages?.find((p) => p.path === path) : undefined;
  const text = doc ? docMarkdown(doc, faceOf(doc)) : page && pageMarkdown(page);
  if (!text)
    return (
      <p className="pad" role="alert">
        No page {path}. <a href="#/components">All components</a>
      </p>
    );
  const back = kind === "c" ? `#/c/${encodeURIComponent(id)}` : `#/d/${id}`;
  // The files are only in a static build; a live server has `casekit inspect --md`.
  const file = `${kind}/${path}`;
  return (
    <div className="raw-page">
      <p className="raw-note">
        Plain Markdown, for agents. Every page has one: add <code>.md</code> to its address.{" "}
        {manifest?.static ? (
          <>
            As a file: <a href={file}>{file}</a> · every page: <a href="llms.txt">llms.txt</a>.
          </>
        ) : (
          <>
            From a terminal: <code>casekit inspect --md</code>.
          </>
        )}{" "}
        <a href={back}>Rendered page</a>
      </p>
      <pre className="raw">{text}</pre>
    </div>
  );
}
