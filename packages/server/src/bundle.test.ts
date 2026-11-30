import { expect, test } from "bun:test";
import { project } from "../../../scripts/tmp";
import { bundle, run, stubModule } from "./bundle";

async function load(files: Record<string, string>) {
  const root = project(files);
  const { code, inputs } = await bundle(`${root}/A.doc.tsx`);
  return { mod: run(code, { mod: stubModule }), inputs: inputs.map((f) => f.slice(root.length + 1)).sort() };
}
const name = (v: unknown) => (v as { $value?: string }).$value;

test("a large barrel stubs its components and still loads its real files", async () => {
  const n = Array.from({ length: 40 }, (_, i) => `C${i}`);
  const { mod, inputs } = await load({
    "A.doc.tsx": `import { C3, C39, file, dir, json, both } from "./ui"; export default { C3, C39, file, dir, json, both }`,
    "ui/index.ts": `${n.map((c) => `export { ${c} } from "./${c}";`).join("\n")}
      export { file } from "./file"; export { dir } from "./dir"; export { both } from "./both";
      export { default as json } from "./data.json";`,
    ...Object.fromEntries(n.map((c) => [`ui/${c}.tsx`, `throw new Error("must not load")`])),
    "ui/file.ts": "export const file = 1",
    "ui/dir/index.ts": "export const dir = 2",
    "ui/data.json": `{"n":3}`,
    "ui/both.ts": `export const both = "ts"`,
    "ui/both.tsx": `throw new Error("must not load")`,
  });
  const { C3, C39, ...real } = mod.default as Record<string, unknown>;
  expect([name(C3), name(C39)]).toEqual(["./C3", "./C39"]);
  expect(real).toEqual({ file: 1, dir: 2, json: { n: 3 }, both: "ts" });
  expect(inputs).toEqual([
    "A.doc.tsx",
    "ui/both.ts",
    "ui/data.json",
    "ui/dir/index.ts",
    "ui/file.ts",
    "ui/index.ts",
  ]);
});

test("every kind of import of a stubbed module gives the same value", async () => {
  const { mod } = await load({
    "A.doc.tsx": `import { X } from "shared"; import { again } from "./f";
      const req = require("shared").X;
      export default [X, again, req]; export const lazy = import("shared").then((m) => m.X);`,
    "f.ts": `import { X } from "shared"; export const again = X;`,
  });
  const [x, again, req] = mod.default as unknown[];
  expect([again === x, req === x, (await mod.lazy) === x]).toEqual([true, true, true]);
  expect(name(x)).toBe("shared");
});
