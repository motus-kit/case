import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import type { Platform } from "@motus-kit/case";
import { $, Glob } from "bun";
import type { Config, DocGlob } from "./config";

/** Files below the globs' bases, minus `ignore` and .gitignore (through git, when there is a repo). */
export async function listFiles(config: Config): Promise<string[]> {
  const found = new Set<string>();
  for (const dir of rootsOf(config)) {
    const git = await $`git -C ${dir} ls-files -z --cached --others --exclude-standard`.quiet().nothrow();
    const files =
      git.exitCode === 0
        ? git.stdout.toString().split("\0").filter(Boolean)
        : await Array.fromAsync(new Glob("**/*").scan({ cwd: dir, onlyFiles: true }));
    for (const f of files) found.add(join(dir, f));
  }
  return [...found].filter((f) => !ignored(config, f) && existsSync(f)).sort();
}

export function ignored(config: Config, file: string): boolean {
  const parts = relative(config.root, file).split("/");
  return parts.some((p) => config.ignore.includes(p));
}

/** The folders to search: each glob's base, outermost only. */
export function rootsOf(config: Config): string[] {
  const bases = [...new Set([...config.components, ...config.docs].map((d) => d.base))];
  return bases.filter((b) => existsSync(b) && !bases.some((o) => b.startsWith(`${o}/`)));
}

const globs = new Map<string, Glob>();
/** True when one of `docs` matches the file. */
export function matches(docs: DocGlob[], file: string): boolean {
  return docs.some((d) => {
    if (!file.startsWith(`${d.base}/`)) return false;
    const g = globs.get(d.glob) ?? new Glob(d.glob);
    globs.set(d.glob, g);
    return g.match(relative(d.base, file));
  });
}

export const isDoc = (config: Config, file: string): boolean =>
  /\.(tsx|swift|kt)$/.test(file) && matches(config.components, file);

/** A Markdown page: matched by `docs`, not hidden, and not the notes of a component doc beside it. */
export const isPage = (config: Config, file: string): boolean =>
  file.endsWith(".md") &&
  !relative(config.root, file)
    .split("/")
    .some((p) => p.startsWith(".") && p !== "..") &&
  matches(config.docs, file) &&
  !(file.endsWith(".doc.md") && ["tsx", "swift", "kt"].some((x) => existsSync(file.replace(/md$/, x))));

export const stem = (file: string): string => basename(file).replace(/\.doc\.[^.]+$/, "");

/** For React, the nearest package.json decides. */
export function platformsOf(file: string, root: string): (Platform | "ios" | "android")[] {
  if (file.endsWith(".swift")) return ["ios"];
  if (file.endsWith(".kt")) return ["android"];
  for (let dir = dirname(file); dir.length >= root.length; dir = dirname(dir)) {
    const path = join(dir, "package.json");
    if (!existsSync(path)) continue;
    let pkg: Record<string, Record<string, string>>;
    try {
      pkg = JSON.parse(readFileSync(path, "utf8")) ?? {};
    } catch {
      // Caught mid-edit; the next scan reads it again.
      return ["web"];
    }
    const deps = { ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies };
    // The React Native app can also render its package docs on web through react-native-web.
    if ("react-native" in deps) {
      let app: Record<string, Record<string, string>> = {};
      try {
        app = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) ?? {};
      } catch {}
      const appDeps = { ...app.dependencies, ...app.devDependencies, ...app.peerDependencies };
      return "react-native-web" in deps || "react-native-web" in appDeps
        ? ["react-native", "web"]
        : ["react-native"];
    }
    return ["web"];
  }
  return ["web"];
}

/** True for a project with no docs yet: web is the default. */
export async function hasWeb(config: Config): Promise<boolean> {
  const docs = (await listFiles(config)).filter((f) => isDoc(config, f));
  return !docs.length || docs.some((f) => platformsOf(f, config.root).includes("web"));
}
