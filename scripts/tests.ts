// Test files by path: a bare `bun test` scan over examples/expo/ios breaks child process pipes.
import { existsSync } from "node:fs";

export function testFiles(): string[] {
  const out = Bun.spawnSync(["git", "ls-files", "-co", "--exclude-standard", "*.test.ts", "*.test.tsx"]);
  const files = out.stdout.toString().split("\n");
  const found = files.filter((f) => f && existsSync(f)).map((f) => `./${f}`);
  if (!found.length) throw new Error("no test files; run from the repo root");
  return found;
}
