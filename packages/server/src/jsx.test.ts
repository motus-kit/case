import { expect, test } from "bun:test";
import { compile } from "./jsx";
import { scopeOf } from "./web";

test("typed JSX compiles to one expression, and a mistake says where", () => {
  expect(compile("footer", { $jsx: '<>\n  <B title="Don\'t" />\n</>' })).toEqual({
    $jsx: '<>\n  <B title="Don\'t" />\n</>',
    $js: 'h(F, null, h(B, {\n  title: "Don\'t"\n}))',
  });
  expect(compile("title", "x")).toBe("x");
  expect(() => compile("footer", { $jsx: "<A /><B />" })).toThrow(/^footer: Unexpected >/);
});

test("a doc's scope is the names its imports bind", () => {
  const source = `import { doc, type Doc } from "@motus-kit/case";
import type { X } from "./x";
import Card, { Button as B, Icon } from "./ui";
import * as Ui from "./ui2";
import {
  Badge,
} from "./badge";
import { Props, Toast } from "./toast";
import "./a.css";
export default doc({ fills: [Card, B, Icon, Ui.Pill, Badge, Toast], props: {} as Props & X });`;
  expect(scopeOf(source)).toEqual(["doc", "Card", "B", "Icon", "Ui", "Badge", "Toast"]);
});
