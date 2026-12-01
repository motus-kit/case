import { expect, test } from "bun:test";
import { attrsOf, parseJsx } from "./code";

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

test("edited code comes back as props, and only plain values change", () => {
  const was = {
    title: "Save",
    disabled: false,
    size: 2,
    onPress: { $action: "onPress" },
    icon: { $node: "I" },
  };
  expect(parseJsx('<Button title="Go" disabled size={3} onPress={onPress} icon={…} />', was)).toEqual({
    props: { title: "Go", disabled: true, size: 3, onPress: { $action: "onPress" }, icon: { $node: "I" } },
  });
  // A boolean left out is false; braces may hold JSON with braces in strings.
  expect(parseJsx('<Button\n  title={"a } b"}\n/>', was)).toEqual({
    props: { title: "a } b", disabled: false },
  });
  expect(parseJsx("<Card>Hello</Card>", {})).toEqual({ props: { children: "Hello" } });
  expect(parseJsx("<Button title={go()} />", was)).toEqual({
    error: "title: write a string, number, true, false, or JSON",
  });
  expect(parseJsx("<Button title={x} />", {})).toMatchObject({ error: expect.stringContaining("title") });
  expect(parseJsx("Button", was)).toEqual({ error: "start with <Name" });
  expect(parseJsx('<Button title="x"', was)).toEqual({ error: "end it with />" });
});
