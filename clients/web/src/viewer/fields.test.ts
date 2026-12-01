import { expect, test } from "bun:test";
import { kindOf } from "./fields";

test("a prop's type picks its control", () => {
  expect(kindOf('"danger" | "normal" | "quiet"', undefined)).toEqual(["danger", "normal", "quiet"]);
  expect(kindOf("1 | 2 | 3 | undefined", 2)).toEqual([1, 2, 3]);
  expect(kindOf("boolean", undefined)).toBe("boolean");
  expect(kindOf("false | true", undefined)).toBe("boolean");
  expect(kindOf("number", undefined)).toBe("number");
  expect(kindOf("string[]", ["a"])).toBe("json");
  // A type it can't read falls back to the value's own kind.
  expect(kindOf("Tone", "quiet")).toBe("string");
  expect(kindOf('"a" | string', "a")).toBe("string");
  expect(kindOf(undefined, 3)).toBe("number");
});
