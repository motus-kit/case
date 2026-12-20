import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Code, RpcError, VERSION } from "@motus-kit/case";
import { expectGolden } from "../../../scripts/golden";
import { parseArgs, Usage } from "./args";
import type { Client } from "./client";
import { parseProp } from "./docs";
import { type ShotData, shotLines, summary } from "./format";
import { HELP } from "./help";
import { type Io, main } from "./main";
import { exitCode } from "./shot";

const base = { target: "web" as const, rev: "1" };
const ok: ShotData = { ...base, ref: "Button", status: "shot", path: "a.png", size: [61, 37], ms: 40 };
const bad: ShotData = {
  ...base,
  ref: "Price:broken",
  status: "error",
  error: { code: Code.renderThrew, message: "RangeError: no\nmore", at: "src/Price.tsx:3:14" },
};
const skip: ShotData = { ...base, target: "ios", ref: "Button", status: "skip", reason: "no client" };

function fake(shots: ShotData[] = []) {
  const lines: string[] = [];
  const calls: unknown[] = [];
  const client = {
    root: "/x",
    call: (method: string, params: unknown, note?: (p: unknown) => void) => {
      calls.push([method, params]);
      for (const shot of shots) note?.({ shot, req: "r1" });
      return Promise.resolve({ req: "r1", ms: 12, shots });
    },
  } as unknown as Client;
  const out = (l: string) => void lines.push(l);
  const data: Io["data"] = (v, a) => {
    if (a.json) out(JSON.stringify(v));
    return Boolean(a.json);
  };
  return { io: { cwd: "/x", client, out, err: out, data }, lines, calls };
}

test("flags: values, equals, negation, repeats, end", () => {
  const spec = { all: "bool", target: "string", width: "number", fresh: "bool" } as const;
  expect(
    parseArgs(["A", "--target=web", "--target", "ios", "--no-fresh", "--width", "4", "--", "--x"], spec),
  ).toEqual({ _: ["A", "--x"], target: "web,ios", fresh: false, width: 4 });
  expect(() => parseArgs(["--width", "x"], spec)).toThrow(Usage);
  expect(() => parseArgs(["--target"], spec)).toThrow("needs a value");
});

test("props: data when it parses, else a string", () => {
  expect(["a=4", "a=true", 'a="4"', "a=Hi there", "a=x=y", "a="].map((s) => parseProp(s)[1])).toEqual([
    4,
    true,
    "4",
    "Hi there",
    "x=y",
    "",
  ]);
  expect(() => parseProp("title")).toThrow("key=value");
});

test("logs refuses a time it can't read", async () => {
  const f = fake();
  expect([await main(["logs", "--since", "5min"], f.io), f.calls]).toEqual([2, []]);
});

test("exit codes", () => {
  const stale = { ...bad, error: { code: Code.notFresh, message: "x" } };
  expect([[], [ok], [ok, skip], [skip], [ok, bad], [bad, stale]].map((s) => exitCode(s))).toEqual([
    0, 0, 0, 3, 4, 5,
  ]);
  // check fails on a change too, but a render error comes first.
  const changed = { ...ok, diff: { ratio: 0.5 } };
  expect([[changed], [changed, bad], [ok, skip]].map((s) => exitCode(s, true))).toEqual([6, 4, 0]);
  // Other words, same pixels: a change still.
  expect(exitCode([{ ...ok, tree: { path: "t", changes: ["+ x"] } }], true)).toBe(6);
});

test("shot output: one ref, a batch, fields, json", async () => {
  const seen: string[] = [];
  for (const [args, shots] of [
    ["shot Button", [ok]],
    ["shot Button", [{ ...ok, status: "cached" }]],
    ["shot --all", [ok, { ...ok, status: "cached" }, bad, skip]],
    ["shot --all --verbose", [{ ...ok, status: "same" }]],
    // A missing app skips every shot of its target: one line, then how to connect it.
    [
      "shot --all",
      [
        skip,
        { ...skip, ref: "Card" },
        { ...skip, ref: "Field" },
        { ...skip, target: "android", reason: "no android doc" },
      ],
    ],
    ["shot --all --verbose", [skip, { ...skip, ref: "Card" }]],
    ["shot Button --fields path,size", [ok]],
    ["shot Button --json", [ok]],
    ["check", [ok, { ...ok, ref: "Card", status: "same" }]],
    [
      "check",
      [
        { ...ok, diff: { ratio: 0.5, side: "a.side.png" } },
        { ...ok, ref: "Card", status: "same" },
      ],
    ],
    // Only the words changed: the tree lines say which.
    [
      "shot Button",
      [
        {
          ...ok,
          tree: { path: "a.tree.txt", changes: ['- text "Save" 8,4 45x29', '+ text "Go" 8,4 29x29'] },
        },
      ],
    ],
    // A change from its baseline: where, and one picture of was, now and the marks.
    [
      "shot Button",
      [
        {
          ...ok,
          diff: {
            ratio: 0.0123,
            path: "a.diff.png",
            side: "a.side.png",
            box: { x: 4, y: 2, width: 30, height: 9 },
          },
        },
      ],
    ],
  ] as [string, ShotData[]][]) {
    const f = fake(shots);
    const code = await main(args.split(" "), f.io);
    seen.push(`$ casekit ${args}`, ...f.lines, `exit ${code}`);
  }
  expectGolden(import.meta.dir, "shot", `${seen.join("\n")}\n`);
});

