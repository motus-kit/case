// The first-run path through the real casekit; shots need the pinned browser.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { existsSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { findBrowser } from "../packages/server/src/install";
import { project, put } from "./tmp";

setDefaultTimeout(60_000);
const MAIN = join(import.meta.dir, "../packages/cli/src/main.ts");
const browser = Boolean(findBrowser("pinned")) || process.env.REQUIRE_BROWSER === "1";
const button = (color: string) =>
  `/** Starts what it names. */
  export const Button = (p: { title: string }) => <b style={{ color: "${color}" }}>{p.title}</b>;`;

const root = project({
  "case.config.tsx": "export default {};",
  "Button.tsx": button("red"),
  "Button.doc.tsx": `import { doc } from "@motus-kit/case"; import { Button } from "./Button";
    export default doc(Button, { props: { title: "Save" }, variants: { big: { title: "BIG" } } });`,
});
symlinkSync(join(import.meta.dir, "../examples/web/node_modules"), join(root, "node_modules"));

async function casekit(cmd: string): Promise<{ code: number; out: string }> {
  const p = Bun.spawn(["bun", MAIN, ...cmd.split(" ")], { cwd: root, stdout: "pipe", stderr: "pipe" });
  const [out, err] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
  return { code: await p.exited, out: out + err };
}

beforeAll(async () => {
  const start = await casekit("start --detach --no-open");
  expect(start).toMatchObject({
    code: 0,
    out: expect.stringMatching(/^ready http:\/\/127\.0\.0\.1:\d+ docs 1 /),
  });
});
// Tests run in random order, so stop is checked last, here.
afterAll(async () => {
  expect(await casekit("stop")).toMatchObject({ code: 0, out: expect.stringMatching(/^stopped pid \d+/) });
});

test("status: the server that start left running", async () => {
  expect(await casekit("status")).toMatchObject({ code: 0, out: expect.stringContaining("docs 1") });
});

test("ls and inspect find the doc and what it takes", async () => {
  expect(await casekit("ls")).toEqual({ code: 0, out: "Button web variants default big\n" });
  const read = await casekit("inspect Button --md");
  expect(read.code).toBe(0);
  for (const s of ["# Button", "Starts what it names.", '| `title` | `string` | `"Save"` |', "**big**"])
    expect(read.out).toContain(s);
  const inspect = await casekit("inspect Button");
  expect(inspect.code).toBe(0);
  expect(inspect.out).toContain('title: string = "Save"');
});

test("a doc that isn't there is a usage error", async () => {
  expect(await casekit("inspect Nope --md")).toMatchObject({
    code: 2,
    out: expect.stringContaining('"Nope"'),
  });
});

test.skipIf(!browser)("tree: what rendered, as text an agent reads", async () => {
  const t = await casekit("tree Button --session t");
  expect(t.code).toBe(0);
  expect(t.out).toMatch(/^text "Save" \d+,\d+ \d+x\d+$/m);
  expect((await casekit("tree Button:big --session t")).out).toContain('text "BIG"');
});

