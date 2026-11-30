import { expect, test } from "bun:test";
import { lintFile, lintPackageJson } from "./rules";

test("no-env flags env reads in package source", () => {
  const f = lintFile("packages/server/src/a.ts", "const p = process.env.PORT;\n");
  expect(f.map((x) => x.rule)).toEqual(["no-env"]);
});

test("boundaries flags a client importing the server", () => {
  const f = lintFile("clients/web/src/a.ts", 'import { x } from "@motus-kit/case-server";\n');
  expect(f.map((x) => x.rule)).toEqual(["boundaries"]);
});

test("file-size flags files over 300 lines", () => {
  expect(lintFile("scripts/x.ts", "\n".repeat(301))[0]?.rule).toBe("file-size");
});

test("no-runtime-deps allows workspace links only", () => {
  const f = lintPackageJson("p.json", JSON.stringify({ dependencies: { a: "workspace:*", b: "1.0.0" } }));
  expect(f.map((x) => x.message)).toEqual(["runtime dep b"]);
});

test("no-env allows the bundler's define key", () => {
  expect(lintFile("packages/server/src/a.ts", 'const d = { "process.env.NODE_ENV": "1" };\n')).toEqual([]);
});
