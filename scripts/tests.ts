// Test files by path. A bare `bun test` scans the tree, and over a built examples/expo/ios (50k files)
// that scan breaks the pipes of child processes the tests start.
import { existsSync } from "node:fs";

export function testFiles(): string[] {
  const out = Bun.spawnSync(["git", "ls-files", "-co", "--exclude-standard", "*.test.ts", "*.test.tsx"]);
  const files = out.stdout.toString().split("\n");
  const found = files.filter((f) => f && existsSync(f)).map((f) => `./${f}`);
  if (!found.length) throw new Error("no test files; run from the repo root");
  return found;
}
