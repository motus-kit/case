// The browser bundle: one entry per doc plus a main entry, so a doc's rev is the hash of what it loads.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { Infer, Manifest } from "@motus-kit/case";
import type { BuildOutput, BunPlugin } from "bun";
import { buildError, displayPath } from "./bundle";
import { type Config, projectOf, site } from "./config";
import { isDoc } from "./discover";
import { hash } from "./util";

export type ManifestData = Infer<typeof Manifest>;
type WebEntry = { id: string; file: string };
type Built = { files: Map<string, Blob>; manifest: ManifestData; inputs: Map<string, number> };
type Outputs = NonNullable<BuildOutput["metafile"]>["outputs"];

export const FAILED = "(failed build)";
const MAIN = "case-main";
const found = new Map<string, string>();
export const find = (spec: string, from: string): string => {
  const key = `${spec} ${from}`;
  const hit = found.get(key);
  if (hit && existsSync(hit)) return hit;
  try {
    const path = Bun.resolveSync(spec, from);
    found.set(key, path);
    return path;
  } catch {
    // A React Native app doesn't install case-web; the viewer is built from case's own.
    if (spec.startsWith("@motus-kit/case-web/") && from !== import.meta.dir)
      return find(spec, import.meta.dir);
    throw new Error(`cannot find ${spec.split("/").slice(0, 2).join("/")} from ${from}; install it there`);
  }
};

const REACT = ["react", "react/jsx-runtime", "react/jsx-dev-runtime", "react-dom", "react-dom/client"];

/** Bun's resolver can answer "not found" while a build reads the same folders, so ask before building. */
function resolveEarly(root: string): void {
  try {
    find("@motus-kit/case", dirname(find("@motus-kit/case-web/frame", root)));
    for (const spec of REACT) find(spec, root);
  } catch {
    // The build reports it.
  }
}

/** React refuses to run beside a react-dom of another version, and the page stays blank. */
export function sameReact(root: string): void {
  const v = (name: string): string | undefined =>
    JSON.parse(readFileSync(find(`${name}/package.json`, root), "utf8")).version;
  let react: string | undefined, dom: string | undefined;
  try {
    [react, dom] = [v("react"), v("react-dom")];
  } catch {} // Not installed: the build says so.
  if (react !== dom)
    throw new Error(`react ${react} and react-dom ${dom} differ; install react-dom@${react}`);
}

/** One React and one case core, whoever imports them. */
function singletons(config: Config, main: string): BunPlugin {
  const web = find("@motus-kit/case-web/frame", config.root);
  return {
    name: "case-web",
    setup(b) {
      b.onResolve({ filter: /^react(-dom)?(\/.*)?$/ }, (a) => ({ path: find(a.path, config.root) }));
      b.onResolve({ filter: /^@motus-kit\/case$/ }, (a) => ({ path: find(a.path, dirname(web)) }));
      b.onResolve({ filter: /^case-main$/ }, () => ({ path: "case-main", namespace: "case" }));
      // Each doc also exports what it imports, so JSX typed in the viewer can use the same names.
      b.onLoad({ filter: /\.tsx$/ }, async (a) => {
        const source = await Bun.file(a.path).text();
        if (!isDoc(config, a.path)) return { contents: source, loader: "tsx" };
        const scope = `export const __caseScope = { ${scopeOf(source, "tsx").join(", ")} };`;
        return { contents: `${source}\n${scope}\n`, loader: "tsx" };
      });
      b.onLoad({ filter: /.*/, namespace: "case" }, () => ({
        contents: main,
        loader: "js",
        resolveDir: config.root,
      }));
    },
  };
}

/** Names a module's imports bind as values; transpiling drops type-only ones. */
export function scopeOf(source: string, loader: "ts" | "tsx" | "js" | "jsx" = "tsx"): string[] {
  const names: string[] = [];
  const js = new Bun.Transpiler({ loader, trimUnusedImports: true }).transformSync(source);
  for (const [, clause = ""] of js.matchAll(/^\s*import\s+(?!type\b)([\w$*\s{},]+?)\s+from\s+["']/gm)) {
    const braced = /\{([^}]*)\}/.exec(clause)?.[1] ?? "";
    for (const part of clause.replace(/\{[^}]*\}/, "").split(",")) {
      const name = /^(?:\*\s*as\s+)?([\w$]+)$/.exec(part.trim())?.[1];
      if (name) names.push(name);
    }
    for (const part of braced.split(",").map((p) => p.trim())) {
      if (part && !part.startsWith("type ")) names.push(part.split(/\s+as\s+/).at(-1) ?? part);
    }
  }
  return [...new Set(names)];
}

