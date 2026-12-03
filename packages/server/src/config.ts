import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { defineConfig, type UserConfig } from "@motus-kit/case";
import { bundle, run, stubModule } from "./bundle";

export type Config = {
  root: string;
  path?: string;
  roots: string[];
  match: RegExp;
  ignore: string[];
  out: string;
  port: number | "auto";
  /** The file whose default export wraps docs, or the config itself (`inline`) when it holds the provider. */
  provider?: string;
  inline?: boolean;
  /** The same for React Native docs: a file, and the expression that reads the provider from it. */
  native?: { file: string; read: string };
  idle: { server: number; browser: number };
  pages: number;
  browser: string;
  prewarm: boolean;
};
export type Flags = Partial<
  Pick<UserConfig, "out" | "port" | "pages" | "browser" | "prewarm"> & {
    idleServer: string;
    idleBrowser: string;
  }
>;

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

/** Walk up from `cwd` to the nearest config. */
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

export async function loadConfig(cwd: string, explicit?: string, flags: Flags = {}): Promise<Config> {
  const path = explicit ? resolve(cwd, explicit) : findConfig(cwd);
  if (explicit && !existsSync(path ?? "")) throw new Error(`no config at ${path}`);
  const root = path ? dirname(path) : resolve(cwd);
  const core = { __esModule: true, defineConfig };
  let user: UserConfig = {};
  if (path) {
    const { code } = await bundle(path);
    const mod = run(code, { mod: (p) => (p === "@motus-kit/case" ? core : stubModule(p)) });
    if (!mod.default || typeof mod.default !== "object")
      throw new Error(`${path}: no default export; write \`export default defineConfig({})\``);
    user = mod.default as UserConfig;
  }
  const provider = user.web?.provider;
  const native = user.reactNative?.provider;
  return {
    root,
    ...(path ? { path } : {}),
    roots: (user.docs?.roots ?? ["."]).map((r) => resolve(root, r)),
    match: user.docs?.match ?? /\.doc\.(tsx|swift|kt)$/,
    ignore: user.docs?.ignore ?? IGNORE,
    out: resolve(root, flags.out ?? user.out ?? ".case"),
    port: flags.port ?? user.port ?? "auto",
    ...(typeof provider === "string" ? { provider: resolve(root, provider) } : {}),
    ...(typeof provider === "function" && path ? { provider: path, inline: true } : {}),
    ...(typeof native === "string" ? { native: { file: resolve(root, native), read: ".default" } } : {}),
    ...(typeof native === "function" && path
      ? { native: { file: path, read: ".default.reactNative.provider" } }
      : {}),
    idle: {
      server: duration(flags.idleServer ?? user.idle?.server ?? "30m"),
      browser: duration(flags.idleBrowser ?? user.idle?.browser ?? "5m"),
    },
    pages: flags.pages ?? user.pages ?? 4,
    browser: flags.browser ?? user.browser ?? "pinned",
    prewarm: flags.prewarm ?? user.prewarm ?? true,
  };
}

/** Stable per project, so apps find the server across restarts. */
export function autoPort(root: string): number {
  let h = 5381;
  for (let i = 0; i < root.length; i++) h = (Math.imul(h, 33) ^ root.charCodeAt(i)) >>> 0;
  return 41000 + (h % 1000);
}

export function showConfig({ match, idle, ...c }: Config) {
  const span = (n: number) => (Number.isFinite(n) ? `${n / 1000}s` : "off");
  const times = { server: span(idle.server), browser: span(idle.browser) };
  return { ...c, match: match.source, idle: times };
}
