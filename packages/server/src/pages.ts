// Markdown pages from the `docs` globs: the viewer lists them by folder, beside the components.
import { basename } from "node:path";
import type { DocPage, Infer } from "@motus-kit/case";
import { displayPath } from "./bundle";
import type { Config } from "./config";
import { isPage, listFiles } from "./discover";
import { readPage } from "./page";

type Page = Infer<typeof DocPage>;

/** Front matter's `title`, else the first `# Heading`, else the file's name. */
export function toPage(path: string, text: string): Page {
  const { meta = {}, guide = "", description } = readPage(text);
  const title =
    meta.title || /^#[ \t]+(.+)$/m.exec(guide)?.[1]?.trim() || basename(path).replace(/(\.doc)?\.md$/, "");
  const folder = meta.folder?.replace(/^\/+|\/+$/g, "");
  const order = Number.parseFloat(meta.order ?? "");
  return {
    path,
    title,
    ...(folder ? { folder } : {}),
    ...(Number.isFinite(order) ? { order } : {}),
    body: description ? `${description}\n\n${guide}` : guide,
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

  /** True when a page was added, saved or removed. */
  async changed(files: string[]): Promise<boolean> {
    const hits = files.filter((f) => this.#pages.has(f) || isPage(this.config, f));
    await Promise.all(hits.map((f) => this.#read(f)));
    return hits.length > 0;
  }

  async #read(file: string): Promise<void> {
    const text = await Bun.file(file)
      .text()
      .catch(() => undefined);
    if (text === undefined || !isPage(this.config, file)) this.#pages.delete(file);
    else this.#pages.set(file, toPage(displayPath(this.config.root, file), text));
  }

  /** By order, then title. */
  list(): Page[] {
    const key = (p: Page) => p.order ?? Number.POSITIVE_INFINITY;
    return [...this.#pages.values()].sort((a, b) => key(a) - key(b) || a.title.localeCompare(b.title));
  }
}
