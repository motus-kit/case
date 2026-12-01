import { expect, test } from "bun:test";
import { exprEnd, fillCode } from "./jsx";

test("an expression ends at its own comma or bracket, past strings, comments and JSX", () => {
  const s = `a(1, ")"), <A b="," c={[1, 2]}>Don't, {x > 1 ? "}" : '<'}</A>, d`;
  expect(s.slice(0, exprEnd(s, 0))).toBe(`a(1, ")")`);
  const jsx = s.indexOf("<A");
  expect(s.slice(jsx, exprEnd(s, jsx))).toBe(`<A b="," c={[1, 2]}>Don't, {x > 1 ? "}" : '<'}</A>`);
  expect(exprEnd("a < b, c", 0)).toBe(5);
  expect(exprEnd("f(<><B /></>) // )\n)", 0)).toBe(19);
});

test("fills read from a doc as written", () => {
  const source = `export default doc(Card, {
  props: { title: "x" },
  slots: {
    // the actions
    footer: {
      "Two buttons": () => (
        <>
          <Button title="Later, maybe" tone="quiet" />
          <Button title="Invite" />
        </>
      ),
      'One': () => <Button title="Invite" />,
      Odd() { return null },
      block: () => { return <X /> },
    },
    icon: () => <Icon name="star" />,
  },
});`;
  expect(fillCode(source)).toEqual({
    footer: {
      "Two buttons": `<>\n  <Button title="Later, maybe" tone="quiet" />\n  <Button title="Invite" />\n</>`,
      One: `<Button title="Invite" />`,
      block: undefined,
    },
    icon: { default: `<Icon name="star" />` },
  });
  expect(fillCode("doc(X, {})")).toEqual({});
});
