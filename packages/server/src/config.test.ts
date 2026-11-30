import { expect, test } from "bun:test";
import { join } from "node:path";
import { project } from "../../../scripts/tmp";
import { autoPort, duration, IGNORE, loadConfig } from "./config";
import { hasWeb } from "./discover";

test("an empty config gets every default, found from a subfolder", async () => {
  const root = project({
    "case.config.ts": `import { defineConfig } from "@motus-kit/case"; export default defineConfig({});`,
    "src/x.ts": "",
  });
  const c = await loadConfig(join(root, "src"));
  expect(c).toEqual({
    root,
    path: join(root, "case.config.ts"),
    roots: [root],
    match: /\.doc\.(tsx|swift|kt)$/,
    ignore: IGNORE,
    out: join(root, ".case"),
    port: "auto",
    idle: { server: 1_800_000, browser: 300_000 },
    pages: 4,
    browser: "pinned",
    prewarm: true,
  });
});

test("a full config, with flags on top", async () => {
  const root = project({
    "case.config.tsx": `import { defineConfig } from "@motus-kit/case";
      import { roots } from "./roots";
      export default defineConfig({
        docs: { roots, match: /\\.story\\.tsx$/, ignore: ["vendor"] },
        out: "out", port: 5000, web: { provider: "./case.provider.tsx" },
        idle: { server: "off", browser: "90s" }, pages: 2, browser: "system", prewarm: false,
      });`,
    "roots.ts": `export const roots = ["src", "lib"];`,
  });
  const c = await loadConfig(root, undefined, { port: 6000, idleBrowser: "1m" });
  expect(c).toMatchObject({
    roots: [join(root, "src"), join(root, "lib")],
    match: /\.story\.tsx$/,
    ignore: ["vendor"],
    out: join(root, "out"),
    port: 6000,
    provider: join(root, "case.provider.tsx"),
    idle: { server: Number.POSITIVE_INFINITY, browser: 60_000 },
    pages: 2,
    browser: "system",
    prewarm: false,
  });
});

test("a provider written in the config: packages and styles it imports are stubbed here", async () => {
  const root = project({
    "case.config.tsx": `import { Theme } from "./theme";
      import "./app.css";
      export default { web: { provider: ({ children }) => <Theme value="dark">{children}</Theme> } };`,
    "theme.ts": `import { createContext } from "react"; export const Theme = createContext("light").Provider;`,
  });
  const c = await loadConfig(root);
  expect(c).toMatchObject({ provider: join(root, "case.config.tsx"), inline: true });
});

test("no config: cwd is the root. Bad input says what is wrong", async () => {
  const root = project();
  expect((await loadConfig(root)).root).toBe(root);
  expect(loadConfig(root, "nope.ts")).rejects.toThrow("no config at");
  expect(() => duration("soon")).toThrow('bad duration "soon"');
  expect(autoPort("/a")).toBe(autoPort("/a"));
  const bad = project({ "case.config.ts": "export const x = 1" });
  expect(loadConfig(bad)).rejects.toThrow("no default export");
});

test("only a project whose docs are all native has no web", async () => {
  const web = async (files: Record<string, string>) =>
    hasWeb(await loadConfig(project({ "case.config.ts": "export default {};", ...files })));
  expect(await web({})).toBe(true);
  expect(await web({ "A.doc.swift": "", "b/B.doc.kt": "" })).toBe(false);
  expect(await web({ "A.doc.swift": "", "B.doc.tsx": "" })).toBe(true);
});
