import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { blocks, Inline, Markdown, slug } from "./markdown";

const html = (text: string) => renderToStaticMarkup(<Inline text={text} />);

test("blocks: headings, lists, quotes, code and paragraphs", () => {
  expect(blocks("# Hi\n\nOne\ntwo\n\n- a\n  more\n- b\n\n1. x\n\n> q\n\n```ts\nlet a\n```")).toEqual([
    { kind: "h", level: 1, text: "Hi" },
    { kind: "p", text: "One two" },
    { kind: "ul", items: ["a more", "b"] },
    { kind: "ol", items: ["x"] },
    { kind: "quote", text: "q" },
    { kind: "code", lang: "ts", text: "let a" },
  ]);
});

test("tables: a header, a rule, rows; `\\|` is a pipe in a cell", () => {
  expect(blocks("| Flag | Use |\n| --- | :-: |\n| `--e2e` | a \\| b |\nx | y\n\nafter")).toEqual([
    {
      kind: "table",
      head: ["Flag", "Use"],
      rows: [
        ["`--e2e`", "a | b"],
        ["x", "y"],
      ],
    },
    { kind: "p", text: "after" },
  ]);
  expect(blocks("a | b\nc")).toEqual([{ kind: "p", text: "a | b c" }]);
});

test("inline: code, bold, italic and safe links", () => {
  expect(html("`a*b*` **b** _i_ snake_case [x](https://e.com)")).toBe(
    '<code>a*b*</code> <strong>b</strong> <em>i</em> snake_case <a href="https://e.com" target="_blank" rel="noreferrer">x</a>',
  );
  expect(html("[x](javascript:void)")).toBe("x");
  expect(html("<img src=x onerror=alert(1)>")).toBe("&lt;img src=x onerror=alert(1)&gt;");
});

test("headings move down under the page's", () => {
  expect(renderToStaticMarkup(<Markdown text="# A" shift={1} />)).toBe(
    '<div class="md"><h2 id="a">A</h2></div>',
  );
});

test("slug: heading text as an anchor", () => {
  expect(slug("Ship a `site` like [this](x.md) one!")).toBe("ship-a-site-like-this-one");
});
