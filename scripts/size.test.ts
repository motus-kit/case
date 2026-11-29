import { expect, test } from "bun:test";
import { checkSizes, countLines } from "./size";

test("blanks and comments don't count", () => {
  expect(countLines("// a\n\n/* b\n c\n*/\nconst x = 1; // d\n")).toBe(1);
});

test("a package over budget is one failure", async () => {
  const f = await checkSizes({ "packages/core": -1 });
  expect(f.map((x) => x.rule)).toEqual(["size"]);
});