test("shot --watch: what changed each round, until the server goes", async () => {
  const seen: string[] = [];
  const rounds = [
    [ok, bad],
    [ok, bad],
    [{ ...ok, sha: "b" }, bad],
  ];
  for (const args of ["shot --all --watch", "shot Button --watch --json --fields ref,sha"]) {
    const f = fake();
    let n = 0;
    f.io.client.call = (() => {
      const shots = rounds[n++];
      return shots
        ? Promise.resolve({ req: `r${n}`, ms: 5, shots })
        : Promise.reject(new RpcError(Code.internal, "gone"));
    }) as unknown as Client["call"];
    seen.push(`$ casekit ${args}`, `exit ${await main(args.split(" "), f.io)}`, ...f.lines);
  }
  expectGolden(import.meta.dir, "watch", `${seen.join("\n")}\n`);
});

test("tree: what rendered as text, or why there is none", async () => {
  const root = mkdtempSync(join(tmpdir(), "tree-"));
  writeFileSync(join(root, "a.tree.txt"), 'button "Save" 0,0 61x37\n  text "Save" 8,4 45x29\n');
  const seen: string[] = [];
  const has = { ...ok, tree: { path: "a.tree.txt" } };
  for (const [args, shots] of [
    ["tree Button", [has]],
    ["tree Button --target web,ios", [has, { ...ok, target: "ios" }]],
    ["tree Price:broken", [bad]],
    ["tree Button --json", [has]],
  ] as [string, ShotData[]][]) {
    const f = fake(shots);
    Object.assign(f.io.client, { root });
    seen.push(`$ casekit ${args}`, `exit ${await main(args.split(" "), f.io)}`, ...f.lines);
  }
  expectGolden(import.meta.dir, "tree", `${seen.join("\n")}\n`);
});

test("usage errors exit 2 with a hint, and reach no server", async () => {
  const seen: string[] = [];
  for (const args of [
    "shot Button --taget web",
    "nope",
    "toString",
    "shot",
    "set Button",
    "set Button x",
    "shot --json",
  ]) {
    const f = fake();
    seen.push(`$ casekit ${args}`, `exit ${await main(args.split(" "), f.io)}`, ...f.lines);
    expect(f.calls).toEqual([]);
  }
  expectGolden(import.meta.dir, "usage", `${seen.join("\n")}\n`);
});

test("a server error names what to run next, in text and json", async () => {
  const seen: string[] = [];
  for (const [code, args] of [
    [Code.noDoc, "inspect Nope"],
    [Code.noClient, "shot Button --target ios"],
    [Code.internal, "ls"],
    [Code.invalidParams, "set Button titel=Hi"],
    [Code.noDoc, "inspect Nope --json"],
  ] as const) {
    const f = fake();
    f.io.client.call = () => Promise.reject(new RpcError(code, "it went wrong"));
    seen.push(`$ casekit ${args}`, `exit ${await main(args.split(" "), f.io)}`, ...f.lines);
  }
  expectGolden(import.meta.dir, "errors", `${seen.join("\n")}\n`);
});

test("accept: what became the baseline, or what would", async () => {
  const seen: string[] = [];
  const done = [{ ...ok, baseline: ".case/baseline/Button/web/default.png" }];
  for (const [args, back] of [
    ["accept", done],
    ["accept Button --target web --dry-run", done],
    ["accept", []],
    ["accept Nope", []],
  ] as const) {
    const f = fake();
    f.io.client.call = ((method: string, params: unknown) => {
      f.calls.push([method, params]);
      return Promise.resolve(back);
    }) as Client["call"];
    seen.push(`$ casekit ${args}`, `exit ${await main(args.split(" "), f.io)}`, ...f.lines);
    seen.push(`> ${JSON.stringify(f.calls[0])}`);
  }
  expectGolden(import.meta.dir, "accept", `${seen.join("\n")}\n`);
});

// A change to any command, argument or flag shows here first.
test("--help --json: the whole interface", async () => {
  const f = fake();
  expect(await main(["--help", "--json"], f.io)).toBe(0);
  expectGolden(import.meta.dir, "manifest", `${JSON.stringify(JSON.parse(f.lines.join("")), null, 2)}\n`);
});

test("--version prints the version", async () => {
  const f = fake();
  expect(await main(["--version"], f.io)).toBe(0);
  expect(f.lines).toEqual([VERSION]);
});

test("help stays short", () => {
  expect(HELP.split("\n").length).toBeLessThanOrEqual(30);
  expect(summary([ok, bad], 1234, "r9")).toBe("summary 1 shot 1 error 1.2s r9");
  expect(shotLines(skip, "r1")).toEqual(["skip ios Button no client"]);
});

test("check takes --device, --appearance and --timeout, and says what they take", async () => {
  const f = fake([ok]);
  await main(["check", "--device", "iPhone 17", "--appearance", "dark", "--timeout", "9000"], f.io);
  expect(f.calls[0]).toEqual([
    "shot.capture",
    { refs: [], all: true, device: "iPhone 17", appearance: "dark", timeout: 9000 },
  ]);
  const g = fake();
  expect(await main(["shot", "A", "--appearance", "dim"], g.io)).toBe(2);
  expect(await main(["shot", "A", "--timeout", "soon"], g.io)).toBe(2);
  expect(g.lines.join("\n")).toContain('--appearance is light or dark, not "dim"');
});