const naming = {
  entry: "[name]-[hash].[ext]",
  chunk: "chunk-[hash].[ext]",
  asset: "[name]-[hash].[ext]",
};

async function run(config: Config, entries: string[], prod: boolean, main = ""): Promise<BuildOutput> {
  return Bun.build({
    entrypoints: entries,
    target: "browser",
    splitting: true,
    metafile: true,
    throw: false,
    minify: prod,
    sourcemap: prod ? "none" : "external",
    root: config.root,
    naming,
    define: { "process.env.NODE_ENV": JSON.stringify(prod ? "production" : "development") },
    plugins: [singletons(config, main)],
  });
}

const base = (p: string) => p.slice(p.lastIndexOf("/") + 1);

function outputs(r: BuildOutput): { files: Map<string, Blob>; meta: Outputs } {
  return { files: new Map(r.outputs.map((o) => [base(o.path), o])), meta: r.metafile?.outputs ?? {} };
}

/** metafile paths are relative to cwd; absolute ones survive resolve(). */
const inputFiles = (r: BuildOutput) =>
  Object.keys(r.metafile?.inputs ?? {})
    .map((f) => resolve(process.cwd(), f))
    .filter((f) => !f.includes("/node_modules/") && existsSync(f));

const mtime = (f: string): number => {
  try {
    return statSync(f).mtimeMs;
  } catch {
    return -1;
  }
};

/** Public files and their folders: a folder's mtime moves when a file comes or goes. */
function publicFiles(root: string): string[] {
  const dir = join(root, "public");
  if (!existsSync(dir)) return [];
  return [dir, ...readdirSync(dir, { recursive: true }).map((f) => join(dir, String(f)))].sort();
}

export class Web {
  #current: Built | undefined;
  #previous: Built | undefined;
  #viewer: { files: Map<string, Blob>; js: string; css?: string } | undefined;
  #rev = 0;

  constructor(
    private readonly config: Config,
    private readonly prod = false,
  ) {
    resolveEarly(config.root);
  }

  get manifest(): ManifestData {
    return this.#current?.manifest ?? { rev: "0", main: "", docs: {}, ...site(this.config) };
  }

  file(name: string): Blob | undefined {
    // One build back, so a page that is mid-swap still finds its files.
    return this.#current?.files.get(name) ?? this.#previous?.files.get(name) ?? this.#viewer?.files.get(name);
  }

