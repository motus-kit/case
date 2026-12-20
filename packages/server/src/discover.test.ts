import { expect, test } from "bun:test";
import { join } from "node:path";
import { project } from "../../../scripts/tmp";
import { platformsOf } from "./discover";

test("React Native docs also target web when react-native-web is installed", () => {
  const deps = (d: Record<string, string>) => JSON.stringify({ dependencies: d });
  const root = project({
    "app/package.json": deps({ react: "19", "react-dom": "19", "react-native": "0.88" }),
    "app/web/package.json": deps({
      react: "19",
      "react-dom": "19",
      "react-native": "0.88",
      "react-native-web": "0.20",
    }),
    "app/ui/package.json": JSON.stringify({ peerDependencies: { react: "19", "react-native": "0.88" } }),
    "web/package.json": deps({ react: "19", "react-dom": "19" }),
  });
  expect(platformsOf(join(root, "app/A.doc.tsx"), root)).toEqual(["react-native"]);
  expect(platformsOf(join(root, "app/web/A.doc.tsx"), root)).toEqual(["react-native", "web"]);

  const monorepo = project({
    "app/package.json": deps({
      react: "19",
      "react-dom": "19",
      "react-native": "0.88",
      "react-native-web": "0.20",
    }),
    "app/ui/package.json": JSON.stringify({ peerDependencies: { react: "19", "react-native": "0.88" } }),
  });
  expect(platformsOf(join(monorepo, "app/ui/A.doc.tsx"), join(monorepo, "app"))).toEqual([
    "react-native",
    "web",
  ]);
  expect(platformsOf(join(root, "web/A.doc.tsx"), root)).toEqual(["web"]);
});
