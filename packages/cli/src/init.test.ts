import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Io, main } from "./main";

async function run(cwd: string, ...args: string[]) {
  const lines: string[] = [];
  const out = (l: string) => void lines.push(l);
  const io = { cwd, out, err: out, data: () => false, client: undefined } as unknown as Io;
  return [await main(["init", ...args], io), ...lines];
}

test("init writes the config and fixes .gitignore; --dry-run only says so", async () => {
  const root = mkdtempSync(join(tmpdir(), "case-init-"));
  try {
    writeFileSync(join(root, ".gitignore"), "node_modules\n.case/\n");
    expect(await run(root, "--dry-run")).toEqual([0, "would init case.config.tsx .gitignore"]);
    expect(existsSync(join(root, "case.config.tsx"))).toBe(false);
    expect(readFileSync(join(root, ".gitignore"), "utf8")).toBe("node_modules\n.case/\n");
    expect(await run(root)).toEqual([0, "init case.config.tsx .gitignore"]);
    expect(readFileSync(join(root, ".gitignore"), "utf8")).toBe("node_modules\n.case/*\n!.case/baseline/\n");
    expect(await run(root, "--dry-run")).toEqual([0, "init nothing to do"]);
  } finally {
    rmSync(root, { recursive: true });
  }
});
