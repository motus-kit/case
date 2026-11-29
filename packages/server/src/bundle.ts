// Bundle a user module to one CJS string without loading its components (docs/spikes/compiled-plugin.md).
import { existsSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { BunPlugin } from "bun";

const REAL = ["", ".ts", ".mts", ".js", ".mjs", ".json", "/index.ts", "/index.js"];
const isReal = (p: string) => /\.(m?ts|m?js|json)$/.test(p) && existsSync(p) && statSync(p).isFile();

/** A relative .ts/.js/.json file loads for real. Components, packages and assets are stubbed. */
export function realPath(importer: string, spec: string): string | undefined {
  if (!/^\.{0,2}\//.test(spec)) return undefined;
  const base = resolve(dirname(importer), spec);
  return REAL.map((ext) => base + ext).find(isReal);
}

const stubs: BunPlugin = {
  name: "case-stubs",
  setup(b) {
    b.onResolve({ filter: /.*/ }, (a) => {
      if (!a.importer) return undefined;
      const path = realPath(a.importer, a.path);
      return path ? { path } : { path: a.path, namespace: "case-stub" };
    });
    b.onLoad({ filter: /.*/, namespace: "case-stub" }, (a) => ({
      contents: `module.exports = __case.mod(${JSON.stringify(a.path)});`,
      loader: "js",
    }));
  },
};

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
    plugins: [stubs],
  });
  const out = r.outputs[0];
  if (!r.success || !out) throw new Error(buildError(r.logs));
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
  // Bun wraps CJS output as "// @bun @bun-cjs\n(function(exports, require, module, …) {…})".
  const body = code.slice(code.indexOf("(function(exports"));
  const f = new Function("__case", `return ${body}`)({ ...scope, h: () => null, F: null });
  const module = { exports: {} as Record<string, unknown> };
  f(module.exports, scope.mod, module, "", "");
  return module.exports;
}

/** Callable, self-returning stand-in for anything a doc imports but the server must not load. */
export function stub(name: string): unknown {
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

export const displayPath = (root: string, file: string) =>
  file.startsWith(join(root, "/")) ? file.slice(root.length + 1) : file;
