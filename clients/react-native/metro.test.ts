import { expect, test } from "bun:test";
import { rmSync } from "node:fs";
import { project } from "../../scripts/tmp";

const { withCase } = require("./metro.js") as {
  withCase(c: object): { resolver: { resolveRequest(c: object, n: string, p: string): unknown } };
};

test("an optional module the app doesn't have is empty; any other missing one still fails", () => {
  const root = project({ "package.json": "{}" });
  try {
    const missing = () => {
      throw new Error("not found");
    };
    const { resolver } = withCase({ projectRoot: root, resolver: { resolveRequest: missing } });
    const context = { originModulePath: `${root}/App.tsx` };
    expect(resolver.resolveRequest(context, "react-native-view-shot", "ios")).toEqual({ type: "empty" });
    expect(() => resolver.resolveRequest(context, "left-pad", "ios")).toThrow("not found");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
