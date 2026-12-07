import { expect, test } from "bun:test";
import { docMarkdown, faceOf, pageMarkdown } from "./markdown";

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
