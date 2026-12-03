import { expect, test } from "bun:test";
import { join } from "node:path";
import { project } from "../../../scripts/tmp";
import { platformsOf } from "./discover";

test("react-dom beside react-native is for the web build: the docs are React Native", () => {
  const deps = (d: Record<string, string>) => JSON.stringify({ dependencies: d });
  const root = project({
    "app/package.json": deps({ react: "19", "react-dom": "19", "react-native": "0.88" }),
    "web/package.json": deps({ react: "19", "react-dom": "19" }),
  });
  expect(platformsOf(join(root, "app/A.doc.tsx"), root)).toEqual(["react-native"]);
  expect(platformsOf(join(root, "web/A.doc.tsx"), root)).toEqual(["web"]);
});
