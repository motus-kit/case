import { type FSWatcher, watch } from "node:fs";
import { join, relative } from "node:path";
import type { Config } from "./config";
import { ignored } from "./discover";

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
  const skip = (f: string) =>
    ignored(config, f) || f.includes("/__screenshots__/") || !relative(config.out, f).startsWith("..");
  const watchers: FSWatcher[] = config.roots.map((root) =>
    watch(root, { recursive: true }, (_event, name) => {
      const file = join(root, String(name));
      if (!name || skip(file)) return;
      pending.add(file);
      timer ??= setTimeout(fire, 5);
    }),
  );
  return () => {
    clearTimeout(timer);
    for (const w of watchers) w.close();
  };
}
