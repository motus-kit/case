// Bundle a user module to one CJS string without loading its components (docs/design/spikes/compiled-plugin.md).
import { existsSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import type { BunPlugin } from "bun";

const REAL = ["", ".ts", ".mts", ".js", ".mjs", ".json", "/index.ts", "/index.js"];
const STUB = "case-stub:";
const LIST_AFTER = 16;
/** macOS file names ignore case and normalization, and lists must not miss what a stat would find. */
const fold = (name: string) => name.normalize().toLowerCase();
const isReal = (p: string) => /\.(m?ts|m?js|json)$/.test(p) && existsSync(p) && statSync(p).isFile();

/** Folded names in a directory; undefined when unreadable. `isReal` still has the last word. */
function names(dir: string): Set<string> | undefined {
  try {
    return new Set(readdirSync(dir).map(fold));
  } catch {
    return undefined;
  }
}

/** The relative file an import really loads, or undefined to stub it; a barrel directory is listed once. */
function resolver(): (importer: string, spec: string) => string | undefined {
  const uses = new Map<string, number>();
  const lists = new Map<string, Set<string> | undefined>();
  return (importer, spec) => {
    if (!/^\.{0,2}\//.test(spec)) return undefined;
    const base = resolve(dirname(importer), spec);
    const dir = dirname(base);
    const n = (uses.get(dir) ?? 0) + 1;
    uses.set(dir, n);
    if (n === LIST_AFTER) lists.set(dir, names(dir));
    const list = lists.get(dir);
    const name = fold(basename(base));
    const listed = (ext: string) => !list || list.has(ext.startsWith("/") ? name : name + ext);
    return REAL.filter(listed)
      .map((ext) => base + ext)
      .find(isReal);
  };
}

const stubs = (): BunPlugin => ({
  name: "case-stubs",
  setup(b) {
    const realPath = resolver();
    b.onResolve({ filter: /.*/ }, (a) => {
      if (!a.importer) return undefined;
      const path = realPath(a.importer, a.path);
      if (path) return { path };
      // A static import is answered by `run`, so no module is built per component.
      if (a.kind === "import-statement") return { path: STUB + a.path, external: true };
      return { path: a.path, namespace: "case-stub" };
    });
    b.onLoad({ filter: /.*/, namespace: "case-stub" }, (a) => ({
      contents: `module.exports = __case.mod(${JSON.stringify(a.path)});`,
      loader: "js",
    }));
  },
});

export type Bundle = { code: string; inputs: string[] };

export async function bundle(file: string): Promise<Bundle> {
  const r = await Bun.build({
    entrypoints: [file],
    format: "cjs",
    target: "bun",
    throw: false,
    metafile: true,
    sourcemap: "none",
    root: "/",
    jsx: { runtime: "classic", factory: "__case.h", fragment: "__case.F" },
    plugins: [stubs()],
  });
  const out = r.outputs[0];
  if (!r.success || !out) {
    // What it failed on is an input too: fixing it must read the doc again.
    const at = r.logs.flatMap((l) => (l.position?.file ? [resolve(process.cwd(), l.position.file)] : []));
    throw Object.assign(new Error(buildError(r.logs)), { inputs: [file, ...new Set(at)] });
  }
  const inputs = Object.keys(r.metafile?.inputs ?? {}).filter((f) => !f.startsWith("case-stub:"));
  return { code: await out.text(), inputs: inputs.map((f) => resolve(process.cwd(), f)) };
}

export function buildError(logs: readonly (BuildMessage | ResolveMessage)[]): string {
  const l = logs.find((x) => x.level === "error") ?? logs[0];
  if (!l) return "build failed";
  return l.position ? `${l.message} at ${l.position.file}:${l.position.line}` : l.message;
}

type Scope = { mod(path: string): unknown };

/** Run a bundle and return its exports. `mod` supplies every stubbed import. */
export function run(code: string, scope: Scope): Record<string, unknown> {
  // One value per path, so two modules importing the same name get the same object.
  const seen = new Map<string, unknown>();
  const mod = (p: string) => {
    const path = p.startsWith(STUB) ? p.slice(STUB.length) : p;
    if (!seen.has(path)) seen.set(path, scope.mod(path));
    return seen.get(path);
  };
  // Bun wraps CJS output as "// @bun @bun-cjs\n(function(exports, require, module, …) {…})".
  const body = code.slice(code.indexOf("(function(exports"));
  const f = new Function("__case", `return ${body}`)({ mod, h: () => null, F: null });
  const module = { exports: {} as Record<string, unknown> };
  f(module.exports, mod, module, "", "");
  return module.exports;
}

/** Callable, self-returning stand-in for anything a doc imports but the server must not load. */
function stub(name: string): unknown {
  const p: unknown = new Proxy(() => p, {
    get(_, k) {
      if (k === "then") return undefined;
      if (k === "__esModule") return true;
      if (k === "toJSON") return () => ({ $value: name });
      if (k === Symbol.toPrimitive) return () => name;
      if (k === Symbol.iterator) return function* () {};
      if (k === "$value") return name;
      return p;
    },
    apply: () => p,
    construct: () => p as object,
    getPrototypeOf: () => p as object,
  });
  return p;
}

const ASSET = /\.(png|jpe?g|gif|webp|avif|svg|css|woff2?|ttf|otf|mp4|webm)$/;

export function stubModule(path: string): unknown {
  return ASSET.test(path) ? { $asset: path } : stub(path);
}

/** From the root, with ../ for a file in a shared package: never the machine's absolute path. */
export const displayPath = (root: string, file: string) => relative(root, file);
