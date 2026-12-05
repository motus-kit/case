// Markdown pages from the `docs` globs: the viewer lists them by folder, beside the components.
import { basename } from "node:path";
import type { DocPage, Infer } from "@motus-kit/case";
import { displayPath } from "./bundle";
import type { Config } from "./config";
import { isPage, listFiles } from "./discover";
import { readPage } from "./page";

type Page = Infer<typeof DocPage>;

/** Front matter's `title`, else the first `# Heading` (left out of the body), else the file's name. */
export function toPage(path: string, text: string): Page {
  const { meta = {}, guide = "", description } = readPage(text);
  const heading = /^#[ \t]+(.+)\n?/m.exec(guide);
  const title = meta.title || heading?.[1]?.trim() || basename(path).replace(/(\.doc)?\.md$/, "");
  const body = heading?.[1]?.trim() === title ? guide.replace(heading[0], "") : guide;
  const order = Number.parseFloat(meta.order ?? "");
  return {
    path,
    title,
    ...(meta.folder ? { folder: meta.folder } : {}),
    ...(Number.isFinite(order) ? { order } : {}),
    body: description ? `${description}\n\n${body}` : body,
  };
}

export class Pages {
  #pages = new Map<string, Page>();
  constructor(private readonly config: Config) {}

  async scan(): Promise<void> {
    const files = (await listFiles(this.config)).filter((f) => isPage(this.config, f));
    this.#pages.clear();
    await Promise.all(files.map((f) => this.#read(f)));
  }

  /** The pages added, saved or removed, by path from the root. */
  async changed(files: string[]): Promise<string[]> {
    const hits = files.filter((f) => this.#pages.has(f) || isPage(this.config, f));
    await Promise.all(hits.map((f) => this.#read(f)));
    return hits.map((f) => displayPath(this.config.root, f));
  }

  async #read(file: string): Promise<void> {
    const text = await Bun.file(file)
      .text()
      .catch(() => undefined);
    if (text === undefined || !isPage(this.config, file)) this.#pages.delete(file);
    else this.#pages.set(file, toPage(displayPath(this.config.root, file), text));
  }

  list(): Page[] {
    return [...this.#pages.values()];
  }
}
