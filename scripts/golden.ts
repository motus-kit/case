// Golden files: `expectGolden(import.meta.dir, "name", text)` compares with name.golden next to the test.
// `pnpm test -u` rewrites them. A missing golden fails, so a forgotten commit can't pass in CI.
import { expect } from "bun:test";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function expectGolden(dir: string, name: string, text: string): void {
  const path = join(dir, `${name}.golden`);
  if (process.env.UPDATE_GOLDEN === "1") writeFileSync(path, text);
  else if (!existsSync(path)) throw new Error(`missing ${path}; run pnpm test -u`);
  expect(text).toBe(readFileSync(path, "utf8"));
}
