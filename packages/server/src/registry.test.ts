import { expect, test } from "bun:test";
import { readFileSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { project } from "../../../scripts/tmp";
import { loadConfig } from "./config";
import { Docs } from "./docs";
import { writeRegistry } from "./registry";

test("each project gets a registry of its docs, the root server's url, and its provider inside the root's", async () => {
  const root = project({
    "case.config.ts": `export default { reactNative: { provider: "./theme.tsx" } };`,
    "apps/mobile/case.config.ts": `export default { reactNative: { provider: "./app.tsx" } };`,
  });
  const config = await loadConfig(root);
  const doc = (id: string, file: string) => ({ id, file: join(root, file), platforms: ["react-native"] });
  const docs = {
    all: () => [doc("A", "apps/mobile/A.doc.tsx"), doc("B", "src/B.doc.tsx")],
  } as unknown as Docs;
  writeRegistry(config, docs, "http://localhost:41001");
  const mobile = readFileSync(join(root, "apps/mobile/.case/registry.ts"), "utf8");
  expect(mobile).toContain(`export const url = "http://localhost:41001";`);
  expect(mobile).toContain(`"A": () => require("../A.doc.tsx")`);
  expect(mobile).not.toContain(`"B"`);
  expect(mobile).toContain(`[require("../../../theme.tsx").default, require("../app.tsx").default]`);
  expect(mobile).toContain("h(A, null, h(B, null, children))");
  const top = readFileSync(join(root, ".case/registry.ts"), "utf8");
  expect(top).toContain(`"B": () => require("../src/B.doc.tsx")`);
  expect(top).toContain(`export const provider = () => require("../theme.tsx").default;`);
});

test("the registry lists docs and is rewritten only when the list changes", async () => {
  const root = project({ "package.json": '{"dependencies":{"react-native":"1"}}', "Button.doc.tsx": "" });
  const config = await loadConfig(root);
  const docs = new Docs(config);
  await docs.scan();
  const file = join(root, ".case/registry.ts");
  writeRegistry(config, docs, "http://x:1");
  const text = readFileSync(file, "utf8");
  expect(text).toContain('export const url = "http://x:1";');
  expect(text).toContain('"Button": () => require("../Button.doc.tsx"),');
  rmSync(file);
  writeRegistry(config, docs, "http://x:1");
  const { mtimeMs } = statSync(file);
  await Bun.sleep(5);
  writeRegistry(config, docs, "http://x:1");
  expect(statSync(file).mtimeMs).toBe(mtimeMs);
  docs.close();
});