  files(): Map<string, Blob> {
    return new Map([...(this.#viewer?.files ?? []), ...(this.#current?.files ?? [])]);
  }

  uses(file: string): boolean {
    const inputs = this.#current?.inputs;
    return Boolean(inputs && (inputs.has(file) || displayPath(this.config.root, file).startsWith("public/")));
  }

  /** Source files that changed on disk since the last build. A failed build is always dirty. */
  dirty(): string[] {
    if (!this.#current) return ["(no build)"];
    const m = this.#current.manifest;
    const failed = m.error || Object.values(m.docs).some((d) => d.error);
    const changed = [...this.#current.inputs].filter(([f, at]) => mtime(f) !== at).map(([f]) => f);
    return changed.length || !failed ? changed : [FAILED];
  }

  /** True when the result differs from the last build. */
  async build(docs: WebEntry[]): Promise<boolean> {
    const started = Date.now();
    const next = await this.#bundle(docs).catch((e: Error): Built => {
      const manifest = { ...this.manifest, error: e.message };
      return { files: new Map(this.#current?.files), manifest, inputs: new Map(this.#current?.inputs) };
    });
    for (const f of next.inputs.keys()) {
      const at = mtime(f);
      // Saved while building: we can't tell which text was read, so it stays dirty.
      next.inputs.set(f, at >= started ? -2 : at);
    }
    const same = JSON.stringify({ ...next.manifest, rev: "" });
    if (this.#current && same === JSON.stringify({ ...this.manifest, rev: "" })) {
      this.#current = { ...next, manifest: this.manifest };
      return false;
    }
    next.manifest.rev = String(++this.#rev);
    this.#previous = this.#current;
    this.#current = next;
    return true;
  }

  async #bundle(docs: WebEntry[]): Promise<Built> {
    const { providers, root, projects } = this.config;
    // A repo's root may not install React; the first project that does decides.
    const from = [root, ...projects.map((p) => p.root)].find((d) =>
      existsSync(join(d, "node_modules/react")),
    );
    sameReact(from ?? root);
    const frame = find("@motus-kit/case-web/frame", from ?? root);
    // The root's provider, then each project's inside it.
    const list = [providers.web, ...projects.map((p) => p.providers.web)];
    const imports = list.map((p, i) => (p ? `import * as P${i} from ${JSON.stringify(p.file)};` : ""));
    const ref = (i: number) => (list[i] ? `P${i}${list[i]?.read}` : "undefined");
    const arg = projects.length
      ? `[${[ref(0), ...projects.map((_, i) => `compose(${ref(0)}, ${ref(i + 1)})`)].join(", ")}]`
      : ref(0);
    const css = this.config.css.map((f) => `import ${JSON.stringify(f)};`).join(" ");
    const main = `import { boot, compose } from ${JSON.stringify(frame)}; ${css} ${imports.join(" ")} boot(${arg});`;
    const go = (d: WebEntry[]) => run(this.config, [MAIN, ...d.map((x) => x.file)], this.prod, main);
    const failed: ManifestData["docs"] = {};
    let r = await go(docs);
    if (!r.success) {
      const alone = await run(this.config, [MAIN], this.prod, main);
      if (!alone.success) throw new Error(this.#message(alone));
      // Find the docs that fail on their own, and build the rest.
      const each = await Promise.all(docs.map((d) => run(this.config, [d.file], this.prod)));
      each.forEach((x, i) => {
        const id = docs[i]?.id;
        if (!x.success && id) failed[id] = { rev: "error", error: this.#message(x) };
      });
      r = await go(docs.filter((d) => !failed[d.id]));
      if (!r.success) throw new Error(this.#message(r));
    }
    return this.#collect(r, docs, failed);
  }

  #collect(r: BuildOutput, docs: WebEntry[], failed: ManifestData["docs"]): Built {
    const { files, meta } = outputs(r);
    const manifest: ManifestData = { rev: "0", main: "", docs: { ...failed }, ...site(this.config) };
    const assets = publicFiles(this.config.root);
    if (assets.length) manifest.assets = hash(assets.map((f) => [f, mtime(f)]).join()).slice(0, 8);
    const byFile = new Map(docs.map((d) => [d.file, d.id]));
    const entries: [string, { js: string; css?: string }][] = [];
    for (const [path, o] of Object.entries(meta)) {
      if (!o.entryPoint || !path.endsWith(".js")) continue;
      const out = { js: base(path), ...(o.cssBundle ? { css: base(o.cssBundle) } : {}) };
      if (o.entryPoint.endsWith("case-main")) {
        manifest.main = out.js;
        if (out.css) manifest.css = out.css;
      } else entries.push([byFile.get(resolve(process.cwd(), o.entryPoint)) ?? "", out]);
    }
    for (const [id, out] of entries.sort(([a], [b]) => (a < b ? -1 : 1))) {
      if (!id) continue;
      const rev = hash(
        [out.js, out.css ?? "", manifest.main, manifest.css ?? "", manifest.assets ?? ""].join(),
      ).slice(0, 8);
      const project = projectOf(this.config, docs.find((d) => d.id === id)?.file ?? "");
      const provider = project ? this.config.projects.indexOf(project) + 1 : 0;
      manifest.docs[id] = { rev, ...out, ...(provider ? { provider } : {}) };
    }
    const inputs = new Map([...inputFiles(r), ...assets].map((f) => [f, 0]));
    // Files of failed docs aren't in this build: watch the docs, and what the last build read, so a fix is seen.
    for (const d of docs) if (failed[d.id]) inputs.set(d.file, 0);
    if (Object.keys(failed).length) for (const f of this.#current?.inputs.keys() ?? []) inputs.set(f, 0);
    return { files, manifest, inputs };
  }

  #message(r: BuildOutput): string {
    return buildError(r.logs).replaceAll(`${this.config.root}/`, "");
  }

  /** The viewer app is ours, so it is built once per server. */
  async viewer(): Promise<{ js: string; css?: string }> {
    if (this.#viewer) return this.#viewer;
    const r = await run(this.config, [find("@motus-kit/case-web/viewer", this.config.root)], true);
    if (!r.success) throw new Error(this.#message(r));
    const { files, meta } = outputs(r);
    const entry = Object.entries(meta).find(([p, o]) => o.entryPoint && p.endsWith(".js"));
    const css = entry?.[1].cssBundle;
    this.#viewer = { files, js: base(entry?.[0] ?? ""), ...(css ? { css: base(css) } : {}) };
    return this.#viewer;
  }
}

export const page = (title: string, js: string, css?: string, about?: string): string =>
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title>${
    about ? `<meta name="description" content="${Bun.escapeHTML(about)}">` : ""
  }${css ? `<link rel="stylesheet" href="./${css}">` : ""}<body><script type="module" src="./${js}"></script></body></html>`;
