// A web project of n components, each with typed props, a doc and variants: for timing at scale.
// bun scripts/scale.ts 1000 prints the folder it made.
import { symlinkSync } from "node:fs";
import { join } from "node:path";
import { project, put } from "./tmp";

const component = (i: number) => `export type C${i}Props = {
  /** What it says. */
  title: string;
  /** Shown but not usable. */
  disabled?: boolean;
  tone?: "normal" | "quiet" | "danger";
  size?: number;
  onPress?: () => void;
};

/** Component number ${i}. */
export function C${i}({ title, disabled, tone = "normal" }: C${i}Props) {
  return <button type="button" className={tone} disabled={disabled}>{title}</button>;
}
`;

const doc = (i: number) => `import { action, doc } from "@motus-kit/case";
import { C${i} } from "./C${i}";

export default doc(C${i}, {
  props: { title: "Item ${i}", disabled: false, onPress: action("onPress") },
  variants: { disabled: { disabled: true }, quiet: { tone: "quiet" } },
});
`;

export function scale(n: number): string {
  const root = project({ "case.config.tsx": "export default {};" });
  for (let i = 0; i < n; i++) {
    const dir = `src/g${Math.floor(i / 100)}`;
    put(root, `${dir}/C${i}.tsx`, component(i));
    put(root, `${dir}/C${i}.doc.tsx`, doc(i));
  }
  put(
    root,
    "tsconfig.json",
    JSON.stringify({ compilerOptions: { jsx: "react-jsx", strict: true, moduleResolution: "bundler" } }),
  );
  symlinkSync(join(import.meta.dir, "../examples/web/node_modules"), join(root, "node_modules"));
  return root;
}

if (import.meta.main) console.log(scale(Number(process.argv[2] ?? 1000)));
