import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test";
import { symlinkSync } from "node:fs";
import { join } from "node:path";
import { expectGolden } from "../../../scripts/golden";
import { project, put } from "../../../scripts/tmp";
import { SPECS } from "./checker";
import { Schema } from "./schema";

// Only a hang should time out, however slow the machine.
setDefaultTimeout(60_000);

let open: Schema[] = [];
afterEach(async () => {
  await Promise.all(open.map((s) => s.close()));
  open = [];
});
function schema(root: string, specs?: string[]) {
  const s = new Schema(root, join(root, ".case"), specs);
  open.push(s);
  return s;
}
function make(files: Record<string, string>) {
  const root = project({
    "tsconfig.json": `{"compilerOptions":{"strict":true,"jsx":"react-jsx"}}`,
    ...files,
  });
  symlinkSync(join(import.meta.dir, "../../../examples/web/node_modules"), join(root, "node_modules"));
  return root;
}
const doc = (c: string, from = c) =>
  `import { doc } from "@motus-kit/case"; import { ${c} } from "./${from}"; export default doc(${c}, {});`;

const files = {
  "size.ts": `export type Size = "s" | "m" | 4;`,
  "Plain.tsx": `import type { ReactNode } from "react"; import type { Size } from "./size";
    export interface Base { /** From the base. */ id: string }
    export interface Props extends Base {
      /** Label text.
       *  Second line. */
      title: string | null;
      /** @deprecated Use density */
      size?: Size;
      /** @default 3 */
      rows?: number;
      icon?: ReactNode;
      children: ReactNode;
      on?: true;
      both?: string | number;
      list?: readonly string[];
      nested?: { a: number };
      onPick?(id: string): void;
      renderItem?: (n: number) => ReactNode;
    }
    export const Plain = ({ title, size: s = "m", on, ...rest }: Props) => <b>{title}</b>;`,
  "Plain.doc.tsx": doc("Plain"),
  "Memo.tsx": `import { forwardRef, memo } from "react";
    export const Memo = memo(forwardRef<HTMLButtonElement, { label: string; wide?: boolean }>(
      ({ label, wide = false }, ref) => <button ref={ref}>{label}</button>));`,
  "Memo.doc.tsx": doc("Memo"),
  "Native.tsx": `import type { ComponentProps } from "react";
    export function Native(props: ComponentProps<"button"> & { tone?: "a" | "b" }) {
      const { tone = "a", type = "button", ...rest } = props;
      return <button type={type} data-tone={tone} {...rest} />;
    }`,
  "Native.doc.tsx": doc("Native"),
  "Old.tsx": `import { Component } from "react";
    export class Old extends Component<{ name: string }> { override render() { return this.props.name; } }`,
  "Old.doc.tsx": doc("Old"),
  "Inline.doc.tsx": `import { doc } from "@motus-kit/case";
    const d = doc(({ n = 1 }: { n?: number }) => <i>{n}</i>, {}); export default d;`,
  "None.doc.tsx": `import { doc } from "@motus-kit/case"; export default doc(() => null, {});`,
  "Gone.doc.tsx": doc("Gone"),
  "Not.doc.tsx": `export default 4;`,
};

describe.each([
  ["tsgo", SPECS.slice(0, 2)],
  ["typescript", SPECS.slice(2)],
])("%s", (_, specs) => {
  test("reads every kind of component alike", async () => {
    const root = make(files);
    const names = Object.keys(files).filter((f) => f.endsWith(".doc.tsx"));
    const got = await schema(root, specs).get(names.map((f) => join(root, f)));
    const text = names.map((n) => {
      const { ok, error } = got[join(root, n)] ?? {};
      const props = ok?.props.map((p) => `  ${JSON.stringify(p)}`) ?? [];
      const more = ok?.inherited.length ? [`  inherits onClick ${ok.inherited.includes("onClick")}`] : [];
      return [
        `${n} ${ok?.file?.replace(`${root}/`, "") ?? "-"}:${ok?.line ?? "-"} ${error ?? ""}`,
        ...props,
        ...more,
      ].join("\n");
    });
    expectGolden(import.meta.dir, "schema", `${text.join("\n")}\n`);
  });

  test("a type saved in another file is seen; a new server reads the cache", async () => {
    const root = make(files);
    const file = join(root, "Plain.doc.tsx");
    const type = async (s: Schema) => (await s.one(file)).ok?.props.find((p) => p.name === "size")?.type;
    const s = schema(root, specs);
    expect(await type(s)).toBe(`"m" | "s" | 4`);
    put(root, "size.ts", `export type Size = "s" | "xl";`);
    // A file saved in the millisecond it is read in isn't cached.
    await Bun.sleep(5);
    expect(await type(s)).toBe(`"s" | "xl"`);
    await s.close();
    // No checker at all: only the cache can answer.
    const next = schema(root, ["no-such-checker"]);
    expect(await type(next)).toBe(`"s" | "xl"`);
    put(root, "size.ts", `export type Size = "z";`);
    expect((await next.one(file)).error).toContain("no type checker");
  });
});
