import { expect, test } from "bun:test";
import type { Json } from "@motus-kit/case";
import { attrsOf, jsxIn, parseJsx } from "./code";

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
  const fills = { icon: [{ name: "default" }], children: [{ name: "default" }] };
  const line = attrsOf({ ...props, children: "no" }, fills)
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
    error: "title: write a string, number, true, false, JSON or JSX",
  });
  expect(parseJsx("<Button title={x} />", {})).toMatchObject({ error: expect.stringContaining("title") });
  expect(parseJsx("Button", was)).toEqual({ error: "start with <Name" });
  expect(parseJsx('<Button title="x"', was)).toEqual({ error: "end it with />" });
});

test("node props show the JSX that fills them, and edited JSX comes back as $jsx", () => {
  const fills = {
    footer: [
      { name: "Two", code: "<>\n  <B />\n  <B />\n</>" },
      { name: "One", code: "<B />" },
    ],
    icon: [{ name: "default" }],
  };
  const shown = (props: Record<string, Json>) => attrsOf(props, fills).map((a) => `${a.name}=${a.value}`);
  expect(shown({})).toEqual(["footer={\n    <>\n      <B />\n      <B />\n    </>\n  }", "icon={…}"]);
  expect(shown({ footer: { $slot: "One" }, icon: null })).toEqual(["footer={<B />}"]);
  expect(shown({ footer: { $jsx: "<C />", $js: "h(C)" } })).toEqual(["footer={<C />}", "icon={…}"]);
  expect(jsxIn("footer", "text", fills)).toBeUndefined();

  const was = { footer: { $slot: "One" } };
  const code = "<B />";
  expect(parseJsx("<Card footer={<B />} />", was, { footer: code })).toEqual({ props: was });
  // A text fill left as shown keeps its slot, not a fragment copy.
  const text = { children: { $slot: "Hi" } };
  expect(parseJsx("<Card>Hi there</Card>", text, { children: "Hi there" })).toEqual({ props: text });
  expect(
    parseJsx('<Card\n  footer={\n    <>\n      <B title="Don\'t, }" />\n    </>\n  }\n/>', was, {
      footer: code,
    }),
  ).toEqual({
    props: { footer: { $jsx: '<>\n  <B title="Don\'t, }" />\n</>' } },
  });
  expect(parseJsx("<Card>\n  <A />\n  <B />\n</Card>", {})).toEqual({
    props: { children: { $jsx: "<>\n  <A />\n  <B />\n</>" } },
  });
  expect(parseJsx("<Card>\n  <A>x</A>\n</Card>", {})).toEqual({ props: { children: { $jsx: "<A>x</A>" } } });
  expect(parseJsx("<Card>Hi</Card>", {})).toEqual({ props: { children: "Hi" } });
});
