import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expectGolden } from "./golden";

test("golden matches, differs, or is missing", () => {
  if (process.env.UPDATE_GOLDEN === "1") return;
  const dir = mkdtempSync(join(tmpdir(), "golden-"));
  mkdirSync(join(dir, "golden"));
  writeFileSync(join(dir, "golden", "a.golden"), "one\n");
  expectGolden(dir, "a", "one\n");
  expect(() => expectGolden(dir, "a", "two\n")).toThrow();
  expect(() => expectGolden(dir, "b", "")).toThrow(/pnpm test -u/);
});
