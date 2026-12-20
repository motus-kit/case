import { afterEach, expect, test } from "bun:test";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { project, put } from "../../../scripts/tmp";
import { loadConfig } from "./config";
import { Docs } from "./docs";

let open: Docs[] = [];
afterEach(() => {
  for (const d of open) d.close();
  open = [];
});
async function docs(files: Record<string, string>) {
  const root = project({ "case.config.ts": "export default {}", ...files });
  const d = new Docs(await loadConfig(root));
  open.push(d);
  await d.scan();
  return { root, d };
}
const head = `import { doc, action } from "@motus-kit/case";\n`;

test("evaluates props, variants, slots; stubs components, packages and assets", async () => {
  const { d } = await docs({
    "Button.doc.tsx": `${head}import { Button } from "./Button"; import logo from "./l.png";
      import * as All from "some-lib"; import Def, { named } from "other";
      import { long } from "./fixtures"; import data from "./d.json";
      export default doc(Button, { props: { title: "Save", onPress: action("onPress"), logo, n: data.n,
        when: named, set: new Set([1]), d: new Date(0), u: undefined, all: All.thing, def: Def },
        variants: { long: { title: long } }, slots: { icon: () => <b/> }, canvas: { width: 390 } });`,
    "Button.tsx": `throw new Error("must not load")`,
    "fixtures.ts": `export const long = "x".repeat(3);`,
    "d.json": `{"n": 4}`,
  });
  expect(d.list({ props: true })).toEqual([
    {
      id: "Button",
      path: "Button.doc.tsx",
      platforms: ["web"],
      variants: ["default", "long"],
      slots: ["icon"],
      fills: { icon: [{ name: "default", code: "<b/>" }] },
      width: 390,
      props: {
        title: "Save",
        onPress: { $action: "onPress" },
        logo: { $asset: "./l.png" },
        n: 4,
        when: { $value: "other" },
        set: { $value: "Set" },
        d: { $value: "1970-01-01T00:00:00.000Z" },
        all: { $value: "some-lib" },
        def: { $value: "other" },
      },
      variantProps: { long: { title: "xxx" } },
    },
  ]);
});

test("a hang, a throw, a syntax error and no default export are listed, not dropped", async () => {
  const { d } = await docs({
    "Hang.doc.tsx": "while (true) {}",
    "None.doc.tsx": "export const x = 1",
    "Ok.doc.tsx": `${head}export default doc(() => null)`,
    "Syntax.doc.tsx": "export default (",
    "Throw.doc.tsx": `throw new TypeError("boom")`,
  });
  const errors = Object.fromEntries(d.list().map((x) => [x.id, x.error]));
  expect(errors.Hang).toBe("eval took over 200 ms");
  expect(errors.None).toContain("no default export");
  expect(errors.Ok).toBeUndefined();
  expect(errors.Syntax).toContain("Syntax.doc.tsx:1");
  expect(errors.Throw).toBe("TypeError: boom");
});

test("an edited fixture changes only the docs that read it", async () => {
  const src = (f: string) =>
    `${head}import { v } from "./${f}"; export default doc(() => 0, { props: { v } })`;
  const { root, d } = await docs({
    "A.doc.tsx": src("a"),
    "B.doc.tsx": src("b"),
    "a.ts": "export const v = 1",
    "b.ts": "export const v = 1",
  });
  const a = put(root, "a.ts", "export const v = 2");
  expect(d.dependents(a)).toEqual([`${root}/A.doc.tsx`]);
  await d.refresh(`${root}/A.doc.tsx`);
  expect(d.list({ props: true }).map((x) => x.props)).toEqual([{ v: 2 }, { v: 1 }]);
});

test("platforms follow the nearest package.json; ids clash per platform", async () => {
  const ok = `${head}export default doc(() => null)`;
  const { d } = await docs({
    "app/package.json": `{"dependencies":{"react-native":"1"}}`,
    "app/Card.doc.tsx": ok,
    "web/package.json": `{"dependencies":{"react-dom":"1"}}`,
    "web/Card.doc.tsx": ok,
    "web/x/Card.doc.tsx": ok,
    "node_modules/z/Z.doc.tsx": ok,
  });
  expect(d.list().map((x) => [x.path, x.platforms[0], x.error ?? ""])).toEqual([
    ["app/Card.doc.tsx", "react-native", ""],
    ["web/Card.doc.tsx", "web", ""],
    ["web/x/Card.doc.tsx", "web", "id Card is also web/Card.doc.tsx; set id: in one of them"],
  ]);
});

test("refs: exact, variant, prefix, globs, errors", async () => {
  const ok = `${head}export default doc(() => null, { variants: { on: {} } })`;
  const { d } = await docs({ "Button.doc.tsx": ok, "forms/Button2.doc.tsx": ok, "forms/Field.doc.tsx": ok });
  expect(d.resolve("Button")).toEqual([{ id: "Button" }]);
  expect(d.resolve("Fie:on")).toEqual([{ id: "Field", variant: "on" }]);
  expect(d.resolve("Button*").map((r) => r.id)).toEqual(["Button", "Button2"]);
  expect(d.resolve("forms/*").map((r) => r.id)).toEqual(["Button2", "Field"]);
  expect(() => d.resolve("Bu")).toThrow('"Bu" matches Button Button2');
  expect(() => d.resolve("Nope")).toThrow('no doc "Nope"');
  expect(() => d.resolve("Field:off")).toThrow('no variant "off" in Field: default on');
  expect(d.everyRef()).toHaveLength(6);
});

