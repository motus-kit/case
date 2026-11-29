// pnpm check [--changed] [--json]: format, lint, own rules, types, tests. Prints failures only, then one summary.
import { $, Glob } from "bun";
import { type Failure, lintFile, lintPackageJson } from "./lint/rules";

const args = new Set(process.argv.slice(2));
const env = { ...process.env, TZ: "UTC", LC_ALL: "C", COLUMNS: "120", NO_COLOR: "1", FORCE_COLOR: "0" };
const t0 = performance.now();

async function files(): Promise<string[]> {
  if (args.has("--changed")) {
    const out =
      await $`git diff --name-only --diff-filter=d main...HEAD && git diff --name-only --diff-filter=d HEAD`
        .quiet()
        .nothrow()
        .text();
    return [...new Set(out.split("\n").filter(Boolean))].sort();
  }
  const all = await Array.fromAsync(
    new Glob("{packages,clients,scripts}/**/*.{ts,tsx,json}").scan({ dot: false }),
  );
  return all.filter((f) => !f.includes("node_modules")).sort();
}

async function run(name: string, cmd: string[]): Promise<Failure[]> {
  const p = Bun.spawn(cmd, { env, stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([
    new Response(p.stdout).text(),
    new Response(p.stderr).text(),
    p.exited,
  ]);
  if (code === 0) return [];
  const text = `${out}\n${err}`.trim().split("\n").slice(-40).join("\n");
  return [{ file: name, line: 0, rule: name, message: text }];
}

const list = await files();
const own = list.flatMap((f) =>
  f.endsWith("package.json") ? lintPackageJson(f) : /\.tsx?$/.test(f) ? lintFile(f) : [],
);
const results = await Promise.all([
  run("biome", [
    "node_modules/.bin/biome",
    "check",
    "--no-errors-on-unmatched",
    ...(args.has("--changed") ? list : ["."]),
  ]),
  run("types", ["node_modules/.bin/tsgo", "--noEmit", "-p", "tsconfig.json"]),
  run("test", ["bun", "test", "--randomize"]),
]);
const failures = [...own, ...results.flat()].sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
const ms = Math.round(performance.now() - t0);

if (args.has("--json")) {
  console.log(JSON.stringify({ ok: failures.length === 0, failures, summary: { files: list.length, ms } }));
} else {
  for (const f of failures)
    console.log(f.line ? `${f.file}:${f.line} ${f.rule} ${f.message}` : `${f.rule}\n${f.message}`);
  console.log(`summary ${failures.length} failures ${list.length} files ${ms}ms`);
}
process.exit(failures.length ? 1 : 0);
