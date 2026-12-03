import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { defineConfig, type UserConfig } from "@motus-kit/case";
import { bundle, run, stubModule } from "./bundle";

/** A provider: the file, and how its module reads it (`.default`, or `.default.web.provider` in the config). */
export type Provider = { file: string; read: string };
export type Config = {
  root: string;
  path?: string;
  roots: string[];
  match: RegExp;
  ignore: string[];
  out: string;
  port: number | "auto";
  providers: { web?: Provider; "react-native"?: Provider };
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
  const f = { ...FLAGS, ...flags };
  const provider = (key: "web" | "reactNative"): Provider | undefined => {
    const p = user[key]?.provider;
    if (typeof p === "string") return { file: resolve(root, p), read: ".default" };
    if (typeof p === "function" && path) return { file: path, read: `.default.${key}.provider` };
    return undefined;
  };
  const port = f.port === "auto" ? "auto" : Number(f.port);
  if (port !== "auto" && !Number.isInteger(port))
    throw new Error(`bad port "${f.port}"; use a number or auto`);
  const web = provider("web");
  const native = provider("reactNative");
  return {
    root,
    ...(path ? { path } : {}),
    roots: (user.docs?.roots ?? ["."]).map((r) => resolve(root, r)),
    match: user.docs?.match ?? /\.doc\.(tsx|swift|kt)$/,
    ignore: user.docs?.ignore ?? IGNORE,
    out: resolve(root, f.out || user.out || ".case"),
    port,
    providers: { ...(web ? { web } : {}), ...(native ? { "react-native": native } : {}) },
    idle: { server: duration(f["idle-server"]), browser: duration(f["idle-browser"]) },
    browser: f.browser,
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
  return { ...c, match: match.source, idle: { server: span(idle.server), browser: span(idle.browser) } };
}
