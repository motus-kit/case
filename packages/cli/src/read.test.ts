import { expect, test } from "bun:test";
import { expectGolden } from "../../../scripts/golden";
import { index, page } from "./read";

const info = {
  id: "Button",
  path: "Button.doc.tsx",
  platforms: ["web" as const],
  variants: ["default", "quiet"],
  status: "beta",
  description: "Does a thing.\n\nMore.",
  accessibility: "Focusable.",
  links: { Source: "https://github.com/o/r/blob/HEAD/Button.doc.tsx" },
  meta: { owner: "Design" },
  guide: "## Use\n\nOnce.",
  fills: { icon: [{ name: "default" }, { name: "Star" }] },
};

test("index: a line per doc", () => {
  expect(index([info])).toBe(
    "# Components\n\n- **Button** (beta) · web — Does a thing.\n\ncasekit inspect <id> --md for one.",
  );
});

test("page: the doc as Markdown", () => {
  const text = page(info, {
    id: "Button",
    platforms: ["web"],
    sources: ["Button.tsx", "Button.doc.tsx"],
    props: [
      {
        name: "title",
        type: "string",
        optional: false,
        kind: "value",
        value: "Save",
        description: "What | it does.",
      },
      { name: "tone", type: '"a" | "b"', optional: true, kind: "value", default: '"a"', deprecated: "" },
    ],
    variants: { quiet: { tone: "b" } },
    shots: [{ ref: "Button", target: "web", path: ".case/shots/Button/web/default.png" }],
  });
  expectGolden(import.meta.dir, "read", `${text}\n`);
});
