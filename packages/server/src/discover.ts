import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import type { Platform } from "@motus-kit/case";
import { $, Glob } from "bun";
import type { Config } from "./config";

/** Files under `roots`, minus `ignore` and .gitignore (through git, when there is a repo). */
export async function listFiles(config: Config): Promise<string[]> {
  const found = new Set<string>();
  for (const dir of config.roots) {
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

export const isDoc = (config: Config, file: string): boolean =>
  config.match.test(file) && /\.(tsx|swift|kt)$/.test(file);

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
    // Beside React Native, react-dom is there for react-native-web: the app renders those docs on web itself.
    return "react-native" in deps ? ["react-native"] : ["web"];
  }
  return ["web"];
}

/** True for a project with no docs yet: web is the default. */
export async function hasWeb(config: Config): Promise<boolean> {
  const docs = (await listFiles(config)).filter((f) => isDoc(config, f));
  return !docs.length || docs.some((f) => platformsOf(f, config.root).includes("web"));
}
