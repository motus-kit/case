// Every page as plain Markdown, for agents: its address with `.md` on the end shows only the text.
// A static build and the server also have each as a file, `d/<path>.md` and `c/<id>.md`, listed in `llms.txt`.
import { docMarkdown, faceOf, pageMarkdown } from "@motus-kit/case";
import { useStore } from "./state";

/** In a page's header, on the right: the page as plain text. */
export const MdLink = ({ href }: { href: string }) => (
  <a className="chip md-link" href={`${href}.md`} title="This page as plain Markdown, for agents">
    See as md
  </a>
);

/** The whole screen is the Markdown, nothing else, like a .txt file. */
export function Plain({ kind, path }: { kind: string; path: string }) {
  const { docs, pages } = useStore();
  const id = path.slice(0, -3);
  const doc = kind === "c" ? docs?.find((d) => d.id === id) : undefined;
  const page = kind === "d" ? pages?.find((p) => p.path === path) : undefined;
  const text = doc ? docMarkdown(doc, faceOf(doc)) : page ? pageMarkdown(page) : `No page ${path}.`;
  return docs && <pre className="plain">{text}</pre>;
}