test("overrides merge, reset, and end when the doc changes", async () => {
  const { root, d } = await docs({ "A.doc.tsx": `${head}export default doc(() => null)` });
  const a = { id: "A" };
  d.set(a, { x: 1 });
  expect(d.set(a, { y: 2 })).toEqual({ x: 1, y: 2 });
  expect(d.allOverrides()).toEqual({ "A:default": { x: 1, y: 2 } });
  d.reset(a);
  expect(d.overrides(a)).toBeUndefined();
  d.set(a, { x: 1 });
  await d.refresh(`${root}/A.doc.tsx`);
  expect(d.overrides(a)).toEqual({ x: 1 });
  put(root, "A.doc.tsx", `${head}export default doc(null, { props: { changed: true } });`);
  await d.refresh(`${root}/A.doc.tsx`);
  expect(d.overrides(a)).toBeUndefined();
});

test("each session has its own props, apart from the viewer's", async () => {
  const { root, d } = await docs({ "A.doc.tsx": `${head}export default doc(() => null)` });
  const a = { id: "A" };
  d.set(a, { x: 1 });
  d.set(a, { x: 2 }, "one");
  d.set(a, { y: 3 }, "two");
  expect([d.overrides(a), d.overrides(a, "one"), d.overrides(a, "two")]).toEqual([
    { x: 1 },
    { x: 2 },
    { y: 3 },
  ]);
  expect(d.allOverrides()).toEqual({ "A:default": { x: 1 } });
  d.reset(a, "one");
  expect([d.overrides(a), d.overrides(a, "one")]).toEqual([{ x: 1 }, undefined]);
  expect(() => d.set(a, { x: 1 }, "no/slash")).toThrow('session "no/slash"');
  put(root, "A.doc.tsx", `${head}export default doc(null, { props: { changed: true } });`);
  await d.refresh(`${root}/A.doc.tsx`);
  expect(d.overrides(a, "two")).toBeUndefined();
});

test("a doc saved before the watcher says so is found; a deleted one stays gone", async () => {
  const { root, d } = await docs({ "A.doc.tsx": `${head}export default doc(() => null)` });
  put(root, "B.doc.tsx", `${head}export default doc(() => null)`);
  expect(() => d.resolve("B")).toThrow('no doc "B"');
  expect(await d.find("B")).toEqual([{ id: "B" }]);
  rmSync(`${root}/B.doc.tsx`);
  await d.refreshAll([`${root}/B.doc.tsx`]);
  expect(d.all().map((e) => e.id)).toEqual(["A"]);
  await expect(d.find("Nope")).rejects.toThrow('no doc "Nope"');
});

test("a package.json caught mid-edit doesn't break the scan", async () => {
  const { root, d } = await docs({ "A.doc.tsx": `${head}export default doc(() => null)` });
  put(root, "package.json", "{");
  await d.scan();
  expect(d.list().map((e) => [e.id, e.platforms])).toEqual([["A", ["web"]]]);
});

test("a restart takes unchanged docs from the cache and reads changed ones", async () => {
  const doc = (n: string) => `${head}import { ${n} } from "./${n}"; import { t } from "./${n}.fx";
    export default doc(${n}, { props: { title: t } });`;
  const { root, d } = await docs({
    "A.doc.tsx": doc("A"),
    "A.fx.ts": `export const t = "a";`,
    "B.doc.tsx": doc("B"),
    "B.fx.ts": `export const t = "b";`,
  });
  d.close();
  // Marks A in the cache: read again, it would lose the mark.
  const cache = join(root, ".case/cache/docs.json");
  const c = JSON.parse(readFileSync(cache, "utf8"));
  c.docs[join(root, "A.doc.tsx")].value.data.props.title = "kept";
  writeFileSync(cache, JSON.stringify(c));
  await Bun.sleep(5);
  put(root, "B.fx.ts", `export const t = "b2";`);
  const next = new Docs(await loadConfig(root));
  open.push(next);
  await next.scan();
  expect(next.list({ props: true }).map((x) => x.props?.title)).toEqual(["kept", "b2"]);
});

test("a doc that failed is read again once what it imports is fixed, and after a restart", async () => {
  const { root, d } = await docs({
    "A.doc.tsx": `${head}import { t } from "./A.fx"; export default doc(() => null, { props: { t } });`,
    "A.fx.ts": `export const t = ;`,
  });
  expect(d.all()[0]?.error).toBeTruthy();
  d.close();
  put(root, "A.fx.ts", `export const t = "ok";`);
  const next = new Docs(await loadConfig(root));
  open.push(next);
  await next.scan();
  expect(next.list({ props: true })[0]?.props?.t).toBe("ok");
  put(root, "A.fx.ts", `export const t = ;`);
  await next.refresh(join(root, "A.doc.tsx"));
  put(root, "A.fx.ts", `export const t = "again";`);
  // The watcher saw only the fixture: the doc that failed must still be read again.
  expect(next.dependents(join(root, "A.fx.ts"))).toEqual([join(root, "A.doc.tsx")]);
  await next.fresh("A");
  expect(next.list({ props: true })[0]?.props?.t).toBe("again");
});

test("a variant saved before the watcher says so is found", async () => {
  const { root, d } = await docs({ "A.doc.tsx": `${head}export default doc(() => null)` });
  await Bun.sleep(5);
  put(root, "A.doc.tsx", `${head}export default doc(() => null, { variants: { full: {} } })`);
  expect(await d.find("A:full")).toEqual([{ id: "A", variant: "full" }]);
});
