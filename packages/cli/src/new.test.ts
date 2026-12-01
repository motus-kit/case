import { expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expectGolden } from "../../../scripts/golden";
import { type Io, main } from "./main";

test("new writes a first doc next to the component, and says what's next", async () => {
  const root = mkdtempSync(join(tmpdir(), "case-new-"));
  const seen: string[] = [];
  const run = async (...args: string[]) => {
    const io = { cwd: root, out: (l: string) => void seen.push(l), data: () => false } as unknown as Io;
    io.err = io.out;
    seen.push(`$ casekit new ${args.join(" ")}`);
    seen.push(`exit ${await main(["new", ...args], io)}`);
  };
  try {
    for (const d of ["src/a", "src/b", "node_modules/x"]) mkdirSync(join(root, d), { recursive: true });
    writeFileSync(join(root, "src/a/Button.tsx"), "export function Button() { return null; }");
    writeFileSync(join(root, "src/b/Card.tsx"), "export default function Card() { return null; }");
    writeFileSync(join(root, "src/b/Icon.tsx"), "export const icon = 1;");
    writeFileSync(join(root, "node_modules/x/Card.tsx"), "export const Card = 1;");
    await run("Button", "--dry-run");
    expect(existsSync(join(root, "src/a/Button.doc.tsx"))).toBe(false);
    await run("Button");
    await run("src/b/Card.tsx");
    await run("Button");
    await run("Icon");
    await run("Nope");
    seen.push(readFileSync(join(root, "src/a/Button.doc.tsx"), "utf8"));
    seen.push(readFileSync(join(root, "src/b/Card.doc.tsx"), "utf8"));
  } finally {
    rmSync(root, { recursive: true });
  }
  expectGolden(import.meta.dir, "new", `${seen.join("\n").replaceAll(root, "<root>")}\n`);
});
