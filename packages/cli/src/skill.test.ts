import { expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import SKILL from "../skills/case/SKILL.md" with { type: "text" };
import { HELP } from "./help";
import { type Io, main } from "./main";
import { merge } from "./skill";

async function run(cwd: string, ...args: string[]) {
  const lines: string[] = [];
  const out = (l: string) => void lines.push(l);
  const io = { cwd, out, err: out, data: () => false, client: undefined } as unknown as Io;
  return [await main(["skill", ...args], io), ...lines];
}

function project(): { root: string; [Symbol.dispose](): void } {
  const root = mkdtempSync(join(tmpdir(), "case-skill-"));
  mkdirSync(join(root, ".git"));
  return { root, [Symbol.dispose]: () => rmSync(root, { recursive: true }) };
}

test("adds, is idempotent, updates; a subfolder writes to the repo root", async () => {
  using p = project();
  const at = ".claude/skills/case/SKILL.md";
  expect(await run(p.root)).toEqual([0, `add claude ${at}`]);
  expect(await run(p.root)).toEqual([0, `same claude ${at}`]);
  const old = readFileSync(join(p.root, at), "utf8");
  expect(old).toBe(SKILL);
  writeFileSync(join(p.root, at), old.replace("## Loop", "## Old"));
  mkdirSync(join(p.root, "app"));
  expect(await run(join(p.root, "app"))).toEqual([0, `update claude ../${at}`]);
  expect(readFileSync(join(p.root, at), "utf8")).toBe(SKILL);
});

test("--dry-run says what it would write and writes nothing", async () => {
  using p = project();
  const at = ".claude/skills/case/SKILL.md";
  expect(await run(p.root, "--dry-run")).toEqual([0, `would add claude ${at}`]);
  expect(existsSync(join(p.root, at))).toBe(false);
  await run(p.root);
  expect(await run(p.root, "--dry-run")).toEqual([0, `same claude ${at}`]);
});

test("picks the tools the project uses, or the ones named", async () => {
  using p = project();
  mkdirSync(join(p.root, ".github/workflows"), { recursive: true });
  mkdirSync(join(p.root, ".opencode"));
  expect(await run(p.root)).toEqual([0, "add opencode .opencode/skills/case/SKILL.md"]);
  expect(await run(p.root, "github", "claude")).toEqual([
    0,
    "add github .github/skills/case/SKILL.md",
    "add claude .claude/skills/case/SKILL.md",
  ]);
  expect(await run(p.root)).toHaveLength(4);
  expect((await run(p.root, "nope"))[0]).toBe(2);
});

test("keeps what people wrote", () => {
  const own = "---\nname: case\ndescription: ours\n---\n\n# House rules\n";
  const added = merge(own);
  expect(added.startsWith(own)).toBe(true);
  expect(merge(added)).toBe(added);
  expect(merge("# House rules\n")).toStartWith("---\nname: case\n");
  const after = `${SKILL}\nOur note $& stays.\n`;
  expect(merge(after.replace("## Loop", "## Old").replace(/description: .*/, "description: old"))).toBe(
    after,
  );
  expect(() => merge(SKILL.replace("<!-- case:end -->", ""))).toThrow("broken");
});

test("the skill names only real commands, and this repo's copy is fresh", () => {
  const used = [...SKILL.matchAll(/`casekit ([a-z]+)/g)].map((m) => m[1] ?? "");
  expect(used.length).toBeGreaterThan(10);
  for (const name of used) expect(`${HELP} help`).toMatch(new RegExp(`\\b${name}\\b`));
  const copy = join(import.meta.dir, "../../../.claude/skills/case/SKILL.md");
  expect(merge(readFileSync(copy, "utf8"))).toBe(readFileSync(copy, "utf8"));
});
