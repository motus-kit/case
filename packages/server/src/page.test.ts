import { expect, test } from "bun:test";
import { pageFile, readPage, sourceLink } from "./page";

test("a doc's page sits beside it", () => {
  expect(pageFile("src/Button.doc.tsx")).toBe("src/Button.doc.md");
  expect(pageFile("App/Profile.doc.swift")).toBe("App/Profile.doc.md");
});

test("front matter gives fields, links and meta; the rest is the guide", () => {
  const page = readPage(`---
description: "A **button**."
status: beta
links:
  Figma: https://figma.com/x
  Spec: 'https://example.com/a:b'
meta:
  owner: Design
since: 1.2
---

## Use

Text.
`);
  expect(page).toEqual({
    description: "A **button**.",
    status: "beta",
    links: { Figma: "https://figma.com/x", Spec: "https://example.com/a:b" },
    meta: { since: "1.2", owner: "Design" },
    guide: "## Use\n\nText.",
  });
});

test("no front matter is all guide; empty is nothing", () => {
  expect(readPage("Just words.\n")).toEqual({ guide: "Just words." });
  expect(readPage("")).toEqual({});
});

test("a source link is only for files in the repo", () => {
  const remote = { web: "https://github.com/o/r/blob/HEAD", root: import.meta.dir };
  expect(sourceLink(remote, import.meta.path)).toBe("https://github.com/o/r/blob/HEAD/page.test.ts");
  expect(sourceLink({ ...remote, root: `${import.meta.dir}/x` }, import.meta.path)).toBeUndefined();
  expect(sourceLink(undefined, import.meta.path)).toBeUndefined();
});
