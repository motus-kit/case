// What a React Native app imports: every doc, loaded when asked for, and where the server is.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import type { Config } from "./config";
import type { Docs } from "./docs";

/** Written only when its text changes, so editing a doc doesn't reload the app. */
export function writeRegistry(config: Config, docs: Docs, url: string): void {
  const file = join(config.root, ".case/registry.ts");
  const native = docs.all().filter((e) => e.platforms.includes("react-native"));
  if (!native.length && !existsSync(file)) return;
  const seen = new Set<string>();
  const lines = native
    .filter((e) => !seen.has(e.id) && seen.add(e.id))
    .map((e) => {
      const path = relative(dirname(file), e.file);
      return `  ${JSON.stringify(e.id)}: () => require(${JSON.stringify(path)}),\n`;
    });
  const p = config.providers["react-native"];
  const provider = p
    ? `() => require(${JSON.stringify(relative(dirname(file), p.file))})${p.read}`
    : "undefined";
  const text = `// Written by case. Do not edit.\nexport const url = ${JSON.stringify(url)};\nexport const docs = {\n${lines.join("")}};\nexport const provider = ${provider};\n`;
  if (existsSync(file) && readFileSync(file, "utf8") === text) return;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}
