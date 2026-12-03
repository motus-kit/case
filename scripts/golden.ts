// Compares with golden/<name>.golden beside the test; `pnpm test -u` rewrites, a missing one fails.
import { expect } from "bun:test";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function expectGolden(dir: string, name: string, text: string): void {
  const path = join(dir, "golden", `${name}.golden`);
  if (process.env.UPDATE_GOLDEN === "1") {
    mkdirSync(join(dir, "golden"), { recursive: true });
    writeFileSync(path, text);
  } else if (!existsSync(path)) throw new Error(`missing ${path}; run pnpm test -u`);
  expect(text).toBe(readFileSync(path, "utf8"));
}
