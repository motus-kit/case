import { existsSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { defineConfig, type UserConfig } from "@motus-kit/case";
import { bundle, run, stubModule } from "./bundle";
import { listFiles, matches } from "./discover";

/** A provider: the file, and how its module reads it (`.default`, or `.default.web.provider` in the config). */
export type Provider = { file: string; read: string };
export type Providers = { web?: Provider; "react-native"?: Provider };
/** A folder below the root with its own case.config: its docs, out folder and providers. */
export type Project = { root: string; path: string; docs: DocGlob[]; out: string; providers: Providers };
/** A docs glob, split where its wildcards start: files are listed below `base` and matched against `glob`. */
export type DocGlob = { base: string; glob: string };
export type Config = {
  root: string;
  path?: string;
  docs: DocGlob[];
  ignore: string[];
  out: string;
  port: number | "auto";
  providers: Providers;
  /** Configs found below the root. Their docs are shown here too, in their own providers inside the root's. */
  projects: Project[];
  idle: { server: number; browser: number };
  browser: string;
};

/** The server's own settings: `casekit start --<name>`, and their defaults. */
export const FLAGS = {
  port: "auto",
  out: "",
  "idle-server": "30m",
  "idle-browser": "5m",
  browser: "pinned",
};
export type Flags = Partial<Record<keyof typeof FLAGS, string>>;

export const IGNORE = [
  "node_modules",
  ".git",
  "build",
  "dist",
  "Pods",
  "DerivedData",
  ".gradle",
  ".case",
  "__screenshots__",
];
const NAMES = ["case.config.tsx", "case.config.ts"];

function findConfig(cwd: string): string | undefined {
  for (let dir = resolve(cwd); ; dir = dirname(dir)) {
    const hit = NAMES.map((n) => join(dir, n)).find((p) => existsSync(p));
    if (hit || dir === dirname(dir)) return hit;
  }
}

/** "30m", "5s", "off" → milliseconds. Off is Infinity. */
export function duration(s: string): number {
  if (s === "off") return Number.POSITIVE_INFINITY;
  const m = /^(\d+(?:\.\d+)?)(ms|s|m|h)$/.exec(s);
  if (!m) throw new Error(`bad duration "${s}"; use 500ms, 30s, 5m, 1h or off`);
  return Number(m[1]) * { ms: 1, s: 1000, m: 60_000, h: 3_600_000 }[m[2] as "ms" | "s" | "m" | "h"];
}

async function readConfig(path: string): Promise<UserConfig> {
  const core = { __esModule: true, defineConfig };
  const { code } = await bundle(path);
  const mod = run(code, { mod: (p) => (p === "@motus-kit/case" ? core : stubModule(p)) });
  if (!mod.default || typeof mod.default !== "object")
    throw new Error(`${path}: no default export; write \`export default defineConfig({})\``);
  return mod.default as UserConfig;
}

function providersOf(user: UserConfig, root: string, path?: string): Providers {
  const provider = (key: "web" | "reactNative"): Provider | undefined => {
    const p = user[key]?.provider;
    if (typeof p === "string") return { file: resolve(root, p), read: ".default" };
    if (typeof p === "function" && path) return { file: path, read: `.default.${key}.provider` };
    return undefined;
  };
  const web = provider("web");
  const native = provider("reactNative");
  return { ...(web ? { web } : {}), ...(native ? { "react-native": native } : {}) };
}

const DOCS = "**/*.doc.{tsx,swift,kt}";

function globsOf(docs: string | string[] | undefined, dir: string): DocGlob[] {
  return [docs ?? DOCS].flat().map((g) => {
    const parts = g.split("/");
    const i = parts.findIndex((p) => /[*?[{]/.test(p));
    const at = i < 0 ? parts.length - 1 : i;
    return { base: resolve(dir, ...parts.slice(0, at)), glob: parts.slice(at).join("/") };
  });
}

export async function loadConfig(cwd: string, explicit?: string, flags: Flags = {}): Promise<Config> {
  const path = explicit ? resolve(cwd, explicit) : findConfig(cwd);
  if (explicit && !existsSync(path ?? "")) throw new Error(`no config at ${path}`);
  const root = path ? dirname(path) : resolve(cwd);
  const user = path ? await readConfig(path) : {};
  const f = { ...FLAGS, ...flags };
  const port = f.port === "auto" ? "auto" : Number(f.port);
  if (port !== "auto" && !Number.isInteger(port))
    throw new Error(`bad port "${f.port}"; use a number or auto`);
  const config: Config = {
    root,
    ...(path ? { path } : {}),
    docs: globsOf(user.docs, root),
    ignore: user.ignore ?? IGNORE,
    out: resolve(root, f.out || user.out || ".case"),
    port,
    providers: providersOf(user, root, path),
    projects: [],
    idle: { server: duration(f["idle-server"]), browser: duration(f["idle-browser"]) },
    browser: f.browser,
  };
  // Configs below this one, found like docs are. Each adds its docs; its own projects stay its own.
  const nested = (await listFiles(config)).filter((p) => p !== path && NAMES.includes(basename(p)));
  for (const p of nested) {
    if (nested.some((q) => q !== p && dirname(q) === dirname(p) && q.endsWith("x"))) continue; // .tsx wins
    const dir = dirname(p);
    const sub = await readConfig(p);
    const docs = globsOf(sub.docs, dir);
    config.projects.push({
      root: dir,
      path: p,
      docs,
      out: resolve(dir, sub.out || ".case"),
      providers: providersOf(sub, dir, p),
    });
    config.docs.push(...docs.filter((d) => !config.docs.some((c) => c.base === d.base && c.glob === d.glob)));
  }
  return config;
}

/** The project a file belongs to: of those whose globs match it, the one whose glob starts closest. */
export function projectOf(config: Config, file: string): Project | undefined {
  let best: Project | undefined;
  let depth = -1;
  for (const p of config.projects)
    for (const d of p.docs)
      if (d.base.length > depth && matches([d], file)) [best, depth] = [p, d.base.length];
  return best;
}

/** Stable per project, so apps find the server across restarts. */
export function autoPort(root: string): number {
  let h = 5381;
  for (let i = 0; i < root.length; i++) h = (Math.imul(h, 33) ^ root.charCodeAt(i)) >>> 0;
  return 41000 + (h % 1000);
}

export function showConfig({ docs, idle, projects, ...c }: Config) {
  const span = (n: number) => (Number.isFinite(n) ? `${n / 1000}s` : "off");
  return {
    ...c,
    docs: docs.map((d) => join(relative(c.root, d.base), d.glob)),
    ...(projects.length ? { projects: projects.map((p) => p.root) } : {}),
    idle: { server: span(idle.server), browser: span(idle.browser) },
  };
}
