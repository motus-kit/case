// The compiled CLI, run as a machine without Bun or Node on PATH would.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { findBrowser } from "../packages/server/src/install";
import { binary, install } from "./binary";
import { copy, project } from "./tmp";

setDefaultTimeout(60_000);
const dir = project();
const root = copy("web");
let exe = "";

async function run(...args: string[]): Promise<{ code: number; out: string }> {
  const p = Bun.spawn([exe, ...args], {
    cwd: root,
    env: { ...process.env, PATH: "/usr/bin:/bin" },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
  return { code: await p.exited, out: out + err };
}

beforeAll(async () => {
  exe = install(await binary(join(dir, "built")), join(dir, "bin"));
});
afterAll(() => run("stop"));

test("the eval worker: docs", async () => {
  const r = await run("ls");
  expect(r.out).toContain("Button web");
  expect(r.code).toBe(0);
});

test("the schema worker: types", async () => {
  const r = await run("inspect", "Button");
  expect(r.out).toContain('"danger" | "normal" | "quiet"');
  const bad = await run("set", "Button", "disabled=zzz");
  expect(bad.out).toContain("expected boolean");
  expect(bad.code).toBe(2);
});

test("package resolution: a static build", async () => {
  const r = await run("build", "--out", "out");
  expect(r.code).toBe(0);
  expect(existsSync(join(root, "out/index.html"))).toBe(true);
});

test("the skill text is inside", async () => {
  const r = await run("skill", "claude");
  expect(r.code).toBe(0);
  expect(await Bun.file(join(root, ".claude/skills/case/SKILL.md")).text()).toContain("casekit shot");
});

test.skipIf(!findBrowser("pinned"))("a shot", async () => {
  const r = await run("shot", "Button:danger");
  expect(r.out).toContain("__screenshots__/Button/web/danger.png");
  expect(r.code).toBe(0);
});
