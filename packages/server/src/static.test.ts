import { expect, test } from "bun:test";
import { markdown } from "./static";

test("markdown: a file per page and component, and llms.txt listing them", () => {
  const out = markdown(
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