test.skipIf(!browser)("shot: a PNG, cached until an edit, a render error at the user's line", async () => {
  const first = await casekit("shot Button");
  expect(first.code).toBe(0);
  const path = first.out.match(/^shot web Button (\S+\.png) \d+x\d+ /)?.[1];
  expect(path && existsSync(join(root, path))).toBe(true);
  expect((await casekit("shot Button")).out).toStartWith("cached web Button ");

  // The first shot was the baseline; a change says where, and stays until accepted.
  put(root, "Button.tsx", button("blue"));
  const blue = await casekit("shot Button");
  expect(blue.out).toMatch(
    /^shot web Button .*\ndiff web Button [\d.]+% box \d+,\d+ \d+x\d+ (\S+\.crop\.png)\n/,
  );
  expect(existsSync(join(root, blue.out.match(/(\S+\.crop\.png)/)?.[1] ?? ""))).toBe(true);
  // The numbers again, from the last shot: no new one.
  const numbers = await casekit("diff Button");
  expect(numbers.code).toBe(6);
  expect(numbers.out).toMatch(/^diff web Button [\d.]+% \d+px\nbox web Button \d+,\d+ \d+x\d+\n/);
  expect(numbers.out).toMatch(/^crop web Button \S+\.crop\.png$/m);
  expect(await casekit("check")).toMatchObject({
    code: 6,
    out: expect.stringContaining("\ncheck failed exit 6\n"),
  });
  expect((await casekit("accept --dry-run")).out).toStartWith("would accept web Button .case/baseline/");
  expect((await casekit("accept")).out).toStartWith("accept web Button .case/baseline/");
  expect((await casekit("accept")).out).toBe("accept nothing changed\n");

  // A session's props reach only its shots, which have their own files and leave the baseline be.
  expect((await casekit("set Button title=Other --session a")).code).toBe(0);
  const mine = await casekit("shot Button --session a");
  expect(mine.out).toMatch(
    /^shot web Button \.case\/shots\/Button\/web@a\/default\.png .*\ndiff web Button /,
  );
  expect((await casekit("shot Button")).out).toStartWith("cached web Button ");
  expect((await casekit("accept")).out).toBe("accept nothing changed\n");

  const all = await casekit("shot --all");
  expect(all.code).toBe(0);
  // check shot Button:big already.
  expect(all.out).toMatch(/^summary 2 cached \d+ms r\d+\n$/);
  expect(await casekit("check")).toMatchObject({ code: 0, out: expect.stringMatching(/\ncheck ok\n$/) });

  put(root, "Button.tsx", `export const Button = (): null => { throw new Error("no luck"); };`);
  const bad = await casekit("shot Button");
  expect(bad.code).toBe(4);
  expect(bad.out).toContain("Error: no luck at Button.tsx:1");
  put(root, "Button.tsx", button("red"));
});

test.skipIf(!browser)("shot --watch --json: a line when a save changes the picture", async () => {
  const dot = (color: string) => `export const Dot = () => <i style={{ color: "${color}" }}>dot</i>;`;
  put(root, "Dot.tsx", dot("red"));
  put(
    root,
    "Dot.doc.tsx",
    `import { doc } from "@motus-kit/case"; import { Dot } from "./Dot"; export default doc(Dot, {});`,
  );
  // A session: no baseline made, nothing for accept or check.
  const p = Bun.spawn(["bun", MAIN, "shot", "Dot", "--watch", "--json", "--session", "w"], {
    cwd: root,
    stdout: "pipe",
  });
  const reader = p.stdout.getReader();
  let text = "";
  const line = async (n: number) => {
    while (text.split("\n").length <= n) text += new TextDecoder().decode((await reader.read()).value);
    return JSON.parse(text.split("\n")[n - 1] ?? "") as { ref: string; status: string; sha: string };
  };
  try {
    const first = await line(1);
    expect(first).toMatchObject({ ref: "Dot", status: "shot", session: "w" });
    put(root, "Dot.tsx", dot("blue"));
    const next = await line(2);
    expect(next.ref).toBe("Dot");
    expect(next.sha).not.toBe(first.sha);
  } finally {
    p.kill();
    for (const f of ["Dot.tsx", "Dot.doc.tsx"]) rmSync(join(root, f), { force: true });
    for (let i = 0; i < 100 && !(await casekit("status")).out.includes(" docs 1 "); i++) await Bun.sleep(20);
  }
});

test.skipIf(!browser)("new: a doc the server finds, and shoots", async () => {
  put(root, "Tag.tsx", "export const Tag = () => <i>tag</i>;");
  try {
    const made = await casekit("new Tag");
    expect(made).toMatchObject({ code: 0, out: expect.stringMatching(/^wrote Tag\.doc\.tsx\n/) });
    const shot = await casekit("shot Tag");
    expect(shot).toMatchObject({ code: 0, out: expect.stringMatching(/^shot web Tag /) });
  } finally {
    // Tests run in any order: leave the others one doc.
    for (const f of ["Tag.tsx", "Tag.doc.tsx"]) rmSync(join(root, f), { force: true });
    for (let i = 0; i < 100 && !(await casekit("status")).out.includes(" docs 1 "); i++) await Bun.sleep(20);
  }
});
