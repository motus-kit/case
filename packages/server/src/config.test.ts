import { expect, test } from "bun:test";
import { join } from "node:path";
import { project } from "../../../scripts/tmp";
import { autoPort, duration, IGNORE, loadConfig, projectOf } from "./config";
import { hasWeb, isDoc } from "./discover";

test("an empty config gets every default, found from a subfolder", async () => {
  const root = project({
    "case.config.ts": `import { defineConfig } from "@motus-kit/case"; export default defineConfig({});`,
    "src/x.ts": "",
  });
  const c = await loadConfig(join(root, "src"));
  expect(c).toEqual({
    root,
    path: join(root, "case.config.ts"),
    docs: [{ base: root, glob: "**/*.doc.{tsx,swift,kt}" }],
    ignore: IGNORE,
    out: join(root, ".case"),
    port: "auto",
    providers: {},
    projects: [],
    idle: { server: 1_800_000, browser: 300_000 },
    browser: "pinned",
  });
});

test("a full config, with flags on top", async () => {
  const root = project({
    "case.config.tsx": `import { defineConfig } from "@motus-kit/case";
      import { roots } from "./roots";
      export default defineConfig({
        docs: roots.map((r) => r + "/**/*.doc.tsx"), ignore: ["vendor"],
        out: "out", web: { provider: "./case.provider.tsx" },
      });`,
    "roots.ts": `export const roots = ["src", "lib"];`,
  });
  const c = await loadConfig(root, undefined, {
    port: "6000",
    "idle-server": "off",
    "idle-browser": "1m",
    browser: "system",
  });
  expect(c).toMatchObject({
    docs: [
      { base: join(root, "src"), glob: "**/*.doc.tsx" },
      { base: join(root, "lib"), glob: "**/*.doc.tsx" },
    ],
    ignore: ["vendor"],
    out: join(root, "out"),
    port: 6000,
    providers: { web: { file: join(root, "case.provider.tsx"), read: ".default" } },
    idle: { server: Number.POSITIVE_INFINITY, browser: 60_000 },
    browser: "system",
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
  expect(c.providers.web).toEqual({ file: join(root, "case.config.tsx"), read: ".default.web.provider" });
});

test("no config: cwd is the root. Bad input says what is wrong", async () => {
  const root = project();
  expect((await loadConfig(root)).root).toBe(root);
  expect(loadConfig(root, "nope.ts")).rejects.toThrow("no config at");
  expect(() => duration("soon")).toThrow('bad duration "soon"');
  expect(loadConfig(root, undefined, { port: "x" })).rejects.toThrow('bad port "x"');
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

test("configs below the root are its projects: their docs, out folders and providers", async () => {
  const cfg = (o: string) => `export default ${o};`;
  const root = project({
    "case.config.ts": cfg(`{ web: { provider: "./theme.tsx" } }`),
    "apps/web/case.config.ts": cfg(`{ web: { provider: "./app.tsx" }, docs: "src/**/*.doc.tsx" }`),
    "apps/mobile/case.config.tsx": cfg(
      `{ docs: ["**/*.doc.tsx", "../../packages/ui/**/*.doc.tsx"], out: "shots" }`,
    ),
    "apps/mobile/case.config.ts": cfg("{}"),
  });
  const c = await loadConfig(root);
  const [mobile, web] = c.projects;
  expect(c.projects.map((p) => p.path)).toEqual([
    join(root, "apps/mobile/case.config.tsx"),
    join(root, "apps/web/case.config.ts"),
  ]);
  expect(mobile?.out).toBe(join(root, "apps/mobile/shots"));
  expect(web?.providers.web).toEqual({ file: join(root, "apps/web/app.tsx"), read: ".default" });
  expect(isDoc(c, join(root, "apps/web/src/B.doc.tsx")) && isDoc(c, join(root, "a/B.doc.tsx"))).toBe(true);
  expect(projectOf(c, join(root, "packages/ui/Button.doc.tsx"))).toBe(mobile);
  expect(projectOf(c, join(root, "apps/web/src/Card.doc.tsx"))).toBe(web);
  expect(projectOf(c, join(root, "src/Root.doc.tsx"))).toBeUndefined();
  // Run in a project, it is the whole config, as before.
  expect((await loadConfig(join(root, "apps/web"))).projects).toEqual([]);
});
