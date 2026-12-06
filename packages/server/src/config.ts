import { existsSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";
import { defineConfig, type UserConfig, VERSION } from "@motus-kit/case";
import { bundle, run, stubModule } from "./bundle";
import { listFiles, matches } from "./discover";

/** A provider: the file, and how its module reads it (`.default`, or `.default.web.provider` in the config). */
export type Provider = { file: string; read: string };
export type Providers = { web?: Provider; "react-native"?: Provider };
/** A folder below the root with its own case.config: its component docs, out folder and providers. */
export type Project = {
  root: string;
  path: string;
  components: DocGlob[];
  out: string;
  providers: Providers;
};
/** A glob, split where its wildcards start: files are listed below `base` and matched against `glob`. */
export type DocGlob = { base: string; glob: string };
export type Config = {
  root: string;
  path?: string;
  /** Component docs: `.doc.tsx`, `.doc.swift`, `.doc.kt`. */
  components: DocGlob[];
  /** Markdown pages. */
  docs: DocGlob[];
  ignore: string[];
  out: string;
  port: number | "auto";
  providers: Providers;
  /** Stylesheets from `web.css`, this config's and those below it. */
  css: string[];
  /** How Components lays out its tiles. */
  tiles: "grid" | "rows";
  /** The page the site opens on: a Markdown page's path from the root, or a component doc's name. */
  home?: string;
  /** The site's meta description. */
  description?: string;
  /** The header's GitHub link. */
  github?: string;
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

/** `docs` once meant component docs; those globs now go in `components`. */
function checkDocs(user: UserConfig, path: string): void {
  if ([user.docs ?? []].flat().some((g) => /\.(tsx|swift|kt)\b|\{tsx/.test(g)))
    throw new Error(
      `${path}: \`docs\` is for Markdown pages now; rename it to \`components\` for .doc.tsx files`,
    );
}

async function readConfig(path: string): Promise<UserConfig> {
  const core = { __esModule: true, defineConfig };
  const { code } = await bundle(path);
  const mod = run(code, { mod: (p) => (p === "@motus-kit/case" ? core : stubModule(p)) });
  if (!mod.default || typeof mod.default !== "object")
    throw new Error(`${path}: no default export; write \`export default defineConfig({})\``);
  checkDocs(mod.default as UserConfig, path);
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

const cssOf = (user: UserConfig, root: string): string[] =>
  [user.web?.css ?? []].flat().map((f) => resolve(root, f));

const COMPONENTS = "**/*.doc.{tsx,swift,kt}";

function globsOf(globs: string | string[] | undefined, dir: string): DocGlob[] {
  return [globs ?? []].flat().map((g) => {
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
    components: globsOf(user.components ?? COMPONENTS, root),
    docs: globsOf(user.docs, root),
    ignore: user.ignore ?? IGNORE,
    out: resolve(root, f.out || user.out || ".case"),
    port,
    providers: providersOf(user, root, path),
    css: cssOf(user, root),
    tiles: user.tiles === "rows" ? "rows" : "grid",
    // A page as the viewer names it: from the root, so `./docs/a.md` works too.
    ...(user.home
      ? { home: user.home.endsWith(".md") ? relative(root, resolve(root, user.home)) : user.home }
      : {}),
    ...(user.description ? { description: user.description } : {}),
    ...(user.github ? { github: user.github } : {}),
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
    const components = globsOf(sub.components ?? COMPONENTS, dir);
    config.projects.push({
      root: dir,
      path: p,
      components,
      out: resolve(dir, sub.out || ".case"),
      providers: providersOf(sub, dir, p),
    });
    config.css.push(...cssOf(sub, dir));
    const add = (to: DocGlob[], gs: DocGlob[]) =>
      to.push(...gs.filter((d) => !to.some((c) => c.base === d.base && c.glob === d.glob)));
    add(config.components, components);
    add(config.docs, globsOf(sub.docs, dir));
  }
  return config;
}

/** The project a file belongs to: of those whose globs match it, the one whose glob starts closest. */
export function projectOf(config: Config, file: string): Project | undefined {
  let best: Project | undefined;
  let depth = -1;
  for (const p of config.projects)
    for (const d of p.components)
      if (d.base.length > depth && matches([d], file)) [best, depth] = [p, d.base.length];
  return best;
}

/** Stable per project, so apps find the server across restarts. */
export function autoPort(root: string): number {
  let h = 5381;
  for (let i = 0; i < root.length; i++) h = (Math.imul(h, 33) ^ root.charCodeAt(i)) >>> 0;
  return 41000 + (h % 1000);
}

export function showConfig({ components, docs, idle, projects, ...c }: Config) {
  const span = (n: number) => (Number.isFinite(n) ? `${n / 1000}s` : "off");
  const show = (gs: DocGlob[]) => gs.map((d) => join(relative(c.root, d.base), d.glob));
  return {
    ...c,
    components: show(components),
    docs: show(docs),
    ...(projects.length ? { projects: projects.map((p) => p.root) } : {}),
    idle: { server: span(idle.server), browser: span(idle.browser) },
  };
}

/** The config's say in how the viewer looks, sent with every manifest. */
export const site = ({ tiles, home, github }: Config) => ({
  ...(tiles === "rows" ? { rows: true } : {}),
  ...(home ? { home } : {}),
  ...(github ? { github } : {}),
  version: VERSION,
});
