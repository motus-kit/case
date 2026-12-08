import { expect, test } from "bun:test";
import { docMarkdown, faceOf, markdownFiles, pageMarkdown } from "./markdown";

test("pageMarkdown: the title back on top of the body", () => {
  expect(pageMarkdown({ path: "a.md", title: "A", body: "\nText.\n" })).toBe("# A\n\nText.\n");
});

test("docMarkdown from a listed doc: API table and variants, no inspect needed", () => {
  const info = {
    id: "Button",
    path: "Button.doc.tsx",
    platforms: ["web" as const],
    variants: ["default", "quiet"],
    variantProps: { quiet: { quiet: true } },
    types: [{ name: "quiet", type: "boolean", optional: true, kind: "value" as const }],
  };
  const md = docMarkdown(info, faceOf(info));
  expect(md).toContain("| `quiet?` | `boolean` |");
  expect(md).toContain("- **default** `{}`");
  expect(md).toContain('- **quiet** `{"quiet":true}`');
  expect(md).toEndWith("Files: Button.doc.tsx");
});

test("markdownFiles: a file per page and component, and llms.txt listing them", () => {
  const out = markdownFiles(
    [{ path: "docs/guide.md", title: "Guide", body: "Hi." }],
    [{ id: "Button", path: "Button.doc.tsx", platforms: ["web"], variants: ["default"] }],
    "A site.",
  );
  expect(Object.keys(out).sort()).toEqual(["c/Button.md", "d/docs/guide.md", "llms.txt"]);
  expect(out["d/docs/guide.md"]).toBe("# Guide\n\nHi.\n");
  expect(out["c/Button.md"]).toStartWith("# Button\n");
  expect(out["llms.txt"]).toContain("- [Guide](d/docs/guide.md)");
  expect(out["llms.txt"]).toContain("- [Button](c/Button.md)");
});
