import { expect, test } from "bun:test";
import { attrsOf } from "./code";

test("props become the attributes a person would write", () => {
  const props = {
    a: "x",
    b: true,
    c: 2,
    d: 'say "hi"',
    e: { $action: "onPress" },
    f: { $node: "B" },
    g: [1],
  };
  const line = attrsOf({ ...props, children: "no" }, ["icon", "children"])
    .map((a) => (a.value === undefined ? a.name : `${a.name}=${a.value}`))
    .join(" ");
  expect(line).toBe('a="x" b c={2} d={"say \\"hi\\""} e={onPress} f={…} g={[1]} icon={…}');
});
