import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sameReact } from "./web";

const app = (react: string, dom: string) => {
  const root = mkdtempSync(join(tmpdir(), "case-react-"));
  for (const [name, version] of [
    ["react", react],
    ["react-dom", dom],
  ]) {
    mkdirSync(join(root, "node_modules", name as string), { recursive: true });
    writeFileSync(
      join(root, "node_modules", name as string, "package.json"),
      JSON.stringify({ name, version }),
    );
  }
  return root;
};

test("react and react-dom of different versions fail with the fix", () => {
  expect(() => sameReact(app("19.3.0", "19.3.1"))).toThrow(
    "react 19.3.0 and react-dom 19.3.1 differ; install react-dom@19.3.0",
  );
  expect(() => sameReact(app("19.3.0", "19.3.0"))).not.toThrow();
});
