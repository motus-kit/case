import { expect, test } from "bun:test";
import { VERSION } from "../packages/core/src/index";
import { extensions, manifest } from "./pack";

test("relative imports get extensions, others stay", () => {
  expect(extensions('export * from "./a";\nimport "./b.css";\nimport { c } from "react";')).toBe(
    'export * from "./a.js";\nimport "./b.css";\nimport { c } from "react";',
  );
  expect(extensions('type A = import("../x/y").A; const b = import("./z");')).toBe(
    'type A = import("../x/y.js").A; const b = import("./z.js");',
  );
});

test("a published package.json points at built files and real versions", () => {
  const p = manifest({
    ...{ name: "@motus-kit/case-web", private: true, version: "0.0.0" },
    exports: { ".": "./src/index.ts", "./viewer": "./src/viewer/main.tsx" },
    dependencies: { "@motus-kit/case": "workspace:*" },
    devDependencies: { react: "19.3.1" },
  });
  expect(p).toMatchObject({
    version: VERSION,
    license: "MIT",
    exports: { "./viewer": { types: "./dist/viewer/main.d.ts", default: "./dist/viewer/main.js" } },
    dependencies: { "@motus-kit/case": VERSION },
  });
  expect(Object.keys(p)).not.toContain("private");
  expect(Object.keys(p)).not.toContain("devDependencies");
});
