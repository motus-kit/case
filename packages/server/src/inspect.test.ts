import { expect, setDefaultTimeout, test } from "bun:test";
import { symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Json } from "@motus-kit/case";
import { project } from "../../../scripts/tmp";
import { loadConfig } from "./config";
import { Docs } from "./docs";
import { Inspect } from "./inspect";
import { Schema } from "./schema";
import { Shots } from "./shots";

// Only a hang should time out, however slow the machine.
setDefaultTimeout(60_000);

async function make(specs?: string[]) {
  const root = project({
    "tsconfig.json": `{"compilerOptions":{"strict":true,"jsx":"react-jsx"}}`,
    "case.config.ts": "export default {}",
    "Button.tsx": `/** x */ export type P = { title: string; n?: number; tone?: "a" | "b"; items?: string[];
      /** Fires on a tap. */ onPress?: () => void; any?: { deep: number } };
      export const Button = (p: P) => null;`,
    "Button.doc.tsx": `import { action, doc } from "@motus-kit/case"; import { Button } from "./Button";
      export default doc(Button, { props: { title: "Save", onPress: action("onPress") } });`,
    "Other.doc.tsx": `import { doc } from "@motus-kit/case"; export default doc((p: { z: 1 }) => null, {});`,
  });
  symlinkSync(join(import.meta.dir, "../../../examples/web/node_modules"), join(root, "node_modules"));
  const config = await loadConfig(root);
  const docs = new Docs(config);
  await docs.scan();
  const schema = new Schema(root, config.out, specs);
  const inspect = new Inspect(config, docs, new Shots(root, config.out), schema);
  const close = async () => {
    docs.close();
    await inspect.close();
  };
  return { inspect, close, root, docs };
}

test("set takes what the types take, and says what they don't", async () => {
  const { inspect, close } = await make();
  const check = (props: Record<string, Json>) =>
    inspect.check({ id: "Button" }, props).then(
      () => "ok",
      (e: Error) => e.message,
    );
  const good = { title: "x", n: 4, tone: "b", items: [], onPress: { $action: "go" }, any: [1] };
  expect(await check(good)).toBe("ok");
  expect(await check({ titel: "x" })).toStartWith(`no prop "titel" in Button; it has title n`);
  expect(await check({ title: 4 })).toBe("title: expected string, got 4");
  expect(await check({ title: null })).toBe("title: expected string, got null");
  expect(await check({ tone: "c" })).toBe(`tone: expected "a" | "b", got "c"`);
  expect(await check({ items: "c" })).toBe(`items: expected string[], got "c"`);
  expect(await check({ onPress: 1 })).toContain(`{"$action":"name"}`);
  await close();
});

test("grep reads prop names and comments", async () => {
  const { inspect, close } = await make();
  const ids = async (grep: string) => (await inspect.list({ grep })).map((d) => d.id);
  expect(await ids("onpress")).toEqual(["Button"]);
  expect(await ids("on a tap")).toEqual(["Button"]);
  expect(await ids("z")).toEqual(["Other"]);
  expect(await ids("e")).toEqual(["Button", "Other"]);
  expect((await inspect.list({ types: true }))[0]?.types?.[0]).toMatchObject({
    name: "title",
    value: "Save",
  });
  await close();
});

test("without a checker, the doc's own props are what is known", async () => {
  const { inspect, close } = await make(["no-such-checker"]);
  const d = await inspect.get("Button");
  expect(d.error).toContain("no type checker");
  expect(d.props.map((p) => [p.name, p.type, p.kind])).toEqual([
    ["title", "string", "value"],
    ["onPress", "object", "action"],
  ]);
  await inspect.check({ id: "Button" }, { anything: 1 });
  await close();
});

test("parity says nothing about a side whose types could not be read", async () => {
  const { inspect, close, root, docs } = await make(["no-such-checker"]);
  writeFileSync(
    join(root, "Button.doc.swift"),
    `struct ButtonDoc: CaseDoc { struct Props: Codable { var label = "Save" } }`,
  );
  await docs.scan();
  const d = await inspect.get("Button", "ios");
  expect(d.platforms.sort()).toEqual(["ios", "web"]);
  expect(d.parity).toBeUndefined();
  await close();
});

test("a Swift doc brings its own types, and is compared with the web one", async () => {
  const { inspect, close, root, docs } = await make();
  writeFileSync(
    join(root, "Button.doc.swift"),
    `struct ButtonDoc: CaseDoc { struct Props: Codable { var title = "Save"; var count = 1 } }`,
  );
  await docs.scan();
  const d = await inspect.get("Button", "ios");
  expect(d.platforms.sort()).toEqual(["ios", "web"]);
  expect(d.parity).toEqual(["ios count ↔ web n", "ios missing tone items any"]);
  const check = (props: Record<string, Json>) =>
    inspect.check({ id: "Button" }, props).then(
      () => "ok",
      (e: Error) => e.message,
    );
  expect(await check({ count: 2 })).toBe("ok");
  expect(await check({ title: 4 })).toBe("title: expected string, got 4");
  await close();
});
