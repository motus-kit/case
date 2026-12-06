import { type FSWatcher, statSync, watch } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import type { Config } from "./config";
import { ignored, listFiles, rootsOf } from "./discover";
import { single } from "./util";

/** Recursive watch. Coalesces an editor's write-then-rename into one call. */
export function watchFiles(config: Config, onChange: (files: string[]) => void): () => void {
  const pending = new Set<string>();
  let open = true;
  const emit = (files: string[]) => open && files.length > 0 && onChange(files);
  // macOS also reports metadata-only events (Spotlight, xattrs): a file passes when its mtime moved.
  // A gone file is NaN, so it passes, and so does whatever comes back in its place.
  const since = Date.now();
  const seen = new Map<string, number>();
  const moved = (f: string) => {
    const at = statSync(f, { throwIfNoEntry: false })?.mtimeMs ?? Number.NaN;
    if (at <= (seen.get(f) ?? since)) return false;
    seen.set(f, at);
    return true;
  };
  const skip = (f: string) =>
    ignored(config, f) || f.includes("/__screenshots__/") || !relative(config.out, f).startsWith("..");
  // Bun drops most events in a burst (a checkout, a merge): after each, list the files and take what moved too.
  let known = listFiles(config);
  const sweep = single(async () => {
    emit([...pending]);
    pending.clear();
    const [before, now] = [await known, new Set(await listFiles(config))];
    known = Promise.resolve([...now]);
    emit([...[...now].filter((f) => !skip(f) && moved(f)), ...before.filter((f) => !now.has(f))]);
  });
  const add = (file: string) => {
    if (skip(file) || !moved(file)) return;
    if (!pending.size) setTimeout(sweep, 5);
    pending.add(file);
  };
  const watchers: FSWatcher[] = rootsOf(config).map((root) =>
    watch(root, { recursive: true }, (_e, name) => name && add(join(root, String(name)))),
  );
  // The config sits above the roots, often at the repo's top: watch its folder, not every file below.
  const { path } = config;
  if (path && rootsOf(config).every((r) => relative(r, path).startsWith("..")))
    watchers.push(watch(dirname(path), (_e, name) => name === basename(path) && add(path)));
  return () => {
    open = false;
    for (const w of watchers) w.close();
  };
}
