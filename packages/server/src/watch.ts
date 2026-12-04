import { type FSWatcher, statSync, watch } from "node:fs";
import { join, relative } from "node:path";
import type { Config } from "./config";
import { ignored, rootsOf } from "./discover";

/** Recursive watch. Coalesces an editor's write-then-rename into one call. */
export function watchFiles(config: Config, onChange: (files: string[]) => void): () => void {
  const pending = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const fire = () => {
    timer = undefined;
    const files = [...pending];
    pending.clear();
    onChange(files);
  };
  // macOS also reports metadata-only events (Spotlight, xattrs): a file passes when its mtime moved.
  const since = Date.now();
  const seen = new Map<string, number>();
  const moved = (f: string) => {
    const at = statSync(f, { throwIfNoEntry: false })?.mtimeMs;
    if (at === undefined) return true;
    if (at <= (seen.get(f) ?? since)) return false;
    seen.set(f, at);
    return true;
  };
  const skip = (f: string) =>
    ignored(config, f) || f.includes("/__screenshots__/") || !relative(config.out, f).startsWith("..");
  const watchers: FSWatcher[] = rootsOf(config).map((root) =>
    watch(root, { recursive: true }, (_event, name) => {
      const file = join(root, String(name));
      if (!name || skip(file) || !moved(file)) return;
      pending.add(file);
      timer ??= setTimeout(fire, 5);
    }),
  );
  return () => {
    clearTimeout(timer);
    for (const w of watchers) w.close();
  };
}
