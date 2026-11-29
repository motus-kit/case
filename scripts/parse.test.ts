import { expect, test } from "bun:test";
import { parseBiome, parseTests, parseTypes } from "./parse";

test("biome annotations become one failure each", () => {
  const out = `::error title=lint/suspicious/noConsole,file=${process.cwd()}/a.ts,line=3,endLine=3,col=1,endColumn=12::Don't%0Ause 100%25.\nnoise`;
  expect(parseBiome(out)).toEqual([{ file: "a.ts", line: 3, rule: "noConsole", message: "Don't use 100%." }]);
});

test("tsgo diagnostics", () => {
  expect(parseTypes("a/b.ts(2,14): error TS2322: Type 'number' bad.\n")).toEqual([
    { file: "a/b.ts", line: 2, rule: "TS2322", message: "Type 'number' bad." },
  ]);
});

test("bun test failures keep the message and diff, drop durations", () => {
  const out = [
    "x/a.test.ts:",
    "(pass) fine [0.10ms]",
    "2 | code",
    "error: expect(received).toEqual(expected)",
    "",
    '-   "a": 2,',
    '+   "a": 1,',
    "- Expected  - 1",
    `      at <anonymous> (${process.cwd()}/x/a.test.ts:2:37)`,
    "(fail) bad [2.41ms]",
  ].join("\n");
  expect(parseTests(out)).toEqual([
    {
      file: "x/a.test.ts",
      line: 2,
      rule: "test",
      message: 'bad: error: expect(received).toEqual(expected) - "a": 2, + "a": 1,',
    },
  ]);
});
