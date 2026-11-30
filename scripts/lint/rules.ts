import { readFileSync } from "node:fs";

export type Failure = { file: string; line: number; rule: string; message: string };

const MAX_LINES = 300;
// A quoted key is a bundler define, not a read.
const ENV = /(?<!")\b(process\.env|Bun\.env)\b/;
const isSource = (f: string) =>
  /^(packages|clients)\/[^/]+\/src\/.*\.tsx?$/.test(f) && !f.endsWith(".test.ts");

const IMPORTS: Record<string, RegExp> = {
  "clients/": /from "@motus-kit\/case-(server|cli|gen)"/,
  "packages/server/": /from "@motus-kit\/case-(web|cli)"|from "\.\.\/\.\.\/\.\.\/clients/,
  "packages/cli/": /from "@motus-kit\/case-(server|web|gen)"/,
};

export function lintFile(file: string, text = readFileSync(file, "utf8")): Failure[] {
  const out: Failure[] = [];
  const lines = text.split("\n");
  if (lines.length > MAX_LINES)
    out.push({ file, line: MAX_LINES, rule: "file-size", message: `${lines.length} lines > ${MAX_LINES}` });
  if (!isSource(file)) return out;
  const boundary = Object.entries(IMPORTS).find(([prefix]) => file.startsWith(prefix))?.[1];
  lines.forEach((l, i) => {
    if (ENV.test(l))
      out.push({
        file,
        line: i + 1,
        rule: "no-env",
        message: "case reads no env vars; take a flag or config field",
      });
    if (boundary?.test(l))
      out.push({ file, line: i + 1, rule: "boundaries", message: "import crosses a package boundary" });
  });
  return out;
}

export function lintPackageJson(file: string, text = readFileSync(file, "utf8")): Failure[] {
  const deps = Object.entries(
    (JSON.parse(text) as { dependencies?: Record<string, string> }).dependencies ?? {},
  );
  return deps
    .filter(([, v]) => !v.startsWith("workspace:"))
    .map(([name]) => ({ file, line: 1, rule: "no-runtime-deps", message: `runtime dep ${name}` }));
}
