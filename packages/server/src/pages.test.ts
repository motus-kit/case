import { expect, test } from "bun:test";
import { toPage } from "./pages";

test("title from front matter, else the first heading (left out of the body), else the file", () => {
  expect(toPage("a/intro.md", "---\ntitle: Hi\nfolder: Guides/Setup\norder: 2\n---\n\nText")).toMatchObject({
    title: "Hi",
    folder: "Guides/Setup",
    order: 2,
  });
  const page = toPage("a/intro.md", "# Getting started\n\nText");
  expect(page.title).toBe("Getting started");
  expect(page.body).not.toContain("# Getting started");
  expect(toPage("a/intro.md", "Text").title).toBe("intro");
  expect(toPage("a/intro.md", "Text").folder).toBeUndefined();
});
