// What a React Native app imports: every doc, loaded when asked for, and where the server is.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { type Config, type Provider, projectOf } from "./config";
import type { Docs } from "./docs";

/** One per project, since each app's Metro reads its own; a project's provider sits inside the root's. */
export function writeRegistry(config: Config, docs: Docs, url: string): void {
  const native = docs.all().filter((e) => e.platforms.includes("react-native"));
  const root = config.providers["react-native"];
  write(
    join(config.root, ".case/registry.ts"),
    native.filter((e) => !projectOf(config, e.file)),
    url,
    [root],
  );
  for (const p of config.projects) {
    const mine = native.filter((e) => projectOf(config, e.file) === p);
    write(join(p.root, ".case/registry.ts"), mine, url, [root, p.providers["react-native"]]);
  }
}

/** Written only when its text changes, so editing a doc doesn't reload the app. */
function write(
  file: string,
  native: { id: string; file: string }[],
  url: string,
  all: (Provider | undefined)[],
) {
  if (!native.length && !existsSync(file)) return;
  const seen = new Set<string>();
  const lines = native
    .filter((e) => !seen.has(e.id) && seen.add(e.id))
    .map((e) => {
      const path = relative(dirname(file), e.file);
      return `  ${JSON.stringify(e.id)}: () => require(${JSON.stringify(path)}),\n`;
    });
  const ps = all
    .filter((p) => p !== undefined)
    .map((p) => `require(${JSON.stringify(relative(dirname(file), p.file))})${p.read}`);
  const provider =
    ps.length === 0
      ? "undefined"
      : ps.length === 1
        ? `() => ${ps[0]}`
        : // The root's provider, then the project's inside it.
          `() => {\n  const [A, B] = [${ps.join(", ")}];\n  return ({ children }: { children: any }) => h(A, null, h(B, null, children));\n}`;
  const head = ps.length > 1 ? `import { createElement as h } from "react";\n` : "";
  const text = `// Written by case. Do not edit.\n${head}export const url = ${JSON.stringify(url)};\nexport const docs = {\n${lines.join("")}};\nexport const provider = ${provider};\n`;
  if (existsSync(file) && readFileSync(file, "utf8") === text) return;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}
