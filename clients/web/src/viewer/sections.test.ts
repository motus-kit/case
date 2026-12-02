import { expect, test } from "bun:test";
import { layout } from "./sections";

const ids = (md: string, a11y?: string) => layout(md, a11y).parts.map((p) => p.id);

test("text before the first ## is the intro; each ## is a section, in order", () => {
  const { intro, parts } = layout("Hi.\n\n## When to use\nOften.\n\n### Not\nRarely.\n\n## Tones\n- a");
  expect(intro).toBe("Hi.");
  expect(parts.map((p) => [p.id, p.title, p.text])).toEqual([
    ["playground", "", ""],
    ["variants", "", ""],
    ["when-to-use", "When to use", "Often.\n\n### Not\nRarely."],
    ["tones", "Tones", "- a"],
    ["api", "", ""],
    ["screenshots", "", ""],
  ]);
});

test("a heading named after a part of the page moves it there", () => {
  expect(ids("## Usage\n\n## api\nProps.\n\n## Playground")).toEqual([
    "variants",
    "usage",
    "api",
    "playground",
    "screenshots",
  ]);
  expect(layout("## API\nProps.").parts.find((p) => p.id === "api")).toEqual({
    id: "api",
    title: "API",
    text: "Props.",
    part: "api",
  });
});

test("accessibility: from the front matter, unless the doc has its own section", () => {
  expect(ids("## Tones", "Focus.")).toContain("accessibility");
  expect(
    layout("## Accessibility\nMine.", "Front.").parts.filter((p) => p.title === "Accessibility"),
  ).toEqual([{ id: "accessibility", title: "Accessibility", text: "Mine." }]);
});

test("## inside code is text; ids stay unique", () => {
  expect(layout("```md\n## not\n```").intro).toBe("```md\n## not\n```");
  expect(ids("## A\n## A\n## Variants!")).toEqual([
    "playground",
    "variants",
    "a",
    "a-2",
    "variants-2",
    "api",
    "screenshots",
  ]);
});
