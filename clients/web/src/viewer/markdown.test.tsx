import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { blocks, Inline, Markdown, plain } from "./markdown";

const html = (text: string) => renderToStaticMarkup(<Inline text={text} />);

test("blocks: headings, lists, quotes, code and paragraphs", () => {
  expect(blocks("# Hi\n\nOne\ntwo\n\n- a\n  more\n- b\n\n1. x\n\n> q\n\n```ts\nlet a\n```")).toEqual([
    { kind: "h", level: 1, text: "Hi", id: "hi" },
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
  // Right after text, it is still a table; a bare `---` or a short rule isn't one.
  expect(blocks("Flags:\n| a | b |\n| - | - |\n| x | y |").map((b) => b.kind)).toEqual(["p", "table"]);
  expect(blocks("a | b\n---").map((b) => b.kind)).toEqual(["p"]);
  expect(blocks("a | b\n| - |").map((b) => b.kind)).toEqual(["p"]);
});

test("inline: code, bold, italic and safe links", () => {
  expect(html("`a*b*` **b** _i_ snake_case [x](https://e.com)")).toBe(
    '<code>a*b*</code> <strong>b</strong> <em>i</em> snake_case <a href="https://e.com" target="_blank" rel="noreferrer">x</a>',
  );
  expect(html("[x](javascript:void)")).toBe("x");
  expect(html("<img src=x onerror=alert(1)>")).toBe("&lt;img src=x onerror=alert(1)&gt;");
});

test("headings move down under the page's", () => {
  expect(renderToStaticMarkup(<Markdown text="# A" shift={1} ids />)).toBe(
    '<div class="md"><h2 id="a">A</h2></div>',
  );
});

test("headings: anchors from their plain words, unique on the page, never empty", () => {
  const ids = blocks("## Ship a `site` like [this](x.md) one!\n## Example\n## Example\n## 日本語").map((b) =>
    b.kind === "h" ? b.id : "",
  );
  expect(ids).toEqual(["ship-a-site-like-this-one", "example", "example-2", "section"]);
  expect(plain("`idle_server` like [this](x.md) _now_")).toBe("idle_server like this now");
});

test("code: comments, strings and (in JS and TS) keywords get a class; a # inside a string doesn't", () => {
  const out = renderToStaticMarkup(
    <Markdown
      text={"```sh\n$ casekit shot 'A*'  # one\nconst a = \"#/x\" // two\n```\n```tsx\nconst b\n```"}
    />,
  );
  expect(out).toContain(
    '<span class="c">$ </span>casekit shot <span class="s">&#x27;A*&#x27;</span>  <span class="c"># one</span>',
  );
  // Keywords only in JS and TS: `default` in a path in shell output stays plain.
  expect(out).toContain('const a = <span class="s">&quot;#/x&quot;</span> <span class="c">// two</span>');
  expect(out).toContain('<span class="k">const</span> b');
});
