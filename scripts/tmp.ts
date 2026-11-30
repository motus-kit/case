// A throwaway project on disk, for tests.
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export const EXAMPLES = join(import.meta.dir, "../examples");

export function project(files: Record<string, string> = {}): string {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "case-")));
  for (const [f, text] of Object.entries(files)) put(root, f, text);
  return root;
}

export function put(root: string, file: string, text: string): string {
  const path = join(root, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
  return path;
}

const BUILT = [".case", "dist", "ios", "android", ".expo"];

/** A copy of an example, so a run leaves nothing behind and never meets a server already up there. */
export function copy(name: string): string {
  const root = project();
  const from = join(EXAMPLES, name);
  for (const f of readdirSync(from))
    if (f === "node_modules") symlinkSync(join(from, f), join(root, f));
    else if (!BUILT.includes(f)) cpSync(join(from, f), join(root, f), { recursive: true });
  return root;
}
