import { expect, test } from "bun:test";
import { join } from "node:path";
import { project } from "../../../scripts/tmp";
import { findApp } from "./expo";

const WITH_CASE = 'module.exports = withCase(getDefaultConfig(__dirname), { root: "../.." });';

test("the app is the folder whose Metro config uses withCase", () => {
  const root = project({
    "packages/ui/metro.config.js": "module.exports = {};",
    "apps/mobile/metro.config.js": WITH_CASE,
    "node_modules/x/metro.config.js": WITH_CASE,
  });
  expect(findApp(root)).toBe(join(root, "apps/mobile"));
  expect(findApp(project({ "metro.config.js": WITH_CASE }))).toBeDefined();
  expect(findApp(project({ "src/a.tsx": "" }))).toBeUndefined();
});
