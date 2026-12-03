import { expect, test } from "bun:test";
import { join } from "node:path";
import { project } from "../../../scripts/tmp";
import { platformsOf } from "./discover";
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

test("react-dom beside react-native is for the web build: the docs are React Native", () => {
  const deps = (d: Record<string, string>) => JSON.stringify({ dependencies: d });
  const root = project({
    "app/package.json": deps({ react: "19", "react-dom": "19", "react-native": "0.88" }),
    "web/package.json": deps({ react: "19", "react-dom": "19" }),
  });
  expect(platformsOf(join(root, "app/A.doc.tsx"), root)).toEqual(["react-native"]);
  expect(platformsOf(join(root, "web/A.doc.tsx"), root)).toEqual(["web"]);
});
