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

test("on web, a re-export loads its module when read, so a native-only one fails alone", () => {
  const babel = require("@babel/core") as typeof import("@babel/core");
  const theirs = {
    transform: ({ src, plugins }: { src: string; plugins?: unknown[] }) =>
      babel.transformSync(src, { plugins: plugins as never, configFile: false, babelrc: false }),
  };
  const { transform } = require("./transformer.js")(theirs, "/app") as {
    transform(p: object): { code: string };
  };
  const { code } = transform({
    src: 'export { Theme } from "./theme";\nexport { Native as Switch } from "./native";\n',
    filename: "ui/index.js",
    options: { dev: true, platform: "web", projectRoot: "/app" },
  });
  const loaded: string[] = [];
  const exports: Record<string, unknown> = {};
  const require_ = (m: string) => {
    loaded.push(m);
    if (m === "./native") throw new Error("not available on web");
    return { Theme: "theme" };
  };
  new Function("require", "exports", "globalThis", code)(require_, exports, {});
  expect(loaded).toEqual([]);
  // Fast Refresh reads every enumerable export, which would load them all.
  expect(Object.keys(exports)).toEqual([]);
  expect(exports.Theme).toBe("theme");
  expect(() => exports.Switch).toThrow("not available on web");
});
